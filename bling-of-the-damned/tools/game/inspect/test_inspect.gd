extends SceneTree
## Headless test of the loupe view and the handbook:
##   node bling-of-the-damned/tools/godot.mjs script res://inspect/test_inspect.gd

var _fails: Array = []
var _checks := 0

var Gems: Script
var Mesh_: Script
var Features: Script

func _initialize() -> void:
	_run()

func _ok(good: bool, what: String) -> void:
	_checks += 1
	if not good:
		_fails.append(what)
		if _fails.size() <= 40:
			print("FAIL: ", what)

func _frames(n: int) -> void:
	for i in n:
		await process_frame

func _run() -> void:
	await process_frame
	var game := root.get_node("Game")
	game.save_enabled = false
	game.reset()
	Gems = load("res://data/gems.gd")
	Mesh_ = load("res://inspect/gem_mesh.gd")
	Features = load("res://inspect/gem_features.gd")

	var holder := Control.new()
	holder.size = Vector2(1280, 720)
	root.add_child(holder)
	var inspect: Control = load("res://inspect/inspect.gd").new()
	holder.add_child(inspect)
	inspect.size = Vector2(820, 720)
	var handbook: Control = load("res://inspect/handbook.gd").new()
	holder.add_child(handbook)
	handbook.position = Vector2(820, 0)
	handbook.size = Vector2(460, 720)
	await _frames(3)

	_test_shaders()
	_test_cuts()
	_test_winding()
	_test_models_exist()
	await _test_cases(inspect)
	await _test_phone(inspect)
	await _test_handbook(handbook, game)
	_test_dish_pictures(handbook)

	print("inspect test: %d checks, %d failed" % [_checks, _fails.size()])
	quit(1 if _fails.size() > 0 else 0)

## A dish clue is shown beside a genuine stone, taken the same way; the others at two angles.
func _test_dish_pictures(handbook: Control) -> void:
	for key in Gems.FEATURES:
		var species: String = Gems.FEATURES[key].species[0]
		var a: Dictionary = handbook.picture_view(key, 0)
		var b: Dictionary = handbook.picture_view(key, 1)
		if Gems.FEATURES[key].view != "immersion":
			_ok(a.mark == "" and b.mark == "", key + " has no tick or cross")
			continue
		_ok(a.basis.is_equal_approx(b.basis) and a.zoom == b.zoom and a.side == b.side and a.dish and b.dish, key + " both pictures alike")
		_ok(a.mark == "check" and a.caption == "Genuine", key + " first is ticked, genuine")
		_ok(b.mark == "cross" and b.caption != "" and b.caption != a.caption, key + " second is crossed and named")
		var good: Dictionary = handbook.picture_stone(species, key, 0)
		var bad: Dictionary = handbook.picture_stone(species, key, 1)
		_ok(good.features.is_empty() and good.zoned and bad.features == [key] and not bad.zoned, key + " genuine beside the clue")
		_ok(good.color == bad.color and good.cut == bad.cut, key + " same kind of stone")
		_ok(handbook.DISH_NOTES.has(key), key + " says what the pictures do not prove")

## A headless run still parses shaders: one that fails to compile has no uniforms to list.
func _test_shaders() -> void:
	for file in DirAccess.get_files_at("res://inspect/shaders"):
		if file.ends_with(".gdshader"):
			var shader: Shader = load("res://inspect/shaders/" + file)
			var names := []
			for u in shader.get_shader_uniform_list():
				names.append(u.name)
			print("  %s: %d uniforms" % [file, names.size()])
			_ok(names.size() > 0, file + " compiles")

func _test_cuts() -> void:
	for kind in ["brilliant", "oval", "step", "cushion"]:
		var c: Dictionary = Mesh_.cut(kind)
		_ok(c.facets.size() >= 20, kind + " has facets (%d)" % c.facets.size())
		_ok(c.edges.size() >= 40, kind + " has edges")
		var convex := true
		for v in c.verts:
			if not Mesh_.contains(c, v, -0.004):
				convex = false
		_ok(convex, kind + " is convex")
		var lo := Vector3.INF
		var hi := -Vector3.INF
		for v in c.verts:
			lo = lo.min(v)
			hi = hi.max(v)
		print("  %s: %d facets, x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f" % [kind, c.facets.size(), lo.x, hi.x, lo.y, hi.y, lo.z, hi.z])

