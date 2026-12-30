extends Node
## The days, the customers' jobs and every 2D screen except the loupe view and handbook.
## Every button calls one of the plain functions below, so tests and dev_command play the same game.
## Several customers are in the shop at once, in up to three lines (queue.gd): flow.job and flow.stage are
## those of whoever is first at the counter the player is at; go() runs to another. With hired help the
## player's own place is the manager's desk: queue.station "desk", no customer in hand (stage idle).
##   mode:  title, intro, job, summary      (the office and the cutting desk open over title, intro, summary)
##   stage (in a job): idle (nobody at this counter), walking, greet, checkout, register, done   (buyers)
##                     walking, greet, stone, loupe, verdict, offer, haggle, result   (stones)
##                     (offer: a choice in the speech box; haggle: the bartering card, barter/)
##                     walking, greet, cutting, result, done                  (cutting orders)
##                     walking, staff, staff_done                             (hired help takes it)
##                     waiting (further back in a line)
## Stage two: desk.gd (lessons, own rough, orders) and team.gd (staff).

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Days = preload("res://flow/days.gd")
const Rating = preload("res://data/rating.gd")
const People = preload("res://flow/people.gd")
const Ui = preload("res://flow/ui.gd")
const Card = preload("res://flow/card.gd")
const Dialog = preload("res://flow/dialog.gd")
const Bubble = preload("res://flow/bubble.gd")
const Clickable = preload("res://flow/clickable.gd")
const Hud = preload("res://flow/hud.gd")
const Register = preload("res://flow/register.gd")
## What a day changes: none of it is saved until the day is over.
const DAY_FIELDS := ["money", "reputation", "sour", "xp", "level", "stats", "stock", "rough", "rough_today", "next_piece",
	"staff", "learned", "tools", "upgrades", "expansion", "paid_lessons", "order_taught", "safe", "waiting", "metal",
	"rocks", "bag", "prospect_day", "prospect_met", "suite", "books"]
const Pointer = preload("res://flow/pointer.gd")
const Screens = preload("res://flow/screens.gd")
const Hints = preload("res://flow/hints.gd")
const Business = preload("res://data/business.gd")
const Suite = preload("res://data/suite.gd")
const Ledger = preload("res://data/ledger.gd")
const Cents = preload("res://data/cents.gd")
const Desk = preload("res://flow/desk.gd")
const Prospect = preload("res://flow/prospect.gd")
const Rocks = preload("res://data/rocks.gd")
const Team = preload("res://flow/team.gd")
const Breaks = preload("res://flow/breaks.gd")
const News = preload("res://flow/news.gd")
const Barter = preload("res://barter/rules.gd")
const BarterCard = preload("res://barter/card.gd")
const Queue = preload("res://flow/queue.gd")
const Stations = preload("res://flow/stations.gd")
const Jeweler = preload("res://flow/jeweler.gd")
const Jewelry = preload("res://data/jewelry.gd")

const VIEWS := {"register": "counter", "inspect": "inspect", "cut": "cutting", "desk": "desk", "bench": "bench"}    # the camera's
const RING_BEAT := 0.9         # the pieces land on the counter, then they are boxes to scan
const SHOUT := 2.6             # how long the parting words of someone walking out stay up
const TRAVEL_MOST := 3.0       # seconds before the counter opens up even if the shop never says you are there

var main: Node
var fast := false              # tests: no walking in and no pauses
var rng := RandomNumberGenerator.new()
var mode := "title"
var queue: RefCounted          # who is in the shop, in which line, and where the player is (queue.gd)
var cur: Dictionary = Queue.ticket({}, "register")    # the customer in hand: the next few read and write it
var travelling := false        # running over to another counter
var _travel_left := 0.0
var bar: Control               # the counters' buttons and the patience bars (stations.gd)
var stage: String:
	get:
		return cur.stage
	set(value):
		cur.stage = value
var stock: Array:              # the counters: pieces the shop owns (Game.stock)
	get:
		return Game.stock
	set(value):
		Game.stock = value
var desk: RefCounted           # the cutting desk's work (desk.gd)
var jeweler: RefCounted        # the safe and the jeweler's bench (jeweler.gd)
var prospect: RefCounted       # the prospector and his rocks (prospect.gd)
var team: RefCounted           # hired help (team.gd)
var breaks: RefCounted         # and their breaks, by the shop's clock (breaks.gd)
var jobs: Array = []           # today's customers, in the order they walk in
var job: Dictionary:
	get:
		return cur.job
	set(value):
		cur.job = value
var job_index := -1            # the last of them to have walked in
var day_log: Array = []        # {text, good: 1 | 0 | -1}
var day_money := 0             # money and reputation when the day began
var day_rep := 0.0
var day_earned := 0            # as the day closed, after what went out
var day_stars := 0.0
var day_scores: Array = []    # every visit of the day, 0..100
var day_kept := 0             # how many of them were left in line too long
var day_wages := 0
var day_short := 0             # wages the register could not cover, still owed
var day_gran := 0              # to Grandma, by hand or taken
var _gran_thanks := false      # payday took the last of her money
var day_bills := 0             # what went on bills today, by hand or collected
var last_saved := {}           # the shop as save() last wrote it (tests read this)
var _morning := {}             # the shop as the day began
var day_news: Array = []       # levels reached and staff getting better, for the summary
var office_from := ""          # the mode the office was opened over
var _closing_office := false   # true while we put the office away ourselves
var seen: Dictionary:          # features tapped in this stone
	get:
		return cur.seen
	set(value):
		cur.seen = value
var tools_used: Dictionary:
	get:
		return cur.tools_used
	set(value):
		cur.tools_used = value
var looked_up: bool:           # the handbook was open on this stone's tab
	get:
		return cur.looked_up
	set(value):
		cur.looked_up = value
var customer_id: int:
	get:
		return cur.id
	set(value):
		cur.id = value
var result: Dictionary:        # what the result card shows
	get:
		return cur.result
	set(value):
		cur.result = value
var confirm_new := false
var highlighted: Array:        # pieces with arrows over them: only ever the order being fetched
	get:
		return cur.highlighted
	set(value):
		cur.highlighted = value
var willing_share := Days.WILLING    # of appraisal customers who would sell (tests set it)

var hud: Control
var dialog: Control
var register: Control
var verdict_card: Control
var title_card: Control
var intro_card: Control
var result_card: Control
var summary_card: Control
var desk_card: Control         # which cut, and how a lesson went
var barter: Control            # haggling over a stone (barter/card.gd)
var aside: Control             # what a customer says while the haggling or the result card is up
var news: Control
var pointer: Control
var _toast: PanelContainer
var _toast_tween: Tween
var _faces: Array = []         # people not yet seen today

func setup(owner_main: Node) -> void:
	main = owner_main
	rng.randomize()
	desk = Desk.new(self)
	team = Team.new(self)
	breaks = Breaks.new(self)
	jeweler = Jeweler.new(self)
	main.bench.jeweler = jeweler
	prospect = Prospect.new(self)
	main.rocks.prospect = prospect
	queue = Queue.new(self)
	hud = Hud.new()
	main.under.add_child(hud)
	bar = Stations.new(self)
	main.under.add_child(bar)
	bar.picked.connect(go)
	dialog = Dialog.new()
	dialog.avoid = _bubble_avoid
	dialog.bubble.shy = _bubble_shy
	main.under.add_child(dialog)
	register = Register.new()
	main.over.add_child(register)
	register.checkout = main.checkout
	main.checkout.scanned.connect(register.ring_up)
	verdict_card = Card.new(440.0, 0.35)
	verdict_card.name = "Verdict"
	main.over.add_child(verdict_card)
	barter = BarterCard.new()
	main.over.add_child(barter)
	title_card = Card.new(400.0, 0.0)
	title_card.name = "Title"
	title_card.drop = 0.3
	intro_card = Card.new(430.0, 0.25)
	intro_card.name = "Intro"
	result_card = Card.new(440.0, 0.35)
	result_card.name = "Result"
	summary_card = Card.new(480.0, 0.45)
	summary_card.name = "Summary"
	result_card.side = true
	result_card.drop = 0.2
	main.over.add_child(result_card)    # beside an open handbook, like the verdict form
	aside = Bubble.new()
	aside.shy = _bubble_shy
	main.over.add_child(aside)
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
	register.cash.also = func() -> Array:
		return [pointer.banner.get_global_rect()] if pointer.banner.is_visible_in_tree() else []
	news.above = pointer.banner    # a level-up never lands on the tutorial's hint
	news.office = main.office
	news.waits_for = [verdict_card, result_card, desk_card, barter]

	hud.book_pressed.connect(toggle_handbook)
	hud.sound_pressed.connect(toggle_sound)
	register.finished.connect(_on_sale)
	register.money_moved.connect(func(amount, to_customer):
		main.shop.spawn_money(amount, to_customer, queue.head("register").get("id", -1)))
	register.drawer.connect(func(open): main.shop.open_drawer(open))
	register.shown.connect(func(text): main.shop.show_register_total(text))
	register.mistake.connect(func(_text): main.shop.customer_emote(queue.head("register").get("id", -1), "think"))
	main.shop.customer_arrived.connect(_on_arrived)
	main.shop.customer_clicked.connect(_on_customer_clicked)
	main.shop.player_arrived.connect(_on_player_arrived)
	main.shop.item_clicked.connect(_on_item_clicked)
	main.shop.register_clicked.connect(_on_register_clicked)
	main.shop.inspect_clicked.connect(go.bind("inspect"))
	main.shop.manager_clicked.connect(_on_manager_clicked)
	main.shop.computer_clicked.connect(_on_computer_clicked)
	main.shop.staff_clicked.connect(func(role): go(Team.STATION[role]))
	main.shop.job_of = team.doing
	main.shop.stone_clicked.connect(_on_stone_clicked)
	main.inspect.closed.connect(_on_loupe_closed)
	main.inspect.verdict_requested.connect(open_verdict)
	main.inspect.handbook_requested.connect(toggle_handbook)
	main.inspect.tool_used.connect(func(tool): tools_used[tool] = true)
	main.inspect.seen.connect(func(feature): seen[feature] = true)
	main.handbook.viewed.connect(_on_book_viewed)
	main.cutting.finished.connect(desk.on_finished)
	main.cutting.cancelled.connect(desk.on_cancelled)
	main.office.save = save    # in the middle of a day the morning is what the file keeps
	main.office.closed.connect(_on_office_closed)
	main.office.changed.connect(_on_office_changed)
	main.office.lesson_requested.connect(desk.lesson)
	main.office.cut_requested.connect(desk.own)
	main.office.upgrade_requested.connect(_on_upgrade_requested)
	main.office.bench_requested.connect(_on_bench_requested)
	main.office.rocks_requested.connect(_on_rocks_requested)
	main.office.family_paid.connect(main.story.play.bind("repaid"))
	main.shop.desk_clicked.connect(_on_desk_clicked)
	main.shop.bench_clicked.connect(_on_bench_clicked)
	barter.deal.connect(_on_haggle_deal)
	barter.walked.connect(_on_haggle_walked)
	barter.answered.connect(_on_haggle_answered)
	Game.changed.connect(hud.refresh)
	show_title()

