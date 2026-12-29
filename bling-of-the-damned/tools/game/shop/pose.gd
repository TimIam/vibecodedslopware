extends RefCounted
## Turns "where the hands and feet should be" into target transforms for the eleven body segments,
## in the character's own frame (metres, +Z forward, +X its left). The physics pulls toward these.

enum { HIPS, TORSO, HEAD, UA_L, UA_R, FA_L, FA_R, TH_L, TH_R, SH_L, SH_R }
const COUNT := 11
const PARENT := [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8]

## The poses in person.gd are written for a figure of this build; fit() moves them to anybody's.
const DRAWN := {"shoulder": Vector3(0.175, 0.61, 0), "arm": 0.3, "leg": 0.25, "foot": 0.09, "sit": 0.088}

## A pose's hands and feet, moved from the figure they were written for to one built like r.
## sit: 0 standing, 1 on a chair (which lowers a long-legged one further).
static func fit(r: Dictionary, p: Dictionary, sit := 0.0) -> void:
	var drop: float = r.waist - p.waist.y
	var from: float = DRAWN.shoulder.y - drop + sit * (drop - DRAWN.sit)
	var reach := arm_ratio(r)
	var stride := leg_ratio(r)
	for k in 2:
		var side := 1.0 if k == 0 else -1.0
		var shoulder: Vector3 = r.shoulders[k]
		var h: Vector3 = p.hands[k]
		# Hands that meet still meet; hands held out go out as far as the shoulders do.
		var out := (absf(shoulder.x) - DRAWN.shoulder.x) * smoothstep(0.08, 0.2, h.x * side)
		p.hands[k] = Vector3(h.x + side * out, p.waist.y + shoulder.y + (h.y - from) * reach, h.z * reach)
		var f: Vector3 = p.feet[k]
		p.feet[k] = Vector3(f.x + side * (absf((r.hips[k] as Vector3).x) - DRAWN.foot + 0.015),
			r.ankle + (f.y - r.ankle) * lerpf(1.0, stride, 0.5), f.z * lerpf(1.0, stride, 0.6))

static func arm_ratio(r: Dictionary) -> float:
	return (float(r.upper) + float(r.fore)) / DRAWN.arm

static func leg_ratio(r: Dictionary) -> float:
	return (float(r.thigh) + float(r.shin)) / DRAWN.leg

## What height to write in a pose for a hand to end up this far from the floor.
static func height(r: Dictionary, metres: float) -> float:
	return DRAWN.shoulder.y + (metres - r.waist - (r.shoulders[0] as Vector3).y) / arm_ratio(r)

## Two-bone reach from a toward t, bending toward pole. Returns [middle joint, end].
static func ik(a: Vector3, t: Vector3, l1: float, l2: float, pole: Vector3) -> Array:
	var d := t - a
	var dist := d.length()
	var dir := d / dist if dist > 0.0001 else Vector3.DOWN
	dist = clampf(dist, absf(l1 - l2) + 0.003, (l1 + l2) * 0.999)
	var x := (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
	var h := sqrt(maxf(0.0, l1 * l1 - x * x))
	var side := pole - dir * pole.dot(dir)
	side = side.normalized() if side.length() > 0.001 else dir.cross(Vector3.RIGHT).normalized()
	var middle := a + dir * x + side * h
	return [middle, a + dir * dist]

## A basis whose -Y runs along dir: how a limb segment hangs.
static func aim(dir: Vector3) -> Basis:
	return Basis(Quaternion(Vector3.DOWN, dir.normalized()))

## p: {waist, hips: euler, torso: euler, head: euler, hands: [l, r], elbows: [pole, pole], feet: [l, r]}
## Euler is (pitch forward, yaw, roll).
static func targets(r: Dictionary, p: Dictionary) -> Array:
	var out := []
	out.resize(COUNT)
	var waist: Vector3 = p.waist
	var hq := Basis.from_euler(p.hips, EULER_ORDER_YXZ)
	var tq := Basis.from_euler(p.torso, EULER_ORDER_YXZ)
	out[HIPS] = Transform3D(hq, waist)
	out[TORSO] = Transform3D(tq, waist)
	out[HEAD] = Transform3D(Basis.from_euler(p.head, EULER_ORDER_YXZ), waist + tq * r.neck)
	for k in 2:
		var shoulder: Vector3 = waist + tq * r.shoulders[k]
		var arm := ik(shoulder, p.hands[k], r.upper, r.fore, p.elbows[k])
		out[UA_L + k] = Transform3D(aim(arm[0] - shoulder), shoulder)
		out[FA_L + k] = Transform3D(aim(arm[1] - arm[0]), arm[0])
		var hip: Vector3 = waist + hq * r.hips[k]
		var leg := ik(hip, p.feet[k], r.thigh, r.shin, Vector3(0.25 if k == 0 else -0.25, 0, 1))
		out[TH_L + k] = Transform3D(aim(leg[0] - hip), hip)
		out[SH_L + k] = Transform3D(aim(leg[1] - leg[0]), leg[0])
	return out

## The standing pose everything else is made from.
static func rest(r: Dictionary) -> Dictionary:
	return {
		"waist": Vector3(0, r.waist - 0.008, 0),
		"hips": Vector3.ZERO, "torso": Vector3(0.04, 0, 0), "head": Vector3.ZERO,
		"hands": [Vector3(0.225, 0.345, 0.035), Vector3(-0.225, 0.345, 0.035)],
		"elbows": [Vector3(0.6, -0.4, -1.0), Vector3(-0.6, -0.4, -1.0)],
		"feet": [Vector3(0.09, r.ankle, 0.0), Vector3(-0.09, r.ankle, 0.0)],
	}

## Blend two poses (w = 0 gives a, 1 gives b).
static func mix(a: Dictionary, b: Dictionary, w: float) -> Dictionary:
	if w <= 0.0:
		return a
	var out := {}
	for key in ["waist", "hips", "torso", "head"]:
		out[key] = (a[key] as Vector3).lerp(b[key], w)
	for key in ["hands", "elbows", "feet"]:
		out[key] = [(a[key][0] as Vector3).lerp(b[key][0], w), (a[key][1] as Vector3).lerp(b[key][1], w)]
	return out
