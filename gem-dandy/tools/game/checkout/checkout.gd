extends Node3D
## Ringing up like a supermarket: each piece sits in its own jewelry box, and the player slides
## the boxes across a scanner by the till. A tap on a box, or space/enter, sends one across by itself.
## main.gd adds this as a child of the shop, so it is in shop world units (see CONTRACT.md).
## The boxes are a small flat simulation of their own (position and speed on the counter top, a
## spring for the wobble), so they behave the same every time and can be tested without a renderer.
## look.gd makes the meshes. Everything about the feel is in the constants below.

signal scanned(index: int)    # the box of items[index] went across the scanner

const Look = preload("res://checkout/look.gd")
const Touch = preload("res://ui/touch.gd")
const Cents = preload("res://data/cents.gd")

# ---- where things are on the counter (x along it, z toward the cashier) ----
const TOP := 0.48                        # the counter top
const MAT_TOP := 0.0042                  # the belt's surface above the counter: boxes stand on it
const SCANNER_AT := Vector2(0.405, 0.06) # middle of the plate
const PLATE := Vector2(0.14, 0.25)       # its size; a box must cross the middle line inside it
const BAG_AT := Vector2(0.52, -0.14)
const BAG_R := 0.05
const MAT := Rect2(-0.2, -0.178, 0.68, 0.36)      # out only during a sale
const AREA := Rect2(-0.17, -0.15, 0.695, 0.305)   # where a box's middle may be
## Where the boxes wait. A bigger sale drops the next box in as a place comes free. Two is what the
## register view shows on an upright phone: add places only if that view is made wider.
## They stand corner to corner: one straight behind the other is hidden by the front box's lid.
## On a phone the tutorial's ring round the front box (flow/hints.gd) has to fit on the screen
## and stay below the back box's price, and the one round the scanner has to clear that price too.
const SLOTS := [Vector2(0.18, 0.125), Vector2(0.27, -0.13)]
const PHONE_AIM := Vector2(0.035, 0.03)  # upright, the scanner's ring sits this far off the plate's middle

# ---- the feel ----
const RADIUS := 0.064          # boxes bump each other at twice this
const FOLLOW := 30.0           # how tightly a held box follows the finger (higher is stiffer)
const FRICTION := 0.8          # m/s lost each second when sliding free
const DRAG := 1.6              # and a share of the speed
const MAX_SPEED := 4.0
const TOO_FAST := 2.6          # m/s across the line: faster than this does not beep
const SCAN_SLACK := 0.012      # how far past the plate's ends still counts
const AUTO_TIME := 0.46        # a box sent by a tap takes this long to cross
const PICK_PIXELS := 40.0      # a box can be grabbed at least this far from its middle
const TAP_PIXELS := 14.0       # moving less than this is a tap, not a drag
const TAP_TIME := 0.4
const HOME_SLACK := 0.03       # an unscanned box left further than this from its place hops back to it
const COVER := 0.3             # let go over this share of the plate's width is as good as across
const FINGER_LIFT := 52.0      # under a thumb a held box rides this many pixels above it, to be seen

const OFF := Vector2(-10000, -10000)

var _items: Array = []
# What a mouse gets; a finger gets more room (see _ready).
var _pick := PICK_PIXELS
var _tap := TAP_PIXELS
var _tap_time := TAP_TIME
var _too_fast := TOO_FAST
var _follow := FOLLOW
var _slack := SCAN_SLACK
var _raise := 0.0            # how far above the finger the held box is now
var _done: Array = []
var _boxes: Array = []       # one dictionary per item, see _new_box
var _leaving: Array = []     # boxes of a finished sale still flying into the bag
var _fx: Array = []          # {node, t, life, kind, from}
var _scanner: Dictionary = {}
var _bag: Node3D
var _bag_mouth := 0.12
var _bag_squash := 0.0
var _old_bags: Array = []    # {node, t}
var _hints: Array = []       # the arrowheads toward the scanner
var _mat: Node3D
var _mat_out := 0.0          # 0 rolled away, 1 laid out
var _events: Array = []      # indices to announce after this step
var _grab := -1              # the box under the finger
var _swallow := false        # the press was ours: the release is too
var _grab_off := Vector2.ZERO
var _pointer := Vector2.ZERO
var _press_at := Vector2.ZERO
var _travel := 0.0
var _held_time := 0.0
var _flash := 0.0
var _t := 0.0

func _ready() -> void:
	if Touch.on():
		_pick = 58.0
		_tap = 24.0
		_tap_time = 0.5
		_too_fast = MAX_SPEED    # any flick counts
		_follow = 48.0
		_slack = 0.04
	_build()

