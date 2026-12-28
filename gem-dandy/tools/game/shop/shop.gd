extends Node3D
## The 3D shop: room, counters, register, cashier, customers. The API is in CONTRACT.md.
## Parts: room.gd (what stands still), goods.gd (jewelry, stone, money), stations.gd (the cutting
## desk and where staff work), person.gd and doll.gd (the wobbly people), pose.gd, camera.gd,
## assets.gd.

signal customer_arrived(id: int)
signal customer_left(id: int)
signal item_clicked(item_id: String)
signal register_clicked
signal stone_clicked
signal desk_clicked            # the cutting desk
signal staff_clicked(role: String)

const Assets = preload("res://shop/assets.gd")
const Pose = preload("res://shop/pose.gd")
const Person = preload("res://shop/person.gd")
const Room = preload("res://shop/room.gd")
const Goods = preload("res://shop/goods.gd")
const Stations = preload("res://shop/stations.gd")
const Crowd = preload("res://shop/crowd.gd")
const Business = preload("res://data/business.gd")
const ShopCamera = preload("res://shop/camera.gd")

const CUSTOMER_Z := -0.55
const CUSTOMER_X := [-0.08, -0.72, -1.36, 0.5]
const SPARE_X := [1.1, 1.68, 2.26]     # more places at the counter when those are full
# (None further left than -1.36: the appraiser's bench would leave no way past whoever stands there.)
const CASHIER_AT := Vector3(1.08, 0.0, 0.5)
const CASHIER_YAW := PI + 0.26          # facing the customers, turned a little to the register
const DOOR_OUTSIDE := Vector3(-0.95, 0.0, -3.0)
const DOOR_INSIDE := Vector3(-0.95, 0.0, -1.95)
## Where the middle of someone walking may be: the customers' side of the counter, and the doorway.
const WALK_FLOOR := Rect2(-3.0, -2.4, 6.0, 1.99)
const WALK_DOOR := Rect2(-1.08, -3.1, 0.26, 0.82)
const TOP_BAND := 70.0
const ROLES := ["cashier", "appraiser", "cutter"]
## What "work" looks like in each job.
const WORK := {"cashier": "tap", "appraiser": "inspect", "cutter": "grind"}
## Which way each stands when idle, and while working.
const STAFF_YAW := {"cashier": PI + 0.3, "appraiser": 0.0, "cutter": 0.0}
const CASHIER_WORK_YAW := PI + 0.85     # turned to the till

var room: Node3D
var goods: Node3D
var camera: Camera3D
var cashier: Node3D
var stations: Node3D
var crowd := Crowd.new()     # who is where on the floor, and the ways they walk

var _staff := {}             # role -> person
var _upgrades: Array = []
var _people := {}            # id -> person
var _next_id := 1
var _view := "counter"
var _area := Rect2()
var _screen := Vector2.ZERO
var _rig: Dictionary
var _door_open := 0.0
var _drawer_open := 0.0
var _drawer_goal := 0.0
var _press_at := Vector2(-1000, -1000)
var _built := false

func _ready() -> void:
	_build()

func _build() -> void:
	if _built:
		return
	_built = true
	_rig = Pose.rig()
	room = Room.new()
	room.name = "Room"
	add_child(room)
	room.build()
	goods = Goods.new()
	goods.name = "Goods"
	goods.slots = room.slots
	add_child(goods)
	stations = Stations.new()
	stations.name = "Stations"
	add_child(stations)
	stations.build()
	_furnish()
	camera = ShopCamera.new()
	camera.name = "ShopCamera"
	camera.near = 0.1
	camera.far = 40.0
	add_child(camera)
	camera.current = true
	cashier = _new_person({
		"name": "you", "skin": Color("#e9b08a"), "hair": "hair_bun", "hair_color": Color("#4a2a3f"),
		"shirt": Color("#fff6ea"), "pants": Color("#3b4a7a"), "extras": ["apron", "bowtie"],
	}, CASHIER_AT, CASHIER_YAW)
	cashier.name = "Cashier"
	if _screen == Vector2.ZERO:
		var size := get_viewport().get_visible_rect().size
		_screen = size
		_area = Rect2(Vector2.ZERO, size)
	_frame(true)

func _exit_tree() -> void:
	Assets.unload()

func _new_person(look: Dictionary, at: Vector3, facing: float) -> Node3D:
	var person := Person.new()
	add_child(person)
	person.setup(_rig, look, at, facing)
	return person

