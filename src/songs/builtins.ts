import { defineSong, type Genre, type Level, type Song } from './song';

/*
 * Built-in songs, each in three arrangements (beginner / intermediate / advanced).
 * Every note sits between C3 and C5 so a whole song fits the two-hand computer-keyboard layout:
 *   left hand  C3–B3 (Q row: q … u, black keys on the number row)
 *   right hand C4–C5 (Z row: z … ,, black keys on the A row)
 * Notation: see parseVoice in song.ts.
 */

interface FamilyMeta {
  id: string;
  title: string;
  composer: string;
  genre: Genre;
  beatsPerBar: number;
  source: string;
  license: string;
}

interface VersionSpec {
  level: Level;
  difficulty: number;
  bpm: number;
  rh: string;
  lh: string;
}

export interface Version {
  level: Level;
  song: Song;
  rh: string;
  lh: string;
}

export interface SongFamily extends FamilyMeta {
  /** Always beginner, intermediate, advanced — in that order. */
  versions: Version[];
}

const bars = (...b: string[]): string => b.join(' | ');

function family(meta: FamilyMeta, vel: { rh: number; lh: number }, specs: VersionSpec[]): SongFamily {
  return {
    ...meta,
    versions: specs.map((s) => ({
      level: s.level,
      rh: s.rh,
      lh: s.lh,
      song: defineSong(
        {
          id: `${meta.id}-${s.level}`,
          title: meta.title,
          composer: meta.composer,
          genre: meta.genre,
          difficulty: s.difficulty,
          bpm: s.bpm,
          beatsPerBar: meta.beatsPerBar,
          source: meta.source,
          license: meta.license,
          level: s.level,
          family: meta.id,
        },
        [
          { hand: 'R', music: s.rh, vel: vel.rh },
          { hand: 'L', music: s.lh, vel: vel.lh },
        ],
      ),
    })),
  };
}

// ── When the Saints Go Marching In ─ traditional (public domain), C major, 4/4 ──────────────────────────
// Harmony per bar: (pickup) C C C C C C G7 | G7 C C7 F C C G7 C

const saintsB_RH = `
  r:1 C4:1 E4:1 F4:1 | G4:4 | r:1 C4:1 E4:1 F4:1 | G4:4 | r:1 C4:1 E4:1 F4:1 | G4:2 E4:2 | C4:2 E4:2 | D4:4 |
  r:2 E4:1 D4:1 | C4:4 | E4:2 G4:2 | F4:4 | r:1 C4:1 E4:1 F4:1 | G4:2 E4:2 | C4:2 D4:2 | C4:4`;
const saintsB_LH = bars('r:4', 'C3:4', 'C3:4', 'C3:4', 'C3:4', 'C3:4', 'C3:4', 'G3:4', 'G3:4', 'C3:4', 'C3:4', 'F3:4', 'C3:4', 'C3:4', 'G3:4', 'C3:4');

const saintsI_RH = `
  r:1 C4:1 E4:1 F4:1 | G4:4 | r:1 C4:1 E4:1 F4:1 | G4:4 | r:1 C4:1 E4:1 F4:1 | G4:2 E4:2 | C4:2 E4:2 | D4:4 |
  r:1 E4:1 E4:1 D4:1 | C4:3 C4:1 | E4:2 G4:1 G4:1 | F4:4 | r:1 C4:1 E4:1 F4:1 | G4:2 E4:2 | C4:2 D4:2 | C4:4`;
const sC = 'C3:2 G3:2';
const sG7 = 'G3:2 D3:2';
const saintsI_LH = bars('r:4', sC, sC, sC, sC, sC, sC, sG7, 'G3:2 F3:2', sC, 'C3:2 A#3:2', 'F3:2 A3:2', sC, sC, sG7, 'C3+E3+G3:4');

