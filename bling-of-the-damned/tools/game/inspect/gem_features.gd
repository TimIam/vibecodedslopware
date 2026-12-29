extends RefCounted
## One exaggerated cartoon model for every feature in data/gems.gd. build() gives
##   {node, anchors: [[point, radius]] (gem frame), center, radius, whole, view, mats: [], meshes: []}
## Compact things are made about 1 unit in radius, facing +Z, then sized and fitted inside the stone.
## Things that run across the whole stone are made in the gem's own frame and clipped to it.

const Gems = preload("res://data/gems.gd")
const GemMesh = preload("res://inspect/gem_mesh.gd")

const SH_SOLID = preload("res://inspect/shaders/solid.gdshader")
const SH_FADE = preload("res://inspect/shaders/solid_fade.gdshader")
const SH_INK = preload("res://inspect/shaders/ink.gdshader")
const SH_INK_FADE = preload("res://inspect/shaders/ink_fade.gdshader")
const SH_SHEET = preload("res://inspect/shaders/sheet.gdshader")
const SH_BUBBLE = preload("res://inspect/shaders/bubble.gdshader")
const SH_CLOUD = preload("res://inspect/shaders/cloud.gdshader")
const SH_DOUBLED = preload("res://inspect/shaders/doubled.gdshader")

const INK := Color(0.15, 0.08, 0.06)
## The tilt of the first view: the table tipped toward the player.
const TILT := 0.75

## Things that stretch across the stone.
const WHOLE := ["facet_doubling", "curved_striae", "chevron", "swirls", "colour_sheet", "colour_skin", "join_bubbles", "parallel_needles"]
## How strongly a side-light feature still shows without the side light.
const FAINT := {"silk_long": 0.13, "silk_broken": 0.11, "growth_plane": 0.09, "platinum": 0.2, "metal_crumbs": 0.2, "pinpoints": 0.1}
## Radius of each compact thing when it is the sign that matters.
const SIZE := {
	"garnet": 0.29, "clear_crystal": 0.36, "metal_flux": 0.33, "growth_plane": 0.52, "round_bubble": 0.33,
	"silk_long": 0.46, "silk_broken": 0.46, "snowball": 0.3, "flat_bubble": 0.38, "flash_fracture": 0.38,
	"flux_drops": 0.36, "platinum": 0.34, "three_phase": 0.38, "pyrite": 0.3, "oil_fracture": 0.42,
	"metal_crumbs": 0.34, "nail_head": 0.38, "carbonic_cavity": 0.36, "ink_spots": 0.4, "disc_fracture": 0.34,
	"feather": 0.36, "pinpoints": 0.34, "fingerprint": 0.34,
}

static func view_of(key: String) -> String:
	return Gems.FEATURES[key].view

## The point of the gem frame that shows at (u right, v up) in the first view, at height y.
static func from_view(u: float, v: float, y: float) -> Vector3:
	return Vector3(u, y, (y * cos(TILT) - v) / sin(TILT))

## Faces the camera in the first view.
static func facing() -> Basis:
	return Basis(Vector3.RIGHT, -TILT)

static func _mat(shader: Shader, params := {}, priority := 0) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = shader
	m.render_priority = priority
	for k in params:
		m.set_shader_parameter(k, params[k])
	return m

static func _solid(color: Color, params := {}) -> ShaderMaterial:
	var p: Dictionary = {"color": color}
	p.merge(params)
	return _mat(SH_SOLID, p)

static func _fade(color: Color, params := {}, priority := -1) -> ShaderMaterial:
	var p: Dictionary = {"color": color}
	p.merge(params)
	return _mat(SH_FADE, p, priority)

static func _ink(color := INK) -> ShaderMaterial:
	return _mat(SH_INK, {"color": color})

static func _ink_fade(alpha := 0.8, color := INK) -> ShaderMaterial:
	return _mat(SH_INK_FADE, {"color": color, "alpha": alpha}, -2)

static func _sheet(color: Color, alpha: float, mode := 0, priority := -3) -> ShaderMaterial:
	return _mat(SH_SHEET, {"color": color, "alpha": alpha, "mode": mode}, priority)

static func _bubble(params := {}, priority := 2) -> ShaderMaterial:
	return _mat(SH_BUBBLE, params, priority)

static func _cloud(core: Color, edge: Color, alpha: float, speck := 0.0, priority := 1) -> ShaderMaterial:
	return _mat(SH_CLOUD, {"core_color": core, "edge_color": edge, "alpha": alpha, "speck": speck}, priority)

## Adds a mesh to the feature. `probes` are points that stand for it when the fit is checked.
static func _add(f: Dictionary, soup: GemMesh.Soup, material: ShaderMaterial) -> void:
	if soup.empty():
		return
	var mi := MeshInstance3D.new()
	mi.mesh = soup.mesh()
	mi.material_override = material
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	f.node.add_child(mi)
	f.mats.append(material)
	f.meshes.append(mi)
	f.probes.append_array(Array(soup.v))

## A square that carries a bubble or a cloud, r across from the middle.
static func _quad(f: Dictionary, at: Vector3, r: Vector2, material: ShaderMaterial, basis := Basis.IDENTITY) -> void:
	var soup := GemMesh.Soup.new()
	var a := Vector3(-r.x, r.y, 0)
	var b := Vector3(r.x, r.y, 0)
	var c := Vector3(r.x, -r.y, 0)
	var d := Vector3(-r.x, -r.y, 0)
	var n := Vector3(0, 0, 1)
	soup.tri(a, b, c, n, n, n, Vector2(0, 0), Vector2(1, 0), Vector2(1, 1))
	soup.tri(a, c, d, n, n, n, Vector2(0, 0), Vector2(1, 1), Vector2(0, 1))
	var mi := MeshInstance3D.new()
	mi.mesh = soup.mesh()
	mi.material_override = material
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.transform = Transform3D(basis, at)
	f.node.add_child(mi)
	f.mats.append(material)
	f.meshes.append(mi)
	for p in [a, b, c, d]:
		f.probes.append(at + basis * p * 0.86)

