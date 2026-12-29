extends RefCounted
## The tutorial's pointers. Worked out fresh from where the player is, so they can never get stuck:
## each says the next thing to press and waits for it.

const Gems = preload("res://data/gems.gd")
const Ui = preload("res://flow/ui.gd")
const Barter = preload("res://barter/rules.gd")
const Cents = preload("res://data/cents.gd")
const Money = preload("res://cashdrawer/money.gd")

## [words, Rect2 to ring, or null], and for a slide also the Rect2 to slide it to.
static func current(flow: Node) -> Array:
	# The bench says what to do on its own screen.
	if flow.jeweler.is_open():
		return ["", null]
	# An open handbook is being read: only the hints about it are said.
	if flow.main.handbook.is_open() and not ["stone", "loupe", "verdict"].has(flow.stage):
		return ["", null]
	if flow.mode == "job" and not flow.job.is_empty() and flow.job.get("teach", false):
		return _first_order(flow)
	if flow.mode != "job":
		return ["", null]
	if not flow.tutorial():
		return _elsewhere(flow)
	var over := _run_over(flow)
	if not over.is_empty():
		return over
	if flow.job.is_empty():
		return ["", null]
	var day: int = Game.day
	var job: Dictionary = flow.job
	var book: Control = flow.main.handbook
	match flow.stage:
		"walking":
			return ["Here comes a customer." if day == 1 else "", null]
		"greet":
			if job.type == "buy":
				var words := "Press Fetch, or tap the piece in the counter."
				if job.remaining.size() > 1:
					words = "Press Fetch them, or tap each piece in the counter."
				return [words if day == 1 else "", _first(flow) if day == 1 else null]
			return ["Press Let me look.", _first(flow)]
		"register":
			return _register(flow) if day == 1 else ["", null]
		"done":
			if day != 1:
				return ["", null]
			if flow.queue.lines.register.size() > 1:
				return ["Sold! Press Bye and the next in line steps up.", _first(flow)]
			return ["Sold! Press Bye to see who's next.", _first(flow)]
		"stone":
			if book.is_open():
				return _book(flow)
			if job.get("looked", false):
				return ["Press Make the call when you're ready.", _rect(_choice(flow, 1))]
			return ["Press Look with the loupe.", _first(flow)]
		"loupe":
			if book.is_open():
				return _book(flow)
			return _loupe(flow)
		"verdict":
			return _book(flow) if book.is_open() else ["", null]
		"result":
			if day == 3 and str(job.get("bought", "")) != "" and not flow.jeweler.stone(job.bought).is_empty():
				return ["The stone is yours now. Sell it loose, or carry on and set it in a ring at your new bench: the Bench button.", null]
		"offer":
			if day == 3 and job.type == "sell":
				if flow.resale() < Barter.LEAST_RESALE:
					return ["By your call it is not worth buying. Say no thank you.", _first(flow)]
				return ["Not enough in the register for a fair offer. Say no thank you.", _first(flow)]
		"haggle":
			if day == 3 and flow.barter.is_open() and not flow.barter.haggle.over:
				return ["Slide to a price and press Offer. Too little costs stars, and a fake bought dear loses money.", null]
	return ["", null]

## Nobody to see to here while somebody waits at the other counter.
static func _run_over(flow: Node) -> Array:
	if flow.travelling:
		return []
	# Day 2 brings a buyer in on top of the first stone: both can be seen to, in either order.
	if Game.day == 2 and flow.stage == "greet" and flow.queue.station == "register" \
			and flow.queue.head("inspect").get("stage") == "greet":
		return ["A stone is waiting at the inspection counter too. Press Inspect to run over: the buyer will wait.",
			_rect(flow.bar.buttons.inspect)]
	if not ["idle", "walking"].has(flow.stage):
		return []
	var other := "inspect" if flow.queue.station == "register" else "register"
	if flow.queue.head(other).is_empty():
		return []
	var words := "Someone has a stone at the inspection counter. Press Inspect to run over." if other == "inspect" \
		else "A buyer is waiting at the register. Press Register to run over."
	return [words, _rect(flow.bar.buttons[other])]

## After the lessons: the first cutting order waits at the new station, or, from the manager's desk, somebody
## the player had begun on and left.
static func _elsewhere(flow: Node) -> Array:
	if flow.travelling or flow.main.office.is_open() or flow.main.inspect.is_open() or not ["idle", "greet"].has(flow.stage):
		return ["", null]
	var order: Dictionary = flow.queue.head("cut")
	if flow.queue.station != "cut" and order.get("stage", "") == "greet" and order.job.get("teach", false) \
			and flow.waits_for_you(order):
		return ["Your first cutting order! Press Cutting to go over to the cutting station.", _rect(flow.bar.buttons.cut)]
	if flow.queue.station != "desk":
		return ["", null]
	for at in flow.queue.lines:
		var t: Dictionary = flow.queue.head(at)
		if flow.waits_for_you(t) and not flow.queue.waiting(t) and not ["result", "done"].has(t.stage):
			return ["%s is waiting for you to finish. Press %s." % [t.job.person.name, flow.bar.NAMES[at]],
				_rect(flow.bar.buttons[at])]
	return ["", null]

## The first cutting order after buying the desk.
static func _first_order(flow: Node) -> Array:
	match flow.stage:
		"greet":
			return ["Your first cutting order! Press Take the job, and cut their stone at the wheel.", _first(flow)]
		"result":
			return ["A finer cut earns a bigger fee. Press Carry on.",
				_rect(find_button(flow.result_card, ["Carry on"]))]
	return ["", null]

