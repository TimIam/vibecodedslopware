extends RefCounted
## Bartering for a customer's stone: one object is one haggle. Pure rules (no nodes, no saving, no
## autoloads), so the card, a hired appraiser and the tests all play the same game. Tune it here.
##
##   const Barter = preload("res://barter/rules.gd")
##   var h = Barter.new(resale, true_value, "proud", rng, {"till": money, "shop_stars": 2.0})
##
## Money is in cents like everywhere else, but people haggle in whole dollars: every offer and price here is one.
##
## What keeps the answer secret: the customer's hope, floor, face and counter-offers are all built from
## `resale`, what the stone sells for UNDER THE PLAYER'S CALL. `true_value` is read in one place only,
## _agree(), after a price is settled: a customer whose stone is worth more than you made out has second
## thoughts and keeps it. Nothing the player can see before that moment depends on the truth. A call that
## puts the stone too high costs by itself: the player pays by their own figure and it sells for less.

const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR

## share: what they hope for, as a part of the resale (+/- spread).  floor: the lowest they will take, and
## insult: below this an offer is an insult, both as parts of the hope.  pad: how far over the hope their
## first counter-offer asks.  patience: offers they will hear.  fuzz: how much the face can mislead, as a
## part of the resale.  storms: one insult and they leave.
const TEMPERS := {
	"easy":   {"name": "Easygoing", "share": 0.58, "spread": 0.10, "floor": 0.88, "insult": 0.62, "pad": 0.09,
		"patience": 3, "fuzz": 0.03, "storms": false},
	"hurry":  {"name": "In a hurry", "share": 0.58, "spread": 0.13, "floor": 0.93, "insult": 0.68, "pad": 0.07,
		"patience": 2, "fuzz": 0.04, "storms": false},
	"proud":  {"name": "Proud", "share": 0.66, "spread": 0.08, "floor": 0.94, "insult": 0.77, "pad": 0.08,
		"patience": 2, "fuzz": 0.05, "storms": true},
	"shrewd": {"name": "Shrewd", "share": 0.62, "spread": 0.10, "floor": 0.84, "insult": 0.60, "pad": 0.17,
		"patience": 3, "fuzz": 0.08, "storms": false},
}
## The town's regulars keep their manners from visit to visit (flow/people.gd).
const REGULARS := {"Brindle": "easy", "Grunna": "shrewd", "Pip": "hurry", "Thessaly": "proud", "Dunnet": "easy",
	"Nobody": "shrewd", "Rowan": "hurry", "Percival": "easy", "Loam": "easy", "Ise": "proud", "Tansy": "hurry",
	"Dolly": "easy", "Bristle": "shrewd", "Brisk": "proud", "Mr. Human": "easy", "Sprocket": "shrewd"}

## Reputation points (20 = one star), as flow/days.gd counts them.
const STARS := {"generous": 3, "fair": 1, "hard": 0, "squeezed": -3, "insult": -10, "backwards": -1, "walk": -2}
const AGAIN := -4          # a second insult to the same face, in place of STARS.insult
const GRUDGE := 3          # each earlier insult still talked about makes the next cost this much more,
const GRUDGE_MOST := 4     # up to this many of them
const TALK := 3            # an insult is talked about for this many days' worth (one wears off a night)
const GENTLE := {"insult": -5, "walk": -1}    # in the lessons, while the player is finding out
const GENEROUS := 1.08     # price / hope from which a price delights,
const FAIR := 0.98         # is fair,
const HARD := 0.90         # is accepted with a sigh; below it they feel squeezed
const MID_STARS := 2.5     # a shop of this rating changes nothing,
const SWAY := 0.04         # and each star above or below lowers or raises what people hope for by this
const KEEPSAKE := 0.12     # someone who only came for an appraisal wants this much more of the resale
const STIFFEN := 0.35      # a cheeky offer moves their floor this far towards their hope
const LEAST_RESALE := 10 * D   # under this there is nothing to haggle over
const LEAST_TILL := 0.45   # with less than this part of the resale in the till, no fair offer is possible

const MOOD_WORDS := ["Insulted!", "Not happy", "Thinking it over", "Pleased", "Delighted"]

