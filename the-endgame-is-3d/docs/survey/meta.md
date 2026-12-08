# Survey: the game shell (meta) — what the full 3D port must carry over

Scope: `the-endgame-is-me/js/main.js` (953 lines), `title.js`, `menu.js`, `attract.js`, `appearance.js`, `furpick.js`,
`humanstiary.js`, `save.js`, `achievements.js`, `tally.js`, `debug.js`, `nav.js`, `controls.js` (API), `index.html`,
and the 3D demo's `the-endgame-is-3d/js/main3d.js` + `index.html`. All paths below are relative to the worktree root.
`main.js:N` means `the-endgame-is-me/js/main.js` line N.

Headline: every shell module is DOM + 2D-canvas code that never touches WebGL. All of them can be **imported unchanged**
into the 3D page (they only need the same element ids in `index.html`). Only six places actually draw the game world
through `render.js`, and those are the whole adapter surface (section 8).

---

## 1. main.js as a state machine

### 1.1 Module-level objects (main.js:18-43, 99-140, 429-430)

| name | made by | purpose |
|---|---|---|
| `canvas` / `out` | `#game` 2D context | the visible canvas; the 320x180 buffer is blitted to it scaled |
| `R` | `createRenderer()` (render.js:59) | the game's renderer: `{ buf, render(g, view), reset() }` |
| `PR` | `createRenderer()` (main.js:430) | a second renderer, only for the Hoard's demo reel |
| `audio` | `createAudio()` | sfx + music |
| `g` | `createGame(undefined, currentLook())` | the run (a throwaway one exists from page load) |
| `mode` | string | `title \| play \| store \| paused \| ending \| won \| over` (main.js:36) |
| `ending` | `createEnding(g.look)` | a second game object used by modes `ending` and `won` |
| `title` | `createTitle({ instant, onThud })` | logo animation; recreated with `instant: true` on `goTitle()` |
| `attract` | `createAttract(currentLook)` | self-playing fights behind the title; `attract.g` is its game |
| `appearance` | `createAppearance({ audio, onLook, onName })` | Phenotype editor |
| `menu` | `createMenu({...})` | title list, panels, pad/keyboard walking |
| `debug` | `createDebug({ canvas, host })` | hidden inspector |
| `demo` | `createDemo(g.look)` (lazy, main.js:449) | the Hoard preview's game |
| `booted`, `frozen`, `calm`, `best` | flags | splash finished / test clock stop / screen shake off / best score |

`DT = 1/60`. `TURN = 3.4`, `AIM_AT = 40` (controller aim, main.js:214). `ENDING_PROMPT = 5`, `ENDING_HOLD = 0.5` (main.js:378).

### 1.2 Boot sequence (main.js:48-93)

1. `soundBlocked()` probes an `AudioContext` (skipped under `navigator.webdriver` unless `?gate=1`).
2. If blocked: `soundGate()` shows `#soundGate`, any key/click/touchend or any pad button (`SlopwareSplash.padWatch()`) → `audio.arm()`.
3. `await window.SlopwareSplash?.start()` — the studio splash (`/splash.js` loaded with `data-manual`, index.html:273).
4. `poll()`, `booted = true`, `audio.unlock()`. Until `booted`, `paint()` fills black (main.js:820).

### 1.3 Modes: what is drawn, by whom, and transitions

| mode | canvas content | DOM overlay | who draws | leaves via |
|---|---|---|---|---|
| (boot) | black | `#soundGate` / splash | `paint()` main.js:820 | `booted = true` |
| `title` | `R.render(attract.g, { bare: true })`, darkened by a black rect at alpha `0.65 + 0.35*max(0, 1 - attract.t/0.14)`, then `title.draw(c)` on the same buffer (main.js:825-836) | `#title` (`#titleStage.on` once `title.done`) ; panels `#panel` | renderer + title.js | menu `actions.newGame/plus/cont` → `newRun()` / `resumeFrom()` |
| `play` | `R.render(g, { mx, my, cursor: true, muted })` then `debug.draw(buf)` (main.js:839-844) | none | renderer (world + HUD + cursor) | `pause()`; events `over` → `gameOver()`, `store` → `openStore()`, `won` → `gameWon()` |
| `paused` | same frame as play, `cursor: false`, no stepping | `#paused` (+ `#panel`) | renderer | `resume()`; Save and Quit → `saveNow(); goTitle()`; debug |
| `store` | last play frame (frozen) | `#store` (+ `#leaveAsk`, `#slotPick`) with `<canvas id="demo" width=480 height=270>` | `paintDemo()` main.js:589 via `PR` | `closeStore()` → `nextMap(g)` → `play`; or back to `over` / debug |
| `over` | last frame keeps painting (`paint()` falls through) | `#over` with stats `<dl id="stats">` | renderer | `respawn()` (R / Enter / button), Loadout → `openStore({dead:true})`, Title |
| `ending` | `paintEnding()`: `R.render(ending, { bare: true })` + hearts + letterbox + caption (main.js:792-817) | none | renderer + main.js overlay code | `endingDone()` → `showWon()` |
| `won` | `paintEnding(true)` (ending keeps stepping, warm wash only, no bars/caption) (main.js:882-886) | `#won` | same | `newRun(plusData())` (NG+), `newRun()`, Title |

There is no separate "level banner" or "secret level" mode: both happen inside `play`.
- Level banner: `g.banner = { s, sub, t, dur }` set by world.js `banner()`, drawn by `drawHud` (render.js:1630-1635): text scale 2 at y=34, sub at y=47, fade in 0.2 s, out 0.5 s.
- Level change without the Hoard (secret level in/out): event `'stage'` → `stageMusic(g); R.reset(); writeSave(g)` (main.js:783).
- Secret level cow unlock: event `'cowunlock'` → `unlockCow(); achieve(g, 'MOO')` (main.js:784).
- `nextMap` itself pushes `'newmap', 'stage'` (world.js:396); `'newmap'` falls to `audio.play('newmap')`.

### 1.4 Flow functions (main.js:248-301, 331-425)

