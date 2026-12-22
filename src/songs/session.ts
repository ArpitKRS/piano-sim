import { engine, piano } from '../instance';
import { useLearnPrefs } from '../state/store';
import { Judge, type JudgeStats, type NoteStatus } from './judge';
import { songEnd, type Hand, type Song, type SongNote } from './song';
import { Transport } from './transport';

const LOOKAHEAD_S = 0.12; // schedule audio this far ahead
const TICK_MS = 25;
const PLAY_WINDOW_S = 0.16; // ± timing window for a hit in play-along
const WAIT_EARLY_S = 0.45; // in wait mode, a press this early still counts
const FLASH_MS = 260;

export interface LearnState {
  song: Song | null;
  playing: boolean;
  waiting: boolean;
  finished: boolean;
  loop: { a: number; b: number } | null;
  stats: JudgeStats;
}

export interface KeyHints {
  hint: ReadonlyMap<number, Hand>; // keys the player should press now
  auto: ReadonlyMap<number, Hand>; // keys the song is playing by itself
  flash: ReadonlyMap<number, 'good' | 'bad'>;
}

const EMPTY_KEYS: KeyHints = { hint: new Map(), auto: new Map(), flash: new Map() };

/** First index whose note starts at or after `beat` (notes are sorted by start). */
export function lowerBound(notes: readonly SongNote[], beat: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].start < beat) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * One practice session: a song, the clock, audio scheduling for the notes the player isn't playing,
 * scoring for the notes they are, and the key hints shown on the piano.
 */
