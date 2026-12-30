extends Control
## A speech bubble with a tail that points at whoever is talking. It fills its parent, never takes a
## click, and never sits on anything that can be clicked, tapped or dragged: it looks for free room as
## near the speaker as there is, making itself narrower and then its words smaller to fit, and it stays
## there until something comes under it.
##   var b := Bubble.new()
##   b.say("Mabel", "Hello, dear!", func(): return [head, mouth], func(): return [rect, circle])
## speaker() gives the top of the head and the mouth in screen coordinates, or [] when they are not to be
## seen (the bubble then has no tail). avoid() gives what it must not cover, in screen coordinates: a
## Rect2, or a circle as Vector3(x, y, radius) (see clickable.gd). shy() gives rects it would rather not.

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
const NARROWER := [250.0, 220.0, 190.0, 165.0, 140.0]    # tried where the full width has no room
const WORDS := [17, 15, 14]    # the words' size: smaller only when there is no room otherwise
const TAIL := 11.0          # half the width of the tail where it leaves the bubble
const MOST_TAIL := 56.0
const LEAST_TAIL := 10.0    # shorter than this is no tail at all
const REACH := 90.0    # a tail that would stop farther than this from the face points at nothing: leave it off
const CLEAR := 4.0          # room left round everything, so that a small stir does not move it
const STAY := 600.0         # how much worse its place may be than the best before a bubble moves
const LOOK_AGAIN := 0.6     # seconds between looks for a much better place
const SETTLE := 0.4         # new words may still move while the screen lays itself out

var panel: PanelContainer
var name_label: Label
var line_label: Label
var shy := Callable()
var optional := false       # goes unsaid rather than cover something: parting words
var crowded := false        # no free room anywhere: it sits where it covers least
var _tail: Control
var _speaker := Callable()
var _avoid := Callable()
var _life := 0.0            # seconds left, or 0 to stay until hushed
var _placed := false
var _offset := Vector2.ZERO # from the speaker's head to the bubble
var _inner := 0.0           # how wide the words are
var _font := 17
var _high := 0.0
var _from := Vector2.ZERO   # the tail, from the bubble's edge to its tip
var _tip := Vector2.ZERO
var _sized := Vector2.ZERO  # the screen the place was found on
var _new := 0.0             # seconds left of SETTLE
var _look := 0.0            # until the next look for a better place
var _heights := {}          # [words' size, width] -> height

func _init() -> void:
	name = "Bubble"
	visible = false
	process_priority = 100    # after the shop and the flow: what they have just put there is seen this frame
	Ui.full(self)
	panel = Style.panel(Style.CREAM, int(RADIUS), PAD)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(panel)
	var words := Ui.vbox(0)
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(words)
	name_label = Style.label("", 14, Style.PLUM)
	words.add_child(name_label)
	line_label = Style.label("", WORDS[0], Style.INK)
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
		_heights = {}
		_placed = false
		_new = SETTLE
	visible = true
	refresh()

func hush() -> void:
	visible = false
	_placed = false

## The bubble's own rect on screen, or an empty one while it is hidden.
func rect() -> Rect2:
	return Rect2(panel.get_global_rect()) if is_visible_in_tree() else Rect2()

func tail_tip() -> Vector2:
	return global_position + _tip

## How tall it is at its full width, for whatever must keep room for it.
func tall() -> float:
	return _height(_widest(WORDS[0]), WORDS[0])

func _process(delta: float) -> void:
	if not visible:
		return
	var before := _new
	_new -= delta
	if before > 0.0 and _new <= 0.0:
		_look = 0.0    # the screen has laid itself out: look once more
	_look -= delta
	if _life > 0.0:
		_life -= delta
		if _life <= 0.0:
			hush()
			return
	refresh()

