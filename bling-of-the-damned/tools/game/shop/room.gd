extends Node3D
## The shop itself: walls, floor, the glass counters all round, the register, the door, decor, light,
## and the things bought as upgrades. Uses assets/shop.glb, with plain shapes where something is missing.

const Assets = preload("res://shop/assets.gd")
const Bills = preload("res://shop/bills.gd")
const Style = preload("res://ui/style.gd")

const HALF_WIDTH := 3.2
const BACK := -2.6
const FRONT := 3.5                            # room behind the counters for the manager's desk
const HEIGHT := 3.0
const COUNTER_TOP := 0.48
const COUNTER_DEPTH := 0.42
const MODULES := [-1.2, 0.0, 1.2]
const WINDOWS := [1.28, 2.04]                  # the middles of the two arched windows
const REGISTER_AT := Vector3(0.74, COUNTER_TOP, 0.0)
const DOOR_X := -0.95
# The purchase counter's third module is cut short here, past the card reader, and the separate
# inspection counter stands on the other side of the till from the boxes and scanner.
const TILL_END := 1.3
const INSPECT_AT := Vector3(1.78, 0.0, 0.0)
const INSPECT_SIZE := Vector2(0.62, 0.42)
const WING_RIGHT := 2.62                     # where the second size's counter wing on that side stands
const STOOL_AT := Vector3(2.2, 0.0, 1.08)
const LAMP_AT := Vector3(2.5, 0.0, 0.85)
const POSTERS := ["NO REFUNDS\nON THE\nDEAD", "YOU HEX IT\nYOU BUY IT", "MIND\nTHE\nMIMICS", "HELP WANTED\nBRING OWN\nHANDS"]
const COLUMNS_X := [-2.95, -1.34, -0.55, 0.86, 2.42, 2.95]     # the grand gallery's
## What an upright screen adds, where its narrow picture would otherwise show bare floor and wall.
## Cases down both sides of the customers' floor: where, and which way the glass front looks. Clear
## of the queues, the door, the upgrades' cases and the way to both counters.
const SIDE_CASES := [[Vector3(-1.84, 0, -0.62), PI / 2.0], [Vector3(-1.84, 0, -1.14), PI / 2.0],
	[Vector3(2.66, 0, -0.62), -PI / 2.0], [Vector3(2.66, 0, -1.14), -PI / 2.0]]
const SIDE_CASE_SIZE := Vector2(0.28, 0.5)      # across and front to back
## And one on the shopkeeper's side, in the corner of the picture they never walk to.
const CORNER_CASE := Vector3(-1.3, 0, 0.86)
## Once there is a cutting station at the left-hand end of the counters, the two on that side stand this
## much further out, in front of the wall's own counter, and leave its customers room.
const LEFT_SHIFT := -0.76
const WALL_TOP := 11.0                          # how high the walls go on an upright screen: past its top edge

var register: Node3D
var drawer: Node3D
var drawer_closed := Vector3.ZERO
var screen_label: Label3D
var display_label: Label3D
var door: Node3D
var front_decor: Node3D
var back_decor: Node3D
var upgrades := {}            # id -> Node3D, shown or hidden
var slots: Array = []         # places for jewelry, world space
var register_faces_cashier := true
var phone := false            # an upright screen: see SIDE_CASES
var cutting := false          # a cutting station stands at the left-hand end of the front counters (stations.gd)
var bench_corner := false      # a jeweler's bench beside the cutting station

var expansion := 1
var _styled := {}             # "floor", "paper", "low" -> [material for size 1, 2, 3]
var _restyle := []            # [mesh instance, kind]
var _small: Node3D            # counter ends and corner pedestals, gone once the counters grow
var _wider: Node3D            # what the second size adds
var _grand: Node3D            # what the third size adds
var _small_left: Node3D       # those of _small, and the wing of _wider, where the cutting station would go
var _wider_left: Node3D
var _phone_left: Node3D       # the upright screen's cases on that side
var _wall_case_left: Node3D   # the side cases' one along the left wall, which the jeweler's bench moves along
var _wider_back: Node3D      # their parts on the back wall, hidden with it
var _grand_back: Node3D
var _bunting: Node3D
var _phone: Node3D            # the upright screen's cases on the floor
var _phone_back: Node3D       # its taller walls and the cases high on them
var _painting: Node3D
var _screen_width := 0.16
var _display_width := 0.12
var _has_register := false
var _plain_sign: Node3D
var _outside: MeshInstance3D   # the evening behind the windows
var _rng := RandomNumberGenerator.new()

func build() -> void:
	_rng.seed = 41
	front_decor = _group("FrontDecor")
	back_decor = _group("BackDecor")
	_small = _group("Size1")
	_wider = _group("Size2")
	_grand = _group("Size3")
	_small_left = _group("Size1Left")
	_wider_left = _group("Size2Left")
	_wider_back = Node3D.new()
	_grand_back = Node3D.new()
	_bunting = Node3D.new()
	_phone = _group("Phone")
	_phone_left = Node3D.new()
	_phone.add_child(_phone_left)
	_phone_back = Node3D.new()
	for group in [_wider_back, _grand_back, _bunting, _phone_back]:
		back_decor.add_child(group)
	for id in ["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"]:
		var g := _group("Up_" + id)
		g.visible = false
		upgrades[id] = g
	_lights()
	_shell()
	_counters()
	_inspect_counter()
	_register()
	_door()
	_decor()
	_upgrades()
	_expansions()
	_phone_extras()
	_statics()
	_batch_all()
	_find_styled(self)
	set_expansion(1)
	set_phone(false)

## Shows what an upright screen adds, or takes it away again. The floor changes with it.
func set_phone(on: bool) -> void:
	phone = on
	_phone.visible = on
	_phone_back.visible = on

## Makes room for the cutting station, or fills its place again.
func set_cutting(on: bool) -> void:
	cutting = on
	_small_left.visible = expansion < 2 and not on
	_wider_left.visible = expansion >= 2 and not on
	_phone_left.position.x = LEFT_SHIFT if on else 0.0

## The bench beside the cutting station needs the corner the left-hand wall case stands in.
func set_bench_corner(taken: bool) -> void:
	bench_corner = taken
	if _wall_case_left != null:
		_wall_case_left.position.z = 2.0 if taken else 0.45

## Where the cases down both sides of an upright screen stand now.
func side_cases() -> Array:
	return SIDE_CASES.map(func(c): return c[0] + Vector3(LEFT_SHIFT if cutting and c[0].x < 0.0 else 0.0, 0, 0))

## Hides the cases on the floor for a view they would stand in front of (they stay in the way).
func show_phone_floor(shown: bool) -> void:
	_phone.visible = phone and shown

func set_upgrades(ids: Array) -> void:
	for id in upgrades:
		upgrades[id].visible = id in ids
	_plain_sign.visible = not ("goldsign" in ids)

## What stands on the customers' floor now, for the walkers: Rect2 (x, z) or Vector3(x, z, radius).
## Keep it in step when furniture moves.
func floor_blocks() -> Array:
	var out := [_inspect_rect()]
	# The vitrines on the back wall: [x, scale, z].
	for c in [[-2.3, 1.0, BACK + 0.17], [0.28, 1.0, BACK + 0.17], [2.76, 0.72, BACK + 0.14]]:
		out.append(Rect2(c[0] - 0.6 * c[1], c[2] - 0.15 * c[1], 1.2 * c[1], 0.3 * c[1]))
	for side in [-1.0, 1.0]:
		out.append(Rect2((HALF_WIDTH - 0.24) * side - 0.21, -1.55, 0.42, 1.2))    # counters down the sides
		if upgrades.plants.visible:
			out.append(Vector3(2.7 * side, -1.92, 0.3))
		if upgrades.sidecases.visible:
			var at := _floor_case(side)
			out.append(Vector3(at.x, at.z, 0.19))
		if expansion >= 3:
			out.append(Rect2((HALF_WIDTH - 0.17) * side - 0.12, -2.48, 0.24, 0.96))
	if phone:
		for at: Vector3 in side_cases():
			out.append(Rect2(at.x - SIDE_CASE_SIZE.x * 0.5, at.z - SIDE_CASE_SIZE.y * 0.5, SIDE_CASE_SIZE.x, SIDE_CASE_SIZE.y))
	if expansion >= 2:
		for x in [-0.43, 1.04]:
			out.append(Vector3(x, BACK + 0.32, 0.19))
	if expansion >= 3:
		for x in COLUMNS_X:
			out.append(Vector3(x, BACK + 0.08, 0.085))
	return out

