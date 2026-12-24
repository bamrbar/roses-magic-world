// DOM side of the game: player cards, log, banner, dice, modals, bag and rules.
import { roman } from './engine.js';

const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- modal ----------
let modalResolve = null;
export function showModal(title, bodyHTML, options, { dismissable = false } = {}) {
  if (modalResolve) { const r = modalResolve; modalResolve = null; r(null); }
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = bodyHTML || '';
  const box = $('#modal-options');
  box.innerHTML = '';
  const modal = $('#modal');
  modal.classList.remove('hidden');
  return new Promise((resolve) => {
    modalResolve = resolve;
    const finish = (id) => {
      if (modalResolve !== resolve) return;
      modalResolve = null;
      modal.classList.add('hidden');
      resolve(id);
    };
    for (const o of options) {
      const b = document.createElement('button');
      b.className = 'opt' + (o.primary ? ' primary' : '');
      b.disabled = !!o.disabled;
      b.innerHTML = `${o.emoji ? `<span class="em">${o.emoji}</span>` : ''}<span>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>`;
      b.onclick = () => finish(o.id);
      box.appendChild(b);
    }
    modal.onclick = (e) => { if (dismissable && e.target === modal) finish(null); };
  });
}
export function closeModal() {
  if (modalResolve) { const r = modalResolve; modalResolve = null; r(null); }
  $('#modal').classList.add('hidden');
}
export function modalOpen() { return !$('#modal').classList.contains('hidden'); }

// ---------- player cards ----------
export function renderPlayers(game, onCard, mine = []) {
  const box = $('#players');
  if (box.children.length !== game.players.length) {
    box.innerHTML = '';
    for (const p of game.players) {
      const d = document.createElement('div');
      d.className = 'pcard';
      d.style.setProperty('--pc', p.color);
      d.innerHTML = `<div class="dot"></div><div><div class="nm"></div><div class="st"></div></div>`;
      d.onclick = () => onCard(p);
      box.appendChild(d);
    }
  }
  game.players.forEach((p, i) => {
    const d = box.children[i];
    d.classList.toggle('turn', game.current === p && !game.over);
    d.classList.toggle('me', mine.includes(p.idx) && mine.length < game.players.length);
    d.classList.toggle('done', !!p.finished);
    d.querySelector('.dot').textContent = p.isBot ? '🤖' : esc(p.name[0] || '?');
    d.querySelector('.nm').textContent = p.name;
    const node = game.node(p.node);
    const where = p.finished ? `🏰 ${['', '1st', '2nd', '3rd', '4th'][p.place] || ''}` : node.branch === 'main' ? node.label : `${node.label} (shortcut)`;
    const bits = [`📍<b>${esc(where)}</b>`, `🗡️<b>${p.swords}</b>`, `🎒<b>${p.items.length}</b>`];
    if (p.shieldSteps > 0) bits.push(`👑${p.shieldSteps}`);
    if (p.status) bits.push(`${{ burned: '🔥', asleep: '💤', sneezing: '🌶️', tripped: '🪤' }[p.status.type]}${p.status.turns}`);
    if (p.slowed) bits.push('🐌');
    if (p.bootsMult > 1) bits.push(`👢x${p.bootsMult}`);
    d.querySelector('.st').innerHTML = bits.join(' ');
  });
}

// ---------- log ----------
export function addLog(text, tone = 'info') {
  const box = $('#log');
  const d = document.createElement('div');
  d.className = tone;
  d.textContent = text;
  box.appendChild(d);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  [...box.children].forEach((c, i) => c.classList.toggle('old', i < box.children.length - 2));
  clearTimeout(d._t);
}

// ---------- banner ----------
export function banner(text) {
  const b = $('#banner');
  b.textContent = text;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
}

// ---------- dice ----------
const FACE_ROT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
let spins = 0;
export function rollDice(face, speed = 1) {
  const wrap = $('#dice-wrap');
  const dice = $('#dice');
  wrap.classList.remove('hidden');
  spins += 2;
  const [rx, ry] = FACE_ROT[face];
  dice.style.transform = `rotateX(${rx + 360 * spins}deg) rotateY(${ry + 360 * spins}deg)`;
  return new Promise((r) => setTimeout(() => {
    setTimeout(() => wrap.classList.add('hidden'), 650 / speed);
    r();
  }, 1050 / speed));
}

