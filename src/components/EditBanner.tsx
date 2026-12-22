import { useEffect, useState } from 'react';
import { keyLabel } from '../input/keyLabels';
import { assignBinding, bindingsForNote, clearNote, findBinding, isBindableCode, type AssignMode } from '../input/keymap';
import { noteName } from '../notes';
import { useSettings, useUi } from '../state/store';

interface Conflict {
  code: string;
  shift: boolean;
  from: number; // stored note the key currently plays
}

/** Shown in "Edit keys" mode: pick a piano key, then press the computer key that should play it. */
export function EditBanner() {
  const editMode = useUi((s) => s.editMode);
  const selected = useUi((s) => s.selectedNote);
  const patch = useUi((s) => s.patch);
  const bindings = useSettings((s) => s.bindings);
  const octave = useSettings((s) => s.octave);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Bindings are stored at octave shift 0.
  const stored = selected === null ? null : selected - octave * 12;
  const current = stored === null ? [] : bindingsForNote(bindings, stored);

  useEffect(() => setConflict(null), [selected]);

  useEffect(() => {
    if (stored === null || conflict) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return; // wait for the real key
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') {
        patch({ selectedNote: null });
        return;
      }
      if (e.code === 'Backspace' || e.code === 'Delete') {
        useSettings.getState().set({ bindings: clearNote(useSettings.getState().bindings, stored) });
        setMessage(`Cleared ${noteName(stored + octave * 12)}`);
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || !isBindableCode(e.code)) {
        setMessage(`“${e.key === ' ' ? 'Space' : e.key}” is reserved — pick another key.`);
        return;
      }
      const all = useSettings.getState().bindings;
      const existing = findBinding(all, e.code, e.shiftKey);
      if (existing && existing.note !== stored) {
        setConflict({ code: e.code, shift: e.shiftKey, from: existing.note });
        return;
      }
      useSettings.getState().set({ bindings: assignBinding(all, e.code, e.shiftKey, stored) });
      setMessage(`${keyLabel(e.code, e.shiftKey)} now plays ${noteName(stored + octave * 12)}`);
      patch({ selectedNote: null });
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [stored, conflict, octave, patch]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 2600);
    return () => clearTimeout(t);
  }, [message]);

  if (!editMode) return null;

  const resolve = (mode: AssignMode | null) => {
    if (mode && conflict && stored !== null) {
      useSettings.getState().set({ bindings: assignBinding(useSettings.getState().bindings, conflict.code, conflict.shift, stored, mode) });
      setMessage(`${keyLabel(conflict.code, conflict.shift)} now plays ${noteName(stored + octave * 12)}`);
      patch({ selectedNote: null });
    }
    setConflict(null);
  };

  return (
    <div className="edit-banner" role="status" aria-live="polite">
      {conflict && stored !== null ? (
        <>
          <span>
            <kbd>{keyLabel(conflict.code, conflict.shift)}</kbd> already plays <b>{noteName(conflict.from + octave * 12)}</b>.
          </span>
          <div className="banner-actions">
            <button type="button" className="primary" onClick={() => resolve('move')}>Move it to {noteName(selected!)}</button>
            <button type="button" onClick={() => resolve('swap')} disabled={current.length === 0} title={current.length ? 'The keys on this note take the old one' : 'This note has no keys to swap'}>
              Swap
            </button>
            <button type="button" onClick={() => resolve(null)}>Cancel</button>
          </div>
        </>
      ) : selected !== null ? (
        <>
          <span className="pulse-dot" />
          <span>
            Press a key for <b>{noteName(selected)}</b>
            {current.length > 0 && <> (now: {current.map((b) => <kbd key={b.code + b.shift}>{keyLabel(b.code, b.shift)}</kbd>)})</>}
            <small> Shift works too · Backspace clears · Esc cancels</small>
          </span>
        </>
      ) : (
        <span>{message ?? 'Editing keys — click a piano key, then press the computer key you want for it.'}</span>
      )}
      {message && selected !== null && <span className="banner-note">{message}</span>}
      <button type="button" className="banner-done" onClick={() => patch({ editMode: false, selectedNote: null })}>Done</button>
    </div>
  );
}
