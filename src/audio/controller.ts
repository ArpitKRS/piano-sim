import { inPianoRange } from '../notes';

/** What the controller needs from the sound engine. */
export interface SoundEngine {
  noteOn(note: number, velocity: number): void;
  noteOff(note: number): void;
  allNotesOff(): void;
}

export interface PianoSnapshot {
  /** Keys shown as pressed (visual notes, before transpose). */
  pressed: ReadonlySet<number>;
  pedal: boolean;
}

/**
 * Routes presses from every input (computer keyboard, mouse/touch, MIDI) to the engine and models the
 * sustain pedal. Each press is tracked by a source id so a release always stops the note that press
 * started, even if transpose or octave changed in between, or Shift was let go first.
 */
export class PianoController {
  transpose = 0;

  private readonly sources = new Map<string, { visual: number; sounded: number }>();
  private readonly heldSounded = new Map<number, number>();
  private readonly sustained = new Set<number>();
  private readonly pedalSources = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private readonly pressListeners = new Set<(visual: number, sourceId: string) => void>();
  private snapshot: PianoSnapshot = { pressed: new Set(), pedal: false };

  constructor(private readonly engine: SoundEngine) {}

  /** Press a key. Returns false if the sounded note is outside the piano. */
  press(sourceId: string, visual: number, velocity: number): boolean {
    if (this.sources.has(sourceId)) this.release(sourceId);
    const sounded = visual + this.transpose;
    if (!inPianoRange(sounded)) return false;
    this.sources.set(sourceId, { visual, sounded });
    this.heldSounded.set(sounded, (this.heldSounded.get(sounded) ?? 0) + 1);
    this.sustained.delete(sounded);
    this.engine.noteOn(sounded, velocity);
    this.emit();
    for (const fn of this.pressListeners) fn(visual, sourceId);
    return true;
  }

  /** Be told about every key press (visual note), e.g. to score song practice. */
  onPress(fn: (visual: number, sourceId: string) => void): () => void {
    this.pressListeners.add(fn);
    return () => this.pressListeners.delete(fn);
  }

  release(sourceId: string): void {
    const src = this.sources.get(sourceId);
    if (!src) return;
    this.sources.delete(sourceId);
    const count = (this.heldSounded.get(src.sounded) ?? 1) - 1;
    if (count > 0) {
      this.heldSounded.set(src.sounded, count);
    } else {
      this.heldSounded.delete(src.sounded);
      if (this.pedalDown) this.sustained.add(src.sounded);
      else this.engine.noteOff(src.sounded);
    }
    this.emit();
  }

  /** Release every press whose source id starts with `prefix` (e.g. 'kb:' when the window loses focus). */
  releaseByPrefix(prefix: string): void {
    for (const id of [...this.sources.keys()]) if (id.startsWith(prefix)) this.release(id);
  }

  isHeld(sourceId: string): boolean {
    return this.sources.has(sourceId);
  }

  get pedalDown(): boolean {
    return this.pedalSources.size > 0;
  }

  isPedalSourceDown(source: string): boolean {
    return this.pedalSources.has(source);
  }

  /** Several pedals (computer keyboard, MIDI devices) can hold sustain; it lifts when all are up. */
  setPedal(source: string, down: boolean): void {
    const was = this.pedalDown;
    if (down) this.pedalSources.add(source);
    else this.pedalSources.delete(source);
    if (was && !this.pedalDown) {
      for (const note of this.sustained) if (!this.heldSounded.has(note)) this.engine.noteOff(note);
      this.sustained.clear();
    }
    if (was !== this.pedalDown) this.emit();
  }

  /** Panic: silence everything and forget all presses and pedals. */
  reset(): void {
    this.sources.clear();
    this.heldSounded.clear();
    this.sustained.clear();
    this.pedalSources.clear();
    this.engine.allNotesOff();
    this.emit();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): PianoSnapshot => this.snapshot;

  private emit(): void {
    const pressed = new Set<number>();
    for (const s of this.sources.values()) pressed.add(s.visual);
    this.snapshot = { pressed, pedal: this.pedalDown };
    for (const fn of this.listeners) fn();
  }
}
