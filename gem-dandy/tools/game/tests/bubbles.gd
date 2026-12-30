extends SceneTree
## Speech bubbles stay off everything that can be clicked, tapped or dragged:
##   node gem-dandy/tools/godot.mjs script res://tests/bubbles.gd
## Plays sales by cash and by card, appraisals, haggles, the lessons, walkouts, a full line at every counter,
## the cutting station and a day run from the manager's desk at desktop, phone and sideways-phone sizes, and looks at every bubble on screen, all the time,
## against every live button, person, piece, box, bill and slider. It finds these for itself, so that a
## thing the game forgot to tell its bubbles about is caught. Never touches the real save.

const Touch = preload("res://ui/touch.gd")
const CashMoney = preload("res://cashdrawer/money.gd")

## [name, window, a finger's screen]
const SIZES := [["desktop 1920x1080", Vector2i(1920, 1080), false], ["1280x720", Vector2i(1280, 720), false],
	["phone 390x844", Vector2i(390, 844), true], ["short phone 375x590", Vector2i(375, 590), true],
	["phone sideways 844x390", Vector2i(844, 390), true]]
const SETTLE := 3          # frames after something changes, for the screen to lay itself out

var game: Node
var main: Node
var flow: Node
var _size := ""
var _moment := ""
var _found := {}           # "size | moment | thing" -> [frames, example]
var _looked := 0           # bubbles looked at
var _seen_bubbles := {}    # size -> how many moments had a bubble
var _no_tail := {}         # "size | moment" -> frames a speaking bubble showed no tail

func _initialize() -> void:
	_run()

func _run() -> void:
	await process_frame
	game = root.get_node("Game")
	game.save_enabled = false
	var only := OS.get_environment("BUBBLE_SIZE")
	for spec in SIZES:
		if only != "" and not spec[0].contains(only):
			continue
		await _size_up(spec)
		await _lessons()
		await _cash_sale()
		await _card_sale()
		await _appraisal()
		await _haggle()
		await _cutting_order()
		await _prospector()
		await _walkouts()
		await _line()
		await _staff_day()
		await _bench()
		print("%s: %d bubbles looked at so far, %d kinds of overlap" % [_size, _looked,
			_found.keys().filter(func(k): return k.begins_with(_size)).size()])
		main.queue_free()
		await _frames(3)
	var keys := _found.keys()
	keys.sort()
	for k in keys:
		print("  OVER  %s  (%d frames)  %s" % [k, _found[k][0], _found[k][1]])
	for k in _no_tail:
		print("  no tail: %s (%d frames)" % [k, _no_tail[k]])
	print("bubbles: %d looked at, %d overlaps" % [_looked, _found.size()])
	quit(1 if not _found.is_empty() or _looked == 0 else 0)

func _size_up(spec: Array) -> void:
	_size = spec[0]
	Touch.pretend = spec[2]
	game.reset()
	game.sound = false
	root.size = spec[1]
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await _frames(5)
	flow = main.flow
	flow.fast = true
	flow.rng.seed = 20261228
	flow.willing_share = 0.0

# ---------------------------------------------------------------- what is played

func _lessons() -> void:
	for day in [1, 2, 3, 4, 5]:
		game.reset()
		game.sound = false
		game.day = day
		flow.start_day()
		var steps := 0
		while flow.mode != "summary" and steps < 60:
			await _watch("lesson %d" % day, 0.25)
			flow.skip()
			steps += 1

