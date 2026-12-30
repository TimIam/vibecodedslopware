extends Node3D
## The 3D shop: room, counters, register, cashier, customers. The API is in CONTRACT.md.
## Parts: room.gd (what stands still), goods.gd (jewelry, stone, money), stations.gd (the cutting
## station and the manager's desk), person.gd and doll.gd (the wobbly people), pose.gd, camera.gd,
## assets.gd.

signal customer_arrived(id: int)
signal customer_left(id: int)
signal item_clicked(item_id: String)
signal register_clicked
signal inspect_clicked         # the inspection counter
signal customer_clicked(id: int)
signal player_arrived(station: String)   # one of STATIONS, after player_go
signal stone_clicked
signal desk_clicked            # the cutting station's table
signal bench_clicked           # the jeweler's bench
signal manager_clicked         # the manager's desk
signal computer_clicked        # the computer on it: the back office
signal staff_clicked(role: String)

const Touch = preload("res://ui/touch.gd")
const Assets = preload("res://shop/assets.gd")
const Pose = preload("res://shop/pose.gd")
const Person = preload("res://shop/person.gd")
const Room = preload("res://shop/room.gd")
const Goods = preload("res://shop/goods.gd")
const Stations = preload("res://shop/stations.gd")
const Crowd = preload("res://shop/crowd.gd")
const Bills = preload("res://shop/bills.gd")
const Business = preload("res://data/business.gd")
const ShopCamera = preload("res://shop/camera.gd")
const Acts = preload("res://shop/acts.gd")

## Where customers stand. "line": 0 is across the till, 1 to 4 queue along and back from there.
## "inspect": 0 is across the inspection counter, 1 and 2 wait for it. "cut": the same at the cutting
## station, where one waits. Kept clear of one another, of
## the desk and of a way from the door to either counter; test_walk.gd checks that they are.
const LINE_SPOTS := [Vector3(0.28, 0, -0.55), Vector3(-0.19, 0, -0.61), Vector3(-0.66, 0, -0.71),
	Vector3(-0.96, 0, -1.09), Vector3(-0.48, 0, -1.14)]
const LINE_YAW := [0.0, 0.5, 0.65, 0.75, 0.35]        # turned up the queue, faces still showing
const INSPECT_SPOTS := [Vector3(1.74, 0, -0.55), Vector3(2.14, 0, -0.9), Vector3(2.2, 0, -1.38)]
const INSPECT_YAW := [0.0, -0.4, -0.3]
const CUT_SPOTS := [Vector3(-2.02, 0, -0.55), Vector3(-2.24, 0, -0.98)]
const CUT_YAW := [0.0, 0.4]
## Where buyers stand to look at the cases along the back before they get in line.
const BROWSE_SPOTS := [Vector3(0.15, 0, -1.9), Vector3(1.5, 0, -1.8), Vector3(0.72, 0, -1.92), Vector3(-1.6, 0, -1.9)]
const BROWSE_YAW := [PI + 0.35, PI - 0.5, PI - 0.2, PI + 0.5]
const SPOTS := {"line": LINE_SPOTS, "inspect": INSPECT_SPOTS, "cut": CUT_SPOTS, "browse": BROWSE_SPOTS}
const SPOT_YAW := {"line": LINE_YAW, "inspect": INSPECT_YAW, "cut": CUT_YAW, "browse": BROWSE_YAW}
## Where the shopkeeper stands at each counter, at the cutting station, at the manager's desk and at the
## jeweler's bench (player_at() says where that one is today).
const STATIONS := ["register", "inspect", "cut", "desk", "bench"]
const PLAYER_AT := {"register": Vector3(1.08, 0, 0.5), "inspect": Vector3(2.11, 0, 0.56),
	"cut": Vector3(-2.46, 0, 0.5), "desk": Vector3(-0.1, 0, 2.02), "bench": Vector3(-2.92, 0, 0.52)}
