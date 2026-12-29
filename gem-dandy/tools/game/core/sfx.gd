extends Node
## Autoload "Sfx": little sounds made in code, so there are no audio files to download.
## Sfx.play("bell" | "click" | "coin" | "clink" | "kaching" | "good" | "bad" | "page" | "tick" | "pop" |
##          "grind" | "scrape" | "chip" | "lock" | "sparkle" | "levelup" | "hire" | "buy" | "stamp" | "scan")

const Touch = preload("res://ui/touch.gd")

## A phone buzzes with these, in thousandths of a second, when it was the player's own tap that did it.
const BUZZ := {"scan": 30, "bad": 90, "good": 25, "kaching": 40, "buy": 40, "stamp": 40, "levelup": 60, "tick": 8, "page": 8, "clink": 8, "chip": 70}
const TAP_AGO := 1500

const RATE := 22050
## Loudest sample of each sound (1.0 is full scale): this is the mix. Things heard often stay quiet.
const PEAK := {
	"click": 0.26, "tick": 0.15, "pop": 0.36, "page": 0.17, "coin": 0.34, "clink": 0.3,
	"bell": 0.46, "good": 0.52, "bad": 0.34, "kaching": 0.58, "grind": 0.13, "lock": 0.34,
	"scrape": 0.24, "chip": 0.46,
	"buy": 0.52, "scan": 0.3, "stamp": 0.6, "hire": 0.52, "sparkle": 0.46, "levelup": 0.66,
}
## Made at start. The rest are made one at a time just after, or on first use if wanted sooner.
const FIRST := ["click", "tick", "pop", "page", "coin", "clink"]

var _streams := {}
var _players: Array = []
var _touched := -10000
var _buzzed := -10000
var _ends: Array = []          # when each player will be free, in ms
var _grinders: Array = []      # their own players, so grinding never cuts off another sound
var _next_grinder := 0
var _grains: Array = []        # a few different grinds
var _grain := 0
var _last := {}                # sound -> when it last started
var _later: Array = []
var _wait := 0.8
var _buf := PackedFloat32Array()

func _ready() -> void:
	for i in 6:
		_players.append(_player())
		_ends.append(0)
	for i in 3:
		_grinders.append(_player())
	for sound in FIRST:
		_stream(sound)
	for sound in PEAK:
		if not FIRST.has(sound):
			_later.append(sound)

func _process(delta: float) -> void:
	_wait -= delta
	if _wait > 0.0:
		return
	_wait = 0.12
	while not _later.is_empty():
		var sound: String = _later.pop_front()
		if not _streams.has(sound) and not (sound == "grind" and not _grains.is_empty()):
			_stream(sound)
			return
	set_process(false)

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		_touched = Time.get_ticks_msec()

func buzz(ms: int) -> void:
	var now := Time.get_ticks_msec()
	if Touch.on() and now - _buzzed >= 60:
		_buzzed = now
		Input.vibrate_handheld(ms)

func play(sound: String) -> void:
	if BUZZ.has(sound) and Time.get_ticks_msec() - _touched < TAP_AGO:
		buzz(BUZZ[sound])
	if not Game.sound or not PEAK.has(sound) or _players.is_empty():
		return
	var now := Time.get_ticks_msec()
	# The same sound twice in one moment only gets louder.
	if now - int(_last.get(sound, -1000)) < 40:
		return
	_last[sound] = now
	var stream := _stream(sound)
	var p: AudioStreamPlayer
	if sound == "grind":
		p = _grinders[_next_grinder]
		_next_grinder = (_next_grinder + 1) % _grinders.size()
		p.pitch_scale = randf_range(0.94, 1.06)
	else:
		# A player that has finished, else the one nearest to finishing.
		var best := 0
		for i in range(1, _players.size()):
			if _ends[i] < _ends[best]:
				best = i
		p = _players[best]
		p.pitch_scale = randf_range(0.97, 1.03) if sound in ["click", "tick", "pop", "page", "clink", "stamp"] else 1.0
		_ends[best] = now + int(stream.get_length() * 1000.0 / p.pitch_scale)
	p.stream = stream
	p.play()

func _player() -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.volume_db = -8.0
	add_child(p)
	return p

func _stream(sound: String) -> AudioStreamWAV:
	if sound == "grind":
		if _grains.is_empty():
			for i in 4:
				_grains.append(_make_grind(i))
		_grain = (_grain + 1 + randi() % (_grains.size() - 1)) % _grains.size()
		return _grains[_grain]
	if not _streams.has(sound):
		_streams[sound] = _make(sound)
	return _streams[sound]

# ---------------------------------------------------------------- the sounds

