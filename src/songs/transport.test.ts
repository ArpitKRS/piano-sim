import { beforeEach, describe, expect, it } from 'vitest';
import { Transport } from './transport';

let now = 0;
let t: Transport;
beforeEach(() => {
  now = 100;
  t = new Transport(() => now);
  t.bpm = 120; // 2 beats per second at 100%
});

describe('Transport', () => {
  it('stands still until played', () => {
    now += 5;
    expect(t.beat()).toBe(0);
  });

  it('advances at bpm × speed', () => {
    t.play();
    now += 1.5;
    expect(t.beat()).toBe(3);
  });

  it('changing speed mid-play does not jump', () => {
    t.play();
    now += 1; // beat 2
    t.setSpeed(0.5);
    expect(t.beat()).toBe(2);
    now += 2; // 1 beat per second now
    expect(t.beat()).toBe(4);
  });

  it('pauses and resumes from the same beat', () => {
    t.play();
    now += 1;
    t.pause();
    now += 10;
    expect(t.beat()).toBe(2);
    t.play();
    now += 0.5;
    expect(t.beat()).toBe(3);
  });

  it('seeks while playing or paused', () => {
    t.seek(-4);
    expect(t.beat()).toBe(-4);
    t.play();
    now += 1;
    expect(t.beat()).toBe(-2);
  });

  it('timeOfBeat inverts beat()', () => {
    t.play();
    t.setSpeed(0.75);
    const when = t.timeOfBeat(9);
    expect(t.beat(when)).toBeCloseTo(9);
  });
});
