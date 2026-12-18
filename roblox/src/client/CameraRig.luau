--!nonstrict
-- Five camera views like the web game, plus a "cinema" shot for item moments.
--   3d     : orbit around the wizard whose turn it is (drag to turn, wheel/pinch to zoom)
--   follow : behind the wizard whose turn it is, keeps up as they walk
--   board  : looking down at the tiles around the current wizard
--   map    : the whole island in 3D, drag to slide, wheel/pinch to zoom
--   pov    : through the current wizard's eyes

local UserInputService = game:GetService("UserInputService")

local CameraRig = {}
CameraRig.__index = CameraRig

local V = Vector3.new

function CameraRig.new(center: Vector3, radius: number)
	local self = setmetatable({}, CameraRig)
	self.camera = workspace.CurrentCamera
	self.camera.CameraType = Enum.CameraType.Scriptable
	self.camera.FieldOfView = 55
	self.center = center
	self.radius = radius
	self.mode = "follow"
	self.focus = center
	self.focusYaw = 0
	self.yaw = math.rad(30)
	self.pitch = math.rad(38)
	self.dist = 55
	self.mapPan = V(0, 0, 0)
	self.mapZoom = 1
	self.mapYaw = 0
	self.cinema = nil
	self.current = self.camera.CFrame
	self:bindInput()
	return self
end

function CameraRig:setMode(mode: string)
	self.mode = mode
	if mode == "map" then
		self.mapPan = V(0, 0, 0)
		self.mapZoom = 1
	end
end

function CameraRig:setFocus(pos: Vector3, yaw: number)
	self.focus = pos
	self.focusYaw = yaw
end

function CameraRig:startCinema(target: Vector3, from: Vector3)
	local dir = from - target
	dir = V(dir.X, 0, dir.Z)
	if dir.Magnitude < 1 then
		dir = V(0, 0, 1)
	end
	dir = dir.Unit
	local side = dir:Cross(V(0, 1, 0))
	local eye = target + dir * 15 + side * 9 + V(0, 10, 0)
	self.cinema = CFrame.lookAt(eye, target + V(0, 3.5, 0))
end

function CameraRig:endCinema()
	self.cinema = nil
end

function CameraRig:bindInput()
	local dragging = false
	local last = nil
	UserInputService.InputBegan:Connect(function(input, processed)
		if processed then
			return
		end
		if input.UserInputType == Enum.UserInputType.MouseButton2 or input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
			dragging = true
			last = input.Position
		end
	end)
	UserInputService.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton2 or input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
			dragging = false
		end
	end)
	UserInputService.InputChanged:Connect(function(input, processed)
		if input.UserInputType == Enum.UserInputType.MouseWheel and not processed then
			self:zoom(if input.Position.Z > 0 then 0.88 else 1.14)
		elseif dragging and last and (input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch) then
			local d = input.Position - last
			last = input.Position
			self:drag(d.X, d.Y)
		end
	end)
	UserInputService.TouchPinch:Connect(function(_, scale, _, state, processed)
		if processed or state ~= Enum.UserInputState.Change then
			return
		end
		self:zoom(1 / math.clamp(scale, 0.9, 1.1))
	end)
end

function CameraRig:zoom(k: number)
	if self.mode == "map" then
		self.mapZoom = math.clamp(self.mapZoom * k, 0.35, 1.6)
	else
		self.dist = math.clamp(self.dist * k, 14, 160)
	end
end

function CameraRig:drag(dx: number, dy: number)
	if self.mode == "map" then
		local s = self.radius * self.mapZoom / 300
		local right = V(math.cos(self.mapYaw), 0, -math.sin(self.mapYaw))
		local fwd = V(math.sin(self.mapYaw), 0, math.cos(self.mapYaw))
		self.mapPan -= right * dx * s + fwd * dy * s
	elseif self.mode == "3d" or self.mode == "board" or self.mode == "follow" then
		self.yaw -= dx * 0.008
		self.pitch = math.clamp(self.pitch + dy * 0.006, math.rad(8), math.rad(82))
	end
end

function CameraRig:wanted(): CFrame
	if self.cinema then
		return self.cinema
	end
	local f = self.focus
	if self.mode == "map" then
		local c = self.center + self.mapPan
		local d = self.radius * 1.9 * self.mapZoom
		local eye = c + V(math.sin(self.mapYaw) * d * 0.45, d * 1.1, math.cos(self.mapYaw) * d * 0.45)
		return CFrame.lookAt(eye, c)
	elseif self.mode == "board" then
		local d = self.dist * 0.9
		local eye = f + V(math.sin(self.yaw) * d * 0.25, d * 1.05, math.cos(self.yaw) * d * 0.25)
		return CFrame.lookAt(eye, f)
	elseif self.mode == "pov" then
		local look = V(math.cos(self.focusYaw), 0, math.sin(self.focusYaw))
		local eye = f + V(0, 6.2, 0) - look * 1.5
		return CFrame.lookAt(eye, eye + look * 10 - V(0, 1.6, 0))
	elseif self.mode == "follow" then
		local back = -V(math.cos(self.focusYaw), 0, math.sin(self.focusYaw))
		local d = math.clamp(self.dist * 0.45, 12, 60)
		local eye = f + back * d + V(0, d * 0.55, 0)
		return CFrame.lookAt(eye, f + V(0, 3, 0))
	end
	-- 3d orbit
	local d = self.dist
	local eye = f + V(math.sin(self.yaw) * math.cos(self.pitch) * d, math.sin(self.pitch) * d, math.cos(self.yaw) * math.cos(self.pitch) * d)
	return CFrame.lookAt(eye, f + V(0, 2, 0))
end

function CameraRig:update(dt: number)
	local want = self:wanted()
	local k = 1 - math.exp(-dt * (if self.cinema then 3.2 else 4.5))
	self.current = self.current:Lerp(want, k)
	self.camera.CameraType = Enum.CameraType.Scriptable
	self.camera.CFrame = self.current
end

return CameraRig
