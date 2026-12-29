extends RefCounted
## A finished stone, kept as it came off the wheel, so a card can show the very same one (portrait.gd).
## It answers what bench.gd asks of the cutting desk when it draws the reveal.

const Business = preload("res://data/business.gd")

var phase := "reveal"
var cut := "cabochon"
var species := "ruby"
var practice := false
var habit := "glass"
var axis := Vector3.RIGHT
var pivot_y := 0.0
var stone: Array = []
var preview: Array = []
var facet_scores: Array = []
var facets := 0
var work: Array = []
var grinding := false
var final_score := 0.0
var colour := Color.WHITE

static func of(desk: Control, score: float) -> RefCounted:
	var k = load("res://cut/keepsake.gd").new()
	for what in ["cut", "species", "practice", "habit", "axis", "pivot_y", "stone", "facets"]:
		k.set(what, desk.get(what))
	k.facet_scores = desk.facet_scores.duplicate()
	k.work = desk.work.duplicate(true)
	k.final_score = score
	k.colour = desk.stone_colour()
	return k

func stone_colour() -> Color:
	return colour

func gloss() -> float:
	return 1.0 - 0.85 * Business.wear_for(final_score)
