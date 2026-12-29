extends RefCounted
## Toy American money, seen from straight above: our own cartoon drawing, not a copy of the real thing. The
## bills are mostly green and cream, with a portrait in an oval, the value in the corners and a tint of its
## own for each. The coins are told apart by size, metal and the value printed large on them. Drawn in code,
## so they stay sharp at any size. A value is in cents, like all money: 2000 is the 20g bill, 25 the quarter.

const Style = preload("res://ui/style.gd")
const Cents = preload("res://data/cents.gd")

## Everything there is, biggest first. The drawer has no place for a hundred: only a customer brings one.
const BILLS := [10000, 5000, 2000, 1000, 500, 100]
const COINS := [25, 10, 5, 1]
const VALUES := BILLS + COINS
const BILL := Vector2(132, 60)
## How far across each coin is. As with real ones the dime is the smallest, though not worth the least.
const ACROSS := {25: 52.0, 10: 36.0, 5: 45.0, 1: 40.0}
const NAMES := {25: "crown", 10: "shilling", 5: "bit", 1: "copper"}
## How each kind of money piles up. thick: how far one raises the next in a small pile. high: how much of the
## tower it makes, where 1 is a bill and FULL_TOWER of those reach the ceiling. wobble: how much a tower of
## them leans and shakes. untidy: how far out of line they lie on it.
const KINDS := {
	"bill": {"thick": 5.0, "high": 1.0, "wobble": 1.0, "untidy": 1.0},
	"coin": {"thick": 6.0, "high": 1.0, "wobble": 0.85, "untidy": 0.8},
}

const PAPER := Color("#c3e0ae")     # the green margin
const CREAM := Color("#fbf6dc")
const PRINT := Color("#2f6b45")     # the green everything is printed in
const TINT := {10000: Color("#7cc0f2"), 5000: Color("#e07a5e"), 2000: Color("#f5d33f"), 1000: Color("#f79c48"),
	500: Color("#c9a2d8"), 100: Color("#a9d69a"),
	25: Color("#dfe4ee"), 10: Color("#a9dcf0"), 5: Color("#d9c98f"), 1: Color("#ea9257")}
## The portrait's oval: where its middle is and how far it reaches.
const OVAL_AT := Vector2(0, 3)
const OVAL := Vector2(15.5, 18.5)

static var _boxes := {}
static var _discs := {}

static func is_coin(value: int) -> bool:
	return value < 100

## "20g bill", "quarter": as it is spoken of.
static func name_of(value: int) -> String:
	return NAMES[value] if is_coin(value) else "%s note" % Cents.words(value)

## "20g", "25¢": as it is written on its place in the drawer.
static func tag(value: int) -> String:
	return "%dc" % value if is_coin(value) else Cents.words(value)

## How much room it takes, lying straight.
static func size_of(value: int) -> Vector2:
	return Vector2.ONE * float(ACROSS[value]) if is_coin(value) else BILL

## The bills and coins that make up `amount`, biggest first.
static func pieces_for(amount: int) -> Array:
	var out := []
	for value in VALUES:
		while amount >= value:
			out.append(value)
			amount -= value
	return out

## How this one piles up: an entry of KINDS.
static func kind(value: int) -> Dictionary:
	return KINDS.coin if is_coin(value) else KINDS.bill

## True if `at`, measured from the middle of this one turned by `rot`, is on it (or `slack` off it).
static func covers(value: int, at: Vector2, rot: float, slack := 6.0) -> bool:
	if is_coin(value):
		return at.length() <= ACROSS[value] * 0.5 + slack
	var p := at.rotated(-rot).abs()
	return p.x <= BILL.x * 0.5 + slack and p.y <= BILL.y * 0.5 + slack

