--!nonstrict
-- Rose's Magic World: game server.
-- Runs the real rules (Engine) and tells every player's screen what happened through
-- one RemoteEvent ("Ev"). Players answer through "Act": roll, use an item, answer a question.
-- Up to 4 people sit at the table; empty seats are played by bots.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local RMW = ReplicatedStorage:WaitForChild("RMW")
local Config = require(RMW:WaitForChild("Config"))
local Layout = require(RMW:WaitForChild("Layout"))
local Engine = require(RMW:WaitForChild("Engine"))
local data = require(RMW:WaitForChild("GameData"))
local WorldBuilder = require(script.Parent:WaitForChild("WorldBuilder"))
local ShopState = require(script.Parent:WaitForChild("ShopState"))

local TIMING = Config.TIMING
local board = Layout.build(data)
WorldBuilder.build(data, board)

-- remotes
local remotes = Instance.new("Folder")
remotes.Name = "RMWRemotes"
local Ev = Instance.new("RemoteEvent")
Ev.Name = "Ev"
Ev.Parent = remotes
local Act = Instance.new("RemoteEvent")
Act.Name = "Act"
Act.Parent = remotes
remotes.Parent = ReplicatedStorage

----------------------------------------------------------------------
-- Lobby
----------------------------------------------------------------------
local lobby = {
	count = 4,
	seats = { false, false, false, false }, -- false = bot, or { userId, name }
}
local game_ = nil -- the running Engine
local pending = { roll = nil, asks = {} }
local nextAsk = 0

local function lobbyState()
	local seats = {}
	for i = 1, 4 do
		local s = lobby.seats[i]
		local ch = Config.CHARACTERS[i]
		seats[i] = {
			human = s ~= false,
			userId = if s then s.userId else nil,
			name = if s then s.name else ch.short,
			character = ch.name,
			title = ch.title,
			color = ch.color,
		}
	end
	return { count = lobby.count, seats = seats, running = game_ ~= nil }
end

local function sendLobby()
	Ev:FireAllClients("lobby", { lobbyState() })
end

local function seatOf(player: Player)
	for i = 1, 4 do
		local s = lobby.seats[i]
		if s and s.userId == player.UserId then
			return i
		end
	end
	return nil
end

local function takeSeat(player: Player)
	if game_ or seatOf(player) then
		return
	end
	for i = 1, 4 do
		if not lobby.seats[i] then
			lobby.seats[i] = { userId = player.UserId, name = player.DisplayName }
			if i > lobby.count then
				lobby.count = i
			end
			return
		end
	end
end

----------------------------------------------------------------------
-- The io object the Engine talks to
----------------------------------------------------------------------
local function snap()
	return if game_ then game_:snapshot() else nil
end

local function ev(name: string, ...)
	Ev:FireAllClients(name, { ... }, snap())
end

local function playerOf(p)
	if p.isBot or not p.userId then
		return nil
	end
	return Players:GetPlayerByUserId(p.userId)
end

local function waitFor(check: () -> any, timeout: number)
	local t0 = os.clock()
	while os.clock() - t0 < timeout do
		local v = check()
		if v ~= nil then
			return v
		end
		task.wait(0.1)
	end
	return nil
end

local function ask(p, kind: string, payload, default)
	if not playerOf(p) then
		return default
	end
	nextAsk += 1
	local id = nextAsk
	pending.asks[id] = { idx = p.idx, answer = nil, valid = payload.valid }
	ev("ask", p.idx, id, kind, payload)
	local got = waitFor(function()
		local a = pending.asks[id]
		if not a then
			return default
		end
		if not playerOf(p) then
			return default
		end
		return a.answer
	end, Config.ANSWER_TIMEOUT)
	pending.asks[id] = nil
	ev("closeAsk", id)
	return got or default
end

local io = {}
function io.log(text, tone)
	ev("log", text, tone)
end
function io.announce(text)
	ev("announce", text)
end
function io.focus(p)
	ev("focus", p.idx)
end
function io.onState()
	ShopState.tick()
	ev("state")
end
io.onWildlife = io.onState
io.onWeather = io.onState
io.onTraps = io.onState
function io.pause(ms)
	task.wait(ms / 1000)
end
function io.showRoll(p, face)
	ev("roll", p.idx, face)
	task.wait(TIMING.roll)
end
function io.moveStep(p, fromId, toId)
	ev("step", p.idx, fromId, toId)
	task.wait(TIMING.hop)
