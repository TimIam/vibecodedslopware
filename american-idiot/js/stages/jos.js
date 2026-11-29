// Track 2, "Jesus of Suburbia": a five-movement microgame suite, one movement per part of the
// song, each on its own tune. A Tecmo cut card introduces each movement; pass three of five to
// leave town. The movements live in jos-a.js (soda, freeway, bedroom) and jos-b.js (mirror,
// sneaking out); each is make(ctx, rng, cap) -> { done, pass, score, update, draw, auto }.
import { W, H, P, rect, poly } from '../gfx.js';
import { text, measure, wrap } from '../font.js';
import { topBar } from '../hud.js';
import { soda, freeway, smash } from './jos-a.js';
import { mirror, sneak } from './jos-b.js';

const MOVES = [
  { n: 'I', name: 'JESUS OF SUBURBIA', short: 'SODA', song: 'jos1', cap: 24, make: soda, how: ['THE MINI-MART AT 3 A.M.', 'HOLD Ⓐ TO POUR. STOP AT THE LINE.'] },
  { n: 'II', name: 'CITY OF THE DAMNED', short: 'FREEWAY', song: 'jos2', cap: 24, make: freeway, how: ['CROSS THE FREEWAY TWICE', '◀▲▼▶: ONE HOP PER PRESS'] },
  { n: 'III', name: "I DON'T CARE", short: 'SMASH', song: 'jos3', cap: 20, make: smash, how: ['TRASH THE BEDROOM: 14 THINGS', '◀▲▼▶ AIM · Ⓐ SMASH · NOT THE CAT'] },
  { n: 'IV', name: 'DEARLY BELOVED', short: 'MIRROR', song: 'jos4', cap: 24, make: mirror, how: ['A NEW FACE IN THE MIRROR', 'SPIKE IT, LINE IT, PIN IT: TIMING'] },
  { n: 'V', name: 'TALES OF ANOTHER BROKEN HOME', short: 'SNEAK', song: 'jos5', cap: 29, make: sneak, how: ['SNEAK OUT THE FRONT DOOR', 'HOLD ▶ · FREEZE WHEN THEY LOOK'] },
];
const CARD = 1.8, VERDICT = 1.3;
const LEFT = 'TRACK 02  JESUS OF SUBURBIA';

export default {
  id: 'jos', track: 2, song: 'jos1', name: 'Jesus of Suburbia', title: 'FIVE SMALL REBELLIONS',
  blurb: 'Five movements, five little rebellions: pour the soda, cross the freeway, trash the room, punk up the mirror, sneak out. Pass three.',
  how: ['5 MICROGAMES', 'PASS 3 OF 5', 'READ EACH CARD', 'Ⓐ AND ◀▲▼▶'],
  par: [0, 4000, 6500, 8500],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng;
    let mi = 0, phase = 'cut', pt = 0, mv = null, score = 0, T = 0;
    const res = [];
    const start = () => {
      phase = 'cut'; pt = 0;
      const M = MOVES[mi];
      ctx.music(M.song, { loop: false });
      mv = M.make(ctx, R, M.cap);
      ctx.sfx('whoosh');
    };
    const passes = () => res.filter(r => r.pass).length, fails = () => res.filter(r => !r.pass).length;
    const end = () => {
      const win = passes() >= 3;
      const lines = MOVES.map((M, i) => `${M.n}. ${M.short}  ${res[i] ? (res[i].pass ? 'PASS' : 'FAIL') : '-'}`);
      lines.push(`${passes()} OF 5 PASSED`);
      inst.result = { win, score, lines };
    };
    start();
    const inst = {
      result: null,
      get movement() { return mi; },
      get mv() { return mv; },
      update(dt) {
        pt += dt; T += dt;
        if (inst.result) return;
        if (phase === 'cut') { if (pt >= CARD) { phase = 'play'; pt = 0; } return; }
        if (phase === 'play') {
          mv.update(dt);
          if (!mv.done && pt > MOVES[mi].cap + 3) { mv.done = true; mv.pass = false; }
          if (mv.done) {
            res.push({ pass: mv.pass, score: mv.score }); score += mv.score;
            phase = 'verdict'; pt = 0;
            if (mv.pass) { ctx.sfx('coin'); ctx.sfx('chord', 1); } else { ctx.sfx('miss'); ctx.sfx('hurt'); }
          }
          return;
        }
        if (phase === 'verdict') {
          mv.update(dt);
          if (pt >= VERDICT) {
            mi++;
            // Three passes clear it; three fails mean it can't be cleared any more.
            if (mi >= MOVES.length || fails() >= 3) end();
            else start();
          }
        }
      },
      draw(g) {
        if (phase === 'cut') drawCut(g, mi, pt, res);
        else {
          mv.draw(g);
          if (phase === 'verdict') {
            const k = Math.min(1, pt * 5), ok = res[mi] && res[mi].pass;
            rect(g, 0, 92, W * k, 34, ok ? P.navy : P.blood);
            rect(g, 0, 92, W * k, 1, P.amber); rect(g, 0, 125, W * k, 1, P.amber);
            if (k >= 1) {
              text(g, ok ? 'PASS!' : 'FAIL', W / 2, 97, ok ? P.amber : P.cream, { align: 'center', scale: 2, shadow: P.ink });
              text(g, (ok ? '+' : '') + (res[mi] ? res[mi].score : 0), W / 2, 114, P.s3, { align: 'center' });
            }
          }
        }
        topBar(g, LEFT, score + (phase === 'play' ? mv.score : 0));
        pips(g, mi, res, T, 4 + measure(LEFT) + 10);
      },
      auto() { return phase === 'play' && mv.auto ? mv.auto() : []; },
    };
    return inst;
  },
};