const LINES := {
	"open": {"easy": ["Oh, you'd like it? Make me an offer."], "hurry": ["Buying? Quick, what'll you give me?"],
		"proud": ["Very well. Name a price. A decent one."], "shrewd": ["So. What's it worth to you?"]},
	"keepsake": ["I only came for a look... but what would you give?", "Sell it? Hmm. Tempt me."],
	"more": ["I was hoping for more. {price}?", "Could you stretch to {price}?", "Make it {price} and it's yours."],
	"rude": ["How cheeky! {price}, and be serious.", "Are you joking? {price}."],
	"generous": ["Oh my! That's very kind. Deal!", "More than I dreamed. Deal!"],
	"fair": ["That's fair. Deal!", "Done and done."],
	"hard": ["Hmm. All right, deal.", "I suppose that will do."],
	"squeezed": ["You drive a hard bargain... fine.", "That's mean. But I need the money."],
	"insulted": ["How rude! Good day to you.", "Insulting. I'm off."],
	"patience": ["No, I'll keep it. Another time.", "We're getting nowhere. Bye."],
	"second_thoughts": ["Hold on. I had a second opinion: it's worth more than that. I'm keeping it."],
	"declined": ["Oh. Never mind, then."],
}

var resale: int            # what it sells for by the player's call
var temper := "easy"
var patience := 3
var offers_left := 3
var asking := 0            # their counter-offer on the table, 0 before the first
var last_offer := 0
var insults := 0
var stars := 0             # reputation this haggle has moved, so far
var over := false
var paid := 0              # the price shaken on, 0 if there was no deal
var step := 10 * D             # what one press of minus or plus moves
var low := 10 * D              # the smallest and largest offer that can be made
var high := 10 * D
var reluctant := false     # came for an appraisal, not to sell
var grudge := 0            # insults from earlier days that people still talk about
var gentle := false        # a lesson: an insult costs less
var result := {}           # the last answer

# Hidden from the player. Built from `resale` alone.
var hope := 0.0
var floor_price := 0.0
var insult_below := 0.0
var _face_hope := 0.0      # the hope as their face gives it away: near, not exact
var _true_value := 0       # see the top: _agree() only
var _rng: RandomNumberGenerator

## extra: till (the most that can be paid), shop_stars (0..5), reluctant, grudge, gentle.
func _init(resale_value: int, true_value: int, temperament: String, rng: RandomNumberGenerator, extra := {}) -> void:
	resale = maxi(resale_value, LEAST_RESALE)
	_true_value = true_value
	temper = temperament if TEMPERS.has(temperament) else "easy"
	_rng = rng if rng != null else RandomNumberGenerator.new()
	reluctant = bool(extra.get("reluctant", false))
	grudge = int(extra.get("grudge", 0))
	gentle = bool(extra.get("gentle", false))
	var t: Dictionary = TEMPERS[temper]
	step = step_for(resale)
	low = step
	@warning_ignore("integer_division")
	high = maxi(low, mini(resale, int(extra.get("till", resale))) / step * step)
	var share: float = t.share + _rng.randf_range(-t.spread, t.spread) + (KEEPSAKE if reluctant else 0.0)
	share *= 1.0 - SWAY * (clampf(float(extra.get("shop_stars", MID_STARS)), 0.0, 5.0) - MID_STARS)
	hope = resale * clampf(share, 0.40, 0.86)
	floor_price = hope * t.floor
	insult_below = minf(hope * t.insult, high)   # offering all the till holds is never rude
	_face_hope = hope + _rng.randf_range(-t.fuzz, t.fuzz) * resale
	patience = t.patience
	offers_left = patience

## Whether a haggle can open at all: something worth having, and a till that can make a decent offer.
static func can_open(resale_value: int, till: int) -> bool:
	return resale_value >= LEAST_RESALE and till >= resale_value * LEAST_TILL

static func temper_of(name: String) -> String:
	return REGULARS.get(name, "easy")

static func step_for(resale_value: int) -> int:
	for s in [1, 5, 10, 20, 50, 100, 200, 500]:
		if resale_value <= s * D * 80:
			return s * D
	return 1000 * D

func opening_line() -> String:
	return _pick(LINES.keepsake if reluctant else LINES.open[temper])

## The face they would pull at this price: 0 insulted, 1 unhappy, 2 thinking, 3 pleased, 4 delighted.
## A hint, not a promise: how far it can mislead depends on the temperament.
func mood(price: int) -> int:
	var t: Dictionary = TEMPERS[temper]
	var around := minf(_face_hope, asking) if asking > 0 else _face_hope
	var face := 0
	for mark in [around * t.insult, around * t.floor, around * FAIR, around * GENEROUS]:
		if price >= mark:
			face += 1
	if asking > 0 and price >= asking:    # their own price: they cannot be sorry to get it
		face = maxi(face, 3)
	return mini(face, 1) if price < last_offer else face

## The lowest offer at which the face is at least this good (the highest possible if none is).
func lowest_for(face: int) -> int:
	var price := low
	while price < high and mood(price) < face:
		price += step
	return price

