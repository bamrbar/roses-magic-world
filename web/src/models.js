// Procedural 3D models with simple skeleton-style animation:
// magicians, big cats, crocodiles, snakes, spiders, traps, trees and bushes.
// Each builder returns { root, update(dt, t), ...actions }. Swap any of them for a
// downloaded glTF model later without touching the game code.
import * as THREE from 'three';
import { furTexture, scaleTexture, fabricTexture, barkTextures, leafTexture } from './textures.js';
import { assets, instance, animator, recolorTexture, findNode } from './assets.js';
import { translucent } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
const lerp = THREE.MathUtils.lerp;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

function mesh(geo, mat, pos, parent, rot) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.copy(pos);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function pivot(parent, pos) {
  const g = new THREE.Group();
  if (pos) g.position.copy(pos);
  parent.add(g);
  return g;
}
// smooth body part: a lathe from a list of [radius, y]
function lathe(profile, segs = 20) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

// ======================================================================
// Magician
// ======================================================================
const SKIN = ['#f1c7a5', '#d9a27a', '#f5d0b0', '#a8714f'];
const STYLES = [
  { hair: '#7a3b2e', long: true, beard: null, skin: 0 },
  { hair: '#8a8f99', long: false, beard: '#9aa0a8', skin: 1 },
  { hair: '#e8c35a', long: false, beard: null, skin: 2 },
  { hair: '#f2f2f2', long: true, beard: '#f4f4f4', skin: 3 },
];

