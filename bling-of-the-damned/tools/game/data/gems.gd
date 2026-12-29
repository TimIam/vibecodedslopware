extends RefCounted
## The gem rules of Bling of the Damned, in the words of the MMO: a small, cartoon-sized cut of the researched rules in
## gemstone-inspection/tools/core/GemEvidence.h. Which sign means what, and how strong it is, comes
## from there. Prices are made up for the game. Keep the honesty lines: a filled emerald is never
## called oil or resin filled, and some stones can only be settled by a laboratory.
##
## Use:  const Gems = preload("res://data/gems.gd")

const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR    # prices are in cents

## The keys are the old gem trade's names; what is shown is what the Long Counter calls them.
const SPECIES := {
	"diamond":  {"name": "Bone Opals",      "one": "opal",     "cut": "brilliant", "color": Color(0.93, 0.93, 0.88)},
	"ruby":     {"name": "Fire Garnets",    "one": "garnet",   "cut": "oval",      "color": Color(0.95, 0.17, 0.05)},
	"emerald":  {"name": "Spore Ambers",    "one": "amber",    "cut": "step",      "color": Color(0.42, 0.68, 0.10)},
	"sapphire": {"name": "Frost Sapphires", "one": "sapphire", "cut": "cushion",   "color": Color(0.20, 0.52, 0.95)},
}
const SPECIES_ORDER := ["diamond", "ruby", "emerald", "sapphire"]
const GOLD := Color(1.0, 0.72, 0.08)   # yellow sapphire

## Tools in the loupe view. "species" lists which stones the tool is offered for.
const TOOLS := {
	"side":      {"name": "Side light",    "hint": "Shine a light in from the side. Fine needles and metal flash.", "species": ["diamond", "ruby", "emerald", "sapphire"]},
	"tester":    {"name": "Chill rod", "hint": "Touch the stone with the probe: does it carry heat like an opal?", "species": ["diamond"]},
	"immersion": {"name": "Liquid dish",   "hint": "Sink the stone in clear liquid to see where the color really sits.", "species": ["ruby", "emerald", "sapphire"]},
}

## How strong a sign is, as the handbook words it.
const STRENGTH := {
	"proof":  "PROOF",
	"strong": "STRONG SIGN",
	"good":   "GOOD SIGN",
	"hint":   "ONLY A HINT",
	"none":   "TELLS YOU NOTHING",
}

