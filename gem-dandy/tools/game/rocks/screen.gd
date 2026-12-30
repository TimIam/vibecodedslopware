extends Control
## The prospector's rocks on screen: the bag's tray, polishing one (rub it, or hold the button), what came out,
## cutting it, and the tally. What happens to rocks and money is flow/prospect.gd's; the numbers are
## data/rocks.gd; rocks/art.gd draws.
##
## For tests: press(at) / release() / advance(dt), do_step(score).

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Rocks = preload("res://data/rocks.gd")
const Art = preload("res://rocks/art.gd")
const Jewelry = preload("res://data/jewelry.gd")

const HOLD := 1.6          # dirt spots a held button or finger takes off in a second
const CLEAN_ENOUGH := 0.12     # this much dirt left and it is done

var prospect: RefCounted    # flow/prospect.gd
var view := "tray"
var rock_id := ""
var spots: Array = []      # the dirt: Vector3(x, y, how much), in rock radiuses
var pressing := false
var shown := {}            # what came of the last cut: {stone, worth, percent, by}
var board: Control
var _at := Vector2.INF     # where the finger is, INF for the button
var _held_by := ""
var _panel: PanelContainer
var _content: BoxContainer
var _scroll: ScrollContainer
var _body: VBoxContainer
var _foot: BoxContainer
var _info: Label
var _waiting: Label
var _buttons := {}
var _worn := 0.0           # dirt taken off since the last tick of the sound

func _init() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	_panel = Style.panel(Style.CREAM, 22, 12)
	add_child(_panel)
	var stack := Ui.vbox(6)
	_panel.add_child(stack)
	var head := Ui.hbox(8)
	stack.add_child(head)
	head.add_child(Ui.text("The prospector's rocks", 22, Style.PLUM))
	var leave := Style.button("Leave", Style.PAPER, 17)
	leave.custom_minimum_size = Vector2(84, 46)
	leave.pressed.connect(func(): prospect.close())
	leave.set_meta("key", "leave")
	head.add_child(leave)
	_info = Ui.text("", 15, Style.SOFT)
	stack.add_child(_info)
	_waiting = Ui.text("", 15, Style.RED)
	stack.add_child(_waiting)
	_content = BoxContainer.new()
	_content.add_theme_constant_override("separation", 8)
	_content.size_flags_vertical = Control.SIZE_EXPAND_FILL
	stack.add_child(_content)
	board = Art.new()
	board.screen = self
	_content.add_child(board)
	var side := Ui.vbox(8)
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	side.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_content.add_child(side)
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_RESERVE    # AUTO can set it chasing its own size
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	side.add_child(_scroll)
	_body = Ui.vbox(8)
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.add_child(_body)
	_foot = BoxContainer.new()
	_foot.vertical = true
	_foot.add_theme_constant_override("separation", 8)
	side.add_child(_foot)
	resized.connect(_relayout)

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.2, 0.11, 0.27, 0.93))

func _relayout() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	var wide := size.x > size.y and size.x >= 640.0
	var w := minf(size.x - 12.0, 900.0 if wide else 480.0)
	var h := minf(size.y - 10.0, 640.0 if wide else 900.0)
	_content.vertical = not wide
	var picture: bool = view != "tray" and view != "tally"
	board.visible = picture
	if wide:
		board.custom_minimum_size = Vector2(floorf(w * 0.47), 0)
		board.size_flags_vertical = Control.SIZE_EXPAND_FILL
	else:
		board.custom_minimum_size = Vector2(0, clampf(size.y * 0.36, 170.0, 360.0))
		board.size_flags_vertical = Control.SIZE_FILL
	_panel.position = Vector2(floorf((size.x - w) * 0.5), floorf((size.y - h) * 0.5))
	_panel.size = Vector2(w, h)
	_foot.vertical = not (wide and size.y < 520.0)
	queue_redraw()

# ---------------------------------------------------------------- open, shut

func open() -> void:
	visible = true
	shown = {}
	show_tray()
	_relayout()
	_relayout.call_deferred()

