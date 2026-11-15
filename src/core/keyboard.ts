export type KeyCell = readonly [row: number, bit: number];

/**
 * PC `event.code` -> [keyboard row, active-low column bit].
 * Positions follow the RK-86 ЙЦУКЕН matrix, not the letter names.
 */
export const KEY_MAP: Readonly<Record<string, KeyCell>> = {
  F8: [0, 0x01],
  F9: [0, 0x02],
  F5: [0, 0x04],
  F1: [0, 0x08],
  F2: [0, 0x10],
  F3: [0, 0x20],
  F4: [0, 0x40],

  Tab: [1, 0x01],
  Backquote: [1, 0x02],
  Enter: [1, 0x04],
  Backspace: [1, 0x08],
  ArrowLeft: [1, 0x10],
  ArrowUp: [1, 0x20],
  ArrowRight: [1, 0x40],
  ArrowDown: [1, 0x80],

  Digit0: [2, 0x01],
  Digit1: [2, 0x02],
  Digit2: [2, 0x04],
  Digit3: [2, 0x08],
  Digit4: [2, 0x10],
  Digit5: [2, 0x20],
  Digit6: [2, 0x40],
  Digit7: [2, 0x80],

  Digit8: [3, 0x01],
  Digit9: [3, 0x02],
  F6: [3, 0x04],
  Semicolon: [3, 0x08],
  Comma: [3, 0x10],
  Minus: [3, 0x20],
  Period: [3, 0x40],
  Slash: [3, 0x80],

  F7: [4, 0x01],
  KeyA: [4, 0x02],
  KeyB: [4, 0x04],
  KeyC: [4, 0x08],
  KeyD: [4, 0x10],
  KeyE: [4, 0x20],
  KeyF: [4, 0x40],
  KeyG: [4, 0x80],

  KeyH: [5, 0x01],
  KeyI: [5, 0x02],
  KeyJ: [5, 0x04],
  KeyK: [5, 0x08],
  KeyL: [5, 0x10],
  KeyM: [5, 0x20],
  KeyN: [5, 0x40],
  KeyO: [5, 0x80],

  KeyP: [6, 0x01],
  KeyQ: [6, 0x02],
  KeyR: [6, 0x04],
  KeyS: [6, 0x08],
  KeyT: [6, 0x10],
  KeyU: [6, 0x20],
  KeyV: [6, 0x40],
  KeyW: [6, 0x80],

  KeyX: [7, 0x01],
  KeyY: [7, 0x02],
  KeyZ: [7, 0x04],
  BracketLeft: [7, 0x08],
  Backslash: [7, 0x10],
  BracketRight: [7, 0x20],
  Quote: [7, 0x40],
  Space: [7, 0x80],
};

export const MODIFIER_MAP: Readonly<Record<string, number>> = {
  ShiftLeft: 0x20,
  ShiftRight: 0x20,
  ControlLeft: 0x40,
  F10: 0x80,
};

export class Keyboard {
  rows = new Uint8Array(8);
  modifiers = 0xff;
  private readonly heldModifiers = new Map<string, number>();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.rows.fill(0xff);
    this.heldModifiers.clear();
    this.modifiers = 0xff;
  }

  private updateModifiers(): void {
    let modifiers = 0xff;
    for (const bit of this.heldModifiers.values()) modifiers &= ~bit;
    this.modifiers = modifiers & 0xff;
  }

  keyDown(code: string): void {
    const modifier = MODIFIER_MAP[code];
    if (modifier !== undefined) {
      this.heldModifiers.set(code, modifier);
      this.updateModifiers();
      return;
    }
    const cell = KEY_MAP[code];
    if (cell) this.rows[cell[0]] &= ~cell[1];
  }

  keyUp(code: string): void {
    const modifier = MODIFIER_MAP[code];
    if (modifier !== undefined) {
      this.heldModifiers.delete(code);
      this.updateModifiers();
      return;
    }
    const cell = KEY_MAP[code];
    if (cell) this.rows[cell[0]] |= cell[1];
  }

  releaseAll(): void {
    this.reset();
  }

  /** `selectedRows` is the PPI port A latch; rows are selected by a low bit. */
  readColumns(selectedRows: number): number {
    const selected = ~selectedRows & 0xff;
    let columns = 0xff;
    for (let row = 0; row < 8; row += 1) {
      if (selected & (1 << row)) columns &= this.rows[row];
    }
    return columns & 0xff;
  }
}
