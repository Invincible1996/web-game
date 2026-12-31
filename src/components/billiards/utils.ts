import {
  BALL_R,
  CORNER_CUT,
  FELT_B,
  FELT_H,
  FELT_R,
  FELT_W,
  FELT_X,
  FELT_Y,
  HEADSTRING_X,
  MID_Y,
  POCKETS,
  SIDE_CUT,
  SNOOKER_BALL_R,
  SNOOKER_BAULK_X,
  SNOOKER_COLOR_ORDER,
  SNOOKER_COLOR_SPOTS,
  SNOOKER_D_R,
  STATS_KEY,
} from './constants';
import {
  Ball,
  BallSuit,
  DrillScenario,
  PlayPhase,
  Pocket,
  PoolMode,
  PoolStats,
  Quat,
  RayHit,
  SnookerColorNum,
  SnookerTarget,
  TurnOwner,
} from './types';

export function randomQuat(): Quat {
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

export function rotateQuatByAngVel(q: Quat, wx: number, wy: number, wz: number, dt: number): Quat {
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

export function quatToBasis(q: Quat) {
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

export function savePoolStats(stats: PoolStats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function getBallSuit(num: number): BallSuit | null {
  if (num >= 1 && num <= 7) return 'solid';
  if (num >= 9 && num <= 15) return 'stripe';
  return null;
}

export function createDrillRack(drill: DrillScenario): Ball[] {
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

export function createInitialRack(): Ball[] {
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

export function isSnookerRed(num: number): boolean {
  return num >= 101 && num <= 115;
}

export function isSnookerColor(num: number): num is 2 | 3 | 4 | 5 | 6 | 7 {
  return num >= 2 && num <= 7;
}

export function getSnookerBallValue(num: number): number {
  if (isSnookerRed(num)) return 1;
  if (isSnookerColor(num)) return num;
  return 0;
}

export function getSnookerBallName(num: number): string {
  if (isSnookerRed(num)) return '红球';
  if (isSnookerColor(num)) return SNOOKER_COLOR_SPOTS[num].name;
  return '白球';
}

export function getSnookerTargetLabel(
  target: SnookerTarget,
  nominatedColor?: SnookerColorNum | null,
  freeBallNum?: number | null
): string {
  if (freeBallNum != null) {
    const basePts = target === 'red' ? 1 : typeof target === 'number' ? target : 1;
    return `自由球 ${getSnookerBallName(freeBallNum)} (${basePts}分)`;
  }
  if (target === 'red') return '红球 (1分)';
  if (target === 'color') {
    if (nominatedColor) {
      return `指定${SNOOKER_COLOR_SPOTS[nominatedColor].name} (${nominatedColor}分)`;
    }
    return '请先指定彩球 (2–7分)';
  }
  return `${SNOOKER_COLOR_SPOTS[target].name} (${target}分)`;
}

export function isLegalSnookerTarget(
  num: number,
  target: SnookerTarget,
  nominatedColor?: SnookerColorNum | null,
  freeBallNum?: number | null
): boolean {
  if (freeBallNum != null && num === freeBallNum) return true;
  if (target === 'red') return isSnookerRed(num);
  if (target === 'color') {
    return nominatedColor ? num === nominatedColor : isSnookerColor(num);
  }
  return num === target;
}

/**
 * Returns all non-pocketed object balls currently touching the cue ball.
 */
export function getSnookerTouchingBalls(balls: Ball[], ballR = SNOOKER_BALL_R): Ball[] {
  const cue = balls[0];
  if (!cue || cue.pocketed) return [];
  const touchDist = ballR * 2 + 0.85;
  return balls.filter(
    (b) => !b.pocketed && b.num !== 0 && Math.hypot(b.x - cue.x, b.y - cue.y) <= touchDist
  );
}

/**
 * WPBSA Snooker definition: a player is snookered when the cue ball cannot travel in a
 * straight line to strike BOTH extreme edges (full-ball clearance on both sides) of ANY ball on.
 */
export function isSnookeredOnAllTargets(
  balls: Ball[],
  target: SnookerTarget,
  ballR = SNOOKER_BALL_R
): boolean {
  const cue = balls[0];
  if (!cue || cue.pocketed) return false;
  const targets = balls.filter((b) => !b.pocketed && b.num !== 0 && isLegalSnookerTarget(b.num, target));
  if (targets.length === 0) return false;

  const minX = FELT_X + ballR;
  const maxX = FELT_R - ballR;
  const minY = FELT_Y + ballR;
  const maxY = FELT_B - ballR;

  for (const t of targets) {
    const dx = t.x - cue.x;
    const dy = t.y - cue.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= ballR * 2 + 0.85) {
      // Touching a ball on is never snookered
      return false;
    }

    const baseAng = Math.atan2(dy, dx);
    // Extreme grazing contact requires cue ball center to reach offset ~1.90*R on both sides
    const edgeOffset = Math.min(dist * 0.98, ballR * 1.9);
    const halfSpread = Math.asin(edgeOffset / dist);
    const reach = Math.sqrt(Math.max(1, dist * dist - edgeOffset * edgeOffset));
    const ignore = new Set([0, t.num]);

    let bothEdgesClear = true;
    for (const sign of [-1, 1]) {
      const ang = baseAng + sign * halfSpread;
      const gx = cue.x + Math.cos(ang) * reach;
      const gy = cue.y + Math.sin(ang) * reach;
      if (gx < minX || gx > maxX || gy < minY || gy > maxY) {
        bothEdgesClear = false;
        break;
      }
      if (isSegmentBlocked(cue.x, cue.y, gx, gy, balls, ignore, ballR * 0.98)) {
        bothEdgesClear = false;
        break;
      }
    }

    if (bothEdgesClear) return false;
  }

  return true;
}

export function getNextSnookerClearanceTarget(balls: Ball[]): 2 | 3 | 4 | 5 | 6 | 7 | null {
  for (const num of SNOOKER_COLOR_ORDER) {
    const ball = balls.find((b) => b.num === num);
    if (ball && !ball.pocketed) return num;
  }
  return null;
}

export function getSnookerRemainingPoints(balls: Ball[], target: SnookerTarget): number {
  const remainingReds = balls.filter((b) => !b.pocketed && isSnookerRed(b.num)).length;
  if (remainingReds > 0) {
    return remainingReds * 8 + 27 + (target === 'color' ? 7 : 0);
  }
  if (target === 'color') {
    return 27 + 7;
  }
  return balls.reduce((sum, b) => (!b.pocketed && isSnookerColor(b.num) ? sum + b.num : sum), 0);
}

export function clampToSnookerD(x: number, y: number): { x: number; y: number } {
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

export function createSnookerRack(): Ball[] {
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

export function castTableRay(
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

export function isSegmentBlocked(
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

export function findSafeSpot(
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

export function respotSnookerColor(ball: Ball, balls: Ball[]) {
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
    // Official WPBSA rule: straight line from own spot toward top cushion (+x) first
    const maxX = FELT_R - SNOOKER_BALL_R - 2;
    for (let x = ownSpot.x + 1; x <= maxX; x += 1) {
      if (isSpotClear(x, ownSpot.y)) {
        chosen = { x, y: ownSpot.y };
        break;
      }
    }
  }

  if (!chosen) {
    // If no room toward top cushion, straight line from own spot toward baulk cushion (-x)
    const minX = FELT_X + SNOOKER_BALL_R + 2;
    for (let x = ownSpot.x - 1; x >= minX; x -= 1) {
      if (isSpotClear(x, ownSpot.y)) {
        chosen = { x, y: ownSpot.y };
        break;
      }
    }
  }

  if (!chosen) {
    chosen = findSafeSpot(
      ownSpot.x,
      ownSpot.y,
      balls,
      ball.num,
      FELT_R - SNOOKER_BALL_R - 2,
      SNOOKER_BALL_R
    );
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

export function isPlayerOnEightNow(sim: {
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