const PLAYER_YAW := {"register": PI + 0.26, "inspect": PI + 0.6, "cut": PI - 0.6, "desk": PI, "bench": PI - 0.35}
## Which counter each of the hired help works, standing just where the shopkeeper would. While the
## shopkeeper is there they step back to the front of the shop, out of the picture.
const POST := {"cashier": "register", "appraiser": "inspect", "cutter": "cut"}
## Tim: when you take over, they "stand behind you" and learn by watching.
const WATCH_AT := {"cashier": Vector3(1.3, 0, 1.65), "appraiser": Vector3(2.62, 0, 1.6), "cutter": Vector3(-2.02, 0, 1.05)}
## The chair where one of them at a time takes a break (stations.gd puts it and the table there).
const SEAT_AT := Stations.SEAT_AT
const SEAT_YAW := Stations.SEAT_YAW
## The staff's side of the counters, where the middle of someone walking may be.
const STAFF_FLOOR := Rect2(-3.1, 0.4, 5.8, 1.77)
const DOOR_OUTSIDE := Vector3(-0.95, 0.0, -3.0)
const DOOR_INSIDE := Vector3(-0.95, 0.0, -1.95)
## Where the middle of someone walking may be: the customers' side of the counter, and the doorway.
const WALK_FLOOR := Rect2(-3.0, -2.4, 6.0, 1.99)
const WALK_DOOR := Rect2(-1.08, -3.1, 0.26, 0.82)
const TOP_BAND := 70.0
const COUNTER_LEVEL := 0.48
## An upright screen, the counter view: how far down it looks, how much of the foot of the screen is
## left for the box of choices, how low in the rest the counter sits, and how wide a slice of the
## shop is seen (the cases down both sides reach the edges).
const PHONE_PITCH := 0.68
const PHONE_FOOT := 0.19
const PHONE_SINK := 0.9
const PHONE_SIDES := [-1.96, 2.82]
const PHONE_LEFT_CUTTING := -2.72       # the left-hand edge once there is a cutting station
const PHONE_LEFT_BENCH := -3.14         # and with the jeweler's bench beside it
const ROLES := ["cashier", "appraiser", "cutter"]
## What "work" looks like in each job.
const WORK := {"cashier": "tap", "appraiser": "inspect", "cutter": "grind"}
## Which way each stands when idle, and while working.
const STAFF_YAW := {"cashier": PI + 0.3, "appraiser": PI + 0.5, "cutter": PI - 0.6}
const CASHIER_WORK_YAW := PI + 0.6      # turned to the till

var room: Node3D
var goods: Node3D
var camera: Camera3D
var cashier: Node3D
var stations: Node3D
var acts: Node3D               # what people's hands are doing (acts.gd)
var job_of: Callable           # role (or "you") -> what they are at, as flow/team.gd `doing` gives it
var crowd := Crowd.new()     # who is where on the floor, and the ways they walk
var behind := Crowd.new()    # the same behind the counters: the shopkeeper and the staff
var station := "register"    # where the shopkeeper is, or is heading
var _arms_free := 0.0         # seconds more for which the shopkeeper's arms slip past the counters

var _staff := {}             # role -> person
var _resting := {}           # role -> true while they are off to the chair, or in it
var _upgrades: Array = []
var _bench := false          # the jeweler's bench is out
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
	behind.route.origin = Vector2(-3.15, 0.35)
	behind.route.cols = 60
	behind.route.rows = 19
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
	}, PLAYER_AT.register, PLAYER_YAW.register)
	cashier.name = "Cashier"
	cashier.goal = cashier.pos
	behind.add(cashier)
	acts = Acts.new()
	acts.name = "Acts"
	add_child(acts)
	acts.setup(self)
	cashier.arrived.connect(func():
		_show_hide()
		player_arrived.emit(station))
	if _screen == Vector2.ZERO:
		var size := get_viewport().get_visible_rect().size
		_screen = size
		_area = Rect2(Vector2.ZERO, size)
	_frame(true)

func _exit_tree() -> void:
	Assets.unload()
	Bills.unload()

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
	# Looking closely at the register, you are the cashier (once you have got there).
	cashier.visible = _view != "register" or cashier.seeking
	for role in _staff:
		# Seen from the door, whatever stands on the shop floor would be in the way.
		var shown: bool = _view != "door"
		if role == "cashier":
			shown = _view != "register" and _view != "case"
		_staff[role].visible = shown

func _portrait() -> bool:
	return _screen.y > _screen.x

