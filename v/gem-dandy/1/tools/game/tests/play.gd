extends SceneTree
## The automatic play-through:  node gem-dandy/tools/godot.mjs test
## Plays the five lessons and a normal day through the screens' own buttons and functions, checks the
## money and stars for right and wrong calls, the register, buying and selling, the handbook's memory,
## and that nothing hangs off a 430x850 or 1280x720 screen. Never touches the real save.

const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")

var game: Node
var main: Node
var flow: Node
var _passed := 0
var _failed := 0

func _initialize() -> void:
	_run()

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
	if flow == null or main.shop == null or main.inspect == null or main.handbook == null:
		print("  FAIL  the game did not load (see the script errors above)")
		quit(1)
		return
	flow.fast = true
	flow.rng.seed = 20261228

	await _title()
	await _day_one()
	await _day_two()
	await _day_three()
	await _lessons_four_and_five()
	await _normal_day()
	await _broke()
	await _arrows()
	await _every_case()
	await _handbook_memory()
	await _layouts()
	await _dev_commands()
	await _real_walk_in()

	print("play: %d passed, %d failed" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)

# ---------------------------------------------------------------- helpers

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

## Presses the visible button whose words start like this.
func _press(under: Node, words: String) -> bool:
	for child in under.get_children():
		if child is Button and child.is_visible_in_tree() and child.text.begins_with(words) and not child.disabled:
			child.pressed.emit()
			return true
		if _press(child, words):
			return true
	return false

## Plays correctly until the summary.
func _finish_day() -> bool:
	for i in 400:
		if flow.mode == "summary":
			return true
		flow.skip()
		if i % 5 == 0:
			await process_frame
	print("  stuck at ", flow.state())
	return false

func _start_next_day() -> void:
	flow.next_day()
	flow.open_door()
	await _frames(2)

# ---------------------------------------------------------------- the game

func _title() -> void:
	print("title")
	await _frames(3)
	_check("starts on the title", flow.mode == "title" and flow.title_card.visible)
	_check("a new player gets one big open button", _press(flow.title_card, "Open the shop"))
	_check("day 1 opens with its card", flow.mode == "intro" and game.day == 1 and game.money == game.START_MONEY)
	_check("the door button opens the day", _press(flow.intro_card, "Open the door"))
	await _frames(3)

func _day_one() -> void:
	print("day 1: the register")
	_check("a buyer is at the counter", flow.stage == "greet" and flow.job.type == "buy", str(flow.state()))
	_check("a pointer says what to press", flow.pointer.text != "")
	var before: int = game.money
	var wrong_id: String = flow.stock.filter(func(s): return not flow.job.remaining.has(s.id))[0].id
	flow.fetch_item(wrong_id)
	_check("the wrong piece is turned down", flow.stage == "greet")
	flow.main.shop.item_clicked.emit(flow.job.items[0].id)
	_check("tapping the piece fetches it", flow.stage == "checkout")
	flow.main.shop.register_clicked.emit()
	var till: Control = flow.register
	_check("tapping the register opens it", flow.stage == "register" and till.step == "ring")
	till.ring_up(0)
	_check("one piece goes straight to payment", till.step == "pay" and till.total == flow.job.items[0].price)
	till.take_payment()
	_check("cash leads to change", till.step == "change" and till.change_due() > 0)
	_check("short change is refused", till.give_change() == "short" and till.step == "change")
	till.add_change(50)
	till.add_change(50)
	_check("on day 1 too much change is just recounted", till.give_change() == "over" and till.step == "change"
		and game.money == before)
	till.clear_change()
	for i in 30:
		if till.in_hand() == till.change_due():
			break
		till.auto_step()
	var price: int = flow.job.items[0].price
	_check("right change finishes the sale", till.give_change() == "right" and flow.stage == "done")
	_check("the sale is in the till", game.money == before + price, "%d -> %d" % [before, game.money])
	_check("the sold piece leaves the stock", flow.stock.filter(func(s): return s.id == flow.job.items[0].id).is_empty())
	_press(flow.dialog, "Bye")
	await _frames(2)
	# Second buyer: two pieces and a card.
	before = game.money
	_press(flow.dialog, "Fetch")
	_press(flow.dialog, "Ring it up")
	till.ring_up(0)
	till.ring_up(1)
	_check("two pieces ask for the total", till.step == "total")
	var sum: int = till.price_sum()
	_check("a wrong total is caught", not till.pick_total(sum + 999) and till.step == "total")
	till.pick_total(sum)
	till.take_payment()
	_check("a card needs no change", till.step == "done")
	till.finish_sale()
	_check("card money arrives", game.money == before + sum)
	_check("day 1 can be finished", await _finish_day())
	_check("the summary shows, and day 2 is next", flow.summary_card.visible and game.day == 2)
	var money: int = game.money
	_check("an upgrade can be bought", flow.buy_upgrade("plants") and "plants" in game.upgrades and game.money == money - 150)
	_check("but only once", not flow.buy_upgrade("plants"))
	_check("and not without the money", not flow.buy_upgrade("chandelier") or money - 150 >= 900)

