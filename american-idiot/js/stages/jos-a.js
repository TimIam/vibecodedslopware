// Track 2, movements I-III: the soda fountain, the freeway, the bedroom.
// Each movement is make(ctx, R, cap) -> { done, pass, score, update(dt), draw(g), auto() }.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, outline, flipX, bake, mix, rampAt, tvFlicker } from '../gfx.js';
import { text } from '../font.js';
import { blob, JESUS } from '../art.js';
import { Particles, Pops } from '../hud.js';

// ----------------------------------------------------------------- shared bits
export function timeBar(g, x, y, w, f, col = P.amber) {
  rect(g, x - 1, y - 1, w + 2, 5, P.ink); rect(g, x, y, w, 3, P.s0);
  rect(g, x, y, Math.round(w * Math.max(0, Math.min(1, f))), 3, f < 0.25 ? P.red : col);
}
export function hudStrip(g, l1, l2 = '') {
  rect(g, 0, 204, W, 20, P.ink); rect(g, 0, 204, W, 1, P.s1);
  text(g, l1, W / 2, l2 ? 206 : 211, P.s3, { align: 'center' });
  if (l2) text(g, l2, W / 2, 215, P.s2, { align: 'center' });
}
// Bake a painter and give it the 1px ink outline.
const bakeO = (key, w, h, paint) => bake(key, w, h, (g, c) => { paint(g); outline(c); });
// A bot helper: buttons must be released for a frame between presses to count as new hits.
export function tapper() {
  let gap = false;
  return b => { if (gap) { gap = false; return []; } gap = true; return [b]; };
}

// ================================================================= I. THE SODA FOUNTAIN
const COLA = ['#1c0a06', '#3a1a0c', '#5e2c14', '#8a4a22', '#b87a44'];
const RATES = [0.34, 0.45, 0.56];
const CX = 128, CT = 104, CB = 176, TW = 30, BW = 22;
const hw = y => BW + (TW - BW) * (CB - y) / (CB - CT);
const yAt = f => CB - 3 - f * (CB - CT - 6);

function martBg() {
  return bake('jos:mart', W, H, g => {
    rect(g, 0, 0, W, H, '#221e2c');
    for (let y = 22; y < 186; y += 9) for (let x = ((y / 9) & 1) * 4; x < W; x += 9) rect(g, x, y, 8, 8, '#2a2636');
    // Shelves of junk food either side.
    for (const x0 of [0, 200]) for (let s = 0; s < 5; s++) {
      const y = 30 + s * 30;
      rect(g, x0, y + 18, 56, 3, P.s2); rect(g, x0, y + 21, 56, 1, P.s0);
      for (let k = 0; k < 7; k++) {
        const c = [P.red, P.cyan, P.amber, P.lime, P.magenta, P.orange, P.white][(k * 3 + s + x0) % 7], h = 8 + ((k * 7 + s * 3) % 7);
        rect(g, x0 + 2 + k * 8, y + 18 - h, 6, h, c); rect(g, x0 + 2 + k * 8, y + 18 - h, 6, 1, mix(c, P.white, 0.5)); rect(g, x0 + 7 + k * 8, y + 19 - h, 1, h - 1, mix(c, P.ink, 0.4));
      }
    }
    // The fountain: a big red cabinet, a recess underneath where the cup stands.
    for (let x = 62; x < 194; x++) {
      const v = 0.22 + 0.62 * (1 - Math.abs(x - 112) / 84);
      for (let y = 20; y < 98; y++) { g.fillStyle = rampAt(RAMP.red, v - (y > 90 ? 0.22 : 0), x, y); g.fillRect(x, y, 1, 1); }
      if (x < 70 || x >= 186) for (let y = 98; y < 178; y++) { g.fillStyle = rampAt(RAMP.red, v - 0.25, x, y); g.fillRect(x, y, 1, 1); }
    }
    rect(g, 70, 98, 116, 80, '#120e16'); rect(g, 70, 98, 116, 3, P.ink);
    rect(g, 62, 20, 132, 8, P.ink); rect(g, 62, 28, 132, 1, P.s1); text(g, 'FIZZ-O-MATIC 3000', 128, 21, P.s3, { align: 'center' });
    rect(g, 84, 32, 88, 30, P.ink); rect(g, 86, 34, 84, 26, P.cream); rect(g, 86, 34, 84, 2, P.white);
    text(g, 'FIZZ', 128, 36, P.red, { align: 'center', scale: 2, shadow: P.blood });
    text(g, 'ICE COLD', 128, 52, P.blood, { align: 'center' });
    for (let i = 0; i < 3; i++) { const bx = 92 + i * 36; rect(g, bx - 9, 66, 18, 11, P.ink); rect(g, bx - 8, 67, 16, 9, [P.brown2, P.orange, P.lime][i]); rect(g, bx - 8, 67, 16, 2, mix([P.brown2, P.orange, P.lime][i], P.white, 0.5)); }
    for (let i = 0; i < 3; i++) { const sx = 92 + i * 36; rect(g, sx - 4, 82, 8, 13, P.s1); rect(g, sx - 4, 82, 2, 13, P.s3); rect(g, sx - 2, 95, 4, 3, P.s2); }
    // Drip tray and the counter.
    rect(g, 70, 176, 116, 8, P.s1); for (let x = 72; x < 184; x += 3) rect(g, x, 177, 1, 6, P.s0);
    rect(g, 0, 184, W, 20, '#3a3442'); rect(g, 0, 184, W, 2, P.s3); for (let x = 0; x < W; x += 32) rect(g, x, 188, 1, 16, '#2a2632');
    // The fluorescent tube, last so it glows over everything.
    rect(g, 30, 13, 196, 3, P.white); rect(g, 30, 16, 196, 1, P.s3);
    g.globalAlpha = 0.06; poly(g, [[30, 17], [226, 17], [256, 120], [0, 120]], P.ice); g.globalAlpha = 1;
  });
}

