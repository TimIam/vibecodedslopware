extends RefCounted
## The people of Aisle of the Damned (assets/cast/, brought over by tools/bring.mjs), worn by the
## ragdoll: rig() reads one's own joints for pose.gd, wear() stands the model up, and follow() puts
## its bones where the physics bodies are.

const Assets = preload("res://shop/assets.gd")
const SEGMENTS := ["hips", "chest", "neck", "upperarm_L", "upperarm_R", "forearm_L", "forearm_R", "thigh_L", "thigh_R", "shin_L", "shin_R"]
const DEFAULT := "customer_villager"
## How tall the top of the neck stands. The MMO's people run from fae to Tuskling; here the counters
## fit one height, so the difference is kept but squeezed.
const NECK := 0.86
const SQUEEZE := 0.45

static var _rigs := {}

static func _skeleton(node: Node) -> Skeleton3D:
	if node is Skeleton3D:
		return node
	for child in node.get_children():
		var found := _skeleton(child)
		if found != null:
			return found
	return null

static func model_of(look: Dictionary) -> String:
	var model: String = look.get("model", DEFAULT)
	return model if Assets.template("cast/" + model) != null else DEFAULT

## Lengths and joints in metres, in the figure's own frame (+Z forward, +X its left).
static func rig(model: String) -> Dictionary:
	if _rigs.has(model):
		return _rigs[model]
	var root := Assets.template("cast/" + model)
	var sk := _skeleton(root)
	var at := func(bone: String) -> Vector3: return sk.get_bone_global_rest(sk.find_bone(bone)).origin
	var head: float = at.call("head").y
	var s := NECK * pow(head / 1.5, SQUEEZE) / head
	var hips: Vector3 = at.call("hips") * s
	var off := func(bone: String) -> Vector3: return at.call(bone) * s - hips
	var span := func(a: String, b: String) -> float: return (at.call(a) as Vector3).distance_to(at.call(b)) * s
	var top := 0.0
	for mi in Assets.meshes(root):
		top = maxf(top, mi.mesh.get_aabb().end.y * s)
	var r := {
		"model": model, "scale": s, "waist": hips.y, "neck": off.call("neck"),
		"shoulders": [off.call("upperarm_L"), off.call("upperarm_R")], "hips": [off.call("thigh_L"), off.call("thigh_R")],
		"upper": span.call("upperarm_L", "forearm_L"), "fore": span.call("forearm_L", "hand_L"),
		"thigh": span.call("thigh_L", "shin_L"), "shin": span.call("shin_L", "foot_L"),
		"ankle": at.call("foot_L").y * s, "top": top - hips.y - (off.call("neck") as Vector3).y,
	}
	_rigs[model] = r
	return r

static func forget() -> void:
	_rigs.clear()

## The model itself, its bones ready to follow. {node, skeleton, bones, rest}
static func wear(holder: Node3D, r: Dictionary) -> Dictionary:
	var node: Node3D = Assets.template("cast/" + str(r.model)).duplicate()
	holder.add_child(node)
	node.scale = Vector3.ONE * float(r.scale)
	Assets.lit(node)
	var sk := _skeleton(node)
	var out := {"node": node, "skeleton": sk, "bones": {}, "rest": {}, "parent": {}}
	for bone in ["root", "hips", "spine", "chest", "neck", "head", "upperarm_L", "upperarm_R", "forearm_L", "forearm_R",
			"hand_L", "hand_R", "thigh_L", "thigh_R", "shin_L", "shin_R", "foot_L", "foot_R", "skirt_F", "skirt_B"]:
		var i := sk.find_bone(bone)
		if i >= 0:
			out.bones[bone] = i
			out.rest[bone] = sk.get_bone_global_rest(i)
			var up := sk.get_bone_parent(i)
			out.parent[bone] = sk.get_bone_name(up) if up >= 0 else ""
	return out

## v: the transforms doll.gd draws by: eleven segments, then the two feet.
static func follow(worn: Dictionary, r: Dictionary, v: Array) -> void:
	var s: float = r.scale
	var world := {}
	var hips: Transform3D = v[0]
	var torso: Transform3D = v[1]
	var head: Transform3D = v[2]
	var rest: Dictionary = worn.rest
	var base: Vector3 = (rest.hips as Transform3D).origin
	world["hips"] = hips
	# The trunk bends in the middle: the belly goes half way, the chest all of it.
	var half := Basis(hips.basis.get_rotation_quaternion().slerp(torso.basis.get_rotation_quaternion(), 0.5))
	world["spine"] = Transform3D(half, hips.origin + half * (((rest.spine as Transform3D).origin - base) * s))
	world["chest"] = Transform3D(torso.basis, torso.origin + torso.basis * (((rest.chest as Transform3D).origin - base) * s))
	var nod := Basis(torso.basis.get_rotation_quaternion().slerp(head.basis.get_rotation_quaternion(), 0.5))
	world["neck"] = Transform3D(nod, head.origin)
	world["head"] = Transform3D(head.basis, head.origin + nod * (((rest.head as Transform3D).origin - (rest.neck as Transform3D).origin) * s))
	for k in 2:
		var side := "_L" if k == 0 else "_R"
		var fore: Transform3D = v[5 + k]
		world["upperarm" + side] = v[3 + k]
		world["forearm" + side] = fore
		world["hand" + side] = Transform3D(fore.basis, fore * Vector3(0, -float(r.fore), 0))
		world["thigh" + side] = v[7 + k]
		world["shin" + side] = v[9 + k]
		world["foot" + side] = v[11 + k]
	if worn.bones.has("skirt_F"):
		# The front of a skirt rides on whichever leg is further forward, the back on the other.
		var swing := []
		for k in 2:
			var down: Vector3 = hips.basis.inverse() * ((v[7 + k] as Transform3D).basis * Vector3.DOWN)
			swing.append(atan2(down.z, -down.y))
		for part in [["skirt_F", maxf(0.0, maxf(swing[0], swing[1]))], ["skirt_B", minf(0.0, minf(swing[0], swing[1]))]]:
			var turn: Basis = hips.basis * Basis(Vector3.RIGHT, -float(part[1]) * 0.9)
			world[part[0]] = Transform3D(turn, hips.origin + hips.basis * (((rest[part[0]] as Transform3D).origin - base) * s))
	var sk: Skeleton3D = worn.skeleton
	var now := {}    # bone -> its transform in skeleton space, unscaled
	if worn.bones.has("root"):
		now["root"] = rest.root
	for bone in worn.bones:
		if bone == "root" or not world.has(bone):
			continue
		var w: Transform3D = world[bone]
		var here := Transform3D(w.basis * (rest[bone] as Transform3D).basis, w.origin / s)
		now[bone] = here
		var up: String = worn.parent[bone]
		var local: Transform3D = (now[up] as Transform3D).affine_inverse() * here if now.has(up) else here
		var i: int = worn.bones[bone]
		sk.set_bone_pose_position(i, local.origin)
		sk.set_bone_pose_rotation(i, local.basis.get_rotation_quaternion())
