import { describe, expect, it } from "vitest";
import { Dma8257 } from "../src/core/dma8257";

describe("8257 dma", () => {
  it("programs the monitor video window", () => {
    const dma = new Dma8257();
    dma.write(8, 0x80);
    dma.write(4, 0xd0);
    dma.write(4, 0x76);
    dma.write(5, 0x23);
    dma.write(5, 0x49);
    expect(dma.base).toBe(0x76d0);
    expect(dma.count).toBe(2340);
  });

  it("keeps the window after mode 0xA4", () => {
    const dma = new Dma8257();
    dma.write(8, 0x80);
    dma.write(4, 0xd0);
    dma.write(4, 0x76);
    dma.write(5, 0x23);
    dma.write(5, 0x49);
    dma.write(8, 0xa4);
    expect(dma.base).toBe(0x76d0);
    expect(dma.count).toBe(2340);
  });

  it("accepts direct register writes without the 0x80 mode", () => {
    const dma = new Dma8257();
    dma.write(4, 0xd0);
    dma.write(4, 0x76);
    dma.write(5, 0x23);
    dma.write(5, 0x49);
    expect(dma.base).toBe(0x76d0);
    expect(dma.count).toBe(2340);
  });

  it("masks the count to 14 bits and adds one", () => {
    const dma = new Dma8257();
    dma.write(5, 0xff);
    dma.write(5, 0xff);
    expect(dma.count).toBe(0x4000);
  });
});
