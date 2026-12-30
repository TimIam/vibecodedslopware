extends RefCounted
## The owner's private office: what it costs and everything that can be bought for it. Somewhere to sink a
## fortune, as with the throne room in Civilization II: it changes how things look and nothing else.
## Numbers and pure rules only (no nodes, no saving). Saved in Game.suite: {"owned": [ids], "on": {slot: id}}.

const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR

const ROOM := "office"      # the room itself, bought first
const PRICE := 2500 * D

## One of each of these is in use at a time; the first of each comes with the room.
const SLOTS := ["chair", "desk", "walls", "floor"]
const TABS := ["chair", "desk", "walls", "floor", "treasure"]
const TAB_NAMES := {"chair": "Chair", "desk": "Desk", "walls": "Walls", "floor": "Floor", "treasure": "Treasures"}

const ITEMS := [
	{"id": "chair_swivel", "slot": "chair", "name": "Swivel chair", "price": 0, "text": "It squeaks, and it came with the room."},
	{"id": "chair_leather", "slot": "chair", "name": "Leather executive", "price": 800 * D, "text": "Deep brown leather and brass tacks."},
	{"id": "chair_velvet", "slot": "chair", "name": "Velvet wingback", "price": 2400 * D, "text": "Plum velvet, tall enough to scheme in."},
	{"id": "chair_throne", "slot": "chair", "name": "Gilded throne", "price": 12000 * D, "text": "Gold, red velvet and three fat jewels."},

	{"id": "desk_oak", "slot": "desk", "name": "Oak desk", "price": 0, "text": "Sturdy, and only a little wobbly."},
	{"id": "desk_walnut", "slot": "desk", "name": "Walnut partner desk", "price": 1200 * D, "text": "Dark walnut with a green leather top."},
	{"id": "desk_marble", "slot": "desk", "name": "Marble and brass", "price": 4500 * D, "text": "A cool white slab on brass legs."},
	{"id": "desk_gold", "slot": "desk", "name": "Solid gold desk", "price": 20000 * D, "text": "Nobody needs one. That is the point."},

	{"id": "walls_cream", "slot": "walls", "name": "Cream paint", "price": 0, "text": "Fresh enough."},
	{"id": "walls_panel", "slot": "walls", "name": "Wood paneling", "price": 900 * D, "text": "Warm boards and a gold rail."},
	{"id": "walls_damask", "slot": "walls", "name": "Teal damask", "price": 2200 * D, "text": "Patterned paper, very grown up."},
	{"id": "walls_midnight", "slot": "walls", "name": "Midnight and gold", "price": 6000 * D, "text": "Deep blue with gold columns."},

	{"id": "floor_boards", "slot": "floor", "name": "Plank floor", "price": 0, "text": "It creaks by the door."},
	{"id": "floor_rug", "slot": "floor", "name": "Persian rug", "price": 700 * D, "text": "Red and gold, soft underfoot."},
	{"id": "floor_parquet", "slot": "floor", "name": "Parquet", "price": 1800 * D, "text": "Little blocks of wood in a basket weave."},
	{"id": "floor_marble", "slot": "floor", "name": "White marble", "price": 5000 * D, "text": "Shoes click beautifully."},

	{"id": "fern", "slot": "treasure", "name": "Potted fern", "price": 200 * D, "text": "Something alive that asks very little."},
	{"id": "cradle", "slot": "treasure", "name": "Newton's cradle", "price": 250 * D, "text": "Click. Clack. Click. Clack."},
	{"id": "snowglobe", "slot": "treasure", "name": "Snow globe", "price": 300 * D, "text": "A tiny gem shop in a tiny blizzard."},
	{"id": "lava", "slot": "treasure", "name": "Lava lamp", "price": 350 * D, "text": "Slow pink blobs for slow afternoons."},
	{"id": "cat_lucky", "slot": "treasure", "name": "Lucky cat", "price": 400 * D, "text": "It waves money in."},
	{"id": "goldfish", "slot": "treasure", "name": "Goldfish bowl", "price": 500 * D, "text": "Carat, the goldfish."},
	{"id": "nameplate", "slot": "treasure", "name": "Gold nameplate", "price": 600 * D, "text": "So they know who is in charge."},
	{"id": "globe", "slot": "treasure", "name": "Desk globe", "price": 900 * D, "text": "Spin it and point at a mine."},
	{"id": "cat", "slot": "treasure", "name": "Office cat", "price": 1000 * D, "text": "Sleeps on a cushion. Does no work."},
	{"id": "disco", "slot": "treasure", "name": "Disco ball", "price": 1200 * D, "text": "For the end of a good quarter."},
	{"id": "trophy", "slot": "treasure", "name": "Golden trophy", "price": 1500 * D, "text": "Jeweler of the Year, says the maker."},
	{"id": "portrait", "slot": "treasure", "name": "Your portrait", "price": 2000 * D, "text": "In oils, and very flattering."},
	{"id": "clock", "slot": "treasure", "name": "Grandfather clock", "price": 3500 * D, "text": "Tells the time in a deep voice."},
	{"id": "aquarium", "slot": "treasure", "name": "Aquarium", "price": 4000 * D, "text": "A whole reef along the wall."},
	{"id": "geode", "slot": "treasure", "name": "Giant amethyst", "price": 5000 * D, "text": "A geode as tall as your knee."},
	{"id": "armor", "slot": "treasure", "name": "Suit of armor", "price": 7500 * D, "text": "Guards the petty cash."},
	{"id": "chandelier", "slot": "treasure", "name": "Crystal chandelier", "price": 8000 * D, "text": "Far too big for the room."},
	{"id": "crown", "slot": "treasure", "name": "Jeweled crown", "price": 15000 * D, "text": "On its own cushion. Do not wear to lunch."},
]

