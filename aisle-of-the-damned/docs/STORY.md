# Aisle of the Damned: story

The data for everything here lives in [`js/story.js`](../js/story.js) and is checked by
`node aisle-of-the-damned/tools/story-check.mjs`. This file is the prose. Ids in `code` are the
ones in story.js; monster and zone ids belong to `js/world.js` and are listed in
`EXTERNAL_IDS` so they can be mapped.

Tone: retail and grocery jokes on the surface, and underneath it a sincere story about
keeping a place open for the people who need it. The jokes are on the shop, never on the
people in it.

---

## The world

### The Long Counter

The continent is called **the Long Counter**, because from the top of the Cogspire it looks
like one: a long, flat stretch of land with five regions laid along it like goods on a
belt. At the middle, where all five regions meet, is the **Middling Wood**, and in a
clearing in the Middling Wood are two rocks.

| Race | Region | Starting town | Their Proprietor |
|---|---|---|---|
| Hearthfolk | The Breadbasket Vale | Crumbton | **Mother Tally**: the scale, the bread, fair weight |
| Mosskin | Sporewood | The Mulch Halls | **Old Returns**: rot and renewal; everything given comes back |
| Brassborn | The Cogspire Mountains | Gearhold | **The Gearwright**: the stockroom; everything counted, everything in its place |
| Tusklings | The Rootlands Steppe | Snoutfall | **Haggla of the Open Hand**: barter, the hunt, a deal both sides walk away from |
| Glimmerfae | The Lanternmere Isles | Wickhaven | **The Lamplighter**: opening hours, window light, welcome |

**Brindlemarket**, the hub town (DESIGN.md), sits on the edge of the Middling Wood, a short
walk from the two rocks. Every player's shop is there or in the market districts that
grew around it.

### The Proprietors and the Great Ledger

Every race tells the same creation story in its own words. The world was a shop. Five
**Proprietors** opened it: Mother Tally weighed out the land, the Gearwright stocked it,
Haggla set the prices, Old Returns promised that whatever was given would come back, and
the Lamplighter rang the bell over the door and said the first word: *welcome*.

Everything that exists is an entry in the **Great Ledger**, and the books have to balance.
Things that are made are entered, things that are used up are struck out, things that are
traded move from one column to another. A world whose books balance stays open.

Then, about ten thousand years ago, the Proprietors stepped out. Nobody knows why. They
hung a sign on the door, and it is still there: on a clear night you can see it in the
stars, a constellation every child can read:

> BACK IN 5 MINUTES

They did not come back.

### The one who stayed

One member of staff did not leave. **Nox, the Night Manager**, the sixth and least of the
divine staff, whose whole job was locking up at the end of the day. For ten thousand years
he has kept the lights on alone, balanced the books alone, and waited for five minutes to
be up.

Nox is the antagonist and he is not a villain. He is tired. The Ledger has been running a
loss for centuries: adventurers kill monsters and loot comes out of nowhere, goods pile up
in cellars, things get used and never returned. Where the books fail to balance, the
world thins out, and the thinning has a name everyone in retail knows: **Shrinkage**. Grey
things, the **Shrunken**, walk out of the gaps in the Ledger and carry stock away. Sacks of
flour empty overnight. Compost stops rotting and just vanishes. Lanterns go out.

Nox has decided that the kindest thing he can do is close the store properly, before it
falls apart: balance the books one last time by striking everything out. **Closing Time.**
He sends **Repossessors** to collect the world's most important entries first.

### The mortal villain

**Prosper Vane**, owner of **Vane Consolidated** ("Everything Under One Roof"), is the
other half of the problem. He has found out what Nox is planning and made him an offer:
when the store closes, somebody has to own the building. Vane is buying the world one lot
at a time so that when the lights go out, the deed is his. His surveyor, the miserable
and clipboard-bound **Mr. Plinth**, is the first person in this story to ask you to do
something you shouldn't.

### The two rocks

The two rocks in the Middling Wood are the oldest things in the world. The Proprietors
called them **the Keystone and the Counterweight**, the two pans of the scale they weighed
the world on. Everyone else calls them **Rock** and **Other Rock**.

The scale only stays level if something walks between the pans. The Proprietors never
assigned anyone to it. They didn't have to, because one shaggy, enormous, bad-tempered
forest beast had already decided it liked walking between those two rocks more than
anything else in the world.

That is **Grubb, Warden of Two Rocks**. It does not know it is keeping the world open. It
just likes its patrol. The brassborn Inventory Engine has counted its laps since the
beginning: four billion and some. Every lap is a tally mark in the Ledger that says *still
open*.

Grubb is the first boss every player meets, and it is the heart of the story.

---

## The main story (levels 1–25)

The main story runs in five acts. Each act ends in one of the five dungeons, and each
dungeon boss is one of Nox's or Vane's people, or someone the Shrink has hollowed out.
Quests pay gold and goods; XP comes from killing (no main quest gives more than 10% of a
level in XP).

