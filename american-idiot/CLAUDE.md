# American Idiot: A 16-Bit Rock Opera

American Idiot: A 16-Bit Rock Opera, a fan tribute to Green Day's American Idiot, built on the 3030 engine (256×224, no assets, no build).

- Thirteen stages, one per song (`js/stages/<id>.js`; Jesus of Suburbia and Homecoming are five-movement microgame suites that switch tunes with `ctx.music()`), with the rock-opera story told in Tecmo-style cinema scenes (`js/cine.js` painters, `js/story.js` script and running order `SEQ`).
- Dialogue retells the album's story without quoting lyrics; every melody is original.
- Tunes live in `js/tunes/*.js` (one file per act, notation in `js/music.js`, check with `node american-idiot/tools/check-tunes.mjs`); the chip adds fuzzed power-chord voices (`drive`/`cab` presets, `P` chords with open voicing).
- `window.__ai`: `manual()`, `step(n)`, `tap(b)`, `bot = true` plays any stage through its `auto()`; `?stage=<id>`, `?cine=<id>`, `?seq=<n>` jump in.
- Headless shots and bot runs: `node american-idiot/tools/shot.mjs --stage <id> --bot --every 600 --out <dir>` (playwright-core + Chrome), contact sheets with `tools/montage.mjs`.
- Save is localStorage `american-idiot-save-v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
