--!nonstrict
-- Rose's Magic World: what each player sees.
-- Builds the wizards, animals, dragon and effects on this screen, plays the server's
-- events as animations, and sends the player's choices back to the server.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
pcall(function()
	-- the race shows its own player list, so hide Roblox's
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false)
end)
local TweenService = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")

local RMW = ReplicatedStorage:WaitForChild("RMW")
local Config = require(RMW:WaitForChild("Config"))
local Layout = require(RMW:WaitForChild("Layout"))
local Models = require(RMW:WaitForChild("Models"))
local data = require(RMW:WaitForChild("GameData"))
local Ui = require(script.Parent:WaitForChild("Ui"))
local CameraRig = require(script.Parent:WaitForChild("CameraRig"))
local Sfx = require(script.Parent:WaitForChild("Sfx"))
local Paint = require(script.Parent:WaitForChild("Paint"))
local Shop = require(script.Parent:WaitForChild("Shop"))

local remotes = ReplicatedStorage:WaitForChild("RMWRemotes")
local Ev: RemoteEvent = remotes:WaitForChild("Ev")
local Act: RemoteEvent = remotes:WaitForChild("Act")
local island = workspace:WaitForChild("Island")
-- the server measures the real grass height when it builds the island
while island:GetAttribute("TileY") == nil do
	task.wait(0.1)
end
Config.GROUND_Y = island:GetAttribute("GroundY")
Config.TILE_Y = island:GetAttribute("TileY")

local me = Players.LocalPlayer
local S = Config.SCALE
local V = Vector3.new
local CF = CFrame.new
local TIMING = Config.TIMING

local board = Layout.build(data)

local function tilePos(id: string): Vector3
	local n = board.byId[id]
	return V(n.x * S, Config.TILE_Y, n.z * S)
end
local function tileDir(id: string): Vector3
	local n = board.byId[id]
	return V(math.cos(n.heading), 0, math.sin(n.heading))
end

local center = V(island:GetAttribute("CenterX") or 0, Config.GROUND_Y, island:GetAttribute("CenterZ") or 0)
local radius = island:GetAttribute("Radius") or 150

local fxFolder = Instance.new("Folder")
fxFolder.Name = "RMW_Local"
fxFolder.Parent = workspace

----------------------------------------------------------------------
-- state
----------------------------------------------------------------------
local snap = nil -- last snapshot from the server
local lobbyState = nil
local pieces = {} -- idx -> { rig, pos, yaw, moving, busyUntil, status, label }
local waitingRoll = nil -- idx of the player the server waits on
local openAsk = nil
local camMode = "3d"
local focusIdx = 1

local rigCam = CameraRig.new(center, radius)
local ui

local function myIdx()
	if not snap then
		return nil
	end
	for i, p in snap.players do
		if not p.isBot and p.userId == me.UserId then
			return i
		end
	end
	return nil
end

----------------------------------------------------------------------
-- helpers for effects
----------------------------------------------------------------------
local function anchorPart(pos: Vector3)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Transparency = 1
	p.Size = V(1, 1, 1)
	p.CFrame = CF(pos)
	p.Parent = fxFolder
	return p
end

