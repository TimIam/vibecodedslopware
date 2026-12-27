# Aisle of the Damned: handoff (2026-12-20)

**Round 3 release.** See [Round 3 results](ROUND-3.md) for tests, performance measurements and limitations. For design context see DESIGN.md and SHARED-IDS.md.

## What the game is

A browser MMO ARPG: Diablo + WoW + Moonlighter, where your house is a supermarket you build, stock and staff, and other players walk in and buy from it. Ten DAoC-style classes, five races, max level 25, PvE and PvP servers of 128 players, a "bag of saving" (6 protected slots out of 25, everything else lootable by your killer on PvP). Tone: cursed-supermarket fantasy (Bouncer, Butcher, Shift Lead, Shoplifter, Stocker, Greeter, Mender, Wrangler, Hexer, Auditor).

The first boss, Grubb, Warden of Two Rocks, is borrowed from the owner's other game (`/the-endgame-is-3d/assets/boss.glb`). He walks from rock to rock, never dies, and turns ally at 50%. Do not replace him.

## Where things are

The client lives in aisle-of-the-damned/ and the seven game migrations are in supabase/migrations/ at the repo root.

The game is three.js ES modules with no build step. three comes from the repo's `/the-endgame-is-3d/vendor/three`, so serve the **repo root** with any static server and open `/aisle-of-the-damned/`.

URL flags:

| Flag | Effect |
|---|---|
| `?gfx=ultra` / `high` / `medium` / `low` / `soft` | graphics preset; wins over the settings and locks them (js/gfx.js, js/ui-gfx.js; check with tools/gfx-check.mjs) |
| `?seed=N&frozen` | deterministic run (the sim does not step on its own) |
| `?notutorial` | skips the tutorial. Tutorials also skip under `navigator.webdriver`. |

Test hooks: `window.__ad` (step, teleport, render, fxFeel, ui, env, ...).

### The rules contract

`docs/SHARED-IDS.md` holds every id and rule all modules share: races, classes, gear slots, stats, rarities, professions, quality 94–101. Read it before changing data.

| Doc | Covers |
|---|---|
| `DESIGN.md` | the pitch and loops |
| `CLASSES.md` | classes, crowd control, diminishing returns |
| `ITEMS.md` | items, loot, crafting, prices |
| `STORY.md` | story: 29 questlines, 13 legendaries |
| `WORLD.md` | 30 zones, monsters, dungeons, XP |
| `BACKEND.md` | the Supabase schema and RPCs |
| `MODELS.md` | every model, build order, rig and material conventions; the modeler's brief |

### Rules and data (single source of truth)

| File | Holds |
|---|---|
| `js/classes.js`, `js/combat.js` | classes and combat rules, deterministic. CC is 2.5× on monsters, with DR full → ½ → ¼ → immune. |
| `js/items.js` | items, loot, crafting, prices, `STACK_MAX` |
| `js/story.js`, `js/world.js` | story; world, XP curve, world bosses |
| `js/data.js` | goods, shop data |
| `js/economy.js` | sinks: wear, rent, wages, fees |

### Runtime

| File | Role |
|---|---|
| `js/main.js` | renderer, loop, UI glue. Shared by everyone: make small edits, never reformat it. |
| `js/game.js` | the offline world sim |
| `js/fight.js` | adapter over `combat.js` |
| `js/grubb.js` | the Grubb encounter |
| `js/worldboss.js` | world bosses |
| `js/dungeon.js`, `js/zone.js` | dungeons; zone layout |
| `js/quests.js` | quests |
| `js/shop.js` | shop rules |
| `js/shop-view.js` | the 3D shop |
| `js/bag.js` | the bag |
| `js/nav.js` | pathing |
| `js/formation.js` | where the computer-run members of your group walk, stand and fight round you |
| `js/net.js` | Supabase client plus the offline localStorage / BroadcastChannel fallback |
| `js/online.js` | sync |

### Art at runtime

| File | Role |
|---|---|
| `js/models.js` | GLB loader. Provides `skelClone`, `release`, `keep`, tints. |
| `js/chars.js` | procedural character animation, gear display, spring bones, hand attach |
| `js/monanim.js` | monster clips |
| `js/camrig.js` | camera |
| `js/scenery*.js` | ground, scatter, sky, post-processing, themes, detail textures |
| `js/vfx*.js` | pooled particles; `vfx-feel` handles hitstop and shake |
| `js/ui*.js`, `css/game.css` | UI: plates, auras, windows, chat, map, settings, portraits, menu, intro, tutorial, toasts, keys |
| `js/audio*.js` | all sound, synthesized in code |

