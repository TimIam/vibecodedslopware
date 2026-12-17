# Brasswick

The steampunk style: option `brass` in the **Graphics** chooser of both web games. The boss is a woolly mammoth with a riveted boiler on its back, two smokestacks, a monocle, a jointed brass trunk and a silk top hat. It shares the save, the rules, the rigs and the clips with every other style.

(The id is `brass`, not `steam`, so that it is never mistaken for anything to do with the Steam release.)

## Where things are

| What | Where |
| --- | --- |
| Models: palette, boss, scenery, raiders' hats and goggles | `tools/brass.mjs`, built by `node tools/forge.mjs --brass` into `assets/brass/` (47 GLBs) |
| Sky, names of the body parts, accents, the character and ground shaders | `js/realms3d.js` (`brassSky`, `realms.brass`, the `uBrass` branches of `painted` and `terrain`) |
| Skyline, low sun and airships (third and first person) | the `brass` branch of `skyDome()` in `js/render3d.js` |
| The airship's shadow crossing the map | `eg_cloud()` in `js/assets3d.js` |
| Steam from the smokestacks, dirtier as the boss is hurt | `doStacks()` in `js/fx3d.js`, positions from `boss.stacks()` in `js/boss3d.js` |
| Breath and beam out of the trunk | the end of `buildBoss()` in `js/boss3d.js` |
| HUD: steam pipes, gauges, the cog portrait | the `brass` branches of `js/realmHud.js` |
| Menus | `html[data-style=brass]` in `index.html`, `playControls.css`, `the-endgame-is-me/graphics/chooser.css` |
| Cover, 4 × 4 ability atlas, lettering | `assets/brass/cover.webp`, `skills.webp`, `seal.svg` |
| The illustrated ending | `plates.brass`, `names.brass` and the `brass` branches (cogs, airship, chimneys, monocle, gauge) in `the-endgame-is-me/js/homecoming.js`. **Every look needs an entry there, or winning the game in it throws** |
| Free or paid on Steam | `the-endgame-is-me/js/edition.js`, and the pack lists in `the-endgame-is-me-desktop/app/main.cjs`: a pack missing from the depot hides all the paid looks, so launcher and depot ship together |

## Things to know before changing it

- **Metal is found by its colour.** The character shader gives a polished reflection to strongly yellow or orange paint (blue under about a tenth of red), which in this palette is only brass, copper and gilt. Keep fur, cloth and wood above that (more blue in the mix), or they will shine like a kettle. Anything emissive is left alone.
- **How much of a map is cobbled** is the `setts` number: `render3d.js` for most maps, the level's own `ground()` for the farms and the wall. 0 is none (the fen: otherwise the cobbles cover the water), 1 is everywhere (the city).
- The trunk's tip in `boss3d.js` (`23.4, 7.4, 0`, bind space) and the stacks' tops (`-6.5, 22.6, ±1.85`) follow the sculpture in `brass.mjs`. Move them together.
- The horse guy climbs over the boiler (`info.boiler` in `boss3d.js`). Cow Skin takes the boiler, the hat and all other `gear_` parts off.
- `cog()`, `dial()`, `hose()` and `stack()` in `brass.mjs` are the building blocks for any new piece.

## Checking it

```
PORT=3171 node tools/dev.mjs                                   (repo root)
node tools/looks.mjs --style brass --out <dir> --port 3171
node tools/scenes.mjs --graphics brass --gpu --out <dir> --port 3171
node tools/check.mjs --url "http://localhost:3171/the-endgame-is-3d/?graphics=brass" --level 1..8
```

## Artwork

The cover and the ability atlas were generated with gpt-image-2.5-sunburst through ElevenLabs (the atlas re-cut onto an even grid) and packaged as WebP. The lettering is hand-written SVG.
