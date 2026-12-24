--!strict
-- Race items bought with Robux: remembers what each player bought for the coming race and
-- puts it in their bag. Main sets the running game; the Shop script reports purchases.
-- Player attributes the shop screen reads:
--   RaceShopOpen (boolean)   race items can be bought right now
--   RaceBought   (string)    keys bought for this race, comma separated

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("RMW"):WaitForChild("Config"))

local ShopState = {}

local byKey: { [string]: any } = {}
for _, it in Config.RACE_ITEMS do
	byKey[it.key] = it
end

local current: any = nil -- the running Engine, or nil in the lobby
local waiting: { [number]: { string } } = {} -- userId -> keys bought before the race started
local bought: { [number]: { [string]: boolean } } = {} -- userId -> keys bought for this race

local function seatOf(userId: number)
	if not current then
		return nil
	end
	for _, p in current.players do
		if not p.isBot and p.userId == userId then
			return p
		end
	end
	return nil
end

local function isOpen(): boolean
	return current == nil or current.round <= Config.RACE_ITEMS_ROUNDS
end

local function publish(player: Player)
	local list = {}
	for key in bought[player.UserId] or {} do
		table.insert(list, key)
	end
	player:SetAttribute("RaceBought", table.concat(list, ","))
	player:SetAttribute("RaceShopOpen", isOpen())
end

local function publishAll()
	for _, player in Players:GetPlayers() do
		publish(player)
	end
end

local function give(p, it)
	if it.swords then
		current:giveSwords(p, it.swords, "the festival shop")
	else
		local item = current:makeItem(it.item, it.tier or 1)
		current:giveItem(p, item, "the festival shop")
	end
end

-- can this player buy this race item right now?
function ShopState.canBuy(userId: number, key: string): boolean
	return byKey[key] ~= nil and isOpen() and not (bought[userId] and bought[userId][key])
end

-- a purchase went through: put it in the bag now, or keep it for the next race start
function ShopState.grant(player: Player, key: string)
	local it = byKey[key]
	if not it then
		return
	end
	local uid = player.UserId
	bought[uid] = bought[uid] or {}
	bought[uid][key] = true
	local p = seatOf(uid)
	if p and isOpen() then
		give(p, it)
	else
		waiting[uid] = waiting[uid] or {}
		table.insert(waiting[uid], key)
	end
	publish(player)
end

-- the race begins: hand out everything bought in the lobby
function ShopState.raceStarted(engine)
	current = engine
	for uid, keys in waiting do
		local p = seatOf(uid)
		if p then
			for _, key in keys do
				give(p, byKey[key])
			end
			waiting[uid] = nil
		end
	end
	publishAll()
end

-- called when a round ends, so the shop closes after the first rounds
function ShopState.tick()
	if current and current.round == Config.RACE_ITEMS_ROUNDS + 1 then
		publishAll()
	end
end

-- the race is over: a new race means a new chance to buy one of each
function ShopState.raceEnded()
	current = nil
	bought = {}
	-- anything still waiting (bought while watching) carries to the next race
	for uid, keys in waiting do
		bought[uid] = {}
		for _, key in keys do
			bought[uid][key] = true
		end
	end
	publishAll()
end

Players.PlayerAdded:Connect(publish)
Players.PlayerRemoving:Connect(function(player)
	bought[player.UserId] = nil
	waiting[player.UserId] = nil
end)

return ShopState
