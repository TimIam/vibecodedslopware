# Gemstone Inspection Simulator

Tim's request: "you check 3d gems through a microscope for inclusions and etc as per actual IRL gemstone inspection criteria. Early lab-grown diamonds vs modern lab-grown diamonds vs natural diamonds, natural rubies vs laser-sintered rubies, etc". On 28 December 2026: "add emeralds and sapphires, with around as many references and sources as the diamonds and rubies", and "return to last position and tab in the handbook when handbook is open after it's closed".

The same day, in short: draw the refractometer; mark in the handbook what is in the notebook; "2 different reference images for each indication for the stones and UV glow"; "'consistent only' should indicate what type of stone it's consistent with"; no diamonds in the emerald and sapphire chapters; more and older cuts, and "sintered rubies shouldn't be cut at all"; a sharp, smaller stone on the first screen; a correct dichroscope; bright and dim glows clearly apart; "no glow at all"; and "for instruments that don't matter for a specific gem, or only have one possible note, omit them".

This is the browser version of an Unreal Engine 5.9 game kept outside this repository. Both share the same rules, stones and gem shader; only the screens are separate.

## Where things are

- `game.js`: screens, controls, saving (`localStorage` keys `gemstone-inspection`, `gemstone-inspection-picture`). `style.css`, `index.html`.
- `eyepiece.js`: draws the stone, a path tracer in WebGL 2. It fits its work to the graphics card and adds samples while nothing moves. A few samples a pixel have to look finished, because Tim found the grain after every focus or zoom step too slow and "like an electron microscope". So: evenly spread samples (`even`), the old picture moved along on zoom and focus (`carry`), and a filter that smooths only what is still uncertain (`doubt`, `clean`). The blur of things out of focus is traced, not filtered: keep it.
- `gem.wasm`: stones, instruments, evidence and marking. Built from `tools/bridge.cpp` and `tools/core/*.h`. `rules.js` loads it.
- `dials.js`: draws the refractometer, dichroscope and spectroscope.
- **Written by tools, never by hand:** `gem.wasm`, `optics.js`, `sources.js`, `pics.js`, `pics/`, `tools/core/`, `tools/tests/`, `tools/GemOptics.ush`.
- Which feature turns up in which stone, how strong a sign it is, and the texts: `tools/core/GemEvidence.h`; what a sign means for one gem: `GemTexts.h`; cuts: `GemCuts.h`. Lessons and scoring: `GemSession.h`, `GemCase.h`. Change them in the Unreal project, then sync.

## After a change

```
node gemstone-inspection/tools/sync.mjs <Unreal project>   # copy rules, shader, tests, sources; without a path: only optics.js
wsl -e bash gemstone-inspection/tools/build.sh             # gem.wasm
wsl -e bash gemstone-inspection/tools/check.sh             # rules, play, instruments and visibility tests, cuts too, about 70 s
node gemstone-inspection/tools/native.mjs                  # gem.wasm makes the same stones as the tested build
wsl -e bash gemstone-inspection/tools/pictures.sh          # after a shader change, then:
node gemstone-inspection/tools/check-pictures.mjs          # web picture against the original shader, 155 pictures
ANGLE=metal node gemstone-inspection/tools/reference.mjs http://localhost:3391   # after a change to how signs look: draws the reference pictures, on the Mac Mini, a gem or two at a time
node gemstone-inspection/tools/to-unreal.mjs <Unreal project>                     # gives them to the Unreal game
PORT=3391 node tools/dev.mjs                               # then:
node gemstone-inspection/tools/play.mjs http://localhost:3391   # plays lessons, cases, instruments and a phone, about 30 s
```

On localhost `window.__gi` drives the game.

## Adding a kind of stone

Append it: new classes, features, profiles and lessons go at the end of their lists, so that old stones and old saves stay as they are. A new feature seen in the microscope also needs its key in `tools/check.sh` (and `Tools/check.sh` in the Unreal project), or nobody checks that it can be seen. Each species has a letter for its sources: S diamond, R ruby, E emerald, B sapphire, C the cuts. A new sign also needs reference pictures; `play.mjs` notices when they are missing.

## Traps

- **Stones must not depend on the compiler.** C++ leaves the order of arguments open, so random draws go in braces or in statements of their own. `tools/tests/stones.cpp` compares 948 stones with `GemExpected.h`; the Unreal project does the same with its own compiler, so both games make the same stones.
- The browsers on Windows turn the shader into Direct3D code. Loops written out at full length took that compiler over 40 s; now it is about 4 s, because loop lengths come from uniforms and `tools/web-optics.glsl` has web versions of a few functions. Time it after any shader change.
- `reference.mjs`, `play.mjs` and `check-pictures.mjs` work the graphics card hard. When Tim is playing, run them on the Mac Mini instead.
- The reference pictures are drawn by the game itself, and the handbook says so. The probes, magnet, balance and laboratory analysis have none: there is only a reading.
- Lost graphics contexts forget their extensions, so `build()` asks for them again.
- Keep the honesty lines in the handbook true. Laser-sintered ruby is known from research papers only, and CVD diamond cannot be proved at an ordinary bench.
- Same for the new stones: a filled emerald can be called filled, never oil or resin; a yellow sapphire with signs of great heat goes to a laboratory, because beryllium cannot be seen; emeralds have no deep-UV imager, because no published pictures were found. The `Laboratory analysis` instrument exists for emerald and sapphire only.
- No photographs from the sources may be added.
- `--use-angle=gl` gives no WebGL at all in Chrome on Tim's PC, so OpenGL is untested. Checked: Chrome on Direct3D, Vulkan and Metal, Firefox, and WebKit on a Mac.
