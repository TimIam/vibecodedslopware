extends RefCounted
## Finds a way across the shop floor round the furniture and round other people, counting where
## they are going to be (any-angle safe interval path planning). Floor points are Vector2(x, z).
## A way is a PackedVector3Array of (x, time, z), walked in straight lines at an even speed.

const CELL := 0.1
const APART := 0.44            # no two people's middles come closer than this
const MARGIN := 0.19           # nor a person's middle to furniture
const MOST := 5000             # places looked at before giving up
const NEAR := (APART - 0.002) * (APART - 0.002)

# The grid searched: the customers' floor unless set otherwise (before set_floor).
var origin := Vector2(-3.05, -3.05)
var cols := 62
var rows := 27
var floor_rect := Rect2()      # where a person's middle may be
var door_rect := Rect2()       # and in the doorway, which is one person wide
var rects: Array[Rect2] = []   # furniture, grown by the margin
var circles: Array = []        # Vector3(x, z, radius), grown likewise

var _open_cell := PackedByteArray()
var _made_of := 0
# The search in hand. Where everyone else will be, as stretches of time: at _p[i] when _a[i]
# begins, moving at _v[i] until _b[i].
var _p := PackedVector2Array()
var _v := PackedVector2Array()
var _a := PackedFloat64Array()
var _b := PackedFloat64Array()
var _new := PackedByteArray()   # turns up there out of nowhere
var _still := PackedVector2Array()   # those who stand where they are and are not going anywhere
var _speed := 1.0
var _safe_at := {}
var _pos := PackedVector2Array()
var _at := PackedFloat64Array()       # arrival
var _until := PackedFloat64Array()    # how long it is safe to stay
var _left := PackedFloat64Array()     # when the parent was left
var _from := PackedInt32Array()
var _key := PackedInt32Array()
var _heap: Array = []

## blocks: Rect2 (x, z) and Vector3(x, z, radius). True if anything changed.
func set_floor(room: Rect2, door: Rect2, blocks: Array) -> bool:
	var made := hash([room, door, blocks])
	if made == _made_of:
		return false
	_made_of = made
	floor_rect = room
	door_rect = door
	rects.clear()
	circles.clear()
	for block in blocks:
		if block is Rect2:
			rects.append((block as Rect2).grow(MARGIN))
		else:
			circles.append(block + Vector3(0, 0, MARGIN))
	_open_cell.resize(cols * rows)
	for i in cols * rows:
		_open_cell[i] = 1 if open(_cell(i)) else 0
	return true

func _cell(i: int) -> Vector2:
	return origin + Vector2(i % cols, i / cols) * CELL

## May a person's middle be here (furniture and walls only)?
func open(p: Vector2) -> bool:
	if not floor_rect.has_point(p) and not door_rect.has_point(p):
		return false
	for r in rects:
		if r.has_point(p):
			return false
	for c in circles:
		if p.distance_squared_to(Vector2(c.x, c.y)) < c.z * c.z:
			return false
	return true

## And every point on the straight line between these two?
func clear(a: Vector2, b: Vector2) -> bool:
	var a_room := floor_rect.has_point(a)
	var b_room := floor_rect.has_point(b)
	if not (a_room and b_room) and not (door_rect.has_point(a) and door_rect.has_point(b)):
		# Through the doorway: the line must cross the back wall inside it.
		if not ((a_room and door_rect.has_point(b)) or (b_room and door_rect.has_point(a))):
			return false
		var x := lerpf(a.x, b.x, (floor_rect.position.y - a.y) / (b.y - a.y))
		if x < door_rect.position.x or x > door_rect.end.x:
			return false
	for r in rects:
		if _crosses(r, a, b):
			return false
	for c in circles:
		var middle := Vector2(c.x, c.y)
		if Geometry2D.get_closest_point_to_segment(middle, a, b).distance_squared_to(middle) < c.z * c.z:
			return false
	return true

