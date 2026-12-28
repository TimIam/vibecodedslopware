extends Control
## Drawn over the 3D picture: the ink outline of the stone, sparkles, the ring round a found
## thing, the lamp of the side light and the diamond tester.

const Style = preload("res://ui/style.gd")

var stage: Node3D            # gem_stage.gd
var mark := {}               # {feature, anchor} to ring, or {}
var tester := ""             # "" off, "diamond" or "not"
var tester_time := 0.0
var sparkle := true
var line_scale := 1.0

var _time := 0.0

func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func start_tester(reading: String) -> void:
	tester = reading
	tester_time = 0.0

func _process(delta: float) -> void:
	_time += delta
	if tester != "":
		tester_time += delta
		if tester_time > 5.0:
			tester = ""
	if is_visible_in_tree():
		queue_redraw()

func _draw() -> void:
	if stage == null or stage.stone.is_empty():
		return
	var hull: PackedVector2Array = stage.silhouette()
	if hull.size() > 2:
		var ink := Style.INK
		var inner := Color(1, 1, 1, 0.55)
		if stage.dish and "colour_skin" in stage.stone.features:
			ink = (stage.stone.color as Color).darkened(0.35)
			inner = Color(stage.stone.color, 0.95)
		var closed := hull.duplicate()
		if closed[0].distance_to(closed[closed.size() - 1]) > 0.01:
			closed.append(closed[0])
		var middle := Vector2.ZERO
		for p in hull:
			middle += p
		middle /= hull.size()
		var rim := PackedVector2Array()
		for p in closed:
			rim.append(p + (middle - p).normalized() * 3.5 * line_scale)
		draw_polyline(rim, inner, 2.0 * line_scale, true)
		draw_polyline(closed, ink, 4.5 * line_scale, true)
		for p in closed:
			draw_circle(p, 2.2 * line_scale, ink)
	if stage.side and not stage.dish:
		_draw_lamp()
	if sparkle:
		var i := 0
		for g in stage.glints():
			i += 1
			var beat := maxf(0.0, sin(_time * 1.7 + i * 2.1))
			var r: float = (5.0 + 11.0 * beat * beat) * clampf(g[1], 0.3, 1.0) * line_scale
			if beat > 0.15:
				_star(g[0], r, Color(1, 1, 1, 0.55 + 0.4 * beat))
			if i >= 4:
				break
	_draw_mark()
	if tester != "":
		_draw_tester()

func _star(at: Vector2, r: float, color: Color) -> void:
	var pts := PackedVector2Array()
	for k in 8:
		var a := k * TAU / 8.0
		var reach := r if k % 2 == 0 else r * 0.18
		pts.append(at + Vector2(cos(a), sin(a)) * reach)
	draw_colored_polygon(pts, color)

func _draw_lamp() -> void:
	# A little lamp at the left edge, aimed at the stone.
	var at := Vector2(0, size.y * 0.5)
	var body := PackedVector2Array([at + Vector2(-2, -20), at + Vector2(22, -27), at + Vector2(22, 27), at + Vector2(-2, 20)])
	draw_colored_polygon(body, Style.GOLD)
	body.append(body[0])
	draw_polyline(body, Style.INK, 3.0, true)
	draw_rect(Rect2(at + Vector2(22, -19), Vector2(7, 38)), Color(1.0, 0.97, 0.8))
	for k in [-1, 0, 1]:
		var from := at + Vector2(36, k * 17)
		draw_line(from, from + Vector2(20, k * 9), Color(1.0, 0.9, 0.55, 0.85), 3.0, true)

func _draw_mark() -> void:
	if mark.is_empty() or not stage.shows(mark.feature):
		return
	var f: Dictionary = stage.features[mark.feature]
	var i: int = clampi(mark.anchor, 0, f.anchors.size() - 1)
	var a: Array = f.anchors[i]
	var at: Vector2 = stage.project(a[0])
	var r: float = maxf(a[1] * stage.unit_pixels() + 9.0, 24.0) * (1.0 + 0.04 * sin(_time * 5.0))
	var turn := _time * 0.8
	for k in 8:
		var from := turn + k * TAU / 8.0
		draw_arc(at, r, from, from + TAU / 13.0, 8, Style.INK, 7.0 * line_scale, true)
		draw_arc(at, r, from, from + TAU / 13.0, 8, Style.GOLD, 3.5 * line_scale, true)

func _draw_tester() -> void:
	var reach := clampf(tester_time / 0.7, 0.0, 1.0)
	reach = 1.0 - pow(1.0 - reach, 3.0)
	var hull: PackedVector2Array = stage.silhouette()
	var centre: Vector2 = size * 0.5
	# The probe comes down from the top right and rests on the stone.
	var tip := centre + Vector2(stage.unit_pixels() * 0.5, -stage.unit_pixels() * 0.42)
	if hull.is_empty():
		tip = centre
	var from := Vector2(size.x + 90.0, -90.0)
	var at := from.lerp(tip, reach)
	var back := (from - tip).normalized()
	var side := back.orthogonal()
	var needle := PackedVector2Array([at, at + back * 26.0 + side * 4.0, at + back * 26.0 - side * 4.0])
	draw_colored_polygon(needle, Color(0.85, 0.88, 0.95))
	needle.append(at)
	draw_polyline(needle, Style.INK, 2.5, true)
	var a := at + back * 26.0
	var b := at + back * 150.0
	draw_line(a, b, Style.INK, 24.0, true)
	draw_line(a, b, Style.TEAL, 17.0, true)
	draw_line(a + side * 4.0, b + side * 4.0, Color(1, 1, 1, 0.45), 3.0, true)
	draw_circle(a, 11.0, Style.INK)
	draw_circle(a, 8.0, Style.GOLD)
	# The meter.
	var w := minf(230.0, size.x - 20.0)
	var box := Rect2((size.x - w) * 0.5, size.y - 118.0, w, 108.0)
	draw_style_box(Style.box(Style.CREAM, 14, 3, Style.INK, 0), box)
	var font := ThemeDB.fallback_font
	var dial := Vector2(box.get_center().x, box.position.y + 68.0)
	draw_arc(dial, 46.0, PI * 1.12, PI * 1.5, 16, Style.RED, 8.0, true)
	draw_arc(dial, 46.0, PI * 1.5, PI * 1.88, 16, Style.GREEN, 8.0, true)
	var reading := tester_time > 0.8
	var swing := clampf((tester_time - 0.8) / 0.45, 0.0, 1.0)
	var goal := 0.62 if tester == "diamond" else -0.62
	var angle := -PI * 0.5 + lerpf(-0.95, goal, swing) + (sin(tester_time * 24.0) * 0.06 * (1.0 - swing) if reading else 0.0)
	draw_line(dial, dial + Vector2(cos(angle), sin(angle)) * 46.0, Style.INK, 4.0, true)
	draw_circle(dial, 6.0, Style.INK)
	var text := "Testing..."
	var color := Style.SOFT
	if swing >= 1.0:
		text = "DIAMOND" if tester == "diamond" else "NOT DIAMOND"
		color = Style.GREEN if tester == "diamond" else Style.RED
	draw_string(font, Vector2(box.position.x, box.end.y - 12.0), text, HORIZONTAL_ALIGNMENT_CENTER, box.size.x, 22, color)
