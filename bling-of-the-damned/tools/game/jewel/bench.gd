extends Control
## The jeweler's bench on screen: the safe, then one stone through taking it out of the old setting, cleaning,
## recutting if it is chipped, choosing a mount and setting it. What happens to the stone and the money is
## flow/jeweler.gd's; the numbers are data/jewelry.gd's; jewel/board.gd draws.
##
## The setting is three things, each marked 0..1: set the rocking stone down level, press each claw over by
## holding (let go as its tip reaches the ring), and for a halo tap each small diamond into its seat.
##
## For tests: press_button(key), press(at) / release() / advance(dt), auto_finish(score), do_step(score).

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Art = preload("res://jewel/art.gd")
const Board = preload("res://jewel/board.gd")
const Loot = preload("res://data/loot.gd")
const LootCard = preload("res://ui/loot_card.gd")

const GOOD := 0.1          # a claw this near 1 (just right) has full marks
const RATE := 0.55         # how fast a held claw goes over
const MOST := 1.5          # pressed this hard it lets go by itself
const SLIP := 0.3          # let go before this and nothing has happened: press it again
const ROCK := 15.0         # degrees the stone rocks
const ROCK_TIME := 1.8
const TURN := 2.6          # seconds for the little tool to go once round the halo
const BOARD_VIEWS := ["takeout", "clean", "chip", "seat", "prongs", "melee", "done"]

var jeweler: RefCounted    # flow/jeweler.gd
var view := "tray"
var stone_id := ""
var claws_open := [false, false, false, false]
var spots: Array = []      # the dirt: Vector3(x, y, how much), in stone radiuses
var angle := 0.0           # the rocking stone, degrees
var seat_angle := 0.0      # and how it was set down
var pushes: Array = []
var prong := 0
var pressing := false
var melee: Array = []      # each seat: null, or how far out its diamond went in (radians)
var pointer := 0.0
var time := 0.0
var made := {}             # {piece, in_case}
var board: Control
var _stiff: Array = []
var _held_by := ""
var _sure := false         # "sell them all" asked once
var _tray_of := 0
var _panel: PanelContainer
var _content: BoxContainer
var _scroll: ScrollContainer
var _body: VBoxContainer
var _foot: BoxContainer
var _low := false     # a phone on its side: the foot's buttons side by side, the mounts in a row
var _info: Label
var _waiting: Label
var _step: Label
var _buttons := {}
var _rng := RandomNumberGenerator.new()

func _init() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	_rng.randomize()
	_panel = Style.panel(Style.CREAM, 22, 12)
	add_child(_panel)
	var stack := Ui.vbox(6)
	_panel.add_child(stack)
	var head := Ui.hbox(8)
	stack.add_child(head)
	var title := Ui.text("Jeweler's bench", 24, Style.PLUM)
	head.add_child(title)
	var leave := Style.button("Leave", Style.PAPER, 17)
	leave.custom_minimum_size = Vector2(84, 46)
	leave.pressed.connect(func(): jeweler.close())
	leave.set_meta("key", "leave")
	head.add_child(leave)
	_buttons["leave"] = leave
	_info = Ui.text("", 15, Style.SOFT)
	stack.add_child(_info)
	_waiting = Ui.text("", 15, Style.RED)
	stack.add_child(_waiting)
	_content = BoxContainer.new()
	_content.add_theme_constant_override("separation", 8)
	_content.size_flags_vertical = Control.SIZE_EXPAND_FILL
	stack.add_child(_content)
	board = Board.new(self)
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
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.10, 0.06, 0.04, 0.9))

func _relayout() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	var wide := size.x > size.y and size.x >= 640.0
	var w := minf(size.x - 12.0, 900.0 if wide else 480.0)
	var h := minf(size.y - 10.0, 640.0 if wide else 900.0)
	_content.vertical = not wide
	if wide:
		board.custom_minimum_size = Vector2(floorf(w * 0.47), 0)
		board.size_flags_vertical = Control.SIZE_EXPAND_FILL
	else:
		board.custom_minimum_size = Vector2(0, clampf(size.y * 0.36, 170.0, 360.0))
		board.size_flags_vertical = Control.SIZE_FILL
	_panel.position = Vector2(floorf((size.x - w) * 0.5), floorf((size.y - h) * 0.5))
	_panel.size = Vector2(w, h)
	var low := wide and size.y < 520.0
	_foot.vertical = not low
	if low != _low:
		_low = low
		if visible and view == "mount":
			_show(view)
	queue_redraw()