local function burst(pos: Vector3, colors: { Color3 }, count: number, speed: number?, size: number?)
	local a = anchorPart(pos)
	local pe = Instance.new("ParticleEmitter")
	pe.Rate = 0
	pe.Lifetime = NumberRange.new(0.6, 1.3)
	pe.Speed = NumberRange.new((speed or 14) * 0.5, speed or 14)
	pe.SpreadAngle = Vector2.new(180, 180)
	pe.Acceleration = V(0, -18, 0)
	pe.Drag = 2
	pe.LightEmission = 0.8
	pe.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size or 0.6), NumberSequenceKeypoint.new(1, 0) })
	local kps = {}
	for i, c in colors do
		table.insert(kps, ColorSequenceKeypoint.new((i - 1) / math.max(1, #colors - 1), c))
	end
	if #kps == 1 then
		kps[2] = ColorSequenceKeypoint.new(1, colors[1])
	end
	pe.Color = ColorSequence.new(kps)
	pe.Parent = a
	pe:Emit(count)
	task.delay(2, function()
		a:Destroy()
	end)
end

local function floatText(pos: Vector3, msg: string, color: Color3?, seconds: number?, size: number?)
	local a = anchorPart(pos)
	local b = Instance.new("BillboardGui")
	b.Size = UDim2.fromScale(size or 10, (size or 10) * 0.22)
	b.AlwaysOnTop = true
	b.LightInfluence = 0
	b.Parent = a
	local t = Instance.new("TextLabel")
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundTransparency = 1
	t.Text = msg
	t.TextScaled = true
	t.Font = Enum.Font.FredokaOne
	t.TextColor3 = color or Color3.new(1, 1, 1)
	t.TextStrokeTransparency = 0.2
	t.Parent = b
	local dur = seconds or 1.6
	TweenService:Create(a, TweenInfo.new(dur, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { CFrame = CF(pos + V(0, 3, 0)) }):Play()
	task.delay(dur * 0.7, function()
		TweenService:Create(t, TweenInfo.new(dur * 0.3), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	end)
	task.delay(dur, function()
		a:Destroy()
	end)
	return a
end

-- emoji that circle a wizard's head for a while
local function orbit(idx: number, emoji: string, count: number, seconds: number)
	local pc = pieces[idx]
	if not pc then
		return
	end
	local parts = {}
	for k = 1, count do
		local a = anchorPart(pc.pos)
		local b = Instance.new("BillboardGui")
		b.Size = UDim2.fromScale(1.6, 1.6)
		b.LightInfluence = 0
		b.Parent = a
		local t = Instance.new("TextLabel")
		t.Size = UDim2.fromScale(1, 1)
		t.BackgroundTransparency = 1
		t.Text = emoji
		t.TextScaled = true
		t.Parent = b
		parts[k] = a
	end
	local t0 = os.clock()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local t = os.clock() - t0
		if t > seconds or not pieces[idx] then
			conn:Disconnect()
			for _, a in parts do
				a:Destroy()
			end
			return
		end
		for k, a in parts do
			local ang = t * 4 + k / count * math.pi * 2
			a.CFrame = CF(pieces[idx].pos + V(math.cos(ang) * 2.2, 7.6 + math.sin(t * 6 + k) * 0.2, math.sin(ang) * 2.2))
		end
	end)
end

----------------------------------------------------------------------
-- wizards
----------------------------------------------------------------------
local function slotOffset(idx: number, nodeId: string)
	if not snap then
		return V()
	end
	local here = {}
	for i, p in snap.players do
		if p.node == nodeId and not (pieces[i] and pieces[i].moving) then
			table.insert(here, i)
		end
	end
	if #here <= 1 then
		return V()
	end
	local k = table.find(here, idx) or 1
	local a = (k - 1) / #here * math.pi * 2
	return V(math.cos(a) * 3.2, 0, math.sin(a) * 3.2)
end

-- painted picture heights in studs (the web sizes times Config.SCALE)
local MAGE_H = { rose = 9.2, teal = 9.8, sunny = 9.2, violet = 8.6 }
local CREATURE = { bobcat = "animal-bobcat", snake = "animal-snake", crocodile = "animal-crocodile", panther = "animal-panther", jaguar = "animal-panther", lion = "animal-lion", spider = "animal-spider" }
local CREATURE_H = { ["animal-lion"] = 12.8, ["animal-spider"] = 12.8, ["animal-crocodile"] = 9.6, ["animal-panther"] = 9.6 }

local function fadePiece(pc, k: number)
	if pc.sprite then
		pc.sprite.img.ImageTransparency = k
	else
		pc.rig:setTransparency(k)
	end
end

local function makePiece(idx: number, p)
	local ch = Config.CHARACTERS[p.character or idx] or Config.CHARACTERS[1]
	local rig = Models.wizard(ch, fxFolder)
	local pos = tilePos(p.node)
	local pc = {
		rig = rig,
		pos = pos,
		yaw = tileDir(p.node),
		moving = false,
		status = nil,
	}
	-- name tag
	local tag = Instance.new("BillboardGui")
	tag.Size = UDim2.fromOffset(160, 44)
	tag.StudsOffsetWorldSpace = V(0, 10.5, 0)
	tag.LightInfluence = 0
	tag.MaxDistance = 90
	tag.Parent = rig.parts[1]
	local l = Instance.new("TextLabel")
	l.Size = UDim2.fromScale(1, 1)
	l.BackgroundTransparency = 1
	l.TextScaled = true
	l.Font = Enum.Font.FredokaOne
	l.TextColor3 = Color3.fromHex(p.color)
	l.TextStrokeTransparency = 0.25
	l.Text = p.name
	l.Parent = tag
	pc.tag = l
	-- fire for "burned"
	pc.fire = Instance.new("Fire")
	pc.fire.Enabled = false
	pc.fire.Size = 5
	pc.fire.Heat = 9
	pc.fire.Parent = rig.parts[3]
	-- the painted magician stands in for the part-built wizard
	pc.mage = ch.key
	pc.sprite = Paint.new(`mage-{ch.key}-idle`, MAGE_H[ch.key] or 9, 24 / 860)
	if pc.sprite then
		rig:setTransparency(1)
		tag.StudsOffsetWorldSpace = V(0, (MAGE_H[ch.key] or 9) + 2 + (idx - 1) * 1.8, 0) -- stacked, so names on one tile stay readable
		if ch.key == "violet" then
			-- a soft glow around the floating crescent moon
			local glow = Instance.new("PointLight")
			glow.Color = Color3.fromHex("#ffe9a8")
			glow.Range = 14
			glow.Brightness = 1.2
			glow.Parent = pc.sprite.part
		end
		local sp = Instance.new("ParticleEmitter")
		sp.Enabled = false
		sp.Rate = 40
		sp.Lifetime = NumberRange.new(0.6, 1.1)
		sp.Speed = NumberRange.new(1, 3)
		sp.SpreadAngle = Vector2.new(180, 180)
		sp.LightEmission = 1
		sp.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7), NumberSequenceKeypoint.new(1, 0) })
		sp.Color = ColorSequence.new({
			ColorSequenceKeypoint.new(0, Color3.fromHex("#ff5c8a")),
			ColorSequenceKeypoint.new(0.33, Color3.fromHex("#ffd36b")),
			ColorSequenceKeypoint.new(0.66, Color3.fromHex("#7ad8ff")),
			ColorSequenceKeypoint.new(1, Color3.fromHex("#b48cff")),
		})
		sp.Parent = pc.sprite.part
		pc.sparkle = sp
	end
	pieces[idx] = pc
	return pc
end

local function setPose(idx: number, pose: string, hold: number?)
	local pc = pieces[idx]
	if not pc then
		return
	end
	pc.rig.pose = pose
	pc.rig.poseT = os.clock()
	pc.poseUntil = if hold then os.clock() + hold else nil
end

local function syncPieces()
	if not snap then
		return
	end
	for i, p in snap.players do
		local pc = pieces[i] or makePiece(i, p)
		if not pc.moving and not pc.hold then
			pc.target = tilePos(p.node) + slotOffset(i, p.node)
		end
		local stIcon = if p.status then ({ asleep = "💤", burned = "🔥", sneezing = "🤧", stunned = "💫" })[p.status.type] or "⏳" else nil
		local vip = Shop.owns(p.userId, "FestivalVIP")
		pc.tag.TextColor3 = if vip then Color3.fromHex("#ffd36b") else Color3.fromHex(p.color)
		pc.trail = Shop.owns(p.userId, "SparkleTrail")
		if vip and pc.sprite and not pc.vipGlow then
			local g = Instance.new("PointLight")
			g.Color = Color3.fromHex("#ffd36b")
			g.Range = 12
			g.Brightness = 1.4
			g.Parent = pc.sprite.part
			pc.vipGlow = g
		end
		pc.tag.Text = (if vip then "👑 " else "") .. `{p.name}  🗡️{p.swords}` .. (if p.shieldSteps > 0 then " 👑" else "") .. (if stIcon then `  {stIcon}{p.status.turns}` else "")
		local st = if p.status then p.status.type else nil
		if p.finished then
			st = "cheer"
		end
		pc.status = st
		pc.fire.Enabled = st == "burned"
		if not pc.poseUntil then
			pc.rig.pose = st or "idle"
		end
	end
end

----------------------------------------------------------------------
-- hazard animals, wandering wildlife, the dragon, lanterns
----------------------------------------------------------------------
local hazardRigs = {} -- nodeId -> {rig, cf, attackT}
local function buildHazards()
	for _, n in board.nodes do
		if n.kind == "hazard" then
			local rig
			if n.hazard == "snake" then
				rig = Models.snake(fxFolder)
			elseif n.hazard == "spider" then
				rig = Models.spider(fxFolder)
			elseif n.hazard == "crocodile" then
				rig = Models.crocodile(fxFolder)
			else
				rig = Models.bigCat(n.hazard, fxFolder)
			end
			local pos = tilePos(n.id)
			local dir = tileDir(n.id)
			local side = dir:Cross(V(0, 1, 0)).Unit
			local spot = V(pos.X, Config.GROUND_Y, pos.Z) + side * 8
			local cf = CFrame.lookAt(spot, V(pos.X, Config.GROUND_Y, pos.Z))
			hazardRigs[n.id] = { rig = rig, cf = cf, attackT = -10, hurtT = -10, tile = V(pos.X, Config.GROUND_Y, pos.Z) }
			local art = CREATURE[n.hazard]
			local sp = art and Paint.new(art, CREATURE_H[art] or 8.4)
			if sp then
				hazardRigs[n.id].sprite = sp
				rig:setTransparency(1)
			end
			-- a little scene around each one
			if n.hazard == "spider" then
				for k = 0, 7 do
					local p = Instance.new("Part")
					p.Anchored = true
					p.CanCollide = false
					p.Material = Enum.Material.Neon
					p.Color = Color3.fromHex("#e8e8f0")
					p.Transparency = 0.55
					p.Size = V(0.08, 9, 0.08)
					p.CFrame = CF(spot + V(0, 5, 0)) * CFrame.Angles(0, math.atan2(side.X, side.Z), k / 8 * math.pi)
					p.Parent = fxFolder
				end
			end
		end
	end
end

-- the painted night festival: landmarks at special tiles, festival props scattered on the grass,
-- and painted pictures over the item tiles (the Roblox twin of placeArt in web/src/art.js)
local ITEM_ART = { sword = "item-sword", potion = "item-potion-sleep", wings = "item-wings", cane = "item-cane", boots = "item-boots", shield = "item-crown-shield", trap = "item-trap" }
local PROPS = {
	{ "prop-lantern-tree", 20, true },
	{ "prop-mushroom-house", 15, true },
	{ "prop-snail-stall", 12, true },
	{ "prop-drum-frog", 9, false },
	{ "prop-fish-pond", 8, false },
	{ "prop-cake-cart", 10, true },
	{ "prop-bamboo", 18, false },
	{ "prop-pine", 22, false },
	{ "prop-pine", 18, false },
}
local function glowAt(s, h: number)
	local l = Instance.new("PointLight")
	l.Color = Color3.fromHex("#ffb860")
	l.Range = 22
	l.Brightness = 1.6
	l.Shadows = false
	local a = Instance.new("Attachment")
	a.Position = V(0, h * 0.55, 0)
	a.Parent = s.part
	l.Parent = a
end
local function placeFestival()
	local terrainOnly = RaycastParams.new()
	terrainOnly.FilterType = Enum.RaycastFilterType.Include
	terrainOnly.FilterDescendantsInstances = { workspace.Terrain }
	local function ground(x: number, z: number): (number?, Enum.Material?)
		local r = workspace:Raycast(V(x, 300, z), V(0, -600, 0), terrainOnly)
		if not r then
			return nil, nil
		end
		return r.Position.Y, r.Material
	end
	local function nearRoad(x: number, z: number, d: number): boolean
		for _, n in board.nodes do
			local dx, dz = n.x * S - x, n.z * S - z
			if dx * dx + dz * dz < d * d then
				return true
			end
		end
		return false
	end
	-- landmarks beside special tiles
	local LAND = { checkpoint = { "prop-crystal-checkpoint", 18, 12 }, start = { "prop-dragon-gate", 18, 13 }, finish = { "prop-castle", 56, 40 }, portal = { "prop-portal", 12, 9 }, fork = { "prop-signpost", 10.4, 7.5 } }
	for _, n in board.nodes do
		local L = LAND[n.kind]
		if L then
			local pos = tilePos(n.id)
			local side = tileDir(n.id):Cross(V(0, 1, 0)).Unit
			local spot = V(pos.X, 0, pos.Z) - side * L[3]
			local y = ground(spot.X, spot.Z) or Config.GROUND_Y
			local sp = Paint.new(L[1], L[2])
			if sp then
				Paint.place(sp, V(spot.X, y, spot.Z))
				if n.kind == "start" or n.kind == "checkpoint" then
					glowAt(sp, L[2])
				end
			end
		end
		if n.kind == "item" and n.item and ITEM_ART[n.item] then
			local tile = island:FindFirstChild("Tiles") and island.Tiles:FindFirstChild("Tile_" .. n.id)
			local icon = tile and tile:FindFirstChild("ItemIcon", true)
			local sp = Paint.new(ITEM_ART[n.item], 5.5)
			if sp then
				Paint.place(sp, tilePos(n.id) + V(0, 1.2, 0))
				if icon then
					for _, g in icon:GetChildren() do
						if g:IsA("BillboardGui") then
							g.Enabled = false
						end
					end
				end
			end
		end
	end
	-- festival props on open grass
	local rng = Random.new(7)
	local placed, tries, used = 0, 0, {}
	while placed < 46 and tries < 900 do
		tries += 1
		local a, r = rng:NextNumber() * math.pi * 2, math.sqrt(rng:NextNumber()) * radius * 0.88
		local x, z = center.X + math.cos(a) * r, center.Z + math.sin(a) * r
		local y, mat = ground(x, z)
		local ok = y ~= nil and mat ~= Enum.Material.Water and mat ~= Enum.Material.Sand and not nearRoad(x, z, 11)
		if ok then
			for _, q in used do
				if (q - V(x, 0, z)).Magnitude < 14 then
					ok = false
					break
				end
			end
		end
		if ok then
			local P = PROPS[1 + (placed % #PROPS)]
			local sp = Paint.new(P[1], P[2] * (0.85 + rng:NextNumber() * 0.3))
			if sp then
				Paint.place(sp, V(x, y :: number, z))
				if P[3] and placed < 24 then
					glowAt(sp, P[2])
				end
			end
			table.insert(used, V(x, 0, z))
			placed += 1
		end
		if tries % 60 == 0 then
			task.wait()
		end
	end
end

local wildRigs = {} -- id -> {rig, pos, target, yaw}
local function syncWildlife()
	if not snap then
		return
	end
	for _, w in snap.wildlife do
		local wr = wildRigs[w.id]
		if not wr then
			local rig = if w.kind == "crocodile" then Models.crocodile(fxFolder) else Models.bigCat("jaguar", fxFolder)
			wr = { rig = rig, pos = tilePos(w.node), yaw = V(1, 0, 0) }
			local art = CREATURE[w.kind]
			wr.sprite = art and Paint.new(art, CREATURE_H[art] or 8.4)
			wildRigs[w.id] = wr
		end
		local n = board.byId[w.node]
		local side = tileDir(w.node):Cross(V(0, 1, 0)).Unit
		wr.target = V(n.x * S, Config.GROUND_Y - (if w.kind == "crocodile" then 0.8 else 0), n.z * S) - side * 4.5
		wr.away = w.away
		if wr.sprite then
			wr.rig:setTransparency(1)
			Paint.show(wr.sprite, not w.away)
		else
			wr.rig:setTransparency(if w.away then 1 else 0)
		end
	end
end

local dragon = Models.dragon(fxFolder)
dragon.scale = 1
local dragonFire = Instance.new("ParticleEmitter")
dragonFire.Enabled = false
dragonFire.Rate = 140
dragonFire.Lifetime = NumberRange.new(0.6, 1.0)
dragonFire.Speed = NumberRange.new(40, 55)
dragonFire.SpreadAngle = Vector2.new(10, 10)
dragonFire.Acceleration = V(0, 6, 0)
dragonFire.LightEmission = 1
dragonFire.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.2), NumberSequenceKeypoint.new(1, 5) })
dragonFire.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(1, 1) })
dragonFire.Color = ColorSequence.new(Color3.fromHex("#fff0a0"), Color3.fromHex("#ff3a10"))
dragonFire.EmissionDirection = Enum.NormalId.Front
dragonFire.Parent = dragon.mouth
local dragonLight = Instance.new("PointLight")
dragonLight.Color = Color3.fromHex("#ff8a2a")
dragonLight.Range = 40
dragonLight.Brightness = 0
dragonLight.Parent = dragon.mouth
local breathUntil, nextBreath = 0, os.clock() + 8
-- the painted dragon rides on the part-built dragon's path; a lantern whale drifts the other way
local dragonSprite = Paint.new("fly-dragon", 22, 0.5)
if dragonSprite then
	dragon:setTransparency(1)
