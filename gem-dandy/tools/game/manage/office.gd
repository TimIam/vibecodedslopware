extends Control
## The office: stock, shop upgrades and expansions, the cutting desk's shopping and lessons, staff.
## See STAGE2.md for the contract. Every button calls one of the plain functions below (buy_slot,
## restock_all, buy_tool, hire ...), which check the rules again and return false when they refuse.
## The numbers come from data/business.gd and flow/days.gd; nothing is priced here.
##
## In the middle of a day the flow opens it from the manager's desk (open_shop): stock, rough stones, hiring
## and training go on as ever; builders, fittings, tools, lessons, your own cutting and sending staff home
## wait until after closing.
##
## Hooks for tests: button(key) / press(key). Keys: close, tab:<tab>, slot:<i>, sell_off, restock_all,
## more_places, office, decorate, expand:<id>, upgrade:<id>, tool:<id>, lesson:<cut>, rough:<species>, pick:<cut>,
## cut:<i>, hire:<role>, train:<role>, duty:<role>, fire:<role>, bench.

const Business = preload("res://data/business.gd")
const Cents = preload("res://data/cents.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Icons = preload("res://manage/icons.gd")
const Fx = preload("res://manage/fx.gd")
const Slot = preload("res://manage/slot.gd")
const Deco = preload("res://manage/deco.gd")
const Suite = preload("res://data/suite.gd")
const Ledger = preload("res://data/ledger.gd")
const SuiteScreen = preload("res://suite/screen.gd")

signal family_paid                       # Grandma has had every cent back
signal closed
signal changed                          # something was bought, hired or sold
signal lesson_requested(cut: String)    # the flow opens the cutting desk for practice
signal cut_requested(index: int)        # cut the shop's own rough stone Game.rough[index], as chosen_cut
signal upgrade_requested(id: String)    # a shop upgrade of Days.UPGRADES (the flow buys it)
signal bench_requested                  # the flow puts the office away and takes the player to the bench
signal rocks_requested                  # the same for the prospector's bag, at the wheel

const LATER := "After closing"
const TABS := ["stock", "shop", "desk", "staff", "bills"]
const TAB_NAMES := {"stock": "Stock", "shop": "Shop", "desk": "Cuts", "staff": "Staff", "bills": "Bills"}
const MAX_WIDTH := 1100.0
const GOOD := Color("#23803c")
const BAD := Color("#b82f36")
const MINT := Color("#dcf5ee")
const WOOD := Color("#9d6137")
const VELVET := Color("#57295f")
## Backdrops behind the pictures on the cards.
const PASTEL := [Color("#ffd9e4"), Color("#cdf1e8"), Color("#d4ebff"), Color("#fff0b8"), Color("#e9dcff"), Color("#ffe0c7")]

var tab := "stock"
var suite: Control               # your own office (suite/screen.gd), over this one
var _leave_after := false        # it was opened straight from the desk: closing it closes both
var chosen_cut := ""             # the cut picked for the shop's own rough: read it on cut_requested
var paid_lessons: Array = []     # Game.paid_lessons is what counts; the flow may list more here
var rng := RandomNumberGenerator.new()

var _offers: Array = []          # what the supplier has for the empty places, in order
var _crate: Array = []           # the rest of the last delivery
var open_shop := false           # the shop is open: customers are waiting outside this window
var held: Array = []             # ids of pieces a customer has asked for
var save: Callable = Game.save_game    # the flow has its own for the middle of a day
var _selected: Dictionary = {}   # the piece tapped on the shelves (the very one in Game.stock)
var _sure := ""                  # the role "Let go" was pressed for once
var _buttons := {}
var _panel: PanelContainer
var _money: Label
var _level: Label
var _bar: ProgressBar
var _bar_words: Label
var _tabs: HBoxContainer
var _scroll: ScrollContainer
var _body: VBoxContainer
var _foot: VBoxContainer
var _fx: Control
var _layout := Vector3i.ZERO     # shelf places across, wide cards or not, as last drawn
var _wide := false
var _star: Control               # the level badge
var _level_row: HBoxContainer    # the badge and the XP bar; the line of news shows over it
var _next_news: Label
var _till: PanelContainer
var _shown_money := 0.0
var _money_tween: Tween
var _fresh: Array = []           # ids of pieces that have just arrived
var _keep := 0                   # the scroll position to hold on to for a few frames
var _keep_frames := 0

func _ready() -> void:
	rng.randomize()
	visible = false
	_build()
	resized.connect(_fit)
	Game.changed.connect(_header)

# ---------------------------------------------------------------- open and close

## tab: "stock", "shop", "desk", "staff", "bills" or "" (where it was left)
func open(which := "") -> void:
	if which in TABS:
		tab = which
	visible = true
	_sure = ""
	_keep = 0
	_keep_frames = 0
	_scroll.scroll_vertical = 0
	_shown_money = Game.money
	_fit()
	refresh()

func close() -> void:
	if not visible:
		return
	_leave_after = false
	suite.close()
	visible = false
	_fx.stop()
	closed.emit()

func is_open() -> bool:
	return visible

## Redraws after the flow changed something.
func refresh() -> void:
	if _body == null or not visible:
		return
	if _keep_frames <= 0:
		_keep = _scroll.scroll_vertical
	for key in _buttons.keys():
		if key != "close":
			_buttons.erase(key)
	_layout = _wanted_layout()
	_wide = _inner_width() >= 660.0
	_header()
	_draw_tabs()
	_clear(_body)
	_clear(_foot)
	match tab:
		"stock": _stock_tab()
		"shop": _shop_tab()
		"desk": _desk_tab()
		"staff": _staff_tab()
		"bills": _bills_tab()
	_foot.visible = tab == "stock"
	_fresh.clear()
	_keep_frames = 3

func show_tab(which: String) -> void:
	if not which in TABS:
		return
	var moved := which != tab
	tab = which
	_sure = ""
	refresh()
	if moved:
		_keep = 0
		_scroll.scroll_vertical = 0
		_body.modulate.a = 0.0
		create_tween().tween_property(_body, "modulate:a", 1.0, 0.18)
		Sfx.play("page")

# ---------------------------------------------------------------- hooks

func button(key: String) -> Button:
	return _buttons.get(key)

## Presses a button if it is there, showing and switched on.
func press(key: String) -> bool:
	var b: Button = button(key)
	if b == null or not is_instance_valid(b) or b.disabled or not b.is_visible_in_tree():
		return false
	b.pressed.emit()
	return true

func news() -> String:
	return _fx.news()

## Where the top of a floating message this tall should go so that it covers no tab or card.
## For the messages drawn above the office (in logical pixels of the whole screen).
func banner_y(height: float) -> float:
	return maxf(4.0, _tabs.global_position.y - height - 8.0)

# ---------------------------------------------------------------- stock

func capacity() -> int:
	return Business.capacity(Game.upgrades, Game.expansion)

## What the supplier has for the empty place with this number on the shelves, or {}.
func offer_for_slot(index: int) -> Dictionary:
	var empty := index - Game.stock.size()
	if empty < 0 or index >= capacity():
		return {}
	_fill_offers(empty + 1)
	return _offers[empty]

func _fill_offers(n: int) -> void:
	while _offers.size() < n:
		if _crate.is_empty():
			var batch := Days.stock(rng, "sidecases" in Game.upgrades, Game.day)
			while not batch.is_empty():
				_crate.append(batch.pop_at(rng.randi() % batch.size()))
		var piece: Dictionary = _crate.pop_back()
		piece.erase("id")    # numbered when it is bought
		_offers.append(piece)

func _take_offer(empty: int) -> Dictionary:
	var piece: Dictionary = _offers.pop_at(empty)
	piece["id"] = Game.piece_id()
	return piece

func buy_slot(index: int) -> bool:
	var offer := offer_for_slot(index)
	if offer.is_empty():
		return false
	var cost := Business.wholesale(offer)
	if not Game.spend(cost):
		_no("Not enough cash")
		return false
	var piece := _take_offer(index - Game.stock.size())
	Game.stock.append(piece)
	_fresh = [piece.id]
	_done("slot:%d" % index, "%s is on the shelf" % piece.name, -cost, "buy")
	return true

## {count, total: of all of them, picks: the empty places the till can pay for, cost: of those}
func restock_plan() -> Dictionary:
	var count := maxi(0, capacity() - Game.stock.size())
	_fill_offers(count)
	var plan := {"count": count, "total": 0, "picks": [], "cost": 0}
	for i in count:
		var price := Business.wholesale(_offers[i])
		plan.total += price
		if plan.cost + price <= Game.money:
			plan.cost += price
			plan.picks.append(i)
	return plan

## Fills every empty place the till can pay for.
func restock_all() -> bool:
	var plan := restock_plan()
	var n: int = plan.picks.size()
	if n == 0 or not Game.spend(plan.cost):
		return false
	_fresh = []
	for k in n:    # each one taken moves the later ones up a place
		var piece := _take_offer(int(plan.picks[k]) - k)
		Game.stock.append(piece)
		_fresh.append(piece.id)
	var words := "%d new %s on the shelves" % [n, "piece" if n == 1 else "pieces"]
	if Game.stock.size() >= capacity():
		words = "Counters full. Sparkling!"
	_done("restock_all", words, -int(plan.cost), "buy", true)
	if Game.stock.size() >= capacity():
		Sfx.play("sparkle")
	return true

## A piece the shop cut or set itself goes to the trade; a supplier's piece goes back for what it cost.
func sell_off_price(piece: Dictionary) -> int:
	return Business.trade_price(piece) if piece.has("cut") or piece.has("set") else Business.wholesale(piece)

## Why this piece cannot be sold off now, or "".
func sell_off_block(piece: Dictionary) -> String:
	if not (piece.has("cut") or piece.has("set")) and Days.TUTORIAL.has(Game.day):
		return "After lessons"
	if held.has(piece.get("id", "")):
		return "Asked for"
	return ""

func _selected_index() -> int:
	for i in Game.stock.size():
		if is_same(Game.stock[i], _selected):
			return i
	return -1

func select_slot(index: int) -> bool:
	if index < 0 or index >= Game.stock.size():
		return false
	_selected = {} if is_same(_selected, Game.stock[index]) else Game.stock[index]
	Sfx.play("click")
	refresh()
	return true

func sell_off() -> bool:
	var i := _selected_index()
	if i < 0 or sell_off_block(Game.stock[i]) != "":
		return false
	var piece: Dictionary = Game.stock[i]
	var paid := sell_off_price(piece)
	Game.stock.remove_at(i)
	_selected = {}
	Game.add_money(paid)
	_done("sell_off", "%s sold off" % piece.name, paid, "kaching")
	return true

# ---------------------------------------------------------------- the shop floor

func expansion_block(id: int) -> String:
	if id <= Game.expansion:
		return "Yours"
	var e: Dictionary = Business.EXPANSIONS[id - 1]
	if Game.level < e.level:
		return "Level %d" % e.level
	if id > Game.expansion + 1:
		return "%s first" % Business.EXPANSIONS[id - 2].name
	if open_shop:
		return LATER
	if Game.money < e.price:
		return "Not enough cash"
	return ""

func buy_expansion(id: int) -> bool:
	if id < 1 or id > Business.EXPANSIONS.size() or expansion_block(id) != "":
		return false
	var e: Dictionary = Business.EXPANSIONS[id - 1]
	if not Game.spend(e.price):
		return false
	Game.expansion = id
	_done("expand:%d" % id, "%s! The builders did a lovely job." % e.name, -int(e.price), "buy", true)
	Sfx.play("sparkle")
	return true

func upgrade_block(id: String) -> String:
	if id in Game.upgrades:
		return "Yours"
	for u in Days.UPGRADES:
		if u.id == id:
			if open_shop:
				return LATER
			return "" if Game.money >= u.price else "Not enough cash"
	return "Not for sale"

## The flow does the buying; this asks and then shows what happened.
func request_upgrade(id: String) -> bool:
	if upgrade_block(id) != "":
		return false
	var key := "upgrade:" + id
	var at := _where(key)
	upgrade_requested.emit(id)
	if not id in Game.upgrades:
		return true
	refresh()
	for u in Days.UPGRADES:
		if u.id == id:
			_fx.burst(at, 40)
			_fx.twinkle(at, 60.0)
			_fx.rise(at, "-" + Ui.money(u.price), BAD)
			_fx.say("%s: lovely!" % u.name)
			Sfx.play("buy")
	return true

# ---------------------------------------------------------------- bills and loans

## The staff's pay has to stay in the register: what they have earned, and today's while the shop is open.
func _keep_back() -> int:
	return _wages_owed() + (Business.wages(Game.staff) if open_shop else 0)

func _wages_owed() -> int:
	return Ledger.back(Game.books) + Business.owed(Game.staff)

func pay_block(amount: int) -> String:
	if Game.money < amount:
		return "Not enough cash"
	return "Keep the staff's pay" if Game.money - _keep_back() < amount else ""

func pay_bill() -> bool:
	var owed := Ledger.total(Game.books)
	if owed <= 0 or pay_block(owed) != "" or Ledger.pay(Game.books, Game.money, _keep_back()) != owed:
		return false
	Game.add_money(-owed)
	_done("bill", "Bills paid. The lights stay on!", -owed, "kaching")
	return true

## Pays Grandma back, this much or all that is left.
func repay_family(amount: int, key := "family:all") -> bool:
	amount = mini(amount, Ledger.family(Game.books))
	if amount <= 0 or pay_block(amount) != "" or not Game.spend(amount):
		return false
	Ledger.repay(Game.books, amount)
	var all := Ledger.family(Game.books) == 0
	_done(key, "All paid back!" if all else "Grandma says thank you.", -amount, "kaching", all)
	if all:
		family_paid.emit()
	return true

func borrow(amount: int) -> bool:
	if Ledger.loan_block(Game.books, amount, Game.level) != "":
		return false
	Game.books.bank = Ledger.bank(Game.books) + amount
	Game.add_money(amount)
	_done("borrow:%d" % (amount / Cents.DOLLAR), "The bank has lent you %s." % Ui.money(amount), amount, "kaching", true)
	return true

func repay_bank(amount: int, key := "bank:all") -> bool:
	amount = mini(amount, Ledger.bank(Game.books))
	if amount <= 0 or pay_block(amount) != "" or not Game.spend(amount):
		return false
	Game.books.bank = Ledger.bank(Game.books) - amount
	_done(key, "Debt free at the bank!" if Ledger.bank(Game.books) == 0 else "%s off the loan." % Ui.money(amount),
		-amount, "kaching")
	return true

func _gran_words(left: int, payday: int) -> String:
	if left <= 0:
		return "She could not be prouder."
	var due := Ledger.gran_due(Game.books)
	if due <= 0:
		return "This week's payment is made."
	return "%s due by closing on day %d, or it is taken from the register." % [Ui.money(due), payday]

func _bills_tab() -> void:
	var owed := Ledger.total(Game.books)
	var payday := Ledger.payday(Game.day)
	_heading("This week", "Payday is closing time on day %d: your staff first, then rent and power, the bank, and Grandma." % payday)
	var grid := _grid(3)
	if owed > 0:
		var b := Ledger.bill(Game.books)
		var last := int(b.due)
		var card := _card(grid, Icons.new("bill", Style.GREEN, 58), "Due: %s" % Ui.money(owed),
			"Pay by the end of day %d." % last, {"tint": PASTEL[3], "price": Ui.money(owed), "short": Game.money < owed})
		for line in [["Rent", "rent"], ["Power", "power"], ["Loan interest", "interest"], ["Overdue", "late"]]:
			if int(b.get(line[1], 0)) > 0:
				_line(card, "%s: %s" % [line[0], Ui.money(int(b[line[1]]))], BAD if line[1] == "late" else Style.INK)
		_button(card.buttons, "bill", "Pay it", Style.GOLD, pay_bill, pay_block(owed))
	else:
		var card := _card(grid, Icons.new("bill", Style.GREEN, 58), "All paid up",
			"Next bills: the morning of day %d." % Ledger.next_day(Game.day), {"tint": PASTEL[1], "badge": "tick", "fill": MINT})
		_line(card, "Rent: %s" % Ui.money(Ledger.rent(Game.expansion)))
		_line(card, "Power: %s" % Ui.money(Ledger.power(Game.tools, Game.upgrades)))
		if Ledger.bank(Game.books) > 0:
			_line(card, "Loan interest: about %s" % Ui.money(Ledger.interest(Game.books)))
	var owing := _wages_owed()
	var week := owing + Business.wages(Game.staff) * (payday - Game.day + 1)
	var pay := _card(grid, Icons.new("cashier", Style.TEAL, 58), "Staff: %s owed" % Ui.money(owing),
		"Paid from the register on payday, day %d." % payday if week > 0 else "Nobody on duty to pay.", {"tint": PASTEL[2]})
	if week > 0:
		_line(pay, "By payday: about %s" % Ui.money(week))
		if Ledger.back(Game.books) > 0:
			_line(pay, "%s of it is late, and is paid as money comes in." % Ui.money(Ledger.back(Game.books)), BAD)

	_heading("Grandma Opal", "She lent you the money to open. At least %s every week, and no interest."
		% Ui.money(Ledger.FAMILY_WEEK))
	var left := Ledger.family(Game.books)
	var gran := _card(_grid(3), Icons.new("heart", Style.PINK, 58), "You owe %s" % Ui.money(left) if left > 0 else "All paid back",
		_gran_words(left, payday), {"tint": PASTEL[0], "badge": "" if left > 0 else "tick",
		"fill": Style.PAPER if left > 0 else MINT})
	if left > 0:
		for step in Ledger.FAMILY_STEPS:
			if step < left:
				var key := "family:%d" % (step / Cents.DOLLAR)
				_button(gran.buttons, key, "Pay %s" % Ui.money(step), Style.PAPER, repay_family.bind(step, key),
					"" if pay_block(step) == "" else "Pay %s" % Ui.money(step))
		_button(gran.buttons, "family:all", "Pay it all", Style.GOLD, repay_family.bind(left), pay_block(left))

	_heading("The bank", "Borrow to grow faster. The interest, %d%% a week, goes on your bills until it is paid back."
		% roundi(Ledger.INTEREST * 100))
	var loans := _grid(3)
	var debt := Ledger.bank(Game.books)
	if debt > 0:
		var card := _card(loans, Icons.new("bank", Style.TEAL, 58), "Loan: %s" % Ui.money(debt),
			"Interest: about %s a week." % Ui.money(Ledger.interest(Game.books)), {"tint": PASTEL[4]})
		if Ledger.BANK_STEP < debt:
			_button(card.buttons, "bank:step", "Pay back %s" % Ui.money(Ledger.BANK_STEP), Style.PAPER,
				repay_bank.bind(Ledger.BANK_STEP, "bank:step"),
				"" if pay_block(Ledger.BANK_STEP) == "" else "Pay back %s" % Ui.money(Ledger.BANK_STEP))
		_button(card.buttons, "bank:all", "Pay it all", Style.GOLD, repay_bank.bind(debt), pay_block(debt))
	for amount in Ledger.LOANS:
		var why := Ledger.loan_block(Game.books, amount, Game.level)
		var card := _card(loans, Icons.new("bank", Style.TEAL, 58), "Borrow %s" % Ui.money(amount),
			"Adds about %s a week." % Ui.money(Cents.whole(amount * Ledger.INTEREST)),
			{"tint": PASTEL[5], "badge": "" if why == "" else "lock"})
		_button(card.buttons, "borrow:%d" % (amount / Cents.DOLLAR), "Borrow", Style.GOLD, borrow.bind(amount), why)

# ---------------------------------------------------------------- your own office

func office_block() -> String:
	return Suite.block(Game.suite, Suite.ROOM, Game.money, Business.wages(Game.staff) if open_shop else 0)

func buy_office() -> bool:
	if office_block() != "" or not Game.spend(Suite.PRICE):
		return false
	Suite.add(Game.suite, Suite.ROOM)
	_done("office", "An office of your own!", -Suite.PRICE, "buy", true)
	Sfx.play("sparkle")
	open_suite()
	return true

## leave: it was asked for from the desk, so coming out of it goes back there.
func open_suite(leave := false) -> bool:
	if not visible or not Suite.has_room(Game.suite):
		return false
	_leave_after = leave
	suite.open_shop = open_shop
	suite.save = save
	suite.open()
	return true

func _on_suite_closed() -> void:
	if _leave_after:
		_leave_after = false
		close()
	else:
		refresh()

func _office_card() -> void:
	_heading("Your own office", "Somewhere to put a fortune: chairs, desks and treasures. All for show.")
	var owned := Suite.has_room(Game.suite)
	var opts := {"tint": PASTEL[4], "badge": "tick" if owned else ""}
	if owned:
		opts["fill"] = MINT
	else:
		opts["price"] = Ui.money(Suite.PRICE)
		opts["short"] = Game.money < Suite.PRICE
	var card := _card(_grid(3), Icons.new("office", Style.GOLD, 58), Suite.rank(Game.suite) if owned else "Private office",
		"Buy it, then fill it with whatever takes your fancy.", opts)
	if owned:
		_button(card.buttons, "decorate", "Go in", Style.TEAL, open_suite, "", Color.WHITE)
	else:
		_button(card.buttons, "office", "Buy it", Style.GOLD, buy_office, office_block())

# ---------------------------------------------------------------- the cutting desk

func tool_block(id: String) -> String:
	if id in Game.tools:
		return "Yours"
	var t: Dictionary = Business.TOOLS[id]
	if Game.level < t.level:
		return "Level %d" % t.level
	if id != "desk" and not "desk" in Game.tools:
		return "Needs the desk"
	if open_shop:
		return LATER
	if Game.money < t.price:
		return "Not enough cash"
	return ""

func buy_tool(id: String) -> bool:
	if not Business.TOOLS.has(id) or tool_block(id) != "":
		return false
	var t: Dictionary = Business.TOOLS[id]
	if not Game.spend(t.price):
		return false
	Game.tools.append(id)
	_done("tool:" + id, "%s: yours!" % t.name, -int(t.price), "buy", true)
	Sfx.play("sparkle")
	return true

func lesson_block(cut: String) -> String:
	if cut in Game.learned:
		return "Learned"
	var c: Dictionary = Business.CUTS[cut]
	if not Business.cut_open(cut, Game.tools, Game.level):
		if Game.level < c.level:
			return "Level %d" % c.level
		if not "desk" in Game.tools:
			return "Needs the desk"
		return "Needs %s" % String(Business.TOOLS[c.tool].name).to_lower()
	if open_shop:
		return LATER
	if Game.money < c.lesson and not is_paid(cut):
		return "Not enough cash"
	return ""

## A lesson that is paid for and not yet passed can be tried again.
func is_paid(cut: String) -> bool:
	return cut in Game.paid_lessons or cut in paid_lessons

## Takes no fee: the flow charges it.
func request_lesson(cut: String) -> bool:
	if not Business.CUTS.has(cut) or lesson_block(cut) != "":
		return false
	Sfx.play("page")
	lesson_requested.emit(cut)
	return true

func rough_block(species: String) -> String:
	if not "desk" in Game.tools:
		return "Needs the desk"
	if Game.rough.size() >= Business.ROUGH_LIMIT:
		return "Tray is full"
	if Game.rough_today >= Business.ROUGH_PER_DAY:
		return "Back tomorrow"
	if Game.money < Business.ROUGH[species].price:
		return "Not enough cash"
	return ""

func buy_rough(species: String) -> bool:
	if not Business.ROUGH.has(species) or rough_block(species) != "":
		return false
	var price: int = Business.ROUGH[species].price
	if not Game.spend(price):
		return false
	Game.rough.append(species)
	Game.rough_today += 1
	_done("rough:" + species, "A rough %s for the tray" % Gems.SPECIES[species].one, -price, "buy")
	return true

## Learned cuts the desk can do now, in order.
func usable_cuts() -> Array:
	return Business.CUT_ORDER.filter(func(c): return c in Game.learned and Business.cut_open(c, Game.tools, Game.level))

func pick_cut(cut: String) -> bool:
	if not cut in usable_cuts():
		return false
	chosen_cut = cut
	Sfx.play("click")
	refresh()
	return true

func cut_block() -> String:
	if not "desk" in Game.tools:
		return "Needs the desk"
	if usable_cuts().is_empty():
		return "Learn a cut first"
	return LATER if open_shop else ""

func request_cut(index: int) -> bool:
	if index < 0 or index >= Game.rough.size() or cut_block() != "":
		return false
	_default_cut()
	Sfx.play("page")
	cut_requested.emit(index)
	return true

## The finest learned cut, unless the player has picked another.
func _default_cut() -> void:
	var cuts := usable_cuts()
	if not chosen_cut in cuts:
		chosen_cut = "" if cuts.is_empty() else cuts.back()

# ---------------------------------------------------------------- staff

func member(role: String) -> Dictionary:
	for m in Game.staff:
		if m.role == role:
			return m
	return {}

func hire_block(role: String) -> String:
	if not member(role).is_empty():
		return "Hired"
	var r: Dictionary = Business.ROLES[role]
	if Game.level < r.level:
		return "Level %d" % r.level
	if r.needs != "" and not r.needs in Game.tools:
		return "Needs the cutting desk"
	if Game.money < r.hire:
		return "Not enough cash"
	return ""

func hire(role: String) -> bool:
	if not Business.ROLES.has(role) or hire_block(role) != "":
		return false
	var price: int = Business.ROLES[role].hire
	if not Game.spend(price):
		return false
	var m := Business.new_member(role, rng)
	Game.staff.append(m)
	_done("hire:" + role, "Welcome aboard, %s!" % m.name, -price, "hire", true)
	return true

func train_block(role: String) -> String:
	var m := member(role)
	if m.is_empty():
		return "Not hired"
	if m.skill >= Business.MAX_SKILL:
		return "Fully trained"
	if Game.money < Business.train_cost(m.skill):
		return "Not enough cash"
	return ""

func train(role: String) -> bool:
	if train_block(role) != "":
		return false
	var m := member(role)
	var price := Business.train_cost(m.skill)
	if not Game.spend(price):
		return false
	m.skill = int(m.skill) + 1
	m.xp = 0 if m.skill >= Business.MAX_SKILL else mini(int(m.get("xp", 0)), Business.xp_step(role, m.skill) - 1)
	_done("train:" + role, "%s learned a thing or two!" % m.name, -price, "sparkle", true)
	return true

## Whoever came in today is paid for today; somebody at home can still be called in.
func duty_block(role: String) -> String:
	return LATER if open_shop and member(role).get("on", true) else ""

func toggle_duty(role: String) -> bool:
	var m := member(role)
	if m.is_empty() or duty_block(role) != "":
		return false
	m["on"] = not m.get("on", true)
	_done("duty:" + role, "%s is back on duty" % m.name if m.on else "%s takes the day off, unpaid" % m.name, 0, "click")
	return true

## Asks twice: the first press only changes the button.
func fire(role: String) -> bool:
	var m := member(role)
	if m.is_empty() or open_shop:
		return false
	if _sure != role:
		_sure = role
		Sfx.play("click")
		refresh()
		return false
	_sure = ""
	# They leave with what they have earned; what the register cannot cover stays owed.
	var earned := int(m.get("pay", 0))
	var paid := clampi(Game.money - Ledger.FLOAT, 0, earned)
	Game.books.back = Ledger.back(Game.books) + earned - paid
	Game.add_money(-paid)
	Game.staff.erase(m)
	_done("fire:" + role, "%s waves goodbye" % m.name, -paid, "pop")
	return true

# ---------------------------------------------------------------- after a change

## Puts the old screen away without taking it out of the tree. Most rebuilds happen while a button is
## being pressed, and after a tap the finger's own event still goes to that button: out of the tree,
## Godot logs '"!is_inside_tree()" is true' from can_process. Hidden nodes take no room in a container.
func _clear(box: Node) -> void:
	for child in box.get_children():
		child.visible = false
		child.queue_free()

func _where(key: String) -> Vector2:
	var b: Button = button(key)
	if b == null or not is_instance_valid(b):
		return size * 0.5
	return b.get_global_rect().get_center() - global_position

func _done(key: String, words: String, money: int, sound: String, big := false) -> void:
	var at := _where(key)
	var arrived := _fresh.duplicate()
	_sure = ""
	save.call()
	changed.emit()
	_fresh = arrived
	refresh()
	Sfx.play(sound)
	_fx.burst(at - Vector2(0, 16), 46 if big else 16)
	if money != 0:
		_fx.rise(at, ("+" if money > 0 else "-") + Ui.money(absi(money)), GOOD if money > 0 else BAD)
		_bounce(_till)
	_fx.say(words)
	if not arrived.is_empty():
		_twinkle_new.call_deferred(arrived)
	else:
		_pop_card.call_deferred(key)

## Stars on the shelves where pieces have just arrived, once the places are laid out.
func _twinkle_new(ids: Array) -> void:
	await get_tree().process_frame
	var n := 0
	for key in _buttons:
		var b = _buttons[key]
		if is_instance_valid(b) and b is Slot and b.state in ["full", "picked"] and b.piece.get("id", "") in ids:
			_fx.twinkle(b.get_global_rect().get_center() - global_position - Vector2(0, 24), 30.0, n * 0.05)
			n += 1

## The picture on the card that was just bought gives a hop.
func _pop_card(key: String) -> void:
	var b: Button = button(key)
	if b == null or not is_instance_valid(b):
		return
	var card: Node = b
	while card != null and not card.has_meta("art"):
		card = card.get_parent()
	if card != null:
		_bounce(card.get_meta("art"))

func _bounce(what: Control) -> void:
	what.pivot_offset = what.size * 0.5
	what.scale = Vector2(1.22, 1.22)
	create_tween().tween_property(what, "scale", Vector2.ONE, 0.4).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

func _no(words: String) -> void:
	Sfx.play("bad")
	_fx.say(words)

# ---------------------------------------------------------------- the frame

func _build() -> void:
	var shade := ColorRect.new()
	shade.color = Color(0.23, 0.14, 0.27, 0.82)
	Ui.full(shade, false)
	add_child(shade)
	_panel = PanelContainer.new()
	var frame := Style.box(Style.CREAM, 22, 4, Style.INK, 10)
	frame.content_margin_top = 29    # room for the awning
	_panel.add_theme_stylebox_override("panel", frame)
	Ui.full(_panel, false)
	add_child(_panel)
	var awning := Deco.new("awning")
	awning.set_anchors_preset(Control.PRESET_TOP_WIDE)
	awning.name = "Awning"
	add_child(awning)
	var stack := Ui.vbox(6)
	_panel.add_child(stack)

	var head := Ui.hbox(8)
	stack.add_child(head)
	head.add_child(Icons.new("exp1", Style.PINK, 40))
	var title := Style.label("Office", 28, Style.PLUM)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.clip_text = true
	head.add_child(title)
	_till = PanelContainer.new()
	_till.add_theme_stylebox_override("panel", Style.box(Color("#ffe27a"), 16, 3, Style.INK, 7))
	head.add_child(_till)
	var takings := Ui.hbox(6)
	_till.add_child(takings)
	takings.add_child(Icons.new("bill", Style.GREEN, 30))
	_money = Style.label("", 23, Style.INK)
	takings.add_child(_money)
	var done := Style.button("Done", Style.GREEN, 20, Color.WHITE)
	done.custom_minimum_size = Vector2(88, 46)
	done.pressed.connect(close)
	_buttons["close"] = done
	head.add_child(done)

	var row := Ui.hbox(8)
	_level_row = row
	stack.add_child(row)
	_star = Icons.new("level", Style.GOLD, 42)
	row.add_child(_star)
	var level_stack := Ui.vbox(1)
	level_stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(level_stack)
	var progress := Ui.hbox(8)    # the words stand beside the bar, clear of the end of its fill
	level_stack.add_child(progress)
	_bar = ProgressBar.new()
	_bar.show_percentage = false
	_bar.custom_minimum_size = Vector2(60, 18)
	_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_bar.add_theme_stylebox_override("background", Style.box(Color("#eadfe6"), 9, 2, Style.INK, 0))
	_bar.add_theme_stylebox_override("fill", Style.box(Color("#ffc531"), 9, 2, Style.INK, 0))
	progress.add_child(_bar)
	_bar_words = Style.label("", 14, Style.INK)
	progress.add_child(_bar_words)
	_next_news = _short("", 13, Style.PLUM)
	level_stack.add_child(_next_news)

	_tabs = Ui.hbox(6)
	stack.add_child(_tabs)
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.scroll_deadzone = 14    # so a tap on a button is not taken for a drag
	stack.add_child(_scroll)
	_body = Ui.vbox(8)
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.add_child(_body)
	_foot = Ui.vbox(6)
	stack.add_child(_foot)

	_fx = Fx.new()
	Ui.full(_fx)
	add_child(_fx)

	suite = SuiteScreen.new()
	suite.name = "Suite"
	Ui.full(suite, false)
	suite.closed.connect(_on_suite_closed)
	suite.changed.connect(changed.emit)
	add_child(suite)

func _fit() -> void:
	if _panel == null:
		return
	var side := maxf(6.0, (size.x - MAX_WIDTH) * 0.5)
	_panel.offset_left = side
	_panel.offset_right = -side
	_panel.offset_top = 6.0
	_panel.offset_bottom = -8.0
	var awning: Control = get_node("Awning")
	awning.offset_left = side - 2.0
	awning.offset_right = -side + 2.0
	awning.offset_top = 4.0
	awning.offset_bottom = 30.0
	if visible and _wanted_layout() != _layout:
		refresh.call_deferred()

## Room across the list: panel padding, border and the scroll bar taken off.
func _inner_width() -> float:
	return minf(size.x - 12.0, MAX_WIDTH) - 42.0

## {across, row height, wide}: the fewest gaps and the biggest pictures that the screen allows.
func _wanted_layout() -> Vector3i:
	var width := _inner_width() - 24.0
	var count := maxi(capacity(), Game.stock.size())
	var room := size.y - 353.0    # what is left for the shelves between the header and the buttons
	var best := Vector2i(3, 150)
	var best_score := -INF
	for across in range(3, 9):
		var w := width / across
		if w < 108.0 and across > 3:
			break
		var rows := ceili(float(count) / across)
		var h := clampf(room / rows - 20.0, 140.0, 200.0)
		var words := 76.0 if w < 160.0 else 61.0
		var side := minf(minf(w - 12.0, h - words - 13.0), 112.0)
		# Big pictures, a cabinet that fills the screen, few gaps, little scrolling.
		var used := rows * (h + 20.0)
		var score := side + 0.2 * minf(used, room) - 0.25 * maxf(0.0, used - room) - 9.0 * (rows * across - count)
		if score > best_score:
			best_score = score
			best = Vector2i(across, int(h))
	return Vector3i(best.x, best.y, 1 if _inner_width() >= 660.0 else 0)

func _process(_delta: float) -> void:
	if not visible or _body == null:
		return
	# Wrapped words ask for a tall box before they know their width; shrink back once they do.
	if _body.size.y > maxf(_body.get_combined_minimum_size().y, _scroll.size.y) + 1.0:
		_scroll.queue_sort()
	if _keep_frames > 0:
		_keep_frames -= 1
		_scroll.scroll_vertical = _keep
	_fx.news_area = Rect2(_level_row.global_position - global_position, _level_row.size).grow(2.0)

func _unhandled_key_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		close()

func _set_money(v: float) -> void:
	_shown_money = v
	# Whole dollars while it runs, the cents once it is there.
	_money.text = Ui.money(Game.money if roundi(v) == Game.money else Cents.whole(v))

func _header() -> void:
	if _money == null or not visible:
		return
	# The till counts up or down to what it holds.
	if _money_tween:
		_money_tween.kill()
	if absf(_shown_money - Game.money) < Cents.DOLLAR:
		_set_money(Game.money)
	else:
		_set_money(_shown_money)
		_money_tween = create_tween()
		_money_tween.tween_method(_set_money, _shown_money, float(Game.money), 0.45)
	_star.level = Game.level
	_star.queue_redraw()
	var next := Business.next_level_at(Game.level)
	if next == 0:
		_bar.value = 100.0
		_bar_words.text = "Top level. What a shop!"
		_next_news.text = "Everything is open to you."
	else:
		var from: int = Business.LEVELS[Game.level - 1]
		_bar.value = clampf(100.0 * (Game.xp - from) / (next - from), 0.0, 100.0)
		_bar_words.text = "%d / %d XP to level %d" % [Game.xp, next, Game.level + 1]
		_next_news.text = _two_lines("Next: %s" % Business.LEVEL_NEWS.get(Game.level + 1, ""), 13, size.x - 100.0)

## Breaks words into two lines where one is too wide (a wrapping label would upset the header's height).
func _two_lines(text: String, size_px: int, room: float) -> String:
	var font := ThemeDB.fallback_font
	if font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_px).x <= room:
		return text
	var words := text.split(" ")
	var first := ""
	var i := 0
	while i < words.size() and font.get_string_size(first + words[i], HORIZONTAL_ALIGNMENT_LEFT, -1, size_px).x <= room:
		first += words[i] + " "
		i += 1
	return first.strip_edges() + "\n" + " ".join(words.slice(i))

