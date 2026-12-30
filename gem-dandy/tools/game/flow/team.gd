extends RefCounted
## Hired help: a job whose role is on duty is done by them, while the player is anywhere but at that
## counter (usually at the manager's desk). At the counter the player has taken the place over.

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Rating = preload("res://data/rating.gd")
const Days = preload("res://flow/days.gd")
const Screens = preload("res://flow/screens.gd")
const Barter = preload("res://barter/rules.gd")
const Ui = preload("res://flow/ui.gd")
const Register = preload("res://flow/register.gd")

const PEER := {"kind": "peer"}    # the shopkeeper's own, at the loupe view

const LINGER := 3.2         # how long the outcome stays before that customer goes
const STATION := {"cashier": "register", "appraiser": "inspect", "cutter": "cut"}

var flow: Node
var member := {}            # who is on the job in hand

func _init(owner_flow: Node) -> void:
	flow = owner_flow

## Who takes this job, or {} when it is the player's: nobody hired for it, or the player stands there.
func worker(job: Dictionary) -> Dictionary:
	return {} if flow.queue.station == flow.Queue.station_of(job.type) else helper(job)

## Is somebody on duty at this counter today?
func staffed(station: String) -> bool:
	return not flow.tutorial() and STATION.values().has(station) \
		and not Business.on_duty(Game.staff, STATION.find_key(station)).is_empty()

## In their place, not still walking back to it.
func ready(who: Dictionary) -> bool:
	return flow.fast or flow.main.shop.staff_ready(who.role)

## Who is hired to do a job like this, wherever the player is, or {}. Lessons are always the player's own.
func helper(job: Dictionary) -> Dictionary:
	if flow.tutorial() or job.type == "bag":    # the prospector's gamble is the player's own
		return {}
	var role: String = {"buy": "cashier", "sell": "appraiser", "appraise": "appraiser", "cut": "cutter"}[job.type]
	if flow.breaks.away(role):    # their counter waits, or the player covers it (breaks.gd)
		return {}
	match job.type:
		"buy":
			return Business.on_duty(Game.staff, "cashier")
		"sell", "appraise":
			return Business.on_duty(Game.staff, "appraiser")
		"cut":
			if "desk" in Game.tools and Game.learned.has(job.cut):
				return Business.on_duty(Game.staff, "cutter")
	return {}

func title() -> String:
	return "%s, your %s" % [member.name, Business.ROLES[member.role].name.to_lower()]

## What this one is seen to be doing just now, for shop/acts.gd: {"plan", "at"} or {}. "you" is the
## shopkeeper, who holds the loupe while there is a stone under it.
func doing(role: String) -> Dictionary:
	if role == "you":
		var peering: bool = flow.mode == "job" and flow.queue.station == "inspect" \
			and (flow.stage == "loupe" or flow.stage == "verdict")
		return {"plan": PEER} if peering else {}
	for t in flow.queue.everyone():
		if t.stage == "staff" and t.work_all > 0.0 and not t.member.is_empty() and t.member.role == role and t.has("act"):
			return {"plan": t.act, "at": t.work_all - t.work}
	return {}

## The job as it will be acted out, fitted to how long this one takes over it.
func plan(who: Dictionary, job: Dictionary) -> Dictionary:
	var total := seconds(who, job)
	match who.role:
		"cashier":
			if job.items.is_empty():
				return {"kind": "browse", "total": total}
			var price := 0
			for it in job.items:
				price += int(it.price)
			var card: bool = job.get("method", "cash") == "card"
			var paid := [] if card else Register.money_for(price)
			var given := 0
			for piece in paid:
				given += piece
			var skill := int(who.skill)
			return {"kind": "sale", "total": total, "items": job.items.size(), "scan": Business.scan_seconds(skill),
				"pay": Business.pay_seconds(skill, job.get("method", "cash")), "card": card, "paid": paid,
				"change": [] if card else Register.split(given - price), "customer": flow.customer_id}
		"appraiser":
			return {"kind": "look", "total": total}
	return {"kind": "grind", "total": total, "color": Gems.SPECIES[job.species].color}