// Advanced: melody in thirds and triads, swung blues fills, walking bass.
const saintsA_RH = bars(
  'r:1 C4:1 E4:1 F4:1',
  'C4+E4+G4:2 r:1 A#4:2/3 A4:1/3',
  'G4:1 C4:1 E4:1 F4:1',
  'C4+E4+G4:2 r:1 E4:2/3 G4:1/3',
  'A4:1 C4:1 E4:1 F4:1',
  'C4+G4:2 C4+E4:2',
  'C4:2 C4+E4:2',
  'D4:2 r:1 D#4:1',
  'r:1 C4+E4:1 C4+E4:1 D4:1',
  'C4:3 C4:1',
  'C4+E4:2 E4+G4:1 E4+G4:1',
  'C4+F4:3 r:1',
  'r:1 C4:1 E4:1 F4:1',
  'C4+E4+G4:2 C4+E4:2',
  'C4+E4:2 D4+F4:2',
  'C4+E4+G4+C5:4',
);
const saintsA_LH = bars(
  'r:1 G3:1 A3:1 B3:1',
  'C3:1 E3:1 G3:1 A3:1',
  'A#3:1 A3:1 G3:1 E3:1',
  'C3:1 E3:1 G3:1 A3:1',
  'A#3:1 A3:1 G3:1 E3:1',
  'C3:1 E3:1 G3:1 E3:1',
  'C3:1 E3:1 G3:1 G#3:1',
  'G3:1 B3:1 D3:1 F3:1',
  'G3:1 F3:1 E3:1 D3:1',
  'C3:1 E3:1 G3:1 A3:1',
  'A#3:1 G3:1 E3:1 C3:1',
  'F3:1 A3:1 F#3:1 A3:1',
  'G3:1 E3:1 C3:1 E3:1',
  'C3:1 E3:1 G3:1 A3:1',
  'G3:1 F3:1 E3:1 D3:1',
  'C3+E3+G3:4',
);

const saints = family(
  {
    id: 'saints',
    title: 'When the Saints Go Marching In',
    composer: 'Traditional',
    genre: 'jazz',
    beatsPerBar: 4,
    source: 'Arranged for Ivory',
    license: 'Public domain melody',
  },
  { rh: 0.72, lh: 0.55 },
  [
    { level: 'beginner', difficulty: 1, bpm: 92, rh: saintsB_RH, lh: saintsB_LH },
    { level: 'intermediate', difficulty: 2, bpm: 108, rh: saintsI_RH, lh: saintsI_LH },
    { level: 'advanced', difficulty: 3, bpm: 126, rh: saintsA_RH, lh: saintsA_LH },
  ],
);

// ── The Entertainer ─ Scott Joplin, 1902 (public domain). A section, set in A♭ major so the tune tops out at C5.
// The chromatic lead-in (B♭3 B3) falls below C4, so the left hand plays it.
// Harmony per bar: (lead-in) A♭ A♭ E♭7 A♭ A♭ B♭7 B♭7 E♭7 A♭ A♭ E♭7 A♭ A♭ A♭ E♭7 A♭

const LEAD_IN = 'A#3:0.25 B3:0.25';
const entHook = (low: string) => `C4:0.25 ${low}:0.5 C4:0.25 ${low}:0.5 C4:0.25 ${low}:0.25~`;

const entB_RH = bars(
  'r:2',
  'C4:0.5 G#4:0.5 C4:0.5 G#4:0.5', 'G#4:1 A#4:0.5 C5:0.5', 'G#4:0.5 C5:0.5 A#4:1', 'G#4:2',
  'C4:0.5 G#4:0.5 C4:0.5 G#4:0.5', 'G#4:1 F4:0.5 D#4:0.5', 'G#4:0.5 C5:0.5 A#4:1', 'A#4:2',
  'C4:0.5 G#4:0.5 C4:0.5 G#4:0.5', 'G#4:1 A#4:0.5 C5:0.5', 'G#4:0.5 C5:0.5 A#4:1', 'G#4:2',
  'G#4:0.5 A#4:0.5 C5:1', 'A#4:0.5 G#4:0.5 C5:1', 'A#4:0.5 C5:0.5 G4:0.5 A#4:0.5', 'G#4:2',
);
const entB_LH = bars(
  'r:1 A#3:0.5 B3:0.5',
  'G#3:2', 'G#3:2', 'D#3:2', 'G#3:1 A#3:0.5 B3:0.5',
  'G#3:2', 'A#3:2', 'A#3:2', 'D#3:1 A#3:0.5 B3:0.5',
  'G#3:2', 'G#3:2', 'D#3:2', 'G#3:2',
  'G#3:2', 'G#3:2', 'D#3:2', 'G#3:2',
);

