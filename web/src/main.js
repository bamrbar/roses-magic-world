import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Toon } from './toon.js';
import { Effects } from './fx.js';
import data from '../../shared/game-data.json';
import { buildBoard } from './layout.js';
import { Game } from './engine.js';
import { World } from './world.js';
import { loadAssets } from './assets.js';
import { CHARACTERS } from './models.js';

// Shown on the start screen so it's easy to tell which version is open.
export const VERSION = 'Version 5 · 24 Dec 2026 · painted magicians, magic creatures and a festival night';
import { CameraRig } from './cameras.js';
import * as ui from './ui.js';
import { store } from './store.js';
import { applySnapshot } from './netstate.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';

const $ = (s) => document.querySelector(s);
// ?speed=8 in the address speeds everything up (for testing)
const SPEED = Math.max(0.25, Number(new URLSearchParams(location.search).get('speed')) || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / SPEED));

// ---------- renderer, world, cameras ----------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.75;

const board = buildBoard(data);
await loadAssets();
const world = new World(data, board, renderer);
const rig = new CameraRig(world, canvas);
rig.setView('board', true);

// ---------- glow and finishing (bloom on magic lights, soft vignette) ----------
// ?lite in the address turns it off for slow devices.
const LITE = new URLSearchParams(location.search).has('lite');
let composer = null, bloom = null, fx = null;
// Cartoon style: painted colours, ink outlines, paper. The 🎨 button switches it.
const toon = new Toon(world.scene);
if (!LITE) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  target.depthTexture = new THREE.DepthTexture(1, 1); // the cartoon ink lines read depth
  composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(world.scene, rig.camera));
  composer.addPass(toon.makePass(rig.camera));
  // movie effects: shading in corners, focus blur and motion blur (✨ button)
  fx = new Effects(world.scene, rig.camera, window.innerWidth, window.innerHeight);
  for (const p of fx.passes()) composer.addPass(p);
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.4, 3.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float d = distance(vUv, vec2(0.5));
        c.rgb *= mix(1.0, 0.78, smoothstep(0.45, 0.85, d));
        gl_FragColor = c;
      }`,
  }));
}

let game = null; // the real Game (local play) or a mirror of the server's Game (online)
let net = null; // online connection, or null for local play
let focusIdx = 0;
let rollResolve = null;
let lastSetup = null;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  rig.resize(w, h);
  if (composer) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
  }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------- render loop ----------
const clock = new THREE.Clock();
const tmpDir = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05) * SPEED;
  if (game) {
    const pc = world.pieces[focusIdx];
    if (pc) {
      const n = board.byId.get(pc.node);
      const nextId = n.next[0];
      const a = world.tilePos(n.id);
      if (nextId) tmpDir.copy(world.tilePos(nextId)).sub(a);
      else if (n.prev) tmpDir.copy(a).sub(world.tilePos(n.prev));
      let ahead = n;
      for (let i = 0; i < 3 && ahead.next.length; i++) ahead = board.byId.get(ahead.next[0]);
      const look = world.tilePos(ahead.id).add(new THREE.Vector3(0, 0.8, 0));
      if (ahead === n) look.add(tmpDir.clone().setLength(6));
      rig.setFocus(pc.holder.position, tmpDir, look);
    }
    // in POV you are the wizard, so hide your own piece
    world.pieces.forEach((p, i) => { if (p) p.holder.visible = !(rig.view === 'pov' && i === focusIdx); });
  } else if (rig.view === 'board') {
    // slow turntable behind the menu
    const c = rig.controls;
    const off = rig.persp.position.clone().sub(c.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.06);
    rig.persp.position.copy(c.target).add(off);
  }
  rig.update(dt);
  world.update(dt, rig.camera, rig.focus);
  toon.update(rig.camera);
  if (fx) {
    fx.setCamera(rig.camera);
    // keep sharp what the camera is looking at: the walking magician, or the spot you turned the camera to
    fx.focusPoint = rig.view === 'follow' || rig.view === 'pov' || !rig.controls ? rig.focus : rig.controls.target;
    if (fx.view !== rig.view) fx.setView(rig.view);
  }
  if (composer) {
    composer.passes[0].camera = rig.camera; // map view swaps cameras
    composer.render(dt);
  } else renderer.render(world.scene, rig.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- camera buttons ----------
function setView(v) {
  rig.setView(v);
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  store.set('rmw-view', v);
}
document.querySelectorAll('#views button').forEach((b) => b.addEventListener('click', () => { sfx.click(); setView(b.dataset.view); }));

// ---------- presenter: shows what the rules engine does ----------
// Local play: the engine calls these directly. Online: the server's engine sends the same
// calls as messages, and they are played back here in order.
const show = {
  log(text, tone) {
    ui.addLog(text, tone);
    if (tone === 'bad') sfx.bad();
  },
  onState(g) {
    ui.renderPlayers(g, onCardTap, mySeats());
    for (const p of g.players) world.updatePieceStatus(p);
    refreshButtons();
  },
  announce(text) { ui.banner(text); },
  focus(p) {
    focusIdx = p.idx;
    if (rig.view === '3d' || rig.view === 'pov') rig.recenter();
  },
  pause: (ms) => sleep(ms),
  waitForRoll() {
    return new Promise((resolve) => { rollResolve = resolve; refreshButtons(); });
  },
  endPreRoll(p, action) {
    if (rollResolve) { const r = rollResolve; rollResolve = null; r(action); }
  },
  async showRoll(p, face) {
    sfx.roll();
    await ui.rollDice(face, SPEED);
    sfx.land(face);
  },
  async moveStep(p, from, to) {
    const fast = (game.stepsPlanned || 0) > 8;
    sfx.step(stepCount++);
    await world.hop(p.idx, from, to, fast ? 0.24 : 0.36);
  },
  async teleport(p, to, kind) {
    if (kind === 'portal') sfx.portal(); else if (kind === 'fly') sfx.fly(); else sfx.bad();
    await world.flyTo(p.idx, to, kind);
  },
  fx(type, nodeId, extra) {
    world.fx(type, nodeId, extra);
    ({ chest: sfx.chest, hazard: sfx.hazard, win: sfx.win, duel: sfx.duel, shield: sfx.shield, potion: sfx.potion, trap: sfx.bad }[type] || (() => {}))();
  },
  // An item hits someone: fly the camera over, play the effect, say what happened, fly back.
  async spotlight(a, t, info) {
    const tp = world.pieces[t.idx], ap = world.pieces[a.idx];
    if (!tp) return;
    rig.startCinema(tp.holder.position, ap ? ap.holder.position : null);
    await sleep(650);
    if (info.item === 'potion') sfx.potion(); else sfx.bad();
    await world.itemShow(a.idx, t.idx, info);
    world.updatePieceStatus(t);
    await sleep(2300);
    rig.endCinema();
    await sleep(500);
  },
  async duel(a, d) {
    ui.banner(`⚡ ${a.name} vs ${d.name} ⚡`);
    world.duel(a.idx, d.idx);
    await sleep(1300);
  },
  async choose(p, title, text, options) {
    const id = await ui.showModal(title, ui.esc(text), options.map((o, i) => ({ ...o, primary: i === 0 })));
    return id ?? options[options.length - 1].id;
  },
  async chooseFork(p, fork) {
    const hz = fork.tiles.filter((t) => t.kind === 'hazard').map((t) => `${data.hazards[t.hazard].emoji} ${data.hazards[t.hazard].name} (${data.hazards[t.hazard].swords}🗡️)`);
    const mainSteps = fork.to - fork.from;
    const shortSteps = fork.tiles.length + 1;
    const skipped = data.board.checkpoints.filter((c) => c > fork.from && c < fork.to);
    const id = await ui.showModal(`🪧 ${p.name}: which way?`,
      `You have <b>${p.swords} 🗡️</b>. The shortcut rejoins the road at tile <b>${fork.to}</b>.`,
      [
        { id: 'main', emoji: '🛤️', label: 'Main Road', sub: `${mainSteps} steps to tile ${fork.to}${skipped.length ? `, passes checkpoint ${skipped.join(' & ')}` : ''}` },
        { id: 'shortcut', emoji: '⚡', label: `${fork.name} shortcut`, sub: `${shortSteps} steps. Danger: ${hz.join(', ') || 'unknown'}` },
      ]);
    return id || 'main';
  },
  onWildlife(g) { world.syncWildlife(g); },
  onWeather(g) {
    world.setWeather(g.weather);
    const w = [];
    if (g.weather.rain) w.push(`🌧️ ${g.weather.rain}`);
    if (g.weather.fog) w.push(`🌫️ ${g.weather.fog}`);
    $('#weather').textContent = w.join('  ');
  },
  onTraps(g) { world.syncTraps(g); },
  playerFinished(p, place) {
    sfx.fanfare();
    ui.banner(place === 1 ? `🏰 ${p.name} wins!` : `🏰 ${p.name} is ${['', '1st', '2nd', '3rd', '4th'][place]}!`);
    world.celebrate(p.idx);
  },
  gameOver(winner, g) {
    sfx.fanfare();
    setView('board'); // show the whole island and the castle
    refreshButtons();
    setTimeout(async () => {
      const order = g.standings();
      const list = order.map((p, i) => `<li><span>${['🥇', '🥈', '🥉', '4️⃣'][i]}</span><b style="color:${p.color}">${ui.esc(p.name)}</b> <span>${p.finished ? 'reached the castle' : `tile ${ui.esc(g.node(p.node).label)}`} · ${p.stats.chests} chests · ${p.stats.animals} creatures · ${p.stats.duelsWon} duels won</span></li>`).join('');
      const canRestart = !net || net.isHost;
      const modalEl = document.getElementById('modal');
      modalEl.classList.add('win-screen');
      const id = await ui.showModal(`🏰 ${winner.name} wins the race!`,
        `<div class="winner-pieces">🧙‍♀️👑</div><ul class="standings">${list}</ul>${canRestart ? '' : '<p>Waiting for the host to start another race…</p>'}`,
        [...(canRestart ? [{ id: 'again', label: 'Play again (same players)', primary: true }] : []), { id: 'menu', label: 'Back to menu' }]);
      modalEl.classList.remove('win-screen');
      if (id === 'again') { if (net) net.send({ t: 'again' }); else startLocal(lastSetup); } else if (id === 'menu') location.reload();
    }, 2200);
  },
};
let stepCount = 0;

// ---------- seats, bag and buttons ----------
function mySeats() {
  if (!game) return [];
  if (net) return net.seats.map((o, i) => (o === net.you ? i : -1)).filter((i) => i >= 0);
  return game.players.filter((p) => !p.isBot).map((p) => p.idx);
}

function onCardTap(p) {
  if (!game || game.over) return;
  if (!mySeats().includes(p.idx)) {
    ui.addLog(p.isBot ? `🤖 ${p.name} is a bot: its items are a secret!` : `🔒 Only ${p.name} can open their bag.`);
    return;
  }
  ui.openBag(game, p, afterItem);
}

function afterItem(res) {
  if (res && !res.ok && res.reason) ui.addLog(res.reason);
  refreshButtons();
}

// The bag button opens the bag of whoever is playing on this device right now.
function bagPlayer() {
  if (!game) return null;
  const mine = mySeats().map((i) => game.players[i]).filter((p) => !p.finished);
  return mine.find((p) => p === game.current) || mine[0] || null;
}

function refreshButtons() {
  if (!game) return;
  const p = game.current;
  if (game.over) {
    ui.rollButton({ enabled: false, label: `🏰 ${game.winner.name} wins!`, color: game.winner.color });
  } else if (rollResolve) {
    ui.rollButton({ enabled: !game.busy, label: `🎲 Roll, ${p.name}`, color: p.color, pulse: true });
  } else if (p.isBot && game.phase === 'preroll') {
    ui.rollButton({ enabled: false, label: `🤖 ${p.name} is thinking…`, color: p.color });
  } else if (net && !mySeats().includes(p.idx) && game.phase === 'preroll') {
    ui.rollButton({ enabled: false, label: `⏳ ${p.name}'s turn`, color: p.color });
  } else {
    ui.rollButton({ enabled: false, label: `${p.name}…`, color: p.color });
  }
  const owner = bagPlayer();
  $('#bag-count').textContent = owner ? owner.items.length : '–';
  $('#btn-bag').disabled = !owner;
  ui.renderBelt(game, owner, (k) => quickUse(owner, k));
}