## The two round cases out on the floor. The right-hand one stands further back and out, clear of
## the way to the inspection counter's queue.
func _floor_case(side: float) -> Vector3:
	return Vector3(-2.0, 0, -1.65) if side < 0.0 else Vector3(2.38, 0, -1.72)

func _inspect_rect() -> Rect2:
	return Rect2(INSPECT_AT.x - INSPECT_SIZE.x * 0.5, INSPECT_AT.z - INSPECT_SIZE.y * 0.5, INSPECT_SIZE.x, INSPECT_SIZE.y)

## What stands on the shopkeeper's side, behind the counters, as floor_blocks gives it.
func staff_blocks() -> Array:
	var out := [Rect2(-HALF_WIDTH, -COUNTER_DEPTH * 0.5, HALF_WIDTH + TILL_END, COUNTER_DEPTH), _inspect_rect(),
		Vector3(STOOL_AT.x, STOOL_AT.z, 0.11), Vector3(LAMP_AT.x, LAMP_AT.z, 0.13)]
	if expansion < 2:
		out.append(Vector3(2.55, 0.25, 0.19))      # the pedestal at the right-hand end
	else:
		out.append(Rect2(WING_RIGHT - 0.3, -COUNTER_DEPTH * 0.5, 0.6, COUNTER_DEPTH))
	if upgrades.sidecases.visible:
		for side in [-1.0, 1.0]:
			out.append(Rect2((HALF_WIDTH - 0.17) * side - 0.16, 1.4 if side < 0.0 and bench_corner else -0.15, 0.32, 1.2))
	if phone:
		out.append(Rect2(CORNER_CASE.x - 0.36, CORNER_CASE.z - 0.16, 0.72, 0.32))
	return out

func _group(title: String) -> Node3D:
	var g := Node3D.new()
	g.name = title
	add_child(g)
	return g

## An object from shop.glb at a place, or the stand-in shape.
func _put(holder: Node3D, object: String, at: Vector3, turn := 0.0, stand_in := Callable(), scaled := 1.0) -> Node3D:
	var node := Assets.make("shop", object)
	if node != null:
		Assets.paint(node)
	elif stand_in.is_valid():
		node = stand_in.call()
	if node == null:
		return null
	var pivot := Node3D.new()
	pivot.name = object
	pivot.position = at
	pivot.rotation.y = turn
	pivot.scale = Vector3.ONE * scaled
	pivot.add_child(node)
	holder.add_child(pivot)
	return pivot

func _lights() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#1c120b")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#e8c8a4")
	env.ambient_light_energy = 0.55
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	# Evening sun, a cool fill, and candlelight over the floor and the counters.
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-48, -28, 0)
	key.light_color = Color("#ffdcab")
	key.light_energy = 0.95
	add_child(key)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-22, 145, 0)
	fill.light_color = Color("#a9b4e8")
	fill.light_energy = 0.28
	add_child(fill)
	for spot in [[Vector3(0.1, 1.9, -0.7), 1.1, 4.2], [Vector3(-2.3, 1.5, -2.0), 0.8, 2.2], [Vector3(2.5, 1.5, -2.0), 0.8, 2.2]]:
		var warm := OmniLight3D.new()
		warm.position = spot[0]
		warm.light_color = Color("#ffb060")
		warm.light_energy = spot[1]
		warm.omni_range = spot[2]
		add_child(warm)

# ---------------- walls and floor ----------------

func _pattern(a: Color, b: Color, kind: String) -> ImageTexture:
	var image := Image.create(64, 64, true, Image.FORMAT_RGB8)
	for y in 64:
		for x in 64:
			var c := a
			if kind == "parquet":
				# Blocks of planks, alternately across and along.
				var across := (x < 32) == (y < 32)
				var plank := int((y % 32 if across else x % 32) / 8.0)
				c = a.lerp(b, [0.0, 0.55, 0.2, 0.75][plank])
				if (y if across else x) % 8 == 0 or x % 32 == 0 or y % 32 == 0:
					c = b.darkened(0.18)
			elif kind == "planks":
				# Long boards, four across, each its own shade, with a grain and staggered ends.
				var board := x / 16
				var grain := 0.5 + 0.5 * sin(y * 0.3 + board * 2.1 + 1.4 * sin(x * 1.9))
				c = a.lerp(b, [0.1, 0.62, 0.34, 0.8][board]).lerp(b.darkened(0.2), grain * 0.16)
				if x % 16 == 0 or (y + board * 23) % 64 == 0:
					c = b.darkened(0.45)
			elif kind == "boards":
				c = a.lerp(b, 0.5 + 0.5 * sin(y * 0.2 + (x / 16) * 1.7))
				if x % 16 == 0:
					c = b.darkened(0.4)
				elif x % 16 == 1:
					c = a.lightened(0.12)
			elif kind == "marble":
				# White squares with soft grey veins and a fine gold line between them.
				var u := x * TAU / 64.0
				var v := y * TAU / 64.0
				var vein := absf(sin((u + v) * 0.5 + 0.55 * sin(u - v) + 0.2 * sin(u * 3.0 + v)))
				c = a.lerp(b, clampf(1.0 - vein * 7.0, 0.0, 1.0) * 0.4)
				c = c.lerp(b, 0.22 if (x < 32) != (y < 32) else 0.0)
				if x % 32 == 0 or y % 32 == 0:
					c = Color("#d9b45c")
			elif kind == "damask":
				var d := absi(x % 32 - 16) + absi(y % 32 - 16)
				var e := absi((x + 16) % 32 - 16) + absi((y + 16) % 32 - 16)
				c = b if (d <= 9 and d >= 6) or d <= 2 or e <= 4 else a
			elif kind == "checker":
				c = a if (x < 32) == (y < 32) else b
				if x % 32 == 0 or y % 32 == 0:
					c = c.darkened(0.08)
			else:
				c = b if x % 32 < 14 else a
				# A small diamond between the stripes.
				if absi(x % 32 - 23) + absi(y % 32 - 16) <= 3:
					c = b.darkened(0.06)
			image.set_pixel(x, y, c)
	image.generate_mipmaps()
	return ImageTexture.create_from_image(image)

