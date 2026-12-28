extends Node
## The days, the customers' jobs and every 2D screen except the loupe view and handbook.
## Every button calls one of the plain functions below, so tests and dev_command play the same game.
##   mode:  title, intro, job, summary      (the office and the cutting desk open over title, intro, summary)
##   stage (in a job): walking, greet, checkout, register, done          (buyers)
##                     walking, greet, stone, loupe, verdict, offer, result   (stones)
##                     walking, greet, cutting, result, done                  (cutting orders)
##                     walking, staff, staff_done                             (hired help takes it)
##                     leaving
## Stage two: desk.gd (lessons, own rough, orders) and team.gd (staff).

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const People = preload("res://flow/people.gd")
const Ui = preload("res://flow/ui.gd")
const Card = preload("res://flow/card.gd")
const Dialog = preload("res://flow/dialog.gd")
const Hud = preload("res://flow/hud.gd")
const Register = preload("res://flow/register.gd")
## What a day changes: none of it is saved until the day is over.
const DAY_FIELDS := ["money", "reputation", "xp", "level", "stats", "stock", "rough", "rough_today", "next_piece",
	"staff", "learned", "tools", "upgrades", "expansion", "paid_lessons", "order_taught"]
const Pointer = preload("res://flow/pointer.gd")
const Screens = preload("res://flow/screens.gd")
const Hints = preload("res://flow/hints.gd")
const Business = preload("res://data/business.gd")
const Desk = preload("res://flow/desk.gd")
const Team = preload("res://flow/team.gd")
const News = preload("res://flow/news.gd")

var main: Node
var fast := false              # tests: no walking in and no pauses
var rng := RandomNumberGenerator.new()
var mode := "title"
var stage := ""
var stock: Array:              # the counters: pieces the shop owns (Game.stock)
	get:
		return Game.stock
	set(value):
		Game.stock = value
var desk: RefCounted           # the cutting desk's work (desk.gd)
var team: RefCounted           # hired help (team.gd)
var jobs: Array = []
var job: Dictionary = {}
var job_index := -1
var day_log: Array = []        # {text, good: 1 | 0 | -1}
var day_money := 0             # money and reputation when the day began
var day_rep := 0
var day_earned := 0            # as the day closed, after wages
var day_stars := 0
var day_wages := 0
var day_short := 0             # wages the till could not cover at closing
var last_saved := {}           # the shop as save() last wrote it (tests read this)
var _morning := {}             # the shop as the day began
var day_news: Array = []       # levels reached and staff getting better, for the summary
var office_from := ""          # the mode the office was opened over
var _closing_office := false   # true while we put the office away ourselves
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
var desk_card: Control         # which cut, and how a lesson went
var news: Control
var pointer: Control
var _toast: PanelContainer
var _toast_tween: Tween
var _token := 0                # bumps whenever the scene moves on, so late timers are ignored
var _queue: Array = []         # people not yet seen today

func setup(owner_main: Node) -> void:
	main = owner_main
	rng.randomize()
	desk = Desk.new(self)
	team = Team.new(self)
	hud = Hud.new()
	main.under.add_child(hud)
	dialog = Dialog.new()
	main.under.add_child(dialog)
	register = Register.new()
	main.over.add_child(register)
	register.checkout = main.checkout
	main.checkout.scanned.connect(register.ring_up)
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
	desk_card = Card.new(440.0, 0.45)
	desk_card.name = "DeskCard"
	for c in [title_card, intro_card, summary_card, desk_card]:
		main.top.add_child(c)
	news = News.new()
	main.top.add_child(news)
	_toast = Style.panel(Style.CREAM, 16, 8)
	_toast.name = "Toast"
	_toast.visible = false
	_toast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast.add_child(Style.label("", 22, Style.GREEN))
	main.top.add_child(_toast)
	pointer = Pointer.new()
	main.top.add_child(pointer)
	news.above = pointer.banner    # a level-up never lands on the tutorial's hint
	news.office = main.office
	news.waits_for = [verdict_card, result_card, desk_card]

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
	main.cutting.finished.connect(desk.on_finished)
	main.cutting.cancelled.connect(desk.on_cancelled)
	main.office.closed.connect(_on_office_closed)
	main.office.changed.connect(_on_office_changed)
	main.office.lesson_requested.connect(desk.lesson)
	main.office.cut_requested.connect(desk.own)
	main.office.upgrade_requested.connect(_on_upgrade_requested)
	main.shop.desk_clicked.connect(accept_order)
	Game.changed.connect(hud.refresh)
	show_title()

