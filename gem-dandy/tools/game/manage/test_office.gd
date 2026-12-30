extends SceneTree
## The office by itself:  node gem-dandy/tools/godot.mjs script res://manage/test_office.gd
## Opens every tab, presses the real buttons, checks money, stock, tools, rough, expansion and staff,
## that locked things stay locked, and that nothing hangs off a 430x850 or 1280x720 screen.
## Never touches the real save.

const Business = preload("res://data/business.gd")
const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR
const Style = preload("res://ui/style.gd")

var game: Node
var office: Control
var _passed := 0
var _failed := 0
var _heard := {}      # signal -> the things it said
var _engine := Grumbles.new()

## Keeps what the engine complains of.
class Grumbles extends Logger:
	var lines: Array = []
	func _log_error(function: String, _file: String, _line: int, code: String, rationale: String,
			_editor_notify: bool, _error_type: int, _backtraces: Array[ScriptBacktrace]) -> void:
		lines.append("%s: %s %s" % [function, code, rationale])

func _initialize() -> void:
	_run()

func _run() -> void:
	await process_frame
	game = root.get_node("Game")
	game.save_enabled = false
	var stamp := FileAccess.get_modified_time(game.SAVE_PATH) if FileAccess.file_exists(game.SAVE_PATH) else 0
	_fresh()
	root.size = Vector2i(1280, 720)
	office = load("res://manage/office.gd").new()
	office.theme = Style.theme()
	root.add_child(office)
	office.rng.seed = 20261228
	for s in ["closed", "changed"]:
		office.connect(s, _hear.bind(s))
	for s in ["lesson_requested", "cut_requested", "upgrade_requested"]:
		office.connect(s, func(what): _hear_one(s, what))
	await _resize(Vector2i(1280, 720))

	await _opening()
	await _stock()
	await _shop()
	await _desk()
	await _staff()
	await _clicks()
	await _taps()
	await _holds_still()
	await _layouts()

	_check("the real save was never written",
		stamp == (FileAccess.get_modified_time(game.SAVE_PATH) if FileAccess.file_exists(game.SAVE_PATH) else 0))
	print("office: %d passed, %d failed" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)

# ---------------------------------------------------------------- helpers

func _hear(s: String) -> void:
	_heard[s] = _heard.get(s, []) + [true]

func _hear_one(s: String, what) -> void:
	_heard[s] = _heard.get(s, []) + [what]

func _said(s: String) -> Array:
	return _heard.get(s, [])

func _check(what: String, ok: bool, detail := "") -> void:
	if ok:
		_passed += 1
		print("  pass  ", what)
	else:
		_failed += 1
		print("  FAIL  ", what, "  ", detail)

func _frames(n: int) -> void:
	for i in n:
		await process_frame

## A new shop, on a normal day.
func _fresh(level := 1, money := 600 * D) -> void:
	game.reset()
	game.sound = false
	game.day = 8
	_set_level(level)
	game.money = money
	_heard = {}

func _set_level(level: int) -> void:
	game.level = level
	game.xp = Business.LEVELS[level - 1]

func _resize(to: Vector2i) -> void:
	root.size = to
	await _frames(2)
	office.position = Vector2.ZERO
	office.size = root.get_visible_rect().size
	await _frames(3)

func _see(tab: String) -> void:
	office.open(tab)
	await _frames(3)

## Is the button there and off, saying why?
func _off(key: String, why: String) -> bool:
	var b: Button = office.button(key)
	var ok: bool = b != null and b.disabled and (why == "" or b.text == why)
	if not ok:
		print("        %s: %s" % [key, "missing" if b == null else "'%s' disabled=%s" % [b.text, b.disabled]])
	return ok

func _count(prefix: String) -> int:
	var n := 0
	while office.button("%s%d" % [prefix, n]) != null:
		n += 1
	return n

# ---------------------------------------------------------------- the office

func _opening() -> void:
	print("opening")
	_check("starts shut", not office.is_open())
	await _see("")
	_check("opens on stock", office.is_open() and office.tab == "stock")
	for t in ["shop", "desk", "staff", "stock"]:
		_check("the %s tab opens from its button" % t, office.press("tab:" + t) and office.tab == t)
		await _frames(2)
	office.press("tab:desk")
	_check("the close button shuts it and says so", office.press("close") and not office.is_open()
		and _said("closed").size() == 1)
	await _see("")
	_check("and it opens where it was left", office.tab == "desk")

