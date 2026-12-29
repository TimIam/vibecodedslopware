extends Control
## The picture: lamp light, the spinning lap, the stone on its dop stick, sparks and words.
## It only draws; cutting.gd decides what happens. Touching it works the same as the big button.
## Spoiled parts of the stone (a face's "wear") are drawn dull, clouded, scratched and cracked.

const Style = preload("res://ui/style.gd")
const Geo = preload("res://cut/geo.gd")
const Dome = preload("res://cut/dome.gd")

## Leaning of the table away from "straight at you" while a facet is on the wheel.
const ON_WHEEL := 0.13
## Lamps, as the half-way direction between each and the eye: a facet facing one of these flashes.
const GRIT := [Color("#a08a7c"), Color("#6e5a55"), Color("#c9bcb4")]
const DULL := Color("#8b8187")
const LAMPS := [Vector3(-0.45, 0.62, 0.65), Vector3(0.72, 0.18, 0.67), Vector3(0.1, -0.5, 0.86)]

var desk                       # cutting.gd, or a keepsake.gd (portrait.gd)

var _spin := 0.0
var _speed := 1.5
var _time := 0.0
var _dip := 0.0                # 0 in the hand, 1 poised over or on the wheel
var _press := 0.0              # 0 poised, 1 touching
var _turn := Quaternion.IDENTITY
var _sparks: Array = []        # [position, velocity, life, colour, size]
var _dust: Array = []          # [position, velocity, life, full life, radius]
var _shake := 0.0
var _contact := Vector2.ZERO   # where the stone meets the lap
var _contact_half := 20.0
var _touching := false
var _word := ""
var _word_colour := Color.WHITE
var _word_age := 9.0
var _flash_normals: Array = []
var _flash_around := -10.0
var _flash_age := 9.0
var _rng := RandomNumberGenerator.new()

# The triangles of the stone, sent to the graphics card in one go.
var _points := PackedVector2Array()
var _colours := PackedColorArray()
var _order := PackedInt32Array()

func _ready() -> void:
	clip_contents = true
	mouse_filter = Control.MOUSE_FILTER_STOP

func reset() -> void:
	_sparks.clear()
	_dust.clear()
	_shake = 0.0
	_word = ""
	_word_age = 9.0
	_dip = 0.0
	_press = 0.0
	_flash_age = 9.0
	_touching = false
	_turn = Quaternion(Basis(Vector3.RIGHT, 0.5))
	queue_redraw()

func say(word: String, colour: Color) -> void:
	_word = word
	_word_colour = colour
	_word_age = 0.0

## The facets (or the quarter of the dome) just ground shine for a moment.
func flash(normals: Array, around := -10.0) -> void:
	_flash_normals = normals
	_flash_around = around
	_flash_age = 0.0

## Pixels per stone unit, and where the middle of the stone sits.
func _unit() -> float:
	return maxf(20.0, minf(size.x / 3.3, size.y / 3.5))

## At the wheel, as low as it goes: the lap's near edge is just over the bar below the picture.
func _middle() -> Vector2:
	var u := _unit()
	return Vector2(size.x * 0.5, size.y - u * 1.2 - _wheel_wide() * 0.27 - 14.0)

func _wheel_wide() -> float:
	return minf(size.x * 0.47, _unit() * 1.8)

## The finished stone, in the middle of the picture.
func _show_place() -> Vector2:
	return size * 0.5 + Vector2(0, _unit() * 0.12)

func _wheel() -> Dictionary:
	var rx := _wheel_wide()
	return {"c": _middle() + Vector2(0, _unit() * 1.2), "rx": rx, "ry": rx * 0.27}

## Glints fly up from a step well done.
func gleam(how: float) -> void:
	for i in int(4 + how * 14.0):
		var v := Vector2(_rng.randf_range(-190, 190), _rng.randf_range(-330, -90))
		_sparks.append([_contact, v, _rng.randf_range(0.3, 0.7), Color.WHITE if i % 2 == 0 else Style.GOLD, _rng.randf_range(2.5, 4.5)])

## Chips and dust fly from a step gone wrong, and everything jolts.
func spoil(wear: float) -> void:
	_shake = maxf(_shake, 0.3 + 0.7 * wear)
	for i in int(6 + wear * 20.0):
		var v := Vector2(_rng.randf_range(-300, 300), _rng.randf_range(-380, -40))
		var colour: Color = _stone_colour().lerp(Color.WHITE, 0.5) if i % 3 == 0 else GRIT[i % GRIT.size()]
		_sparks.append([_contact, v, _rng.randf_range(0.35, 0.8), colour, _rng.randf_range(3.5, 5.0 + wear * 4.0)])
	for i in int(3 + wear * 6.0):
		_puff(wear)

func _puff(how: float) -> void:
	if _dust.size() > 26:
		return
	var life := _rng.randf_range(0.6, 1.2)
	_dust.append([_contact + Vector2(_rng.randf_range(-1, 1) * _contact_half, 0),
		Vector2(_rng.randf_range(-70, 70), _rng.randf_range(-60, -12)), life, life, _unit() * _rng.randf_range(0.16, 0.24 + 0.22 * how)])

func confetti(amount: int) -> void:
	var colours := [Style.GOLD, Style.PINK, Style.TEAL, Color.WHITE, Style.PLUM.lightened(0.3)]
	for i in amount:
		var at := _show_place() + Vector2(_rng.randf_range(-40, 40), _rng.randf_range(-30, 10))
		var v := Vector2(_rng.randf_range(-260, 260), _rng.randf_range(-420, -60))
		_sparks.append([at, v, _rng.randf_range(0.8, 1.6), colours[i % colours.size()], _rng.randf_range(4.0, 7.0)])

