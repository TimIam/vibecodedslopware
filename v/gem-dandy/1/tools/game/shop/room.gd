extends Node3D
## The shop itself: walls, floor, the glass counters all round, the register, the door, decor, light,
## and the things bought as upgrades. Uses assets/shop.glb, with plain shapes where something is missing.

const Assets = preload("res://shop/assets.gd")

const HALF_WIDTH := 3.2
const BACK := -2.6
const FRONT := 1.6
const HEIGHT := 3.0
const COUNTER_TOP := 0.48
const COUNTER_DEPTH := 0.42
const MODULES := [-1.2, 0.0, 1.2]
const REGISTER_AT := Vector3(0.74, COUNTER_TOP, 0.0)
const DOOR_X := -0.95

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

var _screen_width := 0.16
var _display_width := 0.12
var _has_register := false
var _plain_sign: Node3D
var _rng := RandomNumberGenerator.new()

func build() -> void:
	_rng.seed = 41
	front_decor = _group("FrontDecor")
	back_decor = _group("BackDecor")
	for id in ["plants", "rug", "chandelier", "goldsign", "sidecases", "awning"]:
		var g := _group("Up_" + id)
		g.visible = false
		upgrades[id] = g
	_lights()
	_shell()
	_counters()
	_register()
	_door()
	_decor()
	_upgrades()
	_statics()
	_batch_all()

func set_upgrades(ids: Array) -> void:
	for id in upgrades:
		upgrades[id].visible = id in ids
	_plain_sign.visible = not ("goldsign" in ids)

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
	env.background_color = Color("#f6d7c8")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#ffe9e2")
	env.ambient_light_energy = 0.5
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-48, -28, 0)
	key.light_color = Color("#fff0d6")
	key.light_energy = 0.82
	add_child(key)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-22, 145, 0)
	fill.light_color = Color("#d9ccff")
	fill.light_energy = 0.28
	add_child(fill)
	var warm := OmniLight3D.new()
	warm.position = Vector3(0.1, 1.9, -0.7)
	warm.light_color = Color("#ffd29a")
	warm.light_energy = 0.45
	warm.omni_range = 3.6
	add_child(warm)

# ---------------- walls and floor ----------------

