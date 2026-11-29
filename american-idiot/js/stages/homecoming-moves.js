// The five Homecoming movements. Each maker(ctx, api) returns
//   { update(dt), draw(g), auto(), score, over }   and sets over = { pass, score, msg } when done.
// api: { fx: { parts, pops }, remain() -> seconds of tune left, songLen }.
// Every draw() paints the whole screen; the suite draws the bars on top.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, sky, stars, skyline, houses, drawStrip, rng, mix, outline, scaleUp, spr, bake, flat, flipX, ditherRect } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob, bust, CAST, JESUS, JIMMY } from '../art.js';

const BTNS4 = ['up', 'down', 'left', 'right'];

// Draw a sprite with its feet at (cx, feetY), sheared sideways by `lean` px at the head, in
// 2px slices so the 2x pixels stay square.
function leanBlit(g, img, cx, feetY, lean, flip = false) {
  const h = img.height, w = img.width, x0 = Math.round(cx - w / 2);
  for (let r = 0; r < h; r += 2) {
    const off = Math.round(lean * (1 - r / h) / 2) * 2;
    if (flip) { g.save(); g.translate(x0 + off + w, 0); g.scale(-1, 1); g.drawImage(img, 0, r, w, 2, 0, feetY - h + r, w, 2); g.restore(); }
    else g.drawImage(img, 0, r, w, 2, x0 + off, feetY - h + r, w, 2);
  }
}

// ======================================================================= I. THE DEATH OF ST. JIMMY
// Tug of war. Jimmy has hold of your jacket sleeve and keeps up a steady pull; on the first beat
// of every bar he winds up and yanks. Mash A to pull away; tap B as he yanks to dig your heels
// in. Get to the line and he lets go: he comes apart into smoke and a flock of crows.
const CROW = spr(`
k...k
kk.kk
.kkk.
..k..
~
.....
kkkkk
.kkk.
..k..
`, { k: P.ink }, { frames: true });

function jimmyMove(ctx, api) {
  const { parts, pops } = api.fx;
  const JS = [scaleUp(JESUS[0], 3), scaleUp(JESUS[1], 3), scaleUp(JESUS[2], 3)];
  const JM = [scaleUp(JIMMY[0], 3), scaleUp(JIMMY[1], 3)];
  const FEET = 202, PULL = 0.09, TUG = 0.034, YANK = 0.17;
  let p = 0, t = 0, braces = 0, yanks = 0, freedT = -1, yankFx = 0, braceFx = 0, fc = 0, step = 0, mashT = 0;
  let nextYank = Math.ceil((ctx.beat() + 2) / 4) * 4, braced = -1;
  const crows = [];
  const jx = () => 100 + p * 44, mx = () => 172 + p * 44;
  const m = {
    over: null, score: 0,
    update(dt) {
      t += dt; fc++;
      yankFx = Math.max(0, yankFx - dt * 3); braceFx = Math.max(0, braceFx - dt * 3); mashT = Math.max(0, mashT - dt);
      for (const c of crows) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy -= 10 * dt; c.f += dt * (8 + c.k * 6); }
      if (freedT >= 0) {
        freedT += dt;
        if (freedT < 1.3 && Math.random() < 0.6) parts.burst(mx() + (Math.random() - 0.5) * 30, FEET - 10 - Math.random() * 50, 2, [P.s2, P.s1, P.s3], 25, 1.2, -30);
        if (freedT > 2.2 && !m.over) m.over = { pass: true, score: m.score, msg: 'HE IS GONE. YOU ARE STILL HERE.' };
        return;
      }
      if (m.over) return;
      const b = ctx.beat();
      if (ctx.I.hit('a')) { p -= TUG; step++; mashT = 0.15; if (step % 2) ctx.sfx('move', 0.4); }
      if (ctx.I.hit('b')) {
        const pb = ctx.pressBeat('b');
        if (Math.abs(pb - nextYank) <= 0.4 && braced !== nextYank) { braced = nextYank; braceFx = 1; braces++; ctx.sfx('stamp'); pops.add('BRACED!', jx(), 150, P.lime); }
        else if (braced !== nextYank) pops.add('TOO SOON', jx(), 150, P.s3, 0.5);
      }
      p += PULL * dt;
      if (b >= nextYank + 0.4) {
        if (braced !== nextYank) { p += YANK; yanks++; yankFx = 1; ctx.shake(3); ctx.sfx('hurt'); pops.add('YANK!', (jx() + mx()) / 2, 140, P.red); }
        nextYank += 4;
      }
      const rem = api.remain();
      m.score = braces * 60;
      if (p <= -1) {
        p = -1; freedT = 0; ctx.flash(0.7); ctx.sfx('glass'); ctx.sfx('feedback');
        for (let i = 0; i < 9; i++) crows.push({ x: mx() + (Math.random() - 0.5) * 24, y: FEET - 30 - Math.random() * 30, vx: 30 + Math.random() * 60, vy: -40 - Math.random() * 50, f: Math.random() * 3, k: Math.random() });
        m.score = 800 + Math.round(Math.max(0, rem) * 40) + braces * 60;
      } else if (p >= 1) { p = 1; m.over = { pass: false, score: braces * 60, msg: 'HE DRAGGED YOU BACK UNDER.' }; }
      else if (rem <= 0) m.over = { pass: false, score: braces * 60 + Math.round((1 - p) * 120), msg: 'YOU ARE STILL HOLDING ON.' };
    },
    draw(g) {
      const b = ctx.beat();
      // A red night over the city, a pool of light, the line on the ground.
      sky(g, 0, 168, [P.ink, P.ink, P.deep, P.blood, P.red]);
      stars(g, t, { n: 30, seed: 120, y0: 40, y1: 96 });
      ellipse(g, 206, 72, 16, 16, P.blood); ellipse(g, 204, 70, 14, 14, P.red); ellipse(g, 200, 66, 4, 4, '#ff6a5e');
      drawStrip(g, skyline(121, 70, P.ink, P.blood), 0, 98);
      rect(g, 0, 168, W, 56, '#141016'); rect(g, 0, 168, W, 1, P.s0);
      for (let y = 172; y < H; y += 6) for (let x = (y / 6 % 2) * 9; x < W; x += 18) rect(g, x, y, 10, 1, '#1b161f');
      g.globalAlpha = 0.16; ellipse(g, (jx() + mx()) / 2, FEET, 96, 14, P.amber); g.globalAlpha = 1;
      // FREE line on the left, the dark on the right.
      const fl = 100 - 44 - 6;
      for (let y = 172; y < H; y += 4) rect(g, fl, y, 2, 2, P.cream);
      text(g, '◀ FREE', fl - 3, 176, P.lime, { align: 'right' });
      for (let y = 172; y < H; y += 4) rect(g, 244, y, 2, 2, P.blood);
      // Tug meter.
      const x0 = 40, x1 = 216, mk = x0 + (x1 - x0) * (p + 1) / 2;
      rect(g, x0 - 1, 29, x1 - x0 + 2, 7, P.ink);
      rect(g, x0, 30, mk - x0, 5, P.cyan); rect(g, mk, 30, x1 - mk, 5, P.red);
      rect(g, x0, 30, mk - x0, 1, P.ice); rect(g, mk - 1, 27, 3, 11, P.white);
      text(g, 'YOU', x0 - 3, 29, P.cyan, { align: 'right' }); text(g, 'JIMMY', x1 + 3, 29, P.red);
      const J = jx(), M = mx();
      // Wind-up: he leans back before every yank; a ring closes in on the beat.
      const toYank = nextYank - b, winding = freedT < 0 && !m.over && toYank > -0.4 && toYank < 1.6 && braced !== nextYank;
      const lean = winding ? Math.max(0, 1.6 - toYank) * 6 : 0;
      const jimLean = 9 + lean + (yankFx > 0 ? 9 : 0);
      // The sleeve: a taut strip of black leather from his hand to your shoulder.
      if (freedT < 0) {
        const sx = J + 12, sy = FEET - 33, ex = M - 21 + Math.round(jimLean * 0.55), ey = FEET - 32;
        for (let k = 0; k < 4; k++) line(g, sx, sy + k, ex, ey + k, k === 0 ? '#5a5a6c' : k < 3 ? '#22222b' : P.ink);
        const mxp = Math.round((sx + ex) / 2);
        poly(g, [[mxp - 4, sy], [mxp + 4, sy], [mxp + 2, sy + 12], [mxp - 3, sy + 9]], P.red);
      } else {
        // The torn sleeve dangles from your shoulder.
        line(g, J + 12, FEET - 33, J + 17, FEET - 20, '#22222b'); line(g, J + 13, FEET - 33, J + 18, FEET - 20, P.ink);
      }
      // Jesus pulls left, feet scrabbling while you mash.
      const jf = freedT >= 0 ? 0 : mashT > 0 ? 1 + (step % 2) : 0;
      const jl = freedT >= 0 ? Math.min(0, -12 + freedT * 10) : -9 - (mashT > 0 ? 3 : 0) + (yankFx > 0 ? 9 : 0);
      leanBlit(g, JS[jf], J - (freedT >= 0 ? Math.min(18, freedT * 36) : 0), FEET, jl);
      if (braceFx > 0) for (let i = 0; i < 9; i++) px(g, J - 9 + Math.random() * 20, FEET - 2 - Math.random() * 5, [P.amber, P.white, P.orange][i % 3]);
      // Jimmy, coming apart once you are free.
      if (freedT < 1.6) {
        if (freedT >= 0) g.globalAlpha = Math.max(0, 1 - freedT / 1.5);
        const img = freedT >= 0 && (t * 16 | 0) % 2 ? flat(JM[1], P.s3) : JM[1];
        leanBlit(g, img, M, FEET, jimLean, true);
        g.globalAlpha = 1;
      }
      if (winding && toYank > 0) {
        ring(g, M - 21, FEET - 32, 8 + toYank * 22, (t * 10 | 0) % 2 ? P.red : P.amber, 2);
        if ((t * 8 | 0) % 2) text(g, '!', M + 4, FEET - 84, P.red, { scale: 2, shadow: P.ink });
      }
      for (const c of crows) g.drawImage(CROW[(c.f | 0) % 2], Math.round(c.x), Math.round(c.y));
      text(g, 'MASH Ⓐ TO PULL · Ⓑ WHEN HE YANKS', W / 2, 212, P.s3, { align: 'center' });
    },
    auto() {
      if (freedT >= 0 || m.over) return [];
      const out = fc % 8 < 4 ? ['a'] : [];
      const b = ctx.beat();
      if (braced !== nextYank && b >= nextYank - 0.12 && b < nextYank + 0.2) out.push('b');
      return out;
    },
  };
  return m;
}

