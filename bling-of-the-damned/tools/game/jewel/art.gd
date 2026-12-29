extends Control
## Drawings of stones, settings and finished pieces, in the game's flat outlined style. The static functions
## draw onto any CanvasItem; the class itself is a small picture for a card:
##   const Art = preload("res://jewel/art.gd")
##   Art.of_stone(tint, 48)        Art.of_piece(piece, 96)

const Style = preload("res://ui/style.gd")
const Jewelry = preload("res://data/jewelry.gd")

const GOLD := Color("#f2bd4a")
const SILVER := Color("#cfd4de")

var tint := Color.WHITE
var piece := {}          # {} for a loose stone

static func of_stone(colour: Color, side := 48.0) -> Control:
	var c: Control = load("res://jewel/art.gd").new()
	c.tint = colour
	c.custom_minimum_size = Vector2(side, side)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

static func of_piece(made: Dictionary, side := 96.0) -> Control:
	var c: Control = of_stone(Color(made.get("tint", "ffffff")), side)
	c.piece = made
	return c

func _draw() -> void:
	var at := size * 0.5
	var r := minf(size.x, size.y) * 0.5
	if piece.is_empty():
		stone(self, at, r * 0.92, tint)
	else:
		jewel(self, at, r, piece.set, tint, piece.get("marks", {}))

static func metal(name: String) -> Color:
	return GOLD if name == "gold" else SILVER

static func _ring_of(n: int, at: Vector2, r: float, turn: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in n:
		out.append(at + Vector2.from_angle(turn + TAU * i / n) * r)
	return out

static func _outline(ci: CanvasItem, points: PackedVector2Array, width: float, colour := Style.INK) -> void:
	var closed := points.duplicate()
	closed.append(points[0])
	ci.draw_polyline(closed, colour, width, true)

## A round stone seen from above: crown, table and facets. `turn` tips it (radians).
static func stone(ci: CanvasItem, at: Vector2, r: float, colour: Color, turn := 0.0) -> void:
	var outer := _ring_of(8, at, r, turn - PI / 8.0)
	var table := _ring_of(8, at, r * 0.55, turn - PI / 8.0)
	var width := maxf(1.0, r * 0.055)
	ci.draw_colored_polygon(outer, colour.darkened(0.12))
	for i in 8:
		var shade := colour.lightened(0.34) if i in [4, 5, 6] else (colour.darkened(0.3) if i in [0, 1, 2] else colour)
		ci.draw_colored_polygon(PackedVector2Array([outer[i], outer[(i + 1) % 8], table[(i + 1) % 8], table[i]]), shade)
		ci.draw_line(outer[i], table[i], Color(1, 1, 1, 0.45), width * 0.7, true)
	ci.draw_colored_polygon(table, colour.lightened(0.14))
	_outline(ci, table, width * 0.7, Color(1, 1, 1, 0.55))
	_outline(ci, outer, width * 1.4)
	ci.draw_circle(at + Vector2(-r * 0.2, -r * 0.24), r * 0.11, Color(1, 1, 1, 0.9))

## One claw, from the collet at `base` to its tip.
static func claw(ci: CanvasItem, base: Vector2, tip: Vector2, width: float, colour: Color, lit := false) -> void:
	ci.draw_line(base, tip, Style.INK, width * 1.55, true)
	ci.draw_circle(tip, width * 0.78, Style.INK, true, -1.0, true)
	ci.draw_line(base, tip, colour, width, true)
	ci.draw_circle(tip, width * 0.54, colour.lightened(0.45) if lit else colour, true, -1.0, true)

## Where the claws of a stone go, as angles.
static func claw_angles(n: int) -> Array:
	var out := []
	for i in n:
		out.append(-PI / 2.0 + TAU * i / n + PI / n)
	return out

## How far out a claw's tip is for how hard it has been pressed (1 is just right), in stone radiuses.
static func tip_at(push: float) -> float:
	return 1.36 - 0.48 * push

## A finished piece: the band or the chain, the stone, the small diamonds and the claws as they were left.
static func jewel(ci: CanvasItem, at: Vector2, r: float, mount: String, colour: Color, marks := {}) -> void:
	var m: Dictionary = Jewelry.MOUNTS[mount]
	var gold := metal(m.metal)
	var halo: bool = m.melee > 0
	var sr := r * (0.3 if halo else 0.36)
	var head := at + Vector2(0, -r * 0.18)
	if m.kind == "necklace":
		head = at + Vector2(0, r * 0.22)
		for side in [-1.0, 1.0]:
			var chain := PackedVector2Array()
			for i in 9:
				var t := i / 8.0
				chain.append(Vector2(at.x + side * r * 0.78 * (1.0 - t), at.y - r * 0.86 + (head.y - sr * 1.5 - at.y + r * 0.86) * t * t))
			for p in chain:
				ci.draw_circle(p, r * 0.062, Style.INK, true, -1.0, true)
				ci.draw_circle(p, r * 0.038, gold, true, -1.0, true)
		ci.draw_circle(head + Vector2(0, -sr * 1.55), r * 0.11, Style.INK, false, r * 0.085, true)
		ci.draw_circle(head + Vector2(0, -sr * 1.55), r * 0.11, gold, false, r * 0.04, true)
	else:
		var middle := at + Vector2(0, r * 0.24)
		ci.draw_circle(middle, r * 0.62, Style.INK, false, r * 0.23, true)
		ci.draw_circle(middle, r * 0.62, gold, false, r * 0.15, true)
		ci.draw_arc(middle, r * 0.65, PI * 0.15, PI * 0.45, 12, gold.lightened(0.55), r * 0.04, true)
	ci.draw_circle(head, sr * 1.12, Style.INK, true, -1.0, true)
	ci.draw_circle(head, sr * 1.03, gold.darkened(0.12), true, -1.0, true)
	if halo:
		var offsets: Array = marks.get("melee", [])
		for i in m.melee:
			var off: float = float(offsets[i]) if i < offsets.size() else 0.0
			var p: Vector2 = head + Vector2.from_angle(-PI / 2.0 + TAU * i / m.melee + off) * sr * 1.45
			ci.draw_circle(p, sr * 0.45, Style.INK, true, -1.0, true)
			ci.draw_circle(p, sr * 0.4, gold, true, -1.0, true)
			stone(ci, p, sr * 0.3, Color("#e6f6ff"), off * 2.0)
	var tilt := deg_to_rad(float(marks.get("tilt", 0.0)))
	stone(ci, head + Vector2(sin(tilt), 0) * sr * 0.6, sr, colour, tilt)
	var pushes: Array = marks.get("prongs", [])
	var angles := claw_angles(m.prongs)
	for i in m.prongs:
		var push: float = float(pushes[i]) if i < pushes.size() else 1.0
		var way := Vector2.from_angle(angles[i])
		# A halo's claws start at the collet's edge, so that they do not lie across the small diamonds.
		claw(ci, head + way * sr * (1.12 if halo else 1.4), head + way * sr * tip_at(push), sr * 0.2, gold)
