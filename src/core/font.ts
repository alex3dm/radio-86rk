// Glyphs are 6 pixels wide in bits 5..0 of each row; bits 7..6 are padding.
export class Font {
  private readonly data: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.data = bytes.slice(0, 2048);
  }

  rows(code: number, bank = 0): Uint8Array {
    const offset = (bank * 128 + (code & 0x7f)) * 8;
    const rows = new Uint8Array(8);
    for (let y = 0; y < 8; y += 1) rows[y] = ~this.data[offset + y] & 0x3f;
    return rows;
  }

  pixel(code: number, x: number, y: number, bank = 0): boolean {
    if (x < 0 || x > 5 || y < 0 || y > 7) return false;
    const offset = (bank * 128 + (code & 0x7f)) * 8 + y;
    return ((~this.data[offset] & 0x3f) >> (5 - x)) & 1 ? true : false;
  }
}
