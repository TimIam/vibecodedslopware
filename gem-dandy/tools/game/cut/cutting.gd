extends Control
## The cutting desk: a rough stone is ground into a jewel, one facet at a time. See STAGE2.md.
##
## A cabochon has no facets: its steps are called passes and smooth a quarter of the dome each.
## Each step is two moments with the same one control (big button, the picture, or the space bar):
##   aim    a needle swings; tap when it is in the green to line the stone up
##   grind  hold to grind, the depth runs up; let go in the green
## The buttons call press() and release(); time passes through advance(seconds). Nothing else is needed
## to cut a stone, so tests play it without a picture (cut/test_cutting.gd).
##
## A poor step spoils its part of the stone there and then, and it stays: crooked and uneven flats, bites out
## of the edge, scratches, cracks and a clouded face, worse the further off it was (Business.wear_for).
## The stone and its wheel sit right on top of the moving bar (_relayout), so both are seen at once.

const Business = preload("res://data/business.gd")
const Cents = preload("res://data/cents.gd")
const Gems = preload("res://data/gems.gd")
const Style = preload("res://ui/style.gd")
const Geo = preload("res://cut/geo.gd")
const Dome = preload("res://cut/dome.gd")
const Bench = preload("res://cut/bench.gd")
const Gauges = preload("res://cut/gauges.gd")
const Keepsake = preload("res://cut/keepsake.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Ui = preload("res://flow/ui.gd")

signal finished(result: Dictionary)    # {score: 0..1, quality: id, cut, species, practice: bool}
signal cancelled

## Per cut: seconds for the needle to swing there and back, seconds of grinding from nothing to full.
const PACE := {
	"cabochon":  {"swing": 3.2, "grind": 4.3},
	"step":      {"swing": 2.2, "grind": 1.8},
	"oval":      {"swing": 2.0, "grind": 1.6},
	"cushion":   {"swing": 1.9, "grind": 1.5},
	"brilliant": {"swing": 1.7, "grind": 1.35},
}
const GLASS := Color(0.55, 0.86, 0.86)
const LOOK_TIME := 1.5         # the angle bar stays this long after the tap, to see where the needle hit
const TURN_TIME := 0.45
const LAST_TURN_TIME := 0.7
const COLLECT_AFTER := 0.6     # so the last tap of grinding cannot skip the reveal
const FALSE_START := 0.3       # letting go shallower than this only pauses the wheel
const CHIPPED_SCORE := 0.2     # what a stone stopped half-way is worth
const HABITS := {"diamond": "diamond", "ruby": "corundum", "sapphire": "corundum", "emerald": "emerald"}
const DIAL_HIGH := 60.0

var rng := RandomNumberGenerator.new()
var cut := "cabochon"
var species := "ruby"
var practice := false
var tools: Array = []

var phase := ""                # "", "aim", "look" (at the hit), "grind", "turn", "reveal"
var facet := 0
var facets := 0
var needle := 0.0              # 0..1 on the angle dial
var depth := 0.0               # 0..1 on the depth dial
var grinding := false
var aim_target := 0.5
var depth_target := 0.7
var zone := 0.2                # width of the green, on either dial
var facet_scores: Array = []
var stone: Array = []          # the stone as it looks now (geo.gd faces)
var preview: Array = []        # where the facet in hand will be
var pivot_y := 0.0
var habit := "glass"           # how the rough grew
var axis := Vector3.RIGHT      # the way the crystal grew
var work: Array = []           # the dome's four passes: {a, dent, skew}
var asking := false            # "Stop here?" is up
var keepsake: RefCounted       # the last finished stone, for a card to show (keepsake.gd)

var _order := {}
var _rough: Array = []         # the untouched crystal
var _skin := {}                # where the dome's skin lies on it
var _seed := 0.0               # makes this stone's flaws its own
var _quiet := false            # filling steps in at once: no sounds or words
var _ask: ColorRect
var _ask_panel: Panel
var _ask_words: Label
var _ask_more: Label
var _keep: Button
var _stop: Button
var _groups: Array = []
var _base: Array = []          # the stone before the facet in hand
var _starts: Array = []        # how far the stone reached along each plane of that facet
var _aim_score := 0.0
var _clock := 0.0
var _left := 0.0               # time left turning
var _age := 0.0                # time in the reveal
var _grit := 0.0
var _held_by := ""

var _bench: Control
var _title: Label
var _plate: PanelContainer
var _back: Button
var _hint: Label
var _pips: Control
var _money: Panel              # at the reveal, where the bar was: the percentage and what it earns
var _money_big: Label
var _money_small: Label
var _dial: Control
var _shine_text: Label
var _shine: Control
var _big: Button

func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	rng.randomize()
	_bench = Bench.new()
	_bench.desk = self
	_bench.gui_input.connect(_on_bench_input)
	add_child(_bench)
	_plate = Style.panel(Style.CREAM, 16, 6)
	_plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_plate)
	_title = Style.label("", 20)
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_title.clip_text = true
	_plate.add_child(_title)
	_back = Style.button("Back", Style.CREAM, 18)
	_back.pressed.connect(back)
	add_child(_back)
	_hint = _outlined(17)
	_shine_text = _outlined(15)
	_pips = _gauge("pips")
	_dial = _gauge("dial")
	_shine = _gauge("shine")
	_money = Panel.new()
	_money.add_theme_stylebox_override("panel", Style.box(Style.CREAM, 14, 3, Style.INK, 0))
	_money.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_money.visible = false
	add_child(_money)
	_money_big = Style.label("", 20, Style.GREEN.darkened(0.25))
	_money_small = Style.label("", 15)
	for l in [_money_big, _money_small]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.clip_text = true
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_money.add_child(l)
	_big = Style.button("", Style.TEAL, 24, Color.WHITE)
	_big.button_down.connect(press.bind("button"))
	_big.button_up.connect(release.bind("button"))
	add_child(_big)
	_build_question()
	resized.connect(_relayout)
	_relayout()