func _build() -> void:
	if not _scanner.is_empty():
		return
	_scanner = Look.scanner(PLATE)
	_scanner.root.position = Vector3(SCANNER_AT.x, TOP, SCANNER_AT.y)
	# Out only during a sale, like the belt: all day it would sit on top of the stock under the
	# glass, and the pieces fetched for a customer would stand on it.
	_scanner.root.visible = false
	add_child(_scanner.root)
	_mat = Look.mat(MAT.size.x, MAT.size.y)
	_mat.position = Vector3(MAT.end.x, TOP, MAT.position.y + MAT.size.y * 0.5)
	_mat.visible = false
	add_child(_mat)
	for i in 2:
		var arrow := Look.chevron()
		arrow.position = Vector3(0.287 + i * 0.026, TOP + 0.0055, SCANNER_AT.y)
		arrow.visible = false
		add_child(arrow)
		_hints.append(arrow)

# ---------------------------------------------------------------- the sale

## items: {name, price, and kind/species when known}. Boxes appear on the counter by the till.
func begin(items: Array) -> void:
	_build()
	end()
	_items = items.duplicate()
	_done = []
	for i in items.size():
		_done.append(false)
		var spot: Vector2 = Vector2(0.18, SCANNER_AT.y) if items.size() == 1 else SLOTS[i % SLOTS.size()]
		_boxes.append(_new_box(i, items[i], spot))
		if i >= SLOTS.size():
			_boxes[i].state = "queued"
	if items.is_empty():
		return
	for old in _old_bags:
		old.node.queue_free()
	_old_bags.clear()
	var bag := Look.bag()
	_bag = bag[0]
	_bag_mouth = bag[1]
	_bag.position = Vector3(BAG_AT.x, TOP, BAG_AT.y)
	_bag_squash = 0.6
	add_child(_bag)
	_stow(true)
	_play("pop")

## The next unscanned box goes across by itself: the tap and key alternative to dragging.
## instant (tests and dev skipping): scanned at once. Returns the index, or -1.
func scan_next(instant := false) -> int:
	for i in _boxes.size():
		var box: Dictionary = _boxes[i]
		if _done[i] or (box.state == "auto" and not instant):
			continue
		if instant:
			if _grab == i:
				_grab = -1
			_done[i] = true
			box.state = "gone"
			box.root.visible = false
			_bag_squash = 1.0
			_play("scan")
			_flash = 1.0
			scanned.emit(i)
		else:
			_send(i)
		return i
	return -1

## The boxes go away, and the scanner and the belt after them.
func end() -> void:
	if _items.is_empty():
		return
	var finished := not _done.has(false)
	for box in _boxes:
		if box.state == "closing" or box.state == "bagging":
			_leaving.append(box)
		else:
			box.root.queue_free()
	_boxes.clear()
	_items = []
	_done = []
	_grab = -1
	if _bag != null:
		_old_bags.append({"node": _bag, "t": 0.0})
		_bag = null
	for arrow in _hints:
		arrow.visible = false
	if not finished:
		_stow(false)

func is_active() -> bool:
	return not _items.is_empty() and _done.has(false)

func box_count() -> int:
	return _boxes.size()

func box_state(i: int) -> String:
	return _boxes[i].state if i >= 0 and i < _boxes.size() else ""

## The fetched pieces are in the boxes now, so the loose ones by the till are tucked out of sight.
## They are put back if the sale is called off.
func _stow(hide: bool) -> void:
	var shop := get_parent()
	if shop != null and shop.has_method("stow_fetched"):
		shop.stow_fetched(hide)

# ---------------------------------------------------------------- where things are

## Where things are on screen (logical pixels), for the tutorial's arrow.
func box_screen_position(i: int) -> Vector2:
	if i < 0 or i >= _boxes.size() or _done[i] or _boxes[i].state == "queued":
		return OFF
	var box: Dictionary = _boxes[i]
	return _project(Vector3(box.pos.x, TOP + Look.HIGH + box.lift, box.pos.y))

## Where an unscanned box comes to rest, on its way there or not: what is shown near it keeps off.
func box_home_screen_position(i: int) -> Vector2:
	if i < 0 or i >= _boxes.size() or _done[i]:
		return OFF
	var home: Vector2 = _boxes[i].home
	return _project(Vector3(home.x, TOP + Look.HIGH, home.y))

