import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { Font } from "../src/core/font";

const font = new Font(new Uint8Array(readFileSync(new URL("../public/rom/rk_font.bin", import.meta.url))));

it("maps A exactly like the reference glyph", () => {
  expect(Array.from(font.rows(0x41))).toEqual([0x04, 0x0a, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x00]);
});

it("maps Cyrillic Р (lowercase code 0x72)", () => {
  expect(Array.from(font.rows(0x72)).slice(0, 4)).toEqual([0x1e, 0x11, 0x11, 0x1e]);
});

it("samples glyph bits 5..0, not 7..2", () => {
  // Row 0 of 'A' is 000100 in six-bit space: the top pixel is third from left.
  expect(font.pixel(0x41, 3, 0)).toBe(true);
  expect(font.pixel(0x41, 5, 0)).toBe(false);
  // Row 0 of Cyrillic Р is 011110: pixels 1..4.
  expect(font.pixel(0x72, 1, 0)).toBe(true);
  expect(font.pixel(0x72, 4, 0)).toBe(true);
  expect(font.pixel(0x72, 5, 0)).toBe(false);
});
