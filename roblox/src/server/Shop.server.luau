--!strict
-- The festival shop. Every item is a developer product:
--   looks (Golden Dice, Sparkle Trail, Festival VIP) are saved per player and bought once;
--   the Lantern Show lights up the sky for everyone and can be bought again;
--   race items go into the buyer's bag, one of each per race (see ShopState).
-- Owned looks become attributes on the Player, which every screen reads.

local Players = game:GetService("Players")
local MarketplaceService = game:GetService("MarketplaceService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")

local Config = require(ReplicatedStorage:WaitForChild("RMW"):WaitForChild("Config"))
local ShopState = require(script.Parent:WaitForChild("ShopState"))

local folder = Instance.new("Folder")
folder.Name = "RMWShop"
local showEv = Instance.new("RemoteEvent")
showEv.Name = "Show"
showEv.Parent = folder
-- the client asks before prompting a race item, so nobody pays for one they can't get
local canBuyFn = Instance.new("RemoteFunction")
canBuyFn.Name = "CanBuy"
canBuyFn.Parent = folder
folder.Parent = ReplicatedStorage

local byId: { [number]: any } = {}
for _, it in Config.SHOP do
	if it.id ~= 0 then
		byId[it.id] = it
	end
end
for _, it in Config.RACE_ITEMS do
	if it.id ~= 0 then
		byId[it.id] = it
	end
end

-- saved looks: key "u_<userId>" -> { GoldenDice = true, ... }
local ok, store = pcall(DataStoreService.GetDataStore, DataStoreService, "RMWLooks")
local looks: DataStore? = if ok then store else nil

local function applyLooks(player: Player, owned: { [string]: boolean })
	for key, has in owned do
		if has then
			player:SetAttribute(key, true)
		end
	end
end

local function loadLooks(player: Player)
	if not looks then
		return
	end
	for attempt = 1, 3 do
		local got, data = pcall(function()
			return (looks :: DataStore):GetAsync("u_" .. player.UserId)
		end)
		if got then
			if type(data) == "table" then
				applyLooks(player, data)
			end
			return
		end
		task.wait(attempt * 2)
	end
end

Players.PlayerAdded:Connect(loadLooks)
for _, player in Players:GetPlayers() do
	task.spawn(loadLooks, player)
end

local function saveLook(userId: number, key: string): boolean
	if not looks then
		return false
	end
	local saved = pcall(function()
		(looks :: DataStore):UpdateAsync("u_" .. userId, function(old)
			local t = if type(old) == "table" then old else {}
			t[key] = true
			return t
		end)
	end)
	return saved
end

canBuyFn.OnServerInvoke = function(player: Player, key: unknown): boolean
	if type(key) ~= "string" then
		return false
	end
	for _, it in Config.SHOP do
		if it.key == key then
			return not (it.kind == "forever" and player:GetAttribute(key) == true)
		end
	end
	return ShopState.canBuy(player.UserId, key)
end

-- one grant per purchase, even if Roblox asks again about the same receipt
local granted: { [string]: boolean } = {}
MarketplaceService.ProcessReceipt = function(receipt)
	local it = byId[receipt.ProductId]
	if not it then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if granted[receipt.PurchaseId] then
		return Enum.ProductPurchaseDecision.PurchaseGranted
	end
	local player = Players:GetPlayerByUserId(receipt.PlayerId)
	if it.kind == "forever" then
		-- save first: Roblox asks again later if the save fails, so the look is never lost
		if not saveLook(receipt.PlayerId, it.key) then
			return Enum.ProductPurchaseDecision.NotProcessedYet
		end
		granted[receipt.PurchaseId] = true
		if player then
			player:SetAttribute(it.key, true)
			showEv:FireAllClients("thanks", player.DisplayName, it.key)
		end
		return Enum.ProductPurchaseDecision.PurchaseGranted
	end
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	granted[receipt.PurchaseId] = true
	if it.key == "LanternShow" then
		showEv:FireAllClients(it.key, player.DisplayName)
	else
		ShopState.grant(player, it.key)
		showEv:FireClient(player, "race", player.DisplayName, it.key)
	end
	return Enum.ProductPurchaseDecision.PurchaseGranted
end
