import type { Crtc8275 } from "./crtc8275";
import type { Dma8257 } from "./dma8257";

export interface ScreenCell {
  char: number;
  attrs: number;
  blink: boolean;
}

export interface ScreenFrame {
  width: number;
  height: number;
  cells: ScreenCell[];
  cursorX: number;
  cursorY: number;
}

export function decodeScreen(
  memory: { read(address: number): number },
  crtc: Crtc8275,
  dma: Dma8257,
): ScreenFrame {
  const width = crtc.charsPerRow;
  const height = crtc.rows;
  const cells: ScreenCell[] = [];

  const blank = (attrs: number, blink: boolean): ScreenCell => ({ char: 0, attrs, blink });

  if (width <= 0 || height <= 0) {
    return { width, height, cells, cursorX: crtc.cursorX, cursorY: crtc.cursorY };
  }

  let latchedAttrs = 0;
  let latchedBlink = false;
  const total = width * height;
  for (let index = 0; index < total; index += 1) cells[index] = blank(0, false);

  const limit = dma.count;
  let position = 0;
  let frameStopped = false;

  for (let row = 0; row < height; row += 1) {
    let rowStopped = frameStopped;
    for (let x = 0; x < width; x += 1) {
      const index = row * width + x;
      if (rowStopped || position >= limit) {
        cells[index] = blank(latchedAttrs, latchedBlink);
        continue;
      }

      const raw = memory.read((dma.base + position) & 0xffff) & 0xff;
      position += 1;

      if (raw >= 0xf8) {
        frameStopped = true;
        rowStopped = true;
        cells[index] = blank(latchedAttrs, latchedBlink);
        continue;
      }
      if (raw >= 0xf0) {
        rowStopped = true;
        cells[index] = blank(latchedAttrs, latchedBlink);
        continue;
      }
      if (raw >= 0xc0) {
        cells[index] = blank(latchedAttrs, latchedBlink);
        continue;
      }
      if (raw >= 0x80) {
        latchedAttrs = raw;
        latchedBlink = (raw & 0x02) !== 0;
        let char = 0;
        if (crtc.transparentAttrs && position < limit) {
          char = memory.read((dma.base + position) & 0xffff) & 0x7f;
          position += 1;
        }
        cells[index] = { char, attrs: latchedAttrs, blink: latchedBlink };
        continue;
      }

      cells[index] = { char: raw, attrs: latchedAttrs, blink: latchedBlink };
    }

    if (!frameStopped) {
      const nominal = (row + 1) * width;
      if (position < nominal) position = nominal;
    }
  }

  return { width, height, cells, cursorX: crtc.cursorX, cursorY: crtc.cursorY };
}