func _crosses(r: Rect2, a: Vector2, b: Vector2) -> bool:
	var low := 0.0
	var high := 1.0
	for axis in 2:
		var d := b[axis] - a[axis]
		if absf(d) < 0.00001:
			if a[axis] <= r.position[axis] or a[axis] >= r.end[axis]:
				return false
			continue
		var t0 := (r.position[axis] - a[axis]) / d
		var t1 := (r.end[axis] - a[axis]) / d
		low = maxf(low, minf(t0, t1))
		high = minf(high, maxf(t0, t1))
		if low >= high:
			return false
	return true

# ---------------- other people ----------------
# Each is [way, hidden, vanishes]: a hidden one is not there before its way starts, one that
# vanishes is not there after it ends; otherwise they stand at its two ends for good.

func _take(others: Array, t0: float) -> void:
	_p.clear()
	_v.clear()
	_a.clear()
	_b.clear()
	_new.clear()
	_still.clear()
	for other in others:
		var way: PackedVector3Array = other[0]
		var hidden: bool = other[1]
		var last := way.size() - 1
		var first := Vector2(way[0].x, way[0].z)
		if last == 0 and not other[2]:
			_still.append(first)
		if not hidden and way[0].y > t0:
			_stretch(first, Vector2.ZERO, t0 - 1.0, way[0].y, false)
		for k in last:
			var span := way[k + 1].y - way[k].y
			if span <= 0.0 or way[k + 1].y <= t0:
				continue
			var from := Vector2(way[k].x, way[k].z)
			_stretch(from, (Vector2(way[k + 1].x, way[k + 1].z) - from) / span, way[k].y, way[k + 1].y, hidden and k == 0)
		if not other[2]:
			_stretch(Vector2(way[last].x, way[last].z), Vector2.ZERO, way[last].y if last > 0 else minf(way[last].y, t0), INF, false)

func _stretch(p: Vector2, v: Vector2, from: float, to: float, new: bool) -> void:
	_p.append(p)
	_v.append(v)
	_a.append(from)
	_b.append(to)
	_new.append(1 if new else 0)

## The stretches of time, from t0 on, when nobody is within reach of this point.
func _safe(p: Vector2, t0: float) -> Array:
	var taken: Array = []
	for i in _p.size():
		var q := _p[i] - p
		var v := _v[i]
		var a := v.length_squared()
		var c := q.length_squared() - NEAR
		if a < 0.000001:
			if c < 0.0:
				taken.append(Vector2(_a[i], _b[i]))
			continue
		var b := 2.0 * q.dot(v)
		var root := b * b - 4.0 * a * c
		if root <= 0.0:
			continue
		var from := maxf(0.0, (-b - sqrt(root)) / (2.0 * a))
		var to := minf(_b[i] - _a[i], (-b + sqrt(root)) / (2.0 * a))
		if to > from:
			taken.append(Vector2(_a[i] + from, _a[i] + to))
	taken.sort()
	var out: Array = []
	var free_from := t0
	for t in taken:
		if t.x > free_from + 0.001:
			out.append(Vector2(free_from, t.x))
		free_from = maxf(free_from, t.y)
	if free_from < INF:
		out.append(Vector2(free_from, INF))
	return out

## Would walking from a at velocity v, from time t for d seconds, run into anyone?
func _clash(a: Vector2, v: Vector2, t: float, d: float) -> bool:
	var end := t + d
	for i in _p.size():
		var s0 := maxf(t, _a[i])
		var s1 := minf(end, _b[i])
		if s1 <= s0:
			continue
		var q := a + v * (s0 - t) - _p[i] - _v[i] * (s0 - _a[i])
		var w := v - _v[i]
		# Already too close: moving apart is the way out, not a collision. But nobody may turn up
		# on top of us, even if they would walk off again.
		if q.length_squared() < NEAR and q.dot(w) >= 0.0 and not (_new[i] == 1 and s0 <= _a[i] + 0.001):
			continue
		var speed2 := w.length_squared()
		var when := 0.0 if speed2 < 0.000001 else clampf(-q.dot(w) / speed2, 0.0, s1 - s0)
		if (q + w * when).length_squared() < NEAR:
			return true
	return false

