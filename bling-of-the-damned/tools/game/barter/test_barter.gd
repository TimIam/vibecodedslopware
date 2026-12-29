extends SceneTree
## Headless check of bartering: the rules, that nothing gives the answer away, a simulation of ways to
## play it, and the card at a desktop and a phone size with real clicks and taps.
##   node bling-of-the-damned/tools/godot.mjs script res://barter/test_barter.gd

const Barter = preload("res://barter/rules.gd")
const Gems = preload("res://data/gems.gd")
const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR
const Style = preload("res://ui/style.gd")
const FitScroll = preload("res://flow/fit_scroll.gd")

const NAMES := ["Brindle", "Grunna", "Pip", "Thessaly", "Dunnet", "Nobody", "Rowan", "Percival", "Sprocket", "Ise", "Tansy", "Dolly"]
const CUSTOMERS := 6000

var _fails := 0
var _deals: Array = []
var _walks: Array = []

func _initialize() -> void:
	_run()

func _ok(good: bool, what: String, detail := "") -> void:
	if not good:
		_fails += 1
	print(("  ok    " if good else "  FAIL  ") + what + ("" if good or detail == "" else ": " + detail))

func _rng(seed_value: int) -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.seed = seed_value
	return r

func _run() -> void:
	_rules()
	_secrets()
	_simulate()
	await _card()
	await _freeze()
	await _corners()
	print("barter: %s" % ("all good" if _fails == 0 else "%d FAILED" % _fails))
	quit(1 if _fails > 0 else 0)

# ---------------------------------------------------------------- the rules

func _rules() -> void:
	print("rules")
	var monotone := true
	var bounded := true
	var short_enough := true
	var fair_possible := true
	for i in 2000:
		var temper: String = Barter.TEMPERS.keys()[i % 4]
		var resale := (20 + (i * 37) % 9000) * D
		var h := Barter.new(resale, resale, temper, _rng(i), {"shop_stars": float(i % 6)})
		fair_possible = fair_possible and h.hope * Barter.GENEROUS <= h.high and h.hope < resale
		var rounds := 0
		while not h.over:
			var face := 0
			for p in range(h.low, h.high + 1, h.step):
				var now: int = h.mood(p)
				monotone = monotone and now >= face
				face = now
			var got: Dictionary = h.send(h.low + h.step * rounds)
			rounds += 1
			bounded = bounded and got.asking <= resale
		short_enough = short_enough and rounds <= 3 and rounds <= h.patience
	_ok(monotone, "a better offer never gets a worse face")
	_ok(bounded, "they never ask more than it sells for")
	_ok(short_enough, "two or three rounds at most")
	_ok(fair_possible, "a generous offer is always possible without paying more than it sells for")

	var h := Barter.new(3000 * D, 3000 * D, "easy", _rng(1))
	var got: Dictionary = h.send(h.high)
	_ok(got.outcome == "deal" and got.tier == "generous" and h.stars == Barter.STARS.generous, "overpaying delights them", str(got))
	h = Barter.new(3000 * D, 3000 * D, "proud", _rng(1))
	got = h.send(h.low)
	_ok(got.outcome == "walk" and got.reason == "insulted" and h.stars < -5, "a proud customer storms off at an insult", str(got))
	h = Barter.new(3000 * D, 3000 * D, "easy", _rng(1))
	got = h.send(h.low)
	_ok(got.outcome == "more" and got.rude and h.stars == Barter.STARS.insult, "an easygoing one is hurt but stays", str(got))
	got = h.take_theirs()
	_ok(got.outcome == "deal" and h.paid == got.price and h.stars == Barter.STARS.insult + Barter.STARS.fair,
		"their price can be paid, and the insult still counts", str(got))
	h = Barter.new(3000 * D, 3000 * D, "easy", _rng(1))
	h.send(h.low)
	h.send(h.low)
	_ok(h.stars <= Barter.STARS.insult + Barter.AGAIN and h.over, "a second insult to the same face costs more and ends it", str(h.stars))
	h = Barter.new(3000 * D, 3000 * D, "easy", _rng(1), {"grudge": 2})
	h.send(h.low)
	_ok(h.stars == Barter.STARS.insult - 2 * Barter.GRUDGE, "an insult costs more while others are talked about", str(h.stars))
	h = Barter.new(3000 * D, 3000 * D, "proud", _rng(1), {"gentle": true, "grudge": 2})
	h.send(h.low)
	_ok(h.stars == Barter.GENTLE.insult + Barter.GENTLE.walk, "and much less in the lessons", str(h.stars))
	_ok(Barter.talk(0) == 0 and Barter.talk(1) == 1 and Barter.talk(Barter.TALK) == 1 and Barter.talk(Barter.TALK + 1) == 2
		and Barter.talk(999) == Barter.GRUDGE_MOST, "talk of it wears off and has a limit")
	h = Barter.new(3000 * D, 3000 * D, "shrewd", _rng(2))
	h.send(int(h.floor_price * 0.9))
	var stars := h.stars
	h.send(h.last_offer - h.step)
	_ok(h.stars < stars, "going backwards annoys them")
	h = Barter.new(3000 * D, 3000 * D, "easy", _rng(3), {"till": 500 * D})
	_ok(h.high == 500 * D and h.send(9999 * D).price == 500 * D, "nobody offers more than the till holds")
	_ok(not Barter.can_open(3000 * D, 500 * D) and Barter.can_open(3000 * D, 1500 * D) and not Barter.can_open(0, 100 * D),
		"a haggle opens only when there is something to buy and money for it")
	h = Barter.new(3000 * D, 3000 * D, "easy", _rng(4))
	h.decline()
	_ok(h.over and h.result.reason == "declined" and h.stars == 0, "saying no thank you costs nothing")

