extends RefCounted
## What goes on each card: title, day intro, verdict form, result, day summary.

const Touch = preload("res://ui/touch.gd")
const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const Rating = preload("res://data/rating.gd")
const Barter = preload("res://barter/rules.gd")
const Business = preload("res://data/business.gd")
const Ui = preload("res://flow/ui.gd")
const Stars = preload("res://flow/stars.gd")
const Hints = preload("res://flow/hints.gd")
const Portrait = preload("res://cut/portrait.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Ledger = preload("res://data/ledger.gd")

static func _button(box: Node, text: String, fill: Color, call: Callable, text_color := Style.INK, size := 19) -> Button:
	var b := Ui.wide_button(text, fill, size, text_color)
	b.pressed.connect(call)
	box.add_child(b)
	return b

## The tutorial's words, written on the card itself so nothing covers it.
static func _tip(box: Node, text: String) -> void:
	if text == "":
		return
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", Style.box(Color("#ffe27a"), 12, 2, Style.INK, 8))
	p.add_child(Ui.text(text, 16, Style.INK, true))
	box.add_child(p)

static func title(card: Control, flow: Node) -> void:
	card.clear()
	card.body.add_child(Ui.text("Gem Dandy", 48, Style.PINK.darkened(0.1), true))
	card.body.add_child(Ui.text("A little jewelry shop, and it's yours now.", 18, Style.SOFT, true))
	if Game.started:
		_button(card.foot, "Continue: day %d, %s" % [Game.day, Ui.money(Game.money)], Style.GREEN,
			flow.continue_game, Color.WHITE, 22)
		_button(card.foot, "Really start over? Press again" if flow.confirm_new else "Open a new shop",
			Style.RED.lightened(0.4) if flow.confirm_new else Style.PAPER, flow.ask_new_game)
	else:
		_button(card.foot, "Open the shop", Style.GREEN, flow.ask_new_game, Color.WHITE, 24)
	var row := Ui.hbox()
	card.foot.add_child(row)
	if Game.started and Game.day > 1:
		_button(row, "Office", Style.GOLD, flow.open_office)
	_button(row, "Sound: on" if Game.sound else "Sound: off", Style.PAPER, flow.toggle_sound)
	if Touch.on():
		var slot := Control.new()    # the page draws its full screen button here
		slot.custom_minimum_size = Vector2(164, 46)
		slot.add_to_group("fullscreen_slot")
		row.add_child(slot)

static func intro(card: Control, flow: Node) -> void:
	card.clear()
	var name := "Open for business"
	var text := "%d customers today. Buyers, sellers and stones to appraise. Take care with each call." % flow.jobs.size()
	if flow.jobs.any(func(j): return j.type == "cut"):
		text = "%d customers today, and at least one wants a stone cut at your cutting station." % flow.jobs.size()
	if Days.TUTORIAL.has(Game.day):
		name = Days.TUTORIAL[Game.day].title
		text = Days.TUTORIAL[Game.day].text
	card.body.add_child(Ui.text("Day %d" % Game.day, 18, Style.SOFT, true))
	card.body.add_child(Ui.text(name, 30, Style.PLUM, true))
	card.body.add_child(Ui.text(text, 19, Style.INK, true))
	var normal := not Days.TUTORIAL.has(Game.day)
	if normal:
		if Game.day == Days.CALM_DAY:
			_tip(card.body, "On your own now. Buyers line up at the register and stones go to the inspection counter: run between the two.")
			_tip(card.body, "Your stars are what people made of their visits: be quick and get it right. "
				+ "The more stars, the busier the shop.")
		elif Game.day == Days.CALM_DAY + 1:
			_tip(card.body, "From today nobody waits for ever. Watch the little bars over their heads.")
		if Barter.talk(Game.sour) > 0:
			_tip(card.body, "People are still talking about a low offer: fewer will come in, and good work counts half.")
		elif Rating.traffic(Game.reputation) > 1.15:
			_tip(card.body, "Your good name is bringing more people in today. Keep them moving.")
		elif Rating.traffic(Game.reputation) < 0.85:
			_tip(card.body, "Your rating is keeping people away today.")
	if normal and Game.stock.is_empty():
		_tip(card.body, "Your counters are empty! Restock in the office, or buyers will leave.")
	if Ledger.total(Game.books) > 0:
		_tip(card.body, "Bills of %s are waiting. Pay them in the office by the end of day %d."
			% [Ui.money(Ledger.total(Game.books)), int(Ledger.bill(Game.books).due)])
	if normal:
		_payday_tip(card.body, "Payday is tonight")
	_button(card.foot, "Open the door", Style.GREEN, flow.open_door, Color.WHITE, 22)
	_bench_button(card.foot, flow)
	if normal:
		_button(card.foot, "Visit the office", Style.GOLD, flow.open_office, Style.INK, 18)

## Between days the bench is a button, once there is anything to do at it.
static func _bench_button(box: Node, flow: Node) -> void:
	if flow.prospect.waiting():
		var words := "The prospector's rocks (%d)" % Game.rocks.size() if not Game.rocks.is_empty() else "The bag's tally"
		_button(box, words, Style.TEAL, flow.prospect.open, Color.WHITE, 18)
	if Game.safe.is_empty():
		return
	_button(box, "Jeweler's bench (%d)" % Game.safe.size(), Style.TEAL, flow.jeweler.open.bind(""), Color.WHITE, 18)

static func verdict(card: Control, flow: Node) -> void:
	card.clear()
	var stone: Dictionary = flow.job.stone
	var species: Dictionary = Gems.SPECIES[stone.species]
	card.body.add_child(Ui.text("Make the call", 26, Style.PLUM, true))
	card.body.add_child(Ui.text("It looks like %s. %.1f carats. What is it really?"
		% [("an " if species.one == "emerald" else "a ") + species.one, stone.carats], 17, Style.INK, true))
	_tip(card.body, Hints.verdict_tip(flow))
	for kind in flow.answers_today():
		var text: String = Gems.kind_name(kind)
		var fill: Color = Style.GOLD
		if kind == "lab":
			fill = Color("#b9e4ff")
			if flow.job.type == "sell":
				text += "  (fee %s)" % Ui.money(Days.LAB_FEE)
		else:
			var worth := Gems.value(kind, stone.carats)
			text += "  -  %s" % (Ui.money(worth) if worth > 0 else Gems.worth_words(worth))
		_button(card.body, text, fill, flow.give_verdict.bind(kind), Style.INK, 18)
	var row := Ui.hbox()
	card.foot.add_child(row)
	_button(row, "Back", Style.PAPER, flow.back_to_stone)
	_button(row, "Handbook", Style.TEAL, flow.toggle_handbook, Color.WHITE)

static func result(card: Control, flow: Node) -> void:
	card.clear()
	var r: Dictionary = flow.result
	card.body.add_child(Ui.text(r.head, 32, r.color, true))
	if r.get("picture") != null:    # a stone just cut, as it came off the wheel
		card.body.add_child(Portrait.new(r.picture, 96.0 if card.size.y < 560.0 else 150.0))
	for line in r.lines:
		card.body.add_child(Ui.text(line.text, 18, line.color))
	if r.has("score"):
		var row := Ui.hbox()
		row.alignment = BoxContainer.ALIGNMENT_CENTER
		var stars := Stars.new(22.0)
		stars.value = Game.stars()
		row.add_child(stars)
		var moved: float = r.moved
		var words := "Their visit: %s" % Rating.words(r.score)
		if absf(moved) >= 0.2:
			words += "   %s" % star_change(moved)
		row.add_child(Style.label(words, 18, Style.GREEN if moved >= 0.2 else (Style.RED if moved <= -0.2 else Style.SOFT)))
		card.body.add_child(row)
	var bought: String = r.get("bought", "")
	var stone: Dictionary = flow.jeweler.stone(bought) if bought != "" else {}
	if not stone.is_empty():    # the quick way out, for one not worth setting
		var loose: int = Jewelry.loose(stone)
		var side: bool = card.size.y < 700.0    # a short screen: the two buttons share a row
		var foot: Node = card.foot
		if side:
			foot = Ui.hbox(8)
			card.foot.add_child(foot)
		_button(foot, ("Sell loose: %s" if side else "Sell it loose now: %s") % (Ui.money(loose) if loose > 0 else "nothing"),
			Style.GOLD, flow.sell_from_result, Style.INK, 18)
		_button(foot, "Carry on", Style.GREEN, flow.carry_on, Color.WHITE, 22)
		return
	_button(card.foot, "Carry on", Style.GREEN, flow.carry_on, Color.WHITE, 22)

## "7 visits, 4.1 stars each on average. 2 waited too long.", or "" for a day with nobody.
static func review_words(scores: Array, kept: int) -> String:
	if scores.is_empty():
		return ""
	var sum := 0.0
	for s in scores:
		sum += s
	var words := "%d %s, %.1f stars each on average." % [scores.size(), "visit" if scores.size() == 1 else "visits",
		sum / scores.size() / 20.0]
	if kept > 0:
		words += " %d waited too long." % kept
	return words

static func star_change(points: float) -> String:
	return "%s%.2f stars" % ["+" if points >= 0 else "-", absf(points) / 20.0]

## On the day everybody is paid: what it comes to, and a warning while the register looks short.
static func _payday_tip(body: Container, when: String) -> void:
	if Ledger.payday(Game.day) != Game.day:
		return
	var wages := Ledger.back(Game.books) + Business.owed(Game.staff) + Business.wages(Game.staff)
	var gran := Ledger.gran_due(Game.books)
	var parts: Array = []
	if wages > 0:
		parts.append("%s wages" % Ui.money(wages))
	parts.append("the rent and power bill")
	if gran > 0:
		parts.append("%s for Grandma" % Ui.money(gran))
	var words := "%s: %s." % [when, ", then ".join(parts)]
	# The bill is kept back before she is paid, and nobody takes the last of the register.
	var bill := Ledger.total(Game.books) + Ledger.rent(Game.expansion) + Ledger.power(Game.tools, Game.upgrades) \
		+ Ledger.interest(Game.books)
	if Game.money < wages + bill + gran + Ledger.FLOAT:
		words += " The register has only %s so far: what it cannot cover stays owed." % Ui.money(Game.money)
	_tip(body, words)

static func summary(card: Control, flow: Node, keep_place := false) -> void:
	var place := 0
	var scroll: ScrollContainer = card.body.get_parent()
	if keep_place:
		place = scroll.scroll_vertical
	card.clear()
	var done := Game.day - 1
	card.body.add_child(Ui.text("Day %d done" % done, 30, Style.PLUM, true))
	var earned: int = flow.day_earned
	card.body.add_child(Ui.text("Register: %s" % Ui.money(Game.money), 22, Style.INK, true))
	var today := "Today: %s" % flow.signed(earned)
	var out: Array = []
	if flow.day_wages > 0:
		out.append("%s wages" % Ui.money(flow.day_wages))
	if flow.day_bills > 0:
		out.append("%s bills" % Ui.money(flow.day_bills))
	if flow.day_gran > 0:
		out.append("%s to Grandma" % Ui.money(flow.day_gran))
	if not out.is_empty():
		var last: String = out.pop_back()
		today += ", after %s" % (last if out.is_empty() else "%s and %s" % [", ".join(out), last])
	card.body.add_child(Ui.text(today, 18, Style.GREEN if earned >= 0 else Style.RED, true))
	var row := Ui.hbox()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	var stars := Stars.new(26.0)
	stars.value = Game.stars()
	row.add_child(stars)
	row.add_child(Style.label(star_change(flow.day_stars), 17, Style.SOFT))
	card.body.add_child(row)
	var reviews := review_words(flow.day_scores, flow.day_kept)
	if reviews != "":
		card.body.add_child(Ui.text(reviews, 16, Style.PLUM, true))
	_level_bar(card.body)
	var safe: String = flow.jeweler.safe_words()
	if safe != "":
		card.body.add_child(Ui.text(safe, 16, Style.PLUM, true))
	for words in flow.day_news:
		_tip(card.body, words)
	if not Days.TUTORIAL.has(Game.day):
		_payday_tip(card.body, "Payday is tomorrow")
	for entry in flow.day_log:
		var color: Color = Style.GREEN.darkened(0.25) if entry.good > 0 else (Style.RED.darkened(0.1) if entry.good < 0 else Style.PLUM)
		card.body.add_child(Ui.text(entry.text, 16, color))
	if done == 5:
		_tip(card.body, "That's the last lesson. From tomorrow anything can walk in, and you keep your own counters "
			+ "stocked: see the office. The handbook is always there.")
	elif done > 5 and Game.stock.size() < flow.capacity():
		var gaps: int = flow.capacity() - Game.stock.size()
		card.body.add_child(Ui.text("The counters have %d empty %s. Restock in the office."
			% [gaps, "place" if gaps == 1 else "places"], 16, Style.PLUM, true))
	_bench_button(card.foot, flow)
	_button(card.foot, "Open the office", Style.GOLD, flow.open_office, Style.INK, 22)
	_button(card.foot, "Open day %d" % Game.day, Style.GREEN, flow.next_day, Color.WHITE, 22)
	_button(card.foot, "Title screen", Style.PAPER, flow.show_title, Style.INK, 17)
	if keep_place:
		_restore.call_deferred(scroll, place)

static func _restore(scroll: ScrollContainer, place: int) -> void:
	scroll.set_deferred("scroll_vertical", place)

## The shop's level and how far it is to the next.
static func _level_bar(box: Node) -> void:
	var next := Business.next_level_at(Game.level)
	var words := "Shop level %d, the best there is" % Game.level
	if next > 0:
		words = "Shop level %d: %d experience to level %d" % [Game.level, maxi(0, next - Game.xp), Game.level + 1]
	box.add_child(Ui.text(words, 16, Style.PLUM, true))
	if next == 0:
		return
	var bar := ProgressBar.new()
	bar.min_value = Business.LEVELS[Game.level - 1]
	bar.max_value = next
	bar.value = Game.xp
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(0, 14)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_stylebox_override("background", Style.box(Style.PAPER, 7, 2, Style.INK, 0))
	bar.add_theme_stylebox_override("fill", Style.box(Style.TEAL, 7, 2, Style.INK, 0))
	box.add_child(bar)

# ---------------------------------------------------------------- the cutting desk's cards

static func choose_cut(card: Control, flow: Node, species: String, cuts: Array) -> void:
	card.clear()
	card.body.add_child(Ui.text("Which cut?", 28, Style.PLUM, true))
	card.body.add_child(Ui.text("A rough %s. The harder the cut, the more it can make: an 80%% cut makes 80%% of it."
		% Gems.SPECIES[species].one, 17, Style.INK, true))
	for cut in cuts:
		_button(card.body, "%s  -  a perfect one makes %s" % [Business.CUTS[cut].name, Ui.money(Business.perfect_profit(species, cut))], Style.GOLD,
			flow.desk.cut_own.bind(flow.desk.choosing, cut), Style.INK, 18)
	_button(card.foot, "Back to the office", Style.PAPER, flow.back_to_office.bind("desk"))

static func lesson_result(card: Control, flow: Node, cut: String, score: float, passed: bool) -> void:
	card.clear()
	var name: String = Business.CUTS[cut].name
	if passed:
		card.body.add_child(Ui.text("Cut learned!", 34, Style.GREEN, true))
		card.body.add_child(Ui.text(name, 24, Style.PLUM, true))
		card.body.add_child(Ui.text("You scored %d%% on glass. Customers can ask you for it now, and you can cut your own rough with it."
			% roundi(score * 100.0), 18, Style.INK, true))
		_button(card.foot, "Back to the office", Style.GREEN, flow.back_to_office.bind("desk"), Color.WHITE, 22)
		return
	card.body.add_child(Ui.text("Not quite yet", 30, Style.RED, true))
	card.body.add_child(Ui.text("%s: you scored %d%%, and %d%% passes. The fee is paid, so try as often as you like."
		% [name, roundi(score * 100.0), roundi(Business.LESSON_PASS * 100.0)], 18, Style.INK, true))
	_button(card.foot, "Try again", Style.GREEN, flow.desk.lesson.bind(cut), Color.WHITE, 22)
	_button(card.foot, "Back to the office", Style.PAPER, flow.back_to_office.bind("desk"))
