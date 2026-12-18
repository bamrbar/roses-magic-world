# Rose's Magic World: web and iPhone version

three.js + Vite. Rules: [`../docs/GAME-DESIGN.md`](../docs/GAME-DESIGN.md). Numbers: [`../shared/game-data.json`](../shared/game-data.json).

## Play on this PC

```
npm install
npm run dev
```
Open http://localhost:5173. Add `?speed=4` to the address to make bots play faster.

Keys: Space = roll, 1-5 = 3D / Follow / Board / Map / POV camera, B = bag.

## Play online with friends on other computers

**Easiest, from anywhere:** open https://bamrbar.github.io/roses-magic-world/, pick **🌐 Online**,
type your name and **Create a game**. Send friends the 4-letter code; they open the same address
and **Join**. No server is needed: the host's browser runs the game (`src/p2p.js`) and friends
connect straight to it over WebRTC. PeerJS's free public broker only introduces the browsers.
The host must keep their page open; if the host leaves, the game ends. A few strict school or
office networks block direct connections; then use the server below.

**With your own server (same Wi-Fi):**

```
npm install
npm run online
```
This builds the game and starts the server. It prints two addresses:
- **This computer:** http://localhost:8787
- **Other computers on the same Wi-Fi:** e.g. http://192.168.0.84:8787

The first time, Windows asks whether Node.js may use the network: allow it on private networks.
In the game pick **🌐 Online**, type your name and **Create a game**. Friends open the second
address, type the 4-letter code and **Join**. The host can make empty seats bots, then starts.

Friends somewhere else (not on your Wi-Fi) need the server on the internet: put the `web/`
folder on a Node host such as Render, Railway or Fly.io (start command `npm run online`, it uses
the `PORT` they give it). That needs an account with them.

## Play on your iPhone (same Wi-Fi, for testing)

`npm run dev` prints a "Network" address such as http://192.168.0.84:5173. Open it in Safari on the iPhone.

## Install on iPhone like an app

Home-screen install and offline play need an https address:
1. `npm run build` (makes `dist/`).
2. Put `dist/` on any static host (GitHub Pages, Netlify, Cloudflare Pages, itch.io).
3. On the iPhone open the https address in Safari, tap Share, then "Add to Home Screen".
App Store release later: wrap `dist/` with Capacitor and build on a (cloud) Mac.

## Code map

| File | What it does |
|---|---|
| `src/layout.js` | Turns the turtle steps in game-data.json into tile positions and the road graph (forks, shortcuts) |
| `src/engine.js` | All rules: turns, items, animals, duels, portals, weather. No graphics, so it runs in Node too |
| `src/bot.js` | Bot decisions |
| `src/world.js` | The 3D island, sky, water, tiles, castle, animal scenes, effects |
| `src/models.js` | Animated magicians (with visible items), big cats, crocodile, snake, spider, traps, trees |
| `src/textures.js` | Grass, dirt, stone, bark, fur, scales and water textures drawn in code |
| `src/netstate.js` | Game snapshots sent between server and players |
| `src/room.js` | Online rooms: lobby, runs the real game and sends events to everyone (used by both the server and the host's browser) |
| `src/p2p.js` | Online play on the free website: host's browser is the server, friends connect over WebRTC |
| `server/server.mjs` | Optional Node server for online play (WebSockets) |
| `src/cameras.js` | 3D / Follow / Board / Map / POV cameras |
| `src/ui.js`, `src/style.css` | HUD, dice, bag, modals |
| `src/main.js` | Wires it all together |
| `test/simulate.mjs` | `node test/simulate.mjs 300` plays 300 bot games headless to check the rules |
| `test/playtest.mjs` | With the dev server running, plays in headless Edge and saves screenshots |
| `test/online.mjs` | `node test/online.mjs http://localhost:8787` plays one online game with two browsers (`QS="&p2p=1"` with the dev server tests the no-server mode) |
| `test/look.mjs` | Screenshots of chosen views or tiles (`at:36`) |
| `tools/make-icons.mjs` | Draws the app icons |
