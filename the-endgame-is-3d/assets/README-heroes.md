# Heroes: hero_<class>.glb

Built by `blender/heroes.py` (no hand edits). Rebuild from the worktree root:

    "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/heroes.py
    # or only some: ... --python the-endgame-is-3d/blender/heroes.py -- mage warlock

Preview renders (they also re-import every GLB, so they double as an import check):

    blender --background --factory-startup --python the-endgame-is-3d/blender/heroes_preview.py -- <outdir> [lineup|poses|all] [clip,clip]

## Layout: one GLB per class

`hero_warrior.glb`, `hero_priest.glb`, `hero_druid.glb`, `hero_rogue.glb`, `hero_berserker.glb`, `hero_paladin.glb`,
`hero_mage.glb`, `hero_warlock.glb`, `hero_hunter.glb`.

Each file holds one skinned mesh `hero_<class>` and one armature `hero_rig`. Every file has the same rig: the same 10
bones, names, hierarchy and the same nine clips, so one code path handles them all. Only the warrior's rig is
scaled 1.08× (the tank is a bit bigger, like its 3 px body in 2D). Treat each file as a whole character, and
clone it per unit with `SkeletonUtils.clone`.

Bones: `root` (feet, the death fall pivots here) > `hips` > `chest` > `head`, `arm_L` > `hand_L`, `arm_R` > `hand_R`;
`hips` > `leg_L`, `leg_R`. Skinning is rigid: each part follows one bone. Weapons, shields and staffs are part of the
mesh and ride on `hand_R` / `hand_L`. The hunter's bow is on `hand_L` and the warrior's shield on `hand_L`.

Units and axes follow SPEC.md: 1 unit = 1 world px, the model faces +X, the origin is at the feet, about 6.3 tall
(warrior about 7.1, the mage's hat tip 8.4). three.js: `rotation.y = -face`.

## Clips (24 fps)

| clip | frames | loop | notes |
|---|---|---|---|
| idle | 0–48 | yes | breathing, a slow sway |
| walk | 0–24 | yes | |
| run | 0–16 | yes | fleeing: leaning, hands flung over the head |
| attack_melee | 0–18 | no | the hit lands at frame 9 (0.375 s). Rogue/berserker slash with both hands (frames 7 and 10) |
| attack_ranged | 0–20 | no | release at about frame 9–12. Hunter: bow draw. Casters: a staff thrust and an open palm |
| cast | 0–24 | yes | a channel: both hands forward, floating a little (drain beam, frost/shadow bolt wind-up) |
| heal | 0–24 | yes | arms raised high, face up |
| stunned | 0–24 | yes | dizzy head wobble (the engine draws the stars) |
| death | 0–24 | no | knocked flat on the back. Clamp on the last frame (`clampWhenFinished`) |

Every clip keys every bone (rotation, location and scale) on every key, so cross-fading never leaves stale
transforms behind.

## Materials (named by role, Principled base colour, no textures)

- `cloth_main`: the class colour, exactly the 2D PAL entry (warrior steel `#a9b4c2`, priest white `#f2efe2`, druid
  orange `#e8892e`, rogue yellow `#e8d23a`, berserker red `#d8473a`, paladin pink `#ee8fbf`, mage blue `#5b8cff`,
  warlock purple `#a463e0`, hunter green `#58b84a`). Tint this for class colour, or flash it white or char it for
  burning.
- `cloth_trim` (a per-class accent), `cloth_dark`, `skin`, `hair`, `eye`, `eye_hi`, `blush`, `mouth`, `leather`,
  `boots`, `metal`, `gold`, `wood`, `leaf`, `fur`, `horn`.
- Glowing bits have emission set: `glow_frost` (mage crystal), `glow_shadow` (warlock orb), `glow_holy` (priest halo
  and wand, paladin gem), `glow_nature` (druid staff bud). Leave these unlit or add bloom.

Not every file has every material. Look them up by name, not by index.

## Silhouettes

- warrior: crested helm, big round shield, sword, plate
- priest: long bell robe, floating halo, sun wand
- druid: antlers, leaf mantle and crown, flowering crooked staff
- rogue: pointed hood, scarf mask, two daggers
- berserker: spiky red hair, headband, fur pauldron, two axes
- paladin: blond ponytail, circlet, cape, gold pauldrons, big hammer
- mage: tall bent hat with a wide brim, robe, frost-crystal staff
- warlock: hood with ram horns, robe, orb staff
- hunter: feathered cap, longbow, quiver, scarf

## Budget note

Each hero is 2.5k–3.5k triangles, above the ~1.5k target in SPEC.md, mostly from the round heads, hoods and
hats. A 40-man raid is about 130k triangles, which is fine for WebGL. To cut it down, lower the `seg=` values in
heroes.py.
