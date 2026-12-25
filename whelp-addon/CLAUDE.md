# Whelp addon source

Yelp-style reviews of tanks, healers and DPS for WoW Classic Forever: `/whelp`.

- `Data.lua` is pure logic, `Core.lua` events, sync and tooltips, `UI.lua` the windows.
- A client only sends its own reviews and never relays others', so they can't be forged.
- Names, roles and classes can be secret values: read them through `ns.Safe` and `ns.Plain`.
- Test with Lua 5.1 from this folder: `lua5.1 tools/test.lua`.
- Ask Tim before copying a build into the game's AddOns folder. The download page is `whelp/`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
