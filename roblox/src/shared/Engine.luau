--!nonstrict
-- Rose's Magic World: rules engine (Luau port of web/src/engine.js and web/src/bot.js).
-- No Instances here. The engine talks to the screen through an `io` table, so the
-- same rules run on the server and can be tested headless. Functions that call io may yield.

local Engine = {}
Engine.__index = Engine

local SAFE = { start = true, checkpoint = true, finish = true }
local PRE_ROLL_ONLY = { wings = true, boots = true, trap = true }
local STATUS_WORD = { asleep = "asleep", burned = "on fire", sneezing = "sneezing" }
local STATUS_ICON = { burned = "🔥", asleep = "💤", sneezing = "🌶️", tripped = "🪤" }
local ROMAN = { "I", "II", "III", "IV", "V" }

local function roman(n: number): string
	return ROMAN[n] or tostring(n)
end
Engine.roman = roman

local function find(list, pred)
	for i, v in list do
		if pred(v, i) then
			return v, i
		end
	end
	return nil, nil
end

local function indexOf(list, value)
	for i, v in list do
		if v == value then
			return i
		end
	end
	return nil
end

-- setup: { {name, color, isBot, character}, ... }
function Engine.new(data, board, io, setup, seed: number?)
	local self = setmetatable({}, Engine)
	self.data = data
	self.board = board
	self.io = io
	local r = Random.new(seed or os.clock() * 1e6)
	self.rng = function()
		return r:NextNumber()
	end
	self.players = {}
	for i, s in setup do
		table.insert(self.players, {
			idx = i,
			name = s.name,
			color = s.color,
			isBot = s.isBot == true,
			userId = s.userId,
			character = s.character,
			node = board.startId,
			swords = 0,
			items = {},
			status = nil,
			shieldSteps = 0,
			bootsMult = 1,
			slowed = false,
			preRollUsed = false,
			finished = false,
			place = nil,
			stats = { chests = 0, duelsWon = 0, animals = 0 },
		})
	end
	self.turn = 1
	self.round = 1
	self.phase = "setup"
	self.acceptingItems = false
	self.traps = {} -- nodeId -> owner idx
	self.wildlife = {}
	for _, w in data.wildlife do
		table.insert(self.wildlife, {
			id = w.id,
			kind = w.kind,
			name = w.name,
			emoji = w.emoji,
			patrol = w.patrol,
			swords = w.swords,
			i = 1,
			dir = 1,
			clearedUntil = 0,
		})
	end
	self.weather = { rain = 0, fog = 0 }
	self.winner = nil
	self.places = {}
	self.over = false
	self.busy = false
	self.stepsPlanned = 0
	return self
end

-- ---------- helpers ----------
function Engine:node(id)
	return self.board.byId[id]
end
function Engine:current()
	return self.players[self.turn]
end
function Engine:isSafe(id)
	return SAFE[self:node(id).kind] == true
end
function Engine:progressOf(p)
	return self:node(p.node).progress
end
function Engine:rollDie()
	return 1 + math.floor(self.rng() * self.data.dice.sides)
end
function Engine:randInt(a, b)
	return a + math.floor(self.rng() * (b - a + 1))
end
function Engine:log(text, tone)
	self.io.log(text, tone or "info")
end
function Engine:changed()
	self.io.onState(self)
end

function Engine:ranking()
	local list = table.clone(self.players)
	table.sort(list, function(a, b)
		return self:progressOf(a) > self:progressOf(b)
	end)
	return list
end

function Engine:lastSafe(id)
	local n = self:node(id)
	n = if n.prev then self:node(n.prev) else n
	while n and n.kind ~= "checkpoint" and n.kind ~= "start" do
		n = if n.prev then self:node(n.prev) else nil
	end
	return if n then n.id else self.board.startId
end

function Engine:wildlifeAt(id)
	return (find(self.wildlife, function(w)
		return w.clearedUntil <= self.round and w.patrol[w.i] == id
	end))
end

function Engine:wildlifeNear(id)
	local r = self.data.wildlifeRules.slowRange
	return (find(self.wildlife, function(w)
		if w.clearedUntil > self.round then
			return false
		end
		local k = indexOf(w.patrol, id)
		return k ~= nil and math.abs(k - w.i) <= r
	end))
