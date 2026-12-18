--!nonstrict
-- Hand-built models for Rose's Magic World: the four wizards, their little familiars,
-- the hazard animals and the dragon. Everything is made of Parts (no asset uploads),
-- with a tiny rig: named joints that can be turned each frame.
-- These are built on each player's screen, so animation is smooth and costs no network.

local Models = {}

----------------------------------------------------------------------
-- Rig
----------------------------------------------------------------------
local Rig = {}
Rig.__index = Rig
Models.Rig = Rig

function Rig.new(name: string, parent: Instance?)
	local self = setmetatable({}, Rig)
	self.model = Instance.new("Model")
	self.model.Name = name
	self.joints = { root = { pivot = CFrame.identity, parent = nil, anim = CFrame.identity } }
	self.order = { "root" }
	self.parts = {}
	self.offsets = {}
	self.jointOf = {}
	self.cf = CFrame.identity
	self.scale = 1
	if parent then
		self.model.Parent = parent
	end
	return self
end

function Rig:joint(name: string, parentName: string, pivot: CFrame)
	self.joints[name] = { pivot = pivot, parent = parentName, anim = CFrame.identity }
	table.insert(self.order, name)
	return name
end

function Rig:set(name: string, anim: CFrame)
	self.joints[name].anim = anim
end

-- shape: "Block" | "Ball" | "Cylinder" (cylinders are made upright here) | "Wedge"
function Rig:part(jointName: string, shape: string, size: Vector3, color: Color3, offset: CFrame, props: any?)
	local p: BasePart
	if shape == "Wedge" then
		p = Instance.new("WedgePart")
	elseif shape == "CornerWedge" then
		p = Instance.new("CornerWedgePart")
	else
		p = Instance.new("Part")
		p.Shape = Enum.PartType[shape]
	end
	if shape == "Cylinder" then
		-- Roblox cylinders run along X; make ours stand up along Y.
		p.Size = Vector3.new(size.Y, size.X, size.Z)
		offset = offset * CFrame.Angles(0, 0, math.pi / 2)
	else
		p.Size = size
	end
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if props then
		for k, v in props do
			(p :: any)[k] = v
		end
	end
	p.Parent = self.model
	table.insert(self.parts, p)
	self.offsets[p] = offset
	self.jointOf[p] = jointName
	return p
end

-- A tapered column (cone-like) made of stacked cylinders.
function Rig:cone(jointName: string, base: CFrame, r0: number, r1: number, height: number, color: Color3, segs: number?, bend: number?, props: any?)
	local n = segs or 5
	local h = height / n
	local out = {}
	for i = 0, n - 1 do
		local t = (i + 0.5) / n
		local r = r0 + (r1 - r0) * t
		local lean = (bend or 0) * t * t
		local cf = base * CFrame.new(lean, h * (i + 0.5), 0) * CFrame.Angles(0, 0, -(bend or 0) * t * 0.6)
		table.insert(out, self:part(jointName, "Cylinder", Vector3.new(r * 2, h * 1.08, r * 2), color, cf, props))
	end
	return out
end

function Rig:jointWorld(name: string, cache)
	local c = cache[name]
	if c then
		return c
	end
	local j = self.joints[name]
	local cf
	if j.parent then
		cf = self:jointWorld(j.parent, cache) * j.pivot * j.anim
	else
		cf = self.cf * j.anim
	end
	cache[name] = cf
	return cf
end

