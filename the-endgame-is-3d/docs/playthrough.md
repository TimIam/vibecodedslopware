# Play-test of the whole game (2026-12-08)

A bot plays the real page from the title to the ending and on, and takes pictures. Everything below was run on
headless Chrome with SwiftShader (software GL): pictures, counts and flow were judged, not frame rate. Nothing was
committed; `the-endgame-is-me/` was not touched.

## How to run it

```
PORT=3170 node tools/dev.mjs                                   (worktree root, in another terminal)
node the-endgame-is-3d/tools/playthrough.mjs --port 3170 --out <dir>            the whole thing, about 15 minutes
        [--parts run1,ngplus,run2]   which parts (default all three, in this order)
        [--w 1280 --h 720]           the window
        [--levels 3]                 run 1 stops after this level's Hoard
        [--start 5]                  debug shortcut: run 1 starts on level 5 with everything owned (not a clean run)
node the-endgame-is-3d/tools/playthrough.mjs --parts tour --w 390 --h 844 --out <dir>     every screen once, at a size
```

It writes numbered screenshots and `report.json` to `--out`, prints a summary, and exits 1 on any page error, console
error, HTTP error, soft lock (nothing about the level changes for 60 s of play, or no end after 500 s) or flow
failure (a button that is not there, a mode or level that is not the expected one, a look or slot that did not take).
Console warnings are listed. A screenshot is taken at every milestone, at the first cast of each ability on each
level, when the boss goes down, and every 20 s of play. Every two seconds of play it also compares what the rules
hold with what the view drew (boss, heroes, pets, riders, horses, corpses, ghosts, loot, fires, drains, adds: the
count `tools/check.mjs` makes) and lists any difference under `mismatches`.

What is real and what is helped:

- Real mouse clicks and keys: the title menu (New Game, "Replace save?", Continue), Phenotype (every part by its
  radio button, the fur wheel, Cow Skin, Back, Save), Escape to pause, Save and Quit, the Hoard (ability list, Mutate,
  Heal, the Loadout tab, slot list, Next level, Lumber on), the game over card (Loadout, R to respawn), the ending
  (Enter), the won card (New Game +). On level 1 the page's own loop is played for a few seconds with D held, the
  mouse button held (Swipe) and Q (slot 3).
- The fights are stepped through `__bh3.tick` with the game frozen (so a level takes seconds, not minutes): the bot
  walks the patrol or its level's goal, aims at the nearest hero, and presses whichever owned ability is ready and
  in range, least used first; Space roars in a crowd and shakes a horse guy off. Cutscenes, the ending, the level
  changes and the LOADING wait run on the page's own loop.
- Helped, and counted under `assists` in the report: the boss's health is topped up below 30% (never in the run that
  is meant to die); points are granted so the Hoard plan can be bought; a level's progress is pushed on (laps and
  Chaos to the 25-man after 25 s and the 40-man after 65 s; a wall section's health once the boss is at it; the
  herd's waves 3 to 9; the Minotaur's health after 45 s); the last of a 40-man is thinned after 40 s; the heap in
  the moat at the old bridge is made up; castle stone far from the boss is knocked down after 90 s; a prop that has
  the boss stuck for 4.5 s is knocked over. In run 2 the City Wall is reached by `jump(5)` and the first raid is
  called by `TEST.spawnRaid`.
- Every level of run 1 is entered and left by the shell's own flow: the `'store'` event, the Hoard's Next level,
  the walk-off through the breach (levels 5 and 6), `'won'` and the ending. The secret level is entered by walking
  round the wall twice and killing the Evil Cow, and left by the Minotaur's cutscene.

## What the last full run covered (1280 x 720, exit 0)

No page errors, no console errors or warnings, no flow failures, no soft locks, no count mismatches (about 700
samples). 229 screenshots, all looked at (contact sheets, and full size wherever something looked off).

- **Run 1:** boot, title and attract (ready levels only), Phenotype from the title, New Game, levels 1 to 7 in
  order with the Hoard after each, the win, the ending (bars, caption, hearts, skip), the won card with a new best.
- **Abilities:** all ten cast in fights by the end of level 4 (totals over the whole run: Swipe 264, Stomp 134, Fire
  Breath 118, Ice Floor 49, Roar 43, Tail Sweep 42, Lightning Beam 38, Stun Charge 24, Call Adds 15, Zoomies 14, and
  17 shakes). All seven others bought to their last level in the Hoard after level 4 and fought with on levels 5, 6
  and 7 with a different Loadout each (wall: adds, beam, ice, charge; city: zoomies, tail, beam, charge; castle:
  breath, adds, ice, tail; Thicker Fur 3 throughout: 7000 health). Swipe, Stomp, Fire Breath and Roar are maxed
  too by level 7. The Hoard's preview was pictured for every ability bought.
