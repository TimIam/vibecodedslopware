// How the tunes are written down. All times are in eighth notes; the engine turns them into seconds.
//   const s = section('fight', { bpm: 126, chords: 'Gm Gm Cm D7,G7 ...', swing: 0 })       one chord name per bar, "A,B" shares a bar, "A/E" puts E in the bass
//   s.line('trumpet', 0.3, 'G4.2 Bb4 D5 r.4 | ...', { at: 0, v: 0.8 })    a tune: note.length, bars split by |. 0.3 = plays once intensity passes 0.3
//   s.under(...)       the same arguments: a second voice below that tune
//   s.bass('tuba', 0, 'R . . . 5 . . .')     R root  3 5 7 of the chord  8 octave  a = step into the next bar  . rest  - keep holding
//   s.comp('pizz', 0, '. x . x', { n: 3, lo: 55, hi: 72 })      the chord, voiced to move as little as possible. X loud, o soft
//   s.arp('celesta', 0, '0 1 2 3')     single notes of that voicing.   s.pad('choir', 0, { n: 3 })     long chords
//   s.drum('snare', 0, 'x . o o')      A pattern may hold several bars split by | and repeats to the end of its range
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function pitch(s) { const m = /^([A-G])([#b]*)(-?\d)$/.exec(s); if (!m) throw new Error('bad note ' + s); let p = STEP[m[1]] + 12 * (+m[3] + 1); for (const c of m[2]) p += c === '#' ? 1 : -1; return p; }
const KIND = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 2], madd9: [0, 3, 7, 2], 5: [0, 7], '7b9': [0, 4, 7, 10, 1], 9: [0, 4, 7, 10, 2], '+': [0, 4, 8] };
export function chord(s) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(s); if (!m || !KIND[m[2]]) throw new Error('bad chord ' + s); const r = pitch(m[1] + '0') % 12, tones = KIND[m[2]].map(x => (x + r) % 12);
  return { name: s, root: r, tones, low: m[3] ? pitch(m[3] + '0') % 12 : r, third: tones[1], fifth: tones[2] ?? tones[1], seventh: tones[3] ?? r };
}
const near = (pc, around) => { let p = around - 6 + (((pc - (around - 6)) % 12) + 12) % 12; return p; };        // the one of this name closest to `around`
const LOUD = { x: 0.72, X: 0.95, o: 0.45 };