# ---------------- camera ----------------

func set_screen_area(area: Rect2, screen: Vector2) -> void:
	_build()
	_area = area
	_screen = screen
	_frame(true)

func set_view(view: String, instant := false) -> void:
	_build()
	_view = view
	_show_hide()
	_frame(instant)

func _show_hide() -> void:
	# Looking closely at the register, you are the cashier.
	cashier.visible = _view != "register"
	for role in _staff:
		# Seen from the door, whatever stands on the shop floor would be in the way.
		var shown: bool = _view != "door"
		if role == "cashier":
			shown = _view != "register" and _view != "case"
		_staff[role].visible = shown
	stations.desk.visible = stations.owned and _view != "door"
	stations.bench.visible = _staff.has("appraiser") and _view != "door"

func _portrait() -> bool:
	return _screen.y > _screen.x

func _frame(instant: bool) -> void:
	if camera == null or _screen.x < 1.0 or _screen.y < 1.0:
		return
	camera.screen = _screen
	var tall := _portrait()
	_place_stations()
	goods.set_tall(tall)
	var bottom := _area.size.y * (0.36 if tall else 0.30)
	var rect := Rect2(_area.position.x + 8.0, _area.position.y + TOP_BAND, maxf(60.0, _area.size.x - 16.0),
		maxf(60.0, _area.size.y - TOP_BAND - bottom))
	var lens := 42.0 if tall else 36.0
	var pitch := 0.36
	var turn := 0.0
	var points: Array = []
	match _view:
		"door":
			turn = PI - 0.12
			pitch = 0.3
			points = [Vector3(1.32, 1.12, 0.5), Vector3(0.84, 1.12, 0.5), Vector3(-0.35, 0.5, 0.1), Vector3(1.3, 0.4, 0.0),
				Vector3(0.74, 0.85, 0.0), Vector3(-0.1, 1.12, -0.55), Vector3(0.1, 0.3, 0.2)]
		"register":
			pitch = 0.82
			points = [Vector3(0.52, 0.48, 0.2), Vector3(0.96, 0.48, 0.2), Vector3(0.52, 0.8, -0.12), Vector3(0.96, 0.8, -0.12),
				Vector3(0.74, 0.5, 0.34), Vector3(0.74, 0.76, -0.22),
				# Where the pieces waiting to be rung up sit, beside the till.
				Vector3(0.08, 0.48, 0.14), Vector3(0.12, 0.68, 0.0)]
			if not tall:
				points.append_array([Vector3(0.0, 0.48, 0.1), Vector3(1.32, 0.5, 0.0)])
		"case":
			pitch = 0.92
			points = _stock_points()
		"cutting":
			pitch = 0.62
			var desk_at: Vector3 = stations.DESK_AT
			points = [desk_at + Vector3(-0.34, 0.2, 0.18), desk_at + Vector3(0.34, 0.2, 0.18),
				desk_at + Vector3(-0.3, 0.68, -0.15), desk_at + Vector3(0.3, 0.68, -0.15),
				stations.CUTTER_AT + Vector3(0, 0.98, 0)]
		"title":
			pitch = 0.3
			lens = 46.0
			rect = Rect2(_area.position, _area.size)
			var w := 1.5 if tall else 2.6
			points = [Vector3(-w, 0.0, -1.6), Vector3(w, 0.0, -1.6), Vector3(-w * 0.6, 2.0, -2.6), Vector3(w * 0.6, 2.0, -2.6),
				Vector3(1.1, 0.0, 0.6), Vector3(-w * 0.55, 0.0, 0.3)]
		_:
			# Lower than the other views, so the back wall and the shop sign are in the picture.
			pitch = 0.34 if tall else 0.27
			# A phone has height to spare: with rows of stock, look down more so each row shows.
			if tall and goods.items.size() > 4:
				pitch = 0.46
			points = [Vector3(0.28, 1.46, -2.45), Vector3(-0.34, 1.3, CUSTOMER_Z), Vector3(0.18, 1.3, CUSTOMER_Z), Vector3(-0.1, 0.25, 0.22),
				Vector3(1.3, 1.1, 0.5), Vector3(1.3, 0.46, 0.45), Vector3(0.74, 0.85, 0.0), Vector3(0.1, 0.48, 0.2)]
			if not tall:
				points.append_array([Vector3(-0.95, 0.3, 0.2), Vector3(1.45, 0.3, 0.2)])
				# A wider shop is seen a little wider.
				if room.expansion > 1:
					var reach := 1.9 if room.expansion == 2 else 2.15
					points.append_array([Vector3(-reach, 0.48, 0.0), Vector3(reach, 0.48, 0.0)])
			# Every piece for sale is in the picture, on any screen.
			points.append_array(_stock_points() if not goods.items.is_empty() else [])
			points.append_array(_station_points())
	# Whatever is being pointed out must be in the picture.
	for id in goods.items:
		if goods.items[id].lit:
			var at: Vector3 = goods.items[id].home
			points.append(Vector3(at.x, 0.05, 0.27))
			points.append(at + Vector3(-0.12, 0.0, 0.1))
			points.append(at + Vector3(0.12, 0.45, -0.05))
	camera.frame_points(points, pitch, turn, lens, rect, instant)

