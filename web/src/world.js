// The 3D island: terrain, tiles, decorations, pieces, animals and effects.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { grassTextures, dirtTextures, stoneTextures, barkTextures, waterNormals } from './textures.js';
import { makeWizard, makeCat, makeCroc, makeSnake, makeSpider, makeTrap, makeDragon, treeGeometries, pineGeometries, bushGeometry, leafMaterial, barkMaterial, mergeGeos } from './models.js';
import { buildFestival, duskSky } from './festival.js';
import { makeItem, makeChest } from './items3d.js';
import { placeArt, billboard, itemKey, loadCharacters, artFrame } from './art.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Rocks: a smooth, lumpy ball with enough points that the stone height map can really push
// the surface in and out (displacement), not just shade it.
function displacedRockGeometry(r, detail) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.sin(x * 4.1 / r + z * 2.3 / r) * 0.1 + Math.cos(y * 3.7 / r) * 0.08;
    p.setXYZ(i, x * k, y * k, z * k);
    // wrap the texture around the rock
    uv[i * 2] = Math.atan2(z, x) / (Math.PI * 2) * 2 + 0.5;
    uv[i * 2 + 1] = y / r * 0.6 + 0.5;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function rockMaterial(color, bump = 0.18) {
  const st = stoneTextures(1);
  return new THREE.MeshStandardMaterial({ ...st, color, roughness: 1, displacementMap: st.height, displacementScale: bump, displacementBias: -bump * 0.5 });
}

const TILE_Y = 0.42; // top of a tile
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

