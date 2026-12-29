extends SceneTree
## Pictures of the loupe view and handbook alone, from a window off the screen:
##   godot --path bling-of-the-damned/tools/game --windowed --position 5200,100 --resolution 1280x720 \
##         --audio-driver Dummy --script res://inspect/shots.gd -- <out folder> "<steps>"
## Steps, separated by ";":
##   sheet:<species>                     every feature at both handbook angles, one picture
##   stones:<name>:<case,case,...>       a grid of stones as the loupe first shows them
##       a case may end in +tool (side, immersion) and ~n (that many herrings), e.g. s_skin+immersion~2
##   open:<case>:<herrings>   tool:<name>   look:<feature>   turn:<yaw>:<tilt>
##   book:<tab>   scroll:<y>   unbook   close   resize:<W>x<H>   wait:<frames>   shot:<name>

var _out := ""
var _steps: Array = []
var _holder: Control
var _inspect: Control
var _book: Control
var _rng := RandomNumberGenerator.new()

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	_out = args[0]
	_steps = Array(args[1].split(";", false))
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS, true)
	DirAccess.make_dir_recursive_absolute(_out)
	_run()

func _frames(n: int) -> void:
	for i in n:
		await process_frame

func _layout() -> void:
	var s := root.get_visible_rect().size
	var area := Rect2(Vector2.ZERO, s)
	if _book.is_open():
		if s.y > s.x:
			_book.position = Vector2(s.x * 0.05, 0)
			_book.size = Vector2(s.x * 0.95, s.y)
		else:
			var w := clampf(s.x * 0.37, 340.0, 500.0)
			area.size.x = s.x - w
			_book.position = Vector2(s.x - w, 0)
			_book.size = Vector2(w, s.y)
	_inspect.position = Vector2.ZERO
	_inspect.size = area.size
	_holder.size = s

func _run() -> void:
	await process_frame
	var game := root.get_node("Game")
	game.save_enabled = false
	game.reset()
	var style: Script = load("res://ui/style.gd")
	var gems: Script = load("res://data/gems.gd")
	_rng.seed = 5
	_holder = Control.new()
	_holder.theme = style.theme()
	root.add_child(_holder)
	_inspect = load("res://inspect/inspect.gd").new()
	_holder.add_child(_inspect)
	_book = load("res://inspect/handbook.gd").new()
	_holder.add_child(_book)
	_book.toggled.connect(func(_o): _layout())
	_layout()
	await _frames(10)
	for step in _steps:
		var part: PackedStringArray = step.strip_edges().split(":")
		match part[0]:
			"wait":
				await _frames(int(part[1]))
			"shot":
				await _frames(3)
				await RenderingServer.frame_post_draw
				_save(root.get_texture().get_image(), part[1])
			"resize":
				var size := part[1].split("x")
				DisplayServer.window_set_size(Vector2i(int(size[0]), int(size[1])))
				await _frames(10)
				_layout()
				await _frames(10)
			"open":
				_inspect.open(gems.make_stone(part[1], _rng, int(part[2]) if part.size() > 2 else 0))
				await _frames(15)
			"tool":
				_inspect.use_tool(part[1])
				await _frames(60)
			"look":
				_inspect.look_at_feature(part[1])
				await _frames(60)
			"turn":
				_inspect._target = Basis(Vector3.UP, float(part[1])) * Basis(Vector3.RIGHT, float(part[2]))
				await _frames(60)
			"book":
				_book.open(part[1])
				await _frames(120)
			"scroll":
				_book.set_scroll_position(int(part[1]))
				await _frames(120)
			"unbook":
				_book.close()
				await _frames(10)
			"close":
				_inspect.close()
				await _frames(5)
			"sheet":
				await _sheet(part[1], gems)
			"stones":
				await _stones(part[1], part[2].split(","), gems)
			_:
				print("unknown step ", step)
	quit()

func _save(image: Image, title: String) -> void:
	var path := _out.path_join(title + ".png")
	image.save_png(path)
	print("saved ", path, " ", image.get_size())

