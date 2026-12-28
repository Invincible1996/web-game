import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flame,
  Gauge,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Tag,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { engineAudio, MOTO_BRANDS, MotoBrandId } from './engine/engineAudio';
import { renderEngineCanvas, stepGasParticles } from './engine/engineRenderer';
import {
  EngineTelemetry,
  EngineViewMode,
  GasParticle,
  getCylinderThermodynamics,
  getExhaustValveLift,
  getIntakeValveLift,
  getStrokeFromDeg,
  normalizeCycleDeg,
  STROKE_INFO_MAP,
  StrokePhaseId,
} from './engine/engineTypes';

const ENGINE_STATS_KEY = 'engine_sim_stats_v1';
const THROTTLE_SENS_KEY = 'engine_throttle_sensitivity_v1';

function loadThrottleSensitivity(): number {
  try {
    const raw = localStorage.getItem(THROTTLE_SENS_KEY);
    const val = raw ? parseFloat(raw) : 1.0;
    if (!Number.isFinite(val)) return 1.0;
    return Math.max(0.2, Math.min(2.5, val));
  } catch {
    return 1.0;
  }
}

export interface EngineStats {
  peakRpm: number;
  totalCycles: number;
}

export function loadEngineStats(): EngineStats {
  try {
    const raw = localStorage.getItem(ENGINE_STATS_KEY);
    if (!raw) return { peakRpm: 0, totalCycles: 0 };
    const parsed = JSON.parse(raw);
    return {
      peakRpm: typeof parsed.peakRpm === 'number' ? parsed.peakRpm : 0,
      totalCycles: typeof parsed.totalCycles === 'number' ? parsed.totalCycles : 0,
    };
  } catch {
    return { peakRpm: 0, totalCycles: 0 };
  }
}

