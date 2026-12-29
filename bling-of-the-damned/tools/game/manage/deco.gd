extends Control
## Shop-front trimmings: the striped awning over the office and the wooden ledge under a shelf.

const Style = preload("res://ui/style.gd")

const WOOD := Color("#c4844a")

var what := "awning"

func _init(which := "awning") -> void:
	what = which
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	custom_minimum_size.y = 26.0 if which == "awning" else 12.0
	resized.connect(queue_redraw)

func _draw() -> void:
	if size.x < 40.0:    # not laid out yet
		return
	if what == "awning":
		_awning()
	else:
		_ledge()

func _awning() -> void:
	var n := maxi(1, int(round(size.x / 38.0)))
	var w := size.x / n
	var r := w * 0.5
	var drop := size.y - minf(r, 11.0)
	for i in n:
		var fill := Style.PINK if i % 2 == 0 else Color("#f1e4c5")
		var x := i * w
		# A half oval under each stripe.
		var scallop := PackedVector2Array([Vector2(x, 0), Vector2(x + w, 0)])
		for k in 9:
			var a := PI * k / 8.0
			scallop.append(Vector2(x + r + cos(a) * r, drop + sin(a) * (size.y - drop)))
		draw_colored_polygon(scallop, fill)
		var edge := scallop.slice(2)
		draw_polyline(edge, Style.INK, 2.5, true)
		draw_line(Vector2(x, 0), Vector2(x, drop), Color(Style.INK, 0.35), 1.5)
	draw_line(Vector2(size.x, 0), Vector2(size.x, drop), Style.INK, 2.5)
	draw_line(Vector2(0, 0), Vector2(0, drop), Style.INK, 2.5)
	draw_line(Vector2(0, 1.5), Vector2(size.x, 1.5), Style.INK, 3.0)

func _ledge() -> void:
	draw_rect(Rect2(0, 0, size.x, size.y), WOOD)
	draw_rect(Rect2(0, 0, size.x, 3.5), WOOD.lightened(0.45))
	draw_rect(Rect2(0, size.y - 3.5, size.x, 3.5), WOOD.darkened(0.35))
	draw_rect(Rect2(0, 0, size.x, size.y), Style.INK, false, 1.5)