// Tap an item on the belt to use it straight away (asks for a target if needed).
async function quickUse(p, k) {
  unlockAudio();
  await ui.useFromBelt(game, p, k, afterItem);
}

$('#btn-roll').addEventListener('click', () => {
  unlockAudio();
  if (rollResolve && game && !game.busy) {
    ui.closeModal();
    const r = rollResolve; rollResolve = null; r('roll');
    refreshButtons();
  }
});
$('#btn-bag').addEventListener('click', () => {
  unlockAudio();
  const p = bagPlayer();
  if (p) ui.openBag(game, p, afterItem);
});
$('#btn-help').addEventListener('click', () => ui.showModal('How to play', ui.rulesHTML(data), [{ id: 'ok', label: 'Got it!', primary: true }], { dismissable: true }));
// 🎨 picture style: cartoon (hand-drawn) or realistic; ?style=toon / ?style=real in the address also works
const styleParam = new URLSearchParams(location.search).get('style');
function setStyle(s) {
  toon.setEnabled(s === 'toon');
  world.setStory(s === 'toon');
  document.body.classList.toggle('toon', s === 'toon');
  $('#btn-style').title = s === 'toon' ? 'Picture style: Cartoon (tap for Realistic)' : 'Picture style: Realistic (tap for Cartoon)';
  store.set('rmw-look', s);
}
setStyle(styleParam === 'toon' || styleParam === 'real' ? styleParam : store.get('rmw-look') || 'toon');
$('#btn-style').addEventListener('click', () => setStyle(toon.enabled ? 'real' : 'toon'));
// ✨ movie effects: on by default on computers, off on phones (they are heavy); ?fx=on / ?fx=off also works
const fxParam = new URLSearchParams(location.search).get('fx');
const phone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
function setFx(on) {
  if (fx) fx.setEnabled(on);
  $('#btn-fx').classList.toggle('on', on);
  $('#btn-fx').title = on ? 'Movie effects: on (focus blur, motion blur, soft corner shading). Tap to turn off' : 'Movie effects: off. Tap to turn on';
  store.set('rmw-fx', on ? 'on' : 'off');
}
if (!fx) $('#btn-fx').hidden = true;
setFx(fxParam ? fxParam === 'on' : (store.get('rmw-fx') || (phone ? 'off' : 'on')) === 'on');
$('#btn-fx').addEventListener('click', () => { sfx.click(); setFx(!fx.enabled); });
$('#btn-sound').textContent = isMuted() ? '🔇' : '🔊';
$('#btn-sound').addEventListener('click', () => { unlockAudio(); $('#btn-sound').textContent = toggleMute() ? '🔇' : '🔊'; });
window.addEventListener('keydown', (e) => {
  if (!game || e.target.tagName === 'INPUT') return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!ui.modalOpen()) $('#btn-roll').click(); }
  const v = { Digit1: '3d', Digit2: 'follow', Digit3: 'board', Digit4: 'map', Digit5: 'pov' }[e.code];
  if (v) setView(v);
  if (e.code === 'KeyB') $('#btn-bag').click();
});

