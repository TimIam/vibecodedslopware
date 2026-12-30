extends Node3D
## The cutting station, the jeweler's bench and the manager's desk, built from plain shapes. (shop.gd says where people stand
## at them; room.gd builds the inspection counter.)
##
## The cutting station is the left-hand end of the front counters: a table with its wheel, worked from
## the staff's side, its customers across it. The jeweler's bench stands west of it, or in its place until
## there is a cutting station. Nobody is served across it.
## The manager's desk stands behind the counters, looking over them; it comes with the first employee.

const Assets = preload("res://shop/assets.gd")

const LOW_TOP := 0.35                              # the table's top in its own space, which is
const SCALE := 1.25                               # drawn this much bigger
const DESK_TOP := LOW_TOP * SCALE
const DESK_AT := Vector3(-2.2, 0.0, 0.0)
const DESK_SIZE := Vector2(0.68, 0.43)
const BENCH_AT := Vector3(-2.92, 0.0, 0.0)      # beside the cutting station
const BENCH_SIZE := Vector2(0.44, 0.38)
const WHEEL_AT := Vector3(-0.02, LOW_TOP + 0.04, -0.03)    # in the table's own space
const PIECE_AT := Vector3(0.17, LOW_TOP, 0.02)
const PIECE_AT_LAP := Vector3(-0.2, LOW_TOP, 0.1)         # beside the wheel when the lap has that place
const MANAGER_AT := Vector3(-0.1, 0.0, 1.55)
const MANAGER_SIZE := Vector2(1.0, 0.46)
const MANAGER_TOP := 0.44
const SEAT_AT := Vector3(-2.54, 0.0, 1.47)    # the break chair; shop.gd takes it from here
const SEAT_YAW := -0.35                        # facing the room, turned a little to the table
const TABLE_AT := Vector3(-2.99, 0.0, 1.73)    # the break table, against the left-hand wall
const TABLE_SIZE := Vector2(0.36, 0.82)        # out from the wall, and along it
const TABLE_TOP := 0.34
const SCREEN_AT := Vector3(-0.3, 0.0, -0.06)   # the computer's foot, on the manager's desk
const SPIN := 16.0
## Your desk (wood, writing cloth) and chair by what you bought for your office.
const DESK_LOOKS := {"desk_oak": [Color("#7a3f2c"), Color("#1f7d6c")], "desk_walnut": [Color("#4e2a1c"), Color("#1f6d52")],
	"desk_marble": [Color("#e4e1ea"), Color("#8c93ac")], "desk_gold": [Color("#e3a521"), Color("#b0203f")]}
const CHAIR_LOOKS := {"chair_swivel": Color("#a33a56"), "chair_leather": Color("#6b3a24"),
	"chair_velvet": Color("#7a2f7e"), "chair_throne": Color("#b0203f")}

var desk: Node3D
var wheel: Node3D
var owned := false
var desk_look := "desk_oak"      # what you bought for your office (data/suite.gd)
var chair_look := "chair_swivel"
var busy := false
var speed := 0.0
var checking := false         # the hired cutter has lifted the stone off the wheel to look at it
var _stick: Array = []        # the arm's own dop stick and stone, away while the cutter holds one
var manager: Node3D           # the manager's desk
var nook: Node3D                 # the chair and table for breaks, there with the manager's desk
var bench: Node3D             # the jeweler's

var _index_gear: Node3D
var _lap: Node3D
var _piece: Node3D            # a customer's stone, cut and waiting on the table
var _piece_age := 0.0
var _sparks: Array = []      # {node, velocity, age, life}
var _rng := RandomNumberGenerator.new()

func build() -> void:
	_rng.seed = 12
	_build_desk()
	desk.visible = false
	_build_bench()
	bench.visible = false
	_build_manager()
	_build_nook()
	manager.visible = false
	nook.visible = false

