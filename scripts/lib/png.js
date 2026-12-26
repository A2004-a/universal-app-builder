/** Small PNG reader, writer and high-quality resizer for packaging icons (Node only, no dependencies). */
import zlib from 'node:zlib';
import { crc32 } from '../../src/utils/bytes.js';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Returns { width, height, data } with 4 bytes (RGBA) per pixel. */
export function decodePng(bytes) {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  if (!b.subarray(0, 8).equals(SIGNATURE)) throw new Error('The icon must be a PNG picture.');
  let at = 8; let head = null; let palette = null; let trns = null; const idat = [];
  while (at + 8 <= b.length) {
    const len = b.readUInt32BE(at); const type = b.toString('latin1', at + 4, at + 8); const d = b.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') head = { width: d.readUInt32BE(0), height: d.readUInt32BE(4), depth: d[8], color: d[9], interlace: d[12] };
    else if (type === 'PLTE') palette = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
    at += 12 + len;
  }
  if (!head) throw new Error('The icon PNG is damaged.');
  if (head.depth !== 8 || head.interlace) throw new Error('Save the icon as a normal 8-bit, non-interlaced PNG.');
  const { width, height, color } = head;
  const n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color]; const stride = width * n;
  const raw = zlib.inflateSync(Buffer.concat(idat)); const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]; const src = y * (stride + 1) + 1; const o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= n ? px[o + x - n] : 0; const up = y ? px[o + x - stride] : 0; const c = x >= n && y ? px[o + x - stride - n] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = up; else if (f === 3) p = (a + up) >> 1;
      else if (f === 4) { const q = a + up - c; const pa = Math.abs(q - a); const pb = Math.abs(q - up); const pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      px[o + x] = raw[src + x] + p;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * n; const t = i * 4; let r; let g; let bl; let al = 255;
    if (color === 3) { const k = px[s]; r = palette[k * 3]; g = palette[k * 3 + 1]; bl = palette[k * 3 + 2]; al = trns && k < trns.length ? trns[k] : 255; }
    else if (n < 3) { r = g = bl = px[s]; if (n === 2) al = px[s + 1]; }
    else { r = px[s]; g = px[s + 1]; bl = px[s + 2]; if (n === 4) al = px[s + 3]; }
    data[t] = r; data[t + 1] = g; data[t + 2] = bl; data[t + 3] = al;
  }
  return { width, height, data };
}

export function encodePng(img, { opaque = false } = {}) {
  const { width, height, data } = img; const n = opaque ? 3 : 4; const stride = width * n;
  const raw = Buffer.alloc((stride + 1) * height); const row = Buffer.alloc(stride); let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) for (let k = 0; k < n; k++) row[x * n + k] = data[(y * width + x) * 4 + k];
    const o = y * (stride + 1); raw[o] = 4; // Paeth compresses icon artwork well
    for (let x = 0; x < stride; x++) {
      const a = x >= n ? row[x - n] : 0; const up = prev[x]; const c = x >= n ? prev[x - n] : 0;
      const q = a + up - c; const pa = Math.abs(q - a); const pb = Math.abs(q - up); const pc = Math.abs(q - c);
      raw[o + 1 + x] = row[x] - (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
    }
    prev = Buffer.from(row);
  }
  const chunk = (type, d) => { const body = Buffer.concat([Buffer.from(type, 'latin1'), d]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(d.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body) >>> 0, body.length + 4); return out; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(width, 0); ih.writeUInt32BE(height, 4); ih[8] = 8; ih[9] = opaque ? 2 : 6;
  return new Uint8Array(Buffer.concat([SIGNATURE, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

const lanczos = (x) => { const v = Math.abs(x); if (v < 1e-8) return 1; if (v >= 3) return 0; const p = Math.PI * v; return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p); };

/** Lanczos-3 resize on premultiplied colour, so transparent edges do not get dark fringes. */
export function resize(img, width, height = width) {
  if (img.width === width && img.height === height) return img;
  let src = new Float32Array(img.data.length);
  for (let i = 0; i < src.length; i += 4) { const a = img.data[i + 3] / 255; src[i] = img.data[i] * a; src[i + 1] = img.data[i + 1] * a; src[i + 2] = img.data[i + 2] * a; src[i + 3] = img.data[i + 3]; }
  const pass = (s, len, lines, to, step, lineStep, outStep, outLine) => {
    const out = new Float32Array(to * lines * 4); const ratio = len / to; const k = Math.max(1, ratio);
    for (let i = 0; i < to; i++) {
      const c = (i + 0.5) * ratio - 0.5; const from = Math.ceil(c - 3 * k); const end = Math.floor(c + 3 * k); const w = []; let sum = 0;
      for (let j = from; j <= end; j++) { const v = lanczos((j - c) / k); w.push(v); sum += v; }
      for (let l = 0; l < lines; l++) {
        let r = 0; let g = 0; let b = 0; let a = 0;
        for (let j = 0; j < w.length; j++) { const p = (Math.min(len - 1, Math.max(0, from + j)) * step + l * lineStep) * 4; const v = w[j] / sum; r += s[p] * v; g += s[p + 1] * v; b += s[p + 2] * v; a += s[p + 3] * v; }
        const q = (i * outStep + l * outLine) * 4; out[q] = r; out[q + 1] = g; out[q + 2] = b; out[q + 3] = a;
      }
    }
    return out;
  };
  src = pass(src, img.width, img.height, width, 1, img.width, 1, width);
  src = pass(src, img.height, width, height, width, 1, width, 1);
  const data = new Uint8Array(width * height * 4); const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < data.length; i += 4) { const a = Math.max(0, Math.min(255, src[i + 3])); const u = a ? 255 / a : 0; data[i] = clamp(src[i] * u); data[i + 1] = clamp(src[i + 1] * u); data[i + 2] = clamp(src[i + 2] * u); data[i + 3] = clamp(a); }
  return { width, height, data };
}

export const blank = (width, height, [r, g, b, a]) => { const data = new Uint8Array(width * height * 4); for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a; } return { width, height, data }; };

/** Draws top over base at (x, y). mask(px, py) → 0…1 multiplies the opacity of each pixel of top. */
export function draw(base, top, x, y, mask = () => 1) {
  for (let j = 0; j < top.height; j++) for (let i = 0; i < top.width; i++) {
    const s = (j * top.width + i) * 4; const d = ((y + j) * base.width + x + i) * 4; const a = (top.data[s + 3] / 255) * mask(i, j); if (a <= 0) continue;
    const ba = base.data[d + 3] / 255; const oa = a + ba * (1 - a);
    for (let k = 0; k < 3; k++) base.data[d + k] = Math.round((top.data[s + k] * a + base.data[d + k] * ba * (1 - a)) / oa);
    base.data[d + 3] = Math.round(oa * 255);
  }
  return base;
}

/** Signed distance to a rounded rectangle; negative inside. */
export const roundedRect = (x, y, w, h, r) => { const dx = Math.abs(x - w / 2) - (w / 2 - r); const dy = Math.abs(y - h / 2) - (h / 2 - r); return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r; };