## Can the goal be reached at all round those who are standing still? Far cheaper than finding
## out by searching every way there is.
func _walled_off(from: Vector2, to: Vector2) -> bool:
	var goal := Vector2i(roundi((to.x - origin.x) / CELL), roundi((to.y - origin.y) / CELL))
	var start := Vector2i(roundi((from.x - origin.x) / CELL), roundi((from.y - origin.y) / CELL))
	var shut := _open_cell.duplicate()
	for p in _still:
		var cx := roundi((p.x - origin.x) / CELL)
		var cy := roundi((p.y - origin.y) / CELL)
		for y in range(maxi(0, cy - 5), mini(rows, cy + 6)):
			for x in range(maxi(0, cx - 5), mini(cols, cx + 6)):
				if _cell(y * cols + x).distance_squared_to(p) < NEAR:
					shut[y * cols + x] = 0
	# Outwards from the goal until near the start.
	var todo: Array[Vector2i] = [goal]
	var seen := {goal: true}
	while not todo.is_empty():
		var at: Vector2i = todo.pop_back()
		if absi(at.x - start.x) <= 2 and absi(at.y - start.y) <= 2:
			return false
		for y in range(maxi(0, at.y - 1), mini(rows, at.y + 2)):
			for x in range(maxi(0, at.x - 1), mini(cols, at.x + 2)):
				var next := Vector2i(x, y)
				if not seen.has(next) and shut[y * cols + x] == 1:
					seen[next] = true
					todo.append(next)
	return true

## The earliest time to set off from a toward b, waiting at a no later than `until`, so as to get
## to b while it is safe. -1 if there is none.
func _earliest(a: Vector2, b: Vector2, from: float, until: float, safe: Vector2) -> float:
	var d := maxf(0.001, a.distance_to(b) / _speed)
	var t := maxf(from, safe.x - d)
	var latest := minf(until, safe.y - d)
	var v := (b - a) / d
	for i in 100:
		if t > latest + 0.0001:
			break
		if not _clash(a, v, t, d):
			return t
		t += 0.13
	return -1.0

# ---------------- the search ----------------

