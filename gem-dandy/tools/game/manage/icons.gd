extends Control
## Little drawn pictures for the office: jewelry, cuts, tools, shop fittings, staff. No image files.
##   Icons.new("ring", Gems.SPECIES.ruby.color, 48)

const Style = preload("res://ui/style.gd")

const WOOD := Color("#c98a54")
const METAL := Color("#c9cfe0")
const LEAF := Color("#4cbb6a")
const BILL := Color("#8fc98a")

var what := ""
var tint := Color.WHITE
var wear := 0.0              # a badly cut stone: dull and cracked (Business.wear)
var level := 0               # "pips": how many stars of five are filled; "level": the number on the star

func _init(picture := "", colour := Color("#ff6f9c"), side := 48.0) -> void:
	what = picture
	tint = colour
	custom_minimum_size = Vector2(side, side)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)

# Everything below is drawn in a 100 x 100 box, centred in the control.

func _draw() -> void:
	if what == "pips":
		_pips()
		return
	var s := minf(size.x, size.y) / 100.0
	draw_set_transform((size - Vector2(100, 100) * s) * 0.5, 0.0, Vector2(s, s))
	match what:
		"ring": _ring()
		"necklace": _necklace()
		"bracelet": _bracelet()
		"earrings": _earrings()
		"tiara": _tiara()
		"rough": _rough()
		"cut:cabochon": _cabochon()
		"cut:step": _step()
		"cut:oval": _faceted(_oval(Vector2(50, 50), 30, 42, 10), 0.55)
		"cut:cushion": _faceted(_oval(Vector2(50, 50), 41, 41, 8, PI / 8.0, 0.62), 0.55)
		"cut:brilliant": _faceted(_oval(Vector2(50, 50), 42, 42, 16), 0.52)
		"desk": _desk()
		"dops": _gear()
		"polisher": _lap()
		"exp1": _shopfront(1)
		"exp2": _shopfront(2)
		"exp3": _shopfront(3)
		"plants": _plants()
		"rug": _rug()
		"goldsign": _sign()
		"sidecases": _case()
		"awning": _awning()
		"chandelier": _chandelier()
		"cashier", "appraiser", "cutter": _person()
		"bill": _bill(Vector2(50, 50), 44)
		"office": _office()
		"heart": _heart()
		"bank": _bank()
		"level": _level_star()
		"lock": _lock()
		"tick": _tick()
	draw_set_transform(Vector2.ZERO)

# ---------------------------------------------------------------- your office

## A grand chair behind a desk.
func _office() -> void:
	_shape([Vector2(30, 62), Vector2(30, 16), Vector2(50, 4), Vector2(70, 16), Vector2(70, 62)], Color("#ffc531"))
	_shape([Vector2(37, 56), Vector2(37, 22), Vector2(50, 15), Vector2(63, 22), Vector2(63, 56)], Color("#b0203f"), 3.0)
	_disc(Vector2(50, 9), 5.0, Color("#4a7cf0"), 3.0)
	_shape([Vector2(6, 58), Vector2(94, 58), Vector2(94, 68), Vector2(6, 68)], WOOD.lightened(0.15))
	_shape([Vector2(12, 68), Vector2(36, 68), Vector2(36, 94), Vector2(12, 94)], WOOD)
	_shape([Vector2(64, 68), Vector2(88, 68), Vector2(88, 94), Vector2(64, 94)], WOOD)
	_disc(Vector2(24, 80), 3.0, Color("#ffc531"), 2.0)
	_disc(Vector2(76, 80), 3.0, Color("#ffc531"), 2.0)

# ---------------------------------------------------------------- loans

func _heart() -> void:
	_shape([Vector2(50, 88), Vector2(14, 52), Vector2(8, 34), Vector2(16, 18), Vector2(32, 14), Vector2(50, 28),
		Vector2(68, 14), Vector2(84, 18), Vector2(92, 34), Vector2(86, 52)], Color("#ff6f9c"))
	_disc(Vector2(28, 32), 7.0, Color(1, 1, 1, 0.7), 0.0)

