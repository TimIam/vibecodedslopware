extends Control
## The cutting desk: a rough stone is ground into a jewel, one facet at a time. See STAGE2.md.
##
## A cabochon has no facets: its steps are called passes and smooth a quarter of the dome each.
## Each step is two moments with the same one control (big button, the picture, or the space bar):
##   aim    a needle swings; tap when it is in the green to line the stone up
##   grind  hold to grind, the depth runs up; let go in the green
## The buttons call press() and release(); time passes through advance(seconds). Nothing else is needed
## to cut a stone, so tests play it without a picture (cut/test_cutting.gd).

const Business = preload("res://data/business.gd")
const Gems = preload("res://data/gems.gd")
const Style = preload("res://ui/style.gd")
const Geo = preload("res://cut/geo.gd")
const Dome = preload("res://cut/dome.gd")
const Bench = preload("res://cut/bench.gd")
const Gauges = preload("res://cut/gauges.gd")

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
const TURN_TIME := 0.45
const LAST_TURN_TIME := 0.7
const COLLECT_AFTER := 0.6     # so the last tap of grinding cannot skip the reveal
const FALSE_START := 0.3       # letting go shallower than this only pauses the wheel
const CHIPPED_SCORE := 0.2     # what a stone stopped half-way is worth
const HABITS := {"diamond": "diamond", "ruby": "corundum", "sapphire": "corundum", "emerald": "emerald"}
## By quality: how much of each mistake is left on the finished stone, and how it shines.
const FLAWS := {"superb": 0.0, "fine": 0.45, "fair": 0.75, "chipped": 1.0}
const GLOSS := {"superb": 1.0, "fine": 0.75, "fair": 0.5, "chipped": 0.2}

var rng := RandomNumberGenerator.new()
var cut := "cabochon"
var species := "ruby"
var practice := false
var tools: Array = []

var phase := ""                # "", "aim", "grind", "turn", "reveal"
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

var _order := {}
var _rough: Array = []         # the untouched crystal
var _skin := {}                # where the dome's skin lies on it
var _records: Array = []       # what was done at each step: {depth, clean, aim, off}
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

## Everything is placed by hand: a column under the picture when tall, beside it when wide.
func _relayout() -> void:
	if _big == null:
		return
	var w := size.x
	var h := size.y
	var pad := 10.0
	_place(_back, Rect2(w - pad - 92, pad, 92, 48))
	_place(_plate, Rect2(pad, pad, w - pad * 3 - 92, 48))
	var top := pad + 48 + 6
	# Heights of: hint, pips, dial, score words, score bar, button.
	var heights := [28.0, 26.0, 52.0, 24.0, 22.0, 74.0]
	var block := 0.0
	for x in heights:
		block += x + 6.0
	var wide := w >= 640.0 and w > h * 1.1
	var column := Rect2()
	if wide:
		var cw := clampf(w * 0.38, 320.0, 440.0)
		column = Rect2(w - cw - pad, top + maxf(0.0, (h - top - block - pad) * 0.5), cw, block)
		_place(_bench, Rect2(pad, top, w - cw - pad * 3, h - top - pad))
	else:
		var cw := minf(w - pad * 2, 540.0)
		column = Rect2((w - cw) * 0.5, h - pad - block, cw, block)
		_place(_bench, Rect2(0, top, w, maxf(80.0, column.position.y - top - 2)))
	var y := column.position.y
	var parts := [_hint, _pips, _dial, _shine_text, _shine, _big]
	for i in parts.size():
		_place(parts[i], Rect2(column.position.x, y, column.size.x, heights[i]))
		y += heights[i] + 6.0
	_layout_question()
	queue_redraw()

func _place(c: Control, r: Rect2) -> void:
	c.position = r.position
	c.size = r.size

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.2, 0.11, 0.27, 0.98))

# ---------------------------------------------------------------- open and close

## order: {species, cut, practice: bool, tools: Array, title: String (optional)}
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
	_records = []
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
	_title.add_theme_font_size_override("font_size", 17 if title.length() > 24 else 20)
	visible = true
	_back.visible = true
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
	_emit_finished(clampf(score, 0.0, 1.0))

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
		_emit_finished(minf(score(), CHIPPED_SCORE))
	else:
		_refresh()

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

## How the finished stone shines, 0..1.
func gloss() -> float:
	return GLOSS[Business.quality_for(score()).id] if phase == "reveal" else 1.0

# ---------------------------------------------------------------- the one control

## The control goes down (button, picture or space bar).
func press(source := "button") -> void:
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
	phase = "grind"
	if _aim_score >= 0.99:
		_bench.say("Lined up!", Style.GREEN.lightened(0.35))
	elif _aim_score >= 0.75:
		_bench.say("Close enough", Style.GOLD)
	else:
		_bench.say("Crooked...", Style.PINK)
	Sfx.play("lock")
	_refresh()

## How a crooked aim tips the flat (or lops the dome), from how far off the needle stopped.
func _skew(off: float) -> float:
	return 0.0 if accuracy(off) >= 0.75 else clampf(off * 0.3, -0.12, 0.12)

