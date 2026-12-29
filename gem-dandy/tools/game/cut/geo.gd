extends RefCounted
## Geometry for the cutting desk: a convex stone held as flat faces, ground away one plane at a time.
## The rough lump, every half-ground facet and the finished jewel are all the same kind of list, so the
## stone on the screen is really the lump with those planes taken off it.
##
## A face is {p: PackedVector3Array (in order), n: Vector3 (outward), tag: int, tone: float 0..1,
## wear: float 0 clean .. 1 ruined}.

const GemMesh = preload("res://inspect/gem_mesh.gd")

const ROUGH := 0
const CUT := 1
const BREAK := 4       # a fresh, pale break
const EPS := 0.0005

## The finished shape of a faceted cut as planes [{n, d}]: a point is inside when n . p <= d.
## (The cabochon has no flats at all: it is dome.gd.)
static func planes_for(cut: String) -> Array:
	var out := []
	for f in GemMesh.cut(cut).facets:
		out.append({"n": f.normal, "d": float(f.normal.dot(f.center))})
	return out

static func _block(size: float) -> Array:
	var faces := []
	for axis in 3:
		for side in [-1.0, 1.0]:
			var n := Vector3.ZERO
			n[axis] = side
			var u := Vector3.ZERO
			u[(axis + 1) % 3] = size
			var v := Vector3.ZERO
			v[(axis + 2) % 3] = size
			var c := n * size
			faces.append({"p": PackedVector3Array([c - u - v, c + u - v, c + u + v, c - u + v]),
				"n": n, "tag": ROUGH, "tone": 0.5})
	return faces

## A rough crystal of this habit ("diamond", "corundum", "emerald" or "glass") that holds the whole
## finished shape (verts) inside it: {faces, axis: the way the crystal grew}.
static func rough(verts: PackedVector3Array, habit: String, rng: RandomNumberGenerator) -> Dictionary:
	var axis := Vector3(1.0, 0.42 + rng.randf_range(-0.12, 0.12), rng.randf_range(-0.15, 0.25)).normalized()
	var u := axis.cross(Vector3.UP).normalized()
	var w := axis.cross(u)
	var planes := []        # [n, least distance from the middle, margin from, margin to]
	match habit:
		"diamond":
			# An octahedron, tipped a little.
			var turn := Basis(Vector3.UP, rng.randf_range(0.3, 1.2)) * Basis(Vector3.RIGHT, rng.randf_range(-0.3, 0.3))
			for i in 8:
				var n := Vector3(1 if i & 1 else -1, 1 if i & 2 else -1, 1 if i & 4 else -1).normalized()
				planes.append([turn * n, 0.78, 0.05, 0.16])
		"corundum":
			# A six-sided barrel with blunt pointed ends.
			for k in 6:
				var side := u * cos(k * TAU / 6.0) + w * sin(k * TAU / 6.0)
				planes.append([side, 0.66, 0.04, 0.14])
				for end in [-1.0, 1.0]:
					planes.append([(side * 0.77 + axis * end * 0.64).normalized(), 0.84, 0.05, 0.14])
			for end in [-1.0, 1.0]:
				planes.append([axis * end, 0.0, 0.3, 0.45])
		"emerald":
			# A six-sided prism with flat ends and small bevels.
			for k in 6:
				var side := u * cos(k * TAU / 6.0) + w * sin(k * TAU / 6.0)
				planes.append([side, 0.68, 0.04, 0.12])
				for end in [-1.0, 1.0]:
					planes.append([(side * 0.5 + axis * end * 0.86).normalized(), 0.0, 0.14, 0.24])
			for end in [-1.0, 1.0]:
				planes.append([axis * end, 0.0, 0.1, 0.22])
		_:
			# A plain lump: spread round a ball (golden spiral), then jostled.
			var count := 24
			for i in count:
				var y := 1.0 - 2.0 * (i + 0.5) / count
				var r := sqrt(maxf(0.0, 1.0 - y * y))
				var n := Vector3(cos(i * 2.399963) * r, y, sin(i * 2.399963) * r)
				n += Vector3(rng.randf_range(-0.25, 0.25), rng.randf_range(-0.25, 0.25), rng.randf_range(-0.25, 0.25))
				planes.append([n.normalized(), 0.0, 0.07, 0.32])
	var faces := _block(2.6)
	for p in planes:
		var n: Vector3 = p[0]
		var far := maxf(_far(verts, n), p[1])
		faces = clip(faces, n, far + rng.randf_range(p[2], p[3]), ROUGH, rng.randf())
	# Knocks and chips, so no two stones are alike. Never into the jewel inside.
	for i in 8:
		var n := Vector3(rng.randf_range(-1, 1), rng.randf_range(-1, 1), rng.randf_range(-1, 1)).normalized()
		var d := maxf(reach(faces, n) - rng.randf_range(0.07, 0.19), _far(verts, n) + 0.04)
		if d < reach(faces, n) - 0.02:
			faces = clip(faces, n, d, ROUGH, rng.randf())
	return {"faces": faces, "axis": axis}