end

function Engine:rivalsInRange(p, range)
	local mine = self:progressOf(p)
	local out = {}
	for _, q in self.players do
		if q ~= p and not q.finished and not self:isSafe(q.node) and math.abs(self:progressOf(q) - mine) <= range then
			table.insert(out, q)
		end
	end
	return out
end

-- ---------- main loop ----------
function Engine:run()
	self.phase = "preroll"
	self:changed()
	self.io.announce(`{self:current().name} goes first!`)
	while not self.over do
		if not self:current().finished then
			self:takeTurn(self:current())
		end
		if self.over then
			break
		end
		self.turn = self.turn % #self.players + 1
		if self.turn == 1 then
			self:endRound()
		end
		self:changed()
	end
	self.phase = "over"
	self:changed()
	self.io.gameOver(self.winner, self)
end

function Engine:takeTurn(p)
	p.preRollUsed = false
	self.io.focus(p)

	if p.status then
		local st = p.status
		st.turns -= 1
		local icon = STATUS_ICON[st.type] or "😵"
		self:log(`{icon} {p.name} is {st.type} and skips this turn{if st.turns > 0 then ` ({st.turns} more)` else ""}.`, "bad")
		if st.turns <= 0 then
			p.status = nil
		end
		self:changed()
		self.io.pause(900)
		return
	end

	local near = self:wildlifeNear(p.node)
	if near and not self:isSafe(p.node) and not p.slowed then
		if self:harm(p, `{near.emoji} The {near.name} prowls next to {p.name}`, "slow") then
			p.slowed = true
			self:log(`🐌 {p.name} is slowed by the {near.name}: roll will be halved.`, "bad")
		end
	end

	-- before rolling
	self.phase = "preroll"
	self.acceptingItems = true
	self:changed()
	local flew = false
	if p.isBot then
		self.io.pause(700)
		if self.over then
			return
		end
		flew = Engine.botPreRoll(self, p)
		self.io.pause(300)
	else
		local action = self.io.waitForRoll(p, self)
		flew = action == "flew"
	end
	self.acceptingItems = false
	if self.over then
		return
	end
	if p.flewThisTurn then
		flew = true
		p.flewThisTurn = false
	end
	if flew then
		self:resolveLanding(p)
		return
	end

	-- roll
	self.phase = "moving"
	self:changed()
	local face = self:rollDie()
	self.io.showRoll(p, face)
	local steps = face
	local notes = {}
	if p.bootsMult > 1 then
		steps *= p.bootsMult
		table.insert(notes, `👢x{p.bootsMult}`)
		p.bootsMult = 1
	end
	if p.slowed then
		steps = math.ceil(steps / 2)
		table.insert(notes, "🐌 halved")
		p.slowed = false
	end
	if self.weather.rain > 0 then
		steps -= self.data.weather.rainRollPenalty
		table.insert(notes, "🌧️ -1")
	end
	if self.weather.fog > 0 and self:node(p.node).zone == "river" then
		steps -= self.data.weather.fogRollPenalty
		table.insert(notes, "🌫️ -1")
	end
	steps = math.max(1, steps)
	self.stepsPlanned = steps
	self:log(`🎲 {p.name} rolled {face}{if #notes > 0 then ` ({table.concat(notes, ", ")}) → moves {steps}` else ""}.`)

	-- move
	for _ = 1, steps do
		local here = self:node(p.node)
		if #here.next == 0 then
			break
		end
		local nextId = here.next[1]
		if #here.next > 1 then
			nextId = self:chooseFork(p, here)
		end
		self.io.moveStep(p, here.id, nextId)
		p.node = nextId
		if p.shieldSteps > 0 then
			p.shieldSteps -= 1
			if p.shieldSteps == 0 then
				self:log(`👑 {p.name}'s Crown Shield fades.`)
			end
		end
		self:changed()
		if p.node == self.board.finishId then
			self:win(p)
			return
		end
	end
	self:resolveLanding(p)
end

function Engine:chooseFork(p, here)
	local fork = find(self.data.board.forks, function(f)
		return f.id == here.fork
	end)
	local choice = if p.isBot then Engine.botChooseFork(self, p, fork) else self.io.chooseFork(p, fork)
	local nextId = if choice == "shortcut" then here.next[2] else here.next[1]
	self:log(if choice == "shortcut"
		then `🪧 {p.name} takes the {fork.name} shortcut!`
		else `🪧 {p.name} stays on the Main Road.`)
	return nextId