func _stock() -> void:
	print("stock")
	_fresh()
	await _see("stock")
	_check("a place for every piece the counters hold", _count("slot:") == 8, str(_count("slot:")))
	var offer: Dictionary = office.offer_for_slot(0)
	var cost := Business.wholesale(offer)
	_check("an empty place offers a piece", not offer.is_empty() and cost > 0)
	_check("tapping it buys that piece", office.press("slot:0") and game.stock.size() == 1
		and game.stock[0].name == offer.name and game.money == 600 * D - cost, "%s %d" % [game.stock, game.money])
	_check("with its own number", String(game.stock[0].id).begins_with("s"))
	_check("and the change is announced", _said("changed").size() == 1)
	var plan: Dictionary = office.restock_plan()
	var before: int = game.money
	_check("restock all fills the counters", office.press("restock_all") and game.stock.size() == 8
		and game.money == before - plan.total and plan.count == 7, "%s %d" % [plan, game.money])
	var ids := {}
	for p in game.stock:
		ids[p.id] = true
	_check("no two pieces share a number", ids.size() == 8)
	_check("a full counter says so", _off("restock_all", "The counters are full"))

	before = game.money
	var paid := Business.wholesale(game.stock[2])
	var gone: String = game.stock[2].id
	_check("tapping a piece picks it up", office.press("slot:2") and office.button("sell_off") != null)
	_check("selling it off takes it away and pays what it cost", office.press("sell_off") and game.stock.size() == 7
		and game.money == before + paid and game.stock.all(func(p): return p.id != gone))
	_check("and the tray is put away", office.button("sell_off") == null)

	game.stock.append(Business.cut_piece("ruby", "cabochon", 0.8, "cutone"))
	office.refresh()
	before = game.money
	office.press("slot:7")
	_check("a piece cut here goes to the trade price", office.press("sell_off")
		and game.money == before + Business.trade_price(Business.cut_piece("ruby", "cabochon", 0.8, "x")))

	game.day = 3
	office.refresh()
	office.press("slot:0")
	_check("Mr. Opal's pieces are not sold off during lessons", _off("sell_off", "After lessons")
		and not office.sell_off() and game.stock.size() == 7)
	game.day = 8

	game.stock = []
	game.money = 0
	office.refresh()
	_check("an empty till buys nothing", _off("restock_all", "Not enough cash") and office.button("slot:0").disabled
		and not office.buy_slot(0) and not office.restock_all() and game.stock.is_empty() and game.money == 0)
	game.money = Business.wholesale(office.offer_for_slot(0))
	office.refresh()
	_check("restock all buys what the till can", office.press("restock_all") and game.stock.size() >= 1
		and game.money >= 0 and game.stock.size() < 8, "%d %d" % [game.stock.size(), game.money])

	game.upgrades = ["sidecases"]
	office.refresh()
	_check("side cases add places", _count("slot:") == 12)
	game.expansion = 3
	office.refresh()
	_check("the grand gallery has 24", _count("slot:") == 24)
	_check("a way to more places", not office.press("more_places"))    # nothing left to get
	game.expansion = 1
	office.refresh()
	_check("a button leads to more places", office.press("more_places") and office.tab == "shop")

