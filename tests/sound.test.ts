import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Machine } from "../src/core/machine";

const rom = new Uint8Array(readFileSync(new URL("../public/rom/mon32.bin", import.meta.url)));

describe("speaker", () => {
  it("emits one edge per IFF change at the end of the instruction", () => {
    const events: Array<[number, number]> = [];
    const machine = new Machine(rom, { speaker: { setLevel: (level, tick) => events.push([level, tick]) } });
    machine.reset();
    machine.memory.load(0, new Uint8Array([0xfb, 0xf3, 0xfb]));
    machine.memory.overlay = false;
    machine.step();
    machine.step();
    machine.step();
    expect(events.map(([level]) => level)).toEqual([1, 0, 1]);
    expect(events[0][1]).toBeGreaterThan(0);
    expect(events[2][1]).toBeGreaterThan(events[0][1]);
  });

  it("does not emit for ordinary instructions or a halt", () => {
    const events: Array<[number, number]> = [];
    const machine = new Machine(rom, { speaker: { setLevel: (level, tick) => events.push([level, tick]) } });
    machine.reset();
    machine.memory.load(0, new Uint8Array([0x3e, 0x01, 0x76]));
    machine.memory.overlay = false;
    machine.step();
    machine.step();
    expect(events).toEqual([]);
  });

  it("drops the speaker level on reset without a spurious edge", () => {
    const events: Array<[number, number]> = [];
    const machine = new Machine(rom, { speaker: { setLevel: (level, tick) => events.push([level, tick]) } });
    machine.reset();
    machine.memory.load(0, new Uint8Array([0xfb]));
    machine.memory.overlay = false;
    machine.step();
    expect(events.map(([level]) => level)).toEqual([1]);
    machine.reset();
    expect(events.map(([level]) => level)).toEqual([1, 0]);
  });
});