func _cash_sale() -> void:
	await _day(9)
	flow._force_job({"type": "buy", "count": 3, "method": "cash"})
	flow.fast = false    # the boxes and the drawer come in their own time
	flow.queue.next_in = 9999.0
	await _watch("buyer asks, three pieces", 1.6)
	_press(flow.dialog, "Fetch")
	await _until(func(): return flow.stage == "register", "boxes coming")
	await _watch("boxes waiting", 2.8)
	for i in 3:
		_key(KEY_SPACE)
		await _watch("box %d scanned" % (i + 1), 0.7)
	await _until(func(): return flow.register.step == "take", "drawer opening")
	await _watch("money held out", 1.6)
	var till: Control = flow.register
	till.cash.take_offered()
	await _watch("money taken", 0.9)
	if till.step == "change":
		till.cash.hand_button.pressed.emit()
		await _watch("short change said", 0.9)
		var left: int = till.change_due()
		for value in till.PIECES:
			while left >= value:
				till.add_change(value)
				left -= value
		await _watch("change on the counter", 0.9)
		till.add_change(till.PIECES[0])
		till.cash.hand_button.pressed.emit()
		await _watch("too much change said", 0.9)
		if flow.stage != "done":
			till.clear_change()
			left = till.change_due()
			for value in till.PIECES:
				while left >= value:
					till.add_change(value)
					left -= value
			till.cash.hand_button.pressed.emit()
	await _until(func(): return flow.stage == "done", "sale closing")
	await _watch("cash sale done, goodbye", 1.6)
	flow.fast = true
	flow.carry_on()

func _card_sale() -> void:
	await _day(9)
	flow._force_job({"type": "buy", "count": 2, "method": "card"})
	flow.fast = false
	flow.queue.next_in = 9999.0
	await _watch("card buyer asks", 0.8)
	_press(flow.dialog, "Fetch")
	await _until(func(): return flow.stage == "register", "boxes coming")
	await _watch("card boxes waiting", 1.0)
	for i in 2:
		_key(KEY_SPACE)
		await _watch("card box scanned", 0.5)
	await _until(func(): return flow.register.reader.is_open(), "reader coming")
	await _watch("card reader", 1.0)
	for digit in str(flow.register.total):
		_key(KEY_0 + int(digit))
	_key(KEY_ENTER)
	await _until(func(): return flow.stage == "done", "card going through")
	await _watch("card sale done, goodbye", 1.6)
	flow.fast = true
	flow.carry_on()

func _appraisal() -> void:
	for spec in [["d_garnet", "dia_natural"], ["s_golden", "lab"]]:
		await _day(9)
		flow._force_job({"type": "appraise", "case": spec[0], "carats": 0.8, "willing": spec[0] == "s_golden"})
		await _watch("appraisal greeting", 1.6)
		flow.accept_look()
		await _watch("stone on the counter", 1.0)
		flow.open_loupe()
		await _watch("loupe", 0.3)
		flow.open_verdict()
		await _watch("verdict form", 0.3)
		flow.give_verdict(spec[1])
		await _watch("after the call", 1.6)
		if flow.stage == "offer":
			flow.accept_offer()
			await _watch("appraisal customer haggles", 1.2)
			await _haggle_out()
		await _watch("appraisal result", 1.6)
		flow.carry_on()

func _haggle() -> void:
	for spec in [["s_golden", ""], ["d_cvd", "dia_natural"]]:
		await _day(9)
		game.money = 20000 * 100
		flow._force_job({"type": "sell", "case": spec[0], "carats": 0.3})
		await _watch("seller greeting", 1.6)
		flow.accept_look()
		await _watch("seller's stone", 0.8)
		flow.open_loupe()
		flow.open_verdict()
		flow.give_verdict(spec[1] if spec[1] != "" else flow.right_answer())
		await _watch("haggling", 1.6)
		if flow.stage == "haggle":
			flow.barter.set_offer(flow.barter.haggle.low)
			flow.barter.send()
			await _watch("a cheeky offer", 1.2)
			await _haggle_out()
		await _watch("haggle result", 1.6)
		flow.carry_on()
	# A seller there is no haggling with: the two choices sit under their words.
	await _day(9)
	game.money = 0
	flow._force_job({"type": "sell", "case": "s_golden", "carats": 1.0})
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict("lab")
	await _watch("no money to haggle with", 1.6)

