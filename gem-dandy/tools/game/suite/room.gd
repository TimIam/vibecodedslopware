extends Node3D
## The private office, seen from the front: the owner's chair behind the desk, and whatever has been
## bought (data/suite.gd). Built from plain shapes, again from scratch each time something changes.
## It lives in the screen's own little world (suite/screen.gd), away from the shop.

const Assets = preload("res://shop/assets.gd")
const Shell = preload("res://shop/room.gd")
const Suite = preload("res://data/suite.gd")

const HALF := 1.75          # half the width
const BACK := -1.15         # the back wall
const FRONT := 1.0
const HIGH := 3.4           # taller than the picture ever shows
const TOP := 0.5            # the desk's top
const DESK := Vector2(1.16, 0.52)
const CHAIR_Z := -0.52
## What the camera looks at, and how much must be in the picture there: half a width and half a height.
const LOOK := Vector3(0, 0.78, -0.35)
const EYE := Vector3(0, 1.62, 2.75)
const SEEN := Vector2(1.9, 1.2)

const GOLD := Color("#eab552")
const BRIGHT := Color("#ffc531")
const INK := Color("#3b2346")
const CREAM := Color("#fff6ea")

var camera: Camera3D
var placed: Dictionary = {}      # id -> the node built for it (the slot items too)

var _still: Node3D               # welded after building
var _moving: Node3D
var _moves: Array = []           # {node, kind, phase, base}
var _time := 0.0

func _ready() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#2d1b36")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#ffe9e2")
	env.ambient_light_energy = 0.55
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-42, -26, 0)
	key.light_color = Color("#fff0d6")
	key.light_energy = 0.8
	add_child(key)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-18, 40, 0)
	fill.light_color = Color("#d9ccff")
	fill.light_energy = 0.3
	add_child(fill)
	camera = Camera3D.new()
	add_child(camera)
	camera.look_at_from_position(EYE, LOOK)
	camera.current = true

## Opens or closes the lens so the whole office is in a picture this many times wider than high.
func fit(aspect: float) -> void:
	var tall := maxf(SEEN.y, SEEN.x / maxf(0.2, aspect))
	camera.fov = clampf(rad_to_deg(2.0 * atan(tall / EYE.distance_to(LOOK))), 30.0, 100.0)

## Builds the office as it is now. `popped` hops into place.
func dress(suite: Dictionary, popped := "") -> void:
	for node in [_still, _moving]:
		if node != null:
			remove_child(node)
			node.queue_free()
	_still = Node3D.new()
	_still.name = "Still"
	add_child(_still)
	_moving = Node3D.new()
	_moving.name = "Moving"
	add_child(_moving)
	_moves.clear()
	placed.clear()
	var on := {}
	for slot in Suite.SLOTS:
		on[slot] = Suite.worn(suite, slot)
	_walls(on.walls)
	_floor(on.floor)
	_desk(on.desk)
	_chair(on.chair)
	for id in Suite.treasures(suite):
		call("_thing_" + id, _item(id))
	# Welded by material, except whatever was just bought, which has to hop on its own.
	var hop: Node3D = placed.get(popped)
	for holder: Node3D in _still.get_children():
		if holder != hop:
			Assets.weld(holder)
	if hop != null:
		var at := hop.position
		hop.scale = Vector3.ONE * 0.6
		hop.position = at + Vector3(0, 0.18, 0)
		var tween := hop.create_tween().set_parallel()
		tween.tween_property(hop, "scale", Vector3.ONE, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tween.tween_property(hop, "position", at, 0.5).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)

# ---------------------------------------------------------------- little helpers

## A holder for one thing that was bought, at a place on the floor or the desk.
func _item(id: String, at := Vector3.ZERO) -> Node3D:
	var n := Node3D.new()
	n.name = id
	n.position = at
	_still.add_child(n)
	placed[id] = n
	return n

func _add(holder: Node3D, node: Node3D, turn := Vector3.ZERO) -> Node3D:
	node.rotation = turn
	holder.add_child(node)
	return node

func _box(holder: Node3D, size: Vector3, colour: Color, at: Vector3, line := 0.006) -> MeshInstance3D:
	return _add(holder, Assets.box(size, colour, at, line))

func _cyl(holder: Node3D, top: float, bottom: float, height: float, colour: Color, at: Vector3, line := 0.0) -> MeshInstance3D:
	return _add(holder, Assets.cylinder(top, bottom, height, colour, at, line))

func _ball(holder: Node3D, radius: float, colour: Color, at: Vector3, line := 0.0) -> MeshInstance3D:
	return _add(holder, Assets.ball(radius, colour, at, line))

## Polished metal and jewels.
func _shine(node: MeshInstance3D, colour: Color, glow := 0.12) -> MeshInstance3D:
	node.material_override = Assets.flat(colour, 0.22, false, glow)
	return node

func _jewel(holder: Node3D, radius: float, colour: Color, at: Vector3) -> MeshInstance3D:
	var gem := _ball(holder, radius, colour, at)
	var mesh := gem.mesh as SphereMesh
	mesh.radial_segments = 6
	mesh.rings = 2
	return _shine(gem, colour, 0.3)

func _glass(holder: Node3D, node: MeshInstance3D, colour: Color) -> MeshInstance3D:
	node.material_override = Assets.flat(colour, 0.05)
	holder.add_child(node)
	return node

func _move(node: Node3D, kind: String, phase := 0.0) -> Node3D:
	_moves.append({"node": node, "kind": kind, "phase": phase, "base": node.position})
	return node

## A moving part of the thing held by `holder`: it goes beside the welded things, not among them.
func _part(holder: Node3D, at: Vector3) -> Node3D:
	var n := Node3D.new()
	n.position = holder.position + at
	_moving.add_child(n)
	return n

# ---------------------------------------------------------------- walls and floor