## What of the desk and the staff belongs in the counter view.
func _station_points() -> Array:
	var points := []
	if stations.owned:
		var desk_at: Vector3 = stations.DESK_AT
		points.append_array([desk_at + Vector3(-0.27, 0.36, 0.17), desk_at + Vector3(0.27, 0.36, 0.17)])
	if _staff.has("cutter"):
		points.append(stations.CUTTER_AT + Vector3(0, 0.98, 0))
	if _staff.has("cashier"):
		# Its inner half is enough on a phone: stepping further back would shrink everything.
		points.append(stations.CASHIER_AT + Vector3(0.13 if _portrait() else 0.2, 0.85, 0))
	if _staff.has("appraiser"):
		var at: Vector3 = stations.appraiser_at()
		points.append(at + Vector3(0.1 if at.x > 0.0 else -0.22, 0.9, 0))
		# The whole of the bench too, out to its far end.
		points.append(stations.bench_at + Vector3(0.27 if at.x > 0.0 else -0.27, stations.BENCH_TOP, 0.14))
	return points

## The appraiser's bench goes where this shape of screen can see it.
func _place_stations() -> void:
	var at: Vector3 = stations.BENCH_TALL if _portrait() else stations.BENCH_WIDE
	if stations.bench_at.is_equal_approx(at):
		return
	stations.set_bench(at)
	if _staff.has("appraiser"):
		var person: Node3D = _staff.appraiser
		person.pos = stations.appraiser_at()
		person.doll.snap(person._targets(0.0))
	_furnish()

## Tells the walkers what stands on the floor. Call after anything on it changes.
func _furnish() -> void:
	crowd.set_floor(WALK_FLOOR, WALK_DOOR, room.floor_blocks() + stations.floor_blocks(_staff.has("appraiser")))

func _stock_points() -> Array:
	var points := []
	for id in goods.items:
		var at: Vector3 = goods.items[id].home
		points.append(at + Vector3(-0.13, -0.04, 0.12))
		points.append(at + Vector3(0.13, 0.22, -0.1))
	if points.is_empty():
		points = [Vector3(-1.6, 0.25, 0.2), Vector3(0.5, 0.25, 0.2), Vector3(-1.6, 0.48, -0.2), Vector3(0.5, 0.48, -0.2)]
	return points

# ---------------- stock ----------------

func set_stock(items: Array) -> void:
	_build()
	goods.set_stock(items)
	_frame(false)

func highlight_items(ids: Array) -> void:
	_build()
	goods.highlight(ids)
	_frame(false)

func take_item(id: String) -> void:
	_build()
	if goods.take(id):
		cashier.do_emote("reach")

# ---------------- customers ----------------

func spawn_customer(look: Dictionary) -> int:
	_build()
	var id := _next_id
	_next_id += 1
	var spot := _free_spot()
	var person := _new_person(look, DOOR_OUTSIDE, 0.0)
	person.rest_yaw = 0.0
	person.look_point = CASHIER_AT + Vector3(0, 0.82, 0)
	# Out of sight until the way in is free.
	person.hidden = true
	person.visible = false
	_people[id] = person
	crowd.add(person)
	person.appeared.connect(func(): _play("bell"))
	person.arrived.connect(func(): customer_arrived.emit(id))
	person.gone.connect(func():
		_drop(id)
		customer_left.emit(id))
	crowd.send(person, spot, "enter", Person.WALK_SPEED)
	return id

