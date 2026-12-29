extends Node3D
## The things that move on the counters: the jewelry for sale (and its hops), the velvet tray with a
## customer's stone, and the money (bills.gd). Stones, bills and coins are rigid bodies.
## A stone or a customer's piece lies at one of two places: "register" or "inspect".

const Assets = preload("res://shop/assets.gd")
const Gems = preload("res://data/gems.gd")
const Bills = preload("res://shop/bills.gd")
const Business = preload("res://data/business.gd")
const Damage = preload("res://shop/damage.gd")

const LAYER_WORLD := 1
const LAYER_MONEY := 4
const LAYER_STONE := 8
const LAYER_LIP := 16           # an unseen edge round the counter top, for money only
const PLACES := ["register", "inspect"]
const TRAY_AT := Vector3(0.1, 0.48, 0.07)       # the velvet tray at the register, out only for a stone
const INSPECT_TRAY := Vector3(1.74, 0.48, 0.03) # the inspection counter's own, always there
const ARROW_TOP := 0.215        # the point of a highlight arrow, on the counter's front face
const ARROW_Z := 0.285
const HOP_SPOT := Vector3(0.43, 0.48, 0.05)     # by the register
const ITEM_SCALE := 1.25
const ITEM_ROOM := 0.182          # height under the counter's glass
const MOST := 24
## Columns along the front counter, in the order they fill: the middle case, then away to the left.
## Nothing goes to the right, where the till and the cashier are in the way. Up to fifteen pieces
## stay in the middle case, which a phone shows without stepping back.
const FOUR := [-0.13, 0.13, -0.39, 0.39]
const COLUMNS := [0.0, -0.21, 0.21, -0.42, 0.42, -0.75, -0.97, -1.19, -1.41]
## The same on an upright phone once the middle case is full: closer together, so that the shop is
## not seen from so far off. Nothing further right than 0.34: the till hides it from up there.
const COLUMNS_TALL := [0.0, -0.17, 0.17, -0.34, 0.34, -0.51, -0.68, -0.85, -1.02]
## Rows from the player's side to the customer's: [depth, sideways stagger, step height, biggest
## scale]. The rows behind stand on velvet steps so they show over the ones in front.
const ROWS_TWO := [[0.085, -0.04, 0.0, 1.15], [-0.085, 0.05, 0.05, 1.1]]
const ROWS_THREE := [[0.118, -0.035, 0.0, 1.0], [0.0, 0.06, 0.036, 0.95], [-0.118, -0.035, 0.072, 0.9]]
const STONE_SCALE := 1.35

var slots: Array = []          # the velvet beds (room.gd); their height is where stock sits
var items := {}                # id -> {node, data, home, lit, taken, size, height}
var places := 8                # how many the counters hold, so pieces keep their spacing as they sell
var tall := false              # an upright screen
var stones := {}               # place -> the stone lying there, see put_stone
var puts := {}                 # place -> the piece a customer put down
# The stone the player is looking at: at the inspection counter if there is one, else the other.
var stone_data: Dictionary:
	get: return {} if _stone_place() == "" else stones[_stone_place()].data
var stone_body: RigidBody3D:
	get: return null if _stone_place() == "" else stones[_stone_place()].body
var stone_resting: bool:
	get: return false if _stone_place() == "" else stones[_stone_place()].resting

var _hops: Array = []          # {node, from, to, t, time, spin, id}
var _marks := {}               # id -> marker node
var _order: Array = []         # ids in the order of their places
var _steps: Array = []         # [x, height, z] of each velvet step under a piece
var _batch: Node3D             # the pieces standing still, welded to save draw calls
var _dirty := false
var _money: Array = []         # {body, age, life, to, sweep, from}
var _trays := {}               # place -> the tray's node
var _tray_tops := {}           # place -> the height of its velvet
var _t := 0.0
var _rng := RandomNumberGenerator.new()

static var _star: ImageTexture

func _ready() -> void:
	_rng.seed = 5
	_make_tray("inspect")

# ---------------- jewelry ----------------