func _shop() -> void:
	print("shop")
	_fresh(1, 10000 * D)
	await _see("shop")
	_check("level 1: the wider floor waits for level 3", _off("expand:2", "Level 3") and not office.buy_expansion(2))
	_check("level 1: the gallery waits for level 5", _off("expand:3", "Level 5") and not office.buy_expansion(3)
		and game.money == 10000 * D and game.expansion == 1)
	_set_level(3)
	game.money = 100 * D
	office.refresh()
	_check("a poor till is told so", _off("expand:2", "Not enough cash") and not office.buy_expansion(2))
	_set_level(5)
	game.money = 10000 * D
	office.refresh()
	_check("the gallery comes after the wider floor", _off("expand:3", "Wider floor first") and not office.buy_expansion(3))
	_check("building the wider floor", office.press("expand:2") and game.expansion == 2
		and game.money == 10000 * D - Business.EXPANSIONS[1].price)
	_check("then the gallery", office.press("expand:3") and game.expansion == 3
		and game.money == 10000 * D - Business.EXPANSIONS[1].price - Business.EXPANSIONS[2].price)
	_check("what is built stays built", _off("expand:2", "Yours") and _off("expand:3", "Yours"))

	var before: int = game.money
	_check("a fitting is asked for, not bought here", office.press("upgrade:plants")
		and _said("upgrade_requested") == ["plants"] and game.money == before and game.upgrades.is_empty())
	var till := func(id):    # stands in for the flow
		game.upgrades.append(id)
		game.add_money(-150 * D)
		office.refresh()
	office.upgrade_requested.connect(till)
	_check("once bought the card says yours", office.press("upgrade:plants") and _off("upgrade:plants", "Yours")
		and not office.request_upgrade("plants"))
	office.upgrade_requested.disconnect(till)
	game.money = 10 * D
	office.refresh()
	_check("fittings wait for the money", _off("upgrade:chandelier", "Not enough cash")
		and not office.request_upgrade("chandelier"))

func _desk() -> void:
	print("desk")
	_fresh(1, 10000 * D)
	await _see("desk")
	_check("level 1: no desk yet", _off("tool:desk", "Level 2") and not office.buy_tool("desk")
		and game.tools.is_empty() and game.money == 10000 * D)
	_check("no rough without a desk", office.button("rough:ruby") == null and not office.buy_rough("ruby"))
	_check("lessons are shut", _off("lesson:cabochon", "Level 2") and _off("lesson:brilliant", "Level 4")
		and not office.request_lesson("cabochon") and _said("lesson_requested").is_empty())
	_set_level(2)
	game.money = 400 * D
	office.refresh()
	_check("the desk needs the money", _off("tool:desk", "Not enough cash") and not office.buy_tool("desk"))
	_check("index gear needs the desk first", _off("tool:dops", "Needs the desk") and not office.buy_tool("dops"))
	game.money = 5000 * D
	office.refresh()
	var after_desk: int = 5000 * D - Business.TOOLS.desk.price
	var after_gear: int = after_desk - Business.TOOLS.dops.price
	_check("buying the desk", office.press("tool:desk") and game.tools == ["desk"] and game.money == after_desk)
	_check("the cabochon lesson is free and asked for", office.press("lesson:cabochon")
		and _said("lesson_requested") == ["cabochon"] and game.money == after_desk and game.learned.is_empty())
	_check("step cut needs the index gear", _off("lesson:step", "Needs index gear") and not office.request_lesson("step"))
	_check("the polishing lap waits for level 3", _off("tool:polisher", "Level 3") and not office.buy_tool("polisher"))
	_check("buying the index gear", office.press("tool:dops") and game.money == after_gear and "dops" in game.tools)
	_check("a paid lesson takes no fee here", office.press("lesson:step")
		and _said("lesson_requested") == ["cabochon", "step"] and game.money == after_gear)
	game.money = 10 * D
	office.refresh()
	_check("but the fee must be in the till", _off("lesson:step", "Not enough cash"))
	office.paid_lessons = ["step"]
	office.refresh()
	_check("unless it is already paid", office.press("lesson:step") and game.money == 10 * D)
	office.paid_lessons = []
	game.paid_lessons = ["step"]
	office.refresh()
	_check("the saved list of paid lessons counts too", office.press("lesson:step")
		and office.button("lesson:step").text == "Try again")
	game.paid_lessons = []
	_check("rough waits for the money", _off("rough:ruby", "Not enough cash") and not office.buy_rough("ruby"))

	game.money = 1000 * D
	office.refresh()
	_check("buying a rough ruby", office.press("rough:ruby") and game.rough == ["ruby"]
		and game.money == 1000 * D - Business.ROUGH.ruby.price)
	_check("no cutting before a cut is learned", _off("cut:0", "Learn a cut first") and not office.request_cut(0))
	game.learned = ["cabochon", "step"]
	office.refresh()
	_check("the finest learned cut is picked", office.chosen_cut == "step" and office.button("pick:oval") == null)
	_check("another can be picked", office.press("pick:cabochon") and office.chosen_cut == "cabochon")
	var money: int = game.money
	_check("cutting is asked for, with the cut", office.press("cut:0") and _said("cut_requested") == [0]
		and office.chosen_cut == "cabochon" and game.rough == ["ruby"] and game.money == money)
	for i in 5:
		office.press("rough:sapphire")
	money = game.money
	_check("the supplier only has so much a day", game.rough.size() == Business.ROUGH_PER_DAY
		and game.rough_today == Business.ROUGH_PER_DAY and _off("rough:emerald", "Back tomorrow")
		and not office.buy_rough("emerald") and game.money == money, "%s %d" % [game.rough, game.rough_today])
	game.rough_today = 0    # a new day (the flow resets it)
	office.refresh()
	for i in 5:
		office.press("rough:sapphire")
	game.rough_today = 0
	office.refresh()
	_check("the tray holds six", game.rough.size() == Business.ROUGH_LIMIT and _off("rough:emerald", "Tray is full")
		and not office.buy_rough("emerald") and _count("cut:") == 6)
	_set_level(4)
	game.money = 5000 * D
	office.refresh()
	_check("level 4: the lap and the brilliant", office.press("tool:polisher") and office.press("lesson:brilliant")
		and _said("lesson_requested").back() == "brilliant")
	game.learned = ["cabochon"]
	office.refresh()
	_check("a learned cut says so", _off("lesson:cabochon", "Learned") and not office.request_lesson("cabochon"))