const entRun = 'G#4:1 G#4:0.25 A#4:0.25 B4:0.25 C5:0.25';
const entTurn = 'G#4:0.25 A#4:0.25 C5:0.5 G4:0.25 A#4:0.5 G#4:0.25~';
const entI_RH = bars(
  'r:2',
  entHook('G#4'), entRun, entTurn, 'G#4:1.5 r:0.5',
  entHook('G#4'), 'G#4:1 F4:0.25 D#4:0.25 D4:0.25 F4:0.25', 'G#4:0.25 C5:0.5 A#4:0.25 G#4:0.25 F4:0.25 A#4:0.5~', 'A#4:1.5 r:0.5',
  entHook('G#4'), entRun, entTurn, 'G#4:1 r:1',
  'G#4:0.25 A#4:0.25 C5:0.25 G#4:0.25 A#4:0.25 C5:0.5 G#4:0.25',
  'A#4:0.25 G#4:0.25 C5:0.25 G#4:0.25 A#4:0.25 C5:0.5 G#4:0.25',
  'A#4:0.25 G#4:0.25 C5:0.25 G#4:0.25 A#4:0.25 C5:0.25 G4:0.25 A#4:0.25',
  'G#4:2',
);
const qAb = 'C3:1 D#3+G#3:1';
const qEb7 = 'D#3:1 G3+A#3:1';
const qBb7 = 'D3:1 G#3+A#3:1';
const entI_LH = bars(
  `r:1.5 ${LEAD_IN}`,
  qAb, qAb, qEb7, `C3:1 r:0.5 ${LEAD_IN}`,
  qAb, qBb7, qBb7, `D#3:1 r:0.5 ${LEAD_IN}`,
  qAb, qAb, qEb7, qAb,
  qAb, qAb, qEb7, 'C3+D#3+G#3:2',
);

// Advanced: harmony under the tune and an eighth-note ragtime "oom-pah" left hand.
const entRunA = 'D#4+G#4:1 G#4:0.25 A#4:0.25 B4:0.25 C5:0.25';
const entTurnA = 'G#4:0.25 A#4:0.25 D#4+C5:0.5 G4:0.25 C#4+A#4:0.5 C4+G#4:0.25~';
const entA_RH = bars(
  'r:2',
  entHook('D#4+G#4'), entRunA, entTurnA, 'C4+G#4:1.5 r:0.5',
  entHook('D#4+G#4'), 'D4+G#4:1 F4:0.25 D#4:0.25 D4:0.25 F4:0.25', 'G#4:0.25 D4+C5:0.5 A#4:0.25 G#4:0.25 F4:0.25 D4+A#4:0.5~', 'G4+A#4:1.5 r:0.5',
  entHook('D#4+G#4'), entRunA, entTurnA, 'C4+G#4:1 r:1',
  'G#4:0.25 A#4:0.25 C5:0.25 G#4:0.25 A#4:0.25 D#4+C5:0.5 G#4:0.25',
  'A#4:0.25 G#4:0.25 C5:0.25 G#4:0.25 A#4:0.25 D#4+C5:0.5 G#4:0.25',
  'A#4:0.25 G#4:0.25 C5:0.25 G#4:0.25 A#4:0.25 C5:0.25 G4:0.25 C#4+A#4:0.25',
  'C4+D#4+G#4+C5:2',
);
const eAb = 'C3:0.5 D#3+G#3:0.5 C3:0.5 D#3+G#3:0.5';
const eEb7 = 'D#3:0.5 G3+A#3:0.5 C#3:0.5 G3+A#3:0.5';
const eBb7 = 'D3:0.5 G#3+A#3:0.5 F3:0.5 G#3+A#3:0.5';
const entA_LH = bars(
  `r:1.5 ${LEAD_IN}`,
  eAb, eAb, eEb7, `C3:0.5 D#3+G#3:0.5 C3:0.5 ${LEAD_IN}`,
  eAb, eBb7, eBb7, `D#3:0.5 G3+A#3:0.5 C#3:0.5 ${LEAD_IN}`,
  eAb, eAb, eEb7, eAb,
  eAb, eAb, eEb7, 'C3+D#3+G#3:2',
);

