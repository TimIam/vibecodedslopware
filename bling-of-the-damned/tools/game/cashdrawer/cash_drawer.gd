extends Control
## The open cash drawer, seen from above, for giving change by hand. Bills and coins are dragged (or tapped) out of
## the drawer onto the mat in front of the customer, and back again. The till's screen says what change
## they should get and how much is on the counter, so there is no sum to do. It opens with the customer's
## money still in their hand: tap it to take it (took_payment), and only then can change be counted out.
## What the customer says is in a speech bubble by that hand.
## A sensible amount of change lies in piles, one for each value. From TOWER_FROM pieces on they are all put on
## one tower, seen from the counter to the shop's ceiling beside the drawer, and FULL_TOWER of them reach it,
## bills, coins or both.
##   var cash = preload("res://cashdrawer/cash_drawer.gd").new()
##   parent.add_child(cash)               # fills its parent; hidden until open()
##   cash.open(total, paid)
##   cash.show_state(on_counter, said)    # whenever the money on the counter changes
## It only shows and reports: the register keeps the count and judges it.
## It reads mouse events only (a finger arrives as those too), and nothing here is ever freed or rebuilt
## while it is being pressed.

const Touch = preload("res://ui/touch.gd")
const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Money = preload("res://cashdrawer/money.gd")
const Bubble = preload("res://flow/bubble.gd")

signal put(value: int)          # one more on the counter
signal took(value: int)         # one back in the drawer
signal hand_over
signal put_all_back
signal took_payment             # their money has gone into the drawer

## In cents. One compartment for each bill, left to right, and under those one cup for each coin.
const BILLS := [5000, 2000, 1000, 500, 100]
const COINS := Money.COINS
const VALUES := BILLS + COINS

# ---- the screen ----
const TOP_BAND := 72.0          # the game's top bar stays clear
const HINT_BAND := 74.0         # the first day: room under it for the tutorial's words
const HINT_BAND_SHORT := 56.0   # less on a phone held sideways, where they take one line
const WIDE_SIZE := Vector2(860, 556)     # drawer on the left, till screen and buttons on the right
const WIDE_ROOM := 960.0        # and what it takes across with a tower up: the drawer must not move for one
const TALL_SIZE := Vector2(420, 740)     # an upright phone: screen, counter, drawer, buttons
const MOST := 1.15              # never drawn bigger than this

# ---- the feel ----
const TAP_PIXELS := 14.0        # moving less than this is a tap, not a drag
const FOLLOW := 28.0            # how tightly a held bill follows the finger
const HELD_LIFT := 20.0
const GRAVITY := 1100.0
const FRICTION := 700.0         # lost each second by something sliding on the mat
const MAX_SLIDE := 500.0
const SNAP := 44.0              # let go this close to its own kind and it goes on that stack
const FLY_TIME := 0.3
const MOST_IN_SLOT := 1.4       # how big a bill lies in its slot, at most
const MOST_IN_CUP := 1.3        # and a coin in its cup
const TAG_ROOM := 32.0          # the foot of a slot, where its value is written
const MOST_PAID := 6            # no more of the customer's money than this are shown flying in

# ---- the tower ----
const TOWER_FROM := 20          # this many pieces on the counter (17 is the most any change needs) and they all go on one tower, until it is empty
const FULL_TOWER := 100         # and this many reach the ceiling; more are squeezed in
const TOWER_BILL := 0.86        # how big its bills are drawn
const TOWER_COIN := 1.12        # and its coins, so that a tower of dimes is still something to look at
const SHAFT := 148.0            # how wide the view up to the ceiling is
const CEILING := 24.0
const SWAY := 10.0              # how far its top leans when it is nearly at the ceiling
const REMARKS := {40: "That's a lot of paper!", FULL_TOWER: "It's at the ceiling!"}
const COIN_REMARK := "That's a lot of coins!"    # in place of the first, when most of it is

const LCD := Color("#d9f7d6")
const WOOD := Color("#d99a62")
const WOOD_LINE := Color("#bd7f49")
const TRAY := Color("#4e3018")
const WELL := Color("#2e1c0e")
const SKIN := Color("#f2b48c")

var compartments := {}          # value -> Control: its slot or cup in the drawer
var mat: Control                # where their change goes
var hand_button: Button
var back_button: Button
var due_label: Label
var counter_label: Label
var message: Label
var bubble: Control
var also := Callable()       # more for that bubble to stay off: the flow's hint
var roomy_top := false          # leave a band for the tutorial's words
var total := 0
var paid := 0
var _raise := 0.0             # under a thumb a held bill rides above it, to be seen

var _pieces: Array = []         # bills and coins out of their compartments, bottom of the pile first
var _held: Dictionary = {}
var _from_counter := false
var _press_at := Vector2.ZERO
var _pointer := Vector2.ZERO
var _travel := 0.0
var _grab_off := Vector2.ZERO
var _tall := false
var _open := 1.0                # the drawer sliding out, 0..1
var _ready_to_give := false
var _pulse := 0.0
var _slot_scale := 1.0          # how big the bills in the slots are, for this shape of screen
var _cup_scale := 1.0           # and the coins in the cups

var _tower := false
var _level := 0                 # pieces on it
var _heap := 0.0                # and how high that makes it, in pieces
var _top_half := 26.0           # from the middle of its top piece to that one's far edge
var _wobble := 1.0              # how unsteady those pieces are, on the whole
var _rise := 0.0                # the view up to the ceiling opening, 0..1
var _pinned := 0.0              # 1 while the ceiling holds the top still
var _clock := 0.0
var _shake := 0.0
var _dust := 0.0
var _remarked := 0              # the biggest tower they have said something about

var _back: Control              # the counter's wood
var _rig: Control
var _counter: Control
var _arm: Control
var _shaft: Control             # the view up to the ceiling, behind the tower
var _tray: Control
var _money: Control             # everything that is loose, above the counter and the drawer
var _hand: Control              # the one under the finger, above the tutorial's arrow too
var _screen: Control
var _spoke := ""
var _head_due: Label
var _head_counter: Label
var _detail: Label
var _tray_home := Vector2.ZERO

func _init() -> void:
	name = "CashDrawer"
	visible = false
	Ui.full(self)
	_back = Control.new()
	_back.mouse_filter = Control.MOUSE_FILTER_STOP     # nothing under the drawer can be pressed
	_back.draw.connect(_draw_back)
	_back.gui_input.connect(_on_input)
	add_child(_back)
	_rig = _part(self, _draw_nothing)
	_counter = _part(_rig, _draw_nothing)
	mat = _part(_counter, _draw_mat)
	_arm = _part(_counter, _draw_arm)
	_shaft = _part(_rig, _draw_shaft)
	_shaft.visible = false
	_tray = _part(_rig, _draw_tray)
	for v in VALUES:
		var slot := _part(_tray, _draw_slot.bind(v))
		compartments[v] = slot
	_screen = _part(_rig, _draw_screen)
	_head_due = _line(_screen, "CHANGE DUE", 17, Color("#2f6b4a"))
	due_label = _line(_screen, "0g", 56, Style.INK)
	_head_counter = _line(_screen, "ON THE COUNTER", 17, Color("#2f6b4a"))
	counter_label = _line(_screen, "0g", 56, Style.INK)
	for l in [due_label, counter_label]:
		l.add_theme_font_override("font", Style.font(Style.TEXT))    # the heading font has no small g
	_detail = _line(_screen, "", 16, Color("#2f6b4a"))
	message = _line(_screen, "", 17, Style.INK)
	message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	for l in [_head_due, due_label, _head_counter, counter_label]:
		l.clip_text = true    # so that it can be placed narrower than its words were a moment ago
	back_button = Style.button("Put it all back", Style.PAPER, 16)
	back_button.pressed.connect(func(): put_all_back.emit())
	_rig.add_child(back_button)
	hand_button = Style.button("Hand it over", Style.PAPER, 24)
	hand_button.pressed.connect(func(): hand_over.emit())
	_rig.add_child(hand_button)
	_money = _part(_rig, _draw_money)
	# The tutorial's pointer is drawn after the whole drawer, so this one is raised over it.
	_hand = _part(_rig, _draw_held)
	RenderingServer.canvas_item_set_z_index(_hand.get_canvas_item(), 10)
	bubble = Bubble.new()
	add_child(bubble)
	resized.connect(_layout)

