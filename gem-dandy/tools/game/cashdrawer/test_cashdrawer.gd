extends SceneTree
## The cash drawer:  node gem-dandy/tools/godot.mjs script res://cashdrawer/test_cashdrawer.gd
## Gives change in the real game with real mouse and finger events: dragging, tapping, taking back,
## short and too much, the tutorial's arrow, and that everything is on the screen (desktop, phone upright
## and sideways, all three shop sizes). Never touches the real save.

const Rating = preload("res://data/rating.gd")
const Ui = preload("res://flow/ui.gd")
const Money = preload("res://cashdrawer/money.gd")
const D := 100    # money is in cents

var game: Node
var main: Node
var flow: Node
var till: Control
var cash: Control
var _passed := 0
var _failed := 0

func _initialize() -> void:
	_run()

func _ok(ok: bool, what: String, detail := "") -> void:
	if ok:
		_passed += 1
		print("  pass  ", what)
	else:
		_failed += 1
		print("  FAIL  ", what, "  ", detail)

func _frames(n: int) -> void:
	for i in n:
		await process_frame

## Lets everything land. Time is moved on by hand, so it is the same on any computer.
func _settle() -> void:
	await _frames(2)
	for i in 120:
		cash.step(1.0 / 60.0)
	await _frames(2)

func _screen_point(c: Control, part := Vector2(0.5, 0.5)) -> Vector2:
	var r := c.get_global_rect()
	return r.position + r.size * part

