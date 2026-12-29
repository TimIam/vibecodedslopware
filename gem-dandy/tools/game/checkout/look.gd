extends RefCounted
## What the checkout looks like: the jewelry boxes with a piece in each, the scanner plate, the
## shopping bag and the little effects. Everything is made in code. checkout.gd moves them.

const Assets = preload("res://shop/assets.gd")
const Gems = preload("res://data/gems.gd")
const Cents = preload("res://data/cents.gd")
const Business = preload("res://data/business.gd")
const Damage = preload("res://shop/damage.gd")

const WIDE := 0.122          # box size along the counter (X)
const DEEP := 0.098          # and front to back (Z)
const HIGH := 0.042          # the bottom half
const LID := 0.022
const LID_OPEN := 1.75       # radians: standing up at the back, the lining facing the cashier
const INK := 0.0035

const GOLD := Color("#ffc531")
const CREAM := Color("#fff6ea")
const COLOURS := [Color("#ff6f9c"), Color("#2ec4b6"), Color("#8e5fc0"), Color("#5a86f5"), Color("#f2883d"), Color("#e8486f")]
const PADS := [Color("#4b2a5e"), Color("#3b2346"), Color("#243a5e"), Color("#4b2a5e"), Color("#3b2346"), Color("#4b2a5e")]
const KINDS := ["earrings", "necklace", "bracelet", "tiara", "ring"]    # "earrings" before "ring"

# ---------------- shapes ----------------

## A box with rounded corners and edges, standing on y = 0.
static func slab(w: float, h: float, d: float, radius := 0.016, bevel := 0.006) -> ArrayMesh:
	var round_2d := []      # [point on the outline, outward direction]
	var corners := [Vector2(1, 1), Vector2(-1, 1), Vector2(-1, -1), Vector2(1, -1)]
	for c in 4:
		var centre: Vector2 = Vector2(corners[c].x * (w * 0.5 - radius), corners[c].y * (d * 0.5 - radius))
		for s in 4:
			var a := PI * 0.5 * (c + s / 3.0)
			var out := Vector2(cos(a), sin(a))
			round_2d.append([centre + out * radius, out])
	var n := round_2d.size()
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var indices := PackedInt32Array()
	# Rings from the bottom up: [inset, height, how much the normal points up].
	var rings := [[bevel, 0.0, -0.8], [0.0, bevel, 0.0], [0.0, h - bevel, 0.0], [bevel, h, 0.8]]
	for ring in rings:
		for p in round_2d:
			var at: Vector2 = p[0] - (p[1] as Vector2) * float(ring[0])
			var up: float = ring[2]
			var flat: Vector2 = (p[1] as Vector2) * sqrt(1.0 - up * up)
			verts.append(Vector3(at.x, ring[1], at.y))
			normals.append(Vector3(flat.x, up, flat.y))
	for k in 3:
		for i in n:
			var j := (i + 1) % n
			var low := k * n
			var high := (k + 1) * n
			indices.append_array([high + j, high + i, low + i, high + j, low + i, low + j])
	for cap in [[h, 1.0], [0.0, -1.0]]:
		var first := verts.size()
		for p in round_2d:
			var at: Vector2 = p[0] - (p[1] as Vector2) * bevel
			verts.append(Vector3(at.x, cap[0], at.y))
			normals.append(Vector3(0, cap[1], 0))
		var middle := verts.size()
		verts.append(Vector3(0, cap[0], 0))
		normals.append(Vector3(0, cap[1], 0))
		for i in n:
			var j := (i + 1) % n
			if cap[1] > 0.0:
				indices.append_array([middle, first + i, first + j])
			else:
				indices.append_array([middle, first + j, first + i])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh

static func _slab_node(w: float, h: float, d: float, colour: Color, pos := Vector3.ZERO, outline := INK,
		radius := 0.016, bevel := 0.006) -> MeshInstance3D:
	return Assets.mesh_node(slab(w, h, d, radius, bevel), Assets.flat(colour, 0.6, false, 0.0, outline), pos)