## The first place along the counter that nobody is at or heading for.
func _free_spot() -> Vector3:
	var spot := Vector3.ZERO
	for x in CUSTOMER_X + SPARE_X:
		spot = Vector3(x, 0, CUSTOMER_Z)
		var free := _people.values().all(func(p):
			return p.mode == "leave" or Vector2(p.goal.x - spot.x, p.goal.z - spot.z).length() > 0.5)
		if free and crowd.route.open(Vector2(spot.x, spot.z)):
			break
	return spot

## Walks a customer to another spot on the floor (a line moving up, another counter). Emits
## customer_arrived again when there; waits first if someone is still standing on it.
func customer_walk_to(id: int, spot: Vector3) -> void:
	if _people.has(id) and _people[id].mode != "leave":
		crowd.send(_people[id], spot, "move", Person.WALK_SPEED)

func _drop(id: int) -> void:
	var person: Node3D = _people[id]
	_people.erase(id)
	crowd.remove(person)
	person.mode = "gone"
	person.queue_free()

func customer_emote(id: int, emote: String) -> void:
	if _people.has(id):
		_people[id].do_emote(emote)

func customer_talk(id: int, seconds: float) -> void:
	if _people.has(id):
		_people[id].say(seconds)

func customer_leave(id: int, happy: bool) -> void:
	if not _people.has(id):
		customer_left.emit.call_deferred(id)
		return
	var person: Node3D = _people[id]
	if person.mode == "leave":
		return
	if person.hidden:     # never got in
		_drop(id)
		customer_left.emit.call_deferred(id)
		return
	person.happy = happy
	person.look_point = null
	person.do_emote("happy" if happy else "sad")
	crowd.send(person, DOOR_OUTSIDE, "leave", Person.WALK_SPEED * (1.0 if happy else 0.7),
		0.0 if person.pos.z < DOOR_INSIDE.z else 0.75)

func clear_customers() -> void:
	for id in _people.keys():
		_drop(id)

func customer_screen_position(id: int) -> Vector2:
	if not _people.has(id) or camera == null:
		return Vector2(_area.position.x + _area.size.x * 0.5, _area.position.y + _area.size.y * 0.3)
	var at: Vector2 = camera.project(_people[id].doll.head_top())
	# Kept on screen, so a speech bubble has somewhere to hang.
	return at.clamp(_area.position + Vector2(20, TOP_BAND), _area.end - Vector2(20, 60))

# ---------------- the counter ----------------

func put_stone(stone: Dictionary) -> void:
	_build()
	goods.put_stone(stone)
	_play("pop")

func put_item(item: Dictionary) -> void:
	_build()
	var from := Vector3(-0.1, 0.62, -0.32)
	for person in _people.values():
		if person.mode == "stand":
			from = Vector3(person.pos.x, 0.62, -0.32)
			break
	goods.put_piece(item, from)

func clear_counter() -> void:
	_build()
	goods.clear_counter()

# ---------------- register, money, cashier, upgrades ----------------

## Hides (or shows again) the pieces waiting beside the till while they are in their boxes.
func stow_fetched(hide: bool) -> void:
	_build()
	goods.stow_fetched(hide)

func show_register_total(text: String) -> void:
	_build()
	room.show_total(text)

func open_drawer(open: bool) -> void:
	_build()
	_drawer_goal = 1.0 if open else 0.0

func spawn_money(amount: int, to_customer := false) -> void:
	_build()
	var hands := Vector3(-0.1, 0.66, -0.34)
	for person in _people.values():
		if person.mode != "leave":
			hands = Vector3(person.pos.x + 0.06, 0.66, -0.34)
			break
	var till := Vector3(0.46, 0.56, 0.07)
	if to_customer:
		goods.spawn_money(amount, Vector3(0.66, 0.66, 0.16), Vector3(hands.x + 0.1, 0.5, -0.06))
	else:
		goods.spawn_money(amount, hands, till)
	_play("coin")

func cashier_gesture(gesture: String) -> void:
	_build()
	cashier.do_emote(gesture)

func set_upgrades(ids: Array) -> void:
	_build()
	_upgrades = ids.duplicate()
	room.set_upgrades(ids)
	_count_places()
	_furnish()

# ---------------- the bigger shop, the cutting desk and the staff ----------------

## 1 to 3: longer counters, more places for stock and a grander room each time.
func set_expansion(level: int) -> void:
	_build()
	room.set_expansion(level)
	_count_places()
	_furnish()
	_frame(false)

