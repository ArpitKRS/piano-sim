import { describe, expect, it } from 'vitest';
import { SONG_FAMILIES } from './builtins';
import { BUILTIN_FAMILIES, BUILTIN_SONGS, versionsOf } from './library';
import { parseSong, parseVoice, songEnd } from './song';

const C3 = 48;
const B3 = 59;
const C4 = 60;
const C5 = 72;

const VERSIONS = SONG_FAMILIES.flatMap((f) => f.versions.map((v) => ({ name: `${f.title} (${v.level})`, family: f, ...v })));

describe('built-in songs', () => {
  it('has three arrangements of every song, in level order', () => {
    expect(SONG_FAMILIES.length).toBeGreaterThanOrEqual(4);
    for (const f of SONG_FAMILIES) expect(f.versions.map((v) => v.level)).toEqual(['beginner', 'intermediate', 'advanced']);
  });

  it('gives every arrangement a unique id that names its family and level', () => {
    const ids = BUILTIN_SONGS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const v of VERSIONS) {
      expect(v.song.id).toBe(`${v.family.id}-${v.level}`);
      expect(v.song.family).toBe(v.family.id);
      expect(v.song.level).toBe(v.level);
      expect(v.song.beatsPerBar).toBe(v.family.beatsPerBar);
    }
  });

  it('gets harder by level: busier, faster or rated harder', () => {
    for (const f of SONG_FAMILIES) {
      const density = f.versions.map((v) => v.song.notes.length / songEnd(v.song));
      expect(density[0], `${f.title} beginner vs intermediate`).toBeLessThan(density[1]);
      expect(density[1], `${f.title} intermediate vs advanced`).toBeLessThan(density[2]);
      const [b, i, a] = f.versions.map((v) => v.song);
      expect(b.bpm).toBeLessThanOrEqual(i.bpm);
      expect(i.bpm).toBeLessThanOrEqual(a.bpm);
      expect(b.difficulty).toBeLessThan(i.difficulty);
      expect(i.difficulty).toBeLessThan(a.difficulty);
    }
  });
});

describe.each(VERSIONS)('$name', ({ song, rh, lh, family }) => {
  it('keeps every note between C3 and C5', () => {
    for (const n of song.notes) expect(n.midi >= C3 && n.midi <= C5, `note ${n.midi} at beat ${n.start}`).toBe(true);
  });

  it('keeps the right hand in C4–C5 and the left hand in C3–B3', () => {
    for (const n of song.notes) {
      if (n.hand === 'R') expect(n.midi >= C4 && n.midi <= C5, `RH note ${n.midi} at beat ${n.start}`).toBe(true);
      else expect(n.midi >= C3 && n.midi <= B3, `LH note ${n.midi} at beat ${n.start}`).toBe(true);
    }
  });

  it('has bars of the right length, the same number in both hands', () => {
    const right = parseVoice(rh, 'R').bars;
    const left = parseVoice(lh, 'L').bars;
    right.forEach((len, i) => expect(len, `RH bar ${i + 1}`).toBeCloseTo(family.beatsPerBar));
    left.forEach((len, i) => expect(len, `LH bar ${i + 1}`).toBeCloseTo(family.beatsPerBar));
    expect(right.length).toBe(left.length);
  });

  it('uses both hands', () => {
    expect(new Set(song.notes.map((n) => n.hand))).toEqual(new Set(['L', 'R']));
  });

  it('never strikes a key that the same hand is still holding', () => {
    const byKey = new Map<string, number>();
    for (const n of song.notes) {
      const key = `${n.hand}${n.midi}`;
      expect(n.start, `${key} at beat ${n.start}`).toBeGreaterThanOrEqual((byKey.get(key) ?? 0) - 1e-9);
      byKey.set(key, n.start + n.dur);
    }
  });

  it('passes song validation', () => {
    expect(parseSong(JSON.parse(JSON.stringify(song))).notes).toHaveLength(song.notes.length);
  });
});

describe('library entries', () => {
  it('lists each song once with its three arrangements', () => {
    expect(BUILTIN_FAMILIES.map((f) => f.id)).toEqual(SONG_FAMILIES.map((f) => f.id));
    for (const f of BUILTIN_FAMILIES) {
      expect(f.versions).toHaveLength(3);
      expect(f.range[0]).toBeGreaterThanOrEqual(C3);
      expect(f.range[1]).toBeLessThanOrEqual(C5);
    }
  });

  it('finds the other arrangements of a song', async () => {
    const song = await BUILTIN_SONGS[0].load();
    expect(versionsOf(song).map((v) => v.level)).toEqual(['beginner', 'intermediate', 'advanced']);
    expect(versionsOf({ family: undefined })).toEqual([]);
  });
});