func _ready() -> void:
	_layout()

# ---------------------------------------------------------------- what the till calls

## The drawer comes out and the customer holds out their money.
func open(sale_total: int, money_paid: int) -> void:
	total = sale_total
	paid = money_paid
	_pieces.clear()
	_held = {}
	_tower = false
	_remarked = 0
	_open = 0.0
	_ready_to_give = false
	visible = true
	_layout()
	var money := Money.pieces_for(paid)
	var coins := 0
	for i in mini(money.size(), MOST_PAID):
		var value: int = money[i]
		var piece := _new_piece(value, _offer_spot(i, coins if Money.is_coin(value) else -1), 0.14 - i * 0.07)
		if Money.is_coin(value):
			coins += 1
		piece.state = "offer"
		_pieces.append(piece)
	_spoke = ""
	show_state([], "")
	_speak("Here you go: %s." % Ui.money(paid))
	Sfx.play("lock")

## Their money is still in their hand.
func offering() -> bool:
	return _pieces.any(func(p): return p.state == "offer")

## Their money, out of their hand and into the drawer.
func take_offered() -> void:
	if not offering():
		return
	var i := 0
	for piece in _pieces:
		if piece.state != "offer":
			continue
		_fly(piece, _slot_centre(piece.value), _turned(piece.value), "paid", 0.45)
		piece.delay = i * 0.09
		piece.to_size = _size_in(piece.value)
		i += 1
	bubble.hush()
	Sfx.play("page")
	show_state([], "")
	took_payment.emit()

## Where their money is on screen, for the tutorial's ring. null once it is taken.
func offered_rect():
	var money: Array = _pieces.filter(func(p): return p.state == "offer")
	if money.is_empty():
		return null
	var around := Rect2(money[0].pos, Vector2.ZERO)
	for piece in money:
		var room := Money.size_of(piece.value)
		around = around.merge(Rect2(piece.pos - room * 0.5, room))
	return _rig.get_global_transform() * around

func _offer_area() -> Rect2:
	return Rect2(_customer_spot() + Vector2(-100.0, -22.0), Vector2(200.0, 122.0))

## Bills fanned out in the hand, and the coins side by side on top of them.
func _offer_spot(i: int, coin := -1) -> Vector2:
	if coin >= 0:
		return _customer_spot() + Vector2(coin * 30.0 - 44.0, 76.0)
	return _customer_spot() + Vector2(i * 16.0 - 24.0, 38.0 + i * 5.0)

func _speak(words: String) -> void:
	# While they hold the money out, the bubble keeps under it as much as beside it.
	var low := 70.0 if offering() else 18.0
	var hand := func() -> Array:
		var at: Vector2 = _rig.get_global_transform() * _customer_spot()
		var under: Vector2 = _rig.get_global_transform() * (_customer_spot() + Vector2(0, low))
		return [at + Vector2(0, -16.0), under]
	var keep := func() -> Array:
		var out := []
		for c in [_tray, hand_button, back_button, due_label, counter_label, _head_due, _head_counter, _detail, message]:
			if c.visible and not (c is Label and c.text == ""):    # the screen's words, not the bare plastic round them
				out.append((c as Control).get_global_rect())
		var money = offered_rect()
		if money != null:
			out.append(money)
		else:    # the counter is where their change is dragged to, and taken back from
			out.append(mat.get_global_rect())
			if _tower:
				out.append(tower_rect())
		for c in get_tree().get_nodes_in_group("fullscreen_slot"):
			if (c as Control).is_visible_in_tree():
				out.append((c as Control).get_global_rect())    # the page's button is over the drawer too
		if also.is_valid():
			out.append_array(also.call())
		return out
	bubble.say("", words, hand, keep, 3.0)

func close() -> void:
	visible = false
	bubble.hush()
	_pieces.clear()
	_held = {}
	_hand.queue_redraw()

func is_open() -> bool:
	return visible

## `on_counter`: the values the till counts as on the counter. `said`: what the customer just said.
func show_state(on_counter: Array, said: String) -> void:
	var sum := 0
	var before := counter_values().size()
	if not _tower and on_counter.size() >= TOWER_FROM:
		_stand_up(true)
	for v in VALUES:
		var want := on_counter.count(v)
		var have: Array = _pieces.filter(func(p): return p.value == v and _counts(p))
		for i in want - have.size():
			var piece := _new_piece(v, _slot_centre(v), _turned(v))
			piece.size = _size_in(v)
			_fly(piece, _spot_for(v, _on_mat(v)), _tilt(v, _on_mat(v)), "fly", FLY_TIME)
			_pieces.append(piece)
		for i in have.size() - want:
			var piece: Dictionary = have[have.size() - 1 - i]
			_send_back(piece)
			if _tower:    # a whole tower comes down from the top, in a stream
				piece.delay = maxi(0, _level - 1 - int(piece.level)) * 0.6 / maxf(60.0, _level)
		sum += want * v
	var due := paid - total
	due_label.text = Ui.money(due)
	counter_label.text = Ui.money(sum)
	counter_label.add_theme_color_override("font_color",
		Color("#1f8a3f") if sum == due else (Style.RED if sum > due else Style.INK))
	_detail.text = "They paid %s for %s" % [Ui.money(paid), Ui.money(total)]
	var spoken := ""
	if said.begins_with("\""):    # what the customer says goes in their bubble, the rest stays on the screen
		spoken = said.get_slice("\"", 1)
		message.text = said.get_slice("\"", 2).strip_edges()
	if spoken != "" and said != _spoke:
		_speak(spoken)
	_spoke = said
	if spoken == "" and on_counter.size() >= before and REMARKS.has(on_counter.size()) and _remarked < on_counter.size():
		_remarked = on_counter.size()
		var coins := on_counter.filter(func(v): return Money.is_coin(v)).size()
		_speak(COIN_REMARK if _remarked < FULL_TOWER and coins * 2 > on_counter.size() else REMARKS[_remarked])
	if said != "":
		if spoken == "":
			message.text = said
	elif offering():
		message.text = "Take their money: tap it."
	elif due == 0:
		message.text = "Paid exactly. Nothing to hand back."
	elif sum == due:
		message.text = "Just right. Hand it over!"
	elif sum > due:
		message.text = "That's more than the change."
	else:
		message.text = "Drag or tap money onto the counter."
	message.add_theme_color_override("font_color", Style.RED if said != "" or sum > due else Style.INK)
	back_button.disabled = on_counter.is_empty()
	hand_button.disabled = offering() or due == 0
	_light(sum == due and due > 0 and not offering())
	mat.queue_redraw()