func scanner_screen_position() -> Vector2:
	var camera := _camera()
	var upright: bool = camera != null and camera.screen.y > camera.screen.x
	var at := SCANNER_AT + (PHONE_AIM if upright else Vector2.ZERO)
	return _project(Vector3(at.x, TOP + 0.02, at.y))

func _camera() -> Camera3D:
	var shop := get_parent()
	return shop.camera if shop != null and ("camera" in shop) else null

func _project(world: Vector3) -> Vector2:
	var camera := _camera()
	return OFF if camera == null else camera.project(world)

## The point of the counter (x, z) under a screen point, at the given height.
func counter_point(screen: Vector2, height := TOP + Look.HIGH) -> Vector2:
	var camera := _camera()
	if camera == null:
		return Vector2.ZERO
	var size: Vector2 = camera.screen
	var tv := tan(deg_to_rad(camera.fov) * 0.5)
	var th := tv * size.x / maxf(1.0, size.y)
	var ray := camera.transform.basis * Vector3((screen.x / size.x * 2.0 - 1.0) * th, (1.0 - screen.y / size.y * 2.0) * tv, -1.0)
	if ray.y > -0.001:
		return SCANNER_AT
	var at := camera.position + ray * ((height - camera.position.y) / ray.y)
	return Vector2(at.x, at.z)

## The box under a screen point that can be taken hold of, or -1.
func box_at(screen: Vector2) -> int:
	var camera := _camera()
	if camera == null:
		return -1
	var best := -1
	var best_score := 1.0
	for i in _boxes.size():
		var box: Dictionary = _boxes[i]
		if _done[i] or box.state == "auto" or not box.root.visible:
			continue    # a queued box is not visible either
		# The box and its standing lid, taken as one blob.
		var middle := Vector3(box.pos.x, TOP + 0.06 + box.lift, box.pos.y - 0.012)
		var reach := maxf(_pick, camera.pixels(middle, 0.09))
		var score: float = screen.distance_to(camera.project(middle)) / reach
		if score < best_score:
			best_score = score
			best = i
	return best

# ---------------------------------------------------------------- the finger

## Takes hold of the box under the point. False if there is none.
func press(screen: Vector2) -> bool:
	if not is_active():
		return false
	var i := box_at(screen)
	if i < 0:
		return false
	_grab = i
	_swallow = true
	var box: Dictionary = _boxes[i]
	box.state = "held"
	box.dropped = false
	box.vel = Vector2.ZERO
	_grab_off = (box.pos - counter_point(screen)).limit_length(0.07)
	_pointer = screen
	_press_at = screen
	_travel = 0.0
	_held_time = 0.0
	_raise = 0.0
	_play("click")
	return true

func drag(screen: Vector2) -> void:
	if _grab < 0:
		return
	_pointer = screen
	_travel = maxf(_travel, screen.distance_to(_press_at))

func release() -> void:
	_swallow = false
	if _grab < 0:
		return
	var i := _grab
	_grab = -1
	var box: Dictionary = _boxes[i]
	if _travel < _tap and _held_time < _tap_time:
		_send(i)
		return
	box.state = "wait"
	box.dropped = true
	# A flick: the finger got ahead of the box, so it carries on that way.
	var behind: Vector2 = _target() - box.pos
	box.vel = (box.vel + behind * 9.0).limit_length(MAX_SPEED)

func _target() -> Vector2:
	var at := counter_point(_pointer - Vector2(0, _raise)) + _grab_off
	return at.clamp(AREA.position, AREA.end)

## Off it goes by itself: up to the scanner and through.
func _send(i: int) -> void:
	var box: Dictionary = _boxes[i]
	if _done[i] or box.state == "auto":
		return
	if _grab == i:
		_grab = -1
	if box.state == "queued":
		box.lift = 0.0
	# Boxes sent close together go one behind the other.
	var ahead := 0
	for other in _boxes:
		if other.state == "auto":
			ahead += 1
	box.state = "auto"
	box.t = -0.55 * ahead
	box.delay = 0.0
	box.from = box.pos
	box.root.visible = true
	_play("click")

# ---------------------------------------------------------------- running

func _new_box(i: int, item: Dictionary, home: Vector2) -> Dictionary:
	var box: Dictionary = Look.box(item, i)
	box.merge({"item": item, "pos": home, "home": home, "vel": Vector2.ZERO, "lift": 0.22, "vy": 0.0,
		"yaw": [0.12, -0.14, -0.08, 0.1, 0.06, -0.05][i % 6], "spin": 0.0,
		"rest": [0.12, -0.14, -0.08, 0.1, 0.06, -0.05][i % 6],
		"tilt": Vector2.ZERO, "tilt_v": Vector2.ZERO, "state": "drop", "t": 0.0, "delay": i * 0.12, "from": home,
		"idle": 0.0, "dropped": false, "last_vel": Vector2.ZERO, "squash": 0.0, "bumped": 0.0, "was": home, "from_lift": 0.0})
	box.root.visible = false
	add_child(box.root)
	_place(box)
	return box

