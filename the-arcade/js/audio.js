// A synthesized arcade: room hum, far-off machines, coin and button sounds. No files.
const KEY = 'slop-arcade-sound';

export function createAudio() {
  let ctx = null, master = null, timer = 0;
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}

  function tone(freq, at, length, { type = 'square', volume = 0.1, pan = 0, slide = 0 } = {}) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), place = ctx.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, at + length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    place.pan.value = pan;
    osc.connect(gain).connect(place).connect(master);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  // Now and then some cabinet across the room plays a few notes.
  function chatter() {
    if (ctx.state === 'running' && !document.hidden) {
      const scale = [0, 3, 5, 7, 10, 12, 15];
      const root = 220 * Math.pow(2, Math.floor(Math.random() * 3));
      const pan = Math.random() * 1.8 - 0.9;
      const notes = 2 + Math.floor(Math.random() * 6);
      const type = Math.random() < 0.5 ? 'square' : 'triangle';
      for (let i = 0; i < notes; i++) {
        const n = scale[Math.floor(Math.random() * scale.length)];
        tone(root * Math.pow(2, n / 12), ctx.currentTime + i * 0.09, 0.09, { type, volume: 0.012, pan });
      }
    }
    timer = setTimeout(chatter, 500 + Math.random() * 1600);
  }

  function start() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = on ? 0.8 : 0;
    master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) data[i] = last = last * 0.985 + (Math.random() * 2 - 1) * 0.05;
    const room = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), level = ctx.createGain();
    room.buffer = noise;
    room.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    level.gain.value = 0.1;
    room.connect(filter).connect(level).connect(master);
    room.start();
    for (const [f, v] of [[60, 0.012], [120, 0.006]]) {
      const hum = ctx.createOscillator(), g = ctx.createGain();
      hum.frequency.value = f;
      g.gain.value = v;
      hum.connect(g).connect(master);
      hum.start();
    }
    chatter();
  }

  const play = (fn) => () => { if (ctx && on) fn(ctx.currentTime); };

  return {
    start,
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
      start();
      if (master) master.gain.value = on ? 0.8 : 0;
      return on;
    },
    hover: play((t) => tone(880, t, 0.05, { volume: 0.025 })),
    select: play((t) => { tone(523, t, 0.08, { volume: 0.06 }); tone(784, t + 0.06, 0.1, { volume: 0.06 }); }),
    coin: play((t) => { tone(988, t, 0.09, { volume: 0.1 }); tone(1319, t + 0.085, 0.45, { volume: 0.1 }); }),
    back: play((t) => tone(392, t, 0.12, { volume: 0.05, slide: 0.6 })),
    mute(v) { if (ctx) (v ? ctx.suspend() : ctx.resume()); },
    stop() { clearTimeout(timer); },
  };
}