## The money on the counter goes across to the customer, over the top of whatever comes next.
func send_off(layer: Control) -> void:
	var going := []
	for piece in _pieces:
		if _counts(piece):
			var at: Vector2 = _money.get_global_transform() * _drawn_at(piece) - layer.global_position
			going.append({"value": piece.value, "from": at, "rot": piece.rot, "size": piece.size})
	if going.is_empty():
		return
	var fly := Flyaway.new()
	Ui.full(fly)
	fly.going = going
	fly.to = _rig.get_global_transform() * _customer_spot() - layer.global_position + Vector2(0, -70.0)
	fly.scale_of = _rig.scale.x
	layer.add_child(fly)

class Flyaway extends Control:
	var going: Array = []
	var to := Vector2.ZERO
	var scale_of := 1.0
	var t := 0.0

	func _process(delta: float) -> void:
		t += delta
		if t >= 0.55:
			queue_free()
			return
		queue_redraw()

	func _draw() -> void:
		var apart := minf(0.015, 0.15 / going.size())
		for i in going.size():
			var piece: Dictionary = going[i]
			var k := ease(clampf((t - i * apart) / 0.4, 0.0, 1.0), 2.2)
			var at: Vector2 = (piece.from as Vector2).lerp(to, k)
			var size: float = scale_of * piece.size * (1.0 - 0.6 * k)
			if i < going.size() - 16:    # too many to draw every curl of every wig
				Money.plain(self, piece.value, at, piece.rot + k * 0.6, size)
			else:
				Money.draw(self, piece.value, at, piece.rot + k * 0.6, Vector2.ONE * size)

## A bill or coin of this value lying on the counter, in screen coordinates, or null.
func piece_rect(value: int):
	for i in range(_pieces.size() - 1, -1, -1):
		var piece: Dictionary = _pieces[i]
		if piece.value == value and piece.state == "rest":
			var half: Vector2 = Money.size_of(value) * 0.5 * (_tower_size(value) if _tower else 1.0)
			var xf := _money.get_global_transform()
			return Rect2(xf * (_drawn_at(piece) - half), half * 2.0 * xf.get_scale())
	return null

## The view up to the ceiling with the tower in it, in screen coordinates, or null while there is no tower.
func tower_rect():
	return _rig.get_global_transform() * _shaft_rect() if _tower else null

## How far off the counter the top piece lies, as a part of the way to the ceiling.
func tower_height() -> float:
	var top := _top_piece()
	return float(_pieces[top].floor) / _tower_room() if _tower and top >= 0 else 0.0

## True while anything is still on its way somewhere.
func is_moving() -> bool:
	return _open < 1.0 or _pieces.any(func(p): return p.state != "rest" or p.vel != Vector2.ZERO or p.lift > 0.5)

## Money lying (or about to lie) on the counter, by value.
func counter_values() -> Array:
	return _pieces.filter(func(p): return _counts(p)).map(func(p): return p.value)

# ---------------------------------------------------------------- the pieces

func _new_piece(value: int, at: Vector2, rot: float) -> Dictionary:
	return {"value": value, "pos": at, "vel": Vector2.ZERO, "lift": 0.0, "vy": 0.0, "rot": rot, "rest_rot": rot,
		"size": 1.0, "squash": 0.0, "state": "rest", "t": 0.0, "dur": 0.0, "delay": 0.0, "from": at, "to": at,
		"from_rot": rot, "to_rot": rot, "from_size": 1.0, "to_size": 1.0, "floor": 0.0,
		"level": 0, "under": 0.0}

func _counts(piece: Dictionary) -> bool:
	return piece.state == "rest" or piece.state == "fly" or (piece.state == "held" and _from_counter
		and is_same(piece, _held))

func _on_mat(value: int) -> int:
	return _pieces.filter(func(p): return p.value == value and _counts(p)).size()

func _fly(piece: Dictionary, to: Vector2, to_rot: float, state: String, time: float) -> void:
	piece.pos = _lifted_off(piece)
	piece.state = state
	piece.from = piece.pos
	piece.to = to
	piece.from_rot = piece.rot
	piece.to_rot = to_rot
	piece.rest_rot = to_rot
	piece.from_size = piece.size
	piece.to_size = _tower_size(piece.value) if _tower and state == "fly" else 1.0
	piece.t = 0.0
	piece.dur = time
	piece.delay = 0.0
	piece.vel = Vector2.ZERO
	piece.floor = 0.0

func _send_back(piece: Dictionary) -> void:
	_fly(piece, _slot_centre(piece.value), _turned(piece.value), "back", FLY_TIME)
	piece.to_size = _size_in(piece.value)

## Bills lie along their slots; coins have no way up in particular.
func _turned(value: int) -> float:
	return 0.0 if Money.is_coin(value) else PI * 0.5

func _size_in(value: int) -> float:
	return _cup_scale if Money.is_coin(value) else _slot_scale

func _tower_size(value: int) -> float:
	return TOWER_COIN if Money.is_coin(value) else TOWER_BILL

## The middle of the pile in a cup, from the cup's corner. The value is written beside it.
func _cup_pile(cup: Control) -> Vector2:
	return Vector2(Money.ACROSS[25] * 0.5 * _cup_scale + 7.0, cup.size.y * 0.5 - 2.0)

## The middle of the top bill in this value's slot, or of the top coin in its cup, with the drawer all the
## way out. A hundred has no slot of its own: it goes in with the fifties.
func _slot_centre(value: int) -> Vector2:
	var slot: Control = compartments[mini(value, VALUES[0])]
	if Money.is_coin(value):
		return _tray_home + slot.position + _cup_pile(slot)
	return _tray_home + slot.position + Vector2(slot.size.x * 0.5, (slot.size.y - TAG_ROOM) * 0.5)

func _mat_rect() -> Rect2:
	return Rect2(_counter.position + mat.position, mat.size)

## Letting go here puts money on the counter: anywhere above the drawer, or by the tower. Else it goes back.
func _over_counter(at: Vector2) -> bool:
	return at.y < _tray_home.y - 4.0 or (_tower and _shaft_rect().grow(6.0).has_point(at))

func _customer_spot() -> Vector2:
	return _counter.position + Vector2(_counter.size.x * 0.5, 30.0)

## Where the n-th one of this value goes when it is tapped: on top of its own pile, wherever that is now.
func _spot_for(value: int, n: int) -> Vector2:
	if _tower:
		return _tower_spot(_level, Money.kind(value).untidy)
	for i in range(_pieces.size() - 1, -1, -1):
		var p: Dictionary = _pieces[i]
		if p.value == value and (p.state == "rest" or p.state == "fly"):
			var on: Vector2 = p.to if p.state == "fly" else p.pos
			return _on_mat_point(value, on + Vector2([4.0, -4.0, 3.0, -3.0][n % 4] * (0.5 if Money.is_coin(value) else 1.0), 0.0))
	return _home_spot(value)

## Where each value's pile starts.
func _home_spot(value: int) -> Vector2:
	var r := _mat_rect()
	var at: Vector2
	match value:
		5000: at = Vector2(0.17, 0.33)
		2000: at = Vector2(0.5, 0.33)
		1000: at = Vector2(0.83, 0.33)
		500: at = Vector2(0.17, 0.75)
		100: at = Vector2(0.5, 0.75)
		25: at = Vector2(0.75, 0.58)
		10: at = Vector2(0.91, 0.58)
		5: at = Vector2(0.75, 0.85)
		_: at = Vector2(0.91, 0.85)
	return r.position + r.size * at

func _tilt(value: int, n: int) -> float:
	return [-0.05, 0.08, -0.1, 0.03, 0.11, -0.07][(n + VALUES.find(value)) % 6] * (2.0 if Money.is_coin(value) else 1.0)

func _on_mat_point(value: int, at: Vector2) -> Vector2:
	var half: Vector2 = Money.size_of(value) * 0.5
	var r := _mat_rect()
	return at.clamp(r.position + half + Vector2(2, 2), r.end - half - Vector2(2, 2))