func _pattern(a: Color, b: Color, kind: String) -> ImageTexture:
	var image := Image.create(64, 64, true, Image.FORMAT_RGB8)
	for y in 64:
		for x in 64:
			var c := a
			if kind == "checker":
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
	var floor_mesh := PlaneMesh.new()
	floor_mesh.size = Vector2(HALF_WIDTH * 2.0, 8.6)
	add_child(Assets.mesh_node(floor_mesh, _patterned(_pattern(Color("#e0a878"), Color("#cd9064"), "checker"), 1.35),
		Vector3(0, 0, BACK + 4.3)))
	var paper := _patterned(_pattern(Color("#f8cdc6"), Color("#f2bcba"), "stripes"), 1.6)
	var teal := Assets.flat(Color("#3f918c"), 0.85)
	var gold := Assets.flat(Color("#eab552"), 0.35, false, 0.08)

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
			add_child(Assets.box(Vector3(x1 - x0, 0.035, 0.03), Color("#eab552"), Vector3((x0 + x1) * 0.5, low, BACK + 0.012)))
		if y1 > low:
			var base := maxf(y0, low)
			_panel(self, x1 - x0, y1 - base, Vector3((x0 + x1) * 0.5, (base + y1) * 0.5, BACK), 0.0, paper)
	# The street seen through the open door.
	_panel(self, 1.8, 2.0, Vector3(DOOR_X, 0.9, BACK - 0.75), 0.0, Assets.flat(Color("#bfe6f7"), 1.0, true))
	_panel(self, 1.8, 0.5, Vector3(DOOR_X, 0.2, BACK - 0.74), 0.0, Assets.flat(Color("#a9d68a"), 1.0, true))

	for side in [-1.0, 1.0]:
		var turn: float = -side * PI / 2.0
		var length := FRONT - BACK
		var mid := (FRONT + BACK) * 0.5
		_panel(self, length, HEIGHT - 0.55, Vector3(HALF_WIDTH * side, 0.55 + (HEIGHT - 0.55) * 0.5, mid), turn, paper)
		_panel(self, length, 0.55, Vector3(HALF_WIDTH * side, 0.275, mid), turn, teal)
		add_child(Assets.box(Vector3(0.03, 0.035, length), Color("#eab552"), Vector3((HALF_WIDTH - 0.012) * side, 0.55, mid)))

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
	var wood := Color("#9b5b45")
	n.add_child(Assets.box(Vector3(1.2, 0.2, 0.42), wood, Vector3(0, 0.1, 0)))
	n.add_child(Assets.box(Vector3(1.19, 0.03, 0.4), Color("#7a2f62"), Vector3(0, 0.23, 0)))
	for x in [-0.585, 0.585]:
		for z in [-0.195, 0.195]:
			n.add_child(Assets.box(Vector3(0.03, 0.27, 0.03), Color("#eab552"), Vector3(x, 0.335, z)))
	n.add_child(Assets.mesh_node(_box_mesh(Vector3(1.17, 0.012, 0.4)), Assets.flat(Color(0.8, 0.93, 1.0, 0.16), 0.05), Vector3(0, 0.473, 0)))
	for z in [-0.205, 0.205]:
		n.add_child(Assets.box(Vector3(1.2, 0.022, 0.022), Color("#eab552"), Vector3(0, 0.468, z)))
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
		_put(self, "counter_main", Vector3(x, 0, 0), 0.0, _counter_shape)
	# Jewelry goes in the middle case first, then left, then right (the register stands over that one).
	for x in [0.0, -1.2, 1.2]:
		var here := []
		for s in local_slots:
			here.append(Vector3(x, 0, 0) + (s as Vector3))
		# Fill from the middle of the case outward, the row nearer the player first.
		here.sort_custom(func(a, b): return a.z - absf(a.x - x) * 0.1 > b.z - absf(b.x - x) * 0.1)
		slots.append_array(here)
	for side in [-1.0, 1.0]:
		_put(self, "counter_end", Vector3(1.875 * side, 0, 0))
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
	var stones := [Color("#e8486f"), Color("#4a7cf0"), Color("#27b77a"), Color("#d8f0ff"), Color("#ffb52e")]
	var colour: Color = stones[(index + _rng.randi()) % stones.size()]
	var node := Assets.make("shop", object)
	if node != null:
		Assets.paint(node, {"stone": colour})
	else:
		node = Node3D.new()
		node.add_child(Assets.cylinder(0.045, 0.055, 0.02, Color("#7a2f62"), Vector3(0, 0.01, 0)))
		node.add_child(Assets.ball(0.028, colour, Vector3(0, 0.045, 0)))
	node.position = at
	node.rotation.y = turn
	holder.add_child(node)

# ---------------- register ----------------

func _register_shape() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(0.36, 0.09, 0.3), Color("#e86d8a"), Vector3(0, 0.045, 0), 0.006))
	n.add_child(Assets.box(Vector3(0.3, 0.09, 0.14), Color("#e86d8a"), Vector3(0, 0.13, -0.06), 0.006))
	for row in 3:
		for col in 4:
			n.add_child(Assets.box(Vector3(0.038, 0.016, 0.03), Color("#fff6ea"), Vector3(-0.078 + col * 0.052, 0.098, 0.035 + row * 0.04)))
	n.add_child(Assets.box(Vector3(0.21, 0.1, 0.03), Color("#3b2346"), Vector3(0, 0.23, -0.04), 0.006))
	return n