# ---------------------------------------------------------------- open, shut, which stone

func open(id := "") -> void:
	visible = true
	made = {}
	if id != "" and not jeweler.stone(id).is_empty():
		work(id)
	else:
		show_tray()
	_relayout()
	_relayout.call_deferred()

func close() -> void:
	visible = false
	pressing = false
	_held_by = ""
	view = "tray"
	stone_id = ""

func show_stone(id: String) -> void:
	open(id)

func current() -> Dictionary:
	return jeweler.stone(stone_id)

## The metal on the board just now.
func metal_name() -> String:
	if jeweler.reserved.is_empty():
		return "gold"
	return Jewelry.MOUNTS[jeweler.reserved.mount].metal

func prong_count() -> int:
	return pushes.size()

func show_tray() -> void:
	jeweler.cancel()
	stone_id = ""
	_sure = false
	_show("tray")

## The next thing to be done to this stone.
func work(id: String) -> void:
	jeweler.cancel()
	stone_id = id
	var s := current()
	if s.is_empty():
		show_tray()
	elif not s.out:
		claws_open = [false, false, false, false]
		_show("takeout")
	elif not s.clean:
		spots = []
		for i in 9:
			var p := Vector2.from_angle(TAU * i / 9.0 + _rng.randf() * 0.5) * _rng.randf_range(0.15, 0.82)
			spots.append(Vector3(p.x, p.y, 1.0))
		_show("clean")
	elif s.chipped and int(s.recut) < 0 and not s.get("kept", false):
		_show("chip")
	else:
		_show("mount")

func can_recut() -> bool:
	return "desk" in Game.tools and not jeweler.flow.desk.usable().is_empty()

# ---------------------------------------------------------------- the screens

func _show(what: String) -> void:
	view = what
	pressing = false
	_held_by = ""
	time = 0.0
	Ui.empty(_body)
	Ui.empty(_foot)
	_step = null
	for key in _buttons.keys():
		if key != "leave":
			_buttons.erase(key)
	board.visible = BOARD_VIEWS.has(view)
	_scroll.scroll_vertical = 0
	var s := current()
	match view:
		"tray":
			_tray()
		"takeout":
			_say("Bend the old claws back to free the stone. The old %s goes in your melting pot: %s." % [s.old, Ui.money(s.scrap)])
			var b := _button(_foot, "act", "Bend a claw back", Style.TEAL, _bend_next, Color.WHITE)
			b.set_meta("repeat", true)
			_back()
		"clean":
			_say("Rub the grime off with your finger or the mouse.")
			var b := _button(_foot, "act", "Rub it", Style.TEAL, _rub_some, Color.WHITE)
			b.set_meta("repeat", true)
			_back()
		"chip":
			_say("There is a chip on its edge. Set like this, a setting is worth only %d%% of what it would be."
				% roundi(Jewelry.CHIPPED * 100.0))
			if can_recut():
				_say("Recut it on your wheel and the chip comes off, as far as your cut goes.", Style.SOFT)
				_button(_foot, "recut", "Recut it on the wheel", Style.TEAL, func(): jeweler.flow.desk.recut(stone_id), Color.WHITE)
			else:
				_say("With a cutting desk and a learned cut you could take a chip off.", Style.SOFT)
			_button(_foot, "keep", "Set it as it is", Style.GOLD, keep_chip)
			_back()
		"mount":
			_mounts(s)
		"seat":
			_say("Tap when the stone sits level on the dotted line.")
			_button(_foot, "act", "Set it down", Style.GREEN, _set_down, Color.WHITE)
			_off()
		"prongs":
			_step = _say("")
			_say("Hold to press a claw over. Let go as its tip reaches the white ring: it lights up.", Style.SOFT)
			var b := _button(_foot, "act", "Hold to press", Style.GREEN, Callable(), Color.WHITE)
			b.button_down.connect(func(): press(Vector2.INF, "button"))
			b.button_up.connect(func(): release("button"))
			b.set_meta("repeat", true)
			_off()
			_count()
		"melee":
			_step = _say("")
			var b := _button(_foot, "act", "Tap", Style.GREEN, func(): press(Vector2.INF, "button"), Color.WHITE)
			b.set_meta("repeat", true)
			_off()
			_count()
		"done":
			_done()
	_header()
	board.queue_redraw()

