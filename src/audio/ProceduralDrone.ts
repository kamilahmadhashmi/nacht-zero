/**
 * Generative non-looping horror drone synthesizer
 * (inspired by `bassimatte/mantice` — FM drift, detuned sub-bass,
 * granular bandpass noise clouds, and gentle stereo auto-panning).
 *
 * Uses pure Web Audio API oscillators/filters with zero external assets,
 * fading silently to 0 outside dark-fog/high-dread states.
 */
export class ProceduralDrone {
  private readonly ctx: AudioContext;
  private readonly outGain: GainNode;
  private readonly nodes: AudioScheduledSourceNode[] = [];
  private readonly panner: StereoPannerNode | null;
  private readonly filter: BiquadFilterNode;
  private readonly modGain: GainNode;
  private readonly fmGain: GainNode;
  private readonly subGain: GainNode;
  private readonly cloudGain: GainNode;
  private targetLevel = 0;
  private cloudTimer: number | null = null;
  private disposed = false;

  constructor(ctx: AudioContext, destination: AudioNode, noiseBuffer: AudioBuffer | null) {
    this.ctx = ctx;
    this.outGain = ctx.createGain();
    this.outGain.gain.value = 0;

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 220;
    this.filter.Q.value = 1.8;

    this.panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (this.panner) {
      this.filter.connect(this.panner).connect(this.outGain).connect(destination);
      const panLfo = ctx.createOscillator();
      const panAmt = ctx.createGain();
      panLfo.type = 'sine';
      panLfo.frequency.value = 0.043;
      panAmt.gain.value = 0.48;
      panLfo.connect(panAmt).connect(this.panner.pan);
      panLfo.start();
      this.nodes.push(panLfo);
    } else {
      this.filter.connect(this.outGain).connect(destination);
    }

    // Sub-bass detuned tritone-ish dyad (deep unsettling hull groan)
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0.38;
    const subA = ctx.createOscillator();
    subA.type = 'sine';
    subA.frequency.value = 38.9; // Eb1
    const subB = ctx.createOscillator();
    subB.type = 'triangle';
    subB.frequency.value = 54.6; // ~A1 slight detune
    const subLfo = ctx.createOscillator();
    const subLfoAmt = ctx.createGain();
    subLfo.frequency.value = 0.029;
    subLfoAmt.gain.value = 1.65;
    subLfo.connect(subLfoAmt).connect(subB.frequency);
    subA.connect(this.subGain);
    subB.connect(this.subGain);
    this.subGain.connect(this.filter);
    subA.start();
    subB.start();
    subLfo.start();
    this.nodes.push(subA, subB, subLfo);

    // Slow-drifting inharmonic FM metallic resonance (never repeats!)
    this.fmGain = ctx.createGain();
    this.fmGain.gain.value = 0.24;
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = 92.5;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = 131.1; // non-integer ratio = cold metallic hollow tone
    this.modGain = ctx.createGain();
    this.modGain.gain.value = 32;
    const modDrift = ctx.createOscillator();
    const modDriftAmt = ctx.createGain();
    modDrift.frequency.value = 0.017; // ~59 s drift period
    modDriftAmt.gain.value = 19;
    modDrift.connect(modDriftAmt).connect(this.modGain.gain);

    const modPitchLfo = ctx.createOscillator();
    const modPitchAmt = ctx.createGain();
    modPitchLfo.frequency.value = 0.011;
    modPitchAmt.gain.value = 11.5;
    modPitchLfo.connect(modPitchAmt).connect(mod.frequency);

    mod.connect(this.modGain).connect(carrier.frequency);
    carrier.connect(this.fmGain).connect(this.filter);
    carrier.start();
    mod.start();
    modDrift.start();
    modPitchLfo.start();
    this.nodes.push(carrier, mod, modDrift, modPitchLfo);

    // Filter breathing LFO
    const filtLfo = ctx.createOscillator();
    const filtLfoAmt = ctx.createGain();
    filtLfo.frequency.value = 0.037;
    filtLfoAmt.gain.value = 95;
    filtLfo.connect(filtLfoAmt).connect(this.filter.frequency);
    filtLfo.start();
    this.nodes.push(filtLfo);

    // Granular cold wind/whisper clouds scheduled unpredictably
    this.cloudGain = ctx.createGain();
    this.cloudGain.gain.value = 0.28;
    this.cloudGain.connect(this.outGain);

    if (noiseBuffer) {
      const scheduleGrain = (): void => {
        if (this.disposed) return;
        const waitMs = 2800 + Math.random() * 5200;
        this.cloudTimer = window.setTimeout(() => {
          if (!this.disposed && this.targetLevel > 0.02 && this.ctx.state === 'running') {
            this.spawnNoiseGrain(noiseBuffer);
          }
          scheduleGrain();
        }, waitMs);
      };
      scheduleGrain();
    }
  }

  private spawnNoiseGrain(noiseBuffer: AudioBuffer): void {
    const now = this.ctx.currentTime;
    const dur = 2.4 + Math.random() * 3.8;
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const startHz = 180 + Math.random() * 560;
    bp.frequency.setValueAtTime(startHz, now);
    bp.frequency.exponentialRampToValueAtTime(Math.max(90, startHz * (0.55 + Math.random() * 0.9)), now + dur);
    bp.Q.value = 3.2 + Math.random() * 4.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09 + Math.random() * 0.08, now + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      src.connect(bp).connect(g).connect(pan).connect(this.cloudGain);
    } else {
      src.connect(bp).connect(g).connect(this.cloudGain);
    }
    src.start(now, Math.random() * Math.max(0.1, noiseBuffer.duration - 0.5), dur + 0.1);
  }

  public setIntensity(level: number, darkFogActive: boolean): void {
    if (this.disposed) return;
    const clamped = Math.max(0, Math.min(1, level));
    this.targetLevel = clamped;
    const now = this.ctx.currentTime;
    this.outGain.gain.setTargetAtTime(clamped * 0.24, now, darkFogActive ? 1.1 : 1.5);
    this.filter.frequency.setTargetAtTime(darkFogActive ? 340 : 190, now, 1.3);
    this.modGain.gain.setTargetAtTime(darkFogActive ? 54 : 26, now, 1.4);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.cloudTimer !== null) {
      window.clearTimeout(this.cloudTimer);
      this.cloudTimer = null;
    }
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        // ignore stopped nodes
      }
    }
    this.nodes.length = 0;
    try {
      this.outGain.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }
}
