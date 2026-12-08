# The Humanstiary's 3D portraits

Files: `js/humdraw3d.js` (the hook), `js/portrait3d.js` (the pictures), two lines in `index.html`, and
`actorKit` in `js/render3d.js`. Nothing under `the-endgame-is-me/` is changed. Text, layout, counts and paging are
the 2D module's, untouched; only what is painted in each 72 px frame differs.

## 1. The hook

The book is `the-endgame-is-me/js/humanstiary.js`. It is created inside the 2D `menu.js`, so nothing can be passed
to it. It draws every portrait through two names it imports from `./render.js`: `drawThing` (`unit`, `rider`,
`horse`, `critter`, `rock`, `prop`) and `createRenderer` (for the six wall kinds it cuts out of a rendered level).

`index.html`'s import map has a scope for that one module:

```json
"scopes": { "/the-endgame-is-me/js/humanstiary.js": { "/the-endgame-is-me/js/render.js": "/the-endgame-is-3d/js/humdraw3d.js" } }
```

A scope key without a trailing slash matches that referrer only, so `appearance.js`, `debug.js` and everything else
still get the real `render.js`. `humdraw3d.js` imports the real file itself (its own import is outside the scope),
re-exports all of it, and replaces the two names with wrappers that:

1. call the real function, so the 2D sketch is drawn as before and every frame has a picture at once;
2. note what was asked for, in order: `{ type: 'unit', cls }`, `{ type: 'rider' }`, `{ type: 'horse' }`,
   `{ type: 'critter', kind }`, `{ type: 'rock', other }`, `{ type: 'prop', kind }`. For a wall kind the note is made
   in the wrapped renderer's `render(g)`: the book stands the boss exactly 400 px south of the prop it wants, which
   says which prop it is.

The first note of a page queues a microtask. The book draws a whole page synchronously (`show()`), so the microtask
runs when the page is laid out. It pairs the notes with `#humBody .hum canvas` in order. If the counts differ, the
sketches are left alone. `build()` (page layout) draws nothing, so it leaves no notes.

