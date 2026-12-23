# Punch list

What is still open. Fixed items are dropped once they have been checked in the running game.

## Last play-through (2026-12-22, fresh-player pass)
Headless Chrome 1600x900, one save carried from a new game through all five islands: fish, walk to the vendor, sell,
buy that island's best rod, reel and bait, buy passage. Then phase 2: raft, sail, harbour, row ashore and back, fit the
raft, build the decked boat, win the Flotsam Open. Then New game over that save, and Continue after reloads. A script
cast and fought with the game's input system and often teleported the player to spots; money was added by hand
($200,000 an island) and the sea moves used the debug warp. tools/fishing-test.mjs passes. No game errors.

Fixed and checked: Frostfang's derrick block hung at eye level across the view from the pier head; Ember's bunting ran
down to rail height, so a flag filled the screen at the dock head; the raft's sail filled the view from the helm; in
phase 2 vendors still talked about getting you a boat and the shop still said you had passage.

Looked for after deferred loading and not found: errors or blank vendors with the shop or field guide opened right
after start or arrival (thumbnails fill in over a few seconds), clicking the title card at once, keys mashed through a
travel veil, rowing ashore twice in a row.

Shots: shots/final-{castaway,mangrove,frostfang,lantern,ember,open-sea,fight,catch-card}.png (scenery from a free
camera; open-sea is the flagship staged by hand; fight and card with gear=max).

## First seconds
- A new save that casts the moment the game appears gets frame stalls: up to about 1.2 s in the nibble, 0.6 s at the
  bite and 0.7-1 s in the first fight. Waiting 12 s first: at most 0.25 s. Profiled once on a busy machine: junk
  prewarm (fish/junk.js, mostly the first settle of the weed strands), first buffer uploads in the shadow pass,
  fishing/line.js and the first updates in world/lifeActors.js. A player takes several seconds to reach the dock, so
  most of it is missed; not fixed.

## Looks
- Vendors: jagged collar cloth scraps were reported on Rua, Bev and Thibodeaux. At counter distance Rua and Thibodeaux
  look clean; none checked close up. Tournament host not yet checked with the new heads.
- Castaway: Bev's face is in shade at her counter (a fill light was proposed and not added: it would put another point
  light into every material's shader).
- Water: underwater view is only a blue tint (matters only if the camera can go under).
- Frostfang snow drifts near (13-18, 15-21): reported fixed; terrain heights there are smooth and nothing floats from
  the shop side, not walked by hand.

## Not tried in the running game
- Sloop, trawler and flagship built through play; tournaments 2-5; engine, rod holders, galley, crane fitted; setting a
  course on the chart; sleeping through a passage (the last two were seen in an earlier pass).
- Steering a voyage by hand (watched or skipped).
- Island boats not inspected close up (Ember's charter boat reads Second Wind / EMBER; not looked at).
- Crank motion on the fly and arbor reels; not every rod and reel pairing viewed in hands.
- Phone layout this pass (an earlier pass checked 390x844: HUD, cooler, shop, one catch).
- A real mouse; real touch on a real phone.
- Audio: never listened to by ear. The synth now starts 80 ms after the first click, not inside it: check the first
  sound on an iPhone.

## Speed
Measured 2026-12-22 on an RTX 5070 PC, headless Chrome 1600x900, empty cache, original and new code run alternately,
two runs each, **with other work keeping the CPU 75-100% busy** (re-measure on a quiet machine).

| island | ready before | ready after |
|---|---|---|
| Castaway | 17.6-18.0 s | 11.1-13.5 s |
| Mangrove | 19.4-21.1 s | 10.7-13.6 s |
| Frostfang | 19.8-19.9 s | 10.1-10.5 s |
| Lantern | 22.1-23.8 s | 13.2-15.1 s |
| Ember | 20.6-24.2 s | 12.4-13.9 s |

- Title card: on screen in under 1 s (before: nothing until ready). A click on it is kept and obeyed.
- After "Wash ashore": longest main-thread block 148-358 ms (before 2.2-2.3 s).
- Showing a close-up fish: it is built in the worker now (before, a 0.2-1.4 s stall). Three forced catches on Castaway
  still showed main-thread blocks of 0, 288 and 454 ms (upload and first draw; busy machine, cause not profiled).
- Castaway reached 7.9-8.1 s in earlier runs when the machine was quieter: the 8 s target is met there only, and only
  then. The other four islands were not measured quiet.
- Where the time still goes: building the island on the main thread in one block (2-5 s: CPU-painted textures in
  floraTex, castaway-tex, boatsMaterials, ember_kit; geometry), then vendor textures (vendorMaterials, about 0.5 s),
  then first draws linking the shadow and mirror shader variants (about 1 s). Next: paint those textures in workers and
  yield inside the island builders.
- Triangle budget about 1.5M per scene (main + mirror + shadow). Castaway 1.6M at spawn, 1.77M from the dock end (main
  1.0-1.07M; gulls have since left the mirror pass). Frostfang 1.5-2.9M depending on the view (2.90M looking back from
  the pier head). Ember is still over, mainly plants and basalt columns in the mirror and main passes (flora-batch
  about 193k in each of shadow, mirror and main; ember-columns 201k in the mirror): give BatchedMesh a reduced range or
  per-instance culling there. Older figures: Mangrove 1.9M, Lantern 2.4M, flagship 1.65M, voyage 1.2M, tournament
  1.85M. Wildlife has no distant low-detail meshes.
- Median frame 3-9 ms at 1600x900 on an RTX 5070. Never measured on a mid-range GPU.
- Changing Beautiful/Fast applies at once, except detail distances and cloud sizes (next place / reload).

## Balance
- Phase 2 sims at medians 43-54 min (p90 up to 65) across 0/25/50% cup win rates; target 45-60. Cooler-sale time (70 s
  in tools/sea-sim.mjs) has not been timed in game. Leviathan Cup is hard without sailing to a ground during it; play
  it by hand before changing its band.
- Phase 2 fish pay far more than the yard asks (a mako can fetch over $7,000 from the raft), so salvage materials
  are the real gate. Play it by hand before retuning.

## Before publishing
- docs/ is about 850 MB of screenshots (the game without it is about 16 MB). Keep it out of the deploy.
- og image and SEO tags (tools/seo.mjs, tools/versions.mjs).