| Act | Levels | Title | Dungeon (group of up to 6) | Boss |
|---|---|---|---|---|
| 1 | 1–5 | Opening Shift | The Root Cellar (5) | The Rotting Root King |
| 2 | 6–10 | Stocktake | The Fungal Deeps (10) | Mother Mycel |
| 3 | 11–15 | Shrinkage | The Bone Pantry (15) | The Lich of the Late Shift |
| 4 | 16–20 | Hostile Takeover | The Ember Warehouse (20) | The Forklift Wyrm |
| 5 | 21–25 | Closing Time | The Freezer Aisle (25) | Old Freezerburn |

### Act 1: Opening Shift (1–5)

Each race starts at home with a local mystery that turns out to be the same mystery: things
are going missing. Each intro is levels 1–5, teaches killing, gathering and selling from a
stall, and ends with a grey Shrunken scavenger dragging stolen goods toward the Middling
Wood, and a reason to follow it.

#### Hearthfolk: *The Bread Shortage* (`intro_hearthfolk`)
Crumbton is a mill town in the Breadbasket Vale. **Miller Dunnet's** flour sacks fill by
day and are empty by morning. You clear weevil-rats from the mill (not the cause, but not
helping), fire the ovens for an emergency loaf, sell bread from a stall so the town eats
tonight, and finally catch the thin grey thing leaving with the sacks. **Constable Brisk**
is raising a posse: the sacks were dragged toward the Middling Wood, "where the monster
lives".

#### Mosskin: *Nothing Comes Back* (`intro_mosskin`)
In the Mulch Halls of Sporewood the compost has stopped rotting. **Elder Loam** is
frightened in a way only a mushroom elder can be: things aren't decaying, they're simply
going, and nothing returns to the soil. You lay unrotting husks to rest and sell spare
caps for seed money. **Pip the Spore-Runner** follows the bare ground the scavengers leave,
and it leads to the greenest place in the world: a mossy rock in the Middling Wood.

#### Brassborn: *Stocktake at Gearhold* (`intro_brassborn`)
The **Inventory Engine** under Gearhold counts every object in the world. It is off by
thousands a night. **Chief Counter Thessaly Brassjaw** sends you to clear tally gremlins out
of the gears and mine ledgerstone to recalibrate it. Once recalibrated, the Engine finds
the losses walking downhill, and **Apprentice Fennick** notices the only count in the world
that has never once been wrong: "Beast, one, Middling Wood, walking. Lap 4,112,880,013."

#### Tusklings: *The Hunt That Wasn't* (`intro_tuskling`)
On the Rootlands Steppe the herds are thinning, and not from hunting. **Matriarch Grunna
Ninetusk** sends young tusklings on the naming hunt: bring back a great pelt. You prove
yourself on bramble boars, learn to skin and trade the hides (Haggla wastes nothing), and
run down the grey things stealing carcasses. **Bristle, Hunt-Leader**, names your quarry:
the Great Shaggy of the Middling Wood, the biggest pelt alive.

#### Glimmerfae: *Lights Out* (`intro_glimmerfae`)
In Wickhaven the lanterns go out one by one each dusk, a little earlier every night, like a
shop closing up. **Wickwarden Ise** sends you to shoo the moths off the dying flames,
gather lamplight fern and sell lantern oil. A small grey hand is pinching out the lamps.
**Lumen**, a moth who decides to follow you for the rest of the game, flies only one way:
toward the one lantern the Lamplighter left lit, hanging over two rocks in the Middling
Wood.

#### All races: *Warden of Two Rocks* (`main_a1_two_rocks`), level 5

Everyone arrives at the same clearing. Whatever their race was told (a monster, a thief, a
pelt), what they find is a huge, shaggy beast walking from one rock to another, sniffing
it, and walking back. Over and over.

**Mr. Plinth** of Vane Consolidated is waiting with a clipboard. The clearing is the site of
a planned Vane superstore; the beast is "an obstacle". He's paying.

**The encounter** (open world, groups of 1–6, tuned for 3+ players at level 5):

- **Phase 1: The Patrol.** Grubb does not attack you. It walks its path between Rock and
  Other Rock at a steady pace and never leaves it. Stand in its path and it **swats** you
  aside (knockback, heavy damage); hit it and it grumbles and keeps walking. Its idle
  thoughts float above it in a bubble. A few of them players of *The Endgame is Me* will
  know: *NICE ROCK. OTHER ROCK. PATROL... STOP POKING.* The challenge is landing damage
  on something that won't stop for you while staying out of its way.
- At half health, **the Repossessors arrive**. Plinth was never paying for a dead beast;
  he was paying to get it out of the way of the people he works for. Grey figures in debt
  collectors' coats loop chains around Other Rock and start dragging it out of the
  clearing.
