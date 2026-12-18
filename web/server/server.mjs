// Rose's Magic World: network game server.
// Serves the built game (dist/) and runs every online match with the real rules engine.
// Players on other computers open http://<this-computer>:8787 and join with a room code.
//
//   npm run build && npm start         (port 8787, or set PORT)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { buildBoard } from '../src/layout.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(here, '../../shared/game-data.json'), 'utf8'));
const board = buildBoard(data);
const DIST = path.join(here, '../dist');
const PORT = Number(process.env.PORT) || 8787;

// ---------- static files ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.hdr': 'application/octet-stream', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  let file = path.normalize(path.join(DIST, url === '/' ? 'index.html' : url));
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end('Run "npm run build" first.'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

import { createRoomHost } from '../src/room.js';
const host = createRoomHost(data, board);

// ---------- websocket ----------
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  const client = host.newClient((msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    host.onMessage(client, m);
  });
  ws.on('close', () => host.leave(client));
});
server.listen(PORT, () => {
  const nets = Object.values(require_os().networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal);
  console.log(`Rose's Magic World server on port ${PORT}`);
  console.log(`  This computer:   http://localhost:${PORT}`);
  for (const n of nets) console.log(`  Other computers: http://${n.address}:${PORT}`);
});

import os from 'node:os';
function require_os() { return os; }