func _make(sound: String) -> AudioStreamWAV:
	match sound:
		"click":    # a soft wooden tock
			_start(0.06)
			_glide(820.0, 540.0, 0.0, 0.055, 1.0, 60.0)
			_hiss(0.0, 0.008, 0.5, 0.6, 0.15, 0.001, 300.0)
		"tick":
			_start(0.035)
			_glide(1500.0, 1200.0, 0.0, 0.032, 1.0, 130.0)
		"scan":     # the till scanner's beep
			_start(0.13)
			_tone(1975.5, 0.0, 0.12, 1.0, 9.0)
			_tone(3951.0, 0.0, 0.08, 0.14, 20.0)
		"pop":      # a bubble
			_start(0.11)
			_glide(300.0, 880.0, 0.0, 0.095, 1.0, 16.0)
		"page":
			_start(0.15)
			_hiss(0.0, 0.14, 1.0, 0.4, 0.09, 0.05, 9.0)
			_hiss(0.07, 0.06, 0.5, 0.6, 0.2, 0.01, 40.0)
		"coin":     # money changing hands: a riffle of bills
			_start(0.3)
			_hiss(0.0, 0.07, 0.7, 0.55, 0.14, 0.012, 34.0)
			_hiss(0.07, 0.06, 0.85, 0.6, 0.18, 0.008, 40.0)
			_hiss(0.14, 0.14, 1.0, 0.5, 0.12, 0.015, 18.0)
		"clink":    # a coin put down: a bright ping, and the little bounce after it
			_start(0.26)
			_tone(3520.0, 0.0, 0.2, 0.8, 22.0, 0.001)
			_tone(5287.0, 0.0, 0.16, 0.55, 28.0, 0.001)
			_tone(7411.0, 0.0, 0.09, 0.3, 42.0, 0.001)
			_tone(3610.0, 0.075, 0.16, 0.4, 26.0, 0.001)
			_tone(5410.0, 0.075, 0.12, 0.25, 34.0, 0.001)
			_hiss(0.0, 0.006, 0.4, 0.7, 0.3, 0.0005, 400.0)
		"bell":     # the shop door: ding, dong
			_start(1.15)
			_chime(1318.5, 0.0, 0.85, 1.0, 5.0)
			_tone(1323.0, 0.0, 0.85, 0.35, 5.5)
			_chime(1046.5, 0.18, 0.95, 0.9, 4.5)
			_tone(1050.0, 0.18, 0.95, 0.3, 5.0)
		"good":     # up the marimba
			_start(0.75)
			_marimba(523.3, 0.0, 0.25, 0.8)
			_marimba(659.3, 0.085, 0.25, 0.85)
			_marimba(784.0, 0.17, 0.25, 0.9)
			_marimba(1046.5, 0.255, 0.48, 1.0)
			_chime(2093.0, 0.255, 0.4, 0.15, 10.0)
		"bad":      # wah, waaah
			_start(0.75)
			_wah(330.0, 294.0, 0.0, 0.21, 0.9, 0.0)
			_wah(277.0, 208.0, 0.23, 0.5, 1.0, 0.03)
		"kaching":  # the drawer rattles, thumps open, and the bell rings
			_start(0.85)
			_hiss(0.0, 0.035, 0.5, 0.7, 0.2, 0.002, 70.0)
			_hiss(0.045, 0.045, 0.6, 0.7, 0.2, 0.002, 60.0)
			_glide(260.0, 150.0, 0.0, 0.1, 0.6, 35.0)
			_chime(1046.5, 0.1, 0.55, 0.7, 7.0)
			_chime(1318.5, 0.1, 0.6, 0.7, 6.5)
			_chime(1568.0, 0.17, 0.66, 0.8, 5.5)
		"chip":     # crack, and the bits fall on the bench
			_start(0.5)
			_hiss(0.0, 0.03, 1.0, 0.85, 0.2, 0.001, 110.0)
			_glide(1900.0, 420.0, 0.0, 0.05, 0.8, 55.0)
			_glide(240.0, 90.0, 0.0, 0.16, 0.8, 20.0)
			for bit in [[0.1, 2900.0], [0.155, 2300.0], [0.21, 3300.0], [0.29, 2600.0], [0.36, 3000.0]]:
				_glide(bit[1], bit[1] * 0.8, bit[0], 0.03, 0.22, 130.0)
				_hiss(bit[0], 0.015, 0.2, 0.7, 0.2, 0.001, 200.0)
		"scrape":   # the lap biting where it should not
			_start(0.17)
			_hiss(0.0, 0.16, 0.8, 0.8, 0.25, 0.03, 9.0)
			_wah(1480.0, 1330.0, 0.0, 0.16, 0.5, 0.05)
			_wah(1975.0, 1810.0, 0.0, 0.15, 0.3, 0.05)
		"lock":     # cl-ick, into place
			_start(0.22)
			_hiss(0.0, 0.008, 0.5, 0.6, 0.15, 0.001, 250.0)
			_glide(700.0, 480.0, 0.0, 0.035, 0.6, 90.0)
			_hiss(0.055, 0.008, 0.7, 0.7, 0.2, 0.001, 250.0)
			_glide(1150.0, 820.0, 0.055, 0.045, 1.0, 70.0)
			_tone(1760.0, 0.058, 0.15, 0.35, 28.0)
		"buy":      # a box on a wooden shelf, then the till bell
			_start(0.58)
			_wood(0.0, 1.0)
			_wood(0.095, 0.6)
			_chime(1568.0, 0.21, 0.36, 0.55, 9.0)
			_tone(1574.0, 0.21, 0.36, 0.2, 10.0)
		"stamp":    # thump, and the stamp lifts off
			_start(0.22)
			_glide(230.0, 80.0, 0.0, 0.14, 1.0, 22.0)
			_glide(480.0, 200.0, 0.0, 0.05, 0.4, 60.0)
			_hiss(0.0, 0.045, 0.9, 0.3, 0.05, 0.002, 60.0)
			_hiss(0.13, 0.05, 0.2, 0.5, 0.15, 0.01, 50.0)
		"hire":     # fwip, hel-lo!
			_start(0.78)
			_glide(420.0, 940.0, 0.0, 0.17, 0.45, 3.0, 0.02)
			_marimba(659.3, 0.18, 0.2, 0.9)
			_marimba(1046.5, 0.32, 0.44, 1.0)
			_marimba(784.0, 0.32, 0.44, 0.5)
			_chime(2093.0, 0.32, 0.4, 0.12, 10.0)
		"sparkle":  # a finished stone catches the light
			_start(1.15)
			var notes := [1046.5, 1318.5, 1568.0, 2093.0, 2637.0]
			for i in notes.size():
				_chime(notes[i], i * 0.065, 0.75, 0.7 - i * 0.06, 6.0)
			_chime(3136.0, 0.45, 0.35, 0.18, 12.0)
			_chime(2637.0, 0.58, 0.35, 0.15, 12.0)
			_chime(3520.0, 0.7, 0.4, 0.12, 11.0)
		"levelup":  # ta ta ta taaa
			_start(1.45)
			var run := [392.0, 523.3, 659.3]
			for i in run.size():
				_horn(run[i], i * 0.12, 0.13, 0.8)
				_marimba(run[i] * 2.0, i * 0.12, 0.2, 0.3)
			for f in [523.3, 659.3, 784.0, 1046.5]:
				_horn(f, 0.38, 1.0, 0.5)
			_marimba(1568.0, 0.38, 0.5, 0.35)
			_chime(2093.0, 0.5, 0.8, 0.2, 5.0)
			_chime(2637.0, 0.62, 0.7, 0.15, 6.0)
	return _finish(PEAK[sound])

