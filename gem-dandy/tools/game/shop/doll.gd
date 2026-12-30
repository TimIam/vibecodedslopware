extends Node3D
## An active ragdoll in the manner of the golf game (par-for-the-curse/js/ragdoll.js): eleven rigid
## bodies held together by ball joints. The animation only says where each part SHOULD be; a spring
## and damper pulls every joint toward that, so the body lags, sways and wobbles.
##
## The springs are solved backward in time (implicit), so no stiffness can make them shake, and they
## change velocities directly, turning each limb about its own joint.
##
## The visible models are separate nodes that follow the bodies (smoothed between physics ticks).

const Assets = preload("res://shop/assets.gd")
const Pose = preload("res://shop/pose.gd")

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
const HEAD_CENTRE := Vector3(0, 0.18, 0)
const HANDLE_DROP := 0.07    # a carried bag's handle hangs this far below the hand's origin

var rig: Dictionary
var bodies: Array = []      # RigidBody3D, one per segment
var visuals: Array = []     # what is drawn: 11 segments, then 2 shoes
var shadow: MeshInstance3D
var eyes: Node3D
var mouth: Node3D
var holds: Node3D           # the handbag or case dangling from the right hand
var snaps := 0              # safety resets since the body was placed (a test reads this)
var held_body: RigidBody3D

var _joints: Array = []
var _com: Array = []
var _target_q: Array = []
var _last_root := Vector3.ZERO
var _prev: Array = []
var _cur: Array = []
var _mouth_size := Vector3.ONE
var stiff := 1.0             # how hard the body follows its pose: more for someone hurrying

## Make the bodies at the given world targets and dress them.
func build(body_rig: Dictionary, targets: Array, root_basis: Basis, look: Dictionary) -> void:
	rig = body_rig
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
	hips.angular_velocity += implicit(turn, hips.angular_velocity - spins[Pose.HIPS], TURN_W, TURN_Z, h)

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
		var dw := implicit(err, ve, TUNE[i][1] * stiff, TUNE[i][2], h)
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
	if held_body != null and holds != null:
		holds.transform = held_body.transform
	if shadow != null:
		var p: Vector3 = (visuals[Pose.HIPS] as Node3D).position
		shadow.position = Vector3(p.x, shadow.position.y, p.z)

func head_top() -> Vector3:
	var head: Node3D = visuals[Pose.HEAD]
	return head.position + Vector3(0, 0.45, 0)

## eyes: 1 open, near 0 blinking. talk: 0 shut, 1 wide open.
func face(eye_open: float, talk: float) -> void:
	if eyes != null:
		eyes.scale = Vector3(1, clampf(eye_open, 0.1, 1.0), 1)
	if mouth != null:
		mouth.visible = talk > 0.02
		mouth.scale = _mouth_size * Vector3(1.0, clampf(talk, 0.05, 1.0), 1.0)

# ---------------- clothes ----------------

## What to draw for a hairstyle under a hat: [style, tuck]. tuck < 1 draws it that much closer to the
## middle of the head. Buns, curls and ponytails do not fit inside a hat, so they are swapped for a
## style that does; an open-topped visor or a crown goes well with a bun. Checked by shop/test_fit.gd.
static func hair_under(style: String, hat: String) -> Array:
	if style == "" or hat == "":
		return [style, 1.0]
	if hat == "hat_visor" or hat == "hat_crown":
		return ["hair_bun", 1.0]
	var fits := style
	if style == "hair_bun" or style == "hair_curly":
		fits = "hair_bob"
	elif style == "hair_pony":
		fits = "hair_long"
	var tuck := 1.0
	if hat == "hat_cap":
		tuck = 0.945
	elif hat == "hat_tophat":
		tuck = 0.88
	return [fits, tuck]

## A golfer part (or a wardrobe piece), painted and outlined, or a plain shape if not there yet.
func _part(holder: Node3D, file: String, object: String, colors: Dictionary, stand_in: Callable, outline := 0.0075) -> Node3D:
	var node := Assets.make(file, object)
	if node != null:
		Assets.paint(node, colors, outline)
	elif stand_in.is_valid():
		node = stand_in.call()
	if node != null:
		holder.add_child(node)
	return node

