import { Machine } from "./machine";
import type { Program, TapeEdge } from "./tape";

const ENTRY_OUTBLOCK = 0xfb49;
const ENTRY_VIDEO = 0xface;

function checksum(data: Uint8Array): number {
  let sum = 0;
  for (const byte of data) sum = (sum + byte) & 0xffff;
  return sum;
}

/**
 * Records a program with the monitor's own save routine and returns the
 * PC0 edge list with CPU-tick timestamps. This reproduces the exact
 * instruction-timing waveform of the ROM, including the short last bit.
 */
export function recordTape(rom: Uint8Array, program: Program, checksumOverride?: number): TapeEdge[] {
  const machine = new Machine(rom);
  machine.boot();
  machine.memory.load(program.start, program.data);

  const sum = checksumOverride ?? checksum(program.data);
  machine.cpu.h = (program.start >> 8) & 0xff;
  machine.cpu.l = program.start & 0xff;
  machine.cpu.d = (program.end >> 8) & 0xff;
  machine.cpu.e = program.end & 0xff;
  machine.cpu.b = (sum >> 8) & 0xff;
  machine.cpu.c = sum & 0xff;
  machine.cpu.sp = 0x7ff0;
  machine.cpu.pc = ENTRY_OUTBLOCK;
  machine.cpu.halted = false;

  const edges: TapeEdge[] = [];
  let last = machine.ppi.portC & 1;
  const startTick = machine.ticks;
  const maxTicks = 10_000_000 + program.data.length * 20_000;

  while (machine.cpu.pc !== ENTRY_VIDEO && machine.ticks - startTick < maxTicks) {
    machine.step();
    const level = (machine.ppi.portC & 1) as 0 | 1;
    if (level !== last) {
      edges.push({ tick: machine.ticks - startTick, level });
      last = level;
    }
  }

  if (machine.cpu.pc !== ENTRY_VIDEO) {
    throw new Error("не удалось записать ленту: монитор не завершил сохранение");
  }

  return edges;
}

