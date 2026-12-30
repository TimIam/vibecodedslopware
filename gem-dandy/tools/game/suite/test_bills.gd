extends SceneTree
## Bills and loans, and Grandma:  node gem-dandy/tools/godot.mjs script res://suite/test_bills.gd

var _passed := 0
var _failed := 0

func _initialize() -> void:
	_run.call_deferred()

func _check(what: String, ok: bool) -> void:
	if ok:
		_passed += 1
	else:
		_failed += 1
		print("FAIL: " + what)

func _run() -> void:
	var Ledger = load("res://data/ledger.gd")
	var game = root.get_node("Game")
	game.save_enabled = false
	game.reset()
	var d: int = load("res://data/cents.gd").DOLLAR

	# Rules.
	_check("a new shop owes Grandma", Ledger.family(game.books) == Ledger.FAMILY)
	_check("a shop saved before there were bills owes nobody", Ledger.family(Ledger.fresh(false)) == 0)
	_check("Grandma paid the first week", not Ledger.comes(1) and not Ledger.comes(7) and Ledger.comes(8) and Ledger.comes(15))
	_check("the next bill day", Ledger.next_day(1) == 8 and Ledger.next_day(8) == 15 and Ledger.next_day(14) == 15)
	_check("a bigger floor, a bigger rent", Ledger.rent(1) < Ledger.rent(2) and Ledger.rent(2) < Ledger.rent(3))
	_check("machines use power", Ledger.power(["desk", "polisher"], ["chandelier"]) > Ledger.power([], []))
	var b: Dictionary = Ledger.fresh()
	Ledger.arrive(b, 8, 1, [], [])
	_check("a week's bill", Ledger.total(b) == Ledger.rent(1) + Ledger.power([], []) and int(b.bill.due) == 8 + Ledger.GRACE)
	_check("not paid without the money", Ledger.pay(b, 10 * d) == 0 and Ledger.total(b) > 0)
	_check("nor out of today's wages", Ledger.pay(b, Ledger.total(b) + 10 * d, 90 * d) == 0)
	var owed: int = Ledger.total(b)
	_check("paid", Ledger.pay(b, 5000 * d) == owed and Ledger.total(b) == 0 and Ledger.today(b) == owed)

	Ledger.arrive(b, 15, 1, [], [])
	owed = Ledger.total(b)
	_check("not collected before its day is out", Ledger.collect(b, int(b.bill.due), 5000 * d) == 0)
	_check("collected after", Ledger.collect(b, int(b.bill.due) + 1, 5000 * d) == owed and Ledger.total(b) == 0)

	Ledger.arrive(b, 22, 1, [], [])
	owed = Ledger.total(b)
	var taken: int = Ledger.collect(b, int(b.bill.due) + 1, Ledger.FLOAT + 50 * d)
	_check("they leave enough to open the door", taken == 50 * d)
	var after: int = Ledger.total(b)
	_check("what is left has a late fee", after > owed - taken)
	var again: int = Ledger.collect(b, int(b.bill.due) + 1, 0)
	_check("the fee comes once", again == 0 and Ledger.total(b) == after)
	Ledger.arrive(b, 29, 1, [], [])
	_check("the old debt stays on the next bill", Ledger.total(b) == after + Ledger.rent(1) + Ledger.power([], []))

	b = Ledger.fresh()
	b.bank = 1000 * d
	for i in Ledger.WEEK:
		Ledger.accrue(b)
	Ledger.arrive(b, 15, 1, [], [])
	_check("a week's interest on the bill", int(b.bill.interest) == 50 * d)
	b.bill = {}
	Ledger.accrue(b)
	b.bank = 0
	Ledger.arrive(b, 22, 1, [], [])
	_check("paying back early still costs the days borrowed", int(b.bill.interest) > 0 and int(b.bill.interest) < 50 * d)
	_check("the bank lends by level", Ledger.loan_block(b, 1000 * d, 1) == "" and Ledger.loan_block(b, 4000 * d, 1) == "Level 2")
	b.bank = 30000 * d
	_check("and not for ever", Ledger.loan_block(b, 1000 * d, 5) == "Too much owed")

	# Grandma's week.
	b = Ledger.fresh()
	_check("she lends twelve thousand, five hundred a week", Ledger.family(b) == 12000 * d and Ledger.gran_due(b) == 500 * d)
	Ledger.repay(b, 100 * d)
	Ledger.repay(b, 100 * d)
	_check("paying early counts toward the week", Ledger.gran_due(b) == 300 * d and Ledger.family(b) == 11800 * d)
	var g: Dictionary = Ledger.gran_day(b, 5000 * d)
	_check("payday takes only the rest", g.paid == 300 * d and g.short == 0 and Ledger.gran_due(b) == 500 * d)
	Ledger.repay(b, 900 * d)
	g = Ledger.gran_day(b, 5000 * d)
	_check("a week paid ahead has nothing taken", g.paid == 0 and g.short == 0)
	g = Ledger.gran_day(b, Ledger.FLOAT + 200 * d)
	_check("short: she leaves the float", g.paid == 200 * d and g.short == 300 * d)
	_check("and the rest is added to next week, with no fee", Ledger.gran_due(b) == 800 * d and Ledger.total(b) == 0)
	b.bill = {"rent": 250 * d, "power": 80 * d}
	g = Ledger.gran_day(b, Ledger.FLOAT + 500 * d)
	_check("the bill is kept back before she is paid", g.paid == 170 * d)
	b = Ledger.fresh()
	b.family = 200 * d
	g = Ledger.gran_day(b, 5000 * d)
	_check("the last payment is only what is owed", g.paid == 200 * d and Ledger.family(b) == 0 and Ledger.gran_due(b) == 0)
	_check("payday is the closing before a bill day", Ledger.payday(1) == 7 and Ledger.payday(7) == 7 and Ledger.payday(8) == 14)
	b = Ledger.fresh()
	_check("short wages stay owed", Ledger.pay_wages(b, Ledger.FLOAT + 50 * d, 90 * d) == 50 * d and Ledger.back(b) == 40 * d)

	# The office's Bills tab.
	root.content_scale_factor = 1.0
	var office = load("res://manage/office.gd").new()
	office.theme = load("res://ui/style.gd").theme()
	root.add_child(office)
	office.size = root.get_visible_rect().size
	await process_frame
	var thanked := [0]
	office.family_paid.connect(func(): thanked[0] += 1)
	game.money = 5000 * d
	office.open("bills")
	await process_frame
	_check("the tab is there", office.tab == "bills" and office.button("tab:bills") != null)
	_check("nothing to pay yet", office.button("bill") == null)
	Ledger.arrive(game.books, 8, 1, [], [])
	office.refresh()
	var before: int = game.money
	_check("pays the bill", office.press("bill") and Ledger.total(game.books) == 0 and game.money < before)
	await process_frame
	before = game.money
	_check("pays Grandma a little", office.press("family:100") and Ledger.family(game.books) == Ledger.FAMILY - 100 * d
		and game.money == before - 100 * d and thanked[0] == 0)
	await process_frame
	game.money = 20000 * d
	office.refresh()
	await process_frame
	_check("there are big payments too", office.button("family:2500") != null)
	_check("pays her the rest", office.press("family:all") and Ledger.family(game.books) == 0 and thanked[0] == 1)
	await process_frame
	_check("then there is nothing more to pay her", office.button("family:all") == null)
	before = game.money
	_check("borrows", office.press("borrow:1000") and Ledger.bank(game.books) == 1000 * d and game.money == before + 1000 * d)
	await process_frame
	_check("the big loan waits for a level", office.button("borrow:4000").disabled)
	_check("pays the bank back", office.press("bank:all") and Ledger.bank(game.books) == 0 and game.money == before)
	office.open_shop = true
	game.staff = [{"role": "cashier", "name": "Pip", "skill": 1, "xp": 0, "days": 0, "on": true}]
	Ledger.arrive(game.books, 15, 1, [], [])
	game.money = Ledger.total(game.books) + 1
	office.refresh()
	_check("in the middle of a day the wages stay in the till", not office.pay_bill() and office.button("bill").disabled)
	# Payday through the game itself.
	office.open_shop = false
	game.books = Ledger.fresh()
	game.staff = [{"role": "cashier", "name": "Pip", "skill": 1, "xp": 0, "days": 0, "on": true, "pay": 35 * d}]
	game.money = 1000 * d
	office.open("staff")
	await process_frame
	_check("what they have earned cannot be spent on treasures", office.pay_block(1000 * d) == "Keep the staff's pay")
	office.press("fire:cashier")
	await process_frame
	_check("they leave with what they earned", office.press("fire:cashier") and game.money == 965 * d and game.staff.is_empty())
	var flow = load("res://flow/flow.gd").new()
	game.staff = [{"role": "cashier", "name": "Pip", "skill": 1, "xp": 0, "days": 6, "on": true, "pay": 210 * d}]
	game.books = Ledger.fresh()
	game.day = 8
	game.money = 2000 * d
	flow._close_books()
	_check("payday: staff, then Grandma, with the bill kept for you", game.money == 2000 * d - 210 * d - 500 * d
		and int(game.staff[0].pay) == 0 and Ledger.total(game.books) > 0 and Ledger.family(game.books) == 11500 * d
		and flow.day_news.size() == 3)
	game.books = Ledger.fresh()
	game.staff[0].pay = 210 * d
	game.money = 150 * d
	game.day = 15
	flow.day_news = []
	flow._close_books()
	_check("short: staff are paid down to the float and owed the rest", game.money == Ledger.FLOAT
		and Ledger.back(game.books) == 160 * d and Ledger.gran_due(game.books) == 1000 * d)
	game.money = 1000 * d
	game.day = 16
	flow._close_books()
	_check("and get it as money comes in", Ledger.back(game.books) == 0 and game.money == 840 * d)
	flow.free()

	var saved = JSON.parse_string(JSON.stringify(game.books))
	_check("survives a save", Ledger.total(saved) == Ledger.total(game.books) and Ledger.family(saved) == Ledger.family(game.books)
		and Ledger.gran_due(saved) == Ledger.gran_due(game.books))

	# Grandma's scenes.
	var story = load("res://story/scene.gd").new()
	story.theme = office.theme
	root.add_child(story)
	story.size = root.get_visible_rect().size
	await process_frame
	var done: Array = []
	story.finished.connect(func(which): done.append(which))
	for which in ["loan", "repaid"]:
		story.play(which)
		var seen := 0
		while story.is_open() and seen < 10:
			_check("%s: she says something" % which, story.line() != "")
			for i in 5:
				await process_frame
			story.next()
			seen += 1
		_check("%s: ends" % which, not story.is_open() and done.back() == which)
	_check("she is happy to be paid", story.lines("repaid")[1].contains("so happy you're doing well"))

	game.reset()
	_check("a new shop starts over", Ledger.family(game.books) == Ledger.FAMILY and Ledger.total(game.books) == 0)
	print("bills: %d passed, %d failed" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)
