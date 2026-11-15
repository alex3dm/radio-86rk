import { describe, expect, it } from "vitest";
import { Cpu8080, FLAG_C, FLAG_Z } from "../src/core/cpu8080";
import { FlatBus, run } from "./helpers/cpu";

describe("stack and 16-bit operations", () => {
  it("pushes and pops a register pair", () => {
    const { cpu, bus } = run([0x31, 0x00, 0x80, 0x21, 0x34, 0x12, 0xe5, 0xc1], 4);
    expect(cpu.b).toBe(0x12);
    expect(cpu.c).toBe(0x34);
    expect(cpu.sp).toBe(0x8000);
    expect(bus.mem[0x7ffe]).toBe(0x34);
    expect(bus.mem[0x7fff]).toBe(0x12);
  });

  it("saves and restores PSW with the fixed bit", () => {
    const { cpu } = run([0x3e, 0x12, 0xf5, 0x3e, 0x00, 0xf1], 4);
    expect(cpu.a).toBe(0x12);
    expect(cpu.flags).toBe(0x02);
  });

  it("exchanges HL and DE", () => {
    const { cpu } = run([0x21, 0x34, 0x12, 0x11, 0x78, 0x56, 0xeb], 3);
    expect(cpu.h).toBe(0x56);
    expect(cpu.l).toBe(0x78);
    expect(cpu.d).toBe(0x12);
    expect(cpu.e).toBe(0x34);
  });

  it("exchanges HL with the top of stack", () => {
    const { cpu, bus } = run([0x31, 0x00, 0x80, 0x21, 0x34, 0x12, 0x01, 0x78, 0x56, 0xc5, 0xe3], 5);
    expect(cpu.h).toBe(0x56);
    expect(cpu.l).toBe(0x78);
    expect(bus.mem[0x7ffe]).toBe(0x34);
    expect(bus.mem[0x7fff]).toBe(0x12);
  });

  it("moves HL to SP", () => {
    const { cpu } = run([0x21, 0x00, 0x80, 0xf9], 2);
    expect(cpu.sp).toBe(0x8000);
  });

  it("adds a pair with carry and no other flags", () => {
    const { cpu } = run([0x21, 0xff, 0xff, 0x01, 0x01, 0x00, 0x3e, 0x01, 0xb7, 0x09], 5);
    expect((cpu.h << 8) | cpu.l).toBe(0x0000);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
    expect(cpu.flags & FLAG_Z).toBe(0); // DAD does not touch Z
  });

  it("increments and decrements pairs without touching flags", () => {
    const { cpu } = run([0x01, 0xff, 0xff, 0x37, 0x03], 3);
    expect(cpu.b).toBe(0x00);
    expect(cpu.c).toBe(0x00);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
    const decremented = run([0x01, 0x00, 0x00, 0x0b], 2).cpu;
    expect(decremented.b).toBe(0xff);
    expect(decremented.c).toBe(0xff);
  });
});

describe("memory operations", () => {
  it("loads and stores the accumulator", () => {
    const loaded = run([0x3a, 0x00, 0x01], 1, { 0x0100: 0x42 }).cpu;
    expect(loaded.a).toBe(0x42);
    const stored = run([0x3e, 0x77, 0x32, 0x00, 0x02], 2);
    expect(stored.bus.mem[0x0200]).toBe(0x77);
  });

  it("loads and stores HL", () => {
    const loaded = run([0x2a, 0x00, 0x03], 1, { 0x0300: 0x34, 0x0301: 0x12 }).cpu;
    expect(loaded.h).toBe(0x12);
    expect(loaded.l).toBe(0x34);
    const stored = run([0x21, 0x34, 0x12, 0x22, 0x00, 0x04], 2);
    expect(stored.bus.mem[0x0400]).toBe(0x34);
    expect(stored.bus.mem[0x0401]).toBe(0x12);
  });

  it("uses BC and DE indirect access", () => {
    const { cpu, bus } = run([0x01, 0x00, 0x05, 0x3e, 0x66, 0x02, 0x3e, 0x00, 0x0a], 5);
    expect(bus.mem[0x0500]).toBe(0x66);
    expect(cpu.a).toBe(0x66);
  });

  it("reads and writes ports through the bus", () => {
    const inResult = run([0xdb, 0x12], 1);
    expect(inResult.cpu.a).toBe(0x00);
    expect(inResult.bus.lastRead).toBe(0x12);

    const outResult = run([0x3e, 0x5a, 0xd3, 0x34], 2);
    expect(outResult.bus.lastWrite).toBe(0x34);
    expect(outResult.bus.lastWriteValue).toBe(0x5a);
  });
});

describe("control flow", () => {
  it("jumps", () => {
    expect(run([0xc3, 0x10, 0x00], 1).cpu.pc).toBe(0x0010);
  });

  it("takes and skips conditional jumps", () => {
    const taken = run([0x3e, 0x00, 0xb7, 0xca, 0x20, 0x00], 3).cpu;
    expect(taken.pc).toBe(0x0020);
    const skipped = run([0x3e, 0x01, 0xb7, 0xca, 0x20, 0x00], 3).cpu;
    expect(skipped.pc).toBe(0x0006);
  });

  it("calls and returns", () => {
    const called = run([0xcd, 0x06, 0x00, 0x00, 0x00, 0x00, 0xc9], 1).cpu;
    expect(called.pc).toBe(0x0006);
    expect(called.sp).toBe(0xfffe);
    const returned = run([0xcd, 0x06, 0x00, 0x00, 0x00, 0x00, 0xc9], 2).cpu;
    expect(returned.pc).toBe(0x0003);
    expect(returned.sp).toBe(0x0000);
  });

  it("sets and clears the interrupt enable flag", () => {
    expect(run([0xfb], 1).cpu.iff).toBe(true);
    expect(run([0xf3], 1).cpu.iff).toBe(false);
  });

  it("halts and stays halted", () => {
    const { cpu } = run([0x76], 1);
    expect(cpu.halted).toBe(true);
    expect(cpu.pc).toBe(0x0001);
    expect(cpu.step()).toBe(4);
    expect(cpu.pc).toBe(0x0001);
  });

  it("resets all state", () => {
    const { cpu } = run([0x3e, 0xff, 0xfb, 0x76], 3);
    cpu.reset();
    expect(cpu.a).toBe(0);
    expect(cpu.sp).toBe(0);
    expect(cpu.pc).toBe(0);
    expect(cpu.iff).toBe(false);
    expect(cpu.halted).toBe(false);
    expect(cpu.flags).toBe(0x02);
  });
});

describe("opcode sweep", () => {
  it("executes every opcode without throwing and returns 4..18 ticks", () => {
    for (let opcode = 0; opcode < 256; opcode += 1) {
      const bus = new FlatBus();
      bus.mem[0] = opcode;
      const cpu = new Cpu8080(bus);
      const ticks = cpu.step();
      expect(ticks, `opcode 0x${opcode.toString(16)}`).toBeGreaterThanOrEqual(4);
      expect(ticks, `opcode 0x${opcode.toString(16)}`).toBeLessThanOrEqual(18);
      if (opcode === 0x76) {
        expect(ticks).toBe(7);
        expect(cpu.halted).toBe(true);
      }
    }
  });
});