## How high the pile is under this one.
func _floor_of(index: int) -> float:
	var piece: Dictionary = _pieces[index]
	var high := 0.0
	for i in index:
		var under: Dictionary = _pieces[i]
		if under.state != "rest":
			continue
		# A coin has to be well over another to lie on it, or it is only beside it.
		var near := 20.0 if Money.is_coin(under.value) and Money.is_coin(piece.value) else 36.0
		if (under.pos as Vector2).distance_to(piece.pos) < near:
			high = maxf(high, under.floor + Money.kind(under.value).thick)
	return high

func _drawn_at(piece: Dictionary) -> Vector2:
	return _lifted_off(piece) - Vector2(0, float(piece.lift) * 0.4)

## Where it is with whatever is under it taken away.
func _lifted_off(piece: Dictionary) -> Vector2:
	var at := (piece.pos as Vector2) - Vector2(0, piece.floor)
	if _tower and (piece.state == "rest" or piece.state == "fly"):
		at.x += _lean(float(piece.floor) / _tower_room())
	return at

# ---------------------------------------------------------------- the tower

## With enough money on the counter it all goes on one tower, and stays on it until the last is taken off.
func _stand_up(up: bool) -> void:
	_tower = up
	_level = 0
	_heap = 0.0
	_rise = 0.0
	_pinned = 0.0
	_layout()

func _shaft_rect() -> Rect2:
	# Up to the top bar, unless the tutorial's words are there.
	var top := 0.0 if roomy_top else minf(0.0, (TOP_BAND + 8.0 - _rig.position.y) / _rig.scale.y)
	var foot := 398.0 if _tall else 556.0
	return Rect2(268.0 if _tall else 568.0, top, SHAFT, foot - top)

## Where the n-th piece of the tower lies, were there none under it.
func _tower_spot(n: int, untidy := 1.0) -> Vector2:
	var r := _shaft_rect()
	return Vector2(r.get_center().x + [0.0, 2.4, -1.6, 1.0, -2.6, 1.8, -0.6][n % 7] * untidy,
		r.end.y - 12.0 - Money.BILL.y * 0.5 * TOWER_BILL)

func _tower_tilt(n: int) -> float:
	return [0.0, 0.028, -0.03, 0.012, -0.018, 0.034, -0.008, 0.02, -0.036][n % 9]

## How far the top piece can go up before it touches the ceiling: a coin a little further than a wide bill.
func _tower_room() -> float:
	var r := _shaft_rect()
	return _tower_spot(0).y - (r.position.y + CEILING + _top_half)

## How far up a tower one bill's worth of height goes: less when there are more than fit.
func _tower_thick() -> float:
	return _tower_room() / (maxf(_heap, FULL_TOWER) - 1.0)

## The tower leans about, more the higher it is. Held by the ceiling, it is the middle that bends.
func _lean(high: float) -> float:
	var loose := high * high * sin(_clock * 1.9) * SWAY + high * sin(_clock * 23.0) * _shake * 2.5
	return lerpf(loose, sin(high * PI) * sin(_clock * 1.5) * SWAY * 0.7, _pinned) * _wobble

func _top_piece() -> int:
	for i in range(_pieces.size() - 1, -1, -1):
		if _pieces[i].state == "rest" or _pieces[i].state == "fly":
			return i
	return -1

## Everything about the tower that moves by itself. Each piece knows how many are under it.
func _step_tower(delta: float) -> void:
	_clock += delta
	if _held.is_empty() and _pieces.is_empty():
		_stand_up(false)
		return
	var was_full := _heap >= FULL_TOWER
	_level = 0
	_heap = 0.0
	var unsteady := 0.0
	for p in _pieces:
		if p.state == "rest" or p.state == "fly":
			var kind := Money.kind(p.value)
			p.level = _level
			p.under = _heap
			_level += 1
			_heap += kind.high
			unsteady += kind.wobble
	_wobble = unsteady / maxi(1, _level)
	var top := _top_piece()
	if top >= 0:
		var value: int = _pieces[top].value
		_top_half = move_toward(_top_half, Money.size_of(value).y * 0.5 * _tower_size(value), delta * 60.0)
	var full := _heap >= FULL_TOWER
	_pinned = move_toward(_pinned, 1.0 if full else 0.0, delta * 4.0)
	_shake = maxf(0.0, _shake - delta * 2.5)
	_dust = maxf(0.0, _dust - delta * 1.4)
	if _rise < 1.0 or full != was_full:
		_rise = minf(1.0, _rise + delta / 0.3)
		_shaft.queue_redraw()

func _landed_on_tower(piece: Dictionary) -> void:
	_shake = 1.0
	var top: float = piece.under + Money.kind(piece.value).high
	if top >= FULL_TOWER:
		_dust = 1.0
		if piece.under < FULL_TOWER:    # the one that got there
			Sfx.play("stamp")

# ---------------------------------------------------------------- the finger

const FINGER_LIFT := 46.0

func _tap_pixels() -> float:
	return 24.0 if Touch.on() else TAP_PIXELS

func _on_input(event: InputEvent) -> void:
	if not visible:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		var at := _rig_point(event.position)
		if event.pressed:
			press(at)
		else:
			release(at)
		_back.accept_event()
	elif event is InputEventMouseMotion:
		var at := _rig_point(event.position)
		if not _held.is_empty():
			drag(at)
		else:
			var over := _offer_area().has_point(at) if offering() else _piece_at(at) >= 0 or _slot_at(at) != 0
			_back.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if over else Control.CURSOR_ARROW

func _rig_point(local: Vector2) -> Vector2:
	return _rig.get_transform().affine_inverse() * (_back.position + local)

func _piece_at(at: Vector2) -> int:
	var slack := 20.0 if Touch.on() else 8.0
	if _tower:    # anywhere on the tower is its top bill
		var top := _top_piece()
		if top < 0:
			return -1
		var half: Vector2 = Money.BILL * 0.5 * TOWER_BILL
		var foot := _tower_spot(0)
		var high := foot.y - float(_pieces[top].floor)
		return top if Rect2(_shaft_rect().get_center().x - half.x, high - half.y, half.x * 2.0,
			foot.y - high + half.y * 2.0).grow(slack).has_point(at) else -1
	for i in range(_pieces.size() - 1, -1, -1):
		var piece: Dictionary = _pieces[i]
		if piece.state != "rest" and piece.state != "fly":
			continue
		if piece.state == "fly" and not _over_counter(piece.pos):
			continue    # still on its way out of the drawer: a quick second tap there is for another bill
		if Money.covers(piece.value, at - _drawn_at(piece), piece.rot, slack):
			return i
	return -1

func _slot_at(at: Vector2) -> int:
	for v in VALUES:
		var slot: Control = compartments[v]
		if Rect2(_tray.position + slot.position, slot.size).has_point(at):
			return v
	return 0

## A press at `at` (drawer units): picks up what is there.
func press(at: Vector2) -> void:
	if not _held.is_empty():
		return
	if offering():    # their money first
		if _offer_area().has_point(at):
			take_offered()
		return
	var i := _piece_at(at)
	if i >= 0:
		_held = _pieces[i]
		_pieces.remove_at(i)
		_from_counter = true
	else:
		var v := _slot_at(at)
		if v == 0:
			return
		_held = _new_piece(v, _slot_centre(v), _turned(v))
		_held.size = _size_in(v)
		_from_counter = false
	_pieces.append(_held)
	_held.pos = _lifted_off(_held)
	_held.state = "held"
	_held.vel = Vector2.ZERO
	_held.floor = 0.0
	_grab_off = ((_held.pos as Vector2) - at).limit_length(30.0)
	_raise = 0.0
	_press_at = at
	_pointer = at
	_travel = 0.0
	_noise(_held.value)