# ---------------------------------------------------------------- the answer stays secret

## Everything the player can see of a haggle, played with these offers (as parts of the resale).
func _transcript(resale: int, true_value: int, temper: String, seed_value: int, offers: Array) -> Array:
	var h := Barter.new(resale, true_value, temper, _rng(seed_value))
	var seen := [h.opening_line()]
	for part in offers:
		if h.over:
			break
		seen.append(range(h.low, h.high + 1, h.step).map(func(p): return h.mood(p)))
		var got: Dictionary = h.send(int(resale * part))
		if got.outcome == "deal" or got.reason == "second_thoughts":
			seen.append("agreed")    # the one moment the truth may show
		else:
			seen.append([got.outcome, got.asking, got.line, got.stars])
	return seen

func _secrets() -> void:
	print("nothing gives the answer away")
	var same := true
	var plays := [[0.3, 0.45, 0.55], [0.5, 0.5, 0.6], [0.2, 0.7, 0.8], [0.6, 0.65, 0.7]]
	for i in 800:
		var temper: String = Barter.TEMPERS.keys()[i % 4]
		var offers: Array = plays[i % plays.size()]
		var right := _transcript(3000 * D, 3000 * D, temper, i, offers)
		same = same and right == _transcript(3000 * D, 40 * D, temper, i, offers) and right == _transcript(3000 * D, 9000 * D, temper, i, offers)
	_ok(same, "faces, counter-offers and words are the same whatever the stone really is")

	var lost := 0
	var kept := 0
	var got_it := 0
	for i in 500:
		var temper: String = Barter.TEMPERS.keys()[i % 4]
		# Called a ruby, really glass: it costs what a ruby costs and sells for next to nothing.
		var h := Barter.new(3000 * D, 40 * D, temper, _rng(i))
		while not h.over:
			var got: Dictionary = h.send(h.lowest_for(3))
			if not h.over and h.can_take():
				got = h.take_theirs()
		if h.paid > 40 * D:
			lost += 1
		# Called lab-grown, really natural: they never let it go.
		h = Barter.new(120 * D, 3000 * D, temper, _rng(i))
		h.send(h.high)
		if h.paid > 0:
			got_it += 1
		elif h.result.reason == "second_thoughts":
			kept += 1
	_ok(lost > 450, "a stone called too high is paid for at that price and loses money", "%d of 500" % lost)
	# People haggle in whole dollars, though the money is counted in cents.
	var odd := 0
	for i in 300:
		var h := Barter.new((100 + i * 10) * D, (100 + i * 10) * D, Barter.TEMPERS.keys()[i % 4], _rng(i), {"till": 100000 + i * 77})
		Barter.staff_haggle(h, 1 + i % 5, _rng(i + 1))
		if h.paid % D != 0 or h.asking % D != 0 or h.last_offer % D != 0:
			odd += 1
	_ok(odd == 0, "every price haggled is in whole dollars, whatever cents the till holds", str(odd))
	_ok(got_it == 0 and kept == 500, "a stone called too low is never handed over", "%d taken, %d kept" % [got_it, kept])

# ---------------------------------------------------------------- ways to play

