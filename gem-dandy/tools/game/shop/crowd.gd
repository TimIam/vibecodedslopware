extends RefCounted
## Everyone who takes up room on the shop floor, and moving them about without bumping. A walker
## is a person.gd (or anything with its floor fields). Works for any number of people and any
## spot, a line at a counter included.
##
## The rule that keeps them apart: the ways people hold (and the spots they stand on) never meet.
## A new way is found round the furniture and everybody else's, so whoever sets off later goes
## round or waits, and a way is only ever swapped for another that keeps the rule. Someone who
## can find none carries on as before and looks again; two in each other's way (a doorway) are
## sorted out by giving one the right of way.

const Route = preload("res://shop/route.gd")

const RETRY := 0.5         # how often someone with no way looks again
const GIVE_WAY := 1.0      # after this long stuck, the others are made to move out of the way
const PATIENCE := 8.0      # and how long before they just go, rather than keep the game waiting
const LOOK_AHEAD := 0.3    # turn this long before the feet do

var route := Route.new()
var everyone: Array = []
var now := 0.0
var forced := 0            # times patience ran out (a test reads this: it should never happen)
var slowest := 0.0         # longest search, ms

func add(person) -> void:
	everyone.append(person)

func remove(person) -> void:
	everyone.erase(person)

## The walls and furniture (see route.set_floor). Ways are found again if they changed.
func set_floor(room: Rect2, door: Rect2, blocks: Array) -> void:
	if route.set_floor(room, door, blocks):
		replan()

## Walk to a spot, after standing `hold` seconds. next_mode "leave" ends by going; anything
## else ends standing there. If someone stands on the spot, waits for them to move.
func send(person, to: Vector3, next_mode: String, speed: float, hold := 0.0) -> void:
	person.mode = next_mode
	person.goal = to
	person.speed = speed
	person.ready_at = now + hold
	person.seeking = true
	person.rethink = true      # any way they already hold leads somewhere else
	person.stuck = 0.0
	person.retry = RETRY
	_find(person)

## Something on the floor changed: everyone walking looks again.
func replan() -> void:
	for p in _walkers():
		_find(p)

## Those with somewhere to go, in the order they get to choose: whoever is leaving makes room
## for the rest, and whoever is still outside can wait there.
func _walkers() -> Array:
	var walkers := everyone.filter(func(p): return p.seeking)
	walkers.sort_custom(func(a, b): return int(a.hidden) * 2 + int(a.mode != "leave") < int(b.hidden) * 2 + int(b.mode != "leave"))
	return walkers

func step(h: float) -> void:
	now += h
	# Everybody is put where they are now before anybody thinks or hears of anything.
	var there := []
	var busy := false
	for p in everyone:
		if not p.seeking:
			continue
		busy = true
		if p.path.is_empty():
			p.moving = false
			p.face = null
		elif _follow(p):
			there.append(p)
	for p in there:
		p.reached()
	for p in everyone.duplicate():
		if p.seeking and p.rethink:
			p.stuck += h
			p.retry -= h
			if p.retry <= 0.0:
				p.retry = RETRY
				if not _find(p) and p.stuck > GIVE_WAY and _spot_free(p):
					if not _give_way(p) and p.stuck > PATIENCE and not _stood_on(p):
						_force(p)
	if not busy:
		now = 0.0

## Moves one along their way. True when that was the end of the journey.
func _follow(p) -> bool:
	var way: PackedVector3Array = p.path
	if p.hidden and now >= way[0].y:
		p.appear()
	var at := sample(way, now)
	p.pos = Vector3(at.x, 0.0, at.y)
	if now >= way[-1].y:
		p.path = PackedVector3Array()
		p.moving = false
		p.face = null
		if p.rethink:
			return false
		p.pos = p.goal
		p.seeking = false
		return true
	p.moving = sample(way, now + 0.08).distance_to(at) > 0.01
	var ahead := sample(way, now + LOOK_AHEAD) - at
	if ahead.length() > 0.03:
		p.face = atan2(ahead.x, ahead.y)
	elif p.face != null:
		p.face = p.yaw      # waiting for someone to pass: stay facing as they are
	return false