func _wall(holder: Node3D, material: Material, low: float, high: float) -> void:
	var sides := [[Vector3(HALF * 2.0, high - low, 0.06), Vector3(0, (low + high) * 0.5, BACK - 0.03)]]
	for x in [-HALF - 0.03, HALF + 0.03]:
		sides.append([Vector3(0.06, high - low, FRONT - BACK), Vector3(x, (low + high) * 0.5, (FRONT + BACK) * 0.5)])
	for s in sides:
		var panel := Assets.box(s[0], Color.WHITE, s[1])
		panel.material_override = material
		holder.add_child(panel)

func _rail(holder: Node3D, colour: Color, y: float, thick := 0.035) -> void:
	_box(holder, Vector3(HALF * 2.0, thick, 0.03), colour, Vector3(0, y, BACK + 0.015), 0.0)
	for x in [-HALF + 0.015, HALF - 0.015]:
		_box(holder, Vector3(0.03, thick, FRONT - BACK), colour, Vector3(x, y, (FRONT + BACK) * 0.5), 0.0)

func _walls(id: String) -> void:
	var n := _item(id)
	match id:
		"walls_cream":
			_wall(n, Assets.flat(Color("#f3dfc0"), 0.9), 0.0, HIGH)
			_rail(n, Color("#c79a68"), 0.08, 0.16)
		"walls_panel":
			_wall(n, Assets.flat(Color("#a86a42"), 0.7), 0.0, HIGH)
			for i in 15:
				_box(n, Vector3(0.012, HIGH, 0.008), Color("#8a5232"), Vector3(-HALF + 0.22 * (i + 0.5), HIGH * 0.5, BACK + 0.004), 0.0)
			_rail(n, GOLD, 0.78)
			_rail(n, Color("#7a4429"), 0.08, 0.16)
		"walls_damask":
			_wall(n, Shell._patterned(Shell._pattern(Color("#2e8f86"), Color("#48a89d"), "damask"), 2.4), 0.6, HIGH)
			_wall(n, Assets.flat(Color("#f6ecd9"), 0.85), 0.0, 0.6)
			_rail(n, GOLD, 0.6)
			_rail(n, GOLD, 2.2, 0.06)
		"walls_midnight":
			_wall(n, Shell._patterned(Shell._pattern(Color("#2a3466"), Color("#45518c"), "damask"), 2.2), 0.0, HIGH)
			_rail(n, BRIGHT, 0.1, 0.2)
			_rail(n, BRIGHT, 2.12, 0.08)
			for x in [-1.3, -0.46, 0.46, 1.3]:
				_shine(_cyl(n, 0.045, 0.05, 2.0, BRIGHT, Vector3(x, 1.1, BACK + 0.04)), Color("#e0a92e"), 0.05)
				_box(n, Vector3(0.14, 0.07, 0.1), GOLD, Vector3(x, 2.08, BACK + 0.05))
				_box(n, Vector3(0.14, 0.07, 0.1), GOLD, Vector3(x, 0.14, BACK + 0.05))
	# A window on the street and a calendar, whatever the walls are.
	var w := Vector3(0.86, 1.34, BACK + 0.02)
	_box(n, Vector3(0.62, 0.56, 0.03), CREAM, w)
	_box(n, Vector3(0.54, 0.48, 0.035), Color("#bfe6f7"), w, 0.0)
	_box(n, Vector3(0.54, 0.14, 0.038), Color("#a9d68a"), w + Vector3(0, -0.17, 0), 0.0)
	_box(n, Vector3(0.02, 0.48, 0.045), CREAM, w, 0.0)
	_box(n, Vector3(0.54, 0.02, 0.045), CREAM, w, 0.0)
	var c := Vector3(-0.72, 1.34, BACK + 0.02)
	_box(n, Vector3(0.24, 0.3, 0.02), CREAM, c)
	_box(n, Vector3(0.24, 0.07, 0.025), Color("#e8486f"), c + Vector3(0, 0.115, 0), 0.0)
	for i in 12:
		_box(n, Vector3(0.03, 0.03, 0.022), Color("#9aa3bd"), c + Vector3(-0.075 + (i % 4) * 0.05, 0.035 - (i / 4) * 0.055, 0), 0.0)

func _floor(id: String) -> void:
	var n := _item(id)
	var deep := FRONT - BACK + 0.8
	var mid := (FRONT + BACK) * 0.5 + 0.4
	var slab := Assets.box(Vector3(HALF * 2.0, 0.05, deep), Color.WHITE, Vector3(0, -0.025, mid))
	n.add_child(slab)
	match id:
		"floor_parquet":
			slab.material_override = Shell._patterned(Shell._pattern(Color("#d29a63"), Color("#a9653f"), "parquet"), 2.0)
		"floor_marble":
			slab.material_override = Shell._patterned(Shell._pattern(Color("#f6f1ea"), Color("#aeb4c6"), "marble"), 1.1)
		_:
			slab.material_override = Assets.flat(Color("#b9825a"), 0.85)
			for i in 14:
				_box(n, Vector3(0.008, 0.004, deep), Color("#97653f"), Vector3(-HALF + 0.25 * (i + 1), 0.001, mid), 0.0)
	if id == "floor_rug":
		var at := Vector3(0, 0.004, 0.05)
		_box(n, Vector3(2.3, 0.008, 1.55), Color("#8c2442"), at, 0.0)
		_box(n, Vector3(2.12, 0.01, 1.38), GOLD, at, 0.0)
		_box(n, Vector3(1.98, 0.012, 1.24), Color("#b23a5a"), at, 0.0)
		for x in [-0.78, 0.0, 0.78]:
			_add(n, Assets.box(Vector3(0.3, 0.014, 0.3), Color("#f0c56a"), at + Vector3(x, 0, 0.34)), Vector3(0, PI / 4.0, 0))
		for i in 22:
			for x in [-1.19, 1.19]:
				_box(n, Vector3(0.07, 0.006, 0.02), CREAM, at + Vector3(x, 0, -0.73 + i * 0.07), 0.0)

# ---------------------------------------------------------------- the desk and the chair