class LearnSession {
  readonly transport = new Transport(() => performance.now() / 1000);
  private song: Song | null = null;
  private practice: SongNote[] = [];
  private auto: SongNote[] = [];
  private practiceIndex = new Map<SongNote, number>();
  private judge = new Judge([]);
  private maxDur = 1;
  private schedBeat = 0;
  private offset: number | null = null;
  private active = false; // the player pressed play
  private waiting = false; // wait mode: stopped at a chord
  private finished = false;
  private loop: { a: number; b: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly flashes = new Map<number, { kind: 'good' | 'bad'; until: number }>();
  private state: LearnState;
  private keys: KeyHints = EMPTY_KEYS;
  private keysSig = '';
  private readonly listeners = new Set<() => void>();
  private readonly keyListeners = new Set<() => void>();

  constructor() {
    this.transport.setSpeed(useLearnPrefs.getState().speed);
    useLearnPrefs.subscribe((s, prev) => {
      if (s.speed !== prev.speed) this.transport.setSpeed(s.speed);
      if (s.mode !== prev.mode || s.hands !== prev.hands) this.rebuild(true);
    });
    piano.onPress((visual) => this.onUserPress(visual));
    this.state = this.makeState();
  }

  // ── Queries ──
  get current(): Song | null {
    return this.song;
  }
  get beatsPerBar(): number {
    return this.song?.beatsPerBar ?? 4;
  }
  /** The bar line at or before the first note. */
  get startBeat(): number {
    const first = this.song?.notes[0]?.start ?? 0;
    return Math.floor(first / this.beatsPerBar) * this.beatsPerBar;
  }
  get endBeat(): number {
    return this.song ? songEnd(this.song) : 0;
  }
  beat(): number {
    return this.transport.beat();
  }
  statusOf(note: SongNote): NoteStatus | undefined {
    const i = this.practiceIndex.get(note);
    return i === undefined ? undefined : this.judge.status[i];
  }
  isPractice(note: SongNote): boolean {
    return this.practiceIndex.has(note);
  }

  // ── Commands ──
  load(song: Song): void {
    this.pause();
    this.song = song;
    this.transport.setBpm(song.bpm);
    this.loop = null;
    this.rebuild(false);
    this.rewind();
    this.startTimer();
  }

  close(): void {
    this.pause();
    this.song = null;
    this.rebuild(false);
    this.stopTimer();
    this.updateKeys();
  }

  play(): void {
    if (!this.song) return;
    if (this.finished) this.rewind();
    void engine.resume();
    this.active = true;
    if (!this.waiting) this.transport.play();
    this.schedBeat = this.beat();
    this.startTimer();
    this.emit();
  }

  pause(): void {
    this.active = false;
    this.waiting = false;
    this.transport.pause();
    engine.stopScheduled();
    this.schedBeat = this.beat();
    this.emit();
  }

  toggle(): void {
    if (this.active) this.pause();
    else this.play();
  }

  /** Back to the start (or loop start), with a one-bar count-in if enabled. */
  rewind(): void {
    const start = this.loop?.a ?? this.startBeat;
    this.judge.resetStats();
    this.seek(useLearnPrefs.getState().countIn ? start - this.beatsPerBar : start);
  }

  seek(beat: number): void {
    this.transport.seek(beat);
    this.waiting = false;
    if (this.active && !this.transport.playing) this.transport.play();
    engine.stopScheduled();
    this.schedBeat = beat;
    this.judge.resetFrom(beat);
    this.finished = false;
    this.emit();
    this.updateKeys();
  }

  /** Loop whole bars from the bar containing `fromBeat` to the end of the bar containing `toBeat`. */
  setLoop(fromBeat: number, toBeat: number): void {
    const bpb = this.beatsPerBar;
    const a = Math.max(this.startBeat, Math.floor(fromBeat / bpb) * bpb);
    const b = Math.max(a + bpb, Math.ceil((toBeat + 1e-6) / bpb) * bpb);
    this.loop = { a, b };
    this.emit();
  }

  clearLoop(): void {
    this.loop = null;
    this.emit();
  }

  // ── Subscriptions (useSyncExternalStore) ──
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = (): LearnState => this.state;
  subscribeKeys = (fn: () => void) => {
    this.keyListeners.add(fn);
    return () => this.keyListeners.delete(fn);
  };
  getKeys = (): KeyHints => this.keys;

  // ── Internals ──
  private rebuild(keepPosition: boolean): void {
    const { mode, hands } = useLearnPrefs.getState();
    const notes = this.song?.notes ?? [];
    const practise = (n: SongNote) => mode !== 'listen' && (hands === 'both' || n.hand === hands);
    this.practice = notes.filter(practise);
    this.auto = notes.filter((n) => !practise(n));
    this.practiceIndex = new Map(this.practice.map((n, i) => [n, i]));
    this.judge = new Judge(this.practice);
    this.maxDur = notes.reduce((m, n) => Math.max(m, n.dur), 1);
    if (keepPosition && this.song) this.seek(this.beat());
    else this.emit();
  }

  private beatsFor(seconds: number): number {
    return seconds * this.transport.beatsPerSecond;
  }

  private onUserPress(visual: number): void {
    const mode = useLearnPrefs.getState().mode;
    if (!this.song || mode === 'listen' || !this.active) return;
    const beat = this.beat();
    if (mode === 'wait') {
      const gate = this.judge.gate();
      const hit = this.judge.pressWait(visual, beat, this.beatsFor(WAIT_EARLY_S));
      this.flash(visual, hit !== null);
      if (hit !== null && this.waiting && this.judge.gate() > gate) {
        this.waiting = false;
        this.transport.play();
      }
    } else {
      this.flash(visual, this.judge.pressPlay(visual, beat, this.beatsFor(PLAY_WINDOW_S)) !== null);
    }
    this.emit();
  }

  private flash(note: number, good: boolean): void {
    this.flashes.set(note, { kind: good ? 'good' : 'bad', until: performance.now() + FLASH_MS });
    this.updateKeys();
  }

  private tick = (): void => {
    if (this.song && this.active) {
      const mode = useLearnPrefs.getState().mode;
      let beat = this.beat();
      if (this.loop && beat >= this.loop.b) {
        this.seek(this.loop.a);
        beat = this.loop.a;
      }
      if (mode === 'wait' && this.transport.playing && beat >= this.judge.gate()) {
        const gate = this.judge.gate();
        this.transport.pause();
        this.transport.seek(gate);
        this.waiting = true;
        this.emit();
      }
      if (mode === 'play' && this.judge.sweepMisses(beat, this.beatsFor(PLAY_WINDOW_S)).length) this.emit();
      this.scheduleAhead();
      if (beat > this.endBeat + 0.5 && (mode !== 'wait' || this.judge.finished)) {
        this.active = false;
        this.transport.pause();
        this.finished = true;
        this.emit();
      }
    }
    this.updateKeys();
  };

  /** Map the performance clock onto the audio clock, so what you hear matches what you see. */
  private syncClock(): void {
    const ctx = engine.ctx;
    const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
    const off =
      ts?.contextTime && ts.performanceTime
        ? ts.contextTime - ts.performanceTime / 1000
        : ctx.currentTime - performance.now() / 1000;
    this.offset = this.offset === null ? off : this.offset + (off - this.offset) * 0.1;
  }

  private audioTime(beat: number): number {
    return this.transport.timeOfBeat(beat) + (this.offset ?? 0);
  }

  private scheduleAhead(): void {
    if (!this.transport.playing) return;
    this.syncClock();
    const mode = useLearnPrefs.getState().mode;
    let horizon = this.transport.beat(performance.now() / 1000 + LOOKAHEAD_S);
    if (mode === 'wait') horizon = Math.min(horizon, this.judge.gate());
    if (this.loop) horizon = Math.min(horizon, this.loop.b);
    if (horizon <= this.schedBeat) return;

    // Count-in clicks during the bar before the start.
    const countEnd = this.loop?.a ?? this.startBeat;
    for (let b = Math.ceil(this.schedBeat); b < horizon && b < countEnd; b++) {
      if (b >= countEnd - this.beatsPerBar) engine.click(this.audioTime(b), (b - countEnd) % this.beatsPerBar === 0);
    }

    const level = mode === 'listen' ? 1 : 0.8; // accompaniment sits under the player
    for (let i = lowerBound(this.auto, this.schedBeat); i < this.auto.length && this.auto[i].start < horizon; i++) {
      const n = this.auto[i];
      engine.schedule(n.midi, n.vel * level, this.audioTime(n.start), n.dur / this.transport.beatsPerSecond);
    }
    this.schedBeat = horizon;
  }

  private updateKeys(): void {
    const hint = new Map<number, Hand>();
    const auto = new Map<number, Hand>();
    const flash = new Map<number, 'good' | 'bad'>();
    const song = this.song;
    if (song) {
      const beat = this.beat();
      const mode = useLearnPrefs.getState().mode;
      if (this.active) {
        for (let i = lowerBound(this.auto, beat - this.maxDur); i < this.auto.length && this.auto[i].start <= beat; i++) {
          const n = this.auto[i];
          if (beat < n.start + n.dur) auto.set(n.midi, n.hand);
        }
      }
      if (mode === 'wait') {
        for (const i of this.judge.gateNotes()) hint.set(this.practice[i].midi, this.practice[i].hand);
      } else if (mode === 'play') {
        const soon = beat + this.beatsFor(0.12);
        for (let i = lowerBound(this.practice, beat - this.maxDur); i < this.practice.length && this.practice[i].start <= soon; i++) {
          const n = this.practice[i];
          if (beat < n.start + n.dur && this.judge.status[i] !== 'missed') hint.set(n.midi, n.hand);
        }
      }
    }
    const now = performance.now();
    for (const [note, f] of this.flashes) {
      if (f.until > now) flash.set(note, f.kind);
      else this.flashes.delete(note);
    }
    const sig = [...hint].join() + '|' + [...auto].join() + '|' + [...flash].join();
    if (sig === this.keysSig) return;
    this.keysSig = sig;
    this.keys = { hint, auto, flash };
    for (const fn of this.keyListeners) fn();
  }

  private startTimer(): void {
    this.timer ??= setInterval(this.tick, TICK_MS);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private makeState(): LearnState {
    return {
      song: this.song,
      playing: this.active,
      waiting: this.waiting,
      finished: this.finished,
      loop: this.loop,
      stats: this.judge.stats,
    };
  }

  private emit(): void {
    this.state = this.makeState();
    for (const fn of this.listeners) fn();
  }
}

export const learn = new LearnSession();

if (import.meta.env.DEV) (window as unknown as { __learn: LearnSession }).__learn = learn;
