extends RefCounted
## The five tutorial days, the normal days, the stock in the counters and the upgrades.
## Tune money here.

const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")

const FEE := 40            # an appraisal
const GRAND_FEE := 70      # with the chandelier
const LAB_FEE := 30
const HONEST_FEE := 20     # the thank-you for saying a stone is not what the seller claimed
const WILLING := 0.33      # the share of appraisal customers who would sell the stone too
const SORRY := 20          # paid out after a wrong appraisal
const BUY_AT := 0.6        # about what a haggle settles at, of what a stone sells for: sizes the stones
const STARS_RIGHT := 5     # reputation points (20 = one star)
const STARS_WRONG := -8
const SALE_STARS := 2      # a sale rung up without a slip
const EMPTY_STARS := -3    # a buyer who finds nothing in the counters
const CUT_STARS := {"chipped": -6, "fair": 2, "fine": 4, "superb": 6}    # a customer's own stone, cut
const GIVE_UP_STARS := -4  # someone who tired of waiting

# The line (queue.gd). Seconds.
const FIRST_GAP := 0.3     # after the door opens
const QUIET_GAP := 2.5     # the longest an empty shop waits for the next
const WITH_GAP := 4.0      # in the lessons, before one who joins the last
const CALM_DAY := 6        # the first day on your own: nobody gives up

## Between one customer walking in and the next: unhurried on day 6, brisk a couple of weeks later.
static func arrival_gap(day: int) -> float:
	return clampf(32.0 - 2.0 * (day - CALM_DAY), 14.0, 32.0)

## How long someone nobody has started on will wait, or 0 for as long as it takes.
static func patience(day: int) -> float:
	return 0.0 if day <= CALM_DAY else clampf(180.0 - 6.0 * (day - CALM_DAY), 110.0, 180.0)

## Word of mouth: how many more (or fewer) come in on a normal day at this rating (0..100).
static func word_of_mouth(rating: int) -> int:
	for step in [[90, 2], [65, 1], [35, 0], [15, -1]]:
		if rating >= step[0]:
			return step[1]
	return -2

## answers: what the verdict form offers that day (empty = everything for the species).
## tools: what the loupe view offers (empty = everything for the species).
const TUTORIAL := {
	1: {"title": "The register",
		"text": "Mr. Opal left you the keys. Today: fetch pieces from the counter, slide their little boxes across the scanner, put their change on the counter from the cash drawer, and for a card, type the total into the card reader.",
		"tools": [], "answers": [],
		# "with": they walk in while the one before is still there.
		"jobs": [{"type": "buy", "count": 1, "method": "cash"}, {"type": "buy", "count": 2, "method": "card"},
			{"type": "buy", "count": 1, "method": "cash", "with": true}]},
	2: {"title": "The loupe",
		"text": "People bring in stones. Turn one, find what's inside, then look it up in the handbook.",
		"tools": ["side"], "answers": ["dia_natural", "dia_lab"],
		"jobs": [{"type": "appraise", "case": "d_garnet", "carats": 0.8},
			{"type": "buy", "count": 1, "method": "cash", "with": true},
			{"type": "appraise", "case": "d_flux", "carats": 1.0}]},
	3: {"title": "Fakes and sellers",
		"text": "New: the diamond tester. And people will want to sell you things. Pay for a fake and you lose money.",
		"tools": ["side", "tester"], "answers": ["dia_natural", "dia_lab", "moissanite", "cz", "glass"],
		"jobs": [{"type": "appraise", "case": "d_moiss", "carats": 1.0}, {"type": "sell", "case": "d_glass", "carats": 0.2},
			{"type": "sell", "case": "d_crystal", "carats": 0.1}]},
	4: {"title": "Rubies",
		"text": "Red stones today. Untouched, heated, filled with glass, or grown in a workshop?",
		"tools": ["side", "tester"], "answers": ["ruby_natural", "ruby_heated", "ruby_filled", "ruby_synth", "glass"],
		"jobs": [{"type": "appraise", "case": "r_silk", "carats": 0.9}, {"type": "sell", "case": "r_filled", "carats": 0.1},
			{"type": "buy", "count": 2, "method": "cash"}, {"type": "appraise", "case": "r_broken", "carats": 1.1}]},
	5: {"title": "Green, blue and the lab",
		"text": "Emeralds, sapphires and the liquid dish. And the wisest call of all: knowing when to ask a laboratory.",
		"tools": [], "answers": [],
		"jobs": [{"type": "appraise", "case": "e_three", "carats": 0.9}, {"type": "sell", "case": "s_skin", "carats": 0.2},
			{"type": "appraise", "case": "e_nail", "carats": 1.2}, {"type": "buy", "count": 1, "method": "card"}]},
}

const UPGRADES := [
	{"id": "plants", "name": "Leafy plants", "price": 150, "text": "Buyers linger and tip: +10% on every sale."},
	{"id": "rug", "name": "Soft rug", "price": 250, "text": "Cozy shop: good work earns extra stars."},
	{"id": "goldsign", "name": "Gold shop sign", "price": 350, "text": "One more customer every day."},
	{"id": "sidecases", "name": "Side display cases", "price": 500, "text": "More stock, and finer, pricier pieces."},
	{"id": "awning", "name": "Striped awning", "price": 650, "text": "One more customer every day."},
	{"id": "chandelier", "name": "Chandelier", "price": 900, "text": "A grander shop: appraisals pay $70, not $40."},
]

