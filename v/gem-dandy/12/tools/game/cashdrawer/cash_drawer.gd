extends Control
## The open cash drawer, seen from above, for giving change by hand. Bills are dragged (or tapped) out of
## the drawer onto the mat in front of the customer, and back again. The till's screen says what change
## they should get and how much is on the counter, so there is no sum to do. It opens with the customer's
## money still in their hand: tap it to take it (took_payment), and only then can change be counted out.
## What the customer says is in a speech bubble by that hand.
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

const VALUES := [50, 20, 10, 5, 1]     # one compartment each, left to right

# ---- the screen ----
const TOP_BAND := 72.0          # the game's top bar stays clear
const HINT_BAND := 74.0         # the first day: room under it for the tutorial's words
const HINT_BAND_SHORT := 56.0   # less on a phone held sideways, where they take one line
const WIDE_SIZE := Vector2(860, 556)     # drawer on the left, till screen and buttons on the right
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
const TAG_ROOM := 32.0          # the foot of a slot, where its value is written
const MOST_PAID := 6            # no more of the customer's bills than this are shown flying in

const LCD := Color("#d9f7d6")
const WOOD := Color("#d99a62")
const WOOD_LINE := Color("#bd7f49")
const TRAY := Color("#5d4470")
const WELL := Color("#3f2b4f")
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

var _pieces: Array = []         # bills out of their compartments, bottom of the pile first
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

var _back: Control              # the counter's wood
var _rig: Control
var _counter: Control
var _arm: Control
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
	_tray = _part(_rig, _draw_tray)
	for v in VALUES:
		var slot := _part(_tray, _draw_slot.bind(v))
		compartments[v] = slot
	_screen = _part(_rig, _draw_screen)
	_head_due = _line(_screen, "CHANGE DUE", 17, Color("#2f6b4a"))
	due_label = _line(_screen, "$0", 56, Style.INK)
	_head_counter = _line(_screen, "ON THE COUNTER", 17, Color("#2f6b4a"))
	counter_label = _line(_screen, "$0", 56, Style.INK)
	_detail = _line(_screen, "", 16, Color("#2f6b4a"))
	message = _line(_screen, "", 17, Style.INK)
	message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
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
	_open = 0.0
	_ready_to_give = false
	visible = true
	_layout()
	var bills := Money.bills_for(paid)
	for i in mini(bills.size(), MOST_PAID):
		var value: int = bills[i]
		var piece := _new_piece(value, _offer_spot(i), 0.14 - i * 0.07)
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
		_fly(piece, _slot_centre(piece.value), PI * 0.5, "paid", 0.45)
		piece.delay = i * 0.09
		piece.to_size = _slot_scale
		i += 1
	bubble.hush()
	_rustle()
	show_state([], "")
	took_payment.emit()

## Where their money is on screen, for the tutorial's ring. null once it is taken.
func offered_rect():
	var bills: Array = _pieces.filter(func(p): return p.state == "offer")
	if bills.is_empty():
		return null
	var around := Rect2(bills[0].pos - Money.BILL * 0.5, Money.BILL)
	for piece in bills:
		around = around.merge(Rect2(piece.pos - Money.BILL * 0.5, Money.BILL))
	return _rig.get_global_transform() * around

func _offer_area() -> Rect2:
	return Rect2(_customer_spot() + Vector2(-100.0, -22.0), Vector2(200.0, 122.0))

func _offer_spot(i: int) -> Vector2:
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
			if not (c is Label and c.text == ""):    # the screen's words, not the bare plastic round them
				out.append((c as Control).get_global_rect())
		var money = offered_rect()
		if money != null:
			out.append(money)
		else:    # the counter is where their change is dragged to, and taken back from
			out.append(mat.get_global_rect())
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
	for v in VALUES:
		var want := on_counter.count(v)
		var have: Array = _pieces.filter(func(p): return p.value == v and _counts(p))
		for i in want - have.size():
			var piece := _new_piece(v, _slot_centre(v), PI * 0.5)
			piece.size = _slot_scale
			_fly(piece, _spot_for(v, _on_mat(v)), _tilt(v, _on_mat(v)), "fly", FLY_TIME)
			_pieces.append(piece)
		for i in have.size() - want:
			_send_back(have[have.size() - 1 - i])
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
	if said != "":
		if spoken == "":
			message.text = said
	elif offering():
		message.text = "Take their money: tap the bills."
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
			going.append({"value": piece.value, "from": at, "rot": piece.rot})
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
		for i in going.size():
			var piece: Dictionary = going[i]
			var k := ease(clampf((t - i * 0.015) / 0.4, 0.0, 1.0), 2.2)
			var at: Vector2 = (piece.from as Vector2).lerp(to, k)
			var size := scale_of * (1.0 - 0.6 * k)
			Money.draw(self, piece.value, at, piece.rot + k * 0.6, Vector2.ONE * size)

