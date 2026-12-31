# Gemstone Inspection Simulator

Tim's request: "you check 3d gems through a microscope for inclusions and etc as per actual IRL gemstone inspection criteria. Early lab-grown diamonds vs modern lab-grown diamonds vs natural diamonds, natural rubies vs laser-sintered rubies, etc". On 28 December 2026: "add emeralds and sapphires, with around as many references and sources as the diamonds and rubies", and "return to last position and tab in the handbook when handbook is open after it's closed".

The same day, in short: draw the refractometer; mark in the handbook what is in the notebook; "2 different reference images for each indication for the stones and UV glow"; "'consistent only' should indicate what type of stone it's consistent with"; no diamonds in the emerald and sapphire chapters; more and older cuts, and "sintered rubies shouldn't be cut at all"; a sharp, smaller stone on the first screen; a correct dichroscope; bright and dim glows clearly apart; "no glow at all"; and "for instruments that don't matter for a specific gem, or only have one possible note, omit them".

On 29 December 2026, in short: start everyone's bench progress again and ask twice as many sound reports for each bench; one consistent wording and one colour for each claim in the handbook, with the notebook's own signs pinned on top; a modern digital microscope with a deeper focus, and a "stereoscope" for crossed eyes; no "send to a laboratory" at the Laboratory bench, "we are the lab"; let the player find the refractometer's edges; tell a sintered ruby's dichroscope from one plain colour; deep-UV pictures in every colour that exists; and laboratory reports as old dot matrix print-outs with sprocket holes, where "the player read[s] the assessment and make[s] the judgment".

Later on 29 December 2026: "the geometric growth sectors are almost impossible for a human to detect. So fix that somehow, and then also make it downloadable so that you can choose to play the game in the web or play it offline".

On 31 December 2026: "Add a 'create-a-gem' mode at the bottom of the main screen. Allow the material to be selected, allow all things to be toggled on and off (within the material chosen), allow any cut, and inclusions to be moved around within reasonable bounds (nothing floating outside the cut face for example.)" And: "Double-check the logic and the research on diamond afterglow".

This is the browser version of an Unreal Engine 5.9 game kept outside this repository. Both share the same rules, stones and gem shader; only the screens are separate.

## Where things are

- `game.js`: screens, controls, saving (`localStorage` keys `gemstone-inspection`, `gemstone-inspection-picture`, and `gemstone-inspection-version`: a save older than 2 keeps only its lessons and its place in the row of stones). `style.css`, `index.html`.
- `eyepiece.js`: draws the stone, a path tracer in WebGL 2. It fits its work to the graphics card and adds samples while nothing moves. A few samples a pixel have to look finished, because Tim found the grain after every focus or zoom step too slow and "like an electron microscope". So: evenly spread samples (`even`), the old picture moved along on zoom and focus (`carry`), and a filter that smooths only what is still uncertain (`doubt`, `clean`). The blur of things out of focus is traced, not filtered: keep it. How deep the focus is: `ApertureAt` in `GemStone.h`. For the stereoscope it keeps two sets of samples, one for each eye; the right eye's picture is on the left. `g.eye(angle)` moves the rules' eye, also for clicks.
- `gem.wasm`: stones, instruments, evidence and marking. Built from `tools/bridge.cpp` and `tools/core/*.h`. `rules.js` loads it.
- Create a gem: the rules are `tools/core/GemMake.h` (what each material offers, which switches go together, what moves as one thing, how the faces stop it), its screens are `drawMaker` and `drawMade` in `game.js`. The last creation is kept in `localStorage` under `gemstone-inspection-creation`. Only what the evidence table lists for a material is on offer.
- `dials.js`: draws the refractometer, dichroscope and spectroscope, for the instruments and for their reference pictures alike, so scale and zoom stay the same.
- `printer.js`: prints a laboratory report. Its text comes from `tools/core/GemReport.h`: findings only, never a conclusion.
- `offline.js`: the offline copy, one HTML file put together in the player's browser from the files this page serves, so there is no second copy to keep up to date. A new module goes in its `MODULES`; a new kind of file goes through `picture()` or it is missing offline. Modules are imported as `'./name.js'` in single quotes, which it rewrites.
- **Written by tools, never by hand:** `gem.wasm`, `optics.js`, `sources.js`, `pics.js`, `pics/`, `tools/core/`, `tools/tests/`, `tools/GemOptics.ush`.
- Which feature turns up in which stone, how strong a sign it is, and the texts: `tools/core/GemEvidence.h`; what a sign means for one gem: `GemTexts.h`; cuts: `GemCuts.h`. Lessons and scoring: `GemSession.h`, `GemCase.h`. Change them in the Unreal project, then sync.

## After a change

```
node gemstone-inspection/tools/sync.mjs <Unreal project>   # copy rules, shader, tests, sources; without a path: only optics.js
bash gemstone-inspection/tools/build.sh                    # gem.wasm; Git Bash is enough, it finds the Android NDK
wsl -e bash gemstone-inspection/tools/check.sh             # rules, play, instruments and visibility tests, cuts too, about 70 s
node gemstone-inspection/tools/native.mjs                  # gem.wasm makes the same stones as the tested build
wsl -e bash gemstone-inspection/tools/pictures.sh          # after a shader change, then:
node gemstone-inspection/tools/check-pictures.mjs          # web picture against the original shader, 155 pictures
ANGLE=metal node gemstone-inspection/tools/reference.mjs http://localhost:3391   # after a change to how signs look: draws the reference pictures, on the Mac Mini, a gem or two at a time
node gemstone-inspection/tools/to-unreal.mjs <Unreal project>                     # gives them to the Unreal game
PORT=3391 node tools/dev.mjs                               # then:
node gemstone-inspection/tools/play.mjs http://localhost:3391   # plays lessons, cases, instruments and a phone, about 30 s
node gemstone-inspection/tools/offline-check.mjs http://localhost:3391   # downloads the offline copy and plays it from disk without a network
```

