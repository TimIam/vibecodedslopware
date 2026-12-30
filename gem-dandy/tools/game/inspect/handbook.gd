extends Control
## The handbook on the right: the basics, then a tab for each kind of stone with its prices and
## every feature, each with two pictures taken from the game's own gem: two angles, or for a clue
## that needs the liquid dish, a genuine stone beside the clue's, ticked and crossed. See CONTRACT.md.

signal toggled(open: bool)
signal viewed(tab: String)

const Gems = preload("res://data/gems.gd")
const Cents = preload("res://data/cents.gd")
const Jewelry = preload("res://data/jewelry.gd")
const Rocks = preload("res://data/rocks.gd")
const Style = preload("res://ui/style.gd")
const Stage = preload("res://inspect/gem_stage.gd")
const Overlay = preload("res://inspect/gem_overlay.gd")
const Features = preload("res://inspect/gem_features.gd")
const Days = preload("res://flow/days.gd")

const TABS := ["basics", "diamond", "ruby", "emerald", "sapphire"]
const TAB_NAMES := {"basics": "Basics", "diamond": "Diamond", "ruby": "Ruby", "emerald": "Emerald", "sapphire": "Sapphire"}
const SHOT := Vector2i(320, 240)
const STRENGTH_COLOR := {"proof": Style.GREEN, "strong": Style.TEAL, "good": Style.PLUM, "hint": Style.GOLD, "none": Style.SOFT}

## Under the two dish pictures. The genuine one is an example, never a test a stone can pass: a
## lab-grown stone can look just the same in the liquid.
const DISH_NOTES := {
	"colour_skin": "The genuine one holds its color inside, here in straight, angled bands. Not every stone has them. A lab-grown stone can look right in the dish too, so check inside.",
	"colour_sheet": "The genuine one is green from top to bottom, not in one layer. Its faint bands are just how it grew. A lab-grown stone can look right in the dish too, so check inside.",
}

## Pictures already taken, kept for as long as the game runs.
static var _cache := {}

var current_tab := "basics"

var _pages := {}       # tab -> ScrollContainer
var _entries := {}     # tab -> {feature: card}
var _jobs: Array = []  # pictures still to take
var _job := {}
var _job_frames := 0
var _tabs := {}
var _holder: Control
var _viewport: SubViewport
var _stage: Node3D
var _overlay: Control
var _restoring := 0
var _wanted := ""      # feature to scroll to once the page is laid out
var _save_in := 0.0
var _panel: PanelContainer
var _basics_day := 0   # the day the Basics page was written for: its list of tools grows

