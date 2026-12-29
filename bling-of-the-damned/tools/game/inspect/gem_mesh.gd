extends RefCounted
## Geometry for the loupe view: the four cuts (as convex solids with flat facets), little crystals,
## tubes and balls. A gem's own frame: table up +Y, girdle about radius 1 in X/Z.

static var _cuts := {}

## A convex solid from outward planes: {facets: [{points, normal, center}], planes: [Plane], verts}.
static func solid(planes: Array[Plane], scale := Vector3.ONE) -> Dictionary:
	var raw := Geometry3D.compute_convex_mesh_points(planes)
	var verts: Array[Vector3] = []
	for p in raw:
		var fresh := true
		for q in verts:
			if p.distance_squared_to(q) < 0.000004:
				fresh = false
				break
		if fresh:
			verts.append(p)
	var facets := []
	var out_planes: Array[Plane] = []
	var done: Array[Plane] = []
	for plane in planes:
		var same := false
		for other in done:
			if plane.normal.dot(other.normal) > 0.99999 and absf(plane.d - other.d) < 0.001:
				same = true
				break
		if same:
			continue
		done.append(plane)
		var on: Array[Vector3] = []
		for v in verts:
			if absf(plane.distance_to(v)) < 0.001:
				on.append(v)
		if on.size() < 3:
			continue
		var mid := Vector3.ZERO
		for v in on:
			mid += v
		mid /= on.size()
		var t := (on[0] - mid).normalized()
		var b := plane.normal.cross(t)
		on.sort_custom(func(a: Vector3, c: Vector3) -> bool:
			return atan2((a - mid).dot(b), (a - mid).dot(t)) < atan2((c - mid).dot(b), (c - mid).dot(t)))
		var pts := PackedVector3Array()
		for v in on:
			pts.append(v * scale)
		var n := (plane.normal / scale).normalized()
		facets.append({"points": pts, "normal": n, "center": mid * scale})
		out_planes.append(Plane(n, n.dot(mid * scale)))
	var scaled := PackedVector3Array()
	for v in verts:
		scaled.append(v * scale)
	return {"facets": facets, "planes": out_planes, "verts": scaled}

## The cut's solid, made once: brilliant, oval, step or cushion.
static func cut(kind: String) -> Dictionary:
	if _cuts.has(kind):
		return _cuts[kind]
	var c: Dictionary
	match kind:
		"step": c = _step()
		"cushion": c = _round(3.0, 0.93, Vector3(1.02, 1.0, 0.94), 0.0)
		"oval": c = _round(2.0, 1.0, Vector3(1.07, 1.0, 0.8), 0.0)
		_: c = _round(2.0, 1.0, Vector3.ONE, 0.13)
	# Edges of the facets, each once: [a, b].
	var edges := []
	var seen := {}
	for f in c.facets:
		var pts: PackedVector3Array = f.points
		for i in pts.size():
			var a := pts[i]
			var b := pts[(i + 1) % pts.size()]
			var m := (a + b) * 0.5
			var key := Vector3i((m * 400.0).round())
			if not seen.has(key):
				seen[key] = true
				edges.append([a, b])
	c["edges"] = edges
	_cuts[kind] = c
	return c

static func _plane_through(out: Vector3, slope: float, up_sign: float, at: Vector3) -> Plane:
	var n := out * sin(slope) + Vector3.UP * up_sign * cos(slope)
	return Plane(n, n.dot(at))

## A brilliant; power > 2 squares the outline into a cushion.
static func _round(power: float, size: float, scale: Vector3, turn: float) -> Dictionary:
	var planes: Array[Plane] = []
	var q := power / (power - 1.0)
	var reach := func(a: float) -> float:
		return pow(pow(absf(cos(a)), q) + pow(absf(sin(a)), q), 1.0 / q) * size
	planes.append(Plane(Vector3.UP, 0.36))
	for k in 8:
		var a := k * TAU / 8.0 + turn
		var out := Vector3(cos(a), 0, sin(a))
		var h: float = reach.call(a)
		planes.append(_plane_through(out, deg_to_rad(34.0), 1.0, out * h + Vector3.UP * 0.035))
		planes.append(_plane_through(out, deg_to_rad(41.0), -1.0, out * h + Vector3.DOWN * 0.035))
		var s := a + TAU / 16.0
		var so := Vector3(cos(s), 0, sin(s))
		var sh: float = reach.call(s)
		planes.append(_plane_through(so, deg_to_rad(22.0), 1.0, so * sh * 0.51 + Vector3.UP * 0.36))
	for k in 16:
		var a := k * TAU / 16.0 + TAU / 32.0 + turn
		var out := Vector3(cos(a), 0, sin(a))
		var h: float = reach.call(a)
		planes.append(Plane(out, h * 0.993))
		planes.append(_plane_through(out, deg_to_rad(42.0), 1.0, out * h + Vector3.UP * 0.035))
		planes.append(_plane_through(out, deg_to_rad(42.6), -1.0, out * h + Vector3.DOWN * 0.035))
	return solid(planes, scale)

