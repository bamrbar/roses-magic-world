# Rose's Magic World: Roblox version

The same race as the web game (same board, same rules, read from `../shared/game-data.json`),
running on Roblox servers so friends can join from anywhere.

## Play it in Roblox Studio

1. Open `RosesMagicWorld.rbxlx` in Roblox Studio (double-click it, or File > Open from File).
2. Press **Play**. The lobby shows the four wizards. Empty seats are bots.
3. Press **Start the race**.

To try it with friends on one PC: Test tab > Clients and Servers > choose 2 to 4 players > Start.

To put it on Roblox: File > Publish to Roblox, then in the Creator Dashboard set the experience
to Public when you are happy with it. Up to 4 people race in each server; anyone else who joins watches.

## How to play

- **Roll** (bottom right) on your turn. Before rolling you can open the **bag** and use an item.
- Potions and canes can be thrown at a rival up to 5 / 10 tiles away. The camera flies to them,
  you see what happens (Zzz, flames, a big ACHOO, BONK!), then it comes back.
- Camera buttons (bottom left): **3D** (drag to turn, wheel or pinch to zoom), **Follow**,
  **Board** (from above), **Map** (the whole island in 3D, drag to slide), **POV** (through the wizard's eyes).

## The characters (all original)

| Seat | Wizard | Title | Pet |
|---|---|---|---|
| 1 | Rose Emberbriar | Ember Witch | fire sprite |
| 2 | Teal Stormwick | Storm Squire | jelly wisp |
| 3 | Sunny Brightmask | Sun-Mask Alchemist | sunbird |
| 4 | Violet Nightquill | Moon Sage | baby moon dragon |

A red dragon circles the island and breathes fire now and then. Hazard tiles have their animal
next to the tile (bobcat, snake, panther, lion, giant spider), which leaps at you when you land.
A crocodile and a jaguar wander along the road.

## For developers

Source files are the truth; the `.rbxlx` is built from them:

```
rokit install            # once, installs Rojo 7.8
rojo build default.project.json -o RosesMagicWorld.rbxlx
```

or `rojo serve` with the Rojo Studio plugin for live sync. Edits made only inside Studio to the
scripts are lost on the next build.

| File | Runs on | What it does |
|---|---|---|
| `src/shared/Engine.luau` | server | the rules (port of `web/src/engine.js` and `bot.js`) |
| `src/shared/Layout.luau` | both | tile positions from the shared data (port of `web/src/layout.js`) |
| `src/shared/Config.luau` | both | world scale, characters, animation timings |
| `src/shared/Models.luau` | client | wizards, pets, animals and dragon built from parts, with a small joint rig |
| `src/server/WorldBuilder.luau` | server | terrain island, sea, rivers, road, tiles, trees, castle, lighting |
| `src/server/Main.server.luau` | server | lobby, seats, bots, runs the Engine, talks to players |
| `src/client/Client.client.luau` | client | plays the server's events as animations, item cinematics |
| `src/client/Ui.luau`, `CameraRig.luau` | client | screen interface and the five camera views |

Network: one RemoteEvent `Ev` (server to players: event name, arguments, state snapshot) and one
`Act` (players to server: `hello`, `seat`, `leaveSeat`, `count`, `start`, `roll`, `use`, `answer`).
The server checks every action against the sender's seat and the rules before doing anything.
