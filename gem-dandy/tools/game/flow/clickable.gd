extends RefCounted
## What a speech bubble must stay off (bubble.gd): everything that would answer a click, a tap or a drag
## just now, and the panels whose words it would hide. Shapes are in screen coordinates: a Rect2, or a
## circle as Vector3(x, y, radius). Anything new that can be pressed and is not a Button joins the group
## "clickable" (a Control) or is added here; tests/bubbles.gd looks for what was forgotten.

const Touch = preload("res://ui/touch.gd")

static func all(flow: Node) -> Array:
	var out := []
	var main: Node = flow.main
	var covered: bool = flow.register.visible and (flow.register.cash.is_open() or flow.register.reader.is_open())
	for layer in [main.under, main.inspect, main.cutting, main.over, main.bench, main.handbook, main.office, main.top]:
		if not (covered and layer == main.under):    # nothing under the drawer or the card reader can be pressed
			_controls(layer, out)
	for c in [flow.dialog.panel, flow.register.panel, flow.barter.panel, flow.result_card.panel,
			flow.verdict_card.panel, flow.pointer.banner]:
		if c.is_visible_in_tree():
			out.append(c.get_global_rect())
	if main.inspect.is_open():
		out.append(main.inspect.stone_area())    # dragged to turn it
	if not covered:
		_shop(flow, out)
		_till(flow, out)
	return out

## Every button, slider and place kept for the page's full screen button that is on screen.
static func _controls(node: Node, out: Array) -> void:
	if node is CanvasItem and not node.visible:
		return
	if node is BaseButton or (node is Control and (node.is_in_group("clickable") or node.is_in_group("fullscreen_slot"))):
		var r: Rect2 = node.get_global_rect()
		var parent := node.get_parent()
		while parent != null:
			if parent is ScrollContainer:
				r = r.intersection((parent as Control).get_global_rect())
			parent = parent.get_parent()
		if r.size.x > 1.0 and r.size.y > 1.0:
			out.append(r)
	for child in node.get_children():
		_controls(child, out)

## People, pieces, stones and counters in the shop that a tap would do something to.
static func _shop(flow: Node, out: Array) -> void:
	var main: Node = flow.main
	if flow.mode != "job" or flow.stage == "verdict" or flow.stage == "cutting" or main.inspect.is_open() \
			or main.office.is_open() or main.cutting.is_open() or flow.barter.is_open() or flow.jeweler.is_open() \
			or flow.prospect.is_open():
		return
	for card in [flow.title_card, flow.intro_card, flow.result_card, flow.verdict_card, flow.summary_card, flow.desk_card]:
		if card.visible:
			return
	var at: String = flow.queue.station
	var elsewhere := func(station: String) -> bool:    # a tap runs you over to it
		return at != station and flow.has_station(station)
	var thumb := 1.4 if Touch.on() else 1.0    # as in shop.gd pick()
	for target in main.shop.click_targets():
		var live := false
		match target.what:
			"customer":    # tapping runs you to their counter: nothing to do for the one in front of you
				var t: Dictionary = flow.queue.find(int(target.id))
				live = not t.is_empty() and not (t.station == at and flow.queue.is_head(t))
			"item":
				live = (at != "register" and at != "desk") or (at == "register" and flow.stage == "greet" and flow.job.get("type") == "buy")
			"register":
				live = at != "register" or flow.stage == "checkout"
			"inspect":
				live = at != "inspect"
			"stone":
				live = at != "inspect" or flow.stage == "stone"
			"desk":    # the cutting station's table
				live = elsewhere.call("cut") or (flow.stage == "greet" and flow.job.get("type") == "cut") \
					or (at == "cut" and flow.prospect.waiting() and (flow.job.is_empty() or ["waiting", "walking"].has(flow.stage)))
			"bench":    # a tap runs you to the jeweler's bench, or opens it
				live = flow.bench_tap()
			"manager", "computer":    # at it, a tap opens the office
				live = flow.has_station("desk")
			"staff":
				live = elsewhere.call(flow.team.STATION[target.id])
		if live:
			out.append(Vector3(target.at.x, target.at.y, target.radius * thumb))

## Ringing up: the boxes, the scanner they are slid to, and the register's screen beside them.
static func _till(flow: Node, out: Array) -> void:
	if flow.stage != "register" or not flow.register.visible or not flow.here():
		return
	var till = flow._keep_clear()
	if till != null:
		out.append(till)
	var checkout: Node3D = flow.main.checkout
	var points: Array = [checkout.scanner_screen_position()]
	for i in flow.register.lines.size():
		points.append(checkout.box_screen_position(i))
		points.append(checkout.box_home_screen_position(i))    # where it is about to be
	for point in points:
		if point.x > -1000.0:
			out.append(Rect2(point - Vector2(60, 66), Vector2(120, 124)))