func _desk(id: String) -> void:
	var n := _item(id)
	var w := DESK.x
	var d := DESK.y
	match id:
		"desk_oak":
			_pedestal_desk(n, Color("#c28a52"), Color("#d8a268"), Color("#c28a52"), BRIGHT)
		"desk_walnut":
			_pedestal_desk(n, Color("#5a3122"), Color("#6f3f2a"), Color("#1f6d52"), GOLD)
			_box(n, Vector3(w * 0.32, TOP - 0.1, 0.02), Color("#5a3122"), Vector3(0, TOP * 0.5, d * 0.5 - 0.04))
			for y in [0.1, TOP - 0.1]:
				_shine(_box(n, Vector3(w * 0.28, 0.012, 0.022), GOLD, Vector3(0, y, d * 0.5 - 0.035), 0.0), GOLD)
			_jewel(n, 0.04, Color("#27b77a"), Vector3(0, TOP * 0.5, d * 0.5 - 0.02))
		"desk_marble":
			var slab := _box(n, Vector3(w, 0.07, d), CREAM, Vector3(0, TOP - 0.035, 0))
			slab.material_override = Shell._patterned(Shell._pattern(Color("#fbf8f3"), Color("#8c93ac"), "marble"), 2.6)
			_shine(_box(n, Vector3(w + 0.012, 0.014, d + 0.012), GOLD, Vector3(0, TOP - 0.066, 0), 0.0), GOLD)
			for x in [-w * 0.5 + 0.09, w * 0.5 - 0.09]:
				for z in [-d * 0.5 + 0.08, d * 0.5 - 0.08]:
					_shine(_cyl(n, 0.032, 0.016, TOP - 0.07, GOLD, Vector3(x, (TOP - 0.07) * 0.5, z), 0.004), GOLD)
				_shine(_box(n, Vector3(0.022, 0.022, d - 0.16), GOLD, Vector3(x, 0.09, 0), 0.0), GOLD)
			_shine(_box(n, Vector3(w - 0.18, 0.022, 0.022), GOLD, Vector3(0, 0.09, 0), 0.0), GOLD)
		"desk_gold":
			var gold := Color("#f4bd2f")
			_shine(_box(n, Vector3(w + 0.04, 0.06, d + 0.03), gold, Vector3(0, TOP - 0.03, 0)), gold, 0.18)
			_shine(_box(n, Vector3(w - 0.06, TOP - 0.1, d - 0.08), gold, Vector3(0, (TOP - 0.1) * 0.5 + 0.04, 0)), Color("#e3a521"), 0.1)
			for x in [-w * 0.5 + 0.06, w * 0.5 - 0.06]:
				for z in [-d * 0.5 + 0.06, d * 0.5 - 0.04]:
					_shine(_ball(n, 0.055, gold, Vector3(x, 0.05, z), 0.004), gold, 0.15)
			for x in [-0.3, 0.3]:
				_box(n, Vector3(0.34, 0.26, 0.02), Color("#fbe08a"), Vector3(x, TOP * 0.52, d * 0.5 - 0.035))
			var colours := [Color("#e8486f"), Color("#4a7cf0"), Color("#27b77a")]
			for i in 3:
				_jewel(n, 0.05 if i == 1 else 0.038, colours[i], Vector3((i - 1) * 0.3, TOP * 0.52, d * 0.5 - 0.015))
	# A mug and an open ledger come with any desk.
	for side in [-1.0, 1.0]:
		_add(n, Assets.box(Vector3(0.12, 0.012, 0.15), Color("#fffaf0"), Vector3(0.02 + side * 0.062, TOP + 0.01, -0.06), 0.003),
			Vector3(0, 0, side * 0.07))
	_cyl(n, 0.032, 0.028, 0.065, Color("#ff6f9c"), Vector3(0.34, TOP + 0.033, -0.12), 0.004)

## Two blocks of drawers under a broad top.
func _pedestal_desk(n: Node3D, wood: Color, top: Color, blotter: Color, brass: Color) -> void:
	var w := DESK.x
	var d := DESK.y
	_box(n, Vector3(w, 0.045, d), top, Vector3(0, TOP - 0.0225, 0))
	_box(n, Vector3(w + 0.012, 0.012, d + 0.012), GOLD, Vector3(0, TOP - 0.045, 0), 0.0)
	_box(n, Vector3(w * 0.6, 0.006, d * 0.62), blotter, Vector3(0, TOP + 0.002, 0.0), 0.0)
	for x in [-w * 0.5 + 0.15, w * 0.5 - 0.15]:
		_box(n, Vector3(0.26, TOP - 0.05, d - 0.06), wood, Vector3(x, (TOP - 0.05) * 0.5, 0))
		for y in [0.11, 0.23, 0.35]:
			_box(n, Vector3(0.21, 0.1, 0.012), wood.lightened(0.13), Vector3(x, y, d * 0.5 - 0.028), 0.003)
			_ball(n, 0.014, brass, Vector3(x, y, d * 0.5 - 0.014))

