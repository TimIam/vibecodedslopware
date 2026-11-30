// Track 1, "American Idiot": SMASH THE IDIOT BOX. A guitar-highway rhythm stage. The chart is
// the song's own power chords (pad stabs), thinned to quarter notes in the verses and thickened
// in the choruses; each chord's root picks its lane, accented stabs become red A-chords across
// the whole neck. In the store window behind the board, fifteen TVs broadcast propaganda: every
// note you land smashes a lit one, the network switches them back on as the song goes, and
// misses help it. If the whole wall is lit at once, the town wins.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, sky, mix, rng, outline, bake, ditherRect } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob, JESUS } from '../art.js';
import { topBar, Particles, Pops, banner } from '../hud.js';

const LANES = ['left', 'down', 'up', 'right'];
const COL = [P.magenta, P.lime, P.cyan, P.amber];
const GLYPH = ['◀', '▼', '▲', '▶'];
// Root of each power chord, in semitones above the key (A-flat), to a lane.
const LANE_OF = { 0: 0, 5: 1, 10: 2, 7: 2, 9: 3, 3: 1 };
const WIN = { perfect: 0.055, great: 0.11, ok: 0.165 };   // seconds either side
const LEAD = 1.05;                                          // seconds a note is on the board
const HITY = 204, TOPY = 128, PERSP = 0.55;
const BX = i => 128 + (i - 1.5) * 34, TX = i => 128 + (i - 1.5) * 11;
const NTV = 15, START_LIT = 4, GRACE = 14;   // misses before beat GRACE don't help the network
const RELIGHT = 4, FIRST_RELIGHT = 16;       // the network turns a screen back on every RELIGHT beats
const MISS_CHARGE = 1 / 3;                   // three misses turn one more screen on

// Build the chart from the compiled song's power-chord stabs.
function buildChart(song) {
  const stabs = new Map();   // step -> { s, m (lowest note), acc }
  for (const e of song.events) {
    if (e.ch !== 'pad') continue;
    const cur = stabs.get(e.s);
    if (!cur || e.m < cur.m) stabs.set(e.s, { s: e.s, m: e.m, acc: e.v > 1.1 });
  }
  const partAt = s => { let p = song.marks[0]; for (const mk of song.marks) if (mk.step <= s) p = mk; return p; };
  const seen = {};
  const passOf = new Map();
  for (const mk of song.marks) { seen[mk.name] = (seen[mk.name] || 0) + 1; passOf.set(mk.step, seen[mk.name]); }
  const notes = [];
  const keep = (s, part, pass) => {
    const inBar = (s - part.step) % 16, bar = Math.floor((s - part.step) / 16);
    switch (part.name) {
      case 'riff': return true;
      case 'verse': return inBar % 4 === 0 || (pass > 1 && inBar % 4 === 2 && bar % 2 === 1);
      case 'pre': return bar === 0 ? inBar % 4 === 0 : inBar % 2 === 0;
      case 'chorus': return pass > 2 ? inBar % 2 === 0 : inBar % 4 === 0;
      case 'bridge': return inBar === 0 || inBar === 8;
      default: return inBar % 4 === 0;
    }
  };
  // Choruses also want a note on beats with no stab: fill those quarter steps from the chord.
  const steps = [...stabs.keys()].sort((a, b) => a - b);
  const chordAt = s => { let c = null; for (const k of steps) { if (k > s) break; c = stabs.get(k); } return c; };
  for (let s = 0; s < song.steps; s++) {
    const part = partAt(s), pass = passOf.get(part.step);
    let st = stabs.get(s);
    if (!st && part.name === 'chorus' && (s - part.step) % 4 === 0) st = chordAt(s) && { s, m: chordAt(s).m, acc: false };
    if (!st || !keep(s, part, pass) || s < 24) continue;   // nothing during READY/GO
    const rel = ((st.m - 56) % 12 + 12) % 12;
    const base = LANE_OF[rel] ?? 0;
    const inBar = (s - part.step) % 16;
    const big = st.acc && inBar === 0 && part.name !== 'verse';
    notes.push({ s, beat: s / 4, base, big, part: part.name, inBar });
  }
  // Lanes: the chord's lane on the downbeat, rocking to a neighbour in between; the pre-chorus
  // climbs the neck.
  let prevBar = -1, k = 0;
  for (const n of notes) {
    const bar = Math.floor(n.s / 16);
    if (bar !== prevBar) { k = 0; prevBar = bar; } else k++;
    const alt = n.base < 3 ? n.base + 1 : n.base - 1;
    n.lane = n.part === 'pre' && n.inBar % 2 === 0 && bar % 2 === 1 ? (n.inBar / 2) % 4 : k % 2 ? alt : n.base;
    n.btn = n.big ? 'a' : LANES[n.lane];
    n.hit = null;
  }
  return notes;
}

