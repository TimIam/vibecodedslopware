extends RefCounted
## Loads the art agent's GLBs once, hands out copies of single objects, recolours them by material
## name and reads anchors from the manifest. Everything returns null or a default when a file is not
## there yet, so the callers can fall back to plain shapes.

const DIR := "res://assets/"
const OUTLINE := Color(0.16, 0.09, 0.06)

## The counters' models in the MMO's colors: dark timber, old brass, oxblood velvet, an evening sky.
const PALETTE := {"wood": Color("#6e4425"), "wood_trim": Color("#45270f"), "velvet": Color("#5e1616"),
	"gold": Color("#d9a23e"), "cream": Color("#e6d3a4"), "plum": Color("#4e2418"), "teal": Color("#2c5f43"),
	"pink": Color("#8e2c26"), "ink": Color("#24150c"), "velvet_teal": Color("#234c38"), "sky": Color("#e8935a"),
	"cloud": Color("#f7c98a"), "leaf": Color("#5c8f3c"), "leaf2": Color("#3d6b32"), "lamp_shade": Color("#e9b45a"),
	"awning_a": Color("#8e2c26"), "awning_b": Color("#e6d3a4")}

static var _scenes := {}    # file -> template root, or null
static var _mats := {}      # key -> material
static var _manifest = null

static func _scene(file: String) -> Node:
	if _scenes.has(file) and (_scenes[file] == null or is_instance_valid(_scenes[file])):
		return _scenes[file]
	var path := DIR + file + ".glb"
	var root: Node = null
	if ResourceLoader.exists(path):
		var packed = load(path)
		if packed is PackedScene:
			root = packed.instantiate()
	elif FileAccess.file_exists(path):
		var doc := GLTFDocument.new()
		var state := GLTFState.new()
		if doc.append_from_file(path, state) == OK:
			root = doc.generate_scene(state)
	_scenes[file] = root
	return root

## A copy of one top-level object, moved to the origin. Null if the file or object is missing.
static func make(file: String, object: String) -> Node3D:
	var root := _scene(file)
	if root == null:
		return null
	var src: Node = root.get_node_or_null(NodePath(object))
	if src == null:
		src = root.find_child(object, true, false)
	if src == null and root.name == object:
		src = root
	if not (src is Node3D):
		return null
	var copy: Node3D = src.duplicate()
	copy.position = Vector3.ZERO
	return copy

## The loaded file itself, for a figure whose skeleton has to come along. Null if it is not there.
static func template(file: String) -> Node:
	return _scene(file)

static func make_exists(file: String, object: String) -> bool:
	var node := make(file, object)
	if node == null:
		return false
	node.free()
	return true

## Frees the templates (when the shop goes away).
static func unload() -> void:
	for root in _scenes.values():
		if root != null and is_instance_valid(root):
			root.free()
	_scenes.clear()
	_mats.clear()

static func _json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var f := FileAccess.open(path, FileAccess.READ)
	var d = JSON.parse_string(f.get_as_text()) if f else null
	return d if typeof(d) == TYPE_DICTIONARY else {}

static func manifest() -> Dictionary:
	if _manifest == null or _manifest.is_empty():
		_manifest = _json(DIR + "manifest.json")
	return _manifest

## The manifest's anchor "object.name", however the file nests it. Null if there is none.
static func anchor(object: String, anchor_name: String):
	var m := manifest()
	var full := object + "." + anchor_name
	var anchors = m.get("anchors", {})
	if anchors is Dictionary:
		if anchors.has(full):
			return anchors[full]
		var o = anchors.get(object)
		if o is Dictionary and o.has(anchor_name):
			return o[anchor_name]
	for holder in [m.get("objects", {}), m.get("shop", {}), m]:
		if holder is Dictionary:
			var o = holder.get(object)
			if o is Dictionary:
				var a = o.get("anchors", {})
				if a is Dictionary and a.has(anchor_name):
					return a[anchor_name]
				if o.has(anchor_name):
					return o[anchor_name]
	return null

static func vec(v, fallback := Vector3.ZERO) -> Vector3:
	if v is Array and v.size() >= 3:
		return Vector3(float(v[0]), float(v[1]), float(v[2]))
	if v is Dictionary:
		for key in ["pos", "position", "center", "centre", "at"]:
			if v.has(key):
				return vec(v[key], fallback)
		if v.has("x"):
			return Vector3(float(v.x), float(v.get("y", 0.0)), float(v.get("z", 0.0)))
	return fallback