## A short breath of stone on the lap. Played every 0.1 s: each fades in as the last fades out.
func _make_grind(which: int) -> AudioStreamWAV:
	const LONG := 0.18
	const FADE := 0.065
	_start(LONG)
	var rng := RandomNumberGenerator.new()
	rng.seed = 31 + which * 17
	var high := 0.0
	var low := 0.0
	var bite: float = [0.42, 0.36, 0.48, 0.4][which]
	var flutter: float = [34.0, 41.0, 29.0, 47.0][which]
	for i in _buf.size():
		var t := i / float(RATE)
		var white := rng.randf_range(-1.0, 1.0)
		high += (white - high) * bite
		low += (white - low) * 0.07
		var env := sin(PI * 0.5 * clampf(minf(t, LONG - t) / FADE, 0.0, 1.0))
		_buf[i] = (high - low) * env * (1.0 + 0.2 * sin(TAU * flutter * t))
	return _finish(PEAK["grind"])

# ---------------------------------------------------------------- the instruments

func _start(seconds: float) -> void:
	_buf = PackedFloat32Array()
	_buf.resize(int(seconds * RATE))

## A plain sine that dies away. Worked out from the two samples before, which is quick.
func _tone(freq: float, at: float, length: float, volume: float, decay: float, attack := 0.004) -> void:
	var start := int(at * RATE)
	var count := mini(int(length * RATE), _buf.size() - start)
	var step := TAU * freq / RATE
	var k := 2.0 * cos(step)
	var y1 := -sin(step)
	var y2 := -sin(2.0 * step)
	var env := volume
	var fall := exp(-decay / RATE)
	var rise := 1.0 / (attack * RATE)
	for i in count:
		var y := k * y1 - y2
		y2 = y1
		y1 = y
		_buf[start + i] += y * env * minf(1.0, i * rise) * (1.0 - float(i) / count)
		env *= fall