func _register() -> void:
	_has_register = Assets.make_exists("shop", "register")
	register = _put(self, "register", REGISTER_AT, 0.0, _register_shape)
	drawer = _put(register, "register_drawer", Vector3.ZERO, 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.box(Vector3(0.3, 0.045, 0.26), Color("#5a3a52"), Vector3(0, 0.035, 0.012)))
		n.add_child(Assets.box(Vector3(0.09, 0.015, 0.02), Color("#ffc531"), Vector3(0, 0.035, 0.15)))
		return n)
	var drawer_anchor = Assets.anchor("register_drawer", "closed")
	if drawer_anchor != null:
		drawer.position = Assets.vec(drawer_anchor)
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
	show_total("GEM DANDY")
	var reader := _put(self, "card_reader", Vector3(1.22, COUNTER_TOP, -0.09), PI, func():
		var n := Node3D.new()
		var body := Assets.box(Vector3(0.085, 0.022, 0.13), Color("#3b2346"), Vector3(0, 0.014, 0))
		n.add_child(body)
		n.add_child(Assets.box(Vector3(0.06, 0.006, 0.05), Color("#8fe3d6"), Vector3(0, 0.028, -0.025)))
		return n)
	if reader != null:
		reader.name = "CardReader"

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
			n.add_child(Assets.box(Vector3(0.07, 1.4, 0.08), Color("#eab552"), Vector3(x, 0.7, 0), 0.006))
		n.add_child(Assets.box(Vector3(0.8, 0.09, 0.09), Color("#eab552"), Vector3(0, 1.39, 0), 0.006))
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
		leaf.add_child(Assets.box(Vector3(width, 1.33, 0.04), Color("#b2586f"), Vector3(width * 0.5, 0.665, 0), 0.006))
		leaf.add_child(Assets.box(Vector3(width * 0.66, 0.5, 0.05), Color("#bfe6f7"), Vector3(width * 0.5, 0.94, 0)))
		leaf.add_child(Assets.ball(0.028, Color("#ffc531"), Vector3(width * 0.85, 0.66, 0.04)))
	door = Node3D.new()
	door.position = Vector3(DOOR_X - width * 0.5 * reach, 0, BACK + 0.01)
	var hinge = Assets.anchor("door_frame", "hinge")
	if hinge != null:
		door.position.x = DOOR_X + Assets.vec(hinge).x
	door.set_meta("swing", reach)
	door.add_child(leaf)
	add_child(door)
	_put(back_decor, "bell", Vector3(DOOR_X + 0.24, 1.5, BACK + 0.09), 0.0, func():
		return Assets.cylinder(0.015, 0.055, 0.075, Color("#ffc531")))

## open: 0 shut, 1 wide open (outward, away from the room).
func set_door(open: float) -> void:
	door.rotation.y = 1.7 * open * float(door.get_meta("swing"))