func _haggle_out() -> void:
	for i in 8:
		if flow.stage != "haggle":
			return
		flow.barter.auto_step()
		await _watch("haggling on", 0.4)

func _cutting_order() -> void:
	await _day(9)
	flow._force_job({"type": "cut", "species": "ruby", "cut": "step"})
	await _watch("cutting order asked", 1.8)
	flow.accept_order()
	main.cutting.close()
	flow.desk.on_finished({"score": 0.95, "quality": "superb"})
	await _watch("cut stone handed over", 1.6)
	flow.carry_on()

## The prospector at the wheel: his pitch, his thanks, and the wheel with his bag waiting beside it.
func _prospector() -> void:
	await _day(9)
	game.money = 5000 * 100
	game.rocks = []
	game.bag = {}
	flow._force_job({"type": "bag"})
	await _watch("the prospector's pitch", 1.8)
	flow.prospect.buy()
	await _watch("the bag bought", 1.6)
	flow.carry_on()
	await _watch("the wheel with a bag waiting", 1.0)
	flow._force_job({"type": "bag"})
	flow.prospect.decline()
	await _watch("the prospector turned down", 1.2)
	flow.carry_on()
	game.rocks = []
	game.bag = {}

## The jeweler's bench: its button and its table in the shop, alone and beside the cutting station.
func _bench() -> void:
	for tools in [[], ["desk", "dops", "polisher"]]:
		await _quiet()
		game.tools = tools
		flow.dev_command("stone:s_silk:0.8")
		flow.sync_shop()
		flow.dev_command("join:buy")
		flow.dev_command("join:sell:d_crystal")
		await _watch("the bench set out, a line at the counters", 1.0)
		flow.fast = false
		flow.queue.next_in = 9999.0
		flow.go("bench")
		await _watch("running to the bench", 1.6)
		flow.jeweler.close()
		await _watch("back from the bench", 2.0)
		flow.fast = true

## Everything the shop can have, run from the manager's desk: the staff talk, the player takes over at each
## counter in turn and goes back, and looks in at the office.
func _staff_day() -> void:
	for level in [1, 3]:
		await _quiet()
		game.tools = ["desk", "dops", "polisher"]
		game.learned = ["cabochon", "step"]
		game.expansion = level
		game.xp = load("res://data/business.gd").LEVELS[3]
		game.level = 4
		for role in ["cashier", "appraiser", "cutter"]:
			flow.dev_command("hire:" + role)
		flow.sync_shop()
		flow._stand_at("desk", true)
		flow._present()
		var at := "size %d: " % level
		for what in ["buy", "sell:d_crystal", "cut:ruby:step", "buy", "appraise:r_filled", "cut:ruby:cabochon", "buy", "buy"]:
			flow.dev_command("join:" + what)
			await _watch(at + "the staff's customers come in", 0.5)
		flow.fast = false
		flow.queue.next_in = 9999.0
		await _watch(at + "the staff at work, from the desk", 9.0)
		for what in ["buy", "sell:d_crystal", "cut:ruby:step"]:
			flow.dev_command("join:" + what)
		await _watch(at + "more come in", 5.0)
		for where in ["cut", "inspect", "register"]:
			flow.go(where)
			await _watch(at + "taking over: " + where, 3.5)
		flow.go("desk")
		await _watch(at + "back at the desk", 4.0)
		flow.open_office()
		await _watch(at + "the office from the desk", 0.5)
		main.office.close()
		await _watch(at + "and back", 0.6)
		flow.fast = true
		game.staff = []
		game.expansion = 1

func _walkouts() -> void:
	await _day(9)
	flow._force_job({"type": "buy", "count": 1, "method": "cash"})
	await _watch("before a walkout", 1.6)
	flow.give_up(flow.cur)
	await _watch("walkout, parting words", 2.0)
	await _quiet()
	for i in 4:
		flow.dev_command("join:buy")
	flow.dev_command("join:sell:d_crystal")
	await _wait(4.0)
	for t in flow.queue.lines.register.duplicate().slice(1, 3):
		flow.with_ticket(t, flow.give_up.bind(t))
		await _watch("a walkout from the line", 1.0)