func _patterned(texture: Texture2D, scale_by: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = texture
	m.roughness = 0.9
	m.uv1_triplanar = true
	m.uv1_world_triplanar = true
	m.uv1_scale = Vector3.ONE * scale_by
	return m

## A one-sided upright wall panel facing +Z before turning. Seen from behind it is not there, so a
## camera outside the room looks straight in.
func _panel(holder: Node3D, width: float, height: float, at: Vector3, turn: float, material: Material) -> void:
	var quad := QuadMesh.new()
	quad.size = Vector2(width, height)
	var mi := Assets.mesh_node(quad, material, at)
	mi.rotation.y = turn
	holder.add_child(mi)

func _shell() -> void:
	# Each size of shop has its own floor, wallpaper and lower wall.
	_styled = {
		"floor": [
			_patterned(_pattern(Color("#7a4c2a"), Color("#5a3419"), "planks"), 1.5),
			_patterned(_pattern(Color("#7c4a26"), Color("#4e2b14"), "parquet"), 1.5),
			_patterned(_pattern(Color("#d9cdb0"), Color("#5f7a68"), "marble"), 0.85),
		],
		"paper": [
			_patterned(_pattern(Color("#2f5640"), Color("#41704f"), "damask"), 1.8),
			_patterned(_pattern(Color("#5e211d"), Color("#7a322a"), "damask"), 1.8),
			_patterned(_pattern(Color("#1f2f4a"), Color("#8a7440"), "damask"), 1.8),
		],
		"low": [_patterned(_pattern(Color("#6b4325"), Color("#55331a"), "boards"), 1.6),
			_patterned(_pattern(Color("#573319"), Color("#432510"), "boards"), 1.6),
			_patterned(_pattern(Color("#4a2c18"), Color("#341c0c"), "boards"), 1.6)],
	}
	var floor_mesh := PlaneMesh.new()
	floor_mesh.size = Vector2(HALF_WIDTH * 2.0, 8.6)
	add_child(Assets.mesh_node(floor_mesh, _styled.floor[0], Vector3(0, 0, BACK + 4.3)))
	var paper: Material = _styled.paper[0]
	var teal: Material = _styled.low[0]
	var gold := Assets.flat(Color("#c8943c"), 0.35, false, 0.08)

	# Back wall, with a hole for the door. [x from, x to, y from, y to]
	var left := DOOR_X - 0.34
	var right := DOOR_X + 0.34
	for piece in [[-HALF_WIDTH, left, 0.0, HEIGHT], [right, HALF_WIDTH, 0.0, HEIGHT], [left, right, 1.31, HEIGHT]]:
		var x0: float = piece[0]
		var x1: float = piece[1]
		var y0: float = piece[2]
		var y1: float = piece[3]
		var low := minf(y1, 0.55)
		if y0 < low:
			_panel(self, x1 - x0, low - y0, Vector3((x0 + x1) * 0.5, (y0 + low) * 0.5, BACK), 0.0, teal)
			back_decor.add_child(Assets.box(Vector3(x1 - x0, 0.035, 0.03), Color("#c8943c"), Vector3((x0 + x1) * 0.5, low, BACK + 0.012)))
		if y1 > low:
			var base := maxf(y0, low)
			_panel(self, x1 - x0, y1 - base, Vector3((x0 + x1) * 0.5, (base + y1) * 0.5, BACK), 0.0, paper)
	# The street seen through the open door.
	_panel(self, 1.8, 2.0, Vector3(DOOR_X, 0.9, BACK - 0.75), 0.0, Assets.flat(Color("#e8a865"), 1.0, true))
	_panel(self, 1.8, 0.5, Vector3(DOOR_X, 0.2, BACK - 0.74), 0.0, Assets.flat(Color("#5a4630"), 1.0, true))

	for side in [-1.0, 1.0]:
		var turn: float = -side * PI / 2.0
		var length := FRONT - BACK
		var mid := (FRONT + BACK) * 0.5
		_panel(self, length, HEIGHT - 0.55, Vector3(HALF_WIDTH * side, 0.55 + (HEIGHT - 0.55) * 0.5, mid), turn, paper)
		_panel(self, length, 0.55, Vector3(HALF_WIDTH * side, 0.275, mid), turn, teal)
		add_child(Assets.box(Vector3(0.03, 0.035, length), Color("#c8943c"), Vector3((HALF_WIDTH - 0.012) * side, 0.55, mid)))

	# The wall behind the cashier: only there when looked at from inside.
	_panel(front_decor, HALF_WIDTH * 2.0, HEIGHT - 0.55, Vector3(0, 0.55 + (HEIGHT - 0.55) * 0.5, FRONT), PI, paper)
	_panel(front_decor, HALF_WIDTH * 2.0, 0.55, Vector3(0, 0.275, FRONT), PI, teal)
	front_decor.add_child(Assets.mesh_node(_box_mesh(Vector3(HALF_WIDTH * 2.0, 0.035, 0.03)), gold, Vector3(0, 0.55, FRONT - 0.012)))

func _box_mesh(size: Vector3) -> BoxMesh:
	var m := BoxMesh.new()
	m.size = size
	return m

# ---------------- counters ----------------

## A stand-in glass counter. front: which way the glass front looks (+1 = +Z).
func _counter_shape() -> Node3D:
	var n := Node3D.new()
	var wood := Color("#6e4425")
	n.add_child(Assets.box(Vector3(1.2, 0.2, 0.42), wood, Vector3(0, 0.1, 0)))
	n.add_child(Assets.box(Vector3(1.19, 0.03, 0.4), Color("#6a1c1c"), Vector3(0, 0.23, 0)))
	for x in [-0.585, 0.585]:
		for z in [-0.195, 0.195]:
			n.add_child(Assets.box(Vector3(0.03, 0.27, 0.03), Color("#c8943c"), Vector3(x, 0.335, z)))
	n.add_child(Assets.mesh_node(_box_mesh(Vector3(1.17, 0.012, 0.4)), Assets.flat(Color(0.8, 0.93, 1.0, 0.16), 0.05), Vector3(0, 0.473, 0)))
	for z in [-0.205, 0.205]:
		n.add_child(Assets.box(Vector3(1.2, 0.022, 0.022), Color("#c8943c"), Vector3(0, 0.468, z)))
	return n

func _counters() -> void:
	var local_slots := []
	var given = Assets.anchor("counter_main", "slots")
	if given is Array:
		for s in given:
			local_slots.append(Assets.vec(s))
	if local_slots.is_empty():
		for z in [-0.085, 0.085]:
			for x in [-0.38, 0.0, 0.38]:
				local_slots.append(Vector3(x, 0.262, z))
	for x in MODULES:
		if x < 1.0:
			_put(self, "counter_main", Vector3(x, 0, 0), 0.0, _counter_shape)
		else:
			var start: float = x - 0.6
			var short := _put(self, "counter_main", Vector3((start + TILL_END) * 0.5, 0, 0), 0.0, _counter_shape)
			short.scale.x = (TILL_END - start) / 1.2
	# Jewelry goes in the middle case first, then left, then right (the register stands over that one).
	for x in [0.0, -1.2, 1.2]:
		var here := []
		for s in local_slots:
			here.append(Vector3(x, 0, 0) + (s as Vector3))
		# Fill from the middle of the case outward, the row nearer the player first.
		here.sort_custom(func(a, b): return a.z - absf(a.x - x) * 0.1 > b.z - absf(b.x - x) * 0.1)
		slots.append_array(here)
	_put(_small_left, "counter_end", Vector3(-1.875, 0, 0))
	# Counters down both side walls, glass toward the room.
	for side in [-1.0, 1.0]:
		var face: float = -side * PI / 2.0
		var at := Vector3((HALF_WIDTH - 0.24) * side, 0, -0.95)
		_put(self, "counter_main", at, face, _counter_shape)
		for i in 2:
			_jewel(self, ["necklace_stand", "watch_cushion", "earring_stand", "bracelet_cushion"][i * 2 + int(maxf(side, 0.0))],
				at + Vector3(0, 0.282, i * 0.5 - 0.25), face, i)

## A display piece that cannot be clicked.
func _jewel(holder: Node3D, object: String, at: Vector3, turn: float, index: int) -> void:
	var stones := [Color("#e0452a"), Color("#5aa6f0"), Color("#b7c23a"), Color("#d8f0ff"), Color("#ffb52e")]
	var colour: Color = stones[(index + _rng.randi()) % stones.size()]
	var node := Assets.make("shop", object)
	if node != null:
		Assets.paint(node, {"stone": colour})
	else:
		node = Node3D.new()
		node.add_child(Assets.cylinder(0.045, 0.055, 0.02, Color("#6a1c1c"), Vector3(0, 0.01, 0)))
		node.add_child(Assets.ball(0.028, colour, Vector3(0, 0.045, 0)))
	node.position = at
	node.rotation.y = turn
	holder.add_child(node)

# ---------------- the inspection counter ----------------

## Its own piece of furniture, in other colours than the purchase counter: a teal cabinet with a
## velvet top, a lamp, a loupe on a stand and the tray (goods.gd keeps the tray, for its physics).
func _inspect_counter() -> void:
	var n := _group("InspectCounter")
	n.position = INSPECT_AT
	var wide := INSPECT_SIZE.x
	var deep := INSPECT_SIZE.y
	var top := COUNTER_TOP
	var teal := Color("#2c5f43")
	var gold := Color("#e0aa45")
	var ink := Color("#2a1a10")
	n.add_child(Assets.box(Vector3(wide - 0.03, 0.05, deep - 0.03), ink, Vector3(0, 0.025, 0), 0.005))
	n.add_child(Assets.box(Vector3(wide - 0.05, top - 0.075, deep - 0.05), teal, Vector3(0, 0.05 + (top - 0.075) * 0.5, 0), 0.007))
	for x in [-wide * 0.5 + 0.035, wide * 0.5 - 0.035]:
		for z in [-deep * 0.5 + 0.035, deep * 0.5 - 0.035]:
			n.add_child(Assets.box(Vector3(0.035, top - 0.04, 0.035), gold, Vector3(x, (top - 0.04) * 0.5 + 0.01, z), 0.004))
	n.add_child(Assets.box(Vector3(wide, 0.028, deep), gold, Vector3(0, top - 0.02, 0), 0.005))
	n.add_child(Assets.box(Vector3(wide - 0.04, 0.008, deep - 0.04), Color("#3c1512"), Vector3(0, top - 0.004, 0)))

	# A plaque with a magnifying glass on both faces: what is done here.
	for face in [1.0, -1.0]:
		var z: float = face * (deep * 0.5 - 0.022)
		n.add_child(Assets.box(Vector3(0.46, 0.2, 0.012), Color("#f0e0b8"), Vector3(0, 0.25, z), 0.006))
		var ring := Assets.torus(0.026, 0.039, ink, Vector3(-0.014, 0.283, z + face * 0.008))
		ring.rotation.x = PI / 2.0
		n.add_child(ring)
		var handle := Assets.box(Vector3(0.052, 0.016, 0.01), ink, Vector3(0.033, 0.247, z + face * 0.008), 0.003)
		handle.rotation.z = -face * 0.7
		n.add_child(handle)
		var words := Label3D.new()
		words.text = "APPRAISALS"
		words.font_size = 64
		words.pixel_size = 0.41 / (10.0 * 40.0)
		words.modulate = ink
		words.outline_size = 0
		words.double_sided = false
		words.position = Vector3(0, 0.19, z + face * 0.008)
		words.rotation.y = 0.0 if face > 0.0 else PI
		n.add_child(words)

	# The lamp at the far left corner, leaning over the tray.
	var at := Vector3(-wide * 0.5 + 0.055, top, -0.13)
	n.add_child(Assets.cylinder(0.028, 0.036, 0.016, gold, at + Vector3(0, 0.008, 0), 0.004))
	n.add_child(Assets.cylinder(0.008, 0.008, 0.2, gold, at + Vector3(0, 0.11, 0)))
	var arm := Assets.cylinder(0.008, 0.008, 0.1, gold, at + Vector3(0.04, 0.22, 0.008))
	arm.rotation.z = -1.1
	n.add_child(arm)
	var shade := Assets.cylinder(0.02, 0.058, 0.058, Color("#b5382f"), at + Vector3(0.096, 0.228, 0.016), 0.006)
	shade.rotation.z = 0.35
	n.add_child(shade)
	var bulb := Assets.ball(0.026, Color("#fff1b0"), at + Vector3(0.103, 0.2, 0.017))
	bulb.material_override = Assets.flat(Color("#fff1b0"), 0.3, true)
	n.add_child(bulb)

	# The loupe, standing ready on the right.
	var stand := Vector3(wide * 0.5 - 0.075, top, -0.07)
	n.add_child(Assets.cylinder(0.032, 0.04, 0.012, ink, stand + Vector3(0, 0.006, 0), 0.004))
	n.add_child(Assets.cylinder(0.007, 0.007, 0.07, gold, stand + Vector3(0, 0.045, 0)))
	var rim := Assets.torus(0.038, 0.052, gold, stand + Vector3(0, 0.125, 0), 0.2)
	rim.rotation.x = PI / 2.0
	n.add_child(rim)
	var lens := Assets.cylinder(0.04, 0.04, 0.008, Color("#e8a865"), stand + Vector3(0, 0.125, 0))
	lens.material_override = Assets.flat(Color(0.75, 0.9, 1.0, 0.4), 0.05)
	lens.rotation.x = PI / 2.0
	n.add_child(lens)

# ---------------- register ----------------

func _register_shape() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(0.36, 0.09, 0.3), Color("#9c2f2a"), Vector3(0, 0.045, 0), 0.006))
	n.add_child(Assets.box(Vector3(0.3, 0.09, 0.14), Color("#9c2f2a"), Vector3(0, 0.13, -0.06), 0.006))
	for row in 3:
		for col in 4:
			n.add_child(Assets.box(Vector3(0.038, 0.016, 0.03), Color("#f0e0b8"), Vector3(-0.078 + col * 0.052, 0.098, 0.035 + row * 0.04)))
	n.add_child(Assets.box(Vector3(0.21, 0.1, 0.03), Color("#2a1a10"), Vector3(0, 0.23, -0.04), 0.006))
	return n