- **Phase 2: Other Rock.** Grubb stops walking for the first time in recorded history. Its
  thought bubble reads `OTHER ROCK?`. It turns on the Repossessors, and so do you. Grubb
  fights beside the players (it does a lot of damage and no longer swats you) until the
  Repossessors are dead and Other Rock is back in its dent.
- Grubb walks to Other Rock, sniffs it, and resumes its patrol. On the way back it steps
  around you. You get **A Pebble Grubb Stepped Around** (`qi_grubbs_regard`), which matters
  much later.

Grubb never dies. It cannot be killed in any phase or any version of this fight. It was
never the problem.

Plinth runs, and drops a **Repossession Notice** for "the item known as Other Rock", signed
**"N."** You take it to **Auntie Brindle**, the old woman who founded Brindlemarket. She
explains why the market was built here: the beast's path is the one road in the world that
has never moved. Then she gives you the keys to a corner stall.

#### *Under the Floorboards* (`main_a1_root_cellar`), level 5

Your first real day of business, then the first dungeon: something is hollowing out
Brindlemarket from below. **The Root Cellar**, with **the Rotting Root King**, a giant
turnip with nothing inside it but grey. The Shrink is under the market itself.

### Act 2: Stocktake (6–10)

**Beadle Quill** of the Guild of Counting explains the Great Ledger, and you go and look at
a Proprietor shrine for yourself. It plays a recorded message: *Back in five minutes.* You
look up. So does the sky.

You hunt **Shrunken clerks** on the trade roads, who "count" travelers until they're gone,
and salvage receipt scraps from what they leave, which Quill can read. (He also needs ink
that only a player alchemist sells, so your first buy from another player's shop is part of
the story.) The receipts point to the **Fungal Deeps**, Old Returns' desk, the place where
everything given away comes back. Nothing has come back in a year.

**Mother Mycel**, the Returns steward, has gone mad waiting at an empty desk. Released, she
gives you half a page of the Ledger, **the Returns Slip**: a list of everything the
Repossessors have taken, every entry signed "N."

### Act 3: Shrinkage (11–15)

The shortages turn the races against each other. In the **Shrinking Marches**, the
contested middle lands where all five regions border, everyone is fighting over what's left,
and Vane Consolidated is selling weapons to every side. On PvP servers this is where open
war begins, and the story says so: scarcity makes enemies.

You undercut Vane by selling food to your race's rivals at fair prices, then go into the
**Bone Pantry**, where **Osric, the Lich of the Late Shift**, still works. He was the First
Market's last clerk, and when the Proprietors left he stayed to help Nox close up. That was
ten thousand years ago. He never clocked out and he died at the till.

Beaten, his ghost tells you everything: the Proprietors left, Nox stayed, the books don't
balance, and the store is closing. He isn't angry about it. He's just very, very tired. You
take his timecard to Auntie Brindle so somebody finally clocks him out. (Osric's ghost stays
on in Brindlemarket as a friendly NPC. He works the night register at the Guild of
Counting, by choice this time.)

### Act 4: Hostile Takeover (16–20)

Prosper Vane comes to your shop in person and offers to buy it, generously. You say no. He
floods the market with cheap stock, so you band together with other players: outsell his
nearest branch for a week, and buy stock from three different players' shops so the money
stays on the street. His enforcers start seizing stalls and you stop them.

Then **Vane Consolidated Lot 1, the Ember Warehouse**, where his forklift has grown wings:
**the Forklift Wyrm**. In Vane's office you find the deed to the Two Rocks, made out to
Vane Consolidated, countersigned "N." Vane has a deal with the Night Manager. When the
lights go out, Vane owns the building.

### Act 5: Closing Time (21–25)

#### *Rock, and No Other Rock* (`grubb_other_rock`), levels 21–23

When you get back to the clearing, Other Rock is gone.

This is the quest the whole story has been building to. Grubb walks to the dent where Other
Rock used to be, sniffs it, and walks back. Then again. And again. It doesn't attack
anything. It doesn't know what else to do. Every lap that ends at nothing, the sky gets a
little darker, because no lap is complete and no tally is made. Players at every level see
it happen: the world gets dimmer as the act goes on.

You follow the drag marks north past frost auditors, gather moss from the dent so you'll
know the rock when you see it, and find Mr. Plinth, left behind by his employer and
freezing to death in the snow. He tells you where it went: Vane took it into the
**Walk-In**. "He wanted to own the balance."

#### *The Walk-In* (`main_a5_freezer_aisle`), level 25

The **Freezer Aisle** at the edge of the world, where things are "held for later". **Old
Freezerburn**, the oldest thing in cold storage, guards it. Past Freezerburn you find
Prosper Vane frozen solid, both arms around Other Rock. You pry it loose, and leave him a
blanket.

Then you carry Other Rock home, on your back. It is too big for a bag and it slows you down
(the quest item takes up your back and cuts your speed by 30%). The walk back from the edge
of the world to the Middling Wood is long and quiet and on purpose. When you set it down in
its dent, Grubb comes up to it, sniffs it, and leans its whole weight against it for a
moment. Then it turns around and walks to Rock, and the sky comes back on.