function Rig:update(rootCF: CFrame?)
	if rootCF then
		self.cf = rootCF
	end
	local cache = {}
	local cfs = table.create(#self.parts)
	local s = self.scale
	for i, p in self.parts do
		local o = self.offsets[p]
		if s ~= 1 then
			o = o + o.Position * (s - 1)
		end
		cfs[i] = self:jointWorld(self.jointOf[p], cache) * o
	end
	workspace:BulkMoveTo(self.parts, cfs, Enum.BulkMoveMode.FireCFrameChanged)
end

function Rig:setTransparency(t: number)
	for _, p in self.parts do
		if not p:GetAttribute("keepT") then
			p.Transparency = t
		end
	end
end

function Rig:destroy()
	self.model:Destroy()
end

local function C(hex: string)
	return Color3.fromHex(hex)
end
local V = Vector3.new
local CF = CFrame.new
local ANG = CFrame.Angles

local NEON = { Material = Enum.Material.Neon }
local GLOW = function(c: Color3)
	return { Material = Enum.Material.Neon, Color = c }
end

----------------------------------------------------------------------
-- Wizard (about 7 studs tall)
----------------------------------------------------------------------
function Models.wizard(ch, parent: Instance?)
	local rig = Rig.new(ch.short, parent)
	local robe, trim, skin, hair = ch.robe, ch.trim, ch.skin, ch.hair
	local robeDark = robe:Lerp(Color3.new(0, 0, 0), 0.35)
	local fabric = { Material = Enum.Material.Fabric }

	rig:joint("body", "root", CFrame.identity)
	-- boots
	for _, s in { -1, 1 } do
		rig:part("body", "Ball", V(0.7, 0.5, 1.0), C("#3a2616"), CF(0.4 * s, 0.25, 0.15), { Material = Enum.Material.Leather })
	end
	-- robe: tapered skirt with a darker hem
	rig:cone("body", CF(0, 0.2, 0), 1.35, 0.85, 3.0, robe, 5, 0, fabric)
	rig:part("body", "Cylinder", V(2.8, 0.22, 2.8), robeDark, CF(0, 0.3, 0), fabric)
	rig:part("body", "Cylinder", V(1.9, 0.25, 1.9), trim, CF(0, 2.35, 0), { Material = Enum.Material.Metal }) -- belt
	rig:part("body", "Block", V(0.4, 0.4, 0.15), trim, CF(0, 2.35, -0.95), NEON) -- buckle gem

	rig:joint("chest", "body", CF(0, 3.1, 0))
	rig:part("chest", "Cylinder", V(1.6, 1.3, 1.5), robe, CF(0, 0.2, 0), fabric)
	rig:part("chest", "Ball", V(1.9, 0.6, 1.7), robeDark, CF(0, 0.85, 0), fabric) -- shoulders
	rig:part("chest", "Wedge", V(0.9, 0.9, 0.3), trim, CF(0, 0.45, -0.72) * ANG(0, math.pi, 0), fabric) -- collar

	-- cloak behind
	rig:part("chest", "Block", V(1.8, 3.6, 0.15), robeDark, CF(0, -0.9, 0.85) * ANG(-0.12, 0, 0), fabric)

	-- head
	rig:joint("head", "chest", CF(0, 1.55, 0))
	rig:part("head", "Ball", V(1.35, 1.45, 1.35), skin, CF(0, 0.15, 0))
	for _, s in { -1, 1 } do
		rig:part("head", "Ball", V(0.22, 0.28, 0.12), C("#1b1b22"), CF(0.27 * s, 0.25, -0.62))
		rig:part("head", "Ball", V(0.08, 0.08, 0.05), C("#ffffff"), CF(0.24 * s, 0.31, -0.67))
		rig:part("head", "Ball", V(0.25, 0.15, 0.08), skin:Lerp(C("#ff6b6b"), 0.35), CF(0.42 * s, 0.0, -0.55)) -- cheeks
	end
	rig:part("head", "Ball", V(0.26, 0.3, 0.35), skin:Lerp(C("#000000"), 0.08), CF(0, 0.08, -0.72)) -- nose
	rig:part("head", "Block", V(0.35, 0.06, 0.05), C("#6b2b2b"), CF(0, -0.25, -0.64)) -- smile
	-- hair
	rig:part("head", "Ball", V(1.5, 1.2, 1.45), hair, CF(0, 0.4, 0.15))
	if ch.key == "rose" then
		rig:part("head", "Ball", V(0.7, 1.6, 0.6), hair, CF(-0.65, -0.35, 0.25))
		rig:part("head", "Ball", V(0.7, 1.6, 0.6), hair, CF(0.65, -0.35, 0.25))
	elseif ch.key == "violet" then
		rig:part("head", "Ball", V(1.1, 1.3, 0.7), hair, CF(0, -0.55, -0.45)) -- beard
		rig:part("head", "Ball", V(0.5, 0.15, 0.2), hair, CF(0, -0.05, -0.68)) -- moustache
	elseif ch.key == "sunny" then
		-- golden sun mask over the eyes
		rig:part("head", "Cylinder", V(1.25, 0.12, 0.45), C("#ffcf3a"), CF(0, 0.27, -0.55) * ANG(math.pi / 2, 0, 0), { Material = Enum.Material.Metal })
		for k = 0, 7 do
			local a = k / 8 * math.pi * 2
			rig:part("head", "Block", V(0.12, 0.35, 0.08), C("#ffcf3a"), CF(math.cos(a) * 0.75, 0.27 + math.sin(a) * 0.55, -0.52) * ANG(0, 0, a - math.pi / 2), { Material = Enum.Material.Metal })
		end
	elseif ch.key == "teal" then
		rig:part("head", "Block", V(0.25, 0.7, 0.25), hair, CF(0.2, 0.95, -0.2) * ANG(0.3, 0, 0.4)) -- spiky tuft
		rig:part("head", "Block", V(0.25, 0.6, 0.25), hair, CF(-0.25, 0.95, -0.1) * ANG(0.2, 0, -0.5))
	end

	-- hat
	rig:joint("hat", "head", CF(0, 0.85, 0.05))
	local brim = if ch.hat == "wide" then 3.3 else 2.6
	rig:part("hat", "Cylinder", V(brim, 0.14, brim), robeDark, CF(0, 0, 0), fabric)
	local tall = if ch.hat == "tall" then 2.9 else 2.3
	local bend = if ch.hat == "crooked" then 0.9 elseif ch.hat == "wide" then 0.35 else 0.15
	rig:cone("hat", CF(0, 0.05, 0), 0.82, 0.12, tall, robe, 7, bend, fabric)
	rig:part("hat", "Cylinder", V(1.72, 0.28, 1.72), trim, CF(0, 0.22, 0), fabric) -- band
	rig:part("hat", "Ball", V(0.32, 0.32, 0.32), trim, CF(bend, tall + 0.05, 0), NEON) -- star on the tip
	rig:part("hat", "Block", V(0.35, 0.35, 0.1), trim, CF(0, 0.22, -0.86) * ANG(0, 0, math.pi / 4), NEON) -- band gem

	-- arms
	for _, s in { -1, 1 } do
		local jn = if s < 0 then "armL" else "armR"
		rig:joint(jn, "chest", CF(0.95 * s, 0.75, 0))
		rig:cone(jn, CF(0, 0, 0) * ANG(math.pi, 0, 0), 0.32, 0.45, 1.6, robe, 3, 0, fabric)
		rig:part(jn, "Ball", V(0.45, 0.45, 0.45), skin, CF(0, -1.75, 0))
	end
	rig:set("armL", ANG(0, 0, -0.25))
	rig:set("armR", ANG(-0.25, 0, 0.25))
	-- staff in the right hand
	rig:part("armR", "Cylinder", V(0.22, 5.2, 0.22), C("#5a3a22"), CF(0, -1.3, -0.15) * ANG(0, 0, 0), { Material = Enum.Material.Wood })
	rig:part("armR", "Ball", V(0.65, 0.65, 0.65), trim, CF(0, 1.4, -0.15), NEON)
	rig:part("armR", "Cylinder", V(0.75, 0.15, 0.75), C("#8a6a3a"), CF(0, 1.05, -0.15), { Material = Enum.Material.Metal })

	-- familiar that circles the wizard
	rig:joint("fam", "root", CF(0, 5.2, 0))
	Models.familiar(rig, "fam", ch)

	local light = Instance.new("PointLight")
	light.Color = trim
	light.Range = 8
	light.Brightness = 0.6
	light.Parent = rig.parts[#rig.parts]

	rig.pose = "idle"
	rig.poseT = 0
	rig.character = ch
	return rig
end

-- Four little magical pets, one per character.
function Models.familiar(rig, j: string, ch)
	local kind = ch.familiar
	if kind == "ember" then
		rig:part(j, "Ball", V(0.7, 0.9, 0.7), C("#ff8a2a"), CF(0, 0, 0), NEON)
		rig:part(j, "Ball", V(0.4, 0.6, 0.4), C("#ffe08a"), CF(0, 0.35, 0), NEON)
		local f = Instance.new("Fire")
		f.Size = 2
		f.Heat = 4
		f.Color = C("#ff7a1a")
		f.SecondaryColor = C("#ffd36b")
		f.Parent = rig.parts[#rig.parts]
	elseif kind == "wisp" then
		rig:part(j, "Ball", V(1.0, 0.7, 1.0), C("#bff6ff"), CF(0, 0, 0), { Material = Enum.Material.Glass, Transparency = 0.25 })
		for k = 0, 4 do
			local a = k / 5 * math.pi * 2
			rig:part(j, "Cylinder", V(0.1, 0.9, 0.1), C("#8feaff"), CF(math.cos(a) * 0.3, -0.6, math.sin(a) * 0.3), NEON)
		end
	elseif kind == "sunbird" then
		rig:part(j, "Ball", V(0.6, 0.55, 0.8), C("#ffd23a"), CF(0, 0, 0))
		rig:part(j, "Ball", V(0.4, 0.4, 0.4), C("#ffd23a"), CF(0, 0.3, -0.35))
		rig:part(j, "Wedge", V(0.12, 0.15, 0.25), C("#ff7a1a"), CF(0, 0.28, -0.62) * ANG(0, math.pi, 0))
		rig:joint(j .. "wl", j, CF(-0.3, 0.1, 0))
		rig:joint(j .. "wr", j, CF(0.3, 0.1, 0))
		rig:part(j .. "wl", "Block", V(0.8, 0.06, 0.45), C("#ffb02a"), CF(-0.4, 0, 0))
		rig:part(j .. "wr", "Block", V(0.8, 0.06, 0.45), C("#ffb02a"), CF(0.4, 0, 0))
		rig:part(j, "Block", V(0.25, 0.06, 0.6), C("#ff7a1a"), CF(0, 0, 0.6))
	elseif kind == "moondrake" then
		rig:part(j, "Ball", V(0.55, 0.5, 1.0), C("#c8d4ff"), CF(0, 0, 0))
		rig:part(j, "Ball", V(0.42, 0.38, 0.55), C("#c8d4ff"), CF(0, 0.25, -0.6))
		rig:part(j, "Ball", V(0.1, 0.1, 0.1), C("#7af0ff"), CF(0.13, 0.32, -0.82), NEON)
		rig:part(j, "Ball", V(0.1, 0.1, 0.1), C("#7af0ff"), CF(-0.13, 0.32, -0.82), NEON)
		rig:part(j, "Cylinder", V(0.15, 0.7, 0.15), C("#9aa8e8"), CF(0, -0.05, 0.75) * ANG(math.pi / 2 + 0.3, 0, 0))
		rig:joint(j .. "wl", j, CF(-0.25, 0.15, 0))
		rig:joint(j .. "wr", j, CF(0.25, 0.15, 0))
		rig:part(j .. "wl", "Wedge", V(0.05, 0.5, 0.9), C("#7b6cff"), CF(-0.45, 0.1, 0) * ANG(0, 0, math.pi / 2), { Transparency = 0.15 })
		rig:part(j .. "wr", "Wedge", V(0.05, 0.5, 0.9), C("#7b6cff"), CF(0.45, 0.1, 0) * ANG(0, 0, -math.pi / 2), { Transparency = 0.15 })
	end
end

-- Poses: idle, run, cast, hit, cheer, asleep, burned, sneezing, tripped
function Models.animateWizard(rig, t: number, moving: boolean)
	local pose = rig.pose
	local pt = t - rig.poseT
	local breathe = math.sin(t * 2.2) * 0.04
	local body = CF(0, breathe, 0)
	local chest = CFrame.identity
	local head = ANG(0, math.sin(t * 0.7) * 0.15, 0)
	local armL = ANG(0, 0, -0.25 + math.sin(t * 2.2) * 0.04)
	local armR = ANG(-0.25, 0, 0.25)
	if moving then
		body = CF(0, math.abs(math.sin(t * 12)) * 0.35, 0) * ANG(-0.12, 0, math.sin(t * 12) * 0.06)
		armL = ANG(math.sin(t * 12) * 0.6, 0, -0.3)
	elseif pose == "cast" then
		local k = math.min(1, pt * 4)
		armR = ANG(-0.25 - 2.3 * k, 0, 0.25)
		armL = ANG(-0.8 * k, 0, -0.5)
		chest = ANG(0.15 * k, 0, 0)
	elseif pose == "hit" then
		local k = math.max(0, 1 - pt * 1.5)
		body = CF(0, 0, 0.4 * k) * ANG(0.5 * k, 0, math.sin(pt * 30) * 0.15 * k)
		head = ANG(0.3 * k, 0, 0)
	elseif pose == "cheer" then
		local j = math.abs(math.sin(pt * 8))
		body = CF(0, j * 0.8, 0)
		armL = ANG(0, 0, -2.6)
		armR = ANG(0, 0, 2.6)
	elseif pose == "asleep" then
		body = CF(0, -0.2, 0) * ANG(0.15, 0, 0.05)
		head = ANG(0.45, 0, 0.25 + math.sin(t * 1.3) * 0.05)
		armL = ANG(0, 0, -0.1)
		armR = ANG(0.1, 0, 0.1)
	elseif pose == "burned" then
		body = CF(math.sin(t * 25) * 0.08, math.abs(math.sin(t * 9)) * 0.5, 0)
		armL = ANG(0, 0, -2.4 + math.sin(t * 18) * 0.4)
		armR = ANG(0, 0, 2.4 - math.sin(t * 18) * 0.4)
	elseif pose == "sneezing" then
		local s = (t % 2.2)
		local k = if s > 1.6 then math.max(0, 1 - (s - 1.6) * 4) else math.min(1, s / 1.6)
		local snap = if s > 1.6 then 1 - k else 0
		head = ANG(-0.35 * k + 0.6 * snap, 0, 0)
		chest = ANG(-0.15 * k + 0.35 * snap, 0, 0)
	elseif pose == "tripped" then
		body = CF(0, -0.1, 0) * ANG(0, 0, 0.18)
		head = ANG(0.2, math.sin(t * 3) * 0.4, 0)
	end
	rig:set("body", body)
	rig:set("chest", chest)
	rig:set("head", head)
	rig:set("armL", armL)
	rig:set("armR", armR)
	rig:set("hat", ANG(0, 0, math.sin(t * 1.7) * 0.03))
	-- familiar orbit
	local a = t * 1.3
	rig:set("fam", CF(math.cos(a) * 2.0, math.sin(t * 2.4) * 0.3, math.sin(a) * 2.0) * ANG(0, -a, 0))
	local flap = math.sin(t * 18) * 0.7
	if rig.joints.famwl then
		rig:set("famwl", ANG(0, 0, flap))
		rig:set("famwr", ANG(0, 0, -flap))
	end
end

----------------------------------------------------------------------
-- Animals
----------------------------------------------------------------------
function Models.crocodile(parent)
	local rig = Rig.new("Crocodile", parent)
	local skin, belly = C("#4f6b34"), C("#b9b37a")
	local mat = { Material = Enum.Material.Slate }
	rig:joint("body", "root", CF(0, 0.55, 0))
	rig:part("body", "Ball", V(2.0, 1.0, 4.2), skin, CF(0, 0, 0), mat)
	rig:part("body", "Ball", V(1.7, 0.55, 3.8), belly, CF(0, -0.25, 0))
	for k = -3, 3 do
		for _, s in { -0.4, 0.4 } do
			rig:part("body", "Wedge", V(0.25, 0.3, 0.4), skin:Lerp(C("#000000"), 0.3), CF(s, 0.5, k * 0.55), mat)
		end
	end
	rig:joint("head", "body", CF(0, 0.1, -2.0))
	rig:part("head", "Block", V(1.1, 0.45, 2.2), skin, CF(0, 0.05, -1.0), mat)
	rig:part("head", "Ball", V(0.35, 0.4, 0.35), C("#e8e05a"), CF(0.35, 0.35, -0.2), NEON)
	rig:part("head", "Ball", V(0.35, 0.4, 0.35), C("#e8e05a"), CF(-0.35, 0.35, -0.2), NEON)
	rig:joint("jaw", "head", CF(0, -0.15, 0))
	rig:part("jaw", "Block", V(1.0, 0.25, 2.1), belly, CF(0, -0.05, -1.0))
	for k = 0, 5 do
		for _, s in { -0.42, 0.42 } do
			rig:part("head", "Wedge", V(0.08, 0.18, 0.12), C("#ffffff"), CF(s, -0.22, -0.3 - k * 0.32) * ANG(math.pi, 0, 0))
		end
	end
	local prev = "body"
	for k = 1, 6 do
		local jn = "tail" .. k
		rig:joint(jn, prev, CF(0, 0, if k == 1 then 2.0 else 0.75))
		local r = 0.85 * (1 - k / 7)
		rig:part(jn, "Ball", V(r * 2, r * 1.1, 1.0), skin, CF(0, 0, 0.3), mat)
		prev = jn
	end
	for _, pos in { V(-1, -0.3, -1.3), V(1, -0.3, -1.3), V(-1, -0.3, 1.3), V(1, -0.3, 1.3) } do
		rig:part("body", "Ball", V(0.6, 0.5, 0.8), skin, CF(pos), mat)
	end
	rig.anim = function(self, t, attack)
		local a = attack or 0
		self:set("jaw", ANG(0.1 + 0.7 * a + math.max(0, math.sin(t * 0.8) - 0.9) * 3, 0, 0))
		self:set("head", ANG(-0.25 * a, 0, 0))
		self:set("body", CF(0, 0, -1.5 * a))
		for k = 1, 6 do
			self:set("tail" .. k, ANG(0, math.sin(t * 2 - k * 0.6) * 0.18 * (1 + a * 2), 0))
		end
	end
	return rig
end

function Models.snake(parent)
	local rig = Rig.new("Snake", parent)
	local a1, a2 = C("#3f8a3a"), C("#e8c23a")
	local segs = 14
	for k = 1, segs do
		local jn = "s" .. k
		local t = k / segs
		local ang = t * math.pi * 3
		local r = 1.6 * (1 - t * 0.7)
		rig:joint(jn, "root", CF(math.cos(ang) * r, 0.35 + t * 1.8, math.sin(ang) * r))
		local size = 0.85 * (1 - t * 0.35)
		rig:part(jn, "Ball", V(size, size, size), if k % 3 == 0 then a2 else a1, CF(0, 0, 0))
	end
	rig:joint("head", "root", CF(0, 2.9, -0.4))
	rig:part("head", "Ball", V(0.9, 0.6, 1.2), a1, CF(0, 0, 0))
	rig:part("head", "Ball", V(0.2, 0.25, 0.2), C("#ff3a2a"), CF(0.28, 0.18, -0.35), NEON)
	rig:part("head", "Ball", V(0.2, 0.25, 0.2), C("#ff3a2a"), CF(-0.28, 0.18, -0.35), NEON)
	rig:part("head", "Block", V(0.08, 0.04, 0.6), C("#d8204a"), CF(0, -0.1, -0.85))
	rig.anim = function(self, t, attack)
		local a = attack or 0
		self:set("head", CF(0, math.sin(t * 2) * 0.15 + a * 0.6, -a * 1.8) * ANG(math.sin(t * 1.5) * 0.2, math.sin(t * 1.1) * 0.4, 0))
	end
	return rig
end

-- kind: bobcat | panther | lion | jaguar
function Models.bigCat(kind: string, parent)
	local rig = Rig.new(kind, parent)
	local fur = ({ bobcat = C("#b08a5a"), panther = C("#26242c"), lion = C("#c8963e"), jaguar = C("#d1a142") })[kind] or C("#b08a5a")
	local s = ({ bobcat = 0.75, panther = 1.0, lion = 1.2, jaguar = 1.0 })[kind] or 1
	local mat = { Material = Enum.Material.Fabric }
	rig:joint("body", "root", CF(0, 1.6 * s, 0))
	rig:part("body", "Ball", V(1.5, 1.4, 3.3) * s, fur, CF(0, 0, 0), mat)
	for _, z in { -1.1, 1.1 } do
		for _, x in { -0.5, 0.5 } do
			rig:part("body", "Cylinder", V(0.45, 1.6, 0.45) * s, fur, CF(x * s, -0.9 * s, z * s), mat)
			rig:part("body", "Ball", V(0.5, 0.3, 0.6) * s, fur, CF(x * s, -1.65 * s, (z - 0.1) * s), mat)
		end
	end
	if kind == "jaguar" then
		for k = 1, 10 do
			rig:part("body", "Ball", V(0.3, 0.3, 0.3) * s, C("#3a2a1a"), CF(math.sin(k * 2.3) * 0.65 * s, 0.4 * s + math.cos(k) * 0.2, (k / 10 * 2.6 - 1.3) * s))
		end
	end
	rig:joint("head", "body", CF(0, 0.6 * s, -1.75 * s))
	rig:part("head", "Ball", V(1.15, 1.05, 1.15) * s, fur, CF(0, 0, 0), mat)
	rig:part("head", "Ball", V(0.65, 0.5, 0.6) * s, fur:Lerp(C("#ffffff"), 0.3), CF(0, -0.18 * s, -0.5 * s), mat)
	rig:part("head", "Ball", V(0.2, 0.15, 0.12) * s, C("#2a1a1a"), CF(0, -0.02 * s, -0.8 * s))
	for _, x in { -1, 1 } do
		rig:part("head", "Ball", V(0.2, 0.18, 0.1) * s, C("#ffe04a"), CF(0.25 * x * s, 0.15 * s, -0.53 * s), NEON)
		rig:part("head", "Wedge", V(0.15, 0.4, 0.35) * s, fur, CF(0.38 * x * s, 0.55 * s, 0), mat)
	end
	if kind == "lion" then
		rig:part("head", "Ball", V(2.1, 2.0, 1.3) * s, C("#7a4a1e"), CF(0, 0.05, 0.35 * s), mat)
	end
	rig:joint("jaw", "head", CF(0, -0.35 * s, -0.4 * s))
	rig:part("jaw", "Block", V(0.45, 0.12, 0.4) * s, C("#a04040"), CF(0, 0, -0.1 * s))
	local prev = "body"
	for k = 1, 5 do
		local jn = "tail" .. k
		rig:joint(jn, prev, CF(0, if k == 1 then 0.3 * s else 0, if k == 1 then 1.6 * s else 0.5 * s))
		rig:part(jn, "Ball", V(0.25, 0.25, 0.6) * s, if k == 5 and kind == "lion" then C("#5a3010") else fur, CF(0, 0, 0.25 * s), mat)
		prev = jn
	end
	rig.anim = function(self, t, attack)
		local a = attack or 0
		self:set("body", CF(0, math.sin(t * 2) * 0.05, -2.5 * a) * ANG(0.25 * a, 0, 0))
		self:set("head", ANG(-0.2 * a + math.sin(t * 0.9) * 0.05, math.sin(t * 0.6) * 0.3 * (1 - a), 0))
		self:set("jaw", ANG(0.6 * a, 0, 0))
		for k = 1, 5 do
			self:set("tail" .. k, ANG(0.25, math.sin(t * 2.5 - k * 0.7) * 0.3, 0))
		end
	end
	return rig
end

function Models.spider(parent)
	local rig = Rig.new("Spider", parent)
	local dark, mark = C("#1e1a22"), C("#c0303a")
	rig:joint("body", "root", CF(0, 2.0, 0))
	rig:part("body", "Ball", V(2.4, 2.0, 2.8), dark, CF(0, 0.3, 0.9), { Material = Enum.Material.Fabric })
	rig:part("body", "Ball", V(0.9, 0.9, 0.3), mark, CF(0, 1.1, 1.3), NEON)
	rig:part("body", "Ball", V(1.5, 1.2, 1.4), dark, CF(0, 0, -0.9))
	for k = 0, 3 do
		rig:part("body", "Ball", V(0.22, 0.22, 0.15), C("#ff3040"), CF((k - 1.5) * 0.25, 0.25 + (k % 2) * 0.15, -1.55), NEON)
	end
	for side = -1, 1, 2 do
		for k = 1, 4 do
			local jn = "leg" .. side .. k
			rig:joint(jn, "body", CF(0.6 * side, 0, -1.2 + k * 0.45))
			rig:part(jn, "Cylinder", V(0.18, 2.2, 0.18), dark, CF(0.9 * side, 0.55, 0) * ANG(0, 0, -side * 1.0))
			rig:part(jn, "Cylinder", V(0.14, 2.6, 0.14), dark, CF(2.2 * side, -0.4, 0) * ANG(0, 0, side * 0.45))
		end
	end
	rig.anim = function(self, t, attack)
		local a = attack or 0
		self:set("body", CF(0, math.sin(t * 1.5) * 0.1 + a * 0.6, -a * 1.5) * ANG(-0.3 * a, 0, 0))
		for side = -1, 1, 2 do
			for k = 1, 4 do
				local w = math.sin(t * 6 + k * 1.3 + side) * 0.12 + (if k == 1 then -a * 0.8 * side else 0)
				self:set("leg" .. side .. k, ANG(0, 0, w))
			end
		end
	end
	return rig
end

----------------------------------------------------------------------
-- Dragon (our own design: ember scales, gold belly, bat wings, spiked tail)
----------------------------------------------------------------------
function Models.dragon(parent)
	local rig = Rig.new("Dragon", parent)
	local scales, belly, horn = C("#b3342a"), C("#e8b04a"), C("#f3e6c8")
	local wingC = C("#7a1c1c")
	local mat = { Material = Enum.Material.Slate }
	rig:joint("body", "root", CFrame.identity)
	rig:part("body", "Ball", V(3.6, 3.2, 8.0), scales, CF(0, 0, 0), mat)
	rig:part("body", "Ball", V(3.0, 2.4, 7.2), belly, CF(0, -0.6, -0.2))
	for k = -3, 3 do
		rig:part("body", "Wedge", V(0.3, 0.9, 1.0), horn, CF(0, 1.65, k * 1.0))
	end
	-- neck and head
	local prev = "body"
	for k = 1, 5 do
		local jn = "neck" .. k
		rig:joint(jn, prev, CF(0, if k == 1 then 0.8 else 0.25, if k == 1 then -3.6 else -1.1))
		local r = 1.5 - k * 0.12
		rig:part(jn, "Ball", V(r * 2, r * 2, 1.8), scales, CF(0, 0, -0.4), mat)
		rig:part(jn, "Wedge", V(0.25, 0.7, 0.6), horn, CF(0, r, -0.4))
		prev = jn
	end
	rig:joint("head", prev, CF(0, 0.2, -1.4))
	rig:part("head", "Ball", V(2.2, 1.6, 2.4), scales, CF(0, 0.1, -0.4), mat)
	rig:part("head", "Ball", V(1.6, 0.9, 2.6), scales, CF(0, -0.05, -1.8), mat)
	for _, s in { -1, 1 } do
		rig:part("head", "Ball", V(0.4, 0.35, 0.3), C("#ffd23a"), CF(0.7 * s, 0.45, -1.15), NEON)
		rig:part("head", "Cylinder", V(0.3, 2.2, 0.3), horn, CF(0.6 * s, 1.0, 0.6) * ANG(-1.0, 0, 0.3 * s))
		rig:part("head", "Ball", V(0.15, 0.15, 0.15), C("#2a0a08"), CF(0.3 * s, 0.15, -3.05))
	end
	rig:joint("jaw", "head", CF(0, -0.5, -0.5))
	rig:part("jaw", "Ball", V(1.4, 0.5, 2.6), belly, CF(0, -0.1, -1.3))
	local mouth = rig:part("head", "Ball", V(0.4, 0.4, 0.4), C("#ff7a1a"), CF(0, -0.35, -3.0), { Transparency = 1 })
	mouth:SetAttribute("keepT", true)
	rig.mouth = mouth
	-- wings: arm bone, three finger spars and membrane wedges
	for _, s in { -1, 1 } do
		local jn = if s < 0 then "wingL" else "wingR"
		local tip = jn .. "tip"
		rig:joint(jn, "body", CF(1.4 * s, 1.2, -1.6))
		rig:part(jn, "Cylinder", V(0.4, 6, 0.4), horn, CF(3 * s, 0, 0) * ANG(0, 0, math.pi / 2))
		rig:part(jn, "Wedge", V(0.12, 4.5, 6), wingC, CF(3 * s, 0, 2.3) * ANG(0, 0, math.pi / 2 * s) * ANG(0, 0, 0), { Transparency = 0.05 })
		rig:joint(tip, jn, CF(6 * s, 0, 0))
		rig:part(tip, "Cylinder", V(0.25, 6.5, 0.25), horn, CF(2.6 * s, 0, 1.6) * ANG(0, -0.55 * s, math.pi / 2))
		rig:part(tip, "Cylinder", V(0.2, 6.0, 0.2), horn, CF(1.4 * s, 0, 2.8) * ANG(0, -1.1 * s, math.pi / 2))
		rig:part(tip, "Wedge", V(0.12, 5.4, 6.2), wingC, CF(2.4 * s, 0, 2.6) * ANG(0, 0, math.pi / 2 * s), { Transparency = 0.05 })
	end
	-- tail
	prev = "body"
	for k = 1, 9 do
		local jn = "tail" .. k
		rig:joint(jn, prev, CF(0, 0, if k == 1 then 3.6 else 1.3))
		local r = 1.4 * (1 - k / 10)
		rig:part(jn, "Ball", V(r * 2, r * 1.8, 1.8), scales, CF(0, 0, 0.5), mat)
		rig:part(jn, "Wedge", V(0.2, 0.6 * (1 - k / 12), 0.6), horn, CF(0, r * 0.9, 0.5))
		prev = jn
	end
	rig:part(prev, "Wedge", V(0.2, 1.4, 1.6), horn, CF(0, 0, 1.6))
	-- legs tucked under
	for _, p in { V(-1.2, -1.4, -2), V(1.2, -1.4, -2), V(-1.2, -1.4, 2), V(1.2, -1.4, 2) } do
		rig:part("body", "Cylinder", V(0.6, 1.8, 0.6), scales, CF(p) * ANG(0.9, 0, 0), mat)
	end
	rig.anim = function(self, t, breath)
		local flap = math.sin(t * 3.2)
		self:set("wingL", ANG(0, 0, -(flap * 0.6 + 0.1)))
		self:set("wingR", ANG(0, 0, flap * 0.6 + 0.1))
		self:set("wingLtip", ANG(0, 0, -math.sin(t * 3.2 - 0.8) * 0.4))
		self:set("wingRtip", ANG(0, 0, math.sin(t * 3.2 - 0.8) * 0.4))
		self:set("body", CF(0, -flap * 0.6, 0))
		for k = 1, 5 do
			self:set("neck" .. k, ANG(0.06 + math.sin(t * 1.5 + k * 0.5) * 0.04, math.sin(t * 0.7 + k * 0.4) * 0.05, 0))
		end
		for k = 1, 9 do
			self:set("tail" .. k, ANG(-0.03, math.sin(t * 2 - k * 0.6) * 0.1, 0))
		end
		local b = breath or 0
		self:set("jaw", ANG(b * 0.6, 0, 0))
		self:set("head", ANG(-b * 0.35, 0, 0))
	end
	return rig
end

return Models
