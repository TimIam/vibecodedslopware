extends Node3D
## An active ragdoll in the manner of the golf game (par-for-the-curse/js/ragdoll.js): eleven rigid
## bodies held together by ball joints. The animation only says where each part SHOULD be; a spring
## and damper pulls every joint toward that, so the body lags, sways and wobbles.
##
## The springs are solved backward in time (implicit), so no stiffness can make them shake, and they
## change velocities directly, turning each limb about its own joint.
##
## What is drawn is one of the MMO's people (cast.gd), whose bones follow the bodies (smoothed between
## physics ticks).

const Assets = preload("res://shop/assets.gd")
const Pose = preload("res://shop/pose.gd")
const Cast = preload("res://shop/cast.gd")

const LAYER_WORLD := 1
const LAYER_DOLL := 2
# Per segment: [mass, spring rad/s, damping ratio]. Low damping is the wobble.
const TUNE := [
	[8.0, 0.0, 0.0],                      # hips (held by ROOT)
	[10.0, 22.0, 0.55], [3.5, 17.0, 0.38],            # torso, head
	[1.4, 24.0, 0.55], [1.4, 24.0, 0.55], [1.1, 26.0, 0.55], [1.1, 26.0, 0.55],   # arms
	[3.0, 34.0, 0.9], [3.0, 34.0, 0.9], [2.0, 36.0, 0.9], [2.0, 36.0, 0.9],       # legs
]
const ROOT_W := 20.0
const ROOT_Z := 0.85
const TURN_W := 22.0
const TURN_Z := 0.8
const WEIGHT := 0.22        # share of gravity a standing body feels
const MAX_ACCEL := 900.0
const SNAP := 0.45          # a part this far from its place is put straight back
const HANDLE_DROP := 0.07    # a carried bag's handle hangs this far below the hand's origin

var rig: Dictionary
var bodies: Array = []      # RigidBody3D, one per segment
var visuals: Array = []     # where things are drawn: 11 segments, then 2 feet
var shadow: MeshInstance3D
var worn: Dictionary        # the figure: see cast.gd
var holds: Node3D           # the handbag or case dangling from the right hand
var snaps := 0              # safety resets since the body was placed (a test reads this)
var held_body: RigidBody3D

var _joints: Array = []
var _com: Array = []
var _target_q: Array = []
var _last_root := Vector3.ZERO
var _prev: Array = []
var _cur: Array = []
var broad := 1.0             # the same for broad shoulders, or the arms of a brassborn swing far out on a turn
var stiff := 1.0             # how hard the body follows its pose: more for someone hurrying

## Make the bodies at the given world targets and dress them.
func build(body_rig: Dictionary, targets: Array, root_basis: Basis, look: Dictionary) -> void:
	rig = body_rig
	broad = maxf(1.0, absf((rig.shoulders[0] as Vector3).x) / 0.175)
	for i in Pose.COUNT:
		var body := _make_body(i)
		body.transform = targets[i]
		add_child(body)
		bodies.append(body)
		_target_q.append((targets[i] as Transform3D).basis.get_rotation_quaternion())
	_last_root = (targets[Pose.HIPS] as Transform3D).origin
	for i in range(1, Pose.COUNT):
		var parent: int = Pose.PARENT[i]
		var pivot: Vector3 = (targets[i] as Transform3D).origin
		var joint := PhysicsServer3D.joint_create()
		PhysicsServer3D.joint_make_pin(joint, bodies[parent].get_rid(), (targets[parent] as Transform3D).affine_inverse() * pivot,
			bodies[i].get_rid(), Vector3.ZERO)
		_joints.append(joint)
	_dress(look)
	for i in visuals.size():
		var t := _visual_transform(i, root_basis)
		_prev.append(t)
		_cur.append(t)
		(visuals[i] as Node3D).transform = t
	_make_held(look, targets)
	show_frame(1.0)