## A resale as the game deals them.
func _resale(rng: RandomNumberGenerator) -> int:
	var cases: Array = Gems.CASES.values()
	while true:
		var c: Dictionary = cases[rng.randi() % cases.size()]
		var worth := Gems.value(c.truth, [0.1, 0.2, 0.3, 0.5, 0.8, 1.0, 1.5][rng.randi() % 7])
		if worth >= 100 * D:
			return worth
	return 100 * D

## Offers these parts of the resale in turn, the last one again if they keep talking. `takes`: pays
## their counter-offer instead when it is at or under this part.
func _blind(h: RefCounted, parts: Array, takes := 0.0) -> void:
	var i := 0
	while not h.over:
		if h.can_take() and h.asking <= h.resale * takes:
			h.take_theirs()
		else:
			h.send(int(h.resale * parts[mini(i, parts.size() - 1)]))
			i += 1

## Slides until the face looks like `first`, sends that; then pays a fair-looking counter or tries `then`.
func _reader(h: RefCounted, first: int, then: int) -> void:
	h.send(h.lowest_for(first))
	while not h.over:
		if h.can_take() and h.asking <= h.lowest_for(then):
			h.take_theirs()
		else:
			h.send(maxi(h.last_offer + h.step, h.lowest_for(then)))

## {margin: average profit as a part of the resale, stars: average points, deals: part that sell, rep}
## `reputation`: the shop's rating carries from customer to customer and moves what they hope for.
func _play(way: Callable, reputation := false) -> Dictionary:
	var rng := _rng(20)
	var margin := 0.0
	var stars := 0.0
	var deals := 0
	var rep := 40
	var rep_sum := 0.0
	for i in CUSTOMERS:
		var resale := _resale(rng)
		var temper := Barter.temper_of(NAMES[rng.randi() % NAMES.size()])
		var extra := {"shop_stars": rep / 20.0} if reputation else {"shop_stars": Barter.MID_STARS}
		var h := Barter.new(resale, resale, temper, _rng(1000 + i), extra)
		way.call(h)
		if h.paid > 0:
			deals += 1
			margin += float(resale - h.paid) / resale
		stars += h.stars
		if reputation:
			# Every 6th customer or so is a day: its right calls win back a little, as in the game.
			rep = clampi(rep + h.stars + (1 if i % 2 == 0 else 0), 0, 100)
		rep_sum += rep
	return {"margin": margin / CUSTOMERS, "stars": stars / CUSTOMERS, "deals": float(deals) / CUSTOMERS,
		"rep": rep_sum / CUSTOMERS / 20.0}

func _row(name: String, r: Dictionary, rating := false) -> void:
	var tail := "   shop rating %.1f stars" % r.rep if rating else ""
	print("        %-44s margin %5.1f%%   stars %+5.2f   deals %3.0f%%%s" % [name, r.margin * 100.0, r.stars, r.deals * 100.0, tail])

func _simulate() -> void:
	print("simulation: %d customers, every call right; margin is profit as a share of the resale" % CUSTOMERS)
	var ways := {
		"always lowball (30, 34, 38%)": func(h): _blind(h, [0.30, 0.34, 0.38]),
		"open at 45%, pay their price": func(h): _blind(h, [0.45], 1.0),
		"always 60%, as the shop paid before": func(h): _blind(h, [0.60, 0.65, 0.70]),
		"always overpay (85%)": func(h): _blind(h, [0.85]),
		"read the face, squeeze (thinking, pleased)": func(h): _reader(h, 2, 3),
		"read the face, fair (pleased)": func(h): _reader(h, 3, 3),
		"read the face, spoil them (delighted)": func(h): _reader(h, 4, 4),
	}
	var out := {}
	for name in ways:
		out[name] = _play(ways[name])
		_row(name, out[name])
	var low: Dictionary = out["always lowball (30, 34, 38%)"]
	var over: Dictionary = out["always overpay (85%)"]
	var squeeze: Dictionary = out["read the face, squeeze (thinking, pleased)"]
	var fair: Dictionary = out["read the face, fair (pleased)"]
	var spoil: Dictionary = out["read the face, spoil them (delighted)"]

	print("    one price for everybody (open there, ask again 4% higher each round)")
	var best := 0.0
	var best_part := 0.0
	var ends := {}
	for i in range(25, 96, 5):
		var part := i / 100.0
		var r := _play(func(h): _blind(h, [part, part + 0.04, part + 0.08]))
		_row("%d%%" % i, r)
		if r.margin > best:
			best = r.margin
			best_part = part
		ends[i] = r.margin
	_ok(best_part > 0.35 and best_part < 0.80 and best > ends[25] * 1.2 and best > ends[95] * 1.2,
		"the best single price is in between: %d%%" % roundi(best_part * 100.0))
	_ok(fair.margin > low.margin * 1.1 and fair.margin > over.margin * 1.5, "reading the face beats lowballing and overpaying")
	_ok(fair.margin > best, "and beats any single price")
	_ok(low.stars < -2.0 and over.stars > 1.5, "lowballing costs stars, overpaying earns them")
	_ok(squeeze.margin > fair.margin - 0.01 and squeeze.stars < fair.stars and spoil.stars > fair.stars
		and spoil.margin < fair.margin, "a real choice: more margin or more stars")

	print("    with the rating moving what people hope for")
	var campaign := {}
	for name in ways:
		campaign[name] = _play(ways[name], true)
		_row(name, campaign[name], true)
	var top := ""
	for name in campaign:
		if top == "" or campaign[name].margin > campaign[top].margin:
			top = name
	_ok(top.begins_with("read the face"), "over a long run the money goes to whoever reads the customer: " + top)