// ---------- bag ----------
export async function openBag(game, p, onUsed) {
  const body = [];
  body.push(`<div class="swords-line">🗡️ Swords: <b>${p.swords}</b> / ${game.data.items.sword.stackMax}${p.shieldSteps > 0 ? ` &nbsp; 👑 Shield: <b>${p.shieldSteps}</b> steps` : ''}</div>`);
  if (!p.items.length) body.push('<p>No items yet. Land on 🎁 chests and item tiles to find some!</p>');
  const options = p.items.map((it, k) => {
    const chk = game.checkItem(p, k);
    const def = game.data.items[it.type];
    const emoji = it.type === 'potion' ? game.data.potionKinds[it.kind].emoji : def.emoji;
    return {
      id: String(k),
      emoji,
      label: game.itemName(it).replace(/^\S+\s/, ''),
      sub: chk.ok ? describeItem(game, it) : chk.reason,
      disabled: !chk.ok,
    };
  });
  options.push({ id: 'close', label: 'Close' });
  const pick = await showModal(`🎒 ${p.name}'s bag`, body.join(''), options, { dismissable: true });
  if (pick === null || pick === 'close') return;
  const k = Number(pick);
  const chk = game.checkItem(p, k);
  if (!chk.ok) return;
  let target = null;
  if (chk.targets) {
    const me = game.progressOf(p);
    const tPick = await showModal('Choose a rival', `Who gets the <b>${esc(game.itemName(p.items[k]))}</b>?`,
      [...chk.targets.map((q) => {
        const d = Math.round(game.progressOf(q) - me);
        return { id: String(q.idx), label: q.name, sub: d === 0 ? 'same tile' : d > 0 ? `${d} tiles ahead` : `${-d} tiles behind`, emoji: '🧙' };
      }), { id: 'cancel', label: 'Cancel' }], { dismissable: true });
    if (tPick === null || tPick === 'cancel') return;
    target = game.players[Number(tPick)];
  }
  const res = await game.useItem(p, k, target);
  if (onUsed) onUsed(res);
}

export function describeItem(game, it) {
  const d = game.data.items;
  switch (it.type) {
    case 'potion': return `Any rival (not on a safe tile) loses ${it.tier} turn${it.tier > 1 ? 's' : ''}. ${game.data.potionKinds[it.kind].note}`;
    case 'wings': return `Fly to the ${['', '1st', '2nd', '3rd', '4th', '5th'][it.tier]} checkpoint ahead (replaces your roll).`;
    case 'cane': return `Knock any rival (not on a safe tile) back ${d.cane.knockback[it.tier - 1]} tiles.`;
    case 'boots': return `Next roll x${d.boots.multiplier[it.tier - 1]}.`;
    case 'shield': return `Blocks the next bad thing for ${d.shield.steps} steps.`;
    case 'trap': return 'Hide it here: the next rival to stop here loses a turn.';
    default: return '';
  }
}

// ---------- item belt: the items of whoever plays on this device, always on screen ----------
export function itemEmoji(game, it) {
  return it.type === 'potion' ? game.data.potionKinds[it.kind].emoji : game.data.items[it.type].emoji;
}

export function renderBelt(game, p, onUse) {
  const belt = document.querySelector('#belt');
  belt.innerHTML = '';
  if (!p || p.finished) return;
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = `${p.name}: 🗡️${p.swords}`;
  belt.appendChild(who);
  p.items.forEach((it, k) => {
    const chk = game.checkItem(p, k);
    const b = document.createElement('button');
    b.innerHTML = `${itemEmoji(game, it)}${game.data.items[it.type].tiers ? `<b>${roman(it.tier)}</b>` : ''}`;
    const note = `${game.itemName(it)}: ${chk.ok ? describeItem(game, it) : chk.reason}`;
    b.dataset.tip = note; // shown at once as a bubble when you point at it (see style.css)
    b.setAttribute('aria-label', note);
    b.classList.toggle('ready', chk.ok);
    b.onclick = () => onUse(k);
    belt.appendChild(b);
  });
}

