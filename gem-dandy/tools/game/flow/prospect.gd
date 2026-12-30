extends RefCounted
## The prospector: when he comes round, the bag of rocks he sells, and what becomes of each rock. He waits at
## the cutting station like a customer, but he is not one: nobody rates the shop for him, and only the player
## buys from him. The screen for polishing is rocks/screen.gd; the numbers are data/rocks.gd.

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Rocks = preload("res://data/rocks.gd")
const Ui = preload("res://flow/ui.gd")
const Screens = preload("res://flow/screens.gd")

var flow: Node
var over := ""          # the mode the rocks were opened over ("job", "title", "intro", "summary"), "" while shut
var coming := false     # asked for from somewhere else: they open when the player gets to the wheel

func _init(owner_flow: Node) -> void:
	flow = owner_flow

func is_open() -> bool:
	return over != ""

## Is there anything to do: rocks still in the bag, or a tally not yet looked at.
func waiting() -> bool:
	return not Game.rocks.is_empty() or not Game.bag.is_empty()

# ---------------------------------------------------------------- the visit

## He needs a wheel to cut on, someone who knows a cut, pockets deep enough, and no bag still unopened.
func eligible() -> bool:
	return not flow.tutorial() and Game.day >= Rocks.FIRST_DAY and "desk" in Game.tools \
		and not flow.desk.usable().is_empty() and Game.rocks.is_empty() and Game.money >= Rocks.NEEDS

## Called as a day's customers are drawn up. The day he is due is only moved on once he has been dealt with,
## so a day played again from its morning brings him again.
func schedule(jobs: Array) -> void:
	if not eligible():
		return
	if Game.prospect_day == 0:
		Game.prospect_day = Game.day + 1
		return
	if Game.day >= Game.prospect_day:
		jobs.insert(flow.rng.randi_range(mini(1, jobs.size()), jobs.size()), {"type": "bag"})

func _been() -> void:
	Game.prospect_met = true
	Game.prospect_day = Game.day + flow.rng.randi_range(Rocks.GAP[0], Rocks.GAP[1])

## What he says at the wheel.
func greet() -> void:
	var price := Ui.money(Rocks.BAG_PRICE)
	var line := "Howdy! Bag of rocks, sight unseen, %s. Could be treasure, could be doorstops!" % price
	if not Game.prospect_met:
		line = "Howdy! %s gets you a bag of rocks. Polish 'em on your wheel and see what you got!" % price
	flow._talk(line, [
		{"text": "Buy the bag", "call": buy, "fill": Style.TEAL.lightened(0.45), "off": Game.money < Rocks.BAG_PRICE},
		{"text": "No, thank you", "call": decline, "fill": Style.PAPER}])

func _at_counter() -> bool:
	return flow.mode == "job" and flow.stage == "greet" and flow.job.get("type") == "bag"

func buy() -> void:
	if not _at_counter():
		return
	if not Game.spend(Rocks.BAG_PRICE):
		flow.toast("Not enough cash", Style.RED)
		return
	fill(Rocks.bag(flow.rng))
	_been()
	flow.day_log.append({"text": "You bought the prospector's bag of rocks for %s." % Ui.money(Rocks.BAG_PRICE), "good": 0})
	flow.stage = "done"
	Sfx.play("kaching")
	flow.main.shop.customer_emote(flow.customer_id, "happy")
	flow._talk("Pleasure doin' business. No refunds, and no cryin' on the rocks!", [
		{"text": "Open the bag", "call": _open_now, "fill": Style.TEAL.lightened(0.45)},
		{"text": "Later", "call": flow.carry_on}])

## A bag of these rocks, paid for.
func fill(found: Array) -> void:
	Game.rocks = []
	for rock in found:
		rock["id"] = Game.piece_id()
		Game.rocks.append(rock)
	Game.bag = {"paid": Rocks.BAG_PRICE, "worth": 0}

func _open_now() -> void:
	flow.carry_on()
	open()

