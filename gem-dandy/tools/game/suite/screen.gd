extends Control
## Your own office: the room on one side, everything to buy for it on the other. The shop's office menu
## (manage/office.gd) puts it on top of itself; prices and rules are in data/suite.gd.
##
## Hooks for tests: button(key) / press(key). Keys: back, tab:<tab>, buy:<id>, use:<id>.

const Suite = preload("res://data/suite.gd")
const Business = preload("res://data/business.gd")
const Ledger = preload("res://data/ledger.gd")
const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Icons = preload("res://manage/icons.gd")
const Fx = preload("res://manage/fx.gd")
const Room = preload("res://suite/room.gd")

signal closed
signal changed                           # something was bought or put to use

const LIST_WIDTH := 370.0
const MINT := Color("#dcf5ee")

var tab := "chair"
var open_shop := false                   # customers are in: today's wages are kept back too
var save: Callable = Game.save_game

var room: Node3D                         # built the first time it is opened
var _view: TextureRect
var _world: SubViewport
var _split: BoxContainer
var _side: VBoxContainer
var _tabs: HBoxContainer
var _scroll: ScrollContainer
var _list: VBoxContainer
var _money: Label
var _rank: Label
var _fx: Control
var _buttons := {}
var _tall := false

func _ready() -> void:
	visible = false
	_build()
	resized.connect(_fit)

func open() -> void:
	if room == null:
		room = Room.new()
		_world.add_child(room)
	visible = true
	_world.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_scroll.scroll_vertical = 0
	_fit()
	refresh()
	room.dress(Game.suite)

func close() -> void:
	if not visible:
		return
	visible = false
	_world.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_fx.stop()
	closed.emit()

func is_open() -> bool:
	return visible

func button(key: String) -> Button:
	return _buttons.get(key)

func press(key: String) -> bool:
	var b: Button = button(key)
	if b == null or not is_instance_valid(b) or b.disabled or not b.is_visible_in_tree():
		return false
	b.pressed.emit()
	return true

func news() -> String:
	return _fx.news()

func _wages() -> int:
	return Ledger.back(Game.books) + Business.owed(Game.staff) + (Business.wages(Game.staff) if open_shop else 0)

func block(id: String) -> String:
	return Suite.block(Game.suite, id, Game.money, _wages())

func buy(id: String) -> bool:
	if block(id) != "" or not Game.spend(Suite.price(id)):
		return false
	Suite.add(Game.suite, id)
	var it := Suite.item(id)
	_done(id, "%s: splendid!" % it.name)
	Sfx.play("buy")
	Sfx.play("sparkle")
	_fx.burst(_view.global_position - global_position + _view.size * 0.5, 46)
	_fx.rise(Vector2(_money.global_position.x - global_position.x, _money.global_position.y - global_position.y + 30.0),
		"-" + Ui.money(Suite.price(id)), Color("#b82f36"))
	return true

func use(id: String) -> bool:
	if Suite.worn(Game.suite, Suite.item(id).get("slot", "")) == id or not Suite.put_on(Game.suite, id):
		return false
	_done(id, "%s it is." % Suite.item(id).name)
	Sfx.play("pop")
	return true

func _done(id: String, words: String) -> void:
	save.call()
	changed.emit()
	room.dress(Game.suite, id)
	refresh()
	_fx.say(words)

func show_tab(which: String) -> void:
	if not which in Suite.TABS:
		return
	tab = which
	_scroll.scroll_vertical = 0
	refresh()
	Sfx.play("page")

# ---------------------------------------------------------------- the frame

func _build() -> void:
	var back := ColorRect.new()
	back.color = Color("#3b2346")
	Ui.full(back, false)
	add_child(back)
	var margin := MarginContainer.new()
	Ui.full(margin, false)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 8)
	add_child(margin)
	var stack := Ui.vbox(8)
	margin.add_child(stack)

	var head := Ui.hbox(8)
	stack.add_child(head)
	var names := Ui.vbox(0)
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(names)
	var title := Style.label("Your office", 26, Style.CREAM)
	title.clip_text = true
	names.add_child(title)
	_rank = Style.label("", 15, Color("#ffe27a"))
	_rank.clip_text = true
	names.add_child(_rank)
	var till := PanelContainer.new()
	till.add_theme_stylebox_override("panel", Style.box(Color("#ffe27a"), 16, 3, Style.INK, 7))
	head.add_child(till)
	var takings := Ui.hbox(6)
	till.add_child(takings)
	takings.add_child(Icons.new("bill", Style.GREEN, 28))
	_money = Style.label("", 22, Style.INK)
	takings.add_child(_money)
	var done := Style.button("Back", Style.GREEN, 20, Color.WHITE)
	done.custom_minimum_size = Vector2(88, 46)
	done.pressed.connect(close)
	_buttons["back"] = done
	head.add_child(done)

	_split = BoxContainer.new()
	_split.add_theme_constant_override("separation", 8)
	_split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	stack.add_child(_split)

	_world = SubViewport.new()
	_world.own_world_3d = true
	_world.msaa_3d = Viewport.MSAA_2X
	_world.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(_world)
	_view = TextureRect.new()
	_view.texture = _world.get_texture()
	_view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_view.stretch_mode = TextureRect.STRETCH_SCALE
	_view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_view.resized.connect(_size_world)
	_split.add_child(_view)

	_side = Ui.vbox(6)
	_split.add_child(_side)
	_tabs = Ui.hbox(4)
	_side.add_child(_tabs)
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.scroll_deadzone = 14
	_side.add_child(_scroll)
	_list = Ui.vbox(8)
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.add_child(_list)

	_fx = Fx.new()
	Ui.full(_fx)
	add_child(_fx)
	Game.changed.connect(_header)

