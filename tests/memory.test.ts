import { describe, expect, it } from "vitest";
import { Memory } from "../src/core/memory";

function makeRom(): Uint8Array {
  const rom = new Uint8Array(2048);
  rom[0x000] = 0xc3;
  rom[0x001] = 0x36;
  rom[0x002] = 0xf8;
  rom[0x700] = 0x55;
  rom[0x7ff] = 0xaa;
  return rom;
}

describe("memory", () => {
  it("reads and writes RAM", () => {
    const memory = new Memory(makeRom());
    memory.overlay = false;
    memory.write(0x0100, 0x42);
    expect(memory.read(0x0100)).toBe(0x42);
  });

  it("mirrors the ROM across the top window", () => {
    const memory = new Memory(makeRom());
    expect(memory.readRom(0xf800)).toBe(0xc3);
    expect(memory.readRom(0xe000)).toBe(0xc3);
    expect(memory.readRom(0xffff)).toBe(0xaa);
  });

  it("overlays the ROM at zero until disabled", () => {
    const memory = new Memory(makeRom());
    memory.reset();
    expect(memory.overlay).toBe(true);
    expect(memory.read(0x0000)).toBe(0xc3);
    expect(memory.read(0x0700)).toBe(0x55);
    memory.overlay = false;
    expect(memory.read(0x0000)).toBe(0x00);
  });

  it("loads a program image into RAM", () => {
    const memory = new Memory(makeRom());
    memory.overlay = false;
    memory.load(0x0100, new Uint8Array([1, 2, 3]));
    expect([memory.read(0x0100), memory.read(0x0101), memory.read(0x0102)]).toEqual([1, 2, 3]);
  });

  it("does not turn RAM writes into ROM writes", () => {
    const memory = new Memory(makeRom());
    memory.overlay = false;
    memory.write(0x0000, 0x99);
    expect(memory.read(0x0000)).toBe(0x99);
    memory.reset();
    expect(memory.read(0x0000)).toBe(0xc3);
  });
});