## Both work on flow.job, which may be a customer at the counter the player is not at.
func start(who: Dictionary) -> void:
	member = who
	flow.cur.member = who
	var job: Dictionary = flow.job
	var shop: Node = flow.main.shop
	shop.act_stop(member.role)
	flow.stage = "staff"
	job["by"] = member.role
	shop.staff_gesture(member.role, "work")
	var line := ""
	match member.role:
		"cashier":
			line = "I've got this one. Ringing it up!" if not job.items.is_empty() else "Let me have a look in the counters."
			for it in job.items:
				shop.take_item(it.id)
		"appraiser":
			line = "Let me get my loupe on that." if not job.has("call") else "I'll finish this one off."
			shop.put_stone(job.stone, "inspect")
		"cutter":
			line = "Lovely rough. To the wheel!"
			shop.set_desk_busy(true)
	flow._say(title(), line, [], member.role)
	shop.customer_talk(flow.customer_id, 1.4)
	Sfx.play("pop")
	if flow.fast or job.has("call"):    # nothing left to study: the call is made, only the deal is open
		finish()
	else:
		flow.cur["act"] = plan(member, job)
		flow.cur.work = seconds(member, job)
		flow.cur.work_all = flow.cur.work

## How long they take over this one: a good one is much quicker (data/business.gd).
func seconds(who: Dictionary, job: Dictionary) -> float:
	var skill := int(who.skill)
	match who.role:
		"cashier":
			if job.items.is_empty():
				return Business.scan_seconds(skill)
			return job.items.size() * Business.scan_seconds(skill) + Business.pay_seconds(skill, job.get("method", "cash"))
		"appraiser":
			return Business.inspect_seconds(skill)
	return Business.cut_seconds(skill)

## Tips are their own, and go to getting better (data/business.gd).
func earn(who: Dictionary, amount: int) -> void:
	if Business.learn(who, amount) > 0:
		var news := "%s is now a %d star %s!" % [who.name, int(who.skill), Business.ROLES[who.role].name.to_lower()]
		flow.day_news.append(news)
		flow.toast(news, Style.GOLD.darkened(0.3), 2.0)
		Sfx.play("sparkle")

## The player has walked away from a customer they had begun on: whoever is hired here picks them up from
## where they were left. A till half way through is shut and rung up again (no money has moved yet), a
## stone with no call on it is looked at afresh, and a call already made, with whatever it cost, stands.
func take_back(who: Dictionary) -> void:
	var job: Dictionary = flow.job
	match flow.stage:
		"register":
			flow.register.close()
			flow._tidy_counter("register")
			flow.main.shop.set_stock(flow.stock.duplicate())
		"haggle":
			job["haggle"] = flow.barter.haggle
			flow.barter.close()
	if job.type == "buy":
		job.remaining = []
		flow.highlighted = []
		flow.main.shop.highlight_items([])
	start(who)

## The player has come to the counter while its employee was at work on the customer in hand: it goes on
## from there as the player's own.
func give_way() -> void:
	if flow.stage != "staff":
		return
	var job: Dictionary = flow.job
	if not flow.cur.member.is_empty():
		flow.main.shop.act_stop(flow.cur.member.role)    # their hands are off it before anybody else's are on
	job.erase("by")
	flow.cur.member = {}
	match job.type:
		"buy":
			if job.items.is_empty():
				flow.stage = "greet"
				flow._say_greet()
			else:    # the pieces are out of their cases already
				job.remaining = []
				flow.highlighted = []
				flow.stage = "checkout"
				flow.cur["ring_in"] = flow.RING_BEAT
				flow._talk("Lovely. Ring me up!", [])
		"cut":
			flow.main.shop.set_desk_busy(false)
			flow.stage = "greet"
			flow._say_greet()
		_:
			flow.stage = "stone"
			flow._say_stone()