func _count_places() -> void:
	goods.set_places(Business.capacity(_upgrades, room.expansion))

func set_cutting_desk(owned: bool, tools: Array) -> void:
	_build()
	stations.set_desk(owned, tools)
	_furnish()
	_show_hide()
	_frame(false)

## True while the wheel is being used, by the player or the hired cutter.
func set_desk_busy(busy: bool) -> void:
	_build()
	stations.set_busy(busy)
	if not stations.busy and _staff.has("cutter") and _staff.cutter.emote == "grind":
		_staff.cutter.emote = ""

## [{role: "cashier"|"appraiser"|"cutter", name}] - the people standing at their stations today.
func set_staff(list: Array) -> void:
	_build()
	var wanted := {}
	for member in list:
		if member.get("role", "") in ROLES and member.get("on", true):
			wanted[member.role] = str(member.get("name", ""))
	for role in _staff.keys():
		if wanted.get(role) != _staff[role].get_meta("who"):
			crowd.remove(_staff[role])
			_staff[role].mode = "gone"
			_staff[role].queue_free()
			_staff.erase(role)
	for role in wanted:
		if _staff.has(role):
			continue
		var at: Vector3 = stations.CUTTER_AT
		var height: float = stations.DESK_TOP
		if role == "cashier":
			at = stations.CASHIER_AT
			height = 0.0
		elif role == "appraiser":
			at = stations.appraiser_at()
			height = stations.BENCH_TOP
		var person := _new_person(staff_look(role, wanted[role]), at, STAFF_YAW[role])
		person.name = "Staff_" + str(role)
		person.set_meta("who", wanted[role])
		person.table = height
		if role == "cutter":
			person.look_point = stations.wheel_position()
		_staff[role] = person
		crowd.add(person)
	_furnish()
	crowd.replan()     # someone may now stand where a way went
	_show_hide()
	_frame(false)

## How the hired people dress: each job has its colours, each name its own face.
func staff_look(role: String, who: String) -> Dictionary:
	var look := {"name": who, "skin": Color("#e9b08a"), "hair": "hair_bob", "hair_color": Color("#4a2a1a"),
		"shirt": Color("#2ec4b6"), "pants": Color("#2b2d42"), "hat": "", "glasses": "", "stache": false, "extras": []}
	var faces := {
		"Pip": [Color("#c68655"), "hair_curly", Color("#2a1a12"), false],
		"Tilly": [Color("#ffd9b8"), "hair_pony", Color("#c4622d"), false],
		"Marla": [Color("#8d5a3b"), "hair_bun", Color("#d9d4e0"), false],
		"Otto": [Color("#ffd9b8"), "", Color("#8a8a90"), true],
		"Bea": [Color("#f0c29a"), "hair_long", Color("#8a2f3f"), false],
		"Gus": [Color("#a86b45"), "hair_curly", Color("#1f1a22"), true],
	}
	if faces.has(who):
		var face: Array = faces[who]
		look.skin = face[0]
		look.hair = face[1]
		look.hair_color = face[2]
		look.stache = face[3]
	match role:
		"cashier":
			look.hat = "hat_visor"
			look.extras = ["bowtie"]
		"appraiser":
			look.shirt = Color("#7b4fa3")
			look.glasses = "glasses_round"
			look.extras = ["scarf"]
		"cutter":
			look.shirt = Color("#f2883d")
			look.pants = Color("#3b4a7a")
			look.glasses = "glasses_square"
			look.extras = ["apron"]
	return look

## "work", "nod", "cheer" or "shrug"
func staff_gesture(role: String, gesture: String) -> void:
	if not _staff.has(role):
		return
	var person: Node3D = _staff[role]
	if gesture == "work":
		person.do_emote(WORK[role])
		if role == "cashier":
			person.rest_yaw = CASHIER_WORK_YAW
	else:
		person.do_emote(gesture)

## Where a member of staff's head is on screen, for their speech bubble.
func staff_screen_position(role: String) -> Vector2:
	if not _staff.has(role) or camera == null:
		return Vector2(-10000, -10000)
	var at: Vector2 = camera.project(_staff[role].doll.head_top())
	return at.clamp(_area.position + Vector2(20, TOP_BAND), _area.end - Vector2(20, 60))

func _play(sound: String) -> void:
	var sfx := get_node_or_null("/root/Sfx")
	if sfx != null:
		sfx.play(sound)

