import { useEffect, useRef, useSyncExternalStore } from 'react';
import { engine, piano } from '../instance';
import { learn } from '../songs/session';
import { OCTAVE_MAX, OCTAVE_MIN, TRANSPOSE_LIMIT, useSettings, useUi } from '../state/store';

const Icon = {
  songs: (
    <svg viewBox="0 0 24 24"><path d="M9 18V6l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></svg>
  ),
  pedal: (
    <svg viewBox="0 0 24 24"><path d="M4 15c3-1 5-5 8-5s5 4 8 5" /><path d="M4 18h16" /><path d="M12 10V5" /></svg>
  ),
  keys: (
    <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M8 5v14M13 5v14M18 5v14" /><path d="M6 5v7h3V5M15.5 5v7h3V5" fill="currentColor" stroke="none" opacity=".9" /></svg>
  ),
  sliders: (
    <svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
  ),
  midi: (
    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><circle cx="8.5" cy="11" r=".9" fill="currentColor" /><circle cx="15.5" cy="11" r=".9" fill="currentColor" /><circle cx="12" cy="8.5" r=".9" fill="currentColor" /><circle cx="9.8" cy="14.6" r=".9" fill="currentColor" /><circle cx="14.2" cy="14.6" r=".9" fill="currentColor" /></svg>
  ),
  expand: (
    <svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
  ),
};

function Stepper({ label, value, min, max, onStep, hint }: { label: string; value: number; min: number; max: number; onStep: (d: number) => void; hint: string }) {
  return (
    <div className="stepper" title={hint}>
      <span className="stepper-label">{label}</span>
      <div className="stepper-body">
        <button type="button" aria-label={`${label} down`} disabled={value <= min} onClick={() => onStep(-1)}>−</button>
        <output>{value > 0 ? `+${value}` : value}</output>
        <button type="button" aria-label={`${label} up`} disabled={value >= max} onClick={() => onStep(1)}>+</button>
      </div>
    </div>
  );
}

/** Peak meter driven by requestAnimationFrame; writes a CSS variable so React doesn't re-render. */
function LevelMeter() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let shown = 0;
    const tick = () => {
      const level = Math.min(1, engine.getLevel() * 1.4);
      shown = level > shown ? level : shown * 0.92;
      ref.current?.style.setProperty('--level', shown.toFixed(3));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="meter" ref={ref} aria-hidden />;
}

export function TopBar() {
  const { pedal } = useSyncExternalStore(piano.subscribe, piano.getSnapshot);
  const s = useSettings();
  const { panel, editMode, midi, learnOpen, patch } = useUi();

  const midiText =
    midi.state === 'ready' ? (midi.devices.length ? midi.devices[0] : 'No device') : midi.state === 'idle' ? 'MIDI' : midi.state === 'denied' ? 'MIDI blocked' : 'No MIDI';

  return (
    <header className="topbar">
      <div className="brand">
        <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden>
          <rect x="2" y="6" width="36" height="28" rx="5" />
          <path d="M11 6v28M20 6v28M29 6v28" />
          <rect x="8" y="6" width="5.5" height="15" rx="1" className="ebony" />
          <rect x="26.5" y="6" width="5.5" height="15" rx="1" className="ebony" />
        </svg>
        <div>
          <div className="brand-name">Ivory</div>
          <div className="brand-sub">Virtual Grand</div>
        </div>
      </div>

      <div className="console">
        <label className="volume" title="Master volume">
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={s.volume}
            style={{ '--pct': `${s.volume * 100}%` } as React.CSSProperties}
            onChange={(e) => s.set({ volume: Number(e.target.value) })}
          />
        </label>
        <div className="display">
          <div className="display-row">
            <span className="display-index">001</span>
            <span className="display-name">Concert Grand</span>
          </div>
          <div className="display-sub">
            Salamander · 88 keys · {s.reverbPreset === 'custom' ? 'Custom room' : s.reverbPreset === 'off' ? 'Dry' : s.reverbPreset[0].toUpperCase() + s.reverbPreset.slice(1)}
          </div>
          <LevelMeter />
        </div>
      </div>

      <nav className="tools" aria-label="Piano controls">
        <button
          type="button"
          className={`tool ${pedal ? 'active' : ''}`}
          aria-pressed={pedal}
          title="Sustain pedal — hold Space"
          onClick={() => piano.setPedal('ui', !piano.isPedalSourceDown('ui'))}
        >
          {Icon.pedal}
          <span>Sustain</span>
        </button>
        <Stepper label="Octave" value={s.octave} min={OCTAVE_MIN} max={OCTAVE_MAX} onStep={s.shiftOctave} hint="Shift the keyboard range — ← / →" />
        <Stepper label="Transpose" value={s.transpose} min={-TRANSPOSE_LIMIT} max={TRANSPOSE_LIMIT} onStep={s.shiftTranspose} hint="Change key in semitones — ↑ / ↓" />
        <button
          type="button"
          className={`tool ${learnOpen ? 'active' : ''}`}
          aria-pressed={learnOpen}
          title="Learn songs with falling notes"
          onClick={() => {
            if (learnOpen) {
              learn.close();
              patch({ learnOpen: false });
            } else if (learn.current) patch({ learnOpen: true, panel: 'none' });
            else patch({ libraryOpen: true });
          }}
        >
          {Icon.songs}
          <span>Songs</span>
        </button>
        <button
          type="button"
          className={`tool ${editMode ? 'active' : ''}`}
          aria-pressed={editMode}
          title="Change which computer key plays which piano key"
          onClick={() => patch({ editMode: !editMode, selectedNote: null })}
        >
          {Icon.keys}
          <span>Edit keys</span>
        </button>
        <button
          type="button"
          className={`tool ${panel === 'settings' ? 'active' : ''}`}
          aria-pressed={panel === 'settings'}
          onClick={() => patch({ panel: panel === 'settings' ? 'none' : 'settings' })}
        >
          {Icon.sliders}
          <span>Settings</span>
        </button>
        <button
          type="button"
          className={`tool midi ${midi.state === 'ready' && midi.devices.length ? 'connected' : ''}`}
          title={midi.message ?? (midi.devices.join(', ') || 'Plug in a MIDI keyboard')}
          onClick={() => patch({ panel: 'settings' })}
        >
          {Icon.midi}
          <span className="midi-name">{midiText}</span>
        </button>
        <button
          type="button"
          className="tool icon-only"
          aria-label="Full screen"
          title="Full screen"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
        >
          {Icon.expand}
        </button>
      </nav>
    </header>
  );
}
