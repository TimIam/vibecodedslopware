extends Control
## The haggling card. It fills its parent and stays hidden until open().
##
##   const BarterCard = preload("res://barter/card.gd")
##   var barter := BarterCard.new()
##   main.over.add_child(barter)
##   barter.deal.connect(func(price, stars): ...)      # pay `price`, the stone is yours
##   barter.walked.connect(func(reason, stars): ...)   # "insulted", "patience", "second_thoughts", "declined"
##   barter.open({"resale": 2750, "true_value": 2750, "name": "Thessaly", ...})
##
## It moves no money and no stars itself: the signals say what happened and the flow settles it.
## Nothing here is removed or rebuilt: after a tap the finger's own release still goes to the button.

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const FitScroll = preload("res://flow/fit_scroll.gd")
const Barter = preload("res://barter/rules.gd")
const Face = preload("res://barter/face.gd")
const PriceSlider = preload("res://barter/price_slider.gd")

signal deal(price: int, stars: int)
signal walked(reason: String, stars: int)
signal answered(outcome: String, price: int)    # after every offer, for the customer's 3D reaction

const TOP_BAND := 68.0      # the game's top bar stays clear
const WIDTH := 444.0

var haggle: RefCounted      # rules.gd, null while closed
var panel: PanelContainer
var face: Control
var slider: Control
var send_button: Button
var theirs_button: Button
var no_button: Button
var done_button: Button
var minus_button: Button
var plus_button: Button
var _shade: ColorRect
var _frame: VBoxContainer
var _room := Vector2.ZERO      # the size the frame is meant to be
var _scroll: ScrollContainer
var _foot: VBoxContainer
var _who: Label
var _patience: Label
var _pips: Control
var said := ""               # what the customer is saying now: the flow puts it in their speech bubble
var headroom := 0.0:         # on an upright phone: kept clear above the card for that bubble
	set(value):
		if not is_equal_approx(value, headroom):
			headroom = value
			_layout()
var _stone: Label
var _resale: Label
var _resale_note: Label
var _pay: Label
var _pay_note: Label
var _make: Label
var _make_note: Label
var _note: Label
var _mood: Label
var _slide_row: HBoxContainer
var _lab_fee := 0
var _ring: Label        # what the stone might sell for set in jewelry
var _lab := false          # the call is the laboratory's answer, not the player's
var _rep := 0              # the shop's rating in points (20 = one star), for what can still change
var _till := 0

func _init() -> void:
	name = "Barter"
	visible = false
	Ui.full(self)
	_shade = ColorRect.new()
	_shade.color = Color(Style.INK, 0.16)
	_shade.mouse_filter = Control.MOUSE_FILTER_STOP    # the shop under it cannot be pressed; the top bar can
	add_child(_shade)
	_frame = VBoxContainer.new()
	_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_frame)
	panel = Style.panel(Style.CREAM, 22, 14)
	_frame.add_child(panel)
	# A box asked to be smaller than what is in it keeps its old size: give it the size again once it fits.
	_frame.minimum_size_changed.connect(func():
		if _room != Vector2.ZERO:
			_frame.set_deferred("size", _room))
	var stack := Ui.vbox(8)
	panel.add_child(stack)
	_scroll = FitScroll.new()
	stack.add_child(_scroll)
	var body := Ui.vbox(8)
	_scroll.hold(body)
	_build_body(body)
	_foot = Ui.vbox(8)
	stack.add_child(_foot)
	_build_foot(_foot)
	resized.connect(_layout)
	visibility_changed.connect(_layout)
	_foot.minimum_size_changed.connect(func(): _layout.call_deferred())