const entertainer = family(
  {
    id: 'entertainer',
    title: 'The Entertainer',
    composer: 'Scott Joplin, 1902',
    genre: 'jazz',
    beatsPerBar: 2,
    source: 'A section in A♭ major, arranged for Ivory',
    license: 'Public domain composition',
  },
  { rh: 0.75, lh: 0.5 },
  [
    { level: 'beginner', difficulty: 2, bpm: 60, rh: entB_RH, lh: entB_LH },
    { level: 'intermediate', difficulty: 3, bpm: 68, rh: entI_RH, lh: entI_LH },
    { level: 'advanced', difficulty: 5, bpm: 80, rh: entA_RH, lh: entA_LH },
  ],
);

// ── Hillside Wind ─ original waltz in the spirit of Studio Ghibli film scores. C major, 3/4 ───────────────
// Harmony per bar: F G Em Am Dm G C C | F G Em Am Dm G7 C C | F G C C

const HILL_CHORDS = ['F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C', 'F', 'G', 'Em', 'Am', 'Dm', 'G7', 'C', 'C', 'F', 'G', 'C'] as const;
type HillChord = (typeof HILL_CHORDS)[number];
const HILL_ROOT: Record<HillChord, string> = { F: 'F3', G: 'G3', Em: 'E3', Am: 'A3', Dm: 'D3', G7: 'G3', C: 'C3' };
const HILL_VOICING: Record<HillChord, [string, string, string]> = {
  F: ['C3', 'F3', 'A3'],
  G: ['D3', 'G3', 'B3'],
  Em: ['E3', 'G3', 'B3'],
  Am: ['C3', 'E3', 'A3'],
  Dm: ['D3', 'F3', 'A3'],
  G7: ['D3', 'F3', 'B3'],
  C: ['C3', 'E3', 'G3'],
};

const hillB_RH = `
  A4:2 C5:1 | B4:2 G4:1 | G4:2 B4:1 | A4:2 E4:1 | D4:1 F4:1 A4:1 | G4:3 | E4:3 | C4:1 E4:1 G4:1 |
  A4:2 C5:1 | B4:2 C5:1 | B4:2 G4:1 | A4:2 C5:1 | A4:1 F4:1 D4:1 | G4:2 D4:1 | C4:3 | E4:1 G4:1 C5:1 |
  C5:1 A4:1 F4:1 | G4:2 B4:1 | C5:3~ | C5:3`;
const hillB_LH = bars(...HILL_CHORDS.map((c) => `${HILL_ROOT[c]}:3`), 'C3:3');

const hillI_RH = `
  A4:1.5 B4:0.5 C5:1 | B4:2 G4:1 | G4:1.5 A4:0.5 B4:1 | A4:2 E4:1 |
  D4:1 F4:1 A4:1 | G4:1.5 F4:0.5 E4:0.5 D4:0.5 | E4:3 | C4:1 E4:1 G4:1 |
  A4:1.5 B4:0.5 C5:1 | B4:2 C5:1 | B4:1.5 A4:0.5 G4:1 | A4:2 C5:1 |
  A4:1 F4:1 D4:1 | G4:1.5 F4:0.5 D4:1 | C4:3 | E4:1 G4:1 C5:1 |
  C5:1 A4:1 F4:1 | G4:2 B4:1 | C5:3~ | C5:3`;
const hillI_LH = bars(
  ...HILL_CHORDS.map((c) => HILL_VOICING[c].map((n) => `${n}:1`).join(' ')),
  'C3+E3+G3:3',
);

