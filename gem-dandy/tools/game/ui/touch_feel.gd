extends CanvasLayer
## Added by main.gd for a finger only. A ring wherever the screen is touched, a buzz on a button, no
## accidental second press, and where the page is to draw its full screen button (web/shell.html).
## The button is the page's own, because a browser gives full screen only from a real tap on the page.
## A Control in the group "fullscreen_slot" keeps a place free for it.

const Style = preload("res://ui/style.gd")

const TWICE_MS := 280          # a second tap this soon after a press, on the same spot, was not meant
const TWICE_PIXELS := 44.0
const RING_TIME := 0.32

var main: Node
var _ripples: Control
var _rings: Array = []         # [where, how long ago]
var _press_at := Vector2.ZERO
var _last_at := Vector2(-1000, -1000)
var _last_ms := -10000
var _eating := false
var _placed := ""

func _init(owner_main: Node) -> void:
	main = owner_main
	name = "TouchFeel"
	layer = 100

func _enter_tree() -> void:
	get_tree().node_added.connect(_on_node)

func _ready() -> void:
	_ripples = Control.new()
	_ripples.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_ripples.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ripples.draw.connect(_draw_rings)
	add_child(_ripples)

func _on_node(node: Node) -> void:
	if node is BaseButton:
		node.button_down.connect(func(): Sfx.buzz(8))
		node.pressed.connect(_pressed.bind(node))

## Keys that are meant to be struck again and again carry the meta "repeat".
func _pressed(button: BaseButton) -> void:
	if button.has_meta("repeat"):
		return
	_last_at = _press_at
	_last_ms = Time.get_ticks_msec()

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch and event.pressed:
		_rings.append([event.position, 0.0])
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_eating = Time.get_ticks_msec() - _last_ms < TWICE_MS and event.position.distance_to(_last_at) < TWICE_PIXELS
			_press_at = event.position
		if _eating:
			get_viewport().set_input_as_handled()
			if not event.pressed:
				_eating = false

func _process(delta: float) -> void:
	for ring in _rings:
		ring[1] += delta
	var had := not _rings.is_empty()
	_rings = _rings.filter(func(r): return r[1] < RING_TIME)
	if had:
		_ripples.queue_redraw()
	_place_button()

func _draw_rings() -> void:
	for ring in _rings:
		var k: float = ring[1] / RING_TIME
		var r := 14.0 + 26.0 * ease(k, 0.5)
		_ripples.draw_arc(ring[0], r + 2.0, 0.0, TAU, 32, Color(Style.INK, 0.35 * (1.0 - k)), 5.0, true)
		_ripples.draw_arc(ring[0], r, 0.0, TAU, 32, Color(1, 1, 1, 0.9 * (1.0 - k)), 3.5, true)

## Where the button goes now: a free place kept for it, else the corner of a title or day card.
## Over the handbook, the office, the loupe and the desk it is put away.
func button_rect() -> Rect2:
	if main.flow == null or main.handbook.is_open() or main.office.is_open() or main.inspect.is_open():
		return Rect2()
	for slot in get_tree().get_nodes_in_group("fullscreen_slot"):
		var c := slot as Control
		if c.is_visible_in_tree() and c.size.x > 1.0:
			return c.get_global_rect()
	if main.flow.mode in ["intro", "summary"]:
		return Rect2(main.screen_size().x - 54.0, 8.0, 46.0, 46.0)
	return Rect2()

func _place_button() -> void:
	if not OS.has_feature("web"):
		return
	var rect := button_rect()
	var call := "window.__gdFull&&window.__gdFull.hide()"
	if rect.size.x > 0.0:
		var on_screen: Rect2 = get_tree().root.get_final_transform() * rect
		call = "window.__gdFull&&window.__gdFull.place(%d,%d,%d,%d)" % [roundi(on_screen.position.x),
			roundi(on_screen.position.y), roundi(on_screen.size.x), roundi(on_screen.size.y)]
	if call != _placed:
		_placed = call
		JavaScriptBridge.eval(call, true)
