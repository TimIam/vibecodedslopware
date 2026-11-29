// Track 4, "Wu-Tang: 7th Chamber": RIVER OF LOGS. The seventh chamber is on the far bank of a
// mountain river with no bridge. Logs drift down the lanes in alternating directions; hop lane
// to lane (◀▶▲▼, one hop per press) and ride them across to the temple gate. Land in the water,
// or ride a log off the edge of the screen, and you go in. Each crossing has a time limit.
//   Chamber 1: a few slow lanes.  Chamber 2: more and faster lanes, and some logs roll and dunk
//   you (they shudder first).  Chamber 3: fast water, rapids that surge, and whirlpools.
// Everything on the river is a pure function of the chamber clock, so the bot can look ahead.
import { W, H, P, rect, px, line, poly, ellipse, ring, sky, stars, mix, ball, bake } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, banner } from '../hud.js';

const LH = 16, BANK0 = 192, HOP = 0.14, M = 70, L = W + 2 * M, STEP = 16;
const rowY = r => BANK0 - r * LH;
const CH = [
  { lanes: 4, v: [15, 22], len: [56, 72], n: 3, roll: 0, whirl: 0, surge: 0, cross: 3, time: 32 },
  { lanes: 6, v: [22, 34], len: [40, 56], n: 3, roll: 0.4, whirl: 0, surge: 0, cross: 3, time: 32 },
  { lanes: 7, v: [28, 44], len: [36, 52], n: 3, roll: 0.25, whirl: 2, surge: 0.55, cross: 3, time: 34 },
];
const ME = FIGHTERS.disciple;
const K = 0.55;