func _outlined(font_size: int) -> Label:
	var l := Style.label("", font_size, Style.CREAM)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.clip_text = true
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_color_override("font_outline_color", Style.INK)
	l.add_theme_constant_override("outline_size", 6)
	add_child(l)
	return l

func _gauge(kind: String) -> Control:
	var g := Gauges.new()
	g.desk = self
	g.kind = kind
	add_child(g)
	return g

## "Stop here?" over the whole desk.
func _build_question() -> void:
	_ask = ColorRect.new()
	_ask.color = Color(0.1, 0.05, 0.15, 0.78)
	_ask.mouse_filter = Control.MOUSE_FILTER_STOP
	_ask.visible = false
	add_child(_ask)
	_ask_panel = Panel.new()
	_ask_panel.add_theme_stylebox_override("panel", Style.box(Style.CREAM, 20, 4, Style.INK, 0))
	_ask.add_child(_ask_panel)
	_ask_words = Style.label("Stop here?", 26)
	_ask_more = Style.label("The stone comes out chipped.", 17)
	for l in [_ask_words, _ask_more]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.clip_text = true
		_ask_panel.add_child(l)
	_keep = Style.button("Keep cutting", Style.TEAL, 19, Color.WHITE)
	_keep.pressed.connect(answer_stop.bind(false))
	_ask_panel.add_child(_keep)
	_stop = Style.button("Stop", Style.PINK, 19, Color.WHITE)
	_stop.pressed.connect(answer_stop.bind(true))
	_ask_panel.add_child(_stop)

func _layout_question() -> void:
	_place(_ask, Rect2(Vector2.ZERO, size))
	var pw := minf(size.x - 30.0, 400.0)
	_place(_ask_panel, Rect2((size.x - pw) * 0.5, (size.y - 172.0) * 0.5, pw, 172.0))
	_place(_ask_words, Rect2(14, 14, pw - 28, 38))
	_place(_ask_more, Rect2(14, 54, pw - 28, 28))
	var bw := (pw - 42.0) * 0.5
	_place(_keep, Rect2(14, 100, bw, 56))
	_place(_stop, Rect2(28 + bw, 100, bw, 56))

