// Procedural textures drawn on canvases, so the game needs no image downloads.
import * as THREE from 'three';

function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

// Tileable value noise
function noise2(size, cells, seed) {
  const r = rng(seed);
  const g = [];
  for (let i = 0; i < cells * cells; i++) g.push(r());
  const at = (x, y) => g[((y % cells + cells) % cells) * cells + ((x % cells + cells) % cells)];
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = (x / size) * cells, fy = (y / size) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    out[y * size + x] = a + (b - a) * sy;
  }
  return out;
}

function fbm(size, seed, octaves = [[4, 0.5], [8, 0.25], [16, 0.15], [32, 0.1]]) {
  const out = new Float32Array(size * size);
  octaves.forEach(([cells, w], i) => {
    const n = noise2(size, cells, seed + i * 101);
    for (let k = 0; k < out.length; k++) out[k] += n[k] * w;
  });
  return out;
}

function canvasFrom(size, fn) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [r, gg, b] = fn(i, i % size, Math.floor(i / size));
    img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Height field -> normal map
function normalCanvas(size, h, strength) {
  return canvasFrom(size, (i, x, y) => {
    const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
    const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
    const nx = (l - r) * strength, ny = (u - d) * strength, nz = 1;
    const len = Math.hypot(nx, ny, nz);
    return [(nx / len * 0.5 + 0.5) * 255, (ny / len * 0.5 + 0.5) * 255, (nz / len * 0.5 + 0.5) * 255];
  });
}