func _bank() -> void:
	_shape([Vector2(8, 34), Vector2(50, 10), Vector2(92, 34)], Color("#fff6ea"))
	_shape([Vector2(10, 34), Vector2(90, 34), Vector2(90, 42), Vector2(10, 42)], tint)
	for x in [18.0, 36.0, 56.0, 74.0]:
		_shape([Vector2(x, 42), Vector2(x + 9, 42), Vector2(x + 9, 76), Vector2(x, 76)], Color("#fff6ea"), 3.0)
	_shape([Vector2(8, 76), Vector2(92, 76), Vector2(92, 88), Vector2(8, 88)], tint)
	_disc(Vector2(50, 25), 5.0, Color("#ffc531"), 3.0)

# ---------------------------------------------------------------- shapes

func _shape(points: Array, fill: Color, line := 4.0) -> void:
	var p := PackedVector2Array(points)
	draw_colored_polygon(p, fill)
	if line > 0.0:
		p.append(p[0])
		draw_polyline(p, Style.INK, line, true)

func _disc(at: Vector2, r: float, fill: Color, line := 4.0) -> void:
	draw_circle(at, r, fill)
	if line > 0.0:
		draw_arc(at, r, 0.0, TAU, 40, Style.INK, line, true)

func _box(r: Rect2, fill: Color, line := 4.0) -> void:
	_shape([r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)], fill, line)

func _oval(c: Vector2, rx: float, ry: float, n: int, turn := 0.0, square := 1.0) -> Array:
	var out := []
	for i in n:
		var a := turn + TAU * i / n
		var v := Vector2(cos(a), sin(a))
		v = Vector2(signf(v.x) * pow(absf(v.x), square), signf(v.y) * pow(absf(v.y), square))
		out.append(c + Vector2(v.x * rx, v.y * ry))
	return out

func _gem(c: Vector2, r: float, fill: Color) -> void:
	if wear > 0.0:
		_poor_gem(c, r, fill)
		return
	var p := [c + Vector2(-r * 0.6, -r * 0.7), c + Vector2(r * 0.6, -r * 0.7), c + Vector2(r, -r * 0.15),
		c + Vector2(0, r), c + Vector2(-r, -r * 0.15)]
	_shape(p, fill, 3.0)
	draw_line(p[4], p[2], Color(Style.INK, 0.45), 1.5, true)
	_shape([p[0] + Vector2(2, 2), p[0] + Vector2(r * 0.5, 2), c + Vector2(-r * 0.3, -r * 0.2),
		c + Vector2(-r * 0.75, -r * 0.2)], Color(1, 1, 1, 0.6), 0.0)

func _poor_gem(c: Vector2, r: float, fill: Color) -> void:
	var w := wear
	fill = fill.darkened(0.2 * w).lerp(Color("#857a80"), 0.65 * w)
	var p := [c + Vector2(-r * 0.6, -r * (0.7 - 0.35 * w)), c + Vector2(r * 0.1, -r * (0.7 + 0.1 * w)), c + Vector2(r * 0.6, -r * 0.7),
		c + Vector2(r * (1.0 - 0.3 * w), -r * 0.15), c + Vector2(r * 0.3 * w, r * (1.0 - 0.15 * w)), c + Vector2(-r, -r * (0.15 - 0.2 * w))]
	_shape(p, fill, 3.0)
	draw_line(p[5], p[3], Color(Style.INK, 0.45), 1.5, true)
	if w < 0.4:
		_shape([p[0] + Vector2(2, 2), p[0] + Vector2(r * 0.4, 2), c + Vector2(-r * 0.4, -r * 0.2)], Color(1, 1, 1, 0.5 - w), 0.0)
	draw_line(c + Vector2(-r * 0.5, -r * 0.35), c + Vector2(-r * 0.1, r * 0.3), Color(1, 1, 1, 0.3 + 0.4 * w), 1.5, true)
	if w > 0.3:
		draw_polyline(PackedVector2Array([p[2] + Vector2(-2, 2), c + Vector2(r * 0.15, -r * 0.25), c + Vector2(r * 0.3, r * 0.05),
			c + Vector2(-r * 0.05, r * 0.45 * w)]), Style.INK, 2.0 + w, true)