func _process(delta: float) -> void:
	if main == null:
		return
	if mode == "job" and not fast:
		var step := minf(delta, 0.25)    # a hitch is not a minute's wait
		if travelling:
			_travel_left -= step
			if _travel_left <= 0.0:
				_on_player_arrived(queue.station)
		queue.process(step)
		# The pieces are fetched: after a moment they are boxes on the counter, ready to scan.
		if stage == "checkout" and here():
			cur["ring_in"] = float(cur.get("ring_in", RING_BEAT)) - step
			if cur.ring_in <= 0.0:
				open_register()
	_asides()
	hud.visible = mode == "job" and not main.inspect.is_open() and stage != "verdict" and stage != "cutting" \
		and not jeweler.is_open() and not prospect.is_open()
	hud.set_time(breaks.text() if breaks.active() else "")
	if job.has("stone") and main.handbook.is_open() and Game.handbook_tab == job.stone.species:
		looked_up = true
	var hint: Array = Hints.current(self)
	var area := Rect2(main.under.position, main.under.size)
	var bottom: bool = main.handbook.is_open() and main.portrait()
	if bottom:
		area = Rect2(Vector2.ZERO, main.screen_size())
	pointer.point(hint[0], hint[1], area, bottom, hint[2] if hint.size() > 2 else null, _keep_clear(),
		bar.bottom() if bar.visible else 76.0)
	# On a phone the hint about the handbook has its own strip under it, so it covers no page.
	main.handbook.set_foot_room(pointer.banner.size.y + 12.0 if bottom and pointer.visible else 0.0)

## What a hint must not sit on: the stone under the loupe, however it is turned, the bartering card, or
## the till and its totals.
func _keep_clear():
	if main.inspect.is_open():
		return main.inspect.stone_area()
	if barter.is_open():
		return barter.panel.get_global_rect()
	if stage != "register" or register.cash.is_open():    # the drawer is over the till
		return null
	var room = main.shop.get("room")
	var camera = main.shop.get("camera")
	if room == null or camera == null or room.screen_label == null or room.display_label == null:
		return null
	var at: Vector3 = room.screen_label.global_position
	var till := Rect2(camera.project(at), Vector2.ZERO).expand(camera.project(room.display_label.global_position))
	return till.grow(camera.pixels(at, 0.14))

# ---------------------------------------------------------------- speech bubbles

## Where a customer (by id) or one of the staff (by role) is, for the bubble that speaks for them.
func _speaker(who) -> Callable:
	if who == null:
		return Callable()
	return func() -> Array: return main.shop.speaker_points(who)

## What a bubble must not cover: anything that can be pressed, and the panels (see clickable.gd).
func _bubble_avoid() -> Array:
	return Clickable.all(self)

## And what it would rather not: the little words that float up.
func _bubble_shy() -> Array:
	return [_toast.get_global_rect()] if _toast.is_visible_in_tree() else []

## Haggling and results have their own cards, so what the customer says there is in a bubble of its own.
func _asides() -> void:
	var who := ""
	var line := ""
	if mode == "job" and here() and not main.inspect.is_open() and not main.office.is_open() \
			and not (main.handbook.is_open() and main.portrait()):
		if stage == "haggle" and barter.is_open():
			who = job.person.name
			line = barter.said
		elif stage == "result" and result_card.visible:
			who = result.who
			line = result.say
	var room := 0.0
	if line == "":
		aside.hush()
	else:
		aside.say(who, line, _speaker(customer_id), _bubble_avoid)
		# On an upright phone the card starts under the bubble, however little screen there is.
		room = (bar.bottom() if bar.visible else 76.0) + aside.tall() + 10.0
	result_card.headroom = room if stage == "result" else 0.0
	barter.headroom = room if stage == "haggle" else 0.0

## The parting words of somebody walking out, if they are in view to say them.
func _shout(who: String, line: String, id: int) -> void:
	var points: Array = main.shop.speaker_points(id)
	if points.is_empty() or not main.under.get_global_rect().has_point(points[1]) \
			or main.inspect.is_open() or main.cutting.is_open() or main.office.is_open():
		return
	var shout: Control = Bubble.new()
	shout.add_to_group("shouts")
	shout.shy = _bubble_shy
	shout.optional = true
	main.over.add_child(shout)
	# Parting words keep off what others are saying, too.
	var keep := func() -> Array:
		var out := _bubble_avoid()
		for other in [dialog.bubble, aside] + get_tree().get_nodes_in_group("shouts"):
			if other != shout and other.is_visible_in_tree():
				out.append(other.rect())
		return out
	shout.say(who, line, _speaker(id), keep, SHOUT)
	if not shout.visible:    # nowhere to put it
		shout.queue_free()
		return
	shout.visibility_changed.connect(shout.queue_free)

# ---------------------------------------------------------------- title and days

func _clear_screens() -> void:
	queue.reset()
	_stand_at(home(), true)
	stage = ""
	for c in [title_card, intro_card, result_card, summary_card, desk_card, verdict_card, dialog, _toast]:
		c.visible = false
	news.dismiss()
	register.close()
	barter.close()
	aside.hush()
	for shout in main.over.get_children():
		if shout.is_in_group("shouts"):
			shout.queue_free()
	_put_away_desk()
	jeweler.close(false)
	prospect.close(false)
	leave_office()
	if main.inspect.is_open():
		main.inspect.close()
	if main.handbook.is_open():
		main.handbook.close()
	main.shop.clear_customers()
	_tidy_counter()

## Nothing of one order may outlive it: arrows, pieces on the counter, the total, the drawer. `which` is
## the counter to clear, or "" for both.
func _tidy_counter(which := "") -> void:
	main.shop.clear_counter(which)
	if which == "inspect" or which == "cut":
		return
	main.shop.highlight_items([])
	main.shop.show_register_total("")
	main.shop.open_drawer(false)

func _highlight(ids: Array) -> void:
	highlighted = ids.duplicate()
	if queue.station == cur.station:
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
	jeweler.close(false)    # before the reset: a mount half made is refunded to the old shop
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
	main.story.play("loan")    # how it all began (only from the button: tests start shops their own way)

func continue_game() -> void:
	start_day()

func start_day() -> void:
	_clear_screens()
	mode = "intro"
	breaks.reset()
	_stock_the_morning()
	sync_shop()
	main.shop.set_view(home_view())
	jobs = _make_jobs()
	job_index = -1
	day_log = []
	day_news = []
	day_money = Game.money
	Game.books.today = 0
	Game.books.gran_today = 0
	day_rep = Game.reputation
	day_scores = []
	day_kept = 0
	_faces = []
	Game.started = true
	Game.save_game()
	hud.refresh()
	Screens.intro(intro_card, self)
	intro_card.visible = true

func _make_jobs() -> Array:
	if Days.TUTORIAL.has(Game.day):
		return (Days.TUTORIAL[Game.day].jobs as Array).duplicate(true)
	var today := Days.normal_jobs(rng, Game.upgrades, Game.money, Game.expansion, desk.usable(), Game.reputation,
		Barter.talk(Game.sour))
	prospect.schedule(today)    # an extra: he is not one of the day's customers
	return today

func tutorial() -> bool:
	return Days.TUTORIAL.has(Game.day)