func _jewel_shape(kind: String, colour: Color) -> Node3D:
	var n := Node3D.new()
	var gold := Color("#ffc531")
	var velvet := Color("#4b2a5e")
	match kind:
		"ring":
			n.add_child(Assets.cylinder(0.04, 0.05, 0.022, velvet, Vector3(0, 0.011, 0)))
			var band := Assets.torus(0.022, 0.034, gold, Vector3(0, 0.05, 0), 0.2)
			band.rotation.x = PI / 2.0
			n.add_child(band)
		"necklace":
			n.add_child(Assets.cylinder(0.02, 0.055, 0.09, velvet, Vector3(0, 0.045, 0)))
			var loop := Assets.torus(0.033, 0.04, gold, Vector3(0, 0.06, 0.018), 0.2)
			loop.rotation.x = 1.2
			n.add_child(loop)
		"bracelet":
			n.add_child(Assets.cylinder(0.055, 0.06, 0.025, velvet, Vector3(0, 0.0125, 0)))
			n.add_child(Assets.torus(0.033, 0.046, gold, Vector3(0, 0.032, 0), 0.2))
		"earrings":
			n.add_child(Assets.box(Vector3(0.1, 0.09, 0.02), velvet, Vector3(0, 0.045, 0)))
			for x in [-0.024, 0.024]:
				n.add_child(Assets.ball(0.014, colour, Vector3(x, 0.045, 0.016)))
		"tiara":
			n.add_child(Assets.cylinder(0.06, 0.065, 0.015, velvet, Vector3(0, 0.0075, 0)))
			n.add_child(Assets.torus(0.042, 0.052, gold, Vector3(0, 0.025, 0), 0.2))
			for i in 3:
				n.add_child(Assets.cylinder(0.0, 0.014, 0.04, gold, Vector3((i - 1) * 0.028, 0.048, 0.043)))
	var gem := Assets.ball(0.017, colour, Vector3(0, 0.066 if kind != "earrings" else 0.02, 0.028 if kind != "ring" else 0.0))
	gem.material_override = Assets.flat(colour, 0.1, false, 0.45)
	n.add_child(gem)
	return n

func _jewel_node(data: Dictionary) -> Node3D:
	var kind: String = data.get("kind", "ring")
	var species: String = data.get("species", "diamond")
	var colour: Color = Gems.SPECIES.get(species, {"color": Color.WHITE}).color
	var names := {
		"ring": ["ring_gold", "ring_silver", "ring_box"][absi(hash(str(data.get("id", "")))) % 3],
		"necklace": "necklace_stand", "bracelet": "bracelet_cushion", "earrings": "earring_stand", "tiara": "tiara_stand",
	}
	var node := Assets.make("shop", names.get(kind, "ring_gold"))
	if node != null:
		Assets.paint(node, {"stone": colour})
		Damage.spoil(node, Business.wear(data), str(data.get("id", "")))    # badly cut stones look it
	else:
		node = _jewel_shape(kind, colour)
	var holder := Node3D.new()
	holder.add_child(node)
	holder.scale = Vector3.ONE * minf(ITEM_SCALE, ITEM_ROOM / maxf(0.05, Assets.bounds(node).size.y))
	return holder

func set_stock(list: Array) -> void:
	for id in items.keys():
		items[id].node.queue_free()
	items.clear()
	_order.clear()
	highlight([])
	_hops.clear()
	for i in mini(list.size(), MOST):
		var data: Dictionary = list[i]
		var id := str(data.get("id", "item%d" % i))
		if items.has(id):
			id = "%s#%d" % [id, i]
		var node := _jewel_node(data)
		var height: float = maxf(0.05, Assets.bounds(node.get_child(0)).size.y)
		add_child(node)
		_order.append(id)
		items[id] = {"node": node, "data": data, "home": Vector3.ZERO, "lit": false, "taken": false,
			"size": node.scale, "height": height}
	_arrange()

## How many places the counters have.
func set_places(count: int) -> void:
	count = clampi(count, 1, MOST)
	if count == places:
		return
	places = count
	_arrange()