func close() -> void:
	visible = false
	release(_held_by)
	view = "tray"
	rock_id = ""

func current() -> Dictionary:
	return prospect.rock(rock_id)

## The rocks still in the bag, or the tally once there are none.
func show_tray() -> void:
	rock_id = ""
	_show("tray" if not Game.rocks.is_empty() else ("tally" if not Game.bag.is_empty() else "tray"))

func refresh() -> void:
	if view == "tray" or view == "tally":
		show_tray()
	else:
		_show(view)

## The next thing to be done with this rock.
func pick(id: String) -> void:
	rock_id = id
	var r := current()
	if r.is_empty():
		show_tray()
	elif not r.polished:
		spots = []
		spots.append(Vector3(0, 0, 1))
		for i in 6:
			var a := Vector2.from_angle(TAU * i / 6.0) * 0.42
			spots.append(Vector3(a.x, a.y, 1.0))
		for i in 12:
			var b := Vector2.from_angle(TAU * i / 12.0 + 0.26) * 0.8
			spots.append(Vector3(b.x, b.y, 1.0))
		_show("polish")
	else:
		_show("reveal")

# ---------------------------------------------------------------- the screens

func _show(what: String) -> void:
	view = what
	release(_held_by)
	_buttons = {}
	Ui.empty(_body)
	Ui.empty(_foot)
	_scroll.scroll_vertical = 0
	_relayout()
	match view:
		"tray":
			_tray()
		"polish":
			_say("Rub the dirt off with your finger or the mouse, or hold the button down.")
			var b := _button(_foot, "polish", "Hold to polish", Style.TEAL, func(): pass, Color.WHITE, 22)
			b.button_down.connect(press.bind(Vector2.INF, "button"))
			b.button_up.connect(release.bind("button"))
		"reveal":
			_reveal()
		"cuts":
			_cuts()
		"cut":
			_cut_result()
		"tally":
			_tally()
	board.queue_redraw()
	_header()

func _say(words: String, color := Style.INK, size := 17, box: Node = null) -> void:
	(box if box != null else _body).add_child(Ui.text(words, size, color))

func _button(box: Node, key: String, text: String, fill: Color, call: Callable, ink := Style.INK, size := 18) -> Button:
	var b := Ui.wide_button(text, fill, size, ink)
	b.set_meta("key", key)
	b.pressed.connect(call)
	box.add_child(b)
	_buttons[key] = b
	return b

func _card(box: Node) -> VBoxContainer:
	var p := PanelContainer.new()
	var look := Style.box(Style.PAPER, 14, 3, Style.INK, 8)
	look.shadow_size = 0
	p.add_theme_stylebox_override("panel", look)
	box.add_child(p)
	var v := Ui.vbox(4)
	p.add_child(v)
	return v

func _tray() -> void:
	if Game.rocks.is_empty():
		_say("The bag is empty.")
	for r in Game.rocks:
		var box := _card(_body)
		var row := Ui.hbox(10)
		box.add_child(row)
		row.add_child(Art.of_rock(r, 52.0))
		var words := Ui.text(Rocks.name_of(r) if r.polished else "A dirty rock", 17)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		words.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(words)
		var b := _button(row, "rock:%s" % r.id, "Cut it" if r.polished else "Polish", Style.TEAL if not r.polished else Style.GOLD,
			pick.bind(r.id), Color.WHITE if not r.polished else Style.INK)
		b.size_flags_horizontal = Control.SIZE_SHRINK_END
		b.custom_minimum_size.x = 92

func _reveal() -> void:
	var r := current()
	if r.is_empty():
		show_tray()
		return
	_say("%s!" % Rocks.name_of(r), Style.GREEN, 22)
	var cut: String = prospect.best_cut()
	if cut == "":
		_say("Learn a cut before you put it to the wheel. It will keep.", Style.RED)
	else:
		_say("A perfect %s of it is worth %s. You keep the percentage you cut." % [
			Business.CUTS[cut].name.to_lower(), Ui.money(Rocks.full_worth(r.tier, cut))])
		_button(_foot, "cut", "Cut it", Style.TEAL, _ask_cut, Color.WHITE, 22)
		var member: Dictionary = prospect.cutter()
		if not member.is_empty():
			_button(_foot, "hand", "Hand it to %s" % member.name, Style.GOLD, hand_over)
	_button(_foot, "back", "Back to the bag", Style.PAPER, show_tray)