## Recolour by surface material name. colors: {name: Color}. outline: width of the cartoon ink line.
static func paint(node: Node, colors := {}, outline := 0.0) -> void:
	for mi in meshes(node):
		var mesh: Mesh = mi.mesh
		for i in mesh.get_surface_count():
			var base := mesh.surface_get_material(i)
			if not (base is BaseMaterial3D):
				continue
			var mat_name := base.resource_name.get_slice(".", 0).to_lower()
			mi.set_surface_override_material(i, _variant(base, mat_name, colors.get(mat_name), outline))

static func _variant(base: BaseMaterial3D, mat_name: String, color, outline: float) -> BaseMaterial3D:
	var key := "%d|%s|%.4f" % [base.get_instance_id(), "-" if color == null else (color as Color).to_html(), outline]
	if _mats.has(key):
		return _mats[key]
	var m: BaseMaterial3D = base.duplicate()
	m.diffuse_mode = BaseMaterial3D.DIFFUSE_LAMBERT_WRAP
	if color == null:
		color = PALETTE.get(mat_name)
	if color != null:
		m.albedo_color = color
	m.roughness = clampf(m.roughness, 0.3, 0.85)
	var see_through := false
	match mat_name:
		"glass", "lens":
			see_through = true
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.albedo_color = Color(0.82, 0.93, 1.0, 0.16)
			m.metallic = 0.0
			m.roughness = 0.06
			m.render_priority = 1
		"gold", "metal", "buckle":
			m.metallic = 0.3
			m.roughness = 0.3
			m.emission_enabled = true
			m.emission = m.albedo_color
			m.emission_energy_multiplier = 0.12
		"stone", "gem", "pearl":
			m.roughness = 0.12
			m.metallic = 0.1
			m.emission_enabled = true
			m.emission = m.albedo_color
			m.emission_energy_multiplier = 0.35
	if outline > 0.0 and not see_through:
		m.next_pass = ink(outline)
	_mats[key] = m
	return m

## A figure or a piece of furniture from the MMO: painted by its vertices, softly lit, with the warm
## edge light its people have there.
static func lit(node: Node, rim := 0.35) -> void:
	for mi in meshes(node):
		for i in mi.mesh.get_surface_count():
			var base: Material = mi.mesh.surface_get_material(i)
			if not (base is BaseMaterial3D):
				continue
			# Files that look alike share a material, so that they can be welded together.
			var b := base as BaseMaterial3D
			var key := "lit%s|%.2f|%.2f|%s%s|%.2f" % [b.albedo_color.to_html(), b.metallic, b.roughness,
				b.emission_enabled, b.emission.to_html(), rim]
			if not _mats.has(key):
				var m: BaseMaterial3D = base.duplicate()
				m.vertex_color_use_as_albedo = true
				m.diffuse_mode = BaseMaterial3D.DIFFUSE_LAMBERT_WRAP
				if m.metallic > 0.0:
					# There is nothing round about to reflect, so metal is a bright, tight shine instead.
					m.metallic = minf(m.metallic, 0.25)
					m.roughness = clampf(m.roughness, 0.25, 0.5)
				if rim > 0.0:
					m.rim_enabled = true
					m.rim = rim
					m.rim_tint = 0.6
				_mats[key] = m
			mi.set_surface_override_material(i, _mats[key])

## A piece of the MMO's furniture (assets/aisle/), standing at the origin.
static func aisle(object: String) -> Node3D:
	var root := _scene("aisle/" + object)
	if root == null:
		return null
	var copy: Node3D = root.duplicate()
	lit(copy, 0.0)
	return copy

## The dark back-face hull that outlines a character.
static func ink(width: float) -> StandardMaterial3D:
	var key := "ink%.4f" % width
	if not _mats.has(key):
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = OUTLINE
		m.cull_mode = BaseMaterial3D.CULL_FRONT
		m.grow = true
		m.grow_amount = width
		_mats[key] = m
	return _mats[key]

static func flat(color: Color, rough := 0.8, unshaded := false, glow := 0.0, outline := 0.0) -> StandardMaterial3D:
	var key := "flat%s|%.2f|%s|%.2f|%.4f" % [color.to_html(), rough, unshaded, glow, outline]
	if not _mats.has(key):
		var m := StandardMaterial3D.new()
		m.albedo_color = color
		m.roughness = rough
		m.diffuse_mode = BaseMaterial3D.DIFFUSE_LAMBERT_WRAP
		if unshaded:
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		if color.a < 0.999:
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		if glow > 0.0:
			m.emission_enabled = true
			m.emission = color
			m.emission_energy_multiplier = glow
		if outline > 0.0:
			m.next_pass = ink(outline)
		_mats[key] = m
	return _mats[key]

static func meshes(node: Node) -> Array:
	var out := []
	var stack := [node]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		if n is MeshInstance3D and n.mesh != null:
			out.append(n)
		stack.append_array(n.get_children())
	return out

