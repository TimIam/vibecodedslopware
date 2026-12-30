# Stage two: the growing shop

Tim, after the first release: "add a gem cutting service desk that you can unlock the tools for with the
money you make from the shop, as well as other shop size and display upgrades, like 'supermarket
simulator'. After you get to a higher level you can hire employees, etc. Different cuts unlock when you
'learn them', and hire people that can cut and evaluate and appraise for you, and so on. Make it fun."

Stage one is live (`CONTRACT.md` describes it). This adds to it without rewriting it.
**All numbers and pure rules are in `data/business.gd`: read it first. Do not copy its numbers elsewhere.**
Saved state is in `core/game.gd` (`xp level tools learned rough stock expansion staff`).

## What the player gets

1. **Experience and levels** (1 to 5). Sales, right calls, cutting and lessons earn experience. Each level
   says what it opens (`Business.LEVEL_NEWS`).
2. **Stock you own, like a supermarket.** The counters hold real pieces (`Game.stock`). Buyers buy from
   them; a sold piece is gone. In the office the player restocks from the supplier at wholesale. An empty
   counter means a disappointed buyer. During the five lessons (days 1-5) Mr. Opal refills for free each
   morning.
3. **The cutting desk.** Buy it in the office at level 2, then more tools. **Cuts are learned** with a short
   lesson on glass (pay the lesson fee, pass the score). Then two things use the desk: customers order a
   cut for their own rough stone (a service fee by quality), and the player buys rough stones, cuts them in
   the office, and the finished piece goes into the counters (or to the trade if they are full).
4. **A bigger shop.** Two expansions (more counter places, more customers, a grander room) on top of the
   existing upgrades. Side cases still add four places.
5. **Staff.** Cashier, appraiser, cutter, each hired at a level, paid a daily wage, getting better with days
   worked or paid training, and switchable "off duty". They take over their kind of job, visibly, at their
   station; appraisers and cutters are not perfect.

## Files and owners (never edit another owner's file)

| Owner | Files |
| --- | --- |
| lead | `data/`, `core/`, `main.gd`, `ui/style.gd`, `export_presets.cfg`, `web/`, `STAGE2.md`, `../godot.mjs` |
| cutting | `cut/` (new) |
| office | `manage/` (new) |
| shop | `shop/`, `assets/`, `../build_assets.py` |
| flow | `flow/`, `tests/play.gd` |

`cut/cutting.gd`, `manage/office.gd` and the stage-two functions at the end of the "register, money" part of
`shop/shop.gd` exist as **stubs with the signatures to keep**. The owner replaces the insides. You may add
files in your own folder. Need something in a lead file? Say so in your report.

`main.gd` already builds `main.cutting` (covers the same area as the loupe view) and `main.office` (the whole
screen, above the handbook, below `main.top`).

## cut/cutting.gd (cutting owns)

`open(order)` with `{species, cut, practice, tools, title?}`; `close()`, `is_open()`, `cancel()`,
`auto_finish(score)`; signals `finished({score, quality, cut, species, practice})` and `cancelled`.

The fun part: a cartoon lapping wheel, a dop stick, a rough lump that turns into the jewel facet by facet.
`Business.CUTS[cut].facets` steps, each a short skill moment with one big control that works by tap or hold
with a finger or mouse (and the space bar): line the facet up, then grind to the right depth, with a sweet
spot `zone` wide (wider with better tools). Sparks, the spinning wheel, sounds through `Sfx`, a visible
score forming, and a short reveal of the finished stone with its quality before `finished`. 20 to 45 seconds
a stone; cabochon easy, brilliant demanding. A practice (`practice: true`) cuts glass and says whether the
lesson is passed (`Business.LESSON_PASS`). A back button calls `cancel()`. `inspect/gem_mesh.gd` has the cut
shapes (read only; cabochon needs your own dome). Drive the game logic from plain functions so a headless
test (`cut/test_cutting.gd`) can cut a whole stone and score it without a renderer; `dev_press()` /
`dev_release()` style hooks welcome.

## manage/office.gd (office owns)

`open(tab)`, `close()`, `is_open()`, `refresh()`; tabs `stock`, `shop`, `desk`, `staff` (remember the last
one). Signals: `closed`, `changed`, `lesson_requested(cut)`, `cut_requested(rough_index)`,
`upgrade_requested(id)`. The office changes `Game` itself for: restocking (one piece or "Restock all"),
selling off a piece, expansions, cutting tools, buying rough, hiring, training, on/off duty, letting go;
then `Game.save_game()`, `changed.emit()`, redraws. Two things it only asks for: a lesson (it takes no fee;
the flow charges when the lesson is passed or failed) and a cut of owned rough. Shop upgrades
(`Days.UPGRADES` in `flow/days.gd`, read only): emit `upgrade_requested(id)`; the flow buys and calls
`refresh()`. Show money, level and how far to the next level on every tab; say plainly why a button is off
("Level 3", "Till is short"). The stock tab should feel like shelves: a slot per place
(`Business.capacity(Game.upgrades, Game.expansion)`), filled or empty. Works at 430x850 and 1280x720.
New pieces: ids from `Game.piece_id()`, shape like `Business.cut_piece` / `Days.stock` entries
(`{id, kind, species, price, name}`); for restocking a fresh random piece may be made with `Days.stock`.
Headless test `manage/test_office.gd`.

