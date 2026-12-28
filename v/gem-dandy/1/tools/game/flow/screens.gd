extends RefCounted
## What goes on each card: title, day intro, verdict form, result, day summary.

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const Ui = preload("res://flow/ui.gd")
const Stars = preload("res://flow/stars.gd")
const Hints = preload("res://flow/hints.gd")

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
	_button(card.foot, "Sound: on" if Game.sound else "Sound: off", Style.PAPER, flow.toggle_sound)

static func intro(card: Control, flow: Node) -> void:
	card.clear()
	var name := "Open for business"
	var text := "%d customers today. Buyers, sellers and stones to appraise. Take care with each call." % flow.jobs.size()
	if Days.TUTORIAL.has(Game.day):
		name = Days.TUTORIAL[Game.day].title
		text = Days.TUTORIAL[Game.day].text
	card.body.add_child(Ui.text("Day %d" % Game.day, 18, Style.SOFT, true))
	card.body.add_child(Ui.text(name, 30, Style.PLUM, true))
	card.body.add_child(Ui.text(text, 19, Style.INK, true))
	_button(card.foot, "Open the door", Style.GREEN, flow.open_door, Color.WHITE, 22)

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
			text += "  -  %s" % Ui.money(Gems.value(kind, stone.carats))
		_button(card.body, text, fill, flow.give_verdict.bind(kind), Style.INK, 18)
	var row := Ui.hbox()
	card.foot.add_child(row)
	_button(row, "Back", Style.PAPER, flow.back_to_stone)
	_button(row, "Handbook", Style.TEAL, flow.toggle_handbook, Color.WHITE)

static func result(card: Control, flow: Node) -> void:
	card.clear()
	var r: Dictionary = flow.result
	card.body.add_child(Ui.text(r.head, 32, r.color, true))
	card.body.add_child(Ui.text("%s: \"%s\"" % [r.who, r.say], 17, Style.SOFT, true))
	for line in r.lines:
		card.body.add_child(Ui.text(line.text, 18, line.color))
	if r.stars != 0:
		var row := Ui.hbox()
		row.alignment = BoxContainer.ALIGNMENT_CENTER
		var stars := Stars.new(22.0)
		stars.value = Game.stars()
		row.add_child(stars)
		row.add_child(Style.label(star_change(r.stars), 18, Style.GREEN if r.stars > 0 else Style.RED))
		card.body.add_child(row)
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
	var earned: int = Game.money - flow.day_money
	card.body.add_child(Ui.text("Till: %s" % Ui.money(Game.money), 22, Style.INK, true))
	card.body.add_child(Ui.text("Today: %s" % flow.signed(earned), 18, Style.GREEN if earned >= 0 else Style.RED, true))
	var row := Ui.hbox()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	var stars := Stars.new(26.0)
	stars.value = Game.stars()
	row.add_child(stars)
	row.add_child(Style.label(star_change(Game.reputation - flow.day_rep), 17, Style.SOFT))
	card.body.add_child(row)
	for entry in flow.day_log:
		var color: Color = Style.GREEN.darkened(0.25) if entry.good > 0 else (Style.RED.darkened(0.1) if entry.good < 0 else Style.PLUM)
		card.body.add_child(Ui.text(entry.text, 16, color))
	if done == 5:
		_tip(card.body, "That's the last lesson. From tomorrow, anything can walk in. The handbook is always there.")
	card.body.add_child(Ui.text("Grow the shop", 24, Style.PLUM, true))
	for u in Days.UPGRADES:
		var owned: bool = u.id in Game.upgrades
		var b := _button(card.body, "%s  -  %s" % [u.name, "yours" if owned else Ui.money(u.price)],
			Style.TEAL.lightened(0.55) if owned else Style.GOLD, flow.buy_upgrade.bind(u.id), Style.INK, 18)
		b.disabled = owned or Game.money < u.price
		card.body.add_child(Ui.text(u.text, 15, Style.SOFT, true))
	_button(card.foot, "Open day %d" % Game.day, Style.GREEN, flow.next_day, Color.WHITE, 22)
	_button(card.foot, "Title screen", Style.PAPER, flow.show_title, Style.INK, 17)
	if keep_place:
		_restore.call_deferred(scroll, place)

static func _restore(scroll: ScrollContainer, place: int) -> void:
	scroll.set_deferred("scroll_vertical", place)
