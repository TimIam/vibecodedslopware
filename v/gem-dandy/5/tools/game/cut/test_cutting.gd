extends SceneTree
## Cuts stones with no picture:  node gem-dandy/tools/godot.mjs script res://cut/test_cutting.gd
## Every cut, well and badly, through the same press / release / advance the buttons use. Never touches
## the real save.

const Business = preload("res://data/business.gd")
const Geo = preload("res://cut/geo.gd")
const Dome = preload("res://cut/dome.gd")

const STEP := 0.004

var game: Node
var desk: Control
var results: Array = []
var cancels := 0
var _passed := 0
var _failed := 0

func _initialize() -> void:
	_run()

func _check(what: String, ok: bool, detail := "") -> void:
	if ok:
		_passed += 1
		print("  pass  ", what)
	else:
		_failed += 1
		print("  FAIL  ", what, "  ", detail)

func _frames(n: int) -> void:
	for i in n:
		await process_frame

func _run() -> void:
	await process_frame
	game = root.get_node("Game")
	game.save_enabled = false
	game.sound = false
	root.size = Vector2i(1280, 720)
	desk = load("res://cut/cutting.gd").new()
	root.add_child(desk)
	desk.size = Vector2(1280, 720)
	desk.finished.connect(func(r): results.append(r))
	desk.cancelled.connect(func(): cancels += 1)
	await _frames(2)
	_check("starts closed", not desk.is_open())

	_every_cut()
	_between()
	_control()
	_lessons()
	_leaving()
	_stopping()
	_flaws()
	_on_the_wheel()
	await _layouts()
	await _pictures()
	_speed()

	print("cutting: %d passed, %d failed" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)

func _order(cut: String, practice := false) -> Dictionary:
	var tools := ["desk"]
	if Business.CUTS[cut].tool != "desk":
		tools.append("dops")
	if Business.CUTS[cut].tool == "polisher":
		tools.append("polisher")
	return {"species": "ruby", "cut": cut, "practice": practice, "tools": tools}

## Plays to the reveal. aim_off and depth_off: how far from the middle of the green to tap and let go,
## in halves of its width (0 perfect, 1 its edge). Returns the seconds of game time it took.
func _play(aim_off: float, depth_off: float) -> float:
	var time := 0.0
	var guard := 0
	while desk.phase != "reveal" and guard < 200000:
		guard += 1
		if desk.phase == "aim":
			var half: float = desk.zone * 0.5
			var want: float = clampf(desk.aim_target + aim_off * half, 0.0, 1.0)
			if absf(desk.needle - want) < 0.008:
				desk.press()
				desk.release()
				continue
		elif desk.phase == "grind":
			var half: float = desk.zone * 0.5
			# Never shallower than a false start, which would only pause the wheel.
			var want: float = clampf(desk.depth_target + depth_off * half, 0.32, 0.999)
			desk.press()
			while desk.phase == "grind" and desk.depth < want:
				desk.advance(STEP)
				time += STEP
				guard += 1
			desk.release()
			continue
		desk.advance(STEP)
		time += STEP
	return time

func _collect() -> Dictionary:
	results.clear()
	desk.press()
	desk.release()
	desk.advance(1.0)
	desk.press()
	desk.release()
	return results[0] if results.size() == 1 else {}

func _rough_left() -> int:
	return desk.stone.filter(func(f): return f.tag == 0).size()

