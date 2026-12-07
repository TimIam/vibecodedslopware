# The horse rider, his horse, and the pets

Built by `blender/riders.py` (no hand edits). Rebuild from the worktree root:

    "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/riders.py
    # only some:            ... riders.py -- --only rider,horse
    # with preview renders: ... riders.py -- --preview <dir>   (turnarounds, key poses, a face close-up, and the
    #                       rider re-imported from the GLBs and seated on the horse, galloping: also an export check)

Dev viewer (three.js, toon materials, all clips at once): `/the-endgame-is-3d/tools/view-riders.html`
(`?t=0.3` freezes every clip at 0.3 s, `?cam=side`, `?horse=idle`, `?pet=attack`, `?clips=idle,climb`).

| file | what | tris | bones | size (px) |
|---|---|---|---|---|
| `rider.glb` | the quiet man: wide felt hat, long tan coat, teal scarf, straight sword | 2.1k | 13 | 6.7 tall with the hat |
| `horse.glb` | a round chestnut with a dark mane, cream socks and blaze, teal blanket, saddle | 3.7k | 14 | 8.8 long, 6.6 tall at the ears |
| `pet.glb` | the hunter's beast: a fox-badger, brown back, cream belly, big round ears, bushy tail | 2.1k | 8 | 4.3 long, 3 tall |
| `voidwalker.glb` | the warlock's voidwalker: a hunched blob shading from violet-blue on top to deep navy at the scalloped hem, two big pale glowing eyes with white catch-lights, a soft violet ember in its belly, heavy fists | 2.1k | 7 | 4 tall |
| `imp.glb` | the warlock's imp: a red ember-goblin, orange belly, black horns, yellow glowing eyes, a flame in its right hand | 1.2k | 8 | 2.9 tall |

The pet files are named `pet` / `voidwalker` / `imp`, matching `u.cls` and what `js/assets3d.js` loads
(`models.pet[cls]`). Each file is one armature + one skinned mesh (rigid skinning: every part follows one bone).
Units and axes follow SPEC.md: 1 unit = 1 world px, each model faces +X, origin at the ground under its middle, so
three.js `rotation.y = -face`.

## Clips (30 fps; glTF stores seconds)

Every clip keys every bone (rotation, location, scale), so cross-fades leave nothing stale. Non-looping clips end on a
pose meant to be held: play them with `clampWhenFinished`.

**rider.glb**

| clip | length | loop | origin / use |
|---|---|---|---|
| idle | 2.0 s | yes | standing, feet on the origin, sword lowered |
| walk | 0.8 s | yes | on foot, back to the horse (`tohorse`). See "Pace" below |
| ride | 0.4 s | yes | **origin = the seat** (his crotch). Leaning in, sword raised, reins in the left hand; the bob matches one gallop stride |
| climb | 0.8 s | yes | **origin = where his belly meets the fur**, lying along the back, facing +X (the way he climbs), hand-over-hand |
| attack | 0.6 s | no | the stab into the weak spot, from the climb grip: rears up (0.2 s), drives the sword down (0.3 s), back to the grip. Same origin as climb |
| fall | 1.0 s | no | flung: tumbles backward through the air (up to 2.4 high at 0.23 s), lands flat on his back centred on the origin, holds. Covers `flung` + `stun` |
| death | 1.2 s | no | staggers, knees give, falls on his face centred on the origin, holds |

**horse.glb**: `idle` 2.4 s loop (breathes, lowers its head to graze, tail swish), `gallop` 0.4 s loop (rotary gallop), `death` 1.5 s (rears its head, goes
down on its side, holds).

**pet.glb**: `idle` 2 s, `walk` 0.4 s (trot), `attack` 0.6 s (crouch and lunge-bite,
peak at 0.3 s), `death` 0.8 s (flops on its side).
**voidwalker.glb**: `idle` 2 s (hovers, wobbles), `walk` 0.9 s (lumbering glide), `attack` 0.7 s (wind-up, right
haymaker at 0.33 s), `death` 1.2 s (sags, then melts into a flat puddle).
**imp.glb**: `idle` 1 s (hops in place), `walk` 0.4 s (scamper), `attack` 0.7 s (winds the flame back, throws at
0.43 s), `death` 0.9 s (pops up, falls on its back).