## A crystal (convex solid) at `xf`, with a dark rim; returns its mesh material.
static func _crystal(f: Dictionary, planes: Array[Plane], xf: Transform3D, material: ShaderMaterial, rim := 0.07, rim_material: ShaderMaterial = null) -> void:
	var c := GemMesh.solid(planes)
	var soup := GemMesh.Soup.new()
	soup.facets(c.facets, xf)
	_add(f, soup, material)
	if rim > 0.0:
		var outer: Array[Plane] = []
		for p in c.planes:
			outer.append(Plane(p.normal, p.d + rim))
		var o := GemMesh.solid(outer)
		var rim_soup := GemMesh.Soup.new()
		rim_soup.facets(o.facets, xf)
		_add(f, rim_soup, rim_material if rim_material else _ink())

static func _box_planes(half: Vector3) -> Array[Plane]:
	var out: Array[Plane] = []
	out.append(Plane(Vector3.RIGHT, half.x))
	out.append(Plane(Vector3.LEFT, half.x))
	out.append(Plane(Vector3.UP, half.y))
	out.append(Plane(Vector3.DOWN, half.y))
	out.append(Plane(Vector3.BACK, half.z))
	out.append(Plane(Vector3.FORWARD, half.z))
	return out

## A plate with `sides` straight sides, lying in X/Y.
static func _plate_planes(sides: int, radius: float, thick: float) -> Array[Plane]:
	var out: Array[Plane] = []
	for k in sides:
		var a := k * TAU / sides
		out.append(Plane(Vector3(cos(a), sin(a), 0), radius * cos(PI / sides)))
	out.append(Plane(Vector3.BACK, thick))
	out.append(Plane(Vector3.FORWARD, thick))
	return out

## A hexagonal crystal standing along Y with pointed ends.
static func _prism_planes(radius: float, body: float, point: float) -> Array[Plane]:
	var out: Array[Plane] = []
	for k in 6:
		var a := k * TAU / 6.0
		var side := Vector3(cos(a), 0, sin(a))
		out.append(Plane(side, radius))
		for s: float in [1.0, -1.0]:
			var n := Vector3(side.x * point, radius * s, side.z * point).normalized()
			var at := side * radius + Vector3.UP * s * body
			out.append(Plane(n, n.dot(at)))
	return out

## The edges of a convex solid, as short tubes.
static func _edge_tubes(planes: Array[Plane], xf: Transform3D, radius: float, soup: GemMesh.Soup) -> void:
	var seen := {}
	for facet in GemMesh.solid(planes).facets:
		var pts: PackedVector3Array = facet.points
		for i in pts.size():
			var a := pts[i]
			var b := pts[(i + 1) % pts.size()]
			var key := Vector3i(((a + b) * 200.0).round())
			if not seen.has(key):
				seen[key] = true
				soup.tube([xf * a, xf * b], radius, 4)

## A ragged outline in X/Y: points going round, radius about 1 (times scale).
static func _ragged(rng: RandomNumberGenerator, count: int, scale: Vector2, rough := 0.22, spike := 0.0) -> Array:
	var out := []
	for i in count:
		var a := i * TAU / count
		var r := 1.0 + rng.randf_range(-rough, rough)
		if spike > 0.0 and i % 2 == 1:
			r *= 1.0 - spike
		out.append(Vector3(cos(a) * r * scale.x, sin(a) * r * scale.y, 0))
	return out

## A thin sheet filling the outline.
static func _sheet_soup(outline: Array, bulge := 0.0) -> GemMesh.Soup:
	var soup := GemMesh.Soup.new()
	var n := Vector3(0, 0, 1)
	var mid := Vector3(0, 0, bulge)
	for i in outline.size():
		var a: Vector3 = outline[i]
		var b: Vector3 = outline[(i + 1) % outline.size()]
		soup.tri(mid, a, b, n, n, n, Vector2.ZERO, Vector2(a.x, a.y), Vector2(b.x, b.y))
	return soup

## The same for an outline whose middle is not at the origin.
static func _sheet_soup_at(outline: Array, mid: Vector3) -> GemMesh.Soup:
	var soup := GemMesh.Soup.new()
	var n := Vector3(0, 0, 1)
	for i in outline.size():
		var a: Vector3 = outline[i]
		var b: Vector3 = outline[(i + 1) % outline.size()]
		soup.tri(mid, a, b, n, n, n, Vector2.ZERO, Vector2(a.x - mid.x, a.y - mid.y) * 3.0, Vector2(b.x - mid.x, b.y - mid.y) * 3.0)
	return soup

## A rod with a dark rim, added to the two soups.
static func _rod(soup: GemMesh.Soup, rim: GemMesh.Soup, a: Vector3, b: Vector3, r: float, o: float) -> void:
	soup.tube([a, b], r, 5)
	if rim:
		rim.tube([a, b], r + o, 5)

static func _ball(soup: GemMesh.Soup, rim: GemMesh.Soup, at: Vector3, r: float, o: float, lat := 4, lon := 7) -> void:
	soup.ball(at, r, lat, lon)
	if rim:
		rim.ball(at, r + o, lat, lon)

# ------------------------------------------------------------------ building

## The feature's model for this stone. `at` is where a compact one wants to be, `size` its radius.
static func build(key: String, stone: Dictionary, cut: Dictionary, at: Vector3, size: float) -> Dictionary:
	var f := {"key": key, "node": Node3D.new(), "mats": [], "meshes": [], "probes": [], "anchors": [],
		"center": Vector3.ZERO, "radius": 0.0, "whole": key in WHOLE, "view": view_of(key)}
	f.node.name = key
	var rng := RandomNumberGenerator.new()
	rng.seed = int(stone.seed) * 7919 + key.hash()
	if f.whole:
		_build_whole(f, key, stone, cut, rng)
	else:
		_build_compact(f, key, stone, rng)
		_fit(f, key, cut, at, size)
	f.probes = f.probes if f.whole else []
	return f

