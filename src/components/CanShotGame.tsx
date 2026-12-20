import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, RotateCcw, Trophy, Wind } from 'lucide-react';
import { soundFX } from '../utils/sound';

type GamePhase = 'aim' | 'bullet' | 'flying' | 'result';
type HitZoneId = 'top' | 'upper' | 'center' | 'lower' | 'base' | 'miss';

interface WeaponSpec {
  id: 'air' | 'revolver' | 'sniper';
  name: string;
  subtitle: string;
  power: number;
  swayRad: number;
  swaySpeed: number;
  barrelLength: number;
}

interface CanFlavor {
  id: string;
  name: string;
  bodyColor: string;
  stripeColor: string;
  sprayColor: string;
}

interface ShotRecord {
  id: number;
  distance: number;
  airDistance: number;
  rollDistance: number;
  zoneId: HitZoneId;
  zoneLabel: string;
  weaponName: string;
  wind: number;
  isRecord: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  onGround: boolean;
}

interface BounceMark {
  x: number;
  index: number;
}

interface BounceRipple {
  x: number;
  life: number;
  maxLife: number;
  strength: number;
}

interface SimState {
  phase: GamePhase;
  // Gun & bullet state
  gunAngle: number;
  gunRecoil: number;
  bulletX: number;
  bulletY: number;
  bulletVx: number;
  bulletVy: number;
  plannedHitY: number;
  plannedHitCan: boolean;
  // Can rigid-body state
  canX: number;
  canY: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  squash: number;
  // Trajectory metrics
  trail: TrailPoint[];
  bounceMarks: BounceMark[];
  bounceRipples: BounceRipple[];
  firstLandX: number | null;
  maxHeight: number;
  apexX: number;
  bounces: number;
  // Camera
  camX: number;
  camShake: number;
  zoom: number;
  anchorRatio: number; // screen X ratio for world camX
  shotTime: number;
  hitFlash: number;
  particles: Particle[];
  lastHitZone: HitZoneId;
  lastHitLabel: string;
  lastHitNote: string;
  lastHitPercent: number;
}

const WEAPONS: WeaponSpec[] = [
  {
    id: 'air',
    name: '气步枪',
    subtitle: '枪口极稳 · 标准初速',
    power: 1.0,
    swayRad: 0.012,
    swaySpeed: 1.9,
    barrelLength: 0.56,
  },
  {
    id: 'revolver',
    name: '左轮手枪',
    subtitle: '轻微晃动 · 强劲冲击',
    power: 1.22,
    swayRad: 0.036,
    swaySpeed: 2.4,
    barrelLength: 0.42,
  },
  {
    id: 'sniper',
    name: '重型狙击',
    subtitle: '呼吸晃动 · 极限远射',
    power: 1.44,
    swayRad: 0.062,
    swaySpeed: 2.9,
    barrelLength: 0.68,
  },
];

const CAN_FLAVORS: CanFlavor[] = [
  {
    id: 'cola',
    name: '经典可乐',
    bodyColor: '#DC2626',
    stripeColor: '#FEF2F2',
    sprayColor: 'rgba(185, 28, 28, 0.72)',
  },
  {
    id: 'lime',
    name: '青柠苏打',
    bodyColor: '#16A34A',
    stripeColor: '#ECFDF5',
    sprayColor: 'rgba(74, 222, 128, 0.8)',
  },
  {
    id: 'berry',
    name: '冰蓝气泡',
    bodyColor: '#2563EB',
    stripeColor: '#EFF6FF',
    sprayColor: 'rgba(96, 165, 250, 0.8)',
  },
  {
    id: 'peach',
    name: '蜜桃乌龙',
    bodyColor: '#EA580C',
    stripeColor: '#FFF7ED',
    sprayColor: 'rgba(251, 146, 60, 0.8)',
  },
];

const BEST_STORAGE_KEY = 'can_shot_best_distance_v1';
const HISTORY_STORAGE_KEY = 'can_shot_recent_shots_v1';

const PEDESTAL_HEIGHT = 0.82;
const CAN_WIDTH = 0.24;
const CAN_HEIGHT = 0.48;
const CAN_RADIUS = CAN_WIDTH / 2;
const GUN_X = -1.25;
const GUN_Y = PEDESTAL_HEIGHT + CAN_HEIGHT * 0.5;

function randomWind(): number {
  const raw = Math.random() * 4.4 - 1.8;
  return Math.round(raw * 10) / 10;
}

function loadBestDistance(): number {
  try {
    const v = localStorage.getItem(BEST_STORAGE_KEY);
    return v ? parseFloat(v) || 0 : 0;
  } catch {
    return 0;
  }
}

function loadShotHistory(): ShotRecord[] {
  try {
    const v = localStorage.getItem(HISTORY_STORAGE_KEY);
    return v ? (JSON.parse(v) as ShotRecord[]) : [];
  } catch {
    return [];
  }
}

function classifyZone(relY: number): {
  id: Exclude<HitZoneId, 'miss'>;
  label: string;
  color: string;
} {
  if (relY < 0.18) {
    return { id: 'top', label: '罐顶边缘', color: '#E11D48' };
  }
  if (relY < 0.42) {
    return { id: 'upper', label: '罐肩偏上', color: '#D97706' };
  }
  if (relY < 0.66) {
    return { id: 'center', label: '中轴甜点区', color: '#059669' };
  }
  if (relY < 0.88) {
    return { id: 'lower', label: '罐底重心区', color: '#0284C7' };
  }
  return { id: 'base', label: '底座边缘', color: '#9333EA' };
}

function getAimZoom(canvasWidth: number): number {
  return Math.max(115, Math.min(185, canvasWidth * 0.22));
}

