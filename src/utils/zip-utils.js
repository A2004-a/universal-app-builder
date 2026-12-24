/**
 * Deterministic pure-JS ZIP archive builder (store method + optional deflate-raw).
 * Works in both browsers and Node.js 20+ without external dependencies.
 */

import { toBytes, concatBytes, crc32 } from './bytes.js';
import { validateArchiveEntries, normalizePosixPath } from './path-safety.js';

function u16LE(n) {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n & 0xffff, true);
  return b;
}

function u32LE(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, true);
  return b;
}

async function maybeDeflate(data) {
  if (typeof CompressionStream === 'undefined' || data.length < 128) {
    return { method: 0, compressed: data };
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const writePromise = writer.write(data).then(() => writer.close());
    const reader = cs.readable.getReader();
    const chunks = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    await writePromise;
    const deflated = concatBytes(chunks);
    if (deflated.length < data.length) {
      return { method: 8, compressed: deflated };
    }
  } catch {
    // Fallback cleanly to stored method if deflate-raw is unsupported
  }
  return { method: 0, compressed: data };
}

/**
 * Create a ZIP Uint8Array from [{ path, data }].
 * Validates every path against traversal and duplicates before writing.
 */
export async function createZip(entries, options = {}) {
  const { compress = true, dosTime = 0, dosDate = 0x5421 } = options;
  const check = validateArchiveEntries(entries);
  if (!check.valid) {
    const detail = check.problems.map((p) => `${p.path}: ${p.reason}`).join('; ');
    throw new Error(`Invalid ZIP archive entries: ${detail}`);
  }

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const name = normalizePosixPath(entry.path || entry.name);
    const nameBytes = toBytes(name);
    const raw = toBytes(entry.data);
    const crc = crc32(raw);
    const { method, compressed } = compress ? await maybeDeflate(raw) : { method: 0, compressed: raw };

    const localHeader = concatBytes([
      u32LE(0x04034b50),
      u16LE(20),
      u16LE(0x0800), // UTF-8 flag
      u16LE(method),
      u16LE(dosTime),
      u16LE(dosDate),
      u32LE(crc),
      u32LE(compressed.length),
      u32LE(raw.length),
      u16LE(nameBytes.length),
      u16LE(0),
      nameBytes,
      compressed,
    ]);
    localParts.push(localHeader);

    const centralHeader = concatBytes([
      u32LE(0x02014b50),
      u16LE(20),
      u16LE(20),
      u16LE(0x0800),
      u16LE(method),
      u16LE(dosTime),
      u16LE(dosDate),
      u32LE(crc),
      u32LE(compressed.length),
      u32LE(raw.length),
      u16LE(nameBytes.length),
      u16LE(0),
      u16LE(0),
      u16LE(0),
      u16LE(0),
      u32LE(0),
      u32LE(offset),
      nameBytes,
    ]);
    centralParts.push(centralHeader);
    offset += localHeader.length;
  }

  const centralDir = concatBytes(centralParts);
  const eocd = concatBytes([
    u32LE(0x06054b50),
    u16LE(0),
    u16LE(0),
    u16LE(entries.length),
    u16LE(entries.length),
    u32LE(centralDir.length),
    u32LE(offset),
    u16LE(0),
  ]);

  return concatBytes([...localParts, centralDir, eocd]);
}

/**
 * Inspect central directory entry names of a ZIP buffer for validation.
 */
export function listZipEntries(zipBytes) {
  const b = toBytes(zipBytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocdOff = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocdOff = i;
      break;
    }
  }
  if (eocdOff === -1) throw new Error('Invalid ZIP: EOCD signature not found');
  const totalEntries = dv.getUint16(eocdOff + 10, true);
  let off = dv.getUint32(eocdOff + 16, true);
  const dec = new TextDecoder('utf-8');
  const entries = [];
  for (let i = 0; i < totalEntries; i++) {
    if (dv.getUint32(off, true) !== 0x02014b50) {
      throw new Error(`Invalid ZIP: bad central directory header at ${off}`);
    }
    const method = dv.getUint16(off + 10, true);
    const crc = dv.getUint32(off + 16, true);
    const compSize = dv.getUint32(off + 20, true);
    const rawSize = dv.getUint32(off + 24, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const commentLen = dv.getUint16(off + 32, true);
    const name = dec.decode(b.subarray(off + 46, off + 46 + nameLen));
    entries.push({ name, method, crc, compSize, rawSize });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