func _say(text: String, color := Style.INK, size_ := 18, box: Node = null) -> Label:
	var l := Ui.text(text, size_, color, true)
	(box if box != null else _body).add_child(l)
	return l

func _button(box: Node, key: String, text: String, fill: Color, call: Callable, ink := Style.INK) -> Button:
	var b := Ui.wide_button(text, fill, 19, ink)
	if call.is_valid():
		b.pressed.connect(call)
	b.set_meta("key", key)
	box.add_child(b)
	_buttons[key] = b
	return b

## Presses a button by name, as a finger would. For tests.
func press_button(key: String) -> bool:
	var b: Button = _buttons.get(key)
	if b == null or b.disabled or not b.visible:
		return false
	b.pressed.emit()
	return true

func _back() -> void:
	_button(_foot, "back", "Back to the safe", Style.PAPER, show_tray)

func _off() -> void:
	_button(_foot, "back", "Take it off the bench", Style.PAPER, show_tray)

func _count() -> void:
	if _step == null:
		return
	if view == "prongs":
		_step.text = "Claw %d of %d." % [mini(prong + 1, pushes.size()), pushes.size()]
	elif view == "melee":
		var left := melee.count(null)
		_step.text = "Tap as the small opal passes an empty seat. %d to go." % left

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
	_tray_of = _safe_hash()
	if Game.safe.is_empty():
		_say("The safe is empty. Stones you buy from customers are kept here until you set them or sell them.")
	for s in Game.safe:
		var box := _card(_body)
		var row := Ui.hbox(10)
		box.add_child(row)
		row.add_child(Art.of_stone(Color(s.tint), 52.0))
		var words := Ui.vbox(0)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(words)
		words.add_child(Ui.text("%s, %.1f ct" % [Gems.kind_name(s.truth), s.carats], 17))
		var loose := Jewelry.loose(s)
		words.add_child(Ui.text("You paid %s. Loose: %s." % [Ui.money(s.paid), Ui.money(loose)], 15,
			Style.RED if loose < int(s.paid) else Style.SOFT))
		if s.chipped and int(s.recut) < 0:
			words.add_child(Ui.text("Chipped edge.", 15, Style.RED))
		var two := Ui.hbox(8)
		box.add_child(two)
		var id: String = s.id
		_button(two, "set:%s" % id, "Set it", Style.TEAL, work.bind(id), Color.WHITE)
		_button(two, "loose:%s" % id, "Sell loose " + Ui.money(loose), Style.GOLD, _sell.bind(id))
	if not Game.waiting.is_empty():
		var box := _card(_body)
		_say("Waiting for a place in the counters. They move in as places free up.", Style.PLUM, 16, box)
		for p in Game.waiting:
			_say("%s, %s" % [p.name, Ui.money(p.price)], Style.INK, 15, box)
	if Game.safe.size() > 1:
		_button(_foot, "sell_all", "Sell every stone loose: " + Ui.money(jeweler.loose_total()), Style.PAPER, _sell_all)

func _mounts(s: Dictionary) -> void:
	var loose := Jewelry.loose(s)
	_say("Your %s, %.1f ct, is worth %s loose. Set it in:" % [Jewelry.short_name(s.truth), s.carats, Ui.money(loose)])
	var across: Node = _body
	if _low:    # all three at once, side by side
		across = Ui.hbox(8)
		_body.add_child(across)
	for mount in Jewelry.MOUNT_ORDER:
		var m: Dictionary = Jewelry.MOUNTS[mount]
		var box := _card(across)
		var row: BoxContainer = Ui.vbox(2) if _low else Ui.hbox(10)
		box.add_child(row)
		if _low:
			(box.get_parent() as Control).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var art := Art.of_piece({"set": mount, "tint": s.tint, "marks": {}}, 48.0 if _low else 64.0)
		art.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		row.add_child(art)
		var words := Ui.vbox(0)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(words)
		words.add_child(Ui.text(m.name, 19, Style.PLUM))
		if not _low:
			words.add_child(Ui.text(m.text, 14, Style.SOFT))
		words.add_child(Ui.text("A perfect one sells for %s." % Ui.money(Jewelry.price(mount, s, 100)), 15, Style.INK, _low))
		var metal := Jewelry.from_metal(mount, Game.metal)
		var cash := Jewelry.cost(mount) - metal
		var text := "Make it: %s" % Ui.money(cash)
		if metal > 0:
			text += ("\n(pot pays %s)" if _low else " (pot pays %s)") % Ui.money(metal)
		var b := _button(box, "make:%s" % mount, text, Style.GREEN, choose.bind(mount), Color.WHITE)
		if Game.money < cash:
			b.disabled = true
			b.text = ("Needs %s\nin the register" if _low else "Needs %s in the register") % Ui.money(cash)
		if _low:
			b.add_theme_font_size_override("font_size", 16)
	_button(_foot, "loose:%s" % s.id, "Sell it loose instead: " + Ui.money(loose), Style.GOLD, _sell.bind(s.id))
	_back()

