extends Control
## The toy card terminal. The cashier types the sale total on it and presses Enter, then the customer
## taps or inserts the card, it beeps "approved" and prints a receipt.
##   var reader = preload("res://cardreader/card_reader.gd").new()
##   parent.add_child(reader)          # fills its parent; hidden until open()
##   reader.open(24500)                # approved() comes after the receipt, with the reader already closed
## For a whole price the dollars are typed: 75g is 7, 5. For one with cents the digits are typed as they stand
## and the point puts itself in: 24.75g is 2, 4, 7, 5. So it is always the numbers on the screen, in order. A
## point typed on a keyboard is simply ignored.
## Keys are never removed or rebuilt: after a tap the finger's own release still goes to the pressed one.

const Touch = preload("res://ui/touch.gd")
const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Cents = preload("res://data/cents.gd")

signal approved
signal wrong(entered: int)
signal placed                       # it has been laid out again: see device_rect()

const BASE := Vector2(340, 556)     # the terminal in its own units; _layout scales it to the screen
const TOP_BAND := 80.0              # the game's top bar stays clear and usable
const MAX_DIGITS := 6               # of a whole price
const LCD := Color("#d9f7d6")
const LCD_BAD := Color("#ffd0d4")
const LCD_GOOD := Color("#8ff09a")
const BODY := Color("#2f7d4f")
## Seconds each part of the show takes, after the right total.
const TIMES := {"card": 1.15, "approved": 0.7, "receipt": 1.6}
const BEEP_AT := 0.75               # into "card": the card has reached the reader

var next_way := ""                  # "tap" or "insert" to choose how the card is offered; "" picks one
var keys := {}                      # "0".."9", "clear", "back", "enter" -> Button

var _state := ""                    # "", type, card, approved, receipt
var _amount := 0
var _typed := ""
var _way := "tap"
var _t := 0.0                       # time in this state
var _rise := 0.0                    # the slide up on opening, 0..1
var _shake := 0.0
var _blink := 0.0
var _beeped := false
var _prints := 0
var _home := Vector2.ZERO
var _k := 1.0

var _shade: ColorRect
var _rig: Control
var _body: Control
var _total: Label
var _digits: Label
var _message: Label
var _card_clip: Control
var _card: Control
var _paper_clip: Control
var _paper: Control
var _screen_box: StyleBoxFlat

func _init() -> void:
	name = "CardReader"
	visible = false
	Ui.full(self)
	_shade = ColorRect.new()
	_shade.color = Color(Style.INK, 0.08)
	_shade.mouse_filter = Control.MOUSE_FILTER_STOP     # nothing under the reader can be pressed
	add_child(_shade)
	_rig = Control.new()
	_rig.size = BASE
	_rig.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_rig)
	_body = _part(_rig, Rect2(Vector2.ZERO, BASE), _draw_body)
	_body.mouse_filter = Control.MOUSE_FILTER_STOP
	_build_screen()
	_build_keys()
	# The card goes in at the bottom edge and the receipt comes out of the top: each shows only past its slot.
	_card_clip = _part(_rig, Rect2(0, BASE.y - 6, BASE.x, 240), Callable())
	_card_clip.clip_contents = true
	_card = _part(_rig, Rect2(0, 0, 104, 150), _draw_card)
	_paper_clip = _part(_rig, Rect2(80, -190, 180, 202), Callable())
	_paper_clip.clip_contents = true
	_paper = _part(_paper_clip, Rect2(6, 202, 168, 186), _draw_paper)
	resized.connect(_layout)

func _ready() -> void:
	_layout()

# ---------------------------------------------------------------- what the till calls

func open(amount: int) -> void:
	_amount = amount
	_typed = ""
	_state = "type"
	_t = 0.0
	_rise = 0.0
	_shake = 0.0
	_beeped = false
	_prints = 0
	visible = true
	_card.visible = false
	_paper.visible = false
	_paper.position.y = _paper_clip.size.y
	_total.text = "TOTAL  " + Ui.money(amount)
	_message.text = "Type the total, then ENTER"
	_screen_colour(LCD)
	_show_typed()
	_body.queue_redraw()
	_layout()
	Sfx.play("pop")

func close() -> void:
	_state = ""
	_typed = ""
	visible = false

