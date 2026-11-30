// EXTRAORDINARY GIRL / ROOFTOP DRUMS: a taiko-style drum game on a rooftop at sunset.
// Notes slide right-to-left along one lane into the hit circle: red = A (floor tom, the
// centre of the head), blue = B (a rim click), big gold = A and B together, yellow bars =
// drumrolls (mash either button). It opens on toms alone, then the band comes in.
// Whatsername sits on the ledge by the water tower. Her MOOD rises with clean hits (the
// sunset warms up) and sinks with misses (a small rain cloud, and she looks away). If her
// mood runs out, the evening is over.
import { W, H, P, rect, px, line, ellipse, ring, poly, sky, skyline, drawStrip, mix, bake, ditherRect, flat } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, Pops, Particles } from '../hud.js';
import { person, drawPerson, HEART } from '../sprites.js';
import { KIT } from '../songs.js';

const LANE_Y = 22, LANE_H = 30, LANE_C = LANE_Y + LANE_H / 2, HIT_X = 46, PXB = 52;
const WP = 0.085, WG = 0.19, WB = 0.3;   // perfect / good / bad windows, in beats (100 BPM)

// ----------------------------------------------------------------- the chart
// One string per bar, 16 steps. d = don (A, red), k = ka (B, blue), D = big (A+B),
// r = drumroll start, = holds the roll. Lines up bar for bar with the song below.
const CHART = [
  // in: toms alone (bar 1 is for reading the lane)
  '................', 'd...d...d...d...', 'd...d...d.d.d...', 'd...k...d...k...',
  // in2: the kick joins
  'd...k...d.d.k...', 'd...k.k.d...k...', 'd.d.k...d.d.k...', 'D.......r======.',
  // A: verse, the band comes in
  'd...k...d...k...', 'd.d.k...d...k.k.', 'd...k...d.d.k...', 'd...k.k.d...D...',
  'd...k...d...k...', 'd.d.k.d.d...k...', 'k...k...d.d.d...', 'd...k...D.......',
  // B: chorus
  'D...k.d.d.k.d...', 'd.k.d.k.d...k.k.', 'D...k.d.d.k.d...', 'd.d.k.k.d.d.k...',
  'D...k.d.d.k.d...', 'd.k.d.k.d...k.k.', 'd.d.k.k.d.d.k.k.', 'D.......r=======',
  // A2: second verse, a little busier
  'd...k.k.d...k...', 'd.d.k...d.k.k...', 'd...k.d.d.d.k...', 'd.k.d.k.D.......',
  'd...k...d.d.k.k.', 'd.d.k.d.d...k...', 'k.k.k...d.d.d...', 'd...k...D...r==.',
  // C: last chorus, toms back in
  'D...k.d.d.k.d...', 'd.k.d.k.d.k.k...', 'D...k.d.d.k.d.d.', 'd.d.k.k.d.d.k...',
  'D...k.d.d.k.d...', 'd.k.d.k.d.k.k.k.', 'd.d.k.k.d.d.k.k.', 'D...............',
];
function buildChart() {
  const notes = [];
  CHART.forEach((bar, i) => {
    for (let s = 0; s < 16; s++) {
      const c = bar[s], beat = i * 4 + s / 4;
      if (c === 'd') notes.push({ beat, type: 'don' });
      else if (c === 'k') notes.push({ beat, type: 'ka' });
      else if (c === 'D') notes.push({ beat, type: 'big' });
      else if (c === 'r') { let e = s + 1; while (e < 16 && bar[e] === '=') e++; notes.push({ beat, type: 'roll', end: i * 4 + e / 4, hits: 0 }); }
    }
  });
  return notes;
}
const LAST = (() => { const n = buildChart(); const l = n[n.length - 1]; return l.end || l.beat; })();