export function soda(ctx, R, cap) {
  const parts = Particles(), pops = Pops(), tap = tapper();
  const cups = [];
  let c = 0, L = 0, foam = 0, st = 'wait', t = 0, mid = 0, band = [0, 0], carry = 0, risen = 0, label = '', lcol = P.cream, T = 0, spill = false;
  const rate = () => RATES[c];
  const newCup = () => { mid = 0.6 + R() * 0.2; band = [mid - 0.06, mid + 0.06]; L = 0; foam = 0; st = 'wait'; t = 0; risen = 0; spill = false; carry = 0.045 + rate() * 0.12; };
  newCup();
  const judge = lab => {
    const good = lab === 'PERFECT!' || lab === 'GOOD';
    cups.push(lab === 'PERFECT!' ? 'p' : good ? 'g' : 'x');
    if (good) { const s = lab === 'PERFECT!' ? 600 : 400; m.score += s; pops.add('+' + s, CX, yAt(L + foam) - 10, P.amber); ctx.sfx(lab === 'PERFECT!' ? 'perfect' : 'good'); }
    else ctx.sfx('miss');
    label = lab; lcol = lab === 'PERFECT!' ? P.amber : good ? P.lime : lab === 'OVERFLOW!' ? P.red : P.s3;
    st = 'judge'; t = 0;
  };
  const m = {
    done: false, pass: false, score: 0,
    update(dt) {
      T += dt; t += dt;
      parts.update(dt); pops.update(dt);
      if (m.done) return;
      if (st === 'wait') {
        if (ctx.I.down('a')) { st = 'pour'; t = 0; }
        else if (t > 6) judge('TOO SLOW');
      } else if (st === 'pour') {
        L += rate() * dt; foam = Math.min(0.07, foam + dt * 0.2);
        if (Math.random() < 0.6) parts.burst(CX + (Math.random() - 0.5) * 6, yAt(L + foam), 1, [P.cream, COLA[3]], 30, 0.25, 160);
        if (L + foam > 1) { spill = true; ctx.shake(2); parts.burst(CX - TW, CT, 10, [COLA[2], P.cream], 50, 0.8, 200); parts.burst(CX + TW, CT, 10, [COLA[2], P.cream], 50, 0.8, 200); judge('OVERFLOW!'); }
        else if (!ctx.I.down('a')) { st = 'settle'; t = 0; ctx.sfx('flip'); }
      } else if (st === 'settle') {
        // The foam keeps climbing after you let go.
        const k = Math.min(1, t / 0.5), want = carry * (1 - (1 - k) ** 2);
        foam += want - risen; risen = want;
        if (L + foam > 1) { spill = true; parts.burst(CX, CT, 12, [P.cream, P.white], 40, 0.8, 200); judge('OVERFLOW!'); }
        else if (t > 0.75) { const top = L + foam; judge(top < band[0] ? 'SHORT' : top > band[1] ? 'TOO MUCH' : Math.abs(top - mid) < 0.022 ? 'PERFECT!' : 'GOOD'); }
      } else if (st === 'judge' && t > 1.0) {
        c++;
        if (c >= 3) { m.done = true; m.pass = cups.filter(x => x !== 'x').length >= 2; }
        else newCup();
      }
      if (!m.done && T >= cap) { m.done = true; m.pass = cups.filter(x => x !== 'x').length >= 2; }
    },
    draw(g) {
      g.drawImage(martBg(), 0, 0);
      const lv = spill ? 1 - foam : L, top = Math.min(1, lv + foam);
      // The clear plastic cup: back wall first, then the drink, then the front.
      g.globalAlpha = 0.16; for (let y = CT; y < CB; y++) rect(g, CX - hw(y), y, hw(y) * 2, 1, P.s4); g.globalAlpha = 1;
      if (st === 'pour') {
        rect(g, CX - 1, 98, 3, yAt(top) - 98, COLA[2]); rect(g, CX - 1, 98, 1, yAt(top) - 98, COLA[4]);
      }
      const yl = Math.round(yAt(lv)), yf = Math.round(yAt(top));
      for (let y = yl; y < CB - 1; y++) {
        const w = hw(y) - 2, d = (y - yl) / Math.max(1, CB - yl);
        rect(g, CX - w, y, w * 2, 1, d > 0.55 && (y & 1) ? COLA[1] : COLA[2]);
        rect(g, CX - w + 2, y, 3, 1, COLA[3]); rect(g, CX + w - 4, y, 3, 1, COLA[1]);
        if (((y * 13 + Math.floor(T * 9)) % 17) === 0) px(g, CX - w + 6 + ((y * 7) % Math.max(1, (w * 2 - 10) | 0)), y, COLA[4]);
      }
      for (let y = yf; y < yl; y++) {
        const w = hw(y) - 2;
        rect(g, CX - w, y, w * 2, 1, (y - yf) % 3 === 2 ? P.s4 : P.cream);
        if (y === yf) for (let x = -w; x < w; x += 3) px(g, CX + x + (y & 1), y - 1, P.white);
      }
      // Fill band: dashed lines across and a bracket on the left.
      const yh = Math.round(yAt(band[1])), ylo = Math.round(yAt(band[0])), ym = Math.round(yAt(mid));
      for (const yy of [yh, ylo]) for (let x = -hw(yy) + 2; x < hw(yy) - 2; x += 4) rect(g, CX + x, yy, 2, 1, P.red);
      const bx = CX - hw(yh) - 8;
      rect(g, bx, yh, 1, ylo - yh + 1, P.red); rect(g, bx, yh, 5, 1, P.red); rect(g, bx, ylo, 5, 1, P.red);
      text(g, 'FILL', bx - 22, ym - 3, P.red, { shadow: P.ink });
      // Cup front: edges, rim, the printed band and a glass glint.
      line(g, CX - TW, CT, CX - BW, CB, P.s4); line(g, CX + TW, CT, CX + BW, CB, P.s2);
      rect(g, CX - BW, CB - 1, BW * 2 + 1, 1, P.s3);
      rect(g, CX - TW - 1, CT - 1, TW * 2 + 3, 2, P.white); rect(g, CX - TW, CT + 1, TW * 2 + 1, 1, P.s3);
      g.globalAlpha = 0.75;
      for (const yy of [152, 153, 165, 166]) rect(g, CX - hw(yy) + 1, yy, hw(yy) * 2 - 1, 1, P.red);
      text(g, 'MEGA SIP', CX, 156, P.white, { align: 'center' });
      g.globalAlpha = 0.35; for (let y = CT + 4; y < CB - 6; y++) px(g, CX - hw(y) + 4, y, P.white);
      g.globalAlpha = 1;
      if (spill) for (let y = CT; y < CT + 22; y++) { px(g, CX - TW - 1 - ((y * 3) % 2), y, COLA[2]); px(g, CX + TW + 1 + ((y * 5) % 2), y, P.cream); }
      // Level gauge, right of the cup.
      const GX = 196, g1 = Math.round(yAt(1)), g0 = Math.round(yAt(0));
      rect(g, GX - 1, g1 - 1, 8, g0 - g1 + 3, P.ink); rect(g, GX, g1, 6, g0 - g1 + 1, P.s0);
      rect(g, GX, yh, 6, ylo - yh + 1, P.forest); rect(g, GX, ym, 6, 1, P.lime);
      rect(g, GX - 3, yf, 12, 1, P.amber); px(g, GX - 4, yf - 1, P.amber); px(g, GX - 4, yf + 1, P.amber);
      // Cup tally, top left.
      for (let i = 0; i < 3; i++) {
        const x = 10 + i * 15, y = 18, r = cups[i];
        const col = r === 'p' ? P.amber : r === 'g' ? P.lime : r === 'x' ? P.red : i === c && (T * 3 | 0) % 2 ? P.s4 : P.s2;
        poly(g, [[x, y], [x + 11, y], [x + 9, y + 13], [x + 2, y + 13]], P.ink); poly(g, [[x + 1, y + 1], [x + 10, y + 1], [x + 8, y + 12], [x + 3, y + 12]], col);
        if (r === 'x') text(g, 'X', x + 4, y + 3, P.ink);
      }
      parts.draw(g); pops.draw(g);
      if (st === 'judge') text(g, label, CX, 188, lcol, { align: 'center', scale: 2, shadow: P.ink });
      hudStrip(g, 'HOLD Ⓐ TO POUR, LET GO TO STOP', 'THE FOAM KEEPS RISING AFTER YOU LET GO');
    },
    auto() {
      if (st === 'wait') return t > 0.35 ? ['a'] : [];
      if (st === 'pour') return L + 0.07 + carry < mid - 0.004 ? ['a'] : [];
      return [];
    },
  };
  return m;
}

