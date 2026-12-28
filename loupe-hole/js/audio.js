// Small bench noises, made in code. Silent until the first click.
let ac = null, on = true; try { on = localStorage.getItem("loupe-hole.sound") !== "0"; } catch {}
export const sound = { get on() { return on; }, toggle() { on = !on; try { localStorage.setItem("loupe-hole.sound", on ? "1" : "0"); } catch {} return on; } };
function ctx() { if (!on) return null; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch { return null; } return ac; }
function noise(t, dur, freq, gain, q = 1) { const c = ctx(); if (!c) return; const n = Math.ceil(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + t); }
function tone(t, dur, f0, f1, gain, type = "sine") { const c = ctx(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), a = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f0, a); o.frequency.exponentialRampToValueAtTime(f1, a + dur); g.gain.setValueAtTime(gain, a); g.gain.exponentialRampToValueAtTime(0.0001, a + dur); o.connect(g).connect(c.destination); o.start(a); o.stop(a + dur); }
export const sfx = {
  lamp() { noise(0, 0.03, 2600, 0.35, 2); noise(0.045, 0.02, 1500, 0.2, 2); }, tick() { noise(0, 0.012, 4200, 0.05, 4); }, tag() { noise(0, 0.05, 900, 0.25); tone(0, 0.08, 520, 480, 0.05); },
  nope() { tone(0, 0.09, 170, 150, 0.08, "triangle"); }, test() { tone(0, 0.5, 118, 122, 0.05, "sawtooth"); tone(0.5, 0.12, 1320, 1320, 0.05); }, stamp() { noise(0, 0.09, 180, 1.6, 0.8); noise(0.01, 0.05, 700, 0.6); }, paper() { noise(0, 0.22, 3200, 0.12, 0.6); },
};