func _make_body(i: int) -> RigidBody3D:
	var b := RigidBody3D.new()
	b.name = "Body%d" % i
	b.mass = TUNE[i][0]
	b.gravity_scale = WEIGHT
	b.can_sleep = false
	b.angular_damp = 0.6
	b.linear_damp = 0.05
	b.collision_layer = LAYER_DOLL
	# Only the forearms touch the furniture, so a hand can bump the counter.
	b.collision_mask = LAYER_WORLD if i == Pose.FA_L or i == Pose.FA_R else 0
	var shape := CollisionShape3D.new()
	var com := Vector3.ZERO
	if i == Pose.HIPS:
		var s := SphereShape3D.new()
		s.radius = 0.13
		shape.shape = s
		com = Vector3(0, -0.02, 0)
	elif i == Pose.TORSO:
		var s := SphereShape3D.new()
		s.radius = 0.14
		shape.shape = s
		com = Vector3(0, 0.14, 0)
	elif i == Pose.HEAD:
		var s := SphereShape3D.new()
		s.radius = 0.17
		shape.shape = s
		com = Vector3(0, 0.16, 0)
	else:
		var length: float = rig.upper
		var radius := 0.04
		if i == Pose.FA_L or i == Pose.FA_R:
			length = rig.fore + 0.06
		elif i == Pose.TH_L or i == Pose.TH_R:
			length = rig.thigh
			radius = 0.055
		elif i >= Pose.SH_L:
			length = rig.shin
			radius = 0.05
		var s := CapsuleShape3D.new()
		s.radius = radius
		s.height = maxf(length, radius * 2.0 + 0.01)
		shape.shape = s
		com = Vector3(0, -length * 0.5, 0)
	shape.position = com
	b.add_child(shape)
	_com.append(com)
	return b

func _exit_tree() -> void:
	for joint in _joints:
		PhysicsServer3D.free_rid(joint)
	_joints.clear()

# ---------------- the physics ----------------

## One step of a spring (w, damping ratio z) solved backward in time: the change in velocity for
## error e and velocity error ve.
static func implicit(e: Vector3, ve: Vector3, w: float, z: float, h: float) -> Vector3:
	var k1 := 2.0 * z * w * h
	var k2 := w * w * h * h
	var out := (e * (w * w * h) - ve * (k1 + k2)) / (1.0 + k1 + k2)
	return out.limit_length(MAX_ACCEL * h)

static func axis_angle(q: Quaternion) -> Vector3:
	if q.w < 0.0:
		q = -q
	var v := Vector3(q.x, q.y, q.z)
	var s := v.length()
	if s < 0.000001:
		return Vector3.ZERO
	return v * (2.0 * atan2(s, q.w) / s)

## Put everything back exactly on its targets, still.
func snap(targets: Array) -> void:
	for i in Pose.COUNT:
		var b: RigidBody3D = bodies[i]
		b.transform = targets[i]
		b.linear_velocity = Vector3.ZERO
		b.angular_velocity = Vector3.ZERO
		_target_q[i] = (targets[i] as Transform3D).basis.get_rotation_quaternion()
	_last_root = (targets[Pose.HIPS] as Transform3D).origin
	if held_body != null:
		held_body.transform = Transform3D(held_body.transform.basis, _hand_of(targets[Pose.FA_R]))
		held_body.linear_velocity = Vector3.ZERO
		held_body.angular_velocity = Vector3.ZERO

