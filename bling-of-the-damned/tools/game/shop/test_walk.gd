extends SceneTree
## Does anyone walk through anyone?  node bling-of-the-damned/tools/godot.mjs script res://shop/test_walk.gd
## First the real shop with its bodies, at each size and both shapes of screen: several people come
## in at once, pass each other at the door and stand in a line that moves up, with a second queue at
## the inspection counter, one at the cutting station, and the shopkeeper running between the counters and
## the manager's desk while the staff make room. Then thousands of random
## comings and goings with the bodies left out. Nobody may come closer than the rule to anybody or
## anything, and everyone must get there in good time.

const APART := 0.43          # middles of two people, metres
const HIPS_APART := 0.36     # and their bodies, which wobble behind
const CLEAR := 0.17          # middle to furniture
var shop: Node3D
var _fails := 0
var _arrived := {}
var _left := {}
var _closest := 10.0
var _closest_hips := 10.0
var _closest_furniture := 10.0
var _closest_behind := 10.0      # the shopkeeper's side: to the furniture there
var _where := ""
var _worst_case := ""
var _seed := 100             # of the random run
var _busy := 0.012           # and how often something happens in it (per tick)

## A walker without a body, for the long random run.
class Ghost:
	extends RefCounted
	var pos := Vector3(-0.95, 0, -3.0)
	var yaw := 0.0
	var mode := "stand"
	var goal := Vector3.ZERO
	var path := PackedVector3Array()
	var seeking := false
	var rethink := false
	var hidden := true
	var vanishes := false
	var speed := 0.95
	var ready_at := 0.0
	var stuck := 0.0
	var retry := 0.0
	var moving := false
	var face = null
	var waited := 0.0
	var gone := false

	func appear() -> void:
		hidden = false

	func reached() -> void:
		if mode == "leave":
			gone = true
		else:
			mode = "stand"

func _initialize() -> void:
	# Four times as fast, in the same steps.
	Engine.physics_ticks_per_second = 240
	Engine.time_scale = 4.0
	Engine.max_physics_steps_per_frame = 16
	Engine.max_fps = 60
	_run()

func _ok(good: bool, what: String) -> void:
	if not good:
		_fails += 1
	print(("  ok    " if good else "  FAIL  ") + what)

func _reset_measures() -> void:
	_closest = 10.0
	_closest_hips = 10.0
	_closest_furniture = 10.0
	_closest_behind = 10.0
	_worst_case = ""

## How far a floor point is from the raw furniture (walkers are kept MARGIN further than it).
func _from_furniture(p: Vector2, blocks = null) -> float:
	var nearest := 10.0
	for block in (shop.room.floor_blocks() if blocks == null else blocks):
		if block is Rect2:
			var r: Rect2 = block
			nearest = minf(nearest, p.distance_to(p.clamp(r.position, r.end)))
		else:
			nearest = minf(nearest, p.distance_to(Vector2(block.x, block.y)) - block.z)
	return nearest

func _measure() -> void:
	var people: Array = shop._people.values() + shop._staff.values() + [shop.cashier]
	for i in people.size():
		var a: Node3D = people[i]
		if a.hidden or a.mode == "gone":
			continue
		var at := Vector2(a.pos.x, a.pos.z)
		if a == shop.cashier or shop._staff.values().has(a):
			if a.seeking:
				_closest_behind = minf(_closest_behind, _from_furniture(at, shop.room.staff_blocks() + shop.stations.staff_blocks()))
		elif a.seeking:
			_closest_furniture = minf(_closest_furniture, _from_furniture(at))
		for k in range(i + 1, people.size()):
			var b: Node3D = people[k]
			if b.hidden or b.mode == "gone":
				continue
			var d := at.distance_to(Vector2(b.pos.x, b.pos.z))
			if d < _closest:
				_closest = d
				_worst_case = "%s: %s %.2f,%.2f and %s %.2f,%.2f" % [_where, a.mode, a.pos.x, a.pos.z, b.mode, b.pos.x, b.pos.z]
			var ha: Vector3 = a.doll.bodies[0].position
			var hb: Vector3 = b.doll.bodies[0].position
			_closest_hips = minf(_closest_hips, Vector2(ha.x - hb.x, ha.z - hb.z).length())

## Runs until done, watching; returns the seconds of game time it took, or -1.
func _until(done: Callable, seconds: float) -> float:
	var ticks := 0
	while ticks < seconds * 60.0:
		if done.call():
			return ticks / 60.0
		await physics_frame
		_measure()
		ticks += 1
	return ticks / 60.0 if done.call() else -1.0

