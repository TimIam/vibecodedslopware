extends Node3D
## The hired help seen doing their jobs (his ask: "show the employees actually doing their jobs, like
## counting out change and such. And have him look through a jeweler's loop"), and fidgeting when there is
## none. flow/team.gd says what each one is doing and how far along they are; this turns that into where
## their hands go and what is in them. A thing in a hand is drawn where the hand really is, so nothing floats.
##
## shop.gd calls step() every physics tick for each of them and frame() every drawn frame; stop() puts
## everything back. Places are in the shop's own metres: the counter tops are at 0.48, staff stand at +Z of
## them and customers at -Z.

const Assets = preload("res://shop/assets.gd")
const Bills = preload("res://shop/bills.gd")
const Pose = preload("res://shop/pose.gd")

const TOP := 0.48
## Where each stands to work, and which way they turn. Side on to the desk, so that what is in their hands
## shows past their own big heads.
const SPOT := {"cashier": Vector3(0.93, 0, 0.36), "appraiser": Vector3(2.2, 0, 0.31), "cutter": Vector3(-2.52, 0, 0.34)}
const YAW := {"cashier": PI + 1.45, "appraiser": PI + 1.45, "cutter": PI - 1.2}

const SCANNER := Vector3(0.5, TOP + 0.006, 0.16)
const BOXES_WAITING := Vector3(0.36, TOP + 0.028, 0.14)
const BOXES_DONE := Vector3(0.34, TOP + 0.028, -0.02)
const THEIR_MONEY := Vector3(0.43, TOP + 0.006, -0.05)
## Where the change is held up as it is counted, from the cashier's feet: out on the desk's side of them,
## because a head that size hides anything counted out on the counter in front of it.
const HOLD_UP := Vector3(-0.2, 0.74, 0.3)
const MEET := Vector3(-0.23, 0.6, 0.02)     # where the one hand passes a piece to the other
const CHANGE_PUSHED := Vector3(0.44, TOP + 0.006, -0.03)
const READER_AT := Vector3(0.45, TOP + 0.014, 0.0)
const BILL_SCALE := 1.15
const IDLE_GAP := Vector2(3.0, 8.0)        # seconds between one fidget and the next

var shop: Node3D
var scanner: Node3D

var _now := {}          # who -> {kind, props, held, beeps, stowed, ...}
var _idle := {}         # who -> {what, t, wait}
var _rng := RandomNumberGenerator.new()

func setup(owner_shop: Node3D) -> void:
	shop = owner_shop
	_rng.seed = 41
	scanner = Node3D.new()
	scanner.name = "Scanner"
	scanner.position = SCANNER
	scanner.add_child(Assets.box(Vector3(0.11, 0.012, 0.09), Color("#3b2346"), Vector3.ZERO, 0.004))
	scanner.add_child(Assets.box(Vector3(0.08, 0.004, 0.06), Color("#8fe3d6"), Vector3(0, 0.007, 0)))
	var line := Assets.box(Vector3(0.076, 0.003, 0.006), Color("#ff4a5e"), Vector3(0, 0.01, 0))
	line.material_override = Assets.flat(Color("#ff4a5e"), 0.4, true)
	scanner.add_child(line)
	scanner.visible = false
	add_child(scanner)

## True while this one is busy with a customer's job.
func working(who: String) -> bool:
	return _now.has(who)

## One physics tick. doing is {} with no job in hand; otherwise {"plan": what flow/team.gd made of the job,
## "at": seconds into it}.
func step(who: String, person: Node3D, doing: Dictionary, h: float) -> void:
	if doing.is_empty():
		if _now.has(who):
			stop(who, person)
		return
	var plan: Dictionary = doing.plan
	if _now.has(who) and not is_same(_now[who].plan, plan):
		stop(who, person)
	if not _now.has(who):
		_end_idle(who, person)
		_now[who] = {"plan": plan, "props": {}, "held": {}, "beeps": {}, "person": person, "since": 0.0}
		_arms(person, true)
	var a: Dictionary = _now[who]
	a.since += h
	var at: float = doing.get("at", a.since)
	person.reach = [null, null]
	person.lean = 0.0
	match plan.kind:
		"sale":
			_sale(a, person, plan, at)
		"browse":
			_browse(person, at)
		"look":
			_look(a, person, plan, at)
		"grind":
			_grind(a, person, at)
		"peer":
			_peer(a, person, at)