## Its shadow on whatever is under it; further off and fainter the higher it is held.
static func shadow(ci: CanvasItem, value: int, at: Vector2, rot: float, size: float, lift: float) -> void:
	ci.draw_set_transform(at + Vector2(3.0 + lift * 0.45, 5.0 + lift * 0.8), rot, Vector2.ONE * size)
	var color := Color(Style.INK, clampf(0.3 - lift * 0.004, 0.14, 0.3))
	if is_coin(value):
		ci.draw_circle(Vector2.ZERO, ACROSS[value] * 0.5, color, true, -1.0, true)
		ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		return
	ci.draw_style_box(_box("shade%.2f" % color.a, color, 7, 0, color), Rect2(-BILL * 0.5, BILL))
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## One bill or coin. `words` is off for those lying under another, where only the edges and the middle are seen.
static func draw(ci: Control, value: int, at: Vector2, rot := 0.0, size := Vector2.ONE, words := true) -> void:
	ci.draw_set_transform(at, rot, size)
	var tint: Color = TINT[value]
	if is_coin(value):
		_coin(ci, value, tint, words)
		ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		return
	var whole := Rect2(-BILL * 0.5, BILL)
	ci.draw_style_box(_box("bill", PAPER, 7, 3, Style.INK), whole)
	ci.draw_style_box(_box("field%d" % value, CREAM.lerp(tint, 0.42), 4, 2, PRINT), whole.grow(-5.5))
	_portrait(ci, words)
	if words:
		_printing(ci, value, tint)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## One too far off, or too quick, for its printing to be seen.
static func plain(ci: CanvasItem, value: int, at: Vector2, rot: float, size: float) -> void:
	if is_coin(value):
		disc(ci, value, at, size)
		return
	ci.draw_set_transform(at, rot, Vector2.ONE * size)
	var half := BILL * 0.5
	ci.draw_rect(Rect2(-half, BILL), Style.INK)
	ci.draw_rect(Rect2(-half, BILL).grow(-3.0), PAPER)
	ci.draw_rect(Rect2(-half, BILL).grow(-7.0), CREAM.lerp(TINT[value], 0.42))
	ci.draw_rect(Rect2(-13, -15, 26, 34), CREAM)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## The front edge of a bill with others on top of it, `deep` of it: first the dark rims of the whole tower,
## then the edges.
static func rim(ci: CanvasItem, at: Vector2, rot: float, size: float, deep: float) -> void:
	ci.draw_set_transform(at, rot, Vector2.ONE * size)
	ci.draw_rect(Rect2(-BILL.x * 0.5 - 2.0, BILL.y * 0.5 - deep, BILL.x + 4.0, deep + 2.5), Style.INK)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

static func edge(ci: CanvasItem, value: int, at: Vector2, rot: float, size: float, deep: float, dim: bool) -> void:
	ci.draw_set_transform(at, rot, Vector2.ONE * size)
	var front := Rect2(-BILL.x * 0.5 + 0.5, BILL.y * 0.5 - deep, BILL.x - 1.0, deep)
	var paper := PAPER.lerp(TINT[value], 0.55)
	ci.draw_rect(front, PRINT)
	front.size.y -= 1.1
	ci.draw_rect(front, paper.darkened(0.12) if dim else paper)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## A coin with nothing on it, as one picture: any number of these cost the graphics card no more than one.
## `thin` is for the edge of one in a tower, where the usual outline would be all there is to see.
static func disc(ci: CanvasItem, value: int, at: Vector2, size: float, thin := false, dim := false, grow := 0.0) -> void:
	var across: float = ACROSS[value] * size + grow * 2.0
	var color: Color = TINT[value].darkened(0.14) if dim else TINT[value]
	ci.draw_texture_rect(_disc(0.025 if thin else 0.065), Rect2(at - Vector2.ONE * across * 0.5, Vector2.ONE * across),
		false, Style.INK if grow > 0.0 else color)