export function section(id, o) {
  const len = o.bar || 8, pulse = o.pulse || 2, chords = o.chords.trim().split(/\s+/).filter(x => x !== '|').map(b => b.split(',').map(chord)), bars = chords.length, tracks = [];
  const at = t => { const b = Math.floor(t / len) % bars, c = chords[b]; return c[Math.min(c.length - 1, Math.floor((t % len) / len * c.length + 1e-6))]; };
  const spans = []; chords.forEach((c, b) => c.forEach((x, i) => spans.push({ t: b * len + i * len / c.length, d: len / c.length, c: x })));
  const track = (inst, from, q = {}) => { const t = { inst, from, name: q.name || inst, gain: q.gain ?? 1, pan: q.pan, send: q.send, lead: !!q.lead, once: !!q.once, notes: [] }; tracks.push(t); return t; };
  const steps = (pat, q, fn) => {
    const pb = pat.trim().split('|').map(b => b.trim().split(/\s+/)), a = q.at || 0, z = Math.min(q.to ?? bars, bars);
    for (let b = a; b < z; b++) { const p = pb[(b - a) % pb.length], d = len / p.length; p.forEach((x, i) => { if (x === '.' || x === '-') return; let n = 1; while (p[i + n] === '-') n++; fn(b * len + i * d, x, d * n, i); }); }
  };
  function voicings(n, lo, hi, plain) {      // for every span: n notes between lo and hi, no two a semitone apart when it can be helped, moving little
    let was = null; return spans.map(({ c }) => {
      let use = plain ? c.tones.slice(0, 3) : c.tones; if (n < use.length) use = use.length === 4 && n === 3 ? [use[0], use[1], use[3]] : use.slice(0, n); let best = null, cost = 1e9;
      for (let p = lo; p <= hi; p++) {
        if (!use.includes(p % 12)) continue; const v = [p]; for (let q = p + 1; v.length < n && q <= hi; q++) if (use.includes(q % 12)) v.push(q); if (v.length < n) continue;
        let k = Math.abs((v[0] + v[n - 1]) / 2 - (lo + hi) / 2) * 0.35; for (let i = 1; i < n; i++) if (v[i] - v[i - 1] === 1) k += 6; if (was) for (let i = 0; i < n; i++) k += Math.abs(v[i] - was[i]); if (k < cost) { cost = k; best = v; }
      }
      if (!best) throw new Error(`${id}: no voicing for ${c.name}`); return was = best;
    });
  }
  const voiceAt = (V, t) => { t %= bars * len; let i = spans.length - 1; while (spans[i].t > t + 1e-6) i--; return V[i]; };
  const s = {
    id, len, bars, bpm: o.bpm, pulse, swing: o.swing || 0, chords, tracks, end: o.end ?? bars * len, loop: o.loop !== false, at,
    line(inst, from, text, q = {}) {
      const tr = track(inst, from, { lead: true, ...q }), v0 = q.v ?? 0.75, legato = q.legato ?? 0.92, list = text.trim().split('|').map(x => x.trim()).filter(Boolean); let hi = 0, lo = 200;
      for (let rep = 0; rep < (q.rep || 1); rep++) list.forEach((b, i) => {
        let t = 0; for (const w of b.split(/\s+/)) { const [n, d = '1'] = w.split('.').length > 2 ? [w.split('.')[0], w.split('.').slice(1).join('.')] : w.split('.'), dur = +d; if (!(dur > 0)) throw new Error(`${id}/${inst}: ${w}`);
          if (n !== 'r') { const m = pitch(n) + (q.up || 0), T = ((q.at || 0) + rep * list.length + i) * len + t; hi = Math.max(hi, m); lo = Math.min(lo, m); tr.notes.push({ t: T, d: dur * (dur <= 1 ? Math.min(legato, 0.86) : legato), m, v: v0 + (t % len === 0 ? 0.08 : t % pulse ? -0.05 : 0) }); } t += dur; }
        if (Math.abs(t - len) > 1e-6) throw new Error(`${id}/${inst} bar ${i + 1} has ${t} eighths, not ${len}: ${b}`);
      });
      for (const n of tr.notes) n.v = Math.min(1, n.v + (hi > lo ? ((n.m - lo) / (hi - lo) - 0.5) * 0.14 : 0)); return s;
    },
    // The same tune's second voice: the nearest note of the chord a third or more below
    under(inst, from, text, q = {}) {
      s.line(inst, from, text, { lead: false, ...q }); const tr = tracks[tracks.length - 1]; for (const n of tr.notes) { const c = at(n.t).tones; let m = n.m - 3; while (!c.includes(((m % 12) + 12) % 12)) m--; n.m = m; n.v *= 0.85; } return s;
    },
    bass(inst, from, pat, q = {}) {
      const tr = track(inst, from, q), mid = q.mid ?? 38, stay = q.legato ?? 0.8; steps(pat, q, (t, x, d) => {
        const c = at(t), base = near(c.low, mid); let m, v = q.v ?? 0.8; const k = x.toUpperCase(), pc = n => { let p = near(n, base + 5); return p < base ? p + 12 : p; };
        if (k === 'R') m = base; else if (k === '8') m = base + 12; else if (k === '5') m = q.under ? near(c.fifth, base - 4) : pc(c.fifth); else if (k === '3') m = pc(c.third); else if (k === '7') m = pc(c.seventh);
        else if (k === 'A') { const n = near(at(Math.floor(t / len + 1) * len).low, mid), scale = q.scale; let a = n - 1; if (scale) while (!scale.includes(((a % 12) + 12) % 12)) a--; m = a; v -= 0.05; } else throw new Error('bass ' + x);
        tr.notes.push({ t, d: d * stay, m, v: x === 'r' ? v - 0.2 : v });
      }); return s;
    },
    comp(inst, from, pat, q = {}) { const tr = track(inst, from, q), V = voicings(q.n || 3, q.lo ?? 55, q.hi ?? 74, q.plain); steps(pat, q, (t, x, d) => voiceAt(V, t).forEach((m, i) => tr.notes.push({ t: t + i * (q.roll || 0), d: d * (q.legato ?? 0.7), m, v: (LOUD[x] ?? 0.7) * (q.v ?? 1) }))); return s; },
    arp(inst, from, pat, q = {}) { const n = q.n || 4, tr = track(inst, from, q), V = voicings(n, q.lo ?? 60, q.hi ?? 84); steps(pat, q, (t, x, d) => { const k = +x.replace(/[^0-9]/g, ''), v = voiceAt(V, t); tr.notes.push({ t, d: d * (q.legato ?? 0.9), m: v[k % n] + 12 * Math.floor(k / n), v: (q.v ?? 0.65) + (t % len === 0 ? 0.1 : t % pulse ? -0.05 : 0.02) }); }); return s; },
    pad(inst, from, q = {}) {
      const tr = track(inst, from, q), n = q.n || 3, V = voicings(n, q.lo ?? 53, q.hi ?? 74, q.plain), a = (q.at || 0) * len, z = (q.to ?? bars) * len;
      for (let k = 0; k < n; k++) { let open = null; spans.forEach((p, i) => { if (p.t < a - 1e-6 || p.t >= z - 1e-6) { open = null; return; } if (open && open.m === V[i][k] && Math.abs(open.t + open.d - p.t) < 1e-6) open.d += p.d; else tr.notes.push(open = { t: p.t, d: p.d, m: V[i][k], v: q.v ?? 0.7 }); }); }
      for (const x of tr.notes) x.d -= 0.1; tr.notes.sort((x, y) => x.t - y.t); return s;
    },
    drum(inst, from, pat, q = {}) { const tr = track(inst, from, q); steps(pat, q, (t, x, d, i) => tr.notes.push({ t, d, m: 0, v: (LOUD[x] ?? 0.7) * (q.v ?? 1) })); return s; },
    hit(inst, from, list, q = {}) { const tr = track(inst, from, q); for (const [bar, e, v = 0.8, m = 0, d = 4] of list) tr.notes.push({ t: bar * len + e, d, m: typeof m === 'string' ? pitch(m) : m, v }); return s; },
    // The first moment only, not on later rounds of the loop
    start(inst, list, q = {}) { return s.hit(inst, 0, list, { ...q, once: true }); },
  };
  return s;
}

// To seconds, with swing and a little human untidiness (always the same one)
export function perform(s) {
  const e = 60 / s.bpm / 2, sw = s.swing, out = []; let seed = 9;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  const bend = t => { if (!sw) return t; const b = Math.floor(t / 2) * 2, f = t - b, k = 1 + sw; return b + (f < 1 ? f * k : k + (f - 1) * (2 - k)); };       // swing: the off-beat eighth comes late
  for (const t of s.tracks) {
    const tidy = t.inst === 'bass' || t.inst === 'drum' || t.inst === 'heart' ? 0.003 : 0.006, notes = t.notes.map(n => { const a = bend(n.t) * e, z = bend(n.t + n.d) * e; return { t: Math.max(0, a + rnd() * tidy), d: Math.max(0.04, z - a), m: n.m, v: Math.max(0.05, Math.min(1, n.v * (1 + rnd() * 0.06))), e: n.t }; });
    notes.sort((a, b) => a.t - b.t); out.push({ ...t, notes });
  }
  return { id: s.id, tracks: out, sec: s.end * e, beat: s.pulse * e, bar: s.len * e, loop: s.loop };
}