func _dress(look: Dictionary) -> void:
	var skin: Color = look.get("skin", Color("#ffd9b8"))
	var hair: Color = look.get("hair_color", Color("#5a3a22"))
	var shirt: Color = look.get("shirt", Color("#3fa7ff"))
	var pants: Color = look.get("pants", Color("#2b2d42"))
	var extras: Array = look.get("extras", [])
	var hat: String = look.get("hat", "")
	var seeded := absi(hash(str(look.get("name", "")) + str(shirt)))
	var shoe_choices := [Color("#3b2a35"), Color("#8a3f3f"), Color("#2f4a7a"), Color("#f4f1e8"), Color("#6b4a2f")]
	var shoe: Color = look.get("shoes", shoe_choices[seeded % shoe_choices.size()])
	var hat_color: Color = look.get("hat_color", shirt.darkened(0.3))
	if hat == "hat_tophat":
		hat_color = look.get("hat_color", Color("#2b2233"))
	var dressy := "skirt" in extras
	var colors := {
		"skin": skin, "blush": skin.lerp(Color("#ff5a6e"), 0.45), "hair": hair,
		"shirt": shirt, "shirt2": shirt.lerp(Color.WHITE, 0.6), "pants": pants,
		"hat": hat_color, "hat2": hat_color.lerp(Color.WHITE, 0.55),
		"glove": skin, "sock": skin if dressy else Color("#f4f1e8"),
		"shoe": shoe, "shoe2": shoe.lerp(Color.WHITE, 0.55),
	}
	var leg_colors := colors.duplicate()
	if dressy:
		leg_colors["pants"] = skin

	for i in Pose.COUNT + 2:
		var v := Node3D.new()
		v.name = "Look%d" % i
		add_child(v)
		visuals.append(v)

	var none := Callable()
	_part(visuals[Pose.HIPS], "golfer", "hips", colors, func(): return Assets.cylinder(0.14, 0.13, 0.13, pants, Vector3(0, -0.05, 0), 0.0075))
	_part(visuals[Pose.TORSO], "golfer", "torso", colors, func(): return Assets.capsule(0.14, 0.31, shirt, Vector3(0, 0.14, 0), 0.0075))
	var head: Node3D = visuals[Pose.HEAD]
	var head_part := _part(head, "golfer", "head", colors, func(): return Assets.ball(0.18, skin, Vector3(0, 0.17, 0), 0.0075))
	eyes = _part(head, "golfer", "eyes", colors, func():
		var holder := Node3D.new()
		for side in [-1.0, 1.0]:
			holder.add_child(Assets.ball(0.025, Color("#20142a"), Vector3(0.055 * side, 0, 0)))
		return holder, 0.0)
	if eyes != null:
		eyes.position = rig.eyes
	_make_mouth(head, head_part)

	var worn := hair_under(look.get("hair", ""), hat)
	if worn[0] != "":
		var locks := _part(head, "wardrobe", worn[0], colors, func(): return Assets.ball(0.185, hair, Vector3(0, 0.22, -0.035), 0.0075))
		if locks != null and worn[1] < 1.0:
			locks.scale *= worn[1]
			locks.position = HEAD_CENTRE * (1.0 - worn[1])
	if hat == "hat_prospector":    # wide, battered and a size too big
		var felt := Color("#7c5b33")
		var made := Node3D.new()
		var brim := Assets.cylinder(0.27, 0.29, 0.028, felt, Vector3(0, 0.31, -0.01), 0.0075)
		brim.rotation.x = -0.12    # pushed back off the face
		made.add_child(brim)
		made.add_child(Assets.cylinder(0.11, 0.165, 0.15, felt, Vector3(0, 0.39, -0.025), 0.0075))
		made.add_child(Assets.cylinder(0.17, 0.17, 0.035, felt.darkened(0.45), Vector3(0, 0.335, -0.02), 0.004))
		head.add_child(made)
	elif hat != "":
		_part(head, "golfer", hat, colors, func(): return Assets.cylinder(0.12, 0.17, 0.11, hat_color, Vector3(0, 0.34, 0), 0.0075))
	if look.get("stache", false):
		_part(head, "golfer", "stache", colors, func(): return Assets.box(Vector3(0.14, 0.035, 0.04), hair, Vector3(0, 0.1, 0.17)))
	var glasses: String = look.get("glasses", "")
	if glasses != "":
		_part(head, "wardrobe", glasses, {}, func():
			var holder := Node3D.new()
			for side in [-1.0, 1.0]:
				var ring := Assets.torus(0.032, 0.042, Color("#2b2233"), Vector3(0.06 * side, 0.18, 0.19))
				ring.rotation.x = PI / 2.0
				holder.add_child(ring)
			return holder, 0.0)

	for k in 2:
		_part(visuals[Pose.UA_L + k], "golfer", "upper_arm", colors, func(): return Assets.capsule(0.045, rig.upper + 0.06, shirt, Vector3(0, -rig.upper * 0.5, 0), 0.0075))
		var forearm: Node3D = visuals[Pose.FA_L + k]
		_part(forearm, "golfer", "forearm", colors, func(): return Assets.capsule(0.038, rig.fore + 0.05, skin, Vector3(0, -rig.fore * 0.5, 0), 0.0075))
		var hand := _part(forearm, "golfer", "hand_l" if k == 0 else "hand_r", colors, func(): return Assets.ball(0.048, skin, Vector3(0, -0.04, 0), 0.0075))
		if hand != null:
			hand.position += Vector3(0, -rig.fore, 0)
		_part(visuals[Pose.TH_L + k], "golfer", "thigh", leg_colors, func(): return Assets.capsule(0.055, rig.thigh + 0.06, leg_colors.pants, Vector3(0, -rig.thigh * 0.5, 0), 0.0075))
		_part(visuals[Pose.SH_L + k], "golfer", "shin", leg_colors, func(): return Assets.capsule(0.045, rig.shin + 0.05, skin, Vector3(0, -rig.shin * 0.5, 0), 0.0075))
		_part(visuals[Pose.COUNT + k], "golfer", "shoe_l" if k == 0 else "shoe_r", colors, func(): return Assets.box(Vector3(0.1, 0.065, 0.17), shoe, Vector3(0, -0.027, 0.035), 0.0075))

	var wear := {
		"earrings_hoop": [Pose.HEAD, func():
			var holder := Node3D.new()
			for side in [-1.0, 1.0]:
				var ring := Assets.torus(0.02, 0.028, Color("#ffc531"), Vector3(0.195 * side, 0.09, 0), 0.2)
				ring.rotation.z = PI / 2.0
				holder.add_child(ring)
			return holder],
		"beard": [Pose.HEAD, func(): return Assets.ball(0.09, hair, Vector3(0, 0.035, 0.1), 0.0075)],
		"apron": [Pose.TORSO, func(): return Assets.box(Vector3(0.2, 0.25, 0.02), Color("#7b4fa3"), Vector3(0, 0.09, 0.14), 0.006)],
		"bowtie": [Pose.TORSO, func(): return Assets.box(Vector3(0.09, 0.035, 0.03), Color("#e4484f"), Vector3(0, 0.25, 0.135), 0.005)],
		"pearls": [Pose.TORSO, func(): return Assets.torus(0.085, 0.108, Color("#fff4ee"), Vector3(0, 0.255, 0.02), 0.25)],
		"scarf": [Pose.TORSO, func(): return Assets.torus(0.07, 0.125, Color("#e4484f"), Vector3(0, 0.265, 0.0))],
		"suspenders": [Pose.TORSO, func():
			var holder := Node3D.new()
			for side in [-1.0, 1.0]:
				for front in [-1.0, 1.0]:
					holder.add_child(Assets.box(Vector3(0.028, 0.27, 0.014), Color("#4a2f1d"), Vector3(0.062 * side, 0.135, 0.136 * front), 0.004))
			return holder],
		"skirt": [Pose.HIPS, func(): return Assets.cylinder(0.13, 0.2, 0.17, pants, Vector3(0, -0.085, 0), 0.0075)],
	}
	var wear_colors := {"hair": hair, "skin": skin}
	if look.has("skirt_color"):
		wear_colors["skirt"] = look.skirt_color
	elif dressy:
		wear_colors["skirt"] = pants
	for extra in extras:
		if wear.has(extra):
			_part(visuals[wear[extra][0]], "wardrobe", extra, wear_colors, wear[extra][1])

	shadow = _blob()
	add_child(shadow)

