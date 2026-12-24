--!nonstrict
-- The on-screen interface, built in code: lobby, player chips, roll button, bag,
-- questions, banner, log and camera buttons. Works with mouse and touch.

local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local Ui = {}

local function C(hex: string)
	return Color3.fromHex(hex)
end

local INK = C("#2a1846")
local PANEL = C("#2b1b4a")
local PINK = C("#ff5c8a")
local WHITE = Color3.new(1, 1, 1)

local function new(class: string, props: any, children: { Instance }?)
	local o = Instance.new(class)
	for k, v in props do
		if k ~= "Parent" then
			o[k] = v
		end
	end
	if children then
		for _, c in children do
			c.Parent = o
		end
	end
	if props.Parent then
		o.Parent = props.Parent
	end
	return o
end

local function corner(r: number)
	return new("UICorner", { CornerRadius = UDim.new(0, r) })
end
local function stroke(c: Color3, t: number?)
	return new("UIStroke", { Color = c, Thickness = t or 2, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
end
local function pad(n: number)
	return new("UIPadding", { PaddingLeft = UDim.new(0, n), PaddingRight = UDim.new(0, n), PaddingTop = UDim.new(0, n), PaddingBottom = UDim.new(0, n) })
end

local function text(props)
	props.BackgroundTransparency = props.BackgroundTransparency or 1
	props.Font = props.Font or Enum.Font.FredokaOne
	props.TextColor3 = props.TextColor3 or WHITE
	props.TextScaled = if props.TextScaled == nil then true else props.TextScaled
	return new("TextLabel", props)
end

local function button(props, onClick)
	props.Font = props.Font or Enum.Font.FredokaOne
	props.TextColor3 = props.TextColor3 or WHITE
	props.TextScaled = true
	props.AutoButtonColor = true
	props.BackgroundColor3 = props.BackgroundColor3 or PINK
	local b = new("TextButton", props, { corner(12), new("UITextSizeConstraint", { MaxTextSize = 28 }), pad(6) })
	if onClick then
		b.Activated:Connect(onClick)
	end
	return b
end
Ui.button = button

function Ui.new(handlers)
	local self = setmetatable({}, { __index = Ui })
	self.handlers = handlers
	local pg = Players.LocalPlayer:WaitForChild("PlayerGui")
	local gui = new("ScreenGui", {
		Name = "RMW",
		ResetOnSpawn = false,
		IgnoreGuiInset = true,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
		Parent = pg,
	})
	self.gui = gui
	self.scale = new("UIScale", { Parent = gui })
	local function rescale()
		local cam = workspace.CurrentCamera
		local v = cam.ViewportSize
		self.scale.Scale = math.clamp(math.min(v.X / 1280, v.Y / 760), 0.55, 1.25)
	end
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(rescale)
	rescale()

	-- player chips
	self.chipsRow = new("Frame", {
		Size = UDim2.new(0, 840, 0, 60),
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, -10, 0, 10), -- top right, clear of Roblox's own buttons on the left
		BackgroundTransparency = 1,
		Parent = gui,
	}, { new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 8), HorizontalAlignment = Enum.HorizontalAlignment.Right }) })
	self.chips = {}

	-- log
	self.logBox = new("Frame", {
		Size = UDim2.fromOffset(360, 170),
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, -10, 0, 80),
		BackgroundColor3 = INK,
		BackgroundTransparency = 0.35,
		Parent = gui,
	}, { corner(12), pad(8), new("UIListLayout", { Padding = UDim.new(0, 2), VerticalAlignment = Enum.VerticalAlignment.Bottom }) })
	self.logLines = {}

	-- banner
	self.banner = text({
		Size = UDim2.fromOffset(760, 70),
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.2),
		Text = "",
		TextStrokeTransparency = 0.3,
		Visible = false,
		Parent = gui,
	})

	-- die
	self.die = new("Frame", {
		Size = UDim2.fromOffset(120, 120),
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.45),
		BackgroundColor3 = C("#fff4f8"),
		Visible = false,
		Parent = gui,
	}, { corner(22), stroke(PINK, 4) })
	self.dieText = text({ Size = UDim2.fromScale(1, 1), Text = "6", TextColor3 = PINK, Parent = self.die })

	-- camera buttons
	local camBar = new("Frame", {
		Size = UDim2.fromOffset(390, 64),
		AnchorPoint = Vector2.new(0, 1),
		Position = UDim2.new(0, 10, 1, -10),
		BackgroundColor3 = INK,
		BackgroundTransparency = 0.25,
		Parent = gui,
	}, { corner(14), pad(6), new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 6) }) })
	self.camButtons = {}
	for _, m in { { "3d", "🧭 3D" }, { "follow", "🧙 Follow" }, { "board", "🎲 Board" }, { "map", "🗺️ Map" }, { "pov", "👁️ POV" } } do
		local b = button({ Size = UDim2.new(0.2, -5, 1, 0), Text = m[2], BackgroundColor3 = PANEL }, function()
			handlers.camera(m[1])
		end)
		b.Parent = camBar
		self.camButtons[m[1]] = b
	end

	-- roll + bag
	self.roll = button({
		Size = UDim2.fromOffset(220, 70),
		AnchorPoint = Vector2.new(1, 1),
		Position = UDim2.new(1, -10, 1, -10),
		Text = "🎲 Roll",
		Visible = false,
		Parent = gui,
	}, function()
		handlers.roll()
	end)
	self.bag = button({
		Size = UDim2.fromOffset(120, 70),
		AnchorPoint = Vector2.new(1, 1),
		Position = UDim2.new(1, -240, 1, -10),
		Text = "🎒 0",
		BackgroundColor3 = PANEL,
		Visible = false,
		Parent = gui,
	}, function()
		handlers.bag()
	end)
	-- sound on / off, always available
	self.mute = button({
		Size = UDim2.fromOffset(56, 56),
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, -10, 0, 258), -- under the log
		Text = "🔊",
		BackgroundColor3 = PANEL,
		Parent = gui,
	}, function()
		handlers.mute()
	end)

	-- modal
	self.modal = new("Frame", {
		Size = UDim2.fromOffset(520, 340),
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		BackgroundColor3 = PANEL,
		Visible = false,
		ZIndex = 20,
		Parent = gui,
	}, { corner(20), stroke(C("#ff9cc0"), 3), pad(16) })
	self.modalTitle = text({ Size = UDim2.new(1, 0, 0, 44), Text = "", ZIndex = 21, Parent = self.modal })
	self.modalText = text({
		Size = UDim2.new(1, 0, 0, 50),
		Position = UDim2.fromOffset(0, 48),
		Text = "",
		Font = Enum.Font.Gotham,
		TextColor3 = C("#e8dcff"),
		ZIndex = 21,
		Parent = self.modal,
	})
	self.modalList = new("ScrollingFrame", {
		Size = UDim2.new(1, 0, 1, -108),
		Position = UDim2.fromOffset(0, 106),
		BackgroundTransparency = 1,
		ScrollBarThickness = 6,
		CanvasSize = UDim2.new(),
		AutomaticCanvasSize = Enum.AutomaticSize.Y,
		ZIndex = 21,
		Parent = self.modal,
	}, { new("UIListLayout", { Padding = UDim.new(0, 8) }) })

	-- toast
	self.toastLabel = text({
		Size = UDim2.fromOffset(640, 40),
		AnchorPoint = Vector2.new(0.5, 1),
		Position = UDim2.new(0.5, 0, 1, -90),
		BackgroundTransparency = 0.2,
		BackgroundColor3 = C("#40204a"),
		Text = "",
		Visible = false,
		ZIndex = 30,
		Parent = gui,
	}, nil)
	corner(12).Parent = self.toastLabel

	-- lobby
	self.lobby = new("Frame", {
		Size = UDim2.fromOffset(560, 520),
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.52),
		BackgroundColor3 = PANEL,
		BackgroundTransparency = 0.05,
		Visible = false,
		ZIndex = 10,
		Parent = gui,
	}, { corner(24), stroke(C("#ff9cc0"), 3), pad(20) })
	text({ Size = UDim2.new(1, 0, 0, 50), Text = "🌹 Rose's Magic World", TextColor3 = C("#ffd36b"), ZIndex = 11, Parent = self.lobby })
	text({
		Size = UDim2.new(1, 0, 0, 40),
		Position = UDim2.fromOffset(0, 52),
		Text = "Roll the die, grab magic items, outsmart magic creatures and race to Rose's Castle!",
		Font = Enum.Font.Gotham,
		TextColor3 = C("#e8dcff"),
		ZIndex = 11,
		Parent = self.lobby,
	})
	local countRow = new("Frame", {
		Size = UDim2.new(1, 0, 0, 46),
		Position = UDim2.fromOffset(0, 100),
		BackgroundTransparency = 1,
		ZIndex = 11,
		Parent = self.lobby,
	}, { new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 8), HorizontalAlignment = Enum.HorizontalAlignment.Right }) })
	text({ Size = UDim2.new(0, 180, 1, 0), Text = "Magicians in the race", TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 11, Parent = countRow })
	self.countButtons = {}
	for n = 2, 4 do
		self.countButtons[n] = button({ Size = UDim2.fromOffset(56, 46), Text = tostring(n), BackgroundColor3 = INK, ZIndex = 11, Parent = countRow }, function()
			handlers.count(n)
		end)
	end
	self.seatRows = {}
	for i = 1, 4 do
		local row = new("Frame", {
			Size = UDim2.new(1, 0, 0, 52),
			Position = UDim2.fromOffset(0, 150 + (i - 1) * 60),
			BackgroundColor3 = INK,
			ZIndex = 11,
			Parent = self.lobby,
		}, { corner(14), pad(8) })
		local dot = new("Frame", { Size = UDim2.fromOffset(34, 34), BackgroundColor3 = WHITE, ZIndex = 12, Parent = row }, { corner(17) })
		local name = text({ Size = UDim2.new(0.62, -44, 1, 0), Position = UDim2.fromOffset(44, 0), Text = "", TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 12, Parent = row })
		local who = text({ Size = UDim2.new(0.38, 0, 1, 0), Position = UDim2.fromScale(0.62, 0), Text = "", TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C("#ffd36b"), ZIndex = 12, Parent = row })
		self.seatRows[i] = { row = row, dot = dot, name = name, who = who }
	end
	self.startBtn = button({
		Size = UDim2.new(0.62, 0, 0, 60),
		Position = UDim2.new(0, 0, 1, -60),
		Text = "Start the race ✨",
		ZIndex = 11,
		Parent = self.lobby,
	}, function()
		handlers.start()
	end)
	self.seatBtn = button({
		Size = UDim2.new(0.36, 0, 0, 60),
		Position = UDim2.new(0.64, 0, 1, -60),
		Text = "Watch",
		BackgroundColor3 = INK,
		ZIndex = 11,
		Parent = self.lobby,
	}, function()
		handlers.toggleSeat()
	end)

	return self
