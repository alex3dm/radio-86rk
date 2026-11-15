import { Cpu8080, type CpuBus } from "../../src/core/cpu8080";

export class FlatBus implements CpuBus {
  mem = new Uint8Array(0x10000);
  lastRead = -1;
  lastWrite = -1;
  lastWriteValue = 0;
  read(addr: number) {
    this.lastRead = addr & 0xffff;
    return this.mem[addr & 0xffff];
  }
  write(addr: number, value: number) {
    this.lastWrite = addr & 0xffff;
    this.lastWriteValue = value & 0xff;
    this.mem[addr & 0xffff] = value & 0xff;
  }
}

export function run(code: number[], steps: number, data: Record<number, number> = {}) {
  const bus = new FlatBus();
  code.forEach((byte, i) => (bus.mem[i] = byte));
  for (const [addr, value] of Object.entries(data)) bus.mem[Number(addr)] = value;
  const cpu = new Cpu8080(bus);
  for (let i = 0; i < steps; i++) cpu.step();
  return { cpu, bus };
}