func _draw_tabs() -> void:
	_clear(_tabs)
	var pictures := {"stock": "ring", "shop": "exp2", "desk": "cut:brilliant", "staff": "cashier", "bills": "bill"}
	var stacked := _inner_width() < 520.0    # five across a phone: the word goes under the picture
	for t in TABS:
		var on: bool = t == tab
		var due: bool = t == "bills" and Ledger.total(Game.books) > 0
		var b := Style.button("", Style.PINK if on else (Style.GOLD if due else Style.PAPER), 18)
		b.custom_minimum_size = Vector2(48, 58 if stacked else 48)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.pressed.connect(show_tab.bind(t))
		_buttons["tab:" + t] = b
		_tabs.add_child(b)
		var face: BoxContainer = Ui.vbox(0) if stacked else Ui.hbox(5)
		face.alignment = BoxContainer.ALIGNMENT_CENTER
		face.mouse_filter = Control.MOUSE_FILTER_IGNORE
		Ui.full(face)
		b.add_child(face)
		var art := Icons.new(pictures[t], Color("#8fc8ff") if t == "desk" else Style.TEAL, 30 if _wide else 26)
		art.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		face.add_child(art)
		var words := Style.label(TAB_NAMES[t], 18 if _wide else (14 if stacked else 17), Color.WHITE if on else Style.INK)
		words.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		words.mouse_filter = Control.MOUSE_FILTER_IGNORE
		words.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		face.add_child(words)