func _sparkle(at: Vector2, r: float) -> void:
	if wear > 0.3:
		return
	_shape([at + Vector2(0, -r), at + Vector2(r * 0.28, -r * 0.28), at + Vector2(r, 0), at + Vector2(r * 0.28, r * 0.28),
		at + Vector2(0, r), at + Vector2(-r * 0.28, r * 0.28), at + Vector2(-r, 0), at + Vector2(-r * 0.28, -r * 0.28)],
		Color.WHITE, 2.0)

func _band(c: Vector2, rx: float, ry: float, from := 0.0, to := TAU, gold := Style.GOLD, width := 10.0) -> void:
	var p := PackedVector2Array()
	for i in 33:
		var a := lerpf(from, to, i / 32.0)
		p.append(c + Vector2(cos(a) * rx, sin(a) * ry))
	draw_polyline(p, Style.INK, width + 6.0, true)
	draw_polyline(p, gold, width, true)

# ---------------------------------------------------------------- jewelry

func _ring() -> void:
	_band(Vector2(50, 62), 28, 28)
	_gem(Vector2(50, 30), 20, tint)
	_sparkle(Vector2(76, 20), 8)

func _necklace() -> void:
	_band(Vector2(50, 14), 34, 52, 0.0, PI, Style.GOLD, 6.0)
	_gem(Vector2(50, 74), 20, tint)

func _bracelet() -> void:
	_band(Vector2(50, 46), 36, 24)
	_gem(Vector2(50, 72), 17, tint)
	_disc(Vector2(22, 62), 6, tint, 3.0)
	_disc(Vector2(78, 62), 6, tint, 3.0)

func _earrings() -> void:
	for x in [28.0, 72.0]:
		_band(Vector2(x, 24), 9, 12, 0.0, TAU, Style.GOLD, 4.0)
		draw_line(Vector2(x, 36), Vector2(x, 50), Style.INK, 4.0, true)
		_gem(Vector2(x, 68), 18, tint)

func _tiara() -> void:
	_shape([Vector2(10, 74), Vector2(16, 40), Vector2(32, 56), Vector2(50, 20), Vector2(68, 56), Vector2(84, 40),
		Vector2(90, 74), Vector2(50, 82)], Style.GOLD)
	_gem(Vector2(50, 58), 14, tint)
	_disc(Vector2(16, 36), 6, tint, 3.0)
	_disc(Vector2(84, 36), 6, tint, 3.0)

# ---------------------------------------------------------------- stones and cuts

func _rough() -> void:
	var p := [Vector2(20, 56), Vector2(32, 26), Vector2(56, 18), Vector2(82, 36), Vector2(84, 66), Vector2(62, 84),
		Vector2(32, 80)]
	_shape(p, tint.lerp(Color("#9a8a96"), 0.35))
	_shape([Vector2(32, 26), Vector2(56, 18), Vector2(52, 46), Vector2(34, 48)], tint.lightened(0.35), 0.0)
	draw_polyline(PackedVector2Array([Vector2(20, 56), Vector2(52, 46), Vector2(84, 66)]), Color(Style.INK, 0.5), 2.0, true)
	draw_line(Vector2(52, 46), Vector2(62, 84), Color(Style.INK, 0.5), 2.0, true)

func _cabochon() -> void:
	var p := []
	for i in 21:
		var a := PI + PI * i / 20.0
		p.append(Vector2(50 + cos(a) * 42, 66 + sin(a) * 40))
	p.append(Vector2(80, 78))
	p.append(Vector2(20, 78))
	_shape(p, tint)
	draw_arc(Vector2(48, 60), 26, PI * 1.1, PI * 1.45, 12, Color(1, 1, 1, 0.8), 6.0, true)