## Drive the body toward the world targets. Call once per physics tick.
func step(targets: Array, root_basis: Basis, h: float) -> void:
	# What the last physics step left, for drawing.
	for i in visuals.size():
		_prev[i] = _cur[i]
		_cur[i] = _visual_transform(i, root_basis)
	# How fast each target is turning, so a motor keeps up with a moving pose.
	var spins := []
	var lost := false
	for i in Pose.COUNT:
		var t: Transform3D = targets[i]
		var q := t.basis.get_rotation_quaternion()
		var w := axis_angle(q * (_target_q[i] as Quaternion).inverse()) / h
		if w.length() > 30.0:
			w = Vector3.ZERO
		spins.append(w)
		_target_q[i] = q
		var p: Vector3 = bodies[i].position
		if not p.is_finite() or p.distance_to(t.origin) > SNAP:
			lost = true
	if lost:
		snaps += 1
		snap(targets)
		return

	# The hips are held where the animation puts them; the trunk is carried as one.
	var hips: RigidBody3D = bodies[Pose.HIPS]
	var root: Transform3D = targets[Pose.HIPS]
	var target_speed := (root.origin - _last_root) / h
	_last_root = root.origin
	var dv := implicit(root.origin - hips.position, hips.linear_velocity - target_speed, ROOT_W * stiff, ROOT_Z, h)
	dv.y += 9.8 * WEIGHT * h
	for i in [Pose.HIPS, Pose.TORSO, Pose.HEAD]:
		bodies[i].linear_velocity += dv
	var q_now := hips.quaternion
	var turn := axis_angle((_target_q[Pose.HIPS] as Quaternion) * q_now.inverse())
	hips.angular_velocity += implicit(turn, hips.angular_velocity - spins[Pose.HIPS], TURN_W * broad, TURN_Z, h)

	for i in range(1, Pose.COUNT):
		var parent: int = Pose.PARENT[i]
		var child: RigidBody3D = bodies[i]
		var qp: Quaternion = bodies[parent].quaternion
		var qc: Quaternion = child.quaternion
		var wc := child.angular_velocity
		var wp: Vector3 = bodies[parent].angular_velocity
		var err: Vector3
		if parent >= Pose.UA_L:
			# A forearm or shin follows where its upper part points, not how it is twisted.
			var swing := Quaternion((_target_q[parent] as Quaternion) * Vector3.DOWN, qp * Vector3.DOWN)
			err = _aim_error(qc, swing * (_target_q[i] as Quaternion))
		else:
			var want: Quaternion = qp * (_target_q[parent] as Quaternion).inverse() * (_target_q[i] as Quaternion)
			if i <= Pose.HEAD:
				err = axis_angle(want * qc.inverse())
			else:
				err = _aim_error(qc, want)
		var ve: Vector3 = (wc - wp) - (spins[i] - spins[parent])
		var pull := stiff * (broad if i == Pose.TORSO or (i >= Pose.UA_L and i <= Pose.FA_R) else 1.0)
		var dw := implicit(err, ve, TUNE[i][1] * pull, TUNE[i][2], h)
		child.angular_velocity = wc + dw
		child.linear_velocity += dw.cross(qc * (_com[i] as Vector3))

	if held_body != null:
		# The bag swings freely; only keep it from spinning on its handle.
		var want := root_basis.get_rotation_quaternion()
		var yaw_err := axis_angle(want * held_body.quaternion.inverse())
		held_body.angular_velocity += implicit(Vector3(0, yaw_err.y, 0), Vector3(0, held_body.angular_velocity.y, 0), 8.0, 0.7, h)
		if held_body.position.distance_to(bodies[Pose.FA_R].position) > 0.6 or not held_body.position.is_finite():
			held_body.position = _hand_of(bodies[Pose.FA_R].transform)
			held_body.linear_velocity = Vector3.ZERO

## Only the turn that swings a limb's length onto the target's (twist is left alone).
func _aim_error(now_q: Quaternion, want_q: Quaternion) -> Vector3:
	var now := now_q * Vector3.DOWN
	var want := want_q * Vector3.DOWN
	var axis := now.cross(want)
	var s := axis.length()
	if s < 0.000001:
		return Vector3.ZERO
	return axis * (atan2(s, now.dot(want)) / s)

## A push, for startled or happy moments.
func nudge(velocity: Vector3, spin := Vector3.ZERO) -> void:
	for i in [Pose.HIPS, Pose.TORSO, Pose.HEAD]:
		bodies[i].linear_velocity += velocity
	bodies[Pose.HEAD].angular_velocity += spin

# ---------------- what is drawn ----------------

func _hand_of(forearm: Transform3D) -> Vector3:
	return forearm * Vector3(0, -(rig.fore + HANDLE_DROP), 0)

func _visual_transform(i: int, root_basis: Basis) -> Transform3D:
	if i < Pose.COUNT:
		var b: RigidBody3D = bodies[i]
		if i <= Pose.HEAD:
			return b.transform.orthonormalized()
		# Limbs are round: draw them from where they point, so twist never shows on hands or sleeves.
		var axis := b.quaternion * Vector3.DOWN
		return Transform3D(root_basis * Pose.aim(root_basis.inverse() * axis), b.position)
	var k := i - Pose.COUNT
	var shin: RigidBody3D = bodies[Pose.SH_L + k]
	var down := shin.quaternion * Vector3.DOWN
	var ankle: Vector3 = shin.position + down * rig.shin
	ankle.y = maxf(ankle.y, rig.ankle * 0.95)       # a sole never goes through the floor
	var local := root_basis.inverse() * down
	var pitch := clampf(-local.z * 0.5, -0.35, 0.5) if ankle.y > rig.ankle * 1.15 else 0.0
	return Transform3D(root_basis * Basis(Vector3.UP, 0.22 if k == 0 else -0.22) * Basis(Vector3.RIGHT, pitch), ankle)

