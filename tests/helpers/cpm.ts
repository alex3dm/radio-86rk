import { Cpu8080 } from "../../src/core/cpu8080";
import { FlatBus } from "./cpu";

export interface CpmResult {
  output: string;
  reason: "exit" | "halt" | "limit";
  steps: number;
}

const BDOS_ENTRY = 0x0005;
const TPA_START = 0x0100;
const STACK = 0xff00;

export function runCpm(program: Uint8Array, maxSteps = 20_000_000): CpmResult {
  const bus = new FlatBus();
  bus.mem.set(program, TPA_START);
  const cpu = new Cpu8080(bus);
  cpu.pc = TPA_START;
  cpu.sp = STACK;

  let output = "";
  let steps = 0;

  while (steps < maxSteps) {
    if (cpu.pc === 0) return { output, reason: "exit", steps };
    if (cpu.halted) return { output, reason: "halt", steps };

    if (cpu.pc === BDOS_ENTRY) {
      const fn = cpu.c;
      if (fn === 0) return { output, reason: "exit", steps };
      if (fn === 9) {
        let address = (cpu.d << 8) | cpu.e;
        for (let guard = 0; guard < 0x10000; guard += 1) {
          const char = bus.mem[address & 0xffff];
          if (char === 0x24) break;
          output += String.fromCharCode(char);
          address = (address + 1) & 0xffff;
        }
      } else if (fn === 2) {
        output += String.fromCharCode(cpu.e);
      } else if (fn === 1) {
        cpu.a = 0x1a;
      } else {
        throw new Error(`BDOS function ${fn} at step ${steps}`);
      }

      const low = bus.mem[cpu.sp] & 0xff;
      const high = bus.mem[(cpu.sp + 1) & 0xffff] & 0xff;
      cpu.pc = (high << 8) | low;
      cpu.sp = (cpu.sp + 2) & 0xffff;
      steps += 1;
      continue;
    }

    cpu.step();
    steps += 1;
  }

  return { output, reason: "limit", steps };
}