## Which way the stone should be turned just now.
func _pose() -> Quaternion:
	if desk.phase == "reveal":
		return Quaternion(face_up(sin(_time * 1.3) * 0.11, sin(_time * 0.9) * 0.07))
	var angle: float = desk.facet_angle()
	if desk.phase == "grind" or desk.phase == "turn" and _dip > 0.6 and desk.turning_left() > 0.3:
		# The facet in hand goes down onto the lap, the rest of the stone leaning toward the player.
		var from := Vector3.UP
		var side := Vector3(0, 0, 1)
		if not desk.facet_is_top():
			from = Vector3(cos(angle), 0, sin(angle))
			side = Vector3.UP
		var down := Vector3(0, -cos(ON_WHEEL), sin(ON_WHEEL))
		var front := Vector3(0, sin(ON_WHEEL), cos(ON_WHEEL))
		var was := Basis(from, side, from.cross(side))
		var now := Basis(down, front, down.cross(front))
		return (now * was.transposed()).get_rotation_quaternion()
	var yaw := angle - PI / 2.0
	var tilt := 0.95 if desk.facet_is_top() else 0.5
	if desk.phase == "aim" or desk.phase == "look":
		# The index gear swings the stone: it sits square when the needle is in the middle of the green.
		yaw += (desk.needle - desk.aim_target) * 0.8
	return (Basis(Vector3.RIGHT, tilt) * Basis(Vector3.UP, yaw)).get_rotation_quaternion()

## The finished stone, square to the player: table (or dome) toward you.
func face_up(yaw := 0.0, lean := 0.0) -> Basis:
	var tilt := 0.72 if desk.cut == "cabochon" else PI / 2.0 - 0.04
	# The brilliant is built a touch turned; straighten it.
	var straight := 0.13 if desk.cut == "brilliant" else 0.0
	return Basis(Vector3.RIGHT, tilt + lean) * Basis(Vector3.UP, straight + yaw)

func tick(dt: float) -> void:
	_time += dt
	_word_age += dt
	_flash_age += dt
	var grinding: bool = desk.grinding
	_speed = lerpf(_speed, 14.0 if grinding else 2.2, minf(1.0, dt * 6.0))
	_spin = fposmod(_spin + _speed * dt, TAU)
	var planted: bool = desk.phase == "grind" or (desk.phase == "turn" and desk.turning_left() > 0.3)
	_dip = lerpf(_dip, 1.0 if planted else 0.0, minf(1.0, dt * 13.0))
	_press = lerpf(_press, 1.0 if grinding or desk.phase == "turn" and planted else 0.0, minf(1.0, dt * 30.0))
	_turn = _turn.slerp(_pose(), minf(1.0, dt * 14.0)).normalized()
	_touching = grinding and _dip > 0.8
	if desk.phase != "reveal" and not desk.stone.is_empty():
		_place(Basis(_turn), _unit())
	_shake = maxf(0.0, _shake - dt * 2.6)
	var gouging: bool = _touching and desk.spoiling()
	if gouging:
		_shake = maxf(_shake, 0.35)
		if _rng.randf() < 0.3:
			_puff(0.4)
	if _touching:
		for i in 4:
			var way := -1.0 if _rng.randf() < 0.3 else 1.0
			var at := _contact + Vector2(_rng.randf_range(-1.0, 1.0) * _contact_half, _rng.randf_range(-3.0, 2.0))
			var v := Vector2(way * _rng.randf_range(110, 420), _rng.randf_range(-200, 10))
			var colour := Style.GOLD if _rng.randf() < 0.6 else Color.WHITE
			if gouging and i > 0:
				colour = GRIT[i % GRIT.size()]
			_sparks.append([at, v, _rng.randf_range(0.18, 0.46), colour, _rng.randf_range(2.0, 3.8)])
	var alive: Array = []
	for s in _sparks:
		s[2] -= dt
		if s[2] > 0.0:
			s[1] += Vector2(0, 620) * dt
			s[0] += s[1] * dt
			alive.append(s)
	_sparks = alive
	for d in _dust:
		d[2] -= dt
		d[0] += d[1] * dt
		d[1] *= 1.0 - dt * 1.5
	_dust = _dust.filter(func(d): return d[2] > 0.0)
	queue_redraw()

# ---------------------------------------------------------------- drawing

func _tri(a: Vector2, b: Vector2, c: Vector2, ca: Color, cb: Color, cc: Color) -> void:
	var n := _points.size()
	_points.append(a)
	_points.append(b)
	_points.append(c)
	_colours.append(ca)
	_colours.append(cb)
	_colours.append(cc)
	_order.append(n)
	_order.append(n + 1)
	_order.append(n + 2)

func _flush() -> void:
	if not _points.is_empty():
		RenderingServer.canvas_item_add_triangle_array(get_canvas_item(), _order, _points, _colours)
	_points = PackedVector2Array()
	_colours = PackedColorArray()
	_order = PackedInt32Array()

## A soft round patch of light: full in the middle, nothing at the edge.
func _glow(at: Vector2, rx: float, ry: float, colour: Color, lean := 0.0) -> void:
	var clear := Color(colour, 0.0)
	var half := Color(colour, colour.a * 0.7)
	var last_in := Vector2.ZERO
	var last_out := Vector2.ZERO
	for i in 21:
		var a := i * TAU / 20.0
		var d := Vector2(cos(a) * rx, sin(a) * ry).rotated(lean)
		if i > 0:
			_tri(at, last_in, at + d * 0.45, colour, half, half)
			_tri(last_in, last_out, at + d, half, clear, clear)
			_tri(last_in, at + d, at + d * 0.45, half, clear, half)
		last_in = at + d * 0.45
		last_out = at + d

func _ellipse(c: Vector2, rx: float, ry: float, colour: Color, segments := 48) -> void:
	var pts := PackedVector2Array()
	for i in segments:
		var a := i * TAU / segments
		pts.append(c + Vector2(cos(a) * rx, sin(a) * ry))
	draw_colored_polygon(pts, colour)

func _ring(c: Vector2, rx: float, ry: float, colour: Color, width: float) -> void:
	var pts := PackedVector2Array()
	for i in 49:
		var a := i * TAU / 48
		pts.append(c + Vector2(cos(a) * rx, sin(a) * ry))
	draw_polyline(pts, colour, width, true)