## Puts everything back: the job is over, or somebody else has taken it on.
func stop(who: String, person: Node3D = null) -> void:
	_end_idle(who, person)
	if not _now.has(who):
		return
	var a: Dictionary = _now[who]
	for node: Node3D in a.props.values():
		node.queue_free()
	if a.has("stowed"):
		shop.goods.stow_fetched(false)
	if a.has("hid_stone") and shop.goods.stones.has("inspect"):
		_show_stone(true)
	if a.has("hid_reader"):
		(a.hid_reader as Node3D).visible = true
	if who == "cashier":
		shop.open_drawer(false)
	if who == "cutter":
		shop.stations.checking = false
		shop.stations.hold_stick(false)
	var them: Node3D = a.person
	if is_instance_valid(them):
		them.reach = [null, null]
		them.lean = 0.0
		_arms(them, false)
	if a.has("customer") and is_instance_valid(a.customer):
		a.customer.reach = [null, null]
		a.customer.lean = 0.0
		_arms(a.customer, false)
	_now.erase(who)

## Held things go where the hands are drawn, between physics ticks too.
func frame() -> void:
	for a: Dictionary in _now.values():
		_carry(a)
	for d: Dictionary in _idle.values():
		if d.has("cloth") and d.has("person") and is_instance_valid(d.person) and d.has("in_hand"):
			d.cloth.position = d.person.hand(1) + Vector3(0, -0.025, 0)

# ---------------- the till ----------------

func _sale(a: Dictionary, person: Node3D, plan: Dictionary, at: float) -> void:
	var customer: Node3D = shop.person_of(plan.customer)
	if customer != null and not a.has("customer"):
		a["customer"] = customer
		_arms(customer, true)
	if customer != null:
		customer.reach = [null, null]
		customer.lean = 0.0
	var count: int = plan.items
	var each: float = plan.scan
	var scanning := each * count
	# The pieces go into their boxes once they have landed by the register.
	if at >= minf(0.6, scanning * 0.3) and not a.has("stowed"):
		a["stowed"] = true
		shop.goods.stow_fetched(true)
	var shown := a.has("stowed")
	for i in count:
		var box := _prop(a, "box%d" % i, _jewel_box)
		box.visible = shown
		var waiting := BOXES_WAITING + Vector3(-0.075 * (i % 3), 0.04 * floorf(i / 3.0), -0.03 * (i % 2))
		var done := BOXES_DONE + Vector3(-0.07 * (i % 3), 0.04 * floorf(i / 3.0), 0)
		var f := at / each - i
		if f <= 0.3:
			box.position = waiting
		elif f < 0.6:
			box.position = _arc(waiting, SCANNER + Vector3(0, 0.035, 0), _ease((f - 0.3) / 0.3), 0.03)
		elif f < 0.95:
			box.position = _arc(SCANNER + Vector3(0, 0.035, 0), done, _ease((f - 0.6) / 0.35), 0.015)
		else:
			box.position = done
		if f >= 0.0 and f < 1.0:
			person.lean = 0.8
			person.reach[1] = box.position + Vector3(0.01, 0.045, 0) if f < 0.85 else SCANNER + Vector3(0.04, 0.12, 0.03)
			person.look_point = box.position
		if f >= 0.6 and not a.beeps.has(i):
			a.beeps[i] = true
			shop.play("scan")
	if at < scanning:
		return
	var p: float = clampf((at - scanning) / maxf(0.01, plan.pay), 0.0, 1.0)
	person.lean = 0.85
	if plan.card:
		_card(a, person, customer, p)
	else:
		_cash(a, person, customer, plan, p)
	# And the boxes go home with them.
	if p > 0.9 and customer != null:
		for i in count:
			var box: Node3D = a.props["box%d" % i]
			box.position = box.position.lerp(customer.hand(1), _ease((p - 0.9) / 0.1))
		customer.reach[1] = BOXES_DONE + Vector3(-0.04, 0.05, 0)
		customer.lean = 1.0

