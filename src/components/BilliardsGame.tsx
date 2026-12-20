import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Crosshair, Music, RotateCcw, Trophy, Undo2, User, X } from 'lucide-react';
import { soundFX } from '../utils/sound';

type PoolMode = 'vs-ai' | 'snooker' | 'solo' | 'drills';
type TurnOwner = 'player' | 'ai';
type BallSuit = 'solid' | 'stripe';
type SnookerTarget = 'red' | 'color' | 2 | 3 | 4 | 5 | 6 | 7;
type PlayPhase =
  | 'aiming'
  | 'placing-cue'
  | 'shooting'
  | 'ai-thinking'
  | 'game-over';

type Quat = [number, number, number, number]; // [w, x, y, z]

interface Ball {
  num: number; // 0 = cue, 1-7 = solid, 8 = black, 9-15 = stripe
  x: number;
  y: number;
  vx: number;
  vy: number;
  wx: number; // angular velocity around world X (rad/s)
  wy: number; // angular velocity around world Y (rad/s)
  wz: number; // angular velocity around world Z (english spin, rad/s)
  q: Quat; // 3D orientation quaternion
  pocketed: boolean;
  dropAnim: number;
  dropX: number;
  dropY: number;
}

interface Pocket {
  id: string;
  x: number; // visual pocket center
  y: number;
  r: number; // visual pocket radius
  captureX: number; // physics capture center
  captureY: number;
  captureR: number;
  aimX: number; // AI aim target inside mouth
  aimY: number;
  kind: 'corner' | 'side';
}

interface JawBumper {
  x: number;
  y: number;
  r: number;
}

interface ImpactEffect {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  maxR: number;
  color: string;
}

interface PoolStats {
  aiWins: number;
  soloBestShots: number | null;
  snookerWins: number;
  snookerBestBreak: number;
  drillsCompleted: string[];
}

interface SnookerHud {
  playerScore: number;
  aiScore: number;
  currentBreak: number;
  breakBalls: number[];
  target: SnookerTarget;
  remainingReds: number;
  remainingPoints: number;
  respottedBlack: boolean;
}

interface SoloUndoSnapshot {
  balls: Ball[];
  shotCount: number;
  isBreakShot: boolean;
  aimAngle: number;
}

interface DrillScenario {
  id: string;
  title: string;
  tag: string;
  difficulty: '进阶' | '困难' | '大师';
  parShots: number;
  maxShots: number;
  tip: string;
  targetNums: number[];
  blockerNums: number[];
  mustPotEightLast?: boolean;
  recommendedTip?: { x: number; y: number };
  balls: Array<{ num: number; x: number; y: number }>;
}

const DRILL_SCENARIOS: DrillScenario[] = [
  {
    id: 'escape-snooker',
    title: '一库解球',
    tag: '斯诺克脱困',
    difficulty: '困难',
    parShots: 1,
    maxShots: 2,
    tip: '直球路线被三颗障碍球封死，推荐按 G 开启超长辅助线，瞄准上库一库反弹击打黑 8',
    targetNums: [8],
    blockerNums: [3, 4, 5],
    balls: [
      { num: 0, x: 260, y: 300 },
      { num: 3, x: 455, y: 200 },
      { num: 4, x: 466, y: 226 },
      { num: 5, x: 477, y: 252 },
      { num: 8, x: 818, y: 102 },
    ],
  },
  {
    id: 'plant-combo',
    title: '借下传球',
    tag: '双球组合',
    difficulty: '进阶',
    parShots: 2,
    maxShots: 3,
    tip: '先打 1 号球撞击 9 号球借下右上底袋，随后收掉 1 号球（注意避开障碍 7 号球）',
    targetNums: [1, 9],
    blockerNums: [7],
    balls: [
      { num: 0, x: 270, y: 290 },
      { num: 1, x: 695, y: 225 },
      { num: 9, x: 805, y: 115 },
      { num: 7, x: 755, y: 115 },
    ],
  },
  {
    id: 'draw-position',
    title: '低杆走位',
    tag: '拉回叫黑8',
    difficulty: '困难',
    parShots: 2,
    maxShots: 3,
    tip: '已预设低杆！打进 1 号球同时发力将白球拉回左侧空档，避开障碍球顺手收黑 8',
    targetNums: [1, 8],
    blockerNums: [11, 12],
    mustPotEightLast: true,
    recommendedTip: { x: 0, y: -0.65 },
    balls: [
      { num: 0, x: 578, y: 258 },
      { num: 1, x: 738, y: 146 },
      { num: 11, x: 450, y: 310 },
      { num: 12, x: 478, y: 336 },
      { num: 8, x: 170, y: 380 },
    ],
  },
  {
    id: 'bank-shot',
    title: '贴库翻袋',
    tag: '库边反弹',
    difficulty: '困难',
    parShots: 2,
    maxShots: 4,
    tip: '利用上库反弹将 2 号球翻入中袋或底袋，再打进黑 8（按 G 开启超长辅助线可看反弹线路）',
    targetNums: [2, 8],
    blockerNums: [],
    mustPotEightLast: true,
    balls: [
      { num: 0, x: 320, y: 310 },
      { num: 2, x: 480, y: 115 },
      { num: 8, x: 680, y: 120 },
    ],
  },
  {
    id: 'break-cluster',
    title: 'K球拆堆',
    tag: '死球解困',
    difficulty: '大师',
    parShots: 5,
    maxShots: 7,
    tip: '打进 4 号球时借母球分离角撞散下方 1–2–3 号死球堆，逐一清台并最后收黑 8',
    targetNums: [1, 2, 3, 4, 8],
    blockerNums: [],
    mustPotEightLast: true,
    balls: [
      { num: 0, x: 320, y: 250 },
      { num: 4, x: 500, y: 180 },
      { num: 1, x: 585, y: 310 },
      { num: 2, x: 612, y: 310 },
      { num: 3, x: 598, y: 334 },
      { num: 8, x: 250, y: 190 },
    ],
  },
  {
    id: 'thin-cut-long',
    title: '极限长台',
    tag: '薄球清台',
    difficulty: '大师',
    parShots: 3,
    maxShots: 5,
    tip: '远台薄球加贴库球考验瞄准与力度控制，可按 L 锁方向后用右侧力度条微调出杆',
    targetNums: [1, 2, 8],
    blockerNums: [],
    mustPotEightLast: true,
    balls: [
      { num: 0, x: 175, y: 370 },
      { num: 1, x: 710, y: 155 },
      { num: 2, x: 600, y: 440 },
      { num: 8, x: 205, y: 135 },
    ],
  },
];

function createDrillRack(drill: DrillScenario): Ball[] {
  return drill.balls.map((item) => ({
    num: item.num,
    x: item.x,
    y: item.y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    q: item.num === 0 ? ([1, 0, 0, 0] as Quat) : randomQuat(),
    pocketed: false,
    dropAnim: 0,
    dropX: 0,
    dropY: 0,
  }));
}

const STATS_KEY = 'billiards_workshop_stats_v1';

// Logical canvas coordinates (920 x 520, inner felt 800 x 400)
const CANVAS_W = 920;
const CANVAS_H = 520;
const FELT_X = 60;
const FELT_Y = 60;
const FELT_W = 800;
const FELT_H = 400;
const FELT_R = FELT_X + FELT_W;
const FELT_B = FELT_Y + FELT_H;
const MID_X = FELT_X + FELT_W / 2;
const MID_Y = FELT_Y + FELT_H / 2;
const HEADSTRING_X = FELT_X + 200;
const POOL_BALL_R = 12.5;
const SNOOKER_BALL_R = 10.5;
const BALL_R = POOL_BALL_R;
const SNOOKER_BAULK_X = FELT_X + 166;
const SNOOKER_D_R = 66;
const SNOOKER_COLOR_ORDER: readonly (2 | 3 | 4 | 5 | 6 | 7)[] = [2, 3, 4, 5, 6, 7];

const SNOOKER_COLOR_SPOTS: Record<
  2 | 3 | 4 | 5 | 6 | 7,
  { x: number; y: number; color: string; name: string }
> = {
  2: { x: SNOOKER_BAULK_X, y: MID_Y + SNOOKER_D_R, color: '#EAB308', name: '黄球' },
  3: { x: SNOOKER_BAULK_X, y: MID_Y - SNOOKER_D_R, color: '#16A34A', name: '绿球' },
  4: { x: SNOOKER_BAULK_X, y: MID_Y, color: '#92400E', name: '棕球' },
  5: { x: MID_X, y: MID_Y, color: '#2563EB', name: '蓝球' },
  6: { x: FELT_X + 585, y: MID_Y, color: '#EC4899', name: '粉球' },
  7: { x: FELT_R - 68, y: MID_Y, color: '#18181B', name: '黑球' },
};

const getBallR = (mode: PoolMode) => (mode === 'snooker' ? SNOOKER_BALL_R : POOL_BALL_R);
const getTablePan = (x: number) =>
  Math.max(-0.65, Math.min(0.65, ((x - MID_X) / (FELT_W / 2)) * 0.65));

const CORNER_CUT = 32;
const SIDE_CUT = 25;
const JAW_R = 6;

const POCKETS: Pocket[] = [
  {
    id: 'tl',
    x: FELT_X + 2,
    y: FELT_Y + 2,
    r: 22,
    captureX: FELT_X + 2,
    captureY: FELT_Y + 2,
    captureR: 22,
    aimX: FELT_X + 10,
    aimY: FELT_Y + 10,
    kind: 'corner',
  },
  {
    id: 'tm',
    x: MID_X,
    y: FELT_Y - 6,
    r: 21,
    captureX: MID_X,
    captureY: FELT_Y - 6,
    captureR: 21,
    aimX: MID_X,
    aimY: FELT_Y + 2,
    kind: 'side',
  },
  {
    id: 'tr',
    x: FELT_R - 2,
    y: FELT_Y + 2,
    r: 22,
    captureX: FELT_R - 2,
    captureY: FELT_Y + 2,
    captureR: 22,
    aimX: FELT_R - 10,
    aimY: FELT_Y + 10,
    kind: 'corner',
  },
  {
    id: 'bl',
    x: FELT_X + 2,
    y: FELT_B - 2,
    r: 22,
    captureX: FELT_X + 2,
    captureY: FELT_B - 2,
    captureR: 22,
    aimX: FELT_X + 10,
    aimY: FELT_B - 10,
    kind: 'corner',
  },
  {
    id: 'bm',
    x: MID_X,
    y: FELT_B + 6,
    r: 21,
    captureX: MID_X,
    captureY: FELT_B + 6,
    captureR: 21,
    aimX: MID_X,
    aimY: FELT_B - 2,
    kind: 'side',
  },
  {
    id: 'br',
    x: FELT_R - 2,
    y: FELT_B - 2,
    r: 22,
    captureX: FELT_R - 2,
    captureY: FELT_B - 2,
    captureR: 22,
    aimX: FELT_R - 10,
    aimY: FELT_B - 10,
    kind: 'corner',
  },
];

// Real circular rubber cushion jaws framing every pocket opening
const JAW_BUMPERS: JawBumper[] = [
  // Top-Left corner jaws
  { x: FELT_X + CORNER_CUT, y: FELT_Y - JAW_R, r: JAW_R },
  { x: FELT_X - JAW_R, y: FELT_Y + CORNER_CUT, r: JAW_R },
  // Top-Middle side jaws
  { x: MID_X - SIDE_CUT, y: FELT_Y - JAW_R, r: JAW_R },
  { x: MID_X + SIDE_CUT, y: FELT_Y - JAW_R, r: JAW_R },
  // Top-Right corner jaws
  { x: FELT_R - CORNER_CUT, y: FELT_Y - JAW_R, r: JAW_R },
  { x: FELT_R + JAW_R, y: FELT_Y + CORNER_CUT, r: JAW_R },
  // Bottom-Left corner jaws
  { x: FELT_X + CORNER_CUT, y: FELT_B + JAW_R, r: JAW_R },
  { x: FELT_X - JAW_R, y: FELT_B - CORNER_CUT, r: JAW_R },
  // Bottom-Middle side jaws
  { x: MID_X - SIDE_CUT, y: FELT_B + JAW_R, r: JAW_R },
  { x: MID_X + SIDE_CUT, y: FELT_B + JAW_R, r: JAW_R },
  // Bottom-Right corner jaws
  { x: FELT_R - CORNER_CUT, y: FELT_B + JAW_R, r: JAW_R },
  { x: FELT_R + JAW_R, y: FELT_B - CORNER_CUT, r: JAW_R },
];

const BALL_COLORS: Record<number, string> = {
  0: '#F8FAFC',
  1: '#EAB308',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#EA580C',
  6: '#16A34A',
  7: '#991B1B',
  8: '#18181B',
  9: '#EAB308',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#EA580C',
  14: '#16A34A',
  15: '#991B1B',
};

function randomQuat(): Quat {
  const u1 = Math.random();
  const u2 = Math.random() * Math.PI * 2;
  const u3 = Math.random() * Math.PI * 2;
  const sq1 = Math.sqrt(1 - u1);
  const sq2 = Math.sqrt(u1);
  return [
    sq2 * Math.cos(u3),
    sq1 * Math.sin(u2),
    sq1 * Math.cos(u2),
    sq2 * Math.sin(u3),
  ];
}

function rotateQuatByAngVel(q: Quat, wx: number, wy: number, wz: number, dt: number): Quat {
  const speed = Math.hypot(wx, wy, wz);
  if (speed < 1e-5) return q;
  const angle = speed * dt;
  const half = angle * 0.5;
  const s = Math.sin(half) / speed;
  const dw = Math.cos(half);
  const dx = wx * s;
  const dy = wy * s;
  const dz = wz * s;

  const [qw, qx, qy, qz] = q;
  const nw = dw * qw - dx * qx - dy * qy - dz * qz;
  const nx = dw * qx + dx * qw + dy * qz - dz * qy;
  const ny = dw * qy - dx * qz + dy * qw + dz * qx;
  const nz = dw * qz + dx * qy - dy * qx + dz * qw;

  const len = Math.hypot(nw, nx, ny, nz) || 1;
  return [nw / len, nx / len, ny / len, nz / len];
}

function quatToBasis(q: Quat) {
  const [w, x, y, z] = q;
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;

  return {
    ex: [1 - 2 * (yy + zz), 2 * (xy + wz), 2 * (xz - wy)] as [number, number, number],
    ey: [2 * (xy - wz), 1 - 2 * (xx + zz), 2 * (yz + wx)] as [number, number, number],
    ez: [2 * (xz + wy), 2 * (yz - wx), 1 - 2 * (xx + yy)] as [number, number, number],
  };
}

export function loadPoolStats(): PoolStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PoolStats>;
      return {
        aiWins: parsed.aiWins || 0,
        soloBestShots: typeof parsed.soloBestShots === 'number' ? parsed.soloBestShots : null,
        snookerWins: parsed.snookerWins || 0,
        snookerBestBreak: parsed.snookerBestBreak || 0,
        drillsCompleted: Array.isArray(parsed.drillsCompleted) ? parsed.drillsCompleted : [],
      };
    }
  } catch {
    // ignore
  }
  return {
    aiWins: 0,
    soloBestShots: null,
    snookerWins: 0,
    snookerBestBreak: 0,
    drillsCompleted: [],
  };
}

function savePoolStats(stats: PoolStats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

function getBallSuit(num: number): BallSuit | null {
  if (num >= 1 && num <= 7) return 'solid';
  if (num >= 9 && num <= 15) return 'stripe';
  return null;
}

function createInitialRack(): Ball[] {
  const balls: Ball[] = [
    {
      num: 0,
      x: HEADSTRING_X,
      y: FELT_Y + FELT_H / 2,
      vx: 0,
      vy: 0,
      wx: 0,
      wy: 0,
      wz: 0,
      q: [1, 0, 0, 0],
      pocketed: false,
      dropAnim: 0,
      dropX: 0,
      dropY: 0,
    },
  ];

  const order = [
    1,
    9, 2,
    3, 8, 10,
    11, 4, 12, 5,
    6, 13, 14, 7, 15,
  ];

  const startX = FELT_X + 585;
  const startY = FELT_Y + FELT_H / 2;
  const dx = BALL_R * Math.sqrt(3) + 0.02;
  const dy = BALL_R * 2 + 0.02;

  let idx = 0;
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row <= col; row++) {
      const num = order[idx++];
      balls.push({
        num,
        x: startX + col * dx + (Math.random() - 0.5) * 0.04,
        y: startY + (row - col / 2) * dy + (Math.random() - 0.5) * 0.04,
        vx: 0,
        vy: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        q: randomQuat(),
        pocketed: false,
        dropAnim: 0,
        dropX: 0,
        dropY: 0,
      });
    }
  }

  return balls;
}

function isSnookerRed(num: number): boolean {
  return num >= 101 && num <= 115;
}

function isSnookerColor(num: number): num is 2 | 3 | 4 | 5 | 6 | 7 {
  return num >= 2 && num <= 7;
}

function getSnookerBallValue(num: number): number {
  if (isSnookerRed(num)) return 1;
  if (isSnookerColor(num)) return num;
  return 0;
}

function getSnookerBallName(num: number): string {
  if (isSnookerRed(num)) return '红球';
  if (isSnookerColor(num)) return SNOOKER_COLOR_SPOTS[num].name;
  return '白球';
}

function getSnookerTargetLabel(target: SnookerTarget): string {
  if (target === 'red') return '红球 (1分)';
  if (target === 'color') return '任选彩球 (2–7分)';
  return `${SNOOKER_COLOR_SPOTS[target].name} (${target}分)`;
}

function isLegalSnookerTarget(num: number, target: SnookerTarget): boolean {
  if (target === 'red') return isSnookerRed(num);
  if (target === 'color') return isSnookerColor(num);
  return num === target;
}

function getNextSnookerClearanceTarget(balls: Ball[]): 2 | 3 | 4 | 5 | 6 | 7 | null {
  for (const num of SNOOKER_COLOR_ORDER) {
    const ball = balls.find((b) => b.num === num);
    if (ball && !ball.pocketed) return num;
  }
  return null;
}

function getSnookerRemainingPoints(balls: Ball[], target: SnookerTarget): number {
  const remainingReds = balls.filter((b) => !b.pocketed && isSnookerRed(b.num)).length;
  if (remainingReds > 0) {
    return remainingReds * 8 + 27 + (target === 'color' ? 7 : 0);
  }
  if (target === 'color') {
    return 27 + 7;
  }
  return balls.reduce((sum, b) => (!b.pocketed && isSnookerColor(b.num) ? sum + b.num : sum), 0);
}

function clampToSnookerD(x: number, y: number): { x: number; y: number } {
  const minX = SNOOKER_BAULK_X - SNOOKER_D_R;
  const cx = Math.max(minX, Math.min(SNOOKER_BAULK_X, x));
  const dx = cx - SNOOKER_BAULK_X;
  const dy = y - MID_Y;
  const dist = Math.hypot(dx, dy);
  if (dist > SNOOKER_D_R && dist > 1e-6) {
    const scale = SNOOKER_D_R / dist;
    return {
      x: Math.min(SNOOKER_BAULK_X, SNOOKER_BAULK_X + dx * scale),
      y: MID_Y + dy * scale,
    };
  }
  return { x: cx, y };
}

function createSnookerRack(): Ball[] {
  const makeBall = (num: number, x: number, y: number): Ball => ({
    num,
    x,
    y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    q: num === 0 ? [1, 0, 0, 0] : randomQuat(),
    pocketed: false,
    dropAnim: 0,
    dropX: 0,
    dropY: 0,
  });

  const balls: Ball[] = [makeBall(0, SNOOKER_BAULK_X - 28, MID_Y + 26)];

  for (const num of SNOOKER_COLOR_ORDER) {
    const spot = SNOOKER_COLOR_SPOTS[num];
    balls.push(makeBall(num, spot.x, spot.y));
  }

  const apexX = SNOOKER_COLOR_SPOTS[6].x + SNOOKER_BALL_R * 2 + 1.8;
  const dx = SNOOKER_BALL_R * Math.sqrt(3) + 0.02;
  const dy = SNOOKER_BALL_R * 2 + 0.02;

  let redNum = 101;
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row <= col; row++) {
      balls.push(
        makeBall(
          redNum++,
          apexX + col * dx + (Math.random() - 0.5) * 0.03,
          MID_Y + (row - col / 2) * dy + (Math.random() - 0.5) * 0.03
        )
      );
    }
  }

  return balls;
}

interface RayHit {
  endX: number;
  endY: number;
  t: number;
  hitKind: 'ball' | 'wall-x' | 'wall-y' | 'pocket';
  hitBall: Ball | null;
  hitPocket: Pocket | null;
}

function castTableRay(
  startX: number,
  startY: number,
  dirX: number,
  dirY: number,
  balls: Ball[],
  ignoreNums: Set<number>,
  ballR: number,
  maxDist = Infinity
): RayHit {
  let minT = maxDist;
  let hitKind: RayHit['hitKind'] = 'wall-x';
  let hitBall: Ball | null = null;

  if (dirX > 1e-4) {
    const tWall = (FELT_R - ballR - startX) / dirX;
    if (tWall < minT) {
      minT = tWall;
      hitKind = 'wall-x';
    }
  } else if (dirX < -1e-4) {
    const tWall = (FELT_X + ballR - startX) / dirX;
    if (tWall < minT) {
      minT = tWall;
      hitKind = 'wall-x';
    }
  }

  if (dirY > 1e-4) {
    const tWall = (FELT_B - ballR - startY) / dirY;
    if (tWall < minT) {
      minT = tWall;
      hitKind = 'wall-y';
    }
  } else if (dirY < -1e-4) {
    const tWall = (FELT_Y + ballR - startY) / dirY;
    if (tWall < minT) {
      minT = tWall;
      hitKind = 'wall-y';
    }
  }

  minT = Math.max(0, minT);
  const rSum = ballR * 2;
  const rSumSq = rSum * rSum;

  for (const b of balls) {
    if (b.pocketed || ignoreNums.has(b.num)) continue;
    const ocx = startX - b.x;
    const ocy = startY - b.y;
    const proj = ocx * dirX + ocy * dirY;
    const distSq = ocx * ocx + ocy * ocy;
    const disc = proj * proj - (distSq - rSumSq);
    if (disc < 0) continue;
    const t = -proj - Math.sqrt(disc);
    if (t > 1e-3 && t < minT) {
      minT = t;
      hitKind = 'ball';
      hitBall = b;
    }
  }

  const endX = startX + dirX * minT;
  const endY = startY + dirY * minT;
  let hitPocket: Pocket | null = null;

  if (hitKind !== 'ball' && minT < maxDist - 1e-3) {
    for (const p of POCKETS) {
      const mouthTol = (p.kind === 'corner' ? CORNER_CUT : SIDE_CUT) * 0.72;
      if (
        Math.hypot(endX - p.aimX, endY - p.aimY) <= mouthTol ||
        Math.hypot(endX - p.captureX, endY - p.captureY) <= p.captureR + ballR * 0.85
      ) {
        hitKind = 'pocket';
        hitPocket = p;
        break;
      }
    }
  }

  return { endX, endY, t: minT, hitKind, hitBall, hitPocket };
}

interface CuePrediction {
  path: Array<{ x: number; y: number }>;
  ballPaths: Record<number, Array<{ x: number; y: number }>>;
  finalX: number;
  finalY: number;
  scratched: boolean;
  scratchPocket: Pocket | null;
}