func _there(ids: Array) -> bool:
	return ids.all(func(id): return shop._people.has(id) and shop._people[id].mode == "stand")

## Sends the shopkeeper over and waits for them.
func _run_to(where: String) -> void:
	var told := []
	var hear := func(w): told.append(w)
	shop.player_arrived.connect(hear)
	shop.player_go(where)
	await _timed("the shopkeeper runs to the %s" % where, func(): return told.has(where), 6.0)
	shop.player_arrived.disconnect(hear)

func _gone(ids: Array) -> bool:
	return ids.all(func(id): return _left.has(id))

func _look(i: int) -> Dictionary:
	return {"name": "Walker %d" % i, "shirt": Color.from_hsv(i * 0.13 - floorf(i * 0.13), 0.6, 0.9),
		"extras": [["handbag"], ["briefcase"], ["shopping_bag"], []][i % 4], "hat": ["", "hat_cap", "hat_tophat"][i % 3]}

func _stuck_report() -> String:
	var out := []
	for id in shop._people:
		var p: Node3D = shop._people[id]
		if p.seeking:
			out.append("%d %s at %.2f,%.2f to %.2f,%.2f%s%s" % [id, p.mode, p.pos.x, p.pos.z, p.goal.x, p.goal.z,
				" hidden" if p.hidden else "", " no way" if p.rethink else ""])
	return str(out)

func _timed(what: String, done: Callable, limit: float) -> void:
	var took: float = await _until(done, limit)
	_ok(took >= 0.0, "%s (%.1f s)%s" % [what, took, "" if took >= 0.0 else "  STUCK " + _stuck_report()])

