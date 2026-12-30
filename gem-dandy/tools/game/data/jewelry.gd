extends RefCounted
## The jeweler's bench: stones bought from customers wait in the safe, and are sold loose or set into
## jewelry. Numbers and pure rules only (no nodes, no saving). Tune the bench's money here.
##
## Use:  const Jewelry = preload("res://data/jewelry.gd")
##
## A stone in the safe (Game.safe): {id, species, truth, carats, paid, tint, old, scrap, chipped, out, clean,
## recut}. "truth" is what it really is: nothing is known or shown of it until it is yours.
## A finished piece is a piece of stock like any other (Game.stock), with "set" (the mount), "percent", "paid"
## (stone and mount), "truth" and "carats" besides.

const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR    # money is in cents: a price here is written as dollars * D

const OPENS_DAY := 3       # the first day anybody sells a stone

## price: the mount itself (melted metal can pay it). melee: small diamonds round the stone, bought at
## MELEE_PRICE each. A perfect setting adds `adds` plus `share` percent of what the stone is worth loose.
## prongs: claws to press over the stone.
const MOUNTS := {
	"pendant": {"name": "Silver pendant", "noun": "pendant", "kind": "necklace", "metal": "silver",
		"price": 10 * D, "melee": 0, "prongs": 3, "adds": 30 * D, "share": 10,
		"text": "Three claws and a chain. Cheap, for small stones."},
	"ring": {"name": "Gold ring", "noun": "ring", "kind": "ring", "metal": "gold",
		"price": 35 * D, "melee": 0, "prongs": 4, "adds": 60 * D, "share": 25,
		"text": "Four claws on a gold band. The classic."},
	"halo": {"name": "Halo ring", "noun": "halo ring", "kind": "ring", "metal": "gold",
		"price": 40 * D, "melee": 6, "prongs": 4, "adds": 130 * D, "share": 40,
		"text": "One stone in the middle and six small diamonds round it. Worth the most."},
}
const MOUNT_ORDER := ["pendant", "ring", "halo"]
const MELEE_PRICE := 10 * D

## The old setting a bought stone comes in: what it melts down to, lowest and highest, in dollars.
const SCRAP := {"gold": [8, 16], "silver": [3, 6]}
const GOLD_SHARE := 0.6          # how many old settings are gold
const CHIP_CHANCE := 0.25        # after the lessons: a stone with a chipped facet
const CHIPPED := 0.6             # of a setting's full added value, for a stone left chipped
const TRADE := 0.5               # of what setting added, what the trade pays for it

## How a stone of each kind is named on a price card.
const NAMES := {
	"dia_natural": "diamond", "dia_lab": "lab diamond", "moissanite": "moissanite", "cz": "cubic zirconia",
	"ruby_natural": "ruby", "ruby_heated": "heated ruby", "ruby_filled": "filled ruby", "ruby_synth": "lab ruby",
	"em_natural": "emerald", "em_filled": "filled emerald", "em_synth": "lab emerald", "em_assembled": "assembled emerald",
	"sap_natural": "sapphire", "sap_heated": "heated sapphire", "sap_diffused": "diffused sapphire",
	"sap_synth": "lab sapphire", "glass": "glass",
}
## The first word of a piece's name, by the grade of its setting.
const GRADES := {"chipped": "Crooked", "fair": "Fair", "fine": "Fine", "superb": "Superb"}

static func short_name(truth: String) -> String:
	return NAMES.get(truth, "stone")

## A stone just bought, as it goes into the safe. stone: from Gems.make_stone.
static func new_stone(stone: Dictionary, paid: int, id: String, rng: RandomNumberGenerator, lessons := false) -> Dictionary:
	var old := "gold" if rng.randf() < GOLD_SHARE else "silver"
	var tint: Color = stone.get("color", Gems.SPECIES[stone.species].color)
	return {"id": id, "species": stone.species, "truth": stone.truth, "carats": float(stone.carats), "paid": paid,
		"tint": tint.to_html(false), "old": old, "scrap": rng.randi_range(SCRAP[old][0], SCRAP[old][1]) * D,
		"chipped": not lessons and rng.randf() < CHIP_CHANCE, "out": false, "clean": false, "recut": -1}

## What the stone fetches loose, as it is.
static func loose(stone: Dictionary) -> int:
	if stone.has("worth"):    # one out of the prospector's bag, cut here: its cut settled what it is worth
		return int(stone.worth)
	return Gems.value(stone.truth, float(stone.carats))

## Whether its chip still shows: a recut takes it out, as far as the recut went.
static func chip_factor(stone: Dictionary) -> float:
	if not stone.get("chipped", false):
		return 1.0
	var recut := int(stone.get("recut", -1))
	return CHIPPED if recut < 0 else CHIPPED + (1.0 - CHIPPED) * recut / 100.0

## What the mount costs to make, the small diamonds included.
static func cost(mount: String) -> int:
	return int(MOUNTS[mount].price) + int(MOUNTS[mount].melee) * MELEE_PRICE

## What of it the melting pot can pay: the metal, never the diamonds.
static func from_metal(mount: String, metal: int) -> int:
	return clampi(metal, 0, int(MOUNTS[mount].price))

## What a perfect setting in this mount adds to the stone's loose value.
static func full_added(mount: String, stone: Dictionary) -> int:
	var m: Dictionary = MOUNTS[mount]
	return Cents.whole((int(m.adds) + loose(stone) * int(m.share) / 100.0) * chip_factor(stone))

## The percentage rule: a setting adds its percentage of what a perfect one would, to the whole dollar.
static func added(mount: String, stone: Dictionary, percent: int) -> int:
	return Cents.whole(clampi(percent, 0, 100) * full_added(mount, stone) / 100.0)

static func price(mount: String, stone: Dictionary, percent: int) -> int:
	return loose(stone) + added(mount, stone, percent)

## The finished piece for the cases. marks: what went wrong, for the pictures of it (jewel/board.gd).
static func piece(stone: Dictionary, mount: String, score: float, marks: Dictionary, id: String) -> Dictionary:
	var m: Dictionary = MOUNTS[mount]
	var percent := Business.percent(score)
	var grade: String = Business.quality_for(score).id
	return {"id": id, "kind": m.kind, "species": stone.species, "set": mount, "percent": percent, "quality": grade,
		"name": "%s %s %s" % [GRADES[grade], short_name(stone.truth), m.noun],
		"price": price(mount, stone, percent), "paid": int(stone.paid) + cost(mount),
		"truth": stone.truth, "carats": float(stone.carats), "tint": stone.tint, "marks": marks, "loose": loose(stone),
		"rock": stone.get("rock", false)}

## Whole numbers come back from a save as decimals.
static func tidy(stone: Dictionary) -> Dictionary:
	for key in ["paid", "scrap", "recut", "worth", "percent"]:
		if stone.has(key):
			stone[key] = int(stone[key])
	return stone