# ---------------------------------------------------------------- pieces of a screen

func _button(parent: Node, key: String, text: String, fill: Color, call: Callable, why := "", ink := Style.INK) -> Button:
	var b := Style.button(text if why == "" else why, fill, 18, ink if why == "" else Style.INK)
	if why != "":
		var owned := why in ["Yours", "Learned", "Hired"]
		b.add_theme_stylebox_override("disabled", Style.box(Color("#bfead9") if owned else Color("#e8dfe6"), 16, 3,
			Color(Style.INK, 0.35), 10))
		b.add_theme_color_override("font_disabled_color", Color("#1c6b35") if owned else Color(Style.INK, 0.66))
		b.disabled = true
	b.custom_minimum_size = Vector2(118, 46)
	b.mouse_filter = Control.MOUSE_FILTER_PASS    # a finger may drag the list from a button
	b.pressed.connect(call)
	_buttons[key] = b
	parent.add_child(b)
	return b

func _heading(text: String, note := "") -> void:
	_body.add_child(Ui.text(text, 23, Style.PLUM))
	if note != "":
		_body.add_child(Ui.text(note, 15, Style.SOFT))

## A grid of cards: `wide` across on a broad screen, `narrow` across on an upright phone.
func _grid(wide: int, narrow := 1) -> GridContainer:
	var g := GridContainer.new()
	g.columns = clampi(int(_inner_width() / 200.0), 1, wide) if _wide else narrow
	g.add_theme_constant_override("h_separation", 8)
	g.add_theme_constant_override("v_separation", 10)
	_body.add_child(g)
	return g