## Every feature that can sit in a stone.
##  species  where it turns up in this game
##  see      what the player sees            means  what it is worth
##  points   what it points to, per species (an ANSWERS key), "" = settles nothing
##  view     "any": plain loupe, "side": needs the side light, "immersion": needs the liquid dish
const FEATURES := {
	"garnet": {"name": "Colored crystal", "species": ["diamond"], "strength": "proof", "view": "any",
		"points": {"diamond": "dia_natural"},
		"see": "A little see-through crystal with its own color, purplish red or green, sitting inside the stone.",
		"means": "Grown in the deep dark by itself: a wild opal. Most wild opals do not have one."},
	"clear_crystal": {"name": "Colorless crystal", "species": ["diamond"], "strength": "good", "view": "any",
		"points": {"diamond": "dia_natural"},
		"see": "A glassy, colorless crystal with faint edges, sometimes with a tiny crack round it.",
		"means": "Points to a wild opal."},
	"metal_flux": {"name": "Metal blob", "species": ["diamond"], "strength": "strong", "view": "any",
		"points": {"diamond": "dia_lab"},
		"see": "A dark rod or rounded blob that shines like gray metal under the side light.",
		"means": "Metal left over from a conjurer's press. Conjured, and in a hurry."},
	"growth_plane": {"name": "Specks in one flat sheet", "species": ["diamond"], "strength": "hint", "view": "side",
		"points": {"diamond": ""},
		"see": "Tiny dots all lying in a single flat layer, seen best with the side light.",
		"means": "Some conjured opals do this, but it is not proof. Send it to the Assay Guild."},
	"facet_doubling": {"name": "Doubled edges", "species": ["diamond"], "strength": "proof", "view": "any",
		"points": {"diamond": "moissanite"},
		"see": "Look through the stone: the edges at the back appear twice, side by side.",
		"means": "Opal cannot do this. It is a mimic tooth, even if the chill rod says opal. Mind your fingers."},
	"parallel_needles": {"name": "Parallel white needles", "species": ["diamond"], "strength": "strong", "view": "any",
		"points": {"diamond": "moissanite"},
		"see": "Fine white needles running side by side, from the top of the stone to the point.",
		"means": "Typical of a mimic tooth."},
	"round_bubble": {"name": "Round gas bubble", "species": ["diamond", "ruby", "emerald", "sapphire"], "strength": "strong", "view": "any",
		"points": {"diamond": "glass", "ruby": "", "emerald": "", "sapphire": ""},
		"see": "A perfect little sphere with a dark rim and a bright middle.",
		"means": "Something that was once a liquid: glass or a stone grown from a melt. In a stone that looks like opal it means glass."},
	"swirls": {"name": "Syrupy swirls", "species": ["diamond", "ruby", "emerald", "sapphire"], "strength": "strong", "view": "any",
		"points": {"diamond": "glass", "ruby": "glass", "emerald": "glass", "sapphire": "glass"},
		"see": "Lazy, curling streaks, like syrup stirred into water.",
		"means": "Glass."},
	"silk_long": {"name": "Long silk", "species": ["ruby", "sapphire"], "strength": "good", "view": "side",
		"points": {"ruby": "ruby_natural", "sapphire": "sap_natural"},
		"see": "Fine needles crossing in three directions. They flash under the side light.",
		"means": "A wild stone with no sign of a hot fire. A gentle one cannot be ruled out."},
	"silk_broken": {"name": "Dotted, broken silk", "species": ["ruby", "sapphire"], "strength": "strong", "view": "side",
		"points": {"ruby": "ruby_heated", "sapphire": "sap_heated"},
		"see": "Rows of dots and dashes where needles used to be.",
		"means": "The silk melted apart: the stone was kindled in a fire to brighten it."},
	"snowball": {"name": "Snowball crystal", "species": ["ruby"], "strength": "strong", "view": "any",
		"points": {"ruby": "ruby_heated"},
		"see": "A crystal gone white and round, like a tiny snowball.",
		"means": "Strong sign of kindling."},
	"flat_bubble": {"name": "Flat bubbles in a crack", "species": ["ruby"], "strength": "proof", "view": "any",
		"points": {"ruby": "ruby_filled"},
		"see": "Squashed, round bubbles all lying inside one crack.",
		"means": "The crack has been filled. In a garnet that means it is filled with slag glass."},
	"flash_fracture": {"name": "Color flash in a crack", "species": ["ruby", "emerald"], "strength": "strong", "view": "any",
		"points": {"ruby": "ruby_filled", "emerald": "em_filled"},
		"see": "A crack that is oddly faint and flashes blue or orange as you turn the stone.",
		"means": "Something has been put into the crack: the stone is filled."},
	"curved_striae": {"name": "Curved lines", "species": ["ruby", "sapphire"], "strength": "proof", "view": "any",
		"points": {"ruby": "ruby_synth", "sapphire": "sap_synth"},
		"see": "Curved bands, like the grooves of a record, sweeping straight across the facets.",
		"means": "Grown from a melt in a wizard's back room: conjured. Not seeing them proves nothing."},
	"flux_drops": {"name": "Flux drips", "species": ["ruby"], "strength": "proof", "view": "any",
		"points": {"ruby": "ruby_synth"},
		"see": "Fat orange-white drips with a crackled skin.",
		"means": "Left over from the hot potion the crystal grew in: conjured."},
	"platinum": {"name": "Metal hexagon", "species": ["ruby"], "strength": "proof", "view": "side",
		"points": {"ruby": "ruby_synth"},
		"see": "A thin flat six-sided or triangle plate that shines like a mirror.",
		"means": "Moon silver from the cauldron it grew in: conjured."},
	"three_phase": {"name": "Spiky pocket with crystal and bubble", "species": ["emerald"], "strength": "good", "view": "any",
		"points": {"emerald": "em_natural"},
		"see": "A jagged hollow holding liquid, a tiny square crystal and a bubble.",
		"means": "Points to a wild amber."},
	"pyrite": {"name": "Brassy cube", "species": ["emerald"], "strength": "good", "view": "any",
		"points": {"emerald": "em_natural"},
		"see": "A tiny gold-colored cube with straight edges.",
		"means": "Fool's gold from the rock the amber grew in: points to a wild one."},
	"oil_fracture": {"name": "Pale crack with dried branches", "species": ["emerald"], "strength": "strong", "view": "any",
		"points": {"emerald": "em_filled"},
		"see": "A crack so faint it is easy to miss, with thin whitish branches inside it.",
		"means": "The crack was filled. Say 'filled': naming the filler takes the Assay Guild."},
	"chevron": {"name": "Zigzag growth", "species": ["emerald"], "strength": "proof", "view": "any",
		"points": {"emerald": "em_synth"},
		"see": "Zigzag, step-like color bands all through the stone.",
		"means": "Grown from hot water in a sealed cauldron: conjured."},
	"metal_crumbs": {"name": "Metal crumbs", "species": ["emerald", "sapphire"], "strength": "proof", "view": "side",
		"points": {"emerald": "em_synth", "sapphire": "sap_synth"},
		"see": "A patch of tiny metal grains, gold or copper colored under the side light.",
		"means": "Metal from a sealed cauldron: conjured."},
	"nail_head": {"name": "Nail-head spikes", "species": ["emerald"], "strength": "hint", "view": "any",
		"points": {"emerald": ""},
		"see": "Thin cones all pointing one way, each with a tiny crystal on top like a nail.",
		"means": "Often conjured, but wild stones have been found with them. Send it to the Assay Guild."},
	"colour_sheet": {"name": "Color in one flat layer", "species": ["emerald"], "strength": "proof", "view": "immersion",
		"points": {"emerald": "em_assembled"},
		"see": "In the liquid dish: two pale halves with a thin green layer glued between them.",
		"means": "Glued together from pieces: an assembled stone."},
	"join_bubbles": {"name": "Bubbles on one flat plane", "species": ["emerald"], "strength": "proof", "view": "any",
		"points": {"emerald": "em_assembled"},
		"see": "Little bubbles all lying on one flat plane that cuts the stone in two.",
		"means": "Bubbles trapped in glue: an assembled stone."},
	"carbonic_cavity": {"name": "Sharp hollow with a bubble", "species": ["sapphire"], "strength": "proof", "view": "any",
		"points": {"sapphire": "sap_natural"},
		"see": "A clear pocket with sharp crystal faces and a round bubble inside, no crack around it.",
		"means": "Wild and never kindled: fire would have burst it."},
	"ink_spots": {"name": "Ink spots", "species": ["sapphire"], "strength": "strong", "view": "any",
		"points": {"sapphire": "sap_heated"},
		"see": "Soft blue clouds, each round a dark speck.",
		"means": "Strong fire spread the color: the stone was kindled."},
	"disc_fracture": {"name": "Shiny disc around a crystal", "species": ["sapphire"], "strength": "strong", "view": "any",
		"points": {"sapphire": "sap_heated"},
		"see": "A mirror-like round crack spreading from a crystal, like a tiny saucer.",
		"means": "Strong sign of kindling. In a YELLOW sapphire it also raises the question of sunsalt, which only the Assay Guild can see."},
	"colour_skin": {"name": "Color only on the edges", "species": ["sapphire"], "strength": "proof", "view": "immersion",
		"points": {"sapphire": "sap_diffused"},
		"see": "In the liquid dish the stone turns pale and its edges stand out blue, like a drawing.",
		"means": "Color soaked in from outside: a dipped stone."},
	"feather": {"name": "Feather crack", "species": ["diamond", "ruby", "emerald", "sapphire"], "strength": "none", "view": "any",
		"points": {},
		"see": "A white, silky break that turns mirror-bright at some angles.",
		"means": "Every kind of stone can have one."},
	"pinpoints": {"name": "Pinpoint cloud", "species": ["diamond", "emerald", "sapphire"], "strength": "none", "view": "side",
		"points": {},
		"see": "Tiny white specks or a soft haze.",
		"means": "Wild and conjured stones can both have it."},
	"fingerprint": {"name": "Fingerprint", "species": ["ruby", "emerald", "sapphire"], "strength": "none", "view": "any",
		"points": {},
		"see": "A curved sheet of fine droplets, like a fingerprint.",
		"means": "Wild and conjured stones can both show one."},
}

