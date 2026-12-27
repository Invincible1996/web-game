import {
  EngineViewMode,
  GasParticle,
  getCylinderThermodynamics,
  getExhaustValveLift,
  getIntakeValveLift,
  getStrokeFromDeg,
  normalizeCycleDeg,
  STROKE_INFO_MAP,
} from './engineTypes';

export interface RenderEngineOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  crankDeg: number;
  rpm: number;
  throttle: number;
  viewMode: EngineViewMode;
  showLabels: boolean;
  particles: GasParticle[];
  timeSec: number;
}

/** Update gas particles inside the primary cylinder (single-cylinder mode) */
export function stepGasParticles(
  particles: GasParticle[],
  cycleDeg: number,
  throttle: number,
  rpm: number,
  dt: number
) {
  const d = normalizeCycleDeg(cycleDeg);
  const stroke = getStrokeFromDeg(d);
  const intakeLift = getIntakeValveLift(d);
  const exhaustLift = getExhaustValveLift(d);
  const speedScale = Math.max(0.25, Math.min(3.5, rpm / 1400));

  // Spawn intake air/fuel mist when intake valve is open
  if (stroke === 'intake' && intakeLift > 0.12 && particles.length < 110) {
    const spawnCount = Math.ceil((2 + throttle * 4) * intakeLift);
    for (let i = 0; i < spawnCount; i++) {
      const isFuel = Math.random() < 0.25 + throttle * 0.25;
      particles.push({
        nx: -0.58 + (Math.random() - 0.5) * 0.28,
        ny: 0.04 + Math.random() * 0.08,
        vx: (0.45 + Math.random() * 0.65) * speedScale,
        vy: (0.65 + Math.random() * 0.95) * speedScale,
        size: isFuel ? 2.4 + Math.random() * 1.8 : 2.0 + Math.random() * 2.2,
        kind: isFuel ? 'fuel' : 'intake',
        life: 0,
        maxLife: 1.2 + Math.random() * 0.9,
      });
    }
  }

  // Spawn hot combustion embers right after ignition
  if (d >= 358 && d <= 445 && particles.length < 130) {
    const spawnCount = Math.ceil(3 + throttle * 4);
    for (let i = 0; i < spawnCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 1.4) * speedScale;
      particles.push({
        nx: (Math.random() - 0.5) * 0.4,
        ny: 0.08 + Math.random() * 0.18,
        vx: Math.cos(angle) * spd,
        vy: Math.abs(Math.sin(angle)) * spd + 0.5,
        size: 1.8 + Math.random() * 2.6,
        kind: 'ember',
        life: 0,
        maxLife: 0.65 + Math.random() * 0.5,
      });
    }
  }

  // Update existing particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt * Math.max(0.5, speedScale * 0.85);

    if (stroke === 'intake') {
      // Swirl downward and across
      p.vx += (-p.nx * 0.35 + (Math.random() - 0.5) * 0.6) * dt * 2;
      p.vy += (0.45 - p.vy * 0.3) * dt * 2;
    } else if (stroke === 'compression') {
      // Turbulent swirl, compressed gently upward
      p.vx += (Math.sin(p.ny * 8 + p.life * 6) * 0.8 - p.vx * 0.35) * dt * 2.5;
      p.vy += (-0.35 - p.vy * 0.35) * dt * 2.5;
    } else if (stroke === 'power') {
      // Violent downward expansion
      if (p.kind === 'intake' || p.kind === 'fuel') {
        p.kind = 'ember';
      }
      p.vx += (Math.random() - 0.5) * 2.8 * dt;
      p.vy += (1.15 - p.vy * 0.25) * dt * 2.4;
    } else {
      // Exhaust: push up and right toward exhaust valve
      if (p.kind !== 'exhaust') {
        p.kind = 'exhaust';
      }
      const targetX = 0.55;
      p.vx += (targetX - p.nx) * 2.4 * dt * (0.4 + exhaustLift);
      p.vy += (-1.5 - p.vy * 0.2) * dt * (0.5 + exhaustLift * 1.4);
    }

    p.nx += p.vx * dt * 0.7;
    p.ny += p.vy * dt * 0.7;

    // Bounce off cylinder walls
    if (p.nx < -0.92) {
      p.nx = -0.92;
      p.vx = Math.abs(p.vx) * 0.65;
    } else if (p.nx > 0.92) {
      p.nx = 0.92;
      p.vx = -Math.abs(p.vx) * 0.65;
    }

    // Bounce off piston crown
    if (p.ny > 0.96) {
      p.ny = 0.96;
      p.vy = -Math.abs(p.vy) * 0.4;
    }

    // Escaping out exhaust valve
    if (stroke === 'exhaust' && exhaustLift > 0.1 && p.ny < 0.05 && p.nx > 0.15) {
      particles.splice(i, 1);
      continue;
    }

    if (p.ny < 0.02) {
      p.ny = 0.02;
      p.vy = Math.abs(p.vy) * 0.4;
    }

    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
    }
  }
}