func _process(delta: float) -> void:
	step(minf(delta, 0.1))

## Moves everything on by delta seconds (tests call this directly).
func step(delta: float) -> void:
	if _grab >= 0 and Touch.on() and _travel >= _tap:
		_raise = move_toward(_raise, FINGER_LIFT, delta * 420.0)
		_grab_off = _grab_off.lerp(Vector2.ZERO, minf(1.0, delta * 8.0))
	var left := delta
	while left > 0.0001:
		var dt := minf(left, 1.0 / 120.0)
		left -= dt
		_tick(dt)
	_draw_fx(delta)
	while not _events.is_empty():
		scanned.emit(_events.pop_front())

func _tick(dt: float) -> void:
	_t += dt
	if _grab >= 0:
		_held_time += dt
	_call_up()
	for i in _boxes.size():
		_move(i, _boxes[i], dt)
	_collide()
	for i in _boxes.size():
		_check_line(i, _boxes[i])
	for box in _boxes:
		_wobble(box, dt)
		_place(box)
	for box in _leaving.duplicate():
		_fly(box, dt)
		_wobble(box, dt)
		_place(box)
		if box.state == "gone":
			box.root.queue_free()
			_leaving.erase(box)

## The next box in a big sale drops into a free place.
func _call_up() -> void:
	for box in _boxes:
		if box.state != "queued":
			continue
		var taken: Array = []
		for i in _boxes.size():
			if not _done[i] and _boxes[i].state != "queued":
				taken.append(_boxes[i].home)
		for spot: Vector2 in SLOTS:
			if not taken.has(spot):
				box.home = spot
				box.pos = spot
				box.state = "drop"
				box.delay = 0.3
				break
		return

func _move(i: int, box: Dictionary, dt: float) -> void:
	box.was = box.pos
	box.bumped = maxf(0.0, box.bumped - dt)
	match box.state:
		"drop":
			if box.delay > 0.0:
				box.delay -= dt
				if box.delay <= 0.0:
					box.root.visible = true
					_play("pop")
				return
			box.root.visible = true
			box.vy -= 4.0 * dt
			box.lift += box.vy * dt
			if box.lift <= 0.0:
				box.lift = 0.0
				box.squash = absf(box.vy) * 0.25
				box.vy = -box.vy * 0.32
				if box.vy < 0.2:
					box.vy = 0.0
					box.state = "wait"
		"held":
			var target := _target()
			box.pos = (box.pos as Vector2).lerp(target, 1.0 - exp(-_follow * dt))
			box.vel = ((box.pos as Vector2) - (box.was as Vector2)) / dt
			box.lift = lerpf(box.lift, 0.022, 1.0 - exp(-18.0 * dt))
			box.spin += (box.rest * 0.0 - box.yaw) * 14.0 * dt - box.spin * 6.0 * dt
			box.yaw += box.spin * dt
		"wait":
			# Let go (near enough) over the scanner: that counts.
			if box.dropped and not _done[i] and box.vel.length() < 0.25 and _covers(box.pos):
				box.dropped = false
				_scan(i, box)
				return
			box.pos += box.vel * dt
			var speed: float = box.vel.length()
			var slower := maxf(0.0, speed * exp(-DRAG * dt) - FRICTION * dt)
			box.vel = Vector2.ZERO if speed < 0.001 else box.vel * (slower / speed)
			_walls(box)
			_settle_height(box, dt)
			box.spin += (box.rest - box.yaw) * 12.0 * dt - box.spin * 4.5 * dt
			box.yaw += box.spin * dt
			# Left lying anywhere without a beep: back to its place for another go.
			if not _done[i] and box.pos.distance_to(box.home) > HOME_SLACK and slower < 0.02:
				box.idle += dt
				if box.idle > 0.7:
					box.state = "hop"
					box.dropped = false
					box.t = 0.0
					box.from = box.pos
					box.idle = 0.0
			else:
				box.idle = 0.0
		"hop":
			box.t += dt / 0.36
			var k := clampf(box.t, 0.0, 1.0)
			box.pos = (box.from as Vector2).lerp(box.home, smoothstep(0.0, 1.0, k))
			box.lift = sin(k * PI) * 0.09
			box.vel = Vector2.ZERO
			if k >= 1.0:
				box.state = "wait"
				box.squash = 0.14
				_play("tick")
		"auto":
			box.t += dt / AUTO_TIME
			if box.t <= 0.0:
				box.from = box.pos
				box.vel = Vector2.ZERO
				return
			var k := clampf(box.t, 0.0, 1.0)
			var lead := Vector2(0.3, SCANNER_AT.y)
			var past := Vector2(SCANNER_AT.x + 0.045, SCANNER_AT.y)
			if k < 0.62:
				box.pos = (box.from as Vector2).lerp(lead, smoothstep(0.0, 1.0, k / 0.62))
			else:
				box.pos = lead.lerp(past, (k - 0.62) / 0.38)
			box.lift = 0.012 + sin(minf(1.0, k / 0.62) * PI) * 0.045
			box.vel = ((box.pos as Vector2) - (box.was as Vector2)) / dt
			box.yaw = lerpf(box.yaw, 0.0, 1.0 - exp(-10.0 * dt))
			if k >= 1.0 and not _done[i]:
				_scan(i, box)
		"closing", "bagging", "gone":
			_fly(box, dt)