func _frame(instant: bool) -> void:
	if camera == null or _screen.x < 1.0 or _screen.y < 1.0:
		return
	camera.screen = _screen
	var tall := _portrait()
	goods.set_tall(tall)
	if tall != room.phone:
		# Turned over: the cases an upright screen adds are furniture, to be walked round.
		room.set_phone(tall)
		_furnish()
		crowd.replan()
		behind.replan()
	room.show_phone_floor(_view != "door")     # seen from the door they would be in the way
	var bottom := _area.size.y * (0.36 if tall else 0.30)
	var rect := Rect2(_area.position.x + 8.0, _area.position.y + TOP_BAND, maxf(60.0, _area.size.x - 16.0),
		maxf(60.0, _area.size.y - TOP_BAND - bottom))
	var lens := 42.0 if tall else 36.0
	var pitch := 0.36
	var turn := 0.0
	var sink := 0.0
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
			if tall:
				# Upright there is height to spare: whoever is being served is in the picture too.
				# The whole width of them, not only the middle of the head.
				points.append_array([LINE_SPOTS[0] + Vector3(-0.24, 0.95, 0), LINE_SPOTS[0] + Vector3(0.24, 0.95, 0)])
			else:
				points.append_array([Vector3(0.0, 0.48, 0.1), Vector3(1.32, 0.5, 0.0)])
		"inspect":
			# From over the shopkeeper's left shoulder, so that they hide neither the tray nor the customer.
			pitch = 0.6
			turn = 0.42
			var half := Vector2(room.INSPECT_SIZE.x, room.INSPECT_SIZE.y) * 0.5
			var at: Vector3 = room.INSPECT_AT
			points = [at + Vector3(-half.x, 0.2, half.y), at + Vector3(half.x, 0.2, half.y),
				at + Vector3(-half.x, 0.48, -half.y), at + Vector3(half.x, 0.48, -half.y), at + Vector3(-half.x, 0.76, -0.12),
				INSPECT_SPOTS[0] + Vector3(-0.2, 0.75, 0), INSPECT_SPOTS[0] + Vector3(0.2, 0.75, 0),
				INSPECT_SPOTS[0] + Vector3(0, 1.08, 0), PLAYER_AT.inspect + Vector3(0, 1.05, 0),
				PLAYER_AT.inspect + Vector3(0.18, 0.55, 0)]
		"case":
			pitch = 0.92
			points = _stock_points()
		"cutting":
			# The same at the other end, from over the right shoulder.
			pitch = 0.6
			turn = -0.42
			var half: Vector2 = stations.DESK_SIZE * 0.5
			var at: Vector3 = stations.DESK_AT
			points = [at + Vector3(-half.x, 0.2, half.y), at + Vector3(half.x, 0.2, half.y),
				at + Vector3(-half.x, 0.48, -half.y), at + Vector3(half.x, 0.48, -half.y), at + Vector3(half.x, 0.76, -0.12),
				CUT_SPOTS[0] + Vector3(-0.2, 0.75, 0), CUT_SPOTS[0] + Vector3(0.2, 0.75, 0),
				CUT_SPOTS[0] + Vector3(0, 1.08, 0), PLAYER_AT.cut + Vector3(0, 1.05, 0),
				PLAYER_AT.cut + Vector3(-0.18, 0.55, 0)]
		"desk":
			# Over the manager's head: every counter, who is waiting there and who works it.
			pitch = 0.5
			if tall:
				pitch = PHONE_PITCH
				sink = PHONE_SINK
				rect.size.y = maxf(60.0, _area.size.y - TOP_BAND - maxf(90.0, _area.size.y * PHONE_FOOT * 0.7))
			else:
				var buttons := 42.0 if _area.size.y > 500.0 else 26.0    # clear of the station buttons
				rect.position.y += buttons
				rect.size.y = maxf(60.0, _area.size.y - TOP_BAND - buttons - 84.0)
			var from: float = -1.9
			if stations.owned or _bench:
				from = PHONE_LEFT_CUTTING if tall else -2.6
			if stations.owned and _bench:
				from = PHONE_LEFT_BENCH if tall else -3.1
			points = [Vector3(from, 0.48, 0.1), Vector3(PHONE_SIDES[1] if tall else 2.36, 0.48, 0.1),
				Vector3(from, 0.48, -0.45), Vector3(PHONE_SIDES[1] if tall else 2.36, 0.48, -0.45),
				PLAYER_AT.desk + Vector3(-0.2, 0.3, 0.1), PLAYER_AT.desk + Vector3(0.2, 0.3, 0.1),
				PLAYER_AT.desk + Vector3(0, 1.04, 0)]
			for spot: Vector3 in LINE_SPOTS + INSPECT_SPOTS + (CUT_SPOTS if stations.owned else []):
				points.append(spot + Vector3(0, 1.1, 0))
			for role in _staff:
				points.append(PLAYER_AT[POST[role]] + Vector3(0, 1.04, 0))
			var rest_area: Array = stations.break_points()
			if not rest_area.is_empty():
				# Reaching out to the wall on the left must not push whoever works on the right off the edge.
				points.append_array(rest_area)
				points.append(PLAYER_AT.inspect + Vector3(0.3, 0.7, 0))
		"bench":
			# From over the shopkeeper's right shoulder, like the cutting station.
			pitch = 0.6
			turn = -0.36
			var half: Vector2 = stations.BENCH_SIZE * 0.5
			var at: Vector3 = stations.bench.position
			points = [at + Vector3(-half.x, 0.2, half.y), at + Vector3(half.x, 0.2, half.y),
				at + Vector3(-half.x, 0.48, -half.y), at + Vector3(half.x, 0.48, -half.y), at + Vector3(half.x, 0.76, -0.12),
				player_at("bench") + Vector3(0, 1.05, 0), player_at("bench") + Vector3(-0.18, 0.55, 0),
				at + Vector3(0.9, 0.5, -0.4), at + Vector3(0.0, 0.9, -0.4)]
		"title":
			pitch = 0.3
			lens = 46.0
			rect = Rect2(_area.position, _area.size)
			var w := 1.5 if tall else 2.6
			points = [Vector3(-w, 0.0, -1.6), Vector3(w, 0.0, -1.6), Vector3(-w * 0.6, 2.0, -2.6), Vector3(w * 0.6, 2.0, -2.6),
				Vector3(1.1, 0.0, 0.6), Vector3(-w * 0.55, 0.0, 0.3)]
		_:
			# Lower than the other views, so the back wall and the shop sign are in the picture, but
			# high enough to see over the top of the till.
			pitch = 0.39
			# A phone has height to spare: look down more, so that rows of stock and of people show,
			# and put the counter low, with the shop rising above it.
			if tall:
				pitch = PHONE_PITCH
				sink = PHONE_SINK
				rect.size.y = maxf(60.0, _area.size.y - TOP_BAND - maxf(130.0, _area.size.y * PHONE_FOOT))
			points = [Vector3(0.28, 1.46, -2.45), Vector3(0.02, 1.3, -0.55), Vector3(0.54, 1.3, -0.55), Vector3(-0.1, 0.25, 0.22),
				Vector3(1.3, 1.1, 0.5), Vector3(1.3, 0.46, 0.45), Vector3(0.74, 0.85, 0.0), Vector3(0.1, 0.48, 0.2)]
			# Both counters with their queues, whether or not anybody is in them: the view stays put.
			for spot: Vector3 in LINE_SPOTS + INSPECT_SPOTS:
				points.append_array([spot + Vector3(-0.2, 0.75, 0), spot + Vector3(0.2, 0.75, 0), spot + Vector3(0, 1.04, 0)])
			points.append_array([room.INSPECT_AT + Vector3(room.INSPECT_SIZE.x * 0.5, 0.25, 0.22),
				PLAYER_AT.inspect + Vector3(0.08, 1.0, 0)])
			if tall:
				# The cases down both sides reach the edges of the picture.
				var left: float = PHONE_SIDES[0]
				if stations.owned or _bench:
					left = PHONE_LEFT_BENCH if stations.owned and _bench else PHONE_LEFT_CUTTING
				for x in [left, PHONE_SIDES[1]]:
					points.append(Vector3(x, COUNTER_LEVEL, -0.45))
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
	camera.frame_points(points, pitch, turn, lens, rect, instant, sink)

