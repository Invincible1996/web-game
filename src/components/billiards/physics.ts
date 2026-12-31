import {
  CORNER_CUT,
  FELT_B,
  FELT_R,
  FELT_X,
  FELT_Y,
  JAW_BUMPERS,
  MID_X,
  POCKETS,
  SIDE_CUT,
} from './constants';
import { Ball, CuePrediction, PhysicsBall, Pocket } from './types';

export const FIXED_DT = 1 / 60;
const K_STIFF = 9.0e5;
const C_DAMP = 21;
const MU_BALL = 0.055;
const MU_SLIDE = 430;
const E_JAW = 0.76;
const E_WALL = 0.82;

export interface PhysicsStepCallbacks<T extends PhysicsBall = PhysicsBall> {
  onBallContact?: (
    a: T,
    b: T,
    pairKey: number,
    vn: number,
    clackIndex: number,
    substepIndex: number
  ) => number;
  onPairSeparate?: (pairKey: number) => void;
  onCushionHit?: (ball: T, isJaw: boolean) => void;
  onPocketed?: (ball: T, pocket: Pocket) => void;
}

export interface PhysicsScratch {
  fxBuf: Float64Array;
  fyBuf: Float64Array;
  tzBuf: Float64Array;
}

export function createPhysicsScratch(ballCount: number): PhysicsScratch {
  return {
    fxBuf: new Float64Array(ballCount),
    fyBuf: new Float64Array(ballCount),
    tzBuf: new Float64Array(ballCount),
  };
}

export function applyCueStrikeImpulse(
  cue: PhysicsBall,
  angle: number,
  power01: number,
  tip: { x: number; y: number },
  ballR: number
) {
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
  // Canvas top-down view: +wz rotates clockwise, so right english (tip.x > 0) produces CCW spin (wz < 0)
  cue.wz = -tip.x * 26 * clampedPower;

  return clampedPower;
}

export function anyBallMoving(balls: PhysicsBall[]): boolean {
  return balls.some(
    (b) =>
      !b.pocketed &&
      (Math.abs(b.vx) > 2.2 ||
        Math.abs(b.vy) > 2.2 ||
        Math.hypot(b.wx, b.wy) > 0.35)
  );
}

/**
 * Single-source-of-truth physics integrator used by both the live 60fps loop
 * and the headless cue-ball stopping position predictor.
 */
export function stepBilliardsPhysics<T extends PhysicsBall>(
  balls: T[],
  dt: number,
  ballR: number,
  scratch: PhysicsScratch,
  callbacks?: PhysicsStepCallbacks<T>
): boolean {
  const n = balls.length;
  const minDist = ballR * 2;
  const minDistSq = minDist * minDist;

  let maxSpeed = 0;
  for (let i = 0; i < n; i++) {
    const b = balls[i];
    if (!b.pocketed) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > maxSpeed) maxSpeed = sp;
    }
  }

  let anyClose = false;
  for (let i = 0; i < n && !anyClose; i++) {
    const a = balls[i];
    if (a.pocketed) continue;
    const sa = Math.hypot(a.vx, a.vy);
    for (let j = i + 1; j < n; j++) {
      const b = balls[j];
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

  const { fxBuf, fyBuf, tzBuf } = scratch;

  const applyCushion = (b: T, nx: number, ny: number, restitution: number, isJaw: boolean) => {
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

    callbacks?.onCushionHit?.(b, isJaw);
  };

  let cuePocketedNow = false;

  for (let step = 0; step < subSteps; step++) {
    // 1. Hertzian elastic contact wave across all colliding spheres
    fxBuf.fill(0);
    fyBuf.fill(0);
    tzBuf.fill(0);
    let clackIndex = 0;

    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        const key = i * n + j;

        if (distSq >= minDistSq || distSq < 1e-9) {
          callbacks?.onPairSeparate?.(key);
          continue;
        }

        const dist = Math.sqrt(distSq);
        const ov = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;

        if (callbacks?.onBallContact) {
          clackIndex = callbacks.onBallContact(a, b, key, vn, clackIndex, step);
        }

        const fMag = Math.max(0, K_STIFF * ov - C_DAMP * vn);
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
          const maxFt = MU_BALL * fMag;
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

    // 2. Integrate contact forces, positions, cloth sliding-to-rolling friction
    for (let i = 0; i < n; i++) {
      const b = balls[i];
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
        const maxDeltaSlip = MU_SLIDE * 3.5 * subDt;
        const ux = slipX / slipSpeed;
        const uy = slipY / slipSpeed;

        if (slipSpeed <= maxDeltaSlip) {
          const frac = 2 / 7;
          b.vx -= slipX * frac;
          b.vy -= slipY * frac;
          b.wy = b.vx / ballR;
          b.wx = -b.vy / ballR;
        } else {
          const dv = MU_SLIDE * subDt;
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

    // 3. Rounded Pocket Jaw Collisions
    for (let i = 0; i < n; i++) {
      const b = balls[i];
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

        applyCushion(b, nx, ny, E_JAW, true);
      }
    }

    // 4. Straight Cushion Rail Collisions
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      const inVertWallRange = b.y >= FELT_Y + CORNER_CUT && b.y <= FELT_B - CORNER_CUT;
      const inHorizWallRange =
        (b.x >= FELT_X + CORNER_CUT && b.x <= MID_X - SIDE_CUT) ||
        (b.x >= MID_X + SIDE_CUT && b.x <= FELT_R - CORNER_CUT);

      if (inVertWallRange) {
        if (b.x - ballR < FELT_X) {
          b.x = FELT_X + ballR;
          applyCushion(b, 1, 0, E_WALL, false);
        } else if (b.x + ballR > FELT_R) {
          b.x = FELT_R - ballR;
          applyCushion(b, -1, 0, E_WALL, false);
        }
      }

      if (inHorizWallRange) {
        if (b.y - ballR < FELT_Y) {
          b.y = FELT_Y + ballR;
          applyCushion(b, 0, 1, E_WALL, false);
        } else if (b.y + ballR > FELT_B) {
          b.y = FELT_B - ballR;
          applyCushion(b, 0, -1, E_WALL, false);
        }
      }
    }

    // 5. Pocket capture (after jaw and cushion contacts)
    for (let i = 0; i < n; i++) {
      const b = balls[i];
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
        callbacks?.onPocketed?.(b, capturedPocket);
        if (b.num === 0) cuePocketedNow = true;
      }
    }
  }

  return cuePocketedNow;
}

