extends RefCounted
## The growing shop: levels, the cutting desk, cuts to learn, stock, shop expansions and hired staff.
## Numbers and pure rules only (no nodes, no saving), so every part and every test can use it.
## Tune stage-two money here. See STAGE2.md.
##
## Use:  const Business = preload("res://data/business.gd")

const Gems = preload("res://data/gems.gd")
const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR    # money is in cents everywhere: a price here is written as dollars * D

# ---------------------------------------------------------------- shop level

## Experience needed for levels 1, 2, 3, 4, 5.
const LEVELS := [0, 150, 1200, 2400, 3800]
const XP := {"sale": 10, "right": 20, "cut": 25, "lesson": 15, "set": 10}
const LEVEL_NEWS := {
	2: "The cutting desk is for sale in the office.",
	3: "You can hire help, and widen the shop.",
	4: "A cutter is looking for work. The polishing lap can learn new tricks.",
	5: "The grand gallery is yours to build.",
}

static func level_for(xp: int) -> int:
	var level := 1
	for i in LEVELS.size():
		if xp >= LEVELS[i]:
			level = i + 1
	return level

## Experience the next level needs, or 0 at the top.
static func next_level_at(level: int) -> int:
	return LEVELS[level] if level < LEVELS.size() else 0

# ---------------------------------------------------------------- the cutting desk

## Bought in the office. "desk" opens the cutting desk; the others unlock harder cuts.
const TOOLS := {
	"desk":     {"name": "Cutting desk",  "price": 2300 * D, "level": 2, "text": "A lapping wheel and a dop stick. Rough stones become jewels."},
	"dops":     {"name": "Index gear",    "price": 600 * D, "level": 2, "text": "Turns the stone by exact steps: flat facets in neat rows."},
	"polisher": {"name": "Polishing lap", "price": 1800 * D, "level": 3, "text": "A mirror finish, and the fancy cuts that need it."},
}
const TOOL_ORDER := ["desk", "dops", "polisher"]

## facets: how many the player cuts. zone: size of the sweet spot (0..1 of the dial).
## value: how much the finished stone and the commission are worth.
const CUTS := {
	"cabochon":  {"name": "Cabochon",       "tool": "desk",     "level": 2, "lesson": 0,   "value": 1.0, "facets": 4,  "zone": 0.24, "text": "A smooth, rounded dome. Where every cutter starts."},
	"step":      {"name": "Step cut",       "tool": "dops",     "level": 2, "lesson": 200 * D, "value": 1.4,  "facets": 8,  "zone": 0.20, "text": "Long flat facets in steps. The emerald's favorite."},
	"oval":      {"name": "Oval",           "tool": "dops",     "level": 3, "lesson": 400 * D, "value": 1.6, "facets": 10, "zone": 0.18, "text": "Sparkle in a long shape."},
	"cushion":   {"name": "Cushion",        "tool": "polisher", "level": 3, "lesson": 600 * D, "value": 1.8,  "facets": 12, "zone": 0.17, "text": "A soft square, full of fire."},
	"brilliant": {"name": "Round brilliant", "tool": "polisher", "level": 4, "lesson": 900 * D, "value": 2.2, "facets": 16, "zone": 0.15, "text": "The hardest and the brightest."},
}
const CUT_ORDER := ["cabochon", "step", "oval", "cushion", "brilliant"]
## A lesson is passed on glass with at least this score.
const LESSON_PASS := 0.55

## Rough stones from the supplier. base: times the cut's value and PERFECT, what a perfect stone of it is worth.
const ROUGH := {
	"diamond":  {"price": 90 * D, "base": 110 * D},
	"ruby":     {"price": 75 * D, "base": 95 * D},
	"emerald":  {"price": 65 * D, "base": 85 * D},
	"sapphire": {"price": 55 * D, "base": 75 * D},
}
const ROUGH_LIMIT := 6
const ROUGH_PER_DAY := 3    # the supplier only has so much each day