#### *The Spare Key* (`main_a5_spare_key`), level 25

At closing time a tired man in a long coat is sitting on Rock. It's **Nox**.

You don't fight him. He talks. He tells you he's been watching that beast for ten thousand
years, and it's the only one in the world who never asked him for anything. It never
wanted more stock or a better price. It just wanted its two rocks and the walk between them,
and it kept the world open the whole time without knowing.

He asks you to prove the store pays its way. You open your shop from dusk to closing and
sell fifty things. When you come back, he gives you **the Spare Key**.

"It stays open as long as somebody keeps trading. I'm going to sit here a while."

Grubb walks past. The thought bubble says `NICE ROCK`.

That's the end of the leveling story. The Spare Key unlocks the legendary chains and the
Closing Time season.

---

## Endgame: legendary questlines (level 25)

At level 25, with the Spare Key, Nox and the old NPCs of the story start offering
**commissions**: recover the fixtures of the First Market, the original store the
Proprietors opened. Each one is a legendary (orange) item.

Every chain is built from the same ingredients, so every part of the game feeds into it:

- **Overtime dungeons**: any of the five dungeons scaled to level 25 with an extra
  mechanic per boss. Every legendary dungeon step is Overtime.
- **World bosses** (level 25, open world, contested on PvP servers): the Repossessor Prime,
  the Overstock, Loss Prevention, the Queue, the Stampede Sale, the Grand Mildew.
- **Gathering**: herbalism, mining, skinning or salvaging, always enough that a
  gatherer could sell the surplus.
- **A craft order**: the legendary itself (or a key component) must be crafted by a
  **master crafter** of a named profession at a minimum quality (98, 99 or 100 on the
  94–101 scale). You can do it yourself if you have that primary profession; otherwise you
  hand the materials to a player who does and pay them. Some chains need two different
  professions. This is how crafters matter in the endgame: every legendary on the server
  passed through at least one player crafter's hands.
- **A shop step and a buying step**: sell goods in your own shop under some condition, and
  buy from another player's shop. Legendaries keep money moving between players.
- **A PvP step**, on PvP servers only. On PvE servers the same step is replaced by a PvE
  task of the same length (`pveAlt` in the data), so neither ruleset is locked out.

Items never bind (DESIGN.md), so a finished legendary can be sold or traded like anything
else. Equipped gear never drops on a PvP death.

### Class legendaries

| Class | Item | Slot | Craft orders |
|---|---|---|---|
| Bouncer | **The Velvet Rope** | off hand (shield) | weaponsmith 99 |
| Butcher | **The Final Cut** | main hand (2h cleaver) | weaponsmith 99 |
| Shift Lead | **Override, the Manager's Key** | main hand (1h key-mace) | jeweler 98, weaponsmith 99 |
| Shoplifter | **Five-Finger Discount** | main hand (dagger) | weaponsmith 99, alchemist 98 |
| Stocker | **Tagwell's Price Gun** | ranged | luthier 99 |
| Greeter | **The Door Chime of First Morning** | instrument | luthier 100 |
| Mender | **The Lost and Found** | off hand (relic) | jeweler 99, tailor 98 |
| Wrangler | **Corralbreaker** | main hand (2h pole) | leatherworker 99, weaponsmith 98 |
| Hexer | **Best Before** | main hand (staff) | alchemist 99, luthier 98 |
| Auditor | **The Great Ledger (Abridged)** | off hand (tome) | tailor 99 |

**The Velvet Rope** (Bouncer): *Nobody Gets Past.* The brass-posted rope that held the
queue on the world's Grand Opening. Nobody has ever got past it without being on the
list. *Guest List* (60 s cooldown): plant the rope across an 8 m line for 6 s; monsters
can't cross and the first to touch it is taunted. Against players: they can cross but are
snared 40% for 2 s (snare DR), 90 s cooldown.
Chain: Nox's story of the Grand Opening; Root Cellar Overtime for the thread; hold back
the Queue; salvage Proprietor's brass; weaponsmith commission (shields are theirs); buy velvet from a player
tailor; run your own door and sell 40 items; PvP: turn back players on the Two Rocks road;
Nox ties the knot.

**The Final Cut** (Butcher): *A Fair Slice.* Forged from the last edge of Mother Tally's
breadknife, which portioned the first loaf so everyone got a fair share. *Markdown*:
every 5th hit deals +30% damage and lowers armor 15% for 6 s. PvP: every 6th hit, 8%.
Chain: the blade's handle hangs over Auntie Brindle's stall; Forklift Wyrm Overtime; carve
through the Stampede Sale; mine ledgerstone; weaponsmith reforge; sell 60 goods at or
under fair price; buy sharpening oil from a player alchemist; PvP: win 20 fights in the
Marches.

