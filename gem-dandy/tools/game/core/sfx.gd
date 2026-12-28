extends Node
## Autoload "Sfx": little sounds made in code, so there are no audio files to download.
## Sfx.play("bell" | "click" | "coin" | "kaching" | "good" | "bad" | "page" | "tick" | "pop")

var _streams := {}
var _players: Array = []
var _next := 0

func _ready() -> void:
	for i in 6:
		var p := AudioStreamPlayer.new()
		p.volume_db = -8.0
		add_child(p)
		_players.append(p)
	# [frequency, start, length, volume]
	_streams["bell"] = _make([[1568.0, 0.0, 0.7, 0.5], [2093.0, 0.12, 0.8, 0.4]], 1.0)
	_streams["click"] = _make([[880.0, 0.0, 0.05, 0.4]], 0.06)
	_streams["tick"] = _make([[1760.0, 0.0, 0.025, 0.25]], 0.03)
	_streams["pop"] = _make([[520.0, 0.0, 0.09, 0.45], [780.0, 0.02, 0.08, 0.3]], 0.12)
	_streams["coin"] = _make([[2637.0, 0.0, 0.18, 0.3], [3520.0, 0.05, 0.22, 0.25]], 0.3)
	_streams["kaching"] = _make([[1319.0, 0.0, 0.12, 0.35], [1760.0, 0.09, 0.14, 0.35], [2637.0, 0.18, 0.55, 0.4]], 0.75)
	_streams["good"] = _make([[659.0, 0.0, 0.2, 0.4], [831.0, 0.11, 0.2, 0.4], [1047.0, 0.22, 0.45, 0.45]], 0.7)
	_streams["bad"] = _make([[311.0, 0.0, 0.3, 0.45], [233.0, 0.18, 0.5, 0.45]], 0.7)
	_streams["page"] = _noise(0.12, 0.18)

func play(sound: String) -> void:
	if not Game.sound or not _streams.has(sound) or _players.is_empty():
		return
	var p: AudioStreamPlayer = _players[_next]
	_next = (_next + 1) % _players.size()
	p.stream = _streams[sound]
	p.play()

func _wav(samples: PackedFloat32Array) -> AudioStreamWAV:
	var bytes := PackedByteArray()
	bytes.resize(samples.size() * 2)
	for i in samples.size():
		bytes.encode_s16(i * 2, int(clampf(samples[i], -1.0, 1.0) * 32000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 22050
	w.data = bytes
	return w

func _make(notes: Array, total: float) -> AudioStreamWAV:
	var out := PackedFloat32Array()
	out.resize(int(total * 22050))
	for n in notes:
		var start := int(n[1] * 22050)
		var count := int(n[2] * 22050)
		for i in count:
			if start + i >= out.size():
				break
			var t := i / 22050.0
			var env: float = minf(1.0, t / 0.005) * pow(1.0 - float(i) / count, 2.0)
			out[start + i] += sin(TAU * n[0] * t) * env * n[3]
	return _wav(out)

func _noise(total: float, volume: float) -> AudioStreamWAV:
	var out := PackedFloat32Array()
	out.resize(int(total * 22050))
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var last := 0.0
	for i in out.size():
		last = lerpf(last, rng.randf_range(-1.0, 1.0), 0.35)
		out[i] = last * volume * sin(PI * float(i) / out.size())
	return _wav(out)
