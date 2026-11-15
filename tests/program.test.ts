import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProgram } from "../src/core/tape";
import { isRomImage } from "../src/ui/file-actions";

const asset = (name: string) => new Uint8Array(readFileSync(new URL(`../public/games/${name}`, import.meta.url)));

describe("program parser", () => {
  it("parses an rk file without a sync byte", () => {
    const program = parseProgram("KLAD.RK", asset("KLAD.RK"));
    expect(program.start).toBe(0x0000);
    expect(program.end).toBe(0x334f);
    expect(program.data.length).toBe(0x3350);
    expect(program.entry).toBe(0x0000);
  });

  it("parses a gam file with a sync byte", () => {
    const program = parseProgram("PITON.GAM", asset("PITON.GAM"));
    expect(program.start).toBe(0x1100);
    expect(program.end).toBe(0x12ff);
    expect(program.data.length).toBe(512);
    expect(program.entry).toBe(0x1100);
  });

  it("parses tetris loaded at 0x6400", () => {
    const program = parseProgram("TETRIS.RK", asset("TETRIS.RK"));
    expect(program.start).toBe(0x6400);
    expect(program.end).toBe(0x74ff);
    expect(program.entry).toBe(0x6400);
  });

  it("treats .bin as a raw image at zero", () => {
    const program = parseProgram("TEST.bin", new Uint8Array([1, 2, 3]));
    expect(program.start).toBe(0);
    expect(program.end).toBe(2);
    expect(program.entry).toBe(0);
    expect(Array.from(program.data)).toEqual([1, 2, 3]);
  });

  it("ignores trailing bytes", () => {
    const program = parseProgram("KLAD.RK", asset("KLAD.RK"));
    expect(program.data.length).toBe(0x3350);
  });

  it("rejects an empty file", () => {
    expect(() => parseProgram("EMPTY.RK", new Uint8Array())).toThrow();
  });

  it("rejects a reversed address range", () => {
    const bytes = new Uint8Array([0x10, 0x00, 0x0f, 0x00]);
    expect(() => parseProgram("BAD.RK", bytes)).toThrow(/адрес/i);
  });

  it("rejects truncated data", () => {
    const bytes = new Uint8Array([0x00, 0x00, 0x00, 0x03, 0x11, 0x22]);
    expect(() => parseProgram("SHORT.RK", bytes)).toThrow(/данн/i);
  });

  it("rejects a raw image larger than the address space", () => {
    expect(() => parseProgram("HUGE.bin", new Uint8Array(0x10001))).toThrow(/размер/i);
  });

  it("recognizes ROM images by name", () => {
    expect(isRomImage("mon32.bin")).toBe(true);
    expect(isRomImage("MONITOR.BIN")).toBe(true);
    expect(isRomImage("KLAD.RK")).toBe(false);
  });
});