## The emerald cut: a rectangle with clipped corners and stepped sides.
static func _step() -> Dictionary:
	var planes: Array[Plane] = []
	var dx := 1.08
	var dz := 0.8
	var corner := (dx + dz) / sqrt(2.0) - 0.21
	var sides := []
	for k in 8:
		var a := k * TAU / 8.0
		var d := corner
		if k == 0 or k == 4:
			d = dx
		elif k == 2 or k == 6:
			d = dz
		sides.append([Vector3(cos(a), 0, sin(a)), d])
	# (how far in from the girdle, height)
	var crown := [Vector2(0, 0.04), Vector2(0.08, 0.18), Vector2(0.19, 0.28), Vector2(0.34, 0.345)]
	var pavilion := [Vector2(0, -0.04), Vector2(0.08, -0.28), Vector2(0.24, -0.52), Vector2(0.5, -0.7), Vector2(0.8, -0.81)]
	planes.append(Plane(Vector3.UP, 0.345))
	for side in sides:
		var out: Vector3 = side[0]
		var d: float = side[1]
		planes.append(Plane(out, d))
		for profile in [crown, pavilion]:
			for i in profile.size() - 1:
				var p0: Vector2 = profile[i]
				var p1: Vector2 = profile[i + 1]
				var n := (out * absf(p1.y - p0.y) + Vector3.UP * (p1.x - p0.x) * signf(p1.y - p0.y)).normalized()
				planes.append(Plane(n, n.dot(out * (d - p0.x) + Vector3.UP * p0.y)))
	return solid(planes)

## Is the point inside the solid, at least `margin` from every face?
static func contains(c: Dictionary, p: Vector3, margin := 0.0) -> bool:
	for plane in c.planes:
		if plane.distance_to(p) > -margin:
			return false
	return true

## The outline of the solid cut through at height y, as points going round (not repeated).
static func section(c: Dictionary, y: float, shrink := 1.0) -> Array[Vector3]:
	var flat := PackedVector2Array()
	for e in c.edges:
		var a: Vector3 = e[0]
		var b: Vector3 = e[1]
		if (a.y - y) * (b.y - y) <= 0.0 and absf(a.y - b.y) > 0.0001:
			var p := a.lerp(b, (y - a.y) / (b.y - a.y))
			flat.append(Vector2(p.x, p.z))
	var hull := Geometry2D.convex_hull(flat)
	var out: Array[Vector3] = []
	for i in maxi(0, hull.size() - 1):
		var q := hull[i] * shrink
		var at := Vector3(q.x, y, q.y)
		if out.is_empty() or out[out.size() - 1].distance_to(at) > 0.01:
			out.append(at)
	return out

