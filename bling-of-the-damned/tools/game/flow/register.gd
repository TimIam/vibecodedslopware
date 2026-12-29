extends Control
## Ringing up a sale: slide the boxes across the scanner, then take the money. For cash the drawer opens by
## itself, the customer's money is taken out of their hand and their change counted onto the counter
## (cashdrawer/); for a card the total is keyed into the card reader (cardreader/). Nothing here is a button
## that sells something for you, and the player adds nothing up.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const FitScroll = preload("res://flow/fit_scroll.gd")
const CardReader = preload("res://cardreader/card_reader.gd")
const CashDrawer = preload("res://cashdrawer/cash_drawer.gd")
const Money = preload("res://cashdrawer/money.gd")
const Cents = preload("res://data/cents.gd")

signal finished(result: Dictionary)   # {total, over, mistakes}
signal money_moved(amount: int, to_customer: bool)
signal drawer(open: bool)
signal shown(text: String)            # for the customer display on the 3D register
signal mistake(text: String)

const PIECES := CashDrawer.VALUES       # the bills and coins in the drawer, to give change from, in cents
const MOST_PIECES := 6       # nobody counts out more than this for a price with cents in it
const PAY_BEAT := 0.8        # the last box drops into the bag before the drawer opens
const TAKE_BEAT := 0.7       # exact money: it goes into the drawer before the drawer shuts

var checkout: Node = null       # set by the flow: the jewelry boxes and the scanner on the counter
var panel: PanelContainer
var reader: Control             # the card terminal, up while a card is being paid with
var cash: Control               # the open drawer seen from above, up while change is being given
var step := ""                  # ring, pay, take, change, closing, ""
var lines: Array = []           # {name, price}
var rung: Array = []
var method := "cash"
var paid := 0
var total := 0
var hand: Array = []            # bills and coins on the counter, about to be handed over
var mistakes := 0
var gentle := false             # the first day: too much change costs nothing
var note := ""
var main_button: Control        # in the drawer: the next thing to press, for the tutorial's arrow
var _wait := 0.0
var piece_buttons := {}          # value -> its compartment in the open drawer
var _scroll: ScrollContainer
var _body: VBoxContainer

func _init() -> void:
	name = "Register"
	visible = false
	Ui.full(self)
	panel = Style.panel(Style.CREAM, 22, 12)
	panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	Ui.bottom(self).add_child(panel)
	_scroll = FitScroll.new()
	panel.add_child(_scroll)
	_body = Ui.vbox(7)
	_scroll.hold(_body)
	reader = CardReader.new()
	add_child(reader)
	reader.approved.connect(_on_approved)
	reader.wrong.connect(_on_wrong_amount)
	reader.placed.connect(_place_panel)
	cash = CashDrawer.new()
	add_child(cash)
	cash.put.connect(add_change)
	cash.took.connect(remove_change)
	cash.hand_over.connect(func(): give_change())
	cash.put_all_back.connect(clear_change)
	cash.took_payment.connect(_on_taken)
	resized.connect(_refit)

func _process(delta: float) -> void:
	if not visible or _wait <= 0.0:
		return
	_wait -= delta
	if _wait > 0.0:
		return
	if step == "pay" and method != "card":
		_open_drawer()
	elif step == "closing":
		_finish(0)

func open(sale_lines: Array, pay_method: String) -> void:
	lines = sale_lines
	method = pay_method
	rung = []
	for l in lines:
		rung.append(false)
	total = 0
	paid = 0
	hand = []
	mistakes = 0
	note = ""
	_wait = 0.0
	step = "ring"
	reader.close()
	cash.close()
	visible = true
	shown.emit("0g")
	if checkout != null:
		checkout.begin(lines)
	_build()

func close() -> void:
	step = ""
	_wait = 0.0
	visible = false
	reader.close()
	cash.close()
	_unbox()

func _unbox() -> void:
	if checkout != null:
		checkout.end()

## The next box goes across by itself: the Space and Enter keys do this, and so do tests.
func scan_next() -> void:
	if step != "ring":
		return
	if checkout == null or (checkout.scan_next() < 0 and not checkout.is_active()):
		ring_up(rung.find(false))

func price_sum() -> int:
	var s := 0
	for l in lines:
		s += int(l.price)
	return s

func change_due() -> int:
	return paid - total

func in_hand() -> int:
	var s := 0
	for c in hand:
		s += c
	return s