// ----------------------------------------------------------------- the song
// Warm A major, 100 BPM. Toms on their own first, then an acoustic verse and a chorus with
// open strums, a sweet square-wave lead and strings.
const TRIBAL = { T: 'x.....x...x.....', M: '....x.......x.x.' };
const music = {
  title: 'Rooftop Drums', bpm: 100, key: 'A', mode: 'major',
  ins: { lead: 'sqSoft', lead2: 'vibes', arp: 'acou', bass: 'bassP', pad: 'strings' },
  oct: { lead: 5, lead2: 5, arp: 4, bass: 2, pad: 3 },
  vol: { arp: 0.85, pad: 0.55, lead2: 0.55, drums: 0.9 },
  parts: {
    in: { bars: 4, drums: { ...TRIBAL, p: '..x.......x.....' } },
    in2: { bars: 4, drums: { ...TRIBAL, B: 'x.......x.......', p: '..x.......x...x.', y: 'x...............' } },
    A: {
      chords: '1 3m 4 1 | 6m 4 5 5', arp: '1.3.5.3.8.5.3.5.', bass: 'R...R.5.R...R.5.',
      drums: { B: 'x.......x.x.....', S: '....g.......x...', r: 'x.x.x.x.x.x.x.x.', M: '..............x.' },
      lead: '3 - - - 2 - 1 - 2 - 3 - 5 - - - | 5 - - - 6 - 5 - 3 - - - - - - - | 4 - - - 3 - 4 - 6 - 5 - 4 - - - | 3 - - - - - - - . . . . . . . . | 6 - - - 5 - 6 - 1\' - 7 - 6 - - - | 4 - - - 5 - 6 - 6 - - - 5 - - - | 2 - - - 3 - 4 - 5 - - - 6 - 7 - | 5 - - - - - - - . . . . . . . .',
    },
    B: {
      chords: '4 5 1 6m | 4 5 1 1', pad: true, gtr: 'X---x.x.x---x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { ...KIT.rock, y: 'x...............' },
      lead: "1' - - - 7 - 6 - 5 - - - 3 - - - | 2 - - - 3 - 5 - 5 - - - - - - - | 1' - - - 7 - 1' - 2' - 1' - 6 - - - | 6 - - - 5 - - - 3 - - - - - - - | 4 - - - 5 - 6 - 1' - - - 6 - 5 - | 5 - - - 6 - 7 - 2' - - - 1' - 7 - | 1' - - - - - - - 5 - - - 3 - - - | 1' - - - - - - - - - - - - - - -",
    },
    A2: {
      chords: '1 3m 4 1 | 6m 4 5 5', arp: '1.3.5.3.8.5.3.5.', bass: 'R...R.5.R.R.R.5.',
      drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', M: '..........x...x.' },
      lead: '3 - - - 2 - 1 - 2 - 3 - 5 - - - | 5 - - - 6 - 5 - 3 - - - - - - - | 4 - - - 3 - 4 - 6 - 5 - 4 - - - | 3 - - - - - - - . . . . . . . . | 6 - - - 5 - 6 - 1\' - 7 - 6 - - - | 4 - - - 5 - 6 - 6 - - - 5 - - - | 2 - - - 3 - 4 - 5 - - - 6 - 7 - | 5 - - - - - - - . . . . . . . .',
      lead2: "5' - - - - - - - 3' - - - - - - - 4' - - - - - - - 2' - - - - - - -",
    },
    C: {
      chords: '4 5 1 6m | 4 5 1 1', pad: true, gtr: 'X---x.x.x---x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { ...KIT.rock, T: '..........x...x.', y: 'x...............' },
      lead: "1' - - - 7 - 6 - 5 - - - 3 - - - | 2 - - - 3 - 5 - 5 - - - - - - - | 1' - - - 7 - 1' - 2' - 1' - 6 - - - | 6 - - - 5 - - - 3 - - - - - - - | 4 - - - 5 - 6 - 1' - - - 6 - 5 - | 5 - - - 6 - 7 - 2' - - - 1' - 7 - | 1' - - - - - - - 5 - - - 3 - - - | 1' - - - - - - - - - - - - - - -",
      lead2: "3' - - - - - - - - - - - - - - - 5' - - - - - - - - - - - - - - -",
    },
  },
  order: ['in', 'in2', 'A', 'B', 'A2', 'C'], loop: 0,
};