func drag(at: Vector2) -> void:
	if _held.is_empty():
		return
	_pointer = at
	_travel = maxf(_travel, at.distance_to(_press_at) * _rig.scale.x)

func release(at: Vector2) -> void:
	if _held.is_empty():
		return
	drag(at)
	var piece := _held
	var was_on_counter := _from_counter
	var v: int = piece.value
	_held = {}
	_from_counter = false
	if piece.state != "held":
		return      # the till has already sent it back
	if _travel < _tap_pixels():
		# A tap: across to the other side.
		if was_on_counter:
			_send_back(piece)
			took.emit(v)
		else:
			piece.state = "gone"
			var n := _on_mat(v)
			_fly(piece, _spot_for(v, n), _tilt(v, n), "fly", FLY_TIME)
			put.emit(v)
		return
	if not _over_counter(at - Vector2(0, _raise)):
		_send_back(piece)
		if was_on_counter:
			took.emit(v)
		return
	if _tower:    # wherever it was let go, it hops onto the top
		piece.state = "rest"
		piece.vy = 0.0
		if not was_on_counter:
			put.emit(v)
		return
	# On the counter. It lands where it was let go, slides a little, and joins its own pile if it is close.
	var n := _pieces.filter(func(p): return p.value == v and (p.state == "rest" or p.state == "fly")).size()
	var target: Vector2 = _on_mat_point(v, _pointer - Vector2(0, _raise) + _grab_off)
	var slide: Vector2 = ((target - (piece.pos as Vector2)) * 7.0).limit_length(MAX_SLIDE)
	for other in _pieces:
		if not is_same(other, piece) and other.value == v and other.state == "rest" \
				and (other.pos as Vector2).distance_to(target) < (SNAP if not Money.is_coin(v) else 30.0):
			target = (other.pos as Vector2) + Vector2([3.0, -3.0, 2.0][n % 3], 0.0)
			slide = Vector2.ZERO
			break
	piece.state = "rest"
	piece.rest_rot = _tilt(v, n)
	piece.size = 1.0
	piece.pos = _on_mat_point(v, piece.pos) if slide != Vector2.ZERO else target
	piece.vel = slide
	piece.vy = 0.0
	if not was_on_counter:
		put.emit(v)

## A drag cut short (the window lost focus) goes back where it came from.
func cancel() -> void:
	if _held.is_empty():
		return
	var piece := _held
	_held = {}
	if _from_counter:
		piece.state = "rest"
		if not _tower:
			piece.pos = _on_mat_point(piece.value, piece.pos)
	else:
		_send_back(piece)
	_from_counter = false

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		cancel()

# ---------------------------------------------------------------- running

func _process(delta: float) -> void:
	if visible:
		step(minf(delta, 0.05))

## Moves everything on by delta seconds (tests call this directly).
func step(delta: float) -> void:
	_open = minf(1.0, _open + delta / 0.28)
	_tray.position = _tray_home + Vector2(0, (1.0 - ease(_open, 0.4)) * 70.0)
	var gone := false
	if _tower:
		_step_tower(delta)
	for i in _pieces.size():
		var p: Dictionary = _pieces[i]
		p.squash = maxf(0.0, p.squash - delta * 3.5)
		match p.state:
			"fly", "back", "paid":
				if p.delay > 0.0:
					p.delay -= delta
					continue
				p.t += delta
				var k := clampf(p.t / p.dur, 0.0, 1.0)
				var eased := smoothstep(0.0, 1.0, k)
				p.pos = (p.from as Vector2).lerp(p.to, eased)
				p.lift = sin(k * PI) * 36.0
				p.rot = lerp_angle(p.from_rot, p.to_rot, eased)
				p.size = lerpf(p.from_size, p.to_size, eased)
				if _tower and p.state == "fly":
					p.floor = p.under * _tower_thick() * eased
				if k >= 1.0:
					p.lift = 0.0
					if p.state == "fly":
						p.state = "rest"
						if _tower:
							_landed_on_tower(p)
						else:
							p.floor = _floor_of(i)
						p.squash = 1.0
						p.vy = 0.0
						_noise(p.value)
					else:
						p.state = "gone"
						gone = true
						_noise(p.value)
			"held":
				if Touch.on() and _travel >= _tap_pixels():
					_raise = move_toward(_raise, FINGER_LIFT / maxf(0.5, _rig.scale.x), delta * 420.0)
					_grab_off = _grab_off.lerp(Vector2.ZERO, minf(1.0, delta * 8.0))
				var to := _pointer - Vector2(0, _raise) + _grab_off
				var before: Vector2 = p.pos
				p.pos = before.lerp(to, minf(1.0, delta * FOLLOW))
				p.lift = lerpf(p.lift, HELD_LIFT, minf(1.0, delta * 18.0))
				p.size = lerpf(p.size, 1.08, minf(1.0, delta * 14.0))
				# It swings as it is carried.
				var swing := clampf((p.pos.x - before.x) * 0.02, -0.35, 0.35)
				p.rot = lerp_angle(p.rot, swing, minf(1.0, delta * 12.0))
			"rest" when _tower:
				var k := minf(1.0, delta * 14.0)
				p.size = lerpf(p.size, _tower_size(p.value), k)
				p.rot = lerp_angle(p.rot, _tower_tilt(p.level) * Money.kind(p.value).untidy, k)
				p.pos = (p.pos as Vector2).lerp(_tower_spot(p.level, Money.kind(p.value).untidy), k)
				p.floor = lerpf(p.floor, p.under * _tower_thick(), k)
				p.vel = Vector2.ZERO
				if p.lift > 0.0:
					p.lift = maxf(0.0, p.lift - delta * 160.0)
					if p.lift == 0.0:
						_landed_on_tower(p)
						_noise(p.value)
			"rest":
				p.size = lerpf(p.size, 1.0, minf(1.0, delta * 14.0))
				p.rot = lerp_angle(p.rot, p.rest_rot, minf(1.0, delta * 14.0))
				var vel: Vector2 = p.vel
				if vel != Vector2.ZERO:
					var at: Vector2 = (p.pos as Vector2) + vel * delta
					var kept := _on_mat_point(p.value, at)
					# It bumps off the edge of the mat.
					if absf(kept.x - at.x) > 0.01:
						vel.x = -vel.x * 0.4
					if absf(kept.y - at.y) > 0.01:
						vel.y = -vel.y * 0.4
					p.pos = kept
					p.vel = vel.move_toward(Vector2.ZERO, FRICTION * delta)
				var floor_now := _floor_of(i)
				p.floor = move_toward(p.floor, floor_now, delta * 220.0)
				if p.lift > 0.0 or p.vy > 0.0:
					p.vy -= GRAVITY * delta
					p.lift += p.vy * delta
					if p.lift <= 0.0:
						p.lift = 0.0
						if p.vy < -90.0:
							p.squash = 1.0
							_noise(p.value)
						p.vy = 0.0      # it does not bounce
	if gone:
		_pieces = _pieces.filter(func(p): return p.state != "gone")
	if _ready_to_give:
		_pulse += delta
	hand_button.pivot_offset = hand_button.size * 0.5
	hand_button.scale = Vector2.ONE * (1.0 + (0.025 * absf(sin(_pulse * 3.5)) if _ready_to_give else 0.0))
	_money.queue_redraw()
	_hand.queue_redraw()

