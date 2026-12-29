extends Control
## A speech bubble with a tail that points at whoever is talking. It fills its parent, never takes a
## click, and keeps itself on screen and off the things it is told to leave alone.
##   var b := Bubble.new()
##   b.say("Mabel", "Hello, dear!", func(): return [head, mouth], func(): return [rect, rect])
## speaker() gives the top of the head and the mouth in screen coordinates, or [] when they are not to be
## seen (the bubble then has no tail). avoid() gives the screen rects it should not cover.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")

const TOP := 74.0           # the game's top bar stays clear
const EDGE := 8.0
const GAP := 24.0           # room for the tail between the bubble and the speaker
const RADIUS := 18.0
const PAD := 13             # inside the panel, border included
const WIDE := 340.0         # the most a bubble is wide: on a desktop, and on an upright phone
const NARROW := 300.0
const NARROWEST := 110.0
const TAIL := 11.0          # half the width of the tail where it leaves the bubble
const MOST_TAIL := 56.0
const STAY := 900.0         # how much worse its old place may be before a bubble moves
const SETTLE := 0.4         # new words may still move while the screen lays itself out

var panel: PanelContainer
var name_label: Label
var line_label: Label
var font_size := 17
var _tail: Control
var _speaker := Callable()
var _avoid := Callable()
var _life := 0.0            # seconds left, or 0 to stay until hushed
var _place := -1            # which of the places round the speaker it is in
var _from := Vector2.ZERO   # the tail, from the bubble's edge to its tip
var _tip := Vector2.ZERO
var _sized := Vector2.ZERO  # the screen the words were last measured for
var _new := 0.0             # seconds left of SETTLE

func _init() -> void:
	name = "Bubble"
	visible = false
	Ui.full(self)
	panel = Style.panel(Style.CREAM, int(RADIUS), PAD)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(panel)
	var words := Ui.vbox(0)
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(words)
	name_label = Style.label("", 14, Style.PLUM)
	words.add_child(name_label)
	line_label = Style.label("", font_size, Style.INK)
	line_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	words.add_child(line_label)
	_tail = Control.new()
	_tail.mouse_filter = Control.MOUSE_FILTER_IGNORE
	Ui.full(_tail)
	_tail.draw.connect(_draw_tail)
	add_child(_tail)

## life: hides by itself after this long.
func say(who: String, line: String, speaker := Callable(), avoid := Callable(), life := 0.0) -> void:
	_speaker = speaker
	_avoid = avoid
	_life = life
	if not visible or line_label.text != line or name_label.text != who:
		name_label.text = who
		name_label.visible = who != ""
		line_label.text = line
		_place = -1
		_new = SETTLE
		_sized = Vector2.ZERO
	visible = true
	refresh()

func hush() -> void:
	visible = false
	_place = -1

## The bubble's own rect on screen, or an empty one while it is hidden.
func rect() -> Rect2:
	return Rect2(panel.get_global_rect()) if is_visible_in_tree() else Rect2()

func tail_tip() -> Vector2:
	return global_position + _tip

func _process(delta: float) -> void:
	if not visible:
		return
	_new -= delta
	if _life > 0.0:
		_life -= delta
		if _life <= 0.0:
			hush()
			return
	refresh()