## A white disc with an outline this much of its width, to be tinted.
static func _disc(outline: float) -> ImageTexture:
	if not _discs.has(outline):
		var wide := 128
		var image := Image.create(wide, wide, false, Image.FORMAT_RGBA8)
		var reach := wide * 0.5 - 1.0
		for y in wide:
			for x in wide:
				var off := Vector2(x + 0.5, y + 0.5).distance_to(Vector2.ONE * wide * 0.5)
				var inside := clampf(reach - wide * outline - off + 0.5, 0.0, 1.0)
				image.set_pixel(x, y, Color(Style.INK.lerp(Color.WHITE, inside), clampf(reach - off + 0.5, 0.0, 1.0)))
		image.generate_mipmaps()
		_discs[outline] = ImageTexture.create_from_image(image)
	return _discs[outline]

## A chunky toy coin: a rim, a notched edge on the quarter and the dime (as on real ones), a glint, and what
## it is worth as large as it will go. The quarter has room for a little gem as well.
static func _coin(ci: Control, value: int, tint: Color, words: bool) -> void:
	var r: float = ACROSS[value] * 0.5
	var dark := tint.darkened(0.3)
	ci.draw_circle(Vector2.ZERO, r, Style.INK, true, -1.0, true)
	ci.draw_circle(Vector2.ZERO, r - 2.6, tint, true, -1.0, true)
	if value == 25 or value == 10:
		var notches := PackedVector2Array()
		var count := 28 if value == 25 else 20
		for i in count:
			var out := Vector2.from_angle(TAU * i / count)
			notches.append(out * (r - 5.2))
			notches.append(out * (r - 2.6))
		ci.draw_multiline(notches, dark, 1.3)
	ci.draw_circle(Vector2.ZERO, r - 5.4, dark, true, -1.0, true)
	ci.draw_circle(Vector2.ZERO, r - 6.8, tint.lightened(0.28), true, -1.0, true)
	ci.draw_arc(Vector2.ZERO, r - 4.0, PI * 1.05, PI * 1.45, 10, Color(1, 1, 1, 0.85), 1.8, true)
	if not words:
		return
	var low := 0.0
	if value == 25:
		low = 4.0
		var gem := PackedVector2Array([Vector2(-6, -11), Vector2(-3, -15), Vector2(3, -15), Vector2(6, -11), Vector2(0, -5)])
		ci.draw_colored_polygon(gem, Color("#7fa0c8"))
	_word(ci, tag(value), Vector2(0, low), {25: 19, 10: 14, 5: 21, 1: 18}[value], Style.INK)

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
	_word(ci, "THE LONG COUNTER", Vector2(0, -20), 7, PRINT, false)
	# The green seal on one side, a little gem in the bill's own colour on the other.
	ci.draw_circle(Vector2(-32, 1), 9.5, PRINT, true, -1.0, true)
	ci.draw_arc(Vector2(-32, 1), 7.0, 0.0, TAU, 20, CREAM, 1.0, true)
	_word(ci, "G", Vector2(-32, 1), 11, CREAM)
	var gem := PackedVector2Array([Vector2(25, -5), Vector2(29, -10), Vector2(37, -10), Vector2(41, -5), Vector2(33, 5)])
	ci.draw_colored_polygon(gem, tint.darkened(0.12))
	gem.append(gem[0])
	ci.draw_polyline(gem, PRINT, 1.5, true)
	# The value in every corner, and big on its own colour at the bottom right.
	@warning_ignore("integer_division")
	var figure := str(value / 100)
	var small := 12 if value >= 10000 else 14
	_word(ci, figure, Vector2(-49, -16), small, Style.INK)
	_word(ci, figure, Vector2(49, -16), small, Style.INK)
	_word(ci, figure, Vector2(-49, 16), small, Style.INK)
	var badge := Rect2(29, 6, 33, 20)
	ci.draw_style_box(_box("badge%d" % value, tint, 5, 2, Style.INK), badge)
	_word(ci, figure, badge.get_center(), 15 if value >= 10000 else 18, Style.INK)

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
