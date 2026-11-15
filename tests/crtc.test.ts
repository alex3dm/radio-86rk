import { describe, expect, it } from "vitest";
import { Crtc8275 } from "../src/core/crtc8275";

describe("8275 crtc", () => {
  it("parses the monitor initialization sequence", () => {
    const crtc = new Crtc8275();
    crtc.write(1, 0x00);
    crtc.write(0, 0x4d);
    crtc.write(0, 0x1d);
    crtc.write(0, 0x99);
    crtc.write(0, 0x93);

    expect(crtc.charsPerRow).toBe(78);
    expect(crtc.rows).toBe(30);
    expect(crtc.charHeight).toBe(10);
    expect(crtc.underline).toBe(9);
    expect(crtc.hrtc).toBe(8);
    expect(crtc.vrtcRows).toBe(1);
    expect(crtc.transparentAttrs).toBe(true);
  });

  it("sets cursor coordinates", () => {
    const crtc = new Crtc8275();
    crtc.write(1, 0x80);
    crtc.write(0, 0x05);
    crtc.write(0, 0x02);
    expect(crtc.cursorX).toBe(5);
    expect(crtc.cursorY).toBe(2);
  });

  it("reports VRTC in the last tenth of the frame", () => {
    const crtc = new Crtc8275();
    expect(crtc.read(1, 0, 1000)).toBe(0x00);
    expect(crtc.read(1, 950, 1000)).toBe(0x20);
    expect(crtc.read(1, 950, 1000) & 0x10).toBe(0);
  });
});