## Everything is placed by hand. The bar lies right under the stone and its wheel, and what the finger
## presses is somewhere else: below both when tall, in a column of its own at the right when wide.
func _relayout() -> void:
	if _big == null:
		return
	var w := size.x
	var h := size.y
	var pad := 10.0
	var bar := Rect2()
	if w >= 640.0 and w > h * 1.1:
		var cw := clampf(w * 0.36, 300.0, 420.0)
		var x := w - cw - pad
		var left := x - pad * 2
		_place(_back, Rect2(w - pad - 92, pad, 92, 48))
		_place(_plate, Rect2(x, pad, cw - 92 - pad, 48))
		bar = Rect2(pad, h - pad - DIAL_HIGH, left, DIAL_HIGH)
		_place(_bench, Rect2(pad, pad, left, bar.position.y - pad - 2))
		_stack([_hint, _pips, _shine_text, _shine, _big], [28.0, 26.0, 24.0, 22.0, clampf(h * 0.24, 84.0, 120.0)],
			x, cw, h - pad)
	else:
		var cw := minf(w - pad * 2, 540.0)
		var x := (w - cw) * 0.5
		_place(_back, Rect2(w - pad - 92, pad, 92, 48))
		_place(_plate, Rect2(pad, pad, w - pad * 3 - 92, 48))
		_place(_hint, Rect2(x, 62, cw, 26))
		_place(_pips, Rect2(x, 90, cw, 24))
		var top := _stack([_shine_text, _shine, _big], [24.0, 22.0, 78.0], x, cw, h - pad)
		bar = Rect2(x, top - 6 - DIAL_HIGH, cw, DIAL_HIGH)
		_place(_bench, Rect2(0, 118, w, maxf(80.0, bar.position.y - 118 - 2)))
	_place(_dial, bar)
	_place(_money, bar)
	_place(_money_big, Rect2(6, 4, bar.size.x - 12, 30))
	_place(_money_small, Rect2(6, 33, bar.size.x - 12, 22))
	_fit(_title, _plate.size.x - 24, 20)
	_fit(_money_big, bar.size.x - 16, 21)
	_fit(_money_small, bar.size.x - 16, 15)
	_layout_question()
	queue_redraw()

## A column ending at `bottom`. Returns where it starts.
func _stack(parts: Array, heights: Array, x: float, width: float, bottom: float) -> float:
	var y := bottom
	for i in range(parts.size() - 1, -1, -1):
		y -= heights[i]
		_place(parts[i], Rect2(x, y, width, heights[i]))
		y -= 6.0
	return y + 6.0

## The biggest letters that fit on the line.
func _fit(l: Label, room: float, most: int) -> void:
	var s := most
	while s > 11 and ThemeDB.fallback_font.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, s).x > room:
		s -= 1
	l.add_theme_font_size_override("font_size", s)

func _place(c: Control, r: Rect2) -> void:
	c.position = r.position
	c.size = r.size

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.2, 0.11, 0.27, 0.98))

# ---------------------------------------------------------------- open and close

## order: {species, cut, practice: bool, tools: Array, title: String (optional),
## pay: "own" (a stone to sell), "order" (a customer's fee) or "recut" (a chip off a stone for the bench),
## full: bool (own: no place free, so the trade buys it)}
func open(order: Dictionary) -> void:
	_order = order
	cut = order.get("cut", "cabochon")
	species = order.get("species", "ruby")
	practice = order.get("practice", false)
	tools = order.get("tools", ["desk"])
	var info: Dictionary = Business.CUTS[cut]
	facets = int(info.facets)
	# Better tools, wider sweet spot.
	zone = float(info.zone) * (1.0 + (0.1 if "dops" in tools else 0.0) + (0.15 if "polisher" in tools else 0.0))
	habit = "glass" if practice else HABITS.get(species, "glass")
	var verts := Dome.finished_points() if cut == "cabochon" else Geo.vertices(Geo.build(Geo.planes_for(cut)))
	var low := 0.0
	var high := 0.0
	for v in verts:
		low = minf(low, v.y)
		high = maxf(high, v.y)
	pivot_y = (high + low) * 0.5
	var grown := Geo.rough(verts, habit, rng)
	_rough = grown.faces
	axis = grown.axis
	_seed = rng.randf() * 100.0
	work = []
	asking = false
	_ask.visible = false
	if cut == "cabochon":
		_skin = Dome.on_rough(_rough)
		_groups = []
		for i in facets:
			work.append({"a": 0.0, "dent": 0.0, "skew": 0.0})
			_groups.append({"planes": [], "angle": Dome.angle(i), "top": false})
		stone = Dome.faces(_skin, work)
	else:
		stone = _rough
		_groups = Geo.groups(cut, facets)
	facet_scores = []
	facet = 0
	_held_by = ""
	grinding = false
	var title: String = order.get("title", "")
	if title == "":
		if practice:
			title = "Lesson on glass: %s" % info.name
		else:
			title = "%s %s" % [info.name, Gems.SPECIES[species].one]
	_title.text = title
	visible = true
	_back.visible = true
	_money.visible = false
	_bench.reset()
	_relayout()
	_start_facet()

