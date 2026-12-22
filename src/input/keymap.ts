import { isBlack } from '../notes';

/**
 * A computer-key → piano-key binding. `code` is KeyboardEvent.code (physical key, layout independent),
 * `shift` whether Shift must be held, and `note` the MIDI note it plays at octave shift 0.
 */
export interface Binding {
  code: string;
  shift: boolean;
  note: number;
}

export type AssignMode = 'move' | 'swap';

export const bindingId = (code: string, shift: boolean): string => (shift ? `S+${code}` : code);

/** White keys of the classic 61-key virtual-piano layout, left to right, starting at C2. */
const CLASSIC_WHITE_CODES = [
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0',
  'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP',
  'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL',
  'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM',
] as const;
const CLASSIC_LOW = 36; // C2
const CLASSIC_HIGH = 96; // C7

/** Classic virtual-piano layout (61 keys, C2–C7): one long line of white keys, black keys on Shift + the same key. */
export function classicBindings(): Binding[] {
  const out: Binding[] = [];
  let note = CLASSIC_LOW;
  for (const code of CLASSIC_WHITE_CODES) {
    out.push({ code, shift: false, note });
    if (isBlack(note + 1) && note + 1 <= CLASSIC_HIGH) out.push({ code, shift: true, note: note + 1 });
    note += isBlack(note + 1) ? 2 : 1;
  }
  return out;
}

/**
 * One hand's "piano" on two keyboard rows: white keys on `whiteRow`, and each black key on the row above,
 * in the key that sits between its two white neighbours (which is the key at the next index).
 */
function pianoRows(whiteRow: readonly string[], blackRow: readonly string[], startNote: number): Binding[] {
  const out: Binding[] = [];
  let note = startNote;
  whiteRow.forEach((code, i) => {
    out.push({ code, shift: false, note });
    if (isBlack(note + 1) && blackRow[i + 1]) out.push({ code: blackRow[i + 1], shift: false, note: note + 1 });
    note += isBlack(note + 1) ? 2 : 1;
  });
  return out;
}

const Q_ROW = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'];
const NUMBER_ROW = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const Z_ROW = ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'];
const HOME_ROW = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];

/**
 * Two-hand practice layout: each hand gets a piano-shaped pair of rows, no Shift.
 * Left hand  Q W E R T Y U I O P [ ] = C3–G4, black keys on 2 3 · 5 6 7 · 9 0 · =
 * Right hand Z X C V B N M , . /     = C4–E5, black keys on S D · G H J · L ;
 * The hands overlap on C4–G4 so either can play around middle C.
 */
export function twoHandBindings(): Binding[] {
  return [...pianoRows(Q_ROW, NUMBER_ROW, 48), ...pianoRows(Z_ROW, HOME_ROW, 60)];
}

/** The earlier two-hand layout (left hand on the Z row from C3, right hand on the Q row from C4). */
export function legacyTwoHandBindings(): Binding[] {
  return [...pianoRows(Z_ROW, HOME_ROW, 48), ...pianoRows(Q_ROW, NUMBER_ROW, 60)];
}

/** Whether a key sits on the number row or the Q row: the left hand's side of the two-hand layout. */
export const isTopRowCode = (code: string): boolean =>
  /^(Digit\d|Key[QWERTYUIOP]|BracketLeft|BracketRight|Minus|Equal|Backslash)$/.test(code);

export type LayoutPreset = 'two-hand' | 'classic';

export const LAYOUT_PRESETS: Record<LayoutPreset, { label: string; build: () => Binding[] }> = {
  'two-hand': { label: 'Two-hand', build: twoHandBindings },
  classic: { label: 'Classic', build: classicBindings },
};

export const defaultBindings = twoHandBindings;

const layoutKey = (list: readonly Binding[]) => list.map((b) => `${bindingId(b.code, b.shift)}=${b.note}`).sort().join(',');