## Where on the floor a way is at a time.
static func sample(way: PackedVector3Array, t: float) -> Vector2:
	var last := way.size() - 1
	if t >= way[last].y:
		return Vector2(way[last].x, way[last].z)
	for k in last:
		if t < way[k + 1].y:
			var w := clampf((t - way[k].y) / maxf(0.0001, way[k + 1].y - way[k].y), 0.0, 1.0)
			return Vector2(way[k].x, way[k].z).lerp(Vector2(way[k + 1].x, way[k + 1].z), w)
	return Vector2(way[0].x, way[0].z)

func _spot_free(person) -> bool:
	if person.mode == "leave":
		return true
	for q in everyone:
		if q != person and not q.seeking and not q.hidden and Vector2(q.pos.x - person.goal.x, q.pos.z - person.goal.z).length() < Route.APART:
			return false
	return true

## Is somebody, unable to move off, standing where this one wants to go? Then even patience does
## not send them there; unless the two only want to change places.
func _stood_on(person) -> bool:
	for q in everyone:
		if q == person or q.hidden or not q.path.is_empty() \
				or Vector2(q.pos.x - person.goal.x, q.pos.z - person.goal.z).length() >= Route.APART:
			continue
		if not q.seeking or Vector2(q.goal.x - person.pos.x, q.goal.z - person.pos.z).length() >= Route.APART:
			return true
	return false

## What route.plan needs to know about somebody: [way, hidden, vanishes]. Empty if not there.
func _taking_up(q) -> Array:
	if not q.path.is_empty():
		return [q.path, q.hidden, q.vanishes]
	if q.hidden:
		return []
	return [PackedVector3Array([Vector3(q.pos.x, now, q.pos.z)]), false, false]

## Looks for a way to the goal; takes it if there is one, and otherwise changes nothing.
## with_walkers false: as if only those standing about were in the shop.
func _find(person, with_walkers := true) -> bool:
	if not _spot_free(person):
		return false
	var others := []
	for q in everyone:
		if q == person or (q.seeking and not with_walkers):
			continue
		var there: Array = _taking_up(q)
		if not there.is_empty():
			others.append(there)
	var vanishes: bool = person.mode == "leave"
	var start := Time.get_ticks_usec()
	var way := route.plan(Vector2(person.pos.x, person.pos.z), Vector2(person.goal.x, person.goal.z), now,
		maxf(0.0, person.ready_at - now), person.speed, others, person.hidden, vanishes)
	slowest = maxf(slowest, (Time.get_ticks_usec() - start) / 1000.0)
	if way.is_empty():
		return false
	person.path = way
	person.vanishes = vanishes
	person.rethink = false
	person.stuck = 0.0
	return true

## Finds this one a way as if nobody else who is walking were there, then has whoever is in it
## go round, out of the way if need be. Nothing changes if that cannot be done without a bump.
func _give_way(first) -> bool:
	var walkers := _walkers()
	var before := walkers.map(func(p): return [p.path, p.vanishes, p.rethink, p.stuck])
	var good := _find(first, false)
	if good:
		for p in walkers:
			if p != first and _meets(p, first.path, first.vanishes) and not _find(p):
				good = false
				break
	if not good:
		for i in walkers.size():
			var p = walkers[i]
			p.path = before[i][0]
			p.vanishes = before[i][1]
			p.rethink = before[i][2]
			p.stuck = before[i][3]
	return good

## Would somebody, carrying on as they are, run into one who takes this way?
func _meets(p, way: PackedVector3Array, goes: bool) -> bool:
	var mine := _taking_up(p)
	if mine.is_empty():
		return false
	var until := way[-1].y
	if not mine[0].is_empty():
		until = maxf(until, mine[0][-1].y)
	var t := now
	while t <= until:
		var there: bool = (not mine[1] or t >= mine[0][0].y) and (not mine[2] or t <= mine[0][-1].y)
		# Past its end, whoever took the way has gone, or stands there for good.
		if there and (t <= way[-1].y or not goes) and sample(mine[0], t).distance_to(sample(way, t)) < Route.APART - 0.003:
			return true
		t += 0.05
	return false

## The last resort: straight there.
func _force(person) -> void:
	forced += 1
	var away: float = person.pos.distance_to(person.goal) / person.speed
	person.path = PackedVector3Array([Vector3(person.pos.x, now, person.pos.z), Vector3(person.goal.x, now + away, person.goal.z)])
	person.vanishes = person.mode == "leave"
	person.rethink = false
