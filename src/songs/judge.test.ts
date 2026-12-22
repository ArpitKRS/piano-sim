import { describe, expect, it } from 'vitest';
import { Judge } from './judge';
import type { SongNote } from './song';

const n = (midi: number, start: number): SongNote => ({ midi, start, dur: 1, hand: 'R', vel: 0.7 });
// C4 alone, then a C–E chord, then G4.
const NOTES = [n(60, 0), n(60, 2), n(64, 2), n(67, 4)];

describe('Judge — wait mode', () => {
  it('gates on the first pending note and its chord', () => {
    const j = new Judge(NOTES);
    expect(j.gate()).toBe(0);
    expect(j.pressWait(60, 0, 0.5)).toBe(0);
    expect(j.gate()).toBe(2);
    expect(j.gateNotes()).toEqual([1, 2]);
  });

  it('needs every note of a chord, in any order', () => {
    const j = new Judge(NOTES);
    j.pressWait(60, 0, 0.5);
    expect(j.pressWait(64, 2, 0.5)).toBe(2);
    expect(j.gate()).toBe(2); // still waiting for C
    expect(j.pressWait(60, 2, 0.5)).toBe(1);
    expect(j.gate()).toBe(4);
  });

  it('counts a wrong key without moving on', () => {
    const j = new Judge(NOTES);
    expect(j.pressWait(61, 0, 0.5)).toBeNull();
    expect(j.gate()).toBe(0);
    expect(j.stats.wrong).toBe(1);
  });

  it('ignores presses far ahead of the gate', () => {
    const j = new Judge(NOTES);
    j.pressWait(60, 0, 0.5);
    expect(j.pressWait(60, 0.5, 0.5)).toBeNull(); // gate is 1.5 beats away
  });

  it('is finished when everything is hit', () => {
    const j = new Judge([n(60, 0)]);
    j.pressWait(60, 0, 0.5);
    expect(j.finished).toBe(true);
    expect(j.gate()).toBe(Infinity);
  });
});

describe('Judge — play-along', () => {
  it('hits within the window and records timing', () => {
    const j = new Judge(NOTES);
    expect(j.pressPlay(60, 0.1, 0.25)).toBe(0);
    expect(j.stats.meanOffset).toBeCloseTo(0.1);
  });

  it('rejects presses outside the window', () => {
    const j = new Judge(NOTES);
    expect(j.pressPlay(60, 0.5, 0.25)).toBeNull();
  });

  it('picks the closest of repeated pitches', () => {
    const j = new Judge([n(60, 0), n(60, 0.5)]);
    expect(j.pressPlay(60, 0.45, 0.3)).toBe(1);
  });

  it('marks notes as missed once their window passes and breaks the streak', () => {
    const j = new Judge(NOTES);
    j.pressPlay(60, 0, 0.25);
    expect(j.stats.streak).toBe(1);
    expect(j.sweepMisses(2.3, 0.25)).toEqual([1, 2]);
    expect(j.stats).toMatchObject({ hits: 1, misses: 2, streak: 0, best: 1 });
  });
});

describe('Judge — seeking', () => {
  it('skips notes before the seek point and re-arms the rest', () => {
    const j = new Judge(NOTES);
    j.pressPlay(67, 4, 0.25);
    j.resetFrom(2);
    expect(j.status).toEqual(['skipped', 'pending', 'pending', 'pending']);
    expect(j.stats.total).toBe(3);
  });
});