// ================================================================= II. THE FREEWAY
const ROWY = r => r === 0 ? 25 : r === 7 ? 192 : 48 + (r - 1) * 24;
const LANE_DEF = [{ dir: -1, v: 58 }, { dir: -1, v: 92 }, { dir: -1, v: 74 }, { dir: 1, v: 80 }, { dir: 1, v: 100 }, { dir: 1, v: 64 }];
const LP = W + 200;
const CARCOL = [RAMP.red, RAMP.sea, RAMP.gold, RAMP.leaf, RAMP.violet, [P.ink, P.s1, P.s2, P.s3, P.s4]];
const vcache = new Map();
function vehSpr(kind, ci, dir) {
  const key = kind + ci + dir;
  if (vcache.has(key)) return vcache.get(key);
  const L = kind === 'car' ? 26 : kind === 'truck' ? 46 : 58, Wd = kind === 'car' ? 13 : 15;
  const [c, g] = canvas(L + 2, Wd + 2);
  const cy = Wd / 2 + 1, top = cy - Wd / 2;
  if (kind === 'car') {
    const ramp = CARCOL[ci];
    blob(g, [{ x: L / 2 + 1, y: cy, rx: L / 2, ry: Wd / 2, h: 6, ey: 5 }], ramp);
    blob(g, [{ x: L / 2, y: cy, rx: L * 0.22, ry: Wd / 2 - 2, h: 4, z: 4, ey: 4 }], ramp.map(x => mix(x, P.ink, 0.3)));
    rect(g, L * 0.68, top + 3, 3, Wd - 5, '#1a2a3a'); rect(g, L * 0.68 + 2, top + 3, 1, Wd - 5, P.ice);
    rect(g, L * 0.2, top + 3, 2, Wd - 5, '#1a2a3a');
    rect(g, L, top + 2, 1, 2, P.cream); rect(g, L, top + Wd - 3, 1, 2, P.cream);
    rect(g, 1, top + 2, 1, 2, P.red); rect(g, 1, top + Wd - 3, 1, 2, P.red);
  } else if (kind === 'truck') {
    blob(g, [{ x: 17, y: cy, rx: 16, ry: Wd / 2, h: 5, ey: 6 }], [P.ink, P.s1, P.s2, P.s3, P.s4]);
    for (let x = 4; x < 32; x += 4) rect(g, x, top + 1, 1, Wd - 1, P.s1);
    blob(g, [{ x: 40, y: cy, rx: 7, ry: Wd / 2 - 1, h: 6, ey: 4 }], CARCOL[ci]);
    rect(g, 42, top + 3, 2, Wd - 5, '#1a2a3a');
    rect(g, L, top + 2, 1, 2, P.cream); rect(g, L, top + Wd - 3, 1, 2, P.cream); rect(g, 1, top + 1, 1, 2, P.red); rect(g, 1, top + Wd - 2, 1, 2, P.red);
  } else {
    blob(g, [{ x: L / 2 + 1, y: cy, rx: L / 2, ry: Wd / 2, h: 6, ey: 8 }], [P.ink, P.s1, P.s3, P.s4, P.white]);
    for (let x = 6; x < L - 8; x += 6) { rect(g, x, top + 1, 4, 2, P.teal); rect(g, x, top + Wd - 2, 4, 2, P.teal); }
    rect(g, L / 2 - 6, cy - 2, 12, 4, P.s2); rect(g, 4, cy, L - 8, 1, P.red);
    rect(g, L - 3, top + 3, 2, Wd - 5, '#1a2a3a');
    rect(g, L, top + 2, 1, 2, P.cream); rect(g, L, top + Wd - 3, 1, 2, P.cream);
  }
  outline(c);
  const out = dir < 0 ? flipX(c) : c;
  vcache.set(key, out);
  return out;
}
function roadBg() {
  return bake('jos:road', W, H, g => {
    rect(g, 0, 0, W, H, P.ink);
    for (const [y0, y1] of [[13, 36], [180, 204]]) {
      rect(g, 0, y0, W, y1 - y0, '#34343f'); for (let x = 0; x < W; x += 24) rect(g, x, y0, 1, y1 - y0, '#282832');
      rect(g, 0, y0 === 13 ? 33 : 180, W, 3, P.s2);
    }
    rect(g, 0, 36, W, 144, '#16141b');
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1200; i++) px(g, r() * W, 36 + r() * 144, r() < 0.5 ? '#1f1d27' : '#100e14');
    for (const yb of [60, 84, 132, 156]) for (let x = 4; x < W; x += 22) rect(g, x, yb - 1, 11, 2, P.s3);
    rect(g, 0, 106, W, 1, P.amber); rect(g, 0, 109, W, 1, P.amber);
    // Streetlights on both sidewalks and their orange pools.
    for (const x of [30, 128, 226]) {
      for (const [y, d] of [[15, 1], [202, -1]]) { rect(g, x, Math.min(y, y + d * 14), 2, 14, P.ink); ellipse(g, x + 1, y + d * 14, 3, 2, P.amber); }
      g.globalAlpha = 0.08; ellipse(g, x + 1, 46, 30, 12, P.orange); ellipse(g, x + 1, 170, 30, 12, P.orange); g.globalAlpha = 1;
    }
    text(g, 'NORTHBOUND', 6, 18, P.s1); text(g, 'SOUTHBOUND', 250, 194, P.s1, { align: 'right' });
  });
}