func _step() -> void:
	var outer := [Vector2(30, 12), Vector2(70, 12), Vector2(84, 28), Vector2(84, 72), Vector2(70, 88), Vector2(30, 88),
		Vector2(16, 72), Vector2(16, 28)]
	_shape(outer, tint)
	for k in [0.68, 0.38]:
		var inner := []
		for v in outer:
			inner.append(Vector2(50, 50) + (v - Vector2(50, 50)) * k)
		_shape(inner, tint.lightened(1.0 - k), 2.0)

func _faceted(outer: Array, inner_size: float) -> void:
	_shape(outer, tint)
	var inner := []
	var n := outer.size()
	for i in n:
		if i % 2 == 0:
			inner.append(Vector2(50, 50) + (outer[i] - Vector2(50, 50)) * inner_size)
	_shape(inner, tint.lightened(0.35), 2.0)
	for i in n:
		draw_line(outer[i], inner[int((i + 1) / 2) % inner.size()], Color(Style.INK, 0.5), 1.5, true)
	_sparkle(Vector2(34, 34), 9)

# ---------------------------------------------------------------- tools

func _desk() -> void:
	_box(Rect2(10, 58, 80, 14), WOOD)
	_box(Rect2(16, 72, 10, 22), WOOD)
	_box(Rect2(74, 72, 10, 22), WOOD)
	_shape(_oval(Vector2(42, 52), 26, 9, 24), METAL)
	_disc(Vector2(42, 52), 4, Style.PLUM, 2.0)
	draw_line(Vector2(80, 20), Vector2(56, 46), Style.INK, 8.0, true)
	_gem(Vector2(56, 46), 9, tint)

func _gear() -> void:
	var p := []
	for i in 32:
		var a := TAU * i / 32.0
		var r := 42.0 if i % 4 < 2 else 32.0
		p.append(Vector2(50, 50) + Vector2(cos(a), sin(a)) * r)
	_shape(p, METAL)
	_disc(Vector2(50, 50), 14, Style.GOLD)
	draw_line(Vector2(50, 50), Vector2(50, 36), Style.INK, 4.0, true)

func _lap() -> void:
	_disc(Vector2(50, 52), 40, METAL)
	_disc(Vector2(50, 52), 24, METAL.lightened(0.45), 2.0)
	_disc(Vector2(50, 52), 8, Style.PLUM, 3.0)
	draw_arc(Vector2(50, 52), 32, PI * 1.05, PI * 1.5, 16, Color.WHITE, 6.0, true)
	_sparkle(Vector2(76, 22), 16)

# ---------------------------------------------------------------- the shop

func _shopfront(floors: int) -> void:
	var w := 40.0 + floors * 16.0
	var x := 50.0 - w * 0.5
	_box(Rect2(x, 38, w, 54), Style.CREAM)
	_shape([Vector2(x - 4, 38), Vector2(x + 4, 24), Vector2(x + w - 4, 24), Vector2(x + w + 4, 38)], Style.PINK)
	_box(Rect2(42, 62, 16, 30), WOOD, 3.0)
	if floors >= 2:
		_box(Rect2(x + 6, 50, 14, 22), Color("#b9e4ff"), 3.0)
		_box(Rect2(x + w - 20, 50, 14, 22), Color("#b9e4ff"), 3.0)
	else:
		_disc(Vector2(50, 50), 6, Color("#b9e4ff"), 3.0)
	if floors >= 3:
		_gem(Vector2(50, 13), 12, Style.GOLD)

func _plants() -> void:
	for a in [-1.0, -0.35, 0.35, 1.0]:
		var tip := Vector2(50 + a * 36, 14 + absf(a) * 18)
		var mid := Vector2(50 + a * 24, 34 + absf(a) * 8)
		_shape([Vector2(50, 66), mid + Vector2(-9, 0), tip, mid + Vector2(9, 0)], LEAF, 3.0)
	_shape([Vector2(30, 62), Vector2(70, 62), Vector2(64, 92), Vector2(36, 92)], Color("#e58559"))

