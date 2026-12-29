extends RefCounted
## The cabochon. It has no facets: one skin of points that starts as a lumpy rough pebble inside the
## crystal's shape and is drawn in, a quarter at a time, onto a smooth dome. Faces are in geo.gd's form,
## with extras for smooth shading: {p, n, tag, tone, vn: a normal per corner,
## g: how smooth per corner (0 rough .. 1), m: the rough skin's mottling per corner, -1 .. 1,
## w: how spoiled per corner, 0 clean .. 1}.

const Geo = preload("res://cut/geo.gd")

const PASSES := 4
const AROUND := 36
## Rings of points, in degrees up from the girdle.
const RINGS := [90.0, 74.0, 59.0, 45.0, 32.0, 20.0, 10.0, 2.0, -12.0, -32.0, -60.0, -90.0]
const WIDE := 1.16     # half length
const HIGH := 0.74     # the dome above the girdle
const DEEP := 0.9      # half width
const BACK := 0.22     # the flat back below it

## Where a point of the finished dome sits.
static func point(el: float, az: float) -> Vector3:
	if el >= 0.0:
		return Vector3(WIDE * cos(el) * cos(az), HIGH * sin(el), DEEP * cos(el) * sin(az))
	# A nearly flat back with a rounded edge.
	var k := pow(maxf(0.0, cos(el)), 0.4)
	return Vector3(WIDE * k * cos(az), -BACK * pow(-sin(el), 0.55), DEEP * k * sin(az))

## The finished dome's points, ring by ring.
static func finished_points() -> PackedVector3Array:
	var out := PackedVector3Array()
	for ring in RINGS:
		for j in AROUND:
			out.append(point(deg_to_rad(ring), j * TAU / AROUND))
	return out

## Which way the middle of a pass faces.
static func angle(i: int) -> float:
	return PI / 2.0 + i * TAU / PASSES

## How much of pass i a point at this place takes: the four quarters blend into each other, and all of
## them share the crown, so the top comes smooth a little at each pass.
static func share(i: int, el: float, az: float) -> float:
	var blend := 0.16
	var w := clampf((PI / PASSES + blend - absf(angle_difference(az, angle(i)))) / (2.0 * blend), 0.0, 1.0)
	return lerpf(w, 1.0 / PASSES, smoothstep(deg_to_rad(35.0), deg_to_rad(80.0), el))

## A smooth, repeatable unevenness over the stone, -1 .. 1.
static func noise(v: Vector3, shift := 0.0) -> float:
	return (sin(v.x * 6.3 + v.y * 2.1 + shift) + sin(v.y * 7.7 - v.z * 3.4 + shift * 2.0) + sin(v.z * 8.9 + v.x * 4.2 + shift * 3.0)) / 3.0

## Where the rough skin lies, along the way to each point of the dome: {points}.
static func on_rough(rough: Array) -> Dictionary:
	var finished := finished_points()
	var points := PackedVector3Array()
	for v in finished:
		var dir := v.normalized()
		var best := 1e9
		for f in rough:
			var along: float = f.n.dot(dir)
			if along > 0.001:
				best = minf(best, f.n.dot(f.p[0]) / along)
		# Knobbly, the way a pebble of rough is.
		points.append(dir * best * (1.0 + 0.055 * noise(dir * 1.3, 1.7) + 0.025 * noise(dir * 2.9, 4.0)))
	return {"points": points}