## shop/shop.gd (shop owns)

- `set_stock(items)` now shows up to 24 pieces and copes with any number from 0.
- `set_expansion(level)` 1..3: more counter places each step and a visibly grander room (floor, walls,
  display cases); the customer path, cashier, register and camera views keep working.
- (Since moved: the cutting desk is a station of its own at the left-hand end of the counters, and with staff
  the player has a manager's desk. See `gem-dandy/CLAUDE.md`.)
- `set_cutting_desk(owned, tools)`: a cutting desk on the shop floor near the counter, on the cashier's side,
  in view from the counter view but hiding nothing; index gear and polishing lap visible when owned.
  `set_view("cutting")` looks at it. `set_desk_busy(bool)` spins the wheel with sparks. `desk_clicked`.
- `set_staff(list)`: the hired people in the golf style at their stations (cashier by the register,
  appraiser at a small bench with a lamp, cutter at the desk), never standing in the customer's or player's
  way; `staff_gesture(role, "work"|"nod"|"cheer"|"shrug")`, `staff_screen_position(role)`, `staff_clicked`.
- `spawn_customer`: unchanged.
- Extend `shop/test_shop.gd` for the new calls.

## flow/ (flow owns)

- **Stock**: the day's counters come from `Game.stock` (make a starter set with `Days.stock` when a shop has
  none). Buyers ask only for pieces that are there; sold ones leave `Game.stock`. None left: they leave
  disappointed (a poor review) with a hint to restock. Days 1-5 top the stock up each morning. Plants
  and the other upgrades keep working. Call `main.shop.set_expansion`, `set_cutting_desk`, `set_staff`
  whenever a day starts, Continue loads, or the office changes something.
- **Experience**: `Game.add_xp(Business.XP...)` for sales, right calls, cuts and lessons; on a level-up show
  it (toast plus `Business.LEVEL_NEWS`).
- **Office**: the day summary replaces its upgrade list with a big "Open the office" button (and keeps
  "Open day N"); the title's Continue path can reach it too. Hide the summary while the office is up, and
  bring it back on `closed`. Connect `upgrade_requested` to `buy_upgrade` then `main.office.refresh()`.
  Lessons: open `main.cutting` as practice; charge the lesson fee when the lesson starts, on a pass add the
  cut to `Game.learned`; a fail can be retried free for that fee already paid. Own rough: open the cutting
  desk; on finish make `Business.cut_piece`, into `Game.stock` if there is room, else sell at
  `Business.trade_price`; remove the rough. Cancel keeps the rough. Return to the office afterwards.
- **Cutting orders**: a new job type `cut` once the desk is owned and a cut is learned (at least one on a
  normal day, `Business.extra_customers` and upgrades still add customers): the customer brings a rough stone
  of some species and asks for a learned cut; the player goes to the desk (`set_view("cutting")`,
  `main.cutting.open`), then `Business.service_fee` (the percentage of the perfect fee), stars and experience by quality,
  costs stars, and the customer is upset. The player may decline politely. The first order after buying the
  desk walks through it with a pointer hint.
- **Staff**: a job whose role is on duty is handled by them without the player: the customer still walks in,
  the staff member works visibly with a short speech line, and the outcome (money, stars, what they called it,
  and the truth) shows as a toast or small card and in the day's log; appraisers use
  `Business.appraiser_call`, cutters `Business.cutter_score` and only learned cuts; seller offers follow the
  call they made and only if the till allows. It must be quick. At the end of a day pay `Business.wages`
  (show it in the summary) and count `days` for staff on duty. Skill comes from tips, not days (below).