func _draw() -> void:
	if desk == null or desk.stone.is_empty():
		return
	var u := _unit()
	var mid := _middle()
	if desk.phase == "reveal":
		mid = mid.lerp(_show_place(), smoothstep(0.0, 0.45, desk.reveal_age()))
	# Lamp light.
	for i in 6:
		draw_circle(mid, u * (2.3 - i * 0.28), Color(1.0, 0.86, 0.62, 0.045))
	if desk.phase == "reveal":
		_draw_reveal(u, mid)
	else:
		_draw_at_wheel(u, mid)
	for d in _dust:
		var left: float = d[2] / d[3]
		_glow(d[0], d[4] * (1.7 - left * 0.7), d[4] * (1.4 - left * 0.5), Color(0.72, 0.66, 0.63, 0.5 * left))
	_flush()
	for s in _sparks:
		var tail: Vector2 = s[0] - s[1] * 0.025
		draw_line(s[0], tail, s[3], s[4], true)
	_draw_word(u, mid)

func _draw_at_wheel(u: float, mid: Vector2) -> void:
	var wheel := _wheel()
	_draw_wheel(wheel, 0.0)
	var basis := Basis(_turn)
	var centre := _place(basis, u)
	if _touching:
		centre.x += _rng.randf_range(-1.5, 1.5)
	if _shake > 0.0:
		centre += Vector2(sin(_time * 71.0), cos(_time * 59.0) * 0.5) * _shake * u * 0.07
	var lap_y: float = wheel.c.y + wheel.ry * 0.12
	if _dip > 0.3:
		# The shadow under it on the lap.
		_glow(Vector2(_contact.x, lap_y + 2.0), _contact_half * 1.9, u * 0.14, Color(0.1, 0.05, 0.15, 0.45 * _dip))
		_flush()
	_draw_stick(u, centre)
	_draw_stone(basis, centre, u, true)
	if _touching:
		_glow(_contact, _contact_half * 1.5 + _rng.randf_range(0.0, 8.0), u * 0.17, Color(1.0, 0.93, 0.6, 0.95))
		_flush()

func _draw_reveal(u: float, mid: Vector2) -> void:
	var age: float = desk.reveal_age()
	var wheel := _wheel()
	var away := smoothstep(0.0, 0.45, age)
	if away < 1.0:
		_draw_wheel(wheel, away * (size.y - wheel.c.y + wheel.ry + 40.0))
	var gloss: float = desk.gloss()
	var centre := mid + Vector2(0, -u * 0.05)
	var grow := clampf(age / 0.55, 0.0, 1.0) - 1.0
	var zoom := 1.0 + 0.16 * (1.0 + 2.7 * grow * grow * grow + 1.7 * grow * grow)
	# Rays behind a stone worth looking at.
	if gloss >= 0.45:
		var ray := Color(Style.GOLD.lerp(_stone_colour(), 0.25), 0.2 * gloss * away)
		var clear := Color(ray, 0.0)
		for i in 14:
			var a := _time * 0.25 + i * TAU / 14.0
			var far := u * (2.3 + 0.35 * (i % 2))
			_tri(centre, centre + Vector2.from_angle(a) * far, centre + Vector2.from_angle(a + 0.17) * far, ray, clear, clear)
	_glow(centre, u * 1.7, u * 1.7, Color(1.0, 0.95, 0.8, 0.22 * gloss + 0.05))
	_glow(centre + Vector2(0, u * 1.22), u * 1.0, u * 0.18, Color(0.05, 0.02, 0.1, 0.5))
	_flush()
	var basis := Basis(_turn)
	_draw_stone(basis, centre, u * zoom, false)
	if age < 0.35:
		_glow(centre, u * 2.0, u * 2.0, Color(1, 1, 1, 0.9 * (1.0 - age / 0.35)))
		_flush()
	# A second look from the side, so the pointed back (or the flat one) can be seen.
	if age > 0.35 and size.y > u * 3.2:
		var small := u * 0.44
		var badge := Vector2(maxf(small * 1.5, mid.x - u * 1.05), minf(size.y - small * 1.15, mid.y + u * 1.85))
		_glow(badge, small * 1.6, small * 1.2, Color(1.0, 0.93, 0.8, 0.22))
		_flush()
		var straight := 0.13 if desk.cut == "brilliant" else 0.0
		var turned := straight + (0.35 if desk.cut == "step" else 0.0)
		_draw_stone(Basis(Vector3.RIGHT, 0.07) * Basis(Vector3.UP, turned), badge, small, false)
		var font := ThemeDB.fallback_font
		draw_string_outline(font, badge + Vector2(small * 1.45, 5), "From the side", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, 5, Style.INK)
		draw_string(font, badge + Vector2(small * 1.45, 5), "From the side", HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Style.CREAM)

func _draw_wheel(wheel: Dictionary, down: float) -> void:
	var c: Vector2 = wheel.c + Vector2(0, down)
	var rx: float = wheel.rx
	var ry: float = wheel.ry
	# The motor housing and its shadow.
	_ellipse(c + Vector2(0, ry + 26), rx * 1.04, ry * 0.9, Color(0, 0, 0, 0.25))
	draw_rect(Rect2(c.x - rx * 0.62, c.y, rx * 1.24, ry + 20), Color("#9c2f2a"))
	_ellipse(c + Vector2(0, ry + 20), rx * 0.62, ry * 0.6, Color("#9c2f2a"))
	draw_circle(c + Vector2(-rx * 0.4, ry + 14), 6, Style.GOLD)
	draw_circle(c + Vector2(-rx * 0.4 + 18, ry + 16), 6, Style.TEAL)
	# The lap itself.
	_ellipse(c + Vector2(0, 11), rx, ry, Style.INK)
	_ellipse(c + Vector2(0, 8), rx - 3, ry - 2, Color("#7d8a9c"))
	_ellipse(c, rx, ry, Style.INK)
	var polisher: bool = "polisher" in desk.tools
	_ellipse(c, rx - 4, ry - 3, Color("#d5e2ee") if polisher else Color("#c9cfd6"))
	for k in [0.78, 0.56, 0.34]:
		_ring(c, rx * k, ry * k, Color(0.35, 0.42, 0.55, 0.35), 2.0)
	for i in 6:
		var a := _spin + i * TAU / 6.0
		var d := Vector2(cos(a) * rx, sin(a) * ry)
		draw_line(c + d * 0.22, c + d * 0.93, Color(1, 1, 1, 0.55 if i % 2 == 0 else 0.25), 3.0, true)
	_ellipse(c, rx * 0.12, ry * 0.16, Style.INK)
	_ellipse(c, rx * 0.07, ry * 0.09, Style.GOLD)