func _panel_box(parent: Node, fill: Color, radius: int, border: int, pad: int) -> PanelContainer:
	var p := PanelContainer.new()
	var box := Style.box(fill, radius, border, Style.INK, pad)
	if border < 3:
		box.shadow_size = 0
	p.add_theme_stylebox_override("panel", box)
	p.mouse_filter = Control.MOUSE_FILTER_PASS
	parent.add_child(p)
	return p

## The picture on its coloured backdrop, with a padlock or a tick in the corner.
func _picture(parent: Node, icon: Control, tint: Color, badge: String, height: float) -> PanelContainer:
	var back := _panel_box(parent, tint, 14, 2, 4)
	back.custom_minimum_size = Vector2(height, height)
	icon.custom_minimum_size = Vector2(height - 12.0, height - 12.0)
	if badge == "lock":
		icon.modulate = Color(0.82, 0.78, 0.86)
	back.add_child(icon)
	if badge != "":
		var mark := Icons.new(badge, Style.GOLD, 28)
		mark.anchor_left = 1.0
		mark.anchor_right = 1.0
		mark.offset_left = -27.0
		mark.offset_right = 3.0
		mark.offset_top = -5.0
		mark.offset_bottom = 25.0
		icon.add_child(mark)
	return back

func _price(parent: Node, text: String, short: bool) -> void:
	var tag := _panel_box(parent, Color("#fff3c4"), 14, 2, 5)
	tag.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	tag.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var row := Ui.hbox(5)
	tag.add_child(row)
	row.add_child(Icons.new("bill", Style.GREEN, 22))
	row.add_child(Style.label(text + " ", 18, BAD if short else Style.INK))

