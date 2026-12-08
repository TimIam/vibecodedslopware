# The shell: `js/main3d.js`, `index.html`, `js/hud.js`

The page of the whole game. `main3d.js` is the 2D game's `the-endgame-is-me/js/main.js` kept line for line wherever
it can be (294 of its ~950 lines differ or are new; every difference is marked `// 3D:` in the file). Every rule and
every shell module is imported unchanged by absolute URL from `/the-endgame-is-me/js/`: `world, art, audio, music,
title, menu, attract, appearance, save, debug, achievements, controls` (and through them `nav, furpick, humanstiary,
tally, render`; `humanstiary` alone is given `js/humdraw3d.js` in place of `render.js`, see `docs/humanstiary.md`). Saves, settings, look, name, best score, achievements, tallies, cow unlock and New Game+ are the 2D
game's own `bosshours.*` keys: a run saved in 2D continues in 3D and back. `g.counts = true` as in 2D.

## Layout

`index.html` is the 2D page (every id and all its CSS) with these changes: the import map's `scopes` entry and the `.hum canvas.hum3d` rule, which put 3D portraits in the Humanstiary (`docs/humanstiary.md`); and `<canvas id="game">` became
`#stage > #view (WebGL) + #hud (320×180 2D canvas, see-through, pixelated) + #loadBar`; the import map for three;
`#preview` sits in `.pvWrap` with `#preview3d` laid over it. Plus `#nogl`. `/splash.js` (`data-manual`) plays as in 2D.

