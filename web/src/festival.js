// The Wizards' Lantern Festival: night scenery for the painted "storybook" style.
// Original, hand-painted-looking props that tell the game's story: wizards racing to Rose's
// castle through a magic fair. Lantern strings, potion stalls, bubbling cauldrons, floating
// spellbooks, star lanterns, benches, drums, wish tubs, bamboo and cobblestone plazas.
// Everything lives in one group that is shown only in the storybook style.
import * as THREE from 'three';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// ---------- painted textures ----------
const stripes = (a, b, n = 8, dir = 'v') => canvasTex(128, 128, (g, w, h) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? b : a;
    if (dir === 'v') g.fillRect((i * w) / n, 0, w / n + 1, h); else g.fillRect(0, (i * h) / n, w, h / n + 1);
  }
});

const cobbles = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#4a4c56'; g.fillRect(0, 0, w, h);
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < h + 40; y += 34) {
    for (let x = (y / 34) % 2 ? -20 : 0; x < w + 40; x += 44) {
      const cx = x + r() * 8, cy = y + r() * 6, rx = 17 + r() * 5, ry = 13 + r() * 4;
      const v = 100 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${v + 4},${v + 2},${v + 8})`;
      g.beginPath(); g.ellipse(cx, cy, rx, ry, r() * 0.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#23242f'; g.lineWidth = 3; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.beginPath(); g.ellipse(cx - 4, cy - 4, rx * 0.5, ry * 0.4, 0, 0, Math.PI * 2); g.fill();
    }
  }
});

const woodTex = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(60,32,16,0.55)'; g.lineWidth = 2;
  for (let y = 6; y < h; y += 14) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y + 4, 80, y - 4, w, y + 2); g.stroke(); }
  g.strokeStyle = '#3a2210'; g.lineWidth = 4; g.strokeRect(1, 1, w - 2, h - 2);
});

const lanternTex = (color) => canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(80,20,10,0.55)'; g.lineWidth = 2;
  for (let y = 14; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = 'rgba(255,255,220,0.35)'; g.fillRect(w * 0.2, 0, w * 0.18, h);
});

// a little painted sign: an emoji and a word, like the hand-lettered signs at a fair
const signTex = (emoji, word, bg) => canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a1a12'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.font = '64px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(emoji, 52, h / 2 + 4);
  g.font = 'bold 38px "Comic Sans MS", "Trebuchet MS", sans-serif'; g.fillStyle = '#2a1a12';
  g.fillText(word, 160, h / 2 + 2);
});

const bookTex = (cover) => canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = cover; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#ffd86a'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#ffd86a'; g.font = '28px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✦', w / 2, h / 2);
});

function std(opts) { return new THREE.MeshStandardMaterial({ roughness: 0.85, ...opts }); }

function starShape(r1 = 0.45, r2 = 0.2) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? r2 : r1, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

export function buildFestival(world) {
  const group = new THREE.Group();
  group.name = 'festival';
  const rand = world.rand;
  const board = world.board;
  const mats = {
    pole: std({ map: stripes('#c8352e', '#f3e4cf', 6, 'h') }),
    rope: std({ color: '#2e241c' }),
    wood: std({ map: woodTex() }),
    darkWood: std({ color: '#4a2e1c' }),
    cap: std({ color: '#2b1d16' }),
    stone: std({ color: '#6c6a70' }),
    awnings: [stripes('#e0603a', '#f6e2c0'), stripes('#3f6fb5', '#f1e6d2'), stripes('#7e4fa6', '#f4dcc8'), stripes('#2f8a6a', '#f3e8cf')].map((t) => std({ map: t, side: THREE.DoubleSide })),
    lanterns: ['#ff8a3a', '#ff5a3a', '#ffc04a'].map((c) => { const t = lanternTex(c); return std({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.5 }); }),
    star: std({ color: '#ffe27a', emissive: '#ffcc33', emissiveIntensity: 2 }),
    water: std({ color: '#3d7fa6', roughness: 0.2 }),
    drumSkin: std({ color: '#efe0c2' }),
    drumBody: std({ color: '#b8322c' }),
    bamboo: std({ map: stripes('#6f9a3e', '#55782f', 10, 'h') }),
    leaf: std({ color: '#5f8f3a', side: THREE.DoubleSide }),
    plaza: std({ map: cobbles(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    cauldron: std({ color: '#2c2a36', roughness: 0.5 }),
    brews: ['#7dff8a', '#c08aff', '#ff7ad1', '#6fe0ff'].map((c) => std({ color: c, emissive: c, emissiveIntensity: 2.5 })),
    page: std({ color: '#f6ecd2', side: THREE.DoubleSide }),
    books: ['#7a2e8c', '#1f5c9e', '#a8332c', '#2f7a4a'].map((c) => std({ map: bookTex(c) })),
  };
  const signs = [['🧪', 'Potions', '#ffd9a8'], ['🗡️', 'Swords', '#cfe3ff'], ['🍬', 'Sweets', '#ffd0e4'], ['🔮', 'Fortunes', '#e3d2ff'], ['🪄', 'Wands', '#d8f5c8'], ['🥾', 'Boots', '#f5e2c0']]
    .map(([e, w, bg]) => std({ map: signTex(e, w, bg) }));
  const ballColors = ['#ff6b8a', '#ffd34a', '#6fd0ff', '#9be27a', '#c79bff', '#ff9a4a'].map((c) => std({ color: c, roughness: 0.4 }));
  const lights = [];
  const bubbles = [];

  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    (parent || group).add(m);
    return m;
  };
  const reserve = (x, z, r) => world.reserved.push([x, z, r]);
  const clear = (x, z, r) => world.insideIsland(x, z, 3) && world.freeSpot(x, z, r)
    && !world.reserved.some(([rx, rz, rr]) => (rx - x) ** 2 + (rz - z) ** 2 < (rr + r) ** 2);

  function paperLantern(parent, x, y, z, mat, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const body = mesh(new THREE.SphereGeometry(0.32 * s, 14, 10), mat, 0, 0, 0, g);
    body.scale.y = 1.25;
    mesh(new THREE.CylinderGeometry(0.17 * s, 0.17 * s, 0.1 * s, 10), mats.cap, 0, 0.42 * s, 0, g);
    mesh(new THREE.CylinderGeometry(0.17 * s, 0.17 * s, 0.1 * s, 10), mats.cap, 0, -0.42 * s, 0, g);
    parent.add(g);
    world.spin.push({ obj: g, wave: true, phase: rand() * 6 });
    return g;
  }

  function starLantern(parent, x, y, z, s = 1) {
    const geo = new THREE.ExtrudeGeometry(starShape(0.45 * s, 0.2 * s), { depth: 0.14 * s, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    geo.center();
    const m = mesh(geo, mats.star, x, y, z, parent);
    world.spin.push({ obj: m, rotY: 0.8 });
    return m;
  }

  // a sagging string of paper lanterns (with a star in the middle) between two striped poles
  const strings = [];
  const _s = new THREE.Vector3(), _c = new THREE.Vector3();
  function lanternLine(a, b) {
    const H = 4.8;
    for (const p of [a, b]) {
      mesh(new THREE.CylinderGeometry(0.12, 0.14, H, 10), mats.pole, p.x, H / 2, p.z);
      starLantern(group, p.x, H + 0.35, p.z, 0.6);
      reserve(p.x, p.z, 1);
    }
    const mid = a.clone().lerp(b, 0.5); mid.y = H - 0.9;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, H - 0.1, a.z), mid, new THREE.Vector3(b.x, H - 0.1, b.z));
    // the rope and its lanterns hide when the camera comes close, so they never block the view
    const line = new THREE.Group();
    group.add(line);
    line.userData = { a: a.clone(), b: b.clone() };
    strings.push(line);
    mesh(new THREE.TubeGeometry(curve, 24, 0.025, 5), mats.rope, 0, 0, 0, line);
    const n = 5;
    for (let i = 1; i <= n; i++) {
      const p = curve.getPoint(i / (n + 1));
      paperLantern(line, p.x, p.y - 0.4, p.z, mats.lanterns[i % 3], 0.8);
    }
    lights.push(new THREE.Vector3(mid.x, H - 1.2, mid.z));
  }

  // a little market stall with a striped awning, a painted sign, goods and a lantern
  function stall(x, z, yaw) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = yaw;
    mesh(new THREE.BoxGeometry(2.6, 1.0, 1.1), mats.wood, 0, 0.5, 0, g);
    for (const [px, pz] of [[-1.2, -0.5], [1.2, -0.5], [-1.2, 0.5], [1.2, 0.5]]) mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), mats.darkWood, px, 1.3, pz, g);
    const aw = mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.0, 16, 1, true, -Math.PI / 2, Math.PI), mats.awnings[Math.floor(rand() * 4)], 0, 2.55, 0, g);
    aw.rotation.z = Math.PI / 2; aw.scale.set(1, 1, 0.75);
    // goods: a crate of bright candy balls and a row of glowing potion bottles
    mesh(new THREE.BoxGeometry(1.0, 0.25, 0.7), mats.darkWood, -0.6, 1.12, 0, g);
    for (let i = 0; i < 10; i++) mesh(new THREE.SphereGeometry(0.11, 8, 6), ballColors[i % 6], -1.0 + (i % 5) * 0.2, 1.3, -0.15 + Math.floor(i / 5) * 0.3, g);
    for (let i = 0; i < 4; i++) {
      mesh(new THREE.SphereGeometry(0.13, 10, 8), mats.brews[i], 0.4 + i * 0.25, 1.15, 0.1, g);
      mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 6), mats.page, 0.4 + i * 0.25, 1.32, 0.1, g);
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), mats.cap, 0.4 + i * 0.25, 1.42, 0.1, g);
    }
    paperLantern(g, 1.3, 2.05, 0.55, mats.lanterns[0], 0.7);
    const sign = mesh(new THREE.PlaneGeometry(1.3, 0.65), signs[Math.floor(rand() * signs.length)], 0, 1.95, 0.62, g);
    sign.castShadow = false;
    group.add(g);
    reserve(x, z, 2.4);
    lights.push(new THREE.Vector3(x, 2.4, z));
  }

  // a big bubbling cauldron: glowing brew and bubbles that float up and pop
  function cauldron(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const pot = mesh(new THREE.SphereGeometry(0.95, 20, 14, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72), mats.cauldron, 0, 1.0, 0, g);
    pot.material.side = THREE.DoubleSide;
    mesh(new THREE.TorusGeometry(0.82, 0.09, 8, 24), mats.cauldron, 0, 1.6, 0, g).rotation.x = Math.PI / 2;
    const brew = mats.brews[Math.floor(rand() * 4)];
    const top = mesh(new THREE.CircleGeometry(0.8, 24), brew, 0, 1.5, 0, g); top.rotation.x = -Math.PI / 2;
    for (const a of [0, 2.1, 4.2]) mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.5, 6), mats.cauldron, Math.cos(a) * 0.6, 0.22, Math.sin(a) * 0.6, g);
    // little campfire under it
    for (let i = 0; i < 5; i++) { const l = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6), mats.darkWood, 0, 0.12, 0, g); l.rotation.set(Math.PI / 2, (i / 5) * Math.PI, 0); }
    for (let i = 0; i < 6; i++) {
      const b = mesh(new THREE.SphereGeometry(0.12, 10, 8), brew, 0, 1.6, 0, g);
      b.castShadow = false;
      bubbles.push({ m: b, t: rand() * 2, x: (rand() - 0.5) * 0.9, z: (rand() - 0.5) * 0.9 });
    }
    group.add(g); reserve(x, z, 1.6);
    lights.push(new THREE.Vector3(x, 2.2, z));
  }

  // spellbooks that float and flap their pages
  function flyingBooks(x, z) {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      g.position.set(x + (rand() - 0.5) * 3, 2.6 + rand() * 1.4, z + (rand() - 0.5) * 3);
      const cover = mats.books[Math.floor(rand() * 4)];
      const l = mesh(new THREE.BoxGeometry(0.45, 0.05, 0.6), cover, -0.23, 0, 0, g);
      const r = mesh(new THREE.BoxGeometry(0.45, 0.05, 0.6), cover, 0.23, 0, 0, g);
      mesh(new THREE.BoxGeometry(0.8, 0.06, 0.54), mats.page, 0, 0.04, 0, g);
      group.add(g);
      world.spin.push({ obj: g, bob: 0.25, base: g.position.y, phase: rand() * 6, rotY: 0.3 + rand() * 0.3 });
      world.spin.push({ obj: l, wave: true, phase: i });
      r.userData.flap = true;
    }
  }

  function bench(x, z, yaw) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw;
    mesh(new THREE.BoxGeometry(2.0, 0.12, 0.45), mats.wood, 0, 0.5, 0, g);
    for (const s of [-0.8, 0.8]) mesh(new THREE.BoxGeometry(0.12, 0.5, 0.4), mats.darkWood, s, 0.25, 0, g);
    group.add(g); reserve(x, z, 1.3);
  }

  function drum(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rand() * 6;
    const body = mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.9, 18), mats.drumBody, 0, 1.2, 0, g);
    body.rotation.x = Math.PI / 2;
    for (const s of [-0.46, 0.46]) { const k = mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.04, 18), mats.drumSkin, 0, 1.2, s, g); k.rotation.x = Math.PI / 2; }
    for (const s of [-0.5, 0.5]) mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), mats.darkWood, s, 0.45, 0, g);
    group.add(g); reserve(x, z, 1.2);
  }

  // a wishing tub: float a coloured ball for luck
  function tub(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const wall = mesh(new THREE.CylinderGeometry(0.9, 0.8, 0.55, 18, 1, true), mats.wood, 0, 0.28, 0, g);
    wall.material = mats.wood;
    const w = mesh(new THREE.CircleGeometry(0.86, 18), mats.water, 0, 0.45, 0, g); w.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand();
      const b = mesh(new THREE.SphereGeometry(0.13, 8, 6), ballColors[i], Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5, g);
      world.spin.push({ obj: b, bob: 0.04, base: 0.5, phase: i });
    }
    group.add(g); reserve(x, z, 1.2);
  }

  function bamboo(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const n = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const h = 3 + rand() * 2.5, ox = (rand() - 0.5) * 1.2, oz = (rand() - 0.5) * 1.2;
      const st = mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 7), mats.bamboo, ox, h / 2, oz, g);
      st.rotation.z = (rand() - 0.5) * 0.15;
      for (let k = 0; k < 4; k++) {
        const lf = mesh(new THREE.PlaneGeometry(0.9, 0.16), mats.leaf, ox, h * (0.55 + k * 0.12), oz, g);
        lf.rotation.set(rand() * 0.6, rand() * 6, -0.5 + rand() * 0.4);
        lf.translateX(0.4);
      }
    }
    group.add(g);
  }

  function plaza(n, r) {
    const d = mesh(new THREE.CircleGeometry(r, 40), mats.plaza, n.x, 0.06, n.z);
    d.rotation.x = -Math.PI / 2; d.castShadow = false;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const s = mesh(new THREE.DodecahedronGeometry(0.28 + rand() * 0.1), mats.stone, n.x + Math.cos(a) * r, 0.1, n.z + Math.sin(a) * r);
      s.scale.y = 0.5;
    }
  }

  // ----- place everything along the road -----
  const side = (n, d) => new THREE.Vector3(n.x + Math.cos(n.heading + Math.PI / 2) * d, 0, n.z + Math.sin(n.heading + Math.PI / 2) * d);
  const along = (p, n, d) => p.add(new THREE.Vector3(Math.cos(n.heading) * d, 0, Math.sin(n.heading) * d));
  board.nodes.forEach((n, i) => {
    if (i % 7 === 3 && n.kind !== 'checkpoint') {
      const a = side(n, 2.4), b = side(n, -2.4);
      if (clear(a.x, a.z, 0.9) && clear(b.x, b.z, 0.9)) lanternLine(a, b);
    }
  });
  const plazas = board.nodes.filter((n) => n.kind === 'checkpoint' || n.kind === 'start');
  plazas.forEach((n, j) => {
    plaza(n, 4.2);
    for (const d of [6.2, -6.2]) {
      const p = side(n, d);
      if (clear(p.x, p.z, 2.2)) stall(p.x, p.z, -n.heading + (d > 0 ? Math.PI : 0) + Math.PI / 2);
      const q = along(side(n, d * 0.75), n, 3);
      if (clear(q.x, q.z, 1.2)) bench(q.x, q.z, -n.heading);
      const r = along(side(n, d * 0.8), n, -3.5);
      if (clear(r.x, r.z, 1.4)) [cauldron, tub, drum][(j + (d > 0 ? 0 : 1)) % 3](r.x, r.z);
    }
    const f = side(n, 8.5);
    if (j % 2 === 0) flyingBooks(f.x, f.z);
  });
  world.scatter(30, 3, 5, (x, z) => { bamboo(x, z); reserve(x, z, 1.5); });

  // warm light pools under the lanterns
  for (const p of lights.slice(0, 16)) {
    const l = new THREE.PointLight('#ffb060', 12, 10, 1.6);
    l.position.copy(p);
    group.add(l);
  }
  group.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  group.visible = false;
  group.userData.update = (dt, camera) => {
    if (camera) {
      for (const l of strings) {
        const { a, b } = l.userData;
        _c.set(camera.position.x, 0, camera.position.z);
        _s.set(b.x - a.x, 0, b.z - a.z);
        const k = THREE.MathUtils.clamp(((_c.x - a.x) * _s.x + (_c.z - a.z) * _s.z) / Math.max(1e-6, _s.lengthSq()), 0, 1);
        const dx = _c.x - (a.x + _s.x * k), dz = _c.z - (a.z + _s.z * k);
        l.visible = !(camera.position.y < 8 && dx * dx + dz * dz < 16);
      }
    }
    for (const b of bubbles) {
      b.t += dt;
      const k = (b.t % 1.8) / 1.8;
      b.m.position.set(b.x * (1 - k * 0.3), 1.5 + k * 1.6, b.z * (1 - k * 0.3));
      b.m.scale.setScalar(0.5 + k * 0.8);
      b.m.visible = k < 0.95;
    }
  };
  return group;
}

// Painted dusk sky: deep blue overhead, a warm glow along the horizon.
export function duskSky() {
  return canvasTex(16, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#141a33');
    gr.addColorStop(0.42, '#2b3157');
    gr.addColorStop(0.5, '#5a4d72');
    gr.addColorStop(0.56, '#c0846a');
    gr.addColorStop(0.6, '#3a3f58');
    gr.addColorStop(1, '#262a3a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