## A card. opts: tint (behind the picture), badge ("lock", "tick"), fill, price, short (price in red).
## Broad screens stack it like a catalogue page; a phone puts the picture beside the words.
## Returns {words: VBoxContainer, buttons: HFlowContainer}.
func _card(parent: Node, icon: Control, title: String, text: String, opts := {}) -> Dictionary:
	var card := _panel_box(parent, opts.get("fill", Style.PAPER), 18, 3, 10)
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var stack := Ui.vbox(6)
	card.add_child(stack)
	var words := Ui.vbox(3)
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var buttons := HFlowContainer.new()
	buttons.add_theme_constant_override("h_separation", 6)
	buttons.add_theme_constant_override("v_separation", 6)
	var tint: Color = opts.get("tint", PASTEL[0])
	var back: PanelContainer
	var centred: bool = _wide
	if _wide:
		back = _picture(stack, icon, tint, opts.get("badge", ""), 100)
		stack.add_child(words)
		var gap := Control.new()
		gap.size_flags_vertical = Control.SIZE_EXPAND_FILL
		gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
		stack.add_child(gap)
		if opts.has("price"):
			_price(stack, opts.price, opts.get("short", false))
		buttons.alignment = FlowContainer.ALIGNMENT_CENTER
		stack.add_child(buttons)
	else:
		var row := Ui.hbox(10)
		stack.add_child(row)
		back = _picture(row, icon, tint, opts.get("badge", ""), 80)
		back.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		row.add_child(words)
		var bottom := Ui.hbox(8)
		stack.add_child(bottom)
		if opts.has("price"):
			_price(bottom, opts.price, opts.get("short", false))
		buttons.alignment = FlowContainer.ALIGNMENT_END
		buttons.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bottom.add_child(buttons)
	card.set_meta("art", back.get_child(0))
	words.add_child(Ui.text(title, 20, Style.INK, centred))
	if text != "":
		words.add_child(Ui.text(text, 15, Color("#6d5872"), centred))
	return {"words": words, "buttons": buttons}

