extends RefCounted
## The toy notes and coins, seen from straight above. Drawn in code, so they stay sharp at any size.

const Style = preload("res://ui/style.gd")

const NOTE := Vector2(124, 64)
const COIN_R := {5: 30.0, 1: 25.0}
const PAPER := {50: Color("#ffabc4"), 20: Color("#a8dfa0"), 10: Color("#a6d5f5")}
const METAL := {5: Color("#ffc531"), 1: Color("#dcdfea")}
## How far up a stack each one raises the next.
const THICK_NOTE := 5.0
const THICK_COIN := 6.0

static var _boxes := {}

static func is_note(value: int) -> bool:
	return value >= 10

static func thickness(value: int) -> float:
	return THICK_NOTE if is_note(value) else THICK_COIN

## True if `at`, measured from the middle of a note or coin turned by `rot`, is on it (or `slack` off it).
static func covers(value: int, at: Vector2, rot: float, slack := 6.0) -> bool:
	if not is_note(value):
		return at.length() <= COIN_R[value] + slack
	var p := at.rotated(-rot).abs()
	return p.x <= NOTE.x * 0.5 + slack and p.y <= NOTE.y * 0.5 + slack

## Its shadow on whatever is under it; further off and fainter the higher it is held.
static func shadow(ci: CanvasItem, value: int, at: Vector2, rot: float, size: float, lift: float) -> void:
	ci.draw_set_transform(at + Vector2(3.0 + lift * 0.45, 5.0 + lift * 0.8), rot, Vector2.ONE * size)
	var color := Color(Style.INK, clampf(0.3 - lift * 0.004, 0.14, 0.3))
	if is_note(value):
		ci.draw_style_box(_box("shade%.2f" % color.a, color, 9, 0, color), Rect2(-NOTE * 0.5, NOTE))
	else:
		ci.draw_circle(Vector2.ZERO, COIN_R[value], color, true, -1.0, true)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

static func draw(ci: Control, value: int, at: Vector2, rot := 0.0, size := Vector2.ONE, words := true) -> void:
	ci.draw_set_transform(at, rot, size)
	if is_note(value):
		_note(ci, value, words)
	else:
		_coin(ci, value, words)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

static func _note(ci: Control, value: int, words: bool) -> void:
	var paper: Color = PAPER[value]
	ci.draw_style_box(_box("note%d" % value, paper, 9, 3, Style.INK), Rect2(-NOTE * 0.5, NOTE))
	var inner := Rect2(-NOTE * 0.5, NOTE).grow(-7.0)
	ci.draw_style_box(_box("frame%d" % value, Color(1, 1, 1, 0.0), 5, 2, paper.darkened(0.3)), inner)
	ci.draw_circle(Vector2.ZERO, 22.0, paper.lightened(0.55), true, -1.0, true)
	ci.draw_arc(Vector2.ZERO, 22.0, 0.0, TAU, 32, paper.darkened(0.3), 2.0, true)
	# A little gem each side of the middle.
	for x in [-39.0, 39.0]:
		var gem := PackedVector2Array([Vector2(x - 8, -3), Vector2(x - 4, -9), Vector2(x + 4, -9), Vector2(x + 8, -3),
			Vector2(x, 9)])
		ci.draw_colored_polygon(gem, paper.darkened(0.22))
	if not words:
		return
	_word(ci, str(value), Vector2(0, 0), 27, Style.INK)
	_word(ci, "$", Vector2(-49, -20), 14, Style.INK)
	_word(ci, "$", Vector2(49, 20), 14, Style.INK)

static func _coin(ci: Control, value: int, words: bool) -> void:
	var metal: Color = METAL[value]
	var r: float = COIN_R[value]
	# The edge shows below the face.
	ci.draw_circle(Vector2(0, 5), r, Style.INK, true, -1.0, true)
	ci.draw_circle(Vector2(0, 3), r - 2.0, metal.darkened(0.35), true, -1.0, true)
	ci.draw_circle(Vector2.ZERO, r, Style.INK, true, -1.0, true)
	ci.draw_circle(Vector2.ZERO, r - 3.0, metal, true, -1.0, true)
	ci.draw_arc(Vector2.ZERO, r - 8.0, 0.0, TAU, 32, metal.darkened(0.2), 2.5, true)
	ci.draw_arc(Vector2.ZERO, r - 5.0, PI * 1.05, PI * 1.45, 10, Color(1, 1, 1, 0.8), 3.0, true)
	if words:
		_word(ci, "$%d" % value, Vector2.ZERO, int(r * 0.74), Style.INK)

## A word with its middle at `at`.
static func _word(ci: Control, text: String, at: Vector2, size: int, color: Color) -> void:
	var font := ci.get_theme_default_font()
	var wide := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	var base := (font.get_ascent(size) - font.get_descent(size)) * 0.5
	var from := at + Vector2(-wide * 0.5, base)
	# Stamped twice, a touch apart, for a heavy toy-money figure.
	ci.draw_string(font, from, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)
	ci.draw_string(font, from + Vector2(0.9, 0), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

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