- `start(next)` 248: `audio.unlock(); ending = null; setScene(null); g = next; g.counts = true; R.reset(); acc = 0; mode = 'play'`; hides `title, over, paused, store, won, panel`; `stageMusic(g)`; focus canvas.
- `newRun(plus)` 262: `plus ? newGamePlus(plus, currentLook()) : createGame(undefined, currentLook())`; `run.boss.name = bossName()`; `start(run)`; `writeSave(g)`.
- `saveNow()` 268: no-op if `g.boss.dead || g.over`; `writeSave(g, mode === 'store' ? 'store' : 'play')`.
- `resumeFrom({ g: run, phase })` 273: `migrate(run)`; overwrite `run.look`, `run.boss.name`; `start(run)`; then `openStore()` if `phase === 'store'` else `pause()`.
- `respawn()` 280: `readSave()` → `resumeFrom` else `newRun()`.
- `goTitle()` 286: `audio.setCombat(false); ending = null; setScene(null); audio.setStage('title'); mode = 'title'`; new `createTitle({ instant: true })`; `menu.reset(); menu.reveal()`.
- `pause()` / `resume()` 300-301.
- `gameOver()` 331: picks the death line (`LINES[killer]` by `g.blame`, `SHOT_LINES[g.deathBy.kind]` for wall arrows/bolts, a fixed pair on level id `'fen'`), best score, stats (`g.score, g.t, g.maps, g.laps, g.kills, g.wipes.{raid,final,dungeon,rider}, g.spent, g.summoned`), `#overLoadout` hidden when no save.
- `gameWon()` 365: `clearSave(); unlockPlus(g); audio.setCombat(false); setScene('ending'); audio.setStage(1); mode = 'ending'; ending = createEnding(g.look); R.reset()`.
- `endingDone()` 379: before phase `'home'` (and after `en.t >= 1`) it skips: teleports boss to `((A.x+B.x)/2, A.y+3)`, face `PI/2`, sets `phase:'home'`, caption `'TOGETHER AGAIN. AS IT SHOULD BE.'`. In `'home'`, after `ENDING_HOLD` → `showWon()`.
- `showWon()` 392: stats, `#wonPlus` label `New Game +N`.
- `deadLoadoutSave()` 417: writes death-screen slot changes into the save (`s.g.loadoutChanged = true` when they differ).

### 1.5 The loop (main.js:859-900)

```
frame(now): dt = min(0.1, (now-last)/1000)
  if booted: padFrame(dt)            // poll(); debug/menu get first say; pad buttons → press[...]
  menu.draw(mode)                    // nav cursor box
  play && !frozen: acc += dt; while (acc >= DT && mode==='play') {
       if (unkillable()) g.boss.hp = g.boss.maxhp;
       step(g, readInput(), DT); clear press; acc -= DT; drain(); }
     audio.setCombat(g.parties.some(p => p.engaged))
  title && !frozen: attract.update(dt); if booted { title.update(dt); if (title.done) menu.reveal() }
  won && ending: endingStep(ending, min(dt, 0.05)); paintEnding(true); return
  ending: fixed-step endingStep(ending, DT); for e of ending.events audio.play(e); paintEnding(); return
  paint()
```

`drain()` (main.js:778): `over`, `store`, `won`, `stage`, `cowunlock` handled; every other event string is `audio.play(e)`.

### 1.6 Input (main.js:151-244)

- `keys: Set<code>`, `mouse = { x, y, l }` in **buffer px** (0..320, 0..180), `press = {}` one-shot actions.
- keydown order (157-179): `setMode('keyboard')` → `debug.key(e)` → `menu.key(e, mode)` → `over` R/Enter respawn → `won` Enter = NG+ → `ending` any key = `endingDone()` → `M` mute → ignore in `store` → Esc/P pause toggle → Space resumes when paused → `keyAction(e.code)` into `press`.
- `blur` and `visibilitychange(hidden)` pause a running game; `pagehide` / hidden also `saveNow()` (903-904).
- `toBuffer(e)` 184 maps client px to buffer px via the canvas rect. **This is the 2D-specific aim**: `readInput()` uses `mx = mouse.x + g.cam.x, my = mouse.y + g.cam.y` (223).
- pointerdown on canvas: debug click `debug.click(mouse.x, mouse.y)`; `ending` → `endingDone()`; `play`: LMB → `press.slot0`, `mouse.l`; RMB → `press.slot1`.
- `readInput()` returns `{ mx, my, ax, ay, press: {...press}, hold: { slot0 } }`. Pad: sticks by role (`move`/`tank`/`aim`), d-pad, `controls.mode === 'pad'` overrides `mx,my` to `AIM_AT` px along the facing.
- `padFrame(dt)` 849: `poll()`; `debug.on || menu.pad(mode, dt)` swallow; play: `SLOTS + 'space'` hits, pause; ending: A/B/pause → `endingDone()`.
- Crosshair in `paint()` 839-841: pad mode puts it at boss + facing*40 minus cam, else at `mouse.x, mouse.y`.

### 1.7 Save / load points

| where | call |
|---|---|
| `newRun()` 266 | `writeSave(g)` right after start |
| `openStore()` 458 | `writeSave(g, 'store')` (not for debug/dead Hoard) |
| `closeStore()` 482 | `writeSave(g)` after `nextMap(g)` |
| event `'stage'` 783 | `writeSave(g)` |
| pause → Save and Quit (`actions.saveQuit`) 111 | `saveNow(); goTitle()` |
| `pagehide`, `visibilitychange` hidden 903-904 | `saveNow()` in `play/paused/store` |
| `deadLoadoutSave()` 423 | `writeSave(s.g, s.phase)` |
| `gameWon()` 366-367 | `clearSave(); unlockPlus(g)` |
| load | `readSave()` in `actions.cont` 109, `respawn()` 281, `deadLoadoutSave()` 418 |

There is **no autosave during play** other than page hide; death respawns to the last of the points above.

### 1.8 Music

- `stageMusic(run)` 124: `audio.setStage(run.map.level?.secret ? 'secret' : run.map.n, run.map.n)`.
- `audio.setStage('title')` at load (125) and in `goTitle()`.
- `setScene(null)` in `start()` and `goTitle()`; `setScene('ending')` + `audio.setStage(1)` in `gameWon()`.
- `audio.setCombat(bool)` every play frame; `false` in `goTitle()`/`gameWon()`.
- sfx names used by the shell: `menuGo`, `menuMove`, `buy`, `titleThud`, `titleBoom`; ending events `'buy'` (rock pats).

### 1.9 Achievement calls in the shell

- main.js: `syncAll()` 30; `achieveNow('MEGA')` when `best >= 1e6` (31, 343, 396); `achieve(g, 'DANSE_MOOCABRE')` in `danseMoocabre()` 322-326 (level id `fen`, `g.lastBlow === 'steer'`, >= 2 live `fen_steer` critters on screen: uses `g.cam` and `W,H` as the "screen"); `achieve(g, 'MOO')` 784.
- appearance.js: `achieveNow('OH_GOD_NO')` on revert (109), `achieveNow('THATLL_DO')` on save after dice (176).
- Everything else is called from world.js / levels and gated on `g.counts` (set only in `start()`, main.js:253).