func _line(card: Dictionary, text: String, color := Style.INK) -> void:
	card.words.add_child(Ui.text(text, 15, color, _wide))

## One line that never widens or heightens its box.
func _short(text: String, size_px: int, color := Style.INK) -> Label:
	var l := Style.label(text, size_px, color)
	l.clip_text = true
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l

func _colour(species: String) -> Color:
	return Gems.SPECIES[species].color

# ---------------------------------------------------------------- the stock tab

func _stock_tab() -> void:
	var places := capacity()
	var filled := Game.stock.size()
	var top := Ui.hbox(10)
	_body.add_child(top)
	var said := Ui.vbox(0)
	said.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(said)
	var head := Style.label("On the shelves: %d of %d" % [filled, places], 22, Style.PLUM)
	head.clip_text = true
	said.add_child(head)
	var note := "Buyers buy only what is shown."
	var colour := Style.SOFT
	if filled == 0:
		note = "Empty counters! Buyers will leave sad."
		colour = BAD
	elif Days.TUTORIAL.has(Game.day):
		note = "During lessons, Mr. Opal restocks for free every morning."
		colour = Style.PLUM
	said.add_child(Ui.text(note, 15, colour))
	if not "sidecases" in Game.upgrades or Game.expansion < Business.EXPANSIONS.size():
		_button(top, "more_places", "More places", Color("#b9e4ff"),
			show_tab.bind("shop")).size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if _selected_index() < 0:
		_selected = {}
	_safe_row()
	_cabinet(maxi(places, filled))
	_stock_foot()

## What is not on the shelves: stones in the safe and pieces waiting for a place.
func _safe_row() -> void:
	if Game.safe.is_empty() and Game.waiting.is_empty():
		return
	var box := _panel_box(_body, Color("#e9dcff"), 16, 3, 8)
	var row := Ui.hbox(10)
	box.add_child(row)
	var words := PackedStringArray()
	if not Game.safe.is_empty():
		words.append("%d %s in the safe" % [Game.safe.size(), "stone" if Game.safe.size() == 1 else "stones"])
	if not Game.waiting.is_empty():
		words.append("%d %s waiting for a place" % [Game.waiting.size(),
			"piece" if Game.waiting.size() == 1 else "pieces"])
	var said := Ui.text(", ".join(words) + ".", 16, Style.INK)
	said.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	said.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(said)
	_button(row, "bench", "Jeweler's bench", Style.TEAL, bench_requested.emit, "", Color.WHITE)

## The display cabinet: wood round velvet, a ledge under each row.
func _cabinet(total: int) -> void:
	var cabinet := _panel_box(_body, WOOD, 18, 4, 8)
	var rows := Ui.vbox(2)
	cabinet.add_child(rows)
	var across := _layout.x
	var shelf: HBoxContainer
	var arrival := 0
	for i in total:
		if i % across == 0:
			var lining := _panel_box(rows, VELVET, 10, 2, 2)
			shelf = Ui.hbox(4)
			lining.add_child(shelf)
			rows.add_child(Deco.new("ledge"))
		var b := _slot(shelf, i)
		if b.piece.get("id", "") in _fresh:
			b.pop(arrival * 0.05)
			arrival += 1
		if i == total - 1:
			while shelf.get_child_count() < across:
				var gap := Control.new()
				gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
				shelf.add_child(gap)

func _slot(shelf: HBoxContainer, index: int) -> Slot:
	var filled := index < Game.stock.size()
	var piece: Dictionary = Game.stock[index] if filled else offer_for_slot(index)
	var state := "full"
	var tag := ""
	if filled:
		state = "picked" if is_same(piece, _selected) else "full"
		tag = Ui.money(piece.price)
	else:
		var cost := Business.wholesale(piece)
		state = "short" if cost > Game.money else "empty"
		tag = ("Need %s" if state == "short" else "Buy %s") % Ui.money(cost)
	var b := Slot.new(piece, state, tag)
	b.custom_minimum_size = Vector2(0, _layout.y)
	b.disabled = state == "short"
	b.pressed.connect(select_slot.bind(index) if filled else buy_slot.bind(index))
	_buttons["slot:%d" % index] = b
	shelf.add_child(b)
	return b

func _stock_foot() -> void:
	var bar: BoxContainer = HBoxContainer.new() if _wide else VBoxContainer.new()
	bar.add_theme_constant_override("separation", 6)
	_foot.add_child(bar)
	var i := _selected_index()
	if i >= 0:
		var piece: Dictionary = Game.stock[i]
		var tray := PanelContainer.new()
		tray.add_theme_stylebox_override("panel", Style.box(Color("#ffe27a"), 14, 3, Style.INK, 6))
		tray.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bar.add_child(tray)
		var row := Ui.hbox(8)
		tray.add_child(row)
		var art := Icons.new(piece.kind, _colour(piece.species), 44)
		art.wear = Business.wear(piece)
		row.add_child(art)
		var words := Ui.vbox(0)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		words.alignment = BoxContainer.ALIGNMENT_CENTER
		row.add_child(words)
		for l in [_short(piece.name, 16), _short("Buyers pay %s" % Ui.money(piece.price), 14, Style.SOFT)]:
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
			words.add_child(l)
		_button(row, "sell_off", "Sell off +%s" % Ui.money(sell_off_price(piece)), Style.PAPER, sell_off, sell_off_block(piece))
	var plan := restock_plan()
	var text := "Restock all (%d)  -  %s" % [plan.count, Ui.money(plan.total)]
	var why := ""
	if plan.count == 0:
		why = "The counters are full"
	elif plan.picks.is_empty():
		why = "Not enough cash"
	elif plan.picks.size() < plan.count:
		text = "Restock %d of %d  -  %s" % [plan.picks.size(), plan.count, Ui.money(plan.cost)]
	var all := _button(bar, "restock_all", text, Style.GREEN, restock_all, why, Color.WHITE)
	all.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	all.add_theme_font_size_override("font_size", 21)
	if plan.count == 0:
		all.add_theme_stylebox_override("disabled", Style.box(Color("#bfead9"), 16, 3, Color(Style.INK, 0.35), 10))
		all.add_theme_color_override("font_disabled_color", Color("#1c6b35"))

