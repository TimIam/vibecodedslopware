// All instruments and effects are synthesized locally. Schedule music against
// the audio clock so a long render frame doesn't pull the rhythm out of time.
let ctx, master, band, motor, rpm, whine, wake, wind, samples;
let audible = false, musicOn = false, racing = false, boosting = false;
let nextBeat, step, timer;
const hz = note => 440 * 2 ** ((note - 69) / 12);
const ease = (param, target, time = .04) => param.setTargetAtTime(target, ctx.currentTime, time);

function gain(out, value = 0) {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(out);
  return g;
}

function noise(out, filter, freq, loop = false) {
  const src = ctx.createBufferSource(), eq = ctx.createBiquadFilter();
  src.buffer = samples;
  src.loop = loop;
  eq.type = filter;
  eq.frequency.value = freq;
  src.connect(eq).connect(out);
  if (loop) src.start(0, Math.random());
  return src;
}

function oscillator(out, shape, frequency) {
  const o = ctx.createOscillator();
  if (typeof shape === 'string') o.type = shape;
  else o.setPeriodicWave(shape);
  o.frequency.value = frequency;
  o.connect(out);
  return o;
}

function initialize(AC) {
  ctx = new AC();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 6;
  limiter.connect(ctx.destination);
  master = gain(limiter);
  band = gain(master);
  samples = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = samples.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // A low firing pulse plus a slightly detuned impeller harmonic. Subtle
  // pitch flutter keeps the engine alive under a sustained throttle.
  motor = gain(master);
  const wave = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0,1,.42,.28,.11,.17,.09,.035]));
  rpm = oscillator(motor, wave, 48);
  whine = oscillator(gain(motor, .23), 'triangle', 97);
  const vibration = oscillator(gain(rpm.frequency, 1.5), 'sine', 5.4);
  rpm.start(); whine.start(); vibration.start();
  wake = gain(master);
  wind = gain(master);
  noise(wake, 'bandpass', 1100, true);
  noise(wind, 'highpass', 4600, true);
  document.addEventListener('visibilitychange', () => {
    ease(master.gain, audible && !document.hidden ? .76 : 0);
    syncMusic();
  });
}

export function audio(enabled, music) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (enabled && AC && !ctx) {
    try { initialize(AC); } catch { return; }
  }
  if (!ctx) return;
  audible = !!enabled;
  musicOn = !!music;
  if (audible && ctx.state !== 'running') ctx.resume().catch(() => {});
  ease(master.gain, audible && !document.hidden ? .76 : 0, .015);
  syncMusic();
}

export function drive(speed, boost, airborne, running) {
  if (!ctx) return;
  if (!racing && !running) return;
  if (racing !== !!running) {
    racing = !!running;
    syncMusic();
  }
  const s = Math.min(1, Math.max(0, speed || 0));
  const rev = 47 + 99 * Math.sqrt(s) + (boost ? 26 : 0) + (airborne ? 19 : 0);
  ease(rpm.frequency, rev, .09);
  ease(whine.frequency, 2.018 * rev, .07);
  ease(motor.gain, racing ? .064 + s * .051 : 0);
  ease(wake.gain, racing && !airborne ? .29 * s : 0);
  ease(wind.gain, racing ? .044 * s * s + (boost ? .045 : 0) : 0);
  if (racing && audible && boost && !boosting) {
    burst(master, ctx.currentTime, .5, 1700, .35);
    tone(master, ctx.currentTime, 125, .44, .1, 'triangle', 710);
  }
  boosting = !!(boost && racing);
}

function envelope(out, time, duration, volume) {
  const g = gain(out);
  g.gain.setValueAtTime(0, time);
  g.gain.linearRampToValueAtTime(volume, time + .006);
  g.gain.exponentialRampToValueAtTime(.0001, time + duration);
  return g;
}

