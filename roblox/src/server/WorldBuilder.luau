--!nonstrict
-- Builds the island once on the server: terrain, sea, rivers, the road, tiles,
-- trees, the castle and the lighting. Animated things (wizards, animals, the dragon)
-- are made on each player's screen by the client scripts.

local Lighting = game:GetService("Lighting")
local Workspace = game:GetService("Workspace")

local Config = require(game:GetService("ReplicatedStorage"):WaitForChild("RMW"):WaitForChild("Config"))

local S = Config.SCALE
local GY = Config.GROUND_Y -- replaced by the measured grass height in build()
local V = Vector3.new
local CF = CFrame.new

local WorldBuilder = {}

local function C(hex: string)
	return Color3.fromHex(hex)
end

local function part(parent, shape, size, color, cf, props)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType[shape]
	if shape == "Cylinder" then
		p.Size = V(size.Y, size.X, size.Z)
		cf = cf * CFrame.Angles(0, 0, math.pi / 2)
	else
		p.Size = size
	end
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CFrame = cf
	if props then
		for k, v in props do
			p[k] = v
		end
	end
	p.Parent = parent
	return p
end

local function wedge(parent, size, color, cf, props)
	local p = Instance.new("WedgePart")
	p.Size = size
	p.Color = color
	p.Anchored = true
	p.CFrame = cf
	p.Material = Enum.Material.SmoothPlastic
	if props then
		for k, v in props do
			p[k] = v
		end
	end
	p.Parent = parent
	return p
end

local function cone(parent, base: CFrame, r0, r1, h, color, segs, props)
	local n = segs or 6
	for i = 0, n - 1 do
		local t = (i + 0.5) / n
		local r = r0 + (r1 - r0) * t
		part(parent, "Cylinder", V(r * 2, h / n * 1.06, r * 2), color, base * CF(0, h / n * (i + 0.5), 0), props)
	end
end

-- World position of a tile (top centre).
function WorldBuilder.tilePos(n): Vector3
	return V(n.x * S, Config.TILE_Y, n.z * S)
end

local KIND_COLOR = {
	start = C("#f4e7c4"),
	finish = C("#ffd36b"),
	checkpoint = C("#8fe3ff"),
	chest = C("#e9d8b0"),
	item = C("#dfe8c8"),
	hazard = C("#e7b4ad"),
	portal = C("#cdb8ff"),
	fork = C("#e6dcc4"),
	plain = C("#ded6c2"),
}

local function label(parent, text, size, color)
	local holder = part(parent, "Block", V(size, 0.05, size), C("#ffffff"), parent:GetPivot(), { Transparency = 1, CanCollide = false })
	local g = Instance.new("SurfaceGui")
	g.Face = Enum.NormalId.Top
	g.CanvasSize = Vector2.new(200, 200)
	g.LightInfluence = 1
	g.Parent = holder
	local t = Instance.new("TextLabel")
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundTransparency = 1
	t.Text = text
	t.TextScaled = true
	t.Font = Enum.Font.FredokaOne
	t.TextColor3 = color
	t.TextTransparency = 0.1
	t.Parent = g
	return holder
end

local function billboard(adornee, text, offset, size)
	local b = Instance.new("BillboardGui")
	b.Size = UDim2.fromScale(size or 3, size or 3)
	b.StudsOffsetWorldSpace = offset or V(0, 4, 0)
	b.AlwaysOnTop = false
	b.LightInfluence = 0
	b.MaxDistance = 220
	b.Parent = adornee
	local t = Instance.new("TextLabel")
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundTransparency = 1
	t.Text = text
	t.TextScaled = true
	t.Font = Enum.Font.FredokaOne
	t.TextColor3 = Color3.new(1, 1, 1)
	t.Parent = b
	return b
end

local ITEM_EMOJI = { sword = "🗡️", potion = "🧪", wings = "🪽", cane = "🦯", boots = "👢", shield = "👑", trap = "🪤" }

local function chest(parent, cf)
	local m = Instance.new("Model")
	m.Name = "Chest"
	local wood = { Material = Enum.Material.WoodPlanks }
	part(m, "Block", V(2.4, 1.4, 1.6), C("#8a5a2b"), cf * CF(0, 0.7, 0), wood)
	part(m, "Cylinder", V(1.6, 2.4, 1.6), C("#9a6a35"), cf * CF(0, 1.4, 0) * CFrame.Angles(0, 0, math.pi / 2), wood)
	part(m, "Block", V(2.5, 0.25, 1.7), C("#d9a640"), cf * CF(0, 1.3, 0), { Material = Enum.Material.Metal })
	part(m, "Block", V(0.4, 0.5, 0.2), C("#ffd36b"), cf * CF(0, 1.2, -0.85), { Material = Enum.Material.Neon })
	m.Parent = parent
	return m
