extends PanelContainer
## Good news that pops up and goes away on its own: a new level, a stone just cut. It never takes a click.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")

const STAY := 4.0

var title: Label
var text: Label
var above: Control      # something at the top to stay clear of
var _tween: Tween

func _init() -> void:
	name = "News"
	visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_stylebox_override("panel", Style.box(Color("#ffe27a"), 20, 4, Style.INK, 14))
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
	visible = true
	modulate.a = 1.0
	_place()
	scale = Vector2(0.7, 0.7)
	if _tween:
		_tween.kill()
	_tween = create_tween()
	_tween.tween_property(self, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_tween.tween_property(self, "modulate:a", 0.0, 0.5).set_delay(STAY)
	_tween.tween_callback(hide)

## Gone at once, when a whole-screen card has its own word for the same news.
func dismiss() -> void:
	if _tween:
		_tween.kill()
	visible = false

func _process(_delta: float) -> void:
	if visible:
		_place()

func _place() -> void:
	var room := get_parent_area_size()
	var w := minf(420.0, room.x - 30.0)
	text.custom_minimum_size.x = w - 36.0
	title.custom_minimum_size.x = w - 36.0
	size = Vector2(w, get_combined_minimum_size().y)
	var y := room.y * 0.16
	if above != null and above.is_visible_in_tree():
		var r := above.get_global_rect()
		if r.position.y < room.y * 0.5:
			y = maxf(y, r.end.y + 10.0)
	position = Vector2((room.x - size.x) * 0.5, y)
	pivot_offset = size * 0.5