func _staff() -> void:
	print("staff")
	_fresh(2, 5000 * D)
	await _see("staff")
	_check("level 2: nobody to hire", _off("hire:cashier", "Level 3") and _off("hire:appraiser", "Level 3")
		and not office.hire("cashier") and game.staff.is_empty() and game.money == 5000 * D)
	_set_level(3)
	game.money = 100 * D
	office.refresh()
	_check("hiring needs the money", _off("hire:cashier", "Not enough cash") and not office.hire("cashier"))
	game.money = 5000 * D
	office.refresh()
	var till: int = 5000 * D - Business.ROLES.cashier.hire
	_check("hiring a cashier", office.press("hire:cashier") and game.staff.size() == 1 and game.money == till
		and game.staff[0].role == "cashier" and game.staff[0].skill == 1 and game.staff[0].on)
	_check("the card says how quick a new cashier is, and shows the experience bar",
		_says(office, "Scans a piece in 4") and _says(office, "in tips to the next star"))
	_check("one of each", office.button("hire:cashier") == null and not office.hire("cashier"))
	_check("the cutter waits for level 4", _off("hire:cutter", "Level 4") and not office.hire("cutter"))
	_set_level(4)
	office.refresh()
	_check("and for the cutting desk", _off("hire:cutter", "Needs the cutting desk") and not office.hire("cutter"))
	game.tools = ["desk"]
	office.refresh()
	till -= Business.ROLES.cutter.hire
	_check("then hires", office.press("hire:cutter") and game.money == till and game.staff.size() == 2)
	till -= Business.ROLES.appraiser.hire
	_check("and an appraiser", office.press("hire:appraiser") and game.money == till and game.staff.size() == 3)

	_check("training a step", office.press("train:cashier") and office.member("cashier").skill == 2
		and game.money == till - Business.train_cost(1))
	_check("and training makes them quicker", _says(office, "Scans a piece in 3.1"))
	game.money = 100000 * D
	office.refresh()
	for i in 5:
		office.press("train:appraiser")
	var money: int = game.money
	_check("training stops at the top", office.member("appraiser").skill == Business.MAX_SKILL
		and _off("train:appraiser", "Fully trained") and not office.train("appraiser") and game.money == money)
	game.money = 0
	office.refresh()
	_check("training needs the money", _off("train:cutter", "Not enough cash") and not office.train("cutter"))

	var wages := Business.wages(game.staff)
	_check("a day off is unpaid", office.press("duty:cutter") and not office.member("cutter").on
		and Business.wages(game.staff) == wages - Business.ROLES.cutter.wage)
	_check("and back again", office.press("duty:cutter") and office.member("cutter").on
		and Business.wages(game.staff) == wages)
	office.open_shop = true
	office.show_tab("staff")
	office.refresh()
	var day_off: Button = office.button("duty:cashier")
	var let_go: Button = office.button("fire:cashier")
	_check("with the shop open, days off and letting go show greyed out with why", day_off != null and let_go != null
		and day_off.disabled and let_go.disabled and day_off.text == "Day off: after closing"
		and let_go.text == "Let go: after closing", "%s / %s" % [day_off.text if day_off else "gone", let_go.text if let_go else "gone"])
	_check("  and pressing them does nothing", not office.press("duty:cashier") and not office.press("fire:cashier")
		and game.staff.size() == 3 and office.member("cashier").on)
	office.open_shop = false
	office.refresh()
	_check("letting go asks first", office.press("fire:cashier") and game.staff.size() == 3
		and office.button("fire:cashier").text.begins_with("Really"))
	office.press("tab:stock")
	office.press("tab:staff")
	_check("and forgets if you look away", office.button("fire:cashier").text == "Let go")
	office.press("fire:cashier")
	_check("the second press lets go", office.press("fire:cashier") and office.member("cashier").is_empty()
		and game.staff.size() == 2 and office.button("hire:cashier") != null)