## One pass over a quarter of the dome, ground to this depth. severity: how much of a mistake is left.
func _pass(at: float, goal: float, clean: bool, off: float, severity := 1.0) -> Dictionary:
	var done := 1.0 if clean else clampf(at / goal, 0.0, 1.0)
	return {"a": lerpf(1.0, done, severity),
		"dent": 0.0 if clean else clampf((at - goal) * 0.6, 0.0, 0.2) * severity,
		"skew": _skew(off) * 1.3 * severity}

## A faceted stone with one group ground to this depth, starting from faces.
func _grind_group(faces: Array, i: int, starts: Array, at: float, goal: float, clean: bool, off: float,
		severity := 1.0) -> Array:
	var planes: Array = _groups[i].planes
	var skew := _skew(off) * severity
	var tone := fposmod(i * 0.618034, 1.0)
	for k in planes.size():
		var pl: Dictionary = planes[k]
		var n: Vector3 = pl.n.rotated(Vector3.UP, skew) if skew != 0.0 else pl.n
		var d: float = pl.d
		if not clean:
			var raw: float = lerpf(starts[k], pl.d, at / goal) if at < goal else pl.d - (at - goal) * 0.3
			d = lerpf(pl.d, raw, severity)
		if d < starts[k] - 0.001:
			faces = Geo.clip(faces, n, d, Geo.CUT, fposmod(tone + k * 0.381966, 1.0))
	return faces

## The stone while the step in hand is at this depth.
func _ground(at: float, clean: bool) -> Array:
	var off := needle - aim_target
	if cut == "cabochon":
		work[facet] = _pass(at, depth_target, clean, off)
		return Dome.faces(_skin, work)
	return _grind_group(_base, facet, _starts, at, depth_target, clean, off)

## The finished stone, showing as much of each mistake as its quality deserves.
func _finished_stone() -> Array:
	var id: String = Business.quality_for(score()).id
	var severity: float = FLAWS[id]
	if cut == "cabochon":
		var pits := []
		for i in _records.size():
			var r: Dictionary = _records[i]
			work[i] = _pass(r.depth, r.goal, r.clean or severity == 0.0, r.off, severity)
		if id == "chipped":
			pits = [{"dir": Vector3(0.55, 0.6, 0.55).normalized(), "deep": 0.2},
				{"dir": Vector3(-0.7, 0.3, -0.2).normalized(), "deep": 0.16}]
		return Dome.faces(_skin, work, pits)
	var faces := _rough
	for i in _records.size():
		var r: Dictionary = _records[i]
		var starts := []
		for pl in _groups[i].planes:
			starts.append(Geo.reach(faces, pl.n))
		faces = _grind_group(faces, i, starts, r.depth, r.goal, r.clean or severity == 0.0, r.off, severity)
	if id == "chipped":
		# Bites out of the edge.
		for n in [Vector3(0.7, 0.45, 0.55), Vector3(-0.85, 0.2, -0.3), Vector3(-0.2, 0.5, 0.85)]:
			var way: Vector3 = n.normalized()
			faces = Geo.clip(faces, way, Geo.reach(faces, way) - 0.2, 4, 0.7)
	return faces

func _end_facet() -> void:
	grinding = false
	var off := depth - depth_target
	var depth_score := accuracy(off)
	var clean := depth_score >= 0.75
	var s := 0.4 * _aim_score + 0.6 * depth_score
	facet_scores.append(s)
	_records.append({"depth": depth, "goal": depth_target, "clean": clean, "off": needle - aim_target})
	stone = _ground(depth, clean)
	var normals := []
	for pl in _groups[facet].planes:
		normals.append(pl.n)
	_bench.flash(normals, Dome.angle(facet) if cut == "cabochon" else -10.0)
	var half := zone * 0.5
	if off > half:
		_bench.say("Too deep!", Style.RED.lightened(0.2))
		Sfx.play("bad")
	elif off < -half:
		_bench.say("Too shallow", Style.PINK)
		Sfx.play("bad")
	elif _aim_score < 0.75:
		_bench.say("A bit lopsided" if cut == "cabochon" else "A bit crooked", Style.PINK)
		Sfx.play("bad")
	elif s >= 0.97:
		_bench.say("Perfect!", Style.GREEN.lightened(0.35))
		Sfx.play("good")
	elif s >= 0.85:
		_bench.say("Great!", Style.GOLD)
		Sfx.play("pop")
	else:
		_bench.say("Good", Color.WHITE)
		Sfx.play("pop")
	preview = []
	phase = "turn"
	_left = LAST_TURN_TIME if facet == facets - 1 else TURN_TIME
	_refresh()

func _reveal() -> void:
	phase = "reveal"
	_age = 0.0
	_back.visible = false
	stone = _finished_stone()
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

## Lets time pass.
func advance(dt: float) -> void:
	if not visible or asking:
		return
	match phase:
		"aim":
			_clock += dt
			needle = pingpong(_clock * 2.0 / float(PACE[cut].swing), 1.0)
		"grind":
			if grinding:
				depth = minf(1.0, depth + dt / float(PACE[cut].grind))
				stone = _ground(depth, false)
				_grit -= dt
				if _grit <= 0.0:
					_grit = 0.1
					Sfx.play("grind")
				if depth >= 1.0:
					_end_facet()    # ground right through the green
		"turn":
			_left -= dt
			if _left <= 0.0:
				facet += 1
				if facet >= facets:
					facet = facets - 1
					_reveal()
				else:
					_start_facet()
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
			var percent := int(round(score() * 100.0))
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
