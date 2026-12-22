import { isBlack, PIANO_NOTES } from './notes';

/** Horizontal geometry of the 88 keys, in % of the keyboard width. Shared by the piano and the falling notes. */
export interface KeyGeom {
  note: number;
  black: boolean;
  left: number; // %
  width: number; // %
}

const WHITE_COUNT = PIANO_NOTES.filter((n) => !isBlack(n)).length;
const WHITE_W = 100 / WHITE_COUNT;
const BLACK_W = WHITE_W * 0.58;
/** Real black keys sit off-centre: C# and F# lean left, D# and A# lean right. */
const BLACK_OFFSET: Record<number, number> = { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 };

export const KEYS: readonly KeyGeom[] = (() => {
  const out: KeyGeom[] = [];
  let whiteIndex = 0;
  for (const note of PIANO_NOTES) {
    if (!isBlack(note)) {
      out.push({ note, black: false, left: whiteIndex * WHITE_W, width: WHITE_W });
      whiteIndex++;
    } else {
      out.push({ note, black: true, left: whiteIndex * WHITE_W - BLACK_W / 2 + BLACK_OFFSET[note % 12] * WHITE_W, width: BLACK_W });
    }
  }
  return out;
})();

export const KEY_GEOM: ReadonlyMap<number, KeyGeom> = new Map(KEYS.map((k) => [k.note, k]));