## A full line at both counters, and the run between them.
func _line() -> void:
	await _quiet()
	for i in 5:
		flow.dev_command("join:buy")
		await _watch("the line filling", 0.6)
	for what in ["sell:d_crystal", "appraise:r_filled", "sell:s_glass"]:
		flow.dev_command("join:" + what)
		await _watch("the line filling", 0.6)
	await _watch("a full line at the register", 3.0)
	flow.fast = false
	flow.queue.next_in = 9999.0
	flow.go("inspect")
	await _watch("running to inspection", 3.5)
	await _watch("a full line at inspection", 2.0)
	flow.go("register")
	await _watch("running back", 3.5)
	_press(flow.dialog, "Fetch")
	await _until(func(): return flow.stage == "register", "boxes with a line")
	await _watch("ringing up with a line", 2.5)
	flow.fast = true

# ---------------------------------------------------------------- helpers

func _day(day: int) -> void:
	game.reset()
	game.sound = false
	game.day = day
	flow.start_day()
	flow.open_door()
	await _frames(2)

## An open shop with nobody in it and nothing more due.
func _quiet() -> void:
	await _day(9)
	flow.queue.reset()
	flow.main.shop.clear_customers()
	flow._stand_at("register")
	flow.stage = "idle"
	flow.jobs = []
	flow.job_index = -1

func _frames(n: int) -> void:
	for i in n:
		await process_frame

func _wait(seconds: float) -> void:
	var stop := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < stop:
		await process_frame

## Lets the game run, looking at the bubbles every frame or so.
func _watch(moment: String, seconds: float) -> void:
	_moment = moment
	await _frames(SETTLE)
	# process_frame comes after people have taken their steps but before anything has been laid out for them;
	# a timer runs out at the end of the frame, when the screen is as it will be drawn.
	await create_timer(0.0).timeout
	var stop := Time.get_ticks_msec() + int(seconds * 1000.0)
	while true:
		_look()
		if Time.get_ticks_msec() >= stop:
			return
		await create_timer(0.03).timeout

func _until(done: Callable, moment: String) -> void:
	var stop := Time.get_ticks_msec() + 8000
	while not done.call() and Time.get_ticks_msec() < stop:
		await _watch(moment, 0.0)
	if not done.call():
		print("  stuck: ", _size, " ", moment, " ", flow.stage)

func _key(code: Key) -> void:
	var key := InputEventKey.new()
	key.keycode = code
	key.unicode = code if code >= KEY_0 and code <= KEY_9 else 0
	key.pressed = true
	root.push_input(key, true)
	var up := key.duplicate()
	up.pressed = false
	root.push_input(up, true)

func _press(under: Node, words: String) -> bool:
	for child in under.get_children():
		if child is Button and child.is_visible_in_tree() and child.text.begins_with(words) and not child.disabled:
			child.pressed.emit()
			return true
		if _press(child, words):
			return true
	return false

# ---------------------------------------------------------------- looking

