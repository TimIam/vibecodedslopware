extends RefCounted
## The jeweler's bench's work, and what happens to what is bought: the safe, the melting pot, finished pieces
## and where they go. The bench's screen is jewel/bench.gd; the numbers are data/jewelry.gd.
##
## Nothing owned is ever lost: a stone stays in the safe until it is sold or set, and a finished piece is in
## the counters (Game.stock) or waiting for a place (Game.waiting).

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Loot = preload("res://data/loot.gd")
const Ui = preload("res://flow/ui.gd")
const Screens = preload("res://flow/screens.gd")

var flow: Node
var over := ""          # the mode the bench was opened over ("job", "title", "intro", "summary"), "" while shut
var luck := RandomNumberGenerator.new()    # its own, so that a roll never changes who walks in
var fresh := false      # the last roll was a first, or the rarest of its kind so far
var reserved := {}      # a mount paid for and not yet made: {id, mount, cash, metal}

func _init(owner_flow: Node) -> void:
	flow = owner_flow
	luck.randomize()

func is_open() -> bool:
	return over != ""

## From the day anybody sells a stone, and whenever there is something in the safe or waiting.
func has_bench() -> bool:
	return Game.day >= Jewelry.OPENS_DAY or not Game.safe.is_empty() or not Game.waiting.is_empty()

func stone(id: String) -> Dictionary:
	for s in Game.safe:
		if s.id == id:
			return s
	return {}

## What the whole safe fetches loose.
func loose_total() -> int:
	var total := 0
	for s in Game.safe:
		total += Jewelry.loose(s)
	return total

## "3 stones in the safe, 420g loose." or "".
func safe_words() -> String:
	var n := Game.safe.size()
	if n == 0:
		return ""
	return "%d %s in the safe, worth %s loose." % [n, "stone" if n == 1 else "stones", Ui.money(loose_total())]

# ---------------------------------------------------------------- opening and shutting

## In the middle of a day the bench is a place to run to; otherwise it opens over the card that is up.
func open(id := "") -> bool:
	if is_open():
		flow.main.bench.show_stone(id)
		return true
	if flow.mode == "job":
		if not has_bench():
			return false
		if flow.queue.station != "bench":
			return flow.go("bench")    # it opens when they get there
		over = "job"
	elif ["title", "intro", "summary"].has(flow.mode) and flow.desk.task.is_empty():
		flow.leave_office()
		flow._hide_menus()
		over = flow.mode
	else:
		return false
	if flow.main.handbook.is_open():
		flow.main.handbook.close()
	flow.dialog.visible = false
	flow.news.dismiss()
	flow.main.bench.open(id)
	return true

## Shuts the screen. `leave`: the player goes back to where they were (not when the day is being cleared away).
func close(leave := true) -> void:
	if not is_open():
		return
	cancel()
	var was := over
	over = ""
	flow.main.bench.close()
	if not leave:
		return
	flow.sync_shop()
	if was != "job":
		flow.save()
	match was:
		"job":
			if flow.mode != "job":
				return
			if flow.queue.station == "bench":
				flow.go(flow.home())
			flow._after_leaving_bench()
		"summary":
			flow.main.shop.set_view(flow.home_view())
			Screens.summary(flow.summary_card, flow)
			flow.summary_card.visible = true
		"intro":
			Screens.intro(flow.intro_card, flow)
			flow.intro_card.visible = true
		"title":
			flow.show_title()

# ---------------------------------------------------------------- the safe

## The quick way: the stone as it is, and the old setting's metal into the pot. Returns what it fetched.
func sell_loose(id: String) -> int:
	var s := stone(id)
	if s.is_empty() or reserved.get("id", "") == id:
		return -1
	var got := Jewelry.loose(s)
	Game.metal += int(s.scrap)
	Game.safe.erase(s)
	Game.add_money(got)
	Game.stats.sales += 1
	flow.gain_xp(Business.XP.sale)
	Sfx.play("kaching" if got >= int(s.paid) else "pop")
	if flow.mode == "job":
		flow.day_log.append({"text": "You sold the %s loose: paid %s, got %s." % [Jewelry.short_name(s.truth),
			Ui.money(s.paid), Ui.money(got)], "good": signi(got - int(s.paid))})
	_keep()
	return got

func sell_all() -> int:
	var total := 0
	for s in Game.safe.duplicate():
		total += maxi(0, sell_loose(s.id))
	return total

