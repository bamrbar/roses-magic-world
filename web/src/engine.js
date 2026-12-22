// Rose's Magic World: rules engine.
// No three.js and no DOM here. The engine talks to the screen through an `io`
// object (see main.js) so the same rules can be tested in Node, and ported to Luau.

import { botPreRoll, botChooseFork, botWantsShield } from './bot.js';

const SAFE = new Set(['start', 'checkpoint', 'finish']);
const PRE_ROLL_ONLY = new Set(['wings', 'boots', 'trap']);

const STATUS_WORD = { asleep: 'asleep', burned: 'on fire', sneezing: 'sneezing' };

export class Game {
  constructor(data, board, io, setup, rng = Math.random) {
    this.data = data;
    this.board = board;
    this.io = io;
    this.rng = rng;
    this.players = setup.map((s, i) => ({
      idx: i,
      name: s.name,
      color: s.color,
      isBot: !!s.isBot,
      node: board.startId,
      swords: 0,
      items: [],
      status: null, // {type:'burned'|'asleep'|'sneezing'|'tripped', turns}
      shieldSteps: 0,
      bootsMult: 1,
      slowed: false,
      preRollUsed: false,
      finished: false,
      stats: { chests: 0, duelsWon: 0, animals: 0 },
    }));
    this.turn = 0;
    this.round = 1;
    this.phase = 'setup'; // setup | preroll | moving | resolving | over
    this.acceptingItems = false;
    this.traps = new Map(); // nodeId -> owner idx
    this.wildlife = data.wildlife.map((w) => ({ ...w, i: 0, dir: 1, clearedUntil: 0 }));
    this.weather = { rain: 0, fog: 0 };
    this.winner = null; // first to finish
    this.places = []; // finishing order
    this.over = false;
    this.busy = false;
  }

  // ---------- helpers ----------
  node(id) { return this.board.byId.get(id); }
  get current() { return this.players[this.turn]; }
  isSafe(id) { return SAFE.has(this.node(id).kind); }
  progressOf(p) { return this.node(p.node).progress; }
  rollDie() { return 1 + Math.floor(this.rng() * this.data.dice.sides); }
  randInt(a, b) { return a + Math.floor(this.rng() * (b - a + 1)); }
  log(text, tone = 'info') { this.io.log(text, tone); }
  changed() { this.io.onState(this); }

  ranking() {
    return [...this.players].sort((a, b) => this.progressOf(b) - this.progressOf(a));
  }

  // Nearest checkpoint (or the start) at or behind a node, walking back along the road.
  lastSafe(id) {
    let n = this.node(id).prev ? this.node(this.node(id).prev) : this.node(id);
    while (n && n.kind !== 'checkpoint' && n.kind !== 'start') n = n.prev ? this.node(n.prev) : null;
    return n ? n.id : this.board.startId;
  }

  wildlifeAt(id) {
    return this.wildlife.find((w) => w.clearedUntil <= this.round && w.patrol[w.i] === id);
  }

  wildlifeNear(id) {
    const r = this.data.wildlifeRules.slowRange;
    return this.wildlife.find((w) => {
      if (w.clearedUntil > this.round) return false;
      const k = w.patrol.indexOf(id);
      return k >= 0 && Math.abs(k - w.i) <= r;
    });
  }

  rivalsInRange(p, range) {
    const mine = this.progressOf(p);
    return this.players.filter((q) => q !== p && !q.finished && !this.isSafe(q.node)
      && Math.abs(this.progressOf(q) - mine) <= range);
  }

  // ---------- main loop ----------
  async run() {
    this.phase = 'preroll';
    this.changed();
    this.io.announce(`${this.current.name} goes first!`);
    while (!this.over) {
      if (!this.current.finished) await this.takeTurn(this.current);
      if (this.over) break;
      this.turn = (this.turn + 1) % this.players.length;
      if (this.turn === 0) await this.endRound();
      this.changed();
    }
    this.phase = 'over';
    this.changed();
    this.io.gameOver(this.winner, this);
  }