static func _far(verts: PackedVector3Array, n: Vector3) -> float:
	var best := -1e9
	for v in verts:
		best = maxf(best, n.dot(v))
	return best

## The finished stone on its own.
static func build(planes: Array) -> Array:
	var faces := _block(3.0)
	var index := 0
	for pl in planes:
		index += 1
		faces = clip(faces, pl.n, pl.d, CUT, fposmod(index * 0.618034, 1.0))
	return faces

## Grinds away everything beyond the plane; the flat that is left becomes a face.
static func clip(faces: Array, n: Vector3, d: float, tag: int, tone: float, wear := 0.0) -> Array:
	var out := []
	var cap := PackedVector3Array()
	var cut_any := false
	var flat_already := false
	for f in faces:
		var pts: PackedVector3Array = f.p
		var high := -1e9
		var low := 1e9
		var dist := PackedFloat32Array()
		dist.resize(pts.size())
		for i in pts.size():
			var x := n.dot(pts[i]) - d
			dist[i] = x
			high = maxf(high, x)
			low = minf(low, x)
		if high <= EPS:
			if low >= -EPS:
				flat_already = true
				out.append({"p": pts, "n": f.n, "tag": tag, "tone": tone, "wear": wear})
			else:
				out.append(f)
				for i in pts.size():
					if dist[i] >= -EPS:
						_add_point(cap, pts[i])
			continue
		cut_any = true
		var kept := PackedVector3Array()
		for i in pts.size():
			var j := (i + 1) % pts.size()
			var a := dist[i]
			var b := dist[j]
			if a <= EPS:
				_add_point(kept, pts[i])
				if a >= -EPS:
					_add_point(cap, pts[i])
			if (a < -EPS and b > EPS) or (a > EPS and b < -EPS):
				var x := pts[i].lerp(pts[j], a / (a - b))
				_add_point(kept, x)
				_add_point(cap, x)
		if kept.size() >= 3:
			out.append({"p": kept, "n": f.n, "tag": f.tag, "tone": f.tone, "wear": f.get("wear", 0.0)})
	if not cut_any:
		return out if flat_already else faces
	if not flat_already and cap.size() >= 3:
		out.append({"p": _in_order(cap, n), "n": n, "tag": tag, "tone": tone, "wear": wear})
	return out

static func _add_point(list: PackedVector3Array, p: Vector3) -> void:
	for q in list:
		if p.distance_squared_to(q) < 0.000001:
			return
	list.append(p)

static func _in_order(pts: PackedVector3Array, n: Vector3) -> PackedVector3Array:
	var mid := Vector3.ZERO
	for p in pts:
		mid += p
	mid /= pts.size()
	var t := (pts[0] - mid).normalized()
	var b := n.cross(t)
	var list := []
	for p in pts:
		list.append([atan2((p - mid).dot(b), (p - mid).dot(t)), p])
	list.sort_custom(func(x: Array, y: Array) -> bool: return x[0] < y[0])
	var out := PackedVector3Array()
	for e in list:
		out.append(e[1])
	return out

static func vertices(faces: Array) -> PackedVector3Array:
	var out := PackedVector3Array()
	for f in faces:
		out.append_array(f.p)
	return out

## How far the stone reaches in this direction.
static func reach(faces: Array, n: Vector3) -> float:
	var best := -1e9
	for f in faces:
		for p in f.p:
			best = maxf(best, n.dot(p))
	return best

## Splits the finished shape's planes into the player's facets: the flat top first (if it has one), then
## slices round the stone. Each group: {planes: [{n, d}], angle: the way the slice faces}.
static func groups(cut: String, count: int) -> Array:
	var top := []
	var rest := []
	for pl in planes_for(cut):
		if pl.n.y > 0.999:
			top.append(pl)
		else:
			rest.append(pl)
	var out := []
	if not top.is_empty():
		out.append({"planes": top, "angle": PI / 2.0, "top": true})
	var slices := count - out.size()
	var width := TAU / slices
	var bins := []
	for i in slices:
		bins.append([])
	for pl in rest:
		var a := atan2(pl.n.z, pl.n.x)
		bins[int(fposmod(a - PI / 2.0 + width * 0.5 + 0.01, TAU) / width) % slices].append(pl)
	for i in slices:
		out.append({"planes": bins[i], "angle": PI / 2.0 + i * width, "top": false})
	return out
