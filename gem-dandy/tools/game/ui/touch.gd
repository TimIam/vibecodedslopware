extends RefCounted
## Whether a finger is playing: a phone or a tablet. Everything that feels different under a thumb asks
## here, so a mouse gets the game exactly as before.
##   const Touch = preload("res://ui/touch.gd")

static var _on: Variant = null
static var pretend := false    # tests: lay out and hit-test as for a finger

static func on() -> bool:
	if pretend:
		return true
	if _on == null:
		if OS.has_feature("web"):
			_on = bool(JavaScriptBridge.eval("matchMedia('(pointer: coarse)').matches", true))
		else:
			_on = DisplayServer.is_touchscreen_available()
	return _on