function predictCueFinalPosition(
  balls: Ball[],
  angle: number,
  power01: number,
  tip: { x: number; y: number },
  ballR: number
): CuePrediction {
  const simBalls = balls.map((b) => ({
    num: b.num,
    x: b.x,
    y: b.y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    pocketed: b.pocketed,
  }));

  const cue = simBalls[0];
  if (!cue || cue.pocketed) {
    return {
      path: [],
      ballPaths: {},
      finalX: 0,
      finalY: 0,
      scratched: false,
      scratchPocket: null,
    };
  }

  const clampedPower = Math.max(0.12, Math.min(1, power01));
  const powerCurve = Math.pow(clampedPower, 1.35);
  const speed = 190 + powerCurve * 2260;

  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  cue.vx = dirX * speed;
  cue.vy = dirY * speed;

  const rollRate = speed / ballR;
  const forwardSpinMag = tip.y >= 0 ? rollRate * (tip.y * 1.75) : rollRate * (tip.y * 2.1);
  cue.wx = -dirY * forwardSpinMag;
  cue.wy = dirX * forwardSpinMag;
  cue.wz = -tip.x * 26 * clampedPower;

  const n = simBalls.length;
  const fxBuf = new Float64Array(n);
  const fyBuf = new Float64Array(n);
  const tzBuf = new Float64Array(n);

  const minDist = ballR * 2;
  const minDistSq = minDist * minDist;
  const kStiff = 9.0e5;
  const cDamp = 21;
  const muBall = 0.055;
  const eJaw = 0.76;
  const eWall = 0.82;
  const dt = 1 / 60;
  const maxFrames = 1800; // 30s horizon so even 100% power shots simulate to full stop

  const path: Array<{ x: number; y: number }> = [{ x: cue.x, y: cue.y }];
  const ballPaths: Record<number, Array<{ x: number; y: number }>> = {};
  const lastBallPathPositions = new Map<number, { x: number; y: number }>();
  for (const b of simBalls) {
    ballPaths[b.num] = [{ x: b.x, y: b.y }];
    lastBallPathPositions.set(b.num, { x: b.x, y: b.y });
  }
  let lastPathX = cue.x;
  let lastPathY = cue.y;
  let scratched = false;
  let scratchPocket: Pocket | null = null;

  const applyCushion = (
    b: (typeof simBalls)[number],
    nx: number,
    ny: number,
    restitution: number
  ) => {
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return;
    const impact = -vn;
    const jn = (1 + restitution) * impact;
    b.vx += jn * nx;
    b.vy += jn * ny;

    const oldRollN = b.wy * nx - b.wx * ny;
    const targetRollN = ((restitution * impact) / ballR) * 0.72 + oldRollN * 0.15;
    const dRollN = targetRollN - oldRollN;
    b.wy += dRollN * nx;
    b.wx -= dRollN * ny;

    const tx = -ny;
    const ty = nx;
    const vt = b.vx * tx + b.vy * ty;
    const vSlipT = vt - b.wz * ballR;
    const maxJt = 0.24 * jn;
    const jtNoSlip = -(2 / 7) * vSlipT;
    const jt = Math.max(-maxJt, Math.min(maxJt, jtNoSlip));
    b.vx += jt * tx;
    b.vy += jt * ty;
    b.wz -= (2.5 * jt) / ballR;
  };

  for (let frame = 0; frame < maxFrames; frame++) {
    let maxSpeed = 0;
    for (let i = 0; i < n; i++) {
      const b = simBalls[i];
      if (!b.pocketed) {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > maxSpeed) maxSpeed = sp;
      }
    }

    let anyClose = false;
    for (let i = 0; i < n && !anyClose; i++) {
      const a = simBalls[i];
      if (a.pocketed) continue;
      const sa = Math.hypot(a.vx, a.vy);
      for (let j = i + 1; j < n; j++) {
        const b = simBalls[j];
        if (b.pocketed) continue;
        const sb = Math.hypot(b.vx, b.vy);
        if (sa < 1 && sb < 1) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * dx + dy * dy < minDistSq - 1e-4) {
            anyClose = true;
            break;
          }
          continue;
        }
        const reach = minDist + (sa + sb) * dt * 1.6 + 5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy < reach * reach) {
          anyClose = true;
          break;
        }
      }
    }

    const subSteps = anyClose
      ? Math.min(180, Math.max(20, Math.ceil(dt / 0.00018)))
      : Math.max(10, Math.ceil((maxSpeed * dt) / 0.45));
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      fxBuf.fill(0);
      fyBuf.fill(0);
      tzBuf.fill(0);

      for (let i = 0; i < n; i++) {
        const a = simBalls[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < n; j++) {
          const b = simBalls[j];
          if (b.pocketed) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          if (distSq >= minDistSq || distSq < 1e-9) continue;

          const dist = Math.sqrt(distSq);
          const ov = minDist - dist;
          const nx = dx / dist;
          const ny = dy / dist;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          const fMag = Math.max(0, kStiff * ov - cDamp * vn);
          fxBuf[i] -= fMag * nx;
          fyBuf[i] -= fMag * ny;
          fxBuf[j] += fMag * nx;
          fyBuf[j] += fMag * ny;

          if (fMag > 0) {
            const tx = -ny;
            const ty = nx;
            const relTan =
              (b.vx - a.vx) * tx + (b.vy - a.vy) * ty - (a.wz + b.wz) * ballR;
            const maxFt = muBall * fMag;
            const ft = Math.max(-maxFt, Math.min(maxFt, -relTan * 120));
            fxBuf[i] -= ft * tx;
            fyBuf[i] -= ft * ty;
            fxBuf[j] += ft * tx;
            fyBuf[j] += ft * ty;
            const spinTorque = (2.5 * ft) / ballR;
            tzBuf[i] -= spinTorque;
            tzBuf[j] -= spinTorque;
          }
        }
      }

      for (let i = 0; i < n; i++) {
        const b = simBalls[i];
        if (b.pocketed) continue;

        b.vx += fxBuf[i] * subDt;
        b.vy += fyBuf[i] * subDt;
        b.wz += tzBuf[i] * subDt;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;

        const slipX = b.vx - b.wy * ballR;
        const slipY = b.vy + b.wx * ballR;
        const slipSpeed = Math.hypot(slipX, slipY);

        if (slipSpeed > 3.5) {
          const muSlide = 430;
          const maxDeltaSlip = muSlide * 3.5 * subDt;
          const ux = slipX / slipSpeed;
          const uy = slipY / slipSpeed;
          if (slipSpeed <= maxDeltaSlip) {
            const frac = 2 / 7;
            b.vx -= slipX * frac;
            b.vy -= slipY * frac;
            b.wy = b.vx / ballR;
            b.wx = -b.vy / ballR;
          } else {
            const dv = muSlide * subDt;
            b.vx -= ux * dv;
            b.vy -= uy * dv;
            b.wy += ux * ((2.5 * dv) / ballR);
            b.wx -= uy * ((2.5 * dv) / ballR);
          }
        } else {
          const linSpeed = Math.hypot(b.vx, b.vy);
          if (linSpeed > 0) {
            const rollDecel = (62 + 0.06 * linSpeed) * subDt;
            if (linSpeed <= rollDecel) {
              b.vx = 0;
              b.vy = 0;
              b.wx = 0;
              b.wy = 0;
            } else {
              const factor = (linSpeed - rollDecel) / linSpeed;
              b.vx *= factor;
              b.vy *= factor;
              b.wy = b.vx / ballR;
              b.wx = -b.vy / ballR;
            }
          } else {
            b.wx = 0;
            b.wy = 0;
          }
        }

        if (Math.abs(b.wz) > 0.05) {
          b.wz *= Math.max(0, 1 - 2.3 * subDt);
        } else {
          b.wz = 0;
        }
      }

      for (let i = 0; i < n; i++) {
        const b = simBalls[i];
        if (b.pocketed) continue;
        for (const jaw of JAW_BUMPERS) {
          const dx = b.x - jaw.x;
          const dy = b.y - jaw.y;
          const minJaw = ballR + jaw.r;
          const distSq = dx * dx + dy * dy;
          if (distSq >= minJaw * minJaw || distSq < 1e-8) continue;
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = jaw.x + nx * minJaw;
          b.y = jaw.y + ny * minJaw;
          applyCushion(b, nx, ny, eJaw);
        }
      }

      for (let i = 0; i < n; i++) {
        const b = simBalls[i];
        if (b.pocketed) continue;
        const inVertWallRange = b.y >= FELT_Y + CORNER_CUT && b.y <= FELT_B - CORNER_CUT;
        const inHorizWallRange =
          (b.x >= FELT_X + CORNER_CUT && b.x <= MID_X - SIDE_CUT) ||
          (b.x >= MID_X + SIDE_CUT && b.x <= FELT_R - CORNER_CUT);

        if (inVertWallRange) {
          if (b.x - ballR < FELT_X) {
            b.x = FELT_X + ballR;
            applyCushion(b, 1, 0, eWall);
          } else if (b.x + ballR > FELT_R) {
            b.x = FELT_R - ballR;
            applyCushion(b, -1, 0, eWall);
          }
        }

        if (inHorizWallRange) {
          if (b.y - ballR < FELT_Y) {
            b.y = FELT_Y + ballR;
            applyCushion(b, 0, 1, eWall);
          } else if (b.y + ballR > FELT_B) {
            b.y = FELT_B - ballR;
            applyCushion(b, 0, -1, eWall);
          }
        }
      }

      // Capture only after jaw and cushion contacts. This lets a marginal
      // entry rattle off the mouth before the pocket accepts the ball.
      for (let i = 0; i < n; i++) {
        const b = simBalls[i];
        if (b.pocketed) continue;
        for (const p of POCKETS) {
          const d = Math.hypot(b.x - p.captureX, b.y - p.captureY);
          const pastBackstop =
            p.kind === 'corner'
              ? ((p.id === 'tl' && b.x < FELT_X - 4 && b.y < FELT_Y + CORNER_CUT) ||
                  (p.id === 'tl' && b.y < FELT_Y - 4 && b.x < FELT_X + CORNER_CUT) ||
                  (p.id === 'tr' && b.x > FELT_R + 4 && b.y < FELT_Y + CORNER_CUT) ||
                  (p.id === 'tr' && b.y < FELT_Y - 4 && b.x > FELT_R - CORNER_CUT) ||
                  (p.id === 'bl' && b.x < FELT_X - 4 && b.y > FELT_B - CORNER_CUT) ||
                  (p.id === 'bl' && b.y > FELT_B + 4 && b.x < FELT_X + CORNER_CUT) ||
                  (p.id === 'br' && b.x > FELT_R + 4 && b.y > FELT_B - CORNER_CUT) ||
                  (p.id === 'br' && b.y > FELT_B + 4 && b.x > FELT_R - CORNER_CUT))
              : (p.id === 'tm' && b.y < FELT_Y - 5 && Math.abs(b.x - MID_X) < SIDE_CUT) ||
                (p.id === 'bm' && b.y > FELT_B + 5 && Math.abs(b.x - MID_X) < SIDE_CUT);

          if (d < p.captureR || pastBackstop) {
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            b.wx = 0;
            b.wy = 0;
            b.wz = 0;
            ballPaths[b.num].push({ x: p.x, y: p.y });
            if (b.num === 0) {
              scratched = true;
              scratchPocket = p;
              path.push({ x: p.x, y: p.y });
              return {
                path,
                ballPaths,
                finalX: p.x,
                finalY: p.y,
                scratched: true,
                scratchPocket,
              };
            }
            break;
          }
        }
      }
    }

    for (const b of simBalls) {
      if (b.pocketed) continue;
      const last = lastBallPathPositions.get(b.num);
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 12) {
        ballPaths[b.num].push({ x: b.x, y: b.y });
        lastBallPathPositions.set(b.num, { x: b.x, y: b.y });
      }
    }

    if (Math.hypot(cue.x - lastPathX, cue.y - lastPathY) >= 12) {
      path.push({ x: cue.x, y: cue.y });
      lastPathX = cue.x;
      lastPathY = cue.y;
    }

    const anyMoving = simBalls.some(
      (b) =>
        !b.pocketed &&
        (Math.abs(b.vx) > 2.2 ||
          Math.abs(b.vy) > 2.2 ||
          Math.hypot(b.wx, b.wy) > 0.35)
    );
    if (!anyMoving) break;
  }

  path.push({ x: cue.x, y: cue.y });
  for (const b of simBalls) {
    if (!b.pocketed) {
      const last = lastBallPathPositions.get(b.num);
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) > 0.1) {
        ballPaths[b.num].push({ x: b.x, y: b.y });
      }
    }
  }
  return { path, ballPaths, finalX: cue.x, finalY: cue.y, scratched, scratchPocket };
}

function isSegmentBlocked(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  balls: Ball[],
  ignoreNums: Set<number>,
  ballR = BALL_R
): boolean {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-4) return false;

  for (const b of balls) {
    if (b.pocketed || ignoreNums.has(b.num)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - x1) * vx + (b.y - y1) * vy) / lenSq));
    const px = x1 + t * vx;
    const py = y1 + t * vy;
    const dist = Math.hypot(b.x - px, b.y - py);
    if (dist < ballR * 2.02) return true;
  }
  return false;
}

function findSafeSpot(
  preferredX: number,
  preferredY: number,
  balls: Ball[],
  ignoreNum: number,
  maxXLimit = FELT_R - BALL_R - 2,
  ballR = BALL_R
): { x: number; y: number } {
  const minX = FELT_X + ballR + 2;
  const maxX = Math.min(FELT_R - ballR - 2, maxXLimit);
  const minY = FELT_Y + ballR + 2;
  const maxY = FELT_B - ballR - 2;
  const clamp = (x: number, y: number) => ({
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  });
  const isClear = (x: number, y: number) =>
    balls.every(
      (b) => b.pocketed || b.num === ignoreNum || Math.hypot(b.x - x, b.y - y) > ballR * 2.15
    );

  const pref = clamp(preferredX, preferredY);
  if (isClear(pref.x, pref.y)) return pref;

  // Scan along +x toward the foot rail first (standard spot-clearing rule)
  for (let x = pref.x + 4; x <= maxX; x += 4) {
    if (isClear(x, pref.y)) return { x, y: pref.y };
  }

  // Fallback spiral scan across allowed felt zone
  for (let r = 12; r <= FELT_W; r += 12) {
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2;
      const cand = clamp(pref.x + Math.cos(ang) * r, pref.y + Math.sin(ang) * r);
      if (isClear(cand.x, cand.y)) return cand;
    }
  }

  return pref;
}

function respotSnookerColor(ball: Ball, balls: Ball[]) {
  if (!isSnookerColor(ball.num)) return;
  const isSpotClear = (x: number, y: number) =>
    balls.every(
      (b) =>
        b.pocketed || b.num === ball.num || Math.hypot(b.x - x, b.y - y) > SNOOKER_BALL_R * 2.08
    );

  const ownSpot = SNOOKER_COLOR_SPOTS[ball.num];
  let chosen: { x: number; y: number } | null = null;

  if (isSpotClear(ownSpot.x, ownSpot.y)) {
    chosen = { x: ownSpot.x, y: ownSpot.y };
  } else {
    for (const num of [7, 6, 5, 4, 3, 2] as const) {
      const cand = SNOOKER_COLOR_SPOTS[num];
      if (isSpotClear(cand.x, cand.y)) {
        chosen = { x: cand.x, y: cand.y };
        break;
      }
    }
  }

  if (!chosen) {
    const maxX = FELT_R - SNOOKER_BALL_R - 2;
    for (let x = ownSpot.x + 2; x <= maxX; x += 2) {
      if (isSpotClear(x, ownSpot.y)) {
        chosen = { x, y: ownSpot.y };
        break;
      }
    }
  }

  if (!chosen) {
    chosen = findSafeSpot(ownSpot.x, ownSpot.y, balls, ball.num, FELT_R - SNOOKER_BALL_R - 2, SNOOKER_BALL_R);
  }

  ball.pocketed = false;
  ball.x = chosen.x;
  ball.y = chosen.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.wx = 0;
  ball.wy = 0;
  ball.wz = 0;
  ball.dropAnim = 0;
}

function isPlayerOnEightNow(sim: {
  mode: PoolMode;
  phase: PlayPhase;
  turn: TurnOwner;
  playerSuit: BallSuit | null;
  balls: Ball[];
}): boolean {
  if (sim.mode !== 'vs-ai' || sim.phase !== 'aiming' || sim.turn !== 'player' || !sim.playerSuit) {
    return false;
  }
  return !sim.balls.some(
    (b) => !b.pocketed && b.num !== 0 && b.num !== 8 && getBallSuit(b.num) === sim.playerSuit
  );
}

