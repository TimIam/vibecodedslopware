// Track 6, "Da Mystery of Chessboxin'": CHESSBOXING. Each chamber alternates the board and the
// ring. On the board: a mate-in-one under a ticking clock (cursor with the d-pad, Ⓐ picks a
// piece then a square, Ⓑ cancels); any move that mates clears it, a move that doesn't costs a
// heart, and a fallen flag loses the chamber. In the ring: a round seen from behind the
// disciple against a boxer who winds up every punch. Slip it (◀ ▶), block (▼, not uppercuts),
// then make him pay while he's open (Ⓐ jab, Ⓑ hook). KO him, or beat him on points at the bell.
//   Chamber 16: an easy mate, an easy round.  Chamber 17: knights and queen sacs, a faster boxer.
//   Chamber 18: board, ring, board, with the hardest mates and a boxer who feints.
import { W, H, P, RAMP, rect, line, poly, ellipse, ring, sky, stars, bake, spr, ball, flat, outline } from '../gfx.js';
import { text, wrap } from '../font.js';
import { blob, bust, fighter, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, banner } from '../hud.js';
import { parseFEN, legalMoves, applyMove, status, kingSq, colorOf, kindOf } from '../chess.js';

// ----------------------------------------------------------------- puzzles
// Every position is White to move and mate in one; each was checked with the engine to have
// exactly one mating move.
const PUZZLES = [
  [ // Opening: back-rank mates.
    { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w', name: 'BACK RANK MATE' },
    { fen: '1k6/ppp5/8/8/8/8/5PPP/3R2K1 w', name: 'BACK RANK MATE' },
    { fen: '6k1/5ppp/8/8/8/8/1Q3PPP/6K1 w', name: 'BACK RANK MATE' },
    { fen: 'k7/pp6/8/8/8/8/6PP/2R3K1 w', name: 'BACK RANK MATE' },
  ],
  [ // Middle game: knights, the scholar, a queen thrown in.
    { fen: '6rk/1p4pp/p7/6N1/8/1P6/P5PP/6K1 w', name: 'SMOTHERED MATE' },
    { fen: '7k/R7/5N2/3p4/8/1P6/6PP/6K1 w', name: 'ARABIAN MATE' },
    { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w', name: "SCHOLAR'S MATE" },
    { fen: 'r1b2rk1/pppp1ppp/2n5/6NQ/8/3B4/PPPP1PPP/R1B1K2R w', name: 'QUEEN SACRIFICE' },
  ],
  [ // Endgame: the patterns with names.
    { fen: '2kr3r/p2n1ppp/2p5/8/5B2/4P3/PP3PPP/4KB1R w', name: "BODEN'S MATE" },
    { fen: '3rkr2/pp4pp/8/8/8/1Q6/PP3PPP/6K1 w', name: 'EPAULETTE MATE' },
    { fen: '6r1/4N1pk/8/1R6/8/2b5/5PPP/6K1 w', name: "ANASTASIA'S MATE" },
    { fen: '6k1/1r3p2/p5pP/8/3Q4/2P5/P4PP1/6K1 w', name: 'PAWN-GUARDED QUEEN' },
  ],
];
const CLOCK = [40, 34, 30];          // seconds per board
const NAMES = { K: 'KING', Q: 'QUEEN', R: 'ROOK', B: 'BISHOP', N: 'KNIGHT', P: 'PAWN' };

// ----------------------------------------------------------------- the ring
const RING = [
  { name: 'KID TORNADO', hp: 60, wind: 0.75, gap: [1.4, 2.2], moves: ['jab', 'jab', 'hookL', 'hookR'], feint: 0, time: 30, dmg: 1, open: 1.0 },
  { name: 'BIG MOUTH MORRIS', hp: 80, wind: 0.55, gap: [1.0, 1.7], moves: ['jab', 'hookL', 'hookR', 'upper'], feint: 0, time: 35, dmg: 1.15, open: 0.85 },
  { name: 'THE ACCOUNTANT', hp: 100, wind: 0.42, gap: [0.75, 1.35], moves: ['jab', 'hookL', 'hookR', 'upper', 'upper'], feint: 0.22, time: 35, dmg: 1.3, open: 0.75 },
];
const OPP_LOOK = [
  { skin: 'M', hair: 'beanie', hairRamp: RAMP.red, eyes: 'normal', brow: 'angry', mouth: 'grin', outfit: 'jacket', cloth: RAMP.red, rim: P.red },
  { skin: 'D', hair: 'beanie', hairRamp: RAMP.denim, eyes: 'wide', brow: 'up', mouth: 'grin', outfit: 'hoodie', cloth: RAMP.denim, rim: P.cyan },
  { skin: 'L', hair: 'slick', hairRamp: [P.ink, P.s0, P.s1, P.s2, P.s3], eyes: 'glasses', brow: 'angry', mouth: 'smirk', outfit: 'suit', cloth: [P.ink, '#1a1430', '#2a2050', '#3c3070', '#5a4a90'], tie: P.amber, rim: P.magenta },
];
const OPP_TRUNKS = [P.red, '#2a4a78', P.s1];
const mixc = c => c === P.s1 ? P.s2 : P.pink;
const HURT = { jab: 14, hookL: 18, hookR: 18, upper: 26 };
const LABEL = { jab: 'JAB', hookL: 'HOOK', hookR: 'HOOK', upper: 'UPPERCUT' };

// ----------------------------------------------------------------- art
const PIECE_ART = {
  K: `
.....WW.....
....WWWW....
.....WW.....
...wwWWwws..
..wWWwwwwss.
..wWwwwwwss.
...wwwwwss..
....wwwws...
....wwwws...
...wwwwwss..
..wwwwwwwss.
..wwwwwwwss.`,
  Q: `
.....W......
..W..W..W...
..w.wWw.w...
..wwwWwwws..
...wWwwws...
...wWwwws...
....wwws....
....wwws....
...wwwwss...
..wwwwwwss..
.wwwwwwwwss.
.wwwwwwwwss.`,
  R: `
..ww.ww.ws..
..wwwwwwws..
...wWwwws...
...wWwwws...
...wWwwws...
...wWwwws...
...wWwwws...
..wwwwwwss..
.wwwwwwwwss.
.wwwwwwwwss.`,
  B: `
.....W......
....wWw.....
...wWww.s...
...wWwws....
...wWwwws...
....wwws....
.....ws.....
...wwwwss...
..wwwwwwwss.
..wwwwwwwss.`,
  N: `
....ww......
...wWWws....
..wWkwwws...
..wwwwwwss..
.wwwwwwwss..
.ww..wwwss..
....wwwss...
...wwwwss...
...wwwwss...
..wwwwwwwss.
..wwwwwwwss.`,
  P: `
....ww....
...wWws...
...wwws...
....ws....
...wwwws..
...wWwws..
..wwwwwss.
..wwwwwwss`,
};
const PIECES = {};
for (const k in PIECE_ART) {
  PIECES[k] = spr(PIECE_ART[k], { w: P.cream, W: P.white, s: P.s3, k: P.ink }, { outline: true });
  PIECES[k.toLowerCase()] = spr(PIECE_ART[k], { w: '#2e2a26', W: P.s2, s: P.ink, k: P.red }, { outline: P.ink });
}
const BX = 14, BY = 24, SQ = 16;
const LIGHT = '#d9b27a', DARK = '#8a5634';

function parkBg() {
  return bake('chess:park', W, H, g => {
    sky(g, 0, H, [P.ink, P.deep, P.navy, P.indigo, P.deep]);
    stars(g, 0, { n: 30, seed: 66, y0: 14, y1: 90 });
    for (let i = 0; i < 7; i++) { const x = i * 42 + 6; blob(g, [{ x, y: 64, rx: 24, ry: 22, h: 14 }, { x: x + 10, y: 56, rx: 15, ry: 13, h: 10, z: 4 }], [P.ink, '#0e1a10', P.forest, '#2c6a34', P.green]); }
    rect(g, 0, 150, W, H - 150, '#24201c');
    for (let x = 0; x < W; x += 16) for (let y = 152; y < H; y += 8) rect(g, x + (y / 8 % 2) * 8, y, 15, 7, '#2c2722');
    // The lamp over the table.
    g.globalAlpha = 0.6; rect(g, 150, 15, 104, 133, P.ink); g.globalAlpha = 1;
    rect(g, 150, 15, 104, 1, P.gold1); rect(g, 150, 147, 104, 1, P.gold1);
    // Stone table under the board.
    rect(g, BX - 8, BY - 6, 8 * SQ + 16, 8 * SQ + 18, P.s1); rect(g, BX - 8, BY - 6, 8 * SQ + 16, 1, P.s2);
    rect(g, BX - 8, BY + 8 * SQ + 11, 8 * SQ + 16, 2, P.s0);
    rect(g, BX - 3, BY - 3, 8 * SQ + 6, 8 * SQ + 6, P.brown0); rect(g, BX - 2, BY - 2, 8 * SQ + 4, 8 * SQ + 4, P.brown2);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) rect(g, BX + f * SQ, BY + r * SQ, SQ, SQ, (r + f) % 2 ? DARK : LIGHT);
    for (let f = 0; f < 8; f++) text(g, 'abcdefgh'[f], BX + f * SQ + 6, BY + 8 * SQ + 3, P.s3);
    for (let r = 0; r < 8; r++) text(g, String(8 - r), BX - 7, BY + r * SQ + 5, P.s3);
  });
}

function ringBg() {
  return bake('chess:ring', W, H, g => {
    rect(g, 0, 0, W, H, P.ink);
    const cols = [P.cream, P.amber, P.cream, P.amber];
    for (let i = 0; i < 4; i++) { const x = 38 + i * 60; g.globalAlpha = 0.07; poly(g, [[x - 3, 13], [x + 3, 13], [x + 24, 132], [x - 24, 132]], cols[i]); g.globalAlpha = 1; }
    // Far crowd.
    for (let row = 0; row < 3; row++) for (let i = 0; i < 26; i++) { const x = i * 10 + (row % 2) * 5, y = 62 + row * 9; ellipse(g, x, y, 3, 3.5, row === 2 ? '#1a1612' : '#120f0c'); rect(g, x - 4, y + 3, 8, 6, row === 2 ? '#1a1612' : '#120f0c'); }
    // Canvas floor.
    poly(g, [[30, 132], [226, 132], [256, 224], [0, 224]], '#2a3a5a');
    for (let y = 140; y < H; y += 10) rect(g, 0, y, W, 1, '#24324e');
    rect(g, 30, 132, 196, 1, '#3a4e78');
    // Far ropes and posts.
    for (const [y, c] of [[96, P.red], [108, P.cream], [120, P.red]]) { rect(g, 22, y, 212, 2, c); rect(g, 22, y + 2, 212, 1, P.blood); }
    for (const x of [20, 234]) { rect(g, x - 3, 88, 6, 46, P.s3); rect(g, x - 3, 88, 6, 4, P.red); rect(g, x - 3, 88, 1, 46, P.s4); }
  });
}

// A boxing glove: a lit ball with a cuff, baked per radius and colour.
function glove(r, ramp) {
  r = Math.max(4, Math.round(r));
  return bake(`cb:glove:${r}:${ramp[2]}`, r * 2 + 6, r * 2 + 6, (g, c) => {
    ball(g, r + 3, r + 3, r, r * 0.92, ramp, { rim: P.white });
    rect(g, r + 3 - r * 0.6, r + 3 + r * 0.55, r * 1.2, Math.max(2, r * 0.3), P.cream);
    outline(c);
  });
}
const RED_GLOVE = ['#2a0608', P.blood, P.red, '#ff6a52', P.pink];
const GOLD_GLOVE = [P.gold0, P.gold1, P.gold2, P.gold3, P.cream];

// The disciple from behind: back of the head, black top, bare forearms, gold gloves.
function capsule(a, b, r0, r1) {
  const out = [], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.ceil(d / 1.5) + 1);
  for (let i = 0; i < n; i++) { const t = i / (n - 1), r = r0 + (r1 - r0) * t; out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, rx: r, ry: r, h: r }); }
  return out;
}
const ME_POSE = {
  guard: { gl: [44, 34, 11], gr: [96, 34, 11], el: [40, 62], er: [100, 62] },
  block: { gl: [62, 26, 11], gr: [78, 26, 11], el: [46, 54], er: [94, 54] },
  jab: { gl: [62, 6, 8], gr: [96, 36, 11], el: [52, 40], er: [100, 62] },
  hook: { gl: [44, 36, 11], gr: [78, 8, 9], el: [40, 62], er: [104, 34] },
  hit: { gl: [34, 44, 11], gr: [106, 44, 11], el: [36, 66], er: [104, 66], dy: 6 },
};
function meBack(pose) {
  return bake('cb:me:' + pose, 140, 96, (g, c) => {
    const p = ME_POSE[pose], dy = p.dy || 0, sk = RAMP.skinM;
    // Upper arms and forearms behind the shoulders' silhouette edge.
    blob(g, [...capsule([34, 66 + dy], p.el, 7, 6), ...capsule(p.el, [p.gl[0], p.gl[1] + 4], 6, 5)], sk, { bias: -0.1 });
    blob(g, [...capsule([106, 66 + dy], p.er, 7, 6), ...capsule(p.er, [p.gr[0], p.gr[1] + 4], 6, 5)], sk, { bias: -0.1 });
    // Back and shoulders.
    blob(g, [{ x: 70, y: 92 + dy, rx: 44, ry: 30, h: 24 }, { x: 70, y: 66 + dy, rx: 34, ry: 14, h: 12, z: 6 }], RAMP.black, { rim: P.amber, rimT: 0.7 });
    rect(g, 50, 78 + dy, 40, 2, P.amber);
    // Neck and the back of the head, with the headband knot.
    blob(g, [{ x: 70, y: 56 + dy, rx: 8, ry: 8, h: 6 }], sk, { bias: -0.2 });
    blob(g, [{ x: 70, y: 40 + dy, rx: 14, ry: 16, h: 14 }], [P.ink, '#141010', '#241a16', '#3a2a22', '#5a4030']);
    rect(g, 56, 34 + dy, 29, 3, P.amber); rect(g, 67, 33 + dy, 6, 5, P.gold2);
    line(g, 70, 38 + dy, 64, 52 + dy, P.amber); line(g, 72, 38 + dy, 78, 50 + dy, P.gold2);
    // Gloves last: they're nearest the opponent but drawn over the arms.
    ball(g, p.gl[0], p.gl[1] + dy, p.gl[2], p.gl[2] * 0.95, GOLD_GLOVE, { rim: P.white });
    ball(g, p.gr[0], p.gr[1] + dy, p.gr[2], p.gr[2] * 0.95, GOLD_GLOVE, { rim: P.white });
    outline(c);
  });
}