export function makeWizard(color, styleIdx = 0, opts = {}) {
  if (assets.wizard && !opts.procedural) return glbWizard(color, styleIdx);
  const st = STYLES[styleIdx % STYLES.length];
  const c = new THREE.Color(color);
  const robeMat = std({ color: c, map: fabricTexture('#ffffff'), roughness: 0.85 });
  const trimMat = std({ color: '#ffd36e', metalness: 0.7, roughness: 0.35 });
  const darkMat = std({ color: c.clone().multiplyScalar(0.45), roughness: 0.8 });
  const skinMat = translucent(std({ color: SKIN[st.skin], roughness: 0.6 }), '#ff5a3c', 0.55); // light glows red through ears and hands
  const hairMat = std({ color: st.hair, roughness: 0.9 });
  const bootMat = std({ color: '#3b2a20', roughness: 0.6 });
  const glowMat = std({ color: c.clone().lerp(new THREE.Color('#ffffff'), 0.5), emissive: c, emissiveIntensity: 2.2, roughness: 0.2 });

  const root = new THREE.Group();
  const body = pivot(root); // whole-body bob / lean
  const hips = pivot(body, V(0, 0.92, 0));

  // legs (mostly under the robe, boots show when walking)
  const legs = [-1, 1].map((s) => {
    const hip = pivot(hips, V(0.11 * s, 0, 0));
    mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.48, 10), darkMat, V(0, -0.24, 0), hip);
    const knee = pivot(hip, V(0, -0.47, 0));
    mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.42, 10), darkMat, V(0, -0.2, 0), knee);
    const boot = mesh(new THREE.BoxGeometry(0.13, 0.1, 0.26), bootMat, V(0, -0.42, 0.05), knee);
    return { hip, knee, boot };
  });

  // robe skirt from waist to ankle, flaring out
  const skirt = mesh(lathe([[0.0, -0.82], [0.36, -0.82], [0.33, -0.6], [0.27, -0.3], [0.21, 0], [0.19, 0.08]], 24), robeMat, V(0, 0, 0), hips);
  mesh(new THREE.TorusGeometry(0.355, 0.025, 6, 28), trimMat, V(0, -0.8, 0), hips, [Math.PI / 2, 0, 0]);

  // torso
  const spine = pivot(hips, V(0, 0.05, 0));
  mesh(lathe([[0.19, 0], [0.23, 0.18], [0.24, 0.36], [0.2, 0.5], [0.1, 0.58], [0, 0.6]], 20), robeMat, null, spine);
  const belt = mesh(new THREE.TorusGeometry(0.205, 0.03, 8, 24), std({ color: '#5a3a22' }), V(0, 0.06, 0), spine, [Math.PI / 2, 0, 0]);
  mesh(new THREE.BoxGeometry(0.08, 0.07, 0.03), trimMat, V(0, 0.06, 0.21), spine);
  // collar
  mesh(new THREE.TorusGeometry(0.12, 0.04, 8, 20), robeMat, V(0, 0.55, 0), spine, [Math.PI / 2, 0, 0]);

  // head
  const neck = pivot(spine, V(0, 0.6, 0));
  const head = pivot(neck, V(0, 0.13, 0));
  const skull = mesh(new THREE.SphereGeometry(0.13, 24, 18), skinMat, null, head);
  skull.scale.set(0.95, 1.08, 1);
  mesh(new THREE.SphereGeometry(0.025, 8, 6), skinMat, V(0, -0.01, 0.13), head); // nose
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.022, 10, 8), std({ color: '#ffffff', roughness: 0.3 }), V(0.045 * s, 0.025, 0.112), head);
    mesh(new THREE.SphereGeometry(0.012, 8, 6), std({ color: '#1d1d24', roughness: 0.2 }), V(0.047 * s, 0.025, 0.13), head);
    mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), hairMat, V(0.047 * s, 0.06, 0.12), head, [0, 0, -0.15 * s]);
    mesh(new THREE.SphereGeometry(0.03, 8, 6), skinMat, V(0.13 * s, 0.0, 0), head); // ears
  }
  mesh(new THREE.BoxGeometry(0.05, 0.01, 0.01), std({ color: '#a0504a' }), V(0, -0.06, 0.12), head); // mouth
  // hair
  if (st.long) {
    const hair = mesh(lathe([[0.0, -0.32], [0.11, -0.3], [0.15, -0.18], [0.15, 0.0], [0.12, 0.12], [0.0, 0.16]], 18), hairMat, V(0, 0, -0.035), head);
    hair.scale.set(1, 1, 0.85);
  } else {
    mesh(new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2.1), hairMat, V(0, 0.015, -0.01), head);
  }
  if (st.beard) {
    const beard = mesh(new THREE.ConeGeometry(0.1, st.long ? 0.42 : 0.24, 14), std({ color: st.beard, roughness: 0.95 }), V(0, st.long ? -0.24 : -0.15, 0.07), head, [Math.PI, 0, 0]);
    beard.scale.set(1, 1, 0.6);
  }
  // hat: brim + bent cone in two parts + band
  const hat = pivot(head, V(0, 0.1, -0.01));
  mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 28), robeMat, null, hat);
  mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.06, 20), trimMat, V(0, 0.04, 0), hat);
  mesh(new THREE.CylinderGeometry(0.085, 0.15, 0.28, 20), robeMat, V(0, 0.17, 0), hat);
  const tip = pivot(hat, V(0, 0.3, 0));
  tip.rotation.x = -0.35;
  mesh(new THREE.ConeGeometry(0.085, 0.3, 20), robeMat, V(0, 0.14, 0), tip);
  mesh(new THREE.OctahedronGeometry(0.035), glowMat, V(0, 0.05, 0.1), hat);

  // cape: a cloth sheet that ripples
  const capeGeo = new THREE.PlaneGeometry(0.5, 1.0, 6, 10);
  capeGeo.translate(0, -0.5, 0);
  const cape = mesh(capeGeo, std({ color: c.clone().multiplyScalar(0.6), side: THREE.DoubleSide, roughness: 0.9 }), V(0, 0.52, -0.2), spine);
  const capeBase = capeGeo.attributes.position.array.slice();

  // arms
  const arms = [-1, 1].map((s) => {
    const shoulder = pivot(spine, V(0.24 * s, 0.47, 0));
    mesh(new THREE.SphereGeometry(0.075, 12, 10), robeMat, null, shoulder);
    mesh(lathe([[0.08, -0.3], [0.072, -0.15], [0.065, 0]], 12), robeMat, null, shoulder);
    const elbow = pivot(shoulder, V(0, -0.29, 0));
    mesh(lathe([[0.12, -0.27], [0.095, -0.15], [0.075, 0]], 12), robeMat, null, elbow);
    mesh(new THREE.TorusGeometry(0.11, 0.015, 6, 16), trimMat, V(0, -0.26, 0), elbow, [Math.PI / 2, 0, 0]);
    const hand = mesh(new THREE.SphereGeometry(0.05, 12, 10), skinMat, V(0, -0.31, 0), elbow);
    hand.scale.set(0.9, 1.1, 0.8);
    return { shoulder, elbow, hand, s };
  });
  // staff in the right hand
  const staff = pivot(arms[1].elbow, V(0, -0.31, 0.02));
  const wood = std({ color: '#6b4426', map: barkTextures().map, roughness: 0.8 });
  mesh(new THREE.CylinderGeometry(0.02, 0.026, 1.55, 8), wood, V(0, 0.25, 0), staff);
  const orb = mesh(new THREE.IcosahedronGeometry(0.075, 2), glowMat, V(0, 1.06, 0), staff);
  for (let i = 0; i < 3; i++) {
    const claw = mesh(new THREE.TorusGeometry(0.08, 0.008, 6, 10, Math.PI * 0.8), wood, V(0, 1.03, 0), staff, [0, (i / 3) * Math.PI * 2, Math.PI / 2]);
    claw.rotation.order = 'YXZ';
  }
  staff.rotation.x = Math.PI / 2 - 0.15; // held upright when the forearm points forward

  // ---------- visible items ----------
  const gear = {};
  // swords on the back (up to 3)
  gear.swords = [0, 1, 2].map((i) => {
    const g = pivot(spine, V(0, 0.32, -0.24));
    g.rotation.set(0.1, 0, (i - 1) * 0.45 + 0.0001);
    const steel = std({ color: '#d9dde3', metalness: 0.9, roughness: 0.25 });
    mesh(new THREE.BoxGeometry(0.035, 0.6, 0.008), steel, V(0, 0.18, 0), g);
    mesh(new THREE.BoxGeometry(0.16, 0.025, 0.03), trimMat, V(0, -0.13, 0), g);
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12), std({ color: '#5a3a22' }), V(0, -0.2, 0), g);
    mesh(new THREE.SphereGeometry(0.022, 8, 6), trimMat, V(0, -0.27, 0), g);
    g.visible = false;
    return g;
  });
  // potion bottles on the belt (up to 3)
  gear.potions = [0, 1, 2].map((i) => {
    const a = -0.9 + i * 0.6;
    const g = pivot(spine, V(Math.sin(a + Math.PI / 2) * 0.22, 0.0, Math.cos(a + Math.PI / 2) * 0.22));
    const glass = std({ color: '#ff5533', emissive: '#ff3311', emissiveIntensity: 0.8, transparent: true, opacity: 0.85, roughness: 0.1 });
    mesh(new THREE.SphereGeometry(0.045, 12, 10), glass, V(0, -0.04, 0), g);
    mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.05, 8), glass, V(0, 0.015, 0), g);
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), std({ color: '#8b5a2b' }), V(0, 0.045, 0), g);
    g.visible = false;
    g.glass = glass;
    return g;
  });
  // folded wings on the back
  gear.wings = pivot(spine, V(0, 0.42, -0.2));
  const featherMat = std({ color: '#fffaf0', roughness: 0.6, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const w = pivot(gear.wings, V(0.05 * s, 0, 0));
    for (let f = 0; f < 5; f++) {
      const fe = mesh(new THREE.PlaneGeometry(0.09, 0.42 - f * 0.05), featherMat, V(0.06 * s * f, -0.12 - f * 0.03, -0.01 * f), w);
      fe.rotation.set(0, 0, s * (0.35 + f * 0.12));
    }
    w.rotation.y = s * 0.5;
    gear.wings[`w${s}`] = w;
  }
  gear.wings.visible = false;
  // cane hooked on the belt
  gear.cane = pivot(spine, V(-0.2, 0.0, -0.08));
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 8), std({ color: '#3d2614' }), V(0, -0.3, 0), gear.cane);
  mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12, Math.PI), std({ color: '#3d2614' }), V(-0.06, 0.05, 0), gear.cane);
  gear.cane.rotation.z = 0.2;
  gear.cane.visible = false;
  // crown at the hip (shield in the bag) and a big floating crown when the shield is up
  const gold = std({ color: '#ffd24a', metalness: 0.9, roughness: 0.25, emissive: '#6a4a00', emissiveIntensity: 0.4 });
  const makeCrown = (r) => {
    const g = new THREE.Group();
    mesh(new THREE.CylinderGeometry(r, r, r * 0.5, 16, 1, true), gold, null, g);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh(new THREE.ConeGeometry(r * 0.22, r * 0.6, 4), gold, V(Math.cos(a) * r, r * 0.5, Math.sin(a) * r), g);
      mesh(new THREE.SphereGeometry(r * 0.12, 6, 4), std({ color: i % 2 ? '#ff3b6b' : '#3bc8ff', roughness: 0.2 }), V(Math.cos(a) * r, 0, Math.sin(a) * r), g);
    }
    return g;
  };
  gear.crownSmall = makeCrown(0.05);
  gear.crownSmall.position.set(0.2, 0.0, 0.1);
  spine.add(gear.crownSmall);
  gear.crownSmall.visible = false;
  gear.crownBig = makeCrown(0.16);
  gear.crownBig.position.set(0, 2.25, 0);
  root.add(gear.crownBig);
  gear.crownBig.visible = false;
  // small trap on the belt
  gear.trap = pivot(spine, V(0.12, -0.02, -0.19));
  mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 14), std({ color: '#777', metalness: 0.8, roughness: 0.4 }), null, gear.trap, [Math.PI / 2, 0, 0]);
  gear.trap.visible = false;
  const bootGlow = std({ color: '#ffe680', emissive: '#ffbf3c', emissiveIntensity: 2 });

  // ---------- animation ----------
  let mode = 'idle'; // idle | walk | cast | hit | cheer | sleep
  let modeT = 0;
  let walkPhase = 0;
  const flare = { v: 0 };

  function setItems(p) {
    const swords = Math.min(3, p.swords);
    gear.swords.forEach((g, i) => { g.visible = i < swords; });
    const potions = p.items.filter((i) => i.type === 'potion').slice(0, 3);
    gear.potions.forEach((g, i) => {
      g.visible = i < potions.length;
      if (potions[i]) {
        const col = { fire: '#ff5a1f', sleep: '#6f8bff', pepper: '#ff2244' }[potions[i].kind];
        g.glass.color.set(col); g.glass.emissive.set(col);
      }
    });
    gear.wings.visible = p.items.some((i) => i.type === 'wings');
    gear.cane.visible = p.items.some((i) => i.type === 'cane');
    gear.crownSmall.visible = p.items.some((i) => i.type === 'shield');
    gear.crownBig.visible = p.shieldSteps > 0;
    gear.trap.visible = p.items.some((i) => i.type === 'trap');
    for (const l of legs) l.boot.material = p.bootsMult > 1 ? bootGlow : bootMat;
    const sleepy = p.status && (p.status.type === 'asleep' || p.status.type === 'tripped');
    if (sleepy && mode === 'idle') mode = 'sleep';
    if (!sleepy && mode === 'sleep') mode = 'idle';
  }

  function play(action) {
    mode = action;
    modeT = 0;
    if (action === 'cast') flare.v = 1;
  }

  function update(dt, t, moving) {
    modeT += dt;
    if (moving && mode !== 'walk' && mode !== 'cheer') mode = 'walk';
    if (!moving && mode === 'walk') mode = 'idle';
    if ((mode === 'cast' && modeT > 1.0) || (mode === 'hit' && modeT > 0.8) || (mode === 'cheer' && modeT > 3)) mode = 'idle';

    const breathe = Math.sin(t * 2.2) * 0.012;
    let lean = 0, armR = -0.15, armL = 0.12, elbR = -1.2, elbL = -0.25, legSwing = 0, headTilt = 0, bodyY = 0, armRSide = 0, armLSide = 0;
    if (mode === 'walk') {
      walkPhase += dt * 11;
      legSwing = Math.sin(walkPhase) * 0.6;
      armL = -Math.sin(walkPhase) * 0.5;
      lean = 0.08;
      bodyY = Math.abs(Math.cos(walkPhase)) * 0.04;
    } else if (mode === 'cast') {
      const k = Math.min(1, modeT / 0.3);
      armR = lerp(-0.15, -2.6, k);
      elbR = lerp(-1.2, -0.3, k);
      armL = lerp(0.12, -0.9, k);
      lean = -0.08 * k;
    } else if (mode === 'hit') {
      const k = Math.sin(Math.min(1, modeT / 0.8) * Math.PI);
      lean = -0.45 * k;
      armL = -1.2 * k; armLSide = 0.6 * k;
      headTilt = -0.3 * k;
    } else if (mode === 'cheer') {
      armR = -2.8; elbR = -0.2; armL = -2.8; elbL = -0.2;
      armRSide = -0.3; armLSide = 0.3;
      bodyY = Math.abs(Math.sin(modeT * 6)) * 0.25;
    } else if (mode === 'sleep') {
      headTilt = 0.5;
      lean = 0.15;
      armR = 0; elbR = -0.6;
    }
    body.position.y = damp(body.position.y, bodyY, 12, dt);
    hips.rotation.x = damp(hips.rotation.x, lean, 8, dt);
    spine.scale.y = 1 + breathe;
    legs[0].hip.rotation.x = legSwing;
    legs[1].hip.rotation.x = -legSwing;
    legs[0].knee.rotation.x = Math.max(0, -legSwing) * 0.9;
    legs[1].knee.rotation.x = Math.max(0, legSwing) * 0.9;
    skirt.rotation.x = legSwing * 0.08;
    arms[1].shoulder.rotation.x = damp(arms[1].shoulder.rotation.x, armR, 10, dt);
    arms[1].shoulder.rotation.z = damp(arms[1].shoulder.rotation.z, 0.12 + armRSide, 10, dt);
    arms[1].elbow.rotation.x = damp(arms[1].elbow.rotation.x, elbR, 10, dt);
    arms[0].shoulder.rotation.x = damp(arms[0].shoulder.rotation.x, armL, 10, dt);
    arms[0].shoulder.rotation.z = damp(arms[0].shoulder.rotation.z, -0.12 + armLSide, 10, dt);
    arms[0].elbow.rotation.x = damp(arms[0].elbow.rotation.x, elbL, 10, dt);
    head.rotation.x = damp(head.rotation.x, headTilt + Math.sin(t * 0.7) * 0.04, 6, dt);
    head.rotation.y = Math.sin(t * 0.5 + styleIdx) * 0.25;
    tip.rotation.z = Math.sin(t * 1.6) * 0.08;
    // cape ripple
    const pos = capeGeo.attributes.position;
    const speed = mode === 'walk' ? 9 : 2.5;
    for (let i = 0; i < pos.count; i++) {
      const y = capeBase[i * 3 + 1];
      const x = capeBase[i * 3];
      const k = -y; // 0 at shoulders, 1 at hem
      pos.setZ(i, -k * (mode === 'walk' ? 0.25 : 0.08) + Math.sin(t * speed + k * 4 + x * 3) * 0.04 * k);
    }
    pos.needsUpdate = true;
    capeGeo.computeVertexNormals();
    // staff orb glow
    flare.v = Math.max(0, flare.v - dt * 1.2);
    glowMat.emissiveIntensity = 2 + Math.sin(t * 3) * 0.4 + flare.v * 6;
    orb.scale.setScalar(1 + flare.v * 0.8);
    gear.crownBig.rotation.y += dt * 1.5;
    gear.crownBig.position.y = 2.25 + Math.sin(t * 2) * 0.06;
    if (gear.wings.visible) {
      const flap = mode === 'walk' ? Math.sin(t * 14) * 0.3 : Math.sin(t * 2) * 0.05;
      gear.wings.w1.rotation.y = 0.5 + flap;
      gear.wings['w-1'].rotation.y = -0.5 - flap;
    }
  }

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.scale.setScalar(0.95);
  return { root, update, play, setItems, orb, gear, spine, getMode: () => mode };
}