## They lay their money down, it is counted into the drawer a piece at a time, and the change is counted
## out of it a piece at a time into a fan held up in the other hand, then laid down and pushed across. With
## the right money there is a receipt to hand over.
func _cash(a: Dictionary, person: Node3D, customer: Node3D, plan: Dictionary, p: float) -> void:
	var drawer: Vector3 = shop.drawer_point()
	shop.open_drawer(p > 0.12 and p < 0.9)
	var paid: Array = plan.paid
	var lays := 0.14
	if p < lays and customer != null:
		customer.lean = 1.0
		customer.reach[0] = THEIR_MONEY + Vector3(0, 0.06, 0)
	var each := 0.24 / maxf(1.0, paid.size())
	for i in paid.size():
		var bill := _prop(a, "paid%d" % i, _money.bind([paid[i]]))
		var down := THEIR_MONEY + Vector3(0.014 * i, 0.004 * i, 0.008 * i)
		var f := (p - lays - each * i) / each
		bill.visible = p > 0.07 and f < 0.95
		a.held.erase("paid%d" % i)
		if p <= 0.09 and customer != null:
			a.held["paid%d" % i] = [bill, customer, 0, Vector3(0, -0.02 + 0.004 * i, 0)]
		elif f < 0.45:
			bill.position = down
			if f >= 0.0:
				person.reach[1] = down + Vector3(0, 0.045, 0)
				person.look_point = down
		else:
			if f < 0.95:
				a.held["paid%d" % i] = [bill, person, 1, Vector3(0, -0.02, 0)]
				person.reach[1] = drawer
				person.look_point = drawer
			if not a.beeps.has("p%d" % i):
				a.beeps["p%d" % i] = true
				shop.play("page")
	if p < lays:
		person.reach[1] = THEIR_MONEY + Vector3(0.08, 0.1, 0.1)
		person.look_point = THEIR_MONEY
	var change: Array = plan.change
	var n := change.size()
	var held: Vector3 = person.pos + HOLD_UP
	var lay := 0.0 if p < 0.83 else _ease((p - 0.83) / 0.08)    # down from the hand and across
	var things: Array = []
	var passing := false
	if n > 0:
		var span := 0.42 / n
		for i in n:
			var piece := _prop(a, "change%d" % i, _money.bind([change[i]]))
			var f := (p - 0.4 - span * i) / span
			piece.visible = f > 0.4
			a.held.erase("change%d" % i)
			if f >= 0.0 and f < 0.45:
				person.reach[1] = drawer
				person.look_point = drawer
			if f >= 0.45 and f < 0.82:
				a.held["change%d" % i] = [piece, person, 1, Vector3(0, -0.02, 0)]
				piece.rotation = Vector3.ZERO
				person.reach[1] = person.pos + MEET
				person.look_point = person.pos + MEET
				passing = f >= 0.55
			elif f >= 0.82:
				things.append(piece)
				if not a.beeps.has("c%d" % i):
					a.beeps["c%d" % i] = true
					shop.play("page")
	elif p >= 0.4:
		# Rung in at the keys, and the receipt held up, then across the counter.
		var slip := _prop(a, "slip", func(): return Assets.box(Vector3(0.075, 0.005, 0.11), Color("#fffdf4"), Vector3.ZERO, 0.003))
		var keys: Vector3 = shop.room.register.position + Vector3(0.03, 0.13, 0.12)
		slip.visible = p > 0.62
		if p < 0.62:
			person.reach[1] = keys + Vector3(sin(p * 130.0) * 0.035, 0.02 + 0.035 * absf(sin(p * 90.0 * PI)), 0)
			person.look_point = keys
		else:
			things.append(slip)
	# What is counted so far, fanned in the left hand with its face to whoever is looking.
	if p >= 0.4 and p < 0.87 and (n > 0 or p >= 0.62):
		person.lean = 0.3
		person.reach[0] = person.pos + MEET + Vector3(0, 0, 0.05) if passing else held
	var at_hand: Vector3 = person.hand(0) + Vector3(0, 0.02, 0.02)
	for i in things.size():
		var thing: Node3D = things[i]
		var spread := i - (things.size() - 1) * 0.5
		thing.visible = true
		var in_fan := at_hand + Vector3(spread * 0.035, 0.035 - absf(spread) * 0.006, i * 0.004)
		var down := CHANGE_PUSHED + Vector3(spread * 0.022, i * 0.0035, 0)
		thing.position = in_fan.lerp(down, lay)
		thing.rotation = Vector3(0.85 * (1.0 - lay), 0, -spread * 0.22 * (1.0 - lay))
		a.held.erase("fan%d" % i)
		if lay == 0.0:    # stays with the hand between physics ticks too
			a.held["fan%d" % i] = [thing, person, 0, in_fan - person.hand(0)]
		if p >= 0.92 and customer != null:
			thing.position = thing.position.lerp(customer.hand(0), _ease((p - 0.92) / 0.08))
	if p >= 0.83 and p < 0.91 and not things.is_empty():
		person.reach[1] = at_hand.lerp(CHANGE_PUSHED, lay) + Vector3(0, 0.04, 0)
		person.look_point = CHANGE_PUSHED
	elif p >= 0.91 and customer != null:
		person.look_point = customer.pos + Vector3(0, 0.75, 0)
	elif p >= 0.4 and person.reach[1] == null and not things.is_empty():
		person.look_point = at_hand
	if p >= 0.87 and customer != null:
		customer.lean = 1.0
		customer.reach[0] = CHANGE_PUSHED + Vector3(0, 0.05, 0)

