// Online play with no game server: the host's own browser runs the match (the same room code the
// Node server uses), and friends connect straight to it over WebRTC. PeerJS's free public broker
// only introduces the browsers to each other; game messages go browser to browser.
import { Peer } from 'peerjs';
import { createRoomHost } from './room.js';

const PREFIX = 'roses-magic-world-v1-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const randomCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

// A link to one side of a game. onMessage gets every message the room sends this player.
// Returns { send(msg), close() }. onFail(text) reports a problem the player should see.
export function hostGame(data, board, first, { onMessage, onFail, onPeerLost }) {
  let peer = null;
  let room = null;
  let me = null;
  const deliver = (msg) => queueMicrotask(() => onMessage(msg));
  const link = {
    send: (msg) => { if (room && me) room.onMessage(me, msg); },
    close: () => { try { peer?.destroy(); } catch { /* already gone */ } },
  };
  let tries = 0;
  const open = () => {
    const code = randomCode();
    peer = new Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => {
      room = createRoomHost(data, board, { makeCode: () => code });
      me = room.newClient(deliver);
      room.onMessage(me, first);
    });
    peer.on('connection', (conn) => {
      let client = null;
      conn.on('open', () => { client = room.newClient((msg) => { if (conn.open) conn.send(msg); }); });
      conn.on('data', (m) => { if (client && m && typeof m === 'object') room.onMessage(client, m); });
      const gone = () => { if (client) { room.leave(client); client = null; onPeerLost?.(); } };
      conn.on('close', gone);
      conn.on('error', gone);
    });
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && tries++ < 5) { peer.destroy(); open(); return; }
      if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') onFail("Can't reach the online meeting point. Check the internet connection and try again.");
      else if (err.type === 'browser-incompatible') onFail('This browser cannot play online. Try Chrome, Edge or Safari.');
      else console.warn('peer', err.type, err.message);
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* destroyed */ } });
  };
  open();
  return link;
}

export function joinGame(code, first, { onMessage, onFail, onClosed }) {
  const peer = new Peer({ debug: 0 });
  let conn = null;
  let opened = false;
  const link = {
    send: (msg) => { if (conn?.open) conn.send(msg); },
    close: () => { try { peer.destroy(); } catch { /* already gone */ } },
  };
  const timer = setTimeout(() => { if (!opened) onFail('No answer from that game. Check the 4 letters, and that the host still has the game open.'); }, 15000);
  peer.on('open', () => {
    conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    conn.on('open', () => { opened = true; clearTimeout(timer); conn.send(first); });
    conn.on('data', (m) => onMessage(m));
    conn.on('close', () => onClosed?.());
  });
  peer.on('error', (err) => {
    clearTimeout(timer);
    if (err.type === 'peer-unavailable') onFail('No game with that code. Check the 4 letters, and that the host still has the game open.');
    else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') onFail("Can't reach the online meeting point. Check the internet connection and try again.");
    else if (err.type === 'browser-incompatible') onFail('This browser cannot play online. Try Chrome, Edge or Safari.');
    else if (!opened) onFail(`Could not connect (${err.type}).`);
  });
  return link;
}