func _cuts() -> void:
	var r := current()
	if r.is_empty():
		show_tray()
		return
	_say("Which cut? The harder the cut, the more it can make.", Style.PLUM, 20)
	for cut in prospect.flow.desk.usable():
		_button(_body, "with:%s" % cut, "%s - perfect: %s" % [Business.CUTS[cut].name, Ui.money(Rocks.full_worth(r.tier, cut))],
			Style.GOLD, cut_with.bind(cut))
	_button(_foot, "back", "Back", Style.PAPER, _show.bind("reveal"))

func _cut_result() -> void:
	var s: Dictionary = shown.get("stone", {})
	var worth := int(shown.get("worth", 0))
	var percent := int(shown.get("percent", 0))
	var by: String = shown.get("by", "")
	if worth <= 0:
		_say("It came apart on the wheel. Nothing left but sparkly dust.", Style.RED, 20)
	else:
		_say("%s's %d%% cut!" % [by, percent] if by != "" else "%d%% cut!" % percent,
			Style.GREEN if percent >= 68 else (Style.PLUM if percent >= 45 else Style.RED), 24)
		_say("Your %s is in your safe, worth %s loose. Set it in jewelry for more." % [
			Jewelry.short_name(s.truth), Ui.money(worth)])
	_button(_foot, "next", "Next rock" if not Game.rocks.is_empty() else "See the tally", Style.GREEN, show_tray, Color.WHITE, 22)

func _tally() -> void:
	var paid := int(Game.bag.get("paid", 0))
	var worth := int(Game.bag.get("worth", 0))
	_say("That's the whole bag.", Style.PLUM, 22)
	_say("You paid %s." % Ui.money(paid))
	_say("The stones you cut are worth %s loose." % Ui.money(worth))
	if worth > paid:
		_say("Up %s!" % Ui.money(worth - paid), Style.GREEN, 26)
	elif worth < paid:
		_say("Down %s. That's prospecting." % Ui.money(paid - worth), Style.RED, 24)
	else:
		_say("Dead even.", Style.INK, 24)
	_say("Setting a stone at your bench adds to it.", Style.SOFT, 15)
	_button(_foot, "done", "Done", Style.GREEN, finish, Color.WHITE, 22)

func finish() -> void:
	prospect.done_tally()
	prospect.close()

func _header() -> void:
	var words := "Bag cost %s. Cut so far: %s." % [Ui.money(int(Game.bag.get("paid", 0))), Ui.money(int(Game.bag.get("worth", 0)))]
	if Game.bag.is_empty():
		words = "Register %s." % Ui.money(Game.money)
	if _info.text != words:
		_info.text = words
	var wait := ""
	var flow: Node = prospect.flow
	if flow.mode == "job":
		var n: int = flow.queue.everyone().filter(func(t): return flow.waits_for_you(t)).size()
		if n > 0:
			wait = "%d %s waiting for you in the shop." % [n, "customer is" if n == 1 else "customers are"]
	if _waiting.text != wait:
		_waiting.text = wait
	_waiting.visible = wait != ""

# ---------------------------------------------------------------- polishing

## A press on the rock (at is where), or the button or the space bar held (at is INF).
func press(at := Vector2.INF, source := "button") -> void:
	if not visible or view != "polish":
		return
	pressing = true
	_held_by = source
	_at = at
	_wear(at, 0.2)

func drag(at: Vector2, moved: Vector2) -> void:
	if view != "polish" or not pressing:
		return
	_at = at
	_wear(at, moved.length() / (board.unit() * 0.9))

func release(source := "button") -> void:
	if _held_by == source:
		pressing = false
		_held_by = ""

