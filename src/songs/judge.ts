import type { SongNote } from './song';

export type NoteStatus = 'pending' | 'hit' | 'missed' | 'skipped';

export interface JudgeStats {
  total: number;
  hits: number;
  misses: number;
  wrong: number;
  streak: number;
  best: number;
  /** Mean absolute timing error of hits in beats (play-along only). */
  meanOffset: number;
}

/** Notes starting within this many beats of each other count as one chord. */
const CHORD_EPS = 0.06;

/**
 * Scores the notes the player is practising. Pure: callers pass the current song position in beats.
 *  - Wait mode: `gate()` is where the song must stop until every note of that chord is pressed.
 *  - Play-along: a press within ±window of a note's start is a hit; notes that slip past are misses.
 */
export class Judge {
  readonly status: NoteStatus[];
  private wrong = 0;
  private streak = 0;
  private best = 0;
  private offsetSum = 0;

  constructor(readonly notes: readonly SongNote[]) {
    this.status = notes.map(() => 'pending');
  }

  /** Forget results from `beat` on (after a seek or loop); notes before it no longer count. */
  resetFrom(beat: number): void {
    this.notes.forEach((n, i) => {
      this.status[i] = n.start < beat - CHORD_EPS ? 'skipped' : 'pending';
    });
    this.streak = 0;
  }

  resetStats(): void {
    this.wrong = 0;
    this.streak = 0;
    this.best = 0;
    this.offsetSum = 0;
  }

  /** Start (beats) of the earliest note still to play, or Infinity when done. */
  gate(): number {
    const i = this.status.indexOf('pending');
    return i < 0 ? Infinity : this.notes[i].start;
  }

  /** Indices of the pending notes that make up the chord at the gate. */
  gateNotes(): number[] {
    const gate = this.gate();
    const out: number[] = [];
    for (let i = 0; i < this.notes.length; i++) {
      if (this.notes[i].start > gate + CHORD_EPS) break;
      if (this.status[i] === 'pending') out.push(i);
    }
    return out;
  }

  /** Wait mode: accept the press if it is part of the gate chord and the song is within `early` beats of it. */
  pressWait(midi: number, beat: number, early: number): number | null {
    if (this.gate() - beat > early) return this.miss();
    const i = this.gateNotes().find((j) => this.notes[j].midi === midi);
    return i === undefined ? this.miss() : this.hit(i, 0);
  }

  /** Play-along: hit the closest pending note of this pitch within ±window beats. */
  pressPlay(midi: number, beat: number, window: number): number | null {
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.start > beat + window) break;
      if (this.status[i] !== 'pending' || n.midi !== midi) continue;
      const dist = Math.abs(n.start - beat);
      if (dist <= window && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    }
    return best < 0 ? this.miss() : this.hit(best, bestDist);
  }

  /** Play-along: mark pending notes whose window has passed as missed. Returns their indices. */
  sweepMisses(beat: number, window: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.notes.length; i++) {
      if (this.notes[i].start >= beat - window) break;
      if (this.status[i] === 'pending') {
        this.status[i] = 'missed';
        this.streak = 0;
        out.push(i);
      }
    }
    return out;
  }

  get stats(): JudgeStats {
    let hits = 0;
    let misses = 0;
    let total = 0;
    for (const s of this.status) {
      if (s === 'skipped') continue;
      total++;
      if (s === 'hit') hits++;
      else if (s === 'missed') misses++;
    }
    return { total, hits, misses, wrong: this.wrong, streak: this.streak, best: this.best, meanOffset: hits ? this.offsetSum / hits : 0 };
  }

  get finished(): boolean {
    return !this.status.includes('pending');
  }

  private hit(i: number, offset: number): number {
    this.status[i] = 'hit';
    this.streak++;
    this.best = Math.max(this.best, this.streak);
    this.offsetSum += offset;
    return i;
  }

  private miss(): null {
    this.wrong++;
    return null;
  }
}