func _day_two() -> void:
	print("day 2: the loupe")
	await _start_next_day()
	_check("an appraisal walks in", flow.job.type == "appraise" and flow.job.case == "d_garnet")
	_press(flow.dialog, "Let me look")
	_check("the stone is on the counter", flow.stage == "stone")
	flow.main.shop.stone_clicked.emit()
	_check("the loupe opens", flow.stage == "loupe" and main.inspect.is_open())
	await _frames(3)
	_check("the lesson rings something inside the stone",
		flow.pointer.text.contains("Drag") and flow.pointer._target != null, flow.pointer.text)
	main.inspect.look_at_feature("garnet")
	await _frames(2)
	_check("then sends you to the handbook", flow.pointer.text.contains("Handbook") and flow.pointer._target != null,
		flow.pointer.text)
	main.handbook.open("diamond")
	await _frames(3)
	main.handbook.close()
	await _frames(2)
	_check("then to make the call", flow.pointer.text.contains("Make the call") and flow.pointer._target != null,
		flow.pointer.text)
	main.inspect.close()
	await _frames(2)
	_check("closing the loupe keeps the job", flow.stage == "stone" and flow.dialog.visible)
	flow.open_loupe()
	main.inspect.verdict_requested.emit()
	_check("the verdict form opens", flow.stage == "verdict" and flow.verdict_card.visible)
	flow.back_to_stone()
	flow.open_verdict()
	_check("day 2 offers only two answers", flow.answers_today() == ["dia_natural", "dia_lab"])
	var money: int = game.money
	var rep: int = game.reputation
	_check("the right answer is a button", _press(flow.verdict_card, Gems.kind_name("dia_natural")))
	_check("a right call pays the fee", game.money == money + Days.FEE, "%d -> %d" % [money, game.money])
	_check("and earns stars", game.reputation == rep + Days.STARS_RIGHT)
	_check("the result names the sign", flow.result.lines.any(func(l): return l.text.contains("Coloured crystal")))
	_check("carry on moves to the next customer", _press(flow.result_card, "Carry on") and flow.job_index == 1)
	_check("day 2 can be finished", await _finish_day())

func _day_three() -> void:
	print("day 3: fakes and sellers")
	await _start_next_day()
	_check("moissanite comes first", flow.job.case == "d_moiss")
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	var money: int = game.money
	var rep: int = game.reputation
	flow.give_verdict("dia_natural")
	_check("a wrong appraisal costs money", game.money == money - Days.SORRY, "%d -> %d" % [money, game.money])
	_check("and stars", game.reputation == rep + Days.STARS_WRONG)
	_check("and says which sign showed it", flow.result.head == "Not quite"
		and flow.result.lines.any(func(l): return l.text.contains("Doubled edges") and l.text.length() > 30))
	flow.carry_on()
	_check("a seller with a glass stone", flow.job.type == "sell" and flow.job.case == "d_glass")
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	money = game.money
	rep = game.reputation
	flow.give_verdict("dia_natural")
	var offer: int = flow.job.offer
	_check("the offer follows your call", flow.stage == "offer" and offer == Days.offer_for("dia_natural", 0.2) and offer > 0)
	_check("offer button", _press(flow.dialog, "Offer"))
	var real := Gems.value("glass", 0.2)
	_check("buying a fake at a natural price loses money", game.money == money - offer + real and game.money < money,
		"%d -> %d" % [money, game.money])
	_check("the loss is said out loud", flow.result.lines.any(func(l): return l.text.begins_with("You lost")))
	_check("and costs stars", game.reputation == rep + Days.STARS_WRONG)
	flow.carry_on()
	_check("a seller with a real diamond", flow.job.case == "d_crystal")
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	money = game.money
	flow.give_verdict("dia_natural")
	offer = flow.job.offer
	flow.accept_offer()
	_check("buying a real stone right makes money", game.money == money - offer + Gems.value("dia_natural", 0.1)
		and game.money > money)
	_check("day 3 can be finished", await _finish_day())
	_check("the summary remembers the mistakes", flow.day_log.filter(func(e): return e.good < 0).size() == 2)