## What stands behind the counters, as room.staff_blocks gives furniture. (The cutting table is in line
## with the front counters, which nobody walks through from either side.)
func staff_blocks() -> Array:
	if not manager.visible:
		return []
	return [Rect2(MANAGER_AT.x - MANAGER_SIZE.x * 0.5, MANAGER_AT.z - MANAGER_SIZE.y * 0.5, MANAGER_SIZE.x, MANAGER_SIZE.y),
		Rect2(TABLE_AT.x - TABLE_SIZE.x * 0.5, TABLE_AT.z - TABLE_SIZE.y * 0.5, TABLE_SIZE.x, TABLE_SIZE.y)]

## What the view from the manager's desk takes in of the break area: the table against the wall, and
## the head of whoever is in the chair.
func break_points() -> Array:
	if not nook.visible:
		return []
	var out := TABLE_SIZE * 0.5
	return [TABLE_AT + Vector3(-out.x, TABLE_TOP, out.y), TABLE_AT + Vector3(-out.x, TABLE_TOP + 0.28, -out.y),
		SEAT_AT + Vector3(-0.2, 1.1, 0)]

func set_bench(on: bool) -> void:
	bench.visible = on
	bench.position = BENCH_AT if owned else DESK_AT

## The middle of the computer's screen, to tap on.
func computer_position() -> Vector3:
	return MANAGER_AT + SCREEN_AT + Vector3(0, MANAGER_TOP + 0.155, 0)

## The wheel's place in the world, for the cutter to look at.
func wheel_position() -> Vector3:
	return DESK_AT + WHEEL_AT * SCALE

## A finished stone is set down on the table for its customer.
func put_piece(node: Node3D) -> void:
	clear_piece()
	_piece = node
	_piece_age = 0.0
	node.set_meta("size", node.scale / SCALE)
	node.position = PIECE_AT_LAP if _lap.visible else PIECE_AT
	desk.add_child(node)
	node.scale = Vector3.ONE * 0.01

func has_piece() -> bool:
	return _piece != null

func clear_piece() -> void:
	if _piece != null:
		_piece.queue_free()
	_piece = null

func set_manager(on: bool) -> void:
	manager.visible = on
	nook.visible = on

## Your own desk and chair, in the colors you chose for your office.
func set_look(desk_id: String, chair_id: String) -> void:
	if desk_id == desk_look and chair_id == chair_look:
		return
	desk_look = desk_id
	chair_look = chair_id
	var shown := manager.visible
	remove_child(manager)
	manager.queue_free()
	_build_manager()
	manager.visible = shown

func set_desk(is_owned: bool, tools: Array) -> void:
	owned = is_owned
	desk.visible = is_owned
	_index_gear.visible = "dops" in tools
	_lap.visible = "polisher" in tools
	if not is_owned:
		busy = false
		clear_piece()

func has_index_gear() -> bool:
	return _index_gear.visible

func has_polishing_lap() -> bool:
	return _lap.visible

func set_busy(on: bool) -> void:
	busy = on and owned

## The cutter has the dop stick in their own hand.
func hold_stick(held: bool) -> void:
	for node: Node3D in _stick:
		node.visible = not held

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

## A sign with words on both faces of a desk, `out` from its middle; with a cut gem over them, or not.
func _sign(holder: Node3D, words: String, size: Vector2, y: float, out: float, gem: bool) -> void:
	var ink := Color("#3b2346")
	for face in [1.0, -1.0]:
		var z: float = face * out
		holder.add_child(Assets.box(Vector3(size.x, size.y, 0.012), Color("#fff6ea"), Vector3(0, y, z), 0.006))
		if gem:
			var top := Assets.cylinder(0.026, 0.044, 0.02, Color("#e8486f"), Vector3(0, y + 0.045, z + face * 0.008), 0.004)
			var point := Assets.cylinder(0.044, 0.0, 0.04, Color("#e8486f"), Vector3(0, y + 0.015, z + face * 0.008), 0.004)
			for part in [top, point]:
				(part.mesh as CylinderMesh).radial_segments = 6
				part.scale.z = 0.12
				holder.add_child(part)
		var label := Label3D.new()
		label.text = words
		label.font_size = 64
		label.pixel_size = size.x * 0.88 / (words.length() * 40.0)
		label.modulate = ink
		label.outline_size = 0
		label.double_sided = false
		label.position = Vector3(0, y - (0.045 if gem else 0.0), z + face * 0.009)
		label.rotation.y = 0.0 if face > 0.0 else PI
		holder.add_child(label)

