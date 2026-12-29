extends Control
## What is being said, and the choices. Whoever says it gets a speech bubble (bubble.gd); the box along
## the bottom holds only the buttons, as wide as they need. Words with nobody to say them ("Here comes
## Brindle.") go in the box.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Bubble = preload("res://flow/bubble.gd")

const SIZE := 18            # the buttons' words
const BUTTON := 150.0       # the least a choice is wide
const MOST := 460.0         # and the most the box is

var panel: PanelContainer
var bubble: Control
var buttons: Array = []
var avoid := Callable()     # for the bubble: see bubble.gd
var _name: Label
var _line: Label
var _words: VBoxContainer
var _choices: HBoxContainer        # never more than two, side by side

func _init() -> void:
	name = "Dialog"
	visible = false
	Ui.full(self)
	panel = Style.panel(Style.CREAM, 20, 11)
	panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	Ui.bottom(self).add_child(panel)
	var stack := Ui.vbox(8)
	panel.add_child(stack)
	_words = Ui.vbox(2)
	stack.add_child(_words)
	_name = Style.label("", 15, Style.PLUM)
	_words.add_child(_name)
	_line = Ui.text("", SIZE)
	_words.add_child(_line)
	_choices = Ui.hbox(8)
	stack.add_child(_choices)
	bubble = Bubble.new()
	add_child(bubble)
	resized.connect(_fit)

## choices: [{text, call: Callable, fill: Color, off: bool}]. speaker: see bubble.gd; without one the
## words go in the box.
func say(who: String, line: String, choices: Array = [], speaker := Callable()) -> void:
	var aloud := speaker.is_valid()
	_name.text = who
	_line.text = line
	_words.visible = not aloud
	Ui.empty(_choices)
	buttons = []
	for c in choices:
		var fill: Color = c.get("fill", Style.GOLD)
		var b := Ui.wide_button(c.text, fill, SIZE)
		b.disabled = c.get("off", false)
		b.pressed.connect(_pressed.bind(c["call"]))
		_choices.add_child(b)
		buttons.append(b)
	_choices.visible = not buttons.is_empty()
	panel.visible = not aloud or not buttons.is_empty()
	visible = true
	if aloud:
		bubble.say(who, line, speaker, avoid)
	else:
		bubble.hush()
	_fit()

## Nobody is talking: only the choices.
func rest(choices: Array) -> void:
	say("", "", choices, func() -> Array: return [])
	bubble.hush()

## The bubble goes by itself after this long, for when there is something else to look at.
func fade(seconds: float) -> void:
	if bubble.visible:
		bubble.say(bubble.name_label.text, bubble.line_label.text, bubble._speaker, avoid, seconds)

func _process(_delta: float) -> void:
	if visible and not panel.visible and not bubble.visible:
		visible = false

## The words now being said, wherever they are.
func words() -> String:
	return _line.text

func _pressed(call: Callable) -> void:
	Sfx.play("click")
	call.call()

## Each button as wide as its own words, the box as wide as they are.
func _fit() -> void:
	var font := _line.get_theme_font("font")
	var most := minf(MOST, size.x - 16.0) - 2.0 * 11.0 - 8.0
	var wide := 0.0
	for b in buttons:
		var need := maxf(BUTTON, ceilf(font.get_string_size(b.text, HORIZONTAL_ALIGNMENT_LEFT, -1, SIZE).x) + 36.0)
		b.custom_minimum_size = Vector2(minf(need, (most - 8.0 * (buttons.size() - 1)) / buttons.size()), 46)
		b.size_flags_stretch_ratio = need
		wide += need
	wide += 8.0 * maxf(0.0, buttons.size() - 1)
	if _words.visible:
		var line := ceilf(font.get_string_size(_line.text, HORIZONTAL_ALIGNMENT_LEFT, -1, SIZE).x) + 12.0
		wide = maxf(wide, maxf(200.0, line))
	_choices.custom_minimum_size.x = minf(wide, most)
	_line.custom_minimum_size.x = minf(wide, most)
	panel.reset_size.call_deferred()