func ring_up(i: int) -> void:
	if step != "ring" or i < 0 or i >= lines.size() or rung[i]:
		return
	rung[i] = true
	total += int(lines[i].price)
	Sfx.play("tick")
	shown.emit(Ui.money(total))
	if not rung.has(false):
		_to_pay()
	_build()

func _to_pay() -> void:
	step = "pay"
	total = price_sum()
	shown.emit(Ui.money(total))
	paid = total
	if method != "card":
		paid = 0
		for piece in money_for(total):
			paid += piece
	if method == "card":
		reader.open(total)
	else:
		_wait = PAY_BEAT

## The bills and coins an amount is made of, biggest first.
static func split(amount: int) -> Array:
	return Money.pieces_for(amount)

## What a customer hands over for a sale: never a bill or coin that is not needed, so taking any one of
## them away leaves less than the price. A round sum over it when there is one, else the exact money. For a
## price with cents in it the round sum may be the next dollar or quarter, and some pay it to the penny.
static func money_for(price: int) -> Array:
	var choices := []
	var steps := [20 * Cents.DOLLAR, 50 * Cents.DOLLAR, 100 * Cents.DOLLAR]
	var cents := price % Cents.DOLLAR
	if cents > 0:
		steps.append_array([Cents.DOLLAR, 25])
	for step in steps:
		@warning_ignore("integer_division")
		var round_sum: int = (price / step + 1) * step
		var money := split(round_sum)
		if round_sum - price < money.back() and not choices.has(money) and (cents == 0 or money.size() <= MOST_PIECES):
			choices.append(money)
	if cents > 0 and split(price).size() <= MOST_PIECES:
		choices.append(split(price))
	if choices.is_empty():
		return split(price)
	@warning_ignore("integer_division")
	return choices[(price / (5 * Cents.DOLLAR) + cents) % choices.size()]

## The drawer comes out with the customer's hand over it, holding their money.
func _open_drawer() -> void:
	_wait = 0.0
	step = "take"
	note = ""
	cash.roomy_top = gentle
	cash.open(total, paid)
	_build()

## Their money has been taken out of their hand.
func _on_taken() -> void:
	if step != "take":
		return
	money_moved.emit(paid, false)    # the shop clinks
	drawer.emit(true)
	if paid == total:    # the right money: nothing to count out
		step = "closing"
		_wait = TAKE_BEAT
	else:
		step = "change"
	_build()

## All of taking the cash at once, for tests and skipping. A card is paid through the reader instead.
func take_payment() -> void:
	if method == "card":
		return
	if step == "pay":
		_open_drawer()
	if step == "take":
		cash.take_offered()
	if step == "closing":
		_finish(0)

## The card went through and the receipt is out: the sale is done.
func _on_approved() -> void:
	if step != "pay" or method != "card":
		return
	shown.emit("PAID")
	_finish(0)

## A wrong amount on the reader costs nothing: it is typed again.
func _on_wrong_amount(_entered: int) -> void:
	mistake.emit("Wrong amount")

## One more bill or coin on the counter.
func add_change(value: int) -> void:
	if step != "change" or not PIECES.has(value):
		return
	hand.append(value)
	note = ""
	_build()

## One back in the drawer.
func remove_change(value: int) -> void:
	if step != "change" or not hand.has(value):
		return
	hand.erase(value)
	note = ""
	_build()

## Everything on the counter back in the drawer.
func clear_change() -> void:
	if step != "change":
		return
	hand = []
	note = ""
	Sfx.play("click")
	_build()

## Returns "right", "short" or "over".
func give_change() -> String:
	if step != "change":
		return ""
	var diff := in_hand() - change_due()
	if diff < 0:
		mistakes += 1
		note = "\"That's %s short.\" Add some more." % Ui.money(-diff)
		mistake.emit(note)
		Sfx.play("bad")
		_build()
		return "short"
	if diff > 0 and gentle:
		mistakes += 1
		note = "\"That's %s too much.\" Take some back." % Ui.money(diff)
		Sfx.play("bad")
		_build()
		return "over"
	money_moved.emit(in_hand(), true)
	cash.send_off(get_parent())
	_finish(maxi(0, diff))
	return "right" if diff == 0 else "over"

func _finish(over: int) -> void:
	var result := {"total": total, "over": over, "mistakes": mistakes}
	step = ""
	visible = false
	reader.close()
	cash.close()
	_unbox()
	drawer.emit(false)
	Sfx.play("kaching")
	finished.emit(result)

