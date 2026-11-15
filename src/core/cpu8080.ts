export interface CpuBus {
  read(addr: number): number;
  write(addr: number, value: number): void;
}

export const FLAG_S = 0x80;
export const FLAG_Z = 0x40;
export const FLAG_A = 0x10;
export const FLAG_P = 0x04;
export const FLAG_C = 0x01;

const FLAG_FIXED = 0x02;

const PARITY = new Uint8Array(256);
for (let value = 0; value < 256; value += 1) {
  let bits = 0;
  for (let bit = 0; bit < 8; bit += 1) bits += (value >> bit) & 1;
  PARITY[value] = bits % 2 === 0 ? FLAG_P : 0;
}

export class Cpu8080 {
  a = 0;
  b = 0;
  c = 0;
  d = 0;
  e = 0;
  h = 0;
  l = 0;
  sp = 0;
  pc = 0;
  flags = FLAG_FIXED;
  iff = false;
  halted = false;

  constructor(private readonly bus: CpuBus) {}

  reset(): void {
    this.a = this.b = this.c = this.d = this.e = this.h = this.l = 0;
    this.sp = 0;
    this.pc = 0;
    this.flags = FLAG_FIXED;
    this.iff = false;
    this.halted = false;
  }

  step(): number {
    if (this.halted) return 4;
    return this.execute(this.fetch());
  }

  private fetch(): number {
    const value = this.bus.read(this.pc) & 0xff;
    this.pc = (this.pc + 1) & 0xffff;
    return value;
  }

  private fetch16(): number {
    const low = this.fetch();
    const high = this.fetch();
    return (high << 8) | low;
  }

  private get hl(): number {
    return (this.h << 8) | this.l;
  }

  private set hl(value: number) {
    this.h = (value >> 8) & 0xff;
    this.l = value & 0xff;
  }

  private getReg(index: number): number {
    switch (index) {
      case 0:
        return this.b;
      case 1:
        return this.c;
      case 2:
        return this.d;
      case 3:
        return this.e;
      case 4:
        return this.h;
      case 5:
        return this.l;
      case 6:
        return this.bus.read(this.hl) & 0xff;
      default:
        return this.a;
    }
  }

  private setReg(index: number, value: number): void {
    value &= 0xff;
    switch (index) {
      case 0:
        this.b = value;
        break;
      case 1:
        this.c = value;
        break;
      case 2:
        this.d = value;
        break;
      case 3:
        this.e = value;
        break;
      case 4:
        this.h = value;
        break;
      case 5:
        this.l = value;
        break;
      case 6:
        this.bus.write(this.hl, value);
        break;
      default:
        this.a = value;
    }
  }

  private setSZP(value: number): void {
    this.flags =
      (this.flags & ~(FLAG_S | FLAG_Z | FLAG_P)) |
      (value & FLAG_S) |
      (value === 0 ? FLAG_Z : 0) |
      PARITY[value & 0xff] |
      FLAG_FIXED;
  }

  private add8(value: number, carry: number): void {
    const a = this.a;
    const sum = a + value + carry;
    const half = ((a & 0x0f) + (value & 0x0f) + carry) > 0x0f;
    this.flags =
      (this.flags & ~(FLAG_C | FLAG_A)) |
      (sum > 0xff ? FLAG_C : 0) |
      (half ? FLAG_A : 0);
    this.a = sum & 0xff;
    this.setSZP(this.a);
  }

  private sub8(value: number, carry: number, store: boolean): void {
    const a = this.a;
    const diff = a - value - carry;
    const half = (a & 0x0f) - (value & 0x0f) - carry < 0;
    const result = diff & 0xff;
    this.flags =
      (this.flags & ~(FLAG_C | FLAG_A)) |
      (diff < 0 ? FLAG_C : 0) |
      (half ? FLAG_A : 0);
    this.setSZP(result);
    if (store) this.a = result;
  }

  private ana(value: number): void {
    const result = this.a & value;
    const half = (this.a | value) & 0x08 ? FLAG_A : 0;
    this.flags = (this.flags & ~(FLAG_C | FLAG_A)) | half;
    this.a = result;
    this.setSZP(result);
  }

  private xra(value: number): void {
    this.a = (this.a ^ value) & 0xff;
    this.flags = (this.flags & ~(FLAG_C | FLAG_A)) | FLAG_FIXED;
    this.setSZP(this.a);
  }

