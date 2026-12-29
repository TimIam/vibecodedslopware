extends Control
## The tutorial's friendly pointer: a banner that says what to press, and a pulsing ring round it.
## It never takes a click.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")

var banner: PanelContainer
var text := ""
var _label: Label
var _target = null          # Rect2 of the thing to press, or null
var _to = null              # Rect2 to slide it to, or null
var _top := 76.0            # where it may start: under the top bar and anything below that
var _area := Rect2()
var _bottom := false
var _avoid = null           # Rect2 the words must not sit on, or null
var _t := 0.0
var _ring := StyleBoxFlat.new()
var _edge := StyleBoxFlat.new()

func _init() -> void:
	name = "Pointer"
	visible = false
	Ui.full(self)
	banner = Style.panel(Color("#f0cf74"), 16, 9)
	banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(banner)
	_label = Ui.text("", 17, Style.INK, true)
	banner.add_child(_label)
	for pair in [[_ring, Style.PINK, 5], [_edge, Style.INK, 2]]:
		var s: StyleBoxFlat = pair[0]
		s.draw_center = false
		s.border_color = pair[1]
		s.set_border_width_all(pair[2])
		s.set_corner_radius_all(20)

## area: where the game is (the screen without a docked handbook). avoid: see flow.gd _keep_clear().
func point(hint: String, target, area: Rect2, bottom := false, to = null, avoid = null, top := 76.0) -> void:
	text = hint
	_top = top
	_avoid = avoid
	_target = target
	_to = to
	_area = area
	_bottom = bottom
	visible = hint != ""
	if _label.text != hint:
		_label.text = hint

func _process(delta: float) -> void:
	if not visible:
		return
	_t += delta
	# No wider than its words.
	var need: float = _label.get_theme_font("font").get_string_size(_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
	var w := minf(clampf(ceilf(need) + 34.0, 200.0, 430.0), _area.size.x - 20.0)
	var h := banner.size.y
	var x := _area.position.x + (_area.size.x - w) * 0.5
	# Under the top bar, unless that is where the thing to press is.
	var y := _top
	if _bottom:
		y = size.y - h - 10.0
	elif _target != null:
		var r: Rect2 = _target if _to == null else (_target as Rect2).merge(_to)
		if r.position.y - 14.0 < y + h and r.end.y + 14.0 > y:
			y = minf(r.end.y + 20.0, size.y - h - 8.0)
	# Off the thing to be looked at: beside it on a broad screen, else below or above it.
	if not _bottom and _avoid != null and Rect2(x, y, w, h).intersects(_avoid):
		var clear: Rect2 = _avoid
		var beside := clear.position.x - _area.position.x - 20.0
		if beside >= 220.0:
			w = minf(w, beside)
			x = _area.position.x + 10.0
		elif clear.end.y + h + 16.0 <= size.y and not _covers_target(Rect2(x, clear.end.y + 8.0, w, h)):
			y = clear.end.y + 8.0
		elif clear.position.y - h - 14.0 >= 0.0 and not _covers_target(Rect2(x, clear.position.y - h - 8.0, w, h)):
			y = clear.position.y - h - 8.0
	banner.custom_minimum_size.x = w
	banner.size = Vector2(w, banner.get_combined_minimum_size().y)
	banner.position = Vector2(x, y)
	queue_redraw()

func _covers_target(r: Rect2) -> bool:
	return (_target != null and r.intersects(_target)) or (_to != null and r.intersects(_to))

func _draw() -> void:
	if not visible or _target == null:
		return
	var grow := 2.0 + absf(sin(_t * 4.0)) * 4.0
	for r in [_target, _to]:
		if r != null:
			draw_style_box(_ring, (r as Rect2).grow(grow))
			draw_style_box(_edge, (r as Rect2).grow(grow + 2.0))
	if _to != null:
		_arrow((_target as Rect2).get_center(), (_to as Rect2).get_center())

## From one ring to the other, with a dot that shows which way to drag.
func _arrow(from: Vector2, to: Vector2) -> void:
	var along := to - from
	var length := along.length()
	if length < 100.0:
		return
	var way := along / length
	var a := from + way * 48.0
	var b := to - way * 56.0
	var side := way.orthogonal()
	var head := PackedVector2Array([b + way * 16.0, b - way * 4.0 + side * 13.0, b - way * 4.0 - side * 13.0])
	for pair in [[Style.INK, 11.0], [Style.PINK, 6.0]]:
		draw_line(a, b, pair[0], pair[1], true)
	draw_colored_polygon(head, Style.PINK)
	draw_polyline(head + PackedVector2Array([head[0]]), Style.INK, 2.0, true)
	var at := a.lerp(b, fmod(_t * 0.7, 1.0))
	draw_circle(at, 11.0, Style.INK)
	draw_circle(at, 8.0, Color.WHITE)
