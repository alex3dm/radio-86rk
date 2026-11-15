import { describe, expect, it } from "vitest";
import { Cpu8080 } from "../src/core/cpu8080";
import { FlatBus } from "./helpers/cpu";

function times(code: number[], steps: number, data: Record<number, number> = {}): number[] {
  const bus = new FlatBus();
  code.forEach((byte, index) => (bus.mem[index] = byte));
  for (const [addr, value] of Object.entries(data)) bus.mem[Number(addr)] = value;
  const cpu = new Cpu8080(bus);
  return Array.from({ length: steps }, () => cpu.step());
}

describe("instruction timings", () => {
  const cases: Array<[string, number[], number, number[]]> = [
    ["NOP", [0x00], 1, [4]],
    ["MVI A,d", [0x3e, 0x01], 1, [7]],
    ["MVI M,d", [0x36, 0x01], 1, [10]],
    ["MOV A,B", [0x78], 1, [5]],
    ["MOV A,M", [0x7e], 1, [7]],
    ["MOV M,A", [0x77], 1, [7]],
    ["LXI H,d16", [0x21, 0x00, 0x00], 1, [10]],
    ["LDA", [0x3a, 0x00, 0x00], 1, [13]],
    ["STA", [0x32, 0x00, 0x00], 1, [13]],
    ["ADD B", [0x80], 1, [4]],
    ["ADD M", [0x86], 1, [7]],
    ["ADI d", [0xc6, 0x01], 1, [7]],
    ["JMP", [0xc3, 0x00, 0x00], 1, [10]],
    ["JZ taken", [0x3e, 0x00, 0xb7, 0xca, 0x00, 0x00], 3, [7, 4, 10]],
    ["JZ not taken", [0x3e, 0x01, 0xb7, 0xca, 0x00, 0x00], 3, [7, 4, 10]],
    ["CALL", [0xcd, 0x06, 0x00, 0x00, 0x00, 0x00, 0xc9], 1, [17]],
    ["CZ taken", [0x3e, 0x00, 0xb7, 0xcc, 0x06, 0x00], 3, [7, 4, 17]],
    ["CZ not taken", [0x3e, 0x01, 0xb7, 0xcc, 0x06, 0x00], 3, [7, 4, 11]],
    ["RET", [0xcd, 0x06, 0x00, 0x00, 0x00, 0x00, 0xc9], 2, [17, 10]],
    ["RZ taken", [0x3e, 0x00, 0xb7, 0xcd, 0x06, 0x00, 0xc8], 4, [7, 4, 17, 11]],
    ["RZ not taken", [0x3e, 0x01, 0xb7, 0xcd, 0x06, 0x00, 0xc8], 4, [7, 4, 17, 5]],
    ["PUSH B", [0xc5], 1, [11]],
    ["POP B", [0xc1], 1, [10]],
    ["IN", [0xdb, 0x00], 1, [10]],
    ["OUT", [0xd3, 0x00], 1, [10]],
    ["EI", [0xfb], 1, [4]],
    ["DI", [0xf3], 1, [4]],
    ["HLT", [0x76], 1, [7]],
    ["DAD B", [0x09], 1, [10]],
    ["XTHL", [0xe3], 1, [18]],
    ["XCHG", [0xeb], 1, [4]],
    ["LHLD", [0x2a, 0x00, 0x00], 1, [16]],
    ["SHLD", [0x22, 0x00, 0x00], 1, [16]],
    ["LDAX B", [0x0a], 1, [7]],
    ["STAX B", [0x02], 1, [7]],
    ["PCHL", [0xe9], 1, [5]],
    ["SPHL", [0xf9], 1, [5]],
    ["INX B", [0x03], 1, [5]],
    ["DCX B", [0x0b], 1, [5]],
    ["RST 0", [0xc7], 1, [11]],
  ];

  for (const [name, code, steps, expected] of cases) {
    it(`${name} takes ${expected.join("/")} ticks`, () => {
      expect(times(code, steps)).toEqual(expected);
    });
  }
});
