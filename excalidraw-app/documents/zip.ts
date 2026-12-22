/**
 * Zip files without compression: what is large in a backup (pictures, PDFs)
 * is compressed already. Read and written in pieces, so that a large backup
 * needn't fit in memory.
 */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});
const PIECE = 4 * 1024 * 1024;
const LIMIT = 0xffffffff;

const checksum = async (blob: Blob) => {
  let crc = LIMIT;
  for (let at = 0; at < blob.size; at += PIECE) {
    const bytes = new Uint8Array(
      await blob.slice(at, at + PIECE).arrayBuffer(),
    );
    for (let i = 0; i < bytes.length; i++) {
      crc = TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
  }
  return (crc ^ LIMIT) >>> 0;
};

const header = (
  size: number,
  fields: [at: number, bytes: 2 | 4, n: number][],
) => {
  const view = new DataView(new ArrayBuffer(size));
  for (const [at, bytes, value] of fields) {
    if (bytes === 2) {
      view.setUint16(at, value, true);
    } else {
      view.setUint32(at, value, true);
    }
  }
  return view.buffer;
};

/** names in UTF-8 */
const FLAGS = 0x800;
/** 1 January 1980: a zip has to have a date */
const DATE = 0x21;

export class ZipWriter {
  private parts: BlobPart[] = [];
  private directory: BlobPart[] = [];
  private size = 0;
  private count = 0;

  async add(name: string, content: Blob | string) {
    const blob = typeof content === "string" ? new Blob([content]) : content;
    const path = new TextEncoder().encode(name);
    const crc = await checksum(blob);
    const common = (at: number): [number, 2 | 4, number][] => [
      [at, 2, 20],
      [at + 2, 2, FLAGS],
      [at + 8, 2, DATE],
      [at + 10, 4, crc],
      [at + 14, 4, blob.size],
      [at + 18, 4, blob.size],
      [at + 22, 2, path.length],
    ];
    this.parts.push(header(30, [[0, 4, 0x04034b50], ...common(4)]), path, blob);
    this.directory.push(
      header(46, [
        [0, 4, 0x02014b50],
        [4, 2, 20],
        ...common(6),
        [42, 4, this.size],
      ]),
      path,
    );
    this.size += 30 + path.length + blob.size;
    this.count++;
    if (this.size > LIMIT || this.count > 0xfffe) {
      throw new Error("The backup is too large");
    }
  }

  finish() {
    const directory = new Blob(this.directory);
    return new Blob(
      [
        ...this.parts,
        directory,
        header(22, [
          [0, 4, 0x06054b50],
          [8, 2, this.count],
          [10, 2, this.count],
          [12, 4, directory.size],
          [16, 4, this.size],
        ]),
      ],
      { type: "application/zip" },
    );
  }
}

/** What is in a zip made by `ZipWriter`; fails if any of it is damaged. */
export const readZip = async (zip: Blob) => {
  const view = async (from: number, to: number) =>
    new DataView(await zip.slice(from, to).arrayBuffer());
  const broken = () => new Error("This is not a complete backup");
  if (zip.size < 22) {
    throw broken();
  }
  const end = await view(zip.size - 22, zip.size);
  if (end.getUint32(0, true) !== 0x06054b50) {
    throw broken();
  }
  const count = end.getUint16(10, true);
  const start = end.getUint32(16, true);
  const directory = await view(start, start + end.getUint32(12, true));
  const files = new Map<string, { blob: Blob; check: () => Promise<Blob> }>();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (
      at + 46 > directory.byteLength ||
      directory.getUint32(at, true) !== 0x02014b50 ||
      directory.getUint16(at + 10, true) !== 0
    ) {
      throw broken();
    }
    const crc = directory.getUint32(at + 16, true);
    const size = directory.getUint32(at + 20, true);
    const length = directory.getUint16(at + 28, true);
    const from = directory.getUint32(at + 42, true) + 30 + length;
    const name = new TextDecoder().decode(
      new Uint8Array(directory.buffer, at + 46, length),
    );
    const blob = zip.slice(from, from + size);
    if (from + size > start) {
      throw broken();
    }
    files.set(name, {
      blob,
      check: async () => {
        if ((await checksum(blob)) !== crc) {
          throw broken();
        }
        return blob;
      },
    });
    at += 46 + length;
  }
  return files;
};