### 1.10 `window.__bh` (localhost only, main.js:907-952)

`g` (getter), `mode` (getter), `debug`, `title` (getter), `goTitle`, `start`, `win()` (= `gameWon`), `booted` (getter),
`ending` (getter), `newRun`, `respawn`, `attract`, `saveNow`, `readSave`, `saveInfo`, `unlockCow()`, `audio`,
`openStore`, `closeStore`, `tab(t)`, `freeze(on = true)`, `zoom(cx, cy, w = 100)` (magnified crop of the canvas into a
fixed `#bhzoom` 1200x900 canvas), `aim(x, y)` (buffer px), `input()`, `controls()` (dynamic import), `menu`,
`step(n = 60, inp = {})` → `{ t, score, hp, units, mult }`, `world()` (dynamic import), `level(n)` (async:
`jumpToLevel`, `R.reset()`, `stageMusic`, `paint`, returns `g.map.name`).

---

## 2. Shell modules: signatures, canvases, render.js use, API used by main.js

render.js exports used by the shell: `createRenderer()` → `{ buf, render(g, view), reset() }` (buf is 320x180;
`view = { bare, mx, my, cursor, muted }`; `bare` skips `drawBlood` + `drawHud`, render.js:155-157), `setCalm(on)`,
`bossPreview(look, dir, frame = 0)` (56x56 canvas, `BOSS_SIZE = 56`, `dir` 0..31 of `BOSS_DIRS = 32`), `markerPreview(style, t)`
(56x56: a rock at (28,40) wearing the marker with label `'42 M'`), `drawThing = { unit, rider, add, horse, critter, prop, rock }`.

| module | factory | draws on | render.js dependency | API main.js uses |
|---|---|---|---|---|
| `title.js` | `createTitle({ instant = false, onThud = () => {} })` | the context handed to `draw(c)` = renderer buffer, 320x180 | none (only `art.js`: `PAL`, `drawText`, `newCanvas`) | `t`, `calm`, `done`, `skip()`, `update(dt)`, `draw(c)` |
| `attract.js` | `createAttract(getLook)` | nothing (pure sim) | none | `g`, `t`, `update(dt)`; tests: `log`, `next()`, `dur`, `doom`, `plan`, `rec` |
| `menu.js` | `createMenu({ audio, title, actions, saves, appearance, clearBest, hasBest, calm, slots })` | DOM only | none (creates `createHumanstiary()` and `createNav()`) | `reveal()`, `reset()`, `key(e, mode)`, `pad(mode, dt)`, `draw(mode)`, `refreshTitle()`, `open` (getter: panel name), `nav` (`keyOf`, `restore`), `intent`, `notice`, `toggleFull`, `capturing` |
| `appearance.js` | `createAppearance({ audio, onLook, onName })`; module exports `currentLook()`, `bossName()` | `<canvas id="preview" width=280 height=280>` | `bossPreview`, `markerPreview` (appearance.js:155) | main: `currentLook`, `bossName`; menu: `show()`, `hide()`, `dirty()`, `save()`, `discard()`, `nudgeFur(dh, dl)`, `steerFur(dx, dy, dh)` |
| `furpick.js` | `createFurPicker(cv, onPick)` | `<canvas id="furPick">` forced to 72x72 | none | `{ set(hex|null), nudge, steer, value }` |
| `humanstiary.js` | `createHumanstiary()`; exports `isolate()`, `portrait()` | per entry `<canvas width=72 height=72>`; scratch canvases 64x64 (default) / 180x180 (props) | `drawThing.*`, `createRenderer()` (for `sceneShot`) | `open(n)`, `turn(d)`, `page`, `tab()` (menu.js only) |
| `debug.js` | `createDebug({ canvas, host })`; exports `isSecretName(name)` | `draw(buf)` paints on the renderer buffer in world px (translate by `-g.cam`); portrait `<canvas width=144 height=144>` in `#dbgWin` | `drawThing.*`, `bossPreview`; `isolate`, `portrait` | `on`, `key(e)`, `click(mx, my)` (buffer px), `draw(buf)`, `leave()`; tests: `selected`, `things()` |
| `nav.js` | `createNav()` | a `div#navCursor` appended to body | none | via menu: `move, step, adjust, press, keyOf, restore, draw, items, focus, on, adjusting, drop()` |
| `save.js` | no factory | - | none | `writeSave, readSave, saveInfo, clearSave, unlockPlus, plusData, unlockCow`, (`hasCow`, `pack`, `unpack`) |
| `achievements.js` | no factory | - | none | `achieve(g, id)`, `achieveNow(id)`, `syncAll()` (+ `bump`, `has`, `earned`, `lifetime`, `ACHIEVEMENTS`, `BY_ID`, `listeners`) |
| `tally.js` | no factory | - | none | `tally(g, key)`, `count(key)`, `flush()` |
| `controls.js` | no factory | - | none | `controls { mode, kb, pad, sticks, gamepad }`, `keyAction`, `poll`, `hit`, `held`, `stick`, `dpad`, `slotLabel(i, long)`, `spaceLabel(long)`, `onChange(f)`, `setMode`, `padName`, `SLOTS`, `PAD_A = 0`, `PAD_B = 1`, `PAD_SELECT = 8`, `fullscreen()`; menu also uses `MOVES, STICK_ROLES, keyName, bindKey, bindPad, setStick, resetKeys, resetPad` |

`debug.js` host contract (main.js:128-140): `game()`, `can()`, `freeze()` → previous mode, `thaw(was)`,
`jump(n)` (`jumpToLevel(g, n); R.reset(); stageMusic(g)`), `store(tab, back)`, `closeStore()`, `storeOpen`.
Debug pans the camera by writing `g.cam.x/y` in 16 px steps (debug.js:382-387) and restores it on leave.

