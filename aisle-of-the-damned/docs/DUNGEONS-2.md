# Dungeons 2: the contract

What the player asked for: shared dungeons; a different layout every run (organic rooms and winding halls of many sizes, like
Diablo 3, never square rooms on a grid); the boss room always the biggest; 2 to 3 quests in every dungeon that can always be
reached; each dungeon a biome that looks super cool (an ice cave with stalactites, stalagmites, clear ice bridges you barely see
until you walk on them and slippery floors; a mushroom cave with mushroom monsters...); a camera you can turn (hold Alt), a
third-person and a first-person view; good light. Judge everything against a finished commercial game.

Read `docs/ART-2.md` too: surfaces, material names, triangle budgets, and "nothing grows through people".

## The pieces and who owns them

| File | What | Owner |
|---|---|---|
| `js/cave.js` | the layout: distance fields, walking, paths, `generateCave`, `dressCave`, `pickSpots`. Pure, seeded, same everywhere | core |
| `js/dungeons/<name>.js` | one dungeon's layout numbers: style, sizes, pits, bridges, special ground, props and lamps tables. Pure (Node loads it) | that biome |
| `js/dungeons/<name>-view.js` | that dungeon's look. Browser only | that biome |
| `js/cave-view.js` | draws any cave: walls, ground, top, ceiling, pits, instances; what can be seen from where one stands | light |
| `js/cave-light.js` | the baked lamp light with its soft shadows, the lantern, the cut walls, `caveMaterial` | light |
| `js/cave-bits.js` | what stands in every cave unless its look replaces it: rubble, pilasters, bridges, water, mist, shafts, lamps, portal, way out, doors | light |
| `js/ui-cave-map.js` | the dungeon on the minimap ring and the map panel (M), uncovered as one walks | light |
| `tools/cave.test.mjs` | 40 seeds of every dungeon: reachable, sizes, halls, bridges, map | light |
| `js/camrig.js`, input in `js/main.js` | the three cameras | camera |
| `js/hazards.js` | what the ground does to you (ice, mud, spores, embers...) | hazards |
| `js/dungeon-quests.js` | the quests of a run | quests |
| `js/dungeon-net.js` | sharing a run | shared |
| `tools/art/sculta/<area>/`, `assets/blockout/mon_*.glb`, `boss_*.glb` | monsters and bosses | monsters / bosses of that dungeon |

Stay in your files. When you must touch a shared one (`game.js`, `main.js`, `world.js`, `fight.js`, `scenery.js`, `audio.js`), make
the smallest hook you can and keep the logic in your own module: other people are editing the same file and it will be merged.
If you need something from another owner, use what is described here and report the wish; do not build a second one.

Names: root_cellar, fungal_deeps, bone_pantry, ember_warehouse, freezer_aisle, lost_and_found (ids `dun_<name>`), grand_closing (`raid_grand_closing`).

## The layout (`G.floor`, made by `generateCave(seed, spec, plan)`)

`rock, pit, surf` are Float32Array grids (`cell` 0.5 m, `w` x `h`, origin `ox, oz`) of metres to the nearest edge: `rock` + in the
open, - inside rock; `pit` + on solid ground, - over a pit; `surf` + inside the special ground. Read them with `sample(floor, field, x, z)`.
`rooms[]` { i, type: start | den | lair | gulf | side | boss, act 1..3, cx, cz, r, shape, tall (ceiling height above the walls), dir, area };
the boss room is last and biggest. `links[]` { a, b, pts, w, loop } are the halls. `bridges[]` { a:[x,z], b:[x,z], w, kind: 'solid' | 'clear', room }.
`props[]` { name, x, z, rot, s, r, v } and `lights[]` { name, x, z, y, nx, nz (away from the wall), rot, color, seed } come from the spec's tables.
`start, exit, portal, face, wallH (4.2), pitKind, surface: { kind, share }, style: 'cave' | 'mixed' | 'built'`.
A dungeon's own set pieces: `place(floor, r, free, put)` in the spec, called once before the tables. `free(x, z, R)` asks for room; stand things with
`put(name, x, z, { r, rot, s, space })`, or return them as `[{ name, x, z, rot, s, r, space }]`, not both.
Anything solid you add must go in through the spec's tables (they keep the way open), never only in the view: what is seen is what is bumped into.
Feet cannot go over an edge, so nobody falls. +x is east, +z is south. `entity.y` is an alias of z in the fight code: height is never `ent.y`.