## The card machine comes up onto the counter: they key the total in, the customer holds the card to it.
func _card(a: Dictionary, person: Node3D, customer: Node3D, p: float) -> void:
	var reader := _prop(a, "reader", _card_reader)
	var home: Node3D = shop.room.find_child("CardReader", true, false)
	if home != null:
		a["hid_reader"] = home
		home.visible = false
	reader.position = _arc(Vector3(0.6, TOP + 0.02, 0.19), READER_AT, _ease(p / 0.16), 0.04)
	if p < 0.16:
		person.reach[1] = reader.position + Vector3(0, 0.04, 0)
	elif p < 0.62:
		# One finger, key after key.
		var key := int(p * 60.0)
		person.reach[1] = READER_AT + Vector3((key % 3 - 1) * 0.02, 0.035 + 0.035 * absf(sin(p * 60.0 * PI)), (key % 2) * 0.02)
	else:
		person.reach[1] = READER_AT + Vector3(0.1, 0.1, 0.08)
	person.look_point = READER_AT
	if customer != null and p > 0.62:
		var card := _prop(a, "card", func(): return Assets.box(Vector3(0.07, 0.006, 0.045), Color("#4a7cf0"), Vector3.ZERO, 0.003))
		card.visible = p < 0.93
		customer.lean = 1.0
		customer.reach[0] = READER_AT + Vector3(-0.03, 0.06, -0.04)
		a.held["card"] = [card, customer, 0, Vector3(0, -0.01, 0.02)]
		if p > 0.82 and not a.beeps.has("card"):
			a.beeps["card"] = true
			shop.play("scan")

## Nothing to ring up: a look down through the counters.
func _browse(person: Node3D, at: float) -> void:
	person.lean = 0.7
	person.reach[1] = Vector3(0.47 + sin(at * 2.1) * 0.11, TOP + 0.09, 0.14)
	person.look_point = Vector3(0.45 + sin(at * 2.1) * 0.3, TOP, -0.1)

# ---------------- the loupe ----------------