## The noise it makes, picked up or put down: paper rustles, a coin clinks.
func _noise(value: int) -> void:
	Sfx.play("clink" if Money.is_coin(value) else "page")

## The hand-over button lights up when the money on the counter is right.
func _light(on: bool) -> void:
	if not on:
		_pulse = 0.0
	_ready_to_give = on
	# Never greyed out: it can be pressed with the wrong amount, and too much is then given away.
	var fill := Style.GREEN if on else Style.GOLD
	var ink := Color.WHITE if on else Style.INK
	for state in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color"]:
		hand_button.add_theme_color_override(state, ink)
	var rim := Style.GOLD if on else Style.INK
	var border := 6 if on else 3
	hand_button.add_theme_stylebox_override("normal", Style.box(fill, 18, border, rim, 8))
	hand_button.add_theme_stylebox_override("hover", Style.box(fill.lightened(0.12), 18, border, rim, 8))
	hand_button.add_theme_stylebox_override("pressed", Style.box(fill.darkened(0.14), 18, border, rim, 8))
	hand_button.add_theme_stylebox_override("hover_pressed", Style.box(fill.darkened(0.14), 18, border, rim, 8))

# ---------------------------------------------------------------- where things go

func _layout() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	var was_tall := _tall
	_tall = size.y > size.x
	_back.position = Vector2(0, TOP_BAND)
	_back.size = Vector2(size.x, maxf(0.0, size.y - TOP_BAND))
	var band := TOP_BAND + 2.0
	if roomy_top:
		band = TOP_BAND + (HINT_BAND if size.y > 560.0 else HINT_BAND_SHORT)
	var base := TALL_SIZE if _tall else WIDE_SIZE
	var high := size.y - band - 6.0
	var k := maxf(0.2, minf(minf((size.x - 10.0) / (base.x if _tall else WIDE_ROOM), high / base.y), MOST))
	_rig.size = base
	_rig.scale = Vector2(k, k)
	var left := (size.x - base.x * k) * 0.5
	if not _tall:
		left = minf(left, size.x - 5.0 - WIDE_ROOM * k)
	_rig.position = Vector2(left, band + maxf(0.0, (high - base.y * k) * 0.5))
	_money.size = base
	# The size of the figures first: a label cannot be placed shorter than its own words.
	var figures := (34 if _tall else 54) if _tower else (46 if _tall else 72)
	due_label.add_theme_font_size_override("font_size", figures)
	counter_label.add_theme_font_size_override("font_size", figures)
	for l in [_head_due, _head_counter]:
		l.add_theme_font_size_override("font_size", 12 if _tower and _tall else 17)
	_detail.add_theme_font_size_override("font_size", 14 if _tower else 16)
	_detail.visible = not (_tower and _tall)
	if _tall:
		_place(_screen, Rect2(0, 0, 420, 142))
		_place(_counter, Rect2(0, 170, 420, 232))    # the gap above is room for what they say
		_place(mat, Rect2(4, 34, 412, 194))
		_tray_home = Vector2(0, 402)
		_place(_tray, Rect2(_tray_home, Vector2(420, 272)))
		_place_slots(Rect2(8, 10, 76, 174), 82.0, Rect2(8, 191, 95, 72), 103.0)
		_place(back_button, Rect2(0, 680, 148, 58))
		_place(hand_button, Rect2(158, 680, 262, 58))
		_place(_head_due, Rect2(8, 8, 200, 22))
		_place(due_label, Rect2(8, 26, 200, 64))
		_place(_head_counter, Rect2(212, 8, 200, 22))
		_place(counter_label, Rect2(212, 26, 200, 64))
		_place(_detail, Rect2(8, 90, 404, 20))
		_place(message, Rect2(8, 111, 404, 24))
		message.add_theme_font_size_override("font_size", 15 if _tower else 17)
	else:
		_place(_screen, Rect2(572, 0, 288, 404))
		_place(_counter, Rect2(0, 0, 560, 240))
		_place(mat, Rect2(8, 38, 544, 196))
		_tray_home = Vector2(0, 244)
		_place(_tray, Rect2(_tray_home, Vector2(560, 312)))
		_place_slots(Rect2(11, 12, 102, 198), 109.0, Rect2(11, 218, 129, 82), 136.3)
		_place(hand_button, Rect2(572, 414, 288, 82))
		_place(back_button, Rect2(572, 504, 288, 52))
		_place(_head_due, Rect2(8, 16, 272, 24))
		_place(due_label, Rect2(8, 38, 272, 100))
		_place(_head_counter, Rect2(8, 152, 272, 24))
		_place(counter_label, Rect2(8, 174, 272, 100))
		_place(_detail, Rect2(8, 288, 272, 24))
		_place(message, Rect2(14, 320, 260, 74))
		message.add_theme_font_size_override("font_size", 17 if _tower else 19)
	if _tower:
		_make_way(left)
	_shaft.visible = _tower
	_tray.position = _tray_home + Vector2(0, (1.0 - ease(_open, 0.4)) * 70.0)
	# Turned the other way up, the piles move with the counter.
	var held_out := 0
	var coins_out := 0
	for p in _pieces:
		if p.state == "offer":
			p.pos = _offer_spot(held_out, coins_out if Money.is_coin(p.value) else -1)
			held_out += 1
			if Money.is_coin(p.value):
				coins_out += 1
	if was_tall != _tall:
		var seen := {}
		for p in _pieces:
			if (p.state == "rest" or p.state == "fly") and not _tower:
				var n: int = seen.get(p.value, 0)
				seen[p.value] = n + 1
				p.state = "rest"
				p.pos = _home_spot(p.value) + Vector2([0.0, 4.0, -4.0, 2.0, -2.0][n % 5], 0.0)
				p.vel = Vector2.ZERO
				p.lift = 0.0
			elif p.state == "back" or p.state == "paid":
				p.to = _slot_centre(p.value)
				p.to_size = _size_in(p.value)
	for c in [_back, _counter, mat, _arm, _shaft, _tray, _screen, _money]:
		c.queue_redraw()
	for v in VALUES:
		compartments[v].queue_redraw()

## The till's screen draws in beside the tower. The drawer itself never moves: a finger may be tapping it.
func _make_way(left: float) -> void:
	var r := _shaft_rect()
	_place(_shaft, r)
	if _tall:
		_place(_screen, Rect2(0, 0, 262, 116))
		_place(_head_due, Rect2(6, 8, 122, 18))
		_place(due_label, Rect2(6, 24, 122, 44))
		_place(_head_counter, Rect2(132, 8, 126, 18))
		_place(counter_label, Rect2(132, 24, 126, 44))
		_place(message, Rect2(8, 64, 246, 46))
		return
	var from := r.end.x + 8.0
	var wide := minf(288.0, (size.x - 5.0 - left) / _rig.scale.x - from)
	_place(_screen, Rect2(from, 0, wide, 404))
	for l in [_head_due, due_label, _head_counter, counter_label, _detail, message]:
		_place(l, Rect2(8, l.position.y, wide - 16.0, l.size.y))
	_place(hand_button, Rect2(from, 414, wide, 82))
	_place(back_button, Rect2(from, 504, wide, 52))

func _place(c: Control, r: Rect2) -> void:
	c.position = r.position
	c.size = r.size

