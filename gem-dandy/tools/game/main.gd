extends Node
## Puts the game together and decides where on the screen each part goes. See CONTRACT.md.

const Style = preload("res://ui/style.gd")
const Shop = preload("res://shop/shop.gd")
const Flow = preload("res://flow/flow.gd")
const Inspect = preload("res://inspect/inspect.gd")
const Handbook = preload("res://inspect/handbook.gd")
const Cutting = preload("res://cut/cutting.gd")
const Bench = preload("res://jewel/bench.gd")
const RockScreen = preload("res://rocks/screen.gd")
const Office = preload("res://manage/office.gd")
const Story = preload("res://story/scene.gd")
const Checkout = preload("res://checkout/checkout.gd")
const Touch = preload("res://ui/touch.gd")
const TouchFeel = preload("res://ui/touch_feel.gd")

var shop: Node3D
var checkout: Node3D   # the scanner and jewelry boxes at the till (a child of the shop)
var flow: Node
var inspect: Control
var handbook: Control
var cutting: Control   # the cutting desk (the same area as the loupe)
var office: Control    # stock, upgrades, staff (the whole screen)
var story: Control     # Grandma's two scenes, over everything
var bench: Control     # the safe and the jeweler's bench (over the shop's menus)
var rocks: Control     # the prospector's rocks, being polished (the same place)
# UI containers, back to front.
var under: Control   # HUD, speech bubbles (the part of the screen the handbook does not cover)
var over: Control    # forms that sit on top of the loupe view (same area)
var top: Control     # title, day summary, hints, toasts (whole screen)
var _js_callback: JavaScriptObject

func _ready() -> void:
	if Touch.on():
		add_child(TouchFeel.new(self))    # first, so it hears of every button
	shop = Shop.new()
	shop.name = "Shop"
	add_child(shop)
	checkout = Checkout.new()
	checkout.name = "Checkout"
	shop.add_child(checkout)
	var layer := CanvasLayer.new()
	layer.name = "UI"
	add_child(layer)
	under = _holder(layer, "Under")
	inspect = Inspect.new()
	inspect.name = "Inspect"
	layer.add_child(inspect)
	cutting = Cutting.new()
	cutting.name = "Cutting"
	layer.add_child(cutting)
	over = _holder(layer, "Over")
	bench = Bench.new()
	bench.name = "Bench"
	layer.add_child(bench)
	rocks = RockScreen.new()
	rocks.name = "Rocks"
	layer.add_child(rocks)
	handbook = Handbook.new()
	handbook.name = "Handbook"
	layer.add_child(handbook)
	office = Office.new()
	office.name = "Office"
	layer.add_child(office)
	top = _holder(layer, "Top")
	story = Story.new()
	story.name = "Story"
	layer.add_child(story)    # after `top`, so no card is ever drawn over her
	for c in [under, inspect, cutting, over, bench, rocks, handbook, office, top, story]:
		c.theme = Style.theme()
	flow = Flow.new()
	flow.name = "Flow"
	add_child(flow)
	handbook.toggled.connect(func(_open): layout())
	get_tree().root.size_changed.connect(layout)
	flow.setup(self)
	layout()
	_install_test_hook()

func _holder(layer: CanvasLayer, title: String) -> Control:
	var c := Control.new()
	c.name = title
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(c)
	return c

## True when the screen is taller than it is wide (a phone held upright).
func portrait() -> bool:
	var s := screen_size()
	return s.y > s.x

## The screen in logical (UI) pixels.
func screen_size() -> Vector2:
	return get_tree().root.get_visible_rect().size

## Keeps text about the same physical size: 430 logical pixels across an upright phone,
## 720 down a desktop window, 440 down a phone held sideways.
func _fit_scale() -> void:
	var root := get_tree().root
	var px := Vector2(root.size)
	if px.x < 2.0 or px.y < 2.0:
		return
	var css := px / maxf(1.0, DisplayServer.screen_get_scale())
	var f: float
	if px.y > px.x:
		f = px.x / 430.0
	else:
		f = minf(px.y / (720.0 if css.y > 560.0 else 440.0), px.x / 760.0)
	f = maxf(f, 0.4)
	if absf(root.content_scale_factor - f) > 0.001:
		root.content_scale_factor = f

func layout() -> void:
	_fit_scale()
	var s := screen_size()
	var area := Rect2(Vector2.ZERO, s)
	var book := Rect2(Vector2(s.x, 0), Vector2(0, s.y))
	if handbook.is_open():
		if s.y > s.x:
			book = Rect2(s.x * 0.05, 0, s.x * 0.95, s.y)
		else:
			var w := clampf(s.x * 0.37, 340.0, 500.0)
			area.size.x = s.x - w
			book = Rect2(s.x - w, 0, w, s.y)
	for c in [under, inspect, cutting, over, bench, rocks]:
		c.position = area.position
		c.size = area.size
	handbook.position = book.position
	handbook.size = book.size
	office.position = Vector2.ZERO
	office.size = s
	story.position = Vector2.ZERO
	story.size = s
	top.position = Vector2.ZERO
	top.size = s
	shop.set_screen_area(area, s)

## window.__gd.cmd("...") on localhost only, for tests and pictures.
func _install_test_hook() -> void:
	if not OS.has_feature("web") or not Game.is_local():
		return
	_js_callback = JavaScriptBridge.create_callback(_on_js_command)
	var window := JavaScriptBridge.get_interface("window")
	window.__gd_call = _js_callback
	JavaScriptBridge.eval("window.__gd={cmd:(s)=>{window.__gd_call(String(s));return window.__gd_result;}}", true)

func _on_js_command(args: Array) -> void:
	var result: String = flow.dev_command(str(args[0]))
	var window := JavaScriptBridge.get_interface("window")
	window.__gd_result = result
