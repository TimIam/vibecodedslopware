// All sound is made here. Far sounds arrive late, at 343 m/s.
let ac, out, noise, eng = null, muted = false;
export function start() { if (ac) { ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const c = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.7; out.connect(c).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
export function mute(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.7; }
function burst(at, dur, f0, f1, gain, type = "lowpass", q = 0.7) { if (gain < 0.002) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 2); s.stop(at + dur + 0.05); }
function tone(at, f, dur, gain, type = "square") { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(gain, at); g.gain.setValueAtTime(gain, at + dur * 0.8); g.gain.linearRampToValueAtTime(0, at + dur); o.connect(g).connect(out); o.start(at); o.stop(at + dur); }
let shots = 0;
export function event(e, ear, under) {
  if (!ac || ac.state !== "running") return; const p = e.p || ear, d = Math.hypot(p[0] - ear[0], p[1] - ear[1], p[2] - ear[2]), at = ac.currentTime + Math.min(6, d / 343), near = 1 / (1 + d / 90), low = under ? 0.25 : 1;
  if (e.type === "blast") { const s = Math.cbrt(e.W) / 9.5; burst(at, 1 + 3.2 * s, 1800 * low / (1 + d / 500), 30, Math.min(1.6, 2.6 * s * Math.sqrt(near))); burst(at, 0.12, 6000 * low, 400, 0.9 * s * near); }
  else if (e.type === "shot") { if ((shots = shots * 0.9 + 1) < 7) burst(at, e.aa ? 0.1 : 0.14, e.aa ? 1500 : 900, 160, 0.5 * Math.sqrt(near) * low); }
  else if (e.type === "sam") { burst(at, 3.4, 900, 300, 0.9 * Math.sqrt(near), "bandpass"); }
  else if (e.type === "burst" || e.type === "flak") burst(at, 0.5, 1600, 80, 0.7 * near);
  else if (e.type === "splash" || e.type === "slam") burst(at, 0.7, 2600, 300, 0.5 * near, "bandpass");
  else if (e.type === "hit") burst(at, 0.09, 5000, 1200, 0.6 * near, "bandpass", 3);
  else if (e.type === "boom" || e.type === "fail") { burst(at, 1.4, 500, 60, 1.1 * Math.sqrt(near)); burst(at + 0.1, 0.9, 1900, 300, 0.4 * near, "bandpass", 8); }
  else if (e.type === "alarm") for (let i = 0; i < 4; i++) { tone(ac.currentTime + i * 0.9, 440, 0.45, 0.05, "sawtooth"); tone(ac.currentTime + i * 0.9 + 0.45, 590, 0.45, 0.05, "sawtooth"); }
  else if (e.type === "beep") tone(ac.currentTime, e.f || 1200, 0.07, 0.06);
}
export function engine(v, under) { // one loop, retuned for whatever you are riding
  if (!ac) return; const t = ac.currentTime; if (!eng) { const o = ac.createOscillator(), o2 = ac.createOscillator(), n = ac.createBufferSource(), f = ac.createBiquadFilter(), fg = ac.createGain(), g = ac.createGain(); o.type = "sawtooth"; o2.type = "square"; n.buffer = noise; n.loop = true; f.type = "lowpass"; const og = ac.createGain(); og.gain.value = 0.35; o.connect(og); o2.connect(og); og.connect(f); n.connect(fg).connect(f); f.connect(g).connect(out); g.gain.value = 0; o.start(); o2.start(); n.start(); eng = { o, o2, f, fg, g }; }
  let f = 60, cut = 500, nz = 0.4, g = 0; if (v) { const s = Math.abs(v.speed), T = v.a.type; if (T === "boat") { const p = Math.abs(v.pow || 0) * (v.foul >= 1 ? 0.1 : 1); f = 48 + p * 62 + s; cut = 380 + p * 500; nz = 0.25 + s * 0.02; g = 0.06 + 0.13 * p; } else if (T === "sub") { f = 40 + s * 6; cut = 160; nz = 0.7; g = 0.12; } else if (T === "wing") { const pr = v.key === "liutyi"; f = pr ? 82 : 210; cut = pr ? 700 : 1500; nz = pr ? 0.3 : 1.3; g = pr ? 0.16 : 0.13; } else if (T === "ballistic") { f = 40; cut = 900 + (v.p[1] < 9000 ? 1200 : 0); nz = 1.8; g = v.p[1] < 12000 ? 0.16 : 0.03; } else { f = (v.key === "fpv" ? 230 : 95) * (0.7 + 0.03 * (v.T || 9)); cut = 2200; nz = 0.15; g = 0.07; } }
  if (under) cut = Math.min(cut, 200); for (const [p, x] of [[eng.o.frequency, f], [eng.o2.frequency, f * 1.505], [eng.f.frequency, cut], [eng.fg.gain, nz], [eng.g.gain, g]]) p.setTargetAtTime(x, t, 0.12);
}