// ---------- starting a game (shared by local and online) ----------
function enterGame(setup, g) {
  ui.closeModal();
  for (const id of ['#setup', '#lobby']) $(id).classList.add('hidden');
  $('#hud').classList.remove('hidden');
  $('#log').innerHTML = '';
  $('#players').innerHTML = '';
  rollResolve = null;
  world.resetPieces();
  game = g;
  for (const p of game.players) world.addPiece(p);
  world.syncWildlife(game);
  world.syncTraps(game);
  world.setWeather(game.weather);
  $('#weather').textContent = '';
  focusIdx = 0;
  setView('3d'); // every game starts in 3D; the buttons still switch views during play
  show.onState(game);
}

function startLocal(setup) {
  lastSetup = setup;
  const g = new Game(data, board, show, setup);
  enterGame(setup, g);
  g.run().catch((err) => {
    console.error(err);
    ui.addLog(`Something went wrong: ${err.message}`, 'bad');
  });
}

// ---------- menu: this device ----------
const saved = JSON.parse(store.get('rmw-setup') || 'null');
let seatCount = saved?.length || 4;
const seats = data.playerNames.map((name, i) => ({
  name: saved?.[i]?.name || name,
  color: data.playerColors[i],
  isBot: saved?.[i] ? saved[i].isBot : i > 0,
}));

