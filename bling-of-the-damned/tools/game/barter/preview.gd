extends SceneTree
## The haggling card over the running shop, for pictures (the same window rules as tests/shot.gd):
##   SHOT_SCRIPT=res://barter/preview.gd node bling-of-the-damned/tools/godot.mjs shot 1280x720 <out folder> "open:Grunna;wait:40;shot:a"
## Steps, separated by ";":
##   open:<name>[:<till>[:<lab fee>]]   offer:<part of the resale>   send   theirs   finish
##   wait:<frames>   shot:<name>

var _steps: Array = []
var _out := ""
var _main: Node
var _card: Control
var _wait := 40
var _shoot := ""

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	_out = args[0]
	_steps = Array(args[1].split(";", false))
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS, true)
	DirAccess.make_dir_recursive_absolute(_out)

## A seller at the counter, the stone called: where the card will come up.
func _start() -> void:
	var game := root.get_node("Game")
	game.save_enabled = false
	game.reset()
	_main = load("res://main.tscn").instantiate()
	root.add_child(_main)

func _seller() -> void:
	var flow: Node = _main.flow
	flow.fast = true
	flow.dev_command("day:8")
	flow.dev_command("customer:sell:r_silk")
	for i in 4:
		if flow.stage != "haggle" and flow.stage != "offer":
			flow.skip()
	flow.dialog.visible = false
	_card = flow.barter    # the game's own card, opened again below on these steps' terms
	_card.close()

func _process(_delta: float) -> bool:
	if _main == null:
		_start()
		return false
	if _shoot != "":
		var image := root.get_texture().get_image()
		image.save_png(_out.path_join(_shoot + ".png"))
		print("saved ", _out.path_join(_shoot + ".png"), " ", image.get_size())
		_shoot = ""
		return false
	if _wait > 0:
		_wait -= 1
		return false
	if _card == null:
		_seller()
		_wait = 60
		return false
	if _steps.is_empty():
		return true
	var p: PackedStringArray = _steps.pop_front().strip_edges().split(":")
	match p[0]:
		"wait":
			_wait = int(p[1])
		"shot":
			_shoot = p[1]
		"open":
			var rng := RandomNumberGenerator.new()
			rng.seed = 11
			var resale := 4500 * 100
			_card.open({"resale": resale, "true_value": resale, "name": p[1], "rng": rng,
				"stone": "Wild garnet, never kindled  -  0.9 carats", "till": int(p[2]) * 100 if p.size() > 2 else 9000 * 100,
				"lab_fee": int(p[3]) * 100 if p.size() > 3 else 0})
			_wait = 10
		"offer":
			_card.set_offer(int(_card.haggle.resale * float(p[1])))
		"send":
			_card.send()
			_wait = 10
		"theirs":
			_card.take_theirs()
			_wait = 10
		"finish":
			_card.finish()
			_wait = 10
	return false