## Takes the stone off the tray, brings the loupe to an eye, turns the stone under it, puts it back.
func _look(a: Dictionary, person: Node3D, plan: Dictionary, at: float) -> void:
	var q: float = clampf(at / maxf(0.01, plan.total), 0.0, 1.0)
	var tray: Vector3 = shop.goods.stone_position("inspect")
	var stone := _prop(a, "stone", _stone_copy)
	var up := _ease((q - 0.12) / 0.1) * (1.0 - _ease((q - 0.8) / 0.1))
	var eye: Vector3 = person.eye_point(true)
	var ahead: Vector3 = person.facing()
	var held: bool = q >= 0.1 and q < 0.92
	if shop.goods.stones.has("inspect"):
		a["hid_stone"] = true
		_show_stone(false)
	stone.visible = shop.goods.stones.has("inspect")
	var view := eye + ahead * 0.06 + Vector3(0, -0.11, 0)
	if q < 0.12:
		person.reach[1] = tray + Vector3(0, 0.035, 0)
		person.look_point = tray
		person.lean = 0.9
	elif held:
		var turn := sin(at * 2.3)
		person.reach[1] = (tray + Vector3(0, 0.05, 0)).lerp(view + Vector3(0, turn * 0.008, 0), up)
		person.look_point = stone.position
		person.lean = lerpf(0.9, 0.45, up) + 0.12 * up * maxf(0.0, sin(at * 1.3))
	if held:
		a.held["stone"] = [stone, person, 1, Vector3(0, 0.038, 0)]
		stone.rotation = Vector3(sin(at * 1.7) * 0.5, at * 2.6, cos(at * 2.1) * 0.35)
	else:
		a.held.erase("stone")
		stone.position = tray
	_hold_loupe(a, person, up if q > 0.1 else 0.0, eye, ahead, q > 0.06 and q < 0.95)

## The shopkeeper, at the loupe view: the loupe to their eye.
func _peer(a: Dictionary, person: Node3D, at: float) -> void:
	var up := _ease(at / 0.4)
	person.lean = 0.3
	_hold_loupe(a, person, up, person.eye_point(true), person.facing(), true)

## In the left hand; up is how far it has got to the eye. The grip runs from the lens to the hand.
func _hold_loupe(a: Dictionary, person: Node3D, up: float, eye: Vector3, ahead: Vector3, out: bool) -> void:
	var loupe := _prop(a, "loupe", _loupe)
	var grip := _prop(a, "grip", func(): return _stick(0.009, Color("#7a4a2a")))
	loupe.visible = out
	grip.visible = out
	if not out:
		return
	var at_eye := eye + ahead * 0.045
	person.reach[0] = (person.pos + Vector3(0, 0.52, 0) + ahead * 0.22).lerp(at_eye + Vector3(0, -0.1, 0), up)
	a["loupe_at"] = [person, at_eye, up]
	_carry(a)

# ---------------- the wheel ----------------

## Holds the stone to the spinning wheel, and every few seconds lifts it to see how it is coming.
func _grind(a: Dictionary, person: Node3D, at: float) -> void:
	shop.stations.hold_stick(true)
	var wheel: Vector3 = shop.stations.wheel_position()
	var contact := wheel + Vector3(-0.04, 0.022, 0.1)
	var turn := fmod(at, 3.4)
	var lift := _ease((turn - 2.1) / 0.35) * (1.0 - _ease((turn - 3.05) / 0.35))
	shop.stations.checking = lift > 0.25
	var sway := Vector3(sin(at * 6.0) * 0.018, 0, cos(at * 6.0) * 0.012) * (1.0 - lift)
	var grip := contact + Vector3(-0.08, 0.07, 0.05) + sway
	var view: Vector3 = person.eye_point(false) + person.facing() * 0.08 + Vector3(0, -0.11, 0)
	person.lean = lerpf(0.6, 0.25, lift)
	person.reach[1] = grip.lerp(view, lift)
	person.reach[0] = (grip + Vector3(-0.05, -0.015, 0.02)).lerp(view + Vector3(-0.09, -0.08, 0), lift)
	var tip: Vector3 = (contact + sway).lerp(view + Vector3(0, 0.07, 0), lift)
	person.look_point = tip
	var stick := _prop(a, "stick", func(): return _stick(0.01, Color("#fff6ea")))
	var gem := _prop(a, "gem", func(): return Assets.ball(0.028, a.plan.color, Vector3.ZERO, 0.004))
	gem.position = tip
	a["stick_to"] = [person, tip]
	_carry(a)
	stick.visible = true