  private ora(value: number): void {
    this.a = (this.a | value) & 0xff;
    this.flags = (this.flags & ~(FLAG_C | FLAG_A)) | FLAG_FIXED;
    this.setSZP(this.a);
  }

  private inc8(value: number): number {
    const result = (value + 1) & 0xff;
    this.flags = (this.flags & ~FLAG_A) | ((value & 0x0f) === 0x0f ? FLAG_A : 0);
    this.setSZP(result);
    return result;
  }

  private dec8(value: number): number {
    const result = (value - 1) & 0xff;
    this.flags = (this.flags & ~FLAG_A) | ((value & 0x0f) === 0x00 ? FLAG_A : 0);
    this.setSZP(result);
    return result;
  }

  private daa(): void {
    let a = this.a;
    let carry = (this.flags & FLAG_C) !== 0;
    if (this.flags & FLAG_A || (a & 0x0f) > 9) a += 0x06;
    if (carry || a > 0x9f) {
      a += 0x60;
      carry = true;
    }
    this.a = a & 0xff;
    this.flags = (this.flags & ~FLAG_C) | (carry ? FLAG_C : 0);
    this.setSZP(this.a);
  }

  private condition(index: number): boolean {
    switch (index) {
      case 0:
        return (this.flags & FLAG_Z) === 0;
      case 1:
        return (this.flags & FLAG_Z) !== 0;
      case 2:
        return (this.flags & FLAG_C) === 0;
      case 3:
        return (this.flags & FLAG_C) !== 0;
      case 4:
        return (this.flags & FLAG_P) === 0;
      case 5:
        return (this.flags & FLAG_P) !== 0;
      case 6:
        return (this.flags & FLAG_S) === 0;
      default:
        return (this.flags & FLAG_S) !== 0;
    }
  }

  private getPair(index: number): number {
    switch (index) {
      case 0:
        return (this.b << 8) | this.c;
      case 1:
        return (this.d << 8) | this.e;
      case 2:
        return this.hl;
      default:
        return this.sp;
    }
  }

  private setPair(index: number, value: number): void {
    value &= 0xffff;
    switch (index) {
      case 0:
        this.b = (value >> 8) & 0xff;
        this.c = value & 0xff;
        break;
      case 1:
        this.d = (value >> 8) & 0xff;
        this.e = value & 0xff;
        break;
      case 2:
        this.hl = value;
        break;
      default:
        this.sp = value;
    }
  }

  private push16(value: number): void {
    this.sp = (this.sp - 1) & 0xffff;
    this.bus.write(this.sp, (value >> 8) & 0xff);
    this.sp = (this.sp - 1) & 0xffff;
    this.bus.write(this.sp, value & 0xff);
  }

  private pop16(): number {
    const low = this.bus.read(this.sp) & 0xff;
    this.sp = (this.sp + 1) & 0xffff;
    const high = this.bus.read(this.sp) & 0xff;
    this.sp = (this.sp + 1) & 0xffff;
    return (high << 8) | low;
  }