// ----------------------------------------------------------------- scenery
const SKIES = [
  [P.ink, P.deep, P.navy, P.indigo, P.s1, P.s2],                     // gloomy
  [P.deep, P.navy, P.indigo, P.violet, P.purple, P.magenta],
  [P.deep, P.navy, P.violet, P.magenta, P.orange, P.amber],
  [P.navy, P.violet, P.magenta, P.pink, P.orange, P.amber],          // golden
  [P.violet, P.magenta, P.pink, P.orange, P.amber, P.gold3],
];
const TOWER = bake('xg:tower', 48, 76, g => {
  // Legs and bracing.
  for (const x of [6, 18, 30, 42]) rect(g, x, 40, 2, 36, P.ink);
  line(g, 7, 48, 43, 70, P.ink); line(g, 43, 48, 7, 70, P.ink); rect(g, 4, 56, 40, 2, P.ink);
  // Tank: vertical planks, iron hoops.
  for (let x = 2; x < 46; x++) { const v = (x - 2) / 44; const c = v < 0.2 ? P.brown1 : v < 0.6 ? P.brown2 : v < 0.85 ? P.brown1 : P.brown0; rect(g, x, 16, 1, 26, c); if (x % 5 === 0) rect(g, x, 16, 1, 26, P.brown0); }
  rect(g, 2, 21, 44, 1, P.ink); rect(g, 2, 33, 44, 1, P.ink); rect(g, 2, 41, 44, 1, P.ink);
  // Conical roof.
  poly(g, [[24, 0], [48, 17], [0, 17]], P.brown0); poly(g, [[24, 0], [24, 17], [0, 17]], P.brown1);
  rect(g, 23, 0, 2, 2, P.ink);
});
const CRATE = bake('xg:crate', 18, 12, g => {
  rect(g, 0, 0, 18, 12, P.ink); rect(g, 1, 1, 16, 10, P.brown2); rect(g, 1, 1, 16, 1, P.brown3);
  rect(g, 1, 5, 16, 1, P.brown1); line(g, 2, 2, 15, 10, P.brown1);
});

function drawDrum(g, x, y, hitA, hitB) {
  // Shell.
  rect(g, x - 13, y - 4, 26, 15, P.ink);
  for (let i = -12; i <= 12; i++) { const v = (i + 12) / 24; rect(g, x + i, y - 3, 1, 13, v < 0.3 ? '#ff6a5e' : v < 0.75 ? P.red : P.blood); }
  rect(g, x - 12, y + 3, 25, 1, P.gold2);
  // Head, flashing on a hit; the rim lights up for a B.
  ellipse(g, x, y - 4, 14, 5, hitB > 0 ? P.white : P.ink);
  ellipse(g, x, y - 4, 13, 4, hitB > 0 ? P.gold3 : P.s3);
  ellipse(g, x, y - 4, 11, 3, hitA > 0 ? P.white : P.cream);
  // Legs.
  line(g, x - 11, y + 10, x - 14, y + 16, P.ink); line(g, x + 11, y + 10, x + 14, y + 16, P.ink);
}

// Sunset rim light: the sprite flattened to a warm colour, peeking out round the edges.
function rimmed(g, s, x, y, dir, pose, col) {
  const img = s.pose(pose, dir), r = flat(img, col);
  const ox = Math.round(x) - 8, oy = Math.round(y) - img.height + 1;
  g.drawImage(r, ox - 1, oy); g.drawImage(r, ox + 1, oy); g.drawImage(r, ox, oy - 1);
  g.drawImage(img, ox, oy);
}

