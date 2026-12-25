# Pit Crew '27

Pit Crew 2027, a standalone 3D edition.

- Three.js is bundled under vendor/.
- The pit camera and 15-bit color pass live in js/broadcast.js.
- The crew use procedural limb rigs in rig.js, with staging in motion.js and cockpit events in driver.js.
- The game plays five 320 kbps stereo MP3s.
- The offline score uses GeneralUser GS by S. Christian Collins.
- For dependencies and rendering, see `tools/pit-crew-score.mjs`.
- The avatar and vacation studies are in mockups/pit-crew-2027/.
- Practice records up to 30 seconds of poses for the half-speed replay (R, arrows, Space).
- Browsers without WebGL2 get the sprite renderer.
- Saves, liveries and controls use pitcrew27 keys.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