# ---------------------------------------------------------------- the card

func _frames(n := 3) -> void:
	for i in n:
		await process_frame

func _mouse(at: Vector2, pressed: bool) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = MOUSE_BUTTON_LEFT
	e.pressed = pressed
	e.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
	e.position = at
	e.global_position = at
	root.push_input(e)

func _click(b: Control) -> void:
	var at := b.get_global_rect().get_center()
	var move := InputEventMouseMotion.new()
	move.position = at
	root.push_input(move)
	_mouse(at, true)
	_mouse(at, false)
	await _frames(2)

## A finger: the game gets the touch and the mouse events made from it.
func _tap(b: Control) -> void:
	var at: Vector2 = root.get_final_transform() * b.get_global_rect().get_center()
	for pressed in [true, false]:
		var e := InputEventScreenTouch.new()
		e.pressed = pressed
		e.position = at
		Input.parse_input_event(e)
		Input.flush_buffered_events()
		await _frames(2)

func _inside(card: Control, c: Control, area: Rect2) -> bool:
	return not c.is_visible_in_tree() or area.grow(0.5).encloses(c.get_global_rect())

## Everything on the card is on the screen, under the top bar, big enough, and no figure is cut off.
func _fits(card: Control, size: Vector2, what: String) -> void:
	var area := Rect2(0, card.TOP_BAND, size.x, size.y - card.TOP_BAND)
	var panel: Rect2 = card.panel.get_global_rect()
	var bad := []
	if not area.grow(0.5).encloses(panel):
		bad.append("panel %s" % panel)
	for b in [card.send_button, card.theirs_button, card.no_button, card.done_button, card.minus_button,
			card.plus_button, card.slider]:
		if not _inside(card, b, panel):
			bad.append("outside: %s %s" % [b.text if b is Button else "slider", b.get_global_rect()])
		elif b.is_visible_in_tree() and (b.size.y < 44.0 or b.size.x < 44.0):
			bad.append("small: %s" % b.size)
	for l in [card._resale, card._pay, card._make, card._resale_note, card._pay_note, card._make_note]:
		var font: Font = l.get_theme_font("font")
		var wide: float = font.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, l.get_theme_font_size("font_size")).x
		if wide > l.size.x + 0.5:
			bad.append("cut off: %s (%d in %d)" % [l.text, wide, l.size.x])
	_ok(bad.is_empty(), "%s fits %dx%d" % [what, size.x, size.y], ", ".join(PackedStringArray(bad.map(func(s): return str(s)))))

func _terms(resale: int, name: String, extra := {}) -> Dictionary:
	var t := {"resale": resale, "true_value": resale, "name": name, "stone": "Wild garnet, never kindled, 1.5 ct",
		"till": resale * 2, "rng": _rng(7)}
	t.merge(extra, true)
	return t