## Real clicks, to be sure nothing lies over the buttons.
func _click(key: String) -> void:
	var b: Button = office.button(key)
	var at: Vector2 = b.get_global_rect().get_center()
	for down in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = down
		e.position = at
		e.global_position = at
		root.push_input(e, true)
		await process_frame

func _clicks() -> void:
	print("real clicks")
	_fresh(3, 2000 * D)
	await _see("stock")
	await _click("tab:staff")
	_check("a click changes tab", office.tab == "staff", office.tab)
	await _frames(4)
	await _click("hire:cashier")
	_check("a click hires, under the confetti too", game.staff.size() == 1
		and game.money == 2000 * D - Business.ROLES.cashier.hire, str(game.staff))
	await _click("tab:stock")
	await _frames(4)
	await _click("slot:0")
	_check("a click on a shelf buys", game.stock.size() == 1, str(game.stock.size()))
	await _click("close")
	_check("a click on Done closes", not office.is_open())

## A tap as a phone sends it: the mouse events Godot makes from the finger, each just before the finger's own.
func _tap(key: String) -> void:
	var b: Button = office.button(key)
	var at: Vector2 = b.get_global_rect().get_center()
	for down in [true, false]:
		var mouse := InputEventMouseButton.new()
		mouse.device = InputEvent.DEVICE_ID_EMULATION
		mouse.button_index = MOUSE_BUTTON_LEFT
		mouse.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		mouse.pressed = down
		mouse.position = at
		mouse.global_position = at
		root.push_input(mouse, true)
		var finger := InputEventScreenTouch.new()
		finger.pressed = down
		finger.position = at
		root.push_input(finger, true)
		await process_frame
	await _frames(4)

func _taps() -> void:
	print("finger taps")
	_fresh(3, 2000 * D)
	await _resize(Vector2i(430, 850))
	await _see("stock")
	OS.add_logger(_engine)
	await _tap("tab:staff")
	_check("a tap changes tab", office.tab == "staff", office.tab)
	await _tap("hire:cashier")
	await _tap("duty:cashier")
	_check("a tap gives one day off", game.staff.size() == 1 and not game.staff[0].on, str(game.staff))
	await _tap("fire:cashier")
	await _tap("tab:stock")
	await _tap("slot:0")
	await _tap("slot:0")
	_check("taps buy a piece and pick it up", game.stock.size() == 1 and office.button("sell_off") != null)
	await _tap("close")
	OS.remove_logger(_engine)
	_check("no tap makes the engine complain", _engine.lines.is_empty(), str(_engine.lines.slice(0, 4)))

func _rect(key: String) -> Rect2:
	return office.button(key).get_global_rect()

