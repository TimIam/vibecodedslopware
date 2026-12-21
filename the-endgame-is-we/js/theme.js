// The Endgame is We: the love theme. One tune, played as each scene needs it (sweet, brave, sad, wedding), made here
// out of oscillators the first time it is wanted. (The levels play the first game's tracks.) Original.
const N = n => 440 * 2 ** ((n - 69) / 12);
//            two bars a line: [beats, midi or null]…; four-four; the chord under each bar in CH
const TUNE = [[1.5, 76], [.5, 74], [1, 72], [1, 67], [2, 69], [1, 72], [1, 74], [1.5, 76], [.5, 77], [1, 79], [1, 76], [3, 74], [1, null],
  [1.5, 76], [.5, 74], [1, 72], [1, 67], [2, 69], [1, 72], [1, 77], [1, 76], [1, 74], [1, 71], [1, 74], [3, 72], [1, null]];
const CH = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [48, 55, 60, 64], [41, 48, 53, 57], [43, 50, 55, 59], [48, 55, 60, 64]];
const MOODS = {
  sweet: { bpm: 84, shift: 0, arp: .5, wave: 'triangle', cut: 2400 }, brave: { bpm: 138, shift: 2, arp: .5, wave: 'sawtooth', cut: 1900, drum: true },
  sad: { bpm: 62, shift: -3, arp: 1, wave: 'sine', cut: 1500, minor: true }, wedding: { bpm: 96, shift: 5, arp: .5, wave: 'triangle', cut: 3000, bells: true },
};
export function createTheme(audio) {
  let ac = null, out = null, cur = null, timer = 0;
  const level = () => audio.isMuted('music') ? 0 : .22 * 10 ** ((audio.level('music') - 7) * 3 / 20) * (audio.level('music') > 0 ? 1 : 0);
  function ensure() {
    if (ac) return ac.state !== 'suspended' || (ac.resume(), true);
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC(); out = ac.createGain(); out.gain.value = level();
    const d = ac.createDelay(1), f = ac.createGain(), w = ac.createGain(); d.delayTime.value = .31; f.gain.value = .34; w.gain.value = .3;
    out.connect(ac.destination); out.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(ac.destination);
    return true;
  }
  function note(bus, t, midi, dur, vol, type, cut, att = .012) {
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = type; o.frequency.value = N(midi); f.type = 'lowpass'; f.frequency.setValueAtTime(cut * 1.6, t); f.frequency.exponentialRampToValueAtTime(cut * .6, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.setTargetAtTime(0, t + dur * .62, dur * .22 + .03);
    o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + dur * 1.8 + .2);
  }
  function hit(bus, t, vol) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .2); }
  function bars(M, bus, t0) {                       // the whole tune once; returns its length
    const b = 60 / M.bpm, fix = m => M.minor && [4, 9, 11].includes((m % 12 + 12) % 12) ? m - 1 : m;
    let t = t0;
    for (const [d, m] of TUNE) { if (m) { note(bus, t, fix(m) + M.shift, d * b, .3, M.wave, M.cut, .02); if (M.bells) note(bus, t, fix(m) + 12 + M.shift, d * b * .7, .09, 'sine', 6000); } t += d * b; }
    CH.forEach((c, i) => { const s = t0 + i * 4 * b; note(bus, s, fix(c[0]) + M.shift - 12, 3.8 * b, .34, 'triangle', 700, .03); for (const m of c.slice(1)) note(bus, s, fix(m) + M.shift, 4 * b, .055, 'sawtooth', 700, .4);
      for (let k = 0; k * M.arp < 4; k++) note(bus, s + k * M.arp * b, fix(c[1 + (k * 2) % 3]) + 12 + M.shift, M.arp * b * 1.4, .1, 'triangle', 1800);
      if (M.drum) for (let k = 0; k < 4; k++) hit(bus, s + k * b, k % 2 ? .3 : .55); });
    return 32 * b;
  }
  const api = {
    play(mood) {
      if (cur?.mood === mood || !MOODS[mood] || !ensure()) return;
      api.stop();
      const bus = ac.createGain(); bus.connect(out); out.gain.value = level();
      const me = cur = { mood, bus, next: ac.currentTime + .1 };
      const more = () => { if (cur !== me) return; out.gain.value = level(); while (me.next < ac.currentTime + 3) me.next += bars(MOODS[mood], bus, me.next); timer = setTimeout(more, 900); };
      more();
    },
    stop() { clearTimeout(timer); if (!cur) return; const { bus } = cur; cur = null; bus.gain.setTargetAtTime(0, ac.currentTime, .25); setTimeout(() => bus.disconnect(), 1800); },
    get mood() { return cur?.mood || null; },
  };
  return api;
}
