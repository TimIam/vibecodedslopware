extends Control
## The loupe view: a big translucent cartoon gem to turn about. See CONTRACT.md.

signal closed
signal verdict_requested
signal handbook_requested
signal tool_used(tool: String)
signal turned
signal seen(feature: String)

const Touch = preload("res://ui/touch.gd")
const Gems = preload("res://data/gems.gd")
const Style = preload("res://ui/style.gd")
const Stage = preload("res://inspect/gem_stage.gd")
const Overlay = preload("res://inspect/gem_overlay.gd")
const Features = preload("res://inspect/gem_features.gd")
const SH_ROUND = preload("res://inspect/shaders/round_rect.gdshader")
## Between them these features (and the gem and backdrop round them) use every shader of the loupe.
const WARM := ["clear_crystal", "growth_plane", "facet_doubling", "ink_spots", "join_bubbles"]

var stone: Dictionary = {}
var allowed: Array = []      # tools offered for this stone
var side_on := false
var dish_on := false

var _view: Control
var _picture: TextureRect
var _viewport: SubViewport
var _stage: Node3D
var _overlay: Control
var _title: Label
var _tip: Label
var _buttons := {}
var _bar: HFlowContainer
var _target := Basis(Vector3.RIGHT, Features.TILT)
var _dragging := false
var _press := Vector2.ZERO
var _moved := 0.0
var _turn_told := false
var _turned_once := false
var _touches := {}
var _pinch := 0.0
var _pinched := false

func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	var shade := ColorRect.new()
	shade.color = Color(0.13, 0.08, 0.18, 0.93)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(shade)
	var margin := MarginContainer.new()
	margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 10)
	add_child(margin)
	var column := VBoxContainer.new()
	column.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_theme_constant_override("separation", 10)
	margin.add_child(column)

	var head := HBoxContainer.new()
	head.mouse_filter = Control.MOUSE_FILTER_IGNORE
	head.add_theme_constant_override("separation", 10)
	column.add_child(head)
	var plate := Style.panel(Style.CREAM, 16, 8)
	plate.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(plate)
	_title = Style.label("", 20)
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.clip_text = true
	plate.add_child(_title)
	var shut := Style.button("Close", Style.CREAM, 18)
	shut.pressed.connect(func():
		Sfx.play("click")
		close())
	head.add_child(shut)

	_view = Control.new()
	_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_view.custom_minimum_size = Vector2(120, 120)
	_view.mouse_filter = Control.MOUSE_FILTER_STOP
	_view.clip_contents = true
	_view.gui_input.connect(_on_view_input)
	_view.resized.connect(_fit_view)
	column.add_child(_view)
	_viewport = SubViewport.new()
	_viewport.own_world_3d = true
	_viewport.msaa_3d = Viewport.MSAA_4X
	_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_view.add_child(_viewport)
	_stage = Stage.new()
	_viewport.add_child(_stage)
	_picture = TextureRect.new()
	_picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_picture.texture = _viewport.get_texture()
	var rounded := ShaderMaterial.new()
	rounded.shader = SH_ROUND
	_picture.material = rounded
	_picture.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_view.add_child(_picture)
	_overlay = Overlay.new()
	_overlay.stage = _stage
	_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_view.add_child(_overlay)
	_tip = Style.label("", 15, Style.CREAM, true)
	_tip.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tip.add_theme_color_override("font_outline_color", Style.INK)
	_tip.add_theme_constant_override("outline_size", 6)
	_tip.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE, Control.PRESET_MODE_MINSIZE, 10)
	_view.add_child(_tip)

	_bar = HFlowContainer.new()
	_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bar.alignment = FlowContainer.ALIGNMENT_CENTER
	_bar.add_theme_constant_override("h_separation", 10)
	_bar.add_theme_constant_override("v_separation", 8)
	column.add_child(_bar)
	for tool in Gems.TOOLS:
		var b := Style.button(Gems.TOOLS[tool].name, Style.CREAM, 18)
		b.tooltip_text = Gems.TOOLS[tool].hint
		b.pressed.connect(use_tool.bind(tool))
		_bar.add_child(b)
		_buttons[tool] = b
	var book := Style.button("Handbook", Style.PAPER, 18)
	book.pressed.connect(func():
		Sfx.play("click")
		handbook_requested.emit())
	_bar.add_child(book)
	_buttons["handbook"] = book
	var call_it := Style.button("Make the call", Style.PINK, 19, Color.WHITE)
	call_it.pressed.connect(func():
		Sfx.play("click")
		verdict_requested.emit())
	_bar.add_child(call_it)
	_buttons["verdict"] = call_it
	resized.connect(_fit_view)
	_warm_up()

