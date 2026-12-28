extends SceneTree
## Headless test of the shop:  node gem-dandy/tools/godot.mjs script res://shop/test_shop.gd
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

	await _stock_fits(Gems, kinds)
	await _bigger_shops(stock)
	await _desk_and_staff(Gems)
	await _largest_framed(Gems, kinds)
	shop.set_staff([])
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

# ---------------- the growing shop ----------------

## The free part of an upright or wide screen: under the top bar, over the dialog box.
func _free(size: Vector2) -> Rect2:
	var bottom: float = size.y * (0.36 if size.y > size.x else 0.3)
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
			list.append({"id": "q%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4], "price": 100})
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
				var free := _free(size)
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
	shop.set_staff([{"role": "cashier", "name": "Tilly"}, {"role": "appraiser", "name": "Otto"}, {"role": "cutter", "name": "Bea"}])
	var list := []
	for i in 24:
		list.append({"id": "q%d" % i, "kind": kinds[i % 5], "species": Gems.SPECIES_ORDER[i % 4], "price": 100})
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
			var at: Vector3 = shop.stations.bench_at
			var bench := _on_screen(AABB(at + Vector3(-0.25, 0.0, -0.14), Vector3(0.5, 0.34, 0.28)))
			_ok(bench.position.x >= 0.0 and bench.end.x <= size.x, "size %d %dx%d the whole bench is on screen (x %d to %d)" % [level, size.x, size.y, bench.position.x, bench.end.x])
	await _ticks(2)

## Distance on the floor from a spot to the way customers walk.
func _from_paths(at: Vector3) -> float:
	var nearest := 100.0
	for x in shop.CUSTOMER_X:
		var stand := Vector3(x, 0, shop.CUSTOMER_Z)
		for leg in [[shop.DOOR_OUTSIDE, shop.DOOR_INSIDE], [shop.DOOR_INSIDE, stand], [stand, stand + Vector3(0, 0, -0.45)],
				[stand + Vector3(0, 0, -0.45), shop.DOOR_INSIDE]]:
			var a := Vector2(leg[0].x, leg[0].z)
			var b := Vector2(leg[1].x, leg[1].z)
			var p := Vector2(at.x, at.z)
			nearest = minf(nearest, p.distance_to(Geometry2D.get_closest_point_to_segment(p, a, b)))
	return nearest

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
	shop.set_desk_busy(true)
	_ok(not st.busy, "and it cannot be busy")
	shop.set_cutting_desk(true, ["desk"])
	_ok(st.desk.visible and not st.has_index_gear() and not st.has_polishing_lap(), "the desk alone: no gear, no lap")
	shop.set_cutting_desk(true, ["desk", "dops", "polisher"])
	_ok(st.has_index_gear() and st.has_polishing_lap(), "with the tools: index gear and polishing lap")
	var customer: int = shop.spawn_customer({})
	await _until(func(): return _arrived.has(customer), 900)
	var waiting: Vector3 = shop._people[customer].pos
	var wheel: Vector3 = st.wheel_position()
	var gear: Vector3 = st.DESK_AT + st._index_gear.position
	var lap: Vector3 = st.DESK_AT + st._lap.position + Vector3(0, 0.04, 0)
	for size in [Vector2(1280, 720), Vector2(806, 720), Vector2(430, 850), Vector2(390, 844), Vector2(430, 932)]:
		_screen_size(size)
		shop.set_view("counter", true)
		var free := _free(size)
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
		var left: Vector2 = shop.camera.project(wheel + Vector3(-0.11, 0, 0))
		var right: Vector2 = shop.camera.project(wheel + Vector3(0.11, 0, 0))
		_ok(free.has_point(close) and right.x - left.x > 80.0, "%dx%d cutting view: wheel %d px across at %d,%d" % [size.x, size.y, right.x - left.x, close.x, close.y])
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
	var team := [{"role": "cashier", "name": "Tilly"}, {"role": "appraiser", "name": "Otto"}, {"role": "cutter", "name": "Bea"}]
	shop.set_staff(team)
	_ok(shop._staff.size() == 3, "three people at work")
	await _ticks(90)
	for size in [Vector2(1280, 720), Vector2(430, 850)]:
		_screen_size(size)
		_last_pos.clear()     # the appraiser's bench moves across with the shape of the screen
		shop.set_view("counter", true)
		await _ticks(20)
		print("    camera %s" % shop.camera.position)
		for role in shop._staff:
			var person: Node3D = shop._staff[role]
			var head: Vector2 = shop.camera.project(person.doll.head_top() + Vector3(0, -0.2, 0))
			var spot: Vector2 = shop.staff_screen_position(role)
			var clear := _from_paths(person.pos)
			_ok(_free(size).has_point(head) and _free(size).grow(2.0).has_point(spot) and clear > 0.34 and person.pos.distance_to(shop.cashier.pos) > 0.45,
				"%dx%d %-9s at %.2f,%.2f head %d,%d; %.2f m from the customers' way" % [size.x, size.y, role, person.pos.x, person.pos.z, head.x, head.y, clear])
			var picked: Dictionary = shop.pick(shop.camera.project(person.pos + Vector3(0, 0.66, 0)))
			_ok(picked.get("what") == "staff" and picked.get("id") == role, "%dx%d a tap on the %s picks them" % [size.x, size.y, role])
		_ok(absf(shop._staff.appraiser.doll.bodies[0].position.x - st.bench_at.x) < 0.1, "the appraiser stands at the bench")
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
	shop.set_view("register", true)
	_ok(not shop._staff.cashier.visible and not shop.cashier.visible, "at the register you are the only cashier")
	shop.set_view("counter", true)
	var kept: Node3D = shop._staff.cutter
	shop.set_staff([team[2], {"role": "cashier", "name": "Pip"}, {"role": "appraiser", "name": "Marla", "on": false}])
	_ok(shop._staff.size() == 2 and shop._staff.cutter == kept and shop._staff.cashier.get_meta("who") == "Pip" and not st.bench.visible,
		"off duty and new hires change who stands there")
	print("  drawn with desk and staff: %s" % _cost())
	await _ticks(60)
