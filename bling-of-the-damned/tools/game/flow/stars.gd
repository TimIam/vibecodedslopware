extends Control
## Five drawn stars, filled to `value`.

const Style = preload("res://ui/style.gd")

var value := 2.0:
	set(v):
		value = v
		queue_redraw()

func _init(height := 22.0) -> void:
	custom_minimum_size = Vector2(height * 4.4, height)
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _draw() -> void:
	var r := minf(size.y * 0.5, size.x / 10.4)
	var start := (size.x - r * 10.4) * 0.5 + r
	for i in 5:
		var c := Vector2(start + i * r * 2.1, size.y * 0.5 + r * 0.05)
		var star := PackedVector2Array()
		for p in 10:
			var a := -PI / 2.0 + p * PI / 5.0
			star.append(c + Vector2(cos(a), sin(a)) * (r if p % 2 == 0 else r * 0.48))
		draw_colored_polygon(star, Color(Style.INK, 0.18))
		var part := clampf(value - i, 0.0, 1.0)
		if part >= 0.999:
			draw_colored_polygon(star, Style.GOLD)
		elif part > 0.02:
			var right := -r + 2.0 * r * part
			var cut := PackedVector2Array([c + Vector2(-r, -r), c + Vector2(right, -r),
				c + Vector2(right, r), c + Vector2(-r, r)])
			for piece in Geometry2D.intersect_polygons(star, cut):
				draw_colored_polygon(piece, Style.GOLD)
		star.append(star[0])
		draw_polyline(star, Style.INK, 1.5, true)
