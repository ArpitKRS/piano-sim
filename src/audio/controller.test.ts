import { beforeEach, describe, expect, it } from 'vitest';
import { PianoController, type SoundEngine } from './controller';

class FakeEngine implements SoundEngine {
  log: string[] = [];
  noteOn(note: number) { this.log.push(`on ${note}`); }
  noteOff(note: number) { this.log.push(`off ${note}`); }
  allNotesOff() { this.log.push('all off'); }
}

let engine: FakeEngine;
let piano: PianoController;

beforeEach(() => {
  engine = new FakeEngine();
  piano = new PianoController(engine);
});

describe('PianoController', () => {
  it('starts and stops a note', () => {
    piano.press('kb:KeyT', 60, 0.8);
    expect(piano.getSnapshot().pressed.has(60)).toBe(true);
    piano.release('kb:KeyT');
    expect(engine.log).toEqual(['on 60', 'off 60']);
    expect(piano.getSnapshot().pressed.size).toBe(0);
  });

  it('keeps sustained notes ringing until the pedal lifts', () => {
    piano.setPedal('kb', true);
    piano.press('kb:KeyT', 60, 0.8);
    piano.release('kb:KeyT');
    expect(engine.log).toEqual(['on 60']);
    piano.setPedal('kb', false);
    expect(engine.log).toEqual(['on 60', 'off 60']);
  });

  it('does not stop a note still held when the pedal lifts', () => {
    piano.setPedal('kb', true);
    piano.press('kb:KeyT', 60, 0.8);
    piano.setPedal('kb', false);
    expect(engine.log).toEqual(['on 60']);
    piano.release('kb:KeyT');
    expect(engine.log).toEqual(['on 60', 'off 60']);
  });

  it('keeps sustain while any pedal source is down', () => {
    piano.setPedal('kb', true);
    piano.setPedal('midi:1', true);
    piano.press('kb:KeyT', 60, 0.8);
    piano.release('kb:KeyT');
    piano.setPedal('kb', false);
    expect(engine.log).toEqual(['on 60']);
    piano.setPedal('midi:1', false);
    expect(engine.log).toEqual(['on 60', 'off 60']);
  });

  it('only stops a note when the last of several presses lets go', () => {
    piano.press('kb:KeyT', 60, 0.8);
    piano.press('ptr:1', 60, 0.8);
    piano.release('kb:KeyT');
    expect(engine.log).toEqual(['on 60', 'on 60']);
    piano.release('ptr:1');
    expect(engine.log).toEqual(['on 60', 'on 60', 'off 60']);
  });

  it('releases the note that was started even if transpose changed meanwhile', () => {
    piano.transpose = 2;
    piano.press('kb:KeyT', 60, 0.8);
    piano.transpose = -5;
    piano.release('kb:KeyT');
    expect(engine.log).toEqual(['on 62', 'off 62']);
  });

  it('shows the pressed key, not the transposed one', () => {
    piano.transpose = 3;
    piano.press('kb:KeyT', 60, 0.8);
    expect([...piano.getSnapshot().pressed]).toEqual([60]);
  });

  it('ignores notes transposed outside the piano', () => {
    piano.transpose = 5;
    expect(piano.press('kb:KeyM', 106, 0.8)).toBe(false);
    expect(engine.log).toEqual([]);
  });

  it('re-pressing the same source restarts the note', () => {
    piano.press('kb:KeyT', 60, 0.8);
    piano.press('kb:KeyT', 62, 0.8);
    expect(engine.log).toEqual(['on 60', 'off 60', 'on 62']);
  });

  it('releaseByPrefix lets go of one input only', () => {
    piano.press('kb:KeyT', 60, 0.8);
    piano.press('midi:x:64', 64, 0.8);
    piano.releaseByPrefix('kb:');
    expect(engine.log).toEqual(['on 60', 'on 64', 'off 60']);
    expect(piano.isHeld('midi:x:64')).toBe(true);
  });

  it('reset silences everything and lifts the pedal', () => {
    piano.setPedal('kb', true);
    piano.press('kb:KeyT', 60, 0.8);
    piano.reset();
    expect(engine.log.at(-1)).toBe('all off');
    expect(piano.getSnapshot()).toEqual({ pressed: new Set(), pedal: false });
  });

  it('notifies subscribers with a new snapshot', () => {
    const seen: boolean[] = [];
    piano.subscribe(() => seen.push(piano.getSnapshot().pedal));
    piano.setPedal('kb', true);
    piano.setPedal('kb', true); // no change, no notification
    piano.setPedal('kb', false);
    expect(seen).toEqual([true, false]);
  });
});