## Sizes a compact feature and moves it inward until every vertex is inside the stone.
static func _fit(f: Dictionary, key: String, cut: Dictionary, at: Vector3, size: float) -> void:
	# Flat on the gem (parallel to the table) or facing the player.
	var basis := Basis(Vector3.FORWARD, 0.1) * Basis(Vector3.RIGHT, -PI / 2.0) if key == "growth_plane" else facing()
	var reach := 0.001
	for p in f.probes:
		reach = maxf(reach, p.length())
	var s := size / reach
	var pos := at
	var inner := Vector3(0, -0.1, 0)
	var probes: Array = f.probes
	var stride := maxi(1, probes.size() / 1200)
	for attempt in 40:
		var fits := true
		for i in range(0, probes.size(), stride):
			if not GemMesh.contains(cut, pos + basis * probes[i] * s, 0.012):
				fits = false
				break
		if fits:
			break
		pos = pos.lerp(inner, 0.07)
		s *= 0.975
	# The stride may have skipped the outermost point: shrink until all of them are in.
	for attempt in 40:
		var fits := true
		for p in probes:
			if not GemMesh.contains(cut, pos + basis * p * s, 0.0):
				fits = false
				break
		if fits:
			break
		pos = pos.lerp(inner, 0.03)
		s *= 0.985
	f.node.transform = Transform3D(basis.scaled(Vector3.ONE * s), pos)
	f.center = pos
	f.radius = reach * s
	f.anchors = [[pos, reach * s * 0.9]]