## Lowest score for each quality, best last. A name, stars and experience only: money goes by the percentage.
## was: the percentage a piece from before percentages were kept is taken for (how it looks, never its price).
const QUALITY := [
	{"id": "chipped", "name": "Chipped", "at": 0.0,  "was": 30},
	{"id": "fair",    "name": "Fair",    "at": 0.45, "was": 60},
	{"id": "fine",    "name": "Fine",    "at": 0.68, "was": 80},
	{"id": "superb",  "name": "Superb",  "at": 0.86, "was": 96},
]
const PERFECT := 1.9
const SETTING := 30 * D    # what being set in gold adds to a stone

## By the percentage that is shown, so that 68% is always the same grade.
static func quality_for(score: float) -> Dictionary:
	var out: Dictionary = QUALITY[0]
	for q in QUALITY:
		if percent(score) >= roundi(q.at * 100.0):
			out = q
	return out

static func quality(id: String) -> Dictionary:
	for q in QUALITY:
		if q.id == id:
			return q
	return QUALITY[0]

## The nearest five dollars.
static func _fives(x: float) -> int:
	return Cents.whole(x, 5)

# The money of a cut stone. Tim: "make sure the percentage of the cut is directly proportional to the profit
# that you're making from cutting it." So: profit = percentage x the profit of a perfect cut, to the nearest
# whole dollar: cents would read as noise next to a percentage.
# No bands, steps, minimums or bonuses here.

## The cut as a whole percentage, the number the player is shown and paid by.
static func percent(score: float) -> int:
	return clampi(roundi(score * 100.0), 0, 100)

## What a perfectly cut piece sells for, set.
static func perfect_price(species: String, cut: String) -> int:
	return _fives(ROUGH[species].base * CUTS[cut].value * PERFECT) + SETTING

## What it brings in less what the rough cost.
static func perfect_profit(species: String, cut: String) -> int:
	return perfect_price(species, cut) - int(ROUGH[species].price)

static func cut_profit(species: String, cut: String, score: float) -> int:
	return Cents.whole(percent(score) * perfect_profit(species, cut) / 100.0)

## A customer's own rough costs the shop nothing: all of the fee is profit.
static func perfect_fee(cut: String) -> int:
	return _fives(30.0 * D + 40.0 * D * CUTS[cut].value * PERFECT)

static func service_fee(cut: String, score: float) -> int:
	return Cents.whole(percent(score) * perfect_fee(cut) / 100.0)

## Cuts that can be learned or used with these tools at this level.
static func cut_open(cut: String, tools: Array, level: int) -> bool:
	return level >= CUTS[cut].level and CUTS[cut].tool in tools and "desk" in tools

# ---------------------------------------------------------------- stock

## The piece of jewelry each cut is set into.
const SETTINGS := {"cabochon": "bracelet", "step": "ring", "oval": "necklace", "cushion": "earrings", "brilliant": "tiara"}

## A cut stone set as a piece for the counters: {id, kind, species, price, name, cut, quality, percent}.
static func cut_piece(species: String, cut: String, score: float, id: String) -> Dictionary:
	var kind: String = SETTINGS[cut]
	var grade := quality_for(score)
	return {"id": id, "kind": kind, "species": species, "cut": cut, "quality": grade.id, "percent": percent(score),
		"price": int(ROUGH[species].price) + cut_profit(species, cut, score),
		"name": "%s %s %s" % [grade.name, Gems.SPECIES[species].one, kind]}

## How spoiled a piece looks: 0 clean .. 1 ruined. A supplier's piece is always clean.
static func wear(piece: Dictionary) -> float:
	if piece.has("set"):    # a stone badly set looks knocked about (data/jewelry.gd), though less than a bad cut
		return wear_for(float(piece.get("percent", 100)) / 100.0) * 0.5
	if not piece.has("cut"):
		return 0.0
	return wear_for(float(piece.get("percent", quality(piece.get("quality", "superb")).was)) / 100.0)

static func wear_for(score: float) -> float:
	return clampf((0.9 - score) / 0.65, 0.0, 1.0)

## The piece's name as it reads in the middle of a sentence: "your superb emerald bracelet". A cut
## stone's quality is a plain word; a supplier's "Dewdrop" is the piece's own name and keeps its capital.
static func spoken(piece: Dictionary) -> String:
	var name: String = piece.name
	return name.left(1).to_lower() + name.substr(1) if piece.has("quality") else name

