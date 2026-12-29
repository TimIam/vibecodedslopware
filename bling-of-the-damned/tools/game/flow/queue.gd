extends RefCounted
## The customers in the shop: the line at the till, those at the inspection counter and at the cutting
## station, who walks in when, and who gives up waiting. Each customer is a "ticket" (see ticket()). The one at the head of the
## player's counter is flow.cur, which flow.job, flow.stage and the rest read; flow.with_ticket() puts
## another in that place while something happens to them. Timing numbers are in days.gd.

const Days = preload("res://flow/days.gd")
const People = preload("res://flow/people.gd")

const PLACE := {"register": "line", "inspect": "inspect", "cut": "cut"}    # the shop's name for each line
const ROOM := {"register": 5, "inspect": 3, "cut": 2}        # who fits: the one served and those behind
const LATE := 12.0        # seconds before a customer the shop never reports is greeted anyway
const GOODBYE := 1.6      # how long someone you have finished with lingers at a counter handed back to staff
const CLOSING := 1.3      # after the last one leaves, before the till is counted

var flow: Node
var lines := {"register": [], "inspect": [], "cut": []}
var station := "register"      # where the player is: one of those, or "desk", which has no line
var next_in := 0.0             # seconds until the next of today's customers may walk in
var closing := -1.0
var gave_up := 0

func _init(owner_flow: Node) -> void:
	flow = owner_flow

static func station_of(type: String) -> String:
	return "register" if type == "buy" else ("cut" if type == "cut" else "inspect")

## One customer. An empty job makes the blank one an unattended counter shows.
static func ticket(job: Dictionary, at: String) -> Dictionary:
	return {"job": job, "station": at, "stage": "idle" if job.is_empty() else "waiting", "id": -1, "result": {},
		"seen": {}, "tools_used": {}, "looked_up": false, "highlighted": [], "said": [], "late": LATE,
		"work": 0.0, "linger": 0.0, "member": {}, "waited": 0.0, "limit": 0.0}

func reset() -> void:
	lines = {"register": [], "inspect": [], "cut": []}
	station = "register"
	next_in = 0.0
	closing = -1.0
	gave_up = 0

func head(at: String) -> Dictionary:
	return lines[at][0] if lines.has(at) and not lines[at].is_empty() else {}

func everyone() -> Array:
	return lines.register + lines.inspect + lines.cut

func empty() -> bool:
	return everyone().is_empty()

## Where they stand in their line, or -1 once gone.
func index_of(t: Dictionary) -> int:
	var line: Array = lines.get(t.get("station", ""), [])
	for i in line.size():
		if is_same(line[i], t):
			return i
	return -1

func is_head(t: Dictionary) -> bool:
	return index_of(t) == 0

func find(id: int) -> Dictionary:
	for t in everyone():
		if t.id == id:
			return t
	return {}

## Whether any of today's customers are still to walk in.
func pending() -> bool:
	return flow.job_index + 1 < flow.jobs.size()

func _next_spec() -> Dictionary:
	return flow.jobs[flow.job_index + 1] if pending() else {}

## The next of today's customers walks in and joins their line. {} when there is nobody, or no room.
## In tests (flow.fast) whoever is marked to come with them walks in at once unless `alone`.
func arrive(alone := false) -> Dictionary:
	var spec := _next_spec()
	if spec.is_empty() or lines[station_of(spec.type)].size() >= ROOM[station_of(spec.type)]:
		return {}
	flow.job_index += 1
	var t := ticket(flow._prepare(spec), station_of(spec.type))
	t.limit = Days.patience(Game.day)
	var line: Array = lines[t.station]
	line.append(t)
	var at := line.size() - 1
	t.id = flow.main.shop.spawn_customer(People.look(t.job.person), PLACE[t.station], at)
	next_in = Days.WITH_GAP if flow.tutorial() else Days.arrival_gap(Game.day)
	Sfx.play("bell")
	if at == 0:
		_to_front(t)
	flow._refocus()
	if flow.fast:
		reached(t)
		if not alone and _next_spec().get("with", false):
			arrive()
	return t

## They are first in line now: a buyer makes up their mind about what is in the counters.
func _to_front(t: Dictionary) -> void:
	t.stage = "walking"
	t.late = LATE
	flow._choose_pieces(t.job)

