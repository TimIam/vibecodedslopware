extends SceneTree
## Headless test of the shop:  node gem-dandy/tools/godot.mjs script res://shop/test_shop.gd
## A customer walks in, idles, emotes, talks and leaves while every body is checked each physics
## tick; a stone drops on the tray; money flies and tidies itself away; things can be clicked;
## the cameras keep the important things in the free part of the screen. Prints where things are
## and which way they face.

var shop: Node3D
var _fails := 0
var _arrived := []
var _left := []
var _clicks := []
var _worst_far := {}      # segment -> metres from target
var _worst_step := 0.0    # biggest movement of any body in one tick
var _lowest := 10.0
var _last_pos := {}
var _checked := 0
var _gap := 0.0
var _strays := {}
var _resets := 0
var _seen_dolls := {}
var _stage := ""

const NAMES := ["hips", "torso", "head", "upper arm L", "upper arm R", "forearm L", "forearm R", "thigh L", "thigh R", "shin L", "shin R"]

func _initialize() -> void:
	Engine.max_fps = 60
	_run()

func _ok(good: bool, what: String) -> void:
	if not good:
		_fails += 1
	print(("  ok    " if good else "  FAIL  ") + what)

## Step n physics ticks, watching every body.
func _ticks(n: int) -> void:
	for i in n:
		await physics_frame
		_watch()

func _watch() -> void:
	var people: Array = [shop.cashier] + shop._people.values()
	for person in people:
		if person.mode == "gone" or person.is_queued_for_deletion():
			continue
		var doll: Node3D = person.doll
		var want: Array = person._targets(0.0)
		_resets += doll.snaps - int(_seen_dolls.get(doll.get_instance_id(), 0))
		_seen_dolls[doll.get_instance_id()] = doll.snaps
		for i in doll.bodies.size():
			var b: RigidBody3D = doll.bodies[i]
			if not b.position.is_finite() or not b.quaternion.is_finite():
				_ok(false, "body %s is not finite" % NAMES[i])
				quit(1)
				return
			var far: float = b.position.distance_to((want[i] as Transform3D).origin)
			_worst_far[i] = maxf(_worst_far.get(i, 0.0), far)
			if far > 0.2:
				var case := "%s: %s of %s, %s %s" % [_stage, NAMES[i], person.name, person.mode, person.emote]
				_strays[case] = maxf(_strays.get(case, 0.0), far)
			var key := str(b.get_instance_id())
			if _last_pos.has(key):
				_worst_step = maxf(_worst_step, b.position.distance_to(_last_pos[key]))
			_last_pos[key] = b.position
		for i in range(1, doll.bodies.size()):
			var parent: int = [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8][i]
			var child: RigidBody3D = doll.bodies[i]
			var wanted: Vector3 = (want[parent] as Transform3D).affine_inverse() * (want[i] as Transform3D).origin
			# For the fixed joints only: a joint's place in its parent does not change with the pose.
			if i <= 4 or i == 7 or i == 8:
				_gap = maxf(_gap, child.position.distance_to((doll.bodies[parent] as RigidBody3D).transform * wanted))
			else:
				var length: float = doll.rig.upper if i <= 6 else doll.rig.thigh
				_gap = maxf(_gap, child.position.distance_to((doll.bodies[parent] as RigidBody3D).transform * Vector3(0, -length, 0)))
		for k in 2:
			var shoe: Node3D = doll.visuals[11 + k]
			_lowest = minf(_lowest, shoe.position.y - doll.rig.ankle)
		_checked += 1

func _until(done: Callable, limit: int) -> bool:
	for i in limit:
		if done.call():
			return true
		await _ticks(1)
	return done.call()

func _fwd(person: Node3D) -> Vector3:
	return (person.doll.bodies[1] as RigidBody3D).basis.z