func _register() -> void:
	_has_register = Assets.make_exists("shop", "register")
	register = _put(self, "register", REGISTER_AT, 0.0, _register_shape)
	drawer = _drawer()
	register.add_child(drawer)
	drawer_closed = drawer.position
	var screen: Dictionary = _plane("screen", Vector3(0, 0.23, -0.022), Vector3(0, 0, 1), 0.19, 0.08)
	var display: Dictionary = _plane("display", Vector3(0, 0.23, -0.058), Vector3(0, 0, -1), 0.19, 0.08)
	# The keys and screen must face the cashier (+Z); turn the whole register round if it was built the other way.
	if (screen.normal as Vector3).z < 0.0:
		register.rotation.y = PI
		register_faces_cashier = false
		push_warning("register asset faces -Z; turned it round")
	_screen_width = screen.width
	_display_width = display.width
	screen_label = _readout(screen)
	display_label = _readout(display)
	show_total("NICE ROCKS")
	var reader := _put(self, "card_reader", Vector3(1.22, COUNTER_TOP, -0.09), PI, func():
		var n := Node3D.new()
		var body := Assets.box(Vector3(0.085, 0.022, 0.13), Color("#2a1a10"), Vector3(0, 0.014, 0))
		n.add_child(body)
		n.add_child(Assets.box(Vector3(0.06, 0.006, 0.05), Color("#8fe3d6"), Vector3(0, 0.028, -0.025)))
		return n)
	if reader != null:
		reader.name = "CardReader"

## The till's drawer, in the register's own frame (where it sits is closed; it slides toward +Z).
## Built here, not taken from shop.glb, so that it holds the same American bills and
## coins as the drawer that opens on the screen (cashdrawer/).
func _drawer() -> Node3D:
	var n := Node3D.new()
	n.name = "register_drawer"
	var plum := Color("#5c3a21")
	var wood := Color("#45270f")
	n.add_child(Assets.box(Vector3(0.26, 0.053, 0.014), plum, Vector3(0, 0.0365, 0.139), 0.004))
	var handle := Assets.cylinder(0.0065, 0.0065, 0.08, Color("#e0aa45"), Vector3(0, 0.037, 0.152))
	handle.rotation.z = PI / 2.0
	n.add_child(handle)
	n.add_child(Assets.box(Vector3(0.254, 0.006, 0.234), wood, Vector3(0, 0.013, 0.017)))
	for x in [-0.123, 0.123]:
		n.add_child(Assets.box(Vector3(0.008, 0.038, 0.234), wood, Vector3(x, 0.031, 0.017)))
	n.add_child(Assets.box(Vector3(0.254, 0.038, 0.008), wood, Vector3(0, 0.031, -0.096)))
	# Five compartments, a little stack of each bill under its clip, and the coins in front.
	var values := [5000, 2000, 1000, 500, 100]
	for i in 5:
		var x := -0.094 + i * 0.047
		if i > 0:
			n.add_child(Assets.box(Vector3(0.004, 0.028, 0.176), wood, Vector3(x - 0.0235, 0.028, -0.009)))
		for k in 3:
			var bill := Bills.note(values[i], 0.004, Vector2(0.1, 0.04))
			bill.rotation.y = PI / 2.0
			bill.position = Vector3(x + (k - 1) * 0.001, 0.019 + k * 0.0055, 0.026 - k * 0.003)
			n.add_child(bill)
		n.add_child(Assets.box(Vector3(0.042, 0.005, 0.016), Color("#fbf5dc"), Vector3(x, 0.036, 0.008)))
	n.add_child(Assets.box(Vector3(0.246, 0.028, 0.004), wood, Vector3(0, 0.028, 0.081)))
	var coins := [25, 10, 5, 1]
	var heaps := Node3D.new()
	n.add_child(heaps)
	for i in 4:
		var x := -0.092 + i * 0.0613
		if i > 0:
			n.add_child(Assets.box(Vector3(0.004, 0.028, 0.05), wood, Vector3(x - 0.0307, 0.028, 0.107)))
		for k in 4:
			var coin := Bills.coin(coins[i])
			coin.position = Vector3(x + [-0.008, 0.008, -0.002, 0.003][k], 0.0185 + k * 0.0045, 0.107 + [0.004, -0.004, -0.003, 0.002][k])
			heaps.add_child(coin)
	Assets.weld(heaps)
	return n

func _plane(anchor_name: String, centre: Vector3, normal: Vector3, width: float, height: float) -> Dictionary:
	var out := {"center": centre, "normal": normal, "width": width, "height": height}
	var a = Assets.anchor("register", anchor_name)
	if a is Dictionary:
		out.center = Assets.vec(a.get("center", a.get("centre", a.get("pos"))), centre)
		out.normal = Assets.vec(a.get("normal"), normal).normalized()
		out.width = float(a.get("width", width))
		out.height = float(a.get("height", height))
	return out

