extends SceneTree
## Your own office:  node gem-dandy/tools/godot.mjs script res://suite/test_suite.gd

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
	var Suite = load("res://data/suite.gd")
	var Cents = load("res://data/cents.gd")
	var game = root.get_node("Game")
	game.save_enabled = false
	game.reset()
	var d: int = Cents.DOLLAR

	# Rules.
	var s := {}
	_check("nothing without the office", not Suite.has_room(s) and Suite.block(s, "fern", 100000 * d, 0) == "Buy the office first")
	_check("the office needs its price", Suite.block(s, Suite.ROOM, Suite.PRICE - 1, 0) == "Not enough cash")
	_check("wages are kept back", Suite.block(s, Suite.ROOM, Suite.PRICE + 10 * d, 90 * d) == "Keep the staff's pay")
	Suite.add(s, Suite.ROOM)
	_check("bought once", Suite.has_room(s) and Suite.block(s, Suite.ROOM, 100000 * d, 0) == "Yours")
	for slot in Suite.SLOTS:
		var first: Dictionary = Suite.items(slot)[0]
		_check("%s comes with the room" % slot, first.price == 0 and Suite.worn(s, slot) == first.id)
	Suite.add(s, "chair_throne")
	_check("a new chair is used at once", Suite.worn(s, "chair") == "chair_throne")
	_check("and can be swapped back", Suite.put_on(s, "chair_swivel") and Suite.worn(s, "chair") == "chair_swivel")
	_check("an unbought one cannot be used", not Suite.put_on(s, "desk_gold") and Suite.worn(s, "desk") == "desk_oak")
	var ids := {}
	for it in Suite.ITEMS:
		ids[it.id] = true
		_check("%s has a price or comes first" % it.id, it.price > 0 or it.id == Suite.items(it.slot)[0].id)
	_check("no two items share a name", ids.size() == Suite.ITEMS.size())
	var all := {}
	Suite.add(all, Suite.ROOM)
	for it in Suite.ITEMS:
		Suite.add(all, it.id)
	_check("everything together is a fortune", Suite.worth(all) >= 100000 * d and Suite.rank(all) == "Tycoon's palace")
	var saved = JSON.parse_string(JSON.stringify(all))
	_check("survives a save", Suite.worn(saved, "desk") == "desk_gold" and Suite.treasures(saved).size() == Suite.items("treasure").size())

	# The screen, through the office menu.
	root.content_scale_factor = 1.0
	var office = load("res://manage/office.gd").new()
	office.theme = load("res://ui/style.gd").theme()
	root.add_child(office)
	office.size = root.get_visible_rect().size
	await process_frame
	game.money = 200000 * d
	office.open("shop")
	await process_frame
	_check("not open before it is bought", not office.open_suite() and not office.suite.is_open())
	_check("bought from the shop tab", office.press("office") and Suite.has_room(game.suite) and office.suite.is_open())
	_check("paid for", game.money == 200000 * d - Suite.PRICE)
	await process_frame
	var bought := 0
	for t in Suite.TABS:
		_check("the %s tab opens" % t, office.suite.press("tab:" + t) and office.suite.tab == t)
		await process_frame
		for it in Suite.items(t):
			if it.price > 0:
				_check("buys %s" % it.id, office.suite.press("buy:" + it.id) and Suite.owned(game.suite, it.id))
				bought += it.price
				await process_frame
				_check("%s is in the room" % it.id, office.suite.room.placed.has(it.id))
	_check("the till paid for all of it", game.money == 200000 * d - Suite.PRICE - bought)
	office.suite.press("tab:chair")
	_check("an older chair back again", office.suite.press("use:chair_leather") and Suite.worn(game.suite, "chair") == "chair_leather"
		and office.suite.room.placed.has("chair_leather") and not office.suite.room.placed.has("chair_throne"))
	for i in 30:
		await process_frame
	_check("back closes it and leaves the menu", office.suite.press("back") and not office.suite.is_open() and office.is_open())
	_check("decorate goes back in", office.press("decorate") and office.suite.is_open())
	office.close()
	_check("closing the menu closes it", not office.suite.is_open())
	office.open("shop")
	_check("from the desk, back closes both", office.open_suite(true) and office.suite.press("back") and not office.is_open())
	office.open_shop = true
	game.suite = {}
	game.money = Suite.PRICE
	game.staff = [{"role": "cashier", "name": "Pip", "skill": 1, "xp": 0, "days": 0, "on": true}]
	_check("in the middle of a day the wages stay in the till", office.office_block() == "Keep the staff's pay" and not office.buy_office())
	game.reset()
	_check("a new shop has no office", game.suite.is_empty())

	print("suite: %d passed, %d failed" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)