func _process(_delta: float) -> void:
	if main == null:
		return
	hud.visible = mode == "job" and not main.inspect.is_open() and stage != "verdict" and stage != "cutting"
	if job.has("stone") and main.handbook.is_open() and Game.handbook_tab == job.stone.species:
		looked_up = true
	var hint: Array = Hints.current(self)
	var area := Rect2(main.under.position, main.under.size)
	var bottom: bool = main.handbook.is_open() and main.portrait()
	if bottom:
		area = Rect2(Vector2.ZERO, main.screen_size())
	pointer.point(hint[0], hint[1], area, bottom, hint[2] if hint.size() > 2 else null, _keep_clear())
	# On a phone the hint about the handbook has its own strip under it, so it covers no page.
	main.handbook.set_foot_room(pointer.banner.size.y + 12.0 if bottom and pointer.visible else 0.0)

## What a hint must not sit on: the stone under the loupe, however it is turned, or the till and its totals.
func _keep_clear():
	if main.inspect.is_open():
		return main.inspect.stone_area()
	if stage != "register" or register.cash.is_open():    # the drawer is over the till
		return null
	var room = main.shop.get("room")
	var camera = main.shop.get("camera")
	if room == null or camera == null or room.screen_label == null or room.display_label == null:
		return null
	var at: Vector3 = room.screen_label.global_position
	var till := Rect2(camera.project(at), Vector2.ZERO).expand(camera.project(room.display_label.global_position))
	return till.grow(camera.pixels(at, 0.14))

# ---------------------------------------------------------------- title and days

func _clear_screens() -> void:
	_token += 1
	stage = ""
	job = {}
	for c in [title_card, intro_card, result_card, summary_card, desk_card, verdict_card, dialog, _toast]:
		c.visible = false
	news.dismiss()
	register.close()
	_put_away_desk()
	leave_office()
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
	# A shop saved before the counters held its own stock has none yet: fill them before the office can be opened.
	if Game.started and stock.is_empty() and Game.next_piece == 1:
		_fill_stock(capacity())
	sync_shop()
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
	_stock_the_morning()
	sync_shop()
	main.shop.set_view("counter")
	jobs = _make_jobs()
	job_index = -1
	day_log = []
	day_news = []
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
	return Days.normal_jobs(rng, Game.upgrades, Game.money, Game.expansion, desk.usable())

func tutorial() -> bool:
	return Days.TUTORIAL.has(Game.day)

func open_door() -> void:
	if mode != "intro":
		return
	_begin_job()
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
	if j.type == "cut":
		var wish: String = People.pick(People.CUT, rng)
		j["line"] = wish.replace("{species}", Gems.SPECIES[j.species].one).replace("{cut}", Desk.a_cut(j.cut))
		j["teach"] = not Game.order_taught and not tutorial()
	elif j.type == "buy":
		var pool := stock.duplicate()
		var items := []
		for i in mini(int(j.count), pool.size()):    # only what is really there
			items.append(pool.pop_at(rng.randi() % pool.size()))
		j["items"] = items
		j["remaining"] = items.map(func(it): return it.id)
		var line: String = People.pick(People.BUY, rng)
		if line.begins_with("The {item}"):    # "The superb ruby ring." keeps its "The"
			line = "The " + line.substr(4)
		j["line"] = line.replace("{item}", _spoken(items)) \
			if not items.is_empty() else "Oh! The counters are bare. I'll try somewhere else."
	else:
		j["stone"] = Gems.make_stone(j["case"], rng, int(j.get("herrings", 0)), float(j.get("carats", 0.0)))
		var claim := Days.claim_of(j.stone.species)
		j["claim"] = claim
		j["asking"] = Days.offer_for(claim, j.stone.carats)
		j["line"] = People.pick(People.SELL if j.type == "sell" else People.APPRAISE, rng)
	return j

