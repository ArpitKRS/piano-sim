import type { Binding } from './keymap';

/** US-layout characters for each physical key: [plain, with Shift]. Used when the browser can't tell us the layout. */
const US: Record<string, [string, string]> = {
  Backquote: ['`', '~'], Minus: ['-', '_'], Equal: ['=', '+'], BracketLeft: ['[', '{'], BracketRight: [']', '}'],
  Backslash: ['\\', '|'], Semicolon: [';', ':'], Quote: ["'", '"'], Comma: [',', '<'], Period: ['.', '>'],
  Slash: ['/', '?'], IntlBackslash: ['\\', '|'],
  Digit1: ['1', '!'], Digit2: ['2', '@'], Digit3: ['3', '#'], Digit4: ['4', '$'], Digit5: ['5', '%'],
  Digit6: ['6', '^'], Digit7: ['7', '&'], Digit8: ['8', '*'], Digit9: ['9', '('], Digit0: ['0', ')'],
};

let layoutMap: Map<string, string> | null = null;

/** Ask the browser (Chromium) for the user's real keyboard layout so labels match the printed keys. */
export async function loadKeyboardLayout(): Promise<void> {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
  try {
    if (kb?.getLayoutMap) layoutMap = new Map(await kb.getLayoutMap());
  } catch {
    layoutMap = null;
  }
}

function plainChar(code: string): string {
  const fromLayout = layoutMap?.get(code);
  if (fromLayout) return fromLayout;
  if (code.startsWith('Key')) return code.slice(3).toLowerCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) {
    const rest = code.slice(6);
    const sym: Record<string, string> = { Decimal: '.', Add: '+', Subtract: '-', Multiply: '*', Divide: '/' };
    return `N${sym[rest] ?? rest}`;
  }
  return US[code]?.[0] ?? code;
}

/** The character printed on the key, e.g. "q", "Q", "!", ";". */
export function keyLabel(code: string, shift: boolean): string {
  const plain = plainChar(code);
  if (!shift) return plain;
  if (/^\p{L}$/u.test(plain)) return plain.toUpperCase();
  const us = US[code];
  if (us && us[0] === plain) return us[1];
  return `⇧${plain}`;
}

export const bindingLabel = (b: Pick<Binding, 'code' | 'shift'>): string => keyLabel(b.code, b.shift);