## Lit lettering lying on a screen of the register.
func _readout(plane: Dictionary) -> Label3D:
	var z: Vector3 = plane.normal
	var x := Vector3.UP.cross(z).normalized()
	var y := z.cross(x)
	# The asset has its own screen glass; the stand-in gets a dark one.
	if not _has_register:
		var back := Assets.mesh_node(_box_mesh(Vector3(plane.width, plane.height, 0.002)), Assets.flat(Color("#1d3b3a"), 0.4, true))
		back.transform = Transform3D(Basis(x, y, z), plane.center + z * 0.001)
		register.add_child(back)
	var label := Label3D.new()
	label.transform = Transform3D(Basis(x, y, z), plane.center + z * 0.0035)
	label.font_size = 48
	label.outline_size = 0
	label.modulate = Color("#8dffd9")
	label.double_sided = false
	label.no_depth_test = false
	register.add_child(label)
	return label

func show_total(text: String) -> void:
	for pair in [[screen_label, _screen_width], [display_label, _display_width]]:
		var label: Label3D = pair[0]
		var width: float = pair[1]
		label.text = text
		# Fit the line to the screen.
		var letters := maxi(4, text.length())
		label.pixel_size = minf(width * 0.92 / (letters * 29.0), 0.0009)

# ---------------- door and decor ----------------

func _door() -> void:
	_put(back_decor, "door_frame", Vector3(DOOR_X, 0, BACK + 0.02), 0.0, func():
		var n := Node3D.new()
		for x in [-0.36, 0.36]:
			n.add_child(Assets.box(Vector3(0.07, 1.4, 0.08), Color("#c8943c"), Vector3(x, 0.7, 0), 0.006))
		n.add_child(Assets.box(Vector3(0.8, 0.09, 0.09), Color("#c8943c"), Vector3(0, 1.39, 0), 0.006))
		return n)
	var leaf := Assets.make("shop", "door")
	var width := 0.66
	var reach := 1.0       # which way the leaf runs from its hinge
	if leaf != null:
		Assets.paint(leaf)
		var box := Assets.bounds(leaf)
		width = box.size.x
		reach = 1.0 if box.get_center().x >= 0.0 else -1.0
	else:
		leaf = Node3D.new()
		leaf.add_child(Assets.box(Vector3(width, 1.33, 0.04), Color("#5e2a16"), Vector3(width * 0.5, 0.665, 0), 0.006))
		leaf.add_child(Assets.box(Vector3(width * 0.66, 0.5, 0.05), Color("#e8a865"), Vector3(width * 0.5, 0.94, 0)))
		leaf.add_child(Assets.ball(0.028, Color("#e0aa45"), Vector3(width * 0.85, 0.66, 0.04)))
	door = Node3D.new()
	door.position = Vector3(DOOR_X - width * 0.5 * reach, 0, BACK + 0.01)
	var hinge = Assets.anchor("door_frame", "hinge")
	if hinge != null:
		door.position.x = DOOR_X + Assets.vec(hinge).x
	door.set_meta("swing", reach)
	door.add_child(leaf)
	add_child(door)
	_put(back_decor, "bell", Vector3(DOOR_X + 0.24, 1.5, BACK + 0.09), 0.0, func():
		return Assets.cylinder(0.015, 0.055, 0.075, Color("#e0aa45")))

## open: 0 shut, 1 wide open (outward, away from the room).
func set_door(open: float) -> void:
	door.rotation.y = 1.7 * open * float(door.get_meta("swing"))

func _decor() -> void:
	# Tall vitrines against the back wall and jewels inside them.
	_case(back_decor, Vector3(-2.3, 0, BACK + 0.17), 0.0, 1.0, 0)
	_case(back_decor, Vector3(0.28, 0, BACK + 0.17), 0.0, 1.0, 2)
	_case(back_decor, Vector3(2.76, 0, BACK + 0.14), 0.0, 0.72, 4)
	# Two arched windows on the back wall, right of the middle, with candles in brackets round about.
	_outside = Assets.mesh_node(QuadMesh.new(), _evening(), Vector3(1.66, 1.06, BACK + 0.008))
	(_outside.mesh as QuadMesh).size = Vector2(1.6, 1.0)
	back_decor.add_child(_outside)
	for x in WINDOWS:
		_aisle(back_decor, "shop_window", Vector3(x, 0.62, BACK + 0.012), 0.0, 0.54)
	for x in [-1.75, -0.3, 0.86, 2.62]:
		_aisle(back_decor, "shop_sconce", Vector3(x, 1.12, BACK + 0.012), 0.0, 0.5)
	_aisle(back_decor, "shop_clock", Vector3(-1.5, 1.33, BACK + 0.012), 0.0, 0.42)
	_painting = _rock_shelf()
	back_decor.add_child(_painting)
	# The side walls: hangings, the shop's bills and more candles; on the counters under them a pot of
	# something green and a gumball machine.
	for side in [-1.0, 1.0]:
		var turn: float = -side * PI / 2.0
		var wall: float = (HALF_WIDTH - 0.012) * side
		_aisle(self, "shop_tapestry", Vector3(wall, 1.62, -0.95), turn, 0.55)
		_aisle(self, "shop_poster_a" if side < 0.0 else "shop_poster_c", Vector3(wall, 1.12, -1.75), turn, 0.5)
		_aisle(self, "shop_poster_b" if side < 0.0 else "shop_poster_d", Vector3(wall, 1.12, 1.75), turn, 0.5)
		for k in 2:
			_poster_words(POSTERS[k + (0 if side < 0.0 else 2)], Vector3(wall - side * 0.03, 1.12, [-1.75, 1.75][k]), turn)
		for z in [-0.28, 1.2]:
			_aisle(self, "shop_sconce", Vector3(wall, 1.12, z), turn, 0.5)
	_aisle(self, "shop_cauldron", Vector3(-HALF_WIDTH + 0.24, COUNTER_TOP, -0.95), PI / 2.0, 0.3)
	_aisle(self, "shop_gumball", Vector3(HALF_WIDTH - 0.24, COUNTER_TOP, -0.95), -PI / 2.0, 0.36)

	# The shop's name, high on the back wall.
	_plain_sign = _sign(Color("#5a1a16"), Color("#3a1408"))
	back_decor.add_child(_plain_sign)

	for side in [-1.0, 1.0]:
		_put(back_decor, "pillar", Vector3((HALF_WIDTH - 0.09) * side, 0, BACK + 0.09), 0.0, func():
			var n := Node3D.new()
			n.add_child(Assets.cylinder(0.07, 0.07, 2.4, Color("#f0e0b8"), Vector3(0, 1.2, 0), 0.006))
			n.add_child(Assets.cylinder(0.1, 0.1, 0.08, Color("#c8943c"), Vector3(0, 0.04, 0)))
			n.add_child(Assets.cylinder(0.1, 0.1, 0.08, Color("#c8943c"), Vector3(0, 2.4, 0)))
			return n)
		_pedestal(_small_left if side < 0.0 else _small, Vector3(2.55 * side, 0, 0.25), "tiara_stand" if side < 0.0 else "necklace_stand", int(side + 2))

	_put(self, "lamp_floor", LAMP_AT, 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.1, 0.13, 0.04, Color("#2a1a10"), Vector3(0, 0.02, 0)))
		n.add_child(Assets.cylinder(0.015, 0.015, 1.3, Color("#c8943c"), Vector3(0, 0.66, 0)))
		var shade := Assets.cylinder(0.11, 0.19, 0.22, Color("#ffe3a8"), Vector3(0, 1.36, 0), 0.006)
		shade.material_override = Assets.flat(Color("#ffe3a8"), 0.6, false, 0.6)
		n.add_child(shade)
		return n)

	# Behind the cashier.
	for x in [-1.9, 0.0, 1.9]:
		if x == 0.0:
			_aisle(front_decor, "shop_hearth", Vector3(0, 0, FRONT - 0.15), PI, 0.5)
		else:
			_put(front_decor, "shelf", Vector3(x, 1.1, FRONT - 0.09), PI,
				func(): return Assets.box(Vector3(0.7, 0.035, 0.18), Color("#6e4425"), Vector3.ZERO, 0.006))
			for i in 2:
				_jewel(front_decor, "ring_box" if i == 0 else "necklace_stand", Vector3(x - 0.16 + i * 0.32, 1.12, FRONT - 0.11), PI, i)
	_aisle(front_decor, "shop_crates", Vector3(-1.15, 0, FRONT - 0.17), PI, 0.4)
	_aisle(front_decor, "shop_sacks", Vector3(1.1, 0, FRONT - 0.2), PI, 0.4)
	_put(front_decor, "case_wall", Vector3(-2.45, 0, FRONT - 0.17), PI, _vitrine_shape)
	_put(front_decor, "case_wall", Vector3(2.45, 0, FRONT - 0.17), PI, _vitrine_shape)
	_put(self, "stool", STOOL_AT, 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.11, 0.11, 0.05, Color("#9c2f2a"), Vector3(0, 0.27, 0), 0.006))
		n.add_child(Assets.cylinder(0.02, 0.05, 0.25, Color("#c8943c"), Vector3(0, 0.125, 0)))
		return n)

