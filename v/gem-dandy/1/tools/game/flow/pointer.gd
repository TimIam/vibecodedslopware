extends Control
## The tutorial's friendly pointer: a banner that says what to press, and a pulsing ring round it.
## It never takes a click.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")

var banner: PanelContainer
var text := ""
var _label: Label
var _target = null          # Rect2 of the thing to press, or null
var _area := Rect2()
var _bottom := false
var _t := 0.0
var _ring := StyleBoxFlat.new()
var _edge := StyleBoxFlat.new()

func _init() -> void:
	name = "Pointer"
	visible = false
	Ui.full(self)
	banner = Style.panel(Color("#ffe27a"), 16, 9)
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

## area: where the game is (the screen without a docked handbook).
func point(hint: String, target, area: Rect2, bottom := false) -> void:
	text = hint
	_target = target
	_area = area
	_bottom = bottom
	visible = hint != ""
	if _label.text != hint:
		_label.text = hint

func _process(delta: float) -> void:
	if not visible:
		return
	_t += delta
	var w := minf(430.0, _area.size.x - 20.0)
	banner.custom_minimum_size.x = w
	banner.size = Vector2(w, banner.get_combined_minimum_size().y)
	var h := banner.size.y
	# Under the top bar, unless that is where the thing to press is.
	var y := 76.0
	if _bottom:
		y = size.y - h - 10.0
	elif _target != null:
		var r: Rect2 = _target
		if r.position.y - 14.0 < y + h and r.end.y + 14.0 > y:
			y = minf(r.end.y + 20.0, size.y - h - 8.0)
	banner.position = Vector2(_area.position.x + (_area.size.x - w) * 0.5, y)
	queue_redraw()

func _draw() -> void:
	if not visible or _target == null:
		return
	var r: Rect2 = _target
	var grow := 2.0 + absf(sin(_t * 4.0)) * 4.0
	draw_style_box(_ring, r.grow(grow))
	draw_style_box(_edge, r.grow(grow + 2.0))