// The night valley, the far bank and the seventh chamber's gate. Baked per lane count.
function background(N) {
  return bake('seventh:bg:' + N, W, H, g => {
    const farY = rowY(N + 1), riverTop = rowY(N) - 8, riverBot = rowY(1) + 8;
    sky(g, 0, farY - 6, [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    stars(g, 0, { n: 34, seed: 44, y0: 14, y1: Math.max(20, farY - 30) });
    ball(g, 212, 30, 8, 8, [P.s2, P.s3, P.s4, P.cream, P.white]);
    for (const [c, a, f, off] of [['#231f36', 16, 0.035, 26], ['#191628', 11, 0.06, 14]]) {
      g.fillStyle = c;
      for (let x = 0; x < W; x++) { const hh = farY - off - Math.abs(Math.sin(x * f + off)) * a; g.fillRect(x, hh, 1, farY - hh); }
    }
    // Far bank: mossy stone and a path up to the gate.
    rect(g, 0, farY - 8, W, 16, '#26331f');
    for (let x = 0; x < W; x += 6) { rect(g, x, farY - 8 + (x * 7 % 5), 4, 2, '#334a2a'); px(g, x + 2, farY + 5 - (x % 3), '#1a2414'); }
    rect(g, 0, farY + 7, W, 1, P.ink);
    for (let i = 0; i < 4; i++) rect(g, 110 + i * 2, farY - 8 + i * 4, 36 - i * 4, 3, P.s2);
    // The gate: red pillars, a black tiled roof with upturned eaves, a gold plaque.
    const cx = 128, base = farY - 6, top = base - 36;
    for (const s of [-1, 1]) { rect(g, cx + s * 22 - 3, top + 8, 6, base - top - 8, P.red); rect(g, cx + s * 22 - 3, top + 8, 2, base - top - 8, '#ff6a52'); rect(g, cx + s * 22 + 2, top + 8, 1, base - top - 8, P.blood); rect(g, cx + s * 22 - 4, base - 3, 8, 3, P.s1); }
    rect(g, cx - 28, top + 12, 56, 3, P.blood);
    poly(g, [[cx - 38, top + 2], [cx - 30, top + 8], [cx + 30, top + 8], [cx + 38, top + 2], [cx + 30, top + 4], [cx - 30, top + 4]], P.ink);
    rect(g, cx - 30, top + 4, 60, 5, P.ink); rect(g, cx - 30, top + 8, 60, 1, P.red);
    for (let x = cx - 28; x < cx + 28; x += 4) rect(g, x, top + 5, 2, 3, '#1e1c1a');
    rect(g, cx - 10, top + 14, 20, 11, P.gold1); rect(g, cx - 9, top + 15, 18, 9, P.ink);
    text(g, 'VII', cx, top + 16, P.gold3, { align: 'center' });
    for (const s of [-1, 1]) { rect(g, cx + s * 34 - 2, base - 10, 4, 10, P.s1); rect(g, cx + s * 34 - 3, base - 13, 6, 3, P.s2); }
    // The river bed.
    rect(g, 0, riverTop, W, riverBot - riverTop, '#0b1c28');
    for (let r = 1; r <= N; r++) rect(g, 0, rowY(r) + 8, W, 1, '#0e2332');
    // Near bank and the ground below.
    rect(g, 0, riverBot, W, H - riverBot, '#24211d');
    for (let x = 0; x < W; x += 10) { ellipse(g, x + 5, riverBot + 6 + (x * 3 % 4), 5, 3, x % 20 ? P.s1 : '#4a463f'); px(g, x + 3, riverBot + 4 + (x * 3 % 4), P.s2); }
    rect(g, 0, riverBot, W, 1, P.ink);
    rect(g, 0, 202, W, 22, P.ink); rect(g, 0, 202, W, 1, P.s1);
  });
}

function drawLog(g, x, y, len, state, t, flowDir) {
  const top = y - 5, h = 11;
  x = Math.round(x);
  const wob = state === 1 ? ((t * 24 | 0) % 2) : 0;
  const yy = top + wob;
  if (state === 2) g.globalAlpha = 0.3;
  const ramp = [P.tan, P.brown3, P.brown2, P.brown2, P.brown2, P.brown1, P.brown1, P.brown1, P.brown0, P.brown0, P.brown0];
  for (let j = 0; j < h; j++) rect(g, x + 3, yy + j, len - 6, 1, ramp[j]);
  rect(g, x + 3, yy - 1, len - 6, 1, P.ink); rect(g, x + 3, yy + h, len - 6, 1, P.ink);
  // Bark streaks, which roll when the log is about to go under.
  const roll = state === 1 ? (t * 30 | 0) % 7 : 0;
  for (let s = 5; s < len - 9; s += 7) rect(g, x + s + ((s + roll) % 3), yy + 2 + ((s * 3 + roll) % 6), 4, 1, P.brown0);
  // Cut ends.
  const back = flowDir > 0 ? x + 3 : x + len - 3, front = flowDir > 0 ? x + len - 3 : x + 3;
  ellipse(g, back, yy + 5.5, 3, 5.5, P.brown1);
  ellipse(g, front, yy + 5.5, 3.5, 6, P.ink); ellipse(g, front, yy + 5.5, 3, 5.5, P.tan); ellipse(g, front, yy + 5.5, 1.6, 3.2, P.brown3); px(g, front, yy + 5, P.brown1);
  g.globalAlpha = 1;
  if (state === 1) for (let i = 0; i < 3; i++) { const bx = x + 6 + ((t * 40 + i * 17) % Math.max(8, len - 10)); px(g, bx, yy + h + 1 + (i % 2), P.ice); }
  if (state === 2) for (let i = 0; i < 4; i++) { const k = (t * 1.5 + i / 4) % 1; ring(g, x + len * (0.2 + i * 0.2), y, 2 + k * 5, mix(P.ice, P.navy, k)); }
}

export default {
  id: 'seventh', track: 4, song: 'seventh', name: 'Wu-Tang: 7th Chamber', title: 'RIVER OF LOGS', master: 'U-GOD',
  chambers: ['Slow Water', 'The Mill Race', 'White Water'],
  blurb: 'No bridge to the seventh chamber. Ride the logs across to the gate. Miss a log, or ride one off the edge, and you go in. Shaking logs are about to roll.',
  how: ['◀▲▼▶ HOP', 'STAY ON THE LOGS', 'SHAKING LOG: JUMP', 'DODGE WHIRLPOOLS'],
  par: [5000, 7000, 8300, 9000],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = CH[ctx.round], N = cfg.lanes, pops = Pops(), parts = Particles();
    const rnd = (a, b) => a + R() * (b - a);
    // Lanes: alternating flow, a ring of logs each, with optional rolling logs, rapids and whirlpools.
    const lanes = [];
    const flip = R() < 0.5 ? 0 : 1;
    for (let i = 0; i < N; i++) {
      const dir = (i + flip) % 2 ? 1 : -1;
      const n = cfg.n + (i % 3 === 1 ? 1 : 0);
      const sp = L / n, logs = [];
      for (let k = 0; k < n; k++) {
        const len = Math.round(rnd(cfg.len[0], cfg.len[1]) / 4) * 4;
        const u0 = k * sp + R() * Math.max(0, sp - len - 26);
        logs.push({ u0, len, roll: R() < cfg.roll ? { per: 4.2 + R() * 2.2, ph: R() * 6 } : null });
      }
      // Never let every log in a lane roll.
      if (logs.every(l => l.roll)) logs[0].roll = null;
      const surge = cfg.surge && i % 2 === 0 ? { a: cfg.surge, w: 1.1 + R() * 0.8, p: R() * 6.28 } : null;
      lanes.push({ dir, v: rnd(cfg.v[0], cfg.v[1]) * (1 + i * 0.03), logs, surge, whirl: null });
    }
    if (cfg.whirl) {
      const pool = lanes.map((_, i) => i).filter(i => i > 0 && i < N - 1);
      for (let w = 0; w < cfg.whirl && pool.length; w++) { const i = pool.splice((R() * pool.length) | 0, 1)[0]; lanes[i].whirl = Math.round(rnd(56, 200)); }
    }
    const off = (ln, t) => ln.dir * ln.v * (t + (ln.surge ? ln.surge.a * (Math.cos(ln.surge.p) - Math.cos(ln.surge.w * t + ln.surge.p)) / ln.surge.w : 0));
    const logX = (ln, lg, t) => ((((lg.u0 + off(ln, t)) % L) + L) % L) - M;
    const rollState = (lg, t) => {
      if (!lg.roll) return 0;
      const ph = (t + lg.roll.ph) % lg.roll.per;
      return ph > lg.roll.per - 0.9 ? 2 : ph > lg.roll.per - 1.9 ? 1 : 0;
    };
    const logAt = (ln, x, t, m = 3) => { for (const lg of ln.logs) { const lx = logX(ln, lg, t); if (x >= lx + m && x <= lx + lg.len - m) return lg; } return null; };
    // Why standing at (row, x) at time t kills you, or '' if it doesn't.
    // (The bot asks with a safety margin m so it never lands on the very end of a log.)
    const danger = (row, x, t, m = 0) => {
      if (x < 4 + m * 2 || x > W - 4 - m * 2) return 'SWEPT AWAY';
      if (row <= 0 || row >= N + 1) return '';
      const ln = lanes[row - 1];
      if (ln.whirl != null && Math.abs(x - ln.whirl) < 10 + m) return 'WHIRLPOOL';
      const lg = logAt(ln, x, t, 3 + m);
      if (!lg) return 'SPLASH';
      if (rollState(lg, t) === 2 || (m && rollState(lg, t + 0.1) === 2)) return 'DUNKED';
      return '';
    };
    const rideX = (row, x, t0, t1) => row <= 0 || row >= N + 1 ? x : x + off(lanes[row - 1], t1) - off(lanes[row - 1], t0);

    let t = 0, hp = 3, score = 0, crossed = 0, maxRow = 0, crossT = cfg.time, flash = 0, hops = 0, falls = 0;
    const p = { row: 0, x: 128, hop: null, dead: 0, face: 1, buf: null, why: '' };
    let botLast = false;
    const fallLog = [];

    function fall(why) {
      if (p.dead > 0) return;
      hp--; falls++; fallLog.push({ why, row: p.row, x: Math.round(p.x), t: +t.toFixed(2) });
      p.dead = 1.1; p.why = why; p.hop = null; p.buf = null;
      const y = rowY(p.row);
      if (why === 'TIME!') ctx.sfx('miss'); else { ctx.sfx('splash'); parts.burst(p.x, y, 16, [P.ice, P.white, P.cyan], 70, 0.6, 160); }
      ctx.shake(3);
      pops.add(why, Math.max(30, Math.min(W - 30, p.x)), y - 26, P.red);
    }
    function respawn() { p.row = 0; p.x = 128; p.face = 1; p.dead = 0; crossT = cfg.time; }
    function startHop(b) {
      let r1 = p.row, x1 = p.x;
      if (b === 'up') r1 = Math.min(N + 1, p.row + 1);
      if (b === 'down') r1 = Math.max(0, p.row - 1);
      if (b === 'left') { x1 = p.x - STEP; p.face = -1; }
      if (b === 'right') { x1 = p.x + STEP; p.face = 1; }
      if (r1 === p.row && x1 === p.x) return;
      if (p.row === 0 || p.row === N + 1) x1 = Math.max(10, Math.min(W - 10, x1));
      p.hop = { r0: p.row, x0: p.x, r1, x1, t: 0 };
      hops++;
      ctx.sfx('jump', 0.5);
    }

    const inst = {
      result: null,
      lanes, fallLog,   // for tests
      update(dt) {
        t += dt;
        flash = Math.max(0, flash - dt);
        pops.update(dt); parts.update(dt);
        if (inst.result) return;
        if (p.dead > 0) {
          p.dead -= dt;
          if (p.dead <= 0) {
            if (hp <= 0) { inst.result = { win: false, score, lines: ['THE RIVER WON', `GATES ${crossed} / ${cfg.cross}`, `HOPS ${hops}`, `FALLS ${falls}`] }; return; }
            respawn();
          }
          return;
        }
        crossT -= dt;
        if (crossT <= 0) { crossT = 0; fall('TIME!'); return; }
        const dirs = ['up', 'down', 'left', 'right'];
        if (p.hop) {
          for (const b of dirs) if (ctx.I.hit(b)) p.buf = b;
          p.hop.t += dt;
          if (p.hop.t >= HOP) {
            p.row = p.hop.r1; p.x = p.hop.x1; p.hop = null;
            const why = danger(p.row, p.x, t);
            if (why) { fall(why); return; }
            if (p.row > maxRow) { maxRow = p.row; score += 10; }
            if (p.row === N + 1) {
              crossed++;
              const bonus = Math.round((300 + Math.floor(crossT) * 10) * (1 + ctx.round * 0.25) / 10) * 10;
              score += bonus; ctx.sfx('chime'); flash = 0.6;
              pops.add('GATE! +' + bonus, 128, rowY(N + 1) - 30, P.amber);
              if (crossed >= cfg.cross) {
                const hb = hp * 300; score += hb;
                inst.result = { win: true, score, lines: [`ALL ${cfg.cross} GATES`, `HOPS ${hops}`, `FALLS ${falls}`, `HEALTH BONUS ${hb}`] };
                return;
              }
              maxRow = 0; crossT = cfg.time; p.row = 0; p.x = 128; p.buf = null;
              return;
            }
            if (p.buf) { const b = p.buf; p.buf = null; startHop(b); return; }
          }
          return;
        }
        // Riding.
        p.x = rideX(p.row, p.x, t - dt, t);
        const why = danger(p.row, p.x, t);
        if (why) { fall(why); return; }
        for (const b of dirs) if (ctx.I.hit(b)) { startHop(b); break; }
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); },
      draw(g) {
        g.drawImage(background(N), 0, 0);
        // Water: ripples drift with each lane's current.
        for (let i = 0; i < N; i++) {
          const ln = lanes[i], y = rowY(i + 1), o = off(ln, t);
          const fast = ln.surge ? 1 + ln.surge.a * Math.sin(ln.surge.w * t + ln.surge.p) : 1;
          for (let k = 0; k < 11; k++) {
            const x = ((((k * 41 + i * 13) + o * 0.8) % (W + 24)) + W + 24) % (W + 24) - 12;
            const yy = y - 6 + ((k * 5 + i * 3) % 12);
            rect(g, x, yy, 5 + (fast > 1.3 ? 4 : 0), 1, fast > 1.3 && k % 2 ? P.ice : '#1d4a5c');
          }
          if (ln.whirl != null) {
            const cx = ln.whirl;
            ellipse(g, cx, y, 15, 7, '#1d4a5c'); ellipse(g, cx, y, 12, 5.5, '#06121a');
            for (let arm = 0; arm < 2; arm++) for (let a = 0; a < 22; a++) { const ang = a * 0.32 + arm * Math.PI - t * 5, r = 1.5 + a * 0.55; px(g, cx + Math.cos(ang) * r * 1.25, y + Math.sin(ang) * r * 0.5, a < 8 ? '#2a6a7c' : a % 2 ? P.ice : P.cyan); }
            px(g, cx, y, P.ink);
          }
        }
        // Logs.
        for (let i = 0; i < N; i++) {
          const ln = lanes[i], y = rowY(i + 1);
          for (const lg of ln.logs) {
            const lx = logX(ln, lg, t);
            if (lx > W + 4 || lx + lg.len < -4) continue;
            drawLog(g, lx, y, lg.len, rollState(lg, t), t, ln.dir);
          }
        }
        // Mist.
        for (let i = 0; i < 3; i++) { g.globalAlpha = 0.07; rect(g, 0, rowY(1) - 10 - i * 34 + Math.sin(t * 0.4 + i) * 4, W, 7, P.s4); g.globalAlpha = 1; }
        // The disciple.
        const sz = fighterSize(K);
        let px0 = p.x, py = rowY(p.row) + 3, pose = 'guard';
        if (p.hop) {
          const f = Math.min(1, p.hop.t / HOP);
          px0 = p.hop.x0 + (p.hop.x1 - p.hop.x0) * f;
          py = rowY(p.hop.r0) + (rowY(p.hop.r1) - rowY(p.hop.r0)) * f + 3 - Math.sin(f * Math.PI) * 7;
          pose = 'jump';
        } else if (p.row > 0 && p.row <= N) pose = (t * 2 | 0) % 2 ? 'guard' : 'breath';
        if (p.dead > 0) {
          if (p.dead > 0.7 && p.why !== 'TIME!') { pose = 'hit'; py += (1.1 - p.dead) * 30; }
          else pose = null;
          if (p.why === 'TIME!' && p.dead > 0.4) pose = 'ko';
        }
        if (pose) {
          const spr = fighter(ME, pose, K);
          if (!p.hop) { g.globalAlpha = 0.4; ellipse(g, px0, rowY(p.row) + 3, 6, 1.5, P.ink); g.globalAlpha = 1; }
          const x = Math.round(px0), y = Math.round(py - sz.feet);
          if (p.dead > 0 && p.why !== 'TIME!') { g.save(); g.beginPath(); g.rect(0, 0, W, rowY(p.row) + 2); g.clip(); }
          if (p.face < 0) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(spr, -Math.round(sz.w / 2), y); g.restore(); }
          else g.drawImage(spr, x - Math.round(sz.w / 2), y);
          if (p.dead > 0 && p.why !== 'TIME!') g.restore();
        }
        if (flash > 0) { g.globalAlpha = flash * 0.3; rect(g, 0, 13, W, 188, P.amber); g.globalAlpha = 1; }
        parts.draw(g); pops.draw(g);
        // HUD.
        ctx.bar(g, score, `GATE ${Math.min(crossed + 1, cfg.cross)}/${cfg.cross}`);
        hearts(g, hp, 3, 6, 17);
        text(g, 'TIME', 8, 209, P.s3);
        const f = crossT / cfg.time;
        rect(g, 36, 208, 172, 7, P.ink); rect(g, 37, 209, 170, 5, P.s0);
        rect(g, 37, 209, Math.round(170 * f), 5, f > 0.3 ? P.cyan : (t * 6 | 0) % 2 ? P.red : P.amber);
        text(g, String(Math.ceil(crossT)), 214, 209, f > 0.3 ? P.cream : P.red);
        for (let i = 0; i < cfg.cross; i++) { rect(g, 232 + i * 7, 208, 5, 7, P.ink); rect(g, 233 + i * 7, 209, 3, 5, i < crossed ? P.amber : P.s1); }
        if (t < 3 && !inst.result && crossed === 0 && p.row === 0) { g.globalAlpha = 0.75; rect(g, 52, BANK0 - 36, 152, 12, P.ink); g.globalAlpha = 1; if ((t * 3 | 0) % 2) text(g, '▲ HOP ACROSS TO THE GATE', 128, BANK0 - 34, P.amber, { align: 'center' }); }
        void line; void banner; void poly;
      },
      // Bot: a short look-ahead search over hops, every log position being a function of time.
      auto() {
        if (p.hop || p.dead > 0 || inst.result || botLast) { botLast = false; return []; }
        const D = 0.16, DT = 1 / 60;
        const ok = (row, x, tt) => !danger(row, x, tt, 3);
        const waitOK = (row, x, tt, dur) => { for (let s = 1; s <= 4; s++) { const t2 = tt + dur * s / 4; if (!ok(row, rideX(row, x, tt, t2), t2)) return false; } return true; };
        const acts = ['up', 'wait', 'left', 'right', 'down'];
        const next = (a, row, x, tt) => {
          if (a === 'wait') { if (!waitOK(row, x, tt, D)) return null; return [row, rideX(row, x, tt, tt + D), tt + D]; }
          // The press lands next frame, after one more frame of riding; the hop takes whole frames.
          const xs = rideX(row, x, tt, tt + DT);
          let r1 = row, x1 = xs;
          if (a === 'up') r1 = Math.min(N + 1, row + 1); else if (a === 'down') r1 = Math.max(0, row - 1);
          else x1 = xs + (a === 'left' ? -STEP : STEP);
          if (row === 0 || row === N + 1) x1 = Math.max(10, Math.min(W - 10, x1));
          if (r1 === row && x1 === xs) return null;
          // Airborne for HOP, no drift; must stay safe until the next decision.
          const tl = tt + DT + Math.ceil(HOP / DT - 1e-6) * DT;
          if (!ok(r1, x1, tl)) return null;
          const td = Math.max(tt + D, tl + DT);
          const x2 = rideX(r1, x1, tl, td);
          if (!ok(r1, x2, td)) return null;
          return [r1, x2, td];
        };
        const val = (row, x, tt, depth) => {
          if (row === N + 1) return 1000 + depth * 10;
          if (depth === 0) return row * 20 + (waitOK(row, x, tt, 0.5) ? 5 : -40) - Math.abs(x - 128) * 0.02;
          let best = -1e9;
          for (const a of acts) {
            const n = next(a, row, x, tt);
            if (!n) continue;
            const v = val(n[0], n[1], n[2], depth - 1) - (a === 'down' ? 3 : a === 'left' || a === 'right' ? 1 : 0);
            if (v > best) best = v;
          }
          return best === -1e9 ? -500 : best;
        };
        let bestA = 'wait', bestV = -1e9;
        for (const a of acts) {
          const n = next(a, p.row, p.x, t);
          if (!n) continue;
          const v = val(n[0], n[1], n[2], 3) - (a === 'down' ? 3 : a === 'left' || a === 'right' ? 1 : 0);
          if (v > bestV + 0.01) { bestV = v; bestA = a; }
        }
        if (bestA === 'wait') return [];
        botLast = true;
        return [bestA];
      },
    };
    return inst;
  },
};
