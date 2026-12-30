extends SceneTree
## The automatic play-through:  node gem-dandy/tools/godot.mjs test
## Plays the five lessons and a normal day through the screens' own buttons and functions, checks the
## money and stars for right and wrong calls, the register, buying and selling, the handbook's memory,
## and that nothing hangs off a 430x850 or 1280x720 screen. Then the growing shop: stock, levels, the office,
## lessons, cutting your own and customers' stones, hired help, wages and expansions. Never touches the
## real save.

const Pose = preload("res://shop/pose.gd")
const Gems = preload("res://data/gems.gd")
const Rocks = preload("res://data/rocks.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Days = preload("res://flow/days.gd")
const Rating = preload("res://data/rating.gd")
const Business = preload("res://data/business.gd")
const Ledger = preload("res://data/ledger.gd")
const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Barter = preload("res://barter/rules.gd")
const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR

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
	flow.willing_share = 0.0    # an appraisal is only an appraisal, unless a test says "willing"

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
	await _old_save()
	await _stock()
	await _deal_totals()
	await _levels_and_office()
	await _lessons_at_the_desk()
	await _own_rough()
	await _cutting_orders()
	await _abandoned_till()
	await _replay_and_short_till()
	await _staff()
	await _wages_and_expansion()
	await _layouts()
	await _stage_two_layouts()
	await _playtest_findings()
	await _bubbles()
	await _bartering()
	await _jeweling()
	await _two_counters()
	await _switching()
	await _cutting_line()
	await _managers_desk()
	await _interrupted()
	await _breaks()
	await _office_computer()
	await _patience()
	await _customers_pay()
	await _cents()
	await _word_of_mouth()
	await _prospector()
	await _seen_at_work()
	await _dev_commands()
	await _real_walk_in()
	await _real_staff()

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

func _any_button(under: Node) -> bool:
	return under.find_children("*", "Button", true, false).any(func(b): return b.is_visible_in_tree())

## Waits, in real time, for up to eight seconds.
func _until(done: Callable) -> void:
	var stop := Time.get_ticks_msec() + 8000
	while not done.call() and Time.get_ticks_msec() < stop:
		await process_frame

func _key(code: Key) -> void:
	var key := InputEventKey.new()
	key.keycode = code
	key.pressed = true
	root.push_input(key, true)

## Presses the visible button whose words start like this.
func _press(under: Node, words: String) -> bool:
	for child in under.get_children():
		if child is Button and child.is_visible_in_tree() and child.text.begins_with(words) and not child.disabled:
			child.pressed.emit()
			return true
		if _press(child, words):
			return true
	return false

func _has_button(under: Node, words: String) -> bool:
	return under.find_children("*", "Button", true, false).any(func(b):
		return b.is_visible_in_tree() and b.text.begins_with(words))

## Balance follow-ups: nothing earned twice, the supplier's tray, a till too thin for wages.
func _replay_and_short_till() -> void:
	print("replays and a short till")
	await _fresh_day(9)
	var money: int = game.money
	var places: int = game.stock.size()
	var xp: int = game.xp
	_buy(1)
	_sell_to_them()
	flow.toggle_sound()
	flow.toggle_sound()
	_check("a save in the middle of a day keeps the morning's shop", flow.last_saved.money == money
		and flow.last_saved.stock.size() == places and flow.last_saved.xp == xp, str(flow.last_saved.get("money")))
	_check("and the day goes on as it was", game.money > money and game.stock.size() == places - 1 and game.xp > xp)
	game.rough_today = Business.ROUGH_PER_DAY
	flow.end_day()
	_check("closing saves the day's takings", flow.last_saved.money == game.money and flow.last_saved.stock.size() == places - 1)
	_check("and a new day has a fresh tray of rough", game.rough_today == 0)
	await _fresh_day(9)
	var rng := RandomNumberGenerator.new()
	rng.seed = 3
	for role in Business.ROLE_ORDER:
		flow.dev_command("hire:" + role)
	game.money = 10 * D
	game.day = 14
	flow.start_day()
	_check("the day card warns that payday is tonight", _has_text(flow.intro_card, "Payday is tonight")
		and _has_text(flow.intro_card, "stays owed"))
	flow.open_door()
	var held: int = game.money
	flow.end_day()
	_check("a short till says so, and the wages stay owed", held < Ledger.FLOAT and game.money == held and flow.day_short > 0
		and game.books.back == flow.day_short and _has_text(flow.summary_card, "came up"), "%d short %d %s %s" % [game.money, flow.day_short, game.books, flow.day_news])
	var dearest := 0
	for i in 200:
		var case_id: String = Days.random_case(rng)
		var carats := Days.carats_for(case_id, 100000 * D, rng)
		var claim := Days.claim_of(Gems.CASES[case_id].species)
		dearest = maxi(dearest, int(Gems.value(claim, carats) * Days.BUY_AT))
	_check("stones people bring stay under the cap, however rich the till", dearest <= 600 * D, str(dearest))

func _has_text(under: Node, words: String) -> bool:
	for child in under.get_children():
		if child is Label and child.is_visible_in_tree() and child.text.contains(words):
			return true
		if _has_text(child, words):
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

## The counters filled up, as the office's "Restock all" would.
func _restock() -> void:
	flow._fill_stock(flow.capacity())

func _start_next_day() -> void:
	flow.next_day()
	_restock()
	flow.open_door()
	await _frames(2)

# ---------------------------------------------------------------- the game

func _title() -> void:
	print("title")
	await _frames(3)
	_check("starts on the title", flow.mode == "title" and flow.title_card.visible)
	_check("a new player gets one big open button", _press(flow.title_card, "Open the shop"))
	await _frames(3)
	_check("Grandma has something to say first", main.story.is_open() and main.story.line() != "")
	for i in 3:
		_check("she goes on", _press(main.story, "Next"))
		await _frames(2)
	_check("and is thanked", _press(main.story, "Thanks, Grandma!") and not main.story.is_open())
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
	var checkout: Node = main.checkout
	_check("its box is at the till, and the piece is off the counter", checkout.is_active()
		and not main.shop.goods.items.has(flow.job.items[0].id))
	await _frames(20)
	var box: Vector2 = checkout.box_screen_position(0)
	_check("the first lesson shows the slide", flow.pointer.text.contains("scanner") and flow.pointer._target != null
		and (flow.pointer._to != null or box.x <= -1000.0), flow.pointer.text)
	_check("no button rings anything up", not _any_button(till.panel) and not _any_button(flow.dialog),
		flow.dialog.words())
	checkout.scan_next(true)
	_check("a box across the scanner rings it up", till.rung[0])
	_check("one piece goes straight to payment", till.step == "pay" and till.total == flow.job.items[0].price)
	await _until(func(): return till.step == "take")
	_check("the drawer opens by itself, their money in their hand", till.cash.is_open() and till.cash.offering()
		and till.cash.hand_button.disabled and not _any_button(till.panel), till.step)
	await _frames(20)
	_check("and the lesson says to take it", flow.pointer.text.contains("Take their money")
		and flow.pointer._target != null, flow.pointer.text)
	await _tap(till.cash.offered_rect().get_center())
	_check("cash leads to change", till.step == "change" and till.change_due() > 0, till.step)
	_check("the drawer opens and the till says what change is due", till.cash.is_open() and not till.panel.visible
		and till.cash.due_label.text == Ui.money(till.change_due()) and till.cash.counter_label.text == "$0",
		till.cash.due_label.text)
	_check("short change is refused", till.give_change() == "short" and till.step == "change")
	till.add_change(50 * D)
	till.add_change(50 * D)
	_check("on day 1 too much change is just recounted", till.give_change() == "over" and till.step == "change"
		and game.money == before)
	_check("and it counts what is on the counter", till.cash.counter_label.text == "$100")
	till.clear_change()
	for i in 30:
		if till.in_hand() == till.change_due():
			break
		till.auto_step()
	var price: int = flow.job.items[0].price
	_check("right change finishes the sale", till.give_change() == "right" and flow.stage == "done")
	_check("and the boxes go", not checkout.is_active())
	_check("the sale is in the till", game.money == before + price, "%d -> %d" % [before, game.money])
	_check("the sold piece leaves the stock", flow.stock.filter(func(s): return s.id == flow.job.items[0].id).is_empty())
	_press(flow.dialog, "Bye")
	await _frames(2)
	# Second buyer: two pieces and a card.
	before = game.money
	_press(flow.dialog, "Fetch")
	flow.open_register()
	await _frames(20)
	for i in 2:
		_key(KEY_SPACE)
		for frame in 600:
			if till.rung[i]:
				break
			await process_frame
	var sum: int = till.price_sum()
	_check("two pieces go straight to the card, scanned without dragging", till.step == "pay" and till.total == sum
		and till.reader.is_open() and not till.cash.is_open(), "%s %s" % [till.step, till.rung])
	for i in 20:
		if flow.stage == "done":
			break
		till.auto_step()
	_check("the card reader takes it from there", flow.stage == "done" and not till.reader.is_open())
	_check("card money arrives", game.money == before + sum, "%d -> %d" % [before, game.money])
	_check("day 1 can be finished", await _finish_day())
	_check("the summary shows, and day 2 is next", flow.summary_card.visible and game.day == 2)
	var money: int = game.money
	_check("an upgrade can be bought", flow.buy_upgrade("plants") and "plants" in game.upgrades and game.money == money - 150 * D)
	_check("but only once", not flow.buy_upgrade("plants"))
	_check("and not without the money", not flow.buy_upgrade("chandelier") or money - 150 * D >= 900 * D)

func _day_two() -> void:
	print("day 2: the loupe")
	await _start_next_day()
	await _frames(2)
	_check("a buyer joins the till while a stone waits to be looked at", flow.queue.lines.register.size() == 1
		and flow.queue.lines.inspect.size() == 1 and flow.stage == "greet" and flow.job.type == "buy", str(flow.state()))
	_check("the tutorial points across to the inspection counter", flow.pointer.text.contains("Inspect")
		and flow.pointer._target != null, flow.pointer.text)
	_check("its button says who is waiting", _press(flow.bar, "Inspect (1)") and flow.queue.station == "inspect",
		str(flow.state()))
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
	var rep: float = game.reputation
	_check("the right answer is a button", _press(flow.verdict_card, Gems.kind_name("dia_natural")))
	_check("a right call pays the fee", game.money == money + Days.FEE, "%d -> %d" % [money, game.money])
	_check("and earns stars", game.reputation > rep)
	_check("the result names the sign", flow.result.lines.any(func(l): return l.text.contains("Colored crystal")))
	_check("carry on sends them home", _press(flow.result_card, "Carry on") and flow.queue.lines.inspect.is_empty()
		and flow.stage == "idle", str(flow.state()))
	await _frames(2)
	_check("then points back to the till", flow.pointer.text.contains("Register"), flow.pointer.text)
	_check("where the buyer is", _press(flow.bar, "Register (1)") and flow.stage == "greet" and flow.job.type == "buy"
		and flow.dialog.visible, str(flow.state()))
	_check("day 2 can be finished", await _finish_day())

func _day_three() -> void:
	print("day 3: fakes and sellers")
	await _start_next_day()
	flow.go("inspect")
	_check("moissanite comes first", flow.job.case == "d_moiss")
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	var money: int = game.money
	var rep: float = game.reputation
	flow.give_verdict("dia_natural")
	_check("a wrong appraisal costs money", game.money == money - Days.SORRY, "%d -> %d" % [money, game.money])
	_check("and stars", game.reputation < rep, "%.1f -> %.1f" % [rep, game.reputation])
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
	var h: RefCounted = flow.barter.haggle
	_check("the haggle opens on your call", flow.stage == "haggle" and flow.barter.is_open()
		and h.resale == Gems.value("dia_natural", 0.2) and not flow.dialog.visible, str(flow.state()))
	_check("and nothing has moved yet, so nothing gives the answer away", game.money == money and game.reputation == rep
		and not flow.news.visible)
	await _frames(3)
	_check("the lesson says how to haggle", flow.pointer.text.contains("Offer"), flow.pointer.text)
	_check("without covering the card", not flow.pointer.banner.get_global_rect().intersects(
		flow.barter.panel.get_global_rect()), "%s over %s" % [flow.pointer.banner.get_global_rect(),
		flow.barter.panel.get_global_rect()])
	flow.barter.set_offer(h.lowest_for(4))
	flow.barter.send()
	if not h.over:
		flow.barter.take_theirs()
	var price: int = h.paid
	_check("shake on it", _press(flow.barter, "Shake on it") and flow.stage == "result" and not flow.barter.is_open())
	var real := Gems.value("glass", 0.2)
	_check("buying costs the price and the stone goes in the safe", price > 0 and game.money == money - price
		and game.safe.size() == 1 and game.safe[0].truth == "glass" and game.safe[0].paid == price,
		"%d -> %d %s" % [money, game.money, game.safe])
	_check("a fake bought dear is said to be worth less", _has_line_with("less than you paid"))
	_check("the call and the haggle both count in their visit", is_equal_approx(flow.result.score,
		Rating.satisfaction(Rating.service(0.0, 0.0, Rating.WRONG + Rating.HAGGLE * h.stars))) and game.reputation < rep,
		"%.1f -> %.1f, %.1f, %d" % [rep, game.reputation, flow.result.score, h.stars])
	_check("it can be sold loose from the result card, for what it really is",
		_press(flow.result_card, "Sell it loose") and game.safe.is_empty() and game.money == money - price + real
		and game.money < money and _has_line_with("you lost"), "%d -> %d" % [money, game.money])
	flow.carry_on()
	_check("a seller with a real diamond", flow.job.case == "d_crystal")
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	money = game.money
	flow.give_verdict("dia_natural")
	_haggle_out()
	price = flow.job.get("offer", 0)
	_check("a real stone bought right is worth more than it cost", price > 0 and game.money == money - price
		and game.safe.size() == 1 and Gems.value("dia_natural", 0.1) > price,
		"%d -> %d, paid %d" % [money, game.money, price])
	_check("day 3 can be finished", await _finish_day())
	_check("the summary remembers the mistakes", flow.day_log.filter(func(e):
		return e.good < 0 and not e.text.begins_with("You sold")).size() == 2)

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
	_check("upgrades bring more customers and more places for stock",
		flow.jobs.size() == Days.day_count(game.upgrades, 1, flow.day_rep) and flow.capacity() == 12 and flow.stock.size() == 12,
		"%d at %.1f" % [flow.jobs.size(), flow.day_rep])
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
	_check("with an empty till there is no haggle, only no thank you", flow.stage == "offer" and not flow.barter.is_open()
		and flow.dialog.buttons.size() == 1 and _has_button(flow.dialog, "No, thank you"), str(flow.state()))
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
	var rep: float = game.reputation
	flow.give_verdict("lab")
	_check("an unneeded laboratory costs its fee and earns no stars",
		game.money == money + flow.fee() - Days.LAB_FEE and game.reputation <= rep,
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

# ---------------------------------------------------------------- the line and the two counters

## A normal day with the shop emptied, at the till, and nothing else to come.
func _quiet_shop(day := 6) -> void:
	await _fresh_day(day)
	flow.queue.reset()
	flow.main.shop.clear_customers()
	flow._stand_at("register")
	flow.stage = "idle"
	flow.jobs = []
	flow.job_index = -1

func _join(command: String) -> void:
	flow.dev_command("join:" + command)

func _two_counters() -> void:
	print("the line and the two counters")
	await _quiet_shop()
	for i in 6:
		_join("buy")
	_check("buyers line up at the till, five at most", flow.queue.lines.register.size() == 5 and flow.stage == "greet"
		and flow.jobs.size() == 6 and flow.job_index == 4, str(flow.state()))
	var chosen: Array = flow.queue.lines.register.map(func(t): return t.job.items.size())
	_check("only the one at the front has picked anything", chosen[0] == 2 and chosen.slice(1).max() == 0, str(chosen))
	_join("sell:d_crystal")
	_check("a seller goes to the inspection counter", flow.queue.lines.inspect.size() == 1 and flow.stage == "greet"
		and flow.job.type == "buy", str(flow.state()))
	await _frames(2)
	_check("both buttons say how many wait", flow.bar.buttons.register.text == "Register (5)"
		and flow.bar.buttons.inspect.text == "Inspect (1)" and flow.bar.visible, flow.bar.buttons.register.text)
	var first: String = flow.job.person.name
	var second: String = flow.queue.lines.register[1].job.person.name
	_sell_to_them()
	_check("Bye brings up the next in line", _press(flow.dialog, "Bye") and flow.queue.lines.register.size() == 4 and flow.job.person.name == second and second != first
		and flow.stage == "greet" and flow.job.items.size() > 0, str(flow.state()))
	flow.dev_command("arrive")
	_check("and there is room for the one who was waiting outside", flow.queue.lines.register.size() == 5
		and flow.job_index == 6, str(flow.state()))
	var names: Array = flow.queue.everyone().map(func(t): return t.job.person.name)
	_check("nobody is in the shop twice", names.all(func(n): return names.count(n) == 1), str(names))
	flow.main.shop.inspect_clicked.emit()
	_check("tapping the inspection counter runs over to it", flow.queue.station == "inspect" and flow.job.type == "sell",
		str(flow.state()))
	flow.main.shop.register_clicked.emit()
	_check("and tapping the till runs back", flow.queue.station == "register" and flow.stage == "greet")
	flow.main.shop.customer_clicked.emit(flow.queue.head("inspect").id)
	_check("as does tapping the person", flow.queue.station == "inspect")

## Everything half done waits, and is as it was on the way back.
func _switching() -> void:
	print("switching counters half way")
	await _quiet_shop()
	game.money = 3000 * D
	_join("buy")
	_join("sell:d_crystal")
	var till: Control = flow.register
	var checkout: Node = main.checkout
	var money: int = game.money
	var id: String = flow.job.items[0].id
	flow.fetch_item(id)
	flow.go("inspect")
	_check("leaving a half fetched order", flow.queue.station == "inspect" and flow.job.type == "sell")
	flow.go("register")
	_check("finds it as it was", flow.stage == "greet" and flow.job.remaining.size() == 1 and flow.dialog.visible
		and not flow.job.remaining.has(id) and flow.highlighted == flow.job.remaining, str(flow.job.remaining))
	flow.fetch_all()
	flow.open_register()
	var total: int = 0
	till.auto_step()
	var rung: Array = till.rung.duplicate()
	flow.go("inspect")
	_check("the till steps aside with a box still to scan", not till.visible and till.step == "ring"
		and checkout.process_mode == Node.PROCESS_MODE_DISABLED and flow.dialog.visible)
	till.scan_next()
	flow.accept_look()
	flow.open_loupe()
	_check("the loupe works while the till waits", flow.stage == "loupe" and main.inspect.is_open())
	flow.go("register")
	_check("and going back to the till keeps what was scanned", flow.stage == "register" and till.visible
		and till.rung == rung and checkout.process_mode == Node.PROCESS_MODE_INHERIT and not main.inspect.is_open())
	while till.step == "ring":
		till.auto_step()
	total = till.total
	till.take_payment()
	for i in 3:
		if till.step == "change":
			till.add_change(1 * D)
			break
	var counted: Array = till.hand.duplicate()
	flow.go("inspect")
	_check("the stone is still on the tray, waiting to be called", flow.stage == "stone" and flow.job.looked
		and _has_button(flow.dialog, "Make the call"), str(flow.state()))
	flow.go("register")
	_check("and the change still on the counter", till.visible and till.step == "change" and till.hand == counted
		and till.cash.is_open())
	flow.go("inspect")
	flow.open_verdict()
	flow.go("register")
	flow.go("inspect")
	_check("a half made call goes back to the stone", flow.stage == "stone" and not flow.verdict_card.visible)
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict("dia_natural")
	_check("the haggle opens", flow.stage == "haggle" and flow.barter.is_open(), str(flow.state()))
	flow.barter.set_offer(flow.barter.haggle.lowest_for(2))
	flow.barter.send()
	var offers: int = flow.barter.haggle.offers_left
	var haggle = flow.barter.haggle
	var still: bool = flow.stage == "haggle" and not haggle.over
	flow.go("register")
	_check("the card goes with you", not flow.barter.is_open() and flow.barter.haggle == haggle)
	flow.go("inspect")
	_check("and comes back as it was", flow.barter.is_open() and flow.barter.haggle == haggle
		and haggle.offers_left == offers and (flow.stage == "haggle" or not still))
	_haggle_out()
	flow.go("register")
	flow.go("inspect")
	_check("the result is there again", flow.stage == "result" and flow.result_card.visible, str(flow.state()))
	flow.go("register")
	for i in 20:
		if flow.stage == "done":
			break
		flow.skip()
	_check("and the sale finishes", flow.stage == "done" and game.money != money, str(flow.state()))
	_press(flow.dialog, "Bye")
	flow.go("inspect")
	_check("then the stone's customer goes", _press(flow.result_card, "Carry on") and flow.queue.everyone().is_empty()
		or flow.mode == "summary", str(flow.state()))
	# A card going through after you have walked off.
	await _quiet_shop()
	_join("sell:d_crystal")
	_buy(1)
	_join("sell:d_crystal")
	flow.fetch_all()
	flow.open_register()
	while till.step == "ring":
		till.auto_step()
	var sales: int = game.stats.sales
	money = game.money
	flow.go("inspect")
	till.reader.approved.emit()
	_check("a card that clears behind your back still counts", game.stats.sales == sales + 1 and game.money > money
		and flow.queue.head("register").stage == "done" and flow.queue.station == "inspect"
		and flow.job.type == "sell" and flow.stage == "greet", str(flow.state()))
	flow.go("register")
	_check("and they are waiting to say goodbye", flow.stage == "done" and _has_button(flow.dialog, "Bye")
		and not till.visible, str(flow.state()))
	# Hired help sees to the other counter while you are busy.
	await _quiet_shop(8)
	flow.dev_command("hire:cashier")
	_join("sell:d_crystal")
	flow.go("inspect")
	sales = game.stats.sales
	_join("buy")
	_check("a hired cashier serves the line by themselves", game.stats.sales == sales + 1
		and flow.queue.head("register").stage == "staff_done" and flow.job.type == "sell" and flow.stage == "greet",
		str(flow.state()))
	flow.go("register")
	_check("and says so when you come by", flow.stage == "staff_done" and flow.dialog.visible
		and _press(flow.dialog, "Next"), str(flow.state()))
	game.staff = []
	flow.dev_command("hire:appraiser")
	await _quiet_shop(8)
	flow.dev_command("hire:appraiser")
	_join("buy")
	var right: int = game.stats.right + game.stats.wrong
	_join("appraise:d_garnet")
	_check("and a hired appraiser the inspection counter", flow.queue.head("inspect").stage == "staff_done"
		and flow.stage == "greet" and flow.job.type == "buy" and flow.dialog.visible
		and game.stats.right + game.stats.wrong >= right, str(flow.state()))
	game.staff = []

## The first in line at a counter, wherever the player is.
## Buyers look round the cases before they get in line: done with that.
func _skip_browsing() -> void:
	for t in flow.queue.everyone():
		if t.browse > 0.0:
			flow.queue._join_line(t)

func _at(station: String) -> Dictionary:
	return flow.queue.head(station)

## The cutting station has its own button and line, apart from the inspection counter.
func _cutting_line() -> void:
	print("the cutting station")
	await _quiet_shop(8)
	await _frames(2)
	_check("no cutting station or button before the desk is bought", not flow.has_station("cut") and not flow.go("cut")
		and not flow.bar.buttons.cut.visible and not flow.bar.buttons.desk.visible and not main.shop.stations.desk.visible)
	game.tools = ["desk"]
	game.learned = ["cabochon"]
	flow.sync_shop()
	_join("sell:d_crystal")
	_join("cut:ruby:cabochon")
	_join("cut:ruby:cabochon")
	await _frames(2)
	_check("cutting orders line up there, stones to inspect at the other counter", flow.queue.lines.cut.size() == 2
		and flow.queue.lines.inspect.size() == 1 and flow.bar.buttons.cut.text == "Cutting (2)"
		and flow.bar.buttons.inspect.text == "Inspect (1)" and not flow.bar.buttons.desk.visible, str(flow.state()))
	main.shop.desk_clicked.emit()
	_check("tapping the table runs over to it", flow.queue.station == "cut" and flow.job.type == "cut" and flow.stage == "greet")
	main.shop.desk_clicked.emit()
	_check("and again takes the job", flow.stage == "cutting" and main.cutting.is_open(), str(flow.state()))
	await _cut(0.9)
	_check("the stone is handed over at the table", flow.stage == "result" and main.shop.stations.has_piece()
		and not main.shop.goods.puts.has("inspect"), str(flow.state()))
	_check("then the next order comes up", _press(flow.result_card, "Carry on") and flow.queue.lines.cut.size() == 1
		and flow.stage == "greet" and not main.shop.stations.has_piece(), str(flow.state()))
	flow.go("inspect")
	_check("the inspection counter has only the seller", flow.job.type == "sell" and flow.stage == "greet")

## A quiet shop with a cutting station and all three hired, the player at the desk.
func _staffed_shop() -> void:
	await _quiet_shop(8)
	game.tools = ["desk"]
	game.learned = ["cabochon"]
	for role in Business.ROLE_ORDER:
		flow.dev_command("hire:" + role)
	flow._stand_at("desk", true)
	flow._present()

## Each of the staff takes a morning and an afternoon break by the shop's clock, never two at once, after
## the customer they are with; the player can cover, and gets the counter back when they leave.
func _breaks() -> void:
	print("the staff's breaks")
	var b: RefCounted = flow.breaks
	var ticks := Engine.physics_ticks_per_second
	Engine.time_scale = 4.0
	Engine.physics_ticks_per_second = 240
	Engine.max_physics_steps_per_frame = 32

	# The day's times: one each in the morning and the afternoon, apart from each other, and not the same daily.
	var days := {}
	for n in 6:
		await _staffed_shop()
		b.reset()
		b._schedule()
		var times := []
		var ok := true
		for role in Business.ROLE_ORDER:
			var own: Array = b.plan.get(role, [])
			ok = ok and own.size() == 2 and own[0] >= b.MORNING and own[0] < 13 * 60 and own[1] >= b.AFTERNOON and own[1] < 16 * 60
			times.append_array(own)
		times.sort()
		for i in range(1, times.size()):
			ok = ok and times[i] - times[i - 1] >= b.APART - b.WOBBLE
		_check("day %d: a break each morning and afternoon, apart from one another" % n, ok, str(b.plan))
		days[str(b.plan)] = true
	_check("the times differ from day to day", days.size() > 1)

	# Due while at work: the customer is finished first.
	await _staffed_shop()
	# The others owe no break here: in so short a day the clock leaps ahead, theirs would come due while the
	# cashier is busy, and the day could be over before the cashier's turn.
	b._schedule()
	b.plan.appraiser = []
	b.plan.cutter = []
	_member("cashier").skill = Business.MAX_SKILL    # quick about it: these waits are short
	flow.jobs = [{"type": "buy", "count": 1}, {"type": "buy", "count": 1}]
	flow.fast = false
	_join("buy")
	_skip_browsing()
	await _until(func(): return _at("register").get("stage") == "staff")
	b.force("cashier")
	await _frames(3)
	_check("busy with a customer, the cashier finishes first", b.who == "" and _at("register").get("stage") == "staff", str(b.who))
	await _until(func(): return b.who == "cashier")
	_check("then goes on break, the customer seen to", b.who == "cashier"
		and not _at("register").get("stage", "") in ["staff", "staff_done"], str(flow.state()))
	_check("and says so in a bubble", flow.dialog.bubble.visible and flow.dialog.visible, "")

	# Never two at once.
	b.force("appraiser")
	b.force("cutter")
	await _frames(3)
	_check("nobody else goes while one is out", b.who == "cashier", b.who)

	# Sitting with a coffee, easy to see, and the counter waits.
	await _until(func(): return b.phase == "resting")
	var sitter: Node3D = main.shop._staff.cashier
	b.left = 300.0    # held in the chair while we look
	await _until(func(): return sitter._sit > 0.95)
	_check("they sit down at the table with a coffee", sitter.sitting and sitter._mug != null and sitter._mug.visible
		and sitter.pos.distance_to(main.shop.SEAT_AT) < 0.2, str(sitter.pos))
	_check("the clock is shown", flow.hud._clock.visible and flow.hud._clock.text.contains(":"))
	_join("buy")
	await _until(func(): return _at("register").get("stage") == "greet")
	await _frames(20)
	_check("a buyer waits while they are out, and may be served by you", _at("register").get("stage") == "greet"
		and flow.waits_for_you(_at("register")))
	_check("the register's button says who is out and for how long", flow.bar.buttons.register.text.contains("break"),
		flow.bar.buttons.register.text)
	var tag: Control = flow.bar.get_node("BreakTag")
	_check("and a tag over their head", tag.visible)
	_check("the table is there", main.shop.stations.nook.visible)

	# The player covers: they come back, stand aside, and take over when the player leaves.
	flow.go("register")
	await _until(func(): return not flow.travelling)
	b.left = 0.2
	await _until(func(): return b.who != "cashier")
	await _until(func(): return not sitter.seeking)
	_check("back with the player at the register, they stand aside", not sitter.sitting
		and sitter.pos.distance_to(main.shop.WATCH_AT.cashier) < 0.3, str(sitter.pos))
	await _until(func(): return b.who != "")
	_check("the next one due goes only then", b.who in ["appraiser", "cutter"], b.who)
	_check("and nobody's second break follows close on their first",
		b.plan.cashier.is_empty() or b.plan.cashier[0] >= b.minutes + b.GAP - 40, str(b.plan.cashier))
	var sales: int = game.stats.sales
	flow.go("desk")
	await _until(func(): return game.stats.sales > sales)
	_check("and take over when the player leaves", game.stats.sales == sales + 1, str(flow.state()))

	# Whole days on their own: everybody gets their breaks, one at a time, and nobody walks out.
	var total := 0
	var most := 0
	var lost := 0
	for n in 3:
		await _staffed_shop()
		flow.jobs = []
		flow.job_index = -1
		var made: Array = []
		for i in 9:
			made.append(flow._spec(PackedStringArray([["join", "buy"], ["join", "appraise", "d_garnet"],
				["join", "buy"]][i % 3])))
		flow.jobs = made
		flow.fast = false
		flow.queue.next_in = 1.0
		var together := 0
		var stop := Time.get_ticks_msec() + 90000
		var seconds_in := 0.0
		var went: Array = []    # copied as they go: closing wipes the list
		while flow.mode == "job" and Time.get_ticks_msec() < stop:
			await process_frame
			seconds_in += root.get_process_delta_time()
			var out := 0
			for person in main.shop._staff.values():
				if person.sitting:
					out += 1
			together = maxi(together, out)
			if b.taken.size() > went.size():
				went = b.taken.duplicate(true)
		most = maxi(most, together)
		lost += flow.queue.gave_up
		var each := {}
		for took in went:
			each[took[0]] = each.get(took[0], 0) + 1
		_check("day %d ends with every customer seen to" % n, flow.mode == "summary", str(flow.state()))
		total += went.size()
		print("    day %d: %.0f s, breaks (role, minute of the day) %s" % [n, seconds_in, went])
	_check("breaks are taken on whole days", total >= 6, str(total))
	_check("never two at once over three whole days", most <= 1, str(most))
	_check("and nobody gives up over it", lost == 0, str(lost))

	Engine.time_scale = 1.0
	Engine.physics_ticks_per_second = ticks
	flow.fast = true
	game.staff = []

## Props in the hired help's (or the shopkeeper's) hands: everything shop/acts.gd made and has not thrown away.
func _props() -> int:
	var cloths: Array = main.shop.acts._idle.values().map(func(d): return d.get("cloth"))    # somebody else's wipe
	return main.shop.acts.get_children().filter(func(n): return n != main.shop.acts.scanner and not cloths.has(n)\
		and not n.is_queued_for_deletion()).size()

## Nothing of theirs is left out, and what was put away for them is back.
func _put_back(role: String) -> bool:
	var shop: Node3D = main.shop
	var person: Node3D = shop._staff[role]
	var reader: Node3D = shop.room.find_child("CardReader", true, false)
	return not shop.acts.working(role) and reader.visible and not shop.stations.checking \
		and shop.stations._stick.all(func(n): return n.visible) and person.lean == 0.0 \
		and shop.goods.stones.values().all(func(s): return s.body.visible) \
		and (role != "cashier" or shop._drawer_goal == 0.0)

## A job in the hands of whoever is hired for it, the player at the desk.
func _at_work(spec: String, method: String, role: String, station: String) -> void:
	await _staffed_shop()
	_member(role).skill = 1    # slow about it, so there is time to watch
	await _until(func(): return main.shop.staff_ready(role))
	flow.fast = false
	_join(spec)
	if method != "":
		flow.queue.everyone()[0].job.method = method
	_skip_browsing()
	await _until(func(): return _at(station).get("stage") == "staff")

## The hired help are seen at their work: the right things come out, their hands get to where the things
## are, and everything is put back after, or when the job is taken off them.
func _seen_at_work() -> void:
	print("seen at work")
	var ticks := Engine.physics_ticks_per_second
	Engine.time_scale = 4.0
	Engine.physics_ticks_per_second = 240
	Engine.max_physics_steps_per_frame = 32
	var acts: Node3D = main.shop.acts
	var jobs := [["buy", "cash", "cashier", "register"], ["buy", "card", "cashier", "register"],
		["appraise:d_garnet", "", "appraiser", "inspect"], ["cut:ruby:cabochon", "", "cutter", "cut"]]
	var wanted := {"cash": ["box0", "box1", "paid0"], "card": ["box0", "box1", "reader", "card"],
		"appraiser": ["stone", "loupe", "grip"], "cutter": ["stick", "gem"]}
	for spec in jobs:
		var role: String = spec[2]
		var what: String = spec[1] if spec[1] != "" else role
		await _at_work(spec[0], spec[1], role, spec[3])
		var person: Node3D = main.shop._staff[role]
		var seen := {}
		var gaps: Array = []
		var lens_hand := 0.0
		var lens_eye := 1.0
		var drawer := false
		var plan: Dictionary = _at(spec[3]).get("act", {})
		var stop := Time.get_ticks_msec() + 40000
		while _at(spec[3]).get("stage") == "staff" and Time.get_ticks_msec() < stop:
			await process_frame
			if not acts.working(role):
				continue
			var a: Dictionary = acts._now[role]
			for key in a.props:
				if a.props[key].visible:
					seen[key] = true
			if person.reach[1] != null:
				gaps.append(person.hand(1).distance_to(person.reach[1]))
			drawer = drawer or main.shop._drawer_goal == 1.0
			if a.props.has("loupe") and a.props.loupe.visible:
				lens_hand = maxf(lens_hand, a.props.loupe.position.distance_to(person.hand(0)))
				lens_eye = minf(lens_eye, a.props.loupe.position.distance_to(person.eye_point(true)))
		var missing: Array = wanted[what].filter(func(k): return not seen.has(k))
		if what == "cash":
			for i in plan.change.size():
				if not seen.has("change%d" % i):
					missing.append("change%d" % i)
			if plan.change.is_empty() and not seen.has("slip"):
				missing.append("slip")
			_check("the drawer is opened for cash", drawer)
		_check("%s: the things of the job are seen" % what, missing.is_empty(), "%s %s" % [missing, seen.keys()])
		gaps.sort()
		var middle: float = gaps[gaps.size() / 2] if not gaps.is_empty() else 9.0
		_check("%s: the working hand gets to what it is working on" % what, middle < 0.07,
			"%.3f in %d samples" % [middle, gaps.size()])
		if role == "appraiser":
			_check("the loupe stays in the hand and comes to the eye", lens_hand < 0.12 and lens_eye < 0.09,
				"%.3f %.3f" % [lens_hand, lens_eye])
		await _frames(3)
		_check("%s: done, everything is put back" % what, _put_back(role) and _props() == 0, str(_props()))

		# Taken off them half way, by the player walking up.
		await _at_work(spec[0], spec[1], role, spec[3])
		person = main.shop._staff[role]
		await _until(func(): return acts.working(role) and _at(spec[3]).work < _at(spec[3]).work_all * 0.45)
		flow.go(spec[3])
		await _frames(3)
		_check("%s: stepped in on, their hands are off it" % what, _put_back(role) and _props() == 0
			and person.doll.bodies[Pose.FA_R].collision_mask == 1, "%d %s" % [_props(), flow.stage])

	# The shopkeeper's own loupe.
	await _quiet_shop(8)
	flow._stand_at("inspect", true)
	flow.dev_command("loupe:d_garnet")
	await _until(func(): return acts.working("you"))
	await _frames(20)
	var me: Node3D = main.shop.cashier
	var mine: Dictionary = acts._now.get("you", {})
	_check("the shopkeeper holds a loupe to their eye too", not mine.is_empty()
		and mine.props.loupe.position.distance_to(me.eye_point(true)) < 0.09, str(flow.state()))
	main.inspect.close()
	flow._stand_at("register", true)
	flow.stage = "idle"
	await _frames(3)
	_check("and puts it away", not acts.working("you") and _props() == 0, str(flow.state()))

	# With nobody to serve: a wipe, a tidy, a look at the watch.
	await _staffed_shop()
	flow.jobs = []
	flow.fast = false
	var fidgets := {}
	var until := Time.get_ticks_msec() + 20000
	while fidgets.size() < 3 and Time.get_ticks_msec() < until:
		await process_frame
		for d: Dictionary in acts._idle.values():
			if d.what != "":
				fidgets[d.what] = true
	_check("idle, they wipe, tidy and look at the time", fidgets.size() == 3, str(fidgets.keys()))

	Engine.time_scale = 1.0
	Engine.physics_ticks_per_second = ticks
	flow.fast = true
	game.staff = []

## With hired help the player's place is the desk. They step up to take over, and go back.
func _managers_desk() -> void:
	print("the manager's desk")
	await _quiet_shop(8)
	game.tools = ["desk"]
	game.learned = ["cabochon"]
	_check("nobody hired: no desk, the register is home", flow.home() == "register" and not flow.has_station("desk")
		and not flow.go("desk") and not main.shop.stations.manager.visible)
	for role in Business.ROLE_ORDER:
		flow.dev_command("hire:" + role)
	await _frames(2)
	_check("the first one hired brings it", flow.has_station("desk") and main.shop.stations.manager.visible
		and flow.bar.buttons.desk.visible)
	flow.queue.reset()
	flow._stand_at(flow.home(), true)
	flow._present()
	_check("and it is home", flow.queue.station == "desk" and main.shop._view == "desk" and flow.stage == "idle"
		and _has_button(flow.dialog, "Stock and staff"), str(flow.state()))
	var sales: int = game.stats.sales
	_join("buy")
	_join("appraise:d_garnet")
	_join("cut:ruby:cabochon")
	_check("all three work at once, and the player stays put", ["register", "inspect", "cut"].all(func(s):
		return _at(s).stage == "staff_done") and game.stats.sales == sales + 1 and flow.queue.station == "desk"
		and flow.stage == "idle", str(flow.state()))
	_check("what they say is heard at the desk", flow.dialog.bubble.visible and _has_button(flow.dialog, "Stock and staff"))
	for i in 3:
		flow.skip()
	_check("their customers go", flow.queue.everyone().is_empty() or flow.mode == "summary", str(flow.state()))

	# Taking over: stand there and the next customer is yours; leave and it is theirs again.
	await _staffed_shop()
	flow.go("register")
	_join("buy")
	_check("at the counter the customer is the player's", flow.stage == "greet" and flow.job.type == "buy"
		and not flow.job.has("by"), str(flow.state()))
	flow.go("desk")
	_check("not begun on, they are the cashier's again", _at("register").stage == "staff_done"
		and _at("register").job.by == "cashier", str(flow.state()))
	await _staffed_shop()
	flow.go("register")
	_join("buy")
	flow.fetch_all()
	flow.open_register()
	var taken: int = game.stats.sales
	flow.go("desk")
	await _frames(2)
	_check("begun on and left, the cashier sees it through", _at("register").stage == "staff_done"
		and game.stats.sales == taken + 1 and not flow.register.visible and flow.register.step == "", str(flow.state()))
	flow.main.shop.staff_clicked.emit("cashier")
	_check("tapping the one who stands there goes over to the register", flow.queue.station == "register", str(flow.state()))
	flow.go("desk")
	_check("said goodbye to, they are let go", _at("register").is_empty() or _at("register").stage != "done", str(flow.state()))

	# In the middle of the employee's work.
	for spec in [["buy", "register", "checkout"], ["appraise:d_garnet", "inspect", "stone"], ["cut:ruby:cabochon", "cut", "greet"]]:
		await _staffed_shop()
		flow.fast = false
		_join(spec[0])
		flow.fast = true
		_skip_browsing()
		for t in flow.queue.everyone():
			if t.stage == "walking":
				flow.fast = false
				flow.queue.reached(t)
				if t.stage == "greet":
					flow.with_ticket(t, flow.team.start.bind(flow.team.helper(t.job)))
				flow.fast = true
		_check("%s: the employee is at work" % spec[1], _at(spec[1]).get("stage") == "staff", str(flow.state()))
		flow.go(spec[1])
		_check("%s: stepping up takes it over where it stands" % spec[1], flow.stage == spec[2] and not flow.job.has("by")
			and flow.dialog.visible and not main.shop.stations.busy, str(flow.state()))

	# The office at the desk, with the shop open.
	await _staffed_shop()
	flow.go("register")
	_join("buy")
	flow.fetch_all()
	var chosen: Array = flow.job.items.map(func(it): return it.id)
	flow.fast = false      # nothing moves while the office is open, so the sale is still in hand
	flow.go("desk")
	flow._on_player_arrived("desk")
	var morning: int = flow.last_saved.get("money", -1)
	_check("the desk opens the office", _press(flow.dialog, "Stock and staff") and main.office.is_open(), str(flow.state()))
	main.office.show_tab("staff")
	_check("a day's pay cannot be dodged", main.office.duty_block("cashier") != "" and not main.office.fire("cashier")
		and not main.office.toggle_duty("cashier") and game.staff.size() == 3)
	_check("nor a piece sold from under a customer", chosen.all(func(id):
		return main.office.sell_off_block(game.stock.filter(func(s): return s.id == id)[0]) != ""))
	_check("builders and fittings wait for closing", main.office.expansion_block(2) != "" and main.office.tool_block("dops") != "")
	game.money = 5000 * D
	_check("training goes on at any time", main.office.train("cashier") and game.money < 5000 * D, main.office.train_block("cashier"))
	_check("and is saved with the morning's shop, not the half done day's", flow.last_saved.money != game.money
		and flow.last_saved.stock.size() == game.stock.size(), "%s %s" % [morning, flow.last_saved.money])
	main.office.close()
	_check("closing it is back at the desk", flow.mode == "job" and flow.queue.station == "desk"
		and _has_button(flow.dialog, "Stock and staff"), str(flow.state()))
	flow.fast = true
	flow.go("register")
	_check("and the customer's order is as it was", flow.job.items.map(func(it): return it.id) == chosen
		and flow.stage in ["checkout", "greet", "register"], str(flow.state()))
	game.staff = []
	flow.sync_shop()
	_check("with nobody left the desk goes too", not flow.has_station("desk") and flow.home() == "register")
	for m in ["cashier", "appraiser"]:
		flow.dev_command("hire:" + m)
	for m in game.staff:
		m["on"] = false
	_check("everybody at home: the player keeps the shop from the register", flow.home() == "register")
	game.staff = []

	# A save from before: staff and the cutting desk already there.
	game.reset()
	game.sound = false
	game.day = 14
	game.tools = ["desk", "dops"]
	game.learned = ["step"]
	game.staff = [{"role": "cashier", "name": "Pip", "skill": 2, "days": 1}, {"role": "cutter", "name": "Bea", "skill": 1, "days": 0}]
	flow.show_title()
	flow.start_day()
	flow.open_door()
	_check("an old save with staff and the cutting desk opens at the manager's desk", flow.queue.station == "desk"
		and main.shop.stations.manager.visible and main.shop.stations.desk.visible, str(flow.state()))
	_check("and plays through a day", await _finish_day(), str(flow.state()))
	game.staff = []

## At the manager's desk the back office opens whatever is going on, from the button or by tapping the
## computer itself: clicked for real, so that nothing lies over either.
func _office_computer() -> void:
	print("the computer on the manager's desk")
	for size in [Vector2i(1280, 720), Vector2i(430, 850), Vector2i(375, 590), Vector2i(844, 390)]:
		root.size = size
		await _staffed_shop()
		flow._stand_at("register", true)
		flow._present()
		flow.fast = false
		flow.go("desk")
		await _frames(2)
		await _tap_computer()
		_check("%dx%d the computer opens it on the way to the desk" % [size.x, size.y], main.office.is_open(), str(flow.state()))
		main.office.close()

		# Everybody at work and talking, somebody waiting on nobody, a message and a note up.
		await _staffed_shop()
		await _until(func(): return not flow.travelling)
		flow.fast = false
		for spec in ["buy", "appraise:d_garnet", "cut:ruby:cabochon", "buy"]:
			_join(spec)
		await _until(func(): return flow.queue.everyone().any(func(t): return t.stage == "staff"))
		flow.toast("Sold something", Style.GREEN, 9.0)
		flow.news.tell("Level up", "A new level, and everything that comes with it, in a note that stays a while.")
		await _frames(6)
		for how in ["the button", "the computer"]:
			if how == "the button":
				await _tap_button(flow.dialog, "Stock and staff")
			else:
				await _tap_computer()
			_check("%dx%d %s opens it with the shop busy" % [size.x, size.y, how], main.office.is_open(), str(flow.state()))
			var before := str(flow.queue.everyone().map(func(t): return [t.stage, snappedf(t.work, 0.01), snappedf(t.waited, 0.01)]))
			await _frames(20)
			_check("  and the shop waits while it is open", before == str(flow.queue.everyone().map(
				func(t): return [t.stage, snappedf(t.work, 0.01), snappedf(t.waited, 0.01)])))
			main.office.show_tab("staff")
			await _frames(3)
			var day_off: Button = main.office.button("duty:cashier")
			var let_go: Button = main.office.button("fire:cashier")
			_check("  day off and letting go are there, greyed out with why", day_off != null and let_go != null
				and day_off.disabled and let_go.disabled and day_off.text == "Day off: after closing"
				and let_go.text == "Let go: after closing")
			main.office.close()
			await _frames(3)
		_check("%dx%d closing it is back at the desk with its button" % [size.x, size.y], flow.queue.station == "desk"
			and _has_button(flow.dialog, "Stock and staff"), str(flow.state()))

		# From a counter, a tap on the computer runs back and opens it.
		flow.fast = true
		flow.go("inspect")
		flow.fast = false
		await _frames(4)
		if main.shop.computer_clicked.get_connections().is_empty():
			_check("computer_clicked is connected", false)
		main.shop.computer_clicked.emit()
		_check("%dx%d from a counter it runs back and opens" % [size.x, size.y], flow.queue.station == "desk"
			and main.office.is_open(), str(flow.state()))
		main.office.close()
		flow.fast = true
	root.size = Vector2i(1280, 720)
	game.staff = []
	await _frames(3)

func _tap_at(at: Vector2) -> void:
	for pressed in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = pressed
		e.position = at
		e.global_position = at
		root.push_input(e, true)
		await _frames(2)

func _tap_computer() -> void:
	await _tap_at(main.shop.camera.project(main.shop.stations.computer_position()))

func _tap_button(under: Node, words: String) -> void:
	for b in under.find_children("*", "Button", true, false):
		if b.is_visible_in_tree() and b.text.begins_with(words):
			await _tap_at(b.get_global_rect().get_center())
			return

## The player steps up to a counter somebody is hired for, at every step of every job, and walks off again.
## Whoever works there comes back and sees to that customer: nobody is lost, paid for twice or left standing.
## Played in real time (sped up), so that staff really do walk back.
func _interrupted() -> void:
	print("stepping in on the staff, and leaving again")
	var ticks := Engine.physics_ticks_per_second
	Engine.time_scale = 4.0
	Engine.physics_ticks_per_second = 240
	Engine.max_physics_steps_per_frame = 32

	# At the register: the employee was at work, or free when the player stepped in.
	for way in ["desk", "another counter", "in and straight out"]:
		await _staffed_shop()
		flow.fast = false
		_join("buy")
		await _until(func(): return _at("register").get("stage") == "staff")
		flow.go("register")
		if way != "in and straight out":
			await _until(func(): return not flow.travelling)
		await _handed_back("register, cashier at work, then left for %s" % way, "register",
			"inspect" if way == "another counter" else "desk")
	for step in ["walking up", "nothing fetched", "one piece fetched", "all fetched", "register open", "one box scanned",
			"keying in a card", "card going through", "cash held out", "change being counted", "said goodbye"]:
		var card: bool = step in ["keying in a card", "card going through"]
		await _staffed_shop()
		flow.go("register")
		flow.fast = step != "walking up"
		flow._join({"type": "buy", "count": 2, "method": "card" if card else "cash"})
		flow.fast = true
		var at: int = ["walking up", "nothing fetched", "one piece fetched", "all fetched", "register open",
			"one box scanned", "keying in a card", "card going through", "cash held out", "change being counted",
			"said goodbye"].find(step)
		if at == 2:
			flow.fetch_item(flow.job.items[0].id)
		elif at >= 3:
			flow.fetch_all()
		if at >= 4:
			flow.open_register()
		if at == 5:
			flow.register.ring_up(0)
		elif at >= 6:
			flow.register.ring_up(0)
			flow.register.ring_up(1)
		if step == "card going through":
			for i in 12:    # a key at a time
				if flow.register.reader.state() != "type":
					break
				flow.register.reader.auto_step()
			_check("  the card is at the reader", flow.register.reader.state() == "card", flow.register.reader.state())
		if step in ["cash held out", "change being counted"]:
			flow.register._open_drawer()
		if step == "change being counted":
			flow.register.cash.take_offered()
		if step == "said goodbye":
			for i in 12:
				if flow.stage == "done":
					break
				flow.register.auto_step()
		await _handed_back("register, %s" % step, "register")

	# At the inspection counter.
	await _staffed_shop()
	flow.fast = false
	_join("appraise:d_garnet")
	await _until(func(): return _at("inspect").get("stage") == "staff")
	flow.go("inspect")
	await _handed_back("inspection, appraiser at work", "inspect")
	for step in [["appraise", "walking up"], ["appraise", "hello"], ["appraise", "stone on the tray"],
			["appraise", "under the loupe"], ["appraise", "making the call"], ["appraise", "asked to buy"],
			["sell", "stone on the tray"], ["sell", "cannot pay"], ["sell", "haggle just open"], ["sell", "haggle under way"],
			["sell", "haggle over, not shaken on"], ["sell", "haggle after the laboratory"], ["sell", "result on screen"]]:
		var what: String = step[1]
		await _staffed_shop()
		game.day = 9
		game.money = 100000
		flow.go("inspect")
		flow.fast = what != "walking up"
		_join("%s:d_garnet" % step[0])
		flow.fast = true
		var money: int = game.money
		if not what in ["walking up", "hello"]:
			flow.accept_look()
		if what == "under the loupe":
			flow.open_loupe()
		elif what == "making the call":
			flow.open_loupe()
			flow.open_verdict()
		elif what == "asked to buy":
			flow.job["willing"] = true
			flow.give_verdict(flow.right_answer())
		elif what == "cannot pay":
			game.money = 0
			money = 0
			flow.give_verdict(flow.right_answer())
		elif what.begins_with("haggle") or what == "result on screen":
			flow.give_verdict("lab" if what == "haggle after the laboratory" else flow.right_answer())
		if what == "haggle under way":
			flow.barter.haggle.send(flow.barter.haggle.lowest_for(2))
		elif what == "haggle over, not shaken on":
			flow.barter.haggle.send(flow.barter.haggle.high)
		elif what == "result on screen":
			flow.barter.no_deal()
			for i in 4:
				if flow.stage == "result":
					break
				flow.skip()
		var job: Dictionary = flow.job
		var called: String = job.get("call", "")
		await _handed_back("inspection, %s: %s" % [step[0], what], "inspect")
		if called != "":
			# Their call stands, and whatever it had cost is not charged a second time.
			var spent: int = job.get("offer", 0)
			var kept: bool = spent == 0 or game.safe.any(func(s): return s.truth == job.stone.truth and s.paid == spent)
			var fee: int = Days.LAB_FEE if called == "lab" else 0
			if step[0] == "sell":
				_check("  and the money is right, the stone kept", game.money == money - fee - spent and kept
					and job.call == called, "%d -> %d, fee %d, paid %d, safe %s" % [money, game.money, fee, spent, game.safe])

	# At the cutting station.
	await _staffed_shop()
	flow.fast = false
	_join("cut:ruby:cabochon")
	await _until(func(): return _at("cut").get("stage") == "staff")
	flow.go("cut")
	await _handed_back("cutting, cutter at work", "cut")
	for what in ["walking up", "hello", "backed out of the wheel", "stone finished"]:
		await _staffed_shop()
		flow.go("cut")
		flow.fast = what != "walking up"
		_join("cut:ruby:cabochon")
		flow.fast = true
		if what == "backed out of the wheel":
			flow.accept_order()
			_check("  nobody walks off with the stone on the wheel", not flow.go("desk") and flow.stage == "cutting")
			main.cutting.back()
		elif what == "stone finished":
			flow.accept_order()
			await _cut(0.9)
		await _handed_back("cutting, %s" % what, "cut")

	# Stepping up again while they are on their way back, over and over.
	await _staffed_shop()
	flow.go("register")
	flow._join({"type": "buy", "count": 2, "method": "cash"})
	flow.fetch_item(flow.job.items[0].id)
	flow.fast = false
	for i in 6:
		flow.go("desk" if flow.queue.station == "register" else "register")
		await _frames(10)
	if flow.queue.station == "register":
		flow.go("desk")
	await _handed_back("register, in and out six times", "register")

	Engine.time_scale = 1.0
	Engine.physics_ticks_per_second = ticks
	flow.fast = true
	game.staff = []

## Is anybody hired and in their place, with a customer in front of them that they are doing nothing about?
func _standing_idle() -> String:
	for at in flow.queue.lines:
		var t := _at(at)
		if at == flow.queue.station or t.is_empty() or t.stage in ["walking", "waiting", "staff", "staff_done", "result", "done"]:
			continue
		if at == "register" and flow.register.step == "pay" and ["card", "approved", "receipt"].has(flow.register.reader.state()):
			continue    # the card is going through by itself
		var who: Dictionary = flow.team.helper(t.job)
		if not who.is_empty() and flow.team.ready(who):
			return "%s at %s" % [t.stage, at]
	return ""

## The player leaves the customer at `station` (unless they already have) and they must be seen to.
func _handed_back(what: String, station: String, to := "desk") -> void:
	var t := _at(station)
	if t.is_empty():
		_check(what, false, "nobody there to leave: " + str(flow.state()))
		return
	var job: Dictionary = t.job
	var sales: int = game.stats.sales
	var rep: float = game.reputation
	var served: bool = t.stage in ["done", "result"]    # already settled before the player went
	flow.fast = false
	if flow.queue.station == station:
		flow.go(to)
	var idle := 0
	var worst := 0
	var where := ""
	var stop := Time.get_ticks_msec() + 15000
	while flow.mode == "job" and flow.queue.index_of(t) >= 0 and Time.get_ticks_msec() < stop:
		await process_frame
		var found := _standing_idle()
		idle = idle + 1 if found != "" else 0
		if idle > worst:
			worst = idle
			where = found
	var gone: bool = flow.queue.index_of(t) < 0 or flow.mode != "job"
	var lines: int = flow.day_log.filter(func(e): return e.text.contains(job.person.name)).size()
	var clean: bool = not flow.register.visible and flow.register.step == "" and not flow.barter.is_open()
	_check("%s: seen to" % what, gone and lines == 1 and clean and worst <= 5,
		"gone %s, log %d, clean %s, idle %d frames (%s), %s" % [gone, lines, clean, worst, where, flow.state()])
	if station == "register":
		_check("  sold once, and no stars lost", game.stats.sales == sales + (0 if served else 1) and game.reputation >= rep,
			"sales %d -> %d, rating %d -> %d" % [sales, game.stats.sales, rep, game.reputation])
	elif not job.has("call") or job.get("right", false):
		_check("  no stars lost", game.reputation >= rep or (job.has("call") and not job.right)
			or flow.day_log.any(func(e): return e.text.contains("chipped")),    # a new cutter can chip one
			"rating %.2f -> %.2f, call %s, %s, %s" % [rep, game.reputation, job.get("call", ""), job.type, flow.day_log.map(func(e): return e.text)])
	flow.fast = true

func _patience() -> void:
	print("waiting")
	_check("nobody gives up in the lessons or the first day alone", Days.patience(3) == 0.0
		and Days.patience(Days.CALM_DAY) == 0.0 and Days.patience(Days.CALM_DAY + 1) >= 120.0)
	await _quiet_shop(9)
	game.reputation = 60
	_join("buy")
	_join("buy")
	_join("sell:d_crystal")
	var limit: float = flow.queue.lines.inspect[0].limit
	flow.dev_command("wait:%d" % int(limit - 10.0))
	await _frames(2)
	_check("they wait a good while", flow.queue.everyone().size() == 3 and game.reputation == 60)
	_check("and the button for the other counter warns", flow.bar._shown.inspect[1] == Style.RED.lightened(0.45),
		str(flow.bar._shown))
	main.handbook.open("ruby")
	flow.dev_command("wait:60")
	_check("the handbook stops the clock", flow.queue.everyone().size() == 3)
	main.handbook.close()
	flow.dev_command("wait:20")
	_check("then they give up, and it costs stars", flow.queue.lines.inspect.is_empty()
		and flow.queue.lines.register.size() == 1
		and is_equal_approx(game.reputation, Rating.after(Rating.after(60.0, 0.0), 0.0))
		and flow.day_log.filter(func(e): return e.text.contains("gave up")).size() == 2, str(flow.state()))
	_check("but never the one you are standing with", flow.stage == "greet" and flow.job.type == "buy"
		and flow.queue.gave_up == 2)
	await _quiet_shop(9)
	_join("sell:d_crystal")
	_join("buy")
	flow.go("inspect")
	flow.accept_look()
	flow.go("register")
	flow.dev_command("wait:600")
	_check("a stone taken in hand is never taken back", flow.queue.head("inspect").get("stage") == "stone",
		str(flow.state()))

## Customers pay in American bills and coins and never hand over one that is not needed.
func _customers_pay() -> void:
	print("what customers pay with")
	var Register: Script = load("res://flow/register.gd")    # it uses Sfx, so not before the autoloads
	var spare := []
	var exact := 0
	var coins := 0
	var counted := 0
	var bad_change := []
	var prices := range(D, 3001 * D, D)
	for price in range(D, 3000 * D, 137):    # every number of cents comes by
		prices.append(price)
	for price in prices:
		var money: Array = Register.call("money_for", price)
		var paid := 0
		for b in money:
			paid += b
		if paid < price or money.any(func(b): return not Register.PIECES.has(b) and b != 100 * D or paid - b >= price) \
				or money != Register.call("split", paid):
			spare.append([price, money])
		if price % D == 0:
			exact += 1 if price % (5 * D) == 0 and paid == price else 0
			coins += 1 if money.back() < D else 0
		else:
			counted += 1 if money.back() < D else 0
		# The change can always be made up to the penny.
		var back := 0
		for b in Register.call("split", paid - price):
			back += b
		if back != paid - price:
			bad_change.append(price)
	_check("no bill or coin more than is needed, for every price to $3000", spare.is_empty(), str(spare.slice(0, 5)))
	_check("and there is nearly always change to give", exact < 40, str(exact))
	_check("the change comes out to the penny", bad_change.is_empty(), str(bad_change.slice(0, 5)))
	_check("nobody pays a whole price in coins, and some pay cents with them", coins == 0 and counted > 100, "%d %d" % [coins, counted])
	_check("$135 is not paid with $170", Register.call("money_for", 135 * D) in [[100 * D, 20 * D, 20 * D], [100 * D, 50 * D], [100 * D, 100 * D]],
		str(Register.call("money_for", 135 * D)))
	await _quiet_shop()
	game.stock[0].price = 100 * D
	var piece: Dictionary = game.stock[0]
	flow.register.open([{"name": piece.name, "price": 200 * D}], "cash")
	while flow.register.step == "ring":
		flow.register.auto_step()
	flow.register.take_payment()
	_check("the right money needs no change", flow.register.step == "" and not flow.register.visible
		and flow.register.paid == 200 * D, flow.register.step)
	flow.register.close()

## Prices with cents: which there are, day by day, and that sums and payments stay exact.
func _cents() -> void:
	print("cents")
	var rng := RandomNumberGenerator.new()
	var share := {}
	var odd := []
	for day in [1, 3, 5, 9]:
		rng.seed = day
		share[day] = {"whole": 0, "quarters": 0, "dimes": 0, "pennies": 0}
		for i in 60:
			for piece in Days.stock(rng, true, day):
				var c: int = piece.price % D
				if piece.price < 5 * D:
					odd.append(piece.price)
				var kind := "whole" if c == 0 else "quarters" if c % 25 == 0 else "dimes" if c % 5 == 0 else "pennies"
				share[day][kind] += 1
	_check("the first day's prices are whole dollars", share[1].quarters + share[1].dimes + share[1].pennies == 0, str(share[1]))
	_check("then some end in quarters", share[3].quarters > 0 and share[3].whole > share[3].quarters and share[3].pennies == 0, str(share[3]))
	_check("and pennies come now and then", share[9].pennies > 0 and share[9].pennies < share[9].quarters
		and share[9].whole > share[9].pennies * 2 and odd.is_empty(), str(share[9]))
	_check("cents are always two digits", Ui.money(2475) == "$24.75" and Ui.money(2405) == "$24.05" and Ui.money(2500) == "$25"
		and Ui.money(-120050) == "-$1,200.50" and Ui.money(5) == "$0.05", "%s %s %s" % [Ui.money(2405), Ui.money(-120050), Ui.money(5)])
	# Cash: a hundred sums of awkward prices, each to the penny.
	await _quiet_shop(3)
	var till: Control = flow.register
	var wrong := []
	for i in 100:
		var a := 1999 + i * 137
		var b := 10 + i * 991
		var before: int = game.money
		till.open([{"name": "Ring", "price": a}, {"name": "Tiara", "price": b}], "cash")
		while till.step == "ring":
			till.auto_step()
		till.take_payment()
		if till.total != a + b or till.step == "change" and (till.change_due() != till.paid - a - b
				or till.cash.due_label.text != Ui.money(till.paid - a - b)):
			wrong.append([a, b, till.total])
		if till.step == "change" and i % 20 == 0:
			for value in till.split(till.change_due()):
				if till.PIECES.has(value):
					till.add_change(value)
			if till.in_hand() == till.change_due():
				till.remove_change(1) if till.hand.has(1) else till.add_change(1)
				if till.give_change() not in ["short", "over"] or till.step != "change" and till.in_hand() < till.change_due():
					wrong.append(["a penny out", a, b])
		till.close()
		if game.money != before:
			game.money = before
	_check("sums of prices with cents are exact", wrong.is_empty(), str(wrong.slice(0, 4)))
	# A whole sale in cents through the shop, and on the card reader.
	for method in ["cash", "card"]:
		await _quiet_shop(9)
		for i in game.stock.size():
			game.stock[i].price = 2475 + i * 1001
		flow.stock = game.stock
		var before: int = game.money
		flow._force_job({"type": "buy", "count": 2, "method": method})
		flow.skip()
		flow.skip()
		till.ring_up(0)
		till.ring_up(1)
		var sum: int = till.price_sum()
		_check("the total shows its cents (%s)" % method, till.total == sum and sum % D != 0 and Ui.money(sum).contains("."), Ui.money(sum))
		if method == "card":
			var reader: Control = till.reader
			await _until(func(): return reader.is_ready() if reader.has_method("is_ready") else reader.is_open())
			await _frames(30)
			for digit in str(sum):
				reader.press(digit)
			_check("a card total is typed as its digits, and the point puts itself in", reader.entered() == sum, "%d for %d" % [reader.entered(), sum])
		for i in 60:
			if flow.stage == "done":
				break
			till.auto_step()
		_check("and that is what the shop earns (%s)" % method, flow.stage == "done" and game.money == before + sum + flow.tip_on(sum),
			"%d -> %d, %s" % [before, game.money, flow.stage])

func _word_of_mouth() -> void:
	print("word of mouth")
	var rng := RandomNumberGenerator.new()
	var sizes := []
	for rating in [5, 25, 50, 75, 90, 100]:
		var total := 0
		for i in 50:
			total += Days.normal_jobs(rng, [], 1000 * D, 1, [], rating).size()
		sizes.append(total / 50)
	_check("a better name brings more people in", sizes == [3, 4, 6, 9, 12, 14], str(sizes))
	await _quiet_shop(8)
	game.sour = 0
	game.reputation = 90.0
	var lost_one: float = game.rate(0.0)
	var won_one: float = game.rate(100.0)
	_check("near the top one bad visit undoes many good ones", lost_one < -4.0 and won_one > 0.0 and won_one < 1.0,
		"%.2f %.2f" % [lost_one, won_one])
	# An insult is talked about, and the next costs more.
	game.money = 3000 * D
	var spec := {"type": "sell", "case": "d_crystal", "carats": 0.3}
	var lost := []
	for i in 3:
		game.reputation = 60
		_call(spec, "dia_natural", "Mabel")
		var low: int = flow.barter.haggle.low
		flow.barter.set_offer(low)
		flow.barter.send()
		lost.append(flow.barter.haggle.stars)
		flow.barter.no_deal()
	_check("each insult soon after another costs more", lost == [-10, -13, -16] and game.sour == 3 * Barter.TALK,
		"%s %d" % [lost, game.sour])
	game.reputation = 40
	_check("and visitors are harder to please while people talk", flow._mood() == Rating.TALKED_ABOUT)
	_check("which keeps people away too", Days.normal_jobs(flow.rng, [], 1000 * D, 1, [], 100, Barter.talk(game.sour)).size()
		== Days.day_count([], 1, 100.0) - Barter.talk(game.sour))
	flow.end_day()
	_check("talk dies down overnight", game.sour == 3 * Barter.TALK - 1, str(game.sour))
	game.sour = 0

# ---------------------------------------------------------------- the growing shop

## A fresh shop on a normal day with the door open.
func _fresh_day(day := 6) -> void:
	game.reset()
	game.sound = false
	game.day = day
	flow.start_day()
	flow.open_door()
	await _frames(2)

## Lets the cutting desk finish with this score.
func _cut(score: float) -> void:
	main.cutting.auto_finish(score)
	for i in 600:
		if flow.desk.task.is_empty():
			break
		await process_frame

func _buy(count := 1) -> void:
	flow._force_job({"type": "buy", "count": count, "method": "card"})

## Rings up the buyer at the counter.
func _sell_to_them() -> void:
	for i in 20:
		if flow.stage == "done":
			break
		flow.skip()

func _look_and_call(spec: Dictionary, kind: String) -> void:
	flow._force_job(spec)
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict(kind)

## Plays the haggle on screen to its end, paying about what they hope for.
func _haggle_out() -> void:
	for i in 8:
		if flow.stage != "haggle":
			return
		flow.barter.auto_step()

## Turns the stone down, whether there is a card up or only the speech box.
func _say_no() -> void:
	if flow.stage == "haggle":
		flow.barter.no_deal()
	else:
		flow.refuse_offer()

## A customer's stone called, with this name (and so this temperament) if one is given.
func _call(spec: Dictionary, kind: String, who := "") -> void:
	flow._force_job(spec)
	if who != "":
		flow.job["person"] = flow.job.person.duplicate()
		flow.job.person["name"] = who
	flow.accept_look()
	flow.open_loupe()
	flow.open_verdict()
	flow.give_verdict(kind)

func _bartering() -> void:
	print("bartering")
	var ruby := {"type": "sell", "case": "r_silk", "carats": 0.5}
	await _fresh_day(9)
	game.money = 5000 * D
	game.xp = Business.LEVELS[1] - 5
	var rep: float = game.reputation
	var right: int = game.stats.right
	_call(ruby, "ruby_natural", "Mabel")
	await _frames(3)
	_check("a seller opens the card on your call", flow.stage == "haggle" and flow.barter.is_open()
		and flow.barter.haggle.resale == Gems.value("ruby_natural", 0.5) and not flow.barter.haggle.reluctant)
	_check("stars, experience and any level wait for the haggle to end", game.reputation == rep and game.money == 5000 * D
		and game.xp == Business.LEVELS[1] - 5 and game.stats.right == right and not flow.news.visible)
	_say_no()
	_check("no thank you pays for the honest look or not, as the stone is", flow.stage == "result"
		and game.reputation > rep and game.stats.right == right + 1 and flow.job.happy, str(flow.state()))

	# An insult.
	await _fresh_day(9)
	game.money = 5000 * D
	rep = game.reputation
	_call(ruby, "ruby_natural", "Cedric")
	var h: RefCounted = flow.barter.haggle
	flow.barter.set_offer(h.low)
	flow.barter.send()
	_check("an insulted proud customer says so on the card, and nothing has moved yet", h.over
		and h.result.reason == "insulted" and flow.stage == "haggle" and game.reputation == rep)
	_check("carry on", _press(flow.barter, "Carry on") and flow.stage == "result")
	_check("the insult spoils their visit, right call or not", h.stars < 0 and flow.result.score < 60.0
		and is_equal_approx(flow.result.moved, game.reputation - rep), "%.1f %.1f %d" % [flow.result.score, game.reputation, h.stars])
	_check("the result card says why", _has_line_with("Haggling: word gets round"))
	_check("they leave cross, and no money changes hands", not flow.job.happy and game.money == 5000 * D)

	# Sent off with a thank-you only if you were polite about it.
	var fake := {"type": "sell", "case": "d_moiss", "carats": 0.5}
	await _fresh_day(9)
	game.money = 5000 * D
	_call(fake, "moissanite", "Mabel")
	_check("a cheap stone can still be haggled for", flow.stage == "haggle", str(flow.state()))
	_say_no()
	_check("declining politely earns the honest fee", game.money == 5000 * D + Days.HONEST_FEE, str(game.money))
	await _fresh_day(9)
	game.money = 5000 * D
	_call(fake, "moissanite", "Mabel")
	flow.barter.set_offer(flow.barter.haggle.low)
	flow.barter.send()
	_say_no()
	_check("declining after a cheeky offer does not", game.money == 5000 * D and not flow.job.happy, str(game.money))

	# An appraisal customer who would sell.
	var look := {"type": "appraise", "case": "r_silk", "carats": 0.5, "willing": true}
	await _fresh_day(9)
	game.money = 5000 * D
	var money: int = game.money
	rep = game.reputation
	_call(look, "ruby_natural", "Mabel")
	await _frames(3)
	_check("after the call they can be asked", flow.stage == "offer" and _has_button(flow.dialog, "Make an offer")
		and _has_button(flow.dialog, "Just the appraisal"), str(flow.state()))
	_check("before the fee, the stars or the answer", game.money == money and game.reputation == rep
		and not flow.result_card.visible)
	_press(flow.dialog, "Just the appraisal")
	_check("just the appraisal pays the fee", flow.stage == "result" and game.money == money + flow.fee()
		and game.reputation > rep, str(flow.state()))
	await _fresh_day(9)
	game.money = 5000 * D
	_call(look, "ruby_natural", "Mabel")
	_press(flow.dialog, "Make an offer")
	_check("make an offer opens the card for someone who did not mean to sell", flow.stage == "haggle"
		and flow.barter.haggle.reluctant and game.money == 5000 * D, str(flow.state()))
	_haggle_out()
	var paid: int = flow.job.get("offer", 0)
	_check("a deal pays the price and the fee, and keeps the stone", paid > 0
		and game.money == 5000 * D - paid + flow.fee() and game.safe.size() == 1, "%d, paid %d" % [game.money, paid])
	await _fresh_day(9)
	game.money = 5000 * D
	_call(look, "ruby_synth", "Mabel")
	_check("a wrong call is offered for just the same", flow.stage == "offer" and game.money == 5000 * D)
	_press(flow.dialog, "Make an offer")
	_say_no()
	_check("and only then is sorry paid", game.money == 5000 * D - Days.SORRY, str(game.money))
	await _fresh_day(9)
	game.money = 0
	_call(look, "ruby_natural")
	_check("nobody is asked when the till could not pay", flow.stage == "result" and game.money == flow.fee())

	# About one in three would sell.
	await _fresh_day(9)
	flow.willing_share = Days.WILLING
	var would := 0
	for i in 600:
		would += 1 if flow._prepare({"type": "appraise", "case": "r_silk", "carats": 0.5}).willing else 0
	_check("about one appraisal customer in three would sell", would > 140 and would < 260, str(would))
	flow.willing_share = 0.0
	_check("never during the lessons or unasked", not flow._prepare({"type": "appraise", "case": "r_silk"}).willing)

	# Whatever takes the job away takes the card with it.
	await _fresh_day(9)
	game.money = 5000 * D
	_call(ruby, "ruby_natural")
	_buy(1)
	_check("another customer closes the card", not flow.barter.is_open())
	_call(ruby, "ruby_natural")
	flow.show_title()
	_check("so does leaving for the title", not flow.barter.is_open())
	await _fresh_day(9)
	game.money = 5000 * D
	_call(ruby, "ruby_natural")
	_check("a day with a haggle in it can be finished", await _finish_day() and not flow.barter.is_open())

## Claws pressed until each reaches the ring, the stone set down level.
func _set_well() -> void:
	var bench: Control = main.bench
	bench.advance(bench.ROCK_TIME * 0.5)
	bench.press_button("act")
	while bench.view == "prongs":
		var at: int = bench.prong
		bench.press(Vector2.INF, "button")
		while bench.pressing and bench.pushes[at] < 1.0:
			bench.advance(0.01)
		bench.release("button")
	while bench.view == "melee":
		for i in bench.melee.size():
			if bench.melee[i] == null:
				bench.pointer = -PI / 2.0 + TAU * i / bench.melee.size()
				break
		bench.press(Vector2.INF, "button")

func _jeweling() -> void:
	print("the jeweler's bench")
	var bench: Control = main.bench
	await _fresh_day(9)
	game.money = 5000 * D
	await _frames(3)
	_check("with nothing in the safe the row has no Bench button", not flow.bar.buttons.bench.visible)
	_call({"type": "sell", "case": "s_silk", "carats": 0.8}, "sap_natural", "Mabel")
	_haggle_out()
	var paid: int = flow.job.get("offer", 0)
	_check("a stone bought goes in the safe, with no profit yet", paid > 0 and game.safe.size() == 1
		and game.money == 5000 * D - paid, "%d, paid %d" % [game.money, paid])
	flow.carry_on()
	var stone: Dictionary = game.safe[0]
	stone.chipped = false
	var scrap: int = stone.scrap
	await _frames(3)
	_check("the bench has a button", flow.has_station("bench") and flow.bar.buttons.bench.visible)
	flow.bar.buttons.bench.pressed.emit()
	await _frames(3)
	_check("which takes you to it", flow.queue.station == "bench" and flow.jeweler.is_open() and bench.visible
		and bench.view == "tray", str(flow.state()))
	var money: int = game.money
	bench.press_button("set:" + stone.id)
	for i in 4:
		bench.press_button("act")
	_check("four claws bent back free the stone, and the old setting melts into the pot",
		stone.out and game.metal == scrap and scrap > 0 and bench.view == "clean", "%s %d" % [bench.view, game.metal])
	for i in 20:
		if bench.view == "clean":
			bench.press_button("act")
	_check("rubbed clean, it is ready for a mount", stone.clean and bench.view == "mount", bench.view)
	bench.press_button("make:ring")
	var cash: int = Jewelry.cost("ring") - scrap
	_check("the mount is paid for from the pot first", bench.view == "seat" and game.metal == 0
		and game.money == money - cash, "%d %d" % [game.money, game.metal])
	bench.press_button("back")
	_check("taken off unfinished, it is all given back", game.money == money and game.metal == scrap
		and game.safe.size() == 1)
	bench.press_button("set:" + stone.id)
	bench.press_button("make:ring")
	var places: int = flow.capacity()
	var had: int = game.stock.size()
	_set_well()
	var rings: Array = game.stock.filter(func(p): return p.has("set"))
	_check("a stone set down level with every claw just right is a perfect ring", bench.view == "done"
		and rings.size() == 1 and rings[0].percent == 100 and rings[0].quality == "superb"
		and rings[0].price == Jewelry.price("ring", stone, 100), "%s %s" % [bench.view, rings])
	_check("it is in the counters and the stone is out of the safe", game.safe.is_empty()
		and game.stock.size() == mini(had + 1, places) and game.money == money - cash)
	_check("costing the stone and the mount", rings[0].paid == paid + Jewelry.cost("ring"), str(rings[0]))
	bench.press_button("done")
	_check("leaving goes back to the counter", not flow.jeweler.is_open() and not bench.visible
		and flow.queue.station == "register", str(flow.state()))

	# It sells on top of what a buyer came for.
	var ring: Dictionary = rings[0]
	_buy(1)
	_check("a buyer takes your piece as well as theirs", flow.job.items.size() == 2
		and flow.job.items.any(func(p): return p.id == ring.id), str(flow.job.items))
	var total := 0
	for item in flow.job.items:
		total += item.price
	money = game.money
	_sell_to_them()
	_check("and pays its price at the register", game.money >= money + total
		and not game.stock.any(func(p): return p.id == ring.id), "%d -> %d, %d" % [money, game.money, total])

	# Full counters never lose a piece.
	await _fresh_day(9)
	game.money = 5000 * D
	flow._fill_stock(flow.capacity())
	var before: Array = game.stock.map(func(p): return p.id)
	flow.dev_command("stone:s_silk:0.8")
	flow.dev_command("set:halo:30")
	var halo: Array = game.stock.filter(func(p): return p.has("set"))
	_check("a rough setting pays its percentage", halo.size() == 1 and halo[0].percent == 30
		and halo[0].price == Gems.value("sap_natural", 0.8) + Jewelry.added("halo",
		{"truth": "sap_natural", "carats": 0.8}, 30) or (halo.size() == 1 and halo[0].price < Jewelry.price("halo",
		{"truth": "sap_natural", "carats": 0.8}, 100)), str(halo))
	_check("in full counters a ready-made piece makes way and waits", game.stock.size() == flow.capacity()
		and game.waiting.size() == 1 and before.has(game.waiting[0].id), str(game.waiting))
	var waited: String = game.waiting[0].id
	_buy(1)
	_sell_to_them()
	_check("and moves back in when something sells", game.waiting.is_empty()
		and game.stock.any(func(p): return p.id == waited), str(game.waiting))

	# Nothing to pay with: the stone can always be sold.
	await _fresh_day(9)
	flow.dev_command("stone:r_silk:0.5")
	game.money = 0
	game.safe[0].out = true
	game.safe[0].clean = true
	game.safe[0].chipped = false
	flow.go("bench")
	bench.press_button("set:" + game.safe[0].id)
	_check("with an empty register no mount can be made", bench.view == "mount" and not bench.press_button("make:ring"),
		bench.view)
	bench.press_button("loose:" + game.safe[0].id)
	_check("but the stone always sells loose", game.safe.is_empty() and game.money == Gems.value("ruby_natural", 0.5),
		str(game.money))
	flow.jeweler.close()

	# A fake set is sold as what it is.
	await _fresh_day(9)
	game.money = 500 * D
	flow.dev_command("stone:r_filled:1.0")
	flow.dev_command("set:ring:100")
	var filled: Array = game.stock.filter(func(p): return p.has("set"))
	_check("a filled ruby in a ring is called one", filled.size() == 1 and filled[0].name.contains("filled ruby"), str(filled))

	# After closing.
	await _fresh_day(9)
	game.money = 5000 * D
	flow.dev_command("stone:s_silk:0.8")
	var closed: bool = await _finish_day()    # skipping may buy more on the way
	var held: int = game.safe.size()
	_check("the day closes with stones in the safe", closed and held >= 1, str(flow.state()))
	_check("and the day's card offers the bench", _press(flow.summary_card, "Jeweler's bench") and flow.jeweler.is_open()
		and not flow.summary_card.visible)
	bench.do_step()
	for i in 6:
		if flow.jeweler.is_open() and bench.view != "done":
			bench.do_step()
	_check("a piece can be made then", bench.view == "done" and game.safe.size() == held - 1,
		"%s %d of %d" % [bench.view, game.safe.size(), held])
	bench.press_button("done")
	_check("and the day's card comes back", not flow.jeweler.is_open() and flow.summary_card.visible
		and flow.mode == "summary")

	# The safe, the pot and what waits are saved, in whole cents.
	var saved: Node = _loaded({"version": 3, "day": 9, "money": 100, "started": true, "metal": 500,
		"safe": [{"id": "x1", "species": "ruby", "truth": "ruby_natural", "carats": 0.5, "paid": 900, "tint": "c8143c",
			"old": "gold", "scrap": 800, "chipped": false, "out": false, "clean": false, "recut": -1}],
		"waiting": [{"id": "x2", "kind": "ring", "species": "ruby", "price": 9000, "name": "Rosie ruby ring", "set": "ring",
			"percent": 80, "paid": 3000}]})
	_check("a save keeps the safe, the pot and what waits", saved.safe.size() == 1 and saved.safe[0].paid == 900
		and typeof(saved.safe[0].scrap) == TYPE_INT and saved.metal == 500 and saved.waiting.size() == 1
		and typeof(saved.waiting[0].percent) == TYPE_INT, "%s %s" % [saved.safe, saved.waiting])
	saved.free()

## A day at the wheel: a cutting station, a cut learned, money to spare, and nobody else about.
func _digging(day := 9, cuts := ["cabochon"]) -> void:
	await _quiet_shop(day)
	game.tools = ["desk", "dops"]
	game.learned = cuts.duplicate()
	game.xp = Business.LEVELS[2]    # level 3: the wheel's harder cuts are open
	game.level = 3
	game.money = 2000 * D
	game.rocks = []
	game.bag = {}
	game.safe = []
	game.prospect_day = 0
	game.prospect_met = false
	flow.sync_shop()

## Cuts whatever rock the screen is on, to this score.
func _wheel(score: float) -> void:
	main.rocks.do_step()    # "Cut it" (and the cut, when there is more than one)
	if main.rocks.view == "cuts":
		main.rocks.do_step()
	await _cut(score)

func _prospector() -> void:
	print("the prospector's bag of rocks")
	var screen: Control = main.rocks
	var prospect: RefCounted = flow.prospect

	# Who he comes to, and when.
	await _digging()
	_check("he calls on a shop with a wheel, a cut and money", prospect.eligible())
	for case in [["before day %d" % Rocks.FIRST_DAY, "day", 6], ["without the cutting desk", "tools", []],
			["before a cut is learned", "learned", []], ["on a thin register", "money", Rocks.NEEDS - D]]:
		var was = game.get(case[1])
		game.set(case[1], case[2])
		_check("not %s" % case[0], not prospect.eligible())
		game.set(case[1], was)
	var jobs: Array = [{"type": "buy"}, {"type": "buy"}]
	prospect.schedule(jobs)
	_check("the first time he only fixes a day", jobs.size() == 2 and game.prospect_day == 10, str(game.prospect_day))
	game.day = 10
	prospect.schedule(jobs)
	_check("and on it he is one more, never the first through the door",
		jobs.size() == 3 and jobs[0].type == "buy" and jobs.any(func(j): return j.type == "bag"), str(jobs))
	_check("he is still due until he has been dealt with", game.prospect_day == 10)

	# Buying.
	await _digging()
	for role in Business.ROLE_ORDER:
		flow.dev_command("hire:" + role)
	flow._force_job({"type": "bag"})
	_check("he waits at the cutting station", flow.queue.station == "cut" and flow.job.type == "bag"
		and flow.stage == "greet" and flow.job.person.name == "Dusty", "%s %s %s" % [flow.queue.station, flow.stage, flow.job])
	_check("no employee buys for you", flow.team.helper(flow.job).is_empty())
	_check("he says the price before anything is paid", _has_text(flow.dialog.bubble, Ui.money(Rocks.BAG_PRICE)))
	var money: int = game.money
	var stars: float = game.reputation
	_check("Buy the bag", _press(flow.dialog, "Buy the bag"))
	_check("the bag is paid for and in hand", game.money == money - Rocks.BAG_PRICE and game.rocks.size() == Rocks.BAG_SIZE
		and game.bag == {"paid": Rocks.BAG_PRICE, "worth": 0}, "%d %d %s" % [game.money, game.rocks.size(), game.bag])
	_check("the rocks have ids of their own", game.rocks.map(func(r): return r.id).reduce(func(a, id): return a + [id] if not id in a else a, []).size() == Rocks.BAG_SIZE)
	_check("he is not due again for a few days", game.prospect_day - game.day >= Rocks.GAP[0]
		and game.prospect_day - game.day <= Rocks.GAP[1])
	_check("no second bag while this one is unopened", not prospect.eligible())
	_check("he is not a review", game.reputation == stars)

	# Saying no, and giving up.
	await _digging()
	flow._force_job({"type": "bag"})
	money = game.money
	_check("No, thank you", _press(flow.dialog, "No, thank you") and game.money == money and game.rocks.is_empty()
		and game.reputation == stars)
	await _digging()
	flow._force_job({"type": "bag"})
	stars = game.reputation
	flow.give_up(flow.queue.head("cut"))
	_check("if he gives up waiting the shop's name does not suffer", game.reputation == stars and flow.queue.gave_up == 0
		and flow.queue.head("cut").is_empty())
	await _digging()
	flow._force_job({"type": "bag"})
	game.money = Rocks.BAG_PRICE - D
	flow._say_greet()
	var buy: Array = flow.dialog.buttons.filter(func(b): return b.text == "Buy the bag")
	_check("he cannot be paid with money you do not have", buy.size() == 1 and buy[0].disabled)
	flow.prospect.buy()
	_check("and nothing is taken", game.money == Rocks.BAG_PRICE - D and game.rocks.is_empty())

	# Polishing and cutting, with a bag of known rocks.
	await _digging(9, ["cabochon", "step"])
	flow.dev_command("rocks:dud,small,good,great,good")
	_check("the wheel offers the bag", prospect.waiting() and flow.go("cut") or flow.queue.station == "cut")
	_check("the bag opens at the wheel", prospect.open() and screen.visible and screen.view == "tray")
	_check("an unpolished rock shows nothing", _has_text(screen, "A dirty rock") and not _has_text(screen, "rough"))
	screen.pick(game.rocks[0].id)
	_check("it is to be polished", screen.view == "polish" and screen.dirt() == 1.0)
	screen.press(screen.board.centre(), "pointer")
	for i in 40:
		screen.drag(screen.board.centre() + Vector2(8, 0), Vector2(8, 0))
	screen.release("pointer")
	_check("rubbing takes the dirt off where you rub", screen.view == "polish" and screen.dirt() < 0.95 and screen.dirt() > 0.3, str(screen.dirt()))
	screen.press(Vector2.INF, "button")
	for i in 400:
		screen.advance(0.05)
	_check("and holding the button finishes it: a dud is only a rock", screen.view == "dud" and game.rocks.size() == 4, screen.view)
	screen.do_step()
	screen.do_step()    # pick the next
	screen.do_step()    # polish it
	_check("a gem shows itself", screen.view == "reveal" and game.rocks[0].polished and _has_text(screen, "rough"), screen.view)
	var rock: Dictionary = game.rocks[0].duplicate()
	screen.do_step()
	_check("with two cuts learned it asks which", screen.view == "cuts")
	screen.cut_with("step")
	_check("and goes to the wheel", main.cutting.is_open() and not screen.visible)
	flow.desk.on_cancelled()
	main.cutting.close()
	_check("walking away from the wheel leaves it rough", screen.visible and game.rocks.size() == 4 and game.safe.is_empty())
	screen.cut_with("step")
	await _cut(0.8)
	var worth := Rocks.worth(rock.tier, "step", 80)
	_check("an 80% cut is worth 80% of a perfect one", game.safe.size() == 1 and int(game.safe[0].worth) == worth
		and worth == Cents.whole(Rocks.full_worth(rock.tier, "step") * 0.8), "%d %s" % [worth, game.safe])
	_check("it is a real stone in the safe, loose", Jewelry.loose(game.safe[0]) == worth and game.safe[0].truth == Rocks.TRUTH[rock.species])
	_check("and the tally counts it", game.bag.worth == worth and game.rocks.size() == 3 and screen.view == "cut")
	for percent in [0, 25, 50, 80, 100]:
		_check("the percentage rule at %d%%" % percent, Rocks.worth("great", "cabochon", percent)
			== Cents.whole(percent * Rocks.full_worth("great", "cabochon") / 100.0))
	_check("a harder cut is worth more", Rocks.full_worth("good", "brilliant") > Rocks.full_worth("good", "cabochon"))

	# A hired cutter may do it.
	flow.dev_command("hire:cutter")
	screen.do_step()    # back to the bag
	screen.do_step()
	screen.do_step()
	var safe: int = game.safe.size()
	_check("with a cutter about, they are offered", screen.view == "reveal" and _has_button(screen, "Hand it to"))
	_check("and their cut counts the same way", _press(screen, "Hand it to") and screen.view == "cut"
		and game.safe.size() == safe + 1 and game.safe[-1].cut == "step", "%s %s" % [screen.view, game.safe])

	# The rest of the bag, then the tally.
	for i in 40:
		if screen.view == "tally":
			break
		if screen.view in ["reveal", "cuts"]:
			await _wheel(0.6)
		else:
			screen.do_step()
	var total := 0
	for s in game.safe:
		total += int(s.worth)
	_check("the tally says what was paid and what it came to", screen.view == "tally" and game.rocks.is_empty()
		and game.bag.worth == total and _has_text(screen, "You paid %s." % Ui.money(Rocks.BAG_PRICE))
		and _has_text(screen, Ui.money(total)), "%s %s %d" % [screen.view, game.bag, total])
	_check("Done puts the bag away", _press(screen, "Done") and not screen.visible and game.bag.is_empty() and not prospect.waiting())

	# The stone sets and sells like any other.
	var stone: Dictionary = game.safe[0]
	var loose := Jewelry.loose(stone)
	money = game.money
	var piece := Jewelry.piece(stone, "ring", 1.0, {}, "t1")
	_check("set in a ring it is worth more than loose", piece.price == loose + Jewelry.full_added("ring", stone) and piece.price > loose)
	_check("and the trade goes by its cut, not by its weight", Business.trade_price(piece) == loose + Cents.whole((piece.price - loose) * 0.5))
	flow.jeweler.sell_loose(stone.id)
	_check("or sells loose for what its cut made it", game.money == money + loose, "%d" % (game.money - money))

	# Mid-day, a polished rock and a cut stone go back with the morning; between days they are kept.
	await _digging()
	flow.dev_command("rocks:good,great")
	flow.go("cut")
	prospect.open()
	screen.pick(game.rocks[0].id)
	screen.do_step()
	_check("the day does not end over an open bag", screen.view == "reveal")
	flow.queue.closing = 0.1
	flow.queue.process(1.0)
	_check("closing waits for it", flow.mode == "job")
	screen.close()
	prospect.close()
	var saved: Dictionary = flow._shop_now(true)
	_check("the bag is part of what a day changes", saved.has("rocks") and saved.has("bag") and saved.has("prospect_day"))
	var path := "user://gem_dandy_test_rocks.json"
	var script := GDScript.new()
	script.source_code = FileAccess.get_file_as_string("res://core/game.gd").replace("user://gem_dandy.json", path)
	script.reload()
	var kept: Node = script.new()
	kept.rocks = [{"id": "s9", "tier": "good", "species": "ruby", "carats": 0.8, "polished": true}]
	kept.bag = {"paid": Rocks.BAG_PRICE, "worth": 90 * D}
	kept.safe = [Rocks.stone(kept.rocks[0], "cabochon", 80, Color.RED)]
	kept.save_game()
	var back: Node = script.new()
	back.load_game()
	_check("rocks, tally and cut stones come back from a save", back.rocks.size() == 1 and back.rocks[0].polished
		and back.bag == kept.bag and Jewelry.loose(back.safe[0]) == Rocks.worth("good", "cabochon", 80),
		"%s %s %s" % [back.rocks, back.bag, back.safe])
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	kept.free()
	back.free()
	game.rocks = []
	game.bag = {}
	game.safe = []

## Loads `data` with the real loading code, pointed at a file of its own.
func _loaded(data: Dictionary) -> Node:
	var path := "user://gem_dandy_test_old.json"
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(JSON.stringify(data))
	file.close()
	var script := GDScript.new()
	script.source_code = FileAccess.get_file_as_string("res://core/game.gd").replace("user://gem_dandy.json", path)
	script.reload()
	var node: Node = script.new()
	node.load_game()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	return node

func _old_save() -> void:
	print("an old save")
	# Before coins (version 2) money was in whole dollars; since then it is in cents.
	for version in [2, 3]:
		var stock := [{"id": "s1", "kind": "ring", "species": "ruby", "price": 75, "name": "Rosie ruby ring"}]
		var dollars: Node = _loaded({"version": version, "day": 6, "money": 1234, "reputation": 50, "stock": stock, "xp": 100, "level": 1,
			"started": true})
		_check("a save of version %d keeps its money and prices" % version, Ui.money(dollars.money) == ("$1,234" if version == 2 else "$12.34")
			and Ui.money(dollars.stock[0].price) == ("$75" if version == 2 else "$0.75"), "%s %s" % [dollars.money, dollars.stock])
		dollars.free()
	var path := "user://gem_dandy_test_old.json"
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(JSON.stringify({"day": 9, "money": 777, "reputation": 61, "upgrades": ["sidecases"],
		"stats": {"right": 4, "wrong": 1, "sales": 7}, "sound": false, "started": true}))
	file.close()
	# The real loading code, pointed at a file of its own.
	var script := GDScript.new()
	script.source_code = FileAccess.get_file_as_string("res://core/game.gd").replace("user://gem_dandy.json", path)
	script.reload()
	var old: Node = script.new()
	old.load_game()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	_check("a save from before stage two loads, its dollars still dollars", old.day == 9 and old.money == 777 * D and old.reputation == 61
		and old.upgrades == ["sidecases"] and old.started)
	_check("with credit for work done, and nothing else yet", old.xp == 150 and old.level == 2 and old.stock.is_empty()
		and old.staff.is_empty() and old.learned.is_empty() and old.tools.is_empty() and old.expansion == 1)
	game.reset()
	game.sound = false
	for field in ["day", "money", "reputation", "upgrades", "xp", "level", "stock", "next_piece", "started"]:
		game.set(field, old.get(field))
	old.free()
	flow.start_day()
	_check("and its counters get a starter set", flow.stock.size() == 12, str(flow.stock.size()))
	await _frames(2)

func _stock() -> void:
	print("stock")
	await _fresh_day()
	var ids := {}
	var names := {}
	for piece in game.stock:
		ids[piece.id] = true
		names[piece.name] = true
	_check("a new shop starts with full counters, no two pieces alike",
		game.stock.size() == 8 and ids.size() == 8 and names.size() == 8)
	_buy(2)
	var asked: Array = flow.job.items.map(func(it): return it.id)
	_sell_to_them()
	_check("sold pieces leave the counters for good",
		game.stock.size() == 6 and game.stock.filter(func(it): return asked.has(it.id)).is_empty(), str(game.stock.size()))
	flow.end_day()
	_check("the summary says there are empty places", flow.mode == "summary")
	flow.next_day()
	_check("nobody refills them after the lessons", game.stock.size() == 6, str(game.stock.size()))
	game.stock = []
	flow.start_day()
	_check("a sold-out shop opens empty", game.stock.is_empty())
	flow.open_door()
	_buy(2)
	_check("a buyer finds nothing", flow.job.items.is_empty() and flow.stage == "greet", str(flow.state()))
	game.reputation = 70.0
	var at: int = flow.job_index
	_check("and leaves disappointed", _press(flow.dialog, "Sorry") and game.reputation < 70.0
		and flow.job_index == at + 1 and flow.day_log.any(func(e): return e.text.contains("empty")), str(flow.state()))
	game.stock = [Business.cut_piece("ruby", "cabochon", 0.8, game.piece_id())]
	_buy(2)
	_check("buyers only ask for what is there", flow.job.items.size() == 1 and flow.job.items[0].id == game.stock[0].id)
	game.stock = [Business.cut_piece("ruby", "cabochon", 0.8, "twin1"),
		Business.cut_piece("ruby", "cabochon", 0.8, "twin2")]
	_buy(1)
	flow.fetch_item("twin2" if flow.job.items[0].id == "twin1" else "twin1")
	_check("either of two identical pieces will do", flow.stage == "checkout", str(flow.state()))
	_sell_to_them()
	_check("and the one taken is the one that goes", game.stock.size() == 1)
	game.day = 3
	game.stock = []
	flow.start_day()
	_check("during the lessons Mr. Opal fills the counters each morning", game.stock.size() == 8)
	await _frames(2)

func _has_line(text: String) -> bool:
	return flow.result.lines.any(func(l): return l.text == text)

## The last money line of a deal is what it came to, the laboratory's fee included.
func _deal_totals() -> void:
	print("what a deal came to")
	await _fresh_day()
	game.money = 500 * D
	_look_and_call({"type": "sell", "case": "r_unsure", "carats": 0.2}, "lab")
	_check("a small stone after a $30 laboratory fee", flow.stage == "haggle" and game.money == 470 * D, str(flow.state()))
	_haggle_out()
	_check("and the stone in the safe", game.safe.size() == 1 and _has_line_with("It is in your safe"),
		str(flow.result.lines.map(func(l): return l.text)))
	_check("the day's log shows the fee, not the price, as money gone",
		flow.day_log.back().text.ends_with("-" + Ui.money(Days.LAB_FEE)), flow.day_log.back().text)
	_press(flow.result_card, "Sell it loose")
	var lost: int = 500 * D - game.money
	var shown: Array = flow.result.lines.filter(func(l): return l.text.ends_with("you lost %s." % Ui.money(lost)))
	_check("sold loose it is a loss, fee and all, said in red", lost > 0 and shown.size() == 1 and shown[0].color == Style.RED,
		"%d %s" % [game.money, str(flow.result.lines.map(func(l): return l.text))])
	_check("with no talk of making money", not flow.result.lines.any(func(l): return l.text.contains("you made")))
	_look_and_call({"type": "sell", "case": "r_unsure", "carats": 0.2}, "lab")
	_say_no()
	_check("saying no nets the fee against the thank-you", _has_line("You lost $10.")
		and flow.day_log.back().text.ends_with("-$10"), flow.day_log.back().text)
	game.money = 3000 * D
	var money: int = game.money
	_look_and_call({"type": "sell", "case": "s_golden", "carats": 1.0}, "lab")
	_haggle_out()
	_press(flow.result_card, "Sell it loose")
	var won: int = game.money - money
	_check("a deal that still pays says so, after the fee", won > 0 and _has_line_with("you made %s." % Ui.money(won)),
		str(flow.result.lines.map(func(l): return l.text)))

func _levels_and_office() -> void:
	print("levels and the office")
	await _fresh_day()
	game.xp = Business.LEVELS[1] - 5
	_buy(1)
	_sell_to_them()
	_check("a sale earns experience and reaches level 2", game.level == 2 and game.xp == Business.LEVELS[1] + 5,
		"%d %d" % [game.level, game.xp])
	_check("the level-up is celebrated with its news", flow.news.visible and flow.news.text.text.contains("cutting desk"))
	flow.end_day()
	_check("the summary has no shop list, but a way to the office",
		not _press(flow.summary_card, "Soft rug") and _press(flow.summary_card, "Open the office"))
	_check("the office covers the summary", main.office.is_open() and not flow.summary_card.visible)
	game.money = 1000 * D
	main.office.upgrade_requested.emit("rug")
	_check("the office buys shop upgrades through the flow", "rug" in game.upgrades and game.money == 750 * D)
	main.office.close()
	_check("closing it brings the summary back", flow.summary_card.visible and flow.mode == "summary")
	flow.show_title()
	_check("the title can visit the office too", _press(flow.title_card, "Office") and main.office.is_open()
		and not flow.title_card.visible)
	main.office.close()
	_check("and comes back", flow.title_card.visible and flow.mode == "title")
	await _frames(2)

func _lessons_at_the_desk() -> void:
	print("lessons")
	await _fresh_day()
	flow.end_day()
	game.xp = Business.LEVELS[1]
	game.level = 2
	game.tools = ["desk", "dops"]
	game.money = 1000 * D
	flow.open_office("desk")
	var fee: int = Business.CUTS.step.lesson
	main.office.lesson_requested.emit("step")
	_check("a lesson opens the desk and takes its fee",
		main.cutting.is_open() and not main.office.is_open() and game.money == 1000 * D - fee, str(flow.state()))
	await _cut(0.2)
	_check("a fail teaches nothing", not "step" in game.learned and flow.desk_card.visible, str(flow.state()))
	_check("and is tried again free", _press(flow.desk_card, "Try again") and main.cutting.is_open()
		and game.money == 1000 * D - fee)
	var xp: int = game.xp
	await _cut(0.9)
	_check("a pass learns the cut and earns experience", "step" in game.learned and game.xp == xp + Business.XP.lesson)
	_check("then back to the office", _press(flow.desk_card, "Back to the office") and main.office.is_open()
		and not flow.desk_card.visible)
	main.office.lesson_requested.emit("cabochon")
	main.cutting.cancel()
	_check("walking away from a lesson returns to the office", main.office.is_open() and not "cabochon" in game.learned,
		str(flow.state()))
	main.office.close()
	_check("and then to the summary", flow.summary_card.visible)
	await _frames(2)

func _own_rough() -> void:
	print("your own rough")
	game.learned = ["step"]
	game.stock = []
	game.rough = ["ruby"]
	flow.open_office("desk")
	main.office.cut_requested.emit(0)
	_check("cutting your own stone opens the desk", main.cutting.is_open() and not main.office.is_open(),
		str(flow.state()))
	var xp: int = game.xp
	await _cut(0.9)
	var piece: Dictionary = game.stock.back() if not game.stock.is_empty() else {}
	_check("the finished stone lands in the counters", game.rough.is_empty() and game.stock.size() == 1
		and piece.get("cut", "") == "step" and piece.get("quality", "") == "superb" and piece.species == "ruby",
		str(game.stock))
	_check("with experience, and back to the office", game.xp == xp + Business.XP.cut and main.office.is_open())
	game.rough = ["emerald"]
	main.office.cut_requested.emit(0)
	main.cutting.cancel()
	_check("cancelling keeps the rough", game.rough == ["emerald"] and main.office.is_open())
	game.learned = ["cabochon", "step"]
	main.office.set("chosen_cut", "")
	main.office.cut_requested.emit(0)
	_check("with two cuts and none picked, it asks", flow.desk_card.visible and not main.cutting.is_open())
	_check("and cuts the one chosen", _press(flow.desk_card, "Cabochon") and main.cutting.is_open())
	_restock()
	var money: int = game.money
	var made := Business.cut_piece("emerald", "cabochon", 0.7, "x")
	await _cut(0.7)
	_check("with full counters the trade takes it", game.stock.size() == flow.capacity()
		and game.money == money + Business.trade_price(made) and game.rough.is_empty(),
		"%d -> %d" % [money, game.money])
	main.office.close()
	await _frames(2)

func _cutting_orders() -> void:
	print("cutting orders")
	flow.next_day()
	_check("a day with the desk and a cut brings an order", flow.jobs.any(func(j): return j.type == "cut"),
		str(flow.jobs.map(func(j): return j.type)))
	flow.open_door()
	game.order_taught = false
	flow._force_job({"type": "cut", "species": "sapphire", "cut": "step"})
	await _frames(3)
	_check("the customer asks, and a pointer shows the way",
		flow.stage == "greet" and flow.pointer.text.contains("first cutting order") and flow.pointer._target != null,
		str(flow.state()))
	_check("taking the job opens the desk", _press(flow.dialog, "Take the job") and flow.stage == "cutting"
		and main.cutting.is_open())
	main.cutting.cancel()
	_check("walking away leaves the order waiting", flow.stage == "greet" and flow.dialog.visible)
	_press(flow.dialog, "Take the job")
	var money: int = game.money
	game.reputation = 60.0
	var rep: float = game.reputation
	var xp: int = game.xp
	await _cut(0.9)
	var fee := Business.service_fee("step", 0.9)
	_check("a superb cut earns its fee, stars and experience", flow.stage == "result" and game.money == money + fee
		and game.reputation > rep and game.xp == xp + Business.XP.cut,
		"%d -> %d, %s" % [money, game.money, flow.state()])
	_check("carry on", _press(flow.result_card, "Carry on"))
	flow._force_job({"type": "cut", "species": "ruby", "cut": "cabochon"})
	await _frames(3)
	_check("the second order needs no pointer", flow.pointer.text == "", flow.pointer.text)
	flow.accept_order()
	money = game.money
	rep = game.reputation
	await _cut(0.1)
	_check("a stone cut at 10% earns 10% of the fee, costs stars and upsets them", game.money == money + Business.service_fee("cabochon", 0.1)
		and game.reputation < rep and not flow.job.happy and flow.result.head == "Chipped!")
	flow.carry_on()
	flow._force_job({"type": "cut", "species": "ruby", "cut": "step"})
	await _frames(3)
	flow.accept_order()
	money = game.money
	# Back after the first facet: the desk calls it chipped, however good that facet was.
	main.cutting.close()
	flow.desk.on_finished({"score": 0.97, "quality": "chipped"})
	_check("walking off a half-cut stone pays nothing", flow.stage == "result" and game.money == money
		and not flow.job.happy and flow.result.head == "Chipped!", str(flow.state()))
	flow.carry_on()
	flow._force_job({"type": "cut", "species": "ruby", "cut": "step"})
	money = game.money
	rep = game.reputation
	_check("an order can be turned down politely", _press(flow.dialog, "No, thank you") and flow.stage == "done"
		and game.money == money and _press(flow.dialog, "Bye"))
	_check("the day still finishes", await _finish_day())

func _abandoned_till() -> void:
	print("walking away from the till")
	await _fresh_day()
	_buy(2)
	var ids: Array = flow.job.items.map(func(it): return it.id)
	flow.skip()
	flow.skip()
	var checkout: Node = main.checkout
	_check("boxes out at the till", flow.stage == "register" and checkout.is_active()
		and not ids.any(func(id): return main.shop.goods.items.has(id)), str(flow.state()))
	flow._force_job({"type": "appraise", "case": "d_garnet", "carats": 0.8})
	await _frames(3)
	_check("another job takes the boxes away and puts the pieces back", not checkout.is_active()
		and not flow.register.visible and ids.all(func(id): return main.shop.goods.items.has(id)))
	_buy(1)
	flow.skip()
	flow.skip()
	flow.show_title()
	_check("so does leaving for the title", not checkout.is_active() and not flow.register.visible)

func _member(role: String) -> Dictionary:
	for m in game.staff:
		if m.role == role:
			return m
	return {}

func _staff() -> void:
	print("hired help")
	await _fresh_day()
	game.xp = Business.LEVELS[3]
	game.level = 4
	game.tools = ["desk", "dops"]
	game.learned = ["step"]
	game.money = 1000 * D
	for role in Business.ROLE_ORDER:
		flow.dev_command("hire:" + role)
		_member(role).skill = Business.MAX_SKILL
	flow.rng.seed = 7
	var money: int = game.money
	var places: int = game.stock.size()
	_member("cashier").skill = 2
	_member("cashier").xp = 0
	_buy(2)
	var total: int = _at("register").job.items[0].price + _at("register").job.items[1].price
	_check("the cashier rings up a buyer", _at("register").stage == "staff_done" and _at("register").job.by == "cashier"
		and game.money == money + total and game.stock.size() == places - 2, str(flow.state()))
	_check("and keeps the tip, which teaches them", _member("cashier").xp > 0
		and flow.dialog.bubble.line_label.text.contains("tipped me"), "%d %s" % [_member("cashier").xp, flow.dialog.bubble.line_label.text])
	_check("and it goes in the day's log", flow.day_log.back().text.contains(_member("cashier").name))
	# Taking over from them: they stand behind you and learn twice what the same customer would have tipped.
	var learner: Dictionary = _member("cashier")
	flow.queue.reset()
	flow.go("register")
	for i in 6:    # there first
		if not flow.travelling:
			break
		flow.skip()
	var seen_to: int = flow.day_scores.size()
	_join("buy")    # (_buy would send you back to the desk and let them serve)
	_skip_browsing()
	learner.xp = 0
	var before: int = game.money
	for i in 20:
		if flow.day_scores.size() > seen_to:
			break
		flow.skip()
	var watched: int = game.money - before
	_check("watching you serve teaches them twice over", flow.day_scores.size() == seen_to + 1 and watched > 0
		and learner.xp == 2 * Business.tip("cashier", watched, flow.day_scores.back()) and learner.xp > 0,
		"%d of %d, %s" % [learner.xp, watched, str(flow.day_scores)])
	if _at("register").get("stage", "") == "done":
		flow.carry_on()
	game.reputation = 100.0
	var busy: float = flow.queue.gap()
	game.reputation = 20.0
	_check("a better name brings them closer together", flow.queue.gap() > busy * 3.0, "%.1f %.1f" % [busy, flow.queue.gap()])
	game.reputation = 40.0
	flow.go("desk")
	await _frames(2)
	var toast: Control = flow._toast
	_check("the money shows once, below the faces", toast.visible and not flow.dialog.bubble.line_label.text.contains(Ui.money(total))
		and toast.get_global_rect().position.y > main.screen_size().y * 0.55
		and toast.get_global_rect().end.y <= flow.dialog.panel.get_global_rect().position.y,
		"%s above %s" % [toast.get_global_rect(), flow.dialog.panel.get_global_rect()])
	var at: int = flow.job_index
	flow.skip()
	_check("then the next customer", flow.job_index == at + 1 or flow.mode == "summary", str(flow.state()))
	money = game.money
	flow._force_job({"type": "appraise", "case": "d_garnet", "carats": 1.0})
	_check("the appraiser reads a stone and collects the fee", _at("inspect").stage == "staff_done" and _at("inspect").job.right
		and game.money == money + flow.fee(), str(flow.state()))
	_check("saying what was called", flow.day_log.back().text.contains(Gems.kind_name("dia_natural"))
		and flow.day_log.back().text.contains(_member("appraiser").name), flow.day_log.back().text)
	money = game.money
	# Someone easygoing: an appraiser leaves a customer who hopes for over three quarters of it.
	flow._faces = load("res://flow/people.gd").PEOPLE.filter(func(p): return p.name == "Moose")
	flow.rng.seed = 8    # even the best appraiser is wrong now and then, or finds no price
	var held: int = game.safe.size()
	flow._force_job({"type": "sell", "case": "d_crystal", "carats": 0.2})
	_check("the appraiser haggles and buys on their call", _at("inspect").stage == "staff_done" and _at("inspect").job.right
		and not flow.barter.is_open() and _at("inspect").job.get("offer", 0) > 0
		and game.money == money - _at("inspect").job.offer and game.safe.size() == held + 1
		and game.safe.back().truth == "dia_natural", "%s %d %d %s" % [flow.day_log.back().text, money, game.money, game.safe])
	money = game.money
	flow._force_job({"type": "appraise", "case": "d_garnet", "carats": 1.0, "willing": true})
	_check("but never makes an offer to an appraisal customer", _at("inspect").stage == "staff_done" and not flow.barter.is_open()
		and not _at("inspect").job.has("offer") and (not _at("inspect").job.right or game.money == money + flow.fee()),    # the call itself is luck
		"%d %s" % [money, flow.state()])
	game.money = 0
	flow._force_job({"type": "sell", "case": "d_crystal", "carats": 0.2})
	_check("but never past the till", _at("inspect").stage == "staff_done" and game.money == 0
		and flow.day_log.back().text.contains("Not bought"), flow.day_log.back().text)
	money = game.money
	game.reputation = 50.0
	var rep: float = game.reputation
	flow._force_job({"type": "cut", "species": "ruby", "cut": "step"})
	_check("the cutter takes an order", _at("cut").stage == "staff_done" and _at("cut").job.by == "cutter"
		and game.money >= money + Business.service_fee("step", 0.6) and game.reputation > rep
		and not main.cutting.is_open(), str(flow.state()))
	flow._force_job({"type": "cut", "species": "ruby", "cut": "brilliant"})
	_check("but not a cut you have not learned", flow.stage == "greet", str(flow.state()))
	_member("appraiser")["on"] = false
	flow._force_job({"type": "appraise", "case": "d_garnet", "carats": 1.0})
	_check("off duty, the job is yours", flow.stage == "greet", str(flow.state()))
	game.day = 3
	_buy(1)
	_check("lessons are always yours", flow.stage == "greet", str(flow.state()))
	game.day = 7

func _wages_and_expansion() -> void:
	print("wages and a bigger shop")
	_member("appraiser")["on"] = true
	for m in game.staff:
		m.skill = 1
		m.xp = 0
	_member("cutter")["on"] = false
	flow.day_news = []
	game.money = 1000 * D
	var due := Business.wages(game.staff)
	for m in game.staff:
		m["pay"] = 0
	game.money = 5000 * D
	game.books = Ledger.fresh()
	flow.end_day()    # day 7: payday
	_check("payday pays those on duty, and Grandma", game.money == 5000 * D - due - Ledger.FAMILY_WEEK
		and flow.day_wages == due and due == Business.ROLES.cashier.wage + Business.ROLES.appraiser.wage
		and _member("cashier").pay == 0, "%d %d %s %s %s" % [game.money, flow.day_wages, game.books, flow.day_news, game.staff])
	_check("days worked bring no skill by themselves", _member("cashier").skill == 1
		and not flow.day_news.any(func(n): return "star" in n), str(game.staff))
	_check("and the first bills arrive on day 8", game.day == 8 and not (game.books.bill as Dictionary).is_empty()
		and flow.day_news.any(func(n): return n.begins_with("The bills are in")), str(game.books))
	flow.day_news = []
	var cashier: Dictionary = _member("cashier")
	flow.team.earn(cashier, Business.xp_step("cashier", 1) + Cents.DOLLAR)
	_check("tips fill the bar and bring the next star", cashier.skill == 2 and cashier.xp == Cents.DOLLAR
		and flow.day_news.size() == 1, str(cashier))
	game.staff = []
	game.tools = []
	game.learned = []
	flow.open_office("shop")
	game.expansion = 2
	main.office.changed.emit()
	main.office.close()
	flow.next_day()
	_check("a wider floor brings a customer and six more places",
		flow.jobs.size() == Days.day_count(game.upgrades, 2, flow.day_rep) and flow.capacity() == 14,
		"%d %d" % [flow.jobs.size(), flow.capacity()])
	game.expansion = 3
	flow.start_day()
	_check("the gallery more again", flow.jobs.size() == Days.day_count(game.upgrades, 3, flow.day_rep)
		and flow.capacity() == 20)
	await _frames(2)

func _stage_two_layouts() -> void:
	for size in [Vector2i(430, 850), Vector2i(1280, 720)]:
		print("growing shop, %dx%d" % [size.x, size.y])
		root.size = size
		await _frames(5)
		await _fresh_day(9)
		flow.show_title()
		await _walk("title with the office")
		game.stock = []
		flow.start_day()
		await _walk("day card, counters bare")
		game.xp = Business.LEVELS[3]
		game.level = 4
		game.tools = ["desk", "dops", "polisher"]
		game.learned = ["cabochon", "step", "oval", "cushion", "brilliant"]
		flow.open_door()
		_buy(1)
		await _walk("nothing to buy")
		_restock()
		flow._force_job({"type": "cut", "species": "sapphire", "cut": "brilliant"})
		await _walk("cutting order")
		flow.accept_order()
		await _cut(0.95)
		await _walk("cut result")
		for role in Business.ROLE_ORDER:
			flow.dev_command("hire:" + role)
		flow._force_job({"type": "sell", "case": "s_golden", "carats": 1.0})
		await _walk("appraiser's report")
		game.xp = Business.LEVELS[4] - 1
		flow.gain_xp(5)
		await _walk("level up")
		flow.day_log = []
		for i in 6:
			flow.day_log.append({"text": "Marla called Sir Pim's stone Natural sapphire, no heat signs: wrong, it was Diffusion-treated sapphire. Bought for $1,200. -$1,100", "good": -1})
		flow.end_day()
		await _walk("summary with wages and news")
		game.rough = ["emerald"]
		flow.open_office("desk")
		main.office.set("chosen_cut", "")
		main.office.cut_requested.emit(0)
		await _walk("which cut")
		flow.back_to_office("desk")
		game.learned = []
		main.office.lesson_requested.emit("cushion")
		await _cut(0.1)
		await _walk("lesson failed")
		flow.show_title()
	root.size = Vector2i(1280, 720)
	await _frames(3)

## With the real pauses: the staff work, say how it went, and the next customer comes on their own.
func _real_staff() -> void:
	print("help at work, in real time")
	game.reset()
	game.sound = false
	game.day = 6
	flow.start_day()
	flow.dev_command("hire:cashier")
	flow.jobs = [{"type": "buy", "count": 1, "method": "cash"}, {"type": "buy", "count": 1, "method": "card"}]
	flow.open_door()
	flow.breaks.plan["cashier"] = []    # no coffee in the middle of this
	var seen := {}
	var start := Time.get_ticks_msec()
	while flow.job_index < 1 and Time.get_ticks_msec() - start < 70000:    # a buyer looks round first
		seen[_at("register").get("stage", "")] = true
		await process_frame
	_check("the cashier serves and the next customer comes unprompted",
		flow.job_index == 1 and seen.has("staff") and seen.has("staff_done"), str(seen.keys()))
	flow.show_title()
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
	var screen := Rect2(Vector2.ZERO, main.screen_size())
	if flow.dialog.panel.is_visible_in_tree():
		var box: Rect2 = flow.dialog.panel.get_global_rect()
		var area: float = main.under.size.y
		var share: float = 0.36 if main.portrait() else 0.30
		_check("the choice box keeps to the bottom: " + where, area - box.position.y <= area * share + 1.0,
			"%.0f of %.0f" % [area - box.position.y, area])
		_check("and is no wider than it need be: " + where, box.size.x <= minf(480.0, screen.size.x - 8.0),
			str(box.size.x))
	for card in [flow.result_card.panel, flow.barter.panel]:
		if flow.aside.is_visible_in_tree() and card.is_visible_in_tree():
			_check("the bubble covers none of the card: " + where, not flow.aside.rect().intersects(card.get_global_rect()),
				"%s over %s" % [flow.aside.rect(), card.get_global_rect()])
	for said in [flow.dialog.bubble, flow.aside]:
		if not said.is_visible_in_tree():
			continue
		var bubble: Rect2 = said.rect()
		_check("the speech bubble is on screen: " + where, screen.grow(0.5).encloses(bubble) and bubble.position.y >= 70.0
			and bubble.size.x <= 345.0, "%s in %s" % [bubble, screen.size])
		if flow.bar.is_visible_in_tree():
			_check("and off the counter buttons: " + where, not flow.bar.buttons.values().any(func(b):
				return bubble.intersects(b.get_global_rect())), str(bubble))
		if flow.dialog.panel.is_visible_in_tree():
			_check("and off the choices: " + where, not bubble.intersects(flow.dialog.panel.get_global_rect()), str(bubble))
	if flow.stage == "register" and flow.register.panel.is_visible_in_tree() and flow.bar.is_visible_in_tree():
		var till = flow._keep_clear()
		_check("the counter buttons leave the register's screen clear: " + where, till == null
			or not flow.bar.buttons.values().any(func(b): return (till as Rect2).intersects(b.get_global_rect())), str(till))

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
		_check("two pieces for cash ask no sums", flow.register.step == "pay", flow.register.step)
		await _walk("register, two pieces paid in cash")
		flow.register.take_payment()
		flow.register.add_change(flow.register.PIECES[0])
		await _walk("register, too much on the counter")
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
		game.money = 5000 * D
		flow.give_verdict("lab")
		await _walk("haggle")
		flow.barter.set_offer(flow.barter.haggle.low)
		flow.barter.send()
		await _walk("haggle, a cheeky offer")
		_haggle_out()
		await _walk("result")
		flow._force_job({"type": "appraise", "case": "s_golden", "carats": 0.5, "willing": true})
		flow.accept_look()
		flow.open_loupe()
		flow.open_verdict()
		flow.give_verdict("lab")
		await _walk("an appraisal customer would sell")
		flow.accept_offer()
		await _walk("haggle with an appraisal customer")
		_haggle_out()
		await _walk("appraisal and purchase")
		game.money = 0
		flow._force_job({"type": "sell", "case": "s_golden", "carats": 1.0})
		flow.accept_look()
		flow.open_loupe()
		flow.open_verdict()
		flow.give_verdict("lab")
		await _walk("no money to haggle with")
		flow.refuse_offer()
		game.money = 600 * D
		main.handbook.open()
		flow.carry_on()
		await _walk("handbook beside a customer")
		main.handbook.close()
		flow.job_index = flow.jobs.size()
		flow.day_log = []
		for i in 6:
			flow.day_log.append({"text": "Sir Pim: you said Natural sapphire, no heat signs. It was Diffusion-treated sapphire. The sign: Color only on the edges. -$1,200", "good": -1})
		flow.end_day()
		await _walk("day summary")
	root.size = Vector2i(1280, 720)
	await _frames(3)

# ---------------------------------------------------------------- what the play-testers found

## Keeps what the engine complains of.
class Grumbles extends Logger:
	var lines: Array = []
	func _log_error(function: String, _file: String, _line: int, code: String, rationale: String,
			_editor_notify: bool, _error_type: int, _backtraces: Array[ScriptBacktrace]) -> void:
		lines.append("%s: %s %s" % [function, code, rationale])

## A tap as a phone sends it: the mouse events Godot makes from the finger, each just before the finger's own.
func _tap(at: Vector2) -> void:
	for pressed in [true, false]:
		var mouse := InputEventMouseButton.new()
		mouse.button_index = MOUSE_BUTTON_LEFT
		mouse.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
		mouse.pressed = pressed
		mouse.position = at
		mouse.global_position = at
		root.push_input(mouse, true)
		var touch := InputEventScreenTouch.new()
		touch.pressed = pressed
		touch.position = at
		root.push_input(touch, true)
		await _frames(1)

func _playtest_findings() -> void:
	print("play-test findings")
	var people: Script = load("res://flow/people.gd")
	var staff := []
	for role in Business.STAFF_NAMES:
		staff.append_array(Business.STAFF_NAMES[role])
	_check("no customer has a staff member's name", not people.PEOPLE.any(func(p): return p.name in staff))

	await _fresh_day(9)
	flow._force_job({"type": "buy", "count": 2, "method": "card"})
	await _frames(8)
	var grumbles := Grumbles.new()
	OS.add_logger(grumbles)
	await _tap(flow.dialog.buttons[0].get_global_rect().get_center())
	_check("a tap on a bottom button works", flow.stage == "checkout", flow.stage)
	await _frames(4)
	OS.remove_logger(grumbles)
	_check("and the engine has nothing to say about either tap", grumbles.lines.is_empty(), str(grumbles.lines))

	await _fresh_day(9)
	var book: Control = main.handbook
	book.open("basics")
	book.close()
	flow._force_job({"type": "sell", "case": "d_glass", "carats": 0.2})
	flow.accept_look()
	flow.open_loupe()
	flow.toggle_handbook()
	_check("the handbook opens on the stone's own tab", book.is_open() and book.current_tab == "diamond", book.current_tab)
	flow.toggle_handbook()
	flow.open_verdict()
	_check("a worthless fake is not offered at $0", _has_button(flow.verdict_card, "Glass  -  next to nothing"))
	_check("day 1 lists no tools, day 2 the side light, later days all of them", book.tools_by(1).is_empty()
		and book.tools_by(2) == ["side"] and book.tools_by(3) == ["side", "tester"] and book.tools_by(5).size() == 3
		and book.tools_by(20).size() == 3)

	await _fresh_day(9)
	_look_and_call({"type": "sell", "case": "r_unsure", "carats": 0.2}, "lab")
	_say_no()
	_check("a right laboratory call that costs money says it was well spent", _has_line_with("Money well spent"))

	await _fresh_day(9)
	game.xp = Business.LEVELS[1] - 5
	_look_and_call({"type": "appraise", "case": "d_garnet", "carats": 1.0}, "dia_natural")
	await _frames(3)
	_check("a new level waits for the result card", flow.result_card.visible and not flow.news.visible)
	flow.carry_on()
	await _frames(3)
	_check("and is told once it is closed", flow.news.visible and flow.news.title.text.begins_with("Level"))

	var piece := Business.cut_piece("emerald", "cabochon", 0.95, "x")
	_check("a cut stone's quality is lower case mid-sentence",
		Business.spoken(piece) == "superb emerald bracelet" and piece.name == "Superb emerald bracelet")
	var rng := RandomNumberGenerator.new()
	rng.seed = 8
	var chips := 0
	for i in 2000:
		if Business.quality_for(Business.cutter_score({"skill": 1}, rng)).id == "chipped":
			chips += 1
	_check("a new cutter chips only now and then", chips > 40 and chips < 200, str(chips))

	# No hint sits on a stone under the loupe, or on an open handbook.
	root.size = Vector2i(1280, 720)
	await _frames(4)
	game.day = 2
	flow.start_day()
	flow.open_door()
	flow._force_job({"type": "appraise", "case": "d_garnet", "carats": 0.8})
	flow.accept_look()
	flow.open_loupe()
	await _frames(8)
	var banner: Rect2 = flow.pointer.banner.get_global_rect()
	var gem: Rect2 = main.inspect.stone_area()
	_check("the hint keeps off the stone on a broad screen", flow.pointer.visible and not banner.intersects(gem),
		"%s over %s" % [banner, gem])
	root.size = Vector2i(430, 850)
	await _frames(8)
	book.open("basics")
	await _frames(8)
	banner = flow.pointer.banner.get_global_rect()
	var page: Rect2 = book.get_child(0).get_global_rect()
	_check("on a phone the hint sits under the handbook, not on it", flow.pointer.visible and not banner.intersects(page),
		"%s over %s" % [banner, page])
	book.close()
	root.size = Vector2i(1280, 720)
	await _frames(4)

func _has_line_with(words: String) -> bool:
	return flow.result.lines.any(func(l): return l.text.contains(words))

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
	game.reset()
	game.sound = false
	flow.dev_command("day:8")
	flow.open_door()
	var money: int = game.money
	flow.dev_command("money:2000")
	flow.dev_command("xp:%d" % Business.LEVELS[3])
	_check("money: and xp: add to the till and the shop", game.money == money + 2000 * D and game.level == 4,
		str(flow.state()))
	for command in ["tool:desk", "tool:dops", "learn:step"]:
		flow.dev_command(command)
	_check("tool: and learn: give the desk and a cut", game.tools == ["desk", "dops"] and game.learned == ["step"])
	flow.dev_command("customer:cut:ruby:step")
	flow.dev_command("skip")
	_check("customer:cut: and skip open the desk", flow.stage == "cutting" and main.cutting.is_open(), str(flow.state()))
	flow.dev_command("close")
	_check("close walks away from the desk", flow.stage == "greet" and not main.cutting.is_open(), str(flow.state()))
	flow.dev_command("skip")
	flow.dev_command("cut:80")
	_check("cut: finishes the stone on the desk", flow.stage == "result" and not main.cutting.is_open(),
		str(flow.state()))
	flow.dev_command("office:desk")
	_check("office: opens the office, even mid-day", main.office.is_open(), str(flow.state()))
	flow.dev_command("skip")
	_check("skip closes the office", not main.office.is_open(), str(flow.state()))
	for command in ["hire:cashier", "hire:appraiser", "hire:cutter"]:
		flow.dev_command(command)
	_check("hire: takes people on", game.staff.size() == 3, str(flow.state()))
	for command in ["skip", "skip", "customer:buy", "skip", "customer:cut:emerald:step", "skip", "office:staff",
			"close"]:
		flow.dev_command(command)
		await process_frame
	for i in 60:
		flow.dev_command("skip")
	_check("skip gets through a day with help", flow.mode in ["summary", "intro", "job"] and game.day > 8,
		str(flow.state()))

## With the real walk in and out, not the test's shortcut.
func _real_walk_in() -> void:
	print("walking in and out")
	game.reset()
	game.sound = false
	flow.fast = false
	flow.new_game()
	flow.open_door()
	var start := Time.get_ticks_msec()
	while flow.stage != "greet" and Time.get_ticks_msec() - start < 15000:
		await process_frame
	_check("a customer arrives", flow.stage == "greet", str(flow.state()))
	for i in 20:
		if flow.stage == "done":
			break
		flow.skip()
	flow.carry_on()
	start = Time.get_ticks_msec()
	while flow.stage != "greet" and Time.get_ticks_msec() - start < 30000:
		await process_frame
	_check("leaves, and the next one comes", flow.job_index >= 1 and flow.stage == "greet", str(flow.state()))
	flow.show_title()
	await _frames(3)

## Talk is in speech bubbles, the box holds only choices, and nothing sells by the press of a button.
func _bubbles() -> void:
	print("speech bubbles")
	for size in [Vector2i(1280, 720), Vector2i(390, 844), Vector2i(375, 590)]:
		root.size = size
		await _frames(5)
		await _fresh_day(9)
		flow._force_job({"type": "buy", "count": 3, "method": "cash"})
		flow.skip()
		flow.fast = false
		await _frames(30)
		var where := "%dx%d" % [size.x, size.y]
		var screen := Rect2(Vector2.ZERO, main.screen_size())
		var bubble: Control = flow.dialog.bubble
		var said: Rect2 = bubble.rect()
		_check("the buyer's words are in a bubble: " + where, bubble.visible and screen.encloses(said)
			and bubble.line_label.text == flow.dialog.words() and bubble.name_label.text == flow.job.person.name,
			"%s %s" % [said, flow.stage])
		var points: Array = flow.main.shop.speaker_points(flow.customer_id)
		_check("its tail points at them: " + where, bubble._tail.visible and not points.is_empty()
			and bubble.tail_tip().distance_to(points[1]) < said.get_center().distance_to(points[1]), str(points))
		var box: Rect2 = flow.dialog.panel.get_global_rect()
		_check("the box is only as wide as its button: " + where, box.size.x < 240.0, str(box.size.x))
		await _walk("speech, three pieces asked for: " + where)
		_press(flow.dialog, "Fetch")
		await _until(func(): return flow.stage == "register")
		_check("the fetched pieces become boxes with no button pressed: " + where, flow.stage == "register"
			and main.checkout.is_active() and not flow.dialog.panel.is_visible_in_tree(), flow.stage)
		await _walk("boxes waiting: " + where)
		for i in 3:
			_key(KEY_SPACE)
		await _until(func(): return flow.register.step == "take")
		await _frames(30)
		var till: Control = flow.register
		var drawer: Control = till.cash.bubble
		_check("the drawer's words are in a bubble by their hand: " + where, drawer.visible
			and screen.encloses(drawer.rect()) and drawer.line_label.text.contains("Here you go")
			and not drawer.rect().intersects(till.cash.offered_rect()), str(drawer.rect()))
		_check("and close by it: " + where, drawer.rect().grow(80.0).intersects(till.cash.offered_rect()),
			"%s, money at %s" % [drawer.rect(), till.cash.offered_rect()])
		var money: int = game.money
		await _tap(till.cash.offered_rect().get_center())
		_check("their money is taken by hand: " + where, not till.cash.offering() and till.step != "take", till.step)
		if till.step == "change":
			var left: int = till.change_due()
			till.cash.hand_button.pressed.emit()
			_check("a short count is said aloud: " + where, drawer.visible and drawer.line_label.text.contains("short")
				and not till.cash.message.text.contains("short"), drawer.line_label.text)
			for value in till.PIECES:
				while left >= value:
					till.add_change(value)
					left -= value
			till.cash.hand_button.pressed.emit()
		await _until(func(): return flow.stage == "done")
		_check("and the sale is done: " + where, flow.stage == "done" and game.money > money
			and flow.dialog.bubble.visible and _has_button(flow.dialog, "Bye"), flow.stage)

		# Haggling and the result: the customer talks in a bubble, not on the card.
		flow.fast = true
		flow._force_job({"type": "sell", "case": "s_golden", "carats": 0.3})
		flow.skip()
		flow.accept_look()
		flow.open_loupe()
		flow.open_verdict()
		flow.give_verdict(flow.right_answer())
		await _frames(10)
		var aside: Control = flow.aside
		_check("haggling is said in a bubble: " + where, flow.stage == "haggle" and aside.visible
			and aside.line_label.text == flow.barter.said and screen.encloses(aside.rect()), flow.stage)
		await _walk("haggling: " + where)
		flow.barter.set_offer(flow.barter.haggle.low)
		flow.barter.send()
		await _frames(4)
		_check("and so is what they say to a cheeky offer: " + where, aside.visible
			and aside.line_label.text == flow.barter.said, aside.line_label.text)
		for i in 8:
			if flow.stage != "haggle":
				break
			flow.barter.auto_step()
		await _frames(10)
		_check("their parting words too: " + where, flow.stage == "result" and aside.visible
			and aside.line_label.text == flow.result.say and screen.encloses(aside.rect()), flow.stage)
		await _walk("result: " + where)
		flow.carry_on()
		await _frames(3)
		_check("and the bubble goes with them: " + where, not aside.visible, aside.line_label.text)

		# The longest the result card gets: a lab-grown diamond called natural, bought, and lost on.
		flow._force_job({"type": "sell", "case": "d_cvd", "carats": 0.3})
		flow.skip()
		flow.accept_look()
		flow.open_loupe()
		flow.open_verdict()
		flow.give_verdict("dia_natural")
		await _frames(10)
		await _walk("haggling before a long result: " + where)
		for i in 8:
			if flow.stage != "haggle":
				break
			flow.barter.auto_step()
		await _frames(30)
		_check("a long result still has its bubble: " + where, flow.stage == "result" and aside.visible, flow.stage)
		await _walk("a long result: " + where)
		flow.carry_on()
		await _frames(3)

		# Someone who gives up says so on the way out.
		flow._force_job({"type": "buy", "count": 1, "method": "cash"})
		flow.skip()
		await create_timer(1.5).timeout    # the camera comes back to the counter
		flow.give_up(flow.cur)
		await _frames(3)
		var shouts: Array = main.over.get_children().filter(func(c): return c.is_in_group("shouts") and c.visible)
		_check("and over nobody else's words: " + where, shouts.is_empty() or not flow.dialog.bubble.visible
			or not shouts[0].rect().intersects(flow.dialog.bubble.rect()), str(shouts.map(func(c): return c.rect())))
		_check("a walkout is said aloud: " + where, shouts.size() == 1
			and load("res://flow/people.gd").GAVE_UP.has(shouts[0].line_label.text), str(shouts.size()))
		await _until(func(): return not main.over.get_children().any(func(c): return c.is_in_group("shouts")))
		_check("and then it goes: " + where,
			not main.over.get_children().any(func(c): return c.is_in_group("shouts")))
	root.size = Vector2i(1280, 720)
	await _frames(5)
