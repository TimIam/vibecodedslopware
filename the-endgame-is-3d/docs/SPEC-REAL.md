# The Endgame is 3D — the real look (stylized realism)

Tim's brief (2026-12-14): **"can we do a stylized realism version of endgame is 3d?"** Same rule as every step
before it: **only the assets and the rendering change.** Rules, numbers, levels, raids, abilities, the Hoard, saves,
menus, wording, HUD, sounds and music stay exactly as they are (they are the 2D game's own modules). Read `../SPEC.md`
and `SPEC-FULL.md` first; everything in them still holds unless this file says otherwise.

## What "stylized realism" means here

The look of a modern fantasy MMO cinematic or a AAA stylised action game, seen from the game's 3/4 camera:
believable anatomy, materials and light, with shapes a little exaggerated and cleaned up so they read small.

- **No outlines, no cel shading, no chibi.** No round heads with dot eyes. The toon look stays as it is next door.
- **Heroic proportions.** A hero is about 6 heads tall, broad in the shoulder, with big hands, big boots, an oversized
  weapon and shoulder pieces: the silhouette must still say "warrior" or "mage" when he is 14 pixels tall.
- **Real materials.** Steel that reflects the sky, worn leather, woven cloth, rough stone with lichen, bark, bone,
  thick fur. The engine does the surface (see "Materials"); the model gives it believable forms to sit on: plates
  that overlap, straps and buckles, folds, seams, chipped edges, roots, cracks.
- **Natural colour.** Albedos you could find outdoors (no pure saturated primaries, nothing near white or black),
  varied by vertex colour: darker in creases and near the ground, sun-bleached on top, dirt at the hems. Class colours
  stay recognisable but are dyed cloth and enamel now, not paint.
- **Small eyes.** Tim found the first toon heads "a little too bugged out": eyes are life-size or just over.
- Our own designs. No character, creature or prop recognisable from a film or game.

## How it is built

- One engine, two looks. `js/look3d.js` picks the look per page load: `?look=real` (default `toon`). In the real
  look `toon()` in `js/assets3d.js` returns a `MeshStandardMaterial` with a procedural surface by material **role**,
  outlines are off, and `js/real3d.js` adds the sky as an environment map, ambient occlusion, bloom and filmic tone
  mapping. Nothing in the rules or the shell knows.
- **Models:** `blender-real/<name>.py` → `assets-real/<name>.glb`, the same file names as `assets/`. In the real look a
  file in `assets-real/` wins over its toon twin; a file that is not there yet falls back to the toon one, so the whole
  game always runs. `node the-endgame-is-3d/tools/manifest.mjs` lists both folders (run it after adding a GLB).
- **A real file must carry everything its toon twin does**: the same object names, the same armature and bone names,
  the same clip names with the same lengths and hit frames (the rules do damage on those frames), the same origin,
  facing (+X) and scale, the same sockets (`mouth`, `mouth_<n>`, `seat`, `head_long`, `tip`, `pip_1`…), and the
  material roles the engine tints or hides (`cloth_main`, `fur`, `fur_spot`, `flame`, `eye`, `eye_hi`, `glint`,
  `sclera`, `glow*`). The toon scripts in `blender/` and the `assets/README-*.md` files are the reference: **reuse
  their armatures and clip code** (import them or copy them into your script) and rebuild the meshes. Bones may be
  added (fingers, a jaw, cloth) only if every clip keys them.
- The rules' footprints do not change: a prop is as wide as the rules say, a hero stands 6.5 tall (the engine scales
  heroes by 1.15), the boss is the size it is. Proportions inside that box are yours.

## Geometry

- Smooth-skinned: up to 4 bone influences a vertex, weights blended across every joint (shoulders, elbows if there
  are any, hips, knees, neck). No visible rigid segments, no gaps when a limb bends.
- Budgets (triangles): hero 4 000–7 000; rider and horse 5 000 each; pets 3 000; boss core + default look 35 000–
  50 000, each other look part up to 6 000; a tree 3 000–6 000; a bush 600; standing stone or cairn 400–900; the two
  big rocks 1 500 each; a grass tuft 40–80; a flower clump 80–150; loot props 150–500. Maps hold hundreds of trees:
  spend triangles where the camera sees them (crowns from above, trunks from the side), not underneath.
- Shade smooth with sharp edges where the material is hard (plate edges, blades, cut stone): split the normals there.
- Vertex colours (`COLOR_0`, linear) are multiplied into the material colour by the engine. Use them for: baked
  ambient occlusion (`common_real.bake_ao`), a ground-to-top gradient, wear and dirt, colour variation between
  parts that share a material. Keep them in 0.35–1.0 so nothing goes black.