func _scene(name: String) -> void:
	_where = name
	print("-- ", name)
	_reset_measures()

	var line_at: Array = shop.LINE_SPOTS
	var inspect_at: Array = shop.INSPECT_SPOTS

	# Four at once: one door, one behind another.
	var four := []
	for i in 4:
		four.append(shop.spawn_customer(_look(i), "line", i))
	await _timed("four come in at once", func(): return _there(four), 25.0)

	# Two go (one glum and slow) while two more come the other way.
	shop.customer_leave(four[0], true)
	shop.customer_leave(four[2], false)
	var two := [shop.spawn_customer(_look(4), "line", 0), shop.spawn_customer(_look(5), "line", 2)]
	await _timed("two leave as two come in", func(): return _there(two) and _gone([four[0], four[2]]), 25.0)

	# Cross over: two swap places through the inspection counter.
	var a: int = four[1]
	var b: int = four[3]
	shop.customer_go(a, "inspect", 0)
	shop.customer_go(b, "line", 1)
	await _timed("two change places", func(): return _there([a, b]), 20.0)
	shop.customer_go(a, "line", 3)
	await _timed("and on to the other's", func(): return _there([a, b]) and shop._people[a].pos.distance_to(line_at[3]) < 0.01, 20.0)

	for id in shop._people.keys():
		shop.customer_leave(id, true)
	await _timed("all go home together", func(): return shop._people.is_empty(), 30.0)

	# Both queues at once, as full as they get, and the shopkeeper going back and forth.
	var line := []
	var waiting := []
	for i in 8:
		if i % 3 == 2 or line.size() == 5:
			waiting.append(shop.spawn_customer(_look(i), "inspect", waiting.size()))
		else:
			line.append(shop.spawn_customer(_look(i), "line", line.size()))
	var stones := []
	if shop.stations.owned:
		for i in 2:
			stones.append(shop.spawn_customer(_look(30 + i), "cut", i))
	await _run_to("inspect")
	await _run_to("register")
	if shop.stations.owned:
		await _run_to("cut")
	if shop.stations.manager.visible:
		await _run_to("desk")
	if shop.stations.bench.visible:
		await _run_to("bench")
	await _timed("a full line and a full queue", func(): return _there(line) and _there(waiting) and _there(stones), 45.0)
	if not stones.is_empty():
		shop.customer_leave(stones[0], false)
		shop.customer_go(stones[1], "cut", 0)
		await _timed("the cutting station's line moves up", func(): return _gone([stones[0]]) and _there([stones[1]]) \
			and shop._people[stones[1]].pos.distance_to(shop.CUT_SPOTS[0]) < 0.01, 25.0)
	await _run_to("inspect")
	var joined := 0
	for round in 4:
		var front: int = line.pop_front()
		shop.customer_leave(front, round != 1)
		for i in line.size():
			shop.customer_go(line[i], "line", i)
		if round == 1:
			# The one at the inspection counter comes to pay, and the queue there moves up.
			var seen: int = waiting.pop_front()
			shop.customer_go(seen, "line", line.size())
			line.append(seen)
			for i in waiting.size():
				shop.customer_go(waiting[i], "inspect", i)
		elif round == 3:
			var id: int = shop.spawn_customer(_look(10 + joined), "inspect", waiting.size())
			joined += 1
			waiting.append(id)
		elif round < 2:
			var id: int = shop.spawn_customer(_look(10 + joined), "line", line.size())
			joined += 1
			line.append(id)
		await _run_to("register" if round % 2 == 0 else "inspect")
		await _timed("the line moves up, %d" % (round + 1), func(): return _there(line) and _there(waiting) and _gone([front]), 25.0)
	var placed := line.all(func(id): return shop._people[id].pos.distance_to(line_at[line.find(id)]) < 0.01) \
		and waiting.all(func(id): return shop._people[id].pos.distance_to(inspect_at[waiting.find(id)]) < 0.01)
	_ok(placed, "everyone is in their place in the line and at the inspection counter")
	await _run_to("register")

	# Told to go while still on the way in, and told to wait for a place still taken.
	var late: int = shop.spawn_customer(_look(20), "line", 4)
	shop.customer_go(late, "line", 0)
	await _until(func(): return false, 4.0)
	_ok(shop._people[late].pos.distance_to(line_at[0]) > 0.4, "waits while somebody stands on the spot")
	shop.customer_leave(line[0], true)
	await _timed("and steps in once they have gone", func(): return _there([late]) and shop._people[late].pos.distance_to(line_at[0]) < 0.01, 25.0)
	var passing: int = shop.spawn_customer(_look(21), "line", 4)
	await _until(func(): return shop._people[passing].pos.z > -1.9, 20.0)
	shop.customer_leave(passing, true)
	await _timed("turned back half way in", func(): return _gone([passing]), 20.0)

	shop.clear_customers()
	var first: int = shop.spawn_customer(_look(22), "inspect", 0)
	var second: int = shop.spawn_customer(_look(23), "inspect", 1)
	await _timed("two more at the inspection counter", func(): return _there([first, second]), 25.0)
	shop.customer_go(second, "inspect", 0)
	await _until(func(): return false, 12.0)
	_ok(shop._people[second].pos.distance_to(shop._people[first].pos) > APART, "told to go to a taken place: still keeps off after 12 s")
	shop.customer_go(first, "inspect", 1)
	await _timed("told to swap outright, they manage", func(): return _there([first, second]) \
		and shop._people[second].pos.distance_to(inspect_at[0]) < 0.01 and shop._people[first].pos.distance_to(inspect_at[1]) < 0.01, 30.0)

	for id in shop._people.keys():
		shop.customer_leave(id, true)
	await _timed("the shop empties", func(): return shop._people.is_empty(), 30.0)
	_ok(_closest >= APART, "nobody closer than %.2f m (closest %.3f)%s" % [APART, _closest, "" if _closest >= APART else "  " + _worst_case])
	_ok(_closest_hips >= HIPS_APART, "bodies no closer than %.2f m (closest %.3f)" % [HIPS_APART, _closest_hips])
	_ok(_closest_furniture >= CLEAR, "nobody walked into the furniture (closest %.3f)" % _closest_furniture)
	_ok(_closest_behind >= CLEAR, "nor behind the counters (closest %.3f)" % _closest_behind)

## The game as it plays: one leaves and the next comes 1.3 s later, and must beat flow's 9 s.
func _turnover(name: String) -> void:
	_where = name
	var worst := 0.0
	var id: int = shop.spawn_customer(_look(0))
	for i in 6:
		var took: float = await _until(func(): return _there([id]), 9.0)
		if i > 0:
			worst = 99.0 if took < 0.0 else maxf(worst, took)
		shop.customer_leave(id, i % 2 == 0)
		var was := id
		await _until(func(): return false, 1.3)
		id = shop.spawn_customer(_look(i + 1))
		_ok(not shop._people.has(was) or shop._people[was].mode == "leave", "the last one is on the way out")
	shop.clear_customers()
	_ok(worst < 8.0 and shop._people.is_empty(), "%s: the next customer is at the counter within %.1f s" % [name, worst])