func _draw_stick(u: float, centre: Vector2) -> void:
	var far := centre + Vector2(u * 1.5, -u * 1.1)
	draw_line(centre, far, Style.INK, u * 0.22, true)
	draw_line(centre, far, Color("#b97a43"), u * 0.22 - 7.0, true)
	var brass := centre.lerp(far, 0.55)
	draw_line(centre, brass, Style.INK, u * 0.18, true)
	draw_line(centre, brass, Color("#e8b33c"), u * 0.18 - 7.0, true)
	if "dops" in desk.tools:
		var g := centre.lerp(far, 0.82)
		var teeth := PackedVector2Array()
		var turned: float = desk.facet_angle() * 2.0 + (desk.needle - desk.aim_target if desk.phase == "aim" or desk.phase == "look" else 0.0) * 3.0
		for i in 24:
			var a := turned + i * TAU / 24.0
			var r := u * (0.25 if i % 2 == 0 else 0.2)
			teeth.append(g + Vector2(cos(a), sin(a)) * r)
		draw_colored_polygon(teeth, Color("#e8b33c"))
		teeth.append(teeth[0])
		draw_polyline(teeth, Style.INK, 3.0, true)
		draw_circle(g, u * 0.07, Style.INK)

func _stone_colour() -> Color:
	return desk.stone_colour()

## Where the middle of the stone is now, and where it meets the lap. In the hand it rides above the lap;
## put down, its lowest point sits on it.
func _place(basis: Basis, u: float) -> Vector2:
	var wheel := _wheel()
	var shape := _project(basis, u)
	var hand := _middle()
	var lap_y: float = wheel.c.y + wheel.ry * 0.12
	var lowest: float = shape.lowest
	var put := Vector2(wheel.c.x, lap_y - lowest - lerpf(u * 0.16, -3.0, _press))
	var centre := hand.lerp(put, _dip)
	_contact = Vector2(centre.x + shape.low_x, centre.y + lowest)
	_contact_half = maxf(u * 0.14, shape.low_half)
	return centre

## The stone's size on screen round its middle: its lowest point, and how wide it is down there.
func _project(basis: Basis, u: float) -> Dictionary:
	var pivot := Vector3(0, desk.pivot_y, 0)
	var all := PackedVector2Array()
	var lowest := -1e9
	for f in desk.stone:
		for p in f.p:
			var q: Vector3 = basis * (p - pivot)
			var at := Vector2(q.x, -q.y) * u
			all.append(at)
			lowest = maxf(lowest, at.y)
	var left := 1e9
	var right := -1e9
	for at in all:
		if at.y > lowest - maxf(4.0, u * 0.06):
			left = minf(left, at.x)
			right = maxf(right, at.x)
	return {"lowest": lowest, "low_x": (left + right) * 0.5, "low_half": (right - left) * 0.5}

func _ramp(dark: Color, base: Color, light: Color, t: float) -> Color:
	return dark.lerp(base, t * 2.0) if t < 0.5 else base.lerp(light, (t - 0.5) * 2.0)

