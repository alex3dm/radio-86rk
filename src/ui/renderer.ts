import type { Font } from "../core/font";
import type { Machine } from "../core/machine";

const CHAR_WIDTH = 6;
const GLYPH_HEIGHT = 8;
const CELL_HEIGHT = 10;
const CPU_HZ = 1_780_000;
const CURSOR_BLINK_TICKS = CPU_HZ / 4;

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly atlas: HTMLCanvasElement;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    font: Font,
  ) {
    canvas.width = 78 * CHAR_WIDTH;
    canvas.height = 30 * CELL_HEIGHT;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;

    this.atlas = document.createElement("canvas");
    this.atlas.width = CHAR_WIDTH;
    this.atlas.height = 128 * GLYPH_HEIGHT;
    const atlasContext = this.atlas.getContext("2d")!;
    const image = atlasContext.createImageData(CHAR_WIDTH, 128 * GLYPH_HEIGHT);
    for (let code = 0; code < 128; code += 1) {
      for (let y = 0; y < GLYPH_HEIGHT; y += 1) {
        for (let x = 0; x < CHAR_WIDTH; x += 1) {
          const index = ((code * GLYPH_HEIGHT + y) * CHAR_WIDTH + x) * 4;
          const on = font.pixel(code, x, y);
          image.data[index] = 255;
          image.data[index + 1] = 255;
          image.data[index + 2] = 255;
          image.data[index + 3] = on ? 255 : 0;
        }
      }
    }
    atlasContext.putImageData(image, 0, 0);
  }

  draw(machine: Machine): void {
    const frame = machine.screen();
    const ctx = this.ctx;
    const blinkOff = Math.floor(machine.ticks / (CPU_HZ / 2)) % 2 === 1;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    for (let y = 0; y < frame.height; y += 1) {
      for (let x = 0; x < frame.width; x += 1) {
        const cell = frame.cells[y * frame.width + x];
        if (!cell) continue;
        const char = cell.blink && blinkOff ? 0 : cell.char;
        const reverse = (cell.attrs & 0x10) !== 0;
        const underline = (cell.attrs & 0x20) !== 0;
        if (char === 0 && !reverse && !underline) continue;
        this.drawCell(x, y, char, reverse, underline);
      }
    }

    const cursorVisible = Math.floor(machine.ticks / CURSOR_BLINK_TICKS) % 2 === 0;
    if (cursorVisible && frame.cursorX >= 0 && frame.cursorX < frame.width && frame.cursorY >= 0 && frame.cursorY < frame.height) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(frame.cursorX * CHAR_WIDTH, frame.cursorY * CELL_HEIGHT + CELL_HEIGHT - 1, CHAR_WIDTH, 1);
    }
  }

  private drawCell(x: number, y: number, char: number, reverse: boolean, underline: boolean): void {
    const ctx = this.ctx;
    const dx = x * CHAR_WIDTH;
    const dy = y * CELL_HEIGHT;
    if (reverse) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(dx, dy, CHAR_WIDTH, CELL_HEIGHT);
    }
    if (char > 0) {
      if (reverse) ctx.globalCompositeOperation = "difference";
      ctx.drawImage(this.atlas, 0, char * GLYPH_HEIGHT, CHAR_WIDTH, GLYPH_HEIGHT, dx, dy, CHAR_WIDTH, GLYPH_HEIGHT);
      if (reverse) ctx.globalCompositeOperation = "source-over";
    }
    if (underline) {
      ctx.fillStyle = reverse ? "#000000" : "#ffffff";
      ctx.fillRect(dx, dy + (reverse ? CELL_HEIGHT - 2 : CELL_HEIGHT - 1), CHAR_WIDTH, 1);
    }
  }
}