## A bill of this value lying on the counter, in screen coordinates, or null.
func piece_rect(value: int):
	for i in range(_pieces.size() - 1, -1, -1):
		var piece: Dictionary = _pieces[i]
		if piece.value == value and piece.state == "rest":
			var half: Vector2 = Money.BILL * 0.5
			var xf := _money.get_global_transform()
			return Rect2(xf * (_drawn_at(piece) - half), half * 2.0 * xf.get_scale())
	return null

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
		"from_rot": rot, "to_rot": rot, "from_size": 1.0, "to_size": 1.0, "floor": 0.0}

func _counts(piece: Dictionary) -> bool:
	return piece.state == "rest" or piece.state == "fly" or (piece.state == "held" and _from_counter
		and is_same(piece, _held))

func _on_mat(value: int) -> int:
	return _pieces.filter(func(p): return p.value == value and _counts(p)).size()

func _fly(piece: Dictionary, to: Vector2, to_rot: float, state: String, time: float) -> void:
	piece.state = state
	piece.from = piece.pos
	piece.to = to
	piece.from_rot = piece.rot
	piece.to_rot = to_rot
	piece.rest_rot = to_rot
	piece.from_size = piece.size
	piece.to_size = 1.0
	piece.t = 0.0
	piece.dur = time
	piece.delay = 0.0
	piece.vel = Vector2.ZERO
	piece.floor = 0.0

func _send_back(piece: Dictionary) -> void:
	_fly(piece, _slot_centre(piece.value), PI * 0.5, "back", FLY_TIME)
	piece.to_size = _slot_scale

## The middle of the top bill in this value's slot, with the drawer all the way out. A hundred has no slot
## of its own: it goes in with the fifties.
func _slot_centre(value: int) -> Vector2:
	var slot: Control = compartments[mini(value, VALUES[0])]
	return _tray_home + slot.position + Vector2(slot.size.x * 0.5, (slot.size.y - TAG_ROOM) * 0.5)

func _mat_rect() -> Rect2:
	return Rect2(_counter.position + mat.position, mat.size)

## Above this line, letting go puts money on the counter; below it, back in the drawer.
func _drawer_top() -> float:
	return _tray_home.y - 4.0

func _customer_spot() -> Vector2:
	return _counter.position + Vector2(_counter.size.x * 0.5, 30.0)

## Where the n-th one of this value goes when it is tapped: on top of its own pile, wherever that is now.
func _spot_for(value: int, n: int) -> Vector2:
	for i in range(_pieces.size() - 1, -1, -1):
		var p: Dictionary = _pieces[i]
		if p.value == value and (p.state == "rest" or p.state == "fly"):
			var on: Vector2 = p.to if p.state == "fly" else p.pos
			return _on_mat_point(on + Vector2([4.0, -4.0, 3.0, -3.0][n % 4], 0.0))
	return _home_spot(value)

## Where each value's pile starts.
func _home_spot(value: int) -> Vector2:
	var r := _mat_rect()
	var at: Vector2
	match value:
		50: at = Vector2(0.17, 0.33)
		20: at = Vector2(0.5, 0.33)
		10: at = Vector2(0.83, 0.33)
		5: at = Vector2(0.32, 0.72)
		_: at = Vector2(0.68, 0.72)
	return r.position + r.size * at

func _tilt(value: int, n: int) -> float:
	return [-0.05, 0.08, -0.1, 0.03, 0.11, -0.07][(n + value) % 6]

func _on_mat_point(at: Vector2) -> Vector2:
	var half: Vector2 = Money.BILL * 0.5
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
		if (under.pos as Vector2).distance_to(piece.pos) < 36.0:
			high = maxf(high, under.floor + Money.THICK)
	return minf(high, 60.0)

