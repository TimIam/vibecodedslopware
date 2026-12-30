extends Control
## The prospector's rocks, drawn: lumpy, with the colour of what is inside showing where they are clean. The
## same class is the big rock on the polishing board (give it `screen`) and the small one on a tray card.

const Style = preload("res://ui/style.gd")
const Gems = preload("res://data/gems.gd")

const ROCK := Color("#8d8a86")
const DIRT := Color("#6b4a2b")

var screen: Control = null    # rocks/screen.gd, for the board
var rock := {}                # the small picture's rock
var dud := {}                 # the board's rock once a dud has been thrown out

static func of_rock(r: Dictionary, side := 52.0) -> Control:
	var c: Control = load("res://rocks/art.gd").new()
	c.rock = r.duplicate()
	c.custom_minimum_size = Vector2(side, side)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

func _ready() -> void:
	if screen != null:
		mouse_filter = Control.MOUSE_FILTER_STOP
		add_to_group("clickable")

func centre() -> Vector2:
	return size * 0.5

func unit() -> float:
	return maxf(20.0, minf(size.x, size.y) * 0.42)

func _gui_input(event: InputEvent) -> void:
	if screen == null:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			screen.press(event.position, "pointer")
		else:
			screen.release("pointer")
		accept_event()
	elif event is InputEventMouseMotion and screen.pressing:
		screen.drag(event.position, event.relative)
		accept_event()

## A lumpy outline, the same every time for the same rock.
static func _lump(at: Vector2, r: float, seed_text: String, points := 11) -> PackedVector2Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(seed_text)
	var out := PackedVector2Array()
	for i in points:
		out.append(at + Vector2.from_angle(TAU * i / points) * r * rng.randf_range(0.8, 1.08))
	return out

static func _outline(ci: CanvasItem, points: PackedVector2Array, width: float) -> void:
	var closed := points.duplicate()
	closed.append(points[0])
	ci.draw_polyline(closed, Style.INK, width, true)

## The rock itself, with its crystal showing if it has one.
static func paint(ci: CanvasItem, at: Vector2, r: float, what: Dictionary) -> void:
	var outline := _lump(at, r, String(what.get("id", "")))
	ci.draw_colored_polygon(outline, ROCK)
	ci.draw_colored_polygon(_lump(at + Vector2(-r * 0.18, -r * 0.2), r * 0.55, String(what.get("id", "")) + "lit", 8), ROCK.lightened(0.18))
	var tier: String = what.get("tier", "dud")
	if tier != "dud":
		var colour: Color = Gems.SPECIES[what.species].color
		var big: float = {"small": 0.3, "good": 0.46, "great": 0.66}[tier]
		var gem := _lump(at + Vector2(r * 0.06, r * 0.08), r * big, String(what.get("id", "")) + "gem", 7)
		ci.draw_colored_polygon(gem, colour)
		for i in gem.size():
			var shade := colour.lightened(0.35) if i % 3 == 0 else (colour.darkened(0.2) if i % 3 == 1 else colour)
			ci.draw_colored_polygon(PackedVector2Array([at + Vector2(r * 0.06, r * 0.08), gem[i], gem[(i + 1) % gem.size()]]), shade)
		_outline(ci, gem, maxf(1.0, r * 0.03))
		ci.draw_circle(at + Vector2(-r * big * 0.25, -r * big * 0.2), r * big * 0.14, Color(1, 1, 1, 0.85))
	else:
		var rng := RandomNumberGenerator.new()
		rng.seed = hash(String(what.get("id", "")) + "speck")
		for i in 14:
			var p := at + Vector2.from_angle(rng.randf() * TAU) * r * sqrt(rng.randf()) * 0.75
			ci.draw_circle(p, r * rng.randf_range(0.03, 0.07), ROCK.darkened(0.25))
	_outline(ci, outline, maxf(1.5, r * 0.06))

func _draw() -> void:
	if screen == null:
		if rock.polished:
			paint(self, size * 0.5, minf(size.x, size.y) * 0.44, rock)
		else:
			_dirty(self, size * 0.5, minf(size.x, size.y) * 0.44, rock)
		return
	draw_rect(Rect2(Vector2.ZERO, size), Color("#3b2a4a"))
	var r: Dictionary = screen.current()
	if screen.view == "dud":
		r = dud
	elif screen.view == "cut":
		r = {}
		var s: Dictionary = screen.shown.get("stone", {})
		if int(screen.shown.get("worth", 0)) > 0:
			preload("res://jewel/art.gd").stone(self, centre(), unit() * 0.8, Gems.SPECIES[s.species].color)
	if r.is_empty():
		return
	paint(self, centre(), unit(), r)
	if screen.view == "polish":
		var u := unit()
		for i in screen.spots.size():    # clods of mud, thinner as they are rubbed
			var spot: Vector3 = screen.spots[i]
			if spot.z > 0.0:
				var p: Vector2 = centre() + Vector2(spot.x, spot.y) * u
				var tone := DIRT.darkened(0.12) if i % 3 == 0 else (DIRT.lightened(0.1) if i % 3 == 1 else DIRT)
				draw_colored_polygon(_lump(p, u * 0.34, "%s%d" % [r.id, i], 9), Color(tone, 0.3 + 0.7 * spot.z))
				draw_circle(p + Vector2.from_angle(i * 2.4) * u * 0.14, u * 0.045, Color(DIRT.darkened(0.35), spot.z), true, -1.0, true)

static func _dirty(ci: CanvasItem, at: Vector2, r: float, what: Dictionary) -> void:
	var outline := _lump(at, r, String(what.get("id", "")))
	ci.draw_colored_polygon(outline, DIRT)
	ci.draw_colored_polygon(_lump(at + Vector2(-r * 0.18, -r * 0.2), r * 0.5, String(what.get("id", "")) + "lit", 8), DIRT.lightened(0.15))
	_outline(ci, outline, maxf(1.5, r * 0.06))