/** Whether these bindings are exactly the earlier two-hand layout (saved before the hands were swapped). */
export const isLegacyTwoHand = (bindings: readonly Binding[]): boolean => layoutKey(bindings) === layoutKey(legacyTwoHandBindings());

/** Which preset these bindings match exactly, or null if customised. */
export function matchPreset(bindings: readonly Binding[]): LayoutPreset | null {
  const key = layoutKey;
  const mine = key(bindings);
  for (const id of Object.keys(LAYOUT_PRESETS) as LayoutPreset[]) if (key(LAYOUT_PRESETS[id].build()) === mine) return id;
  return null;
}

/** Look up a key press. With Shift held and no Shift binding, fall back to the plain key so a stray Shift doesn't mute notes. */
export function lookup(index: ReadonlyMap<string, Binding>, code: string, shift: boolean): Binding | undefined {
  return index.get(bindingId(code, shift)) ?? (shift ? index.get(bindingId(code, false)) : undefined);
}

export function buildIndex(bindings: readonly Binding[]): Map<string, Binding> {
  const index = new Map<string, Binding>();
  for (const b of bindings) index.set(bindingId(b.code, b.shift), b);
  return index;
}

export function findBinding(bindings: readonly Binding[], code: string, shift: boolean): Binding | undefined {
  return bindings.find((b) => b.code === code && b.shift === shift);
}

export function bindingsForNote(bindings: readonly Binding[], note: number): Binding[] {
  return bindings.filter((b) => b.note === note);
}

/**
 * Bind `code`(+shift) to `note`. If the key is already bound elsewhere:
 *  - 'move': it now plays `note` instead.
 *  - 'swap': it plays `note`, and the keys that played `note` take over its old note.
 * Returns a new array; the input is not mutated.
 */
export function assignBinding(
  bindings: readonly Binding[],
  code: string,
  shift: boolean,
  note: number,
  mode: AssignMode = 'move',
): Binding[] {
  const existing = findBinding(bindings, code, shift);
  if (!existing) return [...bindings, { code, shift, note }];
  if (existing.note === note) return [...bindings];
  const oldNote = existing.note;
  return bindings.map((b) => {
    if (b === existing) return { ...b, note };
    if (mode === 'swap' && b.note === note) return { ...b, note: oldNote };
    return b;
  });
}

export function clearNote(bindings: readonly Binding[], note: number): Binding[] {
  return bindings.filter((b) => b.note !== note);
}

const RESERVED = new Set([
  'Space', 'Escape', 'Tab', 'Enter', 'NumpadEnter', 'Backspace', 'Delete',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
  'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'CapsLock', 'ContextMenu', 'NumLock', 'ScrollLock',
  'Pause', 'PrintScreen', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Fn', 'FnLock',
]);

/** Keys that cannot be bound: reserved controls, modifiers and function keys. */
export function isBindableCode(code: string): boolean {
  if (!code || RESERVED.has(code)) return false;
  if (/^F\d{1,2}$/.test(code)) return false;
  if (/^(Audio|Media|Browser|Launch)/.test(code)) return false;
  return true;
}

/** Validate untrusted data (an imported file or saved state). Throws with a readable message. */
export function parseBindings(data: unknown): Binding[] {
  const list = Array.isArray(data) ? data : (data as { bindings?: unknown } | null)?.bindings;
  if (!Array.isArray(list)) throw new Error('Expected a list of key bindings.');
  const seen = new Set<string>();
  const out: Binding[] = [];
  for (const item of list) {
    const { code, shift, note } = (item ?? {}) as Record<string, unknown>;
    if (typeof code !== 'string' || !isBindableCode(code)) throw new Error(`Invalid key code: ${String(code)}`);
    if (typeof shift !== 'boolean') throw new Error(`Invalid shift flag for ${code}`);
    if (typeof note !== 'number' || !Number.isInteger(note) || note < 0 || note > 127) {
      throw new Error(`Invalid note for ${code}: ${String(note)}`);
    }
    const id = bindingId(code, shift);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ code, shift, note });
  }
  return out;
}