// Advanced: harmony under the tune, little fills, flowing eighth-note arpeggios.
const hillA_RH = bars(
  'F4+A4:1.5 B4:0.5 A4+C5:1',
  'D4+G4+B4:2 G4:1',
  'E4+G4:1.5 A4:0.5 E4+B4:1',
  'C4+E4+A4:2 E4:1',
  'D4:1 F4:1 D4+A4:1',
  'D4+G4:1.5 F4:0.5 E4:0.5 D4:0.5',
  'C4+E4:2 G4:0.5 E4:0.5',
  'C4:0.5 D4:0.5 E4:1 G4:1',
  'F4+A4:1.5 B4:0.5 A4+C5:1',
  'D4+G4+B4:2 C5:1',
  'E4+B4:1.5 A4:0.5 E4+G4:1',
  'C4+E4+A4:2 C5:1',
  'F4+A4:1 D4+F4:1 D4:1',
  'D4+G4:1.5 F4:0.5 D4:1',
  'C4+E4:2 E4:0.5 G4:0.5',
  'C4+E4:1 G4:1 E4+C5:1',
  'F4+C5:1 A4:1 C4+F4:1',
  'D4+G4:2 B4:1',
  'E4+G4+C5:3',
  'C4+E4+G4+C5:3',
);
const arp3 = ([a, b, c]: [string, string, string]) => `${a}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5`;
const hillA_LH = bars(...HILL_CHORDS.map((c) => arp3(HILL_VOICING[c])), 'C3+E3+G3:3');

const hillside = family(
  {
    id: 'hillside-wind',
    title: 'Hillside Wind',
    composer: 'Original for Ivory — in the spirit of Studio Ghibli',
    genre: 'ghibli-style',
    beatsPerBar: 3,
    source: 'Original composition',
    license: 'Original — free to use',
  },
  { rh: 0.68, lh: 0.45 },
  [
    { level: 'beginner', difficulty: 1, bpm: 84, rh: hillB_RH, lh: hillB_LH },
    { level: 'intermediate', difficulty: 2, bpm: 96, rh: hillI_RH, lh: hillI_LH },
    { level: 'advanced', difficulty: 4, bpm: 108, rh: hillA_RH, lh: hillA_LH },
  ],
);

// ── Summer Station ─ original slow ballad in the spirit of Studio Ghibli film scores. A minor / C major, 4/4 ──
// Harmony per bar: Am F C G | Am F G E7 | F G Em Am | Dm G G7 C

const STATION_CHORDS = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E7', 'F', 'G', 'Em', 'Am', 'Dm', 'G', 'G7'] as const;
type StationChord = (typeof STATION_CHORDS)[number];
/** Root first, then fifth, then third: played as root–5–3–5. */
const STATION_BROKEN: Record<StationChord, [string, string, string]> = {
  Am: ['A3', 'E3', 'C3'],
  F: ['F3', 'C3', 'A3'],
  C: ['C3', 'G3', 'E3'],
  G: ['G3', 'D3', 'B3'],
  E7: ['E3', 'D3', 'G#3'],
  Em: ['E3', 'B3', 'G3'],
  Dm: ['D3', 'A3', 'F3'],
  G7: ['G3', 'D3', 'F3'],
};
/** Four-note colour voicings (sevenths, added ninths) for the advanced arpeggios, lowest first. */
const STATION_RICH: Record<StationChord, [string, string, string, string]> = {
  Am: ['C3', 'E3', 'G3', 'A3'],
  F: ['C3', 'E3', 'F3', 'A3'],
  C: ['C3', 'E3', 'G3', 'B3'],
  G: ['D3', 'G3', 'A3', 'B3'],
  E7: ['D3', 'E3', 'G#3', 'B3'],
  Em: ['D3', 'E3', 'G3', 'B3'],
  Dm: ['C3', 'D3', 'F3', 'A3'],
  G7: ['D3', 'F3', 'G3', 'B3'],
};
const STATION_ROOT: Record<StationChord, string> = { Am: 'A3', F: 'F3', C: 'C3', G: 'G3', E7: 'E3', Em: 'E3', Dm: 'D3', G7: 'G3' };

