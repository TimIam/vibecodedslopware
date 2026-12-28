extends Control
## The customer's face on the haggling card: 0 insulted .. 4 delighted, easing from one to the next.

const Style = preload("res://ui/style.gd")

var skin := Color("#f2c9a5")
var mood := 2:
	set(v):
		if v != mood:
			mood = v
			_bump = 1.0
var _shown := 2.0
var _bump := 0.0     # a little jump when the face changes
var _time := 0.0

func _init(across := 92.0) -> void:
	custom_minimum_size = Vector2(across, across)
	mouse_filter = Control.MOUSE_FILTER_IGNORE

## No easing: the face as it now is.
func settle() -> void:
	_shown = mood
	_bump = 0.0
	queue_redraw()

func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	_time += delta
	_shown = move_toward(_shown, mood, delta * 9.0)
	_bump = maxf(0.0, _bump - delta * 4.0)
	queue_redraw()

func _draw() -> void:
	var r := minf(size.x, size.y) * 0.5 - 5.0
	var c := size * 0.5 + Vector2(0, -sin(_bump * PI) * 5.0)
	if mood == 0:
		c.x += sin(_time * 34.0) * 1.6
	var m := _shown
	var ring := Style.RED.lerp(Style.GOLD, clampf(m / 2.0, 0.0, 1.0))
	if m > 2.0:
		ring = Style.GOLD.lerp(Style.GREEN, clampf((m - 2.0) / 1.5, 0.0, 1.0))
	draw_circle(c, r + 5.0, Style.INK, true, -1.0, true)
	draw_circle(c, r + 2.0, ring, true, -1.0, true)
	draw_circle(c, r - 4.0, Style.INK, true, -1.0, true)
	draw_circle(c, r - 6.5, skin.lerp(Style.RED, clampf(1.0 - m, 0.0, 1.0) * 0.45), true, -1.0, true)
	var k := r / 40.0
	if m > 3.0:
		for side in [-1.0, 1.0]:
			draw_circle(c + Vector2(side * 21.0, 6.0) * k, 6.0 * k, Color(Style.PINK, 0.55 * (m - 3.0)), true, -1.0, true)
	# Eyes: shut happy arcs when delighted, dots otherwise.
	for side in [-1.0, 1.0]:
		var eye: Vector2 = c + Vector2(side * 12.0, -7.0) * k
		if m > 3.5:
			draw_arc(eye + Vector2(0, 2.0 * k), 5.0 * k, PI * 1.1, PI * 1.9, 10, Style.INK, 3.5 * k, true)
		else:
			draw_circle(eye, 3.8 * k, Style.INK, true, -1.0, true)
		# Brows slant down to the middle when cross, one lifts when they are weighing it up.
		var cross := clampf(2.0 - m, 0.0, 2.0) * 3.2
		var lift := (1.0 - clampf(absf(m - 2.0), 0.0, 1.0)) * (3.5 if side > 0.0 else 0.0)
		var inner: Vector2 = eye + Vector2(-side * 6.0, -8.0 + cross - lift) * k
		var outer: Vector2 = eye + Vector2(side * 6.0, -9.0 - cross * 0.5 - lift) * k
		draw_line(inner, outer, Style.INK, 3.0 * k, true)
	# Mouth: from a deep frown to a wide open grin.
	var curve := clampf((m - 2.0) / 2.0, -1.0, 1.0) * 9.0
	var mid := c + Vector2(0, 14.0) * k
	var lip := PackedVector2Array()
	for i in 13:
		var x := i / 6.0 - 1.0
		lip.append(mid + Vector2(x * 14.0, curve * (0.5 - x * x)) * k)
	if m > 3.5:
		var open := lip.duplicate()
		for i in range(12, -1, -1):
			var x := i / 6.0 - 1.0
			open.append(mid + Vector2(x * 14.0, curve * (0.5 - x * x) + 10.0 * (1.0 - x * x)) * k)
		open.resize(open.size() - 1)    # the corner is already there
		draw_colored_polygon(open.slice(0, 25), Style.INK)
	draw_polyline(lip, Style.INK, 3.5 * k, true)
	if m < 0.5:    # a puff of temper
		var at := c + Vector2(25.0, -24.0) * k
		for i in 4:
			var a := PI * 0.25 + i * PI * 0.5
			var d := Vector2(cos(a), sin(a))
			draw_line(at + d * 3.0 * k, at + d * 10.0 * k, Style.RED, 4.0 * k, true)