func _run() -> void:
	await process_frame
	var game := root.get_node_or_null("Game")
	if game:
		game.save_enabled = false
	shop = load("res://shop/shop.gd").new()
	root.add_child(shop)
	var wide := Vector2(1280, 720)
	var tall := Vector2(430, 932)
	shop.set_screen_area(Rect2(Vector2.ZERO, wide), wide)
	shop.customer_arrived.connect(func(id): _arrived[id] = true)
	shop.customer_left.connect(func(id): _left[id] = true)

	# An upright screen has more cases on the floor: each size is walked on one shape, then the other.
	for level in [1, 2, 3]:
		var screen: Vector2 = tall if level == 2 else wide
		shop.set_screen_area(Rect2(Vector2.ZERO, screen), screen)
		shop.set_upgrades(["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"])
		shop.set_expansion(level)
		shop.set_cutting_desk(true, ["desk", "dops", "polisher"])
		shop.set_bench(true)
		shop.set_manager_desk(true)
		shop.set_staff([{"role": "cashier", "name": "Fennick"}, {"role": "appraiser", "name": "Vesper"}, {"role": "cutter", "name": "Cogs"}])
		var name := "size %d, desk and staff" % level
		await _scene(name)
		await _turnover(name)
		# The bare shop too.
		shop.set_upgrades([])
		shop.set_cutting_desk(false, [])
		shop.set_bench(level != 2)    # the bench alone, where the cutting station will be
		shop.set_staff([])
		shop.set_manager_desk(false)
		# And on the other shape of screen, which furnishes the floor differently.
		screen = wide if level == 2 else tall
		shop.set_screen_area(Rect2(Vector2.ZERO, screen), screen)
		await _scene("size %d, bare" % level)

	_every_place(wide, tall)
	await _breaks(wide, tall)
	_ok(shop.crowd.forced == 0, "nobody had to be pushed through (%d)" % shop.crowd.forced)
	print("  longest search %.1f ms" % shop.crowd.slowest)
	_random_days()

	print("walk test: %s (%d failed)" % ["PASS" if _fails == 0 else "FAIL", _fails])
	shop.queue_free()
	await process_frame
	await process_frame
	quit(0 if _fails == 0 else 1)

## With somebody standing at every other place, can each one still be walked to and from?
func _every_place(wide: Vector2, tall: Vector2) -> void:
	print("-- every place can be reached past everybody at the others")
	var door := Vector2(shop.DOOR_OUTSIDE.x, shop.DOOR_OUTSIDE.z)
	var places: Array = shop.LINE_SPOTS + shop.INSPECT_SPOTS + shop.CUT_SPOTS
	shop.set_manager_desk(true)
	shop.set_upgrades(["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"])
	shop.set_cutting_desk(true, ["desk", "dops", "polisher"])
	shop.set_bench(true)
	shop.set_staff([{"role": "cashier", "name": "Fennick"}, {"role": "appraiser", "name": "Vesper"}, {"role": "cutter", "name": "Cogs"}])
	for level in [1, 2, 3]:
		shop.set_expansion(level)
		for screen in [wide, tall]:
			shop.set_screen_area(Rect2(Vector2.ZERO, screen), screen)
			var cut_off := []
			for spot in places:
				var others := []
				for p in places:
					if p != spot:
						others.append([PackedVector3Array([Vector3(p.x, 0, p.z)]), false, false])
				var at := Vector2(spot.x, spot.z)
				if shop.crowd.route.plan(door, at, 0.0, 0.0, 0.95, others, true, false).is_empty() \
						or shop.crowd.route.plan(at, door, 0.0, 0.0, 0.95, others, false, true).is_empty():
					cut_off.append(spot)
			# Behind the counters: from every station to every other, past the staff at work or stepped back.
			for from in shop.STATIONS:
				for to in shop.STATIONS:
					if from == to:
						continue
					var others := []
					for role in shop.POST:
						var p: Vector3 = shop.BREAK_AT[role] if shop.POST[role] in [from, to] else shop.PLAYER_AT[shop.POST[role]]
						others.append([PackedVector3Array([p]), false, false])
					var a: Vector3 = shop.PLAYER_AT[from]
					var b: Vector3 = shop.PLAYER_AT[to]
					if shop.behind.route.plan(Vector2(a.x, a.z), Vector2(b.x, b.z), 0.0, 0.0, 1.7, others, false, false).is_empty():
						cut_off.append("%s to %s" % [from, to])
			_ok(cut_off.is_empty(), "size %d %s: every queue, and every station from behind%s" % [level, "tall" if screen == tall else "wide", "" if cut_off.is_empty() else "  CUT OFF " + str(cut_off)])

