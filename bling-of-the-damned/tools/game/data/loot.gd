extends RefCounted
## The random part of the crafting: every piece made here rolls its own rarity, name, numbers and story, in
## the MMO's words (aisle-of-the-damned/js/items.js). Pure rules: no nodes, no saving.
##
##   const Loot = preload("res://data/loot.gd")
##   piece["loot"] = Loot.roll(piece, rng)
##
## The roll never touches the price: that is the percentage of the cut or setting and nothing else
## (data/business.gd, data/jewelry.gd). What luck brings is a collector's tip when the piece sells, a little
## experience, and an entry in the Great Ledger (Game.ledger). Tune all of it here.

const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR

## odds: out of 100 at middling work. luck: how much good work moves it. tip: the collector's, when it sells.
const RARITY := [
	{"id": "poor",      "name": "Poor",      "color": Color("#9d9d9d"), "odds": 0.0,  "tip": 0,       "xp": 0,  "stats": 1},
	{"id": "common",    "name": "Common",    "color": Color("#ffffff"), "odds": 44.0, "tip": 0,       "xp": 0,  "stats": 1},
	{"id": "uncommon",  "name": "Uncommon",  "color": Color("#4be04b"), "odds": 32.0, "tip": 2 * D,   "xp": 1,  "stats": 2},
	{"id": "rare",      "name": "Rare",      "color": Color("#5a9dff"), "odds": 16.0, "tip": 8 * D,   "xp": 3,  "stats": 2},
	{"id": "epic",      "name": "Epic",      "color": Color("#c66bff"), "odds": 6.5,  "tip": 25 * D,  "xp": 8,  "stats": 3},
	{"id": "legendary", "name": "Legendary", "color": Color("#ff9a2e"), "odds": 1.5,  "tip": 100 * D, "xp": 25, "stats": 4},
]
const MASTERWORK := 101          # quality: 94 to 100, and this for the very best work
const MASTER_AT := 97            # the percentage it takes
const MASTER_CHANCE := 0.25
const MASTER_COLOR := Color("#ffe14d")
const STIR := 10 * D             # the first stir of the cauldron; each one after it costs twice as much

## Which sort of gem stands how high in the MMO: the level a wearer needs and how big the numbers are.
const TIER := {"emerald": 2, "diamond": 3, "ruby": 4, "sapphire": 5}
const KINDS := ["ring", "halo", "necklace", "bracelet", "earrings", "tiara"]
const KIND_NAMES := {"ring": "Finger", "halo": "Finger", "necklace": "Neck", "bracelet": "Wrist", "earrings": "Ears", "tiara": "Head"}
const NAMES := {
	"ring":     {"emerald": "Loyalty Band", "diamond": "Bone Signet", "ruby": "Ember Band", "sapphire": "Frost Loop"},
	"halo":     {"emerald": "Moss Idol Ring", "diamond": "Reliquary Halo", "ruby": "Fire Sale Halo", "sapphire": "Frozen Asset"},
	"necklace": {"emerald": "Name-Tag Chain", "diamond": "Bone Pendant", "ruby": "Ember Locket", "sapphire": "Frost Choker"},
	"bracelet": {"emerald": "Sporeling Cuff", "diamond": "Knucklebone Bangle", "ruby": "Smoldering Wristband", "sapphire": "Frozen Price Tag"},
	"earrings": {"emerald": "Moss Danglers", "diamond": "Ossuary Studs", "ruby": "Ember Drops", "sapphire": "Icicle Clip-Ons"},
	"tiara":    {"emerald": "Employee's Laurel", "diamond": "Crown of Returns", "ruby": "Clearance Coronet", "sapphire": "Freezer Aisle Diadem"},
}
const STATS := {
	"str": ["Strength", "of Heavy Lifting"], "agi": ["Agility", "of the Quick Exit"], "int": ["Intellect", "of Fine Print"],
	"wis": ["Wisdom", "of Store Policy"], "cha": ["Charisma", "of Customer Service"], "sta": ["Stamina", "of the Double Shift"],
	"armor": ["Armor", "of Shrink Wrap"], "power": ["Attack Power", "of Hard Bargains"], "spell": ["Spell Power", "of Price Gouging"],
	"heal": ["Healing Power", "of the First Aid Aisle"], "crit": ["Critical Strike", "of the Markdown"],
	"haste": ["Haste", "of the Express Lane"], "resist": ["Crowd Control Resist", "of No Solicitors"],
}
const POOR := ["Dented", "Expired", "Soggy", "Water-Damaged", "Returned", "Scuffed-Up"]
const EPIC := ["Gilded", "Name-Brand", "Imported", "Premium", "Limited-Run"]
const OWNERS := ["The Regional Manager's", "The Founder's", "The Night Auditor's", "Old Brindle's", "The Lich-Clerk's",
	"The Last Customer's"]