  async takeTurn(p) {
    p.preRollUsed = false;
    this.io.focus(p);

    if (p.status) {
      const st = p.status;
      st.turns -= 1;
      const icon = { burned: '🔥', asleep: '💤', sneezing: '🌶️', tripped: '🪤' }[st.type] || '😵';
      this.log(`${icon} ${p.name} is ${st.type} and skips this turn${st.turns > 0 ? ` (${st.turns} more)` : ''}.`, 'bad');
      if (st.turns <= 0) p.status = null;
      this.changed();
      await this.io.pause(900);
      return;
    }

    // Slowed by nearby wildlife at the start of the turn.
    const near = this.wildlifeNear(p.node);
    if (near && !this.isSafe(p.node) && !p.slowed) {
      if (await this.harm(p, `${near.emoji} The ${near.name} prowls next to ${p.name}`, 'slow')) {
        p.slowed = true;
        this.log(`🐌 ${p.name} is slowed by the ${near.name}: roll will be halved.`, 'bad');
      }
    }

    // ---- before rolling ----
    this.phase = 'preroll';
    this.acceptingItems = true;
    this.changed();
    let flew = false;
    if (p.isBot) {
      await this.io.pause(700); // give people a moment to react with any-time items
      if (this.over) return;
      flew = await botPreRoll(this, p);
      await this.io.pause(300);
    } else {
      const action = await this.io.waitForRoll(p, this); // UI can call useItem() meanwhile
      flew = action === 'flew';
    }
    this.acceptingItems = false;
    if (this.over) return;
    if (p.flewThisTurn) { flew = true; p.flewThisTurn = false; }
    if (flew) { await this.resolveLanding(p); return; }

    // ---- roll ----
    this.phase = 'moving';
    this.changed();
    const face = this.rollDie();
    await this.io.showRoll(p, face);
    let steps = face;
    const notes = [];
    if (p.bootsMult > 1) { steps *= p.bootsMult; notes.push(`👢x${p.bootsMult}`); p.bootsMult = 1; }
    if (p.slowed) { steps = Math.ceil(steps / 2); notes.push('🐌 halved'); p.slowed = false; }
    if (this.weather.rain > 0) { steps -= this.data.weather.rainRollPenalty; notes.push('🌧️ -1'); }
    if (this.weather.fog > 0 && this.node(p.node).zone === 'river') { steps -= this.data.weather.fogRollPenalty; notes.push('🌫️ -1'); }
    steps = Math.max(1, steps);
    this.stepsPlanned = steps;
    this.log(`🎲 ${p.name} rolled ${face}${notes.length ? ` (${notes.join(', ')}) → moves ${steps}` : ''}.`);

    // ---- move ----
    for (let s = 0; s < steps; s++) {
      const here = this.node(p.node);
      if (!here.next.length) break;
      let nextId = here.next[0];
      if (here.next.length > 1) nextId = await this.chooseFork(p, here);
      await this.io.moveStep(p, here.id, nextId);
      p.node = nextId;
      if (p.shieldSteps > 0) {
        p.shieldSteps -= 1;
        if (p.shieldSteps === 0) this.log(`👑 ${p.name}'s Crown Shield fades.`);
      }
      this.changed();
      if (p.node === this.board.finishId) {
        this.win(p);
        return;
      }
    }
    await this.resolveLanding(p);
  }

  async chooseFork(p, here) {
    const fork = this.data.board.forks.find((f) => f.id === here.fork);
    const choice = p.isBot ? botChooseFork(this, p, fork) : await this.io.chooseFork(p, fork);
    const nextId = choice === 'shortcut' ? here.next[1] : here.next[0];
    this.log(choice === 'shortcut'
      ? `🪧 ${p.name} takes the ${fork.name} shortcut!`
      : `🪧 ${p.name} stays on the Main Road.`);
    return nextId;
  }

