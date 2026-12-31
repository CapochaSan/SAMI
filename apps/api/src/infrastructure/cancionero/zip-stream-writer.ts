import { PassThrough, Readable } from "node:stream";

// Tabla CRC32 IEEE 802.3 precalculada (cero dependencias externas)
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let j = 0; j < 8; j += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function calcularCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(fecha: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, fecha.getFullYear());
  const month = fecha.getMonth() + 1;
  const day = fecha.getDate();
  const hours = fecha.getHours();
  const minutes = fecha.getMinutes();
  const seconds = Math.floor(fecha.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

interface ZipEntryMeta {
  nameBuf: Buffer;
  crc32: number;
  size: number;
  offset: number;
  dosTime: number;
  dosDate: number;
}

/**
 * Escritor PKZIP (STORE, sin compresión CPU extra sobre PDFs ya comprimidos) en streaming puro.
 * - Emite cada Local File Header (`PK\x03\x04`) y bytes del archivo inmediatamente al stream,
 *   sin acumular todos los buffers de PDF en RAM (cuida los 512 MB de Render Free).
 * - Usa flag UTF-8 (bit 11 = 0x0800) para soportar acentos/ñ en nombres de archivo.
 */
export class ZipStreamWriter {
  public readonly stream: PassThrough;
  private readonly entries: ZipEntryMeta[] = [];
  private offset = 0;
  private finalized = false;

  constructor() {
    this.stream = new PassThrough();
  }

  public getReadable(): Readable {
    return this.stream;
  }

  public appendFile(filename: string, data: Buffer, fecha = new Date()): void {
    if (this.finalized) {
      throw new Error("No se pueden agregar archivos después de finalizar el ZIP.");
    }
    const nameBuf = Buffer.from(filename, "utf8");
    const crc32 = calcularCrc32(data);
    const size = data.length;
    const { dosTime, dosDate } = dosDateTime(fecha);

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // PK\x03\x04
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // general purpose bit flag (UTF-8)
    localHeader.writeUInt16LE(0, 8); // compression method: STORE
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc32, 14);
    localHeader.writeUInt32LE(size, 18); // compressed size
    localHeader.writeUInt32LE(size, 22); // uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra field length

    this.entries.push({
      nameBuf,
      crc32,
      size,
      offset: this.offset,
      dosTime,
      dosDate
    });

    this.stream.write(localHeader);
    this.stream.write(nameBuf);
    this.stream.write(data);
    this.offset += localHeader.length + nameBuf.length + size;
  }

  public finalize(): void {
    if (this.finalized) return;
    this.finalized = true;

    const centralDirStart = this.offset;
    let centralDirSize = 0;

    for (const entry of this.entries) {
      const cdHeader = Buffer.alloc(46);
      cdHeader.writeUInt32LE(0x02014b50, 0); // PK\x01\x02
      cdHeader.writeUInt16LE(20, 4); // version made by
      cdHeader.writeUInt16LE(20, 6); // version needed
      cdHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
      cdHeader.writeUInt16LE(0, 10); // STORE
      cdHeader.writeUInt16LE(entry.dosTime, 12);
      cdHeader.writeUInt16LE(entry.dosDate, 14);
      cdHeader.writeUInt32LE(entry.crc32, 16);
      cdHeader.writeUInt32LE(entry.size, 20);
      cdHeader.writeUInt32LE(entry.size, 24);
      cdHeader.writeUInt16LE(entry.nameBuf.length, 28);
      cdHeader.writeUInt16LE(0, 30); // extra len
      cdHeader.writeUInt16LE(0, 32); // comment len
      cdHeader.writeUInt16LE(0, 34); // disk start
      cdHeader.writeUInt16LE(0, 36); // internal attrs
      cdHeader.writeUInt32LE(0, 38); // external attrs
      cdHeader.writeUInt32LE(entry.offset, 42); // local header offset

      this.stream.write(cdHeader);
      this.stream.write(entry.nameBuf);
      centralDirSize += cdHeader.length + entry.nameBuf.length;
    }

    // End of Central Directory Record (22 bytes)
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); // PK\x05\x06
    eocd.writeUInt16LE(0, 4); // disk number
    eocd.writeUInt16LE(0, 6); // cd start disk
    eocd.writeUInt16LE(this.entries.length, 8);
    eocd.writeUInt16LE(this.entries.length, 10);
    eocd.writeUInt32LE(centralDirSize, 12);
    eocd.writeUInt32LE(centralDirStart, 16);
    eocd.writeUInt16LE(0, 20); // comment len

    this.stream.write(eocd);
    this.stream.end();
  }
}