func _decor() -> void:
	# Tall vitrines against the back wall and jewels inside them.
	_case(back_decor, Vector3(-2.3, 0, BACK + 0.17), 0.0, 1.0, 0)
	_case(back_decor, Vector3(0.28, 0, BACK + 0.17), 0.0, 1.0, 2)
	_case(back_decor, Vector3(2.76, 0, BACK + 0.14), 0.0, 0.72, 4)
	# The big window on the back wall, right of the middle.
	_put(back_decor, "window_big", Vector3(1.66, 0.5, BACK + 0.038), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.box(Vector3(1.3, 0.92, 0.035), Color("#fff6ea"), Vector3(0, 0.46, 0), 0.006))
		n.add_child(Assets.box(Vector3(1.18, 0.82, 0.05), Color("#bfe6f7"), Vector3(0, 0.46, 0)))
		n.add_child(Assets.box(Vector3(0.025, 0.82, 0.06), Color("#fff6ea"), Vector3(0, 0.46, 0)))
		n.add_child(Assets.box(Vector3(1.18, 0.025, 0.06), Color("#fff6ea"), Vector3(0, 0.46, 0)))
		return n, 0.95)
	_put(back_decor, "clock", Vector3(-1.53, 1.0, BACK + 0.03), 0.0, func():
		var n := Node3D.new()
		var face := Assets.cylinder(0.12, 0.12, 0.035, Color("#fff6ea"), Vector3(0, 0.14, 0), 0.007)
		face.rotation.x = PI / 2.0
		n.add_child(face)
		n.add_child(Assets.box(Vector3(0.012, 0.09, 0.008), Color("#3b2346"), Vector3(0, 0.175, 0.024)))
		n.add_child(Assets.box(Vector3(0.065, 0.012, 0.008), Color("#3b2346"), Vector3(0.028, 0.14, 0.024)))
		return n)
	_put(back_decor, "painting", Vector3(-2.3, 1.38, BACK + 0.03), 0.0, _painting_shape)

	# The shop's name, high on the back wall.
	_plain_sign = _sign(Color("#8a4f68"), Color("#fff6ea"))
	back_decor.add_child(_plain_sign)

	for side in [-1.0, 1.0]:
		_put(self, "pillar", Vector3((HALF_WIDTH - 0.09) * side, 0, BACK + 0.09), 0.0, func():
			var n := Node3D.new()
			n.add_child(Assets.cylinder(0.07, 0.07, 2.4, Color("#fff6ea"), Vector3(0, 1.2, 0), 0.006))
			n.add_child(Assets.cylinder(0.1, 0.1, 0.08, Color("#eab552"), Vector3(0, 0.04, 0)))
			n.add_child(Assets.cylinder(0.1, 0.1, 0.08, Color("#eab552"), Vector3(0, 2.4, 0)))
			return n)
		var pedestal := _put(self, "case_round", Vector3(2.55 * side, 0, 0.25), 0.0, func():
			var n := Node3D.new()
			n.add_child(Assets.cylinder(0.13, 0.17, 0.5, Color("#9b5b45"), Vector3(0, 0.25, 0), 0.006))
			n.add_child(Assets.cylinder(0.17, 0.17, 0.035, Color("#eab552"), Vector3(0, 0.51, 0)))
			return n)
		var on_top = Assets.anchor("case_round", "slots")
		var spot := Vector3(0, 0.54, 0)
		if on_top is Array and not on_top.is_empty():
			spot = Assets.vec(on_top[0], spot)
		_jewel(pedestal, "tiara_stand" if side < 0.0 else "necklace_stand", spot, 0.0, int(side + 2))

	_put(self, "lamp_floor", Vector3(2.5, 0, 0.85), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.1, 0.13, 0.04, Color("#3b2346"), Vector3(0, 0.02, 0)))
		n.add_child(Assets.cylinder(0.015, 0.015, 1.3, Color("#eab552"), Vector3(0, 0.66, 0)))
		var shade := Assets.cylinder(0.11, 0.19, 0.22, Color("#ffe3a8"), Vector3(0, 1.36, 0), 0.006)
		shade.material_override = Assets.flat(Color("#ffe3a8"), 0.6, false, 0.6)
		n.add_child(shade)
		return n)

	# Behind the cashier.
	for x in [-1.9, 0.0, 1.9]:
		_put(front_decor, "shelf" if x != 0.0 else "painting", Vector3(x, 1.1 if x != 0.0 else 1.0, FRONT - 0.09), PI,
			(func(): return Assets.box(Vector3(0.7, 0.035, 0.18), Color("#9b5b45"), Vector3.ZERO, 0.006)) if x != 0.0 else _painting_shape)
		if x != 0.0:
			for i in 2:
				_jewel(front_decor, "ring_box" if i == 0 else "necklace_stand", Vector3(x - 0.16 + i * 0.32, 1.12, FRONT - 0.11), PI, i)
	_put(front_decor, "case_wall", Vector3(-2.45, 0, FRONT - 0.17), PI, _vitrine_shape)
	_put(front_decor, "case_wall", Vector3(2.45, 0, FRONT - 0.17), PI, _vitrine_shape)
	_put(self, "stool", Vector3(1.65, 0, 0.75), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.11, 0.11, 0.05, Color("#e86d8a"), Vector3(0, 0.27, 0), 0.006))
		n.add_child(Assets.cylinder(0.02, 0.05, 0.25, Color("#eab552"), Vector3(0, 0.125, 0)))
		return n)

## A wall vitrine with a few jewels on its shelves.
func _case(holder: Node3D, at: Vector3, turn: float, scaled: float, first: int) -> void:
	var case := _put(holder, "case_wall", at, turn, _vitrine_shape, scaled)
	var local_slots = Assets.anchor("case_wall", "slots")
	if not (local_slots is Array) or local_slots.is_empty():
		local_slots = [[-0.37, 0.73, 0.01], [0.0, 0.73, 0.01], [0.37, 0.73, 0.01], [-0.37, 0.38, 0.01], [0.0, 0.38, 0.01], [0.37, 0.38, 0.01]]
	var shapes := ["necklace_stand", "tiara_stand", "earring_stand", "ring_box", "bracelet_cushion", "watch_cushion"]
	for i in local_slots.size():
		# Every other place on the shelves, so it does not look crammed (and draws less).
		if i % 2 == (0 if i < 3 else 1):
			_jewel(case, shapes[(i + first) % shapes.size()], Assets.vec(local_slots[i]), 0.0, i + first)