  win(p) {
    p.finished = true;
    p.status = null;
    p.slowed = false;
    p.shieldSteps = 0;
    this.places.push(p);
    p.place = this.places.length;
    if (!this.winner) this.winner = p;
    const words = ['', 'wins', 'comes 2nd', 'comes 3rd', 'comes 4th'];
    this.log(`🏰 ${p.name} reached Rose's Castle and ${words[p.place]}!`, 'good');
    if (this.io.playerFinished) this.io.playerFinished(p, p.place, this);
    const left = this.players.filter((q) => !q.finished);
    // Stop when one wizard is left, or when only bots are still racing.
    const peopleLeft = left.some((q) => !q.isBot);
    const anyPeople = this.players.some((q) => !q.isBot);
    if (left.length <= 1 || (anyPeople && !peopleLeft)) {
      for (const q of [...left].sort((a, b) => this.progressOf(b) - this.progressOf(a))) {
        this.places.push(q);
        q.place = this.places.length;
      }
      this.over = true;
    }
    this.changed();
  }

  // Final standings: finishers first, then everyone else by how far they got.
  standings() {
    const rest = this.players.filter((q) => !this.places.includes(q)).sort((a, b) => this.progressOf(b) - this.progressOf(a));
    return [...this.places, ...rest];
  }

  // ---------- landing ----------
  async resolveLanding(p, fromPortal = false) {
    this.phase = 'resolving';
    const n = this.node(p.node);

    // 1. hidden trap
    const owner = this.traps.get(n.id);
    if (owner !== undefined && owner !== p.idx) {
      this.traps.delete(n.id);
      this.io.fx('trap', n.id);
      this.io.onTraps(this);
      if (await this.harm(p, `🪤 ${p.name} steps on ${this.players[owner].name}'s Hidden Trap`, 'trap')) {
        p.status = { type: 'tripped', turns: this.data.items.trap.skipTurns };
        this.log(`🪤 ${p.name} is tripped by ${this.players[owner].name}'s trap and loses a turn!`, 'bad');
      }
      this.changed();
    }

    // 2. wandering wildlife on this tile
    const w = this.wildlifeAt(n.id);
    if (w && !this.isSafe(n.id)) await this.meetWildlife(p, w);

    // 3. the tile itself
    switch (n.kind) {
      case 'chest': await this.openChest(p); break;
      case 'item': await this.pickupItem(p, n.item); break;
      case 'hazard': await this.fightHazard(p, n.hazard); break;
      case 'portal':
        if (!fromPortal) { await this.usePortal(p); return; }
        break;
      case 'checkpoint': this.log(`💎 ${p.name} rests at Safe Checkpoint ${n.label}.`); break;
      default: break;
    }

    // 4. duel
    if (!this.isSafe(p.node)) {
      const rival = this.players.find((q) => q !== p && !q.finished && q.node === p.node);
      if (rival) await this.duel(p, rival);
    }
    this.changed();
  }

  async openChest(p) {
    const c = this.data.chest;
    const type = this.weighted(c.weights);
    let tier = 1 + this.weightedIndex(c.tierWeights);
    const rank = this.ranking().indexOf(p);
    if (rank >= Math.ceil(this.players.length / 2)) tier = Math.min(5, tier + c.catchUpTierBonus);
    p.stats.chests++;
    if (type === 'sword') {
      this.io.fx('chest', p.node, { item: 'sword' });
      const n = tier >= 5 ? 3 : tier >= 3 ? 2 : 1;
      this.giveSwords(p, n, 'a Mystery Chest');
    } else {
      const it = this.makeItem(type, tier);
      this.io.fx('chest', p.node, { item: type, kind: it.kind });
      this.giveItem(p, it, 'a Mystery Chest');
    }
    await this.io.pause(500);
  }

  async pickupItem(p, type) {
    if (type === 'sword') { this.io.fx('chest', p.node, { item: 'sword' }); this.giveSwords(p, 1, 'the road'); }
    else {
      const it = this.makeItem(type, 1 + this.weightedIndex(this.data.chest.tierWeights));
      this.io.fx('chest', p.node, { item: type, kind: it.kind });
      this.giveItem(p, it, 'the road');
    }
    await this.io.pause(400);
  }

  makeItem(type, tier) {
    const def = this.data.items[type];
    const item = { type, tier: def.tiers ? tier : 1 };
    if (type === 'potion') {
      const kinds = def.kinds;
      item.kind = kinds[Math.floor(this.rng() * kinds.length)];
    }
    return item;
  }

