// Simple, readable bot rules (see docs/GAME-DESIGN.md > Bots).

export async function botPreRoll(game, p) {
  // 1. Any-time attacks: potion on the leading rival in range, cane on a rival ahead.
  for (const type of ['potion', 'cane']) {
    const options = p.items
      .map((it, k) => ({ it, k }))
      .filter(({ it }) => it.type === type)
      .sort((a, b) => b.it.tier - a.it.tier);
    if (!options.length) continue;
    const { k } = options[0];
    const chk = game.checkItem(p, k);
    if (!chk.ok) continue;
    const me = game.progressOf(p);
    const targets = chk.targets
      .filter((q) => game.progressOf(q) >= me - 1 && !q.status)
      .sort((a, b) => game.progressOf(b) - game.progressOf(a));
    if (targets.length && game.rng() < 0.8) {
      await game.useItem(p, k, targets[0]);
      await game.io.pause(500);
    }
  }

  // 2. One before-roll item: wings if the next checkpoint is far, boots, or a trap.
  const find = (type) => p.items.findIndex((it) => it.type === type);
  const w = find('wings');
  if (w >= 0 && game.checkItem(p, w).ok) {
    const target = game.wingsTarget(p, p.items[w].tier);
    const gain = game.node(target).progress - game.progressOf(p);
    if (gain >= 8) {
      await game.useItem(p, w);
      return true;
    }
  }
  const b = find('boots');
  if (b >= 0 && game.checkItem(p, b).ok) {
    await game.useItem(p, b);
    return false;
  }
  const t = find('trap');
  if (t >= 0 && game.checkItem(p, t).ok) {
    const me = game.progressOf(p);
    const chaser = game.players.some((q) => q !== p && me - game.progressOf(q) > 0 && me - game.progressOf(q) <= 6);
    if (chaser) await game.useItem(p, t);
  }
  return false;
}

export function botChooseFork(game, p, fork) {
  const worst = Math.max(0, ...fork.tiles
    .filter((t) => t.kind === 'hazard')
    .map((t) => game.data.hazards[t.hazard].swords));
  if (p.swords >= worst) return 'shortcut';
  if (p.shieldSteps > 0) return 'shortcut';
  return game.rng() < 0.3 ? 'shortcut' : 'main';
}

export function botWantsShield() {
  return true;
}