end
local whale = Paint.new("fly-lantern-whale", 26, 0.5)
local whalePrev = center
if whale then
	local wl = Instance.new("PointLight")
	wl.Color = Color3.fromHex("#ffc070")
	wl.Range = 40
	wl.Brightness = 2
	wl.Parent = whale.part
end

local lanterns = {}
do
	local rng = Random.new(11)
	for _ = 1, 22 do
		local p = Instance.new("Part")
		p.Anchored = true
		p.CanCollide = false
		p.Shape = Enum.PartType.Ball
		p.Size = V(1.4, 1.8, 1.4)
		p.Material = Enum.Material.Neon
		p.Color = Color3.fromHex("#ffb84a")
		p.Parent = fxFolder
		local a, r = rng:NextNumber() * math.pi * 2, rng:NextNumber() * radius * 0.85
		table.insert(lanterns, { part = p, base = center + V(math.cos(a) * r, 22 + rng:NextNumber() * 30, math.sin(a) * r), ph = rng:NextNumber() * 10 })
	end
end

-- rain
local rainPart = anchorPart(center)
local rain = Instance.new("ParticleEmitter")
rain.Enabled = false
rain.Rate = 600
rain.Lifetime = NumberRange.new(1, 1.4)
rain.Speed = NumberRange.new(60, 70)
rain.EmissionDirection = Enum.NormalId.Bottom
rain.Size = NumberSequence.new(0.12)
rain.Squash = NumberSequence.new(-3)
rain.Transparency = NumberSequence.new(0.4)
rain.Color = ColorSequence.new(Color3.fromHex("#cfe3ff"))
rain.Parent = rainPart
rainPart.Size = V(120, 1, 120)

local function syncWeather()
	if not snap then
		return
	end
	rain.Enabled = snap.weather.rain > 0
	local atm = Lighting:FindFirstChildOfClass("Atmosphere")
	if atm then
		TweenService:Create(atm, TweenInfo.new(2), { Density = if snap.weather.fog > 0 then 0.45 elseif snap.weather.rain > 0 then 0.38 else 0.28 }):Play()
	end
	TweenService:Create(Lighting, TweenInfo.new(2), { Brightness = if snap.weather.rain > 0 then 1.5 else 2.2 }):Play()
end

-- traps are only shown to the player who set them
local trapMarks = {}
local function syncTraps()
	for _, m in trapMarks do
		m:Destroy()
	end
	table.clear(trapMarks)
	if not snap then
		return
	end
	local mine = myIdx()
	for _, t in snap.traps do
		if t[2] == mine then
			local p = Instance.new("Part")
			p.Anchored = true
			p.CanCollide = false
			p.Shape = Enum.PartType.Cylinder
			p.Size = V(0.3, 3.4, 3.4)
			p.Color = Color3.fromHex("#8a8a8a")
			p.Material = Enum.Material.DiamondPlate
			p.CFrame = CF(tilePos(t[1]) + V(0, 0.2, 2)) * CFrame.Angles(0, 0, math.pi / 2)
			p.Parent = fxFolder
			table.insert(trapMarks, p)
		end
	end
end

local function glowPart(size: Vector3, color: Color3, shape: Enum.PartType?)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Material = Enum.Material.Neon
	p.Color = color
	p.Size = size
	if shape then
		p.Shape = shape
	end
	p.Parent = fxFolder
	return p
end

----------------------------------------------------------------------
-- event animations
----------------------------------------------------------------------
local function arc(idx: number, from: Vector3, to: Vector3, seconds: number, height: number, spin: number?)
	local pc = pieces[idx]
	if not pc then
		return
	end
	pc.moving = true
	local dir = to - from
	if V(dir.X, 0, dir.Z).Magnitude > 0.5 then
		pc.yaw = V(dir.X, 0, dir.Z).Unit
	end
	local t0 = os.clock()
	while true do
		local k = math.min(1, (os.clock() - t0) / seconds)
		local e = k * k * (3 - 2 * k)
		pc.pos = from:Lerp(to, e) + V(0, math.sin(k * math.pi) * height, 0)
		pc.spin = (spin or 0) * k * math.pi * 2
		if k >= 1 then
			break
		end
		RunService.RenderStepped:Wait()
	end
	pc.spin = 0
	pc.moving = false
	pc.target = to
end

local function stepTo(idx: number, fromId: string, toId: string)
	Sfx.play("hop")
	task.spawn(arc, idx, tilePos(fromId), tilePos(toId), TIMING.hop * 0.9, 2.2)
end

local function teleport(idx: number, fromId: string, toId: string, how: string)
	local from, to = tilePos(fromId), tilePos(toId)
	if how == "fly" then
		local dist = (to - from).Magnitude
		burst(from + V(0, 3, 0), { Color3.fromHex("#ffffff"), Color3.fromHex("#bfe8ff") }, 40)
		task.spawn(arc, idx, from, to, TIMING.fly(dist) * 0.95, math.clamp(dist * 0.35, 12, 45))
	elseif how == "portal" then
		task.spawn(function()
			local pc = pieces[idx]
			burst(from + V(0, 3, 0), { Color3.fromHex("#d6b8ff"), Color3.fromHex("#7a3cff") }, 60, 18)
			if pc then
				fadePiece(pc, 0.7)
			end
			task.wait(TIMING.portal * 0.45)
			if pc then
				pc.pos = to
				pc.target = to
				burst(to + V(0, 3, 0), { Color3.fromHex("#d6b8ff"), Color3.fromHex("#7a3cff") }, 60, 18)
				task.wait(0.15)
				fadePiece(pc, 0)
			end
		end)
	else
		-- knockback: tumble through the air
		setPose(idx, "hit", TIMING.knockback)
		task.spawn(arc, idx, from, to, TIMING.knockback * 0.95, 9, 2)
	end
end

-- A chest on a tile: the lid swings open, light and sparkles burst out,
-- and the item rises out of it with its name.
local chestBusy = {}
local function openChestFx(nodeId: string, pos: Vector3, info)
	info = info or {}
	local tile = island:FindFirstChild("Tiles") and island.Tiles:FindFirstChild("Tile_" .. nodeId)
	local model = tile and tile:FindFirstChild("Chest", true)
	local lid = {}
	local hinge
	if model and info.open and not chestBusy[model] then
		chestBusy[model] = true
		local base
		for _, p in model:GetChildren() do
			if p:IsA("BasePart") then
				if math.abs(p.Size.Y - 1.4) < 0.01 and p.Shape == Enum.PartType.Block then
					base = p
				else
					table.insert(lid, { part = p, cf = p.CFrame })
				end
			end
		end
		if base then
			hinge = base.CFrame * CF(0, 0.7, 0.8)
		else
			lid = {}
		end
	end
	local function setLid(a: number)
		if not hinge then
			return
		end
		local rot = hinge * CFrame.Angles(a, 0, 0) * hinge:Inverse()
		for _, l in lid do
			l.part.CFrame = rot * l.cf
		end
	end
	local glow
	if hinge then
		Sfx.play("lid")
		glow = Instance.new("PointLight")
		glow.Color = Color3.fromHex("#ffd36b")
		glow.Range = 16
		glow.Brightness = 0
		glow.Parent = lid[1].part
		local t0 = os.clock()
		while true do
			local k = math.min(1, (os.clock() - t0) / 0.45)
			local e = 1 - (1 - k) ^ 3
			setLid(e * 1.9 + math.sin(k * math.pi) * 0.15)
			glow.Brightness = e * 3
			if k >= 1 then
				break
			end
			task.wait()
		end
	end
	local top = (if hinge then hinge.Position else pos + V(0, 1.5, 0))
	burst(top + V(0, 0.5, 0), { Color3.fromHex("#fff3b0"), Color3.fromHex("#ffb02a"), Color3.fromHex("#ffffff") }, 70, 18)
	-- the painted item rises out of the chest (or above the tile) and fades
	local key = if info.item == "potion" and info.kind then `item-potion-{info.kind}` elseif info.item then ITEM_ART[info.item] else nil
	local pic = key and Paint.new(key, 5)
	if pic then
		task.spawn(function()
			local base = top + V(0, if hinge then 0.5 else 8, 0)
			local t0 = os.clock()
			while true do
				local k = math.min(1, (os.clock() - t0) / 2.4)
				Paint.place(pic, base + V(0, (1 - (1 - math.min(1, k * 2)) ^ 3) * 5, 0))
				pic.img.ImageTransparency = math.max(0, (k - 0.75) * 4)
				if k >= 1 then
					break
				end
				RunService.RenderStepped:Wait()
			end
			pic.part:Destroy()
		end)
	end
	if info.label then
		Sfx.play("found")
		floatText(top + V(0, 2, 0), info.label, Color3.fromHex("#fff6c8"), 2.6, 16)
		if info.idx and info.idx == myIdx() then
			ui:showBanner(`✨ You found {info.label}!`, 2.6)
		end
	end
	if hinge then
		task.wait(2.4)
		local t0 = os.clock()
		while true do
			local k = math.min(1, (os.clock() - t0) / 0.35)
			setLid((1 - k) * 1.9)
			glow.Brightness = (1 - k) * 3
			if k >= 1 then
				break
			end
			task.wait()
		end
		setLid(0)
		glow:Destroy()
		chestBusy[model] = nil
	end
