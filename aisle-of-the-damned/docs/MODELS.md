# Aisle of the Damned — 3D model list and handoff

The blockouts in `assets/blockout/` are **rough stand-ins**: primitives, flat colors,
correct scale and silhouette. The detailed modeling pass replaces each one with a finished
model of the same name, scale and origin, so the game can swap them in without code changes.

Build them again with:

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/build_blockouts.py
```

### Build order (one entry point)

Five scripts write to `assets/blockout/`, and the four finished sets (`tools/art/characters.py`, `monsters.py`,
`environment.py`, `shop.py`) use the names the blockout script also knows. Run out of order, the blockout script
used to flatten finished models back to boxes. Two guards:

- `build_blockouts.py` reads the GLB already on disk and **keeps a finished model**: it only writes names that are
  missing or still blockouts (a blockout has flat `m_<key>` materials, no painted vertex colours, no skin).
  `-- --force` overwrites anyway, `-- --out <dir>` builds the blockouts somewhere else, `-- --only a,b` picks names.
- `node aisle-of-the-damned/tools/art/build_all.mjs` runs everything in the safe order (blockouts, characters,
  monsters, environment, shop) and stops at the first failure. `--status` lists what is finished, still a
  blockout or missing; `--dry-run` prints the commands; `--steps monsters,shop` builds only those sets.

## Rules for the finished models

- **Units:** 1 Blender unit = 1 meter. Characters about 1.8 m tall.
- **Origin:** at the floor, centered on the footprint. Facing **-Y** (Blender front view).
- **Format:** one GLB per model, named exactly as in the table (`hero_bouncer.glb` ...).
- **Budget:** heroes 6–10k tris, monsters 2–6k, bosses 15–25k, props under 2k, fixtures
  under 3k. The camera is isometric and far, so silhouette beats detail.
- **Style:** stylized low-poly, chunky, hand-painted look. Keep each blockout's base colors
  as the palette.
- **Rigs:** heroes, staff, customers share one humanoid rig. Monsters and bosses get their
  own simple rigs. Props and fixtures are static.
- **Shelf slots:** fixtures keep empty objects named `slot_01`, `slot_02` ... where goods sit.
  Keep them when you remodel.

## Heroes (one per class, shared humanoid rig)

| File | What it is | Blockout notes |
|---|---|---|
| hero_bouncer | Melee tank. Big shoulders, apron over plate armor, tower shield, club | Wide body, shield on left arm |
| hero_hexer | Caster. Long coat, price-gun staff, hood | Tall, slim, staff with glowing tip |
| hero_stocker | Ranged. Vest with pockets, box-cutter dagger, crate on back | Medium, crate pack |
| hero_mender | Healer. Cardigan, snack satchel, ladle wand | Round, satchel |
| hero_butcher | Two-hand warrior. Blood-red smock, apron, cleaver-axe | Wide, weapon over shoulder |
| hero_shift_lead | Heavy hybrid. Plate with store-uniform tabard, badge, mace | Plate legs, tabard |
| hero_shoplifter | Stealth rogue. Black hoodie, mask, twin box cutters | Slim, all black |
| hero_auditor | Crowd-control caster. Suit, clipboard, glasses, glowing pen | Slim, clipboard |
| hero_greeter | Bard/support. Yellow vest, name tag, megaphone horn | Vest, horn |
| hero_wrangler | Pet class. Wide hat, duster, lasso pole (pet is fix_cart or a monster) | Hat, pole |

## Townsfolk and staff (same rig, swap outfits)

| File | What it is |
|---|---|
| staff_cashier | Store uniform, visor, name tag |
| staff_stocker | Uniform, back brace, box in hands |
| staff_janitor | Coveralls, mop |
| staff_guard | Uniform, flashlight, hat |
| staff_barker | Sandwich-board sign |
| customer_villager | Plain townsfolk, basket |
| customer_adventurer | Light armor, backpack |
| customer_disguised | A monster in a trench coat (shoplifter) |

### Finished: heroes, staff and customers

All 18 are finished models, built by `tools/art/characters.py` (helpers in `tools/art/charlib.py`) over the
blockouts of the same names. `build_blockouts.py` leaves them alone now (see Build order above); to rebuild them:

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/characters.py
node aisle-of-the-damned/tools/art/char-shots.mjs     # docs/art/characters-sheet.png and friends
node aisle-of-the-damned/tools/art/char-ingame.mjs    # docs/art/characters-ingame*.png
```

- One skinned mesh each (5–8k tris), painted vertex colours with baked ambient occlusion, materials
  `cloth`, `skin`, `gloss`, `metal`, `glow*`. A hero's race tint colours the `skin` material only.
- The rig is 17 bones (`hips spine chest neck head`, `upperarm/forearm/hand_L/R`, `thigh/shin/foot_L/R`)
  under `root`, all with identity rest rotation: X = the character's left, Y = behind, Z = up.
- **No baked clips.** `js/chars.js` poses the bones every frame: idle, walk and run from the real ground
  speed, attack on `swing`, channel while `casting`, flinch on damage, stealth crouch, stun, mez and death.
  Per-model hand props, attack and cast styles are the `STYLE` table there.
- Hand props are modelled in a "hold frame" (`B.hold["R"]`): +Z up and -Y forward when the forearm is level.

### Characters, round 2: races, worn gear, springs, the camera

Sheets: `docs/art/r2-characters-*.png` (`-races`, `-gear-bouncer`, `-legendary`, `-skills-butcher`, `-run`, and the
in-game `-town`, `-fight`, `-dungeon` at the default camera, with `-before-*` for the old one).

```
blender --background --factory-startup --python aisle-of-the-damned/tools/art/characters.py     # ~5 min: 50 heroes, 8 NPCs, the kit
        (-- --only hero_mender,char_gear   and / or   --races mosskin,tuskling   to rebuild a few)
node aisle-of-the-damned/tools/art/char-check.mjs        # gear, races, skills, DoT flinch, camera, carrying: must pass
node aisle-of-the-damned/tools/art/char-r2-shots.mjs     # in-game shots at the default camera (--cls --race --gear rare)
node aisle-of-the-damned/tools/art/char-shots.mjs races|gear|skills|run [hero_x] [out.png]   # viewer sheets
node aisle-of-the-damned/tools/art/glb-info.mjs hero_bouncer                                 # what is inside a GLB
```