Then, one frame per tick so the page stays live: `thingPortrait(canvas, spec, { size })`. A frame that was painted
gets the class `hum3d` (`image-rendering:auto`; the 2D rule is `pixelated`) and a backing size of 72 × 2 (72 × 3 on
a screen of pixel ratio 3); CSS keeps it 72 px. Specs whose files are not loaded are asked for in **one**
`loadPortraits()` batch (one bump of `registry.epoch`, so the game's views are rebuilt once) and painted when it
lands, if the same page is still up (`turn` counter, `canvas.isConnected`). Pictures already made are copied
without a tick, so a page turned back to is whole at once.

`portrait3d.js` is loaded with a dynamic `import()`: if it cannot start, the book works in 2D.

## 2. `portrait3d.js`

```js
thingPortrait(canvas2d, spec, { size })  // true: painted | false: keep the sketch | Promise: files on their way, call again
portraitReady(spec)                      // nothing of it is still to fetch
loadPortraits(specs)                     // fetch what they need, in one batch
```

Its own WebGL context (the third in the page, after the game's and the Phenotype portrait's), scene and lights,
made on first use. It never touches the game's renderer or a game being played, and has no per-frame cost: it
draws only when asked. Finished pictures are kept by `type | kind | size`. A spec that could not be shown is
remembered with the asset epoch and tried again only when more models have landed.

The picture: an orthographic camera south of the thing, 36° above level (the game looks down at 52°), turned 52°
round to the east for creatures (they face +X, so they look out of the frame toward the viewer) and 22° for props
and rocks. The game's hemisphere, sun and fill light, the sun from the upper left front, with a real shadow on an
invisible ground (`ShadowMaterial`). Framing is by pixels: the thing is drawn without the ground, its inked box is
read back, the camera is moved and scaled to it, twice, then the final picture is drawn. The thing fills 84% of the
frame; the frame never shows less than 5.8 world px, so a hen stays smaller than a cow. Background: `PAL.grass1`.
Cloud shadows are off for the draw (`SHARED.uCloud`, put back at once).

### How each entry becomes models

| spec | how |
|---|---|
| `unit` (heroes, the king, pets) | `actorKit.makers.hero(cls)` / `.pet(cls)`: the game's own makers (class tint, outline, `HERO_K`). `idle` clip at time 0. The imp's flame is hidden, as when it is not throwing. The king needs `hero_king.glb` |
| `rider` | `makers.horse()` + `makers.rider()`, the rider put in the horse's `seat` object with the `ride` clip, as `syncRider` does |
| `horse` | `makers.horse()`, `idle` |
| `critter` | a private `createWorld3D()` (the game's world3d.js) is given a stand-in game holding one critter, and the `critters` table of the level it lives in (`CRITTER_LEVEL`: cow, pig, chicken → farms; villager, cart, horse → village; city folk, rat → city). So the level's scale, coat, rigid model and own `sync` code apply. Seeds pick the look: villager 0 (straw hat, hoe), loose horse 0 (the grey), cart 0 (sacks), cow 4 (brown, standing) |
| `rock` | `rockA` / `rockB` put with the yaw `clearing.js` places them at |
| `prop` | the same private world, one prop from `addProp()` with seed 0 (the kind's first look), and the `props` table of its level (`levelOfProp`: by table, then by prefix `wl_`, `city_`/`cf_`, `castle_`, then the first module that names the kind). A module's `model`, `scale`, `tint`, `yaw` and `draw` are used as in the game |
| `cf_wall`, `cf_tower`, `cf_gate` | the middle one of the kind from a real Level 6 game |
| `castle_wall`, `castle_keep`, `castle_tower` | from a real Level 7 game (a block of the south face; a tower with a cone roof), so `castle.js` dresses it by its neighbours (battlements, ballista). The copy stands far from the map so no fade applies |
| `wl_curtain`, `wl_tower`, `wl_gate` | `wall.js`'s own `worldSync` on a real Level 5 game, with `api.put` filtered to the one section (its neighbours, the moat and the town are dropped), so stage models, ivy and the ballista are the game's |

The stand-in is `Object.create(specimenGame)` with its own `props`, `critters`, empty lists for everything else,
and a boss 5000 px south. Specimen games are this file's own (`createGame`, `jumpToLevel`, `addProp`); nothing is
written to a game that is played. If world3d drew a box or a blob (no model), the answer is `false`.

Files fetched: props `env_<level>.glb`; critters `critter_<model>.glb` (the hen also `env_farms.glb` for its rigid
body); nothing for heroes, pets, rider, horses and rocks (boot files). Per page, not when the panel opens. Measured
on a fresh profile: the king 1 file; "Everyone else" 6 small files + `env_farms`; then `env_village`, `env_wall`,
`env_city`, `env_castle` as the Buildings pages are turned (`env_forest` is already there behind the title).

The secret level's creatures are refused (`SECRET`), and the book does not list them.

## 3. Testing

Dev server `PORT=3171 node tools/dev.mjs`. On localhost `window.__hum3d` is
`{ page, specs, painted, kept, waiting, busy }` for the page last shown.

```js
const P = await import('/the-endgame-is-3d/js/portrait3d.js');
const cv = document.createElement('canvas'); document.body.append(cv);
P.thingPortrait(cv, { type: 'prop', kind: 'castle_tower' }, { size: 288 });   // true, false, or a Promise to await and call again
```

Verified 2026-12-08 (headless Chrome, SwiftShader): the real panel from the title and from pause, every page at
1280×720 (12 pages, 61 entries) and at 390×844 (27 pages), a contact sheet of all 61 portraits looked at: all 3D,
none 2D. With GLBs delayed 1.5 s the sketches show first and are replaced. No console errors or warnings. The
paused game is the same before and after (state and picture). Frame positions and sizes at 390×844 are identical
with and without the hook. `check.mjs --level 1 --frames 1500` exits 0.

## 4. Known gaps

- Loading a page's files bumps `registry.epoch`, so the game behind the panel rebuilds its views once (a hitch
  behind the menu, as when a level preloads).
- The first portrait compiles its shaders in the new context (a short hitch on a real GPU; not measured).
- Still pictures only, in the idle pose. Light is the default palette for everything, not each level's own.
- Wheat is the plain model (the swaying one is the farm level's own instanced batch); a castle block is shown
  as one cell, as the 2D sketch does.
- Pairing is by order and count: if the 2D book ever draws a frame without `drawThing`, that page keeps its sketches.
- Not tried on a real GPU or a phone.