func _lessons_four_and_five() -> void:
	for day in [4, 5]:
		print("day %d" % day)
		await _start_next_day()
		var wrong: int = game.stats.wrong
		var cases: Array = flow.jobs.filter(func(j): return j.has("case")).map(func(j): return j["case"])
		_check("day %d can be finished" % day, await _finish_day())
		_check("day %d: every right call counts as right" % day, game.stats.wrong == wrong,
			str(flow.day_log.map(func(e): return e.text)))
		_check("day %d teaches its stones" % day, cases.size() >= 3)
	_check("the lessons are over", game.day == 6 and not Days.TUTORIAL.has(game.day))

func _normal_day() -> void:
	print("day 6: a normal day")
	await _start_next_day()
	var types: Array = flow.jobs.map(func(j): return j.type)
	_check("buyers, sellers and appraisals all come", types.has("buy") and types.has("sell") and types.has("appraise"),
		str(types))
	_check("no pointers on normal days", flow.pointer.text == "")
	var sales: int = game.stats.sales
	var right: int = game.stats.right
	_check("a normal day can be finished", await _finish_day())
	_check("something sold and something was called", game.stats.sales > sales and game.stats.right > right)
	game.upgrades = ["goldsign", "awning", "sidecases", "rug", "chandelier"]
	await _start_next_day()
	_check("upgrades bring more customers and more stock", flow.jobs.size() == 6 and flow.stock.size() == 12)
	_check("and higher fees", flow.fee() == Days.GRAND_FEE)
	_check("a grown shop's day can be finished", await _finish_day())
	game.upgrades = []
	flow.show_title()
	_check("continue reopens the same day", _press(flow.title_card, "Continue") and flow.mode == "intro" and game.day == 8)
	flow.show_title()
	flow.ask_new_game()
	_check("a new shop is asked twice", flow.mode == "title" and game.day == 8)
	flow.continue_game()

func _broke() -> void:
	print("an empty till")
	flow.open_door()
	game.money = 0
	flow._force_job({"type": "sell", "case": "s_silk", "carats": 0.3})
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict("sap_natural")
	_check("the offer is out of reach", flow.stage == "offer" and not _press(flow.dialog, "Offer"))
	flow.accept_offer()
	_check("so nothing is bought", flow.stage == "offer" and game.money == 0)
	flow.refuse_offer()
	_check("saying no still moves on", flow.stage == "result")
	flow._force_job({"type": "appraise", "case": "r_snow", "carats": 1.0})
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict("ruby_heated")
	_check("appraising earns again", game.money == flow.fee())
	flow.carry_on()
	_check("the day still finishes", await _finish_day())

## Arrows over the pieces in the case: only ever for the order being fetched.
func _no_arrows() -> bool:
	var goods = main.shop.get("goods")
	var lit: bool = goods != null and goods.get("_marks") != null and not goods.get("_marks").is_empty()
	return flow.highlighted.is_empty() and not lit

func _order_two() -> bool:
	flow.dev_command("customer:buy")
	if flow.stage == "walking":
		flow.skip()
	return flow.highlighted.size() == 2

func _arrows() -> void:
	print("order arrows")
	await _start_next_day()
	_check("a buyer's pieces get arrows", _order_two() and not _no_arrows())
	flow.fetch_item(flow.job.items[0].id)
	_check("a fetched piece loses its arrow", flow.highlighted == [flow.job.items[1].id])
	flow.dev_command("customer:appraise:d_garnet")
	_check("no arrows when the order is replaced", _no_arrows(), str(flow.highlighted))
	_order_two()
	flow.dev_command("loupe:d_garnet")
	_check("none in the loupe", _no_arrows())
	_order_two()
	flow.dev_command("day:9")
	_check("none on a new day", _no_arrows())
	flow.open_door()
	_order_two()
	flow.show_title()
	_check("none on the title", _no_arrows())
	flow.continue_game()
	flow.open_door()
	_order_two()
	flow.end_day()
	_check("none after closing up", _no_arrows())
	await _start_next_day()
	_order_two()
	flow.skip()
	_check("none once everything is fetched", flow.stage == "checkout" and _no_arrows())
	flow.dev_command("customer:sell:s_glass")
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict("glass")
	flow.refuse_offer()
	_check("none after a refusal", _no_arrows())
	flow.carry_on()
	_check("the day still finishes", await _finish_day())

