# Gemstone Inspection Simulator

Tim's request: "you check 3d gems through a microscope for inclusions and etc as per actual IRL gemstone inspection criteria. Early lab-grown diamonds vs modern lab-grown diamonds vs natural diamonds, natural rubies vs laser-sintered rubies, etc".

This is the browser version of an Unreal Engine 5.9 game kept outside this repository. Both share the same rules, stones and gem shader; only the screens are separate.

## Where things are

- `game.js`: screens, controls, saving (`localStorage` keys `gemstone-inspection`, `gemstone-inspection-picture`). `style.css`, `index.html`.
- `eyepiece.js`: draws the stone, a path tracer in WebGL 2. It fits its work to the graphics card and adds samples while nothing moves.
- `gem.wasm`: stones, instruments, evidence and marking. Built from `tools/bridge.cpp` and `tools/core/*.h`. `rules.js` loads it.
- **Written by tools, never by hand:** `gem.wasm`, `optics.js`, `sources.js`, `tools/core/`, `tools/tests/`, `tools/GemOptics.ush`.
- Which feature turns up in which stone, how strong a sign it is, and the texts: `tools/core/GemEvidence.h`. Lessons and scoring: `GemSession.h`, `GemCase.h`. Change them in the Unreal project, then sync.

## After a change

```
node gemstone-inspection/tools/sync.mjs <Unreal project>   # copy rules, shader, tests, sources; without a path: only optics.js
wsl -e bash gemstone-inspection/tools/build.sh             # gem.wasm
wsl -e bash gemstone-inspection/tools/check.sh             # rules, play, instruments and visibility tests, about 40 s
node gemstone-inspection/tools/native.mjs                  # gem.wasm makes the same stones as the tested build
wsl -e bash gemstone-inspection/tools/pictures.sh          # after a shader change, then:
node gemstone-inspection/tools/check-pictures.mjs          # web picture against the original shader, 76 pictures
PORT=3391 node tools/dev.mjs                               # then:
node gemstone-inspection/tools/play.mjs http://localhost:3391   # plays lessons, cases, instruments and a phone, about 30 s
```

On localhost `window.__gi` drives the game.

## Traps

- **Stones depend on the compiler.** A seed gives another stone under g++ than under clang, because C++ leaves the order of arguments open. Test the web version only through `tools/host.sh`, which uses the compiler that makes `gem.wasm`.
- The browsers on Windows turn the shader into Direct3D code. Loops written out at full length took that compiler over 40 s; now it is about 3 s, because loop lengths come from uniforms and `tools/web-optics.glsl` has web versions of a few functions. Time it after any shader change.
- Lost graphics contexts forget their extensions, so `build()` asks for them again.
- `game.js` adds a step to the natural ruby lesson (check for filler). Without that note the evidence does not settle the stone, and the lesson could not be passed by doing what it said.
- Keep the honesty lines in the handbook true. Laser-sintered ruby is known from research papers only, and CVD diamond cannot be proved at an ordinary bench.
- No photographs from the sources may be added.
- `--use-angle=gl` gives no WebGL at all in Chrome on Tim's PC, so OpenGL is untested. Checked: Chrome on Direct3D, Vulkan and Metal, Firefox, and WebKit on a Mac.