// ======================================================================
// Big cats: bobcat, panther, lion, jaguar
// ======================================================================
const CATS = {
  bobcat: { size: 0.55, fur: ['#b08a5e', '#6b4a2e'], spots: 0.12, mane: null, tail: 0.25, ears: '#3a2a1e', eye: '#d8ff6a' },
  panther: { size: 0.85, fur: ['#1e1e24', '#0b0b0f'], spots: 0, mane: null, tail: 1, ears: '#111', eye: '#ffd400' },
  lion: { size: 1.0, fur: ['#d3a24f', '#9b6a2a'], spots: 0, mane: '#6b3c16', tail: 1, ears: '#9b6a2a', eye: '#ffb000' },
  jaguar: { size: 0.85, fur: ['#d9a441', '#2a1a0a'], spots: 0.18, mane: null, tail: 1, ears: '#3a2a1e', eye: '#c6ff4a' },
};

export function makeCat(kind) {
  const d = CATS[kind];
  const fur = std({ map: furTexture(d.fur[0], d.fur[1], d.spots, kind.length), roughness: 0.95 });
  const dark = std({ color: d.ears, roughness: 0.9 });
  const eyeMat = std({ color: d.eye, emissive: d.eye, emissiveIntensity: 1.6 });
  const root = new THREE.Group();
  const body = pivot(root, V(0, 0.62, 0));
  const torso = mesh(new THREE.SphereGeometry(0.3, 20, 14), fur, null, body);
  torso.scale.set(0.75, 0.75, 1.65);
  const chest = mesh(new THREE.SphereGeometry(0.27, 16, 12), fur, V(0, 0.04, 0.32), body);
  chest.scale.set(0.85, 0.95, 0.9);
  const neck = pivot(body, V(0, 0.12, 0.52));
  const head = pivot(neck, V(0, 0.12, 0.1));
  const skull = mesh(new THREE.SphereGeometry(0.17, 18, 14), fur, null, head);
  skull.scale.set(1, 0.9, 1.05);
  const muzzle = mesh(new THREE.SphereGeometry(0.09, 14, 10), fur, V(0, -0.05, 0.14), head);
  muzzle.scale.set(1.1, 0.75, 0.9);
  mesh(new THREE.SphereGeometry(0.03, 8, 6), std({ color: '#2a1a14' }), V(0, -0.02, 0.22), head);
  const jaw = pivot(head, V(0, -0.09, 0.06));
  mesh(new THREE.BoxGeometry(0.12, 0.03, 0.14), fur, V(0, -0.01, 0.06), jaw);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.03, 10, 8), eyeMat, V(0.07 * s, 0.04, 0.13), head);
    mesh(new THREE.ConeGeometry(0.055, 0.11, 8), dark, V(0.1 * s, 0.15, -0.02), head, [0, 0, -0.3 * s]);
    if (kind === 'bobcat') mesh(new THREE.ConeGeometry(0.012, 0.08, 4), dark, V(0.11 * s, 0.24, -0.02), head);
    for (const tz of [0, 1]) mesh(new THREE.ConeGeometry(0.012, 0.05, 4), std({ color: '#fff' }), V(0.03 * s, -0.1, 0.17 + tz * 0.01), head, [Math.PI, 0, 0]);
  }
  if (d.mane) {
    const maneMat = std({ color: d.mane, roughness: 1 });
    const mane = mesh(new THREE.SphereGeometry(0.29, 16, 12), maneMat, V(0, -0.02, -0.06), head);
    mane.scale.set(1, 1.05, 0.75);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      mesh(new THREE.ConeGeometry(0.07, 0.2, 5), maneMat, V(Math.cos(a) * 0.26, Math.sin(a) * 0.26 - 0.02, -0.08), head, [0, 0, a - Math.PI / 2]);
    }
  }
  const legs = [];
  for (const [x, z, front] of [[-0.14, 0.38, 1], [0.14, 0.38, 1], [-0.14, -0.38, 0], [0.14, -0.38, 0]]) {
    const top = pivot(body, V(x, -0.05, z));
    const thigh = mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.34, 10), fur, V(0, -0.17, 0), top);
    thigh.scale.z = front ? 1 : 1.3;
    const knee = pivot(top, V(0, -0.33, 0));
    mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.26, 10), fur, V(0, -0.12, 0), knee);
    const paw = mesh(new THREE.SphereGeometry(0.06, 10, 8), fur, V(0, -0.26, 0.03), knee);
    paw.scale.set(1, 0.6, 1.3);
    legs.push({ top, knee, front });
  }
  // tail: chain of segments
  const tail = [];
  let parent = pivot(body, V(0, 0.08, -0.48));
  const n = Math.max(2, Math.round(7 * d.tail));
  for (let i = 0; i < n; i++) {
    const seg = pivot(parent, i === 0 ? null : V(0, 0, -0.1));
    mesh(new THREE.CylinderGeometry(0.03 - i * 0.002, 0.035 - i * 0.002, 0.11, 8), fur, V(0, 0, -0.05), seg, [Math.PI / 2, 0, 0]);
    tail.push(seg);
    parent = seg;
  }
  if (kind === 'lion') mesh(new THREE.SphereGeometry(0.05, 8, 6), std({ color: d.mane }), V(0, 0, -0.1), parent);
  root.scale.setScalar(d.size * 1.6);

  let mode = 'idle', modeT = 0, phase = 0;
  const home = new THREE.Vector3();
  const strike = new THREE.Vector3();
  function play(m, target) { mode = m; modeT = 0; if (target) strike.copy(target); }
  function update(dt, t, walking) {
    modeT += dt;
    let crouch = 0, headUp = 0, jawOpen = 0, reach = 0;
    if (walking) {
      phase += dt * 9;
      legs.forEach((l, i) => { const p = phase + (i % 2 ? Math.PI : 0) + (l.front ? 0 : Math.PI / 2); l.top.rotation.x = Math.sin(p) * 0.45; l.knee.rotation.x = Math.max(0, Math.sin(p + 1)) * 0.6; });
      body.position.y = 0.62 + Math.abs(Math.sin(phase)) * 0.03;
    } else {
      legs.forEach((l) => { l.top.rotation.x = damp(l.top.rotation.x, 0, 8, dt); l.knee.rotation.x = damp(l.knee.rotation.x, 0, 8, dt); });
    }
    if (mode === 'attack') {
      // crouch, pounce at the target, return
      if (modeT < 0.35) { crouch = modeT / 0.35; headUp = -0.2; }
      else if (modeT < 0.75) { const k = (modeT - 0.35) / 0.4; reach = Math.sin(k * Math.PI / 2); jawOpen = 0.6; headUp = 0.3; crouch = 1 - k; legs.forEach((l) => { l.top.rotation.x = l.front ? -1.0 : 0.9; }); }
      else if (modeT < 1.6) { const k = (modeT - 0.75) / 0.85; reach = 1 - k * k; jawOpen = 0.6 * (1 - k); }
      else mode = 'idle';
    } else if (mode === 'hurt') {
      crouch = Math.sin(Math.min(1, modeT / 0.9) * Math.PI) * 0.8;
      headUp = -0.5 * crouch;
      if (modeT > 0.9) mode = 'idle';
    } else {
      jawOpen = Math.max(0, Math.sin(t * 0.4 + kind.length) - 0.96) * 12; // occasional yawn/snarl
    }
    if (!walking) body.position.y = 0.62 - crouch * 0.15 + Math.sin(t * 2) * 0.008;
    body.rotation.x = -crouch * 0.1;
    jaw.rotation.x = jawOpen;
    head.rotation.x = headUp + Math.sin(t * 0.8) * 0.05;
    head.rotation.y = mode === 'idle' ? Math.sin(t * 0.35 + kind.length) * 0.5 : 0;
    tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 2 + i * 0.6) * 0.18; s.rotation.x = -0.12 - (i === 0 ? 0.3 : 0); });
    if (mode === 'attack' || reach > 0) root.position.lerpVectors(home, strike, reach * 0.85);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, update, play, home };
}