### Art sources

All models come from Blender scripts in `tools/art/`. They export GLBs to `assets/blockout/` (the folder name is historical; these are finished models). There are no texture files; colours are painted vertex colours with baked AO.

| Set | Scripts |
|---|---|
| characters | `characters.py`, `charlib.py` |
| monsters | `monsters.py`, `monlib.py`, `mon_*.py` |
| environment | `environment.py`, `envkit.py`, `envprops.py`, `envrace.py`, `envr3.py` |
| shop | `shop.py` |

Rebuild everything in the right order with `node tools/art/build_all.mjs`. `tools/build_blockouts.py` now keeps finished GLBs. Blender 5.1.2 runs headless at `C:\Program Files\Blender Foundation\Blender 5.1\blender.exe`.

## Checks

Run from `aisle-of-the-damned/`. Set `NODE_PATH=C:\Projects\vibecodedslopware\node_modules` for playwright-core; the worktree has no `node_modules` of its own.

| Command | Result now |
|---|---|
| `node --test tools/*.test.mjs` | Includes game logic, movement, all 50 starting combinations and projectile timing |
| `node tools/items-check.mjs`, `world-check.mjs`, `story-check.mjs` | pass |
| `node tools/duel-sim.mjs --quiet` | all class and CC rules pass (tanks can't beat healers) |
| `node tools/backend-check.mjs` | 951/951. Set `AOTD_PGLITE=<path to @electric-sql/pglite>` to really execute the SQL; without it the SQL runs dry. |
| `node tools/smoke.mjs` | 0 errors; writes `docs/shots/` |
| `node tools/playthrough.mjs --legendary --world-bosses --no-assist` | Level 25, 13 questlines and all six world bosses offline |

Other tools:
- `tools/leak-check.mjs`: GPU memory flat across zone hops.
- `tools/art/layout-check.mjs`, `char-check.mjs`, `tools/vfx-feel-sim.mjs`, `tools/econ-sim.mjs`, `tools/audio-check.mjs`.
- Screenshot tools: `tools/ui-r2-shots.mjs` / `ui-r3-shots.mjs`, `tools/vfx-shots.mjs`, `tools/art/*-shots.mjs`.
- Real-input playtest: `tools/qa-play.mjs`.

Rerun `tools/gen-backend-seed.mjs` after changing items, classes, story, world or data. It writes the generated seed block into the **fixes** migration.

## State of the work

Round 1 (finished): all art was replaced: 18 people, 40 monsters and bosses, 30 zones, the shop, the UI, VFX. Screenshots are in `docs/art/*.png`.

Round 2 (finished):
- stability: deterministic smoke, GPU leak fixed, monster separation;
- camera closer, race body variants (50 hero GLBs), visible gear;
- five distinct capitals, see-through occlusion, dungeon doors and props;
- UI: nameplate declutter, aura icons, draggable windows, chat, compare tooltips, drawn map, settings, live portraits;
- VFX contrast, Grubb's fire breath, monster glow and floor fixes;
- gameplay: legendary chains wired, Act 2 stall fixed, server/client XP and stack sizes aligned, server mints rewards.

Screenshots are in `docs/art/r2-*.png`.

### Round 3 original brief (historical)

The notes below describe the starting point. The [completion report](ROUND-3.md) supersedes the original task list and test status.

1. **Audio** (`js/audio*.js`, `tools/audio-preview.html`, `tools/audio-render.mjs`, `tools/audio-check.mjs`).
   - Done: adaptive music per region, ambience, SFX, a mixer on the settings sliders. It is imported in `main.js`.
   - To do: audition everything in `tools/audio-preview.html`, check levels, confirm every hook fires (combat, loot, UI, shop sales, zone change), and make sure nothing throws headless.
2. **Fields at the closer camera** (`js/scenery-detail.js`, `js/scenery-sky.js`, `js/scenery-ground.js`, `tools/art/envr3.py`, `environment.py`, `envprops.py`).
   - Goals: high-frequency ground detail, fuller open fields, a real sky with cloud shadows, metal not turning blue in shade (env map), finer cobbles.
   - The envr3 GLBs may not be rebuilt or placed yet. Review all 30 zones at default zoom (`docs/art/r2-characters-fight.png` shows the old problem: flat, smeary, empty field).
3. **Onboarding and menus** (`js/ui-menu.js`, `ui-intro.js`, `ui-tutorial.js`, `ui-toasts.js`, `ui-keys.js`, `ui-events.js`, `ui-format.js`).
   - Built: title → server → character list → create flow, pause menu, intro fly-in, one-time tips plus a Help codex, key remapping, map zoom/pan, feel sliders, toasts.
   - To do: walk the whole flow at 1280×800 and 1920×1080; `tools/ui-r3-shots.mjs` was mid-edit.
4. **Endgame and economy** (`js/worldboss.js`, `js/economy.js`, `tools/econ-sim.mjs`, edits in `combat.js`, `fight.js`, `game.js`, `items.js`, `bag.js`, `shop.js`, plus the fixes migration). Goals:
   - legendary powers as real procs;
   - the Register (unattended till) and the Bag (7th protected slot, 27-slot bag);
   - drinkable consumables (`use_consumable`);
   - world-boss story mechanics;
   - real systems behind the flavour chain conditions (guard staff, min staff, returns, self-looted, listing age, seller level);
   - inflation kept bounded.

   The agent stopped right before "the big game.js patch", so expect gaps. Verify with `playthrough --legendary` and add `--world-bosses` if missing.
5. **VFX, monster and character finish** (`chars.js`, `characters.py`, `monlib.py`, `mon_*.py`, `tools/art/mon-floor.mjs`, `mon-tints.mjs`). Goals:
   - fire-breath hit timing and debuffs that wait for the projectile;
   - remove the attack-clip root hop;
   - gear shown on other players and party allies via `online.js`;
   - race variants for staff and customers;
   - thicker rarity trim;
   - name labels at real head height.

   GLBs may need a rebuild: `node tools/art/build_all.mjs`.
6. **QA and performance** (`tools/qa-play.mjs`, `js/nav.js`). A real keyboard and mouse playtest with perf tables at high and low tier and with CPU throttle. It stopped while wiring click-to-move pathing (`nav.js`) into `game.js`. Run `qa-play.mjs`, fix what it finds, and measure load time and asset size (character GLBs alone are about 18 MB).

### Remaining observations

- **Ground:** the walkable ground is flat (entities are simulated at y = 0; `hero.y` is actually z). Relief is painted only.
- **See-through:** it only follows the hero.
- **Doors:** click movement through the Root Cellar passed. Other layouts can still differ.
- **Assets:** all 211 GLBs total 56.67 MiB. The client prioritizes the selected hero and loads other variants as needed.
- **Map:** terrain is decorative and doesn't match in-zone layout.
- **Shop:** fridge stock is hard to read; `fix_endcap` can't be placed; no instancing for stock.
- **Feel:** hitstop and shake were tuned by simulation, not by a person playing.
- **Coverage:** all 30 zones were reviewed at default zoom. See the report for the graphics tiers and browser timings.

## Backend / Supabase

The game DB is the old, idle **forageAI** project, ref `rnvbhpuuefctidhzckzd`. The owner approved its use for the game. **Never touch `forageAIv2`**: it is busy production for other products.

The original schema is complete, through the terrain and sight migrations. Keep the original migration unchanged. The project was updated by SQL query without recording Supabase migration history. Do not replay these scripts against it. See [backend operations](BACKEND.md#release-configuration).

Two guest accounts joined in separate browsers, saw one another move, traded in both directions and retained the correct balances after reloading. Corpse looting was verified directly against the database API. Open-world PvP uses 10 class loadouts, server-validated movement, cover and shared target HP. The Handbook shows all 40 actions. The three-player test rotates through all ten classes and checks the town boundary, movement rejection, class abilities and shared health. See [the field rules and test commands](BACKEND.md#pvp). The Duel Post remains a practice fight and dungeon companions still use AI.

## Owner preferences

- The owner (Tim) wants it to look and play like a polished commercial (AAA) release.
- Detailed 3D modelling was meant for "Astra 6.3"; `MODELS.md` is the brief: 1 unit = 1 m, origin at the floor, facing -Y, tri budgets, `slot_NN` empties on shop fixtures. Replacing a GLB at the same path and name just works, as long as rigs keep the bone names in `MODELS.md`.
- Low-cost Meshy builds (smart-topology or lite, mesh only, 5 credits) were pre-approved as a fallback for weak models.
- Don't commit, push or deploy unless he asks. The site's other games share this repo, and production is deployed by hand.