func close() -> void:
	visible = false
	phase = ""
	asking = false
	if _ask != null:
		_ask.visible = false
	grinding = false
	_held_by = ""

func is_open() -> bool:
	return visible

## Finishes at once with this score (tests and the developer commands).
func auto_finish(score := 0.9) -> void:
	if not visible:
		return
	score = clampf(score, 0.0, 1.0)
	var had := 0.0
	for s in facet_scores:
		had += s
	var left := facets - facet_scores.size()
	if left > 0:
		fill(facets, clampf((score * facets - had) / left, 0.0, 1.0))
	_emit_finished(score)

## Does the steps up to this many at once, each cut about this well (developer commands, auto_finish).
func fill(upto: int, quality: float, uneven := 0.0) -> void:
	if not visible:
		return
	_quiet = true
	while phase != "reveal" and facet_scores.size() < upto:
		if phase == "turn":
			_next_step()
			continue
		var off := _off_for(clampf(quality + uneven * (1.0 if facet % 2 == 0 else -1.0), 0.0, 1.0))
		needle = clampf(aim_target + off * (1.0 if aim_target < 0.5 else -1.0), 0.0, 1.0)
		_aim_score = accuracy(needle - aim_target)
		depth = clampf(depth_target + off * (1.0 if facet % 3 == 1 else -1.0), FALSE_START, 1.0)
		_end_facet()
		_next_step()
	_quiet = false

## Stops the needle about this well (developer command).
func take_aim(quality: float) -> void:
	if visible and phase == "aim":
		needle = clampf(aim_target + _off_for(quality) * (1.0 if aim_target < 0.5 else -1.0), 0.0, 1.0)
		_lock_angle()

## How far off gives this accuracy (accuracy() the other way round).
func _off_for(quality: float) -> float:
	var half := zone * 0.5
	if quality >= 1.0:
		return 0.0
	if quality >= 0.75:
		return half * (0.35 + 0.65 * (1.0 - quality) / 0.25)
	return half + (0.75 - quality) / 3.0

## Words over the picture and a sound, unless steps are being filled in.
func _say(word: String, colour: Color, sound := "") -> void:
	if _quiet:
		return
	_bench.say(word, colour)
	if sound != "":
		Sfx.play(sound)

## The Back button. Once a real stone has been ground there is no putting it back: it asks first.
func back() -> void:
	if not visible or phase == "reveal":
		return
	Sfx.play("click")
	if practice or (facet_scores.is_empty() and depth < FALSE_START):
		cancel()
		return
	asking = true
	grinding = false
	_held_by = ""
	_ask_more.text = "The stone comes out chipped, at %d%%." % Business.percent(_stopped_score())
	_ask.visible = true
	_ask.move_to_front()
	_refresh()

## The answer to "Stop here?".
func answer_stop(yes: bool) -> void:
	if not asking:
		return
	asking = false
	_ask.visible = false
	Sfx.play("click")
	if yes:
		_emit_finished(_stopped_score())
	else:
		_refresh()

## Facets never cut count for nothing.
func _stopped_score() -> float:
	return minf(score() * facet_scores.size() / facets, CHIPPED_SCORE)

## Walks away without finishing.
func cancel() -> void:
	if not visible:
		return
	close()
	cancelled.emit()

## Takes the finished stone (the "Done" button of the reveal).
func collect() -> void:
	if visible and phase == "reveal":
		_emit_finished(score())

func _emit_finished(s: float) -> void:
	var result := {"score": s, "quality": Business.quality_for(s).id, "cut": cut, "species": species,
		"practice": practice}
	keepsake = Keepsake.of(self, s)
	close()
	finished.emit(result)

