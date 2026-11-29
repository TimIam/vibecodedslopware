// Track 13, "Whatsername": FIND HER. He can't remember her name, only her face. A crowd drifts
// along a city sidewalk; she is somewhere in it: magenta bob with blunt bangs, denim jacket,
// plaid skirt, a spray can on her belt. The photo in the corner is the only reference, and it
// fades a little more every round. Move the spotlight, press A on her. A wrong face costs time.
// Five rounds, bigger and faster crowds, and from round two on, people who almost look like her.
// Find her in four rounds to clear. On the last find she turns around, and the screen holds.
import { W, H, P, canvas, rect, px, line, poly, ellipse, ring, sky, stars, skyline, drawStrip, outline, mix, rng, ditherRect } from '../gfx.js';
import { text, measure } from '../font.js';
import { bust, CAST, WHATS } from '../art.js';
import { topBar, Pops, Particles } from '../hud.js';

const LANES = [124, 144, 164, 184, 204];          // feet y of each row of walkers
const ROUNDS = [
  { n: 14, speed: 15, decoys: [] },
  { n: 20, speed: 19, decoys: ['magLong'] },
  { n: 26, speed: 23, decoys: ['magLong', 'denimShort'] },
  { n: 32, speed: 27, decoys: ['magBobLeather', 'magLong', 'denimShort'] },
  { n: 38, speed: 31, decoys: ['magBobLeather', 'magBobBare', 'pinkBobDenim', 'magLong'] },
];
const ROUND_T = 11, CURSOR_V = 124, FOUND_HOLD = 1.3, MISS_HOLD = 1.5;

// ----------------------------------------------------------------- people
const SKINS = ['#f0c8a8', '#efc29a', '#d9a070', '#a8703f', '#7a4a2d', '#5a3420'];
const HAIRS = ['#16141d', '#16141d', '#4c2d1d', '#784a2d', '#e0c060', '#a3a3ae', '#c8582a', '#33467a', '#3f9a48', '#e0e0e6'];
const JACKETS = ['#22222b', '#62626f', '#1f472a', '#760c14', '#1f2136', '#9c6a17', '#524778', '#a6703f', '#363642', '#784a2d', '#e0e0e6', '#1b5a6a'];
const PANTS = ['#1f2a48', '#16141d', '#4c2d1d', '#62626f', '#a6703f', '#363642'];
const UMBS = ['#e1222b', '#1f2136', '#16141d', '#ffc24a', '#1b5a6a', '#7c4a8a'];
const STYLES = ['short', 'short', 'long', 'pony', 'cap', 'beanie', 'mohawk', 'afro', 'bald', 'hat', 'bobBare'];
const MAG = { c: '#d6336c', d: '#7a1d52', l: '#ff8fae' }, PINK = { c: '#ff8fae', d: '#c06078', l: '#ffd0dc' };
const DENIM = '#3f5a92';

function personSpec(r, kind = 'plain') {
  const pick = a => a[(r() * a.length) | 0];
  const hc = pick(HAIRS);
  const s = {
    skin: pick(SKINS), hair: pick(STYLES), hairC: hc, hairD: mix(hc, '#000000', 0.4), hairL: mix(hc, '#ffffff', 0.3),
    jacket: pick(JACKETS), open: r() < 0.5, shirt: pick(['#fbfaf5', '#16141d', '#e1222b', '#4cc6e0', '#a8d84a']),
    pants: pick(PANTS), skirt: false, can: false, umb: r() < 0.14 ? pick(UMBS) : null, hatC: pick(['#e1222b', '#16141d', '#1f2136', '#ffc24a', '#3f9a48']),
    bag: r() < 0.25, scarf: r() < 0.15 ? pick(['#e1222b', '#ffc24a', '#4cc6e0']) : null,
  };
  const mag = (h, col = MAG) => { s.hair = h; s.hairC = col.c; s.hairD = col.d; s.hairL = col.l; s.umb = null; };
  if (kind === 'her') { mag('bob'); s.jacket = DENIM; s.open = true; s.shirt = '#16141d'; s.pants = '#24242c'; s.skirt = true; s.can = true; s.bag = false; s.scarf = null; }
  if (kind === 'magLong') { mag(r() < 0.5 ? 'long' : 'pony'); }
  if (kind === 'denimShort') { s.jacket = DENIM; s.open = true; s.hair = pick(['short', 'bobBare', 'long', 'cap']); }
  if (kind === 'magBobLeather') { mag('bob'); s.jacket = '#22222b'; s.open = true; }
  if (kind === 'magBobBare') { mag('bobBare'); s.jacket = DENIM; s.open = true; }
  if (kind === 'pinkBobDenim') { mag('bob', PINK); s.jacket = DENIM; s.open = true; }
  return s;
}