// Gems: a bevelled lozenge in the lane colour with its arrow, three sizes for depth.
const GEMS = {};
function gem(lane, size, dead = false) {
  const k = lane + ':' + size + dead;
  if (GEMS[k]) return GEMS[k];
  const w = [7, 11, 17][size], h = [5, 7, 10][size];
  const [c, g] = canvas(w + 2, h + 2);
  const col = dead ? P.s1 : COL[lane];
  blob(g, [{ x: 1 + w / 2, y: 1 + h / 2, rx: w / 2, ry: h / 2, h: h / 2 }], [mix(col, P.ink, 0.6), mix(col, P.ink, 0.3), col, mix(col, P.white, 0.35), P.white]);
  if (size === 2) text(g, GLYPH[lane], 1 + w / 2 - 2, 2 + h / 2 - 3, dead ? P.s0 : P.ink);
  outline(c);
  return (GEMS[k] = c);
}

// One television in the window: cabinet, screen with what the network is pushing, or glass.
const SHOWS = 6;
function screen(g, x, y, w, h, show, t, seed) {
  const fl = 0.85 + 0.15 * Math.sin(t * 17 + seed * 3);
  switch (show) {
    case 0: rect(g, x, y, w, h, P.red); ellipse(g, x + w / 2, y + h / 2, w * 0.36, h * 0.3, P.white); ellipse(g, x + w / 2 + Math.sin(t + seed) * 3, y + h / 2, h * 0.24, h * 0.24, P.cyan); ellipse(g, x + w / 2 + Math.sin(t + seed) * 3, y + h / 2, h * 0.12, h * 0.12, P.ink); break;
    case 1: rect(g, x, y, w, h, P.ink); rect(g, x + 1, y + 1, w - 2, h - 2, P.blood); text(g, 'OBEY', x + w / 2, y + h / 2 - 3, P.white, { align: 'center' }); break;
    case 2: rect(g, x, y, w, h, P.navy); ellipse(g, x + w / 2, y + h / 2 + 1, 6, 7, P.tan); rect(g, x + w / 2 - 6, y + h / 2 - 7, 13, 4, P.gold2); rect(g, x + w / 2 - 3, y + h / 2 + 3, 7, 2, P.white); px(g, x + w / 2 - 3, y + h / 2, P.ink); px(g, x + w / 2 + 3, y + h / 2, P.ink); rect(g, x, y + h - 4, w, 4, P.red); break;
    case 3: rect(g, x, y, w, h, P.amber); text(g, 'BUY', x + w / 2, y + h / 2 - 3, P.blood, { align: 'center' }); break;
    case 4: rect(g, x, y, w, h, P.ink); if ((t * 3 + seed) % 2 < 1.4) text(g, 'FEAR', x + w / 2, y + h / 2 - 3, P.red, { align: 'center' }); break;
    default: rect(g, x, y, w, h, P.cream); poly(g, [[x + w / 2, y + 2], [x + w / 2 + 8, y + h - 3], [x + w / 2 - 8, y + h - 3]], P.red); rect(g, x + w / 2, y + 7, 1, 5, P.white); px(g, x + w / 2, y + h - 6, P.white);
  }
  if (fl < 0.9) { g.globalAlpha = 0.25; rect(g, x, y, w, h, P.white); g.globalAlpha = 1; }
  g.globalAlpha = 0.22; for (let yy = y; yy < y + h; yy += 2) rect(g, x, yy, w, 1, P.ink); g.globalAlpha = 1;
}

