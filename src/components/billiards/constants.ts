import { DrillScenario, JawBumper, Pocket, PoolMode } from './types';

export const STATS_KEY = 'billiards_workshop_stats_v1';

// Logical canvas coordinates (920 x 520, inner felt 800 x 400)
export const CANVAS_W = 920;
export const CANVAS_H = 520;
export const FELT_X = 60;
export const FELT_Y = 60;
export const FELT_W = 800;
export const FELT_H = 400;
export const FELT_R = FELT_X + FELT_W;
export const FELT_B = FELT_Y + FELT_H;
export const MID_X = FELT_X + FELT_W / 2;
export const MID_Y = FELT_Y + FELT_H / 2;
export const HEADSTRING_X = FELT_X + 200;

export const POOL_BALL_R = 12.5;
export const SNOOKER_BALL_R = 10.5;
export const BALL_R = POOL_BALL_R;

export const SNOOKER_BAULK_X = FELT_X + 166;
export const SNOOKER_D_R = 66;
export const SNOOKER_COLOR_ORDER: readonly (2 | 3 | 4 | 5 | 6 | 7)[] = [2, 3, 4, 5, 6, 7];

export const SNOOKER_COLOR_SPOTS: Record<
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

export const getBallR = (mode: PoolMode) => (mode === 'snooker' ? SNOOKER_BALL_R : POOL_BALL_R);

export const getTablePan = (x: number) =>
  Math.max(-0.65, Math.min(0.65, ((x - MID_X) / (FELT_W / 2)) * 0.65));

export const CORNER_CUT = 32;
export const SIDE_CUT = 25;
export const JAW_R = 6;

export const POCKETS: Pocket[] = [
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
export const JAW_BUMPERS: JawBumper[] = [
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

export const BALL_COLORS: Record<number, string> = {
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

export const DRILL_SCENARIOS: DrillScenario[] = [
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