// ======================================================================
// Crocodile
// ======================================================================
export function makeCroc(opts = {}) {
  if (assets.crocodile && !opts.procedural) return glbCroc();
  const sc = scaleTexture();
  const skin = std({ map: sc.map, normalMap: sc.normalMap, roughnessMap: sc.roughnessMap, aoMap: sc.aoMap, color: '#8fae6a', roughness: 0.75 });
  const belly = std({ color: '#c9c48a', roughness: 0.8 });
  const root = new THREE.Group();
  const body = pivot(root, V(0, 0.18, 0));
  const torso = mesh(new THREE.SphereGeometry(0.3, 18, 12), skin, null, body);
  torso.scale.set(0.95, 0.45, 2.1);
  mesh(new THREE.SphereGeometry(0.28, 14, 10), belly, V(0, -0.04, 0), body).scale.set(0.9, 0.35, 1.9);
  for (let i = 0; i < 7; i++) mesh(new THREE.ConeGeometry(0.035, 0.07, 4), skin, V(0, 0.13, -0.45 + i * 0.15), body);
  const head = pivot(body, V(0, 0.02, 0.6));
  const upper = mesh(new THREE.BoxGeometry(0.28, 0.09, 0.55), skin, V(0, 0.03, 0.25), head);
  upper.geometry.translate(0, 0, 0);
  const jaw = pivot(head, V(0, -0.02, 0.02));
  mesh(new THREE.BoxGeometry(0.26, 0.06, 0.53), skin, V(0, -0.03, 0.25), jaw);
  const tooth = new THREE.ConeGeometry(0.012, 0.045, 4);
  const white = std({ color: '#f5f0dc' });
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    mesh(tooth, white, V(0.12 * s, -0.02, 0.05 + i * 0.06), head, [Math.PI, 0, 0]);
    mesh(tooth, white, V(0.115 * s, 0.01, 0.06 + i * 0.06), jaw);
  }
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.045, 10, 8), skin, V(0.09 * s, 0.1, 0.05), head);
    mesh(new THREE.SphereGeometry(0.025, 8, 6), std({ color: '#e8d24a', emissive: '#806a00', emissiveIntensity: 0.6 }), V(0.1 * s, 0.12, 0.08), head);
  }
  const legs = [];
  for (const [x, z] of [[-0.25, 0.32], [0.25, 0.32], [-0.25, -0.3], [0.25, -0.3]]) {
    const top = pivot(body, V(x, -0.02, z));
    mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.22, 8), skin, V(Math.sign(x) * 0.08, -0.06, 0), top, [0, 0, Math.sign(x) * 1.0]);
    legs.push(top);
  }
  const tail = [];
  let parent = pivot(body, V(0, 0, -0.62));
  for (let i = 0; i < 8; i++) {
    const seg = pivot(parent, i === 0 ? null : V(0, 0, -0.14));
    const r = 0.13 * (1 - i / 9);
    const m = mesh(new THREE.CylinderGeometry(r * 0.85, r, 0.16, 8), skin, V(0, 0, -0.07), seg, [Math.PI / 2, 0, 0]);
    m.scale.x = 1;
    mesh(new THREE.ConeGeometry(0.03 * (1 - i / 9), 0.06, 4), skin, V(0, r * 0.8, -0.07), seg);
    tail.push(seg);
    parent = seg;
  }
  root.scale.setScalar(1.5);
  let mode = 'idle', modeT = 0, phase = 0;
  const home = new THREE.Vector3(), strike = new THREE.Vector3();
  function play(m, target) { mode = m; modeT = 0; if (target) strike.copy(target); }
  function update(dt, t, swimming) {
    modeT += dt;
    phase += dt * (swimming ? 6 : 1.5);
    let jawOpen = Math.max(0, Math.sin(t * 0.5) - 0.9) * 3, reach = 0, rise = 0;
    if (mode === 'attack') {
      if (modeT < 0.4) { jawOpen = (modeT / 0.4) * 0.7; rise = modeT / 0.4 * 0.15; }
      else if (modeT < 0.7) { reach = (modeT - 0.4) / 0.3; jawOpen = 0.7 - reach * 0.7; rise = 0.15; }
      else if (modeT < 1.6) { reach = 1 - (modeT - 0.7) / 0.9; jawOpen = Math.max(0, Math.sin(modeT * 20)) * 0.3; }
      else mode = 'idle';
    } else if (mode === 'hurt') {
      rise = -0.1 * Math.sin(Math.min(1, modeT) * Math.PI);
      if (modeT > 1) mode = 'idle';
    }
    jaw.rotation.x = jawOpen;
    head.rotation.x = -jawOpen * 0.4;
    body.position.y = 0.18 + rise + Math.sin(t * 1.3) * 0.015;
    tail.forEach((s, i) => { s.rotation.y = Math.sin(phase - i * 0.7) * (swimming ? 0.25 : 0.08); });
    legs.forEach((l, i) => { l.rotation.x = swimming ? Math.sin(phase + i * 1.6) * 0.5 : 0; });
    if (mode === 'attack' || reach > 0) root.position.lerpVectors(home, strike, Math.max(0, reach) * 0.8);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, update, play, home };
}