## Pressing "Let go" or "Day off" moves nothing, so a second tap lands where the first did.
func _holds_still() -> void:
	for size in [Vector2i(430, 850), Vector2i(1280, 720)]:
		_fresh(3, 2000 * D)
		await _resize(size)
		await _see("staff")
		office.hire("cashier")
		await _frames(6)
		var keys := ["train:cashier", "duty:cashier", "fire:cashier"]
		var before := keys.map(_rect)
		office.press("duty:cashier")
		await _frames(6)
		_check("%d wide: a day off moves no button" % size.x, keys.map(_rect) == before,
			"%s then %s" % [before, keys.map(_rect)])
		office.press("fire:cashier")
		await _frames(6)
		_check("%d wide: asking to let go moves no button" % size.x, keys.map(_rect) == before,
			"%s then %s" % [before, keys.map(_rect)])
		var words: Button = office.button("fire:cashier")
		var room := words.size.x - 20.0
		_check("%d wide: and the question is all there" % size.x, words.text.begins_with("Really")
			and words.get_theme_font("font").get_string_size(words.text, HORIZONTAL_ALIGNMENT_LEFT, -1,
				words.get_theme_font_size("font_size")).x <= room, "%s in %.0f" % [words.text, room])
		office.close()

## A finger that starts on a button drags the list and buys nothing.
func _finger_drag() -> void:
	Input.emulate_touch_from_mouse = true    # the scroll box only drags when there is a touch screen
	game.rough = []
	game.rough_today = 0
	office.refresh()
	await _frames(6)
	var scroll: ScrollContainer = office._scroll
	scroll.scroll_vertical = 0
	await _frames(3)
	var at: Vector2 = office.button("rough:ruby").get_global_rect().get_center()
	var money: int = game.money
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.button_mask = MOUSE_BUTTON_MASK_LEFT
	press.pressed = true
	press.position = at
	press.global_position = at
	root.push_input(press, true)
	for i in 8:
		var move := InputEventMouseMotion.new()
		move.button_mask = MOUSE_BUTTON_MASK_LEFT
		move.relative = Vector2(0, -20)
		at += move.relative
		move.position = at
		move.global_position = at
		root.push_input(move, true)
		await process_frame
	var up: InputEventMouseButton = press.duplicate()
	up.pressed = false
	up.button_mask = 0
	up.position = at
	up.global_position = at
	root.push_input(up, true)
	await _frames(4)
	Input.emulate_touch_from_mouse = false
	_check("a finger drag from a button scrolls and buys nothing",
		scroll.scroll_vertical > 60 and game.money == money and game.rough.is_empty(),
		"scrolled %d, rough %s" % [scroll.scroll_vertical, game.rough])

# ---------------------------------------------------------------- nothing off the screen

## Is there a label with these words on the screen?
func _says(node: Node, words: String) -> bool:
	if node is Label and node.text.contains(words):
		return true
	for child in node.get_children():
		if _says(child, words):
			return true
	return false

func _off_screen(node: Node, screen: Rect2, clip: Rect2, found: Array) -> void:
	if node is CanvasItem and not node.visible:
		return
	if node is Button or node is PanelContainer:
		var r: Rect2 = node.get_global_rect()
		var named: String = "'%s'" % node.text if node is Button else str(node.name)
		if clip.size.x > 0.0:
			if r.position.x < clip.position.x - 1.0 or r.end.x > clip.end.x + 1.0:
				found.append("%s %s outside its scroll box %s" % [named, r, clip])
		elif not screen.encloses(r):
			found.append("%s %s off the screen" % [named, r])
		if node is Button and r.size.y < 45.5:
			found.append("%s only %.0f tall" % [named, r.size.y])
	if node is ScrollContainer:
		clip = node.get_global_rect()
		if not screen.encloses(clip) or clip.size.y < 200.0:
			found.append("scroll box %s" % clip)
		# Nothing may need scrolling sideways, or leave a long blank tail.
		var content: Control = node.get_child(0)
		if content.get_combined_minimum_size().x > node.size.x:
			found.append("list is wider than its box: %s" % content.get_combined_minimum_size())
		if content.size.y > maxf(content.get_combined_minimum_size().y, node.size.y) + 2.0:
			found.append("list is taller than what it holds: %s of %s" % [content.size.y,
				content.get_combined_minimum_size().y])
	for child in node.get_children():
		_off_screen(child, screen, clip, found)

