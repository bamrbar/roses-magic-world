// Rose's Magic World: online rooms.
// Runs every online match with the real rules engine. The same code runs inside the Node game
// server (players connect with WebSockets) and inside the host's browser on the free website
// (players connect straight to the host's browser).
//
// A "client" is any object with { id, name, room, send(msg) }.

import { Game } from './engine.js';
import { snapshot, TIMING } from './netstate.js';

export function createRoomHost(data, board, { makeCode: customCode } = {}) {
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let nextClientId = 1;
const rooms = new Map(); // code -> room

function makeCode() {
  if (customCode) return customCode();
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
}

function send(client, msg) { client.send(msg); }
function broadcast(room, msg) { for (const c of room.clients.values()) send(c, msg); }

function lobbyInfo(room) {
  return {
    t: 'lobby',
    code: room.code,
    host: room.hostId,
    started: !!room.game,
    count: room.count,
    seats: room.seats.slice(0, room.count).map((s) => ({ name: s.name, color: s.color, kind: s.kind, owner: s.owner, online: s.owner ? room.clients.has(s.owner) : false })),
  };
}
function sendLobby(room) { const info = lobbyInfo(room); for (const c of room.clients.values()) send(c, { ...info, you: c.id }); }

function createRoom(client, name) {
  const room = {
    code: makeCode(),
    hostId: client.id,
    clients: new Map(),
    count: 4,
    seats: data.playerNames.map((n, i) => ({ name: n, color: data.playerColors[i], kind: 'open', owner: null })),
    game: null,
    asks: new Map(), // ask id -> { seat, resolve, kind }
    askId: 1,
  };
  rooms.set(room.code, room);
  joinRoom(client, room, name);
  return room;
}

function joinRoom(client, room, name) {
  room.clients.set(client.id, client);
  client.room = room;
  client.name = (name || 'Wizard').slice(0, 12);
  // reclaim a seat with the same name (reconnect), else take an open seat
  let seat = room.seats.findIndex((s, i) => i < room.count && s.owner && !room.clients.has(s.owner) && s.name === client.name);
  if (seat < 0 && !room.game) seat = room.seats.findIndex((s, i) => i < room.count && s.kind === 'open');
  if (seat >= 0) {
    const s = room.seats[seat];
    s.owner = client.id; s.kind = 'person'; s.name = client.name;
    if (room.game) {
      room.game.players[seat].isBot = false;
      broadcast(room, { t: 'ev', e: 'log', a: [`🔌 ${client.name} is back.`, 'good'] });
      send(client, { t: 'start', data: null, setup: room.setup, snap: snapshot(room.game), seats: seatOwners(room) });
      broadcast(room, { t: 'seats', seats: seatOwners(room) });
      // re-send any question that was waiting for this seat
      for (const [id, a] of room.asks) if (a.seat === seat) send(client, { t: 'ask', id, ...a.msg });
    }
  }
  sendLobby(room);
}

function seatOwners(room) { return room.seats.slice(0, room.count).map((s) => s.owner); }

function leave(client) {
  const room = client.room;
  if (!room) return;
  room.clients.delete(client.id);
  const seat = room.seats.findIndex((s) => s.owner === client.id);
  if (room.game && seat >= 0) {
    // a bot takes over until they come back
    room.game.players[seat].isBot = true;
    broadcast(room, { t: 'ev', e: 'log', a: [`🔌 ${client.name} left: a bot plays for them until they rejoin with the same name.`, 'bad'] });
    for (const [id, a] of room.asks) if (a.seat === seat) { room.asks.delete(id); a.resolve(a.fallback); }
    broadcast(room, { t: 'seats', seats: seatOwners(room) });
  } else if (seat >= 0) {
    room.seats[seat].owner = null;
    room.seats[seat].kind = 'open';
    room.seats[seat].name = data.playerNames[seat];
  }
  if (room.hostId === client.id) {
    const next = room.clients.keys().next();
    room.hostId = next.done ? null : next.value;
  }
  if (!room.clients.size) { room.closed = true; rooms.delete(room.code); return; }
  sendLobby(room);
}

// ---------- a match ----------
function ask(room, seat, msg, fallback) {
  const id = room.askId++;
  return new Promise((resolve) => {
    room.asks.set(id, { seat, resolve, msg, fallback });
    const owner = room.seats[seat].owner;
    const c = owner && room.clients.get(owner);
    if (!c) { room.asks.delete(id); resolve(fallback); return; }
    send(c, { t: 'ask', id, ...msg });
    broadcast(room, { t: 'ev', e: 'waiting', a: [seat, msg.kind] });
  });
}

function startMatch(room) {
  // empty seats become bots
  const setup = room.seats.slice(0, room.count).map((s, i) => ({
    name: s.kind === 'open' ? `${data.playerNames[i]} 🤖` : s.name,
    color: s.color,
    isBot: s.kind !== 'person',
  }));
  room.setup = setup;
  const ev = (e, ...a) => broadcast(room, { t: 'ev', e, a });
  const state = () => broadcast(room, { t: 'state', snap: snapshot(room.game) });
  const io = {
    log: (text, tone) => ev('log', text, tone),
    onState: () => state(),
    announce: (text) => ev('announce', text),
    focus: (p) => ev('focus', p.idx),
    pause: (ms) => sleep(ms),
    async waitForRoll(p) {
      room.rollAsk = ask(room, p.idx, { kind: 'roll', seat: p.idx }, 'roll');
      const v = await room.rollAsk;
      room.rollAsk = null;
      return v;
    },
    endPreRoll(p, action) {
      for (const [id, a] of room.asks) if (a.msg.kind === 'roll' && a.seat === p.idx) { room.asks.delete(id); a.resolve(action); ev('closeAsk', id); }
    },
    async showRoll(p, face) { ev('showRoll', p.idx, face); await sleep(TIMING.roll); },
    async moveStep(p, from, to) {
      ev('moveStep', p.idx, from, to);
      await sleep((room.game.stepsPlanned || 0) > 8 ? TIMING.hopFast : TIMING.hop);
    },
    async teleport(p, to, kind) {
      const a = board.byId.get(p.node), b = board.byId.get(to);
      ev('teleport', p.idx, to, kind);
      await sleep(kind === 'portal' ? TIMING.portal : TIMING.fly(Math.hypot(a.x - b.x, a.z - b.z)));
    },
    fx: (type, nodeId, extra) => ev('fx', type, nodeId, extra ?? null),
    async duel(a, d, sa, sd) { ev('duel', a.idx, d.idx, sa, sd); await sleep(TIMING.duel); },
    async spotlight(a, t, info) { state(); ev('spotlight', a.idx, t.idx, info); await sleep(TIMING.spotlight); },
    choose: (p, title, text, options) => ask(room, p.idx, { kind: 'choose', seat: p.idx, title, text, options }, options[options.length - 1].id),
    chooseFork: (p, fork) => ask(room, p.idx, { kind: 'fork', seat: p.idx, fork: fork.id }, 'main'),
    onWildlife: () => { state(); ev('wildlife'); },
    onWeather: () => { state(); ev('weather'); },
    onTraps: () => { state(); ev('traps'); },
    playerFinished: (p, place) => ev('finished', p.idx, place),
    gameOver: () => { state(); ev('gameOver'); },
  };
  room.game = new Game(data, board, io, setup);
  broadcast(room, { t: 'start', setup, snap: snapshot(room.game), seats: seatOwners(room) });
  sendLobby(room);
  setTimeout(() => {
    room.game.run().catch((err) => { console.error(err); ev('log', `Server error: ${err.message}`, 'bad'); });
  }, 1200);
}


function newClient(sendFn) {
  return { id: `c${nextClientId++}`, room: null, name: '', send: sendFn };
}

async function onMessage(client, m) {
    const room = client.room;
    switch (m.t) {
      case 'create': {
        if (room) leave(client);
        createRoom(client, m.name);
        break;
      }
      case 'join': {
        const r = rooms.get(String(m.code || '').toUpperCase().trim());
        if (!r) { send(client, { t: 'error', text: 'No game with that code. Check the 4 letters.' }); return; }
        if (r.game && !r.seats.some((s, i) => i < r.count && s.owner && !r.clients.has(s.owner) && s.name === (m.name || '').slice(0, 12))) {
          send(client, { t: 'error', text: 'That game has already started. To rejoin, use the same name you played with.' });
          return;
        }
        if (room) leave(client);
        joinRoom(client, r, m.name);
        break;
      }
      case 'seat': { // host edits the lobby
        if (!room || room.game || room.hostId !== client.id) return;
        if (m.count) room.count = Math.max(2, Math.min(4, m.count | 0));
        if (m.index !== undefined) {
          const s = room.seats[m.index];
          if (s && !s.owner) { s.kind = s.kind === 'bot' ? 'open' : 'bot'; s.name = data.playerNames[m.index] + (s.kind === 'bot' ? ' 🤖' : ''); }
        }
        sendLobby(room);
        break;
      }
      case 'start': {
        if (!room || room.game || room.hostId !== client.id) return;
        startMatch(room);
        break;
      }
      case 'answer': {
        if (!room) return;
        const a = room.asks.get(m.id);
        if (!a || room.seats[a.seat].owner !== client.id) return;
        room.asks.delete(m.id);
        a.resolve(m.value);
        broadcast(room, { t: 'ev', e: 'closeAsk', a: [m.id] });
        break;
      }
      case 'item': {
        if (!room || !room.game) return;
        const seat = m.seat | 0;
        if (room.seats[seat]?.owner !== client.id) return;
        const g = room.game;
        const p = g.players[seat];
        const target = m.target === null || m.target === undefined ? null : g.players[m.target];
        const res = await g.useItem(p, m.k | 0, target);
        if (!res.ok) send(client, { t: 'ev', e: 'log', a: [res.reason, 'info'] });
        broadcast(room, { t: 'state', snap: snapshot(g) });
        break;
      }
      case 'again': {
        if (!room || room.hostId !== client.id || !room.game?.over) return;
        startMatch(room);
        break;
      }
      default: break;
    }
}

return { rooms, newClient, onMessage, leave };
}
