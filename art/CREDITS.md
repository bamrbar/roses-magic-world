# Art credits

All downloaded models are CC0 (public domain): free to use in a commercial game, no credit required.
We credit the authors anyway.

| Model | Author | Source | Licence | Used as |
|---|---|---|---|---|
| Wizard (RPG Characters pack, Nov 2020), 15 animations | Quaternius | https://opengameart.org/content/lowpoly-rpg-characters | CC0 | `web/public/models/wizard.json` (robe recoloured per player, hat added in code) |
| Animated crocodile (idle, walk, attack, death) | OpenGameArt user, "crocodile" | https://opengameart.org/node/98861 | CC0 | `web/public/models/crocodile.json` |
| Spider (idle, walk, attack, jump, death) | Quaternius, via Poly Pizza | https://poly.pizza/m/yRYJiAJyiM | CC0 | `web/public/models/spider.json` |

Originals are kept in `art/downloads/`. Converted with Blender 5.3 (headless) to .glb, then to self-contained glTF .json (tools/glb-to-json.mjs) so every host can serve them.
Big cats and the snake are still the hand-made models in `web/src/models.js`: the free animated
lion, tiger, cougar and cobra found on Poly Pizza are CC-BY 3.0 (credit required), not CC0.

## Round 3 additions

- Ranger, Warrior and Cleric bodies (`web/public/models/ranger.json`, `warrior.json`, `cleric.json`):
  from the same Quaternius "RPG Characters" pack as the wizard (CC0). Recoloured, re-hatted and given
  staffs and pets in code to make our four original characters.
- Dragon, pets, Roblox wizards and Roblox animals: made by us in code, no outside art.