// ======================================================================= II. EAST 12TH ST.
// The day job. Forms ride the conveyor into the stamp; A approves, B denies, by the rule on the
// board. The rule changes every five forms. Too slow and the form goes through unstamped.
const RULES = [
  { text: 'APPROVE BLUE FORMS ONLY', ok: f => f.col === 0 },
  { text: 'DENY ANYTHING WITH A RED STAMP', ok: f => !f.red },
  { text: 'APPROVE SIGNED FORMS ONLY', ok: f => f.sig },
  { text: 'DENY ALL BLUE FORMS', ok: f => f.col !== 0 },
  { text: 'APPROVE SIGNED PINK FORMS ONLY', ok: f => f.col === 2 && f.sig },
];
const FORM_COL = [['#2c4373', '#46619c'], ['#9c6a17', '#e0a92e'], ['#9a3a50', '#e08aa0']];

function officeMove(ctx, api) {
  const { parts, pops } = api.fx;
  const R = ctx.rng;
  const CX = 128, SLOT = 74, BELT = 152, FW = 40, FH = 52;
  let t = 0, ri = 0, made = 0, correct = 0, wrong = 0, streak = 0, ruleFlash = 1.4, wait = 0, slide = 0, after = -1, stampT = 0, stampMark = null, boss = 0, bossLine = '', beltOff = 0, hold = 0.9;
  const forms = [];
  const mk = x => {
    let f;
    const want = R() < 0.5;
    for (let k = 0; k < 30; k++) { f = { col: R() * 3 | 0, red: R() < 0.4, sig: R() < 0.55, mark: null, x, seed: R() * 1e4 | 0, ok: null }; if (RULES[ri].ok(f) === want) break; }
    return f;
  };
  for (let i = 0; i < 4; i++) forms.push(mk(CX + (i + 1) * SLOT));
  slide = SLOT;   // the first form rolls in
  const cur = () => forms.find(f => !f.mark && Math.abs(f.x - CX) < 2 && slide <= 0);
  const limit = () => Math.max(0.95, 1.7 - made * 0.05);
  function advance() { slide = SLOT; after = -1; wait = 0; }
  function stamp(f, mark) {
    f.mark = mark; made++;
    const right = (RULES[ri].ok(f) ? 'a' : 'b') === mark;
    f.ok = right;
    stampT = 0.18; stampMark = mark; ctx.sfx('stamp');
    if (right) { correct++; streak++; m.score += 100 + Math.min(streak, 10) * 10; parts.burst(CX, BELT - FH / 2, 8, [mark === 'a' ? P.lime : P.red, P.white], 50, 0.4); }
    else { wrong++; streak = 0; m.score = Math.max(0, m.score - 30); ctx.sfx('miss'); ctx.shake(2); boss = 1.1; bossLine = ['SLOPPY.', 'READ THE BOARD.', 'AGAIN?', 'SEE ME LATER.'][wrong % 4]; pops.add('WRONG', CX, 88, P.red); }
    after = 0.22;
  }
  const m = {
    over: null, score: 0,
    update(dt) {
      t += dt;
      stampT = Math.max(0, stampT - dt); boss = Math.max(0, boss - dt); ruleFlash = Math.max(0, ruleFlash - dt);
      if (m.over) return;
      // Conveyor slide.
      if (slide > 0) {
        const d = Math.min(slide, dt * 300);
        slide -= d; beltOff += d;
        for (const f of forms) f.x -= d;
        if (slide <= 0) {
          for (let i = forms.length - 1; i >= 0; i--) if (forms[i].x < -50) forms.splice(i, 1);
          while (forms.length < 5) forms.push(mk(forms[forms.length - 1].x + SLOT));
          // New rule every five forms.
          if (made > 0 && made % 5 === 0 && ri !== (made / 5) % RULES.length) { ri = (made / 5) % RULES.length; ruleFlash = 1.4; hold = 0.7; ctx.sfx('alarm', 0.6); for (const f of forms) if (!f.mark) Object.assign(f, mk(f.x), { x: f.x }); }
        }
      } else if (hold > 0) hold -= dt;
      else {
        const f = cur();
        if (f) {
          wait += dt;
          if (ctx.I.hit('a')) stamp(f, 'a');
          else if (ctx.I.hit('b')) stamp(f, 'b');
          else if (wait > limit()) { f.mark = 'late'; f.ok = false; made++; wrong++; streak = 0; ctx.sfx('miss'); pops.add('TOO SLOW', CX, 88, P.red); boss = 1.1; bossLine = 'TOO SLOW.'; after = 0.05; }
        }
        if (after >= 0) { after -= dt; if (after < 0) advance(); }
      }
      if (api.remain() <= 0) {
        const pass = correct >= 8 && correct / Math.max(1, correct + wrong) >= 0.75;
        m.over = { pass, score: m.score + (pass ? 300 : 0), msg: `${correct} RIGHT, ${wrong} WRONG. ${pass ? 'NOT FIRED YET.' : 'YOU ARE FIRED.'}` };
      }
    },
    draw(g) {
      // Office: drop ceiling, fluorescent tubes, a grey wall, the clock running too fast.
      rect(g, 0, 0, W, H, '#3c3f4e');
      for (let y = 24; y < 140; y += 2) for (let x = (y / 2 % 2); x < W; x += 4) px(g, x, y, '#363948');
      rect(g, 0, 24, W, 10, '#d8d8de'); for (let x = 0; x < W; x += 32) rect(g, x, 24, 1, 10, P.s3);
      for (let i = 0; i < 4; i++) { const on = i !== 2 || Math.sin(t * 23) > -0.3; rect(g, 14 + i * 64, 28, 36, 3, on ? P.white : P.s3); if (on) { g.globalAlpha = 0.07; poly(g, [[14 + i * 64, 31], [50 + i * 64, 31], [60 + i * 64, 140], [4 + i * 64, 140]], P.white); g.globalAlpha = 1; } }
      // Clock.
      ellipse(g, 222, 52, 11, 11, P.ink); ellipse(g, 222, 52, 9, 9, P.cream);
      const a1 = t * 0.8, a2 = t * 9;
      line(g, 222, 52, 222 + Math.cos(a1) * 5, 52 + Math.sin(a1) * 5, P.ink); line(g, 222, 52, 222 + Math.cos(a2) * 8, 52 + Math.sin(a2) * 8, P.red);
      // Poster.
      rect(g, 14, 42, 34, 40, P.ink); rect(g, 16, 44, 30, 36, P.cream); ellipse(g, 31, 56, 7, 7, P.amber); px(g, 28, 54, P.ink); px(g, 34, 54, P.ink); line(g, 28, 59, 34, 59, P.ink);
      text(g, 'SMILE', 31, 68, P.navy, { align: 'center' });
      // Rule board.
      const rf = ruleFlash > 0 && (t * 8 | 0) % 2;
      rect(g, 58, 34, 140, 23, P.ink); rect(g, 60, 36, 136, 19, rf ? P.blood : '#1b2a22');
      text(g, ruleFlash > 0 ? 'NEW RULE!' : 'TODAY\'S RULE', 128, 37, rf ? P.white : P.s3, { align: 'center' });
      text(g, RULES[ri].text, 128, 46, P.amber, { align: 'center' });
      // Cubicle wall and desk.
      rect(g, 0, 140, W, 84, '#25232c'); rect(g, 0, 138, W, 3, P.s2);
      // Conveyor.
      rect(g, 0, BELT, W, 10, '#1c1c24'); rect(g, 0, BELT, W, 1, P.s3);
      for (let x = -((beltOff | 0) % 12); x < W; x += 12) rect(g, x, BELT + 3, 6, 4, '#2c2c38');
      for (let x = 8; x < W; x += 24) { ellipse(g, x, BELT + 13, 4, 4, P.s1); px(g, x - 1, BELT + 12, P.s3); }
      // Approve and deny trays.
      rect(g, 8, 178, 70, 30, P.s1); rect(g, 10, 180, 66, 26, '#1c2a1c'); text(g, 'Ⓐ OK', 43, 188, P.lime, { align: 'center' });
      rect(g, 178, 178, 70, 30, P.s1); rect(g, 180, 180, 66, 26, '#2a1c1c'); text(g, 'Ⓑ NO', 213, 188, P.red, { align: 'center' });
      text(g, `RIGHT ${correct}   WRONG ${wrong}`, W / 2, 214, P.s3, { align: 'center' });
      // Forms.
      for (const f of forms) drawForm(g, f, Math.round(f.x - FW / 2), BELT - FH);
      // The stamp above the slot, slamming on a press.
      const sy = stampT > 0.06 ? BELT - 22 : stampT > 0 ? BELT - 40 : 91 + Math.round(Math.sin(t * 3));
      rect(g, CX - 2, sy - 24, 5, 14, P.brown2);
      ellipse(g, CX, sy - 26, 6, 5, P.brown3); px(g, CX - 2, sy - 28, P.tan);
      rect(g, CX - 13, sy - 10, 27, 8, P.s1); rect(g, CX - 13, sy - 10, 27, 1, P.s3);
      rect(g, CX - 12, sy - 2, 25, 3, stampT > 0 ? (stampMark === 'a' ? P.lime : P.red) : P.s0);
      if (stampT > 0.06) { g.globalAlpha = 0.35; ellipse(g, CX, BELT - 20, 26, 8, P.white); g.globalAlpha = 1; }
      // Time pressure on the current form.
      const f = cur();
      if (f && hold <= 0) { const k = Math.max(0, 1 - wait / limit()); rect(g, CX - 20, BELT + 18, 40, 3, P.ink); rect(g, CX - 20, BELT + 18, Math.round(40 * k), 3, k < 0.35 ? P.red : P.amber); }
      // The Boss, cutting in on a mistake.
      if (boss > 0) {
        const k = Math.min(1, (1.1 - boss) * 8) * Math.min(1, boss * 8), x = -96 + 100 * k;
        rect(g, x, 70, 96, 66, P.ink); rect(g, x + 2, 72, 92, 62, P.navy);
        g.save(); g.beginPath(); g.rect(x + 2, 72, 92, 62); g.clip();
        g.drawImage(bust(CAST.boss, (t * 8 | 0) % 2 === 0), x - 2, 60);
        g.restore();
        rect(g, x, 124, 96, 12, P.ink); text(g, bossLine, x + 48, 126, P.amber, { align: 'center' });
      }
    },
    auto() {
      const f = cur();
      if (!f || hold > 0 || after >= 0 || wait < 0.18) return [];
      return [RULES[ri].ok(f) ? 'a' : 'b'];
    },
  };
  function drawForm(g, f, x, y) {
    const [c0, c1] = FORM_COL[f.col];
    rect(g, x, y, FW, FH, P.ink); rect(g, x + 1, y + 1, FW - 2, FH - 2, P.cream); rect(g, x + FW - 4, y + 1, 3, FH - 2, P.s4);
    rect(g, x + 1, y + 1, FW - 2, 9, c0); rect(g, x + 1, y + 1, FW - 2, 1, c1);
    text(g, '12-E', x + FW / 2, y + 2, P.white, { align: 'center' });
    for (let i = 0; i < 4; i++) rect(g, x + 4, y + 14 + i * 5, FW - 10 - ((f.seed >> i) & 7), 1, P.s2);
    if (f.red) { ring(g, x + 30, y + 20, 6, P.red); line(g, x + 26, y + 16, x + 34, y + 24, P.red); line(g, x + 34, y + 16, x + 26, y + 24, P.red); }
    rect(g, x + 4, y + 44, 24, 1, P.s3);
    if (f.sig) { const r = rng(f.seed); let lx = x + 5, ly = y + 41; for (let i = 0; i < 9; i++) { const nx = lx + 2, ny = y + 38 + r() * 6; line(g, lx, ly, nx, ny, '#2c4373'); lx = nx; ly = ny; } }
    else text(g, 'X', x + 5, y + 36, P.s3);
    if (f.mark === 'a' || f.mark === 'b') {
      const ok = f.mark === 'a', col = ok ? P.green : P.red;
      rect(g, x + 3, y + 22, FW - 6, 14, col); rect(g, x + 4, y + 23, FW - 8, 12, P.cream); rect(g, x + 5, y + 24, FW - 10, 10, col);
      text(g, ok ? 'OK' : 'NO', x + FW / 2, y + 25, P.cream, { align: 'center' });
      if (f.ok === false) { line(g, x - 2, y - 2, x + FW + 1, y + FH + 1, P.red); line(g, x + FW + 1, y - 2, x - 2, y + FH + 1, P.red); }
    } else if (f.mark === 'late') text(g, 'LATE', x + FW / 2, y + 26, P.red, { align: 'center' });
  }
  return m;
}