## A sine whose pitch slides from f0 to f1.
func _glide(f0: float, f1: float, at: float, length: float, volume: float, decay: float, attack := 0.003) -> void:
	var start := int(at * RATE)
	var count := mini(int(length * RATE), _buf.size() - start)
	var phase := 0.0
	var f := f0
	var slide := pow(f1 / f0, 1.0 / count)
	var env := volume
	var fall := exp(-decay / RATE)
	var rise := 1.0 / (attack * RATE)
	for i in count:
		phase += TAU * f / RATE
		f *= slide
		_buf[start + i] += sin(phase) * env * minf(1.0, i * rise) * (1.0 - float(i) / count)
		env *= fall

## Noise between two soft filters: nearer 1.0 is brighter.
func _hiss(at: float, length: float, volume: float, bright: float, dull: float, attack: float, decay: float) -> void:
	var start := int(at * RATE)
	var count := mini(int(length * RATE), _buf.size() - start)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7 + start
	var high := 0.0
	var low := 0.0
	var env := volume
	var fall := exp(-decay / RATE)
	var rise := 1.0 / (attack * RATE)
	for i in count:
		var white := rng.randf_range(-1.0, 1.0)
		high += (white - high) * bright
		low += (white - low) * dull
		_buf[start + i] += (high - low) * env * minf(1.0, i * rise) * (1.0 - float(i) / count)
		env *= fall

## A little bell or glockenspiel bar.
func _chime(freq: float, at: float, length: float, volume: float, decay: float) -> void:
	_tone(freq, at, length, volume, decay)
	_tone(freq * 2.0, at, length * 0.6, volume * 0.18, decay * 1.8)
	if freq * 2.76 < 9000.0:
		_tone(freq * 2.76, at, length * 0.3, volume * 0.12, decay * 4.0, 0.002)

func _marimba(freq: float, at: float, length: float, volume: float) -> void:
	var decay := 4.0 / length
	_tone(freq, at, length, volume, decay, 0.006)
	_tone(freq * 2.0, at, length * 0.6, volume * 0.14, decay * 2.0, 0.006)
	_tone(freq * 3.93, at, minf(length, 0.07), volume * 0.2, 50.0, 0.002)

## A round toy trumpet.
func _horn(freq: float, at: float, length: float, volume: float) -> void:
	var decay := 2.2 / maxf(length, 0.3)
	_tone(freq, at, length, volume, decay, 0.018)
	_tone(freq * 2.0, at, length, volume * 0.35, decay * 1.4, 0.025)
	_tone(freq * 3.0, at, length, volume * 0.14, decay * 2.0, 0.03)

## A muted trombone's "wah": the upper harmonics open and close, and it can wobble.
func _wah(f0: float, f1: float, at: float, length: float, volume: float, wobble: float) -> void:
	var start := int(at * RATE)
	var count := mini(int(length * RATE), _buf.size() - start)
	var phase := 0.0
	for i in count:
		var x := float(i) / count
		var t := i / float(RATE)
		var f := lerpf(f0, f1, x) * (1.0 + wobble * sin(TAU * 6.5 * t) * x)
		phase += TAU * f / RATE
		var open := sin(PI * x)
		var y := sin(phase) + sin(phase * 2.0) * 0.5 * open + sin(phase * 3.0) * 0.28 * open * open
		_buf[start + i] += y * volume * minf(1.0, t / 0.02) * minf(1.0, (1.0 - x) * 3.0)

## A knock on a wooden shelf.
func _wood(at: float, volume: float) -> void:
	_glide(240.0, 180.0, at, 0.11, volume, 34.0)
	_tone(521.0, at, 0.08, volume * 0.55, 55.0, 0.002)
	_tone(1130.0, at, 0.035, volume * 0.2, 110.0, 0.001)
	_hiss(at, 0.012, volume * 0.5, 0.45, 0.1, 0.001, 200.0)

## Sets the loudest sample to `peak`, rounds off the very end so it cannot click, and packs it.
func _finish(peak: float) -> AudioStreamWAV:
	var count := _buf.size()
	var loudest := 0.0001
	for i in count:
		loudest = maxf(loudest, absf(_buf[i]))
	var gain := peak * 32767.0 / loudest
	var bytes := PackedByteArray()
	bytes.resize(count * 2)
	var tail := RATE / 200
	for i in count:
		bytes.encode_s16(i * 2, int(_buf[i] * gain * minf(1.0, float(count - 1 - i) / tail)))
	_buf = PackedFloat32Array()
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.data = bytes
	return w
