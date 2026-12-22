// Storybook item designs: chunky, colourful, toy-like 3D items for the wizards' festival.
// Original designs: a star-hilt sword, round potion flasks with a face sticker, feathered
// wings, a candy-striped magic cane, curly-toe boots, a little crown and a wishing chest.
import * as THREE from 'three';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
const glowMat = (c, i = 1.4) => std({ color: c, emissive: c, emissiveIntensity: i });
const GOLD = std({ color: '#ffd34a', metalness: 0.3, roughness: 0.35, emissive: '#6a4600', emissiveIntensity: 0.5 });
const INK = std({ color: '#2a1c16' });
const WHITE = std({ color: '#fff6e6' });

export const POTION_COLORS = { fire: '#ff6a2a', sleep: '#7f9cff', pepper: '#ff3b6b' };

function m(geo, mat, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = true;
  if (parent) parent.add(o);
  return o;
}

function starGeo(r1, r2, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? r2 : r1, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: depth * 0.3, bevelThickness: depth * 0.3, bevelSegments: 1 });
  g.center();
  return g;
}

// a sticker face (two dots and a smile) drawn on a small canvas
let faceTex = null;
function face() {
  if (!faceTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#fff6e0'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
    g.strokeStyle = '#2a1c16'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#2a1c16'; g.beginPath(); g.arc(22, 28, 4, 0, 7); g.arc(42, 28, 4, 0, 7); g.fill();
    g.beginPath(); g.arc(32, 36, 11, 0.2, Math.PI - 0.2); g.stroke();
    g.fillStyle = '#ff9aa8'; g.beginPath(); g.arc(15, 38, 4, 0, 7); g.arc(49, 38, 4, 0, 7); g.fill();
    faceTex = new THREE.CanvasTexture(c); faceTex.colorSpace = THREE.SRGBColorSpace;
  }
  return faceTex;
}

let stripeMat = null;
function candyStripes() {
  if (!stripeMat) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 128;
    const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#7b4fd0'; x.fillRect(0, i * 16, 16, 16); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3);
    stripeMat = std({ map: t });
  }
  return stripeMat;
}