# ---------------------------------------------------------------- reading

## The score so far: the average of the facets cut.
func score() -> float:
	if facet_scores.is_empty():
		return 0.0
	var total := 0.0
	for s in facet_scores:
		total += s
	return total / facet_scores.size()

## The wheel is eating into the stone past the green.
func spoiling() -> bool:
	return phase == "grind" and grinding and depth > depth_target + zone * 0.5

## Everything a test or a developer command needs to see.
func state() -> Dictionary:
	return {"open": visible, "phase": phase, "facet": facet, "facets": facets, "needle": needle,
		"aim_target": aim_target, "depth": depth, "depth_target": depth_target, "zone": zone,
		"grinding": grinding, "score": score(), "cut": cut, "species": species, "practice": practice,
		"asking": asking}

func stone_colour() -> Color:
	return GLASS if practice else Gems.SPECIES[species].color

func facet_angle() -> float:
	return _groups[mini(facet, _groups.size() - 1)].angle if not _groups.is_empty() else PI / 2.0

func facet_is_top() -> bool:
	return not _groups.is_empty() and _groups[mini(facet, _groups.size() - 1)].top

func turning_left() -> float:
	return _left if phase == "turn" else 0.0

func reveal_age() -> float:
	return _age

## How spoiled the flat in hand already is by a crooked aim, 0..1 (drawn on its place before it is ground).
func aim_wear() -> float:
	return Business.wear_for(_aim_score) if phase == "look" or phase == "grind" else 0.0

## How the finished stone shines, 0..1.
func gloss() -> float:
	return 1.0 - 0.85 * Business.wear_for(score()) if phase == "reveal" else 1.0

# ---------------------------------------------------------------- the one control

## The control goes down (button, picture or space bar).
func press(source := "button") -> void:
	# While the hit is shown nothing counts: not a second tap, nor a hold that starts too soon.
	if phase == "look":
		return
	# The same source going down twice means its release was lost: carry on.
	if not visible or asking or (_held_by != "" and _held_by != source):
		return
	_held_by = source
	match phase:
		"aim":
			_lock_angle()
		"grind":
			grinding = true
			_grit = 0.0
			_refresh()
		"reveal":
			if _age >= COLLECT_AFTER:
				collect()

## The control comes up again.
func release(source := "button") -> void:
	if _held_by != source:
		return
	_held_by = ""
	if not visible or phase != "grind" or not grinding:
		return
	grinding = false
	if depth < FALSE_START:
		_bench.say("Hold it down!", Color.WHITE)
		_refresh()
		return
	_end_facet()

func _on_bench_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			press("picture")
		else:
			release("picture")

func _unhandled_input(event: InputEvent) -> void:
	if not is_visible_in_tree() or not (event is InputEventKey) or event.keycode != KEY_SPACE or event.echo:
		return
	if event.pressed:
		press("key")
	else:
		release("key")
	get_viewport().set_input_as_handled()

func _notification(what: int) -> void:
	# A finger or key that lets go while the game is out of focus is never heard of: stop the wheel.
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		grinding = false
		_held_by = ""

# ---------------------------------------------------------------- cutting

func _start_facet() -> void:
	phase = "aim"
	grinding = false
	depth = 0.0
	needle = 0.0
	_clock = 0.0
	_aim_score = 0.0
	aim_target = rng.randf_range(0.3, 0.72)
	depth_target = rng.randf_range(0.62, 0.8)
	_base = stone
	_starts = []
	if cut == "cabochon":
		var at := Dome.angle(facet)
		preview = stone.filter(func(f):
			return f.ring < 8 and absf(angle_difference((f.around + 0.5) * TAU / Dome.AROUND, at)) < PI / Dome.PASSES)
	else:
		preview = stone
		for pl in _groups[facet].planes:
			_starts.append(Geo.reach(_base, pl.n))
			preview = Geo.clip(preview, pl.n, pl.d, 2, 0.5)
		preview = preview.filter(func(f): return f.tag == 2)
	_refresh()

## 1 in the heart of the green, 0.75 at its edge, nothing a quarter of the dial outside it.
func accuracy(off: float) -> float:
	var half := zone * 0.5
	var a := absf(off)
	if a <= half * 0.35:
		return 1.0
	if a <= half:
		return lerpf(1.0, 0.75, (a - half * 0.35) / (half * 0.65))
	return maxf(0.0, 0.75 - (a - half) * 3.0)