// Small seeded random so the island looks the same every game.
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const textureCache = new Map();
function emojiTexture(emoji, size = 128) {
  const key = emoji + size;
  if (textureCache.has(key)) return textureCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `${Math.floor(size * 0.78)}px ${EMOJI_FONT}`;
  g.fillText(emoji, size / 2, size / 2 + size * 0.05);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

function labelTexture(text, { bg = null, fg = '#3a2a1a', size = 128, font = 'bold', emoji = null } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    g.fill();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (emoji) {
    g.font = `${Math.floor(size * 0.42)}px ${EMOJI_FONT}`;
    g.fillText(emoji, size / 2, size * 0.36);
    g.font = `${font} ${Math.floor(size * 0.3)}px system-ui, -apple-system, sans-serif`;
    g.fillStyle = fg;
    g.fillText(text, size / 2, size * 0.76);
  } else {
    g.font = `${font} ${Math.floor(size * (text.length > 2 ? 0.36 : 0.46))}px system-ui, -apple-system, sans-serif`;
    g.fillStyle = fg;
    g.fillText(text, size / 2, size / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function textBoard(text, w = 256, h = 96, bg = '#7a4a26', fg = '#fff6dc') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 6;
  g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.floor(h * 0.42)}px system-ui, -apple-system, sans-serif`;
  g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const KIND_COLORS = {
  plain: '#e9d8b4',
  chest: '#ffd36e',
  item: '#a8e6a1',
  hazard: '#ff8f7a',
  portal: '#c7a6ff',
  fork: '#ffb26b',
  checkpoint: '#8fe3ff',
  start: '#ffffff',
  finish: '#ff9ec4',
};
// glow colour around each item floating over its tile
const ITEM_GLOW = { sword: '#bfe4ff', potion: '#ff9a5a', wings: '#d8f0ff', cane: '#c9a6ff', boots: '#ff9ad0', shield: '#ffe27a', trap: '#ffb38a' };
let glowTex = null;
function glowTexture() {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return glowTex;
}
const ITEM_EMOJI = { sword: '🗡️', potion: '🧪', wings: '🪽', cane: '🦯', boots: '👢', shield: '👑', trap: '🪤' };

export class World {
  constructor(data, board, renderer) {
    this.data = data;
    this.board = board;
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.tweens = [];
    this.time = 0;
    this.pieces = [];
    this.rand = mulberry(20261218);
    this.tileObjects = new Map();
    this.wildlifeObjs = new Map();
    this.trapObjs = new Map();
    this.mapOnly = []; // objects shown only in Map view
    this.spin = []; // things that rotate/bob every frame
    this.reserved = []; // [x, z, radius] kept free of trees (animal scenes)
    this.creatures = [];
    this.hazardScenes = new Map();
    this.mapMode = false;

    const xs = board.nodes.map((n) => n.x), zs = board.nodes.map((n) => n.z);
    this.bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    this.center = new THREE.Vector3((this.bounds.minX + this.bounds.maxX) / 2, 0, (this.bounds.minZ + this.bounds.maxZ) / 2);
    this.radius = Math.max(this.bounds.maxX - this.bounds.minX, this.bounds.maxZ - this.bounds.minZ) / 2 + 10;

    this.buildSky();
    this.buildLights();
    this.buildIsland();
    this.buildRoads();
    this.buildTiles();
    this.buildLandmarks();
    this.festival = buildFestival(this); // storybook-style night fair (hidden in the realistic look)
    this.scene.add(this.festival);
    placeArt(this).then((n) => { if (n) console.log(`festival art: ${n} pictures`); });
    loadCharacters().then((n) => { if (n) console.log(`painted characters: ${n} pictures`); });
    this.buildDecor();
    this.buildWeather();
    this.buildSkyLife();
    this.buildAmbience();
  }

  // Storybook look: a painted night festival. Dusk sky, cool moonlight, warm lanterns.
  setStory(on) {
    this.story = on;
    this.festival.visible = on;
    for (const ch of (this.chests || new Map()).values()) {
      const s = ch.userData.sprite;
      if (!s) continue;
      for (const c of ch.children) c.visible = c === s ? on : !on;
    }
    this.sky.visible = !on;
    for (const ti of this.tileItems || []) {
      if (!ti.sprite) continue;
      ti.sprite.visible = on;
      ti.model.visible = !on;
    }
    if (on) {
      if (!this.duskTex) { this.duskTex = duskSky(); this.duskTex.mapping = THREE.EquirectangularReflectionMapping; }
      this.scene.background = this.duskTex;
      this.fogBase.set('#2c3248');
      this.sun.color.set('#b4c2ff');
      this.hemi.color.set('#8796c8'); this.hemi.groundColor.set('#2a2d3a');
    } else {
      this.scene.background = null;
      this.fogBase.set('#c9d6e3');
      this.sun.color.set('#fff0d8');
      this.hemi.color.set('#cfe3ff'); this.hemi.groundColor.set('#3a4a24');
    }
  }

  tilePos(id, out = new THREE.Vector3()) {
    const n = this.board.byId.get(id);
    return out.set(n.x, TILE_Y, n.z);
  }

  // ---------- environment ----------
  buildSky() {
    // Physically based sky (sun, haze, blue gradient) that also lights the scene.
    const sky = new Sky();
    sky.scale.setScalar(1800);
    // the sky is very bright in HDR; tone it down on screen so only magic lights glow
    sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * 0.42, 1.0 );');
    const u = sky.material.uniforms;
    u.turbidity.value = 5;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(52), THREE.MathUtils.degToRad(140));
    u.sunPosition.value.copy(this.sunDir);
    this.scene.add(sky);
    this.sky = sky;
    // environment map from the sky, for realistic reflections on water, metal and glass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const skyCopy = new Sky();
    skyCopy.scale.setScalar(1800);
    Object.assign(skyCopy.material.uniforms.turbidity, { value: 5 });
    skyCopy.material.uniforms.rayleigh.value = 1.4;
    skyCopy.material.uniforms.sunPosition.value.copy(this.sunDir);
    envScene.add(skyCopy);
    this.scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    this.fogBase = new THREE.Color('#c9d6e3');
    this.scene.fog = new THREE.Fog(this.fogBase.clone(), 110, 420);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#3a4a24', 0.45);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#fff0d8', 3.2);
    sun.position.copy(this.center).addScaledVector(this.sunDir, 90);
    sun.target.position.copy(this.center);
    sun.castShadow = true;
    const s = this.radius + 6;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 220 });
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 3;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    // soft light from the camera so faces are never lost in shadow
    this.fill = new THREE.DirectionalLight('#fff4e6', 0.9);
    this.scene.add(this.fill, this.fill.target);
  }

  buildIsland() {
    const R = this.radius + 8;
    const shape = new THREE.Shape();
    const pts = 128;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = R * (1 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 7 + 2) + 0.03 * Math.sin(a * 13));
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.95;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    const grassGeo = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: true, bevelSize: 2.6, bevelThickness: 1.2, bevelSegments: 4, curveSegments: 4 });
    grassGeo.rotateX(Math.PI / 2);
    grassGeo.translate(this.center.x, 0, this.center.z);
    // world-space UVs so the grass texture is the same size everywhere
    const pos = grassGeo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    const colors = [];
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      uv[i * 2] = x / 22; uv[i * 2 + 1] = z / 22;
      const d = Math.hypot(x - this.center.x, z - this.center.z) / R;
      if (y > 0.9) col.setRGB(1, 1, 1);
      else if (y > -0.4) col.set(d > 0.96 ? '#c9b48a' : '#a7b88a');
      else col.set('#9c7a56');
      colors.push(col.r, col.g, col.b);
    }
    grassGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    grassGeo.computeVertexNormals();
    const gt = grassTextures(1);
    const island = new THREE.Mesh(grassGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: gt.map, normalMap: gt.normalMap, roughnessMap: gt.roughnessMap, aoMap: gt.aoMap, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.95 }));
    island.material.userData.toonTint = '#a2b4c2'; // storybook night: blue-grey painted ground
    island.position.y = -1.25;
    island.receiveShadow = true;
    this.scene.add(island);

    // beach and sea floor seen through shallow water
    const sand = new THREE.Mesh(new THREE.CircleGeometry(R * 1.45, 64), new THREE.MeshStandardMaterial({ color: '#d9c59a', roughness: 1 }));
    sand.material.userData.toonTint = '#8e96a8';
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(this.center.x, -3.2, this.center.z);
    this.scene.add(sand);

    // sea: glossy water with moving ripples that reflect the sky
    this.waterNormal = waterNormals();
    this.waterNormal.repeat.set(30, 30);
    this.seaMat = new THREE.MeshPhysicalMaterial({
      color: '#155a76', roughness: 0.06, metalness: 0, normalMap: this.waterNormal, normalScale: new THREE.Vector2(0.35, 0.35),
      transparent: true, opacity: 0.82, clearcoat: 1, clearcoatRoughness: 0.08,
    });
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1200, 64), this.seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(this.center.x, -1.6, this.center.z);
    sea.receiveShadow = true;
    this.scene.add(sea);
    this.sea = sea;
    this.buildShore(R);
  }

  // White foam that laps against the island's edge.
  buildShore(R) {
    const pts = 160, rows = 3;
    const shapeR = (a) => R * (1 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 7 + 2) + 0.03 * Math.sin(a * 13));
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = shapeR(a) + 2.2; // past the bevel
      for (let j = 0; j < rows; j++) {
        const rr = r + j * 2.6 - 1.2;
        pos.push(this.center.x + Math.cos(a) * rr, 0, this.center.z + Math.sin(a) * rr * 0.95);
        uv.push(i / pts, j / (rows - 1));
      }
    }
    for (let i = 0; i < pts; i++) for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j, b = a + rows;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: true });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            float v = vMapUv.y;
            float u = vMapUv.x * 160.0;
            float wave = sin(v * 9.0 - uWindTime * 1.6 + sin(u * 0.35) * 1.5);
            float n = 0.55 + 0.45 * sin(u * 1.7 + uWindTime * 0.5) * sin(u * 0.63 - uWindTime * 0.3);
            float band = smoothstep(0.55, 0.95, wave) * (1.0 - v) * n;
            float edge = (1.0 - smoothstep(0.0, 0.35, v)) * 0.55;
            diffuseColor.a *= clamp(band * 0.8 + edge, 0.0, 0.85);
          }`);
    };
    // MeshBasicMaterial only passes vUv when it has a map, so give it a plain white one
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.needsUpdate = true;
    mat.map = white;
    const foam = new THREE.Mesh(g, mat);
    foam.position.y = -1.5;
    foam.renderOrder = 2;
    this.scene.add(foam);
  }

  // Fireflies floating over the grass.
  buildAmbience() {
    // fireflies: tiny warm lights that drift and blink
    const N = 220;
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3), home = new Float32Array(N * 3), cols = new Float32Array(N * 3);
    const c = new THREE.Color();
    let k = 0;
    while (k < N) {
      const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * this.radius;
      const x = this.center.x + Math.cos(a) * r, z = this.center.z + Math.sin(a) * r;
      home[k * 3] = x; home[k * 3 + 1] = 0.6 + this.rand() * 2.5; home[k * 3 + 2] = z;
      c.set(['#fff3a0', '#c8ff9a', '#ffd27a', '#e6b8ff'][k % 4]);
      cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
      k++;
    }
    p.set(home);
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.fireflies = { pts: new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.35, map: softDot(), vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })), home, N };
    this.scene.add(this.fireflies.pts);
  }

  updateAmbience(dt) {
    const t = this.time;
    windTime.value = t;
    if (this.sky.material.uniforms.time) this.sky.material.uniforms.time.value = t * 60;
    const f = this.fireflies;
    const arr = f.pts.geometry.attributes.position.array;
    for (let i = 0; i < f.N; i++) {
      arr[i * 3] = f.home[i * 3] + Math.sin(t * 0.4 + i) * 0.8;
      arr[i * 3 + 1] = f.home[i * 3 + 1] + Math.sin(t * 0.9 + i * 1.7) * 0.4;
      arr[i * 3 + 2] = f.home[i * 3 + 2] + Math.cos(t * 0.35 + i * 0.6) * 0.8;
    }
    f.pts.geometry.attributes.position.needsUpdate = true;
    f.pts.material.opacity = 0.55 + 0.35 * Math.sin(t * 2.3);
  }

  // A flat ribbon following a list of nodes (roads, rivers).
  ribbon(ids, width, color, y, { opacity = 1, extend = 0, material = null } = {}) {
    const pts = ids.map((id) => { const n = this.board.byId.get(id); return new THREE.Vector3(n.x, 0, n.z); });
    if (extend && pts.length > 1) {
      const a = pts[0].clone().sub(pts[1]).setLength(extend).add(pts[0]);
      const b = pts[pts.length - 1].clone().sub(pts[pts.length - 2]).setLength(extend).add(pts[pts.length - 1]);
      pts.unshift(a); pts.push(b);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const samples = Math.max(8, pts.length * 6);
    const len = curve.getLength();
    const verts = [], idx = [], uvs = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const nx = -tan.z, nz = tan.x;
      verts.push(p.x + nx * width / 2, y, p.z + nz * width / 2, p.x - nx * width / 2, y, p.z - nz * width / 2);
      uvs.push(0, (t * len) / width, 1, (t * len) / width);
      if (i < samples) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = material || new THREE.MeshStandardMaterial({ color, roughness: 0.9, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  buildRoads() {
    const main = this.board.nodes.filter((n) => n.branch === 'main').map((n) => n.id);
    const dt = dirtTextures(1);
    const dirt = new THREE.MeshStandardMaterial({ map: dt.map, normalMap: dt.normalMap, roughnessMap: dt.roughnessMap, aoMap: dt.aoMap, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    this.ribbon(main, 2.6, null, 0.03, { material: dirt });
    this.riverMeshes = [];
    const runs = [];
    let run = [];
    for (const id of main) {
      if (this.board.byId.get(id).zone === 'river') run.push(id);
      else if (run.length) { runs.push(run); run = []; }
    }
    if (run.length) runs.push(run);
    this.riverNormal = waterNormals().clone();
    this.riverNormal.needsUpdate = true;
    this.riverNormal.repeat.set(1, 1);
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: '#1b5a6a', roughness: 0.05, normalMap: this.riverNormal, normalScale: new THREE.Vector2(0.4, 0.4),
      transparent: true, opacity: 0.92, clearcoat: 0.6, clearcoatRoughness: 0.08, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2,
    });
    const bank = new THREE.MeshStandardMaterial({ color: '#6f5a3c', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1.5 });
    for (const r of runs) {
      this.ribbon(r, 8.4, null, 0.05, { extend: 3.5, material: bank });
      this.riverMeshes.push(this.ribbon(r, 7, null, 0.08, { extend: 3, material: this.waterMat }));
    }
    for (const f of this.data.board.forks) {
      const ids = [String(f.from), ...f.tiles.map((_, k) => `${f.id}${k + 1}`), String(f.to)];
      if (f.id === 'B') {
        this.ribbon(ids, 7.2, null, 0.05, { material: bank });
        this.riverMeshes.push(this.ribbon(ids, 6, null, 0.08, { material: this.waterMat }));
      } else if (f.id === 'A') {
        // rope bridge: planks and rope rails
        const planks = this.ribbon(ids, 1.8, '#8a5a30', 0.12);
        planks.material.map = barkTextures().map;
        this.bridgeRails(ids);
      } else {
        this.ribbon(ids, 2.2, '#7d7670', 0.04, { material: new THREE.MeshStandardMaterial({ ...stoneTextures(1), color: '#9c958c', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }) });
      }
    }
  }

  bridgeRails(ids) {
    const rope = new THREE.MeshStandardMaterial({ color: '#c9a66b', roughness: 1 });
    const post = new THREE.MeshStandardMaterial({ map: barkTextures().map, roughness: 1 });
    for (const side of [-1, 1]) {
      const pts = ids.map((id, i) => {
        const n = this.board.byId.get(id);
        const nx = -Math.sin(n.heading), nz = Math.cos(n.heading);
        const m = this.board.byId.get(ids[Math.min(ids.length - 1, i + 1)]);
        const h = Math.atan2(m.z - n.z, m.x - n.x) || n.heading;
        return new THREE.Vector3(n.x - Math.sin(h) * side * 1.05, 1.0, n.z + Math.cos(h) * side * 1.05);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.03, 5), rope);
      m.castShadow = true;
      this.scene.add(m);
      for (const p of pts) {
        const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.1, 6), post);
        pm.position.set(p.x, 0.55, p.z);
        pm.castShadow = true;
        this.scene.add(pm);
      }
    }
  }

  buildTiles() {
    const hex = new THREE.CylinderGeometry(1.08, 1.2, 0.42, 6);
    hex.translate(0, 0.21, 0);
    const topGeo = new THREE.CircleGeometry(0.86, 24);
    topGeo.rotateX(-Math.PI / 2);
    const mats = {};
    const st = stoneTextures(1);
    for (const [k, c] of Object.entries(KIND_COLORS)) mats[k] = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.25), map: st.map, normalMap: st.normalMap, roughness: 0.85 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#c9d4da', map: st.map, normalMap: st.normalMap, roughness: 0.5 });

    for (const n of this.board.nodes) {
      const g = new THREE.Group();
      g.position.set(n.x, 0, n.z);
      g.rotation.y = -n.heading + Math.PI / 6;
      const mat = n.zone === 'river' && n.kind === 'plain' ? stoneMat : mats[n.kind] || mats.plain;
      const body = new THREE.Mesh(hex, mat);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      let emoji = null;
      if (n.kind === 'chest') emoji = '🎁';
      else if (n.kind === 'item') emoji = ITEM_EMOJI[n.item];
      else if (n.kind === 'portal') emoji = '🌀';
      else if (n.kind === 'checkpoint') emoji = '💎';
      else if (n.kind === 'fork') emoji = '🪧';
      else if (n.kind === 'hazard') emoji = this.data.hazards[n.hazard].emoji;
      else if (n.kind === 'start') emoji = '✨';
      else if (n.kind === 'finish') emoji = '🏰';
      const label = n.branch === 'main' ? n.label : n.label;
      const top = new THREE.Mesh(topGeo, new THREE.MeshBasicMaterial({
        map: labelTexture(label, { emoji, fg: n.kind === 'hazard' ? '#7a1010' : '#4a3520' }),
        transparent: true,
        depthWrite: false,
      }));
      top.position.y = TILE_Y + 0.01;
      top.rotation.y = -g.rotation.y; // numbers read north-up, like a map
      g.add(top);
      this.scene.add(g);
      this.tileObjects.set(n.id, g);

      if (n.kind === 'hazard') this.addHazard(n);
      if (n.kind === 'portal') this.addPortal(n);
      if (n.kind === 'checkpoint') this.addCrystal(n);
      if (n.kind === 'chest') this.addChest(n);
      if (n.kind === 'item') this.addTileItem(n);
      if (n.kind === 'fork') this.addSignpost(n);

      // Map-view numbers (bigger, always facing up)
      if (n.branch === 'main' ? n.index % 5 === 0 || n.kind !== 'plain' : true) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(n.label, { bg: '#fffaf0', fg: '#222' }), depthTest: false }));
        s.scale.setScalar(2.2);
        s.position.set(n.x, 3, n.z);
        s.renderOrder = 5;
        s.visible = false;
        this.scene.add(s);
        this.mapOnly.push(s);
      }
    }
  }

  // Each animal lives in a little scene beside its tile and attacks from there.
  addHazard(n) {
    const h = this.data.hazards[n.hazard];
    const tile = this.tilePos(n.id);
    // pick the side of the road with more free space
    let best = null;
    for (const side of [1, -1]) {
      for (const dist of [3.4, 3.0, 2.6]) {
        const a = n.heading + side * Math.PI / 2;
        const x = n.x + Math.cos(a) * dist, z = n.z + Math.sin(a) * dist;
        let clear = Infinity;
        for (const m of this.board.nodes) if (m !== n) clear = Math.min(clear, Math.hypot(m.x - x, m.z - z));
        if (!best || clear > best.clear) best = { x, z, clear, a };
      }
    }
    this.reserved.push([best.x, best.z, 3.2]);
    const spot = new THREE.Vector3(best.x, 0, best.z);
    const face = Math.atan2(tile.x - spot.x, tile.z - spot.z);
    const scene = new THREE.Group();
    scene.position.copy(spot);
    this.scene.add(scene);
    let creature;
    const kind = n.hazard;
    if (kind === 'crocodile') {
      // a pond with reeds and lily pads
      const shore = new THREE.Mesh(new THREE.CircleGeometry(2.2, 28), new THREE.MeshStandardMaterial({ color: '#5e4a30', roughness: 1 }));
      shore.rotation.x = -Math.PI / 2; shore.position.y = 0.03; scene.add(shore);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(1.9, 28), this.waterMat);
      pond.rotation.x = -Math.PI / 2; pond.position.y = 0.09; scene.add(pond);
      const reed = new THREE.MeshStandardMaterial({ color: '#6a8a3a', roughness: 0.9 });
      for (let i = 0; i < 16; i++) {
        const a = this.rand() * Math.PI * 2, r = 1.7 + this.rand() * 0.5;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.9 + this.rand() * 0.7, 4), reed);
        m.position.set(Math.cos(a) * r, 0.5, Math.sin(a) * r); m.rotation.z = (this.rand() - 0.5) * 0.3; scene.add(m);
      }
      const pad = new THREE.MeshStandardMaterial({ color: '#3f7a35', roughness: 0.6, side: THREE.DoubleSide });
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.22, 10, 0.3, Math.PI * 1.8), pad);
        m.rotation.x = -Math.PI / 2; m.position.set((this.rand() - 0.5) * 2.4, 0.1, (this.rand() - 0.5) * 2.4); scene.add(m);
      }
      creature = makeCroc();
      creature.root.position.set(spot.x, -0.05, spot.z);
    } else if (kind === 'snake') {
      const rock = rockMaterial('#8d8880');
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(displacedRockGeometry(0.4 + this.rand() * 0.5, 3), rock);
        const a = i * 1.3;
        m.position.set(Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9); m.scale.y = 0.6; m.castShadow = true; scene.add(m);
      }
      creature = makeSnake();
      creature.root.position.set(spot.x, 0, spot.z);
    } else if (kind === 'lion') {
      const ledge = new THREE.Mesh(displacedRockGeometry(1.5, 4), rockMaterial('#b5a48a', 0.35));
      ledge.scale.set(1.2, 0.45, 1); ledge.position.y = 0.3; ledge.castShadow = true; ledge.receiveShadow = true; scene.add(ledge);
      creature = makeCat('lion');
      creature.root.position.set(spot.x, 0.75, spot.z);
    } else if (kind === 'panther' || kind === 'bobcat') {
      // hiding in a bush (panther) or tall grass and a log (bobcat)
      const bush = new THREE.Mesh(bushGeometry(n.x), leafMaterial('#3f7a32'));
      bush.scale.setScalar(kind === 'panther' ? 1.6 : 1.1);
      bush.position.set(-Math.sin(face) * 0.9, 0, -Math.cos(face) * 0.9);
      bush.castShadow = true; scene.add(bush);
      if (kind === 'bobcat') {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 2.2, 10), barkMaterial());
        log.rotation.z = Math.PI / 2; log.rotation.y = face; log.position.set(Math.cos(face) * 0.6, 0.3, -Math.sin(face) * 0.6); log.castShadow = true; scene.add(log);
      }
      creature = makeCat(kind);
      creature.root.position.set(spot.x, 0, spot.z);
    } else if (kind === 'spider') {
      // two dead trees with a web between them; the spider hangs over the road
      const bark = new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 1 });
      const across = new THREE.Vector3(Math.cos(face), 0, -Math.sin(face));
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 4.2, 7), bark);
        t.position.copy(across).multiplyScalar(s * 1.6).setY(2.1); t.rotation.z = s * 0.1; t.castShadow = true; scene.add(t);
      }
      const web = new THREE.Group();
      const silk = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 });
      for (let r = 1; r <= 4; r++) {
        const pts = [];
        for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, 0)); }
        web.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), silk));
      }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; web.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0)]), silk)); }
      web.position.y = 2.6; web.rotation.y = face + Math.PI / 2; scene.add(web);
      creature = makeSpider();
      const over = spot.clone().lerp(tile, 0.55);
      creature.root.position.set(over.x, 0.4, over.z);
    }
    creature.root.rotation.y = face;
    if (creature.home) creature.home.copy(creature.root.position);
    this.scene.add(creature.root);
    this.creatures.push(creature);
    this.hazardScenes.set(n.id, { creature, tile, spot, kind: n.hazard });
    // sword badge so players can see what it takes
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(`${h.swords}🗡️`, { bg: 'rgba(40,20,20,0.85)', fg: '#ffe0e0' }), depthTest: true }));
    badge.scale.setScalar(1.1);
    badge.position.set(spot.x, { spider: 4.6, lion: 4.1, crocodile: 3.3, panther: 3.3 }[kind] || 3.0, spot.z);
    this.scene.add(badge);
    this.spin.push({ obj: badge, bob: 0.12, base: badge.position.y, phase: n.x });
    // red warning ring on the tile
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: '#ff4d4d' }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(n.x, TILE_Y + 0.04, n.z);
    this.scene.add(ring);
  }

  addPortal(n) {
    const g = new THREE.Group();
    g.position.set(n.x, TILE_Y, n.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.13, 12, 40), new THREE.MeshStandardMaterial({ color: '#b07cff', emissive: '#8a3dff', emissiveIntensity: 10 }));
    ring.position.y = 1.3;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.92, 32), new THREE.MeshBasicMaterial({ map: emojiTexture('🌀', 128), transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    disc.position.y = 1.3;
    g.add(ring, disc);
    g.rotation.y = -n.heading + Math.PI / 2;
    this.scene.add(g);
    this.spin.push({ obj: disc, rotZ: 2.5 });
  }

  addCrystal(n) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: '#7ff0ff', emissive: '#28c8ff', emissiveIntensity: 7, roughness: 0.2 }));
    c.position.set(n.x, 2.0, n.z);
    c.castShadow = true;
    this.scene.add(c);
    this.spin.push({ obj: c, rotY: 1.2, bob: 0.2, base: 2.0, phase: n.z });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#7ff0ff', transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    beam.position.set(n.x, TILE_Y + 0.08, n.z);
    this.scene.add(beam);
  }

  addChest(n) {
    const g = makeChest();
    const side = 0.55;
    g.position.set(n.x + Math.cos(n.heading + Math.PI / 2) * side, TILE_Y, n.z + Math.sin(n.heading + Math.PI / 2) * side);
    g.rotation.y = -n.heading;
    g.scale.setScalar(0.85);
    this.scene.add(g);
    (this.chests ||= new Map()).set(n.id, g);
  }

  // a painted item floating and turning above its tile, so kids can see what they will get
  addTileItem(n) {
    const g = new THREE.Group();
    const it = makeItem(n.item, 'fire');
    it.scale.setScalar(1.05);
    g.add(it);
    // a soft magic glow behind the item and a glowing ring on the tile, so it reads from far away
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: ITEM_GLOW[n.item] || '#ffe9a8', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(1.8);
    halo.position.y = 0.25;
    g.add(halo);
    (this.tileItems ||= []).push({ g, model: it, type: n.item });
    g.position.set(n.x, TILE_Y + 1.25, n.z);
    this.scene.add(g);
    this.spin.push({ obj: g, rotY: 1.2, bob: 0.18, base: g.position.y, phase: n.x });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40), new THREE.MeshBasicMaterial({ color: ITEM_GLOW[n.item] || '#ffe9a8', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(n.x, TILE_Y + 0.06, n.z);
    this.scene.add(ring);
    this.spin.push({ obj: ring, rotZ: 0.8 });
  }

  // chest or road pickup: the lid pops open and the item rises out, spinning and sparkling
  async popItem(nodeId, info) {
    const p = this.tilePos(nodeId);
    const chest = this.chests && this.chests.get(nodeId);
    const from = chest ? chest.position.clone().setY(TILE_Y + 0.4) : p.clone().setY(TILE_Y + 2.4);
    const art = this.story && this.artTex ? this.artTex : {};
    const spr = chest && chest.userData.sprite && chest.userData.sprite.visible ? chest.userData.sprite : null;
    if (spr && art['item-chest-open']) spr.material.map = art['item-chest-open'];
    else if (chest) this.tween(0.35, (k) => { chest.userData.hinge.rotation.x = -k * 1.9; });
    if (!info || !info.item) { if (spr) setTimeout(() => { spr.material.map = art['item-chest']; }, 1500); return; }
    const pic = art[itemKey(info.item, info.kind)];
    const it = pic ? new THREE.Group().add(billboard(pic, 1.1)) : makeItem(info.item, info.kind);
    const light = new THREE.PointLight('#ffe9a8', 6, 4);
    it.add(light);
    this.scene.add(it);
    await this.tween(0.9, (k) => {
      it.position.copy(from).setY(from.y + k * 1.6);
      it.rotation.y = k * Math.PI * 4;
      it.scale.setScalar(0.3 + k * 0.9);
    });
    await new Promise((r) => setTimeout(r, 700));
    await this.tween(0.35, (k) => { it.scale.setScalar(1.2 * (1 - k) + 0.01); });
    this.scene.remove(it);
    if (spr) spr.material.map = art['item-chest'];
    else if (chest) this.tween(0.4, (k) => { chest.userData.hinge.rotation.x = -1.9 * (1 - k); });
  }

  addSignpost(n) {
    const f = this.data.board.forks.find((x) => x.id === n.fork);
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#7a4a26' });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8), wood);
    post.position.y = 1.3;
    post.castShadow = true;
    g.add(post);
    const mk = (text, y, flip, color) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.6), new THREE.MeshStandardMaterial({ map: textBoard(text, 320, 96, color), side: THREE.DoubleSide }));
      m.position.set(flip ? -0.9 : 0.9, y, 0);
      m.castShadow = true;
      g.add(m);
    };
    mk('Main Road', 2.2, false, '#7a4a26');
    mk(`${f.name} ⚡`, 1.6, true, '#8b2e5a');
    const side = 1.6;
    g.position.set(n.x + Math.cos(n.heading - Math.PI / 2) * side, 0, n.z + Math.sin(n.heading - Math.PI / 2) * side);
    g.rotation.y = -n.heading;
    this.scene.add(g);
  }

  buildLandmarks() {
    // Start gate
    const s = this.board.byId.get(this.board.startId);
    const gate = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#f4e9ff', roughness: 0.6 });
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 3.4, 10), stone);
      p.position.set(0, 1.7, side * 1.9);
      p.castShadow = true;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshStandardMaterial({ color: '#ff9ec4', emissive: '#ff5c8a', emissiveIntensity: 7 }));
      orb.position.set(0, 3.6, side * 1.9);
      gate.add(p, orb);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.18, 10, 32, Math.PI), new THREE.MeshStandardMaterial({ color: '#ffd36e', metalness: 0.5, roughness: 0.3 }));
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 3.4;
    gate.add(arch);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.7), new THREE.MeshStandardMaterial({ map: textBoard("Rose's Magic World", 512, 96, '#ff5c8a'), side: THREE.DoubleSide }));
    sign.rotation.y = -Math.PI / 2;
    sign.position.y = 4.4;
    gate.add(sign);
    gate.position.set(s.x - 0.2, 0, s.z);
    gate.rotation.y = -s.heading;
    this.scene.add(gate);
    this.startGate = gate;

    // Rose's Castle at the finish
    const f = this.board.byId.get(this.board.finishId);
    const castle = new THREE.Group();
    const wall = new THREE.MeshStandardMaterial({ color: '#fde7f1', roughness: 0.7 });
    const roof = new THREE.MeshStandardMaterial({ color: '#ff5c8a', roughness: 0.5 });
    const keep = new THREE.Mesh(new THREE.BoxGeometry(5, 5.5, 5), wall);
    keep.position.y = 2.75;
    castle.add(keep);
    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 3.5, 4), roof);
    keepRoof.position.y = 7.25;
    keepRoof.rotation.y = Math.PI / 4;
    castle.add(keepRoof);
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 7, 14), wall);
      t.position.set(dx, 3.5, dz);
      const r = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.6, 14), roof);
      r.position.set(dx, 8.3, dz);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshStandardMaterial({ color: '#ffbf3c', side: THREE.DoubleSide }));
      flag.position.set(dx + 0.45, 9.9, dz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2), roof);
      pole.position.set(dx, 9.9, dz);
      castle.add(t, r, flag, pole);
      this.spin.push({ obj: flag, wave: true, phase: dx + dz });
    }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshStandardMaterial({ color: '#7a4a26' }));
    door.position.set(0, 1.2, 2.51);
    castle.add(door);
    castle.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // put the castle just past the last tile, door facing the road
    const dirX = Math.cos(f.heading), dirZ = Math.sin(f.heading);
    castle.position.set(f.x + dirX * 5.2, 0, f.z + dirZ * 5.2);
    castle.rotation.y = Math.atan2(-dirX, -dirZ);
    this.scene.add(castle);
  }

  // keep decorations away from tiles, roads and rivers
  freeSpot(x, z, clearance) {
    for (const [rx, rz, rr] of this.reserved) if ((rx - x) ** 2 + (rz - z) ** 2 < (rr + clearance * 0.4) ** 2) return false;
    for (const n of this.board.nodes) {
      const c = n.zone === 'river' ? clearance + 3.2 : clearance;
      if ((n.x - x) ** 2 + (n.z - z) ** 2 < c * c) return false;
    }
    const f = this.board.byId.get(this.board.finishId);
    if (Math.hypot(f.x + Math.cos(f.heading) * 5.2 - x, f.z + Math.sin(f.heading) * 5.2 - z) < 7) return false;
    return true;
  }

  insideIsland(x, z, margin = 4) {
    const dx = x - this.center.x, dz = z - this.center.z;
    const a = Math.atan2(dz / 0.95, dx);
    const R = this.radius + 8;
    const r = R * (1 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 7 + 2) + 0.03 * Math.sin(a * 13));
    return Math.hypot(dx, dz / 0.95) < r - margin;
  }

  scatter(count, clearance, margin, fn) {
    let placed = 0, guard = 0;
    const R = this.radius + 10;
    while (placed < count && guard++ < count * 40) {
      const x = this.center.x + (this.rand() * 2 - 1) * R;
      const z = this.center.z + (this.rand() * 2 - 1) * R;
      if (!this.insideIsland(x, z, margin) || !this.freeSpot(x, z, clearance)) continue;
      fn(x, z, placed++);
    }
    return placed;
  }

  buildDecor() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const bark = barkMaterial();
    // leafy trees
    const tg = treeGeometries();
    const N = 120;
    const trunks = new THREE.InstancedMesh(tg.trunk, bark, N);
    const crowns = new THREE.InstancedMesh(tg.leaves, addWind(leafMaterial('#ffffff'), 0.18, 6), N);
    const greens = ['#3a6e2a', '#476f2c', '#2f6230', '#557d34', '#b8739a', '#5e7f32'];
    const n1 = this.scatter(N, 4.2, 4, (x, z, i) => {
      const s = 0.8 + this.rand() * 0.6;
      q.setFromAxisAngle(up, this.rand() * Math.PI * 2);
      m.compose(p.set(x, 0, z), q, sc.set(s, s * (0.9 + this.rand() * 0.3), s));
      trunks.setMatrixAt(i, m); crowns.setMatrixAt(i, m);
      crowns.setColorAt(i, col.set(greens[Math.floor(this.rand() * greens.length)]));
    });
    // pines
    const pg = pineGeometries();
    const P = 90;
    const pTrunks = new THREE.InstancedMesh(pg.trunk, bark, P);
    const pLeaves = new THREE.InstancedMesh(pg.leaves, addWind(leafMaterial('#ffffff'), 0.12, 7), P);
    const n2 = this.scatter(P, 3.8, 3, (x, z, i) => {
      const s = 0.8 + this.rand() * 0.7;
      q.setFromAxisAngle(up, this.rand() * Math.PI * 2);
      m.compose(p.set(x, 0, z), q, sc.set(s, s * (1 + this.rand() * 0.4), s));
      pTrunks.setMatrixAt(i, m); pLeaves.setMatrixAt(i, m);
      pLeaves.setColorAt(i, col.set(['#2b5a32', '#336640', '#284f30'][i % 3]));
    });
    for (const [im, n] of [[trunks, n1], [crowns, n1], [pTrunks, n2], [pLeaves, n2]]) { im.count = n; im.castShadow = true; im.receiveShadow = true; this.scene.add(im); }

    // bushes
    const B = 70;
    const bushes = new THREE.InstancedMesh(bushGeometry(3), addWind(leafMaterial('#ffffff'), 0.05, 1.2), B);
    const n3 = this.scatter(B, 2.4, 2, (x, z, i) => {
      const s = 0.5 + this.rand() * 0.6;
      q.setFromAxisAngle(up, this.rand() * Math.PI * 2);
      m.compose(p.set(x, 0, z), q, sc.set(s, s * 0.8, s));
      bushes.setMatrixAt(i, m);
      bushes.setColorAt(i, col.set(['#355f28', '#2c5226', '#41692e'][i % 3]));
    });
    bushes.count = n3; bushes.castShadow = true; this.scene.add(bushes);

    // rocks
    const rockGeo = displacedRockGeometry(0.6, 3);
    const rocks = new THREE.InstancedMesh(rockGeo, rockMaterial('#a39d94'), 70);
    const rn = this.scatter(70, 2, 2, (x, z, i) => {
      const s = 0.4 + this.rand() * 1.4;
      q.setFromEuler(new THREE.Euler(this.rand(), this.rand() * 3, this.rand()));
      m.compose(p.set(x, 0.05, z), q, sc.set(s, s * 0.6, s));
      rocks.setMatrixAt(i, m);
    });
    rocks.count = rn; rocks.castShadow = true; rocks.receiveShadow = true;
    this.scene.add(rocks);

    // grass tufts everywhere (crossed blades)
    const blade = [];
    for (let k = 0; k < 5; k++) {
      const g = new THREE.PlaneGeometry(0.06, 0.45, 1, 2);
      g.translate(0, 0.22, 0);
      const bp = g.attributes.position;
      for (let i = 0; i < bp.count; i++) if (bp.getY(i) > 0.4) bp.setX(i, bp.getX(i) * 0.1 + 0.06 * Math.sin(k * 2));
      g.rotateZ((k - 2) * 0.22);
      g.rotateY(k * 1.25);
      blade.push(g);
    }
    const tuftGeo = mergeGeos(blade);
    tuftGeo.computeVertexNormals();
    const G = 2600;
    const tufts = new THREE.InstancedMesh(tuftGeo, addWind(new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 1 }), 0.09, 0.45), G);
    const gn = this.scatter(G, 1.35, 1, (x, z, i) => {
      const s = 0.7 + this.rand() * 0.9;
      q.setFromAxisAngle(up, this.rand() * 6.28);
      m.compose(p.set(x, 0, z), q, sc.set(s, s, s));
      tufts.setMatrixAt(i, m);
      tufts.setColorAt(i, col.setHSL(0.25 + this.rand() * 0.05, 0.55, 0.2 + this.rand() * 0.1));
    });
    tufts.count = gn;
    this.scene.add(tufts);

    // flowers
    const flowerGeo = new THREE.SphereGeometry(0.1, 6, 4);
    const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), 300);
    const fp = ['#ff7fb0', '#ffd34d', '#ffffff', '#b58cff', '#ff9a5c'];
    const fn = this.scatter(300, 1.4, 2, (x, z, i) => {
      m.compose(p.set(x, 0.3, z), q.identity(), sc.set(1, 1, 1));
      flowers.setMatrixAt(i, m);
      flowers.setColorAt(i, col.set(fp[Math.floor(this.rand() * fp.length)]));
    });
    flowers.count = fn;
    this.scene.add(flowers);

    // glowing magic mushrooms
    const capGeo = new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); capGeo.translate(0, 0.55, 0);
    const stemGeo = new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8); stemGeo.translate(0, 0.3, 0);
    const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: '#b56cff', emissive: '#7a2cff', emissiveIntensity: 6, roughness: 0.4 }), 30);
    const stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshStandardMaterial({ color: '#fff4e0' }), 30);
    const mn = this.scatter(30, 1.8, 3, (x, z, i) => {
      const s = 0.5 + this.rand() * 0.9;
      m.compose(p.set(x, 0, z), q.identity(), sc.set(s, s, s));
      caps.setMatrixAt(i, m); stems.setMatrixAt(i, m);
    });
    caps.count = stems.count = mn;
    this.scene.add(caps, stems);
  }

  // ---------- weather ----------
  buildWeather() {
    const count = 2500;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() * 2 - 1) * 60;
      pos[i * 3 + 1] = Math.random() * 40;
      pos[i * 3 + 2] = (Math.random() * 2 - 1) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#cfe6ff', size: 0.22, transparent: true, opacity: 0.75, depthWrite: false }));
    this.rain.visible = false;
    this.rain.position.copy(this.center);
    this.scene.add(this.rain);
    this.rainAmount = 0;
    this.rainTarget = 0;

    // river fog: soft white sheets over each river
    this.fogSheets = [];
    const fogTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); return t;
    })();
    for (const n of this.board.nodes) {
      if (n.zone !== 'river') continue;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTex, transparent: true, opacity: 0, depthWrite: false }));
      s.scale.set(9, 4, 1);
      s.position.set(n.x, 1.4, n.z);
      this.scene.add(s);
      this.fogSheets.push(s);
    }
    this.fogAmount = 0;
    this.fogTarget = 0;
  }

  // A dragon circling the island, breathing fire now and then, and floating lanterns.
  buildSkyLife() {
    this.dragon = makeDragon();
    this.dragon.root.scale.setScalar(1.6);
    this.scene.add(this.dragon.root);
    this.dragonT = 0;
    this.nextBreath = 6;
    // fire particles
    const N = 260;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
    this.fire = { pts: new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, map: softDot(), vertexColors: true, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })), vel: new Float32Array(N * 3), life: new Float32Array(N), next: 0, N };
    this.fire.pts.frustumCulled = false;
    this.scene.add(this.fire.pts);
    // floating paper lanterns
    const lantern = new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ff9d2e', emissiveIntensity: 8, roughness: 0.6 });
    const lg = new THREE.CylinderGeometry(0.22, 0.18, 0.45, 10);
    this.lanterns = [];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(lg, lantern);
      const a = this.rand() * Math.PI * 2, r = this.rand() * this.radius * 0.9;
      m.userData = { x: this.center.x + Math.cos(a) * r, z: this.center.z + Math.sin(a) * r, y: 7 + this.rand() * 9, ph: this.rand() * 10 };
      this.scene.add(m);
      this.lanterns.push(m);
    }
  }

  updateSkyLife(dt) {
    const d = this.dragon;
    if (!d) return;
    this.dragonT += dt * 0.07;
    const t = this.dragonT;
    const R = this.radius * 0.85;
    // a wide figure-of-eight over the island
    const pos = (u) => new THREE.Vector3(this.center.x + Math.sin(u) * R, 22 + Math.sin(u * 2) * 5, this.center.z + Math.sin(u * 2) * R * 0.55);
    const p = pos(t), q = pos(t + 0.01);
    const vel = q.clone().sub(p);
    d.root.position.copy(p);
    const yaw = Math.atan2(vel.x, vel.z);
    const prevYaw = d.root.rotation.y;
    let dy = yaw - prevYaw; dy = ((dy + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    d.root.rotation.order = 'YXZ';
    d.root.rotation.y = yaw;
    d.root.rotation.z = THREE.MathUtils.clamp(-dy * 25, -0.6, 0.6);
    d.root.rotation.x = -vel.y * 20;
    d.update(dt, this.time);
    this.nextBreath -= dt;
    if (this.nextBreath <= 0) { d.breathe(); this.nextBreath = 14 + this.rand() * 10; }
    // fire particles
    const f = this.fire;
    const P = f.pts.geometry.attributes.position, C = f.pts.geometry.attributes.color;
    if (d.breathing) {
      const mouth = new THREE.Vector3(0, -0.05, 1.1);
      d.head.localToWorld(mouth);
      const dir = new THREE.Vector3(0, -0.35, 1).applyQuaternion(d.head.getWorldQuaternion(new THREE.Quaternion())).normalize();
      for (let k = 0; k < 6; k++) {
        const i = f.next; f.next = (f.next + 1) % f.N;
        P.setXYZ(i, mouth.x, mouth.y, mouth.z);
        const sp = 14 + Math.random() * 6;
        f.vel[i * 3] = dir.x * sp + (Math.random() - 0.5) * 3;
        f.vel[i * 3 + 1] = dir.y * sp + (Math.random() - 0.5) * 3;
        f.vel[i * 3 + 2] = dir.z * sp + (Math.random() - 0.5) * 3;
        f.life[i] = 1;
      }
    }
    for (let i = 0; i < f.N; i++) {
      if (f.life[i] <= 0) { C.setXYZ(i, 0, 0, 0); continue; }
      f.life[i] -= dt * 1.4;
      P.setXYZ(i, P.getX(i) + f.vel[i * 3] * dt, P.getY(i) + f.vel[i * 3 + 1] * dt + dt * 2, P.getZ(i) + f.vel[i * 3 + 2] * dt);
      const l = Math.max(0, f.life[i]);
      C.setXYZ(i, 0.9 * l, 0.42 * l * l, 0.06 * l * l * l);
    }
    P.needsUpdate = true; C.needsUpdate = true;
    for (const m of this.lanterns) {
      const u = m.userData;
      m.position.set(u.x + Math.sin(this.time * 0.2 + u.ph) * 1.5, u.y + Math.sin(this.time * 0.6 + u.ph) * 0.6, u.z + Math.cos(this.time * 0.17 + u.ph) * 1.5);
    }
  }

  setWeather(w) {
    this.rainTarget = w.rain > 0 ? 1 : 0;
    this.fogTarget = w.fog > 0 ? 1 : 0;
  }

  // ---------- pieces ----------
  addPiece(player) {
    const holder = new THREE.Group();
    this.scene.add(holder);
    const wizard = makeWizard(player.color, player.idx);
    holder.add(wizard.root);
    const g = wizard.root;
    // shield bubble
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#ffe27a', emissive: '#ffbf3c', emissiveIntensity: 0.4, transparent: true, opacity: 0.18, roughness: 0, clearcoat: 1, depthWrite: false }));
    bubble.position.y = 1.0;
    bubble.visible = false;
    holder.add(bubble);
    // status icon floating above
    const status = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture('💤'), depthTest: false }));
    status.scale.setScalar(0.7);
    status.position.y = 2.75;
    status.visible = false;
    status.renderOrder = 6;
    holder.add(status);
    // name ring on the ground in the player's colour
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32), new THREE.MeshBasicMaterial({ color: player.color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    holder.add(ring);
    // map marker
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(player.name[0], { bg: player.color, fg: '#fff' }), depthTest: false }));
    marker.scale.setScalar(4);
    marker.position.y = 6;
    marker.renderOrder = 10;
    marker.visible = this.mapMode;
    holder.add(marker);
    this.mapOnly.push(marker);

    const piece = { player, holder, model: g, wizard, bubble, status, marker, node: player.node || this.board.startId, hopping: false };
    this.pieces[player.idx] = piece;
    this.placePieces();
    this.updatePieceStatus(player);
    return piece;
  }

  resetPieces() {
    for (const pc of this.pieces) if (pc) {
      this.scene.remove(pc.holder);
      this.mapOnly = this.mapOnly.filter((o) => o !== pc.marker);
    }
    this.pieces = [];
  }

  // Online: snap pieces to where the server says they are.
  syncPieces(game) {
    let moved = false;
    for (const p of game.players) {
      const pc = this.pieces[p.idx];
      if (pc && !pc.hopping && pc.node !== p.node) { pc.node = p.node; moved = true; }
      this.updatePieceStatus(p);
    }
    if (moved) this.placePieces();
  }

  // Spread pieces that share a tile.
  slotOffset(piece) {
    const same = this.pieces.filter((p) => p && p.node === piece.node);
    if (same.length <= 1) return [0, 0];
    const k = same.indexOf(piece);
    const a = (k / same.length) * Math.PI * 2;
    return [Math.cos(a) * 0.55, Math.sin(a) * 0.55];
  }

  placePieces() {
    for (const pc of this.pieces) {
      if (!pc || pc.hopping) continue;
      const n = this.board.byId.get(pc.node);
      const [ox, oz] = this.slotOffset(pc);
      pc.holder.position.set(n.x + ox, TILE_Y, n.z + oz);
      if (n.kind === 'finish') {
        // winners line up in front of the castle door
        const f = n, dx = Math.cos(f.heading), dz = Math.sin(f.heading);
        const k = (pc.player.place || 1) - 2.5;
        pc.holder.position.set(f.x + dx * 2.2 - dz * k * 0.9, 0, f.z + dz * 2.2 + dx * k * 0.9);
        pc.model.rotation.y = Math.atan2(-dx, -dz);
      } else {
        pc.model.rotation.y = -n.heading + Math.PI / 2;
      }
    }
  }

  updatePieceStatus(p) {
    const pc = this.pieces[p.idx];
    if (!pc) return;
    pc.bubble.visible = p.shieldSteps > 0;
    pc.wizard.setItems(p);
    const icon = p.status ? { burned: '🔥', asleep: '💤', sneezing: '🌶️', tripped: '🪤' }[p.status.type]
      : p.slowed ? '🐌' : null;
    pc.status.visible = !!icon;
    if (icon) pc.status.material.map = emojiTexture(icon);
  }

  celebrate(idx) { const pc = this.pieces[idx]; if (pc) pc.wizard.play('cheer'); }

  duel(a, d) {
    const A = this.pieces[a], D = this.pieces[d];
    if (!A || !D) return;
    for (const [x, y] of [[A, D], [D, A]]) {
      const dir = y.holder.position.clone().sub(x.holder.position);
      x.model.rotation.y = Math.atan2(dir.x, dir.z);
      x.wizard.play('cast');
    }
    const mid = A.holder.position.clone().lerp(D.holder.position, 0.5);
    this.burst(mid, '#9be7ff', 50, 7);
  }

  tween(dur, update) {
    return new Promise((resolve) => this.tweens.push({ dur, t: 0, update, resolve }));
  }

  async hop(idx, fromId, toId, dur = 0.26) {
    const pc = this.pieces[idx];
    const a = pc.holder.position.clone();
    pc.hopping = true;
    pc.node = toId;
    const b = this.tilePos(toId);
    const [ox, oz] = this.slotOffset(pc);
    b.x += ox; b.z += oz;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    pc.model.rotation.y = yaw;
    await this.tween(dur, (k) => {
      pc.holder.position.lerpVectors(a, b, k);
      pc.holder.position.y = TILE_Y + Math.sin(k * Math.PI) * 0.9;
    });
    pc.hopping = false;
    this.placePieces();
  }

  async flyTo(idx, toId, kind) {
    const pc = this.pieces[idx];
    const a = pc.holder.position.clone();
    pc.hopping = true;
    pc.node = toId;
    const b = this.tilePos(toId);
    const [ox, oz] = this.slotOffset(pc);
    b.x += ox; b.z += oz;
    const dist = a.distanceTo(b);
    const height = kind === 'portal' ? 0 : Math.min(14, 3 + dist * 0.25);
    const dur = kind === 'portal' ? 0.9 : Math.min(1.8, 0.6 + dist * 0.03);
    if (kind === 'portal') this.burst(a, '#b07cff', 30);
    await this.tween(dur, (k) => {
      if (kind === 'portal') {
        const s = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2;
        pc.holder.scale.setScalar(Math.max(0.01, s));
        pc.holder.position.copy(k < 0.5 ? a : b);
        pc.model.rotation.y += 0.4;
      } else {
        pc.holder.position.lerpVectors(a, b, k);
        pc.holder.position.y = TILE_Y + Math.sin(k * Math.PI) * height;
        if (kind === 'knockback') pc.model.rotation.x = k * Math.PI * 4;
      }
    });
    pc.holder.scale.setScalar(1);
    pc.model.rotation.x = 0;
    pc.hopping = false;
    if (kind === 'portal') this.burst(b, '#b07cff', 30);
    this.placePieces();
  }

  // ---------- wildlife and traps ----------
  syncWildlife(game) {
    for (const w of game.wildlife) {
      let o = this.wildlifeObjs.get(w.id);
      const n = this.board.byId.get(w.patrol[w.i]);
      const side = n.heading + Math.PI / 2;
      const target = new THREE.Vector3(n.x + Math.cos(side) * 1.6, w.kind === 'crocodile' ? -0.02 : 0, n.z + Math.sin(side) * 1.6);
      if (!o) {
        const c = w.kind === 'crocodile' ? makeCroc() : makeCat('jaguar');
        c.root.position.copy(target);
        this.scene.add(c.root);
        // warning ring showing the slow zone
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.4, 40), new THREE.MeshBasicMaterial({ color: '#ffae00', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2;
        this.scene.add(ring);
        o = { c, ring, target: target.clone(), moving: false, kind: w.kind };
        this.wildlifeObjs.set(w.id, o);
      }
      o.target.copy(target);
      const show = w.clearedUntil <= game.round;
      o.c.root.visible = show;
      o.ring.visible = show;
    }
  }

  syncTraps(game) {
    for (const [id, t] of this.trapObjs) {
      if (!game.traps.has(id) && !t.snapping) { this.scene.remove(t.root); this.trapObjs.delete(id); }
    }
    for (const [id, owner] of game.traps) {
      if (this.trapObjs.has(id)) continue;
      const t = makeTrap(game.players[owner].color);
      const n = this.board.byId.get(id);
      t.root.position.set(n.x + Math.cos(n.heading) * 0.55, TILE_Y, n.z + Math.sin(n.heading) * 0.55);
      this.scene.add(t.root);
      this.trapObjs.set(id, t);
    }
  }

  // ---------- effects ----------
  burst(pos, color, count = 24, speed = 4) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3), v = [];
    for (let i = 0; i < count; i++) {
      p[i * 3] = pos.x; p[i * 3 + 1] = pos.y + 0.8; p[i * 3 + 2] = pos.z;
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.3;
      v.push(new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) * 1.3, Math.sin(a) * Math.cos(e)).multiplyScalar(speed * (0.5 + Math.random())));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.35, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.tween(1.0, (k) => {
      const arr = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        arr[i * 3] += v[i].x * 0.016; arr[i * 3 + 1] += v[i].y * 0.016; arr[i * 3 + 2] += v[i].z * 0.016;
        v[i].y -= 0.15;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 1 - k;
    }).then(() => { this.scene.remove(pts); geo.dispose(); mat.dispose(); });
  }

  floatEmoji(pos, emoji, rise = 2.5) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthTest: false }));
    s.renderOrder = 8;
    s.scale.setScalar(1.6);
    this.scene.add(s);
    this.tween(1.2, (k) => {
      s.position.set(pos.x, pos.y + 1.6 + k * rise, pos.z);
      s.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    }).then(() => this.scene.remove(s));
  }

  // Big floating text above something, e.g. "💤 Teal: asleep for 2 turns".
  textSprite(text, { bg = 'rgba(30,18,50,0.88)', fg = '#fff6dc', h = 0.9 } = {}) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const font = `bold 56px system-ui, ${EMOJI_FONT}`;
    g.font = font;
    const w = Math.ceil(g.measureText(text).width) + 60;
    c.width = w; c.height = 96;
    if (bg) {
      g.fillStyle = bg;
      g.beginPath(); g.roundRect(4, 4, w - 8, 88, 40); g.fill();
    }
    g.font = font; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, 52);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(h * (w / 96), h, 1);
    sp.renderOrder = 12;
    return sp;
  }

  // Item cinematic: the thrown thing flies to the target, then a funny reaction.
  async itemShow(a, t, info) {
    const A = this.pieces[a], T = this.pieces[t];
    if (!T) return;
    const head = T.holder.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    let start = A ? A.holder.position.clone().add(new THREE.Vector3(0, 2.2, 0)) : head.clone().add(new THREE.Vector3(4, 4, 0));
    if (start.distanceTo(head) > 10) start = head.clone().add(start.clone().sub(head).setLength(10)).setY(head.y + 5);
    if (A) {
      const dir = T.holder.position.clone().sub(A.holder.position);
      if (dir.lengthSq() > 0.01) A.model.rotation.y = Math.atan2(dir.x, dir.z);
      A.wizard.play('cast');
    }
    const potionColor = { fire: '#ff5a1f', sleep: '#6f8bff', pepper: '#ff2244' }[info.kind] || '#ffd54a';
    const proj = new THREE.Group();
    const pic = this.story && this.artTex && this.artTex[itemKey(info.item, info.kind)];
    proj.add(pic ? billboard(pic, 1.0) : makeItem(info.item, info.kind));
    proj.add(new THREE.PointLight(potionColor, 4, 5));
    this.scene.add(proj);
    await this.tween(0.85, (k) => {
      proj.position.lerpVectors(start, head, k);
      proj.position.y += Math.sin(k * Math.PI) * 2.5;
      proj.rotation.z = k * 12;
      proj.rotation.x = k * 5;
    });
    this.scene.remove(proj);

    if (info.blocked) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffd54a', transparent: true, opacity: 0.6, depthWrite: false }));
      dome.position.copy(T.holder.position).add(new THREE.Vector3(0, 1, 0));
      this.scene.add(dome);
      this.burst(head, '#ffd54a', 50, 6);
      this.popText(head, '🛡️ BLOCKED!', '#ffe27a');
      this.tween(1.2, (k) => { dome.scale.setScalar(1 + k * 0.6); dome.material.opacity = 0.6 * (1 - k); }).then(() => this.scene.remove(dome));
    } else if (info.item === 'cane') {
      T.wizard.play('hit');
      this.burst(head, '#fff2a8', 40, 6);
      this.popText(head, '💥 BONK!', '#ffef8a');
      this.orbit(T, '⭐', 5, 2.6);
    } else if (info.kind === 'sleep') {
      T.wizard.play('hit');
      this.burst(head, '#9db7ff', 50, 4);
      this.popText(head, '🥱 Yaaawn…', '#cfdcff');
      for (let i = 0; i < 6; i++) setTimeout(() => this.zzz(T), i * 380);
    } else if (info.kind === 'fire') {
      T.wizard.play('hit');
      this.burst(head, '#ff7a2a', 60, 5);
      this.popText(head, '🔥 HOT HOT HOT!', '#ffb27a');
      this.orbit(T, '🔥', 6, 2.6, 1.0);
      setTimeout(() => T.wizard.play('hit'), 700);
      setTimeout(() => T.wizard.play('hit'), 1400);
    } else if (info.kind === 'pepper') {
      this.burst(head, '#ff3b3b', 40, 5);
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          T.wizard.play('hit');
          this.popText(head.clone().add(new THREE.Vector3((i - 1) * 0.8, i * 0.3, 0)), i < 2 ? 'Ah… ah…' : '🤧 ACHOOO!', '#ffd0d0');
          if (i === 2) this.burst(head, '#b6ff9a', 50, 7);
        }, i * 650);
      }
    }
    // the result in words, above the target
    const label = this.textSprite(info.text);
    label.position.copy(T.holder.position).add(new THREE.Vector3(0, 3.4, 0));
    this.scene.add(label);
    this.tween(3.2, (k) => {
      label.material.opacity = k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15;
      label.position.y = T.holder.position.y + 3.4 + Math.sin(k * 8) * 0.05;
    }).then(() => this.scene.remove(label));
    await new Promise((r) => setTimeout(r, 200));
  }

  popText(pos, text, fg) {
    const s = this.textSprite(text, { bg: 'rgba(0,0,0,0.35)', fg, h: 0.5 });
    this.scene.add(s);
    this.tween(1.4, (k) => {
      s.position.set(pos.x, pos.y + 0.8 + k * 1.6, pos.z);
      const sc = 0.5 * (k < 0.15 ? k / 0.15 * 1.3 : 1.3 - (k - 0.15) * 0.3);
      s.scale.set(sc * (s.material.map.image.width / 96), sc, 1);
      s.material.opacity = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    }).then(() => this.scene.remove(s));
  }

  // emoji circling a wizard's head (dizzy stars, flames)
  orbit(piece, emoji, count, dur, y = 2.3) {
    const sprites = [];
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthTest: false }));
      s.scale.setScalar(0.45); s.renderOrder = 9;
      this.scene.add(s); sprites.push(s);
    }
    this.tween(dur, (k) => {
      sprites.forEach((s, i) => {
        const a = k * Math.PI * 6 + (i / count) * Math.PI * 2;
        s.position.set(piece.holder.position.x + Math.cos(a) * 0.55, piece.holder.position.y + y + Math.sin(a * 2) * 0.08, piece.holder.position.z + Math.sin(a) * 0.55);
        s.material.opacity = k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15;
      });
    }).then(() => sprites.forEach((s) => this.scene.remove(s)));
  }

  zzz(piece) {
    const s = this.textSprite('Z', { bg: null, fg: '#cfe0ff', h: 0.7 });
    this.scene.add(s);
    const x0 = piece.holder.position.x, z0 = piece.holder.position.z, y0 = piece.holder.position.y + 2.1;
    this.tween(1.8, (k) => {
      s.position.set(x0 + Math.sin(k * 6) * 0.3 + k * 0.6, y0 + k * 1.8, z0);
      const sc = 0.4 + k * 0.6;
      s.scale.set(sc * (s.material.map.image.width / 96), sc, 1);
      s.material.opacity = 1 - k;
    }).then(() => this.scene.remove(s));
  }

  fx(type, nodeId, extra) {
    const p = this.tilePos(nodeId);
    switch (type) {
      case 'chest': this.burst(p, '#ffd54a', 30); this.popItem(nodeId, extra); break;
      case 'hazard': {
        const hs = this.hazardScenes.get(nodeId);
        if (hs) hs.creature.play('attack', hs.tile.clone().setY(hs.creature.root.position.y));
        this.floatEmoji(p, '❗');
        break;
      }
      case 'win': {
        const hs = this.hazardScenes.get(nodeId);
        if (hs) setTimeout(() => hs.creature.play('hurt'), 300);
        this.burst(p, '#7dff9a', 30);
        this.floatEmoji(p, '⚔️');
        for (const pc of this.pieces) if (pc && pc.node === nodeId) pc.wizard.play('cast');
        break;
      }
      case 'wildlife': {
        const o = this.wildlifeObjs.get(extra);
        if (o) { o.c.home?.copy(o.c.root.position); o.c.play('attack', p.clone().setY(o.c.root.position.y)); }
        break;
      }
      case 'duel': this.burst(p, '#9be7ff', 40, 6); this.floatEmoji(p, '⚡'); break;
      case 'portal': this.burst(p, '#b07cff', 30); break;
      case 'shield': this.burst(p, '#ffd54a', 26); this.floatEmoji(p, '👑'); break;
      case 'cast': { const pc = this.pieces[extra]; if (pc) pc.wizard.play('cast'); break; }
      case 'hit': { const pc = this.pieces[extra]; if (pc) pc.wizard.play('hit'); break; }
      case 'trap': {
        const t = this.trapObjs.get(nodeId);
        if (t) { t.snapping = true; t.snap(); setTimeout(() => { this.scene.remove(t.root); this.trapObjs.delete(nodeId); }, 1500); }
        this.floatEmoji(p, '🪤');
        break;
      }
      case 'potion': {
        const pk = this.data.potionKinds[extra];
        this.burst(p, extra === 'fire' ? '#ff6a2a' : extra === 'sleep' ? '#9db7ff' : '#ff3b3b', 36);
        this.floatEmoji(p, pk ? pk.emoji : '🧪');
        break;
      }
      default: break;
    }
  }

  setMapMode(on) {
    this.mapMode = on;
    for (const o of this.mapOnly) o.visible = on;
  }

  // ---------- per frame ----------
  update(dt, camera, focus) {
    this.time += dt;
    // the start arch would fill the screen behind a magician on the first tiles: hide it up close
    if (camera && this.startGate && !this.story) {
      const gp = this.startGate.position;
      this.startGate.visible = Math.hypot(camera.position.x - gp.x, camera.position.z - gp.z) > 7 || camera.position.y > 9;
    }
    if (camera) { this.fill.position.copy(camera.position); this.fill.target.position.copy(focus || this.center); }
    const t = this.time;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.update(k < 1 ? (tw.linear ? k : easeInOut(k)) : 1);
      if (k >= 1) { this.tweens.splice(i, 1); tw.resolve(); }
    }
    for (const s of this.spin) {
      if (s.rotY) s.obj.rotation.y += s.rotY * dt;
      if (s.rotZ) s.obj.rotation.z += s.rotZ * dt;
      if (s.bob) s.obj.position.y = s.base + Math.sin(t * 2 + (s.phase || 0)) * s.bob;
      if (s.wave) s.obj.rotation.y = Math.sin(t * 3 + s.phase) * 0.4;
    }
    for (const pc of this.pieces) {
      if (!pc) continue;
      pc.wizard.update(dt, t, pc.hopping);
      pc.bubble.rotation.y += dt;
    }
    for (const c of this.creatures) c.update(dt, t, false);
    // wildlife walk or swim toward their tile
    for (const o of this.wildlifeObjs.values()) {
      const pos = o.c.root.position;
      const d = o.target.clone().sub(pos);
      d.y = 0;
      const dist = d.length();
      const moving = dist > 0.15;
      if (moving) {
        const step = Math.min(dist, dt * 2.2);
        pos.addScaledVector(d.normalize(), step);
        const yaw = Math.atan2(d.x, d.z);
        o.c.root.rotation.y += (((yaw - o.c.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5);
      }
      if (o.c.home && !moving) o.c.home.copy(pos);
      o.c.update(dt, t, moving);
      o.ring.position.set(pos.x, 0.1, pos.z);
      o.ring.material.opacity = 0.25 + Math.sin(t * 3) * 0.1;
    }
    for (const tr of this.trapObjs.values()) tr.update(dt);
    this.updateSkyLife(dt);
    artFrame(this, camera, t);
    this.updateAmbience(dt);

    // weather
    this.rainAmount += (this.rainTarget - this.rainAmount) * Math.min(1, dt * 1.5);
    this.fogAmount += (this.fogTarget - this.fogAmount) * Math.min(1, dt * 1.5);
    this.rain.visible = this.rainAmount > 0.02;
    if (this.rain.visible) {
      const arr = this.rain.geometry.attributes.position.array;
      for (let i = 1; i < arr.length; i += 3) { arr[i] -= dt * 30; if (arr[i] < 0) arr[i] += 40; }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.material.opacity = 0.75 * this.rainAmount;
      if (focus) { this.rain.position.x = focus.x; this.rain.position.z = focus.z; }
    }
    const r = this.rainAmount;
    this.scene.fog.near = (110 - r * 60) * (this.story ? 0.6 : 1);
    this.scene.fog.far = (420 - r * 260) * (this.story ? 0.7 : 1);
    this.scene.fog.color.copy(this.fogBase).lerp(new THREE.Color('#6f7886'), r);
    const night = this.story ? 1 : 0;
    this.sun.intensity = (3.2 - r * 2.2) * (night ? 0.6 : 1);
    this.hemi.intensity = (0.45 + r * 0.3) * (night ? 2.4 : 1);
    this.fill.intensity = night ? 1.6 : 0.9;
    this.scene.environmentIntensity = (0.45 - r * 0.2) * (night ? 0.3 : 1);
    if (night && this.festival.userData.update) this.festival.userData.update(dt, camera);
    this.sky.material.uniforms.turbidity.value = 5 + r * 15;
    this.sky.material.uniforms.rayleigh.value = 1.4 + r * 2;
    for (const s of this.fogSheets) s.material.opacity = this.fogAmount * (0.55 + Math.sin(t + s.position.x) * 0.15);
    // moving ripples
    this.waterNormal.offset.set(t * 0.006, t * 0.004);
    this.riverNormal.offset.set(-t * 0.05, t * 0.03);
  }
}

// Shared clock for wind and shore shaders.
const windTime = { value: 0 };
// Makes a material sway in the wind: higher vertices move more, each instance on its own phase.
function addWind(material, strength = 0.12, height = 1) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 base = vec3(0.0);
          #ifdef USE_INSTANCING
            base = instanceMatrix[3].xyz;
          #endif
          float h = clamp(transformed.y / ${height.toFixed(2)}, 0.0, 1.5);
          float ph = base.x * 0.21 + base.z * 0.17;
          float gust = 0.6 + 0.4 * sin(uWindTime * 0.7 + base.x * 0.03);
          transformed.x += sin(uWindTime * 1.9 + ph) * ${strength.toFixed(3)} * h * h * gust;
          transformed.z += cos(uWindTime * 1.4 + ph * 1.3) * ${(strength * 0.6).toFixed(3)} * h * h * gust;
        }`);
  };
  material.customProgramCacheKey = () => `wind${strength}${height}`;
  return material;
}

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function easeInOut(k) {
  return k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
}
