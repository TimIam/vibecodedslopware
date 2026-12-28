extends Node
## Autoload "Game": everything that is saved. Change values through the functions so the HUD hears it.

signal changed

const SAVE_PATH := "user://gem_dandy.json"
const START_MONEY := 600
const START_REP := 40

var day := 1
var money := START_MONEY
var reputation := START_REP     # 0..100, shown as 0..5 stars
var upgrades: Array = []        # ids of shop upgrades bought
var level := 1                  # shop level (the later cutting desk and staff unlock by it)
var staff: Array = []           # hired people, none yet
var learned: Array = []         # things learned (cuts, later)
var stats := {"right": 0, "wrong": 0, "sales": 0}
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

func add_reputation(n: int) -> void:
	reputation = clampi(reputation + n, 0, 100)
	changed.emit()

func stars() -> float:
	return reputation / 20.0

func reset() -> void:
	day = 1
	money = START_MONEY
	reputation = START_REP
	upgrades = []
	level = 1
	staff = []
	learned = []
	stats = {"right": 0, "wrong": 0, "sales": 0}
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
		"day": day, "money": money, "reputation": reputation, "upgrades": upgrades, "stats": stats, "version": 1, "level": level, "staff": staff, "learned": learned,
		"handbook_tab": handbook_tab, "handbook_scroll": handbook_scroll, "sound": sound, "started": started}))

func load_game() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	var d = JSON.parse_string(f.get_as_text()) if f else null
	if typeof(d) != TYPE_DICTIONARY:
		return
	day = int(d.get("day", 1))
	money = int(d.get("money", START_MONEY))
	reputation = int(d.get("reputation", START_REP))
	upgrades = d.get("upgrades", [])
	level = int(d.get("level", 1))
	staff = d.get("staff", [])
	learned = d.get("learned", [])
	var s: Dictionary = d.get("stats", {})
	for k in stats:
		stats[k] = int(s.get(k, 0))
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
