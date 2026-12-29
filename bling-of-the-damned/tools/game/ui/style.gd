extends RefCounted
## The look of every panel and button, after the MMO's (aisle-of-the-damned/css): parchment in brass
## frames, dark wood bars, engraved capitals for headings. Use these, so the screens match.
##   const Style = preload("res://ui/style.gd")

const Touch = preload("res://ui/touch.gd")

const INK := Color("#2a1a10")       # outlines and text
const CREAM := Color("#ecdcb2")     # parchment panels
const PAPER := Color("#dcc592")     # inner cards
const PINK := Color("#b5382f")      # sealing wax
const TEAL := Color("#2f7d4f")
const GOLD := Color("#e0aa45")
const PLUM := Color("#6a1c14")      # headings
const GREEN := Color("#3d7a30")
const RED := Color("#b3271e")
const PURPLE := Color("#5b3a78")    # magic
const SOFT := Color("#6b5536")      # secondary text
const WOOD := Color("#23160d")      # the dark bars
const LIGHT := Color("#f4e6c2")     # text on them

const TITLE := "res://assets/fonts/cinzel-600.woff2"
const TEXT := "res://assets/fonts/barlow600.woff2"
const HEADING_FROM := 24            # this size and up is engraved

static var _plates := {}

static func box(fill: Color, radius := 18, border := 4, border_color := INK, pad := 14) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fill
	s.set_corner_radius_all(mini(radius, 7))
	s.set_border_width_all(mini(border, 3))
	s.border_color = border_color
	s.set_content_margin_all(pad)
	s.shadow_color = Color(0.08, 0.045, 0.02, 0.3)
	s.shadow_size = 5 if border > 0 else 0
	s.shadow_offset = Vector2(0, 3)
	s.anti_aliasing = true
	return s

## A sheet of `fill` in a frame of brass with a dark line either side of it, drawn once and stretched.
static func plate(fill: Color, pad := 14, raised := false) -> StyleBoxTexture:
	var key := "%s|%s" % [fill.to_html(), raised]
	if not _plates.has(key):
		_plates[key] = _draw_plate(fill, raised)
	var s := StyleBoxTexture.new()
	s.texture = _plates[key]
	s.set_texture_margin_all(12)
	s.set_content_margin_all(pad)
	s.set_expand_margin_all(1)
	return s

static func _draw_plate(fill: Color, raised: bool) -> ImageTexture:
	var wide := 64
	var image := Image.create(wide, wide, false, Image.FORMAT_RGBA8)
	var bright := Color("#f8e2a0")
	var brass := Color("#b98a3c")
	var deep := Color("#6b4716")
	var frame := 3.0 if raised else 4.0
	for y in wide:
		for x in wide:
			# How far inside the rounded outline this point is.
			var q := Vector2(absf(x + 0.5 - 32.0), absf(y + 0.5 - 32.0)) - Vector2.ONE * 25.0
			var inside := 7.0 - Vector2(maxf(q.x, 0.0), maxf(q.y, 0.0)).length() - minf(maxf(q.x, q.y), 0.0)
			var c := fill
			if inside < 1.6:
				c = Color("#140b05")
			elif inside < 1.6 + frame:
				var turn := float(x + y) / (2.0 * wide)
				c = bright.lerp(brass, clampf(turn * 2.4, 0.0, 1.0)).lerp(deep, clampf(turn * 2.0 - 1.0, 0.0, 1.0) * 0.8)
				c = c.lightened(0.18) if inside < 2.8 else c
			elif inside < 2.8 + frame:
				c = Color("#3a2410")
			elif raised:
				c = fill.lightened(0.16) if y < 14 else fill.lerp(fill.darkened(0.16), (y - 14) / 50.0)
			else:
				c = fill.lerp(fill.darkened(0.16), clampf((14.0 - inside) / 9.0, 0.0, 1.0) * 0.8)
			c.a = clampf(inside + 0.5, 0.0, 1.0)
			image.set_pixel(x, y, c)
	return ImageTexture.create_from_image(image)

static func panel(fill := CREAM, _radius := 18, pad := 14) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", plate(fill, pad + 2))
	return p

static func font(path: String) -> Font:
	return load(path) if ResourceLoader.exists(path) else ThemeDB.fallback_font

static func label(text: String, size := 18, color := INK, wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if size >= HEADING_FROM:
		l.add_theme_font_override("font", font(TITLE))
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
	b.add_theme_color_override("font_disabled_color", Color(text_color, 0.55) if text_color == INK else Color(INK, 0.55))
	b.add_theme_stylebox_override("normal", plate(fill, 10, true))
	# A finger leaves the pointer where it lifted, so a hover look would stick; the press has to show round it.
	var down := 0.3 if Touch.on() else 0.18
	b.add_theme_stylebox_override("hover", plate(fill if Touch.on() else fill.lightened(0.14), 10, true))
	b.add_theme_stylebox_override("pressed", plate(fill.darkened(down), 10, true))
	b.add_theme_stylebox_override("hover_pressed", plate(fill.darkened(down), 10, true))
	b.add_theme_stylebox_override("disabled", box(fill.lerp(CREAM, 0.7), 16, 2, Color(INK, 0.4), 10))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	return b

## Theme for the whole UI: the typeface, scroll bars and tooltips.
static func theme() -> Theme:
	var t := Theme.new()
	t.default_font = font(TEXT)
	t.default_font_size = 18
	t.set_color("font_color", "Label", INK)
	var grab := box(PLUM, 6, 0, INK, 5)
	for n in ["grabber", "grabber_highlight", "grabber_pressed"]:
		t.set_stylebox(n, "VScrollBar", grab)
	t.set_stylebox("scroll", "VScrollBar", box(Color(INK, 0.15), 6, 0, INK, 5))
	return t