end
function io.teleport(p, toId, how)
	local a, b = board.byId[p.node], board.byId[toId]
	local dist = math.sqrt((a.x - b.x) ^ 2 + (a.z - b.z) ^ 2) * Config.SCALE
	ev("teleport", p.idx, p.node, toId, how)
	if how == "fly" then
		task.wait(TIMING.fly(dist))
	elseif how == "portal" then
		task.wait(TIMING.portal)
	else
		task.wait(TIMING.knockback)
	end
end
function io.fx(kind, nodeId, extra)
	ev("fx", kind, nodeId, extra)
end
-- Duel power-up: for a few seconds each duelist taps a button; bots tap on their own.
-- 8 taps give +1, 18 taps give +2.
local duelTap = nil
function io.duelTap(a, d, sa, sd)
	local humans = playerOf(a) ~= nil or playerOf(d) ~= nil
	local secs = if humans then TIMING.duelTap else 2.4
	duelTap = { taps = { [a.idx] = 0, [d.idx] = 0 } }
	ev("duelTap", a.idx, d.idx, sa, sd, secs)
	local botRate = {}
	for _, q in { a, d } do
		if not playerOf(q) then
			botRate[q.idx] = 0.55 + math.random() * 0.35
		end
	end
	local t0 = os.clock()
	while os.clock() - t0 < secs do
		task.wait(0.2)
		for idx, r in botRate do
			if math.random() < r then
				duelTap.taps[idx] += 1
			end
		end
		Ev:FireAllClients("duelTaps", { duelTap.taps[a.idx], duelTap.taps[d.idx] })
	end
	local ta, td = duelTap.taps[a.idx], duelTap.taps[d.idx]
	duelTap = nil
	local function bonus(n)
		return if n >= 18 then 2 elseif n >= 8 then 1 else 0
	end
	return bonus(ta), bonus(td)
end
function io.duel(a, d, sa, sd, winnerIdx)
	ev("duel", a.idx, d.idx, sa, sd, winnerIdx)
	task.wait(TIMING.duel)
end
function io.spotlight(a, t, info)
	ev("spotlight", a.idx, t.idx, info)
	task.wait(TIMING.spotlight)
end
function io.playerFinished(p, place)
	ev("finished", p.idx, place)
	task.wait(2)
end
function io.gameOver(winner)
	ev("gameOver", if winner then winner.idx else nil)
end
function io.waitForRoll(p)
	if not playerOf(p) then
		-- the person left: play this turn as a bot
		return if Engine.botPreRoll(game_, p) then "flew" else "roll"
	end
	pending.roll = { idx = p.idx, result = nil }
	ev("waitRoll", p.idx)
	local r = waitFor(function()
		if not playerOf(p) then
			return "roll"
		end
		return pending.roll and pending.roll.result
	end, Config.ROLL_TIMEOUT)
	pending.roll = nil
	return r or "roll"
end
function io.endPreRoll(p, action)
	if pending.roll and pending.roll.idx == p.idx then
		pending.roll.result = action
	end
end
function io.chooseFork(p, fork)
	return ask(p, "fork", {
		title = `🪧 {fork.name}`,
		text = "Take the shortcut, or stay on the Main Road?",
		options = {
			{ id = "shortcut", label = `⚡ {fork.name} shortcut` },
			{ id = "main", label = "🛤️ Main Road" },
		},
	}, "main")
end
function io.choose(p, title, text, options)
	return ask(p, "choose", { title = title, text = text, options = options }, options[1].id)
end

----------------------------------------------------------------------
-- Starting and running a game
----------------------------------------------------------------------
local function startGame()
	if game_ then
		return
	end
	local setup = {}
	for i = 1, lobby.count do
		local s = lobby.seats[i]
		local ch = Config.CHARACTERS[i]
		local human = s and Players:GetPlayerByUserId(s.userId)
		table.insert(setup, {
			name = if human then s.name else ch.short,
			color = ch.color,
			isBot = not human,
			userId = if human then s.userId else nil,
			character = i,
		})
	end
	game_ = Engine.new(data, board, io, setup)
	ev("start")
	ShopState.raceStarted(game_)
	task.spawn(function()
		local ok, err = pcall(function()
			game_:run()
		end)
		if not ok then
			warn("Rose's Magic World game stopped:", err)
			ev("log", "⚠️ The game hit a problem and stopped. Press Play again.", "bad")
		end
		task.wait(1)
		game_ = nil
		ShopState.raceEnded()
		pending.roll = nil
		pending.asks = {}
		-- people still here keep their seats for the next race
		for i = 1, 4 do
			local s = lobby.seats[i]
			if s and not Players:GetPlayerByUserId(s.userId) then
				lobby.seats[i] = false
			end
		end
		sendLobby()
	end)
