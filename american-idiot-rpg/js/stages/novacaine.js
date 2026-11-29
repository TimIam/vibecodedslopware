// GIVE ME NOVACAINE / FEEL NOTHING: a balance game on a bare mattress in a city squat.
// A FEELING needle runs from NUMB to PAIN. The loud chorus downbeats shove it toward pain, the
// quiet verses let it sink toward numb. A nudges it numb, B nudges it toward feeling (and a
// memory drifts across the ceiling). Stay in the OKAY zone, which narrows as the song goes on.
// Too long outside it and the room drains grey or floods red, and HEART runs out.
import { W, H, P, rect, px, line, ellipse, ring, poly, canvas, bake, mix, rng, ditherRect, win } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, bar, Pops, Particles, beatLamp } from '../hud.js';
import { person } from '../sprites.js';

const RW = 128, RH = 78, RY = 13;          // the room is painted at half size and shown at 2x
const PAD = 3.5;                            // needle damping (per second)
const KICK = 0.22;                          // a tap of A or B
const PUSH = 0.5;                          // holding A or B
const TELL = 0.8;                           // beats of warning before a wave lands

// ----------------------------------------------------------------- art
// The lying hero: any standing frame turned on its side, head on the pillow (left).
const lieCache = new Map();
function lie(img) {
  let c = lieCache.get(img);
  if (!c) { const [cv, g] = canvas(img.height, img.width); g.translate(0, img.width); g.rotate(-Math.PI / 2); g.drawImage(img, 0, 0); lieCache.set(img, c = cv); }
  return c;
}

