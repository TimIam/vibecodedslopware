# Orbital Bear

A webcam VTuber studio with a set of avatars, plus an overlay page for OBS.

- The app is `app/`: `index.html` and `studio.js` are the studio, `overlay.html` is for OBS, `core/` is shared code, and `models/<id>/avatar.js` only draws. Run it with `app/server.cjs` (port 4848).
- Accessory ids in `core/gear-list.js` are append-only and mirrored in `server.cjs`.
- Cartoon critters are specs on `core/critter.js`. Chat emotes are in `core/emotes.js`; `REACTIONS` in `core/state.js` is append-only, and avatars without `emotes` in `models/index.js` fall back through `PLAIN`.
- Boggs is an original design. Don't make him look like the well-known emote frog, which belongs to its artist.
- Keep the original Amanita as it is; Amanita 2 is a separate model, and Aggie (a critter) is the cartoon Amanita.
- Tests: `node --test orbital-bear/tests/`. `tracking-recovery.test.mjs` is a stale 1.x test that fails on a missing import.
- To release: raise `VERSION` in `server.cjs`, run `node orbital-bear/tools/pack.mjs`, and fix the zip name on the page.
- Versions before 2.0 are not archived (`SINCE` in `tools/versions.mjs`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
