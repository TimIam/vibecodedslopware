extends Node
## The days, the customers' jobs and every 2D screen except the loupe view and handbook.
## Every button calls one of the plain functions below, so tests and dev_command play the same game.
##   mode:  title, intro, job, summary
##   stage (in a job): walking, greet, checkout, register, done          (buyers)
##                     walking, greet, stone, loupe, verdict, offer, result   (stones)
##                     leaving

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const People = preload("res://flow/people.gd")
const Ui = preload("res://flow/ui.gd")
const Card = preload("res://flow/card.gd")
const Dialog = preload("res://flow/dialog.gd")
const Hud = preload("res://flow/hud.gd")
const Register = preload("res://flow/register.gd")
const Pointer = preload("res://flow/pointer.gd")
const Screens = preload("res://flow/screens.gd")
const Hints = preload("res://flow/hints.gd")

var main: Node
var fast := false              # tests: no walking in and no pauses
var rng := RandomNumberGenerator.new()
var mode := "title"
var stage := ""
var stock: Array = []
var jobs: Array = []
var job: Dictionary = {}
var job_index := -1
var day_log: Array = []        # {text, good: 1 | 0 | -1}
var day_money := 0             # money and reputation when the day began
var day_rep := 0
var seen := {}                 # features tapped in this stone
var tools_used := {}
var looked_up := false         # the handbook was open on this stone's tab
var customer_id := -1
var result: Dictionary = {}    # what the result card shows
var confirm_new := false
var highlighted: Array = []    # pieces with arrows over them: only ever the order being fetched

var hud: Control
var dialog: Control
var register: Control
var verdict_card: Control
var title_card: Control
var intro_card: Control
var result_card: Control
var summary_card: Control
var pointer: Control
var _toast: PanelContainer
var _toast_tween: Tween
var _token := 0                # bumps whenever the scene moves on, so late timers are ignored
var _queue: Array = []         # people not yet seen today

func setup(owner_main: Node) -> void:
	main = owner_main
	rng.randomize()
	hud = Hud.new()
	main.under.add_child(hud)
	dialog = Dialog.new()
	main.under.add_child(dialog)
	register = Register.new()
	main.over.add_child(register)
	verdict_card = Card.new(440.0, 0.35)
	verdict_card.name = "Verdict"
	main.over.add_child(verdict_card)
	title_card = Card.new(400.0, 0.0)
	title_card.name = "Title"
	title_card.low = true
	intro_card = Card.new(430.0, 0.25)
	intro_card.name = "Intro"
	result_card = Card.new(440.0, 0.35)
	result_card.name = "Result"
	summary_card = Card.new(480.0, 0.45)
	summary_card.name = "Summary"
	main.over.add_child(result_card)    # beside an open handbook, like the verdict form
	for c in [title_card, intro_card, summary_card]:
		main.top.add_child(c)
	_toast = Style.panel(Style.CREAM, 16, 8)
	_toast.name = "Toast"
	_toast.visible = false
	_toast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast.add_child(Style.label("", 26, Style.GREEN))
	main.top.add_child(_toast)
	pointer = Pointer.new()
	main.top.add_child(pointer)

	hud.book_pressed.connect(toggle_handbook)
	hud.sound_pressed.connect(toggle_sound)
	register.finished.connect(_on_sale)
	register.money_moved.connect(func(amount, to_customer): main.shop.spawn_money(amount, to_customer))
	register.drawer.connect(func(open): main.shop.open_drawer(open))
	register.shown.connect(func(text): main.shop.show_register_total(text))
	register.mistake.connect(func(_text): main.shop.customer_emote(customer_id, "think"))
	main.shop.customer_arrived.connect(_on_arrived)
	main.shop.item_clicked.connect(fetch_item)
	main.shop.register_clicked.connect(open_register)
	main.shop.stone_clicked.connect(open_loupe)
	main.inspect.closed.connect(_on_loupe_closed)
	main.inspect.verdict_requested.connect(open_verdict)
	main.inspect.handbook_requested.connect(toggle_handbook)
	main.inspect.tool_used.connect(func(tool): tools_used[tool] = true)
	main.inspect.seen.connect(func(feature): seen[feature] = true)
	main.handbook.viewed.connect(_on_book_viewed)
	Game.changed.connect(hud.refresh)
	show_title()