func _drawn_at(piece: Dictionary) -> Vector2:
	return (piece.pos as Vector2) - Vector2(0, float(piece.floor) + float(piece.lift) * 0.4)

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
	for i in range(_pieces.size() - 1, -1, -1):
		var piece: Dictionary = _pieces[i]
		if piece.state != "rest" and piece.state != "fly":
			continue
		if Money.covers(at - _drawn_at(piece), piece.rot, 20.0 if Touch.on() else 8.0):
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
		_held = _new_piece(v, _slot_centre(v), PI * 0.5)
		_held.size = _slot_scale
		_from_counter = false
	_pieces.append(_held)
	_held.state = "held"
	_held.vel = Vector2.ZERO
	_held.floor = 0.0
	_grab_off = ((_held.pos as Vector2) - at).limit_length(30.0)
	_raise = 0.0
	_press_at = at
	_pointer = at
	_travel = 0.0
	_rustle()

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
	if at.y - _raise >= _drawer_top():
		_send_back(piece)
		if was_on_counter:
			took.emit(v)
		return
	# On the counter. It lands where it was let go, slides a little, and joins its own pile if it is close.
	var n := _pieces.filter(func(p): return p.value == v and (p.state == "rest" or p.state == "fly")).size()
	var target: Vector2 = _on_mat_point(_pointer - Vector2(0, _raise) + _grab_off)
	var slide: Vector2 = ((target - (piece.pos as Vector2)) * 7.0).limit_length(MAX_SLIDE)
	for other in _pieces:
		if not is_same(other, piece) and other.value == v and other.state == "rest" \
				and (other.pos as Vector2).distance_to(target) < SNAP:
			target = (other.pos as Vector2) + Vector2([3.0, -3.0, 2.0][n % 3], 0.0)
			slide = Vector2.ZERO
			break
	piece.state = "rest"
	piece.rest_rot = _tilt(v, n)
	piece.size = 1.0
	piece.pos = _on_mat_point(piece.pos) if slide != Vector2.ZERO else target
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
		piece.pos = _on_mat_point(piece.pos)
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
	var gone := []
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
				if k >= 1.0:
					p.lift = 0.0
					if p.state == "fly":
						p.state = "rest"
						p.floor = _floor_of(i)
						p.squash = 1.0
						p.vy = 0.0
						_rustle()
					else:
						gone.append(p)
						_rustle()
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
			"rest":
				p.size = lerpf(p.size, 1.0, minf(1.0, delta * 14.0))
				p.rot = lerp_angle(p.rot, p.rest_rot, minf(1.0, delta * 14.0))
				var vel: Vector2 = p.vel
				if vel != Vector2.ZERO:
					var at: Vector2 = (p.pos as Vector2) + vel * delta
					var kept := _on_mat_point(at)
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
							_rustle()
						p.vy = 0.0      # paper does not bounce
	for p in gone:
		_pieces.erase(p)
	if _ready_to_give:
		_pulse += delta
	hand_button.pivot_offset = hand_button.size * 0.5
	hand_button.scale = Vector2.ONE * (1.0 + (0.025 * absf(sin(_pulse * 3.5)) if _ready_to_give else 0.0))
	_money.queue_redraw()
	_hand.queue_redraw()

## The only noise a bill makes, picked up or put down.
func _rustle() -> void:
	Sfx.play("page")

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
	var k := maxf(0.2, minf(minf((size.x - 10.0) / base.x, high / base.y), MOST))
	_rig.size = base
	_rig.scale = Vector2(k, k)
	_rig.position = Vector2((size.x - base.x * k) * 0.5, band + maxf(0.0, (high - base.y * k) * 0.5))
	_money.size = base
	# The size of the figures first: a label cannot be placed shorter than its own words.
	due_label.add_theme_font_size_override("font_size", 46 if _tall else 72)
	counter_label.add_theme_font_size_override("font_size", 46 if _tall else 72)
	if _tall:
		_place(_screen, Rect2(0, 0, 420, 142))
		_place(_counter, Rect2(0, 170, 420, 232))    # the gap above is room for what they say
		_place(mat, Rect2(4, 34, 412, 194))
		_tray_home = Vector2(0, 402)
		_place(_tray, Rect2(_tray_home, Vector2(420, 272)))
		_place_slots(Rect2(8, 10, 76, 252), 82.0)
		_place(back_button, Rect2(0, 680, 148, 58))
		_place(hand_button, Rect2(158, 680, 262, 58))
		_place(_head_due, Rect2(8, 8, 200, 22))
		_place(due_label, Rect2(8, 26, 200, 64))
		_place(_head_counter, Rect2(212, 8, 200, 22))
		_place(counter_label, Rect2(212, 26, 200, 64))
		_place(_detail, Rect2(8, 90, 404, 20))
		_place(message, Rect2(8, 111, 404, 24))
		message.add_theme_font_size_override("font_size", 17)
	else:
		_place(_screen, Rect2(572, 0, 288, 404))
		_place(_counter, Rect2(0, 0, 560, 240))
		_place(mat, Rect2(8, 38, 544, 196))
		_tray_home = Vector2(0, 244)
		_place(_tray, Rect2(_tray_home, Vector2(560, 312)))
		_place_slots(Rect2(11, 12, 102, 288), 109.0)
		_place(hand_button, Rect2(572, 414, 288, 82))
		_place(back_button, Rect2(572, 504, 288, 52))
		_place(_head_due, Rect2(8, 16, 272, 24))
		_place(due_label, Rect2(8, 38, 272, 100))
		_place(_head_counter, Rect2(8, 152, 272, 24))
		_place(counter_label, Rect2(8, 174, 272, 100))
		_place(_detail, Rect2(8, 288, 272, 24))
		_place(message, Rect2(14, 320, 260, 74))
		message.add_theme_font_size_override("font_size", 19)
	_tray.position = _tray_home + Vector2(0, (1.0 - ease(_open, 0.4)) * 70.0)
	# Turned the other way up, the piles move with the counter.
	var held_out := 0
	for p in _pieces:
		if p.state == "offer":
			p.pos = _offer_spot(held_out)
			held_out += 1
	if was_tall != _tall:
		var seen := {}
		for p in _pieces:
			if p.state == "rest" or p.state == "fly":
				var n: int = seen.get(p.value, 0)
				seen[p.value] = n + 1
				p.state = "rest"
				p.pos = _home_spot(p.value) + Vector2([0.0, 4.0, -4.0, 2.0, -2.0][n % 5], 0.0)
				p.vel = Vector2.ZERO
				p.lift = 0.0
			elif p.state != "held" and p.state != "offer":
				p.to = _slot_centre(p.value)
				p.to_size = _slot_scale
	for c in [_back, _counter, mat, _arm, _tray, _screen, _money]:
		c.queue_redraw()
	for v in VALUES:
		compartments[v].queue_redraw()

