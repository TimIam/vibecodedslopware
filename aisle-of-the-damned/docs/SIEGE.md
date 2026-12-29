# The siege endgame (level 25): the contract

Four siege zones with a keep each, and the Understock: a great dungeon that opens while all four keeps are held. Ids and
numbers are in `js/siege/data.js` (read it first; change a number there, never copy it). Everything new lives in `js/siege/`.
Art is a rough placeholder on purpose: each piece is one file in `js/siege/art/`, listed at the end.

## How it hangs together

- The siege zones and the Understock are **field zones** (`G.mode === 'field'`, `G.zoneId`): camps stream, other players are
  seen, the field PvP and the ghost run work as everywhere. `W.ZONE[id]` knows them, **`W.ZONES` does not** (that list
  stays the thirty zones of levels 1-25). The same for `W.MONSTER[id]` (yes) and `W.MONSTERS` (no): siege monsters are in `SIEGE_MONSTERS`.
- They are bigger: a zone's own `half` (`SIEGE_HALF` 1240, `DEPTHS_HALF` 900) instead of `FIELD_HALF`.
- Way in: the portal in the Middling Wood (`PORTAL`), level 25. It offers the four zones, and the Understock when `depthsOpen`.
  In each siege zone the portal's other side stands at the arrival camp near [0, 0] and leads back or to the others.
- In the Understock a fall is like in any dungeon: no ghost, you wake outside by the portal and your body lies there.
- Height is only drawn (docs/TERRAIN.md): walls, cliffs, moats and doors are flat boxes to the rules.

## Files

| Part | Files |
|---|---|
| shared | `docs/SIEGE.md`, `js/siege/data.js`, `js/siege/pages.js` (story pages, quest events), hooks in `js/game.js`, `js/main.js`, `index.html` |
| ZONES | `js/siege/zones.js`, `js/siege/keep-plan.js`, `js/siege/land-data.js`, `js/zone.js`, `js/land.js`, `js/water.js`, `tools/gen-land.mjs`, `tools/siege-zones.test.mjs` |
| DEPTHS | `js/siege/depths.js`, `tools/siege-depths.test.mjs` |
| BESTIARY | `js/siege/monsters.js`, `js/siege/loot.js`, `js/world.js`, `js/items.js`, `js/data.js`, `tools/siege-loot.test.mjs` |
| RULES | `js/siege/rules.js`, `js/siege/siege.js`, `js/siege/raids.js`, `tools/siege-rules.test.mjs` |
| STORY | `js/siege/story.js`, `js/quests.js`, `js/questnav.js`, `tools/siege-story.test.mjs`, `docs/STORY.md` (a section) |
| SERVER | `supabase/migrations/20261227*`, `tools/gen-siege-sql.mjs`, `tools/backend-siege.mjs`, `tools/backend-world.mjs`, `tools/backend-check.mjs`, `js/net.js`, `js/siege/net.js` |
| UI | `js/siege/ui.js`, `css/siege.css`, `js/ui-map.js`, `js/ui-local-map.js` |
| ADMIN | `js/siege/admin.js`, `js/ui-debug.js` |
| VIEW | `js/siege/view.js`, `js/scenery*.js` |
| ART | `js/siege/art/*.js` |

## Shapes

```js
// zone (js/zone.js buildZone(id)): the usual field zone, plus
zone.half                       // its own
zone.arrive = [x, z]            // where the portal puts you
zone.siege = {
  portal: { x, z, rot },        // the portal's other side
  keep: KeepPlan | null,        // null in the Understock
  raid: { spawn: [x, z], path: [[x, z], ...] },   // where a warband gathers and its way to the gate (walkable)
  bosses: [{ def, x, z, path: [[x, z], ...] }],   // roaming mega-bosses and their rounds
  lava: true | undefined,       // its lakes, rivers and moat are lava (they burn)
  rooms, halls, links, wingAt(x, z), portal,      // the Understock only, see DEPTHS
}
// KeepPlan (js/siege/keep-plan.js keepPlan(zoneId)), all in world metres; boxes as in js/zone.js { x, z, hw, hd, rot }
{ id, x, z, rot, r,             // centre, which way the gate looks, outer radius (nothing else stands within)
  walls: [{ x, z, hw, hd, rot, h, kind: 'outer' | 'inner' | 'tower', keep: true }],   // also in zone.boxes
  doors: { gate: { x, z, hw, hd, rot, h }, inner: { ... } },   // NOT in zone.boxes: they come and go
  moat: { r0, r1, bridges: [{ x, z, len, w, rot }] } | null,
  lord: { x, z }, flag: { x, z }, flags: [{ x, z, h }],         // flags: poles on the walls that fly the owner's flag
  guards: [{ def, x, z, ring: 'yard' | 'inner' }],               // defenders while monsters hold it
  inside(x, z), innermost(x, z) }                              // in the outer wall / in the inner keep

// siege state (js/siege/rules.js), the same from the server. Times are Date.now() milliseconds of this machine.
{ ruleset: 'pve' | 'pvp', keeps: { [keepId]: {
    owner: null | { kind: 'players' } | { kind: 'syndicate', id, name, tag, flag },      // null: monsters
    since, lockUntil, touched,
    doors: { gate: { hp, max }, inner: { hp, max } }, lord: { hp, max },
    raid: null | { id, at, until, strength, max, wave }, nextRaid } } }
```

