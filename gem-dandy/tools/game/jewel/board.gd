extends Control
## The bench's picture: the old setting, the dirty stone, the setting game and the finished piece.
## It only draws what jewel/bench.gd holds and passes on presses.

const Style = preload("res://ui/style.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Art = preload("res://jewel/art.gd")

var bench: Control

func _init(owner_bench: Control) -> void:
	bench = owner_bench
	clip_contents = true
	add_to_group("clickable")    # pressed and rubbed: speech stays off it

func centre() -> Vector2:
	return size * 0.5

## The radius of the stone on the board, in pixels.
func unit() -> float:
	return minf(size.x, size.y) * 0.25

## The halo's seats, where the small diamonds go.
func seat_at(i: int, n: int) -> Vector2:
	return centre() + Vector2.from_angle(-PI / 2.0 + TAU * i / n) * unit() * 1.55

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			bench.press(event.position, "picture")
		else:
			bench.release("picture")
	elif event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		bench.drag(event.position, event.relative)

func _draw() -> void:
	draw_style_box(Style.box(Color("#4a2a58"), 16, 3, Style.INK, 0), Rect2(Vector2.ZERO, size))
	var s: Dictionary = bench.current()
	var at := centre()
	var r := unit()
	if bench.view == "done":
		var made: Dictionary = bench.made.piece
		Art.jewel(self, at, minf(size.x, size.y) * 0.48, made.set, Color(made.tint), made.marks)
		return
	if s.is_empty():
		return
	var colour := Color(s.tint)
	var gold := Art.metal(bench.metal_name())
	match bench.view:
		"takeout":
			var old := Art.metal(s.old)
			draw_circle(at + Vector2(0, r * 1.25), r * 1.15, Style.INK, false, r * 0.36, true)
			draw_circle(at + Vector2(0, r * 1.25), r * 1.15, old.darkened(0.22), false, r * 0.22, true)
			draw_circle(at, r * 1.18, Style.INK, true, -1.0, true)
			draw_circle(at, r * 1.08, old.darkened(0.25), true, -1.0, true)
			Art.stone(self, at, r, colour.darkened(0.14))
			var angles := Art.claw_angles(4)
			for i in 4:
				var way := Vector2.from_angle(angles[i])
				var tip := 1.45 if bench.claws_open[i] else 0.82
				Art.claw(self, at + way * r * 1.12, at + way * r * tip, r * 0.2, old.darkened(0.15))
		"clean":
			Art.stone(self, at, r * 1.3, colour.darkened(0.18))
			for spot in bench.spots:
				if spot.z > 0.0:
					var p := at + Vector2(spot.x, spot.y) * r * 1.3
					var dirt := Color(0.35, 0.27, 0.16, 0.25 + 0.4 * spot.z)
					var wide: float = r * (0.1 + 0.11 * spot.z)
					draw_circle(p, wide, dirt, true, -1.0, true)
					for i in 3:    # a smudge, not a dot: each spot its own shape
						var way := Vector2.from_angle(spot.x * 17.0 + spot.y * 29.0 + TAU * i / 3.0)
						draw_circle(p + way * wide * 0.85, wide * (0.45 + 0.12 * i), dirt, true, -1.0, true)
		"chip":
			Art.stone(self, at, r * 1.3, colour)
			var edge := at + Vector2(0.94, -0.34) * r * 1.3
			var bite := PackedVector2Array([edge + Vector2(-0.3, -0.2) * r, edge + Vector2(0.14, -0.06) * r,
				edge + Vector2(-0.06, 0.34) * r, edge + Vector2(-0.14, 0.04) * r])
			draw_colored_polygon(bite, Color("#4a2a58"))
			draw_polyline(bite, Style.INK, r * 0.07, true)
		"seat":
			_seat(at, r, colour, gold)
		"prongs":
			_prongs(at, r, colour, gold)
		"melee":
			_melee(at, r, colour, gold)

## Side view: the stone rocking over its collet, and the level it has to come down on.
func _seat(at: Vector2, r: float, colour: Color, gold: Color) -> void:
	var cup := at + Vector2(0, r * 0.75)
	var collet := PackedVector2Array([cup + Vector2(-r * 1.15, -r * 0.2), cup + Vector2(r * 1.15, -r * 0.2),
		cup + Vector2(r * 0.7, r * 0.6), cup + Vector2(-r * 0.7, r * 0.6)])
	draw_colored_polygon(collet, gold)
	draw_polyline(collet + PackedVector2Array([collet[0]]), Style.INK, r * 0.09, true)
	var line := at.y - r * 0.12
	var x := 12.0
	while x < size.x - 12.0:
		draw_line(Vector2(x, line), Vector2(x + 10.0, line), Color(1, 1, 1, 0.55), 2.0)
		x += 20.0
	draw_set_transform(Vector2(at.x, line), deg_to_rad(bench.angle), Vector2.ONE)
	# The stone's profile: the table flat on top, the point below.
	var gem := PackedVector2Array([Vector2(-r * 0.6, -r * 0.55), Vector2(r * 0.6, -r * 0.55), Vector2(r, 0),
		Vector2(0, r * 0.85), Vector2(-r, 0)])
	draw_colored_polygon(gem, colour)
	draw_colored_polygon(PackedVector2Array([gem[0], gem[1], gem[2], gem[4]]), colour.lightened(0.22))
	draw_polyline(gem + PackedVector2Array([gem[0]]), Style.INK, r * 0.08, true)
	draw_line(gem[4], gem[2], Color(1, 1, 1, 0.8), r * 0.04, true)
	for p in [gem[0], gem[1]]:
		draw_line(p, Vector2(p.x * 0.55, 0), Color(1, 1, 1, 0.6), r * 0.035, true)
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

## Top view: the stone in its seat, the claws round it, and the ring each tip has to come to.
func _prongs(at: Vector2, r: float, colour: Color, gold: Color) -> void:
	var n: int = bench.prong_count()
	var angles := Art.claw_angles(n)
	var tilt := deg_to_rad(bench.seat_angle)
	draw_circle(at, r * 1.45, Style.INK, true, -1.0, true)
	draw_circle(at, r * 1.38, gold.darkened(0.28), true, -1.0, true)
	Art.stone(self, at + Vector2(sin(tilt), 0) * r * 0.6, r, colour, tilt)
	for i in n:
		var way := Vector2.from_angle(angles[i])
		var push: float = bench.pushes[i]
		var now: bool = i == bench.prong
		if now:
			# Where this tip should stop.
			draw_arc(at, r * Art.tip_at(1.0), angles[i] - 0.42, angles[i] + 0.42, 16, Style.INK, r * 0.13, true)    # edged,
			draw_arc(at, r * Art.tip_at(1.0), angles[i] - 0.4, angles[i] + 0.4, 16, Color.WHITE, r * 0.065, true)    # to stand off the stone
			draw_circle(at + way * r * 1.66, r * 0.09 + r * 0.025 * sin(bench.time * 7.0), Color("#ffe27a"), true, -1.0, true)
		var lit: bool = now and absf(push - 1.0) <= bench.GOOD
		var shake := Vector2.ZERO
		if now and bench.pressing and push > 1.15:
			shake = way.orthogonal() * sin(bench.time * 60.0) * r * 0.025
		Art.claw(self, at + way * r * 1.42, at + way * r * Art.tip_at(push) + shake, r * 0.21, gold, lit)
		if push > 1.3:    # pressed too hard: a nick in the stone
			var nick := at + way * r * 0.55
			draw_line(nick + way.orthogonal() * r * 0.14, nick - way * r * 0.1, Color.WHITE, 2.5, true)
			draw_line(nick - way * r * 0.1, nick - way.orthogonal() * r * 0.16, Color.WHITE, 2.5, true)

## The halo: six seats round the middle stone, and the little tool going round them.
func _melee(at: Vector2, r: float, colour: Color, gold: Color) -> void:
	draw_circle(at, r * 1.95, Style.INK, true, -1.0, true)
	draw_circle(at, r * 1.88, gold.darkened(0.28), true, -1.0, true)
	draw_circle(at, r * 1.12, Style.INK, true, -1.0, true)
	draw_circle(at, r * 1.05, gold, true, -1.0, true)
	Art.stone(self, at, r * 0.88, colour)
	var n: int = bench.melee.size()
	for i in n:
		var p := seat_at(i, n)
		if bench.melee[i] == null:
			draw_circle(p, r * 0.34, Style.INK, true, -1.0, true)
			draw_circle(p, r * 0.27, Color("#2c1835"), true, -1.0, true)
		else:
			var spot := at + Vector2.from_angle(-PI / 2.0 + TAU * i / n + bench.melee[i]) * r * 1.55
			Art.stone(self, spot, r * 0.32, Color("#e6f6ff"), bench.melee[i] * 2.0)
	var tool := Vector2.from_angle(bench.pointer)
	draw_line(at + tool * r * 2.45, at + tool * r * 1.95, Style.INK, r * 0.2, true)
	draw_line(at + tool * r * 2.45, at + tool * r * 1.95, Color("#e9ecf2"), r * 0.1, true)
	Art.stone(self, at + tool * r * 2.0, r * 0.19, Color("#e6f6ff"))