`index.html` (474 lines): one `<canvas id="game" tabindex=0>` in `<main>`; overlays `#title` (`#titleStage`, `#titleMenu`
buttons `data-go = new | continue | plus | settings | controls | quit`, `#menuHint`, `#best`), `#panel` (`#panelCard`,
bodies `data-panel = handbook | humanstiary | settings | controls | credits`, `#saveAsk`), `#store` (`#demo`, `#abilInfo`,
`#abilList`, `#tabSlots`, `#storeHeal`, `#storeGo`, `#slotPick`, `#leaveAsk`), `#won`, `#paused`, `#over`, `#notice`,
`#soundGate`. `fit()` (main.js:759) sets CSS vars `--cw`, `--ch`, `--u` (= css px per buffer px); `.titleStage` is sized
with `var(--cw)` / `var(--ch)` and `font-size: calc(var(--u)*1px)`, so the title menu sits exactly over the canvas.
All of it is plain HTML/CSS over the canvas: it works over a WebGL canvas with no change.

---

## 3. The Hoard (store)

Flow:
1. world.js pushes `'store'` (world.js:452/455) when the level is cleared and the boss has walked off → `openStore()` (main.js:438).
2. `openStore(opts)`: `opts.debug = { back }` (debug Hoard: free, Unmutate, not saved), `opts.dead` (death-screen Loadout only, class `deadLo`), `opts.tab`. Sets `mode = 'store'`, `demo ||= createDemo(g.look)`, `showDemo()`, `drawStore()`, `writeSave(g, 'store')`, starts its own rAF `tick` that fixed-steps `demoStep(demo, DT)` and `paintDemo()` only while `tab === 'abil'`.
3. Tabs: `abil` (list `#abilList` of every `ABILITIES` entry with pips/cost; info panel `#abilInfo` with Mutate button `#abilMutate`, debug `#abilUnmutate`) and `slots` (Loadout).
4. Buying: `mutate(id)` 717 → `buyAbility` or `upgradeAbility(g, id, free)`; on success `showDemo()`, sfx `buy`. Controller: custom event `padbuy` on a focused `.item[data-sel]` (menu.js:464).
5. Heal (`#healBtn`): `healOffer(g)` → `{ missing, hp, afford, cost, full }`; one press = `HEAL_STEP = 0.25` of max hp at `HEAL_COST = 2.5` points per hp (world.js:2912-2924); `healBoss(g, free)`. Hidden on the Loadout tab.
6. Slots: five slots, `g.slots[i]`; `drawSlots()` 596 lists owned non-passive non-space abilities; `openSlotPick` list `#slotPick`; `setSlot(g, i, id)`. Roar is always on Space.
7. Leave: `#storeGo` → `askLeave()` shows `#leaveAsk` with a random `LEAVE_LINES` entry (21 lines, last 7 remembered in `bosshours.leaveLines`) → `closeStore()` → `nextMap(g); R.reset(); mode = 'play'; stageMusic(g); writeSave(g)`.

The ability preview is the only world rendering in the Hoard:
- `demo` is a full game object: `createGame(7, look)` with `d.dir.final = true`, `d.map.plain = true`, rocks moved to `(-400,-400)` / `(-300,-400)`, `d.demo = { id, t, cycle }` (world.js:2982-2989). So it is **Level 1's ground with no path, no rocks, no marker**.
- `demoSet(d, id, lvl, look)`: boss at `DEMO_AT = (110, 96)` facing 0; a 5-man `['warrior','priest','rogue','mage','hunter']` at x 200+i*7 (or 30+i*6 for `tail`), `p.power = 0.6`; for `summon` level >= 2 two corpses (warrior, mage) behind the boss.
- `showDemo()` pre-rolls 20 steps; `demoStep` recasts every 3.2 s, respawns the party 1.2 s after it is dead or off screen, caps adds at 4, clears events/banner.
- `paintDemo()` 589: `PR.render(demo, { bare: true })` then `c.drawImage(buf, 10, 28, 240, 135, 0, 0, cv.width, cv.height)` — a **240x135 crop at (10,28)** of the 320x180 buffer, scaled 2x into the 480x270 `#demo` canvas. World window shown: x 10..250, y 28..163 (cam is 0,0).
- The level shown is the one `mutateOffer(sel).show` gives: 0 when learning, `lvl + 1` when upgrading, current level when maxed/passive.
- Passives demo as held Swipe; `haste` runs laps (+-70 px of DEMO_AT).

---

## 4. Appearance editor (Phenotype)

- Opened from title (`data-go="settings"`) or pause (`#pausedSettings`) → `menu.open('settings', back)` → `appearance.show()`.
- State: module-level `look = { head, horns, neck, back, tail, limbs, legs, marker: int index into LOOKS[k]; fur: '#rrggbb' | null; cow: bool }`, `name`, and `saved = { name, look }`. Drafts apply live through `onLook(look)` (main.js:101 sets `g.look`, `attract.g.look`, `demo.look`) and `onName`. Kept only when the panel closes and the player answers `#saveAsk` (Save / Discard / Keep editing); `appearance.dirty()` decides whether to ask.
- `LOOKS` (world.js:78-87): head `['Snout','Cyclops','Croc snout','Turtle beak','Bird beak','Booper']`, horns `['Bull horns','Ram curls','Antlers','No horns','Short Horns']`, neck `['Bare','Lion mane','Spiked collar','Long neck','Frill']`, back `['Shag','Dorsal plates','Shell','Mushrooms','Bat wings']`, tail `['Tuft','Club','Stinger','Whip','Fox brush','Switch']`, limbs `['Claws','Hooves','Talons','Tentacles']`, legs `['Four legs','Six legs','Eight legs','None']`, marker `['Sparkles','Black hole','TomTom arrow','Victim on a cross','Disco ball']`. UI labels `PART_NAMES` (appearance.js:12).
- Cow unlock: `COW_ONLY = { head: 'Booper', horns: 'Short Horns', tail: 'Switch' }` plus the `#furCow` checkbox (`look.cow`, "Cow Skin"). Hidden unless `hasCow()` (`bosshours.cow.v1 === '1'`); `lockCow()` resets those parts to 0 for locked profiles; `gate()` re-checks on every `show()`.
- Preview (`drawPreview`, appearance.js:151): canvas 280x280, `s = floor(280 / 56) = 5`; draws `bossPreview(look, dir, floor(now/300) % 4)` (4 walk frames, 300 ms each) or, when the last-touched part is `marker`, `markerPreview(look.marker, now/1000)`. A `setInterval` every 140 ms does `dir = (dir + 1) % 32` — the boss turns through all 32 headings, a full turn in 4.48 s.
- Fur: `createFurPicker($('furPick'), hex => ...)`: 72x72 canvas, hue ring radii 28..35 in 48 steps of 7.5 deg, triangle radius 25 with corners hue / white / black, quantised to 12 steps; natural brown default `#633b25` (`h = 21, a = 0.24, w = 0.15`). `#furNatural` sets `look.fur = null`. Pad: `steerFur` at `FUR_SLIDE = 26` px/s, `FUR_TURN = 110` deg/s (menu.js:434).
- Dice: `#lookDie` randomises every part + `fur = hslToHex(rand*360, 0.25..0.85, 0.22..0.62)`, keeps `manual` for `#lookRevert` ("revert!!").
- Naming: `#bossName`, `MAX_NAME = 26`, `clean()` upper-cases and strips to the pixel font's set; `#nameDie` picks from `BOSS_NAMES` avoiding the last 7; blank → random. A name equal to `shiftctrl,.` (spaces/case aside) makes the boss unkillable (`isSecretName`, debug.js:16).