## The bench and the cutting station in the counter view, the latter with its customers, whether or not
## there are any.
func _station_points() -> Array:
	var points := []
	if _bench:
		var bench_at: Vector3 = stations.bench.position
		points.append_array([bench_at + Vector3(-stations.BENCH_SIZE.x * 0.5, 0.2, 0.2), bench_at + Vector3(0, 0.7, 0.0),
			player_at("bench") + Vector3(0, 1.0, 0)])
	if stations.owned:
		var half: Vector2 = stations.DESK_SIZE * 0.5
		var at: Vector3 = stations.DESK_AT
		points.append_array([at + Vector3(-half.x, 0.2, half.y), at + Vector3(half.x, 0.2, half.y), PLAYER_AT.cut + Vector3(0, 1.0, 0)])
		for spot: Vector3 in CUT_SPOTS:
			points.append_array([spot + Vector3(-0.2, 0.75, 0), spot + Vector3(0, 1.04, 0)])
	return points

## Tells the walkers what stands on the floor. Call after anything on it changes.
func _furnish() -> void:
	crowd.set_floor(WALK_FLOOR, WALK_DOOR, room.floor_blocks())
	behind.set_floor(STAFF_FLOOR, Rect2(), room.staff_blocks() + stations.staff_blocks())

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
	if goods.take(id) and station == "register":    # and not when hired help is fetching
		cashier.do_emote("reach")