static func _build_compact(f: Dictionary, key: String, stone: Dictionary, rng: RandomNumberGenerator) -> void:
	var species: String = stone.species
	match key:
		"garnet":
			var planes: Array[Plane] = []
			for n in [Vector3(1, 1, 0), Vector3(1, -1, 0), Vector3(-1, 1, 0), Vector3(-1, -1, 0), Vector3(1, 0, 1), Vector3(1, 0, -1),
					Vector3(-1, 0, 1), Vector3(-1, 0, -1), Vector3(0, 1, 1), Vector3(0, 1, -1), Vector3(0, -1, 1), Vector3(0, -1, -1)]:
				planes.append(Plane(n.normalized(), 0.68))
			var green := int(stone.seed) % 2 == 1
			var color := Color(0.1, 0.6, 0.2) if green else Color(0.72, 0.03, 0.42)
			var xf := Transform3D(Basis.from_euler(Vector3(0.5, 0.45 + rng.randf() * 0.5, 0.15)), Vector3.ZERO)
			_crystal(f, planes, xf, _solid(color, {"edge_px": 1.3, "edge_color": color.lightened(0.55)}), 0.1)
		"clear_crystal":
			var planes := _prism_planes(0.38, 0.55, 0.42)
			var xf := Transform3D(Basis(Vector3.BACK, -0.75) * Basis(Vector3.UP, 0.4), Vector3.ZERO)
			var glass := GemMesh.Soup.new()
			glass.facets(GemMesh.solid(planes).facets, xf)
			_add(f, glass, _fade(Color(0.96, 0.99, 1.0), {"alpha": 0.42}))
			var edges := GemMesh.Soup.new()
			_edge_tubes(planes, xf, 0.038, edges)
			_add(f, edges, _solid(Color(1, 1, 1)))
			var rim := GemMesh.Soup.new()
			_edge_tubes(planes, xf, 0.075, rim)
			_add(f, rim, _ink(Color(0.2, 0.3, 0.5)))
			# The tiny tension crack beside it.
			var crack := _ragged(rng, 9, Vector2(0.34, 0.14), 0.35)
			for i in crack.size():
				crack[i] += Vector3(0.62, -0.5, 0)
			_add(f, _sheet_soup_at(crack, Vector3(0.62, -0.5, 0)), _sheet(Color(1, 1, 1), 0.66))
		"metal_flux":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			var a := Vector3(-0.78, -0.22, 0)
			var b := Vector3(0.2, 0.56, 0)
			_rod(soup, rim, a, b, 0.19, 0.075)
			_ball(soup, rim, a, 0.19, 0.075, 6, 10)
			_ball(soup, rim, b, 0.19, 0.075, 6, 10)
			_ball(soup, rim, Vector3(0.48, -0.36, 0), 0.4, 0.075, 7, 12)
			_ball(soup, rim, Vector3(0.14, -0.62, 0.06), 0.18, 0.075, 5, 8)
			_add(f, soup, _solid(Color(0.55, 0.57, 0.63), {"metal": 1.0}))
			_add(f, rim, _ink(Color(0.02, 0.01, 0.04)))
		"growth_plane":
			# Lying in X/Y here; _fit turns it flat on the gem.
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			for i in 40:
				var r := sqrt((i + 0.5) / 40.0) * 0.93
				var a := i * 2.39996 + rng.randf() * 0.3
				_ball(soup, rim, Vector3(cos(a) * r, sin(a) * r, rng.randf_range(-0.008, 0.008)), 0.042 + rng.randf() * 0.022, 0.02, 3, 6)
			_add(f, soup, _fade(Color(1, 1, 1)))
			_add(f, rim, _ink_fade(0.85))
			var ring := _ragged(rng, 24, Vector2(1.02, 1.02), 0.03)
			_add(f, _sheet_soup(ring), _sheet(Color(0.62, 0.66, 0.74), 0.34))
			var edge := GemMesh.Soup.new()
			edge.tube(ring, 0.012, 4, [], true)
			_add(f, edge, _fade(Color(0.92, 0.95, 1.0), {"alpha": 0.6}))
		"round_bubble":
			var m := _bubble({"middle_color": Color(1, 1, 1), "halo_color": Color(0.72, 0.84, 1.0)})
			_quad(f, Vector3(-0.14, 0.04, 0), Vector2(0.72, 0.72), m)
			_quad(f, Vector3(0.68, 0.46, 0.05), Vector2(0.24, 0.24), m)
			_quad(f, Vector3(0.62, -0.5, -0.05), Vector2(0.15, 0.15), m)
		"silk_long", "silk_broken":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			var turn := rng.randf_range(-0.12, 0.12)
			for d in 3:
				var a := d * PI / 3.0 + 0.12 + turn
				var along := Vector3(cos(a), sin(a), 0)
				var across := Vector3(-sin(a), cos(a), 0)
				for k in 3:
					var off := (k - 1) * 0.42 + rng.randf_range(-0.06, 0.06) + (d - 1) * 0.07
					var half := sqrt(maxf(0.04, 0.95 - off * off)) * rng.randf_range(0.85, 1.0)
					var shift := rng.randf_range(-0.1, 0.1)
					var z := (d - 1) * 0.05
					var p0 := across * off + along * (shift - half) + Vector3(0, 0, z)
					var p1 := across * off + along * (shift + half) + Vector3(0, 0, z)
					if key == "silk_long":
						_rod(soup, rim, p0, p1, 0.019, 0.016)
					else:
						var length := p0.distance_to(p1)
						var x := 0.0
						var i := 0
						while x < length - 0.02:
							if i % 2 == 0:
								_ball(soup, rim, p0 + along * x, 0.05, 0.02, 3, 6)
								x += 0.17
							else:
								_rod(soup, rim, p0 + along * x, p0 + along * minf(length, x + 0.13), 0.032, 0.02)
								x += 0.27
							i += 1
			var gold := Color(1.0, 0.93, 0.66)
			_add(f, soup, _fade(gold, {"shimmer": 1.0}))
			_add(f, rim, _ink_fade(0.6))
		"snowball":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			soup.ball(Vector3.ZERO, 0.66, 8, 12)
			for i in 34:
				var y := 1.0 - 2.0 * (i + 0.5) / 34.0
				var r := sqrt(1.0 - y * y)
				var a := i * 2.39996
				var dir := Vector3(cos(a) * r, y, sin(a) * r)
				var s := 0.24 + rng.randf() * 0.07
				_ball(soup, rim, dir * 0.64, s, 0.055, 5, 8)
			_add(f, soup, _solid(Color(0.95, 0.97, 1.0)))
			_add(f, rim, _ink(Color(0.33, 0.3, 0.52)))
		"flat_bubble":
			var tilt := Basis(Vector3.RIGHT, 0.2) * Basis(Vector3.UP, -0.3)
			var outline := _ragged(rng, 18, Vector2(1.0, 0.76), 0.16)
			for i in outline.size():
				outline[i] = tilt * outline[i]
			_add(f, _sheet_soup(outline), _sheet(Color(0.95, 0.9, 1.0), 0.24))
			var line := GemMesh.Soup.new()
			line.tube(outline, 0.02, 4, [], true)
			_add(f, line, _fade(Color(1, 1, 1), {"alpha": 0.75}))
			var m := _bubble({"billboard": 0.0, "halo_color": Color(1.0, 0.86, 0.92)})
			for b in [[-0.46, 0.14, 0.27, 0.2, 0.3], [0.08, 0.3, 0.2, 0.15, -0.4], [0.42, -0.06, 0.31, 0.22, -0.2],
					[-0.14, -0.3, 0.24, 0.17, 0.1], [-0.62, -0.24, 0.13, 0.1, 0.0], [0.36, -0.44, 0.12, 0.09, 0.5]]:
				_quad(f, tilt * Vector3(b[0], b[1], 0.015), Vector2(b[2], b[3]), m, tilt * Basis(Vector3.BACK, b[4]))
		"flash_fracture":
			var tilt := Basis(Vector3.UP, 0.42) * Basis(Vector3.BACK, 0.5)
			var outline := _ragged(rng, 16, Vector2(1.0, 0.58), 0.3)
			for i in outline.size():
				outline[i] = tilt * outline[i]
			_add(f, _sheet_soup(outline), _sheet(Color(1, 1, 1), 0.82, 1))
			var line := GemMesh.Soup.new()
			line.tube(outline, 0.022, 4, [], true)
			_add(f, line, _fade(Color(0.75, 0.93, 1.0), {"alpha": 0.8}))
		"flux_drops":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			for d in [[Vector3(-0.42, 0.12, 0), 0.44, -0.45], [Vector3(0.44, 0.02, 0.05), 0.36, 0.3], [Vector3(0.0, -0.55, -0.05), 0.24, -0.15]]:
				_drop(soup, d[0], d[1], d[2])
				_drop(rim, d[0], d[1] + 0.065, d[2])
			_add(f, soup, _solid(Color(1.0, 0.66, 0.2), {"crackle": 1.0}))
			_add(f, rim, _ink(Color(0.4, 0.12, 0.02)))
		"platinum":
			var mirror := _fade(Color(0.82, 0.85, 0.92), {"metal": 1.0, "edge_px": 1.4, "edge_color": Color(1, 1, 1)}, 0)
			var hex := Transform3D(Basis(Vector3.UP, 0.35) * Basis(Vector3.RIGHT, -0.25) * Basis(Vector3.BACK, 0.2), Vector3(-0.24, 0.08, 0))
			_crystal(f, _plate_planes(6, 0.68, 0.045), hex, mirror, 0.045, _ink_fade(0.9))
			var tri := Transform3D(Basis(Vector3.UP, -0.4) * Basis(Vector3.BACK, -0.35), Vector3(0.62, -0.4, 0))
			_crystal(f, _plate_planes(3, 0.45, 0.04), tri, mirror, 0.045, _ink_fade(0.9))
		"three_phase":
			var spikes := _ragged(rng, 16, Vector2(1.0, 0.68), 0.14, 0.38)
			_add(f, _sheet_soup(spikes), _sheet(Color(0.82, 1.0, 0.95), 0.7))
			var line := GemMesh.Soup.new()
			line.tube(spikes, 0.045, 5, [], true)
			_add(f, line, _solid(Color(0.02, 0.2, 0.16)))
			var cube := Transform3D(Basis.from_euler(Vector3(0.55, 0.7, 0.1)), Vector3(-0.3, -0.04, 0.16))
			_crystal(f, _box_planes(Vector3.ONE * 0.17), cube,
				_solid(Color(0.97, 0.99, 1.0), {"edge_px": 1.2, "edge_color": Color(0.35, 0.5, 0.6)}), 0.045)
			_quad(f, Vector3(0.27, 0.05, 0.14), Vector2(0.25, 0.25), _bubble())
		"pyrite":
			var gold := Color(1.0, 0.76, 0.14)
			var m := _solid(gold, {"edge_px": 1.4, "edge_color": Color(1.0, 0.96, 0.6)})
			var rim := _ink(Color(0.3, 0.17, 0.0))
			_crystal(f, _box_planes(Vector3.ONE * 0.52), Transform3D(Basis.from_euler(Vector3(0.55, 0.68, 0.06)), Vector3(-0.14, 0.04, 0)), m, 0.075, rim)
			_crystal(f, _box_planes(Vector3.ONE * 0.19), Transform3D(Basis.from_euler(Vector3(0.4, -0.5, 0.25)), Vector3(0.7, -0.48, 0.1)), m, 0.06, rim)
		"oil_fracture":
			var tilt := Basis(Vector3.UP, 0.25) * Basis(Vector3.RIGHT, -0.15)
			var outline := _ragged(rng, 18, Vector2(1.0, 0.8), 0.18)
			for i in outline.size():
				outline[i] = tilt * outline[i]
			_add(f, _sheet_soup(outline), _sheet(Color(0.9, 1.0, 0.93), 0.2))
			var soup := GemMesh.Soup.new()
			var stem := []
			var radii := []
			for i in 9:
				var t := i / 8.0
				var p := Vector3(lerpf(-0.72, 0.62, t) + sin(t * 7.0) * 0.1, lerpf(-0.5, 0.55, t) - sin(t * 9.0) * 0.08, 0.02)
				stem.append(tilt * p)
				radii.append(lerpf(0.068, 0.028, t))
			soup.tube(stem, 0.03, 5, radii)
			for i in range(1, 8):
				for s in [1.0, -1.0]:
					var from: Vector3 = stem[i]
					var dir := Vector3(-0.7, 0.72, 0) if s > 0 else Vector3(0.72, -0.5, 0)
					var length := rng.randf_range(0.24, 0.46) * (1.0 - i * 0.07)
					var mid := from + tilt * (dir * length * 0.55 + Vector3(rng.randf_range(-0.06, 0.06), rng.randf_range(-0.06, 0.06), 0))
					var tip := mid + tilt * (dir.rotated(Vector3.BACK, rng.randf_range(-0.7, 0.7)) * length * 0.5)
					soup.tube([from, mid, tip], 0.02, 4, [0.024, 0.016, 0.008])
			_add(f, soup, _fade(Color(0.95, 0.98, 0.9), {"alpha": 0.95}))
		"metal_crumbs":
			var copper := species == "sapphire"
			var color := Color(1.0, 0.55, 0.27) if copper else Color(1.0, 0.8, 0.2)
			var m := _fade(color, {"metal": 1.0}, 0)
			var rim := _ink_fade(0.85)
			for i in 22:
				var r := sqrt((i + 0.5) / 22.0) * 0.86
				var a := i * 2.39996
				var planes: Array[Plane] = []
				var s := rng.randf_range(0.085, 0.16)
				for n in [Vector3(1, 1, 1), Vector3(-1, -1, 1), Vector3(-1, 1, -1), Vector3(1, -1, -1), Vector3(0, 0, 1), Vector3(0, -1, 0)]:
					planes.append(Plane(n.normalized(), s * rng.randf_range(0.6, 1.0)))
				var xf := Transform3D(Basis.from_euler(Vector3(rng.randf() * TAU, rng.randf() * TAU, rng.randf() * TAU)),
					Vector3(cos(a) * r, sin(a) * r * 0.75, rng.randf_range(-0.12, 0.12)))
				_crystal(f, planes, xf, m, 0.03, rim)
		"nail_head":
			var cones := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			var along := Vector3(0.62, -0.78, 0).normalized()
			var across := Vector3(-along.y, along.x, 0)
			for i in 5:
				var head := across * ((i - 2) * 0.34) + along * (-0.5 + rng.randf_range(-0.12, 0.12) - 0.16 * (i % 2))
				var length := rng.randf_range(0.95, 1.2)
				cones.tube([head, head + along * length], 0.1, 7, [0.125, 0.004])
				rim.tube([head, head + along * length], 0.13, 7, [0.165, 0.03])
				var xf := Transform3D(Basis(Vector3.BACK, atan2(along.y, along.x)) * Basis(Vector3.UP, PI / 2.0), head)
				_crystal(f, _plate_planes(6, 0.2, 0.07), xf,
					_solid(Color(1, 1, 1), {"edge_px": 1.0, "edge_color": Color(0.45, 0.6, 0.7)}), 0.04)
			_add(f, cones, _solid(Color(0.74, 0.97, 0.93)))
			_add(f, rim, _ink(Color(0.0, 0.2, 0.18)))
		"carbonic_cavity":
			# A stretched double pyramid with one tip sliced off: flat faces, sharp corners.
			var planes: Array[Plane] = []
			var half := Vector3(1.0, 0.78, 0.6)
			for x in [-1.0, 1.0]:
				for y in [-1.0, 1.0]:
					for z in [-1.0, 1.0]:
						var n := Vector3(x / half.x, y / half.y, z / half.z)
						planes.append(Plane(n.normalized(), 1.0 / n.length()))
			planes.append(Plane(Vector3.RIGHT, 0.66))
			var xf := Transform3D(Basis(Vector3.BACK, 0.4) * Basis(Vector3.UP, 0.3) * Basis(Vector3.RIGHT, 0.12), Vector3.ZERO)
			var glass := GemMesh.Soup.new()
			glass.facets(GemMesh.solid(planes).facets, xf)
			_add(f, glass, _fade(Color(0.8, 0.93, 1.0), {"alpha": 0.55}))
			var edges := GemMesh.Soup.new()
			_edge_tubes(planes, xf, 0.026, edges)
			_add(f, edges, _solid(Color(1, 1, 1)))
			var rim := GemMesh.Soup.new()
			_edge_tubes(planes, xf, 0.052, rim)
			_add(f, rim, _ink(Color(0.03, 0.05, 0.25)))
			_quad(f, Vector3(-0.08, -0.03, 0.5), Vector2(0.3, 0.3), _bubble({}, 3))
		"ink_spots":
			var m := _cloud(Color(0.02, 0.03, 0.36), Color(0.5, 0.66, 1.0), 0.95, 0.19)
			_quad(f, Vector3(-0.38, 0.22, 0), Vector2(0.55, 0.55), m)
			_quad(f, Vector3(0.48, -0.12, 0.05), Vector2(0.46, 0.46), m)
			_quad(f, Vector3(-0.14, -0.56, -0.05), Vector2(0.38, 0.38), m)
		"disc_fracture":
			var tilt := Basis(Vector3.RIGHT, -0.62) * Basis(Vector3.BACK, 0.4)
			var ring := _ragged(rng, 28, Vector2.ONE, 0.035)
			var soup := _sheet_soup(ring, 0.0)
			var disc := MeshInstance3D.new()
			disc.mesh = soup.mesh()
			disc.material_override = _sheet(Color(0.82, 0.88, 1.0), 0.93, 3)
			disc.transform = Transform3D(tilt, Vector3.ZERO)
			f.node.add_child(disc)
			f.mats.append(disc.material_override)
			f.meshes.append(disc)
			for p in ring:
				f.probes.append(tilt * p)
			var line := GemMesh.Soup.new()
			var turned := []
			for p in ring:
				turned.append(tilt * p)
			line.tube(turned, 0.035, 5, [], true)
			_add(f, line, _solid(Color(0.95, 0.97, 1.0)))
			var seed_planes := _prism_planes(0.23, 0.13, 0.2)
			_crystal(f, seed_planes, Transform3D(Basis.from_euler(Vector3(0.6, 0.3, 0.7)), tilt * Vector3(0, 0, 0.2)),
				_solid(Color(0.18, 0.12, 0.3), {"edge_px": 1.0, "edge_color": Color(0.7, 0.7, 1.0)}), 0.05)
		"feather":
			var tilt := Basis(Vector3.BACK, -0.55) * Basis(Vector3.UP, -0.35)
			var outline := _ragged(rng, 26, Vector2(1.05, 0.36), 0.42)
			for i in outline.size():
				outline[i] = tilt * outline[i]
			var soup := GemMesh.Soup.new()
			var n := Vector3(0, 0, 1)
			for i in outline.size():
				var a: Vector3 = outline[i]
				var b: Vector3 = outline[(i + 1) % outline.size()]
				var ua := tilt.transposed() * a
				var ub := tilt.transposed() * b
				soup.tri(Vector3.ZERO, a, b, n, n, n, Vector2.ZERO, Vector2(ua.x, ua.y * 2.0), Vector2(ub.x, ub.y * 2.0))
			_add(f, soup, _sheet(Color(0.97, 0.97, 1.0), 0.88, 2))
		"pinpoints":
			_quad(f, Vector3.ZERO, Vector2(0.98, 0.98), _cloud(Color(0.95, 0.97, 1.0), Color(0.85, 0.9, 1.0), 0.3, 0.0, -2))
			var soup := GemMesh.Soup.new()
			for i in 64:
				var dir := Vector3(rng.randfn(), rng.randfn(), rng.randfn()) * 0.33
				soup.ball(dir.limit_length(0.85), 0.022 + rng.randf() * 0.018, 3, 5)
			_add(f, soup, _fade(Color(1, 1, 1)))
		"fingerprint":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			for ring in 5:
				var rx := 0.13 + ring * 0.205
				var ry := rx * 0.72
				var count := maxi(5, int(TAU * (rx + ry) * 0.5 / 0.115))
				for i in count:
					var a := TAU * i / count + ring * 0.4
					# The loop of the print is left open at the bottom of the outer rings.
					if ring > 1 and sin(a) < -0.72:
						continue
					var p := Vector3(cos(a) * rx, sin(a) * ry + ring * 0.015, 0.0)
					p.z = 0.24 - 0.34 * (p.x * p.x + p.y * p.y)
					_ball(soup, rim, p, 0.033, 0.014, 3, 6)
			_add(f, soup, _solid(Color(0.95, 0.96, 1.0)))
			_add(f, rim, _ink(Color(0.3, 0.2, 0.4)))