func _done() -> void:
	var p: Dictionary = made.piece
	var loose := Gems.value(p.truth, p.carats)
	var full := int(p.price) - loose
	if p.has("loot"):
		_body.add_child(LootCard.new(p.loot, Loot.kind_of(p), _low))
		if jeweler.fresh:
			_say("New in the Great Ledger!", Style.GREEN, 17)
		var price := Loot.stir_cost(int(p.get("stirs", 0)))
		var again := _button(_foot, "stir", "Stir it in the cauldron: %s for a new roll" % Ui.money(price), Style.PURPLE, _stir, Color.WHITE)
		again.disabled = Game.money < price
	_say("%s!" % p.name, Style.GREEN if p.percent >= 68 else (Style.PLUM if p.percent >= 45 else Style.RED), 19)
	var perfect := Jewelry.full_added(p.set, {"truth": p.truth, "carats": p.carats, "chipped": made.chipped, "recut": made.recut})
	_say("%d%% setting: %d%% of the %s a perfect one adds = %s." % [p.percent, p.percent, Ui.money(perfect), Ui.money(full)])
	_say("Stone and mount cost you %s. It is priced %s." % [Ui.money(p.paid), Ui.money(p.price)])
	var profit := int(p.price) - int(p.paid)
	_say("Profit when it sells: %s." % Ui.money(profit) if profit >= 0 else "It will lose you %s." % Ui.money(-profit),
		Style.GREEN if profit >= 0 else Style.RED)
	_say("It is in your counters." if made.in_case else "No place free: it waits, and moves in when something sells.", Style.SOFT)
	if not Game.safe.is_empty():
		_button(_foot, "next", "Back to the safe", Style.TEAL, show_tray, Color.WHITE)
	_button(_foot, "done", "Leave the bench", Style.GREEN, func(): jeweler.close(), Color.WHITE)

func _stir() -> void:
	if not jeweler.stir(made.piece):
		jeweler.flow.toast("Not enough gold", Style.RED)
		return
	Sfx.play("sparkle" if int(made.piece.loot.rank) >= 3 or Loot.is_master(made.piece.loot) else "pop")
	_show("done")

func _header() -> void:
	var words := "Register %s.  Melting pot %s." % [Ui.money(Game.money), Ui.money(Game.metal)]
	if _info.text != words:
		_info.text = words
	var wait := ""
	var flow: Node = jeweler.flow
	if flow.mode == "job":
		var n: int = flow.queue.everyone().filter(func(t): return flow.waits_for_you(t)).size()
		if n > 0:
			wait = "%d %s waiting for you in the shop." % [n, "customer is" if n == 1 else "customers are"]
	if _waiting.text != wait:
		_waiting.text = wait
	_waiting.visible = wait != ""

func _safe_hash() -> int:
	return hash([Game.safe.map(func(s): return s.id), Game.waiting.size()])

# ---------------------------------------------------------------- doing it

func _sell(id: String) -> void:
	var got: int = jeweler.sell_loose(id)
	if got < 0:
		return
	jeweler.flow.toast("Sold loose: +%s" % Ui.money(got), Style.GREEN)
	show_tray()

