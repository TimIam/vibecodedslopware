// Track 9, "Method Man": SPELL THE METHOD. Carved wooden letter tiles drop from the studio
// ceiling on the beat. Run under them with a straw hat held up and catch the NEXT letter of the
// word in the box, in order. Catch a wrong one and the word breaks: you lose a heart and start
// it over. Letters you don't need can simply fall. Two words per chamber, against the clock.
//   Chamber 1: slow drops, the letter you need is rimmed in gold.
//   Chamber 2: faster, more decoys, no hints.
//   Chamber 3: fastest; tiles zig-zag and the decoys look like the letter you want.
import { W, H, P, rect, px, line, poly, ellipse, mix, bake, flat } from '../gfx.js';
import { text, measure } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, banner } from '../hud.js';

const ROUNDS = [
  { words: ['METHOD', 'TICAL'], every: 2, extra: 0, fall: [44, 56], need: 0.55, zig: 0, look: 0, hint: true, time: 80, speed: 140 },
  { words: ['METHOD MAN', 'SHAOLIN'], every: 1, extra: 0, fall: [56, 70], need: 0.34, zig: 0.15, look: 0.3, hint: false, time: 80, speed: 150 },
  { words: ['WU-TANG CLAN', '36 CHAMBERS'], every: 1, extra: 0.35, fall: [68, 86], need: 0.3, zig: 0.55, look: 0.7, hint: false, time: 90, speed: 165 },
];
// Letters that are easy to mistake for each other at a glance.
const LOOK = { O: 'QDCG0', Q: 'OG', D: 'OB0', C: 'GO', G: 'CO6', M: 'NW', N: 'MH', W: 'MV', E: 'FB', F: 'EP', I: 'LT1', L: 'IT', T: 'IY', U: 'VO', V: 'UY', A: 'H4', H: 'NA', S: '58', B: '8E', '3': '8B', '6': 'G8', K: 'X', R: 'PB', P: 'RF', Y: 'VT' };
const ABC = 'ABCDEFGHIJKLMNOPRSTUVWY';
const FLOOR = 204, TILE = 13, HAT_W = 30;
const HATY = FLOOR - 44;            // the rim of the hat, where tiles are caught
const ME = FIGHTERS.disciple, K = 0.8;

function studio() {
  return bake('method:studio', W, H, g => {
    // Brick, foam panels, a strip of light.
    rect(g, 0, 0, W, H, '#140e0a');
    for (let y = 13; y < FLOOR; y += 6) for (let x = (y / 6 % 2) * 12; x < W; x += 24) { rect(g, x, y, 23, 5, '#1d130d'); rect(g, x, y, 23, 1, '#26190f'); }
    for (const x0 of [8, 196]) for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) {
      const x = x0 + i * 17, y = 60 + j * 17;
      rect(g, x, y, 16, 16, '#221a26');
      for (let k = 0; k < 4; k++) for (let m = 0; m < 4; m++) rect(g, x + 1 + k * 4, y + 1 + m * 4, 3, 3, (k + m + i + j) % 2 ? '#2e2434' : '#191320');
    }
    // A kung fu poster and a shelf of records.
    rect(g, 70, 60, 32, 46, P.blood); rect(g, 72, 62, 28, 42, P.red); rect(g, 74, 64, 24, 26, P.amber);
    g.drawImage(flat(fighter(FIGHTERS.monk, 'flykick', 0.45), P.ink), 76, 64);
    rect(g, 75, 94, 22, 2, P.cream); rect(g, 78, 98, 16, 2, P.cream);
    rect(g, 150, 70, 40, 3, P.brown2);
    for (let i = 0; i < 9; i++) rect(g, 151 + i * 4, 56 + (i % 3), 3, 14 - (i % 3), [P.cream, P.red, P.s3, P.amber, P.ink, P.cyan][i % 6]);
    // Floor.
    rect(g, 0, FLOOR, W, H - FLOOR, '#2a1a10'); rect(g, 0, FLOOR, W, 1, P.brown3);
    for (let x = 0; x < W; x += 20) rect(g, x, FLOOR + 1, 1, H - FLOOR, '#1f130b');
    // Crates of records at the edges.
    for (const x of [2, 220]) { rect(g, x, FLOOR - 16, 34, 16, P.brown2); rect(g, x, FLOOR - 16, 34, 1, P.tan); for (let k = 0; k < 8; k++) rect(g, x + 2 + k * 4, FLOOR - 22 + (k % 2), 3, 7, [P.red, P.cream, P.amber, P.s3][k % 4]); }
  });
}

