extends Node3D
## One character: where it stands or walks, and what it is doing. It works out a pose every physics
## tick and hands it to its ragdoll (doll.gd), which moves toward it.

signal arrived
signal gone
signal appeared        # came into the shop (someone sent from outside may wait there first)

const Doll = preload("res://shop/doll.gd")
const Assets = preload("res://shop/assets.gd")
const Pose = preload("res://shop/pose.gd")

const WALK_SPEED := 0.95
const RUN_SPEED := 1.7          # the shopkeeper hurrying between the counters
const TURN_SPEED := 5.0         # rad/s: faster than this and the arms cannot keep up
const EMOTE_TIME := {"happy": 1.8, "sad": 2.6, "angry": 2.0, "think": 2.6, "wave": 1.6,
	"nod": 1.1, "reach": 1.5, "cheer": 1.8, "shrug": 1.6,
	# Staff at their work.
	"tap": 2.4, "inspect": 2.8, "grind": 3.0}

var doll: Node3D
var rig: Dictionary
var pos := Vector3.ZERO
var yaw := 0.0
var rest_yaw := 0.0             # which way to face when not walking
var mode := "stand"             # "enter", "move", "stand", "leave", "gone"
var emote := ""
var talk := 0.0
var look_point = null           # world point to look at, or null
var happy := true
var table := 0.0                # height of a desk in front of them that their hands rest on
var sitting := false            # on a chair with a coffee and a donut (a break)
var reach := [null, null]       # world points the left and right hands go to (shop/acts.gd), or null
var lean := 0.0                 # leaning in over what they are doing, 0 to 1

# Where they are going. All of this is crowd.gd's to work.
var goal := Vector3.ZERO
var path := PackedVector3Array()    # (x, time, z)
var seeking := false            # has somewhere to get to
var rethink := false            # has yet to find a way there
var hidden := false             # not in the shop yet
var vanishes := false           # is gone on getting there
var speed := WALK_SPEED
var ready_at := 0.0             # stays put until then (to react first)
var stuck := 0.0
var retry := 0.0
var moving := false
var face = null                 # which way to face on the way, or null for rest_yaw

var _emote_t := 0.0
var _walk := 0.0
var _phase := 0.0
var _t := 0.0
var _blink := 0.0
var _next_blink := 2.0
var _rng := RandomNumberGenerator.new()
var _sit := 0.0                 # how far down onto the chair
var _reach_w := [0.0, 0.0]      # how much of each arm is on its way to a point
var _reach_to := [Vector3.ZERO, Vector3.ZERO]
var _lean := 0.0
var _sip := 0.0                 # the mug on its way to the mouth, 0..1
var _bite := 0.0                # and the donut
var _mug: Node3D
var _donut: Node3D
const MUG_FROM_HAND := Vector3(0.09, 0.025, 0.02)       # in the body's own space (+X is its left)
const DONUT_FROM_HAND := Vector3(-0.03, 0.045, 0.035)

func setup(body_rig: Dictionary, look: Dictionary, at: Vector3, facing: float) -> void:
	rig = body_rig
	pos = at
	yaw = facing
	rest_yaw = facing
	_rng.seed = hash(str(look))
	_t = _rng.randf() * 10.0
	doll = Doll.new()
	add_child(doll)
	var basis_now := Basis(Vector3.UP, yaw)
	doll.build(rig, _targets(0.0), basis_now, look)

func appear() -> void:
	hidden = false
	visible = true
	appeared.emit()

## Got where they were going.
func reached() -> void:
	if mode == "leave":
		mode = "gone"
		gone.emit()
	else:
		mode = "stand"
		arrived.emit()

func do_emote(what: String) -> void:
	if not EMOTE_TIME.has(what):
		return
	emote = what
	_emote_t = 0.0
	match what:
		"happy", "cheer":
			doll.nudge(Vector3(0, 0.55, 0))
		"angry":
			doll.nudge(Vector3(0, 0.25, 0), Vector3(0, 3.0, 0))
		"nod":
			doll.nudge(Vector3.ZERO, Basis(Vector3.UP, yaw) * Vector3(2.5, 0, 0))

func running() -> bool:
	return mode != "leave" and speed > WALK_SPEED + 0.2

