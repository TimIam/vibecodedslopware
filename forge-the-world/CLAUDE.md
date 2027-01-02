# Forge the World

A guest game: created by **AUGUSTE_TTV** (Aug-tec in the game's own credits), not by this studio. Tim asked for it to be on the site with AUGUSTE_TTV credited as the creator. Keep that credit on the home card, in the top bar and in the page's description.

- Source: https://github.com/deelijahauguste26-star/Forge-the-World. Shown here: build 10, commit `c8ca638`.
- `game.js` and `game.css` are its build, unchanged. Never edit them here. To update: clone the repository, read what changed, run `python3 build.py` in it, then `node tools/forge-the-world.mjs <clone>` and put the new commit above.
- Ours: `index.html`, `site.css`, `mark.svg`. The top bar shows on the start menu only (`.tmap .title`), because the game measures the whole window.
- `licenses/` holds the font licences and the creator's own list of AI tools and third-party pieces.
- It is a jam entry, so don't add our code to the game or send changes upstream without being asked.
- `/forge-the-world/#test` skips the intro and exposes `window.T` (`T.G` state, `T.In` input, `T.Game.go('root','math',3)`). The card clip, `tools/card-clips/forge-the-world.mjs`, uses it.
- Saves under `augtec-world-jam-1`.