func open_door() -> void:
	if mode != "intro":
		return
	_begin_job()
	intro_card.visible = false
	Sfx.play("click")
	stage = "idle"
	_present()
	if fast:
		queue.arrive()
	else:
		queue.next_in = Days.FIRST_GAP

# ---------------------------------------------------------------- one customer

## Somebody who is not in the shop already.
func _person() -> Dictionary:
	var inside: Array = queue.everyone().map(func(t): return t.job.person.name)
	if _faces.all(func(p): return inside.has(p.name)):
		_faces = People.PEOPLE.duplicate()
	var free: Array = _faces.filter(func(p): return not inside.has(p.name))
	var person: Dictionary = free[rng.randi() % free.size()] if not free.is_empty() else _faces[0]
	_faces.erase(person)
	return person

func _prepare(spec: Dictionary) -> Dictionary:
	var j := spec.duplicate(true)
	j["person"] = People.PROSPECTOR if j.type == "bag" else _person()
	j["happy"] = true
	if j.type == "bag":
		j["line"] = ""
	elif j.type == "cut":
		var wish: String = People.pick(People.CUT, rng)
		j["line"] = wish.replace("{species}", Gems.SPECIES[j.species].one).replace("{cut}", Desk.a_cut(j.cut))
		j["teach"] = not Game.order_taught and not tutorial()
	elif j.type == "buy":
		j["items"] = []      # chosen when they get to the front (_choose_pieces)
		j["remaining"] = []
		j["line"] = ""
	else:
		j["stone"] = Gems.make_stone(j["case"], rng, int(j.get("herrings", 0)), float(j.get("carats", 0.0)))
		j["claim"] = Days.claim_of(j.stone.species)
		j["line"] = People.pick(People.SELL if j.type == "sell" else People.APPRAISE, rng)
		# Some who only came to hear what it is would sell it too. Nothing to do with what it really is.
		if j.type == "appraise" and not j.has("willing"):
			j["willing"] = not tutorial() and rng.randf() < willing_share
	return j

## A buyer at the front of the line picks from what is in the counters now, so two never want one piece.
func _choose_pieces(j: Dictionary) -> void:
	if j.type != "buy" or j.get("chosen", false):
		return
	j["chosen"] = true
	# What was set at your bench does not take a supplier's place: somebody buys it as well.
	var pool: Array = stock.filter(func(it): return not it.has("set"))
	var made: Array = stock.filter(func(it): return it.has("set"))
	var items := []
	for i in mini(int(j.count), pool.size()):    # only what is really there
		items.append(pool.pop_at(rng.randi() % pool.size()))
	if not made.is_empty():
		items.append(made[rng.randi() % made.size()])
	# The lesson with the coins in it: their piece costs dollars and cents, whatever is in the counters.
	if j.get("coins", false) and not items.is_empty() and int(items[0].price) % Cents.DOLLAR == 0:
		items[0].price = Days.with_cents(items[0].price, 75)
	j["items"] = items
	j["remaining"] = items.map(func(it): return it.id)
	var line: String = People.pick(People.BUY, rng)
	if line.begins_with("The {item}"):    # "The superb ruby ring." keeps its "The"
		line = "The " + line.substr(4)
	j["line"] = line.replace("{item}", _spoken(items)) \
		if not items.is_empty() else "Oh! The counters are bare. I'll try somewhere else."

## "Dewdrop ruby ring and the superb emerald bracelet", to follow a "the".
func _spoken(items: Array) -> String:
	return " and the ".join(PackedStringArray(items.map(func(it): return Business.spoken(it))))

func _on_arrived(id: int) -> void:
	if mode != "job":
		return
	var t: Dictionary = queue.find(id)
	if not t.is_empty():
		queue.reached(t)

# ---------------------------------------------------------------- the counters and the manager's desk

## Is there such a place in the shop: a counter, the cutting station ("cut") or the manager's desk ("desk")?
func has_station(where: String) -> bool:
	match where:
		"register", "inspect":
			return true
		"cut":
			return "desk" in Game.tools
		"desk":
			return not Game.staff.is_empty() and not tutorial()
		"bench":
			return jeweler.has_bench()
	return false

## Where the player belongs when nothing needs them: at the desk while anybody works for them today.
func home() -> String:
	return "desk" if not tutorial() and Game.staff.any(func(m): return m.get("on", true)) else "register"

func home_view() -> String:
	return "desk" if home() == "desk" else "counter"

## Is this customer the player's to see to: at the player's own counter, or nobody hired who would?
func waits_for_you(t: Dictionary) -> bool:
	if t.is_empty() or ["waiting", "walking", "staff", "staff_done"].has(t.stage):
		return false
	return team.worker(t.job).is_empty() and not till_busy(t)

## Is this customer's card on its way through the reader? Nothing more is needed from anybody.
func till_busy(t: Dictionary) -> bool:
	return t.get("stage", "") == "register" and register.step == "pay" \
		and ["card", "approved", "receipt"].has(register.reader.state())

## Whether the customer in hand is the one on screen: first at the player's counter, and the player there.
func here() -> bool:
	return mode == "job" and not travelling and is_same(cur, queue.head(queue.station))

## Does something for a customer who may not be the one in hand: they are in hand while it runs.
func with_ticket(t: Dictionary, call: Callable) -> void:
	var before := cur
	cur = t
	call.call()
	if mode != "job":
		return
	if queue.index_of(before) >= 0 or before.job.is_empty():
		cur = before
	_refocus()

## The customer in hand is whoever is first at this counter now.
func _refocus() -> void:
	var front: Dictionary = queue.head(queue.station)
	if is_same(cur, front) or (front.is_empty() and cur.job.is_empty() and cur.station == queue.station):
		return
	cur = front if not front.is_empty() else Queue.ticket({}, queue.station)
	_present()

## Puts the player at a counter with nothing of theirs on screen; at_once: without the walk there.
func _stand_at(where: String, at_once := false) -> void:
	queue.station = where
	travelling = false
	cur = Queue.ticket({}, where)
	main.checkout.process_mode = Node.PROCESS_MODE_INHERIT if where == "register" else Node.PROCESS_MODE_DISABLED
	if at_once:
		main.shop.place_player(where)
	else:
		main.shop.player_go(where)

## Run over to another counter, the cutting station ("cut"), the jeweler's bench ("bench") or the manager's
## desk ("desk"). Whatever is half
## done at this one waits as it is. At a counter with somebody hired for it you take their place, and whoever
## is first in line is yours; when you go, they step back in for the next.
func go(to: String) -> bool:
	if mode != "job" or not has_station(to) or to == queue.station or stage == "cutting" \
			or main.cutting.is_open() or main.office.is_open():
		return false
	if to != "bench":
		jeweler.close(false)
	if to != "cut":
		prospect.close(false)
	_suspend()
	queue.station = to
	var front: Dictionary = queue.head(to)
	cur = front if not front.is_empty() else Queue.ticket({}, to)
	# The boxes stay on the counter, out of reach while you are away.
	main.checkout.process_mode = Node.PROCESS_MODE_INHERIT if to == "register" else Node.PROCESS_MODE_DISABLED
	travelling = true
	_travel_left = TRAVEL_MOST
	team.give_way()
	main.shop.player_go(to)
	main.shop.set_view(VIEWS[to])
	if fast:
		_on_player_arrived(to)
		queue.hand_over()
	return true

func _on_player_arrived(where: String) -> void:
	if travelling and where == queue.station:
		travelling = false
		_present()
		if prospect.coming and where == "cut":
			prospect.open()

## Takes this counter's things off the screen, keeping where they had got to.
func _suspend() -> void:
	if main.handbook.is_open():
		main.handbook.close()
	if main.inspect.is_open():
		main.inspect.close()    # the stone goes back on its tray
	if stage == "verdict":
		back_to_stone()
	if main.checkout.has_method("release"):
		main.checkout.release()
	register.visible = false
	result_card.visible = false
	barter.visible = false
	dialog.visible = false
	main.shop.highlight_items([])

## Puts the customer in hand on screen at whatever point they had got to.
func _present() -> void:
	if not here():
		if mode == "job" and not travelling:
			dialog.visible = false
			_view()
			if queue.station == "desk":
				dialog.rest(_desk_choices())
			elif queue.station == "bench" and not jeweler.is_open():
				jeweler.open()
			elif queue.station == "cut" and prospect.waiting() and not prospect.is_open():
				dialog.rest(_rock_choices())
		return
	_view()
	dialog.visible = false
	match stage:
		"walking", "waiting":
			dialog.say("The bell rings", "Here comes %s." % job.person.name)
		"register":
			register.visible = true
		"result":
			Screens.result(result_card, self)
			result_card.visible = true
		"haggle":
			barter.visible = true
		"greet", "checkout", "stone", "offer", "done", "staff", "staff_done":
			if cur.station == "register":
				main.shop.highlight_items(highlighted)
			if not cur.said.is_empty():
				dialog.say(cur.said[0], cur.said[1], cur.said[2], _speaker(cur.said[3]))

## The camera for the player's counter.
func _view() -> void:
	var front: Dictionary = queue.head(queue.station)
	var at_till: bool = not front.is_empty() and front.stage == "register"
	main.shop.set_view("register" if at_till and queue.station == "register" else VIEWS[queue.station])