## Is enough of a box at this place over the plate?
func _covers(at: Vector2) -> bool:
	var over := minf(at.x + Look.WIDE * 0.5, SCANNER_AT.x + PLATE.x * 0.5) - maxf(at.x - Look.WIDE * 0.5, SCANNER_AT.x - PLATE.x * 0.5)
	return over >= PLATE.x * COVER and absf(at.y - SCANNER_AT.y) <= PLATE.y * 0.5 + _slack

## After the beep: a short slide while the lid snaps shut, then into the bag.
func _fly(box: Dictionary, dt: float) -> void:
	if box.state == "closing":
		box.t += dt
		box.pos += box.vel * dt
		box.vel *= exp(-9.0 * dt)
		box.pos = (box.pos as Vector2).clamp(AREA.position, AREA.end)
		box.lift = lerpf(box.lift, 0.03, 1.0 - exp(-12.0 * dt))
		var shut := clampf((box.t - 0.05) / 0.17, 0.0, 1.0)
		box.hinge.rotation.x = -Look.LID_OPEN * (1.0 - shut * shut)
		box.jewel.scale = Vector3.ONE * maxf(0.001, 1.0 - shut * 1.4)
		if box.t >= 0.3:
			box.state = "bagging"
			box.t = 0.0
			box.from = box.pos
			box.from_lift = box.lift
			box.squash = 0.2
			_play("lock")
	elif box.state == "bagging":
		box.t += dt / 0.4
		var k := clampf(box.t, 0.0, 1.0)
		box.pos = (box.from as Vector2).lerp(BAG_AT, k)
		# An arc up and over, then down into the mouth of the bag.
		box.lift = lerpf(box.from_lift, _bag_mouth - 0.04, k * k) + sin(k * PI) * 0.17
		var small := lerpf(1.0, 0.45, k * k)
		box.root.scale = Vector3.ONE * small
		box.yaw += dt * 5.0 * sin(k * PI)
		if k >= 1.0:
			box.state = "gone"
			box.root.visible = false
			_bag_squash = 1.0
			_play("pop")

func _settle_height(box: Dictionary, dt: float) -> void:
	# It rides up over the plate.
	var on_plate: bool = absf(box.pos.x - SCANNER_AT.x) < PLATE.x * 0.5 + 0.04 and absf(box.pos.y - SCANNER_AT.y) < PLATE.y * 0.5 + 0.03
	var floor_at := 0.012 if on_plate else 0.0
	if box.lift > floor_at or box.vy > 0.0:
		box.vy -= 4.0 * dt
		box.lift += box.vy * dt
		if box.lift <= floor_at:
			box.lift = floor_at
			if box.vy < -0.15:
				box.squash = -box.vy * 0.18
				box.vy = -box.vy * 0.3
			else:
				box.vy = 0.0
	else:
		box.lift = lerpf(box.lift, floor_at, 1.0 - exp(-25.0 * dt))
		box.vy = 0.0

func _walls(box: Dictionary) -> void:
	for axis in 2:
		var low: float = AREA.position[axis]
		var high: float = AREA.end[axis]
		if box.pos[axis] < low or box.pos[axis] > high:
			box.pos[axis] = clampf(box.pos[axis], low, high)
			if absf(box.vel[axis]) > 0.3:
				box.spin += box.vel[1 - axis] * 3.0 + box.vel[axis]
				box.tilt_v[axis] += box.vel[axis] * 2.0
				_bump(box, absf(box.vel[axis]))
			box.vel[axis] = -box.vel[axis] * 0.45