  itemName(it) {
    if (it.type === 'potion') return `${this.data.potionKinds[it.kind].emoji} ${this.data.potionKinds[it.kind].name} ${roman(it.tier)}`;
    const def = this.data.items[it.type];
    return `${def.emoji} ${def.name}${def.tiers ? ' ' + roman(it.tier) : ''}`;
  }

  giveSwords(p, n, from) {
    const max = this.data.items.sword.stackMax;
    const got = Math.min(n, max - p.swords);
    p.swords += got;
    if (got > 0) this.log(`🗡️ ${p.name} found ${got} sword${got > 1 ? 's' : ''} on ${from}.`, 'good');
    else this.log(`🗡️ ${p.name}'s sword belt is full.`);
    this.changed();
  }

  giveItem(p, item, from) {
    if (p.items.length >= this.data.inventoryMax) {
      this.log(`🎒 ${p.name}'s bag is full, the ${this.itemName(item)} rolls away.`);
      return;
    }
    p.items.push(item);
    this.log(`✨ ${p.name} found ${this.itemName(item)} in ${from}.`, 'good');
    this.changed();
  }

  async fightHazard(p, key) {
    const h = this.data.hazards[key];
    this.io.fx('hazard', p.node);
    await this.io.pause(900);
    if (p.swords >= h.swords) {
      p.swords -= h.swords;
      p.stats.animals++;
      this.log(`⚔️ ${p.name} beats the ${h.emoji} ${h.name} with ${h.swords} sword${h.swords > 1 ? 's' : ''}!`, 'good');
      this.io.fx('win', p.node);
      await this.io.pause(600);
      return;
    }
    this.log(`${h.emoji} The ${h.name} needs ${h.swords} swords, ${p.name} has ${p.swords}.`, 'bad');
    if (await this.harm(p, `${h.emoji} The ${h.name} attacks ${p.name}`, 'hazard')) {
      await this.sendBack(p, `${h.emoji} The ${h.name} chases ${p.name}`);
    }
  }

  async meetWildlife(p, w) {
    this.io.fx('wildlife', p.node, w.id);
    await this.io.pause(700);
    const need = w.swords;
    const potionIdx = p.items.findIndex((it) => it.type === 'potion');
    let choice;
    if (p.swords >= need) choice = 'fight';
    else if (potionIdx >= 0) choice = 'potion';
    else choice = 'none';
    if (choice === 'fight' && potionIdx >= 0 && !p.isBot) {
      choice = await this.io.choose(p, `${w.emoji} ${w.name}!`, `${p.name} meets the ${w.name}.`, [
        { id: 'fight', label: `⚔️ Fight (${need} swords)` },
        { id: 'potion', label: '🧪 Throw a potion and slip past' },
      ]);
    }
    if (choice === 'fight') {
      p.swords -= need;
      w.clearedUntil = this.round + this.data.wildlifeRules.respawnRounds + 1;
      p.stats.animals++;
      this.log(`⚔️ ${p.name} drives off the ${w.emoji} ${w.name}!`, 'good');
      this.io.fx('win', p.node);
    } else if (choice === 'potion') {
      const it = p.items.splice(potionIdx, 1)[0];
      this.log(`🧪 ${p.name} throws ${this.itemName(it)} and slips past the ${w.emoji} ${w.name}.`);
    } else if (await this.harm(p, `${w.emoji} The ${w.name} snaps at ${p.name}`, 'slow')) {
      p.slowed = true;
      this.log(`🐌 The ${w.name} slows ${p.name} for the next turn.`, 'bad');
    }
    this.io.onWildlife(this);
    this.changed();
    await this.io.pause(500);
  }

  async usePortal(p) {
    const cfg = this.data.portal;
    const forward = this.rng() < cfg.forwardChance;
    const dist = this.randInt(cfg.minSteps, cfg.maxSteps);
    let id = p.node;
    for (let i = 0; i < dist; i++) {
      const n = this.node(id);
      const next = forward ? n.next[0] : n.prev;
      if (!next) break;
      id = next;
      if (forward && id === this.board.finishId) break;
    }
    if (forward && id === this.board.finishId) id = this.node(id).prev; // portals never win the game
    this.io.fx('portal', p.node);
    this.log(`🌀 The portal flings ${p.name} ${dist} tiles ${forward ? 'forward' : 'back'}!`, forward ? 'good' : 'bad');
    await this.io.teleport(p, id, 'portal');
    p.node = id;
    this.changed();
    await this.resolveLanding(p, true);
  }

