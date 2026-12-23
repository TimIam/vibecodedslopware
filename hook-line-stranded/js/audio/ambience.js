// What a place sounds like when you put the rod down. Each location: breathing water, moving air, creatures and
// timber, all scheduled ahead on the audio clock with irregular timing so nothing audibly repeats.
import { clamp, lerp, rng, range } from './dsp.js';

// life: [voice, gain, every min s, every max s, {far: low-pass Hz, send, dock: true when it belongs to the pier, rate:[a,b]}]
export const PLACES = {
  castaway: {
    surf: { gain: 0.95, every: [4.6, 7.8], size: [0.45, 1], bright: 1 }, laps: 0.09, sea: 0.1, wind: { gain: 0.085, f: 420 }, leaves: 0.075,
    life: [['gull', 0.06, 9, 26, { far: 2600, send: 0.35 }], ['songbird', 0.035, 6, 17, { far: 4500, send: 0.25 }], ['dove', 0.035, 18, 42, { far: 1500, send: 0.3 }], ['dock_creak', 0.075, 6, 15, { dock: true }], ['rope_creak', 0.05, 9, 22, { dock: true }]],
  },
  mangrove: {
    level: 1.4,
    surf: null, laps: 0.085, sea: 0.02, wind: { gain: 0.035, f: 300 }, leaves: 0.03, loops: [['insects', 0.05], ['crickets', 0.04]],
    life: [['treefrog', 0.05, 2.2, 7, { far: 3400, send: 0.3 }], ['chorusfrog', 0.06, 3, 9, { far: 3000, send: 0.3 }], ['bullfrog', 0.15, 6, 17, { send: 0.3 }], ['heron', 0.05, 25, 60, { far: 1800, send: 0.5 }], ['drip', 0.09, 3, 9, { send: 0.3 }], ['plop', 0.05, 12, 30, { far: 1400, send: 0.35 }], ['dock_creak', 0.09, 5, 13, { dock: true }]],
  },
  frostfang: {
    level: 1.45,
    surf: null, laps: 0.12, sea: 0.05, wind: { gain: 0.17, f: 340, whistle: 0.022 }, leaves: 0,
    life: [['raven', 0.075, 16, 44, { far: 2200, send: 0.7 }], ['gull', 0.03, 22, 55, { far: 1500, send: 0.8 }], ['ice_ping', 0.085, 11, 32, { far: 3000, send: 0.8 }], ['snow_slide', 0.2, 50, 120, { send: 0.4 }], ['halyard', 0.05, 5, 15, { far: 3500, dock: true, send: 0.2 }], ['dock_creak', 0.085, 7, 18, { dock: true }], ['rope_creak', 0.06, 8, 20, { dock: true }]],
  },
  lantern: {
    level: 1.45,
    surf: null, laps: 0.12, sea: 0.04, wind: { gain: 0.05, f: 360 }, leaves: 0.022, loops: [['murmur', 0.09], ['crickets', 0.045]],
    life: [['bell_buoy', 0.09, 13, 32, { far: 2400, send: 0.45 }], ['bamboo_chime', 0.055, 6, 18, { send: 0.3 }], ['halyard', 0.045, 4, 12, { far: 3500, dock: true, send: 0.2 }], ['scops', 0.05, 7, 19, { far: 2500, send: 0.55 }], ['foghorn', 0.06, 55, 130, { far: 420, send: 0.6 }], ['dock_creak', 0.08, 5, 13, { dock: true }], ['rope_creak', 0.065, 5, 14, { dock: true }]],
  },
  ember: {
    surf: { gain: 0.72, every: [6, 9.5], size: [0.6, 1.1], bright: 0.75 }, laps: 0.08, sea: 0.08, wind: { gain: 0.07, f: 300 }, leaves: 0.03, rumble: 0.2, loops: [['crackle', 0.07]],
    life: [['boom', 0.3, 28, 75, { far: 700, send: 0.5 }], ['steam', 0.05, 11, 30, { far: 3200, send: 0.3 }], ['petrel', 0.04, 14, 38, { far: 2200, send: 0.45 }], ['dock_creak', 0.085, 6, 15, { dock: true }], ['rope_creak', 0.055, 8, 20, { dock: true }]],
  },
  open: {
    level: 1.35,
    surf: null, laps: 0.07, sea: 0.12, swell: 0.16, wind: { gain: 0.17, f: 460 }, leaves: 0, hull: true,
    life: [['hull_slap', 0.13, 1.8, 5, { rate: [0.8, 1.15] }], ['rope_creak', 0.075, 4, 11, {}], ['dock_creak', 0.08, 5, 13, { rate: [0.75, 1] }], ['halyard', 0.035, 6, 17, { far: 3200 }], ['gull', 0.035, 30, 80, { far: 1900, send: 0.3 }], ['whale', 0.075, 70, 170, { far: 700, send: 0.9 }]],
  },
};
export const voicesOf = id => (PLACES[id] || PLACES.castaway).life.map(l => l[0]).concat('lap');