export const CanShotGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [weaponId, setWeaponId] = useState<WeaponSpec['id']>('revolver');
  const [flavorIdx, setFlavorIdx] = useState(0);
  const [wind, setWind] = useState<number>(() => randomWind());
  const [bestDistance, setBestDistance] = useState<number>(() => loadBestDistance());
  const [shotHistory, setShotHistory] = useState<ShotRecord[]>(() => loadShotHistory());

  const [phase, setPhase] = useState<GamePhase>('aim');
  const [liveDistance, setLiveDistance] = useState(0);
  const [hoverZoneLabel, setHoverZoneLabel] = useState<string>('上下移动鼠标瞄准易拉罐左侧');
  const [resultSummary, setResultSummary] = useState<{
    distance: number;
    airDistance: number;
    rollDistance: number;
    zoneId: HitZoneId;
    zoneLabel: string;
    note: string;
    maxHeight: number;
    bounces: number;
    isNewRecord: boolean;
  } | null>(null);

  const weapon = useMemo(
    () => WEAPONS.find((w) => w.id === weaponId) ?? WEAPONS[0],
    [weaponId]
  );
  const flavor = CAN_FLAVORS[flavorIdx % CAN_FLAVORS.length];

  const simRef = useRef<SimState>({
    phase: 'aim',
    gunAngle: 0,
    gunRecoil: 0,
    bulletX: GUN_X,
    bulletY: GUN_Y,
    bulletVx: 0,
    bulletVy: 0,
    plannedHitY: GUN_Y,
    plannedHitCan: true,
    canX: 0,
    canY: PEDESTAL_HEIGHT + CAN_HEIGHT / 2,
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 0,
    squash: 0,
    trail: [],
    bounceMarks: [],
    bounceRipples: [],
    firstLandX: null,
    maxHeight: PEDESTAL_HEIGHT + CAN_HEIGHT / 2,
    apexX: 0,
    bounces: 0,
    camX: 0,
    camShake: 0,
    zoom: 165,
    anchorRatio: 0.36,
    shotTime: 0,
    hitFlash: 0,
    particles: [],
    lastHitZone: 'center',
    lastHitLabel: '',
    lastHitNote: '',
    lastHitPercent: 50,
  });

  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 300,
    y: 200,
    active: false,
  });
  const lastHoverLabelRef = useRef<string>('');
  const lastLiveDistRef = useRef<number>(0);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 420 });
  const clockRef = useRef<number>(0);

  const weaponRef = useRef(weapon);
  weaponRef.current = weapon;
  const windRef = useRef(wind);
  windRef.current = wind;
  const bestRef = useRef(bestDistance);
  bestRef.current = bestDistance;
  const flavorRef = useRef(flavor);
  flavorRef.current = flavor;

  const worldToScreen = useCallback((wx: number, wy: number) => {
    const { w, h } = canvasSizeRef.current;
    const sim = simRef.current;
    const groundScreenY = h * 0.82;
    const originScreenX = w * sim.anchorRatio - sim.camX * sim.zoom;
    return {
      sx: originScreenX + wx * sim.zoom,
      sy: groundScreenY - wy * sim.zoom,
    };
  }, []);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { w, h } = canvasSizeRef.current;
    const sim = simRef.current;
    const groundScreenY = h * 0.82;
    const originScreenX = w * sim.anchorRatio - sim.camX * sim.zoom;
    return {
      wx: (sx - originScreenX) / sim.zoom,
      wy: (groundScreenY - sy) / sim.zoom,
    };
  }, []);

  const computeAimRay = useCallback(
    (nowSec: number) => {
      const wSpec = weaponRef.current;
      const base = pointerRef.current;
      const { wx, wy } = screenToWorld(base.x, base.y);
      const dx = Math.max(0.35, wx - GUN_X);
      const dy = wy - GUN_Y;
      const rawAngle = Math.atan2(dy, dx);
      const clampedAngle = Math.max(-0.48, Math.min(0.48, rawAngle));
      const sway = Math.sin(nowSec * wSpec.swaySpeed) * wSpec.swayRad;
      const rayAngle = clampedAngle + sway;

      const leftFaceX = -CAN_WIDTH / 2;
      const hitY = GUN_Y + (leftFaceX - GUN_X) * Math.tan(rayAngle);
      const canTop = PEDESTAL_HEIGHT + CAN_HEIGHT;
      const canBottom = PEDESTAL_HEIGHT;
      const tol = 0.014;
      const hitsCan = hitY >= canBottom - tol && hitY <= canTop + tol;
      const relY = Math.max(0, Math.min(1, (canTop - hitY) / CAN_HEIGHT));

      return { rayAngle, hitY, hitsCan, relY, leftFaceX };
    },
    [screenToWorld]
  );

  const resetRound = useCallback((rotateFlavor = true) => {
    const nextWind = randomWind();
    setWind(nextWind);
    if (rotateFlavor) {
      setFlavorIdx((i) => (i + 1) % CAN_FLAVORS.length);
    }
    setPhase('aim');
    setLiveDistance(0);
    lastLiveDistRef.current = 0;
    setResultSummary(null);

    const aimZoom = getAimZoom(canvasSizeRef.current.w);
    simRef.current = {
      phase: 'aim',
      gunAngle: 0,
      gunRecoil: 0,
      bulletX: GUN_X,
      bulletY: GUN_Y,
      bulletVx: 0,
      bulletVy: 0,
      plannedHitY: GUN_Y,
      plannedHitCan: true,
      canX: 0,
      canY: PEDESTAL_HEIGHT + CAN_HEIGHT / 2,
      vx: 0,
      vy: 0,
      angle: 0,
      omega: 0,
      squash: 0,
      trail: [],
      bounceMarks: [],
      bounceRipples: [],
      firstLandX: null,
      maxHeight: PEDESTAL_HEIGHT + CAN_HEIGHT / 2,
      apexX: 0,
      bounces: 0,
      camX: 0,
      camShake: 0,
      zoom: aimZoom,
      anchorRatio: 0.36,
      shotTime: 0,
      hitFlash: 0,
      particles: [],
      lastHitZone: 'center',
      lastHitLabel: '',
      lastHitNote: '',
      lastHitPercent: 50,
    };
  }, []);

  const fireShot = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'aim') return;

    const wSpec = weaponRef.current;
    const { rayAngle, hitY, hitsCan } = computeAimRay(clockRef.current);

    soundFX.gunshot(wSpec.power);

    const muzzleX = GUN_X + Math.cos(rayAngle) * wSpec.barrelLength;
    const muzzleY = GUN_Y + Math.sin(rayAngle) * wSpec.barrelLength;

    sim.gunAngle = rayAngle;
    sim.gunRecoil = 1;
    sim.bulletX = muzzleX;
    sim.bulletY = muzzleY;
    const bulletSpeed = 16.5;
    sim.bulletVx = Math.cos(rayAngle) * bulletSpeed;
    sim.bulletVy = Math.sin(rayAngle) * bulletSpeed;
    sim.plannedHitY = hitY;
    sim.plannedHitCan = hitsCan;
    sim.phase = 'bullet';

    // Muzzle flash & smoke particles on the left
    for (let i = 0; i < 12; i++) {
      const spread = rayAngle + (Math.random() - 0.5) * 0.7;
      const spd = 2.0 + Math.random() * 5.0;
      sim.particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.2,
        size: 2.2 + Math.random() * 2.5,
        color: i < 5 ? '#FDE047' : 'rgba(148, 163, 184, 0.75)',
      });
    }

    setPhase('bullet');
  }, [computeAimRay]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (simRef.current.phase === 'aim') {
          fireShot();
        } else if (simRef.current.phase === 'result') {
          resetRound(true);
        }
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        resetRound(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fireShot, resetRound]);

  // Main 60fps simulation & rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let resizeRafId = 0;

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(340, Math.min(440, Math.floor(rect.height)));
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      canvasSizeRef.current = { w, h };

      if (simRef.current.phase === 'aim') {
        simRef.current.zoom = getAimZoom(w);
      }

      if (!pointerRef.current.active) {
        const originX = w * simRef.current.anchorRatio - simRef.current.camX * simRef.current.zoom;
        const groundY = h * 0.82;
        pointerRef.current.x = originX;
        pointerRef.current.y =
          groundY - (PEDESTAL_HEIGHT + CAN_HEIGHT * 0.5) * simRef.current.zoom;
      }
    };

    updateCanvasSize();
    const ro = new ResizeObserver(() => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(updateCanvasSize);
    });
    ro.observe(container);

    let rafId = 0;
    let lastTs = performance.now();

    const triggerCanImpact = (sim: SimState) => {
      const canTop = PEDESTAL_HEIGHT + CAN_HEIGHT;
      const relY = Math.max(0, Math.min(1, (canTop - sim.plannedHitY) / CAN_HEIGHT));
      const zone = classifyZone(relY);
      const wSpec = weaponRef.current;

      // Continuous lever-arm physics modulated by hit zone so every millimeter matters
      let baseVx = 16;
      let baseVy = 3;
      let omega = 12;
      let pitch = 1.0;
      let note = '';

      if (zone.id === 'top') {
        // High lever arm above CoM: flips backwards/topples over, modest push
        baseVx = 9.0 + relY * 14;
        baseVy = 3.4;
        omega = 24;
        pitch = 1.24;
        note = '击中罐顶边缘，顶部受推力产生剧烈翻滚，动能损耗较大';
      } else if (zone.id === 'upper') {
        baseVx = 14.2 + (relY - 0.18) * 14;
        baseVy = 2.0;
        omega = 18;
        pitch = 1.1;
        note = '击中罐肩偏上部位，前滚翻落地后稳步向右滚出一段距离';
      } else if (zone.id === 'center') {
        // Peak linear energy transfer near center of mass (relY ~ 0.54)
        const distFromSweet = Math.abs(relY - 0.54);
        baseVx = 23.2 - distFromSweet * 18;
        baseVy = 3.4 + (relY - 0.42) * 6;
        omega = 13;
        pitch = 1.0;
        note = '命中中轴甜点区！子弹动能高效转化为向右侧的高速平射与滚动';
      } else if (zone.id === 'lower') {
        // Hits below CoM: sweeps base right -> lofts upward + strong forward rolling torque
        const sweetBonus = 1 - Math.abs(relY - 0.77) * 3.5;
        baseVx = 21.8 + Math.max(0, sweetBonus) * 3.0;
        baseVy = 7.4 + Math.max(0, sweetBonus) * 1.4;
        omega = 26;
        pitch = 0.88;
        note = '完美罐底挑射！高抛弧线配合顺时针前旋，落地弹跳后一路远滚';
      } else {
        // Clips the wooden pedestal rim
        baseVx = 10.6;
        baseVy = 4.5;
        omega = 14;
        pitch = 0.78;
        note = '擦中底部与木台接缝，部分冲击力被木台吸收';
      }

      soundFX.canPing(pitch);

      const pwr = wSpec.power;
      sim.vx = baseVx * pwr;
      sim.vy = baseVy * pwr;
      sim.omega = omega * pwr;
      sim.hitFlash = 1;
      sim.squash = 0.55;
      sim.camShake = 4.5;
      sim.phase = 'flying';
      sim.shotTime = 0;
      sim.maxHeight = sim.canY;
      sim.apexX = sim.canX;
      sim.bounces = 0;
      sim.firstLandX = null;
      sim.bounceMarks = [];
      sim.bounceRipples = [];
      sim.trail = [{ x: sim.canX, y: sim.canY, onGround: false }];
      sim.lastHitZone = zone.id;
      sim.lastHitLabel = zone.label;
      sim.lastHitNote = note;
      sim.lastHitPercent = Math.round((1 - relY) * 100);

      // Impact sparks & soda spray shooting out from left hit point
      for (let i = 0; i < 24; i++) {
        const ang = (Math.random() - 0.5) * 1.9;
        const spd = 2.4 + Math.random() * 7.5;
        sim.particles.push({
          x: -CAN_WIDTH / 2,
          y: sim.plannedHitY,
          vx: Math.cos(ang) * spd + sim.vx * 0.14,
          vy: Math.sin(ang) * spd + 2.2,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.36,
          size: 2.3 + Math.random() * 2.4,
          color: i % 3 === 0 ? '#FDE047' : flavorRef.current.sprayColor,
        });
      }

      setPhase('flying');
    };

    const stepPhysics = (dt: number) => {
      const sim = simRef.current;

      // Decay recoil, flash, squash, and camera shake
      if (sim.gunRecoil > 0) sim.gunRecoil = Math.max(0, sim.gunRecoil - dt * 5.5);
      if (sim.hitFlash > 0) sim.hitFlash = Math.max(0, sim.hitFlash - dt * 5);
      if (sim.squash > 0) sim.squash = Math.max(0, sim.squash - dt * 6.5);
      if (sim.camShake > 0) sim.camShake = Math.max(0, sim.camShake - dt * 22);

      // Update expanding ground bounce ripples
      for (let i = sim.bounceRipples.length - 1; i >= 0; i--) {
        sim.bounceRipples[i].life += dt;
        if (sim.bounceRipples[i].life >= sim.bounceRipples[i].maxLife) {
          sim.bounceRipples.splice(i, 1);
        }
      }

      // Update particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          sim.particles.splice(i, 1);
          continue;
        }
        p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < 0.02) {
          p.y = 0.02;
          p.vy = -p.vy * 0.35;
          p.vx *= 0.7;
        }
      }

      // Phase 1: Bullet flying left -> right toward the can
      if (sim.phase === 'bullet') {
        sim.bulletX += sim.bulletVx * dt;
        sim.bulletY += sim.bulletVy * dt;

        const leftFaceX = -CAN_WIDTH / 2;
        if (sim.plannedHitCan && sim.bulletX >= leftFaceX) {
          triggerCanImpact(sim);
          return;
        }

        // Check miss hitting pedestal or flying past right edge
        if (!sim.plannedHitCan) {
          const hitPedestal =
            sim.bulletX >= -0.17 &&
            sim.bulletX <= 0.17 &&
            sim.bulletY <= PEDESTAL_HEIGHT &&
            sim.bulletY >= 0;
          if (hitPedestal || sim.bulletX > 2.2 || sim.bulletY <= 0) {
            soundFX.missThud();
            for (let i = 0; i < 10; i++) {
              sim.particles.push({
                x: sim.bulletX,
                y: Math.max(0.05, sim.bulletY),
                vx: -1.5 + Math.random() * 3,
                vy: 1 + Math.random() * 3.5,
                life: 0,
                maxLife: 0.38,
                size: 2.8,
                color: '#A87948',
              });
            }
            sim.phase = 'result';
            sim.lastHitZone = 'miss';
            sim.lastHitLabel = hitPedestal ? '击中下方木台' : '子弹飞过罐顶';
            setPhase('result');
            setLiveDistance(0);
            setResultSummary({
              distance: 0,
              airDistance: 0,
              rollDistance: 0,
              zoneId: 'miss',
              zoneLabel: hitPedestal ? '击中木台（未中罐身）' : '偏高脱靶（飞过罐顶）',
              note: '上下微调鼠标，将左侧激光瞄准点对准易拉罐后再开枪',
              maxHeight: 0,
              bounces: 0,
              isNewRecord: false,
            });
          }
        }
        return;
      }

      // Phase 2: Can flying, bouncing & rolling rightward
      if (sim.phase === 'flying') {
        sim.shotTime += dt;
        const g = 13.8;
        const onGround = sim.canY <= CAN_RADIUS + 0.012 && Math.abs(sim.vy) < 0.05;

        if (!onGround) {
          sim.vx += windRef.current * 0.65 * dt;
          sim.vx *= 1 - 0.045 * dt;
          sim.vy -= g * dt;
        } else {
          sim.vy -= g * dt;
        }

        sim.canX += sim.vx * dt;
        sim.canY += sim.vy * dt;
        sim.angle += sim.omega * dt;

        if (sim.canY > sim.maxHeight) {
          sim.maxHeight = sim.canY;
          sim.apexX = sim.canX;
        }

        // Ground collision: lively multi-hop aluminum can bounces, then smooth rolling
        if (sim.canY <= CAN_RADIUS) {
          sim.canY = CAN_RADIUS;

          if (sim.firstLandX === null) {
            sim.firstLandX = Math.max(0, sim.canX);
          }

          if (sim.vy < -0.68) {
            const bounceEnergy = Math.abs(sim.vy);
            // Corner-impact elasticity: tilted aluminum can skips extra livelily on first few hits
            const cornerKick = Math.abs(Math.sin(sim.angle * 2)) * 0.1;
            const restitution = Math.min(0.72, 0.58 + cornerKick);
            const speedSkip = sim.bounces < 3 && sim.vx > 6 ? Math.min(1.5, sim.vx * 0.065) : 0;

            sim.vy = bounceEnergy * restitution + speedSkip;
            // Forward spin gives a subtle forward kick on landing, losing a touch of drag
            sim.vx = Math.max(0, sim.vx * 0.91 + Math.max(0, sim.omega) * 0.03);
            sim.omega = sim.omega * 0.86 + (Math.random() - 0.35) * 3.5;
            sim.bounces += 1;
            sim.squash = Math.min(1, 0.35 + bounceEnergy / 9);
            sim.camShake = Math.min(5.5, bounceEnergy * 0.55);

            // Pin the exact touchdown cusp into the trail so every bounce arc is sharp & visible
            sim.trail.push({ x: sim.canX, y: CAN_RADIUS, onGround: false });
            sim.bounceMarks.push({ x: sim.canX, index: sim.bounces });
            sim.bounceRipples.push({
              x: sim.canX,
              life: 0,
              maxLife: 0.48,
              strength: Math.min(1, 0.4 + bounceEnergy / 9),
            });
            soundFX.canBounce(Math.min(1, bounceEnergy / 8));

            const dustCount = Math.min(14, 6 + Math.round(bounceEnergy));
            for (let i = 0; i < dustCount; i++) {
              sim.particles.push({
                x: sim.canX + (Math.random() - 0.5) * 0.12,
                y: 0.02,
                vx: -sim.vx * 0.12 + (Math.random() - 0.5) * 3.8,
                vy: 1.4 + Math.random() * (2.2 + bounceEnergy * 0.3),
                life: 0,
                maxLife: 0.34 + Math.random() * 0.22,
                size: 2.2 + Math.random() * 1.8,
                color: i % 3 === 0 ? '#E5D5BE' : '#B59E82',
              });
            }
          } else {
            sim.vy = 0;
            // Terrain rolling friction along track
            let friction = 4.6;
            if (sim.canX < 18) friction = 4.0; // smooth wood runway
            else if (sim.canX < 48) friction = 5.0; // grass turf
            else if (sim.canX < 75) friction = 5.6; // gravel
            else friction = 3.9; // smooth asphalt pro stretch

            // Wind gently affects rolling too
            sim.vx += windRef.current * 0.14 * dt;

            // Forward spin assists rolling briefly until matching pure rolling speed
            const spinAssist = Math.max(0, sim.omega * CAN_RADIUS - sim.vx) * 0.55;
            sim.vx += spinAssist * dt;

            const decel = friction * dt;
            if (sim.vx > decel) sim.vx -= decel;
            else if (sim.vx < -decel) sim.vx += decel;
            else sim.vx = 0;

            sim.omega = sim.vx / CAN_RADIUS;
          }
        }

        // Record trajectory point densely so bounce arcs look smooth and crisp
        const lastPt = sim.trail[sim.trail.length - 1];
        const isRollingNow = sim.canY <= CAN_RADIUS + 0.015 && Math.abs(sim.vy) < 0.12;
        if (
          !lastPt ||
          Math.hypot(sim.canX - lastPt.x, sim.canY - lastPt.y) > 0.12
        ) {
          sim.trail.push({ x: sim.canX, y: sim.canY, onGround: isRollingNow });
        }

        // Keep closer zoom while bouncing/rolling so every hop is clearly visible
        const targetZoom = sim.canX < 5 ? 112 : 80;
        sim.zoom += (targetZoom - sim.zoom) * Math.min(1, dt * 3.4);
        sim.anchorRatio += (0.34 - sim.anchorRatio) * Math.min(1, dt * 4);
        const targetCamX = Math.max(0, sim.canX + 1.4);
        sim.camX += (targetCamX - sim.camX) * Math.min(1, dt * 9);

        const distRounded = Math.max(0, Math.round(sim.canX * 10) / 10);
        if (distRounded !== lastLiveDistRef.current) {
          lastLiveDistRef.current = distRounded;
          setLiveDistance(distRounded);
        }

        // Check stopped condition
        if (
          sim.shotTime > 0.35 &&
          Math.abs(sim.vx) < 0.08 &&
          sim.canY <= CAN_RADIUS + 0.005 &&
          Math.abs(sim.vy) < 0.1
        ) {
          sim.vx = 0;
          sim.vy = 0;
          sim.omega = 0;
          sim.trail.push({ x: sim.canX, y: sim.canY, onGround: true });
          sim.phase = 'result';

          const finalDist = Math.max(0, Math.round(sim.canX * 10) / 10);
          const airDist = Math.max(
            0,
            Math.min(finalDist, Math.round((sim.firstLandX ?? finalDist) * 10) / 10)
          );
          const rollDist = Math.max(0, Math.round((finalDist - airDist) * 10) / 10);

          const isNewRecord = finalDist > bestRef.current && finalDist > 0;
          if (isNewRecord) {
            soundFX.newRecord();
            setBestDistance(finalDist);
            try {
              localStorage.setItem(BEST_STORAGE_KEY, String(finalDist));
            } catch {
              // ignore
            }
          }

          const entry: ShotRecord = {
            id: Date.now(),
            distance: finalDist,
            airDistance: airDist,
            rollDistance: rollDist,
            zoneId: sim.lastHitZone,
            zoneLabel: sim.lastHitLabel,
            weaponName: weaponRef.current.name,
            wind: windRef.current,
            isRecord: isNewRecord,
          };

          setShotHistory((prev) => {
            const next = [entry, ...prev].slice(0, 6);
            try {
              localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });

          setLiveDistance(finalDist);
          setPhase('result');
          setResultSummary({
            distance: finalDist,
            airDistance: airDist,
            rollDistance: rollDist,
            zoneId: sim.lastHitZone,
            zoneLabel: sim.lastHitLabel,
            note: sim.lastHitNote,
            maxHeight: Math.round((sim.maxHeight - CAN_RADIUS) * 10) / 10,
            bounces: sim.bounces,
            isNewRecord,
          });
        }
        return;
      }

      // Phase 3: Smoothly zoom camera out in result phase to reveal the entire trajectory from 0m to stopping point!
      if (sim.phase === 'result' && sim.canX > 0.5) {
        const { w } = canvasSizeRef.current;
        const span = Math.max(6, sim.canX + 3.2);
        const overviewZoom = Math.max(6.5, Math.min(95, (w * 0.78) / span));
        const overviewCamX = sim.canX * 0.48;
        sim.zoom += (overviewZoom - sim.zoom) * Math.min(1, dt * 4.2);
        sim.camX += (overviewCamX - sim.camX) * Math.min(1, dt * 4.2);
        sim.anchorRatio += (0.5 - sim.anchorRatio) * Math.min(1, dt * 4.2);
      }
    };

    const drawGun = (
      ctx: CanvasRenderingContext2D,
      sx: number,
      sy: number,
      angle: number,
      zoom: number,
      recoil: number
    ) => {
      const wSpec = weaponRef.current;
      const scale = Math.min(1.15, Math.max(0.45, zoom / 160));
      ctx.save();
      ctx.translate(sx, sy);

      // Wooden shooting bench tripod under gun
      ctx.strokeStyle = '#6B4F35';
      ctx.lineWidth = Math.max(2, 4 * scale);
      ctx.beginPath();
      ctx.moveTo(0, 12 * scale);
      ctx.lineTo(-16 * scale, 56 * scale);
      ctx.moveTo(0, 12 * scale);
      ctx.lineTo(14 * scale, 56 * scale);
      ctx.stroke();

      // Rotate barrel to aim angle (Canvas Y is inverted!)
      ctx.rotate(-angle);
      const kick = recoil * 10 * scale;
      ctx.translate(-kick, 0);

      // Wooden stock / grip
      ctx.fillStyle = '#8B5A2B';
      ctx.strokeStyle = '#4A2F15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-42 * scale, -3 * scale, 34 * scale, 14 * scale, 4 * scale);
      ctx.fill();
      ctx.stroke();

      // Grip handle
      ctx.beginPath();
      ctx.roundRect(-20 * scale, 6 * scale, 12 * scale, 18 * scale, 3 * scale);
      ctx.fill();
      ctx.stroke();

      // Metal receiver & barrel
      const barrelPx = wSpec.barrelLength * zoom;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-14 * scale, -9 * scale, 26 * scale, 15 * scale, 3 * scale);
      ctx.fill();
      ctx.stroke();

      // Barrel tube
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(10 * scale, -7 * scale, Math.max(26 * scale, barrelPx - 10 * scale), 7.5 * scale, 2 * scale);
      ctx.fill();
      ctx.stroke();

      // Scope for sniper
      if (wSpec.id === 'sniper') {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.roundRect(-6 * scale, -18 * scale, 30 * scale, 7 * scale, 2 * scale);
        ctx.fill();
      }

      ctx.restore();
    };

    const drawScene = (nowSec: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { w, h } = canvasSizeRef.current;
      const dpr = canvas.width / w;
      ctx.save();
      ctx.scale(dpr, dpr);

      const sim = simRef.current;
      if (sim.camShake > 0.1) {
        const sxOff = (Math.random() - 0.5) * sim.camShake;
        const syOff = (Math.random() - 0.5) * sim.camShake;
        ctx.translate(sxOff, syOff);
      }

      const groundY = h * 0.82;
      const zoom = sim.zoom;
      const originX = w * sim.anchorRatio - sim.camX * zoom;

      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
      skyGrad.addColorStop(0, '#E9F2F7');
      skyGrad.addColorStop(1, '#FAF5EC');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, groundY);

      // Gentle hills background
      ctx.fillStyle = '#E5E1D4';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let sx = 0; sx <= w + 40; sx += 40) {
        const wx = (sx - originX) / zoom;
        const hillH = Math.sin(wx * 0.08 + 1.2) * 16 + Math.cos(wx * 0.03) * 12 + 34;
        ctx.lineTo(sx, groundY - hillH);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Terrain track bands below groundY
      const drawTrackBand = (startM: number, endM: number, topColor: string, baseColor: string) => {
        const x1 = Math.max(0, originX + startM * zoom);
        const x2 = Math.min(w, originX + endM * zoom);
        if (x2 <= x1) return;
        ctx.fillStyle = topColor;
        ctx.fillRect(x1, groundY, x2 - x1, 10);
        ctx.fillStyle = baseColor;
        ctx.fillRect(x1, groundY + 10, x2 - x1, h - groundY - 10);
      };

      drawTrackBand(-20, 18, '#D6B88D', '#C5A272'); // Wood plank runway
      drawTrackBand(18, 48, '#78B67A', '#5E9A61'); // Grass turf
      drawTrackBand(48, 75, '#C8B9A3', '#B2A189'); // Gravel
      drawTrackBand(75, 240, '#64748B', '#475569'); // Asphalt finish stretch

      // Ground top hairline
      ctx.strokeStyle = 'rgba(44, 36, 29, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(w, groundY);
      ctx.stroke();

      // Distance ruler ticks
      const stepMeters = zoom > 110 ? 1 : zoom > 35 ? 5 : 10;
      const minM = Math.max(0, Math.floor((0 - originX) / zoom));
      const maxM = Math.ceil((w - originX) / zoom) + stepMeters;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (let m = Math.floor(minM / stepMeters) * stepMeters; m <= maxM; m += stepMeters) {
        if (m < 0) continue;
        const sx = originX + m * zoom;
        const isMajor = m % (stepMeters * 2) === 0 || m === 0;
        ctx.strokeStyle = isMajor ? 'rgba(44,36,29,0.45)' : 'rgba(44,36,29,0.22)';
        ctx.lineWidth = isMajor ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(sx, groundY);
        ctx.lineTo(sx, groundY + (isMajor ? 14 : 8));
        ctx.stroke();

        if (isMajor || stepMeters === 1) {
          ctx.fillStyle = '#3F352B';
          ctx.fillText(`${m}m`, sx, groundY + 28);
        }
      }

      // Personal best flag marker
      if (bestRef.current > 0) {
        const bx = originX + bestRef.current * zoom;
        if (bx > -20 && bx < w + 20) {
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx, groundY);
          ctx.lineTo(bx, groundY - 46);
          ctx.stroke();

          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.moveTo(bx, groundY - 46);
          ctx.lineTo(bx + 32, groundY - 38);
          ctx.lineTo(bx, groundY - 30);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#92400E';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`BEST ${bestRef.current}m`, bx + 5, groundY - 50);
        }
      }

      // Trajectory trail (airborne dashed amber arc + ground solid emerald rolling track)
      if (sim.trail.length > 1) {
        for (let i = 1; i < sim.trail.length; i++) {
          const prev = sim.trail[i - 1];
          const curr = sim.trail[i];
          const p1 = worldToScreen(prev.x, prev.y);
          const p2 = worldToScreen(curr.x, curr.y);
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          if (curr.onGround && prev.onGround) {
            ctx.setLineDash([]);
            ctx.strokeStyle = '#059669';
            ctx.lineWidth = 3.5;
          } else {
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = '#D97706';
            ctx.lineWidth = 2.4;
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Bounce touchdown markers along trajectory
        let lastLabelSx = -999;
        for (const bm of sim.bounceMarks) {
          const bp = worldToScreen(bm.x, 0);
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bp.sx, bp.sy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (sim.phase === 'result' && bp.sx - lastLabelSx > 44) {
            lastLabelSx = bp.sx;
            ctx.fillStyle = '#92400E';
            ctx.font = '600 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(
              bm.index === 1 ? `1跳 ${bm.x.toFixed(1)}m` : `${bm.index}跳`,
              bp.sx,
              bp.sy - 11
            );
          }
        }

        // Apex height callout in overview result
        if (sim.phase === 'result' && sim.maxHeight > PEDESTAL_HEIGHT + 0.5) {
          const ap = worldToScreen(sim.apexX, sim.maxHeight);
          ctx.fillStyle = '#B45309';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`最高 ${(sim.maxHeight - CAN_RADIUS).toFixed(1)}m`, ap.sx, ap.sy - 10);
        }
      }

      // Expanding ground shockwave ripples on each bounce
      for (const rp of sim.bounceRipples) {
        const progress = rp.life / rp.maxLife;
        const alpha = (1 - progress) * 0.75;
        const pos = worldToScreen(rp.x, 0);
        const rx = (8 + progress * 34 * rp.strength) * Math.min(1.2, zoom / 75);
        const ry = Math.max(2.5, rx * 0.28);
        ctx.save();
        ctx.strokeStyle = `rgba(217, 119, 6, ${alpha})`;
        ctx.lineWidth = 2.2 * (1 - progress * 0.5);
        ctx.beginPath();
        ctx.ellipse(pos.sx, pos.sy + 1, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Wooden Pedestal at x = 0
      const pedX = originX;
      const pedW = Math.max(8, 0.34 * zoom);
      const pedH = PEDESTAL_HEIGHT * zoom;
      if (pedX + pedW > -40 && pedX - pedW < w + 40) {
        ctx.fillStyle = '#8C6239';
        ctx.strokeStyle = '#5C3D20';
        ctx.lineWidth = 1.8;
        ctx.fillRect(pedX - pedW / 2, groundY - pedH, pedW, pedH);
        ctx.strokeRect(pedX - pedW / 2, groundY - pedH, pedW, pedH);

        ctx.fillStyle = '#A87948';
        ctx.fillRect(pedX - pedW * 0.58, groundY - pedH - 3.5, pedW * 1.16, 7);
        ctx.strokeRect(pedX - pedW * 0.58, groundY - pedH - 3.5, pedW * 1.16, 7);
      }

      // Compute aim ray during aim phase
      let aimData: ReturnType<typeof computeAimRay> | null = null;
      if (sim.phase === 'aim') {
        aimData = computeAimRay(nowSec);
        sim.gunAngle = aimData.rayAngle;
      }

      // Draw Gun on the left side
      const gunScreen = worldToScreen(GUN_X, GUN_Y);
      if (gunScreen.sx > -120 && gunScreen.sx < w + 40) {
        drawGun(ctx, gunScreen.sx, gunScreen.sy, sim.gunAngle, zoom, sim.gunRecoil);
      }

      // Draw Can
      const canScreen = worldToScreen(sim.canX, sim.canY);
      const cw = Math.max(8, CAN_WIDTH * zoom);
      const ch = Math.max(16, CAN_HEIGHT * zoom);

      // Ground shadow under can
      const shadowScale = Math.max(0.25, 1 - sim.canY * 0.22);
      ctx.fillStyle = `rgba(44, 36, 29, ${0.22 * shadowScale})`;
      ctx.beginPath();
      ctx.ellipse(
        canScreen.sx,
        sim.phase === 'aim' || sim.phase === 'bullet' ? groundY - pedH + 2 : groundY + 2,
        cw * 0.65 * shadowScale,
        3.5 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.save();
      ctx.translate(canScreen.sx, canScreen.sy);
      // Elastic squash-and-stretch on ground impact and bounce takeoff
      if (sim.squash > 0.01) {
        ctx.scale(1 + sim.squash * 0.26, 1 - sim.squash * 0.24);
      }
      ctx.rotate(sim.angle);

      const flv = flavorRef.current;
      ctx.fillStyle = sim.hitFlash > 0.2 ? '#FEF08A' : flv.bodyColor;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.2, zoom * 0.009);

      const r = Math.max(2.5, cw * 0.14);
      ctx.beginPath();
      ctx.roundRect(-cw / 2, -ch / 2, cw, ch, r);
      ctx.fill();
      ctx.stroke();

      // Label stripe
      ctx.fillStyle = flv.stripeColor;
      ctx.fillRect(-cw / 2 + 1.5, -ch * 0.16, cw - 3, ch * 0.32);

      // Metallic top & bottom rims
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-cw * 0.44, -ch / 2, cw * 0.88, Math.max(2.5, ch * 0.07));
      ctx.fillRect(-cw * 0.44, ch / 2 - Math.max(2.5, ch * 0.07), cw * 0.88, Math.max(2.5, ch * 0.07));

      // Specular metallic sheen
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(-cw * 0.3, -ch * 0.44, cw * 0.16, ch * 0.88);

      // Hit zone guide bands on left face during aim
      if (sim.phase === 'aim') {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        for (const zm of [0.18, 0.42, 0.66, 0.88]) {
          const zy = -ch / 2 + ch * zm;
          ctx.beginPath();
          ctx.moveTo(-cw / 2, zy);
          ctx.lineTo(cw / 2, zy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      ctx.restore();

      // Aiming laser line & hit point indicator on the LEFT side of the can
      if (sim.phase === 'aim' && aimData) {
        const wSpec = weaponRef.current;
        const muzzleX = GUN_X + Math.cos(aimData.rayAngle) * wSpec.barrelLength;
        const muzzleY = GUN_Y + Math.sin(aimData.rayAngle) * wSpec.barrelLength;
        const pStart = worldToScreen(muzzleX, muzzleY);

        let lineColor = '#94A3B8';
        let endWorldX = aimData.leftFaceX;
        let endWorldY = aimData.hitY;
        let nextLabel = '';

        if (aimData.hitsCan) {
          const z = classifyZone(aimData.relY);
          lineColor = z.color;
          nextLabel = `锁定左侧「${z.label}」`;
        } else {
          endWorldX = aimData.leftFaceX + 0.9;
          endWorldY = GUN_Y + (endWorldX - GUN_X) * Math.tan(aimData.rayAngle);
          nextLabel =
            aimData.hitY > PEDESTAL_HEIGHT + CAN_HEIGHT
              ? '瞄准偏高（子弹将飞过罐顶）'
              : '瞄准偏低（子弹将击中木台）';
        }

        if (lastHoverLabelRef.current !== nextLabel) {
          lastHoverLabelRef.current = nextLabel;
          setHoverZoneLabel(nextLabel);
        }

        const pEnd = worldToScreen(endWorldX, endWorldY);

        // Laser sight ray from left gun muzzle to hit point
        ctx.save();
        ctx.strokeStyle = lineColor;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(pStart.sx, pStart.sy);
        ctx.lineTo(pEnd.sx, pEnd.sy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Glowing target impact dot on the left face of the can
        const impactScreen = worldToScreen(aimData.leftFaceX, aimData.hitY);
        if (aimData.hitsCan) {
          ctx.fillStyle = lineColor;
          ctx.beginPath();
          ctx.arc(impactScreen.sx, impactScreen.sy, 5.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(impactScreen.sx, impactScreen.sy, 9.5, 0, Math.PI * 2);
          ctx.stroke();

          // Live floating callout to the right of the can showing exact hit zone
          const z = classifyZone(aimData.relY);
          const tagX = canScreen.sx + cw * 0.5 + 14;
          const tagY = impactScreen.sy;
          ctx.font = '600 12px "Noto Sans SC", sans-serif';
          const textW = ctx.measureText(z.label).width;
          ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(tagX, tagY - 12, textW + 16, 24, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = lineColor;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(z.label, tagX + 8, tagY);
        }
        ctx.restore();
      }

      // Visible bullet flying from left gun to can
      if (sim.phase === 'bullet') {
        const bp = worldToScreen(sim.bulletX, sim.bulletY);
        const tail = worldToScreen(
          sim.bulletX - sim.bulletVx * 0.025,
          sim.bulletY - sim.bulletVy * 0.025
        );
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tail.sx, tail.sy);
        ctx.lineTo(bp.sx, bp.sy);
        ctx.stroke();

        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(bp.sx, bp.sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles
      for (const p of sim.particles) {
        const ps = worldToScreen(p.x, p.y);
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(ps.sx, ps.sy, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    };

    const tick = (ts: number) => {
      const dt = Math.min(0.033, (ts - lastTs) / 1000);
      lastTs = ts;
      clockRef.current = ts / 1000;
      stepPhysics(dt);
      drawScene(clockRef.current);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
    };
  }, [computeAimRay, worldToScreen]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
    if (simRef.current.phase === 'aim') {
      fireShot();
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E5DBC9]">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E5F50]">
            <span>左侧开火 · 向右滚距测算</span>
            <span aria-hidden="true">·</span>
            <span>口味：{flavor.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              历史最远 {bestDistance > 0 ? `${bestDistance.toFixed(1)} 米` : '尚无纪录'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2C241D] mt-1 tracking-tight">
            枪击易拉罐
          </h1>
        </div>

        {/* Weapon Selector */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAE0CE] border border-[#DDD1BC] self-start md:self-auto">
          {WEAPONS.map((w) => {
            const active = w.id === weaponId;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setWeaponId(w.id)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  active
                    ? 'bg-white text-[#2C241D] shadow-sm'
                    : 'text-[#645648] hover:text-[#2C241D]'
                }`}
              >
                {w.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Two-Column Shooting Stage & Telemetry Dock */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        {/* Left Stage */}
        <section className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-4 sm:p-5 shadow-sm flex flex-col gap-3">
          {/* Live Range Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-[#57493B]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Wind className="w-4 h-4 text-[#6E5F50]" />
                {wind > 0.1
                  ? `顺风 +${wind.toFixed(1)} m/s`
                  : wind < -0.1
                    ? `逆风 ${wind.toFixed(1)} m/s`
                    : '无风 0.0 m/s'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#6E5F50]">{weapon.subtitle}</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono-num text-sm font-bold text-amber-700">
                {liveDistance.toFixed(1)} m
              </span>
              <button
                type="button"
                onClick={() => resetRound(true)}
                title="换一罐重新瞄准 (R)"
                aria-label="重新开始"
                className="w-10 h-10 rounded-xl border border-[#DFD4C1] bg-white flex items-center justify-center text-[#4A3D31] hover:bg-[#F3ECE0] hover:text-[#2C241D] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Physics Canvas */}
          <div
            ref={containerRef}
            className="relative w-full h-[360px] sm:h-[420px] rounded-xl overflow-hidden border border-[#D4C7B0] bg-[#EFE8DC]"
          >
            <canvas
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onClick={handleCanvasClick}
              className={`block w-full h-full touch-none ${
                phase === 'aim' ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />

            {/* Floating Result Summary Overlay inside top/bottom when settled */}
            {phase === 'result' && resultSummary && (
              <div className="absolute inset-x-4 top-4 rounded-xl bg-[#FFFDF9]/94 backdrop-blur-sm border border-[#DFD4C1] p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#6E5F50]">
                    <span className="font-semibold text-[#2C241D]">{resultSummary.zoneLabel}</span>
                    {resultSummary.isNewRecord && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <Trophy className="w-3.5 h-3.5" />
                          刷新最远纪录
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-1">
                    <span className="font-mono-num text-2xl font-bold text-[#2C241D]">
                      {resultSummary.distance.toFixed(1)} 米
                    </span>
                    {resultSummary.distance > 0 && (
                      <span className="text-xs text-[#57493B] font-mono-num">
                        空中飞行 {resultSummary.airDistance.toFixed(1)}m + 地面滚动{' '}
                        {resultSummary.rollDistance.toFixed(1)}m · 弹跳 {resultSummary.bounces} 次
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6E5F50] mt-1">{resultSummary.note}</p>
                </div>

                <button
                  type="button"
                  onClick={() => resetRound(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  再来一枪
                </button>
              </div>
            )}
          </div>

          {/* Aim Status, Legend & Fire Trigger */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#6E5F50]">
              <span>
                {phase === 'aim'
                  ? `${hoverZoneLabel} · 点击画布或按空格键开火`
                  : phase === 'bullet'
                    ? '子弹发射中...'
                    : phase === 'flying'
                      ? '追踪易拉罐飞行与向右滚动轨迹...'
                      : '已全景展示飞行虚线与地面滚动轨迹'}
              </span>
            </div>

            {phase === 'aim' && (
              <button
                type="button"
                onClick={fireShot}
                className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <Crosshair className="w-3.5 h-3.5" />
                开火射击
              </button>
            )}
          </div>
        </section>

        {/* Right Column: Telemetry, Trajectory Legend, Hit Zone Guide & Recent Shots */}
        <aside className="flex flex-col gap-4">
          {/* Distance Telemetry */}
          <div className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div>
                <div className="text-xs text-[#6E5F50]">本次滚动距离</div>
                <div className="font-mono-num text-2xl font-bold text-[#2C241D] mt-1">
                  {liveDistance.toFixed(1)}m
                </div>
              </div>
              <div className="border-l border-[#E8DEC9]">
                <div className="text-xs text-[#6E5F50]">历史最远纪录</div>
                <div className="font-mono-num text-2xl font-bold text-amber-700 mt-1">
                  {bestDistance.toFixed(1)}m
                </div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[#ECE2D0] flex items-center justify-between text-xs text-[#6E5F50]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
                空中抛物轨迹
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-emerald-600 inline-block rounded-full" />
                地面滚动轨迹
              </span>
            </div>
          </div>

          {/* Hit Zone Mechanics Guide */}
          <div className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm">
            <h2 className="font-display font-bold text-base text-[#2C241D]">
              左侧击中部位与轨迹影响
            </h2>
            <div className="mt-3 flex flex-col gap-2.5 text-xs">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#ECE2D0]">
                <span className="font-medium text-rose-700 shrink-0">罐顶边缘</span>
                <span className="text-[#6E5F50] text-right">上方受推剧烈翻转，很快卸力</span>
              </div>
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#ECE2D0]">
                <span className="font-medium text-amber-700 shrink-0">罐肩偏上</span>
                <span className="text-[#6E5F50] text-right">低平前滚翻落地，中短距离</span>
              </div>
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#ECE2D0]">
                <span className="font-medium text-emerald-700 shrink-0">中轴甜点区</span>
                <span className="text-[#6E5F50] text-right">直击质心，高速平射并长距滚动</span>
              </div>
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#ECE2D0]">
                <span className="font-medium text-sky-700 shrink-0">罐底重心区</span>
                <span className="text-[#6E5F50] text-right">底部挑射高抛 + 强前旋，最远</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium text-purple-700 shrink-0">底座边缘</span>
                <span className="text-[#6E5F50] text-right">擦碰木台卸力，弹跳距离有限</span>
              </div>
            </div>
          </div>

          {/* Recent Shot Log */}
          <div className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm">
            <h2 className="font-display font-bold text-base text-[#2C241D]">
              最近射击记录
            </h2>
            {shotHistory.length === 0 ? (
              <p className="text-xs text-[#8C7B68] mt-3">
                上下移动鼠标瞄准易拉罐左侧，开枪看看能向右滚多远。
              </p>
            ) : (
              <div className="mt-3 flex flex-col divide-y divide-[#ECE2D0]">
                {shotHistory.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#2C241D] truncate">
                        {item.zoneLabel}
                      </div>
                      <div className="text-[#7B6B5A] mt-0.5 truncate font-mono-num">
                        {item.weaponName} · 飞 {item.airDistance?.toFixed(1) ?? '0.0'}m / 滚{' '}
                        {item.rollDistance?.toFixed(1) ?? item.distance.toFixed(1)}m
                      </div>
                    </div>
                    <div className="font-mono-num font-bold text-sm text-[#2C241D] shrink-0">
                      {item.distance.toFixed(1)}m
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
