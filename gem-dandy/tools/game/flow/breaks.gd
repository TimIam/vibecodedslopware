extends RefCounted
## The hired help's breaks, and the shop's clock they are taken by. The clock runs from nine to five as
## the day's customers come through. Each of the staff has one break in the morning and one in the
## afternoon, at times that differ from day to day, and never two of them at once. Whoever is due
## finishes the customer they are with, says so, and sits down to a coffee; their counter waits, or the
## player covers it.

const Business = preload("res://data/business.gd")

const OPEN := 9 * 60
const CLOSE := 17 * 60
const LENGTH := 15            # a break, in minutes on the shop's clock
const SECONDS := 7.0          # and in the chair, as the player sees it
const CHASE := 8.0            # the most minutes the clock gains in a second, catching up with the day
const MORNING := 9 * 60 + 30
const AFTERNOON := 13 * 60
const APART := 50             # from one person's time to the next one's
const WOBBLE := 40            # and how far each may drift from day to day
const GAP := 120               # the least between one person's two, when the first ran late
const WALK_LIMIT := 8.0       # a walk that never ends is given up on

var flow: Node
var minutes := float(OPEN)
var plan := {}                # role -> the times still owed today, soonest first
var who := ""                 # the role on break, or ""
var phase := ""               # "going", "resting" or "returning"
var left := 0.0               # seconds still to sit
var taken := []               # [role, minute] so far today
var _walking := 0.0
var _rng := RandomNumberGenerator.new()    # its own, so that the day's customers are the same either way

func _init(owner_flow: Node) -> void:
	flow = owner_flow
	_rng.randomize()

## A new day, or the end of one: everybody is back and nothing is owed.
func reset() -> void:
	if who != "":
		flow.main.shop.staff_break(who, false)
	minutes = OPEN
	plan = {}
	who = ""
	phase = ""
	left = 0.0
	taken = []

## Whether there is a day with staff in it for the clock to run over.
func active() -> bool:
	return flow.mode == "job" and not flow.tutorial() and not flow.jobs.is_empty() \
		and Game.staff.any(func(m): return m.get("on", true))

## Is this one away from their work?
func away(role: String) -> bool:
	return who == role

func name_of(role: String) -> String:
	return str(Business.on_duty(Game.staff, role).get("name", ""))

## The time on the shop's clock, as it is read out: "10:35".
func text() -> String:
	var now := int(minutes)
	return "%d:%02d" % [(now / 60 + 11) % 12 + 1, now % 60]

## For the developer commands: this one's break is due now.
func force(role: String) -> void:
	_schedule()
	if plan.has(role):
		plan[role].push_front(int(minutes))

## Called while the shop is open and nothing has the player's eyes (queue.gd).
func process(delta: float) -> void:
	if not active():
		return
	_tick(delta)
	_schedule()
	if who != "" and name_of(who) == "":    # sent home, or let go
		flow.main.shop.staff_break(who, false)
		who = ""
		phase = ""
	var shop: Node = flow.main.shop
	match phase:
		"":
			var role := _due()
			if role != "":
				_begin(role)
		"going":
			_walking += delta
			if shop.staff_seated(who) or _walking > WALK_LIMIT:
				phase = "resting"
				left = SECONDS
		"resting":
			left -= delta
			if left <= 0.0:
				_end()
		"returning":
			_walking += delta
			if shop.staff_settled(who) or _walking > WALK_LIMIT:
				who = ""
				phase = ""

## The clock catches up with the day: it reads later the more of today's customers have come. During a
## break it keeps the break's own pace, so that fifteen minutes on it are the break.
func _tick(delta: float) -> void:
	if phase == "resting":
		minutes += delta * LENGTH / SECONDS
	else:
		var due: float = OPEN + (CLOSE - OPEN) * float(flow.job_index + 1) / (flow.jobs.size() + 0.5)
		minutes += delta * clampf((due - minutes) * 0.5, 0.5, CHASE)
	minutes = minf(minutes, CLOSE)

## Two breaks for everyone on duty who has none planned yet (the morning's staff, or somebody hired since).
func _schedule() -> void:
	var fresh: Array = Game.staff.filter(func(m): return m.get("on", true) and not plan.has(m.role)) \
		.map(func(m): return m.role)
	while not fresh.is_empty():
		var role: String = fresh.pop_at(_rng.randi() % fresh.size())    # who goes first changes daily
		var turn := plan.size()
		var times := []
		for base in [MORNING, AFTERNOON]:
			var at: int = base + turn * APART + 5 * _rng.randi_range(0, WOBBLE / 5)
			if at > minutes + 20:
				times.append(at)
		plan[role] = times

## Whose break starts now: the longest owed, of those not in the middle of a customer.
func _due() -> String:
	var best := ""
	for role in plan:
		if plan[role].is_empty() or plan[role][0] > minutes or name_of(role) == "" or _busy(role):
			continue
		if best == "" or plan[role][0] < plan[best][0]:
			best = role
	return best

func _busy(role: String) -> bool:
	var t: Dictionary = flow.queue.head(flow.team.STATION[role])
	return t.get("stage", "") in ["staff", "staff_done"] and t.get("member", {}).get("role", "") == role

func _begin(role: String) -> void:
	who = role
	phase = "going"
	left = SECONDS
	_walking = 0.0
	plan[role].pop_front()
	taken.append([role, int(minutes)])
	flow.main.shop.staff_break(role, true)
	_announce("Time for my fifteen. Coffee calls!", "%s is on break." % name_of(role))

func _end() -> void:
	if not plan.get(who, []).is_empty():
		plan[who][0] = maxi(plan[who][0], int(minutes) + GAP)
	phase = "returning"
	left = 0.0
	_walking = 0.0
	flow.main.shop.staff_break(who, false)
	_announce("Back! That hit the spot.", "%s is back from break." % name_of(who))

## Said in a bubble at the desk; from a counter the break spot is out of the picture, so a note instead.
func _announce(line: String, note: String) -> void:
	if flow.queue.station == "desk":
		flow._overhear("%s, your %s" % [name_of(who), Business.ROLES[who].name.to_lower()], line, who)
	else:
		flow.toast(note, Color("#7b4fa3"), 1.6)