func _vitrine_shape() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(1.15, 0.4, 0.3), Color("#9b5b45"), Vector3(0, 0.2, 0), 0.007))
	n.add_child(Assets.box(Vector3(1.15, 0.72, 0.03), Color("#7a2f62"), Vector3(0, 0.77, -0.135)))
	for y in [0.45, 0.78]:
		n.add_child(Assets.box(Vector3(1.11, 0.02, 0.26), Color("#d9f0ff"), Vector3(0, y, 0)))
	for x in [-0.565, 0.565]:
		n.add_child(Assets.box(Vector3(0.03, 0.75, 0.3), Color("#eab552"), Vector3(x, 0.77, 0)))
	n.add_child(Assets.box(Vector3(1.18, 0.06, 0.32), Color("#eab552"), Vector3(0, 1.17, 0), 0.007))
	return n

func _painting_shape() -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.box(Vector3(0.46, 0.36, 0.035), Color("#eab552"), Vector3(0, 0.18, 0), 0.006))
	n.add_child(Assets.box(Vector3(0.4, 0.3, 0.045), Color("#bfe6f7"), Vector3(0, 0.18, 0)))
	n.add_child(Assets.ball(0.06, Color("#e8486f"), Vector3(0.03, 0.17, 0.005)))
	return n

## The name board. Text goes on the asset's sign_board.
func _sign(board: Color, ink: Color) -> Node3D:
	var holder := Node3D.new()
	holder.position = Vector3(0.28, 1.2, BACK + 0.19)
	var node := Assets.make("shop", "sign_board")
	var at := Vector3(0, 0.15, 0.03)
	var width := 0.98
	if node != null:
		Assets.paint(node, {} if board != Color("#ffc531") else {"wood_trim": board.darkened(0.2)})
		var face = Assets.anchor("sign_board", "face")
		if face is Dictionary:
			at = Assets.vec(face.get("centre", face.get("center")), at) + Vector3(0, 0, 0.004)
			width = float(face.get("width", width))
	else:
		node = Assets.box(Vector3(1.1, 0.3, 0.04), board, Vector3(0, 0.15, 0), 0.008)
		width = 1.0
	holder.add_child(node)
	var label := Label3D.new()
	label.text = "GEM DANDY"
	label.font_size = 96
	label.pixel_size = width * 0.8 / (9.0 * 58.0)
	label.modulate = ink
	label.outline_size = 16
	label.outline_modulate = Color(0.23, 0.13, 0.25)
	label.double_sided = false
	label.position = at
	holder.add_child(label)
	return holder

# ---------------- upgrades ----------------

func _upgrades() -> void:
	var plants: Node3D = upgrades.plants
	for side in [-1.0, 1.0]:
		_put(plants, "plant_big", Vector3(2.7 * side, 0, -1.92), 0.0, func(): return _plant_shape(1.0))
	_put(plants, "plant_small", Vector3(-1.68, COUNTER_TOP, -0.02), 0.0, func(): return _plant_shape(0.28))

	_put(upgrades.rug, "rug", Vector3(-0.3, 0.004, -1.2), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.box(Vector3(1.9, 0.006, 1.2), Color("#b23a62"), Vector3(0, 0.003, 0)))
		n.add_child(Assets.box(Vector3(1.66, 0.008, 0.98), Color("#eab552"), Vector3(0, 0.004, 0)))
		n.add_child(Assets.box(Vector3(1.5, 0.01, 0.84), Color("#c9486e"), Vector3(0, 0.005, 0)))
		return n)

	_put(upgrades.chandelier, "chandelier", Vector3(0.75, 1.92, -1.6), 0.0, func():
		var n := Node3D.new()
		n.add_child(Assets.cylinder(0.008, 0.008, 0.4, Color("#eab552"), Vector3(0, -0.2, 0)))
		var ring := Assets.torus(0.24, 0.28, Color("#eab552"), Vector3(0, -0.45, 0), 0.2)
		n.add_child(ring)
		for i in 8:
			var a := i * TAU / 8.0
			var drop := Assets.ball(0.03, Color("#fff1c4"), Vector3(cos(a) * 0.26, -0.5, sin(a) * 0.26))
			drop.material_override = Assets.flat(Color("#fff1c4"), 0.1, false, 0.9)
			n.add_child(drop)
		return n)

	var gold_sign := _sign(Color("#ffc531"), Color("#fff1b0"))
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
		for i in 3:
			_jewel(case, ["tiara_stand", "necklace_stand", "watch_cushion"][i], Vector3((i - 1) * 0.37, 0.73, 0.01), 0.0, i)
		var pedestal := _put(cases, "case_round", Vector3(2.0 * side, 0, -1.65), 0.0, func():
			var n := Node3D.new()
			n.add_child(Assets.cylinder(0.13, 0.17, 0.5, Color("#9b5b45"), Vector3(0, 0.25, 0), 0.006))
			n.add_child(Assets.cylinder(0.17, 0.17, 0.035, Color("#eab552"), Vector3(0, 0.51, 0)))
			return n)
		_jewel(pedestal, "tiara_stand", Vector3(0, 0.54, 0), 0.0, 3)

	_put(upgrades.awning, "awning", Vector3(1.66, 1.34, BACK + 0.2), 0.0, func():
		var n := Node3D.new()
		for i in 7:
			var stripe := Assets.box(Vector3(0.14, 0.022, 0.3), Color("#e86d8a") if i % 2 == 0 else Color("#fff6ea"), Vector3(-0.42 + i * 0.14, 0.08, 0.12))
			stripe.rotation.x = 0.55
			n.add_child(stripe)
		return n)