## One stone, turned by basis, its pivot at centre, u pixels to a unit. marks: show the guide and glints.
func _draw_stone(basis: Basis, centre: Vector2, u: float, marks: bool) -> void:
	var pivot := Vector3(0, desk.pivot_y, 0)
	var dome: bool = desk.cut == "cabochon"
	var reveal: bool = desk.phase == "reveal"
	var lamp := Vector3(-0.45, 0.62, 0.65).normalized()
	var halves: Array = []
	for l in LAMPS:
		halves.append((l.normalized() + Vector3(0, 0, 1)).normalized())
	var base := _stone_colour()
	var light := base.lerp(Color.WHITE, 0.72)
	var dark := base.darkened(0.55)
	if desk.species == "diamond" and not desk.practice:
		base = Color("#a9cdf5")
		dark = Color("#3d5288")
	var gloss: float = desk.gloss() if reveal else 1.0
	# Rough is the same stone behind a frosted, earthy skin.
	var skin := base.lerp(Color("#96877a"), 0.45)
	var all := PackedVector2Array()
	var front: Array = []
	var back: Array = []
	for f in desk.stone:
		var pts := PackedVector2Array()
		var depth := 0.0
		for p in f.p:
			var q: Vector3 = basis * (p - pivot)
			pts.append(centre + Vector2(q.x, -q.y) * u)
			depth += q.z
		all.append_array(pts)
		var n: Vector3 = basis * f.n
		if n.z > 0.0:
			front.append([f, pts, n, depth / pts.size()])
		else:
			back.append([f, pts])
	var hull := Geometry2D.convex_hull(all)
	if hull.size() < 4:
		return
	if dome:
		front.sort_custom(func(a: Array, b: Array) -> bool: return a[3] < b[3])
		# The body first, so no gap can show between the little faces of the skin.
		var body := dark if desk.facet_scores.size() >= desk.facets else skin.darkened(0.3)
		draw_colored_polygon(hull.slice(0, hull.size() - 1), body)
	var edges := PackedVector2Array()
	var edge_colours := PackedColorArray()
	var rough_edges := PackedVector2Array()
	var rough_colours := PackedColorArray()
	var grit: Array = []
	var scars: Array = []          # [points, colour, width], over the faces
	var middles := {}              # dome: ring and place round -> where that little face is
	var glints: Array = []
	var axis_shown: Vector3 = desk.axis
	var flash := maxf(0.0, 1.0 - _flash_age / 0.55)
	for e in front:
		var f: Dictionary = e[0]
		var pts: PackedVector2Array = e[1]
		var n: Vector3 = e[2]
		var count := pts.size()
		var mid := Vector2.ZERO
		for p in pts:
			mid += p
		mid /= count
		var shine := clampf(n.dot(lamp), 0.0, 1.0)
		var bright := 0.0
		for h in halves:
			bright = maxf(bright, pow(maxf(0.0, n.dot(h)), 60.0))
		var rock: bool = f.tone < 0.14 and desk.habit != "glass"
		var rough_colour := Color("#8a6a55").lerp(skin, 0.3) if rock else skin
		var lit := clampf(shine * 0.8 + f.tone * 0.3, 0.0, 1.0)
		rough_colour = rough_colour.darkened(0.5).lerp(rough_colour.lightened(0.3), lit)
		if dome:
			if f.ring < 8:
				middles[f.ring * 100 + f.around] = mid
			var cols := PackedColorArray()
			for i in count:
				var vn: Vector3 = basis * f.vn[i]
				var mottle: float = f.m[i]
				var earth := smoothstep(0.3, 0.75, mottle) if desk.habit != "glass" else 0.0
				var matte := skin.lerp(Color("#8a6a55"), earth * 0.8)
				var soft := clampf(vn.dot(lamp) * 0.75 + 0.22 + mottle * 0.16, 0.0, 1.0)
				matte = matte.darkened(0.5).lerp(matte.lightened(0.32), soft)
				var t := clampf(vn.dot(lamp) * 0.72 + 0.2 + 0.1 * maxf(0.0, -vn.y), 0.0, 1.0)
				var smooth := _ramp(dark, base, light, t * 0.92)
				# Light coming through the far side of a translucent stone.
				smooth = smooth.lerp(base.lightened(0.25), 0.5 * clampf(-vn.y * 0.9 + vn.x * 0.3, 0.0, 1.0))
				smooth = smooth.lerp(Color.WHITE, 0.35 * pow(1.0 - clampf(vn.z, 0.0, 1.0), 3.0) * gloss)
				var c := matte.lerp(smooth, smoothstep(0.35, 0.98, f.g[i]))
				var worn: float = f.w[i] * smoothstep(0.2, 0.8, f.g[i])
				if worn > 0.0:
					# Clouded and uneven, with no shine.
					var fog := DULL.lerp(base, 0.3).darkened(0.45).lerp(DULL.lightened(0.35).lerp(base, 0.2), clampf(soft + mottle * 0.3, 0.0, 1.0))
					c = c.lerp(fog, minf(0.85, worn * 0.95))
				if f.chip:
					# A fresh break is pale and dull.
					c = skin.lerp(Color.WHITE, 0.62).darkened(0.3 * (1.0 - soft))
				if flash > 0.0 and _flash_around > -9.0 and absf(angle_difference(atan2(f.p[i].z, f.p[i].x), _flash_around)) < 0.8:
					c = c.lerp(Color.WHITE, flash * 0.6 * f.g[i])
				cols.append(c)
			for i in range(1, count - 1):
				_tri(pts[0], pts[i], pts[i + 1], cols[0], cols[i], cols[i + 1])
			# Pits and frost where the skin is still untouched.
			if f.tag == Geo.ROUGH and f.g[0] < 0.4 and f.ring > 0:
				if (f.around * 7 + f.ring * 3) % 4 == 0:
					grit.append([mid.lerp(pts[0], f.tone), fposmod(f.tone * 5.0, 1.0)])
		elif f.tag == Geo.ROUGH:
			# A frosted face with the colour glowing up through the middle of it.
			var heart := rough_colour.lerp(base.lightened(0.15), 0.0 if rock else 0.3 + 0.2 * f.tone)
			var cols := PackedColorArray()
			for i in count:
				var jitter := fposmod((f.p[i].x * 7.3 + f.p[i].y * 11.9 + f.p[i].z * 5.1), 1.0) - 0.5
				cols.append(rough_colour.lightened(jitter * 0.3) if jitter > 0.0 else rough_colour.darkened(-jitter * 0.3))
			for i in count:
				_tri(mid, pts[i], pts[(i + 1) % count], heart, cols[i], cols[(i + 1) % count])
			var edge := Color(1, 1, 1, 0.42) if shine > 0.45 else Color(0.18, 0.08, 0.18, 0.5)
			for i in count:
				rough_edges.append(pts[i])
				rough_edges.append(pts[(i + 1) % count])
				rough_colours.append(edge)
			if not rock:
				grit.append([mid.lerp(pts[0], 0.55), f.tone])
				grit.append([mid.lerp(pts[count / 2], 0.35), 1.0 - f.tone])
				if bright > 0.15 or (f.tone > 0.82 and sin(_time * 3.0 + f.tone * 40.0) > 0.7):
					glints.append([pts[int(f.tone * count) % count], u * 0.11])
			# Growth lines along the crystal's sides.
			if desk.habit != "glass" and desk.habit != "diamond" and not rock and absf(f.n.dot(axis_shown)) < 0.35:
				_striations(f, basis, centre, u, rough_edges, rough_colours)
		else:
			var wear: float = f.get("wear", 0.0)
			bright *= maxf(0.0, 1.0 - wear * 2.0)
			_polished(f, pts, mid, n, shine, bright, [dark, base, light], gloss, flash, reveal, wear)
			if wear > 0.1:
				_scar(scars, f, pts, mid, u, wear, base)
			var line := Color(1, 1, 1, 0.55 * clampf(gloss + 0.2, 0.0, 1.0) * (1.0 - wear * 0.6))
			if f.tag == Geo.BREAK:
				line = Color(1, 1, 1, 0.8)
			for i in count:
				edges.append(pts[i])
				edges.append(pts[(i + 1) % count])
				edge_colours.append(line)
			if bright > 0.45 and gloss > 0.4 and marks or bright > 0.6 and reveal:
				glints.append([pts[int(f.tone * 17.0) % count], u * 0.3 * bright * gloss])
	_flush()
	if not rough_edges.is_empty():
		draw_multiline_colors(rough_edges, rough_colours, 1.5)
	for g in grit:
		draw_circle(g[0], 1.6 + 1.4 * g[1], Color(1, 1, 1, 0.3) if g[1] > 0.55 else Color(0.2, 0.1, 0.18, 0.35))
	if not edges.is_empty():
		draw_multiline_colors(edges, edge_colours, 1.5 if u > 60.0 else 1.0, true)
	if dome:
		_dome_scars(scars, middles, u, base)
	for s in scars:
		if s[0].size() > 1:
			draw_polyline(s[0], s[1], s[2], true)
	# The back edges show through a polished stone.
	if not dome and gloss > 0.4:
		var through := PackedVector2Array()
		for e in back:
			if e[0].tag != Geo.ROUGH:
				var pts: PackedVector2Array = e[1]
				for i in pts.size():
					through.append(pts[i])
					through.append(pts[(i + 1) % pts.size()])
		if not through.is_empty():
			draw_multiline(through, Color(1, 1, 1, 0.14), 1.0)
	draw_polyline(hull, Style.INK, 4.0 if u > 60.0 else 2.5, true)
	if dome:
		_dome_highlight(basis, centre, u, gloss)
	if marks and (desk.phase == "aim" or desk.phase == "look" or desk.phase == "grind"):
		_draw_guide(basis, centre, u)
	var shown := 0
	for g in glints:
		if g[1] > 2.0 and shown < 5:
			shown += 1
			_star(g[0], g[1] * (0.75 + 0.25 * sin(_time * 7.0 + shown * 2.0)), Color.WHITE)
	if reveal and gloss > 0.4 and u > 60.0 and not dome:
		for i in int(2 + gloss * 5.0):
			var at: Vector2 = hull[(i * 5 + 1) % (hull.size() - 1)].lerp(centre, 0.1 + 0.4 * fposmod(i * 0.618, 1.0))
			var s := u * 0.22 * maxf(0.0, sin(_time * 3.5 + i * 2.1))
			if s > 1.0:
				_star(at, s, Color.WHITE)