## The answers the player can give, per species, and the game's made-up price per carat.
## "lab" (send it to a laboratory) is offered for every species.
const ANSWERS := {
	"diamond":  ["dia_natural", "dia_lab", "moissanite", "cz", "glass", "lab"],
	"ruby":     ["ruby_natural", "ruby_heated", "ruby_filled", "ruby_synth", "glass", "lab"],
	"emerald":  ["em_natural", "em_filled", "em_synth", "em_assembled", "glass", "lab"],
	"sapphire": ["sap_natural", "sap_heated", "sap_diffused", "sap_synth", "glass", "lab"],
}
const KINDS := {
	"dia_natural":  {"name": "Wild opal",            "per_carat": 4000 * D},
	"dia_lab":      {"name": "Conjured opal",          "per_carat": 900 * D},
	"moissanite":   {"name": "Mimic tooth",                 "per_carat": 300 * D},
	"cz":           {"name": "Polished quartz",             "per_carat": 40 * D},
	"ruby_natural": {"name": "Wild garnet, never kindled", "per_carat": 5000 * D},
	"ruby_heated":  {"name": "Wild garnet, kindled",       "per_carat": 2500 * D},
	"ruby_filled":  {"name": "Slag-filled garnet",          "per_carat": 300 * D},
	"ruby_synth":   {"name": "Conjured garnet",             "per_carat": 120 * D},
	"em_natural":   {"name": "Wild amber",            "per_carat": 4000 * D},
	"em_filled":    {"name": "Filled amber",             "per_carat": 2200 * D},
	"em_synth":     {"name": "Conjured amber",          "per_carat": 220 * D},
	"em_assembled": {"name": "Glued-up stone",            "per_carat": 60 * D},
	"sap_natural":  {"name": "Wild sapphire, never kindled", "per_carat": 3000 * D},
	"sap_heated":   {"name": "Wild sapphire, kindled",   "per_carat": 1500 * D},
	"sap_diffused": {"name": "Dipped sapphire", "per_carat": 300 * D},
	"sap_synth":    {"name": "Conjured sapphire",         "per_carat": 90 * D},
	"glass":        {"name": "Bottle glass",                      "per_carat": 10 * D},
	"lab":          {"name": "Send to the Assay Guild",       "per_carat": 0},
}