## Asked twice: it is everything at once.
func _sell_all() -> void:
	if not _sure:
		_sure = true
		_buttons.sell_all.text = "Really sell them all? Press again"
		return
	var got: int = jeweler.sell_all()
	jeweler.flow.toast("Sold loose: +%s" % Ui.money(got), Style.GREEN)
	show_tray()

func keep_chip() -> void:
	var s := current()
	if not s.is_empty():
		s["kept"] = true
		work(stone_id)

func choose(mount: String) -> bool:
	if not jeweler.reserve(stone_id, mount):
		jeweler.flow.toast("Not enough cash", Style.RED)
		return false
	var m: Dictionary = Jewelry.MOUNTS[mount]
	pushes = []
	_stiff = []
	for i in m.prongs:
		pushes.append(0.0)
		_stiff.append(_rng.randf_range(0.85, 1.2))
	prong = 0
	melee = []
	for i in m.melee:
		melee.append(null)
	angle = 0.0
	seat_angle = 0.0
	Sfx.play("click")
	_show("seat")
	return true

## A press on the picture (at is where) or on the bench's button or the space bar (at is INF).
func press(at := Vector2.INF, source := "button") -> void:
	if not visible:
		return
	match view:
		"takeout":
			if at == Vector2.INF:
				_bend_next()
			else:
				_bend_at(at)
		"clean":
			if at == Vector2.INF:
				_rub_some()
			else:
				_rub(at, 30.0)
		"seat":
			_set_down()
		"prongs":
			if not pressing and prong < pushes.size():
				pressing = true
				_held_by = source
		"melee":
			_place_melee()

func drag(at: Vector2, moved: Vector2) -> void:
	if view == "clean":
		_rub(at, moved.length())

func release(source := "button") -> void:
	if _held_by != source:
		return
	_held_by = ""
	if view != "prongs" or not pressing:
		return
	pressing = false
	if pushes[prong] >= SLIP:
		_next_prong()

func _bend_next() -> void:
	var i := claws_open.find(false)
	if view == "takeout" and i >= 0:
		_bend(i)

## The closed claw nearest the press: a finger need not be exact.
func _bend_at(at: Vector2) -> void:
	var best := -1
	var near := INF
	var angles := Art.claw_angles(4)
	for i in 4:
		var d: float = at.distance_to(board.centre() + Vector2.from_angle(angles[i]) * board.unit())
		if not claws_open[i] and d < near:
			near = d
			best = i
	if best >= 0:
		_bend(best)

func _bend(i: int) -> void:
	claws_open[i] = true
	Sfx.play("tick")
	board.queue_redraw()
	if not claws_open.has(false):
		var got: int = jeweler.take_out(stone_id)
		jeweler.flow.toast("Melted down: +%s in the pot" % Ui.money(got), Style.PLUM)
		Sfx.play("pop")
		work(stone_id)

func _rub_some() -> void:
	if view != "clean":
		return
	var done := 0
	for i in spots.size():
		if spots[i].z > 0.0 and done < 2:
			spots[i].z = 0.0
			done += 1
	Sfx.play("tick")
	_clean_check()

func _rub(at: Vector2, moved: float) -> void:
	var r: float = board.unit() * 1.3
	for i in spots.size():
		var spot: Vector3 = spots[i]
		if spot.z > 0.0 and at.distance_to(board.centre() + Vector2(spot.x, spot.y) * r) < r * 0.42:
			spots[i].z = maxf(0.0, spot.z - maxf(moved, 6.0) / (r * 0.8))
			if spots[i].z == 0.0:
				Sfx.play("tick")
	_clean_check()

func _clean_check() -> void:
	board.queue_redraw()
	if spots.all(func(p): return p.z <= 0.0):
		var s := current()
		if not s.is_empty():
			s.clean = true
			Sfx.play("sparkle")
			work(stone_id)

func _set_down() -> void:
	if view != "seat":
		return
	seat_angle = angle
	Sfx.play("good" if absf(angle) <= 3.0 else "pop")
	_show("prongs")

func _next_prong() -> void:
	Sfx.play("good" if absf(pushes[prong] - 1.0) <= GOOD else "pop")
	prong += 1
	if prong < pushes.size():
		_count()
	elif not melee.is_empty():
		pointer = -PI / 2.0 - 0.6
		_show("melee")
	else:
		_finish()