func _process(_delta: float) -> void:
	if main == null:
		return
	hud.visible = mode == "job" and not main.inspect.is_open() and stage != "verdict"
	if job.has("stone") and main.handbook.is_open() and Game.handbook_tab == job.stone.species:
		looked_up = true
	var hint: Array = Hints.current(self)
	var area := Rect2(main.under.position, main.under.size)
	var bottom: bool = main.handbook.is_open() and main.portrait()
	if bottom:
		area = Rect2(Vector2.ZERO, main.screen_size())
	pointer.point(hint[0], hint[1], area, bottom)

# ---------------------------------------------------------------- title and days

func _clear_screens() -> void:
	_token += 1
	stage = ""
	job = {}
	for c in [title_card, intro_card, result_card, summary_card, verdict_card, dialog]:
		c.visible = false
	register.close()
	if main.inspect.is_open():
		main.inspect.close()
	if main.handbook.is_open():
		main.handbook.close()
	main.shop.clear_customers()
	_tidy_counter()

## Nothing of one order may outlive it: arrows, pieces on the counter, the total, the drawer.
func _tidy_counter() -> void:
	_highlight([])
	main.shop.clear_counter()
	main.shop.show_register_total("")
	main.shop.open_drawer(false)

func _highlight(ids: Array) -> void:
	highlighted = ids.duplicate()
	main.shop.highlight_items(highlighted)

func show_title() -> void:
	_clear_screens()
	mode = "title"
	confirm_new = false
	hud.visible = false
	main.shop.set_upgrades(Game.upgrades)
	main.shop.set_view("title")
	Screens.title(title_card, self)
	title_card.visible = true

func new_game() -> void:
	Game.reset()
	Game.started = true
	Game.save_game()
	start_day()

## The title's "new shop" button asks twice when there is a shop to lose.
func ask_new_game() -> void:
	if Game.started and not confirm_new:
		confirm_new = true
		Screens.title(title_card, self)
		return
	new_game()

func continue_game() -> void:
	start_day()

func start_day() -> void:
	_clear_screens()
	mode = "intro"
	stock = Days.stock(rng, "sidecases" in Game.upgrades)
	main.shop.set_upgrades(Game.upgrades)
	main.shop.set_stock(stock)
	main.shop.set_view("counter")
	jobs = _make_jobs()
	job_index = -1
	day_log = []
	day_money = Game.money
	day_rep = Game.reputation
	_queue = []
	Game.started = true
	Game.save_game()
	hud.refresh()
	Screens.intro(intro_card, self)
	intro_card.visible = true

func _make_jobs() -> Array:
	if Days.TUTORIAL.has(Game.day):
		return (Days.TUTORIAL[Game.day].jobs as Array).duplicate(true)
	return Days.normal_jobs(rng, Game.upgrades, Game.money)

func tutorial() -> bool:
	return Days.TUTORIAL.has(Game.day)

func open_door() -> void:
	if mode != "intro":
		return
	mode = "job"
	intro_card.visible = false
	Sfx.play("click")
	_next_job()

# ---------------------------------------------------------------- one customer

func _person() -> Dictionary:
	if _queue.is_empty():
		_queue = People.PEOPLE.duplicate()
	return _queue.pop_at(rng.randi() % _queue.size())

func _prepare(spec: Dictionary) -> Dictionary:
	var j := spec.duplicate(true)
	j["person"] = _person()
	j["happy"] = true
	if j.type == "buy":
		if stock.size() < int(j.count):
			stock = Days.stock(rng, "sidecases" in Game.upgrades)
			main.shop.set_stock(stock)
		var pool := stock.duplicate()
		var items := []
		for i in int(j.count):
			items.append(pool.pop_at(rng.randi() % pool.size()))
		j["items"] = items
		j["remaining"] = items.map(func(it): return it.id)
		var names: Array = items.map(func(it): return it.name)
		j["line"] = People.pick(People.BUY, rng).replace("{item}", " and the ".join(PackedStringArray(names)))
	else:
		j["stone"] = Gems.make_stone(j["case"], rng, int(j.get("herrings", 0)), float(j.get("carats", 0.0)))
		var claim := Days.claim_of(j.stone.species)
		j["claim"] = claim
		j["asking"] = Days.offer_for(claim, j.stone.carats)
		j["line"] = People.pick(People.SELL if j.type == "sell" else People.APPRAISE, rng)
	return j