- **Looks** (set in Phenotype from the pause card, preview checked to be the 3D boss, then fought with): default;
  six legs + long neck + bat wings + croc snout + ram curls + club + hooves (green); eight legs + tentacles +
  cyclops + antlers + frill + shell + stinger (blue); no legs + bird beak + mane + mushrooms + whip + talons; no
  legs + tentacles + long neck + dorsal plates + turtle beak + fox brush (red); six legs + tentacles + bat wings +
  antlers + spiked collar (pink); eight legs + long neck + bat wings + cyclops + ram curls + stinger; and after the
  Minotaur, Cow Skin + Booper + Short Horns + Switch + hooves. Markers: TomTom arrow, Victim on a cross, Black hole,
  Disco ball (Sparkles in the tour).
- **New Game+:** from the won card: level 1 with everything kept (ng 1), the Hoard, the arrival on level 2.
- **Run 2:** New Game over a save ("Replace save?"), a death nobody prevents (the bot stands still in a 40-man),
  the boss going down, the game over card and its line and stats, the dead Loadout (a slot changed, kept), R to
  respawn (paused, level 1), a level played, the Hoard, Save and Quit, a page reload, Continue (same level, clock
  and abilities, paused), the City Wall twice round, the Evil Cow and her cutscene, the fen (waves, the Minotaur,
  his cutscene), up into level 6 with COW SKIN UNLOCKED, the cow look worn and fought in.
- **Window sizes** (`--parts tour`, every screen once: title, Phenotype, play, pause, Handbook, Humanstiary,
  Controls, the Hoard and its Loadout and leave card, all eight levels, a raid, game over, ending, won):
  1280 x 720, 1920 x 1080, 800 x 600 and 390 x 844. The view is the largest 16:9 that fits, centred (390 x 219 in
  the phone portrait window); the HUD scales with it and nothing of it is cut off; the menus are the 2D page's own
  and scroll where they do not fit.
- **Cold entry:** each of levels 2 to 8 entered on a fresh page before its files were there (they are fetched when
  a level is entered now): built from placeholders, rebuilt when the file lands, no warnings.

Draw calls seen (the most in any sample): clearing 421, forest 400, farms 387, village 426, wall 387, city 256,
castle 492, fen 155.

## What was fixed

1. **The fen went dark for good on arrival** (`js/levels3d/fen.js`). When the fen was built before `env_fen.glb`
   had landed (which is every first visit now that a level's files are fetched as it is entered),
   `liveInstances()` returned a stand-in without `begin()`, `under()` threw on its first call, and the engine
   stopped calling it for the session: the lit circle stayed where the boss arrived and it fought the whole herd
   as a silhouette in the black, with no pools, wisps or mist. The stand-in now has `begin()`. Seen in run 2's
   pictures and as a console warning; gone in the last run.
2. **Floating numbers hid the boss** (`js/hud.js`, `drawWorldText`). With the 3D HUD's ink outline every score is a
   small dark plate, and the boss tramples crops and wrecks things where it stands, so three or four of them
   stacked on it and hid it whole (seen on the farms and in the city, and with SQUISH and ZOOMIES). A text that
   would be drawn over the boss is now drawn above its head instead, in a stack of four slots, and stays with it for
   its life. Texts anywhere else are where they were.
3. `tools/playthrough.mjs` is new.

## Still open

- **Banners over the top third.** A level banner and its line (y 31 to 55 of 180) cover whatever is under them for
  three or four seconds; the boss walking the north edge is behind it, as in 2D, but the backing makes it darker
  here. Barks overlap each other in a crowd, as in 2D.
- **The city reads crowded.** Between two rows of roofs the boss is small and often half behind a dithered house;
  with smoke and fire it takes a moment to find. It never disappeared in a picture, but it is the least readable
  level.
- **Charge:** the model turns and gallops home head first where the 2D sprite slides back with its facing locked
  (boss agent's choice, documented in boss3d.js). Rules unchanged.
- **Phone portrait:** the game is a 390 x 219 strip; in the Hoard the heal row runs 42 px off the right edge and the
  Loadout's list overlaps the slot buttons; the Humanstiary's Prev / Next are cut at the edges. All three are the 2D
  page's CSS.
- A loaded game shows OFF THE PATH until its first step (the respawn and Continue cards), as in 2D.
- A level's hook that throws once is never called again that session, even after the level is rebuilt
  (`safe()` in render3d.js). Harmless now; it is what turned the fen's missing `begin()` into a whole level in the
  dark.
- The bot is a strong player: it cannot say whether a level is fair, and it never lost a fight it was trying to win.
  Its help (above) means raid sizes and timings seen are not a normal run's.
- Not exercised: a controller, touch, the debug mode, Handbook and Controls beyond opening them, sound, a real GPU.
- From the integration report, unchanged: zapped heroes have no x-ray skeleton, Ice Floor does not fold up walls,
  raids are over 300 draw calls.