## A fat teardrop, point up, leaning by `lean`.
static func _drop(soup: GemMesh.Soup, at: Vector3, r: float, lean: float) -> void:
	var rows := 9
	var around := 12
	var basis := Basis(Vector3.BACK, lean)
	var point := func(i: int, k: int) -> Vector3:
		var t := float(i) / rows
		var a := TAU * k / around
		var wide := sin(PI * t) * (1.0 - 0.42 * t * t) * 1.08
		var y := -cos(PI * t) * 0.95 + 0.62 * t * t * t
		return Vector3(cos(a) * wide, y, sin(a) * wide)
	var normal := func(p: Vector3) -> Vector3:
		return (p - Vector3(0, clampf(p.y, -0.3, 0.5), 0)).normalized()
	for i in rows:
		for k in around:
			var a: Vector3 = point.call(i, k)
			var b: Vector3 = point.call(i + 1, k)
			var c: Vector3 = point.call(i + 1, k + 1)
			var d: Vector3 = point.call(i, k + 1)
			if i < rows - 1:
				soup.tri(at + basis * a * r, at + basis * b * r, at + basis * c * r,
					basis * normal.call(a), basis * normal.call(b), basis * normal.call(c))
			if i > 0:
				soup.tri(at + basis * a * r, at + basis * c * r, at + basis * d * r,
					basis * normal.call(a), basis * normal.call(c), basis * normal.call(d))