  private execute(opcode: number): number {
    if (opcode === 0x00 || opcode === 0x08 || opcode === 0x10 || opcode === 0x18 || opcode === 0x20 || opcode === 0x28 || opcode === 0x30 || opcode === 0x38) {
      return 4;
    }

    if ((opcode & 0xcf) === 0x01) {
      const value = this.fetch16();
      switch ((opcode >> 4) & 0x03) {
        case 0:
          this.b = (value >> 8) & 0xff;
          this.c = value & 0xff;
          break;
        case 1:
          this.d = (value >> 8) & 0xff;
          this.e = value & 0xff;
          break;
        case 2:
          this.h = (value >> 8) & 0xff;
          this.l = value & 0xff;
          break;
        default:
          this.sp = value;
      }
      return 10;
    }

    if ((opcode & 0xc7) === 0x04) {
      const index = (opcode >> 3) & 0x07;
      this.setReg(index, this.inc8(this.getReg(index)));
      return index === 6 ? 10 : 5;
    }

    if ((opcode & 0xc7) === 0x05) {
      const index = (opcode >> 3) & 0x07;
      this.setReg(index, this.dec8(this.getReg(index)));
      return index === 6 ? 10 : 5;
    }

    if ((opcode & 0xc7) === 0x06) {
      const index = (opcode >> 3) & 0x07;
      this.setReg(index, this.fetch());
      return index === 6 ? 10 : 7;
    }

    switch (opcode) {
      case 0x07: {
        const carry = (this.a >> 7) & 1;
        this.a = ((this.a << 1) | carry) & 0xff;
        this.flags = (this.flags & ~FLAG_C) | (carry ? FLAG_C : 0);
        return 4;
      }
      case 0x0f: {
        const carry = this.a & 1;
        this.a = ((this.a >> 1) | (carry << 7)) & 0xff;
        this.flags = (this.flags & ~FLAG_C) | (carry ? FLAG_C : 0);
        return 4;
      }
      case 0x17: {
        const carry = (this.a >> 7) & 1;
        this.a = ((this.a << 1) | ((this.flags & FLAG_C) !== 0 ? 1 : 0)) & 0xff;
        this.flags = (this.flags & ~FLAG_C) | (carry ? FLAG_C : 0);
        return 4;
      }
      case 0x1f: {
        const carry = this.a & 1;
        this.a = ((this.a >> 1) | ((this.flags & FLAG_C) !== 0 ? 0x80 : 0)) & 0xff;
        this.flags = (this.flags & ~FLAG_C) | (carry ? FLAG_C : 0);
        return 4;
      }
      case 0x27:
        this.daa();
        return 4;
      case 0x2f:
        this.a = (~this.a) & 0xff;
        return 4;
      case 0x37:
        this.flags |= FLAG_C;
        return 4;
      case 0x3f:
        this.flags ^= FLAG_C;
        return 4;
      default:
        break;
    }

    switch (opcode) {
      case 0x02:
        this.bus.write(this.getPair(0), this.a);
        return 7;
      case 0x12:
        this.bus.write(this.getPair(1), this.a);
        return 7;
      case 0x0a:
        this.a = this.bus.read(this.getPair(0)) & 0xff;
        return 7;
      case 0x1a:
        this.a = this.bus.read(this.getPair(1)) & 0xff;
        return 7;
      case 0x22: {
        const address = this.fetch16();
        this.bus.write(address, this.l);
        this.bus.write((address + 1) & 0xffff, this.h);
        return 16;
      }
      case 0x32: {
        const address = this.fetch16();
        this.bus.write(address, this.a);
        return 13;
      }
      case 0x2a: {
        const address = this.fetch16();
        this.l = this.bus.read(address) & 0xff;
        this.h = this.bus.read((address + 1) & 0xffff) & 0xff;
        return 16;
      }
      case 0x3a: {
        const address = this.fetch16();
        this.a = this.bus.read(address) & 0xff;
        return 13;
      }
      case 0xcb: {
        const target = this.fetch16();
        this.pc = target;
        return 10;
      }
      case 0x76:
        this.halted = true;
        return 7;
      default:
        break;
    }

    if ((opcode & 0xcf) === 0x03) {
      const index = (opcode >> 4) & 0x03;
      this.setPair(index, (this.getPair(index) + 1) & 0xffff);
      return 5;
    }

    if ((opcode & 0xcf) === 0x0b) {
      const index = (opcode >> 4) & 0x03;
      this.setPair(index, (this.getPair(index) - 1) & 0xffff);
      return 5;
    }

    if ((opcode & 0xcf) === 0x09) {
      const sum = this.hl + this.getPair((opcode >> 4) & 0x03);
      this.flags = (this.flags & ~FLAG_C) | (sum > 0xffff ? FLAG_C : 0);
      this.hl = sum & 0xffff;
      return 10;
    }

    if (opcode >= 0x40 && opcode <= 0x7f) {
      const destination = (opcode >> 3) & 0x07;
      const source = opcode & 0x07;
      this.setReg(destination, this.getReg(source));
      return destination === 6 || source === 6 ? 7 : 5;
    }

    if (opcode >= 0x80 && opcode <= 0xbf) {
      const source = this.getReg(opcode & 0x07);
      this.alu((opcode >> 3) & 0x07, source);
      return (opcode & 0x07) === 6 ? 7 : 4;
    }

    switch (opcode) {
      case 0xc6:
        this.alu(0, this.fetch());
        return 7;
      case 0xce:
        this.alu(1, this.fetch());
        return 7;
      case 0xd6:
        this.alu(2, this.fetch());
        return 7;
      case 0xde:
        this.alu(3, this.fetch());
        return 7;
      case 0xe6:
        this.alu(4, this.fetch());
        return 7;
      case 0xee:
        this.alu(5, this.fetch());
        return 7;
      case 0xf6:
        this.alu(6, this.fetch());
        return 7;
      case 0xfe:
        this.alu(7, this.fetch());
        return 7;
      default:
        break;
    }

    if (opcode >= 0xc0) return this.executeControl(opcode);

    throw new Error(`opcode 0x${opcode.toString(16)} not implemented`);
  }