func _chair(id: String) -> void:
	var n := _item(id, Vector3(0, 0, CHAIR_Z))
	match id:
		"chair_swivel":
			_swivel_base(n, GOLD)
			var cloth := Color("#c9486e")
			_box(n, Vector3(0.4, 0.07, 0.34), cloth, Vector3(0, 0.34, 0))
			_box(n, Vector3(0.38, 0.46, 0.06), cloth, Vector3(0, 0.68, -0.15))
			for x in [-0.22, 0.22]:
				_box(n, Vector3(0.04, 0.035, 0.26), GOLD, Vector3(x, 0.48, -0.01), 0.004)
				_box(n, Vector3(0.03, 0.14, 0.03), GOLD, Vector3(x, 0.41, 0.07), 0.0)
		"chair_leather":
			_swivel_base(n, Color("#c9962f"))
			var hide := Color("#6b3a24")
			_box(n, Vector3(0.52, 0.11, 0.4), hide, Vector3(0, 0.35, 0))
			_box(n, Vector3(0.48, 0.62, 0.1), hide, Vector3(0, 0.74, -0.16))
			_box(n, Vector3(0.36, 0.14, 0.13), hide.lightened(0.08), Vector3(0, 1.05, -0.15))
			for x in [-0.29, 0.29]:
				_box(n, Vector3(0.09, 0.07, 0.34), hide.lightened(0.05), Vector3(x, 0.53, -0.01))
				_box(n, Vector3(0.06, 0.16, 0.06), hide, Vector3(x, 0.43, -0.08), 0.0)
			for i in 9:
				for x in [-0.215, 0.215]:
					_shine(_ball(n, 0.012, GOLD, Vector3(x, 0.48 + i * 0.062, -0.105)), GOLD)
		"chair_velvet":
			var velvet := Color("#7a2f7e")
			var wood := Color("#5a3122")
			for x in [-0.23, 0.23]:
				for z in [-0.16, 0.14]:
					_cyl(n, 0.028, 0.014, 0.26, wood, Vector3(x, 0.13, z), 0.004)
			_box(n, Vector3(0.56, 0.14, 0.42), velvet, Vector3(0, 0.33, 0))
			_box(n, Vector3(0.52, 0.72, 0.11), velvet, Vector3(0, 0.76, -0.16))
			_add(n, Assets.cylinder(0.27, 0.27, 0.11, velvet, Vector3(0, 1.1, -0.16), 0.006), Vector3(PI / 2.0, 0, 0))
			for side in [-1.0, 1.0]:
				_add(n, Assets.box(Vector3(0.1, 0.4, 0.22), velvet.lightened(0.07), Vector3(0.3 * side, 0.92, -0.08), 0.006),
					Vector3(0, -side * 0.35, 0))
				_add(n, Assets.cylinder(0.065, 0.065, 0.36, velvet.lightened(0.05), Vector3(0.31 * side, 0.55, 0.01), 0.005),
					Vector3(PI / 2.0, 0, 0))
				_box(n, Vector3(0.08, 0.18, 0.3), velvet, Vector3(0.3 * side, 0.45, 0.0))
			for i in 3:
				for j in 2:
					_shine(_ball(n, 0.015, GOLD, Vector3((i - 1) * 0.14, 0.68 + j * 0.22, -0.1)), GOLD)
		"chair_throne":
			var gold := Color("#f4bd2f")
			var red := Color("#b0203f")
			_box(n, Vector3(0.9, 0.06, 0.62), red.darkened(0.25), Vector3(0, 0.03, -0.02))
			for x in [-0.25, 0.25]:
				for z in [-0.17, 0.15]:
					_shine(_cyl(n, 0.045, 0.03, 0.26, gold, Vector3(x, 0.19, z), 0.004), gold)
			_shine(_box(n, Vector3(0.6, 0.09, 0.44), gold, Vector3(0, 0.34, 0)), gold)
			_box(n, Vector3(0.48, 0.07, 0.36), red, Vector3(0, 0.41, 0.02))
			_shine(_box(n, Vector3(0.58, 0.96, 0.08), gold, Vector3(0, 0.86, -0.19)), gold)
			_box(n, Vector3(0.42, 0.74, 0.05), red, Vector3(0, 0.82, -0.14))
			for side in [-1.0, 1.0]:
				_shine(_box(n, Vector3(0.09, 0.06, 0.38), gold, Vector3(0.31 * side, 0.6, -0.01)), gold)
				_shine(_box(n, Vector3(0.06, 0.2, 0.06), gold, Vector3(0.31 * side, 0.48, 0.13)), gold)
				_shine(_ball(n, 0.055, gold, Vector3(0.31 * side, 0.63, 0.18), 0.004), gold)
				_shine(_cyl(n, 0.035, 0.035, 1.3, gold, Vector3(0.31 * side, 0.69, -0.2), 0.004), gold)
				_shine(_ball(n, 0.06, gold, Vector3(0.31 * side, 1.37, -0.2), 0.004), gold)
			_shine(_cyl(n, 0.0, 0.2, 0.17, gold, Vector3(0, 1.42, -0.19), 0.004), gold)
			var colours := [Color("#4a7cf0"), Color("#e8486f"), Color("#27b77a")]
			for i in 3:
				_jewel(n, 0.06 if i == 1 else 0.042, colours[i], Vector3((i - 1) * 0.17, 1.28 if i == 1 else 1.24, -0.135))

func _swivel_base(n: Node3D, metal: Color) -> void:
	_cyl(n, 0.024, 0.024, 0.26, metal, Vector3(0, 0.17, 0))
	for i in 5:
		var a := i * TAU / 5.0
		_add(n, Assets.box(Vector3(0.2, 0.025, 0.032), INK, Vector3(cos(a) * 0.1, 0.035, -sin(a) * 0.1)), Vector3(0, a, 0))
		_ball(n, 0.024, INK, Vector3(cos(a) * 0.2, 0.022, -sin(a) * 0.2))

# ---------------------------------------------------------------- treasures, on the desk

func _thing_nameplate(n: Node3D) -> void:
	n.position = Vector3(0, TOP, DESK.y * 0.5 - 0.06)
	_shine(_box(n, Vector3(0.3, 0.075, 0.03), GOLD, Vector3(0, 0.04, 0)), GOLD)
	var label := Label3D.new()
	label.text = "THE BOSS"
	label.font_size = 64
	label.pixel_size = 0.27 / (8.0 * 40.0)
	label.modulate = INK
	label.outline_size = 0
	label.double_sided = false
	label.position = Vector3(0, 0.04, 0.017)
	n.add_child(label)

