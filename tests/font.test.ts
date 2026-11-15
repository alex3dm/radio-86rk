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