## A little cut gem: table, crown and point, flat faces that catch the light.
static func gem(radius: float, colour: Color, wear := 0.0, key := "") -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for i in 8:
		var a := TAU * i / 8.0
		var b := TAU * (i + 1) / 8.0
		var ta := Vector3(cos(a) * 0.62, 0.42, sin(a) * 0.62) * radius
		var tb := Vector3(cos(b) * 0.62, 0.42, sin(b) * 0.62) * radius
		var ga := Vector3(cos(a), 0.0, sin(a)) * radius
		var gb := Vector3(cos(b), 0.0, sin(b)) * radius
		for v in [Vector3(0, 0.42 * radius, 0), ta, tb, ta, ga, gb, ta, gb, tb, ga, Vector3(0, -0.8 * radius, 0), gb]:
			st.add_vertex(v)
	st.generate_normals()
	# A diamond is nearly white: it gets an icy blue here, or it reads as a pearl.
	if colour.s < 0.3:
		colour = Color(0.55, 0.86, 1.0)
	var node := Assets.mesh_node(st.commit(), Assets.flat(colour, 0.08, false, 0.3, 0.0025))
	Damage.spoil_gem(node, colour, wear, key, 0.0025)
	return node

# ---------------- what is in the box ----------------

## The flow hands over names like "Dewdrop ruby ring"; kind and species are used when given.
static func kind_of(item: Dictionary) -> String:
	if str(item.get("kind", "")) != "":
		return item.kind
	var words := str(item.get("name", "")).to_lower()
	for kind in KINDS:
		if words.contains(kind):
			return kind
	return "ring"

static func species_of(item: Dictionary) -> String:
	if Gems.SPECIES.has(item.get("species", "")):
		return item.species
	var words := str(item.get("name", "")).to_lower()
	for species in Gems.SPECIES_ORDER:
		if words.contains(Gems.SPECIES[species].one):
			return species
	return "diamond"

## Chunky, so it reads on a phone. Sits at y = 0, about 0.08 wide. wear: a badly cut stone (shop/damage.gd).
static func piece(kind: String, colour: Color, wear := 0.0, key := "") -> Node3D:
	var n := Node3D.new()
	var gold := Assets.flat(GOLD, 0.3, false, 0.18, 0.0025)
	var ring := func(inner: float, outer: float, at: Vector3, tip := 0.0) -> MeshInstance3D:
		var mesh := TorusMesh.new()
		mesh.inner_radius = inner
		mesh.outer_radius = outer
		mesh.rings = 24
		mesh.ring_segments = 8
		var node := Assets.mesh_node(mesh, gold, at)
		node.rotation.x = tip
		n.add_child(node)
		return node
	var stone := func(radius: float, at: Vector3, tip := 0.5) -> void:
		var node := gem(radius, colour, wear, key)
		node.position = at
		node.rotation.x = tip
		n.add_child(node)
	match kind:
		"necklace":
			# A string of gold beads lying in a loop, the pendant at the front.
			var bead := SphereMesh.new()
			bead.radius = 0.0058
			bead.height = 0.0116
			bead.radial_segments = 8
			bead.rings = 4
			for i in 18:
				var a := TAU * (i + 0.5) / 18.0
				n.add_child(Assets.mesh_node(bead, gold, Vector3(sin(a) * 0.04, 0.006, -0.008 - cos(a) * 0.026)))
			stone.call(0.019, Vector3(0, 0.015, 0.024))
		"bracelet":
			ring.call(0.024, 0.036, Vector3(0, 0.01, 0))
			for i in 6:
				var a := TAU * i / 6.0 + PI / 6.0
				stone.call(0.0095, Vector3(cos(a) * 0.03, 0.02, sin(a) * 0.03), 0.0)
		"earrings":
			for x in [-0.025, 0.025]:
				ring.call(0.008, 0.013, Vector3(x, 0.005, -0.017))
				stone.call(0.0165, Vector3(x, 0.016, 0.012))
		"tiara":
			var band: MeshInstance3D = ring.call(0.029, 0.037, Vector3(0, 0.008, 0.004))
			band.scale = Vector3(1.1, 1.0, 0.8)
			for i in 5:
				var x := (i - 2) * 0.018
				var tall := 0.045 - absf(i - 2) * 0.01
				var spike := CylinderMesh.new()
				spike.top_radius = 0.002
				spike.bottom_radius = 0.009
				spike.height = tall
				spike.radial_segments = 8
				spike.rings = 1
				n.add_child(Assets.mesh_node(spike, gold, Vector3(x, 0.008 + tall * 0.5, -0.024 + absf(i - 2) * 0.004)))
				stone.call(0.007 if i != 2 else 0.012, Vector3(x, 0.014 + tall, -0.024 + absf(i - 2) * 0.004), 0.9)
		_:
			ring.call(0.02, 0.031, Vector3(0, 0.02, 0), PI / 2.0 - 0.25)
			stone.call(0.022, Vector3(0, 0.056, -0.006), 0.55)
	return n

