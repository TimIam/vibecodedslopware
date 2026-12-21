# Aisle of the Damned: art, second edition

The owner likes how the fishing and cooking art came out and wants the whole game brought up to it. Look at the
target first: `js/fish-models.js`, `js/dish-models.js`, `assets/food/*.webp`, and the water in `js/scenery-ground.js`.

**Finished, do not touch:** the fish, the dishes, `js/fishing-view.js`, `js/ui-fishing.js`, `js/ui-icons-food.js`,
`css/fishing.css`, `assets/food/`, `tools/art/food-portraits.*`, and `waterMaterial` / `updateWater`.

## What is wrong with the rest

Everything else is a flat colour per face. A house is a few big boxes with one grey and one brown, standing on
cobbles that have real texture; it reads as a placeholder. The fish read as finished because of four things, and
these are the bar for every model:

1. **Material.** Every surface shows what it is made of at play distance: grain, courses, pores, wear, with a bump
   that catches the light and a roughness that changes across it.
2. **Shape in three sizes.** A strong silhouette, then secondary forms (eaves, straps, lintels, joints), then small
   accents (nail heads, chips, stitches). Nothing is a bare box, cylinder or cone. Edges are bevelled or worn.
3. **Colour that moves.** Warm light, cool shadow, hue shifts within one material, darker and dirtier at the base,
   lighter and worn at the edges. No large area of one value.
4. **Character.** This is a grocery-fantasy world with a dry sense of humour: shops, receipts, price tags, carts and
   coupons grown into a storybook land. Each model has one idea you would remember, drawn from docs/WORLD.md,
   STORY.md, CLASSES.md or DESIGN.md. Original designs only: nothing copied from another game or brand.

Style: rich painterly stylised realism, chunky and readable, not photoreal and not low-poly. The same look everywhere:
the ground, the water and the fish are the reference for value and saturation.

## How it is seen

The camera looks down at about 38 degrees; the default view is 14 m tall, so a hero is about 110 px on a 1080p
screen and a house 350 to 500 px. **Roofs and upper surfaces are most of what you see.** Shape and value contrast
first, then material; detail smaller than about 3 cm is only for things seen close (portraits, the shop, icons).
Judge everything in the game at the default zoom, in day and at night, beside its neighbours. A pretty turntable
that turns to mush or noise in play is not done.

## Surfaces: the shared material library (`js/surfaces.js`, owner: SURFACES)

Models carry no texture files. They name a material and the library dresses it at load.

- GLB material name **`srf_<surface>`**: textured by the model's UV0, **1 UV unit = 1 metre**, U along the course,
  grain or fall line's horizontal, V up. For anything with a direction: masonry, planks, shingles, thatch.
- **`srfw_<surface>`**: no UVs needed, projected from the three object axes. For rock, bark, soil, fur, organic shapes.
- Vertex colour `COLOR_0` is the paint: `final = vertex colour x tile`, and a tile averages 1.0 in linear space. So
  paint the hue, the gradients, dirt and baked AO per vertex, and the tile adds the material on top.
- Names: `stone_block stone_rubble stone_smooth cobble brick plaster timber planks bark leaf moss thatch shingle_wood
  shingle_slate tile_clay copper iron brass gold rust cloth canvas leather hide fur scales feather bone chitin skin
  mushroom_cap mushroom_gill crystal ice snow paper glass wax`. Need another? Ask SURFACES by message, use a near
  one meanwhile. An unknown name falls back to plain vertex colour, so nothing breaks while the library is young.
- Existing names keep their meaning: `glow_*`, `glass_*`, `tint`, `tint2`, `cloth`, `skin`, `metal`, `gloss`, `water`.
- Characters use UV0 for the gear slot (docs/MODELS.md), so they take surfaces by projection, inside `js/chars.js`.
- Skinned and animated models project from the rest pose, so the texture does not swim.

Until the library lands on your branch your models show as vertex colour. Build the shapes and the paint first; they
have to look good without it.

## Budgets (this runs in a browser, on phones too)

| Thing | Triangles | GLB size |
|---|---|---|
| capital hall / store / house | 14k / 10k / 7k | 900 / 650 / 450 KB |
| tree, large prop / small prop / ground plant | 2.5k / 900 / 200 | instanced: keep them few |
| hero, NPC / monster / boss | 12k / 9k / 28k | 550 / 450 / 1900 KB |
| fixture / shop item | 4k / 600 | 200 / 40 KB |

Few materials per model (a draw call each): 6 at most, 3 for instanced props. No new image files beyond what
SURFACES and UI own. Frame time at the default view must stay within 10 % of what it was (`tools/art/perf.mjs`).

## Contracts that must not change

File names, scale (1 unit = 1 m), origin at the floor centre, facing (-Y in Blender), footprints and door positions
(js/city.js, js/zone.js collide with them), `slot_NN` empties, bone names, clip names, `_TINT`, gear slot UVs, `p_*` part
names, prop names in the atlas. docs/MODELS.md has them all. Game rules, data, net and SQL are not art: leave them.

## Tools

- **Sculta** (`sculta --help`, `sculta spec`, `--topic scene|curves|deform|uv`): a local modelling engine, very good at
  hard surfaces (bevels, booleans, lofts, revolves, arrays). `sculta eval --scene --out x.glb --render x.png x.sculta`.
  The owner asked for it to be used: reach for it for architecture, fixtures, props, weapons and machines. Import its GLB in
  Blender to paint, name materials, set UVs and export, or as parts of a bigger model. Keep `.sculta` sources in
  `tools/art/sculta/<area>/`.
- **Blender 5.1** headless: `"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python ...`.
  Best for organic shapes, rigs, AO baking and paint. The existing scripts in `tools/art/` are the source of every model.
- **Code** (three.js) for anything drawn at run time.
- No Meshy and no other paid service. No Python outside Blender.
- Heavy jobs (Blender, a browser, a check run) go through the queue, so the machine survives:
  `node "C:/Users/twill/AppData/Local/Temp/claude/s/991858642009/scratchpad/art/slot.mjs" <command> <args>`.
  One heavy job of your own at a time, none left running, and stop only processes you started.

## How to work

1. Look at the present state in the game. Say what is weakest. Do the pieces players see most first.
2. Build, look at it **in the game** with your own eyes, criticise it as a hard art director, fix, look again: three rounds
   at least for every important model. Screenshots: `tools/art/world-shots.mjs`, `shop-shots.mjs`, `char-ingame.mjs`,
   `monshot.mjs`, `tools/city-shots.mjs`, `vfx-shots.mjs`, `ui-shots.mjs`.
3. Commit to your own branch after each finished group (small commits, a plain message, the attribution line you were
   given). Never push, never merge, never touch another worktree or the live site or database.
4. Only edit the files you own. Need a line elsewhere? Put it in your report.
5. At the end run the checks that cover your area and report: what is done, what is not, before and after pictures
   (full paths), triangle and size totals, lines needed in files you do not own, anything you are unsure of.