end

----------------------------------------------------------------------
function Ui:showLobby(state, mySeat)
	self.lobby.Visible = true
	for n = 2, 4 do
		self.countButtons[n].BackgroundColor3 = if state.count == n then PINK else INK
	end
	for i = 1, 4 do
		local s = state.seats[i]
		local r = self.seatRows[i]
		r.row.Visible = i <= state.count
		r.dot.BackgroundColor3 = C(s.color)
		r.name.Text = `{s.character} · {s.title}`
		r.who.Text = if s.human then `😀 {s.name}` else "🤖 Bot"
	end
	self.startBtn.Visible = mySeat ~= nil
	self.seatBtn.Text = if mySeat then "Just watch" else "Join the race"
end

function Ui:hideLobby()
	self.lobby.Visible = false
end

function Ui:setChips(snapshot, chars)
	for i, p in snapshot.players do
		local chip = self.chips[i]
		if not chip then
			local f = new("Frame", { Size = UDim2.fromOffset(200, 56), BackgroundColor3 = INK, BackgroundTransparency = 0.15, Parent = self.chipsRow }, { corner(14), pad(6) })
			local st = stroke(WHITE, 0)
			st.Parent = f
			local dot = new("Frame", { Size = UDim2.fromOffset(40, 40), BackgroundColor3 = C(p.color), Parent = f }, { corner(20) })
			local face = text({ Size = UDim2.fromScale(1, 1), Text = "🧙", Parent = dot })
			local name = text({ Size = UDim2.new(1, -48, 0.5, 0), Position = UDim2.fromOffset(48, 0), TextXAlignment = Enum.TextXAlignment.Left, Text = "", Parent = f })
			local info = text({ Size = UDim2.new(1, -48, 0.5, 0), Position = UDim2.new(0, 48, 0.5, 0), TextXAlignment = Enum.TextXAlignment.Left, Text = "", Font = Enum.Font.GothamBold, TextColor3 = C("#e8dcff"), Parent = f })
			chip = { frame = f, stroke = st, name = name, info = info, face = face }
			self.chips[i] = chip
		end
		local turn = snapshot.turn == i and not snapshot.over
		chip.stroke.Thickness = if turn then 3 else 0
		chip.stroke.Color = C(p.color)
		chip.name.Text = p.name .. (if p.isBot then " 🤖" else "")
		local status = ""
		if p.finished then
			status = ` 🏰{p.place}`
		elseif p.status then
			status = ` {({ asleep = "💤", burned = "🔥", sneezing = "🌶️", tripped = "🪤" })[p.status.type] or "😵"}{p.status.turns}`
		end
		if p.shieldSteps > 0 then
			status ..= " 👑"
		end
		chip.info.Text = `📍{chars and chars(p.node) or p.node}  🗡️{p.swords}  🎒{#p.items}{status}`
	end
	for i = #snapshot.players + 1, #self.chips do
		self.chips[i].frame:Destroy()
		self.chips[i] = nil
	end
