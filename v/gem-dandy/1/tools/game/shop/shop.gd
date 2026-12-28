extends Node3D
## The 3D shop: room, counters, register, cashier, customers. The API is in CONTRACT.md.
## Parts: room.gd (what stands still), goods.gd (jewelry, stone, money), person.gd and doll.gd
## (the wobbly people), pose.gd, camera.gd, assets.gd.

signal customer_arrived(id: int)
signal customer_left(id: int)
signal item_clicked(item_id: String)
signal register_clicked
signal stone_clicked

const Assets = preload("res://shop/assets.gd")
const Pose = preload("res://shop/pose.gd")
const Person = preload("res://shop/person.gd")
const Room = preload("res://shop/room.gd")
const Goods = preload("res://shop/goods.gd")
const ShopCamera = preload("res://shop/camera.gd")

const CUSTOMER_Z := -0.55
const CUSTOMER_X := [-0.08, -0.72, -1.36, 0.5]
const CASHIER_AT := Vector3(1.08, 0.0, 0.5)
const CASHIER_YAW := PI + 0.26          # facing the customers, turned a little to the register
const DOOR_OUTSIDE := Vector3(-0.95, 0.0, -3.0)
const DOOR_INSIDE := Vector3(-0.95, 0.0, -1.95)
const TOP_BAND := 70.0

var room: Node3D
var goods: Node3D
var camera: Camera3D
var cashier: Node3D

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
	# Looking closely at the register, you are the cashier.
	cashier.visible = view != "register"
	_frame(instant)

func _portrait() -> bool:
	return _screen.y > _screen.x

func _frame(instant: bool) -> void:
	if camera == null or _screen.x < 1.0 or _screen.y < 1.0:
		return
	camera.screen = _screen
	var tall := _portrait()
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
			points = [Vector3(0.28, 1.46, -2.45), Vector3(-0.34, 1.3, CUSTOMER_Z), Vector3(0.18, 1.3, CUSTOMER_Z), Vector3(-0.1, 0.25, 0.22),
				Vector3(1.3, 1.1, 0.5), Vector3(1.3, 0.46, 0.45), Vector3(0.74, 0.85, 0.0), Vector3(0.1, 0.48, 0.2)]
			if not tall:
				points.append_array([Vector3(-0.95, 0.3, 0.2), Vector3(1.45, 0.3, 0.2)])
	# Whatever is being pointed out must be in the picture.
	for id in goods.items:
		if goods.items[id].lit:
			var at: Vector3 = goods.items[id].home
			points.append(Vector3(at.x, 0.05, 0.27))
			points.append(at + Vector3(-0.12, 0.0, 0.1))
			points.append(at + Vector3(0.12, 0.45, -0.05))
	camera.frame_points(points, pitch, turn, lens, rect, instant)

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
	if _view == "case":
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
	var taken := []
	for other in _people.values():
		if other.mode != "leave":
			taken.append(other.get_meta("x"))
	var x: float = CUSTOMER_X[CUSTOMER_X.size() - 1]
	for candidate in CUSTOMER_X:
		if not taken.has(candidate):
			x = candidate
			break
	var person := _new_person(look, DOOR_OUTSIDE, 0.0)
	person.set_meta("x", x)
	person.rest_yaw = 0.0
	person.look_point = CASHIER_AT + Vector3(0, 0.82, 0)
	_people[id] = person
	person.walk_to([DOOR_INSIDE, Vector3(x, 0, CUSTOMER_Z)], "enter")
	person.arrived.connect(func(): customer_arrived.emit(id))
	person.gone.connect(func():
		_people.erase(id)
		person.queue_free()
		customer_left.emit(id))
	_play("bell")
	return id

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
	person.happy = happy
	person.look_point = null
	person.do_emote("happy" if happy else "sad")
	var x: float = person.get_meta("x")
	var path := [Vector3(x, 0, CUSTOMER_Z - 0.45), DOOR_INSIDE, DOOR_OUTSIDE]
	if person.pos.z < DOOR_INSIDE.z:
		path = [DOOR_OUTSIDE]
	person.walk_to(path, "leave", 0.75)

func clear_customers() -> void:
	for person in _people.values():
		person.mode = "gone"
		person.queue_free()
	_people.clear()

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
	room.set_upgrades(ids)

func _play(sound: String) -> void:
	var sfx := get_node_or_null("/root/Sfx")
	if sfx != null:
		sfx.play(sound)

# ---------------- running ----------------

func _physics_process(delta: float) -> void:
	if not _built:
		return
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

func _process(delta: float) -> void:
	if not _built:
		return
	var fraction := Engine.get_physics_interpolation_fraction()
	cashier.frame(delta, fraction)
	var at_door := false
	for person in _people.values():
		person.frame(delta, fraction)
		if not person._path.is_empty() and Vector2(person.pos.x - room.DOOR_X, person.pos.z - room.BACK).length() < 0.95:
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
		add.call("item", id, node.position + Vector3(0, 0.05, 0), 0.11, 30.0)
	add.call("register", "", room.REGISTER_AT + Vector3(0, 0.13, 0), 0.22, 40.0)
	if goods.stone_body != null:
		add.call("stone", "", goods.stone_position(), 0.13, 44.0)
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