## A shader is compiled the first time it is drawn, which in a browser held the first loupe and the first
## handbook pictures up for over a second. So draw each one out of sight behind the title, a stone a frame.
func _warm_up() -> void:
	var view := SubViewport.new()
	view.size = Vector2i(96, 96)
	view.own_world_3d = true
	view.msaa_3d = Viewport.MSAA_4X
	view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(view)
	var stage := Stage.new()
	view.add_child(stage)
	var frame := ColorRect.new()    # the loupe window's rounded frame
	var rounded := ShaderMaterial.new()
	rounded.shader = SH_ROUND
	frame.material = rounded
	frame.size = Vector2(8, 8)
	view.add_child(frame)
	for i in 3:    # let the title come up first
		await get_tree().process_frame
	stage.set_view_size(Vector2(view.size))
	for key in WARM:
		var species: String = Gems.FEATURES[key].species[0]
		stage.set_stone({"case": "", "species": species, "truth": "", "answer": "", "features": [key], "tester": "",
			"carats": 1.0, "seed": 4242, "color": Gems.SPECIES[species].color, "cut": Gems.SPECIES[species].cut})
		view.render_target_update_mode = SubViewport.UPDATE_ONCE
		await get_tree().process_frame
		await get_tree().process_frame
	view.queue_free()

## Puts a stone under the loupe. tools: the ones allowed today (empty = all that suit it).
func open(new_stone: Dictionary, tools: Array = []) -> void:
	stone = new_stone
	allowed = []
	for tool in Gems.TOOLS:
		if stone.species in Gems.TOOLS[tool].species and (tools.is_empty() or tool in tools):
			allowed.append(tool)
	side_on = false
	dish_on = false
	_target = Basis(Vector3.RIGHT, Features.TILT)
	_stage.pan = Vector2.ZERO
	_stage.zoom = 1.0
	_stage.side = false
	_stage.dish = false
	_stage.basis_now = _target
	_stage.set_stone(stone)
	_overlay.mark = {}
	_overlay.tester = ""
	_dragging = false
	_turn_told = false
	_turned_once = false
	_touches.clear()
	var what: String = Gems.SPECIES[stone.species].one
	if stone.species == "sapphire" and stone.color == Gems.GOLD:
		what = "yellow sapphire"
	_title.text = "%s, %.1f carats" % [what.left(1).to_upper() + what.substr(1), stone.carats]
	_tip.text = "Drag to turn. Tap anything odd to ring it."
	_tip.modulate.a = 1.0
	for tool in Gems.TOOLS:
		_buttons[tool].visible = tool in allowed
	_paint_tools()
	visible = true
	_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_fit_view()

func close() -> void:
	if not visible:
		return
	visible = false
	_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	closed.emit()

func is_open() -> bool:
	return visible

## Where on the screen the stone can reach however it is turned, so that a hint can keep off it.
func stone_area() -> Rect2:
	var centre: Vector2 = _view.get_global_transform() * (_view.size * 0.5)
	var reach: float = _stage.unit_pixels() * 1.1
	return Rect2(centre - Vector2(reach, reach), Vector2(reach, reach) * 2.0)

## True while that tool is switched on (side light or liquid dish).
func tool_on(tool: String) -> bool:
	return (tool == "side" and side_on) or (tool == "immersion" and dish_on)

## The same as pressing its button. The side light and the dish toggle.
func use_tool(tool: String) -> void:
	if not visible or not tool in allowed:
		return
	match tool:
		"side":
			side_on = not side_on
			if side_on and dish_on:
				dish_on = false
				_target = Basis(Vector3.RIGHT, Features.TILT)
		"immersion":
			dish_on = not dish_on
			if dish_on:
				side_on = false
			# A jeweller looks into the dish from the side, to see where the colour lies.
			_target = Basis(Vector3.RIGHT, Stage.SIDE_ON if dish_on else Features.TILT)
		"tester":
			_overlay.start_tester(stone.tester)
	_stage.set_modes(side_on, dish_on)
	_paint_tools()
	Sfx.play("tick" if tool == "tester" else "click")
	tool_used.emit(tool)

## Turns the stone so the feature faces the player, rings it and counts it as seen.
func look_at_feature(feature: String) -> void:
	if not visible or not _stage.features.has(feature):
		return
	var view := Features.view_of(feature)
	if view == "side" and not side_on:
		use_tool("side")
	elif view == "immersion" and not dish_on:
		use_tool("immersion")
	var tilt := Features.TILT
	if view == "immersion":
		tilt = Stage.SIDE_ON if feature == "colour_sheet" else 0.55
	_target = Basis(Vector3.RIGHT, tilt)
	_stage.set_zoom(1.0)
	_overlay.mark = {"feature": feature, "anchor": _stage.focus_anchor(feature, _target)}
	seen.emit(feature)