const PIECES := {
	"ring": {"name": "ring", "price": 60}, "necklace": {"name": "necklace", "price": 85},
	"bracelet": {"name": "bracelet", "price": 70}, "earrings": {"name": "earrings", "price": 45},
	"tiara": {"name": "tiara", "price": 140},
}
const ADJECTIVES := ["Dewdrop", "Rosie", "Starry", "Honey", "Moonbeam", "Jolly", "Velvet", "Sunny", "Pixie", "Royal",
	"Dainty", "Twinkle"]

## Up to 12 pieces for the counters. Prices are multiples of five.
static func stock(rng: RandomNumberGenerator, fine: bool) -> Array:
	var out := []
	var kinds := PIECES.keys()
	var adjectives := ADJECTIVES.duplicate()
	var count := 12 if fine else 8
	for i in count:
		var kind: String = kinds[i % kinds.size()]
		var species: String = Gems.SPECIES_ORDER[rng.randi() % 4]
		var adjective: String = adjectives.pop_at(rng.randi() % adjectives.size())
		var price: int = PIECES[kind].price + 5 * rng.randi_range(-3, 4)
		if fine and i >= 8:
			price = int(round(price * 1.6 / 5.0)) * 5
		out.append({"id": "p%d" % i, "kind": kind, "species": species, "price": price,
			"name": "%s %s %s" % [adjective, Gems.SPECIES[species].one, PIECES[kind].name]})
	return out

static func customers_per_day(upgrades: Array) -> int:
	return 4 + (1 if "goldsign" in upgrades else 0) + (1 if "awning" in upgrades else 0)

## A normal day: at least one buyer, one seller and one appraisal, shuffled. With a cutting desk and a
## learned cut (`cuts`), at least one customer brings their own rough too. The rating (0..100) decides
## how many more word of mouth sends in, mostly buyers, and how often a buyer wants two pieces; `talk`
## insults still going round keep that many away.
static func normal_jobs(rng: RandomNumberGenerator, upgrades: Array, money: int, expansion := 1,
		cuts: Array = [], rating := 40, talk := 0) -> Array:
	var types := ["buy", "sell", "appraise"]
	var any := types.duplicate()
	if not cuts.is_empty():
		types.append("cut")
		any.append("cut")
	var total := customers_per_day(upgrades) + Business.extra_customers(expansion)
	while types.size() < total:
		types.append(any[rng.randi() % any.size()])
	var word := word_of_mouth(rating) - talk
	for i in maxi(0, word):
		types.append("buy" if i % 2 == 0 else any[rng.randi() % any.size()])
	# A poor name keeps people away, but never the three kinds the shop lives on.
	for i in maxi(0, -word):
		if types.size() > (4 if "cut" in types else 3):
			var spare := types.size() - 1
			while spare > 0 and types.count(types[spare]) < 2:
				spare -= 1
			types.remove_at(spare)
	var two := clampf(0.2 + 0.08 * rating / 20.0, 0.2, 0.6)
	var out := []
	while not types.is_empty():
		var type: String = types.pop_at(rng.randi() % types.size())
		if type == "buy":
			out.append({"type": "buy", "count": 1 + (1 if rng.randf() < two else 0),
				"method": "card" if rng.randf() < 0.25 else "cash"})
		elif type == "cut":
			out.append({"type": "cut", "species": Gems.SPECIES_ORDER[rng.randi() % Gems.SPECIES_ORDER.size()],
				"cut": cuts[rng.randi() % cuts.size()]})
		else:
			var case_id := random_case(rng)
			out.append({"type": type, "case": case_id, "carats": carats_for(case_id, money, rng),
				"herrings": rng.randi_range(0, 2)})
	return out

## Cases that only a laboratory can settle turn up less often.
static func random_case(rng: RandomNumberGenerator) -> String:
	var keys := Gems.CASES.keys()
	for attempt in 4:
		var k: String = keys[rng.randi() % keys.size()]
		if Gems.CASES[k].answer != "lab" or rng.randf() < 0.4:
			return k
	return keys[0]

## What a seller would claim the stone is.
static func claim_of(species: String) -> String:
	return {"diamond": "dia_natural", "ruby": "ruby_natural", "emerald": "em_natural", "sapphire": "sap_natural"}[species]

## Stones people bring in, to sell or to have looked at, are ones the till can stretch to.
static func carats_for(case_id: String, money: int, rng: RandomNumberGenerator) -> float:
	var claim := claim_of(Gems.CASES[case_id].species)
	var limit := clampf(money * 0.6, 300.0, 600.0)
	var fits := []
	for c in [0.1, 0.2, 0.3, 0.5, 0.8, 1.0, 1.5]:
		if Gems.value(claim, c) * BUY_AT <= limit:
			fits.append(c)
	if fits.is_empty():
		return 0.1
	# The larger ones that fit, so the stakes grow with the shop.
	return fits[rng.randi_range(maxi(0, fits.size() - 3), fits.size() - 1)]