  async sendBack(p, why) {
    const to = this.lastSafe(p.node);
    this.log(`↩️ ${why} back to ${this.node(to).kind === 'start' ? 'the start' : `checkpoint ${this.node(to).label}`}.`, 'bad');
    await this.io.teleport(p, to, 'knockback');
    p.node = to;
    this.changed();
  }

  async duel(attacker, defender) {
    const strength = (q) => q.swords + q.items.filter((i) => i.type === 'potion').reduce((s, i) => s + i.tier, 0);
    let a = strength(attacker), d = strength(defender);
    if (a === 0 && d === 0) {
      this.log(`🤝 ${attacker.name} and ${defender.name} have no swords or potions, so they just share the tile.`);
      return;
    }
    this.io.fx('duel', attacker.node);
    this.log(`⚡ Wizard Duel! ${attacker.name} (${a}) vs ${defender.name} (${d}).`);
    await this.io.duel(attacker, defender, a, d);
    let tries = 0;
    while (a === d && tries++ < 10) {
      const ra = this.rollDie(), rd = this.rollDie();
      this.log(`🎲 Tie-break: ${attacker.name} ${ra}, ${defender.name} ${rd}.`);
      a += ra; d += rd;
    }
    const winner = a >= d ? attacker : defender;
    const loser = winner === attacker ? defender : attacker;
    attacker.swords = 0;
    defender.swords = 0;
    for (const q of [attacker, defender]) if (q.status && q.status.type === 'asleep') q.status = null;
    winner.stats.duelsWon++;
    this.log(`🏆 ${winner.name} wins the duel! Both spent all their swords.`, 'good');
    if (await this.harm(loser, `⚡ ${winner.name} blasts ${loser.name}`, 'duel')) {
      await this.sendBack(loser, `⚡ ${loser.name} is blasted`);
    }
    this.changed();
  }

  // Returns true if the bad thing happens, false if a Crown Shield blocks it.
  async harm(p, why, kind) {
    if (p.shieldSteps > 0) {
      p.shieldSteps = 0;
      this.log(`👑 ${p.name}'s Crown Shield blocks it! (${why.replace(/^\S+\s/, '')})`, 'good');
      this.io.fx('shield', p.node);
      this.changed();
      return false;
    }
    const sIdx = p.items.findIndex((i) => i.type === 'shield');
    if (sIdx >= 0 && this.canAct(p)) {
      const yes = p.isBot
        ? botWantsShield(this, p, kind)
        : (await this.io.choose(p, '👑 Raise your Crown Shield?', `${why}!`, [
          { id: 'yes', label: '👑 Use Crown Shield' },
          { id: 'no', label: 'Take it' },
        ])) === 'yes';
      if (yes) {
        p.items.splice(sIdx, 1);
        this.io.fx('cast', p.node, p.idx);
        this.log(`👑 ${p.name} raises a Crown Shield just in time!`, 'good');
        this.io.fx('shield', p.node);
        this.changed();
        return false;
      }
    }
    this.io.fx('hit', p.node, p.idx);
    return true;
  }

  canAct(p) {
    return !(p.status && (p.status.type === 'asleep' || p.status.type === 'sneezing'));
  }