## Triangles being collected for one mesh.
class Soup:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var uv := PackedVector2Array()

	## Adds one triangle with its front on the side its normals point to.
	func tri(a: Vector3, b: Vector3, c: Vector3, na: Vector3, nb: Vector3, nc: Vector3,
			ua := Vector2.ONE, ub := Vector2.ONE, uc := Vector2.ONE) -> void:
		# Godot's front faces run clockwise, so the cross product points away from the normal.
		if (b - a).cross(c - a).dot(na + nb + nc) > 0.0:
			v.append_array([a, c, b])
			n.append_array([na, nc, nb])
			uv.append_array([ua, uc, ub])
		else:
			v.append_array([a, b, c])
			n.append_array([na, nb, nc])
			uv.append_array([ua, ub, uc])

	## A flat-faceted solid. UV.x is 0 on a facet's edges and 1 at its middle, so a shader can draw them.
	func facets(list: Array, xf := Transform3D.IDENTITY) -> void:
		var index := 0
		for f in list:
			index += 1
			var tone := fposmod(index * 0.618034, 1.0)
			var normal: Vector3 = (xf.basis.inverse().transposed() * f.normal).normalized()
			var mid: Vector3 = xf * f.center
			var pts: PackedVector3Array = f.points
			for i in pts.size():
				tri(mid, xf * pts[i], xf * pts[(i + 1) % pts.size()], normal, normal, normal,
					Vector2(1, tone), Vector2(0, tone), Vector2(0, tone))

	## A round tube along the points, with pointed ends. radii (one per point) overrides radius.
	func tube(points: Array, radius: float, sides := 5, radii: Array = [], closed := false) -> void:
		var count := points.size()
		if count < 2:
			return
		var rings := []
		var normals := []
		var up := Vector3.ZERO
		for i in count:
			var prev: Vector3 = points[(i - 1 + count) % count] if closed else points[maxi(i - 1, 0)]
			var next: Vector3 = points[(i + 1) % count] if closed else points[mini(i + 1, count - 1)]
			var t := (next - prev).normalized()
			if t.length_squared() < 0.5:
				t = Vector3.UP
			if up == Vector3.ZERO:
				up = Vector3.UP if absf(t.y) < 0.9 else Vector3.RIGHT
			up = (up - t * up.dot(t))
			if up.length_squared() < 0.001:
				up = t.cross(Vector3.RIGHT if absf(t.x) < 0.9 else Vector3.UP)
			up = up.normalized()
			var side := t.cross(up)
			var r: float = radii[i] if not radii.is_empty() else radius
			var ring := []
			var ns := []
			for k in sides:
				var a := k * TAU / sides
				var dir := up * cos(a) + side * sin(a)
				ring.append(points[i] + dir * r)
				ns.append(dir)
			rings.append(ring)
			normals.append(ns)
		var spans := count if closed else count - 1
		for i in spans:
			var j := (i + 1) % count
			for k in sides:
				var m := (k + 1) % sides
				tri(rings[i][k], rings[j][k], rings[j][m], normals[i][k], normals[j][k], normals[j][m])
				tri(rings[i][k], rings[j][m], rings[i][m], normals[i][k], normals[j][m], normals[i][m])
		if closed:
			return
		for end in [0, count - 1]:
			var other: Vector3 = points[1 if end == 0 else count - 2]
			var out: Vector3 = (points[end] - other).normalized()
			var r: float = radii[end] if not radii.is_empty() else radius
			var tip: Vector3 = points[end] + out * r * 0.8
			for k in sides:
				var m := (k + 1) % sides
				tri(rings[end][k], rings[end][m], tip, (normals[end][k] + out).normalized(),
					(normals[end][m] + out).normalized(), out)

	func ball(center: Vector3, r: float, lat := 5, lon := 8, squash := Vector3.ONE) -> void:
		var at := func(i: int, j: int) -> Vector3:
			var a := PI * i / lat
			var b := TAU * j / lon
			return Vector3(sin(a) * cos(b), cos(a), sin(a) * sin(b))
		for i in lat:
			for j in lon:
				var a: Vector3 = at.call(i, j)
				var b: Vector3 = at.call(i + 1, j)
				var c: Vector3 = at.call(i + 1, j + 1)
				var d: Vector3 = at.call(i, j + 1)
				if i < lat - 1:
					tri(center + a * r * squash, center + b * r * squash, center + c * r * squash,
						(a / squash).normalized(), (b / squash).normalized(), (c / squash).normalized())
				if i > 0:
					tri(center + a * r * squash, center + c * r * squash, center + d * r * squash,
						(a / squash).normalized(), (c / squash).normalized(), (d / squash).normalized())

	func empty() -> bool:
		return v.is_empty()

	func mesh() -> ArrayMesh:
		var m := ArrayMesh.new()
		if v.is_empty():
			return m
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = v
		a[Mesh.ARRAY_NORMAL] = n
		a[Mesh.ARRAY_TEX_UV] = uv
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		return m