// A walker, 16x32, facing right, two walk frames. Drawn at 2x on screen.
function paintPerson(s, f) {
  const [c, g] = canvas(16, 32);
  const sk = s.skin, skD = mix(sk, '#000000', 0.25), jc = s.jacket, jL = mix(jc, '#ffffff', 0.22), jD = mix(jc, '#000000', 0.35);
  // Behind the head: long hair and afros.
  if (s.hair === 'afro') ellipse(g, 7.5, 11.5, 5.5, 5, s.hairC);
  if (s.hair === 'long') { rect(g, 3, 11, 3, 10, s.hairD); rect(g, 4, 11, 2, 9, s.hairC); }
  if (s.hair === 'bob' || s.hair === 'bobBare') rect(g, 3, 11, 3, 6, s.hairD);
  // Legs (with the walk), skirt, shoes.
  const lg = f ? [[4, 25, 5, 30], [11, 25, 12, 30]] : [[6, 25, 6, 30], [9, 25, 9, 30]];
  for (const [x0, y0, x1, y1] of lg) { line(g, x0, y0, x1, y1, s.pants); line(g, x0 + 1, y0, x1 + 1, y1, s.pants); rect(g, x1 - (x1 < 8 ? 1 : 0), 31, 3, 1, '#16141d'); }
  if (s.skirt) { rect(g, 4, 24, 8, 3, P.red); for (let x = 4; x < 12; x += 2) px(g, x, 25, P.blood); px(g, 5, 24, '#ff6a5e'); }
  // Arms behind and torso.
  rect(g, 3, 17, 1, 6, jD); px(g, 3, 23, skD);
  rect(g, 4, 17, 8, 8, jc); rect(g, 4, 17, 1, 8, jL); rect(g, 11, 17, 1, 8, jD);
  if (s.open) { rect(g, 7, 17, 2, 7, s.shirt); px(g, 6, 17, jL); px(g, 9, 17, jL); }
  if (s.jacket === DENIM) { px(g, 5, 19, '#6f8cc4'); px(g, 10, 19, '#6f8cc4'); rect(g, 4, 23, 8, 1, '#283c68'); }
  if (s.scarf) rect(g, 5, 17, 6, 2, s.scarf);
  if (s.bag) { line(g, 5, 17, 11, 23, '#4c2d1d'); rect(g, 11, 22, 3, 3, '#784a2d'); }
  if (s.can) { rect(g, 11, 21, 2, 4, '#c8c8d0'); px(g, 11, 21, P.white); px(g, 12, 20, P.red); px(g, 11, 20, '#62626f'); }
  // Front arm swings.
  if (f) { line(g, 12, 17, 13, 22, jc); px(g, 13, 23, sk); } else { rect(g, 12, 17, 1, 6, jc); px(g, 12, 23, sk); }
  // Head.
  rect(g, 7, 15, 2, 2, skD);
  ellipse(g, 8, 12.5, 3.3, 3.4, sk); px(g, 5, 14, skD); px(g, 11, 12, sk);
  px(g, 8, 13, '#16141d'); px(g, 10, 13, '#16141d');
  // Hair on top.
  const H = s.hairC, D = s.hairD, L = s.hairL;
  const cap = () => { rect(g, 6, 8, 5, 1, H); rect(g, 5, 9, 7, 2, H); px(g, 6, 8, L); px(g, 7, 9, L); };
  switch (s.hair) {
    case 'short': cap(); rect(g, 4, 10, 2, 3, D); break;
    case 'long': cap(); rect(g, 4, 10, 2, 4, D); px(g, 11, 11, H); break;
    case 'pony': cap(); rect(g, 4, 10, 2, 2, D); rect(g, 2, 11, 2, 6, H); px(g, 2, 16, D); break;
    case 'bob': cap(); rect(g, 4, 10, 2, 7, H); rect(g, 6, 11, 6, 1, H); px(g, 11, 11, D); rect(g, 11, 12, 1, 3, H); rect(g, 4, 16, 2, 1, D); break;   // blunt bangs + side lock
    case 'bobBare': cap(); rect(g, 4, 10, 2, 7, H); rect(g, 4, 16, 2, 1, D); break;                                                           // no bangs
    case 'cap': rect(g, 5, 8, 6, 3, s.hatC); rect(g, 10, 10, 4, 1, mix(s.hatC, '#000000', 0.3)); px(g, 6, 8, mix(s.hatC, '#ffffff', 0.4)); rect(g, 4, 11, 2, 2, H); break;
    case 'beanie': rect(g, 5, 6, 6, 5, s.hatC); rect(g, 5, 10, 6, 1, mix(s.hatC, '#ffffff', 0.3)); rect(g, 7, 5, 2, 1, P.white); rect(g, 4, 11, 1, 2, H); break;
    case 'mohawk': rect(g, 7, 4, 2, 6, H); px(g, 7, 4, L); break;
    case 'afro': px(g, 4, 9, L); px(g, 6, 7, L); break;
    case 'hat': rect(g, 3, 10, 10, 1, s.hatC); rect(g, 5, 7, 6, 3, s.hatC); rect(g, 5, 9, 6, 1, mix(s.hatC, '#000000', 0.4)); break;
    default: px(g, 7, 10, mix(sk, '#ffffff', 0.3)); break;
  }
  // Umbrella overhead.
  if (s.umb) {
    const u = s.umb, uL = mix(u, '#ffffff', 0.3);
    rect(g, 6, 0, 4, 1, u); rect(g, 4, 1, 8, 1, u); rect(g, 2, 2, 12, 2, u); rect(g, 1, 4, 14, 1, u);
    px(g, 1, 5, u); px(g, 5, 5, u); px(g, 10, 5, u); px(g, 14, 5, u); rect(g, 4, 1, 2, 2, uL);
    line(g, 8, 5, 12, 17, '#16141d');
  }
  return outline(c, P.ink);
}

