extends Control
## The two little scenes with Grandma: she lends the money to open the shop, and one day she is paid
## back. She is built from the same parts as the customers, in a corner of her own.
##
## Hooks for tests: play(which), next(), skip(), is_open(), line().

const Person = preload("res://shop/person.gd")
const Pose = preload("res://shop/pose.gd")
const Assets = preload("res://shop/assets.gd")
const Shell = preload("res://shop/room.gd")
const Ledger = preload("res://data/ledger.gd")
const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Fx = preload("res://manage/fx.gd")

signal finished(which: String)

const STEP := 1.0 / 60.0
const NAME := "Grandma Opal"
const LOOK := {
	"name": NAME, "skin": Color("#f0c4a4"), "hair": "hair_bun", "hair_color": Color("#e8e4ee"),
	"shirt": Color("#a77bd0"), "pants": Color("#5a4a78"), "hat": "", "glasses": "glasses_round",
	"stache": false, "extras": ["pearls", "skirt"],
}

var which := ""
var _lines: Array = []
var _at := 0
var _view: TextureRect
var _world: SubViewport
var _camera: Camera3D
var _gran: Node3D
var _envelope: Node3D
var _name: Label
var _words: Label
var _next: Button
var _fx: Control
var _behind := 0.0

func _ready() -> void:
	visible = false
	_build()
	resized.connect(_size_world)

static func lines(scene: String) -> Array:
	if scene == "repaid":
		return ["What's all this? The whole amount? Every penny?",
			"Thank you, sweetheart. I'm so happy you're doing well.",
			"I always knew you had an eye for it. Your grandfather would have bought the biggest ring in the place.",
			"Keep on shining. And save me a good chair when I come to visit."]
	return ["Look at you! A jewelry shop of your very own. I'm so proud.",
		"I bought the place, the fittings and your first stock, and left a little in the register. The first week's rent is paid.",
		"That's %s of my savings. I want at least %s back every week, and no interest: I'm your grandmother."
			% [Ui.money(Ledger.FAMILY), Ui.money(Ledger.FAMILY_WEEK)],
		"Now go and sell something shiny!"]

func play(scene: String) -> void:
	which = scene
	_lines = lines(scene)
	_at = 0
	_stage()
	visible = true
	_world.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_size_world.call_deferred()
	_say()
	if scene == "repaid":
		Sfx.play("kaching")
		_fx.burst.call_deferred(size * Vector2(0.5, 0.4), 70)
	else:
		Sfx.play("sparkle")

func is_open() -> bool:
	return visible

func line() -> String:
	return _lines[_at] if visible else ""

func next() -> void:
	if not visible:
		return
	if _at + 1 >= _lines.size():
		skip()
		return
	_at += 1
	_say()
	Sfx.play("click")

func skip() -> void:
	if not visible:
		return
	visible = false
	_world.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_fx.stop()
	finished.emit(which)

func _say() -> void:
	_words.text = _lines[_at]
	_next.text = "Next" if _at + 1 < _lines.size() else ("Aw, Grandma" if which == "repaid" else "Thanks, Grandma!")
	_gran.say(clampf(_lines[_at].length() * 0.035, 1.0, 3.5))
	if which == "repaid":
		_gran.do_emote("cheer" if _at == 0 else "happy")
		if _at == 1:
			_fx.burst(size * Vector2(0.5, 0.4), 40)
	else:
		_gran.do_emote("wave" if _at == 0 else ("happy" if _at == _lines.size() - 1 else "nod"))

# ---------------------------------------------------------------- the picture

func _build() -> void:
	var back := ColorRect.new()
	back.color = Color("#2d1b36")
	Ui.full(back, false)
	add_child(back)
	var margin := MarginContainer.new()
	Ui.full(margin, false)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 10)
	add_child(margin)
	var stack := Ui.vbox(10)
	margin.add_child(stack)

	_world = SubViewport.new()
	_world.own_world_3d = true
	_world.msaa_3d = Viewport.MSAA_2X
	_world.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(_world)
	_view = TextureRect.new()
	_view.texture = _world.get_texture()
	_view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_view.stretch_mode = TextureRect.STRETCH_SCALE
	_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_view.resized.connect(_size_world)
	stack.add_child(_view)

	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", Style.box(Style.CREAM, 20, 4, Style.INK, 14))
	card.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	stack.add_child(card)
	var box := Ui.vbox(6)
	box.custom_minimum_size = Vector2(300, 0)
	card.add_child(box)
	_name = Style.label(NAME, 16, Style.PLUM)
	box.add_child(_name)
	_words = Ui.text("", 20, Style.INK)
	_words.custom_minimum_size = Vector2(0, 84)
	box.add_child(_words)
	_next = Style.button("Next", Style.GREEN, 20, Color.WHITE)
	_next.custom_minimum_size = Vector2(180, 48)
	_next.size_flags_horizontal = Control.SIZE_SHRINK_END
	_next.pressed.connect(next)
	box.add_child(_next)
	_words.resized.connect(func(): box.custom_minimum_size.x = clampf(size.x - 60.0, 260.0, 560.0))

	_fx = Fx.new()
	Ui.full(_fx)
	add_child(_fx)