## The first slot is `first`, the rest follow it every `step` across. The bills lie along them. The coins'
## cups stand in a row of their own in front, from `cup` on.
func _place_slots(first: Rect2, step_x: float, cup: Rect2, cup_step: float) -> void:
	for i in BILLS.size():
		_place(compartments[BILLS[i]], Rect2(first.position + Vector2(i * step_x, 0), first.size))
	for i in COINS.size():
		_place(compartments[COINS[i]], Rect2(cup.position + Vector2(i * cup_step, 0), cup.size))
	_cup_scale = minf(MOST_IN_CUP, (cup.size.y - 18.0) / Money.ACROSS[25])
	_slot_scale = minf(MOST_IN_SLOT, minf((first.size.x - 8.0) / Money.BILL.y,
		(first.size.y - TAG_ROOM - 20.0) / Money.BILL.x))

func _part(parent: Control, draw_it: Callable) -> Control:
	var c := Control.new()
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(draw_it.bind(c))
	parent.add_child(c)
	return c

func _line(parent: Control, text: String, size_px: int, color: Color) -> Label:
	var l := Style.label(text, size_px, color)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l

# ---------------------------------------------------------------- drawing

func _draw_nothing(_c: Control) -> void:
	pass

## The counter top, all the way to the edges of the screen.
func _draw_back() -> void:
	var w := _back.size.x
	var h := _back.size.y
	var top := Style.box(WOOD, 0, 0, Style.INK, 0)
	top.corner_radius_top_left = 26
	top.corner_radius_top_right = 26
	top.border_width_top = 5
	_back.draw_style_box(top, Rect2(0, 0, w, h))
	var y := 74.0
	var i := 0
	while y < h:
		_back.draw_line(Vector2(0, y), Vector2(w, y), WOOD_LINE, 3.0)
		var x := fmod(i * 347.0 + 90.0, 420.0)
		while x < w:
			_back.draw_line(Vector2(x, y - 74.0 if y > 74.0 else 6.0), Vector2(x, y), WOOD_LINE, 3.0)
			x += 420.0
		y += 74.0
		i += 1

## The customer, leaning in from the far side with a hand out for it.
func _draw_arm(c: Control) -> void:
	var mid := _counter.size.x * 0.5
	# Thumb and four fingers, each a fat rounded stroke: [from, to, width].
	var fingers := [[Vector2(mid + 14, 14), Vector2(mid + 35, 30), 15.0], [Vector2(mid - 17, 20), Vector2(mid - 21, 46), 12.0],
		[Vector2(mid - 6, 22), Vector2(mid - 7, 54), 12.0], [Vector2(mid + 6, 22), Vector2(mid + 7, 52), 12.0],
		[Vector2(mid + 17, 18), Vector2(mid + 20, 44), 11.5]]
	var palm := Vector2(mid - 1, 12)
	for layer in [[Color(Style.INK, 0.25), 6.0, Vector2(3, 6)], [Style.INK, 7.0, Vector2.ZERO], [SKIN, 0.0, Vector2.ZERO]]:
		var color: Color = layer[0]
		var grow: float = layer[1]
		var off: Vector2 = layer[2]
		for f in fingers:
			var from: Vector2 = f[0] + off
			var to: Vector2 = f[1] + off
			var wide: float = f[2] + grow
			c.draw_line(from, to, color, wide, true)
			c.draw_circle(to, wide * 0.5, color, true, -1.0, true)
		c.draw_circle(palm + off, 23.0 + grow * 0.5, color, true, -1.0, true)
	# The sleeve stops short of the game's top bar, however little room there is over the counter.
	var top := maxf(-46.0, (TOP_BAND + 6.0 - _rig.position.y) / _rig.scale.y - _counter.position.y)
	c.draw_style_box(Style.box(Style.PINK, 16, 4, Style.INK, 0), Rect2(mid - 32, top, 62, -2.0 - top))
	c.draw_style_box(Style.box(Color.WHITE, 8, 4, Style.INK, 0), Rect2(mid - 30, -10, 58, 17))

func _draw_mat(c: Control) -> void:
	var felt := Style.box(Style.TEAL, 22, 4, Style.INK, 0)
	c.draw_style_box(felt, Rect2(Vector2.ZERO, c.size))
	var inner := Rect2(Vector2.ZERO, c.size).grow(-10.0)
	var stitch := Color(1, 1, 1, 0.55)
	for side in [[inner.position, Vector2(inner.end.x, inner.position.y)], [Vector2(inner.position.x, inner.end.y), inner.end],
			[inner.position, Vector2(inner.position.x, inner.end.y)], [Vector2(inner.end.x, inner.position.y), inner.end]]:
		c.draw_dashed_line(side[0], side[1], stitch, 2.0, 9.0, true, true)
	if counter_values().is_empty():
		c.draw_string(c.get_theme_default_font(), Vector2(0, c.size.y - 17.0), "THEIR CHANGE GOES HERE",
			HORIZONTAL_ALIGNMENT_CENTER, c.size.x, 14, Color(1, 1, 1, 0.6))

func _draw_tray(c: Control) -> void:
	var r := Rect2(Vector2.ZERO, c.size)
	var shade := Style.box(Color(Style.INK, 0.3), 24, 0, Style.INK, 0)
	c.draw_style_box(shade, Rect2(r.position + Vector2(0, 10), r.size))
	c.draw_style_box(Style.box(TRAY, 20, 5, Style.INK, 0), r)
	c.draw_line(Vector2(22, 6.5), Vector2(c.size.x - 22, 6.5), Color(1, 1, 1, 0.3), 3.0, true)

func _draw_slot(c: Control, value: int) -> void:
	var well := Style.box(WELL, 14, 3, Style.INK, 0)
	well.shadow_size = 0
	c.draw_style_box(well, Rect2(Vector2.ZERO, c.size))
	if Money.is_coin(value):
		_draw_cup(c, value)
		return
	# A wad of them lying along the slot, held by the clip.
	var at := Vector2(c.size.x * 0.5, (c.size.y - TAG_ROOM) * 0.5)
	for i in 5:
		Money.draw(c, value, at + Vector2((4 - i) * 0.8, (4 - i) * 3.0), PI * 0.5 + (i - 4) * 0.008,
			Vector2.ONE * _slot_scale, i == 4)
	var clip := Rect2(c.size.x * 0.14, at.y - 33.0 * _slot_scale - 5.0, c.size.x * 0.72, 10)
	c.draw_style_box(Style.box(Color("#cfd3e0"), 5, 3, Style.INK, 0), clip)
	var wide := minf(68.0, c.size.x - 10.0)
	var tag := Rect2((c.size.x - wide) * 0.5, c.size.y - 29, wide, 25)
	_draw_tag(c, value, tag, 18)

func _draw_tag(c: Control, value: int, tag: Rect2, size_px: int) -> void:
	c.draw_style_box(Style.box(Money.TINT[value], 9, 3, Style.INK, 0), tag)
	var font := c.get_theme_default_font()
	while size_px > 8 and font.get_string_size(Money.tag(value), HORIZONTAL_ALIGNMENT_LEFT, -1, size_px).x > tag.size.x - 7.0:
		size_px -= 1
	c.draw_string(font, Vector2(tag.position.x, tag.get_center().y + size_px * 0.36), Money.tag(value),
		HORIZONTAL_ALIGNMENT_CENTER, tag.size.x, size_px, Style.INK)

## A scooped cup with a heap of them in it, and what one is worth beside them.
func _draw_cup(c: Control, value: int) -> void:
	var at := _cup_pile(c)
	var bowl: float = Money.ACROSS[25] * 0.5 * _cup_scale + 3.0
	c.draw_circle(at + Vector2(0, 1), bowl, WELL.darkened(0.25), true, -1.0, true)
	for spot in [Vector2(-5, 5), Vector2(5, 6), Vector2(-3, 0), Vector2(4, -3)]:
		Money.disc(c, value, at + spot * _cup_scale, _cup_scale)
	Money.draw(c, value, at, 0.0, Vector2.ONE * _cup_scale)
	var from := at.x + bowl + 1.0
	_draw_tag(c, value, Rect2(from, at.y - 13.0, c.size.x - from - (2.0 if _tall else 5.0), 28), 15 if _tall else 20)