function tone(out, time, frequency, duration, volume, shape = 'sine', end = 0) {
  const o = oscillator(envelope(out, time, duration, volume), shape, frequency);
  if (end) {
    o.frequency.setValueAtTime(frequency, time);
    o.frequency.exponentialRampToValueAtTime(end, time + duration * .7);
  }
  o.start(time);
  o.stop(time + duration);
}

function burst(out, time, duration, frequency, volume) {
  const n = noise(envelope(out, time, duration, volume), 'bandpass', frequency);
  n.start(time, Math.random());
  n.stop(time + duration);
}

export function cue(type) {
  if (!ctx || !audible) return;
  const t = ctx.currentTime;
  const ring = (notes, spacing, length, level) => notes.forEach((n, i) =>
    tone(master, t + i * spacing, hz(n), length, level, 'triangle'));
  switch (type) {
    case 'click': tone(master, t, 960, .065, .13, 'sine', 580); break;
    case 'tick': ring([76], 0, .23, .24); break;
    case 'go': ring([76,81,88], .045, .54, .21); break;
    case 'gate': ring([81,88], .06, .28, .17); break;
    case 'jump':
      tone(master, t, 220, .4, .12, 'sine', 1020);
      burst(master, t, .24, 3600, .31);
      break;
    case 'land':
      tone(master, t, 135, .24, .22, 'sine', 38);
      burst(master, t, .57, 760, .59);
      burst(master, t + .045, .62, 3750, .32);
      break;
    case 'miss': tone(master, t, 265, .36, .23, 'triangle', 84); break;
    case 'finish':
      ring([69,73,76,81,85,88,93], .084, .59, .21);
      ring([69,76,81,85], .014, .97, .1);
      break;
  }
}

// 124 BPM. Four-bar A major groove with a changing eight-bar mallet hook.
const chords = [
  [38, 66,69,73], [40, 68,71,76], [37, 64,68,71], [42, 69,73,76]
];
const hook = [
  [81,0,76,78,0,81,85,0], [83,0,80,0,76,0,0,0],
  [80,0,76,73,0,76,80,0], [78,0,0,73,0,0,76,0],
  [81,0,85,0,88,85,81,0], [83,0,80,0,76,0,80,83],
  [85,0,80,0,76,0,73,0], [78,0,0,0,0,0,0,0]
];

function schedule() {
  const now = ctx.currentTime;
  if (nextBeat < now) nextBeat = now + .01;
  while (nextBeat < now + .15) {
    const t = nextBeat, beat = step % 8, bar = Math.floor(step / 8);
    const [root, ...chord] = chords[bar % 4];
    if (beat % 2 === 0) tone(band, t, 160, .2, .41, 'sine', 36);
    else burst(band, t, beat === 7 ? .17 : .08, 8100, .15);
    if (beat === 2 || beat === 6) {
      burst(band, t, .24, 2300, .32);
      burst(band, t + .018, .18, 5100, .19);
    }
    if ([0,3,4,7].includes(beat))
      tone(band, t, hz(root + (beat === 7 ? 12 : 0)), .33, .24, 'triangle');
    if ([1,3,6].includes(beat)) for (const n of chord)
      tone(band, t, hz(n), .32, .083, 'triangle');
    const note = hook[bar % 8][beat];
    if (note && (bar < 8 || beat < 4)) {
      tone(band, t, hz(note), .39, .128);
      tone(band, t, hz(note + 12), .1, .044);
      tone(band, t + .36, hz(note), .24, .036);
    }
    step = (step + 1) % 128;
    nextBeat += 30 / 124;
  }
}

function syncMusic() {
  const play = audible && musicOn && racing && !document.hidden;
  ease(band.gain, play ? .58 : 0, .026);
  if (play && !timer) {
    nextBeat = ctx.currentTime + .015;
    step = 0;
    schedule();
    timer = setInterval(schedule, 50);
  } else if (!play && timer) {
    clearInterval(timer);
    timer = null;
  }
}
