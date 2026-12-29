extends Node3D
## The cutting desk with its wheel, built from plain shapes. (The hired cashier and appraiser stand at
## the till and at the inspection counter: shop.gd says where, room.gd builds the counter.)
##
## The desk stands on the floor behind the customer, in the gap between them and the till: from
## behind the counter that shows the whole of it on a phone and on a desktop, and it hides nothing.

const Assets = preload("res://shop/assets.gd")

const DESK_TOP := 0.35
const DESK_AT := Vector3(0.62, 0.0, -1.65)
const CUTTER_AT := Vector3(0.62, 0.0, -1.99)
const WHEEL_AT := Vector3(-0.02, DESK_TOP + 0.04, -0.03)   # in the desk's own space
const SPIN := 16.0

var desk: Node3D
var wheel: Node3D
var owned := false
var busy := false
var speed := 0.0

var _index_gear: Node3D
var _lap: Node3D
var _sparks: Array = []      # {node, velocity, age, life}
var _rng := RandomNumberGenerator.new()

func build() -> void:
	_rng.seed = 12
	_build_desk()
	desk.visible = false

## The desk, as room.floor_blocks gives furniture.
func floor_blocks() -> Array:
	return [Rect2(DESK_AT.x - 0.28, DESK_AT.z - 0.18, 0.56, 0.36)] if owned else []

## The wheel's place in the world, for the cutter to look at.
func wheel_position() -> Vector3:
	return DESK_AT + WHEEL_AT

func set_desk(is_owned: bool, tools: Array) -> void:
	owned = is_owned
	desk.visible = is_owned
	_index_gear.visible = "dops" in tools
	_lap.visible = "polisher" in tools
	if not is_owned:
		busy = false

func has_index_gear() -> bool:
	return _index_gear.visible

func has_polishing_lap() -> bool:
	return _lap.visible

func set_busy(on: bool) -> void:
	busy = on and owned

func _part(holder: Node3D, node: Node3D, at: Vector3) -> Node3D:
	node.position = at
	holder.add_child(node)
	return node

func _table(holder: Node3D, width: float, depth: float, top: float, wood: Color) -> void:
	holder.add_child(Assets.box(Vector3(width, 0.035, depth), wood, Vector3(0, top - 0.0175, 0), 0.007))
	holder.add_child(Assets.box(Vector3(width + 0.012, 0.012, depth + 0.012), Color("#eab552"), Vector3(0, top - 0.032, 0)))
	for x in [-width * 0.5 + 0.035, width * 0.5 - 0.035]:
		for z in [-depth * 0.5 + 0.035, depth * 0.5 - 0.035]:
			holder.add_child(Assets.cylinder(0.022, 0.015, top - 0.035, wood.darkened(0.15), Vector3(x, (top - 0.035) * 0.5, z), 0.005))
	holder.add_child(Assets.box(Vector3(width - 0.08, 0.07, 0.02), wood.darkened(0.08), Vector3(0, top - 0.072, depth * 0.5 - 0.035), 0.005))
	holder.add_child(Assets.ball(0.014, Color("#ffc531"), Vector3(0, top - 0.072, depth * 0.5 - 0.02)))

func _lamp(holder: Node3D, at: Vector3, lean: float) -> void:
	var gold := Color("#eab552")
	holder.add_child(Assets.cylinder(0.03, 0.038, 0.016, gold, at + Vector3(0, 0.008, 0), 0.004))
	holder.add_child(Assets.cylinder(0.007, 0.007, 0.17, gold, at + Vector3(0, 0.095, 0)))
	var arm := Assets.cylinder(0.007, 0.007, 0.09, gold, at + Vector3(lean * 0.035, 0.19, 0))
	arm.rotation.z = -lean * 1.1
	holder.add_child(arm)
	var shade := Assets.cylinder(0.018, 0.05, 0.05, Color("#2ec4b6"), at + Vector3(lean * 0.085, 0.2, 0), 0.005)
	shade.rotation.z = lean * 0.35
	holder.add_child(shade)
	var bulb := Assets.ball(0.022, Color("#fff1b0"), at + Vector3(lean * 0.09, 0.174, 0))
	bulb.material_override = Assets.flat(Color("#fff1b0"), 0.3, true)
	holder.add_child(bulb)

func _stone(colour: Color, radius: float) -> MeshInstance3D:
	var gem := Assets.ball(radius, colour)
	var mesh := gem.mesh as SphereMesh
	mesh.radial_segments = 6
	mesh.rings = 2
	gem.material_override = Assets.flat(colour, 0.1, false, 0.35)
	return gem

