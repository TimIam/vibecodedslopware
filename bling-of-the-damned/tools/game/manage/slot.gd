extends Button
## One place in the display cabinet: a piece on its velvet cushion with a price tag, or an empty
## place showing what the supplier has for it.

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Icons = preload("res://manage/icons.gd")
const Business = preload("res://data/business.gd")

var piece: Dictionary
var state := "full"          # full, picked, empty, short (the till cannot pay for it)
var tag := ""                # the words on the price tag
var art: Control

func _init(shown: Dictionary, how: String, price: String) -> void:
	piece = shown
	state = how
	tag = price
	focus_mode = Control.FOCUS_NONE
	mouse_filter = Control.MOUSE_FILTER_PASS
	for n in ["normal", "hover", "pressed", "disabled", "hover_pressed", "focus"]:
		add_theme_stylebox_override(n, StyleBoxEmpty.new())
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	art = Icons.new(piece.kind, Gems.SPECIES[piece.species].color, 40)
	art.wear = Business.wear(piece)
	art.custom_minimum_size = Vector2.ZERO
	if state == "empty" or state == "short":
		art.modulate = Color(1, 1, 1, 0.45)
	add_child(art)
	resized.connect(_place)
	mouse_entered.connect(queue_redraw)
	mouse_exited.connect(queue_redraw)
	button_down.connect(queue_redraw)
	button_up.connect(queue_redraw)

func _text_room() -> float:
	return 76.0 if _three_lines() else 61.0

## The name in as many lines as there is room for: what it is last, and "halo ring" kept together, so that
## a handmade piece's longer name never runs under its price.
func _words() -> PackedStringArray:
	var words: PackedStringArray = String(piece.name).split(" ")
	if words.size() < 3:
		return words
	var tail := 2 if String(piece.name).ends_with(" halo ring") else 1
	var head := words.slice(0, words.size() - tail)
	var last := " ".join(words.slice(words.size() - tail))
	if not _three_lines() or head.size() < 2:
		return PackedStringArray([" ".join(head), last])
	return PackedStringArray([" ".join(head.slice(0, head.size() - 1)), head[head.size() - 1], last])

func _three_lines() -> bool:
	return size.x < 160.0

func _place() -> void:
	var side := clampf(minf(size.y - _text_room() - 13.0, size.x - 12.0), 24.0, 112.0)
	art.size = Vector2(side, side)
	art.position = Vector2((size.x - side) * 0.5, 3.0 + maxf(0.0, size.y - _text_room() - 13.0 - side) * 0.55)
	art.pivot_offset = art.size * 0.5
	queue_redraw()

## A new arrival drops into its place.
func pop(delay := 0.0) -> void:
	art.scale = Vector2(0.2, 0.2)
	var t := create_tween()
	t.tween_property(art, "scale", Vector2.ONE, 0.42).set_delay(delay).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

func _round(fill: Color, radius: int, border := 0, edge := Style.INK) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fill
	s.set_corner_radius_all(radius)
	s.set_border_width_all(border)
	s.border_color = edge
	s.anti_aliasing = true
	return s

func _draw() -> void:
	var empty := state == "empty" or state == "short"
	var lit := is_hovered() and not disabled
	var all := Rect2(Vector2(1, 1), size - Vector2(2, 2))
	if state == "picked":
		draw_style_box(_round(Color(1.0, 0.86, 0.35, 0.34), 14, 3, Style.GOLD), all)
	elif lit:
		draw_style_box(_round(Color(1, 1, 1, 0.13), 14), all)
	var centre := art.position + art.size * 0.5
	if empty:
		_dashes(Rect2(5, 5, size.x - 10, size.y - 10), Color(1, 1, 1, 0.34 if state == "empty" else 0.2))
	else:
		# A soft light from above and a cushion to sit on.
		draw_circle(centre, art.size.x * 0.56, Color(1, 0.95, 0.85, 0.09))
		draw_circle(centre, art.size.x * 0.36, Color(1, 0.95, 0.85, 0.10))
		var foot := Vector2(centre.x, art.position.y + art.size.y * 0.9)
		draw_set_transform(foot, 0.0, Vector2(1.0, 0.3))
		draw_circle(Vector2(0, 5), art.size.x * 0.46, Color(0, 0, 0, 0.28))
		draw_circle(Vector2.ZERO, art.size.x * 0.44, Color("#8a3a2a"))
		draw_set_transform(Vector2.ZERO)
	var font := ThemeDB.fallback_font
	var lines := _words()
	var y := size.y - _text_room() + 11.0
	var ink := Color("#f1e2c0") if not empty else Color(1, 0.96, 0.9, 0.7)
	for line in lines:
		var s := 14
		while s > 10 and font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, s).x > size.x - 8.0:
			s -= 1
		draw_string(font, Vector2(2, y), line, HORIZONTAL_ALIGNMENT_CENTER, size.x - 4.0, s, ink)
		y += 15.0
	_tag()

func _tag() -> void:
	var font := ThemeDB.fallback_font
	var s := 17
	while s > 11 and font.get_string_size(tag, HORIZONTAL_ALIGNMENT_LEFT, -1, s).x > size.x - 18.0:
		s -= 1
	var w := font.get_string_size(tag, HORIZONTAL_ALIGNMENT_LEFT, -1, s).x + 18.0
	var r := Rect2((size.x - w) * 0.5, size.y - 27.0, w, 23.0)
	var fill := Color("#f1e2b2")
	var ink := Style.INK
	if state == "empty":
		fill = Style.GREEN if not is_hovered() else Style.GREEN.lightened(0.15)
		ink = Color.WHITE
	elif state == "short":
		fill = Color("#e8dac0")
		ink = Color("#a02a32")
	draw_style_box(_round(fill, 11, 2), r)
	draw_string(font, Vector2(r.position.x, r.position.y + 17.5), tag, HORIZONTAL_ALIGNMENT_CENTER, r.size.x, s, ink)

func _dashes(r: Rect2, colour: Color) -> void:
	var corners := [r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y), r.position]
	for i in 4:
		draw_dashed_line(corners[i], corners[i + 1], colour, 2.0, 7.0)
