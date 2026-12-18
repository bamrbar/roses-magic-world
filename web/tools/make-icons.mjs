// Draws the app icons (wizard hat on a magic sky) as PNGs with no dependencies.
// Run: node tools/make-icons.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, shade) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const S = 3; // supersampling
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = shade((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size);
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r / (S * S); raw[o + 1] = g / (S * S); raw[o + 2] = b / (S * S); raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function inTri(px, py, a, b, c) {
  const s = (p1, p2, p3) => (px - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (py - p3[1]);
  const d1 = s(null, a, b), d2 = s(null, b, c), d3 = s(null, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
function star(px, py, cx, cy, R) {
  const a = Math.atan2(py - cy, px - cx), d = Math.hypot(px - cx, py - cy);
  const k = Math.cos(((a + Math.PI / 2) * 5) % (Math.PI * 2) / 1) ;
  const r = R * (0.55 + 0.45 * Math.pow(Math.abs(Math.cos((a + Math.PI / 2) * 2.5)), 3));
  return d < r;
}
function shade(x, y) {
  // sky gradient
  let c = mix([108, 92, 231], [255, 122, 162], y);
  const glow = Math.max(0, 1 - Math.hypot(x - 0.5, y - 0.42) / 0.5);
  c = mix(c, [255, 220, 240], glow * 0.35);
  // sparkles
  for (const [sx, sy, sr] of [[0.18, 0.2, 0.035], [0.82, 0.26, 0.03], [0.76, 0.62, 0.025], [0.2, 0.6, 0.022]]) {
    if (star(x, y, sx, sy, sr)) c = [255, 246, 200];
  }
  // hex tile (gold) at the bottom
  const hx = (x - 0.5) / 0.36, hy = (y - 0.8) / 0.11;
  if (Math.abs(hy) < 1 && Math.abs(hx) + Math.abs(hy) * 0.35 < 1) c = hy < -0.2 ? [255, 222, 120] : [214, 158, 60];
  // wizard hat
  if (inTri(x, y, [0.5, 0.12], [0.3, 0.72], [0.7, 0.72])) c = mix([80, 40, 140], [130, 70, 200], (x - 0.3) / 0.4);
  const brim = ((x - 0.5) / 0.3) ** 2 + ((y - 0.72) / 0.07) ** 2;
  if (brim < 1) c = [70, 34, 120];
  if (y > 0.6 && y < 0.67 && inTri(x, y, [0.5, 0.12], [0.3, 0.72], [0.7, 0.72])) c = [255, 92, 138];
  if (star(x, y, 0.5, 0.42, 0.085)) c = [255, 214, 90];
  return c;
}
const out = new URL('../public/icons/', import.meta.url);
fs.writeFileSync(new URL('icon-192.png', out), png(192, shade));
fs.writeFileSync(new URL('icon-512.png', out), png(512, shade));
fs.writeFileSync(new URL('apple-touch-icon.png', out), png(180, shade));
console.log('icons written');