## The stones a customer can bring. "truth" is what it really is (a KINDS key, told by a laboratory),
## "answer" is the right call at the shop's bench, "tells" are the features it always has.
const CASES := {
	"d_garnet":   {"species": "diamond", "truth": "dia_natural", "answer": "dia_natural", "tells": ["garnet"]},
	"d_crystal":  {"species": "diamond", "truth": "dia_natural", "answer": "dia_natural", "tells": ["clear_crystal"]},
	"d_flux":     {"species": "diamond", "truth": "dia_lab",     "answer": "dia_lab",     "tells": ["metal_flux"]},
	"d_cvd":      {"species": "diamond", "truth": "dia_lab",     "answer": "lab",         "tells": ["growth_plane"]},
	"d_moiss":    {"species": "diamond", "truth": "moissanite",  "answer": "moissanite",  "tells": ["facet_doubling", "parallel_needles"]},
	"d_cz":       {"species": "diamond", "truth": "cz",          "answer": "cz",          "tells": []},
	"d_glass":    {"species": "diamond", "truth": "glass",       "answer": "glass",       "tells": ["round_bubble", "swirls"]},
	"r_silk":     {"species": "ruby", "truth": "ruby_natural", "answer": "ruby_natural", "tells": ["silk_long"]},
	"r_broken":   {"species": "ruby", "truth": "ruby_heated",  "answer": "ruby_heated",  "tells": ["silk_broken"]},
	"r_snow":     {"species": "ruby", "truth": "ruby_heated",  "answer": "ruby_heated",  "tells": ["snowball"]},
	"r_filled":   {"species": "ruby", "truth": "ruby_filled",  "answer": "ruby_filled",  "tells": ["flat_bubble", "flash_fracture"]},
	"r_striae":   {"species": "ruby", "truth": "ruby_synth",   "answer": "ruby_synth",   "tells": ["curved_striae"]},
	"r_flux":     {"species": "ruby", "truth": "ruby_synth",   "answer": "ruby_synth",   "tells": ["flux_drops", "platinum"]},
	"r_glass":    {"species": "ruby", "truth": "glass",        "answer": "glass",        "tells": ["swirls", "round_bubble"]},
	"r_unsure":   {"species": "ruby", "truth": "ruby_synth",   "answer": "lab",          "tells": ["fingerprint", "feather"]},
	"e_three":    {"species": "emerald", "truth": "em_natural",   "answer": "em_natural",   "tells": ["three_phase"]},
	"e_pyrite":   {"species": "emerald", "truth": "em_natural",   "answer": "em_natural",   "tells": ["pyrite"]},
	"e_oil":      {"species": "emerald", "truth": "em_filled",    "answer": "em_filled",    "tells": ["oil_fracture"]},
	"e_flash":    {"species": "emerald", "truth": "em_filled",    "answer": "em_filled",    "tells": ["flash_fracture"]},
	"e_chevron":  {"species": "emerald", "truth": "em_synth",     "answer": "em_synth",     "tells": ["chevron"]},
	"e_metal":    {"species": "emerald", "truth": "em_synth",     "answer": "em_synth",     "tells": ["metal_crumbs"]},
	"e_nail":     {"species": "emerald", "truth": "em_synth",     "answer": "lab",          "tells": ["nail_head"]},
	"e_triplet":  {"species": "emerald", "truth": "em_assembled", "answer": "em_assembled", "tells": ["colour_sheet", "join_bubbles"]},
	"e_glass":    {"species": "emerald", "truth": "glass",        "answer": "glass",        "tells": ["swirls", "round_bubble"]},
	"s_cavity":   {"species": "sapphire", "truth": "sap_natural",  "answer": "sap_natural",  "tells": ["carbonic_cavity"]},
	"s_silk":     {"species": "sapphire", "truth": "sap_natural",  "answer": "sap_natural",  "tells": ["silk_long"]},
	"s_ink":      {"species": "sapphire", "truth": "sap_heated",   "answer": "sap_heated",   "tells": ["ink_spots"]},
	"s_disc":     {"species": "sapphire", "truth": "sap_heated",   "answer": "sap_heated",   "tells": ["disc_fracture"]},
	"s_skin":     {"species": "sapphire", "truth": "sap_diffused", "answer": "sap_diffused", "tells": ["colour_skin"]},
	"s_striae":   {"species": "sapphire", "truth": "sap_synth",    "answer": "sap_synth",    "tells": ["curved_striae"]},
	"s_copper":   {"species": "sapphire", "truth": "sap_synth",    "answer": "sap_synth",    "tells": ["metal_crumbs"]},
	"s_golden":   {"species": "sapphire", "truth": "sap_diffused", "answer": "lab",          "tells": ["disc_fracture"], "color": "gold"},
	"s_glass":    {"species": "sapphire", "truth": "glass",        "answer": "glass",        "tells": ["swirls", "round_bubble"]},
}

