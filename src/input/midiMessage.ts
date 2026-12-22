export type MidiEvent =
  | { type: 'noteon'; channel: number; note: number; velocity: number }
  | { type: 'noteoff'; channel: number; note: number }
  | { type: 'cc'; channel: number; controller: number; value: number };

export const CC_SUSTAIN = 64;
export const CC_SOFT = 67;
export const CC_ALL_SOUND_OFF = 120;
export const CC_ALL_NOTES_OFF = 123;

/** Parse a raw MIDI message. Returns null for messages the piano ignores. */
export function parseMidiMessage(data: ArrayLike<number> | null | undefined): MidiEvent | null {
  if (!data || data.length < 3) return null;
  const status = data[0] & 0xf0;
  const channel = data[0] & 0x0f;
  const d1 = data[1] & 0x7f;
  const d2 = data[2] & 0x7f;
  switch (status) {
    case 0x90:
      // Note-on with velocity 0 is a note-off (running-status convention).
      return d2 === 0 ? { type: 'noteoff', channel, note: d1 } : { type: 'noteon', channel, note: d1, velocity: d2 };
    case 0x80:
      return { type: 'noteoff', channel, note: d1 };
    case 0xb0:
      return { type: 'cc', channel, controller: d1, value: d2 };
    default:
      return null;
  }
}