func _every_case() -> void:
	print("every stone")
	await _start_next_day()
	var bad := []
	for case_id in Gems.CASES:
		flow._force_job({"type": "appraise", "case": case_id, "carats": 1.0})
		flow.accept_look()
		flow.open_loupe()
		flow.open_verdict()
		var ok: bool = flow.give_verdict(Gems.CASES[case_id].answer)
		if not ok or flow.result.head != "Right call!" or flow.sign_of(flow.job.stone)[0] == "No tell-tale sign":
			bad.append(case_id)
		await process_frame
	_check("all %d cases can be called right, each with its sign" % Gems.CASES.size(), bad.is_empty(), str(bad))
	var money: int = game.money
	flow._force_job({"type": "appraise", "case": "r_silk", "carats": 1.0})
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	var rep: int = game.reputation
	flow.give_verdict("lab")
	_check("an unneeded laboratory costs its fee and earns no stars",
		game.money == money + flow.fee() - Days.LAB_FEE and game.reputation == rep,
		"money %d -> %d, stars %d -> %d, %s" % [money, game.money, rep, game.reputation, flow.state()])

func _handbook_memory() -> void:
	print("handbook")
	var book: Control = main.handbook
	book.open("ruby")
	await _frames(20)
	book.set_scroll_position(140)
	await _frames(5)
	var at: int = book.scroll_position()
	book.close()
	await _frames(3)
	book.open()
	await _frames(20)
	_check("reopens on the same tab", game.handbook_tab == "ruby" and book.is_open(), game.handbook_tab)
	_check("reopens at the same place", at > 0 and absi(book.scroll_position() - at) <= 1,
		"%d then %d" % [at, book.scroll_position()])
	book.close()
	await _frames(3)

# ---------------------------------------------------------------- layout

func _off_screen(node: Node, screen: Rect2, clip: Rect2, found: Array) -> void:
	if node is CanvasItem and not node.visible:
		return
	if node is Button or node is PanelContainer:
		var r: Rect2 = node.get_global_rect()
		if clip.size.x > 0.0:
			# Inside a scroll box only the sides matter; the box itself is checked.
			if r.position.x < clip.position.x - 2.0 or r.end.x > clip.end.x + 2.0:
				found.append("%s %s outside its scroll box %s" % [_label_of(node), r, clip])
		elif not screen.encloses(r):
			found.append("%s %s" % [_label_of(node), r])
	if node is ScrollContainer:
		clip = node.get_global_rect()
		if not screen.encloses(clip):
			found.append("scroll box %s %s" % [node.get_path(), clip])
	for child in node.get_children():
		_off_screen(child, screen, clip, found)

func _label_of(node: Node) -> String:
	if node is Button and node.text != "":
		return "button '%s'" % node.text
	return str(node.get_path())

func _walk(where: String) -> void:
	await _frames(8)
	var found := []
	_off_screen(main, Rect2(Vector2.ZERO, main.screen_size()).grow(1.5), Rect2(), found)
	_check("on screen: " + where, found.is_empty(), "\n        " + "\n        ".join(PackedStringArray(found.slice(0, 6))))
	if flow.pointer.visible and flow.pointer._target != null:
		var banner: Rect2 = flow.pointer.banner.get_global_rect()
		_check("the pointer's words do not cover the button: " + where, not banner.intersects(flow.pointer._target),
			"%s over %s" % [banner, flow.pointer._target])
	if flow.hud.is_visible_in_tree():
		var bar: float = flow.hud.panel.get_global_rect().end.y
		if bar > 70.0:
			_check("top bar within 70 px: " + where, false, str(bar))
	if flow.dialog.is_visible_in_tree():
		var box: Rect2 = flow.dialog.panel.get_global_rect()
		var area: float = main.under.size.y
		var share: float = 0.36 if main.portrait() else 0.30
		_check("speech box keeps to the bottom: " + where, area - box.position.y <= area * share + 1.0,
			"%.0f of %.0f" % [area - box.position.y, area])
		var words: ScrollContainer = flow.dialog._text_scroll
		var need: float = words.get_child(0).get_combined_minimum_size().y
		_check("all the words show: " + where, words.size.y >= need - 1.0, "%.0f of %.0f" % [words.size.y, need])