export function freeway(ctx, R, cap) {
  const parts = Particles(), pops = Pops(), tap = tapper();
  const lanes = LANE_DEF.map((d, i) => {
    const veh = []; let pos = R() * 50;
    const gapMin = 58 + d.v * 0.35;
    while (true) {
      const k = R(), kind = (i === 1 || i === 4) && k < 0.22 ? 'bus' : k < 0.45 ? 'truck' : 'car';
      const len = kind === 'car' ? 26 : kind === 'truck' ? 46 : 58;
      if (pos + len > LP - gapMin) break;
      veh.push({ x0: pos, len, spr: vehSpr(kind, (R() * 6) | 0, d.dir) });
      pos += len + gapMin + R() * 70;
    }
    return { ...d, off: R() * LP, veh };
  });
  let r = 7, x = 128, goal = 0, hopT = 0, fromY = ROWY(7), stun = 0, crossings = 0, T = 0, k = 1, hits = 0, frame = 0;
  const vx = (ln, v, dt = 0) => ((v.x0 + ln.off + ln.dir * ln.v * k * dt) % LP + LP) % LP - 100;
  const hitAt = (row, xx, dt = 0, pad = 0) => {
    if (row < 1 || row > 6) return false;
    const ln = lanes[row - 1];
    for (const v of ln.veh) { const a = vx(ln, v, dt); if (xx + 5 + pad > a + 2 && xx - 5 - pad < a + v.len - 1) return true; }
    return false;
  };
  const safe = (row, xx, t1) => { for (let dt = 0; dt <= t1; dt += 0.04) if (hitAt(row, xx, dt, 3)) return false; return true; };
  const move = (dr, dx) => {
    const nr = Math.max(0, Math.min(7, r + dr)), nx = Math.max(14, Math.min(242, x + dx));
    if (nr === r && nx === x) return;
    fromY = ROWY(r); r = nr; x = nx; hopT = 0.13; frame ^= 1; ctx.sfx('jump', 0.35);
    if (r === goal) {
      crossings++; m.score += 600; pops.add('+600', x, ROWY(r) - 18, P.amber); ctx.sfx('coin');
      goal = goal === 0 ? 7 : 0; k += 0.12;
      if (crossings >= 3) finish();
    }
  };
  const finish = () => { if (m.done) return; m.done = true; m.pass = crossings >= 2; if (m.pass) { const b = Math.round(Math.max(0, cap - T) * 15); m.score += b; } };
  const m = {
    done: false, pass: false, score: 0,
    update(dt) {
      T += dt; parts.update(dt); pops.update(dt);
      for (const ln of lanes) ln.off += ln.dir * ln.v * k * dt;
      if (m.done) return;
      hopT = Math.max(0, hopT - dt);
      if (stun > 0) { stun -= dt; if (stun <= 0) { r = goal === 0 ? 7 : 0; x = 128; fromY = ROWY(r); } }
      else {
        const I = ctx.I;
        if (I.hit('up')) move(-1, 0); else if (I.hit('down')) move(1, 0); else if (I.hit('left')) move(0, -14); else if (I.hit('right')) move(0, 14);
        if (!m.done && hitAt(r, x)) {
          hits++; stun = 0.7; ctx.sfx('honk'); ctx.sfx('skid'); ctx.shake(3); ctx.flash(0.25);
          pops.add('HONK!', x, ROWY(r) - 16, P.red); parts.burst(x, ROWY(r), 10, [P.s4, P.amber, P.cream], 70, 0.5);
        }
      }
      if (T >= cap) finish();
    },
    draw(g) {
      g.drawImage(roadBg(), 0, 0);
      // Goal marker.
      const gy = ROWY(goal);
      if ((T * 3 | 0) % 2) text(g, goal === 0 ? '▲ OTHER SIDE ▲' : '▼ OTHER SIDE ▼', W / 2, gy - 4, P.amber, { align: 'center', shadow: P.ink });
      // Traffic, headlights first.
      for (let i = 0; i < 6; i++) {
        const ln = lanes[i], y = ROWY(i + 1);
        g.globalAlpha = 0.12;
        for (const v of ln.veh) {
          const a = vx(ln, v);
          if (ln.dir > 0) poly(g, [[a + v.len, y - 3], [a + v.len + 36, y - 10], [a + v.len + 36, y + 10], [a + v.len, y + 3]], P.cream);
          else poly(g, [[a, y - 3], [a - 36, y - 10], [a - 36, y + 10], [a, y + 3]], P.cream);
        }
        g.globalAlpha = 1;
        for (const v of ln.veh) { const a = vx(ln, v); if (a > -70 && a < W + 10) g.drawImage(v.spr, Math.round(a - 1), Math.round(y - v.spr.height / 2)); }
      }
      // Our hero, hopping.
      if (!(stun > 0 && (T * 12 | 0) % 2)) {
        const kk = 1 - hopT / 0.13, y = fromY + (ROWY(r) - fromY) * Math.min(1, kk) - Math.sin(Math.min(1, kk) * Math.PI) * 5;
        g.globalAlpha = 0.4; ellipse(g, x, ROWY(r) + 7, 6, 2, P.ink); g.globalAlpha = 1;
        g.drawImage(JESUS[hopT > 0 ? 1 + frame : 0], Math.round(x - 8), Math.round(y - 13));
      }
      parts.draw(g); pops.draw(g);
      rect(g, 0, 204, W, 20, P.ink); rect(g, 0, 204, W, 1, P.s1);
      text(g, 'CROSSED ' + crossings + '/2', 8, 207, crossings >= 2 ? P.lime : P.cream);
      timeBar(g, 120, 209, 128, 1 - T / cap);
      text(g, '◀▲▼▶ ONE HOP PER PRESS', 8, 216, P.s2);
    },
    auto() {
      if (m.done || stun > 0 || hopT > 0) return [];
      const dir = goal < r ? -1 : 1, nr = r + dir, fwd = dir < 0 ? 'up' : 'down', back = dir < 0 ? 'down' : 'up';
      if (nr === goal || safe(nr, x, 0.6)) return tap(fwd);
      if (r >= 1 && r <= 6 && !safe(r, x, 0.35)) {
        const br = r - dir;
        if (br === 0 || br === 7 || safe(br, x, 0.45)) return tap(back);
        for (const dx of [-14, 14]) if (safe(r, x + dx, 0.4)) return tap(dx < 0 ? 'left' : 'right');
      }
      return [];
    },
  };
  return m;
}

