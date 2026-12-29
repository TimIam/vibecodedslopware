extends SceneTree
## Headless test of the shop:  node bling-of-the-damned/tools/godot.mjs script res://shop/test_shop.gd
## A customer walks in, idles, emotes, talks and leaves while every body is checked each physics
## tick; a stone drops on the tray; money flies and tidies itself away; things can be clicked;
## the cameras keep the important things in the free part of the screen. Prints where things are
## and which way they face. Then the growing shop: every stocked piece on a phone screen with full
## counters, the bigger rooms, the cutting desk and the hired staff.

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
	var people: Array = [shop.cashier] + shop._people.values() + shop._staff.values()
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
				var case := "%s: %s of %s, %s %s %.1f,%.1f" % [_stage, NAMES[i], person.name, person.mode, person.emote, person.pos.x, person.pos.z]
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
	shop.inspect_clicked.connect(func(): _clicks.append("inspect"))
	shop.customer_clicked.connect(func(cid): _clicks.append("customer:%d" % cid))

	var kinds := ["ring", "necklace", "bracelet", "earrings", "tiara"]
	var stock := []
	for i in 12:
		stock.append({"id": "p%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4], "name": "Piece %d" % i, "price": 10000 + i * 100})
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
	_ok(shop.goods.stone_resting and stone.y > 0.48 and stone.y < 0.58 and absf(stone.x - shop.goods.INSPECT_TRAY.x) < 0.15,
		"stone rests on the inspection counter's tray at %s" % stone)
	shop.put_stone(Gems.make_stone("r_silk", RandomNumberGenerator.new()), "register")
	await _ticks(330)
	var other: Vector3 = shop.goods.stone_position("register")
	_ok(other.y > 0.48 and other.y < 0.58 and absf(other.x - shop.goods.TRAY_AT.x) < 0.15 and shop.goods.stones.size() == 2,
		"and one can lie at the register too, at %s" % other)
	shop.clear_counter("register")
	await _ticks(3)
	_ok(shop.goods.stones.size() == 1 and shop.goods.stones.has("inspect"), "clearing one counter leaves the other")
	shop.put_item(stock[1], "inspect")
	await _ticks(90)
	_ok(absf(shop.goods.puts.inspect.node.position.x - shop.room.INSPECT_AT.x) < 0.32, "a piece put down at the inspection counter is on it")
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
	shop.show_register_total("1,250g")
	shop.open_drawer(true)
	shop.spawn_money(125000, false)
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
	_ok(shop.goods._money.all(func(m): return str(m.body.get_child(1).name).begins_with("Bill")), "and round sums are all notes")
	shop.spawn_money(30000, true)
	shop.spawn_money(100, false)
	shop.spawn_money(2475, false, id)
	var Bills = load("res://shop/bills.gd")
	_ok(shop.goods._money.filter(func(m): return str(m.body.get_child(1).name).begins_with("Coin")).size() == 3,
		"24.75g is thrown with three quarters in it")
	var fewest := {100: [100], 500: [500], 700: [500, 100, 100], 7500: [5000, 2000, 500], 10000: [10000], 14000: [10000, 2000, 2000],
		2475: [2000, 100, 100, 100, 100, 25, 25, 25], 99: [25, 25, 25, 10, 10, 1, 1, 1, 1], 30: [25, 5]}
	for amount in fewest:
		_ok(Bills.split(amount) == fewest[amount], "%d cents are paid as %s" % [amount, Bills.split(amount)])
	for value in Bills.VALUES:
		var one: Node3D = Bills.piece(value)
		_ok(one.get_child_count() > 1 and str(one.name).begins_with("Coin" if value < 100 else "Bill"), "%d cents has a model: %s" % [value, one.name])
		one.free()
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
	_ok(_clicks.has("inspect") and _clicks.has("customer:%d" % id), "and the inspection counter and the customer")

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
		for view in ["counter", "door", "register", "inspect", "case", "title"]:
			shop.set_view(view, true)
			var tall: bool = size.y > size.x
			var bottom: float = size.y * (0.36 if tall else 0.3)
			if tall and view == "counter":
				bottom = size.y * 0.19      # upright, the counter sits low
			var seen := {
				"customer head": customer.doll.head_top() + Vector3(0, -0.15, 0),
				"cashier head": cashier.doll.head_top() + Vector3(0, -0.2, 0),
				"register": Vector3(0.74, 0.62, 0),
			}
			if view == "register":
				seen = {"register": Vector3(0.74, 0.62, 0)}
				if tall:
					seen["customer head"] = customer.doll.head_top() + Vector3(0, -0.15, 0)
			elif view == "inspect":
				seen = {"inspection tray": shop.goods.INSPECT_TRAY, "customer head": shop.customer_spot("inspect") + Vector3(0, 0.85, 0),
					"shopkeeper head": shop.PLAYER_AT.inspect + Vector3(0, 0.85, 0)}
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

	await _stock_fits(Gems, kinds)
	await _upright()
	await _bigger_shops(stock)
	await _desk_and_staff(Gems)
	await _queues(Gems)
	await _largest_framed(Gems, kinds)
	shop.set_staff([])
	_last_pos.clear()
	shop.set_cutting_desk(false, [])
	shop.set_expansion(1)
	shop.set_upgrades([])
	shop.set_stock(stock)
	shop.set_screen_area(Rect2(Vector2.ZERO, screen), screen)
	shop.set_view("counter", true)

	_stage = "physics"
	print("-- physics")
	for i in NAMES.size():
		print("  %-12s furthest from its target %.3f m" % [NAMES[i], _worst_far.get(i, 0.0)])
	var worst := 0.0      # trunk, head and upper legs and arms
	var ends := 0.0       # forearms and shins, which swing
	for i in _worst_far:
		if str(NAMES[i]).begins_with("forearm") or str(NAMES[i]).begins_with("shin"):
			ends = maxf(ends, _worst_far[i])
		else:
			worst = maxf(worst, _worst_far[i])
	# Elbows may trail a quick gesture by a hand's width or two, and a run by more: that is the wobble.
	_ok(worst < 0.25 and ends < 0.42, "every body stayed near its target (worst %.3f m, forearm or shin %.3f m)" % [worst, ends])
	_ok(_gap < 0.06, "the joints held together (widest gap %.3f m)" % _gap)
	# A forearm on a run to the far end of the shop swings quickest.
	_ok(_worst_step < 0.066, "no body jumped (biggest move in one tick %.4f m)" % _worst_step)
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

# ---------------- an upright screen ----------------

## The cases an upright screen adds, and where the counter sits on it.
func _upright() -> void:
	print("-- an upright screen")
	var wide := Vector2(1280, 720)
	_screen_size(wide)
	shop.set_view("counter", true)
	var bare: int = shop.room.floor_blocks().size()
	var desktop: Vector3 = shop.camera.position
	_ok(not shop.room.phone and not shop.room._phone.visible and not shop.room._phone_back.visible,
		"a wide screen has none of the extra cases")
	for size in [Vector2(430, 932), Vector2(430, 850), Vector2(430, 843), Vector2(430, 676), Vector2(430, 1030)]:
		_screen_size(size)
		shop.set_view("counter", true)
		var front: float = shop.camera.project(Vector3(shop.room.REGISTER_AT.x, 0.0, 0.21)).y / size.y
		_ok(shop.room.phone and shop.room._phone.visible and front > 0.7 and front < 0.86,
			"%dx%d: the cases are there and the counter stands %d%% of the way down" % [size.x, size.y, roundi(front * 100)])
		var top: float = shop.camera.project(Vector3(shop.room.REGISTER_AT.x, shop.room.WALL_TOP, shop.room.BACK)).y
		_ok(top < 0.0, "%dx%d: the wall runs off the top of the screen (%d px)" % [size.x, size.y, roundi(top)])
		var shown := []
		for c in shop.room.SIDE_CASES:
			var at: Vector2 = shop.camera.project(c[0] + Vector3(0, 0.48, 0))
			if at.x > 4.0 and at.x < size.x - 4.0 and at.y > 140.0 and at.y < size.y - 100.0:
				shown.append(at)
		_ok(shown.size() == shop.room.SIDE_CASES.size(), "%dx%d: every case down the sides is in the picture" % [size.x, size.y])
		var head: Vector2 = shop.camera.project(shop.LINE_SPOTS[0] + Vector3(0, 1.0, 0))
		_ok(head.y > 300.0, "%dx%d: room for a speech bubble over the customer at the register (%d px)" % [size.x, size.y, head.y])
	var blocks: Array = shop.room.floor_blocks()
	_ok(blocks.size() == bare + shop.room.SIDE_CASES.size(), "the walkers are told of them")
	var clear := true
	shop.set_cutting_desk(true, ["desk"])
	for block in blocks + shop.room.floor_blocks():
		if block is Rect2 and not shop.room.floor_blocks().has(block):
			continue    # a case that has moved over for the cutting station
		for spot: Vector3 in shop.LINE_SPOTS + shop.INSPECT_SPOTS + shop.CUT_SPOTS + [shop.DOOR_INSIDE]:
			if block is Rect2:
				var at := Vector2(spot.x, spot.z)
				clear = clear and at.distance_to(at.clamp(block.position, block.end)) > 0.17
	_ok(clear, "no queue place and not the doorway is in or against furniture")
	shop.set_cutting_desk(false, [])
	_screen_size(wide)
	shop.set_view("counter", true)
	_ok(not shop.room.phone and shop.room.floor_blocks().size() == bare and shop.camera.position.is_equal_approx(desktop),
		"turned back: the cases are gone and the wide view is as it was")

# ---------------- the growing shop ----------------

## The free part of an upright or wide screen: under the top bar, over the dialog box.
func _free(size: Vector2, view := "") -> Rect2:
	var bottom: float = size.y * (0.36 if size.y > size.x else 0.3)
	if view == "counter" and size.y > size.x:
		bottom = size.y * 0.19      # upright, the counter sits low
	if view == "desk":
		bottom = 80.0               # one button at its foot
	return Rect2(0, 70, size.x, size.y - 70 - bottom)

func _screen_size(size: Vector2) -> void:
	shop.set_screen_area(Rect2(Vector2.ZERO, size), size)

## Is anything of a standing person (a post 0.18 round) or the till between the camera and a point?
func _behind(point: Vector3, people: Array) -> bool:
	var from: Vector3 = shop.camera.position
	var till := AABB(shop.room.REGISTER_AT + Vector3(-0.16, 0.0, -0.15), Vector3(0.32, 0.4, 0.3))
	if till.intersects_segment(from, point) != null:
		return true
	for at in people:
		for i in 400:
			var p: Vector3 = from.lerp(point, i / 400.0)
			if p.y < 1.0 and Vector2(p.x - at.x, p.z - at.z).length() < 0.18:
				return true
	return false

## The points of a piece that must be on screen: its sides and top, and the ring round it.
func _piece_points(item: Dictionary) -> Array:
	var home: Vector3 = item.home
	var wide: float = 0.1 * (item.size as Vector3).x
	var tall: float = float(item.height) * (item.size as Vector3).y
	var out := [home + Vector3(-wide, 0, 0), home + Vector3(wide, 0, 0), home + Vector3(0, tall, 0)]
	if item.lit:
		out.append_array([home + Vector3(-0.11, 0.0, 0), home + Vector3(0.11, 0.0, 0)])
	return out

func _stock_fits(Gems, kinds: Array) -> void:
	_stage = "full counters"
	print("-- every piece on screen")
	var cases := [
		[[], 1, 8], [["sidecases"], 1, 12], [[], 2, 14], [["sidecases"], 2, 18], [[], 3, 20], [["sidecases"], 3, 24],
		[["sidecases"], 3, 7], [[], 1, 0], [[], 1, 24],
	]
	var customer: int = shop.spawn_customer({})
	await _until(func(): return _arrived.has(customer), 900)
	await _ticks(60)
	for c in cases:
		var count: int = c[2]
		shop.set_upgrades(c[0])
		shop.set_expansion(c[1])
		var list := []
		for i in count:
			list.append({"id": "q%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4], "price": 10000})
		shop.set_stock(list)
		# A tiara asked for, and whatever ends up furthest left.
		var left := ""
		for id in shop.goods.items:
			if left == "" or shop.goods.items[id].home.x < shop.goods.items[left].home.x:
				left = id
		var asked: Array = [] if left == "" else [left, "q%d" % mini(count - 1, 4)]
		for lit in [false, true]:
			shop.highlight_items(asked if lit else [])
			for size in [Vector2(430, 850), Vector2(390, 844), Vector2(430, 932), Vector2(1280, 720), Vector2(806, 720)]:
				_screen_size(size)
				shop.set_view("counter", true)
				var free := _free(size, "counter")
				var out := []
				var span := Rect2(size.x * 0.5, size.y * 0.5, 0, 0)
				var covered := []
				var wrong := []
				var people := [shop.cashier.pos]
				for id in shop.goods.items:
					var item: Dictionary = shop.goods.items[id]
					for p in _piece_points(item):
						var at: Vector2 = shop.camera.project(p)
						span = span.expand(at)
						if not free.has_point(at):
							out.append(id)
							break
					var middle: Vector3 = item.home + Vector3(0, float(item.height) * (item.size as Vector3).y * 0.7, 0)
					if _behind(middle, people):
						covered.append(id)
					# A tap on the middle of the piece picks that piece.
					var picked: Dictionary = shop.pick(shop.camera.project(item.home + Vector3(0, 0.05, 0)))
					if picked.get("what") != "item" or picked.get("id") != id:
						wrong.append(id)
				var head: Vector2 = shop.camera.project(shop._people[customer].doll.head_top() + Vector3(0, -0.15, 0))
				if count > 0:
					_ok(out.is_empty() and covered.is_empty() and wrong.is_empty() and free.has_point(head),
						"%2d pieces (size %d%s)%s %dx%d: from x %d to %d, y %d to %d%s%s%s" % [shop.goods.items.size(), c[1],
						", side cases" if c[0].size() > 0 else "", " two asked for" if lit else "", size.x, size.y,
						span.position.x, span.end.x, span.position.y, span.end.y,
						"  OFF %s" % str(out) if not out.is_empty() else "",
						"  HIDDEN %s" % str(covered) if not covered.is_empty() else "",
						"  WRONG TAP %s" % str(wrong) if not wrong.is_empty() else ""])
		_ok(shop.goods.items.size() == count, "%d pieces stocked" % count)
	# A sale in the middle of a full shelf: the rest stay reachable, and a taken piece goes home.
	var full := []
	for i in 30:
		full.append({"id": "q%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4]})
	shop.set_stock(full)
	_ok(shop.goods.items.size() == 24, "a longer list shows 24")
	shop.highlight_items([])
	shop.take_item("q23")
	await _ticks(3)
	_ok(shop.goods.items["q23"].node.visible, "a piece taken from a full shelf hops out by itself")
	await _until(func(): return shop.goods._hops.is_empty(), 900)
	_ok(shop.goods.items["q23"].node.position.distance_to(shop.goods.HOP_SPOT) < 0.2, "and lands by the till")
	shop.clear_counter()
	await _until(func(): return shop.goods._hops.is_empty(), 900)
	await _ticks(2)
	_ok(not shop.goods.items["q23"].node.visible and shop.goods.items["q23"].node.position.distance_to(shop.goods.items["q23"].home) < 0.001,
		"and goes back into the case")
	shop.highlight_items(["q20"])
	await _ticks(6)
	var smallest := 10.0
	var biggest := 0.0
	for i in 90:
		await _ticks(1)
		var swell: float = shop.goods.items["q20"].node.scale.x / (shop.goods.items["q20"].size as Vector3).x
		smallest = minf(smallest, swell)
		biggest = maxf(biggest, swell)
	_ok(shop.goods.items["q20"].node.visible and smallest > 1.0 and biggest - smallest > 0.08, "a piece asked for swells and turns (%.2f to %.2f)" % [smallest, biggest])
	shop.highlight_items([])
	await _ticks(3)
	_ok(not shop.goods.items["q20"].node.visible and shop.goods.items["q20"].node.scale == shop.goods.items["q20"].size, "then settles back")
	print("  drawn: %s (the 24 pieces are %d of those surfaces)" % [_cost(), shop.goods._batch.get_child_count()])
	shop.clear_customers()

## Surfaces (near enough draw calls, outlines apart) and triangles of everything visible.
func _cost() -> String:
	var calls := 0
	var triangles := 0
	var stack: Array = [shop]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		if n is Node3D and not (n as Node3D).visible:
			continue
		if n is MeshInstance3D and n.mesh != null:
			calls += n.mesh.get_surface_count()
			triangles += n.mesh.get_faces().size() / 3
		stack.append_array(n.get_children())
	return "%d surfaces, %d triangles" % [calls, triangles]

func _bigger_shops(stock: Array) -> void:
	_stage = "bigger shops"
	print("-- the three sizes of shop")
	shop.set_stock(stock)
	shop.set_upgrades(["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"])
	var looks := []
	for level in [1, 2, 3]:
		shop.set_expansion(level)
		var floors := {}
		for entry in shop.room._restyle:
			floors[entry[1]] = (entry[0] as MeshInstance3D).material_override
		looks.append(floors)
		_ok(shop.room._wider.visible == (level >= 2) and shop.room._grand.visible == (level >= 3) and shop.room._small.visible == (level < 2),
			"size %d shows its own furniture" % level)
		for size in [Vector2(1280, 720), Vector2(430, 850)]:
			_screen_size(size)
			shop.set_view("counter", true)
			print("    size %d %dx%d camera %s; %s" % [level, size.x, size.y, shop.camera.position, _cost()])
	for kind in ["floor", "paper", "low"]:
		_ok(looks[0].has(kind) and looks[0][kind] != looks[1][kind] and looks[1][kind] != looks[2][kind], "a new %s at each size" % kind)
	shop.set_expansion(1)
	await _ticks(2)

## The screen rectangle round everything drawn in a box of the world.
func _on_screen(box: AABB) -> Rect2:
	var out := Rect2(shop.camera.project(box.get_endpoint(0)), Vector2.ZERO)
	for i in 8:
		out = out.expand(shop.camera.project(box.get_endpoint(i)))
	return out

## Everything bought: the chandelier hangs clear of the name and of the desktop's top bar, and the
## appraiser's whole bench is on screen.
func _largest_framed(Gems, kinds: Array) -> void:
	_stage = "the largest shop"
	print("-- the largest shop, framed")
	shop.set_upgrades(["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"])
	shop.set_cutting_desk(true, ["desk", "dops", "polisher"])
	shop.set_manager_desk(true)
	shop.set_staff([{"role": "cashier", "name": "Fennick"}, {"role": "appraiser", "name": "Vesper"}, {"role": "cutter", "name": "Cogs"}])
	shop.place_player("desk")
	_last_pos.clear()
	var list := []
	for i in 24:
		list.append({"id": "q%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4], "price": 10000})
	shop.set_stock(list)
	# The chandelier's place and size (room.gd), and the name board's.
	var chandelier := AABB(Vector3(1.1 - 0.22, 1.09, -2.1), Vector3(0.44, 0.4, 0.4))
	var sign_board := AABB(Vector3(-0.21, 1.2, -2.42), Vector3(0.98, 0.31, 0.04))
	for level in [1, 2, 3]:
		shop.set_expansion(level)
		for size in [Vector2(1280, 720), Vector2(806, 720), Vector2(430, 932), Vector2(390, 844)]:
			_screen_size(size)
			shop.set_view("counter", true)
			var hung := _on_screen(chandelier)
			_ok(hung.position.y >= 60.0 and hung.end.x <= size.x and not hung.intersects(_on_screen(sign_board)),
				"size %d %dx%d chandelier %s is under the top bar and beside the name" % [level, size.x, size.y, hung])
			var at: Vector3 = shop.room.INSPECT_AT
			var bench := _on_screen(AABB(at + Vector3(-0.31, 0.0, -0.21), Vector3(0.62, 0.48, 0.42)))
			_ok(bench.position.x >= 0.0 and bench.end.x <= size.x, "size %d %dx%d the whole inspection counter is on screen (x %d to %d)" % [level, size.x, size.y, bench.position.x, bench.end.x])
			for view in ["counter", "desk"]:
				shop.set_view(view, true)
				var table := _on_screen(_table_box())
				_ok(table.position.x >= 0.0 and table.end.x <= size.x and table.position.y > 60.0,
					"size %d %dx%d and the whole cutting table, %s view (x %d to %d)" % [level, size.x, size.y, view, table.position.x, table.end.x])
			var seen := []
			for role in shop._staff:
				var head: Vector2 = shop.camera.project(shop.PLAYER_AT[shop.POST[role]] + Vector3(0, 0.85, 0))
				if not Rect2(0, 60, size.x, size.y - 130).has_point(head) or _behind(shop.PLAYER_AT[shop.POST[role]] + Vector3(0, 0.85, 0), [shop.cashier.pos]):
					seen.append(role)
			var me: Vector2 = shop.camera.project(shop.cashier.pos + Vector3(0, 0.85, 0))
			_ok(seen.is_empty() and Rect2(0, 60, size.x, size.y - 130).has_point(me),
				"size %d %dx%d from the desk all three can be seen at work, and you at %d,%d %s" % [level, size.x, size.y, me.x, me.y, seen])
			if size.y > size.x:
				var shown := 0
				for stood in shop.room.side_cases():
					var p: Vector2 = shop.camera.project(stood + Vector3(0, 0.48, 0))
					shown += 1 if p.x > 4.0 and p.x < size.x - 4.0 and p.y > 100.0 else 0
				_ok(shown == 4, "size %d %dx%d and the cases down both sides (%d of 4)" % [level, size.x, size.y, shown])
	await _ticks(2)

func _table_box() -> AABB:
	var st: Node3D = shop.stations
	return AABB(st.DESK_AT + Vector3(-st.DESK_SIZE.x * 0.5, 0, -st.DESK_SIZE.y * 0.5), Vector3(st.DESK_SIZE.x, 0.5, st.DESK_SIZE.y))

func _desk_and_staff(Gems) -> void:
	_last_pos.clear()
	_stage = "desk and staff"
	print("-- the cutting desk")
	var desk_clicks := []
	var staff_clicks := []
	shop.desk_clicked.connect(func(): desk_clicks.append(true))
	shop.staff_clicked.connect(func(role): staff_clicks.append(role))
	var st: Node3D = shop.stations
	_ok(not st.desk.visible, "no desk until it is bought")
	_ok(not shop.click_targets().any(func(t): return t.what in ["desk", "manager", "computer"]), "nor anything to tap there")
	_ok(shop.room._small_left.visible and not st.manager.visible, "the counter's end is where it was, and no manager's desk")
	shop.set_desk_busy(true)
	_ok(not st.busy, "and it cannot be busy")
	shop.set_cutting_desk(true, ["desk"])
	_ok(st.desk.visible and not st.has_index_gear() and not st.has_polishing_lap(), "the desk alone: no gear, no lap")
	shop.set_cutting_desk(true, ["desk", "dops", "polisher"])
	_ok(not shop.room._small_left.visible, "the cutting station takes the place of the counter's end")
	_ok(st.has_index_gear() and st.has_polishing_lap(), "with the tools: index gear and polishing lap")
	var customer: int = shop.spawn_customer({}, "cut")
	await _until(func(): return _arrived.has(customer), 900)
	var waiting: Vector3 = shop._people[customer].pos
	_ok(waiting.distance_to(shop.CUT_SPOTS[0]) < 0.01, "a customer with a stone to cut stands across the table")
	var wheel: Vector3 = st.wheel_position()
	var gear: Vector3 = st.desk.transform * st._index_gear.position
	var lap: Vector3 = st.desk.transform * (st._lap.position + Vector3(0, 0.04, 0))
	for size in [Vector2(1280, 720), Vector2(806, 720), Vector2(430, 850), Vector2(390, 844), Vector2(430, 932)]:
		_screen_size(size)
		shop.set_view("counter", true)
		var free := _free(size, "counter")
		var seen := true
		for p in [wheel, gear, lap]:
			var at: Vector2 = shop.camera.project(p)
			var behind_counter: bool = AABB(Vector3(-1.8, 0, -0.21), Vector3(3.6, 0.48, 0.42)).intersects_segment(shop.camera.position, p) != null
			seen = seen and free.has_point(at) and not behind_counter and not _behind(p, [shop.cashier.pos, waiting])
		var w: Vector2 = shop.camera.project(wheel)
		_ok(seen, "%dx%d counter view: wheel at %d,%d, gear and lap clear of counter, till, cashier and customer" % [size.x, size.y, w.x, w.y])
		var picked: Dictionary = shop.pick(shop.camera.project(st.DESK_AT + Vector3(0, st.DESK_TOP + 0.04, 0.05)))
		_ok(picked.get("what") == "desk", "%dx%d a tap on the desk picks it" % [size.x, size.y])
		shop.set_view("cutting", true)
		var close: Vector2 = shop.camera.project(wheel)
		var hidden := [wheel, gear, lap].filter(func(p): return _behind(p, [shop.PLAYER_AT.cut, waiting]))
		_ok(hidden.is_empty(), "%dx%d cutting view: whoever cuts hides neither wheel nor tools" % [size.x, size.y])
		var left: Vector2 = shop.camera.project(wheel + Vector3(-0.11, 0, 0) * st.SCALE)
		var right: Vector2 = shop.camera.project(wheel + Vector3(0.11, 0, 0) * st.SCALE)
		_ok(free.has_point(close) and right.x - left.x > 75.0, "%dx%d cutting view: wheel %d px across at %d,%d" % [size.x, size.y, right.x - left.x, close.x, close.y])
	shop.clear_customers()
	_screen_size(Vector2(1280, 720))
	shop.set_view("counter", true)
	shop._click(shop.camera.project(st.DESK_AT + Vector3(0, st.DESK_TOP + 0.04, 0.05)))
	_ok(desk_clicks.size() == 1, "desk_clicked")
	var turned: float = st.wheel.rotation.y
	shop.set_desk_busy(true)
	await _until(func(): return st.speed >= st.SPIN, 600)
	await _ticks(10)
	var sparks := 0
	for spark in st._sparks:
		if spark.node.visible:
			sparks += 1
	_ok(st.speed > 10.0 and absf(st.wheel.rotation.y - turned) > 0.05 and sparks > 0, "busy: the wheel turns (%.1f rad/s) and %d sparks fly" % [st.speed, sparks])
	shop.set_desk_busy(false)
	await _until(func(): return st.speed == 0.0 and st._sparks.all(func(s): return not s.node.visible), 900)
	sparks = 0
	for spark in st._sparks:
		if spark.node.visible:
			sparks += 1
	_ok(st.speed == 0.0 and sparks == 0, "and stops")

	print("-- staff")
	_stage = "staff"
	var team := [{"role": "cashier", "name": "Fennick"}, {"role": "appraiser", "name": "Vesper"}, {"role": "cutter", "name": "Cogs"}]
	shop.put_item({"id": "order", "kind": "ring", "species": "ruby"}, "inspect")
	_ok(st.has_piece() and not shop.goods.puts.has("inspect"), "a customer's cut stone is handed over at the cutting station")
	shop.clear_counter("inspect")
	_ok(st.has_piece(), "clearing the inspection counter leaves it")
	shop.clear_counter("cut")
	_ok(not st.has_piece(), "and clearing the station does not")
	shop.set_manager_desk(true)
	shop.set_staff(team)
	shop.place_player("desk")
	_ok(st.manager.visible and shop.cashier.pos.distance_to(shop.PLAYER_AT.desk) < 0.01, "the shopkeeper has a desk")
	_last_pos.clear()
	_ok(shop._staff.size() == 3, "three people at work")
	await _ticks(90)
	for size in [Vector2(1280, 720), Vector2(430, 850)]:
		_screen_size(size)
		shop.set_view("desk", true)
		await _ticks(20)
		print("    camera %s" % shop.camera.position)
		for role in shop._staff:
			var person: Node3D = shop._staff[role]
			var head: Vector2 = shop.camera.project(person.doll.head_top() + Vector3(0, -0.2, 0))
			var spot: Vector2 = shop.staff_screen_position(role)
			_ok(_free(size, "desk").has_point(head) and _free(size, "desk").grow(2.0).has_point(spot) and person.pos.distance_to(shop.cashier.pos) > 0.43,
				"%dx%d %-9s at %.2f,%.2f head %d,%d" % [size.x, size.y, role, person.pos.x, person.pos.z, head.x, head.y])
			var picked: Dictionary = shop.pick(shop.camera.project(person.pos + Vector3(0, 0.66, 0)))
			_ok(picked.get("what") == "staff" and picked.get("id") == role, "%dx%d a tap on the %s picks them" % [size.x, size.y, role])
		var posted := true
		for r in shop.POST:
			posted = posted and shop.staff_ready(r) and absf(shop._staff[r].doll.bodies[0].position.x - shop.PLAYER_AT[shop.POST[r]].x) < 0.1
		_ok(posted, "each stands at their own counter, ready")
		var manager: Dictionary = shop.pick(shop.camera.project(st.MANAGER_AT + Vector3(0, st.MANAGER_TOP, 0)))
		_ok(manager.get("what") == "manager", "%dx%d a tap on the manager's desk picks it" % [size.x, size.y])
		# The computer: its middle and the corners of its screen, as it stands turned on the desk.
		var missed := []
		for corner in [Vector2.ZERO, Vector2(-0.11, -0.075), Vector2(0.11, -0.075), Vector2(-0.11, 0.075), Vector2(0.11, 0.075)]:
			var at: Vector3 = st.computer_position() + Vector3(cos(0.35) * corner.x, corner.y, -sin(0.35) * corner.x)
			var hit: Dictionary = shop.pick(shop.camera.project(at))
			if hit.get("what") != "computer":
				missed.append("%s: %s" % [corner, hit.get("what", "nothing")])
		_ok(missed.is_empty(), "%dx%d a tap anywhere on the computer picks it %s" % [size.x, size.y, missed])
	shop.camera.finish()
	shop._click(shop.camera.project(shop._staff.cutter.pos + Vector3(0, 0.66, 0)))
	_ok(staff_clicks == ["cutter"], "staff_clicked: %s" % str(staff_clicks))
	_ok(shop.staff_screen_position("nobody") == Vector2(-10000, -10000), "no bubble for nobody")
	for gesture in ["work", "nod", "cheer", "shrug"]:
		for role in shop._staff:
			shop.staff_gesture(role, gesture)
		await _ticks(200)
	shop.set_desk_busy(true)
	await _ticks(30)
	_ok(shop._staff.cutter.emote == "grind", "the cutter leans to the wheel while it is busy")
	shop.set_desk_busy(false)
	await _ticks(30)
	_ok(shop._staff.cutter.emote == "", "and straightens up after")
	shop.place_player("register")
	_last_pos.clear()
	shop.set_view("register", true)
	_ok(not shop._staff.cashier.visible and not shop.cashier.visible, "at the register you are the only cashier")
	_ok(not shop.staff_ready("cashier") and shop._staff.cashier.pos.distance_to(shop.BREAK_AT.cashier) < 0.01
		and shop.staff_ready("appraiser"), "the hired one has stepped back, the others work on")
	shop.set_view("counter", true)
	var kept: Node3D = shop._staff.cutter
	shop.set_staff([team[2], {"role": "cashier", "name": "Dew"}, {"role": "appraiser", "name": "Quill", "on": false}])
	_ok(shop._staff.size() == 2 and shop._staff.cutter == kept and shop._staff.cashier.get_meta("who") == "Dew",
		"off duty and new hires change who stands there")
	print("  drawn with desk and staff: %s" % _cost())
	await _ticks(60)

# ---------------- the queues and the two counters ----------------

## Is this point hidden from the camera behind one of these people?
func _hidden_by(point: Vector3, others: Array) -> bool:
	var from: Vector3 = shop.camera.position
	for person in others:
		for i in 400:
			var p: Vector3 = from.lerp(point, i / 400.0)
			if p.y < 1.0 and Vector2(p.x - person.pos.x, p.z - person.pos.z).length() < 0.18:
				return true
	return false

func _queues(Gems) -> void:
	_last_pos.clear()
	_stage = "queues"
	print("-- a full line and inspection queue")
	shop.clear_customers()
	shop.set_staff([])
	shop.set_upgrades(["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"])
	shop.set_cutting_desk(true, ["desk", "dops", "polisher"])
	_screen_size(Vector2(1280, 720))
	shop.set_view("counter", true)
	var runs := []
	shop.player_arrived.connect(func(w): runs.append(w))
	var line := []
	var waiting := []
	var cutting := []
	for i in 2:
		cutting.append(shop.spawn_customer({"name": "Cut %d" % i, "shirt": Color.from_hsv(0.1 + i * 0.4, 0.5, 0.8)}, "cut", i))
	for i in 5:
		line.append(shop.spawn_customer({"name": "Line %d" % i, "shirt": Color.from_hsv(i * 0.17, 0.6, 0.9)}, "line", i))
	for i in 3:
		waiting.append(shop.spawn_customer({"name": "Wait %d" % i, "shirt": Color.from_hsv(0.5 + i * 0.13, 0.5, 0.7)}, "inspect", i))
	var all: Array = line + waiting + cutting
	_ok(await _until(func(): return all.all(func(id): return _arrived.has(id)), 3000), "all ten arrive")
	await _ticks(120)
	var placed := true
	for i in 5:
		placed = placed and shop._people[line[i]].pos.distance_to(shop.LINE_SPOTS[i]) < 0.01
	for i in 3:
		placed = placed and shop._people[waiting[i]].pos.distance_to(shop.INSPECT_SPOTS[i]) < 0.01
	for i in 2:
		placed = placed and shop._people[cutting[i]].pos.distance_to(shop.CUT_SPOTS[i]) < 0.01
	_ok(placed, "each in their own place")

	for level in [1, 2, 3]:
		shop.set_expansion(level)
		await _ticks(5)
		for size in [Vector2(1280, 720), Vector2(430, 850)]:
			_screen_size(size)
			shop.set_view("counter", true)
			var free := _free(size, "counter")
			var out := []
			var hidden := []
			var untappable := []
			for id in all:
				var person: Node3D = shop._people[id]
				var others: Array = shop._people.values().filter(func(p): return p != person) + [shop.cashier]
				var head: Vector3 = person.doll.head_top() + Vector3(0, -0.12, 0)
				if not free.has_point(shop.camera.project(head)):
					out.append(person.name)
				# The whole head may not be behind the others: its middle or one side shows.
				if [Vector3.ZERO, Vector3(-0.11, 0.03, 0), Vector3(0.11, 0.03, 0)].all(func(d): return _hidden_by(head + d, others)):
					hidden.append(all.find(id))
				var picked: Dictionary = shop.pick(shop.camera.project(person.pos + Vector3(0, 0.72, 0)))
				if picked.get("what") != "customer" or picked.get("id") != str(id):
					untappable.append(all.find(id))
			_ok(out.is_empty() and hidden.is_empty() and untappable.is_empty(),
				"size %d %dx%d: all ten heads in view and each can be tapped%s%s%s" % [level, size.x, size.y,
				"  OUT %s" % str(out) if not out.is_empty() else "", "  HIDDEN %s" % str(hidden) if not hidden.is_empty() else "",
				"  TAP %s" % str(untappable) if not untappable.is_empty() else ""])
			var covered := []
			var everyone: Array = shop._people.values() + [shop.cashier]
			for entry in [["register", Vector3(0.74, 0.68, 0.0)], ["boxes' mat", Vector3(0.1, 0.49, 0.06)],
					["inspection tray", shop.goods.INSPECT_TRAY], ["inspection front", shop.room.INSPECT_AT + Vector3(0, 0.3, 0.21)]]:
				if _hidden_by(entry[1], everyone) or not free.has_point(shop.camera.project(entry[1])):
					covered.append(entry[0])
			_ok(covered.is_empty(), "size %d %dx%d: both counters show%s" % [level, size.x, size.y, "  NOT %s" % str(covered) if not covered.is_empty() else ""])
			var desk: Dictionary = shop.pick(shop.camera.project(shop.stations.DESK_AT + Vector3(0, shop.stations.DESK_TOP + 0.04, 0.05)))
			_ok(desk.get("what") == "desk", "size %d %dx%d: the desk can still be tapped past the line" % [level, size.x, size.y])
			var tablet: Dictionary = shop.pick(shop.camera.project(shop.room.INSPECT_AT + Vector3(0, 0.55, 0)))
			_ok(tablet.get("what") == "inspect", "size %d %dx%d: and the inspection counter" % [level, size.x, size.y])
	_clicks.clear()
	_screen_size(Vector2(1280, 720))
	shop.set_view("counter", true)
	shop._click(shop.camera.project(shop.room.INSPECT_AT + Vector3(0, 0.55, 0)))
	shop._click(shop.camera.project(shop._people[line[2]].pos + Vector3(0, 0.72, 0)))
	_ok(_clicks == ["inspect", "customer:%d" % line[2]], "inspect_clicked and customer_clicked: %s" % str(_clicks))

	print("-- the shopkeeper between the counters")
	_stage = "running"
	shop.set_expansion(1)
	runs.clear()
	shop.player_go("register")
	await _ticks(2)
	_ok(runs == ["register"], "already there: player_arrived at once")
	runs.clear()
	var from: Vector3 = shop.cashier.pos
	var ticks := 0
	shop.player_go("inspect")
	var fastest := 0.0
	var last: Vector3 = shop.cashier.pos
	while runs.is_empty() and ticks < 600:
		await _ticks(1)
		ticks += 1
		fastest = maxf(fastest, shop.cashier.pos.distance_to(last) * Engine.physics_ticks_per_second)
		last = shop.cashier.pos
	_ok(runs == ["inspect"] and shop.cashier.pos.distance_to(shop.PLAYER_AT.inspect) < 0.01,
		"runs to the inspection counter: %.2f m in %.2f s, %.2f m/s" % [from.distance_to(shop.cashier.pos), ticks / float(Engine.physics_ticks_per_second), fastest])
	_ok(fastest > 1.3 and ticks < 100, "and it is a run")
	for size in [Vector2(1280, 720), Vector2(430, 850)]:
		_screen_size(size)
		for view in ["counter", "inspect"]:
			shop.set_view(view, true)
			await _ticks(30)
			var head: Vector2 = shop.camera.project(shop.cashier.doll.head_top() + Vector3(0, -0.15, 0))
			var customer: Vector2 = shop.camera.project(shop._people[waiting[0]].doll.head_top() + Vector3(0, -0.15, 0))
			var tray: Vector3 = shop.goods.INSPECT_TRAY
			_ok(_free(size, view).has_point(head) and _free(size, view).has_point(customer) and _free(size, view).has_point(shop.camera.project(tray))
				and not _hidden_by(tray, [shop.cashier, shop._people[waiting[0]]]),
				"%dx%d %s view: shopkeeper %d,%d, customer %d,%d and the tray, nobody in front of it" % [size.x, size.y, view, head.x, head.y, customer.x, customer.y])
	runs.clear()
	shop.player_go("register")
	_ok(await _until(func(): return runs == ["register"], 600) and shop.cashier.pos.distance_to(shop.PLAYER_AT.register) < 0.01,
		"and back to the register")
	# Seen from the register itself you are hidden, but not while still on the way.
	shop.set_view("counter", true)
	shop.player_go("inspect")
	shop.set_view("register", true)
	_ok(shop.cashier.visible, "still in sight while running")
	runs.clear()
	await _until(func(): return runs == ["inspect"], 600)
	runs.clear()
	shop.player_go("register")
	await _until(func(): return runs == ["register"], 600)
	_ok(not shop.cashier.visible, "and gone once back at the register")
	shop.set_view("counter", true)
	runs.clear()
	shop.player_go("inspect")
	await _ticks(12)
	shop.player_go("register")
	await _until(func(): return not shop.cashier.seeking, 600)
	await _ticks(5)
	_ok(runs == ["register"] and shop.cashier.pos.distance_to(shop.PLAYER_AT.register) < 0.01, "called back half way: only the last arrival is told")

	print("-- hired help at the counters")
	shop.clear_customers()
	line.clear()
	waiting.clear()
	shop.set_manager_desk(true)
	shop.set_staff([{"role": "cashier", "name": "Fennick"}, {"role": "appraiser", "name": "Vesper"}, {"role": "cutter", "name": "Cogs"}])
	_last_pos.clear()
	shop.place_player("desk")
	await _ticks(30)
	for role in shop._staff:
		_ok(shop.staff_ready(role), "the %s is in place" % role)
	# To every counter in turn, with and without the desk between: its employee makes room and goes back.
	for where in ["register", "desk", "inspect", "cut", "register", "inspect", "desk", "cut", "desk"]:
		runs.clear()
		var nearest := [9.0]
		shop.player_go(where)
		var there := false
		for tick in 900:
			var walking := 0
			for role in shop._staff:
				nearest[0] = minf(nearest[0], shop._staff[role].pos.distance_to(shop.cashier.pos))
				walking += 1 if shop._staff[role].seeking else 0
			there = runs == [where] and walking == 0
			if there:
				break
			await _ticks(1)
		var right := true
		for role in shop._staff:
			right = right and shop.staff_ready(role) == (shop.POST[role] != where) \
				and shop._staff[role].pos.distance_to(shop.BREAK_AT[role] if shop.POST[role] == where else shop.PLAYER_AT[shop.POST[role]]) < 0.01
		_ok(there and right and nearest[0] > 0.43, "to %s: its employee makes room, the others are at work, nobody bumps (%.2f m)" % [where, nearest[0]])
	shop.set_staff([])
	shop.set_manager_desk(false)
	shop.place_player("register")
	_last_pos.clear()
	await _ticks(30)
	_arrived.clear()
	for i in 5:
		line.append(shop.spawn_customer({"name": "Line %d" % i}, "line", i))
	for i in 3:
		waiting.append(shop.spawn_customer({"name": "Wait %d" % i}, "inspect", i))
	await _until(func(): return (line + waiting).all(func(id): return _arrived.has(id)), 2400)

	print("-- moving up")
	_stage = "moving up"
	# Told to go to a taken place: they wait, and nobody overlaps.
	_arrived.clear()
	shop.customer_go(line[1], "line", 0)
	await _ticks(120)
	_ok(not _arrived.has(line[1]) and shop._people[line[1]].pos.distance_to(shop._people[line[0]].pos) > 0.43, "a taken place is waited for")
	shop.customer_leave(line[0], true)
	for i in range(2, 5):
		shop.customer_go(line[i], "line", i - 1)
	_ok(await _until(func(): return range(1, 5).all(func(i): return _arrived.has(line[i])), 1500), "the line moves up, and each arrival is told")
	_arrived.clear()
	shop.customer_go(line[1], "line", 0)
	await _ticks(10)
	_ok(_arrived == [line[1]], "told to go where they already are: customer_arrived")
	shop.customer_leave(waiting[0], true)
	shop.customer_go(line[1], "inspect", 0)
	_ok(await _until(func(): return _arrived.count(line[1]) == 2, 1500), "and over to the inspection counter")
	shop.clear_customers()
	shop.set_cutting_desk(false, [])
	await _ticks(5)
