import { PianoController } from './audio/controller';
import { PianoEngine, type EngineParams } from './audio/engine';
import { useSettings, type Settings } from './state/store';

const engineParams = (s: Settings): EngineParams => ({
  volume: s.volume,
  reverbWet: s.reverbWet,
  reverbDecay: s.reverbDecay,
  reverbPreDelay: s.reverbPreDelay,
  eqLow: s.eqLow,
  eqMid: s.eqMid,
  eqHigh: s.eqHigh,
  release: s.release,
  stereoWidth: s.stereoWidth,
  dampers: s.dampers,
});

/** The single sound engine and controller shared by every input and view. */
export const engine = new PianoEngine(engineParams(useSettings.getState()));
export const piano = new PianoController(engine);
piano.transpose = useSettings.getState().transpose;

useSettings.subscribe((s) => {
  engine.setParams(engineParams(s));
  piano.transpose = s.transpose;
});

export const SAMPLE_BASE_URL = `${import.meta.env.BASE_URL}samples/salamander/`;

if (import.meta.env.DEV) {
  (window as unknown as { __ivory: unknown }).__ivory = { engine, piano };
}