- **Races.** Every hero is built five times: `hero_<class>.glb` is the hearthfolk, `hero_<class>__<race>.glb` the
  mosskin (short legs, a mushroom cap in the class colour instead of hair and hat, no hood), brassborn (shortest
  legs, brass skin, lens eyes, a jaw grille, a wind-up key on the back), tuskling (tall, snout, tusks, leaf ears, a
  mane and a tail) and glimmerfae (small, big eyes, long ears, feelers, two pairs of wings). `RACES` in
  `characters.py` holds the proportions (multipliers on the class's body numbers plus a leg length), `race_body()`
  and `face()` the features. `models.js` picks the file from `spawn(name, { race })`; main.js passes the hero's
  race and other players' (`online.js`). All are 6.4-9.8k triangles on screen.
- **Parts.** A hero GLB holds several skinned meshes on one rig: the body, `p_hat` (the class hat and loose
  hair: hidden under a helmet), `p_helm`, `p_shoulders` (shown when those slots are equipped) and
  `p_prop_main / off / ranged / instrument` (the class's signature weapon for that slot). `with part("helm"):`
  in `characters.py` puts geometry in one.
- **Gear slots and trim.** Every vertex carries its gear slot and whether it is that slot's trim in the UV channel
  (`reg("legs")`, `trim()`, `R(..., t=True)`; u = (slot + 0.5) / 16, v = 0.75 for trim, flipped to 0.25 by glTF).
  The character shader (`chars.js`) restyles a slot from two small uniform arrays: an empty slot is dull worn
  cloth, common is as painted, and from uncommon up the trim (hems, cuffs, buckles, boot cuffs, crests, rims,
  weapon fittings) takes the rarity colour; rare and better glow. `LOOK` in `chars.js` is the table.
- **Weapons.** `group.userData.look = the equip map` (main.js sets it for your hero). Per class, `GEAR` in
  `chars.js` says which hand or mount shows each weapon slot and which weapon type is the class's signature
  piece (bouncer: mace = the club, shield = the tower shield; greeter: horn = the megaphone ...). Any other type is
  a plain weapon from the kit, `char_gear.glb` (`gear_sword`, `_mace`, `_dagger`, `_wand`, `_tome`, `_relic`,
  `_bow`, `_thrown`, `_lute`, `_drum`: rigid, in the hold frame, 240-800 triangles each), hung in the fist, on the
  hip (greeter's main hand) or on the back (wrangler's ranged). No look = the full class kit (allies, rivals,
  other players).
- **Extra bones.** `skirt_F` / `skirt_B` (every character: aprons, coats, robes hang from them, so the hem stays
  clear of the legs and trails at a run instead of each side flaring with its own thigh), `sp_*` spring bones
  (`sp_balloon_1/2`, `sp_hair`, `sp_hood`, `sp_cape_1..3`, `sp_pack`, `sp_links`, `sp_tie`, `sp_tail*`,
  `sp_cap`, `sp_board_f/b`: tuning by the word after `sp_` in `SPRING`, `chars.js`), `wing_L` / `wing_R`, `key`.
- **Skills.** `chars.events(G.fx, objOf)` (main.js, once a frame) reads the fight's events: a `use` plays that
  skill's own attack (`ABILITY`: 39 attack styles, every class skill mapped), a `cast` picks how it is channelled
  (`CASTING`), and only a direct `dmg` makes the target flinch, away from the attacker and harder on a crit
  (`direct` comes from combat.js; DoT ticks and burning ground are `direct: false`).
- **Hands.** `handAttach(group, 'R')` is a node in the fist (hold frame); `carry(group, object)` puts an object
  between both palms and keeps it there (shop customers carry what they picked this way).
- **Camera** (`js/camrig.js`). Default zoom 1.7 (a 14 m tall view: a hero is ~110 px on a 1080p screen, was ~55),
  pitch ~38 degrees (was ~44) so faces show under hat brims, wheel 0.85-3.4 eased, a damped follow with a short
  look-ahead, a lean toward a far target with a zoom-out so it stays on screen (never wider than the old
  default). Boss framing and the shop keep their old absolute sizes and the shop its old pitch.

### Characters, round 3: everyone's gear, townsfolk of every race, trim, starters, labels, skills

Sheets: `docs/art/r3-characters-*.png`, all drawn by the real game on the GPU at the default camera (1080p):
`-others-gear` (other players in the looks they sent), `-allies-gear`, `-duel-bot-gear`, `-trim` / `-trim-hexer`
(every rarity side by side), `-starters` (ten new characters), `-labels` (five races and their names),
`-skills-auditor`, `-skills-mender`, `-behind` / `-behind-2` (bow, quiver and hip weapons from behind),
`-npc-capital-<race>` (townsfolk in each capital) and the viewer sheet `-npc-races` (7 staff and customers x 5 races).

```
node aisle-of-the-damned/tools/art/char-r2-shots.mjs --gpu --size 1920x1080 --prefix r3-characters- --only others,trim,starters,labels,skills,behind,allies,npc
node aisle-of-the-damned/tools/art/char-check.mjs        # now also: looks on the wire (two clients), NPC races, trim, starters, labels, skill poses
```

- **Everyone shows gear.** `online.js` sends a look with each position: `encodeLook(equip)` is 15 characters (seven
  armour slots = a rarity letter or `-`, four weapon slots = rarity + weapon type), with the sender's name, class
  and race; `decodeLook` gives `{ slot: { base, rarity } }`, which is all `chars.js` needs, and `null` for an old
  client (the full class kit, as before). main.js puts it on other players (`userData.look`), gives group members
  the look they were seen in or their real kit (`fight.js` keeps a hero's equip as `e.gear`) and the duel bot
  `chars.classLook(cls, tier, seed)` for its level. The line-ups in the sheets are other players standing in town.
- **Staff and customers in every race.** `characters.py` builds `staff_*` and `customer_*` once per race too
  (`staff_guard__tuskling.glb`; not `customer_disguised`), 5.1-7.7k triangles, a mosskin's cap in the uniform's
  colours instead of its hat. `models.js heroFile()` picks the file for any character; `chars.npcRace(key, home)`
  says which race a townsperson is: about three in four are the home race in a capital (and in the store entered
  from one), an even mix in Brindlemarket; main.js (`folkRace`) and `shop-view.js` (the cashier) use it.
- **Trim.** The bands are wide now (helmet brow bands 6-7 cm, fat pauldron rims with a stud, the whole belt and a
  bigger buckle, armbands on long sleeves, taller hems, boot cuffs, the tower shield's iron bands) and `LOOK` lights
  them from uncommon up, so the rarities read at the default zoom. An empty slot is only a little duller than common.
- **Starters.** A new character starts with its class's signature weapon types (`game.js STARTER_TYPE`: the
  bouncer's and shift lead's mace, the stocker's cans, the greeter's megaphone) and the three plate classes keep
  their own shoulder plates with nothing equipped (`OWN_SHOULDERS`), so a level 1 hero reads as its class.
- **Labels.** `char.height()` is measured from the model (the highest vertex on the head bones, hat or helmet
  included up to 12 cm); main.js `topOf()` sits name labels, emotes and the chat bubble on it.
- **Auditor and mender.** Every skill has its own attack and cast (`redpen`, `itemize`, `recite`, `rubber`,
  `review`; `lob`, `stir`, `serve`, `pour`, `snack`, `rise`, `spritz`, `potluck`, `dishup`), a fat red pen, a bigger
  clipboard and ladle, and skill props that are parts of the model (`p_skill_stamp`, `_bill`, `_lunchbox`, `_snack`,
  `_jar`, `_spray`, `_pack`): an attack with `prop:` shows its part while it plays (`until:` = when it is let go,
  `hide:` = the weapon it replaces), a cast through `CAST_PROP`.
- **Mounts.** The bow and quiver lie flat across the back below the hat brim (`MOUNT.back`), a dagger hangs down the
  thigh and a mace hangs by its head from the belt (`MOUNT.hip`, `by:` per weapon type); the kit bow is thicker.

## Monsters (zone in brackets)

| File | What it is |
|---|---|
| mon_rat | Big rat [Root Cellar] |
| mon_slime | Jelly blob, goods drop is Slime Jelly [Root Cellar] |
| mon_turnip | Walking angry turnip [Root Cellar] |
| mon_sporeling | Mushroom creature |
| mon_deep_sporeling | Sporeling in a violet hat too big for it, mint gill lights [Fungal Deeps] |
| mon_spore_hulk | Shelf-fungus ape with a puffball back [Fungal Deeps] |
| mon_deep_glowbat | Bat with gilled mushroom-cap wings, lit from inside [Fungal Deeps] |
| mon_morel_stalker | Morel-headed ambusher with scythe arms; extra clip `lurk` [Fungal Deeps] |
| mon_bat | Cave bat [Fungal Deeps] |
| mon_skeleton | Skeleton with shopping basket shield [Bone Pantry] |
| mon_ghoul | Hunched ghoul [Bone Pantry] |
| mon_imp | Fire imp [Ember Warehouse] |
| mon_golem | Pallet golem made of crates [Ember Warehouse] |
| mon_frostling | Ice creature [Freezer Aisle] |
| mon_freezer_frostling | Jagged imp of clear ice, a freezer bulb burning in its chest, freezer frost for hair [Freezer Aisle] |
| mon_freezer_yeti | Shaggy yeti in frozen fur, freezer-burnt blue face, a frozen ham for a club [Freezer Aisle] |
| mon_icebound_cultist | Robed shopper, top half in a block of clear ice with the face awake inside, a basket for a censer [Freezer Aisle] |
| mon_glacial_skitterer | Spider crab of clear ice shards, light running down its legs; hangs like a stalactite until you come (clip `wait`), then lets go (clip `drop`) [Freezer Aisle] |
| mon_mimic | Crate mimic, any zone |

## Bosses

| File | What it is |
|---|---|
| boss_root_king | Rotting Root King: giant root-vegetable monarch, crown of sprouts |
| boss_mother_mycel | Mother Mycel: huge mushroom matriarch, glowing gills |
| boss_lich | Lich of the Late Shift: robed lich with a manager's lanyard and PA mic |
| boss_forklift_wyrm | Forklift Wyrm: serpent fused with a forklift, tines for jaws |
| boss_freezerburn | Old Freezerburn: frost giant in a chest freezer |
| boss_kindling_foreman | Kindling Foreman Skorch: oil-drum fire promoted to foreman, hard hat, burning clipboard, hot crowbar (`fire` material: js/fire-mat.js; paint alpha under 1 = flame, torn away toward its tip; walk matched to 4.4 m/s by STRIDE in js/monanim.js; `turn` clip: heavyStep there swings the body round the foot that is down) |
| boss_pallet_colossus | The Pallet Colossus: stack of burning pallets, furnace chest, crate head, forklift tines for hands; charred from the top down, a lit crate on each shoulder, one tall blaze from the back; same flames, stride rule and `turn` clip |

## Goods (shop stock and dungeon drops)

| File | What it is |
|---|---|
| good_slime_jelly | Jar of green jelly |
| good_bat_wings | Tray of wings, plastic wrap |
| good_mushroom_caps | Sack of caps |
| good_bone_meal | Paper sack |
| good_ecto_soda | Glowing soda bottle |
| good_dragon_pepper | Red pepper |
| good_mimic_teeth | Small box of teeth |
| loot_crate | Dungeon crate that bursts into goods |
| loot_chest | Treasure chest |

## Store fixtures

| File | What it is |
|---|---|
| fix_shelf | Two-sided shelf unit, 8 slots |
| fix_fridge | Glass-door fridge, 6 slots |
| fix_bin | Produce bin, 4 slots |
| fix_endcap | End-cap display, 3 slots |
| fix_armor_rack | Rack for selling spare gear, 4 slots |
| fix_checkout | Checkout counter with belt and register |
| fix_door | Store door with frame |
| fix_cart | Shopping cart (also the Mender's summon) |
| fix_sign_price | Price tag sign |

## Dungeon kit (modular, 4 m grid)

| File | What it is |
|---|---|
| dun_floor | 4×4 m floor tile |
| dun_wall | 4 m wall segment |
| dun_pillar | Pillar |
| dun_door | Dungeon door arch |
| dun_stairs | Stairs down |
| dun_torch | Wall torch |

## Town

| File | What it is |
|---|---|
| town_store | Your store's exterior, small (it grows) |
| town_smithy | Blacksmith |
| town_guildhall | Guild hall |
| town_gate | Dungeon gates |

## Models the world needs

New models named by `js/world.js` (monsters, the Two Rocks, places). Same rules as above. Many monsters reuse
one model with a `tint` and `scale` from world.js, so each entry here covers a whole family.

### Monsters

| File | What it is |
|---|---|
| mon_wolf | Four-legged canine: coyotes, jackals, wolves, guard hounds, the Shrunken hound (grey tint), the honey badger (scaled down). Lean, big head |
| mon_boar | Wild boar with tusks and a bristle ridge: bramble boars, truffle hogs, razorhogs, Old Scarback |
| mon_crow | Big bird with a heavy beak: crows, vultures, gulls, grouse, the Mesa Shriek-Hen (scaled up) |
| mon_spider | Low eight-legged crawler: flour mites and spore ticks (tiny), weavers, the Mulch Crawler |
| mon_wasp | Flying insect with a stinger: wasps, wick moths and moonpetal moths (wing swap if cheap), the Brass Hornet |
| mon_crab | Wide crab with one oversized claw: Dewdrop Crab, Barnacle Brute, Saltflat Scuttler, Captain Pinchley (with a little hat) |
| mon_w_pike | Water: a pike whose bars are a barcode, in a scanned collar with a yellow REDUCED sticker (tools/art/mon_water.py, all six; their monsters are js/world-water.js) |
| mon_w_snapper | Water: a snapping turtle under an upturned red shopping basket |
| mon_w_bagjelly | Water: a knotted carrier bag, trailing till receipts |
| mon_w_lobster | Water: a lobster half raw, half cooked, with its price flag, lemon and one rubber band left |
| mon_w_frog | Water: a bullfrog under a yellow wet-floor sign |
| mon_w_eel | Water: an electric eel wound in a checkout belt, with the next-customer bar |
| mon_eel | Long eel with a glowing lure: Lantern Eel, Mire Eel; scaled up, the Brinewyrm Calf |
| mon_wisp | Floating light with a soft face and trailing wisps: bog wisps, thornsprites, shades, the Odd Sock (tinted pink) |
| mon_scarecrow | Sackcloth scarecrow on a pole-leg, stitched grin, crows on its arms |
| mon_bandit | Generic hostile humanoid on the shared rig: bandits, cultists, smugglers, clerks, devotees (outfit by tint) |
| mon_clockwork | Small wind-up automaton with a key in its back: rust mites, runaway automatons, Foreman Clank (big) |
| mon_gremlin | Knee-high gear gremlin with an abacus belly, eats the count in Gearhold's Inventory Engine |
| mon_dustling | Tumbling dust-and-lint elemental with two button eyes; dust bunnies, salt and red dustlings |
| mon_treant | Wilted fruit tree that walks, bare branches, a few rotten apples |
| mon_yeti | Big shaggy frost ape, ice in its fur |
| mon_drake | Wingless lizard-dragon on four legs: ember drakes, rime drakes, Ashmaw (scaled up) |
| mon_shrunken | A Shrunken: thin grey hollow humanoid, too-long arms, a sack over one shoulder, no color at all |
| mon_repossessor | A Repossessor: Shrunken in a long debt-collector's coat and hat, carrying chains with a padlock |
| mon_warehouse_imp | The Ember Warehouse's furnace imp: stove door for a belly, horns through a small yellow hard hat pushed back off its face, a long snout and ears, a hot box cutter held out to the side, a belly that is orange and cracking round its door, a lit fuse for a tail held up behind the hat. `cast` loop with a hand of fire |
| mon_slag_golem | Stacked blue-grey cinder blocks, sooty at every joint, and white-hot seams you can see into: over both shoulders, down the spine, across the belly, round elbows, wrists and knees; its slam plants both fists on the floor, rebar out of its back, caution tape, head and fists carried forward, a traffic cone on its head. Falls apart; the cone lands upright. `cast` loop |
| mon_ember_hound | A burning pallet as a dog: a pale raw-wood head carried in front, three nailed slats down each flank over one fire, nail teeth and claws, a mane of five smoke plumes and a tail of one (`wisp()`). It pounces to bite and falls to boards and dull embers. These four share `tools/art/ember_kit.py`; their `fire`, `lava`, `jet` and `smoke` materials take heat from vertex paint (its alpha is how far along a flame you are; `monlib_b.py` writes it back after Blender's exporter drops it), `twill` and `hide` are the crew's cloth and leather, and are dressed in `js/fire-mat.js` and `js/ember-mat.js`; `STRIDE` in `js/monanim.js` matches their steps to their speed |
| mon_night_crew | Vane Night Crew: welding mask with a chalk grin, scorched leather apron, steel-capped boots, gas bottles, blue cutting torch and a mug it never spills, both in gloves with fingers; a hit knocks the mask up and two startled eyes look out |
| mon_vane_enforcer | Vane Consolidated security: shared rig, red-and-gold uniform, riot shield with the Vane logo (a roof over a V) |
| mon_shutter_guard | Closing-Time Guard: a roller shutter with arms, padlock for a mace, CLOSED sign [Grand Closing] |
| mon_bargain_fiend | Doorbuster Devotee: starved queuer in pyjamas, floor-length arms, carrier bags for wings [Grand Closing] |
| mon_shadow_shopper | Hooded thief with a barcode grin and a basket of stolen light [Grand Closing] |
| mon_clearance_mannequin | Jointed shop dummy, a % sticker for a face, wields its own left arm [Grand Closing] |
| mon_feral_cart | Shopping trolley with jaws in its basket [Grand Closing] |
| mon_lost_umbrella | A flock of broken umbrellas that flap like bats |
| mon_brine_slime | Brine Slime: a toad-headed blob of pickle brine with its jar on its back [Root Cellar] (`tools/art/mon_cellar*.py`) |
| mon_spud_brute | Spud Brute: a boulder of a potato, mossy, bark for skin [Root Cellar] |
| mon_sproutling_guard | Sproutling Guard: a sprout in kitchen armour [Root Cellar] |
| mon_hollow_tater | Hollow Tater: a scooped-out potato with a light where its middle was [Root Cellar] |
| mon_pantry_skeleton | Bone Pantry shelf-stocker: a plank of tins for shoulders, tins in the ribs, bean-tin hat, can opener and tin-lid shield (`tools/art/mon_pantry.py`, as the next three) |
| mon_pantry_ghoul | Long-armed ghoul trussed like a roast in butcher's paper and twine, a jaw that opens too far on a violet light |
| mon_ecto_spill | Violet ghost pouring out of a tipped mop bucket, mop for hair, WET FLOOR sign for a weapon |
| mon_marrow_hound | Dog of mismatched bones lashed with twine, wishbone ears, a violet flame in its ribs |
| mon_cow | The farm's patched dairy cow, red collar, brass bell, a daisy in her mouth. Two extra clips: `graze` (6 s loop, joins on to idle) and `run`. Built for 1.2 m/s in `move`, 4.6 in `run` |
| mon_sheep | Sheep with a till-roll fleece, dark face, yellow barcode ear tag. Also has `graze` (5 s) and `run`. 1.1 m/s in `move`, 5.2 in `run` |
| mon_umbrella | Lost Umbrella: hops on one boot, folds to bite with its ribs (The Lost & Found packs: tools/art/mon_lostfound.py) |
| mon_suitcase | Suitcase Mimic: zip teeth, a necktie tongue, four odd shoes |
| mon_dust_bunnies | One big lint bunny in a scorched pillowcase cape and three small ones, all with odd button eyes |
| mon_forgotten_coat | An empty coat on its hanger, one mitten and one glove; has a cast clip |
| mon_sock_serpent | A snake of knotted odd socks with a sock-puppet head; has a cast clip |

### Bosses

| File | What it is |
|---|---|
| reuse_endgame_boss | Grubb, Warden of Two Rocks: the rigged boss from The Endgame is 3D (`the-endgame-is-3d/assets/boss.glb`, 1 unit = 1 px there, about 20 units long). Import it at scale 0.2 (about 4 m) rather than remodeling. Needs walk, sniff (head down at a rock), swat, stomp, breath, roar and tail-sweep animations, all of which that game already has |
| boss_lost_and_found | Madam Claimtag: a tall ghostly clerk behind a floating claim desk, a cloak made of lost scarves, claim tags on strings |
| boss_gillmaster_fenn | Gillmaster Fenn: the mushroom clerk with a lantern flame, robes of gills (`tools/art/mon_deeps_bosses.py`); clips cast, rage |
| boss_puffball_choir | The Puffball Choir: three singing puffballs on one stalk, light down their throats, a ring of sound leaves them when they strike |
| boss_shelf_sentinel | The Shelf-Stable Sentinel: a skeleton built of shelving and tins (`tools/art/mon_bosses_e.py` and kin) |
| boss_gristle | Gristle: the trussed roast that got up, butcher's paper and twine, bones through |
| boss_rimejaw | Rimejaw: the yeti of the ice, a jaw of clear ice, a freezer light in the throat (`tools/art/mon_bosses_freezer.py`) |
| boss_sister_slush | Sister Slush: a slush machine's ghost in snow and clear ice |
| boss_odd_sock | The Odd Sock: a giant sock puppet with a laundry peg and lamp eyes |
| boss_heap_of_unclaimed | The Heap of Unclaimed Things: everything nobody came back for, stood up |
| boss_doorbuster | The Doorbuster: a giant made of shoppers wearing the shop door it broke. The door is the face (window eyes, a half-open shutter for a mouth with hands reaching out, shutter rolls curled into ram's horns, OPEN 5 AM), doors on the forearms, baskets for fists, Gran on top, somebody holding up a BIG TV. It runs like a gorilla at 4.4 m/s: feet and baskets are planted by `plant_ik` in the move clip (0.53 s a cycle), so change that clip if its speed in world.js changes. The six shoppers in front have faces of their own (`mug()`). Built in `tools/art/mon_bosses_e.py`; look at it with `tools/art/boss-look.mjs` |
| boss_loss_leader | The Loss Leader: a spirit made of price tags that flickers in and out. Its face is a glowing per cent sign over a fixed grin with the corners pinned up; candles on the shoulders, ALL SALES FINAL on the back of the halo. Dead, the FREE tag lies on the floor on its string (`come_to_rest` in monlib_d.py) |
| boss_liquidator | The Liquidator: an auctioneer and executioner of stores, poured rather than built, standing up out of a black and red pool. A crimson mask with a lit grin, a slash of an eye and an eyeglass under a wig of till rolls, a mantle of melting red and black, a gavel with an axe blade on its back carried on the shoulder, hands in the pool holding on to a SOLD sign, a SHUT sign, an awning and a shutter, the signs of shops he has sold on a chain, ALL MUST GO on his cape and a small shop, lights on, in his left hand. He dies by sinking into the pool; the shop lands upright. Built in `tools/art/mon_bosses_f.py` |
| boss_doorbuster | The Doorbuster: a giant made of shoppers wearing the shop door it broke. The door is the face (window eyes, a half-open shutter for a mouth with hands reaching out, shutter rolls curled into ram's horns, OPEN 5 AM), doors on the forearms, baskets for fists, Gran on top, somebody holding up a BIG TV. It runs like a gorilla at 4.4 m/s: feet and baskets are planted by `plant_ik` in the move clip (0.53 s a cycle), so change that clip if its speed in world.js changes. Everybody in it is modelled as a person with a face (`mug()`): the people under it carry it and run on their own legs (it has none of its own; `runners` and `gait()`), two sit on the shoulders, one has gone head first through the PULL door and one is squashed on the PUSH door. The hand that lunges out of the mouth is `grab()`. Built in `tools/art/mon_bosses_e.py`; look at it with `tools/art/boss-look.mjs` |
| boss_loss_leader | The Loss Leader: a spirit made of price tags that flickers in and out. Its face is a glowing per cent sign over a fixed grin with the corners pinned up; candles on the shoulders, ALL SALES FINAL on the back of the halo. Dead, the FREE tag lies on the floor on its string (`come_to_rest` in monlib_d.py); hanging, it is lettered on both sides and `dangle(plumb=, yaw=)` keeps it readable. In the attack clips of all three Grand Closing bosses the blow lands about 0.1 s in (`prompt()` in monlib_d.py), because the game deals the damage when the clip starts |
| boss_liquidator | The Liquidator: an auctioneer and executioner of stores, poured rather than built, standing up out of a black and red pool. A crimson mask with a lit grin, a slash of an eye and an eyeglass under a wig of till rolls, a mantle of melting red and black, a gavel with an axe blade on its back carried on the shoulder, hands in the pool holding on to a SOLD sign, a SHUT sign, an awning and a shutter, the signs of shops he has sold on a chain, ALL MUST GO on his cape and a small shop, lights on, in his left hand. He dies by sinking into the pool; the gavel topples flat beside him and the shop lands upright. Built in `tools/art/mon_bosses_f.py` |

### Monsters, round 3: feet on the floor, corpses, the Loss Leader, the wisp, glows in the dark, tints

Built by `tools/art/monsters.py` (kit: `tools/art/monlib.py`); all 40 GLBs were rebuilt. What changed:

- **Swim clips are not in the Blender scripts.** `tools/art/swim_beasts.mjs` (through `swimclip.mjs`) adds `swim` and `swim_attack`
  to the finished GLBs and leaves every other byte alone. Run it again after `monsters.py`; `build_all.mjs` does.
  `tools/art/swim-sheet.mjs` draws them with the waterline, `tools/swim-clips.test.mjs` checks them.
- **No more hop.** Round 2 kept clips above the floor by raising the root bone, widened and smoothed, so a bite
  that put a paw under the floor lifted the whole rat 11 cm. `monlib._ground` (it replaces `_floor_lift`) now
  moves the part that is in the way, exactly, per frame: a bone whose own vertices dip is raised by itself. In
  idle, attack and hit a model that stands on the floor also stays on it: if a pose lifts everything the root
  comes back down, and a foot that only rides up on a tilting body is held at its rest height (up to 60% of its
  leg). Lowest vertex above the floor in attack, round 2 to round 3: mimic 8.5 to 0 cm, rat 7.8 to 0, Forklift
  Wyrm 6.1 to 0, golem 21.8 to 0, yeti 23.2 to 0, treant 28.9 to 0; hit: bandit 9.2 to 0, repossessor 11.4 to 0.
  The one model meant to leave the floor says so: `m.airborne = {'attack'}` (the dustling's tumble).
- **Corpses rest on the floor.** The same pass stops a limb under a corpse from propping the body up, and a
  corpse that ends a little above the floor sinks onto it. The ghoul's chest was 15.9 cm up and is now on the
  floor (its `fall_drop` went from `Pc.z - 0.34` to `Pc.z - 0.24`); mimic 4.8 to 0, spider 6.0 to 0.4,
  Old Freezerburn 4.9 to 0.5 cm.
- **boss_loss_leader** has a back: the shell is deeper behind the shoulders, both arms reach forward, the SALE
  sign sits further back, and a looser outer swirl of bigger tags rides the stream bones in the front and back
  quarters (18.0k triangles, was 17.1k; 3.3 m wide, 3.7 m deep, was 1.9 m deep at the chest).
- **mon_wisp** has one smooth crescent grin with a strip of teeth and two fangs (it was eleven ink blobs), soft
  cheeks, and the face is tipped 20 degrees up the core toward the camera. Its core is the new `'lamp'` material
  (see `GLOW_PEAK` in monlib.py): `'ember'` did not read as a light in a dark dungeon.
- **Tints** (`js/world.js`, colour values only): 57 variant tints were moved apart. The game mixes a tint only 62%
  into the paint, at each vertex's own brightness, so a dark or greyish tint barely changes a model and a
  saturated paint (a red cap, a red uniform) needs a bright, saturated tint to change hue at all.
- `build()` no longer uses Python's `hash()` for scatter (it changes per run): two builds of the same source are
  now the same bytes.

Checks (run from the repo root; none of them needs the game running except monshot):

```
node aisle-of-the-damned/tools/art/mon-floor.mjs --strict     # every clip of every GLB skinned at 30 fps: hop, dip, where the corpse rests
node aisle-of-the-damned/tools/art/mon-floor.mjs --names mon_ghoul --detail death    # per frame: lowest vertex, root shift, lowest bones
node aisle-of-the-damned/tools/art/mon-tints.mjs               # every tinted family recoloured as the game does it; pairs under dE 20 are listed
node aisle-of-the-damned/tools/art/mon-tints.mjs --try "mon_wolf=#e8c070,#30801a"    # score candidate tints before editing world.js
blender -b --factory-startup --python aisle-of-the-damned/tools/art/monsheet.py -- --clip attack --t 0.45 --elev 4 --az 45 --fixed --names mon_rat,mon_mimic
blender -b --factory-startup --python aisle-of-the-damned/tools/art/monsheet.py -- --names boss_loss_leader --az -45,0,45,90,135,180
node aisle-of-the-damned/tools/art/monshot.mjs --mons mon_wisp,mon_eel,mon_imp --dungeon dun_bone_pantry --room -1 --gpu --gfx high --rows 7
node aisle-of-the-damned/tools/art/monshot.mjs --mons mon_wolf --tint --gpu --gfx high --rows 12 --gap 1.75
```

`monsheet.py` gained `--elev` (a floor-level side view), `--fixed` (frame on the clip's first frame, so a hop
shows), `--src` and `--tag` (before and after rows); `monshot.mjs` gained `--dungeon [id] --room n --seed n --at x,z`
and a working `--night` / `--clock`. Review sheets: `docs/art/r3-monsters-*.png`.

### The Two Rocks and places

| File | What it is |
|---|---|
| rock_a | Rock: a waist-high grey boulder with a worn, polished side where something sniffs it every lap. Grubb's start of the path |
| rock_b | Other Rock: a slightly smaller mossy boulder that sits in a dent. Must look draggable (a chain loop point) for the Repossessor phase, and carryable on a player's back for the Act 5 quest |
| bld_cellar_hatch | Trapdoor under the Founders' Stall in Brindlemarket, the Root Cellar entrance |
| bld_ferry_dock | Lantern ferry dock and boat (Lanternmere, Brindlemarket river landing, Haggler's Landing) |
| bld_capital_hearthfolk | Crumbton: a mill with a big water wheel and a bakery |
| bld_capital_mosskin | The Mulch Halls: a giant shelf fungus with windows |
| bld_capital_brassborn | Gearhold: a terrace gate over a huge counting engine |
| bld_capital_tuskling | Snoutfall: a sod longhouse by a mud spring |
| bld_capital_glimmerfae | Wickhaven: a lighthouse on a sea stack with stacked piers |
| bld_vane_warehouse | Vane Consolidated warehouse front (Foothill Lots, the Endcap): corrugated metal, roof-over-a-V logo |
| node_herb | Herbalism node (a clump of leaves; tint per material) |
| node_ore | Mining node (a rock seam; tint per material) |

## Finished shop art (`tools/art/shop.py`, shown by `js/shop-view.js`)

The store fixtures (`fix_*`) and goods (`good_*`) are finished models now, built by

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/shop.py -- --sheet
```

(`--only a,b` builds a few; `--sheet` also renders `docs/art/shop-models.png` and `shop-models-goods.png`).
Colour is painted per vertex with baked ambient occlusion, so there are no textures. Material names carry meaning:
`vc` / `vc_shiny` (painted), `tint` and `tint2` (white: the game recolours them), `glow_<hex>_<strength>` (emissive),
`glass_<hex>_<alpha>`. A slot empty's local up is the shelf's up and its local front is the customer side, so stock
follows a sloped bin. `fix_shelf` is a stepped stand (slots 1-4 low in front, 5-8 high behind) so every slot shows
from the camera; `fix_fridge` slots run top shelf first.

| File | What it is |
|---|---|
| good_gen_jar, _box, _bottle, _sack, _can, _crate, _carton | Packaging for the world's other goods; `tint` takes the good's colour (picked in `shop-view.js`) |
| shop_gear_helm, _chest, _bundle, _boots, _blade, _staff, _shield, _bow, _jewel, _lute | Gear on display on a shelf or rack; `tint` = rarity colour, `tint2` = armor material |
| shop_window, shop_sconce, shop_wallshelf, shop_clock | Wall pieces (back at y = 0) |
| shop_cabinet, shop_cauldron, shop_barrel, shop_crates, shop_sacks, shop_plant, shop_baskets, shop_broom, shop_candles, shop_gumball | Decor for the strip behind the floor grid |
| shop_streetlamp, shop_sandwich | The street outside the door |

Review shots of the shop: `node aisle-of-the-damned/tools/art/shop-shots.mjs` writes `docs/art/shop-{empty,stocked,busy,close,close-till,neighbor}.png`.

## Environment art (finished pass)

The town, capital, dungeon kit, rock, node and loot models above are no longer blockouts: they are built by
`tools/art/environment.py` (same names, scale, origin and facing), painted per vertex, with small emissive
materials (`glow_warm`, `glow_fire`, `glow_cyan`, `glow_green`, `glow_violet`, `glow_white`, `glow_red`,
`glow_ice`) for windows, flames and lanterns.

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/environment.py
  -- --only town_store,env_props     build a subset        -- --sheet <dir>     also render contact sheets
```

The same script writes the scatter atlas `assets/blockout/env_props.glb`: one object per prop, instanced by
`js/scenery.js` and placed by `js/zone.js` (set pieces, with blockers) or by the scenery itself (plants).

| Group | Props |
|---|---|
| Trees | tree_oak, tree_oak_b, tree_birch, tree_pine, tree_pine_b, tree_pine_snow, tree_dead, tree_willow, tree_apple, tree_mush_red, tree_mush_teal, tree_mush_purple, tree_burnt, tree_thorn, cactus, tree_crystal |
| Plants and ground cover | bush, bush_flower, bush_dry, hedge, fern, reeds, grass, grass_tall, wheat, flowers, mushrooms, glowshrooms, lilypad, pebbles, bones, shells, coral_a, coral_b, coral_c |
| Rocks and ice | rock_s, rock_m, rock_l, rock_mossy, rock_spire, rock_snow, cliff, ice_spike, ice_chunk, snow_drift, salt_crystal, slag_heap, glass_shards, stump, log, mound |
| Roads and exits | gate_arch, signpost, lamp_post, lamp_post_fae, lamp_post_shadow, lamp_lot, fence, fence_stone, fence_chain, dun_entrance |
| Town and camp | stall_a, stall_b, stall_c, well, bench, cart, crate, crates, barrel, barrels, sacks, haystack, hay_bale, scarecrow, tent, campfire, windmill |
| Region dressing | totem, standing_stone, shrine, gravestone, crypt, ruin_column, ruin_wall, ruin_arch, ruin_stall, pipe_vent, gear_half, rail, minecart, mine_frame, toll_tower, burnt_frame, shadow_house, shop_cart, traffic_cone, pallet, wreck, buoy, tidepool |
| Dungeon dressing | d_wall_low, d_shelf, d_rubble, d_roots, d_brazier, d_banner, d_icicles, d_pallet |

### Round 2: the race capitals, the plain zones, dungeons

`tools/art/envrace.py` (registered from `environment.py`, built by the same command) adds each race's own
capital kit and the set dressing for Tinker Terraces and the Cold Chain. `js/zone.js` `RACE_KIT` says which
race uses what; Brindlemarket and the Middling Wood keep `town_store` and the striped stalls.

| Race (capital) | Store behind the stall | Houses | Stalls | Plaza lamp | Plaza |
|---|---|---|---|---|---|
| Hearthfolk (Crumbton) | `bld_store_hearthfolk` thatched farm shop with a hayloft | `bld_house_hearthfolk` | stall_a, stall_b, stall_c | lamp_post | cobbles |
| Mosskin (the Mulch Halls) | `bld_store_mosskin` a stump under one great teal cap | `bld_house_mosskin` | stall_moss | lamp_post_moss | mossy cobbles |
| Brassborn (Gearhold) | `bld_store_brassborn` brick emporium, copper roof, the gear over the door | `bld_house_brassborn` | stall_brass | lamp_post_brass | flagstones |
| Tusklings (Snoutfall) | `bld_store_tuskling` the trade yurt with a tusk doorway | `bld_house_tuskling` | stall_tusk | lamp_post_tusk | trodden earth, a ring of stones |
| Glimmerfae (Wickhaven) | `bld_store_glimmerfae` lantern pavilion on a driftwood deck | `bld_house_glimmerfae` | stall_fae | lamp_post_fae | boardwalk |

Stores are single GLBs with the town store's footprint (about 8 x 6 m, door on -Y, 1400 to 6100 triangles);
houses are about 4.5 x 4 m (800 to 2300). New atlas props:

| Group | Props |
|---|---|
| Capital stalls and lamps | stall_moss, stall_brass, stall_tusk, stall_fae, lamp_post_moss, lamp_post_brass, lamp_post_tusk |
| Tinker Terraces | terrace_wall (a fence piece), pipe_run, boiler, cog_pile, chimney_stack, workbench |
| The Cold Chain | frozen_crate, freezer_chest, snow_cairn, frost_banner, ice_arch, snowman |

Dungeons: `dun_door` now stands where a corridor enters the next room, pillars and the bigger props are solid
(`js/zone.js` `dressFloor` lays them out as `floor.doors / props / pillars / solids`; `dungeon.js` `canStand`
reads the solids), and the floor carries flat decals (stain, crack, spill, puddle, scorch, moss, frost, straw:
one small canvas atlas made in `js/scenery.js`) picked per dungeon in `scenery-themes.js`.

Checks and screenshots for this pass: `node aisle-of-the-damned/tools/art/layout-check.mjs` (nothing a zone needs
is blocked or walled off), `tools/art/world-shots.mjs` (in-game screenshots), `tools/art/perf.mjs` (frame cost).

## Second edition (2026-12-21): where every model comes from now

The whole game was remade in one pass (brief: `docs/ART-2.md`). Where a section above disagrees with this table, this
table is right. Each file's header says how to run it and how to build only some names. Sculta sources are in `tools/art/sculta/`.

| Files in `assets/blockout/` | Built by |
|---|---|
| `hero_*`, `staff_*`, `customer_*` | `characters.py` with `charlib.py`, `charforms.py`, `charsdf.py` |
| `char_gear.glb`, `char_gear_2` to `_5` (one per weapon tier, `gearTier` in `js/chars.js`), `shop_gear_*` | `gear.py`, `sculta/gear/` |
| `mon_*` | `monsters.py` with `mon_critters.py`, `mon_beasts.py`, `mon_folk.py`, `mon_things.py`, `mon_stock.py` (cow and sheep) and `monlib*.py` |
| `boss_*` | `mon_bosses_a.py` to `_d.py`, `sculta/bosses/`. The Loss Leader is `_d.py`'s; the one in `_b.py` is no longer used |
| `bld_*` of the hearthfolk and brassborn, and the town, with their `_b` and `_c` variants | `bld_a*.py`, `sculta/houses-a/` |
| `bld_*` of the mosskin, tusklings, glimmerfae and Vane, with variants | `bld_b*.py`, `sculta/houses-b/`; keep the seeds in `WOBBLE` (`bld_b_kit.py`) |
| `cty_*`: walls, street furniture, monuments, bridges, harbour | `cty.py`, `sculta/city/` (drawn by `js/scenery-city.js`) |
| `env_nature.glb`: trees, plants, rocks, gathering nodes | `nature.py`, `natkit.py` (pictures: `nature-shots.mjs`) |
| `env_props.glb`, `dun_*`, `loot_*` | `props.py` with `props_*.py`, `propkit.py`, `sculta/props/` |
| `fix_*`, `good_*`, `shop_*` | `shop.py` with `shop_fix.py`, `shop_goods.py`, `shop_decor.py`, `shopkit.py`, `sculta/shop/` |
| `legends.glb`: the 13 unique items, a `__body` and a `__motion` mesh each | `legends.mjs` (worn and animated by `js/legend-models.js`) |

After art work run `tools/art/char-check.mjs`, `tools/art/layout-check.mjs` and `tools/leak-check.mjs` (with and without `--gpu`).
If zones or roads in `js/world.js` change, also run `node tools/art/ui-map.mjs`.
