export function isRomImage(name: string): boolean {
  return /^mon.*\.bin$/i.test(name);
}

export async function readFile(file: File): Promise<{ name: string; bytes: Uint8Array }> {
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}
