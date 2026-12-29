import { soundFX } from '../../utils/sound';

export type MotoBrandId =
  | 'honda'
  | 'kawasaki'
  | 'z900rs'
  | 'yamaha'
  | 'suzuki'
  | 'vstrom1050'
  | 'ducati'
  | 'scania'
  | 'volvo'
  | 'daf'
  | 'benz'
  | 'man'
  | 'renault';

export type VehicleCategory = 'moto' | 'truck';

export interface MotoBrandSpec {
  id: MotoBrandId;
  category: VehicleCategory;
  brandCn: string;
  brandEn: string;
  model: string;
  engineTag: string;
  color: string;
  idleUrl: string;
  revUrl: string;
  /** Playback rate range [idleRate, maxRate] tuned to each real recording */
  idleRateRange: [number, number];
  revRateRange: [number, number];
  revGainScale: number;
}

export const MOTO_BRANDS: MotoBrandSpec[] = [
  {
    id: 'honda',
    category: 'moto',
    brandCn: '本田',
    brandEn: 'Honda',
    model: 'CB400 VTEC',
    engineTag: '直列四缸 · VTEC 丝滑高转',
    color: '#EF4444',
    idleUrl: '/sounds/engine/honda-idle.wav',
    revUrl: '/sounds/engine/honda-rev.wav',
    idleRateRange: [0.78, 2.55],
    revRateRange: [0.82, 2.45],
    revGainScale: 0.95,
  },
  {
    id: 'kawasaki',
    category: 'moto',
    brandCn: '川崎',
    brandEn: 'Kawasaki',
    model: 'Ninja ZX-6R',
    engineTag: '636cc 四缸 · 绵密仿赛尖啸',
    color: '#22C55E',
    idleUrl: '/sounds/engine/kawasaki-idle.wav',
    revUrl: '/sounds/engine/kawasaki-rev.wav',
    idleRateRange: [0.84, 2.85],
    revRateRange: [0.54, 1.48],
    revGainScale: 1.05,
  },
  {
    id: 'z900rs',
    category: 'moto',
    brandCn: '川崎复古',
    brandEn: 'Kawasaki',
    model: 'Z900RS 原厂',
    engineTag: '948cc 直列四缸 · 复古街车浑厚声浪',
    color: '#10B981',
    idleUrl: '/sounds/engine/z900rs-idle.wav',
    revUrl: '/sounds/engine/z900rs-rev.wav',
    idleRateRange: [0.84, 2.55],
    revRateRange: [0.68, 1.72],
    revGainScale: 1.02,
  },
  {
    id: 'yamaha',
    category: 'moto',
    brandCn: '雅马哈',
    brandEn: 'Yamaha',
    model: 'YZF-R6',
    engineTag: '600cc 高转 · 声浪炸裂',
    color: '#3B82F6',
    idleUrl: '/sounds/engine/yamaha-idle.wav',
    revUrl: '/sounds/engine/yamaha-rev.wav',
    idleRateRange: [0.82, 2.75],
    revRateRange: [0.68, 1.85],
    revGainScale: 1.0,
  },
  {
    id: 'suzuki',
    category: 'moto',
    brandCn: '铃木',
    brandEn: 'Suzuki',
    model: 'Hayabusa 隼',
    engineTag: '1340cc 四缸 · 陆地飞行器咆哮',
    color: '#F59E0B',
    idleUrl: '/sounds/engine/suzuki-idle.wav',
    revUrl: '/sounds/engine/suzuki-rev.wav',
    idleRateRange: [0.85, 2.95],
    revRateRange: [0.72, 2.25],
    revGainScale: 1.05,
  },
  {
    id: 'vstrom1050',
    category: 'moto',
    brandCn: '铃木 ADV',
    brandEn: 'Suzuki',
    model: 'V-Strom 1050DE 原厂',
    engineTag: '90° V型双缸 · 原厂消音排气带哨声',
    color: '#EAB308',
    idleUrl: '/sounds/engine/vstrom1050-idle.wav',
    revUrl: '/sounds/engine/vstrom1050-rev.wav',
    idleRateRange: [0.88, 2.2],
    revRateRange: [0.76, 1.65],
    revGainScale: 0.98,
  },
  {
    id: 'ducati',
    category: 'moto',
    brandCn: '杜卡迪',
    brandEn: 'Ducati',
    model: 'Panigale V4',
    engineTag: 'Desmo V4 · 意式暴躁咆哮',
    color: '#DC2626',
    idleUrl: '/sounds/engine/ducati-idle.wav',
    revUrl: '/sounds/engine/ducati-rev.wav',
    idleRateRange: [0.82, 2.65],
    revRateRange: [0.52, 1.38],
    revGainScale: 1.0,
  },
  {
    id: 'scania',
    category: 'truck',
    brandCn: '斯堪尼亚',
    brandEn: 'Scania',
    model: 'NextGen R440',
    engineTag: 'DC13 12.7L 柴油重卡 · 欧卡外录',
    color: '#0EA5E9',
    idleUrl: '/sounds/engine/scania-idle.wav',
    revUrl: '/sounds/engine/scania-rev.wav',
    idleRateRange: [0.88, 1.65],
    revRateRange: [0.72, 1.38],
    revGainScale: 1.05,
  },
  {
    id: 'volvo',
    category: 'truck',
    brandCn: '沃尔沃',
    brandEn: 'Volvo',
    model: 'FH13 460',
    engineTag: 'D13 12.8L 直列六缸柴油 · 欧卡外录',
    color: '#38BDF8',
    idleUrl: '/sounds/engine/volvo-idle.wav',
    revUrl: '/sounds/engine/volvo-rev.wav',
    idleRateRange: [0.88, 1.62],
    revRateRange: [0.72, 1.35],
    revGainScale: 1.05,
  },
  {
    id: 'daf',
    category: 'truck',
    brandCn: '达夫',
    brandEn: 'DAF',
    model: 'XF 105.510',
    engineTag: 'Paccar MX-13 12.9L 柴油 · 欧卡外录',
    color: '#FB923C',
    idleUrl: '/sounds/engine/daf-idle.wav',
    revUrl: '/sounds/engine/daf-rev.wav',
    idleRateRange: [0.88, 1.62],
    revRateRange: [0.72, 1.35],
    revGainScale: 1.05,
  },
  {
    id: 'benz',
    category: 'truck',
    brandCn: '奔驰',
    brandEn: 'Mercedes-Benz',
    model: 'Actros 1855 V8',
    engineTag: 'OM502LA 15.9L V8 柴油 · 欧卡外录',
    color: '#94A3B8',
    idleUrl: '/sounds/engine/benz-idle.wav',
    revUrl: '/sounds/engine/benz-rev.wav',
    idleRateRange: [0.88, 1.65],
    revRateRange: [0.72, 1.38],
    revGainScale: 1.05,
  },
  {
    id: 'man',
    category: 'truck',
    brandCn: '曼恩',
    brandEn: 'MAN',
    model: 'TGX 680 V8',
    engineTag: 'D2868 16.2L V8 柴油 · 欧卡外录',
    color: '#E11D48',
    idleUrl: '/sounds/engine/man-idle.wav',
    revUrl: '/sounds/engine/man-rev.wav',
    idleRateRange: [0.88, 1.65],
    revRateRange: [0.72, 1.38],
    revGainScale: 1.05,
  },
  {
    id: 'renault',
    category: 'truck',
    brandCn: '雷诺',
    brandEn: 'Renault',
    model: 'Range T 460',
    engineTag: 'DTI 11 10.8L 直列六缸柴油 · 欧卡外录',
    color: '#FACC15',
    idleUrl: '/sounds/engine/renault-idle.wav',
    revUrl: '/sounds/engine/renault-rev.wav',
    idleRateRange: [0.88, 1.62],
    revRateRange: [0.72, 1.35],
    revGainScale: 1.05,
  },
];