## Materials

No image textures (one exception below). A material's **name** decides its surface. The first matching prefix wins
(`js/look3d.js` RULES; `common_real.surface_of(name)` gives the same answer):

| family | prefixes | what the engine gives it |
|---|---|---|
| glow | `glow flame ember spark torch lamp window_lit staff_tip glint eye_hi shadow_core` | as authored (set emission), blooms |
| gloss | `eye pupil sclera gem water frost ice void nose tongue lip mouth window socket shadow` | wet, sharp highlights |
| gold | `gold brass bronze crown` | polished metal, reflects the sky |
| metal | `metal steel iron armor blade tool bomb spike sting` | brushed steel, reflects the sky |
| stone | `stone rock cobble brick grit crack ash char shell roof_slate` | rough, pitted, mottled |
| roof | `roof` | rough, rows |
| thatch | `thatch hay wheat straw reed bulrush sedge basket rope` | dry straw streaks |
| wood | `bark wood root club splinter staff fuse stem` | grain along the model's up axis |
| leaf | `leaf grass moss lichen fern cabbage lily petal flower fruit apple goods bush litter mushroom` | soft, lets sun through |
| fur | `fur hair mane wool ermine feather tail_tip belly cotton frill` | matte, streaked, soft rim |
| bone | `bone plate horn claw tooth teeth talon hoof beak comb` | polished, ridged |
| skin | `skin hand ear snout muzzle blush tentacle wing` | soft sheen |
| leather | `leather boots shoe strap belt saddle sock` | half-matte, creased |
| plaster | `plaster painted paint interior` | chalky, blotched |
| cloth | `cloth robe cape awning hat cap banner flag sail` | matte weave, soft rim |
| ground | `mud soil ground shade hole` | matte earth |

Exact names that stand before the table: `club` and `sting` are bone; `cap`, `cap_dot` and `stem` are leaf (the boss's
look parts keep their toon names). Anything else is a plain matte surface. Use the existing role names where the toon model has them, and add
variants with a suffix (`metal_dark`, `cloth_trim`, `leather_worn`, `stone_moss`). `common_real.mat(name, hex)` makes
a material whose Blender preview agrees with the engine. Glowing parts set emission.

**Leaf cards (the one texture).** Tree and bush crowns may be built from alpha-tested cards: a material named
`leaf_card*` with one embedded RGBA image (≤ 512², a few leaf clusters on transparent), `blend_method` clip / alpha
mode MASK, double-sided, UVs on those meshes only (`export_glb(..., uvs=True, images=True)`). Point the card normals
away from the crown's centre so a crown shades as one soft volume, not as a pile of flat cards.

**Fur (shells).** A skinned mesh whose material is in the fur family **and** has the custom property `fur_len`
(world units, `mat('fur', hex, fur_len=1.6)`) is drawn by the engine with shell fur: the surface is drawn again in
thin layers pushed out along the normals, cut into strands. Give that mesh a UV map: `u` = how long the fur is at this
vertex as a share of `fur_len` (0 = bare: face, paws; 1 = the full mane), `v` = how much it hangs (0 = stands along the
normal, 1 = falls straight down). Export with `uvs=True`. Model the body under it as the animal with its fur clipped
short: the shells add the coat. Keep some big modelled locks (beard, tail tuft, the shag over the shoulders) for the
far silhouette: shells are only `fur_len` deep.

## Who owns what

- `js/*`, `tools/*`, `index.html`, `blender-real/common_real.py`, this file: the engine owner. Asset agents do not
  edit them. If the engine must change for your model, write it under "Needs from the engine" in your README and code
  the model so nothing breaks meanwhile.
- Never edit `blender/`, `assets/` or anything under `the-endgame-is-me/`. Never commit, stash, reset or switch
  branches. Other agents work in this folder at the same time on other files.
- Each asset script writes `assets-real/README-<name>.md`: what is in the file, triangle counts, anything that
  differs from the toon twin, how to rebuild, needs from the engine.

## How to check your work

1. Blender previews: after export call `preview_vertex_colors()`, `studio()`, then `shoot(path, ...)` from several
   sides and for the key poses of the clips. **Open the PNGs and look at them.** Iterate until it reads as the thing
   it is, close up and small.