## At an idle wheel with rocks still to do.
func _rock_choices() -> Array:
	var words := "Open the bag (%d)" % Game.rocks.size() if not Game.rocks.is_empty() else "See the tally"
	return [{"text": words, "call": prospect.open, "fill": Style.TEAL.lightened(0.45)}]

## What there is to press at the manager's desk.
func _desk_choices() -> Array:
	var out := [{"text": "Stock and staff", "call": open_office, "fill": Style.TEAL.lightened(0.45)}]
	if Suite.has_room(Game.suite):
		out.append({"text": "My office", "call": open_suite, "fill": Style.GOLD.lightened(0.45)})
	if Ledger.total(Game.books) > 0:
		out.append({"text": "Bills: %s" % Ui.money(Ledger.total(Game.books)), "call": open_office.bind("bills"),
			"fill": Style.PINK.lightened(0.45)})
	return out

## The desk's way straight into your own office.
func open_suite() -> void:
	if open_office("shop"):
		main.office.open_suite(true)

## One of the staff speaks up while the player is at the desk: in a bubble over them, for a while.
func _overhear(who: String, line: String, role: String) -> void:
	if mode != "job" or travelling or queue.station != "desk" or main.office.is_open():
		return
	if not dialog.visible:
		dialog.rest(_desk_choices())
	dialog.bubble.say(who, line, _speaker(role), _bubble_avoid, Team.LINGER)

## The shopkeeper's gestures are for the customer in front of them.
func _gesture(what: String) -> void:
	if here():
		main.shop.cashier_gesture(what)

## Once one has left: in tests the next walks straight into an empty shop, and when everyone has been and
## gone the shop closes.
func _after_leaving() -> void:
	if mode != "job":
		return
	if queue.pending():
		if fast and queue.empty():
			queue.arrive()
	elif queue.empty():
		if fast and not jeweler.is_open() and not prospect.is_open():
			end_day()
		else:
			queue.closing = Queue.CLOSING

## The day may have run out while you were at the bench.
func _after_leaving_bench() -> void:
	if queue.empty() and not queue.pending():
		_after_leaving()

## Nobody got to them in time.
func give_up(t: Dictionary) -> void:
	with_ticket(t, _walk_out)

func _walk_out() -> void:
	if job.type == "bag":    # not a customer: the shop's name does not suffer
		prospect.left()
		main.shop.customer_emote(customer_id, "wave")
		_shout(job.person.name, "My mule's double-parked. Another time!", customer_id)
		_leave()
		return
	_rate(0.0)
	queue.gave_up += 1
	job.happy = false
	day_log.append({"text": "%s gave up waiting." % job.person.name, "good": -1})
	main.shop.customer_emote(customer_id, "angry")
	_shout(job.person.name, People.pick(People.GAVE_UP, rng), customer_id)
	toast("%s gave up waiting" % job.person.name, Style.RED, 1.4)
	Sfx.play("bad")
	_leave()

# ---------------------------------------------------------------- what is tapped in the shop

func _on_customer_clicked(id: int) -> void:
	var t: Dictionary = queue.find(id)
	if not t.is_empty():
		go(t.station)

func _on_item_clicked(item_id: String) -> void:
	if queue.station == "desk":    # too easily tapped by accident from back there
		return
	if queue.station != "register":
		go("register")
	else:
		fetch_item(item_id)

func _on_register_clicked() -> void:
	if queue.station != "register":
		go("register")
	else:
		open_register()

func _on_stone_clicked() -> void:
	if queue.station != "inspect":
		go("inspect")
	else:
		open_loupe()

func _on_desk_clicked() -> void:
	if queue.station != "cut":
		go("cut")
	elif prospect.waiting() and (job.is_empty() or ["waiting", "walking"].has(stage)):
		prospect.open()
	else:
		accept_order()

## Is the bench itself to be tapped? Not from a counter with a customer in hand, where one more live thing
## leaves what they say nowhere to go on a small screen. The Bench button is always there.
func bench_tap() -> bool:
	return has_station("bench") and (["desk", "cut", "bench"].has(queue.station) or stage == "idle")

func _on_bench_clicked() -> void:
	if not bench_tap():
		return
	if queue.station == "bench":
		jeweler.open()
	else:
		go("bench")

func _on_manager_clicked() -> void:
	if queue.station == "desk":
		open_office()
	else:
		go("desk")

## A tap on the computer is the office, from wherever the desk can be run back to.
func _on_computer_clicked() -> void:
	if queue.station == "desk" or go("desk"):
		open_office()

# ---------------------------------------------------------------- the speech box

## Said by or to the customer in hand; kept, so it is there again after a trip to the other counter.
## speaker: whose bubble it is, a customer's id or a role on the staff; null for nobody.
func _say(who: String, line: String, choices: Array = [], speaker = null) -> void:
	cur.said = [who, line, choices, speaker]
	if here():
		dialog.say(who, line, choices, _speaker(speaker))
	elif speaker is String:
		_overhear(who, line, speaker)

func _talk(line: String, choices: Array) -> void:
	_say(job.person.name, line, choices, customer_id)
	main.shop.customer_talk(customer_id, clampf(line.length() * 0.045, 1.0, 3.5))

func _greet() -> void:
	stage = "greet"
	main.shop.customer_emote(customer_id, "wave")
	var helper: Dictionary = team.worker(job)
	if helper.is_empty() or not team.ready(helper):    # not back in their place yet: queue.hand_over()
		_say_greet()
	else:
		team.start(helper)

func _say_greet() -> void:
	var line := "%s %s" % [job.person.hi, job.line]
	if job.type == "bag":
		prospect.greet()
	elif job.type == "cut":
		_talk(line, [{"text": "Take the job", "call": accept_order, "fill": Style.TEAL.lightened(0.45)},
			{"text": "No, thank you", "call": decline_order, "fill": Style.PAPER}])
	elif job.type == "buy" and job.items.is_empty():
		_talk(line, [{"text": "Sorry!", "call": send_away}])
	elif job.type == "buy":
		_highlight(job.remaining)
		var label := "Fetch it" if job.remaining.size() == 1 else "Fetch them"
		_talk(line, [{"text": label, "call": fetch_all}])
	elif job.type == "sell":
		_talk("%s I'm hoping for a good price." % line, [{"text": "Let me look", "call": accept_look}])
	else:
		_talk(line, [{"text": "Let me look", "call": accept_look}])

# ---------------------------------------------------------------- cutting orders

func accept_order() -> void:
	if not job.is_empty():
		desk.accept_order()

func decline_order() -> void:
	if not job.is_empty():
		desk.decline_order()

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
	_gesture("reach")
	Sfx.play("pop")
	job.remaining.erase(item_id)
	_highlight(job.remaining)
	if not job.remaining.is_empty():
		_say_greet()
		return
	stage = "checkout"
	cur["ring_in"] = RING_BEAT
	_talk("Lovely. Ring me up!", [])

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
	review(Rating.NOTHING_TO_SELL)
	job.happy = false
	day_log.append({"text": "%s: the counters were empty." % job.person.name, "good": -1})
	Sfx.play("bad")
	toast("Restock from your desk" if has_station("desk") else "Restock in the office after closing", Style.RED)
	_leave()

# ---------------------------------------------------------------- reviews

## A visit is over: what they made of it moves the shop's rating (data/rating.gd). `bonus` is the points
## for what happened; `member` is who on the staff served them, {} for you. Once per customer. Returns
## what the rating moved.
func review(bonus: float, member := {}) -> float:
	var how := Rating.service(cur.kept, cur.browsed, bonus + _mood())
	return _rate(Rating.satisfaction(how, int(member.get("skill", 0))))

func _rate(score: float) -> float:
	cur["score"] = score
	day_scores.append(score)
	if cur.kept > Rating.GRACE:
		day_kept += 1
	return Game.rate(score, Rating.MEMORY * (0.5 if tutorial() else 1.0))

## What the shop itself adds to every visit.
func _mood() -> float:
	return (Rating.COZY if "rug" in Game.upgrades else 0.0) + (Rating.TALKED_ABOUT if Game.sour > 0 else 0.0)

## You have served a customer at a counter somebody is hired for: they stood behind you and learned.
func coach(role: String, total := 0) -> void:
	if tutorial() or queue.station != Team.STATION[role]:
		return
	var who := Business.on_duty(Game.staff, role)
	if who.is_empty() or breaks.away(role):
		return
	var amount: int = Business.tip(role, total, cur.get("score", 0.0)) * Business.WATCHING
	var skill := int(who.skill)
	team.earn(who, amount)
	# They are out of the picture while you work, so say that they saw (after the sale's own message).
	if amount > 0 and int(who.skill) == skill and skill < Business.MAX_SKILL:
		var seen := create_tween()
		seen.tween_interval(1.6)
		seen.tween_callback(toast.bind("%s watched you: +%s experience" % [who.name, Ui.money(amount)], Style.PLUM, 1.6))

## Tips are in whole five dollars.
func tip_on(total: int) -> int:
	return Cents.whole(total * 0.1, 5) if "plants" in Game.upgrades else 0