// Five movement pips: lime passed, red failed, blinking current.
function pips(g, mi, res, t, x0) {
  for (let i = 0; i < 5; i++) {
    const x = x0 + i * 9, r = res[i];
    const col = r ? (r.pass ? P.lime : P.red) : i === mi ? ((t * 3 | 0) % 2 ? P.amber : P.s1) : P.s0;
    rect(g, x, 3, 7, 7, P.s1); rect(g, x + 1, 4, 5, 5, col);
  }
}

// The Tecmo cut card between movements.
function drawCut(g, mi, t, res) {
  const M = MOVES[mi];
  rect(g, 0, 0, W, H, P.ink);
  g.globalAlpha = 0.3;
  for (let y = 16; y < H; y += 2) { const off = (y * 3 + t * 90) % 64; for (let x = -64; x < W; x += 64) rect(g, x + off, y, 30, 1, P.deep); }
  g.globalAlpha = 1;
  text(g, 'MOVEMENT ' + (mi + 1) + ' OF 5', W / 2, 24, P.s2, { align: 'center' });
  // The numeral drops in.
  const kn = Math.min(1, t * 4), ny = -30 + 70 * (1 - (1 - kn) ** 3);
  text(g, M.n, W / 2, ny, P.amber, { align: 'center', scale: 4, shadow: P.blood });
  // A slanted red band carrying the name.
  const lines = wrap(M.name, 228, 2), bh = 12 + lines.length * 16, by = 80;
  const kb = Math.min(1, Math.max(0, t - 0.1) * 5), bw = W * kb;
  poly(g, [[0, by + 4], [bw, by], [bw, by + bh], [0, by + bh + 4]], P.blood);
  rect(g, 0, by + 2, bw, 1, P.red);
  if (kb >= 1) lines.forEach((l, i) => text(g, l, W / 2, by + 7 + i * 16, P.white, { align: 'center', scale: 2, shadow: P.ink }));
  // How to play.
  if (t > 0.35) {
    const y = by + bh + 22;
    rect(g, 18, y - 6, 220, 32, P.deep); rect(g, 18, y - 6, 220, 1, P.s2); rect(g, 18, y + 25, 220, 1, P.ink);
    text(g, M.how[0], W / 2, y, P.cream, { align: 'center' });
    text(g, M.how[1], W / 2, y + 12, P.amber, { align: 'center' });
  }
  // Results so far.
  for (let i = 0; i < 5; i++) {
    const x = W / 2 - 46 + i * 20, r = res[i];
    rect(g, x, 196, 14, 14, P.s1);
    rect(g, x + 1, 197, 12, 12, r ? (r.pass ? P.forest : P.blood) : i === mi ? P.navy : P.deep);
    text(g, MOVES[i].n, x + 7, 200, r ? (r.pass ? P.lime : P.pink) : i === mi ? P.amber : P.s2, { align: 'center' });
  }
  text(g, 'PASS 3 OF 5 TO LEAVE TOWN', W / 2, 214, P.s2, { align: 'center' });
}
