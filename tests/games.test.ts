import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Machine } from "../src/core/machine";
import { parseProgram } from "../src/core/tape";

const rom = new Uint8Array(readFileSync(new URL("../public/rom/mon32.bin", import.meta.url)));

const GAME_FILES = ["KLAD.RK", "PITON.GAM", "PACMAN.GAM", "TETRIS.RK", "XONIX.GAM"];

function gameBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`../public/games/${name}`, import.meta.url)));
}

describe("program loading", () => {
  it("loads KLAD byte-for-byte and jumps to its entry", () => {
    const program = parseProgram("KLAD.RK", gameBytes("KLAD.RK"));
    const machine = new Machine(rom);
    machine.boot();
    machine.loadProgram(program);
    expect(machine.cpu.pc).toBe(program.entry);
    for (let i = 0; i < program.data.length; i += 1) {
      if (machine.memory.read(program.start + i) !== program.data[i]) {
        throw new Error(`mismatch at ${(program.start + i).toString(16)}`);
      }
    }
  });

  it("rejects a program that does not fit into RAM", () => {
    const machine = new Machine(rom);
    machine.boot();
    const program = {
      name: "TOOHIGH.RK",
      start: 0x7fff,
      end: 0x8000,
      entry: 0x7fff,
      data: new Uint8Array([1, 2]),
    };
    expect(() => machine.loadProgram(program)).toThrow(/ОЗУ|0x7FFF/i);
  });

  it("runs every bundled game for 60 frames without crashing", () => {
    for (const file of GAME_FILES) {
      const program = parseProgram(file, gameBytes(file));
      const machine = new Machine(rom);
      machine.boot();
      machine.loadProgram(program);
      expect(() => machine.runTicks(60 * machine.frameTicks()), file).not.toThrow();
      expect(machine.cpu.halted, file).toBe(false);
      const nonBlank = machine.screen().cells.filter((cell) => cell.char !== 0).length;
      expect(nonBlank, file).toBeGreaterThan(20);
    }
  }, 60_000);

  it("draws the KLAD field after 30 frames", () => {
    const program = parseProgram("KLAD.RK", gameBytes("KLAD.RK"));
    const machine = new Machine(rom);
    machine.boot();
    machine.loadProgram(program);
    machine.runTicks(30 * machine.frameTicks());
    expect(machine.screen().cells.filter((cell) => cell.char !== 0).length).toBeGreaterThan(10);
  });
});