func _rug() -> void:
	_shape(_oval(Vector2(50, 56), 44, 30, 32), Style.PINK)
	_shape(_oval(Vector2(50, 56), 30, 19, 32), Style.GOLD, 3.0)
	_shape(_oval(Vector2(50, 56), 15, 9, 24), Style.TEAL, 3.0)

func _sign() -> void:
	draw_line(Vector2(28, 14), Vector2(28, 36), Style.INK, 4.0, true)
	draw_line(Vector2(72, 14), Vector2(72, 36), Style.INK, 4.0, true)
	draw_line(Vector2(16, 14), Vector2(84, 14), Style.INK, 6.0, true)
	_box(Rect2(10, 36, 80, 40), Style.GOLD)
	_gem(Vector2(50, 56), 14, Style.PINK)

func _case() -> void:
	_box(Rect2(18, 12, 64, 78), Color("#d8f1ff"))
	for y in [36.0, 62.0]:
		draw_line(Vector2(18, y), Vector2(82, y), Style.INK, 3.0, true)
	_gem(Vector2(36, 27), 9, Style.PINK)
	_gem(Vector2(64, 53), 9, Style.TEAL)
	_gem(Vector2(40, 79), 9, Style.GOLD)
	_box(Rect2(14, 86, 72, 8), WOOD, 3.0)

func _awning() -> void:
	for i in 6:
		var x := 8.0 + i * 14.0
		var c := Style.PINK if i % 2 == 0 else Color.WHITE
		_shape([Vector2(20 + i * 10, 22), Vector2(30 + i * 10, 22), Vector2(x + 14, 56), Vector2(x, 56)], c, 3.0)
		_shape([Vector2(x, 56), Vector2(x + 14, 56), Vector2(x + 7, 68)], c, 3.0)

func _chandelier() -> void:
	draw_line(Vector2(50, 4), Vector2(50, 34), Style.INK, 4.0, true)
	_band(Vector2(50, 36), 36, 24, 0.0, PI, Style.GOLD, 7.0)
	for p in [Vector2(14, 34), Vector2(50, 58), Vector2(86, 34)]:
		_shape([p + Vector2(-6, 0), p + Vector2(0, -16), p + Vector2(6, 0), p + Vector2(0, 5)], Color("#ffe27a"), 2.0)
	for x in [30.0, 50.0, 70.0]:
		_gem(Vector2(x, 80 if x == 50.0 else 72), 9, Color("#b9e4ff"))

# ---------------------------------------------------------------- people and money

## Bust of a member of staff: each role has its own hair and tool of the trade.
func _person() -> void:
	var skin := Color("#e9b08a")
	var hair := Color("#4a2a3f")
	if what == "cashier":
		hair = Color("#d8722f")
		_disc(Vector2(76, 30), 13, hair)          # a ponytail
	elif what == "appraiser":
		hair = Color("#6a5a7d")
		_disc(Vector2(50, 10), 11, hair)          # a bun
	_shape([Vector2(16, 98), Vector2(23, 68), Vector2(38, 57), Vector2(62, 57), Vector2(77, 68), Vector2(84, 98)], tint)
	_shape([Vector2(40, 58), Vector2(50, 70), Vector2(60, 58)], Color("#fff6ea"), 3.0)
	_disc(Vector2(50, 33), 25, hair)
	_disc(Vector2(50, 39), 20.5, skin, 3.0)
	_shape([Vector2(30, 34), Vector2(34, 20), Vector2(56, 16), Vector2(70, 32), Vector2(52, 27)], hair, 0.0)
	if what == "cutter":
		_shape([Vector2(25, 27), Vector2(31, 9), Vector2(69, 9), Vector2(75, 27)], Style.TEAL)
		_box(Rect2(24, 24, 60, 7), Style.TEAL.darkened(0.15), 3.0)
	for x in [42.0, 58.0]:
		_disc(Vector2(x, 38), 3.0, Style.INK, 0.0)
		_disc(Vector2(x + 1.0, 37), 1.0, Color.WHITE, 0.0)
		_disc(Vector2(x + (x - 50.0) * 0.45, 46), 3.5, Color(1.0, 0.45, 0.5, 0.45), 0.0)
	draw_arc(Vector2(50, 44), 7, 0.35, PI - 0.35, 10, Style.INK, 2.5, true)
	match what:
		"cashier":
			_bill(Vector2(74, 80), 22)
		"appraiser":
			for x in [42.0, 58.0]:
				draw_arc(Vector2(x, 38), 7.5, 0.0, TAU, 20, Style.INK, 2.0, true)
			draw_line(Vector2(49.5, 37), Vector2(50.5, 37), Style.INK, 2.0, true)
			_disc(Vector2(74, 74), 13, Color("#d8f1ff"))
			draw_line(Vector2(82, 84), Vector2(93, 96), Style.INK, 7.0, true)
		"cutter":
			_shape(_oval(Vector2(70, 86), 24, 9, 20), METAL, 3.0)
			_gem(Vector2(72, 70), 11, Style.PINK)