const POWERS := [
	"Your attacks have a chance to summon a shopping cart. It is not on your side either.",
	"Slain enemies leave a receipt. You will be asked for it.",
	"Once a day, death is put on store credit.",
	"Standing still for 5 seconds puts up a sign: BACK IN 5 MINUTES. Monsters respect the sign.",
	"Doubles the first potion you drink each fight, and the paperwork.",
	"Undead under level 40 form an orderly line.",
	"Nearby rocks are nicer.",
	"You may return one mistake per dungeon. No questions asked.",
]
const TALES := ["Warm to the touch. Nobody has asked why.", "Has been returned four times. Always by the same knight.",
	"Smells faintly of aisle nine.", "One previous owner. Very previous.", "The engraving says WET FLOOR.",
	"Do not wear while operating a cauldron.", "Fits everyone except the person it was made for.",
	"The Warden of Two Rocks has seen it. He prefers rocks.", "Not valid with any other prophecy.",
	"It hums the closing-time song.", "Hearthfolk give these at weddings, or to end them.",
	"Vane Consolidated sells one just like it. It isn't.", "Brassborn made, by the ticking.",
	"The Great Ledger lists it under Miscellaneous.", "A glimmerfae cried on it. That is a selling point.",
	"If found, please return to the Lost and Damned."]

## "ring", "halo", "necklace" ...: what sort of thing a piece is for the ledger.
static func kind_of(piece: Dictionary) -> String:
	return "halo" if piece.get("set", "") == "halo" else str(piece.get("kind", "ring"))

static func key_of(piece: Dictionary) -> String:
	return "%s:%s" % [kind_of(piece), piece.species]

static func base_name(key: String) -> String:
	return NAMES[key.get_slice(":", 0)][key.get_slice(":", 1)]

## Every entry there is to find, in the ledger's order.
static func all_keys() -> Array:
	var out := []
	for kind in KINDS:
		for species in ["emerald", "diamond", "ruby", "sapphire"]:
			out.append("%s:%s" % [kind, species])
	return out

## The chance in a hundred of each rarity, poor first, for work of this percentage.
static func odds(percent: int, halo := false) -> Array:
	var luck := (percent - 60) / 40.0 + (0.35 if halo else 0.0)    # about -1 to 1.3
	var out := []
	var total := 0.0
	for i in RARITY.size():
		var w: float = RARITY[i].odds * pow(1.0 + 0.35 * maxi(0, i - 1), luck)
		if i == 0 and percent < 45:
			w = 30.0 + (45 - percent) * 2.0    # poor work makes poor things
		out.append(w)
		total += w
	return out.map(func(w): return w * 100.0 / total)

static func roll(piece: Dictionary, rng: RandomNumberGenerator) -> Dictionary:
	var percent := int(piece.get("percent", 60))
	var chances := odds(percent, kind_of(piece) == "halo")
	var at := rng.randf() * 100.0
	var rank := 1
	for i in chances.size():
		if at < chances[i]:
			rank = i
			break
		at -= chances[i]
	var quality := clampi(94 + int(rng.randf() * 4.0 + percent / 100.0 * 3.0), 94, 100)
	if percent >= MASTER_AT and rng.randf() < MASTER_CHANCE:
		quality = MASTERWORK
	return make(piece, rank, quality, rng)