func decline() -> void:
	if not _at_counter():
		return
	_been()
	flow.stage = "done"
	flow.main.shop.customer_emote(flow.customer_id, "wave")
	flow._talk("Suit yourself. Some braver soul'll want 'em.", [{"text": "Bye!", "call": flow.carry_on}])

## He gave up waiting: no harm to the shop's name.
func left() -> void:
	_been()

# ---------------------------------------------------------------- the rocks

func rock(id: String) -> Dictionary:
	for r in Game.rocks:
		if r.id == id:
			return r
	return {}

## In the middle of a day the rocks are opened at the wheel; otherwise over the card that is up.
func open() -> bool:
	coming = false
	if is_open():
		flow.main.rocks.refresh()
		return true
	if not waiting():
		return false
	if flow.mode == "job":
		if flow.queue.station != "cut":
			if not flow.go("cut"):
				return false
			if flow.travelling:
				coming = true
				return true
		elif flow.travelling:
			coming = true
			return true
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
	flow.main.rocks.open()
	return true

## Shuts the screen. `leave`: the player goes back to where they were (not when the day is being cleared away).
func close(leave := true) -> void:
	coming = false
	if not is_open():
		return
	var was := over
	over = ""
	flow.main.rocks.close()
	if not leave:
		return
	flow.sync_shop()
	if was != "job":
		flow.save()
	match was:
		"job":
			if flow.mode != "job":
				return
			flow.main.shop.set_view("cutting")
			flow._present()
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

## Polished clean: now it is known. A dud goes on the spoil heap.
func polished(id: String) -> void:
	var r := rock(id)
	if r.is_empty() or r.polished:
		return
	r.polished = true
	if r.tier == "dud":
		Game.rocks.erase(r)
	_keep()

## The cut a hired cutter would give it: the one worth the most of those the shop has learned.
func best_cut() -> String:
	var best := ""
	for cut in flow.desk.usable():
		if best == "" or float(Rocks.CUT_WORTH[cut]) > float(Rocks.CUT_WORTH[best]):
			best = cut
	return best

## Who could take a rock off your hands just now, or {}.
func cutter() -> Dictionary:
	if flow.tutorial() or (flow.mode == "job" and flow.breaks.away("cutter")):
		return {}
	return Business.on_duty(Game.staff, "cutter")

func hand_to_cutter(id: String) -> Dictionary:
	var member := cutter()
	var cut := best_cut()
	var r := rock(id)
	if member.is_empty() or cut == "" or r.is_empty() or not r.polished:
		return {}
	var out := cut_done(id, cut, Business.percent(Business.cutter_score(member, flow.rng)))
	if not out.is_empty():
		out["by"] = member.name
	return out

## A rock has been cut: into the safe it goes, a stone like any other. Returns {stone, worth, percent} or {}.
func cut_done(id: String, cut: String, percent: int) -> Dictionary:
	var r := rock(id)
	if r.is_empty() or not r.polished:
		return {}
	var tint: Color = Gems.SPECIES[r.species].color
	var stone := Rocks.stone(r, cut, percent, tint)
	Game.rocks.erase(r)
	var worth := int(stone.worth)
	if worth > 0:
		Game.safe.append(stone)
		Game.bag["worth"] = int(Game.bag.get("worth", 0)) + worth
	if Business.quality_for(percent / 100.0).id != "chipped":
		flow.gain_xp(Business.XP.cut)
	if flow.mode == "job":
		var one := "%s, a %d%% cut, worth %s" % [Gems.SPECIES[r.species].one, percent, Ui.money(worth)]
		flow.day_log.append({"text": "Out of the prospector's bag: %s." % one, "good": 1 if worth > 0 else -1})
		flow.sync_shop()
	_keep()
	return {"stone": stone, "worth": worth, "percent": percent}

## The tally has been read.
func done_tally() -> void:
	if Game.rocks.is_empty():
		Game.bag = {}
		_keep()

## Outside a day every change is kept at once. In one, nothing is saved until closing time.
func _keep() -> void:
	if flow.mode != "job":
		Game.save_game()