func _every_cut() -> void:
	var last_time := 0.0
	for cut in Business.CUT_ORDER:
		print(cut)
		desk.rng.seed = 41
		desk.open(_order(cut))
		var lump: int = desk.stone.size()
		_check("opens on a rough lump", desk.is_open() and desk.phase == "aim" and _rough_left() == lump and lump > 12,
			str(desk.state()))
		_check("has its number of facets", desk.facets == Business.CUTS[cut].facets)
		var time := _play(0.0, 0.0)
		# A person also needs a moment before each of the two presses of a facet.
		var about: float = time + desk.facets * 0.7
		print("        a careful player takes about %d seconds" % int(about))
		_check("takes 18 to 50 seconds", about > 18.0 and about < 50.0, str(about))
		_check("takes no less time than the cut before", about >= last_time - 4.0, "%f %f" % [about, last_time])
		last_time = about
		_check("perfect timing is superb", desk.score() > 0.97 and desk.facet_scores.size() == desk.facets, str(desk.score()))
		_check("the lump became the jewel: no rough skin left", _rough_left() == 0, str(_rough_left()))
		var jewel: Array = [{"p": Dome.finished_points()}] if cut == "cabochon" else Geo.build(Geo.planes_for(cut))
		var off := 0.0
		for n in [Vector3.UP, Vector3.DOWN, Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK,
				Vector3(1, 1, 1).normalized(), Vector3(-1, 0.5, 0.7).normalized()]:
			off = maxf(off, absf(Geo.reach(desk.stone, n) - Geo.reach(jewel, n)))
		_check("and it is exactly the chosen shape", off < 0.01, str(off))
		var r := _collect()
		_check("Done hands the stone over", not desk.is_open() and r.get("quality") == "superb" and r.get("cut") == cut
			and r.get("species") == "ruby" and r.get("practice") == false, str(r))

		desk.rng.seed = 42
		desk.open(_order(cut))
		# Far from the green both ways: crooked and shallow.
		var bad := 0
		while desk.phase != "reveal" and bad < 200000:
			bad += 1
			if desk.phase == "aim" and absf(desk.needle - desk.aim_target) > 0.42:
				desk.press()
				desk.release()
			elif desk.phase == "grind":
				desk.press()
				while desk.depth < 0.33:
					desk.advance(STEP)
				desk.release()
			else:
				desk.advance(STEP)
		_check("bad timing is chipped", desk.phase == "reveal" and desk.score() < 0.2, str(desk.score()))
		_check("a botched stone keeps some rough", _rough_left() > 0)
		_check("chipped is what comes out", _collect().get("quality") == "chipped")

func _between() -> void:
	print("in between")
	desk.open(_order("step"))
	_play(0.85, 0.85)
	var edge: float = desk.score()
	desk.collect()
	_check("just inside the green is at least fine", edge >= 0.68 and edge < 0.9, str(edge))
	desk.open(_order("step"))
	_play(1.5, 1.5)
	var out: float = desk.score()
	desk.collect()
	_check("just outside the green is worth less", out < edge - 0.15, "%f %f" % [out, edge])
	desk.open(_order("brilliant"))
	_play(0.0, 5.0)
	_check("grinding right through costs the depth", desk.score() < 0.55, str(desk.score()))
	desk.cancel()
	var plain: float = Business.CUTS.cabochon.zone
	desk.open({"species": "ruby", "cut": "cabochon", "practice": false, "tools": ["desk", "dops", "polisher"]})
	_check("better tools widen the green", desk.zone > plain)
	desk.cancel()

func _control() -> void:
	print("the control")
	desk.open(_order("cabochon"))
	desk.press("button")
	_check("one tap lines the stone up", desk.phase == "grind" and not desk.grinding)
	desk.advance(1.0)
	_check("the wheel waits for a second press", desk.depth == 0.0)
	desk.release("button")
	desk.press("key")
	desk.advance(0.1)
	desk.release("picture")
	_check("only what pressed it lets go", desk.grinding)
	desk.release("key")
	_check("a short tap only pauses", desk.phase == "grind" and not desk.grinding and desk.facet_scores.is_empty())
	var before: float = desk.depth
	desk.press()
	desk.advance(0.2)
	_check("and grinding carries on", desk.depth > before)
	while desk.grinding:
		desk.advance(0.05)
	_check("holding too long ends the facet by itself", desk.phase == "turn" and desk.facet_scores.size() == 1)
	desk.release()
	desk.cancel()

func _lessons() -> void:
	print("lessons")
	desk.open(_order("oval", true))
	_check("a lesson is on glass", desk.practice and desk.stone_colour() == desk.GLASS)
	_play(0.0, 0.0)
	var r := _collect()
	_check("a good lesson passes", r.get("practice") == true and r.get("score", 0.0) >= Business.LESSON_PASS, str(r))
	desk.open(_order("oval", true))
	_play(4.0, -3.0)
	r = _collect()
	_check("a poor lesson does not", r.get("practice") == true and r.get("score", 1.0) < Business.LESSON_PASS, str(r))

func _leaving() -> void:
	print("leaving")
	results.clear()
	cancels = 0
	desk.open(_order("cushion"))
	desk.press()
	desk.release()
	desk.press()
	desk.advance(0.3)
	desk.cancel()
	_check("cancel closes and says so", not desk.is_open() and cancels == 1 and results.is_empty())
	desk.cancel()
	desk.press()
	desk.release()
	desk.advance(1.0)
	_check("a closed desk does nothing", cancels == 1 and results.is_empty())
	desk.open(_order("cushion"))
	_check("the next stone starts clean", desk.facet == 0 and desk.facet_scores.is_empty() and not desk.grinding
		and desk.phase == "aim")
	desk.auto_finish(0.7)
	_check("auto_finish finishes with that score", not desk.is_open() and results.size() == 1
		and results[0].quality == "fine" and is_equal_approx(results[0].score, 0.7))

