extends Control
## A panel in the middle of its area: title, verdict form, results, day summary.
## `body` scrolls when it must; `foot` (the main buttons) is always in view.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const FitScroll = preload("res://flow/fit_scroll.gd")

var width := 440.0
var drop := 0.0              # on an upright phone: how much of the screen stays clear above it
var side := false            # on a wide screen: at the right, with whoever is talking in view
var headroom := 0.0:         # on an upright phone: kept clear above it for a speech bubble
	set(value):
		if not is_equal_approx(value, headroom):
			headroom = value
			_refit()
var body: VBoxContainer
var foot: VBoxContainer
var panel: PanelContainer
var _centre: CenterContainer
var _scroll: ScrollContainer

func _init(card_width := 440.0, dim := 0.45) -> void:
	width = card_width
	visible = false
	Ui.full(self)
	if dim > 0.0:
		var shade := ColorRect.new()
		shade.color = Color(0.08, 0.045, 0.02, dim)
		Ui.full(shade, false)
		add_child(shade)
	_centre = CenterContainer.new()
	Ui.full(_centre)
	add_child(_centre)
	panel = Style.panel(Style.CREAM, 22, 16)
	_centre.add_child(panel)
	var stack := Ui.vbox(10)
	panel.add_child(stack)
	_scroll = FitScroll.new()
	stack.add_child(_scroll)
	body = Ui.vbox(8)
	_scroll.hold(body)
	foot = Ui.vbox(8)
	stack.add_child(foot)
	resized.connect(_refit)
	foot.minimum_size_changed.connect(func(): _refit.call_deferred())
	visibility_changed.connect(_refit)

func clear() -> void:
	Ui.empty(body)
	Ui.empty(foot)
	_scroll.scroll_vertical = 0
	_refit.call_deferred()

func _refit() -> void:
	panel.custom_minimum_size.x = minf(width, size.x - 20.0)
	_centre.offset_top = maxf(size.y * drop, headroom) if size.y > size.x else 0.0
	_centre.offset_left = maxf(0.0, size.x - width - 32.0) if side and size.x > size.y else 0.0
	# Panel padding, border, gap and a margin to the screen's edge.
	_scroll.set_max_height(size.y - _centre.offset_top - foot.get_combined_minimum_size().y - 74.0)
