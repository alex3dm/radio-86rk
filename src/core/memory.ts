export class Memory {
  private readonly ram = new Uint8Array(0x10000);
  private readonly rom: Uint8Array;
  overlay = true;

  constructor(rom: Uint8Array) {
    this.rom = rom.slice(0, 2048);
  }

  reset(): void {
    this.ram.fill(0);
    this.overlay = true;
  }

  read(address: number): number {
    const addr = address & 0xffff;
    if (this.overlay && addr < 0x0800) return this.rom[addr] & 0xff;
    return this.ram[addr] & 0xff;
  }

  write(address: number, value: number): void {
    const addr = address & 0xffff;
    if (addr < 0x8000) this.ram[addr] = value & 0xff;
  }

  readRom(address: number): number {
    return this.rom[address & 0x07ff] & 0xff;
  }

  load(address: number, bytes: Uint8Array): void {
    this.ram.set(bytes, address & 0xffff);
  }
}