func _make_mouth(head: Node3D, head_part: Node3D) -> void:
	# The open mouth while talking sits over the painted one.
	var box := AABB(Vector3(-0.035, 0.055, 0.165), Vector3(0.07, 0.02, 0.012))
	if head_part != null:
		for mi in Assets.meshes(head_part):
			for i in mi.mesh.get_surface_count():
				var m: Material = mi.mesh.surface_get_material(i)
				if m != null and m.resource_name.begins_with("mouth"):
					var points: PackedVector3Array = mi.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]
					if points.size() > 0:
						box = AABB(points[0], Vector3.ZERO)
						for p in points:
							box = box.expand(p)
	mouth = Assets.ball(0.5, Color("#5a1f33"))
	mouth.position = box.get_center() + Vector3(0, -0.006, box.size.z * 0.5)
	_mouth_size = Vector3(clampf(box.size.x * 0.65, 0.03, 0.07), 0.042, 0.014)
	mouth.scale = _mouth_size
	mouth.visible = false
	head.add_child(mouth)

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
		if extra in ["handbag", "shopping_bag", "briefcase", "sack"]:
			what = extra
	if what == "":
		return
	var colors := {
		"bag": {"handbag": Color("#d6456f"), "shopping_bag": Color("#f2b33d"), "briefcase": Color("#7a4a2a"),
			"sack": Color("#b99a66")}[what],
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
		if what == "sack":    # burlap, lumpy with rocks, tied at the neck
			holder.add_child(Assets.ball(0.085, colors.bag, Vector3(0, -0.15, 0), 0.0075))
			holder.add_child(Assets.ball(0.05, colors.bag, Vector3(0.035, -0.19, 0.03), 0.0075))
			holder.add_child(Assets.cylinder(0.038, 0.02, 0.06, colors.bag, Vector3(0, -0.055, 0), 0.0075))
			holder.add_child(Assets.cylinder(0.026, 0.026, 0.016, Color("#5a3b22"), Vector3(0, -0.072, 0), 0.004))
			return holder
		holder.add_child(Assets.box(Vector3(0.07, 0.11, 0.14), colors.bag, Vector3(0, -0.125, 0), 0.0075))
		var handle := Assets.torus(0.032, 0.042, colors.bag_trim, Vector3(0, -0.04, 0))
		handle.rotation.z = PI / 2.0
		holder.add_child(handle)
		return holder)