## A picture of a stone, or a placeholder until it has been taken.
class Shot:
	extends Control
	var texture: Texture2D
	var caption := ""
	var mark := ""        # "check" or "cross": a badge beside the caption, and a frame to match

	func _init() -> void:
		size_flags_horizontal = Control.SIZE_EXPAND_FILL
		mouse_filter = Control.MOUSE_FILTER_PASS
		custom_minimum_size = Vector2(80, 60)
		resized.connect(_keep_shape)

	func _keep_shape() -> void:
		var h := floorf(size.x * 0.75)
		if absf(custom_minimum_size.y - h) > 1.0:
			custom_minimum_size.y = h
		queue_redraw()

	func _draw() -> void:
		var area := Rect2(Vector2.ZERO, size)
		if texture:
			draw_texture_rect(texture, area, false)
		else:
			draw_rect(area, Color("#5b4470"))
			var c := size * 0.5
			var r := size.y * 0.2
			var gem := PackedVector2Array([c + Vector2(-r, -r * 0.35), c + Vector2(-r * 0.55, -r), c + Vector2(r * 0.55, -r),
				c + Vector2(r, -r * 0.35), c + Vector2(0, r)])
			draw_colored_polygon(gem, Color(1, 1, 1, 0.22))
		var frame := Style.box(Color.WHITE, 8, 3, Style.INK, 0)
		frame.draw_center = false
		frame.shadow_size = 0
		if mark != "":
			frame.set_border_width_all(4)
			frame.border_color = Style.GREEN if mark == "check" else Style.RED
		draw_style_box(frame, area)
		if mark != "":
			_draw_verdict()
		elif caption != "":
			var font := ThemeDB.fallback_font
			var w := font.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x
			draw_style_box(Style.box(Style.CREAM, 7, 2, Style.INK, 0), Rect2(5, size.y - 23, w + 12, 18))
			draw_string(font, Vector2(11, size.y - 10), caption, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Style.INK)

	## A big tick or X in a disc, and the word beside it: told apart by shape and words, not colour.
	func _draw_verdict() -> void:
		var font := ThemeDB.fallback_font
		var text_size := 14
		var w := font.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, text_size).x
		while text_size > 10 and w > size.x - 42.0:
			text_size -= 1
			w = font.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, text_size).x
		var plate := Rect2(6, size.y - 28, w + 34, 22)
		draw_style_box(Style.box(Style.CREAM, 11, 2, Style.INK, 0), plate)
		draw_string(font, Vector2(plate.position.x + 28, plate.get_center().y + text_size * 0.36), caption,
			HORIZONTAL_ALIGNMENT_LEFT, -1, text_size, Style.INK)
		var at := Vector2(plate.position.x + 11, plate.get_center().y)
		draw_circle(at, 13.0, Style.INK)
		draw_circle(at, 11.0, Style.GREEN if mark == "check" else Style.RED)
		if mark == "check":
			draw_polyline(PackedVector2Array([at + Vector2(-6, 0), at + Vector2(-1.5, 5), at + Vector2(6.5, -4.5)]), Color.WHITE, 3.5, true)
		else:
			for s in [1.0, -1.0]:
				draw_line(at + Vector2(-5, -5 * s), at + Vector2(5, 5 * s), Color.WHITE, 3.5, true)

func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	var panel := PanelContainer.new()
	_panel = panel
	panel.add_theme_stylebox_override("panel", Style.box(Style.CREAM, 14, 4, Style.INK, 10))
	panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(panel)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 8)
	panel.add_child(column)
	var head := HBoxContainer.new()
	column.add_child(head)
	var title := Style.label("Handbook", 24, Style.PLUM)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	var shut := Style.button("Close", Style.PAPER, 17)
	shut.pressed.connect(func():
		Sfx.play("click")
		close())
	head.add_child(shut)
	var row := HFlowContainer.new()
	row.alignment = FlowContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("h_separation", 5)
	row.add_theme_constant_override("v_separation", 5)
	column.add_child(row)
	for tab in TABS:
		var b := Style.button(TAB_NAMES[tab], Style.PAPER, 15)
		b.pressed.connect(func():
			Sfx.play("page")
			show_tab(tab))
		row.add_child(b)
		_tabs[tab] = b
	_holder = Control.new()
	_holder.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_holder.clip_contents = true
	column.add_child(_holder)
	_viewport = SubViewport.new()
	_viewport.size = SHOT
	_viewport.own_world_3d = true
	_viewport.msaa_3d = Viewport.MSAA_4X
	_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(_viewport)
	_stage = Stage.new()
	_viewport.add_child(_stage)
	_overlay = Overlay.new()
	_overlay.stage = _stage
	_overlay.sparkle = false
	_overlay.line_scale = 0.8
	_overlay.size = Vector2(SHOT)
	_viewport.add_child(_overlay)

# ------------------------------------------------------------------ opening and turning pages

## Opens at the tab given, or where it was left.
func open(tab := "") -> void:
	if tab == "":
		tab = Game.handbook_tab
	if not tab in TABS:
		tab = "basics"
	visible = true
	_show(tab)
	toggled.emit(true)
	viewed.emit(current_tab)

func close() -> void:
	if not visible:
		return
	visible = false
	_restoring = 0
	Game.save_game()
	toggled.emit(false)

func toggle() -> void:
	if visible:
		close()
	else:
		open()

func is_open() -> bool:
	return visible

## Leaves this much clear along the bottom, for the tutorial's hint on a phone.
func set_foot_room(height: float) -> void:
	if _panel != null and not is_equal_approx(_panel.offset_bottom, -height):
		_panel.offset_bottom = -height