## A piece of the MMO's own furniture (assets/aisle/), or nothing if it is not there.
func _aisle(holder: Node3D, object: String, at: Vector3, turn: float, scaled: float) -> void:
	var node := Assets.aisle(object)
	if node == null:
		return
	node.transform = Transform3D(Basis(Vector3.UP, turn).scaled(Vector3.ONE * scaled), at) * node.transform
	holder.add_child(node)

func _poster_words(text: String, at: Vector3, turn: float) -> void:
	var words := Label3D.new()
	words.text = text
	words.font = Style.font(Style.TITLE)
	words.font_size = 48
	words.pixel_size = 0.00075
	words.modulate = Color("#4a1610")
	words.outline_size = 0
	words.double_sided = false
	words.position = at
	words.rotation.y = turn
	add_child(words)

## What is outside: a sunset over Brindlemarket, and Grubb, the Warden of Two Rocks, going from the one to the
## other and back, for ever.
func _evening() -> ShaderMaterial:
	var shader := Shader.new()
	shader.code = """
shader_type spatial;
render_mode unshaded;
varying vec2 at;
float disc(vec2 p, vec2 c, vec2 r) { return 1.0 - smoothstep(0.94, 1.06, length((p - c) / r)); }
void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xy; }
void fragment() {
	// Only inside the two arches.
	float x = min(abs(at.x - 1.28), abs(at.x - 2.04));
	if (x > 0.31 || at.y < 0.6 || (at.y > 1.2 && length(vec2(x, at.y - 1.2)) > 0.31)) discard;
	vec3 c = mix(vec3(0.98, 0.56, 0.22), vec3(0.42, 0.20, 0.36), smoothstep(0.8, 1.5, at.y));
	c = mix(c, vec3(1.0, 0.88, 0.62), disc(at, vec2(2.13, 1.27), vec2(0.07)));
	float hill = 0.84 + 0.05 * sin(at.x * 5.0) + 0.02 * sin(at.x * 13.0);
	c = mix(c, vec3(0.30, 0.16, 0.20), 1.0 - smoothstep(hill, hill + 0.008, at.y));
	vec3 dark = vec3(0.12, 0.07, 0.07);
	c = mix(c, dark, 1.0 - smoothstep(0.72, 0.728, at.y));
	c = mix(c, dark, max(disc(at, vec2(1.17, 0.73), vec2(0.075, 0.06)), disc(at, vec2(1.2, 0.77), vec2(0.045, 0.05))));
	c = mix(c, dark, max(disc(at, vec2(2.16, 0.73), vec2(0.07, 0.075)), disc(at, vec2(2.12, 0.74), vec2(0.06, 0.04))));
	// Half a minute there, half a minute back, with a good long look at each.
	float t = fract(TIME / 60.0);
	float go = t < 0.5 ? smoothstep(0.06, 0.44, t) : 1.0 - smoothstep(0.56, 0.94, t);
	float way = t < 0.5 ? 1.0 : -1.0;
	float moving = step(0.06, mod(t, 0.5)) * step(mod(t, 0.5), 0.44);
	vec2 g = vec2(mix(1.3, 2.0, go), 0.73 + 0.008 * abs(sin(TIME * 5.0)) * moving);
	float body = max(disc(at, g + vec2(0.0, 0.085), vec2(0.045, 0.06)), disc(at, g + vec2(0.035 * way, 0.15), vec2(0.03, 0.032)));
	float step_by = 0.02 * sin(TIME * 5.0) * moving;
	body = max(body, max(disc(at, g + vec2(step_by, 0.02), vec2(0.014, 0.035)), disc(at, g + vec2(-step_by, 0.02), vec2(0.014, 0.035))));
	body = max(body, disc(at, g + vec2(0.05 * way, 0.07), vec2(0.012, 0.04)));
	ALBEDO = mix(c, dark, body);
}
"""
	var m := ShaderMaterial.new()
	m.shader = shader
	return m

## Two rocks on a shelf of their own. The Warden of Two Rocks sold them to the shop, and visits them.
func _rock_shelf() -> Node3D:
	var n := Node3D.new()
	n.position = Vector3(-2.3, 1.32, BACK)
	n.add_child(Assets.box(Vector3(0.62, 0.03, 0.17), Color("#6e4425"), Vector3(0, 0, 0.085)))
	for x in [-0.24, 0.24]:
		n.add_child(Assets.box(Vector3(0.025, 0.08, 0.12), Color("#45270f"), Vector3(x, -0.05, 0.06)))
	_aisle(n, "rock_a", Vector3(-0.15, 0.02, 0.09), 0.4, 0.075)
	_aisle(n, "rock_b", Vector3(0.15, 0.017, 0.09), -0.5, 0.075)
	n.add_child(Assets.box(Vector3(0.26, 0.07, 0.012), Color("#c8943c"), Vector3(0, -0.055, 0.172)))
	var words := Label3D.new()
	words.text = "NICE ROCK"
	words.font = Style.font(Style.TITLE)
	words.font_size = 48
	words.pixel_size = 0.21 / (9.0 * 34.0)
	words.modulate = Color("#24150c")
	words.outline_size = 0
	words.double_sided = false
	words.position = Vector3(0, -0.055, 0.18)
	n.add_child(words)
	return n

## A wall vitrine with a few jewels on its shelves.
## most: how many pieces at the most; shapes: which to set out.
func _case(holder: Node3D, at: Vector3, turn: float, scaled: float, first: int, most := 3,
		shapes := ["necklace_stand", "tiara_stand", "earring_stand", "ring_box", "bracelet_cushion", "watch_cushion"]) -> void:
	var case := _put(holder, "case_wall", at, turn, _vitrine_shape, scaled)
	var local_slots = Assets.anchor("case_wall", "slots")
	if not (local_slots is Array) or local_slots.is_empty():
		local_slots = [[-0.37, 0.73, 0.01], [0.0, 0.73, 0.01], [0.37, 0.73, 0.01], [-0.37, 0.38, 0.01], [0.0, 0.38, 0.01], [0.37, 0.38, 0.01]]
	var put := 0
	for i in local_slots.size():
		# Every other place on the shelves, so it does not look crammed (and draws less).
		if i % 2 == (0 if i < 3 else 1) and put < most:
			_jewel(case, shapes[(i + first) % shapes.size()], Assets.vec(local_slots[i]), 0.0, i + first)
			put += 1

func _vitrine_shape() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(1.15, 0.4, 0.3), Color("#6e4425"), Vector3(0, 0.2, 0), 0.007))
	n.add_child(Assets.box(Vector3(1.15, 0.72, 0.03), Color("#6a1c1c"), Vector3(0, 0.77, -0.135)))
	for y in [0.45, 0.78]:
		n.add_child(Assets.box(Vector3(1.11, 0.02, 0.26), Color("#d9f0ff"), Vector3(0, y, 0)))
	for x in [-0.565, 0.565]:
		n.add_child(Assets.box(Vector3(0.03, 0.75, 0.3), Color("#c8943c"), Vector3(x, 0.77, 0)))
	n.add_child(Assets.box(Vector3(1.18, 0.06, 0.32), Color("#c8943c"), Vector3(0, 1.17, 0), 0.007))
	return n

func _painting_shape() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(0.46, 0.36, 0.035), Color("#c8943c"), Vector3(0, 0.18, 0), 0.006))
	n.add_child(Assets.box(Vector3(0.4, 0.3, 0.045), Color("#e8a865"), Vector3(0, 0.18, 0)))
	n.add_child(Assets.ball(0.06, Color("#e0452a"), Vector3(0.03, 0.17, 0.005)))
	return n

