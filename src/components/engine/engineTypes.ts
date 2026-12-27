export type EngineViewMode = 'single' | 'inline4';

export type StrokePhaseId = 'intake' | 'compression' | 'power' | 'exhaust';

export interface StrokeInfo {
  id: StrokePhaseId;
  name: string;
  english: string;
  angleRange: string;
  color: string;
  bgGlow: string;
  intakeValve: '开启' | '关闭';
  exhaustValve: '开启' | '关闭';
  pistonDir: '下行 (上止点→下止点)' | '上行 (下止点→上止点)';
  summary: string;
}

export const STROKE_INFO_MAP: Record<StrokePhaseId, StrokeInfo> = {
  intake: {
    id: 'intake',
    name: '吸气冲程',
    english: 'INTAKE',
    angleRange: '0° – 180°',
    color: '#38BDF8',
    bgGlow: 'rgba(56, 189, 248, 0.22)',
    intakeValve: '开启',
    exhaustValve: '关闭',
    pistonDir: '下行 (上止点→下止点)',
    summary: '进气门开启，活塞向下运动产生负压，将空气与雾化燃油的混合气吸入气缸。',
  },
  compression: {
    id: 'compression',
    name: '压缩冲程',
    english: 'COMPRESSION',
    angleRange: '180° – 360°',
    color: '#A78BFA',
    bgGlow: 'rgba(167, 139, 250, 0.22)',
    intakeValve: '关闭',
    exhaustValve: '关闭',
    pistonDir: '上行 (下止点→上止点)',
    summary: '进排气门全部关闭，活塞向上运动剧烈压缩混合气，缸内压力与温度急剧攀升。',
  },
  power: {
    id: 'power',
    name: '做功冲程',
    english: 'POWER',
    angleRange: '360° – 540°',
    color: '#F97316',
    bgGlow: 'rgba(249, 115, 22, 0.26)',
    intakeValve: '关闭',
    exhaustValve: '关闭',
    pistonDir: '下行 (上止点→下止点)',
    summary: '火花塞高压点火引燃混合气，高温高压燃气膨胀猛推活塞下行，经连杆驱动曲轴输出动力。',
  },
  exhaust: {
    id: 'exhaust',
    name: '排气冲程',
    english: 'EXHAUST',
    angleRange: '540° – 720°',
    color: '#94A3B8',
    bgGlow: 'rgba(148, 163, 184, 0.22)',
    intakeValve: '关闭',
    exhaustValve: '开启',
    pistonDir: '上行 (下止点→上止点)',
    summary: '排气门开启，活塞向上推挤，将燃烧后的高温废气经排气歧管排出气缸，准备下一循环。',
  },
};

export interface GasParticle {
  /** Normalized x in [-1, 1] relative to cylinder bore half-width */
  nx: number;
  /** Normalized y in [0, 1] between cylinder head (0) and piston crown (1) */
  ny: number;
  vx: number;
  vy: number;
  size: number;
  kind: 'intake' | 'fuel' | 'ember' | 'exhaust';
  life: number;
  maxLife: number;
}

export interface EngineTelemetry {
  rpm: number;
  throttle: number; // 0..1
  crankDeg: number; // 0..720
  stroke: StrokePhaseId;
  pressureBar: number; // 0.8..75 bar
  tempC: number; // 90..2100 C
  horsepower: number;
  torqueNm: number;
  intakeLift: number; // 0..1
  exhaustLift: number; // 0..1
  sparkActive: boolean;
  totalCycles: number;
  peakRpm: number;
}

export function normalizeCycleDeg(deg: number): number {
  const m = deg % 720;
  return m < 0 ? m + 720 : m;
}

export function getStrokeFromDeg(cycleDeg: number): StrokePhaseId {
  const d = normalizeCycleDeg(cycleDeg);
  if (d < 180) return 'intake';
  if (d < 360) return 'compression';
  if (d < 540) return 'power';
  return 'exhaust';
}

/** Smooth raised-cosine cam lift profile in [0, 1] */
export function getIntakeValveLift(cycleDeg: number): number {
  const d = normalizeCycleDeg(cycleDeg);
  // Opens slightly before TDC (712°) and closes slightly after BDC (192°)
  let t = -1;
  if (d >= 710) {
    t = (d - 710) / 202;
  } else if (d <= 192) {
    t = (d + 10) / 202;
  }
  if (t < 0 || t > 1) return 0;
  return Math.pow(Math.sin(t * Math.PI), 1.45);
}