func _mouse(at: Vector2, pressed: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_LEFT
	event.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
	event.pressed = pressed
	event.position = at
	event.global_position = at
	root.push_input(event, true)

func _move(at: Vector2) -> void:
	var event := InputEventMouseMotion.new()
	event.button_mask = MOUSE_BUTTON_MASK_LEFT
	event.position = at
	event.global_position = at
	root.push_input(event, true)

func _click(at: Vector2) -> void:
	_mouse(at, true)
	await _frames(1)
	_mouse(at, false)
	await _settle()

## A tap as a phone sends it: the mouse events Godot makes from the finger, each just before the finger's own.
func _tap(at: Vector2) -> void:
	for pressed in [true, false]:
		_mouse(at, pressed)
		var touch := InputEventScreenTouch.new()
		touch.pressed = pressed
		touch.position = at
		root.push_input(touch, true)
		await _frames(1)
	await _settle()

func _drag(from: Vector2, to: Vector2) -> void:
	_mouse(from, true)
	await _frames(1)
	for i in 10:
		_move(from.lerp(to, (i + 1) / 10.0))
		cash.step(1.0 / 60.0)
		await _frames(1)
	for i in 10:
		cash.step(1.0 / 60.0)
	_mouse(to, false)
	await _settle()

## Where a bill of this value lies on the counter.
func _lying(value: int) -> Vector2:
	var r = cash.piece_rect(value)
	return Vector2(-1000, -1000) if r == null else (r as Rect2).get_center()

## Rings up a cash sale of `count` pieces and takes the money: the drawer is open after this.
func _sale(count := 1, day := 9) -> void:
	game.reset()
	game.sound = false
	game.day = day
	flow.start_day()
	flow.open_door()
	flow._force_job({"type": "buy", "count": count, "method": "cash"})
	flow.skip()
	flow.skip()
	for i in count:
		till.ring_up(i)
	till.take_payment()
	await _settle()

## A sale that is not paid exactly.
func _sale_with_change(day := 9) -> void:
	for i in 20:
		await _sale(1, day)
		if till.step == "change":
			return

## A sale at a price of our own, paid with this much.
func _priced(price: int, paid: int) -> void:
	await _sale_with_change()
	flow.job.items[0].price = price
	till.lines[0].price = price
	till.total = price
	till.paid = paid
	till.clear_change()
	cash.open(price, paid)
	cash.take_offered()
	await _settle()

## Puts exactly this much on the counter.
func _put(amount: int) -> void:
	till.clear_change()
	var left := amount
	while left > 0:
		for value in till.PIECES:
			if value <= left:
				till.add_change(value)
				left -= value
				break
	await _settle()

func _run() -> void:
	await process_frame
	game = root.get_node("Game")
	game.save_enabled = false
	game.reset()
	game.sound = false
	root.size = Vector2i(1280, 720)
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await _frames(3)
	flow = main.flow
	flow.fast = true
	flow.rng.seed = 20261228
	till = flow.register
	cash = till.cash

	await _basics()
	await _sounds()
	for size in [Vector2i(1280, 720), Vector2i(430, 850)]:
		root.size = size
		await _frames(5)
		print("by hand, %dx%d" % [size.x, size.y])
		await _by_hand()
	for size in [Vector2i(1280, 720), Vector2i(430, 850), Vector2i(956, 440)]:
		root.size = size
		await _frames(5)
		await _on_screen(size)
	for size in [Vector2i(1280, 720), Vector2i(1024, 768), Vector2i(430, 850), Vector2i(430, 676), Vector2i(956, 440)]:
		root.size = size
		await _frames(5)
		await _tower(size, 1 * D)
		await _tower(size, 1 if size.y > size.x else 25)
		await _mixed(size)
	root.size = Vector2i(430, 850)
	await _frames(5)
	await _lesson()
	for size in [Vector2i(1280, 720), Vector2i(956, 440)]:
		root.size = size
		await _frames(5)
		await _lesson()

	print("cash drawer: %d passed, %d failed" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)

func _basics() -> void:
	print("a cash sale")
	await _sale(2)
	_ok(till.step == "change" and cash.is_open() and not till.panel.visible, "the drawer opens for the change")
	_ok(cash.due_label.text == Ui.money(till.paid - till.total) and till.change_due() > 0,
		"the till says what change is due", cash.due_label.text)
	_ok(cash.counter_label.text == "$0" and cash.counter_values().is_empty(), "with nothing on the counter yet")
	_ok(cash.compartments.size() == 9 and till.PIECES.all(func(v): return cash.compartments.has(v)),
			"a compartment for every bill and a cup for every coin")
	_ok(till.PIECES.all(func(v): return Money.TINT.has(v)) and Money.TINT.has(100 * D),
		"every bill and coin has its own design, the hundred too")
	var looks := {}
	for v in Money.COINS:
		looks[Money.size_of(v).x] = Money.tag(v)
	_ok(looks.size() == 4 and Money.size_of(25).x > Money.size_of(5).x and Money.size_of(5).x > Money.size_of(1).x
		and Money.size_of(1).x > Money.size_of(10).x, "the coins are told apart by size, as real ones are", str(looks))
	_ok(Money.pieces_for(18641) == [10000, 5000, 2000, 1000, 500, 100, 25, 10, 5, 1] and Money.pieces_for(20000) == [10000, 10000],
		"any sum is made of bills and coins", str(Money.pieces_for(18641)))
	var wrong := []
	for amount in 10001:
		var sum := 0
		for v in Money.pieces_for(amount):
			sum += v
		if sum != amount:
			wrong.append(amount)
	_ok(wrong.is_empty(), "every sum to $100 comes out to the penny", str(wrong.slice(0, 5)))
	# Whatever the customer pays with flies into the drawer, a hundred among it.
	cash.open(130 * D, 15630)
	var flying: Array = cash._pieces.map(func(p): return p.value)
	_ok(flying == [100 * D, 50 * D, 5 * D, 1 * D, 25, 5] and cash.offering(), "the customer holds out their own bills and coins", str(flying))
	cash.press(cash._customer_spot() + Vector2(0, 220))
	_ok(cash.offering(), "nothing comes out of the drawer before their money goes in")
	cash.press(cash._offer_area().get_center())
	_ok(not cash.offering(), "and a tap takes it")
	await _settle()
	_ok(cash._pieces.is_empty() and not cash.is_moving(), "and are put away", str(cash._pieces.size()))
	await _sale(2)
	var total: int = till.price_sum()
	till.auto_step()
	for i in 40:
		if till.step != "change":
			break
		till.auto_step()
	_ok(flow.stage == "done" and not cash.is_open() and not till.visible, "skipping gets through the sale", flow.stage)
	_ok(game.money == game.START_MONEY + total + flow.tip_on(total), "and the money is right", str(game.money))

	# A penny short of change with cents in it: nudged, not taken.
	await _priced(2475, 3000)
	_ok(till.change_due() == 525 and cash.due_label.text == "$5.25", "the screen says the cents to give", cash.due_label.text)
	await _put(524)
	_ok(cash.counter_label.text == "$5.24", "and the cents on the counter", cash.counter_label.text)
	var customer: int = game.money
	cash.hand_button.pressed.emit()
	_ok(till.step == "change" and till.note.contains("short") and cash.bubble.visible
		and cash.bubble.line_label.text.contains("short") and till.note.ends_with(cash.message.text)
		and game.money == customer, "too little gets a nudge, said aloud", till.note)
	till.add_change(1)
	_ok(till.note == "" and cash.message.text.contains("Hand it over"), "which goes once it is put right",
		cash.message.text)
	_ok(cash.hand_button.get_theme_color("font_color") == Color.WHITE, "the hand-over button lights")
	cash.hand_button.pressed.emit()
	_ok(flow.stage == "done" and not cash.is_open(), "and hands it over", flow.stage)
	await _frames(2)
	_ok(main.over.get_children().any(func(c): return c is Control and c.get("going") != null),
		"the money goes across to the customer")

	await _sale(1)
	var due: int = till.change_due()
	await _put(due + 10 * D)
	_ok(cash.hand_button.get_theme_color("font_color") != Color.WHITE, "the button stays dim for too much")
	var money: int = game.money
	var stars: float = game.reputation
	var price: int = till.total
	cash.hand_button.pressed.emit()
	_ok(flow.stage == "done" and game.money == money + price - 10 * D + flow.tip_on(price) and flow.day_scores.back() < Rating.satisfaction(Rating.service(0.0, 0.0)),
		"after the first day, too much is given away, and the visit scores lower for it",
		"%d -> %d, scores %s, rating %.1f -> %.1f" % [money, game.money, str(flow.day_scores), stars, game.reputation])

	# Any pieces will do, as long as the total is right.
	await _priced(2475, 3000)
	for v in [100, 100, 100, 100, 25, 25, 25, 10, 10, 10, 5, 5, 5, 1, 1, 1, 1, 1]:
		till.add_change(v)
	_ok(till.in_hand() == 525 and till.give_change() == "right" and flow.stage == "done", "odd coins add up like any others", str(till.in_hand()))

	await _sale(1, 1)
	await _put(till.change_due() + 1)
	cash.hand_button.pressed.emit()
	_ok(till.step == "change" and till.note.contains("too much"), "a penny too much is pointed out on the first day", till.note)
	await _put(till.change_due() + 10 * D)
	money = game.money
	cash.hand_button.pressed.emit()
	_ok(till.step == "change" and game.money == money and till.note.contains("too much"),
		"on the first day it is only pointed out", till.note)
	await _put(till.change_due())
	cash.back_button.pressed.emit()
	await _settle()
	_ok(till.in_hand() == 0 and cash.counter_values().is_empty() and cash.counter_label.text == "$0",
		"Put it all back empties the counter")
	flow._force_job({"type": "appraise", "case": "d_garnet", "carats": 0.8})
	_ok(not cash.is_open() and not till.visible, "another job shuts the drawer")

## A bill rustles and a coin clinks.
func _sounds() -> void:
	await _sale(1)
	var sfx: Node = root.get_node("Sfx")
	game.sound = true
	for kind in [[5 * D, 1 * D], [25, 10, 5, 1]]:
		sfx._last.clear()
		for value in kind:
			await _drag(_screen_point(cash.compartments[value]), _screen_point(cash.mat))
			await _drag(_lying(value), _screen_point(cash.compartments[value]))
			await _click(_screen_point(cash.compartments[value]))
		till.clear_change()
		await _settle()
		if kind[0] >= D:
			_ok(sfx._last.has("page") and not sfx._last.has("clink"), "bills rustle", str(sfx._last.keys()))
		else:
			_ok(sfx._last.has("clink") and not sfx._last.has("page"), "coins clink", str(sfx._last.keys()))
	game.sound = false

func _by_hand() -> void:
	await _sale(1)
	var mat: Control = cash.mat
	for value in till.PIECES:
		var slot: Control = cash.compartments[value]
		# Picked up near the top, the middle and the bottom of its slot.
		for part in [0.08, 0.5, 0.92]:
			await _drag(_screen_point(slot, Vector2(0.5, part)), _screen_point(mat))
		_ok(till.hand == [value, value, value], "a %s drags from anywhere in its slot" % Money.name_of(value),
			str(till.hand))
		till.clear_change()
		await _settle()
	await _drag(_screen_point(cash.compartments[20 * D]), _screen_point(mat, Vector2(0.55, 0.45)))
	_ok(till.hand == [20 * D] and cash.counter_label.text == "$20", "a bill dragged to the counter counts", str(till.hand))
	var at := _lying(20 * D)
	_ok(mat.get_global_rect().has_point(at), "and lies where it was put", str(at))
	await _drag(_screen_point(cash.compartments[20 * D]), at + Vector2(12, 6))
	_ok(till.hand == [20 * D, 20 * D] and (_lying(20 * D) - at).length() < 24.0, "another stacks on it", str(_lying(20 * D) - at))
	await _drag(_screen_point(cash.compartments[5 * D]), _screen_point(mat, Vector2(0.2, 0.7)))
	_ok(till.hand == [20 * D, 20 * D, 5 * D], "a $5 bill too", str(till.hand))
	await _drag(_lying(5 * D), _screen_point(mat, Vector2(0.8, 0.7)))
	_ok(till.hand == [20 * D, 20 * D, 5 * D], "moving it about on the counter changes nothing", str(till.hand))
	await _drag(_lying(5 * D), _screen_point(cash.compartments[10 * D]))
	_ok(till.hand == [20 * D, 20 * D] and cash.counter_label.text == "$40", "dragged back to the drawer, it is taken off",
		str(till.hand))
	await _drag(_screen_point(cash.compartments[10 * D]), _screen_point(cash.compartments[50 * D]))
	_ok(till.hand == [20 * D, 20 * D] and cash.counter_values().size() == 2, "let go over the drawer, nothing is added")
	await _click(_screen_point(cash.compartments[10 * D]))
	_ok(till.hand == [20 * D, 20 * D, 10 * D] and cash.counter_values().size() == 3, "a click puts one on the counter",
		str(till.hand))
	await _click(_lying(10 * D))
	_ok(till.hand == [20 * D, 20 * D] and cash.counter_values().size() == 2, "a click on the counter takes it back",
		str(till.hand))
	await _tap(_screen_point(cash.compartments[1 * D]))
	_ok(till.hand == [20 * D, 20 * D, 1 * D], "a finger's tap adds just one", str(till.hand))
	await _tap(_lying(1 * D))
	_ok(till.hand == [20 * D, 20 * D], "and takes just one back", str(till.hand))
	_mouse(_screen_point(cash.compartments[50 * D]), true)
	await _frames(1)
	_move(_screen_point(mat))
	cash.cancel()
	_mouse(_screen_point(mat), false)
	await _settle()
	_ok(till.hand == [20 * D, 20 * D] and cash.counter_values().size() == 2, "a drag cut short goes back", str(till.hand))
	till.clear_change()
	await _settle()
	# Coins the same way: one on a bill counts by itself, and comes off by itself.
	await _drag(_screen_point(cash.compartments[20 * D]), _screen_point(mat, Vector2(0.5, 0.45)))
	await _drag(_screen_point(cash.compartments[25]), _lying(20 * D))
	_ok(till.hand == [20 * D, 25] and cash.counter_label.text == "$20.25", "a quarter dropped on a bill counts", cash.counter_label.text)
	await _click(_lying(25))
	_ok(till.hand == [20 * D], "a click on it takes the quarter, not the bill", str(till.hand))
	await _tap(_screen_point(cash.compartments[1]))
	await _drag(_lying(1), _screen_point(cash.compartments[10]))
	_ok(till.hand == [20 * D], "a penny is dragged back into any cup", str(till.hand))
	till.clear_change()
	await _settle()
	# Pay the change out entirely by tapping the drawer.
	var due: int = till.change_due()
	while till.in_hand() < due:
		var next: int = till.PIECES.filter(func(v): return v <= due - till.in_hand())[0]
		await _tap(_screen_point(cash.compartments[next]))
	_ok(till.in_hand() == due and not cash.hand_button.disabled, "tapped out in full", str(till.hand))
	await _tap(_screen_point(cash.hand_button))
	_ok(flow.stage == "done" and not cash.is_open(), "and a tap on the button hands it over", flow.stage)

## Everything a finger needs is on the screen, clear of the top bar, and big enough.
func _on_screen(size: Vector2i) -> void:
	for expansion in [1, 2, 3]:
		await _sale(2)
		game.expansion = expansion
		main.shop.set_expansion(expansion)
		var all := []
		for value in till.PIECES:
			till.add_change(value)
			till.add_change(value)
		await _settle()
		var screen := Rect2(Vector2(0, 70), main.screen_size() - Vector2(0, 70)).grow(1.0)
		var parts := {"mat": cash.mat.get_global_rect(), "hand": cash.hand_button.get_global_rect(),
			"back": cash.back_button.get_global_rect()}
		for value in till.PIECES:
			parts["slot %d" % value] = cash.compartments[value].get_global_rect()
			parts["on the counter %d" % value] = cash.piece_rect(value)
		for label in [cash.due_label, cash.counter_label, cash.message]:
			parts["screen %s" % label.text] = label.get_global_rect()
		for name in parts:
			if parts[name] == null or not screen.encloses(parts[name]):
				all.append("%s %s" % [name, parts[name]])
		_ok(all.is_empty(), "%dx%d, shop size %d: all on the screen" % [size.x, size.y, expansion], str(all))
		var small := []
		for name in parts:
			if (name.begins_with("slot") or name in ["hand", "back"]) and minf(parts[name].size.x, parts[name].size.y) < \
					(44.0 if size.y > 500 else 28.0):
				small.append("%s %s" % [name, parts[name].size])
		_ok(small.is_empty(), "%dx%d, shop size %d: big enough for a finger" % [size.x, size.y, expansion], str(small))
		var mat: Rect2 = parts.mat
		var slots: Array = till.PIECES.map(func(v): return parts["slot %d" % v])
		_ok(not slots.any(func(s): return s.intersects(mat) or s.intersects(parts.hand) or s.intersects(parts.back)),
			"%dx%d, shop size %d: drawer, counter and buttons keep apart" % [size.x, size.y, expansion])

## A silly amount: a hundred bills or coins, one tap each, make one tower up to the ceiling.
func _tower(size: Vector2i, one: int) -> void:
	var where := ", %s, %dx%d" % [Money.tag(one), size.x, size.y]
	print("a hundred of them", where)
	await _sale_with_change()
	var slot := _screen_point(cash.compartments[one])
	for i in cash.TOWER_FROM - 1:
		_mouse(slot, true)
		_mouse(slot, false)
	await _settle()
	_ok(till.hand.size() == cash.TOWER_FROM - 1 and cash.tower_rect() == null, "nineteen are still a pile" + where, str(till.hand.size()))
	var heights := []
	var remarks := {}
	for i in cash.FULL_TOWER - cash.TOWER_FROM + 1:
		_mouse(slot, true)
		_mouse(slot, false)
		for n in 24:
			cash.step(1.0 / 60.0)
		heights.append(cash.tower_height())
		await _frames(1)
		if cash.bubble.visible:
			remarks[cash.bubble.line_label.text] = true
			_clear_bubble(where)
	await _settle()
	var due: int = till.change_due()
	_ok(till.hand.size() == 100 and cash.counter_values().size() == 100 and cash.counter_label.text == Ui.money(100 * one),
		"a hundred taps on one spot put a hundred on the counter" + where, str(till.hand.size()))
	var rising := true
	for i in range(1, heights.size()):
		rising = rising and heights[i] > heights[i - 1] + 0.004
	_ok(rising and heights[0] < 0.2, "each one makes it higher" + where, str(heights))
	_ok(absf(cash.tower_height() - 1.0) < 0.01, "and the hundredth is at the ceiling" + where, str(cash.tower_height()))
	_ok(remarks.size() == 2, "the customer has something to say about it" + where, str(remarks.keys()))
	var screen := Rect2(Vector2(0, 70), main.screen_size() - Vector2(0, 70)).grow(1.0)
	var shaft: Rect2 = cash.tower_rect()
	var over := []
	for c in [cash.due_label, cash.counter_label, cash.message, cash.hand_button, cash.back_button] + cash.compartments.values():
		var r: Rect2 = c.get_global_rect()
		if r.intersects(shaft) or not screen.encloses(r):
			over.append("%s %s" % [c, r])
	_ok(over.is_empty() and screen.encloses(shaft) and shaft.encloses(cash.piece_rect(one)),
		"all of it is on the screen, over no button, slot or word" + where, "%s %s" % [shaft, over])

	var glass: Rect2 = cash._screen.get_global_rect()
	_ok([cash._head_due, cash._head_counter, cash.due_label, cash.counter_label, cash.message].all(
		func(l): return glass.encloses(l.get_global_rect())), "the till's words fit its smaller screen" + where,
		"%s, %s %s" % [glass, cash.message.get_global_rect(), cash._head_counter.get_global_rect()])

	# More than fit are squeezed in, and the money still counts right.
	for value in [50 * D, 20 * D, 5 * D]:
		await _click(_screen_point(cash.compartments[value]))
	_ok(till.in_hand() == 75 * D + 100 * one and absf(cash.tower_height() - 1.0) < 0.01, "more go under the ceiling too" + where,
		str(cash.tower_height()))
	var began := Time.get_ticks_usec()
	for i in 200:
		cash.step(1.0 / 60.0)
	print("        a step of %d pieces: %.3f ms" % [till.hand.size(), (Time.get_ticks_usec() - began) / 200000.0])

	# Off the top, by a tap anywhere on it, a finger, or a drag.
	await _click(shaft.position + shaft.size * Vector2(0.5, 0.5))
	_ok(till.hand.size() == 102 and not till.hand.has(5 * D), "a tap on the tower takes the top one back" + where)
	await _tap(cash.piece_rect(20 * D).get_center())
	_ok(till.hand.size() == 101 and not till.hand.has(20 * D), "a finger too" + where)
	await _drag(cash.piece_rect(50 * D).get_center(), _screen_point(cash.compartments[50 * D]))
	_ok(till.hand.size() == 100 and not till.hand.has(50 * D), "or it is dragged off" + where)
	await _drag(cash.piece_rect(one).get_center(), _screen_point(cash.mat))
	await _drag(_screen_point(cash.compartments[10 * D]), shaft.position + shaft.size * Vector2(0.5, 0.9))
	_ok(till.hand.size() == 101 and till.hand.back() == 10 * D and cash.piece_rect(10 * D).position.y < shaft.position.y + 40.0,
		"one dragged to its foot hops to the top" + where, str(cash.piece_rect(10 * D)))
	cash.back_button.pressed.emit()
	await _settle()
	_ok(till.in_hand() == 0 and cash._pieces.is_empty() and cash.tower_rect() == null,
		"Put it all back takes the tower down" + where, str(cash._pieces.size()))
	await _put(due)
	_ok(cash.tower_rect() == null and cash.message.text.contains("Hand it over"), "and the right change is as ever" + where)
	till.clear_change()
	@warning_ignore("integer_division")
	for i in due / D:
		till.add_change(1 * D)
	for value in till.split(due % D):
		till.add_change(value)
	await _settle()
	var money: int = game.money
	var price: int = till.total
	cash.hand_button.pressed.emit()
	await _frames(3)
	_ok(flow.stage == "done" and game.money == money + price + flow.tip_on(price),
		"a tower of ones is change like any other" + where, Ui.money(due))
	# And a silly one can be handed over: too much is given away, as with any amount.
	await _sale_with_change()
	for i in 100:
		till.add_change(one)
	await _settle()
	money = game.money
	price = till.total
	var extra: int = maxi(0, 100 * one - till.change_due())
	var short: bool = 100 * one < till.change_due()
	cash.hand_button.pressed.emit()
	await _frames(3)
	if short:    # a hundred pennies are only a dollar
		_ok(till.step == "change" and till.note.contains("short"), "a hundred that is still short is refused as kindly" + where, till.note)
	else:
		_ok(flow.stage == "done" and game.money == money + price - extra + flow.tip_on(price), "and so can a hundred be" + where)
	# The first day it is only pointed out, in a bubble that finds room.
	await _sale_with_change(1)
	for i in 100:
		till.add_change(50 * D)
	await _settle()
	cash.hand_button.pressed.emit()
	await _frames(3)
	_ok(till.step == "change" and cash.bubble.line_label.text.contains("too much"), "too much is said aloud" + where)
	_clear_bubble(where)

## Bills and coins in one tower: it still reaches the ceiling, and counts.
func _mixed(size: Vector2i) -> void:
	var where := ", %dx%d" % [size.x, size.y]
	await _sale_with_change()
	var sum := 0
	for i in cash.FULL_TOWER:
		var value: int = till.PIECES[(i * 5) % till.PIECES.size()]
		till.add_change(value)
		sum += value
	await _settle()
	var shaft: Rect2 = cash.tower_rect()
	var out := []
	for value in till.PIECES:
		var r = cash.piece_rect(value)
		if r == null or not shaft.grow(1.0).encloses(r):
			out.append([value, r])
	_ok(till.in_hand() == sum and cash.counter_label.text == Ui.money(sum) and absf(cash.tower_height() - 1.0) < 0.01 and out.is_empty(),
		"a hundred bills and coins mixed make one tower" + where, "%s %s %s" % [cash.tower_height(), shaft, out])
	_clear_bubble(where)
	till.close()

var _told := {}
func _clear_bubble(where: String) -> void:
	var said: Rect2 = cash.bubble.rect()
	var on := []
	for r in [cash.tower_rect(), cash.mat.get_global_rect(), cash._tray.get_global_rect(), cash.hand_button.get_global_rect(),
			cash.back_button.get_global_rect(), cash.due_label.get_global_rect(), cash.counter_label.get_global_rect(),
			cash.message.get_global_rect()]:
		if r != null and said.intersects(r):
			on.append(r)
	var key: String = cash.bubble.line_label.text + where
	if not _told.has(key) or not on.is_empty() and _told[key]:
		_told[key] = on.is_empty()
		_ok(on.is_empty(), "\"%s\" covers nothing%s" % [cash.bubble.line_label.text, where], "%s over %s" % [said, on])

## The first day: the arrow shows a drag from the drawer to the counter, then the button.
func _lesson() -> void:
	print("the lesson, %dx%d" % [root.size.x, root.size.y])
	await _sale(1, 1)
	await _frames(6)
	var pointer: Control = flow.pointer
	var due: int = till.change_due()
	var next: int = till.PIECES.filter(func(v): return v <= due)[0]
	_ok(pointer.visible and pointer.text.contains(Money.name_of(next)) and pointer._target != null and pointer._to != null
		and (pointer._target as Rect2).intersects(cash.compartments[next].get_global_rect())
		and (pointer._to as Rect2).intersects(cash.mat.get_global_rect()), "the arrow shows what to drag, and where",
		"%s %s %s" % [pointer.text, pointer._target, pointer._to])
	var banner: Rect2 = pointer.banner.get_global_rect()
	var covered := []
	for c in [cash.due_label, cash.counter_label, cash.mat, cash.hand_button, cash.back_button] + cash.compartments.values():
		if banner.intersects(c.get_global_rect()):
			covered.append(c.get_global_rect())
	_ok(covered.is_empty(), "its words cover neither the till's screen, the counter nor the drawer",
		"%s over %s" % [banner, covered])
	await _drag((pointer._target as Rect2).get_center(), (pointer._to as Rect2).get_center())
	_ok(till.hand == [next], "doing what it shows works", str(till.hand))
	await _put(due)
	await _frames(6)
	_ok(pointer.text.contains("Hand it over") and pointer._target != null
		and (pointer._target as Rect2).intersects(cash.hand_button.get_global_rect()), "then it points at the button",
		pointer.text)
	banner = pointer.banner.get_global_rect()
	_ok(not banner.intersects(cash.hand_button.get_global_rect()) and not banner.intersects(cash.due_label.get_global_rect()),
		"without covering it", str(banner))
	await _put(due + 1)
	await _frames(6)
	_ok(pointer.text.contains("Too much"), "and says when it is too much", pointer.text)
	banner = pointer.banner.get_global_rect()
	_ok(not banner.intersects(cash.due_label.get_global_rect()) and not banner.intersects(cash.counter_label.get_global_rect())
		and not banner.intersects(cash.mat.get_global_rect()), "in words that keep to their own strip", str(banner))
	flow.show_title()
	_ok(not cash.is_open(), "leaving for the title shuts the drawer")