func set_tall(on: bool) -> void:
	if on == tall:
		return
	tall = on
	_arrange()

## Gives every piece its place: column by column from the middle, front row first.
func _arrange() -> void:
	var count := maxi(places, _order.size())
	var rows: Array = ROWS_TWO if count <= 8 else ROWS_THREE
	var columns := clampi(ceili(count / float(rows.size())), 4, COLUMNS.size())
	var across: Array = FOUR if columns == 4 else (COLUMNS_TALL if tall and columns > 5 else COLUMNS)
	var bed: float = (slots[0] as Vector3).y if not slots.is_empty() else 0.262
	_steps.clear()
	for i in _order.size():
		var item: Dictionary = items[_order[i]]
		var row: Array = rows[i % rows.size()]
		var x: float = across[mini(columns - 1, i / rows.size())] + float(row[1])
		var step: float = row[2]
		item.home = Vector3(x, bed + step, row[0])
		item.size = Vector3.ONE * minf(row[3], (ITEM_ROOM - step * 0.6) / float(item.height))
		if step > 0.0:
			_steps.append([x, step, float(row[0]), bed])
		if not item.taken:
			(item.node as Node3D).position = item.home
			(item.node as Node3D).scale = item.size
	_hops = _hops.filter(func(h): return _is_put(h.node) or items[h.id].taken)
	_weld()

## Pieces standing still are drawn as one mesh per material; one in the air is drawn by itself.
func _weld() -> void:
	_dirty = false
	if _batch != null:
		_batch.queue_free()
	_batch = Node3D.new()
	_batch.name = "StockBatch"
	add_child(_batch)
	var moving := {}
	for h in _hops:
		moving[h.node] = true
	for id in items:
		if items[id].lit:
			moving[items[id].node] = true
	var still := []
	for id in items:
		var node: Node3D = items[id].node
		node.visible = moving.has(node)
		if node.visible:
			continue
		for entry in Assets.gather(node):
			still.append([entry[0], node.transform * (entry[1] as Transform3D)])
	var loose := []
	for step in _steps:
		var box := Assets.box(Vector3(0.17, step[1], 0.09), Color("#6a3a7e"))
		loose.append(box)
		still.append([box, Transform3D(Basis(), Vector3(step[0], step[3] + step[1] * 0.5, step[2]))])
	for mi in Assets.merge(still):
		_batch.add_child(mi)
	for box in loose:
		box.free()

## Glowing rings, sparkles and a bouncing arrow over each.
func highlight(ids: Array) -> void:
	for id in _marks:
		_marks[id].queue_free()
	_marks.clear()
	for id in items:
		if items[id].lit and not items[id].taken:
			(items[id].node as Node3D).scale = items[id].size
			(items[id].node as Node3D).rotation.y = 0.0
		items[id].lit = false
	for raw in ids:
		var id := str(raw)
		if not items.has(id):
			continue
		items[id].lit = true
		var mark := Node3D.new()
		var ring := Assets.torus(0.082, 0.1, Color("#ffd42a"), Vector3(0, 0.006, 0), 1.0)
		# Drawn over whatever stands in front, or a back-row piece on a full shelf loses its ring.
		var through: StandardMaterial3D = Assets.flat(Color(1.0, 0.83, 0.16, 0.85), 0.3, true).duplicate()
		through.no_depth_test = true
		through.render_priority = 2
		ring.material_override = through
		mark.add_child(ring)
		var arrow := Node3D.new()
		var tip := Assets.cylinder(0.0, 0.055, 0.07, Color("#ff4f86"), Vector3(0, -0.035, 0))
		tip.material_override = Assets.flat(Color("#ff4f86"), 0.5, true)
		var stem := Assets.cylinder(0.022, 0.022, 0.06, Color("#ff4f86"), Vector3(0, -0.095, 0))
		stem.material_override = tip.material_override
		arrow.add_child(tip)
		arrow.add_child(stem)
		mark.add_child(arrow)
		for i in 3:
			mark.add_child(_sparkle(0.05, false))
		add_child(mark)
		_marks[id] = mark
	_dirty = true