export function getExhaustValveLift(cycleDeg: number): number {
  const d = normalizeCycleDeg(cycleDeg);
  // Opens around 528° and closes around 728° (8° past TDC)
  let t = -1;
  if (d >= 528) {
    t = (d - 528) / 200;
  } else if (d <= 8) {
    t = (d + 192) / 200;
  }
  if (t < 0 || t > 1) return 0;
  return Math.pow(Math.sin(t * Math.PI), 1.45);
}

/** Exact slider-crank piston displacement normalized to [0 (TDC), 1 (BDC)] */
export function getPistonStrokeFraction(cycleDeg: number, rodRatio = 3.2): number {
  const rad = (normalizeCycleDeg(cycleDeg) * Math.PI) / 180;
  // y from TDC = R * (1 - cos(theta) + lambda - sqrt(lambda^2 - sin^2(theta)))
  // Divided by 2R gives fraction in [0, 1]
  const sinT = Math.sin(rad);
  const cosT = Math.cos(rad);
  const disp = 1 - cosT + rodRatio - Math.sqrt(rodRatio * rodRatio - sinT * sinT);
  return Math.max(0, Math.min(1, disp / 2));
}

/** Approximate in-cylinder pressure (bar) and gas temperature (°C) for educational telemetry & P-V curve */
export function getCylinderThermodynamics(
  cycleDeg: number,
  throttle: number
): { pressureBar: number; tempC: number; sparkIntensity: number; flameIntensity: number } {
  const d = normalizeCycleDeg(cycleDeg);
  const load = 0.35 + throttle * 0.65;

  // Spark window near TDC compression->power (352°..374°)
  let sparkIntensity = 0;
  if (d >= 352 && d <= 376) {
    const center = 360;
    sparkIntensity = Math.max(0, 1 - Math.abs(d - center) / 14);
  }

  // Flame intensity in early-to-mid power stroke
  let flameIntensity = 0;
  if (d >= 356 && d <= 525) {
    if (d < 388) {
      flameIntensity = (d - 356) / 32;
    } else {
      flameIntensity = Math.pow(1 - (d - 388) / 137, 1.35);
    }
  }

  // Volume ratio V / V_clearance (compression ratio r = 10.5)
  const r = 10.5;
  const strokeFrac = getPistonStrokeFraction(d);
  const vRatio = 1 + (r - 1) * strokeFrac; // 1 at TDC, 10.5 at BDC

  let pressureBar = 1.0;
  let tempC = 95;

  if (d < 180) {
    // Intake: slight vacuum depending on throttle opening
    pressureBar = 0.45 + throttle * 0.52;
    tempC = 65 + (1 - throttle) * 20;
  } else if (d < 360) {
    // Polytropic compression P * V^1.32 = const
    const pIntake = 0.48 + throttle * 0.52;
    const compFactor = Math.pow(r / vRatio, 1.32);
    pressureBar = pIntake * compFactor;
    tempC = 75 * Math.pow(r / vRatio, 0.32) + 25;
  } else if (d < 540) {
    // Combustion pressure spike peaking around 374° then adiabatic expansion
    const peakP = 28 + load * 48;
    const anglePastTdc = d - 360;
    const burnBell = Math.exp(-Math.pow((anglePastTdc - 14) / 22, 2));
    const expansion = Math.pow(1.25 / Math.max(1.0, vRatio), 1.28);
    pressureBar = Math.max(2.2, peakP * (0.45 * burnBell + 0.55 * expansion));
    tempC = Math.max(480, (680 + load * 1450) * (0.38 * burnBell + 0.62 * Math.pow(1 / vRatio, 0.35)));
  } else {
    // Exhaust blowdown then steady exhaust push
    const blowdown = Math.exp(-(d - 540) / 32);
    pressureBar = 1.15 + blowdown * (2.6 + load * 1.8);
    tempC = 520 + blowdown * 360 + load * 180;
  }

  return { pressureBar, tempC, sparkIntensity, flameIntensity };
}