## Features that settle nothing, thrown in as distractions.
const HERRINGS := {
	"diamond": ["feather", "pinpoints"],
	"ruby": ["feather", "fingerprint"],
	"emerald": ["feather", "fingerprint", "pinpoints"],
	"sapphire": ["feather", "fingerprint", "pinpoints"],
}

## A stone on the counter.  herrings: how many settle-nothing features to add.
##   {case, species, truth, answer, features: [keys], carats, seed, color, cut, tester: "diamond"|"not"|""}
static func make_stone(case_id: String, rng: RandomNumberGenerator, herrings := 0, carats := 0.0) -> Dictionary:
	var c: Dictionary = CASES[case_id]
	var species: String = c.species
	var features: Array = (c.tells as Array).duplicate()
	var pool: Array = HERRINGS[species].duplicate()
	# Glass has no crystals in it, so no feathers or haze there either.
	if c.truth == "glass":
		pool.clear()
	for i in herrings:
		if pool.is_empty():
			break
		var k: String = pool.pop_at(rng.randi() % pool.size())
		if not features.has(k):
			features.append(k)
	var tester := ""
	if species == "diamond":
		tester = "diamond" if c.truth in ["dia_natural", "dia_lab", "moissanite"] else "not"
	return {
		"case": case_id, "species": species, "truth": c.truth, "answer": c.answer,
		"features": features, "tester": tester,
		"carats": carats if carats > 0.0 else snappedf(rng.randf_range(0.6, 2.2), 0.1),
		"seed": rng.randi() % 1000000,
		"color": GOLD if c.get("color", "") == "gold" else SPECIES[species].color,
		"cut": SPECIES[species].cut,
	}

## What a stone of this kind and weight sells for in the game, in whole tens of dollars.
static func value(kind: String, carats: float) -> int:
	return Cents.whole(KINDS[kind].per_carat * carats, 10)

## A value as the screens say it: a tiny fake rounds to nothing, which is not a price.
static func worth_words(worth: int) -> String:
	return "next to nothing" if worth <= 0 else Cents.words(worth)

static func kind_name(kind: String) -> String:
	return KINDS[kind].name

## The handbook's entries for a species: telling signs first, then the ones that settle nothing.
static func features_of(species: String) -> Array:
	var telling := []
	var other := []
	for key in FEATURES:
		var f: Dictionary = FEATURES[key]
		if species in f.species:
			(other if f.strength == "none" else telling).append(key)
	return telling + other

## A feature as it reads in one species (a round bubble settles a diamond but not a ruby).
static func strength_of(feature: String, species: String) -> String:
	var f: Dictionary = FEATURES[feature]
	if f.strength != "none" and f.points.get(species, "") == "":
		return "hint"
	return f.strength

## The first of a stone's features that is good grounds for the answer, or "" (the diamond tester or
## the plain absence of signs carried it).
static func clue_for(stone: Dictionary) -> String:
	for key in stone.features:
		if FEATURES[key].points.get(stone.species, "") == stone.answer:
			return key
	return ""
