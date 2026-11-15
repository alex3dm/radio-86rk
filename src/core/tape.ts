import type { TapeLine } from "./ppi8255";

export interface Program {
  name: string;
  start: number;
  end: number;
  data: Uint8Array;
  entry: number;
}

const hex16 = (value: number) => `0x${(value & 0xffff).toString(16).toUpperCase().padStart(4, "0")}`;

export function parseProgram(name: string, bytes: Uint8Array): Program {
  if (bytes.length === 0) throw new Error("пустой файл");
  if (bytes.length > 0x10000) throw new Error(`размер файла (${bytes.length}) больше адресного пространства`);

  if (/\.bin$/i.test(name)) {
    return { name, start: 0, end: bytes.length - 1, data: bytes, entry: 0 };
  }

  let offset = bytes[0] === 0xe6 ? 1 : 0;
  if (bytes.length - offset < 4) throw new Error("файл слишком короткий: нет заголовка адресов");

  const start = (bytes[offset] << 8) | bytes[offset + 1];
  const end = (bytes[offset + 2] << 8) | bytes[offset + 3];
  offset += 4;

  if (start > end) throw new Error(`неверный диапазон адресов: ${hex16(start)} > ${hex16(end)}`);

  const length = end - start + 1;
  const available = bytes.length - offset;
  if (available < length) {
    throw new Error(`данных меньше, чем заявлено: нужно ${length}, есть ${available}`);
  }

  return {
    name,
    start,
    end,
    data: bytes.slice(offset, offset + length),
    entry: start,
  };
}


// Edge spacing captured from the monitor's own save routine:
// first half 763 T, second half 822 T, byte boundary 792 T (the short
// last delay plus the next byte's prologue). These include instruction
// overhead around the delay loops, so they are larger than 29*25.
const FIRST_HALF_TICKS = 763;
const SECOND_HALF_TICKS = 822;
const LAST_SECOND_TICKS = 792;
const LEADER_BYTES = 256;
const SYNC_BYTE = 0xe6;

export interface TapeEdge {
  tick: number;
  level: 0 | 1;
}

export function rk86Checksum(data: Uint8Array): number {
  let low = 0;
  let high = 0;
  for (let index = 0; index < data.length; index += 1) {
    const byte = data[index];
    const sum = low + byte;
    low = sum & 0xff;
    const carry = sum > 0xff ? 1 : 0;
    if (index < data.length - 1) high = (high + byte + carry) & 0xff;
  }
  return (high << 8) | low;
}

export function tapeBlock(program: Program): Uint8Array {
  const data = program.data;
  const checksum = rk86Checksum(data);

  const block = new Uint8Array(LEADER_BYTES + 1 + 4 + data.length + 2 + 1 + 2);
  let offset = LEADER_BYTES;
  block[offset++] = SYNC_BYTE;
  block[offset++] = (program.start >> 8) & 0xff;
  block[offset++] = program.start & 0xff;
  block[offset++] = (program.end >> 8) & 0xff;
  block[offset++] = program.end & 0xff;
  block.set(data, offset);
  offset += data.length;
  block[offset++] = 0x00;
  block[offset++] = 0x00;
  block[offset++] = SYNC_BYTE;
  block[offset++] = (checksum >> 8) & 0xff;
  block[offset++] = checksum & 0xff;
  return block;
}

function buildEdges(bytes: Uint8Array): { edges: TapeEdge[]; duration: number } {
  const edges: TapeEdge[] = [];
  let tick = 0;
  for (const byte of bytes) {
    for (let bit = 7; bit >= 0; bit -= 1) {
      const value = ((byte >> bit) & 1) as 0 | 1;
      edges.push({ tick, level: value ? 0 : 1 });
      tick += FIRST_HALF_TICKS;
      edges.push({ tick, level: value });
      tick += bit === 0 ? LAST_SECOND_TICKS : SECOND_HALF_TICKS;
    }
  }
  return { edges, duration: tick + 20_000 };
}

export class TapeDeck implements TapeLine {
  private edges: TapeEdge[] = [];
  private duration = 0;
  private startTick = 0;
  private playing = false;
  private cursor = 0;

  load(program: Program): void {
    this.loadBlock(tapeBlock(program));
  }

  loadBlock(bytes: Uint8Array): void {
    const { edges, duration } = buildEdges(bytes);
    this.edges = edges;
    this.duration = duration;
    this.rewind();
  }

  /** Loads an edge list captured from the monitor's own save routine. */
  loadEdges(edges: TapeEdge[]): void {
    this.edges = edges.slice();
    this.duration = edges.length ? edges[edges.length - 1].tick + 20_000 : 0;
    this.rewind();
  }

  play(startTick: number): void {
    this.startTick = startTick;
    this.playing = true;
    this.cursor = 0;
  }

  stop(): void {
    this.playing = false;
  }

  rewind(): void {
    this.playing = false;
    this.startTick = 0;
    this.cursor = 0;
  }

  isFinished(tick: number): boolean {
    return this.playing && tick - this.startTick >= this.duration;
  }

  levelAt(tick: number): 0 | 1 {
    if (!this.playing) return 0;
    const relative = tick - this.startTick;
    if (relative < 0 || relative >= this.duration) return 0;
    if (this.cursor >= this.edges.length || this.edges[this.cursor].tick > relative) this.cursor = 0;
    if (this.edges.length === 0 || relative < this.edges[0].tick) return 0;
    while (this.cursor + 1 < this.edges.length && this.edges[this.cursor + 1].tick <= relative) {
      this.cursor += 1;
    }
    return this.edges[this.cursor].level;
  }

  writeBit(_bit: number): void {
    // Saving to tape is not part of v1.
  }
}
