// Every noise and every tune is a slice of snd/film.mp3, which is cut from the 1928 soundtrack (tools/mix.py).
let ctx, buf, map, master, musicGain, music = null, want = null, muted = localStorage.getItem("toot-mute") === "1";
export async function load() { map = await (await fetch("snd/film.json")).json(); load.raw = await (await fetch("snd/film.mp3")).arrayBuffer(); }
export async function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    const c = ctx.createDynamicsCompressor(); master.connect(c).connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.connect(master); buf = await ctx.decodeAudioData(load.raw.slice(0)); if (want) tune(want);
  }
  if (ctx.state !== "running") ctx.resume(); // iPhones also use "interrupted", after a call or a locked screen
}
export const wakeIfOn = () => { if (ctx) wake(); };
export function mute(on) { if (on !== undefined) { muted = on; localStorage.setItem("toot-mute", on ? "1" : "0"); if (master) master.gain.value = on ? 0 : 0.9; } return muted; }
export function play(name, { vol = 0.6, rate = 1, pan = 0, max } = {}) {
  const s = map?.[name]; if (!buf || !s) return;
  const n = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); n.buffer = buf; n.playbackRate.value = rate; g.gain.value = vol; p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
  n.connect(g).connect(p).connect(master); const d = Math.min(s.d, max || 99); n.start(0, s.t, d);
  if (max && max < s.d) { const e = ctx.currentTime + d / rate; g.gain.setValueAtTime(vol, e - 0.05); g.gain.linearRampToValueAtTime(0, e); }
}
export function tune(name, vol = 0.42) {
  want = name; if (!buf) return;
  if (music) { const m = music; m.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); m.n.stop(ctx.currentTime + 0.9); music = null; }
  if (!name) return; const s = map[name], n = ctx.createBufferSource(), g = ctx.createGain();
  n.buffer = buf; n.loop = true; n.loopStart = s.t; n.loopEnd = s.t + s.d; g.gain.value = vol; n.connect(g).connect(musicGain); n.start(0, s.t); music = { n, g };
}
export function duck(to = 0.35, time = 0.35) { if (!musicGain) return; const t = ctx.currentTime; musicGain.gain.cancelScheduledValues(t); musicGain.gain.setTargetAtTime(to, t, 0.02); musicGain.gain.setTargetAtTime(1, t + time, 0.25); }

// "Turkey in the Straw" (traditional), the tune the film is built around. You play it one note at a time by collecting it.
const T = [71, 69, 67, 66, 67, 69, 67, 62, 59, 60, 62, 64, 62, 59, 62, 67, 69, 71, 71, 69, 67, 69, 71, 69, 67, 66, 67, 69, 67, 62, 59, 60, 62, 64, 62, 59, 62, 67, 69, 71, 74, 71, 69, 67, 69, 71, 67, 67,
  71, 74, 74, 71, 74, 74, 72, 76, 76, 72, 76, 76, 74, 71, 74, 71, 69, 67, 69, 71, 69, 67, 64, 62, 67, 67];
let at = 0; const VOICE = { toot1: 0.4, plink: 0.75, honk: 0.5 };
// The loops are not at modern pitch, so film.json gives each one its measured keynote ("key", in semitones) and the notes are tuned to it.
export function melody(voice, over) {
  const m = T[at++ % T.length] - 67, has = 69 + 12 * Math.log2((map?.[voice]?.f || 440) / 440), key = map?.[over]?.key ?? 7; const home = key + 12 * Math.round((has - key) / 12);
  play(voice, { rate: 2 ** ((home + m - has) / 12), vol: VOICE[voice] || 0.5, max: 0.34 });
}
export function melodyReset() { at = 0; }
