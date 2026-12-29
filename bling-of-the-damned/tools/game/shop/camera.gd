extends Camera3D
## Frames a set of world points inside a given part of the screen. The direction of each view is
## fixed; the camera backs off and slides until every point fits the rectangle.

var screen := Vector2(1280, 720)

var _goal_position := Vector3.ZERO
var _goal_basis := Quaternion.IDENTITY
var _placed := false

## pitch: how far down it looks; turn 0 looks toward the door (-Z), PI toward the cashier's wall (+Z).
## sink: where the points sit when there is height to spare: 0 in the middle of rect, 1 at its foot.
func frame_points(points: Array, pitch: float, turn: float, lens: float, rect: Rect2, instant: bool,
		sink := 0.0) -> void:
	fov = lens
	var forward := Vector3(sin(turn) * cos(pitch), -sin(pitch), -cos(turn) * cos(pitch)).normalized()
	var right := forward.cross(Vector3.UP).normalized()
	var up := right.cross(forward).normalized()
	var centre := Vector3.ZERO
	for p in points:
		centre += p
	centre /= float(maxi(1, points.size()))
	var tv := tan(deg_to_rad(fov) * 0.5)
	var th := tv * screen.x / maxf(1.0, screen.y)
	# The rectangle in normalised device coordinates.
	var x0 := rect.position.x / screen.x * 2.0 - 1.0
	var x1 := rect.end.x / screen.x * 2.0 - 1.0
	var y0 := 1.0 - rect.end.y / screen.y * 2.0
	var y1 := 1.0 - rect.position.y / screen.y * 2.0
	var low := 0.4
	var high := 40.0
	for i in 40:
		var mid := (low + high) * 0.5
		if _slide(points, centre, mid, forward, right, up, th, tv, x0, x1, y0, y1).is_finite():
			high = mid
		else:
			low = mid
	var shift := _slide(points, centre, high, forward, right, up, th, tv, x0, x1, y0, y1, sink)
	if not shift.is_finite():
		shift = Vector2.ZERO
	_goal_position = centre - forward * high + right * shift.x + up * shift.y
	_goal_basis = Basis(right, up, -forward).get_rotation_quaternion()
	if instant or not _placed:
		_placed = true
		position = _goal_position
		quaternion = _goal_basis

## The sideways and upward slide that fits all points from this distance, or INF if none does.
func _slide(points: Array, centre: Vector3, distance: float, forward: Vector3, right: Vector3, up: Vector3,
		th: float, tv: float, x0: float, x1: float, y0: float, y1: float, sink := 0.0) -> Vector2:
	var lo_x := -1e9
	var hi_x := 1e9
	var lo_y := -1e9
	var hi_y := 1e9
	for p in points:
		var rel: Vector3 = p - centre
		var depth := distance + forward.dot(rel)
		if depth < 0.3:
			return Vector2(INF, INF)
		var x := right.dot(rel)
		var y := up.dot(rel)
		lo_x = maxf(lo_x, x - x1 * depth * th)
		hi_x = minf(hi_x, x - x0 * depth * th)
		lo_y = maxf(lo_y, y - y1 * depth * tv)
		hi_y = minf(hi_y, y - y0 * depth * tv)
	if lo_x > hi_x or lo_y > hi_y:
		return Vector2(INF, INF)
	# Sliding the camera up moves the picture down.
	return Vector2((lo_x + hi_x) * 0.5, lerpf((lo_y + hi_y) * 0.5, hi_y, sink))

func _process(delta: float) -> void:
	if not _placed:
		return
	var k := 1.0 - exp(-6.0 * delta)
	position = position.lerp(_goal_position, k)
	quaternion = quaternion.slerp(_goal_basis, k)

## Jump to where it is heading.
func finish() -> void:
	position = _goal_position
	quaternion = _goal_basis

## A world point in logical screen pixels (far off screen if behind the camera).
func project(world: Vector3) -> Vector2:
	var local := transform.affine_inverse() * world
	var depth := -local.z
	if depth <= 0.01:
		return Vector2(-100000, -100000)
	var tv := tan(deg_to_rad(fov) * 0.5)
	var th := tv * screen.x / maxf(1.0, screen.y)
	return Vector2((local.x / (depth * th) + 1.0) * 0.5 * screen.x, (1.0 - local.y / (depth * tv)) * 0.5 * screen.y)

## How many logical pixels a length in metres covers at that point.
func pixels(world: Vector3, metres: float) -> float:
	var depth := -(transform.affine_inverse() * world).z
	if depth <= 0.01:
		return 0.0
	return metres / (depth * tan(deg_to_rad(fov) * 0.5)) * screen.y * 0.5