# ---------------- customers ----------------

## A new customer comes in from the street to a place at a counter: "line" (0 to 4), "inspect"
## (0 to 2) or "cut" (0 to 1). If somebody is there, they wait their turn; nobody ever stands on anybody.
func spawn_customer(look: Dictionary, place := "line", index := 0) -> int:
	_build()
	var id := _next_id
	_next_id += 1
	var person := _new_person(look, DOOR_OUTSIDE, 0.0)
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
	crowd.send(person, _take_place(person, place, index), "enter", Person.WALK_SPEED)
	return id

## Moves a customer to another place (the line moving up, over to the other counter).
## customer_arrived is emitted when they get there, also if they were there already.
func customer_go(id: int, place: String, index := 0) -> void:
	if _people.has(id) and _people[id].mode != "leave":
		var person: Node3D = _people[id]
		crowd.send(person, _take_place(person, place, index), "enter" if person.hidden else "move", Person.WALK_SPEED)

## The spot on the floor for a place at a counter.
func customer_spot(place: String, index := 0) -> Vector3:
	var spots: Array = SPOTS.get(place, LINE_SPOTS)
	return spots[clampi(index, 0, spots.size() - 1)]

## Notes where a customer belongs, and which way they stand and look there.
func _take_place(person: Node3D, place: String, index: int) -> Vector3:
	if not SPOTS.has(place):
		place = "line"
	var spots: Array = SPOTS[place]
	index = clampi(index, 0, spots.size() - 1)
	person.set_meta("place", place)
	person.set_meta("index", index)
	person.rest_yaw = SPOT_YAW[place][index]
	# Looking round, their eyes are on the case in front of them.
	person.look_point = spots[index] + Vector3(0, 0.55, -0.45) if place == "browse" \
		else PLAYER_AT["register" if place == "line" else place] + Vector3(0, 0.82, 0)
	return spots[index]

## Whoever is standing nearest the head of a queue, or null.
func _served(place: String) -> Node3D:
	var best: Node3D = null
	for person in _people.values():
		if person.mode == "stand" and person.get_meta("place") == place \
				and (best == null or int(person.get_meta("index")) < int(best.get_meta("index"))):
			best = person
	return best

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

## [top of the head, mouth] on screen, for a speech bubble: of a customer by id, of staff by role, or of
## the shopkeeper ("you").
## [] while they are not to be seen. Not clamped: it can be off the screen.
func speaker_points(who) -> Array:
	var person: Node3D = _people.get(who) if who is int else (cashier if str(who) == "you" else _staff.get(who))
	if person == null or camera == null or not person.visible:
		return []
	var top: Vector3 = person.doll.head_top()
	var head: Vector2 = camera.project(top)
	var mouth: Vector2 = camera.project(top - Vector3(0, 0.55, 0))
	return [] if head.x < -1000.0 or mouth.x < -1000.0 else [head, mouth]

# ---------------- the counter ----------------

func put_stone(stone: Dictionary, at := "inspect") -> void:
	_build()
	goods.put_stone(stone, at)
	_play("pop")

func put_item(item: Dictionary, at := "register") -> void:
	_build()
	# A customer's own stone, cut, is handed back over the table it was cut at (flow/desk.gd and
	# team.gd call it "order", whichever counter they name).
	if at == "cut" or (stations.owned and str(item.get("id", "")) == "order"):
		var node: Node3D = goods._jewel_node(item)
		node.scale *= 1.2
		stations.put_piece(node)
		return
	var who := _served("inspect" if at == "inspect" else "line")
	var from_x: float = who.pos.x if who != null else customer_spot("inspect" if at == "inspect" else "line").x
	goods.put_piece(item, Vector3(from_x, 0.62, -0.32), at)

## Takes what lies on a counter away: "register", "inspect", "cut", or "" for all.
func clear_counter(at := "") -> void:
	_build()
	if at == "" or at == "cut":
		stations.clear_piece()
	if at != "cut":
		goods.clear_counter(at)

# ---------------- the shopkeeper ----------------