// ======================================================================= III. NOBODY LIKES YOU
// The payphone. A number on a napkin, a few seconds to read it, then the wind takes it.
// Dial it from memory. Two numbers. Get one right and it rings and rings.
const KEYS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['*', '0', '#']];
function phoneMove(ctx, api) {
  const { parts, pops } = api.fx;
  const R = ctx.rng;
  const nums = [0, 1].map(() => { let s = String(2 + (R() * 8 | 0)); for (let i = 0; i < 6; i++) s += R() * 10 | 0; return s; });
  const NOTE = ['FOR W. ♥', 'THE OLD GANG'];
  let k = 0, st = 'show', stt = 0, typed = '', cx = 1, cy = 1, okN = 0, t = 0, press = 0, dialT = 0, fc = 0, rings = 0;
  const res = [];
  const SHOW = 2.6;
  const m = {
    over: null, score: 0,
    update(dt) {
      t += dt; stt += dt; fc++; press = Math.max(0, press - dt);
      if (m.over) return;
      const dialing = st === 'fly' || st === 'dial';
      if (st === 'show' && stt > SHOW) { st = 'fly'; stt = 0; ctx.sfx('whoosh'); }
      if (st === 'fly' && stt > 0.8) { st = 'dial'; }
      if (dialing) {
        dialT += dt;
        if (ctx.I.rep('up')) { cy = Math.max(0, cy - 1); ctx.sfx('move'); }
        if (ctx.I.rep('down')) { cy = Math.min(3, cy + 1); ctx.sfx('move'); }
        if (ctx.I.rep('left')) { cx = Math.max(0, cx - 1); ctx.sfx('move'); }
        if (ctx.I.rep('right')) { cx = Math.min(2, cx + 1); ctx.sfx('move'); }
        if (ctx.I.hit('a')) {
          const key = KEYS[cy][cx]; press = 0.12;
          if (/\d/.test(key)) { typed += key; ctx.sfx('dial'); } else ctx.sfx('miss');
          if (typed.length === 7) {
            const ok = typed === nums[k];
            res.push(ok); st = ok ? 'ring' : 'bad'; stt = 0; rings = 0;
            if (ok) { okN++; m.score += 600 + Math.round(Math.max(0, 9 - dialT) * 60); } else ctx.sfx('alarm', 0.5);
          }
        }
        if (ctx.I.hit('b') && typed.length) { typed = typed.slice(0, -1); ctx.sfx('back'); }
      }
      if (st === 'ring') { const n = Math.floor(stt / 0.7); if (n > rings && n <= 3) { rings = n; ctx.sfx('ring'); } }
      if ((st === 'ring' && stt > 2.2) || (st === 'bad' && stt > 1.6)) {
        k++; typed = ''; dialT = 0;
        if (k >= nums.length) return end();
        st = 'show'; stt = 0; cx = 1; cy = 1;
      }
      if (api.remain() <= 0) end();
    },
    draw(g) {
      // A street corner at night in the rain.
      sky(g, 0, 150, [P.ink, P.deep, P.navy, P.indigo]);
      drawStrip(g, skyline(301, 90, '#11111e', P.amber), 0, 56);
      rect(g, 0, 150, W, 74, '#121019');
      for (let y = 154; y < H; y += 5) { g.globalAlpha = 0.18; rect(g, 0, y, W, 1, P.cyan); g.globalAlpha = 1; }
      // Streetlight.
      rect(g, 238, 30, 3, 124, P.ink); rect(g, 222, 30, 18, 3, P.ink); ellipse(g, 222, 33, 4, 2, P.amber);
      g.globalAlpha = 0.12; poly(g, [[218, 34], [226, 34], [256, 154], [176, 154]], P.amber); g.globalAlpha = 1;
      // The payphone.
      g.drawImage(phoneBody(), 30, 30);
      // Display.
      const shown = (typed + '_______').slice(0, 7);
      rect(g, 50, 62, 72, 14, '#0c1f12');
      text(g, shown.slice(0, 3) + '-' + shown.slice(3), 86, 66, st === 'bad' ? P.red : P.lime, { align: 'center' });
      // Keypad with the cursor.
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const x = 52 + c * 24, y = 96 + r * 20, on = c === cx && r === cy && (st === 'dial' || st === 'fly');
        const down = on && press > 0;
        rect(g, x - 1, y - 1, 22, 17, P.ink);
        rect(g, x, y + (down ? 1 : 0), 20, 15, on ? P.amber : P.s3); rect(g, x, y + (down ? 1 : 0), 20, 1, on ? P.gold3 : P.s4); rect(g, x, y + 14, 20, 1, P.s1);
        text(g, KEYS[r][c], x + 10, y + 4 + (down ? 1 : 0), P.ink, { align: 'center' });
      }
      // Napkin: taped to the booth, then gone with the wind.
      if (st === 'show' || st === 'fly') {
        const f = st === 'fly' ? stt / 0.8 : 0;
        const nx = 146 + f * 140, ny = 64 - f * 50 + Math.sin(f * 12) * 6;
        drawNapkin(g, nx, ny, nums[k], NOTE[k], st === 'show' ? Math.max(0, 1 - stt / SHOW) : 0);
      }
      // Status.
      const say = st === 'show' ? 'REMEMBER IT...' : st === 'ring' ? ['RING...', 'RING... RING...', 'RING... RING... RING...', 'NOBODY PICKS UP.'][Math.min(3, Math.floor(stt / 0.7))] : st === 'bad' ? 'NOT IN SERVICE.' : 'DIAL IT FROM MEMORY';
      rect(g, 150, 160, 100, 30, P.ink);
      text(g, say, 200, 164, st === 'ring' ? P.cyan : st === 'bad' ? P.red : P.cream, { align: 'center' });
      text(g, `CALL ${Math.min(k + 1, 2)} OF 2`, 200, 176, P.s2, { align: 'center' });
      text(g, '◀▲▼▶ MOVE · Ⓐ DIAL · Ⓑ ERASE', W / 2, 212, P.s3, { align: 'center' });
      // Rain over everything.
      const r = rng(311);
      for (let i = 0; i < 70; i++) { const x = (r() * W + t * 30) % W, y = (r() * H + t * 190) % H; line(g, x, y, x - 1, y + 4, i % 3 ? P.s2 : P.s3); }
    },
    auto() {
      if (!(st === 'dial' || st === 'fly') || fc % 4) return [];
      const d = nums[k][typed.length];
      if (d == null) return [];
      let tx = 0, ty = 0;
      KEYS.forEach((row, r) => row.forEach((c, i) => { if (c === d) { tx = i; ty = r; } }));
      if (ty < cy) return ['up']; if (ty > cy) return ['down'];
      if (tx < cx) return ['left']; if (tx > cx) return ['right'];
      return ['a'];
    },
  };
  function end() {
    while (res.length < 2) res.push(false);
    const pass = okN >= 1;
    m.over = { pass, score: m.score, msg: pass ? 'IT RANG AND RANG. NOBODY ANSWERED.' : 'WRONG NUMBER. WRONG NUMBER.' };
  }
  return m;
}
function phoneBody() {
  return bake('hc-phone', 112, 170, g => {
    // Steel box with a bevel, a sign plate, a coin slot, a handset on its hook.
    for (let y = 0; y < 170; y++) for (let x = 0; x < 112; x++) { const v = 0.35 + (1 - x / 112) * 0.4 - (y > 160 ? 0.2 : 0); g.fillStyle = mix(P.s1, P.s4, Math.max(0, Math.min(1, v + ((x + y) % 4 === 0 ? 0.05 : 0)))); g.fillRect(x, y, 1, 1); }
    rect(g, 0, 0, 112, 2, P.white); rect(g, 0, 0, 2, 170, P.s4); rect(g, 110, 0, 2, 170, P.s1);
    rect(g, 18, 6, 76, 14, '#1d4fa0'); rect(g, 18, 6, 76, 1, '#6f8cc4');
    text(g, 'TELEPHONE', 56, 10, P.white, { align: 'center' });
    rect(g, 17, 29, 78, 20, P.s1);
    rect(g, 98, 40, 6, 16, P.ink); rect(g, 99, 41, 4, 14, P.s0);
    rect(g, 18, 140, 76, 18, P.s1); rect(g, 20, 142, 72, 3, P.ink);
    // Handset hanging on the left edge.
    blob(g, [{ x: 8, y: 70, rx: 6, ry: 26, h: 6, ey: 3 }], [P.ink, P.s0, P.s1, P.s2, P.s3]);
    for (let y = 98; y < 150; y += 3) { px(g, 6 + ((y / 3) % 2) * 3, y, P.ink); px(g, 7 + ((y / 3) % 2) * 3, y + 1, P.s0); }
    outline(g.canvas);
  });
}
function drawNapkin(g, x, y, num, note, k) {
  x = Math.round(x); y = Math.round(y);
  for (let i = 0; i < 104; i += 4) { ellipse(g, x + i + 2, y, 3, 2, P.white); ellipse(g, x + i + 2, y + 62, 3, 2, P.white); }
  rect(g, x, y, 106, 62, P.white); rect(g, x, y, 106, 1, P.s4);
  ring(g, x + 84, y + 44, 12, '#c9a07a'); ring(g, x + 84, y + 44, 11, '#e0c0a0');
  rect(g, x + 43, y - 4, 20, 6, '#d8d0a0');   // tape
  text(g, note, x + 53, y + 10, P.magenta, { align: 'center' });
  const s = num.slice(0, 3) + '-' + num.slice(3);
  let cx = x + 53 - Math.round(measure(s, 2) / 2);
  for (let i = 0; i < s.length; i++) { text(g, s[i], cx, y + 26 + ((i * 7) % 3) - 1, '#2c4373', { scale: 2 }); cx += measure(s[i], 2) + 2; }
  if (k > 0) { rect(g, x + 8, y + 52, 90, 3, P.s3); rect(g, x + 8, y + 52, Math.round(90 * k), 3, P.amber); }
}

