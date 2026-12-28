extends Control
## The speech box along the bottom: who is talking, what they say, and a few large choices.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const FitScroll = preload("res://flow/fit_scroll.gd")

var panel: PanelContainer
var buttons: Array = []
var _name: Label
var _line: Label
var _text_scroll: ScrollContainer
var _split: BoxContainer
var _choices: HBoxContainer        # never more than two, side by side

func _init() -> void:
	name = "Dialog"
	visible = false
	Ui.full(self)
	panel = Style.panel(Style.CREAM, 20, 13)
	Ui.bottom(self).add_child(panel)
	_split = BoxContainer.new()
	_split.vertical = true
	_split.add_theme_constant_override("separation", 10)
	panel.add_child(_split)
	_text_scroll = FitScroll.new()
	_text_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_split.add_child(_text_scroll)
	var words := Ui.vbox(2)
	_name = Style.label("", 16, Style.PLUM)
	words.add_child(_name)
	_line = Ui.text("", 18)
	words.add_child(_line)
	_text_scroll.hold(words)
	_choices = Ui.hbox(8)
	_split.add_child(_choices)
	resized.connect(_relayout)

func _ready() -> void:
	_choices.minimum_size_changed.connect(func(): _relayout.call_deferred())
	visibility_changed.connect(func(): _relayout.call_deferred())

## choices: [{text, call: Callable, fill: Color, off: bool}]
func say(who: String, line: String, choices: Array = []) -> void:
	_name.text = who
	_line.text = line
	Ui.empty(_choices)
	buttons = []
	for c in choices:
		var fill: Color = c.get("fill", Style.GOLD)
		var b := Ui.wide_button(c.text, fill, 18)
		b.custom_minimum_size = Vector2(140, 46)
		b.disabled = c.get("off", false)
		b.pressed.connect(_pressed.bind(c["call"]))
		_choices.add_child(b)
		buttons.append(b)
	_text_scroll.scroll_vertical = 0
	visible = true
	_relayout.call_deferred()

func _pressed(call: Callable) -> void:
	Sfx.play("click")
	call.call()

## The box stays within the bottom 30% on a desktop and 36% on a phone.
func _relayout() -> void:
	if not visible:
		return
	var tall := size.y > size.x
	var short := size.y < 560.0
	_split.vertical = not short
	_choices.visible = not buttons.is_empty()
	_choices.custom_minimum_size.x = minf(340.0, size.x * 0.45) if short else 0.0
	var limit := size.y * (0.36 if tall else 0.30) - 8.0
	var used := 38.0   # padding, border and the gap between words and buttons
	if _split.vertical and not buttons.is_empty():
		used += _choices.get_combined_minimum_size().y
	_text_scroll.set_max_height(limit - used)