func is_open() -> bool:
	return _state != ""

## "", "type", "card", "approved" or "receipt".
func state() -> String:
	return _state

## What has been typed, in cents.
func entered() -> int:
	var whole := _digits_of(_amount).length() - (2 if _has_cents() else 0)
	if not _has_cents() or _typed.length() <= whole:
		return int(_typed) * Cents.DOLLAR
	return int(_typed.left(whole)) * Cents.DOLLAR + int(_typed.substr(whole).rpad(2, "0"))

func _has_cents() -> bool:
	return _amount % Cents.DOLLAR != 0

## The keys an amount is typed with.
func _digits_of(amount: int) -> String:
	@warning_ignore("integer_division")
	return str(amount) if amount % Cents.DOLLAR != 0 else str(amount / Cents.DOLLAR)

## Where the terminal stands once it has slid up, in this control's own space.
func device_rect() -> Rect2:
	return Rect2(_home, BASE * _k)

## The key to press next, for the tutorial's ring; null once the total is in.
func next_key() -> Button:
	if _state != "type":
		return null
	var want := _digits_of(_amount)
	if _typed == want:
		return keys["enter"]
	return keys[want[_typed.length()]] if want.begins_with(_typed) else keys["clear"]

## "0".."9", "back", "clear" or "enter". Only while the total is being typed, so a second Enter does nothing.
func press(key: String) -> void:
	if _state != "type":
		return
	if key == "enter":
		_enter()
		return
	if key == "clear":
		_typed = ""
		Sfx.play("page")
	elif key == "back":
		_typed = _typed.left(-1)
		Sfx.play("click")
	elif key.length() == 1 and key >= "0" and key <= "9":
		if _typed.length() >= (_digits_of(_amount).length() if _has_cents() else MAX_DIGITS) or (_typed == "" and key == "0"):
			return
		_typed += key
		Sfx.play("tick")
	else:
		return
	_message.text = "Then press ENTER" if _typed != "" else "Type the total, then ENTER"
	_screen_colour(LCD)
	_show_typed()

## One correct press, for tests and skipping. During the card and receipt it jumps to the end.
func auto_step() -> void:
	if _state == "type":
		var want := _digits_of(_amount)
		if _typed == want:
			press("enter")
		elif want.begins_with(_typed):
			press(want[_typed.length()])
		else:
			press("clear")
	elif _state != "":
		_finish()

# ---------------------------------------------------------------- inside

func _enter() -> void:
	# Nothing typed: an extra Enter, perhaps straight after a wrong amount. It is not a second mistake.
	if _typed == "":
		return
	var value := entered()
	if value == _amount:
		_state = "card"
		_t = 0.0
		_way = next_way if next_way != "" else ["tap", "insert"][randi() % 2]
		_message.text = "Tap your card" if _way == "tap" else "Insert your card"
		_write(Ui.money(_amount))
		_screen_colour(LCD)
		_card.queue_redraw()
		_place_card()
		Sfx.play("click")
		return
	_typed = ""
	_shake = 0.45
	_message.text = "Not %s. Try again!" % Ui.money(value)
	_screen_colour(LCD_BAD)
	_show_typed()
	Sfx.play("bad")
	wrong.emit(value)

func _finish() -> void:
	close()
	approved.emit()

func _show_typed() -> void:
	_blink = 0.0
	_write(_so_far() + "_")

## What is typed as the screen shows it: "24.7g" on the way to 24.75g.
func _so_far() -> String:
	if _typed == "":
		return "0g"
	if not _has_cents():
		return Ui.money(entered())
	var whole := _digits_of(_amount).length() - 2
	var dollars := Ui.money(int(_typed.left(whole)) * Cents.DOLLAR)
	return dollars if _typed.length() < whole else dollars.trim_suffix("g") + "." + _typed.substr(whole) + ("g" if _typed.length() == whole + 2 else "")