func _place(c: Control, r: Rect2) -> void:
	c.position = r.position
	c.size = r.size

## The first slot is `first`, the rest follow it every `step` across. The bills lie along them.
func _place_slots(first: Rect2, step_x: float) -> void:
	for i in VALUES.size():
		_place(compartments[VALUES[i]], Rect2(first.position + Vector2(i * step_x, 0), first.size))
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
	# A wad of them lying along the slot, held by the clip.
	var at := Vector2(c.size.x * 0.5, (c.size.y - TAG_ROOM) * 0.5)
	for i in 5:
		Money.draw(c, value, at + Vector2((4 - i) * 0.8, (4 - i) * 3.0), PI * 0.5 + (i - 4) * 0.008,
			Vector2.ONE * _slot_scale, i == 4)
	var clip := Rect2(c.size.x * 0.14, at.y - 33.0 * _slot_scale - 5.0, c.size.x * 0.72, 10)
	c.draw_style_box(Style.box(Color("#cfd3e0"), 5, 3, Style.INK, 0), clip)
	var wide := minf(68.0, c.size.x - 10.0)
	var tag := Rect2((c.size.x - wide) * 0.5, c.size.y - 29, wide, 25)
	c.draw_style_box(Style.box(Money.TINT[value], 9, 3, Style.INK, 0), tag)
	var font := c.get_theme_default_font()
	c.draw_string(font, Vector2(tag.position.x, tag.position.y + 19), Ui.money(value), HORIZONTAL_ALIGNMENT_CENTER,
		tag.size.x, 18, Style.INK)

func _draw_screen(c: Control) -> void:
	var glass := Style.box(LCD, 18, 5, Style.INK, 0)
	c.draw_style_box(glass, Rect2(Vector2.ZERO, c.size))
	var rule := Color("#2f6b4a", 0.35)
	if _tall:
		c.draw_line(Vector2(c.size.x * 0.5, 14), Vector2(c.size.x * 0.5, 80), rule, 3.0, true)
	else:
		c.draw_line(Vector2(24, 142), Vector2(c.size.x - 24, 142), rule, 3.0, true)
		c.draw_line(Vector2(24, 278), Vector2(c.size.x - 24, 278), rule, 3.0, true)

func _draw_money(c: Control) -> void:
	for p in _pieces:
		if p.state != "held" and not (p.state != "rest" and p.delay > 0.0):
			_draw_piece(c, p)

func _draw_held(c: Control) -> void:
	for p in _pieces:
		if p.state == "held":
			_draw_piece(c, p)

func _draw_piece(c: Control, p: Dictionary) -> void:
	var at := _drawn_at(p)
	var squash: float = sin(p.squash * 12.0) * p.squash * 0.09
	var big: float = p.size * (1.0 + p.lift * 0.003)
	# The shadow stays on whatever is underneath.
	Money.shadow(c, (p.pos as Vector2) - Vector2(0, p.floor), p.rot, p.size, p.lift)
	Money.draw(c, p.value, at, p.rot, Vector2(1.0 + squash, 1.0 - squash) * big)