function renderSeats() {
  const list = $('#seat-list');
  list.innerHTML = '';
  for (let i = 0; i < seatCount; i++) {
    const s = seats[i];
    const row = document.createElement('div');
    row.className = 'seat';
    const ch = CHARACTERS[i];
    row.innerHTML = `<div class="dot" style="background:${s.color}"></div>
      <div class="who"><input maxlength="12" value="${ui.esc(s.name)}" aria-label="Player ${i + 1} name" /><small>as ${ch.name}, ${ch.title}</small></div>
      <div class="kind"><button data-k="h" class="${s.isBot ? '' : 'on'}">🙂 Person</button><button data-k="b" class="${s.isBot ? 'on' : ''}">🤖 Bot</button></div>`;
    row.querySelector('input').addEventListener('input', (e) => { s.name = e.target.value; });
    row.querySelectorAll('.kind button').forEach((b) => b.addEventListener('click', () => { s.isBot = b.dataset.k === 'b'; renderSeats(); }));
    list.appendChild(row);
  }
  document.querySelectorAll('#count-btns button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === seatCount));
}
document.querySelectorAll('#count-btns button').forEach((b) => b.addEventListener('click', () => { seatCount = Number(b.dataset.n); renderSeats(); }));
renderSeats();
{
  const v = document.createElement('p');
  v.className = 'ver';
  v.textContent = VERSION;
  $('#setup .setup-card').appendChild(v);
}
$('#btn-rules').addEventListener('click', async () => {
  $('#setup').classList.add('hidden');
  await ui.showModal('How to play', ui.rulesHTML(data), [{ id: 'ok', label: 'Got it!', primary: true }], { dismissable: true });
  $('#setup').classList.remove('hidden');
});
$('#btn-start').addEventListener('click', () => {
  unlockAudio();
  const setup = seats.slice(0, seatCount).map((s, i) => ({ ...s, name: (s.name || '').trim() || data.playerNames[i] }));
  store.set('rmw-setup', JSON.stringify(setup));
  startLocal(setup);
});

// ---------- menu: online ----------
function tab(online) {
  $('#tab-local').classList.toggle('on', !online);
  $('#tab-online').classList.toggle('on', online);
  $('#local-panel').classList.toggle('hidden', online);
  $('#online-panel').classList.toggle('hidden', !online);
}
$('#tab-local').addEventListener('click', () => tab(false));
$('#tab-online').addEventListener('click', () => tab(true));
$('#net-name').value = store.get('rmw-net-name') || '';
const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) { tab(true); $('#net-code').value = urlRoom.toUpperCase(); }