  private executeControl(opcode: number): number {
    switch (opcode) {
      case 0xc9:
        this.pc = this.pop16();
        return 10;
      case 0xc3: {
        const target = this.fetch16();
        this.pc = target;
        return 10;
      }
      case 0xcd: {
        const target = this.fetch16();
        this.push16(this.pc);
        this.pc = target;
        return 17;
      }
      case 0xe9:
        this.pc = this.hl;
        return 5;
      case 0xeb: {
        const h = this.h;
        const l = this.l;
        this.h = this.d;
        this.l = this.e;
        this.d = h;
        this.e = l;
        return 4;
      }
      case 0xe3: {
        const low = this.bus.read(this.sp) & 0xff;
        const high = this.bus.read((this.sp + 1) & 0xffff) & 0xff;
        this.bus.write(this.sp, this.l);
        this.bus.write((this.sp + 1) & 0xffff, this.h);
        this.l = low;
        this.h = high;
        return 18;
      }
      case 0xf9:
        this.sp = this.hl;
        return 5;
      case 0xdb: {
        const port = this.fetch();
        this.a = this.bus.read(port) & 0xff;
        return 10;
      }
      case 0xd3: {
        const port = this.fetch();
        this.bus.write(port, this.a);
        return 10;
      }
      case 0xfb:
        this.iff = true;
        return 4;
      case 0xf3:
        this.iff = false;
        return 4;
      case 0xd9:
      case 0xdd:
      case 0xed:
      case 0xfd:
        return 4;
      default:
        break;
    }

    if ((opcode & 0xc7) === 0xc0) {
      if (this.condition((opcode >> 3) & 0x07)) {
        this.pc = this.pop16();
        return 11;
      }
      return 5;
    }

    if ((opcode & 0xcf) === 0xc1) {
      const value = this.pop16();
      const index = (opcode >> 4) & 0x03;
      if (index === 3) {
        this.a = (value >> 8) & 0xff;
        this.flags = (value & 0xff) | FLAG_FIXED;
      } else {
        this.setPair(index, value);
      }
      return 10;
    }

    if ((opcode & 0xc7) === 0xc2) {
      const target = this.fetch16();
      if (this.condition((opcode >> 3) & 0x07)) {
        this.pc = target;
        return 10;
      }
      return 10;
    }

    if ((opcode & 0xc7) === 0xc4) {
      const target = this.fetch16();
      if (this.condition((opcode >> 3) & 0x07)) {
        this.push16(this.pc);
        this.pc = target;
        return 17;
      }
      return 11;
    }

    if ((opcode & 0xcf) === 0xc5) {
      const index = (opcode >> 4) & 0x03;
      const value = index === 3 ? ((this.a << 8) | this.flags) : this.getPair(index);
      this.push16(value);
      return 11;
    }

    if ((opcode & 0xc7) === 0xc7) {
      this.push16(this.pc);
      this.pc = opcode & 0x38;
      return 11;
    }

    throw new Error(`opcode 0x${opcode.toString(16)} not implemented`);
  }

  private alu(operation: number, value: number): void {
    switch (operation) {
      case 0:
        this.add8(value, 0);
        break;
      case 1:
        this.add8(value, (this.flags & FLAG_C) !== 0 ? 1 : 0);
        break;
      case 2:
        this.sub8(value, 0, true);
        break;
      case 3:
        this.sub8(value, (this.flags & FLAG_C) !== 0 ? 1 : 0, true);
        break;
      case 4:
        this.ana(value);
        break;
      case 5:
        this.xra(value);
        break;
      case 6:
        this.ora(value);
        break;
      default:
        this.sub8(value, 0, false);
    }
  }
}