## Runs the shopkeeper over to one of STATIONS; player_arrived is emitted when they get there. Whoever is
## hired for that counter steps back to make room, and whoever had stepped back takes their place again.
func player_go(where: String) -> void:
	_build()
	if not where in STATIONS:
		return
	station = where
	cashier.rest_yaw = PLAYER_YAW[where]
	for role in _staff:
		if POST[role] == where:
			_send_staff(role)
	var spot: Vector3 = player_at(where)
	if not cashier.seeking and cashier.pos.distance_to(spot) < 0.02:
		player_arrived.emit.call_deferred(where)
	else:
		behind.send(cashier, spot, "move", Person.RUN_SPEED)
	for role in _staff:
		if POST[role] != where:
			_send_staff(role)
	_show_hide()

## Puts the shopkeeper there at once, and the staff in their places (a day beginning).
func place_player(where: String) -> void:
	_build()
	if not where in STATIONS:
		return
	station = where
	_put_person(cashier, player_at(where), PLAYER_YAW[where])
	for role in _staff:
		_put_person(_staff[role], _staff_spot(role), STAFF_YAW[role])
	behind.replan()
	_show_hide()

func _put_person(person: Node3D, spot: Vector3, facing: float) -> void:
	person.rest_yaw = facing
	if not person.seeking and person.pos.distance_to(spot) < 0.01:
		return
	person.mode = "stand"
	person.seeking = false
	person.rethink = false
	person.moving = false
	person.face = null
	person.path = PackedVector3Array()
	person.pos = spot
	person.goal = spot
	person.yaw = facing
	person.doll.snap(person._targets(0.0))

## Where one of the staff belongs just now: at their counter, or beside the desk while you are there.
func _staff_spot(role: String) -> Vector3:
	if _resting.has(role):
		return SEAT_AT
	return WATCH_AT[role] if POST[role] == station else PLAYER_AT[POST[role]]

func _send_staff(role: String) -> void:
	var person: Node3D = _staff[role]
	var spot := _staff_spot(role)
	if person.goal.distance_to(spot) > 0.01:
		person.emote = ""
		behind.send(person, spot, "move", Person.WALK_SPEED * 1.35)

## Is this one of the staff at their counter, ready for a customer?
func staff_ready(role: String) -> bool:
	return _staff.has(role) and not _staff[role].seeking and POST[role] != station and not _resting.has(role)

## Sends one of them off to the chair with a coffee, or back to their place.
func staff_break(role: String, on: bool) -> void:
	_build()
	if on:
		_resting[role] = true
	else:
		_resting.erase(role)
	if _staff.has(role):
		_staff[role].sitting = false
		_send_staff(role)

## In the chair by now.
func staff_seated(role: String) -> bool:
	return _resting.has(role) and _staff.has(role) and _staff[role].sitting

## Back where they belong, or stood aside for the shopkeeper.
func staff_settled(role: String) -> bool:
	return _staff.has(role) and not _staff[role].seeking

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

## Bills and coins fly from the customer to the till, or back. id: which customer (else whoever is served).
func spawn_money(amount: int, to_customer := false, id := -1) -> void:
	_build()
	var who: Node3D = _people.get(id)
	if who == null:
		who = _served("line")
	if who == null:
		who = _served("inspect")
	if who == null:
		who = _served("cut")
	if who == null:
		for person in _people.values():
			if person.mode != "leave":
				who = person
				break
	var place: String = "line" if who == null else who.get_meta("place")
	var hands := Vector3(-0.1 if who == null else who.pos.x + 0.06, 0.66, -0.34)
	var till: Vector3 = {"line": Vector3(0.46, 0.56, 0.07), "inspect": Vector3(1.94, 0.56, 0.07), "cut": Vector3(-2.0, 0.56, 0.07)}[place]
	if to_customer:
		goods.spawn_money(amount, Vector3(0.66 if place == "line" else till.x, 0.66, 0.16), Vector3(hands.x + 0.1, 0.5, -0.06))
	else:
		goods.spawn_money(amount, hands, till)
	_play("page")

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
	_lay_left()

## The jeweler's bench is out from the day stones are bought.
func set_bench(on: bool) -> void:
	_build()
	_bench = on
	_lay_left()

## The left-hand end of the shop, for what stands there.
func _lay_left() -> void:
	stations.set_bench(_bench)
	room.set_cutting(stations.owned or _bench)
	room.set_bench_corner(stations.owned and _bench)
	_furnish()
	_show_hide()
	_frame(false)

## Where the shopkeeper stands at a station today: the bench is where the cutting station would be until
## there is one.
func player_at(where: String) -> Vector3:
	return PLAYER_AT["cut"] if where == "bench" and not stations.owned else PLAYER_AT[where]