## Where the staff take their breaks: a long table against the left-hand wall, with a coffee maker, two
## mugs and an open box of donuts, and a chair beside it.
func _build_nook() -> void:
	nook = Node3D.new()
	nook.name = "BreakNook"
	add_child(nook)
	var gold := Color("#eab552")
	var teal := Color("#2ec4b6")
	var ink := Color("#3b2346")
	var seat := Node3D.new()
	seat.position = SEAT_AT
	seat.rotation.y = SEAT_YAW
	nook.add_child(seat)
	seat.add_child(Assets.box(Vector3(0.28, 0.04, 0.24), teal, Vector3(0, 0.23, -0.03), 0.007))
	seat.add_child(Assets.box(Vector3(0.28, 0.24, 0.04), teal, Vector3(0, 0.4, -0.15), 0.007))
	for x in [-0.11, 0.11]:
		for z in [-0.13, 0.07]:
			seat.add_child(Assets.cylinder(0.014, 0.012, 0.21, gold, Vector3(x, 0.105, z)))
	var table := Node3D.new()
	table.position = TABLE_AT
	nook.add_child(table)
	var half := TABLE_SIZE * 0.5
	var top := TABLE_TOP
	table.add_child(Assets.box(Vector3(TABLE_SIZE.x, 0.03, TABLE_SIZE.y), Color("#fff6ea"), Vector3(0, top - 0.015, 0), 0.008))
	table.add_child(Assets.box(Vector3(TABLE_SIZE.x + 0.008, 0.012, TABLE_SIZE.y + 0.008), teal, Vector3(0, top - 0.028, 0)))
	for x in [-half.x + 0.035, half.x - 0.035]:
		for z in [-half.y + 0.035, half.y - 0.035]:
			table.add_child(Assets.cylinder(0.018, 0.015, top - 0.03, Color("#8b96b8"), Vector3(x, (top - 0.03) * 0.5, z), 0.005))
	var maker := Node3D.new()
	maker.position = Vector3(-0.03, top, -0.27)
	table.add_child(maker)
	_coffee_maker(maker)
	# Two clean mugs.
	for at in [Vector3(-0.08, 0, -0.08), Vector3(0.04, 0, -0.04)]:
		var colour := Color("#ff6f9c") if at.x < 0.0 else Color("#ffc531")
		table.add_child(Assets.cylinder(0.035, 0.031, 0.075, colour, at + Vector3(0, top + 0.0375, 0), 0.006))
		table.add_child(Assets.cylinder(0.027, 0.027, 0.004, ink, at + Vector3(0, top + 0.077, 0)))
		var ear := Assets.torus(0.012, 0.022, colour, at + Vector3(0.02, top + 0.04, 0.032))
		ear.rotation = Vector3(0, -1.0, PI / 2.0)
		table.add_child(ear)
	var box := Node3D.new()
	box.position = Vector3(0.0, top, 0.2)
	table.add_child(box)
	_donut_box(box)
	Assets.weld(nook)