end

function Ui:log(msg: string, tone: string?)
	local color = if tone == "good" then C("#9dffb0") elseif tone == "bad" then C("#ffb0b0") else C("#f2eaff")
	local l = text({
		Size = UDim2.new(1, 0, 0, 22),
		Text = msg,
		TextScaled = false,
		TextSize = 16,
		TextWrapped = true,
		AutomaticSize = Enum.AutomaticSize.Y,
		Font = Enum.Font.GothamMedium,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextColor3 = color,
		Parent = self.logBox,
	})
	table.insert(self.logLines, l)
	while #self.logLines > 6 do
		table.remove(self.logLines, 1):Destroy()
	end
end

function Ui:showBanner(msg: string, seconds: number?)
	self.banner.Text = msg
	self.banner.Visible = true
	self.banner.TextTransparency = 0
	self.banner.Size = UDim2.fromOffset(500, 50)
	TweenService:Create(self.banner, TweenInfo.new(0.35, Enum.EasingStyle.Back), { Size = UDim2.fromOffset(760, 70) }):Play()
	local token = {}
	self.bannerToken = token
	task.delay(seconds or 2.2, function()
		if self.bannerToken == token then
			TweenService:Create(self.banner, TweenInfo.new(0.4), { TextTransparency = 1 }):Play()
		end
	end)