func _thing_cradle(n: Node3D) -> void:
	n.position = Vector3(-0.42, TOP, 0.12)
	_box(n, Vector3(0.22, 0.022, 0.11), INK, Vector3(0, 0.011, 0), 0.003)
	for x in [-0.095, 0.095]:
		for z in [-0.04, 0.04]:
			_cyl(n, 0.005, 0.005, 0.15, CREAM, Vector3(x, 0.095, z))
	for z in [-0.04, 0.04]:
		_add(n, Assets.cylinder(0.005, 0.005, 0.2, CREAM, Vector3(0, 0.17, z)), Vector3(0, 0, PI / 2.0))
	for i in 5:
		var arm := _part(n, Vector3((i - 2) * 0.034, 0.17, 0))
		_add(arm, Assets.cylinder(0.0022, 0.0022, 0.1, INK, Vector3(0, -0.05, 0)))
		_shine(_ball(arm, 0.017, Color("#d5dcea"), Vector3(0, -0.11, 0)), Color("#d5dcea"))
		if i == 0 or i == 4:
			_move(arm, "cradle", -1.0 if i == 0 else 1.0)

func _thing_snowglobe(n: Node3D) -> void:
	n.position = Vector3(-0.23, TOP, 0.09)
	_cyl(n, 0.045, 0.055, 0.035, Color("#e8486f"), Vector3(0, 0.0175, 0), 0.003)
	_box(n, Vector3(0.045, 0.028, 0.03), Color("#f3dfc0"), Vector3(0, 0.05, 0), 0.0)
	_add(n, Assets.cylinder(0.0, 0.036, 0.025, Color("#7b4fa3"), Vector3(0, 0.077, 0)))
	var glass := Assets.ball(0.062, Color.WHITE, Vector3(0, 0.085, 0))
	_glass(n, glass, Color(0.8, 0.93, 1.0, 0.25))
	for i in 8:
		var flake := _part(n, Vector3(cos(i * 2.4) * 0.033, 0.085, sin(i * 2.4) * 0.033))
		flake.add_child(Assets.ball(0.005, Color.WHITE))
		_move(flake, "snow", i / 8.0)

func _thing_cat_lucky(n: Node3D) -> void:
	n.position = Vector3(0.24, TOP, 0.13)
	var white := CREAM
	_box(n, Vector3(0.1, 0.02, 0.08), Color("#b0203f"), Vector3(0, 0.01, 0), 0.003)
	_ball(n, 0.045, white, Vector3(0, 0.06, 0), 0.004)
	_ball(n, 0.04, white, Vector3(0, 0.128, 0.006), 0.004)
	for x in [-0.026, 0.026]:
		_add(n, Assets.cylinder(0.0, 0.016, 0.03, white, Vector3(x, 0.172, 0.0), 0.003), Vector3(0, 0, -x * 9.0))
	for x in [-0.014, 0.014]:
		_ball(n, 0.005, INK, Vector3(x, 0.135, 0.044))
	_add(n, Assets.torus(0.026, 0.035, Color("#e8486f"), Vector3(0, 0.096, 0.004)))
	_shine(_ball(n, 0.015, BRIGHT, Vector3(0, 0.092, 0.042)), BRIGHT)
	var paw := _part(n, Vector3(0.042, 0.09, 0.02))
	_add(paw, Assets.capsule(0.014, 0.07, white, Vector3(0, 0.03, 0), 0.003))
	_move(paw, "paw")

func _thing_globe(n: Node3D) -> void:
	n.position = Vector3(-0.46, TOP, -0.1)
	_shine(_cyl(n, 0.035, 0.055, 0.02, GOLD, Vector3(0, 0.01, 0), 0.003), GOLD)
	_cyl(n, 0.008, 0.008, 0.07, GOLD, Vector3(0, 0.05, 0))
	_add(n, Assets.torus(0.085, 0.095, GOLD, Vector3(0, 0.155, 0)), Vector3(PI / 2.0, 0, 0.4))
	var ball := _part(n, Vector3(0, 0.155, 0))
	_ball(ball, 0.078, Color("#3f86d8"), Vector3.ZERO, 0.004)
	for i in 7:
		var a := i * 2.4
		var b := -0.7 + (i % 5) * 0.35
		var land := Assets.ball(0.03, Color("#3fae5a"), Vector3(cos(a) * cos(b), sin(b), sin(a) * cos(b)) * 0.056)
		ball.add_child(land)
	_move(ball, "spin")

func _thing_trophy(n: Node3D) -> void:
	n.position = Vector3(0.47, TOP, -0.04)
	_box(n, Vector3(0.1, 0.045, 0.09), Color("#5a3122"), Vector3(0, 0.022, 0), 0.003)
	_shine(_cyl(n, 0.012, 0.022, 0.06, BRIGHT, Vector3(0, 0.075, 0), 0.003), BRIGHT)
	_shine(_cyl(n, 0.065, 0.025, 0.09, BRIGHT, Vector3(0, 0.15, 0), 0.004), BRIGHT)
	for x in [-0.068, 0.068]:
		_add(n, Assets.torus(0.018, 0.028, BRIGHT, Vector3(x, 0.155, 0), 0.15), Vector3(PI / 2.0, 0, 0))
	_jewel(n, 0.026, Color("#e8486f"), Vector3(0, 0.215, 0))

# ---------------------------------------------------------------- treasures, round the room

func _side_table(n: Node3D, height: float) -> void:
	_cyl(n, 0.15, 0.15, 0.03, Color("#8a5236"), Vector3(0, height - 0.015, 0), 0.005)
	_cyl(n, 0.022, 0.028, height - 0.03, GOLD, Vector3(0, (height - 0.03) * 0.5, 0))
	_cyl(n, 0.09, 0.1, 0.022, GOLD, Vector3(0, 0.011, 0), 0.004)

func _thing_fern(n: Node3D) -> void:
	n.position = Vector3(-1.52, 0, -0.82)
	_cyl(n, 0.15, 0.11, 0.24, Color("#d9744f"), Vector3(0, 0.12, 0), 0.007)
	for i in 14:
		var a := i * 2.4
		var lean := 0.5 + (i % 3) * 0.3
		var leaf := Assets.capsule(0.035, 0.34, Color("#3fae5a").darkened(0.1 * (i % 3)),
			Vector3(sin(a) * 0.09 * lean, 0.37 - lean * 0.04, cos(a) * 0.09 * lean), 0.005)
		leaf.scale.z = 0.45
		_add(n, leaf, Vector3(lean, a, 0))

