extends SceneTree
## Headless test of the till's boxes and scanner:
##   node bling-of-the-damned/tools/godot.mjs script res://checkout/test_checkout.gd
## Boxes appear; a drag across the scanner beeps; going round the back or swiping too fast does not;
## a flick coasts over; boxes bump; a tap and space send one across; end() clears; and everything is
## inside the free part of the screen on a desktop and on an upright phone.

var shop: Node3D
var till: Node3D
var _fails := 0
var _scans: Array = []
var _clicks: Array = []

const SIZES := [[Vector2(1280, 720), 0.30], [Vector2(430, 850), 0.36], [Vector2(760, 720), 0.30]]

## How many of the telling points of one waiting box (its jewel, price and front corners) are
## covered on screen by the outline of the other.
func _hidden_points() -> int:
	var L = till.Look
	var covered := 0
	for i in 2:
		var near: Node3D = till._boxes[i].root
		var outline := PackedVector2Array()
		for x in [-0.5, 0.5]:
			for corner in [Vector3(x * L.WIDE, 0, L.DEEP * 0.5), Vector3(x * L.WIDE, L.HIGH, L.DEEP * 0.5),
					Vector3(x * L.WIDE, 0, -L.DEEP * 0.5), Vector3(x * L.WIDE, L.HIGH + L.DEEP, -L.DEEP * 0.55)]:
				outline.append(shop.camera.project(near.transform * corner))
		outline = Geometry2D.convex_hull(outline)
		var other: Node3D = till._boxes[1 - i].root
		# Only the box nearer the cashier can be in the way.
		if other.position.z > near.position.z:
			continue
		for p in [Vector3(0, L.HIGH + 0.04, 0), Vector3(0, 0.019, L.DEEP * 0.5), Vector3(-0.04, 0.019, L.DEEP * 0.5),
				Vector3(0.04, 0.019, L.DEEP * 0.5), Vector3(-L.WIDE * 0.5, L.HIGH, L.DEEP * 0.5), Vector3(L.WIDE * 0.5, L.HIGH, L.DEEP * 0.5)]:
			if Geometry2D.is_point_in_polygon(shop.camera.project(other.transform * p), outline):
				covered += 1
	return covered

func _initialize() -> void:
	_run()

func _ok(good: bool, what: String, detail := "") -> void:
	if not good:
		_fails += 1
	print(("  ok    " if good else "  FAIL  ") + what + ("" if good or detail == "" else ": " + detail))

func _items(n: int) -> Array:
	var all := [
		{"name": "Dewdrop garnet ring", "price": 7500}, {"name": "Rosie sapphire necklace", "price": 9475},
		{"name": "Starry amber earrings", "price": 4500}, {"name": "Honey opal tiara", "price": 13999},
		{"name": "Velvet garnet bracelet", "price": 7000}, {"name": "Jolly amber ring", "price": 6000}]
	return all.slice(0, n)

## Runs the till on for a while, in frames of a sixtieth.
func _wait(seconds: float) -> void:
	for i in int(seconds * 60.0):
		till.step(1.0 / 60.0)

## The screen point over a place on the counter.
func _at(x: float, z: float) -> Vector2:
	return shop.camera.project(Vector3(x, till.TOP + till.Look.HIGH, z))

## Drags the box under the finger through these counter places, `speed` in metres a second.
func _drag(i: int, path: Array, speed: float, let_go := true) -> bool:
	var from: Vector2 = till._boxes[i].pos
	if not till.press(_at(from.x, from.y)):
		return false
	var here := from
	for to: Vector2 in path:
		var steps := maxi(1, int(ceil(here.distance_to(to) / speed * 60.0)))
		for s in steps:
			till.drag(_at(here.lerp(to, (s + 1.0) / steps).x, here.lerp(to, (s + 1.0) / steps).y))
			till.step(1.0 / 60.0)
		here = to
	_wait(0.15)
	if let_go:
		till.release()
	return true

func _view(size: Vector2) -> void:
	shop.set_screen_area(Rect2(Vector2.ZERO, size), size)
	shop.set_view("register", true)
	shop.camera.finish()

func _sale(n: int) -> void:
	_scans.clear()
	till.begin(_items(n))
	_wait(1.5)

