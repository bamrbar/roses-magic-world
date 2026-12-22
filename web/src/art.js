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
  const names = [...PROPS.map((p) => p[0]), ...ITEMS.map((i) => `item-${i}`), 'backdrop-sky', 'prop-castle', 'prop-dragon-gate', 'prop-crystal-checkpoint'];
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

  // items above their tiles: the painted picture takes the place of the 3D model
  for (const ti of world.tileItems || []) {
    const key = itemKey(ti.type);
    if (!tex[key]) continue;
    const s = billboard(tex[key], 1.6);
    s.position.y = -0.4;
    ti.g.add(s);
    ti.model.visible = false;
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
    const key = n.kind === 'checkpoint' ? 'prop-crystal-checkpoint' : n.kind === 'start' ? 'prop-dragon-gate' : n.kind === 'finish' ? 'prop-castle' : null;
    if (!key || !tex[key]) continue;
    const s = billboard(tex[key], key === 'prop-castle' ? 14 : 4.5);
    const off = key === 'prop-castle' ? 9 : 3.2;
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