## A polished flat: a fan of little wedges of light and dark, symmetrical round the stone, that changes
## as it turns.
func _polished(f: Dictionary, pts: PackedVector2Array, mid: Vector2, n: Vector3, shine: float, bright: float,
		ramp: Array, gloss: float, flash: float, reveal: bool, wear: float) -> void:
	var count := pts.size()
	var table: bool = f.n.y > 0.999
	var turn := 0.13 if desk.cut == "brilliant" else 0.0
	var az := atan2(f.n.z, f.n.x) - turn
	var el := acos(clampf(f.n.y, -1.0, 1.0))
	var pattern := 0.0
	if desk.cut == "step":
		# Long steps: light and dark rings.
		pattern = (0.17 if int(el * 4.6) % 2 == 0 else -0.14) + (0.05 if posmod(int(round(az / (TAU / 8.0))), 2) == 0 else -0.05)
	elif not table:
		var sixteenth := posmod(int(round(az / (TAU / 16.0))), 2)
		pattern = 0.17 if sixteenth == 0 else -0.15
		if el > 0.28 and el < 0.48:
			pattern = 0.27 if posmod(int(round(az / (TAU / 8.0) - 0.5)), 2) == 0 else 0.08
	var t := clampf(shine * 0.55 + 0.2 + pattern + 0.1 * sin(_turn.y * 9.0 + _turn.x * 7.0 + f.tone * 23.0 + _time * 1.7), 0.0, 1.0)
	var white := bright * 0.85 * gloss
	if flash > 0.0:
		for normal in _flash_normals:
			if f.n.dot(normal) > 0.995:
				white = maxf(white, flash * 0.75)
				break
	var sweep := -1e9
	if reveal and gloss > 0.4 and wear < 0.3:
		sweep = size.x * 0.5 + (fposmod(_time * 0.75, 2.0) - 1.0) * _unit() * 2.6
	var fire := Color.from_hsv(fposmod(f.tone * 3.1 + _time * 0.2, 1.0), 0.45, 1.0)
	var diamond: bool = desk.species == "diamond" and not desk.practice
	var tint := func(value: float, at: Vector2) -> Color:
		var c := _ramp(ramp[0], ramp[1], ramp[2], clampf(value, 0.0, 1.0))
		var add := white
		if sweep > -1e8:
			var off := (at.x + at.y * 0.35 - sweep - size.y * 0.15) / (_unit() * 0.22)
			add = maxf(add, 0.5 * gloss * exp(-off * off))
		if diamond and bright > 0.35:
			c = c.lerp(fire, (bright - 0.35) * gloss)
		if f.tag == Geo.BREAK:
			return Color("#d9cfd6").lerp(ramp[1], 0.25).darkened(0.45 * (1.0 - value))
		if wear > 0.0:
			var patch := 0.5 + 0.5 * sin((at.x - mid.x) * 0.11 + f.tone * 40.0) * sin((at.y - mid.y) * 0.13 + f.tone * 17.0)
			var fog := DULL.lerp(ramp[1], 0.3).darkened(0.4).lerp(DULL.lightened(0.4).lerp(ramp[1], 0.2), clampf(value * 0.6 + patch * 0.5, 0.0, 1.0))
			c = c.lerp(fog, minf(0.88, wear))
		return c.lerp(Color.WHITE, add)
	for i in count:
		var a := pts[i]
		var b := pts[(i + 1) % count]
		var m := (a + b) * 0.5
		# Two wedges to a side, one light and one dark: on the table that draws the star.
		var swing := 0.11
		var one := t + swing
		var two := t - swing
		if not table and i % 2 == 1:
			one = t - swing * 0.4
			two = t + swing * 0.4
		var heart := t + (0.02 if table else 0.1)
		_tri(mid, a, m, tint.call(heart, mid), tint.call(one + 0.04, a), tint.call(one - 0.05, m))
		_tri(mid, m, b, tint.call(heart, mid), tint.call(two - 0.05, m), tint.call(two + 0.04, b))