// A carved wooden tile, cached per letter and style.
function tileSprite(ch, style) {
  return bake('method:tile:' + ch + style, TILE + 2, TILE + 2, g => {
    const rim = style === 'need' ? P.amber : style === 'bad' ? P.red : P.ink;
    rect(g, 0, 0, TILE + 2, TILE + 2, rim);
    rect(g, 1, 1, TILE, TILE, P.brown3); rect(g, 1, 1, TILE, 1, P.tan); rect(g, 1, 1, 1, TILE, P.tan);
    rect(g, 1, TILE, TILE, 1, P.brown1); rect(g, TILE, 1, 1, TILE, P.brown1);
    for (let y = 3; y < TILE; y += 3) rect(g, 2, y, TILE - 2, 1, mix(P.brown3, P.brown2, 0.4));
    const w = measure(ch);
    text(g, ch, 1 + Math.round((TILE - w) / 2) + 1, 4, P.tan);
    text(g, ch, 1 + Math.round((TILE - w) / 2), 3, P.ink);
  });
}
function hatSprite() {
  return bake('method:hat', HAT_W + 2, 10, g => {
    // A conical straw hat held upside down, like a bowl.
    poly(g, [[1, 1], [HAT_W + 1, 1], [HAT_W / 2 + 4, 9], [HAT_W / 2 - 2, 9]], P.gold1);
    poly(g, [[2, 1], [HAT_W, 1], [HAT_W / 2 + 3, 8], [HAT_W / 2 - 1, 8]], P.tan);
    for (let i = 3; i < HAT_W; i += 4) line(g, i, 2, HAT_W / 2 + 1, 8, P.gold1);
    rect(g, 0, 0, HAT_W + 2, 2, P.gold2); rect(g, 0, 0, HAT_W + 2, 1, P.gold3);
  });
}

