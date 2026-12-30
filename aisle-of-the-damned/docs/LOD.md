# Simpler shapes for what is far away

Asked for by Tim in December 2026: "implement lower resolution, simpler models for level of detail at distance."

## How it works

- **Level 0 is the model as it was made; 1 and 2 are simpler shapes of it.** They are made from the loaded model in a worker (`js/lod-shapes.js`, `js/simplify.js`, `js/simple-worker.js`), once for each model, so there is no file that could go stale. A new model needs nothing done.
- **The size on the screen decides, not the metres** (`js/lod-rules.js`): a shape will do once what it leaves out is about a pixel. Zoom, lens and resolution all count. A finer level comes back 18% nearer than it went.
- **Graphics levels** (`lod` in `js/gfx.js`, it goes with Plants): how many pixels a shape may be off. High 1, Medium 1.4, Low 2, Plants off 2.4. Ultra is 0: everything as it was made. Software drawing is 0, too.

| What | File | Far away |
| --- | --- | --- |
| Trees, rocks, props, bridges | `js/lod.js` | All of a kind in the picture is one instanced mesh for each level, however many stretches of wood it stands in. The furthest trees have one material (`js/lod-mats.js`). Levels cross over dot by dot |
| Houses, monsters, ore and herbs (`bld_ town_ mon_ node_`) | `js/lod-models.js` | Their surfaces are drawn in one go with the same pictures and bumps (`dressMany` in `js/surfaces.js`) |
| What fills a town | `js/lod-batch.js` | Other shapes in the same draw |
| People | `js/simple.js` | As before: a figure of their own |

- **Shadows never jump**: a shadow has one shape at every distance, its own lighter one (not on Ultra).
- **Always whole**: your target, your group and whoever you talk to (`wholeOnes` in `js/main.js`), and everything in a portrait, a shop or on the character screens.
- **A crown** keeps the leaf cards one sees; each card that goes hands its room and its colour to the nearest one like it.
- Left as they are: grass and small plants (few triangles, and gone by 50 m), the ground (it has a far version already), water, food and fish, bosses.

## What is not walked over

- A tile of ground (`js/still.js`) has its matrices worked out once, and is left out as a whole when it is neither in the picture nor able to throw a shadow into the light's box. Something added to a tile is noticed; something moved inside one is not, so nothing that moves belongs there.
- A town's things are drawn only when they are in the picture; their shadows have a batch of their own. Windows has no multi-draw: there each part of a batch is a draw.

## Shadows of what stands still

`js/shadow-still.js`: trees, rocks, houses and stalls were drawn into the light's map again in every frame, most of the shadow pass. They now have a map of their own, 8 m larger all round, that is drawn again only when the light's box has left it, the sun has moved on 0.12 degrees, or something in it has changed: 2 to 7 of 300 frames, about 15 while the camera spins. Every frame it is copied into the usual map at a whole number of dots, and what moves is drawn on top.

- Nobody has to register anything. Tiles and the shadow shapes stand at once; anything else after 1.2 s without moving, and it is out again in the frame it moves, changes or goes. Something that keeps starting and stopping has to stand still longer each time.
- What is noticed: place, `instanceMatrix.version`, `count`, geometry, vertices, index, material, `castShadow`, `visible`.
- A `customDepthMaterial` counts as moving (wind) unless it says `userData.still`. So Ultra's leaves and a town's trees still sway in their shadows.
- The world's sun only: not in dungeons, duels and rooms. `__ad.shadows(false)` draws everything every frame.

## Traps

- three keeps one program for a material and does not look again whether a shape has normals. Compile a shared material once with a shape that has none, and it is drawn flat everywhere from then on. `scrap()` in `js/lod.js` is careful about that.
- Shapes share their buffers with the models. Take shared attributes off a geometry before you dispose of it.
- A stretch keeps its own instances and stays the truth: whoever moves or hides one (`js/forest-view.js`) changes it there.

## Looking at it

- `__ad.lod(0)` draws everything whole, `__ad.lod(3)` goes further than any setting, `__ad.lod(null)` goes back to the graphics level's.
- `node --test tools/lod.test.mjs`; on a graphics card `tools/lod-check.mjs` (levels, a slow walk, leaks), `tools/lod-perf.mjs` (triangles and draws by kind, before and after), `tools/lod-look.mjs` (matching pictures), `tools/frame-cost.mjs` (where the time of a frame goes; `--laps 4` for slow growth).
- Shadows: `node --test tools/shadow-still.test.mjs`; on a graphics card `tools/shadow-check.mjs` (dot for dot against everything drawn anew, `--gfx`, `--at`) and `tools/shadow-cost.mjs` (who throws them and what the pass costs).
