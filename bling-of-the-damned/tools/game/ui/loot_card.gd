extends PanelContainer
## An item's tooltip, as the MMO draws it: dark, edged in the color of its rarity.
##   const LootCard = preload("res://ui/loot_card.gd")
##   box.add_child(LootCard.new(piece.loot, Loot.kind_of(piece)))

const Style = preload("res://ui/style.gd")
const Ui = preload("res://flow/ui.gd")
const Loot = preload("res://data/loot.gd")

const DARK := Color("#120d0b")

func _init(loot: Dictionary, kind: String, small := false) -> void:
	var color := Loot.MASTER_COLOR if Loot.is_master(loot) else Loot.color_of(loot)
	var look := Style.box(DARK, 7, 3, color.lerp(DARK, 0.25), 10)
	look.shadow_color = Color(color, 0.45 if int(loot.rank) >= 4 or Loot.is_master(loot) else 0.12)
	look.shadow_size = 9
	look.shadow_offset = Vector2.ZERO
	add_theme_stylebox_override("panel", look)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var v := Ui.vbox(0 if small else 2)
	add_child(v)
	var title := Ui.text(loot.name, 17 if small else 19, Loot.color_of(loot))
	title.add_theme_font_override("font", Style.font(Style.TITLE))
	v.add_child(title)
	v.add_child(_pair(Loot.rarity_words(loot), "Quality %d" % loot.quality, Loot.color_of(loot),
		Loot.MASTER_COLOR if Loot.is_master(loot) else Color("#bda980")))
	v.add_child(_pair(Loot.KIND_NAMES[kind], "Requires level %d" % loot.level, Style.LIGHT, Style.LIGHT))
	for s in loot.stats:
		v.add_child(Ui.text("+%d %s" % [s[1], Loot.STATS[s[0]][0]], 15, Color("#4be04b") if int(loot.rank) > 0 else Color("#9d9d9d")))
	if loot.power != "":
		v.add_child(Ui.text("Equip: %s" % loot.power, 15, Color("#4be04b")))
	v.add_child(Ui.text("\"%s\"" % loot.tale, 15, Color("#e8b84a")))

static func _pair(left: String, right: String, a: Color, b: Color) -> HBoxContainer:
	var row := Ui.hbox(8)
	row.add_child(Ui.text(left, 15, a))
	row.add_child(Style.label(right, 15, b))
	return row