func _draw_screen(c: Control) -> void:
	var glass := Style.box(LCD, 18, 5, Style.INK, 0)
	c.draw_style_box(glass, Rect2(Vector2.ZERO, c.size))
	var rule := Color("#2f6b4a", 0.35)
	if _tall:
		c.draw_line(Vector2(c.size.x * 0.5, 14), Vector2(c.size.x * 0.5, 62 if _tower else 80), rule, 3.0, true)
	else:
		c.draw_line(Vector2(24, 142), Vector2(c.size.x - 24, 142), rule, 3.0, true)
		c.draw_line(Vector2(24, 278), Vector2(c.size.x - 24, 278), rule, 3.0, true)

## The far wall behind the counter, from the felt up to the ceiling.
func _draw_shaft(c: Control) -> void:
	var w := c.size.x
	var h := c.size.y
	var top := h * (1.0 - ease(_rise, 0.4))
	var tall := h - top
	c.draw_style_box(Style.box(Color("#efdcb0"), 14, 0, Style.INK, 0), Rect2(0, top, w, tall))
	var felt := h - 74.0
	for i in 5:
		c.draw_rect(Rect2(8.0 + i * 28.5, top + 6.0, 14, maxf(0.0, felt - top - 6.0)), Color("#e6c890"))
	if felt > top:
		c.draw_rect(Rect2(3, felt - 9.0, w - 6.0, 9.0), Style.PAPER)
		c.draw_line(Vector2(3, felt - 9.0), Vector2(w - 3.0, felt - 9.0), Style.INK, 2.0)
	var mat_box := Style.box(Style.TEAL, 14, 0, Style.INK, 0)
	mat_box.corner_radius_top_left = 0
	mat_box.corner_radius_top_right = 0
	c.draw_style_box(mat_box, Rect2(0, maxf(felt, top), w, h - maxf(felt, top)))
	if felt > top:
		c.draw_line(Vector2(3, felt), Vector2(w - 3.0, felt), Style.INK, 2.5)
	# The ceiling and its molding.
	var slab := Style.box(Color.WHITE, 14, 0, Style.INK, 0)
	slab.corner_radius_bottom_left = 0
	slab.corner_radius_bottom_right = 0
	c.draw_style_box(slab, Rect2(0, top, w, CEILING - 8.0))
	c.draw_rect(Rect2(0, top + CEILING - 9.0, w, 8.0), Style.GOLD)
	for y in [CEILING - 9.0, CEILING - 1.0]:
		c.draw_line(Vector2(2, top + y), Vector2(w - 2.0, top + y), Style.INK, 2.0)
	if _heap >= FULL_TOWER:
		for crack in [[Vector2(58, 14), Vector2(48, 9), Vector2(40, 12), Vector2(29, 5)],
				[Vector2(92, 14), Vector2(99, 7), Vector2(109, 10), Vector2(117, 4)]]:
			c.draw_polyline(PackedVector2Array(crack), Style.INK, 2.0, true)
	var frame := Style.box(Color.TRANSPARENT, 14, 4, Style.INK, 0)
	frame.draw_center = false
	c.draw_style_box(frame, Rect2(0, top, w, tall))

func _draw_money(c: Control) -> void:
	if _tower:
		_draw_tower(c)
		return
	for p in _pieces:
		if p.state != "held" and not (p.state != "rest" and p.delay > 0.0):
			_draw_piece(c, p)

## Only the pieces on the outside are drawn in full. Of a bill in the tower no more than its front edge is seen,
## and that is plain rectangles, which the graphics card takes all in one go: a hundred cost less than two bills.
## A coin in it is one picture of a disc, which goes the same way.
func _draw_tower(c: Control) -> void:
	var under := []
	var loose := []
	var top := {}
	for p in _pieces:
		if p.state == "held":
			continue
		var settled: bool = p.state == "back" and p.delay > 0.0    # its turn to go has not come yet
		if p.state == "rest":
			top = p
			settled = (p.pos as Vector2).distance_to(_tower_spot(p.level)) < 12.0
		if settled:
			under.append(p)
		else:
			loose.append(p)
	if not under.is_empty():
		var foot := _tower_spot(0)
		var lowest: int = under[0].value
		var half := Money.size_of(lowest) * 0.5 * _tower_size(lowest)
		var high := _drawn_at(under.back()).y
		c.draw_rect(Rect2(foot.x - half.x + 9.0, high, half.x * 2.0, foot.y - high + (0.0 if Money.is_coin(lowest) else half.y)),
			Color(Style.INK, 0.13))
		Money.shadow(c, lowest, foot, 0.0, _tower_size(lowest), 0.0)
		if is_same(under.back(), top) or top.is_empty():
			loose.push_front(under.pop_back())
		# From the bottom up, one run of bills or of coins at a time.
		var from := 0
		while from < under.size():
			var coins := Money.is_coin(under[from].value)
			var to := from
			while to < under.size() and Money.is_coin(under[to].value) == coins:
				to += 1
			_draw_run(c, under.slice(from, to), coins, to < under.size() or (not loose.is_empty()
				and Money.is_coin(loose[0].value)))
			from = to
	var many := loose.size() > TOWER_FROM
	for p in loose:
		if many and not is_same(p, top):
			Money.plain(c, p.value, _drawn_at(p), p.rot, p.size)
		else:
			_draw_piece(c, p, not is_same(p, top))
	if _dust > 0.0:
		var r := _shaft_rect()
		for i in 9:
			var fall := (1.0 - _dust) * (60.0 + (i * 37) % 50)
			c.draw_circle(Vector2(r.position.x + 14.0 + i * 15.0, r.position.y + CEILING + fall), 1.6 + i % 3,
				Color(1, 1, 1, _dust), true, -1.0, true)

## The outlines of the whole run first, then the pieces. `seen`: a coin lies on it, so the top bill shows.
func _draw_run(c: Control, run: Array, coins: bool, seen: bool) -> void:
	if coins:
		for p in run:
			Money.disc(c, p.value, _drawn_at(p), p.size, false, false, 2.0)
		for p in run:
			Money.disc(c, p.value, _drawn_at(p), p.size, true, p.level % 2 == 1)
		return
	for p in run:
		Money.rim(c, _drawn_at(p), p.rot, p.size, _tower_thick() * Money.kind(p.value).high + 10.0)
	for p in run:
		Money.edge(c, p.value, _drawn_at(p), p.rot, p.size,
			_tower_thick() * Money.kind(p.value).high + 10.0, p.level % 2 == 1)
	if seen:
		Money.plain(c, run.back().value, _drawn_at(run.back()), run.back().rot, run.back().size)

func _draw_held(c: Control) -> void:
	for p in _pieces:
		if p.state == "held":
			_draw_piece(c, p)

func _draw_piece(c: Control, p: Dictionary, shade := true) -> void:
	var at := _drawn_at(p)
	var squash: float = sin(p.squash * 12.0) * p.squash * 0.09
	var big: float = p.size * (1.0 + p.lift * 0.003)
	# The shadow stays on whatever is underneath.
	if shade:
		Money.shadow(c, p.value, (p.pos as Vector2) - Vector2(0, p.floor), p.rot, p.size, p.lift)
	Money.draw(c, p.value, at, p.rot, Vector2(1.0 + squash, 1.0 - squash) * big)