2. In the engine (the dev server is already running on port 3303; do not start or stop servers):
   `node the-endgame-is-3d/tools/manifest.mjs`, then
   `node the-endgame-is-3d/tools/scenes.mjs --look real --gpu --port 3303 --out <your scratch dir> --only fight,close,lineup,acts`
   (scenes are listed at the top of `tools/scenes.mjs`; `--only level2` … for other levels). Look at those PNGs too:
   that is the picture Tim sees. The report it prints must show `"errors": []`.
3. Compare with the toon look (the same command without `--look real`) to be sure nothing the rules need went
   missing: the same things in the same places doing the same moves.

## Round 2: levels 2–8 (2026-12-14)

Tim said yes to the rest: seven scenery sets, the critters, the adds, the King, and the boss's other look parts.
Everything above holds. What is new for this round:

**Read first, for your piece:** the toon script(s) in `blender/`, the toon `assets/README-<set>.md`, the level's
`docs/level-<id>.md` and `js/levels3d/<id>.js` (how often each object is placed, which material names it sways,
tints, lights or hides, which object names it asks for), and the Level 1 real files that did the same kind of thing:
`assets-real/README-env.md` (scenery, leaf cards, `patch_glb`), `README-heroes.md` (people), `README-riders.md`
(animals), `README-boss.md`.

**Shared Blender modules are read-only**: `common_real.py`, `env_util.py`, `env_tex.py`, `env_trees.py`,
`env_rocks.py`, `env_ground.py`, `heroes_kit.py`, `riders_kit.py`, `riders_horse.py`, `riders_rider.py`,
`riders_pets.py`, `boss_parts_real/*` (the boss agent alone owns those). Import them; if one must behave
differently, copy what you need into a module of your own (named after your set: `env_wall_*.py`, `critters_*.py`,
`adds_*.py`). Trees, bushes, rocks, grass and flowers in other levels should be the Level 1 builders with new
parameters, so the world is one world.

**Level modules.** The agent that builds `env_<set>.glb` also owns `js/levels3d/<id>.js` for this round, under
three rules: (1) every change is behind `REAL` (`import { REAL } from '../look3d.js'`), so the toon look renders
exactly as before: prove it with a toon shot before and after; (2) nothing the rules read changes (footprints,
positions, what burns, what blocks); (3) no other `js/` file is touched. Use it to: light the level
(the palette's real-look keys `env`, `hemiReal`, `sunReal`, `exposure`: see `docs/real-look.md`; **Level 2 is far too
dark today**), replace toon-only tricks (painted dabs, flat colour bands, outline hulls) with something that suits
the look, sway leaf cards, thin or thicken scatter. The level's ground, water, roads and walls that are built in
the module are yours too.

**Budgets (triangles).** House or shed 1 500–4 000; a landmark that stands once (gatehouse, keep, cathedral, mill,
throne dais) up to 12 000; a wall or fence run 300–2 000 by how often it repeats; market stall, cart, well 600–
1 500; barrel, crate, sack, sign, lamp, gravestone 100–500; crops and reeds as grass tufts. An object the module
places dozens of times costs the low end. Trees as in Level 1, but **prefer 2 000–3 500** and give far or
many-times-placed trees the lighter variants. Chicken, rat 700–1 200; pig, cow, evil cow, fen steer, villager, city
folk 2 000–3 000; the cart 2 500–3 500; the fen minotaur 4 000–6 000; each add 2 000–3 000; the King 5 000–7 000.
Measure before and after with the level's scene (`--only level<N>`, the report prints calls and triangles): aim to
add no more than 0.8 M triangles and 150 draw calls to your level's picture, and write both numbers in your README.

**No shell fur on critters and adds** (the engine only puts shells on the boss): no `fur_len`; model the coat as
forms (locks, tufts, a shaggy outline) in a fur-family material. People follow the heroes: `sclera` + `eye`, no
`eye_hi`, life-size eyes, the heroes' kit and proportions (a villager is not a hero: slighter, no armour).

**Export safely.** Other agents are shooting the game from the same `assets-real/` folder while you work. Export
to your scratch folder, check the file there (re-import it, compare names, bones and clips with the toon twin by
reading both GLBs' JSON), then copy it into `assets-real/` and run `tools/manifest.mjs`. Never leave a broken file
there. If a scene reports an error that names a file that is not yours, it is not yours to fix: run again in a few
minutes, and say so in your report if it stays.

**The picture is the test.** Shoot your level (`--only level<N>`, and `--run <file.js>` scenes with `B.R.debugCam`
close on your things; `tools/scenes.mjs` shows how the level scenes are staged) in the real look, look at the PNGs,
and iterate until a stranger would say it is one game with Level 1: same materials, same light, same amount of
detail per metre. Then the toon shot again to prove it did not move.