**Override, the Manager's Key** (Shift Lead): *Manager on Duty.* The key that opened any
till in the First Market; Nox locked up with a spare and wants the original back.
*Override* (120 s): reset one ally's longest cooldown; auras +10% radius. PvP: 180 s, and it
cannot reset CC abilities or immunities.
Chain: Osric's Overtime shift for the tumbler; take the key ring off Loss Prevention;
salvage brass; jeweler and weaponsmith commissions; earn 5,000 gold in your shop with two
staff on; buy a uniform from a player shop for your newest hire; PvP: win 10 group fights
as party leader.

**Five-Finger Discount** (Shoplifter): *Nobody Remembers Buying It.* Every shopkeeper in
history has a gap on a shelf where this used to be. *Lift*: your stealth opener steals a
beneficial effect from the target. PvP: half duration (max 10 s), never immunities.
Chain: Auntie Brindle's empty shelf; the hilt from the Repossessor Prime; the blade from
Freezerburn Overtime; shrinkhide grip; weaponsmith rebuild and alchemist poison; *the
honest part*: buy back three underpriced items from a player's shop at asking price; sell
30 items with no guard on and catch shoplifters yourself; PvP: 15 kills opened from
stealth.

**Tagwell's Price Gun** (Stocker): *Price Check.* Ser Tagwell priced the whole First
Market in one shift with it; it was sold off at a Vane liquidation. *Tagged*: shots tag
for 10 s; your crate turret focuses tagged targets for +15%. PvP: +8%, no double
knockback.
Chain: retired Ser Tagwell; **find the barrel in a player's shop and pay their price** (if
no shop on the server lists it within 7 days, it drops from the Overstock instead); the
Overstock; Forklift Wyrm Overtime; counterweight granite; luthier rebuild; sell 50 items
all priced within 10% of fair; PvP: 15 tagged kills.

**The Door Chime of First Morning** (Greeter): *Welcome.* The bell over the door the
Lamplighter rang to open the world. *Welcome Back* (10 min): the first party member who
would die within 8 s of your song is left at 1 HP. PvP: 15 min, and not within 10 s of a
player's CC on that ally.
Chain: Wickwarden Ise has the cracked bell; greet the Queue; the clapper from Mother Mycel
Overtime; lamplight fern; **luthier at quality 100** (the hardest roll in the class
chains); 100 customers through your shop in one day; buy from four different players'
shops (every shop on your street) and say hello; PvP: keep your group alive through 10 won fights.

**The Lost and Found** (Mender): *Everything Comes Back.* Old Returns' own box. Whatever is
lost ends up in it and comes back. *Returns*: 15% of overhealing is stored (cap 20% of max
HP) and released on the lowest ally every 6 s. PvP: 8%.
Chain: Elder Loam and the humming box; cleanse the Grand Mildew; Bone Pantry Overtime with
no deaths; evergreen sprigs; jeweler and tailor commissions; run a returns desk (buy back
and resell 20 items); buy 10 healing potions from player shops for the next group; PvP: 10
resurrections on a contested field.

**Corralbreaker** (Wrangler): *Round Up.* The handle of the first cart corral; Haggla
rounded up the world's first runaway carts with it. Pet +15% health and one return per
fight at 40%. PvP: 25%, once per 3 min. Cosmetic: your pet can look like a tiny shaggy
beast that paces between two pebbles when idle.
Chain: Matriarch Grunna; turn the Stampede Sale; tame something in Root Cellar Overtime;
stampede hides; leatherworker and weaponsmith commissions; sell 30 goods; buy a saddle
blanket from a player shop; **walk one lap from Rock to Other Rock beside Grubb with your
pet** (Grubb allows it); PvP: 12 pet killing blows.

**Best Before** (Hexer): *Use By.* Old Returns' date stamp on a stick. Everything has a
date. *Expired*: when your damage-over-time effect runs out, it bursts for 30% of what it
dealt, 3 m around. PvP: 15%, single target.
Chain: Quill finds the stamp in the Ledger's margins; Mother Mycel Overtime; let the
Overstock's adds expire on it; dried fern; alchemist and luthier commissions; run a
clearance (40 goods at 50% off); buy the oldest listing on the server (over 7 days in a
player shop); PvP: 15 DoT kills.

**The Great Ledger (Abridged)** (Auditor): *The Discrepancy.* The pocket edition of the book
the world is written in. *Discrepancy*: interrupts lock the school 1 s longer; the hit that
breaks a mez deals +10%. PvP: +0.5 s; mez follows normal DR.
Chain: Quill's Returns Slip needs a spine; interrupt every closing announcement in Bone
Pantry Overtime; audit Loss Prevention; salvage receipts; tailor binds the tome; **a week
where your shop takes in more than it pays out**; find a player shop charging over 150% of
fair and buy from it anyway, noting it in the Ledger; PvP: 15 wins through mez and
interrupts.