func _lock_angle() -> void:
	_aim_score = accuracy(needle - aim_target)
	phase = "look"
	_left = LOOK_TIME
	if _aim_score >= 0.75:
		_bench.gleam(_aim_score)
	else:
		_bench.spoil(Business.wear_for(_aim_score))
	if _aim_score >= 0.99:
		_say("Lined up!", Style.GREEN.lightened(0.35))
	elif _aim_score >= 0.75:
		_bench.say("Close enough", Style.GOLD)
	else:
		_bench.say("Crooked...", Style.PINK)
	Sfx.play("lock" if _aim_score >= 0.75 else "chip")
	_refresh()

## How a crooked aim tips the flat (or lops the dome), from how far off the needle stopped.
func _skew(off: float) -> float:
	return 0.0 if accuracy(off) >= 0.75 else clampf(off * 0.45, -0.18, 0.18)

## A number 0..1 that is always the same for this stone, step and use.
func _chance(step: int, use: int) -> float:
	return fposmod(sin(step * 12.9898 + use * 78.233 + _seed) * 43758.5453, 1.0)

## One pass over a quarter of the dome, ground to this depth. wear: how spoiled it is. over: it is finished.
func _pass(at: float, goal: float, clean: bool, off: float, wear: float, over: bool) -> Dictionary:
	var pits := []
	if over and wear > 0.35:
		for k in (2 if wear > 0.7 else 1):
			var way: float = Dome.angle(facet) + (_chance(facet, k) - 0.5) * 1.3
			pits.append({"dir": Vector3(cos(way), 0.25 + 0.75 * _chance(facet, k + 4), sin(way)).normalized(),
				"deep": wear * (0.1 + 0.16 * _chance(facet, k + 8))})
	return {"a": 1.0 if clean else clampf(at / goal, 0.0, 1.0),
		"dent": 0.0 if clean else clampf((at - goal) * 0.8, 0.0, 0.25),
		"skew": _skew(off) * 1.3, "wear": wear, "pits": pits}

## A faceted stone with one group ground to this depth, starting from faces. A spoiled group's flats lean,
## and once it is over a bite is out of the edge.
func _grind_group(faces: Array, i: int, starts: Array, at: float, goal: float, clean: bool, off: float,
		wear: float, over: bool) -> Array:
	var planes: Array = _groups[i].planes
	var skew := _skew(off)
	var tone := fposmod(i * 0.618034, 1.0)
	for k in planes.size():
		var pl: Dictionary = planes[k]
		var n: Vector3 = pl.n.rotated(Vector3.UP, skew) if skew != 0.0 else pl.n
		if wear > 0.0:
			var side := Vector3.RIGHT.rotated(Vector3.UP, _chance(i, 1) * TAU) if absf(n.y) > 0.99 else n.cross(Vector3.UP).normalized()
			n = n.rotated(side, (_chance(i, 2 + k) - 0.5) * 0.36 * wear)
		var d: float = pl.d
		if not clean:
			d = lerpf(starts[k], pl.d, at / goal) if at < goal else pl.d - (at - goal) * 0.5
		if d < starts[k] - 0.001:
			faces = Geo.clip(faces, n, d, Geo.CUT, fposmod(tone + k * 0.381966, 1.0), wear)
	if over and wear > 0.35:
		var way: float = _groups[i].angle + (_chance(i, 20) - 0.5) * TAU / facets * 1.6
		if _groups[i].top:
			way = _chance(i, 21) * TAU
		var n := Vector3(cos(way), 0.1 + 0.6 * _chance(i, 22), sin(way)).normalized()
		faces = Geo.clip(faces, n, Geo.reach(faces, n) - wear * (0.04 + 0.15 * _chance(i, 23)), Geo.BREAK, 0.7, wear)
	return faces

