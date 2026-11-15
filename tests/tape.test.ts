import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProgram, rk86Checksum, TapeDeck, tapeBlock } from "../src/core/tape";
import { recordTape } from "../src/core/tape-encoder";

const rom = new Uint8Array(readFileSync(new URL("../public/rom/mon32.bin", import.meta.url)));

const asset = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../public/games/${name}`, import.meta.url)));

function program(name: string) {
  return parseProgram(name, asset(name));
}

describe("tape block", () => {
  it("lays out leader, header, data, and checksum", () => {
    const source = program("PITON.GAM");
    const block = tapeBlock(source);

    expect(block.length).toBe(256 + 1 + 4 + source.data.length + 2 + 1 + 2);
    expect(block.subarray(0, 256).every((byte) => byte === 0)).toBe(true);
    expect(block[256]).toBe(0xe6);
    expect(block[257]).toBe(0x11);
    expect(block[258]).toBe(0x00);
    expect(block[259]).toBe(0x12);
    expect(block[260]).toBe(0xff);
    expect(Array.from(block.subarray(261, 261 + source.data.length))).toEqual(Array.from(source.data));
    expect(block[block.length - 5]).toBe(0x00);
    expect(block[block.length - 4]).toBe(0x00);
    expect(block[block.length - 3]).toBe(0xe6);

    const sum = rk86Checksum(source.data);
    expect(block[block.length - 2]).toBe(sum >> 8);
    expect(block[block.length - 1]).toBe(sum & 0xff);
  });

});

describe("tape deck", () => {
  it("starts silent, plays from the requested tick, and stops", () => {
    const deck = new TapeDeck();
    deck.load(program("PITON.GAM"));
    expect(deck.levelAt(0)).toBe(0);
    deck.play(1000);
    expect(deck.levelAt(999)).toBe(0);
    expect(deck.levelAt(1000)).toBe(1);
    deck.stop();
    expect(deck.levelAt(1000)).toBe(0);
  });

  it("loads a captured edge list", () => {
    const deck = new TapeDeck();
    deck.loadEdges([
      { tick: 100, level: 1 },
      { tick: 300, level: 0 },
    ]);
    deck.play(0);
    expect(deck.levelAt(99)).toBe(0);
    expect(deck.levelAt(100)).toBe(1);
    expect(deck.levelAt(299)).toBe(1);
    expect(deck.levelAt(300)).toBe(0);
  });

  it("knows when playback has finished", () => {
    const deck = new TapeDeck();
    deck.loadEdges([
      { tick: 0, level: 1 },
      { tick: 100, level: 0 },
    ]);
    deck.play(1000);
    expect(deck.isFinished(1000)).toBe(false);
    expect(deck.isFinished(1000 + 100 + 20_000)).toBe(true);
  });

  it("rewinds to the start", () => {
    const deck = new TapeDeck();
    deck.load(program("PITON.GAM"));
    deck.play(0);
    const first = deck.levelAt(0);
    deck.rewind();
    expect(deck.levelAt(0)).toBe(0);
    deck.play(0);
    expect(deck.levelAt(0)).toBe(first);
  });
});