func _build_body(body: VBoxContainer) -> void:
	var head := Ui.hbox(12)
	body.add_child(head)
	face = Face.new(92.0)
	head.add_child(face)
	var talk := Ui.vbox(2)
	talk.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(talk)
	_who = Ui.text("", 20, Style.PLUM)
	talk.add_child(_who)
	var row := Ui.hbox(6)
	talk.add_child(row)
	_patience = Style.label("", 15, Style.SOFT)
	row.add_child(_patience)
	_pips = Control.new()
	_pips.custom_minimum_size = Vector2(66, 18)
	_pips.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_pips.draw.connect(_draw_pips)
	row.add_child(_pips)
	_stone = Ui.text("", 16, Style.INK, true)
	body.add_child(_stone)
	var sums := Ui.hbox(8)
	body.add_child(sums)
	var a := _sum(sums, "LOOSE")
	_resale = a[0]
	_resale_note = a[1]
	var b := _sum(sums, "YOU PAY")
	_pay = b[0]
	_pay_note = b[1]
	var c := _sum(sums, "YOU MAKE")
	_make = c[0]
	_make_note = c[1]
	_ring = Ui.text("", 15, Style.PLUM, true)
	body.add_child(_ring)
	_note = Ui.text("", 15, Style.SOFT, true)
	body.add_child(_note)

## One of the three money boxes: [the figure, the words under it].
func _sum(row: Node, caption: String) -> Array:
	var box := PanelContainer.new()
	var look := Style.box(Style.PAPER, 14, 3, Style.INK, 6)
	look.shadow_size = 0    # the scroll box would cut it off
	box.add_theme_stylebox_override("panel", look)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.size_flags_stretch_ratio = 1.0
	row.add_child(box)
	var v := Ui.vbox(0)
	box.add_child(v)
	var out := []
	for spec in [[caption, 13, Style.SOFT], ["", 25, Style.INK], ["", 13, Style.SOFT]]:
		var l := Style.label(spec[0], spec[1], spec[2])
		l.add_theme_font_override("font", Style.font(Style.TEXT))    # the heading font has no small g
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.clip_text = true
		v.add_child(l)
		out.append(l)
	return [out[1], out[2]]

func _build_foot(foot: VBoxContainer) -> void:
	_mood = Ui.text("", 19, Style.INK, true)
	foot.add_child(_mood)
	_slide_row = Ui.hbox(8)
	foot.add_child(_slide_row)
	minus_button = Style.button("-", Style.PAPER, 30)
	minus_button.set_meta("repeat", true)
	minus_button.custom_minimum_size = Vector2(56, 56)
	minus_button.pressed.connect(nudge.bind(-1))
	_slide_row.add_child(minus_button)
	slider = PriceSlider.new()
	slider.moved.connect(func(_v): _refresh())
	_slide_row.add_child(slider)
	plus_button = Style.button("+", Style.PAPER, 30)
	plus_button.set_meta("repeat", true)
	plus_button.custom_minimum_size = Vector2(56, 56)
	plus_button.pressed.connect(nudge.bind(1))
	_slide_row.add_child(plus_button)
	var row := Ui.hbox(8)
	foot.add_child(row)
	no_button = _action(row, "No deal", Style.PAPER, no_deal, 0.7)
	theirs_button = _action(row, "", Style.PINK.lightened(0.35), take_theirs, 1.0)
	send_button = _action(row, "", Style.GREEN, send, 1.2, Color.WHITE)
	done_button = _action(row, "", Style.GREEN, finish, 1.0, Color.WHITE)

func _action(row: Node, text: String, fill: Color, call: Callable, share: float, ink := Style.INK) -> Button:
	var b := Ui.wide_button(text, fill, 18, ink)
	b.custom_minimum_size = Vector2(90, 56)
	b.size_flags_stretch_ratio = share
	b.pressed.connect(call)
	row.add_child(b)
	return b

# ---------------------------------------------------------------- what the flow calls

