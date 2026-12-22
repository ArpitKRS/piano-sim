import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { defaultBindings, isLegacyTwoHand, parseBindings, type Binding } from '../input/keymap';
import { clamp } from '../notes';

export type ReverbPreset = 'off' | 'room' | 'hall' | 'cathedral' | 'custom';
export type LabelMode = 'key' | 'note' | 'none';
export type PedalMode = 'hold' | 'toggle';

export const REVERB_PRESETS: Record<Exclude<ReverbPreset, 'custom'>, { wet: number; decay: number; preDelay: number }> = {
  off: { wet: 0, decay: 1.2, preDelay: 0.01 },
  room: { wet: 0.18, decay: 1.1, preDelay: 0.008 },
  hall: { wet: 0.3, decay: 2.6, preDelay: 0.022 },
  cathedral: { wet: 0.42, decay: 5.5, preDelay: 0.045 },
};

export const OCTAVE_MIN = -2;
export const OCTAVE_MAX = 1;
export const TRANSPOSE_LIMIT = 12;

export interface Settings {
  volume: number;
  touch: number;
  release: number;
  stereoWidth: number;
  dampers: boolean;
  reverbPreset: ReverbPreset;
  reverbWet: number;
  reverbDecay: number;
  reverbPreDelay: number;
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  labelMode: LabelMode;
  pedalMode: PedalMode;
  octave: number;
  transpose: number;
  bindings: Binding[];
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.8,
  touch: 0.75,
  release: 0.35,
  stereoWidth: 0.5,
  dampers: true,
  reverbPreset: 'hall',
  reverbWet: REVERB_PRESETS.hall.wet,
  reverbDecay: REVERB_PRESETS.hall.decay,
  reverbPreDelay: REVERB_PRESETS.hall.preDelay,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  labelMode: 'key',
  pedalMode: 'hold',
  octave: 0,
  transpose: 0,
  bindings: defaultBindings(),
};

interface SettingsActions {
  set: (patch: Partial<Settings>) => void;
  applyReverbPreset: (preset: Exclude<ReverbPreset, 'custom'>) => void;
  shiftOctave: (delta: number) => void;
  shiftTranspose: (delta: number) => void;
  resetSound: () => void;
  resetBindings: () => void;
}

const pickSettings = (s: Settings & SettingsActions): Settings => {
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SETTINGS)) out[key] = s[key as keyof Settings];
  return out as unknown as Settings;
};

export const useSettings = create<Settings & SettingsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
      applyReverbPreset: (preset) => {
        const p = REVERB_PRESETS[preset];
        set({ reverbPreset: preset, reverbWet: p.wet, reverbDecay: p.decay, reverbPreDelay: p.preDelay });
      },
      shiftOctave: (d) => set((s) => ({ octave: clamp(s.octave + d, OCTAVE_MIN, OCTAVE_MAX) })),
      shiftTranspose: (d) => set((s) => ({ transpose: clamp(s.transpose + d, -TRANSPOSE_LIMIT, TRANSPOSE_LIMIT) })),
      resetSound: () => {
        const { volume, touch, release, stereoWidth, dampers, reverbPreset, reverbWet, reverbDecay, reverbPreDelay, eqLow, eqMid, eqHigh } =
          DEFAULT_SETTINGS;
        set({ volume, touch, release, stereoWidth, dampers, reverbPreset, reverbWet, reverbDecay, reverbPreDelay, eqLow, eqMid, eqHigh });
      },
      resetBindings: () => set({ bindings: defaultBindings() }),
    }),
    {
      name: 'ivory-settings',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: pickSettings,
      // Saved data is untrusted: keep only known fields of the right type, and fall back to defaults.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Record<keyof Settings, unknown>>;
        const next = { ...current };
        for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
          if (key === 'bindings') continue;
          if (typeof saved[key] === typeof DEFAULT_SETTINGS[key]) (next as Record<string, unknown>)[key] = saved[key];
        }
        try {
          if (saved.bindings !== undefined) next.bindings = parseBindings(saved.bindings);
          // The two-hand layout swapped hands (left hand now on the Q row); move untouched saved layouts along with it.
          if (isLegacyTwoHand(next.bindings)) next.bindings = defaultBindings();
        } catch {
          next.bindings = defaultBindings();
        }
        next.octave = clamp(Math.round(next.octave), OCTAVE_MIN, OCTAVE_MAX);
        next.transpose = clamp(Math.round(next.transpose), -TRANSPOSE_LIMIT, TRANSPOSE_LIMIT);
        return next;
      },
    },
  ),
);

export type LearnMode = 'listen' | 'wait' | 'play';
export type Hands = 'L' | 'R' | 'both';
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 1.5;

interface LearnPrefs {
  mode: LearnMode;
  hands: Hands;
  speed: number;
  countIn: boolean;
}

/** Song-practice preferences, remembered between visits. */
export const useLearnPrefs = create<LearnPrefs & { set: (p: Partial<LearnPrefs>) => void }>()(
  persist(
    (set) => ({ mode: 'wait', hands: 'both', speed: 0.75, countIn: true, set: (p) => set(p) }),
    {
      name: 'ivory-learn',
      version: 1,
      partialize: ({ mode, hands, speed, countIn }) => ({ mode, hands, speed, countIn }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Record<keyof LearnPrefs, unknown>>;
        return {
          ...current,
          mode: p.mode === 'listen' || p.mode === 'wait' || p.mode === 'play' ? p.mode : current.mode,
          hands: p.hands === 'L' || p.hands === 'R' || p.hands === 'both' ? p.hands : current.hands,
          speed: typeof p.speed === 'number' ? clamp(p.speed, SPEED_MIN, SPEED_MAX) : current.speed,
          countIn: typeof p.countIn === 'boolean' ? p.countIn : current.countIn,
        };
      },
    },
  ),
);

export interface MidiStatus {
  state: 'idle' | 'unsupported' | 'denied' | 'ready';
  devices: string[];
  message?: string;
}

interface UiState {
  started: boolean;
  loadProgress: number; // 0–1
  loadError: string | null;
  panel: 'none' | 'settings';
  learnOpen: boolean;
  libraryOpen: boolean;
  editMode: boolean;
  selectedNote: number | null;
  midi: MidiStatus;
}

export const useUi = create<UiState & { patch: (p: Partial<UiState>) => void }>()((set) => ({
  started: false,
  loadProgress: 0,
  loadError: null,
  panel: 'none',
  learnOpen: false,
  libraryOpen: false,
  editMode: false,
  selectedNote: null,
  midi: { state: 'idle', devices: [] },
  patch: (p) => set(p),
}));