func say(seconds: float) -> void:
	talk = seconds

func tick(h: float) -> void:
	if mode == "gone":
		return
	_t += h
	talk = maxf(0.0, talk - h)
	yaw = _turn(yaw, rest_yaw if face == null else face, h)
	_walk = move_toward(_walk, 1.0 if moving else 0.0, h * 4.0)
	if _walk > 0.0:
		_phase += h * 12.5 * (0.75 if mode == "leave" and not happy else (1.3 if running() else 1.0))
	if emote != "":
		_emote_t += h
		if _emote_t >= EMOTE_TIME[emote]:
			emote = ""
	_sit = move_toward(_sit, 1.0 if sitting and not moving else 0.0, h * 3.0)
	_lean = move_toward(_lean, lean, h * 3.0)
	for k in 2:
		_reach_w[k] = move_toward(_reach_w[k], 1.0 if reach[k] != null else 0.0, h * 6.0)
		if reach[k] != null:
			_reach_to[k] = (_reach_to[k] as Vector3).lerp(reach[k], 1.0 if _reach_w[k] < 0.2 else minf(1.0, h * 18.0))
	# A sip, then a bite, turn and turn about.
	var turn := fmod(_t, 3.4)
	_sip = smoothstep(0.1, 0.55, turn) * smoothstep(1.5, 1.1, turn) * _sit
	_bite = smoothstep(1.8, 2.2, turn) * smoothstep(3.0, 2.6, turn) * _sit
	doll.step(_targets(h), Basis(Vector3.UP, yaw), h)

func _turn(from: float, to: float, h: float) -> float:
	var step := angle_difference(from, to) * (1.0 - exp(-8.0 * h))
	return from + clampf(step, -TURN_SPEED * h, TURN_SPEED * h)

## The mug and the donut, held upright in whatever the hands are doing. The fist is as big as a mug, so
## each is held by its edge and stands clear of it, on the side toward the other hand: the mug by its
## handle, the donut by its rim.
func _hold_snack() -> void:
	if _sit < 0.6:
		if _mug != null:
			_mug.visible = false
			_donut.visible = false
		return
	if _mug == null:
		_mug = _make_mug()
		add_child(_mug)
		_donut = _make_donut()
		add_child(_donut)
	_mug.visible = true
	_donut.visible = true
	var turned := Basis(Vector3.UP, yaw)
	_mug.global_position = hand_now(1) + turned * MUG_FROM_HAND
	_mug.rotation = Vector3(-0.7 * _sip, yaw, 0)
	_donut.global_position = hand_now(0) + turned * DONUT_FROM_HAND
	_donut.rotation = Vector3(0.6 + 0.5 * _bite, yaw, 0)

## A big white mug with a red band and the coffee showing, its handle toward -X (the right hand).
func _make_mug() -> Node3D:
	var mug := Node3D.new()
	var white := Color("#fff6ea")
	mug.add_child(Assets.cylinder(0.054, 0.047, 0.11, white, Vector3.ZERO, 0.007))
	mug.add_child(Assets.cylinder(0.0535, 0.0515, 0.03, Color("#e8486f"), Vector3.ZERO))
	mug.add_child(Assets.cylinder(0.046, 0.046, 0.006, Color("#6b3a22"), Vector3(0, 0.055, 0)))
	var handle := Assets.torus(0.022, 0.038, white, Vector3(-0.056, 0, 0))
	handle.rotation.x = PI / 2.0
	mug.add_child(handle)
	return mug

## A donut with pink icing, a good bite's width.
func _make_donut() -> Node3D:
	var donut := Node3D.new()
	donut.add_child(Assets.torus(0.014, 0.056, Color("#d99a55")))
	var icing := Assets.torus(0.018, 0.052, Color("#ff6f9c"), Vector3(0, 0.012, 0))
	icing.scale.y = 0.65
	donut.add_child(icing)
	return donut

