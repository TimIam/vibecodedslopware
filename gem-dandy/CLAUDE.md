# Gem Dandy

A cartoon jewelry shop in Godot 4.6, live at `/gem-dandy/`. Tim asked for a simpler, friendlier game built round the idea of Gemstone Inspection Simulator (`gemstone-inspection/`, which stays as it is): people in the stubby style of Par for the Curse with wobbly physical movement, translucent cartoon gems, tutorial days, a handbook on the right with two example pictures from different angles for everything (except liquid-dish clues: a genuine stone with a green check beside the clue with a red X, same angle and light), a till that faces the cashier, and glass jewelry counters all round.

Several customers at once (Tim's ask, like Supermarket Simulator): buyers line up at the register, which only checks people out; stones to inspect go to the inspection counter across from it, cutting orders to the cutting station at the other end, and the player runs between them. A hired cashier serves the line, a hired appraiser the inspection counter, a hired cutter the cutting station. Money is American bills and coins (quarters, dimes, nickels and pennies, which Tim asked for on 29 December 2026; before that there were none), and a customer never hands over a bill or coin that is not needed. All shown text is American English ("register", never "till").

Stage two, which he asked for after the first release: a gem cutting desk whose tools are bought with takings, shop and display upgrades (like Supermarket Simulator), staff who cut and appraise, cuts that unlock as you learn them, and ringing up by sliding little jewelry boxes across a scanner, as at a supermarket. `tools/game/STAGE2.md` is its design.

The manager's desk and the cutting station, which he asked for once there were staff ("you're just like hovering over them the whole time", "there needs to be a cutter's register and show the table"): with anybody on duty the player's own place is a desk behind the counters (`queue.station` `"desk"`, no customer in hand), looking over the shop, with the office's stock and staff to hand. Going to a counter takes it over: its employee steps back, and customers there are the player's until they leave; then the employee takes back whatever was left, from where it stands (Tim: "if I accidentally cancel their job, that they pick up when I leave their station"). A call already made on a stone stands, a lab fee is not charged twice, and a card already at the reader finishes by itself (`flow/queue.gd` `hand_over`, `flow/team.gd` `take_back`; `tests/play.gd` `_interrupted` steps in at every stage). At the desk the back office always opens, from its button or a tap on the computer (also Tim's ask), and what waits for closing is greyed out with why. With nobody hired there is no desk, and before the cutting desk is bought no station.

Breaks, his ask ("people just take 15-minute breaks throughout the day ... twice a day"): on days with staff a shop clock beside the money runs nine to five, following the day's customers. Each of the staff has one break in the morning and one in the afternoon at times that differ daily, never two at once and never one person twice in quick succession; they finish their customer first, say so, and sit down with a coffee and a donut by the manager's desk (7 seconds in the chair, `flow/breaks.gd` `SECONDS`, 10 to 15 away with the walk; `shop/test_walk.gd` walks each of them there and back). The counter's button and a tag over their head count it down; the counter waits unless the player covers, and they take over when the player leaves. Waiting only costs anything if someone's patience (110 s or more) runs out. A day closed early can skip the afternoon's.

## Where things are

The files here in `gem-dandy/` (`index.*`) are the built web export. **Never edit them**: edit `tools/game/` and export. `tools/` is kept off the public site. `tools/game/CONTRACT.md` and `STAGE2.md` describe how the parts talk to each other.

| To change | File (under `tools/game/`) |
|---|---|
| Stones, clues, prices, which case is which | `data/gems.gd` |
| Tutorial days, sale prices (and `ENDINGS`: how many of them end in cents, day by day), upgrades, arrival pace, patience, word of mouth | `flow/days.gd` |
| Breaks and the shop's clock; the chair and table; sitting with the coffee | `flow/breaks.gd`; `shop/stations.gd` `_build_nook`, `shop/shop.gd` `SEAT_AT`; `shop/person.gd` `sitting` |
| Who is in the shop: the lines at the register, the inspection counter and the cutting station, waiting | `flow/queue.gd` |
| The station buttons (Desk, Cutting, Register, Inspect) and the patience bars | `flow/stations.gd` |
| Speech bubbles (who talks, where the bubble finds room); what they must keep off; the box of choices under them | `flow/bubble.gd`; `flow/clickable.gd`; `flow/dialog.gd` |
| Customers and what they wear | `flow/people.gd` |
| Game rules, money, stars, developer commands | `flow/flow.gd` |
| Levels, prices, cuts, staff, wages (all stage-two numbers) | `data/business.gd` |
| Cutting orders, staff jobs, level-up messages | `flow/desk.gd`, `flow/team.gd`, `flow/news.gd` |
| The cutting desk minigame (speeds, how long the angle bar stays after the tap: `LOOK_TIME`) | `cut/cutting.gd`; `cut/bench.gd` draws the stone |
| How a badly cut stone looks | `Business.wear`; `cut/bench.gd` on the wheel, `shop/damage.gd` in 3D, `manage/icons.gd` in the office |
| Office: stock, shop, desk and staff tabs | `manage/` |
| Boxes and scanner at the till (feel constants at the top) | `checkout/checkout.gd` |
| Card reader for card sales: the player types the total and presses Enter | `cardreader/` |
| Money: how a sum is written and rounded; how the bills and coins look on the screen; the same in 3D, reusable (`Bills.piece(value)`) | `data/cents.gd`; `cashdrawer/money.gd`; `shop/bills.gd` |
| Cash sales: the overhead drawer and change by hand (drawer and feel constants) | `cashdrawer/` |
| Sounds, all made in code | `core/sfx.gd` |
| Saved state | `core/game.gd` |
| Shop layout, characters, camera | `shop/` |
| The cutting station's table and the manager's desk; where people stand at each place, where staff step back to | `shop/stations.gd`; `shop/shop.gd` `PLAYER_AT`, `CUT_SPOTS`, `BREAK_AT` |
| What may be done in the office while the shop is open | `manage/office.gd` `open_shop`, `LATER` |
| The upright (phone) view: how low the counter sits and how wide a slice is seen; the extra cases and taller wall | `shop/shop.gd` `PHONE_*`; `shop/room.gd` `SIDE_CASES`, `_phone_extras` |
| Loupe view, how clues look, handbook | `inspect/` |
| Haggling over a stone: temperaments, what insults them, stars (constants at the top of `rules.gd`) | `barter/` (`card.gd` is the card; `flow.gd` settles it) |
| Colours and buttons | `ui/style.gd` |
| Web page round the game (site top bar, full screen, page gestures) | `web/shell.html` |
| How it feels under a finger (only on phones and tablets) | `ui/touch.gd` says who; `ui/touch_feel.gd` ring, second-tap guard, full screen slot; `core/sfx.gd` `BUZZ`; `checkout/`, `cashdrawer/` lift what is held above the finger |

The 3D models come from `tools/build_assets.py` (Blender, writes `tools/game/assets/`).

## Checks

```
node gem-dandy/tools/godot.mjs import     # after adding or changing assets
node gem-dandy/tools/godot.mjs check      # every script parses
node gem-dandy/tools/godot.mjs test       # plays all the lessons and normal days
node gem-dandy/tools/godot.mjs script res://inspect/test_inspect.gd
node gem-dandy/tools/godot.mjs script res://barter/test_barter.gd
node gem-dandy/tools/godot.mjs script res://shop/test_shop.gd
node gem-dandy/tools/godot.mjs script res://shop/test_fit.gd     # hair stays under hats
node gem-dandy/tools/godot.mjs script res://shop/test_walk.gd    # nobody walks through anybody (about 4 minutes)
node gem-dandy/tools/godot.mjs script res://cut/test_cutting.gd
node gem-dandy/tools/godot.mjs script res://cardreader/test_spelling.gd   # American spelling in shown text
node gem-dandy/tools/godot.mjs script res://manage/test_office.gd
node gem-dandy/tools/godot.mjs script res://checkout/test_checkout.gd
node gem-dandy/tools/godot.mjs script res://cashdrawer/test_cashdrawer.gd
node gem-dandy/tools/godot.mjs script res://tests/balance.gd     # days to each level and purchase; loops and dead ends
node gem-dandy/tools/godot.mjs script res://tests/bubbles.gd     # no bubble over anything clickable, five screen sizes (about 20 minutes; BUBBLE_SIZE=phone for some)
node gem-dandy/tools/godot.mjs export     # builds gem-dandy/index.*
node gem-dandy/tools/godot.mjs shot 1280x720 <folder> "new;day:6;wait:30;skip;customer:buy;wait:420;shot:counter"
```

On localhost the web build has `window.__gd.cmd("...")`; the commands are in `flow.gd` `dev_command`.

## Traps

- Tim: "The speech bubbles should not be over anything clickable." A new thing that can be pressed or dragged and is not a Button joins the group `clickable`, or is added to `flow/clickable.gd`; `tests/bubbles.gd` lists what is live for itself, so add it there too.
- Tim: what people say is in a speech bubble, and no button in a box rings up a sale. Boxes are slid (or tapped; Space or Enter) across the scanner, then the card is keyed in, or the customer's bills are tapped out of their hand and the change counted out. `take_payment` and `scan_next` are for tests and skipping.
- `flow.job`, `stage`, `customer_id` and the rest are the ticket in `flow.cur`, the customer being served. To act on anyone else use `flow.with_ticket`. Switching counters must never lose a half-done sale or haggle: `tests/play.gd` `_switching`.
- Tim wants a low offer to earn more but cost the rating (`barter/rules.gd`: the penalty, and days of talk in `Game.sour` that halve gains and keep customers away). Keep `balance.gd`'s lowball player behind the careful one. A hired appraiser does the haggling, so the player's habits stop mattering then.
- Tim on cutting: a bad cut must look bad, at once and wherever the piece is shown after; the stone sits right over the moving bar; and "the percentage of the cut is directly proportional to the profit". So money comes from `Business.cut_profit` and `service_fee` (percentage x what a perfect cut makes, whole dollars) and never from the grade names, which only decide stars, XP and words. Tips (a share of the price) are separate. A trade sale (counters full, or sold off in the office) follows the same rule against `trade_profit`: the rough back plus the percentage of what a perfect cut makes at `TRADE`, never a loss. Pieces cut before this keep their price; `wear` guesses their look from the grade.
- Tim: after the tap on the angle bar it stays a second or two with the needle where it hit. Presses in that pause (phase `look`) count for nothing.
- `break:<role>` makes that staff member's break due now. Dev commands for the cutting desk: `part:<score>[:<facets>]` cuts that many about that well (half without a number), `aim:<score>` stops the needle, `cut:<score>` finishes.
- `shot` draws on the graphics card and refuses to run while a game is open: this is the PC Tim plays on. Only if Tim says to carry on anyway, set `SHOT_WHILE_PLAYING=1` (it still wants 3 GB free).
- `flow/fit_scroll.gd` keeps the scroll bar's room (`SCROLL_MODE_RESERVE`). With AUTO, a line that only just fits wraps and unwraps for ever and the game freezes; `barter/test_barter.gd` checks it.
- The loupe's backdrop needs `render_priority = -100`. Anything less and it paints over the translucent clues (`inspect/gem_stage.gd`).
- Only one Godot may import the project at a time; `godot.mjs` holds a lock, so go through it.
- `tests/balance.gd` copies how the flow and office settle jobs and purchases: change it when those rules change, and run it after touching `data/business.gd`.
- A stone's stars and experience are counted only when the haggle ends (`flow.gd` `settle_stone`), and nothing a customer shows may depend on what the stone really is: either would give the answer away.
- Nothing from the middle of a day is saved: Continue replays it from the morning, so lesson stock cannot be sold twice.
- A cabochon is a smooth dome with no facets; the desk counts its steps as passes. Keep it that way.
- The gem facts must stay true. A glass-filled ruby or emerald fracture is "filled", never oil or resin, and sending a stone to a laboratory is sometimes the right answer. The realistic game's `tools/core/GemEvidence.h` is the reference. No photographs from its sources.
- The till's keys face the cashier and its small display faces the customer; the cashier stands behind the counter. `shop/test_shop.gd` prints the facings.
- Every sum in the code is a whole number of **cents**: write `25 * Cents.DOLLAR`, never `25`, which is a quarter. Show money with `Ui.money` or `Cents.words` ("$25", "$24.75"). Only the pieces in the shop have prices with cents; haggling, fees, wages, tips, the supplier and cutting profits are rounded to whole dollars (`Cents.whole`). Saves before version 3 are in dollars and `core/game.gd` turns them into cents.
- The card reader takes the digits as they are printed: 75 for $75, 2475 for $24.75, and the point puts itself in. There is no point key.
- Change is judged by its total, never by which pieces make it, and the screen says what is due: Tim does not want the player to do sums.
- Tim: change should "stack to the ceiling if you give them 100 bills", and 100 coins. From `TOWER_FROM` pieces on (`cashdrawer/cash_drawer.gd`) bills and coins all go on one tower, `FULL_TOWER` of them reach the ceiling, and there is no limit. The drawer's slots must not move when the tower comes up: somebody is tapping them.
- The web export has no threads, so it needs no special headers.
- Floor furniture that moves or is added must be listed in `room.floor_blocks()`, or behind the counters in `staff_blocks()` (`shop/room.gd`, `stations.gd`), or people walk through it.
- Tim: on a phone the counter sits low and display cases fill both sides; desktop is left as it is. The cases on the floor exist only on an upright screen (`room.phone`), so walking is tested on both shapes: run `shop/test_walk.gd` after moving one, the gap past the left-hand pair is narrow.
- The cutting station takes the place of the counter's left end and the left wing, and moves the phone's left-hand cases out (`room.set_cutting`; ask `room.side_cases()` where they are). The strip of floor west of it is kept free for a jeweler's bench.
- The office opened from the manager's desk is open in the middle of a day: it saves through `flow.save`, which keeps the morning, and builders, fittings, lessons and sending staff home wait until after closing (or a day's wages could be dodged).
- Tim asked for good controls on phones and a full screen button; a mouse gets the game as before (`Touch.on()`). The full screen button is the page's own, placed over a Control in the group `fullscreen_slot`, because a browser only allows it from a real tap. A button meant to be struck twice running needs the meta `repeat`, or the second tap is eaten.
- After `export`, run `node tools/seo.mjs` before committing: the export strips the page's seo block, and putting it back in a later commit lists that commit as a version of the game.
