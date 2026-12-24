--!strict
-- The shop screen (🛍️ button under the sound button) and the Lantern Show everyone sees.
-- Purchases are handled by ServerScriptService.RMWServer.Shop.

local Players = game:GetService("Players")
local MarketplaceService = game:GetService("MarketplaceService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Config = require(ReplicatedStorage:WaitForChild("RMW"):WaitForChild("Config"))
local Art = require(ReplicatedStorage:WaitForChild("RMW"):WaitForChild("Art"))

local Shop = {}

local C = Color3.fromHex
local V = Vector3.new

local function corner(parent: Instance, r: number)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, r)
	c.Parent = parent
end

local function label(parent: Instance, props: { [string]: any }): TextLabel
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Font = Enum.Font.FredokaOne
	t.TextColor3 = Color3.new(1, 1, 1)
	t.TextScaled = true
	for k, v in props do
		(t :: any)[k] = v
	end
	t.Parent = parent
	return t
end

-- fireworks and a rising swarm of lanterns around what the camera is looking at
local function lanternShow(_center: Vector3, _radius: number)
	local cam = workspace.CurrentCamera
	if not cam then
		return
	end
	-- a spot on the ground in front of the camera (Focus sits right at the camera here)
	local center = cam.CFrame.Position + cam.CFrame.LookVector * 60
	local radius = 50
	local folder = Instance.new("Folder")
	folder.Name = "LanternShow"
	folder.Parent = workspace
	local rng = Random.new()
	for i = 1, 36 do
		local p = Instance.new("Part")
		p.Anchored = true
		p.CanCollide = false
		p.CanQuery = false
		p.Shape = Enum.PartType.Ball
		p.Size = V(1.1, 1.5, 1.1)
		p.Material = Enum.Material.Neon
		p.Color = if i % 3 == 0 then C("#ff7a5a") else C("#ffc04a")
		local a, r = rng:NextNumber() * math.pi * 2, 20 + rng:NextNumber() * radius * 0.6
		local from = center + V(math.cos(a) * r, 2 + rng:NextNumber() * 6, math.sin(a) * r)
		p.CFrame = CFrame.new(from)
		p.Parent = folder
		TweenService:Create(p, TweenInfo.new(9 + rng:NextNumber() * 4, Enum.EasingStyle.Sine), { CFrame = CFrame.new(from + V(rng:NextNumber() * 16 - 8, 40 + rng:NextNumber() * 25, rng:NextNumber() * 16 - 8)), Transparency = 1 }):Play()
	end
	for k = 1, 8 do
		task.delay(k * 0.7, function()
			local a = rng:NextNumber() * math.pi * 2
			local spot = Instance.new("Part")
			spot.Anchored = true
			spot.CanCollide = false
			spot.Transparency = 1
			spot.Size = V(1, 1, 1)
			spot.CFrame = CFrame.new(center + V(math.cos(a) * radius * 0.4, 24 + rng:NextNumber() * 12, math.sin(a) * radius * 0.4))
			spot.Parent = folder
			local e = Instance.new("ParticleEmitter")
			e.Rate = 0
			e.Speed = NumberRange.new(30, 45)
			e.SpreadAngle = Vector2.new(180, 180)
			e.Lifetime = NumberRange.new(1.2, 1.8)
			e.Drag = 3
			e.Acceleration = V(0, -10, 0)
			e.LightEmission = 1
			e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.4), NumberSequenceKeypoint.new(1, 0) })
			local hues = { "#ff5c8a", "#ffd36b", "#7ad8ff", "#b48cff", "#7dffb0" }
			e.Color = ColorSequence.new(C(hues[1 + (k % #hues)]))
			e.Parent = spot
			e:Emit(160)
		end)
	end
	task.delay(16, function()
		folder:Destroy()
	end)
end

-- gui: the main screen (so the shop scales with the other buttons)
function Shop.init(opts: { gui: ScreenGui, center: Vector3, radius: number, banner: (string, number) -> () })
	local me = Players.LocalPlayer
	local gui = Instance.new("Folder")
	gui.Name = "Shop"

	local open = Instance.new("TextButton")
	open.Size = UDim2.fromOffset(56, 56)
	open.AnchorPoint = Vector2.new(1, 0)
	open.Position = UDim2.new(1, -10, 0, 320) -- under the sound button
	open.BackgroundColor3 = C("#2b1b4a")
	open.Text = "🛍️"
	open.TextScaled = true
	open.Font = Enum.Font.FredokaOne
	open.ZIndex = 5
	open.Parent = gui
	corner(open, 12)

	local panel = Instance.new("Frame")
	panel.Size = UDim2.fromOffset(600, 520)
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.fromScale(0.5, 0.5)
	panel.BackgroundColor3 = C("#2b1b4a")
	panel.Visible = false
	panel.ZIndex = 30
	panel.Parent = gui
	corner(panel, 20)
	local st = Instance.new("UIStroke")
	st.Color = C("#ffd36b")
	st.Thickness = 3
	st.Parent = panel
	label(panel, { Size = UDim2.new(1, -80, 0, 40), Position = UDim2.fromOffset(20, 14), Text = "🏮 Festival Shop", TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 31 })
	local close = Instance.new("TextButton")
	close.Size = UDim2.fromOffset(40, 40)
	close.Position = UDim2.new(1, -54, 0, 14)
	close.BackgroundColor3 = C("#ff5c8a")
	close.Text = "X"
	close.TextScaled = true
	close.Font = Enum.Font.FredokaOne
	close.TextColor3 = Color3.new(1, 1, 1)
	close.ZIndex = 31
	close.Parent = panel
	corner(close, 10)

	-- two tabs: race items and looks
	local note = label(panel, { Size = UDim2.new(1, -40, 0, 20), Position = UDim2.fromOffset(20, 112), Text = "", TextColor3 = C("#d8c8ff"), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 31 })
	local pages: { [string]: ScrollingFrame } = {}
	local tabs: { [string]: TextButton } = {}
	local NOTES = {
		race = "One of each per race, before the end of round " .. Config.RACE_ITEMS_ROUNDS .. ". It goes straight into your bag.",
		looks = "Just for fun: looks stay yours forever.",
	}
	local function showTab(name: string)
		for k, pg in pages do
			pg.Visible = k == name
			tabs[k].BackgroundColor3 = if k == name then C("#ff5c8a") else C("#3b2866")
		end
		note.Text = NOTES[name]
	end
	for i, t in { { "race", "⚔️ Race items" }, { "looks", "✨ Looks & fun" } } do
		local b = Instance.new("TextButton")
		b.Size = UDim2.fromOffset(200, 40)
		b.Position = UDim2.fromOffset(20 + (i - 1) * 212, 62)
		b.Text = t[2]
		b.TextScaled = true
		b.Font = Enum.Font.FredokaOne
		b.TextColor3 = Color3.new(1, 1, 1)
		b.ZIndex = 31
		b.Parent = panel
		corner(b, 12)
		tabs[t[1]] = b
		local pg = Instance.new("ScrollingFrame")
		pg.Size = UDim2.new(1, -30, 1, -152)
		pg.Position = UDim2.fromOffset(20, 140)
		pg.BackgroundTransparency = 1
		pg.BorderSizePixel = 0
		pg.ScrollBarThickness = 8
		pg.AutomaticCanvasSize = Enum.AutomaticSize.Y
		pg.CanvasSize = UDim2.new()
		pg.ZIndex = 31
		pg.Parent = panel
		local list = Instance.new("UIListLayout")
		list.Padding = UDim.new(0, 8)
		list.SortOrder = Enum.SortOrder.LayoutOrder
		list.Parent = pg
		pages[t[1]] = pg
		b.Activated:Connect(function()
			showTab(t[1])
		end)
	end

	local canBuy: RemoteFunction? = nil
	local rows: { [string]: TextButton } = {}
	local function addRow(pg: ScrollingFrame, order: number, it)
		local row = Instance.new("Frame")
		row.Size = UDim2.new(1, -14, 0, 72)
		row.LayoutOrder = order
		row.BackgroundColor3 = C("#3b2866")
		row.ZIndex = 31
		row.Parent = pg
		corner(row, 14)
		local pic = it.art and Art[it.art]
		if pic then
			-- the painted item picture (some emoji are missing on older devices)
			local img = Instance.new("ImageLabel")
			img.BackgroundTransparency = 1
			img.Size = UDim2.fromOffset(64, 64)
			img.Position = UDim2.fromOffset(4, 4)
			img.Image = pic.id
			img.ScaleType = Enum.ScaleType.Fit
			img.ZIndex = 32
			img.Parent = row
		else
			label(row, { Size = UDim2.fromOffset(56, 56), Position = UDim2.fromOffset(8, 8), Text = it.icon, ZIndex = 32 })
		end
		label(row, { Size = UDim2.new(1, -210, 0, 28), Position = UDim2.fromOffset(72, 8), Text = it.name, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 32 })
		local about = label(row, { Size = UDim2.new(1, -210, 0, 30), Position = UDim2.fromOffset(72, 36), Text = it.about, TextWrapped = true, TextColor3 = C("#e6dcff"), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 32 })
		local cap = Instance.new("UITextSizeConstraint")
		cap.MaxTextSize = 15
		cap.Parent = about
		local buy = Instance.new("TextButton")
		buy.Size = UDim2.fromOffset(118, 48)
		buy.AnchorPoint = Vector2.new(1, 0.5)
		buy.Position = UDim2.new(1, -10, 0.5, 0)
		buy.TextScaled = true
		buy.Font = Enum.Font.FredokaOne
		buy.TextColor3 = Color3.new(1, 1, 1)
		buy.ZIndex = 32
		buy.Parent = row
		corner(buy, 12)
		rows[it.key] = buy
		local busy = false
		buy.Activated:Connect(function()
			if it.id == 0 or busy or buy:GetAttribute("Off") then
				return
			end
			busy = true
			-- the server checks first, so nobody pays for something they can't get
			local okToBuy = true
			if canBuy then
				local okCall, res = pcall(function()
					return (canBuy :: RemoteFunction):InvokeServer(it.key)
				end)
				okToBuy = okCall and res == true
			end
			if okToBuy then
				MarketplaceService:PromptProductPurchase(me, it.id)
			end
			busy = false
		end)
	end
	for i, it in Config.RACE_ITEMS do
		addRow(pages.race, i, it)
	end
	for i, it in Config.SHOP do
		addRow(pages.looks, i, it)
	end
	showTab("race")

	local function setBtn(b: TextButton, text: string, color: string, off: boolean)
		b.Text = text
		b.BackgroundColor3 = C(color)
		b:SetAttribute("Off", off)
	end
	local function refresh()
		local got = {}
		for key in string.gmatch(tostring(me:GetAttribute("RaceBought") or ""), "[^,]+") do
			got[key] = true
		end
		local open_ = me:GetAttribute("RaceShopOpen") ~= false
		for _, it in Config.RACE_ITEMS do
			local b = rows[it.key]
			if it.id == 0 then
				setBtn(b, "Soon", "#5a4a7a", true)
			elseif got[it.key] then
				setBtn(b, "Got it ✓", "#2ea36b", true)
			elseif not open_ then
				setBtn(b, "Next race", "#5a4a7a", true)
			else
				setBtn(b, `R$ {it.price}`, "#ff5c8a", false)
			end
		end
		for _, it in Config.SHOP do
			local b = rows[it.key]
			if it.id == 0 then
				setBtn(b, "Soon", "#5a4a7a", true)
			elseif it.kind == "forever" and me:GetAttribute(it.key) then
				setBtn(b, "Owned ✓", "#2ea36b", true)
			else
				setBtn(b, `R$ {it.price}`, "#ff5c8a", false)
			end
		end
	end
	me.AttributeChanged:Connect(refresh)
	refresh()

	open.Activated:Connect(function()
		panel.Visible = not panel.Visible
	end)
	close.Activated:Connect(function()
		panel.Visible = false
	end)
	gui.Parent = opts.gui

	local remote = ReplicatedStorage:WaitForChild("RMWShop", 30)
	local show = remote and remote:WaitForChild("Show", 10)
	local cb = remote and remote:WaitForChild("CanBuy", 10)
	if cb and cb:IsA("RemoteFunction") then
		canBuy = cb
	end
	if show and show:IsA("RemoteEvent") then
		show.OnClientEvent:Connect(function(kind: string, who: string, what: string?)
			if kind == "LanternShow" then
				opts.banner(`🏮 {who} lit up the sky! Thank you!`, 4)
				lanternShow(opts.center, opts.radius)
			elseif kind == "race" then
				for _, it in Config.RACE_ITEMS do
					if it.key == what then
						opts.banner(`{it.icon} {it.name} is in your bag!`, 3)
					end
				end
			elseif kind == "thanks" then
				for _, it in Config.SHOP do
					if it.key == what then
						opts.banner(`{it.icon} {who} got {it.name}!`, 3)
					end
				end
			end
		end)
	end
end

-- who owns a look, by userId (bots and empty seats own nothing)
function Shop.owns(userId: number?, key: string): boolean
	if not userId then
		return false
	end
	local p = Players:GetPlayerByUserId(userId)
	return p ~= nil and p:GetAttribute(key) == true
end

return Shop