  // ---------- using items ----------
  // What would happen if player p used item index k right now?
  checkItem(p, k) {
    const it = p.items[k];
    if (!it) return { ok: false, reason: 'No item.' };
    if (this.over) return { ok: false, reason: 'Game over.' };
    if (p.finished) return { ok: false, reason: `${p.name} has already reached the castle.` };
    if (!this.canAct(p)) return { ok: false, reason: `${p.name} is ${p.status.type} and can't use items.` };
    if (this.busy) return { ok: false, reason: 'Wait a moment.' };
    const def = this.data.items[it.type];
    const myTurn = this.current === p && this.phase === 'preroll' && this.acceptingItems;
    if (PRE_ROLL_ONLY.has(it.type)) {
      if (!myTurn) return { ok: false, reason: `${def.name} can only be used on your turn, before rolling.` };
      if (p.preRollUsed) return { ok: false, reason: 'You already used your one before-roll item this turn.' };
    } else if (!this.acceptingItems) {
      return { ok: false, reason: 'Wait until someone is about to roll.' };
    }
    if (it.type === 'potion' || it.type === 'cane') {
      const targets = this.rivalsInRange(p, def.range);
      if (!targets.length) return { ok: false, reason: 'No rival can be targeted right now: rivals on the start or a Safe Checkpoint are protected.' };
      return { ok: true, targets };
    }
    if (it.type === 'trap') {
      if (this.isSafe(p.node)) return { ok: false, reason: "Traps can't go on safe tiles." };
      if (this.traps.has(p.node)) return { ok: false, reason: 'There is already a trap here.' };
    }
    if (it.type === 'wings') {
      if (!this.wingsTarget(p, it.tier)) return { ok: false, reason: 'No checkpoint ahead to fly to.' };
    }
    if (it.type === 'shield' && p.shieldSteps > 0) return { ok: true, note: 'Refreshes your shield to 10 steps.' };
    return { ok: true };
  }

  wingsTarget(p, tier) {
    let id = p.node, found = 0, target = null;
    for (let guard = 0; guard < 200; guard++) {
      const n = this.node(id);
      if (!n.next.length) break;
      id = n.next[0];
      if (this.node(id).kind === 'checkpoint') {
        found++;
        target = id;
        if (found === tier) break;
      }
    }
    return target;
  }

  async useItem(p, k, target) {
    const chk = this.checkItem(p, k);
    if (!chk.ok) return chk;
    const it = p.items[k];
    const def = this.data.items[it.type];
    if (chk.targets && (!target || !chk.targets.includes(target))) return { ok: false, reason: 'Pick a rival in range.' };
    this.busy = true;
    p.items.splice(k, 1);
    this.io.fx('cast', p.node, p.idx);
    if (PRE_ROLL_ONLY.has(it.type)) p.preRollUsed = true;
    try {
      switch (it.type) {
        case 'potion': {
          const pk = this.data.potionKinds[it.kind];
          this.io.fx('potion', target.node, it.kind);
          this.log(`🧪 ${p.name} throws ${this.itemName(it)} at ${target.name}!`);
          if (await this.harm(target, `${pk.emoji} ${p.name} throws a ${pk.name} at ${target.name}`, 'potion')) {
            const turns = Math.max(it.tier, target.status ? target.status.turns : 0);
            target.status = { type: pk.status, turns };
            this.log(`${pk.emoji} ${target.name} is ${pk.status} for ${turns} turn${turns > 1 ? 's' : ''}.`, 'bad');
            this.changed();
            await this.io.spotlight?.(p, target, { item: 'potion', kind: it.kind, text: `${pk.emoji} ${target.name}: ${STATUS_WORD[pk.status] || pk.status} for ${turns} turn${turns > 1 ? 's' : ''}` });
          } else {
            await this.io.spotlight?.(p, target, { item: 'potion', kind: it.kind, blocked: true, text: `👑 Blocked by the Crown Shield!` });
          }
          break;
        }
        case 'cane': {
          const dist = def.knockback[it.tier - 1];
          this.log(`🦯 ${p.name} swings ${this.itemName(it)} at ${target.name}!`);
          const hitByCane = await this.harm(target, `🦯 ${p.name} swings a Cane at ${target.name}`, 'cane');
          if (!hitByCane) await this.io.spotlight?.(p, target, { item: 'cane', blocked: true, text: `👑 Blocked by the Crown Shield!` });
          if (hitByCane) {
            let id = target.node;
            for (let i = 0; i < dist && this.node(id).prev; i++) id = this.node(id).prev;
            if (target.status && target.status.type === 'asleep') target.status = null;
            this.log(`💫 ${target.name} is knocked back ${dist} tiles.`, 'bad');
            await this.io.spotlight?.(p, target, { item: 'cane', text: `💫 BONK! ${target.name} flies back ${dist} tiles` });
            await this.io.teleport(target, id, 'knockback');
            target.node = id;
          }
          break;
        }
        case 'wings': {
          const to = this.wingsTarget(p, it.tier);
          this.log(`🪽 ${p.name} spreads ${this.itemName(it)} and flies to checkpoint ${this.node(to).label}!`, 'good');
          await this.io.teleport(p, to, 'fly');
          p.node = to;
          p.flewThisTurn = true;
          this.io.endPreRoll(p, 'flew');
          break;
        }
        case 'boots':
          p.bootsMult = def.multiplier[it.tier - 1];
          this.log(`👢 ${p.name} laces up Magic Boots: next roll x${p.bootsMult}!`, 'good');
          break;
        case 'shield':
          p.shieldSteps = def.steps;
          this.log(`👑 ${p.name} raises a Crown Shield for ${def.steps} steps.`, 'good');
          this.io.fx('shield', p.node);
          break;
        case 'trap':
          this.traps.set(p.node, p.idx);
          this.log(`🪤 ${p.name} hides a trap on tile ${this.node(p.node).label}.`);
          this.io.onTraps(this);
          break;
      }
    } finally {
      this.busy = false;
    }
    this.changed();
    return { ok: true };
  }

