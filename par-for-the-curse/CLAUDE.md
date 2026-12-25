# Par for the Curse

Multiplayer rage golf up a floating mountain, where the mouse is the golfer's hands.

- It is meant to be hard, only never impossible. Falling back down is the point. Don't add aiming guides, ball focus or automatic club changes unless Tim asks.
- The swing's feel is in `js/golfer.js` (`CLUBS`, `MOUSE`, `VERT_SENS`, `TURF_MU`, `SOLID`, `FACE_GRIP`). Keep loft static: the raw collision angle gives nonsense launches.
- Ball physics are in `js/physics.js`, holes in `js/course.js`, rooms and PINs in `js/net.js`. Art is built by `tools/build_assets.py` in Blender.
- The sequel is `par-for-the-curse-v2/`: keep the two games' files, saves and online channels separate.
- Hook: `__g`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