## Keeps its place by the speaker while that is free, and finds another when it is not.
func refresh() -> void:
	if not visible or size.x < 1.0 or size.y < 1.0:
		return
	if _sized != size:
		_sized = size
		_heights = {}
		_placed = false
	var origin := global_position
	var points: Array = _speaker.call() if _speaker.is_valid() else []
	var head := Vector2(size.x * 0.5, TOP + 180.0)
	var mouth := head
	if not points.is_empty():
		head = points[0] - origin
		mouth = points[1] - origin
	var tall_face := maxf(30.0, mouth.y - head.y)
	var face := Rect2(head.x - tall_face * 0.75, head.y, tall_face * 1.5, tall_face * 1.25)
	var keep := _shapes(_avoid, origin)
	var rather := _shapes(shy, origin)

	var box := Rect2()
	if _placed:
		box = _box_at(head + _offset)
		var free := _clear(box, keep)
		if not free or _look <= 0.0:    # with nowhere free it looks every frame, for room to open up
			_look = LOOK_AGAIN
			var found := _search(head, mouth, face, keep, rather)
			var mine := INF
			if free:
				mine = _cost(box, head, mouth, face, rather) + _price(_inner, _font)
				if _tail_room(box, mouth, keep) < LEAST_TAIL:
					mine += 500.0
			var move: bool = not found.crowded
			if free:
				move = move and mine > found.cost + (60.0 if _new > -LOOK_AGAIN else STAY)
			elif found.crowded:    # no better off anywhere: it stays unless it would cover much less
				move = not crowded or _covered(Rect2(found.at, _sized_as(found)), keep) < _covered(box, keep) - 300.0
			else:
				move = true
			if move:
				box = _take(found, head)
	else:
		_look = LOOK_AGAIN
		box = _take(_search(head, mouth, face, keep, rather), head)
	if optional and not _clear(box, keep):
		hush()
		return
	_put(box)
	if points.is_empty():
		_tail.visible = false
		_tip = box.get_center()
		return
	_point(box, mouth, keep, face)
	_tail.queue_redraw()

static func _shapes(from: Callable, origin: Vector2) -> Array:
	var out := []
	for s in (from.call() if from.is_valid() else []):
		if s is Rect2:
			out.append(Rect2(s.position - origin, s.size))
		else:
			out.append(Vector3(s.x - origin.x, s.y - origin.y, s.z))
	return out

# ---------------------------------------------------------------- finding room

## {at, inner, font, cost, crowded}. Looks everywhere at the full size of words, then smaller.
func _search(head: Vector2, mouth: Vector2, face: Rect2, keep: Array, rather: Array) -> Dictionary:
	var best := {}
	for font in WORDS:
		for inner in _widths(font):
			var w: float = inner + 2.0 * PAD
			var h := _height(inner, font)
			var low := Vector2(EDGE, TOP)
			var high := Vector2(size.x - w - EDGE, size.y - h - EDGE)
			if high.x < low.x or high.y < low.y:
				continue
			# Free room, if there is any, starts at an edge of something or of the screen.
			var xs := [head.x - w * 0.5, head.x + 12.0, head.x - w - 12.0, face.end.x + GAP, face.position.x - GAP - w,
				low.x, high.x]
			for s in keep:
				if s is Rect2:
					xs.append_array([s.end.x + CLEAR, s.position.x - w - CLEAR])
				else:
					xs.append_array([s.x + s.z + CLEAR, s.x - s.z - w - CLEAR])
			var done := {}
			var price := _price(inner, font)
			for raw in xs:
				var x := clampf(roundf(raw), low.x, high.x)
				if done.has(x):
					continue
				done[x] = true
				for gap in _free(x, w, h, low.y, high.y, keep):
					for y in [head.y - GAP - h, mouth.y - h * 0.5, face.end.y + GAP]:
						var box := Rect2(x, clampf(y, gap.x, gap.y), w, h)
						var cost := _cost(box, head, mouth, face, rather) + price
						if not best.is_empty() and cost >= best.cost:
							continue
						if _tail_room(box, mouth, keep) < LEAST_TAIL:
							cost += 500.0
						if best.is_empty() or cost < best.cost:
							best = {"at": box.position, "inner": inner, "font": font, "cost": cost, "crowded": false}
		if not best.is_empty():
			return best
	return _least(head, mouth, face, keep, rather)