// ======================================================================
// Snake: coiled body plus a head on a neck that rears and strikes
// ======================================================================
export function makeSnake() {
  const sc = scaleTexture();
  const skin = std({ map: sc.map, normalMap: sc.normalMap, roughnessMap: sc.roughnessMap, aoMap: sc.aoMap, color: '#c8d86a', roughness: 0.5 });
  const root = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = i * 0.42;
    const r = 0.42 - i * 0.006;
    pts.push(V(Math.cos(a) * r, 0.08 + i * 0.004, Math.sin(a) * r));
  }
  const coil = new THREE.CatmullRomCurve3(pts);
  const tubeGeo = new THREE.TubeGeometry(coil, 120, 0.075, 10, false);
  // taper the tail end
  const tp = tubeGeo.attributes.position;
  mesh(tubeGeo, skin, null, root);
  void tp;
  const neckBase = pivot(root, pts[pts.length - 1].clone());
  const neckSegs = [];
  let parent = neckBase;
  for (let i = 0; i < 6; i++) {
    const s = pivot(parent, i === 0 ? null : V(0, 0.1, 0));
    mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.11, 10), skin, V(0, 0.05, 0), s);
    neckSegs.push(s);
    parent = s;
  }
  const head = pivot(parent, V(0, 0.12, 0));
  const skull = mesh(new THREE.SphereGeometry(0.1, 14, 10), skin, V(0, 0, 0.04), head);
  skull.scale.set(1, 0.6, 1.5);
  const jaw = pivot(head, V(0, -0.03, 0));
  mesh(new THREE.BoxGeometry(0.1, 0.02, 0.15), skin, V(0, 0, 0.07), jaw);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.022, 8, 6), std({ color: '#ff3b1f', emissive: '#a00', emissiveIntensity: 1 }), V(0.055 * s, 0.03, 0.08), head);
    mesh(new THREE.ConeGeometry(0.008, 0.04, 4), std({ color: '#fff' }), V(0.02 * s, -0.03, 0.15), head, [Math.PI, 0, 0]);
  }
  const tongue = mesh(new THREE.BoxGeometry(0.012, 0.004, 0.12), std({ color: '#d0203a' }), V(0, -0.02, 0.2), head);
  root.scale.setScalar(1.6);
  let mode = 'idle', modeT = 0;
  const strikeDir = new THREE.Vector3();
  function play(m, target) {
    mode = m; modeT = 0;
    if (target) { strikeDir.copy(target).sub(root.position); strikeDir.y = 0; }
  }
  function update(dt, t) {
    modeT += dt;
    let rear = 0.3, lunge = 0, jawOpen = 0;
    if (mode === 'attack') {
      if (modeT < 0.4) { rear = 0.3 + modeT / 0.4 * 0.5; jawOpen = 0.5; }
      else if (modeT < 0.6) { lunge = (modeT - 0.4) / 0.2; rear = 0.8 - lunge; jawOpen = 0.8; }
      else if (modeT < 1.4) { lunge = 1 - (modeT - 0.6) / 0.8; rear = 0.3; }
      else mode = 'idle';
    } else if (mode === 'hurt') { rear = -0.3; if (modeT > 1) mode = 'idle'; }
    neckSegs.forEach((s, i) => { s.rotation.x = (i < 3 ? -rear * 0.35 : rear * 0.25) + lunge * 0.35; s.rotation.z = Math.sin(t * 2 + i) * 0.06; });
    head.rotation.x = 1.2 - lunge * 0.6;
    jaw.rotation.x = jawOpen;
    tongue.visible = Math.sin(t * 9) > 0.6;
    neckBase.rotation.y = Math.atan2(strikeDir.x, strikeDir.z) - root.rotation.y || 0;
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, update, play };
}

// ======================================================================
// Giant spider hanging from a web
// ======================================================================
export function makeSpider() {
  const hairy = std({ map: furTexture('#2a2228', '#0a0608', 0.05, 8), roughness: 0.9 });
  const marks = std({ color: '#b3122e', roughness: 0.6 });
  const root = new THREE.Group();
  const hang = pivot(root, V(0, 2.4, 0));
  const thread = mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), std({ color: '#ffffff', transparent: true, opacity: 0.7 }), V(0, 0.5, 0), hang);
  const body = pivot(hang, V(0, 0, 0));
  const glb = assets.spider ? instance('spider', { size: 1.5 }) : null;
  if (glb) return glbSpider(root, hang, body, glb);
  const abdomen = mesh(new THREE.SphereGeometry(0.3, 18, 14), hairy, V(0, 0.05, -0.32), body);
  abdomen.scale.set(1, 0.85, 1.2);
  mesh(new THREE.SphereGeometry(0.08, 10, 8), marks, V(0, 0.28, -0.32), body).scale.set(1.4, 0.4, 1);
  mesh(new THREE.SphereGeometry(0.2, 16, 12), hairy, V(0, 0, 0.05), body);
  for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.03, 8, 6), std({ color: '#ff2030', emissive: '#ff0010', emissiveIntensity: 1.5 }), V((i % 3 - 1) * 0.06, 0.08 + Math.floor(i / 3) * 0.05, 0.22), body);
  for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.03, 0.12, 6), marks, V(0.05 * s, -0.08, 0.25), body, [Math.PI * 0.8, 0, 0]);
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? -1 : 1, k = i % 4;
    const hip = pivot(body, V(0.15 * s, 0, 0.12 - k * 0.09));
    hip.rotation.y = s * (0.6 - k * 0.35) + (s < 0 ? Math.PI : 0);
    const upper = pivot(hip, null);
    upper.rotation.z = 0.7;
    mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.42, 6), hairy, V(0, 0.21, 0), upper);
    const knee = pivot(upper, V(0, 0.42, 0));
    knee.rotation.z = -2.1;
    mesh(new THREE.CylinderGeometry(0.012, 0.025, 0.55, 6), hairy, V(0, 0.27, 0), knee);
    legs.push({ upper, knee, k });
  }
  root.scale.setScalar(1.3);
  let mode = 'idle', modeT = 0;
  function play(m) { mode = m; modeT = 0; }
  function update(dt, t) {
    modeT += dt;
    let drop = 0;
    if (mode === 'attack') {
      if (modeT < 0.35) drop = (modeT / 0.35) ** 2;
      else if (modeT < 1.0) drop = 1;
      else if (modeT < 2.0) drop = 1 - (modeT - 1.0);
      else mode = 'idle';
    } else if (mode === 'hurt') { drop = -0.3 * Math.sin(Math.min(1, modeT) * Math.PI); if (modeT > 1) mode = 'idle'; }
    body.position.y = -drop * 1.9 + Math.sin(t * 1.2) * 0.05;
    thread.scale.y = 1 + drop * 1.9;
    thread.position.y = 0.5 - drop * 0.95;
    hang.rotation.y = Math.sin(t * 0.4) * 0.4;
    legs.forEach((l, i) => { l.upper.rotation.z = 0.7 + Math.sin(t * (mode === 'attack' ? 18 : 3) + i) * (mode === 'attack' ? 0.25 : 0.06); });
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, update, play };
}

// ======================================================================
// Hidden trap: steel jaws under leaves, snaps shut
// ======================================================================
export function makeTrap(color) {
  const steel = std({ color: '#8a8f96', metalness: 0.85, roughness: 0.35 });
  const root = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 20), steel, V(0, 0.015, 0), root);
  const jaws = [-1, 1].map((s) => {
    const p = pivot(root, V(0, 0.03, 0));
    mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 16, Math.PI), steel, null, p, [0, s > 0 ? 0 : Math.PI, 0]);
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI + (s > 0 ? 0 : Math.PI);
      mesh(new THREE.ConeGeometry(0.02, 0.07, 4), steel, V(Math.cos(a) * 0.3, 0.035, -Math.sin(a) * 0.3), p);
    }
    p.rotation.x = s * 1.45;
    return p;
  });
  const leafMat = std({ color: '#7a5a2a', side: THREE.DoubleSide, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.35;
    mesh(new THREE.CircleGeometry(0.08, 5), leafMat, V(Math.cos(a) * r, 0.05 + Math.random() * 0.03, Math.sin(a) * r), root, [-Math.PI / 2 + (Math.random() - 0.5) * 0.5, 0, Math.random() * 3]);
  }
  const ring = mesh(new THREE.RingGeometry(0.36, 0.42, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide }), V(0, 0.02, 0), root, [-Math.PI / 2, 0, 0]);
  ring.castShadow = false;
  let snapT = -1;
  return {
    root,
    snap() { snapT = 0; },
    update(dt) {
      if (snapT < 0) return;
      snapT += dt;
      const k = Math.min(1, snapT / 0.12);
      jaws[0].rotation.x = lerp(-1.45, 0, k);
      jaws[1].rotation.x = lerp(1.45, 0, k);
    },
  };
}

// ======================================================================
// Scenery
// ======================================================================
// A leafy tree: textured trunk, a few branches and lumpy leaf clusters.
export function treeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 2.4, 8, 4);
  trunk.translate(0, 1.2, 0);
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) + Math.sin(y * 1.7) * 0.06);
  }
  trunk.computeVertexNormals();
  const clusters = [];
  const blob = (x, y, z, r) => {
    const g = new THREE.IcosahedronGeometry(r, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i));
      const n = 1 + Math.sin(v.x * 7) * 0.08 + Math.cos(v.y * 9) * 0.07 + Math.sin(v.z * 8) * 0.06;
      p.setXYZ(i, v.x * n + x, v.y * n * 0.85 + y, v.z * n + z);
    }
    g.computeVertexNormals();
    clusters.push(g);
  };
  blob(0, 2.9, 0, 1.15);
  blob(0.7, 2.5, 0.3, 0.8);
  blob(-0.6, 2.6, -0.3, 0.85);
  blob(0.1, 3.6, -0.2, 0.75);
  blob(-0.2, 2.4, 0.7, 0.7);
  const leaves = mergeGeos(clusters);
  return { trunk, leaves };
}