## hold: stand still this long first. hidden: not in the shop yet, so may set off whenever it
## likes. vanishes: gone on getting there, so the spot need not stay free. Empty if no way.
func plan(from: Vector2, to: Vector2, t0: float, hold: float, speed: float, others: Array, hidden: bool, vanishes: bool) -> PackedVector3Array:
	_take(others, t0)
	_speed = speed
	_safe_at = {}
	_pos.clear()
	_at.clear()
	_until.clear()
	_left.clear()
	_from.clear()
	_key.clear()
	_heap.clear()
	var goal_safe := _safe(to, t0)
	if goal_safe.is_empty() or (not vanishes and goal_safe[-1].y < INF):
		return PackedVector3Array()
	if not vanishes:
		goal_safe = [goal_safe[-1]]
	var ready := t0 + hold
	var start_safe := _safe(from, t0)
	if hidden:
		for s in start_safe:
			if maxf(s.x, ready) <= s.y:
				_push(from, maxf(s.x, ready), s.y, -1, 0.0, -1, to)
	else:
		var until := -1.0
		for s in start_safe:
			if s.x <= t0 + 0.001:
				until = s.y
		if until < 0.0:     # someone is already too close: get out now
			_push(from, t0, t0 + 0.2, -1, 0.0, -1, to)
		else:     # a short stay means setting off early
			_push(from, clampf(ready, t0, maxf(t0, until - 0.05)), until, -1, 0.0, -1, to)
	var best := {}
	var done := {}
	var looked := 0
	while not _heap.is_empty() and looked < MOST:
		var n: int = _pop()
		var key := _key[n]
		if key == -2:
			return _way(n, t0, hidden)
		if key >= 0:
			if done.has(key):
				continue
			done[key] = true
		looked += 1
		if looked == 250 and open(from) and _walled_off(from, to):
			break
		var here := _pos[n]
		var parent := _from[n]
		var next: Array = [-2]
		var stuck := not open(here)     # furniture turned up on top of us: walk out of it
		var reach := 7 if stuck else (2 if key < 0 else 1)
		var cx := roundi((here.x - origin.x) / CELL)
		var cy := roundi((here.y - origin.y) / CELL)
		for y in range(maxi(0, cy - reach), mini(rows, cy + reach + 1)):
			for x in range(maxi(0, cx - reach), mini(cols, cx + reach + 1)):
				var i := y * cols + x
				if _open_cell[i] == 1 and (x != cx or y != cy or key < 0):
					next.append(i)
		for i in next:
			var there := to if i == -2 else _cell(i)
			var safe: Array = goal_safe
			if i >= 0:
				if not _safe_at.has(i):
					_safe_at[i] = _safe(there, t0)
				safe = _safe_at[i]
			var straight := parent >= 0 and clear(_pos[parent], there)
			var step := stuck or clear(here, there)
			if not straight and not step:
				continue
			for k in safe.size():
				var other_key: int = -2 if i == -2 else i * 32 + k
				if done.has(other_key):
					continue
				var came := -1
				var left := 0.0
				var arrive := INF
				# Straight from where we came from, if that works: no zigzags.
				if straight:
					var t := _earliest(_pos[parent], there, _at[parent], _until[parent], safe[k])
					if t >= 0.0:
						came = parent
						left = t
						arrive = t + _pos[parent].distance_to(there) / speed
				if came < 0 and step:
					var t := _earliest(here, there, _at[n], _until[n], safe[k])
					if t >= 0.0:
						came = n
						left = t
						arrive = t + here.distance_to(there) / speed
				if came < 0 or arrive >= float(best.get(other_key, INF)) - 0.001:
					continue
				best[other_key] = arrive
				_push(there, arrive, safe[k].y, came, left, other_key, to)
	return PackedVector3Array()

func _way(n: int, t0: float, hidden: bool) -> PackedVector3Array:
	var chain := []
	while n >= 0:
		chain.push_front(n)
		n = _from[n]
	var start := _pos[chain[0]]
	var out := PackedVector3Array()
	if not hidden:
		out.append(Vector3(start.x, t0, start.y))
	for i in range(1, chain.size()):
		var a := _pos[chain[i - 1]]
		var b := _pos[chain[i]]
		var leave := Vector3(a.x, _left[chain[i]], a.y)
		if out.is_empty() or leave.y > out[-1].y + 0.001:
			out.append(leave)
		out.append(Vector3(b.x, _at[chain[i]], b.y))
	return out

func _push(p: Vector2, arrive: float, until: float, from: int, left: float, key: int, goal: Vector2) -> void:
	var n := _pos.size()
	_pos.append(p)
	_at.append(arrive)
	_until.append(until)
	_from.append(from)
	_left.append(left)
	_key.append(key)
	var score := arrive + p.distance_to(goal) / _speed
	var i := _heap.size()
	_heap.append(null)
	while i > 0:
		var up := (i - 1) / 2
		if _heap[up][0] <= score:
			break
		_heap[i] = _heap[up]
		i = up
	_heap[i] = [score, n]

func _pop() -> int:
	var top: int = _heap[0][1]
	var last: Array = _heap.pop_back()
	var size := _heap.size()
	if size == 0:
		return top
	var i := 0
	while true:
		var child := i * 2 + 1
		if child >= size:
			break
		if child + 1 < size and _heap[child + 1][0] < _heap[child][0]:
			child += 1
		if _heap[child][0] >= last[0]:
			break
		_heap[i] = _heap[child]
		i = child
	_heap[i] = last
	return top