On localhost `window.__gi` drives the game.

## Adding a kind of stone

Append it: new classes, features, profiles and lessons go at the end of their lists, so that old stones and old saves stay as they are. A new feature seen in the microscope also needs its key in `tools/check.sh` (and `Tools/check.sh` in the Unreal project), or nobody checks that it can be seen. Each species has a letter for its sources: S diamond, R ruby, E emerald, B sapphire, C the cuts. A new sign also needs reference pictures; `play.mjs` notices when they are missing.

## Traps

- **Afterglow.** Published for HPHT: dark under the lamp and glowing after it (2 of 44), and blue that turns to orange (13 of 42 had the orange part). Not published for CVD, so a CVD stone that is dark under short wave never glows on here. Lesson 4 once showed exactly that.
- In a gem of the player's own, each part of the stone rolls its own dice (`fresh` in `GemStone.h`), so that switching one thing leaves the rest where it is. A new random draw there needs its own `fresh`. `test_make.cpp` drags everything in every material and cut and checks that nothing leaves the stone.
- **Stones must not depend on the compiler.** C++ leaves the order of arguments open, so random draws go in braces or in statements of their own. `tools/tests/stones.cpp` compares 948 stones with `GemExpected.h`; the Unreal project does the same with its own compiler, so both games make the same stones.
- The browsers on Windows turn the shader into Direct3D code. Loops written out at full length took that compiler over 40 s; now it is about 4 s, because loop lengths come from uniforms and `tools/web-optics.glsl` has web versions of a few functions. Time it after any shader change.
- `reference.mjs`, `play.mjs` and `check-pictures.mjs` work the graphics card hard. When Tim is playing, run them on the Mac Mini instead.
- The reference pictures are drawn by the game itself, and the handbook says so. The probes, magnet, balance and laboratory analysis have none: there is only a reading.
- Lost graphics contexts forget their extensions, so `build()` asks for them again.
- Keep the honesty lines in the handbook true. Laser-sintered ruby is known from research papers only, and CVD diamond cannot be proved at an ordinary bench.
- Same for the new stones: a filled emerald can be called filled, never oil or resin; a yellow sapphire with signs of great heat goes to a laboratory, because beryllium cannot be seen; the deep-UV imager shows filler in emeralds, which is published (E47 to E49), but no growth patterns, because no published pictures of those were found. The amounts in the laboratory reports are typical ones, not measurements.
- At the Laboratory bench every stone can be settled (`MakeCase`), because there is nowhere to send it. Reference stones likewise.
- Claims have four words, each with its color: Proves green, Points to amber, Fits gray, Rules out red. The word comes from `About()` in `GemTexts.h`.
- **The handbook calls a stone what the report's button calls it.** "Flame-fusion spinel" sat beside two buttons, "Flame fusion" and "Synthetic spinel", and Tim could not tell which was meant. In the sapphire chapter it is "synthetic spinel" throughout; "Flame fusion" there means sapphire. `test_core.cpp` checks this.
- **"Heated" needs a sign of heating** (`ShowsHeat` in `GemEvidence.h`): a natural stone without one is "Natural", meaning no indications of heating. Tim asked for this on the Score page after a stone whose handbook entries all allowed both. Notes count as proof only when they point to the stone that is named; before, "Heated" scored 100 with notes that proved "Natural".
- **Right but unprovable is not a guess.** Tim named a CVD diamond with notes at "100%" and got 30, "A lucky guess". Now a stone the bench cannot prove scores 65 when the notes lean to it (80% or more), and the page says why and that sending it on earns full marks. 30 is only for a name the notes do not support. 100% is shown only for a proved stone, because a share is a comparison, not a proof (`fit` in `GemCase.h`).
- **CVD can only be named at the Laboratory bench** (`CanReport`, `CanRefer` in `GemCase.h`). No other bench can prove it, so Tim asked that "Modern CVD" and "Send to a laboratory" never stand side by side. A line under the buttons says why.
- **"Stays dark" is black and "Almost no strain" glows.** Tim could not tell them apart in the polariscope, and dark stones showed grey. Crossed polars now let next to nothing through, and a diamond with almost no strain has `Strain::Faint`: a weak glow that comes and goes as it turns, capped in `GemOptics.ush` so that a long way through a round stone does not make it bright. The glow is stronger than life on purpose. `test_instruments.cpp` measures both: the faintest strain must be four times as bright as the brightest dark stone.
- **A choice must say what the instrument shows.** Tim found a refractometer reading that matched none of the choices' pictures: names and pictures were written apart from the values. Now the names of the refractometer and balance signs hold the exact numbers or range, `test_instruments.cpp` reads those numbers out of the names and holds every stone against them (its own sign fits, no other does), and the pictures show the lowest and the highest reading, fully apart.
- Growth sectors must have an edge, not only a colour: pale yellow fading into white passed the old test and nobody could see it. The shader draws a square column with straight walls and a dark outline (`SectorWidth` in `GemStone.h`), and `Edges` in `visibility.cpp` measures it. A dry stone's facets hide it, so every bench has the immersion cell. The outline is stronger than life on purpose.
- No photographs from the sources may be added.
- `--use-angle=gl` gives no WebGL at all in Chrome on Tim's PC, so OpenGL is untested. Checked: Chrome on Direct3D, Vulkan and Metal, Firefox, and WebKit on a Mac.