## The loupe tools the lessons have handed out by this day.
static func tools_by(day: int) -> Array:
	if not Days.TUTORIAL.has(day):
		return Gems.TOOLS.keys()
	var out := []
	for d in range(1, day + 1):
		for tool in Days.TUTORIAL[d].tools:
			if not out.has(tool):
				out.append(tool)
	# An empty list on the last lesson means every tool.
	return Gems.TOOLS.keys() if day == Days.TUTORIAL.size() else out

func show_tab(tab: String) -> void:
	if not tab in TABS:
		return
	_show(tab)
	Game.save_game()
	viewed.emit(tab)

func _show(tab: String) -> void:
	current_tab = tab
	Game.handbook_tab = tab
	_wanted = ""
	if tab == "basics" and _pages.has(tab) and _basics_day != Game.day:
		_pages[tab].visible = false
		_pages[tab].queue_free()
		_pages.erase(tab)
	if not _pages.has(tab):
		_build_page(tab)
	for t in _pages:
		_pages[t].visible = t == tab
	for t in _tabs:
		var fill: Color = Style.GOLD if t == tab else Style.PAPER
		var b: Button = _tabs[t]
		b.add_theme_stylebox_override("normal", Style.box(fill, 14, 3, Style.INK, 8))
		b.add_theme_stylebox_override("hover", Style.box(fill.lightened(0.18), 14, 3, Style.INK, 8))
		b.add_theme_stylebox_override("pressed", Style.box(fill.darkened(0.14), 14, 3, Style.INK, 8))
		b.add_theme_stylebox_override("hover_pressed", Style.box(fill.darkened(0.14), 14, 3, Style.INK, 8))
	_restoring = 12

## Brings a feature's entry to the top, on this tab or on the first that has it.
func scroll_to(feature: String) -> void:
	if not Gems.FEATURES.has(feature):
		return
	var species: Array = Gems.FEATURES[feature].species
	if not current_tab in species:
		if visible:
			show_tab(species[0])
		else:
			_show(species[0])
	elif not _pages.has(current_tab):
		_show(current_tab)
	_wanted = feature
	_restoring = 12

## The middle of a feature's pictures on the screen (logical pixels).
func entry_screen_position(feature: String) -> Vector2:
	var cards: Dictionary = _entries.get(current_tab, {})
	if not cards.has(feature):
		return get_global_rect().get_center()
	var card: Control = cards[feature]
	# Its first picture; for the dish, the second: the first there is the genuine stone.
	var across := 0.73 if Features.view_of(feature) == "immersion" else 0.27
	return card.get_global_transform() * Vector2(card.size.x * across, minf(card.size.y * 0.5, 120.0))

func scroll_position() -> int:
	return int(Game.handbook_scroll.get(current_tab, 0))

func set_scroll_position(y: int) -> void:
	Game.handbook_scroll[current_tab] = maxi(0, y)
	_wanted = ""
	_restoring = 12

func _on_scrolled(value: float, tab: String) -> void:
	if _restoring > 0 or tab != current_tab or not is_visible_in_tree():
		return
	Game.handbook_scroll[tab] = int(value)
	_save_in = 1.0

func _process(delta: float) -> void:
	if _save_in > 0.0:
		_save_in -= delta
		if _save_in <= 0.0:
			Game.save_game()
	if not visible or not _pages.has(current_tab):
		return
	if _restoring > 0:
		_restore()
	_take_pictures()

## The page takes a few frames to lay out, so keep putting the scroll where it belongs until then.
func _restore() -> void:
	var scroll: ScrollContainer = _pages[current_tab]
	var cards: Dictionary = _entries.get(current_tab, {})
	if _wanted != "" and cards.has(_wanted):
		var content: Control = scroll.get_child(0)
		var card: Control = cards[_wanted]
		Game.handbook_scroll[current_tab] = maxi(0, int(card.global_position.y - content.global_position.y) - 4)
	scroll.scroll_vertical = scroll_position()
	_restoring -= 1
	if _restoring == 0:
		_wanted = ""
		var bar := scroll.get_v_scroll_bar()
		if bar.max_value > bar.page:
			Game.handbook_scroll[current_tab] = scroll.scroll_vertical
		Game.save_game()

