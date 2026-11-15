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