## Her front room, and her in it. Built the first time.
func _stage() -> void:
	if _gran != null:
		return
	var set_up := Node3D.new()
	_world.add_child(set_up)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#2d1b36")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#ffe9e2")
	env.ambient_light_energy = 0.6
	var world := WorldEnvironment.new()
	world.environment = env
	set_up.add_child(world)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-40, -24, 0)
	sun.light_color = Color("#fff0d6")
	sun.light_energy = 0.8
	set_up.add_child(sun)
	var wall := Assets.box(Vector3(6.0, 4.0, 0.06), Color.WHITE, Vector3(0, 2.0, -0.75))
	wall.material_override = Shell._patterned(Shell._pattern(Color("#f7d9d0"), Color("#eec4bd"), "damask"), 2.2)
	set_up.add_child(wall)
	set_up.add_child(Assets.box(Vector3(6.0, 0.06, 3.0), Color("#b9825a"), Vector3(0, -0.03, 0.6)))
	set_up.add_child(Assets.box(Vector3(6.0, 0.1, 0.04), Color("#c79a68"), Vector3(0, 0.05, -0.7), 0.0))
	for at in [Vector3(-0.72, 1.15, -0.7), Vector3(0.74, 1.3, -0.7)]:    # family photographs
		set_up.add_child(Assets.box(Vector3(0.34, 0.4, 0.03), Color("#eab552"), at, 0.007))
		set_up.add_child(Assets.box(Vector3(0.27, 0.33, 0.035), Color("#8fc7c0"), at, 0.0))
		set_up.add_child(Assets.ball(0.06, Color("#f0c4a4"), at + Vector3(0, 0.04, 0.02)))
		set_up.add_child(Assets.box(Vector3(0.16, 0.1, 0.02), Color("#7b4fa3"), at + Vector3(0, -0.09, 0.02), 0.0))
	# A side table with her teapot.
	set_up.add_child(Assets.cylinder(0.22, 0.22, 0.04, Color("#8a5236"), Vector3(0.78, 0.55, -0.3), 0.007))
	set_up.add_child(Assets.cylinder(0.03, 0.05, 0.53, Color("#8a5236"), Vector3(0.78, 0.27, -0.3), 0.005))
	var pot := Assets.ball(0.11, Color("#8fa8ff"), Vector3(0.76, 0.67, -0.3), 0.007)
	pot.scale.y = 0.85
	set_up.add_child(pot)
	set_up.add_child(Assets.ball(0.028, Color("#eab552"), Vector3(0.76, 0.775, -0.3)))
	var spout := Assets.cylinder(0.014, 0.025, 0.13, Color("#8fa8ff"), Vector3(0.64, 0.69, -0.3), 0.005)
	spout.rotation.z = 0.9
	set_up.add_child(spout)

	_gran = Person.new()
	set_up.add_child(_gran)
	_gran.setup(Pose.rig(), LOOK.duplicate(true), Vector3.ZERO, 0.0)

	_envelope = Node3D.new()
	_envelope.add_child(Assets.box(Vector3(0.2, 0.12, 0.025), Color("#fffaf0"), Vector3.ZERO, 0.006))
	_envelope.add_child(Assets.box(Vector3(0.08, 0.04, 0.03), Color("#8fc98a"), Vector3.ZERO, 0.0))
	set_up.add_child(_envelope)

	_camera = Camera3D.new()
	set_up.add_child(_camera)
	_camera.current = true

func _size_world() -> void:
	if not visible or _view.size.x < 2.0 or _view.size.y < 2.0:
		return
	var sharp := maxf(1.0, get_tree().root.content_scale_factor)
	_world.size = Vector2i((_view.size * sharp).ceil())
	var aspect := _view.size.x / _view.size.y
	var from := Vector3(0, 0.95, 2.3)
	var to := Vector3(0, 0.68, 0)
	_camera.look_at_from_position(from, to)
	var tall := maxf(0.78, 0.95 / aspect)
	_camera.fov = clampf(rad_to_deg(2.0 * atan(tall / from.distance_to(to))), 25.0, 90.0)

func _process(delta: float) -> void:
	if not visible or _gran == null:
		return
	_envelope.visible = which == "loan" and _at < _lines.size() - 1
	_behind = minf(_behind + delta, 0.2)
	while _behind >= STEP:
		_gran.reach = [null, Vector3(-0.2, 0.66, 0.3) if _envelope.visible else null]
		_gran.tick(STEP)
		_behind -= STEP
	_gran.frame(delta, _behind / STEP)
	if _envelope.visible:
		_envelope.position = _gran.hand(1) + Vector3(0, 0.02, 0.05)

func _unhandled_key_input(event: InputEvent) -> void:
	if not visible:
		return
	get_viewport().set_input_as_handled()
	if event.is_action_pressed("ui_cancel"):
		skip()
	elif event.is_action_pressed("ui_accept"):
		next()
