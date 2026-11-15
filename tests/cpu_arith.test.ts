import { describe, expect, it } from "vitest";
import { FLAG_A, FLAG_C, FLAG_P, FLAG_S, FLAG_Z } from "../src/core/cpu8080";
import { run } from "./helpers/cpu";

describe("8-bit arithmetic and flags", () => {
  it("ADI adds and sets auxiliary carry", () => {
    const { cpu } = run([0x3e, 0x0f, 0xc6, 0x01], 2);
    expect(cpu.a).toBe(0x10);
    expect(cpu.flags & FLAG_A).toBe(FLAG_A);
    expect(cpu.flags & FLAG_C).toBe(0);
    expect(cpu.flags & FLAG_Z).toBe(0);
    expect(cpu.flags & FLAG_P).toBe(0); // odd parity
  });

  it("ADI wraps with carry and zero", () => {
    const { cpu } = run([0x3e, 0xff, 0xc6, 0x01], 2);
    expect(cpu.a).toBe(0x00);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
    expect(cpu.flags & FLAG_Z).toBe(FLAG_Z);
    expect(cpu.flags & FLAG_A).toBe(FLAG_A);
  });

  it("SUI borrows and sets sign", () => {
    const { cpu } = run([0x3e, 0x00, 0xd6, 0x01], 2);
    expect(cpu.a).toBe(0xff);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
    expect(cpu.flags & FLAG_S).toBe(FLAG_S);
    expect(cpu.flags & FLAG_A).toBe(FLAG_A);
  });

  it("ADD A doubles and wraps", () => {
    const { cpu } = run([0x3e, 0x80, 0x87], 2);
    expect(cpu.a).toBe(0x00);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
    expect(cpu.flags & FLAG_Z).toBe(FLAG_Z);
    expect(cpu.flags & FLAG_A).toBe(0);
    expect(cpu.flags & FLAG_P).toBe(FLAG_P);
  });

  it("CPI compares without storing", () => {
    const { cpu } = run([0x3e, 0x3c, 0xfe, 0x3c], 2);
    expect(cpu.a).toBe(0x3c);
    expect(cpu.flags & FLAG_Z).toBe(FLAG_Z);
    expect(cpu.flags & FLAG_C).toBe(0);
  });

  it("ANA clears carry and sets auxiliary carry from operands", () => {
    const { cpu } = run([0x3e, 0x55, 0xe6, 0x0f], 2);
    expect(cpu.a).toBe(0x05);
    expect(cpu.flags & FLAG_C).toBe(0);
    expect(cpu.flags & FLAG_A).toBe(FLAG_A);
  });

  it("INR sets auxiliary carry at nibble overflow and keeps carry", () => {
    const { cpu } = run([0x3e, 0x0f, 0x3c], 2);
    expect(cpu.a).toBe(0x10);
    expect(cpu.flags & FLAG_A).toBe(FLAG_A);
    expect(cpu.flags & FLAG_C).toBe(0);
  });

  it("DCR sets auxiliary carry at nibble borrow and keeps carry", () => {
    const { cpu } = run([0x3e, 0x10, 0x3d], 2);
    expect(cpu.a).toBe(0x0f);
    expect(cpu.flags & FLAG_A).toBe(FLAG_A);
    expect(cpu.flags & FLAG_C).toBe(0);
  });

  it("sets S/Z/P for 0x80, 0x00 and 0x7F", () => {
    expect(run([0x3e, 0x80, 0xc6, 0x00], 2).cpu.flags & FLAG_S).toBe(FLAG_S);
    expect(run([0x3e, 0x80, 0xc6, 0x00], 2).cpu.flags & FLAG_P).toBe(0);

    expect(run([0x3e, 0x00, 0xc6, 0x00], 2).cpu.flags & FLAG_Z).toBe(FLAG_Z);
    expect(run([0x3e, 0x00, 0xc6, 0x00], 2).cpu.flags & FLAG_P).toBe(FLAG_P);

    expect(run([0x3e, 0x7f, 0xc6, 0x00], 2).cpu.flags & FLAG_S).toBe(0);
    expect(run([0x3e, 0x7f, 0xc6, 0x00], 2).cpu.flags & FLAG_P).toBe(0); // 7 bits
  });
});

describe("DAA", () => {
  const daa = (a: number, add: number) => run([0x3e, a, 0xc6, add, 0x27], 3).cpu;

  it("adjusts the low nibble", () => {
    const cpu = daa(0x15, 0x27);
    expect(cpu.a).toBe(0x42);
    expect(cpu.flags & FLAG_C).toBe(0);
  });

  it("produces a carry out of 99 + 01", () => {
    const cpu = daa(0x99, 0x01);
    expect(cpu.a).toBe(0x00);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
    expect(cpu.flags & FLAG_Z).toBe(FLAG_Z);
  });

  it("produces 98 with carry out of 99 + 99", () => {
    const cpu = daa(0x99, 0x99);
    expect(cpu.a).toBe(0x98);
    expect(cpu.flags & FLAG_C).toBe(FLAG_C);
  });

  it("adjusts when auxiliary carry is set but the low nibble is small", () => {
    const cpu = daa(0x19, 0x28);
    expect(cpu.a).toBe(0x47);
    expect(cpu.flags & FLAG_C).toBe(0);
  });
});