const BRAND_MAP: Record<MotoBrandId, MotoBrandSpec> = Object.fromEntries(
  MOTO_BRANDS.map((b) => [b.id, b])
) as Record<MotoBrandId, MotoBrandSpec>;

interface BrandBuffers {
  idle: AudioBuffer;
  rev: AudioBuffer;
}

/**
 * Multi-Brand Real Recorded Motorcycle Audio Engine.
 * Loads real WAV exhaust loops per manufacturer (Honda, Kawasaki, Yamaha, Suzuki, Ducati)
 * with seamless RPM pitch tracking, idle-to-rev dual-layer crossfade, and redline limiter cut.
 */
class EngineAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private throttleFilter: BiquadFilterNode | null = null;

  private bufferCache: Partial<Record<MotoBrandId, BrandBuffers>> = {};
  private loadingBrands = new Set<MotoBrandId>();

  private activeBrand: MotoBrandId = 'kawasaki';
  private playingBrand: MotoBrandId | null = null;

  private idleSrc: AudioBufferSourceNode | null = null;
  private idleGain: GainNode | null = null;
  private revSrc: AudioBufferSourceNode | null = null;
  private revGain: GainNode | null = null;

  private running = false;
  private enabled = true;
  private wantsStart = false;

  private ensureContext(): AudioContext | null {
    if (soundFX.muted || !this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.masterGain || !this.throttleFilter) {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 12;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.08;
      comp.connect(this.ctx.destination);

      const masterGain = this.ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(comp);

      const throttleFilter = this.ctx.createBiquadFilter();
      throttleFilter.type = 'lowpass';
      throttleFilter.frequency.value = 1800;
      throttleFilter.Q.value = 0.7;
      throttleFilter.connect(masterGain);

      this.masterGain = masterGain;
      this.throttleFilter = throttleFilter;
    }
    return this.ctx;
  }

  private async loadBrand(ctx: AudioContext, brand: MotoBrandId) {
    if (this.bufferCache[brand] || this.loadingBrands.has(brand)) return;
    this.loadingBrands.add(brand);
    const spec = BRAND_MAP[brand];
    try {
      const [idleRes, revRes] = await Promise.all([fetch(spec.idleUrl), fetch(spec.revUrl)]);
      if (!idleRes.ok || !revRes.ok) return;
      const [idleArr, revArr] = await Promise.all([idleRes.arrayBuffer(), revRes.arrayBuffer()]);
      const [idleBuf, revBuf] = await Promise.all([
        ctx.decodeAudioData(idleArr),
        ctx.decodeAudioData(revArr),
      ]);
      this.bufferCache[brand] = { idle: idleBuf, rev: revBuf };
      if (this.wantsStart && this.activeBrand === brand) {
        this.attachBrandLoops(ctx, brand);
      }
    } catch {
      // ignore fetch/decode errors
    } finally {
      this.loadingBrands.delete(brand);
    }
  }

  private stopCurrentSources() {
    try {
      this.idleSrc?.stop();
      this.revSrc?.stop();
    } catch {
      // ignore
    }
    this.idleSrc?.disconnect();
    this.revSrc?.disconnect();
    this.idleGain?.disconnect();
    this.revGain?.disconnect();
    this.idleSrc = null;
    this.revSrc = null;
    this.idleGain = null;
    this.revGain = null;
    this.running = false;
    this.playingBrand = null;
  }

  private attachBrandLoops(ctx: AudioContext, brand: MotoBrandId) {
    const bufs = this.bufferCache[brand];
    if (!bufs || !this.throttleFilter) return;
    if (this.running && this.playingBrand === brand) return;

    this.stopCurrentSources();

    const idleSrc = ctx.createBufferSource();
    idleSrc.buffer = bufs.idle;
    idleSrc.loop = true;
    const idleGain = ctx.createGain();
    idleGain.gain.value = 0.85;
    idleSrc.connect(idleGain);
    idleGain.connect(this.throttleFilter);

    const revSrc = ctx.createBufferSource();
    revSrc.buffer = bufs.rev;
    revSrc.loop = true;
    const revGain = ctx.createGain();
    revGain.gain.value = 0.0;
    revSrc.connect(revGain);
    revGain.connect(this.throttleFilter);

    idleSrc.start();
    revSrc.start();

    this.idleSrc = idleSrc;
    this.idleGain = idleGain;
    this.revSrc = revSrc;
    this.revGain = revGain;
    this.playingBrand = brand;
    this.running = true;
  }

  setBrand(brand: MotoBrandId) {
    this.activeBrand = brand;
    if (!this.wantsStart) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.bufferCache[brand]) {
      this.attachBrandLoops(ctx, brand);
    } else {
      this.loadBrand(ctx, brand);
    }
  }

  setEnabled(val: boolean) {
    this.enabled = val;
    if (!val && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  startOnGesture() {
    this.wantsStart = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.bufferCache[this.activeBrand]) {
      this.attachBrandLoops(ctx, this.activeBrand);
    } else {
      this.loadBrand(ctx, this.activeBrand);
    }
  }

  update(rpm: number, throttle: number, timeScale: number, _isInline4: boolean, paused: boolean) {
    if (soundFX.muted || !this.enabled || paused || timeScale < 0.25) {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
      return;
    }

    if (this.wantsStart && this.ctx && this.playingBrand !== this.activeBrand) {
      if (this.bufferCache[this.activeBrand]) {
        this.attachBrandLoops(this.ctx, this.activeBrand);
      } else {
        this.loadBrand(this.ctx, this.activeBrand);
      }
    }

    if (
      !this.running ||
      !this.ctx ||
      !this.masterGain ||
      !this.throttleFilter ||
      !this.idleSrc ||
      !this.idleGain ||
      !this.revSrc ||
      !this.revGain
    ) {
      return;
    }

    const spec = BRAND_MAP[this.activeBrand];
    const now = this.ctx.currentTime;
    const rpmNorm = Math.min(1, Math.max(0, (rpm - 850) / 7000));

    const [idleMin, idleMax] = spec.idleRateRange;
    const [revMin, revMax] = spec.revRateRange;

    const idleRate = Math.max(0.45, (idleMin + Math.pow(rpmNorm, 0.9) * (idleMax - idleMin)) * timeScale);
    const revRate = Math.max(0.42, (revMin + rpmNorm * (revMax - revMin)) * timeScale);

    this.idleSrc.playbackRate.setTargetAtTime(idleRate, now, 0.03);
    this.revSrc.playbackRate.setTargetAtTime(revRate, now, 0.03);

    // Smooth crossfade from idle recording into high-RPM rev recording
    const revBlend = Math.min(1, Math.max(0, (rpmNorm - 0.16) * 1.12 + throttle * 0.28));
    const idleMix = Math.cos(revBlend * Math.PI * 0.45) * 0.95;
    const revMix = Math.sin(revBlend * Math.PI * 0.5) * spec.revGainScale;

    this.idleGain.gain.setTargetAtTime(idleMix, now, 0.05);
    this.revGain.gain.setTargetAtTime(revMix, now, 0.05);

    const cutoff = 1150 + throttle * 5200 + rpmNorm * 4400;
    this.throttleFilter.frequency.setTargetAtTime(cutoff, now, 0.045);

    // Redline ignition-cut rev-limiter stutter
    let limiterCut = 1.0;
    if (rpm > 7640 && throttle > 0.85) {
      limiterCut = Math.sin(now * 92) > -0.15 ? 1.0 : 0.16;
    }

    const vol = (0.34 + rpmNorm * 0.25 + throttle * 0.24) * limiterCut;
    this.masterGain.gain.setTargetAtTime(vol, now, 0.03);
  }

  /** Plays a short authentic exhaust thump slice from the selected brand during slow-motion ignition */
  triggerSparkPop(intensity = 0.7) {
    if (soundFX.muted || !this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bufs = this.bufferCache[this.activeBrand];
    if (!bufs) {
      this.loadBrand(ctx, this.activeBrand);
      return;
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = bufs.idle;
    src.playbackRate.setValueAtTime(0.68, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 1.1, 0.24);
  }

  stop() {
    this.wantsStart = false;
    this.stopCurrentSources();
  }
}

export const engineAudio = new EngineAudioSynth();