## Every bubble now on screen against everything live below it.
func _look() -> void:
	var covering: bool = flow.register.visible and (flow.register.cash.is_open() or flow.register.reader.is_open())
	var bubbles := []    # [bubble, "under"|"drawer"|"over"]
	# The bubbles in `under` are hidden behind anything that takes the whole screen.
	if flow.jeweler.is_open():
		return    # the bench takes the whole screen, over the shouting too
	if not covering and not main.inspect.is_open() and not main.office.is_open() and not main.cutting.is_open():
		bubbles.append([flow.dialog.bubble, "under"])
	bubbles.append([flow.aside, "over"])
	for c in main.over.get_children():
		if c.is_in_group("shouts") and not c.is_queued_for_deletion():
			bubbles.append([c, "over"])
	if covering and flow.register.cash.is_open():
		bubbles.append([flow.register.cash.bubble, "drawer"])
	var things: Array = []
	for pair in bubbles:
		var bubble: Control = pair[0]
		if not bubble.is_visible_in_tree() or bubble.rect().size.x < 2.0:
			continue
		if things.is_empty():
			things = _clickables()
		_looked += 1
		var shapes := [bubble.rect()]
		if bubble._tail.visible:
			# The tail: a few points from its root to its tip.
			var from: Vector2 = bubble.global_position + bubble._from
			for k in [0.35, 0.7, 1.0]:
				shapes.append(Rect2(from.lerp(bubble.tail_tip(), k) - Vector2.ONE, Vector2.ONE * 2.0))
		elif bubble.name_label.text != "" or pair[1] == "drawer":
			var key := "%s | %s | %s" % [_size, _moment, _why_no_tail(bubble)]
			_no_tail[key] = _no_tail.get(key, 0) + 1
		var screen := Rect2(Vector2.ZERO, main.screen_size())
		if not screen.grow(0.5).encloses(bubble.rect()):
			_over("off the screen", str(bubble.rect()))
		for thing in things:
			if pair[1] == "drawer" and thing.layer != "drawer" and thing.layer != "page":
				continue
			for i in shapes.size():
				if _hits(shapes[i], thing.shape):
					_over(("%s" if i == 0 else "tail on %s") % thing.name, "%s \"%s\" at %s over %s%s" % [bubble.name,
						bubble.line_label.text.left(28), bubble.rect(), thing.shape, " (no free room)" if bubble.crowded else ""])
					break

func _why_no_tail(bubble: Control) -> String:
	var points: Array = bubble._speaker.call() if bubble._speaker.is_valid() else []
	if points.is_empty():
		return "speaker not in view"
	var mouth: Vector2 = points[1]
	if not Rect2(Vector2.ZERO, main.screen_size()).has_point(mouth):
		return "speaker off the screen"
	if bubble.rect().grow(10.0).has_point(mouth):
		return "bubble against the speaker's mouth"
	return "no room for a tail between them"

func _over(thing: String, example: String) -> void:
	var key := "%s | %s | %s" % [_size, _moment, thing]
	if not _found.has(key):
		_found[key] = [0, example]
		print("  over  ", key, "  ", example)
	_found[key][0] += 1

## A Rect2, or a circle as Vector3(x, y, radius). Touching by a pixel is not covering.
func _hits(rect: Rect2, shape) -> bool:
	if shape is Rect2:
		return rect.grow(-1.0).intersects(shape)
	var centre := Vector2(shape.x, shape.y)
	return centre.clamp(rect.position, rect.end).distance_to(centre) < shape.z - 1.0

## Everything that would answer a click, a tap or a drag right now: [{name, shape, layer}].
func _clickables() -> Array:
	var out := []
	var covering: bool = flow.register.visible and (flow.register.cash.is_open() or flow.register.reader.is_open())
	_buttons(main, out, covering)
	for c in root.get_tree().get_nodes_in_group("fullscreen_slot"):
		if c.is_visible_in_tree() and c.size.x > 1.0:
			out.append({"name": "full screen button", "shape": c.get_global_rect(), "layer": "page"})
	if flow.barter.is_open():
		out.append({"name": "haggle slider", "shape": flow.barter.slider.get_global_rect(), "layer": "over"})
	_shop_targets(out, covering)
	_till(out)
	return out

