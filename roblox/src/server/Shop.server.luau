--!strict
-- The festival shop: game passes for looks (Golden Dice, Sparkle Trail, Festival VIP) and a
-- Lantern Show product that lights up the sky for everyone. Nothing here changes the race.
-- Owned passes become attributes on the Player, which every screen reads.

local Players = game:GetService("Players")
local MarketplaceService = game:GetService("MarketplaceService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("RMW"):WaitForChild("Config"))

local folder = Instance.new("Folder")
folder.Name = "RMWShop"
local showEv = Instance.new("RemoteEvent")
showEv.Name = "Show"
showEv.Parent = folder
folder.Parent = ReplicatedStorage

local passById: { [number]: any } = {}
local productById: { [number]: any } = {}
for _, it in Config.SHOP do
	if it.id ~= 0 then
		if it.kind == "pass" then
			passById[it.id] = it
		else
			productById[it.id] = it
		end
	end
end

local function checkPasses(player: Player)
	for id, it in passById do
		local ok, owns = pcall(MarketplaceService.UserOwnsGamePassAsync, MarketplaceService, player.UserId, id)
		if ok and owns then
			player:SetAttribute(it.key, true)
		end
	end
end

Players.PlayerAdded:Connect(checkPasses)
for _, player in Players:GetPlayers() do
	task.spawn(checkPasses, player)
end

MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player: Player, passId: number, bought: boolean)
	local it = passById[passId]
	if bought and it then
		player:SetAttribute(it.key, true)
		showEv:FireAllClients("thanks", player.DisplayName, it.key)
	end
end)

-- one show per purchase, even if Roblox asks again about the same receipt
local granted: { [string]: boolean } = {}
MarketplaceService.ProcessReceipt = function(receipt)
	local it = productById[receipt.ProductId]
	if not it then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if not granted[receipt.PurchaseId] then
		local player = Players:GetPlayerByUserId(receipt.PlayerId)
		if not player then
			return Enum.ProductPurchaseDecision.NotProcessedYet
		end
		granted[receipt.PurchaseId] = true
		showEv:FireAllClients(it.key, player.DisplayName)
	end
	return Enum.ProductPurchaseDecision.PurchaseGranted
end
