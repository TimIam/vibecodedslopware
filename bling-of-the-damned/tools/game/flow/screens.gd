extends RefCounted
## What goes on each card: title, day intro, verdict form, result, day summary.

const Touch = preload("res://ui/touch.gd")
const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const Barter = preload("res://barter/rules.gd")
const Business = preload("res://data/business.gd")
const Ui = preload("res://flow/ui.gd")
const Stars = preload("res://flow/stars.gd")
const Hints = preload("res://flow/hints.gd")
const Portrait = preload("res://cut/portrait.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Loot = preload("res://data/loot.gd")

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
	p.add_theme_stylebox_override("panel", Style.box(Color("#f0cf74"), 12, 2, Style.INK, 8))
	p.add_child(Ui.text(text, 16, Style.INK, true))
	box.add_child(p)

static func title(card: Control, flow: Node) -> void:
	card.clear()
	card.body.add_child(Ui.text("Bling of the Damned", 48, Style.PINK.darkened(0.1), true))
	card.body.add_child(Ui.text("Every hero needs a ring. Nobody asked who makes them.", 18, Style.SOFT, true))
	if Game.started:
		_button(card.foot, "Continue: day %d, %s" % [Game.day, Ui.money(Game.money)], Style.GREEN,
			flow.continue_game, Color.WHITE, 22)
		_button(card.foot, "Really start over? Press again" if flow.confirm_new else "Open a new shop",
			Style.RED.lightened(0.4) if flow.confirm_new else Style.PAPER, flow.ask_new_game)
	else:
		_button(card.foot, "Open the shop", Style.GREEN, flow.ask_new_game, Color.WHITE, 24)
	_ledger_button(card.foot, flow)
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
		elif Game.day == Days.CALM_DAY + 1:
			_tip(card.body, "From today nobody waits for ever. Watch the little bars over their heads.")
		var word := Days.word_of_mouth(Game.reputation)
		if Barter.talk(Game.sour) > 0:
			_tip(card.body, "People are still talking about a low offer: fewer will come in, and good work counts half.")
		elif word > 0:
			_tip(card.body, "Your good name is bringing %d more in today." % word)
		elif word < 0:
			_tip(card.body, "Your rating is keeping people away today.")
	if normal and Game.stock.is_empty():
		_tip(card.body, "Your counters are empty! Restock in the office, or buyers will leave.")
	var wages := Business.wages(Game.staff)
	if normal and wages > Game.money:
		_tip(card.body, "The register can't cover today's wages (%s). Give someone the day off in the office." % Ui.money(wages))
	_button(card.foot, "Open the door", Style.GREEN, flow.open_door, Color.WHITE, 22)
	_bench_button(card.foot, flow)
	if normal:
		_button(card.foot, "Visit the office", Style.GOLD, flow.open_office, Style.INK, 18)

## Between days the bench is a button, once there is anything to do at it.
static func _bench_button(box: Node, flow: Node) -> void:
	if Game.safe.is_empty():
		return
	_button(box, "Jeweler's bench (%d)" % Game.safe.size(), Style.TEAL, flow.jeweler.open.bind(""), Color.WHITE, 18)

## Once anything has been made here there is something in it to read.
static func _ledger_button(box: Node, flow: Node) -> void:
	if not Game.ledger.is_empty():
		_button(box, "The Great Ledger (%d of %d)" % [Game.ledger.size(), Loot.all_keys().size()], Style.PURPLE,
			flow.open_ledger, Color.WHITE, 17)

## Everything there is to make, and the best of each made here so far.
static func ledger(card: Control, flow: Node) -> void:
	card.clear()
	card.body.add_child(Ui.text("The Great Ledger", 30, Style.PLUM, true))
	var found: int = Game.ledger.size()
	var all := Loot.all_keys()
	card.body.add_child(Ui.text("%d of %d pieces of jewelry entered. The best of each is kept." % [found, all.size()] if found < all.size()
		else "Every piece there is. The Night Auditor weeps, quietly, with joy.", 17, Style.INK, true))
	var page := PanelContainer.new()
	page.add_theme_stylebox_override("panel", Style.box(Color("#120d0b"), 7, 2, Color("#6b4716"), 10))
	card.body.add_child(page)
	var lines := Ui.vbox(5)
	page.add_child(lines)
	for key in all:
		var kind: String = key.get_slice(":", 0)
		var gem: String = Gems.SPECIES[key.get_slice(":", 1)].one
		if not Game.ledger.has(key):
			lines.add_child(Ui.text("Not made yet: %s, %s" % [gem, "halo ring" if kind == "halo" else kind], 15, Color("#8d7a5a")))
			continue
		var e: Dictionary = Game.ledger[key]
		lines.add_child(Ui.text(e.name, 17, Loot.RARITY[e.rank].color))
		lines.add_child(Ui.text("%s, quality %d. %d made." % [Loot.rarity_words(e), e.quality, e.made], 14,
			Loot.MASTER_COLOR if Loot.is_master(e) else Color("#c9b083")))
	_button(card.foot, "Close the ledger", Style.PAPER, flow.close_ledger)

static func verdict(card: Control, flow: Node) -> void:
	card.clear()
	var stone: Dictionary = flow.job.stone
	var species: Dictionary = Gems.SPECIES[stone.species]
	card.body.add_child(Ui.text("Make the call", 26, Style.PLUM, true))
	card.body.add_child(Ui.text("It looks like %s. %.1f carats. What is it really?"
		% [("an " if species.one[0] in "ao" else "a ") + species.one, stone.carats], 17, Style.INK, true))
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
	if r.stars != 0:
		var row := Ui.hbox()
		row.alignment = BoxContainer.ALIGNMENT_CENTER
		var stars := Stars.new(22.0)
		stars.value = Game.stars()
		row.add_child(stars)
		var moved: int = r.get("moved", r.stars)    # five stars takes no more, none loses no more
		var words := star_change(moved)
		if moved == 0:
			words = "Already 5 stars" if r.stars > 0 else "No stars to lose"
		row.add_child(Style.label(words, 18, Style.GREEN if moved > 0 else (Style.RED if moved < 0 else Style.SOFT)))
		card.body.add_child(row)
	var bought: String = r.get("bought", "")
	var stone: Dictionary = flow.jeweler.stone(bought) if bought != "" else {}
	if not stone.is_empty():    # the quick way out, for one not worth setting
		var loose: int = Jewelry.loose(stone)
		_button(card.foot, "Sell it loose now: %s" % (Ui.money(loose) if loose > 0 else "nothing"), Style.GOLD,
			flow.sell_from_result, Style.INK, 18)
	_button(card.foot, "Carry on", Style.GREEN, flow.carry_on, Color.WHITE, 22)

static func star_change(points: int) -> String:
	return "%s%.2f stars" % ["+" if points >= 0 else "-", absf(points) / 20.0]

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
	if flow.day_wages > 0:
		today += ", after %s wages" % Ui.money(flow.day_wages)
	card.body.add_child(Ui.text(today, 18, Style.GREEN if earned >= 0 else Style.RED, true))
	var row := Ui.hbox()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	var stars := Stars.new(26.0)
	stars.value = Game.stars()
	row.add_child(stars)
	row.add_child(Style.label(star_change(flow.day_stars), 17, Style.SOFT))
	card.body.add_child(row)
	_level_bar(card.body)
	var safe: String = flow.jeweler.safe_words()
	if safe != "":
		card.body.add_child(Ui.text(safe, 16, Style.PLUM, true))
	for words in flow.day_news:
		_tip(card.body, words)
	var wages := Business.wages(Game.staff)
	if flow.day_short == 0 and not Days.TUTORIAL.has(Game.day) and wages > Game.money:
		_tip(card.body, "The register can't cover day %d's wages (%s) yet. Give someone the day off in the office."
			% [Game.day, Ui.money(wages)])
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
	_ledger_button(card.foot, flow)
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
