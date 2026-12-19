// Every sound is synthesized: the tip whirring on the table, edge clacks, gelt clinking, a little
// bell run for a Gimel. Material matters: wood tocks, metal rings, glass pings.
let ctx = null, master = null, muted = false;
try { muted = localStorage.getItem('dreidel-muted') === '1'; } catch (e) {}
let noiseBuf = null, whir = null;

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14;
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
export function unlock() { const c = init(); if (c && c.state === 'suspended') c.resume(); }
export function setMuted(m) { muted = m; try { localStorage.setItem('dreidel-muted', m ? '1' : '0'); } catch (e) {} if (master) master.gain.value = m ? 0 : 0.8; }
export const isMuted = () => muted;

function noise(t, dur, freq, q, gain, type = 'bandpass') {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(t, freq, dur, gain, type = 'sine') {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const MAT = { wood: 'wood', painted: 'wood', olive: 'wood', ceramic: 'ceramic', stone: 'ceramic', metal: 'metal', glass: 'glass', glow: 'glass' };

// One knock of the dreidel on the table.
export function knock(kind, v, matKind = 'wood') {
  if (!init() || muted) return;
  const t = ctx.currentTime, m = MAT[matKind] || 'wood', a = 0.15 + v * 0.6;
  noise(t, 0.05, m === 'wood' ? 1800 : 3500, 1.2, a * 0.5);
  if (m === 'wood') { tone(t, 620 + Math.random() * 120, 0.07, a * 0.45, 'triangle'); tone(t, 1240, 0.04, a * 0.15); }
  else if (m === 'ceramic') { tone(t, 1900 + Math.random() * 200, 0.12, a * 0.25); tone(t, 3100, 0.08, a * 0.12); }
  else if (m === 'metal') { for (const [f, d] of [[1630, 0.5], [2710, 0.35], [4120, 0.25]]) tone(t, f * (0.97 + Math.random() * 0.06), d * (0.4 + v), a * 0.12); }
  else { for (const [f, d] of [[2900, 0.4], [4700, 0.3], [6900, 0.2]]) tone(t, f * (0.98 + Math.random() * 0.04), d, a * 0.08); }
  if (kind === 'scrape') noise(t, 0.25, 900, 0.7, 0.12);
}

// The whir of the tip while it spins: filtered noise, pulsed four times per turn.
export function whirStart() {
  if (!init() || muted || whir) return;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.value = 0;
  const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 40;
  const lg = ctx.createGain(); lg.gain.value = 0;
  lfo.connect(lg); lg.connect(g.gain);
  s.connect(f); f.connect(g); g.connect(master); s.start(); lfo.start();
  whir = { s, f, g, lfo, lg };
}
export function whirSet(rate, phase) {
  if (!whir) return;
  const t = ctx.currentTime;
  const on = phase === 1 ? Math.min(0.09, 0.025 + rate * 0.004) : phase === 3 ? 0.02 : 0;
  whir.g.gain.setTargetAtTime(on, t, 0.05);
  whir.lg.gain.setTargetAtTime(on * 0.8, t, 0.05);
  whir.lfo.frequency.setTargetAtTime(Math.max(3, rate * 4), t, 0.05);
  whir.f.frequency.setTargetAtTime(700 + rate * 90, t, 0.1);
}
export function whirStop() {
  if (!whir) return;
  const w = whir; whir = null;
  w.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => { try { w.s.stop(); w.lfo.stop(); } catch (e) {} }, 300);
}

export function coin(v = 0.6) {
  if (!init() || muted) return;
  const t = ctx.currentTime;
  for (const f of [3150, 4720, 6230]) tone(t, f * (0.96 + Math.random() * 0.08), 0.09 + Math.random() * 0.06, 0.035 * v);
  noise(t, 0.02, 6000, 2, 0.04 * v);
}
export function chime(kind) {
  if (!init() || muted) return;
  const t = ctx.currentTime;
  const notes = kind === 'gimel' ? [523, 659, 784, 1047, 1319] : kind === 'hey' ? [523, 659, 784] : kind === 'shin' ? [392, 330] : kind === 'bonus' ? [659, 784, 988, 1319] : [440];
  notes.forEach((n, i) => { tone(t + i * 0.09, n, 0.6, 0.07); tone(t + i * 0.09, n * 2, 0.3, 0.02); });
}
export function click() { if (!init() || muted) return; tone(ctx.currentTime, 1800, 0.03, 0.04, 'triangle'); }
export function tick(p) { if (!init() || muted) return; tone(ctx.currentTime, 500 + p * 900, 0.025, 0.02, 'square'); }
