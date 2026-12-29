extends PanelContainer
## Good news that pops up and goes away on its own: a new level, a stone just cut. It never takes a click.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")

const POP := 0.35
const STAY := 4.0
const FADE := 0.5

var title: Label
var text: Label
var above: Control      # something at the top to stay clear of
var office: Control     # open: it says where a message clears its tabs
var waits_for: Array = []    # cards whose own words come first ("Right call!"); it shows once they close
var _age := -1.0        # seconds on show; below zero there is nothing to tell

func _init() -> void:
	name = "News"
	visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_stylebox_override("panel", Style.box(Color("#f0cf74"), 20, 4, Style.INK, 14))
	var stack := Ui.vbox(4)
	stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(stack)
	title = Ui.text("", 28, Style.PLUM, true)
	stack.add_child(title)
	text = Ui.text("", 17, Style.INK, true)
	stack.add_child(text)

func tell(head: String, words: String) -> void:
	title.text = head
	text.text = words
	_age = 0.0
	_process(0.0)

## Gone at once, when a whole-screen card has its own word for the same news.
func dismiss() -> void:
	_age = -1.0
	visible = false

func _process(delta: float) -> void:
	if _age < 0.0:
		return
	if waits_for.any(func(c): return c.visible):
		visible = false
		_age = 0.0    # it has its whole time once the card is gone
		return
	visible = true
	_age += delta
	var left := POP + STAY + FADE - _age
	if left <= 0.0:
		dismiss()
		return
	modulate.a = clampf(left / FADE, 0.0, 1.0)
	_place()
	scale = Vector2.ONE * float(Tween.interpolate_value(0.7, 0.3, minf(_age, POP), POP, Tween.TRANS_BACK, Tween.EASE_OUT))

func _place() -> void:
	var room := get_parent_area_size()
	var w := minf(420.0, room.x - 30.0)
	text.custom_minimum_size.x = w - 36.0
	title.custom_minimum_size.x = w - 36.0
	size = Vector2(w, get_combined_minimum_size().y)
	var y := room.y * 0.16
	if office != null and office.is_open():
		y = office.banner_y(size.y)
	elif above != null and above.is_visible_in_tree():
		var r := above.get_global_rect()
		if r.position.y < room.y * 0.5:
			y = maxf(y, r.end.y + 10.0)
	position = Vector2((room.x - size.x) * 0.5, y)
	pivot_offset = size * 0.5