// ======================================================================= IV. ROCK AND ROLL GIRLFRIEND
// The drum fill. Snare (A) and kick (B) notes ride two lanes into the ring at 208 bpm,
// judged against the music clock at the moment the key went down.
const WIN = { perfect: 0.15, great: 0.26, ok: 0.4 };
function drumsMove(ctx, api) {
  const { parts, pops } = api.fx;
  const notes = [];
  const add = (bar, beat, b) => notes.push({ beat: bar * 4 + beat, b, hit: null });
  for (const bar of [1, 2, 3, 6, 7, 8, 9, 12, 13, 14, 15]) { add(bar, 0, 'b'); add(bar, 1, 'a'); add(bar, 2, 'b'); add(bar, 3, 'a'); if (bar % 6 === 2) add(bar, 2.5, 'b'); }
  for (const bar of [4, 10]) for (let i = 0; i < 4; i++) add(bar, i, 'a');
  for (const bar of [5, 11]) for (let i = 0; i < 8; i++) add(bar, i / 2, 'a');
  notes.sort((a, b) => a.beat - b.beat);
  const END = 64;
  const HITX = 40, LA = 168, LB = 192, PXB = 34;
  let t = 0, combo = 0, best = 0, hitA = 0, hitB = 0, judge = null, ringT = 0;
  const tally = { perfect: 0, great: 0, ok: 0, miss: 0 };
  const botDone = new Set();
  const JS = scaleUp(JESUS[0], 2);
  function doJudge(n, kind) {
    n.hit = kind; tally[kind]++;
    if (kind === 'miss') { combo = 0; }
    else {
      combo++; best = Math.max(best, combo);
      m.score += { perfect: 20, great: 14, ok: 6 }[kind] + Math.min(combo, 20);
      parts.burst(HITX, n.b === 'a' ? LA : LB, kind === 'perfect' ? 10 : 5, [n.b === 'a' ? P.red : P.cyan, P.white], 60, 0.4);
      ringT = 1;
    }
    judge = { s: kind.toUpperCase(), c: { perfect: P.amber, great: P.cyan, ok: P.lime, miss: P.red }[kind], t: 0.4 };
  }
  const m = {
    over: null, score: 0,
    update(dt) {
      t += dt; hitA = Math.max(0, hitA - dt * 6); hitB = Math.max(0, hitB - dt * 6); ringT = Math.max(0, ringT - dt * 5);
      if (judge && (judge.t -= dt) <= 0) judge = null;
      if (m.over) return;
      const b = ctx.beat();
      for (const btn of ['a', 'b']) {
        if (!ctx.I.hit(btn)) continue;
        if (btn === 'a') { hitA = 1; ctx.sfx('snare'); } else { hitB = 1; ctx.sfx('kick'); }
        const pb = ctx.pressBeat(btn);
        let bn = null, bd = 9;
        for (const n of notes) { if (n.hit || n.b !== btn) continue; const d = Math.abs(pb - n.beat); if (d < bd) { bd = d; bn = n; } }
        if (bn && bd <= WIN.ok) doJudge(bn, bd <= WIN.perfect ? 'perfect' : bd <= WIN.great ? 'great' : 'ok');
      }
      for (const n of notes) if (!n.hit && b > n.beat + WIN.ok) doJudge(n, 'miss');
      if (b > END + 0.5 || api.remain() <= 0) {
        const hits = tally.perfect + tally.great + tally.ok, pct = hits / notes.length, pass = pct >= 0.6;
        if (pass) m.score += 300;
        m.over = { pass, score: m.score, msg: `${Math.round(pct * 100)}% ON THE BEAT. BEST COMBO ${best}.` };
      }
    },
    draw(g) {
      const b = ctx.beat();
      // A club stage: brick, lights, the kit.
      rect(g, 0, 0, W, 150, '#1a1012');
      for (let y = 24; y < 150; y += 6) for (let x = (y / 6 % 2) * 6; x < W; x += 12) rect(g, x, y, 11, 5, '#24161a');
      const cols = [P.red, P.magenta, P.amber];
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + Math.sin(t * (1.2 + i * 0.3) + i) * 0.5, x = 50 + i * 78;
        g.globalAlpha = 0.12 + ((b % 1) < 0.15 ? 0.08 : 0);
        poly(g, [[x, 24], [x + Math.cos(a) * 130 - Math.sin(a) * 18, 24 + Math.sin(a) * 130 + Math.cos(a) * 18], [x + Math.cos(a) * 130 + Math.sin(a) * 18, 24 + Math.sin(a) * 130 - Math.cos(a) * 18]], cols[i]);
        g.globalAlpha = 1;
      }
      rect(g, 0, 132, W, 18, P.brown1); rect(g, 0, 132, W, 2, P.brown3);
      // The drummer behind the kit, sticks flying.
      const bob = Math.round(Math.abs(Math.sin(b * Math.PI)) * 2);
      g.drawImage(JS, 112, 58 - bob);
      const lsx = 116, lsy = 84 - bob, rsx = 140, rsy = 84 - bob;
      if (hitA > 0) line(g, lsx, lsy, 96, 104, P.cream); else line(g, lsx, lsy, 100, 70, P.cream);
      line(g, rsx, rsy, hitB > 0 ? 160 : 166, hitB > 0 ? 74 : 66, P.cream);
      g.drawImage(drumKit(), 64, 64);
      // Hit flashes: the snare and the kick head.
      if (hitA > 0) { g.globalAlpha = hitA; ellipse(g, 92, 106, 14, 4, P.white); g.globalAlpha = 1; }
      if (hitB > 0) { g.globalAlpha = hitB * 0.7; ellipse(g, 128, 116, 22, 22, P.white); g.globalAlpha = 1; }
      // Lanes.
      rect(g, 0, 150, W, 74, P.ink); rect(g, 0, 150, W, 1, P.s1);
      for (const [y, c, lab] of [[LA, '#2a1418', 'Ⓐ'], [LB, '#122230', 'Ⓑ']]) {
        rect(g, 0, y - 10, W, 20, c);
        text(g, lab, 6, y - 3, y === LA ? P.red : P.cyan);
      }
      for (let k = Math.floor(b) - 1; k <= b + 7; k++) {
        const x = Math.round(HITX + (k - b) * PXB);
        if (x < 18 || x > W) continue;
        rect(g, x, LA - 10, 1, 46, k % 4 === 0 ? P.s2 : P.s0);
      }
      const pulse = (b % 1) < 0.15 ? 1 : 0;
      for (const [y, c] of [[LA, P.red], [LB, P.cyan]]) { ring(g, HITX + 0.5, y + 0.5, 10 + pulse + ringT * 2, P.white, 2); ring(g, HITX + 0.5, y + 0.5, 7, c); }
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];
        if (n.hit && n.hit !== 'miss') continue;
        const x = HITX + (n.beat - b) * PXB;
        if (x < -10 || x > W + 10) continue;
        const y = n.b === 'a' ? LA : LB, c = n.hit === 'miss' ? P.s1 : n.b === 'a' ? P.red : P.cyan;
        ellipse(g, x, y, 8, 8, P.ink); ellipse(g, x, y, 7, 7, c); ellipse(g, x - 1, y - 1, 4, 3, mix(c, P.white, 0.35));
        text(g, n.b === 'a' ? 'A' : 'B', x, y - 3, P.ink, { align: 'center' });
      }
      if (judge) text(g, judge.s, HITX + 16, 154, judge.c, { shadow: P.ink });
      const hits = tally.perfect + tally.great + tally.ok, seen = hits + tally.miss;
      text(g, combo > 2 ? 'COMBO ' + combo : '', 8, 210, P.amber);
      text(g, `HITS ${seen ? Math.round(hits / seen * 100) : 100}%  NEED 60%`, 248, 210, P.s3, { align: 'right' });
      if (b < 4) text(g, 'GET READY: Ⓐ SNARE  Ⓑ KICK', W / 2, 30, P.cream, { align: 'center', shadow: P.ink });
    },
    auto() {
      const b = ctx.beat(), out = [];
      for (const n of notes) {
        if (n.hit || botDone.has(n)) continue;
        if (b >= n.beat - 0.02 && b < n.beat + 0.15 && !out.includes(n.b)) { out.push(n.b); botDone.add(n); }
        if (n.beat > b + 1) break;
      }
      return out;
    },
  };
  return m;
}
function drumKit() {
  return bake('hc-kit', 128, 72, g => {
    // Stands.
    line(g, 18, 18, 18, 70, P.s2); line(g, 110, 8, 110, 70, P.s2); line(g, 96, 40, 96, 70, P.s2);
    // Hi-hat and crash.
    ellipse(g, 18, 18, 14, 3, P.gold1); ellipse(g, 18, 17, 14, 2, P.gold2); ellipse(g, 18, 22, 14, 3, P.gold1);
    ellipse(g, 110, 8, 16, 3, P.gold1); ellipse(g, 110, 7, 16, 2, P.gold3);
    // Rack toms.
    for (const x of [48, 80]) { blob(g, [{ x, y: 30, rx: 10, ry: 9, h: 8 }], RAMP.red, { rim: P.pink }); ellipse(g, x, 23, 9, 3, P.s4); }
    // Snare.
    rect(g, 16, 42, 26, 10, P.s3); rect(g, 16, 42, 26, 1, P.white); for (let x = 18; x < 42; x += 4) rect(g, x, 44, 1, 8, P.s1);
    ellipse(g, 29, 42, 13, 3, P.s4);
    // Floor tom.
    blob(g, [{ x: 104, y: 52, rx: 13, ry: 14, h: 10, ey: 3 }], RAMP.red, { rim: P.pink }); ellipse(g, 104, 40, 12, 3, P.s4);
    // Kick drum: red shell, white head, a lightning bolt.
    blob(g, [{ x: 64, y: 50, rx: 24, ry: 22, h: 14 }], RAMP.red, { rim: P.pink });
    ellipse(g, 64, 50, 19, 18, P.cream); ellipse(g, 62, 48, 15, 14, P.white);
    poly(g, [[66, 36], [56, 52], [63, 51], [58, 64], [72, 46], [65, 47], [70, 36]], P.ink);
    for (const a of [0.4, 1.2, 2, 2.8, 3.6, 4.4, 5.2, 6]) px(g, 64 + Math.cos(a) * 22, 50 + Math.sin(a) * 20, P.s4);
    outline(g.canvas);
  });
}