export const BilliardsGame: React.FC<{ onStatsChange?: (s: PoolStats) => void }> = ({
  onStatsChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<PoolMode>('vs-ai');
  const [phase, setPhase] = useState<PlayPhase>('aiming');
  const [turn, setTurn] = useState<TurnOwner>('player');
  const [playerSuit, setPlayerSuit] = useState<BallSuit | null>(null);
  const [shotCount, setShotCount] = useState(0);
  const [statusBanner, setStatusBanner] = useState<string>(
    '开球回合：需有球入袋或至少 4 颗目标球碰库，拖动球杆蓄力击球'
  );
  const [powerSlider, setPowerSlider] = useState(65);
  const [dragCharge, setDragCharge] = useState<number | null>(null);
  const [aimLocked, setAimLocked] = useState(false);
  const [longAimGuide, setLongAimGuide] = useState(false);
  const [soloUndoCount, setSoloUndoCount] = useState(0);
  const [activeDrillId, setActiveDrillId] = useState<string>(DRILL_SCENARIOS[0].id);
  const [cuePlaceBehindLine, setCuePlaceBehindLine] = useState(false);
  const [bgmOn, setBgmOn] = useState(() => soundFX.bgmEnabled);
  const [tipOffset, setTipOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [tipModalOpen, setTipModalOpen] = useState(false);
  const [tipScrubbing, setTipScrubbing] = useState(false);
  const tipModalDraggingRef = useRef(false);
  const tipPadGestureRef = useRef<{
    active: boolean;
    scrubbing: boolean;
    startX: number;
    startY: number;
    pointerId: number | null;
    timer: number | null;
  }>({
    active: false,
    scrubbing: false,
    startX: 0,
    startY: 0,
    pointerId: null,
    timer: null,
  });
  const [stats, setStats] = useState<PoolStats>(() => loadPoolStats());
  const [pocketedSnapshot, setPocketedSnapshot] = useState<number[]>([]);
  const [snookerHud, setSnookerHud] = useState<SnookerHud>({
    playerScore: 0,
    aiScore: 0,
    currentBreak: 0,
    breakBalls: [],
    target: 'red',
    remainingReds: 15,
    remainingPoints: 147,
    respottedBlack: false,
  });
  const [winner, setWinner] = useState<{
    title: string;
    detail: string;
    isPlayerWin: boolean;
  } | null>(null);

  const tipOffsetRef = useRef(tipOffset);
  tipOffsetRef.current = tipOffset;

  const longAimGuideRef = useRef(longAimGuide);
  longAimGuideRef.current = longAimGuide;

  const powerSliderRef = useRef(powerSlider);
  powerSliderRef.current = powerSlider;

  const cuePredCacheRef = useRef<{ key: string; pred: CuePrediction } | null>(null);

  const statsRef = useRef(stats);
  statsRef.current = stats;

  const powerGaugeRef = useRef<HTMLDivElement | null>(null);
  const gaugeDragRef = useRef<{ active: boolean; startY: number; pointerId: number | null }>({
    active: false,
    startY: 0,
    pointerId: null,
  });

  const simRef = useRef({
    balls: createInitialRack(),
    effects: [] as ImpactEffect[],
    activePairs: new Uint8Array(24 * 24),
    mode: 'vs-ai' as PoolMode,
    phase: 'aiming' as PlayPhase,
    turn: 'player' as TurnOwner,
    playerSuit: null as BallSuit | null,
    shotCount: 0,
    aimAngle: 0,
    aimLocked: false,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    pullRatio: 0,
    aiPullRatio: 0,
    aiTipY: 0,
    pointerX: FELT_X + 585,
    pointerY: FELT_Y + FELT_H / 2,
    isBreakShot: true,
    breakCushionBalls: new Set<number>(),
    cuePlaceBehindLine: false,
    mustHitPastHeadstring: false,
    firstHitBehindHeadstring: false,
    cushionHitAfterContact: false,
    firstHitNum: null as number | null,
    pocketedThisTurn: [] as number[],
    snookerPlayerScore: 0,
    snookerAiScore: 0,
    snookerCurrentBreak: 0,
    snookerBreakBalls: [] as number[],
    snookerTarget: 'red' as SnookerTarget,
    snookerRespottedBlack: false,
    drillId: DRILL_SCENARIOS[0].id,
    simRevision: 0,
    needsRedraw: true,
    lastDragPct: -1,
  });

  const aiTimerRef = useRef<number | null>(null);
  const aiStrikeTimerRef = useRef<number | null>(null);
  const soloHistoryRef = useRef<SoloUndoSnapshot[]>([]);

  const clearAiTimers = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (aiStrikeTimerRef.current !== null) {
      window.clearTimeout(aiStrikeTimerRef.current);
      aiStrikeTimerRef.current = null;
    }
  }, []);

  const syncPocketedUI = useCallback(() => {
    const potted = simRef.current.balls
      .filter((b) => b.pocketed && b.num !== 0)
      .map((b) => b.num)
      .sort((a, b) => a - b);
    setPocketedSnapshot(potted);
  }, []);

  const syncSnookerUI = useCallback(() => {
    const sim = simRef.current;
    const remainingReds = sim.balls.filter((b) => !b.pocketed && isSnookerRed(b.num)).length;
    setSnookerHud({
      playerScore: sim.snookerPlayerScore,
      aiScore: sim.snookerAiScore,
      currentBreak: sim.snookerCurrentBreak,
      breakBalls: [...sim.snookerBreakBalls],
      target: sim.snookerTarget,
      remainingReds,
      remainingPoints: getSnookerRemainingPoints(sim.balls, sim.snookerTarget),
      respottedBlack: sim.snookerRespottedBlack,
    });
  }, []);

  const startNewGame = useCallback(
    (nextMode?: PoolMode, nextDrillId?: string) => {
      clearAiTimers();
      const activeMode = nextMode ?? simRef.current.mode;
      const drillId = nextDrillId ?? simRef.current.drillId;
      const drill = DRILL_SCENARIOS.find((d) => d.id === drillId) ?? DRILL_SCENARIOS[0];
      const initialBalls =
        activeMode === 'snooker'
          ? createSnookerRack()
          : activeMode === 'drills'
            ? createDrillRack(drill)
            : createInitialRack();
      const nextRev = simRef.current.simRevision + 1;
      simRef.current = {
        balls: initialBalls,
        effects: [],
        activePairs: new Uint8Array(24 * 24),
        mode: activeMode,
        phase: 'aiming',
        turn: 'player',
        playerSuit: null,
        shotCount: 0,
        aimAngle: 0,
        aimLocked: false,
        isDragging: false,
        dragStartX: 0,
        dragStartY: 0,
        pullRatio: 0,
        aiPullRatio: 0,
        aiTipY: 0,
        pointerX: FELT_X + 585,
        pointerY: FELT_Y + FELT_H / 2,
        isBreakShot: true,
        breakCushionBalls: new Set<number>(),
        cuePlaceBehindLine: false,
        mustHitPastHeadstring: false,
        firstHitBehindHeadstring: false,
        cushionHitAfterContact: false,
        firstHitNum: null,
        pocketedThisTurn: [],
        snookerPlayerScore: 0,
        snookerAiScore: 0,
        snookerCurrentBreak: 0,
        snookerBreakBalls: [],
        snookerTarget: 'red',
        snookerRespottedBlack: false,
        drillId: drill.id,
        simRevision: nextRev,
        needsRedraw: true,
        lastDragPct: -1,
      };
      cuePredCacheRef.current = null;
      setMode(activeMode);
      setActiveDrillId(drill.id);
      setPhase('aiming');
      setTurn('player');
      setPlayerSuit(null);
      setShotCount(0);
      setDragCharge(null);
      setAimLocked(false);
      setCuePlaceBehindLine(false);
      setWinner(null);
      setPocketedSnapshot([]);
      soloHistoryRef.current = [];
      setSoloUndoCount(0);
      if (activeMode === 'drills') {
        setTipOffset(drill.recommendedTip ?? { x: 0, y: 0 });
      } else if (nextMode && nextMode !== 'drills') {
        setTipOffset({ x: 0, y: 0 });
      }
      syncSnookerUI();
      setStatusBanner(
        activeMode === 'vs-ai'
          ? '开球回合：需有球入袋或至少 4 颗目标球碰库，拖动球杆蓄力击球'
          : activeMode === 'snooker'
            ? '斯诺克开球：白球位于 D 区，请先击打红球（可安全轻推开球）'
            : activeMode === 'drills'
              ? `残局特训【${drill.title}】：${drill.tip}`
              : '单人清台：拖动球杆瞄准蓄力，尽量用更少杆数清空台面'
      );
    },
    [clearAiTimers, syncSnookerUI]
  );

  const strikeCueBall = useCallback(
    (angle: number, power01: number, overrideTip?: { x: number; y: number }) => {
      const sim = simRef.current;
      const cue = sim.balls[0];
      if (!cue || cue.pocketed) return;

      if (sim.mode === 'solo' || sim.mode === 'drills') {
        soloHistoryRef.current.push({
          balls: sim.balls.map((b) => ({
            ...b,
            vx: 0,
            vy: 0,
            wx: 0,
            wy: 0,
            wz: 0,
            dropAnim: 0,
            q: [...b.q] as Quat,
          })),
          shotCount: sim.shotCount,
          isBreakShot: sim.isBreakShot,
          aimAngle: sim.aimAngle,
        });
        setSoloUndoCount(soloHistoryRef.current.length);
      }

      const ballR = getBallR(sim.mode);
      const clampedPower = Math.max(0.12, Math.min(1, power01));
      const powerCurve = Math.pow(clampedPower, 1.35);
      const speed = 190 + powerCurve * 2260;

      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      cue.vx = dirX * speed;
      cue.vy = dirY * speed;

      // Apply authentic 3D spin from cue tip contact (follow/draw/side english)
      const tip = overrideTip ?? tipOffsetRef.current;
      const rollRate = speed / ballR;
      const forwardSpinMag = tip.y >= 0 ? rollRate * (tip.y * 1.75) : rollRate * (tip.y * 2.1);
      cue.wx = -dirY * forwardSpinMag;
      cue.wy = dirX * forwardSpinMag;
      // Canvas top-down view: +wz rotates clockwise, so right english (tip.x > 0) produces CCW spin (wz < 0)
      cue.wz = -tip.x * 26 * clampedPower;

      sim.activePairs.fill(0);

      sim.effects.push({
        x: cue.x,
        y: cue.y,
        age: 0,
        maxAge: 0.28,
        maxR: ballR * (1.7 + clampedPower * 0.9),
        color: 'rgba(248, 250, 252, 0.55)',
      });

      sim.firstHitNum = null;
      sim.firstHitBehindHeadstring = false;
      sim.breakCushionBalls.clear();
      sim.cushionHitAfterContact = false;
      sim.pocketedThisTurn = [];
      sim.isDragging = false;
      sim.pullRatio = 0;
      sim.aiPullRatio = 0;
      sim.aimLocked = false;
      sim.lastDragPct = -1;
      sim.needsRedraw = true;
      sim.phase = 'shooting';
      sim.shotCount += 1;

      setShotCount(sim.shotCount);
      setDragCharge(null);
      setAimLocked(false);
      setPhase('shooting');
      soundFX.cueStrike(clampedPower, getTablePan(cue.x));
    },
    []
  );

  const scheduleAiTurn = useCallback(
    (ballInHand = false, behindLine = false, bannerOverride?: string) => {
      clearAiTimers();
      const sim = simRef.current;
      sim.phase = 'ai-thinking';
      sim.turn = 'ai';
      sim.needsRedraw = true;
      setPhase('ai-thinking');
      setTurn('ai');
      setStatusBanner(
        bannerOverride ??
          (sim.mode === 'snooker'
            ? ballInHand
              ? '电脑正在 D 区放置白球...'
              : `电脑正在观察台面，目标：${getSnookerTargetLabel(sim.snookerTarget)}...`
            : behindLine
              ? '电脑正在放置开球线后自由球...'
              : '电脑正在观察台面球型与袋角线路...')
      );

    aiTimerRef.current = window.setTimeout(() => {
      const s = simRef.current;
      if (s.phase !== 'ai-thinking') return;

      const ballR = getBallR(s.mode);
      const isSnooker = s.mode === 'snooker';
      const aiSuit: BallSuit | null =
        s.playerSuit === 'solid' ? 'stripe' : s.playerSuit === 'stripe' ? 'solid' : null;
      const aiRemainingSuitBalls = s.balls.filter(
        (b) => !b.pocketed && b.num !== 0 && b.num !== 8 && (!aiSuit || getBallSuit(b.num) === aiSuit)
      );
      const aiOnEight = !isSnooker && aiRemainingSuitBalls.length === 0;
      const targets = isSnooker
        ? s.balls.filter((b) => !b.pocketed && isLegalSnookerTarget(b.num, s.snookerTarget))
        : !aiOnEight
          ? aiRemainingSuitBalls
          : s.balls.filter((b) => !b.pocketed && b.num === 8);

      const cue = s.balls[0];
      if (cue.pocketed || ballInHand) {
        let placedSpot: { x: number; y: number } | null = null;
        let bestSpotDist = Infinity;

        if (isSnooker) {
          const dCandidates = [
            { x: SNOOKER_BAULK_X - 24, y: MID_Y },
            { x: SNOOKER_BAULK_X - 30, y: MID_Y - 28 },
            { x: SNOOKER_BAULK_X - 30, y: MID_Y + 28 },
            { x: SNOOKER_BAULK_X - 45, y: MID_Y },
            { x: SNOOKER_BAULK_X - 18, y: MID_Y - 46 },
            { x: SNOOKER_BAULK_X - 18, y: MID_Y + 46 },
          ];

          for (const target of targets) {
            for (const pocket of POCKETS) {
              const toPocketX = pocket.aimX - target.x;
              const toPocketY = pocket.aimY - target.y;
              const distToPocket = Math.hypot(toPocketX, toPocketY);
              if (distToPocket < 1) continue;
              const nx = toPocketX / distToPocket;
              const ny = toPocketY / distToPocket;
              const ghostX = target.x - nx * ballR * 2;
              const ghostY = target.y - ny * ballR * 2;
              if (
                isSegmentBlocked(
                  target.x,
                  target.y,
                  pocket.aimX,
                  pocket.aimY,
                  s.balls,
                  new Set([0, target.num]),
                  ballR
                )
              ) {
                continue;
              }
              const proj = clampToSnookerD(ghostX - nx * 120, ghostY - ny * 120);
              const clear = s.balls.every(
                (b) =>
                  b.num === 0 || b.pocketed || Math.hypot(b.x - proj.x, b.y - proj.y) > ballR * 2.08
              );
              if (
                clear &&
                !isSegmentBlocked(proj.x, proj.y, ghostX, ghostY, s.balls, new Set([0, target.num]), ballR) &&
                distToPocket < bestSpotDist
              ) {
                bestSpotDist = distToPocket;
                placedSpot = proj;
              }
            }
          }

          if (!placedSpot) {
            placedSpot =
              dCandidates.find((pt) =>
                s.balls.every(
                  (b) =>
                    b.num === 0 || b.pocketed || Math.hypot(b.x - pt.x, b.y - pt.y) > ballR * 2.08
                )
              ) ?? clampToSnookerD(SNOOKER_BAULK_X - 24, MID_Y);
          }
          s.mustHitPastHeadstring = false;
        } else {
          const maxPlaceX = behindLine ? HEADSTRING_X - ballR : FELT_R - ballR - 2;
          const targetsPastLine = behindLine
            ? targets.filter((t) => t.x >= HEADSTRING_X)
            : targets;
          const placeTargets = targetsPastLine.length > 0 ? targetsPastLine : targets;

          for (const target of placeTargets) {
            for (const pocket of POCKETS) {
              const toPocketX = pocket.aimX - target.x;
              const toPocketY = pocket.aimY - target.y;
              const distToPocket = Math.hypot(toPocketX, toPocketY);
              if (distToPocket < 1) continue;

              const nx = toPocketX / distToPocket;
              const ny = toPocketY / distToPocket;
              const ghostX = target.x - nx * ballR * 2;
              const ghostY = target.y - ny * ballR * 2;

              if (
                ghostX < FELT_X + ballR ||
                ghostX > FELT_R - ballR ||
                ghostY < FELT_Y + ballR ||
                ghostY > FELT_B - ballR
              ) {
                continue;
              }

              const ignore1 = new Set([0, target.num]);
              if (
                isSegmentBlocked(target.x, target.y, pocket.aimX, pocket.aimY, s.balls, ignore1, ballR)
              ) {
                continue;
              }

              const px = ghostX - nx * 110;
              const py = ghostY - ny * 110;
              if (
                px < FELT_X + ballR + 2 ||
                px > maxPlaceX ||
                py < FELT_Y + ballR + 2 ||
                py > FELT_B - ballR - 2
              ) {
                continue;
              }

              const clear = s.balls.every(
                (b) => b.num === 0 || b.pocketed || Math.hypot(b.x - px, b.y - py) > ballR * 2.15
              );
              if (!clear) continue;
              if (isSegmentBlocked(px, py, ghostX, ghostY, s.balls, ignore1, ballR)) continue;

              if (distToPocket < bestSpotDist) {
                bestSpotDist = distToPocket;
                placedSpot = { x: px, y: py };
              }
            }
          }

          if (!placedSpot) {
            const candidates = [
              { x: FELT_X + 140, y: FELT_Y + FELT_H / 2 },
              { x: HEADSTRING_X - 24, y: FELT_Y + 130 },
              { x: HEADSTRING_X - 24, y: FELT_Y + 270 },
              { x: FELT_X + 420, y: FELT_Y + 200 },
            ].filter((pt) => pt.x <= maxPlaceX);
            placedSpot =
              candidates.find((pt) =>
                s.balls.every(
                  (b) => b.num === 0 || b.pocketed || Math.hypot(b.x - pt.x, b.y - pt.y) > ballR * 2.15
                )
              ) ?? findSafeSpot(FELT_X + 140, FELT_Y + FELT_H / 2, s.balls, 0, maxPlaceX, ballR);
          }
          s.mustHitPastHeadstring = behindLine;
        }

        cue.x = placedSpot.x;
        cue.y = placedSpot.y;
        cue.vx = 0;
        cue.vy = 0;
        cue.wx = 0;
        cue.wy = 0;
        cue.wz = 0;
        cue.pocketed = false;
      }

      const activeTargets =
        !isSnooker && s.mustHitPastHeadstring && targets.some((t) => t.x >= HEADSTRING_X)
          ? targets.filter((t) => t.x >= HEADSTRING_X)
          : targets;

      let bestScore = -Infinity;
      let bestAngle = 0;
      let bestPower = 0.65;
      let bestAlign = 0;
      let chosenTargetNum: number | null = null;

      for (const target of activeTargets) {
        for (const pocket of POCKETS) {
          const toPocketX = pocket.aimX - target.x;
          const toPocketY = pocket.aimY - target.y;
          const distToPocket = Math.hypot(toPocketX, toPocketY);
          if (distToPocket < 1) continue;

          const nx = toPocketX / distToPocket;
          const ny = toPocketY / distToPocket;
          const ghostX = target.x - nx * ballR * 2;
          const ghostY = target.y - ny * ballR * 2;

          if (
            ghostX < FELT_X + ballR ||
            ghostX > FELT_R - ballR ||
            ghostY < FELT_Y + ballR ||
            ghostY > FELT_B - ballR
          ) {
            continue;
          }

          const toGhostX = ghostX - cue.x;
          const toGhostY = ghostY - cue.y;
          const distCueToGhost = Math.hypot(toGhostX, toGhostY);
          if (distCueToGhost < 1) continue;

          const align = (toGhostX / distCueToGhost) * nx + (toGhostY / distCueToGhost) * ny;
          if (align < 0.25) continue;

          const ignore1 = new Set([0, target.num]);
          if (isSegmentBlocked(cue.x, cue.y, ghostX, ghostY, s.balls, ignore1, ballR)) continue;
          if (isSegmentBlocked(target.x, target.y, pocket.aimX, pocket.aimY, s.balls, ignore1, ballR)) {
            continue;
          }

          const valueBonus =
            isSnooker && s.snookerTarget === 'color' ? getSnookerBallValue(target.num) * 5 : 0;
          const score = align * 120 - distToPocket * 0.14 - distCueToGhost * 0.08 + valueBonus;
          if (score > bestScore) {
            bestScore = score;
            bestAlign = align;
            chosenTargetNum = target.num;
            bestAngle = Math.atan2(toGhostY, toGhostX);
            bestPower = Math.min(0.88, Math.max(0.42, (distToPocket + distCueToGhost) / 720));
          }
        }
      }

      if (bestScore === -Infinity && activeTargets.length > 0) {
        const clearTargets = activeTargets.filter(
          (t) => !isSegmentBlocked(cue.x, cue.y, t.x, t.y, s.balls, new Set([0, t.num]), ballR)
        );
        const pool = clearTargets.length > 0 ? clearTargets : activeTargets;
        const nearest = pool.reduce((a, b) =>
          Math.hypot(a.x - cue.x, a.y - cue.y) < Math.hypot(b.x - cue.x, b.y - cue.y) ? a : b
        );
        chosenTargetNum = nearest.num;
        bestAngle = Math.atan2(nearest.y - cue.y, nearest.x - cue.x);
        bestPower = isSnooker ? 0.42 : 0.56;
      }

      if (isSnooker && chosenTargetNum !== null) {
        const label =
          s.snookerTarget === 'color'
            ? `${getSnookerBallName(chosenTargetNum)}(${getSnookerBallValue(chosenTargetNum)}分)`
            : getSnookerTargetLabel(s.snookerTarget);
        setStatusBanner(`电脑正在瞄准${label}...`);
      } else if (aiOnEight) {
        setStatusBanner('电脑正在瞄准黑8...');
      }

      const jitter = (Math.random() - 0.5) * 0.024;
      const finalAngle = bestAngle + jitter;
      const aiTipY = bestScore > -Infinity && bestAlign > 0.92 ? -0.15 : 0.1;
      s.aimAngle = finalAngle;
      s.aiPullRatio = bestPower;
      s.aiTipY = aiTipY;
      s.needsRedraw = true;

      aiStrikeTimerRef.current = window.setTimeout(() => {
        if (simRef.current.phase !== 'ai-thinking') return;
        strikeCueBall(finalAngle, bestPower, { x: 0, y: aiTipY });
      }, 420);
    }, 850);
  }, [clearAiTimers, strikeCueBall]);

  const resolveTurn = useCallback(() => {
    const sim = simRef.current;
    sim.simRevision += 1;
    cuePredCacheRef.current = null;
    sim.needsRedraw = true;
    const wasBreakShot = sim.isBreakShot;
    sim.isBreakShot = false;
    const requiredPastLine = sim.mustHitPastHeadstring;
    sim.mustHitPastHeadstring = false;

    const cue = sim.balls[0];
    const scratched = cue.pocketed;
    const potted = sim.pocketedThisTurn.filter((n) => n !== 0);
    const pottedEight = potted.includes(8);
    const shooter = sim.turn;

    syncPocketedUI();

    if (sim.mode === 'snooker') {
      const target = sim.snookerTarget;
      const firstHit = sim.firstHitNum;
      let foulReason = '';

      if (scratched) {
        foulReason = '白球落袋犯规';
      } else if (firstHit === null) {
        foulReason = '未击中任何目标球';
      } else if (!isLegalSnookerTarget(firstHit, target)) {
        if (target === 'red') {
          foulReason = `目标为红球，误先击中${getSnookerBallName(firstHit)}`;
        } else if (target === 'color') {
          foulReason = '目标为彩球，误先击中红球';
        } else {
          foulReason = `清彩阶段需先击打${getSnookerBallName(target)}`;
        }
      } else if (target === 'red' && potted.some(isSnookerColor)) {
        foulReason = '击打红球时误进彩球';
      } else if (target === 'color') {
        if (potted.some(isSnookerRed)) {
          foulReason = '击打彩球时误进红球';
        } else if (potted.length > 1) {
          foulReason = '同时打进多颗彩球';
        } else if (potted.some((n) => n !== firstHit)) {
          foulReason = '打进非指定彩球';
        }
      } else if (typeof target === 'number' && potted.some((n) => n !== target)) {
        foulReason = '清彩阶段误进其他球';
      }

      const finishSnookerFrame = (reason: string) => {
        const pScore = sim.snookerPlayerScore;
        const aScore = sim.snookerAiScore;
        const playerWins = pScore > aScore;

        sim.phase = 'game-over';
        setPhase('game-over');
        syncSnookerUI();

        if (playerWins) {
          soundFX.victory();
          const currentStats = statsRef.current;
          const nextStats: PoolStats = {
            ...currentStats,
            snookerWins: currentStats.snookerWins + 1,
          };
          setStats(nextStats);
          savePoolStats(nextStats);
          onStatsChange?.(nextStats);
        } else {
          soundFX.missThud();
        }

        setWinner({
          title: playerWins ? '斯诺克单局获胜！' : '电脑赢得本局',
          detail: `${reason} · 最终比分 你 ${pScore} : ${aScore} 电脑`,
          isPlayerWin: playerWins,
        });
      };

      const startRespottedBlack = (nextTurn: TurnOwner) => {
        const blackBall = sim.balls.find((b) => b.num === 7);
        if (blackBall) {
          respotSnookerColor(blackBall, sim.balls);
        }
        cue.pocketed = true;
        cue.vx = 0;
        cue.vy = 0;
        cue.wx = 0;
        cue.wy = 0;
        cue.wz = 0;
        sim.snookerTarget = 7;
        sim.snookerRespottedBlack = true;
        sim.snookerCurrentBreak = 0;
        sim.snookerBreakBalls = [];
        syncSnookerUI();
        syncPocketedUI();

        if (nextTurn === 'player') {
          sim.turn = 'player';
          sim.phase = 'placing-cue';
          setTurn('player');
          setPhase('placing-cue');
          setStatusBanner('双方战平！进入争黑阶段，请你在 D 区放置白球');
        } else {
          scheduleAiTurn(true, false, '双方战平！进入争黑阶段，电脑正在 D 区放置白球...');
        }
      };

      if (foulReason) {
        const involved: number[] = [4];
        if (typeof target === 'number') involved.push(target);
        if (firstHit !== null) involved.push(getSnookerBallValue(firstHit));
        for (const n of potted) involved.push(getSnookerBallValue(n));
        const penalty = Math.max(...involved);

        if (shooter === 'player') {
          sim.snookerAiScore += penalty;
        } else {
          sim.snookerPlayerScore += penalty;
        }
        sim.snookerCurrentBreak = 0;
        sim.snookerBreakBalls = [];

        for (const n of potted) {
          if (isSnookerColor(n)) {
            const colorBall = sim.balls.find((b) => b.num === n);
            if (colorBall) respotSnookerColor(colorBall, sim.balls);
          }
        }

        const remainingReds = sim.balls.filter((b) => !b.pocketed && isSnookerRed(b.num)).length;
        const onlyBlackLeft =
          remainingReds === 0 &&
          sim.balls.every((b) => b.pocketed || b.num === 0 || b.num === 7);
        const nextTurn: TurnOwner = shooter === 'player' ? 'ai' : 'player';

        if (target === 7 && onlyBlackLeft) {
          if (sim.snookerPlayerScore === sim.snookerAiScore) {
            startRespottedBlack(nextTurn);
          } else {
            finishSnookerFrame(
              `${shooter === 'player' ? '你' : '电脑'}在黑球阶段${foulReason}（罚 ${penalty} 分）`
            );
          }
          return;
        }

        sim.snookerTarget =
          remainingReds > 0 ? 'red' : (getNextSnookerClearanceTarget(sim.balls) ?? 7);
        syncSnookerUI();
        syncPocketedUI();

        const actor = shooter === 'player' ? '你' : '电脑';
        if (nextTurn === 'player') {
          sim.turn = 'player';
          setTurn('player');
          if (scratched) {
            sim.phase = 'placing-cue';
            setPhase('placing-cue');
            setStatusBanner(
              `${actor}${foulReason}，罚 ${penalty} 分！请在 D 区放置白球（当前目标：${getSnookerTargetLabel(sim.snookerTarget)}）`
            );
          } else {
            sim.phase = 'aiming';
            setPhase('aiming');
            setStatusBanner(
              `${actor}${foulReason}，罚 ${penalty} 分！轮到你击打${getSnookerTargetLabel(sim.snookerTarget)}`
            );
          }
        } else {
          scheduleAiTurn(
            scratched,
            false,
            `${actor}${foulReason}，电脑加 ${penalty} 分${scratched ? '并获 D 区自由球' : ''}...`
          );
        }
        return;
      }

      if (potted.length > 0) {
        const points =
          target === 'red' ? potted.length : getSnookerBallValue(potted[0]);
        if (shooter === 'player') {
          sim.snookerPlayerScore += points;
        } else {
          sim.snookerAiScore += points;
        }
        sim.snookerCurrentBreak += points;
        sim.snookerBreakBalls.push(...potted);

        if (
          shooter === 'player' &&
          sim.snookerCurrentBreak > statsRef.current.snookerBestBreak
        ) {
          const currentStats = statsRef.current;
          const nextStats: PoolStats = {
            ...currentStats,
            snookerBestBreak: sim.snookerCurrentBreak,
          };
          setStats(nextStats);
          savePoolStats(nextStats);
          onStatsChange?.(nextStats);
        }

        const remainingReds = sim.balls.filter((b) => !b.pocketed && isSnookerRed(b.num)).length;
        if (target === 'red') {
          sim.snookerTarget = 'color';
        } else if (target === 'color') {
          const colorBall = sim.balls.find((b) => b.num === potted[0]);
          if (colorBall) respotSnookerColor(colorBall, sim.balls);
          sim.snookerTarget =
            remainingReds > 0 ? 'red' : (getNextSnookerClearanceTarget(sim.balls) ?? 7);
        } else {
          if (target === 7) {
            if (sim.snookerPlayerScore === sim.snookerAiScore) {
              startRespottedBlack(shooter === 'player' ? 'ai' : 'player');
            } else {
              finishSnookerFrame(
                `${shooter === 'player' ? '你' : '电脑'}清台打进黑球`
              );
            }
            return;
          }
          sim.snookerTarget = getNextSnookerClearanceTarget(sim.balls) ?? 7;
        }

        syncSnookerUI();
        syncPocketedUI();
        const potName =
          target === 'red'
            ? potted.length > 1
              ? `${potted.length} 颗红球`
              : '红球'
            : getSnookerBallName(potted[0]);

        if (shooter === 'player') {
          sim.phase = 'aiming';
          setPhase('aiming');
          setStatusBanner(
            `漂亮！打进${potName}（+${points}分，单杆 ${sim.snookerCurrentBreak} 分），请继续击打${getSnookerTargetLabel(sim.snookerTarget)}`
          );
        } else {
          scheduleAiTurn(
            false,
            false,
            `电脑打进${potName}（+${points}分，单杆 ${sim.snookerCurrentBreak} 分），继续击打${getSnookerTargetLabel(sim.snookerTarget)}...`
          );
        }
        return;
      }

      // Legal shot with no ball potted
      sim.snookerCurrentBreak = 0;
      sim.snookerBreakBalls = [];
      const remainingReds = sim.balls.filter((b) => !b.pocketed && isSnookerRed(b.num)).length;
      sim.snookerTarget =
        remainingReds > 0 ? 'red' : (getNextSnookerClearanceTarget(sim.balls) ?? 7);
      syncSnookerUI();

      if (shooter === 'player') {
        scheduleAiTurn(
          false,
          false,
          `未进袋，换电脑击打${getSnookerTargetLabel(sim.snookerTarget)}...`
        );
      } else {
        sim.turn = 'player';
        sim.phase = 'aiming';
        setTurn('player');
        setPhase('aiming');
        setStatusBanner(`电脑未进袋，轮到你击打${getSnookerTargetLabel(sim.snookerTarget)}`);
      }
      return;
    }

    if (sim.mode === 'drills') {
      const drill = DRILL_SCENARIOS.find((d) => d.id === sim.drillId) ?? DRILL_SCENARIOS[0];
      const pottedBlocker = potted.some((n) => drill.blockerNums.includes(n));
      const anyBlockerPocketed = drill.blockerNums.some(
        (n) => sim.balls.find((b) => b.num === n)?.pocketed
      );
      const remainingTargets = drill.targetNums.filter(
        (n) => !sim.balls.find((b) => b.num === n)?.pocketed
      );

      if (
        drill.mustPotEightLast &&
        pottedEight &&
        (remainingTargets.some((n) => n !== 8) || scratched)
      ) {
        const eightBall = sim.balls.find((b) => b.num === 8);
        const initEight = drill.balls.find((b) => b.num === 8);
        if (eightBall && initEight) {
          const safeSpot = findSafeSpot(initEight.x, initEight.y, sim.balls, 8);
          eightBall.pocketed = false;
          eightBall.x = safeSpot.x;
          eightBall.y = safeSpot.y;
          eightBall.vx = 0;
          eightBall.vy = 0;
          eightBall.wx = 0;
          eightBall.wy = 0;
          eightBall.wz = 0;
        }
        syncPocketedUI();
        if (sim.shotCount >= drill.maxShots) {
          sim.phase = 'game-over';
          setPhase('game-over');
          soundFX.missThud();
          setWinner({
            title: '超出规定杆数',
            detail: `【${drill.title}】限 ${drill.maxShots} 杆，可撤销上一杆微调或重摆再试`,
            isPlayerWin: false,
          });
          return;
        }
        if (scratched) {
          sim.phase = 'placing-cue';
          setPhase('placing-cue');
          setStatusBanner('黑8需最后打进且白球洗袋，可按 Z 撤销重打或放置自由球');
        } else {
          sim.phase = 'aiming';
          setPhase('aiming');
          setStatusBanner('黑8需最后打进，已摆回原位，请先清理目标彩球');
        }
        return;
      }

      if (remainingTargets.length === 0 && anyBlockerPocketed) {
        sim.phase = 'game-over';
        setPhase('game-over');
        soundFX.missThud();
        setWinner({
          title: '误进障碍球',
          detail: `【${drill.title}】虽然清完目标球，但误将障碍球打入袋中，可撤销上一杆重打`,
          isPlayerWin: false,
        });
        return;
      }

      if (remainingTargets.length === 0 && !scratched && !anyBlockerPocketed) {
        sim.phase = 'game-over';
        setPhase('game-over');
        soundFX.victory();
        const currentStats = statsRef.current;
        if (!currentStats.drillsCompleted.includes(drill.id)) {
          const nextStats: PoolStats = {
            ...currentStats,
            drillsCompleted: [...currentStats.drillsCompleted, drill.id],
          };
          setStats(nextStats);
          savePoolStats(nextStats);
          onStatsChange?.(nextStats);
        }
        setWinner({
          title: sim.shotCount <= drill.parShots ? '完美通关！' : '特训过关！',
          detail: `【${drill.title}】共用了 ${sim.shotCount} 杆（完美标准 ${drill.parShots} 杆）`,
          isPlayerWin: true,
        });
        return;
      }

      if (sim.shotCount >= drill.maxShots) {
        sim.phase = 'game-over';
        setPhase('game-over');
        soundFX.missThud();
        setWinner({
          title: '超出规定杆数',
          detail: `【${drill.title}】限 ${drill.maxShots} 杆，可撤销上一杆微调或重摆再试`,
          isPlayerWin: false,
        });
        return;
      }

      if (scratched) {
        sim.phase = 'placing-cue';
        setPhase('placing-cue');
        setStatusBanner('白球落袋！可按 Z 撤销上一杆重打，或点击台面放置自由球继续');
        return;
      }

      sim.phase = 'aiming';
      setPhase('aiming');
      const leftShots = drill.maxShots - sim.shotCount;
      setStatusBanner(
        pottedBlocker
          ? `误进障碍球！还剩 ${leftShots} 杆，建议按 Z 撤销上一杆重新处理`
          : `还剩目标球 ${remainingTargets.map((n) => `${n}号`).join('、')} · 剩余 ${leftShots} 杆机会`
      );
      return;
    }

    if (sim.mode === 'solo') {
      const remainingNonEight = sim.balls.filter((b) => !b.pocketed && b.num !== 0 && b.num !== 8);

      if (pottedEight && (remainingNonEight.length > 0 || scratched)) {
        const eightBall = sim.balls.find((b) => b.num === 8);
        if (eightBall) {
          const safeSpot = findSafeSpot(FELT_X + 585, FELT_Y + FELT_H / 2, sim.balls, 8);
          eightBall.pocketed = false;
          eightBall.x = safeSpot.x;
          eightBall.y = safeSpot.y;
          eightBall.vx = 0;
          eightBall.vy = 0;
          eightBall.wx = 0;
          eightBall.wy = 0;
          eightBall.wz = 0;
        }
        syncPocketedUI();
        if (scratched) {
          sim.phase = 'placing-cue';
          setPhase('placing-cue');
          setStatusBanner(
            remainingNonEight.length === 0
              ? '最后打进黑8同时白球落袋，黑8已摆回置球点，请点击放置白球'
              : '黑8提前入袋且白球落袋，黑8已摆回，请点击放置白球'
          );
        } else {
          sim.phase = 'aiming';
          setPhase('aiming');
          setStatusBanner('黑8需最后入袋，已摆回置球点，请继续清台');
        }
        return;
      }

      if (pottedEight && remainingNonEight.length === 0 && !scratched) {
        sim.phase = 'game-over';
        setPhase('game-over');
        soundFX.victory();
        const currentStats = statsRef.current;
        const prevBest = currentStats.soloBestShots;
        const nextBest = prevBest === null ? sim.shotCount : Math.min(prevBest, sim.shotCount);
        const nextStats: PoolStats = { ...currentStats, soloBestShots: nextBest };
        setStats(nextStats);
        savePoolStats(nextStats);
        onStatsChange?.(nextStats);

        setWinner({
          title: '清台成功！',
          detail: `共用了 ${sim.shotCount} 杆清空全部球型${
            prevBest === null || sim.shotCount < prevBest ? '（刷新个人最佳）' : ''
          }`,
          isPlayerWin: true,
        });
        return;
      }

      if (scratched) {
        sim.phase = 'placing-cue';
        setPhase('placing-cue');
        setStatusBanner('白球落袋！请在台面上点击放置自由球');
        return;
      }

      sim.phase = 'aiming';
      setPhase('aiming');
      setStatusBanner(
        potted.length > 0
          ? `漂亮！打进 ${potted.map((n) => `${n}号`).join('、')}，还剩 ${
              sim.balls.filter((b) => !b.pocketed && b.num !== 0).length
            } 颗球`
          : '继续瞄准击球，清空桌面所有彩球后打进黑8'
      );
      return;
    }

    const shooterSuit: BallSuit | null =
      shooter === 'player'
        ? sim.playerSuit
        : sim.playerSuit === 'solid'
          ? 'stripe'
          : sim.playerSuit === 'stripe'
            ? 'solid'
            : null;

    const shooterRemainingBefore =
      shooterSuit === null
        ? 7
        : sim.balls.filter(
            (b) =>
              b.num !== 0 &&
              b.num !== 8 &&
              getBallSuit(b.num) === shooterSuit &&
              (!b.pocketed || potted.includes(b.num))
          ).length;

    const shooterOnEight = shooterSuit !== null && shooterRemainingBefore === 0;

    // 中式黑8：开球打进黑8不判负，摆回置球点
    if (wasBreakShot && pottedEight) {
      const eightBall = sim.balls.find((b) => b.num === 8);
      if (eightBall) {
        const safeSpot = findSafeSpot(FELT_X + 585, FELT_Y + FELT_H / 2, sim.balls, 8);
        eightBall.pocketed = false;
        eightBall.x = safeSpot.x;
        eightBall.y = safeSpot.y;
        eightBall.vx = 0;
        eightBall.vy = 0;
        eightBall.wx = 0;
        eightBall.wy = 0;
        eightBall.wz = 0;
      }
      syncPocketedUI();

      if (!scratched) {
        if (shooter === 'player') {
          sim.phase = 'aiming';
          setPhase('aiming');
          setStatusBanner('开球黑8入袋！已摆回置球点，保持开放球局，请继续击球');
        } else {
          scheduleAiTurn(false, false, '电脑开球黑8入袋，已摆回置球点，电脑继续击球...');
        }
      } else {
        const nextTurn: TurnOwner = shooter === 'player' ? 'ai' : 'player';
        if (nextTurn === 'player') {
          sim.turn = 'player';
          sim.cuePlaceBehindLine = true;
          sim.phase = 'placing-cue';
          setTurn('player');
          setCuePlaceBehindLine(true);
          setPhase('placing-cue');
          setStatusBanner('电脑开球黑8入袋且白球洗袋，黑8已摆回，轮到你放置线后自由球');
        } else {
          scheduleAiTurn(true, true, '你开球黑8入袋且白球洗袋，黑8已摆回，换电脑线后自由球');
        }
      }
      return;
    }

    if (!wasBreakShot && pottedEight) {
      const legalEightWin = shooterOnEight && !scratched && sim.firstHitNum === 8;
      const playerWins = shooter === 'player' ? legalEightWin : !legalEightWin;

      sim.phase = 'game-over';
      setPhase('game-over');

      if (playerWins) {
        soundFX.victory();
        const currentStats = statsRef.current;
        const nextStats: PoolStats = { ...currentStats, aiWins: currentStats.aiWins + 1 };
        setStats(nextStats);
        savePoolStats(nextStats);
        onStatsChange?.(nextStats);
      } else {
        soundFX.missThud();
      }

      setWinner({
        title: playerWins ? '你赢下了这一局！' : '电脑获胜',
        detail: legalEightWin
          ? shooter === 'player'
            ? `完美清台后合法打进黑8获胜（总杆数 ${sim.shotCount}）`
            : '电脑清台后打进黑8获胜，再来一局吧！'
          : shooter === 'player'
            ? scratched
              ? '打进黑8的同时白球犯规落袋，判负'
              : '在本方彩球未清完时提前打进黑8，判负'
            : '电脑犯规提前打进黑8，你直接获胜！',
        isPlayerWin: playerWins,
      });
      return;
    }

    let foulReason = '';
    if (scratched) {
      foulReason = '白球落袋犯规';
    } else if (sim.firstHitNum === null) {
      foulReason = '未击中任何目标球';
    } else if (wasBreakShot && potted.length === 0 && sim.breakCushionBalls.size < 4) {
      foulReason = `开球违例（仅 ${sim.breakCushionBalls.size} 颗目标球碰库，需至少 4 颗）`;
    } else if (requiredPastLine && sim.firstHitBehindHeadstring) {
      const hasTargetPastLine = sim.balls.some((b) => {
        if (b.pocketed || b.num === 0 || b.x < HEADSTRING_X) return false;
        if (shooterSuit === null) return b.num !== 8;
        if (shooterOnEight) return b.num === 8;
        return getBallSuit(b.num) === shooterSuit;
      });
      if (hasTargetPastLine) {
        foulReason = '线后自由球未先击打开球线外目标球';
      }
    }

    if (!foulReason && sim.firstHitNum !== null) {
      if (shooterSuit === null && sim.firstHitNum === 8) {
        foulReason = '开放球局不能先击打黑8';
      } else if (shooterSuit !== null) {
        if (shooterOnEight && sim.firstHitNum !== 8) {
          foulReason = '已进入黑8阶段，需先击打黑8';
        } else if (!shooterOnEight && getBallSuit(sim.firstHitNum) !== shooterSuit) {
          foulReason = '先击中了对方花色球';
        }
      }
    }
    if (!foulReason && !wasBreakShot && potted.length === 0 && !sim.cushionHitAfterContact) {
      foulReason = '击球后无进球且未碰库边';
    }

    let assignedJustNow = false;
    let bothSuitsPottedOnOpen = false;
    if (!wasBreakShot && !foulReason && sim.playerSuit === null && potted.length > 0) {
      const hasSolid = potted.some((n) => getBallSuit(n) === 'solid');
      const hasStripe = potted.some((n) => getBallSuit(n) === 'stripe');
      if (hasSolid && hasStripe) {
        bothSuitsPottedOnOpen = true;
      } else if (hasSolid || hasStripe) {
        const firstSuit: BallSuit = hasSolid ? 'solid' : 'stripe';
        const nextPlayerSuit: BallSuit =
          shooter === 'player' ? firstSuit : firstSuit === 'solid' ? 'stripe' : 'solid';
        sim.playerSuit = nextPlayerSuit;
        setPlayerSuit(nextPlayerSuit);
        assignedJustNow = true;
      }
    }

    const activeShooterSuit: BallSuit | null =
      shooter === 'player'
        ? sim.playerSuit
        : sim.playerSuit === 'solid'
          ? 'stripe'
          : sim.playerSuit === 'stripe'
            ? 'solid'
            : null;

    const pottedOwnBall =
      !foulReason &&
      potted.some((num) => {
        if (activeShooterSuit === null) return num !== 8;
        return getBallSuit(num) === activeShooterSuit;
      });

    if (foulReason) {
      const behindLine = wasBreakShot;
      const nextTurn: TurnOwner = shooter === 'player' ? 'ai' : 'player';
      if (nextTurn === 'player') {
        sim.turn = 'player';
        sim.cuePlaceBehindLine = behindLine;
        sim.phase = 'placing-cue';
        setTurn('player');
        setCuePlaceBehindLine(behindLine);
        setPhase('placing-cue');
        setStatusBanner(
          `电脑${foulReason}！轮到你放置${behindLine ? '开球线后' : '全台'}自由球`
        );
      } else {
        scheduleAiTurn(
          true,
          behindLine,
          `你${foulReason}，换电脑${behindLine ? '线后' : '全台'}自由球击打`
        );
      }
      return;
    }

    if (pottedOwnBall) {
      const suitTag =
        sim.playerSuit === 'solid'
          ? '（你打全色 1–7）'
          : sim.playerSuit === 'stripe'
            ? '（你打花色 9–15）'
            : '';
      if (shooter === 'player') {
        sim.phase = 'aiming';
        setPhase('aiming');
        const playerNowOnEight = isPlayerOnEightNow(sim);
        setStatusBanner(
          playerNowOnEight
            ? '本方花色已清完！合法打进黑8任意袋口即可获胜'
            : assignedJustNow
              ? `定花成功${suitTag}！请继续击球`
              : bothSuitsPottedOnOpen
                ? '同时打进全色与花色，仍保持开放球局，请继续选球'
                : sim.playerSuit === null
                  ? '开球进袋！当前仍为开放球局，请继续选择目标花色'
                  : `好球入袋！继续你的回合${suitTag}`
        );
      } else {
        scheduleAiTurn(false, false, '电脑进球，继续电脑的回合...');
      }
      return;
    }

    if (shooter === 'player') {
      scheduleAiTurn();
    } else {
      sim.turn = 'player';
      sim.phase = 'aiming';
      setTurn('player');
      setPhase('aiming');
      if (cue.pocketed) {
        sim.phase = 'placing-cue';
        setPhase('placing-cue');
        setStatusBanner('轮到你击球，请先放置白球');
      } else {
        const playerNowOnEight = isPlayerOnEightNow(sim);
        setStatusBanner(
          playerNowOnEight
            ? '电脑未进球，轮到你的回合（打进黑8任意袋口即可获胜）'
            : '电脑未进球，轮到你的回合'
        );
      }
    }
  }, [onStatsChange, scheduleAiTurn, syncPocketedUI, syncSnookerUI]);

  const resolveTurnRef = useRef(resolveTurn);
  resolveTurnRef.current = resolveTurn;

  // Main 60fps Rigid-Body 3D-Rolling Physics & On-Demand Arena Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = canvas.width / CANVAS_W;
    const poolTableCache = document.createElement('canvas');
    poolTableCache.width = canvas.width;
    poolTableCache.height = canvas.height;
    const poolCacheCtx = poolTableCache.getContext('2d');

    const snookerTableCache = document.createElement('canvas');
    snookerTableCache.width = canvas.width;
    snookerTableCache.height = canvas.height;
    const snookerCacheCtx = snookerTableCache.getContext('2d');

    const renderStaticTable = (c: CanvasRenderingContext2D, isSnooker: boolean) => {
      c.save();
      c.scale(dpr, dpr);
      c.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // Rich walnut outer table cabinet with bevel & metallic trim
      const railMargin = 34;
      const woodGrad = c.createLinearGradient(0, FELT_Y - railMargin, 0, FELT_B + railMargin);
      woodGrad.addColorStop(0, '#4E2A15');
      woodGrad.addColorStop(0.5, '#3B1F0F');
      woodGrad.addColorStop(1, '#291409');

      c.fillStyle = woodGrad;
      c.strokeStyle = '#180B04';
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(
        FELT_X - railMargin,
        FELT_Y - railMargin,
        FELT_W + railMargin * 2,
        FELT_H + railMargin * 2,
        24
      );
      c.fill();
      c.stroke();

      // Subtle warm wood bevel highlight
      c.strokeStyle = 'rgba(245, 208, 150, 0.18)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(
        FELT_X - railMargin + 3,
        FELT_Y - railMargin + 3,
        FELT_W + (railMargin - 3) * 2,
        FELT_H + (railMargin - 3) * 2,
        21
      );
      c.stroke();

      // Sculpted brushed-brass corner & side plates
      const brassGrad = c.createLinearGradient(0, 0, 920, 520);
      brassGrad.addColorStop(0, '#D4AF63');
      brassGrad.addColorStop(0.5, '#9F7932');
      brassGrad.addColorStop(1, '#C9A154');
      c.fillStyle = brassGrad;

      const cornerPlates = [
        [FELT_X - railMargin, FELT_Y - railMargin, 34, 34],
        [FELT_R + railMargin - 34, FELT_Y - railMargin, 34, 34],
        [FELT_X - railMargin, FELT_B + railMargin - 34, 34, 34],
        [FELT_R + railMargin - 34, FELT_B + railMargin - 34, 34, 34],
      ];
      for (const [bx, by, bw, bh] of cornerPlates) {
        c.beginPath();
        c.roundRect(bx, by, bw, bh, 9);
        c.fill();
      }
      // Top & bottom center brass pocket plates
      c.beginPath();
      c.roundRect(MID_X - 24, FELT_Y - railMargin, 48, 14, 5);
      c.roundRect(MID_X - 24, FELT_B + railMargin - 14, 48, 14, 5);
      c.fill();

      // Mother-of-pearl diamond sights on rails
      c.fillStyle = '#F3DFA2';
      for (let i = 1; i <= 7; i++) {
        if (i === 4) continue;
        const sx = FELT_X + (FELT_W * i) / 8;
        for (const sy of [FELT_Y - railMargin / 2 - 2, FELT_B + railMargin / 2 + 2]) {
          c.beginPath();
          c.moveTo(sx, sy - 3.5);
          c.lineTo(sx + 2.5, sy);
          c.lineTo(sx, sy + 3.5);
          c.lineTo(sx - 2.5, sy);
          c.closePath();
          c.fill();
        }
      }
      for (let i = 1; i <= 3; i++) {
        const sy = FELT_Y + (FELT_H * i) / 4;
        for (const sx of [FELT_X - railMargin / 2 - 2, FELT_R + railMargin / 2 + 2]) {
          c.beginPath();
          c.moveTo(sx - 3.5, sy);
          c.lineTo(sx, sy - 2.5);
          c.lineTo(sx + 3.5, sy);
          c.lineTo(sx, sy + 2.5);
          c.closePath();
          c.fill();
        }
      }

      // Tournament Emerald Felt with Overhead Studio Spotlight
      const cushionPad = 10;
      c.fillStyle = '#093420';
      c.beginPath();
      c.roundRect(
        FELT_X - cushionPad,
        FELT_Y - cushionPad,
        FELT_W + cushionPad * 2,
        FELT_H + cushionPad * 2,
        10
      );
      c.fill();

      const feltGrad = c.createRadialGradient(
        MID_X,
        FELT_Y + FELT_H * 0.5,
        30,
        MID_X,
        FELT_Y + FELT_H * 0.5,
        FELT_W * 0.62
      );
      feltGrad.addColorStop(0, '#16794B');
      feltGrad.addColorStop(0.58, '#105A37');
      feltGrad.addColorStop(1, '#093822');
      c.fillStyle = feltGrad;
      c.fillRect(FELT_X, FELT_Y, FELT_W, FELT_H);

      // 6 Recessed Drop Pocket Cavities (drawn beneath cushions so rails naturally frame them)
      for (const p of POCKETS) {
        const cavX = p.kind === 'side' ? p.x : p.x + (p.x < MID_X ? -4 : 4);
        const cavY =
          p.kind === 'side'
            ? p.y < MID_Y
              ? FELT_Y - 12
              : FELT_B + 12
            : p.y + (p.y < MID_Y ? -4 : 4);
        const cavR = p.kind === 'side' ? 23 : 24;

        // Outer leather rim recessed into the wood rail
        c.fillStyle = '#241208';
        c.beginPath();
        c.arc(cavX, cavY, cavR + 3, 0, Math.PI * 2);
        c.fill();

        // Deep drop pocket well
        const wellGrad = c.createRadialGradient(cavX, cavY, cavR * 0.15, cavX, cavY, cavR);
        wellGrad.addColorStop(0, '#010203');
        wellGrad.addColorStop(0.68, '#070A0E');
        wellGrad.addColorStop(1, '#1A110B');
        c.fillStyle = wellGrad;
        c.beginPath();
        c.arc(cavX, cavY, cavR, 0, Math.PI * 2);
        c.fill();

        // Subtle curved slate drop shadow lip entering the pocket mouth
        if (p.kind === 'side') {
          const sy = p.y < MID_Y ? FELT_Y : FELT_B;
          const dir = p.y < MID_Y ? -1 : 1;
          c.fillStyle = '#070B0E';
          c.beginPath();
          c.moveTo(MID_X - SIDE_CUT + 1, sy);
          c.quadraticCurveTo(MID_X, sy + dir * -10, MID_X + SIDE_CUT - 1, sy);
          c.lineTo(MID_X + SIDE_CUT - 5, sy + dir * 12);
          c.quadraticCurveTo(MID_X, sy + dir * 19, MID_X - SIDE_CUT + 5, sy + dir * 12);
          c.closePath();
          c.fill();
        }
      }

      // Soft recessed mouth shadow for all 6 pockets fading gently onto the emerald felt
      for (const p of POCKETS) {
        const sx = p.kind === 'side' ? MID_X : p.x < MID_X ? FELT_X + 6 : FELT_R - 6;
        const sy = p.kind === 'side' ? (p.y < MID_Y ? FELT_Y + 2 : FELT_B - 2) : p.y < MID_Y ? FELT_Y + 6 : FELT_B - 6;
        const sr = p.kind === 'side' ? 24 : 26;
        const mouthGrad = c.createRadialGradient(sx, sy, 4, sx, sy, sr);
        mouthGrad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
        mouthGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
        mouthGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = mouthGrad;
        c.beginPath();
        c.arc(sx, sy, sr, 0, Math.PI * 2);
        c.fill();
      }

      // Angled Rubber Cushion Rails with rounded jaw noses framing each recessed pocket
      const drawRailSegment = (pts: [number, number][], shadowFrom: [number, number], shadowTo: [number, number]) => {
        c.fillStyle = '#0D4E30';
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          c.lineTo(pts[i][0], pts[i][1]);
        }
        c.closePath();
        c.fill();

        // Subtle cushion nose highlight facing the playing surface
        c.strokeStyle = 'rgba(134, 239, 172, 0.16)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(shadowFrom[0], shadowFrom[1]);
        c.lineTo(shadowTo[0], shadowTo[1]);
        c.stroke();

        // Segmented inner cushion drop shadow (stops cleanly before pocket jaws)
        c.strokeStyle = 'rgba(0, 0, 0, 0.34)';
        c.lineWidth = 3.5;
        c.beginPath();
        c.moveTo(shadowFrom[0], shadowFrom[1]);
        c.lineTo(shadowTo[0], shadowTo[1]);
        c.stroke();
      };

      // Top-left cushion
      drawRailSegment(
        [
          [FELT_X + CORNER_CUT - 10, FELT_Y - cushionPad],
          [MID_X - SIDE_CUT + 7, FELT_Y - cushionPad],
          [MID_X - SIDE_CUT + 3, FELT_Y - 2],
          [MID_X - SIDE_CUT, FELT_Y],
          [FELT_X + CORNER_CUT, FELT_Y],
        ],
        [FELT_X + CORNER_CUT, FELT_Y + 1],
        [MID_X - SIDE_CUT, FELT_Y + 1]
      );

      // Top-right cushion
      drawRailSegment(
        [
          [MID_X + SIDE_CUT - 7, FELT_Y - cushionPad],
          [FELT_R - CORNER_CUT + 10, FELT_Y - cushionPad],
          [FELT_R - CORNER_CUT, FELT_Y],
          [MID_X + SIDE_CUT, FELT_Y],
          [MID_X + SIDE_CUT - 3, FELT_Y - 2],
        ],
        [MID_X + SIDE_CUT, FELT_Y + 1],
        [FELT_R - CORNER_CUT, FELT_Y + 1]
      );

      // Bottom-left cushion
      drawRailSegment(
        [
          [FELT_X + CORNER_CUT, FELT_B],
          [MID_X - SIDE_CUT, FELT_B],
          [MID_X - SIDE_CUT + 3, FELT_B + 2],
          [MID_X - SIDE_CUT + 7, FELT_B + cushionPad],
          [FELT_X + CORNER_CUT - 10, FELT_B + cushionPad],
        ],
        [FELT_X + CORNER_CUT, FELT_B - 1],
        [MID_X - SIDE_CUT, FELT_B - 1]
      );

      // Bottom-right cushion
      drawRailSegment(
        [
          [MID_X + SIDE_CUT, FELT_B],
          [FELT_R - CORNER_CUT, FELT_B],
          [FELT_R - CORNER_CUT + 10, FELT_B + cushionPad],
          [MID_X + SIDE_CUT - 7, FELT_B + cushionPad],
          [MID_X + SIDE_CUT - 3, FELT_B + 2],
        ],
        [MID_X + SIDE_CUT, FELT_B - 1],
        [FELT_R - CORNER_CUT, FELT_B - 1]
      );

      // Left cushion
      drawRailSegment(
        [
          [FELT_X - cushionPad, FELT_Y + CORNER_CUT - 10],
          [FELT_X, FELT_Y + CORNER_CUT],
          [FELT_X, FELT_B - CORNER_CUT],
          [FELT_X - cushionPad, FELT_B - CORNER_CUT + 10],
        ],
        [FELT_X + 1, FELT_Y + CORNER_CUT],
        [FELT_X + 1, FELT_B - CORNER_CUT]
      );

      // Right cushion
      drawRailSegment(
        [
          [FELT_R, FELT_Y + CORNER_CUT],
          [FELT_R + cushionPad, FELT_Y + CORNER_CUT - 10],
          [FELT_R + cushionPad, FELT_B - CORNER_CUT + 10],
          [FELT_R, FELT_B - CORNER_CUT],
        ],
        [FELT_R - 1, FELT_Y + CORNER_CUT],
        [FELT_R - 1, FELT_B - CORNER_CUT]
      );

      // Table Markings: Snooker Baulk Line + "D" + 6 Color Spots OR Pool Headstring + Foot Spot
      if (isSnooker) {
        c.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(SNOOKER_BAULK_X, FELT_Y + 4);
        c.lineTo(SNOOKER_BAULK_X, FELT_B - 4);
        c.stroke();

        c.beginPath();
        c.arc(SNOOKER_BAULK_X, MID_Y, SNOOKER_D_R, Math.PI / 2, Math.PI * 1.5);
        c.stroke();

        c.fillStyle = 'rgba(255, 255, 255, 0.32)';
        for (const num of SNOOKER_COLOR_ORDER) {
          const spot = SNOOKER_COLOR_SPOTS[num];
          c.beginPath();
          c.arc(spot.x, spot.y, 2.5, 0, Math.PI * 2);
          c.fill();
        }
      } else {
        c.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(HEADSTRING_X, FELT_Y + 4);
        c.lineTo(HEADSTRING_X, FELT_B - 4);
        c.stroke();

        c.fillStyle = 'rgba(255, 255, 255, 0.24)';
        c.beginPath();
        c.arc(FELT_X + 585, FELT_Y + FELT_H / 2, 3.5, 0, Math.PI * 2);
        c.fill();
      }

      // Subtle rounded rubber jaw nose caps at every pocket opening
      c.fillStyle = '#0B4329';
      for (const jaw of JAW_BUMPERS) {
        c.beginPath();
        c.arc(jaw.x, jaw.y, jaw.r * 0.9, 0, Math.PI * 2);
        c.fill();
      }

      c.restore();
    };

    if (poolCacheCtx) {
      renderStaticTable(poolCacheCtx, false);
    }
    if (snookerCacheCtx) {
      renderStaticTable(snookerCacheCtx, true);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const stepPhysics = (dt: number) => {
      const sim = simRef.current;

      for (const b of sim.balls) {
        if (b.pocketed && b.dropAnim > 0) {
          b.dropAnim = Math.max(0, b.dropAnim - dt * 5);
          sim.needsRedraw = true;
        }
      }

      // Advance impact & pocket ripple effects
      if (sim.effects.length > 0) {
        sim.needsRedraw = true;
      }
      for (let i = sim.effects.length - 1; i >= 0; i--) {
        sim.effects[i].age += dt;
        if (sim.effects[i].age >= sim.effects[i].maxAge) {
          sim.effects.splice(i, 1);
        }
      }

      if (sim.phase !== 'shooting') return;
      sim.needsRedraw = true;

      const ballR = getBallR(sim.mode);
      const minDist = ballR * 2;
      const minDistSq = minDist * minDist;
      const kStiff = 9.0e5;
      const cDamp = 21;
      const muBall = 0.055;

      let maxSpeed = 0;
      for (const b of sim.balls) {
        if (!b.pocketed) {
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > maxSpeed) maxSpeed = sp;
        }
      }

      // Detect if any moving ball is within reach of another ball during this frame
      let anyClose = false;
      for (let i = 0; i < sim.balls.length && !anyClose; i++) {
        const a = sim.balls[i];
        if (a.pocketed) continue;
        const sa = Math.hypot(a.vx, a.vy);
        for (let j = i + 1; j < sim.balls.length; j++) {
          const b = sim.balls[j];
          if (b.pocketed) continue;
          const sb = Math.hypot(b.vx, b.vy);
          if (sa < 1 && sb < 1) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            if (dx * dx + dy * dy < minDistSq - 1e-4) {
              anyClose = true;
              break;
            }
            continue;
          }
          const reach = minDist + (sa + sb) * dt * 1.6 + 5;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * dx + dy * dy < reach * reach) {
            anyClose = true;
            break;
          }
        }
      }

      const subSteps = anyClose
        ? Math.min(180, Math.max(20, Math.ceil(dt / 0.00018)))
        : Math.max(10, Math.ceil((maxSpeed * dt) / 0.45));
      const subDt = dt / subSteps;

      const fxBuf = new Float64Array(sim.balls.length);
      const fyBuf = new Float64Array(sim.balls.length);
      const tzBuf = new Float64Array(sim.balls.length);

      const applyCushionImpulse = (
        b: Ball,
        nx: number,
        ny: number,
        restitution: number,
        isJaw = false
      ) => {
        const vn = b.vx * nx + b.vy * ny;
        if (vn >= 0) return;

        const impact = -vn;
        const jn = (1 + restitution) * impact;
        b.vx += jn * nx;
        b.vy += jn * ny;

        // Update rolling spin along cushion normal so pure-rolling balls rebound naturally
        const oldRollN = b.wy * nx - b.wx * ny;
        const targetRollN = ((restitution * impact) / ballR) * 0.72 + oldRollN * 0.15;
        const dRollN = targetRollN - oldRollN;
        b.wy += dRollN * nx;
        b.wx -= dRollN * ny;

        // Coulomb-limited tangential friction & english spin coupling
        const tx = -ny;
        const ty = nx;
        const vt = b.vx * tx + b.vy * ty;
        const vSlipT = vt - b.wz * ballR;
        const maxJt = 0.24 * jn;
        const jtNoSlip = -(2 / 7) * vSlipT;
        const jt = Math.max(-maxJt, Math.min(maxJt, jtNoSlip));
        b.vx += jt * tx;
        b.vy += jt * ty;
        b.wz -= (2.5 * jt) / ballR;

        if (sim.isBreakShot && b.num !== 0) {
          sim.breakCushionBalls.add(b.num);
        }
        if (sim.firstHitNum !== null) {
          sim.cushionHitAfterContact = true;
        }
      };

      const ballStride = sim.balls.length;
      for (let step = 0; step < subSteps; step++) {
        // 1. Hertzian elastic contact wave across all colliding spheres
        fxBuf.fill(0);
        fyBuf.fill(0);
        tzBuf.fill(0);
        let clackIndex = 0;

        for (let i = 0; i < sim.balls.length; i++) {
          const a = sim.balls[i];
          if (a.pocketed) continue;
          for (let j = i + 1; j < sim.balls.length; j++) {
            const b = sim.balls[j];
            if (b.pocketed) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy;
            const key = i * ballStride + j;

            if (distSq >= minDistSq || distSq < 1e-9) {
              sim.activePairs[key] = 0;
              continue;
            }

            const dist = Math.sqrt(distSq);
            const ov = minDist - dist;
            const nx = dx / dist;
            const ny = dy / dist;
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;

            if (sim.firstHitNum === null) {
              if (a.num === 0) {
                sim.firstHitNum = b.num;
                sim.firstHitBehindHeadstring = b.x < HEADSTRING_X;
              } else if (b.num === 0) {
                sim.firstHitNum = a.num;
                sim.firstHitBehindHeadstring = a.x < HEADSTRING_X;
              }
            }

            if (sim.activePairs[key] === 0 && vn < -30) {
              sim.activePairs[key] = 1;
              const intensity = Math.min(1, Math.abs(vn) / 850);
              soundFX.ballClack(intensity, clackIndex * 0.002, getTablePan((a.x + b.x) * 0.5));
              clackIndex += 1;
              if (intensity > 0.25) {
                sim.effects.push({
                  x: (a.x + b.x) * 0.5,
                  y: (a.y + b.y) * 0.5,
                  age: 0,
                  maxAge: 0.22,
                  maxR: 12 + intensity * 16,
                  color: `rgba(253, 224, 71, ${0.4 + intensity * 0.4})`,
                });
              }
            } else {
              sim.activePairs[key] = 1;
            }

            const fMag = Math.max(0, kStiff * ov - cDamp * vn);
            fxBuf[i] -= fMag * nx;
            fyBuf[i] -= fMag * ny;
            fxBuf[j] += fMag * nx;
            fyBuf[j] += fMag * ny;

            // Phenolic tangential contact friction (throw & spin transfer)
            if (fMag > 0) {
              const tx = -ny;
              const ty = nx;
              const relTan =
                (b.vx - a.vx) * tx + (b.vy - a.vy) * ty - (a.wz + b.wz) * ballR;
              const maxFt = muBall * fMag;
              const ft = Math.max(-maxFt, Math.min(maxFt, -relTan * 120));
              fxBuf[i] -= ft * tx;
              fyBuf[i] -= ft * ty;
              fxBuf[j] += ft * tx;
              fyBuf[j] += ft * ty;
              const spinTorque = (2.5 * ft) / ballR;
              tzBuf[i] -= spinTorque;
              tzBuf[j] -= spinTorque;
            }
          }
        }

        // 2. Integrate contact forces, positions, cloth sliding-to-rolling friction & 3D orientation
        for (let i = 0; i < sim.balls.length; i++) {
          const b = sim.balls[i];
          if (b.pocketed) continue;

          b.vx += fxBuf[i] * subDt;
          b.vy += fyBuf[i] * subDt;
          b.wz += tzBuf[i] * subDt;
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;

          const slipX = b.vx - b.wy * ballR;
          const slipY = b.vy + b.wx * ballR;
          const slipSpeed = Math.hypot(slipX, slipY);

          if (slipSpeed > 3.5) {
            const muSlide = 430;
            const maxDeltaSlip = muSlide * 3.5 * subDt;
            const ux = slipX / slipSpeed;
            const uy = slipY / slipSpeed;

            if (slipSpeed <= maxDeltaSlip) {
              const frac = 2 / 7;
              b.vx -= slipX * frac;
              b.vy -= slipY * frac;
              b.wy = b.vx / ballR;
              b.wx = -b.vy / ballR;
            } else {
              const dv = muSlide * subDt;
              b.vx -= ux * dv;
              b.vy -= uy * dv;
              b.wy += ux * ((2.5 * dv) / ballR);
              b.wx -= uy * ((2.5 * dv) / ballR);
            }
          } else {
            const linSpeed = Math.hypot(b.vx, b.vy);
            if (linSpeed > 0) {
              const rollDecel = (62 + 0.06 * linSpeed) * subDt;
              if (linSpeed <= rollDecel) {
                b.vx = 0;
                b.vy = 0;
                b.wx = 0;
                b.wy = 0;
              } else {
                const factor = (linSpeed - rollDecel) / linSpeed;
                b.vx *= factor;
                b.vy *= factor;
                b.wy = b.vx / ballR;
                b.wx = -b.vy / ballR;
              }
            } else {
              b.wx = 0;
              b.wy = 0;
            }
          }

          if (Math.abs(b.wz) > 0.05) {
            b.wz *= Math.max(0, 1 - 2.3 * subDt);
          } else {
            b.wz = 0;
          }
        }

        // 3. Rounded Pocket Jaw Collisions (real jaw rattle physics!)
        const eJaw = 0.76;
        for (const b of sim.balls) {
          if (b.pocketed) continue;
          for (const jaw of JAW_BUMPERS) {
            const dx = b.x - jaw.x;
            const dy = b.y - jaw.y;
            const minJaw = ballR + jaw.r;
            const distSq = dx * dx + dy * dy;
            if (distSq >= minJaw * minJaw || distSq < 1e-8) continue;

            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;

            b.x = jaw.x + nx * minJaw;
            b.y = jaw.y + ny * minJaw;

            applyCushionImpulse(b, nx, ny, eJaw, true);
          }
        }

        // 4. Straight Cushion Rail Collisions
        const eWall = 0.82;
        for (const b of sim.balls) {
          if (b.pocketed) continue;

          const inVertWallRange = b.y >= FELT_Y + CORNER_CUT && b.y <= FELT_B - CORNER_CUT;
          const inHorizWallRange =
            (b.x >= FELT_X + CORNER_CUT && b.x <= MID_X - SIDE_CUT) ||
            (b.x >= MID_X + SIDE_CUT && b.x <= FELT_R - CORNER_CUT);

          if (inVertWallRange) {
            if (b.x - ballR < FELT_X) {
              b.x = FELT_X + ballR;
              applyCushionImpulse(b, 1, 0, eWall);
            } else if (b.x + ballR > FELT_R) {
              b.x = FELT_R - ballR;
              applyCushionImpulse(b, -1, 0, eWall);
            }
          }

          if (inHorizWallRange) {
            if (b.y - ballR < FELT_Y) {
              b.y = FELT_Y + ballR;
              applyCushionImpulse(b, 0, 1, eWall);
            } else if (b.y + ballR > FELT_B) {
              b.y = FELT_B - ballR;
              applyCushionImpulse(b, 0, -1, eWall);
            }
          }
        }

        // Capture only after jaw and cushion contacts. This lets a marginal
        // entry rattle off the mouth before the pocket accepts the ball.
        // 5. Pocket capture (inside throat or past pocket mouth backstop)
        for (const b of sim.balls) {
          if (b.pocketed) continue;
          let capturedPocket: Pocket | null = null;

          for (const p of POCKETS) {
            const d = Math.hypot(b.x - p.captureX, b.y - p.captureY);
            const pastBackstop =
              p.kind === 'corner'
                ? ((p.id === 'tl' && b.x < FELT_X - 4 && b.y < FELT_Y + CORNER_CUT) ||
                    (p.id === 'tl' && b.y < FELT_Y - 4 && b.x < FELT_X + CORNER_CUT) ||
                    (p.id === 'tr' && b.x > FELT_R + 4 && b.y < FELT_Y + CORNER_CUT) ||
                    (p.id === 'tr' && b.y < FELT_Y - 4 && b.x > FELT_R - CORNER_CUT) ||
                    (p.id === 'bl' && b.x < FELT_X - 4 && b.y > FELT_B - CORNER_CUT) ||
                    (p.id === 'bl' && b.y > FELT_B + 4 && b.x < FELT_X + CORNER_CUT) ||
                    (p.id === 'br' && b.x > FELT_R + 4 && b.y > FELT_B - CORNER_CUT) ||
                    (p.id === 'br' && b.y > FELT_B + 4 && b.x > FELT_R - CORNER_CUT))
                : (p.id === 'tm' && b.y < FELT_Y - 5 && Math.abs(b.x - MID_X) < SIDE_CUT) ||
                  (p.id === 'bm' && b.y > FELT_B + 5 && Math.abs(b.x - MID_X) < SIDE_CUT);

            if (d < p.captureR || pastBackstop) {
              capturedPocket = p;
              break;
            }
          }

          if (capturedPocket) {
            b.pocketed = true;
            b.vx = 0;
            b.vy = 0;
            b.wx = 0;
            b.wy = 0;
            b.wz = 0;
            b.dropAnim = 1;
            b.dropX = capturedPocket.x;
            b.dropY = capturedPocket.y;
            sim.pocketedThisTurn.push(b.num);
            sim.effects.push({
              x: capturedPocket.x,
              y: capturedPocket.y,
              age: 0,
              maxAge: 0.42,
              maxR: capturedPocket.r * 1.85,
              color: b.num === 0 ? 'rgba(251, 113, 133, 0.7)' : 'rgba(52, 211, 153, 0.85)',
            });
          }
        }
      }

      for (const b of sim.balls) {
        if (!b.pocketed) {
          b.q = rotateQuatByAngVel(b.q, b.wx, b.wy, b.wz, dt);
        }
      }

      const anyMoving = sim.balls.some(
        (b) =>
          !b.pocketed &&
          (Math.abs(b.vx) > 2.2 ||
            Math.abs(b.vy) > 2.2 ||
            Math.hypot(b.wx, b.wy) > 0.35)
      );
      if (!anyMoving) {
        for (const b of sim.balls) {
          b.vx = 0;
          b.vy = 0;
          b.wx = 0;
          b.wy = 0;
          b.wz = 0;
        }
        resolveTurnRef.current();
      }
    };

    const draw3DStripeBand = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      stripeAxis: [number, number, number],
      color: string
    ) => {
      const [nx, ny, nz] = stripeAxis;
      const s = Math.hypot(nx, ny);
      const h = 0.50;

      ctx.save();
      ctx.translate(cx, cy);
      if (s > 1e-4) {
        ctx.rotate(Math.atan2(ny, nx) - Math.PI / 2);
      }

      const alpha = Math.atan2(nz, s);
      const xSteps = 22;
      const halfPI = Math.PI / 2;

      const drawInterval = (getPhiRange: (d: number, delta: number) => [number, number] | null) => {
        const topPts: [number, number][] = [];
        const botPts: [number, number][] = [];

        for (let i = 0; i <= xSteps; i++) {
          const t = i / xSteps;
          const x = -1 + t * 2;
          const d = Math.sqrt(Math.max(0, 1 - x * x));

          let phiMin: number;
          let phiMax: number;

          if (d <= h) {
            phiMin = -halfPI;
            phiMax = halfPI;
          } else {
            const delta = Math.asin(h / d);
            const rng = getPhiRange(d, delta);
            if (!rng) {
              if (topPts.length > 1) {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(topPts[0][0] * r, topPts[0][1] * r);
                for (let k = 1; k < topPts.length; k++) {
                  ctx.lineTo(topPts[k][0] * r, topPts[k][1] * r);
                }
                for (let k = botPts.length - 1; k >= 0; k--) {
                  ctx.lineTo(botPts[k][0] * r, botPts[k][1] * r);
                }
                ctx.closePath();
                ctx.fill();
              }
              topPts.length = 0;
              botPts.length = 0;
              continue;
            }
            phiMin = rng[0];
            phiMax = rng[1];
          }

          topPts.push([x, d * Math.sin(phiMin)]);
          botPts.push([x, d * Math.sin(phiMax)]);
        }

        if (topPts.length > 1) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(topPts[0][0] * r, topPts[0][1] * r);
          for (let k = 1; k < topPts.length; k++) {
            ctx.lineTo(topPts[k][0] * r, topPts[k][1] * r);
          }
          for (let k = botPts.length - 1; k >= 0; k--) {
            ctx.lineTo(botPts[k][0] * r, botPts[k][1] * r);
          }
          ctx.closePath();
          ctx.fill();
        }
      };

      const clampRange = (a: number, b: number): [number, number] | null => {
        const lo = Math.max(-halfPI, a);
        const hi = Math.min(halfPI, b);
        return lo < hi - 1e-4 ? [lo, hi] : null;
      };

      drawInterval((_, delta) => clampRange(-alpha - delta, -alpha + delta));
      drawInterval((_, delta) => clampRange(Math.PI - alpha - delta, Math.PI - alpha + delta));
      drawInterval((_, delta) => clampRange(-Math.PI - alpha - delta, -Math.PI - alpha + delta));

      ctx.restore();
    };

    const drawNumberMedallion = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      num: number,
      u: [number, number, number],
      v: [number, number, number],
      n: [number, number, number]
    ) => {
      if (n[2] <= 0.04) return;

      const sx = cx + n[0] * r * 0.94;
      const sy = cy + n[1] * r * 0.94;
      const dotR = r * 0.43;

      ctx.save();
      ctx.transform(u[0], u[1], v[0], v[1], sx, sy);

      ctx.fillStyle = '#FFFDF9';
      ctx.beginPath();
      ctx.arc(0, 0, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${Math.max(7, Math.round(r * 0.62))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), 0, 0.5);

      ctx.restore();
    };

    const drawBall = (
      ctx: CanvasRenderingContext2D,
      ball: Ball,
      overrideX?: number,
      overrideY?: number,
      scale = 1,
      alpha = 1
    ) => {
      const ballR = getBallR(simRef.current.mode);
      const r = ballR * scale;
      if (r < 1) return;
      const x = overrideX ?? ball.x;
      const y = overrideY ?? ball.y;
      const num = ball.num;
      const isSnooker = simRef.current.mode === 'snooker';
      const color = isSnooker
        ? isSnookerRed(num)
          ? '#DC2626'
          : isSnookerColor(num)
            ? SNOOKER_COLOR_SPOTS[num].color
            : '#F8FAFC'
        : BALL_COLORS[num] ?? '#E2E8F0';
      const { ex, ey, ez } = quatToBasis(ball.q);

      ctx.save();
      ctx.globalAlpha = alpha;

      // Directional drop shadow from overhead championship table lamp
      const lightOffsetX = (x - MID_X) * 0.012 + 2.2;
      const lightOffsetY = (y - (FELT_Y + FELT_H / 2)) * 0.012 + 3.0;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
      ctx.beginPath();
      ctx.ellipse(
        x + lightOffsetX * scale,
        y + lightOffsetY * scale,
        r * 0.98,
        r * 0.9,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();

      if (num === 0) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(x - r, y - r, r * 2, r * 2);

        const dotDirs: [number, number, number][] = [
          ex,
          [-ex[0], -ex[1], -ex[2]],
          ey,
          [-ey[0], -ey[1], -ey[2]],
          ez,
          [-ez[0], -ez[1], -ez[2]],
        ];

        for (const d of dotDirs) {
          if (d[2] <= 0.04) continue;
          const dx = x + d[0] * r * 0.92;
          const dy = y + d[1] * r * 0.92;
          const ang = Math.atan2(d[1], d[0]);
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(ang);
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.17 * Math.max(0.18, d[2]), r * 0.17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (isSnooker) {
        ctx.fillStyle = color;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      } else if (num >= 9 && num <= 15) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(x - r, y - r, r * 2, r * 2);

        draw3DStripeBand(ctx, x, y, r, ey, color);

        drawNumberMedallion(ctx, x, y, r, num, ex, ey, ez);
        drawNumberMedallion(
          ctx,
          x,
          y,
          r,
          num,
          [-ex[0], -ex[1], -ex[2]],
          ey,
          [-ez[0], -ez[1], -ez[2]]
        );
      } else {
        ctx.fillStyle = color;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);

        drawNumberMedallion(ctx, x, y, r, num, ex, ey, ez);
        drawNumberMedallion(
          ctx,
          x,
          y,
          r,
          num,
          [-ex[0], -ex[1], -ex[2]],
          ey,
          [-ez[0], -ez[1], -ez[2]]
        );
      }

      // Glossy phenolic studio lighting & crisp rim highlight
      const grad = ctx.createRadialGradient(
        x - r * 0.36,
        y - r * 0.38,
        r * 0.06,
        x,
        y,
        r
      );
      grad.addColorStop(0, 'rgba(255,255,255,0.68)');
      grad.addColorStop(0.24, 'rgba(255,255,255,0.14)');
      grad.addColorStop(0.68, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.44)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      ctx.restore();
      ctx.restore();
    };

    const drawScene = () => {
      ctx.save();
      ctx.scale(dpr, dpr);

      const sim = simRef.current;
      const isSnooker = sim.mode === 'snooker';
      const ballR = getBallR(sim.mode);

      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      const activeTableCache = isSnooker ? snookerTableCache : poolTableCache;
      if (activeTableCache.width > 0) {
        ctx.drawImage(activeTableCache, 0, 0, CANVAS_W, CANVAS_H);
      }

      // Pocket drop shrink animations
      for (const b of sim.balls) {
        if (b.pocketed && b.dropAnim > 0) {
          drawBall(ctx, b, b.dropX, b.dropY, 0.5 + b.dropAnim * 0.5, b.dropAnim);
        }
      }

      // Determine which balls the player is NOT allowed to hit first this turn
      const showPlayerLegality =
        (sim.phase === 'aiming' || sim.phase === 'placing-cue') && sim.turn === 'player';
      const playerHasOwnSuit =
        sim.mode === 'vs-ai' && sim.playerSuit !== null
          ? sim.balls.some(
              (other) =>
                !other.pocketed &&
                other.num !== 0 &&
                other.num !== 8 &&
                getBallSuit(other.num) === sim.playerSuit
            )
          : false;
      const currentDrill =
        sim.mode === 'drills'
          ? DRILL_SCENARIOS.find((d) => d.id === sim.drillId) ?? DRILL_SCENARIOS[0]
          : null;
      const drillHasNonEightTarget =
        currentDrill !== null &&
        currentDrill.mustPotEightLast &&
        currentDrill.targetNums.some(
          (n) => n !== 8 && !sim.balls.find((x) => x.num === n)?.pocketed
        );

      const isBallUnplayable = (ball: Ball): boolean => {
        if (!showPlayerLegality || ball.pocketed || ball.num === 0) return false;
        if (sim.mode === 'vs-ai') {
          if (sim.playerSuit === null) return ball.num === 8;
          if (playerHasOwnSuit) {
            return ball.num === 8 || getBallSuit(ball.num) !== sim.playerSuit;
          }
          return ball.num !== 8;
        }
        if (sim.mode === 'snooker') {
          return !isLegalSnookerTarget(ball.num, sim.snookerTarget);
        }
        if (sim.mode === 'drills' && currentDrill) {
          if (currentDrill.blockerNums.includes(ball.num)) return true;
          if (drillHasNonEightTarget && ball.num === 8) return true;
          return false;
        }
        return false;
      };

      const drawUnplayableMarker = (ball: Ball) => {
        const r = ballR;
        if (isSnooker && isSnookerRed(ball.num)) {
          // Subtle scrim for clustered Snooker reds so the pack stays visually clean
          ctx.save();
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = 'rgba(8, 12, 18, 0.42)';
          ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ball.x - r * 0.42, ball.y - r * 0.42);
          ctx.lineTo(ball.x + r * 0.42, ball.y + r * 0.42);
          ctx.stroke();
          ctx.restore();
          return;
        }

        // Translucent dark scrim on the ball face so legal targets pop
        ctx.save();
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(8, 12, 18, 0.34)';
        ctx.fillRect(ball.x - r, ball.y - r, r * 2, r * 2);
        ctx.restore();

        // Thin dashed rose halo around the unplayable ball
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3.2, 2.6]);
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, r + 2.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Crisp mini prohibit "×" badge at top-right edge
        const bx = ball.x + r * 0.72;
        const by = ball.y - r * 0.72;
        const br = 4.3;
        ctx.fillStyle = '#E11D48';
        ctx.strokeStyle = '#FFF1F2';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - 1.9, by - 1.9);
        ctx.lineTo(bx + 1.9, by + 1.9);
        ctx.moveTo(bx + 1.9, by - 1.9);
        ctx.lineTo(bx - 1.9, by + 1.9);
        ctx.stroke();
        ctx.restore();
      };

      // Active 3D-rolling balls
      for (const b of sim.balls) {
        if (!b.pocketed) {
          drawBall(ctx, b);
          if (isBallUnplayable(b)) {
            drawUnplayableMarker(b);
          }
        }
      }

      // Crisp impact & pocket flash ripples
      for (const fx of sim.effects) {
        const progress = fx.age / fx.maxAge;
        const r = ballR * 0.6 + fx.maxR * progress;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - progress);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2.2 * (1 - progress * 0.6);
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Cue ball placement preview during ball-in-hand
      if (sim.phase === 'placing-cue' && sim.turn === 'player') {
        let px: number;
        let py: number;
        if (isSnooker) {
          ctx.save();
          ctx.fillStyle = 'rgba(52, 211, 153, 0.1)';
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.58)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(SNOOKER_BAULK_X, MID_Y, SNOOKER_D_R, Math.PI / 2, Math.PI * 1.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(167, 243, 208, 0.85)';
          ctx.font = '600 11px "Noto Sans SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('D 区自由球', SNOOKER_BAULK_X - SNOOKER_D_R * 0.52, MID_Y - SNOOKER_D_R - 10);
          ctx.restore();

          const dPt = clampToSnookerD(sim.pointerX, sim.pointerY);
          px = dPt.x;
          py = dPt.y;
        } else {
          if (sim.cuePlaceBehindLine) {
            ctx.save();
            ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
            ctx.fillRect(FELT_X, FELT_Y, HEADSTRING_X - FELT_X, FELT_H);
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.48)';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(HEADSTRING_X, FELT_Y + 4);
            ctx.lineTo(HEADSTRING_X, FELT_B - 4);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(167, 243, 208, 0.78)';
            ctx.font = '600 11px "Noto Sans SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('线后自由球区', (FELT_X + HEADSTRING_X) / 2, FELT_Y + 22);
            ctx.restore();
          }
          const maxPlaceX = sim.cuePlaceBehindLine ? HEADSTRING_X - ballR : FELT_R - ballR - 2;
          px = Math.max(FELT_X + ballR + 2, Math.min(maxPlaceX, sim.pointerX));
          py = Math.max(FELT_Y + ballR + 2, Math.min(FELT_B - ballR - 2, sim.pointerY));
        }

        const minClear = isSnooker ? ballR * 2.08 : ballR * 2.15;
        const valid = sim.balls.every(
          (b) => b.num === 0 || b.pocketed || Math.hypot(b.x - px, b.y - py) > minClear
        );
        drawBall(ctx, sim.balls[0], px, py, 1, valid ? 0.85 : 0.45);
        ctx.strokeStyle = valid ? '#34D399' : '#FB7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, ballR + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Aiming Ghost-Ball trajectory + Spin Deflection Preview + Pro Carbon-Maple Cue Stick
      const cue = sim.balls[0];
      const showAim =
        (sim.phase === 'aiming' && sim.turn === 'player' && !cue.pocketed) ||
        (sim.phase === 'ai-thinking' && sim.aiPullRatio > 0 && !cue.pocketed);

      if (showAim) {
        const ang = sim.aimAngle;
        const dirX = Math.cos(ang);
        const dirY = Math.sin(ang);
        const useLongGuide =
          longAimGuideRef.current && sim.phase === 'aiming' && sim.turn === 'player';

        const cueHit = castTableRay(
          cue.x,
          cue.y,
          dirX,
          dirY,
          sim.balls,
          new Set([0]),
          ballR
        );
        const hitBall = cueHit.hitBall;
        const ghostX = cueHit.endX;
        const ghostY = cueHit.endY;
        const snookerIllegalHit =
          hitBall !== null && sim.turn === 'player' && sim.phase === 'aiming' && isBallUnplayable(hitBall);

        const drawPocketLockRing = (pocket: Pocket, color: string) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.2;
          ctx.shadowColor = color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(pocket.x, pocket.y, pocket.r + 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        };

        ctx.save();
        // Aim guide line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(cue.x, cue.y);
        ctx.lineTo(ghostX, ghostY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Ghost ball ring
        ctx.strokeStyle = hitBall
          ? snookerIllegalHit
            ? 'rgba(251, 113, 133, 0.9)'
            : 'rgba(250, 204, 21, 0.85)'
          : 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ghostX, ghostY, ballR, 0, Math.PI * 2);
        ctx.stroke();

        if (hitBall) {
          const tx = hitBall.x - ghostX;
          const ty = hitBall.y - ghostY;
          const tLen = Math.hypot(tx, ty);
          if (tLen > 0.1) {
            const tnx = tx / tLen;
            const tny = ty / tLen;
            const objColor = snookerIllegalHit ? '#FB7185' : '#FACC15';

            if (useLongGuide) {
              const objHit = castTableRay(
                hitBall.x,
                hitBall.y,
                tnx,
                tny,
                sim.balls,
                new Set([0, hitBall.num]),
                ballR
              );

              // Full-table object ball trajectory
              ctx.strokeStyle = objColor;
              ctx.globalAlpha = 0.18;
              ctx.lineWidth = 1.2;
              ctx.setLineDash([6, 5]);
              ctx.beginPath();
              ctx.moveTo(hitBall.x, hitBall.y);
              ctx.lineTo(objHit.endX, objHit.endY);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.globalAlpha = 1;

              if (objHit.hitKind === 'pocket' && objHit.hitPocket) {
                drawPocketLockRing(
                  objHit.hitPocket,
                  snookerIllegalHit ? '#FB7185' : '#34D399'
                );
              } else if (objHit.hitKind === 'wall-x' || objHit.hitKind === 'wall-y') {
                // 1-cushion bank rebound preview
                const rx = objHit.hitKind === 'wall-x' ? -tnx : tnx;
                const ry = objHit.hitKind === 'wall-y' ? -tny : tny;
                const bankHit = castTableRay(
                  objHit.endX,
                  objHit.endY,
                  rx,
                  ry,
                  sim.balls,
                  new Set([0, hitBall.num]),
                  ballR
                );
                ctx.save();
                ctx.globalAlpha = 0.18;
                ctx.strokeStyle = objColor;
                ctx.lineWidth = 1.8;
                ctx.setLineDash([5, 4]);
                ctx.beginPath();
                ctx.moveTo(objHit.endX, objHit.endY);
                ctx.lineTo(bankHit.endX, bankHit.endY);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();

                if (bankHit.hitKind === 'pocket' && bankHit.hitPocket) {
                  drawPocketLockRing(
                    bankHit.hitPocket,
                    snookerIllegalHit ? '#FB7185' : '#34D399'
                  );
                }
              } else if (objHit.hitKind === 'ball' && objHit.hitBall) {
                // Combination / plant shot secondary preview
                const secondBall = objHit.hitBall;
                ctx.save();
                ctx.strokeStyle = snookerIllegalHit
                  ? 'rgba(251, 113, 133, 0.18)'
                  : 'rgba(250, 204, 21, 0.18)';
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                ctx.arc(objHit.endX, objHit.endY, ballR, 0, Math.PI * 2);
                ctx.stroke();

                const sx = secondBall.x - objHit.endX;
                const sy = secondBall.y - objHit.endY;
                const sLen = Math.hypot(sx, sy);
                if (sLen > 0.1) {
                  const snx = sx / sLen;
                  const sny = sy / sLen;
                  const comboHit = castTableRay(
                    secondBall.x,
                    secondBall.y,
                    snx,
                    sny,
                    sim.balls,
                    new Set([0, hitBall.num, secondBall.num]),
                    ballR
                  );
                  ctx.strokeStyle = snookerIllegalHit
                    ? 'rgba(251, 113, 133, 0.72)'
                    : 'rgba(250, 204, 21, 0.78)';
                  ctx.lineWidth = 1.8;
                  ctx.setLineDash([5, 4]);
                  ctx.beginPath();
                  ctx.moveTo(secondBall.x, secondBall.y);
                  ctx.lineTo(comboHit.endX, comboHit.endY);
                  ctx.stroke();
                  ctx.setLineDash([]);
                  if (comboHit.hitKind === 'pocket' && comboHit.hitPocket) {
                    drawPocketLockRing(
                      comboHit.hitPocket,
                      snookerIllegalHit ? '#FB7185' : '#34D399'
                    );
                  }
                }
                ctx.restore();
              }
            } else {
              // Standard object ball path line (gold, or rose if illegal Snooker target)
              ctx.strokeStyle = objColor;
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.moveTo(hitBall.x, hitBall.y);
              ctx.lineTo(hitBall.x + tnx * 82, hitBall.y + tny * 82);
              ctx.stroke();
            }

            // Cue ball post-impact tangent / follow / draw deflection hint
            let perpX = -tny;
            let perpY = tnx;
            if (perpX * dirX + perpY * dirY < 0) {
              perpX = -perpX;
              perpY = -perpY;
            }
            const spinX = sim.phase === 'ai-thinking' ? 0 : tipOffsetRef.current.x;
            const spinY = sim.phase === 'ai-thinking' ? sim.aiTipY : tipOffsetRef.current.y;
            const cuePostX =
              perpX * (0.72 + spinX * 0.28) + dirX * spinY * 0.68 - dirY * spinX * 0.18;
            const cuePostY =
              perpY * (0.72 + spinX * 0.28) + dirY * spinY * 0.68 + dirX * spinX * 0.18;
            const cLen = Math.hypot(cuePostX, cuePostY) || 1;
            const cuePostDirX = cuePostX / cLen;
            const cuePostDirY = cuePostY / cLen;
            const cuePostEnd = useLongGuide
              ? castTableRay(
                  ghostX,
                  ghostY,
                  cuePostDirX,
                  cuePostDirY,
                  sim.balls,
                  new Set([0, hitBall.num]),
                  ballR,
                  155
                )
              : {
                  endX: ghostX + cuePostDirX * 44,
                  endY: ghostY + cuePostDirY * 44,
                };

            ctx.strokeStyle = 'rgba(110, 231, 183, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(ghostX, ghostY);
            ctx.lineTo(cuePostEnd.endX, cuePostEnd.endY);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        } else if (
          useLongGuide &&
          (cueHit.hitKind === 'wall-x' || cueHit.hitKind === 'wall-y')
        ) {
          // 1-cushion kick shot rebound preview when cue ball misses all balls directly
          const rx = cueHit.hitKind === 'wall-x' ? -dirX : dirX;
          const ry = cueHit.hitKind === 'wall-y' ? -dirY : dirY;
          const kickHit = castTableRay(
            ghostX,
            ghostY,
            rx,
            ry,
            sim.balls,
            new Set([0]),
            ballR
          );

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(ghostX, ghostY);
          ctx.lineTo(kickHit.endX, kickHit.endY);
          ctx.stroke();
          ctx.setLineDash([]);

          if (kickHit.hitBall) {
            const kickTarget = kickHit.hitBall;
            const kickIllegal =
              isSnooker && !isLegalSnookerTarget(kickTarget.num, sim.snookerTarget);
            const kickColor = kickIllegal ? '#FB7185' : '#FACC15';

            ctx.strokeStyle = kickIllegal
              ? 'rgba(251, 113, 133, 0.8)'
              : 'rgba(250, 204, 21, 0.75)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(kickHit.endX, kickHit.endY, ballR, 0, Math.PI * 2);
            ctx.stroke();

            const kx = kickTarget.x - kickHit.endX;
            const ky = kickTarget.y - kickHit.endY;
            const kLen = Math.hypot(kx, ky);
            if (kLen > 0.1) {
              const knx = kx / kLen;
              const kny = ky / kLen;
              const kickObjHit = castTableRay(
                kickTarget.x,
                kickTarget.y,
                knx,
                kny,
                sim.balls,
                new Set([0, kickTarget.num]),
                ballR
              );
              ctx.strokeStyle = kickColor;
              ctx.lineWidth = 1.9;
              ctx.setLineDash([5, 4]);
              ctx.beginPath();
              ctx.moveTo(kickTarget.x, kickTarget.y);
              ctx.lineTo(kickObjHit.endX, kickObjHit.endY);
              ctx.stroke();
              ctx.setLineDash([]);
              if (kickObjHit.hitKind === 'pocket' && kickObjHit.hitPocket) {
                drawPocketLockRing(
                  kickObjHit.hitPocket,
                  kickIllegal ? '#FB7185' : '#34D399'
                );
              }
            }
          }
        }
        ctx.restore();

        // Exact predicted cue-ball final stopping position (when ultra-long aim guide is ON)
        if (useLongGuide) {
          const activePower =
            sim.isDragging && sim.pullRatio >= 0.09
              ? sim.pullRatio
              : Math.max(0.12, Math.min(1, powerSliderRef.current / 100));
          const activeTip = tipOffsetRef.current;
          const cacheKey = `${sim.simRevision}|${sim.mode}|${ang.toFixed(4)}|${activePower.toFixed(3)}|${activeTip.x.toFixed(2)}|${activeTip.y.toFixed(2)}`;
          let pred: CuePrediction;
          if (cuePredCacheRef.current && cuePredCacheRef.current.key === cacheKey) {
            pred = cuePredCacheRef.current.pred;
          } else {
            pred = predictCueFinalPosition(sim.balls, ang, activePower, activeTip, ballR);
            cuePredCacheRef.current = { key: cacheKey, pred };
          }

          if (pred.path.length >= 2) {
            const pct = Math.round(activePower * 100);
            ctx.save();

            const predictedObjectPath = hitBall ? pred.ballPaths[hitBall.num] : undefined;
            if (predictedObjectPath && predictedObjectPath.length >= 2) {
              ctx.strokeStyle = snookerIllegalHit ? 'rgba(251, 113, 133, 0.9)' : 'rgba(250, 204, 21, 0.9)';
              ctx.lineWidth = 2.4;
              ctx.setLineDash([5, 4]);
              ctx.beginPath();
              ctx.moveTo(predictedObjectPath[0].x, predictedObjectPath[0].y);
              for (let i = 1; i < predictedObjectPath.length; i++) {
                ctx.lineTo(predictedObjectPath[i].x, predictedObjectPath[i].y);
              }
              ctx.stroke();
              ctx.setLineDash([]);
            }

            // Full physics-simulated cue ball trajectory curve
            ctx.strokeStyle = pred.scratched
              ? 'rgba(251, 113, 133, 0.72)'
              : 'rgba(52, 211, 153, 0.76)';
            ctx.lineWidth = 1.8;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(pred.path[0].x, pred.path[0].y);
            for (let i = 1; i < pred.path.length; i++) {
              ctx.lineTo(pred.path[i].x, pred.path[i].y);
            }
            ctx.stroke();
            ctx.setLineDash([]);

            if (pred.scratched && pred.scratchPocket) {
              const p = pred.scratchPocket;
              ctx.strokeStyle = '#FB7185';
              ctx.lineWidth = 2.6;
              ctx.shadowColor = '#FB7185';
              ctx.shadowBlur = 10;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r + 3.5, 0, Math.PI * 2);
              ctx.stroke();
              ctx.shadowBlur = 0;

              const label = `预测洗袋 · ${pct}%`;
              ctx.font = '700 10px "Noto Sans SC", sans-serif';
              const tw = ctx.measureText(label).width;
              const lx = Math.max(FELT_X + tw / 2 + 6, Math.min(FELT_R - tw / 2 - 6, p.x));
              const ly = p.y < MID_Y ? p.y + p.r + 18 : p.y - p.r - 12;
              ctx.fillStyle = 'rgba(136, 19, 55, 0.9)';
              ctx.beginPath();
              ctx.roundRect(lx - tw / 2 - 5, ly - 8, tw + 10, 16, 4);
              ctx.fill();
              ctx.fillStyle = '#FFE4E6';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(label, lx, ly + 0.5);
            } else {
              const fx = pred.finalX;
              const fy = pred.finalY;

              // Outer halo ring
              ctx.strokeStyle = 'rgba(52, 211, 153, 0.38)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(fx, fy, ballR + 4.5, 0, Math.PI * 2);
              ctx.stroke();

              // Ghost white cue ball at exact resting spot
              ctx.fillStyle = 'rgba(248, 250, 252, 0.28)';
              ctx.strokeStyle = '#34D399';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(fx, fy, ballR, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              // Center precision crosshair
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(fx - 4.5, fy);
              ctx.lineTo(fx + 4.5, fy);
              ctx.moveTo(fx, fy - 4.5);
              ctx.lineTo(fx, fy + 4.5);
              ctx.stroke();

              // Pill label showing exact resting spot & power
              const label = `白球停点 · ${pct}%`;
              ctx.font = '600 10px "Noto Sans SC", sans-serif';
              const tw = ctx.measureText(label).width;
              const lx = Math.max(FELT_X + tw / 2 + 6, Math.min(FELT_R - tw / 2 - 6, fx));
              const ly = fy < FELT_Y + 34 ? fy + ballR + 14 : fy - ballR - 14;
              ctx.fillStyle = 'rgba(6, 78, 59, 0.88)';
              ctx.beginPath();
              ctx.roundRect(lx - tw / 2 - 5, ly - 8, tw + 10, 16, 4);
              ctx.fill();
              ctx.fillStyle = '#D1FAE5';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(label, lx, ly + 0.5);
            }
            ctx.restore();
          }
        }

        // Pro Carbon-Maple Cue Stick
        const pull = sim.phase === 'ai-thinking' ? sim.aiPullRatio : sim.isDragging ? sim.pullRatio : 0;
        const gap = ballR + 10 + pull * 68;
        const cueLen = 235;

        ctx.save();
        ctx.translate(cue.x, cue.y);
        ctx.rotate(ang + Math.PI);

        // Power charge ring glow around cue ball while pulling back
        if (pull > 0.04) {
          ctx.strokeStyle = `rgba(52, 211, 153, ${0.25 + pull * 0.55})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, ballR + 5 + pull * 4, -0.8, 0.8);
          ctx.stroke();
        }

        // Shadow on felt
        ctx.strokeStyle = 'rgba(0,0,0,0.42)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gap, 4);
        ctx.lineTo(gap + cueLen, 4);
        ctx.stroke();

        // Maple shaft
        ctx.strokeStyle = '#F3DFC1';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(gap + 8, 0);
        ctx.lineTo(gap + cueLen * 0.55, 0);
        ctx.stroke();

        // Brushed brass joint collar
        ctx.strokeStyle = '#D4AF63';
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(gap + cueLen * 0.55, 0);
        ctx.lineTo(gap + cueLen * 0.58, 0);
        ctx.stroke();

        // Obsidian & rosewood wrap butt
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 6.8;
        ctx.beginPath();
        ctx.moveTo(gap + cueLen * 0.58, 0);
        ctx.lineTo(gap + cueLen * 0.94, 0);
        ctx.stroke();

        // Brass butt cap
        ctx.strokeStyle = '#D4AF63';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(gap + cueLen * 0.94, 0);
        ctx.lineTo(gap + cueLen, 0);
        ctx.stroke();

        // Ivory ferrule + blue chalk tip
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(gap + 3, 0);
        ctx.lineTo(gap + 8, 0);
        ctx.stroke();

        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(gap, 0);
        ctx.lineTo(gap + 3, 0);
        ctx.stroke();

        ctx.restore();
      }

      ctx.restore();
    };

    const FIXED_DT = 1 / 60;
    let physicsAccumulator = 0;

    const tick = (ts: number) => {
      const frameDt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      if (simRef.current.phase === 'shooting') {
        physicsAccumulator += frameDt;
        while (physicsAccumulator >= FIXED_DT && simRef.current.phase === 'shooting') {
          stepPhysics(FIXED_DT);
          physicsAccumulator -= FIXED_DT;
        }
        if (simRef.current.phase !== 'shooting') {
          physicsAccumulator = 0;
        }
      } else {
        physicsAccumulator = 0;
        stepPhysics(frameDt);
      }
      if (simRef.current.needsRedraw) {
        drawScene();
        simRef.current.needsRedraw = false;
      }
      rafId = requestAnimationFrame(tick);
    };

    simRef.current.needsRedraw = true;
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      clearAiTimers();
    };
  }, [clearAiTimers]);

  useEffect(() => {
    simRef.current.needsRedraw = true;
  }, [tipOffset, phase, turn, cuePlaceBehindLine, longAimGuide, powerSlider]);

  useEffect(() => {
    soundFX.preloadBilliardsSamples();
    soundFX.startBgm();
    return () => {
      soundFX.stopBgm();
    };
  }, []);

  const toggleBgm = useCallback(() => {
    setBgmOn((prev) => {
      const next = !prev;
      soundFX.setBgmEnabled(next);
      if (next) {
        soundFX.startBgm();
      }
      return next;
    });
  }, []);

  const cancelDrag = useCallback((el?: HTMLCanvasElement | null, pointerId?: number) => {
    gaugeDragRef.current = { active: false, startY: 0, pointerId: null };
    const sim = simRef.current;
    if (!sim.isDragging) return;
    if (el && pointerId !== undefined && el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
    sim.isDragging = false;
    sim.pullRatio = 0;
    sim.lastDragPct = -1;
    sim.needsRedraw = true;
    setDragCharge(null);
  }, []);

  const toggleAimLock = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'aiming' || sim.turn !== 'player') return;
    const next = !sim.aimLocked;
    sim.aimLocked = next;
    sim.needsRedraw = true;
    setAimLocked(next);
  }, []);

  const toggleLongAimGuide = useCallback(() => {
    setLongAimGuide((prev) => !prev);
  }, []);

  const undoSoloShot = useCallback(() => {
    const sim = simRef.current;
    if ((sim.mode !== 'solo' && sim.mode !== 'drills') || soloHistoryRef.current.length === 0) {
      return;
    }
    const snap = soloHistoryRef.current.pop();
    if (!snap) return;

    cancelDrag();

    sim.balls = snap.balls.map((b) => ({
      ...b,
      q: [...b.q] as Quat,
    }));
    sim.effects = [];
    sim.activePairs.fill(0);
    sim.shotCount = snap.shotCount;
    sim.isBreakShot = snap.isBreakShot;
    sim.aimAngle = snap.aimAngle;
    sim.phase = 'aiming';
    sim.turn = 'player';
    sim.cuePlaceBehindLine = false;
    sim.mustHitPastHeadstring = false;
    sim.firstHitNum = null;
    sim.pocketedThisTurn = [];
    sim.isDragging = false;
    sim.pullRatio = 0;
    sim.lastDragPct = -1;
    sim.simRevision += 1;
    cuePredCacheRef.current = null;
    sim.needsRedraw = true;

    setShotCount(snap.shotCount);
    setPhase('aiming');
    setTurn('player');
    setCuePlaceBehindLine(false);
    setWinner(null);
    setDragCharge(null);
    setSoloUndoCount(soloHistoryRef.current.length);
    syncPocketedUI();
    setStatusBanner(`已撤销第 ${snap.shotCount + 1} 杆，可重新瞄准练习`);
  }, [cancelDrag, syncPocketedUI]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (tipModalOpen) {
          setTipModalOpen(false);
        } else {
          cancelDrag();
        }
      } else if (e.key === 'l' || e.key === 'L') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        toggleAimLock();
      } else if (e.key === 'g' || e.key === 'G') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        toggleLongAimGuide();
      } else if (e.key === 'z' || e.key === 'Z') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (simRef.current.mode === 'solo' || simRef.current.mode === 'drills') {
          e.preventDefault();
          undoSoloShot();
        }
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'w' ||
        e.key === 'W' ||
        e.key === 's' ||
        e.key === 'S' ||
        e.key === '+' ||
        e.key === '=' ||
        e.key === '-' ||
        e.key === '_'
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const sim = simRef.current;
        if (sim.phase !== 'aiming' || sim.turn !== 'player') return;
        e.preventDefault();
        const isUp =
          e.key === 'ArrowUp' ||
          e.key === 'w' ||
          e.key === 'W' ||
          e.key === '+' ||
          e.key === '=';
        const step = e.shiftKey ? 1 : 5;
        setPowerSlider((prev) => Math.max(12, Math.min(100, prev + (isUp ? step : -step))));
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (tipModalOpen) return;
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
        const sim = simRef.current;
        if (sim.phase !== 'aiming' || sim.turn !== 'player') return;
        e.preventDefault();
        soundFX.resumeBgmIfNeeded();
        strikeCueBall(sim.aimAngle, powerSliderRef.current / 100);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelDrag, strikeCueBall, tipModalOpen, toggleAimLock, toggleLongAimGuide, undoSoloShot]);

  const getLogicalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      lx: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      ly: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    const { lx, ly } = getLogicalCoords(e);
    sim.pointerX = lx;
    sim.pointerY = ly;

    if (sim.phase === 'placing-cue' && sim.turn === 'player') {
      sim.needsRedraw = true;
      return;
    }

    if (sim.phase === 'aiming' && sim.turn === 'player') {
      const cue = sim.balls[0];
      if (sim.isDragging) {
        const dx = lx - sim.dragStartX;
        const dy = ly - sim.dragStartY;
        const pullBack = -(dx * Math.cos(sim.aimAngle) + dy * Math.sin(sim.aimAngle));
        const dist = Math.max(0, pullBack);
        const ratio = Math.max(0, Math.min(1, dist / 145));
        sim.pullRatio = ratio;
        sim.needsRedraw = true;
        const pct = Math.round(ratio * 100);
        if (pct !== sim.lastDragPct) {
          sim.lastDragPct = pct;
          setDragCharge(pct);
          if (sim.mode === 'solo' || sim.mode === 'drills') {
            setPowerSlider(Math.max(12, pct));
          }
        }
      } else if (!sim.aimLocked && !cue.pocketed) {
        sim.aimAngle = Math.atan2(ly - cue.y, lx - cue.x);
        sim.needsRedraw = true;
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundFX.preloadBilliardsSamples();
    soundFX.resumeBgmIfNeeded();
    const sim = simRef.current;
    const { lx, ly } = getLogicalCoords(e);
    sim.pointerX = lx;
    sim.pointerY = ly;

    if (sim.phase === 'placing-cue' && sim.turn === 'player') {
      const ballR = getBallR(sim.mode);
      const isSnooker = sim.mode === 'snooker';
      let px: number;
      let py: number;
      if (isSnooker) {
        const dPt = clampToSnookerD(lx, ly);
        px = dPt.x;
        py = dPt.y;
      } else {
        const maxPlaceX = sim.cuePlaceBehindLine ? HEADSTRING_X - ballR : FELT_R - ballR - 2;
        px = Math.max(FELT_X + ballR + 2, Math.min(maxPlaceX, lx));
        py = Math.max(FELT_Y + ballR + 2, Math.min(FELT_B - ballR - 2, ly));
      }
      const minClear = isSnooker ? ballR * 2.08 : ballR * 2.15;
      const valid = sim.balls.every(
        (b) => b.num === 0 || b.pocketed || Math.hypot(b.x - px, b.y - py) > minClear
      );
      if (valid) {
        const cue = sim.balls[0];
        cue.x = px;
        cue.y = py;
        cue.vx = 0;
        cue.vy = 0;
        cue.wx = 0;
        cue.wy = 0;
        cue.wz = 0;
        cue.pocketed = false;
        sim.mustHitPastHeadstring = !isSnooker && sim.cuePlaceBehindLine;
        sim.cuePlaceBehindLine = false;
        sim.simRevision += 1;
        cuePredCacheRef.current = null;
        setCuePlaceBehindLine(false);
        sim.phase = 'aiming';
        setPhase('aiming');
        const playerNowOnEight = isPlayerOnEightNow(sim);
        setStatusBanner(
          isSnooker
            ? `白球已在 D 区放好，当前目标：${getSnookerTargetLabel(sim.snookerTarget)}`
            : sim.mustHitPastHeadstring
              ? '白球已放好（需先击打线外目标球），拖动球杆蓄力击球'
              : playerNowOnEight
                ? '白球已放好，合法打进黑8任意袋口即可获胜'
                : '白球已放好，拖动球杆蓄力击球'
        );
      }
      return;
    }

    if (sim.phase === 'aiming' && sim.turn === 'player') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const cue = sim.balls[0];
      if (!sim.aimLocked) {
        sim.aimAngle = Math.atan2(ly - cue.y, lx - cue.x);
      }
      sim.isDragging = true;
      sim.dragStartX = lx;
      sim.dragStartY = ly;
      sim.pullRatio = 0;
      sim.lastDragPct = 0;
      sim.needsRedraw = true;
      setDragCharge(0);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (!sim.isDragging) return;
    const power = sim.pullRatio;
    const isPractice = sim.mode === 'solo' || sim.mode === 'drills';
    cancelDrag(e.currentTarget, e.pointerId);

    if (power >= 0.09 && sim.phase === 'aiming' && sim.turn === 'player') {
      if (isPractice) {
        const pct = Math.max(12, Math.min(100, Math.round(power * 100)));
        setPowerSlider(pct);
        sim.aimLocked = true;
        sim.needsRedraw = true;
        setAimLocked(true);
        setStatusBanner(`已设定力度 ${pct}% 并锁定方向，可继续微调杆法/力度，点击「确认击球」出杆`);
      } else {
        strikeCueBall(sim.aimAngle, power);
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    cancelDrag(e.currentTarget, e.pointerId);
  };

  const handleManualStrike = () => {
    soundFX.resumeBgmIfNeeded();
    const sim = simRef.current;
    if (sim.phase !== 'aiming' || sim.turn !== 'player') return;
    strikeCueBall(sim.aimAngle, powerSlider / 100);
  };

  const handleGaugePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    soundFX.preloadBilliardsSamples();
    soundFX.resumeBgmIfNeeded();
    const sim = simRef.current;
    if (sim.phase !== 'aiming' || sim.turn !== 'player') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gaugeDragRef.current = { active: true, startY: e.clientY, pointerId: e.pointerId };
    sim.isDragging = true;
    sim.pullRatio = 0;
    sim.lastDragPct = 0;
    sim.needsRedraw = true;
    setDragCharge(0);
  };

  const handleGaugePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gaugeDragRef.current.active) return;
    const sim = simRef.current;
    if (sim.phase !== 'aiming' || sim.turn !== 'player') return;
    const rect = powerGaugeRef.current?.getBoundingClientRect();
    const trackSpan = Math.max(120, (rect?.height ?? 280) * 0.72);
    const dy = Math.max(0, e.clientY - gaugeDragRef.current.startY);
    const ratio = Math.max(0, Math.min(1, dy / trackSpan));
    sim.pullRatio = ratio;
    sim.needsRedraw = true;
    const pct = Math.round(ratio * 100);
    if (pct !== sim.lastDragPct) {
      sim.lastDragPct = pct;
      setDragCharge(pct);
      setPowerSlider(Math.max(15, pct));
    }
  };

  const handleGaugePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gaugeDragRef.current.active) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    gaugeDragRef.current = { active: false, startY: 0, pointerId: null };
    const sim = simRef.current;
    const power = sim.pullRatio;
    const isPractice = sim.mode === 'solo' || sim.mode === 'drills';
    sim.isDragging = false;
    sim.pullRatio = 0;
    sim.lastDragPct = -1;
    sim.needsRedraw = true;
    setDragCharge(null);

    if (power >= 0.08 && sim.phase === 'aiming' && sim.turn === 'player') {
      if (isPractice) {
        const pct = Math.max(15, Math.min(100, Math.round(power * 100)));
        setPowerSlider(pct);
        sim.aimLocked = true;
        sim.needsRedraw = true;
        setAimLocked(true);
        setStatusBanner(`已设定力度 ${pct}% 并锁定方向，可继续微调杆法/力度，点击「确认击球」出杆`);
      } else {
        strikeCueBall(sim.aimAngle, power);
      }
    }
  };

  const handleGaugePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gaugeDragRef.current.active) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    gaugeDragRef.current = { active: false, startY: 0, pointerId: null };
    cancelDrag();
  };

  const handleGaugeWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (phase !== 'aiming' || turn !== 'player') return;
    const delta = e.deltaY < 0 ? 5 : -5;
    setPowerSlider((prev) => Math.max(15, Math.min(100, prev + delta)));
  };

  const updateTipFromElement = useCallback((clientX: number, clientY: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const dist = Math.hypot(nx, ny);
    const maxR = 0.72;
    const clampedX = dist > maxR ? (nx / dist) * maxR : nx;
    const clampedY = dist > maxR ? (ny / dist) * maxR : ny;
    // Snap near-center clicks cleanly to exact 0 so straight follow/draw has zero accidental english
    const snappedX = Math.abs(clampedX) < 0.09 ? 0 : Math.round(clampedX * 100) / 100;
    const snappedY = Math.abs(clampedY) < 0.09 ? 0 : Math.round(clampedY * 100) / 100;
    setTipOffset({ x: snappedX, y: snappedY });
  }, []);

  const handleTipModalPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    tipModalDraggingRef.current = true;
    updateTipFromElement(e.clientX, e.clientY, e.currentTarget);
  };

  const handleTipModalPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tipModalDraggingRef.current) return;
    updateTipFromElement(e.clientX, e.clientY, e.currentTarget);
  };

  const handleTipModalPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tipModalDraggingRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    tipModalDraggingRef.current = false;
  };

  const clearTipPadTimer = useCallback(() => {
    if (tipPadGestureRef.current.timer !== null) {
      window.clearTimeout(tipPadGestureRef.current.timer);
      tipPadGestureRef.current.timer = null;
    }
  }, []);

  useEffect(() => clearTipPadTimer, [clearTipPadTimer]);

  const handleTipPadPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    clearTipPadTimer();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const { clientX, clientY, pointerId } = e;
    tipPadGestureRef.current = {
      active: true,
      scrubbing: false,
      startX: clientX,
      startY: clientY,
      pointerId,
      timer: window.setTimeout(() => {
        if (!tipPadGestureRef.current.active) return;
        tipPadGestureRef.current.scrubbing = true;
        setTipScrubbing(true);
        updateTipFromElement(clientX, clientY, el);
      }, 180),
    };
  };

  const handleTipPadPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = tipPadGestureRef.current;
    if (!g.active) return;
    if (!g.scrubbing && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) >= 5) {
      clearTipPadTimer();
      g.scrubbing = true;
      setTipScrubbing(true);
    }
    if (g.scrubbing) {
      updateTipFromElement(e.clientX, e.clientY, e.currentTarget);
    }
  };

  const handleTipPadPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = tipPadGestureRef.current;
    if (!g.active) return;
    clearTipPadTimer();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasScrubbing = g.scrubbing;
    g.active = false;
    g.scrubbing = false;
    g.pointerId = null;
    setTipScrubbing(false);

    if (!wasScrubbing) {
      setTipModalOpen(true);
    }
  };

  const handleTipPadPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = tipPadGestureRef.current;
    clearTipPadTimer();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    g.active = false;
    g.scrubbing = false;
    g.pointerId = null;
    setTipScrubbing(false);
  };

  const spinLabel = useMemo(() => {
    const vertical =
      tipOffset.y > 0.12 ? '高杆前旋' : tipOffset.y < -0.12 ? '低杆拉回' : '中杆定球';
    const side =
      tipOffset.x > 0.14 ? ' · 右塞' : tipOffset.x < -0.14 ? ' · 左塞' : '';
    return `${vertical}${side}`;
  }, [tipOffset]);

  const remainingSolids = useMemo(
    () => [1, 2, 3, 4, 5, 6, 7].filter((n) => !pocketedSnapshot.includes(n)),
    [pocketedSnapshot]
  );
  const remainingStripes = useMemo(
    () => [9, 10, 11, 12, 13, 14, 15].filter((n) => !pocketedSnapshot.includes(n)),
    [pocketedSnapshot]
  );

  const activeDrill = useMemo(
    () => DRILL_SCENARIOS.find((d) => d.id === activeDrillId) ?? DRILL_SCENARIOS[0],
    [activeDrillId]
  );

  const gaugeActive = phase === 'aiming' && turn === 'player';
  const displayedPower = dragCharge !== null ? dragCharge : powerSlider;
  const powerTextColor =
    displayedPower > 82
      ? 'text-rose-400'
      : displayedPower >= 55
        ? 'text-amber-300'
        : 'text-emerald-400';

  const renderCompactBall = (n: number) => {
    const gone = pocketedSnapshot.includes(n);
    const isStripe = n >= 9 && n <= 15;
    return (
      <span
        key={n}
        title={`${n}号球${gone ? '（已进袋）' : ''}`}
        className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[9px] font-mono-num font-bold relative overflow-hidden shrink-0 ${
          gone
            ? 'opacity-20 bg-slate-800 text-slate-500 border border-slate-700'
            : isStripe
              ? 'bg-slate-100 shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.35)]'
              : 'shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.45)]'
        }`}
        style={!gone && !isStripe ? { backgroundColor: BALL_COLORS[n] } : undefined}
      >
        {!gone && isStripe && (
          <span
            className="absolute inset-x-0 h-2.5 top-1/2 -translate-y-1/2"
            style={{ backgroundColor: BALL_COLORS[n] }}
          />
        )}
        {!gone ? (
          <span className="relative z-10 w-3 h-3 rounded-full bg-white text-slate-900 inline-flex items-center justify-center leading-none">
            {n}
          </span>
        ) : (
          n
        )}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-2 text-slate-100">
      {/* Top Compact Scoreboard & Remaining Balls Bar */}
      <header className="rounded-2xl bg-[#111820] border border-slate-800/90 px-3.5 py-2 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-50 tracking-wide whitespace-nowrap">
              {mode === 'vs-ai'
                ? '中式黑 8'
                : mode === 'snooker'
                  ? '斯诺克'
                  : mode === 'drills'
                    ? '残局特训'
                    : '单人清台'}
            </h1>
            <span className="hidden sm:inline-block text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 whitespace-nowrap">
              {mode === 'vs-ai'
                ? '最新规则'
                : mode === 'snooker'
                  ? 'WPBSA 规则'
                  : mode === 'drills'
                    ? `${DRILL_SCENARIOS.length} 大复杂球型`
                    : '训练赛 · 可撤销'}
            </span>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#0B1016] border border-slate-800">
            <button
              type="button"
              onClick={() => startNewGame('vs-ai')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                mode === 'vs-ai'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              中式黑 8
            </button>
            <button
              type="button"
              onClick={() => startNewGame('snooker')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                mode === 'snooker'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              斯诺克
            </button>
            <button
              type="button"
              onClick={() => startNewGame('solo')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                mode === 'solo'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              单人清台
            </button>
            <button
              type="button"
              onClick={() => startNewGame('drills')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                mode === 'drills'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              残局特训
            </button>
          </div>

          <button
            type="button"
            onClick={toggleLongAimGuide}
            title="开启/关闭超长辅助线（全台延长线、一库反弹与入袋锁定，快捷键 G）"
            aria-pressed={longAimGuide}
            className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              longAimGuide
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-slate-700/90 bg-[#17202A] text-slate-400 hover:bg-[#1E2A36] hover:text-slate-200'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            超长辅助线
          </button>

          {(mode === 'solo' || mode === 'drills') && (
            <button
              type="button"
              onClick={undoSoloShot}
              disabled={soloUndoCount === 0}
              title="撤销上一杆并恢复击球前球型 (快捷键 Z / Cmd+Z)"
              className="h-8 px-2.5 rounded-lg border border-slate-700/90 bg-[#17202A] text-xs font-medium inline-flex items-center gap-1.5 text-slate-200 hover:bg-[#1E2A36] hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Undo2 className="w-3.5 h-3.5" />
              撤销{soloUndoCount > 0 ? ` (${soloUndoCount})` : ''}
            </button>
          )}

          <button
            type="button"
            onClick={toggleBgm}
            title={bgmOn ? '关闭背景音乐' : '开启背景音乐'}
            aria-label={bgmOn ? '关闭背景音乐' : '开启背景音乐'}
            aria-pressed={bgmOn}
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors shrink-0 relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              bgmOn
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-slate-700/90 bg-[#17202A] text-slate-500 hover:bg-[#1E2A36] hover:text-slate-300'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            {!bgmOn && (
              <span
                aria-hidden="true"
                className="absolute w-5 h-[1.5px] bg-slate-400 rotate-45 rounded-full pointer-events-none"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => startNewGame(mode)}
            title="重新摆球开局"
            aria-label="重新开局"
            className="w-8 h-8 rounded-lg border border-slate-700/90 bg-[#17202A] flex items-center justify-center text-slate-300 hover:bg-[#1E2A36] hover:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Compact Remaining Balls Rack (8-Ball / Solo only) */}
        {mode === 'vs-ai' ? (
          playerSuit === null ? (
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                  turn === 'player'
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-[#0B1016]/60 border-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 whitespace-nowrap">
                  <User className="w-3.5 h-3.5" />
                  你
                </span>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">未定花</span>
              </div>

              <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#0B1016]/80 border border-slate-800">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6, 7].map(renderCompactBall)}
                </div>
                {renderCompactBall(8)}
                <div className="flex items-center gap-1">
                  {[9, 10, 11, 12, 13, 14, 15].map(renderCompactBall)}
                </div>
              </div>

              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                  turn === 'ai'
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-[#0B1016]/60 border-slate-800'
                }`}
              >
                <span className="text-[11px] text-slate-400 whitespace-nowrap">未定花</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 whitespace-nowrap">
                  <Bot className="w-3.5 h-3.5" />
                  电脑
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                  turn === 'player'
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-[#0B1016]/60 border-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 whitespace-nowrap">
                  <User className="w-3.5 h-3.5" />
                  你
                </span>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {playerSuit === 'solid' ? '全色' : '花色'}
                </span>
                <div className="flex items-center gap-1">
                  {(playerSuit === 'stripe'
                    ? [9, 10, 11, 12, 13, 14, 15]
                    : [1, 2, 3, 4, 5, 6, 7]
                  ).map(renderCompactBall)}
                </div>
              </div>

              <div className="flex items-center">{renderCompactBall(8)}</div>

              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                  turn === 'ai'
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-[#0B1016]/60 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-1">
                  {(playerSuit === 'stripe'
                    ? [1, 2, 3, 4, 5, 6, 7]
                    : [9, 10, 11, 12, 13, 14, 15]
                  ).map(renderCompactBall)}
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {playerSuit === 'solid' ? '花色' : '全色'}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 whitespace-nowrap">
                  <Bot className="w-3.5 h-3.5" />
                  电脑
                </span>
              </div>
            </div>
          )
        ) : mode === 'solo' ? (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6, 7].map(renderCompactBall)}
            </div>
            {renderCompactBall(8)}
            <div className="flex items-center gap-1">
              {[9, 10, 11, 12, 13, 14, 15].map(renderCompactBall)}
            </div>
          </div>
        ) : null}

        {/* Compact Telemetry Pills */}
        <div className="flex items-center gap-2 shrink-0">
          {mode === 'snooker' ? (
            <>
              <div className="px-2.5 py-1 rounded-lg bg-[#0B1016] border border-slate-800 text-xs flex items-center gap-1.5">
                <span className="text-slate-400">最高杆</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {stats.snookerBestBreak}
                </span>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-[#0B1016] border border-slate-800 text-xs flex items-center gap-1.5">
                <span className="text-slate-400">胜场</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  {stats.snookerWins}
                </span>
              </div>
            </>
          ) : mode === 'drills' ? (
            <>
              <div className="px-2.5 py-1 rounded-lg bg-[#0B1016] border border-slate-800 text-xs flex items-center gap-1.5">
                <span className="text-slate-400">杆数</span>
                <span className="font-mono-num font-bold text-white">
                  {shotCount}/{activeDrill.maxShots}
                </span>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-[#0B1016] border border-slate-800 text-xs flex items-center gap-1.5">
                <span className="text-slate-400">已通关</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  {stats.drillsCompleted.length}/{DRILL_SCENARIOS.length}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="px-2.5 py-1 rounded-lg bg-[#0B1016] border border-slate-800 text-xs flex items-center gap-1.5">
                <span className="text-slate-400">杆数</span>
                <span className="font-mono-num font-bold text-white">{shotCount}</span>
              </div>
              <div className="px-2.5 py-1 rounded-lg bg-[#0B1016] border border-slate-800 text-xs flex items-center gap-1.5">
                <span className="text-slate-400">{mode === 'vs-ai' ? '胜场' : '最佳'}</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  {mode === 'vs-ai'
                    ? stats.aiWins
                    : stats.soloBestShots !== null
                      ? `${stats.soloBestShots}杆`
                      : '—'}
                </span>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Complex Ball-Layout Drill Selector & Briefing Strip */}
      {mode === 'drills' && (
        <section
          aria-label="复杂球型残局特训选题"
          className="rounded-2xl bg-gradient-to-b from-[#131C26] to-[#0D141C] border border-slate-800/90 px-3.5 py-2.5 shadow-xl flex flex-col gap-2"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            {DRILL_SCENARIOS.map((drill) => {
              const selected = drill.id === activeDrill.id;
              const cleared = stats.drillsCompleted.includes(drill.id);
              const diffClass =
                drill.difficulty === '大师'
                  ? 'text-rose-300 bg-rose-500/15'
                  : drill.difficulty === '困难'
                    ? 'text-amber-300 bg-amber-500/15'
                    : 'text-sky-300 bg-sky-500/15';
              return (
                <button
                  key={drill.id}
                  type="button"
                  onClick={() => startNewGame('drills', drill.id)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    selected
                      ? 'bg-emerald-600/20 border-emerald-500/60 text-white shadow-sm'
                      : 'bg-[#090E14]/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {cleared && (
                    <span className="text-emerald-400 font-bold" title="已通关">
                      ✓
                    </span>
                  )}
                  <span>{drill.title}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${diffClass}`}>
                    {drill.difficulty}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-1 border-t border-slate-800/80 text-xs">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-slate-400 whitespace-nowrap">目标球</span>
              <div className="flex items-center gap-1">
                {activeDrill.targetNums.map(renderCompactBall)}
              </div>
              {activeDrill.blockerNums.length > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-rose-300/90 whitespace-nowrap">障碍球勿进</span>
                  <div className="flex items-center gap-1 opacity-85">
                    {activeDrill.blockerNums.map(renderCompactBall)}
                  </div>
                </>
              )}
              <span className="text-slate-600">·</span>
              <span className="text-slate-300 font-mono-num whitespace-nowrap">
                完美 ≤ {activeDrill.parShots} 杆 · 上限 {activeDrill.maxShots} 杆
              </span>
            </div>

            <button
              type="button"
              onClick={() => startNewGame('drills', activeDrill.id)}
              className="px-2.5 py-1 rounded-lg bg-[#17202A] border border-slate-700 text-[11px] font-medium text-slate-200 hover:bg-[#1E2A36] transition-colors whitespace-nowrap"
            >
              重摆本题
            </button>
          </div>
        </section>
      )}

      {/* Dedicated Broadcast WST-Style Snooker Scoreboard */}
      {mode === 'snooker' && (() => {
        const diff = snookerHud.playerScore - snookerHud.aiScore;
        const isSnookeredScore =
          !snookerHud.respottedBlack && Math.abs(diff) > snookerHud.remainingPoints;
        const breakBallsTail = snookerHud.breakBalls.slice(-18);

        return (
          <section
            aria-label="斯诺克实时记分牌"
            className="rounded-2xl bg-gradient-to-b from-[#131C26] to-[#0D141C] border border-slate-800/90 shadow-xl overflow-hidden relative"
          >
            {/* Brushed brass hairline top accent */}
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#D4AF63]/65 to-transparent" />

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5">
              {/* Left Wing: Player */}
              <div
                className={`flex items-center justify-between md:justify-start gap-3 px-3 py-2 rounded-xl border transition-colors ${
                  turn === 'player'
                    ? 'bg-emerald-500/10 border-emerald-500/45 shadow-[inset_0_0_20px_rgba(16,185,129,0.08)]'
                    : 'bg-[#090E14]/75 border-slate-800/80'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`text-xs transition-opacity ${
                      turn === 'player'
                        ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.85)] opacity-100'
                        : 'text-slate-600 opacity-30'
                    }`}
                  >
                    ▶
                  </span>
                  <div className="flex flex-col">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100 whitespace-nowrap">
                      <User className="w-3.5 h-3.5 text-emerald-400" />
                      你
                    </span>
                    <span
                      className={`text-[10px] font-medium whitespace-nowrap ${
                        turn === 'player' ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      {turn === 'player' ? '出杆中' : '待机'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {turn === 'player' && snookerHud.currentBreak > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-lg text-xs font-mono-num font-bold border whitespace-nowrap ${
                        snookerHud.currentBreak >= 50
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                          : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      }`}
                    >
                      单杆 +{snookerHud.currentBreak}
                    </span>
                  )}
                  <div
                    className={`min-w-[64px] px-3 py-1 rounded-xl bg-[#070B10] border text-center shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)] ${
                      turn === 'player' ? 'border-emerald-500/50' : 'border-slate-800'
                    }`}
                  >
                    <span className="font-mono-num text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {snookerHud.playerScore}
                    </span>
                  </div>
                </div>
              </div>

              {/* Center Console: Telemetry + Visual Ball Rack */}
              <div className="flex flex-col items-center gap-1.5 px-2">
                <div className="flex items-center gap-2 text-[11px] flex-wrap justify-center">
                  <span
                    className={`px-2 py-0.5 rounded-md font-mono-num font-semibold border whitespace-nowrap ${
                      diff > 0
                        ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
                        : diff < 0
                          ? 'bg-amber-500/12 text-amber-300 border-amber-500/30'
                          : 'bg-slate-800/80 text-slate-300 border-slate-700'
                    }`}
                  >
                    {diff > 0 ? `领先 ${diff}` : diff < 0 ? `落后 ${Math.abs(diff)}` : '平分'}
                  </span>
                  <span className="text-slate-400 font-mono-num whitespace-nowrap">
                    台面分 <strong className="text-slate-100">{snookerHud.remainingPoints}</strong>
                  </span>
                  {snookerHud.respottedBlack ? (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold whitespace-nowrap">
                      争黑决胜
                    </span>
                  ) : (
                    isSnookeredScore && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/35 font-semibold whitespace-nowrap">
                        已超分
                      </span>
                    )
                  )}
                </div>

                {/* Visual Snooker Ball Rack */}
                <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-[#080C12] border border-slate-800/90 shadow-inner">
                  {/* Red Ball Stack */}
                  <div
                    title={`剩余红球 ${snookerHud.remainingReds} 颗`}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-lg transition-all ${
                      snookerHud.target === 'red'
                        ? 'ring-2 ring-emerald-400/90 bg-emerald-500/10'
                        : snookerHud.remainingReds === 0
                          ? 'opacity-30'
                          : 'opacity-85'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.55)] relative"
                      style={{
                        background:
                          'radial-gradient(circle at 32% 30%, #F87171 0%, #DC2626 55%, #7F1D1D 100%)',
                      }}
                    />
                    <span className="font-mono-num text-xs font-bold text-slate-200">
                      ×{snookerHud.remainingReds}
                    </span>
                  </div>

                  <span aria-hidden="true" className="w-px h-4 bg-slate-700/80" />

                  {/* 6 Color Spheres */}
                  <div className="flex items-center gap-1.5">
                    {SNOOKER_COLOR_ORDER.map((num) => {
                      const spot = SNOOKER_COLOR_SPOTS[num];
                      const pocketed = pocketedSnapshot.includes(num);
                      const isExactTarget = snookerHud.target === num;
                      const isAnyColorTarget = snookerHud.target === 'color' && !pocketed;

                      return (
                        <span
                          key={num}
                          title={`${spot.name} (${num}分)${pocketed ? ' · 已清袋' : ''}`}
                          className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-mono-num font-extrabold relative transition-all select-none ${
                            pocketed
                              ? 'opacity-20 border border-dashed border-slate-600 text-slate-500 bg-slate-900'
                              : isExactTarget
                                ? 'scale-110 ring-2 ring-white shadow-[0_0_10px_rgba(255,255,255,0.45)] text-white'
                                : isAnyColorTarget
                                  ? 'ring-1 ring-emerald-400/75 text-white shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.45)]'
                                  : 'text-white/95 shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.5)]'
                          }`}
                          style={
                            !pocketed
                              ? {
                                  backgroundColor: spot.color,
                                  backgroundImage:
                                    'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,0.42) 100%)',
                                }
                              : undefined
                          }
                        >
                          {num}
                        </span>
                      );
                    })}
                  </div>

                  <span className="hidden sm:inline-block text-[11px] text-slate-300 font-medium pl-1 whitespace-nowrap">
                    目标: {getSnookerTargetLabel(snookerHud.target)}
                  </span>
                </div>
              </div>

              {/* Right Wing: AI */}
              <div
                className={`flex items-center justify-between md:justify-end gap-3 px-3 py-2 rounded-xl border transition-colors ${
                  turn === 'ai'
                    ? 'bg-amber-500/10 border-amber-500/45 shadow-[inset_0_0_20px_rgba(245,158,11,0.08)]'
                    : 'bg-[#090E14]/75 border-slate-800/80'
                }`}
              >
                <div className="flex items-center gap-2.5 order-2 md:order-1">
                  <div
                    className={`min-w-[64px] px-3 py-1 rounded-xl bg-[#070B10] border text-center shadow-[inset_0_2px_8px_rgba(0,0,0,0.85)] ${
                      turn === 'ai' ? 'border-amber-500/50' : 'border-slate-800'
                    }`}
                  >
                    <span className="font-mono-num text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {snookerHud.aiScore}
                    </span>
                  </div>
                  {turn === 'ai' && snookerHud.currentBreak > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-lg text-xs font-mono-num font-bold border whitespace-nowrap ${
                        snookerHud.currentBreak >= 50
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                          : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                      }`}
                    >
                      单杆 +{snookerHud.currentBreak}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 order-1 md:order-2">
                  <div className="flex flex-col md:items-end">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100 whitespace-nowrap">
                      <Bot className="w-3.5 h-3.5 text-amber-400" />
                      电脑
                    </span>
                    <span
                      className={`text-[10px] font-medium whitespace-nowrap ${
                        turn === 'ai' ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {turn === 'ai' ? (phase === 'ai-thinking' ? '思考中' : '击球中') : '待机'}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`text-xs transition-opacity ${
                      turn === 'ai'
                        ? 'text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.85)] opacity-100'
                        : 'text-slate-600 opacity-30'
                    }`}
                  >
                    ◀
                  </span>
                </div>
              </div>
            </div>

            {/* Live Break Ball Sequence Strip */}
            {breakBallsTail.length > 0 && (
              <div className="flex items-center justify-center gap-2 px-4 py-1.5 bg-[#090E14]/90 border-t border-slate-800/80 text-[11px]">
                <span className="text-slate-400 font-medium whitespace-nowrap">本杆进球</span>
                <div className="flex items-center gap-1 flex-wrap justify-center">
                  {snookerHud.breakBalls.length > 18 && (
                    <span className="text-slate-500 font-mono-num">...</span>
                  )}
                  {breakBallsTail.map((ballNum, idx) => {
                    const dotColor = isSnookerRed(ballNum)
                      ? '#DC2626'
                      : isSnookerColor(ballNum)
                        ? SNOOKER_COLOR_SPOTS[ballNum].color
                        : '#E2E8F0';
                    return (
                      <span
                        key={`${ballNum}-${idx}`}
                        title={getSnookerBallName(ballNum)}
                        className="w-3 h-3 rounded-full border border-white/20 shadow-sm"
                        style={{
                          backgroundColor: dotColor,
                          backgroundImage:
                            'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.5) 0%, transparent 60%)',
                        }}
                      />
                    );
                  })}
                </div>
                <span className="font-mono-num font-bold text-emerald-300 whitespace-nowrap">
                  = {snookerHud.currentBreak} 分
                </span>
              </div>
            )}
          </section>
        );
      })()}

      {/* Center Extra-Wide Table Stage with Unified Right Control Rail */}
      <section className="rounded-2xl bg-[#111820] border border-slate-800/90 p-2.5 sm:p-3 shadow-[0_20px_50px_rgba(0,0,0,0.45)] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-300 min-w-0">
            {(mode === 'vs-ai' || mode === 'snooker') && (
              <span
                className={`inline-flex items-center gap-1.5 font-semibold shrink-0 ${
                  turn === 'player' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {turn === 'player' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                {turn === 'player' ? '你的回合' : '电脑回合'}
              </span>
            )}
            {(mode === 'vs-ai' || mode === 'snooker') && (
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
            )}
            <span className="truncate text-slate-300">{statusBanner}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dragCharge !== null && (
              <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                蓄力 {dragCharge}%
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_228px] gap-2.5 sm:gap-3 items-stretch">
          <div className="relative w-full aspect-[920/520] max-h-[calc(100vh-225px)] mx-auto rounded-xl overflow-hidden bg-[#080C10] border border-slate-800 shadow-[inset_0_0_40px_rgba(0,0,0,0.65)]">
            <canvas
              ref={canvasRef}
              width={CANVAS_W * 2}
              height={CANVAS_H * 2}
              onPointerMove={handlePointerMove}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onContextMenu={(e) => {
                if (simRef.current.isDragging) {
                  e.preventDefault();
                  cancelDrag(e.currentTarget);
                }
              }}
              className={`block w-full h-full touch-none ${
                phase === 'placing-cue'
                  ? 'cursor-grab'
                  : phase === 'aiming' && turn === 'player'
                    ? 'cursor-crosshair'
                    : 'cursor-default'
              }`}
            />

            {phase === 'game-over' && winner && (
              <div className="absolute inset-0 bg-[#05080C]/75 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-2xl bg-[#131B24] border border-slate-700 p-6 text-center shadow-2xl">
                  <div
                    className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-3 ${
                      winner.isPlayerWin
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    }`}
                  >
                    <Trophy className="w-7 h-7" />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">{winner.title}</h2>
                  <p className="text-sm text-slate-300 mt-1.5">{winner.detail}</p>
                  <div className="mt-5 flex flex-col gap-2">
                    {mode === 'drills' &&
                      winner.isPlayerWin &&
                      DRILL_SCENARIOS.findIndex((d) => d.id === activeDrill.id) <
                        DRILL_SCENARIOS.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              DRILL_SCENARIOS.findIndex((d) => d.id === activeDrill.id) + 1;
                            startNewGame('drills', DRILL_SCENARIOS[nextIdx].id);
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        >
                          挑战下一题
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => startNewGame(mode)}
                      className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        mode === 'drills' &&
                        winner.isPlayerWin &&
                        DRILL_SCENARIOS.findIndex((d) => d.id === activeDrill.id) <
                          DRILL_SCENARIOS.length - 1
                          ? 'bg-[#17202A] border border-slate-700 text-slate-200 hover:bg-[#1E2A36]'
                          : 'bg-emerald-600 text-white hover:bg-emerald-500'
                      }`}
                    >
                      {mode === 'drills' ? '重玩本题' : '再来一局'}
                    </button>
                    {(mode === 'solo' || mode === 'drills') && soloUndoCount > 0 && (
                      <button
                        type="button"
                        onClick={undoSoloShot}
                        className="w-full py-2 px-4 rounded-xl bg-[#17202A] border border-slate-700 text-slate-200 text-xs font-medium hover:bg-[#1E2A36] transition-colors inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        撤销最后一杆
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Unified Right Side Control Rail: Cue Spin + Power Gauge + Lock/Strike */}
          <aside className="flex flex-col gap-2 min-h-0">
            <div className="flex-1 min-h-0 grid grid-cols-[1fr_64px] gap-2 items-stretch">
              {/* Cue Tip Contact / English (Spin) Panel */}
              <div className="rounded-xl bg-[#090E14] border border-slate-700/80 shadow-[inset_0_2px_14px_rgba(0,0,0,0.6)] p-2.5 flex flex-col items-center justify-between gap-2 min-h-0">
                <div className="w-full flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setTipModalOpen(true)}
                    className="text-[11px] font-semibold text-slate-200 hover:text-emerald-300 transition-colors whitespace-nowrap"
                  >
                    加塞/击打点
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipModalOpen(true)}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors whitespace-nowrap"
                  >
                    放大
                  </button>
                </div>

                <button
                  type="button"
                  onPointerDown={handleTipPadPointerDown}
                  onPointerMove={handleTipPadPointerMove}
                  onPointerUp={handleTipPadPointerUp}
                  onPointerCancel={handleTipPadPointerCancel}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setTipModalOpen(true);
                    }
                  }}
                  aria-label="母球击打点：轻点打开精调弹窗，长按拖动直接调整位置"
                  title="轻点打开大球精调弹窗 · 长按拖动直接调整击打点"
                  className={`w-[72px] h-[72px] sm:w-[82px] sm:h-[82px] rounded-full bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#E2E8F0_65%,#94A3B8_100%)] border-2 shadow-[0_6px_16px_rgba(0,0,0,0.5)] relative shrink-0 touch-none select-none transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 group ${
                    tipScrubbing
                      ? 'border-emerald-400 scale-105 ring-4 ring-emerald-500/30 cursor-grabbing'
                      : 'border-slate-600 hover:border-emerald-400 cursor-pointer'
                  }`}
                >
                  <div className="absolute inset-y-2 left-1/2 w-px bg-slate-400/50 pointer-events-none" />
                  <div className="absolute inset-x-2 top-1/2 h-px bg-slate-400/50 pointer-events-none" />
                  <span
                    className={`absolute w-3.5 h-3.5 rounded-full bg-rose-600 border-[1.5px] border-white shadow-sm -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-transform ${
                      tipScrubbing ? 'scale-125' : ''
                    }`}
                    style={{
                      left: `${(tipOffset.x * 0.5 + 0.5) * 100}%`,
                      top: `${(-tipOffset.y * 0.5 + 0.5) * 100}%`,
                    }}
                  />
                  <span className="absolute inset-0 rounded-full ring-0 group-hover:ring-2 ring-emerald-400/40 transition-all pointer-events-none" />
                </button>

                <span className="text-[11px] text-emerald-400 font-medium text-center truncate w-full">
                  {spinLabel}
                </span>

                <div className="w-full grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setTipOffset({ x: 0, y: 0.62 })}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                      tipOffset.y > 0.4 && Math.abs(tipOffset.x) < 0.2
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#17202A] text-slate-300 hover:bg-[#1E2A36]'
                    }`}
                  >
                    高杆
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipOffset({ x: 0, y: -0.65 })}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                      tipOffset.y < -0.4 && Math.abs(tipOffset.x) < 0.2
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#17202A] text-slate-300 hover:bg-[#1E2A36]'
                    }`}
                  >
                    低杆
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipOffset({ x: -0.6, y: 0 })}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                      tipOffset.x < -0.4 && Math.abs(tipOffset.y) < 0.2
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#17202A] text-slate-300 hover:bg-[#1E2A36]'
                    }`}
                  >
                    左塞
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipOffset({ x: 0.6, y: 0 })}
                    className={`py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                      tipOffset.x > 0.4 && Math.abs(tipOffset.y) < 0.2
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#17202A] text-slate-300 hover:bg-[#1E2A36]'
                    }`}
                  >
                    右塞
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipOffset({ x: 0, y: 0 })}
                    className={`col-span-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                      Math.hypot(tipOffset.x, tipOffset.y) < 0.15
                        ? 'bg-emerald-600/90 text-white'
                        : 'bg-[#17202A] text-slate-400 hover:text-slate-200 hover:bg-[#1E2A36]'
                    }`}
                  >
                    中杆回正
                  </button>
                </div>
              </div>

              {/* Vertical Pro Cue Power Gauge */}
              <div
                ref={powerGaugeRef}
                onPointerDown={handleGaugePointerDown}
                onPointerMove={handleGaugePointerMove}
                onPointerUp={handleGaugePointerUp}
                onPointerCancel={handleGaugePointerCancel}
                onWheel={handleGaugeWheel}
                role="slider"
                aria-label="右侧竖向蓄力力度条"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={displayedPower}
                title="按住向下拖动拉杆蓄力；也可用滚轮或 ↑↓/WS 键盘微调力度"
                className={`rounded-xl bg-[#090E14] border border-slate-700/80 shadow-[inset_0_2px_14px_rgba(0,0,0,0.75)] flex flex-col items-center justify-between py-2 px-1 select-none touch-none transition-opacity ${
                  gaugeActive ? 'cursor-ns-resize opacity-100' : 'cursor-default opacity-45'
                }`}
              >
                <div className="text-center leading-tight">
                  <div className="text-[10px] text-slate-400 tracking-wider">力度</div>
                  <div className={`font-mono-num text-xs font-bold mt-0.5 ${powerTextColor}`}>
                    {displayedPower}%
                  </div>
                </div>

                <div className="flex-1 w-7 my-1.5 relative rounded-lg bg-[#05080C] border border-slate-800/90 overflow-hidden shadow-[inset_0_0_12px_rgba(0,0,0,0.9)]">
                  <div
                    style={{ height: `${displayedPower}%` }}
                    className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 ${
                      dragCharge === null ? 'transition-all duration-150' : ''
                    }`}
                  >
                    <div className="absolute inset-x-0 top-0 h-1.5 bg-white/60 blur-[1px]" />
                  </div>

                  {[25, 50, 75].map((tick) => (
                    <div
                      key={tick}
                      style={{ bottom: `${tick}%` }}
                      className="absolute inset-x-0 border-t border-white/15 pointer-events-none flex justify-between px-0.5"
                    >
                      <span className="w-1.5 h-px bg-white/30" />
                      <span className="w-1.5 h-px bg-white/30" />
                    </div>
                  ))}

                  <div
                    style={{
                      bottom: `calc(${Math.max(4, Math.min(96, displayedPower))}% - 5px)`,
                    }}
                    className={`absolute inset-x-0.5 h-2.5 rounded-full border shadow-md pointer-events-none flex items-center justify-center ${
                      dragCharge !== null
                        ? 'bg-amber-100 border-white shadow-[0_0_10px_rgba(52,211,153,0.8)]'
                        : 'bg-slate-200/90 border-slate-400 transition-all duration-150'
                    }`}
                  >
                    <span className="w-3 h-0.5 rounded-full bg-slate-700" />
                  </div>
                </div>

                <span
                  className={`text-[10px] font-medium tracking-wide whitespace-nowrap ${
                    dragCharge !== null ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                >
                  {dragCharge !== null
                    ? mode === 'solo' || mode === 'drills'
                      ? '松手定力'
                      : '松手出杆'
                    : mode === 'solo' || mode === 'drills'
                      ? '拖动调力'
                      : '下拉蓄力'}
                </span>
              </div>
            </div>

            {/* Compact Lock & Confirm Strike Actions */}
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleAimLock}
                disabled={phase !== 'aiming' || turn !== 'player'}
                className={`h-8 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  aimLocked
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 hover:bg-amber-500/30'
                    : 'bg-[#17202A] border-slate-700 text-slate-300 hover:bg-[#1E2A36]'
                }`}
                title="锁定或解锁瞄准角度 (快捷键 L)"
              >
                {aimLocked ? '已锁定方向 (L)' : '锁定方向 (L)'}
              </button>
              <button
                type="button"
                onClick={handleManualStrike}
                disabled={phase !== 'aiming' || turn !== 'player'}
                className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-medium hover:bg-emerald-500 disabled:opacity-35 disabled:pointer-events-none transition-colors shadow-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                {mode === 'solo' || mode === 'drills'
                  ? `确认击球 (${powerSlider}%)`
                  : `按设定击球 (${powerSlider}%)`}
              </button>
            </div>
          </aside>
        </div>

        {/* Single-Line Compact Footer: Hint + Rules + Shortcuts */}
        <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400 flex-wrap pt-0.5">
          <span className="truncate">
            {phase === 'placing-cue'
              ? mode === 'snooker'
                ? '白球洗袋/争黑：请在左侧 D 形开球区内点击空位放置白球'
                : cuePlaceBehindLine
                  ? '开球犯规：请在开球线左侧（绿色区域）点击空位放置线后自由球'
                  : '在绿色台面上点击任意空位放置自由球'
              : mode === 'solo' || mode === 'drills'
                ? '练习模式：拖杆/力度条仅调力并锁方向，调好后按 Space 或点「确认击球」出杆'
                : '拖杆蓄力出杆 · 红叉虚环标记禁击球 · 绿虚线预演母球分离'}
          </span>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {aimLocked && (
              <span className="text-amber-300 font-medium">方向已锁定</span>
            )}
            <span className="hidden sm:inline text-slate-500">
              {mode === 'vs-ai'
                ? '开球不定花 · 双色同进保持开放 · 清台后黑8任意袋获胜'
                : mode === 'snooker'
                  ? '红1彩2–7交替 · 清红前彩球复位 · 犯规罚4–7分 · 平分争黑'
                  : mode === 'drills'
                    ? '限杆清完目标球 · 勿进障碍球 · Z 撤销'
                    : '清空1–7及9–15后进黑8 · Z 无限撤销'}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400">L 锁方向 · G 辅助线 · ↑↓/WS 调力 · Space 击球</span>
          </div>
        </div>
      </section>

      {/* Large Precision Cue-Ball Strike Point Modal */}
      {tipModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="精细选择母球击打部位"
          onClick={() => setTipModalOpen(false)}
          className="fixed inset-0 z-50 bg-[#05080C]/55 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl bg-[#111820] border border-slate-700/90 shadow-[0_24px_70px_rgba(0,0,0,0.72)] overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0D141C]">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm sm:text-base font-bold text-slate-100">母球击打部位精调</h2>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                  {spinLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTipModalOpen(false)}
                aria-label="关闭弹窗"
                className="w-8 h-8 rounded-lg bg-[#17202A] border border-slate-700 text-slate-300 hover:text-white hover:bg-[#1E2A36] flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6">
              {/* Interactive Big Cue Ball */}
              <div className="relative flex items-center justify-center shrink-0 p-4">
                <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[11px] text-slate-400 font-medium whitespace-nowrap">
                  高杆 (前旋)
                </span>
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[11px] text-slate-400 font-medium whitespace-nowrap">
                  低杆 (拉回)
                </span>
                <span className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 text-[11px] text-slate-400 font-medium">
                  左塞
                </span>
                <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 text-[11px] text-slate-400 font-medium">
                  右塞
                </span>

                <div
                  onPointerDown={handleTipModalPointerDown}
                  onPointerMove={handleTipModalPointerMove}
                  onPointerUp={handleTipModalPointerUp}
                  onPointerCancel={handleTipModalPointerUp}
                  className="w-56 h-56 sm:w-64 sm:h-64 rounded-full bg-[radial-gradient(circle_at_34%_28%,#FFFFFF_0%,#F1F5F9_42%,#CBD5E1_76%,#64748B_100%)] border-2 border-slate-500/80 shadow-[inset_-12px_-16px_28px_rgba(15,23,42,0.35),0_18px_40px_rgba(0,0,0,0.65)] relative cursor-crosshair touch-none select-none"
                >
                  {/* Safe max-tip boundary circle (72%) */}
                  <div
                    className="absolute inset-0 m-auto rounded-full border border-dashed border-rose-500/45 pointer-events-none"
                    style={{ width: '72%', height: '72%' }}
                  />
                  {/* Moderate spin zone circle (36%) */}
                  <div
                    className="absolute inset-0 m-auto rounded-full border border-dashed border-slate-500/35 pointer-events-none"
                    style={{ width: '36%', height: '36%' }}
                  />
                  {/* Center crosshair lines */}
                  <div className="absolute inset-y-4 left-1/2 -translate-x-1/2 w-px bg-slate-500/35 pointer-events-none" />
                  <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-px bg-slate-500/35 pointer-events-none" />

                  {/* Center dot reference */}
                  <div className="absolute top-1/2 left-1/2 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-500/35 pointer-events-none" />

                  {/* Selected cue-tip chalk contact mark */}
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
                    style={{
                      left: `${(tipOffset.x * 0.5 + 0.5) * 100}%`,
                      top: `${(-tipOffset.y * 0.5 + 0.5) * 100}%`,
                    }}
                  >
                    <span className="w-8 h-8 rounded-full bg-sky-500/25 border border-sky-500/60 shadow-[0_0_14px_rgba(14,165,233,0.45)] flex items-center justify-center">
                      <span className="w-4 h-4 rounded-full bg-[#E11D48] border-2 border-white shadow-md" />
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Controls & Live Spin Telemetry */}
              <div className="flex-1 w-full flex flex-col gap-4">
                <div className="rounded-xl bg-[#0B1016] border border-slate-800 p-3 grid grid-cols-2 gap-2 text-center">
                  <div>
                    <div className="text-[11px] text-slate-400">左右塞 (X)</div>
                    <div className="font-mono-num text-sm font-bold text-slate-100 mt-0.5">
                      {tipOffset.x === 0
                        ? '0%'
                        : `${tipOffset.x > 0 ? '右 ' : '左 '}${Math.round(Math.abs(tipOffset.x) * 100)}%`}
                    </div>
                  </div>
                  <div className="border-l border-slate-800">
                    <div className="text-[11px] text-slate-400">高低杆 (Y)</div>
                    <div className="font-mono-num text-sm font-bold text-slate-100 mt-0.5">
                      {tipOffset.y === 0
                        ? '0%'
                        : `${tipOffset.y > 0 ? '高 ' : '低 '}${Math.round(Math.abs(tipOffset.y) * 100)}%`}
                    </div>
                  </div>
                </div>

                {/* 9-Point Quick Spin Presets */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] text-slate-400">常用杆法快捷选择</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: '高左', x: -0.45, y: 0.45 },
                      { label: '高杆', x: 0, y: 0.62 },
                      { label: '高右', x: 0.45, y: 0.45 },
                      { label: '左塞', x: -0.6, y: 0 },
                      { label: '中杆', x: 0, y: 0 },
                      { label: '右塞', x: 0.6, y: 0 },
                      { label: '低左', x: -0.45, y: -0.45 },
                      { label: '低杆', x: 0, y: -0.65 },
                      { label: '低右', x: 0.45, y: -0.45 },
                    ].map((preset) => {
                      const active =
                        Math.hypot(tipOffset.x - preset.x, tipOffset.y - preset.y) < 0.08;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setTipOffset({ x: preset.x, y: preset.y })}
                          className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-[#17202A] border-slate-700/80 text-slate-300 hover:bg-[#1E2A36] hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2 text-[11px] text-slate-300 flex items-center justify-between gap-2">
                  <span>
                    {longAimGuide
                      ? '击打点已实时联动台面白球停点预测'
                      : '开启超长辅助线可实时预览停球点变化'}
                  </span>
                  {!longAimGuide && (
                    <button
                      type="button"
                      onClick={toggleLongAimGuide}
                      className="px-2 py-0.5 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-500 shrink-0"
                    >
                      开启
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTipOffset({ x: 0, y: 0 })}
                    className="px-4 py-2 rounded-xl bg-[#17202A] border border-slate-700 text-xs font-medium text-slate-300 hover:bg-[#1E2A36] hover:text-white transition-colors"
                  >
                    回正中杆
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipModalOpen(false)}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 transition-colors"
                  >
                    完成
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
