import { createRadio } from './radio.js';

// Everything is synthesized: wind, a four-cylinder engine, rocket roar, chimes, pops,
// and a breezy little menu tune scheduled on the audio clock.
let ctx, master, sfxBus, musicBus, menuBus, noiseBuf, radio;
let station = null;
let wind, windEq, engine, engineEq, engineGain, jet, jetGain, jetEq;
let soundOn = true, musicOn = true, nextBar = 0, bar = 0, playingMusic = false;

export function init() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = soundOn ? .8 : 0; master.connect(ctx.destination);
  sfxBus = gain(master, 1);
  musicBus = gain(master, musicOn ? .32 : 0);
  menuBus = gain(musicBus, playingMusic ? 1 : 0);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0, b = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = .97 * b + .03 * w; d[i] = w * .4 + b * 2.2; }
  // Wind: looping noise through a moving band-pass.
  windEq = ctx.createBiquadFilter(); windEq.type = 'bandpass'; windEq.Q.value = .7; windEq.frequency.value = 400;
  wind = gain(sfxBus, 0);
  const wsrc = ctx.createBufferSource(); wsrc.buffer = noiseBuf; wsrc.loop = true;
  wsrc.connect(windEq).connect(wind); wsrc.start();
  // Engine: two detuned saws, low-passed.
  engineEq = ctx.createBiquadFilter(); engineEq.type = 'lowpass'; engineEq.frequency.value = 600;
  engineGain = gain(sfxBus, 0);
  engineEq.connect(engineGain);
  engine = [0, 1].map(i => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 60 + i * 1.5; o.connect(engineEq); o.start(); return o; });
  // Rocket: noise low-passed, plus crackle.
  jetEq = ctx.createBiquadFilter(); jetEq.type = 'lowpass'; jetEq.frequency.value = 900;
  jetGain = gain(sfxBus, 0);
  const jsrc = ctx.createBufferSource(); jsrc.buffer = noiseBuf; jsrc.loop = true; jsrc.playbackRate.value = .7;
  jsrc.connect(jetEq).connect(jetGain); jsrc.start(0, .5);
  syncRadio();
  setInterval(scheduleMusic, 120);
}

function gain(out, v) { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; }
const ease = (p, v, t = .08) => p.setTargetAtTime(v, ctx.currentTime, t);

export function setSound(on) { soundOn = on; if (ctx) ease(master.gain, on ? .8 : 0, .05); }
export function setMusic(on) { musicOn = on; if (ctx) ease(musicBus.gain, on ? .32 : 0, .2); }
// A separate menu fader cuts the tail of the scheduled menu bar on takeoff.
export function menuMusic(on) {
  if (on === playingMusic) return;
  playingMusic = on;
  if (!ctx) return;
  ease(menuBus.gain, on ? 1 : 0, .06);
  if (on) nextBar = Math.max(nextBar, ctx.currentTime + .1);
}

function syncRadio() {
  if (!ctx) return;
  if (station !== null) radio ??= createRadio(ctx, musicBus);
  radio?.tune(station);
}
export function flightMusic(index) {
  station = index;
  syncRadio();
}

// Per-frame mix: airspeed (m/s), engine throttle 0..1 (or -1 off), rocket 0..1.
export function update({ air = 0, throttle = -1, rpm = 0, rocket = 0, quiet = false }) {
  if (!ctx) return;
  // Keep the wind and motor under the music, with warnings at full volume.
  const mix = station !== null && musicOn ? .35 : 1;
  const w = quiet ? 0 : Math.min(1, air / 45);
  ease(wind.gain, mix * (w * w * .5 + (air > 1 && !quiet ? .02 : 0)), .15);
  ease(windEq.frequency, 250 + w * 1100, .2);
  ease(engineGain.gain, throttle < 0 || quiet ? 0 : mix * (.05 + throttle * .09), .1);
  const f = 38 + rpm * 70;
  engine.forEach((o, i) => ease(o.frequency, f * (1 + i * .012), .12));
  ease(engineEq.frequency, 300 + Math.max(0, throttle) * 1600, .1);
  ease(jetGain.gain, quiet ? 0 : mix * rocket * .55, .05);
  ease(jetEq.frequency, 500 + rocket * 1800, .05);
}

function tone(freq, t0, dur, type = 'triangle', vol = .2, out = sfxBus) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .01);
  g.gain.exponentialRampToValueAtTime(.0008, t0 + dur);
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + .05);
  return o;
}
function burst(t0, dur, freq, vol, type = 'lowpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur);
  s.connect(f).connect(g).connect(sfxBus); s.start(t0, Math.random()); s.stop(t0 + dur + .05);
}
const hz = n => 440 * 2 ** ((n - 69) / 12);

export function sfx(name) {
  if (!ctx) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'ring': [76, 81, 88].forEach((n, i) => tone(hz(n), t + i * .06, .35, 'triangle', .16)); break;
    case 'pop': burst(t, .12, 3000, .6, 'highpass'); tone(hz(84), t, .15, 'square', .06); break;
    case 'pad': [72, 79, 84, 91].forEach((n, i) => tone(hz(n), t + i * .07, .4, 'sine', .18)); break;
    case 'touch': burst(t, .25, 300, .5); break;
    case 'land': burst(t, .3, 260, .6); [67, 71, 74, 79].forEach((n, i) => tone(hz(n), t + .15 + i * .09, .5, 'triangle', .14)); break;
    case 'crash': burst(t, 1.2, 600, 1.2); burst(t, .5, 120, 1.4); tone(90, t, .6, 'sawtooth', .2); break;
    case 'chute': burst(t, .5, 1800, .7, 'bandpass'); break;
    case 'click': tone(hz(84), t, .05, 'square', .04); break;
    case 'warn': tone(hz(86), t, .12, 'square', .07); tone(hz(86), t + .16, .12, 'square', .07); break;
    case 'jingle': [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => tone(hz(n), t + i * .11, .4, 'triangle', .16)); break;
  }
}

// Menu tune: I–vi–IV–V in D, bass, soft pad chords and a lazy arpeggio. 112 bpm.
const CHORDS = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]];
const MELODY = [[74, 0], [76, 1], [78, 2], [81, 3.5], [78, 5], [76, 6], [74, 7], [71, 9], [74, 10], [73, 12], [71, 13], [69, 14],
  [74, 16], [76, 17], [78, 18], [81, 19.5], [83, 21], [81, 22], [78, 23], [76, 25], [78, 26], [76, 28], [73, 29], [74, 30]];
function scheduleMusic() {
  radio?.schedule();
  if (!playingMusic) return;
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime+.02;
  const beat = 60 / 112;
  while (nextBar < ctx.currentTime + .5) {
    const t0 = nextBar, ch = CHORDS[bar % 4];
    tone(hz(ch[0] - 24), t0, beat * 1.8, 'triangle', .22, menuBus);
    tone(hz(ch[0] - 24), t0 + beat * 2, beat * 1.8, 'triangle', .18, menuBus);
    ch.forEach(n => tone(hz(n), t0, beat * 3.8, 'sine', .05, menuBus));
    for (let i = 0; i < 8; i++) tone(hz(ch[i % 3] + 12), t0 + i * beat / 2, beat * .45, 'triangle', .035, menuBus);
    const half = (bar % 8) * 4;
    for (const [n, at] of MELODY) if (at >= half && at < half + 4) tone(hz(n), t0 + (at - half) * beat, beat * .9, 'square', .025, menuBus);
    nextBar += beat * 4; bar++;
  }
}