## Nowhere is free: the smallest bubble, where it covers least.
func _least(head: Vector2, mouth: Vector2, face: Rect2, keep: Array, rather: Array) -> Dictionary:
	var font: int = WORDS.back()
	var inner: float = _widths(font).back()
	var want := Vector2(inner + 2.0 * PAD, _height(inner, font))
	var high := Vector2(maxf(EDGE, size.x - want.x - EDGE), maxf(TOP, size.y - want.y - EDGE))
	var best := {"at": Vector2(EDGE, TOP), "inner": inner, "font": font, "cost": INF, "crowded": true}
	var least := INF
	for i in 13:
		for j in 25:
			var box := Rect2(Vector2(lerpf(EDGE, high.x, i / 12.0), lerpf(TOP, high.y, j / 24.0)), want)
			var covered := _covered(box, keep) + _cost(box, head, mouth, face, rather) * 0.1
			if covered < least:
				least = covered
				best.at = box.position
	return best

static func _covered(box: Rect2, keep: Array) -> float:
	var out := 0.0
	for s in keep:
		var r: Rect2 = s if s is Rect2 else Rect2(s.x - s.z, s.y - s.z, s.z * 2.0, s.z * 2.0)
		out += box.intersection(r).get_area()
	return out

func _sized_as(found: Dictionary) -> Vector2:
	return Vector2(found.inner + 2.0 * PAD, _height(found.inner, found.font))

## The stretches of `low`..`high` where the top of a w by h bubble at x would be clear of everything.
static func _free(x: float, w: float, h: float, low: float, high: float, keep: Array) -> Array:
	var blocked: Array[Vector2] = []
	for s in keep:
		if s is Rect2:
			if s.position.x - CLEAR < x + w and s.end.x + CLEAR > x:
				blocked.append(Vector2(s.position.y - CLEAR - h, s.end.y + CLEAR))
		else:
			var aside := maxf(0.0, maxf(x - s.x, s.x - x - w))
			var r: float = s.z + CLEAR
			if aside < r:
				var reach := sqrt(r * r - aside * aside)
				blocked.append(Vector2(s.y - reach - h, s.y + reach))
	blocked.sort()
	var out := []
	var at := low
	for b in blocked:
		if b.x > at and at <= high:
			out.append(Vector2(at, minf(b.x, high)))
		at = maxf(at, b.y)
	if at <= high:
		out.append(Vector2(at, high))
	return out

static func _clear(box: Rect2, keep: Array) -> bool:
	for s in keep:
		if s is Rect2:
			if box.intersects(s):
				return false
		elif Vector2(s.x, s.y).clamp(box.position, box.end).distance_to(Vector2(s.x, s.y)) < s.z:
			return false
	return true

## Nearer is better, and over the speaker's head is best.
static func _cost(box: Rect2, head: Vector2, mouth: Vector2, face: Rect2, rather: Array) -> float:
	var cost := mouth.clamp(box.position, box.end).distance_to(mouth) * 5.0 + box.get_center().distance_to(mouth)
	if box.end.y > head.y:
		cost += 120.0 if box.position.y < face.end.y else 300.0
	cost += box.intersection(face).get_area() * 2.0
	for r in rather:
		if r is Rect2:
			cost += box.intersection(r).get_area()
	return cost

## What being narrow or small-lettered counts against a place.
func _price(inner: float, font: int) -> float:
	return (_widest(font) - inner) * 2.0 + WORDS.find(font) * 500.0

# ---------------------------------------------------------------- size

