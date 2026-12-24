// Painted festival art (PNG cutouts in public/festival-art/). Any picture that is there is
// placed in the storybook world as a camera-facing billboard; a missing picture is skipped,
// so the game works with none, some or all of them.
import * as THREE from 'three';

const BASE = './festival-art/';
const loader = new THREE.TextureLoader();

function load(name) {
  return new Promise((resolve) => {
    loader.load(`${BASE}${name}.png`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      resolve(t);
    }, undefined, () => resolve(null));
  });
}

// a painted picture standing on the ground, always turned to the camera
export function billboard(tex, height) {
  const mat = new THREE.SpriteMaterial({ map: tex, alphaTest: 0.4, transparent: true });
  const s = new THREE.Sprite(mat);
  const aspect = tex.image.width / tex.image.height;
  s.scale.set(height * aspect, height, 1);
  s.center.set(0.5, 0.02);
  return s;
}

const PROPS = [
  ['prop-snail-stall', 4.2], ['prop-lantern-tree', 5.5], ['prop-drum-frog', 3], ['prop-mushroom-house', 5],
  ['prop-fish-pond', 2.6], ['prop-cake-cart', 3.4], ['prop-bamboo', 6], ['prop-pine', 7],
];
const ITEMS = ['sword', 'wings', 'cane', 'boots', 'crown-shield', 'trap', 'potion-fire', 'potion-sleep', 'potion-pepper', 'chest', 'chest-open'];
// pictures with lanterns painted in them get a real warm light in the 3D world
const GLOWS = { 'prop-lantern-tree': [0, 0.55], 'prop-dragon-gate': [0, 0.55], 'prop-snail-stall': [0, 0.5], 'prop-mushroom-house': [0, 0.3] };

// the picture key for an item (type plus potion kind)
export function itemKey(type, kind) {
  if (type === 'shield') return 'item-crown-shield';
  if (type === 'potion') return `item-potion-${kind || 'fire'}`;
  return `item-${type}`;
}

export async function placeArt(world) {
  const group = world.festival;
  const names = [...PROPS.map((p) => p[0]), ...ITEMS.map((i) => `item-${i}`), 'backdrop-sky', 'prop-castle', 'prop-dragon-gate', 'prop-crystal-checkpoint', 'prop-portal', 'prop-signpost'];
  const tex = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await load(n)])));
  const have = names.filter((n) => tex[n]);
  world.artTex = tex;
  if (!have.length) return 0;
  let lights = 0;
  const glow = (s, n, h) => {
    const g = GLOWS[n];
    if (!g || lights >= 12) return;
    const l = new THREE.PointLight('#ffb060', 10, h * 2.2, 1.6);
    l.position.set(s.position.x, h * g[1], s.position.z);
    group.add(l); lights++;
  };

  // dusk backdrop
  if (tex['backdrop-sky']) {
    tex['backdrop-sky'].mapping = THREE.EquirectangularReflectionMapping;
    world.duskTex = tex['backdrop-sky'];
    if (world.story) world.scene.background = world.duskTex;
  }

  // items above their tiles: in the cartoon look the painted picture takes the place of the
  // 3D model; the realistic look keeps the 3D model (World.setStory switches them)
  for (const ti of world.tileItems || []) {
    const key = itemKey(ti.type);
    if (!tex[key]) continue;
    const s = billboard(tex[key], 1.6);
    s.position.y = -0.55;
    ti.g.add(s);
    ti.sprite = s;
    s.visible = !!world.story;
    ti.model.visible = !world.story;
  }

  // props: scattered around the island in free spots, near the road so you see them while playing
  const props = PROPS.filter(([n]) => tex[n]);
  if (props.length) {
    let k = 0;
    world.scatter(40, 3.2, 5, (x, z) => {
      const [n, h] = props[k++ % props.length];
      const s = billboard(tex[n], h * (0.85 + world.rand() * 0.3));
      s.position.set(x, 0, z);
      group.add(s);
      glow(s, n, h);
      world.reserved.push([x, z, 2]);
    });
  }
  // landmarks next to the checkpoints and the start
  for (const n of world.board.nodes) {
    const key = { checkpoint: 'prop-crystal-checkpoint', start: 'prop-dragon-gate', finish: 'prop-castle', portal: 'prop-portal', fork: 'prop-signpost' }[n.kind];
    if (!key || !tex[key]) continue;
    const s = billboard(tex[key], { 'prop-castle': 14, 'prop-portal': 3, 'prop-signpost': 2.6 }[key] || 4.5);
    const off = { 'prop-castle': 9, 'prop-portal': 2.2, 'prop-signpost': 1.8 }[key] || 3.2;
    s.position.set(n.x + Math.cos(n.heading - Math.PI / 2) * off, 0, n.z + Math.sin(n.heading - Math.PI / 2) * off);
    if (key === 'prop-castle') s.center.set(0.5, 0.12); // its pointed rock base sinks into the hill
    group.add(s);
    glow(s, key, 4.5);
  }

  // chests: the painted cat chest stands in for the 3D one (storybook look only)
  if (tex['item-chest']) {
    for (const ch of (world.chests || new Map()).values()) {
      const s = billboard(tex['item-chest'], 1.4);
      s.visible = false;
      ch.add(s);
      ch.userData.sprite = s;
    }
    world.setStory(world.story);
  }
  return have.length;
}