### Cross-class legendaries

**The Register of First Sale** (shop fixture, `leg_register_first_sale`): *The First Sale.*
The till that rang up the world's first sale: a loaf, to a shaggy beast, for a pebble. It
has never been short. In your shop: an extra checkout lane that never queues more than 3,
needs no cashier, adds +0.25 store stars, and NPC customers at it tip 3% (capped at 300
gold a day).
Chain: Nox tells the story; Freezerburn Overtime for the frozen drawer; make Loss
Prevention stand down; counterweight granite; **armorsmith and jeweler**, both at 99; earn
25,000 gold in your shop; make the world's second first sale by buying any good from a
level 1–10 player's shop; PvP: 10 kills in sight of your own door; finally, pay Grubb your
pebble. It doesn't want it. Leave it by Rock anyway.

**The Bag of Holding On** (bag, `leg_bag_holding_on`): *Holding On.* Haggla's trade pack;
Haggla never lost a deal and never lost the bag. 27 slots, 7 protected instead of 6.
Chain: the strap from the Repossessor Prime; Mother Mycel Overtime; 30 shrinkhide;
leatherworker 99 and **tailor 100**; sell 100 goods you looted yourself; buy a bag from a
player tailor and give it to a new player; PvP: carry a full bag home through the Marches
five times without dying.

**Pocket Rock, Other Pocket Rock** (trinket, `leg_pocket_rocks`): *Two Pebbles.* Two
chips Grubb let you have, one off each rock. Wherever you set them down, there's a path
between them. *Walk the Path*: set two points in the open world and travel between them
(5 s channel, 30 min cooldown); standing near either point you regenerate 2% health a
second.
Chain (needs the Grubb questline too): **sit at the Two Rocks for one full day and night.
Grubb passes you 200 times. On lap 201 it stops and drops two chips at your feet.** Keep
them from the Repossessor Prime; free the moss Vane scraped off Other Rock in Freezerburn
Overtime; mine counterweight granite; a **jeweler at quality 100** drills and strings them
without cracking either; put a "Rock" and an "Other Rock" display at the two ends of your
shop and sell 50 items between them; buy a rock from another player's shop (any rock;
it's the gesture that counts); PvP: protect the clearing from 10 players who came to
bother Grubb.

### Keeping legendaries fair (PvP)

Legendaries should be exciting to earn without deciding PvP fights on their own. The rules,
in `LEGENDARY_RULES` and enforced by the combat code:

1. **Stat budget**: a legendary has at most 10% more stats than an epic of the same slot.
   The power is in the effect, not raw numbers.
2. **Every effect has a PvP value**, always weaker or slower against players (shown in the
   tooltip). Nothing a legendary does is stronger in PvP than PvE.
3. **CC from legendaries obeys diminishing returns** in its class's category with the
   usual 15 s immunity. No legendary adds a new CC category or lengthens a player-facing
   mez.
4. **One class legendary and one cross-class trinket** equipped at a time. The bag and the
   shop fixture aren't combat items.
5. **The Bag of Holding On**: the 7th protected slot holds only goods and materials (no
   gear, no legendaries), and it doesn't stack with any other protected-slot bonus.
   Killing its owner still pays: the NPC insurer pays the killer a 10% bounty on what would
   have been in that slot. So it softens a PvP death without making its owner a worthless
   target.
6. **Pocket Rock** can't be used to escape a fight: the channel breaks on damage, can't
   start within 10 s of player damage, and you can't set points inside dungeons or near
   world bosses.
7. **The Register** can't change what players pay; player purchases always use your posted
   price. The tip only comes from NPC customers and is capped per day.
8. The PvP step in each chain has a PvE alternative on PvE servers, and there's no
   PvP-only legendary.

---

## World events

| Event | When | What happens |
|---|---|---|
| **Inventory Night** | weekly, 2 hours | The Ledger is counted. Shrunken clerks spawn everywhere; kill them before they "count" travelers. A server-wide bar; if it fills, every shop gets +10% NPC foot traffic for a day. |
| **Bulk Buy Caravan** | twice a week | A Haggla caravan crosses the continent wanting one good in bulk. Players fill it from their shops at caravan prices. On PvP servers it can be ambushed, so escort it. |
| **Grubb's Long Lap** | monthly, 1 day | Grubb walks a lap so long it passes through every region. Players line the route, clear Shrink off the path ahead and leave goods by its rocks. Everyone who helped gets a cosmetic pebble. No PvP on the path. |
| **Repossession Day** | about every 10 days | Repossessors try to haul away a player district's fixtures. If the district holds, its shops get a free fixture upgrade for a week. |
| **World boss rotation** | one boss up every 3 hours | The six world bosses. On PvP servers the zone goes contested while one is up. |

---

## Closing Time (the seasonal endgame)

Every season (10 weeks) Nox gets tired again. The sign in the sky starts flashing:

> CLOSING IN 14 DAYS