# ------------------------------------------------------------------ pages

func _build_page(tab: String) -> void:
	var scroll := ScrollContainer.new()
	scroll.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.scroll_deadzone = 8
	_holder.add_child(scroll)
	var column := VBoxContainer.new()
	column.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	column.add_theme_constant_override("separation", 10)
	scroll.add_child(column)
	scroll.get_v_scroll_bar().value_changed.connect(_on_scrolled.bind(tab))
	_pages[tab] = scroll
	_entries[tab] = {}
	if tab == "basics":
		_build_basics(column)
	else:
		_build_species(column, tab)

func _card(column: VBoxContainer, heading: String) -> VBoxContainer:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", Style.box(Style.PAPER, 14, 3, Style.INK, 10))
	card.mouse_filter = Control.MOUSE_FILTER_PASS
	column.add_child(card)
	var inner := VBoxContainer.new()
	inner.add_theme_constant_override("separation", 6)
	card.add_child(inner)
	if heading != "":
		inner.add_child(Style.label(heading, 19, Style.INK, true))
	return inner

func _text(box: VBoxContainer, text: String, size := 16, color := Style.INK) -> void:
	box.add_child(Style.label(text, size, color, true))

func _badge(text: String, fill: Color) -> Control:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", Style.box(fill, 9, 0, Style.INK, 5))
	p.mouse_filter = Control.MOUSE_FILTER_PASS
	p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	p.add_child(Style.label(text, 13, Style.INK if fill == Style.GOLD else Color.WHITE))
	return p

func _build_basics(column: VBoxContainer) -> void:
	var bench := _card(column, "At the bench")
	_text(bench, "Drag the stone to turn it. Scroll, or pinch with two fingers, to look closer.")
	_text(bench, "Tap anything odd inside to ring it. Find it in that stone's tab here, then press Make the call.")
	var tools := _card(column, "Your tools")
	_basics_day = Game.day
	var owned := tools_by(Game.day)
	if owned.is_empty():
		_text(tools, "Just your loupe for now. More turn up once people start bringing stones in.", 15)
	for key in owned:
		var tool: Dictionary = Gems.TOOLS[key]
		var only := " (diamonds)" if key == "tester" else (" (colored stones)" if key == "immersion" else "")
		_text(tools, tool.name + only, 17, Style.PLUM)
		_text(tools, tool.hint, 15)
	var strength := _card(column, "How strong is a sign?")
	var words := {
		"proof": "Settles it on its own.",
		"strong": "Good enough to act on.",
		"good": "Points the way, if nothing argues against it.",
		"hint": "Not enough on its own. If nothing better turns up, send the stone to a laboratory.",
		"none": "Natural and lab-grown stones can both have it.",
	}
	for key in Gems.STRENGTH:
		strength.add_child(_badge(Gems.STRENGTH[key], STRENGTH_COLOR[key]))
		_text(strength, words[key], 15)
	var jeweling := _card(column, "The jeweler's bench")
	_text(jeweling, "A stone you buy goes in your safe. Sell it loose for what it is worth, or set it in jewelry and sell the piece from your counters.", 15)
	for mount in Jewelry.MOUNT_ORDER:
		var m: Dictionary = Jewelry.MOUNTS[mount]
		_text(jeweling, m.name, 17, Style.PLUM)
		_text(jeweling, "%s A perfect one adds %s, and %d%% of the stone's loose worth, to the price." % [
			m.text, Cents.words(m.adds), m.share], 15)
	_text(jeweling, "A setting pays by its percentage: 80% of a perfect one adds 80% of the money. Old settings melt into your pot, which pays for mounts.", 15)
	_text(jeweling, "A halo is a ring of small diamonds round a center stone. Small accent diamonds like these are called melee.", 15)
	var digger := _card(column, "The prospector")
	_text(digger, "Once you can cut, a prospector drops by the cutting station now and then with a bag of %d rocks, sight unseen, for %s. You can always say no." % [
		Rocks.BAG_SIZE, Cents.words(Rocks.BAG_PRICE)], 15)
	_text(digger, "Polish each one to see what you got. Some are just rocks. Cut the good ones: a stone is worth the percentage you cut of a perfect one, and a harder cut is worth more.", 15)
	_text(digger, "Cut stones go in your safe, to sell loose or set in jewelry. Most bags about pay for themselves; now and then one has a big stone in it.", 15)
	var lab := _card(column, "The laboratory")
	_text(lab, "Some stones cannot be settled at a shop bench. Sending one to a laboratory is then the right call, not a weak one.", 15)
	_text(lab, "You can call a stone filled, but never say what it was filled with. A yellow sapphire that has seen great heat goes to a laboratory, because beryllium cannot be seen here.", 15)