## What it costs to replace a piece: the supplier deals in five dollars.
static func wholesale(piece: Dictionary) -> int:
	return maxi(5 * D, _fives(float(piece.price) * 0.5))

const TRADE := 0.55    # what the trade pays for a perfectly cut piece, of its price in the counters

## How far ahead of the rough's cost a perfect cut sold to the trade is. Never a loss.
static func trade_profit(species: String, cut: String) -> int:
	return maxi(0, Cents.whole(perfect_price(species, cut) * TRADE) - int(ROUGH[species].price))

## What the trade pays for a piece: when the counters are full a new piece goes to them, and the office can
## sell one off. A stone cut here follows the same rule as in the counters (Tim: profit directly
## proportional to the cut): the rough back, and the percentage of a perfect cut's profit at the trade.
static func trade_price(piece: Dictionary) -> int:
	if piece.has("set"):    # made at the bench: the stone's worth, and half of what setting it added
		var loose := int(piece.get("loose", Gems.value(piece.truth, float(piece.carats))))
		return loose + Cents.whole(maxi(0, int(piece.price) - loose) * 0.5)
	if not (piece.has("cut") and piece.has("percent")):    # from before the percentage was kept
		return Cents.whole(float(piece.price) * TRADE)
	return int(ROUGH[piece.species].price) + Cents.whole(int(piece.percent) * trade_profit(piece.species, piece.cut) / 100.0)

# ---------------------------------------------------------------- the shop floor

const EXPANSIONS := [
	{"id": 1, "name": "Corner shop",   "price": 0,    "level": 1, "text": "Three counters and a bell on the door."},
	{"id": 2, "name": "Wider floor",   "price": 1800 * D, "level": 3, "text": "Six more places for stock and one more customer a day."},
	{"id": 3, "name": "Grand gallery", "price": 4000 * D, "level": 5, "text": "Six more again, one more customer, and marble underfoot."},
]

## How many pieces the counters hold.
static func capacity(upgrades: Array, expansion: int) -> int:
	return 8 + (4 if "sidecases" in upgrades else 0) + 6 * (expansion - 1)

static func extra_customers(expansion: int) -> int:
	return expansion - 1

# ---------------------------------------------------------------- staff

const ROLES := {
	"cashier":   {"name": "Cashier",   "hire": 200 * D, "wage": 35 * D, "level": 3, "needs": "",     "text": "Rings up the buyers, so you can stay at the loupe."},
	"appraiser": {"name": "Appraiser", "hire": 400 * D, "wage": 55 * D, "level": 3, "needs": "",     "text": "Reads stones for sellers and appraisals. Gets better with practice, and still slips."},
	"cutter":    {"name": "Cutter",    "hire": 500 * D, "wage": 60 * D, "level": 4, "needs": "desk", "text": "Takes cutting orders, using the cuts you have learned."},
}
const ROLE_ORDER := ["cashier", "appraiser", "cutter"]
const STAFF_NAMES := {"cashier": ["Pip", "Tilly"], "appraiser": ["Marla", "Otto"], "cutter": ["Bea", "Gus"]}
const MAX_SKILL := 5

# Skill is earned from tips. Tim: "Employee tips are kept by the employee, and go toward increasing their
# skill level, shown as an experience bar." A member's xp is the tips toward their next star.
const XP_STEPS := [120 * D, 240 * D, 400 * D, 600 * D]    # a cashier's: one star to two, ... four to five
const XP_PACE := {"cashier": 1.0, "appraiser": 0.45, "cutter": 0.35}   # who sees fewer people needs less
const WATCHING := 2    # Tim: stood behind you while you do their job, they learn twice as fast

## The tips still needed for a member's next star, or 0 at the top.
static func xp_step(role: String, skill: int) -> int:
	if skill >= MAX_SKILL:
		return 0
	return Cents.whole(XP_STEPS[clampi(skill, 1, MAX_SKILL - 1) - 1] * XP_PACE[role], 5)

## What a customer with this score (0..100) tips whoever served them, on a sale of `total`.
static func tip(role: String, total: int, score: float) -> int:
	var full: float = {"cashier": maxf(2.0 * D, total * 0.07), "appraiser": 10.0 * D, "cutter": 14.0 * D}[role]
	return Cents.whole(full * clampf(score, 0.0, 100.0) / 100.0)

