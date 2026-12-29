extends SceneTree
## Pictures of the game, from a window placed off the screen:
##   node bling-of-the-damned/tools/godot.mjs shot 1280x720 <out folder> "new;wait:90;shot:counter;view:door;wait:30;shot:door"
## Steps, separated by ";":
##   wait:<frames>   shot:<name>   resize:<W>x<H>   book (open the handbook)   unbook
##   anything else goes to flow.dev_command (see flow/flow.gd)

var _steps: Array = []
var _out := ""
var _main: Node
var _wait := 30
var _shoot := ""

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	_out = args[0]
	_steps = Array(args[1].split(";", false))
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS, true)
	DirAccess.make_dir_recursive_absolute(_out)

func _process(_delta: float) -> bool:
	if _main == null:
		var game := root.get_node_or_null("Game")
		if game:
			game.save_enabled = false
			game.reset()
		_main = load("res://main.tscn").instantiate()
		root.add_child(_main)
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
	if _steps.is_empty():
		return true
	var step: String = _steps.pop_front().strip_edges()
	if step.begins_with("wait:"):
		_wait = int(step.substr(5))
	elif step.begins_with("shot:"):
		_shoot = step.substr(5)
		_wait = 0
	elif step.begins_with("resize:"):
		var size := step.substr(7).split("x")
		DisplayServer.window_set_size(Vector2i(int(size[0]), int(size[1])))
		_wait = 10
	elif step == "book":
		_main.handbook.open()
		_wait = 5
	elif step == "unbook":
		_main.handbook.close()
		_wait = 5
	elif step.begins_with("entry:"):
		_main.handbook.scroll_to(step.substr(6))    # a handbook feature, its two pictures at the top
		_wait = 60
	elif step.begins_with("eval:"):
		var e := Expression.new()    # poke at the running game: eval:flow.open_verdict()
		if e.parse(step.substr(5)) == OK:
			print(step, " -> ", e.execute([], _main))
		else:
			print(step, " -> ", e.get_error_text())
		_wait = 5
	elif step.begins_with("scroll:"):
		_main.handbook.set_scroll_position(int(step.substr(7)))
		_wait = 40
	else:
		print(step, " -> ", _main.flow.dev_command(step))
		_wait = 2
	return false