3D status today: `render3d.js:1206` rebuilds the boss only on `[look.fur, look.cow, !!models.boss]`; **head/horns/neck/back/tail/limbs/legs are ignored** (boss.glb is the all-zero default look). `fx3d.js:1026-1060` draws marker styles 0, 1, 2, 4; style 3 ("Victim on a cross") falls back to sparkles.

---

## 5. Humanstiary

Opened from Handbook (`#openHumanstiary`) → `humans.open(0)`. Pages are built to fit the card (`build()`), turned with Prev/Next or LB/RB. Each entry: 72x72 canvas portrait, optional kill count `count(e.n)` from tally (`u:<class>`, `c:<kind>`, `p:<kind>`), name, tag, ability, stats (read live from `CLASS`, `CRITTERS`, `KINDS`), description.

| section | entries (in order) | picture produced by |
|---|---|---|
| Heroes | every `CLASS` entry that is not a pet: warrior, priest, druid, rogue, berserker, paladin, mage, warlock, hunter, rider ("The quiet man"), king ("The king"), plus any new class; plus `habits()` table from `newParty(g, type).skill` | `unitShot`: `mkUnit` in a lab game at (100,100) → `drawThing.unit(c, u, g)`; rider mounted → `drawThing.rider` |
| Everyone else | villager; "The quiet man's horse"; cart, horse, pig, chicken, rat; every other registered `CRITTERS` kind except `SECRET = evil_cow, fen_steer, fen_mino` (so cow, city_folk, ...); pets (`pet`, `voidwalker`, `imp`); "The Rock"; "The Other Rock" | `critterShot` → `drawThing.critter`; `drawThing.horse`; `unitShot`; `drawThing.rock(c, x, y, other)` |
| Plants | `pine, oak, bush, wheat, cabbage, hay` (those present in `KINDS`) | `propShot` → `addProp(g, kind, 100, 100)` → `drawThing.prop` in a 180x180 scratch (`hx: 90, up: 130, down: 50`) |
| Buildings | `fence, hut, barn, cottage, inn, well, stall, wl_cottage, wl_house, wl_barn, wl_watch, wl_curtain, wl_tower, wl_gate, city_house, city_chapel, city_shop, city_pub, city_inn, city_fountain, city_tent, city_stall, city_lamp, cf_wall, cf_tower, cf_gate, castle_wall, castle_tower, castle_gate, castle_keep` (31) | `propShot`; except `IN_SCENE = { wl_curtain: 5, wl_tower: 5, wl_gate: 5, cf_wall: 6, cf_tower: 6, cf_gate: 6 }` → `sceneShot`: `createGame(5)`, `jumpToLevel(g, n)`, clear units/critters, camera on the middle prop of that kind, one `createRenderer().render(g, { bare: true })`, crop the prop's box |

`isolate(x, y, draw, { hx = 32, up = 44, down = 20, solid = 1 })` draws one thing alone on a transparent scratch canvas and returns its alpha bounding box `{ cv, d, w, h, hx, up, empty, x0, y0, x1, y1 }`; `portrait(cv, iso, bg = PAL.grass1)` blits that box centred with whole-number scale up to 8x (or shrunk to fit). `debug.js` reuses both for outlines and its 144x144 window picture.

---

## 6. Attract mode and title

Behind the title (mode `title`) the real renderer draws `attract.g`, a real game stepped by `attract.update(dt)`:
- Clips of `MIN_DUR = 2` to `MAX_DUR = 5` s; `next()` builds a fresh `createGame(seed, look)` and `jumpToLevel(g, n)` to a **random campaign level 1..7** (never the same twice running); with the cow unlocked, `FEN = 0.12` chance of the secret level and `COW = 0.2` chance the boss is a cow.
- Look: the player's `getLook()` if a save exists, else `randomLook()` every clip (random parts + random fur).
- Boss placed by `findSpot(g)`; camera set directly: `g.cam.x = clamp(b.x - 160)` when `m.scroll` is `x`/`xy`, `g.cam.y = clamp(b.y - 98)` when `y`/`xy` (attract.js:128-129).
- Cast: one of 5 `SCENES` (5-man; 14-person raid; 9 melee; 9 backline; 3-man + mounted rider), heroes at 30-80% hp, already engaged.
- Kit: all active abilities owned, levels 0-2 random; opener from `['swipe','stomp','breath','tail','beam','charge']`; boss floor at 15% hp; `DOOM = 0.25` of clips kill the boss (hoard spills).
- Everything stateful is cleared each step (events, banner, thought, score popups); `g.counts` is never set.
- `paint()` darkens it to ~35% brightness with a 0.14 s fade-in at each cut.

So the title needs **every level, every hero, every ability, every look** to render — it is the heaviest consumer in the shell. Level switches happen every 2-5 s.

Title animation (`title.js`, all 2D on the 320x180 buffer, no world): four cut-stone words baked once (`LOGO_H = 64` px strip, granite ramp `#2e2d2b..#e4e1d6`, face ramp `#ff8a35..#560e0c`). Words drop from `FALL_FROM = 72` px above: `LANDS = { THE: 0.62, IS: 1.14, ENDGAME: 1.66, ME: 2.42 }` s, fall time 0.22 (ME 0.26), `END = 2.97`. Each landing calls `onThud('titleThud')`, ME `onThud('titleBoom')`; ME's cracks spread via `breakTo(since)`; dust and chips particles; screen kick (ME: up to 6 px for 0.5 s, others 1-2 px for 0.13 s) done by `c.drawImage(c.canvas, ox, oy)` — **it shifts the whole buffer including the background**, skipped when `title.calm`. Black fade-in over the first 0.4 s. After `END`: a raid-chat panel at (6,131) 102 px wide, 5 rows, a line every 1.6-3.2 s typed at 45 chars/s. `skip()` jumps to `END`. `bakeLine()` is only for the shop shirt tool.