function noteGfx(g, n, x, y) {
  if (n.type === 'roll') return;
  const big = n.type === 'big', r = big ? 12 : 8;
  const col = n.type === 'ka' ? '#3a7ae0' : big ? P.gold2 : P.red;
  const hi = n.type === 'ka' ? '#8ab8ff' : big ? P.gold3 : '#ff6a5e';
  ellipse(g, x, y, r + 2, r + 2, P.ink);
  ellipse(g, x, y, r + 1, r + 1, P.white);
  ellipse(g, x, y, r, r, col);
  ellipse(g, x - r * 0.3, y - r * 0.35, r * 0.4, r * 0.3, hi);
  // A face, like every good drum note: two dots.
  rect(g, x - 3, y - 1, 1, 2, P.ink); rect(g, x + 2, y - 1, 1, 2, P.ink);
  if (big) { rect(g, x - 1, y + 3, 3, 1, P.ink); }
}

export default {
  id: 'extraordinary', track: 9, name: 'Extraordinary Girl', title: 'Rooftop Drums',
  blurb: 'Sunset on the roof of the squat. Whatsername came up to listen. Keep the beat steady and the evening stays golden. Miss, and the clouds roll in.',
  how: ['Ⓐ RED: TOM', 'Ⓑ BLUE: RIM', 'Ⓐ+Ⓑ BIG GOLD', 'MASH ON ROLLS'],
  par: [20000, 50000, 72000, 98000], exp: 160,
  music, restartSong: true,
  make(ctx) {
    const I = ctx.I;
    const notes = buildChart();
    const pops = Pops(), parts = Particles();
    const jesus = person('jesus'), her = person('whatsername');
    let mood = 70, combo = 0, maxCombo = 0, score = 0;
    let nPerfect = 0, nGood = 0, nMiss = 0, nBoth = 0, nRoll = 0;
    let hitA = 0, hitB = 0, judge = null, rainT = 0, cheerT = 0, glowShow = 0;
    let lastBig = null, t = 0, ended = false;
    // The bot's personal timing: mostly tight, sometimes a hair late.
    const jit = notes.map(() => { const r = ctx.rng(); return r < 0.7 ? (ctx.rng() - 0.5) * 0.08 : 0.06 + ctx.rng() * 0.1; });
    let botMash = 0;

    function drumSound(btn) {
      if (btn === 'a') { ctx.A.noteNow('fmSlap', 40, 0.16, 1.3); ctx.A.noteNow('fmSub', 33, 0.22, 0.9); }
      else { ctx.sfx('tick'); ctx.A.noteNow('sqThin', 86, 0.02, 0.4); }
    }
    function setJudge(s, col) { judge = { s, col, t: 0 }; }
    function award(kind, n) {
      if (kind === 'miss') {
        nMiss++; combo = 0; mood -= 5; rainT = 2.4; setJudge('MISS', P.s3); ctx.sfx('miss');
        return;
      }
      combo++; maxCombo = Math.max(maxCombo, combo);
      const bonus = Math.min(combo, 100) * 3;
      if (kind === 'perfect') { nPerfect++; score += 300 + bonus; mood += 3; setJudge('PERFECT', P.amber); parts.burst(HIT_X, LANE_C, 10, [P.amber, P.white, P.gold3], 70, 0.4, 60); }
      else { nGood++; score += 130 + (bonus >> 1); mood += 2; setJudge('GOOD', P.white); parts.burst(HIT_X, LANE_C, 5, [P.cream, P.s4], 50, 0.35, 60); }
      if (combo > 0 && combo % 25 === 0) { cheerT = 1.2; pops.add(combo + ' COMBO!', 168, 108, P.pink, 1.2); ctx.sfx('good'); }
      mood = Math.min(100, mood);
      void n;
    }
    function onPress(btn, pb) {
      drumSound(btn);
      if (btn === 'a') hitA = 0.12; else hitB = 0.12;
      // Inside a drumroll every hit counts.
      for (const n of notes) if (n.type === 'roll' && pb >= n.beat - 0.12 && pb <= n.end + 0.12) {
        n.hits++; nRoll++; score += 40; parts.burst(HIT_X, LANE_C, 2, [P.amber, P.gold3], 40, 0.3, 40);
        return;
      }
      // The second hand on a big note.
      if (lastBig && !lastBig.both && lastBig.btn !== btn && Math.abs(pb - lastBig.at) < 0.17) {
        lastBig.both = true; nBoth++; score += 300; pops.add('BIG!', HIT_X, LANE_Y - 2, P.gold3, 0.6);
        parts.burst(HIT_X, LANE_C, 14, [P.gold2, P.gold3, P.white], 90, 0.5, 40);
        return;
      }
      let best = null, bd = 1e9;
      for (const n of notes) {
        if (n.judged || n.type === 'roll') continue;
        const d = Math.abs(pb - n.beat);
        if (d < bd) { bd = d; best = n; }
        if (n.beat > pb + WB) break;
      }
      if (!best || bd > WB) return; // a free hit, nothing to judge
      best.judged = true;
      const right = best.type === 'big' || (best.type === 'don' && btn === 'a') || (best.type === 'ka' && btn === 'b');
      if (!right || bd > WG) { award('miss', best); if (!right) setJudge('WRONG', '#8ab8ff'); return; }
      award(bd <= WP ? 'perfect' : 'good', best);
      if (best.type === 'big') lastBig = { note: best, btn, at: pb, both: false };
    }

    const inst = {
      result: null,
      update(dt) {
        t += dt;
        const b = ctx.beat();
        for (const btn of ['a', 'b']) if (I.hit(btn)) onPress(btn, ctx.pressBeat(btn));
        // Notes that slid past unhit.
        for (const n of notes) {
          if (n.beat > b) break;
          if (!n.judged && n.type !== 'roll' && b - n.beat > WB) { n.judged = true; award('miss', n); }
        }
        if (hitA > 0) hitA -= dt; if (hitB > 0) hitB -= dt;
        if (rainT > 0) rainT -= dt; if (cheerT > 0) cheerT -= dt;
        if (judge) { judge.t += dt; if (judge.t > 0.5) judge = null; }
        glowShow += ((mood / 100) - glowShow) * Math.min(1, dt * 2);
        pops.update(dt); parts.update(dt);
        if (mood <= 0 && !ended) {
          ended = true; mood = 0;
          inst.result = { win: false, score, lines: ['She went downstairs.', `PERFECT ${nPerfect}  GOOD ${nGood}`, `MISS ${nMiss}`, `MAX COMBO ${maxCombo}`] };
        } else if (b > LAST + 2 && !ended) {
          ended = true;
          const total = notes.filter(n => n.type !== 'roll').length;
          const fc = nMiss === 0;
          if (fc) score += 5000;
          inst.result = { win: true, score, lines: [`PERFECT ${nPerfect}   GOOD ${nGood}`, `MISS ${nMiss} / ${total}`, `BIG HITS ${nBoth}   ROLL ${nRoll}`, `MAX COMBO ${maxCombo}`, fc ? 'FULL COMBO! +5000' : `MOOD ${Math.round(mood)}%`] };
        }
      },
      draw(g) {
        const b = ctx.beat();
        // Sky: warmer with her mood.
        const lvl = Math.max(0, Math.min(4, Math.round(glowShow * 4 + (mood > 85 ? 0.4 : 0) - 0.2)));
        sky(g, 0, 160, SKIES[lvl]);
        // The sun, sinking slowly behind the city.
        const sy = 118 + Math.min(14, b / 14);
        for (let y = -16; y < 16; y++) { if (y > 2 && (y % 4) < (y - 2) / 5) continue; const hw = Math.sqrt(256 - y * y); rect(g, 78 - hw, sy + y, hw * 2, 1, y < 0 ? P.amber : P.orange); }
        if (glowShow > 0.65) { g.globalAlpha = (glowShow - 0.65) * 0.9; ellipse(g, 78, sy, 34, 22, P.gold3); g.globalAlpha = 1; }
        drawStrip(g, skyline(91, 42, mix(P.deep, P.violet, glowShow * 0.4), P.amber), b * 0.5, 104);
        drawStrip(g, skyline(92, 30, P.ink, P.sodium, { spires: false }), b * 1.1, 122);
        g.drawImage(TOWER, 196, 84);
        // Parapet along the edge of the roof.
        rect(g, 0, 148, W, 12, P.ink); rect(g, 0, 149, W, 9, P.s1); rect(g, 0, 149, W, 1, P.s2);
        for (let x = 0; x < W; x += 16) rect(g, x, 150, 1, 8, P.s0);
        // Roof: tar and gravel.
        rect(g, 0, 160, W, H - 160, P.asph1);
        ditherRect(g, 0, 160, W, H - 160, P.asph2, 0.25);
        rect(g, 0, 160, W, 1, P.ink);
        // A vent and a cable run.
        rect(g, 20, 176, 14, 10, P.ink); rect(g, 21, 177, 12, 8, P.s2); rect(g, 21, 177, 12, 1, P.s3);
        line(g, 34, 182, 70, 206, P.ink);
        // Whatsername on the ledge: looks over when the beat is good, away when it isn't.
        const sad = rainT > 0 || mood < 35;
        const hx = 172, hy = 158;
        const rimC = mix(P.orange, P.amber, glowShow);
        if (cheerT > 0) rimmed(g, her, hx, hy - 6, 'down', 'cheer', rimC);
        else rimmed(g, her, hx, hy, sad ? 'right' : 'left', 'sit', sad ? P.s3 : rimC);
        // Hearts drift up when she's happy.
        if (mood > 75 && combo > 8) for (let i = 0; i < 2; i++) {
          const k = ((t * 0.5 + i * 0.5) % 1);
          g.globalAlpha = 1 - k; g.drawImage(HEART, Math.round(hx - 4 + Math.sin(t * 2 + i * 3) * 6 + i * 6), Math.round(hy - 30 - k * 24)); g.globalAlpha = 1;
        }
        // A little rain cloud of her own.
        if (sad) {
          const cx = hx + 2, cy = 112;
          ellipse(g, cx - 7, cy + 2, 8, 5, P.s1); ellipse(g, cx + 6, cy + 1, 9, 6, P.s1); ellipse(g, cx, cy - 2, 9, 6, P.s2);
          for (let i = 0; i < 6; i++) { const ry = ((t * 70 + i * 13) % 34); rect(g, cx - 10 + i * 4, cy + 6 + ry, 1, 3, P.cyan); }
        }
        // Jesus on a crate at his floor tom.
        g.drawImage(CRATE, 82, 186);
        drawPerson(g, jesus, 91, 189, 'down', 0, { pose: 'sit' });
        const dx = 118, dy = 200;
        drawDrum(g, dx, dy, hitA, hitB);
        // Sticks: up between hits, down on the head when one lands.
        const down = hitA > 0 || hitB > 0;
        line(g, 96, 180, down ? dx - 4 : 104, down ? dy - 6 : 168, P.tan);
        line(g, 86, 180, down ? dx - 9 : 92, down ? dy - 5 : 170, P.tan);
        parts.draw(g);

        // ---- the lane
        g.globalAlpha = 0.82; rect(g, 0, LANE_Y, W, LANE_H, P.ink); g.globalAlpha = 1;
        rect(g, 0, LANE_Y - 1, W, 1, P.amber); rect(g, 0, LANE_Y + LANE_H, W, 1, P.amber);
        // Beat ticks scrolling past.
        for (let k = Math.ceil(b); k < b + 5; k++) { const x = HIT_X + (k - b) * PXB; if (x > W) break; rect(g, Math.round(x), LANE_Y + 2, 1, LANE_H - 4, k % 4 === 0 ? P.s1 : P.s0); }
        // Hit circle.
        const pulse = (b % 1) < 0.15 ? 1 : 0;
        ring(g, HIT_X, LANE_C, 13, pulse ? P.white : P.s3, 2);
        ring(g, HIT_X, LANE_C, 9, P.s1);
        // Rolls first (under the notes), then notes from far to near.
        for (const n of notes) {
          if (n.type !== 'roll') continue;
          const x0 = HIT_X + (n.beat - b) * PXB, x1 = HIT_X + (n.end - b) * PXB;
          if (x1 < 0 || x0 > W) continue;
          const a = Math.max(x0, b > n.beat ? HIT_X : x0);
          rect(g, a - 1, LANE_C - 8, x1 - a + 10, 17, P.ink);
          rect(g, a, LANE_C - 7, x1 - a + 8, 15, P.gold2);
          rect(g, a, LANE_C - 7, x1 - a + 8, 2, P.gold3);
          ellipse(g, x1 + 8, LANE_C, 7, 7, P.gold2);
          if (b < n.end + 0.3) text(g, n.hits ? String(n.hits) : 'ROLL', Math.max(a + 6, Math.min(x1 - 4, a + 30)), LANE_C - 3, P.ink, { align: 'center' });
        }
        for (let i = notes.length - 1; i >= 0; i--) {
          const n = notes[i];
          if (n.type === 'roll' || n.judged) continue;
          const x = HIT_X + (n.beat - b) * PXB;
          if (x < -16 || x > W + 16) continue;
          noteGfx(g, n, Math.round(x), LANE_C);
        }
        // Drum badge at the far left with the combo.
        rect(g, 0, LANE_Y, 22, LANE_H, P.blood); rect(g, 21, LANE_Y, 1, LANE_H, P.ink);
        ellipse(g, 11, LANE_C - 3, 8, 3, hitA > 0 ? P.white : P.cream);
        rect(g, 3, LANE_C - 3, 17, 9, P.red); rect(g, 3, LANE_C + 5, 17, 1, P.ink);
        if (combo >= 3) text(g, String(combo), 11, LANE_C + 7, P.white, { align: 'center', shadow: P.ink });
        // Judgement.
        if (judge) text(g, judge.s, HIT_X, LANE_Y + LANE_H + 4 - Math.min(3, judge.t * 12), judge.col, { align: 'center', shadow: P.ink });
        pops.draw(g);
        // Mood meter.
        const mx = 150, my = 58;
        g.globalAlpha = 0.75; rect(g, mx - 40, my - 3, W - mx + 40, 11, P.ink); g.globalAlpha = 1;
        g.drawImage(HEART, mx - 11, my - 1);
        rect(g, mx - 1, my - 1, 96, 7, P.ink); rect(g, mx, my, 94, 5, P.s0);
        const mc = mood > 60 ? P.pink : mood > 30 ? P.orange : P.red;
        rect(g, mx, my, Math.round(94 * mood / 100), 5, mc); rect(g, mx, my, Math.round(94 * mood / 100), 1, mix(mc, P.white, 0.5));
        text(g, 'MOOD', mx - 14, my - 1, P.pink, { align: 'right' });
        topBar(g, 'ROOFTOP DRUMS', score, combo > 2 ? combo + ' COMBO' : '');
        if (b < 4) {
          const k = Math.min(1, (4 - b) / 1.5);
          g.globalAlpha = k; text(g, 'HIT THE NOTES AS THEY REACH THE RING', W / 2, 74, P.cream, { align: 'center', shadow: P.ink }); g.globalAlpha = 1;
        }
      },
      auto() {
        const b = ctx.beat(), fb = 1 / 60 / (60 / 100);
        const want = [];
        // Mash through rolls.
        for (const n of notes) if (n.type === 'roll' && b >= n.beat && b <= n.end - 0.05) { botMash++; if (botMash % 6 < 2) want.push('a'); else if (botMash % 6 >= 3 && botMash % 6 < 5) want.push('b'); return want; }
        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          if (n.judged || n.type === 'roll') continue;
          const at = n.beat + jit[i];
          if (b >= at - fb * 0.5 && b < at + fb * 0.5 + 0.02) {
            if (n.type === 'big') want.push('a', 'b');
            else want.push(n.type === 'don' ? 'a' : 'b');
          }
          if (n.beat > b + 1) break;
        }
        return want;
      },
    };
    return inst;
  },
};