func _build_desk() -> void:
	desk = Node3D.new()
	desk.name = "CuttingDesk"
	desk.position = DESK_AT
	add_child(desk)
	var top := DESK_TOP
	_table(desk, 0.54, 0.34, top, Color("#a8633f"))
	# The wheel on its motor.
	desk.add_child(Assets.cylinder(0.128, 0.14, 0.026, Color("#e86d8a"), Vector3(WHEEL_AT.x, top + 0.013, WHEEL_AT.z), 0.006))
	wheel = Node3D.new()
	wheel.name = "Wheel"
	wheel.position = WHEEL_AT
	desk.add_child(wheel)
	wheel.add_child(Assets.cylinder(0.11, 0.11, 0.018, Color("#d5dcea"), Vector3.ZERO, 0.005))
	wheel.add_child(Assets.cylinder(0.026, 0.026, 0.032, Color("#ffc531"), Vector3(0, 0.006, 0)))
	for i in 3:
		var a := i * TAU / 3.0
		var mark := Assets.box(Vector3(0.06, 0.004, 0.018), Color("#6f7a9a"), Vector3(cos(a) * 0.065, 0.0095, -sin(a) * 0.065))
		mark.rotation.y = a
		wheel.add_child(mark)
	# The arm that holds the stone to the wheel: post, arm, and the dop stick with a stone on it.
	var gold := Color("#eab552")
	desk.add_child(Assets.cylinder(0.015, 0.02, 0.19, gold, Vector3(0.15, top + 0.095, -0.09), 0.005))
	var arm := Assets.box(Vector3(0.14, 0.018, 0.022), Color("#7b4fa3"), Vector3(0.085, top + 0.175, -0.07), 0.005)
	arm.rotation.y = 0.28
	desk.add_child(arm)
	var dop := Assets.cylinder(0.009, 0.009, 0.13, Color("#fff6ea"), Vector3(0.015, top + 0.12, -0.045), 0.004)
	dop.rotation.z = -0.55
	desk.add_child(dop)
	_part(desk, _stone(Color("#e8486f"), 0.022), Vector3(-0.022, top + 0.062, -0.045))
	# Rough stones waiting on a saucer, and a lamp.
	desk.add_child(Assets.cylinder(0.052, 0.042, 0.014, Color("#fff6ea"), Vector3(-0.2, top + 0.007, 0.09), 0.004))
	var colours := [Color("#4a7cf0"), Color("#27b77a"), Color("#d8f0ff")]
	for i in 3:
		_part(desk, _stone(colours[i], 0.019), Vector3(-0.2 + cos(i * 2.1) * 0.022, top + 0.022, 0.09 + sin(i * 2.1) * 0.018))
	_lamp(desk, Vector3(-0.23, top, -0.11), 1.0)

	# The index gear: a toothed wheel on top of the post.
	_index_gear = Node3D.new()
	_index_gear.name = "IndexGear"
	_index_gear.position = Vector3(0.15, top + 0.232, -0.088)
	desk.add_child(_index_gear)
	var disc := Assets.cylinder(0.044, 0.044, 0.018, Color("#ffc531"), Vector3.ZERO, 0.005)
	disc.rotation.x = PI / 2.0
	_index_gear.add_child(disc)
	for i in 10:
		var a := i * TAU / 10.0
		var tooth := Assets.box(Vector3(0.016, 0.016, 0.016), Color("#ffc531"), Vector3(cos(a) * 0.05, sin(a) * 0.05, 0), 0.004)
		tooth.rotation.z = a
		_index_gear.add_child(tooth)
	var hub := Assets.cylinder(0.014, 0.014, 0.03, Color("#3b2346"), Vector3.ZERO)
	hub.rotation.x = PI / 2.0
	_index_gear.add_child(hub)

	# The polishing lap: a second, gleaming disc with its pot of polish.
	_lap = Node3D.new()
	_lap.name = "PolishingLap"
	_lap.position = Vector3(0.18, top, 0.07)
	desk.add_child(_lap)
	_lap.add_child(Assets.cylinder(0.07, 0.078, 0.018, Color("#7b4fa3"), Vector3(0, 0.009, 0), 0.004))
	var shine := Assets.cylinder(0.068, 0.068, 0.014, Color("#ffb52e"), Vector3(0, 0.025, 0))
	shine.material_override = Assets.flat(Color("#ffb52e"), 0.12, false, 0.3, 0.004)
	_lap.add_child(shine)
	_lap.add_child(Assets.cylinder(0.012, 0.012, 0.022, Color("#3b2346"), Vector3(0, 0.038, 0)))
	_lap.add_child(Assets.cylinder(0.024, 0.024, 0.04, Color("#2ec4b6"), Vector3(0.02, 0.02, -0.1), 0.004))

	Assets.weld(desk, [wheel, _index_gear, _lap])
	Assets.weld(wheel)
	Assets.weld(_index_gear)
	Assets.weld(_lap)

	for i in 9:
		var quad := QuadMesh.new()
		quad.size = Vector2(0.022, 0.022)
		var m: StandardMaterial3D = Assets.flat(Color("#ffd23c") if i % 3 != 0 else Color("#fff6c8"), 0.5, true).duplicate()
		m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		m.billboard_keep_scale = true
		var spark := Assets.mesh_node(quad, m)
		spark.visible = false
		desk.add_child(spark)
		_sparks.append({"node": spark, "velocity": Vector3.ZERO, "age": _rng.randf() * 0.3, "life": 0.3})

func _process(delta: float) -> void:
	speed = move_toward(speed, SPIN if busy else 0.0, delta * 30.0)
	if speed > 0.0:
		wheel.rotation.y = fmod(wheel.rotation.y + speed * delta, TAU)
	for s in _sparks:
		var node: MeshInstance3D = s.node
		s.age += delta
		if s.age >= s.life:
			if not busy:
				node.visible = false
				continue
			s.age = 0.0
			s.life = 0.18 + _rng.randf() * 0.22
			node.position = WHEEL_AT + Vector3(-0.03, 0.03, -0.01)
			s.velocity = Vector3(_rng.randf_range(-0.8, 0.1), _rng.randf_range(0.2, 0.9), _rng.randf_range(-0.2, 0.7))
			node.visible = true
		if node.visible:
			s.velocity.y -= 2.8 * delta
			node.position += (s.velocity as Vector3) * delta
			node.scale = Vector3.ONE * maxf(0.05, 1.0 - s.age / s.life)
