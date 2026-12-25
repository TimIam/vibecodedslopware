# The Arcade

The 3D arcade behind the home page's **Enter Arcade** button (three.js, no build).

- Every card on `index.html` gets a cabinet, grouped into zones by `data-cats` (`js/games.js`); the floor plan and cabinet models are `js/cabinets.js`, the room `js/hall.js`, reflections and bloom `js/post.js`, walking `js/controls.js`.
- Screen pictures are `screens/<slug>.webp`, drawn by `node tools/arcade-shots.mjs` (only the missing ones; name a slug to redraw it).
- A machine without one shows a title card.
- `window.__arcade` on localhost.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