interface CylinderGeometry {
  cx: number;
  crankY: number;
  crankR: number;
  rodL: number;
  bore: number;
  pistonH: number;
  headY: number;
  tdcCrownY: number;
  bdcCrownY: number;
  crankCaseR: number;
}

function drawValveSpring(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  bottomY: number,
  width: number,
  coils: number
) {
  const h = Math.max(8, bottomY - topY);
  ctx.save();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = Math.max(1.4, width * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - width * 0.45, topY);
  for (let i = 0; i < coils; i++) {
    const y1 = topY + ((i + 0.25) / coils) * h;
    const y2 = topY + ((i + 0.75) / coils) * h;
    ctx.lineTo(x + width * 0.45, y1);
    ctx.lineTo(x - width * 0.45, y2);
  }
  ctx.lineTo(x + width * 0.45, bottomY);
  ctx.stroke();
  ctx.restore();
}

function drawCamLobe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseR: number,
  lobeLen: number,
  angleRad: number,
  accentColor: string,
  activeLift: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  // Outer cam lobe silhouette (pointing downward at angleRad = 0)
  ctx.beginPath();
  ctx.arc(0, 0, baseR, Math.PI, 0, false);
  ctx.quadraticCurveTo(baseR * 0.92, lobeLen * 0.65, 0, lobeLen);
  ctx.quadraticCurveTo(-baseR * 0.92, lobeLen * 0.65, -baseR, 0);
  ctx.closePath();

  const grad = ctx.createLinearGradient(-baseR, -baseR, baseR, lobeLen);
  grad.addColorStop(0, '#64748B');
  grad.addColorStop(0.5, '#CBD5E1');
  grad.addColorStop(1, '#475569');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = activeLift > 0.08 ? accentColor : '#94A3B8';
  ctx.stroke();

  // Camshaft center journal
  ctx.beginPath();
  ctx.arc(0, 0, baseR * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Timing dot on cam lobe tip
  ctx.beginPath();
  ctx.arc(0, lobeLen * 0.68, Math.max(1.8, baseR * 0.16), 0, Math.PI * 2);
  ctx.fillStyle = activeLift > 0.08 ? accentColor : '#334155';
  ctx.fill();

  ctx.restore();
}