func _thing_lava(n: Node3D) -> void:
	n.position = Vector3(-1.04, 0, -0.18)
	_side_table(n, 0.5)
	_shine(_cyl(n, 0.035, 0.065, 0.09, Color("#d5dcea"), Vector3(0, 0.545, 0), 0.004), Color("#d5dcea"))
	var glass := Assets.cylinder(0.03, 0.055, 0.2, Color.WHITE, Vector3(0, 0.69, 0))
	_glass(n, glass, Color(0.55, 0.35, 0.95, 0.4))
	_shine(_cyl(n, 0.012, 0.032, 0.05, Color("#d5dcea"), Vector3(0, 0.815, 0), 0.004), Color("#d5dcea"))
	for i in 4:
		var blob := _part(n, Vector3(0, 0.62, 0))
		var ball := Assets.ball(0.02 - i * 0.002, Color("#ff4f86"))
		ball.material_override = Assets.flat(Color("#ff4f86"), 0.4, false, 0.8)
		blob.add_child(ball)
		_move(blob, "lava", i / 4.0)

func _thing_goldfish(n: Node3D) -> void:
	n.position = Vector3(1.05, 0, -0.1)
	_side_table(n, 0.46)
	_cyl(n, 0.08, 0.09, 0.02, Color("#e9d9a0"), Vector3(0, 0.475, 0))
	_add(n, Assets.capsule(0.009, 0.1, Color("#3fae5a"), Vector3(-0.06, 0.53, -0.03)), Vector3(0, 0, 0.15))
	var bowl := Assets.ball(0.13, Color.WHITE, Vector3(0, 0.585, 0))
	_glass(n, bowl, Color(0.65, 0.88, 1.0, 0.3))
	_add(n, Assets.torus(0.07, 0.083, Color("#d9f0ff"), Vector3(0, 0.69, 0)))
	var fish := _part(n, Vector3(0, 0.58, 0))
	var orange := Color("#ff8a2b")
	var body := Assets.ball(0.032, orange, Vector3(0.05, 0, 0))
	body.scale = Vector3(0.75, 0.85, 1.3)
	fish.add_child(body)
	_add(fish, Assets.cylinder(0.0, 0.028, 0.04, orange, Vector3(0.05, 0, -0.055)), Vector3(PI / 2.0, 0, 0))
	fish.add_child(Assets.ball(0.006, INK, Vector3(0.068, 0.008, 0.03)))
	_move(fish, "swim")

func _thing_cat(n: Node3D) -> void:
	n.position = Vector3(-0.98, 0, 0.42)
	_cyl(n, 0.2, 0.22, 0.07, Color("#1fae9b"), Vector3(0, 0.035, 0), 0.006)
	var fur := Color("#e8a04a")
	var body := _part(n, Vector3(0, 0.13, 0))
	var trunk := Assets.ball(0.11, fur, Vector3.ZERO, 0.006)
	trunk.scale = Vector3(1.35, 0.7, 1.0)
	body.add_child(trunk)
	_move(body, "breathe")
	_ball(n, 0.07, fur, Vector3(0.14, 0.15, 0.06), 0.005)
	for x in [0.1, 0.18]:
		_add(n, Assets.cylinder(0.0, 0.026, 0.045, fur, Vector3(x, 0.215, 0.055), 0.004), Vector3(0, 0, (0.14 - x) * 7.0))
	for x in [0.118, 0.165]:
		_box(n, Vector3(0.022, 0.006, 0.006), INK, Vector3(x, 0.162, 0.127), 0.0)
	_ball(n, 0.008, Color("#ff6f9c"), Vector3(0.141, 0.14, 0.129))
	for i in 7:    # the tail curled round the front
		var a := 1.9 - i * 0.24
		_ball(n, 0.033 - i * 0.002, fur.darkened(0.08), Vector3(cos(a) * 0.16 - 0.01, 0.095, sin(a) * 0.15), 0.004)

func _thing_disco(n: Node3D) -> void:
	n.position = Vector3(0.74, 1.86, -0.35)
	_cyl(n, 0.004, 0.004, 1.2, Color("#d5dcea"), Vector3(0, 0.72, 0))
	var ball := _part(n, Vector3.ZERO)
	var core := Assets.ball(0.12, Color("#c3ccdf"))
	core.material_override = Assets.flat(Color("#c3ccdf"), 0.1, false, 0.25)
	ball.add_child(core)
	for i in 36:
		var y := 1.0 - 2.0 * (i + 0.5) / 36.0
		var r := sqrt(1.0 - y * y)
		var a := i * 2.399963
		var tile := Assets.box(Vector3(0.026, 0.026, 0.026), Color.WHITE, Vector3(cos(a) * r, y, sin(a) * r) * 0.116)
		tile.material_override = Assets.flat([Color("#ffffff"), Color("#ff9ac0"), Color("#9fe8ff"), Color("#fff0a0")][i % 4], 0.1, false, 0.6)
		ball.add_child(tile)
	_move(ball, "spin")

func _thing_portrait(n: Node3D) -> void:
	n.position = Vector3(0, 1.78, BACK + 0.04)
	_shine(_box(n, Vector3(0.52, 0.56, 0.035), GOLD, Vector3.ZERO), GOLD)
	_box(n, Vector3(0.42, 0.46, 0.04), Color("#3f918c"), Vector3(0, 0, 0.004), 0.0)
	var z := 0.03
	var coat := Assets.ball(0.13, INK, Vector3(0, -0.16, z))
	coat.scale = Vector3(1.2, 0.7, 0.2)
	n.add_child(coat)
	var face := Assets.ball(0.095, Color("#f4c7a1"), Vector3(0, 0.0, z + 0.015), 0.004)
	face.scale.z = 0.35
	n.add_child(face)
	for x in [-0.032, 0.032]:
		_ball(n, 0.011, INK, Vector3(x, 0.02, z + 0.05))
	_box(n, Vector3(0.05, 0.012, 0.01), Color("#b0455e"), Vector3(0, -0.035, z + 0.048), 0.0)
	_shine(_box(n, Vector3(0.14, 0.04, 0.012), BRIGHT, Vector3(0, 0.11, z + 0.03)), BRIGHT)    # a crown, naturally
	for x in [-0.05, 0.0, 0.05]:
		_add(n, Assets.cylinder(0.0, 0.022, 0.05, BRIGHT, Vector3(x, 0.15, z + 0.03)))