func take(id: String) -> bool:
	if not items.has(id) or items[id].taken:
		return false
	items[id].taken = true
	var already := 0
	for other in items:
		if other != id and items[other].taken:
			already += 1
	var spot := HOP_SPOT + Vector3(-0.13 * (already % 3), 0, 0.09 * (already % 2))
	# Out of the case it is shown a little bigger.
	_hop(items[id].node, spot, 0.34, 0.62, id, (items[id].size as Vector3) * 1.2)
	return true

func put_piece(data: Dictionary, from: Vector3, at := "register") -> void:
	_clear_put(at)
	var node := _jewel_node(data)
	node.position = from
	node.scale *= 1.3
	add_child(node)
	puts[at] = {"node": node, "id": str(data.get("id", "put"))}
	var spot: Vector3
	if at == "inspect":
		# On the tray, or beside the stone already on it.
		spot = INSPECT_TRAY + (Vector3(-0.19, 0.0, 0.05) if stones.has(at) else Vector3(0.0, 0.02, 0.0))
	else:
		spot = Vector3(-0.2, 0.48, 0.03) if stones.has(at) else Vector3(0.08, 0.48, 0.04)
	_hop(node, spot, 0.22, 0.55, "", node.scale)

func _is_put(node: Node3D) -> bool:
	return puts.values().any(func(p): return p.node == node)

func _hop(node: Node3D, to: Vector3, height: float, time: float, id: String, size: Vector3) -> void:
	for h in _hops.duplicate():
		if h.node == node:
			_hops.erase(h)
	_hops.append({"node": node, "from": node.position, "to": to, "t": 0.0, "time": time, "height": height,
		"base": size, "id": id})
	node.visible = true
	if not _is_put(node):
		_dirty = true

func _clear_put(at: String) -> void:
	if not puts.has(at):
		return
	var node: Node3D = puts[at].node
	for h in _hops.duplicate():
		if h.node == node:
			_hops.erase(h)
	node.queue_free()
	puts.erase(at)

## The fetched pieces are in jewelry boxes at the till: tuck the loose ones out of sight, or
## show them again (the sale was called off).
func stow_fetched(hide: bool) -> void:
	var changed := false
	for id in items:
		var item: Dictionary = items[id]
		if not item.taken:
			continue
		_hops = _hops.filter(func(h): return h.id != id)
		(item.node as Node3D).position = HOP_SPOT
		(item.node as Node3D).scale = Vector3.ONE * 0.001 if hide else item.size as Vector3
		changed = true
	if changed:
		_weld()

## Takes the stone and the customer's piece away from a counter ("" for both). Clearing the
## register also puts picked-up stock back in its case.
func clear_counter(at := "") -> void:
	for place in PLACES:
		if at == "" or at == place:
			clear_stone(place)
			_clear_put(place)
	if at == "inspect":
		return
	for id in items:
		if items[id].taken:
			items[id].taken = false
			_hop(items[id].node, items[id].home, 0.25, 0.5, id, items[id].size)

# ---------------- the stone ----------------

func _tray_at(at: String) -> Vector3:
	return INSPECT_TRAY if at == "inspect" else TRAY_AT