## Scratches over a spoiled flat, and on a bad one a crack running in from its edge.
func _scar(out: Array, f: Dictionary, pts: PackedVector2Array, mid: Vector2, u: float, wear: float, base: Color) -> void:
	var count := pts.size()
	var reach := 0.0
	for p in pts:
		reach += mid.distance_to(p) / count
	if reach < u * 0.12:
		return
	var thick := clampf(u * 0.014, 1.0, 2.4)
	for k in int(1.0 + wear * minf(6.0, 9.0 * reach / u)):
		var r := fposmod(f.tone * 13.7 + k * 0.618034, 1.0)
		var a := mid.lerp(pts[int(r * count) % count], 0.35 + 0.5 * fposmod(r * 7.0, 1.0))
		var b := mid.lerp(pts[(int(r * count) + 1 + count / 2) % count], 0.2 + 0.6 * fposmod(r * 11.0, 1.0))
		out.append([PackedVector2Array([a, b]), Color(1, 1, 1, 0.25 + 0.4 * wear), thick])
		var off := (b - a).orthogonal().normalized() * thick
		out.append([PackedVector2Array([a + off, b + off]), Color(0.16, 0.08, 0.16, 0.2 + 0.4 * wear), thick])
	if wear > 0.45 and reach > u * 0.2 and f.tag != Geo.BREAK:
		var from := pts[int(f.tone * 29.0) % count]
		var to := mid.lerp(pts[(int(f.tone * 29.0) + count / 2) % count], wear - 0.4)
		var line := _crack(from.lerp(mid, 0.05), to, f.tone)
		for i in line.size():
			if not Geometry2D.is_point_in_polygon(line[i], pts):
				line[i] = from.lerp(to, i / 5.0).lerp(mid, 0.08)
		out.append([line, Color(base.darkened(0.8), 0.9), thick * (1.0 + wear)])

func _crack(from: Vector2, to: Vector2, tone: float) -> PackedVector2Array:
	var line := PackedVector2Array([from])
	var side := (to - from).orthogonal() * 0.1
	for i in range(1, 5):
		line.append(from.lerp(to, i / 5.0) + side * (1.0 if i % 2 == 0 else -1.0) * (0.4 + fposmod(tone * 9.0 + i * 0.37, 1.0)))
	line.append(to)
	return line

## The same on a dome, along the little faces of its skin.
func _dome_scars(out: Array, middles: Dictionary, u: float, base: Color) -> void:
	var thick := clampf(u * 0.02, 1.0, 3.0)
	for i: int in desk.work.size():
		var wear: float = desk.work[i].get("wear", 0.0)
		if wear < 0.1 or i >= desk.facet_scores.size():
			continue
		var middle := int(round(Dome.angle(i) / TAU * Dome.AROUND))
		for k in int(2.0 + wear * 5.0):
			var ring: int = 1 + (k * 2 + i) % 5
			var around: int = middle + (k * 5 + i * 3) % 9 - 4
			var line := PackedVector2Array()
			for s in 4:
				var key: int = (ring + s / 2) * 100 + posmod(around + s, Dome.AROUND)
				if middles.has(key):
					line.append(middles[key])
			out.append([line, Color(1, 1, 1, 0.2 + 0.4 * wear) if k % 2 == 0 else Color(0.16, 0.08, 0.16, 0.25 + 0.4 * wear), thick])
		if wear > 0.45:
			var line := PackedVector2Array()
			for s in 6:
				var key: int = (7 - s) * 100 + posmod(middle - 2 + (s % 2) * 2 + s / 2, Dome.AROUND)
				if middles.has(key):
					line.append(middles[key])
			out.append([line, Color(base.darkened(0.8), 0.95), thick * (1.0 + wear)])

func _striations(f: Dictionary, basis: Basis, centre: Vector2, u: float, lines: PackedVector2Array, colours: PackedColorArray) -> void:
	var across: Vector3 = f.n.cross(desk.axis).normalized()
	var low := 1e9
	var high := -1e9
	for p in f.p:
		low = minf(low, across.dot(p))
		high = maxf(high, across.dot(p))
	var pivot := Vector3(0, desk.pivot_y, 0)
	for k in [0.24, 0.47, 0.78]:
		var at := lerpf(low, high, k)
		var hits: Array = []
		var count: int = f.p.size()
		for i in count:
			var a: Vector3 = f.p[i]
			var b: Vector3 = f.p[(i + 1) % count]
			var da := across.dot(a) - at
			var db := across.dot(b) - at
			if (da < 0.0) != (db < 0.0):
				var q: Vector3 = basis * (a.lerp(b, da / (da - db)) - pivot)
				hits.append(centre + Vector2(q.x, -q.y) * u)
		if hits.size() >= 2:
			lines.append(hits[0].lerp(hits[1], 0.04 + 0.2 * f.tone))
			lines.append(hits[1].lerp(hits[0], 0.06 + 0.25 * fposmod(f.tone * 7.0, 1.0)))
			colours.append(Color(1, 1, 1, 0.22) if k < 0.5 else Color(0.2, 0.08, 0.18, 0.22))

