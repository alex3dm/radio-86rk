import { describe, expect, it } from "vitest";
import { Crtc8275 } from "../src/core/crtc8275";
import { Dma8257 } from "../src/core/dma8257";
import { decodeScreen } from "../src/core/screen";

interface SetupOptions {
  width?: number;
  rows?: number;
  base?: number;
  count?: number;
  transparent?: boolean;
  charHeight?: number;
}

function setup(options: SetupOptions = {}) {
  const width = options.width ?? 4;
  const rows = options.rows ?? 2;
  const base = options.base ?? 0x1000;
  const count = options.count ?? 8;
  const transparent = options.transparent ?? true;
  const charHeight = options.charHeight ?? 10;

  const mem = new Uint8Array(0x10000);
  const crtc = new Crtc8275();
  crtc.write(1, 0x00);
  crtc.write(0, width - 1);
  crtc.write(0, rows - 1);
  crtc.write(0, charHeight - 1);
  crtc.write(0, transparent ? 0x93 : 0xd3);

  const dma = new Dma8257();
  const raw = (count - 1) & 0x3fff;
  dma.write(8, 0x80);
  dma.write(4, base & 0xff);
  dma.write(4, (base >> 8) & 0xff);
  dma.write(5, raw & 0xff);
  dma.write(5, (raw >> 8) & 0xff);

  const memory = { read: (address: number) => mem[address & 0xffff] };
  return { mem, crtc, dma, memory };
}

describe("screen decoder", () => {
  it("decodes a plain text frame", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.fill(0x41, 0x1000, 0x1008);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.width).toBe(4);
    expect(frame.height).toBe(2);
    expect(frame.cells.map((cell) => cell.char)).toEqual([0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41, 0x41]);
    expect(frame.cells.every((cell) => cell.attrs === 0)).toBe(true);
  });

  it("handles a transparent field attribute and its FIFO byte", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.set([0x41, 0x90, 0x42, 0x43], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].char).toBe(0x41);
    expect(frame.cells[1].char).toBe(0x42);
    expect(frame.cells[1].attrs).toBe(0x90);
    expect(frame.cells[2].char).toBe(0x43);
    expect(frame.cells[3].char).toBe(0);
  });

  it("blanks character attribute cells without changing latched attributes", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.set([0x41, 0xc0, 0x42, 0x43], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].char).toBe(0x41);
    expect(frame.cells[1].char).toBe(0);
    expect(frame.cells[2].char).toBe(0x42);
    expect(frame.cells[2].attrs).toBe(0);
  });

  it("aligns an early end of line to the nominal row boundary", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.set([0x41, 0xf1], 0x1000);
    mem[0x1004] = 0x5a;
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].char).toBe(0x41);
    expect(frame.cells[1].char).toBe(0);
    expect(frame.cells[4].char).toBe(0x5a);
  });

  it("keeps the actual position after an attribute shifts the stream", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.set([0x90, 0x42, 0x43, 0x44, 0x45, 0x5a], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].char).toBe(0x42);
    expect(frame.cells[4].char).toBe(0x5a);
  });

  it("stops the frame on 0xF8", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.set([0x41, 0xf8, 0x42, 0x43], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].char).toBe(0x41);
    expect(frame.cells.slice(1).every((cell) => cell.char === 0)).toBe(true);
  });

  it("blanks rows beyond the DMA count", () => {
    const { mem, crtc, dma, memory } = setup({ count: 2 });
    mem.set([0x41, 0x42], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells.slice(0, 2).map((cell) => cell.char)).toEqual([0x41, 0x42]);
    expect(frame.cells.slice(2).every((cell) => cell.char === 0)).toBe(true);
  });

  it("does not fail when the DMA window wraps the address space", () => {
    const { mem, crtc, dma, memory } = setup({ base: 0xfff0, count: 1000 });
    mem.fill(0x41, 0xfff0);
    expect(() => decodeScreen(memory, crtc, dma)).not.toThrow();
    expect(decodeScreen(memory, crtc, dma).cells).toHaveLength(8);
  });

  it("latches attributes and blink", () => {
    const { mem, crtc, dma, memory } = setup();
    mem.set([0x90, 0x42, 0x92, 0x43], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].attrs).toBe(0x90);
    expect(frame.cells[0].blink).toBe(false);
    expect(frame.cells[1].attrs).toBe(0x92);
    expect(frame.cells[1].blink).toBe(true);
  });

  it("blanks field attribute cells in visible mode without consuming FIFO", () => {
    const { mem, crtc, dma, memory } = setup({ transparent: false });
    mem.set([0x90, 0x42, 0x43, 0x44], 0x1000);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cells[0].char).toBe(0);
    expect(frame.cells[1].char).toBe(0x42);
    expect(frame.cells[2].char).toBe(0x43);
  });

  it("reports the cursor", () => {
    const { crtc, dma, memory } = setup();
    crtc.write(1, 0x80);
    crtc.write(0, 2);
    crtc.write(0, 1);
    const frame = decodeScreen(memory, crtc, dma);
    expect(frame.cursorX).toBe(2);
    expect(frame.cursorY).toBe(1);
  });
});
