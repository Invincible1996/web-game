type BilliardsSampleKey = 'strike' | 'collide';

class SoundFX {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private reverbIn: GainNode | null = null;
  private brushBufAccent: AudioBuffer | null = null;
  private brushBufSoft: AudioBuffer | null = null;
  private sampleBuffers: Partial<Record<BilliardsSampleKey, AudioBuffer>> = {};
  private samplesLoading = false;
  private visibilityBound = false;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmNextStepTime = 0;
  private bgmStep = 0;
  private bgmPlaying = false;
  private _bgmEnabled = true;
  private lastClackBatchTs = 0;
  private clackCountInBatch = 0;
  private _muted = false;

  get muted(): boolean {
    return this._muted;
  }

  set muted(val: boolean) {
    this._muted = val;
    if (val) {
      this.fadeOutBgm(0.15, false);
    } else if (this.bgmPlaying && this._bgmEnabled) {
      this.ensureBgmRunning();
    }
  }

  get bgmEnabled(): boolean {
    return this._bgmEnabled;
  }

  setBgmEnabled(enabled: boolean) {
    this._bgmEnabled = enabled;
    if (!enabled) {
      this.fadeOutBgm(0.25, true);
    } else if (this.bgmPlaying && !this._muted) {
      this.ensureBgmRunning();
    }
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      // Subtle dynamics compressor prevents break-shot clipping across 15 colliding balls
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.001;
      comp.release.value = 0.06;
      comp.connect(this.ctx.destination);
      this.masterOut = comp;

      // Procedural stereo billiards hall reverb (early reflections + damped diffuse tail)
      if (typeof this.ctx.createConvolver === 'function') {
        const convolver = this.ctx.createConvolver();
        const irLen = Math.floor(this.ctx.sampleRate * 0.32);
        const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
        const earlyTaps = [0.003, 0.008, 0.013, 0.019, 0.024];

        for (let ch = 0; ch < 2; ch++) {
          const data = irBuf.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < irLen; i++) {
            const t = i / this.ctx.sampleRate;
            const env = Math.exp(-t * 10.5);
            const raw = (Math.random() * 2 - 1) * env;
            // Faster HF damping over time simulates carpeted floor + wood paneling
            const alpha = Math.max(0.12, 0.68 - t * 1.2);
            lp += alpha * (raw - lp);
            data[i] = t < 0.025 ? lp * 0.35 : lp * 0.55;
          }
          for (let k = 0; k < earlyTaps.length; k++) {
            const idx = Math.floor((earlyTaps[k] + ch * 0.0015) * this.ctx.sampleRate);
            if (idx < irLen) {
              data[idx] += (k % 2 === ch ? 0.52 : 0.34) * Math.exp(-k * 0.35);
            }
          }
        }
        convolver.buffer = irBuf;

        const roomFilter = this.ctx.createBiquadFilter();
        roomFilter.type = 'lowpass';
        roomFilter.frequency.value = 2600;

        const wetGain = this.ctx.createGain();
        wetGain.gain.value = 0.22;

        const revIn = this.ctx.createGain();
        revIn.connect(convolver);
        convolver.connect(roomFilter);
        roomFilter.connect(wetGain);
        wetGain.connect(comp);
        this.reverbIn = revIn;
      }
    }
    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.fadeOutBgm(0.08, true);
          this.ctx?.suspend().catch(() => {});
        } else if (!this._muted && this.bgmPlaying && this._bgmEnabled) {
          this.ensureBgmRunning();
        }
      });
    }
    if (this.ctx.state === 'suspended' && (typeof document === 'undefined' || !document.hidden)) {
      this.ctx.resume().catch(() => {});
    }
    if (!this.samplesLoading && Object.keys(this.sampleBuffers).length < 2) {
      this.preloadBilliardsSamples();
    }
    return { ctx: this.ctx, out: this.masterOut ?? this.ctx.destination };
  }

  preloadBilliardsSamples() {
    if (this.samplesLoading || Object.keys(this.sampleBuffers).length === 2) return;
    if (this._muted || typeof window === 'undefined') return;
    this.samplesLoading = true;
    const audio = this.ensureContext();
    if (!audio) {
      this.samplesLoading = false;
      return;
    }
    const { ctx } = audio;
    const keys: BilliardsSampleKey[] = ['strike', 'collide'];
    Promise.all(
      keys.map(async (key) => {
        if (this.sampleBuffers[key]) return;
        try {
          const res = await fetch(`/sounds/billiards/${key}.wav`);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.sampleBuffers[key] = await ctx.decodeAudioData(arr);
        } catch {
          // ignore network/decode errors and rely on fallback synthesis
        }
      })
    ).finally(() => {
      this.samplesLoading = false;
    });
  }

  private playSample(
    key: BilliardsSampleKey,
    volume: number,
    delay = 0,
    pan = 0,
    reverbSend = 0,
    playbackRate = 1,
    customOut?: AudioNode,
    maxDuration?: number
  ): boolean {
    const buf = this.sampleBuffers[key];
    if (!buf) return false;
    const audio = this.ensureContext();
    if (!audio) return false;
    const target = customOut ?? this.createSpatialBus(audio.ctx, audio.out, pan, reverbSend);
    const start = audio.ctx.currentTime + delay;

    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(playbackRate, start);

    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(volume, start);

    src.connect(gain);
    gain.connect(target);
    if (maxDuration !== undefined && maxDuration > 0.04) {
      const fadeStart = start + maxDuration - 0.05;
      gain.gain.setValueAtTime(volume, fadeStart);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + maxDuration);
      src.start(start, 0, maxDuration + 0.02);
    } else {
      src.start(start);
    }
    return true;
  }

  private createSpatialBus(
    ctx: AudioContext,
    out: AudioNode,
    pan = 0,
    reverbSend = 0
  ): AudioNode {
    const clampedPan = Math.max(-0.85, Math.min(0.85, pan));
    let dryNode: AudioNode;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      panner.connect(out);
      dryNode = panner;
    } else {
      const pass = ctx.createGain();
      pass.connect(out);
      dryNode = pass;
    }

    if (reverbSend > 0 && this.reverbIn) {
      const send = ctx.createGain();
      send.gain.value = reverbSend;
      dryNode.connect(send);
      send.connect(this.reverbIn);
    }

    return dryNode;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    endFreq?: number,
    targetOut?: AudioNode
  ) {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(targetOut ?? out);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  private playFilteredImpulse(
    duration: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    q: number,
    volume: number,
    delay = 0,
    decayScale = 0.25,
    targetOut?: AudioNode
  ) {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.max(64, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * decayScale));
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(targetOut ?? out);
    source.start(now);
  }

  private playModalHit(
    freq: number,
    decay: number,
    volume: number,
    delay = 0,
    targetOut?: AudioNode
  ) {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.0006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(gain);
    gain.connect(targetOut ?? out);
    osc.start(now);
    osc.stop(now + decay + 0.01);
  }

  step() {
    this.playTone(320, 0.06, 'triangle', 0.045, 0, 220);
  }

  push() {
    this.playTone(170, 0.09, 'triangle', 0.08, 0, 110);
    this.playTone(260, 0.06, 'sine', 0.04, 0.015, 200);
  }

  goalLock() {
    this.playTone(523.25, 0.12, 'sine', 0.08, 0);
    this.playTone(783.99, 0.16, 'sine', 0.08, 0.06);
  }

  undo() {
    this.playTone(392, 0.07, 'sine', 0.05, 0, 293.66);
  }

  bump() {
    this.playTone(120, 0.07, 'square', 0.025, 0, 85);
  }

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.085, idx * 0.085);
    });
  }

  gunshot(power = 1) {
    this.playFilteredImpulse(0.14, 'bandpass', 950 * power, 1.2, 0.16, 0, 0.28);
    this.playTone(190 * power, 0.08, 'sawtooth', 0.09, 0, 55);
  }

  canPing(pitchFactor = 1) {
    this.playTone(1680 * pitchFactor, 0.22, 'sine', 0.09, 0.015, 1520 * pitchFactor);
    this.playTone(2620 * pitchFactor, 0.16, 'triangle', 0.055, 0.018, 2400 * pitchFactor);
  }

  canBounce(intensity = 1) {
    const vol = Math.min(0.08, 0.025 + intensity * 0.04);
    this.playTone(540 + Math.random() * 140, 0.055, 'triangle', vol, 0, 320);
  }

  missThud() {
    this.playTone(130, 0.09, 'triangle', 0.07, 0.02, 70);
  }

  newRecord() {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.2, 'sine', 0.08, idx * 0.075);
    });
  }

  // Real recorded cue strike WAV sample (with minimal fallback)
  cueStrike(power = 0.6, pan = 0) {
    const p = Math.max(0.1, Math.min(1, power));
    if (
      this.playSample('strike', 0.28 + p * 0.68, 0, pan, 0.1, 0.96 + Math.random() * 0.08)
    ) {
      return;
    }
    const audio = this.ensureContext();
    if (!audio) return;
    const bus = this.createSpatialBus(audio.ctx, audio.out, pan, 0.12);
    const vol = 0.08 + p * 0.2;
    this.playFilteredImpulse(0.016, 'bandpass', 2400, 1.4, vol, 0, 0.22, bus);
    this.playModalHit(220, 0.028, vol * 0.6, 0, bus);
  }

  // Real recorded phenolic ball collision WAV sample (with minimal fallback)
  ballClack(intensity = 0.5, staggerSec = 0, pan = 0) {
    const nowMs = performance.now();
    if (nowMs - this.lastClackBatchTs > 22) {
      this.lastClackBatchTs = nowMs;
      this.clackCountInBatch = 0;
    }
    this.clackCountInBatch += 1;
    // Cap stacked break voices cleanly while preserving rapid scatter cascade
    if (this.clackCountInBatch > 10) return;

    const inten = Math.max(0.08, Math.min(1, intensity));
    const delay = staggerSec + (this.clackCountInBatch - 1) * 0.0025;
    if (
      this.playSample(
        'collide',
        0.12 + inten * 0.78,
        delay,
        pan,
        0.1 + inten * 0.16,
        0.95 + Math.random() * 0.1
      )
    ) {
      return;
    }

    const audio = this.ensureContext();
    if (!audio) return;
    const bus = this.createSpatialBus(audio.ctx, audio.out, pan, 0.12 + inten * 0.2);
    const v = 0.04 + inten * 0.2;
    this.playFilteredImpulse(0.007, 'bandpass', 4200, 1.1, v * 0.8, delay, 0.16, bus);
    this.playModalHit(2380, 0.018, v * 0.7, delay, bus);
  }

  // Silent: cushion bounce sound disabled
  cushionThump(_intensity = 0.5, _pan = 0, _isJaw = false) {
    // intentionally silent
  }

  // Silent: netted pockets make no audible drop sound
  pocketDrop(_pan = 0) {
    // intentionally silent
  }

  // ---- Jazz Lounge BGM (86 BPM, 8-bar Fmaj9 -> Dm9 -> Gm9 -> C13 progression) ----

  private midiToHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private ensureBgmBus(ctx: AudioContext, out: AudioNode): GainNode {
    if (!this.bgmGain) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(out);
      if (this.reverbIn) {
        const revSend = ctx.createGain();
        revSend.gain.value = 0.28;
        gain.connect(revSend);
        revSend.connect(this.reverbIn);
      }
      this.bgmGain = gain;
    }
    return this.bgmGain;
  }

  private playRhodesNote(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    time: number,
    duration: number,
    volume: number
  ) {
    const freq = this.midiToHz(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(volume, time + 0.014);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.42), time + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;

    // Soft bell-tine transient
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, time);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.11, time);
    g3.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);

    filter.connect(env);
    env.connect(dest);

    osc1.start(time);
    osc2.start(time);
    osc3.start(time);
    osc1.stop(time + duration + 0.04);
    osc2.stop(time + duration + 0.04);
    osc3.stop(time + 0.1);
  }

  private playWarmBass(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    time: number,
    duration: number,
    volume: number
  ) {
    const freq = this.midiToHz(midi);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(volume, time + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + duration + 0.04);
  }

  private playBrushTick(ctx: AudioContext, dest: AudioNode, time: number, accent = false) {
    const dur = accent ? 0.065 : 0.04;
    let buf = accent ? this.brushBufAccent : this.brushBufSoft;
    if (!buf) {
      const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
      buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      }
      if (accent) this.brushBufAccent = buf;
      else this.brushBufSoft = buf;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(accent ? 5200 : 4200, time);
    filter.Q.setValueAtTime(1.1, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(accent ? 0.014 : 0.008, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
  }

  private scheduleBgmStep(ctx: AudioContext, dest: AudioNode, step: number, time: number) {
    const bar = Math.floor(step / 8) % 8;
    const sub = step % 8;

    const bars: {
      bass1: number;
      bass2: number;
      chord: number[];
      chordAlt?: number[];
      melody: Record<number, number>;
    }[] = [
      { bass1: 41, bass2: 48, chord: [57, 60, 64, 67], melody: { 2: 72, 5: 69 } }, // Fmaj9
      { bass1: 38, bass2: 45, chord: [53, 57, 60, 64], melody: { 1: 69, 4: 67, 6: 65 } }, // Dm9
      { bass1: 43, bass2: 50, chord: [53, 57, 58, 62], melody: { 2: 70, 5: 69 } }, // Gm9
      { bass1: 36, bass2: 43, chord: [52, 57, 58, 62], melody: { 0: 67, 3: 69, 6: 67 } }, // C13
      { bass1: 46, bass2: 41, chord: [53, 57, 60, 62], melody: { 2: 72, 5: 74 } }, // Bbmaj9
      { bass1: 45, bass2: 40, chord: [55, 60, 64, 67], melody: { 1: 72, 4: 69 } }, // Am7
      { bass1: 43, bass2: 38, chord: [53, 57, 58, 62], melody: { 2: 67, 5: 69 } }, // Gm9
      {
        bass1: 36,
        bass2: 43,
        chord: [53, 55, 58, 62],
        chordAlt: [52, 55, 58, 61],
        melody: { 1: 70, 5: 67, 7: 64 },
      }, // C9sus4 -> C7b9
    ];

    const cur = bars[bar];

    // Walking acoustic bass on beats 1 and 3
    if (sub === 0) {
      this.playWarmBass(ctx, dest, cur.bass1, time, 0.72, 0.14);
    } else if (sub === 4) {
      this.playWarmBass(ctx, dest, cur.bass2, time, 0.68, 0.12);
    }

    // Rhodes chord voicing on beat 1 and syncopated "and of 3" (sub 5) or alt chord on beat 3
    if (sub === 0) {
      cur.chord.forEach((n, idx) => {
        this.playRhodesNote(ctx, dest, n, time + idx * 0.022, 1.35, 0.048);
      });
    } else if (bar === 7 && sub === 4 && cur.chordAlt) {
      cur.chordAlt.forEach((n, idx) => {
        this.playRhodesNote(ctx, dest, n, time + idx * 0.022, 1.15, 0.045);
      });
    } else if (sub === 5 && bar !== 7) {
      cur.chord.forEach((n, idx) => {
        this.playRhodesNote(ctx, dest, n, time + idx * 0.018, 0.85, 0.032);
      });
    }

    // Sparse jazz melody embellishments
    const melNote = cur.melody[sub];
    if (melNote !== undefined) {
      this.playRhodesNote(ctx, dest, melNote, time, 0.95, 0.052);
    }

    // Light brushed hi-hat swing groove
    if (sub === 2 || sub === 6) {
      this.playBrushTick(ctx, dest, time, true);
    } else if (sub === 3 || sub === 7) {
      this.playBrushTick(ctx, dest, time, false);
    }
  }

  private ensureBgmRunning() {
    if (!this.bgmPlaying || !this._bgmEnabled || this._muted) return;
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const bgmBus = this.ensureBgmBus(ctx, out);

    const startScheduler = () => {
      if (!this.bgmPlaying || !this._bgmEnabled || this._muted) return;
      bgmBus.gain.setTargetAtTime(0.24, ctx.currentTime, 0.35);

      if (this.bgmTimer !== null) return;
      const eighthSec = 60 / 86 / 2;
      this.bgmNextStepTime = ctx.currentTime + 0.08;

      this.bgmTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || !this.bgmPlaying || !this._bgmEnabled || this._muted) {
          return;
        }
        const horizon = this.ctx.currentTime + 0.35;
        if (this.bgmNextStepTime < this.ctx.currentTime - 0.1) {
          this.bgmNextStepTime = this.ctx.currentTime + 0.04;
        }
        while (this.bgmNextStepTime < horizon) {
          const swingOffset = this.bgmStep % 2 === 1 ? 0.035 : 0;
          this.scheduleBgmStep(this.ctx, bgmBus, this.bgmStep, this.bgmNextStepTime + swingOffset);
          this.bgmNextStepTime += eighthSec;
          this.bgmStep = (this.bgmStep + 1) % 64;
        }
      }, 180);
    };

    if (ctx.state === 'running') {
      startScheduler();
    } else {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            startScheduler();
          }
        })
        .catch(() => {});
    }
  }

  private fadeOutBgm(timeConstant: number, clearTimer: boolean) {
    if (clearTimer && this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(0, this.ctx.currentTime, timeConstant);
    }
  }

  startBgm() {
    this.bgmPlaying = true;
    if (!this._bgmEnabled || this._muted) return;
    this.ensureBgmRunning();
  }

  resumeBgmIfNeeded() {
    if (this.bgmPlaying && this._bgmEnabled && !this._muted) {
      this.ensureBgmRunning();
    }
  }

  stopBgm() {
    this.bgmPlaying = false;
    this.fadeOutBgm(0.18, true);
  }
}

export const soundFX = new SoundFX();