func _make_tray(at: String) -> void:
	if _trays.has(at):
		return
	var tray := Node3D.new()
	tray.position = _tray_at(at)
	var top_at := 0.016
	var half := Vector2(0.135, 0.095)
	var node := Assets.make("shop", "stone_tray")
	if node != null:
		Assets.paint(node)
		var box := Assets.bounds(node)
		half = Vector2(box.size.x, box.size.z) * 0.5
		var top = Assets.anchor("stone_tray", "top")
		top_at = Assets.vec(top).y if top != null else _surface_height(node, box)
	else:
		node = Node3D.new()
		node.add_child(Assets.box(Vector3(0.27, 0.016, 0.19), Color("#eab552"), Vector3(0, 0.008, 0), 0.004))
		node.add_child(Assets.box(Vector3(0.245, 0.006, 0.165), Color("#4b2a5e"), Vector3(0, 0.017, 0)))
		top_at = 0.02
	tray.add_child(node)
	# What the stone lands on: the velvet and a low rim.
	var body := StaticBody3D.new()
	body.collision_layer = LAYER_WORLD
	body.collision_mask = 0
	var walls := [
		[Vector3(half.x * 2.0, 0.06, half.y * 2.0), Vector3(0, top_at - 0.03, 0)],
		[Vector3(0.02, 0.09, half.y * 2.0), Vector3(half.x, top_at + 0.02, 0)],
		[Vector3(0.02, 0.09, half.y * 2.0), Vector3(-half.x, top_at + 0.02, 0)],
		[Vector3(half.x * 2.0, 0.09, 0.02), Vector3(0, top_at + 0.02, half.y)],
		[Vector3(half.x * 2.0, 0.09, 0.02), Vector3(0, top_at + 0.02, -half.y)],
	]
	for w in walls:
		var shape := CollisionShape3D.new()
		var s := BoxShape3D.new()
		s.size = w[0]
		shape.shape = s
		shape.position = w[1]
		body.add_child(shape)
	tray.add_child(body)
	add_child(tray)
	_trays[at] = tray
	_tray_tops[at] = top_at

## The height of the tray's surface in its middle.
func _surface_height(node: Node3D, box: AABB) -> float:
	var best := -1.0
	var from := Vector3(box.get_center().x + 0.011, box.end.y + 0.2, box.get_center().z + 0.007)
	for mi in Assets.meshes(node):
		var faces: PackedVector3Array = mi.mesh.get_faces()
		var t: Transform3D = node.transform * mi.transform
		for i in range(0, faces.size(), 3):
			var hit = Geometry3D.ray_intersects_triangle(from, Vector3.DOWN, t * faces[i], t * faces[i + 1], t * faces[i + 2])
			if hit == null:
				hit = Geometry3D.ray_intersects_triangle(from, Vector3.DOWN, t * faces[i + 2], t * faces[i + 1], t * faces[i])
			if hit != null:
				best = maxf(best, (hit as Vector3).y)
	return best if best >= 0.0 else box.end.y * 0.6

## A plain cut gem: a flat table, a ring of crown facets and a point below.
func _gem_mesh(cut: String) -> ArrayMesh:
	var sides := 12
	var sx := 1.0
	var sz := 1.0
	match cut:
		"oval":
			sz = 0.76
		"step":
			sides = 8
			sz = 0.75
		"cushion":
			sides = 8
			sz = 0.95
	var table := []
	var girdle := []
	for i in sides:
		var a := TAU * (i + 0.5) / sides
		var dir := Vector3(cos(a) * sx, 0, sin(a) * sz)
		table.append(dir * 0.021 + Vector3(0, 0.038, 0))
		girdle.append(dir * 0.036 + Vector3(0, 0.026, 0))
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for i in sides:
		var j := (i + 1) % sides
		for v in [Vector3(0, 0.038, 0), table[i], table[j], table[i], girdle[i], girdle[j], table[i], girdle[j], table[j],
				girdle[i], Vector3.ZERO, girdle[j]]:
			st.add_vertex(v)
	st.generate_normals()
	return st.commit()