// The street behind them, baked once.
let BG = null;
function background() {
  if (BG) return BG;
  const [c, g] = canvas(W, H);
  sky(g, 13, 60, [P.ink, P.deep, P.navy, P.indigo]);
  stars(g, 0, { n: 30, seed: 131, y0: 14, y1: 40 });
  drawStrip(g, skyline(132, 44, '#141426', P.indigo), 0, 18);
  const shops = [['RECORDS', P.magenta, '#2a1a30'], ['DINER', P.cyan, '#1a2430'], ['LAUNDRY', P.lime, '#1f2420'], ['BOOKS', P.amber, '#2a2018']];
  shops.forEach(([name, col, wall], i) => {
    const x = i * 64;
    rect(g, x, 38, 64, 66, wall); rect(g, x, 38, 64, 2, mix(wall, '#ffffff', 0.15)); rect(g, x + 63, 38, 1, 66, P.ink);
    rect(g, x + 6, 44, 52, 11, P.ink); text(g, name, x + 32, 46, col, { align: 'center' });
    rect(g, x + 6, 60, 52, 34, P.ink); rect(g, x + 8, 62, 48, 30, i % 2 ? '#3a3020' : '#40301c');
    for (let s = 0; s < 3; s++) { rect(g, x + 10, 68 + s * 8, 44, 1, '#2a2018'); for (let k = 0; k < 8; k++) if ((k * 7 + s * 3 + i) % 3) rect(g, x + 11 + k * 5, 64 + s * 8, 3, 4, [P.red, P.cyan, P.amber, P.cream][(k + s + i) % 4]); }
    g.globalAlpha = 0.25; rect(g, x + 8, 62, 48, 30, P.amber); g.globalAlpha = 1;
    // Striped awning.
    for (let k = 0; k < 8; k++) rect(g, x + 4 + k * 7, 56, 7, 4, k % 2 ? col : P.cream);
    rect(g, x + 4, 60, 56, 1, P.ink);
  });
  // Sidewalk.
  rect(g, 0, 104, W, 120, '#26232e');
  for (let y = 108; y < H; y += 20) rect(g, 0, y, W, 1, '#1d1b24');
  for (let y = 108, k = 0; y < H; y += 20, k++) for (let x = (k % 2) * 16; x < W; x += 32) rect(g, x, y, 1, 20, '#1d1b24');
  g.globalAlpha = 0.12; for (let i = 0; i < 4; i++) ellipse(g, 32 + i * 64, 112, 34, 7, P.amber); g.globalAlpha = 1;
  // Lamp posts.
  for (const x of [8, 136]) { rect(g, x, 30, 2, 80, P.ink); rect(g, x - 2, 28, 6, 3, P.ink); ellipse(g, x + 1, 32, 2, 1, P.amber); }
  BG = c;
  return c;
}

