import { describe, expect, it, vi } from "vitest";
import { Keyboard } from "../src/core/keyboard";
import { Ppi8255, type TapeLine } from "../src/core/ppi8255";

function makeTape(): TapeLine & { writeBit: ReturnType<typeof vi.fn> } {
  return {
    levelAt: (tick: number) => (tick % 2) as 0 | 1,
    writeBit: vi.fn(),
  } as TapeLine & { writeBit: ReturnType<typeof vi.fn> };
}

describe("8255 ppi", () => {
  it("reads the selected keyboard row through port B", () => {
    const keyboard = new Keyboard();
    const ppi = new Ppi8255(keyboard, makeTape());
    ppi.write(0, 0xef);
    keyboard.keyDown("KeyA");
    expect(ppi.read(1, 0)).toBe(0xfd);
  });

  it("reads modifiers and the tape input on port C", () => {
    const keyboard = new Keyboard();
    const ppi = new Ppi8255(keyboard, makeTape());
    expect(ppi.read(2, 1)).toBe(0xf0); // modifiers high, tape level 1
    expect(ppi.read(2, 0)).toBe(0xe0); // tape level 0
    keyboard.keyDown("ShiftLeft");
    expect(ppi.read(2, 1)).toBe(0xd0);
  });

  it("sets and clears PC3 via the control register", () => {
    const keyboard = new Keyboard();
    const ppi = new Ppi8255(keyboard, makeTape());
    ppi.write(3, 0x8a);
    expect(ppi.control).toBe(0x8a);
    expect(ppi.rusLat).toBe(false);
    ppi.write(3, 0x07);
    expect(ppi.rusLat).toBe(true);
    ppi.write(3, 0x06);
    expect(ppi.rusLat).toBe(false);
  });

  it("sends port C bit 0 to the tape output", () => {
    const keyboard = new Keyboard();
    const tape = makeTape();
    const ppi = new Ppi8255(keyboard, tape);
    ppi.write(2, 0x01);
    expect(tape.writeBit).toHaveBeenLastCalledWith(1);
    ppi.write(2, 0x00);
    expect(tape.writeBit).toHaveBeenLastCalledWith(0);
  });

  it("reads port A back as a latch", () => {
    const keyboard = new Keyboard();
    const ppi = new Ppi8255(keyboard, makeTape());
    ppi.write(0, 0x7f);
    expect(ppi.read(0, 0)).toBe(0x7f);
    expect(ppi.portA).toBe(0x7f);
  });

  it("resets its output latches", () => {
    const keyboard = new Keyboard();
    const ppi = new Ppi8255(keyboard, makeTape());
    ppi.write(0, 0xef);
    ppi.write(2, 0x0f);
    ppi.write(3, 0x8a);
    ppi.reset();
    expect(ppi.portA).toBe(0);
    expect(ppi.portC).toBe(0);
    expect(ppi.control).toBe(0);
  });
});
