import { describe, expect, it } from 'vitest';
import { songFromMidi, type MidiLike } from './midiImport';

const META = { id: 'm', title: 'M', composer: 'X', genre: 'imported' as const, difficulty: 3, source: 'f.mid', license: 'own' };
const note = (midi: number, beat: number, beats = 1) => ({ midi, ticks: beat * 480, durationTicks: beats * 480, velocity: 0.8 });
const midi = (tracks: MidiLike['tracks'], ts = [3, 4]): MidiLike => ({
  header: { ppq: 480, tempos: [{ bpm: 90 }], timeSignatures: [{ timeSignature: ts }] },
  tracks,
});

describe('songFromMidi', () => {
  it('converts ticks to beats and reads tempo and time signature', () => {
    const s = songFromMidi(midi([{ name: '', channel: 0, notes: [note(64, 0), note(67, 1.5, 0.5)] }], [6, 8]), META);
    expect(s.bpm).toBe(90);
    expect(s.beatsPerBar).toBe(3); // 6/8 = three quarter notes
    expect(s.notes.map((n) => [n.midi, n.start, n.dur])).toEqual([[64, 0, 1], [67, 1.5, 0.5]]);
  });

  it('uses track names to choose hands', () => {
    const s = songFromMidi(midi([
      { name: 'down:', channel: 1, notes: [note(72, 0)] },
      { name: 'up:', channel: 0, notes: [note(48, 0)] },
    ]), META);
    expect(s.notes.map((n) => `${n.hand}${n.midi}`)).toEqual(['R48', 'L72']);
  });

  it('gives the highest unnamed track to the right hand', () => {
    const s = songFromMidi(midi([
      { name: 'Piano', channel: 0, notes: [note(43, 0)] },
      { name: 'Piano 2', channel: 1, notes: [note(76, 0)] },
    ]), META);
    expect(s.notes.map((n) => `${n.hand}${n.midi}`)).toEqual(['L43', 'R76']);
  });

  it('splits a single track at middle C', () => {
    const s = songFromMidi(midi([{ name: '', channel: 0, notes: [note(59, 0), note(60, 0)] }]), META);
    expect(s.notes.map((n) => n.hand)).toEqual(['L', 'R']);
  });

  it('drops drums, notes outside the piano, and doubled notes', () => {
    const s = songFromMidi(midi([
      { name: 'Drums', channel: 9, notes: [note(36, 0)] },
      { name: 'a', channel: 0, notes: [note(60, 0), note(110, 0)] },
      { name: 'b', channel: 1, notes: [note(60, 0)] },
    ]), META);
    expect(s.notes).toHaveLength(1);
  });

  it('fails clearly when there is nothing to play', () => {
    expect(() => songFromMidi(midi([{ name: 'Drums', channel: 9, notes: [note(36, 0)] }]), META)).toThrow(/no piano notes/);
  });
});
