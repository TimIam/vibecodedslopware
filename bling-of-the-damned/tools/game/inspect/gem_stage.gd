extends Node3D
## One stone under the loupe: the gem, what is inside it, the camera and what lies behind.
## The loupe view and the handbook's pictures both use this, so they show the same thing.
## All 2D positions are in "view pixels": the size given to set_view_size().

const GemMesh = preload("res://inspect/gem_mesh.gd")
const Features = preload("res://inspect/gem_features.gd")

const SH_FRONT = preload("res://inspect/shaders/gem_front.gdshader")
const SH_BACK = preload("res://inspect/shaders/gem_back.gdshader")
const SH_BACKDROP = preload("res://inspect/shaders/backdrop.gdshader")

const DISTANCE := 7.0
## Half of what the smaller side of the view shows, in stone units, at zoom 1.
const HALF := 1.2
## The stone turns about this point of its own frame.
const PIVOT := Vector3(0, -0.17, 0)
const SIDE_ON := 0.2

var stone: Dictionary = {}
var cut: Dictionary = {}
var features := {}          # key -> model (see gem_features.gd)
var basis_now := Basis(Vector3.RIGHT, Features.TILT)
var zoom := 1.0
var pan := Vector2.ZERO     # stone units, for close-up pictures
var side := false
var dish := false
var view_size := Vector2(600, 600)
var pixel_scale := 1.0      # viewport pixels per view pixel, for line widths

var camera: Camera3D
var _backdrop: ShaderMaterial
var _pivot: Node3D
var _body: Node3D
var _front: MeshInstance3D
var _back: MeshInstance3D
var _inside: Node3D
var _built := false

func _init() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.15, 0.09, 0.08)
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)
	camera = Camera3D.new()
	camera.position = Vector3(0, 0, DISTANCE)
	camera.near = 0.5
	camera.far = 40.0
	add_child(camera)
	var wall := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = Vector2(40, 40)
	wall.mesh = quad
	wall.position = Vector3(0, 0, -5)
	_backdrop = ShaderMaterial.new()
	_backdrop.shader = SH_BACKDROP
	# It is drawn with the see-through things, so it must come first or it paints over the stone's back
	# facets and every translucent clue.
	_backdrop.render_priority = -100
	wall.material_override = _backdrop
	add_child(wall)
	_pivot = Node3D.new()
	add_child(_pivot)
	_body = Node3D.new()
	_body.position = -PIVOT
	_pivot.add_child(_body)
	_back = _layer(SH_BACK, -10)
	_inside = Node3D.new()
	_body.add_child(_inside)
	_front = _layer(SH_FRONT, 10)

func _layer(shader: Shader, priority: int) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var m := ShaderMaterial.new()
	m.shader = shader
	m.render_priority = priority
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_body.add_child(mi)
	return mi

func _ready() -> void:
	camera.current = true
	_apply_view()

## Where each compact feature goes, as (u, v, y) of the first view, and how big it is.
static func layout(keys: Array) -> Dictionary:
	var whole := []
	var main := []
	var minor := []
	for k in keys:
		if k in Features.WHOLE:
			whole.append(k)
		elif Features.Gems.FEATURES[k].strength == "none":
			minor.append(k)
		else:
			main.append(k)
	if main.is_empty() and whole.is_empty():
		main = minor
		minor = []
	var out := {}
	var spots: Array = []
	if main.size() == 1:
		# Needles stand in the middle, so their partner stands aside.
		if "parallel_needles" in whole:
			spots = [[0.55, -0.02, -0.02]]
		elif "swirls" in whole:
			spots = [[0.4, 0.0, -0.06]]
		else:
			spots = [[0.0, 0.03, -0.1]]
	else:
		spots = [[-0.43, 0.03, -0.06], [0.43, 0.0, -0.06], [0.0, -0.36, -0.1]]
	for i in main.size():
		var s: Array = spots[i % spots.size()]
		var size: float = Features.SIZE[main[i]]
		if main.size() > 1:
			size *= 0.9
		out[main[i]] = {"at": Features.from_view(s[0], s[1], s[2]), "size": size}
	var corners: Array
	if main.size() >= 2:
		corners = [[0.0, 0.43, 0.02], [0.0, -0.4, -0.08], [-0.66, 0.34, 0.02]]
	else:
		corners = [[-0.58, 0.28, 0.0], [0.56, -0.27, -0.04], [-0.52, -0.3, -0.04], [0.56, 0.32, 0.0]]
		if "swirls" in whole:
			corners = [[-0.1, 0.4, 0.02], [-0.62, -0.1, -0.04]]
	for i in minor.size():
		var s: Array = corners[i % corners.size()]
		out[minor[i]] = {"at": Features.from_view(s[0], s[1], s[2]), "size": Features.SIZE[minor[i]] * 0.62}
	return out