## Puts an offer to them. {outcome: "deal"|"more"|"walk", price, asking, stars, tier, reason, rude, line}
func send(price: int) -> Dictionary:
	if over:
		return result
	price = clampi(price, low, high)
	var backwards := price < last_offer
	var rude := price < insult_below
	last_offer = price
	offers_left -= 1
	if price >= floor_price:
		return _agree(price, false)
	if rude:
		insults += 1
		stars += insult_cost()
		if TEMPERS[temper].storms or insults >= 2:
			return _walk("insulted")
	elif backwards:
		stars += STARS.backwards
	if offers_left <= 0:
		return _walk("insulted" if insults > 0 else "patience")
	if price < floor_price * 0.9:
		floor_price = lerpf(floor_price, hope, STIFFEN)
	# First they ask high; after that they meet you part of the way.
	var want: float = hope * (1.0 + TEMPERS[temper].pad) if asking == 0 else (asking + maxf(floor_price, price)) * 0.5
	@warning_ignore("integer_division")
	asking = mini(ceili(maxf(want, floor_price) / step) * step, resale / step * step)
	result = {"outcome": "more", "price": price, "asking": asking, "stars": stars, "tier": "", "reason": "",
		"rude": rude, "line": _pick(LINES.rude if rude else LINES.more).replace("{price}", Cents.words(asking))}
	return result

## Whether their counter-offer can be paid as it stands.
func can_take() -> bool:
	return not over and asking > 0 and asking <= high

## Pays what they asked.
func take_theirs() -> Dictionary:
	return _agree(asking, true) if can_take() else result

## Walks away from the table.
func decline() -> Dictionary:
	return result if over else _walk("declined")

## A hired appraiser's haggle, played to the end: they open about where the face starts to warm (less
## surely the newer they are), then pay a sensible counter-offer or try once more.
static func staff_haggle(h: RefCounted, skill: int, rng: RandomNumberGenerator) -> Dictionary:
	var unsure: float = (5 - clampi(skill, 1, 5)) * 0.025 * h.resale
	var price: int = h.lowest_for(3) + Cents.whole(rng.randf_range(-1.0, 1.0) * unsure)
	var got: Dictionary = h.send(price)
	while not h.over:
		if h.can_take() and h.asking <= h.resale * 0.75:
			got = h.take_theirs()
		else:
			var next: int = maxi(h.last_offer + h.step, h.lowest_for(3))
			got = h.send(next) if next <= h.high and next <= h.resale * 0.75 else h.decline()
	return got

## A haggle the player began and walked away from, seen through by the appraiser: never less than has
## already been offered, and never the last offer that could end in a walk-out, so leaving costs no star
## the player had not already lost.
static func staff_finish(h: RefCounted, skill: int, rng: RandomNumberGenerator) -> Dictionary:
	if h.over:
		return h.result
	if h.last_offer == 0:    # nothing said yet: theirs from the start
		return staff_haggle(h, skill, rng)
	while not h.over:
		if h.can_take() and h.asking <= h.resale * 0.75:
			return h.take_theirs()
		var next: int = maxi(h.last_offer + h.step, h.lowest_for(3))
		if h.offers_left <= 1 or next > h.high or next > h.resale * 0.75:
			return h.decline()
		h.send(next)
	return h.result

## How many insults are still being talked about, from the days of talk left (Game.sour).
static func talk(sour: int) -> int:
	return mini(GRUDGE_MOST, ceili(sour / float(TALK)))

## What the latest insult takes off the rating.
func insult_cost() -> int:
	if gentle:
		return GENTLE.insult
	return AGAIN if insults > 1 else STARS.insult - GRUDGE * clampi(grudge, 0, GRUDGE_MOST)

# ---------------------------------------------------------------- inside

## The only place the truth is looked at: a price is settled, do they hand the stone over?
func _agree(price: int, theirs: bool) -> Dictionary:
	if _true_value > resale:
		return _walk("second_thoughts")
	var tier := "fair"    # paying what they asked is what they expected
	if not theirs:
		var ratio := price / hope
		tier = "generous" if ratio >= GENEROUS else "fair" if ratio >= FAIR else "hard" if ratio >= HARD else "squeezed"
	stars += STARS[tier]
	over = true
	paid = price
	result = {"outcome": "deal", "price": price, "asking": asking, "stars": stars, "tier": tier, "reason": "",
		"rude": false, "line": _pick(LINES[tier])}
	return result

func _walk(reason: String) -> Dictionary:
	# Someone who never meant to sell loses no patience worth a star.
	if reason == "insulted" or (reason == "patience" and not reluctant):
		stars += GENTLE.walk if gentle else STARS.walk
	over = true
	result = {"outcome": "walk", "price": 0, "asking": asking, "stars": stars, "tier": "", "reason": reason,
		"rude": reason == "insulted", "line": _pick(LINES[reason])}
	return result

func _pick(list: Array) -> String:
	return list[_rng.randi() % list.size()]
