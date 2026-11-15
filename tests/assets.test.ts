import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

const ASSETS: Record<string, { bytes: number; sha256: string }> = {
  "rom/mon32.bin": { bytes: 2048, sha256: "b52bc01ce40fc03e4c6e2369b74e30ef9e9cebc6db73c03988d76587af3eb946" },
  "rom/rk_font.bin": { bytes: 2048, sha256: "ce94d5a13e5d1fe4cb3f0047ce16e7bbb851e5eabcb9ca32caeae5aeb63ab2fd" },
  "games/KLAD.RK": { bytes: 13144, sha256: "7cbaecf722c73ce50922f175988b056f706518bfce4cba8a9f5b2a52dc934314" },
  "games/PITON.GAM": { bytes: 520, sha256: "049e4cfa3a3e8f5e8cdaa7ff61a7db811c1c85921d74cdc256e10620bc30356c" },
  "games/PACMAN.GAM": { bytes: 4543, sha256: "b54211e1c7d16d564ee16bdff3037bca050ad6ea308467a6486b40d436e81934" },
  "games/TETRIS.RK": { bytes: 4362, sha256: "f20b086648d16030b6058ad85450b8a1edf57e09f1ca10d095e5dc900acad88c" },
  "games/XONIX.GAM": { bytes: 1918, sha256: "b08d965f383376e7aedaaedf4c62c655302528860c8b136834d159f5068754a7" },
};

describe("vendor assets", () => {
  for (const [rel, expected] of Object.entries(ASSETS)) {
    it(`has ${rel}`, () => {
      const bytes = readFileSync(new URL(`../public/${rel}`, import.meta.url));
      expect(bytes.length).toBe(expected.bytes);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(expected.sha256);
    });
  }

  it("has the monitor entry vector at the start of the ROM", () => {
    const rom = readFileSync(new URL("../public/rom/mon32.bin", import.meta.url));
    expect(rom.subarray(0, 3).toString("hex")).toBe("c336f8");
  });
});