func _thing_clock(n: Node3D) -> void:
	n.position = Vector3(1.5, 0, -0.82)
	var wood := Color("#6f3f2a")
	_box(n, Vector3(0.3, 0.12, 0.2), wood, Vector3(0, 0.06, 0))
	_box(n, Vector3(0.24, 0.9, 0.16), wood.lightened(0.08), Vector3(0, 0.56, 0))
	_box(n, Vector3(0.13, 0.6, 0.012), Color("#2d1b36"), Vector3(0, 0.55, 0.082), 0.0)
	_box(n, Vector3(0.3, 0.34, 0.2), wood, Vector3(0, 1.17, 0))
	_add(n, Assets.cylinder(0.11, 0.11, 0.02, CREAM, Vector3(0, 1.18, 0.1), 0.004), Vector3(PI / 2.0, 0, 0))
	_box(n, Vector3(0.012, 0.075, 0.008), INK, Vector3(0, 1.21, 0.115), 0.0)
	_box(n, Vector3(0.055, 0.012, 0.008), INK, Vector3(0.022, 1.18, 0.115), 0.0)
	_shine(_ball(n, 0.045, GOLD, Vector3(0, 1.39, 0), 0.004), GOLD)
	var pendulum := _part(n, Vector3(0, 0.82, 0.095))
	_add(pendulum, Assets.cylinder(0.006, 0.006, 0.36, GOLD, Vector3(0, -0.18, 0)))
	_shine(_add(pendulum, Assets.cylinder(0.045, 0.045, 0.012, BRIGHT, Vector3(0, -0.38, 0))) as MeshInstance3D, BRIGHT) \
		.rotation.x = PI / 2.0
	_move(pendulum, "pendulum")

func _thing_aquarium(n: Node3D) -> void:
	n.position = Vector3(-0.98, 0, BACK + 0.2)
	_box(n, Vector3(0.78, 0.52, 0.28), Color("#6f3f2a"), Vector3(0, 0.26, 0))
	_box(n, Vector3(0.8, 0.04, 0.3), GOLD, Vector3(0, 0.54, 0), 0.0)
	var water := Assets.box(Vector3(0.72, 0.34, 0.22), Color.WHITE, Vector3(0, 0.73, 0))
	_glass(n, water, Color(0.3, 0.7, 0.95, 0.35))
	_box(n, Vector3(0.74, 0.035, 0.24), INK, Vector3(0, 0.915, 0), 0.0)
	_box(n, Vector3(0.71, 0.04, 0.21), Color("#e9d9a0"), Vector3(0, 0.58, 0), 0.0)
	for i in 5:
		_add(n, Assets.capsule(0.014, 0.1 + (i % 3) * 0.05, Color("#3fae5a") if i % 2 == 0 else Color("#e86d8a"),
			Vector3(-0.3 + i * 0.15, 0.65, -0.05)), Vector3(0, 0, (i % 3 - 1) * 0.2))
	var colours := [Color("#ff8a2b"), Color("#ffd23c"), Color("#ff4f86"), Color("#7b4fa3")]
	for i in 4:
		var fish := _part(n, Vector3(0, 0.66 + i * 0.065, 0.02 + (i % 2) * 0.05))
		var body := Assets.ball(0.028, colours[i])
		body.scale = Vector3(1.35, 0.8, 0.6)
		fish.add_child(body)
		_add(fish, Assets.cylinder(0.0, 0.022, 0.032, colours[i], Vector3(-0.05, 0, 0)), Vector3(0, 0, -PI / 2.0))
		_move(fish, "lap", i / 4.0)

func _thing_geode(n: Node3D) -> void:
	n.position = Vector3(1.12, 0, 0.42)
	_add(n, Assets.cylinder(0.19, 0.23, 0.12, Color("#8b8090"), Vector3(0, 0.06, 0), 0.007))
	var shell := Assets.ball(0.21, Color("#8b8090"), Vector3(0, 0.26, -0.06), 0.007)
	shell.scale = Vector3(1.0, 1.15, 0.55)
	n.add_child(shell)
	var hollow := Assets.ball(0.165, Color("#4b2a5e"), Vector3(0, 0.26, 0.015))
	hollow.scale = Vector3(1.0, 1.15, 0.35)
	n.add_child(hollow)
	for i in 17:
		var a := i * 2.399963
		var r := sqrt((i + 0.5) / 17.0)
		var at := Vector3(cos(a) * r * 0.12, 0.25 + sin(a) * r * 0.14, 0.08)
		var spike := Assets.cylinder(0.0, 0.032, 0.09, Color.WHITE, at)
		(spike.mesh as CylinderMesh).radial_segments = 6
		spike.material_override = Assets.flat([Color("#b36bff"), Color("#9a4fe0"), Color("#d6a8ff")][i % 3], 0.12, false, 0.3)
		_add(n, spike, Vector3(PI / 2.0 - sin(a) * r * 0.7, 0, -cos(a) * r * 0.7))