## The manager's desk is there once anybody has been hired.
func set_manager_desk(owned: bool) -> void:
	_build()
	if owned == stations.manager.visible:
		return
	stations.set_manager(owned)
	_furnish()

## The desk and chair bought for your own office are the ones behind the counters too.
func set_office_look(desk_id: String, chair_id: String) -> void:
	_build()
	stations.set_look(desk_id, chair_id)

## True while the wheel is being used, by the player or the hired cutter.
func set_desk_busy(busy: bool) -> void:
	_build()
	stations.set_busy(busy)
	if not stations.busy:
		for person in [cashier] + _staff.values():
			if person.emote == "grind":
				person.emote = ""

## [{role: "cashier"|"appraiser"|"cutter", name}] - the people standing at their stations today.
func set_staff(list: Array) -> void:
	_build()
	var wanted := {}
	for member in list:
		if member.get("role", "") in ROLES and member.get("on", true):
			wanted[member.role] = str(member.get("name", ""))
	for role in _staff.keys():
		if wanted.get(role) != _staff[role].get_meta("who"):
			behind.remove(_staff[role])
			act_stop(role)
			_staff[role].mode = "gone"
			_staff[role].queue_free()
			_staff.erase(role)
			_resting.erase(role)
	for role in wanted:
		if _staff.has(role):
			continue
		var at := _staff_spot(role)
		var person := _new_person(staff_look(role, wanted[role]), at, STAFF_YAW[role])
		person.name = "Staff_" + str(role)
		person.set_meta("who", wanted[role])
		_staff[role] = person
		person.goal = at
		behind.add(person)
	acts.scanner.visible = _staff.has("cashier")
	_furnish()
	behind.replan()     # someone may now stand where a way went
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

## Their hands come off the job in hand: it is done, or somebody else has taken it.
func act_stop(role: String) -> void:
	if acts != null and _staff.has(role):
		acts.stop(role, _staff[role])

func person_of(id: int) -> Node3D:
	return _people.get(id)

## Where a hand goes for the open drawer of the register.
func drawer_point() -> Vector3:
	return room.register.transform * (room.drawer_closed + Vector3(0, 0.06, 0.17))

func play(sound: String) -> void:
	_play(sound)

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
	behind.step(delta)
	for id in _people.keys():
		if _people.has(id):
			_people[id].tick(delta)
	_slip_arms(delta)
	cashier.look_point = null if station in ["desk", "bench"] else _eyes_on("line" if station == "register" else station)
	cashier.table = 0.0
	if not cashier.seeking:
		cashier.table = {"cut": stations.DESK_TOP, "desk": stations.MANAGER_TOP, "bench": stations.DESK_TOP}.get(station, 0.0)
	if station == "cut" and stations.busy and not cashier.seeking:
		cashier.look_point = stations.wheel_position()
		if cashier.emote == "":
			cashier.do_emote("grind")
	var peering: Dictionary = job_of.call("you") if job_of.is_valid() and station == "inspect" and not cashier.seeking else {}
	acts.step("you", cashier, peering, delta)
	cashier.tick(delta)
	for role in _staff:
		var person: Node3D = _staff[role]
		var post: bool = staff_ready(role)
		person.table = 0.0
		if _resting.has(role):
			person.rest_yaw = SEAT_YAW
			person.look_point = null
			person.sitting = not person.seeking
		elif not post:    # stepped back, or on the way: watching the one who took over
			var there: bool = POST[role] == station and not person.seeking
			person.rest_yaw = PI + 0.35 if there else STAFF_YAW[role]
			person.look_point = cashier.pos + Vector3(0, 0.75, -0.3) if there else null
		elif role == "appraiser":
			person.table = room.COUNTER_TOP
			person.look_point = _eyes_on("inspect")
		elif role == "cashier":
			person.look_point = _eyes_on("line")
			if person.emote != "tap":
				person.rest_yaw = STAFF_YAW.cashier
		else:
			person.table = stations.DESK_TOP
			person.look_point = stations.wheel_position() if stations.busy else _eyes_on("cut")
			if stations.busy and person.emote == "":
				person.do_emote("grind")
		_act(role, person, post, delta)
		person.tick(delta)

