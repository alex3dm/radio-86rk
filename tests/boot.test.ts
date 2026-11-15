import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Machine } from "../src/core/machine";
import { decodeScreen } from "../src/core/screen";

const rom = new Uint8Array(readFileSync(new URL("../public/rom/mon32.bin", import.meta.url)));

describe("monitor boot", () => {
  it("prints the radio-86rk title", () => {
    const machine = new Machine(rom);
    machine.boot();
    const frame = decodeScreen(machine.memory, machine.crtc, machine.dma);
    const title = frame.cells.slice(3 * 78 + 8, 3 * 78 + 18).map((cell) => cell.char);
    expect(String.fromCharCode(...title)).toBe("radio-86rk");
    const prompt = frame.cells.slice(4 * 78 + 8, 4 * 78 + 11).map((cell) => cell.char);
    expect(String.fromCharCode(...prompt)).toBe("-->");
    expect(machine.crtc.charsPerRow).toBe(78);
    expect(machine.crtc.rows).toBe(30);
    expect(machine.dma.base).toBe(0x76d0);
    expect(machine.dma.count).toBe(2340);
    expect(machine.frameTicks()).toBeGreaterThan(35_000);
    expect(machine.frameTicks()).toBeLessThan(36_500);
  });
});
