# Aisle of the Damned | Round 3

The initial offline benchmarks below were recorded on 20 December 2026. See [release verification](#release-verification) for subsequent performance and live backend checks.

## What changed for players

- Each capital has a lone level-one quest target. Monsters respond to ranged hits beyond their normal detection radius. Click movement routes around buildings, stops at unreachable destinations and clears the old action when you change targets. Clicking a drop takes priority over skinning.
- Eight ranged skills now apply their effects on impact. Grubb's breath gives 340 ms to sidestep and cancels when he changes sides. Character nameplates follow head height and look for a free gap before covering another name or the HUD. Party frames select allies. Rarity trim, remote gear, monster colours and character poses were checked in the game.
- Fields use the existing Round 3 props, finer paths, grass, sky and cloud shadows. Lighting was adjusted in shaded areas. The client loads the selected hero first and defers unrelated models.
- Zone ambience prepares its one-shot sounds before they can fire. Music loads the instruments for the incoming theme before switching. Combat, loot, the till, menus and zone transitions have browser checks.
- The **Hire** button manages cashiers, guards, barkers, stockers, janitors and the returns desk. Price edits commit on Enter. The legendary Register runs an unattended till. The Bag of Holding On expands the bag to 27 slots and adds a seventh lock for goods and materials.
- Drag a consumable onto a button under the bag to assign a shortcut. Each use or sale takes one dose. The character sheet shows wear and repair costs. Shop debt, returns and cooldowns survive logout. Deleting the last-played character keeps Continue available for the next save.

## Verification

| Area | Result |
|---|---|
| Automated checks | 56/56 Node tests passed, including movement, all 50 race and class combinations, combat timing and shop state. Item, world, story and 30-zone layout checks passed. |
| Story and bosses | One offline bot reached level 25, completed 13 questlines including The Final Cut, defeated six world bosses and made 258 sales with zero assists. Separate event tests exercised all 13 legendary chains under both rulesets. |
| Economy | Eight checks passed for 128 simulated players over fresh and mature weeks. At level 25, expenses removed 59% of generated gold in mature PvE and 58% in mature PvP. Both markets ended at 0.75 times fair gear value. These are seed 7 projections. |
| Browser controls | Keyboard and mouse runs covered travel, loot, chat, rebindings, shopping, pricing, hiring, party targeting, dungeon doors, death, respawn, Grubb and PvP loot. The roster passed 12/12 steps and the final dungeon run passed 10/10. The route uses setup shortcuts for levels and encounters. |
| Menus | 80/80 checks passed at 1280×800 and 80/80 at 1920×1080. Both runs covered creation, the intro, tips, keys, map, panels, logout, deletion and Continue. The test restored exactly 123,552 gold after logout. The dense nameplate grid passed at each size in both display modes. |
| Art and motion | All 30 fields reviewed at default zoom on low settings, four also on high. Checked 40 monster models, race variants, gear on two offline browser clients, projectile timing, sidestepping and hit-stop. Class and crowd-control rules passed at 200 duels per pair. |
| Audio | All 14 rendered mixes stayed below clipping. The loudest peaked at −3.7 dBFS. The final in-game audio check played 76 cues with zero misses and no page errors. |
| Memory | Across 27 scene changes, laps two and three ended at 384 geometries, 115 textures and 72 shader programs each. The test reuses the same duel class to separate loading another kit from a leak. |
| Smoke and database | 45/45 browser checks passed and 93 models loaded with none missing. A potion in the seventh lock triggered a warning, and swapping goods back into slot 27 worked in both the UI and the offline server. The offline mirror reported two refusals during accelerated test setup, an early quest hand-in and missing Tin Scrap after materials were supplied directly to the client. Local SQL checks passed 951/951. |

## Load and frame timing

Chrome ran headless at 1600×900 on localhost. The first run used a new browser context and the second reused it. The server requested revalidation and sent uncompressed files on both runs. Gzip sizes are estimates. Network latency and live server calls are outside these measurements.

| Milestone | First run | Repeat |
|---|---:|---:|
| Title code ready from navigation | 437 ms | 142 ms |
| First contentful paint | 868 ms | 108 ms |
| Join to world | 1,877 ms | 847 ms |
| Join to hero model | 1,895 ms | 865 ms |
| Join to first-zone asset completion, approximate | 2,176 ms | 1,143 ms |

The title requested 7.93 MiB. Through the first zone, 97 requests totalled 11.10 MiB, about 3.66 MiB with gzip. The full 211-file GLB library is 56.67 MiB, including 16.19 MiB for the 50 hero variants. The largest first-load file was `env_props.glb` at 3.86 MiB.

### Frame times on this machine

Each cell gives the median and 95th percentile in milliseconds. Lower is faster. The test ran alone in Chrome with the frame limit and GPU vsync disabled. The 4× columns use Chrome CPU throttling. These are short samples from one machine. They do not predict a player's displayed frame rate.

| Scene | High 1× | Low 1× | High 4× | Low 4× |
|---|---:|---:|---:|---:|
| Title | 17.3 / 18.0 | 17.4 / 18.0 | 17.5 / 18.1 | 17.5 / 18.0 |
| Field walk | 2.0 / 2.6 | 2.0 / 2.5 | 11.3 / 15.5 | 10.9 / 14.8 |
| Four-enemy fight | 2.2 / 3.1 | 2.2 / 3.1 | 13.0 / 31.0 | 13.0 / 29.8 |
| Two Rocks | 2.0 / 2.7 | 1.9 / 2.7 | 11.6 / 15.5 | 11.3 / 15.6 |
| Town | 2.0 / 2.5 | 1.9 / 2.5 | 10.6 / 15.2 | 10.4 / 14.4 |
| Open shop | 1.1 / 1.6 | 1.1 / 1.6 | 6.5 / 12.1 | 6.4 / 12.3 |
| Dungeon group | 2.7 / 5.1 | 2.6 / 4.4 | 15.7 / 32.1 | 15.4 / 32.0 |
| Dungeon boss | 2.6 / 4.0 | 2.5 / 3.8 | 14.6 / 31.9 | 14.5 / 31.8 |
| Open windows | 3.2 / 4.1 | 3.1 / 4.1 | 18.5 / 32.6 | 18.0 / 33.1 |

**Remaining pauses.** Throttled combat reached 30–32 ms at the 95th percentile on both settings. The high preset also showed isolated spikes during ordinary play, the longest at 481 ms in the open shop. The worst frame on first entering a field was 332 ms, town 248 ms, a dungeon 83 ms and a shop 143 ms. Revisiting the field, town and dungeon still produced 230, 176 and 202 ms frames respectively. Zone loading and the occasional shop pause deserve profiling on player hardware.

## Reproduce

Run from the game directory with Node and Chrome. Set `NODE_PATH` to the checkout's `node_modules` containing Playwright. Use the root of the shared repository when serving the game manually so the Three.js and Grubb paths resolve.

```powershell
node --test tools/*.test.mjs
node tools/playthrough.mjs --legendary --world-bosses --no-assist
node tools/econ-sim.mjs --ruleset pve --check --quiet
node tools/econ-sim.mjs --ruleset pvp --check --quiet
node tools/smoke.mjs --shots docs/art/round3/smoke
node tools/ui-r3-shots.mjs --gpu --out docs/art/round3/ui1280
node tools/ui-r3-shots.mjs --gpu --hd --out docs/art/round3/ui1920
node tools/audio-render.mjs --live --out docs/art/round3/audio
node tools/qa-play.mjs --only route --gfx high --shots docs/art/round3/route --json docs/art/round3/route.json
node tools/qa-play.mjs --only load,perf --tiers high,low --frames 150 --throttle 4 --shots docs/art/round3/perf-final --json docs/art/round3/perf-final.json
```

For the SQL run, set `AOTD_PGLITE` to the installed `@electric-sql/pglite` package directory before running `node tools/backend-check.mjs`. Check that SQL execution was enabled.

## Release verification

Chrome at 1280 × 800, High quality, GPU rendering. Synchronous work on first shop entry fell from 360 to 59 ms. First field visits fell from 226 to 94 ms in Middling Wood and 244 to 85 ms in Gillshade Glen. Repeat town visits took 12–14 ms, repeat field entry took 26 ms and customer arrivals took 2–3 ms. Initial character loading still had a 433 ms frame. Timings depend on hardware and cache state. Run node tools/art/transitions.mjs to measure travel.

The original Supabase project passed a two-browser presence, movement, shop trade and reload check. Victim confirmation and corpse loot were tested through the RPCs. The subsequent open-world PvP release adds live player combat outside safe towns. The Duel Post and dungeon companions still use AI.