## The pieces leave the counters and the money comes in.
func sold(items: Array, money: int) -> void:
	var gone: Array = items.map(func(it): return it.id)
	stock = stock.filter(func(s): return not gone.has(s.id))
	Game.add_money(money)
	Game.stats.sales += 1
	gain_xp(Business.XP.sale)
	jeweler.refill()

func fetch_all() -> void:
	if job.is_empty() or job.type != "buy":
		return
	for id in job.remaining.duplicate():
		fetch_item(id)

func open_register() -> void:
	if mode != "job" or stage != "checkout":
		return
	stage = "register"
	dialog.fade(2.2)
	_view()
	register.gentle = Game.day == 1
	register.open(job.items.map(_sale_line), job.method)
	# The boxes show the pieces now, so they are not on the counter as well.
	var boxed: Array = job.items.map(func(it): return it.id)
	main.shop.set_stock(stock.filter(func(s): return not boxed.has(s.id)))

func _sale_line(item: Dictionary) -> Dictionary:
	var line := {"name": item.name, "price": item.price}
	for key in ["kind", "species", "id", "cut", "quality", "percent", "set", "paid"]:    # how well it is made shows
		if item.has(key):
			line[key] = item[key]
	return line

## "Your own work: paid $40, sold $120, profit $80." for the pieces in a sale that were made here, or "".
func made_words(items: Array) -> String:
	var paid := 0
	var got := 0
	for it in items:
		if it.has("set"):
			paid += int(it.paid)
			got += int(it.price)
	if got == 0:
		return ""
	var profit := got - paid
	return "Your own work: paid %s, sold %s, %s %s." % [Ui.money(paid), Ui.money(got),
		"profit" if profit >= 0 else "loss", Ui.money(absi(profit))]

## The till is done with the sale, perhaps with the player already at the other counter (a card
## going through takes a moment).
func _on_sale(sale: Dictionary) -> void:
	var front: Dictionary = queue.head("register")
	if not front.is_empty() and front.stage == "register":
		with_ticket(front, _ring_through.bind(sale))

func _ring_through(sale: Dictionary) -> void:
	var total: int = sale.total
	var over: int = sale.over
	var tip := tip_on(total)
	var slips := 0.0
	if sale.mistakes > 0:
		slips += Rating.TILL_SLIP
	if over > 0:
		slips += Rating.WRONG_CHANGE
	var gain := total - over + tip
	review(slips)
	coach("cashier", total)
	sold(job.items, gain)
	var line := "%s bought the %s. %s" % [job.person.name, _spoken(job.items), signed(gain)]
	if over > 0:
		line += " (%s too much change)" % Ui.money(over)
	day_log.append({"text": line, "good": -1 if over > 0 else 1})
	var made := made_words(job.items)
	if made != "":
		day_log.append({"text": made, "good": 1})
	stage = "done"
	_view()
	_gesture("cheer")
	main.shop.customer_emote(customer_id, "happy")
	toast(signed(gain) if made == "" else "%s\n%s" % [signed(gain), made], Style.GREEN, 1.4 if made == "" else 3.5)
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
	main.shop.put_stone(job.stone, "inspect")
	_gesture("reach")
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
	job["points"] = grade(kind)    # marked now, felt once the haggling is over
	if job.type == "sell":
		if kind == "lab":
			Game.add_money(-Days.LAB_FEE)
		_view()
		if Barter.can_open(resale(), Game.money):
			_haggle()
		else:
			_say_offer()
	elif job.get("willing", false) and Barter.can_open(resale(), Game.money):
		stage = "offer"
		_view()
		_say_appraisal_offer()
	else:
		_close_stone()
	return true

## Marks a call on the stone in hand, yours or your appraiser's. Returns what it does to their visit
## (data/rating.gd). Nothing shows until score_call(): stars or experience now would give the answer away
## mid-haggle.
func grade(kind: String) -> float:
	var stone: Dictionary = job.stone
	var right: bool = kind == stone.answer
	var spare_lab: bool = kind == "lab" and not right
	job["call"] = kind
	job["right"] = right
	job["known"] = stone.truth if kind == "lab" else kind
	if right:
		return Rating.RIGHT
	return Rating.NEEDLESS_LAB if spare_lab else Rating.WRONG

## The call's experience, and their review of the visit, the haggling in it. Once per stone.
func score_call(haggle_stars := 0) -> void:
	if job.right:
		Game.stats.right += 1
		gain_xp(Business.XP.right)
	elif job.call != "lab":
		Game.stats.wrong += 1
	job["moved"] = review(job.points + Rating.HAGGLE * haggle_stars, cur.member)

## What the stone in hand sells for by the call made on it.
func resale() -> int:
	return Gems.value(job.known, job.stone.carats)

func fee() -> int:
	return Days.GRAND_FEE if "chandelier" in Game.upgrades else Days.FEE

## The fee for the call just graded, or what saying sorry costs.
func pay_appraisal() -> int:
	var money := fee()
	if not job.right:
		money = fee() - Days.LAB_FEE if job.call == "lab" else -Days.SORRY
	Game.add_money(money)
	return money

## The speech box, for a seller there is no haggling with: nothing to buy, or no money to buy it.
func _say_offer() -> void:
	stage = "offer"
	var said := "You call it: %s." % Gems.kind_name(job.call)
	if job.call == "lab":
		said = "The laboratory says: %s." % Gems.kind_name(job.known)
	if resale() < Barter.LEAST_RESALE:
		said += " Not worth buying."
	else:
		said += " The register can't cover a fair offer."
	_talk("%s So, what's it to be?" % said, [{"text": "No, thank you", "call": refuse_offer, "fill": Style.PAPER}])

## Someone who came for an appraisal and would sell: asked before the fee and before the answer.
func _say_appraisal_offer() -> void:
	var said := "You call it: %s." % Gems.kind_name(job.call)
	if job.call == "lab":
		said = "The laboratory says: %s." % Gems.kind_name(job.known)
	_talk("%s I only came to hear that... but I might sell it." % said, [
		{"text": "Make an offer", "call": accept_offer, "fill": Style.GREEN.lightened(0.35)},
		{"text": "Just the appraisal", "call": refuse_offer, "fill": Style.PAPER}])

## "Make an offer", to an appraisal customer.
func accept_offer() -> void:
	if mode != "job" or stage != "offer" or job.type != "appraise":
		return
	_haggle()

## "No, thank you" to a seller, or "Just the appraisal".
func refuse_offer() -> void:
	if mode != "job" or stage != "offer":
		return
	_close_stone()

func _haggle() -> void:
	stage = "haggle"
	dialog.visible = false
	var stone: Dictionary = job.stone
	var by := "Laboratory" if job.call == "lab" else "Your call"
	barter.open({"resale": resale(), "true_value": Gems.value(stone.truth, stone.carats), "name": job.person.name,
		"stone": "%s: %s  -  %.1f carats" % [by, Gems.kind_name(job.known), stone.carats], "till": Game.money,
		# An appraisal's laboratory fee comes out of the appraisal, not out of this deal.
		"lab_fee": Days.LAB_FEE if job.type == "sell" and job.call == "lab" else 0,
		"shop_stars": Game.stars(), "lab": job.call == "lab", "reluctant": job.type == "appraise", "rng": rng, "skin": Color(job.person.skin),
		"grudge": Barter.talk(Game.sour), "gentle": tutorial(),
		# By the call, like everything on this card: never by what the stone really is.
		"ring": {"price": Jewelry.price("ring", {"truth": job.known, "carats": stone.carats}, 100),
			"mount": Jewelry.cost("ring")}})

func _on_haggle_answered(outcome: String, _price: int) -> void:
	if stage != "haggle":
		return
	main.shop.customer_talk(customer_id, 1.2)
	var rude: bool = barter.haggle != null and barter.haggle.result.rude
	if rude:
		job["rude"] = true
	if outcome == "deal":
		main.shop.customer_emote(customer_id, "happy")
	else:
		main.shop.customer_emote(customer_id, "angry" if outcome == "walk" or rude else "think")

func _on_haggle_deal(price: int, stars: int) -> void:
	if stage == "haggle":
		_close_stone({"paid": price, "stars": stars, "reason": ""})

func _on_haggle_walked(reason: String, stars: int) -> void:
	if stage == "haggle":
		_close_stone({"paid": 0, "stars": stars, "reason": reason})

## Nothing is left to decide: the call counts, the money moves and the result is shown.
func _close_stone(haggle := {}) -> void:
	var out := settle_stone(haggle)
	_log_stone(out.money)
	_show_result(out.lines)

