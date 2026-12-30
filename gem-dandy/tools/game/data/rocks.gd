extends RefCounted
## The prospector's bag of rocks: the gamble. Numbers and pure rules only (no nodes, no saving).
##
## Use:  const Rocks = preload("res://data/rocks.gd")
##
## A rock in hand (Game.rocks): {id, tier, species, carats, polished}. The tier is settled when the bag is
## bought and shown only when the rock is polished. A cut one leaves the bag for the safe, as a stone with a
## "worth" of its own (data/jewelry.gd), to sell loose or set like any other.

const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR    # money is in cents: a price here is written as dollars * D

const BAG_PRICE := 240 * D
const BAG_SIZE := 5
## He only comes round when you could pay twice over, so buying a bag never leaves you short.
const NEEDS := 2 * BAG_PRICE
const FIRST_DAY := 7
const GAP := [3, 5]        # days between one visit and the next

## odds: chances in a hundred. worth: what a perfect cabochon of it fetches loose. carats: how big.
## A bag averages about $278 of perfect cabochons: a good cutter about gets the price back with the easy
## cut and does better with a harder one; most bags lose a little and one with a big stone pays for several.
const TIERS := {
	"dud":   {"odds": 30, "worth": 0,       "carats": [0.0, 0.0]},
	"small": {"odds": 35, "worth": 35 * D,  "carats": [0.2, 0.4]},
	"good":  {"odds": 28, "worth": 90 * D,  "carats": [0.6, 1.0]},
	"great": {"odds": 7,  "worth": 260 * D, "carats": [1.4, 2.2]},
}
const TIER_ORDER := ["dud", "small", "good", "great"]
## How much more a harder cut of a rock is worth.
const CUT_WORTH := {"cabochon": 1.0, "step": 1.2, "oval": 1.3, "cushion": 1.4, "brilliant": 1.6}
const SPECIES := ["diamond", "ruby", "emerald", "sapphire"]
const TRUTH := {"diamond": "dia_natural", "ruby": "ruby_natural", "emerald": "em_natural", "sapphire": "sap_natural"}

const DUDS := [
	"It's a rock. A very committed rock.",
	"Polished up beautifully. Still a rock.",
	"The bottom of an old pop bottle. Vintage.",
	"Fool's gold. It saw you coming.",
	"A potato? No. Just very like one.",
	"Granite. Lovely for countertops, one inch at a time.",
]

static func roll_tier(rng: RandomNumberGenerator) -> String:
	var roll := rng.randi() % 100
	for tier in TIER_ORDER:
		if roll < int(TIERS[tier].odds):
			return tier
		roll -= int(TIERS[tier].odds)
	return "dud"

## A bag's rocks, without their ids.
static func bag(rng: RandomNumberGenerator) -> Array:
	var out := []
	for i in BAG_SIZE:
		var tier := roll_tier(rng)
		var span: Array = TIERS[tier].carats
		out.append({"tier": tier, "species": SPECIES[rng.randi() % SPECIES.size()],
			"carats": snappedf(rng.randf_range(span[0], span[1]), 0.1), "polished": false})
	return out

## What a perfect cut of this kind out of such a rock is worth.
static func full_worth(tier: String, cut: String) -> int:
	return Cents.whole(int(TIERS[tier].worth) * float(CUT_WORTH[cut]))

## The percentage rule: a cut is worth its percentage of a perfect one, to the whole dollar.
static func worth(tier: String, cut: String, percent: int) -> int:
	return Cents.whole(clampi(percent, 0, 100) * full_worth(tier, cut) / 100.0)

## The stone in the safe that a cut rock becomes.
static func stone(rock: Dictionary, cut: String, percent: int, tint: Color) -> Dictionary:
	return {"id": rock.id, "species": rock.species, "truth": TRUTH[rock.species], "carats": float(rock.carats),
		"paid": 0, "tint": tint.to_html(false), "old": "", "scrap": 0, "chipped": false, "out": true,
		"clean": true, "recut": -1, "worth": worth(rock.tier, cut, percent), "rock": true, "cut": cut,
		"percent": percent}

## What a rough one is called once it has been polished up.
static func name_of(rock: Dictionary) -> String:
	var size: String = {"small": "small", "good": "good-sized", "great": "huge"}.get(rock.tier, "")
	return "A %s rough %s" % [size, rock.species]