## Called every drawn frame.
func frame(delta: float, fraction: float) -> void:
	doll.show_frame(fraction)
	_hold_snack()
	_next_blink -= delta
	if _next_blink < 0.0:
		_blink = 0.13
		_next_blink = 1.4 + _rng.randf() * 3.5
	_blink = maxf(0.0, _blink - delta)
	var eyes := 0.12 if _blink > 0.0 else 1.0
	if emote == "happy" or emote == "cheer":
		eyes = minf(eyes, 0.45)
	elif emote == "angry" or emote == "sad":
		eyes = minf(eyes, 0.65)
	var mouth := 0.0
	if talk > 0.0:
		mouth = clampf(0.25 + 0.75 * absf(sin(_t * 13.0) * sin(_t * 5.3 + 1.0)), 0.0, 1.0)
	elif emote == "happy" or emote == "cheer":
		mouth = 0.8
	doll.face(eyes, mouth)

## The same in the world, for what is held in it.
func hand_now(k: int) -> Vector3:
	return (doll.visuals[Pose.FA_L + k] as Node3D).global_transform * Vector3(0, -(rig.fore + 0.02), 0)

## Where a hand is drawn just now: 0 the left, 1 the right.
func hand(k: int) -> Vector3:
	return (doll.visuals[Pose.FA_L + k] as Node3D).transform * Vector3(0, -(rig.fore + 0.02), 0)

## Where an eye is drawn just now.
func eye_point(left: bool) -> Vector3:
	return (doll.visuals[Pose.HEAD] as Node3D).transform * (rig.eyes + Vector3(0.055 if left else -0.055, 0, 0))

## The way the body is turned.
func facing() -> Vector3:
	return Vector3(sin(yaw), 0, cos(yaw))

## World transforms the body should be pulled toward.
func _targets(_h: float) -> Array:
	var root := Transform3D(Basis(Vector3.UP, yaw), pos)
	var out := Pose.targets(rig, _pose(root))
	for i in out.size():
		out[i] = root * (out[i] as Transform3D)
	return out