func _run() -> void:
	await process_frame
	var Shop = load("res://shop/shop.gd")
	var Gems = load("res://data/gems.gd")
	var game := root.get_node_or_null("Game")
	if game:
		game.save_enabled = false
	shop = Shop.new()
	root.add_child(shop)
	var screen := Vector2(1280, 720)
	shop.set_screen_area(Rect2(Vector2.ZERO, screen), screen)
	shop.customer_arrived.connect(func(id): _arrived.append(id))
	shop.customer_left.connect(func(id): _left.append(id))
	shop.item_clicked.connect(func(id): _clicks.append("item:" + id))
	shop.register_clicked.connect(func(): _clicks.append("register"))
	shop.stone_clicked.connect(func(): _clicks.append("stone"))

	var kinds := ["ring", "necklace", "bracelet", "earrings", "tiara"]
	var stock := []
	for i in 12:
		stock.append({"id": "p%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4], "name": "Piece %d" % i, "price": 100 + i})
	shop.set_stock(stock)
	shop.set_upgrades(["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"])

	_stage = "standing still"
	print("-- standing still")
	await _ticks(90)

	_stage = "a customer comes in"
	print("-- a customer comes in")
	var look := {"name": "Mrs Test", "skin": Color("#c68655"), "hair": "hair_long", "hair_color": Color("#2a1a12"),
		"shirt": Color("#2ec4b6"), "pants": Color("#2b2d42"), "hat": "hat_cap", "glasses": "glasses_round", "stache": false,
		"extras": ["handbag", "skirt", "pearls", "earrings_hoop"]}
	var id: int = shop.spawn_customer(look)
	var customer: Node3D = shop._people[id]
	_ok(await _until(func(): return _arrived.has(id), 900), "customer_arrived")
	await _ticks(240)
	var bag: RigidBody3D = customer.doll.held_body
	_ok(bag != null and bag.position.is_finite() and bag.position.distance_to(customer.doll.bodies[6].position) < 0.35, "the handbag hangs from the hand")

	_stage = "where things are (world metres; +Z is the player's side)"
	print("-- where things are (world metres; +Z is the player's side)")
	var cashier: Node3D = shop.cashier
	print("  register  ", shop.room.register.position, "  front +Z = ", shop.room.register.basis.z)
	print("  screen    faces ", (shop.room.register.basis * shop.room.screen_label.basis.z))
	print("  display   faces ", (shop.room.register.basis * shop.room.display_label.basis.z))
	print("  cashier   ", cashier.doll.bodies[0].position, "  chest faces ", _fwd(cashier))
	print("  customer  ", customer.doll.bodies[0].position, "  chest faces ", _fwd(customer))
	print("  camera    ", shop.camera.position, "  looks ", -shop.camera.basis.z)
	_ok((shop.room.register.basis * shop.room.screen_label.basis.z).z > 0.8, "register screen faces the cashier (+Z)")
	_ok((shop.room.register.basis * shop.room.display_label.basis.z).z < -0.8, "customer display faces the customer (-Z)")
	_ok(cashier.doll.bodies[0].position.z > 0.3 and _fwd(cashier).z < -0.8, "cashier is behind the counter (+Z), facing -Z")
	_ok(customer.doll.bodies[0].position.z < -0.35 and _fwd(customer).z > 0.8, "customer is in front of the counter (-Z), facing +Z")
	_ok(shop.camera.position.z > 0.6 and -shop.camera.basis.z.z < 0.0, "camera is behind the cashier looking toward the door")

	_stage = "talk and emotes"
	print("-- talk and emotes")
	shop.customer_talk(id, 1.5)
	await _ticks(180)
	for emote in ["happy", "sad", "angry", "think", "wave"]:
		shop.customer_emote(id, emote)
		await _ticks(320)
	for gesture in ["nod", "wave", "reach", "cheer", "shrug"]:
		shop.cashier_gesture(gesture)
		await _ticks(230)

	_stage = "the counter"
	print("-- the counter")
	shop.put_stone(Gems.make_stone("r_silk", RandomNumberGenerator.new()))
	await _ticks(330)
	var stone: Vector3 = shop.goods.stone_position()
	_ok(shop.goods.stone_resting and stone.y > 0.48 and stone.y < 0.58 and absf(stone.x - 0.1) < 0.15, "stone rests on the tray at %s" % stone)
	shop.highlight_items(["p3", "p9"])
	await _ticks(5)
	var arrow: Node3D = shop.goods._marks["p9"].get_child(1)
	var tip := arrow.global_position
	_ok(tip.z > 0.24 and tip.y < 0.3, "highlight arrow is on the counter's front, out of the customer's way %s" % tip)
	shop.take_item("p3")
	await _ticks(150)
	var taken: Vector3 = shop.goods.items["p3"].node.position
	_ok(absf(taken.y - 0.48) < 0.02 and taken.distance_to(Vector3(0.43, 0.48, 0.05)) < 0.2, "taken piece hopped to %s" % taken)
	shop.put_item(stock[2])
	shop.show_register_total("$1,250")
	shop.open_drawer(true)
	shop.spawn_money(1250, false)
	await _ticks(100)
	var low := 10.0
	var out := 0
	for m in shop.goods._money:
		var p: Vector3 = m.body.position
		if m.out and m.sweep < 0.0:
			out += 1
			low = minf(low, p.y)
	for m in shop.goods._money:
		if m.out and m.body.position.y < 0.44:
			print("    fell: %s aimed %s" % [m.body.position, m.to])
	_ok(out > 0 and low > 0.44, "money lies on the counter (%d pieces, lowest %.3f)" % [out, low])
	shop.spawn_money(300, true)
	await _ticks(420)
	_ok(shop.goods.money_count() == 0, "money tidied itself away")

	_stage = "clicking"
	print("-- clicking")
	await _ticks(30)
	shop.camera.finish()
	for target in shop.click_targets():
		if target.what != "item" or target.id in ["p0", "p7"]:
			shop._click(target.at)
	_ok(_clicks.has("register") and _clicks.has("stone") and _clicks.has("item:p0") and _clicks.has("item:p7"), "clicks reach register, stone and items: %s" % str(_clicks))

	shop.clear_counter()
	shop.open_drawer(false)
	shop.highlight_items([])
	shop.highlight_items(["p9"])
	shop.set_view("counter", true)
	var shown: Vector2 = shop.camera.project(Vector3(shop.goods.items["p9"].home.x, 0.18, 0.285))
	_ok(shown.y < 504.0 and shown.y > 70.0 and shown.x > 0.0 and shown.x < 1280.0, "and it is in the free part of the screen %s" % shown)
	shop.highlight_items([])

	_stage = "the cameras"
	print("-- the cameras")
	for size in [Vector2(1280, 720), Vector2(430, 932), Vector2(805, 720)]:
		shop.set_screen_area(Rect2(Vector2.ZERO, size), size)
		for view in ["counter", "door", "register", "case", "title"]:
			shop.set_view(view, true)
			var tall: bool = size.y > size.x
			var bottom: float = size.y * (0.36 if tall else 0.3)
			var seen := {
				"customer head": customer.doll.head_top() + Vector3(0, -0.15, 0),
				"cashier head": cashier.doll.head_top() + Vector3(0, -0.2, 0),
				"register": Vector3(0.74, 0.62, 0),
			}
			if view == "register":
				seen = {"register": Vector3(0.74, 0.62, 0)}
			elif view == "case":
				seen = {"first piece": shop.goods.items["p0"].home, "last piece": shop.goods.items["p11"].home}
			var bad := ""
			var line := ""
			for what in seen:
				var at: Vector2 = shop.camera.project(seen[what])
				line += "  %s %d,%d" % [what, at.x, at.y]
				if view != "title" and (at.x < 0 or at.x > size.x or at.y < 60 or at.y > size.y - bottom + 2):
					bad += " " + what
			_ok(bad == "", "%dx%d %-8s camera %s%s%s" % [size.x, size.y, view, "(%.2f, %.2f, %.2f)" % [shop.camera.position.x, shop.camera.position.y, shop.camera.position.z], line, "  OUT:" + bad if bad != "" else ""])
	shop.set_view("counter", true)

	_stage = "leaving"
	print("-- leaving")
	shop.customer_leave(id, true)
	_ok(await _until(func(): return _left.has(id), 1100), "customer_left")
	var second: int = shop.spawn_customer({"name": "Mr Two", "stache": true, "hat": "hat_tophat", "extras": ["briefcase", "bowtie"]})
	_ok(await _until(func(): return _arrived.has(second), 900), "a second customer arrives")
	shop.customer_leave(second, false)
	_ok(await _until(func(): return _left.has(second), 1500), "and leaves sad")
	shop.spawn_customer({})
	await _ticks(60)
	shop.clear_customers()
	await _ticks(5)
	_ok(shop._people.is_empty(), "clear_customers")

	_stage = "physics"
	print("-- physics")
	for i in NAMES.size():
		print("  %-12s furthest from its target %.3f m" % [NAMES[i], _worst_far.get(i, 0.0)])
	var worst := 0.0
	for v in _worst_far.values():
		worst = maxf(worst, v)
	# Elbows may trail a quick gesture by a hand's width or two: that is the wobble.
	_ok(worst < 0.25, "every body stayed near its target (worst %.3f m)" % worst)
	_ok(_gap < 0.06, "the joints held together (widest gap %.3f m)" % _gap)
	_ok(_worst_step < 0.06, "no body jumped (biggest move in one tick %.4f m)" % _worst_step)
	_ok(_lowest > -0.01, "no shoe went through the floor (lowest sole %.3f m)" % _lowest)
	for case in _strays:
		print("  over 0.2 m: %.2f  %s" % [_strays[case], case])
	_ok(_resets == 0, "no safety resets (%d)" % _resets)
	print("  checked %d body sets" % _checked)

	# Standing still, the parts must be still: measure jitter after settling.
	await _ticks(360)
	var before := []
	for b in shop.cashier.doll.bodies:
		before.append((b as RigidBody3D).position)
	var jitter := 0.0
	for i in 30:
		await _ticks(1)
		for k in before.size():
			var p: Vector3 = shop.cashier.doll.bodies[k].position
			jitter = maxf(jitter, p.distance_to(before[k]))
			before[k] = p
	_ok(jitter < 0.002, "standing still there is no jitter (%.5f m a tick)" % jitter)

	print("shop test: %s (%d failed)" % ["PASS" if _fails == 0 else "FAIL", _fails])
	shop.queue_free()
	await process_frame
	await process_frame
	quit(0 if _fails == 0 else 1)