## The big figures, smaller when there are many of them.
func _write(words: String) -> void:
	_digits.text = words
	var font := _digits.get_theme_font("font")
	var px := 52
	while px > 28 and font.get_string_size(words, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x > _digits.size.x - 4.0:
		px -= 2
	_digits.add_theme_font_size_override("font_size", px)

func _screen_colour(c: Color) -> void:
	_screen_box.bg_color = c

func _process(delta: float) -> void:
	if _state == "":
		return
	_t += delta
	_rise = minf(1.0, _rise + delta / 0.3)
	_shake = maxf(0.0, _shake - delta)
	match _state:
		"type":
			_blink += delta
			_digits.text = _digits.text.left(-1) + ("_" if fmod(_blink, 1.0) < 0.6 else " ")
		"card":
			if _t >= BEEP_AT and not _beeped:
				_beeped = true
				Sfx.play("scan")
			if _t >= TIMES.card:
				_state = "approved"
				_t = 0.0
				_message.text = "APPROVED"
				_screen_colour(LCD_GOOD)
				_body.queue_redraw()
				Sfx.play("good")
		"approved":
			if _t >= TIMES.approved:
				_state = "receipt"
				_t = 0.0
				_message.text = "Take your receipt"
				_paper.visible = true
		"receipt":
			# The paper comes out in little jerks, ticking.
			var steps := mini(8, int(_t / 0.11) + 1)
			if steps > _prints:
				_prints = steps
				Sfx.play("tick" if steps < 8 else "page")
			_paper.position.y = lerpf(_paper_clip.size.y, 10.0, _prints / 8.0)
			if _t >= TIMES.receipt:
				_finish()
				return
	_place_card()
	_place_rig()

func _layout() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	_shade.position = Vector2(0, TOP_BAND)
	_shade.size = Vector2(size.x, maxf(0.0, size.y - TOP_BAND))
	var tall := size.y > size.x
	# On an upright phone it takes the lower part, under the till's display; on a wide screen it stands to the right.
	var high := size.y * 0.62 if tall else size.y - TOP_BAND - 14.0
	_k = minf(minf(high / BASE.y, (size.x - 12.0) / BASE.x), 1.08)
	var wide := BASE.x * _k
	var x := (size.x - wide) * 0.5
	if not tall:
		x = size.x - wide - 16.0
	_home = Vector2(x, size.y - 10.0 - BASE.y * _k)
	_place_rig()
	placed.emit()

func _place_rig() -> void:
	var k := _k
	var down := (1.0 - ease(_rise, 0.35)) * (size.y - _home.y)
	# Leans back to make room under it for a card going in.
	if _way == "insert" and (_state == "card" or _state == "approved"):
		k *= 1.0 - 0.15 * (smoothstep(0.0, 0.3, _t) if _state == "card" else 1.0)
	# Sinks if need be, so the whole receipt is on the screen.
	if _state == "receipt":
		down += maxf(0.0, TOP_BAND + 186.0 * _k - _home.y) * smoothstep(0.0, 0.3, _t)
	var shake := sin(_shake * 60.0) * 14.0 * _shake / 0.45
	_rig.scale = Vector2(k, k)
	_rig.position = _home + Vector2(BASE.x * (_k - k) * 0.5 + shake, down)

func _place_card() -> void:
	_card.visible = _state == "card" or _state == "approved"
	if not _card.visible:
		return
	var a := ease(clampf(_t / BEEP_AT, 0.0, 1.0), 0.4) if _state == "card" else 1.0
	var parent: Control = _card_clip if _way == "insert" else _rig
	if _card.get_parent() != parent:
		_card.reparent(parent, false)
	if _way == "insert":
		_card.rotation = 0.0
		_card.position = Vector2((BASE.x - _card.size.x) * 0.5, lerpf(170.0, -66.0, a))
	else:
		var away := smoothstep(0.2, TIMES.approved, _t) if _state == "approved" else 0.0
		_card.rotation = lerpf(0.5, -0.22, a) + away * 0.5
		_card.position = Vector2(330, 420).lerp(Vector2(150, 50), a).lerp(Vector2(380, 330), away)
	_card.queue_redraw()

func _input(event: InputEvent) -> void:
	if not is_open() or not is_visible_in_tree() or not (event is InputEventKey) or not event.pressed:
		return
	if event.ctrl_pressed or event.alt_pressed or event.meta_pressed:
		return
	var key := ""
	var code: int = event.keycode
	if code >= KEY_0 and code <= KEY_9:
		key = str(code - KEY_0)
	elif code >= KEY_KP_0 and code <= KEY_KP_9:
		key = str(code - KEY_KP_0)
	elif code == KEY_ENTER or code == KEY_KP_ENTER:
		key = "enter"
	elif code == KEY_BACKSPACE:
		key = "back"
	elif code == KEY_DELETE:
		key = "clear"
	elif event.unicode >= 48 and event.unicode <= 57:    # a top row that types digits only with Shift
		key = char(event.unicode)
	if key == "":
		return
	get_viewport().set_input_as_handled()
	if not event.echo:
		press(key)

# ---------------------------------------------------------------- building and drawing

func _part(parent: Control, rect: Rect2, draw_it: Callable) -> Control:
	var c := Control.new()
	c.position = rect.position
	c.size = rect.size
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if draw_it.is_valid():
		c.draw.connect(draw_it.bind(c))
	parent.add_child(c)
	return c

func _line(rect: Rect2, size_px: int, color: Color) -> Label:
	var l := Style.label("", size_px, color)
	l.position = rect.position
	l.size = rect.size
	l.clip_text = true
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_rig.add_child(l)
	return l

func _build_screen() -> void:
	var screen := Panel.new()
	screen.position = Vector2(26, 38)
	screen.size = Vector2(288, 138)
	screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen_box = Style.box(LCD, 14, 5, Style.INK, 0)
	_screen_box.shadow_size = 0
	screen.add_theme_stylebox_override("panel", _screen_box)
	_rig.add_child(screen)
	_total = _line(Rect2(34, 46, 272, 28), 20, Color("#2f6b4a"))
	_digits = _line(Rect2(34, 72, 272, 64), 52, Style.INK)
	_message = _line(Rect2(34, 138, 272, 28), 18, Style.INK)

func _build_keys() -> void:
	var rows := [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["clear", "0", "back"]]
	for r in rows.size():
		for i in 3:
			var id: String = rows[r][i]
			var rect := Rect2(20 + i * 103.0, 194 + r * 68.0, 94, 56)
			match id:
				"clear":
					_key(id, "CLEAR", rect, Style.RED, Color.WHITE, 20)
				"back":
					var b := _key(id, "", rect, Style.GOLD, Style.INK, 20)
					b.draw.connect(_draw_back.bind(b))
				_:
					_key(id, id, rect, Style.CREAM, Style.INK, 32)
	_key("enter", "ENTER", Rect2(20, 468, 300, 62), Style.GREEN, Color.WHITE, 30)

func _key(id: String, text: String, rect: Rect2, fill: Color, text_color: Color, size_px: int) -> Button:
	var b := Style.button(text, fill, size_px, text_color)
	# Answers as the finger lands, like a real keypad.
	b.action_mode = BaseButton.ACTION_MODE_BUTTON_PRESS
	b.set_meta("repeat", true)    # "55" is two taps on one key
	b.add_theme_stylebox_override("normal", _cap(fill, 0.0))
	b.add_theme_stylebox_override("hover", _cap(fill if Touch.on() else fill.lightened(0.14), 0.0))
	b.add_theme_stylebox_override("pressed", _cap(fill.darkened(0.1), 4.0))
	b.add_theme_stylebox_override("hover_pressed", _cap(fill.darkened(0.1), 4.0))
	b.position = rect.position
	b.size = rect.size
	b.pressed.connect(press.bind(id))
	_rig.add_child(b)
	keys[id] = b
	return b

## A chunky keycap with a side to it; `sunk` pushes it down.
func _cap(fill: Color, sunk: float) -> StyleBoxFlat:
	var s := Style.box(fill, 15, 3, Style.INK, 0)
	s.shadow_color = Style.INK
	s.shadow_size = 1
	s.shadow_offset = Vector2(0, 6.0 - sunk)
	s.expand_margin_top = -sunk
	s.expand_margin_bottom = sunk
	s.content_margin_top = sunk * 2.0
	return s

func _draw_back(b: Button) -> void:
	var c := b.size * 0.5 + Vector2(0, 4.0 if b.button_pressed else 0.0)
	var shape := PackedVector2Array([c + Vector2(-22, 0), c + Vector2(-9, -13), c + Vector2(20, -13),
		c + Vector2(20, 13), c + Vector2(-9, 13)])
	b.draw_colored_polygon(shape, Style.INK)
	b.draw_line(c + Vector2(-3, -6), c + Vector2(10, 6), Style.GOLD, 3.5, true)
	b.draw_line(c + Vector2(10, -6), c + Vector2(-3, 6), Style.GOLD, 3.5, true)

func _draw_body(c: Control) -> void:
	c.draw_style_box(Style.box(BODY.darkened(0.35), 38, 5, Style.INK, 0), Rect2(0, 12, BASE.x, BASE.y - 12))
	var face := Style.box(BODY, 36, 5, Style.INK, 0)
	face.shadow_size = 0
	c.draw_style_box(face, Rect2(0, 0, BASE.x, BASE.y - 14))
	# The printer slot, a shine down one side, and the lights beside the slot.
	c.draw_style_box(Style.box(Style.INK, 7, 0, Style.INK, 0), Rect2(84, 12, 172, 13))
	c.draw_line(Vector2(10, 46), Vector2(10, 410), Color(1, 1, 1, 0.35), 5.0, true)
	var lit := _state == "approved" or _state == "receipt"
	for i in 3:
		var at := Vector2(280 + i * 16, 20)
		c.draw_circle(at, 6.0, Style.INK, true, -1.0, true)
		c.draw_circle(at, 4.0, Color("#8ff09a") if lit else (Style.GOLD if i == 0 else Color("#6b5536")), true, -1.0, true)
	c.draw_string(c.get_theme_default_font(), Vector2(22, 26), "DandyPay", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color.WHITE)
	# The card slot in the bottom edge.
	c.draw_style_box(Style.box(Style.INK, 4, 0, Style.INK, 0), Rect2(110, BASE.y - 11, 120, 7))

func _draw_card(c: Control) -> void:
	c.draw_style_box(Style.box(Style.PINK, 14, 4, Style.INK, 0), Rect2(Vector2.ZERO, c.size))
	c.draw_rect(Rect2(4, 104, c.size.x - 8, 16), Style.PLUM)
	c.draw_style_box(Style.box(Style.GOLD, 6, 3, Style.INK, 0), Rect2(34, 16, 36, 30))
	c.draw_line(Vector2(34, 31), Vector2(70, 31), Style.INK, 2.0)
	c.draw_line(Vector2(52, 16), Vector2(52, 46), Style.INK, 2.0)
	for i in 4:
		c.draw_circle(Vector2(22 + i * 20, 72), 4.0, Color.WHITE, true, -1.0, true)
	if _way != "tap":
		return
	# A stubby hand holding it, and the contactless ripples when it gets there.
	var spots := [[Vector2(62, 146), 30.0], [Vector2(78, 176), 28.0], [Vector2(22, 122), 15.0]]
	for spot in spots:
		c.draw_circle(spot[0], spot[1] + 4.0, Style.INK, true, -1.0, true)
	for spot in spots:
		c.draw_circle(spot[0], spot[1], Color("#f2b48c"), true, -1.0, true)
	var since := _t - BEEP_AT if _state == "card" else -1.0
	if since >= 0.0:
		for i in 3:
			c.draw_arc(Vector2(20, -2), 16.0 + i * 13.0 + since * 50.0, PI * 1.02, PI * 1.48, 14, Color(Style.INK, 1.0 - since * 2.0), 4.0, true)

func _draw_paper(c: Control) -> void:
	var w := c.size.x
	var edge := PackedVector2Array([Vector2(0, c.size.y), Vector2(0, 8)])
	for i in 12:
		edge.append(Vector2((i + 0.5) * w / 12.0, 0))
		edge.append(Vector2((i + 1.0) * w / 12.0, 8))
	edge.append(Vector2(w, c.size.y))
	c.draw_colored_polygon(edge, Color.WHITE)
	edge.append(edge[0])
	c.draw_polyline(edge, Style.INK, 3.0, true)
	var font := c.get_theme_default_font()
	for row in [["BLING OF THE DAMNED", 34, 15], ["CARD SALE", 58, 14], [Ui.money(_amount), 98, 34], ["APPROVED", 128, 20], ["Thank you!", 154, 15]]:
		c.draw_string(font, Vector2(0, row[1]), row[0], HORIZONTAL_ALIGNMENT_CENTER, w, row[2], Style.INK)