func _next_job() -> void:
	_token += 1
	job_index += 1
	if job_index >= jobs.size():
		end_day()
		return
	job = _prepare(jobs[job_index])
	seen = {}
	tools_used = {}
	looked_up = false
	stage = "walking"
	main.shop.set_view("counter")
	_tidy_counter()
	customer_id = main.shop.spawn_customer(People.look(job.person))
	dialog.say("The bell rings", "Here comes %s." % job.person.name)
	if fast:
		_greet()
	else:
		get_tree().create_timer(9.0).timeout.connect(_on_late.bind(_token))

func _on_arrived(id: int) -> void:
	if mode == "job" and stage == "walking" and id == customer_id:
		_greet()

## If the shop never says the customer arrived, carry on anyway.
func _on_late(token: int) -> void:
	if token == _token and stage == "walking":
		_greet()

func _talk(line: String, choices: Array) -> void:
	dialog.say(job.person.name, line, choices)
	main.shop.customer_talk(customer_id, clampf(line.length() * 0.045, 1.0, 3.5))

func _greet() -> void:
	stage = "greet"
	main.shop.customer_emote(customer_id, "wave")
	_say_greet()

func _say_greet() -> void:
	var line := "%s %s" % [job.person.hi, job.line]
	if job.type == "buy":
		_highlight(job.remaining)
		var label := "Fetch it" if job.remaining.size() == 1 else "Fetch them"
		_talk(line, [{"text": label, "call": fetch_all}])
	elif job.type == "sell":
		_talk("%s I'm hoping for %s." % [line, Ui.money(job.asking)], [{"text": "Let me look", "call": accept_look}])
	else:
		_talk(line, [{"text": "Let me look", "call": accept_look}])

# ---------------------------------------------------------------- buyers

func fetch_item(item_id: String) -> void:
	if mode != "job" or stage != "greet" or job.type != "buy":
		return
	if not job.remaining.has(item_id):
		var wanted: Array = job.items.filter(func(it): return job.remaining.has(it.id)).map(func(it): return it.name)
		_talk("Not that one. The %s, please." % " and the ".join(PackedStringArray(wanted)),
			[{"text": "Fetch it" if wanted.size() == 1 else "Fetch them", "call": fetch_all}])
		return
	main.shop.take_item(item_id)
	main.shop.cashier_gesture("reach")
	Sfx.play("pop")
	job.remaining.erase(item_id)
	_highlight(job.remaining)
	if not job.remaining.is_empty():
		_say_greet()
		return
	stage = "checkout"
	_talk("Lovely. Ring me up!", [{"text": "Ring it up", "call": open_register}])

func fetch_all() -> void:
	if job.is_empty() or job.type != "buy":
		return
	for id in job.remaining.duplicate():
		fetch_item(id)

func open_register() -> void:
	if mode != "job" or stage != "checkout":
		return
	stage = "register"
	dialog.visible = false
	main.shop.set_view("register")
	register.gentle = Game.day == 1
	register.open(job.items.map(func(it): return {"name": it.name, "price": it.price}), job.method)

func _on_sale(sale: Dictionary) -> void:
	if stage != "register":
		return
	var total: int = sale.total
	var over: int = sale.over
	var tip := int(round(total * 0.1 / 5.0)) * 5 if "plants" in Game.upgrades else 0
	var stars := 0
	if sale.mistakes == 0:
		stars = 2 + (1 if "rug" in Game.upgrades else 0)
	if over > 0:
		stars = -2
	var gain := total - over + tip
	Game.add_money(gain)
	Game.add_reputation(stars)
	Game.stats.sales += 1
	for it in job.items:
		stock = stock.filter(func(s): return s.id != it.id)
	var names: Array = job.items.map(func(it): return it.name)
	var line := "%s bought the %s. %s" % [job.person.name, " and the ".join(PackedStringArray(names)), signed(gain)]
	if over > 0:
		line += " (%s too much change)" % Ui.money(over)
	day_log.append({"text": line, "good": -1 if over > 0 else 1})
	stage = "done"
	main.shop.set_view("counter")
	main.shop.cashier_gesture("cheer")
	main.shop.customer_emote(customer_id, "happy")
	toast(signed(gain), Style.GREEN)
	var words: String = job.person.bye
	if over > 0:
		words = "Ooh, %s extra! %s" % [Ui.money(over), words]
	elif tip > 0:
		words = "Keep %s for the plants. %s" % [Ui.money(tip), words]
	_talk(words, [{"text": "Bye!", "call": carry_on}])

