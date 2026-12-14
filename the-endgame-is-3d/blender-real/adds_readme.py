# The Endgame is 3D, real look: writes assets-real/README-adds.md from the GLBs on disk (blender-real/adds.py
# --readme), so the numbers in it are the real ones.

import os
from adds_kit import *        # noqa: F401,F403

WHAT = {
    'gnasher': 'a small shaggy brute, all underbite: the boss\'s own breed the size of a dog. Horn nubs, small yellow eyes under a heavy brow, a fence of teeth and two tusks, a mane of locks, clawed paws',
    'spitter': 'a rooted pod that spits: a ribbed gourd of a body, a snout ending in thick wet lips ringed with thorns, veined cheek sacs, two eyes on stalks with heavy lids, a sprout, sepals and roots',
    'necro': 'the necromancer: a tall gaunt figure in rotten aubergine robes, a deep cowl with only the dark and two green lights in it, bone hands, a crooked staff with a light in a claw of twigs, a skull on the belt cord',
    'skeleton': 'a dead villager: flat cap, red neckerchief, what is left of his trousers on a rope, one shoe',
    'skel_tank': 'from a warrior: dented helm with a nasal and the stump of a crest, rusted mail shirt, a gorget and one two-lame pauldron, the round board shield (iron rim and boss, old red paint) on the left forearm',
    'skel_melee': 'from a rogue / berserker / paladin: red headband with tails, a broad notched blade with the point snapped off, a leather pauldron and baldric, belt and torn kilt, a bracer',
    'skel_caster': 'from a mage / warlock / hunter: a rotten blue robe open down the breastbone, hood up, rope belt, a gnarled staff with a purple light in its claw',
    'skel_healer': 'from a priest / druid: a rotten green robe, a wreath gone half dry, a gold stole, a green light over the open left hand',
    'skel_rider': 'the Weird Guy\'s skeleton: his wide felt hat with the teal band, the teal scarf with its tail down the back, a leather apron, riding boots, a big knife',
    'skel_king': 'the Bone King: a tarnished crown (one point gone, two bent) with the red stone, rags of ermine on the shoulders, the red cape in tatters, the chain of office on the ribs',
    'skel_cow': 'a cow in bones: horns, tall spines over the shoulders, a barrel of ribs, hip hooks, cloven hooves, her collar and dented brass bell',
    'skel_pig': 'a pig in bones: a big wedge of a skull with a flat snout, tusks, a deep barrel, a tail that kept its curl, the apple',
}
HIT = TOON.HIT
LOOPS = {'idle', 'walk', 'run'}