## Functions between the files

```js
// rules.js: pure, takes and returns state, now in ms, never reads a clock. who = { id, syndicate: null | { id, name, tag, flag } }
newState(ruleset, now, rng)   settle(state, now, rng) -> { state, events }    // raids begin/end, resets, locks
hitDoor(state, keep, door, amount, who, now)  hitLord(...)  takeKeep(state, keep, who, now)  repairDoor(state, keep, door, who, now)
hitRaid(state, keep, kills, now)   canAttack(state, keep, who, now) -> { ok, reason }
heldBy(state, who) -> [keepIds]    depthsOpen(state, who) -> bool    bonusFor(state, who) -> { keeps, damage, health, lanyards }
// each mutator -> { ok, reason?, state, events: [{ type: 'door'|'lord'|'taken'|'lost'|'raid'|'raidOver'|'repaired', keep, ... }] }

// siege.js: attachSiege(G, { say, net, wake }) wraps G.enter / G.step / G.interactables / G.interact the way js/ghost.js does
G.siege = { state, plan, here,              // here: the KeepPlan of this zone or null
  open(), held(), bonus(), who(),           // depthsOpen / heldBy / bonusFor for this player
  travel(zoneId),                           // through a portal: 4 zones, 'siege_depths', or 'home'. -> { ok, reason }
  attackDoor(id), repair(id), take(), taking: { t, of } | null,
  setFlag(flag), flag(),                    // the syndicate's, offline your own
  startRaid(keepId), debug: { setOwner(keepId, 'monsters' | 'players' | 'me'), setDoor(keepId, door, hp), openAll() },   // offline only
  ui: null | 'portal' | 'war' | 'flag' | 'merchant', onChange(f), rev }
// doors and lord are entities in G.world: e.siegeDoor = 'gate' | 'inner' (never moves, no attacks), e.siegeLord = keepId, raiders: e.raider = raidId
// loot.js: siegeDrops(e, { rng, cls, ruleset, bonus }) -> items | null (null: not a siege monster, use the usual tables)
//   MERCHANT_STOCK: [{ id, item, cost }], buyWithLanyards(G, offerId) offline
// js/siege/net.js: siegeNet(Net) -> { state(), hit(keep, target, amount), take(keep), repair(keep, door), raidKills(keep, n), travel(zone), buy(offer), setFlag(flag) }, each { ok, data, error }
// view.js: createSiegeView({ THREE, scene, camera, G, landAt }) -> { build(zone, group), clear(), sync(dt) }; walls that hide the hero go see-through
// ui.js: createSiegeUI({ G, W, D, I, itemCard }) -> { tick(dt), open(what), close() }      admin.js: attachAdmin({ G, W, Net, camera, RIG, env, openPanel }) -> { tick(dt), active }
```

Art files: each exports one builder that takes `THREE` and options and returns `{ object, update?(t), dispose() }`, y = 0 at the
ground, metres, no textures from disk, no lights that cast shadows, few draw calls (merge or instance).

| File | Builder |
|---|---|
| `art/portal.js` | `buildPortal(THREE, { size })` the demonic portal, about 14 m tall, opening faces +z |
| `art/keep-wall.js` | `buildKeepWalls(THREE, { walls, element })` wall and tower boxes with battlements (coordinates as given; `wall.h` tall; one see-through-able material per wall: `object.userData.walls = [{ box, mesh }]`) |
| `art/door.js` | `buildDoor(THREE, { hw, hd, h, element })` + `setHealth(0..1)` cracks, 0 = rubble; faces +z |
| `art/flag.js` | `buildFlag(THREE, { flag, h })` + `setFlag(flag)`; pole and cloth; also `drawFlag(ctx, w, h, flag)` for the 2D designer |
| `art/depths.js` | `buildDepths(THREE, { walls, rooms, halls })` floors, tall walls and wing dressing per `look` |
| `art/raid-camp.js` | `buildRaidCamp(THREE, { element })` tents and banners where a warband gathers |

## Rules in words

