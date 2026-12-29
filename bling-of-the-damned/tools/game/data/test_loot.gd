extends SceneTree
## The loot rolls: every piece has a name, the odds follow the work, the ledger keeps the best, a save survives.
##   godot.mjs script res://data/test_loot.gd

const Loot = preload("res://data/loot.gd")
const Business = preload("res://data/business.gd")
const Jewelry = preload("res://data/jewelry.gd")

var bad := 0
var ran := 0

func _ok(yes: bool, what: String, got := "") -> void:
	ran += 1
	if not yes:
		bad += 1
		print("  BAD  %s  %s" % [what, got])

func _initialize() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	for kind in Business.SETTINGS.values() + ["ring"]:
		for species in Loot.TIER:
			_ok(Loot.NAMES.has(kind) and Loot.NAMES[kind].has(species), "a name for every cut piece", "%s %s" % [kind, species])
	for mount in Jewelry.MOUNT_ORDER:
		var p := {"kind": Jewelry.MOUNTS[mount].kind, "set": mount, "species": "ruby"}
		_ok(Loot.all_keys().has(Loot.key_of(p)), "every mount has its place in the ledger", mount)
	_ok(Loot.all_keys().size() == 24, "24 entries")
	var share := {}
	for percent in [20, 60, 80, 100]:
		var counts := [0, 0, 0, 0, 0, 0]
		var masters := 0
		for i in 20000:
			var loot := Loot.roll({"kind": "ring", "species": "sapphire", "percent": percent}, rng)
			counts[loot.rank] += 1
			masters += 1 if Loot.is_master(loot) else 0
			if i < 300:
				_ok(loot.name != "" and loot.quality >= 94 and loot.quality <= 101, "quality 94 to 101", str(loot))
				_ok(loot.stats.size() == Loot.RARITY[loot.rank].stats and loot.stats.all(func(s): return s[1] >= 1), "its stats", str(loot))
				_ok((loot.power != "") == (loot.rank == 5), "only a legendary has a power")
		share[percent] = counts
		print("%3d%% work: %s  masterwork %.1f%%" % [percent, " ".join(counts.map(func(c): return "%5.1f" % (c / 200.0))), masters / 200.0])
		_ok((masters > 0) == (percent >= Loot.MASTER_AT), "masterwork takes the very best work")
	_ok(share[20][0] > 8000 and share[60][0] == 0, "only bad work is poor")
	_ok(share[100][4] > share[60][4] and share[100][5] > share[60][5] and share[60][5] > 0, "good work rolls better, luck is always possible")
	var ledger := {}
	var piece := {"kind": "ring", "species": "ruby", "percent": 80}
	piece["loot"] = Loot.make(piece, 3, 97, rng)
	_ok(Loot.record(ledger, piece), "a first is new")
	piece.loot = Loot.make(piece, 1, 100, rng)
	_ok(not Loot.record(ledger, piece) and ledger["ring:ruby"].rank == 3 and ledger["ring:ruby"].made == 2, "a worse one changes nothing", str(ledger))
	piece.loot = Loot.make(piece, 5, 101, rng)
	_ok(Loot.record(ledger, piece, false) and ledger["ring:ruby"].rank == 5 and ledger["ring:ruby"].made == 2, "a better one is kept, a stir is not another piece")
	_ok(Loot.tip([piece, {"price": 5}]) == 200 * 100, "a masterwork legendary tips twice", str(Loot.tip([piece])))
	var back: Dictionary = Loot.tidy_ledger(JSON.parse_string(JSON.stringify(ledger)))
	_ok(back["ring:ruby"].rank is int and back["ring:ruby"].name == piece.loot.name, "the ledger comes back from a save")
	var loot_back: Dictionary = JSON.parse_string(JSON.stringify(piece.loot))
	Loot.tidy(loot_back)
	_ok(loot_back == piece.loot, "and so does a piece", str(loot_back))
	_ok(Loot.stir_cost(0) == Loot.STIR and Loot.stir_cost(3) == Loot.STIR * 8, "each stir costs twice the last")
	print("loot: %d checks, %d bad" % [ran, bad])
	quit(1 if bad > 0 else 0)