# ---------------- the box ----------------

## {root, body, hinge, jewel, shadow}. The root stands on the counter; body tilts and squashes.
static func box(item: Dictionary, index: int) -> Dictionary:
	var colour: Color = COLOURS[index % COLOURS.size()]
	var pad: Color = PADS[index % PADS.size()]
	var root := Node3D.new()
	root.name = "Box%d" % index

	var shade := CylinderMesh.new()
	shade.top_radius = 0.072
	shade.bottom_radius = 0.072
	shade.height = 0.001
	shade.radial_segments = 20
	shade.rings = 1
	var shadow := Assets.mesh_node(shade, Assets.flat(Color(0.2, 0.08, 0.2, 0.28), 1.0, true))
	shadow.scale = Vector3(1.0, 1.0, 0.82)
	root.add_child(shadow)

	var body := Node3D.new()
	root.add_child(body)
	body.add_child(_slab_node(WIDE, HIGH, DEEP, colour))
	body.add_child(_slab_node(WIDE + 0.002, 0.008, DEEP + 0.002, GOLD, Vector3(0, HIGH - 0.011, 0), 0.0, 0.017, 0.003))
	body.add_child(_slab_node(WIDE - 0.018, 0.005, DEEP - 0.018, pad, Vector3(0, HIGH - 0.001, 0), 0.0, 0.01, 0.002))

	var jewel := piece(kind_of(item), Gems.SPECIES[species_of(item)].color, Business.wear(item), str(item.get("id", "")))
	jewel.position = Vector3(0, HIGH + 0.004, 0.003)
	body.add_child(jewel)

	var hinge := Node3D.new()
	hinge.position = Vector3(0, HIGH, -DEEP * 0.5)
	hinge.rotation.x = -LID_OPEN
	body.add_child(hinge)
	hinge.add_child(_slab_node(WIDE, LID, DEEP, colour, Vector3(0, 0, DEEP * 0.5)))
	# The satin lining inside the lid, and a heart-gold spot where a jeweller signs it.
	hinge.add_child(_slab_node(WIDE - 0.018, 0.004, DEEP - 0.018, CREAM, Vector3(0, -0.003, DEEP * 0.5), 0.0, 0.01, 0.0015))
	var mark := _slab_node(0.017, 0.002, 0.017, GOLD, Vector3(0, -0.004, DEEP * 0.5), 0.0, 0.002, 0.0005)
	mark.rotation.y = PI / 4.0
	hinge.add_child(mark)

	# The price card stands proud of the box and clear of its bottom edge, with room round the figures.
	body.add_child(_slab_node(0.08, 0.031, 0.008, CREAM, Vector3(0, 0.004, DEEP * 0.5 + 0.001), 0.002, 0.0028, 0.0015))
	var price := Cents.words(int(item.get("price", 0)))
	var tag := label(price, Color("#3b2346"), 0.00044 if price.length() < 5 else 0.0024 / price.length(), 0)
	tag.position = Vector3(0, 0.0195, DEEP * 0.5 + 0.0062)
	body.add_child(tag)
	return {"root": root, "body": body, "hinge": hinge, "jewel": jewel, "shadow": shadow}