export function createAmbience(eng, id, { seed = (Math.random() * 1e9) | 0, at = eng.ac.currentTime, fadeIn = 3 } = {}) {
  const { ac, bank, G } = eng, P = PLACES[id] || PLACES.castaway, R = rng(seed), every = (a, b) => range(R, a, b);
  const out = G(0, eng.buses.amb); out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(P.level || 1, at + fadeIn);
  const surf = G(1, out), laps = G(1, out), dock = G(1, out), air = G(1, out), srcs = [];
  const timers = []; let stopped = false, wind = null, rumble = null;
  const filt = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const bed = (b, gain, to, { rate = 1, wide = 0.7 } = {}) => [-wide, wide].map(pan => { const l = eng.loop(b, { at, gain, rate: rate * (pan < 0 ? 0.985 : 1.015), pan, to, offset: R() * b.duration }); srcs.push(l.src); return l; });
  const cycle = (first, fn) => timers.push({ t: at + first, fn });
  let pink, white;

  // one wave: gathers, breaks along the beach, then drains back through the sand
  function wave(t, size) {
    const S = P.surf, dir = R() < 0.5 ? -1 : 1, rise = every(1.5, 2.6), wash = every(1.0, 1.7), drain = every(2.2, 3.6), tb = t + rise, end = tb + wash + drain, pk = 1.15 * S.gain * size;
    const pan = ac.createStereoPanner(); pan.pan.setValueAtTime(-0.5 * dir, t); pan.pan.linearRampToValueAtTime(0.45 * dir, end); pan.connect(surf);
    const body = ac.createBufferSource(); body.buffer = pink; body.loop = true; const lp = filt('lowpass', 200, 0.5, G(0, pan)), g = ac.createGain(); lp.disconnect(); lp.connect(g); g.connect(pan); body.connect(lp);
    lp.frequency.setValueAtTime(170, t); lp.frequency.exponentialRampToValueAtTime(420, tb - 0.25); lp.frequency.exponentialRampToValueAtTime((1500 + 1500 * size) * S.bright, tb + 0.22); lp.frequency.exponentialRampToValueAtTime(800 * S.bright, tb + wash); lp.frequency.exponentialRampToValueAtTime(330, end);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk * 0.42, tb - 0.2); g.gain.linearRampToValueAtTime(pk, tb + 0.16); g.gain.exponentialRampToValueAtTime(pk * 0.42, tb + wash); g.gain.exponentialRampToValueAtTime(pk * 0.02, end - 0.1); g.gain.linearRampToValueAtTime(0, end);
    body.start(t, R() * 6); body.stop(end + 0.05);
    const his = ac.createBufferSource(); his.buffer = white; his.loop = true; const hg = ac.createGain(), bp = filt('bandpass', 2600, 0.45, hg), top = filt('lowpass', 5200, 0.3, pan); hg.connect(top); his.connect(bp);
    const h = 0.12 * S.gain * size * S.bright; bp.frequency.setValueAtTime(2100, tb); bp.frequency.linearRampToValueAtTime(3400, end);
    hg.gain.setValueAtTime(0, tb - 0.15); hg.gain.linearRampToValueAtTime(h, tb + 0.35); hg.gain.linearRampToValueAtTime(h * 0.75, tb + wash); hg.gain.linearRampToValueAtTime(0, end + 0.7);
    his.start(tb - 0.15, R() * 6); his.stop(end + 0.75);
    const foam = bank.peek(['loop', 'foam']); if (foam) { const s = eng.shot(foam, { at: tb + 0.2, gain: 0.0011, to: pan, offset: R() * 2, dur: wash + drain }); s.gain.gain.setValueAtTime(0.0011, tb + 0.2); s.gain.gain.linearRampToValueAtTime(0.16 * size * S.gain, tb + wash); s.gain.gain.linearRampToValueAtTime(0, end); }
  }
  const api = {
    id, out,
    ready: null,
    // how close the listener is to things: shore 0..1, pier 0..1 (standing over water)
    listen(shore, pier) {
      const t = ac.currentTime; surf.gain.setTargetAtTime(lerp(0.3, 1, shore), t, 0.7); laps.gain.setTargetAtTime(lerp(0.35, 1, Math.max(pier, shore * 0.7)), t, 0.6); dock.gain.setTargetAtTime(lerp(0.25, 1, pier), t, 0.6);
    },
    schedule(until) {
      if (stopped) return;
      for (const m of timers) { if (m.t < ac.currentTime - 1) m.t = ac.currentTime + R() * 2; while (m.t < until) m.t += m.fn(m.t); }
    },
    stop(fade = 2.5) { if (stopped) return; stopped = true; const t = ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, fade / 4); for (const s of srcs) try { s.stop(t + fade * 1.5); } catch { /* not started */ } setTimeout(() => out.disconnect(), (fade * 1.5 + 8) * 1000); },
  };
  api.ready = (async () => {
    let brown; [pink, white, brown] = await Promise.all(['pink', 'white', 'brown'].map(n => bank.ready(['noise', n]))); if (stopped) return;
    // open sea far off
    if (P.sea) { const f = filt('lowpass', 260, 0.4, air), beds = bed(brown, P.sea, f, { wide: 0.8 }); cycle(0, t => { const d = every(4, 8); for (const b of beds) b.gain.gain.setTargetAtTime(P.sea * every(0.65, 1.15), t, d / 3); return d; }); }
    // wind: gusts move loudness and pitch together
    if (P.wind) {
      const f = filt('bandpass', P.wind.f, 0.55, air), beds = bed(pink, P.wind.gain, f), wf = P.wind.whistle ? filt('bandpass', 760, 16, air) : null, wb = wf ? bed(pink, 0, wf, { wide: 0.4 }) : [];
      let leaf = [];
      if (P.leaves) bank.ready(['loop', 'leaves']).then(b => { if (!stopped) leaf = bed(b, P.leaves * 0.5, air, { wide: 0.8 }); });
      cycle(0, t => {
        const d = every(2.2, 6), k = Math.pow(R(), 1.4), tc = d / 3.2;
        for (const b of beds) b.gain.gain.setTargetAtTime(P.wind.gain * lerp(0.4, 1.35, k), t, tc); f.frequency.setTargetAtTime(P.wind.f * lerp(0.75, 1.5, k), t, tc);
        for (const b of wb) b.gain.gain.setTargetAtTime(P.wind.whistle * k * k * 9, t, tc); wf?.frequency.setTargetAtTime(lerp(560, 980, k), t, tc);
        for (const b of leaf) b.gain.gain.setTargetAtTime(P.leaves * lerp(0.25, 1.3, k), t + 0.3, tc * 0.8); return d;
      });
    }
    if (P.rumble) { const f = filt('lowpass', 95, 0.7, out), beds = bed(brown, P.rumble, f, { rate: 0.8, wide: 0.5 }); cycle(0, t => { const d = every(5, 11); for (const b of beds) b.gain.gain.setTargetAtTime(P.rumble * every(0.35, 1.2), t, d / 3); return d; }); }
    for (const [n, g] of P.loops || []) bank.ready(['loop', n]).then(b => { if (stopped) return; const ls = bed(b, g, air, { wide: 0.75 }); cycle(0, t => { const d = every(6, 14); for (const l of ls) l.gain.gain.setTargetAtTime(g * every(0.5, 1.15), t, d / 3); return d; }); });
    if (P.surf) { bank.ready(['loop', 'foam']); cycle(0.2, t => { wave(t, range(R, ...P.surf.size)); if (R() < 0.3) wave(t + every(1.4, 2.6), P.surf.size[0] * 0.8); return every(...P.surf.every); }); }
    cycle(0.5, t => { eng.voice('lap', { at: t, gain: P.laps * every(0.35, 1), rate: every(0.75, 1.2), pan: every(-0.8, 0.8), lp: 2600, to: laps }); return every(0.9, 3.2); });
    // open water: long swells hissing past the hull
    if (P.swell) { const f = filt('bandpass', 650, 0.35, surf), beds = bed(pink, P.swell * 0.3, f, { wide: 0.6 }); cycle(0, t => { const up = every(1.6, 2.8), dn = every(2.4, 4.2), k = every(0.7, 1.2); beds.forEach((b, i) => { b.gain.gain.setTargetAtTime(P.swell * k, t + i * 0.5, up / 3); b.gain.gain.setTargetAtTime(P.swell * 0.3, t + up + i * 0.5, dn / 3); }); f.frequency.setTargetAtTime(900 * k, t, up / 3); f.frequency.setTargetAtTime(480, t + up, dn / 3); return up + dn; }); }
    for (const [name, gain, a, b, o] of P.life) cycle(every(a * 0.25, b * 0.7), t => { eng.voice(name, { at: t, gain: gain * every(0.55, 1.1), rate: range(R, ...(o.rate || [0.94, 1.06])), pan: every(-0.85, 0.85), lp: o.far || 0, send: (o.send || 0), to: o.dock ? dock : out }); return every(a, b); });
    await bank.warm(voicesOf(id));
  })();
  return api;
}
