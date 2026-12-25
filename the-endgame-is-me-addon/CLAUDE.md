# The Endgame is Me: WoW addon source

The browser game as a WoW addon: `/endgame`. `README.md` here lists what differs.

- It is generated, not a hand port: `tools/js2lua.mjs` turns the game's JavaScript into Lua. Never edit the `game_*.lua` files.
- Hand-written Lua is in `src/`. After the browser game changes, run `node tools/build.mjs`, then the tests in `tools/test/`.
- `tools/build.mjs` writes both this folder's `TheEndgameIsMe/` and `the-endgame-is-me-addon-retail/`.
- The client stops drawing its whole interface at around 57,600 unclipped textures, so watch the texture count.
- Ask Tim before copying a build into the game's AddOns folder. The download page is `the-endgame-is-me-wow/`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
