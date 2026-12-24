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
	duel = 1.4,
	portal = 1.0,
	knockback = 0.9,
	spotlight = 4.2,
	fly = function(dist: number): number
		return math.min(2.0, 0.7 + dist / 40)
	end,
}

-- The shop. Everything is just for looks or fun for everyone, never an advantage in the race,
-- so races stay fair for kids. Set each id to the game pass / developer product id from the
-- Creator Dashboard (Monetization); an item with id 0 shows as "coming soon".
Config.SHOP = {
	{ key = "GoldenDice", kind = "pass", id = 0, icon = "🎲", name = "Golden Dice", price = 49, about = "Your die turns shiny gold with sparkles." },
	{ key = "SparkleTrail", kind = "pass", id = 0, icon = "🌈", name = "Sparkle Trail", price = 79, about = "Rainbow sparkles follow your magician on every hop." },
	{ key = "FestivalVIP", kind = "pass", id = 0, icon = "👑", name = "Festival VIP", price = 149, about = "A golden name with a crown and a warm lantern glow around your magician." },
	{ key = "LanternShow", kind = "product", id = 0, icon = "🏮", name = "Lantern Show", price = 25, about = "Fireworks and a sky full of lanterns for everyone in the race. Buy as often as you like." },
}

-- Seconds a player has to answer a question before the game picks for them.
Config.ANSWER_TIMEOUT = 25
Config.ROLL_TIMEOUT = 60

return Config
