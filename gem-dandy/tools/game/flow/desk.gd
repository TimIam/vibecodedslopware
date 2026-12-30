extends RefCounted
## The cutting desk's uses: lessons on glass, the shop's own rough, customers' orders and taking a chip off a
## stone from the safe.
## The desk itself is cut/cutting.gd; this opens it, and settles up when it says it is done.

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")
const Business = preload("res://data/business.gd")
const Days = preload("res://flow/days.gd")
const People = preload("res://flow/people.gd")
const Ui = preload("res://flow/ui.gd")
const Screens = preload("res://flow/screens.gd")
const Rating = preload("res://data/rating.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Rocks = preload("res://data/rocks.gd")

var flow: Node
var task := {}            # what the open desk is for: {why: "lesson"|"own"|"order", cut, species, index}
var choosing := -1        # which of the shop's rough stones is waiting for a cut to be picked

func _init(owner_flow: Node) -> void:
	flow = owner_flow

## The learned cuts the desk can do, easiest first.
func usable() -> Array:
	return Business.CUT_ORDER.filter(func(c): return Game.learned.has(c) and Business.cut_open(c, Game.tools, Game.level))

static func a_cut(cut: String) -> String:
	var name: String = Business.CUTS[cut].name.to_lower()
	return ("an " if name.begins_with("o") else "a ") + name

func reset() -> void:
	task = {}
	choosing = -1

func _open(order: Dictionary) -> void:
	var main: Node = flow.main
	if main.handbook.is_open():
		main.handbook.close()
	order["tools"] = Game.tools.duplicate()
	main.shop.set_view("cutting")
	main.shop.set_desk_busy(true)
	Sfx.play("click")
	main.cutting.open(order)

# ---------------------------------------------------------------- lessons

## The office asks for a lesson. The fee is paid as it starts, once.
func lesson(cut: String) -> bool:
	if flow.mode == "job" or not task.is_empty() or not Business.CUTS.has(cut) or Game.learned.has(cut) \
			or not Business.cut_open(cut, Game.tools, Game.level):
		return false
	var fee: int = Business.CUTS[cut].lesson
	if not Game.paid_lessons.has(cut):    # paid once: a failed lesson is tried again free
		if not Game.spend(fee):
			flow.toast("Not enough cash", Style.RED)
			return false
		Game.paid_lessons.append(cut)
		Game.save_game()
	flow.to_desk()
	task = {"why": "lesson", "cut": cut, "species": "diamond"}
	_open({"species": "diamond", "cut": cut, "practice": true, "title": "Lesson: %s" % Business.CUTS[cut].name})
	return true

func _lesson_done(t: Dictionary, score: float) -> void:
	var passed := score >= Business.LESSON_PASS
	if passed:
		Game.learned.append(t.cut)
		Game.paid_lessons.erase(t.cut)
		Game.save_game()
		Sfx.play("sparkle")
		flow.main.shop.cashier_gesture("cheer")
		flow.gain_xp(Business.XP.lesson)
	else:
		Sfx.play("bad")
		flow.main.shop.cashier_gesture("shrug")
	flow.main.shop.set_view("counter")
	Screens.lesson_result(flow.desk_card, flow, t.cut, score, passed)
	flow.desk_card.visible = true

# ---------------------------------------------------------------- the shop's own rough

## The office asks to cut Game.rough[index], with the cut picked there (its chosen_cut). If it has not
## said which and there is more than one, ask.
func own(index: int) -> bool:
	if flow.mode == "job" or not task.is_empty() or index < 0 or index >= Game.rough.size():
		return false
	var cuts := usable()
	if cuts.is_empty():
		flow.toast("Learn a cut first", Style.RED)
		return false
	var picked = flow.main.office.get("chosen_cut")
	if picked is String and cuts.has(picked):
		return cut_own(index, picked)
	if cuts.size() == 1:
		return cut_own(index, cuts[0])
	flow.to_desk()
	choosing = index
	Screens.choose_cut(flow.desk_card, flow, Game.rough[index], cuts)
	flow.desk_card.visible = true
	return true

func cut_own(index: int, cut: String) -> bool:
	if flow.mode == "job" or not task.is_empty() or index < 0 or index >= Game.rough.size() or not usable().has(cut):
		return false
	var species: String = Game.rough[index]
	flow.to_desk()
	task = {"why": "own", "cut": cut, "species": species, "index": index}
	_open({"species": species, "cut": cut, "practice": false, "title": "Your %s" % Gems.SPECIES[species].one,
		"pay": "own", "full": Game.stock.size() >= flow.capacity()})
	return true

func _own_done(t: Dictionary, score: float) -> void:
	var quality: Dictionary = Business.quality_for(score)
	var at: int = t.index
	if at >= Game.rough.size() or Game.rough[at] != t.species:
		at = Game.rough.find(t.species)
	if at >= 0:
		Game.rough.remove_at(at)
	var piece := Business.cut_piece(t.species, t.cut, score, Game.piece_id())
	var percent := Business.percent(score)
	var profit := Business.cut_profit(t.species, t.cut, score)
	var words := ""
	if Game.stock.size() < flow.capacity():
		Game.stock.append(piece)
		words = "%d%% cut: %s of the full %s profit. Your %s is in the counters, priced %s." % [percent, Ui.money(profit),
			Ui.money(Business.perfect_profit(t.species, t.cut)), Business.spoken(piece), Ui.money(piece.price)]
	else:
		var got := Business.trade_price(piece)
		Game.add_money(got)
		words = "The counters are full, so it was a trade sale. %d%% cut: %s of the full %s trade profit. They paid %s for your %s, the rough's cost included." % [
			percent, Ui.money(got - int(Business.ROUGH[t.species].price)),
			Ui.money(Business.trade_profit(t.species, t.cut)), Ui.money(got), Business.spoken(piece)]
	if quality.id != "chipped":
		flow.gain_xp(Business.XP.cut)
	Game.save_game()
	Sfx.play("sparkle" if quality.id == "superb" else ("kaching" if quality.id != "chipped" else "bad"))
	flow.back_to_office("desk")
	var head: String = {"chipped": "Chipped it", "fair": "A fair stone", "fine": "A fine stone!",
		"superb": "Superb!"}[quality.id]
	flow.news.tell(head, words)

# ---------------------------------------------------------------- a stone from the safe

## The jeweler's bench asks for a chipped stone to be recut. The score is how far the chip comes off.
func recut(id: String) -> bool:
	var stone: Dictionary = flow.jeweler.stone(id)
	var cuts := usable()
	if stone.is_empty() or cuts.is_empty() or not task.is_empty():
		return false
	task = {"why": "recut", "id": id, "cut": cuts[0], "species": stone.species}
	flow.main.bench.visible = false
	_open({"species": stone.species, "cut": cuts[0], "practice": false,
		"title": "Recut your %s" % Jewelry.short_name(stone.truth), "pay": "recut"})
	return true

func _recut_done(t: Dictionary, score: float) -> void:
	var stone: Dictionary = flow.jeweler.stone(t.id)
	if not stone.is_empty():
		stone.recut = Business.percent(score)
		if flow.mode != "job":
			Game.save_game()
	_back_to_bench(t)

func _back_to_bench(t: Dictionary) -> void:
	flow.main.shop.set_view("bench" if flow.mode == "job" else flow.home_view())
	flow.main.bench.visible = true
	flow.main.bench.work(t.id)

# ---------------------------------------------------------------- a rock from the prospector's bag

## A polished rock goes to the wheel. The score is the percentage it is worth.
func rock(id: String, cut: String) -> bool:
	var found: Dictionary = flow.prospect.rock(id)
	if found.is_empty() or not found.polished or not usable().has(cut) or not task.is_empty():
		return false
	task = {"why": "rock", "id": id, "cut": cut, "species": found.species}
	flow.main.rocks.visible = false
	_open({"species": found.species, "cut": cut, "practice": false,
		"title": "The prospector's %s" % Gems.SPECIES[found.species].one, "pay": "rock", "top": Rocks.full_worth(found.tier, cut)})
	return true

func _rock_done(t: Dictionary, score: float) -> void:
	flow.main.shop.set_view("cutting" if flow.mode == "job" else flow.home_view())
	var got: Dictionary = flow.prospect.cut_done(t.id, t.cut, Business.percent(score))
	if got.is_empty():
		flow.main.rocks.back_from_wheel()
	else:
		flow.main.rocks.came_out(got)

# ---------------------------------------------------------------- customers' orders

func accept_order() -> void:
	if flow.mode != "job" or flow.stage != "greet" or flow.job.type != "cut":
		return
	var job: Dictionary = flow.job
	flow.stage = "cutting"
	flow.dialog.visible = false
	task = {"why": "order", "cut": job.cut, "species": job.species}
	_open({"species": job.species, "cut": job.cut, "practice": false,
		"title": "%s's %s" % [job.person.name, Gems.SPECIES[job.species].one], "pay": "order"})

func decline_order() -> void:
	if flow.mode != "job" or flow.stage != "greet" or flow.job.type != "cut":
		return
	Game.order_taught = true
	flow.job["teach"] = false
	flow.stage = "done"
	flow.review(Rating.TURNED_DOWN)
	flow.day_log.append({"text": "You turned down %s's cutting order." % flow.job.person.name, "good": 0})
	flow.main.shop.customer_emote(flow.customer_id, "wave")
	flow._talk("No worries. Another time, then!", [{"text": "Bye!", "call": flow.carry_on}])

## A customer's stone cut with this score: the fee, their review and the experience, the same for player
## and cutter. `member` is your cutter, {} for you.
func settle(cut: String, score: float, member := {}) -> Dictionary:
	var quality: Dictionary = Business.quality_for(score)
	var fee := Business.service_fee(cut, score)
	Game.add_money(fee)
	var moved: float = flow.review(Rating.CUT[quality.id], member)
	if quality.id != "chipped":
		flow.gain_xp(Business.XP.cut)
	if member.is_empty():
		flow.coach("cutter")
	return {"quality": quality, "fee": fee, "score": flow.cur.score, "moved": moved, "happy": quality.id != "chipped"}

func _order_done(t: Dictionary, score: float) -> void:
	var job: Dictionary = flow.job
	var got := settle(t.cut, score)
	var quality: Dictionary = got.quality
	var one: String = Gems.SPECIES[t.species].one
	Game.order_taught = true
	job.happy = got.happy
	var lines := []
	var head := ""
	var color: Color = Style.GREEN
	match quality.id:
		"superb":
			head = "Superb work!"
		"fine":
			head = "Fine work!"
		"fair":
			head = "A fair cut"
			color = Style.PLUM
		_:
			head = "Chipped!"
			color = Style.RED
	lines.append({"text": "%s %s, %s." % [quality.name, one, Business.CUTS[t.cut].name.to_lower()], "color": Style.INK})
	lines.append({"text": "%d%% cut: %d%% of the %s fee = %s" % [Business.percent(score), Business.percent(score),
		Ui.money(Business.perfect_fee(t.cut)), flow.signed(got.fee)], "color": Style.GREEN if got.happy else Style.RED})
	flow.day_log.append({"text": "You cut %s's %s: %s. %s" % [job.person.name, one,
		"%s, %d%%" % [quality.name.to_lower(), Business.percent(score)], flow.signed(got.fee)], "good": 1 if got.happy else -1})
	flow._view()
	flow.main.shop.put_item(Business.cut_piece(t.species, t.cut, score, "order"), "inspect")
	flow.result = {"head": head, "color": color, "lines": lines, "score": got.score, "moved": got.moved, "who": job.person.name,
		"picture": flow.main.cutting.keepsake,
		"say": People.pick(People.CUT_SAYS[quality.id], flow.rng)}
	flow.stage = "result"
	flow.main.shop.customer_emote(flow.customer_id, "happy" if got.happy else "angry")
	flow.main.shop.cashier_gesture("cheer" if got.happy else "shrug")
	Sfx.play("sparkle" if quality.id == "superb" else ("good" if got.happy else "bad"))
	Screens.result(flow.result_card, flow)
	flow.result_card.visible = true

# ---------------------------------------------------------------- what the desk says back

func on_finished(outcome: Dictionary) -> void:
	if task.is_empty():
		return
	var t := task
	task = {}
	flow.main.cutting.close()
	flow.main.shop.set_desk_busy(false)
	var score: float = outcome.score
	# The desk's word on a chip beats the average: walking off a half-cut stone ruins it.
	if outcome.get("quality", "") == "chipped" and Business.quality_for(score).id != "chipped":
		score = 0.0
	match t.why:
		"lesson":
			_lesson_done(t, score)
		"own":
			_own_done(t, score)
		"order":
			_order_done(t, score)
		"recut":
			_recut_done(t, score)
		"rock":
			_rock_done(t, score)

## Walking away: a paid lesson can be taken again, a rough stone stays rough, an order waits.
func on_cancelled() -> void:
	if task.is_empty():
		return
	var t := task
	task = {}
	flow.main.shop.set_desk_busy(false)
	if t.why == "recut":
		_back_to_bench(t)
	elif t.why == "rock":    # it stays rough
		flow.main.shop.set_view("cutting" if flow.mode == "job" else flow.home_view())
		flow.main.rocks.back_from_wheel()
	elif t.why == "order":
		flow.stage = "greet"
		flow._view()
		flow._say_greet()
	else:
		flow.back_to_office("desk")

## The developer commands' and tests' way past a card of the desk's.
func skip_card() -> void:
	if choosing >= 0:
		var cuts := usable()
		if not cuts.is_empty() and cut_own(choosing, cuts[0]):
			return
	flow.back_to_office("desk")
