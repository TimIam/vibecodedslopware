# Keep It Real addon source

Tracks Tarnished Undermine Reals and their daily reset for WoW Classic Forever: `/reals`.

- It is on CurseForge only, with no page on this site. Zips live in `dist/`.
- `Data.lua` is the boss list, `Logic.lua` pure logic, `Core.lua` events, `UI.lua` the window.
- Test with Lua 5.1 from this folder: `lua5.1 tools/test.lua`.
- A feature release needs a `pendingCurseforge` job in `tools/addon-watch/state.json`.
- Register events from a literal list of names: the API-change watcher only sees names written out.
- Ask Tim before copying a build into the game's AddOns folder.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
