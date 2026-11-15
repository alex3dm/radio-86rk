import type { Keyboard } from "./keyboard";

export interface TapeLine {
  levelAt(tick: number): 0 | 1;
  writeBit(bit: number): void;
}

export const NULL_TAPE: TapeLine = {
  levelAt: () => 0,
  writeBit: () => {},
};

export class Ppi8255 {
  portA = 0;
  portC = 0;
  control = 0;

  constructor(
    private readonly keyboard: Keyboard,
    private readonly tape: TapeLine,
  ) {}

  reset(): void {
    this.portA = 0;
    this.portC = 0;
    this.control = 0;
  }

  get rusLat(): boolean {
    return (this.portC & 0x08) !== 0;
  }

  read(reg: number, tick: number): number {
    switch (reg & 0x03) {
      case 0:
        return this.portA & 0xff;
      case 1:
        return this.keyboard.readColumns(this.portA);
      case 2:
        return (
          ((this.keyboard.modifiers & 0xe0) |
            (this.tape.levelAt(tick) ? 0x10 : 0) |
            (this.portC & 0x0f)) &
          0xff
        );
      default:
        return this.control & 0xff;
    }
  }

  write(reg: number, value: number): void {
    const byte = value & 0xff;
    switch (reg & 0x03) {
      case 0:
        this.portA = byte;
        break;
      case 2:
        this.portC = byte & 0x0f;
        this.tape.writeBit(byte & 1);
        break;
      case 3:
        this.control = byte;
        if ((byte & 0x80) === 0) {
          const bit = (byte >> 1) & 0x07;
          if (byte & 1) this.portC |= 1 << bit;
          else this.portC &= ~(1 << bit);
        }
        break;
      default:
        break;
    }
  }
}