export default {
  id: 'whatsername', track: 13, song: 'whatsername', name: 'Whatsername', title: 'FIND HER',
  blurb: "He can't remember her name, only her face, and the photo is fading. Find her: magenta bob, blunt bangs, denim jacket, a spray can on her belt.",
  how: ['◀▲▼▶ MOVE LIGHT', 'Ⓐ THAT\'S HER', 'WRONG: -2 SEC', 'FIND HER 4 TIMES'],
  par: [5000, 7500, 9500, 11000],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng, pops = Pops(), parts = Particles();
    const bg = background();
    const photo = bust(CAST.whats, false);
    let round = -1, people = [], her = null, rt = 0, state = 'play', st = 0, t = 0, score = 0, wrongs = 0, timeLeftSum = 0, done = false;
    const marks = [];   // per round: 'found' | 'lost'
    let cx = 128, cy = 150, botWait = 0;

    function startRound() {
      round++;
      const cfg = ROUNDS[round];
      people = [];
      const make = (kind, lane, x) => {
        const spec = personSpec(R, kind);
        const dir = R() < 0.5 ? -1 : 1;
        return { spec, kind, lane, feet: LANES[lane], x, dir, v: cfg.speed * (0.7 + R() * 0.6), walk: R() * 20, frames: [paintPerson(spec, 0), paintPerson(spec, 1)], wrong: 0 };
      };
      for (let i = 0; i < cfg.n; i++) people.push(make('plain', i % LANES.length, R() * (W + 40) - 20));
      for (const d of cfg.decoys) people.push(make(d, (R() * LANES.length) | 0, 20 + R() * (W - 40)));
      her = make('her', (R() * LANES.length) | 0, 40 + R() * (W - 80));
      people.push(her);
      people.sort((a, b) => a.feet - b.feet || a.x - b.x);
      rt = ROUND_T; state = 'play'; st = 0; botWait = 0.7 + R() * 0.4;
    }
    startRound();

    // Who is under the light: the frontmost body there, else the nearest head.
    function pickAt(x, y) {
      let best = null;
      for (const p of people) if (x >= p.x - 11 && x <= p.x + 11 && y >= p.feet - 50 && y <= p.feet) if (!best || p.feet >= best.feet) best = p;
      if (best) return best;
      let bd = 13;
      for (const p of people) { const d = Math.hypot(p.x - x, p.feet - 38 - y); if (d < bd) { bd = d; best = p; } }
      return best;
    }

    function finish() {
      done = true;
      const found = marks.filter(m => m === 'found').length, win = found >= 4;
      if (found === 5) score += 1500;
      inst.result = { win, score: Math.max(0, score), lines: [win ? (found === 5 ? 'THERE YOU ARE' : 'ALMOST HER NAME') : 'LOST IN THE CROWD', `FOUND HER    ${found}/5`, `WRONG FACES  ${wrongs}`, `TIME TO SPARE ${timeLeftSum.toFixed(1)} S`, win ? '' : 'FIND HER 4 TIMES TO CLEAR'] };
    }

    const inst = {
      result: null,
      get her() { return her; },
      update(dt) {
        t += dt;
        if (done) return;
        st += dt;
        // The crowd keeps walking until the round ends; then everyone freezes for the reveal.
        if (state === 'play') {
          for (const p of people) {
            p.x += p.dir * p.v * dt; p.walk += p.v * dt;
            if (p.x < -24) p.x += W + 48; if (p.x > W + 24) p.x -= W + 48;
          }
        }
        for (const p of people) p.wrong = Math.max(0, p.wrong - dt);
        if (state === 'play') {
          const [ax, ay] = ctx.I.axis();
          cx = Math.max(6, Math.min(W - 6, cx + ax * CURSOR_V * dt));
          cy = Math.max(64, Math.min(210, cy + ay * CURSOR_V * dt));
          rt -= dt;
          if (ctx.I.hit('a')) {
            const p = pickAt(cx, cy);
            if (p === her) {
              const bonus = Math.round(Math.max(0, rt) * 100);
              score += 1000 + bonus; timeLeftSum += Math.max(0, rt);
              marks.push('found'); state = 'found'; st = 0;
              ctx.sfx('perfect'); ctx.sfx('heart');
              pops.add('+' + (1000 + bonus), her.x, her.feet - 58, P.amber, 1.2);
              parts.burst(her.x, her.feet - 40, 14, [P.pink, P.magenta, P.white], 60, 0.7, 60);
              if (round === ROUNDS.length - 1 && marks.filter(m => m === 'found').length >= 4) { state = 'hold'; her.from = [her.x, her.feet]; }
            } else if (p) {
              p.wrong = 0.9; rt -= 2; wrongs++; score -= 200;
              ctx.sfx('miss'); ctx.shake(2);
              pops.add('NOT HER', p.x, p.feet - 56, P.red, 0.8);
            } else ctx.sfx('move');
          }
          if (state === 'play' && rt <= 0) { marks.push('lost'); state = 'lost'; st = 0; ctx.sfx('lose', 0.5); }
        } else if (state === 'found' && st > FOUND_HOLD) {
          if (round + 1 < ROUNDS.length) startRound(); else finish();
        } else if (state === 'lost' && st > MISS_HOLD) {
          if (round + 1 < ROUNDS.length) startRound(); else finish();
        } else if (state === 'hold') {
          // The crowd stops; she steps out of it toward the light.
          const e = Math.min(1, st / 0.6), k = e * e * (3 - 2 * e);
          her.x = her.from[0] + (88 - her.from[0]) * k; her.feet = her.from[1] + (182 - her.from[1]) * k;
          if (st > 3.0) finish();
        }
        pops.update(dt); parts.update(dt);
      },
      draw(g) {
        g.drawImage(bg, 0, 0);
        // A flickering neon over the record shop.
        if (Math.sin(t * 9) > 0.7) { g.globalAlpha = 0.35; rect(g, 6, 44, 52, 11, P.magenta); g.globalAlpha = 1; }
        // The crowd, back row first.
        for (const p of people) {
          const fr = p.frames[((p.walk / 7) | 0) % 2];
          g.save(); g.translate(Math.round(p.x), 0); if (p.dir < 0) g.scale(-1, 1);
          if (!(state === 'hold' && p === her)) g.drawImage(fr, 0, 0, 16, 32, -16, p.feet - 64, 32, 64);
          g.restore();
          if (p.wrong > 0 && (p.wrong * 10 | 0) % 2) { line(g, p.x - 6, p.feet - 50, p.x + 6, p.feet - 38, P.red); line(g, p.x + 6, p.feet - 50, p.x - 6, p.feet - 38, P.red); }
        }
        // Spotlight on her (found, lost, or the final hold).
        if (state !== 'play') {
          const r = state === 'hold' ? 22 + Math.min(1, st * 2) * 6 : 20;
          const k = state === 'hold' ? Math.min(0.82, st * 1.4) : Math.min(0.55, st * 2);
          const hx = her.x, hy = her.feet - 30;
          g.globalAlpha = k;
          for (let y = 13; y < H; y++) {
            const dy = y + 0.5 - hy, hw = Math.abs(dy) < r ? Math.sqrt(r * r - dy * dy) : 0;
            if (!hw) { rect(g, 0, y, W, 1, P.ink); continue; }
            rect(g, 0, y, Math.max(0, hx - hw), 1, P.ink); rect(g, hx + hw, y, W - hx - hw, 1, P.ink);
          }
          g.globalAlpha = 1;
          ring(g, hx, hy, r + 1, state === 'lost' ? P.s2 : P.pink);
          if (state === 'hold') {
            // Everyone else fades out, even inside the light; she steps forward, then turns around.
            g.globalAlpha = k * 0.6; ellipse(g, hx, hy, r, r, P.ink); g.globalAlpha = 1;
            if (st > 0.6) {
              const s = WHATS[0];
              g.drawImage(s, 0, 0, s.width, s.height, Math.round(hx - s.width), her.feet - s.height * 2, s.width * 2, s.height * 2);
            } else {
              const fr = her.frames[((t * 6) | 0) % 2];
              g.save(); g.translate(Math.round(her.x), 0); if (her.from[0] > 88) g.scale(-1, 1);
              g.drawImage(fr, 0, 0, 16, 32, -16, her.feet - 64, 32, 64); g.restore();
            }
          }
          if (state === 'found') text(g, 'THERE SHE IS', W / 2, 70, P.pink, { align: 'center', scale: 2, shadow: P.ink });
          if (state === 'lost') text(g, 'SHE SLIPPED AWAY', W / 2, 70, P.s3, { align: 'center', scale: 2, shadow: P.ink });
        }
        parts.draw(g); pops.draw(g);
        // The light the player moves.
        if (state === 'play') {
          const pulse = (t * 3 | 0) % 2;
          ring(g, cx + 0.5, cy + 0.5, 10 + pulse, P.ink, 2); ring(g, cx + 0.5, cy + 0.5, 9 + pulse, P.white);
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) rect(g, cx + dx * 13 - (dy ? 0 : dx < 0 ? 3 : 0), cy + dy * 13 - (dx ? 0 : dy < 0 ? 3 : 0), dy ? 1 : 4, dx ? 1 : 4, P.white);
        }
        // The fading photo, top left.
        rect(g, 4, 15, 48, 54, P.ink); rect(g, 5, 16, 46, 52, P.cream);
        g.drawImage(photo, 28, 22, 40, 40, 8, 19, 40, 40);
        const fade = Math.min(0.92, 0.08 + round * 0.16 + (ROUND_T - rt) / ROUND_T * 0.06);
        g.globalAlpha = fade; ditherRect(g, 8, 19, 40, 40, P.cream, 0.5); rect(g, 8, 19, 40, 40, mix(P.cream, P.s3, 0.3)); g.globalAlpha = 1;
        g.globalAlpha = Math.min(1, fade * 1.2); ditherRect(g, 8, 19, 40, 40, P.cream, 0.25); g.globalAlpha = 1;
        text(g, '???', 28, 61, P.navy, { align: 'center' });
        // Round, marks, the clock.
        text(g, 'ROUND ' + (round + 1) + '/' + ROUNDS.length, W - 4, 16, P.s4, { align: 'right', shadow: P.ink });
        for (let i = 0; i < ROUNDS.length; i++) {
          const x = W - 52 + i * 10, m = marks[i];
          rect(g, x, 26, 8, 7, P.ink);
          if (m === 'found') { poly(g, [[x + 1, 28], [x + 4, 31], [x + 7, 28], [x + 6, 27], [x + 4, 28], [x + 2, 27]], P.pink); }
          else if (m === 'lost') { line(g, x + 1, 27, x + 6, 32, P.s2); line(g, x + 6, 27, x + 1, 32, P.s2); }
          else rect(g, x + 1, 27, 6, 5, i === round ? P.s2 : P.s0);
        }
        const tl = Math.max(0, rt) / ROUND_T;
        rect(g, 0, 214, W, 10, P.ink); rect(g, 4, 217, W - 8, 4, P.s0);
        rect(g, 4, 217, Math.round((W - 8) * tl), 4, tl < 0.25 ? P.red : tl < 0.5 ? P.amber : P.pink);
        // The final beat: she turns, and the cut-in.
        if (state === 'hold' && st > 1.1) {
          const k = Math.min(1, (st - 1.1) * 5);
          const w = 150 * k, x0 = W - w, y0 = 120, h = 62;
          g.save(); g.beginPath(); g.moveTo(x0 + 14, y0); g.lineTo(W, y0); g.lineTo(W, y0 + h); g.lineTo(x0, y0 + h); g.closePath(); g.clip();
          rect(g, 0, y0, W, h, '#3a0f2a');
          for (let i = 0; i < 8; i++) rect(g, 0, y0 + i * 8 + ((t * 60) % 8), W, 1, '#7a1d52');
          g.drawImage(bust(CAST.whats, false), 0, 14, 96, 60, x0 + 46, y0 + 2, 96, 60);
          g.restore();
          if (k >= 1) text(g, 'THERE YOU ARE.', W - 12, y0 + h + 6, P.pink, { align: 'right', scale: 2, shadow: P.ink });
        }
        topBar(g, 'TRACK 13  WHATSERNAME', Math.max(0, score));
      },
      // Bot: wait a beat to "look", then glide the light onto her hair and press A.
      auto() {
        if (state !== 'play') return [];
        botWait -= 1 / 60;
        if (botWait > 0) return [];
        let tx = her.x + her.dir * her.v * 0.12, ty = her.feet - 40;
        if (pickAt(tx, ty) !== her) ty = her.feet - 47;
        const out = [];
        if (tx - cx > 2) out.push('right'); else if (cx - tx > 2) out.push('left');
        if (ty - cy > 2) out.push('down'); else if (cy - ty > 2) out.push('up');
        if (Math.hypot(tx - cx, ty - cy) < 5 && pickAt(cx, cy) === her) out.push('a');
        return out;
      },
    };
    return inst;
  },
};