## Settles the stone in hand, yours or your appraiser's. haggle: {paid, stars, reason} as the bartering
## ended, or {} when there was none. Returns {money (the laboratory counted), lines}.
func settle_stone(haggle: Dictionary) -> Dictionary:
	var paid: int = haggle.get("paid", 0)
	var stars: int = haggle.get("stars", 0)
	var reason: String = "" if paid > 0 else haggle.get("reason", "declined")
	score_call(stars)
	# Insulted, out of patience, or sent off after a cheeky offer: they leave cross.
	if reason == "insulted" or reason == "patience" or (paid == 0 and stars < 0):
		job.happy = false
		job["upset"] = true
	elif stars < 0:
		job["squeezed"] = true
	var out := _settle_sale(paid, reason, stars) if job.type == "sell" else _settle_appraisal(paid, reason)
	# An insult is talked about for days, and the next one costs more.
	if job.get("rude", false) and not tutorial():
		Game.sour = mini(Game.sour + Barter.TALK, Barter.TALK * Barter.GRUDGE_MOST)
		out.lines.append({"text": "An insult gets round: for a day or two fewer come in and visitors are harder to please.",
			"color": Style.RED})
	if stars < 0:
		out.lines.append({"text": "Haggling: word gets round when you offer too little.", "color": Style.RED})
	elif stars > 0:
		out.lines.append({"text": "Haggling: a good price gets talked about.", "color": Style.GREEN})
	return out

func _settle_sale(paid: int, reason: String, stars: int) -> Dictionary:
	var stone: Dictionary = job.stone
	var lines := []
	var money := -Days.LAB_FEE if job.call == "lab" else 0
	if paid > 0:
		money += buy_stone(paid, lines)
	elif reason == "insulted":
		lines.append({"text": "They stormed off with their stone.", "color": Style.RED})
	elif reason == "patience":
		lines.append({"text": "They tired of haggling and kept their stone.", "color": Style.INK})
	elif reason == "second_thoughts":
		lines.append({"text": "It is worth more than you made out, so they kept it.", "color": Style.INK})
	elif stars < 0:
		lines.append({"text": "They take their stone away. They haven't forgotten that offer.", "color": Style.INK})
	elif job.right and Gems.value(stone.truth, stone.carats) < Gems.value(job.claim, stone.carats):
		Game.add_money(Days.HONEST_FEE)
		money += Days.HONEST_FEE
		lines.append({"text": "\"Fair enough. Here's %s for the honest look.\"" % Ui.money(Days.HONEST_FEE), "color": Style.GREEN})
		lines.append({"text": "Paying a natural stone's price for it would have hurt.", "color": Style.INK})
	elif job.right:
		lines.append({"text": "You let it go. No harm done.", "color": Style.INK})
	else:
		job.happy = false
		lines.append({"text": "They take their stone elsewhere, not impressed.", "color": Style.INK})
	if job.call == "lab":
		lines.append(_lab_fee_line())
		if paid <= 0:    # with a stone bought, what it is worth has said how the deal went
			lines.append(net_line(money))
	return {"money": money, "lines": lines}

## The appraisal is paid for (or apologised for) however the haggling went.
func _settle_appraisal(paid: int, reason: String) -> Dictionary:
	var stone: Dictionary = job.stone
	# The stone first: an apology paid out of a till the offer empties would otherwise cost nothing.
	var deal := []
	var money := buy_stone(paid, deal) if paid > 0 else 0
	var appraisal := pay_appraisal()
	money += appraisal
	var lines := []
	if job.right:
		lines.append({"text": "Appraisal fee: %s" % signed(appraisal), "color": Style.GREEN})
	elif job.call == "lab":
		lines.append({"text": "You could have read this one yourself. Fee %s, less the laboratory's %s."
			% [Ui.money(fee()), Ui.money(Days.LAB_FEE)], "color": Style.PLUM})
	else:
		lines.append({"text": "No fee, and %s to say sorry: %s" % [Ui.money(Days.SORRY), signed(appraisal)], "color": Style.RED})
	var worth := Gems.value(stone.truth, stone.carats)
	var about := "about %s" % Ui.money(worth) if worth > 0 else Gems.worth_words(worth)
	lines.append({"text": "At %.1f carats it is worth %s." % [stone.carats, about], "color": Style.INK})
	lines.append_array(deal)
	if paid > 0:
		pass    # the deal's own lines say what was paid and what it is worth
	elif reason == "insulted":
		lines.append({"text": "They took their stone home, offended.", "color": Style.RED})
	elif reason == "patience" or reason == "second_thoughts":
		lines.append({"text": "They kept their stone after all.", "color": Style.INK})
	return {"money": money, "lines": lines}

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

## Pays the price shaken on and puts the stone in the safe, to be sold loose or set at the bench. Adds its
## lines to `lines` and returns the money that moved (what was paid, going out).
func buy_stone(price: int, lines := []) -> int:
	var stone: Dictionary = job.stone
	var bought := Jewelry.new_stone(stone, price, Game.piece_id(), rng, tutorial())
	Game.safe.append(bought)
	job["offer"] = price
	job["bought"] = bought.id
	main.shop.spawn_money(price, true, customer_id)
	Game.add_money(-price)
	Sfx.play("pop")
	var loose := Jewelry.loose(bought)
	# Few words: a phone's card must leave the customer's goodbye somewhere to be said.
	lines.append({"text": "You paid %s. It is in your safe. Loose: %s%s." % [Ui.money(price),
		Ui.money(loose) if loose > 0 else "next to nothing", ", less than you paid" if loose < price else ""],
		"color": Style.GREEN if loose > price else (Style.RED if loose < price else Style.INK)})
	var ring := Jewelry.price("ring", bought.merged({"chipped": false}, true), 100)
	var first := " Set it at the Bench button." if Game.day == Jewelry.OPENS_DAY else ""    # said on the card: a banner would crowd it
	lines.append({"text": "In a gold ring: up to %s.%s" % [Ui.money(ring), first], "color": Style.PLUM})
	return -price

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
	if job.has("bought"):    # the price is not a loss: it is in the safe
		text += " Bought for %s, in the safe." % Ui.money(job.offer)
		money += int(job.offer)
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
	var says: Array = People.PLEASED if job.happy else People.PUT_OUT
	if job.get("upset", false):    # the haggling outweighs a right call
		job.happy = false
		says = People.OFFENDED
	elif job.happy and job.get("squeezed", false):
		says = People.SQUEEZED
	var lines := []
	if stone.answer == "lab":
		lines.append({"text": "The right call here was: send it to a laboratory.", "color": Style.INK})
		lines.append({"text": "The laboratory says: %s." % Gems.kind_name(stone.truth), "color": Style.INK})
	else:
		lines.append({"text": "It is: %s." % Gems.kind_name(stone.truth), "color": Style.INK})
	lines.append({"text": "The sign: %s. %s" % [clue[0], clue[1]], "color": Style.PLUM})
	lines.append_array(money_lines)
	result = {"head": head, "color": color, "lines": lines, "score": cur.score, "moved": job.moved,
		"say": People.pick(says, rng), "who": job.person.name, "bought": job.get("bought", "")}
	stage = "result"
	dialog.visible = false
	main.shop.customer_emote(customer_id, "happy" if job.happy else "angry")
	_gesture("cheer" if job.right else "shrug")
	Sfx.play("good" if job.right else "bad")
	Screens.result(result_card, self)
	result_card.visible = true

## The result card's button: the stone just bought goes out again as it is.
func sell_from_result() -> void:
	if stage != "result" or not job.has("bought"):
		return
	var paid := int(job.get("offer", 0))
	# What the whole deal came to counts the laboratory, if one was paid for it.
	if job.type == "sell" and job.call == "lab":
		paid += Days.LAB_FEE
	var got: int = jeweler.sell_loose(job.bought)
	if got < 0:
		return
	var words := "Sold loose for %s: " % (Ui.money(got) if got > 0 else "nothing")
	words += "you made %s." % Ui.money(got - paid) if got > paid else ("you lost %s." % Ui.money(paid - got) if got < paid else "you broke even.")
	result.lines.append({"text": words, "color": Style.GREEN if got > paid else (Style.RED if got < paid else Style.INK)})
	result.bought = ""
	Screens.result(result_card, self)

# ---------------------------------------------------------------- moving on

func carry_on() -> void:
	if mode != "job" or (stage != "result" and stage != "done" and stage != "staff_done"):
		return
	if stage == "staff_done" and here():
		_toast.visible = false
	_leave()

## The customer in hand goes: their counter is cleared and those behind move up.
func _leave() -> void:
	var gone := cur
	if here():
		result_card.visible = false
		dialog.visible = false
	if queue.is_head(gone):
		_tidy_counter(gone.station)
		if gone.station == "register":
			main.shop.set_stock(stock.duplicate())
	queue.leave(gone)
	_after_leaving()

func end_day() -> void:
	jeweler.close(false)
	prospect.close(false)
	mode = "summary"
	if queue.gave_up > 0:
		day_news.append("%d gave up waiting today. The buttons at the top show who is waiting where." % queue.gave_up)
	queue.reset()
	breaks.reset()
	_stand_at(home())
	main.shop.set_view(home_view())
	stage = ""
	Game.sour = maxi(0, Game.sour - 1)    # talk dies down
	register.close()
	barter.close()
	_tidy_counter()
	dialog.visible = false
	hud.visible = false
	if main.handbook.is_open():
		main.handbook.close()
	_earn_wages()
	news.dismiss()    # the summary tells the day's news itself
	day_stars = Game.reputation - day_rep
	Ledger.accrue(Game.books)
	Game.day += 1
	_close_books()
	day_bills = Ledger.today(Game.books)
	day_gran = int(Game.books.get("gran_today", 0))
	day_earned = Game.money - day_money
	Game.rough_today = 0    # the supplier has a fresh tray for the new day
	save()
	Sfx.play("kaching")
	Screens.summary(summary_card, self)
	summary_card.visible = true
	if _gran_thanks:
		_gran_thanks = false
		main.story.play("repaid")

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

