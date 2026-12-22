import { useMemo, useRef, useState } from 'react';
import { LAYOUT_PRESETS, matchPreset, parseBindings, type LayoutPreset } from '../input/keymap';
import { REVERB_PRESETS, useSettings, useUi, type LabelMode, type PedalMode } from '../state/store';
import { Card, Segmented, Slider, Toggle } from './controls';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const db = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const sec = (v: number) => `${v.toFixed(2)} s`;
const ms = (v: number) => `${Math.round(v * 1000)} ms`;

export function SettingsPanel() {
  const s = useSettings();
  const { midi, patch } = useUi();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const preset = useMemo(() => matchPreset(s.bindings), [s.bindings]);

  const custom = (p: Partial<typeof s>) => s.set({ ...p, reverbPreset: 'custom' });

  const exportKeys = () => {
    const blob = new Blob([JSON.stringify({ app: 'ivory', version: 1, bindings: s.bindings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ivory-keymap.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importKeys = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 256_000) throw new Error('That file is too large to be a key map.');
      const bindings = parseBindings(JSON.parse(await file.text()));
      s.set({ bindings });
      setImportMsg(`Loaded ${bindings.length} keys.`);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="settings" role="region" aria-label="Settings">
      <Card title="Sound" action={<button type="button" className="link" onClick={s.resetSound}>Reset sound</button>}>
        <Slider label="Volume" value={s.volume} min={0} max={1} step={0.01} onChange={(volume) => s.set({ volume })} format={pct} />
        <Slider label="Touch (keyboard & mouse strength)" value={s.touch} min={0.15} max={1} step={0.01} onChange={(touch) => s.set({ touch })} format={pct} />
        <Slider label="Release" value={s.release} min={0.08} max={1.5} step={0.01} onChange={(release) => s.set({ release })} format={sec} />
        <Slider label="Stereo width" value={s.stereoWidth} min={0} max={1} step={0.01} onChange={(stereoWidth) => s.set({ stereoWidth })} format={pct} />
        <Toggle label="Undamped top strings" hint="The highest notes ring on after release, like a real grand" checked={s.dampers} onChange={(dampers) => s.set({ dampers })} />
      </Card>

      <Card title="Reverb">
        <Segmented
          label="Room"
          value={s.reverbPreset}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'room', label: 'Room' },
            { value: 'hall', label: 'Hall' },
            { value: 'cathedral', label: 'Cathedral' },
            ...(s.reverbPreset === 'custom' ? [{ value: 'custom' as const, label: 'Custom' }] : []),
          ]}
          onChange={(p) => p !== 'custom' && s.applyReverbPreset(p as keyof typeof REVERB_PRESETS)}
        />
        <Slider label="Mix" value={s.reverbWet} min={0} max={0.8} step={0.01} onChange={(reverbWet) => custom({ reverbWet })} format={pct} />
        <Slider label="Decay" value={s.reverbDecay} min={0.3} max={8} step={0.1} onChange={(reverbDecay) => custom({ reverbDecay })} format={(v) => `${v.toFixed(1)} s`} />
        <Slider label="Pre-delay" value={s.reverbPreDelay} min={0} max={0.12} step={0.001} onChange={(reverbPreDelay) => custom({ reverbPreDelay })} format={ms} />
      </Card>

      <Card title="Tone" action={<button type="button" className="link" onClick={() => s.set({ eqLow: 0, eqMid: 0, eqHigh: 0 })}>Flat</button>}>
        <Slider label="Bass" value={s.eqLow} min={-12} max={12} step={0.5} onChange={(eqLow) => s.set({ eqLow })} format={db} />
        <Slider label="Middle" value={s.eqMid} min={-12} max={12} step={0.5} onChange={(eqMid) => s.set({ eqMid })} format={db} />
        <Slider label="Treble" value={s.eqHigh} min={-12} max={12} step={0.5} onChange={(eqHigh) => s.set({ eqHigh })} format={db} />
      </Card>

      <Card title="Playing">
        <Segmented<LabelMode>
          label="Key labels"
          value={s.labelMode}
          options={[{ value: 'key', label: 'Keyboard' }, { value: 'note', label: 'Notes' }, { value: 'none', label: 'None' }]}
          onChange={(labelMode) => s.set({ labelMode })}
        />
        <Segmented<PedalMode>
          label="Space bar pedal"
          value={s.pedalMode}
          options={[{ value: 'hold', label: 'Hold' }, { value: 'toggle', label: 'Toggle' }]}
          onChange={(pedalMode) => s.set({ pedalMode })}
        />
        <Slider label="Octave" value={s.octave} min={-2} max={1} step={1} onChange={(octave) => s.set({ octave })} format={(v) => (v > 0 ? `+${v}` : `${v}`)} />
        <Slider label="Transpose" value={s.transpose} min={-12} max={12} step={1} onChange={(transpose) => s.set({ transpose })} format={(v) => (v > 0 ? `+${v}` : `${v}`)} />
      </Card>

      <Card title="Computer keys">
        <Segmented<LayoutPreset | 'custom'>
          label="Layout"
          value={preset ?? 'custom'}
          options={[
            { value: 'two-hand', label: 'Two-hand' },
            { value: 'classic', label: 'Classic' },
            ...(preset ? [] : [{ value: 'custom' as const, label: 'Custom' }]),
          ]}
          onChange={(p) => {
            if (p === 'custom' || p === preset) return;
            if (!preset && !confirm('Replace your custom key map with this layout?')) return;
            s.set({ bindings: LAYOUT_PRESETS[p].build() });
          }}
        />
        <p className="muted">
          {preset === 'classic'
            ? 'Classic: one long line of white keys (1 → m), black keys with Shift. 61 keys, C2–C7.'
            : preset === 'two-hand'
              ? 'Two-hand: left hand on Q → ] with black keys on the number row, right hand on Z → / with black keys on the row above. No Shift needed. C3–E5.'
              : `${s.bindings.length} keys mapped.`}{' '}
          To change a key, click <b>Edit keys</b>, pick a piano key, then press the computer key you want.
        </p>
        <div className="btn-row">
          <button type="button" className="primary" onClick={() => patch({ editMode: true, panel: 'none', selectedNote: null })}>Edit keys</button>
          <button type="button" onClick={exportKeys}>Export</button>
          <button type="button" onClick={() => fileRef.current?.click()}>Import</button>
          <button type="button" className="danger" onClick={() => { if (confirm('Restore the default key layout?')) s.resetBindings(); }}>Reset</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => importKeys(e.target.files?.[0])} />
        {importMsg && <p className="muted">{importMsg}</p>}
      </Card>

      <Card title="MIDI keyboard">
        {midi.state === 'ready' ? (
          midi.devices.length ? (
            <ul className="devices">{midi.devices.map((d) => <li key={d}><span className="dot" />{d}</li>)}</ul>
          ) : (
            <p className="muted">No MIDI device found. Plug one in — it is picked up automatically.</p>
          )
        ) : (
          <p className="muted">{midi.message ?? 'MIDI starts when you start the piano.'}</p>
        )}
        <p className="muted small">Velocity, sustain pedal (CC64) and soft pedal (CC67) are supported. MIDI plays at its true pitch; transpose still applies.</p>
      </Card>

      <p className="credits">
        Samples: Salamander Grand Piano by Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>.
      </p>
    </div>
  );
}