static func label(text: String, colour: Color, pixel: float, outline := 14) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font_size = 56
	l.pixel_size = pixel
	l.modulate = colour
	l.outline_size = outline
	l.outline_modulate = Color("#3b2346")
	l.double_sided = false
	return l

# ---------------- the scanner ----------------

## {root, glass, laser, lamp, sheet}: the last four have materials of their own, to flash.
static func scanner(size: Vector2) -> Dictionary:
	var root := Node3D.new()
	root.name = "Scanner"
	root.add_child(_slab_node(size.x, 0.009, size.y, Color("#c9cede"), Vector3.ZERO, INK, 0.022, 0.003))
	var glass_look: StandardMaterial3D = Assets.flat(Color("#232c46"), 0.12).duplicate()
	glass_look.emission_enabled = true
	glass_look.emission = Color("#5dffa8")
	glass_look.emission_energy_multiplier = 0.0
	var glass := Assets.mesh_node(slab(size.x - 0.024, 0.003, size.y - 0.028, 0.014, 0.001), glass_look, Vector3(0, 0.0078, 0))
	root.add_child(glass)

	var red: StandardMaterial3D = Assets.flat(Color(1.0, 0.2, 0.28, 0.999), 0.4, true).duplicate()
	red.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var laser := Node3D.new()
	var line := BoxMesh.new()
	line.size = Vector3(0.007, 0.0008, size.y - 0.05)
	laser.add_child(Assets.mesh_node(line, red))
	var cross := BoxMesh.new()
	cross.size = Vector3(0.0035, 0.0008, size.x * 0.95)
	for turn in [0.95, -0.95]:
		var slant := Assets.mesh_node(cross, red)
		slant.rotation.y = turn
		laser.add_child(slant)
	laser.position = Vector3(0, 0.0114, 0)
	root.add_child(laser)

	# The lamp on a short stalk at the back.
	root.add_child(Assets.cylinder(0.008, 0.01, 0.034, Color("#c9cede"), Vector3(-size.x * 0.28, 0.022, -size.y * 0.5 + 0.008), 0.0025))
	var lamp_look: StandardMaterial3D = Assets.flat(Color("#ff5a6e"), 0.3, false, 0.7, 0.0025).duplicate()
	var ball := SphereMesh.new()
	ball.radius = 0.017
	ball.height = 0.034
	ball.radial_segments = 14
	ball.rings = 7
	var lamp := Assets.mesh_node(ball, lamp_look, Vector3(-size.x * 0.28, 0.048, -size.y * 0.5 + 0.008))
	root.add_child(lamp)

	# The flash: a sheet of light standing on the laser line.
	var light := StandardMaterial3D.new()
	light.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	light.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	light.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	light.cull_mode = BaseMaterial3D.CULL_DISABLED
	light.no_depth_test = false
	light.albedo_texture = _beam()
	light.albedo_color = Color(0.45, 1.0, 0.65, 1.0)
	var quad := QuadMesh.new()
	quad.size = Vector2(size.y * 0.92, 0.2)
	var sheet := Assets.mesh_node(quad, light, Vector3(0, 0.11, 0))
	sheet.rotation.y = PI / 2.0
	sheet.visible = false
	root.add_child(sheet)
	return {"root": root, "glass": glass, "laser": laser, "lamp": lamp, "sheet": sheet}

static var _beam_texture: ImageTexture
static var _star_texture: ImageTexture

static func _beam() -> ImageTexture:
	if _beam_texture == null:
		var image := Image.create(32, 32, false, Image.FORMAT_RGBA8)
		for y in 32:
			for x in 32:
				var side := 1.0 - absf((x - 15.5) / 15.5)
				var up := y / 31.0
				image.set_pixel(x, y, Color(1, 1, 1, clampf(side * 3.0, 0.0, 1.0) * up * up))
		_beam_texture = ImageTexture.create_from_image(image)
	return _beam_texture