export async function useFromBelt(game, p, k, onUsed) {
  const it = p.items[k];
  if (!it) return;
  const chk = game.checkItem(p, k);
  if (!chk.ok) {
    await showModal(game.itemName(it), `${esc(describeItem(game, it))}<br><br><b>${esc(chk.reason)}</b>`, [{ id: 'ok', label: 'OK', primary: true }], { dismissable: true });
    return;
  }
  let target = null;
  if (chk.targets) {
    const me = game.progressOf(p);
    const tPick = await showModal(`Use ${game.itemName(it)}`, `${esc(describeItem(game, it))}<br>Who gets it?`,
      [...chk.targets.map((q) => {
        const d = Math.round(game.progressOf(q) - me);
        return { id: String(q.idx), label: q.name, sub: d === 0 ? 'same tile' : d > 0 ? `${d} tiles ahead` : `${-d} tiles behind`, emoji: '🧙' };
      }), { id: 'cancel', label: 'Cancel' }], { dismissable: true });
    if (tPick === null || tPick === 'cancel') return;
    target = game.players[Number(tPick)];
  } else {
    const ok = await showModal(`Use ${game.itemName(it)}?`, esc(describeItem(game, it)), [{ id: 'yes', label: 'Use it', primary: true }, { id: 'no', label: 'Not now' }], { dismissable: true });
    if (ok !== 'yes') return;
  }
  const res = await game.useItem(p, k, target);
  if (onUsed) onUsed(res);
}

// ---------- rules ----------
export function rulesHTML(data) {
  const hz = Object.values(data.hazards).map((h) => `<tr><td>${h.emoji} ${h.name}</td><td>${h.swords} 🗡️</td></tr>`).join('');
  return `<div class="rules">
  <p>Race your wizard along the winding road from the start gate to <b>Rose's Castle at tile 100</b>. First one there wins, and the race goes on for 2nd, 3rd and 4th place!</p>
  <h3>Your turn</h3>
  <ul>
    <li>Before rolling you may use <b>one</b> 🪽 Wings, 👢 Boots or 🪤 Trap.</li>
    <li>🧪 Potions, 🦯 Canes and 👑 Shields work <b>any time</b>, even on a rival's turn: tap your card at the top to open your bag.</li>
    <li>Roll the die and hop forward. At a 🪧 signpost choose the safe <b>Main Road</b> or a risky <b>Shortcut</b>.</li>
  </ul>
  <h3>Tiles</h3>
  <ul>
    <li>🎁 Mystery Chest: a random item. Players at the back get better ones.</li>
    <li>💎 Safe Checkpoint: nobody can hurt you here. Knock-backs send you to the nearest one behind you.</li>
    <li>🌀 Portal: flings you 3 to 10 tiles, usually forward.</li>
    <li>Animals need swords. Without enough you're chased back to a checkpoint.</li>
  </ul>
  <table>${hz}</table>
  <h3>Wildlife, duels and weather</h3>
  <ul>
    <li>🐊🐆 Wandering crocodiles and jaguars patrol the rivers. Near one, your roll is halved. Spend 2 swords or a potion to get past.</li>
    <li>⚡ Stop on a rival's tile for a <b>Wizard Duel</b>: swords + potion tiers. Both lose their swords; the loser flies back to a checkpoint.</li>
    <li>🌧️ Rainstorms make every roll -1. 🌫️ River fog makes rolls -1 on river tiles.</li>
  </ul>
  <h3>Cameras</h3>
  <ul><li>🧭 3D shows the wizard from above, 🧙 Follow walks right behind them, 🎲 Board shows the whole island, 🗺️ Map is a flat map, 👁️ POV is through your wizard's eyes. Drag to look around, pinch to zoom.</li></ul>
  </div>`;
}

export function rollButton({ enabled, label, color, pulse }) {
  const b = $('#btn-roll');
  b.disabled = !enabled;
  b.textContent = label;
  if (color) b.style.setProperty('--pc', color);
  b.classList.toggle('pulse', !!pulse);
}

export { roman };