func _thing_armor(n: Node3D) -> void:
	n.position = Vector3(-1.52, 0, -0.26)
	n.rotation.y = 0.5
	var steel := Color("#b9c2d6")
	_box(n, Vector3(0.36, 0.08, 0.3), Color("#6f3f2a"), Vector3(0, 0.04, 0))
	for x in [-0.075, 0.075]:
		_shine(_cyl(n, 0.055, 0.045, 0.4, steel, Vector3(x, 0.28, 0), 0.005), steel, 0.02)
		_shine(_box(n, Vector3(0.09, 0.05, 0.14), steel, Vector3(x, 0.105, 0.025)), steel, 0.02)
	_shine(_cyl(n, 0.16, 0.11, 0.34, steel, Vector3(0, 0.66, 0), 0.006), steel, 0.02)
	_shine(_cyl(n, 0.12, 0.15, 0.1, steel, Vector3(0, 0.46, 0), 0.005), Color("#98a2bb"), 0.02)
	for x in [-0.2, 0.2]:
		_shine(_ball(n, 0.08, steel, Vector3(x, 0.8, 0), 0.005), steel, 0.04)
		_shine(_cyl(n, 0.04, 0.035, 0.34, steel, Vector3(x * 1.08, 0.6, 0.01), 0.004), steel, 0.02)
	_shine(_ball(n, 0.1, steel, Vector3(0, 0.96, 0), 0.006), steel, 0.04)
	_box(n, Vector3(0.13, 0.02, 0.02), INK, Vector3(0, 0.96, 0.092), 0.0)
	_add(n, Assets.capsule(0.03, 0.18, Color("#e8486f"), Vector3(0, 1.1, -0.02), 0.004), Vector3(-0.5, 0, 0))
	_cyl(n, 0.012, 0.012, 1.1, Color("#6f3f2a"), Vector3(0.27, 0.62, 0.03))
	_shine(_cyl(n, 0.0, 0.035, 0.12, steel, Vector3(0.27, 1.23, 0.03), 0.004), steel)

func _thing_chandelier(n: Node3D) -> void:
	n.position = Vector3(-0.66, 1.9, -0.32)
	_cyl(n, 0.008, 0.008, 1.3, GOLD, Vector3(0, 0.72, 0))
	_shine(_ball(n, 0.05, GOLD, Vector3(0, 0.05, 0), 0.004), GOLD)
	for ring in [[0.26, -0.08, 8], [0.14, 0.1, 6]]:
		_add(n, Assets.torus(ring[0] - 0.012, ring[0] + 0.012, GOLD, Vector3(0, ring[1], 0), 0.2))
		for i in ring[2]:
			var a: float = i * TAU / ring[2]
			var at := Vector3(cos(a) * ring[0], ring[1], sin(a) * ring[0])
			_cyl(n, 0.009, 0.009, 0.06, CREAM, at + Vector3(0, 0.035, 0))
			var flame := Assets.ball(0.016, Color("#fff1b0"), at + Vector3(0, 0.082, 0))
			flame.material_override = Assets.flat(Color("#fff1b0"), 0.3, false, 1.2)
			n.add_child(flame)
			var drop := Assets.cylinder(0.02, 0.0, 0.07, Color("#d9f0ff"), at + Vector3(0, -0.06, 0))
			(drop.mesh as CylinderMesh).radial_segments = 6
			drop.material_override = Assets.flat(Color("#d9f0ff"), 0.05, false, 0.7)
			n.add_child(drop)

func _thing_crown(n: Node3D) -> void:
	n.position = Vector3(1.0, 0, -0.66)
	_box(n, Vector3(0.24, 0.62, 0.24), CREAM, Vector3(0, 0.31, 0))
	_shine(_box(n, Vector3(0.28, 0.04, 0.28), GOLD, Vector3(0, 0.63, 0)), GOLD)
	var pad := Assets.ball(0.13, Color("#b0203f"), Vector3(0, 0.68, 0), 0.005)
	pad.scale.y = 0.4
	n.add_child(pad)
	var gold := Color("#f4bd2f")
	_shine(_cyl(n, 0.095, 0.085, 0.07, gold, Vector3(0, 0.755, 0), 0.004), gold, 0.2)
	var colours := [Color("#e8486f"), Color("#4a7cf0"), Color("#27b77a")]
	for i in 6:
		var a := i * TAU / 6.0 + 0.5
		var at := Vector3(cos(a) * 0.08, 0.82, sin(a) * 0.08)
		_shine(_cyl(n, 0.0, 0.025, 0.07, gold, at, 0.003), gold, 0.2)
		_jewel(n, 0.018, colours[i % 3], Vector3(cos(a) * 0.092, 0.755, sin(a) * 0.092))
	_jewel(n, 0.04, Color("#d8f0ff"), Vector3(0, 0.83, 0))

# ---------------------------------------------------------------- what moves

func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	_time += delta
	for m in _moves:
		var node: Node3D = m.node
		var base: Vector3 = m.base
		var p: float = m.phase
		match m.kind:
			"cradle":    # one end ball out and back, then the other
				node.rotation.z = p * 0.7 * maxf(0.0, sin(_time * 5.0 + (0.0 if p > 0.0 else PI)))
			"snow":
				var k := fmod(p + _time * 0.22, 1.0)
				node.position = base + Vector3(0, 0.035 - k * 0.06, 0)
			"paw":
				node.rotation.x = 0.5 + 0.5 * sin(_time * 3.2)
			"spin":
				node.rotation.y = _time * 0.6
			"lava":
				var k := 0.5 - 0.5 * cos((_time * 0.09 + p) * TAU)
				node.position = base + Vector3(sin(_time * 0.7 + p * 9.0) * 0.008, k * 0.14, 0)
			"swim":
				node.rotation.y = _time * 0.9
			"breathe":
				node.scale = Vector3.ONE * (1.0 + 0.025 * sin(_time * 1.8))
			"pendulum":
				node.rotation.z = 0.12 * sin(_time * PI)
			"lap":    # to and fro along the tank, turning at each end
				var a := (_time * (0.11 + p * 0.05) + p) * TAU
				node.position = base + Vector3(sin(a) * 0.27, sin(a * 2.3) * 0.012, 0)
				node.rotation.y = 0.0 if cos(a) >= 0.0 else PI