## A drip coffee maker, its front toward the room (+X): the tank up the back, the top with its filter
## basket over a glass pot of coffee, and the little red light.
func _coffee_maker(holder: Node3D) -> void:
	var black := Color("#2b2d42")
	var steel := Color("#c3c9dc")
	holder.add_child(Assets.box(Vector3(0.19, 0.035, 0.15), black, Vector3(0, 0.0175, 0), 0.007))
	holder.add_child(Assets.box(Vector3(0.065, 0.2, 0.15), black, Vector3(-0.0625, 0.135, 0), 0.007))
	holder.add_child(Assets.box(Vector3(0.19, 0.07, 0.15), black, Vector3(0, 0.27, 0), 0.008))
	holder.add_child(Assets.box(Vector3(0.196, 0.014, 0.156), steel, Vector3(0, 0.308, 0), 0.003))
	holder.add_child(Assets.cylinder(0.05, 0.03, 0.035, black, Vector3(0.025, 0.218, 0), 0.004))    # the filter basket
	# The pot: coffee up to the middle, clear glass above it, a lid and a handle.
	holder.add_child(Assets.cylinder(0.058, 0.05, 0.07, Color("#6b3a22"), Vector3(0.028, 0.072, 0), 0.006))
	var glass := Assets.cylinder(0.048, 0.058, 0.055, Color("#bfe6f7"), Vector3(0.028, 0.134, 0))
	glass.material_override = Assets.flat(Color(0.82, 0.94, 1.0, 0.45), 0.05)
	holder.add_child(glass)
	holder.add_child(Assets.cylinder(0.04, 0.05, 0.022, Color("#e8486f"), Vector3(0.028, 0.171, 0), 0.004))
	for part in [[Vector3(0.014, 0.014, 0.045), Vector3(0.028, 0.15, 0.072)],
			[Vector3(0.014, 0.095, 0.014), Vector3(0.028, 0.11, 0.09)],
			[Vector3(0.014, 0.014, 0.038), Vector3(0.028, 0.07, 0.07)]]:
		holder.add_child(Assets.box(part[0], black, part[1], 0.003))
	var light := Assets.ball(0.012, Color("#ff5a4f"), Vector3(0.096, 0.02, -0.048))
	light.material_override = Assets.flat(Color("#ff5a4f"), 0.3, true)
	holder.add_child(light)

## A pink bakery box with its lid up against the wall side, and six donuts in it.
func _donut_box(holder: Node3D) -> void:
	var pink := Color("#ff9fbd")
	var inside := Color("#fff6ea")
	var wide := Vector2(0.23, 0.33)    # out from the wall, and along it
	holder.add_child(Assets.box(Vector3(wide.x, 0.01, wide.y), inside, Vector3(0, 0.005, 0), 0.003))
	for x in [-wide.x * 0.5, wide.x * 0.5]:
		holder.add_child(Assets.box(Vector3(0.012, 0.045, wide.y + 0.012), pink, Vector3(x, 0.0225, 0), 0.004))
	for z in [-wide.y * 0.5, wide.y * 0.5]:
		holder.add_child(Assets.box(Vector3(wide.x, 0.045, 0.012), pink, Vector3(0, 0.0225, z), 0.004))
	var lid := Node3D.new()    # hinged along the wall side, tipped a little past upright
	lid.position = Vector3(-wide.x * 0.5, 0.047, 0)
	lid.rotation.z = 1.85
	holder.add_child(lid)
	var deep := wide.x - 0.04
	lid.add_child(Assets.box(Vector3(deep, 0.012, wide.y + 0.012), pink, Vector3(deep * 0.5, 0, 0), 0.004))
	lid.add_child(Assets.box(Vector3(deep - 0.028, 0.004, wide.y - 0.02), inside, Vector3(deep * 0.5, -0.008, 0)))
	var badge := Assets.torus(0.014, 0.038, Color("#ff6f9c"), Vector3(deep * 0.5, -0.012, 0))
	lid.add_child(badge)
	var icing := [Color("#ff6f9c"), Color("#6b3a22"), Color("#8dffd9"), Color("#fff6c8"), Color("#7b4fa3"), Color("#ffc531")]
	for i in 6:
		var at := Vector3(-0.052 + (i % 2) * 0.104, 0.028, -0.104 + (i / 2) * 0.104)
		var dough := Assets.torus(0.012, 0.047, Color("#d99a55"), at)
		holder.add_child(dough)
		var top := Assets.torus(0.015, 0.044, icing[i], at + Vector3(0, 0.01, 0))
		top.scale.y = 0.65
		holder.add_child(top)

