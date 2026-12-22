import { useMemo, useSyncExternalStore } from 'react';
import { piano } from '../instance';
import { matchPreset } from '../input/keymap';
import { noteName } from '../notes';
import { useSettings } from '../state/store';

const CHORDS: [number[], string][] = [
  [[0, 4, 7], ''], [[0, 3, 7], 'm'], [[0, 3, 6], 'dim'], [[0, 4, 8], 'aug'], [[0, 5, 7], 'sus4'], [[0, 2, 7], 'sus2'],
  [[0, 4, 7, 10], '7'], [[0, 4, 7, 11], 'maj7'], [[0, 3, 7, 10], 'm7'], [[0, 3, 6, 10], 'm7♭5'], [[0, 3, 6, 9], 'dim7'],
  [[0, 4, 7, 9], '6'], [[0, 3, 7, 9], 'm6'], [[0, 4, 7, 2], 'add9'],
];
const PC = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** Name the chord formed by the held notes (pitch classes only), with the bass note if it isn't the root. */
function chordName(notes: number[]): string | null {
  const pcs = [...new Set(notes.map((n) => n % 12))];
  if (pcs.length < 3) return null;
  const bass = Math.min(...notes) % 12;
  for (const root of pcs) {
    const rel = new Set(pcs.map((p) => (p - root + 12) % 12));
    for (const [shape, suffix] of CHORDS) {
      if (shape.length === rel.size && shape.every((i) => rel.has(i))) {
        return `${PC[root]}${suffix}${bass !== root ? ` / ${PC[bass]}` : ''}`;
      }
    }
  }
  return null;
}

export function NowPlaying() {
  const { pressed, pedal } = useSyncExternalStore(piano.subscribe, piano.getSnapshot);
  const transpose = useSettings((s) => s.transpose);
  const octave = useSettings((s) => s.octave);
  const bindings = useSettings((s) => s.bindings);
  const preset = useMemo(() => matchPreset(bindings), [bindings]);
  const sounded = [...pressed].sort((a, b) => a - b).map((n) => n + transpose);
  const chord = chordName(sounded);

  return (
    <div className="now-playing">
      <div className="np-main" aria-live="off">
        {sounded.length === 0 ? (
          <span className="np-idle">Play something.</span>
        ) : (
          <>
            <span className="np-chord">{chord ?? noteName(sounded[sounded.length - 1])}</span>
            <span className="np-notes">{sounded.map(noteName).join('  ·  ')}</span>
          </>
        )}
      </div>
      <div className="np-status">
        <span className={`chip ${pedal ? 'lit' : ''}`}>Sustain {pedal ? 'on' : 'off'}</span>
        {octave !== 0 && <span className="chip">Octave {octave > 0 ? `+${octave}` : octave}</span>}
        {transpose !== 0 && <span className="chip">Transpose {transpose > 0 ? `+${transpose}` : transpose}</span>}
      </div>
      <dl className="hints">
        {preset === 'classic' ? (
          <>
            <div><dt><kbd>1</kbd>…<kbd>m</kbd></dt><dd>white keys</dd></div>
            <div><dt><kbd>Shift</kbd> + key</dt><dd>black keys</dd></div>
          </>
        ) : preset === 'two-hand' ? (
          <>
            <div><dt><kbd>Q</kbd>…<kbd>]</kbd></dt><dd>left hand</dd></div>
            <div><dt><kbd>Z</kbd>…<kbd>/</kbd></dt><dd>right hand</dd></div>
            <div><dt>row above</dt><dd>black keys</dd></div>
          </>
        ) : (
          <div><dt>Labels on the keys</dt><dd>show your custom layout</dd></div>
        )}
        <div><dt><kbd>Space</kbd></dt><dd>sustain pedal</dd></div>
        <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>octave</dd></div>
        <div><dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>transpose</dd></div>
        <div><dt><kbd>Esc</kbd></dt><dd>silence all</dd></div>
      </dl>
    </div>
  );
}