end

local function fx(kind: string, nodeId: string, extra)
	local pos = tilePos(nodeId)
	if kind == "chest" then
		task.spawn(openChestFx, nodeId, pos, extra)
	elseif kind == "hazard" then
		local h = hazardRigs[nodeId]
		if h then
			h.attackT = os.clock()
		end
	elseif kind == "win" then
		local h = hazardRigs[nodeId]
		if h then
			h.hurtT = os.clock()
		end
		-- the magician swings two glowing sword slashes at the creature
		local foe = if h then h.cf.Position else pos + tileDir(nodeId) * 6
		if snap then
			for i, q in snap.players do
				if q.node == nodeId then
					setPose(i, "cast", 0.9)
				end
			end
		end
		task.spawn(function()
			for n = 1, 2 do
				local at = pos:Lerp(V(foe.X, pos.Y, foe.Z), 0.55) + V(0, 5, 0)
				local look = CFrame.lookAt(at, V(foe.X, at.Y, foe.Z) + V(0.01, 0, 0))
				local blade = glowPart(V(0.35, 7, 0.35), Color3.fromHex("#e8f6ff"))
				Sfx.play("swish")
				local t0 = os.clock()
				while true do
					local k = math.min(1, (os.clock() - t0) / 0.22)
					local swing = (if n == 1 then 1 else -1) * (-1.1 + k * 2.2)
					blade.CFrame = look * CFrame.Angles(0, 0, swing)
					blade.Transparency = k * 0.7
					if k >= 1 then
						break
					end
					RunService.RenderStepped:Wait()
				end
				burst(at, { Color3.fromHex("#ffffff"), Color3.fromHex("#9fe0ff") }, 25, 16, 0.5)
				blade:Destroy()
				task.wait(0.08)
			end
		end)
		burst(pos + V(0, 3, 0), { Color3.fromHex("#ff5c8a"), Color3.fromHex("#ffd36b"), Color3.fromHex("#6fd8ff") }, 80, 22)
		floatText(pos + V(0, 7, 0), "⚔️ Victory!", Color3.fromHex("#ffd36b"), 1.6)
	elseif kind == "wildlife" then
		floatText(pos + V(0, 7, 0), "❗", Color3.fromHex("#ff6a4a"), 1.2, 4)
	elseif kind == "duel" then
		burst(pos + V(0, 4, 0), { Color3.fromHex("#bfe8ff"), Color3.fromHex("#ffffff") }, 80, 26)
	elseif kind == "portal" then
		burst(pos + V(0, 3, 0), { Color3.fromHex("#d6b8ff"), Color3.fromHex("#7a3cff") }, 50)
	elseif kind == "shield" then
		local dome = anchorPart(pos + V(0, 3, 0))
		dome.Shape = Enum.PartType.Ball
		dome.Size = V(9, 9, 9)
		dome.Material = Enum.Material.ForceField
		dome.Color = Color3.fromHex("#ffd36b")
		dome.Transparency = 0
		TweenService:Create(dome, TweenInfo.new(1.6), { Size = V(11, 11, 11), Transparency = 1 }):Play()
		task.delay(1.7, function()
			dome:Destroy()
		end)
	elseif kind == "cast" then
		if type(extra) == "number" then
			setPose(extra, "cast", 0.9)
			local pc = pieces[extra]
			if pc then
				burst(pc.pos + V(0, 7, 0), { Color3.fromHex("#ffffff"), Color3.fromHex("#c8a0ff") }, 30, 10, 0.4)
			end
		end
	elseif kind == "hit" then
		if type(extra) == "number" then
			setPose(extra, "hit", 0.8)
		end
	elseif kind == "trap" then
		-- two iron jaws spring up out of the tile and snap shut
		local hinge = CFrame.lookAt(pos + V(0, 0.4, 0), pos + V(0, 0.4, 0) + tileDir(nodeId))
		local jaws = {}
		for _, side in { 1, -1 } do
			local j = Instance.new("Part")
			j.Anchored = true
			j.CanCollide = false
			j.CanQuery = false
			j.Size = V(4.2, 0.45, 2.6)
			j.Color = Color3.fromHex("#55555e")
			j.Material = Enum.Material.Metal
			j.Parent = fxFolder
			table.insert(jaws, { part = j, side = side })
		end
		local function setJaws(ang: number)
			for _, j in jaws do
				j.part.CFrame = hinge * CFrame.Angles(-j.side * ang, 0, 0) * CF(0, 0, j.side * 1.3)
			end
		end
		setJaws(0)
		task.spawn(function()
			local t0 = os.clock()
			while true do
				local k = math.min(1, (os.clock() - t0) / 0.18)
				setJaws(k * k * math.pi * 0.47)
				if k >= 1 then
					break
				end
				RunService.RenderStepped:Wait()
			end
			Sfx.play("clang")
			burst(pos + V(0, 2.5, 0), { Color3.fromHex("#d0d0d8"), Color3.fromHex("#5a3a2a") }, 50, 14)
			if snap then
				for i, q in snap.players do
					if q.node == nodeId then
						setPose(i, "hit", 1.4)
						orbit(i, "💫", 3, 1.6)
					end
				end
			end
			task.wait(1.3)
			for _, j in jaws do
				TweenService:Create(j.part, TweenInfo.new(0.4), { Transparency = 1 }):Play()
			end
			task.wait(0.45)
			for _, j in jaws do
				j.part:Destroy()
			end
		end)
		floatText(pos + V(0, 6, 0), "🪤 SNAP!", Color3.fromHex("#ffffff"), 1.4)
	end
end

-- The item moment: camera flies to the target, the potion or cane flies over,
-- a funny reaction plays, a label says what happened, then the camera goes back.
local function spotlight(aIdx: number, tIdx: number, info)
	local a, t = pieces[aIdx], pieces[tIdx]
	if not a or not t then
		return
	end
	rigCam:startCinema(t.pos, a.pos)
	task.wait(0.6)
	setPose(aIdx, "cast", 1)
	Sfx.play("swish")
	-- projectile
	local proj = Instance.new("Part")
	proj.Anchored = true
	proj.CanCollide = false
	proj.Parent = fxFolder
	if info.item == "cane" then
		proj.Size = V(0.35, 4, 0.35)
		proj.Color = Color3.fromHex("#8a5a2b")
		proj.Material = Enum.Material.Wood
	else
		proj.Shape = Enum.PartType.Ball
		proj.Size = V(1.3, 1.6, 1.3)
		proj.Material = Enum.Material.Glass
		proj.Transparency = 0.15
		proj.Color = ({ fire = Color3.fromHex("#ff6a2a"), sleep = Color3.fromHex("#7ab8ff"), pepper = Color3.fromHex("#ff3a5a") })[info.kind] or Color3.fromHex("#c08aff")
		local l = Instance.new("PointLight")
		l.Color = proj.Color
		l.Range = 12
		l.Brightness = 2
		l.Parent = proj
	end
	local from = a.pos + V(0, 7, 0)
	local dir = t.pos - a.pos
	if dir.Magnitude > 40 then
		from = t.pos - dir.Unit * 40 + V(0, 7, 0)
	end
	local to = t.pos + V(0, 5, 0)
	local t0 = os.clock()
	while true do
		local k = math.min(1, (os.clock() - t0) / 0.85)
		proj.CFrame = CF(from:Lerp(to, k) + V(0, math.sin(k * math.pi) * 8, 0)) * CFrame.Angles(k * 12, 0, k * 9)
		if k >= 1 then
			break
		end
		RunService.RenderStepped:Wait()
	end
	proj:Destroy()
	Sfx.play(if info.blocked then "clang" elseif info.item == "cane" then "lid" else "glass")
	local head = t.pos + V(0, 8, 0)
	if info.blocked then
		fx("shield", board.byId and snap.players[tIdx].node or "0")
		floatText(head, "🛡️ BLOCKED!", Color3.fromHex("#ffd36b"), 2.2)
	elseif info.item == "cane" then
		burst(head, { Color3.fromHex("#ffffff"), Color3.fromHex("#ffd36b") }, 60, 20)
		setPose(tIdx, "hit", 1.2)
		floatText(head, "💥 BONK!", Color3.fromHex("#ffd36b"), 2.2, 12)
		orbit(tIdx, "⭐", 4, 2.8)
	elseif info.kind == "sleep" then
		burst(head, { Color3.fromHex("#bfe0ff"), Color3.fromHex("#7ab8ff") }, 40)
		floatText(head, "🥱 Yaaawn…", Color3.fromHex("#cfe3ff"), 2.2)
		setPose(tIdx, "asleep")
		task.spawn(function()
			for _ = 1, 5 do
				floatText(t.pos + V(1.5, 7, 0), "💤", nil, 1.4, 3)
				task.wait(0.45)
			end
		end)
	elseif info.kind == "fire" then
		burst(head, { Color3.fromHex("#fff0a0"), Color3.fromHex("#ff3a10") }, 70, 18)
		floatText(head, "🔥 HOT HOT HOT!", Color3.fromHex("#ffb04a"), 2.2, 12)
		setPose(tIdx, "burned", 2.6)
		orbit(tIdx, "🔥", 5, 2.6)
	elseif info.kind == "pepper" then
		floatText(head, "Ah… ah…", Color3.fromHex("#ffd0d0"), 1.2)
		setPose(tIdx, "sneezing")
		task.wait(1.1)
		burst(t.pos + V(0, 6.5, 0) + t.yaw * 2, { Color3.fromHex("#ff6a5a"), Color3.fromHex("#ffffff") }, 70, 24)
		floatText(head, "🤧 ACHOOO!", Color3.fromHex("#ff8a8a"), 1.8, 12)
	end
	task.wait(0.9)
	floatText(t.pos + V(0, 11, 0), info.text, Color3.new(1, 1, 1), 2.8, 18)
	ui:showBanner(info.text, 2.6)
	task.wait(2.0)
	rigCam:endCinema()
	syncPieces()