// ======================================================================= V. WE'RE COMING HOME AGAIN
// The drive home. A scanline road into the sunrise: steer around slow cars and potholes and
// reach the Jingletown city limit before the song ends. Three crashes and the car gives up.
const HOR = 100, SPAN = H - HOR, ZK = 480, VMAX = 62, GOAL = 1320;
function carSprite(ramp, rim) {
  return bake('hc-car:' + ramp[2], 52, 32, g => {
    blob(g, [{ x: 26, y: 21, rx: 24, ry: 10, h: 9, ey: 4 }, { x: 26, y: 11, rx: 17, ry: 9, h: 9 }], ramp, { rim });
    poly(g, [[13, 5], [39, 5], [43, 15], [9, 15]], '#1b2136'); line(g, 15, 7, 21, 7, P.s3);
    rect(g, 3, 18, 8, 4, P.red); rect(g, 41, 18, 8, 4, P.red); px(g, 4, 18, P.pink); px(g, 42, 18, P.pink);
    rect(g, 19, 20, 14, 6, P.cream); for (let i = 0; i < 4; i++) rect(g, 21 + i * 3, 22, 2, 2, P.navy);
    rect(g, 2, 26, 48, 2, P.s1);
    rect(g, 4, 27, 9, 5, P.ink); rect(g, 39, 27, 9, 5, P.ink);
    outline(g.canvas);
  });
}
function signSprite() {
  return bake('hc-sign', 64, 52, g => {
    rect(g, 10, 30, 3, 22, P.s2); rect(g, 51, 30, 3, 22, P.s2);
    rect(g, 0, 0, 64, 32, P.white); rect(g, 2, 2, 60, 28, P.forest);
    text(g, 'JINGLETOWN', 32, 6, P.white, { align: 'center' });
    text(g, 'CITY LIMIT', 32, 17, P.cream, { align: 'center' });
  });
}
function driveMove(ctx, api) {
  const { parts, pops } = api.fx;
  const R = ctx.rng;
  const ME = carSprite([P.ink, P.brown0, P.brown1, P.brown2, P.tan], P.amber);   // the family's old wood-panel wagon, borrowed back
  const THEM = [carSprite(RAMP.sea, P.ice), carSprite(RAMP.gold, P.cream), carSprite([P.s0, P.s1, P.s2, P.s3, P.s4], P.white), carSprite(RAMP.leaf, P.lime)];
  const SIGN = signSprite();
  let pos = 0, v = 0, px0 = 0, t = 0, crashes = 0, invuln = 0, spawnT = 2.2, holeT = 3.5, bg = 0, arrived = -1, steerVis = 0, lastLane = 9;
  const objs = [];
  const curve = s => (Math.sin(s / 170) * 0.85 + Math.sin(s / 61) * 0.25) * Math.min(1, s / 120);
  const hw = d => 6 + (d / SPAN) * 118;
  const xc = (d, cv) => 128 + cv * (1 - d / SPAN) ** 2 * 100 - px0 * hw(d);
  const m = {
    over: null, score: 0,
    update(dt) {
      t += dt; invuln = Math.max(0, invuln - dt);
      const cv = curve(pos);
      if (arrived >= 0) { arrived += dt; pos += v * dt; v = Math.max(0, v - 40 * dt); return; }
      if (m.over) { v = Math.max(0, v - 50 * dt); pos += v * dt; return; }
      // Speed: up to VMAX on the road, slow on the shoulder.
      const off = Math.abs(px0) > 1.05;
      v += ((off ? 22 : VMAX) - v) * (off ? 2.5 : 0.9) * dt;
      // Steering against the pull of the curves.
      let steer = 0;
      if (ctx.I.down('left')) steer -= 1;
      if (ctx.I.down('right')) steer += 1;
      steerVis += (steer - steerVis) * Math.min(1, dt * 10);
      px0 += steer * 1.5 * dt * (0.4 + v / VMAX * 0.6);
      px0 += cv * (v / VMAX) * 0.6 * dt;
      px0 = Math.max(-1.6, Math.min(1.6, px0));
      if (off && Math.random() < 0.5) parts.burst(128 + (Math.random() - 0.5) * 40, 220, 1, [P.forest, P.green, P.brown2], 40, 0.4);
      pos += v * dt; bg += cv * v * dt * 0.05;
      // Traffic and potholes, one at a time so there is always a way through.
      spawnT -= dt; holeT -= dt;
      if (spawnT <= 0 && pos < GOAL - 260) {
        let lane = [-0.55, 0, 0.55][R() * 3 | 0];
        if (lane === lastLane && R() < 0.6) lane = [-0.55, 0, 0.55][R() * 3 | 0];
        lastLane = lane;
        objs.push({ z: pos + ZK - 40, x: lane, sp: 18 + R() * 14, kind: 'car', spr: THEM[R() * THEM.length | 0] });
        spawnT = 1.25 + R() * 0.6;
        holeT = Math.max(holeT, 0.6);
      }
      if (holeT <= 0 && pos < GOAL - 260) { objs.push({ z: pos + ZK - 40, x: (R() * 1.4 - 0.7), sp: 0, kind: 'hole' }); holeT = 2.2 + R() * 1.5; spawnT = Math.max(spawnT, 0.6); }
      for (const o of objs) o.z += o.sp * dt;
      for (let i = objs.length - 1; i >= 0; i--) {
        const o = objs[i], rz = o.z - pos;
        if (rz < -6) { objs.splice(i, 1); continue; }
        if (!o.hit && invuln <= 0 && rz > 0 && rz < 5.5 && Math.abs(o.x - px0) < (o.kind === 'car' ? 0.36 : 0.26)) {
          o.hit = true; crashes++; invuln = 1.1; v *= o.kind === 'car' ? 0.25 : 0.55;
          ctx.shake(4); ctx.sfx(o.kind === 'car' ? 'boom' : 'skid'); if (o.kind === 'car') ctx.sfx('honk');
          pops.add(o.kind === 'car' ? 'CRASH!' : 'POTHOLE!', 128, 170, P.red);
          parts.burst(128, 200, 14, [P.s3, P.s2, P.amber], 70, 0.6);
          if (crashes >= 3) { m.over = { pass: false, score: Math.round(pos / GOAL * 400), msg: 'THE CAR GAVE UP. SO CLOSE.' }; return; }
        }
      }
      const rem = api.remain();
      m.score = Math.round(pos / GOAL * 300);
      if (pos >= GOAL) {
        arrived = 0; ctx.flash(0.5); ctx.sfx('crowd');
        const sc = 900 + Math.round(Math.max(0, rem) * 50) - crashes * 120;
        m.score = sc;
        m.over = { pass: true, score: sc, msg: crashes ? 'HOME. A LITTLE DENTED.' : 'HOME. NOT A SCRATCH.' };
      } else if (rem <= 0) m.over = { pass: false, score: Math.round(pos / GOAL * 400), msg: 'THE SUN CAME UP WITHOUT YOU.' };
    },
    draw(g) {
      const prog = Math.min(1, pos / GOAL), cv = curve(pos);
      // Sunrise.
      sky(g, 0, HOR + 1, [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber]);
      stars(g, t, { n: 16, seed: 501, y0: 24, y1: 50, cols: [P.s2, P.s3] });
      const sy = HOR + 14 - prog * 26;
      for (let y = -20; y < 20; y++) { if (sy + y > HOR) break; if (y > 2 && (y % 5) < (y - 2) / 5) continue; const hw2 = Math.sqrt(400 - y * y); rect(g, 128 - bg * 0.5 - hw2, sy + y, hw2 * 2, 1, y < 0 ? P.amber : P.cream); }
      // Hills, then Jingletown on the horizon as you get close.
      const hb = ((bg * 0.6) % 512 + 512) % 512;
      g.fillStyle = P.violet;
      for (let x = 0; x < W; x++) { const hgt = 10 + Math.sin((x + hb) * 0.03) * 6 + Math.sin((x + hb) * 0.011) * 5; g.fillRect(x, HOR - hgt, 1, hgt); }
      if (prog > 0.45) { g.globalAlpha = Math.min(1, (prog - 0.45) * 3); drawStrip(g, houses(77, 26, P.indigo, P.amber, { dark: 0.4 }), bg, HOR - 26); g.globalAlpha = 1; }
      // The road, scanline by scanline.
      for (let y = HOR + 1; y < H; y++) {
        const d = y - HOR, far = d < 20, band = Math.floor(pos * 0.16 + 900 / d) % 2, w = hw(d), c = xc(d, cv);
        g.fillStyle = far ? '#2b5622' : band ? '#33652a' : '#244a1c'; g.fillRect(0, y, W, 1);
        const rw = w * 0.14;
        g.fillStyle = far ? '#c07070' : band ? P.red : P.cream; g.fillRect(Math.round(c - w - rw), y, Math.round(w * 2 + rw * 2), 1);
        g.fillStyle = far ? '#42424b' : band ? '#46464f' : '#3e3e47'; g.fillRect(Math.round(c - w), y, Math.round(w * 2), 1);
        if (band && !far) { g.fillStyle = P.cream; g.fillRect(Math.round(c - w * 0.03), y, Math.max(1, Math.round(w * 0.06)), 1); }
      }
      // Objects, far to near.
      const vis = objs.map(o => ({ o, rz: o.z - pos })).filter(e => e.rz > 1 && e.rz < ZK).sort((a, b) => b.rz - a.rz);
      const signRz = GOAL - pos;
      const drawAt = (rz, x, img, wk) => {
        const d = ZK / rz, y = HOR + d, s = d / SPAN, X = xc(d, cv) + x * hw(d);
        const w = Math.max(2, Math.round(img.width * s * wk)), h = Math.max(1, Math.round(img.height * s * wk));
        g.drawImage(img, Math.round(X - w / 2), Math.round(y - h), w, h);
      };
      if (signRz > 1 && signRz < ZK) drawAt(signRz, 1.45, SIGN, 1.6);
      for (const { o, rz } of vis) {
        if (o.kind === 'car') drawAt(rz, o.x, o.spr, 1.7);
        else { const d = ZK / rz, s = d / SPAN, X = xc(d, cv) + o.x * hw(d); ellipse(g, X, HOR + d, 14 * s + 1, 3.5 * s + 0.5, P.ink); ellipse(g, X, HOR + d - 1 * s, 10 * s, 2 * s, '#1c1c24'); }
      }
      // Your car.
      if (!(invuln > 0 && (t * 12 | 0) % 2)) {
        const bob = Math.round(Math.sin(t * 20) * (v > 10 ? 0.6 : 0));
        const cx = 128 + Math.round(steerVis * 4) + (arrived >= 0 ? 0 : 0), cy = H - 6 + bob;
        g.globalAlpha = 0.4; ellipse(g, cx, cy, 30, 4, P.ink); g.globalAlpha = 1;
        g.drawImage(ME, 0, 0, 52, 32, cx - 39, cy - 46, 78, 48);
        if (crashes > 0 && (t * 6 | 0) % 3 === 0) parts.burst(cx + 20, cy - 30, 1, [P.s2, P.s3], 20, 0.8, -40);
      }
      // HUD: distance to home, crashes left.
      const x0 = 40, x1 = 216;
      rect(g, x0 - 1, 28, x1 - x0 + 2, 6, P.ink); rect(g, x0, 29, Math.round((x1 - x0) * prog), 4, P.amber); rect(g, x0, 29, Math.round((x1 - x0) * prog), 1, P.gold3);
      text(g, 'CITY', x0 - 3, 28, P.s3, { align: 'right' }); text(g, 'HOME', x1 + 3, 28, P.amber);
      text(g, 'DENTS ' + '■'.repeat(crashes) + '·'.repeat(Math.max(0, 3 - crashes)), 8, 38, crashes >= 2 ? P.red : P.s3);
      text(g, Math.round(v * 1.6) + ' MPH', 248, 38, P.cream, { align: 'right' });
      if (arrived >= 0) text(g, 'WELCOME HOME', W / 2, 60, P.amber, { align: 'center', scale: 2, shadow: P.ink });
    },
    auto() {
      // Pick the lane with the least trouble coming, then steer for it.
      if (m.over) return [];
      let best = 0, bestD = 1e9;
      for (const lane of [-0.55, 0, 0.55]) {
        let danger = Math.abs(lane - px0) * 0.4 + Math.abs(lane) * 0.1;
        for (const o of objs) { const rz = o.z - pos; if (rz < 0 || rz > 120) continue; if (Math.abs(o.x - lane) < 0.42) danger += 60 / (rz + 4); }
        if (danger < bestD) { bestD = danger; best = lane; }
      }
      if (px0 < best - 0.07) return ['right'];
      if (px0 > best + 0.07) return ['left'];
      return [];
    },
  };
  return m;
}

export const MAKERS = { jimmy: jimmyMove, office: officeMove, phone: phoneMove, drums: drumsMove, drive: driveMove };