// ---------- painted creatures and magicians ----------
// Hazard kinds and wanderers map to their creature pictures (game ids stay the same).
const CREATURE = { bobcat: 'animal-bobcat', snake: 'animal-snake', crocodile: 'animal-crocodile', panther: 'animal-panther', jaguar: 'animal-panther', lion: 'animal-lion', spider: 'animal-spider' };
const CREATURE_H = { 'animal-lion': 3.2, 'animal-spider': 3.2, 'animal-crocodile': 2.4, 'animal-panther': 2.4 };
const MAGES = ['rose', 'teal', 'sunny', 'violet'];
// picture heights (each canvas is square with the feet 24 px above the bottom edge)
const MAGE_H = { rose: 2.3, teal: 2.45, sunny: 2.3, violet: 2.15 };
const POSES = ['idle', 'hop', 'cast', 'sleep', 'hit', 'back'];
let charTex = null;

export async function loadCharacters() {
  const names = [...new Set(Object.values(CREATURE))];
  for (const m of MAGES) for (const p of POSES) names.push(`mage-${m}-${p}`);
  names.push('fly-dragon', 'fly-lantern-whale');
  charTex = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await load(n)])));
  return names.filter((n) => charTex[n]).length;
}

// put a painted picture on a 3D character; in the storybook look the picture shows instead of the model
function dress(holder, model, tex, h) {
  if (holder.userData.art) return holder.userData.art;
  const s = billboard(tex, h);
  s.renderOrder = 2;
  holder.add(s);
  holder.userData.art = { sprite: s, model, h };
  return holder.userData.art;
}