## The work is done: settle it, say what happened and write it in the day's log.
func finish() -> void:
	if flow.stage != "staff":
		return
	flow.stage = "staff_done"
	member = flow.cur.member
	var shop: Node = flow.main.shop
	var job: Dictionary = flow.job
	shop.act_stop(member.role)
	var out: Dictionary
	var before := Game.reputation
	var skill := int(member.skill)    # as they served them: the tip may teach them something
	match member.role:
		"cashier":
			out = _serve()
		"appraiser":
			out = _read_stone()
		_:
			shop.set_desk_busy(false)
			out = _cut()
	# Their tip is their own: it never goes near the register.
	var total := 0
	for it in job.get("items", []):
		total += int(it.price)
	var tip := Business.tip(member.role, total, flow.cur.get("score", 0.0))
	if tip > 0:
		out.line += " They tipped me %s!" % Ui.money(tip)
		earn(member, tip)
	flow.day_log.append({"text": out.log, "good": out.good})
	job.happy = out.happy
	var words: String = out.line
	var note := ""
	if out.money != 0:
		note = flow.signed(out.money)
	var moved: float = Game.reputation - before
	if absf(moved) >= 0.2:    # a hundredth of a star, the least that is written
		note += ("   " if note != "" else "") + Screens.star_change(moved)
	if note != "":
		# Once, and for as long as their line is up.
		var spent: bool = out.get("spent", false) and out.good >= 0
		flow.toast(note, Style.PLUM if spent else (Style.RED if out.money < 0 or out.good < 0 else Style.GREEN), LINGER - 0.5)
	shop.staff_gesture(member.role, "cheer" if out.good > 0 else ("shrug" if out.good < 0 else "nod"))
	shop.customer_emote(flow.customer_id, "happy" if out.happy else "angry")
	Sfx.play("kaching" if member.role == "cashier" and out.good > 0 else "stamp")
	if out.good < 0:
		Sfx.play("bad")
	flow.cur.linger = LINGER
	flow._say(title(), words, [{"text": "Next!", "call": flow.carry_on}], member.role)

func _serve() -> Dictionary:
	var job: Dictionary = flow.job
	if job.items.is_empty():
		flow.review(Rating.NOTHING_TO_SELL, member)
		return {"line": "Sorry, we're clean out! The office can restock us.", "money": 0,
			"good": -1, "happy": false, "log": "%s: the counters were empty." % job.person.name}
	var total := 0
	for it in job.items:
		total += int(it.price)
	var take: int = total + flow.tip_on(total)
	flow.review(0.0, member)
	if job.get("method", "cash") == "card":
		Sfx.play("scan")    # the card reader's beep
	elif flow.fast:    # otherwise the money has been seen going over the counter
		flow.main.shop.spawn_money(total, false, flow.customer_id)
	flow.sold(job.items, take)
	var names: String = " and the ".join(PackedStringArray(job.items.map(func(it): return Business.spoken(it))))
	var line := "Sold the %s!" % names
	var log := "%s sold %s the %s. %s" % [member.name, job.person.name, names, flow.signed(take)]
	return {"line": line, "money": take, "good": 1, "happy": true, "log": log}