end

-- Wizard duel: the two magicians step apart and face each other, and their spells meet
-- in a crackling ball between them. While the duelists tap, the ball is pushed back and
-- forth; at the end it slams into the loser.
local duelScene = nil

local function headLabel(color: Color3)
	local a = anchorPart(V())
	local b = Instance.new("BillboardGui")
	b.Size = UDim2.fromScale(7, 1.5)
	b.AlwaysOnTop = true
	b.LightInfluence = 0
	b.Parent = a
	local t = Instance.new("TextLabel")
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundTransparency = 1
	t.TextScaled = true
	t.Font = Enum.Font.FredokaOne
	t.TextColor3 = color
	t.TextStrokeTransparency = 0.1
	t.Parent = b
	return a, t
end

local function tapBonus(n: number): number
	return if n >= 18 then 2 elseif n >= 8 then 1 else 0
end

local function endDuelScene()
	local sc = duelScene
	if not sc then
		return
	end
	duelScene = nil
	sc.conn:Disconnect()
	for _, x in sc.parts do
		x:Destroy()
	end
	if sc.tapBtn then
		sc.tapBtn:Destroy()
	end
	for _, idx in { sc.a, sc.d } do
		local pc = pieces[idx]
		if pc then
			pc.hold = nil
		end
	end
	for _, part in sc.faded do
		part.LocalTransparencyModifier = 0
	end
	for _, gui in sc.hiddenArt do
		gui.Enabled = true
	end
	rigCam:endCinema()
	syncPieces()
end

local function duelLabels(sc)
	local function line(power: number, taps: number)
		local b = tapBonus(taps)
		return `🗡️ {power}` .. (if taps > 0 then `   ⚡{taps}` .. (if b > 0 then ` (+{b})` else "") else "")
	end
	sc.textA.Text = line(sc.sa, sc.ta)
	sc.textD.Text = line(sc.sd, sc.td)
end

local function startDuel(aIdx: number, dIdx: number, sa: number, sd: number, secs: number)
	endDuelScene()
	local a, d = pieces[aIdx], pieces[dIdx]
	if not a or not d or not snap then
		return
	end
	local base = (a.pos + d.pos) / 2
	local axis = a.pos - d.pos
	axis = V(axis.X, 0, axis.Z)
	if axis.Magnitude < 0.5 then
		axis = tileDir(snap.players[aIdx].node):Cross(V(0, 1, 0))
	end
	axis = axis.Unit
	-- step apart and face each other
	a.hold, d.hold = true, true
	a.target, d.target = base + axis * 7, base - axis * 7
	a.yaw, d.yaw = -axis, axis
	-- side-on camera, far enough back to see both magicians, on the side the camera is already on
	-- pick the side with the clearer view; trees in the way pull the camera closer
	local perp = axis:Cross(V(0, 1, 0))
	local look = base + V(0, 4.5, 0)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { fxFolder, island:FindFirstChild("Tiles") or fxFolder }
	local best, bestD = perp, -1
	for _, side in { perp, -perp } do
		local dir = (side * 25 + V(0, 5, 0))
		local hit = workspace:Raycast(look, dir, params)
		local dist = if hit then (hit.Position - look).Magnitude - 1.5 else dir.Magnitude
		if dist > bestD then
			best, bestD = side, dist
		end
	end
	local k = math.clamp(bestD / (25 * 1.02), 0.7, 1)
	local eye = look + (best * 22 + V(0, 6, 0)) * k
	rigCam.cinema = CFrame.lookAt(eye, look)
	-- fade out trees and rocks between the camera and the duel (only on this screen)
	local faded = {}
	local seg = look - eye
	for _, part in island:GetDescendants() do
		if part:IsA("BasePart") and not part:IsDescendantOf(island:FindFirstChild("Tiles") or fxFolder) then
			local rel = part.Position - eye
			local tt = math.clamp(rel:Dot(seg) / seg:Dot(seg), 0, 1)
			local gap = (rel - seg * tt).Magnitude - part.Size.Magnitude * 0.5
			if gap < 2 and tt < 0.85 then
				part.LocalTransparencyModifier = 0.9
				table.insert(faded, part)
			end
		end
	end
	-- painted trees and props are pictures: hide the ones in the way
	local art = workspace:FindFirstChild("PaintedArt")
	local hiddenArt = {}
	if art then
		local mine = { [a.sprite and a.sprite.part or 0] = true, [d.sprite and d.sprite.part or 0] = true }
		for _, part in art:GetChildren() do
			local gui = part:FindFirstChildOfClass("BillboardGui")
			if part:IsA("BasePart") and gui and gui.Enabled and not mine[part] then
				local h = gui.Size.Y.Scale
				local rel = part.Position + V(0, h * 0.5, 0) - eye
				local tt = math.clamp(rel:Dot(seg) / seg:Dot(seg), 0, 1)
				local gap = (rel - seg * tt).Magnitude - math.max(h, gui.Size.X.Scale) * 0.5
				if gap < 1.5 and tt < 0.85 then
					gui.Enabled = false
					table.insert(hiddenArt, gui)
				end
			end
		end
	end
	local ca = Color3.fromHex(snap.players[aIdx].color)
	local cd = Color3.fromHex(snap.players[dIdx].color)
	local sc = { a = aIdx, d = dIdx, sa = sa, sd = sd, ta = 0, td = 0, parts = {}, s = 0, nudge = 0, t0 = os.clock(), faded = faded, hiddenArt = hiddenArt }
	duelScene = sc
	floatText(base + V(0, 13, 0), "⚔️ WIZARD DUEL!", Color3.fromHex("#ffd36b"), 2.2, 18)
	Sfx.play("swish")
	setPose(aIdx, "cast", secs + 4)
	setPose(dIdx, "cast", secs + 4)
	local beamA = glowPart(V(0.45, 0.45, 1), ca)
	local beamD = glowPart(V(0.45, 0.45, 1), cd)
	local orb = glowPart(V(2.4, 2.4, 2.4), Color3.fromHex("#ffffff"), Enum.PartType.Ball)
	local light = Instance.new("PointLight")
	light.Range = 18
	light.Brightness = 3
	light.Color = Color3.fromHex("#e6f4ff")
	light.Parent = orb
	local sparks = Instance.new("ParticleEmitter")
	sparks.Rate = 70
	sparks.Lifetime = NumberRange.new(0.25, 0.6)
	sparks.Speed = NumberRange.new(6, 14)
	sparks.SpreadAngle = Vector2.new(180, 180)
	sparks.LightEmission = 1
	sparks.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.5), NumberSequenceKeypoint.new(1, 0) })
	sparks.Color = ColorSequence.new(ca, cd)
	sparks.Parent = orb
	local la, ta = headLabel(ca)
	local ld, td = headLabel(cd)
	sc.textA, sc.textD = ta, td
	sc.beamA, sc.beamD, sc.orb = beamA, beamD, orb
	for _, x in { beamA, beamD, orb, la, ld } do
		table.insert(sc.parts, x)
	end
	duelLabels(sc)
	-- the tap button, for the people in the duel
	local mine = myIdx()
	if mine == aIdx or mine == dIdx then
		local push = if mine == aIdx then 1 else -1 -- toward the other magician
		local btn
		btn = Ui.button({
			Size = UDim2.fromOffset(280, 100),
			AnchorPoint = Vector2.new(0.5, 1),
			Position = UDim2.new(0.5, 0, 1, -100),
			Text = "⚡ TAP TAP TAP! ⚡",
			BackgroundColor3 = Color3.fromHex("#ffa21a"),
			ZIndex = 40,
			Parent = ui.gui,
		}, function()
			Act:FireServer("tap")
			sc.nudge += push * 0.07
			Sfx.play("hop")
			btn.Size = UDim2.fromOffset(300, 108)
			TweenService:Create(btn, TweenInfo.new(0.12), { Size = UDim2.fromOffset(280, 100) }):Play()
		end)
		sc.tapBtn = btn
		ui:showBanner("⚡ Tap the button fast to power up your spell!", 2.4)
	end
	local function beam(part: BasePart, from: Vector3, to: Vector3, t: number)
		local len = (to - from).Magnitude
		local w = 0.35 + math.abs(math.sin(t * 25)) * 0.25
		part.Size = V(w, w, math.max(0.1, len))
		part.CFrame = CFrame.lookAt((from + to) / 2, to)
	end
	sc.conn = RunService.RenderStepped:Connect(function(dt)
		local t = os.clock() - sc.t0
		local A, D = pieces[aIdx], pieces[dIdx]
		if not A or not D then
			return
		end
		local wa = A.pos + V(0, 6, 0) - axis * 1.3
		local wd = D.pos + V(0, 6, 0) + axis * 1.3
		-- s > 0 pushes the ball toward D
		local powA = sc.sa + sc.ta * 0.25
		local powD = sc.sd + sc.td * 0.25
		local goal = sc.finish or (math.clamp((powA - powD) / (powA + powD + 2), -0.6, 0.6) + sc.nudge)
		sc.nudge *= math.exp(-dt * 3)
		sc.s += (goal - sc.s) * (1 - math.exp(-dt * (if sc.finish then 7 else 2.5)))
		local wobble = if sc.finish then 0 else math.sin(t * 7) * 0.07 + math.sin(t * 13) * 0.03
		local k = math.clamp(0.5 + (sc.s + wobble) * 0.5, 0.03, 0.97)
		local mid = wa:Lerp(wd, k)
		local size = 2.2 + math.sin(t * 20) * 0.3 + math.min(t, 3) * 0.25
		orb.Size = V(size, size, size)
		orb.CFrame = CF(mid)
		if not sc.finish then
			beam(beamA, wa, mid, t)
			beam(beamD, wd, mid, t + 0.3)
		end
		la.CFrame = CF(A.pos + V(0, 12.5, 0))
		ld.CFrame = CF(D.pos + V(0, 12.5, 0))
	end)
	-- crackle now and then
	task.spawn(function()
		while duelScene == sc and not sc.finish do
			Sfx.play("clang")
			burst(orb.Position, { Color3.fromHex("#ffffff"), ca, cd }, 12, 16, 0.4)
			task.wait(0.7 + math.random() * 0.4)
		end
	end)