## Each wrapped label must have its own room, and no two rows of a card may overlap.
func _squashed(node: Node, found: Array) -> void:
	if node is CanvasItem and not node.visible:
		return
	if node is Label and node.autowrap_mode != TextServer.AUTOWRAP_OFF and node.text != "":
		if node.size.x < 90.0 or node.size.y + 1.0 < node.get_minimum_size().y:
			found.append("'%s' squashed to %s" % [node.text, node.size])
	for child in node.get_children():
		_squashed(child, found)

func _walk(where: String) -> void:
	await _frames(8)
	var found := []
	var screen := Rect2(Vector2.ZERO, root.get_visible_rect().size).grow(1.0)
	_off_screen(office, screen, Rect2(), found)
	_squashed(office, found)
	var scroll: ScrollContainer = office._scroll
	scroll.scroll_vertical = 100000
	await _frames(2)
	_off_screen(office, screen, Rect2(), found)
	scroll.scroll_vertical = 0
	_check("fits: " + where, found.is_empty(), "\n        " + "\n        ".join(PackedStringArray(found.slice(0, 6))))

func _layouts() -> void:
	for size in [Vector2i(430, 850), Vector2i(1280, 720)]:
		print("layout %dx%d" % [size.x, size.y])
		_fresh(1, 600 * D)
		await _resize(size)
		_check("the screen is %dx%d" % [size.x, size.y], root.get_visible_rect().size.is_equal_approx(Vector2(size)))
		for t in ["stock", "shop", "desk", "staff"]:
			await _see(t)
			await _walk("%s, a new shop" % t)

		_fresh(5, 123456 * D)
		game.upgrades = ["sidecases", "plants"]
		game.expansion = 3
		game.tools = ["desk", "dops", "polisher"]
		game.learned = ["cabochon", "step", "oval", "cushion", "brilliant"]
		game.rough = ["diamond", "ruby", "emerald", "sapphire", "diamond", "ruby"]
		for i in 20:
			game.stock.append(Business.cut_piece("sapphire", ["cabochon", "step", "oval", "cushion", "brilliant"][i % 5],
				0.95, game.piece_id()))
		await _see("stock")
		office.press("slot:3")
		await _walk("stock, gallery with a piece picked")
		office.press("slot:22")
		await _walk("stock, with news showing")
		var news: Control = office._fx._news
		_check("the news stays on the screen", not news.visible
			or Rect2(Vector2.ZERO, root.get_visible_rect().size).encloses(news.get_global_rect()), str(news.get_global_rect()))
		_check("and covers no tab or card", news.visible
			and news.get_global_rect().end.y <= office._tabs.global_position.y + 0.5, str(news.get_global_rect()))
		_check("a banner from above has a place clear of the tabs",
			office.banner_y(100.0) >= 0.0 and office.banner_y(100.0) + 100.0 <= office._tabs.global_position.y)
		await _see("desk")
		await _walk("desk, everything")
		if size.x > size.y:
			await _frames(3)
			var box: Rect2 = office._scroll.get_global_rect()
			var hidden := ["diamond", "ruby", "emerald", "sapphire"].filter(func(s):
				return not box.encloses(_rect("rough:" + s)))
			_check("a full tray leaves the supplier's Buy buttons on the screen", hidden.is_empty(),
				"%s hidden, box %s, %s" % [hidden, box, _rect("rough:ruby")])
		await _see("shop")
		await _walk("shop, everything")
		for role in ["cashier", "appraiser", "cutter"]:
			game.money = 100000 * D
			office.hire(role)
		office.fire("cutter")
		await _see("staff")
		office.fire("cutter")
		await _walk("staff, all hired")

		# A held place in the list survives buying.
		await _see("desk")
		await _frames(6)
		var scroll: ScrollContainer = office._scroll
		game.rough = []
		office.refresh()
		await _frames(6)
		scroll.scroll_vertical = 200
		var at := scroll.scroll_vertical
		office.press("rough:ruby")
		await _frames(8)
		_check("the list stays put after buying", absi(scroll.scroll_vertical - at) <= 1,
			"%d then %d" % [at, scroll.scroll_vertical])
		if size.x < size.y:
			await _finger_drag()
		office.close()
	await _resize(Vector2i(1280, 720))