func _read_stone() -> Dictionary:
	var job: Dictionary = flow.job
	var stone: Dictionary = job.stone
	var made: bool = job.has("call")    # the player's, before they walked away: it stands
	var kind: String = job.call if made else Business.appraiser_call(member, stone, flow.rng)
	if not made:
		job["points"] = flow.grade(kind)
	var right: bool = job.right
	var called := Gems.kind_name(kind)
	var line := ("We'll go with your call: %s." if made else "I'd call it: %s.") % called
	if kind == "lab":
		line = ("The laboratory says: %s." if made else "I sent it to the laboratory: %s.") % Gems.kind_name(stone.truth)
	var verdict := "right"
	if not right and kind != "lab":
		verdict = "wrong, it was %s" % Gems.kind_name(stone.truth)
		if stone.answer == "lab":
			verdict = "wrong, only a laboratory could tell: it was %s" % Gems.kind_name(stone.truth)
		line += " Oh no, it was really: %s." % Gems.kind_name(stone.truth)
	elif not right:
		verdict = "the laboratory was not needed"
	var log := "%s called %s's stone %s: %s." % [member.name, job.person.name, called, verdict]
	if kind == "lab":    # not a name for a stone, so it reads differently
		log = "%s sent %s's stone to the laboratory%s." % [member.name, job.person.name, "" if right else ", though it was not needed"]
	if made:
		log = "%s finished %s's stone on your call, %s: %s." % [member.name, job.person.name, called, verdict]
	var haggle := {}
	if job.has("haggle"):    # one the player had begun: seen through
		haggle = _finish_haggle(job.haggle)
	elif job.type == "sell" and not made:    # an appraiser never makes an offer to someone who came for an appraisal
		if kind == "lab":
			Game.add_money(-Days.LAB_FEE)
			line += " The fee was %s." % Ui.money(Days.LAB_FEE)
		haggle = _haggle(stone)
	var out: Dictionary = flow.settle_stone(haggle)    # counts the call: stars and experience
	var money: int = out.money
	var happy: bool = (right or kind == "lab") and not job.get("upset", false)
	if job.type == "sell":
		if haggle.is_empty():
			var short: bool = flow.resale() >= Barter.LEAST_RESALE
			line += " Cash is short, so I said no." if short else " Not worth buying."
			log += " Not bought."
		elif haggle.paid > 0:
			line += " Bought for %s. It's in the safe." % Ui.money(haggle.paid)
			log += " Bought for %s, in the safe." % Ui.money(haggle.paid)
		else:
			line += {"insulted": " They stormed off.", "patience": " We couldn't agree a price.",
				"second_thoughts": " They kept it.", "declined": " They wanted too much."}[haggle.reason]
			log += " The seller walked." if haggle.reason == "insulted" else " Not bought."
	var spent: bool = haggle.get("paid", 0) > 0    # money out for a stone is not money lost
	var other: int = money + haggle.paid if spent else money
	if other != 0:
		log += " %s" % flow.signed(other)
	if job.type == "sell" and right and kind == "lab" and money < 0 and not spent:
		line += " Money well spent: no bench could settle that one."
	var good := 1
	if not right:
		good = 0 if kind == "lab" else -1
	return {"line": line, "money": money, "good": good, "happy": happy, "log": log, "spent": spent}

## The appraiser's own go at the price, or {} when there is nothing to haggle over.
func _haggle(stone: Dictionary) -> Dictionary:
	var resale: int = flow.resale()
	if not Barter.can_open(resale, Game.money):
		return {}
	var job: Dictionary = flow.job
	var h := Barter.new(resale, Gems.value(stone.truth, stone.carats), Barter.temper_of(job.person.name), flow.rng,
		{"till": Game.money, "shop_stars": Game.stars(), "grudge": Barter.talk(Game.sour), "gentle": flow.tutorial()})
	Barter.staff_haggle(h, int(member.skill), flow.rng)
	if h.insults > 0:
		job["rude"] = true
	return {"paid": h.paid, "stars": h.stars, "reason": "" if h.paid > 0 else h.result.reason}

func _finish_haggle(h: RefCounted) -> Dictionary:
	Barter.staff_finish(h, int(member.skill), flow.rng)
	if h.paid > Game.money:    # the takings were spent in the office meanwhile
		return {"paid": 0, "stars": 0, "reason": "declined"}
	return {"paid": h.paid, "stars": h.stars, "reason": "" if h.paid > 0 else h.result.reason}

func _cut() -> Dictionary:
	var job: Dictionary = flow.job
	var score := Business.cutter_score(member, flow.rng)
	var got: Dictionary = flow.desk.settle(job.cut, score, member)
	var quality: Dictionary = got.quality
	var one: String = Gems.SPECIES[job.species].one
	Game.order_taught = true
	var percent := Business.percent(score)
	var line := "One %s %s %s, a %d%% cut. That's %s!" % [quality.name.to_lower(), one, Business.CUTS[job.cut].name.to_lower(),
		percent, Ui.money(got.fee)]
	flow.main.shop.put_item(Business.cut_piece(job.species, job.cut, score, "order"), "inspect")
	if not got.happy:
		line = "Oh no, I chipped it. A %d%% cut: only %s." % [percent, Ui.money(got.fee)]
	return {"line": line, "money": got.fee, "good": 1 if got.happy else -1, "happy": got.happy,
		"log": "%s cut %s's %s: %s, %d%%. %s" % [member.name, job.person.name, one, quality.name.to_lower(), percent, flow.signed(got.fee)]}
