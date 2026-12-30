extends SceneTree
## The economy, played out:  node gem-dandy/tools/godot.mjs script res://tests/balance.gd
## Simulates many days of the growing shop for a careful player, a careless one, one who buys everything
## at once and one who always offers too little, and reports when each thing is reached, whether hired help
## and cutting pay, what the jeweler's bench adds, what the rating is worth, and whether there is a way to get
## stuck or to make money from nothing. No nodes, no saving, under a minute. The line (queue.gd) is played
## in seconds but without the shop: customers arrive at the pace the rating sets, whoever serves a counter
## takes their time over each, and how long people were left decides their reviews.
##
## Prices and rules come from data/business.gd, data/gems.gd and flow/days.gd. What flow/flow.gd,
## flow/team.gd and manage/office.gd do with them is mirrored in the "settling" functions below (named
## after what they mirror): change those two places together.

const Business = preload("res://data/business.gd")
const Gems = preload("res://data/gems.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Rocks = preload("res://data/rocks.gd")
const Days = preload("res://flow/days.gd")
const Barter = preload("res://barter/rules.gd")
const Rating = preload("res://data/rating.gd")
const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR

const SEEDS := 24
const PERCENTS := [0, 25, 50, 80, 100]
const LAST_DAY := 70
const START_MONEY := 600 * D          # core/game.gd START_MONEY
# Seconds a person at the keys takes over each, walking there included.
const HANDS := {"buy": 19.0, "piece": 4.0, "sell": 38.0, "appraise": 28.0, "cut": 34.0}
const NEXT := {"staff": 4.7, "you": 1.5}    # before the next can be served: team.LINGER, and walking up

## right: chance of the right call. slip: chance of too much change at the till. cut / spread: desk score.
## own: the most of their own rough they cut in one office visit.
## face: the face they open a haggle at and, then, the one they settle for (barter/rules.gd mood());
## empty: they do not read it, and offer these parts of the resale ("offers"). buys: chance they press "Make
## an offer" to an appraisal customer who would sell. pace: how long they take, against HANDS.
## sets: share of the stones bought that they take to the jeweler's bench (the rest are sold loose).
const PLAYERS := {
	"careful":  {"right": 0.95, "slip": 0.0,  "cut": 0.80, "spread": 0.10, "own": 2, "face": [3, 3], "buys": 1.0, "pace": 1.0, "sets": 1.0},
	"careless": {"right": 0.60, "slip": 0.25, "cut": 0.55, "spread": 0.20, "own": 1, "face": [], "buys": 0.5, "pace": 0.8,
		"offers": [0.45, 0.55, 0.65], "sets": 0.4},
	"eager":    {"right": 0.85, "slip": 0.05, "cut": 0.70, "spread": 0.15, "own": 2, "face": [2, 3], "buys": 1.0, "pace": 0.85, "sets": 0.8},
	# As good as the careful one at everything else, and shops the same way: only the offers differ.
	"lowball":  {"right": 0.95, "slip": 0.0,  "cut": 0.80, "spread": 0.10, "own": 2, "face": [], "buys": 1.0, "pace": 1.1,
		"offers": [0.35, 0.42, 0.50], "like": "careful", "sets": 1.0},
}
const BLIND_TAKES := 0.75    # a player who does not read the face pays their asking price up to this part of the resale
const ORDER := ["careful", "careless", "eager", "lowball"]

## What a careful player saves for, in turn. Locked things are passed over until they open.
const WISHES := ["tool:desk", "lesson:cabochon", "upgrade:plants", "tool:dops", "lesson:step", "upgrade:sidecases",
	"hire:cashier", "upgrade:rug", "expand:2", "upgrade:goldsign", "lesson:oval", "hire:appraiser", "tool:polisher",
	"lesson:cushion", "upgrade:awning", "hire:cutter", "lesson:brilliant", "upgrade:chandelier", "expand:3"]

var rng := RandomNumberGenerator.new()
const Ledger = preload("res://data/ledger.gd")
var tally := {}           # where the money came from and went, summed over a run
var bench := true         # false: every stone is sold loose, for comparing

func _initialize() -> void:
	_progress()
	_bench_value()
	_lowballing()
	# From here on each job is priced by itself, with no days for set pieces to sell in: a stone is worth
	# what it fetches loose.
	bench = false
	_rating_value()
	_recovery()
	_staff_value()
	_cutting_value()
	_prospecting()
	_loops()
	_stuck()
	quit()

# ================================================================ the prospector's bag

## Many bags, cut by different hands: what comes out against what was paid. "Set" also puts every stone that
## is worth a ring's mount into one (a perfect setting is not assumed: the same hands set it).
func _prospecting() -> void:
	const BAGS := 40000
	print("\nthe prospector's bag: %s for %d rocks, %d bags each" % [Cents.words(Rocks.BAG_PRICE), Rocks.BAG_SIZE, BAGS])
	print("  who cuts, how        avg loose  median  bags that lose  double it   avg set in rings")
	var rng := RandomNumberGenerator.new()
	for hands in [["careless 60%", 0.60], ["good 85%", 0.85], ["perfect", 1.0]]:
		for cut in ["cabochon", "step", "brilliant"]:
			rng.seed = 7
			var all := []
			var total := 0.0
			var set_total := 0.0
			var lose := 0
			var twice := 0
			for i in BAGS:
				var loose := 0
				var made := 0
				for rock in Rocks.bag(rng):
					if rock.tier == "dud":
						continue
					var score := 1.0 if hands[1] >= 1.0 else clampf(float(hands[1]) + rng.randf_range(-0.07, 0.07), 0.0, 1.0)
					rock["id"] = "r"
					var stone := Rocks.stone(rock, cut, Business.percent(score), Color.WHITE)
					var worth := int(stone.worth)
					loose += worth
					var more: int = Jewelry.added("ring", stone, Business.percent(score)) - Jewelry.cost("ring")
					made += worth + maxi(0, more)
				all.append(loose)
				total += loose
				set_total += made
				lose += 1 if loose < Rocks.BAG_PRICE else 0
				twice += 1 if loose >= 2 * Rocks.BAG_PRICE else 0
			all.sort()
			print("  %-12s %-9s %8s %8s %11.0f%% %10.0f%% %14s" % [hands[0], cut, Cents.words(Cents.whole(total / BAGS)),
				Cents.words(all[BAGS / 2]), 100.0 * lose / BAGS, 100.0 * twice / BAGS, Cents.words(Cents.whole(set_total / BAGS))])

# ================================================================ the shop

func _new_shop() -> Dictionary:
	return {"day": 1, "money": START_MONEY, "xp": 0, "level": 1, "upgrades": [], "tools": [], "learned": [],
		"rough": [], "stock": [], "expansion": 1, "staff": [], "stars": 40.0, "sour": 0, "earned": 0, "when": {},
		"visit": {"kept": 0.0, "browsed": 0.0, "score": 0.0},
		"metal": 0, "waiting": [], "books": Ledger.fresh()}

func _review(s: Dictionary, bonus: float, member := {}) -> void:    # flow.review
	bonus += (Rating.COZY if "rug" in s.upgrades else 0.0) + (Rating.TALKED_ABOUT if s.sour > 0 else 0.0)
	_score_visit(s, Rating.satisfaction(Rating.service(s.visit.kept, s.visit.browsed, bonus), int(member.get("skill", 0))))

func _score_visit(s: Dictionary, score: float) -> void:    # flow._rate
	s.visit.score = score
	tally["visits"] = tally.get("visits", 0) + 1
	tally["score"] = tally.get("score", 0.0) + score
	s.stars = Rating.after(s.stars, score, Rating.MEMORY * (0.5 if Days.TUTORIAL.has(s.day) else 1.0))

## team.finish: their tip is their own, and teaches them.
func _tip(s: Dictionary, member: Dictionary, total: int) -> void:
	if member.is_empty():
		return
	var got := Business.tip(member.role, total, s.visit.score)
	tally["tips " + member.role] = tally.get("tips " + member.role, 0) + got
	if Business.learn(member, got) > 0:
		_note(s, "%s:%d" % [member.role, member.skill])

func _note(s: Dictionary, what: String) -> void:
	if not s.when.has(what):
		s.when[what] = s.day

func _count(key: String, money: int) -> void:
	tally[key] = tally.get(key, 0) + money

func _earn(s: Dictionary, money: int, key: String) -> void:
	var before: int = s.money
	s.money = maxi(0, s.money + money)    # Game.add_money
	if not ["bought", "to Grandma"].has(key) and s.has("earned"):
		s.earned += s.money - before
	_count(key, s.money - before)

func _xp(s: Dictionary, n: int) -> void:
	s.xp += n
	var reached := Business.level_for(s.xp)
	while s.level < reached:
		s.level += 1
		_note(s, "level:%d" % s.level)

func _capacity(s: Dictionary) -> int:
	return Business.capacity(s.upgrades, s.expansion)

func _usable(s: Dictionary) -> Array:
	return Business.CUT_ORDER.filter(func(c): return s.learned.has(c) and Business.cut_open(c, s.tools, s.level))

func _batch(s: Dictionary) -> Array:
	return Days.stock(rng, "sidecases" in s.upgrades, s.day)

func _score(p: Dictionary) -> float:
	return clampf(p.cut + rng.randf_range(-p.spread, p.spread), 0.0, 1.0)

# ================================================================ settling a job (mirrors flow/)

## flow._choose_pieces / sold / _on_sale / team._serve
func _buy_job(s: Dictionary, job: Dictionary, p: Dictionary, member := {}) -> void:
	var items := []
	var made: Array = s.stock.filter(func(it): return it.has("set"))
	var plain: Array = s.stock.filter(func(it): return not it.has("set"))
	for i in mini(int(job.count), plain.size()):
		items.append(plain.pop_at(rng.randi() % plain.size()))
	if not made.is_empty():    # a piece from your bench, as well
		items.append(made[rng.randi() % made.size()])
		tally["jewelry sold"] = tally.get("jewelry sold", 0) + 1
	for it in items:
		s.stock.remove_at(s.stock.find(it))
	while not s.waiting.is_empty() and s.stock.size() < _capacity(s):    # jeweler.refill
		s.stock.append(s.waiting.pop_front())
	if items.is_empty():
		_review(s, Rating.NOTHING_TO_SELL, member)
		tally["turned_away"] = tally.get("turned_away", 0) + 1
		return
	var total := 0
	for it in items:
		total += int(it.price)
	var tip: int = Cents.whole(total * 0.1, 5) if "plants" in s.upgrades else 0
	var over := 0
	if member.is_empty() and rng.randf() < p.slip:
		over = 5 * D * rng.randi_range(1, 4)
	_earn(s, total + tip - over, "counter sales")
	_xp(s, Business.XP.sale)
	_review(s, (Rating.TILL_SLIP + Rating.WRONG_CHANGE) if over > 0 else 0.0, member)
	_tip(s, member, total)

func _answers(s: Dictionary, stone: Dictionary) -> Array:    # flow.answers_today
	var all: Array = Gems.ANSWERS[stone.species]
	if not Days.TUTORIAL.has(s.day):
		return all
	var short: Array = Days.TUTORIAL[s.day].answers
	var out: Array = all.filter(func(a): return short.has(a))
	return out if out.has(stone.answer) else all

## The player's side of barter/card.gd: reads the face, or does not.
func _play_haggle(h: RefCounted, p: Dictionary) -> void:
	if p.face.is_empty():
		var i := 0
		while not h.over:
			if h.can_take() and h.asking <= h.resale * BLIND_TAKES:
				h.take_theirs()
			else:
				h.send(int(h.resale * p.offers[mini(i, p.offers.size() - 1)]))
				i += 1
		return
	h.send(h.lowest_for(p.face[0]))
	while not h.over:
		if h.can_take() and h.asking <= h.lowest_for(p.face[1]):
			h.take_theirs()
		else:
			h.send(maxi(h.last_offer + h.step, h.lowest_for(p.face[1])))

## flow.give_verdict, grade, score_call, pay_appraisal, settle_stone / team._read_stone. `member` is the
## hired appraiser on the job, or {} when the player `p` does it.
func _stone_job(s: Dictionary, job: Dictionary, kind: String, p: Dictionary, member: Dictionary) -> void:
	var stone: Dictionary = job.stone
	var right: bool = kind == stone.answer
	var known: String = stone.truth if kind == "lab" else kind
	var points := Rating.RIGHT if right else (Rating.NEEDLESS_LAB if kind == "lab" else Rating.WRONG)
	var sale: bool = job.type == "sell"
	if sale and kind == "lab":
		_earn(s, -Days.LAB_FEE, "stones bought")
	# Whether there is a haggle: a seller, or an appraisal customer who would sell and is asked.
	var asks := sale
	if not sale and member.is_empty() and not Days.TUTORIAL.has(s.day):
		asks = rng.randf() < Days.WILLING and rng.randf() < p.buys
	var resale := Gems.value(known, stone.carats)
	var real := Gems.value(stone.truth, stone.carats)
	var paid := 0
	var haggled := 0
	var declined := true
	if asks and Barter.can_open(resale, s.money):
		var names: Array = Barter.REGULARS.keys()
		var h := Barter.new(resale, real, Barter.temper_of(names[rng.randi() % names.size()]), rng,
			{"till": s.money, "shop_stars": s.stars / 20.0, "reluctant": not sale, "grudge": Barter.talk(s.sour),
			"gentle": Days.TUTORIAL.has(s.day)})
		if member.is_empty():
			_play_haggle(h, p)
		else:
			Barter.staff_haggle(h, int(member.skill), rng)
		paid = h.paid
		haggled = h.stars
		declined = h.paid == 0 and h.result.reason == "declined"
		tally["haggles"] = tally.get("haggles", 0) + 1
		tally["deals"] = tally.get("deals", 0) + (1 if paid > 0 else 0)
		tally["haggle_stars"] = tally.get("haggle_stars", 0) + haggled
		if h.insults > 0:
			tally["insults"] = tally.get("insults", 0) + 1
			if not Days.TUTORIAL.has(s.day):
				s.sour = mini(s.sour + Barter.TALK, Barter.TALK * Barter.GRUDGE_MOST)
	if right:
		_xp(s, Business.XP.right)
	_review(s, points + Rating.HAGGLE * haggled, member)
	_tip(s, member, 0)
	if paid > 0:    # buy_stone, then the jeweler's bench
		_earn(s, -paid, "stones bought")
		_bench_job(s, Jewelry.new_stone(stone, paid, "s", rng, Days.TUTORIAL.has(s.day)), p)
	if not sale:
		var fee: int = Days.GRAND_FEE if "chandelier" in s.upgrades else Days.FEE
		var money := fee
		if not right:
			money = fee - Days.LAB_FEE if kind == "lab" else -Days.SORRY
		_earn(s, money, "appraisals")
	elif paid == 0 and declined and haggled >= 0 and right \
			and real < Gems.value(Days.claim_of(stone.species), stone.carats):
		_earn(s, Days.HONEST_FEE, "honest thank-yous")

## flow/jeweler.gd: sell the stone loose, or set it in the mount that clears the most by the player's hand.
## The old setting is melted either way. A player sells loose when no mount would pay for itself, when the
## till cannot take it, or (by "sets") when they cannot be bothered.
func _bench_job(s: Dictionary, stone: Dictionary, p: Dictionary) -> void:
	s.metal += int(stone.scrap)
	var best := ""
	var gain := 0
	if bench and rng.randf() < p.sets:
		if stone.chipped and "desk" in s.tools and not _usable(s).is_empty():    # recut first
			stone.recut = Business.percent(_score(p))
		for mount in Jewelry.MOUNT_ORDER:
			var cash: int = Jewelry.cost(mount) - Jewelry.from_metal(mount, s.metal)
			var more: int = Jewelry.added(mount, stone, Business.percent(p.cut)) - cash
			if more > gain and s.money >= cash + 40 * D:
				best = mount
				gain = more
	if best == "":
		_earn(s, Jewelry.loose(stone), "stones sold loose")
		_xp(s, Business.XP.sale)
		return
	var metal: int = Jewelry.from_metal(best, s.metal)
	s.metal -= metal
	_earn(s, -(Jewelry.cost(best) - metal), "mounts")
	var piece := Jewelry.piece(stone, best, _score(p), {}, "p")
	tally["jewelry made"] = tally.get("jewelry made", 0) + 1
	_xp(s, Business.XP.set)
	if s.stock.size() >= _capacity(s):    # jeweler.place: it takes a ready-made piece's place
		for i in s.stock.size():
			var it: Dictionary = s.stock[i]
			if not it.has("set") and not it.has("cut"):
				s.waiting.append(it)
				s.stock.remove_at(i)
				break
	if s.stock.size() < _capacity(s):
		s.stock.append(piece)
	else:
		s.waiting.append(piece)

func _player_call(s: Dictionary, stone: Dictionary, p: Dictionary) -> String:
	if rng.randf() < p.right:
		return stone.answer
	var wrong: Array = _answers(s, stone).filter(func(a): return a != stone.answer)
	return wrong[rng.randi() % wrong.size()]

## desk.settle
func _order_job(s: Dictionary, cut: String, score: float, member := {}) -> void:
	var quality: Dictionary = Business.quality_for(score)
	_earn(s, Business.service_fee(cut, score), "cutting orders")
	_review(s, Rating.CUT[quality.id], member)
	_tip(s, member, 0)
	if quality.id != "chipped":
		_xp(s, Business.XP.cut)

func _worker(s: Dictionary, job: Dictionary) -> Dictionary:    # team.worker
	if Days.TUTORIAL.has(s.day):
		return {}
	match job.type:
		"buy":
			return Business.on_duty(s.staff, "cashier")
		"sell", "appraise":
			return Business.on_duty(s.staff, "appraiser")
		"cut":
			if "desk" in s.tools and s.learned.has(job.cut):
				return Business.on_duty(s.staff, "cutter")
	return {}

# ================================================================ one day

## How long this one takes: flow/team.gd seconds for the staff, HANDS for the player.
func _seconds(job: Dictionary, member: Dictionary, p: Dictionary) -> float:
	var count := int(job.get("count", 1))
	if member.is_empty():
		return (HANDS[job.type] + (HANDS.piece * (count - 1) if job.type == "buy" else 0.0)) * p.pace
	var skill := int(member.skill)
	match String(member.role):
		"cashier":
			return 1.0 + count * Business.scan_seconds(skill) + (Business.pay_seconds(skill, "cash") + Business.pay_seconds(skill, "card")) * 0.5
		"appraiser":
			return 1.0 + Business.inspect_seconds(skill)
	return 1.0 + Business.cut_seconds(skill)

func _play_day(s: Dictionary, p: Dictionary) -> void:
	var tutorial := Days.TUTORIAL.has(s.day)
	if tutorial:    # Mr. Opal refills
		while s.stock.size() < _capacity(s):
			var batch := _batch(s)
			s.stock.append(batch[s.stock.size() % batch.size()].duplicate())
	var jobs: Array = (Days.TUTORIAL[s.day].jobs as Array).duplicate(true) if tutorial \
		else Days.normal_jobs(rng, s.upgrades, s.money, s.expansion, _usable(s), s.stars, Barter.talk(s.sour))
	tally["customers"] = tally.get("customers", 0) + jobs.size()
	var at := 0.0
	var free := {}    # who is serving -> when they are next free
	var done := 0.0
	for job in jobs:
		# flow/queue.gd: the next one comes sooner the better the name, and an empty shop fills.
		var gap := Days.WITH_GAP if tutorial else Days.arrival_gap(s.day) / Rating.traffic(s.stars)
		at = minf(at + gap, maxf(at, done) + maxf(Days.QUIET_GAP, gap * 0.25))
		var member := _worker(s, job)
		var server: String = member.get("role", "you")
		var looking := rng.randf_range(4.0, 8.0) if job.type == "buy" and not tutorial else 0.0
		var took := _seconds(job, member, p)
		var start := maxf(at + looking, free.get(server, 0.0))
		var wait := 0.0 if tutorial else start - at - looking
		s.visit = {"kept": wait + (0.0 if tutorial else took * (1.0 if server != "you" else Rating.ATTENDED)),
			"browsed": looking, "score": 0.0}
		if wait > Days.patience(s.day) and Days.patience(s.day) > 0.0:    # flow._walk_out
			_score_visit(s, 0.0)
			tally["gave_up"] = tally.get("gave_up", 0) + 1
			continue
		if wait > Rating.GRACE:
			tally["kept"] = tally.get("kept", 0) + 1
		free[server] = start + took + NEXT["you" if server == "you" else "staff"]
		done = maxf(done, free[server])
		match job.type:
			"buy":
				_buy_job(s, job, p, member)
			"cut":
				_order_job(s, job.cut, _score(p) if member.is_empty() else Business.cutter_score(member, rng), member)
			_:
				job["stone"] = Gems.make_stone(job["case"], rng, int(job.get("herrings", 0)), float(job.get("carats", 0.0)))
				var kind: String = _player_call(s, job.stone, p) if member.is_empty() \
					else Business.appraiser_call(member, job.stone, rng)
				_stone_job(s, job, kind, p, member)
	tally["seconds"] = tally.get("seconds", 0.0) + done
	s.sour = maxi(0, s.sour - 1)    # flow.end_day
	if not tutorial:    # flow._earn_wages
		for m in s.staff:
			if not m.get("on", true):
				continue
			m["pay"] = int(m.get("pay", 0)) + int(Business.ROLES[m.role].wage)
			m.days = int(m.days) + 1
	Ledger.accrue(s.books)
	s.day += 1
	# flow._close_books
	var payday := Ledger.comes(s.day)
	var owed: int = Ledger.back(s.books) + (Business.owed(s.staff) if payday else 0)
	if owed > 0:
		_earn(s, -Ledger.pay_wages(s.books, s.money, owed), "wages")
		if payday:
			for m in s.staff:
				m["pay"] = 0
			if Ledger.back(s.books) > 0:
				tally["short paydays"] = tally.get("short paydays", 0) + 1
	var past_due: bool = Ledger.total(s.books) > 0 and s.day > int(Ledger.bill(s.books).get("due", 0))
	var fined: bool = Ledger.bill(s.books).get("fined", false)
	var collected := Ledger.collect(s.books, s.day, s.money)
	if collected > 0:
		_earn(s, -collected, "bills")
	if past_due:
		tally["collections"] = tally.get("collections", 0) + 1
	if not fined and Ledger.bill(s.books).get("fined", false):
		tally["late fees"] = tally.get("late fees", 0) + 1
	if payday:
		Ledger.arrive(s.books, s.day, s.expansion, s.tools, s.upgrades)
	if payday and Ledger.family(s.books) > 0:
		tally["gran weeks"] = tally.get("gran weeks", 0) + 1
		var gran := Ledger.gran_day(s.books, s.money)
		_earn(s, -int(gran.paid), "to Grandma")
		if gran.short > 0:
			tally["gran short"] = tally.get("gran short", 0) + 1
		if Ledger.family(s.books) == 0:
			_note(s, "family paid")

## The waiting bill, if the register can pay it with today's wages kept back.
func _pay_bill(s: Dictionary) -> void:
	var paid := Ledger.pay(s.books, s.money, Ledger.back(s.books) + Business.owed(s.staff))
	if paid > 0:
		_earn(s, -paid, "bills")

## Grandma's share of the evening: `share` of what the day brought in is put by for her, and paid out of
## whatever is over a small cushion. With nothing left to buy, all of it is.
func _pay_grandma(s: Dictionary, share: float) -> void:
	var made: int = s.earned - s.get("earned_before", 0)
	s["earned_before"] = s.earned
	s["put_by"] = s.get("put_by", 0) + int(maxi(0, made) * share)
	var cushion: int = 500 * D + Ledger.back(s.books) + Business.owed(s.staff) + Ledger.total(s.books)
	var all: bool = WISHES.all(func(id): return s.when.has(id))
	var over: int = mini(Ledger.family(s.books), s.money - cushion)
	if not all:
		over = mini(over, s.put_by)
	over = over / D * D
	if over <= 0:
		return
	_earn(s, -Ledger.repay(s.books, over), "to Grandma")
	s.put_by = maxi(0, s.put_by - over)
	if Ledger.family(s.books) == 0:
		_note(s, "family paid")

# ================================================================ the office (mirrors manage/office.gd)

## {open: bool (not owned and not locked), price: int}
func _wish(s: Dictionary, id: String) -> Dictionary:
	var parts := id.split(":")
	var arg := parts[1]
	match parts[0]:
		"tool":
			var t: Dictionary = Business.TOOLS[arg]
			return {"open": not arg in s.tools and s.level >= t.level and (arg == "desk" or "desk" in s.tools), "price": t.price}
		"lesson":
			return {"open": not arg in s.learned and Business.cut_open(arg, s.tools, s.level), "price": Business.CUTS[arg].lesson}
		"expand":
			var e: Dictionary = Business.EXPANSIONS[int(arg) - 1]
			return {"open": int(arg) == s.expansion + 1 and s.level >= e.level, "price": e.price}
		"upgrade":
			for u in Days.UPGRADES:
				if u.id == arg:
					return {"open": not arg in s.upgrades, "price": u.price}
		"hire":
			var r: Dictionary = Business.ROLES[arg]
			var have: bool = s.staff.any(func(m): return m.role == arg)
			return {"open": not have and s.level >= r.level and (r.needs == "" or r.needs in s.tools), "price": r.hire}
		"train":
			for m in s.staff:
				if m.role == arg and m.skill < Business.MAX_SKILL:
					return {"open": true, "price": Business.train_cost(m.skill)}
	return {"open": false, "price": 0}

func _take(s: Dictionary, id: String, p: Dictionary) -> void:
	var price: int = _wish(s, id).price
	var arg := id.split(":")[1]
	_earn(s, -price, "bought")
	match id.split(":")[0]:
		"tool":
			s.tools.append(arg)
		"lesson":
			# A failed try is free to repeat, so it only costs time.
			for attempt in 8:
				if _score(p) >= Business.LESSON_PASS:
					s.learned.append(arg)
					_xp(s, Business.XP.lesson)
					break
		"expand":
			s.expansion = int(arg)
		"upgrade":
			s.upgrades.append(arg)
		"hire":
			s.staff.append(Business.new_member(arg, rng))
		"train":
			for m in s.staff:
				if m.role == arg:
					m.skill += 1
					m.xp = 0
	if not id.begins_with("train"):
		_note(s, id)

## office.restock_all; `upto` is how many places the player bothers to fill.
func _restock(s: Dictionary, upto: int) -> void:
	var batch: Array = []
	while s.stock.size() < upto:
		if batch.is_empty():
			batch = _batch(s)
		var piece: Dictionary = batch.pop_at(rng.randi() % batch.size())
		var cost := Business.wholesale(piece)
		if cost > s.money:
			return
		_earn(s, -cost, "restocking")
		s.stock.append(piece)

## Buys rough and cuts it, keeping `spare` in the till. desk._own_done
func _cut_own(s: Dictionary, p: Dictionary, spare: int) -> void:
	var cuts := _usable(s)
	if cuts.is_empty():
		return
	var cut: String = cuts.back()
	for i in int(p.own):
		var species: String = Gems.SPECIES_ORDER[rng.randi() % Gems.SPECIES_ORDER.size()]
		var price: int = Business.ROUGH[species].price
		if s.money < price + spare:
			return
		_earn(s, -price, "rough")
		var score := _score(p)
		var quality: Dictionary = Business.quality_for(score)
		var piece := Business.cut_piece(species, cut, score, "cut")
		if s.stock.size() < _capacity(s):
			s.stock.append(piece)
		else:
			_earn(s, Business.trade_price(piece), "trade sales")
		if quality.id != "chipped":
			_xp(s, Business.XP.cut)

func _office(s: Dictionary, who: String) -> void:
	var p: Dictionary = PLAYERS[who]
	var normal: bool = not Days.TUTORIAL.has(s.day)
	match String(p.get("like", who)):
		"careful":
			_cut_own(s, p, 100 * D)
			if normal:
				_restock(s, _capacity(s))
			_pay_bill(s)    # before any shopping
			var spare: int = 100 * D + Ledger.back(s.books) + Business.owed(s.staff) + Ledger.total(s.books) \
				+ Business.wages(s.staff) * 3 + Ledger.gran_due(s.books)
			var waiting := true
			while waiting:
				waiting = false
				var all_owned := true
				for id in WISHES:
					var w := _wish(s, id)
					if not w.open:
						continue
					all_owned = false
					if s.money >= w.price + (0 if w.price == 0 else spare):
						_take(s, id, p)
						waiting = true
					break    # save for this one
				if all_owned:
					for role in Business.ROLE_ORDER:
						var t := _wish(s, "train:" + role)
						if t.open and s.money >= t.price + 500 * D:
							_take(s, "train:" + role, p)
			if normal:
				_restock(s, _capacity(s))    # new places
				_pay_grandma(s, 0.3)
		"careless":
			if normal and rng.randf() < 0.5:
				_cut_own(s, p, 0)
			# Impulse shopping before the counters are thought of.
			if rng.randf() < 0.6:
				var can := WISHES.filter(func(id):
					var w := _wish(s, id)
					return w.open and w.price <= s.money)
				if not can.is_empty():
					_take(s, can[rng.randi() % can.size()], p)
			if normal and s.stock.size() <= _capacity(s) / 2:
				_restock(s, _capacity(s))
			if normal and rng.randf() < 0.3:
				_pay_bill(s)
				_pay_grandma(s, 0.25)
		"eager":    # the cheapest thing on sale, again and again; paid training only when nothing else is left
			while true:
				var best := ""
				var least := 1 << 30
				var left: Array = WISHES.filter(func(id): return not s.when.has(id))
				for id in left if not left.is_empty() else Business.ROLE_ORDER.map(func(r): return "train:" + r):
					var w := _wish(s, id)
					if w.open and w.price <= s.money and w.price < least:
						best = id
						least = w.price
				if best == "":
					break
				_take(s, best, p)
			if normal:
				_restock(s, _capacity(s))
				_cut_own(s, p, 100 * D)
				_pay_bill(s)
				_pay_grandma(s, 0.25)

## One whole career. Returns the shop, with `money_at` (the till each morning).
func _career(who: String, seed_value: int) -> Dictionary:
	rng.seed = seed_value
	var s := _new_shop()
	s["money_at"] = {}
	s["stars_at"] = {}
	while s.day <= LAST_DAY:
		_play_day(s, PLAYERS[who])
		if s.day == 6:
			s["after_lessons"] = s.money
		_office(s, who)    # the evening's office visit counts towards the next morning
		s.money_at[s.day] = s.money
		s.stars_at[s.day] = s.stars
		if WISHES.all(func(id): return s.when.has(id)):
			_note(s, "everything")
	return s

# ================================================================ reports

static func _median(values: Array) -> int:
	if values.is_empty():
		return -1
	values.sort()
	return values[values.size() / 2]

func _day_of(runs: Array, what: String) -> String:
	var days := runs.map(func(r): return r.when.get(what, 999))
	var mid := _median(days)
	var never := days.filter(func(d): return d == 999).size()
	if mid == 999:
		return "never"
	return "%d%s" % [mid, "" if never == 0 else " (%d%% never)" % roundi(100.0 * never / days.size())]

func _row(name: String, cells: Array) -> void:
	var line := "  " + name.rpad(24)
	for c in cells:
		line += str(c).lpad(18)
	print(line)

func _progress() -> void:
	var runs := {}
	var tallies := {}
	for who in ORDER:
		tally = {}
		runs[who] = range(SEEDS).map(func(i): return _career(who, 1000 + i))
		tallies[who] = tally
	print("\nDay it is bought or reached (median of %d; days 1-5 are lessons; 'never' = not by day %d)" % [SEEDS, LAST_DAY])
	_row("", ORDER)
	var marks := []
	for level in range(2, Business.LEVELS.size() + 1):
		marks.append("level:%d" % level)
	marks.append_array(WISHES)
	marks.append("everything")
	marks.append("family paid")
	for mark in marks:
		_row(mark, ORDER.map(func(who): return _day_of(runs[who], mark)))
	print("\nTill")
	_row("after the lessons", ORDER.map(func(who): return _usd(_median(runs[who].map(func(r): return r.after_lessons)))))
	for day in [10, 15, 20, 30, 45, 60, 70]:
		_row("morning of day %d" % day, ORDER.map(func(who): return _usd(_median(runs[who].map(func(r): return r.money_at[day])))))
	print("\nShop rating (stars)")
	for day in [10, 20, 30, 70]:
		_row("morning of day %d" % day, ORDER.map(func(who):
			return "%.2f" % (_median(runs[who].map(func(r): return r.stars_at[day])) / 20.0)))
	_row("haggles a day", ORDER.map(func(who): return "%.2f" % (float(tallies[who].get("haggles", 0)) / (SEEDS * LAST_DAY))))
	_row("of them ending in a deal", ORDER.map(func(who):
		return "%d%%" % roundi(100.0 * tallies[who].get("deals", 0) / maxf(1.0, tallies[who].get("haggles", 0)))))
	_row("stars a haggle", ORDER.map(func(who):
		return "%+.3f" % (tallies[who].get("haggle_stars", 0) / 20.0 / maxf(1.0, tallies[who].get("haggles", 0)))))
	_row("insults a day", ORDER.map(func(who): return "%.2f" % (float(tallies[who].get("insults", 0)) / (SEEDS * LAST_DAY))))
	_row("customers a day", ORDER.map(func(who): return "%.2f" % (float(tallies[who].get("customers", 0)) / (SEEDS * LAST_DAY))))
	_row("kept waiting a day", ORDER.map(func(who): return "%.2f" % (float(tallies[who].get("kept", 0)) / (SEEDS * LAST_DAY))))
	_row("walked out a day", ORDER.map(func(who): return "%.2f" % (float(tallies[who].get("gave_up", 0)) / (SEEDS * LAST_DAY))))
	_row("stars a visit", ORDER.map(func(who): return "%.2f" % (tallies[who].get("score", 0.0) / maxf(1.0, tallies[who].get("visits", 0)) / 20.0)))
	_row("bills left to the collectors", ORDER.map(func(who): return "%.1f" % (float(tallies[who].get("collections", 0)) / SEEDS)))
	_row("paydays the wages came up short", ORDER.map(func(who): return "%.1f" % (float(tallies[who].get("short paydays", 0)) / SEEDS)))
	_row("weeks Grandma came up short", ORDER.map(func(who): return "%d%%" % roundi(100.0 * tallies[who].get("gran short", 0)
		/ maxf(1.0, tallies[who].get("gran weeks", 0)))))
	_row("late fees, a career", ORDER.map(func(who): return "%.1f" % (float(tallies[who].get("late fees", 0)) / SEEDS)))
	print("a week's rent and power: new shop %s, everything in %s" % [_usd(Ledger.rent(1) + Ledger.power([], [])),
		_usd(Ledger.rent(3) + Ledger.power(Ledger.POWER_FOR.keys(), []))])
	_row("minutes a shift", ORDER.map(func(who): return "%.1f" % (tallies[who].get("seconds", 0.0) / (SEEDS * LAST_DAY) / 60.0)))
	print("\nStaff stars from tips: day reached (hired when the row 'hire:' says)")
	for role in Business.ROLE_ORDER:
		for skill in [2, 3, 4, 5]:
			_row("%s %d stars" % [role, skill], ORDER.map(func(who): return _day_of(runs[who], "%s:%d" % [role, skill])))
	print("\nWhere the money went, per day played (average)")
	var keys := []
	for who in ORDER:
		for k in tallies[who]:
			if not ["visits", "score", "kept", "seconds", "turned_away", "haggles", "deals", "haggle_stars", "insults", "customers", "gave_up", "jewelry made",
					"jewelry sold", "collections", "late fees", "short paydays", "gran short", "gran weeks"].has(k) and not keys.has(k):
				keys.append(k)
	for k in keys:
		_row(k, ORDER.map(func(who): return "%.1f" % (float(tallies[who].get(k, 0)) / D / (SEEDS * LAST_DAY))))
	var days := marks.map(func(m): return _median(runs.careful.map(func(r): return r.when.get(m, 999))))
	days = days.filter(func(d): return d >= 6 and d < 999)
	days.sort()
	var worst := 0
	var at := 6
	var before := 6
	for d in days:
		if d - before > worst:
			worst = d - before
			at = before
		before = d
	print("\nCareful player, the days (after the lessons) with something new: %s" % ", ".join(PackedStringArray(
		days.reduce(func(out, d): return out if out.has(str(d)) else out + [str(d)], []))))
	print("Careful player: longest wait for the next new thing is %d days (from day %d); last one on day %d."
		% [worst, at, before])

# ---------------------------------------------------------------- the rating

## The same player with the jeweler's bench and selling every stone loose.
func _bench_value() -> void:
	print("\nThe jeweler's bench: everything earned (less restocking, wages and rough), median of %d" % SEEDS)
	_row("day", ["careful: loose", "with bench", "eager: loose", "with bench", "careless: loose", "with bench"])
	var runs := []
	var made := []
	for who in ["careful", "eager", "careless"]:
		for with_it in [false, true]:
			bench = with_it
			tally = {}
			var all := []
			for i in SEEDS:
				rng.seed = 1000 + i
				var s := _new_shop()
				var at := {}
				while s.day <= LAST_DAY:
					_play_day(s, PLAYERS[who])
					_office(s, who)
					at[s.day] = s.earned
				all.append(at)
			runs.append(all)
			if with_it:
				made.append("%.2f a day, %.2f sold" % [float(tally.get("jewelry made", 0)) / (SEEDS * LAST_DAY),
					float(tally.get("jewelry sold", 0)) / (SEEDS * LAST_DAY)])
	bench = true
	for day in [7, 10, 15, 20, 30, 45, 70]:
		_row(str(day), runs.map(func(r): return _usd(_median(r.map(func(a): return a[day])))))
	_row("a day, days 10-70", runs.map(func(r): return _usd(_median(r.map(func(a): return (a[70] - a[10]) / 60)))))
	_row("pieces made", ["", made[0], "", made[1], "", made[2]])

## Always offering too little against judging each customer: the same player otherwise.
func _lowballing() -> void:
	print("\nLowballing: everything earned so far (less restocking, wages and rough), median of %d" % SEEDS)
	var runs := {}
	for who in ["careful", "lowball"]:
		runs[who] = []
		for i in SEEDS:
			rng.seed = 1000 + i
			var s := _new_shop()
			var at := {}
			var insults := []
			while s.day <= LAST_DAY:
				_play_day(s, PLAYERS[who])
				_office(s, who)
				at[s.day] = [s.earned, s.stars]
			runs[who].append(at)
	_row("morning of day", ["careful: earned", "stars", "lowball: earned", "stars"])
	for day in [7, 10, 15, 20, 30, 45, 70]:
		var cells := []
		for who in ["careful", "lowball"]:
			cells.append(_usd(_median(runs[who].map(func(a): return a[day][0]))))
			cells.append("%.2f" % (_median(runs[who].map(func(a): return a[day][1])) / 20.0))
		_row(str(day), cells)

## A grown-enough shop's day at a rating held there.
func _day_at(rating: float, p: Dictionary) -> Vector2:
	var money := 0.0
	var people := 0.0
	var days := 1500
	for i in days:
		var s := _job_shop(3)
		s.stars = rating
		while s.stock.size() < _capacity(s):
			var batch := _batch(s)
			s.stock.append(batch[s.stock.size() % batch.size()].duplicate())
		for job in Days.normal_jobs(rng, s.upgrades, s.money, s.expansion, [], rating):
			var before: int = s.money
			people += 1.0
			s.stars = rating
			if job.type == "buy":
				var had: Array = s.stock.slice(0, int(job.count))
				_buy_job(s, job, p)
				for piece in had:
					money -= Business.wholesale(piece)
			else:
				job["stone"] = Gems.make_stone(job["case"], rng, int(job.get("herrings", 0)), float(job.get("carats", 0.0)))
				_stone_job(s, job, _player_call(s, job.stone, p), p, {})
			money += s.money - before
	return Vector2(money / days, people / days)

func _rating_value() -> void:
	rng.seed = 21
	tally = {}
	print("\nWhat the rating is worth: a careful player's day, level 3 shop with the plants, no staff")
	_row("rating (stars)", ["customers", "profit a day"])
	for rating in [10.0, 25.0, 50.0, 75.0, 90.0, 100.0]:
		var got := _day_at(rating, PLAYERS.careful)
		_row("%.2f" % (rating / 20.0), ["%.2f" % got.y, _usd(got.x)])

## What one insult costs: how far it sets the rating back, and for how long, against the same days without.
func _recovery() -> void:
	print("\nAfter one insult that sends a seller off (day 20, careful player)")
	for start in [40.0, 60.0, 80.0]:
		var insulted := Rating.satisfaction(Rating.service(0.0, 0.0, Rating.HAGGLE * (Barter.STARS.insult + Barter.STARS.walk)))
		var cost: float = Rating.after(start, insulted) - start
		var days := []
		for i in 100:
			var ends := []    # the same days played with the insult and without it
			for hurt in [true, false]:
				rng.seed = 7000 + i
				var s := _job_shop(3)
				s.day = 20
				s.sour = Barter.TALK if hurt else 0
				s.stars = start + (cost if hurt else 0.0)
				var track := []
				for d in 15:
					_restock(s, _capacity(s))
					s.money = 3000 * D
					_play_day(s, PLAYERS.careful)
					track.append(s.stars)
				ends.append(track)
			var d := 0
			while d < 15 and ends[1][d] - ends[0][d] > 1.0:    # a twentieth of a star
				d += 1
			days.append(d)
		days.sort()
		print("  from %.2f stars: %+.2f, back within a twentieth after %d day(s) (slowest of nine in ten: %d)"
			% [start / 20.0, cost / 20.0, days[days.size() / 2] + 1, days[days.size() * 9 / 10] + 1])

# ---------------------------------------------------------------- hired help

## What a day's jobs of one kind come to when this hire does them, on a shop like this.
func _job_shop(level: int) -> Dictionary:
	var s := _new_shop()
	s.day = 20
	s.level = level
	s.money = 3000 * D
	s.tools = ["desk", "dops", "polisher"]
	s.upgrades = ["plants"] if level < 5 else ["plants", "goldsign", "awning", "sidecases"]
	s.expansion = 1 if level < 4 else (2 if level < 5 else 3)
	s.learned = ["cabochon", "step"] if level < 5 else Business.CUT_ORDER.duplicate()
	return s

func _per_day(level: int) -> Dictionary:
	var s := _job_shop(level)
	var n := {"buy": 0.0, "sell": 0.0, "appraise": 0.0, "cut": 0.0}
	for i in 4000:
		for job in Days.normal_jobs(rng, s.upgrades, 1000 * D, s.expansion, s.learned):
			n[job.type] += 1.0 / 4000.0
	return n

## Average money from one job of this type done by `member` (the till's change, not counting wages).
func _job_value(level: int, type: String, member: Dictionary, p: Dictionary) -> float:
	var total := 0.0
	var trials := 6000
	for i in trials:
		var s := _job_shop(level)
		var before: int = s.money
		match type:
			"buy":    # takings less what it costs to restock the piece
				var batch := _batch(s)
				var count := 1 + (1 if rng.randf() < 0.5 else 0)
				for k in count:
					var piece: Dictionary = batch.pop_at(rng.randi() % batch.size())
					total -= Business.wholesale(piece)
					s.stock.append(piece)
				_buy_job(s, {"count": count}, p, member)
			"cut":
				var cut: String = s.learned[rng.randi() % s.learned.size()]
				_order_job(s, cut, _score(p) if member.is_empty() else Business.cutter_score(member, rng), member)
			_:
				var id := Days.random_case(rng)
				var stone := Gems.make_stone(id, rng, rng.randi_range(0, 2), Days.carats_for(id, 3000 * D, rng))
				var kind: String = _player_call(s, stone, p) if member.is_empty() else Business.appraiser_call(member, stone, rng)
				_stone_job(s, {"type": type, "stone": stone}, kind, p, member)
		total += s.money - before
	return total / trials

func _staff_value() -> void:
	rng.seed = 5
	tally = {}
	print("\nHired help: what the jobs they take bring in per day, against the wage (and the careful player doing them)")
	_row("", ["skill 1", "skill 2", "skill 3", "skill 5", "careful player", "wage"])
	for role in Business.ROLE_ORDER:
		for level in [Business.ROLES[role].level, 5]:
			var n := _per_day(level)
			var types: Array = {"cashier": ["buy"], "appraiser": ["sell", "appraise"], "cutter": ["cut"]}[role]
			var cells := []
			for skill in [1, 2, 3, 5, 0]:
				var member := {} if skill == 0 else {"role": role, "name": "x", "skill": skill, "days": 0, "on": true}
				var day := 0.0
				for type in types:
					day += n[type] * _job_value(level, type, member, PLAYERS.careful)
				cells.append(_usd(day))
			cells.append(_usd(Business.ROLES[role].wage))
			_row("%s, level %d shop" % [role, level], cells)

# ---------------------------------------------------------------- cutting against selling

func _cutting_value() -> void:
	rng.seed = 9
	print("\nProfit on one piece: cut it yourself (sold over the counter) against a supplier's piece")
	var margin := 0.0
	var price := 0.0
	for i in 2000:
		var batch := Days.stock(rng, false, 20)
		var piece: Dictionary = batch[rng.randi() % batch.size()]
		margin += (piece.price - Business.wholesale(piece)) / 2000.0
		price += piece.price / 2000.0
	print("  supplier's piece: sells for about %s, profit %s" % [_usd(price), _usd(margin)])
	_row("cut (mean of 4 stones)", PERCENTS.map(func(n): return "%d%%" % n) + ["order fee (80%)"])
	for cut in Business.CUT_ORDER:
		var cells := []
		for percent in PERCENTS:
			var sum := 0.0
			for species in Gems.SPECIES_ORDER:
				sum += Business.cut_piece(species, cut, percent / 100.0, "x").price - Business.ROUGH[species].price
			cells.append(_usd(sum / 4.0))
		cells.append(_usd(Business.service_fee(cut, 0.8)))
		_row(cut, cells)
	print("\nWhat a stone cut by each player comes to on average (own rough over the counter; a customer's fee)")
	_row("cut", ["careful: own", "fee", "eager: own", "fee", "careless: own", "fee"])
	for cut in Business.CUT_ORDER:
		var cells := []
		for who in ["careful", "eager", "careless"]:
			var own := 0.0
			var fees := 0.0
			for i in 4000:
				var score := _score(PLAYERS[who])
				own += Business.cut_profit(Gems.SPECIES_ORDER[i % 4], cut, score) / 4000.0
				fees += Business.service_fee(cut, score) / 4000.0
			cells.append_array([_usd(own), _usd(fees)])
		_row(cut, cells)

# ---------------------------------------------------------------- money from nothing

func _loops() -> void:
	print("\nMoney from nothing")
	for percent in PERCENTS:
		var best := -100000 * D
		var where := ""
		var worst := 100000 * D
		for cut in Business.CUT_ORDER:
			for species in Gems.SPECIES_ORDER:
				var gain: int = Business.trade_price(Business.cut_piece(species, cut, percent / 100.0, "x")) - Business.ROUGH[species].price
				if gain > best:
					best = gain
					where = "%s %s" % [species, cut]
				worst = mini(worst, gain)
		print("  buy rough, cut it at %d%%, sell it straight to the trade: %s to %s a stone (best: %s)%s"
			% [percent, _usd(worst), _usd(best), where, "  <-- LOOP with no skill" if percent == 0 and best > 0 else ""])
	print("  buy a supplier's piece and sell it off again: $0 (office.sell_off_price gives back the wholesale)")
	rng.seed = 11
	var guess := {"right": 0.0, "slip": 0.0}
	var total := 0.0
	var trials := 8000
	for i in trials:
		var s := _job_shop(3)
		var id := Days.random_case(rng)
		var stone := Gems.make_stone(id, rng, 0, Days.carats_for(id, 3000 * D, rng))
		# Calls at random among the five answers that are not the right one plus, one time in six, the right one.
		var answers: Array = Gems.ANSWERS[stone.species]
		_stone_job(s, {"type": "sell", "stone": stone}, answers[rng.randi() % answers.size()], PLAYERS.careful, {})
		total += s.money - 3000 * D
	print("  buying every seller's stone on a random call, $3000 in the till: %s a stone on average"
		% _usd(total / trials))

# ---------------------------------------------------------------- stuck

func _stuck() -> void:
	print("\nFrom an empty till and empty counters (careless player, day 20)")
	for case in ["no staff", "all hired and kept on duty", "all hired, days off until the counters are full"]:
		var recovered := []
		for i in SEEDS:
			rng.seed = 3000 + i
			var s := _new_shop()
			s.day = 20
			s.level = 4
			s.xp = Business.LEVELS[3]
			s.money = 0
			if case != "no staff":
				s.tools = ["desk"]
				s.learned = ["cabochon"]
				for role in Business.ROLE_ORDER:
					s.staff.append(Business.new_member(role, rng))
			var days := 999
			for d in 60:
				for m in s.staff:
					m.on = case != "all hired, days off until the counters are full"
				_play_day(s, PLAYERS.careless)
				_restock(s, _capacity(s))
				if s.stock.size() >= _capacity(s):
					days = d + 1
					break
			recovered.append(days)
		recovered.sort()
		var failed := recovered.filter(func(d): return d == 999).size()
		print("  %s: counters full again after a median of %s days, slowest %s (%d of %d not in 60 days)"
			% [case, str(recovered[SEEDS / 2]), str(recovered.back()), failed, SEEDS])

## Cents as whole dollars, for the tables.
func _usd(cents: float) -> String:
	return Cents.words(Cents.whole(cents))
