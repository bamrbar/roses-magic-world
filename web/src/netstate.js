// Turning a Game into plain JSON and back, for network play.
// The server runs the real Game; each browser keeps a "mirror" Game that only holds state.

const PLAYER_FIELDS = ['name', 'color', 'isBot', 'node', 'swords', 'items', 'status', 'shieldSteps', 'bootsMult', 'slowed', 'preRollUsed', 'finished', 'place', 'stats'];

export function snapshot(game) {
  return {
    players: game.players.map((p) => Object.fromEntries(PLAYER_FIELDS.map((k) => [k, p[k] ?? null]))),
    turn: game.turn,
    round: game.round,
    phase: game.phase,
    acceptingItems: game.acceptingItems,
    busy: game.busy,
    traps: [...game.traps.entries()],
    wildlife: game.wildlife.map((w) => ({ i: w.i, dir: w.dir, clearedUntil: w.clearedUntil })),
    weather: { ...game.weather },
    winner: game.winner ? game.winner.idx : null,
    places: game.places.map((p) => p.idx),
    over: game.over,
    stepsPlanned: game.stepsPlanned || 0,
  };
}

export function applySnapshot(game, s) {
  s.players.forEach((src, i) => {
    const p = game.players[i];
    for (const k of PLAYER_FIELDS) p[k] = src[k] ?? (k === 'place' ? undefined : p[k]);
  });
  game.turn = s.turn;
  game.round = s.round;
  game.phase = s.phase;
  game.acceptingItems = s.acceptingItems;
  game.busy = s.busy;
  game.traps = new Map(s.traps);
  s.wildlife.forEach((w, i) => Object.assign(game.wildlife[i], w));
  game.weather = { ...s.weather };
  game.winner = s.winner === null ? null : game.players[s.winner];
  game.places = s.places.map((i) => game.players[i]);
  game.over = s.over;
  game.stepsPlanned = s.stepsPlanned;
}

// How long each animation takes on screen (ms), so the server waits for players to see it.
export const TIMING = {
  spotlight: 3900,
  roll: 1150,
  hop: 260,
  hopFast: 170,
  duel: 1300,
  portal: 950,
  fly: (dist) => Math.min(1800, 600 + dist * 30) + 50,
};