func _card() -> void:
	print("card")
	await _frames(1)
	var CardScript: GDScript = load("res://barter/card.gd")    # it uses the Sfx autoload: load it late
	for size in [Vector2(1280, 720), Vector2(430, 850)]:
		root.size = Vector2i(size)
		var holder := Control.new()
		holder.size = size
		root.add_child(holder)
		var card: Control = CardScript.new()
		holder.add_child(card)
		card.deal.connect(func(price, stars): _deals.append([price, stars]))
		card.walked.connect(func(reason, stars): _walks.append([reason, stars]))
		await _frames()
		_ok(not card.visible and not card.is_open(), "hidden until it is opened")
		card.open(_terms(99900 * D, "Ise", {"lab_fee": 30 * D, "till": 60000 * D}))
		await _frames(4)
		_fits(card, size, "the biggest sum with a short till and a Guild fee")
		card.open(_terms(7500 * D, "Grunna"))
		await _frames(4)
		_fits(card, size, "the opening offer")
		var h: RefCounted = card.haggle
		var before: int = card.offer()
		await _click(card.plus_button)
		_ok(card.offer() == before + h.step, "plus raises the offer a step", "%d -> %d" % [before, card.offer()])
		await _tap(card.minus_button)
		_ok(card.offer() == before, "and a tap on minus lowers it", "%d -> %d" % [before, card.offer()])
		var r: Rect2 = card.slider.get_global_rect()
		_mouse(Vector2(card.slider.x_of(before) + r.position.x, r.get_center().y), true)
		var drag := InputEventMouseMotion.new()
		drag.position = Vector2(r.position.x + card.slider.x_of(h.resale * 0.35), r.get_center().y)
		drag.button_mask = MOUSE_BUTTON_MASK_LEFT
		root.push_input(drag)
		_mouse(drag.position, false)
		await _frames()
		_ok(absi(card.offer() - int(h.resale * 0.35)) <= h.step, "the slider drags", str(card.offer()))
		_ok(card._pay.text == Cents.words(card.offer()) and card._make.text == Cents.words(h.resale - card.offer()),
			"the margin follows it", "%s %s" % [card._pay.text, card._make.text])
		await _tap(card.send_button)
		_ok(card.is_open() and h.asking > 0 and h.offers_left == h.patience - 1 and card.theirs_button.visible,
			"a tap on Offer sends it once, and they ask for more", "%s, %d left" % [h.result, h.offers_left])
		_fits(card, size, "with their counter-offer")
		await _click(card.theirs_button)
		_ok(h.over and card.done_button.visible and card.is_open() and _deals.is_empty(), "paying their price shows the handshake")
		_fits(card, size, "the handshake")
		await _tap(card.done_button)
		_ok(not card.is_open() and _deals.size() == 1 and _deals[0][0] == h.paid and _walks.is_empty(),
			"Shake on it closes and sends deal once", str(_deals))
		card.open(_terms(7500 * D, "Thessaly"))
		await _frames()
		card.set_offer(card.haggle.low)
		await _click(card.send_button)
		_ok(card.haggle.over and card.haggle.result.reason == "insulted", "an insult sends a proud one away")
		_fits(card, size, "the walk-out")
		await _click(card.done_button)
		_ok(_walks.size() == 1 and _walks[0][0] == "insulted" and _walks[0][1] < 0, "Carry on sends walked", str(_walks))
		card.open(_terms(7500 * D, "Brindle"))
		await _frames()
		await _tap(card.no_button)
		_ok(not card.is_open() and _walks.size() == 2 and _walks[1] == ["declined", 0], "No deal closes at once", str(_walks))
		card.open(_terms(120 * D, "Rowan", {"reluctant": true}))
		for i in 8:
			card.auto_step()
		_ok(not card.is_open() and _deals.size() == 2, "auto_step plays a haggle to its end", str(_deals))
		_deals.clear()
		_walks.clear()
		holder.queue_free()
		await _frames()

	# The hired appraiser plays by the same rules.
	var rng := _rng(5)
	for skill in [1, 3, 5]:
		var out := _play(func(h): Barter.staff_haggle(h, skill, rng))
		_row("hired appraiser, skill %d" % skill, out)
		_ok(out.margin > 0.20 and out.stars > -1.0 and out.stars < 2.0, "skill %d haggles sensibly" % skill)

# ---------------------------------------------------------------- a layout that never settles

var _sorts := 0

## A loop of deferred calls never gives the frame back, so it is cut short here: with no bar at all the box
## cannot change the width of what it holds, and the check can fail instead of crashing.
func _count_sorts(scroll: ScrollContainer) -> void:
	_sorts += 1
	if _sorts == 200:
		scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER

func _screen(size: Vector2) -> Control:
	root.size = Vector2i(size)
	var holder := Control.new()
	holder.theme = Style.theme()    # the game's scroll bar, and so its width
	holder.size = size
	root.add_child(holder)
	return holder