## A board drawn off screen: pictures in a grid with their names under them.
func _board(size: Vector2i, items: Array, title: String) -> void:
	var view := SubViewport.new()
	view.size = size
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(view)
	var back := ColorRect.new()
	back.color = Color("#f0e0b8")
	back.size = Vector2(size)
	view.add_child(back)
	for item in items:
		var t := TextureRect.new()
		t.texture = item.texture
		t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		t.position = item.rect.position
		t.size = item.rect.size
		view.add_child(t)
		var l := Label.new()
		l.text = item.name
		l.position = Vector2(item.rect.position.x + 2, item.rect.end.y)
		l.add_theme_font_size_override("font_size", 15)
		l.add_theme_color_override("font_color", Color("#2a1a10"))
		view.add_child(l)
	await _frames(4)
	await RenderingServer.frame_post_draw
	_save(view.get_texture().get_image(), title)
	view.queue_free()

func _sheet(species: String, gems: Script) -> void:
	_book.open(species)
	await _frames(20)
	var guard := 1500
	while _book.pictures_waiting(species) > 0 and guard > 0:
		guard -= 1
		await process_frame
	var keys: Array = gems.features_of(species)
	var cache: Dictionary = _book._cache
	var cell := Vector2(320, 240)
	var columns := 2
	var rows := int(ceil(keys.size() / float(columns)))
	var items := []
	for i in keys.size():
		var col := i % columns
		var row := i / columns
		for angle in 2:
			var id := "%s/%s/%d" % [species, keys[i], angle]
			if not cache.has(id):
				print("no picture ", id)
				continue
			var at := Vector2(col * (cell.x * 2 + 24) + angle * (cell.x + 4), row * (cell.y + 24))
			items.append({"texture": cache[id], "rect": Rect2(at, cell), "name": "%s %d" % [keys[i], angle]})
	await _board(Vector2i(int(columns * (cell.x * 2 + 24)) - 20, int(rows * (cell.y + 24))), items, "sheet_" + species)
	_book.close()

func _stones(title: String, cases: PackedStringArray, gems: Script) -> void:
	var stage_script: Script = load("res://inspect/gem_stage.gd")
	var overlay_script: Script = load("res://inspect/gem_overlay.gd")
	var cell := Vector2i(420, 390)
	var view := SubViewport.new()
	view.size = cell
	view.own_world_3d = true
	view.msaa_3d = Viewport.MSAA_4X
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(view)
	var stage: Node3D = stage_script.new()
	view.add_child(stage)
	var overlay: Control = overlay_script.new()
	overlay.stage = stage
	overlay.size = Vector2(cell)
	view.add_child(overlay)
	var items := []
	var columns := mini(4, cases.size())
	for i in cases.size():
		var spec: String = cases[i]
		var herrings := 0
		if "~" in spec:
			herrings = int(spec.get_slice("~", 1))
			spec = spec.get_slice("~", 0)
		var tool := ""
		if "+" in spec:
			tool = spec.get_slice("+", 1)
			spec = spec.get_slice("+", 0)
		var stone: Dictionary = gems.make_stone(spec, _rng, herrings)
		stage.set_view_size(Vector2(cell))
		stage.side = tool == "side"
		stage.dish = tool == "immersion"
		stage.basis_now = Basis(Vector3.RIGHT, 0.2 if tool == "immersion" else 0.75)
		stage.set_stone(stone)
		await _frames(3)
		await RenderingServer.frame_post_draw
		var texture := ImageTexture.create_from_image(view.get_texture().get_image())
		var at := Vector2((i % columns) * (cell.x + 6), (i / columns) * (cell.y + 22))
		items.append({"texture": texture, "rect": Rect2(at, Vector2(cell)), "name": cases[i]})
	view.queue_free()
	var rows := int(ceil(cases.size() / float(columns)))
	await _board(Vector2i(columns * (cell.x + 6) - 6, rows * (cell.y + 22)), items, title)
