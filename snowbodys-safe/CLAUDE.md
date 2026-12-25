# Snowbody's Safe · 8 v 8 Online Snowball War

An online snowball war, eight against eight: prepare, then throw, and one hit is out.

- Read `docs/SPEC.md`, `PHYSICS.md`, `NET.md` and `ART.md` first.
- Tuning is `js/shared/tune.js`. Everything in `js/shared/` is a deterministic sim used by both the Node checks and the browser.
- `tools/net-check.mjs --live` uses the real public matchmaker: never run two at once, and its test players can meet real ones.
- Judge side balance on 200 matches a level; 60 gives false alarms.
- Keep repeating sounds quiet and soft, with no squeal: the first packing sound was too loud.
- Test arm poses with `tools/anim-sheet.mjs`. Hook: `__sb`, on localhost only.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