export function pineGeometries() {
  const trunk = new THREE.CylinderGeometry(0.1, 0.2, 1.4, 7);
  trunk.translate(0, 0.7, 0);
  const layers = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ConeGeometry(1.3 - i * 0.25, 1.4, 10, 2, true);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k);
      if (y < 0) { p.setX(k, p.getX(k) * (1 + Math.sin(k) * 0.12)); p.setZ(k, p.getZ(k) * (1 + Math.cos(k * 1.3) * 0.12)); p.setY(k, y - Math.abs(Math.sin(k * 2.1)) * 0.15); }
    }
    g.translate(0, 1.5 + i * 0.75, 0);
    g.computeVertexNormals();
    layers.push(g);
  }
  return { trunk, leaves: mergeGeos(layers) };
}

export function bushGeometry(seed = 1) {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + seed, r = 0.45 + (i % 3) * 0.12;
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.translate(Math.cos(a) * 0.45, r * 0.75, Math.sin(a) * 0.45);
    parts.push(g);
  }
  const g = mergeGeos(parts);
  g.computeVertexNormals();
  return g;
}

export function leafMaterial(color = '#4f8a3a') {
  const lt = leafTexture();
  const m = translucent(std({ color, map: lt.map, normalMap: lt.normalMap, roughnessMap: lt.roughnessMap, aoMap: lt.aoMap, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.9, flatShading: false }), '#b8ff6a', 0.7);
  m.userData.toonLift = 1.8; // leaves are dark green: the cartoon style paints them brighter
  return m;
}
export function barkMaterial() {
  const b = barkTextures();
  return std({ map: b.map, normalMap: b.normalMap, roughnessMap: b.roughnessMap, aoMap: b.aoMap, roughness: 0.95 });
}

// Merge non-indexed copies of geometries (keeps position, normal, uv).
export function mergeGeos(geos) {
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (const g of list) count += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = name === 'uv' ? 2 : 3;
    const arr = new Float32Array(count * size);
    let o = 0;
    for (const g of list) {
      const a = g.attributes[name];
      if (a) arr.set(a.array, o);
      o += g.attributes.position.count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

// ======================================================================
// Downloaded-model versions (same API as the hand-made ones)
// ======================================================================
const HEIGHT = 2.05;

// Our own wizard-school characters (invented for this game). Each is built from a free CC0
// body, recoloured, given a magician's hat, a staff and a little magical companion.
export const CHARACTERS = [
  { body: 'ranger', name: 'Rose Emberbriar', title: 'Ember Witch', mode: 'cloth', hide: ['Ranger_Bow'], staff: true, hatDy: 0.4, familiar: 'ember', hat: 'wide' },
  { body: 'warrior', name: 'Teal Stormwick', title: 'Storm Squire', mode: 'steel', hide: ['Warrior_Sword'], staff: true, hatDy: 0.36, familiar: 'wisp', hat: 'tall' },
  { body: 'cleric', name: 'Sunny Brightmask', title: 'Sun-Mask Alchemist', mode: 'light', hide: [], staff: false, hatDy: 0.42, familiar: 'sunbird', hat: 'crooked' },
  { body: 'wizard', name: 'Violet Nightquill', title: 'Moon Sage', hue: 0.62, width: 0.09, mode: 'hue', hide: [], staff: false, hatDy: 0.34, familiar: 'moondrake', hat: 'tall' },
];

function makeHat(style, color, glowMat) {
  const c = new THREE.Color(color);
  const hatMat = std({ color: c.clone().multiplyScalar(0.8), map: fabricTexture('#ffffff'), roughness: 0.85 });
  const band = std({ color: '#ffd36e', metalness: 0.7, roughness: 0.35 });
  const hat = new THREE.Group();
  const brim = style === 'wide' ? 0.55 : 0.42;
  mesh(new THREE.CylinderGeometry(brim, brim, 0.025, 32), hatMat, null, hat);
  mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.08, 24), band, V(0, 0.05, 0), hat);
  const h = style === 'tall' ? 0.5 : 0.36;
  mesh(new THREE.CylinderGeometry(0.13, 0.22, h, 24), hatMat, V(0, h / 2 + 0.04, 0), hat);
  const tip = pivot(hat, V(0, h + 0.04, 0));
  tip.rotation.x = style === 'crooked' ? -0.9 : -0.35;
  mesh(new THREE.ConeGeometry(0.13, 0.42, 24), hatMat, V(0, 0.19, 0), tip);
  if (style === 'crooked') {
    const t2 = pivot(tip, V(0, 0.38, 0)); t2.rotation.x = -0.6;
    mesh(new THREE.ConeGeometry(0.06, 0.22, 16), hatMat, V(0, 0.1, 0), t2);
    mesh(new THREE.SphereGeometry(0.045, 10, 8), glowMat, V(0, 0.22, 0), t2);
  }
  // charm on the band: star, moon, sun or flame
  mesh(new THREE.OctahedronGeometry(0.05), glowMat, V(0, 0.07, 0.24), hat);
  hat.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return hat;
}

// Little magical companions that float around their wizard.
function makeFamiliar(kind, color) {
  const g = new THREE.Group();
  const parts = {};
  if (kind === 'ember') {
    const m = std({ color: '#ffb347', emissive: '#ff6a00', emissiveIntensity: 2.5 });
    parts.core = mesh(new THREE.IcosahedronGeometry(0.11, 1), m, null, g);
    for (let i = 0; i < 3; i++) mesh(new THREE.ConeGeometry(0.06, 0.18, 6), m, V((i - 1) * 0.06, 0.12, 0), g, [0, 0, (i - 1) * 0.4]);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.02, 6, 4), std({ color: '#2a1000' }), V(0.04 * s, 0.02, 0.1), g);
    g.add(new THREE.PointLight('#ff8a30', 1.5, 3));
  } else if (kind === 'wisp') {
    const m = std({ color: '#9ff7ff', emissive: '#29d3e6', emissiveIntensity: 2, transparent: true, opacity: 0.8 });
    parts.core = mesh(new THREE.SphereGeometry(0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.8), m, null, g);
    parts.tent = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.tent.push(mesh(new THREE.CylinderGeometry(0.012, 0.004, 0.25, 5), m, V(Math.cos(a) * 0.07, -0.12, Math.sin(a) * 0.07), g));
    }
    g.add(new THREE.PointLight('#40e0ff', 1.2, 3));
  } else if (kind === 'sunbird') {
    const body = std({ color: '#ffcc33', emissive: '#ff9900', emissiveIntensity: 0.8 });
    const b = mesh(new THREE.SphereGeometry(0.09, 12, 10), body, null, g); b.scale.z = 1.4;
    mesh(new THREE.SphereGeometry(0.06, 10, 8), body, V(0, 0.06, 0.1), g);
    mesh(new THREE.ConeGeometry(0.02, 0.07, 6), std({ color: '#ff7a00' }), V(0, 0.05, 0.18), g, [Math.PI / 2, 0, 0]);
    parts.wings = [-1, 1].map((s) => {
      const w = pivot(g, V(0.07 * s, 0.02, 0));
      mesh(new THREE.BoxGeometry(0.2, 0.01, 0.09), std({ color: '#ffe066', emissive: '#ffaa00', emissiveIntensity: 0.6 }), V(0.1 * s, 0, 0), w);
      return w;
    });
    mesh(new THREE.ConeGeometry(0.05, 0.18, 6), body, V(0, 0, -0.17), g, [-Math.PI / 2, 0, 0]);
  } else {
    // moondrake: a tiny silver dragon
    const sc = std({ color: '#c9d2ff', emissive: '#5a62c8', emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.4 });
    const b = mesh(new THREE.SphereGeometry(0.08, 12, 10), sc, null, g); b.scale.set(0.8, 0.8, 1.6);
    const head = mesh(new THREE.SphereGeometry(0.06, 10, 8), sc, V(0, 0.06, 0.15), g); head.scale.z = 1.4;
    for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.012, 0.07, 5), sc, V(0.03 * s, 0.12, 0.13), g, [-0.4, 0, 0]);
    mesh(new THREE.ConeGeometry(0.03, 0.25, 6), sc, V(0, 0, -0.22), g, [-Math.PI / 2, 0, 0]);
    parts.wings = [-1, 1].map((s) => {
      const w = pivot(g, V(0.05 * s, 0.05, 0));
      const geo = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0.06), V(0.28 * s, 0.05, -0.02), V(0.1 * s, 0, -0.12)]);
      geo.computeVertexNormals();
      w.add(new THREE.Mesh(geo, std({ color: '#aeb8ff', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })));
      return w;
    });
    g.add(new THREE.PointLight('#aab4ff', 0.8, 2.5));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return {
    root: g,
    update(t, phase) {
      const a = t * 0.9 + phase;
      g.position.set(Math.cos(a) * 0.75, 1.9 + Math.sin(t * 2.3 + phase) * 0.12, Math.sin(a) * 0.75);
      g.rotation.y = -a;
      if (parts.wings) { const f = Math.sin(t * 18) * 0.7; parts.wings[0].rotation.z = f; parts.wings[1].rotation.z = -f; }
      if (parts.tent) parts.tent.forEach((m, i) => { m.rotation.x = Math.sin(t * 4 + i) * 0.4; });
      if (parts.core && kind === 'ember') parts.core.scale.setScalar(1 + Math.sin(t * 12) * 0.08);
    },
  };
}