const ROOM = () => bake('nova:room', RW, RH, g => {
  const r = rng(77);
  // Floor: tired planks.
  for (let y = 14; y < 74; y++) {
    const row = Math.floor((y - 14) / 5), seam = (y - 14) % 5 === 4;
    for (let x = 6; x < 122; x++) {
      let c = row % 2 ? '#4e3020' : '#5a3a24';
      if (seam) c = '#2b1710';
      else if (((x + row * 23) % 37) === 0) c = '#2b1710';
      else if ((x * 7 + y * 13) % 29 === 0) c = '#6a4a30';
      g.fillStyle = c; g.fillRect(x, y, 1, 1);
    }
  }
  // Stains and dust.
  for (let i = 0; i < 9; i++) { g.globalAlpha = 0.25; ellipse(g, 10 + r() * 108, 18 + r() * 52, 2 + r() * 5, 1 + r() * 3, '#1e110b'); }
  g.globalAlpha = 1;
  // Top wall face: peeling wallpaper, a crack, a window and a poster.
  for (let y = 0; y < 14; y++) for (let x = 0; x < RW; x++) {
    let c = (x >> 2) % 2 ? '#3a4a48' : '#344240';
    if (y === 13) c = '#1a1414'; else if (y === 12) c = '#2a2020';
    g.fillStyle = c; g.fillRect(x, y, 1, 1);
  }
  for (const [x0, y0, w, h] of [[44, 3, 7, 5], [70, 6, 4, 4], [110, 2, 6, 7]]) { rect(g, x0, y0, w, h, '#5a6a58'); rect(g, x0 + 1, y0 + h, w - 2, 1, '#22302e'); }
  line(g, 60, 0, 63, 5, '#1a2220'); line(g, 63, 5, 61, 9, '#1a2220'); line(g, 61, 9, 64, 12, '#1a2220');
  // Window: dark glass, sodium glow from the street below, a cross bar.
  rect(g, 15, 1, 23, 12, '#2b1710');
  for (let y = 2; y < 12; y++) for (let x = 16; x < 37; x++) { const v = (y - 2) / 10; g.fillStyle = (x * 3 + y) % 7 === 0 ? '#4a4060' : v > 0.6 ? mix('#1b2858', '#c87a3a', (v - 0.6) * 1.6) : '#1b2858'; g.fillRect(x, y, 1, 1); }
  rect(g, 26, 2, 1, 10, '#2b1710'); rect(g, 16, 6, 21, 1, '#2b1710');
  px(g, 20, 3, '#fdfcf5'); px(g, 33, 4, '#a3abc8');
  // Poster: a red heart on black, edges curling.
  rect(g, 88, 2, 14, 10, '#0a0a10'); rect(g, 88, 2, 14, 1, '#36363f');
  ellipse(g, 93, 6, 2, 2, P.red); ellipse(g, 97, 6, 2, 2, P.red); poly(g, [[91, 7], [99, 7], [95, 11]], P.red);
  rect(g, 104, 3, 10, 8, '#d9a66b'); rect(g, 105, 4, 8, 2, P.blood); rect(g, 105, 7, 6, 1, '#4e2c1c'); rect(g, 105, 9, 7, 1, '#4e2c1c');
  // Side and bottom walls.
  rect(g, 0, 0, 6, RH, '#1e2424'); rect(g, 5, 14, 1, 60, '#2e3634');
  rect(g, 122, 0, 6, RH, '#1e2424'); rect(g, 122, 14, 1, 60, '#2e3634');
  rect(g, 0, 74, RW, 4, '#1e2424'); rect(g, 6, 74, 116, 1, '#2e3634');
  // Streetlight falling through the window onto the floor.
  g.globalAlpha = 0.16;
  poly(g, [[16, 14], [37, 14], [52, 44], [30, 44]], P.sodium);
  g.globalAlpha = 1;
  // Pizza box, cans, a pile of clothes, the guitar, a floor lamp.
  rect(g, 11, 45, 15, 12, '#a8703f'); rect(g, 11, 45, 15, 1, '#d9a66b'); rect(g, 12, 46, 13, 10, '#c48a5a'); ellipse(g, 17, 50, 3, 2, '#8a5634'); rect(g, 21, 53, 2, 1, '#e3202e');
  for (const [x, y, c] of [[31, 62, P.red], [35, 66, '#9d9da8'], [28, 20, P.red]]) { rect(g, x, y, 3, 2, c); px(g, x, y, P.white); rect(g, x, y + 2, 3, 1, '#1a1414'); }
  for (const [x, y, rx, ry, c] of [[102, 62, 8, 5, '#24242d'], [109, 66, 6, 4, '#3a3a48'], [98, 66, 5, 3, '#7a0e18']]) ellipse(g, x, y, rx, ry, c);
  // Guitar on the floor, neck to the corner.
  line(g, 104, 30, 117, 18, '#7a4a2c'); line(g, 104, 31, 117, 19, '#4e2c1c'); rect(g, 116, 16, 3, 3, '#2b1710');
  ellipse(g, 101, 33, 6, 4, '#1a1a22'); ellipse(g, 100, 33, 3, 2, P.red); px(g, 102, 32, '#dcdce2');
  // Floor lamp: shade from above, and its warm pool.
  g.globalAlpha = 0.12; ellipse(g, 16, 64, 14, 9, P.amber); g.globalAlpha = 1;
  ellipse(g, 16, 64, 5, 4, '#d9a66b'); ellipse(g, 16, 64, 3, 2, '#ffe9a0'); px(g, 16, 64, P.white);
  // Mattress: no sheet, tufted, stained, shadow to the lower right.
  rect(g, 45, 35, 44, 24, '#1a100c');
  rect(g, 43, 32, 44, 24, '#cfc8b4');
  rect(g, 43, 32, 44, 1, '#e8e2d0'); rect(g, 43, 55, 44, 1, '#a09880'); rect(g, 86, 32, 1, 24, '#a09880');
  for (let y = 36; y < 54; y += 6) for (let x = 47; x < 86; x += 7) { px(g, x, y, '#a8a090'); }
  g.globalAlpha = 0.45; ellipse(g, 76, 47, 5, 3, '#b8a060'); ellipse(g, 56, 52, 3, 2, '#b8a060'); g.globalAlpha = 1;
  // Pillow and a kicked-off blanket.
  rect(g, 44, 36, 11, 16, '#e8e4dc'); rect(g, 44, 51, 11, 1, '#b8b4ac'); rect(g, 54, 36, 1, 16, '#c8c4bc');
  poly(g, [[78, 50], [92, 46], [96, 58], [82, 60]], '#3a4a8a'); poly(g, [[80, 52], [92, 49], [94, 56]], '#2c3c6a');
});

