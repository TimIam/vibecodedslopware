extends SceneTree
## Does any hairstyle poke out through a hat?  node gem-dandy/tools/godot.mjs script res://shop/test_fit.gd
## Casts a ray from the middle of the head through every hair vertex: hair lying beyond the outside
## of the hat along that ray shows through it. (A visor or crown is open, so a bun may stand in it.) Checks what doll.gd really puts on for each pairing.

const CENTRE := Vector3(0, 0.18, 0)

func _initialize() -> void:
	var Assets = load("res://shop/assets.gd")
	var Doll = load("res://shop/doll.gd")
	var hats := ["hat_cap", "hat_bucket", "hat_beanie", "hat_viking", "hat_tophat", "hat_crown", "hat_visor"]
	var hairs := ["hair_bob", "hair_bun", "hair_long", "hair_curly", "hair_pony"]
	var bad := 0
	for hat_name in hats:
		var hat: Node3D = Assets.make("golfer", hat_name)
		if hat == null:
			continue
		var hat_faces := _faces(Assets, hat)
		for hair_name in hairs:
			var raw := _poke(Assets, hair_name, hat_faces)
			var under: Array = Doll.hair_under(hair_name, hat_name)
			var worn: String = under[0]
			var now := [0, 0.0] if worn == "" else _poke(Assets, worn, hat_faces, under[1])
			var fine: bool = now[0] <= 6
			if not fine:
				bad += 1
			print("  %s %-11s under %-11s as drawn: %4d points out, %.3f m   worn as %-10s %4d points out, %.3f m" % [
				"ok  " if fine else "FAIL", hair_name, hat_name, raw[0], raw[1], worn if worn != "" else "(none)", now[0], now[1]])
		hat.free()
	Assets.unload()
	print("fit: %s (%d pairings poke through)" % ["PASS" if bad == 0 else "FAIL", bad])
	quit(1 if bad > 0 else 0)

func _faces(Assets, node: Node3D) -> PackedVector3Array:
	var out := PackedVector3Array()
	for mi in Assets.meshes(node):
		var t: Transform3D = mi.transform
		var p: Node = mi.get_parent()
		if mi != node:
			while p != null and p != node:
				t = (p as Node3D).transform * t
				p = p.get_parent()
			t = node.transform * t
		out.append_array(t * mi.mesh.get_faces())
	return out

## [how many points show through, the deepest]
func _poke(Assets, hair_name: String, hat_faces: PackedVector3Array, tuck := 1.0) -> Array:
	var hair: Node3D = Assets.make("wardrobe", hair_name)
	if hair == null:
		return [0, 0.0]
	var seen := {}
	var count := 0
	var worst := 0.0
	for raw in _faces(Assets, hair):
		var v: Vector3 = CENTRE + (raw - CENTRE) * tuck
		var key: Vector3i = Vector3i((v * 160.0).round())
		if seen.has(key):
			continue
		seen[key] = true
		var dir: Vector3 = (v - CENTRE).normalized()
		var outer := -1.0
		for i in range(0, hat_faces.size(), 3):
			var hit = Geometry3D.ray_intersects_triangle(CENTRE, dir, hat_faces[i], hat_faces[i + 1], hat_faces[i + 2])
			if hit == null:
				hit = Geometry3D.ray_intersects_triangle(CENTRE, dir, hat_faces[i + 2], hat_faces[i + 1], hat_faces[i])
			if hit != null:
				outer = maxf(outer, CENTRE.distance_to(hit))
		if outer > 0.0:
			var poke := CENTRE.distance_to(v) - outer
			if poke > 0.006:
				count += 1
				worst = maxf(worst, poke)
	hair.free()
	return [count, worst]