# ---------------------------------------------------------------- stones

func accept_look() -> void:
	if mode != "job" or stage != "greet" or not job.has("stone"):
		return
	stage = "stone"
	main.shop.put_stone(job.stone)
	main.shop.cashier_gesture("reach")
	_say_stone()

func _say_stone() -> void:
	var line := "Here it is. Take your time." if not job.get("looked", false) else "Well? What do you think it is?"
	var choices := [{"text": "Look again" if job.get("looked", false) else "Look with the loupe", "call": open_loupe,
		"fill": Style.TEAL.lightened(0.45)}]
	if job.get("looked", false):
		choices.append({"text": "Make the call", "call": open_verdict})
	_talk(line, choices)

func tools_today() -> Array:
	if Days.TUTORIAL.has(Game.day):
		var tools: Array = Days.TUTORIAL[Game.day].tools
		return tools.duplicate()
	return []

## What the verdict form offers: the day's short list, or everything once the lessons widen.
func answers_today() -> Array:
	if not job.has("stone"):
		return []
	var all: Array = Gems.ANSWERS[job.stone.species]
	if not Days.TUTORIAL.has(Game.day):
		return all.duplicate()
	var short: Array = Days.TUTORIAL[Game.day].answers
	var out: Array = all.filter(func(a): return short.has(a))
	return out if out.has(job.stone.answer) else all.duplicate()

func open_loupe() -> void:
	if mode != "job" or stage != "stone":
		return
	stage = "loupe"
	job["looked"] = true
	dialog.visible = false
	main.inspect.open(job.stone, tools_today())

func _on_loupe_closed() -> void:
	if mode == "job" and stage == "loupe":
		stage = "stone"
		_say_stone()

func open_verdict() -> void:
	if mode != "job" or (stage != "loupe" and stage != "stone"):
		return
	stage = "verdict"
	dialog.visible = false
	Screens.verdict(verdict_card, self)
	verdict_card.visible = true

func back_to_stone() -> void:
	if stage != "verdict":
		return
	verdict_card.visible = false
	if main.inspect.is_open():
		stage = "loupe"
	else:
		stage = "stone"
		_say_stone()

func right_answer() -> String:
	return job.stone.answer if job.has("stone") else ""

## [name of the sign, what it looks like] that settles (or cannot settle) this stone.
func sign_of(stone: Dictionary) -> Array:
	var clue := Gems.clue_for(stone)
	if clue != "":
		return [Gems.FEATURES[clue].name, Gems.FEATURES[clue].see]
	if stone.answer == "lab" and not stone.features.is_empty():
		var f: Dictionary = Gems.FEATURES[stone.features[0]]
		return [f.name, "%s %s" % [f.see, f.means]]
	if stone.truth == "cz":
		return ["The tester", "It said not a diamond, and there were no bubbles or swirls inside."]
	return ["No tell-tale sign", "Nothing inside pointed another way."]

func give_verdict(kind: String) -> bool:
	if mode != "job" or not job.has("stone") or not ["verdict", "loupe", "stone"].has(stage):
		return false
	if not answers_today().has(kind):
		return false
	var stone: Dictionary = job.stone
	var right: bool = kind == stone.answer
	var spare_lab: bool = kind == "lab" and not right
	job["call"] = kind
	job["right"] = right
	job["known"] = stone.truth if kind == "lab" else kind
	stage = "offer" if job.type == "sell" else "result"
	verdict_card.visible = false
	if main.inspect.is_open():
		main.inspect.close()
	var stars := 0
	if right:
		stars = Days.STARS_RIGHT + (1 if "rug" in Game.upgrades else 0)
		Game.stats.right += 1
	elif not spare_lab:
		stars = Days.STARS_WRONG
		Game.stats.wrong += 1
	Game.add_reputation(stars)
	job["stars"] = stars
	if job.type == "sell":
		if kind == "lab":
			Game.add_money(-Days.LAB_FEE)
		job["offer"] = Days.offer_for(job.known, stone.carats)
		main.shop.set_view("counter")
		_say_offer()
	else:
		_appraised()
	return true

func fee() -> int:
	return Days.GRAND_FEE if "chandelier" in Game.upgrades else Days.FEE

