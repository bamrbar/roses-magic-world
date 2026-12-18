# Game dev setup (17 Dec 2026)

Project folder: `C:\Users\bamrb\OneDrive\Documents\my business\game`

```
game/
  .claude/skills/   AI skills for this project (136)
  .mcp.json         MCP servers for this project (Blender)
  roblox/           Roblox version (Rojo project, rokit.toml)
  web/              Web version
  ios/              iPhone version
  art/              3D models, textures, concept art
  audio/            Music and sound effects
  docs/             Design docs (this file)
```

## Installed

| What | Where it came from | Why |
|---|---|---|
| three.js skills (11): fundamentals, animation, shaders, materials, lighting, loaders, postprocessing, React Three Fiber, etc. | `cloudai-x/threejs-skills` on skills.sh (about 47K installs, 5.3K GitHub stars) | Web 3D board, cameras, magic effects |
| Game dev skills collection (~110): roblox-luau, roblox-studio-workflow, roblox-ui, roblox-networking, roblox-datastores, roblox-characters, camera-systems, card-game, puzzle, game-feel, game-visuals, audio-design, shader-programming, create-game-assets, game-docs, web-game-playtest, Godot and Unity scripting, etc. | `gamedev-skills/awesome-gamedev-agent-skills` (about 25K installs, 16K stars) | Roblox code, camera systems, board/card game rules, VFX, audio design, playtesting |
| Unity skills: unity-cli, new-unity-project, unity-package-management | `unity-technologies/skills` (official Unity) | Only used if we pick Unity |
| Blender skills: modeling, materials, animation, cameras, lighting, UV, export, text-to-blender | `roble3/cc-blender-skill` (about 7K installs) | Making 3D board, pieces, characters |
| uv 0.13 | winget `astral-sh.uv` (Astral, official) | Runs the Blender MCP server |
| Rokit 1.2 + Rojo 7.8 | winget `Rojo.Rokit`, then `rojo-rbx/rojo` (official Rojo team) | Syncs Roblox code from this folder into Roblox Studio |
| Blender MCP config (`.mcp.json`) + add-on v2.9 (enabled in Blender) | `ahujasid/blender-mcp` (39K stars) | Lets Claude build scenes in Blender |
| Blender 5.3.1 | Microsoft Store (blender.org's winget download was blocked) | 3D board, pieces, characters |
| Audacity | winget `Audacity.Audacity` | Sound editing |
| LMMS | winget `LMMS.LMMS` | Free music making |
| Roblox Studio MCP entry in `.mcp.json` | Roblox official docs | Works once Studio is installed and MCP is switched on |

Already on the PC: Git, Node 26, Python 3.13, .NET, winget, Claude Code.

All skills were scanned for risky install commands; only documented official installers turned up.

## Not installed yet (needs your OK, an account, or a big download)

| What | Size / cost | Needs |
|---|---|---|
| **Roblox Studio** (+ its built-in MCP server for Claude) | ~1 GB, free | Your Roblox account. Then: Studio > Assistant settings > MCP Servers |
| **Unity Hub + Unity 6 editor** + Unity MCP | 10-15 GB, free Personal licence; Unity AI MCP needs an eligible Unity plan/seat | Unity account |
| **WSL + Ubuntu + xtool** (iPhone builds from Windows) | ~5-8 GB, restart needed | Apple ID; downloading Xcode.xip; App Store release needs Apple Developer Program ($99/yr) |
| Claude plugins: **Unity** (official, partner) and **roblox-dev** (community) | free | Enable from the Claude plugin directory |

## iPhone: the tradeoffs

- **xtool** (github.com/xtool-org/xtool, 18K stars) builds iOS apps on Windows through WSL, but only **Swift** (SwiftPM) apps. A 3D game would be written in Swift with SceneKit/RealityKit: a third separate codebase. It can install to your own iPhone; App Store release still needs the paid Apple Developer account.
- **Unity** builds web (WebGL) and iPhone from one project, but the final iPhone build step needs Xcode on a Mac (or a cloud Mac / Unity Build Automation).
- **Recommended:** build the web version in three.js, and ship iPhone as the same web game (installable web app now, wrapped with Capacitor for the App Store later via a cloud Mac build). Roblox is always its own build in Luau, sharing the same rules and art.

## Decision (18 Dec 2026)
Bahman chose the recommended path: web version in three.js, iPhone as the same web game (installable web app, App Store later via Capacitor), Roblox as a separate Luau build. Unity and xtool are not needed.