function drawCylinderAssembly(
  ctx: CanvasRenderingContext2D,
  geom: CylinderGeometry,
  cycleDeg: number,
  throttle: number,
  rpm: number,
  timeSec: number,
  options: {
    detailed: boolean;
    cylinderLabel?: string;
    particles?: GasParticle[];
  }
) {
  const { cx, crankY, crankR, rodL, bore, pistonH, headY, tdcCrownY, crankCaseR } = geom;
  const d = normalizeCycleDeg(cycleDeg);
  const rad = (d * Math.PI) / 180;
  const stroke = getStrokeFromDeg(d);
  const strokeInfo = STROKE_INFO_MAP[stroke];
  const intakeLift = getIntakeValveLift(d);
  const exhaustLift = getExhaustValveLift(d);
  const thermo = getCylinderThermodynamics(d, throttle);

  // Exact slider-crank kinematics
  const pinX = cx + crankR * Math.sin(rad);
  const pinY = crankY - crankR * Math.cos(rad);
  const dx = pinX - cx;
  const wristY = pinY - Math.sqrt(Math.max(1, rodL * rodL - dx * dx));
  const crownY = wristY - pistonH * 0.46;

  const halfBore = bore * 0.5;
  const wallT = bore * 0.16;
  const linerBottomY = crankY - crankCaseR * 0.52;

  // 1. Flywheel gear ring behind crankcase (gives crisp rotation sense)
  ctx.save();
  ctx.translate(cx, crankY);
  ctx.rotate(rad);
  const fwR = crankCaseR * 0.96;
  ctx.beginPath();
  ctx.arc(0, 0, fwR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Flywheel spoke cutouts
  const spokeCount = options.detailed ? 6 : 4;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * fwR * 0.62, Math.sin(a) * fwR * 0.62, fwR * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.75)';
    ctx.fill();
  }

  // Flywheel timing teeth around rim
  if (options.detailed) {
    const teeth = 36;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (fwR - 3), Math.sin(a) * (fwR - 3));
      ctx.lineTo(Math.cos(a) * (fwR + 3.5), Math.sin(a) * (fwR + 3.5));
      ctx.stroke();
    }
  }
  ctx.restore();

  // 2. Intake & Exhaust Runners (only full manifold in detailed mode, compact ports in inline-4)
  const portY = headY - bore * 0.18;
  const portH = bore * 0.25;
  const intakeX = cx - halfBore * 0.5;
  const exhaustX = cx + halfBore * 0.5;

  // Intake manifold (left)
  ctx.save();
  const intakeRunnerLen = options.detailed ? bore * 0.98 : bore * 0.26;
  ctx.beginPath();
  ctx.moveTo(cx - halfBore - wallT - intakeRunnerLen, portY - portH * 0.5);
  ctx.lineTo(intakeX + bore * 0.1, portY - portH * 0.5);
  ctx.quadraticCurveTo(intakeX + bore * 0.16, portY, intakeX + bore * 0.12, headY);
  ctx.lineTo(intakeX - bore * 0.14, headY);
  ctx.lineTo(cx - halfBore - wallT - intakeRunnerLen, portY + portH * 0.5);
  ctx.closePath();

  const intakeGrad = ctx.createLinearGradient(
    cx - halfBore - wallT - intakeRunnerLen,
    portY,
    intakeX,
    headY
  );
  intakeGrad.addColorStop(0, `rgba(14, 116, 144, ${0.22 + intakeLift * 0.35 + throttle * 0.15})`);
  intakeGrad.addColorStop(1, `rgba(56, 189, 248, ${0.14 + intakeLift * 0.45})`);
  ctx.fillStyle = intakeGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Animated Intake Air Flow Streakes when intake is open
  if (options.detailed && intakeLift > 0.08) {
    ctx.strokeStyle = `rgba(125, 211, 252, ${0.35 + intakeLift * 0.55})`;
    ctx.lineWidth = 1.8;
    const flowPhase = (timeSec * (2.5 + rpm / 900)) % 1;
    for (let s = 0; s < 3; s++) {
      const f = (flowPhase + s / 3) % 1;
      const sx = cx - halfBore - wallT - intakeRunnerLen * (1 - f * 0.82);
      const sy = portY + (s - 1) * (portH * 0.22);
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy);
      ctx.lineTo(sx + 8, sy);
      ctx.stroke();
    }
  }

  // Throttle Butterfly Valve inside intake runner (detailed mode)
  if (options.detailed) {
    const throttleX = cx - halfBore - wallT - intakeRunnerLen * 0.62;
    const throttleY = portY;
    // Throttle body housing ring
    ctx.fillStyle = '#334155';
    ctx.fillRect(throttleX - 6, portY - portH * 0.68, 12, portH * 0.2);
    ctx.fillRect(throttleX - 6, portY + portH * 0.48, 12, portH * 0.2);

    // Butterfly plate rotates from 78° (nearly closed at idle) to 6° (wide open throttle!)
    const plateAngle = ((78 - throttle * 72) * Math.PI) / 180;
    ctx.save();
    ctx.translate(throttleX, throttleY);
    ctx.rotate(plateAngle);
    ctx.strokeStyle = throttle > 0.5 ? '#F59E0B' : '#E2E8F0';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-portH * 0.44, 0);
    ctx.lineTo(portH * 0.44, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.restore();

    // Fuel Injector nozzle spraying mist during intake
    const injX = cx - halfBore - wallT * 0.8;
    const injY = portY - portH * 0.65;
    ctx.save();
    ctx.translate(injX, injY);
    ctx.rotate(0.58);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-5, -18, 10, 18);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-3.5, -14, 7, 5);
    if (intakeLift > 0.15) {
      const sprayAlpha = (0.3 + throttle * 0.6) * intakeLift;
      const sprayGrad = ctx.createLinearGradient(0, 0, 0, 26);
      sprayGrad.addColorStop(0, `rgba(251, 191, 36, ${sprayAlpha})`);
      sprayGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = sprayGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, 26);
      ctx.lineTo(10, 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // Exhaust manifold (right) with dynamic thermal glow
  ctx.save();
  const exhaustRunnerLen = options.detailed ? bore * 0.92 : bore * 0.26;
  const heatGlow = Math.min(1, Math.max(0, (rpm - 1800) / 5500) * 0.7 + throttle * 0.3);
  ctx.beginPath();
  ctx.moveTo(cx + halfBore + wallT + exhaustRunnerLen, portY - portH * 0.5);
  ctx.lineTo(exhaustX - bore * 0.1, portY - portH * 0.5);
  ctx.quadraticCurveTo(exhaustX - bore * 0.16, portY, exhaustX - bore * 0.12, headY);
  ctx.lineTo(exhaustX + bore * 0.14, headY);
  ctx.lineTo(cx + halfBore + wallT + exhaustRunnerLen, portY + portH * 0.5);
  ctx.closePath();

  const exhaustGrad = ctx.createLinearGradient(
    exhaustX,
    headY,
    cx + halfBore + wallT + exhaustRunnerLen,
    portY
  );
  exhaustGrad.addColorStop(0, `rgba(234, 88, 12, ${0.15 + exhaustLift * 0.45 + heatGlow * 0.2})`);
  exhaustGrad.addColorStop(1, `rgba(148, 163, 184, ${0.12 + exhaustLift * 0.35})`);
  ctx.fillStyle = exhaustGrad;
  ctx.fill();
  ctx.strokeStyle =
    heatGlow > 0.35
      ? `rgba(251, 146, 60, ${0.45 + heatGlow * 0.5})`
      : 'rgba(100, 116, 139, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Exhaust gas streaks when exhaust valve is open
  if (options.detailed && exhaustLift > 0.08) {
    ctx.strokeStyle = `rgba(253, 186, 116, ${0.3 + exhaustLift * 0.5})`;
    ctx.lineWidth = 2;
    const flowPhase = (timeSec * (3.0 + rpm / 800)) % 1;
    for (let s = 0; s < 3; s++) {
      const f = (flowPhase + s / 3) % 1;
      const sx = exhaustX + bore * 0.25 + exhaustRunnerLen * f * 0.9;
      const sy = portY + (s - 1) * (portH * 0.22);
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy);
      ctx.lineTo(sx + 10, sy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Cylinder Bore Interior & Combustion Chamber Gas
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - halfBore, headY, bore, linerBottomY - headY);
  ctx.fillStyle = '#0B111C';
  ctx.fill();

  // Chamber volume above piston crown
  const chamberH = Math.max(4, crownY - headY);
  const chamberGrad = ctx.createLinearGradient(cx, headY, cx, crownY);

  if (stroke === 'intake') {
    const a = 0.24 + intakeLift * 0.32;
    chamberGrad.addColorStop(0, `rgba(56, 189, 248, ${a})`);
    chamberGrad.addColorStop(1, `rgba(14, 165, 233, ${a * 0.55})`);
  } else if (stroke === 'compression') {
    const compRatio = Math.max(0, Math.min(1, (d - 180) / 180));
    chamberGrad.addColorStop(0, `rgba(167, 139, 250, ${0.22 + compRatio * 0.52})`);
    chamberGrad.addColorStop(1, `rgba(56, 189, 248, ${0.28 + compRatio * 0.38})`);
  } else if (stroke === 'power') {
    const fl = thermo.flameIntensity;
    chamberGrad.addColorStop(0, `rgba(255, 247, 205, ${0.35 + fl * 0.62})`);
    chamberGrad.addColorStop(0.35, `rgba(249, 115, 22, ${0.3 + fl * 0.62})`);
    chamberGrad.addColorStop(1, `rgba(185, 28, 28, ${0.2 + fl * 0.45})`);
  } else {
    const ex = 0.2 + (1 - (d - 540) / 180) * 0.32;
    chamberGrad.addColorStop(0, `rgba(148, 163, 184, ${ex})`);
    chamberGrad.addColorStop(1, `rgba(251, 146, 60, ${ex * 0.45})`);
  }

  ctx.fillStyle = chamberGrad;
  ctx.fillRect(cx - halfBore + 1, headY, bore - 2, chamberH);

  // Expanding fireball radial flash during early Power stroke
  if (thermo.flameIntensity > 0.05) {
    const radius = bore * (0.28 + (1 - thermo.flameIntensity) * 0.62);
    const fireGrad = ctx.createRadialGradient(
      cx,
      headY + chamberH * 0.28,
      2,
      cx,
      headY + chamberH * 0.35,
      Math.max(8, radius)
    );
    fireGrad.addColorStop(0, `rgba(255, 255, 240, ${thermo.flameIntensity * 0.92})`);
    fireGrad.addColorStop(0.45, `rgba(251, 146, 60, ${thermo.flameIntensity * 0.72})`);
    fireGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = fireGrad;
    ctx.fillRect(cx - halfBore + 1, headY, bore - 2, chamberH);
  }

  // Render dynamic gas particles (clipped to chamber)
  if (options.particles && options.particles.length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - halfBore + 2, headY + 1, bore - 4, Math.max(2, chamberH - 2));
    ctx.clip();

    for (const p of options.particles) {
      const px = cx + p.nx * (halfBore - 5);
      const py = headY + 3 + p.ny * Math.max(4, chamberH - 6);
      const alpha = Math.max(0.15, 1 - p.life / p.maxLife);
      if (p.kind === 'intake') {
        ctx.fillStyle = `rgba(125, 211, 252, ${alpha * 0.85})`;
      } else if (p.kind === 'fuel') {
        ctx.fillStyle = `rgba(251, 191, 36, ${alpha * 0.9})`;
      } else if (p.kind === 'ember') {
        ctx.fillStyle = `rgba(255, 237, 213, ${alpha * 0.95})`;
      } else {
        ctx.fillStyle = `rgba(203, 213, 225, ${alpha * 0.65})`;
      }
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // 4. Cylinder Block Cutaway Walls & Coolant Jackets
  ctx.save();
  const blockGrad = ctx.createLinearGradient(cx - halfBore - wallT, headY, cx + halfBore + wallT, linerBottomY);
  blockGrad.addColorStop(0, '#334155');
  blockGrad.addColorStop(0.5, '#1E293B');
  blockGrad.addColorStop(1, '#0F172A');

  // Left block wall
  ctx.fillStyle = blockGrad;
  ctx.fillRect(cx - halfBore - wallT, headY, wallT, linerBottomY - headY);
  // Right block wall
  ctx.fillRect(cx + halfBore, headY, wallT, linerBottomY - headY);

  // Cylinder sleeve bright machined inner edges
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - halfBore, headY);
  ctx.lineTo(cx - halfBore, linerBottomY);
  ctx.moveTo(cx + halfBore, headY);
  ctx.lineTo(cx + halfBore, linerBottomY);
  ctx.stroke();

  // Coolant water jacket channels (subtle cyan pockets inside walls)
  if (options.detailed) {
    const jacketW = wallT * 0.42;
    const jacketH = (linerBottomY - headY) * 0.58;
    const jacketY = headY + (linerBottomY - headY) * 0.14;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.32)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - halfBore - wallT * 0.72, jacketY, jacketW, jacketH, 4);
    ctx.roundRect(cx + halfBore + wallT * 0.3, jacketY, jacketW, jacketH, 4);
    ctx.fill();
    ctx.stroke();
  }

  // Crankcase outer shell arc
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.85)';
  ctx.lineWidth = Math.max(4, wallT * 0.42);
  ctx.beginPath();
  ctx.arc(cx, crankY, crankCaseR, 0.16 * Math.PI, 0.84 * Math.PI, false);
  ctx.stroke();
  ctx.restore();

  // 5. Cylinder Head, Poppet Valves, Valve Springs & DOHC Cams
  const maxValveTravel = bore * 0.14;
  const stemLen = bore * 0.42;
  const valveHeadR = bore * 0.165;

  // Cylinder head metallic cap bar
  ctx.save();
  ctx.fillStyle = '#263244';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(cx - halfBore - wallT, headY - bore * 0.11, bore + wallT * 2, bore * 0.11);
  ctx.strokeRect(cx - halfBore - wallT, headY - bore * 0.11, bore + wallT * 2, bore * 0.11);
  ctx.restore();

  // Helper to draw a poppet valve + spring
  const drawValve = (vx: number, lift: number, accent: string) => {
    const drop = lift * maxValveTravel;
    const valveFaceY = headY + drop;
    const stemTopY = headY - stemLen + drop;

    // Valve spring (compresses as valve opens!)
    drawValveSpring(ctx, vx, stemTopY + 4, headY - bore * 0.12, bore * 0.16, 5);

    // Valve stem
    ctx.save();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = Math.max(2.6, bore * 0.042);
    ctx.beginPath();
    ctx.moveTo(vx, stemTopY);
    ctx.lineTo(vx, valveFaceY);
    ctx.stroke();

    // Spring retainer cap at top
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(vx - bore * 0.1, stemTopY - 2, bore * 0.2, 4);

    // Valve poppet head
    ctx.beginPath();
    ctx.moveTo(vx - valveHeadR, valveFaceY);
    ctx.lineTo(vx + valveHeadR, valveFaceY);
    ctx.lineTo(vx + valveHeadR * 0.35, valveFaceY - bore * 0.055);
    ctx.lineTo(vx - valveHeadR * 0.35, valveFaceY - bore * 0.055);
    ctx.closePath();
    ctx.fillStyle = lift > 0.08 ? accent : '#CBD5E1';
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  };

  drawValve(intakeX, intakeLift, '#38BDF8');
  drawValve(exhaustX, exhaustLift, '#FB923C');

  // DOHC Camshafts rotating at half crank speed (theta / 2)
  const camY = headY - stemLen - bore * 0.13;
  const camBaseR = bore * 0.105;
  const camLobeLen = bore * 0.22;
  // Intake peaks around 90° cycleDeg -> camAngle = 0 when cycleDeg = 90°
  const intakeCamAngle = ((d - 90) * Math.PI) / 360;
  // Exhaust peaks around 630° cycleDeg -> camAngle = 0 when cycleDeg = 630°
  const exhaustCamAngle = ((d - 630) * Math.PI) / 360;

  drawCamLobe(ctx, intakeX, camY, camBaseR, camLobeLen, intakeCamAngle, '#38BDF8', intakeLift);
  drawCamLobe(ctx, exhaustX, camY, camBaseR, camLobeLen, exhaustCamAngle, '#FB923C', exhaustLift);

  // 6. Spark Plug (Center of Cylinder Head)
  ctx.save();
  const plugW = Math.max(8, bore * 0.11);
  const plugTopY = headY - bore * 0.44;
  // Ceramic insulator
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(cx - plugW * 0.36, plugTopY, plugW * 0.72, bore * 0.24);
  // Insulator ribs
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(cx - plugW * 0.44, plugTopY + bore * 0.06, plugW * 0.88, 2.5);
  ctx.fillRect(cx - plugW * 0.44, plugTopY + bore * 0.12, plugW * 0.88, 2.5);
  // Metal hex nut & threads
  ctx.fillStyle = '#64748B';
  ctx.fillRect(cx - plugW * 0.56, plugTopY + bore * 0.22, plugW * 1.12, bore * 0.11);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(cx - plugW * 0.34, headY - bore * 0.11, plugW * 0.68, bore * 0.13);
  // Center electrode tip & J-hook ground strap
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, headY + 2);
  ctx.lineTo(cx, headY + bore * 0.055);
  ctx.moveTo(cx + plugW * 0.26, headY + 1);
  ctx.lineTo(cx + plugW * 0.26, headY + bore * 0.085);
  ctx.lineTo(cx - plugW * 0.05, headY + bore * 0.085);
  ctx.stroke();

  // Electric Spark Arc at TDC Ignition!
  if (thermo.sparkIntensity > 0.05) {
    const sparkY = headY + bore * 0.07;
    const glowR = bore * (0.18 + thermo.sparkIntensity * 0.16);
    const sparkGlow = ctx.createRadialGradient(cx, sparkY, 1, cx, sparkY, glowR);
    sparkGlow.addColorStop(0, `rgba(255, 255, 255, ${thermo.sparkIntensity})`);
    sparkGlow.addColorStop(0.35, `rgba(56, 189, 248, ${thermo.sparkIntensity * 0.85})`);
    sparkGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sparkGlow;
    ctx.beginPath();
    ctx.arc(cx, sparkY, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Jagged lightning bolts
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, headY + bore * 0.04);
    ctx.lineTo(cx - 4, sparkY);
    ctx.lineTo(cx + 3, sparkY + 4);
    ctx.lineTo(cx - 2, sparkY + 9);
    ctx.stroke();
  }
  ctx.restore();

  // 7. Connecting Rod (Forged H-beam)
  ctx.save();
  const rodAngle = Math.atan2(pinY - wristY, pinX - cx);
  const actualRodLen = Math.hypot(pinX - cx, pinY - wristY);
  ctx.translate(cx, wristY);
  ctx.rotate(rodAngle);

  const smallEndR = bore * 0.11;
  const bigEndR = bore * 0.155;
  const rodBeamW = bore * 0.085;

  // Rod body
  const rodGrad = ctx.createLinearGradient(0, -rodBeamW, 0, rodBeamW);
  rodGrad.addColorStop(0, '#94A3B8');
  rodGrad.addColorStop(0.5, '#E2E8F0');
  rodGrad.addColorStop(1, '#475569');
  ctx.fillStyle = rodGrad;
  ctx.beginPath();
  ctx.moveTo(0, -smallEndR * 0.72);
  ctx.lineTo(actualRodLen, -bigEndR * 0.75);
  ctx.lineTo(actualRodLen, bigEndR * 0.75);
  ctx.lineTo(0, smallEndR * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Center recessed I-beam flute
  ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
  ctx.fillRect(smallEndR * 1.15, -rodBeamW * 0.34, actualRodLen - smallEndR * 2.5, rodBeamW * 0.68);

  // Big-end bearing ring
  ctx.beginPath();
  ctx.arc(actualRodLen, 0, bigEndR, 0, Math.PI * 2);
  ctx.fillStyle = '#CBD5E1';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // 8. Piston Assembly (Crown, Compression Rings, Skirt, Wrist Pin)
  ctx.save();
  const pistonW = bore - 4;
  const pistonLeft = cx - pistonW * 0.5;
  const pistonGrad = ctx.createLinearGradient(pistonLeft, crownY, pistonLeft + pistonW, crownY);
  pistonGrad.addColorStop(0, '#64748B');
  pistonGrad.addColorStop(0.22, '#E2E8F0');
  pistonGrad.addColorStop(0.5, '#F8FAFC');
  pistonGrad.addColorStop(0.82, '#94A3B8');
  pistonGrad.addColorStop(1, '#475569');

  ctx.fillStyle = pistonGrad;
  ctx.beginPath();
  ctx.roundRect(pistonLeft, crownY, pistonW, pistonH, [4, 4, 3, 3]);
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 3 Piston Compression / Oil Control Rings
  for (let r = 0; r < 3; r++) {
    const ry = crownY + pistonH * (0.14 + r * 0.11);
    ctx.fillStyle = r === 2 ? '#F59E0B' : '#1E293B';
    ctx.fillRect(pistonLeft - 0.5, ry, pistonW + 1, Math.max(2, pistonH * 0.045));
  }

  // Wrist Pin (Gudgeon Pin)
  ctx.beginPath();
  ctx.arc(cx, wristY, bore * 0.115, 0, Math.PI * 2);
  ctx.fillStyle = '#475569';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, wristY, bore * 0.055, 0, Math.PI * 2);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.restore();

  // 9. Crankshaft Counterweight & Crankpin
  ctx.save();
  ctx.translate(cx, crankY);
  ctx.rotate(rad);

  // Counterweight fan (opposite side of crankpin, at +Y)
  ctx.beginPath();
  ctx.arc(0, 0, crankR * 1.18, 0.2 * Math.PI, 0.8 * Math.PI, false);
  ctx.lineTo(-crankR * 0.38, -crankR * 1.05);
  ctx.arc(0, -crankR, crankR * 0.38, Math.PI, 0, false);
  ctx.closePath();

  const cwGrad = ctx.createLinearGradient(-crankR, -crankR, crankR, crankR);
  cwGrad.addColorStop(0, '#475569');
  cwGrad.addColorStop(0.5, '#94A3B8');
  cwGrad.addColorStop(1, '#1E293B');
  ctx.fillStyle = cwGrad;
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Main crankshaft journal center
  ctx.beginPath();
  ctx.arc(0, 0, crankR * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Crankpin journal (at -crankR)
  ctx.beginPath();
  ctx.arc(0, -crankR, crankR * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // TDC / BDC subtle reference tick marks in detailed mode
  if (options.detailed) {
    ctx.save();
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.textAlign = 'left';
    ctx.fillText('TDC 上止点', cx + halfBore + wallT + 8, tdcCrownY + 3);
    ctx.fillText('BDC 下止点', cx + halfBore + wallT + 8, geom.bdcCrownY + 3);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + halfBore + 2, tdcCrownY);
    ctx.lineTo(cx + halfBore + wallT + 5, tdcCrownY);
    ctx.moveTo(cx + halfBore + 2, geom.bdcCrownY);
    ctx.lineTo(cx + halfBore + wallT + 5, geom.bdcCrownY);
    ctx.stroke();
    ctx.restore();
  }

  // Cylinder phase badge (used in Inline-4 view)
  if (options.cylinderLabel) {
    ctx.save();
    const badgeY = crankY + crankCaseR + 24;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = strokeInfo.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 46, badgeY - 14, 92, 26, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 11px "Noto Sans SC", sans-serif';
    ctx.fillStyle = strokeInfo.color;
    ctx.textAlign = 'center';
    ctx.fillText(`${options.cylinderLabel} · ${strokeInfo.name.slice(0, 2)}`, cx, badgeY + 3);
    ctx.restore();
  }
}

