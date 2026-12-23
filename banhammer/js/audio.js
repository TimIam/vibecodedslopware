// Small synth sounds. Nothing plays until the first click.
let ctx, out, noise; export let muted = localStorage.getItem('banhammer.mute') === '1';
export function wake() { if (ctx) { ctx.resume(); return; } try { ctx = new AudioContext(); } catch { return; } out = ctx.createGain(); out.gain.value = muted ? 0 : .5; out.connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
export function setMute(m) { muted = m; localStorage.setItem('banhammer.mute', m ? '1' : '0'); if (out) out.gain.value = m ? 0 : .5; }
function tone(f, f2, t, v, type = 'square', at = 0) { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(out); o.start(n); o.stop(n + t); }
function hiss(f, t, v, type = 'bandpass') { if (!ctx) return; const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), n = ctx.currentTime; s.buffer = noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(out); s.start(n, Math.random() * .5); s.stop(n + t); }
export const sfx = {
  dig: v => hiss(700, .09, .5 * v), hit: v => { hiss(1500, .07, .5 * v); tone(190, 80, .09, .2 * v, 'triangle'); }, place: v => tone(260, 170, .06, .2 * v, 'triangle'),
  click: () => tone(620, 480, .05, .12), report: () => { tone(660, 660, .09, .13); tone(880, 880, .13, .13, 'square', .1); }, clip: () => { hiss(4200, .05, .5); hiss(2600, .09, .3); },
  alarm: () => { for (let k = 0; k < 3; k++) tone(980, 620, .14, .16, 'square', k * .16); }, drop: () => tone(900, 120, .42, .16, 'sawtooth'), slam: () => { hiss(180, .7, 1.6, 'lowpass'); tone(110, 28, .6, .7, 'sine'); hiss(2400, .12, .5); }, end: () => { [392, 330, 262].forEach((f, k) => tone(f, f, .3, .14, 'triangle', k * .22)); },
};