func set_stone(new_stone: Dictionary) -> void:
	stone = new_stone
	cut = GemMesh.cut(stone.cut)
	for child in _inside.get_children():
		_inside.remove_child(child)
		child.queue_free()
	features = {}
	var soup := GemMesh.Soup.new()
	soup.facets(cut.facets)
	var mesh := soup.mesh()
	_front.mesh = mesh
	_back.mesh = mesh
	var places := layout(stone.features)
	for key in stone.features:
		var place: Dictionary = places.get(key, {"at": Vector3.ZERO, "size": 0.3})
		var f := Features.build(key, stone, cut, place.at, place.size)
		_inside.add_child(f.node)
		features[key] = f
	# The handbook's genuine stone in the liquid: set basis_now first, the zones face that way.
	if stone.get("zoned", false):
		# Fainter in an emerald, whose darker green would make stripes of them.
		_inside.add_child(Features.zoning(cut, stone.color, basis_now, 0.5 if stone.species == "emerald" else 0.8))
	_built = true
	_apply_look()
	_apply_view()

func set_view_size(size: Vector2) -> void:
	view_size = size.max(Vector2(8, 8))
	_apply_view()

func set_basis_now(b: Basis) -> void:
	basis_now = b.orthonormalized()
	_apply_view()

func set_zoom(z: float) -> void:
	zoom = z
	_apply_view()

func set_modes(side_on: bool, dish_on: bool) -> void:
	side = side_on
	dish = dish_on
	_apply_look()

func _apply_view() -> void:
	if camera == null:
		return
	_pivot.basis = basis_now
	_pivot.position = Vector3(-pan.x, -pan.y, 0)
	camera.keep_aspect = Camera3D.KEEP_HEIGHT if view_size.y <= view_size.x else Camera3D.KEEP_WIDTH
	camera.fov = rad_to_deg(2.0 * atan(HALF / zoom / DISTANCE))

# ------------------------------------------------------------------ colours

func _paint(mi: MeshInstance3D, p: Dictionary) -> void:
	var m: ShaderMaterial = mi.material_override
	for k in p:
		m.set_shader_parameter(k, p[k])

func _apply_look() -> void:
	if not _built:
		return
	var base: Color = stone.color
	var light := base.lerp(Color.WHITE, 0.55)
	var dark := base.darkened(0.55)
	if stone.species == "diamond":
		base = Color(0.66, 0.71, 0.74)
		light = Color(0.98, 0.97, 0.93)
		dark = Color(0.34, 0.36, 0.45)
	var keys: Array = stone.features
	var skin := "colour_skin" in keys
	var sheet := "colour_sheet" in keys
	var doubled := "facet_doubling" in keys
	var front_alpha := 0.15
	var back_alpha := 0.76
	var front_line := Color(1, 1, 1)
	var back_line := light.lerp(Color.WHITE, 0.35)
	var front_px := 1.1
	var back_px := 0.9
	var front_la := 0.62
	var back_la := 0.5
	if side and not dish:
		base = base.darkened(0.42)
		light = light.darkened(0.3)
		dark = dark.darkened(0.5)
		front_la = 0.35
		back_la = 0.35
	if dish:
		front_alpha = 0.06
		back_alpha = 0.6
		if sheet or skin:
			# Colourless to look through: whatever colour there is sits somewhere else.
			base = Color(0.8, 0.88, 0.9)
			light = Color(0.97, 1.0, 1.0)
			dark = Color(0.64, 0.73, 0.8)
			back_alpha = 0.42
			front_line = Color(0.45, 0.58, 0.68)
			back_line = Color(0.56, 0.68, 0.76)
		else:
			base = base.lerp(Color.WHITE, 0.16)
			light = base.lerp(Color.WHITE, 0.28)
			dark = base.darkened(0.22)
			front_la = 0.4
			back_la = 0.35
		if skin:
			front_line = stone.color.darkened(0.15)
			back_line = stone.color.darkened(0.05)
			front_px = 3.4
			back_px = 2.4
			front_la = 1.0
			back_la = 0.92
	if doubled:
		# Quiet facets, so the doubled pairs are what stands out.
		front_la = 0.14
		back_la = 0.07
		light = base.lerp(Color.WHITE, 0.25)
	var w := pixel_scale
	_paint(_front, {"base_col": base, "light_col": light, "dark_col": dark, "body_alpha": front_alpha,
		"line_col": front_line, "line_alpha": front_la, "line_px": front_px * w})
	_paint(_back, {"base_col": base, "light_col": light, "dark_col": dark, "body_alpha": back_alpha,
		"line_col": back_line, "line_alpha": back_la, "line_px": back_px * w})
	_backdrop.set_shader_parameter("side", 1.0 if side and not dish else 0.0)
	_backdrop.set_shader_parameter("dish", 1.0 if dish else 0.0)
	for key in features:
		var f: Dictionary = features[key]
		var amount := visible_amount(key)
		for m in f.mats:
			m.set_shader_parameter("side", 1.0 if side else 0.0)
			if f.view != "any":
				m.set_shader_parameter("show", amount)
		f.node.visible = amount > 0.001

