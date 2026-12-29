extends RefCounted
## A badly cut stone in a piece of jewelry, wherever a 3D one is shown (the cases, the inspection counter,
## the boxes at the register): uneven facets, a lopsided outline, dark cracks and a dull, clouded color.
##   Damage.spoil(node, Business.wear(piece), str(piece.id))      # after Assets.paint
## wear: 0 clean .. 1 ruined. The same piece always looks the same.

const Assets = preload("res://shop/assets.gd")

const DULL := Color("#857a80")
const CRACK := Color("#2a1830")

static func material(colour: Color, wear: float, outline := 0.0) -> StandardMaterial3D:
	return Assets.flat(colour.darkened(0.25 * wear).lerp(DULL, 0.62 * wear), lerpf(0.12, 0.95, wear), false,
		0.35 * (1.0 - minf(1.0, wear * 1.3)), outline)

static func _step(wear: float) -> float:
	return roundf(clampf(wear, 0.0, 1.0) * 8.0) / 8.0    # few materials, so pieces still weld together

static func spoil(node: Node3D, wear: float, key: String) -> void:
	wear = _step(wear)
	if wear <= 0.0:
		return
	for mi in Assets.meshes(node):
		var mesh: Mesh = mi.mesh
		var out := ArrayMesh.new()
		var mats := []
		var hit := false
		for i in mesh.get_surface_count():
			var base := mesh.surface_get_material(i)
			var arrays := mesh.surface_get_arrays(i)
			var mat: Material = mi.get_active_material(i)
			if base != null and base.resource_name.get_slice(".", 0).to_lower() == "stone":
				hit = true
				for part in bad(arrays, wear, key):
					out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, part[0])
					mats.append(Assets.flat(CRACK, 0.9, true) if part[1] else material((mat as BaseMaterial3D).albedo_color, wear))
			else:
				out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
				mats.append(mat)
		if hit:
			mi.mesh = out
			for i in mats.size():
				mi.set_surface_override_material(i, mats[i])

## A single stone's own mesh, spoiled.
static func spoil_gem(mi: MeshInstance3D, colour: Color, wear: float, key: String, outline := 0.0) -> void:
	wear = _step(wear)
	if wear <= 0.0:
		return
	var parts := bad(mi.mesh.surface_get_arrays(0), wear, key)
	var out := ArrayMesh.new()
	for part in parts:
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, part[0])
	mi.mesh = out
	mi.material_override = null
	for i in parts.size():
		mi.set_surface_override_material(i, Assets.flat(CRACK, 0.9, true) if parts[i][1] else material(colour, wear, outline))

static func _roll(key: String, at: Vector3i, use: int) -> float:
	return float(absi(hash([key, at.x, at.y, at.z, use])) % 10007) / 10007.0

## The surface with its corners knocked about, and the cracks over it: [[arrays, is it the cracks]].
static func bad(arrays: Array, wear: float, key: String) -> Array:
	var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var ids := PackedInt32Array()
	if arrays[Mesh.ARRAY_INDEX] != null and not (arrays[Mesh.ARRAY_INDEX] as PackedInt32Array).is_empty():
		ids = arrays[Mesh.ARRAY_INDEX]
	else:
		ids.resize(points.size())
		for i in points.size():
			ids[i] = i
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var edge := 0.0
	for t in range(0, ids.size(), 3):
		edge += points[ids[t]].distance_to(points[ids[t + 1]])
	edge /= maxf(1.0, ids.size() / 3.0)
	var ways := {}      # corner -> which way is out, shared by every face that meets there
	for i in points.size():
		var at := Vector3i((points[i] * 20000.0).round())
		ways[at] = ways.get(at, Vector3.ZERO) + normals[i]
	var moved := PackedVector3Array()
	for i in points.size():
		var at := Vector3i((points[i] * 20000.0).round())
		var off := Vector3(_roll(key, at, 1) - 0.5, _roll(key, at, 2) - 0.5, _roll(key, at, 3) - 0.5) * 0.5 * wear * edge
		if _roll(key, at, 4) < 0.3 * wear:    # knocked right in
			off -= (ways[at] as Vector3).normalized() * edge * 0.45 * wear
		moved.append(points[i] + off)
	var skin := PackedVector3Array()
	var skin_n := PackedVector3Array()
	var dark := PackedVector3Array()
	var dark_n := PackedVector3Array()
	for t in range(0, ids.size(), 3):
		var a := moved[ids[t]]
		var b := moved[ids[t + 1]]
		var c := moved[ids[t + 2]]
		var out := (c - a).cross(b - a).normalized()
		if out.dot(normals[ids[t]]) < 0.0:
			out = -out
		skin.append_array([a, b, c])
		skin_n.append_array([out, out, out])
		var middle := (a + b + c) / 3.0
		if a.distance_to(b) > edge * 0.6 and _roll(key, Vector3i((middle * 20000.0).round()), 5) < wear * 0.55:
			# A crooked dark line from a corner across the face.
			var lift := out * edge * 0.05
			var bend := middle.lerp(b, 0.3) + lift
			var end := b.lerp(c, 0.5).lerp(middle, 0.3) + lift
			var last := a + lift
			for next in [bend, end]:
				var side: Vector3 = (next - last).cross(out).normalized() * edge * 0.045
				for p in [last - side, last + side, next + side, last - side, next + side, next - side,
						last - side, next + side, last + side, last - side, next - side, next + side]:
					dark.append(p)
					dark_n.append(out)
				last = next
	var parts := [[_arrays(skin, skin_n), false]]
	if not dark.is_empty():
		parts.append([_arrays(dark, dark_n), true])
	return parts

static func _arrays(points: PackedVector3Array, normals: PackedVector3Array) -> Array:
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = points
	out[Mesh.ARRAY_NORMAL] = normals
	return out