## Where the feature is on the screen (logical pixels), once the stone has finished turning.
func feature_screen_position(feature: String) -> Vector2:
	if not _stage.features.has(feature):
		return get_global_rect().get_center()
	var f: Dictionary = _stage.features[feature]
	var a: Vector3 = f.anchors[_stage.focus_anchor(feature, _target)][0]
	return _view.get_global_transform() * _stage.project(a, _target)

func _paint_tools() -> void:
	for tool in Gems.TOOLS:
		var on := tool_on(tool)
		var fill: Color = Style.GOLD if on else Style.CREAM
		var b: Button = _buttons[tool]
		b.add_theme_stylebox_override("normal", Style.box(fill, 16, 3, Style.INK, 10))
		b.add_theme_stylebox_override("hover", Style.box(fill.lightened(0.18), 16, 3, Style.INK, 10))
		b.add_theme_stylebox_override("pressed", Style.box(fill.darkened(0.14), 16, 3, Style.INK, 10))
		b.add_theme_stylebox_override("hover_pressed", Style.box(fill.darkened(0.14), 16, 3, Style.INK, 10))

func _fit_view() -> void:
	if _viewport == null or _view.size.x < 4.0 or _view.size.y < 4.0:
		return
	var sharp := 1.0
	if is_inside_tree():
		sharp = clampf(get_tree().root.content_scale_factor, 1.0, 2.0)
	_viewport.size = Vector2i(_view.size * sharp)
	_stage.pixel_scale = sharp
	_stage.set_view_size(_view.size)
	_stage.set_modes(side_on, dish_on)
	_picture.material.set_shader_parameter("rect", _view.size)

func _process(delta: float) -> void:
	if not visible:
		return
	if not _stage.basis_now.is_equal_approx(_target):
		var from: Quaternion = _stage.basis_now.get_rotation_quaternion()
		var to := _target.get_rotation_quaternion()
		if from.angle_to(to) < 0.01:
			_stage.set_basis_now(_target)
		else:
			_stage.set_basis_now(Basis(from.slerp(to, 1.0 - exp(-delta * 11.0))))
	if _turned_once:
		_tip.modulate.a = maxf(0.0, _tip.modulate.a - delta * 1.5)

# ------------------------------------------------------------------ pointer

func _turn(by: Vector2) -> void:
	var k := PI / maxf(200.0, minf(_view.size.x, _view.size.y))
	var b: Basis = Basis(Vector3.UP, by.x * k) * Basis(Vector3.RIGHT, by.y * k) * _stage.basis_now
	_target = b.orthonormalized()
	_stage.set_basis_now(_target)

func _zoom_by(f: float) -> void:
	_stage.set_zoom(clampf(_stage.zoom * f, 0.75, 2.6))

func _tap(at: Vector2) -> void:
	var hit: Dictionary = _stage.pick(at)
	_overlay.mark = hit
	if not hit.is_empty():
		Sfx.play("pop")
		seen.emit(hit.feature)

## How far a press may wander and still be a tap on the stone.
func _slop() -> float:
	return 20.0 if Touch.on() else 10.0

func _on_view_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			_touches[event.index] = event.position
			if _touches.size() == 2:
				var p: Array = _touches.values()
				_pinch = p[0].distance_to(p[1])
				_pinched = true
		else:
			_touches.erase(event.index)
	elif event is InputEventScreenDrag:
		_touches[event.index] = event.position
		if _touches.size() == 2:
			var p: Array = _touches.values()
			var d: float = p[0].distance_to(p[1])
			if _pinch > 10.0 and d > 10.0:
				_zoom_by(d / _pinch)
			_pinch = d
	elif event is InputEventMagnifyGesture:
		_zoom_by(event.factor)
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			_zoom_by(1.1)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			_zoom_by(1.0 / 1.1)
		elif event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed:
				_dragging = true
				_press = event.position
				_moved = 0.0
				_pinched = _touches.size() > 1
			else:
				if _dragging and _moved < _slop() and not _pinched:
					_tap(event.position)
				_dragging = false
				# Each new drag counts as turning again.
				_turn_told = false
	elif event is InputEventMouseMotion and _dragging and _touches.size() < 2 and not _pinched:
		if not event.button_mask & MOUSE_BUTTON_MASK_LEFT:
			_dragging = false
			return
		_moved += event.relative.length()
		if _moved >= _slop():
			_turn(event.relative)
			if not _turn_told:
				_turn_told = true
				_turned_once = true
				turned.emit()