  // ---------- end of round ----------
  async endRound() {
    this.round += 1;
    // wildlife patrols
    for (const w of this.wildlife) {
      if (w.clearedUntil > this.round) continue;
      if (w.clearedUntil === this.round) {
        w.i = 0; w.dir = 1;
        this.log(`${w.emoji} A ${w.name} is back on patrol.`);
        continue;
      }
      let ni = w.i + w.dir;
      if (ni < 0 || ni >= w.patrol.length) { w.dir *= -1; ni = w.i + w.dir; }
      w.i = ni;
    }
    this.io.onWildlife(this);
    for (const w of this.wildlife) {
      if (w.clearedUntil > this.round) continue;
      const id = w.patrol[w.i];
      if (this.isSafe(id)) continue;
      for (const p of this.players) {
        if (p.node === id && !p.slowed && await this.harm(p, `${w.emoji} The ${w.name} wanders into ${p.name}`, 'slow')) {
          p.slowed = true;
          this.log(`🐌 The ${w.name} bumps into ${p.name}: slowed next turn.`, 'bad');
        }
      }
    }
    // weather
    const W = this.data.weather;
    if (this.weather.rain > 0) {
      this.weather.rain--;
      if (!this.weather.rain) this.log('☀️ The rainstorm passes.');
    } else if (this.rng() < W.rainChancePerRound) {
      this.weather.rain = this.randInt(W.rainRounds[0], W.rainRounds[1]);
      this.log(`🌧️ A rainstorm rolls in! Rolls are -1 for ${this.weather.rain} rounds.`, 'bad');
      this.io.announce('🌧️ Rainstorm!');
    }
    if (this.weather.fog > 0) {
      this.weather.fog--;
      if (!this.weather.fog) this.log('🌤️ The river fog lifts.');
    } else if (this.rng() < W.fogChancePerRound) {
      this.weather.fog = this.randInt(W.fogRounds[0], W.fogRounds[1]);
      this.log(`🌫️ Fog settles on the rivers: -1 on river tiles for ${this.weather.fog} rounds.`);
    }
    this.io.onWeather(this);
    this.changed();
  }

  // ---------- random helpers ----------
  weighted(obj) {
    const entries = Object.entries(obj);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = this.rng() * total;
    for (const [k, w] of entries) { if ((r -= w) < 0) return k; }
    return entries[entries.length - 1][0];
  }

  weightedIndex(arr) {
    const total = arr.reduce((s, w) => s + w, 0);
    let r = this.rng() * total;
    for (let i = 0; i < arr.length; i++) { if ((r -= arr[i]) < 0) return i; }
    return arr.length - 1;
  }
}

export function roman(n) {
  return ['', 'I', 'II', 'III', 'IV', 'V'][n] || String(n);
}
