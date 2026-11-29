// Track 10, "Letterbomb": PIECE IT BACK TOGETHER. Her goodbye letter went off like a bomb and is
// raining down the room in letter tiles. Hold a shoebox over your head and catch the letters of
// her message in order (the word on the paper shows what comes next). Wrong letters cost a
// little; tiles that are still burning cost a strike. Three strikes and the letter is ash.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, sky, rng, mix, outline, ditherRect } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob, JESUS } from '../art.js';
import { topBar, Particles, Pops, hearts, banner } from '../hud.js';

// Her message, word by word. Written for the game.
const WORDS = ['JIMMY', 'WAS', 'NEVER', 'REAL.', 'HE', 'WAS', 'YOU.', 'I', 'CANT', 'STAY.', 'GOODBYE.'];
const NOISE = 'ABCDEFGHIKLMNOPRSTUVWY';
const TOP = 50, CATCH_Y = 162, FLOOR = 204, HALF = 15, MAXV = 150, ACC = 1100, STRIKES = 3;

// A torn scrap of the letter with one big letter on it (22x24), and a burning one.
const TW = 22, TH = 24, HH = 12;
const tileCache = new Map();
function tile(ch, burning) {
  const k = ch + (burning ? '!' : '');
  if (tileCache.has(k)) return tileCache.get(k);
  const [c, g] = canvas(TW, TH);
  const lx = Math.floor(TW / 2 - measure(ch, 2) / 2), edge = [[1, 3], [5, 1], [10, 2], [15, 1], [20, 2], [21, 21], [16, 23], [11, 22], [6, 23], [1, 22]];
  if (burning) {
    poly(g, edge, P.s0);
    for (let y = 1; y < TH; y++) for (let x = 0; x < TW; x++) if ((x * 7 + y * 5) % 9 === 0) px(g, x, y, P.brown0);
    poly(g, [[1, 3], [5, 1], [10, 2], [15, 1], [20, 2], [20, 6], [1, 7]], P.blood);
    for (let x = 2; x < 20; x += 3) px(g, x, 3 + (x % 2), P.orange);
    text(g, ch, lx, 7, P.orange, { scale: 2 });
  } else {
    poly(g, edge, P.cream);
    poly(g, [[1, 3], [5, 1], [10, 2], [15, 1], [20, 2], [20, 4], [1, 5]], P.white);
    for (let y = 8; y < 22; y += 5) rect(g, 2, y, 18, 1, mix(P.cream, P.cyan, 0.3));
    rect(g, 4, 2, 1, 20, mix(P.cream, P.red, 0.35));
    text(g, ch, lx, 6, P.navy, { scale: 2 });
  }
  outline(c);
  tileCache.set(k, c);
  return c;
}

// The shoebox, held overhead.
let BOX = null;
function box() {
  if (BOX) return BOX;
  const [c, g] = canvas(34, 14);
  blob(g, [{ x: 17, y: 9, rx: 15, ry: 4.5, h: 4 }], [P.brown0, P.brown1, P.brown2, P.brown3, P.tan], { clip: (x, y) => y >= 6 });
  rect(g, 2, 6, 30, 6, P.brown2); rect(g, 2, 6, 30, 1, P.tan); rect(g, 2, 11, 30, 1, P.brown0);
  rect(g, 4, 4, 26, 3, P.ink); rect(g, 5, 5, 24, 1, P.brown0);           // the open mouth
  poly(g, [[2, 6], [0, 1], [5, 1], [6, 6]], P.brown3); poly(g, [[32, 6], [34, 1], [29, 1], [28, 6]], P.brown1);   // flaps
  text(g, 'KICKS', 17 - Math.floor(measure('KICKS') / 2), 6, P.blood);
  BOX = outline(c);
  return BOX;
}

