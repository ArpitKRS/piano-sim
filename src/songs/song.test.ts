import { describe, expect, it } from 'vitest';
import { defineSong, noteNumber, parseSong, parseVoice, songEnd } from './song';

const META = { id: 't', title: 'T', composer: 'C', genre: 'jazz' as const, difficulty: 1, bpm: 120, beatsPerBar: 4, source: 's', license: 'l' };

describe('noteNumber', () => {
  it.each([['C4', 60], ['A4', 69], ['F#3', 54], ['Bb4', 70], ['A0', 21], ['C8', 108]])('%s = %i', (name, n) => {
    expect(noteNumber(name)).toBe(n);
  });
  it('rejects nonsense', () => expect(() => noteNumber('H2')).toThrow());
});

describe('parseVoice', () => {
  it('places notes, chords and rests in sequence', () => {
    const { notes } = parseVoice('C4:1 r:0.5 E4+G4:0.5', 'R');
    expect(notes.map((n) => [n.midi, n.start, n.dur])).toEqual([[60, 0, 1], [64, 1.5, 0.5], [67, 1.5, 0.5]]);
  });
  it('reports bar lengths', () => {
    expect(parseVoice('C4:2 C4:2 | D4:3 r:1 | E4:4', 'R').bars).toEqual([4, 4, 4]);
  });
  it('supports fractional triplet durations', () => {
    const { notes } = parseVoice('C4:2/3 D4:1/3', 'R');
    expect(notes[1].start).toBeCloseTo(2 / 3);
  });
  it('merges tied notes across a bar line instead of striking again', () => {
    const { notes } = parseVoice('C5:0.25~ | C5:1 D5:1', 'R');
    expect(notes.map((n) => [n.midi, n.start, n.dur])).toEqual([[72, 0, 1.25], [74, 1.25, 1]]);
  });
  it('rejects bad tokens', () => {
    expect(() => parseVoice('C4', 'R')).toThrow();
    expect(() => parseVoice('C4:0', 'R')).toThrow();
  });
});

describe('defineSong', () => {
  it('merges hands and sorts by time then pitch', () => {
    const s = defineSong(META, [{ hand: 'R', music: 'E4:1 F4:1' }, { hand: 'L', music: 'C3:2' }]);
    expect(s.notes.map((n) => `${n.hand}${n.midi}@${n.start}`)).toEqual(['L48@0', 'R64@0', 'R65@1']);
    expect(songEnd(s)).toBe(2);
  });
});

describe('parseSong', () => {
  const good = { ...META, notes: [{ midi: 60, start: 0, dur: 1, hand: 'R', vel: 0.7 }] };
  it('accepts a valid song', () => expect(parseSong(good).notes).toHaveLength(1));
  it.each([
    ['no notes', { ...good, notes: [] }],
    ['bad hand', { ...good, notes: [{ midi: 60, start: 0, dur: 1, hand: 'X', vel: 0.7 }] }],
    ['out of range', { ...good, notes: [{ midi: 10, start: 0, dur: 1, hand: 'R', vel: 0.7 }] }],
    ['bad bpm', { ...good, bpm: 0 }],
    ['bad genre', { ...good, genre: 'rock' }],
    ['null', null],
  ])('rejects %s', (_label, data) => expect(() => parseSong(data)).toThrow());
});