export default {
  id: 'method', track: 9, song: 'method', name: 'Method Man', title: 'SPELL THE METHOD', master: 'METHOD MAN',
  chambers: ['First Letters', 'Full Name', 'Tongue Twister'],
  blurb: 'Wooden letters rain down on the beat. Catch the next letter of the word in your hat, in order. A wrong letter breaks the word and costs a heart. Two words, one clock.',
  how: ['◀ ▶ RUN', 'CATCH THE NEXT ONE', 'LET WRONG ONES GO', 'WRONG CATCH: -1 ♥'],
  par: [7000, 10000, 12500, 15000],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = ROUNDS[ctx.round], pops = Pops(), parts = Particles();
    let wi = 0, word = cfg.words[0], pos = 0;          // which word, and how far into it
    const letters = [];                                 // falling tiles
    let x = W / 2, face = 1, hp = 3, score = 0, combo = 0, best = 0, caught = 0, breaks = 0, t = 0;
    let timeLeft = cfg.time, hurt = 0, joy = 0, wordFlash = 0, lastNeed = 0;
    let nextBeat = ctx.nextBar(2), spawns = 0;
    const skip = () => { while (pos < word.length && (word[pos] === ' ' || word[pos] === '-')) pos++; };
    skip();
    const need = () => word[pos];

    function spawn() {
      spawns++;
      const ch = need();
      const onScreen = letters.some(l => l.ch === ch && !l.dead);
      let c;
      if (R() < cfg.need || (!onScreen && spawns - lastNeed >= 4)) { c = ch; lastNeed = spawns; }
      else {
        const alike = LOOK[ch];
        do c = alike && R() < cfg.look ? alike[(R() * alike.length) | 0] : ABC[(R() * ABC.length) | 0]; while (c === ch);
      }
      const [f0, f1] = cfg.fall;
      const zig = R() < cfg.zig;
      letters.push({ ch: c, x0: 22 + R() * (W - 44), x: 0, y: 30, vy: f0 + R() * (f1 - f0), zig: zig ? 14 + R() * 16 : 0, w: 1.6 + R() * 1.6, ph: R() * 6.28, t: 0, dead: false });
    }
    const lx = l => Math.max(10, Math.min(W - 10, l.x0 + Math.sin(l.t * l.w + l.ph) * l.zig));

    function breakWord() {
      hp--; breaks++; combo = 0; hurt = 0.45;
      const had = pos; pos = 0; skip();
      ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.2);
      pops.add(had > 0 ? 'WORD BROKE' : 'WRONG', x, HATY - 24, P.red);
    }

    const inst = {
      result: null,
      letters, get need() { return need(); }, get word() { return word; }, get pos() { return pos; }, get hp() { return hp; }, get x() { return x; },
      update(dt) {
        t += dt;
        const b = ctx.beat();
        hurt = Math.max(0, hurt - dt); joy = Math.max(0, joy - dt); wordFlash = Math.max(0, wordFlash - dt);
        if (!inst.result) timeLeft = Math.max(0, timeLeft - dt);
        // Tiles drop on the beat.
        while (!inst.result && b >= nextBeat) {
          spawn();
          const onGrid = Math.abs(nextBeat - Math.round(nextBeat)) < 1e-6;
          if (cfg.extra && onGrid && R() < cfg.extra) nextBeat += 0.5;
          else nextBeat = Math.floor(nextBeat + 1e-6) + cfg.every;
        }
        // Run.
        if (!inst.result) {
          const [ax] = ctx.I.axis();
          if (ax) { x += ax * cfg.speed * dt; face = ax; }
          x = Math.max(16, Math.min(W - 16, x));
        }
        for (const l of letters) {
          if (l.dead) continue;
          const prevY = l.y;
          l.t += dt; l.y += l.vy * dt; l.x = lx(l);
          // Crossing the hat rim?
          if (!inst.result && prevY + TILE < HATY + 2 && l.y + TILE >= HATY + 2 && Math.abs(l.x - x) <= HAT_W / 2 + 3) {
            l.dead = true;
            if (l.ch === need()) {
              pos++; skip(); caught++; combo++; best = Math.max(best, combo);
              const pts = 100 + Math.min(combo, 20) * 10;
              score += pts; joy = 0.2;
              ctx.sfx('coin');
              parts.burst(x, HATY, 8, [P.amber, P.cream], 50, 0.4, 80);
              pops.add('+' + pts, x, HATY - 20, P.amber);
              if (pos >= word.length) {
                score += 500; wordFlash = 1.2; ctx.sfx('chime'); ctx.flash(0.3);
                pops.add(word + '!', W / 2, 70, P.amber, 1.4);
                wi++;
                if (wi < cfg.words.length) { word = cfg.words[wi]; pos = 0; skip(); for (const o of letters) if (!o.dead) { o.dead = true; parts.burst(o.x, o.y + 6, 4, [P.tan, P.brown2], 40, 0.4, 120); } }
              }
            } else breakWord();
            continue;
          }
          if (l.y + TILE >= FLOOR) { l.dead = true; ctx.sfx('step', 0.3); parts.burst(l.x, FLOOR - 2, 6, [P.tan, P.brown3, P.brown1], 50, 0.5, 200); }
        }
        for (let i = letters.length - 1; i >= 0; i--) if (letters[i].dead) letters.splice(i, 1);
        pops.update(dt); parts.update(dt);
        if (!inst.result) {
          if (wi >= cfg.words.length) {
            const tb = Math.round(timeLeft) * 20, hb = hp * 300;
            score += tb + hb;
            inst.result = { win: true, score, lines: [cfg.words.join(' · '), `LETTERS ${caught}  BROKEN ${breaks}`, `BEST COMBO ${best}`, `TIME ${tb}  HEARTS ${hb}`] };
          } else if (hp <= 0) inst.result = { win: false, score, lines: ['TOO MANY WRONG LETTERS', `WORD ${wi + 1}: ${word}`, `LETTERS ${caught}`] };
          else if (timeLeft <= 0) inst.result = { win: false, score, lines: ['OUT OF TIME', `WORD ${wi + 1}: ${word}`, `LETTERS ${caught}`] };
        }
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); joy = inst.result && inst.result.win ? 0.2 : 0; },
      draw(g) {
        const b = ctx.beat();
        g.drawImage(studio(), 0, 0);
        // A bulb swinging on the beat.
        const sw = Math.sin(b * Math.PI) * 6;
        line(g, 128, 36, 128 + sw, 52, P.s1); ellipse(g, 128 + sw, 55, 3, 4, P.cream);
        g.globalAlpha = 0.08 + ((b % 1) < 0.12 ? 0.06 : 0); poly(g, [[128 + sw, 55], [60 + sw * 3, FLOOR], [196 + sw * 3, FLOOR]], P.cream); g.globalAlpha = 1;
        // Tiles.
        const ch = need();
        for (const l of letters) {
          const style = cfg.hint && l.ch === ch ? 'need' : '';
          g.globalAlpha = 0.3; ellipse(g, l.x, FLOOR + 1, 5, 1.5, P.ink); g.globalAlpha = 1;
          g.drawImage(tileSprite(l.ch, style), Math.round(l.x - (TILE + 2) / 2), Math.round(l.y));
        }
        // You and the hat.
        const sz = fighterSize(K);
        const pose = hurt > 0 ? 'hit' : 'blockHigh';
        const spr = fighter(ME, pose, K);
        const bob = joy > 0 ? -2 : (ctx.I.axis()[0] ? Math.round(Math.abs(Math.sin(t * 14))) : 0);
        g.globalAlpha = 0.4; ellipse(g, x, FLOOR + 1, 10, 2, P.ink); g.globalAlpha = 1;
        const fx = Math.round(x), fy = FLOOR - sz.feet + bob;
        if (face < 0) { g.save(); g.translate(fx, 0); g.scale(-1, 1); g.drawImage(spr, -Math.round(sz.w / 2), fy); g.restore(); }
        else g.drawImage(spr, fx - Math.round(sz.w / 2), fy);
        if (hurt <= 0) g.drawImage(hatSprite(), Math.round(x - HAT_W / 2 - 1), HATY + bob - (joy > 0 ? 2 : 0));
        parts.draw(g); pops.draw(g);
        // The word box.
        const n = word.length, sw2 = 12, bw = n * sw2 + 10, bx = Math.round(W / 2 - bw / 2);
        rect(g, bx - 1, 15, bw + 2, 21, P.ink); rect(g, bx, 16, bw, 19, wordFlash > 0 && (t * 10 | 0) % 2 ? P.navy : P.deep);
        rect(g, bx, 16, bw, 1, P.gold1);
        for (let i = 0; i < n; i++) {
          const c = word[i], cx = bx + 5 + i * sw2;
          if (c === ' ') continue;
          const done = i < pos, cur = i === pos;
          if (c !== '-') rect(g, cx, 31, 10, 1, done ? P.gold2 : cur ? ((t * 4 | 0) % 2 ? P.white : P.s2) : P.s1);
          text(g, c, cx + 5, 21, done ? P.amber : cur ? P.white : P.s2, { align: 'center', shadow: done ? P.blood : null });
        }
        text(g, `WORD ${Math.min(wi + 1, cfg.words.length)}/${cfg.words.length}`, 250, 37, P.s2, { align: 'right' });
        hearts(g, hp, 3, 6, 17);
        const sec = Math.ceil(timeLeft);
        text(g, 'TIME', 250, 17, P.s3, { align: 'right' });
        text(g, String(sec), 250, 26, sec <= 10 && (t * 4 | 0) % 2 ? P.red : P.cream, { align: 'right' });
        if (combo > 2) text(g, 'COMBO ' + combo, 6, 28, P.amber);
        ctx.bar(g, score);
        if (wordFlash > 0.6 && wi < cfg.words.length && (t * 6 | 0) % 2) banner(g, 'NEXT WORD', 96, P.amber, P.blood);
      },
      // Bot: pick the spot that gets under the next letter it needs without catching anything else.
      auto() {
        if (inst.result) return [];
        const ch = need(), sp = cfg.speed;
        const futureX = (l, dt) => Math.max(10, Math.min(W - 10, l.x0 + Math.sin((l.t + dt) * l.w + l.ph) * l.zig));
        const tCross = l => (HATY + 2 - (l.y + TILE)) / l.vy;
        let goal = null;
        for (const l of letters) if (!l.dead && l.ch === ch && tCross(l) > 0 && (!goal || tCross(l) < tCross(goal))) goal = l;
        const wrong = letters.filter(l => !l.dead && l.ch !== ch && tCross(l) > 0 && tCross(l) < 1.2);
        let bestX = x, bestCost = 1e9;
        for (let cx = 16; cx <= W - 16; cx += 3) {
          // Walk straight toward cx at full speed; would anything wrong land in the hat on the way?
          let cost = 0;
          for (const l of wrong) {
            const tc = tCross(l), px2 = x + Math.sign(cx - x) * Math.min(Math.abs(cx - x), sp * tc);
            const d = Math.abs(futureX(l, tc) - px2);
            if (d <= HAT_W / 2 + 9) cost += 1000 + (HAT_W / 2 + 9 - d) * 60;
          }
          if (goal) {
            const tc = tCross(goal), gx = futureX(goal, tc);
            const reach = Math.abs(cx - x) <= sp * tc + 2;
            cost += Math.abs(cx - gx) * 2 + (reach ? 0 : 300);
          } else cost += Math.abs(cx - W / 2) * 0.1 + Math.abs(cx - x) * 0.05;
          if (cost < bestCost) { bestCost = cost; bestX = cx; }
        }
        if (Math.abs(bestX - x) < 2) return [];
        return [bestX < x ? 'left' : 'right'];
      },
    };
    return inst;
  },
};