export default {
  id: 'chess', track: 6, song: 'chess', name: "Da Mystery of Chessboxin'", title: 'CHESSBOXING', master: 'MASTA KILLA',
  chambers: ['Opening', 'Middle Game', 'Endgame'],
  blurb: 'Find the mate in one before your flag falls, then box a round. Read the wind-up, slip the punch, hit back. The last chamber goes board, ring, board.',
  how: ['BOARD: Ⓐ PICK/PUT', 'FIND MATE IN ONE', '◀▶ SLIP  ▼ BLOCK', 'Ⓐ JAB  Ⓑ HOOK'],
  par: [8000, 11500, 14000, 16200],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, rd = ctx.round, pops = Pops(), parts = Particles();
    const seq = rd === 2 ? ['board', 'ring', 'board'] : ['board', 'ring'];
    // Puzzles for this chamber, no repeats.
    const pool = PUZZLES[rd].slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
    let si = 0, sub = null, intro = 0, score = 0, hp = 3, t = 0, boards = 0, mistakes = 0, dodges = 0, ko = false, lastRing = null;
    let botFlip = false;
    const botDodged = new Set();

    function newBoard() {
      const pz = pool[boards % pool.length];
      const { board } = parseFEN(pz.fen);
      const legal = legalMoves(board, 'w');
      const mate = legal.find(m => status(applyMove(board, m), 'b').result === 'checkmate');
      return { kind: 'board', pz, start: board, board, legal, mate, sel: -1, cf: 3, cr: 3, time: CLOCK[rd], solved: 0, revert: 0, msg: 'PICK A WHITE PIECE', msgCol: P.s3, n: boards + 1, of: seq.filter(s => s === 'board').length };
    }
    function newRing() {
      const cfg = RING[rd];
      return {
        kind: 'ring', cfg, time: cfg.time,
        opp: { hp: cfg.hp, state: 'idle', t: 0, next: 1.2, kind: null, id: 0, feint: false, ox: 0, oy: 0, flash: 0 },
        me: { hp: 100, state: 'guard', t: 0, lock: 0, dir: 0, punch: null, landed: false },
        dealt: 0, taken: 0, over: 0,
      };
    }
    function startSub() {
      sub = seq[si] === 'board' ? newBoard() : newRing();
      intro = 1.4;
      ctx.sfx(sub.kind === 'ring' ? 'bell' : 'gong');
    }
    function nextSub() {
      si++;
      if (si >= seq.length) {
        const r = lastRing;
        inst.result = { win: true, score, lines: [`BOARDS SOLVED ${boards}`, `WRONG MOVES ${mistakes}`, r ? (ko ? 'WON BY KNOCKOUT' : 'WON ON POINTS') : '', `PUNCHES SLIPPED ${dodges}`].filter(Boolean) };
        return;
      }
      startSub();
    }
    function fail(msg) { if (inst.result) return; inst.result = { win: false, score, lines: [msg, `BOARDS SOLVED ${boards}`, `WRONG MOVES ${mistakes}`, `PUNCHES SLIPPED ${dodges}`] }; }

    // ------------------------------------------------------------- board
    function say(m, c = P.s3) { sub.msg = m; sub.msgCol = c; }
    function pressA() {
      const s = sub.cr * 8 + sub.cf, p = sub.board[s];
      const own = p && colorOf(p) === 'w';
      if (sub.sel < 0 || (own && s !== sub.sel)) {
        if (!own) { ctx.sfx('miss'); say(p ? 'THAT PIECE IS BLACK' : 'PICK A WHITE PIECE', P.red); return; }
        if (!sub.legal.some(m => m.from === s)) { ctx.sfx('miss'); say('THAT ' + NAMES[kindOf(p)] + ' CANNOT MOVE', P.red); return; }
        sub.sel = s; ctx.sfx('flip'); say(NAMES[kindOf(p)] + ' ON ' + 'abcdefgh'[s & 7] + ((s >> 3) + 1) + ': NOW PICK A SQUARE', P.cream);
        return;
      }
      if (s === sub.sel) { sub.sel = -1; ctx.sfx('back'); say('PICK A WHITE PIECE'); return; }
      const m = sub.legal.find(m => m.from === sub.sel && m.to === s);
      if (!m) { ctx.sfx('miss'); say('IT CANNOT GO THERE', P.red); return; }
      sub.board = applyMove(sub.board, m); sub.sel = -1; sub.last = m;
      if (status(sub.board, 'b').result === 'checkmate') {
        sub.solved = 1.6; boards++;
        const pts = 800 + Math.ceil(sub.time) * 30;
        score += pts; ctx.sfx('perfect'); ctx.sfx('punch'); ctx.flash(0.35); ctx.shake(2);
        const k = kingSq(sub.board, 'b');
        parts.burst(BX + (k & 7) * SQ + 8, BY + (7 - (k >> 3)) * SQ + 8, 16, [P.amber, P.white, P.red], 80, 0.6, 40);
        pops.add('+' + pts, BX + 64, BY + 60, P.amber);
        say('CHECKMATE! ' + sub.pz.name, P.amber);
      } else {
        hp--; mistakes++; sub.revert = 1.0; ctx.sfx('hurt'); ctx.shake(3);
        say('NOT MATE! THAT COST A HEART', P.red);
        if (hp <= 0) fail('OUT OF HEARTS');
      }
    }
    function updateBoard(dt) {
      if (sub.solved) { sub.solved -= dt; if (sub.solved <= 0) nextSub(); return; }
      if (sub.revert) { sub.revert -= dt; if (sub.revert <= 0) { sub.revert = 0; sub.board = sub.start; sub.last = null; say('TRY AGAIN. PICK A WHITE PIECE'); } return; }
      sub.time -= dt;
      if (sub.time <= 5 && Math.ceil(sub.time) !== Math.ceil(sub.time + dt)) ctx.sfx('tick');
      if (sub.time <= 0) { sub.time = 0; ctx.sfx('alarm'); return fail('YOUR FLAG FELL'); }
      const I = ctx.I;
      if (I.rep('left')) { sub.cf = Math.max(0, sub.cf - 1); ctx.sfx('move'); }
      if (I.rep('right')) { sub.cf = Math.min(7, sub.cf + 1); ctx.sfx('move'); }
      if (I.rep('up')) { sub.cr = Math.min(7, sub.cr + 1); ctx.sfx('move'); }
      if (I.rep('down')) { sub.cr = Math.max(0, sub.cr - 1); ctx.sfx('move'); }
      if (I.hit('b') && sub.sel >= 0) { sub.sel = -1; ctx.sfx('back'); say('PICK A WHITE PIECE'); }
      if (I.hit('a')) pressA();
    }

    // ------------------------------------------------------------- ring
    function oppAttack() {
      const o = sub.opp, cfg = sub.cfg;
      o.kind = cfg.moves[(R() * cfg.moves.length) | 0];
      o.state = 'wind'; o.t = 0; o.id++;
      o.feint = R() < cfg.feint;
      ctx.sfx('kiai', 0.5);
    }
    function oppStrike() {
      const o = sub.opp, me = sub.me, cfg = sub.cfg, k = o.kind;
      const slipOk = me.state === 'dodge' && (k === 'jab' || k === 'upper' || (k === 'hookL' && me.dir > 0) || (k === 'hookR' && me.dir < 0));
      const blockOk = me.state === 'block' && k !== 'upper';
      if (slipOk) {
        o.after = 'open'; dodges++; score += 60;
        ctx.sfx('slash'); pops.add('SLIPPED!', 128, 66, P.cyan);
      } else if (blockOk) {
        const d = Math.round(3 * cfg.dmg); me.hp -= d; sub.taken += d;
        o.after = 'recover'; ctx.sfx('block'); pops.add('BLOCKED', 128, 120, P.s4);
      } else {
        const d = Math.round(HURT[k] * cfg.dmg); me.hp -= d; sub.taken += d;
        me.state = 'hit'; me.t = 0; me.lock = 0.45;
        o.after = 'recover';
        ctx.sfx('punch'); ctx.shake(5); ctx.flash(0.3);
        pops.add(LABEL[k] + '! -' + d, 128, 150, P.red);
        if (me.state === 'hit' && dodgeHintable()) pops.add(hintFor(k), 128, 162, P.amber, 1.2);
      }
      if (me.hp <= 0) { me.hp = 0; ctx.sfx('boom'); ctx.sfx('crowd'); fail('KNOCKED OUT IN THE RING'); }
    }
    const dodgeHintable = () => rd === 0;
    const hintFor = k => k === 'hookL' ? 'SLIP ▶ AWAY FROM IT' : k === 'hookR' ? 'SLIP ◀ AWAY FROM IT' : k === 'upper' ? 'SLIP ◀ OR ▶' : 'SLIP OR BLOCK ▼';
    function myLand(kind) {
      const o = sub.opp, base = kind === 'jab' ? 4 : 9;
      let dmg, tag = '';
      if (o.state === 'open') { dmg = Math.round(base * 2); tag = 'COUNTER! '; }
      else if (o.state === 'recover' || o.state === 'hurt') dmg = base;
      else if (o.state === 'wind' && kind === 'hook') { dmg = base; tag = 'INTERRUPT! '; o.state = 'hurt'; o.t = 0; }
      else { dmg = 1; tag = 'GUARDED '; }
      o.hp -= dmg; sub.dealt += dmg; score += dmg * 10; o.flash = 0.12;
      if (o.state !== 'open' && dmg > 1) { o.state = 'hurt'; o.t = 0; }
      o.ox = (kind === 'jab' ? -3 : 5);
      ctx.sfx(dmg > 1 ? 'punch' : 'block', dmg > 1 ? 1 : 0.6);
      parts.burst(128 + (kind === 'jab' ? -6 : 8), 80, dmg > 4 ? 10 : 4, [P.white, P.amber, P.cream], 70, 0.35, 40);
      pops.add(tag + dmg, 128 + (kind === 'jab' ? -20 : 20), 56, dmg > 1 ? P.amber : P.s3);
      if (o.hp <= 0) {
        o.hp = 0; o.state = 'down'; o.t = 0; ko = true;
        const bonus = 1500 + Math.ceil(sub.time) * 20 + sub.me.hp * 5;
        score += bonus; ctx.sfx('boom'); ctx.sfx('crowd'); ctx.flash(0.6); ctx.shake(6);
        pops.add('K.O.! +' + bonus, 128, 40, P.amber, 1.4);
      }
    }
    function updateRing(dt) {
      const o = sub.opp, me = sub.me, cfg = sub.cfg, I = ctx.I;
      o.ox *= Math.max(0, 1 - dt * 10); o.flash = Math.max(0, o.flash - dt);
      if (sub.over) { sub.over -= dt; o.t += dt; if (sub.over <= 0) { lastRing = sub; nextSub(); } return; }
      sub.time -= dt;
      // Me.
      me.t += dt; me.lock = Math.max(0, me.lock - dt);
      if (me.state === 'dodge' && me.t > 0.38) { me.state = 'guard'; me.lock = Math.max(me.lock, 0.1); }
      if ((me.state === 'jab' || me.state === 'hook') && !me.landed && me.t >= (me.state === 'jab' ? 0.07 : 0.17)) { me.landed = true; myLand(me.state); }
      if ((me.state === 'jab' && me.t > 0.18) || (me.state === 'hook' && me.t > 0.32) || (me.state === 'hit' && me.t > 0.45)) me.state = 'guard';
      if (me.state === 'guard' || me.state === 'block') me.state = I.down('down') ? 'block' : 'guard';
      if (me.lock <= 0 && (me.state === 'guard' || me.state === 'block')) {
        if (I.hit('left') || I.hit('right')) { me.state = 'dodge'; me.dir = I.hit('left') ? -1 : 1; me.t = 0; me.lock = 0.5; ctx.sfx('whoosh', 0.6); }
        else if (I.hit('a')) { me.state = 'jab'; me.t = 0; me.lock = 0.2; me.landed = false; ctx.sfx('slash', 0.4); }
        else if (I.hit('b')) { me.state = 'hook'; me.t = 0; me.lock = 0.34; me.landed = false; ctx.sfx('slash', 0.6); }
      }
      // Him.
      if (o.state !== 'down') {
        o.t += dt;
        if (o.state === 'idle') { o.next -= dt; if (o.next <= 0 && !inst.result) oppAttack(); }
        else if (o.state === 'wind') {
          if (o.feint && o.t >= cfg.wind * 0.6) { o.state = 'idle'; o.t = 0; o.next = 0.35; pops.add('FEINT', 128, 40, P.s3); }
          else if (o.t >= cfg.wind) { o.state = 'strike'; o.t = 0; oppStrike(); }
        } else if (o.state === 'strike') { if (o.t > 0.15) { o.state = o.after || 'recover'; o.t = 0; } }
        else if (o.state === 'recover') { if (o.t > 0.4) { o.state = 'idle'; o.t = 0; o.next = cfg.gap[0] + R() * (cfg.gap[1] - cfg.gap[0]); } }
        else if (o.state === 'hurt') { if (o.t > 0.25) { o.state = 'idle'; o.t = 0; o.next = Math.min(o.next, 0.5 + R() * 0.5); } }
        else if (o.state === 'open') { if (o.t > cfg.open) { o.state = 'idle'; o.t = 0; o.next = cfg.gap[0] * 0.6; } }
      } else if (!sub.over) { sub.over = 1.8; }
      if (o.state === 'down') { if (!sub.over) sub.over = 1.8; return; }
      if (sub.time <= 0 && !inst.result) {
        sub.time = 0; ctx.sfx('bell');
        const dealtF = sub.dealt / cfg.hp, takenF = sub.taken / 100;
        if (dealtF > takenF) { const bonus = me.hp * 5 + 400; score += bonus; pops.add('WINS ON POINTS', 128, 40, P.amber, 1.4); sub.over = 1.6; o.state = 'recover'; }
        else fail('LOST ON POINTS');
      }
    }

    const inst = {
      result: null,
      get sub() { return sub; },   // for tests
      update(dt) {
        t += dt;
        pops.update(dt); parts.update(dt);
        if (inst.result) return;
        if (!sub) startSub();
        if (intro > 0) { intro -= dt; return; }
        if (sub.kind === 'board') updateBoard(dt); else updateRing(dt);
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); if (sub && sub.kind === 'ring') { sub.opp.t += dt; } },
      draw(g) {
        if (!sub) startSub();
        if (sub.kind === 'board') drawBoard(g); else drawRing(g);
        parts.draw(g); pops.draw(g);
        ctx.bar(g, score, sub.kind === 'board' ? 'BOARD ' + sub.n + '/' + sub.of : 'THE RING');
        if (intro > 0 && !inst.result) {
          const s = sub.kind === 'board' ? (sub.n > 1 ? 'BACK TO THE BOARD' : 'TO THE BOARD') : 'TO THE RING!';
          if (intro < 1.3) banner(g, s, 92, P.amber, sub.kind === 'board' ? P.deep : P.blood);
        }
      },
      auto() {
        if (!sub || inst.result || intro > 0) return [];
        botFlip = !botFlip;
        if (!botFlip) return [];
        if (sub.kind === 'board') {
          if (sub.solved || sub.revert) return [];
          const m = sub.mate;
          if (sub.sel >= 0 && sub.sel !== m.from) return ['b'];
          const want = sub.sel === m.from ? m.to : m.from, wf = want & 7, wr = want >> 3;
          if (sub.cf < wf) return ['right']; if (sub.cf > wf) return ['left'];
          if (sub.cr < wr) return ['up']; if (sub.cr > wr) return ['down'];
          return ['a'];
        }
        const o = sub.opp, me = sub.me, cfg = sub.cfg;
        if (sub.over || me.lock > 0) return [];
        if (o.state === 'wind' && !botDodged.has(o.id) && cfg.wind - o.t <= 0.26) { botDodged.add(o.id); return [o.kind === 'hookL' ? 'right' : 'left']; }
        if (o.state === 'open' || o.state === 'recover' || o.state === 'hurt') return [o.state === 'open' && cfg.open - o.t > 0.36 ? 'b' : 'a'];
        return [];
      },
    };

    // ------------------------------------------------------------- drawing
    function sqXY(s) { return [BX + (s & 7) * SQ, BY + (7 - (s >> 3)) * SQ]; }
    function drawBoard(g) {
      g.drawImage(parkBg(), 0, 0);
      const b = sub.board;
      // Selection, targets, the last move.
      if (sub.last) for (const s of [sub.last.from, sub.last.to]) { const [x, y] = sqXY(s); g.globalAlpha = 0.35; rect(g, x, y, SQ, SQ, sub.revert ? P.red : P.amber); g.globalAlpha = 1; }
      if (sub.sel >= 0) {
        const [x, y] = sqXY(sub.sel); g.globalAlpha = 0.5; rect(g, x, y, SQ, SQ, P.lime); g.globalAlpha = 1;
        if (rd < 2) for (const m of sub.legal) if (m.from === sub.sel) { const [tx, ty] = sqXY(m.to); if (b[m.to]) ring(g, tx + 8, ty + 8, 7, P.cyan); else ellipse(g, tx + 8, ty + 8, 2, 2, P.teal); }
      }
      if (sub.solved) { const k = kingSq(b, 'b'), [x, y] = sqXY(k); if ((t * 8 | 0) % 2) { rect(g, x, y, SQ, SQ, P.red); } }
      for (let s = 0; s < 64; s++) { const p = b[s]; if (!p) continue; const [x, y] = sqXY(s), im = PIECES[p]; g.drawImage(im, x + Math.round((SQ - im.width) / 2), y + SQ - im.height - 1 + (s === sub.sel && (t * 6 | 0) % 2 ? -1 : 0)); }
      // Cursor.
      if (!sub.solved) {
        const x = BX + sub.cf * SQ, y = BY + (7 - sub.cr) * SQ, c = (t * 4 | 0) % 2 ? P.amber : P.white;
        for (const [dx, dy, w, h] of [[-1, -1, 5, 2], [-1, -1, 2, 5], [SQ - 4, -1, 5, 2], [SQ - 1, -1, 2, 5], [-1, SQ - 1, 5, 2], [-1, SQ - 4, 2, 5], [SQ - 4, SQ - 1, 5, 2], [SQ - 1, SQ - 4, 2, 5]]) rect(g, x + dx, y + dy, w, h, c);
      }
      // The side panel.
      const PXL = 156;
      text(g, 'BOARD ' + sub.n + ' OF ' + sub.of, PXL, 20, P.amber);
      text(g, 'WHITE TO MOVE', PXL, 32, P.cream);
      text(g, 'MATE IN ONE', PXL, 42, P.s3);
      // Chess clock.
      rect(g, PXL - 2, 54, 94, 34, P.ink); rect(g, PXL - 1, 55, 92, 32, P.brown1); rect(g, PXL + 2, 58, 86, 26, '#121008');
      const tm = Math.max(0, sub.time), low = tm < 10, sec = Math.ceil(tm);
      const ts = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      if (!(tm < 5 && (t * 4 | 0) % 2 && !sub.solved)) text(g, ts, PXL + 45, 63, low ? P.red : P.amber, { align: 'center', scale: 2 });
      rect(g, PXL + 38, 50, 14, 4, P.s2); rect(g, PXL + 42, 47, 6, 3, low ? P.red : P.s3);
      const frac = tm / CLOCK[rd]; rect(g, PXL + 2, 85, 86 * frac, 2, low ? P.red : P.gold2);
      hearts(g, hp, 3, PXL, 92);
      wrap(sub.msg, 92).slice(0, 4).forEach((l, i) => text(g, l, PXL, 106 + i * 10, sub.msgCol));
      // The next opponent warming up in the corner.
      const bx = fighter(FIGHTERS.boxer, (t * 2 | 0) % 2 ? 'guard' : 'breath', 1);
      g.save(); g.translate(232, 0); g.scale(-1, 1); g.drawImage(bx, -21, 214 - 55); g.restore();
      text(g, 'NEXT: THE RING', W - 4, 214, P.s2, { align: 'right' });
      text(g, '◀▲▼▶ MOVE  Ⓐ PICK  Ⓑ CANCEL', 14, 172, P.s3);
      text(g, rd < 2 ? 'DOTS SHOW WHERE A PIECE CAN GO' : 'NO HINTS IN THE ENDGAME', 14, 184, P.s2);
    }
    function drawRing(g) {
      const o = sub.opp, me = sub.me, cfg = sub.cfg, look = OPP_LOOK[rd];
      g.drawImage(ringBg(), 0, 0);
      // Opponent: bust, then gloves posed by state.
      let ox = o.ox + Math.sin(t * 3) * 2, oy = Math.abs(Math.sin(t * 4)) * 2, talk = false;
      let gl = [-22, 30, 12], gr = [22, 30, 12];
      const k = o.kind, w = Math.min(1, o.t / cfg.wind);
      if (o.state === 'wind') {
        talk = true;
        const shake = Math.sin(t * 60) * 1.5;
        if (k === 'jab') gr = [26 + shake, 20 - w * 4, 11];
        if (k === 'hookL') { gl = [-26 - w * 22 + shake, 22, 12]; ox -= w * 4; }
        if (k === 'hookR') { gr = [26 + w * 22 + shake, 22, 12]; ox += w * 4; }
        if (k === 'upper') { oy += w * 10; gr = [18 + shake, 50 + w * 8, 12]; }
      } else if (o.state === 'strike') {
        talk = true;
        if (k === 'jab') gr = [6, 60, 24];
        if (k === 'hookL') gl = [4, 58, 22];
        if (k === 'hookR') gr = [-4, 58, 22];
        if (k === 'upper') { oy -= 6; gr = [4, 6, 22]; }
      } else if (o.state === 'open') { oy += 6; ox += Math.sin(t * 7) * 5; gl = [-30, 54, 12]; gr = [30, 54, 12]; }
      else if (o.state === 'hurt') { oy += 3; }
      else if (o.state === 'down') { oy += Math.min(80, o.t * 90); }
      const hx = 128 + ox, top = 34 + oy;
      if (o.state === 'down') g.globalAlpha = Math.max(0, 1 - o.t * 0.5);
      const bimg = bust(look, talk && (t * 10 | 0) % 2 === 0);
      const tr = OPP_TRUNKS[rd];
      poly(g, [[hx - 30, top + 104], [hx + 30, top + 104], [hx + 34, top + 132], [hx + 4, top + 132], [hx, top + 122], [hx - 4, top + 132], [hx - 34, top + 132]], tr);
      rect(g, hx - 30, top + 104, 60, 1, mixc(tr));
      g.drawImage(o.flash > 0 ? flat(bimg, P.white) : bimg, Math.round(hx - 48), Math.round(top));
      rect(g, hx - 28, top + 103, 56, 4, P.white); rect(g, hx - 28, top + 106, 56, 1, P.s3);
      const hy = top + 42;
      for (const [gx, gy, r] of [gl, gr]) { const im = glove(r, RED_GLOVE); g.drawImage(im, Math.round(hx + gx - im.width / 2), Math.round(hy + gy - im.height / 2)); }
      g.globalAlpha = 1;
      // Telegraph: a glint over the winding glove.
      if (o.state === 'wind' && (t * 12 | 0) % 2) {
        const [gx, gy] = k === 'hookL' ? gl : gr;
        text(g, '!', hx + gx + 8, hy + gy - 20, P.amber, { scale: 2, shadow: P.ink });
        if (rd === 0) text(g, hintFor(k), 128, 134, P.amber, { align: 'center', shadow: P.ink });
      }
      if (o.state === 'open') for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.09; text(g, '★', hx + Math.cos(a) * 18 - 3, hy - 26 + Math.sin(a) * 5, P.amber); }
      // Me, from behind.
      const pose = me.state === 'dodge' ? 'guard' : me.state;
      const mimg = meBack(ME_POSE[pose] ? pose : 'guard');
      const mx = 128 + (me.state === 'dodge' ? me.dir * 40 * Math.sin(Math.min(1, me.t / 0.38) * Math.PI) : 0);
      const my = 138 + (me.state === 'dodge' ? 8 : 0) + (me.state === 'hit' ? 4 : 0);
      g.drawImage(me.state === 'hit' && me.t < 0.1 ? flat(mimg, P.red) : mimg, Math.round(mx - 70), Math.round(my));
      // Bars.
      rect(g, 0, 13, W, 22, P.ink);
      text(g, 'YOU', 6, 16, P.cyan);
      rect(g, 6, 25, 102, 6, P.s0); rect(g, 7, 26, Math.max(0, me.hp), 4, me.hp < 30 ? P.red : P.cyan);
      text(g, cfg.name, W - 6, 16, P.red, { align: 'right' });
      rect(g, 148, 25, 102, 6, P.s0); const of = Math.max(0, o.hp / cfg.hp) * 100; rect(g, 249 - of, 26, of, 4, P.red);
      const sec = Math.max(0, Math.ceil(sub.time));
      text(g, '0:' + String(sec).padStart(2, '0'), W / 2, 20, sec <= 5 ? P.red : P.cream, { align: 'center' });
      if (sub.over && o.state !== 'down') banner(g, 'BELL!', 92, P.amber, P.deep);
    }
    return inst;
  },
};
