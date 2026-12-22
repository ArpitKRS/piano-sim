import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { piano } from '../instance';
import { bindingLabel } from '../input/keyLabels';
import { isBlack, MIDDLE_C, noteName, PIANO_NOTES } from '../notes';
import { useSettings, useUi } from '../state/store';

const WHITE_NOTES = PIANO_NOTES.filter((n) => !isBlack(n));
const WHITE_W = 100 / WHITE_NOTES.length; // % of keyboard width
const BLACK_W = WHITE_W * 0.58;
/** Real black keys sit off-centre: C# and F# lean left, D# and A# lean right. */
const BLACK_OFFSET: Record<number, number> = { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 };

interface KeyGeom {
  note: number;
  black: boolean;
  left: number; // %
  width: number; // %
}

const KEYS: KeyGeom[] = (() => {
  const out: KeyGeom[] = [];
  let whiteIndex = 0;
  for (const note of PIANO_NOTES) {
    if (!isBlack(note)) {
      out.push({ note, black: false, left: whiteIndex * WHITE_W, width: WHITE_W });
      whiteIndex++;
    } else {
      const left = whiteIndex * WHITE_W - BLACK_W / 2 + BLACK_OFFSET[note % 12] * WHITE_W;
      out.push({ note, black: true, left, width: BLACK_W });
    }
  }
  return out;
})();
const GEOM = new Map(KEYS.map((k) => [k.note, k]));

function noteFromPoint(x: number, y: number): { note: number; depth: number } | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-note]');
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { note: Number(el.dataset.note), depth: Math.min(1, Math.max(0, (y - rect.top) / rect.height)) };
}

export function Piano() {
  const { pressed } = useSyncExternalStore(piano.subscribe, piano.getSnapshot);
  const bindings = useSettings((s) => s.bindings);
  const octave = useSettings((s) => s.octave);
  const labelMode = useSettings((s) => s.labelMode);
  const touch = useSettings((s) => s.touch);
  const editMode = useUi((s) => s.editMode);
  const selectedNote = useUi((s) => s.selectedNote);
  const pointers = useRef(new Map<number, number>());

  // Computer-key labels, placed on the key each binding plays at the current octave.
  const labels = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const b of bindings) {
      const visual = b.note + octave * 12;
      if (!GEOM.has(visual)) continue;
      const list = map.get(visual) ?? [];
      list.push(bindingLabel(b));
      map.set(visual, list);
    }
    return map;
  }, [bindings, octave]);

  // Felt-strip band showing which part of the piano the computer keyboard reaches.
  const band = useMemo(() => {
    const notes = [...labels.keys()];
    if (!notes.length) return null;
    const lo = GEOM.get(Math.min(...notes))!;
    const hi = GEOM.get(Math.max(...notes))!;
    return { left: lo.left, width: hi.left + hi.width - lo.left };
  }, [labels]);

  // Pointer up can happen anywhere on the page.
  useEffect(() => {
    const up = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return;
      pointers.current.delete(e.pointerId);
      piano.release(`ptr:${e.pointerId}`);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

  // Pressing deeper on the key (towards the player) plays louder.
  const velocityFor = (depth: number) => touch * (0.6 + 0.4 * depth) + 0.05;

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const hit = noteFromPoint(e.clientX, e.clientY);
    if (!hit) return;
    e.preventDefault();
    // Touch captures the pointer implicitly; release it so a finger can slide across keys.
    const target = e.target as Element;
    if (target.hasPointerCapture?.(e.pointerId)) target.releasePointerCapture(e.pointerId);
    if (editMode) useUi.getState().patch({ selectedNote: hit.note });
    pointers.current.set(e.pointerId, hit.note);
    piano.press(`ptr:${e.pointerId}`, hit.note, velocityFor(hit.depth));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const current = pointers.current.get(e.pointerId);
    if (current === undefined) return;
    const hit = noteFromPoint(e.clientX, e.clientY);
    if (!hit) {
      pointers.current.delete(e.pointerId);
      piano.release(`ptr:${e.pointerId}`);
    } else if (hit.note !== current) {
      // Glissando: slide onto the next key.
      pointers.current.set(e.pointerId, hit.note);
      piano.press(`ptr:${e.pointerId}`, hit.note, velocityFor(hit.depth));
    }
  };

  const showKeys = editMode || labelMode === 'key';

  return (
    <div className={`piano ${editMode ? 'editing' : ''}`}>
      <div className="felt">
        {band && <div className="reach" style={{ left: `${band.left}%`, width: `${band.width}%` }} title="Keys you can reach from your computer keyboard" />}
      </div>
      <div
        className="keys"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onContextMenu={(e) => e.preventDefault()}
        role="group"
        aria-label="Piano keyboard, 88 keys"
      >
        {KEYS.map((k) => {
          const keyLabels = labels.get(k.note);
          const caps = showKeys ? (keyLabels?.slice(0, 2) ?? []) : labelMode === 'note' && !k.black ? [noteName(k.note)] : [];
          const cls = [
            'key',
            k.black ? 'black' : 'white',
            pressed.has(k.note) ? 'down' : '',
            selectedNote === k.note ? 'selected' : '',
            editMode && !keyLabels ? 'unbound' : '',
          ].join(' ');
          return (
            <div
              key={k.note}
              data-note={k.note}
              className={cls}
              style={{ left: `${k.left}%`, width: `${k.width}%` }}
              aria-label={noteName(k.note)}
              aria-pressed={pressed.has(k.note)}
            >
              {k.note === MIDDLE_C && <span className="middle-c" title="Middle C" />}
              {caps.length > 0 && (
                <span className="caps">
                  {caps.map((c) => (
                    <span key={c} className={`cap ${showKeys ? '' : 'note'}`}>{c}</span>
                  ))}
                </span>
              )}
              {!k.black && k.note % 12 === 0 && <span className="octave-mark">{noteName(k.note)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