const makers = {
  sword() {
    const g = new THREE.Group();
    const blade = m(new THREE.BoxGeometry(0.16, 0.9, 0.05), glowMat('#bfe8ff', 0.8), 0, 0.55, 0, g);
    m(new THREE.ConeGeometry(0.11, 0.22, 4), blade.material, 0, 1.1, 0, g).rotation.y = Math.PI / 4;
    m(new THREE.BoxGeometry(0.03, 0.8, 0.06), WHITE, 0, 0.55, 0.01, g);
    m(new THREE.BoxGeometry(0.55, 0.09, 0.12), GOLD, 0, 0.08, 0, g);
    m(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8), std({ color: '#7a3fa8' }), 0, -0.12, 0, g);
    m(starGeo(0.13, 0.06, 0.05), GOLD, 0, -0.33, 0, g);
    return g;
  },
  potion(kind = 'fire') {
    const c = POTION_COLORS[kind] || '#ffd34a';
    const g = new THREE.Group();
    m(new THREE.SphereGeometry(0.3, 18, 14), std({ color: '#e8f6ff', transparent: true, opacity: 0.45, roughness: 0.05 }), 0, 0.3, 0, g);
    m(new THREE.SphereGeometry(0.25, 16, 12, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), glowMat(c, 1.6), 0, 0.3, 0, g);
    m(new THREE.CylinderGeometry(0.08, 0.1, 0.2, 10), std({ color: '#e8f6ff', transparent: true, opacity: 0.5 }), 0, 0.64, 0, g);
    m(new THREE.CylinderGeometry(0.1, 0.085, 0.12, 10), std({ color: '#b07038' }), 0, 0.78, 0, g);
    m(new THREE.TorusGeometry(0.1, 0.025, 6, 14), GOLD, 0, 0.7, 0, g).rotation.x = Math.PI / 2;
    const sticker = m(new THREE.CircleGeometry(0.13, 20), std({ map: face(), transparent: true }), 0, 0.3, 0.305, g);
    sticker.castShadow = false;
    for (let i = 0; i < 3; i++) m(new THREE.SphereGeometry(0.04 + i * 0.015, 8, 6), glowMat(c, 2), (i - 1) * 0.08, 0.95 + i * 0.1, 0, g);
    return g;
  },
  wings() {
    const g = new THREE.Group();
    const feather = std({ color: '#fff3fb', side: THREE.DoubleSide });
    const tip = glowMat('#9fe3ff', 0.9);
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.x = 0.08 * s; w.rotation.z = -0.25 * s; g.add(w);
      for (let i = 0; i < 4; i++) {
        const f = m(new THREE.SphereGeometry(0.17, 12, 8), i === 3 ? tip : feather, s * (0.15 + i * 0.14), 0.35 + i * 0.07 - i * i * 0.025, 0, w);
        f.scale.set(1.2, 0.45 + (3 - i) * 0.08, 0.25);
        f.rotation.z = s * (0.3 - i * 0.18);
      }
    }
    m(new THREE.SphereGeometry(0.09, 10, 8), GOLD, 0, 0.32, 0, g);
    return g;
  },
  cane() {
    const g = new THREE.Group();
    const stripe = candyStripes();
    m(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 10), stripe, 0, 0.45, 0, g);
    m(new THREE.TorusGeometry(0.2, 0.06, 8, 16, Math.PI), stripe, -0.2, 1.0, 0, g);
    m(starGeo(0.16, 0.07, 0.06), glowMat('#ffe27a', 1.8), -0.4, 0.98, 0, g).rotation.z = 0.3;
    return g;
  },
  boots() {
    const g = new THREE.Group();
    const leather = std({ color: '#3fb58a' });
    for (const s of [-1, 1]) {
      const b = new THREE.Group(); b.position.x = 0.17 * s; g.add(b);
      m(new THREE.CylinderGeometry(0.13, 0.12, 0.4, 12), leather, 0, 0.32, 0, b);
      const foot = m(new THREE.SphereGeometry(0.15, 12, 8), leather, 0, 0.1, 0.1, b); foot.scale.set(0.9, 0.65, 1.5);
      const curl = m(new THREE.TorusGeometry(0.07, 0.035, 6, 12, Math.PI * 1.4), leather, 0, 0.16, 0.32, b); curl.rotation.y = Math.PI / 2;
      m(new THREE.SphereGeometry(0.04, 8, 6), GOLD, 0, 0.26, 0.37, b);
      m(new THREE.TorusGeometry(0.13, 0.03, 6, 16), GOLD, 0, 0.52, 0, b).rotation.x = Math.PI / 2;
      const w = m(new THREE.SphereGeometry(0.1, 8, 6), WHITE, s * 0.14, 0.42, -0.05, b); w.scale.set(0.3, 0.6, 1.2);
    }
    return g;
  },
  shield() { // the Crown of Protection
    const g = new THREE.Group();
    m(new THREE.CylinderGeometry(0.32, 0.3, 0.22, 20, 1, true), std({ color: '#ffd34a', metalness: 0.3, roughness: 0.35, side: THREE.DoubleSide }), 0, 0.11, 0, g);
    const gems = ['#ff4f7a', '#4fc3ff', '#7dff9a', '#c27bff', '#ffd34a'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m(new THREE.ConeGeometry(0.08, 0.22, 6), GOLD, Math.cos(a) * 0.3, 0.32, Math.sin(a) * 0.3, g);
      m(new THREE.SphereGeometry(0.05, 8, 6), glowMat(gems[i], 1.4), Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3, g);
      m(new THREE.OctahedronGeometry(0.06), glowMat(gems[(i + 2) % 5], 1.2), Math.cos(a + 0.6) * 0.31, 0.11, Math.sin(a + 0.6) * 0.31, g);
    }
    return g;
  },
  trap() {
    const g = new THREE.Group();
    m(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 20), INK, 0, 0.03, 0, g);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      m(new THREE.ConeGeometry(0.05, 0.16, 4), std({ color: '#c9ccd6' }), Math.cos(a) * 0.3, 0.13, Math.sin(a) * 0.3, g);
    }
    m(new THREE.SphereGeometry(0.08, 8, 6), glowMat('#ffd34a', 1), 0, 0.1, 0, g);
    return g;
  },
};

// A painted 3D item. type: sword | potion | wings | cane | boots | shield | trap
export function makeItem(type, kind) {
  const g = (makers[type] || makers.sword)(kind);
  g.userData.itemType = type;
  return g;
}

// The Wishing Chest: a round-topped purple chest with gold stars and a hinged lid.
export function makeChest() {
  const g = new THREE.Group();
  const body = std({ color: '#7a4fc4' });
  m(new THREE.BoxGeometry(0.8, 0.45, 0.55), body, 0, 0.22, 0, g);
  for (const x of [-0.36, 0.36]) m(new THREE.BoxGeometry(0.08, 0.47, 0.57), GOLD, x, 0.23, 0, g);
  m(new THREE.BoxGeometry(0.82, 0.07, 0.57), GOLD, 0, 0.44, 0, g);
  const hinge = new THREE.Group(); hinge.position.set(0, 0.45, -0.275); g.add(hinge);
  m(new THREE.CylinderGeometry(0.275, 0.275, 0.8, 16, 1, false, 0, Math.PI), body, 0, 0, 0.275, hinge).rotation.z = Math.PI / 2;
  for (const x of [-0.36, 0.36]) m(new THREE.CylinderGeometry(0.285, 0.285, 0.08, 16, 1, false, 0, Math.PI), GOLD, x, 0, 0.275, hinge).rotation.z = Math.PI / 2;
  m(starGeo(0.13, 0.06, 0.05), glowMat('#ffe27a', 1.2), 0, 0.24, 0.3, g);
  m(starGeo(0.08, 0.035, 0.04), glowMat('#ffe27a', 1.2), 0, 0.2, 0.5, hinge);
  const inner = m(new THREE.BoxGeometry(0.66, 0.05, 0.42), glowMat('#ffe9a8', 3), 0, 0.42, 0, g);
  inner.castShadow = false;
  g.userData.hinge = hinge;
  return g;
}
