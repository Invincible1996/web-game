export type PoolMode = 'vs-ai' | 'snooker' | 'solo' | 'drills';
export type TurnOwner = 'player' | 'ai';
export type BallSuit = 'solid' | 'stripe';
export type SnookerTarget = 'red' | 'color' | 2 | 3 | 4 | 5 | 6 | 7;
export type PlayPhase =
  | 'aiming'
  | 'placing-cue'
  | 'shooting'
  | 'ai-thinking'
  | 'game-over';

export type Quat = [number, number, number, number]; // [w, x, y, z]

export interface Ball {
  num: number; // 0 = cue, 1-7 = solid, 8 = black, 9-15 = stripe (snooker: 101-115 red, 2-7 colors)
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

export interface Pocket {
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

export interface JawBumper {
  x: number;
  y: number;
  r: number;
}

export interface ImpactEffect {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  maxR: number;
  color: string;
}

export interface PoolStats {
  aiWins: number;
  soloBestShots: number | null;
  snookerWins: number;
  snookerBestBreak: number;
  drillsCompleted: string[];
}

export interface SnookerHud {
  playerScore: number;
  aiScore: number;
  currentBreak: number;
  breakBalls: number[];
  target: SnookerTarget;
  remainingReds: number;
  remainingPoints: number;
  respottedBlack: boolean;
}

export interface SoloUndoSnapshot {
  balls: Ball[];
  shotCount: number;
  isBreakShot: boolean;
  aimAngle: number;
}

export interface DrillScenario {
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

export interface RayHit {
  endX: number;
  endY: number;
  t: number;
  hitKind: 'ball' | 'wall-x' | 'wall-y' | 'pocket';
  hitBall: Ball | null;
  hitPocket: Pocket | null;
}

export interface CuePrediction {
  path: Array<{ x: number; y: number }>;
  ballPaths: Record<number, Array<{ x: number; y: number }>>;
  finalX: number;
  finalY: number;
  scratched: boolean;
  scratchPocket: Pocket | null;
}

export interface PhysicsBall {
  num: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  wz: number;
  pocketed: boolean;
}
