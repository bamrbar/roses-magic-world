// Downloaded 3D models (CC0, see art/CREDITS.md). Loaded once at start-up.
// If a file fails to load, the game falls back to the hand-made models in models.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const assets = {};

// Find a named object in a cloned model.
export function findNode(root, name, bone = false) { let f = null; root.traverse((o) => { if (!f && o.name === name && (!bone || o.isBone)) f = o; }); return f; }
const FILES = {
  wizard: 'models/wizard.json', ranger: 'models/ranger.json', warrior: 'models/warrior.json', cleric: 'models/cleric.json',
  crocodile: 'models/crocodile.json', spider: 'models/spider.json',
};

export async function loadAssets() {
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(FILES).map(async ([key, url]) => {
    try {
      assets[key] = await loader.loadAsync(url);
    } catch (e) {
      console.warn('model not loaded, using built-in one:', url, e?.message || e);
    }
  }));
  return assets;
}

// A fresh copy of a loaded model, scaled so its longest side (or height) is `size`,
// standing on y = 0 and centred on x/z. Returns { model, mixer, actions }.
export function instance(key, { size = 1, axis = 'max', clipsFrom = null } = {}) {
  const g = assets[key];
  if (!g) return null;
  const model = SkeletonUtils.clone(g.scene);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // skinned meshes move outside their bind-pose bounds
      o.material = o.material.clone();
    }
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const dim = box.getSize(new THREE.Vector3());
  const ref = axis === 'y' ? dim.y : Math.max(dim.x, dim.y, dim.z);
  const s = size / ref;
  const wrap = new THREE.Group();
  model.scale.multiplyScalar(s);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  wrap.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of g.animations) {
    const name = clip.name.split('|').pop();
    actions[name] = mixer.clipAction(clip);
  }
  // borrow missing animations from another model with the same skeleton (e.g. spells)
  if (clipsFrom && assets[clipsFrom]) {
    for (const clip of assets[clipsFrom].animations) {
      const name = clip.name.split('|').pop();
      if (!actions[name]) actions[name] = mixer.clipAction(clip);
    }
  }
  return { model: wrap, inner: model, mixer, actions, size: dim.multiplyScalar(s) };
}

// Small helper to cross-fade between named animations.
const FALLBACK = {
  Idle_Weapon: ['Idle', 'Idle_Attacking'],
  Run_Weapon: ['Run', 'Run_Holding', 'Walk'],
  RecieveHit: ['RecieveHit_Attacking', 'Punch'],
  Spell1: ['Spell2', 'Staff_Attack'],
  Spell2: ['Spell1', 'Staff_Attack'],
};
export function animator(inst) {
  let current = null;
  return {
    play(name, { once = false, fade = 0.2, speed = 1, clamp = false } = {}) {
      // not every character model has every clip: fall back to the closest one it has
      const a = inst.actions[name] || (FALLBACK[name] || []).map((n) => inst.actions[n]).find(Boolean);
      if (!a) return null;
      if (current === a && !once) return a;
      a.reset();
      a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = clamp;
      a.timeScale = speed;
      a.enabled = true;
      if (current && current !== a) current.crossFadeTo(a, fade, false);
      a.play();
      current = a;
      return a;
    },
    get current() { return current; },
    duration(name) { return inst.actions[name]?.getClip().duration || 0; },
  };
}

// Recolour the blue parts of a texture to another colour (used for each wizard's robe).
const recolorCache = new Map();
export function recolorTexture(tex, color, fromHue = 0.62, width = 0.09, mode = 'hue') {
  const key = tex.uuid + color + mode;
  if (recolorCache.has(key)) return recolorCache.get(key);
  const img = tex.image;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const tc = new THREE.Color(color);
  const sc = tc.getRGB({}, THREE.SRGBColorSpace);
  const [th, ts, tl] = rgbToHsl(sc.r, sc.g, sc.b);
  for (let i = 0; i < d.data.length; i += 4) {
    const [h, s, l] = rgbToHsl(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255);
    let out = null;
    if (mode === 'light') {
      if (s < 0.2 && l > 0.3) out = [th, 0.55, Math.min(0.8, 0.12 + l * 0.85)];
    } else if (mode === 'steel') {
      if (s < 0.2 && l > 0.28 && l < 0.85) out = [th, 0.3 + ts * 0.25, l * 0.95];
    } else if (mode === 'cloth') {
      // greyish-blue/green cloth (not skin, hair or leather) becomes the player's colour
      if (h > 0.2 && h < 0.75 && l > 0.15 && l < 0.85) out = [th, Math.min(1, 0.35 + s + ts * 0.3), Math.min(0.75, 0.2 + l * 0.8)];
    } else {
      let dh = Math.abs(h - fromHue); dh = Math.min(dh, 1 - dh);
      if (dh < width && s > 0.15 && l > 0.08) out = [th, Math.min(1, 0.45 + s * 0.5 * (0.5 + ts)), Math.min(0.8, 0.18 + l * (0.5 + tl * 0.6))];
    }
    if (out) {
      const [r, gg, bb] = hslToRgb(...out);
      d.data[i] = r * 255; d.data[i + 1] = gg * 255; d.data[i + 2] = bb * 255;
    }
  }
  g.putImageData(d, 0, 0);
  const out = new THREE.CanvasTexture(c);
  out.flipY = tex.flipY;
  out.colorSpace = THREE.SRGBColorSpace;
  out.wrapS = tex.wrapS; out.wrapT = tex.wrapT;
  out.magFilter = tex.magFilter; out.minFilter = tex.minFilter;
  recolorCache.set(key, out);
  return out;
}

function rgbToHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb(h, s, l) {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