func _appraised() -> void:
	var stone: Dictionary = job.stone
	var lines := []
	var money := 0
	if job.right:
		money = fee()
		lines.append({"text": "Appraisal fee: %s" % signed(money), "color": Style.GREEN})
	elif job.call == "lab":
		money = fee() - Days.LAB_FEE
		lines.append({"text": "You could have read this one yourself. Fee %s, less the laboratory's %s."
			% [Ui.money(fee()), Ui.money(Days.LAB_FEE)], "color": Style.PLUM})
	else:
		money = -Days.SORRY
		lines.append({"text": "No fee, and %s to say sorry: %s" % [Ui.money(Days.SORRY), signed(money)], "color": Style.RED})
	Game.add_money(money)
	var worth := Gems.value(stone.truth, stone.carats)
	lines.append({"text": "At %.1f carats it is worth about %s." % [stone.carats, Ui.money(worth)], "color": Style.INK})
	_log_stone(money)
	_show_result(lines)

## The seller's turn: the price follows what you called the stone.
func _say_offer() -> void:
	var offer: int = job.offer
	var said := "You call it: %s." % Gems.kind_name(job.call)
	if job.call == "lab":
		said = "The laboratory says: %s." % Gems.kind_name(job.known)
	var choices := []
	if offer > 0:
		var short: bool = Game.money < offer
		choices.append({"text": ("Till is short of %s" if short else "Offer %s") % Ui.money(offer), "call": accept_offer,
			"fill": Style.GREEN.lightened(0.35), "off": short})
		said += " The shop can pay %s." % Ui.money(offer)
	else:
		said += " Not worth buying."
	choices.append({"text": "No, thank you", "call": refuse_offer, "fill": Style.PAPER})
	_talk("%s So, what's it to be?" % said, choices)

func accept_offer() -> void:
	if mode != "job" or stage != "offer" or job.offer <= 0 or Game.money < job.offer:
		return
	var stone: Dictionary = job.stone
	var offer: int = job.offer
	var real := Gems.value(stone.truth, stone.carats)
	var lines := []
	var money := -Days.LAB_FEE if job.call == "lab" else 0
	if offer < Days.offer_for(stone.truth, stone.carats) * 0.9:
		job.happy = false
		lines.append({"text": "\"Only %s? It's worth more than that. I'm taking it elsewhere.\"" % Ui.money(offer),
			"color": Style.RED})
	else:
		main.shop.spawn_money(offer, true)
		Game.add_money(-offer)
		Game.add_money(real)
		Game.stats.sales += 1
		var gain := real - offer
		money += gain
		if gain >= 0:
			Sfx.play("kaching")
			lines.append({"text": "You paid %s and sold it on for %s." % [Ui.money(offer), Ui.money(real)], "color": Style.INK})
			lines.append({"text": "You made %s." % Ui.money(gain), "color": Style.GREEN})
		else:
			lines.append({"text": "You paid %s. It is only worth %s." % [Ui.money(offer), Ui.money(real)], "color": Style.INK})
			lines.append({"text": "You lost %s." % Ui.money(-gain), "color": Style.RED})
	if job.call == "lab":
		lines.append({"text": "Laboratory fee: -%s" % Ui.money(Days.LAB_FEE), "color": Style.SOFT})
	_log_stone(money)
	_show_result(lines)

func refuse_offer() -> void:
	if mode != "job" or stage != "offer":
		return
	var stone: Dictionary = job.stone
	var lines := []
	var money := -Days.LAB_FEE if job.call == "lab" else 0
	if job.right and Gems.value(stone.truth, stone.carats) < Gems.value(job.claim, stone.carats):
		Game.add_money(Days.HONEST_FEE)
		money += Days.HONEST_FEE
		lines.append({"text": "\"Fair enough. Here's %s for the honest look.\"" % Ui.money(Days.HONEST_FEE), "color": Style.GREEN})
		lines.append({"text": "Paying %s for it would have hurt." % Ui.money(job.asking), "color": Style.INK})
	elif job.right:
		lines.append({"text": "You let it go. No harm done.", "color": Style.INK})
	else:
		job.happy = false
		lines.append({"text": "They take their stone elsewhere, not impressed.", "color": Style.INK})
	if job.call == "lab":
		lines.append({"text": "Laboratory fee: -%s" % Ui.money(Days.LAB_FEE), "color": Style.SOFT})
	_log_stone(money)
	_show_result(lines)