def write(check):
    order = TOON.ORDER
    L = []
    A = L.append
    info, bad = {}, {}
    for k in order:
        p = os.path.join(ASSETS_REAL, 'add_%s.glb' % k)
        if os.path.exists(p):
            bad[k], toon, info[k] = check(k, p)
            info[k]['toon'] = toon
    A('# Adds, the real look: add_<kind>.glb')
    A('')
    A('The twelve creatures the boss and its necromancers raise, in the stylized-realism look (`docs/SPEC-REAL.md`, Round 2).')
    A('Built by `blender-real/adds.py` (no hand edits) with `adds_kit.py` (builder, finisher, previews), `adds_bones.py` (the')
    A('human skeleton, its rig and clips), `adds_gear.py` (what each skeleton wears and carries), `adds_beasts.py` (cow, pig,')
    A('gnasher, spitter), `adds_necro.py` (the necromancer, his rig and clips), `adds_readme.py` (this file, generated from')
    A('the GLBs on disk). They are drop-in twins of `assets/add_<kind>.glb`; `assets/README-adds.md` is the contract and')
    A('still describes the clips, the hit frames and which rules kind plays what.')
    A('')
    A('Rebuild from the worktree root:')
    A('')
    A('    B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"')
    A('    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/adds.py -- --out <scratch dir> --install --readme')
    A('    # only some: add --only gnasher,necro     stills: add --shots <dir> (per kind: _close.png, _poses.png)')
    A('    node the-endgame-is-3d/tools/manifest.mjs')
    A('')
    A('The script never writes straight into `assets-real/`: each file goes to `--out`, is read back and compared with its')
    A('toon twin (skin joints in order, bone hierarchy, clip names and lengths, socket names and the bones they hang on,')
    A('object names, one mesh), and only a file that matches is copied in by `--install`.')
    A('')
    A('## Files')
    A('')
    A('| file | what | size L x W x H (toon) | tris | materials | bones | bytes | matches toon twin |')
    A('|---|---|---|---|---|---|---|---|')
    for k, i in info.items():
        t = i['toon']
        A('| `add_%s.glb` | %s | %.1f x %.1f x %.1f (%.1f x %.1f x %.1f) | %d | %d | %d | %d | %s |' % (
            k, WHAT[k], *i['size'], *t['size'], i['tris'], len(i['materials']), i['bones'], i['bytes'],
            'yes' if not bad[k] else 'NO: ' + '; '.join(bad[k])))
    A('')
    tot = sum(i['tris'] for i in info.values())
    A('Budget (SPEC-REAL, Round 2): 2 000 to 3 000 triangles each. Sum of the twelve: %d (toon: %d).' % (
        tot, sum(i['toon']['tris'] for i in info.values())))
    A('')
    A('## Layout (as the toon files)')
    A('')
    A('One skinned mesh `add_<kind>` on one armature `add_<kind>_rig`, facing +X, +Z up in Blender, origin on the ground under')
    A('the middle, 1 unit = 1 world px. `COLOR_0` carries each part\'s tint, a ground-to-top gradient, blotches, rust on iron,')
    A('tarnish on gold, dust on cloth near the ground and baked ambient occlusion (0.36 to 1.0); on bone the occlusion is')
    A('tinted, so the hollows are dirty and the high spots old ivory (`bone` is `#d0c096`, not white). No UVs, no textures,')
    A('no `fur_len`. Nothing is double-sided: cloth, hats and mail are solid shells.')
    A('')
    A('## Rigs')
    A('')
    A('- **Bone names, order and hierarchy are the toon ones in every file** (checked from the GLB JSON). The cow, the pig, the')
    A('  gnasher and the spitter stand on the toon armatures unchanged: `blender/adds.py` is imported and builds the rig, every')
    A('  clip and the sockets; only the mesh is new.')
    A('- **The seven human skeletons** share one rig with the toon names, moved to adult proportions (the toon rig is built')
    A('  round a head a third of the figure): 6.5 to the crown, hip joints at half the height, a skull 1.2 times life size')
    A('  and every bone about 1.45 times as thick as life so they still read at 14 px. Rest positions: `hips` 3.3, `chest`')
    A('  3.85, `head` 5.42 (the atlas), `jaw` 5.56 (the hinge), `arm_*` 4.98 / y 1.06, `hand_*` 3.9 (the elbow), `leg_*` 3.2')
    A('  / y 0.5. The clips are the toon keys (`adds_bones.human_clips`): rotations unchanged, offsets scaled with the')
    A('  height, the rise from deeper, the crumble\'s pile laid out again for the longer bones. Same names, lengths, loops')
    A('  and hit frames.')
    A('- **The necromancer** has the toon names on a grown figure\'s proportions (the toon one is a hood as wide as its')
    A('  shoulders): `hips` 3.7, `chest` 4.6, `head` 6.3, `arm_*` 5.95 / y 1.2, `hand_*` 4.7, `leg_*` 3.5, `robe` 0.02. Hood')
    A('  top 7.9, its fallen peak and the staff\'s claw 8.3. Clips: the toon keys re-fitted (`adds_necro.clips`).')
    A('- Skinning: bone is rigid, one bone per piece (the death clips take a skeleton apart bone by bone). Cloth, mail and')
    A('  the gnasher\'s and spitter\'s bodies are blended (waist, shoulders, elbows, hems toward the legs, neck, leg tops).')
    A('- Weapons are modelled where the idle stance holds them and carried back to the bind pose: the staffs are planted')
    A('  upright on the ground at idle and lean in the bind pose. Judge them in the clips.')
    A('')
    A('## Clips (24 fps): names and lengths as the toon files')
    A('')
    A('| file | clips (frames) |')
    A('|---|---|')
    for k, i in info.items():
        A('| `add_%s` | %s |' % (k, ', '.join('%s 0-%d%s' % (c, round(t * FPS), ' loop' if c in LOOPS else '') for c, t in sorted(i['clips']))))
    A('')
    A('Hit frames (unchanged):')
    A('')
    for k in info:
        A('- `%s`: %s.' % (k, HIT[k]))
    A('')
    A('`spawn` rises out of the ground (the humans from 7.4 below, the necromancer 9.6), `death` crumbles, flips, deflates')
    A('or falls flat as in the toon files. In the crumble the long bones end lying on their sides; a blade or a staff may')
    A('end standing in the pile.')
    A('')
    A('## Sockets')
    A('')
    A('| file | node | parent bone | where |')
    A('|---|---|---|---|')
    A('| `add_necro` | `pip_1`, `pip_2` | `root` | 8.6 up, 0.8 left / right: as the toon file (the hood top is 7.9) |')
    A('| `add_necro` | `tip` | `hand_R` | the staff light: at idle 7.7 up, 0.8 forward, 1.7 to his right |')
    A('| `add_skel_caster` | `tip` | `hand_R` | the staff light: at idle 7.4 up, 1.2 forward, 1.6 to its right |')
    A('| `add_skel_healer` | `tip` | `hand_L` | the light over the left hand: at idle 4.2 up, 1.7 forward, 1.55 to its left |')
    A('| `add_gnasher` | `mouth` | `head` | the toon rig\'s (2.9 forward, 2.4 up) |')
    A('| `add_spitter` | `mouth` | `head` | the toon rig\'s (2.9 forward, 3.3 up) |')
    A('')
    A('The three `tip` sockets sit in the middle of their lights (checked in the GLBs: socket position at rest = centre of')
    A('the light\'s mesh) and are not rotated. **The toon twins\' `tip` sockets do not**: `blender/adds.py` places them while')
    A('the armature is already posed by the idle clip, so at rest they are about 3 units off their lights and carry a')
    A('rotation. Code written against the toon offset would be wrong here.')
    A('')
    A('## Materials (roles; the name decides the surface, `js/look3d.js`)')
    A('')
    for k, i in info.items():
        A('- `%s`: %s' % (k, ', '.join('`%s`' % m for m in i['materials'])))
    A('')
    A('- Kept from the toon files because the engine reads them: the gnasher\'s `fur`, `fur_belly`, `fur_dark` (tinted from')
    A('  the boss\'s coat ramp by `bakedTint`: the modelled shading survives, the mean becomes the ramp colour) and every')
    A('  emissive role, which stays its own draw: `glow_socket` (strength 2.2), `glow_eye` (2.6), `glow_spit` (2.0),')
    A('  `staff_tip` (caster purple 2.4, necromancer green 1.4), `hand_light` (2.4).')
    A('- Renamed against the toon files, to land in a surface family: the spitter\'s `blob*` are `skin_pod`, `skin_pod_dark`,')
    A('  `skin_sac`, `skin_wart` (skin), its `eye_white` is `sclera`, with a new `eye` (iris) and `horn_thorn`; the tank\'s')
    A('  shield face `cloth_trim` is `paint_shield` on `wood_shield`; mail is `metal_mail`; blades are `blade`; the rider\'s')
    A('  scarf is `cloth_scarf`. `hand_light` falls in the skin family by its name (it is emissive, so it hardly matters).')
    A('- `shade` (ground family, matte dark): the inside of the rib cage of the bare skeletons, the cow and the pig (the')
    A('  ribs read as bars on a mass, not as wire), and the void in the necromancer\'s cowl and sleeves.')
    A('')
    A('## What differs from the toon twins')
    A('')
    A('- Taller and narrower: the human skeletons are 6.5 to 7.1 tall (toon 5.4 to 6.2) and the necromancer is a man\'s')
    A('  width (4.4, toon 4.9 with a 3.2 wide hood). Footprints as the rules have them (r 2 / 2.5 / 3).')
    A('- `skel_tank` has no weapon in the right hand, as the toon one: it bashes with the shield.')
    A('- `skel_king` wears no breastplate (toon: a gold one): crown, ermine, cape, chain. `gold_hi` is still the crown tips.')
    A('- The spitter\'s eyes are smaller (0.6 across on a 7 wide pod; toon 1.0).')
    A('- Material lists are longer (9 to 15 roles; the engine merges all but the emissive ones into one draw).')
    A('')
    A('## Checked')
    A('')
    A('- Every file against its toon twin from the GLB JSON (see the last column above).')
    A('- In the engine, real look, `tools/scenes.mjs --look real --gpu --run blender-real/adds_scene.js`: all twelve spawned beside the boss,')
    A('  idle, walking, attacking / casting, dead (the death copy), close and at the game\'s own camera: `"errors": []`,')
    A('  nothing missing, every kind loaded from `assets-real/`. The same scene in the toon look for comparison.')
    A('- Draw cost of that scene (boss + 12 adds on Level 1, 1280 x 720): 294 calls, 1.985 M triangles in the real look. An')
    A('  add is one draw plus one per emissive role, as its toon twin; the twelve together are 32 k triangles (toon 14 k).')
    A('')
    A('## Weak spots')
    A('')
    A('- At the game\'s own camera an add is 10 to 14 px tall. The robed ones, the tank (shield), the rider (hat), the king')
    A('  (cape), the gnasher and the spitter read by colour and mass; the bare skeleton and the bone blade are faint against')
    A('  light grass (pale thin shapes, no outline): fatter bones would stop looking like bones.')
    A('- One-bone legs (the toon rig has no knee): the skeletons walk stiff-legged. One-bone legs on the cow and the pig')
    A('  too: the drawn joints do not bend.')
    A('- The pig stands on the cow rig squashed, as in the toon file: long in the leg for a pig.')
    A('- Cloth is not simulated: capes, robes and the scarf swing only with the bones they are weighted to. In the crumble')
    A('  robes and mail stretch between the falling bones and end as a heap.')
    A('- The gnasher\'s coat is modelled locks, not shells: beside the boss\'s shell fur it is coarser.')
    A('- Mail is a plain shell with a faint ring pattern in the vertex colours; no links.')
    A('- `death` leaves a few parts a hair into the ground, as the toon clips do.')
    A('')
    A('## Needs from the engine')
    A('')
    A('Nothing is required: the files load and play through the existing add path. Would help:')
    A('')
    A('- `world3d.js` draws the caster\'s and the healer\'s cast flash at a fixed 5.6 up and 1.5 forward. The lights are at')
    A('  the `tip` sockets (`v.tipO`, already looked up): use it for those two kinds as for the necromancer.')
    A('- Adds are drawn at scale 1 and heroes at 1.15. A raised hero\'s skeleton is 6.5 against his 7.4: fine as it is; if')
    A('  they should stand eye to eye, `ADD_DEFAULTS.skel_* = { scale: 1.1 }`.')
    A('- The necromancer\'s `staff_tip` is authored dim (1.4) because the engine adds its own glow while he casts.')
    path = os.path.join(ASSETS_REAL, 'README-adds.md')
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write('\n'.join(L) + '\n')
    return path