## The name board. Text goes on the asset's sign_board.
func _sign(board: Color, ink: Color) -> Node3D:
	var holder := Node3D.new()
	holder.position = Vector3(0.28, 1.2, BACK + 0.19)
	var node := Assets.make("shop", "sign_board")
	var at := Vector3(0, 0.15, 0.03)
	var width := 0.98
	if node != null:
		Assets.paint(node, {} if board != Color("#e0aa45") else {"wood_trim": board.darkened(0.2)})
		var face = Assets.anchor("sign_board", "face")
		if face is Dictionary:
			at = Assets.vec(face.get("centre", face.get("center")), at) + Vector3(0, 0, 0.004)
			width = float(face.get("width", width))
	else:
		node = Assets.box(Vector3(1.1, 0.3, 0.04), board, Vector3(0, 0.15, 0), 0.008)
		width = 1.0
	holder.add_child(node)
	var label := Label3D.new()
	label.text = "BLING OF THE DAMNED"
	label.font = Style.font(Style.TITLE)
	label.font_size = 96
	label.pixel_size = width * 0.86 / (19.0 * 66.0)
	label.modulate = ink
	label.outline_size = 0
	label.double_sided = false
	label.position = at
	holder.add_child(label)
	return holder

# ---------------- upgrades ----------------

func _upgrades() -> void:
	var plants: Node3D = upgrades.plants
	for side in [-1.0, 1.0]:
		_aisle(plants, "shop_plant", Vector3(2.7 * side, 0, -1.92), side, 0.62)
	_put(plants, "plant_small", Vector3(-1.68, COUNTER_TOP, -0.02), 0.0, func(): return _plant_shape(0.28))

	_put(upgrades.rug, "rug", Vector3(-0.3, 0.004, -1.2), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.box(Vector3(1.9, 0.006, 1.2), Color("#7c1f1f"), Vector3(0, 0.003, 0)))
		n.add_child(Assets.box(Vector3(1.66, 0.008, 0.98), Color("#c8943c"), Vector3(0, 0.004, 0)))
		n.add_child(Assets.box(Vector3(1.5, 0.01, 0.84), Color("#8e2c26"), Vector3(0, 0.005, 0)))
		return n)

	# Right of the shop's name and low enough to clear the bar along the top of a desktop screen.
	_put(upgrades.chandelier, "chandelier", Vector3(1.1, 1.49, -1.9), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.008, 0.008, 0.4, Color("#c8943c"), Vector3(0, -0.2, 0)))
		var ring := Assets.torus(0.24, 0.28, Color("#c8943c"), Vector3(0, -0.45, 0), 0.2)
		n.add_child(ring)
		for i in 8:
			var a := i * TAU / 8.0
			var drop := Assets.ball(0.03, Color("#fff1c4"), Vector3(cos(a) * 0.26, -0.5, sin(a) * 0.26))
			drop.material_override = Assets.flat(Color("#fff1c4"), 0.1, false, 0.9)
			n.add_child(drop)
		return n, 0.8)

	var gold_sign := _sign(Color("#e0aa45"), Color("#5a1a16"))
	for i in 7:
		var bulb := Assets.ball(0.022, Color("#fff6c8"), Vector3(-0.45 + i * 0.15, 0.3, 0.05))
		bulb.material_override = Assets.flat(Color("#fff6c8"), 0.2, false, 1.0)
		gold_sign.add_child(bulb)
	upgrades.goldsign.add_child(gold_sign)

	var cases: Node3D = upgrades.sidecases
	for side in [-1.0, 1.0]:
		var face: float = -side * PI / 2.0
		var at := Vector3((HALF_WIDTH - 0.17) * side, 0, 0.45)
		var case := _put(cases, "case_wall", at, face, _vitrine_shape)
		if side < 0.0:
			_wall_case_left = case
		for i in 3:
			_jewel(case, ["tiara_stand", "necklace_stand", "watch_cushion"][i], Vector3((i - 1) * 0.37, 0.73, 0.01), 0.0, i)
		var pedestal := _put(cases, "case_round", _floor_case(side), 0.0, func():
			var n := Node3D.new()
			n.add_child(Assets.cylinder(0.13, 0.17, 0.5, Color("#6e4425"), Vector3(0, 0.25, 0), 0.006))
			n.add_child(Assets.cylinder(0.17, 0.17, 0.035, Color("#c8943c"), Vector3(0, 0.51, 0)))
			return n)
		_jewel(pedestal, "tiara_stand", Vector3(0, 0.54, 0), 0.0, 3)

	_put(upgrades.awning, "awning", Vector3(1.66, 1.34, BACK + 0.2), 0.0, func():
		var n := Node3D.new()
		for i in 7:
			var stripe := Assets.box(Vector3(0.14, 0.022, 0.3), Color("#9c2f2a") if i % 2 == 0 else Color("#f0e0b8"), Vector3(-0.42 + i * 0.14, 0.08, 0.12))
			stripe.rotation.x = 0.55
			n.add_child(stripe)
		return n)

func _plant_shape(size: float) -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.cylinder(0.15, 0.11, 0.24, Color("#9a5a32"), Vector3(0, 0.12, 0), 0.007))
	for i in 7:
		var a := i * 2.4
		var r := 0.11 if i > 0 else 0.0
		n.add_child(Assets.ball(0.13, Color("#3fae5a").darkened(0.12 * (i % 3)),
			Vector3(cos(a) * r, 0.34 + (i % 3) * 0.1, sin(a) * r), 0.007))
	n.scale = Vector3.ONE * size
	return n

# ---------------- things that physics objects rest on ----------------

func _static_box(size: Vector3, at: Vector3, layer := 1) -> void:
	var body := StaticBody3D.new()
	body.collision_layer = layer
	body.collision_mask = 0
	var shape := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = size
	shape.shape = s
	body.add_child(shape)
	body.position = at
	add_child(body)

func _statics() -> void:
	# An unseen lip along both edges of the counter top, so coins and notes stay up there.
	# [left end, width] of the purchase counter and of the inspection counter.
	for run in [[-1.8, 1.8 + TILL_END], [INSPECT_AT.x - INSPECT_SIZE.x * 0.5, INSPECT_SIZE.x]]:
		var middle: float = run[0] + run[1] * 0.5
		for z in [-0.235, 0.235]:
			_static_box(Vector3(run[1], 0.075, 0.02), Vector3(middle, COUNTER_TOP + 0.02, z), 16)
		_static_box(Vector3(run[1], COUNTER_TOP, COUNTER_DEPTH), Vector3(middle, COUNTER_TOP * 0.5, 0))
	_static_box(Vector3(8, 0.2, 8), Vector3(0, -0.1, -0.5))
	_static_box(Vector3(0.3, 0.1, 0.26), REGISTER_AT + Vector3(0, 0.05, -0.01))

# ---------------- fewer draw calls ----------------

## Everything that never moves is welded into one mesh per material (and per group that is shown or
## hidden together).
func _batch_all() -> void:
	var skip := [door, register, front_decor, back_decor, _small, _wider, _grand, _small_left, _wider_left]
	var back_groups := [_wider_back, _bunting, _grand_back, _phone_back]
	skip.append(_phone)
	skip.append_array(upgrades.values())
	Assets.weld(self, skip)
	Assets.weld(front_decor)
	Assets.weld(back_decor, [_plain_sign, _painting, _outside] + back_groups)
	Assets.weld(_painting)
	Assets.weld(_plain_sign)
	for g in upgrades.values() + [_small, _wider, _grand, _small_left, _wider_left, _phone_left] + back_groups:
		Assets.weld(g)
	Assets.weld(_phone, [_phone_left])

# ---------------- an upright screen ----------------

