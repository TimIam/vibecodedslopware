extends RefCounted
## Turns "where the hands and feet should be" into target transforms for the eleven body segments,
## in the character's own frame (metres, +Z forward, +X its left). The physics pulls toward these.

const Assets = preload("res://shop/assets.gd")

enum { HIPS, TORSO, HEAD, UA_L, UA_R, FA_L, FA_R, TH_L, TH_R, SH_L, SH_R }
const COUNT := 11
const PARENT := [-1, 0, 1, 1, 1, 3, 4, 0, 0, 7, 8]

## The golfer's joints, from golfer.json when it is there.
static func rig() -> Dictionary:
	var g := Assets.golfer()
	var lengths: Dictionary = g.get("lengths", {})
	return {
		"upper": float(lengths.get("upper_arm", 0.16)), "fore": float(lengths.get("forearm", 0.14)),
		"thigh": float(lengths.get("thigh", 0.13)), "shin": float(lengths.get("shin", 0.12)),
		"ankle": float(g.get("ankle_height", 0.06)), "waist": float(g.get("waist_height_standing", 0.37)),
		"neck": Assets.vec(g.get("neck"), Vector3(0, 0.27, 0)),
		"eyes": Assets.vec(g.get("eyes"), Vector3(0, 0.18, 0.1694)),
		"shoulders": [Assets.vec(g.get("shoulder_l"), Vector3(0.175, 0.24, 0)), Assets.vec(g.get("shoulder_r"), Vector3(-0.175, 0.24, 0))],
		"hips": [Assets.vec(g.get("hip_l"), Vector3(0.075, -0.06, 0)), Assets.vec(g.get("hip_r"), Vector3(-0.075, -0.06, 0))],
	}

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