func _plant_shape(size: float) -> Node3D:
	var n := Node3D.new()
	n.add_child(Assets.cylinder(0.15, 0.11, 0.24, Color("#d9744f"), Vector3(0, 0.12, 0), 0.007))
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
	for z in [-0.235, 0.235]:
		_static_box(Vector3(3.6, 0.075, 0.02), Vector3(0, COUNTER_TOP + 0.02, z), 16)
	_static_box(Vector3(8, 0.2, 8), Vector3(0, -0.1, -0.5))
	_static_box(Vector3(3.6, COUNTER_TOP, COUNTER_DEPTH), Vector3(0, COUNTER_TOP * 0.5, 0))
	_static_box(Vector3(0.3, 0.1, 0.26), REGISTER_AT + Vector3(0, 0.05, -0.01))

# ---------------- fewer draw calls ----------------

## Everything that never moves is welded into one mesh per material (and per group that is shown or
## hidden together).
func _batch_all() -> void:
	var skip := [door, register, front_decor, back_decor]
	skip.append_array(upgrades.values())
	_batch(self, skip)
	_batch(front_decor, [])
	_batch(back_decor, [_plain_sign])
	_batch(_plain_sign, [])
	for g in upgrades.values():
		_batch(g, [])

func _batch(holder: Node3D, skip: Array) -> void:
	var found := []     # [mesh instance, transform in holder space]
	var stack := []
	for child in holder.get_children():
		if child is Node3D and not skip.has(child):
			stack.append([child, (child as Node3D).transform])
	while not stack.is_empty():
		var entry: Array = stack.pop_back()
		var node: Node3D = entry[0]
		if node is MeshInstance3D and node.mesh != null:
			found.append(entry)
		for child in node.get_children():
			if child is Node3D:
				stack.append([child, (entry[1] as Transform3D) * (child as Node3D).transform])
	var groups := {}    # material -> [vertices, normals, indices]
	for entry in found:
		var mi: MeshInstance3D = entry[0]
		var t: Transform3D = entry[1]
		for i in mi.mesh.get_surface_count():
			var material: Material = mi.get_active_material(i)
			var arrays := mi.mesh.surface_get_arrays(i)
			var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
			if not groups.has(material):
				groups[material] = [PackedVector3Array(), PackedVector3Array(), PackedInt32Array()]
			var g: Array = groups[material]
			var base: int = g[0].size()
			g[0].append_array(t * points)
			g[1].append_array(Transform3D(t.basis.orthonormalized(), Vector3.ZERO) * (arrays[Mesh.ARRAY_NORMAL] as PackedVector3Array))
			var indices = arrays[Mesh.ARRAY_INDEX]
			if indices == null or indices.is_empty():
				for k in points.size():
					g[2].append(base + k)
			else:
				for k in indices:
					g[2].append(base + k)
	for entry in found:
		# Labels and other children of a mesh stay; only its triangles go.
		(entry[0] as MeshInstance3D).mesh = null
	for material in groups:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = groups[material][0]
		arrays[Mesh.ARRAY_NORMAL] = groups[material][1]
		arrays[Mesh.ARRAY_INDEX] = groups[material][2]
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.material_override = material
		holder.add_child(mi)