## Draw between the last two physics ticks.
func show_frame(fraction: float) -> void:
	for i in visuals.size():
		var a: Transform3D = _prev[i]
		var b: Transform3D = _cur[i]
		(visuals[i] as Node3D).transform = a.interpolate_with(b, fraction)
	Cast.follow(worn, rig, visuals.map(func(n): return n.transform))
	if held_body != null and holds != null:
		holds.transform = held_body.transform
	if shadow != null:
		var p: Vector3 = (visuals[Pose.HIPS] as Node3D).position
		shadow.position = Vector3(p.x, shadow.position.y, p.z)

func head_top() -> Vector3:
	var head: Node3D = visuals[Pose.HEAD]
	return head.position + Vector3(0, float(rig.top) + 0.06, 0)

# ---------------- clothes ----------------

## A wardrobe piece, painted and outlined, or a plain shape if not there yet.
func _part(holder: Node3D, file: String, object: String, colors: Dictionary, stand_in: Callable, outline := 0.0075) -> Node3D:
	var node := Assets.make(file, object)
	if node != null:
		Assets.paint(node, colors, outline)
	elif stand_in.is_valid():
		node = stand_in.call()
	if node != null:
		holder.add_child(node)
	return node

func _dress(_look: Dictionary) -> void:
	for i in Pose.COUNT + 2:
		var v := Node3D.new()
		v.name = "Look%d" % i
		add_child(v)
		visuals.append(v)
	worn = Cast.wear(self, rig)
	shadow = _blob()
	add_child(shadow)

static var _blob_material: StandardMaterial3D

func _blob() -> MeshInstance3D:
	if _blob_material == null:
		var gradient := Gradient.new()
		gradient.set_color(0, Color(0.16, 0.07, 0.14, 0.42))
		gradient.set_color(1, Color(0.16, 0.07, 0.14, 0.0))
		gradient.add_point(0.6, Color(0.16, 0.07, 0.14, 0.3))
		var tex := GradientTexture2D.new()
		tex.gradient = gradient
		tex.fill = GradientTexture2D.FILL_RADIAL
		tex.fill_from = Vector2(0.5, 0.5)
		tex.fill_to = Vector2(1.0, 0.5)
		tex.width = 64
		tex.height = 64
		_blob_material = StandardMaterial3D.new()
		_blob_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_blob_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_blob_material.albedo_texture = tex
	var plane := PlaneMesh.new()
	plane.size = Vector2(0.56, 0.46)
	var mi := Assets.mesh_node(plane, _blob_material)
	mi.position.y = 0.017
	return mi

## A handbag, shopping bag or case hangs from the right hand as a real pendulum.
func _make_held(look: Dictionary, targets: Array) -> void:
	var what := ""
	for extra in look.get("extras", []):
		if extra in ["handbag", "shopping_bag", "briefcase"]:
			what = extra
	if what == "":
		return
	var colors := {
		"bag": {"handbag": Color("#d6456f"), "shopping_bag": Color("#f2b33d"), "briefcase": Color("#7a4a2a")}[what],
		"bag_trim": Color("#ffe2a6"),
	}
	held_body = RigidBody3D.new()
	held_body.mass = 0.12            # light, or its weight drags the arm down
	held_body.gravity_scale = 0.7
	held_body.can_sleep = false
	held_body.angular_damp = 2.5
	held_body.linear_damp = 0.4
	held_body.collision_layer = 0
	held_body.collision_mask = 0
	var shape := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(0.09, 0.11, 0.13)
	shape.shape = s
	shape.position = Vector3(0, -0.1, 0)
	held_body.add_child(shape)
	var hand := _hand_of(targets[Pose.FA_R])
	var yaw := Basis(Vector3.UP, (targets[Pose.HIPS] as Transform3D).basis.get_euler(EULER_ORDER_YXZ).y)
	held_body.transform = Transform3D(yaw, hand)
	add_child(held_body)
	var joint := PhysicsServer3D.joint_create()
	PhysicsServer3D.joint_make_pin(joint, bodies[Pose.FA_R].get_rid(), Vector3(0, -(rig.fore + HANDLE_DROP), 0), held_body.get_rid(), Vector3.ZERO)
	_joints.append(joint)
	holds = Node3D.new()
	holds.transform = held_body.transform
	add_child(holds)
	_part(holds, "wardrobe", what, colors, func():
		var holder := Node3D.new()
		holder.add_child(Assets.box(Vector3(0.07, 0.11, 0.14), colors.bag, Vector3(0, -0.125, 0), 0.0075))
		var handle := Assets.torus(0.032, 0.042, colors.bag_trim, Vector3(0, -0.04, 0))
		handle.rotation.z = PI / 2.0
		holder.add_child(handle)
		return holder)
