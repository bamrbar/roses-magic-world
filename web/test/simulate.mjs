// Headless check: plays many all-bot games with the real rules engine.
// Run: node test/simulate.mjs [games]
import fs from 'node:fs';
import { buildBoard } from '../src/layout.js';
import { Game } from '../src/engine.js';

const data = JSON.parse(fs.readFileSync(new URL('../../shared/game-data.json', import.meta.url), 'utf8'));
const board = buildBoard(data);
const N = Number(process.argv[2] || 300);
const noop = () => {};
let rounds = [], wins = [0, 0, 0, 0], turns = 0, logs = 0, shortcutTaken = 0, events = {};
for (let g = 0; g < N; g++) {
  const io = {
    log: (t) => { logs++; const k = t.split(' ')[0]; events[k] = (events[k] || 0) + 1; if (t.includes('shortcut!')) shortcutTaken++; },
    onState: noop, announce: noop, focus: noop, pause: async () => {}, showRoll: async () => {},
    moveStep: async () => {}, teleport: async () => {}, fx: noop, duel: async () => {},
    onWildlife: noop, onWeather: noop, onTraps: noop, endPreRoll: noop, gameOver: noop,
    choose: async (p, t, x, opts) => opts[0].id, chooseFork: async () => 'main', waitForRoll: async () => 'roll',
  };
  const n = 2 + (g % 3);
  const setup = Array.from({ length: n }, (_, i) => ({ name: data.playerNames[i], color: data.playerColors[i], isBot: true }));
  const game = new Game(data, board, io, setup);
  const origTurn = game.takeTurn.bind(game);
  game.takeTurn = async (p) => { turns++; if (game.round > 400) throw new Error('game too long'); return origTurn(p); };
  await game.run();
  rounds.push(game.round);
  wins[game.winner.idx]++;
  if (game.places.length !== n || new Set(game.places).size !== n) throw new Error('bad standings');
}
rounds.sort((a, b) => a - b);
console.log(`${N} games OK. rounds: min ${rounds[0]}, median ${rounds[N >> 1]}, max ${rounds[N - 1]}`);
console.log('wins by seat', wins, 'shortcuts taken', shortcutTaken);
console.log('event counts', Object.entries(events).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => k + v).join(' '));
