extends Control
## The top bar: day, money, stars, handbook and sound. At most 70 px tall.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Stars = preload("res://flow/stars.gd")
const Touch = preload("res://ui/touch.gd")

signal book_pressed
signal sound_pressed

var panel: PanelContainer
var book: Button
var sound: Button
var _day: Label
var _money: Label
var _clock: Label          # the shop's time, on days with staff (breaks.gd)
var _stars: Control

func _init() -> void:
	name = "Hud"
	visible = false
	Ui.full(self)
	panel = Style.panel(Style.WOOD, 16, 6)
	panel.set_anchors_preset(Control.PRESET_TOP_WIDE)
	panel.offset_left = 6
	panel.offset_right = -6
	panel.offset_top = 6
	panel.offset_bottom = 6
	add_child(panel)
	var row := Ui.hbox(6 if Touch.on() else 8)
	panel.add_child(row)
	var info := Ui.vbox(-2)
	info.custom_minimum_size.x = 82
	info.alignment = BoxContainer.ALIGNMENT_CENTER
	_day = Style.label("Day 1, Lv 1", 14, Color("#c9a45a"))
	_money = Style.label("0g", 20, Color("#ffe9b4"))
	info.add_child(_day)
	var takings := Ui.hbox(6)
	takings.add_child(_money)
	_clock = Style.label("", 14, Color("#c9a45a"))
	_clock.size_flags_vertical = Control.SIZE_SHRINK_END
	_clock.visible = false
	takings.add_child(_clock)
	info.add_child(takings)
	row.add_child(info)
	_stars = Stars.new(18.0 if Touch.on() else 22.0)    # room for the full screen button
	_stars.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(_stars)
	book = Style.button("Handbook", Style.TEAL, 17, Color.WHITE)
	book.pressed.connect(func(): book_pressed.emit())
	row.add_child(book)
	sound = Style.button("", Style.PAPER, 17)
	sound.draw.connect(_draw_speaker)
	sound.pressed.connect(func(): sound_pressed.emit())
	row.add_child(sound)
	if Touch.on():
		var slot := Control.new()    # the page draws its full screen button here
		slot.custom_minimum_size = Vector2(46, 46)
		slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
		slot.add_to_group("fullscreen_slot")
		row.add_child(slot)

func set_time(text: String) -> void:
	_clock.visible = text != ""
	_clock.text = text

func refresh() -> void:
	_day.text = "Day %d, Lv %d" % [Game.day, Game.level]
	_money.text = Ui.money(Game.money)
	_stars.value = Game.stars()
	sound.queue_redraw()

func _draw_speaker() -> void:
	var c := sound.size * 0.5
	sound.draw_colored_polygon(PackedVector2Array([c + Vector2(-12, -5), c + Vector2(-6, -5), c + Vector2(1, -11),
		c + Vector2(1, 11), c + Vector2(-6, 5), c + Vector2(-12, 5)]), Style.INK)
	if Game.sound:
		sound.draw_arc(c + Vector2(2, 0), 6.0, -0.9, 0.9, 10, Style.INK, 2.5, true)
		sound.draw_arc(c + Vector2(2, 0), 11.0, -0.9, 0.9, 12, Style.INK, 2.5, true)
	else:
		sound.draw_line(c + Vector2(5, -5), c + Vector2(13, 5), Style.RED, 3.0, true)
		sound.draw_line(c + Vector2(13, -5), c + Vector2(5, 5), Style.RED, 3.0, true)