func put_stone(data: Dictionary, at := "inspect", from_height := 0.17) -> void:
	clear_stone(at)
	_make_tray(at)
	var cut: String = data.get("cut", "brilliant")
	var colour: Color = data.get("color", Color(0.83, 0.94, 1.0))
	var look := StandardMaterial3D.new()
	look.albedo_color = Color(colour, 0.86)
	look.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
	look.roughness = 0.08
	look.metallic = 0.25
	look.metallic_specular = 1.0
	look.emission_enabled = true
	look.emission = colour
	look.emission_energy_multiplier = 0.28
	look.cull_mode = BaseMaterial3D.CULL_DISABLED

	var node := Assets.make("shop", "stone_" + cut)
	if node == null:
		node = Assets.mesh_node(_gem_mesh(cut), null)
	var carats := float(data.get("carats", 1.2))
	var size := STONE_SCALE * clampf(0.85 + carats * 0.12, 0.9, 1.15)
	node.scale *= size
	for mi in Assets.meshes(node):
		mi.material_override = look
	var box := Assets.bounds(node)
	node.position -= box.get_center()

	var body := RigidBody3D.new()
	body.mass = 0.05
	body.collision_layer = LAYER_STONE
	body.collision_mask = LAYER_WORLD
	body.continuous_cd = true
	var bounce := PhysicsMaterial.new()
	bounce.bounce = 0.32
	bounce.friction = 0.8
	body.physics_material_override = bounce
	var shape := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(box.size.x, maxf(0.045, box.size.y), box.size.z)
	s.margin = 0.006
	shape.shape = s
	body.add_child(shape)
	body.add_child(node)
	body.position = _tray_at(at) + Vector3(0, float(_tray_tops[at]) + from_height, 0)
	body.rotation = Vector3(0.5, _rng.randf_range(-0.6, 0.6), 0.35)
	body.angular_velocity = Vector3(2.0, 3.0, -1.5)
	add_child(body)
	var sparkles := []
	for i in 4:
		var spark := _sparkle(0.03)
		spark.set_meta("angle", i * 1.7)
		add_child(spark)
		sparkles.append(spark)
	stones[at] = {"data": data, "body": body, "resting": false, "age": 0.0, "from": Transform3D.IDENTITY,
		"half": box.size.y * 0.5, "sparkles": sparkles}

func _stone_place() -> String:
	if stones.has("inspect"):
		return "inspect"
	return "register" if stones.has("register") else ""

## Where the stone at a place is (for clicking and the camera); "" for the one being looked at.
func stone_position(at := "") -> Vector3:
	var place := _stone_place() if at == "" else at
	if not stones.has(place):
		return _tray_at(place) + Vector3(0, 0.05, 0)
	return stones[place].body.position

func clear_stone(at := "") -> void:
	for place in PLACES:
		if at != "" and at != place:
			continue
		if stones.has(place):
			stones[place].body.queue_free()
			for s in stones[place].sparkles:
				s.queue_free()
			stones.erase(place)
		# The register's tray goes too; the inspection counter keeps its own.
		if place == "register" and _trays.has(place):
			_trays[place].queue_free()
			_trays.erase(place)

# ---------------- money ----------------

func money_count() -> int:
	return _money.size()

## Bills and coins thrown from one place to another; they flutter down on the counter, then tidy away.
func spawn_money(amount: int, from: Vector3, to: Vector3) -> void:
	var pieces := Bills.split(amount)
	for i in mini(pieces.size(), 36 - _money.size()):
		_throw(pieces[i], from, to, i * 0.07)

func _throw(value: int, from: Vector3, to: Vector3, wait: float) -> void:
	var body := RigidBody3D.new()
	body.mass = 0.02
	body.collision_layer = 0        # nothing until it is thrown, so waiting pieces do not shove each other
	body.collision_mask = 0
	body.continuous_cd = true
	var physics := PhysicsMaterial.new()
	physics.bounce = 0.25 if Bills.is_coin(value) else 0.05
	physics.friction = 0.7
	body.physics_material_override = physics
	var shape := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(0.1, 0.044, 0.048)     # thicker than it looks: the engine lets bodies sink 2 cm
	if Bills.is_coin(value):    # flatter than it is wide, or it would stand on its edge
		s.size = Vector3(0.05, 0.044, 0.05)
	s.margin = 0.004
	shape.shape = s
	body.linear_damp = 0.2
	body.angular_damp = 2.0
	body.add_child(shape)
	body.add_child(Bills.piece(value))
	var spread := Vector3(_rng.randf_range(-0.07, 0.07), _rng.randf_range(0, 0.05), _rng.randf_range(-0.05, 0.05))
	body.position = from + spread
	body.rotation = Vector3(_rng.randf_range(-0.6, 0.6), _rng.randf_range(-0.8, 0.8), _rng.randf_range(-0.6, 0.6))
	body.freeze = true
	body.visible = false
	add_child(body)
	var target := to + Vector3(_rng.randf_range(-0.09, 0.09), 0, _rng.randf_range(-0.05, 0.05))
	var flight := 0.46
	var velocity := (target - body.position) / flight
	velocity.y += 0.5 * 9.8 * flight
	_money.append({"body": body, "value": value, "age": -wait, "life": 1.7 + _rng.randf() * 0.3, "to": to, "velocity": velocity,
		"spin": Vector3(_rng.randf_range(-3, 3), _rng.randf_range(-2, 2), _rng.randf_range(-3, 3)),
		"sweep": -1.0, "from": Vector3.ZERO, "out": false})

