extends SceneTree
## Does everybody from the MMO fit the ragdoll?  node bling-of-the-damned/tools/godot.mjs script res://shop/test_cast.gd
## Every model named by the customers and the staff is there, has the bones that cast.gd drives, and stands on
## its feet at a height that suits the counters.

var bad := 0

func _ok(yes: bool, what: String, got := "") -> void:
	if not yes:
		bad += 1
		print("  FAIL  %s  %s" % [what, got])

func _initialize() -> void:
	var Assets = load("res://shop/assets.gd")
	var Cast = load("res://shop/cast.gd")
	var People = load("res://flow/people.gd")
	var Shop = load("res://shop/shop.gd")
	var models := ["staff_cashier"]
	for p in People.PEOPLE:
		_ok(p.has("model") and not models.has(p.model), "a face of their own", p.name)
		models.append(p.model)
	for m in Shop.STAFF_MODELS.values():
		if not models.has(m):
			models.append(m)
	for model in models:
		_ok(Cast.model_of({"model": model}) == model, "the file is there", model)
		var r: Dictionary = Cast.rig(model)
		var sk: Skeleton3D = Cast._skeleton(Assets.template("cast/" + model))
		for bone in Cast.SEGMENTS:
			_ok(sk.find_bone(bone) >= 0, "bone", "%s %s" % [model, bone])
		var neck: float = r.waist + r.neck.y
		var tall: float = neck + r.top
		var leg: float = r.thigh + r.shin + r.ankle
		print("  %-32s neck %.2f  top %.2f  leg %.2f  arm %.2f" % [model, neck, tall, leg, r.upper + r.fore])
		_ok(neck > 0.62 and neck < 0.95, "neck height", "%s %.2f" % [model, neck])
		_ok(tall > neck + 0.1 and tall < 1.5, "whole height", "%s %.2f" % [model, tall])
		_ok(absf(leg - (r.waist + r.hips[0].y)) < 0.08, "feet reach the floor", "%s %.2f %.2f" % [model, leg, r.waist + r.hips[0].y])
		for part in ["upper", "fore", "thigh", "shin"]:
			_ok(r[part] > 0.04 and r[part] < 0.4, "a limb of some length", "%s %s %.2f" % [model, part, r[part]])
	Cast.forget()
	Assets.unload()
	print("cast: %s, %d people" % ["PASS" if bad == 0 else "FAIL (%d)" % bad, models.size()])
	quit(1 if bad > 0 else 0)
