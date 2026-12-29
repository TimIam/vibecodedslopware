# Bling of the Damned

A jewelry shop in the world of the MMO: Gem Dandy's game with Aisle of the Damned's people, look and lore. Live at `/bling-of-the-damned/`. Tim asked for it on 29 December 2026: "take that game that we made for the gem cutting and stuff, and duplicate that game, change the characters and visual style to the style of the MMO", "like this random crafting simulator", "use the lore and the visual styling from the MMO game, but the mechanics and the gameplay loop as well as the store from the gem shop". It stands alone: nothing made here turns up in the MMO, "at least not yet". `gem-dandy/` and `aisle-of-the-damned/` are not touched by it.

It is a **copy**, not shared code: a fix in one shop game does not reach the other. It was copied with the jeweler's bench, before Gem Dandy itself had released that. `gem-dandy/CLAUDE.md` has the reasons behind the mechanics (stations, breaks, haggling, cutting, change, phone controls) and every rule in its Traps holds here too; `tools/game/CONTRACT.md` and `STAGE2.md` are its design notes.

## What is different here

| To change | File (under `tools/game/`) |
|---|---|
| The random rolls: rarity odds, names, stats, legendary powers, flavor lines, collector's tips, cauldron price, ledger | `data/loot.gd` (all of it), `ui/loot_card.gd` draws the tooltip |
| When a piece is rolled and stirred | `flow/jeweler.gd` `roll`, `stir`; `flow/desk.gd` `_own_done`; shown by `jewel/bench.gd` `_done` |
| The Great Ledger's page | `flow/screens.gd` `ledger`; saved as `Game.ledger` |
| The MMO's people on the ragdoll | `shop/cast.gd` (models, sizes), `shop/pose.gd` `fit`, `shop/doll.gd` |
| Who comes in, and what they say | `flow/people.gd`; staff in `data/business.gd` `STAFF_NAMES` and `shop/shop.gd` `STAFF_MODELS` |
| The room: evening windows with Grubb going from rock to rock, posters, cauldron, hearth | `shop/room.gd` |
| Parchment, brass and the fonts | `ui/style.gd`; Cinzel for headings, Barlow for the rest and for all sums (Cinzel has no small g) |
| Gem and treatment names | `data/gems.gd`, `data/jewelry.gd` |

Models come from the MMO through `tools/bring.mjs` (it undoes the mesh compression Godot cannot read). Names and suffixes follow `aisle-of-the-damned/js/items.js`.

The keys in the code are still the old ones: `diamond` is Bone Opal, `ruby` Fire Garnet, `emerald` Spore Amber (green, because the clues say so), `sapphire` Frost Sapphire; lab-grown is conjured, heated is kindled, moissanite is mimic tooth, the laboratory is the Assay Guild, the supplier is the caravan. Money in the code is whole cents, `Cents.DOLLAR` is one gold, shown as `25g` and `24.75g`; paper money is a "note" here.

## Rules

- A roll never changes a piece's price. That is the percentage of the cut or setting and nothing else (Tim's rule for Gem Dandy). Luck brings a collector's tip, a little experience and a ledger entry.
- Better work moves the odds, but any piece can come out legendary. Only work under 45% makes a poor one, and only 97% or better a masterwork (quality 101).
- The jokes are on the shop, never on the people in it. The gem clues stay as true as in Gem Dandy.
- `Jeweler.luck` is its own random generator, so rolls never change who walks in.

## Checks

```
node bling-of-the-damned/tools/godot.mjs import | check | test | export
node bling-of-the-damned/tools/godot.mjs script res://data/test_loot.gd      # odds, names, ledger, saves
node bling-of-the-damned/tools/godot.mjs script res://shop/test_cast.gd      # every MMO model fits the ragdoll
node bling-of-the-damned/tools/godot.mjs script res://<path>.gd              # shop/test_shop, shop/test_walk, inspect/test_inspect, barter/test_barter,
    # cut/test_cutting, cardreader/test_spelling, manage/test_office, checkout/test_checkout, cashdrawer/test_cashdrawer, tests/balance, tests/bubbles
node bling-of-the-damned/tools/godot.mjs shot 1280x720 <folder> "new;day:9;stone:d_garnet:1;bench;bench:97;wait:40;shot:a"
```

Only `import` and `export` lock the project, so the rest can run side by side; `BUBBLE_SIZE=1920|1280|390x844|375|sideways` splits the bubbles test into five. After `export`, run `node tools/seo.mjs` before committing. The `index.*` files are the build: never edit them.
