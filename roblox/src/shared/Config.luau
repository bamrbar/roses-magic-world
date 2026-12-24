--!strict
-- Things both the server and the players' screens need: world scale, the four
-- original wizard characters, and how long each animation takes on screen.

local Config = {}

-- The shared layout is in metres; one tile gap is 2.6. Roblox studs are smaller,
-- so everything on the board is scaled up by this much.
Config.SCALE = 4
Config.GROUND_Y = 2 -- top of the island grass
Config.TILE_Y = Config.GROUND_Y + 0.9 -- top face of a tile

-- Our own wizard-school characters (original names and designs).
Config.CHARACTERS = {
	{
		key = "rose",
		name = "Rose Emberbriar",
		short = "Rose",
		title = "Ember Witch",
		robe = Color3.fromHex("#d8346a"),
		trim = Color3.fromHex("#ffd36b"),
		hat = "wide",
		hair = Color3.fromHex("#8a2d1c"),
		skin = Color3.fromHex("#f2c7a5"),
		familiar = "ember",
		color = "#ff5c8a",
	},
	{
		key = "teal",
		name = "Teal Stormwick",
		short = "Teal",
		title = "Storm Squire",
		robe = Color3.fromHex("#1f9e94"),
		trim = Color3.fromHex("#cfe8ff"),
		hat = "tall",
		hair = Color3.fromHex("#1d1d28"),
		skin = Color3.fromHex("#c99474"),
		familiar = "wisp",
		color = "#2ec4b6",
	},
	{
		key = "sunny",
		name = "Sunny Brightmask",
		short = "Sunny",
		title = "Sun-Mask Alchemist",
		robe = Color3.fromHex("#e0a422"),
		trim = Color3.fromHex("#7a3b10"),
		hat = "crooked",
		hair = Color3.fromHex("#f4e3b0"),
		skin = Color3.fromHex("#8d5a3b"),
		familiar = "sunbird",
		color = "#ffbf3c",
	},
	{
		key = "violet",
		name = "Violet Nightquill",
		short = "Violet",
		title = "Moon Sage",
		robe = Color3.fromHex("#6a3fd0"),
		trim = Color3.fromHex("#c8d4ff"),
		hat = "tall",
		hair = Color3.fromHex("#e8e8f0"),
		skin = Color3.fromHex("#e8bfa0"),
		familiar = "moondrake",
		color = "#9b6cff",
	},
}

-- Seconds each animation takes on screen, so the server waits for players to see it.
Config.TIMING = {
	roll = 1.2,
	hop = 0.3,
	duel = 2.6, -- the finish: the spell ball hits the loser
	duelTap = 3.5, -- tapping time to power up a duel spell
	portal = 1.0,
	knockback = 0.9,
	spotlight = 4.2,
	fly = function(dist: number): number
		return math.min(2.0, 0.7 + dist / 40)
	end,
}

-- The shop. All items are developer products. "forever" items (looks) are saved per player
-- and can only be bought once; the Lantern Show can be bought again and again.
-- Each id is the developer product id from the Creator Dashboard (Monetization > Developer Products); an item with id 0 shows as "Soon".
Config.SHOP = {
	{ key = "GoldenDice", kind = "forever", id = 3751520266, icon = "🎲", name = "Golden Dice", price = 49, about = "Your die turns shiny gold with sparkles." },
	{ key = "SparkleTrail", kind = "forever", id = 3751520435, icon = "🌈", name = "Sparkle Trail", price = 79, about = "Rainbow sparkles follow your magician on every hop." },
	{ key = "FestivalVIP", kind = "forever", id = 3751520441, icon = "👑", name = "Festival VIP", price = 149, about = "A golden name with a crown and a warm lantern glow around your magician." },
	{ key = "LanternShow", kind = "product", id = 3751520448, icon = "🏮", name = "Lantern Show", price = 25, about = "Fireworks and a sky full of lanterns for everyone in the race. Buy as often as you like." },
}

-- Race items: bought at the start of a race (in the lobby or during the first rounds), at most
-- one of each per player per race, and added to the bag. Stronger items cost more.
-- item = the board item it becomes; tier = its strength (I to V); swords = sword count.
Config.RACE_ITEMS_ROUNDS = 2 -- can still be bought until the end of this round
Config.RACE_ITEMS = {
	{ key = "StartSwords", kind = "product", id = 3751520453, art = "item-sword", icon = "🗡️", name = "2 Swords", price = 15, swords = 2, about = "Start with two swords to beat the first creature." },
	{ key = "StartTrap", kind = "product", id = 3751520461, art = "item-trap", icon = "🪤", name = "Hidden Trap", price = 15, item = "trap", about = "Hide it on a tile: the next rival there misses a turn." },
	{ key = "StartPotion", kind = "product", id = 3751520469, art = "item-potion-sleep", icon = "🧪", name = "Magic Potion II", price = 25, item = "potion", tier = 2, about = "A random fire, sleep or pepper potion for any rival." },
	{ key = "StartCane", kind = "product", id = 3751520484, art = "item-cane", icon = "🦯", name = "Magic Cane II", price = 25, item = "cane", tier = 2, about = "Knock a rival back 6 tiles." },
	{ key = "StartWings", kind = "product", id = 3751520490, art = "item-wings", icon = "🪽", name = "Wings II", price = 39, item = "wings", tier = 2, about = "Fly ahead over the next stretch of road." },
	{ key = "StartBoots", kind = "product", id = 3751520498, art = "item-boots", icon = "👢", name = "Magic Boots III", price = 49, item = "boots", tier = 3, about = "Your next roll counts three times." },
	{ key = "StartShield", kind = "product", id = 3751520506, art = "item-crown-shield", icon = "👑", name = "Crown Shield", price = 59, item = "shield", about = "Nothing can hurt you for your next 10 steps." },
}

-- Seconds a player has to answer a question before the game picks for them.
Config.ANSWER_TIMEOUT = 25
Config.ROLL_TIMEOUT = 60

return Config