func clear_money() -> void:
	for m in _money:
		m.body.queue_free()
	_money.clear()

# ---------------- every frame ----------------

func _process(delta: float) -> void:
	_t += delta
	# Hops: an arc, a little spin and a squash on landing.
	for h in _hops.duplicate():
		h.t += delta
		var k: float = clampf(h.t / h.time, 0.0, 1.0)
		var node: Node3D = h.node
		var at: Vector3 = (h.from as Vector3).lerp(h.to, k)
		at.y += sin(k * PI) * h.height
		node.position = at
		node.rotation.y = TAU * k if k < 1.0 else 0.0
		var squash := 0.0
		if k >= 1.0:
			var after: float = h.t - h.time
			squash = sin(after * 24.0) * exp(-after * 9.0) * 0.3
		var base: Vector3 = (h.base as Vector3) if k >= 1.0 else (h.node as Node3D).scale.lerp(h.base, k)
		node.scale = Vector3(base.x * (1.0 + squash), base.y * (1.0 - squash), base.z * (1.0 + squash))
		if h.t > h.time + 0.4:
			node.scale = base
			_hops.erase(h)
			if not _is_put(node):
				_dirty = true
	if _dirty:
		_weld()

	for id in _marks:
		var mark: Node3D = _marks[id]
		var node: Node3D = items[id].node
		var taken: bool = items[id].taken
		mark.position = node.position
		# The piece itself swells and turns, so it stands out on a crowded shelf.
		if not taken and not _hops.any(func(h): return h.node == node):
			node.scale = (items[id].size as Vector3) * (1.16 + sin(_t * 6.0) * 0.1)
			node.rotation.y = sin(_t * 3.0) * 0.45
		var pulse := 1.0 + sin(_t * 6.0) * 0.14
		(mark.get_child(0) as Node3D).scale = Vector3(pulse, 1, pulse)
		var arrow: Node3D = mark.get_child(1)
		# On the front of the counter under the piece, pointing up at it: there it covers wood, never
		# a customer. Once the piece is out on the counter it needs no arrow.
		arrow.visible = not taken
		var bob := absf(sin(_t * 4.5)) * 0.04
		arrow.position = Vector3(0, ARROW_TOP - bob - node.position.y, ARROW_Z - node.position.z)
		for i in 3:
			var spark: Node3D = mark.get_child(2 + i)
			var a := _t * 2.0 + i * TAU / 3.0
			spark.position = Vector3(cos(a) * 0.11, 0.07 + sin(_t * 5.0 + i) * 0.03, sin(a) * 0.09)
			spark.scale = Vector3.ONE * maxf(0.05, sin(_t * 7.0 + i * 2.0))

	for place in stones:
		var stone: Dictionary = stones[place]
		for spark in stone.sparkles:
			var phase: float = _t * 1.6 + spark.get_meta("angle")
			var beat := fmod(phase, 2.0)
			var around: float = spark.get_meta("angle") * 2.3 + floorf(phase / 2.0) * 1.9
			spark.position = stone.body.position + Vector3(cos(around) * 0.045, 0.02 + sin(around * 1.7) * 0.022, sin(around) * 0.03)
			spark.scale = Vector3.ONE * maxf(0.001, sin(beat * PI)) if beat < 1.0 else Vector3.ONE * 0.001
			spark.visible = stone.resting