## One correct press, for tests and dev skipping.
func auto_step() -> void:
	match step:
		"ring":
			if checkout == null or checkout.scan_next(true) < 0:
				ring_up(rung.find(false))
		"pay":
			if method == "card":
				reader.auto_step()
			else:
				take_payment()
		"take", "closing":
			take_payment()
		"change":
			if in_hand() > change_due():
				clear_change()
				return
			if in_hand() == change_due():
				give_change()
				return
			for c in PIECES:
				if c <= change_due() - in_hand():
					add_change(c)
					return

func _refit() -> void:
	panel.custom_minimum_size.x = minf(_wanted_width(), size.x - 16.0)
	var room := size.y * (0.68 if size.y > size.x else 0.86)
	_scroll.set_max_height(minf(room, size.y - 110.0))
	_place_panel()

## While the card reader is up the panel moves off it: beside it on a wide screen, above it on an upright phone.
func _place_panel() -> void:
	var column: Control = panel.get_parent()
	var right := -8.0
	var bottom := -8.0
	if step == "pay" and method == "card":
		var device: Rect2 = reader.device_rect()
		if size.y > size.x:
			bottom = -(size.y - device.position.y + 4.0)
		else:
			var room := device.position.x - 8.0
			right = -(size.x - room)
			panel.custom_minimum_size.x = minf(panel.custom_minimum_size.x, room - 16.0)
	column.offset_right = right
	column.offset_bottom = bottom

## As wide as the longest thing in the panel, within reason.
func _wanted_width() -> float:
	var wide := 0.0
	for child in _body.get_children():
		if not child.visible:
			continue
		var need := 0.0
		var labels: Array = [child] if child is Label else child.get_children()
		for l in labels:
			if l is Label:
				need += l.get_theme_font("font").get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1,
					l.get_theme_font_size("font_size")).x
		if child is HBoxContainer:
			need += 40.0    # between a name and its price
		wide = maxf(wide, need)
	# The panel's padding and border, and the room kept for a scroll bar.
	return clampf(ceilf(wide) + 56.0, 300.0, 460.0)

func _row(text: String, value: String, size_px := 20) -> HBoxContainer:
	var row := Ui.hbox()
	row.add_child(Ui.text(text, size_px))
	row.add_child(Style.label(value, size_px))
	return row

func _build() -> void:
	Ui.empty(_body)
	main_button = null
	piece_buttons = {}
	# Cash has the whole screen: the drawer, and the till's screen with it.
	var open_drawer := step == "take" or step == "change" or step == "closing"
	panel.visible = not open_drawer
	if open_drawer:
		_show_drawer()
		return
	# Card time on a phone: only the total, so the till's own display stays in view over the reader.
	var card := step == "pay" and method == "card"
	var slim := card and size.y > size.x
	if not slim:
		_body.add_child(Ui.text("Register", 22, Style.PLUM, true))
	if step == "ring":
		# Short, so the boxes and the scanner stay in view above the panel.
		_body.add_child(Ui.text("Slide each box across the scanner, or tap a box.", 16, Style.INK, true))
		for i in lines.size():
			var row := _row(lines[i].name, Ui.money(lines[i].price) if rung[i] else "to scan", 16)
			if not rung[i]:
				for label in row.get_children():
					label.add_theme_color_override("font_color", Style.SOFT)
			_body.add_child(row)
	elif not slim:
		for l in lines:
			_body.add_child(_row(l.name, Ui.money(l.price), 17))
	if step != "ring":
		_body.add_child(_row("Total", Ui.money(total), 22))
	if step == "pay":
		if card:
			if not slim:
				_body.add_child(Ui.text("Paying by card: type the total on the card reader.", 17))
		else:
			_body.add_child(Ui.text("The customer is getting their money out.", 17))
	if note != "":
		_body.add_child(Ui.text(note, 17, Style.RED, true))
	_scroll.scroll_vertical = 0
	_refit.call_deferred()

func _show_drawer() -> void:
	cash.show_state(hand, note)
	piece_buttons = cash.compartments.duplicate()
	var left := change_due() - in_hand()
	if step != "change":
		return
	if left == 0:
		main_button = cash.hand_button
	elif left < 0:
		main_button = cash.back_button
	else:
		for c in PIECES:
			if c <= left:
				main_button = piece_buttons[c]
				break
