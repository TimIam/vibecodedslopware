extends RefCounted
## The shared cartoon look of every panel and button. Use these, so the screens match.
##   const Style = preload("res://ui/style.gd")

const Touch = preload("res://ui/touch.gd")

const INK := Color("#3b2346")       # outlines and text
const CREAM := Color("#fff6ea")     # panels
const PAPER := Color("#fdeed8")     # inner cards
const PINK := Color("#ff6f9c")
const TEAL := Color("#1fae9b")
const GOLD := Color("#ffc531")
const PLUM := Color("#7b4fa3")
const GREEN := Color("#3fae5a")
const RED := Color("#e4484f")
const SOFT := Color("#8d7690")      # secondary text

static func box(fill: Color, radius := 18, border := 4, border_color := INK, pad := 14) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fill
	s.set_corner_radius_all(radius)
	s.set_border_width_all(border)
	s.border_color = border_color
	s.set_content_margin_all(pad)
	s.shadow_color = Color(0.23, 0.14, 0.27, 0.22)
	s.shadow_size = 6 if border > 0 else 0
	s.shadow_offset = Vector2(0, 4)
	s.anti_aliasing = true
	return s

static func panel(fill := CREAM, radius := 18, pad := 14) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(fill, radius, 4, INK, pad))
	return p

static func label(text: String, size := 18, color := INK, wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l

## A chunky button, at least 44 logical pixels tall so a finger can hit it.
static func button(text: String, fill := GOLD, size := 19, text_color := INK) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(48, 46)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", size)
	for name in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		b.add_theme_color_override(name, text_color)
	b.add_theme_color_override("font_disabled_color", Color(text_color, 0.45))
	b.add_theme_stylebox_override("normal", box(fill, 16, 3, INK, 10))
	# A finger leaves the pointer where it lifted, so a hover look would stick; the press has to show round it.
	var down := 0.26 if Touch.on() else 0.14
	b.add_theme_stylebox_override("hover", box(fill if Touch.on() else fill.lightened(0.18), 16, 3, INK, 10))
	b.add_theme_stylebox_override("pressed", box(fill.darkened(down), 16, 3, INK, 10))
	b.add_theme_stylebox_override("hover_pressed", box(fill.darkened(down), 16, 3, INK, 10))
	b.add_theme_stylebox_override("disabled", box(fill.lerp(CREAM, 0.6), 16, 3, Color(INK, 0.4), 10))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	return b

## Theme for the whole UI: scroll bars and tooltips.
static func theme() -> Theme:
	var t := Theme.new()
	t.default_font_size = 18
	t.set_color("font_color", "Label", INK)
	var grab := box(PLUM, 6, 0, INK, 5)
	for n in ["grabber", "grabber_highlight", "grabber_pressed"]:
		t.set_stylebox(n, "VScrollBar", grab)
	t.set_stylebox("scroll", "VScrollBar", box(Color(INK, 0.1), 6, 0, INK, 5))
	return t