## The stone out of its old setting, and the metal melted down. Returns what the pot gained.
func take_out(id: String) -> int:
	var s := stone(id)
	if s.is_empty() or s.out:
		return 0
	var scrap := int(s.scrap)
	s.out = true
	s.scrap = 0
	Game.metal += scrap
	_keep()
	return scrap

# ---------------------------------------------------------------- making a piece

## The mount and any small diamonds are paid for as the work starts, from the pot first. False if short.
func reserve(id: String, mount: String) -> bool:
	cancel()
	if stone(id).is_empty():
		return false
	var metal := Jewelry.from_metal(mount, Game.metal)
	var cash := Jewelry.cost(mount) - metal
	if not Game.spend(cash):
		return false
	Game.metal -= metal
	reserved = {"id": id, "mount": mount, "cash": cash, "metal": metal}
	return true

## Taken off the bench unfinished: what was paid comes back.
func cancel() -> void:
	if reserved.is_empty():
		return
	Game.add_money(reserved.cash)
	Game.metal += reserved.metal
	reserved = {}

## The piece is made. Returns {piece, in_case}, or {} with nothing reserved.
func finish(score: float, marks: Dictionary) -> Dictionary:
	if reserved.is_empty():
		return {}
	var s := stone(reserved.id)
	if s.is_empty():
		cancel()
		return {}
	var piece := Jewelry.piece(s, reserved.mount, score, marks, Game.piece_id())
	reserved = {}
	Game.safe.erase(s)
	Game.stats.made += 1
	roll(piece)
	var in_case := place(piece)
	if piece.quality != "chipped":
		flow.gain_xp(Business.XP.set)
	if flow.mode == "job":
		flow.day_log.append({"text": "You set a %s: a %d%% setting, priced %s." % [Business.spoken(piece),
			piece.percent, Ui.money(piece.price)], "good": 1})
		flow.sync_shop()
	_keep()
	return {"piece": piece, "in_case": in_case}

## What a piece made here turns out to be in the MMO's terms (data/loot.gd), and the ledger's entry for it.
func roll(piece: Dictionary, count := true) -> void:
	piece["loot"] = Loot.roll(piece, luck)
	fresh = Loot.record(Game.ledger, piece, count)
	flow.gain_xp(int(Loot.RARITY[int(piece.loot.rank)].xp) if count else 0)

## Back in the cauldron with it: the same piece at the same price, rolled again. Each stir costs twice the last.
func stir(piece: Dictionary) -> bool:
	if not piece.has("loot") or not (Game.stock.any(func(p): return is_same(p, piece)) or Game.waiting.any(func(p): return is_same(p, piece))):
		return false
	var stirs := int(piece.get("stirs", 0))
	if not Game.spend(Loot.stir_cost(stirs)):
		return false
	piece["stirs"] = stirs + 1
	roll(piece, false)
	flow.sync_shop()
	_keep()
	return true

## Your own work always gets a place: a full case gives up its cheapest ready-made piece (which waits and
## comes back), unless somebody has asked for it. False when there was nothing to move.
func place(piece: Dictionary) -> bool:
	if Game.stock.size() < flow.capacity():
		Game.stock.append(piece)
		return true
	var held: Array = flow._chosen()
	var plain: Array = Game.stock.filter(func(p): return not p.has("set") and not p.has("cut") and not held.has(p.id))
	if plain.is_empty():
		Game.waiting.append(piece)
		return false
	plain.sort_custom(func(a, b): return int(a.price) < int(b.price))
	Game.stock[Game.stock.find(plain[0])] = piece
	Game.waiting.append(plain[0])
	return true

## Places have come free: what is waiting moves in, your own work first and the dearest first.
func refill() -> void:
	while not Game.waiting.is_empty() and Game.stock.size() < flow.capacity():
		var best := 0
		for i in range(1, Game.waiting.size()):
			if _rank(Game.waiting[i]) > _rank(Game.waiting[best]):
				best = i
		Game.stock.append(Game.waiting.pop_at(best))

static func _rank(p: Dictionary) -> int:
	return int(p.price) + (1 << 40 if p.has("set") or p.has("cut") else 0)

## Outside a day every change is kept at once. In one, nothing is saved until closing time.
func _keep() -> void:
	if flow.mode != "job":
		Game.save_game()