## The jeweler's bench: a tray of rings, a ring stick, a little anvil, pliers, a glass and a lamp.
func _build_bench() -> void:
	bench = Node3D.new()
	bench.name = "JewelerBench"
	bench.position = DESK_AT
	bench.scale = Vector3.ONE * SCALE
	add_child(bench)
	var top := LOW_TOP
	var gold := Color("#eab552")
	var ink := Color("#3b2346")
	_table(bench, BENCH_SIZE.x / SCALE, BENCH_SIZE.y / SCALE, top, Color("#8a5236"))
	_sign(bench, "JEWELER", Vector2(0.27, 0.15), 0.165, 0.152 - 0.016, true)
	# The leather skin that catches the filings, and a velvet tray with three rings on it.
	bench.add_child(Assets.box(Vector3(0.16, 0.006, 0.19), Color("#b9784a"), Vector3(0.0, top + 0.003, 0.02), 0.002))
	bench.add_child(Assets.box(Vector3(0.11, 0.012, 0.085), Color("#7a2f62"), Vector3(-0.085, top + 0.011, 0.075), 0.003))
	var colours := [Color("#e8486f"), Color("#4a7cf0"), Color("#27b77a")]
	for i in 3:
		var at := Vector3(-0.115 + i * 0.03, top + 0.02, 0.075)
		var ring := TorusMesh.new()
		ring.inner_radius = 0.008
		ring.outer_radius = 0.013
		var node := Assets.mesh_node(ring, Assets.flat(gold, 0.25, false, 0.2))
		node.position = at
		node.rotation.x = PI / 2.6
		bench.add_child(node)
		bench.add_child(_gem_at(colours[i], 0.008, at + Vector3(0, 0.012, -0.004)))
	# The ring stick, lying across, and the anvil.
	var stick := Assets.cylinder(0.008, 0.017, 0.15, gold, Vector3(0.075, top + 0.022, 0.07))
	stick.rotation = Vector3(0, -0.5, PI / 2.0)
	bench.add_child(stick)
	bench.add_child(Assets.box(Vector3(0.05, 0.028, 0.035), Color("#6f7a9a"), Vector3(0.1, top + 0.014, -0.045), 0.006))
	bench.add_child(Assets.box(Vector3(0.085, 0.016, 0.035), Color("#8b96b8"), Vector3(0.1, top + 0.036, -0.045), 0.005))
	# Pliers with teal grips.
	for side in [-1.0, 1.0]:
		var grip := Assets.box(Vector3(0.075, 0.01, 0.011), Color("#2ec4b6"), Vector3(-0.005, top + 0.011, -0.02 + side * 0.014), 0.003)
		grip.rotation.y = side * 0.2
		bench.add_child(grip)
		var jaw := Assets.box(Vector3(0.04, 0.008, 0.007), ink, Vector3(-0.058, top + 0.011, -0.02 - side * 0.004), 0.002)
		jaw.rotation.y = -side * 0.12
		bench.add_child(jaw)
	# A magnifying glass on its stalk, and the lamp.
	bench.add_child(Assets.cylinder(0.02, 0.025, 0.01, ink, Vector3(-0.13, top + 0.005, -0.075), 0.003))
	bench.add_child(Assets.cylinder(0.005, 0.005, 0.1, gold, Vector3(-0.13, top + 0.055, -0.075)))
	var rim := TorusMesh.new()
	rim.inner_radius = 0.026
	rim.outer_radius = 0.034
	var glass := Assets.mesh_node(rim, Assets.flat(gold, 0.3, false, 0.2))
	glass.position = Vector3(-0.13, top + 0.135, -0.075)
	glass.rotation.x = PI / 2.0
	bench.add_child(glass)
	_lamp(bench, Vector3(0.13, top, -0.11), -1.0)
	Assets.weld(bench)

