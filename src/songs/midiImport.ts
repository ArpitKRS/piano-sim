import { inPianoRange } from '../notes';
import { sortNotes, type Hand, type Song, type SongMeta, type SongNote } from './song';

/** The parts of a parsed MIDI file (as produced by @tonejs/midi) that we use. */
export interface MidiLike {
  header: {
    ppq: number;
    tempos: { bpm: number }[];
    timeSignatures: { timeSignature: number[] }[];
    name?: string;
  };
  tracks: {
    name: string;
    channel: number;
    instrument?: { percussion?: boolean };
    notes: { midi: number; ticks: number; durationTicks: number; velocity: number }[];
  }[];
}

const RIGHT = /\b(right|rh|up|upper|treble|melody|lead|sopran)/i;
const LEFT = /\b(left|lh|down|lower|bass)/i;
const MAX_NOTES = 40_000;

/**
 * Convert a MIDI file into a song. Drum tracks are dropped. Hands come from track names ("left", "bass",
 * "up:"…), else the highest-sounding track is the right hand, else a single track is split at middle C.
 */
export function songFromMidi(midi: MidiLike, meta: Omit<SongMeta, 'bpm' | 'beatsPerBar'>): Song {
  const ppq = midi.header.ppq || 480;
  const tracks = midi.tracks.filter((t) => t.notes.length > 0 && t.channel !== 9 && !t.instrument?.percussion);
  if (!tracks.length) throw new Error('This MIDI file has no piano notes.');

  const avg = (t: MidiLike['tracks'][number]) => t.notes.reduce((s, n) => s + n.midi, 0) / t.notes.length;
  const named = tracks.map((t) => (RIGHT.test(t.name) ? 'R' : LEFT.test(t.name) ? 'L' : null));
  const byPitch = [...tracks].sort((a, b) => avg(b) - avg(a));
  const handOf = (ti: number, note: number): Hand => {
    if (named[ti]) return named[ti]!;
    if (tracks.length === 1) return note >= 60 ? 'R' : 'L';
    return tracks[ti] === byPitch[0] ? 'R' : 'L';
  };

  const seen = new Set<string>();
  const notes: SongNote[] = [];
  tracks.forEach((t, ti) => {
    for (const n of t.notes) {
      if (!inPianoRange(n.midi)) continue;
      const start = n.ticks / ppq;
      const key = `${n.midi}@${n.ticks}`;
      if (seen.has(key)) continue; // the same note doubled across tracks
      seen.add(key);
      notes.push({
        midi: n.midi,
        start,
        dur: Math.max(n.durationTicks / ppq, 1 / 16),
        hand: handOf(ti, n.midi),
        vel: Math.min(1, Math.max(0.15, n.velocity || 0.7)),
      });
    }
  });
  if (!notes.length) throw new Error('No notes in the piano range were found.');
  if (notes.length > MAX_NOTES) throw new Error('This MIDI file is too long.');

  const ts = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  const beatsPerBar = Math.max(1, Math.min(16, (ts[0] * 4) / (ts[1] || 4)));
  const bpm = Math.round(Math.min(300, Math.max(30, midi.header.tempos[0]?.bpm ?? 120)));
  return { ...meta, bpm, beatsPerBar, notes: sortNotes(notes) };
}