## One of the staff at their post: the job in hand acted out, or a fidget until there is one.
func _act(role: String, person: Node3D, post: bool, delta: float) -> void:
	if not post:
		acts.stop(role, person)
		return
	var doing: Dictionary = job_of.call(role) if job_of.is_valid() else {}
	acts.step(role, person, doing, delta)
	if doing.is_empty():
		if job_of.is_valid():
			acts.fidget(role, person, delta)
	else:
		person.rest_yaw = Acts.YAW[role]
	# A step along the counter to where this job's things are, and back again after.
	var at: Vector3 = Acts.SPOT[role] if not doing.is_empty() else PLAYER_AT[POST[role]]
	person.moving = person.pos.distance_to(at) > 0.01
	if person.moving:
		person.pos = person.pos.move_toward(at, delta * 1.1)

## A forearm snagged on a counter while running and turning beside it would be left behind: they
## pass through the furniture until the shopkeeper has arrived and turned round.
func _slip_arms(delta: float) -> void:
	if cashier.seeking or absf(angle_difference(cashier.yaw, cashier.rest_yaw)) > 0.15:
		_arms_free = 0.35
	else:
		_arms_free = maxf(0.0, _arms_free - delta)
	cashier.doll.stiff = 1.6 if _arms_free > 0.0 else 1.0
	for i in [Pose.FA_L, Pose.FA_R]:
		cashier.doll.bodies[i].collision_mask = 0 if _arms_free > 0.0 else Goods.LAYER_WORLD

## Where to look to meet the customer being served there, or null.
func _eyes_on(place: String):
	var who := _served(place)
	return null if who == null else who.doll.head_top() - Vector3(0, 0.2, 0)

func _process(delta: float) -> void:
	if not _built:
		return
	var fraction := Engine.get_physics_interpolation_fraction()
	cashier.frame(delta, fraction)
	for person in _staff.values():
		person.frame(delta, fraction)
	acts.frame()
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
	add.call("inspect", "", room.INSPECT_AT + Vector3(0, 0.55, 0), 0.26, 40.0)
	for place in goods.stones:
		# Wider on the inspection counter, so that a tap near the stone is not taken for the counter.
		add.call("stone", "", goods.stone_position(place), 0.2 if place == "inspect" else 0.13, 44.0)
	for id in _people:
		var person: Node3D = _people[id]
		if person.visible and person.mode != "leave":
			add.call("customer", str(id), person.pos + Vector3(0, 0.72, 0), 0.19, 32.0)
	if stations.owned:
		add.call("desk", "", stations.DESK_AT + Vector3(0, stations.DESK_TOP + 0.05, 0.05), 0.28, 38.0)
	if _bench:
		add.call("bench", "", stations.bench.position + Vector3(0, stations.DESK_TOP + 0.05, 0.05), 0.24, 36.0)
	if stations.manager.visible:
		add.call("computer", "", stations.computer_position(), 0.24, 36.0)    # its corners too
		add.call("manager", "", stations.MANAGER_AT + Vector3(0, stations.MANAGER_TOP + 0.02, 0), 0.34, 38.0)
	for role in _staff:
		if _staff[role].visible:
			add.call("staff", role, _staff[role].pos + Vector3(0, 0.66, 0), 0.22, 36.0)
	return out

## The target under a screen point, or {}. The nearest one relative to its size wins.
func pick(point: Vector2) -> Dictionary:
	var best := {}
	var best_score := 1.0
	var thumb := 1.4 if Touch.on() else 1.0    # a finger lands less exactly than a mouse
	for target in click_targets():
		if target.what == "item" and station == "desk":
			continue    # nothing to fetch from back there, and they would take the taps meant for people
		var score: float = point.distance_to(target.at) / (target.radius * thumb)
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
		"inspect":
			inspect_clicked.emit()
		"customer":
			customer_clicked.emit(int(target.id))
		"stone":
			stone_clicked.emit()
		"desk":
			desk_clicked.emit()
		"bench":
			bench_clicked.emit()
		"manager":
			manager_clicked.emit()
		"computer":
			computer_clicked.emit()
		"staff":
			staff_clicked.emit(target.id)

func _unhandled_input(event: InputEvent) -> void:
	# Touches arrive as mouse events too (pointing/emulate_mouse_from_touch).
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_press_at = event.position
		elif _press_at.distance_to(event.position) < (34.0 if Touch.on() else 24.0):
			_press_at = Vector2(-1000, -1000)
			_click(event.position)
	elif event is InputEventMouseMotion and not DisplayServer.is_touchscreen_available():
		Input.set_default_cursor_shape(Input.CURSOR_ARROW if pick(event.position).is_empty() else Input.CURSOR_POINTING_HAND)