func _build_species(column: VBoxContainer, species: String) -> void:
	var prices := _card(column, "What %s are worth" % Gems.SPECIES[species].name.to_lower())
	for answer in Gems.ANSWERS[species]:
		var row := HBoxContainer.new()
		prices.add_child(row)
		var what := Style.label(Gems.kind_name(answer), 15, Style.INK, true)
		row.add_child(what)
		var worth: int = Gems.KINDS[answer].per_carat
		var price := Style.label("%s a carat" % Cents.words(worth) if worth > 0 else "no price yet", 15, Style.PLUM)
		price.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(price)
	if species == "diamond":
		var tester := _card(column, "The diamond tester")
		_text(tester, "Touch the stone with the probe. It feels whether heat runs away as it does in a diamond.", 15)
		tester.add_child(_badge("DIAMOND", Style.GREEN))
		_text(tester, "Natural diamond, lab-grown diamond or moissanite. The tester cannot tell these three apart: look inside.", 15)
		tester.add_child(_badge("NOT DIAMOND", Style.RED))
		_text(tester, "Glass or cubic zirconia. Glass gives itself away with round bubbles or swirls. Cubic zirconia is usually clean.", 15)
	for key in Gems.features_of(species):
		_build_entry(column, species, key)

func _build_entry(column: VBoxContainer, species: String, key: String) -> void:
	var f: Dictionary = Gems.FEATURES[key]
	var box := _card(column, f.name)
	_entries[species][key] = box.get_parent()
	var strength: String = Gems.strength_of(key, species)
	box.add_child(_badge(Gems.STRENGTH[strength], STRENGTH_COLOR[strength]))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	box.add_child(row)
	for angle in 2:
		var shot := Shot.new()
		var view := picture_view(key, angle)
		shot.caption = view.caption
		shot.mark = view.mark
		row.add_child(shot)
		var id := "%s/%s/%d" % [species, key, angle]
		if _cache.has(id):
			shot.texture = _cache[id]
		else:
			_jobs.append({"id": id, "tab": species, "feature": key, "angle": angle, "shot": shot})
	if DISH_NOTES.has(key):
		_text(box, DISH_NOTES[key], 14, Style.SOFT.darkened(0.3))
	_text(box, "What you see", 14, Style.PLUM)
	_text(box, f.see, 15)
	_text(box, "What it tells you", 14, Style.PLUM)
	_text(box, f.means, 15)
	var points: String = f.points.get(species, "")
	if points != "":
		_text(box, "Points to: " + Gems.kind_name(points), 15, Style.TEAL.darkened(0.25))

# ------------------------------------------------------------------ pictures