The server has two weeks to prove the store is worth keeping open.

1. **Last Call** (days 1–7). The Ledger opens a server-wide balance. Every sale in a player
   shop, every Shrink kill and every masterwork crafted adds to it. As it falls behind,
   the lights dim zone by zone. Shopkeepers, crafters and fighters all count.
2. **The Final Announcement** (days 8–13). Repossessors pour out of every dungeon. Each
   region's city has to hold. On PvP servers the Marches become a free-for-all where
   kills feed the balance too. Overtime dungeons drop **Overtime Slips**, the event
   currency.
3. **Lock-Up** (day 14). Nox walks to the Two Rocks and turns the key. Many groups of 6
   fight him at once around the clearing. He isn't trying to win; he's trying to be talked
   out of it, and every closing announcement you interrupt is a reason to stay open.
   **Grubb keeps patrolling through the whole fight**, and blocking its path costs the
   server balance.

**If the server makes it**, the sign reads OPEN, the next season starts with +5% drop
rates, and everyone who took part gets a server title.

**If it doesn't**, the world doesn't end. Nox locks up for one night: shops can't trade
with NPCs for 24 hours, the sky goes dark, and Grubb walks its patrol by lantern light. The
next morning he lets everyone back in. "Five more minutes," he says.

Rewards (Overtime Slips): an "Open Late" sign for your shop, the Night Manager's coat
(cosmetic), epic trinkets, and one legendary chain step skip per season (never a craft
order or a PvP step, so crafters and fighters stay needed).

---

## The Mouth of Receiving (the siege endgame, level 25)

The data is in [`js/siege/story.js`](../js/siege/story.js), checked by `node --test aisle-of-the-damned/tools/siege-story.test.mjs`;
the rules of the place are in [SIEGE.md](SIEGE.md).

Every shop in the world is a branch of one first shop. The five Proprietors were its department heads and Nox locked up,
but somebody had opened it: **the Founder**. On the first night the Founder hung up an apron, said "back in five minutes",
and went downstairs to do the closing count. A day cannot end until its count is in. It never came in: it is always one
short. So by the shop's own books this is still the first day, and Nox has been waiting ten thousand years for a word that
could only come from down there.

**The portal** in the Middling Wood is the first shop's goods-in door. **Clerk Marrable** has the delivery book for it and is
ten thousand years behind. On the other side are four departments that were told to stay open until the manager came back:

| Zone | Department | Its lord, and what he or she keeps for the manager | Who sends you out |
|---|---|---|---|
| The Broiler Peaks | Hot Food | Lord Broiler: a plate under a lid | Sergeant Brisket, Ember Perrin |
| The Produce Reaches | Fruit and Vegetables | the Grand Greengrocer: everything fresh, nothing allowed to end | Captain Marrow, Old Pomfrey |
| The Best-Before Barrens | Write-offs | Baroness Bestbefore: a dinner nobody may clear away | Amity Grole, Private Dunmore |
| The Endless Freezer | Frozen | Count Coldcut: the first night itself, staff included | Captain Nettie Rime, Oskar |

The lords are not wicked. They were given an instruction and nobody took it back, which is why they return when a keep is
left alone. **The Understock** unlocks when the whole shop answers to one side, for the first time since that night.

**The Understock** is where all the Shrinkage went. It was never theft but a transfer: everything that fell out of the Ledger
was received below, so that it could be counted. **Night Porter Abel**, who came down for a box of till rolls, sends you on;
**Odile** at Lost Property takes the lanyards of the staff who went to look for the Founder and were filed. The Skylight is an
artificial noon, so nobody would notice how late it was. The Astral Aisle is the sky, brought in to be counted too. The Board
in Head Office was set up to decide when to disturb the Founder, and is near to a date for the first discussion.

**The end.** When the Founder falls you look at the sheet. Every nail, every star, "the beast, one". You write one line at the
bottom: *Founder, one.* It balances. The Founder asks who has been on the till all this time, and the answer is everybody.
The count begins again each day, because people will have bought things (which is why the fight can be repeated), but now it
comes out, and the light is off by ten.

Playing it: each zone has a line of six quests (scout, thin out, a champion, a roaming giant, take the keep, mend its gate) and a
second one of three. A hand in all four keeps opens *Four Signatures* and *Staff Only*, then Abel's eleven quests down to the
Founder and Odile's three. Six dailies pay lanyards; the warband one is for PvE servers. No quest asks for a keep's guards or its
lord, because there are none while the server holds it: standing at the flag of a keep your side holds counts as taking it, and
seeing off a warband counts as its repairs (`js/quests.js onSiege`).

---

## Notes for the other modules