# ---------------------------------------------------------------- the shop tab

func _shop_tab() -> void:
	_heading("Shop floor", "A bigger shop holds more and draws more people.")
	var floors := _grid(3)
	for e in Business.EXPANSIONS:
		var id: int = e.id
		var owned := id <= Game.expansion
		var why := expansion_block(id)
		var opts := {"tint": PASTEL[id % PASTEL.size()], "badge": "tick" if owned else ("" if why in ["", "Not enough cash"] else "lock")}
		if owned:
			opts["fill"] = MINT
		else:
			opts["price"] = Ui.money(e.price)
			opts["short"] = Game.money < e.price
		var card := _card(floors, Icons.new("exp%d" % id, Style.PINK, 58), e.name, e.text, opts)
		if id > 1:
			var places := Business.capacity([], id) - Business.capacity([], id - 1)
			var people := Business.extra_customers(id) - Business.extra_customers(id - 1)
			_line(card, "+%d places, +%d customer a day" % [places, people], Style.TEAL.darkened(0.25))
		_button(card.buttons, "expand:%d" % id, "Build it", Style.GOLD, buy_expansion.bind(id), why)
	if Game.expansion < Business.EXPANSIONS.size() and Game.money < int(Business.EXPANSIONS[Game.expansion].price):
		var row := HFlowContainer.new()
		_body.add_child(row)
		_button(row, "to_bank", "Short of cash? Ask the bank", Style.PAPER, show_tab.bind("bills"))
	_office_card()
	_heading("Fittings", "Little touches that pay for themselves.")
	var fittings := _grid(3)
	var n := 0
	for u in Days.UPGRADES:
		var owned: bool = u.id in Game.upgrades
		var opts := {"tint": PASTEL[(n + 3) % PASTEL.size()], "badge": "tick" if owned else ""}
		n += 1
		if owned:
			opts["fill"] = MINT
		else:
			opts["price"] = Ui.money(u.price)
			opts["short"] = Game.money < u.price
		var card := _card(fittings, Icons.new(u.id, Style.PINK, 58), u.name, u.text, opts)
		if u.id == "sidecases":
			_line(card, "+%d places" % (Business.capacity([u.id], 1) - Business.capacity([], 1)), Style.TEAL.darkened(0.25))
		_button(card.buttons, "upgrade:" + u.id, "Buy it", Style.GOLD, request_upgrade.bind(u.id), upgrade_block(u.id))

# ---------------------------------------------------------------- the desk tab

func _bag_row() -> void:
	if Game.rocks.is_empty() and Game.bag.is_empty():
		return
	var box := _panel_box(_body, Color("#e9dcff"), 16, 3, 8)
	var row := Ui.hbox(10)
	box.add_child(row)
	var words := "%d of the prospector's %s still in the bag." % [Game.rocks.size(), "rock" if Game.rocks.size() == 1 else "rocks"]
	if Game.rocks.is_empty():
		words = "The prospector's bag is all done: see the tally."
	var said := Ui.text(words, 16, Style.INK)
	said.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	said.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(said)
	_button(row, "rocks", "Open the bag", Style.TEAL, rocks_requested.emit, "", Color.WHITE)

func _desk_tab() -> void:
	_bag_row()
	if not "desk" in Game.tools:
		_heading("The cutting desk", "Cut stones yourself: for customers who bring their own, and for your counters.")
		_tool_cards()
		_cut_cards()
	elif Game.learned.is_empty():
		_cut_cards()
		_rough_cards()
		_heading("Tools")
		_tool_cards()
	else:
		_rough_cards()
		_cut_cards()
		_heading("Tools")
		_tool_cards()

func _tool_cards() -> void:
	var grid := _grid(3)
	var n := 0
	for id in Business.TOOL_ORDER:
		var t: Dictionary = Business.TOOLS[id]
		var owned: bool = id in Game.tools
		var why := tool_block(id)
		var opts := {"tint": PASTEL[(n + 2) % PASTEL.size()], "badge": "tick" if owned else ("" if why in ["", "Not enough cash"] else "lock")}
		n += 1
		if owned:
			opts["fill"] = MINT
		else:
			opts["price"] = Ui.money(t.price)
			opts["short"] = Game.money < t.price
		var card := _card(grid, Icons.new(id, Style.PINK, 58), t.name, t.text, opts)
		_button(card.buttons, "tool:" + id, "Buy it", Style.GOLD, buy_tool.bind(id), why)

func _cut_cards() -> void:
	_heading("Cuts", "Learn each cut with a short lesson on glass.")
	var grid := _grid(5)
	var n := 0
	for cut in Business.CUT_ORDER:
		var c: Dictionary = Business.CUTS[cut]
		var learned: bool = cut in Game.learned
		var open := Business.cut_open(cut, Game.tools, Game.level)
		var opts := {"tint": PASTEL[n % PASTEL.size()], "badge": "tick" if learned else ("" if open else "lock")}
		n += 1
		var paid := is_paid(cut)
		if learned:
			opts["fill"] = MINT
		else:
			opts["price"] = "Paid" if paid else ("Free" if c.lesson == 0 else Ui.money(c.lesson))
			opts["short"] = not paid and Game.money < c.lesson
		var colour := Style.PINK if learned else Color("#8fc8ff")
		var card := _card(grid, Icons.new("cut:" + cut, colour, 58), c.name, c.text, opts)
		_line(card, "%d %s, worth x%.1f" % [c.facets, "passes" if cut == "cabochon" else "facets", c.value], Style.TEAL.darkened(0.25))
		if not learned and not open:
			_line(card, "Needs level %d and the %s" % [c.level, String(Business.TOOLS[c.tool].name).to_lower()], Style.PLUM)
		var text := "Try again" if paid else "Start lesson"
		_button(card.buttons, "lesson:" + cut, text, Style.TEAL, request_lesson.bind(cut), lesson_block(cut), Color.WHITE)

func _rough_cards() -> void:
	_default_cut()
	var cuts := usable_cuts()
	var full := not Game.rough.is_empty() and Game.stock.size() >= capacity()
	var note := "Cut it yourself; the jewel is set and goes into your counters."
	if full:
		note = "Counters are full: a new piece would go to the trade."
	# A broad screen is short of height: the cuts share the heading's row, so that the whole tray and the
	# supplier's Buy buttons show without scrolling.
	var top: Container = _body
	if _wide:
		top = Ui.hbox(10)
		_body.add_child(top)
	var said := Ui.vbox(2)
	said.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(said)
	said.add_child(Ui.text("Your rough: %d of %d" % [Game.rough.size(), Business.ROUGH_LIMIT], 23, Style.PLUM))
	said.add_child(Ui.text(note, 15, BAD if full else Style.SOFT))
	if not cuts.is_empty():
		var picks: Container
		if _wide:
			picks = Ui.hbox(6)
			picks.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		else:
			picks = HFlowContainer.new()
			picks.add_theme_constant_override("h_separation", 6)
			picks.add_theme_constant_override("v_separation", 6)
		top.add_child(picks)
		for cut in cuts:
			var on: bool = cut == chosen_cut
			var b := _button(picks, "pick:" + cut, Business.CUTS[cut].name, Style.PINK if on else Color.WHITE,
				pick_cut.bind(cut), "", Color.WHITE if on else Style.INK)
			b.custom_minimum_size.x = 104
	if Game.rough.is_empty():
		var empty := _panel_box(_body, Color("#f1e4dc"), 16, 2, 14)
		empty.add_child(Ui.text("The tray is empty. Buy a rough stone below.", 17, Style.PLUM, true))
	else:
		var tray := _grid(6, 2)
		if _wide:    # all six in one row
			tray.columns = clampi(int(_inner_width() / 145.0), 1, Business.ROUGH_LIMIT)
		for i in Game.rough.size():
			var species: String = Game.rough[i]
			var stack := _tile(tray, species, VELVET, Color("#fff4e6"))
			if chosen_cut != "":
				stack.add_child(_short("Perfect: +%s" % Ui.money(Business.perfect_profit(species, chosen_cut)), 15, Color("#ffe27a")))
			_button(stack, "cut:%d" % i, "Cut it", Style.PINK, request_cut.bind(i), cut_block(), Color.WHITE)
	var left := maxi(0, Business.ROUGH_PER_DAY - Game.rough_today)
	_heading("Rough from the supplier", "%s Under each: the profit of a perfect cabochon." %
		("%d left to buy today." % left if left > 0 else "Sold out until tomorrow."))
	var shelf := _grid(4, 2)
	for species in Gems.SPECIES_ORDER:
		var r: Dictionary = Business.ROUGH[species]
		var stack := _tile(shelf, species, Style.PAPER, Style.INK)
		stack.add_child(_short("Perfect: +%s" % Ui.money(Business.perfect_profit(species, "cabochon")), 15, Color("#6d5872")))
		_button(stack, "rough:" + species, "Buy %s" % Ui.money(r.price), Style.GOLD, buy_rough.bind(species),
			rough_block(species))