end

----------------------------------------------------------------------
-- Messages from players
----------------------------------------------------------------------
local lastAct: { [number]: number } = {}
local lastTap: { [number]: number } = {}
local lastEmote: { [number]: number } = {}
local EMOTES = 6

Act.OnServerEvent:Connect(function(player: Player, kind: unknown, a: unknown, b: unknown)
	if type(kind) ~= "string" then
		return
	end
	-- simple rate limit (taps have their own, faster one)
	local now = os.clock()
	if kind == "tap" then
		if lastTap[player.UserId] and now - lastTap[player.UserId] < 0.07 then
			return
		end
		lastTap[player.UserId] = now
	else
		if lastAct[player.UserId] and now - lastAct[player.UserId] < 0.12 then
			return
		end
		lastAct[player.UserId] = now
	end

	if kind == "hello" then
		Ev:FireClient(player, "lobby", { lobbyState() })
		if game_ then
			Ev:FireClient(player, "start", {}, snap())
			if pending.roll then
				Ev:FireClient(player, "waitRoll", { pending.roll.idx }, snap())
			end
		end
		return
	end

	if not game_ then
		if kind == "count" and type(a) == "number" and seatOf(player) then
			local n = math.clamp(math.floor(a), 2, 4)
			-- never drop a seated person
			for i = n + 1, 4 do
				if lobby.seats[i] then
					n = i
				end
			end
			lobby.count = n
			sendLobby()
		elseif kind == "seat" then
			takeSeat(player)
			sendLobby()
		elseif kind == "leaveSeat" then
			local i = seatOf(player)
			if i then
				lobby.seats[i] = false
				sendLobby()
			end
		elseif kind == "start" and seatOf(player) then
			startGame()
			sendLobby()
		end
		return
	end

	-- in a game: find this person's wizard
	local me
	for _, p in game_.players do
		if not p.isBot and p.userId == player.UserId then
			me = p
		end
	end
	if not me then
		return
	end

	if kind == "tap" then
		if duelTap and duelTap.taps[me.idx] then
			duelTap.taps[me.idx] += 1
		end
	elseif kind == "emote" then
		if type(a) ~= "number" or (lastEmote[player.UserId] and now - lastEmote[player.UserId] < 0.8) then
			return
		end
		lastEmote[player.UserId] = now
		Ev:FireAllClients("emote", { me.idx, math.clamp(math.floor(a), 1, EMOTES) })
	elseif kind == "roll" then
		if pending.roll and pending.roll.idx == me.idx and not game_.busy then
			pending.roll.result = "roll"
		end
	elseif kind == "use" then
		if type(a) ~= "number" then
			return
		end
		local k = math.floor(a)
		local target = if type(b) == "number" then game_.players[math.floor(b)] else nil
		local chk = game_:checkItem(me, k)
		if not chk.ok then
			Ev:FireClient(player, "toast", { chk.reason }, snap())
			return
		end
		task.spawn(function()
			local res = game_:useItem(me, k, target)
			if not res.ok then
				Ev:FireClient(player, "toast", { res.reason }, snap())
			end
		end)
	elseif kind == "answer" then
		if type(a) ~= "number" or type(b) ~= "string" then
			return
		end
		local q = pending.asks[a]
		if q and q.idx == me.idx then
			q.answer = b
		end
	end
end)

Players.PlayerAdded:Connect(function(player)
	takeSeat(player)
	sendLobby()
end)
for _, player in Players:GetPlayers() do
	takeSeat(player)
end

Players.PlayerRemoving:Connect(function(player)
	lastAct[player.UserId] = nil
	lastTap[player.UserId] = nil
	lastEmote[player.UserId] = nil
	if game_ then
		for _, p in game_.players do
			if p.userId == player.UserId and not p.isBot then
				p.isBot = true
				p.name ..= " 🤖"
				ev("log", `👋 {player.DisplayName} left, a bot takes over.`)
			end
		end
	else
		local i = seatOf(player)
		if i then
			lobby.seats[i] = false
		end
		sendLobby()
	end
end)

print("🌹 Rose's Magic World server ready:", #board.nodes, "tiles")