## Adds tips to a member's bar. Returns how many stars that earned them.
static func learn(member: Dictionary, amount: int) -> int:
	var gained := 0
	var xp: int = int(member.get("xp", 0)) + amount
	while int(member.skill) < MAX_SKILL and xp >= xp_step(member.role, int(member.skill)):
		xp -= xp_step(member.role, int(member.skill))
		member.skill = int(member.skill) + 1
		gained += 1
	member.xp = 0 if int(member.skill) >= MAX_SKILL else xp
	return gained

static func train_cost(skill: int) -> int:
	return 300 * D * skill

# How long each takes over a job, from one star to five. Tim gave the register's: 4 seconds a piece and 15
# to work out change at one star, half a second and 3 at five.
static func _pace(skill: int, slow: float, quick: float) -> float:
	return lerpf(slow, quick, (clampi(skill, 1, MAX_SKILL) - 1) / float(MAX_SKILL - 1))

static func scan_seconds(skill: int) -> float:
	return _pace(skill, 4.0, 0.5)

static func pay_seconds(skill: int, method: String) -> float:
	return _pace(skill, 8.0, 2.0) if method == "card" else _pace(skill, 15.0, 3.0)

static func inspect_seconds(skill: int) -> float:
	return _pace(skill, 16.0, 5.0)

static func cut_seconds(skill: int) -> float:
	return _pace(skill, 14.0, 7.0)

## {role, name, skill, xp, days, on}. "on" false: they take the day off, unpaid.
static func new_member(role: String, rng: RandomNumberGenerator) -> Dictionary:
	var names: Array = STAFF_NAMES[role]
	return {"role": role, "name": names[rng.randi() % names.size()], "skill": 1, "xp": 0, "days": 0, "on": true}

## The member in this role who is working today, or {}.
static func on_duty(staff: Array, role: String) -> Dictionary:
	for m in staff:
		if m.role == role and m.get("on", true):
			return m
	return {}

## What the staff have earned and not yet had: payday pays it.
static func owed(staff: Array) -> int:
	var total := 0
	for m in staff:
		total += int(m.get("pay", 0))
	return total

static func wages(staff: Array) -> int:
	var total := 0
	for m in staff:
		if m.get("on", true):
			total += int(ROLES[m.role].wage)
	return total

## How often an appraiser of this skill reads a stone rightly: 72% to 96%.
static func accuracy(skill: int) -> float:
	return 0.66 + 0.06 * clampi(skill, 1, MAX_SKILL)

## The share of an appraiser's mistakes that go low.
const CAUTION := 0.8

## The call an appraiser makes on a stone from Gems.make_stone.
static func appraiser_call(member: Dictionary, stone: Dictionary, rng: RandomNumberGenerator) -> String:
	var skill: int = clampi(int(member.skill), 1, MAX_SKILL)
	if stone.answer == "lab":
		# Knowing when to ask a laboratory is the last thing they learn.
		if rng.randf() < 0.2 * skill:
			return "lab"
	elif rng.randf() < accuracy(skill):
		return stone.answer
	var wrong := []
	var low := []    # calls that make the stone out to be worth less than it is
	for kind in Gems.ANSWERS[stone.species]:
		if kind != stone.answer and kind != "lab":
			wrong.append(kind)
			if Gems.KINDS[kind].per_carat < Gems.KINDS[stone.truth].per_carat:
				low.append(kind)
	# A doubtful appraiser mostly errs on the cautious side: the seller walks off, the till is safe.
	if not low.is_empty() and rng.randf() < CAUTION:
		wrong = low
	return wrong[rng.randi() % wrong.size()]

## How well a cutter of this skill cuts (0..1, as the cutting desk scores). Even a beginner usually cuts
## fair and only now and then chips (about one job in seventeen): a bad day costs less than a good one gains.
static func cutter_score(member: Dictionary, rng: RandomNumberGenerator) -> float:
	var skill: int = clampi(int(member.skill), 1, MAX_SKILL)
	return clampf(0.40 + 0.11 * skill + rng.randf_range(-0.07, 0.1), 0.0, 1.0)
