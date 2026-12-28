extends RefCounted
## Loads the art agent's GLBs once, hands out copies of single objects, recolours them by material
## name and reads anchors from the manifest. Everything returns null or a default when a file is not
## there yet, so the callers can fall back to plain shapes.

const DIR := "res://assets/"
const OUTLINE := Color(0.24, 0.13, 0.22)

static var _scenes := {}    # file -> template root, or null
static var _mats := {}      # key -> material
static var _manifest = null
static var _golfer = null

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

static func golfer() -> Dictionary:
	if _golfer == null or _golfer.is_empty():
		_golfer = _json(DIR + "golfer.json")
	return _golfer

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
