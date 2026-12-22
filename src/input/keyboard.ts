import type { PianoController } from '../audio/controller';
import { inPianoRange } from '../notes';
import { useSettings, useUi } from '../state/store';
import { buildIndex, lookup } from './keymap';

const TEXT_TYPES = new Set(['text', 'search', 'email', 'number', 'password', 'url', 'tel']);

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && TEXT_TYPES.has(target.type);
}

const isFormControl = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement;

/**
 * Plays the piano from the computer keyboard. Notes are tracked by physical key (`e.code`), so letting go
 * of Shift before the letter still stops the right note. Returns a cleanup function.
 */
export function attachKeyboard(piano: PianoController): () => void {
  let index = buildIndex(useSettings.getState().bindings);
  const unsubscribe = useSettings.subscribe((s, prev) => {
    if (s.bindings !== prev.bindings) index = buildIndex(s.bindings);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (useUi.getState().selectedNote !== null) return; // the remap dialog is listening for a key
    if (isTextField(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const s = useSettings.getState();

    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      piano.setPedal('kb', s.pedalMode === 'toggle' ? !piano.isPedalSourceDown('kb') : true);
      return;
    }

    if (e.code.startsWith('Arrow') && !isFormControl(e.target)) {
      e.preventDefault();
      if (e.code === 'ArrowLeft') s.shiftOctave(-1);
      if (e.code === 'ArrowRight') s.shiftOctave(1);
      if (e.code === 'ArrowUp') s.shiftTranspose(1);
      if (e.code === 'ArrowDown') s.shiftTranspose(-1);
      return;
    }

    if (e.code === 'Escape') {
      piano.reset();
      return;
    }

    const binding = lookup(index, e.code, e.shiftKey);
    if (!binding) return;
    e.preventDefault();
    if (e.repeat) return;
    const visual = binding.note + s.octave * 12;
    if (inPianoRange(visual)) piano.press(`kb:${e.code}`, visual, s.touch);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      if (isTextField(e.target)) return;
      e.preventDefault(); // stops a focused button from being "clicked" by the pedal
      if (useSettings.getState().pedalMode === 'hold') piano.setPedal('kb', false);
      return;
    }
    if (piano.isHeld(`kb:${e.code}`)) {
      e.preventDefault();
      piano.release(`kb:${e.code}`);
    }
  };

  // Keyup events are lost when focus leaves the page: let go of everything the keyboard was holding.
  const onFocusLost = () => {
    piano.releaseByPrefix('kb:');
    if (useSettings.getState().pedalMode === 'hold') piano.setPedal('kb', false);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') onFocusLost();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onFocusLost);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    unsubscribe();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onFocusLost);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