## "Dewdrop ruby ring and the superb emerald bracelet", to follow a "the".
func _spoken(items: Array) -> String:
	return " and the ".join(PackedStringArray(items.map(func(it): return Business.spoken(it))))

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
	var helper: Dictionary = team.worker(job)
	if helper.is_empty():
		_say_greet()
	else:
		team.start(helper)

func _say_greet() -> void:
	var line := "%s %s" % [job.person.hi, job.line]
	if job.type == "cut":
		_talk(line, [{"text": "Take the job", "call": accept_order, "fill": Style.TEAL.lightened(0.45)},
			{"text": "No, thank you", "call": decline_order, "fill": Style.PAPER}])
	elif job.type == "buy" and job.items.is_empty():
		_talk(line, [{"text": "Sorry!", "call": send_away}])
	elif job.type == "buy":
		_highlight(job.remaining)
		var label := "Fetch it" if job.remaining.size() == 1 else "Fetch them"
		_talk(line, [{"text": label, "call": fetch_all}])
	elif job.type == "sell":
		_talk("%s I'm hoping for %s." % [line, Ui.money(job.asking)], [{"text": "Let me look", "call": accept_look}])
	else:
		_talk(line, [{"text": "Let me look", "call": accept_look}])

# ---------------------------------------------------------------- cutting orders

func accept_order() -> void:
	if not job.is_empty():
		desk.accept_order()

func decline_order() -> void:
	if not job.is_empty():
		desk.decline_order()

# ---------------------------------------------------------------- hired help

func _on_staff_ready(token: int) -> void:
	if token == _token:
		team.finish()

func _on_staff_leave(token: int) -> void:
	if token == _token and stage == "staff_done":
		carry_on()

# ---------------------------------------------------------------- buyers