export default {
  id: 'letterbomb', track: 10, song: 'letterbomb', name: 'Letterbomb', title: 'PIECE IT BACK TOGETHER',
  blurb: 'Her letter went off like a bomb and is raining down the room. Catch her words in order with a shoebox. Dodge the bits that are still burning.',
  how: ['◀▶ MOVE THE BOX', 'CATCH IN ORDER', 'WRONG ONE: -50', 'BURNING: STRIKE'],
  par: [5500, 8000, 10000, 11500],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng, parts = Particles(), pops = Pops();
    const letters = [];   // every letter of the message, in order: { ch, word, i }
    WORDS.forEach((w, wi) => { for (let i = 0; i < w.length; i++) if (w[i] !== '.') letters.push({ ch: w[i], word: wi, i }); });
    let li = 0, wordsDone = 0, strikes = 0, score = 0, combo = 0, best = 0, t = 0, spawnT = 0.6, done = false;
    let bx = W / 2, bvx = 0, walk = 0, shake = 0, wordFlash = 0, endT = 0;
    let wrong = 0, caught = 0, burns = 0;
    const tiles = [];
    const need = () => letters[li] ? letters[li].ch : null;
    const level = () => wordsDone;

    function spawn() {
      const lv = level();
      const nd = need(); if (!nd) return;
      const inFlight = tiles.some(o => !o.burn && o.ch === nd && o.y + HH < CATCH_Y - 4);
      const pBurn = Math.min(0.34, 0.13 + lv * 0.02);
      let kind = R() < pBurn ? 'burn' : (!inFlight || R() < 0.5) ? 'need' : 'noise';
      if (!inFlight && kind === 'burn' && R() < 0.5) kind = 'need';
      const ch = kind === 'need' ? nd : NOISE[(R() * NOISE.length) | 0];
      const x0 = 20 + R() * (W - 40);
      tiles.push({ ch, burn: kind === 'burn', x0, x: x0, y: TOP, vy: 40 + lv * 5 + R() * 14, age: 0, amp: 2 + R() * 4, f: 1.5 + R() * 1.5, ph: R() * 6.28, spin: R() < 0.5 ? -1 : 1 });
    }
    const swayX = (o, ahead = 0) => o.x0 + Math.sin((o.age + ahead) * o.f + o.ph) * o.amp;
    const ttc = o => (CATCH_Y - (o.y + HH)) / o.vy;

    function hitBurn(o) {
      strikes++; burns++; combo = 0; shake = 5; ctx.shake(4); ctx.sfx('boom'); ctx.flash(0.3);
      parts.burst(o.x, CATCH_Y, 18, [P.orange, P.amber, P.red, P.s2], 90, 0.7);
      pops.add('OUCH!', o.x, CATCH_Y - 14, P.red);
      if (strikes >= STRIKES) finish(false);
    }
    function catchLetter(o) {
      const nd = need();
      if (o.ch === nd) {
        caught++; combo++; best = Math.max(best, combo);
        const pts = 100 + Math.min(combo, 10) * 10; score += pts;
        ctx.sfx('good'); ctx.A.noteNow('glock', 72 + (li % 8) * 2, 0.15, 0.9);
        parts.burst(o.x, CATCH_Y - 2, 8, [P.cream, P.white, P.cyan], 50, 0.4);
        pops.add('+' + pts, o.x, CATCH_Y - 12, P.cream);
        const w = letters[li].word; li++;
        if (!letters[li] || letters[li].word !== w) {
          wordsDone++; score += 300; wordFlash = 1.2; ctx.sfx('perfect');
          if (!letters[li]) finish(true);
        }
      } else {
        wrong++; combo = 0; score = Math.max(0, score - 50); ctx.sfx('miss'); shake = 2;
        pops.add('-50', o.x, CATCH_Y - 12, P.red);
      }
    }
    function finish(win) {
      if (done) return;
      done = true;
      if (win) { score += (STRIKES - strikes) * 500 + Math.round(Math.max(0, 110 - t) * 15); ctx.sfx('crowd'); ctx.flash(0.5); }
      inst.result = {
        win, score,
        lines: [win ? 'HE READ EVERY WORD' : 'THE LETTER BURNED UP', `WORDS       ${wordsDone}/${WORDS.length}`, `LETTERS     ${caught}`, `WRONG ONES  ${wrong}`, `BURNS       ${burns}`, `TIME        ${Math.round(t)}S`],
      };
    }

    const inst = {
      result: null,
      get tiles() { return tiles; }, get box() { return bx; },
      update(dt) {
        if (done) { endT += dt; for (const o of tiles) { o.y += o.vy * dt * 0.3; o.age += dt; } parts.update(dt); pops.update(dt); return; }
        t += dt;
        if (shake > 0) shake = Math.max(0, shake - dt * 20);
        if (wordFlash > 0) wordFlash -= dt;
        // The box: a little momentum, so it feels like carrying something.
        const ax = (ctx.I.down('right') ? 1 : 0) - (ctx.I.down('left') ? 1 : 0);
        if (ax) bvx += ax * ACC * dt; else bvx -= Math.sign(bvx) * Math.min(Math.abs(bvx), ACC * 1.3 * dt);
        bvx = Math.max(-MAXV, Math.min(MAXV, bvx));
        bx += bvx * dt;
        if (bx < 18) { bx = 18; bvx = 0; } if (bx > W - 18) { bx = W - 18; bvx = 0; }
        if (Math.abs(bvx) > 10) walk += dt * Math.abs(bvx) / 30;
        // Tiles.
        spawnT -= dt;
        if (spawnT <= 0) { spawn(); spawnT = Math.max(0.3, 0.52 - level() * 0.02) * (0.8 + R() * 0.4); }
        for (let i = tiles.length - 1; i >= 0; i--) {
          const o = tiles[i];
          const prev = o.y + HH;
          o.age += dt; o.y += o.vy * dt; o.x = swayX(o);
          const bot = o.y + HH;
          if (prev < CATCH_Y && bot >= CATCH_Y && Math.abs(o.x - bx) <= HALF + 6) {
            tiles.splice(i, 1);
            if (o.burn) hitBurn(o); else catchLetter(o);
            if (done) break;
            continue;
          }
          if (bot >= FLOOR + 6) {
            tiles.splice(i, 1);
            if (o.burn) { parts.burst(o.x, FLOOR + 4, 10, [P.orange, P.amber, P.s1], 60, 0.5); ctx.sfx('kick', 0.4); }
            else parts.burst(o.x, FLOOR + 4, 4, [P.cream, P.tan], 30, 0.3);
          }
        }
        parts.update(dt); pops.update(dt);
      },
      draw(g) {
        drawRoom(g, t);
        // Smoke where the envelope went off, along the top of the room.
        for (let i = 0; i < 14; i++) {
          const x = (i * 23 + t * (6 + i % 3 * 4)) % (W + 40) - 20, y = TOP - 2 + Math.sin(t * 1.3 + i) * 3;
          ellipse(g, x, y, 14, 7, i % 2 ? P.s1 : P.s0); ellipse(g, x - 3, y - 2, 8, 4, i % 3 ? P.s2 : P.s1);
          if (i % 4 === 0) { px(g, x + 4, y + 4 + (t * 20 + i) % 6, P.orange); }
        }
        // Falling tiles. Burning ones trail smoke and spit sparks.
        for (const o of tiles) {
          const s = tile(o.ch, o.burn), x = Math.round(o.x - TW / 2), y = Math.round(o.y - HH);
          if (o.burn) {
            for (let k = 1; k < 5; k++) { g.globalAlpha = 0.35 - k * 0.07; ellipse(g, o.x - Math.sin(o.age * 3) * k, o.y - 8 - k * 5, 2 + k, 2 + k * 0.5, P.s2); }
            g.globalAlpha = 1;
          }
          g.drawImage(s, x, y);
          if (o.burn) {
            const f = (t * 14 + o.ph * 5 | 0) % 3;
            poly(g, [[x + 2, y + 4], [x + 5, y - 3 - f], [x + 8, y + 2], [x + 11, y - 5 + f], [x + 14, y + 2], [x + 17, y - 2 - f], [x + 20, y + 4]], P.orange);
            poly(g, [[x + 5, y + 4], [x + 8, y - f], [x + 11, y + 3], [x + 14, y - 1 + f], [x + 17, y + 4]], P.amber);
            px(g, x + 10 + (f - 1) * 4, y - 7 - f, P.white); px(g, x + 4 + f * 5, y - 4, P.amber);
          }
        }
        // Jesus and the box.
        const moving = Math.abs(bvx) > 10;
        const fr = moving ? 1 + ((walk * 2 | 0) % 2) : 0;
        const J = JESUS[fr], sx = Math.round(bx + (shake > 0 ? Math.sin(t * 90) * shake : 0));
        g.globalAlpha = 0.4; ellipse(g, sx, FLOOR + 10, 16, 3, P.ink); g.globalAlpha = 1;
        g.drawImage(J, 0, 0, J.width, J.height, sx - J.width, FLOOR + 12 - J.height * 2, J.width * 2, J.height * 2);
        // Arms up to the box.
        const ay = FLOOR + 12 - J.height * 2 + 14;
        for (const s of [-1, 1]) { line(g, sx + s * 9, ay, sx + s * 12, CATCH_Y + 8, '#1c1c24'); line(g, sx + s * 10, ay, sx + s * 13, CATCH_Y + 8, '#3a3a46'); rect(g, sx + s * 12 - 1, CATCH_Y + 6, 3, 3, '#efc29a'); }
        g.drawImage(box(), sx - 17, CATCH_Y - 5);
        parts.draw(g); pops.draw(g);
        drawPaper(g);
        if (wordFlash > 0 && (wordFlash * 8 | 0) % 2 && !done) banner(g, WORDS[Math.max(0, wordsDone - 1)].replace('.', ''), 92, P.cream, P.navy);
        topBar(g, 'TRACK 10  LETTERBOMB', score);
      },
      // Bot: score every spot the box could head for by what would land in it on the way
      // (burning tiles are a disaster, wrong letters a nuisance, the next letter the prize).
      auto() {
        if (done) return [];
        const nd = need(), sp = MAXV * 0.9;
        // The next letter worth chasing: the soonest one the box can still get under.
        let tgt = null;
        for (const o of tiles) {
          if (o.burn || o.ch !== nd) continue;
          const tt = ttc(o); if (tt < 0) continue;
          if (Math.abs(swayX(o, tt) - bx) / sp > tt - 0.06) continue;
          if (!tgt || tt < tgt.tt) tgt = { o, tt };
        }
        // Only what lands before (or just after) the catch matters; after that we can move again.
        const horizon = tgt ? tgt.tt + 0.2 : 0.7;
        let bestC = bx, bestCost = Infinity;
        for (let c = 18; c <= W - 18; c += 3) {
          let cost = Math.abs(c - bx) * 0.01 + Math.abs(c - W / 2) * 0.004;
          const dir = Math.sign(c - bx), dist = Math.abs(c - bx);
          for (const o of tiles) {
            const tt = ttc(o); if (tt < 0 || tt > horizon) continue;
            const pos = bx + dir * Math.min(dist, sp * Math.max(0, tt - 0.06));
            const gap = Math.abs(swayX(o, tt) - pos);
            if (o.burn) { if (gap <= HALF + 13) cost += 1000; }
            else if (tgt && o === tgt.o) { if (gap <= HALF + 2) cost -= 300; }
            else if (o.ch === nd) { if (gap <= HALF + 2) cost -= 50; }
            else if (gap <= HALF + 8) cost += 60;
          }
          if (tgt) cost += Math.abs(c - swayX(tgt.o, tgt.tt)) * 0.3;
          if (cost < bestCost) { bestCost = cost; bestC = c; }
        }
        const d = bestC - (bx + bvx * 0.1);
        if (Math.abs(d) < 3) return [];
        return [d > 0 ? 'right' : 'left'];
      },
    };

    // ------------------------------------------------------------- painting
    function drawRoom(g, t) {
      // The city room the morning after: brick, a window of grey light, the cold mattress.
      rect(g, 0, 13, W, FLOOR - 13, '#1e1616');
      for (let y = 13; y < FLOOR; y += 6) for (let x = ((y - 13) / 6 % 2) * 7; x < W; x += 14) rect(g, x, y, 13, 5, '#2a1c1c');
      rect(g, 168, 64, 64, 60, P.ink);
      rect(g, 170, 66, 60, 56, P.s1); rect(g, 170, 96, 60, 26, P.s0);
      for (let i = 0; i < 5; i++) rect(g, 172 + i * 12, 100 - (i % 3) * 6, 9, 22 + (i % 3) * 6, '#262632');
      rect(g, 199, 66, 2, 56, P.ink); rect(g, 170, 93, 60, 2, P.ink);
      g.globalAlpha = 0.08; poly(g, [[170, 122], [230, 122], [150, FLOOR], [60, FLOOR]], P.s4); g.globalAlpha = 1;
      rect(g, 0, FLOOR, W, H - FLOOR, '#140e0e');
      for (let x = 0; x < W; x += 24) rect(g, x, FLOOR, 1, H - FLOOR, '#221616');
      rect(g, 0, FLOOR, W, 1, '#3a2626');
      // The mattress, her side empty.
      rect(g, 12, FLOOR - 10, 70, 10, P.s1); rect(g, 12, FLOOR - 10, 70, 2, P.s3); rect(g, 16, FLOOR - 14, 22, 6, P.s4); rect(g, 42, FLOOR - 12, 38, 4, P.blood);
    }
    function drawPaper(g) {
      // The letter as it comes back together.
      rect(g, 0, 13, W, 34, P.ink);
      rect(g, 4, 15, W - 8, 30, P.cream); rect(g, 4, 15, W - 8, 1, P.white); rect(g, 4, 44, W - 8, 1, P.tan);
      for (let y = 24; y < 44; y += 10) rect(g, 6, y, W - 12, 1, mix(P.cream, P.cyan, 0.3));
      rect(g, 22, 15, 1, 30, mix(P.cream, P.red, 0.4));
      // What's done so far, small.
      let sofar = WORDS.slice(0, wordsDone).join(' ');
      while (measure(sofar) > 150) sofar = sofar.slice(sofar.indexOf(' ') + 1);
      text(g, sofar, 26, 17, P.navy);
      // The current word, big, blanks for what's missing.
      const w = WORDS[Math.min(wordsDone, WORDS.length - 1)], cur = letters[li];
      const filled = done ? w.length : cur ? cur.i : w.length;
      let x = 26;
      for (let i = 0; i < w.length; i++) {
        const ch = w[i];
        if (i < filled || ch === '.') text(g, ch, x, 27, P.navy, { scale: 2 });
        else { rect(g, x, 40, 10, 2, i === filled && (t * 4 | 0) % 2 ? P.red : P.s2); if (i === filled) text(g, '?', x + 2, 29, P.s3); }
        x += 13;
      }
      text(g, 'WORD ' + Math.min(WORDS.length, wordsDone + 1) + '/' + WORDS.length, W - 10, 17, P.s2, { align: 'right' });
      // Strikes as little hearts that blacken.
      hearts(g, STRIKES - strikes, STRIKES, W - 40, 31);
      if (combo > 2) text(g, 'X' + combo, W - 46, 33, P.red, { align: 'right' });
    }
    return inst;
  },
};