1. A keep starts in monster hands: gate, yard guards, inner door, lord. Break the gate, kill the guards, break the inner door,
   kill the lord, stand at the flag for `holdSecs`: the keep is yours. It then cannot be attacked for `lockSecs`.
2. PvE: a taken keep is held by **the players of the server**: everybody gets the bonus. Warbands march on held keeps; while a
   warband has strength left it breaks the doors, and if it is still standing when its time is up the keep is lost.
3. PvP: a **syndicate** holds a keep (you need one to take it, and rank does not matter). Others may attack once the lock is
   over: the owner's guards stand in the yard, there is a "steward" in the lord's place. No warbands.
4. Bonuses count per keep held. Owners repair doors for gold. Untouched monster keeps heal after `resetSecs`.
5. The Understock opens to whoever holds all four. Whoever is inside when a keep falls may stay until they leave or fall.
6. Online the database decides all of it (`supabase/migrations/20261227*`): a client reports hits, the server caps them.

## Changed while building it

- Doors and lords have numbers for a server. Offline you are the whole army: `SOLO` in `js/siege/siege.js` makes your hits on them count for
  more and lords hit softer. The offline world stands still while nobody plays.
- `travel`, `repair`, `setFlag` and `buy` answer with a promise online: `await` them.
- A door is an entity that slides along its own face to the point nearest the hero, so that "how far is it" is right for every skill. Draw doors
  from `plan.doors`. A keep your side holds has no door entity: its health is in the state.
- The Understock's lintels, pits, parapets and room outlines are in `siege.lintels`, `rooms[i].pit`, `walls` with `low`, `rooms[i].pts`.
- Odile gives quests; the desk beside her is the shop (`kind: 'siege_merchant'`).
- Rows for the seed generators are marked `siege: true`: those leave them out, so that older migrations stay as they were applied. After a change
  to siege monsters, loot, quests or a zone's layout run `node tools/gen-siege-sql.mjs`; once the migrations are live, that needs a new one.

## Checks

`node --test tools/siege-*.test.mjs` (rules, loot, story, and that every objective in every zone and room can be walked to), and
`node tools/siege-play.mjs --shots <dir>`: the whole thing played offline in Chrome, with pictures. Keep the pictures out of the repository.

## Known rough edges

- Online, every client plays its own copy of guards and warbands (as with all PvE monsters); the server decides doors, lords, owners and pay.
- Lords and roaming bosses use ordinary monster skills, no mechanics of their own yet. No friendly guards stand in a keep you hold.
- Lanyards stack to ten like any material, so a dear piece takes many bag slots.

## Gear with its own look

`js/siege/art/gear/`: one file a piece (model and icon), built through `kit.js`, listed in `index.js`. A drop is recognised by its
name and base from `NAMED` in `loot.js` (`siegeArt`, `lookId`), epic or legendary: nothing is stored on the item. Never give it
`legendary`, which is the story legendaries' key and brings their powers. All 79 of `NAMED` have one. A new piece needs only its file and its line in `index.js`.
Online the look travels in the position message's `v` as `<id>:<slot>` (0-3 the weapons, online.js `LOOK_ART`); clients that do not know it draw the plain weapon.
A body online shows only legendary pieces, because the server's `corpse_look` writes down no name for an epic.
Armour and jewellery list parts for the bones instead of one model (`wear`, explained in `wear.js`): modelled once at the Shift Lead's
size and fitted to every class and race. `head` hides the model's own helmet, `shoulders` its shoulder pieces. Their place in `v` is 4-14.
In a crowd (`js/simple.js`) whoever is not among the nearest six shows simpler gear: the armour as one mesh on the hero's bones (`crowdWear`), a
weapon as one small mesh (`lod` in `kit.js`), jewellery not at all. Sixty players in full siege sets: 687 meshes, against 294 in ordinary gear.
See them at `tools/siege-gear.html`; `node --test tools/siege-gear.test.mjs` checks the rest.

## Placeholder art to replace

All in `js/siege/art/`, made of plain shapes in code, no textures. Keep each builder's name, options and result, and nothing else has to change.

| File | What it is |
|---|---|
| `portal.js` | the Mouth of Receiving and its other sides in the zones |
| `keep-wall.js` | walls, towers and battlements of all four keeps, coloured by element |
| `door.js` | gate and inner door, with cracks and rubble |
| `flag.js` | pole and cloth, and the flag's drawing (also used by the windows and maps) |
| (lava) | no file: the water surface of `js/scenery*.js` in lava colours |
| `raid-camp.js` | a warband's camp |
| `depths.js` | floors, walls, lintels, pits and dressing of the Understock's six wings |

The monsters are models of the existing world, larger and tinted (`model`, `scale`, `tint` in `js/siege/monsters.js`): candidates for their own.