# ------------------------------------------------------------------ across the whole stone

## A line drawn in the first view (u, v), laid on the plane at height y and clipped to the stone.
## Returns the runs of points that lie inside.
static func _clip(cut: Dictionary, line: Array, y: float, margin: float) -> Array:
	var runs := []
	var run := []
	for q in line:
		var p := from_view(q.x, q.y, y)
		if GemMesh.contains(cut, p, margin):
			run.append(p)
		else:
			if run.size() > 2:
				runs.append(run)
			run = []
	if run.size() > 2:
		runs.append(run)
	return runs

## Straight colour zones meeting at angles, as a natural crystal can show in the liquid (so can a
## flux-grown one): they follow the crystal's own flat faces and take no notice of the facets. Not a
## clue: the handbook's genuine stone wears them. One slice through the middle, facing `view` (the
## stone's basis in the picture), trimmed to the stone.
static func zoning(cut: Dictionary, color: Color, view: Basis, strength := 1.0) -> Node3D:
	var f := {"node": Node3D.new(), "mats": [], "meshes": [], "probes": []}
	f.node.name = "zoning"
	var back := view.inverse()
	var mid := Vector3(0, -0.17, 0)
	var across := back * Vector3.RIGHT
	var up := back * Vector3.UP
	var toward := back * Vector3.BACK
	var flat := PackedVector2Array()
	for e in cut.edges:
		var a: Vector3 = e[0]
		var b: Vector3 = e[1]
		var da := (a - mid).dot(toward)
		var db := (b - mid).dot(toward)
		if da * db <= 0.0 and absf(da - db) > 0.0001:
			var p := a.lerp(b, da / (da - db)) - mid
			flat.append(Vector2(p.dot(across), p.dot(up)))
	var hull := Geometry2D.convex_hull(flat)
	var low := Vector2.INF
	var high := -Vector2.INF
	for p in hull:
		low = low.min(p)
		high = high.max(p)
	for i in hull.size():
		hull[i] = (low + high) * 0.5 + (hull[i] - (low + high) * 0.5) * 0.96
	# Nested six-sided bands about a point a little off the middle, so that their corners show.
	var centre := Vector2(lerpf(low.x, high.x, 0.4), lerpf(low.y, high.y, 0.42))
	var reach := (high - low).x
	var dark := GemMesh.Soup.new()
	var pale := GemMesh.Soup.new()
	for band in [[0.07, 0.05, dark], [0.17, 0.025, pale], [0.25, 0.065, dark], [0.38, 0.025, pale], [0.45, 0.05, dark], [0.57, 0.08, dark]]:
		var near: float = band[0] * reach / cos(PI / 6.0)
		var far: float = (band[0] + band[1]) * reach / cos(PI / 6.0)
		for k in 6:
			var one := Vector2.from_angle(k * PI / 3.0 - 0.02)
			var two := Vector2.from_angle((k + 1) * PI / 3.0 - 0.02)
			var piece := PackedVector2Array([centre + one * near, centre + two * near, centre + two * far, centre + one * far])
			for poly in Geometry2D.intersect_polygons(piece, hull):
				var index := Geometry2D.triangulate_polygon(poly)
				for t in range(0, index.size(), 3):
					var p: Array[Vector3] = []
					for j in 3:
						p.append(mid + across * poly[index[t + j]].x + up * poly[index[t + j]].y)
					(band[2] as GemMesh.Soup).tri(p[0], p[1], p[2], toward, toward, toward)
	_add(f, dark, _sheet(color.darkened(0.5), 0.55 * strength))
	_add(f, pale, _sheet(color.lerp(Color.WHITE, 0.65), 0.6 * strength))
	return f.node