`fit()` sizes `#stage` to the largest 16:9 that fits, calls `R.setSize`, and still sets `--cw`, `--ch`, `--u`
(the title stage's CSS needs them). Everything the 2D game drew on its buffer over the world is drawn on `#hud`.

## Flow (modes are the 2D ones: `title | play | store | paused | ending | won | over`)

| step | what happens | differs from main.js |
|---|---|---|
| boot | sound gate → splash → **wait for `assetsReady`** → `booted` | the asset gate: `loadAssets()` (everything that is not a level's) + `R.ensureLevel('clearing')`, bar in `#loadBar`. Nothing else is fetched for the title but what `R.preloadKnown()` asks for (the Low Wood, and the levels this browser has played before): see `docs/perf.md` §4. While not booted the first attract fight is drawn under a black overlay to warm the shaders |
| title | `R.render(attract.g, { bare })`; on `#hud`: world text, black at `0.65 + 0.35·fade`, then the logo | `title.draw` gets a canvas of its own (`logo`) whose self-`drawImage` (the screen kick) is caught and given to `#view` as a CSS translate of the same buffer px, so the background jumps as in 2D. The next clip is cut to by `attractNext()`, which steers attract.js's level roll to a level that is `R.levelReady` (it answers the one `Math.random()` call that picks it); a clip that still lands on one that is not is replaced (up to 3 tries a frame) |
| play | `R.render(g, { mx, my (world px), cursor, calm, frozen, muted })`, then `drawWorldText`, `drawBlood`, `drawHud`, `drawCursor` on `#hud` | aim = `R.pick(mouse)` once a frame (the ground under the mouse); `mouse.x/y` are still buffer px for the crosshair. With a pad the crosshair is the projected gaze point |
| paused / over | same frame, card over it | - |
| store | as 2D (heal, slots, buying, leave lines, dead Loadout, debug Hoard) | `paintDemo` = `R.renderTo(#demo, demo, { bare, calm, crop: { x: 10, y: 28, w: 240, h: 135 } })`; no second renderer. `#demo` is sized 480×270 × min(dpr, 2) |
| next level | `closeStore` → `nextMap(g); R.reset(g); stageMusic; writeSave` | then `awaitLevel(g)`: if the level's files are not here, `waiting` stops the step loop and `LOADING...` shows on the HUD until `R.ensureLevel` settles. Same after `start()` (Continue), the `'stage'` event (secret level in and out) and debug's level jump |
| ending / won | `endingStep` as 2D; picture `R.render(ending, { bare })` | hearts are projected (`R.project(h.x, 12 + 9t, …)`, rising straight up), bars, caption, prompts and the warm wash drawn on `#hud` |
| New Game+, Continue, Save and Quit, pagehide save, best score, MEGA / MOO / DANSE_MOOCABRE | verbatim | - |

Other differences: `setCalm` is gone (`calm` goes in every view); `R.reset(g)` names the game instead of "the main
one"; `debug.click` gets `aim − g.cam`; `debug.draw(buf)` is not called (its flat 2D outlines would not sit on the 3D
scene): instead the selected thing gets a gold bracket and `DEBUG` shows on the HUD. Inspector window, level jump,
free Hoard and camera panning work. Kept from the demo: `#nogl`, `?q=` (now `auto|floor|lean|low|medium|high` or `0..4`, `docs/perf.md` §3), `?fps=1` (also shows the tier in force).
`openStore` calls `R.preloadNext(g)`: the next level's files start to come while the Hoard is open.

Phenotype: each frame while the panel is open, if `typeof R.bossPortrait === 'function'`, main3d calls
`R.bossPortrait(#preview3d (464×464 2D canvas), look, yaw)` (yaw 0..2π, a turn every 4.48 s; `look` is the same
object until a part changes) and unhides `#preview3d` over the sprite. Return `false` to decline a frame; a throw
turns it off for the session. While a Destination marker option was the last thing picked, the 2D marker preview
shows instead. Without `bossPortrait` the 2D sprite stays (today).

## `hud.js`

`drawHud` checked line by line against `render.js:1546-1640`: every element and rule matches (score, AIMLESS /
VENGEANCE, level line with `L.hud` / `L.hudWon` / `map.label`, Chaos bar, Hoard, name, health bar with ward colours,
`WARD n`, status, clock, MUTED, 5 slots + Space, ZOOMIES, climb prompt / TAUNTED, banner). Deliberate differences
(bright 3D ground): 1 px ink outline instead of the drop shadow, snug pills instead of the two big boxes. Added now:
pills under `WARD n`, `ZOOMIES`, `TAUNTED`; a 1 px frame round the Chaos bar; the banner's backing is laid down
before the top-left lines so a long banner does not grey out the Hoard line.

## `window.__bh3` (localhost)

Every 2D `__bh` member, same meaning: `g, mode, debug, title, goTitle, start(run), win(), booted, ending, newRun,
respawn, attract, saveNow, readSave, saveInfo, unlockCow, audio, openStore, closeStore, tab, freeze, zoom, aim(x, y)`
(**world px**), `input, controls, menu, step(n, inp), world, level(n)`. Extras: `R, models, assetsReady, waiting,
pause, resume, drain, tick(inp), shot(), stats(), jump(n)` (starts a run if none, 8 = secret level, awaits the
level's files).

**Changed for tool authors:** `start()` with no argument is `newRun()` (it writes the save). `respawn()` is now the
real one: it loads the save and lands **paused**; bots should call `newRun()` (check.mjs does). `demoDone` and mode
`'done'` are gone. Runs now count (tallies, achievements) in the test browser's storage.

## Verified (headless Chrome, SwiftShader, 1280×800; screenshots looked at)

Boot with gate and splash (`navigator.webdriver` hidden) → title logo over 3D attract, kick applied → New Game →
play with real keys and mouse → pause, Handbook, Humanstiary, Phenotype, Controls → forced `'store'` → Hoard, 3D
preview, buy, heal, Loadout, leave line → level 2, saved → reload → Continue restores (paused) → death → game over
lines and stats → dead Loadout → respawn → `jump(7)`, win → ending (bars, caption, hearts, skip, prompt) → won card
→ New Game+ → Save and Quit → title shows Continue and New Game+ → debug mode. Level files held back: attract never
showed an unready level; a run waited with `LOADING` and went on when they landed. `tools/check.mjs` passes on
level 1 (its end-of-level check is now Hoard → preview drawn → level 2) and runs on `--level 6`.

## Gaps

- (Done at integration: the Hoard preview carries its floating texts and barks, drawn by `drawWorldText` through
  `R.project(x, h, y, demo)` in `renderTo`'s `view.after`; the logo reads THE ENDGAME IS 3D from `js/title3d.js`,
  a marked copy of the 2D title.js; the first picture of a level not yet drawn this session is preceded by two
  frames of the LOADING card, `cold` in main3d.js, so its build and shader compile do not look like a freeze.)
- Controller paths are the 2D code unchanged but were not exercised (no pad in the headless browser).
- `debug.draw` outlines and hitboxes are not shown in 3D.
- `drawWorldText` heights are still the demo's (`HEAD`): nothing special for the king, tall looks or `b.z`.
- A level whose files load after its first frame is rebuilt once (a hitch); only possible in the first seconds.

## Needs from others

- **boss**: `R.bossPortrait(canvas2d, look, yaw)` as above, exposed on the renderer object.
- **core**: a per-state projection (`R.project(x, h, y, g)`) would let the Hoard preview carry its texts.