func fetch_item(item_id: String) -> void:
	if mode != "job" or stage != "greet" or job.type != "buy":
		return
	if not job.remaining.has(item_id):
		item_id = _take_twin(item_id)
	if not job.remaining.has(item_id):
		var wanted: Array = job.items.filter(func(it): return job.remaining.has(it.id))
		_talk("Not that one. The %s, please." % _spoken(wanted),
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

## Two pieces can share a name (two bracelets you cut yourself). Either one will do.
func _take_twin(item_id: String) -> String:
	for piece in stock:
		if piece.id != item_id:
			continue
		for i in job.items.size():
			var asked: Dictionary = job.items[i]
			if job.remaining.has(asked.id) and asked.name == piece.name and asked.price == piece.price:
				job.remaining[job.remaining.find(asked.id)] = item_id
				job.items[i] = piece
				return item_id
	return item_id

## Nothing to sell them.
func send_away() -> void:
	if mode != "job" or stage != "greet" or job.type != "buy" or not job.items.is_empty():
		return
	Game.add_reputation(Days.EMPTY_STARS)
	job.happy = false
	day_log.append({"text": "%s: the counters were empty." % job.person.name, "good": -1})
	Sfx.play("bad")
	toast("Restock in the office after closing", Style.RED)
	_leave()

func tip_on(total: int) -> int:
	return int(round(total * 0.1 / 5.0)) * 5 if "plants" in Game.upgrades else 0

## The pieces leave the counters and the money comes in.
func sold(items: Array, money: int) -> void:
	var gone: Array = items.map(func(it): return it.id)
	stock = stock.filter(func(s): return not gone.has(s.id))
	Game.add_money(money)
	Game.stats.sales += 1
	gain_xp(Business.XP.sale)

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
	register.open(job.items.map(_sale_line), job.method)
	# The boxes show the pieces now, so they are not on the counter as well.
	var boxed: Array = job.items.map(func(it): return it.id)
	main.shop.set_stock(stock.filter(func(s): return not boxed.has(s.id)))

func _sale_line(item: Dictionary) -> Dictionary:
	var line := {"name": item.name, "price": item.price}
	for key in ["kind", "species"]:
		if item.has(key):
			line[key] = item[key]
	return line

func _on_sale(sale: Dictionary) -> void:
	if stage != "register":
		return
	var total: int = sale.total
	var over: int = sale.over
	var tip := tip_on(total)
	var stars := 0
	if sale.mistakes == 0:
		stars = Days.SALE_STARS + (1 if "rug" in Game.upgrades else 0)
	if over > 0:
		stars = -2
	var gain := total - over + tip
	Game.add_reputation(stars)
	sold(job.items, gain)
	var line := "%s bought the %s. %s" % [job.person.name, _spoken(job.items), signed(gain)]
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
	stage = "offer" if job.type == "sell" else "result"
	verdict_card.visible = false
	if main.inspect.is_open():
		main.inspect.close()
	job["stars"] = grade(kind)
	if job.type == "sell":
		if kind == "lab":
			Game.add_money(-Days.LAB_FEE)
		job["offer"] = Days.offer_for(job.known, job.stone.carats)
		main.shop.set_view("counter")
		_say_offer()
	else:
		_appraised()
	return true

## Marks a call on the stone in hand, yours or your appraiser's. Returns the reputation it moved.
func grade(kind: String) -> int:
	var stone: Dictionary = job.stone
	var right: bool = kind == stone.answer
	var spare_lab: bool = kind == "lab" and not right
	job["call"] = kind
	job["right"] = right
	job["known"] = stone.truth if kind == "lab" else kind
	var stars := 0
	if right:
		stars = Days.STARS_RIGHT + (1 if "rug" in Game.upgrades else 0)
		Game.stats.right += 1
		gain_xp(Business.XP.right)
	elif not spare_lab:
		stars = Days.STARS_WRONG
		Game.stats.wrong += 1
	Game.add_reputation(stars)
	return stars

func fee() -> int:
	return Days.GRAND_FEE if "chandelier" in Game.upgrades else Days.FEE

## The fee for the call just graded, or what saying sorry costs.
func pay_appraisal() -> int:
	var money := fee()
	if not job.right:
		money = fee() - Days.LAB_FEE if job.call == "lab" else -Days.SORRY
	Game.add_money(money)
	return money

func _appraised() -> void:
	var stone: Dictionary = job.stone
	var lines := []
	var money := pay_appraisal()
	if job.right:
		lines.append({"text": "Appraisal fee: %s" % signed(money), "color": Style.GREEN})
	elif job.call == "lab":
		lines.append({"text": "You could have read this one yourself. Fee %s, less the laboratory's %s."
			% [Ui.money(fee()), Ui.money(Days.LAB_FEE)], "color": Style.PLUM})
	else:
		lines.append({"text": "No fee, and %s to say sorry: %s" % [Ui.money(Days.SORRY), signed(money)], "color": Style.RED})
	var worth := Gems.value(stone.truth, stone.carats)
	var about := "about %s" % Ui.money(worth) if worth > 0 else Gems.worth_words(worth)
	lines.append({"text": "At %.1f carats it is worth %s." % [stone.carats, about], "color": Style.INK})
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
	var out := buy_stone()
	_log_stone(out.money)
	_show_result(out.lines)

## The last money line of a deal: what it came to once everything is counted, the laboratory too.
static func net_line(money: int) -> Dictionary:
	if money > 0:
		return {"text": "You made %s." % Ui.money(money), "color": Style.GREEN}
	if money < 0:
		return {"text": "You lost %s." % Ui.money(-money), "color": Style.RED}
	return {"text": "You broke even.", "color": Style.INK}

## The laboratory's line in a deal's sum. When sending it away was the right call it says so, because the
## total under it can still be a loss.
func _lab_fee_line() -> Dictionary:
	var text := "Laboratory fee: -%s" % Ui.money(Days.LAB_FEE)
	if not job.right:
		return {"text": text, "color": Style.SOFT}
	return {"text": text + ". Money well spent: your bench could not settle this stone, and a guess can cost far more.",
		"color": Style.PLUM}

## Makes the offer on the stone in hand. {money (net of the laboratory), lines, happy}
func buy_stone() -> Dictionary:
	var stone: Dictionary = job.stone
	var offer: int = job.offer
	var real := Gems.value(stone.truth, stone.carats)
	var lines := []
	var money := -Days.LAB_FEE if job.call == "lab" else 0
	var happy := true
	if offer < Days.offer_for(stone.truth, stone.carats) * 0.9:
		happy = false
		job.happy = false
		lines.append({"text": "\"Only %s? It's worth more than that. I'm taking it elsewhere.\"" % Ui.money(offer),
			"color": Style.RED})
	else:
		main.shop.spawn_money(offer, true)
		Game.add_money(-offer)
		Game.add_money(real)
		Game.stats.sales += 1
		gain_xp(Business.XP.sale)
		money += real - offer
		if money >= 0:
			Sfx.play("kaching")
		var words := "You paid %s and sold it on for %s." if real >= offer else "You paid %s. It is only worth %s."
		lines.append({"text": words % [Ui.money(offer), Ui.money(real) if real > 0 else Gems.worth_words(real)],
			"color": Style.INK})
	if job.call == "lab":
		lines.append(_lab_fee_line())
	if happy or job.call == "lab":
		lines.append(net_line(money))
	return {"money": money, "lines": lines, "happy": happy}

func refuse_offer() -> void:
	if mode != "job" or stage != "offer":
		return
	var out := turn_down()
	_log_stone(out.money)
	_show_result(out.lines)

## Says no to the seller. {money, lines, happy}
func turn_down() -> Dictionary:
	var stone: Dictionary = job.stone
	var lines := []
	var money := -Days.LAB_FEE if job.call == "lab" else 0
	var happy := true
	if job.right and Gems.value(stone.truth, stone.carats) < Gems.value(job.claim, stone.carats):
		Game.add_money(Days.HONEST_FEE)
		money += Days.HONEST_FEE
		lines.append({"text": "\"Fair enough. Here's %s for the honest look.\"" % Ui.money(Days.HONEST_FEE), "color": Style.GREEN})
		lines.append({"text": "Paying %s for it would have hurt." % Ui.money(job.asking), "color": Style.INK})
	elif job.right:
		lines.append({"text": "You let it go. No harm done.", "color": Style.INK})
	else:
		happy = false
		job.happy = false
		lines.append({"text": "They take their stone elsewhere, not impressed.", "color": Style.INK})
	if job.call == "lab":
		lines.append(_lab_fee_line())
		lines.append(net_line(money))
	return {"money": money, "lines": lines, "happy": happy}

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
	if mode != "job" or (stage != "result" and stage != "done" and stage != "staff_done"):
		return
	if stage == "staff_done":
		_toast.visible = false
	_leave()

func _leave() -> void:
	result_card.visible = false
	dialog.visible = false
	_tidy_counter()
	main.shop.set_stock(stock.duplicate())
	main.shop.set_view("counter")
	stage = "leaving"
	_token += 1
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
	register.close()
	_tidy_counter()
	dialog.visible = false
	hud.visible = false
	if main.handbook.is_open():
		main.handbook.close()
	_pay_wages()
	news.dismiss()    # the summary tells the day's news itself
	day_earned = Game.money - day_money
	day_stars = Game.reputation - day_rep
	Game.day += 1
	Game.rough_today = 0    # the supplier has a fresh tray for the new day
	save()
	Sfx.play("kaching")
	Screens.summary(summary_card, self)
	summary_card.visible = true

## The door opens. From here until closing the save file keeps the shop as it is now, so closing
## the page and pressing Continue replays the day from its own morning: nothing is earned twice.
func _begin_job() -> void:
	_morning = _shop_now(true)
	mode = "job"

func _shop_now(copy: bool) -> Dictionary:
	var d := {}
	for field in DAY_FIELDS:
		var v = Game.get(field)
		d[field] = v.duplicate(true) if copy and (v is Array or v is Dictionary) else v
	return d

## Saves. In the middle of a day (the sound button) the file still gets the morning's shop.
func save() -> void:
	var midday := mode == "job" and not _morning.is_empty()
	var now := {}
	if midday:
		now = _shop_now(false)
		for field in _morning:
			Game.set(field, _morning[field])
	last_saved = _shop_now(true)
	Game.save_game()
	for field in now:
		Game.set(field, now[field])

## Staff on duty are paid at closing time, and get better the longer they work here.
func _pay_wages() -> void:
	day_wages = 0
	day_short = 0
	if tutorial():
		return
	var owed := Business.wages(Game.staff)
	day_wages = mini(owed, Game.money)
	day_short = owed - day_wages
	Game.add_money(-day_wages)
	if day_short > 0:
		day_news.append("The till came up %s short on wages. Give someone the day off in the office." % Ui.money(day_short))
	for member in Game.staff:
		if not member.get("on", true):
			continue
		member.days = int(member.days) + 1
		if member.days % Business.DAYS_PER_SKILL == 0 and member.skill < Business.MAX_SKILL:
			member.skill += 1
			day_news.append("%s is getting better at the job: skill %d." % [member.name, member.skill])

func next_day() -> void:
	if mode == "summary":
		start_day()

func buy_upgrade(id: String) -> bool:
	if (mode != "summary" and not main.office.is_open()) or id in Game.upgrades:
		return false
	for u in Days.UPGRADES:
		if u.id == id and Game.money >= u.price:
			Game.upgrades.append(id)
			Game.add_money(-u.price)
			sync_shop()
			Game.save_game()
			Sfx.play("buy")
			if summary_card.visible:
				Screens.summary(summary_card, self, true)
			return true
	return false

# ---------------------------------------------------------------- the shop, the office, levels

func capacity() -> int:
	return Business.capacity(Game.upgrades, Game.expansion)

## Puts the shop on screen as it is now owned: upgrades, floor, cutting desk, staff and counters.
func sync_shop() -> void:
	main.shop.set_upgrades(Game.upgrades)
	main.shop.set_expansion(Game.expansion)
	main.shop.set_cutting_desk("desk" in Game.tools, Game.tools)
	main.shop.set_staff(Game.staff.filter(func(m): return m.get("on", true)))
	main.shop.set_stock(stock.duplicate())

## Mr. Opal refills the counters during the lessons, and a shop with no stock yet gets a starter set.
func _stock_the_morning() -> void:
	if tutorial() or (stock.is_empty() and Game.next_piece == 1):
		_fill_stock(capacity())

func _fill_stock(want: int) -> void:
	var names: Array = stock.map(func(s): return s.name)
	var batch: Array = []
	for attempt in 300:
		if stock.size() >= want:
			return
		if batch.is_empty():
			batch = Days.stock(rng, "sidecases" in Game.upgrades)
		# The place decides the piece, so the side cases get the finer ones.
		var piece: Dictionary = batch[stock.size() % batch.size()].duplicate()
		if names.has(piece.name):
			batch = []
			continue
		piece.id = Game.piece_id()
		names.append(piece.name)
		stock.append(piece)

## The office covers the title, the day card or the day summary, and hands them back when closed.
func open_office(tab := "") -> bool:
	if not ["title", "intro", "summary"].has(mode) or not desk.task.is_empty():
		return false
	if not main.office.is_open():
		office_from = mode
		_stock_the_morning()
		_hide_menus()
		sync_shop()
		main.shop.set_view("counter")
		Sfx.play("click")
	_show_office(tab)
	return true

func _hide_menus() -> void:
	for c in [title_card, intro_card, summary_card, desk_card]:
		c.visible = false
	desk.choosing = -1

func leave_office() -> void:
	if main.office.is_open():
		_closing_office = true
		main.office.close()
		_closing_office = false

## Everything out of the way of the cutting desk.
func to_desk() -> void:
	leave_office()
	_hide_menus()

func back_to_office(tab := "") -> void:
	_hide_menus()
	sync_shop()
	main.shop.set_view("counter")
	_show_office(tab)

func _show_office(tab: String) -> void:
	main.office.set("paid_lessons", Game.paid_lessons)    # so it can offer a paid lesson again, free
	main.office.open(tab)

func _put_away_desk() -> void:
	desk.reset()
	if main.cutting.is_open():
		main.cutting.close()
	main.shop.set_desk_busy(false)

func _on_office_closed() -> void:
	if _closing_office:
		return
	news.dismiss()
	sync_shop()
	Game.save_game()
	match mode:
		"summary":
			main.shop.set_view("counter")
			Screens.summary(summary_card, self)
			summary_card.visible = true
		"title":
			show_title()
		"intro":
			start_day()    # new staff or a new cut change who comes today

func _on_office_changed() -> void:
	sync_shop()
	Game.save_game()

func _on_upgrade_requested(id: String) -> void:
	buy_upgrade(id)
	main.office.refresh()

## Experience, with a fuss when it reaches a new level.
func gain_xp(amount: int) -> void:
	var before: int = Game.level
	var reached: int = Game.add_xp(amount)
	if reached == 0:
		return
	var lines := PackedStringArray()
	for level in range(before + 1, reached + 1):
		lines.append(Business.LEVEL_NEWS[level])
	day_news.append("Shop level %d! %s" % [reached, " ".join(lines)])
	news.tell("Level %d!" % reached, " ".join(lines))
	main.shop.cashier_gesture("cheer")
	Sfx.play("levelup")

# ---------------------------------------------------------------- bits

## With a stone in hand the handbook opens on that stone's tab, not wherever it was left.
func toggle_handbook() -> void:
	if not main.handbook.is_open() and job.has("stone") and ["stone", "loupe", "verdict", "offer", "result"].has(stage):
		main.handbook.open(job.stone.species)
	else:
		main.handbook.toggle()

func toggle_sound() -> void:
	Game.sound = not Game.sound
	save()
	Sfx.play("click")
	hud.refresh()
	if mode == "title":
		Screens.title(title_card, self)

func _on_book_viewed(tab: String) -> void:
	if job.has("stone") and tab == job.stone.species:
		looked_up = true

static func signed(n: int) -> String:
	return ("+" if n >= 0 else "") + Ui.money(n)

## A few words that float up over the counter, low enough never to cover a face.
func toast(text: String, color: Color, stay := 0.8) -> void:
	var label: Label = _toast.get_child(0)
	label.text = text
	label.add_theme_color_override("font_color", color)
	_toast.reset_size()
	var area := Rect2(main.under.position, main.under.size)
	var from := area.position.y + area.size.y * 0.66
	var to := area.position.y + area.size.y * 0.62
	if main.office.is_open():
		to = main.office.banner_y(_toast.get_combined_minimum_size().y)
		from = to
	_toast.position = Vector2(area.position.x + (area.size.x - _toast.get_combined_minimum_size().x) * 0.5, from)
	_toast.visible = true
	_toast.modulate.a = 1.0
	if _toast_tween:
		_toast_tween.kill()
	_toast_tween = create_tween()
	_toast_tween.tween_property(_toast, "position:y", to, stay + 0.4)
	_toast_tween.parallel().tween_property(_toast, "modulate:a", 0.0, 0.4).set_delay(stay)
	_toast_tween.tween_callback(_toast.hide)

# ---------------------------------------------------------------- tests and pictures

## Does the current step correctly, as if the right button had been pressed.
func skip() -> void:
	if main.cutting.is_open():
		main.cutting.auto_finish(0.9)
	elif desk_card.visible:
		desk.skip_card()
	elif main.office.is_open():
		main.office.close()
	elif mode == "title":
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
				if job.type == "cut":
					accept_order()
				elif job.type != "buy":
					accept_look()
				elif job.items.is_empty():
					send_away()
				else:
					fetch_all()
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
			"staff":
				team.finish()
			"result", "done", "staff_done":
				carry_on()
			"leaving":
				_next_job()

## Puts this customer next and lets them in.
func _force_job(spec: Dictionary) -> void:
	if mode != "job":
		if mode != "intro":
			start_day()
		_begin_job()
		intro_card.visible = false
	_token += 1
	stage = ""
	for c in [result_card, verdict_card, desk_card]:
		c.visible = false
	register.close()
	_put_away_desk()
	leave_office()
	if main.inspect.is_open():
		main.inspect.close()
	if main.handbook.is_open():
		main.handbook.close()
	main.shop.clear_customers()
	_tidy_counter()
	main.shop.set_stock(stock.duplicate())    # anything half fetched goes back in its case
	job_index = maxi(job_index, -1)
	jobs.insert(mini(job_index + 1, jobs.size()), spec)
	_next_job()

func state() -> Dictionary:
	var d := {"mode": mode, "stage": stage, "day": Game.day, "money": Game.money, "reputation": Game.reputation,
		"upgrades": Game.upgrades, "job": job_index, "jobs": jobs.size(), "hint": pointer.text if pointer else "",
		"xp": Game.xp, "level": Game.level, "stock": stock.size(), "expansion": Game.expansion, "tools": Game.tools,
		"learned": Game.learned, "rough": Game.rough.size(), "office": main.office.is_open(),
		"cutting": main.cutting.is_open(), "staff": Game.staff.map(func(m): return m.role)}
	if not job.is_empty():
		d["type"] = job.type
		if job.has("stone"):
			d["case"] = job["case"]
			d["answer"] = job.stone.answer
			d["offer"] = job.get("offer", 0)
		if job.has("cut"):
			d["cut"] = job.cut
			d["species"] = job.species
		if job.has("by"):
			d["by"] = job.by
	if register.step != "":
		d["register"] = register.step
	return d

## For tests and pictures, on this computer only. See CONTRACT.md and STAGE2.md.
##   xp:N, money:N (both add), office:<tab>, tool:<id>, learn:<cut>, hire:<role>, cut:<score 0..100>,
##   customer:cut:<species>:<cut>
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
			Game.rough_today = 0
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
			elif arg == "cut" and p.size() > 3 and Gems.SPECIES.has(p[2]) and Business.CUTS.has(p[3]):
				_force_job({"type": "cut", "species": p[2], "cut": p[3]})
			elif (arg == "sell" or arg == "appraise") and p.size() > 2 and Gems.CASES.has(p[2]):
				var carats := Days.carats_for(p[2], arg, Game.money, rng)
				_force_job({"type": arg, "case": p[2], "carats": carats})
		"verdict":
			give_verdict(arg)
		"xp":
			gain_xp(maxi(0, int(arg)))
		"money":
			Game.add_money(int(arg))
			if main.office.is_open():
				main.office.refresh()
		"office":
			if mode == "job":
				start_day()    # the day begins again when the office closes
			open_office(arg)
		"tool":
			if Business.TOOLS.has(arg) and not Game.tools.has(arg):
				Game.tools.append(arg)
				_dev_bought()
		"learn":
			if Business.CUTS.has(arg) and not Game.learned.has(arg):
				Game.learned.append(arg)
				_dev_bought()
		"hire":
			if Business.ROLES.has(arg):
				var member := {}
				for m in Game.staff:
					if m.role == arg:
						member = m
				if member.is_empty():
					Game.staff.append(Business.new_member(arg, rng))
				else:
					member["on"] = true
				_dev_bought()
		"cut":
			if main.cutting.is_open():
				main.cutting.auto_finish(clampf(float(arg) / 100.0, 0.0, 1.0))
		"close":
			if main.handbook.is_open():
				main.handbook.close()
			elif main.cutting.is_open():
				main.cutting.cancel()
			elif main.office.is_open():
				main.office.close()
			elif stage == "verdict":
				back_to_stone()
			elif main.inspect.is_open():
				main.inspect.close()
	return JSON.stringify(state())

func _dev_bought() -> void:
	main.shop.set_expansion(Game.expansion)
	main.shop.set_cutting_desk("desk" in Game.tools, Game.tools)
	main.shop.set_staff(Game.staff.filter(func(m): return m.get("on", true)))
	save()
	if main.office.is_open():
		main.office.refresh()