end

local function finishDuel(aIdx: number, dIdx: number, sa: number, sd: number, winnerIdx: number?)
	if not duelScene then
		startDuel(aIdx, dIdx, sa, sd, 0)
		task.wait(0.6)
	end
	local sc = duelScene
	if not sc then
		return
	end
	if sc.tapBtn then
		sc.tapBtn:Destroy()
		sc.tapBtn = nil
	end
	sc.sa, sc.sd = sa, sd
	sc.textA.Text = `🗡️ {sa}`
	sc.textD.Text = `🗡️ {sd}`
	local loserIdx = if winnerIdx == aIdx then dIdx else aIdx
	-- the ball shoots into the loser
	sc.finish = if loserIdx == dIdx then 1.2 else -1.2
	sc.beamA.Transparency = 1
	sc.beamD.Transparency = 1
	task.wait(0.45)
	local L, W = pieces[loserIdx], pieces[winnerIdx or aIdx]
	if L then
		Sfx.play("glass")
		burst(L.pos + V(0, 6, 0), { Color3.fromHex("#ffffff"), Color3.fromHex("#bfe8ff"), Color3.fromHex("#ffd36b") }, 120, 30, 0.8)
		setPose(loserIdx, "hit", 1.8)
		orbit(loserIdx, "⭐", 4, 2.2)
		sc.orb.Transparency = 1
		local pe = sc.orb:FindFirstChildOfClass("ParticleEmitter")
		if pe then
			pe.Enabled = false
		end
	end
	if W and winnerIdx and snap then
		setPose(winnerIdx, "cheer", 1.8)
		floatText(W.pos + V(0, 15, 0), `🏆 {snap.players[winnerIdx].name} wins!`, Color3.fromHex("#ffd36b"), 2.2, 14)
		burst(W.pos + V(0, 8, 0), { Color3.fromHex("#ff5c8a"), Color3.fromHex("#ffd36b"), Color3.fromHex("#6fd8ff") }, 50, 16)
	end
	task.wait(1.7)
	if duelScene == sc then
		endDuelScene()
	end
end

-- emoji reactions over a magician's head
local EMOTES = { "👏", "😂", "😮", "😡", "❤️", "🎉" }
local function showEmote(idx: number, n: number)
	local pc = pieces[idx]
	local e = EMOTES[n]
	if not pc or not e then
		return
	end
	Sfx.play("hop")
	floatText(pc.pos + V(0, 12, 0), e, nil, 2.2, 5)
end

----------------------------------------------------------------------
-- the big 3D die that floats next to the wizard whose turn it is
----------------------------------------------------------------------
local die = Instance.new("Part")
die.Name = "MagicDie"
die.Size = V(3.2, 3.2, 3.2)
die.Anchored = true
die.CanCollide = false
die.Color = Color3.fromHex("#fff4f8")
die.Material = Enum.Material.SmoothPlastic
die.Parent = fxFolder
do
	local edge = Instance.new("SelectionBox")
	edge.Adornee = die
	edge.LineThickness = 0.06
	edge.Color3 = Color3.fromHex("#ff5c8a")
	edge.SurfaceTransparency = 1
	edge.Parent = die
	-- pip layouts on a 3x3 grid
	local PIPS = {
		{ 5 }, { 1, 9 }, { 1, 5, 9 }, { 1, 3, 7, 9 }, { 1, 3, 5, 7, 9 }, { 1, 3, 4, 6, 7, 9 },
	}
	local FACE_OF = { [1] = Enum.NormalId.Top, [6] = Enum.NormalId.Bottom, [2] = Enum.NormalId.Front, [5] = Enum.NormalId.Back, [3] = Enum.NormalId.Right, [4] = Enum.NormalId.Left }
	for value, face in FACE_OF do
		local g = Instance.new("SurfaceGui")
		g.Face = face
		g.CanvasSize = Vector2.new(300, 300)
		g.LightInfluence = 0.6
		g.Parent = die
		for _, cell in PIPS[value] do
			local cx, cy = (cell - 1) % 3, math.floor((cell - 1) / 3)
			local dot = Instance.new("Frame")
			dot.Size = UDim2.fromOffset(64, 64)
			dot.AnchorPoint = Vector2.new(0.5, 0.5)
			dot.Position = UDim2.fromOffset(60 + cx * 90, 60 + cy * 90)
			dot.BackgroundColor3 = if value == 1 then Color3.fromHex("#ff3a6a") else Color3.fromHex("#5a2a8a")
			dot.Parent = g
			local c = Instance.new("UICorner")
			c.CornerRadius = UDim.new(0.5, 0)
			c.Parent = dot
		end
	end
end
-- rotation that puts each value on top
local DIE_UP = {
	[1] = CFrame.identity,
	[6] = CFrame.Angles(math.pi, 0, 0),
	[2] = CFrame.Angles(math.pi / 2, 0, 0),
	[5] = CFrame.Angles(-math.pi / 2, 0, 0),
	[3] = CFrame.Angles(0, 0, math.pi / 2),
	[4] = CFrame.Angles(0, 0, -math.pi / 2),
}
local dieState = { value = 1, rollT = -10, dur = 1 }
-- Golden Dice (shop): a shiny gold die with sparkles for its owner's rolls
local dieGolden = false
local dieSparkle = Instance.new("Sparkles")
dieSparkle.SparkleColor = Color3.fromHex("#fff0a0")
dieSparkle.Enabled = false
dieSparkle.Parent = die
local function rollDie3D(face: number, dur: number)
	dieState.value = face
	dieState.rollT = os.clock()
	dieState.dur = dur
end
local function updateDie(t: number, anchor: Vector3, side: Vector3)
	local base = anchor + side * 4.5 + V(0, 4.5, 0)
	local k = (t - dieState.rollT) / (dieState.dur * 0.75)
	if k < 1 then
		-- tumble up and come down
		local h = math.sin(k * math.pi) * 6
		local spin = (1 - k) * 18
		die.CFrame = CF(base + V(0, h, 0)) * CFrame.Angles(t * spin, t * spin * 0.7, t * spin * 1.3)
		die.Size = V(3.2, 3.2, 3.2) * (1 + 0.3 * math.sin(k * math.pi))
	else
		local settle = math.max(0, 1 - (k - 1) * 3)
		local bob = math.sin(t * 2) * 0.25
		die.Size = V(3.2, 3.2, 3.2)
		die.CFrame = CF(base + V(0, bob + math.abs(math.sin(settle * 8)) * settle, 0)) * CFrame.Angles(0, t * 0.4, 0) * DIE_UP[dieState.value]
	end
end

----------------------------------------------------------------------
-- player actions
----------------------------------------------------------------------
local function itemName(it)
	if it.type == "potion" then
		local pk = data.potionKinds[it.kind]
		return `{pk.emoji} {pk.name} {({ "I", "II", "III", "IV", "V" })[it.tier] or it.tier}`
	end
	local def = data.items[it.type]
	return `{def.emoji} {def.name}` .. (if def.tiers then " " .. (({ "I", "II", "III", "IV", "V" })[it.tier] or tostring(it.tier)) else "")