`node tools/dungeon-shots.mjs --d <name> --out <dir>` takes pictures in the real game (read its header). Look at the pictures you take.

`folk` in a dungeon's layout file (1 if it is not there) is how big everybody is drawn in it: the Bone Pantry has 0.77, so that its doors and halls look 30% roomier. It is only drawn (`drawnSize` in `js/main.js`): reach, speed, room to stand and the layout stay the same, so players on an older version still share a run.

## A dungeon's look (`js/dungeons/<name>-view.js`)

```js
export default {
  look: {
    theme: { ... },          // over the numbers in scenery-themes.js DUNGEON_MOODS: hemi, key, sunEl, exposure, sat, contrast, vignette, bloom, bg, fog, fogTop, fogNear, fogFar (third / first person)
    hero: ['#ffecd2', 5.8],  // the light you carry
    light: { power, reach, ambient: '#102030', real: 16, realReach: 13, steady },   // the lamps: baked strength and reach, the faint light everywhere, the strength of the real ones
  },
  surfaces: {                // each: { surface: a name from surface-list.js, color, ...GLSL }, or { material: ctx => Material } to replace it outright
    floor: { surface, color, color2, fragment, rough, emissive, light, pars, uniforms, params },
    wall: { surface, color, low, profile: (x, y01, z, along) => metres out of (+) or into (-) the rock, ... },
    cap: { surface, color, dark, rough }, ceiling: { surface, color, ... },
    pit: { depth, top, deep, glow, glowI, level (a fluid this many metres down, e.g. -0.6, in place of a deep hole), fluid: ctx => Material, ... },
  },
  models: { <prop or lamp name>: ctx => [{ geometry, material, cast, receive, tint, order }] },   // or 'name of a kit prop' (scenery-scatter.js)
  bridge: (ctx, bridge) => Object3D,
  extraLights: (floor, rng) => [{ x, z, y, color, power, reach, steady }],                        // glowing things light the cave too
  build: ctx => ({ update(dt, { hero, camera, time, above }), dispose() }),                       // everything else: ceilings, mist, waterfalls, set pieces, motes
};
```
GLSL hooks run inside a MeshStandardMaterial: `fragment` changes `diffuseColor`, `rough` changes `roughnessFactor`, `emissive` adds to
`totalEmissiveRadiance`, `light` runs after the lights (`reflectedLight`). You have `vCave` (world position), `caveField(vCave.xz)`
(metres to rock, pit, special ground), `caveNoise(vec2)`, `caveLight(p, n)`, `uHero.xy`, `uTimeC`, `uCut`, `vCaveN` (walls: the way they face).
`ctx`: THREE, floor, r (seeded random: never Math.random), noise(x,y,z), material(opts, params), lit(material, opts) (**put it on every material you
make, or it will not be lit by the lamps**), instances(name, parts, items, { cast, chunk }), mesh(...), fill(k => value) (a mesh where the value is > 0),
runs(mesh) (its outline), add, own, keep (freed with the scene), ceilingAt(x, z), kit(name, items), lamps, low (weak machines: use half as much), parts (the base meshes).