// ================================================================= III. THE BEDROOM
const GX0 = 38, GY0 = 28, CW = 60, CH = 52;
const KINDS = ['tv', 'trophy', 'photo', 'lamp', 'lava', 'globe', 'pig', 'clock'];
const BITS = { tv: [P.cyan, P.ice, P.brown2], trophy: [P.gold2, P.gold3, P.amber], photo: [P.cream, P.gold1, P.pink], lamp: [P.amber, P.cream, P.s3], lava: [P.magenta, P.red, P.orange], globe: [P.ice, P.white, P.cyan], pig: [P.pink, '#e06a8a', P.gold2], clock: [P.cream, P.s3, P.gold2] };
const PINK = ['#3a0f1e', '#a83a5a', '#e06a8a', '#ff9ab8', '#ffd0e0'];
const GINGER = [P.brown0, P.brown2, P.orange, P.amber, P.cream];
function itemSpr(kind) {
  return bakeO('jos:item:' + kind, 42, 36, g => {
    switch (kind) {
      case 'tv':
        rect(g, 5, 9, 32, 24, P.brown2); rect(g, 5, 9, 32, 2, P.brown3); rect(g, 5, 31, 32, 2, P.brown1);
        rect(g, 8, 12, 21, 17, P.ink); rect(g, 9, 13, 19, 15, P.teal); rect(g, 10, 14, 10, 6, P.cyan); for (let y = 14; y < 28; y += 2) rect(g, 9, y, 19, 1, mix(P.teal, P.ink, 0.3));
        ellipse(g, 33, 16, 2, 2, P.s1); ellipse(g, 33, 23, 2, 2, P.s1); line(g, 20, 9, 12, 1, P.s3); line(g, 22, 9, 30, 2, P.s3); rect(g, 8, 33, 3, 2, P.ink); rect(g, 31, 33, 3, 2, P.ink);
        break;
      case 'trophy':
        blob(g, [{ x: 21, y: 9, rx: 10, ry: 9, h: 8 }], RAMP.gold, { rim: P.white, clip: (x, y) => y > 3 });
        ring(g, 10, 11, 4, P.gold1, 2); ring(g, 32, 11, 4, P.gold1, 2);
        rect(g, 19, 17, 4, 7, P.gold1); rect(g, 20, 17, 1, 7, P.gold3); rect(g, 12, 24, 18, 10, P.brown1); rect(g, 12, 24, 18, 2, P.brown3); rect(g, 16, 28, 10, 3, P.gold3);
        break;
      case 'photo':
        rect(g, 6, 4, 30, 29, P.gold1); rect(g, 7, 5, 28, 2, P.gold3); rect(g, 9, 8, 24, 22, '#8fc8e0'); rect(g, 9, 22, 24, 8, P.green);
        poly(g, [[22, 16], [28, 11], [33, 16]], P.red); rect(g, 23, 16, 9, 7, P.cream);
        for (const [x, s] of [[13, 4], [18, 3], [22, 4]]) { ellipse(g, x, 17, s - 1, s - 1, '#efc29a'); rect(g, x - 2, 21, 4, 6, [P.red, P.cyan, P.amber][s % 3]); px(g, x - 1, 18, P.ink); px(g, x + 1, 18, P.ink); }
        break;
      case 'lamp':
        poly(g, [[12, 3], [30, 3], [35, 17], [7, 17]], P.amber); poly(g, [[12, 3], [18, 3], [15, 17], [7, 17]], P.cream); rect(g, 7, 16, 28, 2, P.gold1);
        rect(g, 20, 18, 2, 11, P.s3); ellipse(g, 21, 31, 9, 3, P.s2); rect(g, 12, 31, 18, 2, P.s1);
        break;
      case 'lava':
        poly(g, [[16, 6], [26, 6], [31, 26], [11, 26]], '#4a1036');
        ellipse(g, 21, 11, 3, 3, P.orange); ellipse(g, 19, 20, 4, 3, P.red); ellipse(g, 24, 16, 2, 2, P.magenta); rect(g, 15, 7, 2, 16, P.pink);
        poly(g, [[16, 2], [26, 2], [27, 6], [15, 6]], P.s3); poly(g, [[11, 26], [31, 26], [34, 34], [8, 34]], P.s2); rect(g, 10, 27, 22, 2, P.s4);
        break;
      case 'globe':
        blob(g, [{ x: 21, y: 14, rx: 11, ry: 11, h: 10 }], RAMP.sea, { rim: P.white });
        rect(g, 17, 15, 8, 6, P.cream); poly(g, [[16, 15], [21, 10], [26, 15]], P.red);
        for (let i = 0; i < 9; i++) px(g, 13 + (i * 5) % 16, 6 + (i * 7) % 14, P.white);
        rect(g, 11, 24, 20, 10, P.brown2); rect(g, 11, 24, 20, 2, P.brown3);
        break;
      case 'pig':
        blob(g, [{ x: 20, y: 21, rx: 14, ry: 10, h: 10 }, { x: 32, y: 19, rx: 5, ry: 5, h: 5, z: 6 }], PINK, { rim: P.white });
        ellipse(g, 36, 20, 2, 2, PINK[1]); px(g, 36, 19, P.ink); px(g, 30, 16, P.ink);
        poly(g, [[25, 11], [29, 6], [30, 13]], PINK[2]); for (const x of [11, 17, 24, 29]) rect(g, x, 29, 3, 5, PINK[1]); rect(g, 16, 11, 7, 1, P.ink);
        break;
      case 'clock':
        ellipse(g, 14, 5, 4, 3, P.s3); ellipse(g, 28, 5, 4, 3, P.s3); blob(g, [{ x: 21, y: 18, rx: 13, ry: 13, h: 10 }], [P.s0, P.s1, P.s2, P.s3, P.s4]);
        ellipse(g, 21, 18, 10, 10, P.cream); line(g, 21, 18, 21, 11, P.ink); line(g, 21, 18, 26, 20, P.ink); for (let i = 0; i < 12; i++) px(g, 21 + Math.cos(i * 0.52) * 8, 18 + Math.sin(i * 0.52) * 8, P.s2);
        rect(g, 12, 30, 3, 4, P.s1); rect(g, 27, 30, 3, 4, P.s1);
        break;
      case 'cat': {
        // Mittens, the family cat. Ginger tabby, unimpressed.
        line(g, 31, 30, 37, 22, GINGER[2]); line(g, 32, 30, 38, 22, GINGER[1]); line(g, 37, 22, 36, 16, GINGER[2]);
        blob(g, [{ x: 20, y: 25, rx: 11, ry: 9, h: 9 }, { x: 20, y: 13, rx: 8, ry: 7, h: 7, z: 4 }], GINGER, { rim: P.cream });
        poly(g, [[13, 9], [14, 1], [19, 7]], GINGER[2]); poly(g, [[27, 9], [26, 1], [21, 7]], GINGER[2]); px(g, 15, 5, P.pink); px(g, 25, 5, P.pink);
        for (const x of [16, 24]) { rect(g, x - 1, 12, 3, 2, P.lime); px(g, x, 12, P.ink); }
        px(g, 20, 16, P.pink); line(g, 9, 16, 15, 17, P.cream); line(g, 31, 16, 25, 17, P.cream);
        for (const y of [21, 25, 29]) { rect(g, 13, y, 4, 1, GINGER[1]); rect(g, 24, y, 4, 1, GINGER[1]); }
        rect(g, 14, 32, 4, 2, P.cream); rect(g, 23, 32, 4, 2, P.cream);
        break;
      }
    }
  });
}
function guitarSpr() {
  return bakeO('jos:guitar', 36, 14, g => {
    blob(g, [{ x: 8, y: 7, rx: 7, ry: 6, h: 6 }, { x: 15, y: 7, rx: 5, ry: 5, h: 5 }], RAMP.red, { rim: P.pink });
    ellipse(g, 12, 7, 2, 2, P.ink); rect(g, 5, 5, 2, 5, P.ink);
    rect(g, 19, 6, 13, 2, P.brown2); rect(g, 19, 6, 13, 1, P.brown3); rect(g, 31, 4, 4, 6, P.ink); line(g, 6, 7, 33, 7, P.s4);
  });
}
function roomBg() {
  return bake('jos:room', W, H, g => {
    rect(g, 0, 0, W, H, '#2a2238');
    for (let y = 14; y < 192; y += 12) for (let x = ((y / 12) & 1) * 6; x < W; x += 12) { px(g, x, y, P.pink); px(g, x - 1, y + 1, P.pink); px(g, x + 1, y + 1, P.pink); px(g, x, y + 2, P.pink); px(g, x + 2, y + 3, P.green); }
    rect(g, 32, 22, 192, 168, P.brown1); rect(g, 32, 22, 192, 2, P.brown3); rect(g, 32, 22, 2, 168, P.brown2); rect(g, 222, 22, 2, 168, P.brown0);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const x = GX0 + c * CW, y = GY0 + r * CH;
      rect(g, x + 2, y + 2, CW - 4, CH - 6, P.brown0); rect(g, x + 2, y + 2, CW - 4, 4, '#1a0e08');
      rect(g, x, y + CH - 4, CW, 3, P.brown2); rect(g, x, y + CH - 4, CW, 1, P.brown3);
    }
    rect(g, 0, 190, W, 14, '#3a2a20'); for (let x = 0; x < W; x += 4) px(g, x + 1, 192 + (x & 3), '#4a3626');
  });
}