func _log_stone(money: int) -> void:
	var stone: Dictionary = job.stone
	var clue: String = sign_of(stone)[0]
	var truth := Gems.kind_name(stone.truth)
	var text := ""
	var good := 1
	if job.right:
		text = "%s: %s, called right (%s)." % [job.person.name,
			"sent to the laboratory" if job.call == "lab" else Gems.kind_name(job.call), clue]
	elif job.call == "lab":
		good = 0
		text = "%s: the laboratory did your reading: %s (%s)." % [job.person.name, truth, clue]
	else:
		good = -1
		text = "%s: you said %s. It was %s. The sign: %s." % [job.person.name, Gems.kind_name(job.call), truth, clue]
		if stone.answer == "lab":
			text = "%s: you said %s. Only a laboratory could tell (%s): it was %s." % [job.person.name,
				Gems.kind_name(job.call), clue, truth]
	if money != 0:
		text += " %s" % signed(money)
	day_log.append({"text": text, "good": good})

func _show_result(money_lines: Array) -> void:
	var stone: Dictionary = job.stone
	var clue := sign_of(stone)
	var head := "Right call!"
	var color: Color = Style.GREEN
	if not job.right:
		job.happy = false
		head = "Not quite"
		color = Style.RED
		if job.call == "lab":
			job.happy = true
			head = "The lab did the work"
			color = Style.PLUM
	var lines := []
	if stone.answer == "lab":
		lines.append({"text": "The right call here was: send it to a laboratory.", "color": Style.INK})
		lines.append({"text": "The laboratory says: %s." % Gems.kind_name(stone.truth), "color": Style.INK})
	else:
		lines.append({"text": "It is: %s." % Gems.kind_name(stone.truth), "color": Style.INK})
	lines.append({"text": "The sign: %s. %s" % [clue[0], clue[1]], "color": Style.PLUM})
	lines.append_array(money_lines)
	result = {"head": head, "color": color, "lines": lines, "stars": job.stars,
		"say": People.pick(People.PLEASED if job.happy else People.PUT_OUT, rng), "who": job.person.name}
	stage = "result"
	dialog.visible = false
	main.shop.customer_emote(customer_id, "happy" if job.happy else "angry")
	main.shop.cashier_gesture("cheer" if job.right else "shrug")
	Sfx.play("good" if job.right else "bad")
	Screens.result(result_card, self)
	result_card.visible = true

# ---------------------------------------------------------------- moving on

func carry_on() -> void:
	if mode != "job" or (stage != "result" and stage != "done"):
		return
	result_card.visible = false
	dialog.visible = false
	_tidy_counter()
	main.shop.set_stock(stock)
	main.shop.set_view("counter")
	stage = "leaving"
	_token += 1
	Game.save_game()    # "Continue" keeps what each customer earned
	main.shop.customer_leave(customer_id, job.happy)
	if fast:
		_next_job()
	else:
		get_tree().create_timer(1.3).timeout.connect(_after_leaving.bind(_token))

func _after_leaving(token: int) -> void:
	if token == _token and stage == "leaving":
		_next_job()

func end_day() -> void:
	_token += 1
	mode = "summary"
	stage = ""
	job = {}
	_tidy_counter()
	dialog.visible = false
	hud.visible = false
	if main.handbook.is_open():
		main.handbook.close()
	Game.day += 1
	Game.save_game()
	Sfx.play("kaching")
	Screens.summary(summary_card, self)
	summary_card.visible = true

func next_day() -> void:
	if mode == "summary":
		start_day()

func buy_upgrade(id: String) -> bool:
	if mode != "summary" or id in Game.upgrades:
		return false
	for u in Days.UPGRADES:
		if u.id == id and Game.money >= u.price:
			Game.upgrades.append(id)
			Game.add_money(-u.price)
			main.shop.set_upgrades(Game.upgrades)
			Game.save_game()
			Sfx.play("kaching")
			Screens.summary(summary_card, self, true)
			return true
	return false

# ---------------------------------------------------------------- bits

func toggle_handbook() -> void:
	main.handbook.toggle()

func toggle_sound() -> void:
	Game.sound = not Game.sound
	Game.save_game()
	Sfx.play("click")
	hud.refresh()
	if mode == "title":
		Screens.title(title_card, self)

func _on_book_viewed(tab: String) -> void:
	if job.has("stone") and tab == job.stone.species:
		looked_up = true

static func signed(n: int) -> String:
	return ("+" if n >= 0 else "") + Ui.money(n)

