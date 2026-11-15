import { Cpu8080, type CpuBus } from "./cpu8080";
import { Crtc8275 } from "./crtc8275";
import { Dma8257 } from "./dma8257";
import { Keyboard } from "./keyboard";
import { Memory } from "./memory";
import { NULL_TAPE, Ppi8255, type TapeLine } from "./ppi8255";
import { decodeScreen } from "./screen";
import type { Program } from "./tape";
import { NullSpeaker, type SpeakerSink } from "./sound";

export interface MachineOptions {
  tape?: TapeLine;
  speaker?: SpeakerSink;
}

const CPU_HZ = 1_780_000;
const CHAR_CLOCK_HZ = 8_000_000 / 6;
const DEFAULT_FRAME_TICKS = 35_600;

export class Machine implements CpuBus {
  readonly memory: Memory;
  readonly cpu: Cpu8080;
  readonly keyboard = new Keyboard();
  readonly ppi: Ppi8255;
  readonly crtc = new Crtc8275();
  readonly dma = new Dma8257();
  readonly tape: TapeLine;
  readonly speaker: SpeakerSink;
  ticks = 0;
  onBeforeStep: ((machine: Machine) => void) | null = null;

  private firstStep = true;
  private speakerLevel: 0 | 1 = 0;

  constructor(rom: Uint8Array, options: MachineOptions = {}) {
    this.memory = new Memory(rom);
    this.tape = options.tape ?? NULL_TAPE;
    this.speaker = options.speaker ?? new NullSpeaker();
    this.ppi = new Ppi8255(this.keyboard, this.tape);
    this.cpu = new Cpu8080(this);
    this.reset();
  }

  read(address: number): number {
    const addr = address & 0xffff;
    if (addr < 0x8000) return this.memory.read(addr);
    if (addr < 0xc000) return this.ppi.read(addr & 0x03, this.ticks);
    if (addr < 0xe000) return this.crtc.read(addr & 0x01, this.ticks, this.frameTicks());
    return this.memory.readRom(addr);
  }

  write(address: number, value: number): void {
    const addr = address & 0xffff;
    if (addr < 0x8000) this.memory.write(addr, value);
    else if (addr < 0xc000) this.ppi.write(addr & 0x03, value);
    else if (addr < 0xe000) this.crtc.write(addr & 0x01, value);
    else this.dma.write(addr & 0x0f, value);
  }

  reset(): void {
    this.memory.reset();
    this.keyboard.reset();
    this.ppi.reset();
    this.crtc.reset();
    this.dma.reset();
    this.cpu.reset();
    this.ticks = 0;
    this.firstStep = true;
    this.onBeforeStep = null;
    this.setSpeakerLevel(0, 0);
  }

  private setSpeakerLevel(level: 0 | 1, tick: number): void {
    if (this.speakerLevel === level) return;
    this.speakerLevel = level;
    this.speaker.setLevel(level, tick);
  }

  step(): number {
    this.onBeforeStep?.(this);
    const wasIff = this.cpu.iff;
    const ticks = this.cpu.step();
    this.ticks += ticks;
    if (this.firstStep) {
      this.memory.overlay = false;
      this.firstStep = false;
    }
    if (this.cpu.iff !== wasIff) this.setSpeakerLevel(this.cpu.iff ? 1 : 0, this.ticks);
    return ticks;
  }

  runTicks(ticks: number): void {
    const target = this.ticks + ticks;
    while (this.ticks < target) {
      if (this.cpu.halted) {
        this.ticks = target;
        break;
      }
      this.step();
    }
  }

  frameTicks(): number {
    const { charsPerRow, hrtc, rows, vrtcRows, charHeight } = this.crtc;
    if (charsPerRow > 0 && rows > 0 && charHeight > 0) {
      const charClocks = (charsPerRow + hrtc) * (rows + vrtcRows) * charHeight;
      return Math.round((charClocks / CHAR_CLOCK_HZ) * CPU_HZ);
    }
    return DEFAULT_FRAME_TICKS;
  }

  loadProgram(program: Program): void {
    const end = program.start + program.data.length;
    if (program.data.length === 0) throw new Error("пустая программа");
    if (end > 0x8000) {
      throw new Error(
        `программа не помещается в ОЗУ: 0x${program.start.toString(16).toUpperCase()}..0x${(end - 1).toString(16).toUpperCase()} (ОЗУ до 0x7FFF)`,
      );
    }
    this.memory.load(program.start, program.data);
    this.memory.overlay = false;
    this.cpu.pc = program.entry & 0xffff;
    this.cpu.halted = false;
  }

  boot(): void {
    this.reset();
    // The monitor clears 2341 video cells in a tight loop before printing
    // the title; three frames end mid-clear. Ten frames (~0.2 s emulated)
    // leave the machine at the prompt.
    this.runTicks(10 * this.frameTicks());
  }

  screen() {
    return decodeScreen(this.memory, this.crtc, this.dma);
  }
}