// Jesus with his guitar, 2x: idle and mid-strum.
function guitarist(strum) {
  const [c, g] = canvas(44, 44);
  g.drawImage(JESUS[0], 0, 0, JESUS[0].width, JESUS[0].height, 4, 4, JESUS[0].width * 2, JESUS[0].height * 2);
  // A red guitar slung low across him.
  const gx = 18, gy = 28;
  line(g, gx + 4, gy - 2, gx + 24, gy - 12, P.brown3); line(g, gx + 4, gy - 1, gx + 24, gy - 11, P.brown2);
  rect(g, gx + 23, gy - 14, 4, 4, P.ink);
  blob(g, [{ x: gx, y: gy, rx: 7, ry: 6, h: 5 }, { x: gx + 5, y: gy - 2, rx: 5, ry: 4, h: 4 }], RAMP.red, { rim: P.pink });
  rect(g, gx - 2, gy - 1, 5, 1, P.ink);
  // Strumming hand.
  rect(g, strum ? gx - 2 : gx - 4, strum ? gy + 4 : gy - 3, 3, 3, '#efc29a');
  if (strum) for (let i = 0; i < 3; i++) px(g, gx - 6 - i * 2, gy + 6 + i, P.amber);
  return outline(c);
}

export default {
  id: 'idiot', track: 1, song: 'idiot', name: 'American Idiot', title: 'SMASH THE IDIOT BOX',
  blurb: 'Fifteen TVs in the store window, one channel. Play the power chords as they reach the line: every note you land smashes a screen. Let the whole wall light up and the town wins.',
  how: ['◀ ▼ ▲ ▶ NOTES', 'Ⓐ RED CHORDS', 'HIT ON THE LINE', 'SMASH THE TVS'],
  par: [30000, 60000, 90000, 115000],
  restartSong: true,
  make(ctx) {
    const song = ctx.song, bd = song.beatDur, R = ctx.rng;
    const notes = buildChart(song);
    const endBeat = song.steps / 4 + 1;
    const parts = Particles(), pops = Pops();
    const POSE = [guitarist(false), guitarist(true)];
    const tvs = Array.from({ length: NTV }, (_, i) => ({ lit: i < START_LIT, show: (i * 7 + 3) % SHOWS, cracked: false, flick: 0, seed: R() * 10 }));
    for (let i = tvs.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; const l = tvs[i].lit; tvs[i].lit = tvs[j].lit; tvs[j].lit = l; }
    let score = 0, combo = 0, best = 0, charge = 0, nextRelight = FIRST_RELIGHT, t = 0, done = false, strumT = 0, lastJudge = null, smashed = 0, peakLit = 0;
    const tally = { perfect: 0, great: 0, ok: 0, miss: 0 };
    const pressed = {}, flashLane = [0, 0, 0, 0, 0];
    const botDone = new Set();
    const litCount = () => tvs.reduce((n, v) => n + (v.lit ? 1 : 0), 0);
    const tvPos = i => { const c = i % 5, r = (i / 5) | 0; return [58 + c * 39, 22 + r * 31]; };

    function relight(why) {
      const off = tvs.map((v, i) => [v, i]).filter(([v]) => !v.lit);
      if (!off.length) return;
      const [v] = off[(R() * off.length) | 0];
      v.lit = true; v.show = (R() * SHOWS) | 0; v.flick = 0.3;
      if (why === 'miss') ctx.sfx('glitch', 0.5);
    }
    function smash() {
      const on = tvs.map((v, i) => [v, i]).filter(([v]) => v.lit);
      if (!on.length) { score += 50; return; }
      const [v, i] = on[(R() * on.length) | 0];
      v.lit = false; v.cracked = true; v.flick = 0.25; smashed++;
      const [x, y] = tvPos(i);
      parts.burst(x + 17, y + 12, 10, [P.white, P.ice, P.cyan, P.s3], 70, 0.5, 160);
      ctx.sfx('glass', 0.45);
    }
    function judge(n, kind) {
      n.hit = kind; tally[kind]++;
      if (kind === 'miss') {
        combo = 0; if (n.beat >= GRACE) charge += MISS_CHARGE; ctx.shake(1);
        lastJudge = { s: 'MISS', c: P.red, t: 0.4 };
        while (charge >= 0.999) { charge -= 1; relight('miss'); }
        return;
      }
      combo++; best = Math.max(best, combo);
      score += { perfect: 300, great: 200, ok: 100 }[kind] * (n.big ? 2 : 1) + Math.min(combo, 40) * 10;
      lastJudge = { s: { perfect: 'PERFECT', great: 'GREAT', ok: 'OK' }[kind], c: { perfect: P.amber, great: P.cyan, ok: P.lime }[kind], t: 0.4 };
      strumT = 0.12;
      const lx = n.big ? 128 : BX(n.lane);
      parts.burst(lx, HITY, kind === 'perfect' ? 12 : 6, n.big ? [P.red, P.amber, P.white] : [COL[n.lane], P.white], 80, 0.4);
      flashLane[n.big ? 4 : n.lane] = 1;
      smash();
      if (n.big) { smash(); ctx.flash(0.25); }
      if (combo > 0 && combo % 25 === 0) pops.add(combo + ' COMBO!', 128, 150, P.amber, 1);
    }

    const inst = {
      result: null, notes,
      update(dt) {
        t += dt;
        const b = ctx.beat(), now = ctx.songTime();
        strumT = Math.max(0, strumT - dt);
        for (let i = 0; i < 5; i++) flashLane[i] = Math.max(0, flashLane[i] - dt * 6);
        for (const v of tvs) v.flick = Math.max(0, v.flick - dt);
        if (lastJudge && (lastJudge.t -= dt) <= 0) lastJudge = null;
        if (!done) {
          // The network turns a screen back on every few beats.
          if (b >= nextRelight) { nextRelight += RELIGHT; relight('net'); }
          for (const btn of ['left', 'down', 'up', 'right', 'a']) {
            pressed[btn] = ctx.I.down(btn);
            if (!ctx.I.hit(btn)) continue;
            const pt = ctx.pressBeat(btn) * bd;
            let bestN = null, bestD = 9;
            for (const n of notes) {
              if (n.hit) continue;
              const d = Math.abs(pt - n.beat * bd);
              if (d < bestD) { bestD = d; bestN = n; }
              if (n.beat * bd > pt + 1) break;
            }
            if (bestN && bestD <= WIN.ok) {
              if (bestN.btn !== btn) { judge(bestN, 'miss'); lastJudge = { s: 'WRONG', c: P.red, t: 0.5 }; }
              else judge(bestN, bestD <= WIN.perfect ? 'perfect' : bestD <= WIN.great ? 'great' : 'ok');
            } else { combo = 0; lastJudge = { s: 'CLANG', c: P.s2, t: 0.3 }; ctx.sfx('miss', 0.4); }
          }
          for (const n of notes) { if (n.hit) continue; if (n.beat * bd + WIN.ok < now) judge(n, 'miss'); else break; }
          const lit = litCount(); peakLit = Math.max(peakLit, lit);
          if (lit >= NTV) {
            done = true; ctx.sfx('alarm');
            inst.result = { win: false, score, lines: lines('THE TOWN STAYED TUNED') };
          } else if (b >= endBeat) {
            done = true;
            const dark = NTV - lit;
            score += dark * 400;
            if (lit === 0) score += 3000;
            ctx.flash(0.5); ctx.sfx('crowd');
            inst.result = { win: true, score, lines: lines(lit === 0 ? 'EVERY SCREEN DEAD' : 'SIGNAL JAMMED') };
          }
        }
        parts.update(dt); pops.update(dt);
      },
      draw(g) {
        const b = ctx.beat(), now = ctx.songTime();
        // ---- The store window.
        rect(g, 0, 13, W, 107, '#24161a');
        for (let y = 13; y < 120; y += 6) for (let x = ((y - 13) / 6 % 2) * 7; x < W; x += 14) rect(g, x, y, 13, 5, '#2e1c20');
        rect(g, 50, 16, 202, 100, P.ink); rect(g, 52, 18, 198, 96, '#120f18');
        text(g, 'TV CITY', 151, 14, P.amber, { align: 'center' });
        for (let i = 0; i < NTV; i++) {
          const [x, y] = tvPos(i), v = tvs[i];
          rect(g, x, y, 36, 28, P.s1); rect(g, x, y, 36, 1, P.s3); rect(g, x + 1, y + 27, 34, 1, P.s0);
          const sx = x + 3, sy = y + 3, sw = 26, sh = 21;
          if (v.lit) screen(g, sx, sy, sw, sh, v.show, t, v.seed);
          else { rect(g, sx, sy, sw, sh, '#0c0c12'); px(g, sx + 3, sy + 2, P.s1); px(g, sx + 4, sy + 2, P.s1); }
          if (v.cracked) { const cx = sx + 9 + (i * 5) % 9, cy = sy + 7 + (i * 3) % 7; for (const [dx, dy] of [[-9, -6], [8, -7], [10, 6], [-6, 9], [2, 11]]) line(g, cx, cy, cx + dx, cy + dy, P.s3); px(g, cx, cy, P.white); }
          if (v.flick > 0 && (t * 30 | 0) % 2) rect(g, sx, sy, sw, sh, P.white);
          rect(g, x + 31, y + 6, 3, 3, P.s0); rect(g, x + 31, y + 12, 3, 3, P.s0); px(g, x + 32, y + 18, v.lit ? P.red : P.s0);
        }
        // Brainwash meter: how many screens are lit.
        const lit = litCount();
        text(g, 'ON AIR', 6, 16, lit > 11 ? ((t * 6 | 0) % 2 ? P.red : P.white) : P.s3);
        for (let i = 0; i < NTV; i++) rect(g, 6 + (i % 5) * 8, 26 + ((i / 5) | 0) * 6, 6, 4, i < lit ? (lit > 11 ? P.red : P.cyan) : P.s0);
        // Jesus and his guitar.
        g.drawImage(POSE[strumT > 0 ? 1 : 0], 4, 72);
        rect(g, 0, 116, W, 4, P.ink);
        // ---- The neck: a dark trapezoid receding to the window.
        rect(g, 0, 120, W, H - 120, P.ink);
        const lx = BX(-0.5) - 6, rx = BX(3.5) + 6, tlx = TX(-0.5) - 2, trx = TX(3.5) + 2;
        poly(g, [[tlx, TOPY], [trx, TOPY], [rx, H], [lx, H]], P.brown0);
        poly(g, [[tlx + 2, TOPY], [trx - 2, TOPY], [rx - 4, H], [lx + 4, H]], '#1e120c');
        const zy = z => { const f = (z / (z + PERSP)) * (1 + PERSP); return [HITY - (HITY - TOPY) * f, f]; };
        // Frets on the beats, scrolling down.
        for (let k = Math.floor(b) - 1; k <= b + LEAD / bd + 1; k++) {
          const z = (k * bd - now) / LEAD;
          if (z < -0.25 || z > 1) continue;
          const [y, f] = zy(Math.max(z, -0.25));
          const xl = lx + (tlx - lx) * f, xr = rx + (trx - rx) * f;
          rect(g, xl + 3, y, xr - xl - 6, 1, k % 4 === 0 ? P.brown3 : P.brown1);
        }
        for (let i = 0; i < 4; i++) line(g, TX(i), TOPY, BX(i), H, pressed[LANES[i]] ? COL[i] : P.s1);
        // Hit line and receptors.
        rect(g, lx + 2, HITY - 1, rx - lx - 4, 2, flashLane[4] > 0 ? P.red : P.s2);
        for (let i = 0; i < 4; i++) {
          const x = BX(i), on = pressed[LANES[i]];
          ellipse(g, x, HITY, 10, 6, P.ink);
          ring(g, x + 0.5, HITY + 0.5, 9, on ? COL[i] : P.s2, 1);
          text(g, GLYPH[i], x - 2, HITY - 3, on ? P.white : P.s2);
          if (flashLane[i] > 0) { g.globalAlpha = flashLane[i]; ellipse(g, x, HITY, 12, 8, COL[i]); g.globalAlpha = 1; }
        }
        // Notes, far to near.
        for (let i = notes.length - 1; i >= 0; i--) {
          const n = notes[i];
          if (n.hit && n.hit !== 'miss') continue;
          const z = (n.beat * bd - now) / LEAD;
          if (z > 1 || z < -0.2) continue;
          const [y, f] = zy(z);
          const size = f > 0.62 ? 0 : f > 0.25 ? 1 : 2;
          if (n.big) {
            const xl = lx + (tlx - lx) * f + 6, xr = rx + (trx - rx) * f - 6, hh = [2, 3, 5][size];
            rect(g, xl, y - hh, xr - xl, hh * 2, P.ink); rect(g, xl + 1, y - hh + 1, xr - xl - 2, hh * 2 - 2, n.hit ? P.s1 : P.red);
            rect(g, xl + 1, y - hh + 1, xr - xl - 2, 1, n.hit ? P.s2 : P.pink);
            if (size === 2) text(g, 'Ⓐ', 124, y - 4, n.hit ? P.s2 : P.white);
          } else {
            const x = BX(n.lane) + (TX(n.lane) - BX(n.lane)) * f, s = gem(n.lane, size, n.hit === 'miss');
            g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height / 2));
          }
        }
        parts.draw(g); pops.draw(g);
        if (lastJudge) text(g, lastJudge.s, 128, 182, lastJudge.c, { align: 'center', shadow: P.ink });
        if (combo >= 5) text(g, combo + ' COMBO', 8, 212, P.amber);
        const tot = tally.perfect + tally.great + tally.ok + tally.miss;
        text(g, tot ? Math.round(100 * (tot - tally.miss) / tot) + '%' : '', 248, 212, P.s3, { align: 'right' });
        if (lit >= 12 && !done && (t * 4 | 0) % 2) banner(g, 'TURN IT OFF!', 132, P.red, P.ink);
        topBar(g, 'TRACK 01  AMERICAN IDIOT', score);
      },
      // Bot: press each note on its beat.
      auto() {
        const now = ctx.songTime(), out = [];
        for (const n of notes) {
          if (n.hit || botDone.has(n)) continue;
          const d = now - n.beat * bd;
          if (d >= -0.012 && d < 0.04) { out.push(n.btn); botDone.add(n); break; }
          if (d < -0.012) break;
        }
        return out;
      },
    };
    function lines(msg) { return [msg, `TVS SMASHED ${smashed}`, `PERFECT ${tally.perfect}  GREAT ${tally.great}`, `OK ${tally.ok}  MISSED ${tally.miss}`, `BEST COMBO ${best}`]; }
    return inst;
  },
};
