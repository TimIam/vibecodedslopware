extends RefCounted
## Small helpers shared by the flow screens.

const Style = preload("res://ui/style.gd")

static func money(n: int) -> String:
	var s := str(absi(n))
	var out := ""
	while s.length() > 3:
		out = "," + s.right(3) + out
		s = s.left(s.length() - 3)
	return ("-$" if n < 0 else "$") + s + out

static func full(c: Control, ignore := true) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	if ignore:
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

## A column over the whole of `parent` that stacks its panels up from the bottom edge.
static func bottom(parent: Control, margin := 8.0) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_END
	full(v)
	v.offset_left = margin
	v.offset_right = -margin
	v.offset_bottom = -margin
	parent.add_child(v)
	return v

static func vbox(sep := 8) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	return v

static func hbox(sep := 8) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	return h

static func text(t: String, size := 18, color := Style.INK, centred := false) -> Label:
	var l := Style.label(t, size, color, true)
	if centred:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l

## A full-width button whose words wrap when the screen is narrow.
static func wide_button(t: String, fill: Color, size := 19, text_color := Style.INK) -> Button:
	var b := Style.button(t, fill, size, text_color)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return b

## Puts a container's old children away at once, so a rebuild never shows both. They are hidden, not taken
## out of the tree: most rebuilds happen while one of them is being pressed, and after a tap the finger's
## own event still goes to that button. Out of the tree, Godot logs '"!is_inside_tree()" is true' from
## can_process. Hidden nodes take no room in a container.
static func empty(c: Node) -> void:
	for child in c.get_children():
		child.visible = false
		child.queue_free()
