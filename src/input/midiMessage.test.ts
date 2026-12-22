import { describe, expect, it } from 'vitest';
import { parseMidiMessage } from './midiMessage';

describe('parseMidiMessage', () => {
  it('parses note-on on any channel', () => {
    expect(parseMidiMessage([0x93, 60, 100])).toEqual({ type: 'noteon', channel: 3, note: 60, velocity: 100 });
  });
  it('treats note-on with velocity 0 as note-off', () => {
    expect(parseMidiMessage([0x90, 60, 0])).toEqual({ type: 'noteoff', channel: 0, note: 60 });
  });
  it('parses note-off', () => {
    expect(parseMidiMessage([0x80, 61, 40])).toEqual({ type: 'noteoff', channel: 0, note: 61 });
  });
  it('parses the sustain pedal controller', () => {
    expect(parseMidiMessage([0xb0, 64, 127])).toEqual({ type: 'cc', channel: 0, controller: 64, value: 127 });
  });
  it('ignores clock, short and other messages', () => {
    expect(parseMidiMessage([0xf8])).toBeNull();
    expect(parseMidiMessage([0xe0, 0, 64])).toBeNull();
    expect(parseMidiMessage(null)).toBeNull();
  });
});