static func _register(flow: Node) -> Array:
	var till: Control = flow.register
	var rect = _rect(till.main_button)
	match till.step:
		"ring":
			var checkout: Node = flow.main.checkout
			var box = _spot(checkout.box_screen_position(till.rung.find(false)), 84.0)
			var scanner = _spot(checkout.scanner_screen_position(), 96.0)
			if box == null or scanner == null:
				return ["Slide each box across the scanner, or just tap it.", null]
			return ["Slide the box across the scanner, or just tap it.", box, scanner]
		"pay":
			if till.method == "card":
				var key: Button = till.reader.next_key()
				if key == null:
					return ["", null]
				return [("Card sale: type %s, then press ENTER." if till.total % Cents.DOLLAR == 0
					else "Card sale: type the numbers in %s, then ENTER. The point puts itself in.") % Ui.money(till.total), _rect(key)]
			return ["", null]
		"take":
			return ["Take their money: tap it in their hand.", till.cash.offered_rect()]
		"change":
			var due: int = till.change_due()
			var cash: Control = till.cash
			if till.in_hand() == due:
				return ["That's it! Press Hand it over.", rect]
			if till.in_hand() > due:
				return ["Too much! Press Put it all back, or tap some off the counter.", rect]
			# The biggest that still fits, and where to drag it.
			var next := 0
			for value in till.PIECES:
				if value <= due - till.in_hand():
					next = value
					break
			return ["Drag a %s onto the counter, or tap it." % Money.name_of(next), rect, _rect(cash.mat)]
	return ["", null]

## A square round a point on screen, or null while there is nothing there to point at.
static func _spot(at: Vector2, across: float):
	return null if at.x < -1000.0 else Rect2(at - Vector2.ONE * across * 0.5, Vector2.ONE * across)

## The tool this stone needs before its sign shows, or "".
static func _tool_needed(flow: Node) -> String:
	var stone: Dictionary = flow.job.stone
	var used: Dictionary = flow.tools_used
	if stone.species == "diamond" and Game.day >= 3 and not used.has("tester"):
		return "tester"
	if not stone.features.is_empty():
		var feature: String = stone.features[0]
		var view: String = Gems.FEATURES[feature].view
		# Side light and dish are switches: what matters is whether they are on now.
		var inspect: Control = flow.main.inspect
		var on := func(tool: String) -> bool:
			return inspect.tool_on(tool) if inspect.has_method("tool_on") else used.has(tool)
		if view == "immersion" and not on.call("immersion"):
			return "immersion"
		if view == "side" and not on.call("side"):
			return "side"
		if feature == "metal_flux" and not used.has("side"):
			return "side"
	return ""

static func _loupe(flow: Node) -> Array:
	var stone: Dictionary = flow.job.stone
	var inspect: Control = flow.main.inspect
	var tool := _tool_needed(flow)
	if tool != "":
		var name: String = Gems.TOOLS[tool].name
		var words := "Press %s." % name
		match tool:
			"tester":
				words = "Press Chill rod and see what it says."
			"side":
				words = "Press Side light. Some signs only show with it."
			"immersion":
				words = "New: press Liquid dish to see where the color sits."
		return [words, _rect(find_button(inspect, [name]))]
	var found := false
	for f in stone.features:
		if flow.seen.has(f) and Gems.FEATURES[f].strength != "none":
			found = true
	if not found and not stone.features.is_empty():
		var at: Vector2 = inspect.feature_screen_position(stone.features[0])
		return ["Drag to turn the stone. Tap what you find inside it.", Rect2(at - Vector2(26, 26), Vector2(52, 52))]
	if not flow.looked_up:
		return ["Now look it up: press Handbook.", _rect(find_button(inspect, ["Handbook"]))]
	return ["Know what it is? Press Make the call.", _rect(find_button(inspect, ["Make the call"]))]

static func _book(flow: Node) -> Array:
	if flow.job.is_empty() or not flow.job.has("stone"):
		return ["", null]
	var stone: Dictionary = flow.job.stone
	var book: Control = flow.main.handbook
	var species: Dictionary = Gems.SPECIES[stone.species]
	if Game.handbook_tab != stone.species:
		var tab := find_button(book, [species.name, species.one.capitalize()])
		return ["Press the %s tab." % species.one.capitalize(), _rect(tab)]
	if stone.features.is_empty():
		return ["Read what these stones can show, then close the handbook.", null]
	var rect = null
	if book.has_method("entry_screen_position"):
		var at: Vector2 = book.entry_screen_position(stone.features[0])
		if at != Vector2.ZERO and Rect2(book.position, book.size).grow(-20.0).has_point(at):
			rect = Rect2(at - Vector2(24, 24), Vector2(48, 48))
	return ["Scroll to the pictures that match what you saw, read them, then close the handbook.", rect]

static func verdict_tip(flow: Node) -> String:
	if not flow.tutorial():
		return ""
	var stone: Dictionary = flow.job.stone
	if stone.answer == "lab":
		return "Is your sign proof? If the handbook says it is only a hint, ask the Assay Guild."
	match Game.day:
		2:
			return "Pick what your sign pointed to. The handbook button is below."
		3:
			return "The chill rod can be fooled. Trust what you saw inside."
		_:
			return "Pick what the sign told you. Check the handbook if unsure."

static func _choice(flow: Node, i: int) -> Button:
	var buttons: Array = flow.dialog.buttons
	return buttons[i] if i < buttons.size() else null

static func _first(flow: Node):
	return _rect(_choice(flow, 0))

static func _rect(b):
	if b == null or not is_instance_valid(b) or not b.is_visible_in_tree():
		return null
	return (b as Control).get_global_rect()

static func find_button(root: Node, texts: Array) -> Button:
	for child in root.get_children():
		if child is Button and child.is_visible_in_tree() and texts.has(child.text):
			return child
		var deeper := find_button(child, texts)
		if deeper != null:
			return deeper
	return null
