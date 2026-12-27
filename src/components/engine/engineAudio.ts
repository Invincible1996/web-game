import { soundFX } from '../../utils/sound';

/**
 * Procedural 4-Stroke Motorcycle Engine & Exhaust Synthesizer (Web Audio API).
 *
 * Models a real motorcycle acoustic chain instead of raw synth oscillators:
 * 1. Asymmetric exhaust pressure-pulse PeriodicWave (sharp combustion rise, smooth decay)
 * 2. Crank-order sub-thump (0.5x) + firing fundamental (1x) + sportbike upper harmonic (2x)
 * 3. Firing-pulse Amplitude-Modulated turbulent exhaust gas noise ("chuff-chuff" -> roar)
 * 4. 3-band exhaust muffler formant bank (deep chest thump + throaty bark + metallic rasp)
 * 5. Asymmetric exhaust-pipe saturation under throttle load
 * 6. Authentic deceleration exhaust burble / pops on throttle lift & redline ignition-cut stutter
 */
class EngineAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Core pulse oscillators
  private oscFiring: OscillatorNode | null = null;
  private oscSubThump: OscillatorNode | null = null;
  private oscUpperBark: OscillatorNode | null = null;
  private oscJitterLfo: OscillatorNode | null = null;
  private jitterGain: GainNode | null = null;

  // Mix gains
  private firingGain: GainNode | null = null;
  private subGain: GainNode | null = null;
  private upperGain: GainNode | null = null;

  // Pulsed exhaust noise ("chuff" & intake roar)
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noisePulseGain: GainNode | null = null;
  private noiseModDepth: GainNode | null = null;
  private noiseBaseGain: GainNode | null = null;

  // Exhaust muffler formant filters
  private mainLowpass: BiquadFilterNode | null = null;
  private formantLow: BiquadFilterNode | null = null;
  private formantBark: BiquadFilterNode | null = null;
  private formantRasp: BiquadFilterNode | null = null;
  private driveGain: GainNode | null = null;

  // Decel burble / backfire state
  private prevThrottle = 0;
  private burbleQueueEnd = 0;
  private nextBurbleTime = 0;
  private noiseBufCache: AudioBuffer | null = null;

  private running = false;
  private enabled = true;

  /**
   * Builds a custom PeriodicWave approximating an asymmetric 4-stroke exhaust pressure pulse:
   * fast pressure spike at exhaust-valve opening followed by damped tail.
   */
  private createCombustionPulseWave(ctx: AudioContext, harmonics = 28): PeriodicWave {
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    real[0] = 0;
    imag[0] = 0;

    for (let n = 1; n <= harmonics; n++) {
      // Exponential rolloff with gentle mid-band emphasis for throaty exhaust pulse
      const decay = Math.pow(n, -0.78) * Math.exp(-n * 0.045);
      // Slight phase skew creates asymmetric pressure impulse without harsh digital aliasing
      const phase = n * 0.42;
      real[n] = decay * Math.cos(phase);
      imag[n] = decay * Math.sin(phase);
    }

    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  /** Asymmetric soft-clip curve for warm exhaust pipe / muffler nonlinearity */
  private createExhaustSaturationCurve(): Float32Array<ArrayBuffer> {
    const samples = 512;
    const buf = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buf);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      // Asymmetric saturation adds even harmonics (warm 4-stroke growl)
      const shifted = x + 0.14 * x * x;
      curve[i] = Math.tanh(shifted * 2.4);
    }
    return curve;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBufCache && this.noiseBufCache.sampleRate === ctx.sampleRate) {
      return this.noiseBufCache;
    }
    // Pink-ish weighted exhaust turbulence noise
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBufCache = buf;
    return buf;
  }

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

    const pulseWave = this.createCombustionPulseWave(ctx, 28);
    const subWave = this.createCombustionPulseWave(ctx, 10);

    // Master output with gentle limiter/compressor so exhaust pops never clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 14;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.08;
    comp.connect(ctx.destination);

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(comp);

    // Exhaust Muffler Resonant Filter Chain
    const driveGain = ctx.createGain();
    driveGain.gain.value = 1.0;

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.createExhaustSaturationCurve();
    shaper.oversample = '2x';

    // 1) Deep exhaust chest thump (~115 Hz)
    const formantLow = ctx.createBiquadFilter();
    formantLow.type = 'peaking';
    formantLow.frequency.value = 115;
    formantLow.Q.value = 1.1;
    formantLow.gain.value = 6.5;

    // 2) Motorcycle throaty bark (~360 Hz)
    const formantBark = ctx.createBiquadFilter();
    formantBark.type = 'peaking';
    formantBark.frequency.value = 360;
    formantBark.Q.value = 1.6;
    formantBark.gain.value = 5.0;

    // 3) Exhaust metallic rasp / sportbike scream (~1350 Hz)
    const formantRasp = ctx.createBiquadFilter();
    formantRasp.type = 'peaking';
    formantRasp.frequency.value = 1350;
    formantRasp.Q.value = 1.4;
    formantRasp.gain.value = -2.0;

    // Overall muffler lowpass that opens up with throttle + RPM
    const mainLowpass = ctx.createBiquadFilter();
    mainLowpass.type = 'lowpass';
    mainLowpass.frequency.value = 420;
    mainLowpass.Q.value = 1.2;

    // Highpass to remove DC / muddy sub-24Hz rumble
    const dcBlocker = ctx.createBiquadFilter();
    dcBlocker.type = 'highpass';
    dcBlocker.frequency.value = 26;

    driveGain.connect(shaper);
    shaper.connect(formantLow);
    formantLow.connect(formantBark);
    formantBark.connect(formantRasp);
    formantRasp.connect(mainLowpass);
    mainLowpass.connect(dcBlocker);
    dcBlocker.connect(masterGain);

    // Subtle organic idle lope / combustion timing jitter LFO
    const oscJitterLfo = ctx.createOscillator();
    oscJitterLfo.type = 'sine';
    oscJitterLfo.frequency.value = 3.7;
    const jitterGain = ctx.createGain();
    jitterGain.gain.value = 0.6;
    oscJitterLfo.connect(jitterGain);

    // Primary combustion firing pulse oscillator
    const oscFiring = ctx.createOscillator();
    oscFiring.setPeriodicWave(pulseWave);
    oscFiring.frequency.value = 22;
    jitterGain.connect(oscFiring.frequency);

    const firingGain = ctx.createGain();
    firingGain.gain.value = 0.62;
    oscFiring.connect(firingGain);
    firingGain.connect(driveGain);

    // Sub-harmonic crank thump (gives unmistakable motorcycle single/twin punch)
    const oscSubThump = ctx.createOscillator();
    oscSubThump.setPeriodicWave(subWave);
    oscSubThump.frequency.value = 11;
    jitterGain.connect(oscSubThump.frequency);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.48;
    oscSubThump.connect(subGain);
    subGain.connect(driveGain);

    // Upper exhaust harmonic (adds sportbike wail & metallic overtone at high RPM)
    const oscUpperBark = ctx.createOscillator();
    oscUpperBark.setPeriodicWave(pulseWave);
    oscUpperBark.frequency.value = 44;

    const upperGain = ctx.createGain();
    upperGain.gain.value = 0.14;
    oscUpperBark.connect(upperGain);
    upperGain.connect(driveGain);

    // Firing-pulse modulated turbulent exhaust gas noise ("chuff-chuff" at idle, roaring exhaust at high RPM)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = this.getNoiseBuffer(ctx);
    noiseSource.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 520;
    noiseFilter.Q.value = 0.85;

    const noisePulseGain = ctx.createGain();
    noisePulseGain.gain.value = 0.16;

    // Modulate noise gain with the firing oscillator so each exhaust stroke puffs air!
    const noiseModDepth = ctx.createGain();
    noiseModDepth.gain.value = 0.14;
    oscFiring.connect(noiseModDepth);
    noiseModDepth.connect(noisePulseGain.gain);

    const noiseBaseGain = ctx.createGain();
    noiseBaseGain.gain.value = 0.22;

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noisePulseGain);
    noisePulseGain.connect(noiseBaseGain);
    noiseBaseGain.connect(driveGain);

    oscJitterLfo.start();
    oscFiring.start();
    oscSubThump.start();
    oscUpperBark.start();
    noiseSource.start();

    this.masterGain = masterGain;
    this.oscFiring = oscFiring;
    this.oscSubThump = oscSubThump;
    this.oscUpperBark = oscUpperBark;
    this.oscJitterLfo = oscJitterLfo;
    this.jitterGain = jitterGain;
    this.firingGain = firingGain;
    this.subGain = subGain;
    this.upperGain = upperGain;
    this.noiseSource = noiseSource;
    this.noiseFilter = noiseFilter;
    this.noisePulseGain = noisePulseGain;
    this.noiseModDepth = noiseModDepth;
    this.noiseBaseGain = noiseBaseGain;
    this.mainLowpass = mainLowpass;
    this.formantLow = formantLow;
    this.formantBark = formantBark;
    this.formantRasp = formantRasp;
    this.driveGain = driveGain;
    this.running = true;
    return true;
  }

  setEnabled(val: boolean) {
    this.enabled = val;
    if (!val && this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  /** Trigger a realistic muffled motorcycle exhaust backfire pop / decel burble */
  private triggerExhaustPop(intensity = 0.6) {
    if (soundFX.muted || !this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Short muffled low-mid thump + noisy exhaust crackle
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const startHz = 115 + Math.random() * 55;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.09);

    const oscEnv = ctx.createGain();
    oscEnv.gain.setValueAtTime(0.0001, now);
    oscEnv.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.005);
    oscEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(oscEnv);
    oscEnv.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Exhaust crack burst
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420 + Math.random() * 380, now);
    bp.Q.value = 1.4;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, now);
    nEnv.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.004);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    src.connect(bp);
    bp.connect(nEnv);
    nEnv.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.1);
  }

  update(rpm: number, throttle: number, timeScale: number, isInline4: boolean, paused: boolean) {
    if (soundFX.muted || !this.enabled || paused || timeScale < 0.25) {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
      this.prevThrottle = throttle;
      return;
    }

    if (!this.running) {
      this.prevThrottle = throttle;
      return;
    }
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.oscFiring ||
      !this.oscSubThump ||
      !this.oscUpperBark ||
      !this.jitterGain ||
      !this.firingGain ||
      !this.subGain ||
      !this.upperGain ||
      !this.noiseFilter ||
      !this.noiseBaseGain ||
      !this.mainLowpass ||
      !this.formantLow ||
      !this.formantBark ||
      !this.formantRasp ||
      !this.driveGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const rpmNorm = Math.min(1, Math.max(0, (rpm - 850) / 7000));

    // Detect sharp throttle lift at mid/high RPM -> schedule motorcycle exhaust decel burbles!
    if (this.prevThrottle - throttle > 0.22 && rpm > 3200) {
      this.burbleQueueEnd = now + 0.65 + rpmNorm * 0.45;
      if (this.nextBurbleTime < now) {
        this.nextBurbleTime = now + 0.07 + Math.random() * 0.08;
      }
    }
    this.prevThrottle = throttle;

    if (now < this.burbleQueueEnd && throttle < 0.15 && rpm > 2200 && now >= this.nextBurbleTime) {
      this.triggerExhaustPop(0.45 + rpmNorm * 0.5);
      this.nextBurbleTime = now + 0.09 + Math.random() * 0.15;
    }

    // Authentic 4-stroke motorcycle firing frequency:
    // Single-cylinder thumper: 1 firing per 2 crank revs -> RPM / 120 Hz (at 850 RPM = ~7.1 Hz; 7800 RPM = ~65 Hz)
    // We scale single-cyl slightly up to 1.5x (~11Hz..98Hz) so laptop/phone speakers reproduce the punchy thump cleanly!
    // Inline-4 sportbike: 2 firings per crank rev -> RPM / 30 Hz (at 850 RPM = ~28 Hz; 7800 RPM = ~260 Hz scream!)
    const firingHz = isInline4
      ? Math.max(24, (rpm / 30) * timeScale)
      : Math.max(11, (rpm / 80) * timeScale);

    this.oscFiring.frequency.setTargetAtTime(firingHz, now, 0.028);
    this.oscSubThump.frequency.setTargetAtTime(firingHz * 0.5, now, 0.028);
    this.oscUpperBark.frequency.setTargetAtTime(
      firingHz * (isInline4 ? 2.0 : 1.5),
      now,
      0.028
    );

    // Idle lope jitter is stronger at idle and smooths out at high RPM
    this.jitterGain.gain.setTargetAtTime((1 - rpmNorm) * (isInline4 ? 0.55 : 0.9), now, 0.08);

    // Harmonic balance shifts from deep thump at idle to fierce mid/high bark at redline
    this.subGain.gain.setTargetAtTime(isInline4 ? 0.34 - rpmNorm * 0.12 : 0.58 - rpmNorm * 0.16, now, 0.05);
    this.firingGain.gain.setTargetAtTime(0.55 + throttle * 0.25, now, 0.04);
    this.upperGain.gain.setTargetAtTime(
      (isInline4 ? 0.18 : 0.09) + rpmNorm * (isInline4 ? 0.36 : 0.22) + throttle * 0.14,
      now,
      0.04
    );

    // Exhaust muffler formants shift dynamically with RPM & throttle load
    this.formantLow.frequency.setTargetAtTime(isInline4 ? 130 + rpmNorm * 65 : 95 + rpmNorm * 55, now, 0.05);
    this.formantBark.frequency.setTargetAtTime(
      (isInline4 ? 420 : 270) + rpmNorm * (isInline4 ? 620 : 340) + throttle * 160,
      now,
      0.04
    );
    this.formantBark.gain.setTargetAtTime(4.5 + throttle * 5.5 + rpmNorm * 3.0, now, 0.05);
    this.formantRasp.frequency.setTargetAtTime(1100 + rpmNorm * 1250, now, 0.05);
    this.formantRasp.gain.setTargetAtTime(-3 + rpmNorm * 7.5 + throttle * 4.5, now, 0.05);

    // Muffler lowpass opens dramatically when twisting the throttle!
    const lpFreq = (isInline4 ? 460 : 340) + rpmNorm * 2200 + throttle * 1800;
    this.mainLowpass.frequency.setTargetAtTime(lpFreq, now, 0.04);

    // Drive saturation increases under heavy throttle load
    this.driveGain.gain.setTargetAtTime(0.85 + throttle * 0.95 + rpmNorm * 0.45, now, 0.04);

    // Turbulent exhaust gas noise follows throttle opening & RPM
    this.noiseFilter.frequency.setTargetAtTime(380 + rpmNorm * 1100 + throttle * 550, now, 0.05);
    this.noiseBaseGain.gain.setTargetAtTime(0.18 + throttle * 0.28 + rpmNorm * 0.22, now, 0.04);

    // Redline ignition-cut rev-limiter stutter ("braaap-pap-pap-pap!")
    let limiterCut = 1.0;
    if (rpm > 7640 && throttle > 0.85) {
      limiterCut = Math.sin(now * 92) > -0.15 ? 1.0 : 0.18;
    }

    const baseVol = (0.11 + rpmNorm * 0.11 + throttle * 0.09) * limiterCut;
    this.masterGain.gain.setTargetAtTime(baseVol, now, 0.025);
  }

  startOnGesture() {
    this.ensureNodes();
  }

  /** Crisp exhaust combustion thump when spark fires in slow-motion mode */
  triggerSparkPop(intensity = 0.7) {
    if (soundFX.muted || !this.enabled) return;
    if (!this.ensureNodes()) return;
    this.triggerExhaustPop(intensity * 0.9);
  }

  stop() {
    if (!this.running) return;
    try {
      this.oscFiring?.stop();
      this.oscSubThump?.stop();
      this.oscUpperBark?.stop();
      this.oscJitterLfo?.stop();
      this.noiseSource?.stop();
    } catch {
      // ignore already stopped
    }
    this.oscFiring = null;
    this.oscSubThump = null;
    this.oscUpperBark = null;
    this.oscJitterLfo = null;
    this.jitterGain = null;
    this.firingGain = null;
    this.subGain = null;
    this.upperGain = null;
    this.noiseSource = null;
    this.noiseFilter = null;
    this.noisePulseGain = null;
    this.noiseModDepth = null;
    this.noiseBaseGain = null;
    this.mainLowpass = null;
    this.formantLow = null;
    this.formantBark = null;
    this.formantRasp = null;
    this.driveGain = null;
    this.masterGain = null;
    this.running = false;
  }
}

export const engineAudio = new EngineAudioSynth();