## As wide as the words need, up to the most for this screen.
func _widest(font_size: int) -> float:
	var font := line_label.get_theme_font("font")
	var most := minf(NARROW if size.y > size.x else WIDE, size.x - 2.0 * EDGE)
	var need := font.get_string_size(line_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	need = maxf(need, font.get_string_size(name_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x)
	return clampf(ceilf(need) + 4.0, NARROWEST - 2.0 * PAD, maxf(NARROWEST, most) - 2.0 * PAD)

## That width, and the narrower ones no word or name would break in.
func _widths(font_size: int) -> Array:
	var widest := _widest(font_size)
	var font := line_label.get_theme_font("font")
	var least := font.get_string_size(name_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
	for word in line_label.text.split(" ", false):
		least = maxf(least, font.get_string_size(word, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x)
	var out := [widest]
	for w in NARROWER:
		var inner: float = w - 2.0 * PAD
		if inner < widest and inner >= least + 4.0:
			out.append(inner)
	return out

func _height(inner: float, font_size: int) -> float:
	var key := Vector2(font_size, inner)
	if not _heights.has(key):
		var words := TextParagraph.new()
		words.width = inner
		words.break_flags = TextServer.BREAK_MANDATORY | TextServer.BREAK_WORD_BOUND | TextServer.BREAK_ADAPTIVE
		words.add_string(line_label.text, line_label.get_theme_font("font"), font_size)
		var h := words.get_size().y + maxi(0, words.get_line_count() - 1) * line_label.get_theme_constant("line_spacing")
		if name_label.text != "":
			h += name_label.get_combined_minimum_size().y
		_heights[key] = ceilf(h) + panel.get_theme_stylebox("panel").get_minimum_size().y
	return _heights[key]

# ---------------------------------------------------------------- putting it there

func _take(found: Dictionary, head: Vector2) -> Rect2:
	_placed = true
	_inner = found.inner
	_font = found.font
	crowded = found.crowded
	_offset = (found.at as Vector2) - head
	_high = _height(_inner, _font)
	line_label.add_theme_font_size_override("font_size", _font)
	line_label.custom_minimum_size.x = _inner
	line_label.size.x = _inner
	panel.custom_minimum_size.x = _inner + 2.0 * PAD
	line_label.update_minimum_size()    # or the panel is as tall as the old words for a frame
	return _box_at(found.at)

func _box_at(at: Vector2) -> Rect2:
	var want := Vector2(_inner + 2.0 * PAD, maxf(_high, panel.get_combined_minimum_size().y))
	var high := Vector2(maxf(EDGE, size.x - want.x - EDGE), maxf(TOP, size.y - want.y - EDGE))
	return Rect2(at.clamp(Vector2(EDGE, TOP), high), want)

func _put(box: Rect2) -> void:
	panel.size = Vector2(box.size.x, panel.get_combined_minimum_size().y)
	panel.position = box.position.round()

## Where the tail leaves the bubble for the speaker's mouth, off its rounded corners.
static func _root(box: Rect2, mouth: Vector2) -> Vector2:
	var from := mouth.clamp(box.position, box.end)
	if from.y <= box.position.y + 0.5 or from.y >= box.end.y - 0.5:
		from.x = clampf(from.x, box.position.x + RADIUS + TAIL, maxf(box.position.x + RADIUS + TAIL, box.end.x - RADIUS - TAIL))
	else:
		from.y = clampf(from.y, box.position.y + RADIUS * 0.5 + TAIL, maxf(box.position.y + RADIUS * 0.5 + TAIL,
			box.end.y - RADIUS * 0.5 - TAIL))
	return from

## How long the tail can be before it would reach something it must not.
static func _tail_room(box: Rect2, mouth: Vector2, keep: Array) -> float:
	if mouth.clamp(box.position, box.end).distance_to(mouth) < 10.0:
		return MOST_TAIL
	var from := _root(box, mouth)
	var way := mouth - from
	var long := clampf(way.length() - 6.0, 8.0, MOST_TAIL)
	way = way.normalized()
	var at := 3.0
	while at <= long:
		if not _clear(Rect2(from + way * at - Vector2(3, 3), Vector2(6, 6)), keep):
			return at - 3.0
		at += 3.0
	return long

## The tail points at the speaker's mouth, and stops short of anything in the way.
func _point(box: Rect2, mouth: Vector2, keep: Array, face: Rect2) -> void:
	box = Rect2(panel.position, panel.size)
	var long := _tail_room(box, mouth, keep)
	if mouth.clamp(box.position, box.end).distance_to(mouth) < 10.0 or long < LEAST_TAIL:
		_tail.visible = false
		_tip = mouth.clamp(box.position, box.end)
		return
	_from = _root(box, mouth)
	_tip = _from + (mouth - _from).normalized() * long
	_tail.visible = _tip.distance_to(_tip.clamp(face.position, face.end)) <= REACH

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