## Attachment points

- `horse.glb` has an empty **`seat`** parented to the `saddle` bone, axis-aligned at rest, at the saddle's top (4.81
  above the ground at rest; it bobs with the gallop). Mount the rider with
  `horse.getObjectByName('seat').add(riderRoot)` and play `ride`: he then sits in the saddle, faces the horse's way and
  rides its bob. Without the empty: rider at the horse's x/z, height 4.81, yaw = horse face.
- `imp.glb` has an empty **`hand`** on `arm_R` at the flame: where the fireball should leave.

## Notes for render3d.js (the current placeholder code needs these changes for the real models)

- Mounted: `syncRider` puts the rider at h = 5.6; with `ride` the seat is the origin, so use the `seat` empty (or 4.81).
- Climbing: the `climb` clip already lays him along the back, so drop the extra `pitch = 0.5` and the `+ PI/2` yaw for the
  real model; yaw him toward the sigil (boss-local (-4, 0)) or along `b.face`. h = the back's height under him (15.5 is
  about right for the boss).
- Flung/stun: the `fall` clip already tumbles and lays him down, so drop `roll = PI/2` and the parabola height for the
  real model (the clip has its own arc; keep only the x/y from the game).
- Attack: `hooks.rider` checks `state === 'climb'` before `u.stab`, so the stab never shows. Play `attack` (restart it)
  when `u.state === 'climb' && u.stab > 0`, else `climb`.

## Pace

At timeScale 1 the feet match a natural pace of about: rider walk 6 px/s, horse gallop 15 px/s, pet trot 6 px/s, imp
scamper 4 px/s (the voidwalker glides, no feet). The game moves everyone much faster than that for their size (rider
30, horse 64, pet 40, imp/voidwalker 30 px/s), so matching the feet exactly would look frantic. Suggested: timeScale =
clamp(speed / natural, 1, 2.5), and accept a little foot slide. The rider's `ride` and the horse's `gallop` are both
0.4 s: give them the same timeScale so his bob stays with the horse.

## Materials (named by role, Principled base colour, no textures, COLOR_0 = a soft top-lit white)

- rider: `cloth_main` (the coat, tan `#d8c39a` = PAL.tan, the class colour: tint/flash this), `cloth_trim` (teal scarf,
  hat band, coat hem), `cloth_dark` (trousers), `skin`, `hair` (also brows and moustache), `eye`, `hat`, `leather`
  (boots, belt, gloves, grip), `brass` (buckle, buttons, guard, pommel), `metal` (the blade).
- horse: `fur` (chestnut `#7c5236`, a little lighter than the 2D `#5a3d29` so the toon steps read), `mane`, `sock`,
  `hoof`, `muzzle`, `ear_in`, `eye`, `eye_hi`, `leather`, `cloth_trim` (teal blanket, matches his scarf), `brass`.
- pet: `fur` (`#8a5a32` = PAL.brown, its class colour), `fur_light`, `fur_dark`, `ear_in`, `nose`, `eye`, `eye_hi`.
- voidwalker: `void` (`#5260d4`) and `void_hi` (`#7d8cf2`) are the lit top colours; COLOR_0 takes them down to deep navy at the hem (one gradient over the whole body, lighter where it faces up). `void_dark` (the face hollow), `glow` (emissive pale blue eyes), `glint` (emissive white catch-lights), `void_glow` (emissive soft violet belly ember, #a99cff).
- imp: `skin` (red `#d8473a`), `belly` (orange), `horn` (ink), `mouth`, `glow` (emissive yellow eyes), `flame`
  (emissive, the flame in its hand: hide it, or keep it small, except while `u.cast > 0.3`, as the 2D game shows it).

## Budget

The rider (2.1k) and horse (3.7k) are over the ~1.5k per-hero target; there is only ever one or two of each, so this is
cheap. Lower the `seg=` values in riders.py to trim.