## The morning after: late wages are paid and an overdue bill collected; on payday everybody is paid, the
## staff first, then the new bill arrives, then Grandma has her week.
func _close_books() -> void:
	var payday := Ledger.comes(Game.day)
	var wages := Ledger.back(Game.books) + (Business.owed(Game.staff) if payday else 0)
	day_wages = 0
	day_short = 0
	if wages > 0:
		day_wages = Ledger.pay_wages(Game.books, Game.money, wages)
		day_short = Ledger.back(Game.books)
		Game.add_money(-day_wages)
		if payday:
			for member in Game.staff:
				member["pay"] = 0
			if day_wages > 0:
				day_news.append("Payday: %s to your staff." % Ui.money(day_wages))
		if day_short > 0:
			day_news.append("The register came up %s short on wages. It stays owed, and is paid as money comes in."
				% Ui.money(day_short))
	var owed := Ledger.total(Game.books)
	if owed > 0 and Game.day > int(Ledger.bill(Game.books).due):
		var taken := Ledger.collect(Game.books, Game.day, Game.money)
		if taken > 0:
			Game.add_money(-taken)
			day_news.append("The bill collectors took %s from the register." % Ui.money(taken))
		if Ledger.total(Game.books) > 0:
			day_news.append("%s is still owed, with a late fee. They will be back on day %d."
				% [Ui.money(Ledger.total(Game.books)), int(Ledger.bill(Game.books).due) + 1])
	if payday:
		Ledger.arrive(Game.books, Game.day, Game.expansion, Game.tools, Game.upgrades)
		day_news.append("The bills are in: %s, due by the end of day %d. Pay them in the office, under Bills."
			% [Ui.money(Ledger.total(Game.books)), int(Ledger.bill(Game.books).due)])
	if payday and Ledger.family(Game.books) > 0:
		var gran := Ledger.gran_day(Game.books, Game.money)
		Game.add_money(-int(gran.paid))
		if gran.paid > 0:
			day_news.append("Grandma's payment: %s." % Ui.money(gran.paid))
		if gran.short > 0:
			day_news.append("Grandma was %s short, with the bills kept back. It is added to next week: no fee."
				% Ui.money(gran.short))
		_gran_thanks = gran.paid > 0 and Ledger.family(Game.books) == 0

## Staff on duty earn a day's pay at closing (payday pays it), and get better the longer they work here.
func _earn_wages() -> void:
	if tutorial():
		return
	for member in Game.staff:
		if not member.get("on", true):
			continue
		member["pay"] = int(member.get("pay", 0)) + int(Business.ROLES[member.role].wage)
		member.days = int(member.days) + 1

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

## Puts the shop on screen as it is now owned: upgrades, floor, cutting station, staff and counters.
func sync_shop() -> void:
	jeweler.refill()
	main.shop.set_bench(jeweler.has_bench())
	main.shop.set_manager_desk(not Game.staff.is_empty())
	main.shop.set_office_look(Suite.worn(Game.suite, "desk"), Suite.worn(Game.suite, "chair"))
	main.shop.set_upgrades(Game.upgrades)
	main.shop.set_expansion(Game.expansion)
	main.shop.set_cutting_desk("desk" in Game.tools, Game.tools)
	main.shop.set_staff(Game.staff.filter(func(m): return m.get("on", true)))
	if mode != "job":
		main.shop.set_stock(stock.duplicate())
		if queue.station != home():
			_stand_at(home(), true)
		return
	# In the middle of a day: what is in boxes at the register, or out of its case for somebody, stays so.
	var front: Dictionary = queue.head("register")
	var at_work: bool = front.get("stage", "") == "staff"
	var out: Array = []
	if not front.is_empty():
		out = front.job.items.map(func(it): return it.id).filter(func(id): return at_work or not front.job.remaining.has(id))
	if front.get("stage", "") == "register":
		main.shop.set_stock(stock.filter(func(s): return not out.has(s.id)))
	else:
		main.shop.set_stock(stock.duplicate())
		for id in out:
			main.shop.take_item(id)
	if queue.station == "register":
		main.shop.highlight_items(highlighted)
	if not has_station(queue.station):
		_stand_at("register")
		_refocus()
		_present()

## Mr. Opal refills the counters during the lessons, and a shop with no stock yet gets a starter set.
func _stock_the_morning() -> void:
	if tutorial() or (stock.is_empty() and Game.next_piece == 1):
		_fill_stock(capacity())
	jeweler.refill()

func _fill_stock(want: int) -> void:
	var names: Array = stock.map(func(s): return s.name)
	var batch: Array = []
	for attempt in 300:
		if stock.size() >= want:
			return
		if batch.is_empty():
			batch = Days.stock(rng, "sidecases" in Game.upgrades, Game.day)
		# The place decides the piece, so the side cases get the finer ones.
		var piece: Dictionary = batch[stock.size() % batch.size()].duplicate()
		if names.has(piece.name):
			batch = []
			continue
		piece.id = Game.piece_id()
		names.append(piece.name)
		stock.append(piece)

## The office covers the title, the day card or the day summary, and hands them back when closed. In the
## middle of a day it opens at the manager's desk only, and the shop waits meanwhile (see office.gd).
func open_office(tab := "") -> bool:
	if mode == "job" and queue.station == "desk":    # on the way there counts
		if main.office.is_open():
			_show_office(tab)
			return true
		if main.handbook.is_open():
			main.handbook.close()
		dialog.visible = false
		news.dismiss()
		Sfx.play("click")
		_show_office(tab)
		return true
	if not ["title", "intro", "summary"].has(mode) or not desk.task.is_empty():
		return false
	if not main.office.is_open():
		office_from = mode
		_stock_the_morning()
		_hide_menus()
		sync_shop()
		main.shop.set_view(home_view())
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

## Everything out of the way of the cutting desk, and the shopkeeper at it.
func to_desk() -> void:
	leave_office()
	_hide_menus()
	main.shop.player_go("cut")

func back_to_office(tab := "") -> void:
	_hide_menus()
	sync_shop()
	main.shop.player_go(home())
	main.shop.set_view(home_view())
	_show_office(tab)

func _show_office(tab: String) -> void:
	main.office.open_shop = mode == "job"
	main.office.held = _chosen() if mode == "job" else []
	main.office.set("paid_lessons", Game.paid_lessons)    # so it can offer a paid lesson again, free
	main.office.open(tab)

## The pieces somebody in the shop has asked for: not to be sold off under their noses.
func _chosen() -> Array:
	var out := []
	for t in queue.lines.register:
		out.append_array(t.job.items.map(func(it): return it.id))
	return out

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
	save()
	match mode:
		"job":
			_present()
		"summary":
			main.shop.set_view(home_view())
			Screens.summary(summary_card, self)
			summary_card.visible = true
		"title":
			show_title()
		"intro":
			start_day()    # new staff or a new cut change who comes today

func _on_office_changed() -> void:
	sync_shop()
	save()

## The office's button for the prospector's bag.
func _on_rocks_requested() -> void:
	main.office.close()
	prospect.open()

## The office's button: put the office away as usual, then to the bench.
func _on_bench_requested() -> void:
	main.office.close()
	jeweler.open()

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
	if not main.handbook.is_open() and job.has("stone") and ["stone", "loupe", "verdict", "offer", "haggle", "result"].has(stage):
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
	elif mode == "job" and queue.station != "register" and dialog.panel.is_visible_in_tree():
		# Away from the register the middle of the picture is the work: just over the buttons instead.
		to = dialog.panel.get_global_rect().position.y - _toast.get_combined_minimum_size().y - 12.0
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
	elif jeweler.is_open():
		main.bench.do_step(0.9)
	elif prospect.is_open():
		main.rocks.do_step(0.9)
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
	elif travelling:
		_on_player_arrived(queue.station)
	else:
		match stage:
			"idle":
				_skip_idle()
			"walking":
				_greet()
			"greet":
				if job.type == "bag":
					prospect.decline()
				elif job.type == "cut":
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
				refuse_offer()
			"haggle":
				# A haggle already over can only be closed: no_deal() would leave it open.
				if job.right or barter.haggle.over:
					barter.auto_step()
				else:
					barter.no_deal()
			"staff":
				team.finish()
			"result", "done", "staff_done":
				carry_on()

## Nobody in hand: go to whoever needs the player, see the staff's customers along, or let the next one in.
func _skip_idle() -> void:
	queue.hand_over()
	for at in queue.lines:
		if at != queue.station and waits_for_you(queue.head(at)):
			go(at)
			return
	for at in queue.lines:
		var t: Dictionary = queue.head(at)
		match t.get("stage", ""):
			"walking":
				queue.reached(t)
				return
			"staff":
				with_ticket(t, team.finish)
				return
			"staff_done":
				with_ticket(t, carry_on)
				return
			"greet":    # their employee is on the way back
				go(at)
				return
	if queue.pending():
		queue.arrive()
	elif queue.empty():
		end_day()