## Each of the staff to the chair and back, the shopkeeper at each place in turn.
func _breaks(wide: Vector2, tall: Vector2) -> void:
	print("-- to the chair and back")
	for level in [1, 2, 3]:
		shop.set_expansion(level)
		for screen in [wide, tall]:
			shop.set_screen_area(Rect2(Vector2.ZERO, screen), screen)
			_reset_measures()
			_where = "breaks, size %d" % level
			var late := []
			var slowest := 0.0
			for at in ["desk", "register", "inspect", "cut"]:
				if shop.station != at:
					await _run_to(at)
				for role in shop.POST:
					shop.staff_break(role, true)
					var went: float = await _until(func(): return shop.staff_seated(role), 8.0)
					shop.staff_break(role, false)
					var back: float = await _until(func(): return shop.staff_settled(role), 8.0)
					slowest = maxf(slowest, maxf(went, back))
					if went < 0.0 or back < 0.0:
						late.append("%s with you at the %s" % [role, at])
			var shape := "tall" if screen == tall else "wide"
			_ok(late.is_empty(), "size %d %s: everyone gets to the chair and back (longest %.1f s)%s" % [level, shape, slowest, "" if late.is_empty() else "  STUCK " + str(late)])
			_ok(_closest_behind >= CLEAR, "size %d %s: not through the furniture on the way (closest %.3f)" % [level, shape, _closest_behind])
			_ok(_closest >= APART, "size %d %s: nor through anybody (closest %.3f)%s" % [level, shape, _closest, "" if _closest >= APART else "  " + _worst_case])

# ---------------- the long random run ----------------

func _random_days() -> void:
	print("-- random comings and goings")
	var Crowd = load("res://shop/crowd.gd")
	# The places the game sends people to: the three queues.
	var spots: Array = shop.LINE_SPOTS + shop.INSPECT_SPOTS + shop.CUT_SPOTS
	for level in [1, 2, 3]:
		var rng := RandomNumberGenerator.new()
		rng.seed = _seed + level
		shop.set_upgrades(["plants", "sidecases"])
		shop.set_expansion(level)
		shop.set_cutting_desk(true, ["desk"])
		shop.set_bench(true)
		var crowd = Crowd.new()
		crowd.set_floor(shop.WALK_FLOOR, shop.WALK_DOOR, shop.room.floor_blocks())
		var people := []
		var sent := 0
		var got := 0
		var longest := 0.0
		var closest := 10.0
		var furniture := 10.0
		var most := 0
		for tick in 60 * 600:
			if rng.randf() < _busy:
				var free := spots.filter(func(s): return crowd.route.open(Vector2(s.x, s.z)) and people.all(func(p): return p.mode == "leave" or p.goal.distance_to(s) > 0.46))
				var walkers := people.filter(func(p): return p.mode != "leave")
				var choice := rng.randf()
				if choice < 0.45 and walkers.size() < 7 and not free.is_empty():
					var p := Ghost.new()
					crowd.add(p)
					people.append(p)
					crowd.send(p, free[rng.randi() % free.size()], "enter", 0.95)
					sent += 1
				elif choice < 0.75 and not walkers.is_empty():
					var p = walkers[rng.randi() % walkers.size()]
					if p.hidden:
						crowd.remove(p)
						people.erase(p)
						sent -= 1
					else:
						p.waited = 0.0
						crowd.send(p, shop.DOOR_OUTSIDE, "leave", 0.95 if rng.randf() < 0.6 else 0.66, 0.75)
				elif not walkers.is_empty() and not free.is_empty():
					var p = walkers[rng.randi() % walkers.size()]
					if not p.hidden:
						p.waited = 0.0
						crowd.send(p, free[rng.randi() % free.size()], "move", 0.95)
						sent += 1
			var walking := {}
			for p in people:
				walking[p] = p.seeking
			crowd.step(1.0 / 60.0)
			for p in people.duplicate():
				if p.seeking:
					p.waited += 1.0 / 60.0
					longest = maxf(longest, p.waited)
				elif walking[p]:
					got += 1
					p.waited = 0.0
				if p.gone:
					crowd.remove(p)
					people.erase(p)
			most = maxi(most, people.size())
			if tick % 3 == 0:
				var all: Array = people
				for i in all.size():
					if all[i].hidden:
						continue
					var at := Vector2(all[i].pos.x, all[i].pos.z)
					if all[i].seeking:
						furniture = minf(furniture, _from_furniture(at))
					for k in range(i + 1, all.size()):
						if not all[k].hidden:
							closest = minf(closest, at.distance_to(Vector2(all[k].pos.x, all[k].pos.z)))
		_ok(closest >= APART and furniture >= CLEAR, "size %d, ten minutes, up to %d people: closest %.3f m, furniture %.3f m" % [level, most, closest, furniture])
		_ok(crowd.forced == 0 and longest < 40.0, "size %d: %d walks finished, longest %.1f s, %d pushed through; slowest search %.1f ms" % [level, got, longest, crowd.forced, crowd.slowest])
