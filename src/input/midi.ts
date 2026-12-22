import type { PianoController } from '../audio/controller';
import type { MidiStatus } from '../state/store';
import { CC_ALL_NOTES_OFF, CC_ALL_SOUND_OFF, CC_SOFT, CC_SUSTAIN, parseMidiMessage } from './midiMessage';

/** The soft (una corda) pedal makes notes quieter and darker; this is how much quieter. */
const SOFT_PEDAL_FACTOR = 0.7;

/**
 * Connects every MIDI input (and any plugged in later) to the piano: notes with real velocity,
 * sustain (CC64) and soft (CC67) pedals. Resolves to a cleanup function.
 */
export async function attachMidi(
  piano: PianoController,
  onStatus: (status: MidiStatus) => void,
): Promise<() => void> {
  if (typeof navigator.requestMIDIAccess !== 'function') {
    onStatus({ state: 'unsupported', devices: [], message: 'This browser has no Web MIDI. Use Chrome or Edge.' });
    return () => {};
  }

  let access: MIDIAccess;
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (err) {
    onStatus({ state: 'denied', devices: [], message: err instanceof Error ? err.message : 'MIDI access was blocked.' });
    return () => {};
  }

  const softDown = new Set<string>();

  const lift = (deviceId: string) => {
    piano.releaseByPrefix(`midi:${deviceId}:`);
    piano.setPedal(`midi:${deviceId}`, false);
    softDown.delete(deviceId);
  };

  const handle = (deviceId: string, data: Uint8Array | null) => {
    const ev = parseMidiMessage(data);
    if (!ev) return;
    const id = `midi:${deviceId}:${ev.channel}:`;
    if (ev.type === 'noteon') {
      const velocity = (ev.velocity / 127) * (softDown.has(deviceId) ? SOFT_PEDAL_FACTOR : 1);
      piano.press(id + ev.note, ev.note, velocity);
    } else if (ev.type === 'noteoff') {
      piano.release(id + ev.note);
    } else if (ev.controller === CC_SUSTAIN) {
      piano.setPedal(`midi:${deviceId}`, ev.value >= 64);
    } else if (ev.controller === CC_SOFT) {
      if (ev.value >= 64) softDown.add(deviceId);
      else softDown.delete(deviceId);
    } else if (ev.controller === CC_ALL_NOTES_OFF || ev.controller === CC_ALL_SOUND_OFF) {
      lift(deviceId);
    }
  };

  const refresh = () => {
    const devices: string[] = [];
    access.inputs.forEach((input) => {
      if (input.state !== 'connected') return;
      input.onmidimessage = (e) => handle(input.id, e.data);
      devices.push(input.name || input.manufacturer || 'MIDI device');
    });
    onStatus({ state: 'ready', devices });
  };

  access.onstatechange = (e) => {
    const port = (e as MIDIConnectionEvent).port;
    if (port?.type === 'input' && port.state === 'disconnected') lift(port.id);
    refresh();
  };
  refresh();

  return () => {
    access.onstatechange = null;
    access.inputs.forEach((input) => {
      input.onmidimessage = null;
      lift(input.id);
    });
  };
}