- **Reviews and the rating** (`data/rating.gd`, Tim's design): every visit ends in a score, and
  `Game.reputation` (0..100, five stars) moves a twentieth of the way to it, so stars are kept up, never
  piled up. A quarter of the score is the skill of whoever served (you count as five stars); the rest is
  how it went: browsing helps, time left in line past a grace period hurts, and mistakes, chips, insults,
  empty counters and walking out hurt a lot. A better rating brings people in closer together and in greater
  number (`Rating.traffic`), so the lines grow until the hands in the shop cannot hold it. A normal shift
  has a third more customers than before (`Days.SHIFT`).
- **Skill and tips** (`data/business.gd`): a member keeps their tips, which fill the experience bar toward
  their next star (training can still be bought). Skill sets how long they take (cashier 4 s a piece and
  15 s of change at one star, 0.5 s and 3 s at five), how rightly an appraiser reads and how well a cutter
  cuts. When you serve at a staffed counter, its employee stands behind you and learns twice as much as the
  customer's tip would have taught.
- **Developer commands** (localhost only): add `xp:N`, `money:N` (dollars; all sums inside are cents), `office:<tab>`, `tool:<id>`, `learn:<cut>`,
  `customer:cut:<species>:<cut>`, `cut:<score 0..100>` (finish the open cutting desk), `hire:<role>`, and
  make `skip` handle every new step.
- **tests/play.gd**: keep all the old checks, add: restock and an empty counter, a lesson, a cutting order, an
  own-rough cut landing in stock, each staff role handling a job, wages, a level-up, an expansion, and that the
  old save without the new fields still loads.

## Rules for everyone

- **Tim is playing a game on this PC right now.** No windowed Godot, no screenshots, no Blender renders, no
  browsers, no recordings, no long loops. Godot only through
  `node gem-dandy/tools/godot.mjs <check|import|test|script>` (headless, low priority, one at a time). Blender
  only headless through `gem-dandy/tools/run.ps1`. Check there is at least 3 GB of memory free before a heavy
  step. Never stop a process you did not start. Do not commit; the lead does.
- UI sizes are logical pixels: an upright phone is 430 wide and about 850 tall; a desktop window 720 tall and
  at least 760 wide. Buttons at least 46 tall. Use `ui/style.gd`. Built-in font, Latin-1 only, no emoji,
  arrows or star characters (draw icons).
- Layout-only Controls use `mouse_filter = MOUSE_FILTER_IGNORE`. Wrapped labels report huge minimum heights
  before they know their width; `flow/fit_scroll.gd` is how cards here cope.
- `preload`, not `class_name`. Autoloads `Game`, `Sfx`. Everything made in code or from `assets/`; no
  downloads. The web build has no threads: keep it light.
- Cartoony and cheerful, plain words, British-American neutral spelling as the game already uses
  ("jewelry", "colour"). Make it fun: feedback for every action, small celebrations for level-ups, learned
  cuts and superb stones.

## The jeweler's bench

Buying a stone costs its price and nothing else happens to the money: the stone goes in `Game.safe`. It is
sold loose for `Gems.value` (from the result card, the bench or the bench's button in the office) or set.
At the bench: bend the old claws back (the setting melts into `Game.metal`), rub the stone clean, recut it on
the wheel if it is chipped (or set it as it is, worth less), choose a mount, then set it: tap when the rocking
stone is level, hold each claw over and let go as it meets the ring, and for a halo tap each small diamond into
its seat. Numbers are in `data/jewelry.gd`. A finished piece is stock with `set`, `percent`, `paid`, `truth`
and `carats`. It is named for what the stone really is, so a fake is sold as a fake.

The Bench station button shows only while something is in the safe (a phone's row has no room to spare);
the table itself can always be tapped from the desk, the cutting station or between customers. A tap on it
does nothing with a customer in hand at a counter.

## The prospector's bag

Tim's ask: "Every so often, a prospector that looks prospectory walks into your shop and gives you a bag of
rocks that is like a gamble on whether or not you're going to make any money off of it. But then you take the
rocks and polish them into gems and cut them."

Dusty (`People.PROSPECTOR`) calls at the cutting station, from day 7, once the desk is bought, a cut is
learned, the register holds twice the price of a bag and no rocks are left over; three to five days apart. He
is an extra visitor, not one of the day's customers: no rating, and no penalty for saying no or keeping him
waiting. No employee buys for the player. The bag is $240 for five rocks (`data/rocks.gd` has every number):

| Rock | Odds | A perfect cabochon of it |
|---|---|---|
| Just a rock | 30% | nothing, and a joke |
| Small | 35% | $35 |
| Good | 28% | $90 |
| Huge | 7% | $260 |

A harder cut is worth more (step 1.2, oval 1.3, cushion 1.4, brilliant 1.6 times the cabochon). Polishing
(`rocks/screen.gd`: rub it, or hold the button) shows what it is; a gem goes to the same wheel as any stone,
and is worth the cut's percentage of a perfect one. A hired cutter can be handed it. The cut stone goes in the
safe with its own `worth`, to sell loose or set like a bought one. The bag's tally is one cost against what its
stones are worth loose. `tests/balance.gd` `_prospecting` cuts 40,000 bags: an 85% cutter about breaks even
on cabochons ($237), is ahead on step cuts ($285) and well ahead on brilliants ($379); a careless one only
gets the money back with brilliants. Rocks can be kept, and nothing about him is saved mid-day except as the
rest of the day is.

## Next, in the order to build it

1. Matched stones: two alike make earrings and three a set, worth much more than apart. More mounts.
2. Found patterns: a sketch in an estate lot or an old design a customer brings unlocks a recipe.
3. Commissions: "a matching pair by Friday", with a date on the day card. Weekly trends that shift which
   mounts and stones pay.
4. Scouting runs: send a hired person out for stones and man their station while they are gone.
5. Digging, as its own minigame: rarer stones deeper, rough that goes to the cutting wheel.
6. Estate auctions: a quick look through the loupe, bidding against rivals on stones that may be fakes.
7. Con artists whose fakes can fool the hired appraiser, so the player steps in or takes the loss.

Still asked for, and separate: staff visibly doing their jobs.