function glbWizard(color, styleIdx) {
  let ch = CHARACTERS[styleIdx % CHARACTERS.length];
  if (!assets[ch.body]) ch = CHARACTERS[3];
  const inst = instance(ch.body, { size: HEIGHT, axis: 'y', clipsFrom: 'wizard' });
  const anim = animator(inst);
  const root = new THREE.Group();
  root.add(inst.model);
  // clothes in the player's colour
  inst.inner.traverse((o) => {
    if (o.isMesh && o.material.map && /_Texture/.test(o.material.name) && !/Staff|Sword|Bow|Dagger/.test(o.material.name)) {
      o.material.map = recolorTexture(o.material.map, color, ch.hue, ch.width, ch.mode);
      o.material.roughness = 0.85;
    }
  });
  for (const n of ch.hide) { const o = findNode(inst.inner, n); if (o) o.visible = false; }
  const glowMat = std({ color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5), emissive: color, emissiveIntensity: 2.5 });
  const hand = findNode(inst.inner, 'WeaponR', true);
  // a magic staff for the ones who don't carry one
  if (ch.staff && hand && assets.wizard) {
    const src = findNode(assets.wizard.scene, 'Wizard_Staff');
    if (src) { const st = src.clone(); st.traverse((o) => { if (o.isMesh) o.castShadow = true; }); hand.add(st); }
  }
  // borrow the item gear from the hand-made wizard and hang it on this one
  const proc = makeWizard(color, styleIdx, { procedural: true });
  const torso = new THREE.Group();
  torso.position.set(0, 0.95, 0);
  torso.scale.set(1.15, 1.05, 1.45);
  root.add(torso);
  const g = proc.gear;
  for (const k of ['wings', 'cane', 'crownSmall', 'trap']) torso.add(g[k]);
  for (const s of g.swords) torso.add(s);
  for (const pt of g.potions) torso.add(pt);
  root.add(g.crownBig);
  g.crownBig.position.y = HEIGHT + 0.25;
  const light = new THREE.PointLight(color, 0, 4);
  root.add(light);
  light.position.set(0.4, 1.6, 0.4);
  const headBone = findNode(inst.inner, 'Head', true);
  if (headBone) {
    const hat = makeHat(ch.hat, color, glowMat);
    inst.model.updateMatrixWorld(true);
    const hp = headBone.getWorldPosition(new THREE.Vector3());
    const want = new THREE.Vector3(hp.x, hp.y + ch.hatDy, hp.z + 0.02);
    headBone.add(hat);
    hat.position.copy(headBone.worldToLocal(want));
    hat.quaternion.copy(headBone.getWorldQuaternion(new THREE.Quaternion()).invert());
    hat.scale.setScalar(1 / headBone.getWorldScale(new THREE.Vector3()).x);
  }
  const fam = makeFamiliar(ch.familiar, color);
  root.add(fam.root);
  const famPhase = styleIdx * 1.7;
  let mode = 'idle', modeT = 0, sleeping = false;
  anim.play('Idle_Weapon', { fade: 0 });
  inst.mixer.update(Math.random() * 2);
  function play(action) {
    mode = action; modeT = 0;
    if (action === 'cast') { anim.play(Math.random() < 0.5 ? 'Spell1' : 'Spell2', { once: true, fade: 0.12 }); light.intensity = 6; }
    else if (action === 'hit') anim.play('RecieveHit', { once: true, fade: 0.08 });
    else if (action === 'cheer') anim.play('Spell2', { fade: 0.2 });
  }
  function setItems(p) {
    proc.setItems(p);
    const sleepy = !!(p.status && (p.status.type === 'asleep' || p.status.type === 'tripped'));
    if (sleepy && !sleeping) { sleeping = true; mode = 'sleep'; anim.play('Death', { once: true, clamp: true, fade: 0.3, speed: 0.6 }); }
    if (!sleepy && sleeping) { sleeping = false; mode = 'idle'; anim.play('Idle_Weapon', { fade: 0.4 }); }
  }
  function update(dt, t, moving) {
    modeT += dt;
    if (moving && mode !== 'walk' && mode !== 'cheer') { mode = 'walk'; anim.play('Run_Weapon', { fade: 0.1, speed: 1.2 }); }
    if (!moving && mode === 'walk') { mode = sleeping ? 'sleep' : 'idle'; anim.play(sleeping ? 'Death' : 'Idle_Weapon', { fade: 0.2, once: sleeping, clamp: sleeping }); }
    const done = (mode === 'cast' && modeT > 1.1) || (mode === 'hit' && modeT > 0.6) || (mode === 'cheer' && modeT > 3.5);
    if (done) { mode = 'idle'; anim.play(sleeping ? 'Death' : 'Idle_Weapon', { fade: 0.25, once: sleeping, clamp: sleeping }); }
    inst.mixer.update(dt);
    light.intensity = Math.max(0, light.intensity - dt * 8);
    glowMat.emissiveIntensity = 2 + Math.sin(t * 3) * 0.4;
    fam.update(t, famPhase);
    g.crownBig.rotation.y += dt * 1.5;
    g.crownBig.position.y = HEIGHT + 0.25 + Math.sin(t * 2) * 0.06;
    if (g.wings.visible) {
      const flap = mode === 'walk' ? Math.sin(t * 14) * 0.3 : Math.sin(t * 2) * 0.05;
      g.wings.w1.rotation.y = 0.5 + flap;
      g.wings['w-1'].rotation.y = -0.5 - flap;
    }
  }
  return { root, update, play, setItems, character: ch, get pose() { return mode + ':' + (anim.current ? anim.current.getClip().name : '') + (sleeping ? ':sleeping' : ''); } };
}

function glbCroc() {
  const inst = instance('crocodile', { size: 3.4 });
  const anim = animator(inst);
  const root = new THREE.Group();
  root.add(inst.model);
  // the model's head points down -z: turn it so "forward" is +z like the others
  inst.model.rotation.y = Math.PI;
  inst.inner.traverse((o) => { if (o.isMesh) { o.material.color.set('#7f9a5c'); o.material.roughness = 0.6; } });
  anim.play('idle-loop', { fade: 0 });
  inst.mixer.update(Math.random() * 2);
  let mode = 'idle', modeT = 0, walking = false;
  const home = new THREE.Vector3(), strike = new THREE.Vector3();
  function play(m, target) {
    mode = m; modeT = 0;
    if (target) strike.copy(target);
    if (m === 'attack') anim.play('attack', { once: true, fade: 0.1, speed: 0.6 });
  }
  function update(dt, t, moving) {
    modeT += dt;
    if (moving !== walking && mode !== 'attack') { walking = moving; anim.play(moving ? 'walk-loop' : 'idle-loop', { fade: 0.25 }); }
    let reach = 0;
    if (mode === 'attack') {
      if (modeT < 0.3) reach = modeT / 0.3;
      else if (modeT < 1.6) reach = 1 - (modeT - 0.3) / 1.3;
      else { mode = 'idle'; walking = false; anim.play('idle-loop', { fade: 0.3 }); }
      root.position.lerpVectors(home, strike, Math.max(0, reach) * 0.7);
    }
    inst.mixer.update(dt);
  }
  return { root, update, play, home };
}

