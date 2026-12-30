extends Control
## The counters, the cutting station, the jeweler's bench and the manager's desk: a button for each the shop has, under the top
## bar in the order they stand, with how many are waiting there, and a little patience bar over the head of anyone who has been kept a while.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Touch = preload("res://ui/touch.gd")

signal picked(station: String)

const TOP := 76.0
const NAMES := {"desk": "Desk", "bench": "Bench", "cut": "Cutting", "register": "Register", "inspect": "Inspect"}

var flow: Node
var buttons := {}             # station -> Button
var _row: HBoxContainer
var _sized := Vector2.ZERO    # how many buttons, how wide each
var _tight := false
var _narrow := false      # five on a phone: the number goes under the name
var _shown := {}              # station -> [text, fill], so a button is only restyled when it changes
var _tag: PanelContainer      # over whoever is on break
var _tag_text: Label
var _tag_bar: ProgressBar
var _work := {}               # role -> {tag, text, bar}: over one of the staff while they serve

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
	var rest := _make_tag("BreakTag", Color("#9b7fd4"))
	_tag = rest.tag
	_tag_text = rest.text
	_tag_bar = rest.bar
	for role in ["cashier", "appraiser", "cutter"]:
		_work[role] = _make_tag("WorkTag_" + role, Style.TEAL)

## A few words over a head, and a bar under them. {tag, text, bar}
func _make_tag(tag_name: String, color: Color) -> Dictionary:
	var tag := Style.panel(Style.CREAM, 10, 4)
	tag.name = tag_name
	tag.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := Ui.vbox(1)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tag.add_child(box)
	var text := Style.label("", 13, Style.INK)
	text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(text)
	var bar := ProgressBar.new()
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(70, 6)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_stylebox_override("background", Style.box(Color.WHITE, 3, 1, Style.INK, 0))
	bar.add_theme_stylebox_override("fill", Style.box(color, 3, 0, Style.INK, 0))
	box.add_child(bar)
	tag.visible = false
	add_child(tag)
	return {"tag": tag, "text": text, "bar": bar}

## Where the hint banner may start while the buttons are up.
func bottom() -> float:
	return TOP + 54.0

## Two broad buttons, or up to five that still fit across a phone.
func _measure(count: int) -> void:
	# A phone on its side: five buttons take no more width than four did, or the words people say beside the
	# row have nowhere to go.
	var room := size.x - 12.0
	if count > 4 and size.x > size.y and size.y < 520.0:
		room = minf(room, 4 * 150.0 + 3 * 6.0)
	var each := minf(150.0, floorf((room - 6.0 * (count - 1)) / count))
	if _sized == Vector2(count, each):
		return
	_sized = Vector2(count, each)
	_shown.clear()
	_tight = each < 128.0
	_narrow = each < 90.0
	_row.add_theme_constant_override("separation", 6 if count > 2 else 10)
	for station in buttons:
		buttons[station].custom_minimum_size.x = each
		buttons[station].add_theme_font_size_override("font_size", 13 if _narrow else (15 if _tight else 19))

func _process(_delta: float) -> void:
	if flow.main == null:
		return
	var up: bool = flow.mode == "job" and not flow.main.inspect.is_open() and not flow.main.office.is_open() \
		and flow.stage != "verdict" and flow.stage != "cutting" and not flow.jeweler.is_open() \
		and not flow.prospect.is_open()
	# The open drawer and the card reader take the whole screen: finish with them first.
	up = up and not (flow.register.visible and (flow.register.cash.is_open() or flow.register.reader.is_open()))
	visible = up
	if not up:
		return
	_show_break()
	_show_work()
	var queue: RefCounted = flow.queue
	# No Bench button with nothing in the safe: a phone has no room for a button with nothing behind it.
	var there := NAMES.keys().filter(func(s): return flow.has_station(s) \
		and (s != "bench" or not Game.safe.is_empty() or queue.station == "bench"))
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
		var n: int = Game.safe.size() if station == "bench" else line.size()    # at the bench: stones waiting for you
		var resting: bool = flow.breaks.who != "" and flow.breaks.phase != "returning" \
			and flow.team.STATION[flow.breaks.who] == station
		var text: String = NAMES[station]
		if station != "desk" and (station != "bench" or n > 0) and not (resting and _narrow):
			text += ("\n(%d)" if _narrow else " (%d)") % n
		if resting:    # nobody at this counter but you, until they are back
			text += "\nbreak %ds" % ceili(flow.breaks.left)
			if not here:
				fill = Color("#cbb9ef")
		if _shown.get(station) == [text, fill]:
			continue
		_shown[station] = [text, fill]
		var b: Button = buttons[station]
		b.text = text
		b.add_theme_font_size_override("font_size", 13 if resting or _narrow else (15 if _tight else 19))
		var pad := 2 if _narrow else (4 if _tight else 10)
		b.add_theme_stylebox_override("normal", Style.box(fill, 16, 5 if here else 3, Style.INK, pad))
		for how in ["pressed", "hover_pressed"]:
			b.add_theme_stylebox_override(how, Style.box(fill.darkened(0.26 if Touch.on() else 0.14), 16, 3, Style.INK, pad))
		b.add_theme_stylebox_override("hover", Style.box(fill if Touch.on() else fill.lightened(0.18), 16, 5 if here else 3, Style.INK, pad))
	_row.reset_size()
	# Ringing up on a wide screen, the register's own screen is in the middle: stand aside for it.
	var aside: bool = size.x > size.y and flow.stage == "register" and queue.station == "register"
	_row.position = Vector2(size.x - _row.size.x - 8.0 if aside else (size.x - _row.size.x) * 0.5, TOP)
	queue_redraw()

## How far along each of the staff is with the customer in front of them.
func _show_work() -> void:
	for role in _work:
		_work[role].tag.visible = false
	for t in flow.queue.everyone():
		if t.stage != "staff" or t.work_all <= 0.0 or t.member.is_empty():
			continue
		var w: Dictionary = _work[t.member.role]
		w.text.text = "%s: %ds" % [t.member.name, ceili(maxf(t.work, 0.0))]
		w.bar.max_value = 100.0
		w.bar.value = 100.0 * (1.0 - t.work / t.work_all)
		_hang(w.tag, t.member.role)

## Puts a tag over one of the staff, if their head is in the picture.
func _hang(tag: Control, role: String) -> void:
	var points: Array = flow.main.shop.speaker_points(role)
	if points.is_empty():
		return
	var at: Vector2 = points[0] - global_position
	if at.x < 0.0 or at.x > size.x or at.y < bottom() or at.y > size.y:
		return
	tag.visible = true
	tag.reset_size()
	tag.position = Vector2(clampf(at.x - tag.size.x * 0.5, 4.0, size.x - tag.size.x - 4.0),
		maxf(bottom(), at.y - tag.size.y - 6.0))

## Who is on break and for how long, over their head wherever the chair is in the picture.
func _show_break() -> void:
	var breaks: RefCounted = flow.breaks
	_tag.visible = false
	if breaks.who == "" or breaks.phase == "returning":
		return
	_tag_text.text = "%s: break %ds" % [breaks.name_of(breaks.who), ceili(breaks.left)]
	_tag_bar.max_value = breaks.SECONDS
	_tag_bar.value = breaks.left
	_hang(_tag, breaks.who)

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