end

local function crystal(parent, cf, color)
	local m = Instance.new("Model")
	m.Name = "Crystal"
	local p = part(m, "Block", V(1.2, 3.2, 1.2), color, cf * CF(0, 3.8, 0) * CFrame.Angles(0, math.pi / 4, math.pi / 4), { Material = Enum.Material.Glass, Transparency = 0.2 })
	part(m, "Ball", V(1.2, 1.2, 1.2), color, cf * CF(0, 3.8, 0), { Material = Enum.Material.Neon })
	local l = Instance.new("PointLight")
	l.Color = color
	l.Range = 14
	l.Brightness = 1.2
	l.Parent = p
	m.Parent = parent
	return m
end

local function portal(parent, cf)
	local m = Instance.new("Model")
	m.Name = "Portal"
	for k = 0, 15 do
		local a = k / 16 * math.pi * 2
		part(m, "Ball", V(0.7, 0.7, 0.7), C("#a46cff"), cf * CF(math.cos(a) * 2.2, 3.2 + math.sin(a) * 2.2, 0), { Material = Enum.Material.Neon })
	end
	local core = part(m, "Cylinder", V(4.2, 0.1, 4.2), C("#5a2aa8"), cf * CF(0, 3.2, 0) * CFrame.Angles(math.pi / 2, 0, 0), { Material = Enum.Material.Neon, Transparency = 0.45, CanCollide = false })
	local pe = Instance.new("ParticleEmitter")
	pe.Rate = 25
	pe.Lifetime = NumberRange.new(1, 1.6)
	pe.Speed = NumberRange.new(0.5, 1.5)
	pe.SpreadAngle = Vector2.new(180, 180)
	pe.Size = NumberSequence.new(0.35, 0)
	pe.Color = ColorSequence.new(C("#d6b8ff"), C("#7a3cff"))
	pe.LightEmission = 1
	pe.Parent = core
	m.Parent = parent
	return m
end

