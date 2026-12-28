# Gem Dandy

A cartoon jewelry shop in Godot 4.6, live at `/gem-dandy/`. Tim asked for a simpler, friendlier game built round the idea of Gemstone Inspection Simulator (`gemstone-inspection/`, which stays as it is): people in the stubby style of Par for the Curse with wobbly physical movement, translucent cartoon gems, tutorial days, a handbook on the right with two example pictures from different angles for everything, a till that faces the cashier, and glass jewelry counters all round.

Next stage he asked for, after the first release: a gem cutting desk, shop and display upgrades bought with takings (like Supermarket Simulator), staff who can cut and appraise, and cuts that unlock as you learn them.

## Where things are

The files here in `gem-dandy/` (`index.*`) are the built web export. **Never edit them**: edit `tools/game/` and export. `tools/` is kept off the public site. `tools/game/CONTRACT.md` describes how the four parts talk to each other.

| To change | File (under `tools/game/`) |
|---|---|
| Stones, clues, prices, which case is which | `data/gems.gd` |
| Tutorial days, sale prices, upgrades | `flow/days.gd` |
| Customers and what they wear | `flow/people.gd` |
| Game rules, money, stars, developer commands | `flow/flow.gd` |
| Saved state | `core/game.gd` |
| Shop layout, characters, camera | `shop/` |
| Loupe view, how clues look, handbook | `inspect/` |
| Colours and buttons | `ui/style.gd` |
| Web page round the game (site top bar) | `web/shell.html` |

The 3D models come from `tools/build_assets.py` (Blender, writes `tools/game/assets/`).

## Checks

```
node gem-dandy/tools/godot.mjs import     # after adding or changing assets
node gem-dandy/tools/godot.mjs check      # every script parses
node gem-dandy/tools/godot.mjs test       # plays all the lessons and normal days
node gem-dandy/tools/godot.mjs script res://inspect/test_inspect.gd
node gem-dandy/tools/godot.mjs script res://shop/test_shop.gd
node gem-dandy/tools/godot.mjs script res://shop/test_fit.gd     # hair stays under hats
node gem-dandy/tools/godot.mjs export     # builds gem-dandy/index.*
node gem-dandy/tools/godot.mjs shot 1280x720 <folder> "new;day:6;wait:30;skip;customer:buy;wait:420;shot:counter"
```

On localhost the web build has `window.__gd.cmd("...")`; the commands are in `flow.gd` `dev_command`.

## Traps

- `shot` draws on the graphics card and refuses to run while a game is open: this is the PC Tim plays on. Only if Tim says to carry on anyway, set `SHOT_WHILE_PLAYING=1` (it still wants 3 GB free).
- The loupe's backdrop needs `render_priority = -100`. Anything less and it paints over the translucent clues (`inspect/gem_stage.gd`).
- Only one Godot may import the project at a time; `godot.mjs` holds a lock, so go through it.
- The gem facts must stay true. A glass-filled ruby or emerald fracture is "filled", never oil or resin, and sending a stone to a laboratory is sometimes the right answer. The realistic game's `tools/core/GemEvidence.h` is the reference. No photographs from its sources.
- The till's keys face the cashier and its small display faces the customer; the cashier stands behind the counter. `shop/test_shop.gd` prints the facings.
- The web export has no threads, so it needs no special headers.
