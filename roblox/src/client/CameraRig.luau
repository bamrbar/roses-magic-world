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
	-- your own adjustments for follow and pov (drag to turn, wheel/pinch to zoom)
	self.followYaw = 0
	self.followPitch = math.rad(24)
	self.followDist = 26
	self.povYaw = 0
	self.povPitch = math.rad(-12)
	self.ignore = {} -- things the follow camera may pass through (the wizards)
	self.current = self.camera.CFrame
	self:bindInput()
	return self
end

function CameraRig:setMode(mode: string)
	self.mode = mode
	if mode == "map" then
		self.mapPan = V(0, 0, 0)
		self.mapZoom = 1
	elseif mode == "pov" then
		self.povYaw = 0
		self.povPitch = math.rad(-12)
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
	elseif self.mode == "follow" then
		self.followDist = math.clamp(self.followDist * k, 10, 70)
	elseif self.mode == "pov" then
		self.camera.FieldOfView = math.clamp(self.camera.FieldOfView * k, 35, 80)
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
	elseif self.mode == "follow" then
		self.followYaw -= dx * 0.008
		self.followPitch = math.clamp(self.followPitch + dy * 0.006, math.rad(5), math.rad(75))
	elseif self.mode == "pov" then
		self.povYaw -= dx * 0.006
		self.povPitch = math.clamp(self.povPitch - dy * 0.005, math.rad(-60), math.rad(40))
	elseif self.mode == "3d" or self.mode == "board" then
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
		-- from the wizard's eyes; your own wizard is hidden in this view
		local yaw = self.focusYaw + self.povYaw
		local look = V(math.cos(yaw) * math.cos(self.povPitch), math.sin(self.povPitch), math.sin(yaw) * math.cos(self.povPitch))
		local eye = f + V(0, 7.4, 0) + V(math.cos(self.focusYaw), 0, math.sin(self.focusYaw)) * 0.6
		return CFrame.lookAt(eye, eye + look * 10)
	elseif self.mode == "follow" then
		-- behind and above the wizard; drag to swing around, wheel or pinch to come closer
		local yaw = self.focusYaw + math.pi + self.followYaw
		local d = self.followDist
		local target = f + V(0, 4.5, 0)
		local dir = V(math.cos(yaw) * math.cos(self.followPitch), math.sin(self.followPitch), math.sin(yaw) * math.cos(self.followPitch))
		-- keep trees and rocks from blocking the view
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = self.ignore
		local hit = workspace:Raycast(target, dir * d, params)
		if hit then
			d = math.max(9, (hit.Position - target).Magnitude - 1.5)
		end
		return CFrame.lookAt(target + dir * d, target)
	end
	-- 3d orbit
	local d = self.dist
	local eye = f + V(math.sin(self.yaw) * math.cos(self.pitch) * d, math.sin(self.pitch) * d, math.cos(self.yaw) * math.cos(self.pitch) * d)
	return CFrame.lookAt(eye, f + V(0, 2, 0))
end

function CameraRig:update(dt: number)
	local want = self:wanted()
	local k = 1 - math.exp(-dt * (if self.cinema then 3.2 else 4.5))
	if self.mode == "pov" and not self.cinema then
		k = 1 - math.exp(-dt * 12) -- looking around should feel direct
	end
	self.current = self.current:Lerp(want, k)
	self.camera.CameraType = Enum.CameraType.Scriptable
	self.camera.CFrame = self.current
end

return CameraRig
