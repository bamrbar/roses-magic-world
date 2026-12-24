--!strict
-- Painted festival pictures as camera-facing billboards (the Roblox twin of web/src/art.js).
-- A sprite is an invisible anchored part at the feet, with a BillboardGui sized in studs
-- and shifted up so the bottom of the picture stands on the ground.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Art = require(ReplicatedStorage:WaitForChild("RMW"):WaitForChild("Art"))

local Paint = {}

export type Sprite = {
	part: BasePart,
	gui: BillboardGui,
	img: ImageLabel,
	name: string,
	h: number,
	foot: number, -- share of the picture below the feet
	flip: boolean,
	stretch: number,
}

local folder: Instance? = nil

function Paint.has(name: string): boolean
	return Art[name] ~= nil
end

local function layout(s: Sprite)
	local a = Art[s.name]
	if not a then
		return
	end
	local h = s.h * s.stretch
	local w = s.h * a.w / a.h / math.sqrt(s.stretch)
	s.gui.Size = UDim2.new(w, 0, h, 0)
	s.gui.StudsOffsetWorldSpace = Vector3.new(0, h * (0.5 - s.foot), 0)
	s.img.Image = a.id
	-- a negative rectangle width mirrors the picture
	s.img.ImageRectOffset = if s.flip then Vector2.new(a.w, 0) else Vector2.zero
	s.img.ImageRectSize = if s.flip then Vector2.new(-a.w, a.h) else Vector2.new(a.w, a.h)
end

-- name: an Art key; h: height in studs; foot: share of the canvas below the feet (0 = bottom edge)
function Paint.new(name: string, h: number, foot: number?, parent: Instance?): Sprite?
	if not Art[name] then
		return nil
	end
	if not folder then
		local f = Instance.new("Folder")
		f.Name = "PaintedArt"
		f.Parent = workspace
		folder = f
	end
	local part = Instance.new("Part")
	part.Name = name
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.Transparency = 1
	part.Size = Vector3.new(0.2, 0.2, 0.2)
	local gui = Instance.new("BillboardGui")
	gui.LightInfluence = 0.35
	gui.Brightness = 1.15
	gui.MaxDistance = 1200
	gui.ResetOnSpawn = false
	gui.Adornee = part
	gui.Parent = part
	local img = Instance.new("ImageLabel")
	img.BackgroundTransparency = 1
	img.Size = UDim2.fromScale(1, 1)
	img.ScaleType = Enum.ScaleType.Stretch
	img.Parent = gui
	local s: Sprite = { part = part, gui = gui, img = img, name = name, h = h, foot = foot or 0.02, flip = false, stretch = 1 }
	layout(s)
	part.Parent = parent or folder
	return s
end

function Paint.set(s: Sprite, name: string?, flip: boolean?, stretch: number?)
	local n = name or s.name
	local f = if flip == nil then s.flip else flip
	local k = stretch or s.stretch
	if n == s.name and f == s.flip and math.abs(k - s.stretch) < 0.002 then
		return
	end
	if not Art[n] then
		return
	end
	s.name, s.flip, s.stretch = n, f, k
	layout(s)
end

function Paint.place(s: Sprite, pos: Vector3)
	s.part.CFrame = CFrame.new(pos)
end

function Paint.show(s: Sprite, on: boolean)
	s.gui.Enabled = on
end

return Paint