Seen two ways: from above (`above`: no ceiling, walls on the camera's side cut down to a kerb) and from the ground (full walls, ceiling). Both must
look great. From above every cave material opens by itself round the hero where it would hide him (`solid: true` on it: never). Things that hang from the ceiling are hidden or faded from above unless they clearly read as hanging (a few big ones at the back wall are fine).
Nothing tall may hide the hero from above: keep tall things against walls that face the camera, or give them the cut (`cut: true` with an `aN` attribute).

### What every cave has by itself, and how to change it
Without a `<name>-view.js` a cave still has shaped rock, baked shadows, bridges, doors and a portal. Each can be tuned, replaced or left out:
- Light. `look.light` also takes `bounce` (0.32) and `bounceColor` (what the floor throws back), `rim: [color, strength]` (the edge light on people only),
  `fill` (1; 0 = the middle of great rooms stays black) and `fillColor`, `shaft` (colour) and `shafts: false`. A light in `extraLights` with `real: false` is only baked: use it for
  the many small glows, the few real lights go to the strongest near the hero and fade in and out by themselves.
  Props cast baked shadows and dark contact rings on the floor from their `r` in the spec.
- `surfaces.wall`: `skirt` (rubble at the foot, 0 to 2, default 1), `pilasters: false` (built halls), `rows` (14 points up the wall), `uv: true` (use the uv: metres along and up, not projected).
  A `profile` of your own replaces strata, overhangs and pilasters. Its hollows are darkened for you except in built halls.
- `surfaces.pit`: `mist: false` leaves out the drifting sheets, `glow` and `glowI` light the deep. A pit with a `level` gets moving water in `glow`'s colour.
- `look.portal`, `look.exit`, `look.door`: the colours of the way home, the way out (dark until the last boss falls) and the doors of lairs and boss.
  `portal(ctx)`, `exit(ctx)`, `door(ctx, d)` beside `bridge` in the pack replace them: return an Object3D (you place it), or `{ update(time, dt, ...) }` after `ctx.add`
  (exit: `update(time, dt, open)`, door: `update(time, dt, hero, above)`), or set them to `false`. The feet of portal and exit are solid in the layout: keep yours there
  (portal +-1.42 m, exit +-1.75 m across). `ctx.gates.doors`: { x, z, rot (the way in), w, boss, room }. `bridgeKind: 'plank' | 'stone'` picks the kind of bridge.
  The portal, the way out and the tops of the doors go thin when they stand between the camera and the hero (`thinner` in js/cave-bits.js).
  `ctx.gates.seen.portal` and `.exit` say how solid they are now, 1 to 0.14: whatever you hang on an arch should follow that number.
  Their glow is set against `theme.exposure` (`glowGain`), so do not dim or brighten them for a light or dark dungeon.
- `ctx.wallRuns`: { runs, O }, the lines the walls were built along, for things set into a wall.
- `ctx.points([{ x, y, z, s, color, k }], 'FLAME' | 'MOTES' | 'glow')`: flames, drifting motes and soft halos that are right in all three cameras.
- GLSL has `caveSolid(xz)` too: metres to the nearest thing that stands on the floor (contact dirt, puddles round a pillar).
- What is added while the dungeon is built throws a shadow only within 11 m of the hero (17 from above). Set `castShadow` yourself every frame to decide otherwise.
- What you add with `ctx.instances` and `ctx.mesh(..., { chunk })` is not drawn when it lies round a corner in third and first person; one big mesh of your own always is.

### What makes it good
- One strong idea a room, seen at once; rooms differ (den, lair, gulf, side, boss each have a set piece). The boss room is a stage: something huge and unforgettable.
- Light tells you where to go: pools of light and real darkness between them, two hues against each other (warm against cold), glowing things that light what is near them.
  The hero, the monsters and the loot stay easy to read. Floors are quieter and usually darker than what stands on them. Nothing blown out, nothing pure black in the open.
- Shapes with big, medium and small detail; edges where wall meets floor are dressed (rubble, frost, roots, fungus) so no seam shows. No plain noise-blobs, no obvious repeats.
- Something always moves: drips, motes, steam, flicker, glow that breathes, things that react to the hero.
- Budgets for one dungeon: at most 260 draw calls and 900k triangles in a picture on high, build under 700 ms, no texture bigger than 1024 (make small ones in code); `low` uses half.
- Surfaces in the library first (docs/ART-2.md). Models: geometry in code, or GLB from Sculta / Blender with sources in `tools/art/`.

## What the ground does (`js/hazards.js`, pure)
`surfaceAt(floor, x, z)` -> the kind underfoot, else null. `ice` (Freezer Aisle: you keep sliding, turning takes time, monsters of the cave do not mind),
`mud` (Root Cellar: slower), `spores` (Fungal Deeps: puffs that sting and glow), `bones` (Bone Pantry: they crunch and wake what is near), `embers`
(Ember Warehouse: they burn), `lint` (Lost & Found: soft and slow, static shocks), `wax` (Grand Closing: polished, a little slippery). The kind is `floor.surface.kind`.

`createGround(floor, world, opts)` is one run's rules (`G.haz`): `under` (what the hero stands on, 'bridge' on a clear one), `seen`, `noise` 0..1, `puffs`, `carts`. It writes
`e.skid` 0..1 (sliding: `js/chars.js` skates), `m.sleeping`, auras with `ground: true`, and events `{ type: 'ground', what, x, z }` that `js/hazards-view.js` draws and
`js/audio.js` plays. All numbers are in `TUNE`. In a shared run hero effects are local; blows, stuns and waking on a `puppet` go to its owner through combat.js and `world.share` (`opts.remote` / `remoteWake` replace that), effects
on monsters are applied by whoever runs them. A pack without `floor.fragment` or `floor.material` gets a plain look for its special ground from `js/ground-look.js`.
Checks: `node tools/hazards.test.mjs [--feel]`, `node tools/hazards-check.mjs --d ice,bridge,wax,mud,lint,embers,spores,bones --modes classic,third,first --out <dir>`.

## Cameras (`js/camrig.js`)
`RIG.mode` classic | third | first, `RIG.setMode(m)`, `RIG.look(dx, dy)`, `RIG.heading` [x, z] forward on the ground. One camera object: `isOrthographicCamera` tells the lens.
V cycles the modes, holding Alt turns the camera with the mouse in every mode. Movement follows the camera.

## Quests (`js/dungeon-quests.js`)
`questsFor(inst, D)` -> 2 or 3 quests picked by the run's seed from the 3 or more written for that dungeon; objects are placed with
`pickSpots` (always reachable) or carried by spawns (`nid`). Kept in `inst.quests`; the same for everyone who shares the seed.

Files: `js/dungeon-quests.js` the jobs and their rules (pure: `applyQuestEvent(inst, event)` is the only way `inst.quests[i].state` changes),
`js/dungeon-quests-run.js` what the hero does with them (`G.dq`: prompts, channels, carrying, the arrow, pay), `js/dungeon-quests-view.js` the things
in the world (`assets/blockout/dun_quest_props.glb`, built by `tools/art/quest_props.py`), `js/ui-dungeon-quests.js` the card, the panel and the log.

Playing them together (`js/dungeon-share-jobs.js`): `G.dq.onEvent` hears every event of this player and the others get it at once; the host also sends how every job
stands every 1.5 s, and `G.dq.adopt(q, state, { quiet })` makes it so here (a wave, a wall, the pay). A new field in `state` has to be added to `pack` / `unpack` there and to
the list in `adopt`. Everyone is paid by their own game, once a run (`char.flags.dunPaid`), for what was done while they were in the run; the chest is for who was there for
all of it. What somebody carried when they left lies where they were last seen. Spawns with `hold` sleep until their quest wakes them.

Pay goes through `claim_loot` like any loot: no server change. Checks: `tools/dungeon-quests.test.mjs [seeds]`, `tools/dungeon-quests-play.mjs` (every
kind in the real game, no browser), `tools/dungeon-quests-check.mjs --kinds free,gather` (in a browser), `tools/dungeon-quests-server.test.mjs` (PGlite).

## Sharing a run (`js/dungeon-net.js` the wire, `js/dungeon-share.js` `G.share`)
The seed makes the same dungeon for everyone. One player hosts: their game runs the monsters and streams them. The others show puppets
(`ent.nid` is the spawn's number, the same everywhere). Each player's own game owns their hero; damage, crowd control and heals go to whoever
owns the target. Experience and loot are each player's own. If the host leaves, the next player takes over from the last picture.
- `ent.puppet`: owned by somebody else. Do not move it, hurt it or give it auras yourself; go through combat.js (dealDamage, applyCC, addAura, heal
  ...), which sends it to the owner. A hazard with `puppet` is drawn here and hurts at the host's.
- Anything that decides something for the whole dungeon (a boss script, a wave, a reset) runs only when `G.share.hosting` (true when alone).
  `G.share.extra(name, read, write)`: a small piece of plain state from the host to all every 1.5 s, and to whoever takes over or comes late. `onReset(fn)`: a wipe.
  `tell(name, data)` / `hear(name, fn)`: something that happened, once for everybody, also for those who come later. Check the data in `fn`: it is from the net.
- New monsters: `F.makeMonster` on the host is enough. Monsters every client makes itself (a held wave) need the same `nid` everywhere, under 1000.
- A death pays through `onMonsterDeath` on every client that was near; `ent.unpaid` means it does not pay this player.
- The group's fake for tests: `createGame({ share: { plug, direct, now, timers } })` (tools/share-lab.mjs; tools/share.test.mjs, tools/share-jobs.test.mjs), `__ad.group(me, name, others)` (tools/share-check.mjs).
- A dungeon entered before there was a group is offered as soon as there is one, as it stands (`solo` in dungeon-share.js). When a group ends, each keeps the run and
  goes on alone; formed again, they find each other in it. Look up a word from the net with `entry(table, word)`, never `table[word]`.
- Change what is on the wire: raise `PROTO` in dungeon-net.js, so old and new pages refuse each other politely.
- On a PvP server the card only lets you in from the door (the server moves nobody through a gate they are not at); elsewhere from anywhere.
