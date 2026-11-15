import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Machine } from "../src/core/machine";
import { parseProgram, TapeDeck } from "../src/core/tape";
import { recordTape } from "../src/core/tape-encoder";

const rom = new Uint8Array(readFileSync(new URL("../public/rom/mon32.bin", import.meta.url)));
const pitonBytes = new Uint8Array(readFileSync(new URL("../public/games/PITON.GAM", import.meta.url)));

function press(machine: Machine, code: string, frames = 2): void {
  machine.keyboard.keyDown(code);
  machine.runTicks(frames * machine.frameTicks());
  machine.keyboard.keyUp(code);
  machine.runTicks(machine.frameTicks());
}

function typeTapeCommand(machine: Machine): void {
  press(machine, "KeyI"); // Latin I, the monitor command
  press(machine, "Space");
  for (const digit of ["Digit0", "Digit0", "Digit0", "Digit0"]) press(machine, digit);
  press(machine, "Enter");
}

function loaded(machine: Machine, start: number, data: Uint8Array): boolean {
  for (let i = 0; i < data.length; i += 1) {
    if (machine.memory.read(start + i) !== data[i]) return false;
  }
  return true;
}

describe("tape loading through the monitor", () => {
  it("loads PITON with the real monitor command", () => {
    const program = parseProgram("PITON.GAM", pitonBytes);
    const deck = new TapeDeck();
    deck.loadEdges(recordTape(rom, program));
    const machine = new Machine(rom, { tape: deck });
    machine.boot();
    deck.play(machine.ticks);
    typeTapeCommand(machine);

    let complete = false;
    for (let i = 0; i < 300 && !complete; i += 1) {
      machine.runTicks(50_000);
      complete = loaded(machine, program.start, program.data);
    }

    expect(complete).toBe(true);
    machine.runTicks(3_000_000);
    const nonBlank = machine.screen().cells.filter((cell) => cell.char !== 0).length;
    expect(nonBlank).toBeGreaterThan(0);
    expect(machine.screen().cells.some((cell) => cell.char === 0x3f)).toBe(false);

    // The monitor only loads; it does not auto-run. G <start> starts the game.
    const address = program.start.toString(16).toUpperCase().padStart(4, "0");
    press(machine, "KeyG");
    press(machine, "Space");
    for (const digit of address) press(machine, `Digit${digit}`);
    press(machine, "Enter");
    machine.runTicks(5 * machine.frameTicks());
    const text = machine.screen().cells
      .map((cell) => (cell.char >= 0x20 && cell.char < 0x7f ? String.fromCharCode(cell.char) : " "))
      .join("");
    expect(text).toContain("piton");
  }, 30_000);

  it("loads PITON with I and Enter only (offset defaults to zero)", () => {
    const program = parseProgram("PITON.GAM", pitonBytes);
    const deck = new TapeDeck();
    deck.loadEdges(recordTape(rom, program));
    const machine = new Machine(rom, { tape: deck });
    machine.boot();
    deck.play(machine.ticks);
    press(machine, "KeyI");
    press(machine, "Enter");

    let complete = false;
    for (let i = 0; i < 300 && !complete; i += 1) {
      machine.runTicks(50_000);
      complete = loaded(machine, program.start, program.data);
    }
    expect(complete).toBe(true);
    machine.runTicks(3_000_000);
    expect(machine.screen().cells.some((cell) => cell.char === 0x3f)).toBe(false);
  }, 30_000);

  it("starts the cassette when the monitor enters the read routine", () => {
    const program = parseProgram("PITON.GAM", pitonBytes);
    const deck = new TapeDeck();
    deck.loadEdges(recordTape(rom, program));
    const machine = new Machine(rom, { tape: deck });
    machine.boot();
    machine.onBeforeStep = (current) => {
      if (current.cpu.pc !== 0xfb9c) return;
      current.onBeforeStep = null;
      deck.play(current.ticks);
    };
    press(machine, "KeyI");
    press(machine, "Enter");

    let complete = false;
    for (let i = 0; i < 300 && !complete; i += 1) {
      machine.runTicks(50_000);
      complete = loaded(machine, program.start, program.data);
    }
    expect(complete).toBe(true);
    machine.runTicks(3_000_000);
    expect(machine.screen().cells.some((cell) => cell.char === 0x3f)).toBe(false);
  }, 30_000);

  it("survives a bad checksum and prints a question mark", () => {
    const program = parseProgram("PITON.GAM", pitonBytes);
    let sum = 0;
    for (const byte of program.data) sum = (sum + byte) & 0xffff;
    const deck = new TapeDeck();
    deck.loadEdges(recordTape(rom, program, (sum + 1) & 0xffff));
    const machine = new Machine(rom, { tape: deck });
    machine.boot();
    deck.play(machine.ticks);
    typeTapeCommand(machine);

    for (let i = 0; i < 300; i += 1) machine.runTicks(50_000);

    expect(machine.cpu.halted).toBe(false);
    expect(machine.screen().cells.some((cell) => cell.char === 0x3f)).toBe(true);
    expect(loaded(machine, program.start, program.data)).toBe(true);
  }, 30_000);
});