# ---------------- between customers ----------------

## A wipe of the counter, a tidy, a look at the watch: whoever is at their post with nobody to serve.
func fidget(who: String, person: Node3D, h: float) -> void:
	if not _idle.has(who):
		_idle[who] = {"what": "", "t": 0.0, "wait": _rng.randf_range(IDLE_GAP.x, IDLE_GAP.y), "person": person}
	var d: Dictionary = _idle[who]
	d.person = person
	d.t += h
	if d.what == "":
		if d.t >= d.wait and person.talk <= 0.0 and person.emote == "":
			d.what = ["wipe", "tidy", "watch", "wipe"][_rng.randi_range(0, 3)]
			d.t = 0.0
			_arms(person, true)
		return
	var spot: Vector3 = {"cashier": Vector3(1.01, TOP, 0.14), "appraiser": Vector3(1.97, TOP, 0.14),
		"cutter": Vector3(-2.42, shop.stations.DESK_TOP, 0.14)}[who]
	person.reach = [null, null]
	person.lean = 0.0
	var long: float = {"wipe": 3.0, "tidy": 2.2, "watch": 2.0}[d.what]
	match d.what:
		"wipe":
			if not d.has("cloth"):
				d["cloth"] = Assets.box(Vector3(0.075, 0.012, 0.06), Color("#8fd0ff"), Vector3.ZERO, 0.004)
				add_child(d.cloth)
			d["in_hand"] = true
			person.lean = 0.8
			person.reach[1] = spot + Vector3(cos(d.t * 7.0) * 0.07, 0.042, sin(d.t * 7.0) * 0.04)
			person.look_point = spot
		"tidy":
			var out := sin(d.t * PI / 1.1)
			person.lean = 0.7 * absf(out)
			person.reach[0 if out < 0.0 else 1] = spot + Vector3(0, 0.07, 0.02)
			person.look_point = spot
		"watch":
			person.reach[0] = person.pos + Vector3(0, 0.56, 0) + person.facing() * 0.2
			person.look_point = person.reach[0]
	if d.t >= long:
		_end_idle(who, person)

func _end_idle(who: String, person: Node3D) -> void:
	if not _idle.has(who):
		return
	var d: Dictionary = _idle[who]
	if d.what != "" and person != null and is_instance_valid(person):
		person.reach = [null, null]
		person.lean = 0.0
		if not _now.has(who):
			_arms(person, false)
	if d.has("cloth"):
		d.cloth.queue_free()
	_idle.erase(who)

# ---------------- hands and things ----------------

## A working arm passes over the counter's edge instead of catching on it, and moves more briskly.
func _arms(person: Node3D, on: bool) -> void:
	for i in [Pose.FA_L, Pose.FA_R]:
		person.doll.bodies[i].collision_mask = 0 if on else 1
	person.doll.stiff = 1.5 if on else 1.0

func _carry(a: Dictionary) -> void:
	for h: Array in a.held.values():
		if is_instance_valid(h[1]):
			(h[0] as Node3D).position = h[1].hand(h[2]) + h[3]
	if a.has("loupe_at") and a.props.has("loupe") and is_instance_valid(a.loupe_at[0]):
		var hand: Vector3 = a.loupe_at[0].hand(0)
		var lens: Vector3 = (hand + Vector3(0, 0.07, 0)).lerp(a.loupe_at[1], a.loupe_at[2])
		lens = hand + (lens - hand).limit_length(0.11)    # never further off than its grip is long
		var face: Vector3 = a.loupe_at[0].facing()
		a.props.loupe.transform = Transform3D(Basis.looking_at(-face, Vector3.UP), lens)
		_between(a.props.grip, hand, lens + Vector3(0, -0.035, 0))
	if a.has("stick_to") and a.props.has("stick") and is_instance_valid(a.stick_to[0]):
		_between(a.props.stick, a.stick_to[0].hand(1), a.stick_to[1])