- **world.js**: story.js expects the dungeon ids `dun_root_cellar`, `dun_fungal_deeps`,
  `dun_bone_pantry`, `dun_ember_warehouse`, `dun_freezer_aisle` with boss ids `boss_*`
  matching the blockout models, and the monster ids in `EXTERNAL_IDS.monsters`. The checker
  warns (doesn't fail) about any it can't find once world.js exists. The Two Rocks
  clearing belongs at the center of the map, with Brindlemarket beside it and the
  Shrinking Marches as the contested middle band.
- **items.js**: the base materials in `EXTERNAL_IDS.materials` (checked against its MATERIALS; the flavored `mat_*` story materials live in story.js and come from story-only gathering nodes), the reward tokens in
  `EXTERNAL_IDS.rewards`, and the 13 legendaries in `LEGENDARIES` (slots and classes match
  SHARED-IDS.md; the Register is a shop fixture and the Bag replaces the bag).
- **Grubb's AI** is simple and must stay that way: walk to Rock, sniff, walk to Other
  Rock, sniff, repeat. It never chases and never leaves the path. It only fights in
  phase 2 of `main_a1_two_rocks` and only against Repossessors.
- **Client wiring (js/quests.js, js/game.js)**: the client runs the race intro, every `main` line of
  Acts 1-5 and `grubb_other_rock` (Act 5 needs it). Wired step types: talk, kill, dungeon, deliver,
  world_boss, sell_in_shop (items, wildcards, and `gold` totals), buy_from_player (wildcards and
  `distinctSellers`), gather (story materials like `mat_receipt_scraps` turn up on each salvage, herb pick
  or ore node of the step's profession while the step is active) and pvp_kills (duel wins on PvP servers;
  on PvE servers the step's `pveAlt`). Story NPCs stand at `js/zone.js` STORY_SPOTS: Prosper Vane in
  Brindlemarket, Osric's ghost outside the Bone Pantry in the Wilted Orchard, Nox on Rock; those three only
  appear while a step needs them (or have a chain to offer), and Grubb is talked to where it walks. Ser
  Tagwell stands by the Brindlemarket smithy.
- **Chapters wait for their level**: a line starts when its prerequisites are done *and* the character has
  reached the line's first level (`quests.js storyRefresh`, the same rule the server's `accept_quest` has).
  Until then the quest log shows the next chapter as "Reach level N".
- **Legendary chains in the client**: at level 25 with the Spare Key, the giver of a chain's first step
  offers it (`storyOffers`: your class's chain and the three for everyone) and the player accepts it
  (`G.acceptStory`). Their steps run on the same events as the main story, plus:
  - `dungeon` with `mode: 'overtime'`: an **Overtime door** stands beside every dungeon entrance once you
    hold the Spare Key (`zone.js buildDungeon(..., { overtime })`: everything level 25, boss health by
    world.js's boss formula at that level, one extra mechanic per boss: it enrages, or calls for help, or
    stomps, whichever it does not already do). `noDeaths` means no group member died in the run.
  - `world_boss`: the six bosses are world.js `WORLD_BOSS_MONSTERS`, standing in their `WORLD_BOSS_ZONES`
    zone for level-25 characters, back three minutes after they fall.
  - `craft_order`: a **commission** in the crafting window (`G.craftOrder`). A master of that profession
    makes one attempt for 150 gold at items.js's quality odds for skill 500 on a level-25 recipe; the step
    is done when the roll meets `minQuality`. A character who has that profession at the level-25 recipe
    skill makes the attempts for free at their own odds.
  - `gather` of a story material: one or two turn up with each pick, ore node, skinning or salvage of that
    profession. Receipt scraps also come out of the Shrunken's grey lint, at any salvaging skill.
  - `kill` of Repossessors (the PvE side of three chains): level-25 Repossessors patrol the road by the
    Two Rocks while such a step is active.
  - `sell_in_shop`: `gold` and `count` as before; `customers` counts sales; `profitWeek` is 1,000 gold over
    the till's wages; `maxPricePct` and `priceWithinPct` are checked against the item's fair price.
    `noGuard`, `minStaff`, `returns` and `selfLooted` are flavour (the client has no guards, returns desk
    or provenance).
  - `buy_from_player`: `overFairPct` is checked (every neighbour prices one shelf for tourists);
    `fallbackBoss` lets the named world boss drop the item nobody lists (Tagwell's barrel); `listedDays`
    and `sellerMaxLevel` are flavour.
  Rewards: a gear legendary is minted by `items.js makeLegendary` (level 25, five stat lines, an epic's
  stat budget + 10%, its effect as text on the tooltip); the Register of First Sale makes your till work
  with nobody at it and the Bag of Holding On gives a seventh protected slot (client side; its 27 slots
  and the goods-only rule for the seventh are not built). The combat effects of the gear legendaries are
  not implemented yet.
- **Rewards are never lost to a full bag**: a finished line's items stay owed (`quests.owed`) until there
  is room; with a server character the server mints them and the client adopts its rows.
- `main_a2_stocktake` s5 (an alchemist item from another shop) works offline: every bot neighbour stocks
  alchemist bottles, tailored cloth and gear, and restocks.