## Which side of a triangle is its front: the same as Godot's own box, or the gem would be drawn
## inside out (an almost solid front, with everything inside hidden).
func _test_winding() -> void:
	var box := BoxMesh.new().get_mesh_arrays()
	var v: PackedVector3Array = box[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = box[Mesh.ARRAY_NORMAL]
	var index: PackedInt32Array = box[Mesh.ARRAY_INDEX]
	var want := signf((v[index[1]] - v[index[0]]).cross(v[index[2]] - v[index[0]]).dot(n[index[0]]))
	var soup = Mesh_.Soup.new()
	soup.facets(Mesh_.cut("brilliant").facets)
	soup.tube([Vector3.ZERO, Vector3(0, 0.5, 0)], 0.1)
	soup.ball(Vector3(1, 0, 0), 0.2)
	var wrong := 0
	for i in range(0, soup.v.size(), 3):
		var cross: Vector3 = (soup.v[i + 1] - soup.v[i]).cross(soup.v[i + 2] - soup.v[i])
		if cross.length() > 0.000001 and signf(cross.dot(soup.n[i] + soup.n[i + 1] + soup.n[i + 2])) != want:
			wrong += 1
	_ok(wrong == 0, "triangles face outward like Godot's own (%d do not)" % wrong)

func _test_models_exist() -> void:
	for key in Gems.FEATURES:
		var drawn_by_stone: bool = key == "colour_skin"
		_ok(drawn_by_stone or key in Features.WHOLE or Features.SIZE.has(key), "size for " + key)
		if Gems.FEATURES[key].view == "side":
			_ok(Features.FAINT.has(key), "faintness for " + key)

## Every mesh of a feature lies inside the stone.
func _check_bounds(stage: Node3D, key: String, label: String) -> void:
	var f: Dictionary = stage.features[key]
	var worst := -INF
	for mi in f.meshes:
		var mat: ShaderMaterial = mi.material_override
		var xf: Transform3D = f.node.transform * mi.transform
		var billboard: bool = mat.shader.resource_path.ends_with("bubble.gdshader") or mat.shader.resource_path.ends_with("cloud.gdshader")
		var flat: bool = billboard and mat.get_shader_parameter("billboard") != null and float(mat.get_shader_parameter("billboard")) < 0.5
		var verts: PackedVector3Array = mi.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
		if billboard and not flat:
			var r: float = absf(verts[0].x) * f.node.transform.basis.x.length()
			for plane in stage.cut.planes:
				worst = maxf(worst, plane.distance_to(xf.origin) + r * 0.6)
		else:
			for v in verts:
				var p: Vector3 = xf * v
				for plane in stage.cut.planes:
					worst = maxf(worst, plane.distance_to(p))
	_ok(worst < 0.035, "%s %s stays inside the stone (%.3f out)" % [label, key, worst])

func _test_cases(inspect: Control) -> void:
	var seen: Array = []
	var told: Array = []
	var closed: Array = []
	var turns: Array = []
	inspect.seen.connect(func(k): seen.append(k))
	inspect.tool_used.connect(func(t): told.append(t))
	inspect.closed.connect(func(): closed.append(true))
	inspect.turned.connect(func(): turns.append(true))
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var smallest := 10.0
	for case_id in Gems.CASES:
		for pass_n in 4:
			var stone: Dictionary = Gems.make_stone(case_id, rng, pass_n)
			var label := "%s/%d" % [case_id, pass_n]
			inspect.open(stone)
			await _frames(2)
			_ok(inspect.is_open(), label + " opens")
			var stage: Node3D = inspect._stage
			var view: Control = inspect._view
			var centres := []
			for key in stone.features:
				_ok(stage.features.has(key), "%s has a model for %s" % [label, key])
				if not stage.features.has(key):
					continue
				var f: Dictionary = stage.features[key]
				_ok(f.anchors.size() > 0, "%s %s can be tapped" % [label, key])
				_ok(f.meshes.size() > 0 or key == "colour_skin", "%s %s is drawn" % [label, key])
				if f.meshes.size() > 0:
					_check_bounds(stage, key, label)
				if not f.whole:
					var tell: bool = key in Gems.CASES[case_id].tells
					_ok(f.radius >= (0.2 if tell else 0.12), "%s %s is big enough (%.2f)" % [label, key, f.radius])
					_ok(f.radius <= 0.62, "%s %s does not fill the stone (%.2f)" % [label, key, f.radius])
					if tell:
						smallest = minf(smallest, f.radius)
					centres.append([key, stage.project(f.center), f.radius * stage.unit_pixels(), tell])
				for a in f.anchors:
					var on: Vector2 = stage.project(a[0])
					if not Rect2(Vector2.ZERO, view.size).has_point(on):
						_ok(false, "%s %s is inside the view at the start (%s of %s)" % [label, key, on, view.size])
						break
			# Compact things do not sit on top of one another.
			for i in centres.size():
				for j in range(i + 1, centres.size()):
					var gap: float = centres[i][1].distance_to(centres[j][1])
					var need: float = (centres[i][2] + centres[j][2]) * 0.62
					_ok(gap >= need, "%s %s and %s apart (%.0f, want %.0f)" % [label, centres[i][0], centres[j][0], gap, need])
			# What needs a light or the dish is hidden or faint without it.
			for key in stone.features:
				var need_view: String = Gems.FEATURES[key].view
				_ok(stage.shows(key) == (need_view == "any"), "%s %s visibility without tools" % [label, key])
			for tool in inspect.allowed:
				var before := told.size()
				inspect.use_tool(tool)
				_ok(told.size() == before + 1, "%s %s says it was used" % [label, tool])
				await _frames(1)
				if tool == "tester":
					_ok(inspect._overlay.tester == stone.tester, label + " tester reads " + stone.tester)
					continue
				_ok(inspect.tool_on(tool), "%s %s switches on" % [label, tool])
				for key in stone.features:
					var need_view: String = Gems.FEATURES[key].view
					if (tool == "side" and need_view == "side") or (tool == "immersion" and need_view == "immersion"):
						_ok(stage.shows(key), "%s %s shows with %s" % [label, key, tool])
				inspect.use_tool(tool)
				_ok(not inspect.tool_on(tool), "%s %s switches off" % [label, tool])
			_ok(("tester" in inspect.allowed) == (stone.species == "diamond"), label + " tester only for opals")
			_ok(("immersion" in inspect.allowed) == (stone.species != "diamond"), label + " dish only for colour")
			if pass_n % 2 == 0:
				for key in stone.features:
					var n := seen.size()
					inspect.look_at_feature(key)
					_ok(seen.size() == n + 1 and seen.back() == key, "%s look_at %s counts as seen" % [label, key])
					var where: Vector2 = inspect.feature_screen_position(key)
					_ok(inspect.get_global_rect().has_point(where), "%s %s screen position %s" % [label, key, where])
					# Let the stone finish turning, then tap it.
					stage.set_basis_now(inspect._target)
					var local: Vector2 = view.get_global_transform().affine_inverse() * where
					var hit: Dictionary = stage.pick(local)
					_ok(not hit.is_empty(), "%s %s can be picked" % [label, key])
					if not hit.is_empty() and not stage.features[key].whole:
						_ok(hit.feature == key, "%s tap on %s finds it, not %s" % [label, key, hit.feature])
			var shut := closed.size()
			inspect.close()
			_ok(closed.size() == shut + 1 and not inspect.is_open(), label + " closes")
	print("  smallest deciding feature radius: %.2f (the stone's is 1)" % smallest)

	# Dragging turns it and says so; a tap on nothing says nothing.
	var stone: Dictionary = Gems.make_stone("e_three", rng, 0)
	inspect.open(stone)
	await _frames(2)
	var before_basis: Basis = inspect._stage.basis_now
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	press.position = Vector2(100, 100)
	inspect._on_view_input(press)
	for i in 5:
		var move := InputEventMouseMotion.new()
		move.button_mask = MOUSE_BUTTON_MASK_LEFT
		move.position = Vector2(100 + 12 * i, 100)
		move.relative = Vector2(12, 0)
		inspect._on_view_input(move)
	var release := press.duplicate()
	release.pressed = false
	inspect._on_view_input(release)
	_ok(not inspect._stage.basis_now.is_equal_approx(before_basis), "dragging turns the stone")
	_ok(turns.size() == 1, "one drag says turned once")
	var count := seen.size()
	press.position = Vector2(3, 3)
	release.position = Vector2(3, 3)
	inspect._on_view_input(press)
	inspect._on_view_input(release)
	_ok(seen.size() == count, "a tap on nothing finds nothing")
	# Only the tools allowed today.
	inspect.open(stone, ["side"])
	_ok(inspect.allowed == ["side"], "only the allowed tools")
	inspect.use_tool("immersion")
	_ok(not inspect.tool_on("immersion"), "a tool not allowed does nothing")
	inspect.open(Gems.make_stone("s_golden", rng, 1))
	_ok(inspect._title.text.begins_with("Yellow sapphire"), "golden sapphire is named: " + inspect._title.text)
	inspect.close()

func _test_phone(inspect: Control) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 3
	inspect.size = Vector2(430, 932)
	await _frames(3)
	inspect.open(Gems.make_stone("r_filled", rng, 2))
	await _frames(4)
	var view: Control = inspect._view
	_ok(view.size.x <= 430 and view.size.y > 400, "phone view size %s" % view.size)
	for p in inspect._stage.silhouette():
		if not Rect2(Vector2.ZERO, view.size).has_point(p):
			_ok(false, "the whole stone fits on a phone (%s in %s)" % [p, view.size])
			break
	for key in inspect._buttons:
		var b: Button = inspect._buttons[key]
		if b.visible:
			var r := b.get_global_rect()
			_ok(r.end.x <= 430.5 and r.end.y <= 932.5 and r.size.y >= 45.9, "button %s on the phone screen %s" % [key, r])
	inspect.close()
	inspect.size = Vector2(820, 720)

func _test_handbook(handbook: Control, game: Node) -> void:
	var toggles: Array = []
	var views: Array = []
	handbook.toggled.connect(func(open): toggles.append(open))
	handbook.viewed.connect(func(tab): views.append(tab))
	handbook.open()
	await _frames(16)
	_ok(handbook.is_open() and handbook.current_tab == "basics", "opens at the basics")
	_ok(toggles == [true] and views == ["basics"], "says it opened")
	for tab in ["diamond", "ruby", "emerald", "sapphire"]:
		handbook.show_tab(tab)
		await _frames(16)
		var cards: Dictionary = handbook._entries[tab]
		for key in Gems.features_of(tab):
			_ok(cards.has(key), "%s tab has %s" % [tab, key])
		var waiting: int = handbook.pictures_waiting()
		var limit := waiting * 6 + 30
		while handbook.pictures_waiting() > 0 and limit > 0:
			limit -= 1
			await process_frame
		_ok(handbook.pictures_waiting() == 0, "%s pictures all get their turn (%d)" % [tab, waiting])
	handbook.show_tab("ruby")
	await _frames(16)
	var page: ScrollContainer = handbook._pages["ruby"]
	handbook.set_scroll_position(700)
	await _frames(16)
	_ok(page.scroll_vertical == 700 and handbook.scroll_position() == 700, "scrolls (%d)" % page.scroll_vertical)
	handbook.close()
	handbook.size = Vector2(0, 720)   # as main.gd leaves it
	await _frames(4)
	_ok(not handbook.is_open() and game.handbook_tab == "ruby", "closed, tab kept")
	handbook.size = Vector2(460, 720)
	handbook.toggle()
	await _frames(16)
	_ok(handbook.current_tab == "ruby", "reopens on the same tab")
	_ok(page.scroll_vertical == 700, "reopens at the same place (%d)" % page.scroll_vertical)
	handbook.show_tab("emerald")
	await _frames(16)
	page.scroll_vertical = 0
	handbook.show_tab("ruby")
	await _frames(16)
	_ok(page.scroll_vertical == 700, "each tab keeps its own place (%d)" % page.scroll_vertical)
	# A scroll by hand is kept too.
	page.scroll_vertical = 350
	await _frames(3)
	handbook.close()
	await _frames(2)
	handbook.open()
	await _frames(16)
	_ok(page.scroll_vertical == 350 and handbook.scroll_position() == 350, "a scroll by hand is kept (%d)" % page.scroll_vertical)
	# Saved numbers come back from JSON as floats.
	game.handbook_scroll["ruby"] = 420.0
	handbook.close()
	handbook.open()
	await _frames(16)
	_ok(page.scroll_vertical == 420, "a saved float works (%d)" % page.scroll_vertical)
	handbook.scroll_to("platinum")
	await _frames(16)
	var card: Control = handbook._entries["ruby"]["platinum"]
	_ok(page.get_global_rect().intersects(card.get_global_rect()), "scroll_to brings the entry up")
	_ok(absf(card.global_position.y - page.global_position.y) < 12.0 or page.scroll_vertical > 0, "scroll_to puts it at the top")
	var at: Vector2 = handbook.entry_screen_position("platinum")
	_ok(page.get_global_rect().grow(4).has_point(at), "entry position %s is on the page %s" % [at, page.get_global_rect()])
	handbook.scroll_to("chevron")
	await _frames(16)
	_ok(handbook.current_tab == "emerald", "scroll_to changes tab when it must")
	handbook.close()
	# A phone: the handbook takes nearly the whole width.
	handbook.position = Vector2(21, 0)
	handbook.size = Vector2(408, 850)
	handbook.open("diamond")
	await _frames(16)
	var wide: ScrollContainer = handbook._pages["diamond"]
	var column: Control = wide.get_child(0)
	_ok(column.size.x <= 408.0, "cards fit a phone (%d)" % column.size.x)
	handbook.close()