end

function Engine:win(p)
	p.finished = true
	p.status = nil
	p.slowed = false
	p.shieldSteps = 0
	table.insert(self.places, p)
	p.place = #self.places
	if not self.winner then
		self.winner = p
	end
	local words = { "wins", "comes 2nd", "comes 3rd", "comes 4th" }
	self:log(`🏰 {p.name} reached Rose's Castle and {words[p.place]}!`, "good")
	if self.io.playerFinished then
		self.io.playerFinished(p, p.place, self)
	end
	local left = {}
	local peopleLeft, anyPeople = false, false
	for _, q in self.players do
		if not q.finished then
			table.insert(left, q)
			if not q.isBot then
				peopleLeft = true
			end
		end
		if not q.isBot then
			anyPeople = true
		end
	end
	if #left <= 1 or (anyPeople and not peopleLeft) then
		table.sort(left, function(a, b)
			return self:progressOf(a) > self:progressOf(b)
		end)
		for _, q in left do
			table.insert(self.places, q)
			q.place = #self.places
		end
		self.over = true
	end
	self:changed()
end

function Engine:standings()
	local out = table.clone(self.places)
	local rest = {}
	for _, q in self.players do
		if not indexOf(self.places, q) then
			table.insert(rest, q)
		end
	end
	table.sort(rest, function(a, b)
		return self:progressOf(a) > self:progressOf(b)
	end)
	for _, q in rest do
		table.insert(out, q)
	end
	return out
end

-- ---------- landing ----------
function Engine:resolveLanding(p, fromPortal)
	self.phase = "resolving"
	local n = self:node(p.node)

	local owner = self.traps[n.id]
	if owner ~= nil and owner ~= p.idx then
		self.traps[n.id] = nil
		self.io.fx("trap", n.id)
		self.io.onTraps(self)
		if self:harm(p, `🪤 {p.name} steps on {self.players[owner].name}'s Hidden Trap`, "trap") then
			p.status = { type = "tripped", turns = self.data.items.trap.skipTurns }
			self:log(`🪤 {p.name} is tripped by {self.players[owner].name}'s trap and loses a turn!`, "bad")
		end
		self:changed()
	end

	local w = self:wildlifeAt(n.id)
	if w and not self:isSafe(n.id) then
		self:meetWildlife(p, w)
	end

	if n.kind == "chest" then
		self:openChest(p)
	elseif n.kind == "item" then
		self:pickupItem(p, n.item)
	elseif n.kind == "hazard" then
		self:fightHazard(p, n.hazard)
	elseif n.kind == "portal" then
		if not fromPortal then
			self:usePortal(p)
			return
		end
	elseif n.kind == "checkpoint" then
		self:log(`💎 {p.name} rests at Safe Checkpoint {n.label}.`)
	end

	if not self:isSafe(p.node) then
		local rival = find(self.players, function(q)
			return q ~= p and not q.finished and q.node == p.node
		end)
		if rival then
			self:duel(p, rival)
		end
	end
	self:changed()
end