# ---------------- running ----------------

func _physics_process(delta: float) -> void:
	if not _built:
		return
	crowd.step(delta)
	var customer: Node3D = null
	for id in _people.keys():
		if not _people.has(id):
			continue
		var person: Node3D = _people[id]
		if person.mode == "stand" and customer == null:
			customer = person
		person.tick(delta)
	cashier.look_point = null if customer == null else customer.doll.head_top() - Vector3(0, 0.2, 0)
	cashier.tick(delta)
	for role in _staff:
		var person: Node3D = _staff[role]
		if role == "cashier":
			person.look_point = cashier.look_point
			if person.emote != "tap":
				person.rest_yaw = STAFF_YAW.cashier
		elif role == "cutter" and stations.busy and person.emote == "":
			person.do_emote("grind")
		person.tick(delta)

func _process(delta: float) -> void:
	if not _built:
		return
	var fraction := Engine.get_physics_interpolation_fraction()
	cashier.frame(delta, fraction)
	for person in _staff.values():
		person.frame(delta, fraction)
	var at_door := false
	for person in _people.values():
		person.frame(delta, fraction)
		if person.visible and person.seeking and Vector2(person.pos.x - room.DOOR_X, person.pos.z - room.BACK).length() < 0.95:
			at_door = true
	_door_open = move_toward(_door_open, 1.0 if at_door else 0.0, delta * 2.8)
	room.set_door(smoothstep(0.0, 1.0, _door_open))
	_drawer_open = move_toward(_drawer_open, _drawer_goal, delta * 4.0)
	room.drawer.position = room.drawer_closed + Vector3(0, 0, 0.14 * smoothstep(0.0, 1.0, _drawer_open))
	# Walls behind the camera step out of the way.
	room.front_decor.visible = camera.position.z < room.FRONT - 0.05
	room.back_decor.visible = camera.position.z > room.BACK

# ---------------- clicking and tapping ----------------

## Everything that can be clicked: [{what, id, at (screen), radius}].
func click_targets() -> Array:
	var out := []
	if camera == null:
		return out
	var add := func(what: String, id: String, world: Vector3, metres: float, smallest: float):
		out.append({"what": what, "id": id, "at": camera.project(world), "radius": maxf(smallest, camera.pixels(world, metres))})
	for id in goods.items:
		var node: Node3D = goods.items[id].node
		# With a shelf full, the piece being asked for wins a near miss.
		var lit: bool = goods.items[id].lit
		add.call("item", id, node.position + Vector3(0, 0.05, 0), 0.17 if lit else 0.11, 44.0 if lit else 30.0)
	add.call("register", "", room.REGISTER_AT + Vector3(0, 0.13, 0), 0.22, 40.0)
	if goods.stone_body != null:
		add.call("stone", "", goods.stone_position(), 0.13, 44.0)
	if stations.desk.visible:
		add.call("desk", "", stations.DESK_AT + Vector3(0, stations.DESK_TOP + 0.04, 0.05), 0.24, 36.0)
	for role in _staff:
		if _staff[role].visible:
			add.call("staff", role, _staff[role].pos + Vector3(0, 0.66, 0), 0.22, 36.0)
	return out

## The target under a screen point, or {}. The nearest one relative to its size wins.
func pick(point: Vector2) -> Dictionary:
	var best := {}
	var best_score := 1.0
	for target in click_targets():
		var score: float = point.distance_to(target.at) / target.radius
		if score < best_score:
			best_score = score
			best = target
	return best

func _click(point: Vector2) -> void:
	var target := pick(point)
	if target.is_empty():
		return
	match target.what:
		"item":
			item_clicked.emit(target.id)
		"register":
			register_clicked.emit()
		"stone":
			stone_clicked.emit()
		"desk":
			desk_clicked.emit()
		"staff":
			staff_clicked.emit(target.id)

func _unhandled_input(event: InputEvent) -> void:
	# Touches arrive as mouse events too (pointing/emulate_mouse_from_touch).
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_press_at = event.position
		elif _press_at.distance_to(event.position) < 24.0:
			_press_at = Vector2(-1000, -1000)
			_click(event.position)
	elif event is InputEventMouseMotion and not DisplayServer.is_touchscreen_available():
		Input.set_default_cursor_shape(Input.CURSOR_ARROW if pick(event.position).is_empty() else Input.CURSOR_POINTING_HAND)
