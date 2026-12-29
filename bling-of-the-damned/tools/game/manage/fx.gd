extends Control
## The office's little celebrations: confetti, bills, twinkles, "-25g" floating up, one line of news.

const Style = preload("res://ui/style.gd")

const COLOURS := [Color("#e0aa45"), Color("#b5382f"), Color("#2f7d4f"), Color("#5c3a21"), Color("#6fc3ff")]
const SAY_FOR := 2.2
const BILL := Color("#8fc98a")

var news_area := Rect2(0, 80, 400, 50)    # the line of news covers this: no button or card is in it
var _bits: Array = []        # {pos, vel, color, life, size, spin, kind}
var _twinkles: Array = []    # {pos, life, size}  life counts down from above 0.5 while it waits
var _floats: Array = []      # {pos, text, color, life}
var _news: PanelContainer
var _words: Label
var _news_left := 0.0
var _rng := RandomNumberGenerator.new()

func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_news = PanelContainer.new()
	_news.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_news.add_theme_stylebox_override("panel", Style.box(Color("#f0cf74"), 12, 3, Style.INK, 6))
	_words = Style.label("", 17, Style.INK, true)
	_words.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_words.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_news.add_child(_words)
	_news.visible = false
	add_child(_news)
	set_process(false)

func say(text: String) -> void:
	_words.text = text
	_news_left = SAY_FOR
	_news.visible = true
	_news.modulate.a = 1.0
	_place()
	set_process(true)

func news() -> String:
	return _words.text if _news.visible else ""

func burst(at: Vector2, count := 22) -> void:
	for i in count:
		var a := _rng.randf_range(-PI * 1.08, PI * 0.08)
		var kind := "bill" if i % 7 == 3 else ("star" if i % 4 == 1 else "paper")
		_bits.append({"pos": at, "vel": Vector2(cos(a), sin(a)) * _rng.randf_range(120.0, 380.0),
			"color": COLOURS[_rng.randi() % COLOURS.size()], "life": _rng.randf_range(0.6, 1.2),
			"size": _rng.randf_range(6.0, 12.0), "spin": _rng.randf() * TAU, "kind": kind})
	set_process(true)

## A few little stars winking where something new has arrived.
func twinkle(at: Vector2, spread := 34.0, delay := 0.0) -> void:
	for i in 4:
		_twinkles.append({"pos": at + Vector2(_rng.randf_range(-spread, spread), _rng.randf_range(-spread, spread)),
			"life": 0.6 + delay + i * 0.09, "size": _rng.randf_range(7.0, 13.0)})
	set_process(true)

func rise(at: Vector2, text: String, color: Color) -> void:
	_floats.append({"pos": at, "text": text, "color": color, "life": 1.2})
	set_process(true)

func stop() -> void:
	_bits.clear()
	_twinkles.clear()
	_floats.clear()
	_news.visible = false
	_news_left = 0.0
	set_process(false)
	queue_redraw()

## Over the whole of news_area; a message too tall for it grows upwards, away from the tabs.
func _place() -> void:
	_words.custom_minimum_size.x = maxf(120.0, news_area.size.x - 12.0)
	_news.custom_minimum_size = news_area.size
	_news.reset_size()
	_news.position = Vector2(news_area.position.x, maxf(4.0, news_area.end.y - _news.size.y))

func _process(delta: float) -> void:
	delta = minf(delta, 0.05)    # a hitch must not swallow the whole party
	for b in _bits:
		b.life -= delta
		b.vel.y += 640.0 * delta
		b.vel.x *= 1.0 - 1.2 * delta
		b.pos += b.vel * delta
		b.spin += delta * 8.0
	_bits = _bits.filter(func(b): return b.life > 0.0)
	for t in _twinkles:
		t.life -= delta
	_twinkles = _twinkles.filter(func(t): return t.life > 0.0)
	for f in _floats:
		f.life -= delta
		f.pos.y -= 55.0 * delta
	_floats = _floats.filter(func(f): return f.life > 0.0)
	if _news.visible:
		_news_left -= delta
		_news.modulate.a = clampf(_news_left / 0.4, 0.0, 1.0)
		_place()
		if _news_left <= 0.0:
			_news.visible = false
	queue_redraw()
	if _bits.is_empty() and _twinkles.is_empty() and _floats.is_empty() and not _news.visible:
		set_process(false)

func _star(at: Vector2, r: float, color: Color, turn := 0.0) -> void:
	if r < 2.0:    # too small to be cut into triangles
		return
	var p := PackedVector2Array()
	for i in 8:
		var a := turn + i * PI / 4.0
		p.append(at + Vector2(cos(a), sin(a)) * (r if i % 2 == 0 else r * 0.34))
	draw_colored_polygon(p, color)
	p.append(p[0])
	draw_polyline(p, Color(Style.INK, color.a * 0.8), 1.5, true)

func _draw() -> void:
	for b in _bits:
		var s: float = b.size
		var alpha := minf(1.0, b.life * 2.5)
		if b.kind == "bill":    # fluttering down, flat side and edge
			draw_set_transform(b.pos, sin(b.spin * 0.5) * 0.5, Vector2(1.0, maxf(0.25, absf(cos(b.spin)))))
			draw_rect(Rect2(-s, -s * 0.55, s * 2.0, s * 1.1), Color(Style.INK, alpha))
			draw_rect(Rect2(-s * 0.84, -s * 0.4, s * 1.68, s * 0.8), Color(BILL, alpha))
			draw_circle(Vector2.ZERO, s * 0.24, Color(Style.INK, alpha * 0.6))
		elif b.kind == "star":
			draw_set_transform(Vector2.ZERO)
			_star(b.pos, s, Color(b.color, alpha), b.spin * 0.4)
		else:
			draw_set_transform(b.pos, b.spin)
			draw_rect(Rect2(-s * 0.5, -s * 0.35, s, s * 0.7), Color(b.color, alpha))
	draw_set_transform(Vector2.ZERO)
	for t in _twinkles:
		if t.life < 0.6:
			var k := sin(PI * t.life / 0.6)
			_star(t.pos, t.size * k, Color(1.0, 0.97, 0.75, minf(1.0, k * 1.5)))
	var font := ThemeDB.fallback_font
	for f in _floats:
		var alpha := minf(1.0, f.life * 2.0)
		var width := font.get_string_size(f.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 28).x
		var at := Vector2(clampf(f.pos.x - width * 0.5, 4.0, maxf(4.0, size.x - width - 4.0)), f.pos.y)
		draw_string_outline(font, at, f.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 28, 9, Color(1, 1, 1, alpha))
		draw_string(font, at, f.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color(f.color, alpha))