func _pose(root: Transform3D) -> Dictionary:
	var p := Pose.rest(rig)
	var t := _t
	# Breathing and a lazy sway.
	p.waist.y += sin(t * 2.2) * 0.004
	p.torso.z = sin(t * 0.9) * 0.025
	p.hips.z = sin(t * 0.9) * 0.012
	p.hands[0].y += sin(t * 2.2 - 0.6) * 0.006
	p.hands[1].y += sin(t * 2.2 - 0.9) * 0.006

	if _walk > 0.0:
		var sw := sin(_phase)
		var cw := cos(_phase)
		var w := Pose.rest(rig)
		var slump := 0.22 if mode == "leave" and not happy else 0.0
		w.waist = Vector3(0, rig.waist - 0.028 + absf(cw) * 0.022, 0)
		w.torso = Vector3(0.11 + slump, sw * 0.13, cw * 0.05)
		w.hips = Vector3(0.03, -sw * 0.08, cw * 0.03)
		w.head = Vector3(slump * 1.4, 0, -cw * 0.04)
		w.hands[0] = Vector3(0.225, 0.37 + cw * 0.012 - slump * 0.1, 0.02 - sw * 0.14)
		w.hands[1] = Vector3(-0.225, 0.37 - cw * 0.012 - slump * 0.1, 0.02 + sw * 0.14)
		w.feet[0] = Vector3(0.085, rig.ankle + maxf(0.0, cw) * 0.075, sw * 0.1)
		w.feet[1] = Vector3(-0.085, rig.ankle + maxf(0.0, -cw) * 0.075, -sw * 0.1)
		if running():
			# Leaning into it, elbows pumping, knees up.
			w.torso = Vector3(0.26, sw * 0.2, cw * 0.04)
			w.hands[0] = Vector3(0.22, 0.47 - sw * 0.06, 0.07 - sw * 0.14)
			w.hands[1] = Vector3(-0.22, 0.47 + sw * 0.06, 0.07 + sw * 0.14)
			w.feet[0] = Vector3(0.085, rig.ankle + maxf(0.0, cw) * 0.12, sw * 0.14)
			w.feet[1] = Vector3(-0.085, rig.ankle + maxf(0.0, -cw) * 0.12, -sw * 0.14)
		p = Pose.mix(p, w, _walk)

	if table > 0.0 and _walk <= 0.0:
		p.hands[0] = Vector3(0.14, table + 0.04 + sin(t * 2.2) * 0.004, 0.2)
		p.hands[1] = Vector3(-0.14, table + 0.04 + sin(t * 2.2 - 0.5) * 0.004, 0.2)

	if _sit > 0.0:
		var s := p.duplicate(true)
		s.waist = Vector3(0, 0.282, -0.02)
		s.torso = Vector3(-0.05, 0, sin(t * 0.9) * 0.02)
		s.hips = Vector3.ZERO
		s.feet[0] = Vector3(0.1, rig.ankle, 0.2)
		s.feet[1] = Vector3(-0.1, rig.ankle, 0.2)
		# Donut in the left hand, coffee in the right: each in the lap until it goes to the mouth.
		s.hands[0] = Vector3(0.14, 0.39, 0.18).lerp(Vector3(0.05, 0.59, 0.2), _bite)
		s.hands[1] = Vector3(-0.14, 0.4, 0.18).lerp(Vector3(-0.05, 0.6, 0.19), _sip)
		s.elbows[0] = Vector3(1, -0.8, -0.2)
		s.elbows[1] = Vector3(-1, -0.8, -0.2)
		s.head.x += 0.1 * maxf(_sip, _bite)
		p = Pose.mix(p, s, _sit)

	# Where the head turns: the emotes below add to it.
	var gaze := Vector2.ZERO    # pitch, yaw
	if look_point != null and _walk < 0.5:
		var local := root.affine_inverse() * (look_point as Vector3) - Vector3(0, 0.75, 0)
		gaze.y = clampf(atan2(local.x, local.z), -0.85, 0.85)
		gaze.x = clampf(-atan2(local.y, Vector2(local.x, local.z).length()), -0.35, 0.4)
	p.head.x += gaze.x
	p.head.y += gaze.y
	p.torso.y += gaze.y * 0.15

	if talk > 0.0:
		p.head.x += sin(t * 8.5) * 0.07
		p.head.z += sin(t * 3.7) * 0.07
		if emote == "" and _walk < 0.5:
			p.hands[1] = Vector3(-0.2 + sin(t * 4.0) * 0.03, 0.47 + sin(t * 5.5) * 0.035, 0.17)
			p.elbows[1] = Vector3(-1, -0.7, -0.3)

	if emote != "":
		var length: float = EMOTE_TIME[emote]
		var weight := smoothstep(0.0, 0.32, _emote_t) * smoothstep(0.0, 0.35, length - _emote_t)
		p = Pose.mix(p, _emote_pose(p, _emote_t), weight)

	if _lean > 0.0:
		p.waist.z += _lean * 0.1
		p.waist.y -= _lean * 0.012
		p.torso.x += _lean * 0.3
		p.head.x -= _lean * 0.08
		p.feet[0].z += _lean * 0.06
		p.feet[1].z += _lean * 0.02
	for k in 2:
		if _reach_w[k] > 0.0:
			var to: Vector3 = root.affine_inverse() * (_reach_to[k] as Vector3)
			p.hands[k] = (p.hands[k] as Vector3).lerp(to, _reach_w[k])
			p.elbows[k] = (p.elbows[k] as Vector3).lerp(Vector3(1.0 if k == 0 else -1.0, -0.7, -0.35), _reach_w[k])

	# A hand with a bag in it stays down and a little out from the hip; the free hand does the waving.
	if doll != null and doll.held_body != null:
		if emote == "wave":
			p.hands[0] = Vector3(-(p.hands[1] as Vector3).x, (p.hands[1] as Vector3).y, (p.hands[1] as Vector3).z)
			p.elbows[0] = Vector3(-(p.elbows[1] as Vector3).x, (p.elbows[1] as Vector3).y, (p.elbows[1] as Vector3).z)
		p.hands[1] = Vector3(-0.26, 0.36 + sin(t * 2.2) * 0.005, 0.03 + sin(_phase) * 0.06 * _walk)
		p.elbows[1] = Vector3(-0.6, -0.4, -1.0)
	return p

