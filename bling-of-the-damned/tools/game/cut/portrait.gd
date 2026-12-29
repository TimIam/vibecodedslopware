extends "res://cut/bench.gd"
## The finished stone on a card, drawn exactly as the cutting desk's reveal showed it.
##   Portrait.new(main.cutting.keepsake)

func _init(kept: RefCounted, high := 130.0) -> void:
	desk = kept
	custom_minimum_size = Vector2(0, high)

func _ready() -> void:
	clip_contents = true
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _process(delta: float) -> void:
	_time += delta
	_turn = _pose()
	queue_redraw()

func _unit() -> float:
	return maxf(16.0, minf(size.x / 2.8, size.y / 2.35))

func _draw() -> void:
	if desk == null or desk.stone.is_empty():
		return
	var u := _unit()
	_glow(size * 0.5, u * 1.9, u * 1.3, Color(Style.PLUM, 0.4))
	_flush()
	_draw_stone(Basis(_turn), size * 0.5, u, false)