## Back on a real stone that has been ground asks first, and stopping spoils it.
func _stopping() -> void:
	print("stopping")
	results.clear()
	cancels = 0
	desk.open(_order("step"))
	desk.back()
	_check("Back on an untouched stone just leaves", cancels == 1 and not desk.is_open() and results.is_empty())
	desk.open(_order("step"))
	desk.press()
	desk.release()
	desk.press()
	desk.advance(0.1)
	desk.release()
	desk.back()
	_check("so does Back after a touch of the wheel", cancels == 2 and results.is_empty())
	desk.open(_order("step"))
	_one_facet()
	desk.back()
	_check("after a facet it asks", desk.is_open() and desk.asking and cancels == 2 and results.is_empty())
	var needle: float = desk.needle
	desk.advance(1.0)
	desk.press()
	desk.release()
	_check("and the desk waits for the answer", desk.needle == needle and desk.phase == "aim")
	desk.answer_stop(false)
	desk.advance(0.2)
	_check("keep cutting carries on", not desk.asking and desk.needle != needle and desk.facet_scores.size() == 1)
	desk.back()
	desk.answer_stop(true)
	_check("stopping hands over a chipped stone", not desk.is_open() and results.size() == 1
		and results[0].quality == "chipped" and cancels == 2, str(results))
	results.clear()
	desk.open(_order("step", true))
	_one_facet()
	desk.back()
	_check("a lesson can always be left", cancels == 3 and not desk.is_open() and results.is_empty())

func _one_facet() -> void:
	var guard := 0
	while desk.facet == 0 and guard < 20000:
		guard += 1
		if desk.phase == "aim" and absf(desk.needle - desk.aim_target) < 0.02:
			desk.press()
			desk.release()
		elif desk.phase == "grind":
			desk.press()
			while desk.phase == "grind" and desk.depth < desk.depth_target:
				desk.advance(STEP)
			desk.release()
		else:
			desk.advance(STEP)

## A poor stone must look different from a superb one.
func _flaws() -> void:
	print("flaws")
	for cut in Business.CUT_ORDER:
		var shapes := []
		for off in [0.0, 5.0]:
			desk.rng.seed = 9
			desk.open(_order(cut))
			_play(off, -off)
			var far := PackedFloat32Array()
			for i in 14:
				var y := 1.0 - 2.0 * (i + 0.5) / 14.0
				far.append(Geo.reach(desk.stone, Vector3(cos(i * 2.4) * sqrt(1.0 - y * y), y, sin(i * 2.4) * sqrt(1.0 - y * y))))
			shapes.append(far)
			desk.cancel()
		var differ := 0.0
		for i in 14:
			differ = maxf(differ, absf(shapes[0][i] - shapes[1][i]))
		_check("a poor %s is a different shape" % cut, differ > 0.08, str(differ))

## While a facet is ground, it is that part of the stone which is down on the lap.
func _on_the_wheel() -> void:
	print("on the wheel")
	desk.size = Vector2(430, 850)
	for cut in Business.CUT_ORDER:
		desk.rng.seed = 5
		desk.open(_order(cut))
		var worst := 0.0
		var apart := 0.0
		var steps := 0
		while desk.phase != "reveal" and steps < 100000:
			steps += 1
			if desk.phase == "aim" and absf(desk.needle - desk.aim_target) < 0.008:
				desk.press()
				desk.release()
				for i in 60:
					desk.advance(0.01)
			elif desk.phase == "grind":
				desk.press()
				while desk.phase == "grind" and desk.depth < desk.depth_target:
					desk.advance(STEP)
				var view := Basis(desk._bench._turn)
				var lowest := 1e9
				var face_low := 1e9
				var normals: Array = desk._groups[desk.facet].planes.map(func(pl): return pl.n)
				var dome_part: Array = desk.preview.map(func(f): return f.ring * 100 + f.around) if cut == "cabochon" else []
				for f in desk.stone:
					var mine: bool = normals.any(func(n): return f.n.dot(n) > 0.99) if cut != "cabochon" \
						else dome_part.has(f.ring * 100 + f.around)
					for p in f.p:
						var y: float = (view * (p - Vector3(0, desk.pivot_y, 0))).y
						lowest = minf(lowest, y)
						if mine:
							face_low = minf(face_low, y)
				worst = maxf(worst, face_low - lowest)
				# And on the screen the lowest point is down on the lap, give or take the press.
				var wheel: Dictionary = desk._bench._wheel()
				apart = maxf(apart, absf(desk._bench._contact.y - (wheel.c.y + wheel.ry * 0.12 + 3.0)))
				desk.release()
			else:
				desk.advance(STEP * 3)
		_check("%s: the face being cut is the part on the wheel, every step" % cut,
			desk.phase == "reveal" and worst < 0.35 and apart < 6.0, "below the face %f, off the lap %f" % [worst, apart])
		desk.cancel()

