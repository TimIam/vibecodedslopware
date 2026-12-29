extends RefCounted
## The shop's money: American-style green and cream bills, drawn in code. There are no coins.

const Assets = preload("res://shop/assets.gd")

const VALUES := [100, 50, 20, 10, 5, 1]
const SIZE := Vector2(0.116, 0.05)          # a bill lying flat: along x, along z
const PAPER := Color("#dfead0")
const INK := Color("#2f6b45")
const WASH := Color("#a9caa0")
const CREAM := Color("#fbf5dc")

# 3 x 5 numerals, a row per string.
const DIGITS := {"0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"],
	"2": ["111", "001", "111", "100", "111"], "5": ["111", "100", "111", "001", "111"]}

static var _faces := {}

## The bills an amount is paid in, biggest first: exactly the fewest that make it, so that nobody
## seems to hand over more bills than are needed.
static func split(amount: int) -> Array:
	var out := []
	var left := maxi(0, amount)
	for value in VALUES:
		while left >= value:
			out.append(value)
			left -= value
	return out

## One bill, lying flat with its origin in its middle.
static func note(value: int, thick := 0.004, size := SIZE) -> Node3D:
	var n := Node3D.new()
	n.name = "Bill%d" % value
	n.add_child(Assets.box(Vector3(size.x, thick, size.y), PAPER.darkened(0.14)))
	var face := PlaneMesh.new()
	face.size = size
	n.add_child(Assets.mesh_node(face, _face(value), Vector3(0, thick * 0.5 + 0.0004, 0)))
	return n

static func _face(value: int) -> StandardMaterial3D:
	if _faces.has(value):
		return _faces[value]
	var image := Image.create(148, 64, false, Image.FORMAT_RGB8)
	image.fill(PAPER)
	# The double frame.
	image.fill_rect(Rect2i(2, 2, 144, 60), INK)
	image.fill_rect(Rect2i(7, 7, 134, 50), PAPER)
	image.fill_rect(Rect2i(9, 9, 130, 46), WASH)
	image.fill_rect(Rect2i(11, 11, 126, 42), PAPER)
	# The portrait in its oval: a head and shoulders.
	_oval(image, Vector2(74, 32), Vector2(21, 24), INK)
	_oval(image, Vector2(74, 32), Vector2(18, 21), CREAM)
	_oval(image, Vector2(74, 27), Vector2(8, 10), INK)
	_oval(image, Vector2(74, 48), Vector2(14, 9), INK)
	image.fill_rect(Rect2i(59, 53, 30, 4), INK)
	# The two round seals.
	_oval(image, Vector2(37, 34), Vector2(9, 9), WASH)
	_oval(image, Vector2(111, 34), Vector2(10, 10), INK)
	_oval(image, Vector2(111, 34), Vector2(6, 6), WASH)
	var words := str(value)
	var wide := words.length() * 12 - 3
	for corner in [Vector2i(13, 13), Vector2i(135 - wide, 36)]:
		for i in words.length():
			var rows: Array = DIGITS[words[i]]
			for y in 5:
				for x in 3:
					if rows[y][x] == "1":
						image.fill_rect(Rect2i(corner.x + i * 12 + x * 3, corner.y + y * 3, 3, 3), INK)
	image.generate_mipmaps()
	var m := StandardMaterial3D.new()
	m.albedo_texture = ImageTexture.create_from_image(image)
	m.roughness = 0.9
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_faces[value] = m
	return m

static func _oval(image: Image, at: Vector2, radius: Vector2, colour: Color) -> void:
	for y in range(int(at.y - radius.y), int(at.y + radius.y) + 1):
		for x in range(int(at.x - radius.x), int(at.x + radius.x) + 1):
			if x >= 0 and y >= 0 and x < image.get_width() and y < image.get_height() \
					and Vector2((x - at.x) / radius.x, (y - at.y) / radius.y).length_squared() <= 1.0:
				image.set_pixel(x, y, colour)

static func unload() -> void:
	_faces.clear()