## 1 = plainly there, small = hardly visible without its light, 0 = not to be seen.
func visible_amount(key: String) -> float:
	var view: String = Features.view_of(key)
	if view == "immersion":
		return 1.0 if dish else 0.0
	if view == "side" and not side:
		return Features.FAINT.get(key, 0.15)
	return 1.0

## True when the feature can be picked out as things are now.
func shows(key: String) -> bool:
	return features.has(key) and visible_amount(key) > 0.5

# ------------------------------------------------------------------ 3D to 2D

## View pixels per stone unit at the camera's distance from the middle of the stone.
func unit_pixels(depth := 0.0) -> float:
	var half := HALF / zoom * (DISTANCE - depth) / DISTANCE
	return minf(view_size.x, view_size.y) * 0.5 / half

## A point of the gem frame as it sits in the world now.
func to_world(p: Vector3, b := basis_now) -> Vector3:
	return b * (p - PIVOT) + Vector3(-pan.x, -pan.y, 0)

func project(p: Vector3, b := basis_now) -> Vector2:
	var w := to_world(p, b)
	var k := unit_pixels(w.z)
	return view_size * 0.5 + Vector2(w.x, -w.y) * k

func silhouette() -> PackedVector2Array:
	var pts := PackedVector2Array()
	if not _built:
		return pts
	for v in cut.verts:
		pts.append(project(v))
	return Geometry2D.convex_hull(pts)

## The sparkle points: [position, strength] for corners whose facets catch the light.
func glints() -> Array:
	var out := []
	if not _built:
		return out
	var lamp := Vector3(-0.42, 0.55, 0.72).normalized()
	var index := 0
	for f in cut.facets:
		index += 1
		var n: Vector3 = basis_now * f.normal
		var hit := n.dot(lamp)
		if hit > 0.9 and index % 2 == 0:
			var pts: PackedVector3Array = f.points
			out.append([project(pts[index % pts.size()]), (hit - 0.9) * 10.0])
	return out

## The feature under a tap: {feature, anchor}, or {} for nothing.
func pick(at: Vector2, slop := 16.0) -> Dictionary:
	var best := {}
	var best_score := slop
	for key in features:
		if not shows(key):
			continue
		var f: Dictionary = features[key]
		for i in f.anchors.size():
			var a: Array = f.anchors[i]
			var r: float = a[1] * unit_pixels(to_world(a[0]).z)
			var score := at.distance_to(project(a[0])) - r
			# A compact thing in front of a line across the stone wins the tap.
			if f.whole:
				score = maxf(score, -4.0) + 5.0
			if score < best_score:
				best_score = score
				best = {"feature": key, "anchor": i}
	return best

## The point that stands for a feature: its middle, or for things across the stone the
## anchor nearest the middle of the view.
func focus_anchor(key: String, b := basis_now) -> int:
	var f: Dictionary = features[key]
	if not f.whole:
		return 0
	var best := 0
	var best_d := INF
	for i in f.anchors.size():
		var w := to_world(f.anchors[i][0], b)
		var d := Vector2(w.x, w.y + 0.1).length() - w.z * 0.2
		if d < best_d:
			best_d = d
			best = i
	return best