func _gem_at(colour: Color, radius: float, at: Vector3) -> MeshInstance3D:
	var gem := _stone(colour, radius)
	gem.position = at
	return gem

## The manager's own desk: a broad top on two drawer blocks, a screen, a ledger, a lamp, a mug, a name
## plate for whoever comes round the front, and a high-backed chair.
func _build_manager() -> void:
	manager = Node3D.new()
	manager.name = "ManagerDesk"
	manager.position = MANAGER_AT
	add_child(manager)
	var wood: Color = DESK_LOOKS[desk_look][0]
	var cloth: Color = DESK_LOOKS[desk_look][1]
	var gold := Color("#eab552")
	var ink := Color("#3b2346")
	var wide := MANAGER_SIZE.x
	var deep := MANAGER_SIZE.y
	var top := MANAGER_TOP
	manager.add_child(Assets.box(Vector3(wide, 0.04, deep), wood.lightened(0.08), Vector3(0, top - 0.02, 0), 0.007))
	manager.add_child(Assets.box(Vector3(wide + 0.012, 0.012, deep + 0.012), gold, Vector3(0, top - 0.038, 0)))
	manager.add_child(Assets.box(Vector3(wide * 0.62, 0.005, deep * 0.66), cloth, Vector3(0, top + 0.002, 0.03)))
	manager.add_child(Assets.box(Vector3(wide - 0.08, top - 0.1, 0.025), wood, Vector3(0, top * 0.5 + 0.03, -deep * 0.5 + 0.04), 0.005))
	for x in [-wide * 0.5 + 0.13, wide * 0.5 - 0.13]:
		manager.add_child(Assets.box(Vector3(0.22, top - 0.05, deep - 0.06), wood, Vector3(x, (top - 0.05) * 0.5, 0), 0.006))
		for y in [0.1, 0.21, 0.32]:
			manager.add_child(Assets.box(Vector3(0.18, 0.09, 0.012), wood.lightened(0.14), Vector3(x, y, deep * 0.5 - 0.028)))
			manager.add_child(Assets.ball(0.012, Color("#ffc531"), Vector3(x, y, deep * 0.5 - 0.016)))
	# The name plate stands at the front edge.
	var plate := Node3D.new()
	plate.position = Vector3(0.0, top, -deep * 0.5 + 0.045)
	manager.add_child(plate)
	_sign(plate, "MANAGER", Vector2(0.3, 0.07), 0.037, 0.008, false)
	# The screen, turned to whoever sits here.
	var screen := Node3D.new()
	screen.position = SCREEN_AT + Vector3(0, top, 0)
	screen.rotation.y = 0.35
	manager.add_child(screen)
	screen.add_child(Assets.cylinder(0.05, 0.06, 0.014, ink, Vector3(0, 0.007, 0), 0.004))
	screen.add_child(Assets.cylinder(0.012, 0.012, 0.07, ink, Vector3(0, 0.045, 0)))
	screen.add_child(Assets.box(Vector3(0.25, 0.17, 0.02), Color("#fff6ea"), Vector3(0, 0.155, 0), 0.006))
	screen.add_child(Assets.box(Vector3(0.22, 0.14, 0.004), Color("#2b6f86"), Vector3(0, 0.155, 0.012)))
	for i in 4:    # the day's takings, going up
		screen.add_child(Assets.box(Vector3(0.03, 0.025 + i * 0.024, 0.004), [Color("#ffc531"), Color("#ff6f9c"),
			Color("#8dffd9"), Color("#fff6c8")][i], Vector3(-0.066 + i * 0.044, 0.1 + (0.025 + i * 0.024) * 0.5, 0.015)))
	# An open ledger and a pen, a mug, and the lamp.
	for side in [-1.0, 1.0]:
		var page := Assets.box(Vector3(0.11, 0.012, 0.15), Color("#fffaf0"), Vector3(0.05 + side * 0.056, top + 0.012, 0.08), 0.004)
		page.rotation.z = side * 0.07
		manager.add_child(page)
		for i in 4:
			manager.add_child(Assets.box(Vector3(0.07, 0.002, 0.005), Color("#9aa3bd"), Vector3(0.05 + side * 0.056, top + 0.021, 0.03 + i * 0.03)))
	var pen := Assets.cylinder(0.006, 0.006, 0.12, Color("#e8486f"), Vector3(0.21, top + 0.008, 0.09))
	pen.rotation = Vector3(PI / 2.0, 0.4, 0)
	manager.add_child(pen)
	manager.add_child(Assets.cylinder(0.032, 0.028, 0.06, Color("#ff6f9c"), Vector3(0.31, top + 0.03, 0.08), 0.005))
	manager.add_child(Assets.cylinder(0.026, 0.026, 0.004, Color("#5a2f22"), Vector3(0.31, top + 0.06, 0.08)))
	_lamp(manager, Vector3(0.4, top, -0.1), -1.0)
	# The chair, behind whoever stands at the desk.
	var chair := Node3D.new()
	chair.position = Vector3(0, 0, 0.84)
	manager.add_child(chair)
	var leather: Color = CHAIR_LOOKS[chair_look]
	if chair_look == "chair_throne":    # two gold knobs on the back
		for x in [-0.16, 0.16]:
			chair.add_child(Assets.ball(0.04, Color("#f4bd2f"), Vector3(x, 0.73, 0.13), 0.005))
	chair.add_child(Assets.cylinder(0.02, 0.02, 0.2, gold, Vector3(0, 0.13, 0)))
	for i in 5:
		var a := i * TAU / 5.0
		var foot := Assets.box(Vector3(0.14, 0.02, 0.026), ink, Vector3(cos(a) * 0.07, 0.025, -sin(a) * 0.07))
		foot.rotation.y = a
		chair.add_child(foot)
	chair.add_child(Assets.box(Vector3(0.32, 0.06, 0.28), leather, Vector3(0, 0.25, 0), 0.007))
	chair.add_child(Assets.box(Vector3(0.32, 0.42, 0.05), leather, Vector3(0, 0.48, 0.13), 0.007))
	for x in [-0.17, 0.17]:
		chair.add_child(Assets.box(Vector3(0.03, 0.03, 0.22), gold, Vector3(x, 0.37, 0.02), 0.004))
		chair.add_child(Assets.box(Vector3(0.025, 0.12, 0.025), gold, Vector3(x, 0.31, -0.05)))
	Assets.weld(manager)