func _buttons(node: Node, out: Array, covering: bool) -> void:
	if node is CanvasItem and not node.visible:
		return
	if node is CanvasLayer and not node.visible:
		return
	# Under an open drawer or card reader nothing can be pressed.
	if covering and node == main.under:
		return
	if node is BaseButton and node.size.x > 1.0:
		var r: Rect2 = node.get_global_rect()
		var drawer: bool = flow.register.cash.is_ancestor_of(node)
		var parent := node.get_parent()
		while parent != null and parent != main:
			if parent is ScrollContainer:
				r = r.intersection((parent as Control).get_global_rect())
			parent = parent.get_parent()
		if r.size.x > 1.0 and r.size.y > 1.0:
			var words: String = node.text if node is Button else ""
			out.append({"name": "button '%s'" % words, "shape": r, "layer": "drawer" if drawer else "ui"})
	for child in node.get_children():
		_buttons(child, out, covering)

func _shop_targets(out: Array, covering: bool) -> void:
	if covering or flow.mode != "job" or flow.stage == "verdict" or flow.stage == "cutting" \
			or main.inspect.is_open() or main.office.is_open() or main.cutting.is_open() or flow.barter.is_open() \
			or flow.jeweler.is_open() or flow.result_card.visible or flow.verdict_card.visible or flow.desk_card.visible \
			or flow.title_card.visible or flow.intro_card.visible or flow.summary_card.visible:
		return
	var at: String = flow.queue.station
	var thumb := 1.4 if Touch.on() else 1.0
	for t in main.shop.click_targets():
		var live := false
		var t_id: String = t.id
		match t.what:
			"customer":    # tapping them runs you to their counter (flow.go), if you are not there
				var who: Dictionary = flow.queue.find(int(t_id))
				live = not who.is_empty() and not (who.station == at and flow.queue.is_head(who))
			"item":
				live = at in ["inspect", "cut"] or (at == "register" and flow.stage == "greet" and flow.job.get("type") == "buy")
			"register":
				live = at != "register" or flow.stage == "checkout"
			"inspect":
				live = at != "inspect"
			"stone":
				live = at != "inspect" or flow.stage == "stone"
			"desk":        # the cutting table
				live = at != "cut" or (flow.stage == "greet" and flow.job.get("type") == "cut")
			"bench":       # tapping it runs you to the jeweler's bench, or opens it
				live = flow.bench_tap()
			"manager", "computer":
				live = true
			"staff":       # tapping them runs you to where they work
				live = at != {"cashier": "register", "appraiser": "inspect", "cutter": "cut"}[t_id]
		if live:
			out.append({"name": t.what, "shape": Vector3(t.at.x, t.at.y, t.radius * thumb), "layer": "shop"})

## The boxes, the scanner they are slid to, and the money in the drawer.
func _till(out: Array) -> void:
	if not flow.register.visible:
		return
	if flow.register.step == "ring" and flow.queue.station == "register" and flow.here():
		for i in flow.register.lines.size():
			var p: Vector2 = main.checkout.box_screen_position(i)
			if p.x > -1000.0:
				out.append({"name": "box", "shape": Vector3(p.x, p.y, main.checkout._pick), "layer": "shop"})
		var s: Vector2 = main.checkout.scanner_screen_position()
		out.append({"name": "scanner", "shape": Vector3(s.x, s.y, 40.0), "layer": "shop"})
	var cash: Control = flow.register.cash
	if not cash.is_open():
		return
	var money = cash.offered_rect()
	if money != null:    # while they hold it out, a tap on it is all the drawer answers to
		out.append({"name": "their money", "shape": money, "layer": "drawer"})
		return
	out.append({"name": "drawer mat", "shape": (cash.mat as Control).get_global_rect(), "layer": "drawer"})
	if cash.tower_rect() != null:
		out.append({"name": "tower of money", "shape": cash.tower_rect(), "layer": "drawer"})
	for v in cash.compartments:
		out.append({"name": "drawer %s" % CashMoney.tag(v), "shape": (cash.compartments[v] as Control).get_global_rect(), "layer": "drawer"})
	for v in cash.compartments:
		var piece = cash.piece_rect(v)
		if piece != null:
			out.append({"name": "counted money", "shape": piece, "layer": "drawer"})