## The bounds of every mesh under node, in node's parent space (its own transform included).
static func bounds(node: Node3D) -> AABB:
	var out := AABB()
	var first := true
	for mi in meshes(node):
		var t: Transform3D = mi.transform
		var p: Node = mi.get_parent()
		if mi != node:
			while p != null and p != node:
				if p is Node3D:
					t = p.transform * t
				p = p.get_parent()
			t = node.transform * t
		var b: AABB = t * mi.mesh.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out

# ---------------- plain shapes, for stand-ins and the room ----------------

static func mesh_node(mesh: Mesh, material: Material, pos := Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = material
	mi.position = pos
	return mi

static func box(size: Vector3, color: Color, pos := Vector3.ZERO, outline := 0.0) -> MeshInstance3D:
	var m := BoxMesh.new()
	m.size = size
	return mesh_node(m, flat(color, 0.75, false, 0.0, outline), pos)

static func ball(radius: float, color: Color, pos := Vector3.ZERO, outline := 0.0) -> MeshInstance3D:
	var m := SphereMesh.new()
	m.radius = radius
	m.height = radius * 2.0
	m.radial_segments = 20
	m.rings = 10
	return mesh_node(m, flat(color, 0.7, false, 0.0, outline), pos)

static func cylinder(top: float, bottom: float, height: float, color: Color, pos := Vector3.ZERO, outline := 0.0) -> MeshInstance3D:
	var m := CylinderMesh.new()
	m.top_radius = top
	m.bottom_radius = bottom
	m.height = height
	m.radial_segments = 20
	m.rings = 1
	return mesh_node(m, flat(color, 0.7, false, 0.0, outline), pos)

static func capsule(radius: float, height: float, color: Color, pos := Vector3.ZERO, outline := 0.0) -> MeshInstance3D:
	var m := CapsuleMesh.new()
	m.radius = radius
	m.height = maxf(height, radius * 2.0)
	m.radial_segments = 14
	m.rings = 4
	return mesh_node(m, flat(color, 0.7, false, 0.0, outline), pos)

static func torus(inner: float, outer: float, color: Color, pos := Vector3.ZERO, glow := 0.0) -> MeshInstance3D:
	var m := TorusMesh.new()
	m.inner_radius = inner
	m.outer_radius = outer
	m.rings = 24
	m.ring_segments = 8
	return mesh_node(m, flat(color, 0.3, false, glow), pos)

# ---------------- fewer draw calls ----------------

## Welds every mesh under holder into one per material, leaving out the children in skip. The nodes
## stay where they were (labels and the like keep working); only their triangles move.
static func weld(holder: Node3D, skip := []) -> void:
	var found := gather(holder, skip)
	var merged := merge(found)
	for entry in found:
		(entry[0] as MeshInstance3D).mesh = null
	for mi in merged:
		holder.add_child(mi)

## [mesh instance, transform in holder space] for every mesh under holder.
static func gather(holder: Node3D, skip := []) -> Array:
	var found := []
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
	return found

## One new mesh instance per material for what gather() found.
static func merge(found: Array) -> Array:
	var groups := {}    # material -> [vertices, normals, indices]
	for entry in found:
		var mi: MeshInstance3D = entry[0]
		var t: Transform3D = entry[1]
		for i in mi.mesh.get_surface_count():
			var material: Material = mi.get_active_material(i)
			var arrays := mi.mesh.surface_get_arrays(i)
			var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
			if not groups.has(material):
				groups[material] = [PackedVector3Array(), PackedVector3Array(), PackedInt32Array(), PackedColorArray()]
			var g: Array = groups[material]
			var base: int = g[0].size()
			g[0].append_array(t * points)
			g[1].append_array(Transform3D(t.basis.orthonormalized(), Vector3.ZERO) * (arrays[Mesh.ARRAY_NORMAL] as PackedVector3Array))
			if material is BaseMaterial3D and material.vertex_color_use_as_albedo:
				var painted = arrays[Mesh.ARRAY_COLOR]
				if painted == null or painted.is_empty():
					painted = PackedColorArray()
					painted.resize(points.size())
					painted.fill(Color.WHITE)
				g[3].append_array(painted)
			var indices = arrays[Mesh.ARRAY_INDEX]
			if indices == null or indices.is_empty():
				for k in points.size():
					g[2].append(base + k)
			else:
				for k in indices:
					g[2].append(base + k)
	var out := []
	for material in groups:
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = groups[material][0]
		arrays[Mesh.ARRAY_NORMAL] = groups[material][1]
		arrays[Mesh.ARRAY_INDEX] = groups[material][2]
		if not groups[material][3].is_empty():
			arrays[Mesh.ARRAY_COLOR] = groups[material][3]
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.material_override = material
		out.append(mi)
	return out
