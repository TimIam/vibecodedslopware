extends ScrollContainer
## A scroll box that is as tall as what it holds, up to max_height, so panels never run off a screen.

var max_height := 400.0
var _content: Control

func _init() -> void:
	horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	# The bar's room is kept even while it is hidden, so what is held is always the same width. With AUTO a
	# line that only just fits wraps when the bar shows, the box grows, the bar goes, the line unwraps, the box
	# shrinks, the bar is back: all deferred, so it never ends and the game freezes ("Message queue out of memory").
	vertical_scroll_mode = ScrollContainer.SCROLL_MODE_RESERVE

func hold(content: Control) -> void:
	_content = content
	content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	add_child(content)
	content.minimum_size_changed.connect(_later)
	content.resized.connect(_later)
	_later()

func set_max_height(h: float) -> void:
	max_height = maxf(48.0, h)
	_later()

func _later() -> void:
	fit.call_deferred()

## A wrapped label asks for a very tall box before it knows its width, and the containers round it do not
## always shrink again once it does. Sort them again whenever something is taller than it needs to be.
func _process(_delta: float) -> void:
	if _content == null or not is_visible_in_tree():
		return
	fit()
	var need := _content.get_combined_minimum_size().y
	if size.y <= custom_minimum_size.y + 1.0 and _content.size.y <= maxf(need, size.y) + 1.0:
		return
	_content.size.y = need
	var node: Node = self
	while node is Container:
		(node as Container).queue_sort()
		node = node.get_parent()

func fit() -> void:
	if _content == null:
		return
	var h := minf(_content.get_combined_minimum_size().y, max_height)
	if absf(custom_minimum_size.y - h) > 0.5:
		custom_minimum_size.y = h