export function predictCueFinalPosition(
  balls: Ball[],
  angle: number,
  power01: number,
  tip: { x: number; y: number },
  ballR: number
): CuePrediction {
  const simBalls: PhysicsBall[] = balls.map((b) => ({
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
    return { path: [], ballPaths: {}, finalX: 0, finalY: 0, scratched: false, scratchPocket: null };
  }

  applyCueStrikeImpulse(cue, angle, power01, tip, ballR);

  const scratch = createPhysicsScratch(simBalls.length);
  const maxFrames = 1800; // 30s horizon so even 100% power shots simulate to full stop

  const path: Array<{ x: number; y: number }> = [{ x: cue.x, y: cue.y }];
  const ballPaths: Record<number, Array<{ x: number; y: number }>> = {};
  const lastBallPos = new Map<number, { x: number; y: number }>();
  for (const b of simBalls) {
    if (!b.pocketed) {
      ballPaths[b.num] = [{ x: b.x, y: b.y }];
      lastBallPos.set(b.num, { x: b.x, y: b.y });
    }
  }

  let lastPathX = cue.x;
  let lastPathY = cue.y;
  let scratched = false;
  let scratchPocket: Pocket | null = null;
  let cueVertexPending = false;

  for (let frame = 0; frame < maxFrames; frame++) {
    stepBilliardsPhysics(simBalls, FIXED_DT, ballR, scratch, {
      onBallContact(a, b) {
        if (a.num === 0 || b.num === 0) cueVertexPending = true;
        return 0;
      },
      onCushionHit(ball) {
        if (ball.num === 0) cueVertexPending = true;
      },
      onPocketed(ball, pocket) {
        ballPaths[ball.num]?.push({ x: pocket.x, y: pocket.y });
        if (ball.num === 0) {
          scratched = true;
          scratchPocket = pocket;
        }
      },
    });

    if (scratched && scratchPocket) {
      path.push({ x: (scratchPocket as Pocket).x, y: (scratchPocket as Pocket).y });
      return {
        path,
        ballPaths,
        finalX: (scratchPocket as Pocket).x,
        finalY: (scratchPocket as Pocket).y,
        scratched: true,
        scratchPocket,
      };
    }

    for (const b of simBalls) {
      if (b.pocketed) continue;
      const last = lastBallPos.get(b.num);
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 8) {
        ballPaths[b.num].push({ x: b.x, y: b.y });
        lastBallPos.set(b.num, { x: b.x, y: b.y });
      }
    }

    if (cueVertexPending || Math.hypot(cue.x - lastPathX, cue.y - lastPathY) >= 6) {
      path.push({ x: cue.x, y: cue.y });
      lastPathX = cue.x;
      lastPathY = cue.y;
      cueVertexPending = false;
    }

    if (!anyBallMoving(simBalls)) break;
  }

  path.push({ x: cue.x, y: cue.y });
  for (const b of simBalls) {
    if (!b.pocketed) {
      const last = lastBallPos.get(b.num);
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) > 0.1) {
        ballPaths[b.num].push({ x: b.x, y: b.y });
      }
    }
  }

  return { path, ballPaths, finalX: cue.x, finalY: cue.y, scratched, scratchPocket };
}