function Engine:openChest(p)
	local c = self.data.chest
	local kind = self:weighted(c.weights)
	local tier = self:weightedIndex(c.tierWeights)
	local rank = indexOf(self:ranking(), p)
	if rank > math.ceil(#self.players / 2) then
		tier = math.min(5, tier + c.catchUpTierBonus)
	end
	p.stats.chests += 1
	if kind == "sword" then
		local n = if tier >= 5 then 3 elseif tier >= 3 then 2 else 1
		self.io.fx("chest", p.node, { idx = p.idx, label = `🗡️ {n} sword{if n > 1 then "s" else ""}`, open = true, item = "sword" })
		self.io.pause(1300)
		self:giveSwords(p, n, "a Mystery Chest")
	else
		local item = self:makeItem(kind, tier)
		self.io.fx("chest", p.node, { idx = p.idx, label = self:itemName(item), open = true, item = item.type, kind = item.kind })
		self.io.pause(1300)
		self:giveItem(p, item, "a Mystery Chest")
	end
	self.io.pause(1200)
end

function Engine:pickupItem(p, kind)
	if kind == "sword" then
		self.io.fx("chest", p.node, { idx = p.idx, label = "🗡️ 1 sword", item = "sword" })
		self:giveSwords(p, 1, "the road")
	else
		local item = self:makeItem(kind, self:weightedIndex(self.data.chest.tierWeights))
		self.io.fx("chest", p.node, { idx = p.idx, label = self:itemName(item), item = item.type, kind = item.kind })
		self:giveItem(p, item, "the road")
	end
	self.io.pause(1200)
end

function Engine:makeItem(kind, tier)
	local def = self.data.items[kind]
	local item = { type = kind, tier = if def.tiers then tier else 1 }
	if kind == "potion" then
		local kinds = def.kinds
		item.kind = kinds[1 + math.floor(self.rng() * #kinds)]
	end
	return item
end

function Engine:itemName(it)
	if it.type == "potion" then
		local pk = self.data.potionKinds[it.kind]
		return `{pk.emoji} {pk.name} {roman(it.tier)}`
	end
	local def = self.data.items[it.type]
	return `{def.emoji} {def.name}{if def.tiers then " " .. roman(it.tier) else ""}`
end

function Engine:giveSwords(p, n, from)
	local max = self.data.items.sword.stackMax
	local got = math.min(n, max - p.swords)
	p.swords += got
	if got > 0 then
		self:log(`🗡️ {p.name} found {got} sword{if got > 1 then "s" else ""} on {from}.`, "good")
	else
		self:log(`🗡️ {p.name}'s sword belt is full.`)
	end
	self:changed()
end

function Engine:giveItem(p, item, from)
	if #p.items >= self.data.inventoryMax then
		self:log(`🎒 {p.name}'s bag is full, the {self:itemName(item)} rolls away.`)
		return
	end
	table.insert(p.items, item)
	self:log(`✨ {p.name} found {self:itemName(item)} in {from}.`, "good")
	self:changed()
end

function Engine:fightHazard(p, key)
	local h = self.data.hazards[key]
	self.io.fx("hazard", p.node)
	self.io.pause(900)
	if p.swords >= h.swords then
		p.swords -= h.swords
		p.stats.animals += 1
		self:log(`⚔️ {p.name} beats the {h.emoji} {h.name} with {h.swords} sword{if h.swords > 1 then "s" else ""}!`, "good")
		self.io.fx("win", p.node)
		self.io.pause(600)
		return
	end
	self:log(`{h.emoji} The {h.name} needs {h.swords} swords, {p.name} has {p.swords}.`, "bad")
	if self:harm(p, `{h.emoji} The {h.name} attacks {p.name}`, "hazard") then
		self:sendBack(p, `{h.emoji} The {h.name} chases {p.name}`)
	end
end

function Engine:meetWildlife(p, w)
	self.io.fx("wildlife", p.node, w.id)
	self.io.pause(700)
	local need = w.swords
	local _, potionIdx = find(p.items, function(it)
		return it.type == "potion"
	end)
	local choice
	if p.swords >= need then
		choice = "fight"
	elseif potionIdx then
		choice = "potion"
	else
		choice = "none"
	end
	if choice == "fight" and potionIdx and not p.isBot then
		choice = self.io.choose(p, `{w.emoji} {w.name}!`, `{p.name} meets the {w.name}.`, {
			{ id = "fight", label = `⚔️ Fight ({need} swords)` },
			{ id = "potion", label = "🧪 Throw a potion and slip past" },
		})
	end
	if choice == "fight" then
		p.swords -= need
		w.clearedUntil = self.round + self.data.wildlifeRules.respawnRounds + 1
		p.stats.animals += 1
		self:log(`⚔️ {p.name} drives off the {w.emoji} {w.name}!`, "good")
		self.io.fx("win", p.node)
	elseif choice == "potion" then
		local it = table.remove(p.items, potionIdx)
		self:log(`🧪 {p.name} throws {self:itemName(it)} and slips past the {w.emoji} {w.name}.`)
	elseif self:harm(p, `{w.emoji} The {w.name} snaps at {p.name}`, "slow") then
		p.slowed = true
		self:log(`🐌 The {w.name} slows {p.name} for the next turn.`, "bad")
	end
	self.io.onWildlife(self)
	self:changed()
	self.io.pause(500)
end

function Engine:usePortal(p)
	local cfg = self.data.portal
	local forward = self.rng() < cfg.forwardChance
	local dist = self:randInt(cfg.minSteps, cfg.maxSteps)
	local id = p.node
	for _ = 1, dist do
		local n = self:node(id)
		local nxt = if forward then n.next[1] else n.prev
		if not nxt then
			break
		end
		id = nxt
		if forward and id == self.board.finishId then
			break
		end
	end
	if forward and id == self.board.finishId then
		id = self:node(id).prev -- portals never win the game
	end
	self.io.fx("portal", p.node)
	self:log(`🌀 The portal flings {p.name} {dist} tiles {if forward then "forward" else "back"}!`, if forward then "good" else "bad")
	self.io.teleport(p, id, "portal")
	p.node = id
	self:changed()
	self:resolveLanding(p, true)
end

function Engine:sendBack(p, why)
	local to = self:lastSafe(p.node)
	local where = if self:node(to).kind == "start" then "the start" else `checkpoint {self:node(to).label}`
	self:log(`↩️ {why} back to {where}.`, "bad")
	self.io.teleport(p, to, "knockback")
	p.node = to
	self:changed()
end

function Engine:duel(attacker, defender)
	local function strength(q)
		local s = q.swords
		for _, it in q.items do
			if it.type == "potion" then
				s += it.tier
			end
		end
		return s
	end
	local a, d = strength(attacker), strength(defender)
	if a == 0 and d == 0 then
		self:log(`🤝 {attacker.name} and {defender.name} have no swords or potions, so they just share the tile.`)
		return
	end
	self.io.fx("duel", attacker.node)
	self:log(`⚡ Wizard Duel! {attacker.name} ({a}) vs {defender.name} ({d}).`)
	-- players tap to power up their spell; bots tap on their own
	if self.io.duelTap then
		local ba, bd = self.io.duelTap(attacker, defender, a, d)
		if ba + bd > 0 then
			a += ba
			d += bd
			self:log(`✨ Power taps: {attacker.name} +{ba}, {defender.name} +{bd}.`)
		end
	end
	local tries = 0
	while a == d and tries < 10 do
		tries += 1
		local ra, rd = self:rollDie(), self:rollDie()
		self:log(`🎲 Tie-break: {attacker.name} {ra}, {defender.name} {rd}.`)
		a += ra
		d += rd
	end
	local winner = if a >= d then attacker else defender
	local loser = if winner == attacker then defender else attacker
	self.io.duel(attacker, defender, a, d, winner.idx)
	attacker.swords = 0
	defender.swords = 0
	for _, q in { attacker, defender } do
		if q.status and q.status.type == "asleep" then
			q.status = nil
		end
	end
	winner.stats.duelsWon += 1
	self:log(`🏆 {winner.name} wins the duel! Both spent all their swords.`, "good")
	if self:harm(loser, `⚡ {winner.name} blasts {loser.name}`, "duel") then
		self:sendBack(loser, `⚡ {loser.name} is blasted`)
	end
	self:changed()
end

-- Returns true if the bad thing happens, false if a Crown Shield blocks it.
function Engine:harm(p, why, kind)
	if p.shieldSteps > 0 then
		p.shieldSteps = 0
		local short = string.gsub(why, "^%S+%s", "")
		self:log(`👑 {p.name}'s Crown Shield blocks it! ({short})`, "good")
		self.io.fx("shield", p.node)
		self:changed()
		return false
	end
	local _, sIdx = find(p.items, function(i)
		return i.type == "shield"
	end)
	if sIdx and self:canAct(p) then
		local yes
		if p.isBot then
			yes = Engine.botWantsShield(self, p, kind)
		else
			yes = self.io.choose(p, "👑 Raise your Crown Shield?", `{why}!`, {
				{ id = "yes", label = "👑 Use Crown Shield" },
				{ id = "no", label = "Take it" },
			}) == "yes"
		end
		if yes then
			table.remove(p.items, sIdx)
			self.io.fx("cast", p.node, p.idx)
			self:log(`👑 {p.name} raises a Crown Shield just in time!`, "good")
			self.io.fx("shield", p.node)
			self:changed()
			return false
		end
	end
	self.io.fx("hit", p.node, p.idx)
	return true
end

function Engine:canAct(p)
	return not (p.status and (p.status.type == "asleep" or p.status.type == "sneezing"))
end

-- ---------- using items ----------
function Engine:checkItem(p, k)
	local it = p.items[k]
	if not it then
		return { ok = false, reason = "No item." }
	end
	if self.over then
		return { ok = false, reason = "Game over." }
	end
	if p.finished then
		return { ok = false, reason = `{p.name} has already reached the castle.` }
	end
	if not self:canAct(p) then
		return { ok = false, reason = `{p.name} is {p.status.type} and can't use items.` }
	end
	if self.busy then
		return { ok = false, reason = "Wait a moment." }
	end
	local def = self.data.items[it.type]
	local myTurn = self:current() == p and self.phase == "preroll" and self.acceptingItems
	if PRE_ROLL_ONLY[it.type] then
		if not myTurn then
			return { ok = false, reason = `{def.name} can only be used on your turn, before rolling.` }
		end
		if p.preRollUsed then
			return { ok = false, reason = "You already used your one before-roll item this turn." }
		end
	elseif not self.acceptingItems then
		return { ok = false, reason = "Wait until someone is about to roll." }
	end
	if it.type == "potion" or it.type == "cane" then
		local targets = self:rivalsInRange(p, def.range)
		if #targets == 0 then
			return { ok = false, reason = "No rival can be targeted right now: rivals on the start or a Safe Checkpoint are protected." }
		end
		return { ok = true, targets = targets }
	end
	if it.type == "trap" then
		if self:isSafe(p.node) then
			return { ok = false, reason = "Traps can't go on safe tiles." }
		end
		if self.traps[p.node] then
			return { ok = false, reason = "There is already a trap here." }
		end
	end
	if it.type == "wings" and not self:wingsTarget(p, it.tier) then
		return { ok = false, reason = "No checkpoint ahead to fly to." }
	end
	if it.type == "shield" and p.shieldSteps > 0 then
		return { ok = true, note = "Refreshes your shield to 10 steps." }
	end
	return { ok = true }
end

function Engine:wingsTarget(p, tier)
	local id, found, target = p.node, 0, nil
	for _ = 1, 200 do
		local n = self:node(id)
		if #n.next == 0 then
			break
		end
		id = n.next[1]
		if self:node(id).kind == "checkpoint" then
			found += 1
			target = id
			if found == tier then
				break
			end
		end
	end
	return target
end

function Engine:useItem(p, k, target)
	local chk = self:checkItem(p, k)
	if not chk.ok then
		return chk
	end
	local it = p.items[k]
	local def = self.data.items[it.type]
	if chk.targets and (not target or not indexOf(chk.targets, target)) then
		return { ok = false, reason = "Pick a rival in range." }
	end
	self.busy = true
	table.remove(p.items, k)
	self.io.fx("cast", p.node, p.idx)
	if PRE_ROLL_ONLY[it.type] then
		p.preRollUsed = true
	end
	local ok, err = pcall(function()
		if it.type == "potion" then
			local pk = self.data.potionKinds[it.kind]
			self.io.fx("potion", target.node, it.kind)
			self:log(`🧪 {p.name} throws {self:itemName(it)} at {target.name}!`)
			if self:harm(target, `{pk.emoji} {p.name} throws a {pk.name} at {target.name}`, "potion") then
				local turns = math.max(it.tier, if target.status then target.status.turns else 0)
				target.status = { type = pk.status, turns = turns }
				self:log(`{pk.emoji} {target.name} is {pk.status} for {turns} turn{if turns > 1 then "s" else ""}.`, "bad")
				self:changed()
				self.io.spotlight(p, target, {
					item = "potion",
					kind = it.kind,
					text = `{pk.emoji} {target.name}: {STATUS_WORD[pk.status] or pk.status} for {turns} turn{if turns > 1 then "s" else ""}`,
				})
			else
				self.io.spotlight(p, target, { item = "potion", kind = it.kind, blocked = true, text = "👑 Blocked by the Crown Shield!" })
			end
		elseif it.type == "cane" then
			local dist = def.knockback[it.tier]
			self:log(`🦯 {p.name} swings {self:itemName(it)} at {target.name}!`)
			local hit = self:harm(target, `🦯 {p.name} swings a Cane at {target.name}`, "cane")
			if not hit then
				self.io.spotlight(p, target, { item = "cane", blocked = true, text = "👑 Blocked by the Crown Shield!" })
			else
				local id = target.node
				local i = 0
				while i < dist and self:node(id).prev do
					id = self:node(id).prev
					i += 1
				end
				if target.status and target.status.type == "asleep" then
					target.status = nil
				end
				self:log(`💫 {target.name} is knocked back {dist} tiles.`, "bad")
				self.io.spotlight(p, target, { item = "cane", text = `💫 BONK! {target.name} flies back {dist} tiles` })
				self.io.teleport(target, id, "knockback")
				target.node = id
			end
		elseif it.type == "wings" then
			local to = self:wingsTarget(p, it.tier)
			self:log(`🪽 {p.name} spreads {self:itemName(it)} and flies to checkpoint {self:node(to).label}!`, "good")
			self.io.teleport(p, to, "fly")
			p.node = to
			p.flewThisTurn = true
			self.io.endPreRoll(p, "flew")
		elseif it.type == "boots" then
			p.bootsMult = def.multiplier[it.tier]
			self:log(`👢 {p.name} laces up Magic Boots: next roll x{p.bootsMult}!`, "good")
		elseif it.type == "shield" then
			p.shieldSteps = def.steps
			self:log(`👑 {p.name} raises a Crown Shield for {def.steps} steps.`, "good")
			self.io.fx("shield", p.node)
		elseif it.type == "trap" then
			self.traps[p.node] = p.idx
			self:log(`🪤 {p.name} hides a trap on tile {self:node(p.node).label}.`)
			self.io.onTraps(self)
		end
	end)
	self.busy = false
	if not ok then
		error(err)
	end
	self:changed()
	return { ok = true }
end

-- ---------- end of round ----------
function Engine:endRound()
	self.round += 1
	for _, w in self.wildlife do
		if w.clearedUntil > self.round then
			continue
		end
		if w.clearedUntil == self.round then
			w.i = 1
			w.dir = 1
			self:log(`{w.emoji} A {w.name} is back on patrol.`)
			continue
		end
		local ni = w.i + w.dir
		if ni < 1 or ni > #w.patrol then
			w.dir = -w.dir
			ni = w.i + w.dir
		end
		w.i = ni
	end
	self.io.onWildlife(self)
	for _, w in self.wildlife do
		if w.clearedUntil > self.round then
			continue
		end
		local id = w.patrol[w.i]
		if self:isSafe(id) then
			continue
		end
		for _, p in self.players do
			if p.node == id and not p.slowed and self:harm(p, `{w.emoji} The {w.name} wanders into {p.name}`, "slow") then
				p.slowed = true
				self:log(`🐌 The {w.name} bumps into {p.name}: slowed next turn.`, "bad")
			end
		end
	end
	local W = self.data.weather
	if self.weather.rain > 0 then
		self.weather.rain -= 1
		if self.weather.rain == 0 then
			self:log("☀️ The rainstorm passes.")
		end
	elseif self.rng() < W.rainChancePerRound then
		self.weather.rain = self:randInt(W.rainRounds[1], W.rainRounds[2])
		self:log(`🌧️ A rainstorm rolls in! Rolls are -1 for {self.weather.rain} rounds.`, "bad")
		self.io.announce("🌧️ Rainstorm!")
	end
	if self.weather.fog > 0 then
		self.weather.fog -= 1
		if self.weather.fog == 0 then
			self:log("🌤️ The river fog lifts.")
		end
	elseif self.rng() < W.fogChancePerRound then
		self.weather.fog = self:randInt(W.fogRounds[1], W.fogRounds[2])
		self:log(`🌫️ Fog settles on the rivers: -1 on river tiles for {self.weather.fog} rounds.`)
	end
	self.io.onWeather(self)
	self:changed()
end

-- ---------- random helpers ----------
local CHEST_ORDER = { "sword", "potion", "wings", "cane", "boots", "shield", "trap" }

function Engine:weighted(obj)
	local total = 0
	for _, k in CHEST_ORDER do
		total += obj[k] or 0
	end
	local r = self.rng() * total
	for _, k in CHEST_ORDER do
		r -= obj[k] or 0
		if r < 0 then
			return k
		end
	end
	return CHEST_ORDER[#CHEST_ORDER]
end

-- 1-based tier
function Engine:weightedIndex(arr)
	local total = 0
	for _, w in arr do
		total += w
	end
	local r = self.rng() * total
	for i, w in arr do
		r -= w
		if r < 0 then
			return i
		end
	end
	return #arr
end

-- ---------- snapshot for clients ----------
function Engine:snapshot()
	local players = {}
	for _, p in self.players do
		table.insert(players, {
			idx = p.idx,
			name = p.name,
			color = p.color,
			isBot = p.isBot,
			userId = p.userId,
			character = p.character,
			node = p.node,
			swords = p.swords,
			items = p.items,
			status = p.status,
			shieldSteps = p.shieldSteps,
			bootsMult = p.bootsMult,
			slowed = p.slowed,
			preRollUsed = p.preRollUsed,
			finished = p.finished,
			place = p.place,
			stats = p.stats,
		})
	end
	local traps = {}
	for id, owner in self.traps do
		table.insert(traps, { id, owner })
	end
	local wildlife = {}
	for _, w in self.wildlife do
		table.insert(wildlife, { id = w.id, kind = w.kind, node = w.patrol[w.i], away = w.clearedUntil > self.round })
	end
	local places = {}
	for _, p in self.places do
		table.insert(places, p.idx)
	end
	return {
		players = players,
		turn = self.turn,
		round = self.round,
		phase = self.phase,
		acceptingItems = self.acceptingItems,
		busy = self.busy,
		traps = traps,
		wildlife = wildlife,
		weather = table.clone(self.weather),
		winner = if self.winner then self.winner.idx else nil,
		places = places,
		over = self.over,
		stepsPlanned = self.stepsPlanned,
	}
end

-- ---------- bots (web/src/bot.js) ----------
function Engine.botPreRoll(game, p)
	for _, kind in { "potion", "cane" } do
		local best, bestK = nil, nil
		for k, it in p.items do
			if it.type == kind and (not best or it.tier > best.tier) then
				best, bestK = it, k
			end
		end
		if not bestK then
			continue
		end
		local chk = game:checkItem(p, bestK)
		if not chk.ok then
			continue
		end
		local me = game:progressOf(p)
		local targets = {}
		for _, q in chk.targets do
			if game:progressOf(q) >= me - 1 and not q.status then
				table.insert(targets, q)
			end
		end
		table.sort(targets, function(a, b)
			return game:progressOf(a) > game:progressOf(b)
		end)
		if #targets > 0 and game.rng() < 0.8 then
			game:useItem(p, bestK, targets[1])
			game.io.pause(500)
		end
	end

	local function findType(kind)
		local _, k = find(p.items, function(it)
			return it.type == kind
		end)
		return k
	end
	local w = findType("wings")
	if w and game:checkItem(p, w).ok then
		local target = game:wingsTarget(p, p.items[w].tier)
		local gain = game:node(target).progress - game:progressOf(p)
		if gain >= 8 then
			game:useItem(p, w)
			return true
		end
	end
	local b = findType("boots")
	if b and game:checkItem(p, b).ok then
		game:useItem(p, b)
		return false
	end
	local t = findType("trap")
	if t and game:checkItem(p, t).ok then
		local me = game:progressOf(p)
		local chaser = find(game.players, function(q)
			local gap = me - game:progressOf(q)
			return q ~= p and gap > 0 and gap <= 6
		end)
		if chaser then
			game:useItem(p, t)
		end
	end
	return false
end

function Engine.botChooseFork(game, p, fork)
	local worst = 0
	for _, t in fork.tiles do
		if t.kind == "hazard" then
			worst = math.max(worst, game.data.hazards[t.hazard].swords)
		end
	end
	if p.swords >= worst or p.shieldSteps > 0 then
		return "shortcut"
	end
	return if game.rng() < 0.3 then "shortcut" else "main"
end

function Engine.botWantsShield()
	return true
end

return Engine