## The stone while the step in hand is at this depth. While it is still being ground, being short of the
## green is no fault yet; being past it shows at once.
func _ground(at: float, clean: bool, over := false) -> Array:
	var off := needle - aim_target
	var depth_score := accuracy(at - depth_target) if over or at > depth_target else 1.0
	var wear := Business.wear_for(0.4 * _aim_score + 0.6 * depth_score)
	if cut == "cabochon":
		work[facet] = _pass(at, depth_target, clean, off, wear, over)
		return Dome.faces(_skin, work)
	return _grind_group(_base, facet, _starts, at, depth_target, clean, off, wear, over)

func _end_facet() -> void:
	grinding = false
	var off := depth - depth_target
	var depth_score := accuracy(off)
	var clean := depth_score >= 0.75
	var s := 0.4 * _aim_score + 0.6 * depth_score
	facet_scores.append(s)
	stone = _ground(depth, clean, true)
	var normals := []
	for pl in _groups[facet].planes:
		normals.append(pl.n)
	var wear := Business.wear_for(s)
	if not _quiet:
		if wear < 0.3:
			_bench.flash(normals, Dome.angle(facet) if cut == "cabochon" else -10.0)
			_bench.gleam(1.0 - wear * 3.0)
		else:
			_bench.spoil(wear)
	var half := zone * 0.5
	if off > half:
		_say("Too deep!", Style.RED.lightened(0.2), "chip")
	elif off < -half:
		_say("Too shallow", Style.PINK, "chip")
	elif _aim_score < 0.75:
		_say("A bit lopsided" if cut == "cabochon" else "A bit crooked", Style.PINK, "chip")
	elif s >= 0.97:
		_say("Perfect!", Style.GREEN.lightened(0.35), "good")
	elif s >= 0.85:
		_say("Great!", Style.GOLD, "pop")
	else:
		_say("Good", Color.WHITE, "pop")
	preview = []
	phase = "turn"
	_left = LAST_TURN_TIME if facet == facets - 1 else TURN_TIME
	_refresh()

func _reveal() -> void:
	phase = "reveal"
	_age = 0.0
	_back.visible = false
	_show_money()
	if _quiet:
		_bench.say("", Color.WHITE)
		_refresh()
		return
	if score() >= 0.45:
		Sfx.play("sparkle")
	var s := score()
	var q: Dictionary = Business.quality_for(s)
	if practice:
		if s >= Business.LESSON_PASS:
			_bench.say("Lesson passed!", Style.GREEN.lightened(0.35))
			_bench.confetti(60)
			Sfx.play("kaching")
		else:
			_bench.say("Not passed yet", Style.PINK)
			Sfx.play("bad")
	else:
		match q.id:
			"superb":
				_bench.say("SUPERB!", Style.GOLD)
				_bench.confetti(90)
				Sfx.play("kaching")
			"fine":
				_bench.say("Fine cut!", Style.GREEN.lightened(0.35))
				_bench.confetti(30)
				Sfx.play("good")
			"fair":
				_bench.say("Fair cut", Color.WHITE)
			_:
				_bench.say("Chipped!", Style.RED.lightened(0.2))
				Sfx.play("bad")
	_refresh()

## The percentage and what it comes to, in one line, so that one plainly follows from the other.
func _show_money() -> void:
	var pay: String = _order.get("pay", "")
	_money.visible = pay != "" and not practice
	if not _money.visible:
		return
	var percent := Business.percent(score())
	if pay == "rock":
		var top := int(_order.get("top", 0))
		_money_big.text = "%d%% of %s = %s" % [percent, Ui.money(top), Ui.money(Cents.whole(percent * top / 100.0))]
		_money_small.text = "What it is worth loose. Set it in jewelry for more."
	elif pay == "recut":
		var kept := Jewelry.CHIPPED + (1.0 - Jewelry.CHIPPED) * percent / 100.0
		_money_big.text = "%d%% recut" % percent
		_money_small.text = "Setting it now adds %d%% of what a flawless stone would." % roundi(kept * 100.0)
	elif pay == "order":
		var fee := Business.perfect_fee(cut)
		_money_big.text = "%d%% of %s = %s fee" % [percent, Ui.money(fee), Ui.money(Business.service_fee(cut, score()))]
		_money_small.text = "A perfect cut pays the whole %s." % Ui.money(fee)
	else:
		var piece := Business.cut_piece(species, cut, score(), "")
		var rough := int(Business.ROUGH[species].price)
		_money_big.text = "%d%% of %s = %s profit" % [percent, Ui.money(Business.perfect_profit(species, cut)),
			Ui.money(Business.cut_profit(species, cut, score()))]
		_money_small.text = "It sells for %s. The rough cost %s." % [Ui.money(piece.price), Ui.money(rough)]
		if _order.get("full", false):
			var got := Business.trade_price(piece)
			_money_big.text = "%d%% of %s = %s profit" % [percent, Ui.money(Business.trade_profit(species, cut)),
				Ui.money(got - rough)]
			_money_small.text = "Counters full: a trade sale for %s. The rough cost %s." % [Ui.money(got), Ui.money(rough)]
	_relayout()

