# 3030

3030, a 16-bit album game and fan tribute to Deltron 3030 at SNES resolution (256×224, no assets, no build).

- One minigame per song (`js/stages/<id>.js`, contract at the top of `js/stage.js`, which runs the title card, READY/GO, pause, results and C/B/A/S ranks from each stage's `par`); the skits are Tecmo-style cinema scenes (`js/cine.js` painters and player, `js/story.js` holds the script and the running order `SEQ`).
- Dialogue retells the album's story without quoting lyrics.
- Portraits are painted at load by a heightfield blob shader in `js/art.js` (`CAST`).
- Track 2 (`js/stages/mech.js`) is first person from a mech cockpit: a raycast street canyon with textured facades over a Mode 7 style scanline street, billboarded enemies clipped against every facade nearer than them (hidden ones are culled), and a fixed route that turns corners on the way to the Automator's lab.
- The lab and the hover cars live in `js/props.js`.
- All music is original chiptune written as chord charts and scale-degree melodies in `js/songs.js` (notation in `js/music.js`) and played by a WebAudio FM/pulse/noise/scratch chip with a lookahead sequencer (`js/audio.js`); rhythm stages judge presses against its music clock (`ctx.pressBeat`).
- `window.__d3`: `manual()`, `step(n)`, `tap(b)`, `bot = true` plays any stage through its `auto()`; `?stage=<id>`, `?cine=<id>`, `?seq=<n>` jump in.
- Save is localStorage `3030-save-v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