func _solid(box: Dictionary) -> bool:
	return box.state in ["wait", "held", "auto", "drop"] and box.root.visible and box.lift < 0.1

## Boxes push each other; the one under the finger does not give way.
func _collide() -> void:
	for i in _boxes.size():
		var a: Dictionary = _boxes[i]
		if not _solid(a):
			continue
		# The bag stands its ground.
		var from_bag: Vector2 = a.pos - BAG_AT
		if from_bag.length() < RADIUS + BAG_R and from_bag.length() > 0.001 and a.state == "wait":
			var out := from_bag.normalized()
			a.pos = BAG_AT + out * (RADIUS + BAG_R)
			var into: float = a.vel.dot(out)
			if into < 0.0:
				a.vel -= out * into * 1.4
				_bag_squash = maxf(_bag_squash, minf(0.8, -into))
		for j in range(i + 1, _boxes.size()):
			var b: Dictionary = _boxes[j]
			# Two boxes going by themselves keep to their own paths.
			if not _solid(b) or (a.state == "auto" and b.state == "auto"):
				continue
			var apart: Vector2 = b.pos - a.pos
			var far := apart.length()
			if far >= RADIUS * 2.0:
				continue
			var normal := Vector2.RIGHT if far < 0.001 else apart / far
			var overlap := RADIUS * 2.0 - far
			var a_fixed: bool = a.state == "held" or a.state == "auto"
			var b_fixed: bool = b.state == "held" or b.state == "auto"
			var share := 0.0 if a_fixed else (1.0 if b_fixed else 0.5)
			a.pos -= normal * overlap * share
			b.pos += normal * overlap * (1.0 - share)
			var closing: float = (a.vel - b.vel).dot(normal)
			if closing > 0.0:
				var push := closing * 1.5
				if not a_fixed:
					a.vel -= normal * push * (1.0 if b_fixed else 0.5)
				if not b_fixed:
					b.vel += normal * push * (1.0 if a_fixed else 0.5)
				var side: float = (a.vel - b.vel).dot(normal.orthogonal())
				var kick := clampf(side * 5.0 + closing * 2.5 * (1.0 if j % 2 == 0 else -1.0), -5.0, 5.0)
				for pair in [[a, a_fixed, -1.0], [b, b_fixed, 1.0]]:
					if not pair[1] and closing > 0.12:
						pair[0].spin += kick * pair[2]
						pair[0].tilt_v += normal * pair[2] * closing * 2.5
						_bump(pair[0], closing)
			# Nothing shoves a box off the counter.
			a.pos = (a.pos as Vector2).clamp(AREA.position, AREA.end)
			b.pos = (b.pos as Vector2).clamp(AREA.position, AREA.end)

func _bump(box: Dictionary, speed: float) -> void:
	if box.bumped > 0.0:
		return
	box.bumped = 0.2
	if speed > 0.25:
		_play("tick")

## Did a box cross the middle line of the scanner during this tick?
func _check_line(i: int, box: Dictionary) -> void:
	if _done[i] or not (box.state in ["wait", "held", "auto"]):
		return
	var was: Vector2 = box.was
	var now: Vector2 = box.pos
	if (was.x < SCANNER_AT.x) == (now.x < SCANNER_AT.x):
		return
	var at_z := lerpf(was.y, now.y, (SCANNER_AT.x - was.x) / (now.x - was.x))
	if absf(at_z - SCANNER_AT.y) > PLATE.y * 0.5 + _slack:
		# Round the back of it: a shake of the head.
		box.spin += 3.5
		_say(box, "Missed!")
		return
	if box.state != "auto" and box.vel.length() > _too_fast:
		_bounce_back(i, box, signf(was.x - now.x))
		return
	_scan(i, box)

func _bounce_back(i: int, box: Dictionary, side: float) -> void:
	if _grab == i:
		_grab = -1
	box.state = "wait"
	box.dropped = false
	box.pos.x = SCANNER_AT.x + side * 0.02
	box.vel = Vector2(side * 0.75, box.vel.y * 0.2)
	box.vy = 0.55
	box.lift = maxf(box.lift, 0.013)
	box.spin = side * 5.0
	box.tilt_v += Vector2(side * 6.0, 0)
	_say(box, "Too fast!")
	_play("pop")