func _phone_extras() -> void:
	var stands := ["necklace_stand", "watch_cushion", "earring_stand", "bracelet_cushion", "tiara_stand", "ring_box"]
	for i in SIDE_CASES.size():
		var at: Vector3 = SIDE_CASES[i][0]
		var face: float = SIDE_CASES[i][1]
		var holder := _phone_left if at.x < 0.0 else _phone
		var case := _put(holder, "counter_main", at, face, _counter_shape)
		case.scale = Vector3(SIDE_CASE_SIZE.y / 1.2, 1.0, SIDE_CASE_SIZE.x / COUNTER_DEPTH)
		_jewel(holder, stands[(i * 2 + 1) % stands.size()], at + Vector3(0, 0.282, 0), face, i)
	var corner := _put(_phone, "counter_main", CORNER_CASE, 0.0, _counter_shape)
	corner.scale.x = 0.6
	for j in 2:
		_jewel(_phone, stands[(j + 2) % stands.size()], CORNER_CASE + Vector3((j - 0.5) * 0.3, 0.282, 0), 0.0, j)

	# The walls carry on up, with a second row of cases and a few things above them.
	var paper: Material = _styled.paper[0]
	var rise := WALL_TOP - HEIGHT
	_panel(_phone_back, HALF_WIDTH * 2.0, rise, Vector3(0, HEIGHT + rise * 0.5, BACK), 0.0, paper)
	for side in [-1.0, 1.0]:
		_panel(_phone_back, FRONT - BACK, rise, Vector3(HALF_WIDTH * side, HEIGHT + rise * 0.5, (FRONT + BACK) * 0.5),
			-side * PI / 2.0, paper)
	var gold := Color("#c8943c")
	var i := 0
	for row in [1.8, 2.94]:
		for x in [-1.98, -0.84, 0.3, 1.44, 2.58]:
			# Two pieces each, the lighter shapes: they are small up here, and a phone draws them all.
			_case(_phone_back, Vector3(x, row, BACK + 0.14), 0.0, 0.8, i, 2, ["ring_box", "bracelet_cushion", "watch_cushion"])
			i += 1
		_phone_back.add_child(Assets.box(Vector3(HALF_WIDTH * 2.0, 0.06, 0.05), gold, Vector3(0, row + 1.05, BACK + 0.03), 0.006))
	for x in [-1.4, 0.3, 2.0]:
		_put(_phone_back, "painting", Vector3(x, 4.2, BACK + 0.03), 0.0, _painting_shape)

# ---------------- the bigger shops ----------------

## 1 the corner shop, 2 a wider floor, 3 the grand gallery.
func set_expansion(level: int) -> void:
	expansion = clampi(level, 1, 3)
	_small.visible = expansion < 2
	set_cutting(cutting)
	_wider.visible = expansion >= 2
	_wider_back.visible = expansion >= 2
	_bunting.visible = expansion == 2     # the grand gallery's gold cornice takes its place
	_grand.visible = expansion >= 3
	_grand_back.visible = expansion >= 3
	_painting.visible = expansion < 3     # the cornice runs where it hung
	for entry in _restyle:
		(entry[0] as MeshInstance3D).material_override = _styled[entry[1]][expansion - 1]

func _find_styled(node: Node) -> void:
	if node is MeshInstance3D and node.mesh != null:
		for kind in _styled:
			if node.material_override == _styled[kind][0]:
				_restyle.append([node, kind])
	for child in node.get_children():
		_find_styled(child)

func _pedestal(holder: Node3D, at: Vector3, object: String, index: int) -> void:
	var pedestal := _put(holder, "case_round", at, 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.13, 0.17, 0.5, Color("#6e4425"), Vector3(0, 0.25, 0), 0.006))
		n.add_child(Assets.cylinder(0.17, 0.17, 0.035, Color("#c8943c"), Vector3(0, 0.51, 0)))
		return n)
	var on_top = Assets.anchor("case_round", "slots")
	var spot := Vector3(0, 0.54, 0)
	if on_top is Array and not on_top.is_empty():
		spot = Assets.vec(on_top[0], spot)
	_jewel(pedestal, object, spot, 0.0, index)

func _expansions() -> void:
	var gold := Color("#c8943c")
	var stands := ["necklace_stand", "tiara_stand", "earring_stand", "bracelet_cushion"]
	# Size 2: the front counters run further along, more cases, bunting and wall lamps.
	for side in [-1.0, 1.0]:
		# The right-hand wing is shorter and further out: the inspection counter stands there.
		var middle: float = -2.34 if side < 0.0 else WING_RIGHT
		var holder := _wider_left if side < 0.0 else _wider
		var wing := _put(holder, "counter_main", Vector3(middle, 0, 0), 0.0, _counter_shape)
		wing.scale.x = 0.9 if side < 0.0 else 0.5
		var jewels := 4 if side < 0.0 else 2
		for i in jewels:
			_jewel(holder, stands[(i + int(side + 1)) % 4], Vector3(middle + (i - (jewels - 1) * 0.5) * 0.26, 0.262, 0.02), 0.0, i)
		# Wall lamps either side of the name.
		var lamp_x: float = 0.28 + 0.7 * side
		_wider_back.add_child(Assets.box(Vector3(0.035, 0.09, 0.05), gold, Vector3(lamp_x, 1.1, BACK + 0.03), 0.005))
		var shade := Assets.cylinder(0.035, 0.065, 0.09, Color("#fff1c4"), Vector3(lamp_x, 1.2, BACK + 0.08), 0.005)
		shade.material_override = Assets.flat(Color("#fff1c4"), 0.5, false, 0.9)
		_wider_back.add_child(shade)
	_pedestal(_wider_back, Vector3(-0.43, 0, BACK + 0.32), "tiara_stand", 1)
	_pedestal(_wider_back, Vector3(1.04, 0, BACK + 0.32), "necklace_stand", 3)
	# Bunting strung along the back wall.
	var flags := [Color("#a32a2a"), Color("#e0aa45"), Color("#2f8f5b"), Color("#5c3a21")]
	for i in 26:
		var x := -2.9 + i * 0.232
		var sag := absf(sin(i * PI / 6.5)) * 0.07
		var flag := Assets.cylinder(0.055, 0.0, 0.1, flags[i % 4], Vector3(x, 1.63 - sag, BACK + 0.05))
		(flag.mesh as CylinderMesh).radial_segments = 3
		flag.scale.z = 0.25
		_bunting.add_child(flag)

	# Size 3: a red carpet, gold columns and cornice, gems along the walls and two more chandeliers.
	_grand.add_child(Assets.box(Vector3(0.78, 0.003, 2.3), gold, Vector3(-0.66, 0.0015, -1.43)))
	_grand.add_child(Assets.box(Vector3(0.66, 0.004, 2.3), Color("#b8263f"), Vector3(-0.66, 0.002, -1.43)))
	# The columns flank the door and the middle case, clear of the clock and the wall lamps.
	for x in COLUMNS_X:
		_grand_back.add_child(Assets.cylinder(0.052, 0.06, 1.5, Color("#f6f1ea"), Vector3(x, 0.75, BACK + 0.08), 0.006))
		for y in [0.04, 0.12, 1.42, 1.5]:
			_grand_back.add_child(Assets.cylinder(0.085, 0.085, 0.05, gold, Vector3(x, y, BACK + 0.08), 0.005))
	_grand_back.add_child(Assets.box(Vector3(HALF_WIDTH * 2.0, 0.09, 0.05), gold, Vector3(0, 1.58, BACK + 0.03), 0.006))
	for side in [-1.0, 1.0]:
		_grand.add_child(Assets.box(Vector3(0.05, 0.09, FRONT - BACK), gold, Vector3((HALF_WIDTH - 0.03) * side, 1.58, (FRONT + BACK) * 0.5), 0.006))
		_case(_grand, Vector3((HALF_WIDTH - 0.17) * side, 0, -2.0), -side * PI / 2.0, 0.8, 1)
		# A chandelier over each side of the floor.
		var at := Vector3(1.75 if side > 0.0 else -1.3, 1.5, -1.5)
		_grand_back.add_child(Assets.cylinder(0.006, 0.006, 0.5, gold, at + Vector3(0, 0.25, 0)))
		_grand_back.add_child(Assets.torus(0.15, 0.18, gold, at, 0.2))
		for i in 6:
			var a := i * TAU / 6.0
			var drop := Assets.ball(0.026, Color("#fff1c4"), at + Vector3(cos(a) * 0.165, -0.05, sin(a) * 0.165))
			drop.material_override = Assets.flat(Color("#fff1c4"), 0.1, false, 0.9)
			(drop.mesh as SphereMesh).radial_segments = 8
			(drop.mesh as SphereMesh).rings = 4
			_grand_back.add_child(drop)
	for i in 14:
		var gem := Assets.ball(0.028, [Color("#e0452a"), Color("#5aa6f0"), Color("#b7c23a"), Color("#d8f0ff")][i % 4], Vector3(-2.73 + i * 0.42, 1.58, BACK + 0.065))
		(gem.mesh as SphereMesh).radial_segments = 6
		(gem.mesh as SphereMesh).rings = 2
		_grand_back.add_child(gem)