func _emote_pose(base: Dictionary, e: float) -> Dictionary:
	var p := base.duplicate(true)
	var floor_y: float = rig.ankle
	match emote:
		"wave":
			p.hands[1] = Vector3(-0.34 + sin(e * 13.0) * 0.07, 0.75, 0.07)
			p.elbows[1] = Vector3(-1, -0.6, -0.2)
			p.head.z += 0.12
			p.torso.z -= 0.04
		"happy", "cheer":
			var hop := absf(sin(e * 8.0)) * 0.075
			var flap := sin(e * 16.0) * 0.03
			p.waist.y += hop
			p.hands[0] = Vector3(0.33 + flap, 0.76 + hop, 0.06)
			p.hands[1] = Vector3(-0.33 - flap, 0.76 + hop, 0.06)
			p.elbows[0] = Vector3(1, -0.4, -0.2)
			p.elbows[1] = Vector3(-1, -0.4, -0.2)
			p.feet[0] = Vector3(0.1, floor_y + hop * 0.9, 0)
			p.feet[1] = Vector3(-0.1, floor_y + hop * 0.9, 0)
			p.head.x -= 0.18
			p.head.z += sin(e * 8.0) * 0.12
			p.torso.x = -0.04
		"sad":
			p.waist.y -= 0.02
			p.torso.x = 0.3
			p.head.x += 0.45
			p.head.z += sin(e * 2.4) * 0.06
			p.hands[0] = Vector3(0.16, 0.29, 0.1)
			p.hands[1] = Vector3(-0.16, 0.29, 0.1)
		"angry":
			p.torso.x = 0.17
			p.head.y += sin(e * 19.0) * 0.32
			p.head.x += 0.12
			var shake := sin(e * 24.0) * 0.022
			p.hands[0] = Vector3(0.27, 0.43 + shake, 0.13)
			p.hands[1] = Vector3(-0.27, 0.43 - shake, 0.13)
			p.elbows[0] = Vector3(1, 0, -0.5)
			p.elbows[1] = Vector3(-1, 0, -0.5)
			p.feet[1] = Vector3(-0.11, floor_y + maxf(0.0, sin(e * 11.0)) * 0.085, 0.02)
		"think":
			p.hands[1] = Vector3(-0.055, 0.6, 0.2 + sin(e * 5.0) * 0.008)
			p.elbows[1] = Vector3(-0.5, -1, 0.3)
			p.hands[0] = Vector3(0.02, 0.45, 0.17)
			p.elbows[0] = Vector3(1, -0.6, 0.2)
			p.head.z += 0.2
			p.head.x -= 0.12
		"nod":
			p.head.x += sin(e * 11.0) * 0.3
		"tap":
			# Both hands busy at the keys, one after the other.
			p.torso.x = 0.14
			p.hands[0] = Vector3(0.11, 0.46 + maxf(0.0, sin(e * 14.0)) * 0.05, 0.27)
			p.hands[1] = Vector3(-0.11, 0.46 + maxf(0.0, -sin(e * 14.0)) * 0.05, 0.27)
			p.head.x += 0.16
		"inspect":
			# A stone held up to the eye and turned this way and that.
			p.hands[0] = Vector3(0.04, 0.54 + sin(e * 3.0) * 0.012, 0.23)
			p.hands[1] = Vector3(-0.06, 0.62 + sin(e * 4.0) * 0.01, 0.22)
			p.elbows[0] = Vector3(1, -0.8, 0.2)
			p.elbows[1] = Vector3(-1, -0.8, 0.2)
			p.head.x += 0.16
			p.head.z += sin(e * 2.6) * 0.16
		"grind":
			# Leaning over the wheel, easing the stone round on it.
			p.torso.x = 0.2
			p.hands[0] = Vector3(0.07 + sin(e * 7.0) * 0.022, table + 0.07, 0.27 + cos(e * 7.0) * 0.016)
			p.hands[1] = Vector3(-0.07 + sin(e * 7.0) * 0.022, table + 0.065, 0.27 + cos(e * 7.0) * 0.016)
			p.head.x += 0.24
		"reach":
			p.torso.x = 0.22
			p.hands[1] = Vector3(-0.09, 0.57, 0.33)
			p.elbows[1] = Vector3(-1, -0.6, 0)
			p.head.x += 0.22
		"shrug":
			p.hands[0] = Vector3(0.33, 0.5, 0.11)
			p.hands[1] = Vector3(-0.33, 0.5, 0.11)
			p.elbows[0] = Vector3(0.4, -1, -0.2)
			p.elbows[1] = Vector3(-0.4, -1, -0.2)
			p.waist.y += 0.01
			p.head.z += 0.22
	return p
