/** MIDI note helpers for an 88-key piano (A0 = 21 … C8 = 108). */
export const LOWEST_NOTE = 21;
export const HIGHEST_NOTE = 108;
export const MIDDLE_C = 60;

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

export const isBlack = (note: number): boolean => BLACK_PCS.has(((note % 12) + 12) % 12);
export const inPianoRange = (note: number): boolean => note >= LOWEST_NOTE && note <= HIGHEST_NOTE;
export const noteName = (note: number): string => `${NAMES[((note % 12) + 12) % 12]}${Math.floor(note / 12) - 1}`;
export const noteFrequency = (note: number): number => 440 * Math.pow(2, (note - 69) / 12);

/** All 88 piano notes in ascending order. */
export const PIANO_NOTES: readonly number[] = Array.from(
  { length: HIGHEST_NOTE - LOWEST_NOTE + 1 },
  (_, i) => LOWEST_NOTE + i,
);

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