## Side by side on a broad screen, the room over the list on an upright one.
func _fit() -> void:
	if _split == null or size.x < 2.0:
		return
	var tall := size.y > size.x
	_tall = tall
	_split.vertical = tall
	_side.custom_minimum_size = Vector2(0, size.y * 0.47) if tall else Vector2(minf(LIST_WIDTH, size.x * 0.46), 0)
	_side.size_flags_horizontal = Control.SIZE_EXPAND_FILL if tall else Control.SIZE_FILL
	_size_world.call_deferred()

## Drawn at the screen's own sharpness, not at the interface's smaller size.
func _size_world() -> void:
	if room == null or _view.size.x < 2.0 or _view.size.y < 2.0:
		return
	var sharp := maxf(1.0, get_tree().root.content_scale_factor)
	_world.size = Vector2i((_view.size * sharp).ceil())
	room.fit(_view.size.x / _view.size.y)

func _process(_delta: float) -> void:
	if visible:
		_fx.news_area = Rect2(_view.global_position - global_position + Vector2(10, _view.size.y - 52.0),
			Vector2(_view.size.x - 20.0, 42.0))

func _unhandled_key_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		close()

# ---------------------------------------------------------------- the list

func _header() -> void:
	if not visible:
		return
	_money.text = Ui.money(Game.money)
	_rank.text = Suite.rank(Game.suite) if _tall else "%s, %s spent" % [Suite.rank(Game.suite), Ui.money(Suite.worth(Game.suite))]

func refresh() -> void:
	if not visible:
		return
	for key in _buttons.keys():
		if key != "back":
			_buttons.erase(key)
	_header()
	for box in [_tabs, _list]:
		for child in box.get_children():    # hidden, not removed: a button may be in the middle of its own press
			child.visible = false
			child.queue_free()
	for t in Suite.TABS:
		var on: bool = t == tab
		var b := Style.button(Suite.TAB_NAMES[t], Style.PINK if on else Style.PAPER, 15, Color.WHITE if on else Style.INK)
		b.custom_minimum_size = Vector2(40, 46)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.pressed.connect(show_tab.bind(t))
		_buttons["tab:" + t] = b
		_tabs.add_child(b)
	for it in Suite.items(tab):
		_card(it)

func _card(it: Dictionary) -> void:
	var owned := Suite.owned(Game.suite, it.id)
	var treasure: bool = it.slot == "treasure"
	var used: bool = owned and (treasure or Suite.worn(Game.suite, it.slot) == it.id)
	var panel := PanelContainer.new()
	var box := Style.box(MINT if used else Style.PAPER, 16, 3, Style.INK, 9)
	panel.add_theme_stylebox_override("panel", box)
	panel.mouse_filter = Control.MOUSE_FILTER_PASS
	_list.add_child(panel)
	var row := Ui.hbox(8)
	panel.add_child(row)
	var words := Ui.vbox(1)
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(words)
	words.add_child(Ui.text(it.name, 18, Style.INK))
	words.add_child(Ui.text(it.text, 14, Color("#6d5872")))
	var b: Button
	if not owned:
		var why := block(it.id)
		var label := "Buy %s" % Ui.money(it.price)
		if why != "" and why != "Not enough cash":
			words.add_child(Ui.text(why, 14, Color("#b82f36")))
		b = Style.button(label, Style.GOLD, 16)
		b.disabled = why != ""
		b.pressed.connect(buy.bind(it.id))
		_buttons["buy:" + it.id] = b
	elif used:
		b = Style.button("On show" if treasure else "In use", Style.PAPER, 16)
		b.disabled = true
		b.add_theme_stylebox_override("disabled", Style.box(Color("#bfead9"), 16, 3, Color(Style.INK, 0.35), 10))
		b.add_theme_color_override("font_disabled_color", Color("#1c6b35"))
	else:
		b = Style.button("Use", Style.TEAL, 16, Color.WHITE)
		b.pressed.connect(use.bind(it.id))
		_buttons["use:" + it.id] = b
	b.custom_minimum_size = Vector2(112, 46)
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	b.mouse_filter = Control.MOUSE_FILTER_PASS
	row.add_child(b)