function saveEngineStats(stats: EngineStats) {
  try {
    localStorage.setItem(ENGINE_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

const SPEED_PRESETS = [
  { label: '实时运转', value: 1, tag: '1×' },
  { label: '原理慢放', value: 0.16, tag: '0.16×' },
  { label: '超慢拆解', value: 0.045, tag: '0.04×' },
] as const;

const STROKE_ORDER: { id: StrokePhaseId; step: string; short: string; midDeg: number }[] = [
  { id: 'intake', step: '01', short: '吸气', midDeg: 90 },
  { id: 'compression', step: '02', short: '压缩', midDeg: 270 },
  { id: 'power', step: '03', short: '做功', midDeg: 382 },
  { id: 'exhaust', step: '04', short: '排气', midDeg: 630 },
];

interface EngineGameProps {
  onStatsChange?: (stats: EngineStats) => void;
}

const TachometerGauge: React.FC<{ rpm: number; throttle: number; peakRpm: number }> = ({
  rpm,
  throttle,
  peakRpm,
}) => {
  const maxRpm = 8000;
  const clamped = Math.max(0, Math.min(maxRpm, rpm));
  const frac = clamped / maxRpm;
  // Sweep from -130deg to +130deg
  const startDeg = -130;
  const endDeg = 130;
  const needleDeg = startDeg + frac * (endDeg - startDeg);
  const isRedline = rpm >= 6500;

  const polar = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: 100 + Math.cos(rad) * r, y: 100 + Math.sin(rad) * r };
  };

  const arcPath = (fromDeg: number, toDeg: number, r: number) => {
    const p1 = polar(fromDeg, r);
    const p2 = polar(toDeg, r);
    const largeArc = toDeg - fromDeg > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y}`;
  };

  const redlineStartDeg = startDeg + (6500 / maxRpm) * (endDeg - startDeg);

  return (
    <div className="relative flex flex-col items-center">
      <svg viewBox="0 0 200 156" className="w-full max-w-[230px] overflow-visible">
        <defs>
          <linearGradient id="rpmActiveGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="65%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#EF4444" />
          </linearGradient>
        </defs>

        {/* Track arc */}
        <path
          d={arcPath(startDeg, endDeg, 76)}
          fill="none"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth="10"
          strokeLinecap="round"
        />

        {/* Redline zone */}
        <path
          d={arcPath(redlineStartDeg, endDeg, 76)}
          fill="none"
          stroke="rgba(239, 68, 68, 0.45)"
          strokeWidth="10"
          strokeLinecap="round"
        />

        {/* Active RPM arc */}
        {frac > 0.01 && (
          <path
            d={arcPath(startDeg, needleDeg, 76)}
            fill="none"
            stroke="url(#rpmActiveGrad)"
            strokeWidth="10"
            strokeLinecap="round"
          />
        )}

        {/* Major tick marks & labels (0..8) */}
        {Array.from({ length: 9 }).map((_, idx) => {
          const deg = startDeg + (idx / 8) * (endDeg - startDeg);
          const pOut = polar(deg, 67);
          const pIn = polar(deg, 58);
          const pTxt = polar(deg, 47);
          const red = idx >= 7;
          return (
            <g key={idx}>
              <line
                x1={pIn.x}
                y1={pIn.y}
                x2={pOut.x}
                y2={pOut.y}
                stroke={red ? '#EF4444' : 'rgba(203, 213, 225, 0.65)'}
                strokeWidth="2"
              />
              <text
                x={pTxt.x}
                y={pTxt.y + 3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={red ? '#F87171' : '#94A3B8'}
                className="font-mono-num"
              >
                {idx}
              </text>
            </g>
          );
        })}

        {/* Sweeping needle */}
        <g transform={`translate(100, 100) rotate(${needleDeg})`}>
          <line
            x1="0"
            y1="12"
            x2="0"
            y2="-64"
            stroke={isRedline ? '#EF4444' : '#F8FAFC'}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="0" cy="0" r="6.5" fill="#1E293B" stroke="#F59E0B" strokeWidth="2.2" />
        </g>

        {/* Center digital RPM readout */}
        <text
          x="100"
          y="128"
          textAnchor="middle"
          fontSize="24"
          fontWeight="800"
          fill={isRedline ? '#F87171' : '#F8FAFC'}
          className="font-mono-num"
        >
          {Math.round(rpm)}
        </text>
        <text
          x="100"
          y="143"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="600"
          fill="#94A3B8"
          className="font-mono-num"
        >
          RPM ×1000 · 油门 {Math.round(throttle * 100)}%
        </text>
      </svg>

      {peakRpm > 0 && (
        <div className="text-[11px] font-mono-num text-amber-400/90 -mt-1">
          历史峰值: {Math.round(peakRpm)} RPM
        </div>
      )}
    </div>
  );
};

export const EngineGame: React.FC<EngineGameProps> = ({ onStatsChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [viewMode, setViewMode] = useState<EngineViewMode>('single');
  const [timeScale, setTimeScale] = useState<number>(1);
  const [paused, setPaused] = useState<boolean>(false);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [engineSoundOn, setEngineSoundOn] = useState<boolean>(true);
  const [motoBrand, setMotoBrand] = useState<MotoBrandId>('kawasaki');
  const [pedalPressed, setPedalPressed] = useState<boolean>(false);
  const [cruiseThrottle, setCruiseThrottle] = useState<number>(0);
  const [throttleSensitivity, setThrottleSensitivity] = useState<number>(() =>
    loadThrottleSensitivity()
  );

  // Physics mutable ref for 60fps smooth loop without React re-render jitter
  const simRef = useRef({
    crankDeg: 28,
    rpm: 850,
    throttle: 0,
    blipBoost: 0,
    pedalHeld: false,
    cruiseThrottle: 0,
    throttleSensitivity: loadThrottleSensitivity(),
    timeScale: 1,
    paused: false,
    viewMode: 'single' as EngineViewMode,
    showLabels: true,
    particles: [] as GasParticle[],
    totalCycles: loadEngineStats().totalCycles,
    peakRpm: loadEngineStats().peakRpm,
    lastSparkCycle: -1,
    lastSavedPeak: loadEngineStats().peakRpm,
  });

  const [telemetry, setTelemetry] = useState<EngineTelemetry>(() => ({
    rpm: 850,
    throttle: 0,
    crankDeg: 28,
    stroke: 'intake',
    pressureBar: 0.7,
    tempC: 80,
    horsepower: 8,
    torqueNm: 65,
    intakeLift: 0.4,
    exhaustLift: 0,
    sparkActive: false,
    totalCycles: simRef.current.totalCycles,
    peakRpm: simRef.current.peakRpm,
  }));

  // Sync React settings into simRef
  useEffect(() => {
    simRef.current.viewMode = viewMode;
  }, [viewMode]);

  useEffect(() => {
    simRef.current.timeScale = timeScale;
  }, [timeScale]);

  useEffect(() => {
    simRef.current.paused = paused;
  }, [paused]);

  useEffect(() => {
    simRef.current.showLabels = showLabels;
  }, [showLabels]);

  useEffect(() => {
    simRef.current.cruiseThrottle = cruiseThrottle;
  }, [cruiseThrottle]);

  useEffect(() => {
    simRef.current.throttleSensitivity = throttleSensitivity;
    try {
      localStorage.setItem(THROTTLE_SENS_KEY, String(throttleSensitivity));
    } catch {
      // ignore storage errors
    }
  }, [throttleSensitivity]);

  useEffect(() => {
    engineAudio.setEnabled(engineSoundOn);
  }, [engineSoundOn]);

  useEffect(() => {
    engineAudio.setBrand(motoBrand);
  }, [motoBrand]);

  const selectBrand = useCallback((brand: MotoBrandId) => {
    setMotoBrand(brand);
    engineAudio.startOnGesture();
    engineAudio.setBrand(brand);
  }, []);

  // Throttle interaction helpers: works for both quick click/tap AND press-and-hold
  const pressThrottle = useCallback(() => {
    engineAudio.startOnGesture();
    simRef.current.pedalHeld = true;
    // Scale quick-tap blip boost by throttle sensitivity so low feels gentle & high snaps aggressively
    const sens = simRef.current.throttleSensitivity;
    const blipAdd = Math.min(1, 0.18 + 0.54 * sens);
    simRef.current.blipBoost = Math.min(1, simRef.current.blipBoost + blipAdd);
    if (simRef.current.paused) {
      setPaused(false);
    }
    setPedalPressed(true);
  }, []);

  const releaseThrottle = useCallback(() => {
    simRef.current.pedalHeld = false;
    setPedalPressed(false);
  }, []);

  // Keyboard support: Space / ArrowUp / W to floor the throttle!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat) {
          pressThrottle();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        releaseThrottle();
      }
    };
    const onBlur = () => releaseThrottle();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [pressThrottle, releaseThrottle]);

  // Cleanup engine audio on unmount
  useEffect(() => {
    return () => {
      engineAudio.stop();
      saveEngineStats({
        peakRpm: Math.round(simRef.current.peakRpm),
        totalCycles: simRef.current.totalCycles,
      });
    };
  }, []);

  // Main 60fps animation & physics loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const s = simRef.current;

      // Decay quick-click rev blip smoothly
      const sens = s.throttleSensitivity;
      if (s.blipBoost > 0) {
        const decayRate = sens < 0.7 ? 0.95 : 1.15;
        s.blipBoost = Math.max(0, s.blipBoost - dt * decayRate);
      }

      // Target throttle = max(held pedal, quick-click blip, cruise slider)
      const targetThrottle = s.pedalHeld
        ? 1.0
        : Math.max(s.blipBoost, s.cruiseThrottle);

      // Smooth throttle valve actuator response scaled by user sensitivity
      const throttleLerp = targetThrottle > s.throttle ? 4.5 + 9.5 * sens : 6.5;
      s.throttle += (targetThrottle - s.throttle) * Math.min(1, dt * throttleLerp);

      if (!s.paused) {
        // Realistic engine RPM dynamics: idle ~850 RPM, redline ~7850 RPM with rev-limiter bounce!
        const idleRpm = 850;
        const maxRpm = 7850;
        const targetRpm = idleRpm + s.throttle * (maxRpm - idleRpm);

        // Faster rev-up under throttle (scaled by sensitivity), realistic engine braking deceleration off throttle
        const accelRate =
          targetRpm > s.rpm ? (1.4 + 2.4 * sens) + s.throttle * (1.2 + 1.2 * sens) : 1.75;
        s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * accelRate);

        // Soft rev limiter bounce near 7800 RPM when floored
        if (s.rpm > 7720 && s.throttle > 0.9) {
          s.rpm -= 160 * Math.abs(Math.sin(now * 0.045));
        }

        // Advance crankshaft angle: RPM revolutions/min => (RPM / 60) * 360 deg/s = RPM * 6 deg/s
        // Apply visual scaling so real-time 1x feels super dynamic yet visually readable!
        // At 850 RPM: ~260 deg/s (~0.72 rev/s); at 7800 RPM: ~2400 deg/s (~6.6 rev/s, visibly blazing fast!)
        const visualDegPerSec = s.rpm * 0.31 * s.timeScale;
        const prevCycleIdx = Math.floor(s.crankDeg / 720);
        s.crankDeg += visualDegPerSec * dt;
        const nextCycleIdx = Math.floor(s.crankDeg / 720);

        if (nextCycleIdx > prevCycleIdx) {
          s.totalCycles += nextCycleIdx - prevCycleIdx;
        }

        const normDeg = normalizeCycleDeg(s.crankDeg);

        // Trigger audible ignition pop in slow-motion mode when spark fires at 360°
        if (s.timeScale < 0.25 && normDeg >= 355 && normDeg <= 375 && s.lastSparkCycle !== nextCycleIdx) {
          s.lastSparkCycle = nextCycleIdx;
          engineAudio.triggerSparkPop(0.55 + s.throttle * 0.45);
        }

        if (s.rpm > s.peakRpm) {
          s.peakRpm = s.rpm;
          if (s.peakRpm - s.lastSavedPeak >= 150) {
            s.lastSavedPeak = s.peakRpm;
            const updated = {
              peakRpm: Math.round(s.peakRpm),
              totalCycles: s.totalCycles,
            };
            saveEngineStats(updated);
            onStatsChange?.(updated);
          }
        }

        // Step cylinder gas particles
        if (s.viewMode === 'single') {
          stepGasParticles(s.particles, normDeg, s.throttle, s.rpm, dt * Math.max(0.25, s.timeScale));
        }
      }

      // Update Web Audio engine synth
      engineAudio.update(s.rpm, s.throttle, s.timeScale, s.viewMode === 'inline4', s.paused);

      // Render canvas
      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (canvas && stage) {
        const rect = stage.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(320, Math.floor(rect.width));
        const cssH = Math.max(360, Math.floor(rect.height));

        if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
          canvas.width = Math.floor(cssW * dpr);
          canvas.height = Math.floor(cssH * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderEngineCanvas({
            ctx,
            width: cssW,
            height: cssH,
            crankDeg: s.crankDeg,
            rpm: s.rpm,
            throttle: s.throttle,
            viewMode: s.viewMode,
            showLabels: s.showLabels,
            particles: s.particles,
            timeSec: now / 1000,
          });
          ctx.restore();
        }
      }

      // Throttled React telemetry sync (~20Hz) for crisp readouts without layout thrash
      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.05) {
        uiSyncAccum = 0;
        const normDeg = normalizeCycleDeg(s.crankDeg);
        const thermo = getCylinderThermodynamics(normDeg, s.throttle);
        const torqueBase = (s.viewMode === 'inline4' ? 210 : 62) * (0.35 + s.throttle * 0.65);
        // Torque curve peaks around 4500 RPM
        const rpmFactor = 1 - Math.pow((s.rpm - 4600) / 5200, 2) * 0.35;
        const torqueNm = Math.max(12, torqueBase * rpmFactor);
        const horsepower = (torqueNm * s.rpm) / 7127;

        setTelemetry({
          rpm: s.rpm,
          throttle: s.throttle,
          crankDeg: normDeg,
          stroke: getStrokeFromDeg(normDeg),
          pressureBar: thermo.pressureBar,
          tempC: thermo.tempC,
          horsepower,
          torqueNm,
          intakeLift: getIntakeValveLift(normDeg),
          exhaustLift: getExhaustValveLift(normDeg),
          sparkActive: thermo.sparkIntensity > 0.1,
          totalCycles: s.totalCycles,
          peakRpm: s.peakRpm,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onStatsChange]);

  const jumpToStroke = (midDeg: number) => {
    simRef.current.crankDeg = midDeg;
    setPaused(true);
  };

  const handleScrubAngle = (val: number) => {
    simRef.current.crankDeg = val;
    setPaused(true);
  };

  const handleReset = () => {
    simRef.current.crankDeg = 28;
    simRef.current.rpm = 850;
    simRef.current.throttle = 0;
    simRef.current.blipBoost = 0;
    simRef.current.particles = [];
    setCruiseThrottle(0);
    setTimeScale(1);
    setPaused(false);
  };

  const activeStrokeInfo = STROKE_INFO_MAP[telemetry.stroke];
  const activeBrandSpec = MOTO_BRANDS.find((b) => b.id === motoBrand) ?? MOTO_BRANDS[1];

  return (
    <div className="flex flex-col gap-3 w-full max-w-[1440px] mx-auto pb-4">
      {/* Top Engineering Control Strip */}
      <div className="obsidian-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold text-slate-50 leading-tight">
              四冲程发动机气缸原理实验室
            </h1>
            <p className="text-xs text-slate-400">
              踩下右侧油门踏板或按住空格键，观察节气门、配气凸轮与活塞曲轴联动加速
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Cylinder layout switcher */}
          <div className="inline-flex rounded-xl bg-slate-900/80 border border-white/10 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors inline-flex items-center gap-1.5 ${
                viewMode === 'single'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              单缸透视
            </button>
            <button
              type="button"
              onClick={() => setViewMode('inline4')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors inline-flex items-center gap-1.5 ${
                viewMode === 'inline4'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              直列四缸
            </button>
          </div>

          {/* Speed presets */}
          <div className="inline-flex rounded-xl bg-slate-900/80 border border-white/10 p-0.5 text-xs">
            {SPEED_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => {
                  setTimeScale(preset.value);
                  setPaused(false);
                }}
                className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                  timeScale === preset.value && !paused
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Pause / Play */}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            {paused ? '继续' : '暂停'}
          </button>

          {/* Toggle Labels */}
          {viewMode === 'single' && (
            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                showLabels
                  ? 'bg-sky-500/15 border-sky-400/30 text-sky-300'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              标注
            </button>
          )}

          {/* Engine Audio Toggle */}
          <button
            type="button"
            onClick={() => {
              engineAudio.startOnGesture();
              setEngineSoundOn((v) => !v);
            }}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              engineSoundOn
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-slate-200'
            }`}
          >
            {engineSoundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            声浪
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="重置怠速"
            className="p-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-slate-300 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Brand Exhaust Sound Selector Strip (Motorcycles + Heavy Trucks) */}
      <div className="obsidian-glass rounded-2xl px-3.5 py-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold text-slate-100 shrink-0">真实引擎声浪</span>
            <span className="hidden sm:inline text-slate-400 truncate">
              · {activeBrandSpec.brandEn} {activeBrandSpec.model} ({activeBrandSpec.engineTag})
            </span>
          </div>
          <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
            {activeBrandSpec.category === 'truck' ? '重卡柴油模式' : '摩托车模式'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-2">
          {/* Motorcycles */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-0.5">
              摩托
            </span>
            {MOTO_BRANDS.filter((b) => b.category === 'moto').map((b) => {
              const selected = motoBrand === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => selectBrand(b.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    selected
                      ? 'text-white shadow-sm'
                      : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-slate-100 hover:border-white/25'
                  }`}
                  style={
                    selected
                      ? {
                          backgroundColor: `${b.color}28`,
                          borderColor: `${b.color}AA`,
                          boxShadow: `0 0 14px ${b.color}33`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: b.color }}
                  />
                  <span>{b.brandCn}</span>
                  <span className="text-[10px] font-mono-num opacity-75 hidden md:inline">
                    {b.model}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:block h-4 w-px bg-white/10 mx-0.5" aria-hidden="true" />

          {/* Heavy Trucks */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-400/80 mr-0.5">
              重卡
            </span>
            {MOTO_BRANDS.filter((b) => b.category === 'truck').map((b) => {
              const selected = motoBrand === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => selectBrand(b.id)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    selected
                      ? 'text-white shadow-sm'
                      : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-slate-100 hover:border-white/25'
                  }`}
                  style={
                    selected
                      ? {
                          backgroundColor: `${b.color}28`,
                          borderColor: `${b.color}AA`,
                          boxShadow: `0 0 14px ${b.color}33`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: b.color }}
                  />
                  <span>{b.brandCn}</span>
                  <span className="text-[10px] font-mono-num opacity-75 hidden md:inline">
                    {b.model}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split Stage: Cutaway Canvas + Throttle & Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Left/Center Live Engine Cutaway Stage */}
        <div className="lg:col-span-8 obsidian-stage rounded-2xl p-3 flex flex-col gap-2.5 relative overflow-hidden">
          {/* Live Stroke Floating HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                style={{
                  color: activeStrokeInfo.color,
                  backgroundColor: activeStrokeInfo.bgGlow,
                  borderColor: `${activeStrokeInfo.color}66`,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: activeStrokeInfo.color }}
                />
                {viewMode === 'single' ? activeStrokeInfo.name : '1-3-4-2 连续做功'}
                <span className="font-mono-num opacity-80">
                  {viewMode === 'single' ? activeStrokeInfo.english : 'INLINE-4'}
                </span>
              </span>

              {telemetry.sparkActive && viewMode === 'single' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-bold">
                  <Zap className="w-3.5 h-3.5 text-yellow-300" />
                  火花塞点火!
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs font-mono-num text-slate-400">
              <span>
                曲轴转角 <strong className="text-slate-100">{Math.round(telemetry.crankDeg)}°</strong> / 720°
              </span>
              <span className="hidden sm:inline">
                累计循环 <strong className="text-emerald-400">{telemetry.totalCycles}</strong>
              </span>
            </div>
          </div>

          {/* Canvas Container */}
          <div
            ref={stageRef}
            className="w-full h-[410px] sm:h-[490px] rounded-xl obsidian-well relative overflow-hidden"
          >
            <canvas ref={canvasRef} className="w-full h-full block" />
          </div>

          {/* Interactive Crank Angle Scrubber (Inspect any degree of the 720° cycle) */}
          <div className="px-2 pt-0.5 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs">
            <span className="text-slate-400 whitespace-nowrap font-medium">
              曲轴转角滑块 (拖动拆解四冲程):
            </span>
            <input
              type="range"
              min={0}
              max={719}
              step={1}
              value={Math.round(telemetry.crankDeg)}
              onChange={(e) => handleScrubAngle(Number(e.target.value))}
              className="flex-1 accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
            <span className="font-mono-num text-amber-300 w-12 text-right shrink-0">
              {Math.round(telemetry.crankDeg)}°
            </span>
          </div>
        </div>

        {/* Right Column: Throttle Pedal, Tachometer & 4-Stroke Principle Inspector */}
        <div className="lg:col-span-4 flex flex-col gap-3.5">
          {/* Interactive Throttle Pedal + Tachometer Card */}
          <div className="obsidian-glass rounded-2xl p-4 flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-3 items-center">
              {/* Circular Tachometer */}
              <TachometerGauge
                rpm={telemetry.rpm}
                throttle={telemetry.throttle}
                peakRpm={telemetry.peakRpm}
              />

              {/* Big Tactile Accelerator Pedal */}
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onPointerDown={pressThrottle}
                  onPointerUp={releaseThrottle}
                  onPointerLeave={releaseThrottle}
                  onPointerCancel={releaseThrottle}
                  className={`relative w-full max-w-[148px] h-[154px] rounded-2xl border-2 transition-all duration-100 select-none touch-none flex flex-col items-center justify-between py-3.5 px-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    pedalPressed
                      ? 'translate-y-1.5 scale-[0.97] bg-gradient-to-b from-amber-500/35 via-orange-600/30 to-red-600/35 border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.45),inset_0_4px_12px_rgba(0,0,0,0.5)]'
                      : 'bg-gradient-to-b from-slate-700/80 via-slate-800/90 to-slate-900 border-slate-500/60 hover:border-amber-400/70 shadow-[0_8px_0_#0f172a,0_14px_24px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <span className="text-[11px] font-mono-num font-bold tracking-wider text-amber-300 uppercase">
                    THROTTLE
                  </span>

                  {/* Metallic sports pedal grip slots */}
                  <div className="w-full flex flex-col gap-1.5 px-2">
                    {[0, 1, 2, 3].map((row) => (
                      <div
                        key={row}
                        className={`h-2 rounded-full transition-colors ${
                          pedalPressed
                            ? 'bg-amber-300/70 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                            : 'bg-slate-950/70 border border-slate-600/50'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="text-center">
                    <div className="text-sm font-bold text-white">
                      {pedalPressed ? '全速轰油中!' : '点击 / 长按油门'}
                    </div>
                    <div className="text-[10px] text-slate-300/80 mt-0.5">
                      或按住 空格键 / W
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Cruise / Hold Throttle Slider */}
            <div className="obsidian-well rounded-xl px-3 py-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">定速油门滑块 (松手保持转速)</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {Math.round(cruiseThrottle * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={cruiseThrottle}
                onChange={(e) => {
                  engineAudio.startOnGesture();
                  setCruiseThrottle(Number(e.target.value));
                  if (paused) setPaused(false);
                }}
                className="w-full accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
              />
            </div>

            {/* W / Throttle Sensitivity Control */}
            <div className="obsidian-well rounded-xl px-3 py-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">W / 油门灵敏度</span>
                <div className="flex items-center gap-1.5">
                  {[
                    { label: '柔和', val: 0.4 },
                    { label: '标准', val: 1.0 },
                    { label: '暴躁', val: 2.0 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setThrottleSensitivity(p.val)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                        Math.abs(throttleSensitivity - p.val) < 0.05
                          ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-white/5'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <span className="font-mono-num font-bold text-sky-300 w-9 text-right">
                    {throttleSensitivity.toFixed(1)}×
                  </span>
                </div>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.1}
                value={throttleSensitivity}
                onChange={(e) => setThrottleSensitivity(Number(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
              />
            </div>

            {/* Live Mechanical Telemetry Metrics */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="obsidian-well rounded-xl py-2 px-1.5">
                <div className="text-[10px] text-slate-400">缸内压力</div>
                <div className="font-mono-num text-sm font-bold text-sky-300 mt-0.5">
                  {telemetry.pressureBar.toFixed(1)} <span className="text-[10px] font-normal">bar</span>
                </div>
              </div>
              <div className="obsidian-well rounded-xl py-2 px-1.5">
                <div className="text-[10px] text-slate-400">燃烧室温度</div>
                <div className="font-mono-num text-sm font-bold text-orange-300 mt-0.5">
                  {Math.round(telemetry.tempC)} <span className="text-[10px] font-normal">°C</span>
                </div>
              </div>
              <div className="obsidian-well rounded-xl py-2 px-1.5">
                <div className="text-[10px] text-slate-400">实时输出功率</div>
                <div className="font-mono-num text-sm font-bold text-emerald-300 mt-0.5">
                  {Math.round(telemetry.horsepower)} <span className="text-[10px] font-normal">PS</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Stroke Principle Interactive Breakdown */}
          <div className="obsidian-glass rounded-2xl p-4 flex-1 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">四冲程循环原理</h2>
              <span className="text-[11px] text-slate-400">点击冲程可定格观察</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {STROKE_ORDER.map((item) => {
                const info = STROKE_INFO_MAP[item.id];
                const isActive = telemetry.stroke === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToStroke(item.midDeg)}
                    className={`rounded-xl py-2 px-1 text-center border transition-all cursor-pointer ${
                      isActive
                        ? 'scale-[1.03] shadow-sm'
                        : 'bg-slate-900/60 border-white/5 text-slate-400 hover:border-white/20 hover:text-slate-200'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: info.bgGlow,
                            borderColor: `${info.color}99`,
                            color: info.color,
                          }
                        : undefined
                    }
                  >
                    <div className="font-mono-num text-[10px] opacity-75">{item.step}</div>
                    <div className="text-xs font-bold mt-0.5">{item.short}</div>
                  </button>
                );
              })}
            </div>

            {/* Active stroke detailed status */}
            <div className="obsidian-well rounded-xl p-3 flex-1 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className="text-sm font-bold"
                    style={{ color: activeStrokeInfo.color }}
                  >
                    {activeStrokeInfo.name}
                  </span>
                  <span className="text-[11px] font-mono-num text-slate-400">
                    {activeStrokeInfo.angleRange}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  {activeStrokeInfo.summary}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px]">
                <div className="flex items-center justify-between bg-slate-900/70 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-400">进气门</span>
                  <span
                    className={
                      telemetry.intakeLift > 0.08
                        ? 'text-sky-400 font-bold'
                        : 'text-slate-500 font-medium'
                    }
                  >
                    {telemetry.intakeLift > 0.08 ? '开启' : '关闭'}
                  </span>
                </div>
                <div className="flex items-center justify-between bg-slate-900/70 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-400">排气门</span>
                  <span
                    className={
                      telemetry.exhaustLift > 0.08
                        ? 'text-orange-400 font-bold'
                        : 'text-slate-500 font-medium'
                    }
                  >
                    {telemetry.exhaustLift > 0.08 ? '开启' : '关闭'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