func _layouts() -> void:
	for size in [Vector2i(430, 850), Vector2i(1280, 720)]:
		print("layout %dx%d" % [size.x, size.y])
		root.size = size
		await _frames(5)
		var s: Vector2 = main.screen_size()
		_check("the screen is %dx%d" % [size.x, size.y], s.is_equal_approx(Vector2(size)), str(s))
		game.reset()
		game.sound = false
		flow.show_title()
		await _walk("title")
		game.started = true
		flow.show_title()
		flow.ask_new_game()
		await _walk("title with a shop to continue")
		game.day = 1
		game.upgrades = []
		flow.start_day()
		await _walk("day card")
		flow.open_door()
		await _walk("buyer")
		flow.skip()
		flow.skip()
		await _walk("register, ringing up")
		flow.skip()
		flow.skip()
		await _walk("register, change")
		flow.register.give_change()
		await _walk("register, short change")
		flow._force_job({"type": "buy", "count": 2, "method": "cash"})
		flow.skip()
		flow.skip()
		flow.register.ring_up(0)
		flow.register.ring_up(1)
		await _walk("register, total")
		game.day = 3
		flow._force_job({"type": "sell", "case": "d_glass", "carats": 0.2})
		await _walk("seller")
		flow.accept_look()
		await _walk("stone on the counter")
		flow.open_loupe()
		await _walk("loupe")
		main.handbook.open("diamond")
		await _walk("handbook open")
		main.handbook.close()
		flow.open_verdict()
		await _walk("verdict, short list")
		game.day = 9
		flow._force_job({"type": "sell", "case": "s_golden", "carats": 0.3})
		flow.accept_look()
		flow.open_loupe()
		flow.open_verdict()
		await _walk("verdict, everything")
		main.handbook.open("sapphire")
		await _walk("verdict with the handbook")
		main.handbook.close()
		await _frames(3)
		flow.give_verdict("lab")
		await _walk("offer")
		flow.accept_offer()
		await _walk("result")
		main.handbook.open()
		flow.carry_on()
		await _walk("handbook beside a customer")
		main.handbook.close()
		flow.job_index = flow.jobs.size()
		flow.day_log = []
		for i in 6:
			flow.day_log.append({"text": "Sir Pim: you said Natural sapphire, no heat signs. It was Diffusion-treated sapphire. The sign: Colour only on the edges. -$1,200", "good": -1})
		flow.end_day()
		await _walk("day summary")
	root.size = Vector2i(1280, 720)
	await _frames(3)

# ---------------------------------------------------------------- test hooks and the real shop

func _dev_commands() -> void:
	print("dev_command")
	game.reset()
	game.sound = false
	var ok := true
	for command in ["state", "new", "day:6", "skip", "skip", "loupe:e_triplet", "loupe:e_triplet:immersion",
			"handbook:emerald", "close", "view:door", "customer:buy", "skip", "customer:sell:s_glass",
			"customer:appraise:r_filled", "skip", "skip", "verdict:ruby_filled", "close"]:
		var answer = JSON.parse_string(flow.dev_command(command))
		if typeof(answer) != TYPE_DICTIONARY or not answer.has("mode"):
			ok = false
			print("  bad answer to ", command, ": ", answer)
		await process_frame
	_check("every command answers with the state", ok)
	_check("and verdict: reaches the result", flow.stage == "result" and flow.job.case == "r_filled", str(flow.state()))
	for i in 40:
		flow.dev_command("skip")
	_check("skip never gets stuck", flow.mode in ["summary", "intro", "job"])

## With the real walk in and out, not the test's shortcut.
func _real_walk_in() -> void:
	print("walking in and out")
	game.reset()
	game.sound = false
	flow.fast = false
	flow.new_game()
	flow.open_door()
	var start := Time.get_ticks_msec()
	while flow.stage == "walking" and Time.get_ticks_msec() - start < 15000:
		await process_frame
	_check("a customer arrives", flow.stage == "greet", str(flow.state()))
	for i in 20:
		if flow.stage == "done":
			break
		flow.skip()
	flow.carry_on()
	start = Time.get_ticks_msec()
	while flow.stage != "greet" and Time.get_ticks_msec() - start < 15000:
		await process_frame
	_check("leaves, and the next one comes", flow.job_index == 1 and flow.stage == "greet", str(flow.state()))
	flow.show_title()
	await _frames(3)