## A piece of this rarity (an index into RARITY) and quality.
static func make(piece: Dictionary, rank: int, quality: int, rng: RandomNumberGenerator) -> Dictionary:
	var key := key_of(piece)
	var tier: int = TIER[piece.species]
	var pool := STATS.keys()
	var stats := []
	for i in int(RARITY[rank].stats):
		var stat: String = pool.pop_at(rng.randi() % pool.size())
		var amount := maxi(1, roundi((tier * 3 + rank * 4) * rng.randf_range(0.8, 1.2) * (0.5 if rank == 0 else 1.0) * quality / 100.0))
		stats.append([stat, amount])
	var name: String = base_name(key)
	var suffix: String = STATS[stats[0][0]][1]
	match rank:
		0: name = "%s %s" % [_pick(POOR, rng), name]
		2, 3: name = "%s %s" % [name, suffix]
		4: name = "%s %s %s" % [_pick(EPIC, rng), name, suffix]
		5: name = "%s %s" % [_pick(OWNERS, rng), name]
	return {"name": name, "rank": rank, "quality": quality, "stats": stats, "level": tier * 12 - 4 + rank,
		"power": _pick(POWERS, rng) if rank == 5 else "", "tale": _pick(TALES, rng)}

static func _pick(list: Array, rng: RandomNumberGenerator) -> String:
	return list[rng.randi() % list.size()]

static func color_of(loot: Dictionary) -> Color:
	return RARITY[int(loot.rank)].color

static func is_master(loot: Dictionary) -> bool:
	return int(loot.quality) >= MASTERWORK

## "Epic", "Masterwork epic".
static func rarity_words(loot: Dictionary) -> String:
	var name: String = RARITY[int(loot.rank)].name
	return "Masterwork %s" % name.to_lower() if is_master(loot) else name

## What collectors add to the price of these pieces between them.
static func tip(items: Array) -> int:
	var total := 0
	for it in items:
		if it.has("loot"):
			total += int(RARITY[int(it.loot.rank)].tip) * (2 if is_master(it.loot) else 1)
	return total

## The rarest thing among them: its rarity in small letters.
static func rarest(items: Array) -> String:
	var best := 0
	for it in items:
		if it.has("loot"):
			best = maxi(best, int(it.loot.rank))
	return RARITY[best].name.to_lower()

## The price of stirring the cauldron again for a piece already stirred this often.
static func stir_cost(stirs: int) -> int:
	return STIR * (1 << clampi(stirs, 0, 12))

## Writes a piece into the ledger. True if it is a new entry or a rarer one than before.
static func record(ledger: Dictionary, piece: Dictionary, count := true) -> bool:
	var key := key_of(piece)
	var loot: Dictionary = piece.loot
	var had: Dictionary = ledger.get(key, {"rank": -1, "quality": 0, "made": 0, "name": ""})
	var better := int(loot.rank) > int(had.rank) or (int(loot.rank) == int(had.rank) and int(loot.quality) > int(had.quality))
	var fresh := int(loot.rank) > int(had.rank)
	if better:
		had.rank = loot.rank
		had.quality = loot.quality
		had.name = loot.name
	if count:
		had.made = int(had.made) + 1
	ledger[key] = had
	return fresh

## Whole numbers come back from a save as decimals.
static func tidy(loot: Dictionary) -> void:
	for key in ["rank", "quality", "level"]:
		loot[key] = int(loot[key])
	for s in loot.stats:
		s[1] = int(s[1])

static func tidy_ledger(ledger: Dictionary) -> Dictionary:
	for key in ledger.keys():
		for field in ["rank", "quality", "made"]:
			ledger[key][field] = int(ledger[key][field])
	return ledger
