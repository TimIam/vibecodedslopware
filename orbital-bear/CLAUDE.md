# Orbital Bear

A webcam VTuber studio with a set of avatars, plus an overlay page for OBS.

- The app is `app/`: `index.html` and `studio.js` are the studio, `overlay.html` is for OBS, `core/` is shared code, and `models/<id>/avatar.js` only draws. Run it with `app/server.cjs` (port 4848).
- Accessory ids in `core/gear-list.js` are append-only and mirrored in `server.cjs`.
- Keep the original Amanita as it is; Amanita 2 is a separate model.
- Tests: `node --test orbital-bear/tests/`. `tracking-recovery.test.mjs` is a stale 1.x test that fails on a missing import.
- To release: raise `VERSION` in `server.cjs`, run `node orbital-bear/tools/pack.mjs`, and fix the zip name on the page.
- Versions before 2.0 are not archived (`SINCE` in `tools/versions.mjs`).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