end

-- what an item does, in a short sentence (shown in the bag)
local ORD = { "1st", "2nd", "3rd", "4th", "5th" }
local function describeItem(it)
	local d = data.items
	if it.type == "potion" then
		return `Any rival (not on a safe tile) loses {it.tier} turn{if it.tier > 1 then "s" else ""}. {data.potionKinds[it.kind].note}`
	elseif it.type == "wings" then
		return `Fly to the {ORD[it.tier] or it.tier} checkpoint ahead (instead of rolling).`
	elseif it.type == "cane" then
		return `Knock any rival (not on a safe tile) back {d.cane.knockback[it.tier]} tiles.`
	elseif it.type == "boots" then
		return `Your next roll counts x{d.boots.multiplier[it.tier]}.`
	elseif it.type == "shield" then
		return `Blocks the next bad thing for {d.shield.steps} steps.`
	elseif it.type == "trap" then
		return "Hide it on your tile: the next rival who stops there loses a turn."
	end
	return ""
end

local function progressOf(p)
	return board.byId[p.node].progress
end

local function openBag()
	local i = myIdx()
	if not i or not snap then
		return
	end
	local p = snap.players[i]
	if #p.items == 0 then
		ui:toast("Your bag is empty. Open chests to find magic items!")
		return
	end
	local opts = {}
	for k, it in p.items do
		table.insert(opts, { id = tostring(k), label = itemName(it), about = describeItem(it) })
	end
	ui:ask("🎒 Your magic bag", "Pick an item to use. Each one says what it does.", opts, function(id)
		local k = tonumber(id)
		local it = p.items[k]
		if not it then
			return
		end
		if it.type == "potion" or it.type == "cane" then
			-- every rival is listed; the ones you can't reach say why
			local range = data.items[it.type].range
			local targets = {}
			local any = false
			for j, q in snap.players do
				if j ~= i then
					local n = board.byId[q.node]
					local safe = n.kind == "start" or n.kind == "checkpoint" or n.kind == "finish"
					local gap = math.abs(progressOf(q) - progressOf(p))
					local note = nil
					if q.finished then
						note = `{q.name} has already reached the castle.`
					elseif safe then
						note = `{q.name} is on a safe tile (start or checkpoint), so magic can't reach them.`
					elseif gap > range then
						note = `{q.name} is {gap} tiles away. This item reaches {range} tiles.`
					end
					any = any or note == nil
					local why = if q.finished then "finished" elseif safe then "safe" else tostring(gap) .. " tiles, too far"
					table.insert(targets, {
						id = tostring(j),
						label = if note then q.name .. "  (" .. why .. ")" else `🎯 {q.name}  ({gap} tiles away)`,
						disabled = note ~= nil,
						note = note,
					})
				end
			end
			local body = describeItem(it) .. "\n" .. (if any then "Who gets it? The camera flies over to show what happens." else "Nobody can be hit right now: rivals on the start or a Safe Checkpoint are protected.")
			ui:ask(`{itemName(it)}`, body, targets, function(tid)
				Act:FireServer("use", k, tonumber(tid))
			end, "Cancel")
		else
			Act:FireServer("use", k)
		end
	end, "Close")
end