func _prop(a: Dictionary, key: String, make: Callable) -> Node3D:
	if not a.props.has(key):
		var node: Node3D = make.call()
		add_child(node)
		a.props[key] = node
	return a.props[key]

func _show_stone(on: bool) -> void:
	var s: Dictionary = shop.goods.stones["inspect"]
	s.body.visible = on
	for spark: Node3D in s.sparkles:
		spark.visible = on and spark.visible

func _stone_copy() -> Node3D:
	var holder := Node3D.new()
	if shop.goods.stones.has("inspect"):
		for child in shop.goods.stones["inspect"].body.get_children():
			if not child is CollisionShape3D:
				holder.add_child(child.duplicate())
	return holder

func _jewel_box() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(0.07, 0.045, 0.062), Color("#7b4fa3"), Vector3.ZERO, 0.005))
	n.add_child(Assets.box(Vector3(0.074, 0.012, 0.066), Color("#ffc531"), Vector3(0, 0.012, 0)))
	n.add_child(Assets.box(Vector3(0.018, 0.048, 0.064), Color("#fff6ea"), Vector3.ZERO))
	return n

## Bills and coins in a little fan.
func _money(values: Array) -> Node3D:
	var n := Node3D.new()
	for i in values.size():
		var piece := Bills.piece(values[i])
		piece.scale = Vector3.ONE * BILL_SCALE
		piece.position = Vector3(i * 0.012, i * 0.004, i * 0.006)
		piece.rotation.y = 0.15 * i - 0.2
		n.add_child(piece)
	return n

func _card_reader() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(0.09, 0.024, 0.13), Color("#3b2346"), Vector3.ZERO, 0.005))
	n.add_child(Assets.box(Vector3(0.064, 0.006, 0.045), Color("#8fe3d6"), Vector3(0, 0.014, -0.032)))
	for row in 3:
		for col in 3:
			n.add_child(Assets.box(Vector3(0.014, 0.006, 0.012), Color("#fff6ea"), Vector3((col - 1) * 0.022, 0.013, 0.006 + row * 0.018)))
	return n

func _loupe() -> Node3D:
	var n := Node3D.new()
	var ring := Assets.torus(0.029, 0.045, Color("#ffc531"), Vector3.ZERO)
	ring.rotation.x = PI / 2.0
	n.add_child(ring)
	var glass := Assets.cylinder(0.031, 0.031, 0.006, Color("#bfe8ff"), Vector3.ZERO)
	var look := StandardMaterial3D.new()
	look.albedo_color = Color(0.75, 0.92, 1.0, 0.45)
	look.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	look.roughness = 0.05
	glass.material_override = look
	glass.rotation.x = PI / 2.0
	n.add_child(glass)
	return n

## A rod of length one along Y, to be stretched between two points.
func _stick(radius: float, colour: Color) -> Node3D:
	return Assets.cylinder(radius, radius, 1.0, colour, Vector3.ZERO, 0.003)

func _between(node: Node3D, a: Vector3, b: Vector3) -> void:
	var d := b - a
	var length := d.length()
	if length < 0.002:
		return
	var turn := Basis(Quaternion(Vector3.UP, d / length))
	node.transform = Transform3D(turn * Basis.from_scale(Vector3(1.0, length, 1.0)), (a + b) * 0.5)

static func _ease(x: float) -> float:
	return smoothstep(0.0, 1.0, clampf(x, 0.0, 1.0))

static func _arc(a: Vector3, b: Vector3, f: float, height: float) -> Vector3:
	return a.lerp(b, f) + Vector3(0, sin(f * PI) * height, 0)