// Snapshots for the memories that drift across the ceiling: Polaroids, 16x15.
const MEMS = ['house', 'tv', 'store', 'guitar', 'friends', 'bus', 'sunset', 'mom'];
function memory(kind) {
  return bake('nova:mem:' + kind, 16, 15, g => {
    rect(g, 0, 0, 16, 15, '#f6ecd2'); rect(g, 0, 14, 16, 1, '#c8bca0'); rect(g, 15, 0, 1, 15, '#c8bca0');
    const X = 1, Y = 1, w = 14, h = 10;
    const fill = c => rect(g, X, Y, w, h, c);
    switch (kind) {
      case 'house': fill('#5ad2ff'); rect(g, X, Y + 7, w, 3, '#4c9a3a'); rect(g, X + 4, Y + 4, 6, 4, '#f6ecd2'); poly(g, [[X + 3, Y + 4], [X + 11, Y + 4], [X + 7, Y + 1]], P.red); rect(g, X + 6, Y + 6, 2, 2, '#4e2c1c'); break;
      case 'tv': fill('#16141f'); rect(g, X + 3, Y + 2, 8, 6, '#5f5f6b'); rect(g, X + 4, Y + 3, 6, 4, '#bdeaf4'); px(g, X + 5, Y + 4, P.white); rect(g, X + 5, Y + 8, 4, 1, '#36363f'); break;
      case 'store': fill('#1b2858'); rect(g, X, Y + 7, w, 3, '#36363f'); rect(g, X + 2, Y + 3, 10, 5, '#5f5f6b'); rect(g, X + 2, Y + 2, 10, 2, P.green); rect(g, X + 3, Y + 4, 8, 3, '#ffe9a0'); break;
      case 'guitar': fill('#5a4a9c'); line(g, X + 5, Y + 6, X + 12, Y + 1, '#a8703f'); ellipse(g, X + 4, Y + 7, 3, 2, '#1a1a22'); px(g, X + 4, Y + 7, P.red); break;
      case 'friends': fill('#86c454'); rect(g, X, Y, w, 4, '#5ad2ff'); for (const [fx, c] of [[3, P.red], [7, '#5dd84a'], [11, '#ffc44d']]) { rect(g, X + fx, Y + 4, 2, 4, c); rect(g, X + fx, Y + 3, 2, 1, '#e8b788'); } break;
      case 'bus': fill('#f08a34'); rect(g, X, Y + 7, w, 3, '#25252d'); rect(g, X + 1, Y + 3, 12, 5, '#ffc44d'); for (let i = 0; i < 4; i++) rect(g, X + 2 + i * 3, Y + 4, 2, 2, '#1b2858'); px(g, X + 3, Y + 8, P.ink); px(g, X + 10, Y + 8, P.ink); break;
      case 'sunset': for (let y = 0; y < h; y++) rect(g, X, Y + y, w, 1, mix('#d23c7a', '#ffc44d', y / h)); ellipse(g, X + 7, Y + 7, 3, 3, '#fff1c9'); rect(g, X, Y + 8, w, 2, '#2b1710'); break;
      case 'mom': fill('#bdeaf4'); ellipse(g, X + 7, Y + 6, 4, 4, '#efc29a'); for (const cx of [4, 7, 10]) px(g, X + cx, Y + 2, '#ff6aa8'); px(g, X + 5, Y + 6, P.ink); px(g, X + 9, Y + 6, P.ink); rect(g, X + 6, Y + 8, 3, 1, '#c58c66'); break;
    }
  });
}