## terms:
##   resale       what the stone sells for by the player's call        (needed)
##   true_value   what it really sells for                             (needed; never shown)
##   name         the customer's name; their temperament follows it
##   temperament  "easy", "hurry", "proud" or "shrewd", instead of the name's own
##   stone        a caption, e.g. "Natural ruby, heated, 1.1 ct"
##   till         money in the till                 lab_fee   already paid on this stone
##   shop_stars   0..5                              reluctant true for someone who came for an appraisal
##   lab          true when the call is the laboratory's answer
##   ring         {price, mount}: what a perfect ring of it would sell for, and what the ring costs
##   rng          the game's RandomNumberGenerator  skin      their colour, for the face
##   grudge       earlier insults still talked about  gentle   true in the lessons
func open(terms: Dictionary) -> void:
	var who: String = terms.get("name", "Customer")
	_till = int(terms.get("till", terms.resale))
	_lab_fee = int(terms.get("lab_fee", 0))
	_lab = terms.get("lab", false)
	_rep = roundi(float(terms.get("shop_stars", Barter.MID_STARS)) * 20.0)
	haggle = Barter.new(int(terms.resale), int(terms.true_value), terms.get("temperament", Barter.temper_of(who)),
		terms.get("rng"), {"till": _till, "shop_stars": terms.get("shop_stars", Barter.MID_STARS),
		"reluctant": terms.get("reluctant", false), "grudge": terms.get("grudge", 0),
		"gentle": terms.get("gentle", false)})
	face.skin = terms.get("skin", Color("#f2c9a5"))
	_who.text = "%s  -  %s" % [who, Barter.TEMPERS[haggle.temper].name]
	said = haggle.opening_line()
	_stone.text = terms.get("stone", "")
	_stone.visible = _stone.text != ""
	var ring: Dictionary = terms.get("ring", {})
	_ring.text = "" if ring.is_empty() else "Set well in a gold ring: up to %s, for %s more." % [
		Ui.money(ring.price), Ui.money(ring.mount)]
	_ring.visible = _ring.text != ""
	slider.top = haggle.resale
	slider.low = haggle.low
	slider.high = haggle.high
	slider.step = haggle.step
	slider.asking = 0
	slider.last = 0
	slider.choose(haggle.resale / 2)
	_scroll.scroll_vertical = 0
	visible = true
	_refresh()
	face.settle()
	_layout.call_deferred()

func close() -> void:
	haggle = null
	visible = false

func is_open() -> bool:
	return haggle != null and visible

## The offer now showing.
func offer() -> int:
	return slider.value

func set_offer(price: int) -> void:
	if haggle != null and not haggle.over:
		slider.choose(price)
		_refresh()

func nudge(way: int) -> void:
	if haggle == null or haggle.over:
		return
	Sfx.play("tick")
	set_offer(slider.value + way * haggle.step)

func send() -> void:
	if haggle != null and not haggle.over:
		_heard(haggle.send(slider.value))

func take_theirs() -> void:
	if haggle != null and haggle.can_take():
		slider.choose(haggle.asking)
		_heard(haggle.take_theirs())

## "No deal": nothing more to show, so it closes at once.
func no_deal() -> void:
	if haggle == null or haggle.over:
		return
	haggle.decline()
	Sfx.play("click")
	finish()

## The button under the customer's last words: closes the card and tells the flow.
func finish() -> void:
	if haggle == null or not haggle.over:
		return
	var got: Dictionary = haggle.result
	close()
	if got.outcome == "deal":
		deal.emit(got.price, got.stars)
	else:
		walked.emit(got.reason, got.stars)

## One sensible press, for tests and skipping: pay about what they hope for.
func auto_step() -> void:
	if haggle == null:
		return
	if haggle.over:
		finish()
	elif haggle.can_take():
		take_theirs()
	else:
		set_offer(haggle.lowest_for(4))
		send()

# ---------------------------------------------------------------- inside

func _heard(got: Dictionary) -> void:
	said = got.line
	slider.asking = haggle.asking
	slider.last = haggle.last_offer
	slider.queue_redraw()
	if got.outcome == "more":
		Sfx.play("bad" if got.rude else "pop")
	elif got.outcome == "deal":
		Sfx.play("good")
	else:
		Sfx.play("bad")
	_refresh()
	answered.emit(got.outcome, got.price)

