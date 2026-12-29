extends SceneTree
## Loads every script in the project, so parse errors show up without opening a window.

func _initialize() -> void:
	var bad := 0
	var n := 0
	var dirs := ["res://"]
	while not dirs.is_empty():
		var dir: String = dirs.pop_back()
		for sub in DirAccess.get_directories_at(dir):
			if not sub.begins_with("."):
				dirs.append(dir.path_join(sub))
		for file in DirAccess.get_files_at(dir):
			if file.ends_with(".gd") or file.ends_with(".gdshader"):
				n += 1
				var r = load(dir.path_join(file))
				if r == null or (r is GDScript and not r.can_instantiate()):
					bad += 1
					print("BROKEN: ", dir.path_join(file))
	print("check: %d files, %d broken" % [n, bad])
	quit(1 if bad > 0 else 0)