func _scan(i: int, box: Dictionary) -> void:
	_done[i] = true
	if _grab == i:
		_grab = -1
	box.state = "closing"
	box.t = 0.0
	box.vel = (box.vel as Vector2).limit_length(0.5)
	box.vy = 0.0
	box.squash = 0.18
	_flash = 1.0
	_play("scan")
	_events.append(i)
	_popup("+" + Cents.words(int(box.item.get("price", 0))), Color("#9dffb0"), Vector3(SCANNER_AT.x - 0.03, TOP + 0.19, SCANNER_AT.y), 0.9, 0.0009)
	for k in 5:
		var star := Look.star(0.055, Color("#d8ffd0") if k % 2 == 0 else Color("#fff2a8"))
		var a := TAU * k / 5.0 + 0.4
		var at := Vector3(SCANNER_AT.x + cos(a) * 0.04, TOP + 0.08, SCANNER_AT.y + sin(a) * 0.04)
		star.position = at
		add_child(star)
		_fx.append({"node": star, "t": 0.0, "life": 0.45, "kind": "star", "from": at,
			"way": Vector3(cos(a) * 0.12, 0.06, sin(a) * 0.1)})

func _say(box: Dictionary, words: String) -> void:
	_popup(words, Color("#fff6ea"), Vector3(box.pos.x - 0.02, TOP + 0.19, box.pos.y), 0.8, 0.00072)

func _popup(words: String, colour: Color, at: Vector3, life: float, pixel: float) -> void:
	for fx in _fx:
		if fx.kind == "words" and fx.node.text == words and fx.t < 0.2:
			return
	var label := Look.label(words, colour, pixel, 18)
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.no_depth_test = true
	label.render_priority = 6
	label.outline_render_priority = 5
	label.position = at
	add_child(label)
	_fx.append({"node": label, "t": 0.0, "life": life, "kind": "words", "from": at})

## The lean and the squash, on springs.
func _wobble(box: Dictionary, dt: float) -> void:
	var accel: Vector2 = ((box.vel as Vector2) - (box.last_vel as Vector2)) / dt
	box.last_vel = box.vel
	# It leans back as it starts and forward as it stops.
	var lean: Vector2 = (accel * -0.012).limit_length(0.22) + (box.vel as Vector2) * -0.05
	box.tilt_v += ((lean.limit_length(0.28) - (box.tilt as Vector2)) * 220.0 - (box.tilt_v as Vector2) * 9.0) * dt
	box.tilt = ((box.tilt as Vector2) + (box.tilt_v as Vector2) * dt).limit_length(0.4)
	box.squash *= exp(-7.0 * dt)
	box.yaw = clampf(box.yaw, -1.2, 1.2) if box.state != "bagging" else box.yaw

func _place(box: Dictionary) -> void:
	var tilt: Vector2 = box.tilt
	var lift: float = box.lift
	box.root.position = Vector3(box.pos.x, TOP + MAT_TOP + lift + (absf(tilt.x) + absf(tilt.y)) * 0.045, box.pos.y)
	box.root.rotation.y = box.yaw
	var local := Basis(Vector3.UP, -box.yaw) * Vector3(tilt.x, 0, tilt.y)
	box.body.rotation = Vector3(local.z, 0, -local.x)
	var squash: float = box.squash * cos(_t * 28.0)
	box.body.scale = Vector3(1.0 + squash * 0.6, 1.0 - squash, 1.0 + squash * 0.6)
	# The lid rattles a little on its hinge.
	if box.state in ["drop", "wait", "held", "hop", "auto"]:
		box.hinge.rotation.x = -Look.LID_OPEN - clampf(tilt.y * 1.1, -0.3, 0.3)
		box.jewel.position.y = Look.HIGH + 0.004 + absf(box.tilt_v.x + box.tilt_v.y) * 0.0012
	var shadow: MeshInstance3D = box.shadow
	shadow.position.y = -(box.root.position.y - TOP) + 0.0048    # on top of the mat
	shadow.visible = box.state != "bagging"