function tex(canvas, repeat, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const mix = (a, b, t) => a + (b - a) * t;
const cache = {};

// Grey maps made from the same height field as the colour and normal maps:
// roughness (wet dips are shinier), ambient occlusion (dips get less sky light) and height for displacement.
function greyTex(S, h, fn, repeat) {
  let lo = Infinity, hi = -Infinity;
  for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const k = 1 / Math.max(1e-6, hi - lo);
  const c = canvasFrom(S, (i) => { const g = Math.max(0, Math.min(1, fn((h[i] - lo) * k))) * 255; return [g, g, g]; });
  return tex(c, repeat, false);
}
// adds roughnessMap + aoMap to a texture set, and keeps a height map aside (not spread into materials,
// because a displacement map on a flat mesh would lift the whole mesh)
function detail(set, S, h, repeat, rough = [0.7, 1], ao = 0.45) {
  set.roughnessMap = greyTex(S, h, (v) => mix(rough[0], rough[1], v), repeat);
  set.aoMap = greyTex(S, h, (v) => 1 - ao * (1 - v) * (1 - v), repeat);
  Object.defineProperty(set, 'height', { value: greyTex(S, h, (v) => v, repeat), enumerable: false });
  return set;
}

export function grassTextures(repeat = 40) {
  if (cache.grass) return cache.grass;
  // soft meadow: broad patches of light and dark green with a fine, quiet blade texture
  // (strong blade noise read as TV static from the follow camera)
  const S = 512;
  const h = fbm(S, 7, [[3, 0.55], [6, 0.25], [12, 0.12], [24, 0.08]]);
  const blades = noise2(S, 128, 99);
  const map = canvasFrom(S, (i) => {
    const v = h[i], b = blades[i];
    const t = Math.min(1, Math.max(0, v * 1.3 - 0.15));
    const k = 0.9 + b * 0.14;
    return [mix(40, 86, t) * k, mix(88, 130, t) * k, mix(24, 44, t) * k];
  });
  const hh = h.map((v, i) => v * 0.6 + blades[i] * 0.25);
  cache.grass = detail({ map: tex(map, repeat), normalMap: tex(normalCanvas(S, hh, 3), repeat, false) }, S, hh, repeat, [0.8, 1], 0.35);
  return cache.grass;
}

export function dirtTextures(repeat = 1) {
  if (cache.dirt) return cache.dirt;
  const S = 256;
  const h = fbm(S, 13, [[8, 0.5], [16, 0.3], [64, 0.3]]);
  const pebbles = noise2(S, 64, 5);
  const map = canvasFrom(S, (i) => {
    const v = h[i], p = pebbles[i] > 0.78 ? 1 : 0;
    return [mix(120, 168, v) + p * 30, mix(92, 128, v) + p * 25, mix(62, 86, v) + p * 20];
  });
  const dh = h.map((v, i) => v + (pebbles[i] > 0.78 ? 0.5 : 0));
  cache.dirt = detail({ map: tex(map, repeat), normalMap: tex(normalCanvas(S, dh, 5), repeat, false) }, S, dh, repeat, [0.75, 1], 0.5);
  return cache.dirt;
}

export function stoneTextures(repeat = 1) {
  if (cache.stone) return cache.stone;
  const S = 256;
  const h = fbm(S, 21, [[4, 0.5], [12, 0.3], [48, 0.2], [96, 0.1]]);
  const cracks = noise2(S, 24, 3);
  const map = canvasFrom(S, (i) => {
    const v = h[i];
    const c = Math.abs(cracks[i] - 0.5) < 0.015 ? 0.6 : 1;
    const g = mix(150, 215, v) * c;
    return [g, g * 0.98, g * 0.93];
  });
  const sh = h.map((v, i) => v - (Math.abs(cracks[i] - 0.5) < 0.015 ? 0.3 : 0));
  cache.stone = detail({
    map: tex(map, repeat),
    normalMap: tex(normalCanvas(S, sh, 4), repeat, false),
  }, S, sh, repeat, [0.45, 0.95], 0.6);
  return cache.stone;
}

export function barkTextures() {
  if (cache.bark) return cache.bark;
  const S = 128;
  const n = noise2(S, 32, 77);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = Math.sin(x * 0.6 + n[y * S + x] * 6) * 0.5 + 0.5;
  const map = canvasFrom(S, (i) => { const v = h[i] * 0.6 + n[i] * 0.4; return [mix(60, 110, v), mix(42, 78, v), mix(30, 52, v)]; });
  const t = tex(map, 1);
  t.repeat.set(2, 3);
  const nm = tex(normalCanvas(S, h, 3), 1, false);
  nm.repeat.set(2, 3);
  cache.bark = detail({ map: t, normalMap: nm }, S, h, 1, [0.8, 1], 0.6);
  for (const k of ['roughnessMap', 'aoMap', 'height']) cache.bark[k].repeat.set(2, 3);
  return cache.bark;
}

export function leafTexture() {
  if (cache.leaf) return cache.leaf;
  const S = 128;
  const h = fbm(S, 31, [[8, 0.6], [32, 0.4], [64, 0.3]]);
  const map = canvasFrom(S, (i) => { const v = h[i]; return [mix(40, 100, v), mix(80, 150, v), mix(30, 60, v)]; });
  cache.leaf = detail({ map: tex(map, 2), normalMap: tex(normalCanvas(S, h, 8), 2, false) }, S, h, 2, [0.45, 0.8], 0.4);
  return cache.leaf;
}

export function waterNormals() {
  if (cache.water) return cache.water;
  const S = 256;
  const h = fbm(S, 55, [[4, 0.5], [8, 0.35], [16, 0.25], [32, 0.15]]);
  cache.water = tex(normalCanvas(S, h, 10), 1, false);
  return cache.water;
}

export function furTexture(base, dark, spots = 0, seed = 3) {
  const key = `fur${base}${dark}${spots}${seed}`;
  if (cache[key]) return cache[key];
  const S = 128;
  const n = noise2(S, 64, seed);
  const sp = noise2(S, 10, seed + 9);
  const a = new THREE.Color(base).getRGB({}, THREE.SRGBColorSpace), b = new THREE.Color(dark).getRGB({}, THREE.SRGBColorSpace);
  const map = canvasFrom(S, (i) => {
    let t = n[i] * 0.35;
    if (spots && sp[i] > 1 - spots) t = 0.9;
    return [mix(a.r, b.r, t) * 255, mix(a.g, b.g, t) * 255, mix(a.b, b.b, t) * 255];
  });
  cache[key] = tex(map, 1);
  cache[key].repeat.set(2, 2);
  return cache[key];
}

export function scaleTexture() {
  if (cache.scales) return cache.scales;
  const S = 128;
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const cx = (x % 16) - 8, cy = (y % 12) - 6 + ((Math.floor(x / 16) % 2) * 6);
    h[y * S + x] = Math.max(0, 1 - Math.hypot(cx / 8, ((cy % 12) + 12) % 12 / 12 - 0.5) * 1.2);
  }
  const map = canvasFrom(S, (i) => { const v = h[i]; return [mix(50, 95, v), mix(62, 110, v), mix(30, 50, v)]; });
  cache.scales = detail({ map: tex(map, 3), normalMap: tex(normalCanvas(S, h, 3), 3, false) }, S, h, 3, [0.35, 0.8], 0.5);
  return cache.scales;
}

export function fabricTexture(color) {
  const key = 'fabric' + color;
  if (cache[key]) return cache[key];
  const S = 64;
  const n = noise2(S, 32, 12);
  const c = new THREE.Color(color).getRGB({}, THREE.SRGBColorSpace);
  const map = canvasFrom(S, (i, x, y) => {
    const weave = ((x + y) % 4 < 2 ? 0.94 : 1.0) * (0.9 + n[i] * 0.2);
    return [c.r * 255 * weave, c.g * 255 * weave, c.b * 255 * weave];
  });
  cache[key] = tex(map, 4);
  return cache[key];
}