## Sends everybody home, puts this customer next, lets them in and takes the player to their counter,
## or to the desk when somebody is hired to see to them.
func _force_job(spec: Dictionary) -> void:
	if mode != "job":
		if mode != "intro":
			start_day()
		_begin_job()
		intro_card.visible = false
	queue.reset()
	_stand_at(Queue.station_of(spec.type) if team.helper(spec).is_empty() else "desk")
	for c in [result_card, verdict_card, desk_card]:
		c.visible = false
	register.close()
	barter.close()
	_put_away_desk()
	jeweler.close(false)
	prospect.close(false)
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
	_present()
	queue.arrive(true)

## Adds a customer to their line without disturbing anyone.
func _join(spec: Dictionary) -> void:
	if mode == "job":
		jobs.insert(mini(job_index + 1, jobs.size()), spec)
		queue.arrive(true)

## The developer's "buy", "sell:<case>", "appraise:<case>" or "cut:<species>:<cut>" as a customer, or {}.
func _spec(p: PackedStringArray) -> Dictionary:
	var kind := p[1] if p.size() > 1 else ""
	if kind == "buy":
		return {"type": "buy", "count": 2, "method": "cash"}
	if kind == "cut" and p.size() > 3 and has_station("cut") and Gems.SPECIES.has(p[2]) and Business.CUTS.has(p[3]):
		return {"type": "cut", "species": p[2], "cut": p[3]}
	if (kind == "sell" or kind == "appraise") and p.size() > 2 and Gems.CASES.has(p[2]):
		return {"type": kind, "case": p[2], "carats": Days.carats_for(p[2], Game.money, rng)}
	return {}

func state() -> Dictionary:
	var d := {"mode": mode, "stage": stage, "day": Game.day, "money": Game.money, "reputation": Game.reputation,
		"upgrades": Game.upgrades, "job": job_index, "jobs": jobs.size(), "hint": pointer.text if pointer else "",
		"xp": Game.xp, "level": Game.level, "stock": stock.size(), "expansion": Game.expansion, "tools": Game.tools,
		"safe": Game.safe.size(), "waiting": Game.waiting.size(), "metal": Game.metal,
		"rocks": Game.rocks.size(), "bag": Game.bag, "rockview": main.rocks.view if prospect.is_open() else "", "bench": main.bench.view if jeweler.is_open() else "",
		"learned": Game.learned, "rough": Game.rough.size(), "office": main.office.is_open(),
		"station": queue.station, "till": queue.lines.register.size(), "inspect": queue.lines.inspect.size(),
		"cut_line": queue.lines.cut.size(),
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
##   xp:N, money:N (both add; money in dollars, money:24.75 will do), office:<tab>, tool:<id>, learn:<cut>, hire:<role>, cut:<score 0..100>,
##   customer:<who> (sends the others home), join:<who> (adds them to their line), arrive (the next of
##   today's), go:register|inspect|cut|desk|bench, wait:<seconds> of the shop's day.
##   stone:<case>[:carats], bench[:<score>], set:<mount>:<score>: see the jeweler's bench below.
##   prospector, rocks[:tiers], rocks:open
##   <who>: buy, sell:<case>, appraise:<case>, cut:<species>:<cut>
## Where everything that can be clicked is, in window pixels, so a browser test can use a real mouse or finger.
func _spots() -> Dictionary:
	var to := get_viewport().get_screen_transform()
	var at := func(point: Vector2) -> Array:
		var on := to * point
		return [roundi(on.x), roundi(on.y)]
	var out := {"buttons": [], "boxes": [], "stage": stage, "mode": mode, "till": register.step, "money": Game.money,
		# amounts in cents, and the drawer's "slots" by what one is worth in cents
		"total": register.total, "paid": register.paid, "method": register.method, "left": 0}
	for b in main.find_children("*", "Button", true, false):
		if b.is_visible_in_tree() and b.text != "":
			var box: Rect2 = b.get_global_rect()
			out.buttons.append([b.text, at.call(box.get_center())[0], at.call(box.get_center())[1], b.disabled])
	for i in register.lines.size():
		var point: Vector2 = main.checkout.box_screen_position(i)
		if point.x > -1000.0:
			out.boxes.append(at.call(point))
	if register.step == "ring":
		out["scanner"] = at.call(main.checkout.scanner_screen_position())
	var cash: Control = register.cash
	if cash.is_open():
		var rig: Transform2D = cash._rig.get_global_transform()
		if cash.offering():
			out["offered"] = at.call((cash.offered_rect() as Rect2).get_center())
		out["slots"] = {}
		for v in register.PIECES:
			out.slots[str(v)] = at.call(rig * cash._slot_centre(v))
		out["mat"] = at.call(rig * cash._mat_rect().get_center())
		out.left = register.change_due() - register.in_hand()
	if register.reader.is_open():
		out["keys"] = {}
		for k in register.reader.keys:
			out.keys[k] = at.call(register.reader.keys[k].get_global_rect().get_center())
	return out

func dev_command(command: String) -> String:
	if not Game.is_local():
		return "{}"
	var p := command.split(":")
	var arg := p[1] if p.size() > 1 else ""
	match p[0]:
		"spots":
			return JSON.stringify(_spots())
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
			var spec := _spec(p)
			if not spec.is_empty():
				_force_job(spec)
		"join":
			var spec := _spec(p)
			if not spec.is_empty():
				_join(spec)
		"arrive":
			if mode == "job":
				queue.arrive(true)
		"go":
			go(arg)
		"wait":
			for i in int(maxf(0.0, float(arg)) * 4.0):
				if mode == "job":
					queue.process(0.25)
		"verdict":
			give_verdict(arg)
		"prospector":    # he walks up to the wheel (needs the cutting desk)
			if has_station("cut"):
				_force_job({"type": "bag"})
		"rocks":    # rocks[:tier,tier,...] puts a paid-for bag in hand; rocks:open opens it
			if arg == "open":
				prospect.open()
			else:
				var found := Rocks.bag(rng)
				if arg != "":
					found = []
					for tier in arg.split(","):
						if Rocks.TIERS.has(tier):
							found.append({"tier": tier, "species": Gems.SPECIES_ORDER[found.size() % 4], "polished": false,
								"carats": Rocks.TIERS[tier].carats[1]})
				prospect.fill(found)
				sync_shop()
		"stone":    # stone:<case>[:carats] puts that stone in the safe, paid for at half its loose value
			if Gems.CASES.has(arg):
				var stone := Gems.make_stone(arg, rng, 0, float(p[2]) if p.size() > 2 else 0.5)
				var id := Game.piece_id()
				Game.safe.append(Jewelry.new_stone(stone, Cents.whole(Gems.value(stone.truth, stone.carats) * 0.5), id, rng))
				sync_shop()
		"bench":    # opens it; bench:<score 0..100> does its next step
			if arg == "":
				jeweler.open()
			elif jeweler.is_open():
				main.bench.do_step(clampf(float(arg) / 100.0, 0.0, 1.0))
		"set":    # set:<mount>:<score> makes the first stone in the safe into a piece
			if not Game.safe.is_empty() and Jewelry.MOUNTS.has(arg) and jeweler.reserve(Game.safe[0].id, arg):
				var marks := {"tilt": 0.0, "prongs": [], "melee": []}
				jeweler.finish(float(p[2]) / 100.0 if p.size() > 2 else 0.95, marks)
		"xp":
			gain_xp(maxi(0, int(arg)))
		"story":    # story:loan or story:repaid
			main.story.play(arg)
		"bill":    # this week's bills arrive now
			Ledger.arrive(Game.books, Game.day, Game.expansion, Game.tools, Game.upgrades)
			if main.office.is_open():
				main.office.refresh()
		"money":
			Game.add_money(roundi(float(arg) * Cents.DOLLAR))
			if main.office.is_open():
				main.office.refresh()
		"office":
			if mode == "job" and queue.station != "desk":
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
		"break":    # break:<role> makes their break due now
			if Business.ROLES.has(arg):
				breaks.force(arg)
		"part":    # part:<score>[:<facets>] cuts that many (half of them) about this well, and leaves the desk there
			main.cutting.fill(int(p[2]) if p.size() > 2 else main.cutting.facets / 2, float(arg) / 100.0, 0.08)
		"piece":   # piece:<species>:<cut>:<score> puts one you cut in the counters
			Game.stock.append(Business.cut_piece(arg, p[2], float(p[3]) / 100.0, Game.piece_id()))
			main.shop.set_stock(Game.stock)
		"aim":     # aim:<score> stops the needle about this well
			main.cutting.take_aim(float(arg) / 100.0)
		"cut":
			if main.cutting.is_open():
				main.cutting.auto_finish(clampf(float(arg) / 100.0, 0.0, 1.0))
		"close":
			if main.handbook.is_open():
				main.handbook.close()
			elif main.cutting.is_open():
				main.cutting.cancel()
			elif jeweler.is_open():
				jeweler.close()
			elif prospect.is_open():
				prospect.close()
			elif main.office.is_open():
				main.office.close()
			elif stage == "verdict":
				back_to_stone()
			elif main.inspect.is_open():
				main.inspect.close()
	return JSON.stringify(state())

func _dev_bought() -> void:
	sync_shop()
	save()
	if main.office.is_open():
		main.office.refresh()