func toast(text: String, color: Color) -> void:
	var label: Label = _toast.get_child(0)
	label.text = text
	label.add_theme_color_override("font_color", color)
	_toast.reset_size()
	var s: Vector2 = main.screen_size()
	_toast.position = Vector2(main.under.position.x + (main.under.size.x - _toast.get_combined_minimum_size().x) * 0.5,
		s.y * 0.36)
	_toast.visible = true
	_toast.modulate.a = 1.0
	if _toast_tween:
		_toast_tween.kill()
	_toast_tween = create_tween()
	_toast_tween.tween_property(_toast, "position:y", s.y * 0.30, 1.2)
	_toast_tween.parallel().tween_property(_toast, "modulate:a", 0.0, 0.4).set_delay(0.8)
	_toast_tween.tween_callback(_toast.hide)

# ---------------------------------------------------------------- tests and pictures

## Does the current step correctly, as if the right button had been pressed.
func skip() -> void:
	if mode == "title":
		new_game()
	elif mode == "intro":
		open_door()
	elif mode == "summary":
		next_day()
	else:
		match stage:
			"walking":
				_greet()
			"greet":
				if job.type == "buy":
					fetch_all()
				else:
					accept_look()
			"checkout":
				open_register()
			"register":
				register.auto_step()
			"stone":
				open_loupe()
			"loupe":
				for f in job.stone.features.slice(0, 1):
					main.inspect.look_at_feature(f)
				open_verdict()
			"verdict":
				give_verdict(right_answer())
			"offer":
				if job.offer > 0 and Game.money >= job.offer and job.right:
					accept_offer()
				else:
					refuse_offer()
			"result", "done":
				carry_on()
			"leaving":
				_next_job()

## Puts this customer next and lets them in.
func _force_job(spec: Dictionary) -> void:
	if mode != "job":
		if mode != "intro":
			start_day()
		mode = "job"
		intro_card.visible = false
	_token += 1
	stage = ""
	for c in [result_card, verdict_card]:
		c.visible = false
	register.close()
	if main.inspect.is_open():
		main.inspect.close()
	if main.handbook.is_open():
		main.handbook.close()
	main.shop.clear_customers()
	_tidy_counter()
	main.shop.set_stock(stock)    # anything half fetched goes back in its case
	job_index = maxi(job_index, -1)
	jobs.insert(mini(job_index + 1, jobs.size()), spec)
	_next_job()

func state() -> Dictionary:
	var d := {"mode": mode, "stage": stage, "day": Game.day, "money": Game.money, "reputation": Game.reputation,
		"upgrades": Game.upgrades, "job": job_index, "jobs": jobs.size(), "hint": pointer.text if pointer else ""}
	if not job.is_empty():
		d["type"] = job.type
		if job.has("stone"):
			d["case"] = job["case"]
			d["answer"] = job.stone.answer
			d["offer"] = job.get("offer", 0)
	if register.step != "":
		d["register"] = register.step
	return d

## For tests and pictures, on this computer only. See CONTRACT.md.
func dev_command(command: String) -> String:
	if not Game.is_local():
		return "{}"
	var p := command.split(":")
	var arg := p[1] if p.size() > 1 else ""
	match p[0]:
		"new":
			new_game()
		"title":
			show_title()
		"day":
			Game.day = maxi(1, int(arg))
			start_day()
		"skip":
			skip()
		"loupe":
			if Gems.CASES.has(arg):
				_force_job({"type": "appraise", "case": arg, "carats": 1.0})
				if stage == "walking":
					_greet()
				accept_look()
				open_loupe()
				if p.size() > 2:
					main.inspect.open(job.stone, [])    # any tool, whatever the day allows
					main.inspect.use_tool(p[2])
		"handbook":
			main.handbook.open(arg)
		"view":
			main.shop.set_view(arg)
		"customer":
			if arg == "buy":
				_force_job({"type": "buy", "count": 2, "method": "cash"})
			elif (arg == "sell" or arg == "appraise") and p.size() > 2 and Gems.CASES.has(p[2]):
				var carats := Days.carats_for(p[2], arg, Game.money, rng)
				_force_job({"type": arg, "case": p[2], "carats": carats})
		"verdict":
			give_verdict(arg)
		"close":
			if main.handbook.is_open():
				main.handbook.close()
			elif stage == "verdict":
				back_to_stone()
			elif main.inspect.is_open():
				main.inspect.close()
	return JSON.stringify(state())
