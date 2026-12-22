import { clamp, noteFrequency } from '../notes';
import type { SoundEngine } from './controller';
import { createImpulseResponse } from './reverb';

/** Salamander Grand Piano samples: A0, then C/D#/F#/A of octaves 1–7, then C8 (every 3 semitones). */
const SAMPLE_NOTES: { note: number; file: string }[] = (() => {
  const list = [{ note: 21, file: 'A0' }];
  for (let o = 1; o <= 7; o++) {
    const c = 12 * (o + 1);
    list.push({ note: c, file: `C${o}` }, { note: c + 3, file: `Ds${o}` }, { note: c + 6, file: `Fs${o}` }, { note: c + 9, file: `A${o}` });
  }
  list.push({ note: 108, file: 'C8' });
  return list;
})();

/** Above this note a real piano has no dampers: strings ring on after the key is released. */
const FIRST_UNDAMPED_NOTE = 90;
const MAX_VOICES = 96;

export interface EngineParams {
  volume: number; // 0–1
  reverbWet: number; // 0–1
  reverbDecay: number; // seconds
  reverbPreDelay: number; // seconds
  eqLow: number; // dB
  eqMid: number; // dB
  eqHigh: number; // dB
  release: number; // seconds for a damper to silence a string
  stereoWidth: number; // 0–1: low notes left, high notes right, as heard from the bench
  dampers: boolean; // model the undamped top octave and a half
}

interface Voice {
  note: number;
  src: AudioBufferSourceNode;
  amp: GainNode;
  out: AudioNode[];
  released: boolean;
  dying: boolean;
  scheduled: boolean; // started by song playback
  start: number; // context time the note starts
}

export class PianoEngine implements SoundEngine {
  readonly ctx: AudioContext;
  private readonly buffers = new Map<number, AudioBuffer>();
  private voices: Voice[] = [];
  private params: EngineParams;
  private irTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly voiceBus: GainNode;
  private readonly eqLow: BiquadFilterNode;
  private readonly eqMid: BiquadFilterNode;
  private readonly eqHigh: BiquadFilterNode;
  private readonly dry: GainNode;
  private readonly preDelay: DelayNode;
  private readonly convolver: ConvolverNode;
  private readonly wet: GainNode;
  private readonly master: GainNode;
  private readonly analyser: AnalyserNode;
  private readonly meterData: Float32Array<ArrayBuffer>;