local emoteBar = nil
local function refreshButtons()
	if not snap or snap.over then
		ui:setRoll(false)
		ui:setBag(false, 0)
		if emoteBar then
			emoteBar.Visible = false
		end
		return
	end
	local i = myIdx()
	if not i then
		ui:setRoll(false)
		ui:setBag(false, 0)
		return
	end
	local p = snap.players[i]
	if emoteBar then
		emoteBar.Visible = true
	end
	ui:setBag(true, #p.items)
	ui:setRoll(waitingRoll == i, `🎲 Roll, {p.name}`)
end

----------------------------------------------------------------------
-- server events
----------------------------------------------------------------------
local function setSnap(s)
	if s then
		snap = s
		syncPieces()
		syncWildlife()
		syncWeather()
		syncTraps()
		ui:setChips(snap)
		refreshButtons()
	end
end

local handlers = {}
handlers.lobby = function(state)
	lobbyState = state
	local seat = nil
	for i = 1, 4 do
		if state.seats[i].human and state.seats[i].userId == me.UserId then
			seat = i
		end
	end
	if not state.running then
		ui:showLobby(state, seat)
		rigCam:setMode("map")
	end
end
handlers.start = function()
	ui:hideLobby()
	ui:closeModal()
	for _, pc in pieces do
		pc.rig:destroy()
	end
	table.clear(pieces)
	syncPieces()
	camMode = "3d" -- every game starts in 3D
	ui:setCamera(camMode)
	rigCam:setMode(camMode)
end
handlers.log = function(msg, tone)
	ui:log(msg, tone)
end
handlers.announce = function(msg)
	ui:showBanner(msg)
end
handlers.focus = function(idx)
	focusIdx = idx
	waitingRoll = nil
	refreshButtons()
end
handlers.state = function() end
handlers.waitRoll = function(idx)
	waitingRoll = idx
	refreshButtons()
	if idx == myIdx() then
		ui:showBanner("🎲 Your turn! Use an item or roll.", 2)
	end
end
handlers.roll = function(idx, face)
	waitingRoll = nil
	refreshButtons()
	ui:showDie(face, TIMING.roll)
	Sfx.play("dice")
	rollDie3D(face, TIMING.roll)
	setPose(idx, "cast", 0.7)
end
handlers.step = function(idx, fromId, toId)
	stepTo(idx, fromId, toId)
end
handlers.teleport = function(idx, fromId, toId, how)
	teleport(idx, fromId, toId, how)
end
handlers.fx = function(kind, nodeId, extra)
	fx(kind, nodeId, extra)
end
handlers.duelTap = function(a, d, sa, sd, secs)
	task.spawn(startDuel, a, d, sa, sd, secs)
end
handlers.duelTaps = function(ta, td)
	if duelScene then
		duelScene.ta, duelScene.td = ta, td
		duelLabels(duelScene)
	end
end
handlers.duel = function(a, d, sa, sd, winner)
	task.spawn(finishDuel, a, d, sa, sd, winner)
end
handlers.emote = function(idx, n)
	showEmote(idx, n)
end
handlers.spotlight = function(a, t, info)
	task.spawn(spotlight, a, t, info)
end
handlers.finished = function(idx, place)
	setPose(idx, "cheer", 3)
	Sfx.play(if place == 1 then "win" else "found")
	local pc = pieces[idx]
	if pc then
		burst(pc.pos + V(0, 6, 0), { Color3.fromHex("#ff5c8a"), Color3.fromHex("#ffd36b"), Color3.fromHex("#6fd8ff"), Color3.fromHex("#9dffb0") }, 160, 30)
	end
	local words = { "wins! 🏆", "comes 2nd 🥈", "comes 3rd 🥉", "comes 4th" }
	ui:showBanner(`🏰 {snap and snap.players[idx].name or "?"} {words[place] or ""}`, 3)
end
handlers.gameOver = function()
	waitingRoll = nil
	refreshButtons()
	if not snap then
		return
	end
	local list = {}
	for _, i in snap.places do
		table.insert(list, snap.players[i])
	end
	ui:gameOver(list, function()
		if lobbyState then
			ui:showLobby(lobbyState, nil)
			Act:FireServer("hello")
		end
	end)
end
handlers.ask = function(idx, id, kind, payload)
	if idx ~= myIdx() then
		return
	end
	openAsk = id
	local opts = {}
	for _, o in payload.options do
		table.insert(opts, { id = o.id, label = o.label })
	end
	ui:ask(payload.title, payload.text, opts, function(choice)
		Act:FireServer("answer", id, choice)
	end)
	local _ = kind
end
handlers.closeAsk = function(id)
	if openAsk == id then
		openAsk = nil
		ui:closeModal()
	end
end
handlers.toast = function(msg)
	ui:toast(msg)
end

Ev.OnClientEvent:Connect(function(name: string, args, s)
	-- Events carry the state after the change. Steps and teleports are sent before the
	-- wizard's tile changes (a "state" event follows), so they only animate.
	if name ~= "step" and name ~= "teleport" then
		setSnap(s)
	end
	local h = handlers[name]
	if h then
		h(table.unpack(args or {}))
	end
end)

----------------------------------------------------------------------
-- set up and run
----------------------------------------------------------------------
ui = Ui.new({
	camera = function(mode)
		camMode = mode
		rigCam:setMode(mode)
		ui:setCamera(mode)
	end,
	roll = function()
		Act:FireServer("roll")
	end,
	bag = openBag,
	mute = function()
		Sfx.setMuted(not Sfx.isMuted())
		ui:setMuted(Sfx.isMuted())
	end,
	count = function(n)
		Act:FireServer("count", n)
	end,
	start = function()
		Act:FireServer("start")
	end,
	toggleSeat = function()
		local seated = false
		if lobbyState then
			for i = 1, 4 do
				if lobbyState.seats[i].human and lobbyState.seats[i].userId == me.UserId then
					seated = true
				end
			end
		end
		Act:FireServer(if seated then "leaveSeat" else "seat")
	end,
})

-- emoji reactions: tap one and it pops up over your magician for everyone to see
do
	local bar = Instance.new("Frame")
	bar.Name = "Emotes"
	bar.Size = UDim2.fromOffset(6 * 50, 50)
	bar.AnchorPoint = Vector2.new(0.5, 1)
	bar.Position = UDim2.new(0.5, 0, 1, -12)
	bar.BackgroundTransparency = 1
	bar.Visible = false
	bar.Parent = ui.gui
	local list = Instance.new("UIListLayout")
	list.FillDirection = Enum.FillDirection.Horizontal
	list.Padding = UDim.new(0, 4)
	list.Parent = bar
	for n, e in EMOTES do
		Ui.button({ Size = UDim2.fromOffset(46, 46), Text = e, BackgroundColor3 = Color3.fromHex("#2b1b4a"), LayoutOrder = n, Parent = bar }, function()
			Act:FireServer("emote", n)
		end)
	end
	emoteBar = bar
end
Sfx.startMusic()
ui:setCamera(camMode)
task.spawn(Shop.init, {
	gui = ui.gui,
	center = center,
	radius = radius,
	banner = function(msg: string, secs: number)
		ui:showBanner(msg, secs)
	end,
})
buildHazards()
task.spawn(placeFestival)

-- camera lens: focus blur on what the camera looks at, and a light blur while the camera swings fast
-- (Roblox has no real motion blur, so a speed-based blur is the closest match)
local lensDof = Instance.new("DepthOfFieldEffect")
lensDof.FarIntensity = 0.3
lensDof.NearIntensity = 0.45
lensDof.InFocusRadius = 20
lensDof.FocusDistance = 30
lensDof.Parent = rigCam.camera
local lensBlur = Instance.new("BlurEffect")
lensBlur.Size = 0
lensBlur.Parent = rigCam.camera
local lensLook: Vector3? = nil
local lensRay = RaycastParams.new()
lensRay.FilterType = Enum.RaycastFilterType.Exclude
local function lensFx(dt: number)
	local cf = rigCam.camera.CFrame
	-- focus on whatever is in the middle of the screen
	lensRay.FilterDescendantsInstances = { fxFolder }
	local hit = workspace:Raycast(cf.Position, cf.LookVector * 400, lensRay)
	local want = if hit then (hit.Position - cf.Position).Magnitude else 120
	lensDof.FocusDistance += (want - lensDof.FocusDistance) * math.min(1, dt * 6)
	lensDof.InFocusRadius = math.max(10, lensDof.FocusDistance * 0.45)
	lensDof.Enabled = rigCam.mode ~= "map" or rigCam.cinema ~= nil
	-- blur grows with how fast the view turns
	local turn = 0
	if lensLook then
		turn = math.acos(math.clamp(lensLook:Dot(cf.LookVector), -1, 1)) / math.max(dt, 1 / 240)
	end
	lensLook = cf.LookVector
	local wantBlur = math.clamp((turn - 0.8) * 3, 0, 6)
	lensBlur.Size += (wantBlur - lensBlur.Size) * math.min(1, dt * 12)
end

RunService.RenderStepped:Connect(function(dt)
	local t = os.clock()
	-- wizards
	for i, pc in pieces do
		if not pc.moving and pc.target then
			pc.pos = pc.pos:Lerp(pc.target, 1 - math.exp(-dt * 10))
		end
		if pc.poseUntil and t > pc.poseUntil then
			pc.poseUntil = nil
			pc.rig.pose = pc.status or "idle"
		end
		Models.animateWizard(pc.rig, t + i, pc.moving)
		local look = pc.yaw
		local cf = CFrame.lookAt(pc.pos, pc.pos + look) * CFrame.Angles(0, pc.spin or 0, 0)
		pc.rig:update(cf)
		if pc.sprite then
			local pose = pc.rig.pose or "idle"
			local cam = workspace.CurrentCamera
			local p = "idle"
			if pose == "asleep" then
				p = "sleep"
			elseif pose == "hit" or pose == "burned" or pose == "sneezing" or pose == "tripped" then
				p = "hit"
			elseif pose == "cast" then
				p = "cast"
			elseif pc.moving or pose == "cheer" then
				p = "hop"
			elseif cam and look:Dot(V(cam.CFrame.LookVector.X, 0, cam.CFrame.LookVector.Z).Unit) > 0.55 then
				p = "back" -- seen from behind (the follow camera)
			end
			-- the casting pictures face left: mirror them when the magician faces right on screen
			local flip = p == "cast" and cam ~= nil and look:Dot(cam.CFrame.RightVector) > 0
			local k = if pc.moving then 1 + math.abs(math.sin(t * 9)) * 0.06 else 1 + math.sin(t * (if p == "sleep" then 1.5 else 2.6) + i) * 0.025
			Paint.set(pc.sprite, `mage-{pc.mage}-{p}`, flip, k)
			Paint.place(pc.sprite, pc.pos)
			if pc.sparkle then
				pc.sparkle.Enabled = pc.trail == true and pc.moving
			end
		end
	end
	-- camera focus: the wizard whose turn it is
	local fp = pieces[focusIdx]
	-- in POV you look through the wizard's eyes, so hide that wizard (only on your screen)
	local hideIdx = if rigCam.mode == "pov" and not rigCam.cinema then focusIdx else nil
	for i, pc in pieces do
		local hide = i == hideIdx
		if pc.hidden ~= hide then
			pc.hidden = hide
			for _, d in pc.rig.model:GetDescendants() do
				if d:IsA("BasePart") then
					d.LocalTransparencyModifier = if hide then 1 else 0
				elseif d:IsA("BillboardGui") then
					d.Enabled = not hide
				end
			end
			if pc.sprite then
				Paint.show(pc.sprite, not hide)
			end
		end
	end
	rigCam.ignore = { fxFolder, island:FindFirstChild("Tiles") or fxFolder }
	if fp then
		local y = math.atan2(fp.yaw.Z, fp.yaw.X)
		rigCam:setFocus(fp.pos, y)
		updateDie(t, fp.pos, fp.yaw:Cross(V(0, 1, 0)))
	end
	die.Transparency = if fp and not duelScene then 0 else 1
	local golden = snap ~= nil and snap.players[focusIdx] ~= nil and Shop.owns(snap.players[focusIdx].userId, "GoldenDice")
	if golden ~= dieGolden then
		dieGolden = golden
		die.Color = if golden then Color3.fromHex("#ffcf3a") else Color3.fromHex("#fff4f8")
		die.Material = if golden then Enum.Material.Foil else Enum.Material.SmoothPlastic
		dieSparkle.Enabled = golden
	end
	rigCam:update(dt)
	lensFx(dt)
	rainPart.CFrame = CF(rigCam.camera.CFrame.Position + V(0, 40, 0))
	-- hazard animals
	for _, h in hazardRigs do
		local atk = t - h.attackT
		local a = if atk < 1.6 then math.sin(math.min(1, atk / 1.6) * math.pi) else 0
		local hurt = t - h.hurtT
		local cf = h.cf
		if hurt < 1.2 then
			cf = cf * CF(0, math.sin(hurt / 1.2 * math.pi) * 3, 2.5 * hurt) * CFrame.Angles(0, 0, math.sin(hurt * 20) * 0.2)
		end
		h.rig.anim(h.rig, t, a)
		h.rig:update(cf)
		if h.sprite then
			-- leap toward the tile when it attacks, breathe slowly otherwise
			local pos = cf.Position:Lerp(h.tile, a * 0.55) + V(0, a * 3, 0)
			Paint.place(h.sprite, pos)
			Paint.set(h.sprite, nil, nil, 1 + math.sin(t * 2 + h.tile.X) * 0.03 + a * 0.12)
		end
	end
	-- wandering wildlife
	for _, w in wildRigs do
		if w.target then
			local d = w.target - w.pos
			if d.Magnitude > 0.2 then
				w.yaw = V(d.X, 0, d.Z).Unit
			end
			w.pos = w.pos:Lerp(w.target, 1 - math.exp(-dt * 1.5))
		end
		w.rig.anim(w.rig, t, 0)
		w.rig:update(CFrame.lookAt(w.pos, w.pos + w.yaw))
		if w.sprite then
			Paint.place(w.sprite, V(w.pos.X, Config.GROUND_Y, w.pos.Z))
		end
	end
	-- dragon: a big figure-of-eight over the island
	local u = t * 0.06
	local R = radius * 0.8
	local function path(x)
		return center + V(math.sin(x) * R, 70 + math.sin(x * 2) * 12, math.sin(x * 2) * R * 0.5)
	end
	local p0, p1 = path(u), path(u + 0.01)
	local vel = p1 - p0
	local bank = math.clamp((path(u + 0.02) - p1):Cross(vel).Y * -0.05, -0.6, 0.6)
	if t > nextBreath then
		breathUntil = t + 2.2
		nextBreath = t + 16 + math.random() * 10
	end
	local breathing = t < breathUntil
	dragonFire.Enabled = breathing
	dragonLight.Brightness = if breathing then 6 else 0
	dragon.anim(dragon, t, if breathing then 1 else 0)
	dragon:update(CFrame.lookAt(p0, p1) * CFrame.Angles(0, 0, bank))
	local cam = workspace.CurrentCamera
	if dragonSprite and cam then
		Paint.place(dragonSprite, p0)
		-- the picture faces right: mirror it when it flies to the left of the screen
		Paint.set(dragonSprite, nil, vel:Dot(cam.CFrame.RightVector) < 0)
	end
	if whale and cam then
		local wu = -t * 0.035
		local wp = center + V(math.cos(wu) * radius * 0.55, 55 + math.sin(t * 0.4) * 4, math.sin(wu) * radius * 0.45)
		Paint.place(whale, wp)
		Paint.set(whale, nil, (wp - whalePrev):Dot(cam.CFrame.RightVector) < 0)
		whalePrev = wp
	end
	-- lanterns
	for _, l in lanterns do
		l.part.CFrame = CF(l.base + V(math.sin(t * 0.2 + l.ph) * 2, math.sin(t * 0.6 + l.ph) * 1.2, math.cos(t * 0.17 + l.ph) * 2))
	end
end)

Act:FireServer("hello")
