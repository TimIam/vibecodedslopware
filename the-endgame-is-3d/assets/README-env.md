# Clearing scenery and props: `env.glb`, `props.glb`

Built by `blender/env.py`, which uses the shared helpers in `blender/common.py`. Everything is procedural and seeded, so a
rebuild gives the same meshes. Never hand-edit the GLBs.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env.py          # writes env.glb + props.glb (~4 s)

# preview renders (not used by the game). Paths are outputs; add `save <file.blend>` to keep the staged scene
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- stage  <out.png> 1920x1080  # Level 1, game camera
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- hero   <out.png> 1920x1080  # low cinematic angle
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- lineup <out.png>            # env assets in a row
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- props  <out.png>            # props in a row
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- closeup <out.png> rockA,cairn 45 [targetZ]
```

## Conventions (same as SPEC.md)

- 1 unit = 1 world px. Each object is a separate node at the origin. Pick them out by name and clone or instance them.
- Origin: at the ground contact, centred in X and Z, for everything except the projectiles (`arrow`, `frost_bolt`,
  `shadow_bolt`), which are centred on their middle.
- Facing: long items and projectiles point along **+X** (three.js), so `rotation.y = -angle` for a world angle
  `atan2(dy, dx)`.
- Colour: every mesh has `COLOR_0` (soft AO, a light-to-dark gradient and small hue shifts, mostly 0.5–1.1) and every
  material has a plain `baseColorFactor`. three.js multiplies them (`vertexColors` is on by default for meshes with
  COLOR_0). If you swap in toon materials, keep `vertexColors: true` and copy `material.color`. To tint by role, change
  `material.color`.
- **Foliage normals are bent on purpose.** Oak crowns, bushes and pine tiers have normals pointing away from the crown's
  centre. Grass and flower stems have normals pointing mostly up. This way they shade as one soft volume, like a
  painted tree, instead of every lump and blade shading on its own. Keep the GLB normals: **do not call
  `computeVertexNormals()`** on them. Grass and flowers look best lit flat or nearly flat, and they should not cast
  shadows.
- Materials are named by role and shared across objects:

| material | colour | used by |
|---|---|---|
| `stone` | #c2b79c | rocks, standing stones, cairn, gravestone |
| `moss` | #7a9a45 | moss caps and moss at the bottom of stones. On the standing stones COLOR_0 makes the cap on the slanted top bright and a touch yellow (up to ~1.15) and the moss at the foot deeper, so the henge reads as warm stone with moss from the game camera |
| `lichen` | #d6cf8a | pale lichen patches on standing stones |
| `bark` | #6b4a33 | trunks, rockB's sapling |
| `leaf` | #7bb35c | oak crowns, rockB's sapling leaves |
| `leaf_pine` | #4d8a52 | pine tiers |
| `leaf_bush` | #79ad58 | bushes |
| `grass` | #9cc95e | grass tufts, flower stems, the tuft on rockA |
| `petal_white` / `petal_yellow` / `petal_pink` | #fbf6ea / #f6e08a / #f2b8c6 | flowers, the blossoms on bush_3 |
| `flower_center` | #f2b53c | flower centres |
| `metal`, `metal_dark`, `gold`, `wood`, `leather`, `leather_light`, `cloth_red`, `feather`, `gem` | 2D LOOT_COL values | loot |
| `frost`, `frost_core` | #bfe6ff, white, **emissive** | frost bolt |
| `shadow`, `shadow_core` | #5a2f86, #1b0f2a, **emissive** | shadow bolt |
| `stone_dark` | #8a8574 | carved cross on the gravestone |

## env.glb

Sizes are width (X) × depth × height in world px. Jitter is a suggestion for the engine.

| object | size | tris | notes / jitter / instancing |
|---|---|---|---|
| `rockA` | 10.8 × 8.9 × 7.4 | 1.45k | ROCK, at A (92, 98). A big round old boulder with a thick moss cap like a beret, a grass tuft and two white daisies on top, and a pebble at its foot. Place once, yaw about 0.3. |
| `rockB` | 9.2 × 8.3 × 7.7 | 2.8k | OTHER ROCK, at B (228, 98). A taller boulder split down the middle, moss on its shady side, and a crooked little sapling growing from the crack. Place once, yaw about -0.2. |
| `stone_tall` | 2.6 × 1.0 × 6.5 | 1.3k | Henge menhir. Its broad face runs along local X. Scale 0.9–1.1, yaw jitter ±0.25. Instance it. |
| `stone_short` | 2.5 × 1.0 × 4.7 | 1.3k | Same, shorter, leaning the other way. Instance it. |
| `cairn` | 4.3 × 3.5 × 3.8 | 560 | A stack of seven flat pebbles, moss at the bottom. Random yaw, scale 0.95–1.1. Instance it. |
| `pine_1..3` | 14 × 14 × 24 / 14 × 14 × 29 / 18 × 17 × 33 | 0.7–0.9k | Layered conifers, 6–8 drooping scalloped tiers. Random yaw, scale 0.85–1.15. |
| `oak_1..3` | 15 × 14 × 17 / 17 × 17 × 20 / 19 × 19 × 23 | 3.1k | Billowing cloud-lobe crowns, wider than they are tall, a stout trunk with root flares. Random yaw, scale 0.85–1.15. |
| `bush_1..3` | about 3–4 × 2–2.5 | 0.7–1k | Soft lumpy shrubs. bush_3 has pink blossoms. Random yaw, scale 0.9–1.6. Instance them. |
| `flowers_1..3` | about 2 × 2 × 0.9 | ~260 | Clumps of 9 flowers with leaf blades: white, pale yellow, soft pink. Scatter them in drifts. Random yaw, scale 0.9–1.4. InstancedMesh. |
| `grass_tuft_1..3` | 1.6 × 1.9 × 1.2 / 1.3 × 1.2 × 1.0 / 2.1 × 2.4 × 1.5 | 45–90 | Blade fans for instancing (thousands). Random yaw, scale 1.0–1.9. For wind sway, bend by `(position.y / height)^2` in the vertex shader; the base stays planted. |

Not exported: the ground. The staging scene paints its own meadow with vertex colours. The engine should do the
same: palette #55863a → #76a84a → #9cc75c → #c6dc7a in broad soft washes. Make the path, distance < 5.2–7.8 from the
A–B segment, warm dirt (#b39466 → #dcc69a), with a pale trampled verge (#b9cf7a) about 6 px wide around it, a darker
cool forest edge (#3d5e3a) under the tree line, and drifting cloud shadows that multiply by about (0.7, 0.68, 0.8).

### Placing Level 1 (as `levels/clearing.js` does; `env_stage.py` `stage()` is a working Python copy)

```js
// ring = leashRing(m, 60, 9) (port it from clearing.js); world (x, y) -> three (x, 0, y)
ring.forEach((p, i) => {
  const x = Math.round(p.x), y = Math.round(p.y);
  if (x < 3 || x > 316) return;                 // 2D also skips y < 40 || y > 160, which drops the whole top row (HUD room)
  const kind = i % 4 === 2 ? 'cairn' : i % 4 === 0 ? 'stone_tall' : 'stone_short';
  // stones stand along the outline: broad face (local X) along the tangent
  const yaw = kind === 'cairn' ? hash(i, 7) * TAU : Math.PI / 2 - Math.atan2(p.ny, p.nx) + (hash(i, 5) - 0.5) * 0.5;
  place(kind, x, y, yaw, 0.9 + hash(i, 9) * 0.2);
});
let k = 0;
for (const p of leashRing(m, 74, 15)) {
  const out = 4 + hash(k, 9) * 8, x = p.x + p.nx * out, y = p.y + p.ny * out;
  k++;
  if (x < 6 || x > 314 || y < 46 || y > 156) continue;   // the 2D filter: only the two round ends get trees
  place((k % 3 ? 'pine_' : 'oak_') + ((k * 7) % 3 + 1), x, y, hash(k, 3) * TAU, 0.85 + hash(k, 4) * 0.3);
}
```

- `hash` is `art.js`'s `hash`; import it rather than copying it.
- The 2D filter on the henge drops the top straight of stones (y = 38 < 40) because the HUD covers it there. In 3D the
  camera sees the whole ring, so the staging render keeps it (`full_ring=True`). That is a call for the renderer.
- In 2D the clearing is framed by a ring of tree canopies at the screen edge (`makeForeground` in render.js). The
  staging scene does the same: a mixed forest (about 62% pines) on everything outside the field and within 26 px of
  its edges, at least 92 px from the path. The near (south) side gets only bushes, so nothing hides the bottom of the
  henge from the 3/4 camera. Bushes hug the inside of the tree line (64–100 px from the path).
- The staging camera targets (160, 0, 96) at 55° down, 365 units away, with a 40 mm lens at 16:9. That frame shows
  the whole henge with the tree line round it.

## props.glb

Loot is modelled in its **resting pose on the ground**. Helm and boots stand upright; everything else lies flat. The
origin is at the ground contact, long axis along +X. A spin while flying through the air is up to the engine.

| object | size | notes |
|---|---|---|
| `sword` | 4.4 × 1.7 × 0.4 | steel blade (point +X), gold crossguard and pommel, leather grip |
| `axe` | 4.4 × 1.8 × 0.3 | curved wooden haft, bearded steel head at +X with the bit toward -Z in three (world north) |
| `helm` | 2.8 × 2.8 × 2.7 | round kettle helm with a gold rim and crest, nose guard toward +X, a red plume |
| `shield` | 3.2 × 2.4 × 0.6 | red heater shield lying face up, gold rim and cross, point toward +X |
| `chest` | 2.8 × 3.1 × 0.8 | breastplate lying face up, neck toward -X, gold collar, shoulder caps and hem |
| `staff` | 5.3 × 1.0 × 0.9 | gnarled wooden staff with a curl holding a teal gem (slightly emissive) at +X |
| `boots` | 1.8 × 2.2 × 1.4 | a pair, standing side by side, toes toward +X |
| `coin` | 0.8 dia × 0.1 | gold disc |
| `arrow` | 4.1 long | **centred**; steel head at +X, white fletching at -X |
| `frost_bolt` | 3.0 × 1.0 × 1.0 | **centred**; ice crystal pointing +X with small shards round its tail; emissive |
| `shadow_bolt` | 3.2 × 1.6 × 1.6 | **centred**; dark violet orb at +X with a twisting comet tail; emissive |
| `gravestone` | 3.1 × 2.9 × 3.6 | arched headstone, face and carved cross toward +X, moss at its foot, a low grass mound in front. Optional: for corpses if you want them |

Sizes are a little larger than the 2D 4–5 px loot sprites so they read from the 3/4 camera. Scale 0.8 if they crowd
the corpses.