func _physics_process(delta: float) -> void:
	for place in stones:
		if not stones[place].resting:
			_settle(place, delta)

	for m in _money.duplicate():
		var body: RigidBody3D = m.body
		m.age += delta
		if m.age < 0.0:
			continue
		if not m.out:
			m.out = true
			body.visible = true
			body.freeze = false
			body.collision_mask = LAYER_WORLD | LAYER_LIP
			body.linear_velocity = m.velocity
			body.angular_velocity = m.spin
		if m.sweep < 0.0:
			# Once landed they can pile on each other.
			if m.age > 0.6 and body.collision_layer == 0:
				body.collision_layer = LAYER_MONEY
				body.collision_mask = LAYER_WORLD | LAYER_LIP | LAYER_MONEY
			if m.age > m.life or not body.position.is_finite() or body.position.y < -0.5:
				m.sweep = 0.0
				m.from = body.position if body.position.is_finite() else m.to
				body.freeze = true
				body.collision_layer = 0
				body.collision_mask = 0
		else:
			m.sweep += delta
			var k := clampf(m.sweep / 0.32, 0.0, 1.0)
			var at: Vector3 = (m.from as Vector3).lerp(m.to, k * k)
			at.y += sin(k * PI) * 0.1
			body.position = at
			for child in body.get_children():
				if child is Node3D and not (child is CollisionShape3D):
					child.scale = Vector3.ONE * (1.0 - k * 0.8)
			if k >= 1.0:
				body.queue_free()
				_money.erase(m)

func _settle(place: String, delta: float) -> void:
	var stone: Dictionary = stones[place]
	var body: RigidBody3D = stone.body
	var tray := _tray_at(place)
	var top_at: float = _tray_tops[place]
	stone.age += delta
	var p := body.position - tray
	if not p.is_finite() or absf(p.x) > 0.3 or absf(p.z) > 0.25 or p.y < -0.05:
		body.position = tray + Vector3(0, top_at + 0.08, 0)
		body.linear_velocity = Vector3.ZERO
	# Once it has bounced and slowed, settle it where it reads well: table up, tipped to the player.
	if stone.age > 1.1 or (stone.age > 0.6 and body.linear_velocity.length() < 0.05):
		if not body.freeze:
			body.freeze = true
			stone.from = body.transform
			stone.age = 2.0
		var k := clampf((stone.age - 2.0) / 0.35, 0.0, 1.0)
		var from: Transform3D = stone.from
		var yaw := clampf(from.basis.get_euler(EULER_ORDER_YXZ).y, -0.45, 0.45)
		var goal := Basis(Vector3.RIGHT, 0.42) * Basis(Vector3.UP, yaw)
		var at := from.origin
		at.x = clampf(at.x, tray.x - 0.05, tray.x + 0.05)
		at.z = clampf(at.z, tray.z - 0.03, tray.z + 0.03)
		at.y = tray.y + top_at + float(stone.half) + 0.008
		body.transform = from.interpolate_with(Transform3D(goal, at), k)
		if k >= 1.0:
			stone.resting = true

# ---------------- sparkle ----------------

## on_top: drawn over everything (the stone's glints). The highlight's sparkles are not, so they
## never show through a person.
func _sparkle(size: float, on_top := true) -> MeshInstance3D:
	if _star == null:
		var image := Image.create(32, 32, false, Image.FORMAT_RGBA8)
		for y in 32:
			for x in 32:
				var u := absf((x - 15.5) / 15.5)
				var v := absf((y - 15.5) / 15.5)
				var ray := maxf(0.0, 1.0 - u * 9.0) * (1.0 - v) + maxf(0.0, 1.0 - v * 9.0) * (1.0 - u)
				var core := maxf(0.0, 1.0 - sqrt(u * u + v * v) * 2.6)
				image.set_pixel(x, y, Color(1, 0.98, 0.85, clampf(ray + core, 0.0, 1.0)))
		_star = ImageTexture.create_from_image(image)
	var quad := QuadMesh.new()
	quad.size = Vector2(size, size)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_texture = _star
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.billboard_keep_scale = true
	m.no_depth_test = on_top
	m.render_priority = 3
	return Assets.mesh_node(quad, m)