## Takes this much dirt off round a point, or off the dirtiest spot when there is no point.
func _wear(at: Vector2, amount: float) -> void:
	if view != "polish" or amount <= 0.0:
		return
	var r: float = board.unit()
	var took := 0.0
	if at == Vector2.INF:
		var left := amount
		for i in spots.size():
			if left <= 0.0:
				break
			var off := minf(left, spots[i].z)
			spots[i].z -= off
			left -= off
			took += off
	else:
		for i in spots.size():
			var spot: Vector3 = spots[i]
			if spot.z > 0.0 and at.distance_to(board.centre() + Vector2(spot.x, spot.y) * r) < r * 0.45:
				var off := minf(amount, spot.z)
				spots[i].z -= off
				took += off
	if took <= 0.0:
		return
	_worn += took
	if _worn >= 1.0:
		_worn = 0.0
		Sfx.play("tick")
	board.queue_redraw()
	_check_clean()

## The share of the dirt still on, 0..1.
func dirt() -> float:
	var left := 0.0
	for s in spots:
		left += s.z
	return left / maxf(1.0, spots.size())

func _check_clean() -> void:
	if view != "polish" or dirt() > CLEAN_ENOUGH:
		return
	var r := current()
	if r.is_empty():
		show_tray()
		return
	var was := r.duplicate()
	for i in spots.size():
		spots[i].z = 0.0
	prospect.polished(rock_id)
	if was.tier == "dud":
		Sfx.play("pop")
		_show("dud")
		_say(Rocks.DUDS[abs(hash(rock_id)) % Rocks.DUDS.size()], Style.INK, 20)
		_button(_foot, "next", "Next rock" if not Game.rocks.is_empty() else "See the tally", Style.GREEN, show_tray, Color.WHITE, 22)
		board.dud = was
		board.queue_redraw()
	else:
		Sfx.play("sparkle")
		_show("reveal")

# ---------------------------------------------------------------- cutting

func _ask_cut() -> void:
	var cuts: Array = prospect.flow.desk.usable()
	if cuts.size() == 1:
		cut_with(cuts[0])
	else:
		_show("cuts")

func cut_with(cut: String) -> void:
	prospect.flow.desk.rock(rock_id, cut)

func hand_over() -> void:
	var got: Dictionary = prospect.hand_to_cutter(rock_id)
	if got.is_empty():
		return
	came_out(got)

## The wheel has finished with a rock: show what came of it.
func came_out(got: Dictionary) -> void:
	shown = got
	visible = true
	Sfx.play("sparkle" if int(got.percent) >= 68 else ("good" if int(got.worth) > 0 else "bad"))
	_show("cut")

## Back from the wheel with the rock still whole.
func back_from_wheel() -> void:
	visible = true
	_show("reveal")

## Does whatever is next, for tests and the developer's skip.
func do_step(wanted := 0.9) -> void:
	match view:
		"tray":
			if Game.rocks.is_empty():
				prospect.close()
			else:
				pick(Game.rocks[0].id)
		"polish":
			while view == "polish":
				_wear(Vector2.INF, 2.0)
		"dud", "cut":
			show_tray()
		"reveal":
			if prospect.best_cut() == "":
				prospect.close()
			else:
				_ask_cut()
		"cuts":
			cut_with(prospect.best_cut())
		"tally":
			finish()

# ---------------------------------------------------------------- time and keys

## Lets time pass.
func advance(dt: float) -> void:
	if visible and view == "polish" and pressing:
		_wear(_at, dt * HOLD * (1.0 if _at == Vector2.INF else 0.6))

func _process(delta: float) -> void:
	if not visible:
		return
	_header()
	if not prospect.flow.fast:
		advance(minf(delta, 0.05))

func _unhandled_input(event: InputEvent) -> void:
	if not is_visible_in_tree() or not (event is InputEventKey) or event.keycode != KEY_SPACE or event.echo:
		return
	if event.pressed:
		press(Vector2.INF, "key")
	else:
		release("key")
	get_viewport().set_input_as_handled()

func _notification(what: int) -> void:
	# A finger or key let go while the game was out of focus is never heard of.
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		release(_held_by)