// A ring of edge darkness (a vignette) in one colour.
function vignette(g, x, y, w, h, col, k) {
  if (k <= 0.01) return;
  for (let i = 0; i < 6; i++) {
    const t = Math.min(1, k * (1 - i / 6));
    if (t <= 0) continue;
    const d = i * 4;
    g.fillStyle = col; g.globalAlpha = t * 0.6;
    g.fillRect(x + d, y + d, w - d * 2, 4); g.fillRect(x + d, y + h - d - 4, w - d * 2, 4);
    g.fillRect(x + d, y + d + 4, 4, h - d * 2 - 8); g.fillRect(x + w - d - 4, y + d + 4, 4, h - d * 2 - 8);
  }
  g.globalAlpha = 1;
}

// ----------------------------------------------------------------- the stage
export default {
  id: 'novacaine', track: 7, name: 'Give Me Novacaine', title: 'Feel Nothing',
  blurb: 'A bare mattress in a city squat. The ceiling fan turns. Some nights everything hurts, some nights nothing does. Keep the needle where you can stand it.',
  how: ['Ⓐ NUMB IT', 'Ⓑ FEEL IT', 'STAY IN OKAY', 'BRACE FOR CHORUS'],
  par: [4000, 15000, 24000, 34000], exp: 150, restartSong: true,
  music: {
    title: 'Feel Nothing', bpm: 88, key: 'B', mode: 'minor', swing: 0.05,
    ins: { lead: 'sqSoft', lead2: 'gtrLead', arp: 'acou', bass: 'bassP', pad: 'darkPad' },
    oct: { lead: 5, lead2: 4, arp: 4, bass: 2, pad: 3, gtr: 2 }, vol: { arp: 0.85, lead: 0.9, lead2: 0.8, pad: 0.7 },
    parts: {
      in: { chords: '1 6', pad: true, arp: '1...3...8...3...', drums: { r: '........x.......' } },
      V: {
        chords: '1 6 3 7', arp: '1.3.8.3.2.3.8.3.', bass: 'R-------R---5---', drums: { B: 'x.........x.....', t: '....x.......x...', r: 'x...x...x...x...' },
        lead: '5 - - - - - 4 - 3 - - - - - - - | 3 - - - 2 - 1 - 1 - - - - - - - | 5 - - - 6 - 5 - 3 - - - 2 - - - | 1 - - - 2 - - - 7, - - - - - - -',
      },
      C: {
        chords: '6 7 1 1', gtr: 'X---x-x-X---x-x-', bass: 'R---R-R-R---R-R-', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............' },
        lead2: '3 - - - - - - - 2 - 1 - 7, - - - | 1 - - - 2 - 3 - 4 - - - 3 - - - | 5 - - - - - - - 4 - 3 - 2 - - - | 1 - - - - - - - - - - - - - - -',
      },
      B: {
        chords: '4 5 6 5M', pad: true, arp: '1.2.3.2.1.2.3.2.', bass: 'R.......R.......', drums: { T: 'x.......x.......', M: '....x.......x.x.', r: 'x.x.x.x.x.x.x.x.' },
        lead: '6 - - - 5 - - - 4 - - - 3 - - - | 5 - - - 4 - - - 3 - - - 2 - - - | 3 - - - 4 - - - 5 - - - 6 - - - | 7 - - - - - - - #7 - - - - - - -',
      },
      out: { chords: '1 1', gtr: 'o---------------', arp: '1...3...8.......', drums: { y: 'x...............' } },
    },
    order: ['in', 'V', 'C', 'V', 'C', 'B', 'C', 'out'], loop: 0,
  },

  make(ctx) {
    const song = ctx.song, R = ctx.rng;
    const total = song.steps / 4;                 // beats in the whole song
    const secs = song.marks.map(m => ({ name: m.name, b0: m.step / 4, b1: (m.step + m.len) / 4 }));
    const secAt = b => secs.find(s => b >= s.b0 && b < s.b1) || secs[secs.length - 1];
    // The waves: built from the song's own sections, so they always land on the music.
    const waves = [];
    let chorusN = 0;
    for (const s of secs) {
      const bars = Math.round((s.b1 - s.b0) / 4);
      if (s.name === 'C') chorusN++;
      for (let k = 0; k < bars; k++) {
        const b = s.b0 + k * 4;
        if (s.name === 'V') {
          waves.push({ beat: b + [1, 2, 3][(R() * 3) | 0] + (R() < 0.5 ? 0.5 : 0), imp: -(0.42 + R() * 0.2), kind: 'numb' });
          if (k % 2 === 1 && R() < 0.6) waves.push({ beat: b + 3.5, imp: 0.3, kind: 'pain' });
        } else if (s.name === 'C') {
          const f = [0, 0.85, 0.95, 1.05][chorusN] || 1.05;
          waves.push({ beat: b, imp: 0.66 * f, kind: 'pain', big: true });
          waves.push({ beat: b + 2, imp: 0.42 * f, kind: 'pain' });
          if (chorusN >= 2 && k % 2 === 1) waves.push({ beat: b + 3.5, imp: 0.3 * f, kind: 'pain' });
        } else if (s.name === 'B') {
          waves.push({ beat: b, imp: 0.56, kind: 'pain', big: true });
          waves.push({ beat: b + 2, imp: -0.6, kind: 'numb' });
          if (k >= 2) waves.push({ beat: b + 3, imp: 0.36, kind: 'pain' });
        }
      }
    }
    waves.sort((a, b) => a.beat - b.beat);
    const painWaves = waves.filter(w => w.kind === 'pain').length;

    const hero = person('jesus');
    const faces = { calm: lie(hero.frame('down', 0)), numb: lie(hero.pose('sleep')), pain: lie(hero.pose('hurt')) };
    const [room, rg] = canvas(RW, RH);
    const pops = Pops(), parts = Particles();
    const mems = [];
    const rings = [];

    let t = 0, x = 0.5, v = 0, heart = 1, score = 0, calm = 0, bestCalm = 0, inZone = 0, played = 0;
    let wi = 0, fan = 0, hitFlash = 0, hitCol = P.red, dead = null, ridden = 0, remembered = 0, roach = null, roachT = 4;
    let bob = 0, botF = 0, outT = 0;
    const watch = [];                 // pain waves being judged: still in the zone 0.6 beats later?
    const st = {
      result: null,
      get x() { return x; },
      zone() {
        const b = ctx.beat(), p = Math.max(0, Math.min(1, b / total));
        return { c: 0.5 + 0.07 * Math.sin(b * Math.PI / 8) * Math.max(0, p - 0.25) / 0.75, half: 0.19 - 0.085 * p };
      },
      update(dt) {
        if (st.result) return;
        t += dt;
        const b = ctx.beat(), sec = secAt(b), z = st.zone(), lo = z.c - z.half, hi = z.c + z.half;
        // Waves land on their beats.
        while (wi < waves.length && waves[wi].beat <= b) {
          const w = waves[wi++];
          v += w.imp;
          if (w.kind === 'pain') { hitCol = P.red; hitFlash = w.big ? 1 : 0.6; ctx.shake(w.big ? 3 : 2); watch.push({ until: w.beat + 0.6, ok: true }); }
          else { hitCol = '#8ab0c8'; hitFlash = 0.5; }
        }
        // Drift by section, and a slow wander so it never sits still.
        let f = { in: -0.02, V: -0.07, C: 0.08, B: 0, out: -0.02 }[sec.name] ?? 0;
        f += Math.sin(t * 1.3) * 0.05 + Math.sin(t * 2.9 + 1) * 0.03;
        const I = ctx.I;
        if (I.hit('a')) { v -= KICK; if (!rings.length || rings[rings.length - 1].r > 14) rings.push({ r: 3, c: '#bdeaf4' }); parts.burst(52, 44, 2, ['#dcdce2', '#bdeaf4'], 26, 0.6, -14); }
        if (I.hit('b')) {
          v += KICK;
          if (mems.length < 2) { mems.push({ k: MEMS[(R() * MEMS.length) | 0], x: 46 + R() * 30, y: 46, vx: (R() - 0.5) * 16, vy: -9 - R() * 6, t: 0, life: 3.4 }); remembered++; }
        }
        if (I.down('a')) f -= PUSH;
        if (I.down('b')) f += PUSH;
        v += f * dt;
        v *= Math.exp(-PAD * dt);
        x += v * dt;
        if (x < 0) { x = 0; v = Math.max(0, v); }
        if (x > 1) { x = 1; v = Math.min(0, v); }
        // Judge.
        played += dt;
        const inside = x >= lo && x <= hi;
        if (inside) {
          inZone += dt; calm += dt; bestCalm = Math.max(bestCalm, calm);
          heart = Math.min(1, heart + 0.18 * dt);
          const mult = 1 + Math.min(3, Math.floor(calm / 4));
          const close = 1 - Math.abs(x - z.c) / z.half;
          score += dt * 40 * mult * (0.5 + 2.5 * close * close);
          if (Math.floor(calm / 4) !== Math.floor((calm - dt) / 4) && calm > 3.9 && mult <= 4) { pops.add('CALM x' + mult, 128, 150, P.lime); ctx.sfx('good'); }
          outT = 0;
        } else {
          if (calm > 1) ctx.sfx('miss', 0.6);
          calm = 0; outT += dt;
          for (const w of watch) w.ok = false;
          const dist = x < lo ? lo - x : x - hi;
          if (outT > 0.4 && sec.name !== 'out' && sec.name !== 'in') heart -= (0.08 + 0.8 * dist) * dt;
        }
        for (let i = watch.length - 1; i >= 0; i--) if (b >= watch[i].until) { if (watch[i].ok) { ridden++; pops.add('RODE IT', 196, 140, P.amber); } watch.splice(i, 1); }
        // Room life.
        fan += dt * (sec.name === 'C' ? 3.6 : sec.name === 'B' ? 2.6 : 1.4);
        hitFlash = Math.max(0, hitFlash - dt * 2.2);
        for (const m of mems) { m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.vy *= Math.exp(-0.4 * dt); }
        for (let i = mems.length - 1; i >= 0; i--) if (mems[i].t > mems[i].life) mems.splice(i, 1);
        for (const r of rings) r.r += dt * 50;
        for (let i = rings.length - 1; i >= 0; i--) if (rings[i].r > 50) rings.splice(i, 1);
        roachT -= dt;
        if (!roach && roachT < 0) { const l = R() < 0.5; roach = { x: l ? 6 : 121, y: 60 + R() * 10, vx: (l ? 1 : -1) * (24 + R() * 14) }; }
        if (roach) { roach.x += roach.vx * dt; roach.y += Math.sin(t * 9) * 0.3; if (roach.x < 4 || roach.x > 123) { roach = null; roachT = 7 + R() * 8; } }
        pops.update(dt); parts.update(dt);
        bob = Math.sin(t * 1.6);
        // The end.
        if (heart <= 0) {
          heart = 0; dead = x < 0.5 ? 'numb' : 'pain';
          ctx.sfx('lose'); ctx.flash(0.4);
          st.result = { win: false, score: Math.round(score), lines: [dead === 'numb' ? 'YOU WENT ALL THE WAY NUMB.' : 'IT ALL CAME FLOODING IN.', `IN THE ZONE ${Math.round(100 * inZone / Math.max(1, played))}%`, `WAVES RIDDEN ${ridden}/${painWaves}`] };
          return;
        }
        if (b >= total - 0.5) {
          const pct = Math.round(100 * inZone / Math.max(1, played));
          score += Math.round(heart * 1500) + ridden * 120;
          st.result = { win: true, score: Math.round(score), lines: [`IN THE ZONE ${pct}%`, `LONGEST CALM ${bestCalm.toFixed(1)}s`, `WAVES RIDDEN ${ridden}/${painWaves}`, `MEMORIES ${remembered}`, `HEART LEFT ${Math.round(heart * 100)}%`] };
        }
      },
      endUpdate(dt) { fan += dt; hitFlash = Math.max(0, hitFlash - dt * 2); },
      draw(g) {
        const b = ctx.beat(), sec = secAt(b), z = st.zone(), lo = z.c - z.half, hi = z.c + z.half;
        rect(g, 0, 0, W, H, P.ink);
        // ---- the room, painted small then shown at 2x
        rg.drawImage(ROOM(), 0, 0);
        if (roach) { rect(rg, roach.x, roach.y, 2, 1, '#1e110b'); px(rg, roach.x + (roach.vx > 0 ? 2 : -1), roach.y, '#3b2216'); }
        const face = x < lo - 0.02 ? faces.numb : x > hi + 0.02 ? faces.pain : faces.calm;
        rg.drawImage(face, 44, 36);
        for (const r of rings) { rg.globalAlpha = Math.max(0, 0.7 - r.r / 40); ring(rg, 51, 44, r.r, r.c); rg.globalAlpha = 1; }
        parts.draw(rg);
        // Memories float up through the fan's shadow.
        for (const m of mems) {
          const a = Math.min(1, m.t * 3) * Math.min(1, (m.life - m.t) * 1.5);
          rg.globalAlpha = Math.max(0, a); rg.drawImage(memory(m.k), Math.round(m.x - 8), Math.round(m.y - 7)); rg.globalAlpha = 1;
        }
        // Ceiling fan: shadow on the floor, then the blades between us and him.
        const fx = 76, fy = 40;
        for (const [ox, oy, col, alpha] of [[5, 7, '#0a0a10', 0.25], [0, 0, '#3a2216', 0.88]]) {
          rg.globalAlpha = alpha;
          for (let k = 0; k < 4; k++) {
            const a = fan + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(a + 0.13), sb = Math.sin(a + 0.13);
            poly(rg, [[fx + ox + ca * 4, fy + oy + sa * 4], [fx + ox + ca * 25, fy + oy + sa * 25], [fx + ox + cb * 25, fy + oy + sb * 25], [fx + ox + cb * 4, fy + oy + sb * 4]], col);
            if (!ox) line(rg, fx + ca * 6, fy + sa * 6, fx + ca * 26, fy + sa * 26, '#7a4a2c');
          }
          rg.globalAlpha = 1;
        }
        ellipse(rg, fx, fy, 4, 4, '#36363f'); ellipse(rg, fx, fy, 2, 2, '#ffe9a0'); px(rg, fx - 1, fy - 1, P.white);
        g.imageSmoothingEnabled = false;
        g.drawImage(room, 0, 0, RW, RH, 0, RY, RW * 2, RH * 2);
        // ---- how it feels: grey when numb, red when it hurts
        const numbK = dead === 'numb' ? 1 : Math.max(0, Math.min(1, (lo - x) / 0.22 + 0.15 * (x < lo)));
        const painK = dead === 'pain' ? 1 : Math.max(0, Math.min(1, (x - hi) / 0.22 + 0.15 * (x > hi)));
        if (numbK > 0) {
          g.globalCompositeOperation = 'saturation'; g.globalAlpha = Math.min(1, numbK * 1.2); rect(g, 0, RY, W, RH * 2, '#808080');
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = numbK * 0.35; rect(g, 0, RY, W, RH * 2, '#9aa4b0'); g.globalAlpha = 1;
        }
        if (painK > 0) {
          g.globalCompositeOperation = 'color'; g.globalAlpha = Math.min(1, painK * 0.8); rect(g, 0, RY, W, RH * 2, '#e3202e');
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = painK * 0.22; rect(g, 0, RY, W, RH * 2, '#ff2030'); g.globalAlpha = 1;
        }
        // Waves coming: the edges tighten a beat early.
        let tellR = 0, tellB = 0;
        for (let i = wi; i < waves.length && waves[i].beat - b < TELL; i++) {
          const k = 1 - (waves[i].beat - b) / TELL;
          if (waves[i].kind === 'pain') tellR = Math.max(tellR, k * (waves[i].big ? 1 : 0.7)); else tellB = Math.max(tellB, k * 0.8);
        }
        vignette(g, 0, RY, W, RH * 2, '#ff1828', tellR * 0.8);
        vignette(g, 0, RY, W, RH * 2, '#7a9ab8', tellB * 0.8);
        if (hitFlash > 0) vignette(g, 0, RY, W, RH * 2, hitCol, hitFlash);
        pops.draw(g);
        // ---- HUD
        topBar(g, 'FEEL NOTHING', String(Math.round(score)).padStart(6, '0'), { in: 'INTRO', V: 'VERSE', C: 'CHORUS', B: 'BRIDGE', out: 'OUTRO' }[sec.name] || '');
        beatLamp(g, 246, 22, b, sec.name === 'C' ? P.red : P.cyan);
        const mult = 1 + Math.min(3, Math.floor(calm / 4));
        if (calm > 0.5) text(g, `CALM x${mult}`, 6, 18, mult > 1 ? P.lime : P.s3, { shadow: P.ink });
        win(g, 4, 171, 248, 51);
        const gx = 36, gw = 184, gy = 181, gh = 9;
        text(g, 'FEEL', 10, gy + 1, P.s3);
        rect(g, gx - 1, gy - 1, gw + 2, gh + 2, P.ink);
        const zl = Math.round(gx + lo * gw), zh = Math.round(gx + hi * gw);
        for (let i = 0; i < gw; i++) {
          const u = i / gw, X = gx + i;
          let c;
          if (X < zl) c = mix('#4a5468', '#9aa4b8', u / Math.max(0.01, lo));
          else if (X > zh) c = mix('#c83040', '#ff6a5e', (u - hi) / Math.max(0.01, 1 - hi));
          else c = Math.abs(u - z.c) < 0.02 ? P.lime : P.green;
          rect(g, X, gy, 1, gh, c);
          if (i % 23 === 0) rect(g, X, gy + gh - 2, 1, 2, P.ink);
        }
        rect(g, gx, gy, gw, 1, '#ffffff33');
        rect(g, zl - 1, gy - 2, 1, gh + 4, P.white); rect(g, zh + 1, gy - 2, 1, gh + 4, P.white);
        const nx = Math.round(gx + x * gw);
        const nc = x < lo ? '#bdeaf4' : x > hi ? P.amber : P.white;
        rect(g, nx, gy - 3, 1, gh + 6, P.ink); rect(g, nx - 1, gy - 4, 3, 1, nc); rect(g, nx - 2, gy - 5, 5, 1, nc); rect(g, nx, gy - 3, 1, gh + 5, nc);
        text(g, 'NUMB', gx, gy + gh + 4, '#9aa4b8');
        text(g, 'OKAY', (zl + zh) / 2, gy + gh + 4, P.lime, { align: 'center' });
        text(g, 'PAIN', gx + gw, gy + gh + 4, '#ff6a5e', { align: 'right' });
        bar(g, 52, 209, 120, heart, heart > 0.35 ? P.pink : (t * 6 | 0) % 2 ? P.red : P.blood, 'HEART');
        text(g, 'Ⓐ NUMB  Ⓑ FEEL', 244, 208, P.s3, { align: 'right' });
        // Intro note so the player can read the room first.
        if (t < 2.5 && !st.result) { const a = Math.min(1, (2.5 - t) * 2); g.globalAlpha = a; win(g, 46, 74, 164, 28); text(g, 'KEEP THE NEEDLE IN OKAY', W / 2, 84, P.white, { align: 'center' }); g.globalAlpha = 1; }
        if (dead) { text(g, dead === 'numb' ? 'NOTHING LEFT TO FEEL' : 'TOO MUCH', W / 2, 60, P.white, { align: 'center', scale: 2, shadow: P.ink }); }
      },
      // Test bot: lean against the next wave before it lands, then steer back to the middle.
      auto() {
        botF++;
        const b = ctx.beat(), z = st.zone();
        let target = z.c;
        for (let i = wi; i < waves.length && waves[i].beat - b < 0.9; i++) target -= waves[i].imp * 0.16 * (1 - (waves[i].beat - b) / 0.9);
        const err = x + v * 0.22 - target;
        const tog = botF % 4 < 2;
        if (err > 0.05) return tog ? ['a'] : [];
        if (err < -0.05) return tog ? ['b'] : [];
        if (err > 0.012) return ['a'];
        if (err < -0.012) return ['b'];
        return [];
      },
    };
    return st;
  },
};