## Sizes the bubble to its words and puts it by the speaker.
func refresh() -> void:
	if not visible or size.x < 1.0 or size.y < 1.0:
		return
	if _sized != size:
		_sized = size
		_measure()
	var want := Vector2(panel.custom_minimum_size.x, panel.get_combined_minimum_size().y)
	panel.size = want
	var origin := global_position
	var points: Array = _speaker.call() if _speaker.is_valid() else []
	if points.is_empty():
		panel.position = Vector2((size.x - want.x) * 0.5, TOP + 56.0)
		_tip = _from
		_tail.visible = false
		return
	var head: Vector2 = points[0] - origin
	var mouth: Vector2 = points[1] - origin
	var tall := maxf(30.0, mouth.y - head.y)
	var face := Rect2(head.x - tall * 0.75, head.y, tall * 1.5, tall * 1.25)
	var keep: Array = _avoid.call() if _avoid.is_valid() else []
	var places := [
		Vector2(head.x - want.x * 0.5, head.y - GAP - want.y),
		Vector2(head.x - want.x - 12.0, head.y - GAP - want.y * 0.6),
		Vector2(head.x + 12.0, head.y - GAP - want.y * 0.6),
		Vector2(face.position.x - GAP - want.x, mouth.y - want.y * 0.5),
		Vector2(face.end.x + GAP, mouth.y - want.y * 0.5),
		Vector2(head.x - want.x * 0.5, face.end.y + GAP),
		Vector2(EDGE, TOP + 56.0),
		Vector2(size.x - want.x - EDGE, TOP + 56.0),
	]
	var low := Vector2(EDGE, TOP)
	var high := Vector2(maxf(EDGE, size.x - want.x - EDGE), maxf(TOP, size.y - want.y - EDGE))
	var best := -1
	var best_cost := INF
	var old_cost := INF
	for i in places.size():
		var at: Vector2 = (places[i] as Vector2).clamp(low, high)
		var box := Rect2(at, want)
		var cost := i * 120.0 + box.get_center().distance_to(mouth) * 6.0
		cost += box.intersection(face).get_area() * 2.0
		for other in keep:
			var r := Rect2((other as Rect2).position - origin, (other as Rect2).size)
			if box.intersects(r):
				cost += 3000.0 + box.intersection(r).get_area()
		places[i] = at
		if cost < best_cost:
			best = i
			best_cost = cost
		if i == _place:
			old_cost = cost
	if _place < 0 or _new > 0.0 or old_cost > best_cost + STAY:
		_place = best
	panel.position = (places[_place] as Vector2).round()
	_point(mouth)
	_tail.queue_redraw()

## As wide as the words need, up to the most for this screen; then as tall as that makes them.
func _measure() -> void:
	var font := line_label.get_theme_font("font")
	var most := minf(NARROW if size.y > size.x else WIDE, size.x - 2.0 * EDGE)
	var need := font.get_string_size(line_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	need = maxf(need, font.get_string_size(name_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x)
	var inner := clampf(ceilf(need) + 4.0, NARROWEST - 2.0 * PAD, most - 2.0 * PAD)
	line_label.custom_minimum_size.x = inner
	line_label.size.x = inner
	panel.custom_minimum_size.x = inner + 2.0 * PAD

## The tail leaves the edge of the bubble nearest the speaker's mouth.
func _point(mouth: Vector2) -> void:
	var box := Rect2(panel.position, panel.size)
	var from := mouth.clamp(box.position, box.end)
	var way := mouth - from
	if way.length() < 10.0:
		_tail.visible = false
		_tip = from
		return
	# Keep the root of the tail off the rounded corners.
	if from.y <= box.position.y + 0.5 or from.y >= box.end.y - 0.5:
		from.x = clampf(from.x, box.position.x + RADIUS + TAIL, maxf(box.position.x + RADIUS + TAIL, box.end.x - RADIUS - TAIL))
	else:
		from.y = clampf(from.y, box.position.y + RADIUS * 0.5 + TAIL, maxf(box.position.y + RADIUS * 0.5 + TAIL,
			box.end.y - RADIUS * 0.5 - TAIL))
	way = mouth - from
	_tail.visible = true
	_from = from
	_tip = from + way.normalized() * clampf(way.length() - 6.0, 8.0, MOST_TAIL)

func _draw_tail() -> void:
	var box := Rect2(panel.position, panel.size)
	# Which edge it leaves: the root runs along it.
	var flat := _from.y <= box.position.y + 0.5 or _from.y >= box.end.y - 0.5
	var along := Vector2(TAIL, 0) if flat else Vector2(0, TAIL)
	var out := (_tip - _from).normalized()
	var a := _from - along
	var b := _from + along
	# The fill reaches inside the border, so the two join up.
	var inward := Vector2(0, 6.0 * signf(box.get_center().y - _from.y)) if flat \
		else Vector2(6.0 * signf(box.get_center().x - _from.x), 0)
	_tail.draw_colored_polygon(PackedVector2Array([a + inward, a, _tip, b, b + inward]), Style.CREAM)
	var edge := Vector2(0, -2.0 * signf(inward.y)) if flat else Vector2(-2.0 * signf(inward.x), 0)
	_tail.draw_line(a - edge, _tip + out, Style.INK, 4.0, true)
	_tail.draw_line(b - edge, _tip + out, Style.INK, 4.0, true)
	_tail.draw_circle(_tip, 2.0, Style.INK, true, -1.0, true)