function drawEngineeringLabels(
  ctx: CanvasRenderingContext2D,
  geom: CylinderGeometry,
  throttle: number
) {
  const { cx, headY, bore, crankY, crankR, pistonH } = geom;
  const halfBore = bore * 0.5;
  const wallT = bore * 0.16;
  const portY = headY - bore * 0.18;
  const camY = headY - bore * 0.55;

  const callouts: {
    tx: number;
    ty: number;
    lx: number;
    ly: number;
    align: 'left' | 'right';
    label: string;
    sub?: string;
    color: string;
  }[] = [
    {
      tx: cx - halfBore - wallT - bore * 0.61,
      ty: portY,
      lx: cx - halfBore - wallT - bore * 0.92,
      ly: portY - 42,
      align: 'right',
      label: '节气门 (油门)',
      sub: `开度 ${Math.round(throttle * 100)}%`,
      color: '#F59E0B',
    },
    {
      tx: cx - halfBore * 0.5,
      ty: camY,
      lx: cx - halfBore - wallT - 26,
      ly: camY - 10,
      align: 'right',
      label: '进气凸轮 / 气门',
      color: '#38BDF8',
    },
    {
      tx: cx,
      ty: headY - bore * 0.34,
      lx: cx + halfBore + wallT + 26,
      ly: headY - bore * 0.62,
      align: 'left',
      label: '火花塞',
      sub: '高压点火',
      color: '#FACC15',
    },
    {
      tx: cx + halfBore * 0.5,
      ty: camY,
      lx: cx + halfBore + wallT + 26,
      ly: camY + 6,
      align: 'left',
      label: '排气凸轮 / 气门',
      color: '#FB923C',
    },
    {
      tx: cx - halfBore,
      ty: headY + pistonH * 1.1,
      lx: cx - halfBore - wallT - 26,
      ly: headY + pistonH * 1.15,
      align: 'right',
      label: '活塞与活塞环',
      color: '#E2E8F0',
    },
    {
      tx: cx - bore * 0.08,
      ty: crankY - crankR * 1.65,
      lx: cx - halfBore - wallT - 26,
      ly: crankY - crankR * 1.4,
      align: 'right',
      label: '连杆',
      color: '#CBD5E1',
    },
    {
      tx: cx + crankR * 0.9,
      ty: crankY + crankR * 0.45,
      lx: cx + halfBore + wallT + 26,
      ly: crankY + crankR * 0.55,
      align: 'left',
      label: '曲轴与配重',
      sub: '往复→旋转',
      color: '#F59E0B',
    },
  ];

  ctx.save();
  for (const c of callouts) {
    // Leader line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c.tx, c.ty);
    ctx.lineTo(c.lx + (c.align === 'right' ? 6 : -6), c.ly);
    ctx.stroke();

    // Anchor dot
    ctx.beginPath();
    ctx.arc(c.tx, c.ty, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = c.color;
    ctx.fill();

    // Label text
    ctx.font = '600 12px "Noto Sans SC", sans-serif';
    ctx.fillStyle = '#F1F5F9';
    ctx.textAlign = c.align;
    ctx.fillText(c.label, c.lx, c.ly + 4);

    if (c.sub) {
      ctx.font = '500 10px "JetBrains Mono", "Noto Sans SC", sans-serif';
      ctx.fillStyle = c.color;
      ctx.fillText(c.sub, c.lx, c.ly + 17);
    }
  }
  ctx.restore();
}

export function renderEngineCanvas({
  ctx,
  width,
  height,
  crankDeg,
  rpm,
  throttle,
  viewMode,
  showLabels,
  particles,
  timeSec,
}: RenderEngineOptions) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Subtle blueprint engineering grid background
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  const gridStep = 28;
  ctx.beginPath();
  for (let x = 0; x < width; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y < height; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Subtle mechanical vibration at high RPM
  const vibAmp = Math.max(0, (rpm - 2600) / 5400) * 2.1;
  if (vibAmp > 0.05) {
    const vx = Math.sin(timeSec * 85) * vibAmp;
    const vy = Math.cos(timeSec * 112) * vibAmp;
    ctx.translate(vx, vy);
  }

  if (viewMode === 'single') {
    const scale = Math.min(width / 640, height / 520);
    const crankR = 48 * scale;
    const rodL = crankR * 3.15;
    const bore = 114 * scale;
    const pistonH = 54 * scale;
    const crankY = height * 0.77;
    const tdcWristY = crankY - crankR - rodL;
    const tdcCrownY = tdcWristY - pistonH * 0.46;
    const bdcCrownY = crankY + crankR - rodL - pistonH * 0.46;
    const headY = tdcCrownY - bore * 0.18;

    const geom: CylinderGeometry = {
      cx: width * 0.5,
      crankY,
      crankR,
      rodL,
      bore,
      pistonH,
      headY,
      tdcCrownY,
      bdcCrownY,
      crankCaseR: crankR * 1.48,
    };

    drawCylinderAssembly(ctx, geom, crankDeg, throttle, rpm, timeSec, {
      detailed: true,
      particles,
    });

    if (showLabels && width >= 460) {
      drawEngineeringLabels(ctx, geom, throttle);
    }
  } else {
    // Inline-4 Engine: Classic 1-3-4-2 Firing Order
    // Phase offsets so firing happens at Cyl 1 (360°), Cyl 3 (540°), Cyl 4 (0°), Cyl 2 (180°)
    const offsets = [0, 180, 540, 360];
    const spacing = Math.min(width / 4.35, 165);
    const scale = Math.min(spacing / 165, height / 490);
    const crankR = 36 * scale;
    const rodL = crankR * 3.1;
    const bore = 82 * scale;
    const pistonH = 40 * scale;
    const crankY = height * 0.72;
    const tdcWristY = crankY - crankR - rodL;
    const tdcCrownY = tdcWristY - pistonH * 0.46;
    const bdcCrownY = crankY + crankR - rodL - pistonH * 0.46;
    const headY = tdcCrownY - bore * 0.18;
    const startX = width * 0.5 - spacing * 1.5;

    // Shared crankshaft axis line across all 4 cylinders
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(startX - bore * 0.8, crankY);
    ctx.lineTo(startX + spacing * 3 + bore * 0.8, crankY);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 4; i++) {
      const cx = startX + i * spacing;
      const geom: CylinderGeometry = {
        cx,
        crankY,
        crankR,
        rodL,
        bore,
        pistonH,
        headY,
        tdcCrownY,
        bdcCrownY,
        crankCaseR: crankR * 1.44,
      };
      drawCylinderAssembly(ctx, geom, crankDeg + offsets[i], throttle, rpm, timeSec, {
        detailed: false,
        cylinderLabel: `#${i + 1} 缸`,
      });
    }

    // Firing order header caption
    ctx.save();
    ctx.font = '600 12px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
    ctx.textAlign = 'center';
    ctx.fillText('直列四缸 · 经典点火顺序 1 - 3 - 4 - 2 (每 180° 做功一次)', width * 0.5, 26);
    ctx.restore();
  }

  ctx.restore();
}