## What the office is called, by what has been spent on it.
const RANKS := [[0, "Humble office"], [8000 * D, "Comfortable office"], [25000 * D, "Handsome office"],
	[50000 * D, "Lavish office"], [90000 * D, "Tycoon's palace"]]

static func item(id: String) -> Dictionary:
	for it in ITEMS:
		if it.id == id:
			return it
	return {}

static func items(slot: String) -> Array:
	return ITEMS.filter(func(it): return it.slot == slot)

static func has_room(suite: Dictionary) -> bool:
	return ROOM in suite.get("owned", [])

static func owned(suite: Dictionary, id: String) -> bool:
	var it := item(id)
	if not it.is_empty() and it.price == 0:
		return has_room(suite)
	return id in suite.get("owned", [])

## The id in use in a slot.
static func worn(suite: Dictionary, slot: String) -> String:
	var id: String = suite.get("on", {}).get(slot, "")
	if item(id).get("slot", "") == slot and owned(suite, id):
		return id
	return items(slot)[0].id

static func treasures(suite: Dictionary) -> Array:
	return items("treasure").filter(func(it): return owned(suite, it.id)).map(func(it): return it.id)

static func price(id: String) -> int:
	return PRICE if id == ROOM else int(item(id).get("price", 0))

static func worth(suite: Dictionary) -> int:
	var total := 0
	for id in suite.get("owned", []):
		total += price(id)
	return total

static func rank(suite: Dictionary) -> String:
	var out: String = RANKS[0][1]
	for r in RANKS:
		if worth(suite) >= r[0]:
			out = r[1]
	return out

## Why this cannot be bought now, or "". The day's wages are kept back, so furniture cannot be used to
## dodge them.
static func block(suite: Dictionary, id: String, money: int, wages: int) -> String:
	if id != ROOM and item(id).is_empty():
		return "Not for sale"
	if owned(suite, id) or (id == ROOM and has_room(suite)):
		return "Yours"
	if id != ROOM and not has_room(suite):
		return "Buy the office first"
	if money < price(id):
		return "Not enough cash"
	if money - price(id) < wages:
		return "Keep today's wages"
	return ""

## Adds it, and puts it to use. The caller takes the money.
static func add(suite: Dictionary, id: String) -> void:
	var have: Array = suite.get("owned", [])
	if not id in have:
		have.append(id)
	suite["owned"] = have
	put_on(suite, id)

static func put_on(suite: Dictionary, id: String) -> bool:
	var slot: String = item(id).get("slot", "")
	if not slot in SLOTS or not owned(suite, id):
		return false
	var on: Dictionary = suite.get("on", {})
	on[slot] = id
	suite["on"] = on
	return true
