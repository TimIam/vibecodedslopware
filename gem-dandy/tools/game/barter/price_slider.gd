extends Control
## A big, chunky price slider for mouse and finger. The bar runs from nothing to `top` (the resale);
## only low..high can be chosen, and the part the till cannot pay is greyed.

const Style = preload("res://ui/style.gd")
const KNOB := 20.0

signal moved(value: int)

var top := 100
var low := 10
var high := 100
var step := 10
var value := 50
var asking := 0          # their counter-offer: a pink flag
var last := 0            # the offer already made: a small tick
var _held := false

func _init() -> void:
	custom_minimum_size = Vector2(120, 58)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND

## Sets the value, in steps and in bounds. `tell` says so (the player moved it).
func choose(v: int, tell := false) -> void:
	v = clampi(roundi(float(v) / step) * step, low, high)
	var changed := v != value
	value = v
	queue_redraw()
	if tell and changed:
		moved.emit(value)

func x_of(v: float) -> float:
	return KNOB + clampf(v / maxf(1.0, top), 0.0, 1.0) * (size.x - KNOB * 2.0)

func _enter_tree() -> void:
	add_to_group("clickable")    # speech bubbles stay off it (flow/clickable.gd)

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		_held = event.pressed
		if _held:
			_drag_to(event.position.x)
		accept_event()
	elif event is InputEventMouseMotion and _held:
		if event.button_mask & MOUSE_BUTTON_MASK_LEFT == 0:
			_held = false
			return
		_drag_to(event.position.x)
		accept_event()

func _drag_to(x: float) -> void:
	choose(roundi((x - KNOB) / maxf(1.0, size.x - KNOB * 2.0) * top), true)

func _draw() -> void:
	var mid := size.y * 0.5 + 4.0
	var bar := Rect2(KNOB - 9.0, mid - 9.0, size.x - KNOB * 2.0 + 18.0, 18.0)
	draw_style_box(Style.box(Style.PAPER, 9, 3, Style.INK, 0), bar)
	var at := x_of(value)
	draw_style_box(Style.box(Style.TEAL, 9, 3, Style.INK, 0), Rect2(bar.position, Vector2(at - bar.position.x + 9.0, 18.0)))
	if high < top - step:
		var from := x_of(high)
		draw_style_box(Style.box(Color(Style.INK, 0.35), 8, 0, Style.INK, 0), Rect2(from, mid - 6.0, bar.end.x - 3.0 - from, 12.0))
	if last > 0:
		draw_line(Vector2(x_of(last), mid - 14.0), Vector2(x_of(last), mid + 14.0), Style.SOFT, 4.0, true)
	draw_circle(Vector2(at, mid + 3.0), KNOB, Style.INK, true, -1.0, true)
	draw_circle(Vector2(at, mid), KNOB, Style.INK, true, -1.0, true)
	draw_circle(Vector2(at, mid), KNOB - 3.5, Style.GOLD, true, -1.0, true)
	for i in [-1, 0, 1]:
		draw_line(Vector2(at + i * 6.0, mid - 7.0), Vector2(at + i * 6.0, mid + 7.0), Style.INK, 2.5, true)
	if asking > 0:
		var x := x_of(asking)
		draw_line(Vector2(x, mid - 9.0), Vector2(x, mid - 31.0), Style.INK, 3.0, true)
		var flag := PackedVector2Array([Vector2(x, mid - 32.0), Vector2(x + 17.0, mid - 26.0), Vector2(x, mid - 20.0)])
		draw_colored_polygon(flag, Style.PINK)
		flag.append(flag[0])
		draw_polyline(flag, Style.INK, 2.0, true)