end

function Ui:showDie(face: number, duration: number)
	self.die.Visible = true
	local t0 = os.clock()
	task.spawn(function()
		while os.clock() - t0 < duration * 0.6 do
			self.dieText.Text = tostring(math.random(1, 6))
			self.die.Rotation = math.random(-25, 25)
			task.wait(0.06)
		end
		self.dieText.Text = tostring(face)
		self.die.Rotation = 0
		self.die.Size = UDim2.fromOffset(90, 90)
		TweenService:Create(self.die, TweenInfo.new(0.3, Enum.EasingStyle.Back), { Size = UDim2.fromOffset(130, 130) }):Play()
		task.wait(duration * 0.4 + 0.6)
		self.die.Visible = false
	end)
end

function Ui:toast(msg: string)
	self.toastLabel.Text = msg
	self.toastLabel.Visible = true
	local token = {}
	self.toastToken = token
	task.delay(4, function()
		if self.toastToken == token then
			self.toastLabel.Visible = false
		end
	end)
end

-- options: { {id, label, disabled?, note?, about?} }, onPick(id)
function Ui:ask(title: string, body: string, options, onPick, cancelLabel: string?)
	self.modal.Visible = true
	self.modalTitle.Text = title
	self.modalText.Text = body
	for _, c in self.modalList:GetChildren() do
		if c:IsA("GuiButton") then
			c:Destroy()
		end
	end
	for k, o in options do
		local b = button({
			Size = UDim2.new(1, -8, 0, if o.about then 78 else 52),
			Text = if o.about then "" else o.label,
			LayoutOrder = k,
			BackgroundColor3 = if o.disabled then C("#4a3a5a") else PINK,
			ZIndex = 22,
			Parent = self.modalList,
		}, function()
			if o.disabled then
				if o.note then
					self:toast(o.note)
				end
				return
			end
			self.modal.Visible = false
			onPick(o.id)
		end)
		b.TextTransparency = if o.disabled then 0.4 else 0
		if o.about then
			-- what the item does, always shown under its name (phones have no hover);
			-- pointing at it with a mouse also shows it up top
			local fade = if o.disabled then 0.4 else 0
			text({ Size = UDim2.new(1, -8, 0, 30), Position = UDim2.fromOffset(4, 0), Text = o.label, TextXAlignment = Enum.TextXAlignment.Left, TextTransparency = fade, ZIndex = 23, Parent = b })
			local about = text({
				Size = UDim2.new(1, -8, 0, 32),
				Position = UDim2.fromOffset(4, 32),
				Text = o.about,
				Font = Enum.Font.GothamMedium,
				TextColor3 = C("#fff0f6"),
				TextXAlignment = Enum.TextXAlignment.Left,
				TextYAlignment = Enum.TextYAlignment.Top,
				TextTransparency = fade,
				ZIndex = 23,
				Parent = b,
			})
			new("UITextSizeConstraint", { MaxTextSize = 15 }).Parent = about
			b.MouseEnter:Connect(function()
				self.modalText.Text = `{o.label}: {o.about}`
			end)
			b.MouseLeave:Connect(function()
				self.modalText.Text = body
			end)
		end
	end
	if cancelLabel then
		button({ Size = UDim2.new(1, -8, 0, 46), Text = cancelLabel, LayoutOrder = 99, BackgroundColor3 = INK, ZIndex = 22, Parent = self.modalList }, function()
			self.modal.Visible = false
		end)
	end
end

function Ui:closeModal()
	self.modal.Visible = false
end

function Ui:setCamera(mode: string)
	for k, b in self.camButtons do
		b.BackgroundColor3 = if k == mode then PINK else PANEL
	end
end

function Ui:setRoll(visible: boolean, label: string?)
	self.roll.Visible = visible
	if label then
		self.roll.Text = label
	end
end

function Ui:setMuted(m: boolean)
	self.mute.Text = if m then "🔇" else "🔊"
end

function Ui:setBag(visible: boolean, count: number)
	self.bag.Visible = visible
	self.bag.Text = `🎒 {count}`
end

function Ui:gameOver(standings, onAgain)
	local opts = {}
	local medals = { "🥇", "🥈", "🥉", "4️⃣" }
	local lines = {}
	for k, p in standings do
		table.insert(lines, `{medals[k] or k} {p.name}`)
	end
	self:ask("🏰 Race over!", table.concat(lines, "    "), {
		{ id = "ok", label = "Back to the lobby" },
	}, onAgain)
	local _ = opts
end

return Ui