---

## 7. Save format and localStorage keys

`save.js`: one slot. `writeSave(g, phase = 'play')` stores `JSON.stringify({ phase, nodes: pack(g) })` under `bosshours.save.v1` and `{ level: g.map.n, score, ng, at }` under `bosshours.save.meta.v1`. `pack()` flattens the whole object graph into numbered nodes: `['a', [...]]` array, `['s', ...]` Set, `['m', ...]` Map, `['t', TypeName, base64]` typed array, `['o', {...}]` plain object; inside a node a one-item array is a pointer `[id]` or special `['u']` undefined, `['n', 'NaN']`, `['r', state]` rng (`f.rngState`), `['l', i]` level object `LEVELS[i]`, `['f', i, key]` a level's function. **Any other function or class instance throws** → `writeSave` returns false and the previous save stays.

Consequence for 3D: nothing the 3D renderer needs may be attached to `g` or any object reachable from it (no three objects, no closures, no view caches on units/props). Keep view state in `Map`/`WeakMap` on the renderer side. (The current render3d keeps pools in maps; keep it so.) Likewise `readSave()` returns a brand-new graph, so views keyed by object identity must be dropped on load (`R.reset()` in `start()` already covers it).

Every key (all same-origin `localStorage`, so a 3D build on the same site sees them all):

| key | owner | content |
|---|---|---|
| `bosshours.save.v1` | save.js:8 | `{ phase: 'play'|'store', nodes }` the run |
| `bosshours.save.meta.v1` | save.js:8 | `{ level, score, ng, at }` (Continue hint) |
| `bosshours.plus.v1` | save.js:8 | `{ owned[], lvl{}, slots[], ng }` New Game+ build |
| `bosshours.cow.v1` | save.js:137 | `'1'` cow looks unlocked (localhost `?cow=1/0`) |
| `bosshours.best.v1` | main.js:27 | `{ score, at }` |
| `bosshours.calm` | main.js:96 | `'1'` screen shake off |
| `bosshours.leaveLines` | main.js:637 | last 7 leave-line indices |
| `bosshours.look.v1` | appearance.js:11 | look object |
| `bosshours.name.v1` | appearance.js:11 | boss name |
| `bosshours.achievements.v1` | achievements.js:64 | array of earned ids |
| `bosshours.counts.v1` | achievements.js:79 | `{ humans, creatures }` lifetime |
| `bosshours.tally.v1` | tally.js:7 | `{ 'u:cls' | 'c:kind' | 'p:kind': n }` |
| `bosshours.controls` | controls.js:7 | `{ v: 3, kb, pad, sticks, mode }` |
| `bosshours.music`, `bosshours.score` | audio.js:12-13 | music selection, score `'cello'|'16-bit'` |
| `bosshours.muteMusic`, `bosshours.muteSfx`, `bosshours.levels`, legacy `bosshours.muted` | audio.js:16-22 | sound settings |
| `endgame3d.best.v1` | main3d.js:28 | the demo's own best score |

Recommendation — share or separate:
- These keys are hard-coded constants inside modules we import unchanged, so anything written through `save.js`, `appearance.js`, `achievements.js`, `tally.js`, `controls.js`, `audio.js` **is shared automatically**; separating would mean copying those modules, which breaks the "rules imported untouched" rule.
- Sharing is also correct by design: the save is pure rule state (`g`), with nothing renderer-specific in it, so a run saved in 2D loads in 3D and back. Look, name, controls, sound, cow unlock, NG+ build, achievements and tallies are profile-wide facts.
- Share: all `bosshours.*` keys including `bosshours.best.v1` and `bosshours.calm` (same game, same score scale once the 3D build has the whole campaign). Retire `endgame3d.best.v1` (or keep reading it once to fold a higher demo score in; a Level-1-only score can never beat a real campaign best, so simply dropping it is fine).
- Only keep a private key for things that exist only in 3D (e.g. graphics quality `endgame3d.quality`, camera options).
- The one risk of sharing: the demo deliberately never set `g.counts` so it would not write tallies/achievements (main3d.js:197-198). The full game must set `g.counts = true` exactly as `start()` does, or Humanstiary counts and achievements stop working.
- Version caution: both builds must be deployed from the same commit of `the-endgame-is-me/js/`, since the 3D build imports the rules by URL and `pack`/`unpack` index into `LEVELS` by position.

---

## 8. main3d.js today vs main.js, and how to make it the full game

### 8.1 What main3d.js (423 lines) and its index.html (135 lines) trimmed

