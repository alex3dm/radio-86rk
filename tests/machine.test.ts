import { describe, expect, it } from "vitest";
import { Machine } from "../src/core/machine";

function makeRom(): Uint8Array {
  const rom = new Uint8Array(2048);
  rom[0x000] = 0xc3;
  rom[0x001] = 0x36;
  rom[0x002] = 0xf8;
  rom[0x036] = 0x76;
  return rom;
}

describe("machine bus", () => {
  it("routes the keyboard through the ppi", () => {
    const machine = new Machine(makeRom());
    machine.write(0x8000, 0xef);
    machine.keyboard.keyDown("KeyA");
    expect(machine.read(0x8001)).toBe(0xfd);
  });

  it("routes the crtc registers", () => {
    const machine = new Machine(makeRom());
    expect(() => machine.write(0xc001, 0x00)).not.toThrow();
    expect(machine.read(0xc001)).toBe(0x00);
  });

  it("routes the dma registers on writes in the top window", () => {
    const machine = new Machine(makeRom());
    machine.write(0xe008, 0x80);
    machine.write(0xe004, 0xd0);
    machine.write(0xe004, 0x76);
    machine.write(0xe005, 0x23);
    machine.write(0xe005, 0x49);
    expect(machine.dma.base).toBe(0x76d0);
    expect(machine.dma.count).toBe(2340);
    expect(machine.memory.read(0x0004)).toBe(0x00);
  });

  it("reads the ROM from the top window", () => {
    const machine = new Machine(makeRom());
    expect(machine.read(0xe000)).toBe(0xc3);
    expect(machine.read(0xf836)).toBe(0x76);
  });

  it("clears state on reset", () => {
    const machine = new Machine(makeRom());
    machine.runTicks(100);
    machine.memory.write(0x0100, 0x42);
    machine.reset();
    expect(machine.ticks).toBe(0);
    expect(machine.cpu.pc).toBe(0);
    expect(machine.memory.overlay).toBe(true);
    expect(machine.memory.read(0x0100)).toBe(0x00);
  });

  it("runs the first instruction from the overlay and then disables it", () => {
    const machine = new Machine(makeRom());
    machine.reset();
    expect(machine.step()).toBe(10);
    expect(machine.cpu.pc).toBe(0xf836);
    expect(machine.memory.overlay).toBe(false);
    expect(machine.step()).toBe(7);
    expect(machine.cpu.halted).toBe(true);
  });

  it("calls onBeforeStep with the current pc", () => {
    const machine = new Machine(makeRom());
    const pcs: number[] = [];
    machine.onBeforeStep = (m) => pcs.push(m.cpu.pc);
    machine.step();
    expect(pcs).toEqual([0]);
  });

  it("reads DMA video bytes through the bus outside RAM", () => {
    const machine = new Machine(makeRom());
    machine.write(0xc001, 0x00);
    for (const value of [0x03, 0x01, 0x09, 0x93]) machine.write(0xc000, value);
    machine.write(0xe008, 0x80);
    machine.write(0xe004, 0xff);
    machine.write(0xe004, 0x7f);
    machine.write(0xe005, 0x01);
    machine.write(0xe005, 0x00);
    machine.memory.write(0x7fff, 0x41);
    machine.write(0x8000, 0x5a);
    const frame = machine.screen();
    expect(frame.cells[0].char).toBe(0x41);
    expect(frame.cells[1].char).toBe(0x5a);
  });

  it("computes the frame length from the crtc registers", () => {
    const machine = new Machine(makeRom());
    expect(machine.frameTicks()).toBe(35600);
    machine.write(0xc001, 0x00);
    for (const value of [0x4d, 0x1d, 0x99, 0x93]) machine.write(0xc000, value);
    expect(machine.frameTicks()).toBeGreaterThan(35000);
    expect(machine.frameTicks()).toBeLessThan(36500);
  });
});
