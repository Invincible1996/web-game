import { soundFX } from '../../utils/sound';

/**
 * Procedural Web Audio Engine Synthesizer.
 * Generates a realistic multi-harmonic 4-stroke engine purr/roar that tracks RPM,
 * throttle opening, and cylinder count, plus crisp ignition pops at slow-motion or throttle lift.
 */
class EngineAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private running = false;
  private enabled = true;

  private ensureNodes(): boolean {
    if (soundFX.muted || !this.enabled || typeof window === 'undefined') return false;
    if (this.running && this.ctx && this.masterGain) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = this.ctx ?? new AudioCtx();
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 2.6;

    // Gentle waveshaper for warm exhaust growl
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;

    const oscPrimary = ctx.createOscillator();
    oscPrimary.type = 'sawtooth';
    oscPrimary.frequency.value = 32;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.value = 16;

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'square';
    oscHarmonic.frequency.value = 64;

    const gPrim = ctx.createGain();
    gPrim.gain.value = 0.45;
    const gSub = ctx.createGain();
    gSub.gain.value = 0.52;
    const gHarm = ctx.createGain();
    gHarm.gain.value = 0.14;

    oscPrimary.connect(gPrim);
    oscSub.connect(gSub);
    oscHarmonic.connect(gHarm);
    gPrim.connect(shaper);
    gSub.connect(shaper);
    gHarm.connect(shaper);

    shaper.connect(filter);

    // Looping filtered noise for intake air hiss / exhaust rush
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const noiseBand = ctx.createBiquadFilter();
    noiseBand.type = 'bandpass';
    noiseBand.frequency.value = 900;
    noiseBand.Q.value = 0.9;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.02;

    noiseSrc.connect(noiseBand);
    noiseBand.connect(noiseGain);
    noiseGain.connect(master);

    filter.connect(master);
    master.connect(ctx.destination);

    oscPrimary.start();
    oscSub.start();
    oscHarmonic.start();
    noiseSrc.start();

    this.masterGain = master;
    this.oscPrimary = oscPrimary;
    this.oscSub = oscSub;
    this.oscHarmonic = oscHarmonic;
    this.filter = filter;
    this.noiseGain = noiseGain;
    this.noiseSource = noiseSrc;
    this.running = true;
    return true;
  }

  setEnabled(val: boolean) {
    this.enabled = val;
    if (!val && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  update(rpm: number, throttle: number, timeScale: number, isInline4: boolean, paused: boolean) {
    if (soundFX.muted || !this.enabled || paused || timeScale < 0.25) {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
      return;
    }

    if (!this.running) return;
    if (!this.ctx || !this.masterGain || !this.oscPrimary || !this.oscSub || !this.oscHarmonic || !this.filter || !this.noiseGain) {
      return;
    }

    const now = this.ctx.currentTime;
    // Firing frequency: 4-stroke fires once per 2 revs per cylinder
    const cylFactor = isInline4 ? 2.0 : 1.0;
    const baseHz = Math.max(16, (rpm / 60) * cylFactor * timeScale * 0.95);

    this.oscPrimary.frequency.setTargetAtTime(baseHz, now, 0.035);
    this.oscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.035);
    this.oscHarmonic.frequency.setTargetAtTime(baseHz * 2.0, now, 0.035);

    const rpmNorm = Math.min(1, Math.max(0, (rpm - 800) / 7200));
    const cutoff = 180 + rpmNorm * 1400 + throttle * 1100;
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.045);

    const targetVol = 0.045 + rpmNorm * 0.065 + throttle * 0.055;
    this.masterGain.gain.setTargetAtTime(targetVol, now, 0.05);
    this.noiseGain.gain.setTargetAtTime(0.008 + throttle * 0.038 + rpmNorm * 0.025, now, 0.05);
  }

  startOnGesture() {
    this.ensureNodes();
  }

  /** Crisp ignition thump when spark fires in slow-motion or single-step */
  triggerSparkPop(intensity = 0.7) {
    if (soundFX.muted || !this.enabled) return;
    if (!this.ensureNodes() || !this.ctx) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11 * intensity, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  stop() {
    if (!this.running) return;
    try {
      this.oscPrimary?.stop();
      this.oscSub?.stop();
      this.oscHarmonic?.stop();
      this.noiseSource?.stop();
    } catch {
      // ignore already stopped
    }
    this.oscPrimary = null;
    this.oscSub = null;
    this.oscHarmonic = null;
    this.noiseSource = null;
    this.masterGain = null;
    this.filter = null;
    this.noiseGain = null;
    this.running = false;
  }
}

export const engineAudio = new EngineAudioSynth();