## A play-tester froze a phone for good ("Message queue out of memory"): a line that only just fits wraps when
## the scroll bar shows, the box grows, the bar goes, the line unwraps, the box shrinks, and round again.
func _freeze() -> void:
	print("the layout settles")
	var CardScript: GDScript = load("res://barter/card.gd")
	# What rules it out, for every panel that uses the scroll box: what it holds is the same width whether the
	# bar is showing or not, so no line can wrap because of it.
	var holder := _screen(Vector2(430, 904))
	var panel := PanelContainer.new()
	var scroll: ScrollContainer = FitScroll.new()
	panel.add_child(scroll)
	var body := VBoxContainer.new()
	scroll.hold(body)
	body.add_child(Style.label("A line of words.", 16, Style.INK, true))
	holder.add_child(panel)
	panel.size.x = 386
	await _frames(5)
	var wide := body.size.x
	var bar: VScrollBar = scroll.get_v_scroll_bar()
	var hidden := not bar.visible
	scroll.set_max_height(60)
	for i in 8:
		body.add_child(Style.label("And another.", 16))
	await _frames(5)
	_ok(hidden and bar.visible and body.size.x == wide, "a scroll bar coming and going never changes the width of a line",
		"%d without the bar, %d with it" % [wide, body.size.x])
	holder.queue_free()
	await _frames()
	# The tester's own case and its neighbours: a phone, a new card each time, an insulting offer.
	var looped := []
	for caption in ["Laboratory: Wild sapphire, kindled  -  0.2 carats", "Laboratory: Wild sapphire, kindled  -  1.0 carats",
			"Your call: Wild garnet, never kindled  -  1.0 carats"]:
		for who in ["Nobody", "Brindle", "Thessaly", "Rowan"]:
			holder = _screen(Vector2(430, 904))
			var card: Control = CardScript.new()
			holder.add_child(card)
			_sorts = 0
			card._scroll.sort_children.connect(_count_sorts.bind(card._scroll))
			card.open(_terms(300 * D, who, {"stone": caption, "till": 1255 * D, "lab_fee": 30 * D}))
			await _frames(5)
			_sorts = 0
			card.set_offer(card.haggle.low)
			await _frames(2)
			card.send()
			await _frames(5)
			if _sorts >= 100:
				looped.append("%s, %s" % [who, caption])
			holder.queue_free()
			await _frames(1)
	_ok(looped.is_empty(), "an insulting offer on the captions that froze a phone", "; ".join(PackedStringArray(looped)))

## Small things the same play-test found.
func _corners() -> void:
	print("the card's words")
	var CardScript: GDScript = load("res://barter/card.gd")
	for size in [Vector2(1280, 720), Vector2(430, 850)]:
		var holder := _screen(size)
		var card: Control = CardScript.new()
		holder.add_child(card)
		card.open(_terms(99900 * D, "Grunna", {"lab_fee": 30 * D, "lab": true, "shop_stars": 5.0}))
		await _frames(4)
		_ok(card._resale_note.text == "by the Guild", "after the Assay Guild, the figure is the Guild's", card._resale_note.text)
		_fits(card, size, "the Guild's figure")
		card.open(_terms(99900 * D, "Grunna", {"lab": true}))
		await _frames(4)
		_ok(card._make_note.text == "the Guild's word", "and so is what you make", card._make_note.text)
		_fits(card, size, "the Guild's word")
		var drawn := [0]
		card.slider.draw.connect(func(): drawn[0] += 1)
		card.set_offer(card.haggle.low)
		await _frames(3)
		var before: int = drawn[0]
		card.send()
		await _frames(3)
		_ok(card.haggle.asking > 0 and drawn[0] > before, "their flag is drawn without the knob moving")
		card.open(_terms(7500 * D, "Brindle", {"shop_stars": 5.0}))
		await _frames()
		card.set_offer(card.haggle.high)
		card.send()
		_ok(card.haggle.stars > 0 and card._mood.text.ends_with("already 5 stars") and not "+" in card._mood.text,
			"a full rating is not promised more", card._mood.text)
		card.open(_terms(7500 * D, "Brindle", {"shop_stars": 4.95}))
		await _frames()
		card.set_offer(card.haggle.high)
		card.send()
		_ok(card._mood.text.ends_with("+0.05 stars"), "nearly full takes only what is left", card._mood.text)
		holder.queue_free()
		await _frames()