func _run() -> void:
	await process_frame
	var Shop = load("res://shop/shop.gd")
	var Checkout = load("res://checkout/checkout.gd")
	shop = Shop.new()
	root.add_child(shop)
	till = Checkout.new()
	shop.add_child(till)
	till.set_process(false)     # this test moves time on itself
	till.scanned.connect(func(i): _scans.append(i))
	shop.register_clicked.connect(func(): _clicks.append("register"))
	shop.item_clicked.connect(func(id): _clicks.append(id))
	await process_frame
	_view(Vector2(1280, 720))

	print("boxes")
	_ok(not till.is_active() and till.box_count() == 0, "none before a sale")
	_ok(till.scanner_screen_position().x > 0.0 and not till._scanner.root.visible, "the scanner has its place, but is put away")
	_ok(till.scan_next(true) == -1, "nothing to scan yet")
	_sale(2)
	_ok(till.is_active() and till.box_count() == 2, "a box for each piece")
	_ok(till.box_state(0) == "wait" and till.box_state(1) == "wait", "they drop in and settle")
	_ok(till.box_at(till.box_screen_position(0)) == 0 and till.box_at(till.box_screen_position(1)) == 1, "each can be picked")
	_ok(_scans.is_empty(), "nothing has beeped by itself")

	print("sliding")
	_ok(_drag(0, [Vector2(0.3, 0.06), Vector2(0.48, 0.06)], 0.8), "a box can be taken hold of")
	_ok(_scans == [0], "sliding it across the scanner beeps once")
	_wait(1.2)
	_ok(till.box_state(0) == "gone", "it goes into the bag")
	_ok(till.box_screen_position(0) == till.OFF, "and has no place on screen")

	_sale(1)
	_drag(0, [Vector2(0.3, -0.12), Vector2(0.45, -0.12)], 0.6)
	_ok(_scans.is_empty(), "going round the back does not beep")
	_wait(2.0)
	_ok(till._boxes[0].pos.distance_to(till._boxes[0].home) < 0.03, "left past the scanner, it hops back")

	_sale(1)
	_drag(0, [Vector2(0.27, 0.06)], 0.6)
	_wait(0.5)
	_ok(_scans.is_empty() and till.box_state(0) == "wait", "stopping short does not beep")

	_sale(1)
	till.press(till.box_screen_position(0))
	till.drag(_at(0.5, 0.06))
	_wait(0.1)
	_ok(_scans.is_empty(), "swiping far too fast does not beep")
	_ok(till._boxes[0].pos.x < till.SCANNER_AT.x, "it bounces back")
	till.drag(_at(0.52, 0.06))
	_wait(0.2)
	till.release()
	_ok(_scans.is_empty(), "and lets go of the finger")
	_wait(2.0)
	_drag(0, [Vector2(0.3, 0.06), Vector2(0.48, 0.06)], 0.7)
	_ok(_scans == [0], "slower, it beeps: no penalty")

	_sale(1)
	_drag(0, [Vector2(0.3, 0.06)], 0.8, false)
	till.drag(_at(0.34, 0.06))
	till.step(1.0 / 60.0)
	till.release()
	_wait(1.5)
	_ok(_scans == [0], "a flick coasts across by itself")

	print("letting go")
	_sale(1)
	# The box's right side a third of the way over the plate, its middle well short of the line.
	var third: float = till.SCANNER_AT.x - till.PLATE.x * 0.5 + till.PLATE.x / 3.0 - till.Look.WIDE * 0.5
	_drag(0, [Vector2(third, 0.06)], 0.5)
	_wait(0.3)
	_ok(_scans == [0], "let go a third of the way over the scanner, it scans", str(till._boxes[0].pos))
	for off in [Vector2(0.0, -0.4), Vector2(-0.4, -0.1), Vector2(-0.4, 0.4), Vector2(0.6, -0.4), Vector2(0.14, 0.5)]:
		_sale(1)
		_drag(0, [off], 0.7)
		_wait(2.5)
		_ok(till.box_state(0) == "wait" and till._boxes[0].pos.distance_to(till._boxes[0].home) < 0.03 and _scans.is_empty()
			and absf(till._boxes[0].lift) < 0.001, "dragged off toward %s, it comes home" % off, str(till._boxes[0].pos))

	print("bumping")
	_sale(2)
	var other: Vector2 = till._boxes[1].pos
	_drag(0, [till._boxes[1].pos + Vector2(0.0, -0.02)], 0.6)
	_wait(0.5)
	_ok(till._boxes[1].pos.distance_to(other) > 0.04, "one box shoves another", str(till._boxes[1].pos - other))
	_ok((till._boxes[0].pos as Vector2).distance_to(till._boxes[1].pos) >= till.RADIUS * 2.0 - 0.005, "and they do not overlap")
	var inside := true
	for box in till._boxes:
		inside = inside and till.AREA.grow(0.001).has_point(box.pos)
	_ok(inside, "both stay on the counter")

	print("tap, keys and dev skipping")
	_sale(3)
	var point: Vector2 = till.box_screen_position(1)
	till.press(point)
	till.release()
	_ok(till.box_state(1) == "auto" and _scans.is_empty(), "a tap sends that box off")
	_wait(1.5)
	_ok(_scans == [1] and till.box_state(1) == "gone", "it beeps on the way and is bagged")
	_ok(till.scan_next() == 0, "scan_next takes the next one")
	_ok(till.scan_next() == 2, "and while it travels, the one after")
	_ok(till.scan_next() == -1, "then there are none left to send")
	_wait(1.5)
	_ok(_scans == [1, 0, 2] and not till.is_active(), "all three beeped, in the order sent", str(_scans))
	_sale(2)
	_ok(till.scan_next(true) == 0 and _scans == [0], "scan_next(true) beeps at once")
	_ok(till.scan_next(true) == 1 and _scans == [0, 1] and not till.is_active(), "and again")

	_sale(4)
	_ok(till.box_state(2) == "queued" and till.box_state(3) == "queued", "a big sale queues: two on the counter at once")
	_drag(0, [Vector2(0.3, 0.06), Vector2(0.48, 0.06)], 0.8)
	_wait(1.5)
	_ok(till.box_state(2) == "wait" and till.box_state(3) == "queued", "the next drops into the free place")
	for i in 3:
		till.scan_next()
	_wait(3.0)
	_ok(_scans == [0, 1, 2, 3], "and all of them get through", str(_scans))

	print("real input")
	_sale(2)
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	press.position = till.box_screen_position(0)
	var release: InputEventMouseButton = press.duplicate()
	release.pressed = false
	_clicks.clear()
	root.push_input(press, true)
	_ok(till._grab == 0, "a mouse press grabs a box")
	root.push_input(release, true)
	_ok(till.box_state(0) == "auto", "a click sends it")
	_ok(_clicks.is_empty(), "the shop does not also get the click", str(_clicks))
	var key := InputEventKey.new()
	key.keycode = KEY_SPACE
	key.pressed = true
	root.push_input(key, true)
	_ok(till.box_state(1) == "auto", "space sends the next")
	_wait(1.5)
	_ok(_scans == [0, 1], "both beeped", str(_scans))

	print("clearing")
	till.end()
	_wait(2.0)
	await process_frame
	_ok(till.box_count() == 0 and not till.is_active(), "end() takes the boxes away")
	_ok(till._old_bags.is_empty() and till._leaving.is_empty() and till._bag == null, "and the bag")
	_ok(not till._scanner.root.visible, "the scanner is put away again")
	_sale(2)
	till.press(till.box_screen_position(0))
	till.end()
	_ok(till.box_count() == 0 and not till.is_active(), "even in the middle of a drag")
	till.release()

	print("the fetched pieces")
	shop.set_stock([{"id": "a", "kind": "ring", "species": "ruby", "name": "Jolly garnet ring", "price": 6000}])
	shop.take_item("a")
	_sale(1)
	_ok(shop.goods.items.a.node.scale.x < 0.01, "the loose piece is tucked away while it is boxed")
	till.end()
	_ok(shop.goods.items.a.node.scale.x > 0.5, "and put back if the sale is called off")
	shop.set_stock([])

	for entry in SIZES:
		var size: Vector2 = entry[0]
		var band: float = entry[1]
		print("in view at %d x %d" % [size.x, size.y])
		_view(size)
		var free := Rect2(8.0, 70.0, size.x - 16.0, size.y - 70.0 - size.y * band)
		for n in [1, 2, 4, 6]:
			_sale(n)
			var seen := Rect2()
			var first := true
			var smallest := 1e9
			var out := mini(n, till.SLOTS.size())
			for i in out:
				var box: Dictionary = till._boxes[i]
				for x in [-0.5, 0.5]:
					# The front bottom edge and the top of the standing lid.
					for corner in [Vector3(x * till.Look.WIDE, 0.0, till.Look.DEEP * 0.5),
							Vector3(x * till.Look.WIDE, 0.14, -till.Look.DEEP * 0.5 - 0.02)]:
						var p: Vector2 = shop.camera.project(box.root.transform * corner)
						if first:
							seen = Rect2(p, Vector2.ZERO)
							first = false
						seen = seen.expand(p)
				smallest = minf(smallest, shop.camera.pixels(box.root.position, till.Look.WIDE))
			for x in [-0.5, 0.5]:
				for z in [-0.5, 0.5]:
					seen = seen.expand(shop.camera.project(Vector3(till.SCANNER_AT.x + x * till.PLATE.x, till.TOP,
						till.SCANNER_AT.y + z * till.PLATE.y)))
			_ok(free.encloses(seen), "%d boxes and the scanner are in the free area (boxes %d px wide)" % [n, smallest],
				"%s is not inside %s" % [seen, free])
			_ok(smallest >= 44.0, "big enough for a thumb")
			var picked := true
			for i in out:
				picked = picked and till.box_at(till.box_screen_position(i)) == i
			_ok(picked, "and each of the %d on the counter can be picked" % out)
			if out == 2:
				_ok(_hidden_points() == 0, "and neither box is behind the other", "%d points covered" % _hidden_points())
		till.end()

	print("%d failed" % _fails)
	quit(1 if _fails > 0 else 0)