func _level_star() -> void:
	var p := []
	for i in 10:
		var a := -PI / 2.0 + i * PI / 5.0
		p.append(Vector2(50, 52) + Vector2(cos(a), sin(a)) * (50.0 if i % 2 == 0 else 29.0))
	_shape(p, Style.GOLD, 5.0)
	var font := ThemeDB.fallback_font
	draw_string_outline(font, Vector2(0, 68), str(level), HORIZONTAL_ALIGNMENT_CENTER, 100, 42, 10, Color.WHITE)
	draw_string(font, Vector2(0, 68), str(level), HORIZONTAL_ALIGNMENT_CENTER, 100, 42, Style.INK)

func _lock() -> void:
	_disc(Vector2(50, 50), 46, Color("#fff6ea"), 7.0)
	draw_arc(Vector2(50, 42), 15, PI, TAU, 16, Style.INK, 9.0, true)
	draw_line(Vector2(35, 42), Vector2(35, 52), Style.INK, 9.0)
	draw_line(Vector2(65, 42), Vector2(65, 52), Style.INK, 9.0)
	_box(Rect2(27, 49, 46, 31), Style.GOLD, 6.0)
	_disc(Vector2(50, 63), 6, Style.INK, 0.0)

func _tick() -> void:
	_disc(Vector2(50, 50), 46, Style.GREEN, 7.0)
	draw_polyline(PackedVector2Array([Vector2(27, 52), Vector2(44, 68), Vector2(74, 34)]), Color.WHITE, 13.0, true)

## A bill, green on cream; `r` is half its width.
func _bill(at: Vector2, r: float) -> void:
	_box(Rect2(at - Vector2(r, r * 0.55), Vector2(r * 2.0, r * 1.1)), BILL, maxf(2.5, r * 0.09))
	_box(Rect2(at - Vector2(r * 0.76, r * 0.34), Vector2(r * 1.52, r * 0.68)), BILL.lightened(0.45), 0.0)
	_disc(at, r * 0.27, BILL.darkened(0.25), 0.0)
	for side in [-1.0, 1.0]:
		_disc(at + Vector2(side * r * 0.55, 0), r * 0.08, BILL.darkened(0.25), 0.0)

## Five little stars, `level` of them gold (a member of staff's skill).
func _pips() -> void:
	var r := minf(size.y * 0.5, size.x / 11.5)
	var left := (size.x - r * 11.0) * 0.5 + r
	for i in 5:
		var c := Vector2(left + i * r * 2.25, size.y * 0.54)
		var p := PackedVector2Array()
		for k in 10:
			var a := -PI / 2.0 + k * PI / 5.0
			p.append(c + Vector2(cos(a), sin(a)) * (r if k % 2 == 0 else r * 0.5))
		draw_colored_polygon(p, Style.GOLD if i < level else Color(Style.INK, 0.14))
		p.append(p[0])
		draw_polyline(p, Style.INK, 1.5, true)