function glbSpider(root, hang, body, inst) {
  const anim = animator(inst);
  body.add(inst.model);
  const thread = mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), std({ color: '#ffffff', transparent: true, opacity: 0.7 }), V(0, 0.5, 0), hang);
  anim.play('Spider_Idle', { fade: 0 });
  root.scale.setScalar(1.3);
  let mode = 'idle', modeT = 0;
  function play(m) {
    mode = m; modeT = 0;
    if (m === 'attack') anim.play('Spider_Attack', { fade: 0.1 });
  }
  function update(dt, t) {
    modeT += dt;
    let drop = 0;
    if (mode === 'attack') {
      if (modeT < 0.35) drop = (modeT / 0.35) ** 2;
      else if (modeT < 1.2) drop = 1;
      else if (modeT < 2.2) drop = 1 - (modeT - 1.2);
      else { mode = 'idle'; anim.play('Spider_Idle', { fade: 0.3 }); }
    } else if (mode === 'hurt') { drop = -0.3 * Math.sin(Math.min(1, modeT) * Math.PI); if (modeT > 1) mode = 'idle'; }
    body.position.y = -drop * 1.9 + Math.sin(t * 1.2) * 0.05;
    thread.scale.y = 1 + drop * 1.9;
    thread.position.y = 0.5 - drop * 0.95;
    hang.rotation.y = Math.sin(t * 0.4) * 0.4;
    inst.mixer.update(dt);
  }
  return { root, update, play };
}

// ======================================================================
// A dragon that flies around the island (our own design: ember-red scales,
// gold belly, glowing eyes, bat-like wings and a spiked tail)
// ======================================================================
export function makeDragon() {
  const sc = scaleTexture();
  const scales = std({ map: sc.map, normalMap: sc.normalMap, roughnessMap: sc.roughnessMap, aoMap: sc.aoMap, color: '#b8332a', roughness: 0.55, metalness: 0.1 });
  const belly = std({ color: '#e8b04a', roughness: 0.6 });
  const horn = std({ color: '#f3e6c8', roughness: 0.5 });
  const membrane = std({ color: '#7a1c1c', roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
  const eye = std({ color: '#ffe066', emissive: '#ffb000', emissiveIntensity: 3 });
  const root = new THREE.Group();
  const body = pivot(root);
  const torso = mesh(new THREE.SphereGeometry(0.9, 20, 14), scales, null, body);
  torso.scale.set(0.9, 0.8, 2.1);
  const bel = mesh(new THREE.SphereGeometry(0.82, 16, 10), belly, V(0, -0.12, 0.1), body);
  bel.scale.set(0.8, 0.7, 1.9);
  // neck chain and head
  const neck = [];
  let parent = pivot(body, V(0, 0.3, 1.6));
  for (let i = 0; i < 5; i++) {
    const s = pivot(parent, i ? V(0, 0.05, 0.42) : null);
    mesh(new THREE.SphereGeometry(0.42 - i * 0.04, 12, 10), scales, null, s).scale.z = 1.3;
    mesh(new THREE.ConeGeometry(0.08, 0.3, 5), horn, V(0, 0.38 - i * 0.03, 0), s, [-0.3, 0, 0]);
    neck.push(s);
    parent = s;
  }
  const head = pivot(parent, V(0, 0.08, 0.45));
  const skull = mesh(new THREE.SphereGeometry(0.36, 16, 12), scales, V(0, 0.02, 0.15), head);
  skull.scale.set(0.95, 0.7, 1.1);
  const snout = mesh(new THREE.SphereGeometry(0.26, 14, 10), scales, V(0, 0.0, 0.62), head); // snout
  snout.scale.set(0.95, 0.55, 1.6);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.04, 8, 6), std({ color: '#2a0a08' }), V(0.09 * s, 0.07, 1.0), head); // nostrils
  const jaw = pivot(head, V(0, -0.12, 0.2));
  const jm = mesh(new THREE.SphereGeometry(0.24, 12, 8), belly, V(0, -0.04, 0.42), jaw);
  jm.scale.set(0.85, 0.3, 1.8);
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.08, 10, 8), eye, V(0.27 * s, 0.12, 0.35), head);
    mesh(new THREE.ConeGeometry(0.07, 0.65, 6), horn, V(0.2 * s, 0.32, -0.15), head, [-1.0, 0, 0.25 * s]);
    mesh(new THREE.ConeGeometry(0.03, 0.12, 4), horn, V(0.14 * s, -0.08, 0.95), head, [Math.PI, 0, 0]);
  }
  const mouthLight = new THREE.PointLight('#ff7a1a', 0, 14);
  mouthLight.position.set(0, 0, 1.2);
  head.add(mouthLight);
  // wings: an arm bone with three finger spars and a membrane between them
  const wings = [-1, 1].map((s) => {
    const shoulder = pivot(body, V(0.6 * s, 0.55, 0.6));
    const arm = mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.2, 6), scales, V(1.1 * s, 0, 0), shoulder, [0, 0, Math.PI / 2]);
    void arm;
    const tipPivot = pivot(shoulder, V(2.2 * s, 0, 0));
    const pts = [V(0, 0, 0), V(2.6 * s, 0.2, -0.6), V(2.2 * s, 0, -1.8), V(1.2 * s, 0, -2.6), V(-2.0 * s, 0, -1.9), V(-2.2 * s, 0, -0.2)];
    for (let k = 1; k <= 3; k++) {
      const end = pts[k];
      const len = end.length();
      const spar = mesh(new THREE.CylinderGeometry(0.03, 0.06, len, 5), horn, end.clone().multiplyScalar(0.5), tipPivot);
      spar.quaternion.setFromUnitVectors(V(0, 1, 0), end.clone().normalize());
    }
    const shape = new THREE.BufferGeometry();
    const tri = [];
    for (let k = 1; k < pts.length - 1; k++) tri.push(pts[0], pts[k], pts[k + 1]);
    shape.setFromPoints(tri);
    shape.computeVertexNormals();
    const mem = new THREE.Mesh(shape, membrane);
    mem.castShadow = true;
    tipPivot.add(mem);
    // inner membrane from the body to the wrist
    const inner = new THREE.BufferGeometry().setFromPoints([V(-2.2 * s, 0, 0), V(0, 0, 0), V(-2.0 * s, 0, -1.9), V(-2.2 * s, 0, 0), V(-2.0 * s, 0, -1.9), V(-2.4 * s, -0.2, -1.6)]);
    inner.computeVertexNormals();
    tipPivot.add(new THREE.Mesh(inner, membrane));
    return { shoulder, tipPivot, s };
  });
  // tail
  const tail = [];
  parent = pivot(body, V(0, 0.05, -1.7));
  for (let i = 0; i < 9; i++) {
    const s = pivot(parent, i ? V(0, 0, -0.5) : null);
    const r = 0.38 * (1 - i / 10);
    mesh(new THREE.CylinderGeometry(r * 0.8, r, 0.55, 8), scales, V(0, 0, -0.25), s, [Math.PI / 2, 0, 0]);
    mesh(new THREE.ConeGeometry(0.06, 0.22, 4), horn, V(0, r + 0.05, -0.25), s);
    tail.push(s);
    parent = s;
  }
  mesh(new THREE.OctahedronGeometry(0.28), horn, V(0, 0, -0.4), parent).scale.set(0.4, 1, 1.4);
  // legs tucked under while flying
  for (const [x, z] of [[-0.55, 0.9], [0.55, 0.9], [-0.55, -0.9], [0.55, -0.9]]) {
    const leg = mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.8, 6), scales, V(x, -0.6, z), body, [0.9, 0, 0]);
    void leg;
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  let breath = 0;
  return {
    root, head, mouthLight,
    breathe() { breath = 1; },
    get breathing() { return breath > 0; },
    update(dt, t) {
      const flap = Math.sin(t * 3.2);
      for (const w of wings) {
        w.shoulder.rotation.z = w.s * (flap * 0.55 + 0.1);
        w.tipPivot.rotation.z = w.s * (Math.sin(t * 3.2 - 0.8) * 0.35);
      }
      body.position.y = -flap * 0.25;
      neck.forEach((s, i) => { s.rotation.x = -0.12 + Math.sin(t * 1.5 + i * 0.5) * 0.05; s.rotation.y = Math.sin(t * 0.7 + i * 0.4) * 0.06; });
      tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.12; s.rotation.x = 0.04; });
      breath = Math.max(0, breath - dt * 0.4);
      jaw.rotation.x = breath > 0 ? 0.6 : Math.max(0, Math.sin(t * 0.5) - 0.95) * 6;
      head.rotation.x = breath > 0 ? 0.35 : 0;
      mouthLight.intensity = breath > 0 ? 30 * breath : 0;
    },
  };
}
