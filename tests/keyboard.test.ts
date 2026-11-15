import { describe, expect, it } from "vitest";
import { Keyboard } from "../src/core/keyboard";

describe("keyboard matrix", () => {
  it("starts with all keys released", () => {
    const keyboard = new Keyboard();
    expect(Array.from(keyboard.rows)).toEqual([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    expect(keyboard.modifiers).toBe(0xff);
  });

  it("selects row 4 for KeyA and reads an active-low column", () => {
    const keyboard = new Keyboard();
    keyboard.keyDown("KeyA");
    expect(keyboard.rows[4]).toBe(0xfd);
    expect(keyboard.readColumns(0xef)).toBe(0xfd);
    expect(keyboard.readColumns(0xff)).toBe(0xff);
    keyboard.keyUp("KeyA");
    expect(keyboard.readColumns(0xef)).toBe(0xff);
  });

  it("uses the documented matrix cell for KeyB", () => {
    const keyboard = new Keyboard();
    keyboard.keyDown("KeyB");
    expect(keyboard.rows[4]).toBe(0xfb);
    keyboard.keyUp("KeyB");
    expect(keyboard.rows[4]).toBe(0xff);
  });

  it("handles modifiers as active-low bits", () => {
    const keyboard = new Keyboard();
    keyboard.keyDown("ShiftLeft");
    expect(keyboard.modifiers & 0x20).toBe(0);
    keyboard.keyDown("ShiftRight");
    expect(keyboard.modifiers & 0x20).toBe(0);
    keyboard.keyUp("ShiftLeft");
    expect(keyboard.modifiers & 0x20).toBe(0);
    keyboard.keyUp("ShiftRight");
    expect(keyboard.modifiers & 0x20).toBe(0x20);

    keyboard.keyDown("ControlLeft");
    expect(keyboard.modifiers & 0x40).toBe(0);
    keyboard.keyDown("F10");
    expect(keyboard.modifiers & 0x80).toBe(0);
  });

  it("releases everything", () => {
    const keyboard = new Keyboard();
    keyboard.keyDown("KeyA");
    keyboard.keyDown("ShiftLeft");
    keyboard.releaseAll();
    expect(keyboard.rows.every((row) => row === 0xff)).toBe(true);
    expect(keyboard.modifiers).toBe(0xff);
  });

  it("ignores unknown codes", () => {
    const keyboard = new Keyboard();
    keyboard.keyDown("MetaLeft");
    expect(keyboard.rows.every((row) => row === 0xff)).toBe(true);
  });

  it("survives auto-repeat without sticking", () => {
    const keyboard = new Keyboard();
    keyboard.keyDown("KeyA");
    keyboard.keyDown("KeyA");
    keyboard.keyUp("KeyA");
    expect(keyboard.rows[4]).toBe(0xff);
  });
});