export function smash(ctx, R, cap) {
  const parts = Particles(), pops = Pops(), tap = tapper();
  const cells = Array(9).fill(null);
  const QUOTA = 14;
  let cur = 4, swingT = 0, swingCell = 4, smashed = 0, combo = 0, T = 0, spawnT = 0.6, catHit = false, catT = 0, catCell = -1;
  const spawn = () => {
    const empty = []; for (let i = 0; i < 9; i++) if (!cells[i]) empty.push(i);
    if (!empty.length) return;
    const hasCat = cells.some(c => c && c.cat);
    const diff = Math.min(1, T / 16);
    if (!hasCat && T > 2 && R() < 0.18) {
      const ok = empty.filter(i => i !== cur);
      if (ok.length) { const i = ok[(R() * ok.length) | 0]; cells[i] = { cat: true, kind: 'cat', t: 0, life: 1.5 }; ctx.A.noteNow('sqSoft', 84, 0.12, 0.7); return; }
    }
    const i = empty[(R() * empty.length) | 0];
    cells[i] = { cat: false, kind: KINDS[(R() * KINDS.length) | 0], t: 0, life: 1.65 - diff * 0.5 };
  };
  const finish = () => { if (m.done) return; m.done = true; m.pass = !catHit && smashed >= QUOTA; };
  const m = {
    done: false, pass: false, score: 0,
    update(dt) {
      T += dt; parts.update(dt); pops.update(dt);
      swingT = Math.max(0, swingT - dt);
      if (catHit) { catT += dt; if (catT > 1.1) finish(); return; }
      if (m.done) return;
      spawnT -= dt;
      if (spawnT <= 0) { spawnT = 0.62 - Math.min(1, T / 16) * 0.2; spawn(); }
      for (let i = 0; i < 9; i++) { const c = cells[i]; if (!c) continue; c.t += dt; if (c.t > c.life) { if (!c.cat) combo = 0; cells[i] = null; } }
      const I = ctx.I;
      const r = (cur / 3) | 0, c = cur % 3;
      if (I.rep('up') && r > 0) { cur -= 3; ctx.sfx('move'); }
      if (I.rep('down') && r < 2) { cur += 3; ctx.sfx('move'); }
      if (I.rep('left') && c > 0) { cur -= 1; ctx.sfx('move'); }
      if (I.rep('right') && c < 2) { cur += 1; ctx.sfx('move'); }
      if (I.hit('a') && swingT <= 0.06) {
        swingT = 0.2; swingCell = cur;
        const it = cells[cur], cx = GX0 + (cur % 3) * CW + CW / 2, cy = GY0 + ((cur / 3) | 0) * CH + CH / 2;
        if (it && it.cat) {
          catHit = true; catCell = cur; catT = 0; ctx.sfx('hurt'); ctx.A.noteNow('sqLead', 88, 0.3, 1); ctx.shake(4);
        } else if (it) {
          smashed++; combo++; const s = 100 + Math.min(combo, 5) * 10; m.score += s;
          cells[cur] = null; ctx.sfx('smash'); ctx.shake(2);
          parts.burst(cx, cy, 16, BITS[it.kind], 110, 0.7, 260);
          pops.add(['SMASH!', 'CRUNCH!', 'KRAK!', 'BANG!'][smashed % 4], cx, cy - 18, P.amber);
          if (smashed === QUOTA) { pops.add('QUOTA!', W / 2, 100, P.lime, 1.2); ctx.sfx('power'); }
        } else { combo = 0; ctx.sfx('whoosh', 0.4); }
      }
      if (T >= cap) finish();
    },
    draw(g) {
      g.drawImage(roomBg(), 0, 0);
      for (let i = 0; i < 9; i++) {
        const it = cells[i]; if (!it) continue;
        const x = GX0 + (i % 3) * CW, y = GY0 + ((i / 3) | 0) * CH;
        const rise = Math.min(1, it.t / 0.12), sink = Math.max(0, (it.t - it.life + 0.2) / 0.2);
        let dy = (1 - rise) * 30 + sink * 30;
        if (catHit && i === catCell) dy = -catT * 140;
        g.save(); g.beginPath(); g.rect(x + 2, catHit && i === catCell ? 0 : y + 2, CW - 4, CH - 6 + (catHit && i === catCell ? y : 0)); g.clip();
        const s = itemSpr(it.kind);
        g.drawImage(s, Math.round(x + CW / 2 - s.width / 2), Math.round(y + CH - 6 - s.height + dy));
        if (it.kind === 'tv') { g.globalAlpha = 0.5; rect(g, x + CW / 2 - 21 + 9, y + CH - 6 - 36 + 13 + dy, 19, 15, tvFlicker(T, i)); g.globalAlpha = 1; }
        g.restore();
        if (it.cat && !catHit && it.t < 0.6) text(g, 'MEW', x + CW / 2, y + 2, P.pink, { align: 'center', shadow: P.ink });
      }
      // The cursor: a pulsing bracket.
      const cx = GX0 + (cur % 3) * CW, cy = GY0 + ((cur / 3) | 0) * CH, pl = (T * 6 | 0) % 2;
      const col = cells[cur] && cells[cur].cat ? P.pink : P.amber;
      for (const [bx, by, sx, sy] of [[cx, cy, 1, 1], [cx + CW - 1, cy, -1, 1], [cx, cy + CH - 3, 1, -1], [cx + CW - 1, cy + CH - 3, -1, -1]]) {
        rect(g, Math.min(bx, bx + sx * (7 + pl)), by - (sy < 0 ? 1 : 0), 8 + pl, 2, col); rect(g, bx - (sx < 0 ? 1 : 0), Math.min(by, by + sy * (7 + pl)), 2, 8 + pl, col);
      }
      // The guitar swing.
      if (swingT > 0) {
        const k = 1 - swingT / 0.2, sx = GX0 + (swingCell % 3) * CW + CW / 2, sy = GY0 + ((swingCell / 3) | 0) * CH + CH / 2;
        const px0 = sx + 30, py0 = sy - 30, ang = -2.0 + k * 1.45;
        g.save(); g.translate(px0, py0); g.rotate(ang); g.drawImage(guitarSpr(), -34, -7); g.restore();
        if (k < 0.6) for (let i = 0; i < 8; i++) { const a = ang - 0.15 * i; px(g, px0 + Math.cos(a + Math.PI) * 30, py0 + Math.sin(a + Math.PI) * 30, P.white); }
      }
      parts.draw(g); pops.draw(g);
      if (catHit) { rect(g, 0, 92, W, 30, P.blood); rect(g, 0, 92, W, 1, P.pink); rect(g, 0, 121, W, 1, P.pink); text(g, 'NOT THE CAT!', W / 2, 100, P.white, { align: 'center', scale: 2, shadow: P.ink }); }
      rect(g, 0, 204, W, 20, P.ink); rect(g, 0, 204, W, 1, P.s1);
      text(g, 'SMASHED ' + smashed + '/' + QUOTA, 8, 207, smashed >= QUOTA ? P.lime : P.cream);
      if (combo > 2) text(g, 'COMBO ' + combo, 8, 216, P.amber);
      else text(g, 'NEVER THE CAT', 8, 216, P.pink);
      timeBar(g, 120, 209, 128, 1 - T / cap);
    },
    auto() {
      if (m.done || catHit) return [];
      let best = -1, bd = 99;
      for (let i = 0; i < 9; i++) {
        const c = cells[i]; if (!c || c.cat || c.life - c.t < 0.12) continue;
        const d = Math.abs((i / 3 | 0) - (cur / 3 | 0)) + Math.abs(i % 3 - cur % 3) - (c.life - c.t) * 0.1;
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) return [];
      if (best === cur) return swingT <= 0.06 ? tap('a') : [];
      const br = (best / 3) | 0, bc = best % 3, cr = (cur / 3) | 0, cc = cur % 3;
      return tap(br < cr ? 'up' : br > cr ? 'down' : bc < cc ? 'left' : 'right');
    },
  };
  return m;
}
