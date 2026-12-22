import { describe, expect, it } from 'vitest';
import {
  assignBinding, buildIndex, classicBindings, clearNote, defaultBindings, findBinding, isBindableCode, lookup,
  isLegacyTwoHand, isTopRowCode, legacyTwoHandBindings, matchPreset, parseBindings, twoHandBindings,
} from './keymap';

const note = (code: string, shift = false) => findBinding(classicBindings(), code, shift)?.note;
const twoHand = (code: string) => findBinding(twoHandBindings(), code, false)?.note;

describe('twoHandBindings (default)', () => {
  it('is the default layout', () => {
    expect(defaultBindings()).toEqual(twoHandBindings());
  });

  it('uses no Shift and no key twice', () => {
    const b = twoHandBindings();
    expect(b.every((x) => !x.shift)).toBe(true);
    expect(buildIndex(b).size).toBe(b.length);
  });

  it('left hand: Q row whites from C3, number row blacks between them', () => {
    expect(['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'].map(twoHand))
      .toEqual([48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67]);
    expect(['Digit2', 'Digit3', 'Digit5', 'Digit6', 'Digit7', 'Digit9', 'Digit0', 'Equal'].map(twoHand))
      .toEqual([49, 51, 54, 56, 58, 61, 63, 66]);
    expect(twoHand('Digit4')).toBeUndefined(); // no black key between E and F
    expect(['KeyQ', 'Digit2', 'KeyP'].every(isTopRowCode)).toBe(true);
  });

  it('right hand: Z row whites from middle C, home row blacks between them', () => {
    expect(['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'].map(twoHand))
      .toEqual([60, 62, 64, 65, 67, 69, 71, 72, 74, 76]);
    expect(['KeyS', 'KeyD', 'KeyG', 'KeyH', 'KeyJ', 'KeyL', 'Semicolon'].map(twoHand)).toEqual([61, 63, 66, 68, 70, 73, 75]);
    expect(twoHand('KeyA')).toBeUndefined();
    expect(twoHand('KeyF')).toBeUndefined();
    expect(['KeyZ', 'KeyS', 'Comma'].some(isTopRowCode)).toBe(false);
  });

  it('covers every semitone from C3 to E5', () => {
    const notes = new Set(twoHandBindings().map((b) => b.note));
    for (let n = 48; n <= 76; n++) expect(notes.has(n)).toBe(true);
  });

  it('recognises the earlier layout (hands the other way round) so saved settings can be upgraded', () => {
    expect(isLegacyTwoHand([...legacyTwoHandBindings()].reverse())).toBe(true);
    expect(isLegacyTwoHand(twoHandBindings())).toBe(false);
    expect(findBinding(legacyTwoHandBindings(), 'KeyZ', false)?.note).toBe(48);
  });
});

describe('matchPreset', () => {
  it('recognises presets regardless of order, and custom maps', () => {
    expect(matchPreset([...twoHandBindings()].reverse())).toBe('two-hand');
    expect(matchPreset(classicBindings())).toBe('classic');
    expect(matchPreset(assignBinding(twoHandBindings(), 'KeyA', false, 47))).toBeNull();
  });
});

describe('lookup', () => {
  const index = buildIndex([{ code: 'KeyQ', shift: false, note: 60 }, { code: 'KeyW', shift: true, note: 61 }, { code: 'KeyW', shift: false, note: 62 }]);
  it('falls back to the plain key when Shift has no binding', () => {
    expect(lookup(index, 'KeyQ', true)?.note).toBe(60);
  });
  it('prefers the Shift binding when there is one', () => {
    expect(lookup(index, 'KeyW', true)?.note).toBe(61);
  });
});

describe('classicBindings', () => {
  it('covers 61 keys, C2 to C7, with no duplicate keys or notes', () => {
    const b = classicBindings();
    expect(b).toHaveLength(61);
    expect(buildIndex(b).size).toBe(61);
    const notes = b.map((x) => x.note).sort((a, z) => a - z);
    expect(notes[0]).toBe(36);
    expect(notes[60]).toBe(96);
    expect(new Set(notes).size).toBe(61);
  });

  it('matches the classic layout: 1 = C2, t = middle C, m = C7', () => {
    expect(note('Digit1')).toBe(36);
    expect(note('KeyT')).toBe(60);
    expect(note('KeyM')).toBe(96);
  });

  it('puts black keys on Shift + the white key below them', () => {
    expect(note('Digit1', true)).toBe(37); // ! = C#2
    expect(note('Digit2', true)).toBe(39); // @ = D#2
    expect(note('Digit3', true)).toBeUndefined(); // E has no sharp
    expect(note('Digit4', true)).toBe(42); // $ = F#2
    expect(note('KeyT', true)).toBe(61); // T = C#4
    expect(note('KeyB', true)).toBe(94); // B = A#6
    expect(note('KeyM', true)).toBeUndefined(); // C#7 is outside the 61-key range
  });
});

describe('assignBinding', () => {
  const base = [
    { code: 'KeyA', shift: false, note: 60 },
    { code: 'KeyB', shift: false, note: 62 },
  ];

  it('adds a new binding for an unbound key', () => {
    expect(assignBinding(base, 'KeyC', true, 64)).toContainEqual({ code: 'KeyC', shift: true, note: 64 });
  });

  it('moves a bound key to the new note', () => {
    const out = assignBinding(base, 'KeyA', false, 62, 'move');
    expect(findBinding(out, 'KeyA', false)?.note).toBe(62);
    expect(findBinding(out, 'KeyB', false)?.note).toBe(62);
  });

  it('swaps: the keys on the target note take the old note', () => {
    const out = assignBinding(base, 'KeyA', false, 62, 'swap');
    expect(findBinding(out, 'KeyA', false)?.note).toBe(62);
    expect(findBinding(out, 'KeyB', false)?.note).toBe(60);
  });

  it('does not mutate its input', () => {
    const copy = structuredClone(base);
    assignBinding(base, 'KeyA', false, 62, 'swap');
    expect(base).toEqual(copy);
  });

  it('clearNote removes every key bound to a note', () => {
    const out = clearNote([...base, { code: 'KeyZ', shift: false, note: 60 }], 60);
    expect(out).toEqual([{ code: 'KeyB', shift: false, note: 62 }]);
  });
});

describe('isBindableCode', () => {
  it.each(['Space', 'Escape', 'ShiftLeft', 'ArrowUp', 'F5', 'Tab', ''])('rejects %s', (c) => {
    expect(isBindableCode(c)).toBe(false);
  });
  it.each(['KeyQ', 'Digit7', 'Semicolon', 'BracketLeft', 'Numpad5'])('accepts %s', (c) => {
    expect(isBindableCode(c)).toBe(true);
  });
});

describe('parseBindings', () => {
  it('accepts an exported file and drops duplicate keys', () => {
    const out = parseBindings({
      bindings: [
        { code: 'KeyQ', shift: false, note: 53 },
        { code: 'KeyQ', shift: false, note: 70 },
      ],
    });
    expect(out).toEqual([{ code: 'KeyQ', shift: false, note: 53 }]);
  });

  it.each([
    [null],
    [{ bindings: 'x' }],
    [[{ code: 'Space', shift: false, note: 60 }]],
    [[{ code: 'KeyQ', shift: 'yes', note: 60 }]],
    [[{ code: 'KeyQ', shift: false, note: 60.5 }]],
    [[{ code: 'KeyQ', shift: false, note: 200 }]],
  ])('rejects invalid data %#', (data) => {
    expect(() => parseBindings(data)).toThrow();
  });
});