## The stone after these passes. work[i]: {a: how far ground 0..1, dent: ground too deep, skew: crooked}.
## A spoiled pass also has wear (0..1: it leaves the skin lumpy and clouded) and pits: [{dir, deep}] knocked out.
static func faces(base: Dictionary, work: Array) -> Array:
	var pits := []
	for pass_done in work:
		pits.append_array(pass_done.get("pits", []))
	var finished := finished_points()
	var at := PackedVector3Array()
	var smooth := PackedFloat32Array()
	var worn := PackedFloat32Array()
	var i := 0
	for ring in RINGS:
		var el := deg_to_rad(ring)
		for j in AROUND:
			var az := j * TAU / AROUND
			var start: Vector3 = base.points[i]
			var goal: Vector3 = finished[i]
			var pos := start
			var g := 0.0
			var spoiled := 0.0
			for k in work.size():
				var w := share(k, el, az)
				var a: float = work[k].a
				if w <= 0.0 or a <= 0.0:
					continue
				var to := goal * (1.0 - float(work[k].dent))
				to.y += float(work[k].skew) * goal.x
				pos += (to - start) * w * a
				g += w * a
				var wear: float = work[k].get("wear", 0.0)
				if wear > 0.0:
					spoiled += w * wear
					pos *= 1.0 + 0.11 * w * wear * a * noise(goal * 1.5, k * 2.3)
			for pit in pits:
				var off: float = goal.normalized().angle_to(pit.dir)
				if off < 0.42:
					pos *= 1.0 - float(pit.deep) * (1.0 - off / 0.42)
					g = minf(g, 0.25 + off)
			at.append(pos)
			smooth.append(g)
			worn.append(minf(1.0, spoiled))
			i += 1
	var rows := RINGS.size()
	var quads := []
	for r in rows - 1:
		for j in AROUND:
			var k := (j + 1) % AROUND
			var ids: Array
			if r == 0:
				ids = [j, AROUND + k, AROUND + j]
			elif r == rows - 2:
				ids = [r * AROUND + j, r * AROUND + k, (r + 1) * AROUND + j]
			else:
				ids = [r * AROUND + j, r * AROUND + k, (r + 1) * AROUND + k, (r + 1) * AROUND + j]
			quads.append([ids, r, j])
	var normals := PackedVector3Array()
	normals.resize(at.size())
	var flat := PackedVector3Array()
	for q in quads:
		var ids: Array = q[0]
		var mid := Vector3.ZERO
		for id in ids:
			mid += at[id]
		mid /= ids.size()
		var n: Vector3 = (at[ids[ids.size() - 1]] - at[ids[0]]).cross(at[ids[1]] - at[ids[0]]) if ids.size() == 3 \
			else (at[ids[2]] - at[ids[0]]).cross(at[ids[3]] - at[ids[1]])
		if n.dot(mid) < 0.0:
			n = -n
		flat.append(n.normalized())
		for id in ids:
			normals[id] += n
	# The pole is one point written many times.
	for pole in [0, rows - 1]:
		var sum := Vector3.ZERO
		for j in AROUND:
			sum += normals[pole * AROUND + j]
		for j in AROUND:
			normals[pole * AROUND + j] = sum
	for v in normals.size():
		normals[v] = normals[v].normalized()
	var out := []
	for qi in quads.size():
		var q: Array = quads[qi]
		var ids: Array = q[0]
		var p := PackedVector3Array()
		var vn := PackedVector3Array()
		var vg := PackedFloat32Array()
		var vw := PackedFloat32Array()
		var total := 0.0
		var vm := PackedFloat32Array()
		var centre := Vector3.ZERO
		for id in ids:
			centre += finished[id]
		var chipped := pits.any(func(pit): return centre.normalized().angle_to(pit.dir) < 0.27)
		for id in ids:
			p.append(at[id])
			vn.append(normals[id])
			vg.append(smooth[id])
			vw.append(worn[id])
			vm.append(noise(finished[id] * 1.7, 0.4))
			total += smooth[id]
		out.append({"p": p, "n": flat[qi], "tag": Geo.ROUGH if total / ids.size() < 0.97 else Geo.CUT,
			"tone": fposmod(q[1] * 0.381966 + q[2] * 0.618034, 1.0), "vn": vn, "g": vg, "m": vm, "w": vw,
			"ring": q[1], "around": q[2], "chip": chipped})
	return out