## Every visible part must lie inside the desk, and buttons must be big enough and apart.
func _inside(what: String) -> void:
	var out := []
	var room := Rect2(Vector2.ZERO, desk.size).grow(0.5)
	var parts: Array = []
	for c in desk.get_children():
		if c is Control and c.visible:
			parts.append(c)
			var r := Rect2(c.position, c.size)
			if not room.encloses(r) or r.size.x < 20 or r.size.y < 20:
				out.append("%s %s" % [c.get_class(), r])
			if c is Button and (c.size.y < 46 or c.size.x < 46):
				out.append("small button %s" % c.size)
	for i in parts.size():
		for j in range(i + 1, parts.size()):
			var a := Rect2(parts[i].position, parts[i].size)
			var b := Rect2(parts[j].position, parts[j].size)
			if a.intersects(b.grow(-2.0)):
				out.append("overlap %s %s" % [a, b])
	_check(what, out.is_empty(), str(out))

func _layouts() -> void:
	print("layouts")
	# Phone upright, desktop, desktop with the handbook open, a narrow window, phone sideways.
	for s in [Vector2(430, 850), Vector2(1280, 720), Vector2(807, 720), Vector2(420, 720), Vector2(760, 440), Vector2(430, 700)]:
		desk.size = s
		desk.open({"species": "sapphire", "cut": "brilliant", "practice": false, "tools": ["desk", "dops", "polisher"],
			"title": "A round brilliant sapphire for Mrs. Pennywhistle"})
		await _frames(3)
		_check("%dx%d keeps its size" % [s.x, s.y], desk.size.is_equal_approx(s), str(desk.size))
		_inside("%dx%d while cutting" % [s.x, s.y])
		desk.press()
		desk.release()
		desk.press()
		desk.advance(0.5)
		await _frames(2)
		desk.release()
		_play(0.0, 0.0)
		await _frames(3)
		_inside("%dx%d at the reveal" % [s.x, s.y])
		desk.cancel()
		desk.open(_order("cushion"))
		_one_facet()
		desk.back()
		await _frames(2)
		var box: Control = desk._ask_panel
		var fits := Rect2(Vector2.ZERO, desk.size).encloses(Rect2(box.position, box.size))
		for b in [desk._keep, desk._stop]:
			fits = fits and b.size.y >= 46 and b.size.x >= 100 and Rect2(Vector2.ZERO, box.size).encloses(Rect2(b.position, b.size))
		_check("%dx%d the question fits" % [s.x, s.y], desk.asking and fits)
		desk.cancel()

## Runs the drawing code for every cut and moment (a mistake there prints a script error).
func _pictures() -> void:
	print("pictures")
	desk.size = Vector2(430, 850)
	var drawn := [0]
	desk._bench.draw.connect(func(): drawn[0] += 1)
	for cut in Business.CUT_ORDER:
		for species in ["diamond", "emerald"]:
			var order := _order(cut, species == "emerald" and cut == "oval")
			order.species = species
			desk.open(order)
			await _frames(2)
			desk.press()
			desk.release()
			desk.press()
			desk.advance(0.4)
			await _frames(2)
			desk.release()
			await _frames(2)
			_play(1.2, 1.2)
			await _frames(2)
			desk.cancel()
	_check("the picture draws", drawn[0] > 40, str(drawn[0]))

## The heavy work: opening a stone and one frame of grinding, on this computer.
func _speed() -> void:
	print("speed")
	for cut in ["cabochon", "brilliant"]:
		var t := Time.get_ticks_usec()
		desk.open(_order(cut))
		var opened := (Time.get_ticks_usec() - t) / 1000.0
		desk.press()
		desk.release()
		desk.press()
		t = Time.get_ticks_usec()
		for i in 100:
			desk.advance(0.004)
		var frame := (Time.get_ticks_usec() - t) / 100000.0
		print("        %s: opens in %.1f ms, a grinding frame takes %.2f ms" % [cut, opened, frame])
		_check("%s is light enough" % cut, opened < 150.0 and frame < 6.0)
		desk.release()
		desk.cancel()