func _refresh() -> void:
	if haggle == null:
		return
	var over: bool = haggle.over
	var price: int = slider.value
	if over and haggle.paid > 0:
		price = haggle.paid
	var made: int = haggle.resale - price - _lab_fee
	_resale.text = Ui.money(haggle.resale)
	_resale_note.text = "by the Guild" if _lab else "by your call"
	_pay.text = Ui.money(price)
	_pay_note.text = "%d%% of that" % roundi(100.0 * price / haggle.resale)
	_make.text = Ui.money(made)
	_make.add_theme_color_override("font_color", Style.GREEN.darkened(0.15) if made > 0 else Style.RED)
	_make_note.text = "after %s lab" % Ui.money(_lab_fee) if _lab_fee > 0 else ("the Guild's word" if _lab else "if you're right")
	if over and haggle.paid == 0:    # nothing changed hands
		_pay.text = "-"
		_pay_note.text = "nothing"
		_make.text = Ui.money(-_lab_fee) if _lab_fee > 0 else "-"
		_make_note.text = "the Guild fee" if _lab_fee > 0 else "nothing"
		_make.add_theme_color_override("font_color", Style.RED if _lab_fee > 0 else Style.INK)
	_note.text = ""
	if haggle.high + haggle.step <= haggle.resale and _till < haggle.resale:
		_note.text = "Your register holds %s." % Ui.money(_till)
	if haggle.insults > 0:
		_note.text = "You insulted them. It will show in your stars."
	_note.add_theme_color_override("font_color", Style.RED if haggle.insults > 0 else Style.SOFT)
	_note.visible = _note.text != ""
	_patience.text = "Offers left" if not over else ""
	_pips.visible = not over
	_pips.queue_redraw()

	var mood: int = haggle.mood(slider.value)
	if over:
		mood = 0 if haggle.result.reason == "insulted" else 1
		if haggle.result.outcome == "deal":
			mood = {"generous": 4, "fair": 3, "hard": 2, "squeezed": 1}[haggle.result.tier]
		elif haggle.result.reason == "second_thoughts":
			mood = 2
	face.mood = mood
	if over:
		var words := "Deal at %s!" % Ui.money(haggle.paid) if haggle.paid > 0 else "No deal"
		var moved: int = clampi(_rep + haggle.stars, 0, 100) - _rep
		if moved != 0:
			words += "   %s%.2f stars" % ["+" if moved > 0 else "-", absf(moved) / 20.0]
		elif haggle.stars > 0:
			words += "   already 5 stars"
		_mood.text = words
		_mood.add_theme_color_override("font_color", Style.RED if haggle.stars < 0 else Style.GREEN.darkened(0.2))
	else:
		_mood.text = Barter.MOOD_WORDS[mood]
		_mood.add_theme_color_override("font_color", [Style.RED, Style.RED.darkened(0.15), Style.PLUM,
			Style.GREEN.darkened(0.2), Style.GREEN.darkened(0.2)][mood])

	_slide_row.visible = not over
	no_button.visible = not over
	send_button.visible = not over
	done_button.visible = over
	theirs_button.visible = not over and haggle.asking > 0
	if theirs_button.visible:
		theirs_button.text = "Pay %s" % Ui.money(haggle.asking)
		theirs_button.disabled = not haggle.can_take()
	send_button.text = "Offer %s" % Ui.money(slider.value)
	done_button.text = "Shake on it" if haggle.paid > 0 else "Carry on"
	minus_button.disabled = slider.value <= haggle.low
	plus_button.disabled = slider.value >= haggle.high

func _draw_pips() -> void:
	if haggle == null:
		return
	for i in haggle.patience:
		var at := Vector2(9.0 + i * 20.0, _pips.size.y * 0.5)
		_pips.draw_circle(at, 8.0, Style.INK, true, -1.0, true)
		_pips.draw_circle(at, 5.5, Style.GOLD if i < haggle.offers_left else Style.PAPER, true, -1.0, true)

## A phone held upright has it along the bottom; a wide screen at the right, with the customer in view.
func _layout() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	_shade.position = Vector2(0, TOP_BAND)
	_shade.size = Vector2(size.x, maxf(0.0, size.y - TOP_BAND))
	var tall := size.y > size.x
	var wide := minf(WIDTH, size.x - 16.0)
	_frame.alignment = BoxContainer.ALIGNMENT_END if tall else BoxContainer.ALIGNMENT_CENTER
	var top := maxf(TOP_BAND, headroom) if tall else TOP_BAND
	_frame.position = Vector2((size.x - wide) * 0.5 if tall else size.x - wide - 16.0, top)
	_room = Vector2(wide, size.y - top - 10.0)
	_frame.size = _room
	_scroll.set_max_height(_room.y - _foot.get_combined_minimum_size().y - 44.0)
