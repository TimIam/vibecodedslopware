extends Node
## Autoload "Game": everything that is saved. Change values through the functions so the HUD hears it.

signal changed

const Business = preload("res://data/business.gd")
const Cents = preload("res://data/cents.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Rating = preload("res://data/rating.gd")
const Ledger = preload("res://data/ledger.gd")

const SAVE_PATH := "user://gem_dandy.json"
const START_MONEY := 600 * Cents.DOLLAR
const SAVE_VERSION := 4          # from 3 on money is saved in cents; 4 brought ratings that are earned
const START_REP := 40.0
const OLD_REP_MOST := 70.0    # a shop saved when stars only piled up starts at three and a half at most

var day := 1
var money := START_MONEY        # in cents, like every amount in the game (data/cents.gd)
var reputation := START_REP     # 0..100, shown as 0..5 stars (data/rating.gd)
var sour := 0                   # days of talk left over insulting offers (barter/rules.gd talk())
var upgrades: Array = []        # ids of shop upgrades bought
var xp := 0                     # experience: the shop's level comes from it (data/business.gd)
var level := 1
var staff: Array = []           # hired people: {role, name, skill, days, on}
var learned: Array = []         # cuts learned at the cutting desk
var tools: Array = []           # cutting tools owned: "desk", "dops", "polisher"
var rough: Array = []           # uncut stones waiting: species names
var stock: Array = []           # pieces in the counters: {id, kind, species, price, name, (cut, quality, percent)}
var safe: Array = []            # stones bought and not yet sold or set (data/jewelry.gd)
var waiting: Array = []         # pieces with no place in the counters yet: they move in as places free
var metal := 0                  # old settings melted down, in cents: it pays for mounts
var expansion := 1              # shop floor, 1 to 3
var next_piece := 1             # numbers new pieces so their ids never repeat
var paid_lessons: Array = []    # cuts whose lesson is paid for but not passed yet
var order_taught := false       # the first cutting order has been walked through
var rough_today := 0            # rough stones bought from the supplier today
var rocks: Array = []           # the prospector's, still in the bag (data/rocks.gd)
var bag := {}                   # the tally of the bag in hand: {paid, worth}
var prospect_day := 0           # the day he next comes round; 0 before he has ever been due
var prospect_met := false       # he has explained himself once
var suite := {}                 # your own office and what is in it (data/suite.gd)
var books := Ledger.fresh()      # rent, power and the loans (data/ledger.gd)
var stats := {"right": 0, "wrong": 0, "sales": 0, "made": 0}
var handbook_tab := "basics"    # where the handbook was left
var handbook_scroll := {}       # tab -> scroll position
var sound := true
var started := false            # a shop has been opened before ("Continue" on the title)
var save_enabled := true        # tests switch this off

func _ready() -> void:
	load_game()

func add_money(n: int) -> void:
	money = max(0, money + n)
	changed.emit()

## A visit's score moves the rating toward itself. Returns what changed.
func rate(score: float, weight := Rating.MEMORY) -> float:
	var before := reputation
	reputation = Rating.after(reputation, score, weight)
	changed.emit()
	return reputation - before

## Returns the new level when this experience reaches one, else 0.
func add_xp(n: int) -> int:
	xp += n
	var reached := Business.level_for(xp)
	if reached > level:
		level = reached
		changed.emit()
		return reached
	return 0

## Pays if the till allows it.
func spend(n: int) -> bool:
	if n > money:
		return false
	add_money(-n)
	return true

func piece_id() -> String:
	next_piece += 1
	return "s%d" % next_piece

func stars() -> float:
	return reputation / 20.0

func reset() -> void:
	day = 1
	money = START_MONEY
	reputation = START_REP
	sour = 0
	upgrades = []
	xp = 0
	level = 1
	staff = []
	learned = []
	tools = []
	rough = []
	stock = []
	safe = []
	waiting = []
	metal = 0
	expansion = 1
	next_piece = 1
	paid_lessons = []
	order_taught = false
	rough_today = 0
	rocks = []
	bag = {}
	prospect_day = 0
	prospect_met = false
	suite = {}
	books = Ledger.fresh()
	stats = {"right": 0, "wrong": 0, "sales": 0, "made": 0}
	handbook_tab = "basics"
	handbook_scroll = {}
	started = false
	changed.emit()

func save_game() -> void:
	if not save_enabled:
		return
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f == null:
		return
	f.store_string(JSON.stringify({
		"day": day, "money": money, "reputation": reputation, "sour": sour, "upgrades": upgrades, "stats": stats, "version": SAVE_VERSION, "xp": xp, "staff": staff, "learned": learned,
		"tools": tools, "rough": rough, "stock": stock, "expansion": expansion, "next_piece": next_piece, "paid_lessons": paid_lessons, "order_taught": order_taught, "rough_today": rough_today,
		"safe": safe, "waiting": waiting, "metal": metal,
		"rocks": rocks, "bag": bag, "prospect_day": prospect_day, "prospect_met": prospect_met, "suite": suite, "books": books,
		"handbook_tab": handbook_tab, "handbook_scroll": handbook_scroll, "sound": sound, "started": started}))

func load_game() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	var d = JSON.parse_string(f.get_as_text()) if f else null
	if typeof(d) != TYPE_DICTIONARY:
		return
	day = int(d.get("day", 1))
	# Money was whole dollars before there were coins: the same dollars, in cents.
	var unit := Cents.DOLLAR if int(d.get("version", 1)) < 3 else 1
	money = int(d.money) * unit if d.has("money") else START_MONEY
	reputation = float(d.get("reputation", START_REP))
	if d.has("reputation") and int(d.get("version", 1)) < 4:
		reputation = minf(reputation, OLD_REP_MOST)
	sour = int(d.get("sour", 0))
	upgrades = d.get("upgrades", [])
	staff = d.get("staff", [])
	learned = d.get("learned", [])
	tools = d.get("tools", [])
	rough = d.get("rough", [])
	stock = d.get("stock", [])
	safe = d.get("safe", [])    # saves from before the bench have none of the three
	waiting = d.get("waiting", [])
	metal = int(d.get("metal", 0))
	rocks = d.get("rocks", [])
	bag = d.get("bag", {})
	for k in bag:
		bag[k] = int(bag[k])
	prospect_day = int(d.get("prospect_day", 0))
	prospect_met = d.get("prospect_met", false)
	suite = d.get("suite", {})
	books = d.get("books", Ledger.fresh(false))
	for stone in safe:
		Jewelry.tidy(stone)
	expansion = int(d.get("expansion", 1))
	next_piece = int(d.get("next_piece", 1))
	paid_lessons = d.get("paid_lessons", [])
	order_taught = d.get("order_taught", false)
	rough_today = int(d.get("rough_today", 0))
	var s: Dictionary = d.get("stats", {})
	for k in stats:
		stats[k] = int(s.get(k, 0))
	# A shop from before experience existed gets credit for what it has done.
	xp = int(d.get("xp", stats.right * Business.XP.right + stats.sales * Business.XP.sale))
	level = Business.level_for(xp)
	for m in staff:    # JSON brings numbers back as decimals
		m.skill = int(m.skill)
		m.days = int(m.days)
		m.xp = int(m.get("xp", 0))
	for p in stock + waiting:
		p.price = int(p.price) * unit
		if p.has("set"):    # made at the bench, which came after money was in cents
			p.paid = int(p.paid)
			p.percent = int(p.percent)
			if p.has("loose"):
				p.loose = int(p.loose)
	handbook_tab = d.get("handbook_tab", "basics")
	handbook_scroll = d.get("handbook_scroll", {})
	sound = d.get("sound", true)
	started = d.get("started", false)

## True when the page is served from this computer: the only place test hooks exist.
func is_local() -> bool:
	if not OS.has_feature("web"):
		return true
	var host = JavaScriptBridge.eval("location.hostname", true)
	return host == "localhost" or host == "127.0.0.1"