  constructor(params: EngineParams) {
    this.params = { ...params };
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;

    // voices → EQ → (dry | pre-delay → reverb → wet) → glue compressor → volume → limiter → meter → out
    this.voiceBus = new GainNode(ctx, { gain: 0.55 });
    this.eqLow = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 220 });
    this.eqMid = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1200, Q: 0.8 });
    this.eqHigh = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 5000 });
    this.dry = new GainNode(ctx);
    this.preDelay = new DelayNode(ctx, { maxDelayTime: 0.25 });
    this.convolver = new ConvolverNode(ctx, { disableNormalization: true });
    this.wet = new GainNode(ctx);
    const glue = new DynamicsCompressorNode(ctx, { threshold: -20, knee: 14, ratio: 2.2, attack: 0.008, release: 0.3 });
    this.master = new GainNode(ctx);
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -1.5, knee: 0, ratio: 20, attack: 0.001, release: 0.12 });
    this.analyser = new AnalyserNode(ctx, { fftSize: 1024 });
    this.meterData = new Float32Array(this.analyser.fftSize);

    this.voiceBus.connect(this.eqLow).connect(this.eqMid).connect(this.eqHigh);
    this.eqHigh.connect(this.dry).connect(glue);
    this.eqHigh.connect(this.preDelay).connect(this.convolver).connect(this.wet).connect(glue);
    glue.connect(this.master).connect(limiter).connect(this.analyser).connect(ctx.destination);

    this.convolver.buffer = createImpulseResponse(ctx, params.reverbDecay);
    this.applyParams(true);
  }

  /** Fetch and decode every sample. Works before the context is resumed. */
  load(baseUrl: string, onProgress?: (loaded: number, total: number) => void): Promise<void> {
    this.loading ??= this.fetchSamples(baseUrl, onProgress);
    return this.loading;
  }

  private loading: Promise<void> | null = null;

  private async fetchSamples(baseUrl: string, onProgress?: (loaded: number, total: number) => void): Promise<void> {
    let loaded = 0;
    await Promise.all(
      SAMPLE_NOTES.map(async ({ note, file }) => {
        const res = await fetch(`${baseUrl}${file}.mp3`);
        if (!res.ok) throw new Error(`Could not load sample ${file} (HTTP ${res.status})`);
        this.buffers.set(note, await this.ctx.decodeAudioData(await res.arrayBuffer()));
        onProgress?.(++loaded, SAMPLE_NOTES.length);
      }),
    );
  }

  get loaded(): boolean {
    return this.buffers.size === SAMPLE_NOTES.length;
  }

  /** Browsers only allow sound after a user gesture; call this from one. */
  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  noteOn(note: number, velocity: number): void {
    if (this.loaded) this.startVoice(note, velocity, this.ctx.currentTime, false);
  }

  /** Play a note at an exact future time for a fixed length (song playback). */
  schedule(note: number, velocity: number, when: number, duration: number): void {
    if (!this.loaded) return;
    const t = Math.max(when, this.ctx.currentTime);
    const v = this.startVoice(note, velocity, t, true);
    const tau = (this.params.release / 5) * (note < 48 ? 1.6 : note < 72 ? 1.15 : 0.85);
    if (!(this.params.dampers && note >= FIRST_UNDAMPED_NOTE)) this.fade(v, t + Math.max(0.03, duration), tau);
    else v.released = true;
  }

  /** Silence song notes that are playing or waiting to play (pause / seek). */
  stopScheduled(): void {
    const t = this.ctx.currentTime;
    for (const v of this.voices) if (v.scheduled) this.fade(v, t, 0.03, true);
  }

  /** A short metronome tick for count-ins. */
  click(when: number, accent: boolean): void {
    const ctx = this.ctx;
    const t = Math.max(when, ctx.currentTime);
    const osc = new OscillatorNode(ctx, { type: 'triangle', frequency: accent ? 1760 : 1320 });
    const amp = new GainNode(ctx, { gain: 0 });
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(accent ? 0.5 : 0.32, t + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.08);
    osc.onended = () => amp.disconnect();
  }

  private startVoice(note: number, velocity: number, t: number, scheduled: boolean): Voice {
    const ctx = this.ctx;
    const vel = clamp(velocity, 0.01, 1);

    // Re-striking a string that is still sounding: the hammer replaces the old vibration.
    for (const v of this.voices) if (v.note === note && !v.dying) this.fade(v, t, 0.02);
    this.enforcePolyphony(t);

    const sample = this.nearestSample(note);
    const src = new AudioBufferSourceNode(ctx, {
      buffer: this.buffers.get(sample)!,
      playbackRate: Math.pow(2, (note - sample) / 12),
    });

    // Soft playing is quieter *and* darker, as with real hammers.
    const brightness = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      Q: 0.5,
      frequency: Math.min(20000, Math.max(noteFrequency(note) * 4, 700 + 19000 * vel * vel)),
    });
    const amp = new GainNode(ctx, { gain: 0 });
    const level = 0.08 + 0.92 * Math.pow(vel, 1.7);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + 0.002);
    const pan = new StereoPannerNode(ctx, { pan: clamp(((note - 64) / 44) * this.params.stereoWidth, -1, 1) });

    src.connect(brightness).connect(amp).connect(pan).connect(this.voiceBus);
    const voice: Voice = { note, src, amp, out: [brightness, amp, pan], released: false, dying: false, scheduled, start: t };
    src.onended = () => {
      src.disconnect();
      voice.out.forEach((n) => n.disconnect());
      this.voices = this.voices.filter((v) => v !== voice);
    };
    src.start(t);
    this.voices.push(voice);
    return voice;
  }

  noteOff(note: number): void {
    const t = this.ctx.currentTime;
    const undamped = this.params.dampers && note >= FIRST_UNDAMPED_NOTE;
    for (const v of this.voices) {
      if (v.note !== note || v.released) continue;
      v.released = true;
      if (undamped) continue; // let the string ring out naturally
      // Bass strings are heavier and take longer to damp.
      const tau = (this.params.release / 5) * (note < 48 ? 1.6 : note < 72 ? 1.15 : 0.85);
      this.fade(v, t, tau);
    }
  }

  allNotesOff(): void {
    const t = this.ctx.currentTime;
    for (const v of this.voices) this.fade(v, t, 0.03);
  }

  setParams(next: Partial<EngineParams>): void {
    const decayChanged = next.reverbDecay !== undefined && next.reverbDecay !== this.params.reverbDecay;
    this.params = { ...this.params, ...next };
    this.applyParams(false);
    if (decayChanged) {
      // Rebuilding the impulse response is costly; wait until the slider settles.
      clearTimeout(this.irTimer);
      this.irTimer = setTimeout(() => {
        this.convolver.buffer = createImpulseResponse(this.ctx, this.params.reverbDecay);
      }, 180);
    }
  }

  /** Peak output level, 0–1, for the meter. */
  getLevel(): number {
    this.analyser.getFloatTimeDomainData(this.meterData);
    let peak = 0;
    for (const v of this.meterData) peak = Math.max(peak, Math.abs(v));
    return peak;
  }

  get activeVoices(): number {
    return this.voices.filter((v) => !v.dying).length;
  }

  private applyParams(immediate: boolean): void {
    const p = this.params;
    const t = this.ctx.currentTime;
    const set = (param: AudioParam, value: number) =>
      immediate ? param.setValueAtTime(value, t) : param.setTargetAtTime(value, t, 0.03);
    set(this.master.gain, Math.pow(clamp(p.volume, 0, 1), 2) * 1.6);
    set(this.dry.gain, 1 - p.reverbWet * 0.45);
    set(this.wet.gain, p.reverbWet * 1.4);
    set(this.preDelay.delayTime, clamp(p.reverbPreDelay, 0, 0.25));
    set(this.eqLow.gain, p.eqLow);
    set(this.eqMid.gain, p.eqMid);
    set(this.eqHigh.gain, p.eqHigh);
  }

  private nearestSample(note: number): number {
    let best = SAMPLE_NOTES[0].note;
    for (const { note: s } of SAMPLE_NOTES) if (Math.abs(s - note) < Math.abs(best - note)) best = s;
    return best;
  }

  private fade(v: Voice, t: number, tau: number, force = false): void {
    if (v.dying && tau >= 0.05 && !force) return;
    v.dying = true;
    v.released = true;
    if (v.start > t) {
      // Not started yet: cancel it outright.
      try {
        v.src.stop(t);
      } catch {
        /* already stopped */
      }
      return;
    }
    const g = v.amp.gain;
    if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
    else {
      const current = g.value;
      g.cancelScheduledValues(t);
      g.setValueAtTime(current, t);
    }
    g.setTargetAtTime(0, t, tau);
    try {
      v.src.stop(t + tau * 7 + 0.02);
    } catch {
      /* already stopped */
    }
  }

  private enforcePolyphony(t: number): void {
    const live = this.voices.filter((v) => !v.dying);
    if (live.length < MAX_VOICES) return;
    // Steal released voices first, oldest first.
    const victims = [...live.filter((v) => v.released), ...live.filter((v) => !v.released)];
    for (const v of victims.slice(0, live.length - MAX_VOICES + 1)) this.fade(v, t, 0.015);
  }
}
