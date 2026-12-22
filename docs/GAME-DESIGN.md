# Rose's Magic World: game design and rules

This is the shared rule book for every version of the game (web/iPhone in `web/`, Roblox in `roblox/`).
All numbers live in [`shared/game-data.json`](../shared/game-data.json). If a number here and the JSON
disagree, the JSON wins, and this page should be fixed.

## The pitch

2 to 4 young wizards (any mix of people and bots) race along a winding 100-tile road across a magic
island to reach **Rose's Castle** at Tile 100. Roll the die, grab items from Mystery Chests, fight
wild animals with swords, throw potions at rivals, and decide at each signpost whether to stay on the
safe Main Road or gamble on a Shortcut.

### What makes it ours (not a Ludo copy)

The dice racing idea is shared with many classic games, but the board and art are our own:

- **One shared winding road**, not a cross-shaped board with home columns and four corner yards.
- **Hex stepping-stone tiles** on a 3D island, with rivers, a marsh, a jungle and a castle.
- **Each player has one wizard**, not four tokens; there is no "roll a 6 to leave home".
- **Forks, items, animals, duels, portals and weather** carry most of the strategy.
- Colours are rose, teal, sunny gold and violet; no red/green/yellow/blue quarters.

## The board

- Main Road: Tile 0 (start gate) to Tile 100 (Rose's Castle).
- **Safe Checkpoints** (glowing crystals) on tiles 10, 20, 30, 40, 50, 60, 70, 80, 90.
  Nobody can be targeted, duelled, trapped or hurt by animals while standing on a checkpoint, the
  start or the finish.
- **Forks** (signposts). When you reach a fork you choose **Main Road** or **Shortcut**:

| Fork | Name | Leaves at | Rejoins at | Steps saved | Danger |
|---|---|---|---|---|---|
| A | Rope Bridge | 7 | 17 | 5 | Shadow Ghoul (2 swords), skips checkpoint 10 |
| B | Misty Marsh | 38 | 52 | 7 | Fire Dragon (4 swords), portal, wandering Swamp Troll, skips checkpoints 40 and 50 |
| C | Hydra Pass | 74 | 87 | 7 | Bramble Goblin (1) then Crystal Hydra (5), skips checkpoint 80 |

  Skipping a checkpoint matters: if you get knocked back, you go back to the **nearest checkpoint
  behind you**, and on a shortcut that is the one before the fork.
- **Rivers**: tiles 26 to 33 and 59 to 66, plus the whole Misty Marsh shortcut.
- Tile types: plain, Mystery Chest, Item tile, Animal hazard, Portal, Fork, Checkpoint.

## A turn

1. **Skip check**: if you are burned, asleep, sneezing or tripped, you lose this turn (the counter
   goes down by one).
2. **Before rolling** you may use **one** of Wings, Magic Boots or a Hidden Trap.
   Potions, Canes and Crown Shields don't count toward that limit and can be used **any time**,
   including during a rival's turn (while they are deciding to roll).
3. **Roll** a six-sided die. The roll is changed by, in order:
   Magic Boots (x2 to x5), being slowed by wildlife (halved, rounded up), rainstorm (-1),
   river fog if you stand on a river tile (-1). You always move at least 1.
4. **Move** step by step. At a fork, choose the road. Reaching or passing Tile 100 finishes (no exact roll needed).
5. **Resolve** the tile you stop on, in this order: hidden trap, wandering animal, the tile itself
   (chest, item, hazard, portal), then a duel if a rival is standing there.
6. After every player has had a turn, the **round ends**: wandering animals move one tile,
   cleared animals may return, and the weather may change.

First player to reach Tile 100 wins. The others keep racing for 2nd, 3rd and 4th place.
The race ends when only one wizard is left on the road (they come last), or when only bots are
left (they are ranked by how far along they are).

## Items

You carry up to **6 items** plus up to **9 swords** (swords are counted separately). Items come
from Mystery Chests (random) and Item tiles (fixed type, random tier). Tiers go 1 to 5; higher
tiers are rarer. Players in the back half of the race get +1 tier from chests (catch-up luck).

| Item | When | Effect |
|---|---|---|
| 🗡️ Sword | Automatic | Spent to beat animals (each animal needs a set number) and counted in duels |
| 🧪 Potion (Fire, Sleep, Pepper; tier 1-5) | Any time | Target any rival not on a safe tile (start or checkpoint): they lose turns equal to the tier. 🔥 Fire: just skips. 💤 Sleep: wakes early if hit by a cane or a duel. 🌶️ Pepper: also can't use items while sneezing |
| 🪽 Wings (tier 1-5) | Before rolling | Fly forward to the 1st to 5th Safe Checkpoint ahead on the road. Replaces your roll. Never flies past checkpoint 90 |
| 🦯 Cane (tier 1-5) | Any time | Knock any rival not on a safe tile back 5 / 6 / 7 / 8 / 10 tiles |
| 👢 Magic Boots (tier 1-5) | Before rolling | Next roll is multiplied x2 / x2 / x3 / x4 / x5 |
| 👑 Crown Shield | Any time | Active for 10 steps of your own movement. Absorbs the next bad thing (potion, cane, animal, duel loss, trap, slow), then disappears. If you have one in your bag when something bad is about to hit you, you are asked if you want to raise it right then |
| 🪤 Hidden Trap | Before rolling | Placed on your tile (not a safe tile). The next rival who stops there is tripped and loses 1 turn |

Being asleep or sneezing stops you using items. Being burned or tripped does not.

## Animals

### Static hazards (always on their tile)

| Animal | Swords needed |
|---|---|
| 👺 Bramble Goblin | 1 |
| 👻 Shadow Ghoul | 2 |
| 🧌 Swamp Troll | 2 |
| 🗿 Stone Gargoyle | 3 |
| 🐉 Fire Dragon | 4 |
| 🐲 Crystal Hydra | 5 |

Stop on a hazard with enough swords: you spend that many and win. Without enough: your Crown
Shield takes the hit if you have one; otherwise you are knocked back to the nearest Safe Checkpoint
behind you. The animal stays for the next player.

### Wandering wildlife

- 🧌 **Wandering Swamp Troll** patrols river tiles 26 to 33; another patrols the Misty Marsh shortcut.
- 🗿 **Prowling Gargoyle** patrols river tiles 59 to 66.
- They move one tile per round, back and forth.
- If you start your turn on or next to one, you are **slowed** (roll halved, rounded up).
- If you stop on one's tile you meet it: spend **2 swords** to clear it (it returns after 3 rounds),
  or throw any potion to slip past, or you are slowed on your next turn.

## Duels

Stop on a tile where a rival stands (not a safe tile) and a **Wizard Duel** starts.
Strength = swords + the total tiers of all potions you carry (potions are not used up).
If neither wizard has any swords or potions, there is no duel and they share the tile.
Ties are broken by each player rolling the die. **Both players lose all their swords.** The loser
is knocked back to their nearest checkpoint behind them (a Crown Shield can save them).

## Portals and weather

- **Portals** (tiles 31, 51, 67, 86, 97 and B4) teleport you 3 to 10 tiles: 60% forward, 40% back.
  You then resolve the tile you land on (portals don't chain).
- **Rainstorm**: 15% chance each round, lasts 2 to 3 rounds. Everyone's roll is -1 and the island
  gets dark and misty.
- **River fog**: 20% chance each round, lasts 2 rounds. Players standing on river tiles roll -1.

## Bots

Bots use simple, readable rules so they feel fair:
- Throw the strongest potion at the leading rival in range; cane rivals who are ahead.
- Use Wings when the next checkpoint is far, Boots otherwise, and drop traps when a rival is close behind.
- Take a shortcut when they carry enough swords for its biggest animal, otherwise sometimes gamble.
- Always raise a Crown Shield when something bad is about to hit them.

## Cameras (web and iPhone)

| View | What it shows |
|---|---|
| 🧙 Follow | Close behind the current wizard's shoulder, like a third-person game. Drag to swing around (default) |
| 🧭 3D | Follows the current wizard from above and behind. Drag to orbit, pinch or scroll to zoom |
| 🎲 Board | The whole island like a board game on a table. Drag to turn it |
| 🗺️ Map | Flat top-down map with big player markers and tile numbers. Drag to pan, pinch to zoom |
| 👁️ POV | Eye level from the current wizard, looking down the road. Drag to look around |

## Versions

- **Web / iPhone** (`web/`): three.js + Vite. Installable on iPhone with Safari > Share > Add to
  Home Screen once it is hosted on an https address.
- **Roblox** (`roblox/`): separate Luau build, same rules and board data from
  `shared/game-data.json` (Rojo can sync JSON files as ModuleScripts).

## Animal scenes

Each hazard animal lives in a little scene beside its tile and attacks from there when a wizard
lands: a crocodile in a reed pond lunges out, a panther leaps from a bush, a bobcat waits by a log
in the grass, a snake rears up from a rock pile and strikes, a lion pounces from a rock ledge, and
the giant spider drops on its thread between two dead trees. When a wizard wins with swords, the
animal flinches back. Wandering crocodiles swim and the jaguar paces along their river tiles.
Hidden traps are steel jaws under leaves that snap shut.

## Online play

One computer runs the game server (`npm run online` in `web/`). It owns the real game; every
player's browser shows the same events. The host creates a room and gets a 4-letter code; friends
join with the code (or the link `?room=CODE`). Seats nobody takes become bots. If someone drops
out mid-game a bot takes over their wizard, and they get it back by rejoining with the same name.

## Decided by Bahman

- Keep playing after the winner for 2nd, 3rd and 4th place.
- No exact roll needed to land on 100.
- Online play between different computers.

## Round 3 (Dec 18, 2026)

- **Original characters** (no names or looks from any book or film):
  Rose Emberbriar the Ember Witch (fire sprite pet), Teal Stormwick the Storm Squire (jelly wisp),
  Sunny Brightmask the Sun-Mask Alchemist (sunbird), Violet Nightquill the Moon Sage (baby moon dragon).
  Each has their own hat shape and a staff.
- **Item moments:** when a potion or cane hits (or is blocked), the camera flies to the target, the
  bottle or cane flies over, a funny reaction plays (Zzz for sleep, "HOT HOT HOT!" and flames for fire,
  "Ah… ah… ACHOO!" for pepper, BONK with circling stars for the cane, a gold dome for a Crown Shield),
  a label says what happened ("Teal: asleep for 2 turns"), then the camera returns. Rules unchanged.
- **3D map:** the Map view is now a tilted 3D view of the whole island (drag to slide, zoom, turn).
- **Sky life:** a fire-breathing dragon circles the island, paper lanterns float above it. Decoration only.
- **Roblox version** in `roblox/` (see `roblox/README.md`), same rules from `shared/game-data.json`;
  no changes were made to the shared data file.
