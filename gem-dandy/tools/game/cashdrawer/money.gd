extends RefCounted
## Toy American bills, seen from straight above: our own cartoon drawing, not a copy of a real one. Mostly
## green and cream, a portrait in an oval, the value in the corners and a tint of its own for each value.
## Prices are whole dollars, so there are no coins. Drawn in code, so they stay sharp at any size.

const Style = preload("res://ui/style.gd")

## Every bill there is, biggest first. The drawer has no place for a hundred: only a customer brings one.
const VALUES := [100, 50, 20, 10, 5, 1]
const BILL := Vector2(132, 60)
## How far up a stack each one raises the next.
const THICK := 5.0

const PAPER := Color("#c3e0ae")     # the green margin
const CREAM := Color("#fbf6dc")
const PRINT := Color("#2f6b45")     # the green everything is printed in
const TINT := {100: Color("#7cc0f2"), 50: Color("#f784a8"), 20: Color("#f5d33f"), 10: Color("#f79c48"),
	5: Color("#bd9ae8"), 1: Color("#a9d69a")}
## The portrait's oval: where its middle is and how far it reaches.
const OVAL_AT := Vector2(0, 3)
const OVAL := Vector2(15.5, 18.5)

static var _boxes := {}

## The bills that make up `amount`, biggest first.
static func bills_for(amount: int) -> Array:
	var out := []
	for value in VALUES:
		while amount >= value:
			out.append(value)
			amount -= value
	return out

## True if `at`, measured from the middle of a bill turned by `rot`, is on it (or `slack` off it).
static func covers(at: Vector2, rot: float, slack := 6.0) -> bool:
	var p := at.rotated(-rot).abs()
	return p.x <= BILL.x * 0.5 + slack and p.y <= BILL.y * 0.5 + slack

## Its shadow on whatever is under it; further off and fainter the higher it is held.
static func shadow(ci: CanvasItem, at: Vector2, rot: float, size: float, lift: float) -> void:
	ci.draw_set_transform(at + Vector2(3.0 + lift * 0.45, 5.0 + lift * 0.8), rot, Vector2.ONE * size)
	var color := Color(Style.INK, clampf(0.3 - lift * 0.004, 0.14, 0.3))
	ci.draw_style_box(_box("shade%.2f" % color.a, color, 7, 0, color), Rect2(-BILL * 0.5, BILL))
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## One bill. `words` is off for those lying under another, where only the edges and the middle are seen.
static func draw(ci: Control, value: int, at: Vector2, rot := 0.0, size := Vector2.ONE, words := true) -> void:
	ci.draw_set_transform(at, rot, size)
	var tint: Color = TINT[value]
	var whole := Rect2(-BILL * 0.5, BILL)
	ci.draw_style_box(_box("bill", PAPER, 7, 3, Style.INK), whole)
	ci.draw_style_box(_box("field%d" % value, CREAM.lerp(tint, 0.42), 4, 2, PRINT), whole.grow(-5.5))
	_portrait(ci, words)
	if words:
		_printing(ci, value, tint)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## Somebody in a curly wig, in green on cream. Nobody who ever lived.
static func _portrait(ci: Control, face: bool) -> void:
	var oval := _ellipse(OVAL_AT, OVAL, 0.0, TAU, 28)
	ci.draw_colored_polygon(oval, CREAM)
	if face:
		var coat := _ellipse(OVAL_AT, OVAL, PI * 0.13, PI * 0.87, 12)
		coat.append(Vector2(-7, 9))
		coat.append(Vector2(7, 9))
		ci.draw_colored_polygon(coat, PRINT)
		ci.draw_colored_polygon(PackedVector2Array([Vector2(-5, 8), Vector2(5, 8), Vector2(0, 17)]), CREAM)
		var hair := PRINT.lerp(CREAM, 0.42)
		for curl in [[Vector2(0, -6), 7.0], [Vector2(-7, -3), 4.6], [Vector2(7, -3), 4.6], [Vector2(-8, 3), 4.0],
				[Vector2(8, 3), 4.0]]:
			ci.draw_circle(curl[0], curl[1], hair, true, -1.0, true)
		ci.draw_circle(Vector2(0, 1), 7.0, PRINT.lerp(CREAM, 0.82), true, -1.0, true)
		ci.draw_arc(Vector2(0, 1), 7.0, 0.1, PI - 0.1, 14, PRINT, 1.2, true)
		for x in [-2.7, 2.7]:
			ci.draw_circle(Vector2(x, 0), 1.2, PRINT, true, -1.0, true)
		ci.draw_arc(Vector2(0, 2), 3.0, 0.5, PI - 0.5, 8, PRINT, 1.2, true)
	oval.append(oval[0])
	ci.draw_polyline(oval, PRINT, 2.5, true)

static func _printing(ci: Control, value: int, tint: Color) -> void:
	_word(ci, "UNITED STATES", Vector2(0, -20), 7, PRINT, false)
	# The green seal on one side, a little gem in the bill's own colour on the other.
	ci.draw_circle(Vector2(-32, 1), 9.5, PRINT, true, -1.0, true)
	ci.draw_arc(Vector2(-32, 1), 7.0, 0.0, TAU, 20, CREAM, 1.0, true)
	_word(ci, "$", Vector2(-32, 1), 11, CREAM)
	var gem := PackedVector2Array([Vector2(25, -5), Vector2(29, -10), Vector2(37, -10), Vector2(41, -5), Vector2(33, 5)])
	ci.draw_colored_polygon(gem, tint.darkened(0.12))
	gem.append(gem[0])
	ci.draw_polyline(gem, PRINT, 1.5, true)
	# The value in every corner, and big on its own colour at the bottom right.
	var figure := str(value)
	var small := 12 if value >= 100 else 14
	_word(ci, figure, Vector2(-49, -16), small, Style.INK)
	_word(ci, figure, Vector2(49, -16), small, Style.INK)
	_word(ci, figure, Vector2(-49, 16), small, Style.INK)
	var badge := Rect2(29, 6, 33, 20)
	ci.draw_style_box(_box("badge%d" % value, tint, 5, 2, Style.INK), badge)
	_word(ci, figure, badge.get_center(), 15 if value >= 100 else 18, Style.INK)

static func _ellipse(at: Vector2, reach: Vector2, from: float, to: float, steps: int) -> PackedVector2Array:
	var out := PackedVector2Array()
	# A whole turn must not end on the point it began with: a polygon cannot have one twice.
	var count := steps if to - from >= TAU else steps + 1
	for i in count:
		var a := lerpf(from, to, float(i) / steps)
		out.append(at + Vector2(cos(a), sin(a)) * reach)
	return out

## A word with its middle at `at`.
static func _word(ci: Control, text: String, at: Vector2, size: int, color: Color, heavy := true) -> void:
	var font := ci.get_theme_default_font()
	var wide := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	var base := (font.get_ascent(size) - font.get_descent(size)) * 0.5
	var from := at + Vector2(-wide * 0.5, base)
	ci.draw_string(font, from, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)
	# Stamped twice, a touch apart, for a heavy toy-money figure.
	if heavy:
		ci.draw_string(font, from + Vector2(0.7, 0), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

static func _box(key: String, fill: Color, radius: int, border: int, edge: Color) -> StyleBoxFlat:
	if not _boxes.has(key):
		var s := StyleBoxFlat.new()
		s.bg_color = fill
		s.set_corner_radius_all(radius)
		s.set_border_width_all(border)
		s.border_color = edge
		s.anti_aliasing = true
		_boxes[key] = s
	return _boxes[key]