## The shop says they have got where they were going.
func reached(t: Dictionary) -> void:
	if t.stage == "walking" and is_head(t):
		flow.with_ticket(t, flow._greet)

## Off they go, and everyone behind moves up.
func leave(t: Dictionary) -> void:
	var at := index_of(t)
	if at < 0:
		return
	var line: Array = lines[t.station]
	line.remove_at(at)
	flow.main.shop.customer_leave(t.id, t.job.happy)
	for i in range(at, line.size()):
		flow.main.shop.customer_go(line[i].id, PLACE[t.station], i)
	var front := head(t.station)
	if at == 0 and not front.is_empty():
		_to_front(front)
	flow._refocus()
	if flow.fast and at == 0 and not front.is_empty():
		reached(front)

## Whether this one's patience is running: nobody has started on them, neither the player nor staff.
func waiting(t: Dictionary) -> bool:
	match t.stage:
		"waiting", "walking":
			return true
		"greet":
			if t.station == station and is_head(t):    # you are standing right there
				return false
			# A piece already fetched for them is a sale begun: they stay.
			return not t.job.has("items") or t.job.remaining.size() == t.job.items.size()
	return false

## The stages at which a customer is in the middle of being seen to by the player.
const BEGUN := ["greet", "checkout", "register", "loupe", "stone", "verdict", "offer", "haggle"]

## Whoever is first in line at a counter with somebody hired to work it, and the player not there: the one
## hired gets going, once they are back in their place. A customer the player had begun on and walked away
## from is picked up where they were left. (You are never overruled at the counter you are at.)
func hand_over() -> void:
	for at in lines:
		var t := head(at)
		if flow.fast and t.get("stage", "") in ["result", "done"] and at != station and flow.team.staffed(at):
			flow.with_ticket(t, flow.carry_on)    # process() lets them linger a little
			t = head(at)
		if t.is_empty() or at == station or not t.stage in BEGUN or flow.till_busy(t):
			continue
		var helper: Dictionary = flow.team.worker(t.job)
		if helper.is_empty() or not flow.team.ready(helper):
			continue
		var untouched: bool = t.stage == "greet" and waiting(t)
		flow.with_ticket(t, (flow.team.start if untouched else flow.team.take_back).bind(helper))

## Is the one hired for this customer still on the way back to them? Their patience holds for that walk.
func _coming(t: Dictionary) -> bool:
	if t.stage != "greet":
		return false
	var helper: Dictionary = flow.team.worker(t.job)
	return not helper.is_empty() and not flow.team.ready(helper)

## Arrivals, staff at work, the waiting. Not run in tests (flow.fast), which call things themselves.
func process(delta: float) -> void:
	# Nothing moves on while the handbook, the office or the cutting desk has the player's eyes.
	if flow.main.handbook.is_open() or flow.main.office.is_open() or flow.main.cutting.is_open():
		return
	if closing >= 0.0:
		if flow.jeweler.is_open():    # the day does not end over a half-made ring
			return
		closing -= delta
		if closing < 0.0:
			flow.end_day()
		return
	if pending():
		if empty():
			next_in = minf(next_in, Days.QUIET_GAP)    # an empty shop is not left standing
		next_in -= delta
		# In the lessons only those marked for it walk in on top of each other.
		if next_in <= 0.0 and (empty() or not flow.tutorial() or _next_spec().get("with", false)):
			arrive()
	flow.breaks.process(delta)    # before the next customer is handed to anybody due one
	hand_over()
	for t in everyone():
		if flow.mode != "job" or index_of(t) < 0:
			continue
		match t.stage:
			"walking":
				t.late -= delta
				if t.late <= 0.0:
					reached(t)
			"staff":
				t.work -= delta
				if t.work <= 0.0:
					flow.with_ticket(t, flow.team.finish)
			"staff_done":
				t.linger -= delta
				if t.linger <= 0.0:
					flow.with_ticket(t, flow.carry_on)
			"result", "done":
				# You are done with them and have gone: they do not hold up the one who works here.
				if t.station != station and flow.team.staffed(t.station):
					t.linger = minf(t.linger, GOODBYE) - delta if t.linger > 0.0 else GOODBYE
					if t.linger <= 0.0:
						flow.with_ticket(t, flow.carry_on)
		if t.limit > 0.0 and index_of(t) >= 0 and waiting(t) and not _coming(t):
			t.waited += delta
			if t.waited >= t.limit:
				flow.give_up(t)