static func star(size: float, colour: Color) -> MeshInstance3D:
	if _star_texture == null:
		var image := Image.create(32, 32, false, Image.FORMAT_RGBA8)
		for y in 32:
			for x in 32:
				var u := absf((x - 15.5) / 15.5)
				var v := absf((y - 15.5) / 15.5)
				var ray := maxf(0.0, 1.0 - u * 7.0) * (1.0 - v) + maxf(0.0, 1.0 - v * 7.0) * (1.0 - u)
				var core := maxf(0.0, 1.0 - sqrt(u * u + v * v) * 2.4)
				image.set_pixel(x, y, Color(1, 1, 1, clampf(ray + core, 0.0, 1.0)))
		_star_texture = ImageTexture.create_from_image(image)
	var quad := QuadMesh.new()
	quad.size = Vector2(size, size)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_texture = _star_texture
	m.albedo_color = colour
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.billboard_keep_scale = true
	m.no_depth_test = true
	m.render_priority = 4
	return Assets.mesh_node(quad, m)

# ---------------- the mat, the bag and the hint ----------------

## The belt the boxes stand on while a sale is rung up, so the stock under the glass does not get
## muddled with them. It reaches from x = 0 back to -length, to unroll from the scanner's end.
static func mat(length: float, depth: float) -> Node3D:
	var holder := Node3D.new()
	holder.name = "Mat"
	holder.add_child(_slab_node(length, 0.0028, depth, Color("#d9a548"), Vector3(-length * 0.5, 0, 0), 0.0025, 0.02, 0.001))
	holder.add_child(_slab_node(length - 0.016, 0.001, depth - 0.016, Color("#44375f"), Vector3(-length * 0.5, 0.0027, 0),
		0.0, 0.014, 0.0003))
	var rib := BoxMesh.new()
	rib.size = Vector3(0.006, 0.0004, depth - 0.04)
	var x := 0.05
	while x < length - 0.03:
		holder.add_child(Assets.mesh_node(rib, Assets.flat(Color("#55477a"), 0.8), Vector3(-x, 0.0038, 0)))
		x += 0.05
	return holder

## The shopping bag, standing on y = 0, its broad side to the cashier. Returns [node, mouth height].
static func bag() -> Array:
	var holder := Node3D.new()
	holder.name = "Bag"
	var node := Assets.make("wardrobe", "shopping_bag")
	if node != null:
		Assets.paint(node, {}, 0.003)
		var bounds := Assets.bounds(node)
		var turned := Node3D.new()
		turned.rotation.y = PI / 2.0
		turned.scale = Vector3.ONE * 0.9
		node.position -= Vector3(bounds.get_center().x, bounds.position.y, bounds.get_center().z)
		turned.add_child(node)
		holder.add_child(turned)
		return [holder, bounds.size.y * 0.9 * 0.68]
	holder.add_child(_slab_node(0.13, 0.13, 0.075, Color("#ff6f9c"), Vector3.ZERO, INK, 0.012, 0.004))
	for x in [-0.025, 0.025]:
		var handle := Assets.torus(0.024, 0.03, GOLD, Vector3(x, 0.135, 0))
		handle.rotation.x = PI / 2.0
		holder.add_child(handle)
	return [holder, 0.12]

## An arrowhead lying flat, pointing along +X.
static func chevron() -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tip := Vector3(0.016, 0, 0)
	var back := Vector3(-0.002, 0, 0)
	var a := Vector3(-0.012, 0, -0.026)
	var b := Vector3(-0.012, 0, 0.026)
	var a2 := a + Vector3(-0.014, 0, 0)
	var b2 := b + Vector3(-0.014, 0, 0)
	for v in [a2, a, tip, a2, tip, back, back, tip, b, back, b, b2]:
		st.add_vertex(v)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_color = Color(1, 0.98, 0.9, 0.9)
	return Assets.mesh_node(st.commit(), m)