## The things that are only to look at.
func _draw_fx(delta: float) -> void:
	if _scanner.is_empty():
		return
	_flash = maxf(0.0, _flash - delta * 3.2)
	var glass: StandardMaterial3D = _scanner.glass.material_override
	glass.emission_energy_multiplier = _flash * 1.6
	var lamp: StandardMaterial3D = _scanner.lamp.material_override
	lamp.albedo_color = Color("#ff5a6e").lerp(Color("#6dff9c"), minf(1.0, _flash * 1.6))
	lamp.emission = lamp.albedo_color
	lamp.emission_energy_multiplier = 0.55 + _flash * 1.2
	(_scanner.lamp as Node3D).scale = Vector3.ONE * (1.0 + _flash * 0.45)
	var sheet: MeshInstance3D = _scanner.sheet
	sheet.visible = _flash > 0.02
	(sheet.material_override as StandardMaterial3D).albedo_color.a = _flash
	var red: StandardMaterial3D = _scanner.laser.get_child(0).material_override
	red.albedo_color.a = (0.75 + sin(_t * 5.0) * 0.25) if is_active() else 0.3

	# The mat rolls out for a sale, and away again once the last box has gone.
	var wanted := 1.0 if not _items.is_empty() or not _leaving.is_empty() else 0.0
	_mat_out = move_toward(_mat_out, wanted, delta * 5.0)
	_mat.visible = _mat_out > 0.0
	_mat.scale.x = maxf(0.01, smoothstep(0.0, 1.0, _mat_out))
	var scanner: Node3D = _scanner.root
	scanner.visible = _mat_out > 0.0
	scanner.scale = Vector3.ONE * maxf(0.01, smoothstep(0.0, 1.0, _mat_out))

	for fx in _fx.duplicate():
		fx.t += delta
		var k: float = clampf(fx.t / fx.life, 0.0, 1.0)
		var node: Node3D = fx.node
		if fx.kind == "words":
			node.position = fx.from + Vector3(0, k * 0.07, 0)
			node.scale = Vector3.ONE * (1.0 + 0.35 * maxf(0.0, 1.0 - fx.t * 7.0))
			var fade := clampf((1.0 - k) * 3.0, 0.0, 1.0)
			(node as Label3D).modulate.a = fade
			(node as Label3D).outline_modulate.a = fade
		else:
			node.position = fx.from + fx.way * sqrt(k)
			node.scale = Vector3.ONE * maxf(0.01, sin(k * PI))
		if k >= 1.0:
			node.queue_free()
			_fx.erase(fx)

	var waiting := false
	for i in _boxes.size():
		if not _done[i] and _boxes[i].state != "auto":
			waiting = true
	for i in _hints.size():
		var arrow: MeshInstance3D = _hints[i]
		arrow.visible = waiting and _grab < 0
		(arrow.material_override as StandardMaterial3D).albedo_color.a = 0.25 + 0.7 * maxf(0.0, sin(_t * 5.0 - i * 1.3))

	if _bag != null:
		_bag_squash = maxf(0.0, _bag_squash - delta * 3.0)
		var s := sin(_bag_squash * 14.0) * _bag_squash * 0.2
		_bag.scale = Vector3(1.0 + s, 1.0 - s, 1.0 + s)
	# A finished sale's bag goes over to the customer.
	for old in _old_bags.duplicate():
		old.t += delta
		var k := clampf((old.t - (0.6 if not _leaving.is_empty() else 0.0)) / 0.5, 0.0, 1.0)
		var node: Node3D = old.node
		node.position = Vector3(BAG_AT.x, TOP + sin(k * PI) * 0.14, BAG_AT.y - k * 0.2)
		node.scale = Vector3.ONE * (1.0 - k * k * 0.85)
		if k >= 1.0:
			node.queue_free()
			_old_bags.erase(old)

func _play(sound: String) -> void:
	var sfx := get_node_or_null("/root/Sfx") if is_inside_tree() else null
	if sfx != null:
		sfx.play(sound)

# ---------------------------------------------------------------- input

## A press reaches here only if no button or panel took it (and before the shop sees it).
func _unhandled_input(event: InputEvent) -> void:
	if not is_active():
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		if press(event.position):
			get_viewport().set_input_as_handled()
	elif event is InputEventMouseMotion and not DisplayServer.is_touchscreen_available():
		if box_at(event.position) >= 0:
			Input.set_default_cursor_shape(Input.CURSOR_POINTING_HAND)
			get_viewport().set_input_as_handled()

## While a box is held it keeps the pointer, even over the register panel.
func _input(event: InputEvent) -> void:
	if _swallow and event is InputEventMouseMotion:
		drag(event.position)
		get_viewport().set_input_as_handled()
	elif _swallow and event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		drag(event.position)
		release()
		get_viewport().set_input_as_handled()
	elif is_active() and event is InputEventKey and event.pressed and not event.echo \
			and event.keycode in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER]:
		scan_next()
		get_viewport().set_input_as_handled()

func _notification(what: int) -> void:
	# A drag cut off by the window losing focus would leave the box stuck to nothing.
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		release()