local function tree(parent, pos: Vector3, rng: Random)
	local m = Instance.new("Model")
	m.Name = "Tree"
	local s = 0.8 + rng:NextNumber() * 0.7
	local greens = { C("#2f5e25"), C("#3a6e2a"), C("#28501f"), C("#41722f") }
	local g = greens[rng:NextInteger(1, #greens)]
	if rng:NextNumber() < 0.45 then
		-- pine
		part(m, "Cylinder", V(0.9 * s, 4 * s, 0.9 * s), C("#4a3322"), CF(pos + V(0, 2 * s, 0)), { Material = Enum.Material.Wood })
		for k = 0, 3 do
			cone(m, CF(pos + V(0, (2.2 + k * 2.2) * s, 0)), (3.4 - k * 0.7) * s, 0.3 * s, 3.2 * s, g, 4, { Material = Enum.Material.Grass })
		end
	else
		part(m, "Cylinder", V(1.2 * s, 6 * s, 1.2 * s), C("#5a3d26"), CF(pos + V(0, 3 * s, 0)), { Material = Enum.Material.Wood })
		for k = 1, 4 do
			local o = V(rng:NextNumber(-1.5, 1.5), 7 * s + rng:NextNumber(-0.5, 1.5), rng:NextNumber(-1.5, 1.5)) * V(s, 1, s)
			local r = (3 + rng:NextNumber() * 1.5) * s
			part(m, "Ball", V(r * 2, r * 1.7, r * 2), g:Lerp(C("#5a8a3a"), rng:NextNumber() * 0.25), CF(pos + o), { Material = Enum.Material.Grass })
		end
	end
	m.Parent = parent
end

local function castle(parent, cf)
	local m = Instance.new("Model")
	m.Name = "RosesCastle"
	local stone = { Material = Enum.Material.Cobblestone }
	local pink = C("#ff7aa8")
	part(m, "Block", V(22, 10, 16), C("#e9e1d6"), cf * CF(0, 5, -12), stone)
	part(m, "Block", V(6, 7, 1), C("#5a3a2a"), cf * CF(0, 3.5, -3.9), { Material = Enum.Material.WoodPlanks })
	for _, x in { -11, 11 } do
		for _, z in { -4, -20 } do
			part(m, "Cylinder", V(6, 16, 6), C("#efe8de"), cf * CF(x, 8, z), stone)
			cone(m, cf * CF(x, 16, z), 3.8, 0.3, 8, pink, 7, { Material = Enum.Material.SmoothPlastic })
			local flag = part(m, "Block", V(0.2, 1.4, 2.4), C("#ffd36b"), cf * CF(x, 25, z - 1.2), { Material = Enum.Material.Fabric })
			flag.Name = "Flag"
		end
	end
	part(m, "Cylinder", V(8, 24, 8), C("#f4eee6"), cf * CF(0, 12, -14), stone)
	cone(m, cf * CF(0, 24, -14), 5, 0.4, 12, pink, 8)
	local star = part(m, "Ball", V(2, 2, 2), C("#ffd36b"), cf * CF(0, 37, -14), { Material = Enum.Material.Neon })
	local l = Instance.new("PointLight")
	l.Range = 30
	l.Brightness = 2
	l.Color = C("#ffd36b")
	l.Parent = star
	for k = -3, 3 do
		part(m, "Block", V(2, 2, 2), C("#e9e1d6"), cf * CF(k * 3, 11, -4), stone)
	end
	m.Parent = parent
	return m
end

function WorldBuilder.build(data, board)
	local old = Workspace:FindFirstChild("Island")
	if old then
		old:Destroy()
	end
	local root = Instance.new("Folder")
	root.Name = "Island"
	root.Parent = Workspace
	local tilesF = Instance.new("Folder")
	tilesF.Name = "Tiles"
	tilesF.Parent = root
	local decor = Instance.new("Folder")
	decor.Name = "Decor"
	decor.Parent = root

	-- bounds
	local minX, maxX, minZ, maxZ = math.huge, -math.huge, math.huge, -math.huge
	for _, n in board.nodes do
		minX, maxX = math.min(minX, n.x * S), math.max(maxX, n.x * S)
		minZ, maxZ = math.min(minZ, n.z * S), math.max(maxZ, n.z * S)
	end
	local center = V((minX + maxX) / 2, GY, (minZ + maxZ) / 2)
	local _ = center
	local radius = math.max(maxX - minX, maxZ - minZ) / 2 + 40
	root:SetAttribute("CenterX", center.X)
	root:SetAttribute("CenterZ", center.Z)
	root:SetAttribute("Radius", radius)

	-- terrain: sea, beach, island
	local T = Workspace.Terrain
	T:Clear()
	T.WaterColor = C("#1d6f86")
	T.WaterTransparency = 0.35
	T.WaterReflectance = 0.6
	T.WaterWaveSize = 0.12
	T.WaterWaveSpeed = 8
	T:SetMaterialColor(Enum.Material.Grass, C("#4f7a32"))
	T:SetMaterialColor(Enum.Material.LeafyGrass, C("#456d2c"))
	T:SetMaterialColor(Enum.Material.Ground, C("#7a6248"))
	T:SetMaterialColor(Enum.Material.Sand, C("#d8c08a"))
	local sea = radius * 4
	T:FillBlock(CF(center.X, -6, center.Z), V(sea, 12, sea), Enum.Material.Water)
	T:FillBlock(CF(center.X, -16, center.Z), V(sea, 8, sea), Enum.Material.Sand)
	T:FillCylinder(CF(center.X, -6, center.Z), 13, radius + 14, Enum.Material.Sand)
	T:FillCylinder(CF(center.X, -4, center.Z), 12, radius + 4, Enum.Material.Ground)
	T:FillCylinder(CF(center.X, GY - 2, center.Z), 4, radius, Enum.Material.Grass)
	T:FillCylinder(CF(center.X, GY - 2.5, center.Z), 3, radius * 0.9, Enum.Material.LeafyGrass)
	T:FillCylinder(CF(center.X, GY - 2, center.Z), 4, radius * 0.6, Enum.Material.Grass)
	local rng = Random.new(7)
	-- gentle hills at the edge
	for k = 1, 26 do
		local a = k / 26 * math.pi * 2 + rng:NextNumber() * 0.2
		local r = radius * (0.88 + rng:NextNumber() * 0.12)
		local p = center + V(math.cos(a) * r, -4 + rng:NextNumber() * 4, math.sin(a) * r)
		T:FillBall(p, 10 + rng:NextNumber() * 8, if rng:NextNumber() < 0.3 then Enum.Material.Rock else Enum.Material.Grass)
	end

	-- Terrain smooths the fills, so measure where the grass really ends up and build on that.
	local terrainOnly = RaycastParams.new()
	terrainOnly.FilterType = Enum.RaycastFilterType.Include
	terrainOnly.FilterDescendantsInstances = { T }
	local function groundAt(x: number, z: number): number
		local r = Workspace:Raycast(V(x, 200, z), V(0, -400, 0), terrainOnly)
		return if r then r.Position.Y else GY
	end
	-- terrain collision catches up a moment after the fills; wait until rays hit it
	for _ = 1, 50 do
		if Workspace:Raycast(V(center.X, 200, center.Z), V(0, -400, 0), terrainOnly) then
			break
		end
		task.wait(0.1)
	end
	local heights = {}
	for _, n in board.nodes do
		table.insert(heights, groundAt(n.x * S, n.z * S))
	end
	table.sort(heights)
	GY = heights[math.ceil(#heights / 2)]
	Config.GROUND_Y = GY
	Config.TILE_Y = GY + 0.9
	root:SetAttribute("GroundY", GY)
	root:SetAttribute("TileY", Config.TILE_Y)
	center = V(center.X, GY, center.Z)
	WorldBuilder.groundAt = groundAt

	-- road between tiles (dirt), and water under river tiles, painted into the top of the grass
	local grassy = { Enum.Material.Grass, Enum.Material.LeafyGrass }
	local function paint(pos: Vector3, half: number, mat)
		local lo = Vector3.new(pos.X - half, GY - 4, pos.Z - half)
		local hi = Vector3.new(pos.X + half, GY + 4, pos.Z + half)
		local region = Region3.new(lo, hi):ExpandToGrid(4)
		for _, g in grassy do
			T:ReplaceMaterial(region, 4, g, mat)
		end
		if mat == Enum.Material.Water then
			T:ReplaceMaterial(region, 4, Enum.Material.Ground, mat)
		end
	end
	for _, n in board.nodes do
		for _, nid in n.next do
			local m = board.byId[nid]
			local a, b = V(n.x * S, GY, n.z * S), V(m.x * S, GY, m.z * S)
			local river = n.zone == "river" and m.zone == "river"
			local steps = math.max(1, math.floor((b - a).Magnitude / 3))
			for k = 0, steps do
				paint(a:Lerp(b, k / steps), if river then 5 else 2, if river then Enum.Material.Water else Enum.Material.Ground)
			end
		end
		if n.zone == "river" then
			paint(V(n.x * S, GY, n.z * S), 7, Enum.Material.Water)
		end
	end

	-- tiles
	for _, n in board.nodes do
		local pos = V(n.x * S, GY + 0.2, n.z * S)
		local cf = CF(pos) * CFrame.Angles(0, -n.heading - math.pi / 2, 0)
		local m = Instance.new("Model")
		m.Name = "Tile_" .. n.id
		local base = part(m, "Cylinder", V(7.6, 1.4, 7.6), KIND_COLOR[n.kind] or KIND_COLOR.plain, cf, {
			Material = if n.kind == "checkpoint" then Enum.Material.Marble else Enum.Material.Slate,
		})
		base.Name = "Base"
		if n.zone == "river" then
			base.Color = C("#cfe6e8")
			base.CFrame = base.CFrame + V(0, 0.2, 0)
		end
		-- coloured rim for special tiles
		local rim = ({ hazard = C("#d8423a"), checkpoint = C("#3ab8ff"), portal = C("#8a4cff"), finish = C("#ffc23a"), start = C("#ff6f9a") })[n.kind]
		if rim then
			part(m, "Cylinder", V(8.2, 0.9, 8.2), rim, cf * CF(0, -0.35, 0), { Material = Enum.Material.Neon, Transparency = 0.15 })
		end
		m.PrimaryPart = base
		m:SetAttribute("NodeId", n.id)
		local num = label(m, n.label, 4.5, C("#4a3a2a"))
		num.CFrame = cf * CF(0, 0.73, 0)
		if n.kind == "chest" then
			chest(m, cf * CF(0, 0.7, 1.6) * CFrame.Angles(0, math.pi, 0))
		elseif n.kind == "item" then
			local icon = part(m, "Ball", V(1.6, 1.6, 1.6), C("#ffffff"), cf * CF(0, 2.6, 0), { Transparency = 1, CanCollide = false })
			icon.Name = "ItemIcon"
			billboard(icon, ITEM_EMOJI[n.item] or "✨", V(0, 0, 0), 3)
			part(m, "Cylinder", V(3, 0.12, 3), C("#ffe9a8"), cf * CF(0, 0.75, 0), { Material = Enum.Material.Neon, Transparency = 0.5 })
		elseif n.kind == "checkpoint" then
			crystal(m, cf * CF(2.6, 0, 0), C("#6fd8ff"))
		elseif n.kind == "portal" then
			portal(m, cf)
		elseif n.kind == "fork" then
			local sign = part(m, "Cylinder", V(0.4, 5, 0.4), C("#5a3d26"), cf * CF(3.4, 2.5, 0), { Material = Enum.Material.Wood })
			local board_ = part(m, "Block", V(3.4, 1.1, 0.25), C("#8a6a42"), cf * CF(3.4, 4.4, 0), { Material = Enum.Material.WoodPlanks })
			local fork
			for _, f in data.board.forks do
				if f.id == n.fork then
					fork = f
				end
			end
			if fork then
				billboard(board_, "🪧 " .. fork.name, V(0, 1.6, 0), 4)
			end
			local _ = sign
		elseif n.kind == "start" then
			for _, s in { -1, 1 } do
				part(m, "Cylinder", V(0.8, 7, 0.8), C("#f4e7c4"), cf * CF(4 * s, 3.5, 0), { Material = Enum.Material.Marble })
			end
			local arch = part(m, "Block", V(9, 1, 1), C("#ff6f9a"), cf * CF(0, 7.2, 0), { Material = Enum.Material.SmoothPlastic })
			billboard(arch, "🌹 START", V(0, 1.5, 0), 5)
		end
		m.Parent = tilesF
	end

	-- castle past tile 100
	local fin = board.byId[board.finishId]
	local dir = V(math.cos(fin.heading), 0, math.sin(fin.heading))
	local cpos = V(fin.x * S, GY, fin.z * S) + dir * 10
	castle(decor, CFrame.lookAt(cpos, cpos + dir) * CFrame.Angles(0, math.pi, 0))

	-- trees, rocks and flowers away from the road
	local function nearRoad(p: Vector3, d: number)
		for _, n in board.nodes do
			if (V(n.x * S, p.Y, n.z * S) - p).Magnitude < d then
				return true
			end
		end
		return (p - cpos).Magnitude < 30
	end
	local placed = 0
	for _ = 1, 900 do
		if placed >= 190 then
			break
		end
		local a = rng:NextNumber() * math.pi * 2
		local r = math.sqrt(rng:NextNumber()) * (radius - 6)
		local p = center + V(math.cos(a) * r, 0, math.sin(a) * r)
		p = V(p.X, groundAt(p.X, p.Z) - 0.3, p.Z)
		if not nearRoad(p, 9) then
			tree(decor, p, rng)
			placed += 1
		end
	end
	for _ = 1, 80 do
		local a = rng:NextNumber() * math.pi * 2
		local r = math.sqrt(rng:NextNumber()) * (radius - 4)
		local p = center + V(math.cos(a) * r, 0, math.sin(a) * r)
		p = V(p.X, groundAt(p.X, p.Z) + 0.3, p.Z)
		if not nearRoad(p, 6) then
			local s = rng:NextNumber(0.8, 2.6)
			part(decor, "Ball", V(s * 1.4, s, s * 1.2), C("#8a8a86"):Lerp(C("#6a6a60"), rng:NextNumber()), CF(p) * CFrame.Angles(0, rng:NextNumber() * 6, 0), { Material = Enum.Material.Rock })
		end
	end
	local flowerColors = { C("#ff7aa8"), C("#ffd36b"), C("#ffffff"), C("#a98cff"), C("#ff6a4a") }
	for _ = 1, 260 do
		local a = rng:NextNumber() * math.pi * 2
		local r = math.sqrt(rng:NextNumber()) * (radius - 4)
		local p = center + V(math.cos(a) * r, 0, math.sin(a) * r)
		p = V(p.X, groundAt(p.X, p.Z) + 0.2, p.Z)
		if not nearRoad(p, 5) then
			part(decor, "Ball", V(0.6, 0.4, 0.6), flowerColors[rng:NextInteger(1, #flowerColors)], CF(p), { CanCollide = false, CastShadow = false })
		end
	end
	-- glowing mushrooms
	for _ = 1, 40 do
		local a = rng:NextNumber() * math.pi * 2
		local r = math.sqrt(rng:NextNumber()) * (radius - 6)
		local p = center + V(math.cos(a) * r, 0, math.sin(a) * r)
		p = V(p.X, groundAt(p.X, p.Z), p.Z)
		if not nearRoad(p, 6) then
			part(decor, "Cylinder", V(0.5, 1.4, 0.5), C("#f2ead8"), CF(p + V(0, 0.7, 0)))
			part(decor, "Ball", V(2, 1.1, 2), C("#c58cff"), CF(p + V(0, 1.5, 0)), { Material = Enum.Material.Neon, Transparency = 0.1 })
		end
	end

	-- lighting and sky
	for _, c in Lighting:GetChildren() do
		if c:IsA("PostEffect") or c:IsA("Atmosphere") or c:IsA("Sky") then
			c:Destroy()
		end
	end
	local atm = Instance.new("Atmosphere")
	-- a painted festival night: dusk-purple haze, bright moonlight, glowing lanterns
	Lighting.ClockTime = 18.2
	Lighting.Brightness = 2.2
	Lighting.Ambient = C("#6a5c9a")
	Lighting.OutdoorAmbient = C("#b4a8dc")
	Lighting.ExposureCompensation = 0.25
	Lighting.EnvironmentDiffuseScale = 0.5
	Lighting.EnvironmentSpecularScale = 0.4
	-- soft shadow edges (works with the Future and ShadowMap lighting modes)
	Lighting.ShadowSoftness = 0.55
	-- thicker purple haze: the volumetric fog Roblox offers
	atm.Density = 0.36
	atm.Offset = 0.15
	atm.Color = C("#9a86c8")
	atm.Decay = C("#4a3a7a")
	atm.Glare = 0.6
	atm.Haze = 2
	atm.Parent = Lighting
	-- low mist drifting over the grass and rivers
	local mist = Instance.new("Folder")
	mist.Name = "Mist"
	mist.Parent = decor
	local mrng = Random.new(11)
	for i = 1, 14 do
		local a = (i / 14) * math.pi * 2 + mrng:NextNumber() * 0.4
		local r = radius * (0.25 + mrng:NextNumber() * 0.65)
		local holder = Instance.new("Part")
		holder.Name = "MistSpot"
		holder.Anchored, holder.CanCollide, holder.CanQuery, holder.CanTouch = true, false, false, false
		holder.Transparency = 1
		holder.Size = V(30, 1, 30)
		holder.CFrame = CF(center + V(math.cos(a) * r, GY + 0.5 - center.Y, math.sin(a) * r))
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.Color = ColorSequence.new(C("#d8ccff"), C("#a99ad8"))
		e.LightEmission = 0.15
		e.LightInfluence = 0.8
		e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 8), NumberSequenceKeypoint.new(1, 16) })
		e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.3, 0.86), NumberSequenceKeypoint.new(0.7, 0.88), NumberSequenceKeypoint.new(1, 1) })
		e.Lifetime = NumberRange.new(9, 14)
		e.Rate = 0.7
		e.Speed = NumberRange.new(0.3, 0.9)
		e.SpreadAngle = Vector2.new(180, 10)
		e.Rotation = NumberRange.new(0, 360)
		e.RotSpeed = NumberRange.new(-6, 6)
		e.Acceleration = V(0.15, 0, 0.05)
		e.Parent = holder
		holder.Parent = mist
	end
	local bloom = Instance.new("BloomEffect")
	bloom.Intensity = 0.8
	bloom.Size = 28
	bloom.Threshold = 1.1
	bloom.Parent = Lighting
	local cc = Instance.new("ColorCorrectionEffect")
	cc.Saturation = 0.22
	cc.Contrast = 0.1
	cc.TintColor = C("#f2ecff")
	cc.Parent = Lighting
	local rays = Instance.new("SunRaysEffect")
	rays.Intensity = 0.06
	rays.Parent = Lighting
	local clouds = T:FindFirstChildOfClass("Clouds") or Instance.new("Clouds")
	clouds.Cover = 0.55
	clouds.Density = 0.6
	clouds.Parent = T

	return { center = center, radius = radius, castle = cpos }
end

return WorldBuilder