## How the two pictures of a feature are taken. For the liquid dish both are taken alike, so that the
## stone is all that differs: 0 is the genuine one, 1 the clue's.
static func picture_view(key: String, angle: int) -> Dictionary:
	var view := {"basis": Basis(Vector3.RIGHT, Features.TILT), "zoom": 1.75, "side": false, "dish": false, "caption": "", "mark": ""}
	var dish := Features.view_of(key) == "immersion"
	if angle == 1 and not dish:
		view.basis = Basis(Vector3.UP, 0.55) * Basis(Vector3.RIGHT, 1.02)
		view.caption = "turned"
	var whole: bool = key in Features.WHOLE
	if whole:
		view.zoom = 1.2
	match Features.view_of(key):
		"side":
			view.side = true
			view.caption = "side light, turned" if angle == 1 else "side light"
		"immersion":
			view.dish = true
			view.basis = Basis(Vector3.RIGHT, 0.16 if key == "colour_sheet" else 0.55)
			view.mark = "check" if angle == 0 else "cross"
			if angle == 0:
				view.caption = "Genuine"
			else:
				view.caption = "Diffusion treated" if key == "colour_skin" else Gems.kind_name(Gems.FEATURES[key].points.emerald)
	match key:
		"metal_flux":
			view.side = angle == 1
			view.caption = "side light" if angle == 1 else ""
		"parallel_needles":
			view.zoom = 1.5
			if angle == 1:
				view.basis = Basis(Vector3.UP, 0.75) * Basis(Vector3.RIGHT, 0.3)
		"growth_plane", "join_bubbles":
			view.zoom = 1.35
			if angle == 1:
				view.basis = Basis(Vector3.UP, 0.25) * Basis(Vector3.RIGHT, 0.14)
				view.caption = "edge on" if key == "join_bubbles" else "side light, edge on"
		"facet_doubling":
			view.zoom = 1.6 if angle == 0 else 1.25
	return view

## The stone the pictures of one feature are taken of.
static func picture_stone(species: String, key: String, angle: int) -> Dictionary:
	# Beside a dish clue, the genuine stone: nothing odd in it, its colour right through.
	var genuine := angle == 0 and Features.view_of(key) == "immersion"
	return {"case": "", "species": species, "truth": "", "answer": "", "features": [] if genuine else [key], "tester": "",
		"carats": 1.0, "zoned": genuine,
		# The garnet comes in two colours: one in each picture.
		"seed": 4242 + (angle if key == "garnet" else 0),
		"color": Gems.SPECIES[species].color, "cut": Gems.SPECIES[species].cut}

## How many pictures of this tab are still to come.
func pictures_waiting(tab := "") -> int:
	var t := current_tab if tab == "" else tab
	var n := 1 if not _job.is_empty() and _job.tab == t else 0
	for job in _jobs:
		if job.tab == t:
			n += 1
	return n

func _on_screen(shot: Control) -> bool:
	return _holder.get_global_rect().intersects(shot.get_global_rect())

func _take_pictures() -> void:
	if not _job.is_empty():
		_job_frames += 1
		if _job_frames < 2:
			return
		_finish_picture()
	if _restoring > 0:
		return
	var next := -1
	for i in _jobs.size():
		if _jobs[i].tab == current_tab:
			if next < 0:
				next = i
			if _on_screen(_jobs[i].shot):
				next = i
				break
	if next < 0:
		return
	_job = _jobs.pop_at(next)
	_job_frames = 0
	var view := picture_view(_job.feature, _job.angle)
	_stage.pixel_scale = 1.0
	_stage.set_view_size(Vector2(SHOT))
	_stage.side = view.side
	_stage.dish = view.dish
	_stage.basis_now = view.basis
	_stage.zoom = view.zoom
	_stage.pan = Vector2.ZERO
	_stage.set_stone(picture_stone(_job.tab, _job.feature, _job.angle))
	# Close on the thing itself; things across the whole stone keep the whole stone in view.
	var f: Dictionary = _stage.features.get(_job.feature, {})    # none in a genuine stone
	if not f.get("whole", true):
		var at: Vector3 = _stage.to_world(f.center)
		_stage.pan = Vector2(at.x, at.y)
		_stage.set_view_size(Vector2(SHOT))
	_overlay.queue_redraw()
	_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE

func _finish_picture() -> void:
	var job := _job
	_job = {}
	# Without a renderer there is nothing to read back.
	if DisplayServer.get_name() == "headless":
		return
	var image := _viewport.get_texture().get_image()
	if image == null or image.is_empty():
		return
	image.convert(Image.FORMAT_RGB8)
	var texture := ImageTexture.create_from_image(image)
	_cache[job.id] = texture
	if is_instance_valid(job.shot):
		job.shot.texture = texture
		job.shot.queue_redraw()