func _place_melee() -> void:
	if view != "melee":
		return
	var best := -1
	var off := INF
	for i in melee.size():
		var d := wrapf(pointer - (-PI / 2.0 + TAU * i / melee.size()), -PI, PI)
		if melee[i] == null and absf(d) < absf(off):
			off = d
			best = i
	if best < 0 or absf(off) > PI / melee.size():    # over nothing: no harm done
		return
	melee[best] = clampf(off, -0.5, 0.5)
	Sfx.play("tick")
	_count()
	board.queue_redraw()
	if not melee.has(null):
		_finish()

static func _mark(off: float, free: float, span: float) -> float:
	return clampf(1.0 - maxf(0.0, off - free) / span, 0.0, 1.0)

## How good the setting is, 0..1.
func score() -> float:
	var seat := _mark(absf(seat_angle), 2.0, 12.0)
	var claws := 0.0
	for p in pushes:
		claws += _mark(absf(p - 1.0), GOOD, 0.4) / pushes.size()
	if melee.is_empty():
		return 0.3 * seat + 0.7 * claws
	var round_it := 0.0
	for off in melee:
		if off != null:
			round_it += _mark(absf(off), 0.1, 0.45) / melee.size()
	return 0.2 * seat + 0.5 * claws + 0.3 * round_it

func _finish() -> void:
	var s := current()
	if s.is_empty():
		show_tray()
		return
	var marks := {"tilt": seat_angle if absf(seat_angle) > 2.0 else 0.0, "prongs": pushes.duplicate()}
	if not melee.is_empty():
		marks["melee"] = melee.map(func(o): return 0.0 if o == null or absf(o) <= 0.1 else o)
	var chip := {"chipped": s.chipped, "recut": int(s.recut)}
	var got: Dictionary = jeweler.finish(score(), marks)
	if got.is_empty():
		show_tray()
		return
	made = got.merged(chip)
	Sfx.play("sparkle" if made.piece.quality == "superb" else ("good" if made.piece.percent >= 45 else "bad"))
	_show("done")

## Ends the setting with this score (0..1), from any of its three parts.
func auto_finish(wanted: float) -> void:
	if not ["seat", "prongs", "melee"].has(view):
		return
	var s := clampf(wanted, 0.0, 1.0)
	var short := 1.0 - s
	seat_angle = 0.0 if short == 0.0 else 2.0 + short * 12.0
	for i in pushes.size():
		pushes[i] = 1.0 if short == 0.0 else 1.0 + (GOOD + short * 0.4) * (-1.0 if i % 2 == 0 else 1.0)
	for i in melee.size():
		melee[i] = 0.0 if short == 0.0 else 0.1 + short * 0.45
	_finish()

## Does whatever is next, for tests and the developer's skip.
func do_step(wanted := 0.9) -> void:
	match view:
		"tray":
			if Game.safe.is_empty():
				jeweler.close()
			else:
				work(Game.safe[0].id)
		"takeout":
			while view == "takeout":
				_bend_next()
		"clean":
			while view == "clean":
				_rub_some()
		"chip":
			keep_chip()
		"mount":
			for mount in ["ring", "pendant"]:
				if choose(mount):
					return
			_sell(stone_id)
		"seat", "prongs", "melee":
			auto_finish(wanted)
		"done":
			jeweler.close()

# ---------------------------------------------------------------- time and keys

## Lets time pass.
func advance(dt: float) -> void:
	if not visible:
		return
	time += dt
	match view:
		"seat":
			angle = ROCK * sin(time * TAU / ROCK_TIME)
		"prongs":
			if pressing:
				var before: float = pushes[prong]
				pushes[prong] = minf(MOST, before + dt * RATE * _stiff[prong])
				if before < 1.0 - GOOD and pushes[prong] >= 1.0 - GOOD:
					Sfx.play("tick")
				if pushes[prong] >= MOST:
					pressing = false
					_held_by = ""
					_next_prong()
		"melee":
			pointer = wrapf(pointer + dt * TAU / TURN, -PI, PI)
	if ["seat", "prongs", "melee"].has(view):
		board.queue_redraw()

func _process(delta: float) -> void:
	if not visible:
		return
	_header()
	if view == "tray" and _safe_hash() != _tray_of:    # your appraiser bought something meanwhile
		show_tray()
	if not jeweler.flow.fast:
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
		pressing = false
		_held_by = ""