static func _anchor_runs(f: Dictionary, runs: Array, radius: float) -> void:
	for run in runs:
		for i in range(1, run.size(), 4):
			f.anchors.append([run[i], radius])

static func _build_whole(f: Dictionary, key: String, stone: Dictionary, cut: Dictionary, rng: RandomNumberGenerator) -> void:
	var species: String = stone.species
	match key:
		"curved_striae":
			# Arcs about a centre far off to one side, like the grooves of a record.
			var flip := -1.0 if int(stone.seed) % 2 == 1 else 1.0
			var soft := species == "sapphire"
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			var middle := Vector2(-1.15 * flip, -0.92)
			for k in 8:
				var radius := 0.72 + k * (0.235 if soft else 0.21)
				var line := []
				for i in 90:
					var a := lerpf(-0.15, 1.75, i / 89.0)
					line.append(middle + Vector2(cos(a) * flip, sin(a)) * radius)
				var runs := _clip(cut, line, -0.03, 0.05)
				for run in runs:
					var thick := 0.022 if soft else 0.013
					soup.tube(run, thick, 4)
					rim.tube(run, thick + 0.011, 4)
				_anchor_runs(f, runs, 0.05)
			var color := Color(0.78, 0.9, 1.0) if soft else Color(1.0, 0.82, 0.86)
			_add(f, soup, _fade(color, {"alpha": 0.95}))
			_add(f, rim, _ink_fade(0.55))
		"chevron":
			var dark := GemMesh.Soup.new()
			var pale := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			var phase := rng.randf()
			for k in range(-3, 4):
				var soup := pale if posmod(k, 2) == 0 else dark
				var corners := []
				for n in range(-6, 8):
					var u := (n * 0.5 - phase) * 0.46
					corners.append(Vector2(u, k * 0.215 + 0.03 + (0.1 if posmod(n, 2) == 0 else -0.1)))
				# Straight strokes from corner to corner, so the zigzag stays sharp.
				for i in corners.size() - 1:
					var line := []
					for t in 11:
						line.append((corners[i] as Vector2).lerp(corners[i + 1], t / 10.0))
					for run in _clip(cut, line, -0.05, 0.05):
						soup.tube(run, 0.028, 5)
						rim.tube(run, 0.043, 5)
						f.anchors.append([run[run.size() / 2], 0.06])
			_add(f, pale, _solid(Color(0.78, 1.0, 0.62)))
			_add(f, dark, _solid(Color(0.0, 0.22, 0.15)))
			_add(f, rim, _ink(Color(0.02, 0.18, 0.1)))
		"swirls":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			var turn := rng.randf_range(-0.5, 0.5)
			var curls := [[Vector2(-0.45, 0.14), 0.36, 1.0, turn], [Vector2(0.06, -0.3), 0.27, -1.0, 2.4 + turn],
				[Vector2(0.3, 0.36), 0.22, 1.0, -1.9 + turn]]
			for curl in curls:
				var line := []
				for i in 56:
					var t := i / 55.0
					var a: float = curl[3] + curl[2] * t * TAU * 1.6
					var r: float = curl[1] * (1.0 - t * 0.86) * (1.0 + 0.09 * sin(t * 17.0))
					line.append(curl[0] + Vector2(cos(a), sin(a) * 0.85) * r)
				# The lazy tail that runs off from the curl.
				var head: Vector2 = line[0]
				var dir: Vector2 = (line[0] - line[2]).normalized()
				for i in range(1, 14):
					head += dir.rotated(sin(i * 0.55) * 0.8) * 0.04
					line.push_front(head)
				var runs := _clip(cut, line, -0.06, 0.07)
				for run in runs:
					var radii := []
					for i in run.size():
						var t: float = float(i) / run.size()
						radii.append(0.008 + 0.036 * sin(PI * clampf(t * 0.9 + 0.08, 0.0, 1.0)))
					soup.tube(run, 0.02, 6, radii)
					for i in radii.size():
						radii[i] += 0.013
					rim.tube(run, 0.03, 6, radii)
				_anchor_runs(f, runs, 0.06)
			var tint: Color = stone.color
			_add(f, soup, _fade(tint.lerp(Color.WHITE, 0.78), {"alpha": 0.82}))
			_add(f, rim, _ink_fade(0.4))
		"parallel_needles":
			var soup := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			for i in 8:
				var x := (i - 3.5) * 0.095 + rng.randf_range(-0.012, 0.012)
				var z := rng.randf_range(-0.14, 0.2)
				var top := 0.33 - absf(i - 3.5) * 0.02 - rng.randf() * 0.07
				var bottom := -0.82 + rng.randf() * 0.14
				while top > bottom and not GemMesh.contains(cut, Vector3(x, top, z), 0.04):
					top -= 0.02
				while bottom < top and not GemMesh.contains(cut, Vector3(x, bottom, z), 0.04):
					bottom += 0.02
				var a := Vector3(x, bottom, z)
				var b := Vector3(x, top, z)
				_rod(soup, rim, a, b, 0.0115, 0.0095)
				for k in 5:
					f.anchors.append([a.lerp(b, (k + 0.5) / 5.0), 0.04])
			_add(f, soup, _solid(Color(1, 1, 1)))
			_add(f, rim, _ink(Color(0.1, 0.16, 0.34)))
		"colour_sheet":
			var y := -0.04
			var top := GemMesh.section(cut, y + 0.045, 0.975)
			var bottom := GemMesh.section(cut, y - 0.045, 0.975)
			var faces := GemMesh.Soup.new()
			var band := GemMesh.Soup.new()
			var rim := GemMesh.Soup.new()
			for loop in [top, bottom]:
				var mid := Vector3(0, loop[0].y, 0)
				for i in loop.size():
					var a: Vector3 = loop[i]
					var b: Vector3 = loop[(i + 1) % loop.size()]
					faces.tri(mid, a, b, Vector3.UP, Vector3.UP, Vector3.UP, Vector2.ZERO, Vector2(a.x, a.z), Vector2(b.x, b.z))
				rim.tube(loop, 0.011, 4, [], true)
			# The edge of the slab, walked round by angle so top and bottom meet up.
			var ring_top := _resample(top, 48)
			var ring_bottom := _resample(bottom, 48)
			for i in 48:
				var j := (i + 1) % 48
				var out: Vector3 = (ring_top[i] + ring_top[j]) * 0.5
				out.y = 0
				out = out.normalized()
				band.tri(ring_top[i], ring_top[j], ring_bottom[j], out, out, out)
				band.tri(ring_top[i], ring_bottom[j], ring_bottom[i], out, out, out)
				f.anchors.append([(ring_top[i] + ring_bottom[i]) * 0.5, 0.07])
			f.anchors.append([Vector3(0, y, 0), 0.4])
			_add(f, faces, _sheet(Color(0.0, 0.66, 0.3), 0.5, 0, -5))
			_add(f, band, _fade(Color(0.0, 0.72, 0.3), {"alpha": 1.0}, -4))
			_add(f, rim, _fade(Color(0.0, 0.26, 0.14), {"alpha": 1.0}, -1))
		"join_bubbles":
			var y := -0.04
			var loop := GemMesh.section(cut, y, 0.9)
			var placed: Array[Vector3] = []
			var m := _bubble({"halo_color": Color(0.85, 1.0, 0.92)})
			for attempt in 400:
				if placed.size() >= 17:
					break
				var p := Vector3(rng.randf_range(-0.85, 0.85), y, rng.randf_range(-0.6, 0.62))
				var r := rng.randf_range(0.034, 0.072)
				var clear := GemMesh.contains(cut, p, r + 0.03)
				for q in placed:
					if Vector2(p.x - q.x, p.z - q.z).length() < 0.2:
						clear = false
				if not clear:
					continue
				placed.append(p)
				_quad(f, p, Vector2(r, r), m)
				f.anchors.append([p, r])
			var rim := GemMesh.Soup.new()
			rim.tube(loop, 0.008, 4, [], true)
			_add(f, rim, _fade(Color(1, 1, 1), {"alpha": 0.5}))
			_add(f, _fan(loop), _sheet(Color(0.85, 1.0, 0.92), 0.1, 0, -6))
		"facet_doubling":
			# The outlines of the big kite facets at the back, each drawn twice, side by side: the
			# star a jeweller sees through the top, so it reads as facet edges and not as needles.
			var line := GemMesh.Soup.new()
			var back := GemMesh.Soup.new()
			var seen := {}
			for facet in cut.facets:
				if absf(facet.normal.y + cos(deg_to_rad(41.0))) > 0.008:
					continue
				var pts: PackedVector3Array = facet.points
				for i in pts.size():
					var a := pts[i] * 0.91
					var b := pts[(i + 1) % pts.size()] * 0.91
					var middle := Vector3i(((a + b) * 100.0).round())
					if seen.has(middle) or a.distance_to(b) < 0.12:
						continue
					seen[middle] = true
					line.tube([a, b], 0.008, 4)
					back.tube([a, b], 0.018, 4)
					for k in 3:
						f.anchors.append([a.lerp(b, (k + 0.5) / 3.0), 0.05])
			for push in [Vector2(-0.038, -0.017), Vector2(0.052, 0.023)]:
				_add(f, back, _mat(SH_DOUBLED, {"color": Color(0.08, 0.1, 0.3), "alpha": 0.8, "shift": push}, -9))
				_add(f, line, _mat(SH_DOUBLED, {"color": Color(1, 1, 1), "shift": push}, -8))
		"colour_skin":
			for e in cut.edges:
				var a: Vector3 = e[0]
				var b: Vector3 = e[1]
				for t in [0.25, 0.5, 0.75]:
					f.anchors.append([a.lerp(b, t), 0.03])
	if not f.anchors.is_empty():
		var sum := Vector3.ZERO
		for a in f.anchors:
			sum += a[0]
		f.center = sum / f.anchors.size()
		var far := 0.0
		for a in f.anchors:
			far = maxf(far, f.center.distance_to(a[0]))
		f.radius = far

static func _fan(loop: Array[Vector3]) -> GemMesh.Soup:
	var soup := GemMesh.Soup.new()
	var mid := Vector3(0, loop[0].y, 0)
	for i in loop.size():
		var a: Vector3 = loop[i]
		var b: Vector3 = loop[(i + 1) % loop.size()]
		soup.tri(mid, a, b, Vector3.UP, Vector3.UP, Vector3.UP, Vector2.ZERO, Vector2(a.x, a.z), Vector2(b.x, b.z))
	return soup

## `count` points round a loop, one for each step of angle from the middle.
static func _resample(loop: Array[Vector3], count: int) -> Array:
	var out := []
	for i in count:
		var a := TAU * i / count
		var dir := Vector2(cos(a), sin(a))
		var best := Vector3(0, loop[0].y, 0)
		for k in loop.size():
			var p: Vector3 = loop[k]
			var q: Vector3 = loop[(k + 1) % loop.size()]
			var hit = Geometry2D.segment_intersects_segment(Vector2.ZERO, dir * 4.0, Vector2(p.x, p.z), Vector2(q.x, q.z))
			if hit != null:
				best = Vector3(hit.x, p.y, hit.y)
				break
		out.append(best)
	return out
