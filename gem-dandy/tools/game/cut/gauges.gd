extends Control
## The three little read-outs of the cutting desk. kind: "dial" (angle or depth), "pips" (one per facet)
## or "shine" (the score so far, with the quality marks).

const Style = preload("res://ui/style.gd")
const Business = preload("res://data/business.gd")

var desk: Control        # cutting.gd
var kind := "dial"

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE

static func facet_colour(s: float) -> Color:
	if s >= 0.9:
		return Style.GREEN
	if s >= 0.7:
		return Style.GOLD
	if s >= 0.45:
		return Style.PINK
	return Style.RED

func _bar(r: Rect2, fill: Color, radius: int, border := 3) -> void:
	var s := Style.box(fill, radius, border, Style.INK, 0)
	s.shadow_size = 0
	draw_style_box(s, r)

func _draw() -> void:
	if desk == null or desk.phase == "":
		return
	if kind == "pips":
		_draw_pips()
	elif kind == "shine":
		_draw_shine()
	else:
		_draw_dial()

func _draw_pips() -> void:
	var n: int = desk.facets
	var step := minf(26.0, size.x / maxf(1.0, n))
	var r := minf(step * 0.46, size.y * 0.46)
	var x := (size.x - step * n) * 0.5 + step * 0.5
	for i in n:
		var c := Vector2(x + i * step, size.y * 0.5)
		var colour := Color(1, 1, 1, 0.25)
		var here: bool = i == desk.facet and desk.phase != "reveal"
		if i < desk.facet_scores.size():
			colour = facet_colour(desk.facet_scores[i])
		elif here:
			colour = Color.WHITE
		var k := r * (1.15 if here else 0.9)
		var pts := PackedVector2Array([c + Vector2(0, -k), c + Vector2(k, 0), c + Vector2(0, k), c + Vector2(-k, 0)])
		if desk.cut == "cabochon":
			# A dome is smoothed, not faceted: round marks.
			pts = PackedVector2Array()
			for j in 16:
				pts.append(c + Vector2.from_angle(j * TAU / 16.0) * k * 0.9)
		draw_colored_polygon(pts, colour)
		pts.append(pts[0])
		draw_polyline(pts, Style.INK, 2.5, true)

func _draw_dial() -> void:
	if desk.phase == "reveal":
		return
	var grind: bool = desk.phase == "grind" or (desk.phase == "turn")
	var r := Rect2(4, 10, size.x - 8, size.y - 14)
	_bar(r, Style.CREAM, 14)
	var inner := r.grow(-5)
	var target: float = desk.depth_target if grind else desk.aim_target
	var half: float = desk.zone * 0.5
	var at: float = desk.depth if grind else desk.needle
	if grind and at > 0.005:
		var fill: Color = Style.GOLD if at < target - half else (Style.TEAL if at <= target + half else Style.RED)
		draw_rect(Rect2(inner.position, Vector2(inner.size.x * minf(1.0, at), inner.size.y)), Color(fill, 0.55))
	var lo := clampf(target - half, 0.0, 1.0)
	var hi := clampf(target + half, 0.0, 1.0)
	draw_rect(Rect2(inner.position.x + inner.size.x * lo, inner.position.y, inner.size.x * (hi - lo), inner.size.y), Color(Style.GREEN, 0.75))
	var core := half * 0.35
	draw_rect(Rect2(inner.position.x + inner.size.x * (target - core), inner.position.y, inner.size.x * core * 2.0, inner.size.y), Color(0.75, 1.0, 0.6, 0.9))
	var font := ThemeDB.fallback_font
	var word := "DEPTH" if grind else "ANGLE"
	var word_x := inner.position.x + 8 if target > 0.4 else inner.end.x - 62
	draw_string(font, Vector2(word_x, inner.get_center().y + 5), word, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(Style.INK, 0.6))
	if desk.phase == "look":
		# How far off it was: a line from the needle to the middle of the green.
		var hit: Color = Style.GREEN if absf(at - target) <= half else Style.RED
		var from := inner.position.x + inner.size.x * clampf(at, 0.0, 1.0)
		draw_line(Vector2(from, inner.get_center().y), Vector2(inner.position.x + inner.size.x * target, inner.get_center().y), hit.darkened(0.35), 4.0)
		var frame := Style.box(Color.TRANSPARENT, 14, 5, hit, 0)
		frame.draw_center = false
		frame.shadow_size = 0
		draw_style_box(frame, r.grow(2))
	var x := inner.position.x + inner.size.x * clampf(at, 0.0, 1.0)
	draw_line(Vector2(x, r.position.y - 2), Vector2(x, r.end.y + 2), Style.INK, 7.0)
	draw_line(Vector2(x, r.position.y), Vector2(x, r.end.y), Style.PINK, 3.0)
	draw_colored_polygon(PackedVector2Array([Vector2(x - 10, 0), Vector2(x + 10, 0), Vector2(x, 14)]), Style.INK)

func _draw_shine() -> void:
	var r := Rect2(4, 2, size.x - 8, size.y - 4)
	_bar(r, Color("#5b3a6b"), 9)
	var inner := r.grow(-4)
	var score: float = desk.score()
	if not desk.facet_scores.is_empty() and score > 0.01:
		draw_rect(Rect2(inner.position, Vector2(inner.size.x * score, inner.size.y)), facet_colour(score))
	if desk.practice:
		var x := inner.position.x + inner.size.x * Business.LESSON_PASS
		draw_line(Vector2(x, r.position.y), Vector2(x, r.end.y), Color.WHITE, 4.0)
		return
	for q in Business.QUALITY:
		if q.at > 0.0:
			var x: float = inner.position.x + inner.size.x * q.at
			draw_line(Vector2(x, r.position.y + 2), Vector2(x, r.end.y - 2), Color(1, 1, 1, 0.75), 2.0)