func _build_desk() -> void:
	desk = Node3D.new()
	desk.name = "CuttingDesk"
	desk.position = DESK_AT
	desk.scale = Vector3.ONE * SCALE
	add_child(desk)
	var top := LOW_TOP
	_table(desk, 0.54, 0.34, top, Color("#a8633f"))
	_sign(desk, "GEM CUTTING", Vector2(0.38, 0.17), 0.175, 0.17 - 0.03, true)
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
	var held := _stone(Color("#e8486f"), 0.022)
	_part(desk, held, Vector3(-0.022, top + 0.062, -0.045))
	_stick = [dop, held]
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

	Assets.weld(desk, [wheel, _index_gear, _lap] + _stick)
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
	if _piece != null and _piece_age < 0.4:    # pops up as it is set down
		_piece_age += delta
		var k := clampf(_piece_age / 0.4, 0.0, 1.0)
		_piece.scale = (_piece.get_meta("size") as Vector3) * maxf(0.02, k * (1.0 + 0.7 * (1.0 - k)))
	speed = move_toward(speed, SPIN if busy else 0.0, delta * 30.0)
	if speed > 0.0:
		wheel.rotation.y = fmod(wheel.rotation.y + speed * delta, TAU)
	for s in _sparks:
		var node: MeshInstance3D = s.node
		s.age += delta
		if s.age >= s.life:
			if not busy or checking:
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