| main.js feature | main3d.js |
|---|---|
| splash (`SlopwareSplash`), `/splash.js` | none; gate polls the pad itself (main3d.js:84) |
| `createTitle` logo + `createAttract` background | none; a static HTML card `#title` with a Start button over the live Level 1 scene (`titleK` camera ease, `view.live`) |
| `createMenu` (title list, Phenotype, Controls, Handbook, Humanstiary, Credits, nav cursor, key capture) | none; `padFrame` clicks the focused button (342-355) |
| `createAppearance` | not created; only `currentLook()` / `bossName()` imported (so the 2D profile's look and name apply) |
| `createDebug` | not created; only `isSecretName` |
| saves (`writeSave/readSave/saveInfo/clearSave`), Continue, Save and Quit, pagehide save | none; respawn = fresh Level 1 (215) |
| `g.counts = true`, achievements, tallies, `syncAll`, `MEGA`, `DANSE_MOOCABRE`, `MOO` | deliberately off (197-198) |
| Hoard (`openStore`...`closeStore`, demo reel, heal, slots, leave lines) | none; `'store'`/`'won'` → `demoDone()` "DEMO COMPLETE" card (259-276, 298) |
| `nextMap`, `'stage'`, `'cowunlock'` | ignored (299) |
| ending / won / NG+ (`createEnding`, `endingStep`, `paintEnding`, `newGamePlus`, `unlockPlus`) | none |
| `SHOT_LINES`, fen death line, `#overLoadout`, `#overTitle` | `LINES[killer] || LINES.dungeon` only |
| `stageMusic(g)` | hard-coded `audio.setStage(1, 1)` (207) |
| best key `bosshours.best.v1`, `calm` setter | own `endgame3d.best.v1`; reads `bosshours.calm` only |
| `toBuffer` mouse in buffer px + `g.cam` | `R.pick(clientX, clientY)` → world `{x, y}` on the ground plane into `aim` (156-160) |
| `R.render` returns a 2D buffer, blitted | `R.render(g, view)` draws WebGL to `#view`; HUD separately on `#hud` (320x180) via `hud.js` copies: `drawWorldText(hctx, g, R.project, g.look)`, `drawBlood`, `drawHud`, `drawCursor` (322-339) |
| `fit()` integer pixel scale + CSS vars `--cw/--ch/--u` | `fit()` sizes `#stage` 16:9 and `R.setSize(cssW, cssH, dpr)`; **no CSS vars** (308-316) |
| `__bh` | `__bh3`: `g, mode, booted, R, audio, models, assetsReady, start(), newRun, respawn, pause, resume, demoDone, freeze, aim(x, y)` (world px), `input, step, tick, shot, stats, drain, world` |
| - | added: asset loading (`loadAssets`, `#loadBar`, Start disabled), `#nogl`, `?q=low|high`, `?fps=1` meter |

Current `createRenderer3D(canvas, opts)` API (render3d.js:2032-2062): `render(g, view)` with
`view = { cursor, mx, my (world px), calm, titleK, frozen, live }`, `reset()`, `rebuild()`, `setSize(w, h, dpr)`,
`pick(clientX, clientY)` → `{x, y}|null`, `project(x, height, y)` → `{x, y, z}` in 320x180 overlay px, `bossView()`,
`views(kind)`, `stats()`, plus `renderer, scene, camera, quality, fx, glInfo, debugCam`. It builds scenery only when
`m.mode === 'patrol' && !m.plain` (render3d.js:883) and never reads `g.cam`.

### 8.2 Classification of the 2D shell modules

Import unchanged, no adapter (pure DOM / data / sim):
`save.js`, `achievements.js`, `tally.js`, `controls.js`, `audio.js`, `music.js`, `nav.js`, `furpick.js`, `attract.js`
(sim only), `menu.js` (needs the 2D page's element ids present), `title.js` (give `draw(c)` the HUD overlay context).

Import unchanged, but their pictures are 2D sprites unless adapted (they call `render.js` directly, and they are
imported by `menu.js`/`main`, so they cannot be swapped by dependency injection):

| module | render.js call | options |
|---|---|---|
| `appearance.js` | `bossPreview`, `markerPreview` into `#preview` (280x280) | (a) keep the pixel sprite (zero work, but shows the 2D boss in a 3D game); (b) recommended: let it run, and have the 3D page draw a live turntable of the 3D boss over it: a second canvas stacked on `#preview`, or overwrite `#preview` each frame after appearance's 140 ms timer, driven by `menu.open === 'settings'` and `currentLook()`. No edit to appearance.js needed. A fork (`appearance3d.js`) is the fallback only if the stacked canvas proves awkward; it would be a copy differing in `drawPreview` alone, and `menu.js` takes `appearance` as a parameter so the fork is injectable. |
| `humanstiary.js` | `drawThing.*`, `createRenderer` for 72x72 portraits | Not injectable (`menu.js:19` calls `createHumanstiary()` itself). (a) keep 2D pixel portraits — defensible as "field-guide sketches" and zero work; (b) after `humans.open()/turn()` (observe `#humBody` with a `MutationObserver`), repaint each `.hum canvas` from a 3D thumbnail cache keyed by entry order/name; needs `R.thumb(kind, id)` below. Recommend (a) first, (b) as polish. |
| `debug.js` | `drawThing.*`, `bossPreview`, and `draw(buf)` in buffer px with `g.cam` | Hidden dev tool. Keep importing it so the key combo, the free Hoard and the level jump work; pass `canvas: view`. `debug.draw(hudCanvas)` would paint outlines in 2D top-down coordinates that do not match the 3D projection, so either skip `debug.draw` in 3D (inspector window, level jump, Hoard still work) or write a small `debug3d.js` later. `debug.click(mx, my)` expects buffer px + `g.cam`: feed it `aim.x - g.cam.x, aim.y - g.cam.y`. |
| `main.js` itself | `R.render` (play, title, ending), `PR.render` (demo), `R.reset` | replaced by the 3D renderer through the adapter below |

### 8.3 Smallest adapter API for a near-verbatim main.js

```js
const R = createRenderer3D(viewCanvas, opts);   // one WebGL context for the page
R.render(g, view)        // as today; view += { bare }  (bare: no cursor glow; HUD is the page's job anyway)
R.reset()                // as today (new run, level change, load)
R.setSize(w, h, dpr); R.pick(clientX, clientY) -> {x, y}; R.project(x, h, y) -> {x, y, z}   // as today
// new:
R.renderTo(canvas2d, g, view)   // render game `g` with its OWN scene state and blit into a 2D canvas (the Hoard's #demo).
                                // view.crop = { x: 10, y: 28, w: 240, h: 135 } world window, or a fixed demo camera framing it.
R.scene(key)                    // or: createRenderer3D.view(key) -> { render, reset } sharing the GL context, so `g`, `demo`,
                                // `attract.g` and `ending` each keep their own pools/level build instead of thrashing one.
R.thumb(spec, size) -> canvas   // optional: one model alone on transparent ground (boss look turntable frame, hero, critter, prop)
```

Requirements those calls put on render3d.js (the real work):
1. **All levels and `g.cam`**: follow the scrolling camera (`m.scroll`, `m.w/m.h`, wrap `m.wrapW/m.wrapH`), `chaos`/`timed` modes, `m.plain` (demo: Level 1 ground, no path/rocks/marker).
2. **Fast level switching**: attract changes level every 2-5 s; cache built level scenery per level id, never rebuild from scratch per clip. If that is too heavy at first, pin attract to already-loaded levels (cannot edit attract.js; instead keep a 3D-side `attract` wrapper that calls `attract.next()` again when `attract.g.map.n` is not cached — `next` is public).
3. **Several games alive at once**: `g` (frozen behind the Hoard), `demo`, `attract.g`, `ending`. Per-game view state keyed by game object; one GL context. Never a second `WebGLRenderer` for the demo.
4. **Boss looks**: all 8 `LOOKS` categories + fur + cow, changing live (Phenotype) and per attract clip.
5. **Ending**: `createEnding` is Level 1 with `dir.final`; needs hearts (`ending.end.hearts[]: { x, y, vx, t }`, visible while `0 <= t < 2.4`, fade over the last 0.8 s) projected with `R.project(h.x, ~10, h.y)` and drawn on the overlay with the same 5x5 `HEART` bitmap (`#e2486a`, highlight `#ffd0dc`, ink outline), letterbox bars 16 px top / 22 px bottom easing in over 1.2 s, caption typed at 28 chars/s at y = H-15, warm wash `#ff9a4a` up to alpha 0.32 (`min(0.32, en.t*0.012)`), "CLICK TO SKIP" / "ANY KEY TO CONTINUE..." — all pure overlay drawing that ports verbatim onto `#hud` (the wash can be a CSS layer or an overlay fillRect).
6. **Title**: draw `attract.g` in 3D, dim it (overlay `fillRect` black at the same alpha formula, on `#hud` before `title.draw(hctx)`); the logo, dust, chips and raid chat draw unchanged on the 320x180 overlay. The logo's screen kick uses `c.drawImage(c.canvas, ox, oy)` on its own canvas: on a transparent overlay that smears only the overlay, harmless; for the background kick, read the same offsets is not possible without editing title.js, so either skip it or approximate (camera shake of 6 px-equivalents for 0.5 s from `title.t - 2.42`).

### 8.4 Line-level touch points for a copy of main.js → `main3d.js`

Copy `main.js` whole, change imports to absolute `/the-endgame-is-me/js/...`, then:

| main.js lines | change |
|---|---|
| 4-16 | absolute import paths; replace `createRenderer, setCalm` with `createRenderer3D`; add `hud.js` imports (`drawHud, drawBlood, drawCursor, drawWorldText`), `loadAssets` |
| 18-20 | `canvas` → `view` (`#view`); `out` → `hctx` of `#hud`; `R = createRenderer3D(view, {...})` with the `#nogl` fallback (main3d.js:20-23) |
| 27 | keep `bosshours.best.v1` (drop `endgame3d.best.v1`) |
| 86-93 | keep; add the asset-loading gate before `booted` (main3d.js:98-108) or disable menu items until `assetsDone` |
| 97, 120 | `setCalm(on)` → keep a `calm` variable passed as `view.calm` (also still call nothing on render.js) |
| 101 | `onLook`: same three assignments; the 3D renderer picks the look up from each game's `g.look` |
| 128-140 | `createDebug({ canvas: view, host })`; `jump()` uses `R.reset()` (same) |
| 152, 184-205 | `mouse` in client px + `aim` world px via `R.pick` (main3d.js:113-160); debug click gets `aim - g.cam`; `canvas.addEventListener` → `view.` |
| 223 | `let mx = aim.x, my = aim.y` (no `+ g.cam`) |
| 253 | keep `g.counts = true` |
| 430 | delete `PR`; the demo uses `R.renderTo` / a second view |
| 460-470 | demo tick unchanged |
| 589-594 `paintDemo` | `R.renderTo($('demo'), demo, { bare: true, crop: { x: 10, y: 28, w: 240, h: 135 } })` |
| 479, 783, 951 | `R.reset()` stays |
| 759-776 `fit` | size `#stage` and `R.setSize` (main3d.js:308-316) **and still set `--cw`, `--ch`, `--u`** (the title stage CSS depends on them) |
| 792-817 `paintEnding` | `R.render(ending, { bare: true })`; overlay parts drawn on `hctx` with `R.project` for hearts (8.3 item 5) |
| 819-845 `paint` | boot: clear overlay to black; title: `R.render(attract.g, { bare: true })`, dim + `title.draw(hctx)`; play: `R.render(g, { cursor, mx, my (world), calm })` then the `hud.js` block (main3d.js:326-338); `debug.draw` skipped or adapted |
| 839-840 | crosshair: world aim projected with `R.project` (main3d.js:333-337) |
| 907-952 | rename to `__bh3` keeping every `__bh` member (tests for the 2D game then run against 3D); `zoom()` must read the WebGL canvas (needs `preserveDrawingBuffer` or a render just before), `aim(x, y)` in world px; keep the demo's extras `R, models, assetsReady, tick, shot, stats` |

`index.html`: start from the 2D page (all ids in section 2 must exist, plus its CSS for `.titleStage`, panels, store,
`#navCursor`, `html.pad`, `html.navving`), replace `<canvas id="game">` with `#stage > #view + #hud`, keep the 3D page's
import map, `#nogl`, `#loadBar`, and add `<script src="/splash.js" data-manual>` if the studio splash should play.
`hud.js` must also be checked against `drawHud` for the later levels (chaos meter, `level.hud(g)` line, ward bar).

---

## 9. 3D assets the shell itself needs (beyond per-level content covered by the other surveys)

| # | asset | count |
|---|---|---|
| 1 | Boss look variants not in boss.glb: head 5 (Cyclops, Croc snout, Turtle beak, Bird beak, Booper), horns 4 (Ram curls, Antlers, No horns = hide, Short Horns), neck 4 (Lion mane, Spiked collar, Long neck, Frill), back 4 (Dorsal plates, Shell, Mushrooms, Bat wings), tail 5 (Club, Stinger, Whip, Fox brush, Switch), limbs 3 (Hooves, Talons, Tentacles), legs 3 (Six, Eight, None = hide) | 28 options (26 meshes; 6/8 legs and Long neck also touch the rig/clips) |
| 2 | Cow Skin coat (white with patches; 2D uses `COW_WHITE` ramp, art.js:356) as a material/vertex-colour variant | 1 |
| 3 | Marker style 3 "Victim on a cross" (others exist in fx3d.js) | 1 |
| 4 | Ending heart (overlay bitmap is enough; a 3D heart sprite is optional) | 1 |
| | **Shell total** | **31** |

No new models are needed for the title logo, raid chat, Hoard UI, fur picker, Humanstiary text, or menus (all 2D/DOM).
Renderer features (not assets) the shell forces: `m.plain` ground, multi-game views on one GL context, render-to-2D-canvas,
per-level scenery cache, live look swapping, optional thumbnails.

## 10. Hardest parts, in order

1. Attract mode: every level + every look + every ability, switching level every 2-5 s behind the title, on one GL context.
2. Boss look system: 28 part options that must combine freely (6 x 5 x 5 x 5 x 6 x 4 x 4 = 72,000 bodies, times fur/cow), animate with the existing 10 clips, and swap live in Phenotype.
3. Several live games at once (`g`, `demo`, `attract.g`, `ending`) without per-game state leaking or being attached to `g` (the save packer throws on foreign objects).
4. Mouse/cursor/debug coordinates: every place that assumed buffer px + `g.cam` (main.js:184-205, 223, 839-841; debug.js click/draw; `danseMoocabre` uses cam as "on screen").
5. Keeping `hud.js` (a copy of render.js's HUD) in step with the HUD of levels 2-7 and the secret level.