## A small upright tile for a rough stone.
func _tile(parent: Node, species: String, fill: Color, ink: Color) -> VBoxContainer:
	var tile := _panel_box(parent, fill, 16, 3, 6 if _wide else 8)
	tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var stack := Ui.vbox(3)
	tile.add_child(stack)
	var art := Icons.new("rough", _colour(species), 44 if _wide else 62)
	stack.add_child(art)
	tile.set_meta("art", art)
	stack.add_child(_short("Rough %s" % Gems.SPECIES[species].one, 16 if _wide else 18, ink))
	return stack

# ---------------------------------------------------------------- the staff tab

func _staff_tab() -> void:
	var wages := Business.wages(Game.staff)
	_heading("Your staff", "Wages: %s a day on duty, paid on payday (closing, day %d). Owed so far: %s.%s" % [Ui.money(wages),
		Ledger.payday(Game.day), Ui.money(_wages_owed()),
		"" if Game.staff.is_empty() else (" Days off and goodbyes wait until after closing." if open_shop
		else " They work the counters, and you run the shop from your desk.")])
	if Game.level < Business.ROLES.cashier.level:
		_body.add_child(Ui.text("Hired help arrives at level %d." % Business.ROLES.cashier.level, 16, Style.PLUM))
	var grid := _grid(3)
	for role in Business.ROLE_ORDER:
		var m := member(role)
		if m.is_empty():
			_hire_card(grid, role)
		else:
			_member_card(grid, role, m)

func _role_colour(role: String) -> Color:
	return {"cashier": Style.PINK, "appraiser": Style.TEAL, "cutter": Style.PLUM}[role]

func _role_tint(role: String) -> Color:
	return {"cashier": PASTEL[0], "appraiser": PASTEL[1], "cutter": PASTEL[4]}[role]

func _hire_card(grid: GridContainer, role: String) -> void:
	var r: Dictionary = Business.ROLES[role]
	var why := hire_block(role)
	var card := _card(grid, Icons.new(role, _role_colour(role), 66), r.name, r.text,
		{"tint": _role_tint(role), "badge": "" if why in ["", "Not enough cash"] else "lock",
			"price": Ui.money(r.hire), "short": Game.money < r.hire})
	_line(card, "They keep their tips, and get better with them.", Style.TEAL.darkened(0.25))
	_line(card, "Wage %s a day, paid weekly" % Ui.money(r.wage))
	_button(card.buttons, "hire:" + role, "Hire", Style.GOLD, hire.bind(role), why)

func _member_card(grid: GridContainer, role: String, m: Dictionary) -> void:
	var r: Dictionary = Business.ROLES[role]
	var on: bool = m.get("on", true)
	var card := _card(grid, Icons.new(role, _role_colour(role), 66), "%s the %s" % [m.name, String(r.name).to_lower()], "",
		{"tint": _role_tint(role), "fill": MINT if on else Color("#e8dfe6"), "badge": "tick" if on else ""})
	var pips := Icons.new("pips", Style.GOLD, 22)
	pips.level = m.skill
	pips.custom_minimum_size = Vector2(128, 22)
	pips.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if _wide else Control.SIZE_SHRINK_BEGIN
	card.words.add_child(pips)
	_line(card, _what_skill_means(role, m))
	_experience(card, role, m)
	_line(card, "Worked %d %s." % [m.days, "day" if int(m.days) == 1 else "days"], Color("#6d5872"))
	_line(card, "On duty, %s a day" % Ui.money(r.wage) if on else "Day off, unpaid", GOOD if on else BAD)
	_line(card, "Earned this week: %s" % Ui.money(int(m.get("pay", 0))), Color("#6d5872"))
	# Fixed rows, whatever the words say: "Let go" has a row to itself, so that "Really? Press again"
	# is in the very same place and a second tap can only mean that.
	var rows := Ui.vbox(6)
	rows.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	card.buttons.add_child(rows)
	var work := Ui.hbox(6)
	rows.add_child(work)
	var price := Business.train_cost(m.skill)
	var sure := _sure == role
	var buttons := [_button(work, "train:" + role, "Train %s" % Ui.money(price), Style.GOLD, train.bind(role), train_block(role))]
	# While the shop is open the two that would dodge a day's pay are there, greyed out, with the reason.
	var day_off := duty_block(role)
	if day_off == "":
		buttons.append(_button(work, "duty:" + role, "Day off" if on else "Back to work", Style.PAPER, toggle_duty.bind(role)))
	else:
		buttons.append(_button(rows, "duty:" + role, "", Style.PAPER, toggle_duty.bind(role), "Day off: " + day_off.to_lower()))
	buttons.append(_button(rows, "fire:" + role, "Really? Press again" if sure else "Let go",
			Style.RED.lightened(0.35) if sure else Style.PAPER, fire.bind(role), "Let go: " + LATER.to_lower() if open_shop else ""))
	for b in buttons:
		b.clip_text = true    # equal halves: the words do not set the widths
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL

## The bar their tips fill, toward the next star.
func _experience(card: Dictionary, role: String, m: Dictionary) -> void:
	var step := Business.xp_step(role, int(m.skill))
	if step == 0:
		_line(card, "Top of their trade.", GOOD)
		return
	var bar := ProgressBar.new()
	bar.name = "Experience"
	bar.max_value = step
	bar.value = mini(int(m.get("xp", 0)), step)
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(128, 14)
	bar.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if _wide else Control.SIZE_SHRINK_BEGIN
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_stylebox_override("background", Style.box(Style.PAPER, 7, 2, Style.INK, 0))
	bar.add_theme_stylebox_override("fill", Style.box(Style.TEAL, 7, 2, Style.INK, 0))
	card.words.add_child(bar)
	_line(card, "%s of %s in tips to the next star" % [Ui.money(int(m.get("xp", 0))), Ui.money(step)], Color("#6d5872"))

func _what_skill_means(role: String, m: Dictionary) -> String:
	var skill := int(m.skill)
	match role:
		"appraiser":
			return "Reads %d stones in 100 rightly, in %d seconds" % [roundi(100.0 * Business.accuracy(skill)),
				roundi(Business.inspect_seconds(skill))]
		"cutter":
			# The usual result: the middle of many tries of the cutter's own rule.
			var tries := RandomNumberGenerator.new()
			tries.seed = 1
			var sum := 0.0
			for i in 200:
				sum += Business.cutter_score(m, tries)
			var usual: String = Business.quality_for(sum / 200.0).name
			return "Usually cuts %s, in %d seconds%s" % [usual.to_lower(), roundi(Business.cut_seconds(skill)),
				"" if not Game.learned.is_empty() else ". Learn a cut for them"]
	return "Scans a piece in %s\u00a0s, works out change in %d\u00a0s" % [String.num(snappedf(Business.scan_seconds(skill), 0.1)),
		roundi(Business.pay_seconds(skill, "cash"))]