func _next_step() -> void:
	facet += 1
	if facet >= facets:
		facet = facets - 1
		_reveal()
	else:
		_start_facet()

## Lets time pass.
func advance(dt: float) -> void:
	if not visible or asking:
		return
	match phase:
		"aim":
			_clock += dt
			needle = pingpong(_clock * 2.0 / float(PACE[cut].swing), 1.0)
		"look":
			_left -= dt
			if _left <= 0.0:
				phase = "grind"
				_refresh()
		"grind":
			if grinding:
				depth = minf(1.0, depth + dt / float(PACE[cut].grind))
				stone = _ground(depth, false)
				_grit -= dt
				if _grit <= 0.0:
					_grit = 0.1
					Sfx.play("scrape" if spoiling() else "grind")
				if depth >= 1.0:
					_end_facet()    # ground right through the green
		"turn":
			_left -= dt
			if _left <= 0.0:
				_next_step()
		"reveal":
			_age += dt
	if visible:
		_bench.tick(dt)
		_dial.queue_redraw()

func _process(delta: float) -> void:
	if visible:
		advance(minf(delta, 0.05))

## Words, button and read-outs for the moment we are in.
func _refresh() -> void:
	match phase:
		"aim":
			_hint.text = "Tap when the needle is in green"
			_button("Set the angle", Style.TEAL, Color.WHITE)
		"look":
			_hint.text = "In the green!" if _aim_score >= 0.75 else "Missed the green"
			_button("...", Style.PLUM, Color.WHITE)
		"grind":
			if cut == "cabochon":
				_hint.text = "Smooth the dome: let go in green"
				_button("Smoothing..." if grinding else "Hold to smooth", Style.PINK, Color.WHITE)
			else:
				_hint.text = "Hold to grind, let go in green"
				_button("Grinding..." if grinding else "Hold to grind", Style.PINK, Color.WHITE)
		"turn":
			_hint.text = "Turning the stone..."
			_button("...", Style.PLUM, Color.WHITE)
		"reveal":
			var percent := Business.percent(score())
			if practice:
				_hint.text = "You scored %d%%. Pass mark %d%%." % [percent, int(round(Business.LESSON_PASS * 100.0))]
			else:
				_hint.text = "Your stone: %s, %d%%" % [Business.quality_for(score()).name, percent]
			_button("Done", Style.GOLD, Style.INK)
	_dial.visible = phase != "reveal"
	var step := "Pass" if cut == "cabochon" else "Facet"
	if facet_scores.is_empty():
		_shine_text.text = "%s 1 of %d" % [step, facets]
	else:
		var word: String = "Score" if practice else Business.quality_for(score()).name
		var at := mini(facet_scores.size() + (0 if phase == "turn" or phase == "reveal" else 1), facets)
		_shine_text.text = "%s %d of %d  -  %s %d%%" % [step, at, facets, word, int(round(score() * 100.0))]
	_pips.queue_redraw()
	_dial.queue_redraw()
	_shine.queue_redraw()

func _button(text: String, fill: Color, ink: Color) -> void:
	_big.text = text
	for name in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		_big.add_theme_color_override(name, ink)
	_big.add_theme_stylebox_override("normal", Style.box(fill, 20, 4, Style.INK, 10))
	_big.add_theme_stylebox_override("hover", Style.box(fill.lightened(0.12), 20, 4, Style.INK, 10))
	_big.add_theme_stylebox_override("pressed", Style.box(fill.darkened(0.16), 20, 4, Style.INK, 10))
	_big.add_theme_stylebox_override("hover_pressed", Style.box(fill.darkened(0.16), 20, 4, Style.INK, 10))