function wsUrl() {
  // dev server (Vite) talks to the game server on port 8787; the built game is served by it directly
  if (import.meta.env.DEV) return `ws://${location.hostname}:8787/ws`;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function netName() {
  const n = $('#net-name').value.trim();
  if (!n) { $('#net-status').textContent = 'Type your name first.'; $('#net-name').focus(); return null; }
  store.set('rmw-net-name', n);
  return n;
}

// The free website has no game server, so there the host's browser runs the game and friends
// connect to it directly. The Node server (npm run online) still works for Wi-Fi play.
const useDirect = new URLSearchParams(location.search).has('p2p') || (!import.meta.env.DEV && location.port !== '8787');

function onNetMessage(m) {
  if (m.t === 'error') { $('#net-status').textContent = m.text; return; }
  if (m.t === 'lobby') { showLobby(m); return; }
  if (m.t === 'seats') { net.seats = m.seats; if (game) show.onState(game); return; }
  // everything else plays back in order, so animations never overlap
  net.queue = net.queue.then(() => handle(m)).catch((err) => console.error(err));
}

async function connect(first) {
  $('#net-status').textContent = 'Connecting…';
  net = { you: null, seats: [], isHost: false, queue: Promise.resolve(), asks: new Map(), send: () => {} };
  if (useDirect) {
    const { hostGame, joinGame } = await import('./p2p.js');
    const fail = (text) => { $('#net-status').textContent = text; if (game) ui.addLog(`🔌 ${text}`, 'bad'); };
    const link = first.t === 'create'
      ? hostGame(data, board, first, { onMessage: onNetMessage, onFail: fail })
      : joinGame(first.code, first, { onMessage: onNetMessage, onFail: fail, onClosed: () => { if (game) ui.addLog('🔌 Lost connection to the host. The game stops if the host closes their page.', 'bad'); } });
    net.send = link.send;
    return;
  }
  let ws;
  try { ws = new WebSocket(wsUrl()); } catch { $('#net-status').textContent = 'Online play needs the game server (see README).'; return; }
  net.ws = ws;
  net.send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  ws.onopen = () => net.send(first);
  ws.onerror = () => { $('#net-status').textContent = "Can't reach the game server. Is it running? (npm start)"; };
  ws.onclose = () => { if (game) ui.addLog('🔌 Lost connection to the game server.', 'bad'); };
  ws.onmessage = (ev) => onNetMessage(JSON.parse(ev.data));
}

$('#btn-create').addEventListener('click', () => { unlockAudio(); const n = netName(); if (n) connect({ t: 'create', name: n }); });
$('#btn-join').addEventListener('click', () => {
  unlockAudio();
  const n = netName();
  const code = $('#net-code').value.trim().toUpperCase();
  if (!n) return;
  if (code.length !== 4) { $('#net-status').textContent = 'The game code has 4 letters.'; return; }
  connect({ t: 'join', name: n, code });
});

function showLobby(m) {
  net.you = m.you;
  net.isHost = m.host === m.you;
  if (m.started) return;
  $('#setup').classList.add('hidden');
  $('#hud').classList.add('hidden');
  $('#lobby').classList.remove('hidden');
  $('#lobby-code').textContent = m.code;
  $('#lobby-addr').textContent = useDirect
    ? `Friends open ${location.host}${location.pathname} and join with this code. Keep this page open: your browser runs the game.`
    : location.hostname === 'localhost' ? 'Friends on your Wi-Fi need this computer\'s network address (shown in the server window).' : `Address: ${location.host}`;
  const cnt = $('#lobby-count');
  cnt.innerHTML = '';
  $('#lobby-count-row').classList.toggle('hidden', !net.isHost);
  for (const n of [2, 3, 4]) {
    const b = document.createElement('button');
    b.textContent = n;
    b.className = n === m.count ? 'on' : '';
    b.onclick = () => net.send({ t: 'seat', count: n });
    cnt.appendChild(b);
  }
  cnt.id = 'lobby-count';
  cnt.classList.add('count-btns-like');
  const list = $('#lobby-seats');
  list.innerHTML = '';
  m.seats.forEach((s, i) => {
    const row = document.createElement('div');
    row.className = 'seat';
    const who = s.kind === 'person' ? `${ui.esc(s.name)}${s.owner === m.you ? ' (you)' : ''}` : s.kind === 'bot' ? '🤖 Bot' : 'Open seat';
    const sub = s.kind === 'open' ? 'waiting for a friend (becomes a bot if empty)' : s.kind === 'bot' ? 'computer player' : s.online ? 'joined' : 'offline';
    row.innerHTML = `<div class="dot" style="background:${s.color}"></div><div class="who">${who}<small>${sub}</small></div>`;
    if (net.isHost && s.kind !== 'person') {
      const b = document.createElement('button');
      b.className = 'tog';
      b.textContent = s.kind === 'bot' ? 'Make open' : 'Make bot';
      b.onclick = () => net.send({ t: 'seat', index: i });
      row.appendChild(b);
    }
    list.appendChild(row);
  });
  $('#btn-lobby-start').classList.toggle('hidden', !net.isHost);
  $('#lobby-wait').textContent = net.isHost ? '' : 'Waiting for the host to start the race…';
}
$('#btn-lobby-start').addEventListener('click', () => { unlockAudio(); net.send({ t: 'start' }); });
$('#btn-lobby-leave').addEventListener('click', () => location.reload());

// Play back one message from the server.
async function handle(m) {
  if (m.t === 'start') {
    net.seats = m.seats;
    const mirror = new Game(data, board, show, m.setup);
    applySnapshot(mirror, m.snap);
    // items are used on the server: send the request there
    mirror.useItem = async (p, k, target) => {
      net.send({ t: 'item', seat: p.idx, k, target: target ? target.idx : null });
      return { ok: true };
    };
    enterGame(m.setup, mirror);
    return;
  }
  if (!game) return;
  if (m.t === 'state') {
    applySnapshot(game, m.snap);
    world.syncPieces(game);
    show.onState(game);
    return;
  }
  if (m.t === 'ask') { answerAsk(m); return; }
  if (m.t !== 'ev') return;
  const P = (i) => game.players[i];
  const a = m.a || [];
  switch (m.e) {
    case 'log': show.log(a[0], a[1]); break;
    case 'announce': show.announce(a[0]); break;
    case 'focus': show.focus(P(a[0])); break;
    case 'showRoll': await show.showRoll(P(a[0]), a[1]); break;
    case 'moveStep': await show.moveStep(P(a[0]), a[1], a[2]); break;
    case 'teleport': await show.teleport(P(a[0]), a[1], a[2]); break;
    case 'fx': show.fx(a[0], a[1], a[2]); break;
    case 'duel': await show.duel(P(a[0]), P(a[1]), a[2], a[3]); break;
    case 'spotlight': await show.spotlight(P(a[0]), P(a[1]), a[2]); break;
    case 'wildlife': show.onWildlife(game); break;
    case 'weather': show.onWeather(game); break;
    case 'traps': show.onTraps(game); break;
    case 'finished': show.playerFinished(P(a[0]), a[1]); break;
    case 'gameOver': show.gameOver(game.winner, game); break;
    case 'closeAsk': {
      const pend = net.asks.get(a[0]);
      if (pend) { net.asks.delete(a[0]); pend.cancel(); }
      break;
    }
    case 'waiting': refreshButtons(); break;
    default: break;
  }
}

// The server asks this device a question (roll now? which road? use a shield?).
function answerAsk(m) {
  const reply = (value) => { if (net.asks.has(m.id)) { net.asks.delete(m.id); net.send({ t: 'answer', id: m.id, value }); } };
  const p = game.players[m.seat];
  if (m.kind === 'roll') {
    net.asks.set(m.id, { cancel: () => { rollResolve = null; refreshButtons(); } });
    show.focus(p);
    rollResolve = (v) => reply(v);
    refreshButtons();
  } else if (m.kind === 'fork') {
    net.asks.set(m.id, { cancel: () => ui.closeModal() });
    const fork = data.board.forks.find((f) => f.id === m.fork);
    show.chooseFork(p, fork).then(reply);
  } else if (m.kind === 'choose') {
    net.asks.set(m.id, { cancel: () => ui.closeModal() });
    show.choose(p, m.title, m.text, m.options).then(reply);
  }
}

// ---------- offline / install support ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// handy for debugging in the browser console
window.__rmw = { get game() { return game; }, get net() { return net; }, world, rig, board, show };
