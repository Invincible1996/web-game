import { soundFX } from '../../utils/sound';

type EngineSampleKey = 'singleIdle' | 'inline4Idle' | 'inline4Rev';

const SAMPLE_URLS: Record<EngineSampleKey, string> = {
  singleIdle: '/sounds/engine/moto-single-idle.wav',
  inline4Idle: '/sounds/engine/moto-inline4-idle.wav',
  inline4Rev: '/sounds/engine/moto-inline4-rev.wav',
};

/**
 * Sample-Based Real Motorcycle Engine Audio Engine.
 *
 * Uses real recorded motorcycle exhaust loops (Suzuki SV650 & Kawasaki ZX-6R, CC BY 3.0)
 * with dynamic RPM playbackRate pitch-tracking, idle-to-high-RPM dual-layer crossfading,
 * throttle-coupled lowpass filter opening, and redline rev-limiter stutter.
 */
class EngineAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private throttleFilter: BiquadFilterNode | null = null;

  private buffers: Partial<Record<EngineSampleKey, AudioBuffer>> = {};
  private loading = false;
  private loaded = false;

  // Looping sample sources & crossfade gains
  private singleIdleSrc: AudioBufferSourceNode | null = null;
  private singleIdleGain: GainNode | null = null;
  private inline4IdleSrc: AudioBufferSourceNode | null = null;
  private inline4IdleGain: GainNode | null = null;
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
    return this.ctx;
  }

  private async loadSamples(ctx: AudioContext) {
    if (this.loaded || this.loading) return;
    this.loading = true;
    try {
      const entries = Object.entries(SAMPLE_URLS) as [EngineSampleKey, string][];
      await Promise.all(
        entries.map(async ([key, url]) => {
          if (this.buffers[key]) return;
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.buffers[key] = await ctx.decodeAudioData(arr);
        })
      );
      this.loaded = Boolean(
        this.buffers.singleIdle && this.buffers.inline4Idle && this.buffers.inline4Rev
      );
      if (this.loaded && this.wantsStart && !this.running) {
        this.startLoops(ctx);
      }
    } catch {
      // ignore network/decode errors
    } finally {
      this.loading = false;
    }
  }

  private startLoops(ctx: AudioContext) {
    if (this.running || !this.loaded) return;
    const singleBuf = this.buffers.singleIdle;
    const inline4Buf = this.buffers.inline4Idle;
    const revBuf = this.buffers.inline4Rev;
    if (!singleBuf || !inline4Buf || !revBuf) return;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.08;
    comp.connect(ctx.destination);

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(comp);

    // Warm lowpass that opens up wide when throttle is pressed
    const throttleFilter = ctx.createBiquadFilter();
    throttleFilter.type = 'lowpass';
    throttleFilter.frequency.value = 1600;
    throttleFilter.Q.value = 0.7;
    throttleFilter.connect(masterGain);

    // Layer 1: Single-cyl / V-Twin deep motorcycle exhaust (Suzuki SV650)
    const singleIdleSrc = ctx.createBufferSource();
    singleIdleSrc.buffer = singleBuf;
    singleIdleSrc.loop = true;
    const singleIdleGain = ctx.createGain();
    singleIdleGain.gain.value = 0.85;
    singleIdleSrc.connect(singleIdleGain);
    singleIdleGain.connect(throttleFilter);

    // Layer 2: Inline-4 sportbike idle exhaust (Kawasaki ZX-6R)
    const inline4IdleSrc = ctx.createBufferSource();
    inline4IdleSrc.buffer = inline4Buf;
    inline4IdleSrc.loop = true;
    const inline4IdleGain = ctx.createGain();
    inline4IdleGain.gain.value = 0.0;
    inline4IdleSrc.connect(inline4IdleGain);
    inline4IdleGain.connect(throttleFilter);

    // Layer 3: High-RPM screaming sportbike exhaust roar (Kawasaki ZX-6R rev)
    const revSrc = ctx.createBufferSource();
    revSrc.buffer = revBuf;
    revSrc.loop = true;
    const revGain = ctx.createGain();
    revGain.gain.value = 0.0;
    revSrc.connect(revGain);
    revGain.connect(throttleFilter);

    singleIdleSrc.start();
    inline4IdleSrc.start();
    revSrc.start();

    this.masterGain = masterGain;
    this.throttleFilter = throttleFilter;
    this.singleIdleSrc = singleIdleSrc;
    this.singleIdleGain = singleIdleGain;
    this.inline4IdleSrc = inline4IdleSrc;
    this.inline4IdleGain = inline4IdleGain;
    this.revSrc = revSrc;
    this.revGain = revGain;
    this.running = true;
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
    if (this.loaded) {
      this.startLoops(ctx);
    } else {
      this.loadSamples(ctx);
    }
  }

  update(rpm: number, throttle: number, timeScale: number, isInline4: boolean, paused: boolean) {
    if (soundFX.muted || !this.enabled || paused || timeScale < 0.25) {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
      return;
    }

    if (this.wantsStart && !this.running && this.ctx && this.loaded) {
      this.startLoops(this.ctx);
    }

    if (
      !this.running ||
      !this.ctx ||
      !this.masterGain ||
      !this.throttleFilter ||
      !this.singleIdleSrc ||
      !this.singleIdleGain ||
      !this.inline4IdleSrc ||
      !this.inline4IdleGain ||
      !this.revSrc ||
      !this.revGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const rpmNorm = Math.min(1, Math.max(0, (rpm - 850) / 7000));

    // Smooth pitch tracking of the real recorded loops
    // Idle samples were recorded around ~1200 RPM, so at 850 RPM rate ~0.82, climbing cleanly to ~2.8-3.0 at redline
    const singleRate = Math.max(0.55, (0.82 + Math.pow(rpmNorm, 0.92) * 2.15) * timeScale);
    const inline4Rate = Math.max(0.55, (0.84 + Math.pow(rpmNorm, 0.9) * 2.05) * timeScale);
    // High-rev roar sample was recorded at mid-high RPM (~5500 RPM), so rate spans 0.52 -> 1.48
    const revRate = Math.max(0.45, (0.52 + rpmNorm * 0.96) * timeScale);

    this.singleIdleSrc.playbackRate.setTargetAtTime(singleRate, now, 0.03);
    this.inline4IdleSrc.playbackRate.setTargetAtTime(inline4Rate, now, 0.03);
    this.revSrc.playbackRate.setTargetAtTime(revRate, now, 0.03);

    // Crossfade between idle sample and high-RPM roar sample as RPM & throttle climb
    const revBlend = Math.min(1, Math.max(0, (rpmNorm - 0.18) * 1.15 + throttle * 0.28));
    const idleMix = Math.cos(revBlend * Math.PI * 0.44);
    const revMix = Math.sin(revBlend * Math.PI * 0.5) * (isInline4 ? 1.05 : 0.78);

    this.singleIdleGain.gain.setTargetAtTime(isInline4 ? 0.0 : idleMix * 0.95, now, 0.05);
    this.inline4IdleGain.gain.setTargetAtTime(isInline4 ? idleMix * 0.95 : 0.0, now, 0.05);
    this.revGain.gain.setTargetAtTime(revMix, now, 0.05);

    // Throttle opening dramatically opens the exhaust tone brightness
    const cutoff = 1150 + throttle * 5200 + rpmNorm * 4200;
    this.throttleFilter.frequency.setTargetAtTime(cutoff, now, 0.045);

    // Redline ignition-cut rev-limiter stutter ("braaap-pap-pap-pap!")
    let limiterCut = 1.0;
    if (rpm > 7640 && throttle > 0.85) {
      limiterCut = Math.sin(now * 92) > -0.15 ? 1.0 : 0.16;
    }

    const vol = (0.34 + rpmNorm * 0.26 + throttle * 0.24) * limiterCut;
    this.masterGain.gain.setTargetAtTime(vol, now, 0.03);
  }

  /** Plays a short authentic exhaust thump slice from the real recording during slow-motion ignition */
  triggerSparkPop(intensity = 0.7) {
    if (soundFX.muted || !this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const buf = this.buffers.singleIdle;
    if (!buf) {
      this.loadSamples(ctx);
      return;
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(0.68, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 1.2, 0.24);
  }

  stop() {
    this.wantsStart = false;
    if (!this.running) return;
    try {
      this.singleIdleSrc?.stop();
      this.inline4IdleSrc?.stop();
      this.revSrc?.stop();
    } catch {
      // ignore already stopped
    }
    this.singleIdleSrc = null;
    this.singleIdleGain = null;
    this.inline4IdleSrc = null;
    this.inline4IdleGain = null;
    this.revSrc = null;
    this.revGain = null;
    this.throttleFilter = null;
    this.masterGain = null;
    this.running = false;
  }
}

export const engineAudio = new EngineAudioSynth();
