extends Control
## The counters, the cutting station and the manager's desk: a button for each the shop has, under the top
## bar in the order they stand, with how many are waiting there, and a little patience bar over the head of anyone who has been kept a while.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Touch = preload("res://ui/touch.gd")

signal picked(station: String)

const TOP := 76.0
const NAMES := {"desk": "Desk", "cut": "Cutting", "register": "Register", "inspect": "Inspect"}

var flow: Node
var buttons := {}             # station -> Button
var _row: HBoxContainer
var _sized := Vector2.ZERO    # how many buttons, how wide each
var _tight := false
var _shown := {}              # station -> [text, fill], so a button is only restyled when it changes

func _init(owner_flow: Node) -> void:
	flow = owner_flow
	name = "Stations"
	Ui.full(self)
	_row = Ui.hbox(10)
	add_child(_row)
	for station in NAMES:
		var b := Style.button(NAMES[station], Style.PAPER, 19)
		b.custom_minimum_size = Vector2(150, 46)
		b.pressed.connect(func():
			Sfx.play("click")
			picked.emit(station))
		_row.add_child(b)
		buttons[station] = b

## Where the hint banner may start while the buttons are up.
func bottom() -> float:
	return TOP + 54.0

## Two broad buttons, or up to four that still fit across a phone.
func _measure(count: int) -> void:
	var each := minf(150.0, floorf((size.x - 12.0 - 6.0 * (count - 1)) / count))
	if _sized == Vector2(count, each):
		return
	_sized = Vector2(count, each)
	_shown.clear()
	_tight = each < 128.0
	_row.add_theme_constant_override("separation", 6 if count > 2 else 10)
	for station in buttons:
		buttons[station].custom_minimum_size.x = each
		buttons[station].add_theme_font_size_override("font_size", 15 if _tight else 19)

func _process(_delta: float) -> void:
	if flow.main == null:
		return
	var up: bool = flow.mode == "job" and not flow.main.inspect.is_open() and not flow.main.office.is_open() \
		and flow.stage != "verdict" and flow.stage != "cutting"
	# The open drawer and the card reader take the whole screen: finish with them first.
	up = up and not (flow.register.visible and (flow.register.cash.is_open() or flow.register.reader.is_open()))
	visible = up
	if not up:
		return
	var queue: RefCounted = flow.queue
	var there := NAMES.keys().filter(flow.has_station)
	_measure(there.size())
	for station in NAMES:
		buttons[station].visible = there.has(station)
		if not there.has(station):
			continue
		var line: Array = queue.lines.get(station, [])
		var here: bool = queue.station == station
		var fill: Color = Style.GOLD if here else Style.PAPER
		if not here and not line.is_empty():
			fill = Style.TEAL.lightened(0.45)
			if flow.team.staffed(station) and not flow.waits_for_you(line[0]):
				fill = Style.PAPER.lerp(Style.TEAL, 0.18)    # in good hands
			for t in line:
				if t.limit > 0.0 and t.waited > t.limit * 0.66:
					fill = Style.RED.lightened(0.45)    # about to walk out
		var text: String = NAMES[station] if station == "desk" else "%s (%d)" % [NAMES[station], line.size()]
		if _shown.get(station) == [text, fill]:
			continue
		_shown[station] = [text, fill]
		var b: Button = buttons[station]
		b.text = text
		var pad := 4 if _tight else 10
		b.add_theme_stylebox_override("normal", Style.box(fill, 16, 5 if here else 3, Style.INK, pad))
		for how in ["pressed", "hover_pressed"]:
			b.add_theme_stylebox_override(how, Style.box(fill.darkened(0.26 if Touch.on() else 0.14), 16, 3, Style.INK, pad))
		b.add_theme_stylebox_override("hover", Style.box(fill if Touch.on() else fill.lightened(0.18), 16, 5 if here else 3, Style.INK, pad))
	_row.reset_size()
	# Ringing up on a wide screen, the register's own screen is in the middle: stand aside for it.
	var aside: bool = size.x > size.y and flow.stage == "register" and queue.station == "register"
	_row.position = Vector2(size.x - _row.size.x - 8.0 if aside else (size.x - _row.size.x) * 0.5, TOP)
	queue_redraw()

func _draw() -> void:
	if flow.mode != "job":
		return
	for t in flow.queue.everyone():
		if t.limit <= 0.0 or t.waited < t.limit * 0.3 or not flow.queue.waiting(t):
			continue
		var at: Vector2 = flow.main.shop.customer_screen_position(t.id)
		if at.x < -1000.0:
			continue
		at -= global_position
		var left: float = clampf(1.0 - t.waited / t.limit, 0.0, 1.0)
		var bar := Rect2(at + Vector2(-26.0, -64.0), Vector2(52.0, 10.0))
		if bar.position.y < bottom() or bar.end.y > size.y:
			continue
		draw_style_box(Style.box(Style.CREAM, 5, 2, Style.INK, 0), bar)
		var color: Color = Style.GREEN if left > 0.5 else (Style.GOLD if left > 0.25 else Style.RED)
		draw_rect(Rect2(bar.position + Vector2(2, 2), Vector2((bar.size.x - 4.0) * left, bar.size.y - 4.0)), color)