const _v = new THREE.Vector3(), _f = new THREE.Vector3();
export function artFrame(world, camera, t) {
  if (!charTex) return;
  const on = !!world.story;
  // creatures sitting on danger tiles, and the ones wandering the rivers
  const creatures = [];
  for (const hs of world.hazardScenes.values()) creatures.push([hs.creature, hs.kind]);
  for (const o of world.wildlifeObjs.values()) creatures.push([o.c, o.kind || o.w?.kind]);
  for (const [c, kind] of creatures) {
    const key = CREATURE[kind];
    if (!c || !c.root || !key || !charTex[key]) continue;
    const a = dress(c.root, null, charTex[key], CREATURE_H[key] || 2.1);
    a.sprite.visible = on;
    for (const ch of c.root.children) if (ch !== a.sprite) ch.visible = !on;
    // a gentle breathing bob so they feel alive
    a.sprite.scale.y = a.h * (1 + Math.sin(t * 2.2 + c.root.id) * 0.03);
  }
  // flying friends: the painted dragon rides on the 3D dragon's path; a lantern whale drifts the other way
  const d = world.dragon;
  if (d && charTex['fly-dragon']) {
    const a = dress(d.root, null, charTex['fly-dragon'], 4.5);
    a.sprite.center.set(0.5, 0.5);
    a.sprite.visible = on;
    for (const ch of d.root.children) if (ch !== a.sprite) ch.visible = !on;
    if (camera && on) {
      // the picture faces right: mirror it when it flies to the left of the screen
      _v.set(Math.sin(d.root.rotation.y), 0, Math.cos(d.root.rotation.y));
      _f.setFromMatrixColumn(camera.matrixWorld, 0);
      const flip = _v.dot(_f) < 0 ? -1 : 1;
      const w = (a.h * a.sprite.material.map.image.width) / a.sprite.material.map.image.height;
      a.sprite.scale.set(w * flip, a.h, 1);
    }
  }
  if (charTex['fly-lantern-whale']) {
    if (!world.whale) {
      world.whale = billboard(charTex['fly-lantern-whale'], 6);
      world.whale.center.set(0.5, 0.5);
      world.whale.add(new THREE.PointLight('#ffc070', 30, 26, 1.4));
      world.whale.userData.prev = new THREE.Vector3();
      world.festival.add(world.whale);
    }
    const wh = world.whale, R = world.radius * 0.6, u = -t * 0.035;
    wh.userData.prev.copy(wh.position);
    wh.position.set(world.center.x + Math.cos(u) * R, 15 + Math.sin(t * 0.4) * 1.2, world.center.z + Math.sin(u) * R * 0.8);
    if (camera) {
      _v.copy(wh.position).sub(wh.userData.prev);
      _f.setFromMatrixColumn(camera.matrixWorld, 0);
      const flip = _v.dot(_f) < 0 ? -1 : 1;
      wh.scale.x = Math.abs(wh.scale.x) * flip;
    }
  }
  // the four magicians
  for (const pc of world.pieces) {
    if (!pc) continue;
    const name = MAGES[pc.player.idx % 4];
    if (!charTex[`mage-${name}-idle`]) continue;
    const idle = charTex[`mage-${name}-idle`];
    const fresh = !pc.holder.userData.art;
    const a = dress(pc.holder, pc.model, idle, MAGE_H[name]);
    if (fresh) {
      a.sprite.center.set(0.5, 24 / idle.image.height);
      if (name === 'violet') {
        // a soft glow around the floating crescent moon
        const glow = new THREE.PointLight('#ffe9a8', 4, 5, 1.6);
        glow.position.set(0, a.h * 1.05, 0.2);
        pc.holder.add(glow);
        a.glow = glow;
      }
    }
    if (a.glow) a.glow.visible = on;
    // the painted dragon gate stands in for the 3D arch, which would block the follow camera at the start
    if (on && world.startGate && world.artTex?.['prop-dragon-gate']) world.startGate.visible = false;
    pc.status.position.y = on ? a.h + 0.5 : 2.75;
    a.sprite.visible = on;
    pc.model.visible = !on;
    if (!on) continue;
    const pose = pc.wizard.pose || '';
    let p = 'idle';
    if (pose.includes('sleep')) p = 'sleep';
    else if (pose.startsWith('hit')) p = 'hit';
    else if (pose.startsWith('cast') || pose.startsWith('cheer')) p = 'cast';
    else if (pc.hopping) p = 'hop';
    else if (camera) {
      // seen from behind (the follow camera): show the back view
      pc.model.getWorldDirection(_f); _f.y = 0;
      _v.copy(pc.holder.position).sub(camera.position); _v.y = 0;
      if (_f.lengthSq() > 0 && _v.lengthSq() > 0 && _f.normalize().dot(_v.normalize()) > 0.55) p = 'back';
    }
    const tex = charTex[`mage-${name}-${p}`] || charTex[`mage-${name}-idle`];
    if (a.sprite.material.map !== tex) a.sprite.material.map = tex;
    // squash and stretch: a springy hop and a slow sleepy breath
    const k = pc.hopping ? 1 + Math.abs(Math.sin(t * 9)) * 0.08 : 1 + Math.sin(t * (p === 'sleep' ? 1.5 : 2.6) + pc.player.idx) * 0.025;
    const w = (a.h * tex.image.width) / tex.image.height;
    // the casting pictures face left: mirror them when the magician faces right on screen
    let flip = 1;
    if (p === 'cast' && camera) {
      pc.model.getWorldDirection(_f);
      _v.setFromMatrixColumn(camera.matrixWorld, 0);
      if (_f.dot(_v) > 0) flip = -1;
    }
    a.sprite.scale.set((flip * w) / Math.sqrt(k), a.h * k, 1);
  }
}
