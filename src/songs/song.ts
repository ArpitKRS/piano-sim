import { inPianoRange } from '../notes';

export type Hand = 'L' | 'R';
export type Genre = 'jazz' | 'ghibli-style' | 'imported';
export type Level = 'beginner' | 'intermediate' | 'advanced';

export const LEVELS: { value: Level; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

export interface SongNote {
  midi: number;
  start: number; // beats (quarter notes) from the start of the song
  dur: number; // beats
  hand: Hand;
  vel: number; // 0–1
}

export interface Song {
  id: string;
  title: string;
  composer: string;
  genre: Genre;
  difficulty: number; // 1 (beginner) – 5
  bpm: number; // quarter notes per minute at 100% speed
  beatsPerBar: number; // in quarter notes
  source: string;
  license: string;
  /** Built-in songs come in three arrangements; `family` groups them. Imported songs have neither. */
  level?: Level;
  family?: string;
  notes: SongNote[]; // sorted by start, then pitch
}

export type SongMeta = Omit<Song, 'notes'>;

const PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" → 60, "F#3" → 54, "Bb4" → 70. */
export function noteNumber(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note name "${name}"`);
  return (Number(m[3]) + 1) * 12 + PITCH_CLASS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

function parseDuration(text: string): number {
  const [a, b] = text.split('/');
  const v = b === undefined ? Number(a) : Number(a) / Number(b);
  if (!Number.isFinite(v) || v <= 0) throw new Error(`Bad duration "${text}"`);
  return v;
}

/**
 * Compact notation for writing arrangements by hand: whitespace-separated tokens played one after another.
 *   C4:1        a note lasting 1 beat (quarter note)     E4+G4:0.5  a chord lasting half a beat
 *   r:2         a rest of 2 beats                        A3:2/3     a triplet eighth (2/3 of a beat)
 *   C5:0.25~    tied into the next token's C5 (held across a bar line, not struck again)
 *   |           a bar line (ignored for timing; used to check that every bar has the right length)
 */
export function parseVoice(music: string, hand: Hand, vel = 0.7): { notes: SongNote[]; bars: number[] } {
  const notes: SongNote[] = [];
  const bars: number[] = [];
  let beat = 0;
  let barStart = 0;
  let tied = new Map<number, SongNote>(); // notes tied (~) into the next token
  for (const raw of music.split(/\s+/).filter(Boolean)) {
    if (raw === '|') {
      bars.push(beat - barStart);
      barStart = beat;
      continue;
    }
    const tie = raw.endsWith('~');
    const tok = tie ? raw.slice(0, -1) : raw;
    const sep = tok.lastIndexOf(':');
    if (sep <= 0) throw new Error(`Bad token "${raw}"`);
    const dur = parseDuration(tok.slice(sep + 1));
    const pitches = tok.slice(0, sep);
    const nextTied = new Map<number, SongNote>();
    if (pitches !== 'r') {
      for (const name of pitches.split('+')) {
        const midi = noteNumber(name);
        let note = tied.get(midi);
        if (note) note.dur += dur; // continuation of a tied note: no new key press
        else notes.push((note = { midi, start: beat, dur, hand, vel }));
        if (tie) nextTied.set(midi, note);
      }
    }
    tied = nextTied;
    beat += dur;
  }
  if (beat > barStart) bars.push(beat - barStart);
  return { notes, bars };
}

export const sortNotes = (notes: SongNote[]): SongNote[] =>
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);

export function defineSong(meta: SongMeta, voices: { hand: Hand; music: string; vel?: number }[]): Song {
  return { ...meta, notes: sortNotes(voices.flatMap((v) => parseVoice(v.music, v.hand, v.vel).notes)) };
}

export const songEnd = (song: Pick<Song, 'notes'>): number =>
  song.notes.reduce((end, n) => Math.max(end, n.start + n.dur), 0);

export const songSeconds = (song: Song): number => (songEnd(song) * 60) / song.bpm;

export function noteRange(song: Pick<Song, 'notes'>): [number, number] {
  let lo = 127;
  let hi = 0;
  for (const n of song.notes) {
    lo = Math.min(lo, n.midi);
    hi = Math.max(hi, n.midi);
  }
  return [lo, hi];
}

const MAX_NOTES = 40_000;

/** Validate untrusted song data (saved imports). Throws with a readable message. */
export function parseSong(data: unknown): Song {
  const d = (data ?? {}) as Record<string, unknown>;
  const str = (k: string, max = 200) => {
    if (typeof d[k] !== 'string' || (d[k] as string).length > max) throw new Error(`Song field "${k}" is missing or invalid.`);
    return d[k] as string;
  };
  const num = (k: string, lo: number, hi: number) => {
    const v = d[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`Song field "${k}" is out of range.`);
    return v;
  };
  const genre = str('genre');
  if (genre !== 'jazz' && genre !== 'ghibli-style' && genre !== 'imported') throw new Error('Unknown genre.');
  if (!Array.isArray(d.notes) || d.notes.length === 0 || d.notes.length > MAX_NOTES) throw new Error('Song has no notes, or too many.');
  const notes = d.notes.map((raw, i) => {
    const n = (raw ?? {}) as Record<string, unknown>;
    const ok =
      typeof n.midi === 'number' && Number.isInteger(n.midi) && inPianoRange(n.midi) &&
      typeof n.start === 'number' && Number.isFinite(n.start) && n.start >= 0 &&
      typeof n.dur === 'number' && Number.isFinite(n.dur) && n.dur > 0 && n.dur < 1000 &&
      (n.hand === 'L' || n.hand === 'R') &&
      typeof n.vel === 'number' && n.vel >= 0 && n.vel <= 1;
    if (!ok) throw new Error(`Note ${i + 1} is invalid.`);
    return { midi: n.midi, start: n.start, dur: n.dur, hand: n.hand, vel: n.vel } as SongNote;
  });
  return {
    id: str('id', 120),
    title: str('title'),
    composer: str('composer'),
    genre,
    difficulty: num('difficulty', 1, 5),
    bpm: num('bpm', 20, 400),
    beatsPerBar: num('beatsPerBar', 1, 16),
    source: str('source', 500),
    license: str('license'),
    notes: sortNotes(notes),
  };
}