const stationB_RH = `
  E4:2 A4:1 C5:1 | A4:4 | G4:2 E4:2 | B4:4 |
  E4:2 A4:1 C5:1 | C5:2 A4:2 | G4:2 B4:2 | G#4:4 |
  A4:2 C5:2 | B4:2 G4:2 | G4:2 B4:2 | A4:4 |
  F4:2 A4:2 | G4:2 E4:2 | D4:4 | C4:4`;
const stationB_LH = bars(...STATION_CHORDS.map((c) => `${STATION_ROOT[c]}:4`), 'C3:4');

const stationI_RH = `
  E4:1.5 A4:0.5 B4:1 C5:1 | A4:3 F4:1 | G4:1 E4:1 G4:1 C5:1 | B4:4 |
  E4:1.5 A4:0.5 B4:1 C5:1 | C5:1 A4:1 F4:2 | D4:1 G4:1 A4:1 B4:1 | G#4:4 |
  F4:1 A4:1 C5:2 | B4:1 A4:1 G4:2 | E4:1 G4:1 B4:2 | A4:4 |
  D4:1 F4:1 A4:2 | G4:1 F4:1 E4:1 D4:1 | F4:2 D4:2 | C4:4`;
const stationI_LH = bars(
  ...STATION_CHORDS.map((c) => {
    const [r, f, t] = STATION_BROKEN[c];
    return `${r}:1 ${f}:1 ${t}:1 ${f}:1`;
  }),
  'C3+E3+G3:4',
);

// Advanced: chords under the tune, fills at phrase ends, rolling eighth-note arpeggios with sevenths.
const stationA_RH = bars(
  'C4+E4:1.5 A4:0.5 G4+B4:1 E4+C5:1',
  'C4+F4+A4:3 G4:0.5 F4:0.5',
  'E4+G4:1 E4:1 G4:1 E4+C5:1',
  'D4+G4+B4:3 G4:0.5 F4:0.5',
  'C4+E4:1.5 A4:0.5 G4+B4:1 E4+C5:1',
  'F4+C5:1 A4:1 C4+F4:2',
  'D4:1 G4:1 A4:1 D4+G4+B4:1',
  'D4+E4+G#4:3 B4:0.5 G#4:0.5',
  'C4+F4:1 A4:1 F4+C5:2',
  'D4+B4:1 A4:1 D4+G4:2',
  'E4:1 G4:1 E4+G4+B4:2',
  'C4+E4+A4:3 G4:0.5 E4:0.5',
  'D4:1 F4:1 D4+F4+A4:2',
  'D4+G4:1 F4:1 E4:1 D4:1',
  'D4+F4+G4:2 F4:1 D4:1',
  'C4+E4+G4+C5:4',
);
const arp4 = ([a, b, c, d]: [string, string, string, string]) =>
  `${a}:0.5 ${b}:0.5 ${c}:0.5 ${d}:0.5 ${c}:0.5 ${b}:0.5 ${c}:0.5 ${d}:0.5`;
const stationA_LH = bars(...STATION_CHORDS.map((c) => arp4(STATION_RICH[c])), 'C3+E3+G3:4');

const station = family(
  {
    id: 'summer-station',
    title: 'Summer Station',
    composer: 'Original for Ivory — in the spirit of Studio Ghibli',
    genre: 'ghibli-style',
    beatsPerBar: 4,
    source: 'Original composition',
    license: 'Original — free to use',
  },
  { rh: 0.66, lh: 0.42 },
  [
    { level: 'beginner', difficulty: 1, bpm: 60, rh: stationB_RH, lh: stationB_LH },
    { level: 'intermediate', difficulty: 3, bpm: 68, rh: stationI_RH, lh: stationI_LH },
    { level: 'advanced', difficulty: 4, bpm: 76, rh: stationA_RH, lh: stationA_LH },
  ],
);

export const SONG_FAMILIES: SongFamily[] = [saints, entertainer, hillside, station];