## One soft reflection of the lamp, where the dome faces half-way between it and the eye.
func _dome_highlight(basis: Basis, centre: Vector2, u: float, gloss: float) -> void:
	var half := (Vector3(-0.45, 0.62, 0.65).normalized() + Vector3(0, 0, 1)).normalized()
	var n: Vector3 = basis.inverse() * half
	if n.y < 0.0:
		return
	var scale := Vector3(Dome.WIDE, Dome.HIGH, Dome.DEEP)
	var p := scale * scale * n / (scale * n).length()
	var az := atan2(p.z / Dome.DEEP, p.x / Dome.WIDE)
	var el := asin(clampf(p.y / Dome.HIGH, 0.0, 1.0))
	var ground := 0.0
	var spoiled := 0.0
	for i in desk.work.size():
		spoiled += Dome.share(i, el, az) * float(desk.work[i].get("wear", 0.0))
		ground += Dome.share(i, el, az) * float(desk.work[i].a)
	var strength := smoothstep(0.55, 1.0, ground) * clampf(gloss, 0.15, 1.0) * clampf(1.0 - spoiled * 1.4, 0.0, 1.0)
	if strength <= 0.02:
		return
	var q: Vector3 = basis * (p - Vector3(0, desk.pivot_y, 0))
	var at := centre + Vector2(q.x, -q.y) * u
	_glow(at, u * 0.36, u * 0.23, Color(1, 1, 1, 0.95 * strength), -0.5)
	_glow(at, u * 0.14, u * 0.09, Color(1, 1, 1, strength), -0.5)
	_flush()

## Where the next facet (or pass) will be: a gold tint and marching dashes, dark underneath to stand out.
func _draw_guide(basis: Basis, centre: Vector2, u: float) -> void:
	var pivot := Vector3(0, desk.pivot_y, 0)
	var dome: bool = desk.cut == "cabochon"
	var aim: bool = desk.phase == "aim" or desk.phase == "look"
	var wear: float = desk.aim_wear()      # a crooked aim marks the place at once
	var scars: Array = []
	var spots: Array = []
	var pulse := 0.5 + 0.5 * sin(_time * 6.0)
	var edges := {}
	for f in desk.preview:
		var n: Vector3 = basis * f.n
		if n.z <= 0.05:
			continue
		var pts: PackedVector3Array = f.p
		var flat := PackedVector2Array()
		for p in pts:
			var q: Vector3 = basis * (p - pivot)
			flat.append(centre + Vector2(q.x, -q.y) * u)
		if aim:
			var tint := Color(1.0, 0.95, 0.55, 0.12 + 0.16 * pulse).lerp(Color(DULL, 0.75), wear)
			for i in range(1, flat.size() - 1):
				_tri(flat[0], flat[i], flat[i + 1], tint, tint, tint)
		if wear > 0.1 and flat.size() > 2:
			var mid := Vector2.ZERO
			for p in flat:
				mid += p / flat.size()
			spots.append(mid)
			if not dome:
				_scar(scars, f, flat, mid, u, wear, desk.stone_colour())
		for i in flat.size():
			var j := (i + 1) % flat.size()
			var key := Vector3i(((pts[i] + pts[j]) * 200.0).round())
			# On the dome only the rim of the patch.
			if dome and edges.has(key):
				edges.erase(key)
			else:
				edges[key] = [flat[i], flat[j]]
	_flush()
	if dome and spots.size() > 6:
		var many := spots.size()
		for k in int(2.0 + wear * 5.0):
			var from: Vector2 = spots[(k * 7 + 2) % many]
			var to: Vector2 = from.lerp(spots[(k * 11 + many / 2) % many], 0.6)
			scars.append([_crack(from, to, k * 0.37), Color(1, 1, 1, 0.25 + 0.35 * wear) if k % 3 != 0 else Color(0.12, 0.06, 0.12, 0.3 + 0.6 * wear), 2.0 + wear])
	for s in scars:
		draw_polyline(s[0], s[1], s[2], true)
	var under := PackedVector2Array()
	var dashes := PackedVector2Array()
	var march := fposmod(_time * 24.0, 17.0)
	for e in edges.values():
		var a: Vector2 = e[0]
		var b: Vector2 = e[1]
		var length := a.distance_to(b)
		if length < 1.0:
			continue
		under.append(a)
		under.append(b)
		var along := (b - a) / length
		var from := march - 17.0
		while from < length:
			var start := maxf(from, 0.0)
			var end := minf(from + 11.0, length)
			if end > start:
				dashes.append(a + along * start)
				dashes.append(a + along * end)
			from += 17.0
	if under.is_empty():
		return
	draw_multiline(under, Color(Style.INK, 0.75 if aim else 0.5), 7.0, true)
	if not dashes.is_empty():
		draw_multiline(dashes, Color(1.0, 0.86, 0.3).lerp(Color(1.0, 0.35, 0.35), minf(1.0, wear * 2.0)).lerp(Color.WHITE, pulse * 0.5), 3.5, true)

func _star(at: Vector2, r: float, colour: Color) -> void:
	var core := Color(colour, 1.0)
	var clear := Color(colour, 0.0)
	for d in [Vector2(r, 0), Vector2(0, r)]:
		var side := Vector2(d.y, d.x).normalized() * r * 0.16
		_tri(at - d, at + side, at - side, clear, core, core)
		_tri(at + d, at - side, at + side, clear, core, core)
	_glow(at, r * 0.4, r * 0.4, Color(colour, 0.8))
	_flush()

func _draw_word(u: float, mid: Vector2) -> void:
	var reveal: bool = desk.phase == "reveal"
	if _word == "" or (_word_age > 1.0 and not reveal and desk.phase != "look"):
		return
	var font := ThemeDB.fallback_font
	var pop := 1.0 + 0.5 * maxf(0.0, 1.0 - _word_age * 7.0)
	var fs := int((44.0 if reveal else 28.0) * pop)
	fs = mini(fs, int(size.x / maxf(1.0, _word.length() * 0.62)))
	var w := font.get_string_size(_word, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var y := maxf(fs + 6.0, mid.y - u * 1.45 - (0.0 if reveal else minf(_word_age, 1.0) * 24.0))
	var at := Vector2((size.x - w) * 0.5, y)
	draw_string_outline(font, at, _word, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 12, Style.INK)
	draw_string(font, at, _word, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, _word_colour)
