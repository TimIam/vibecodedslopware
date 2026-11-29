// Track 8, "She's a Rebel": LOOKOUT. Whatsername is painting a mural on the back wall of an
// alley and you are keeping watch at the mouth of it. Trouble comes three ways: cops with
// flashlights and a guard dog along the street to the left or right, and a security guard down
// the fire escape above. Each one is telegraphed (footsteps, a flashlight spill, a bark, the fire
// escape rattling). Whistle in that direction just before they look in and she ducks behind the
// dumpster. Too early and she hides for nothing (the mural stops), too late and she is spotted.
// Toss her a fresh spray can with A when it is clear; an empty can paints slowly.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, mix, rng, outline, flipX } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob, WHATS, JESUS } from '../art.js';
import { topBar, Particles, Pops, banner, bar } from '../hud.js';

const TL = 56;                       // seconds to finish the mural
const RATE = 1 / 29;                 // mural per second with a full can
const HIDE = 2.0, LOOKD = 0.8, REACT = 0.12, ONTIME = 1.2, PERFECT = 0.6;
const MX = 70, MY = 50, MW = 116, MH = 78;   // the mural on the wall
const LEAD = { cop: 2.6, dog: 2.0, guard: 2.4 };

// ----------------------------------------------------------------- art
// The finished mural: a winged heart, a mohawked skull, her tag. Revealed left to right.
function paintMural() {
  const [c, g] = canvas(MW, MH);
  // Splashes behind.
  const r = rng(808);
  for (let i = 0; i < 60; i++) px(g, r() * MW, r() * MH, [P.magenta, P.cyan, P.amber][i % 3]);
  // Winged heart.
  const hx = 30, hy = 28;
  for (const s of [-1, 1]) for (let f = 0; f < 4; f++) {
    const bx = hx + s * (9 + f * 4), by = hy - 6 + f * 3;
    poly(g, [[bx, by], [bx + s * 16, by - 10 + f * 2], [bx + s * 12, by + 4]], f % 2 ? P.s4 : P.cream);
    line(g, bx, by, bx + s * 14, by - 8 + f * 2, P.s3);
  }
  blob(g, [{ x: hx - 6, y: hy - 4, rx: 9, ry: 9, h: 8 }, { x: hx + 6, y: hy - 4, rx: 9, ry: 9, h: 8 }, { x: hx, y: hy + 5, rx: 9, ry: 11, h: 7 }], ['#2a0610', P.blood, P.red, '#ff6a5e', P.pink], { rim: P.pink, clip: (x, y) => { const X = (x - hx) / 14, Y = -(y - hy + 2) / 12; return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 <= 0; } });
  for (const dx of [-4, 3]) { line(g, hx + dx, hy + 12, hx + dx, hy + 20, P.blood); px(g, hx + dx, hy + 21, P.red); }
  // Skull with a mohawk.
  const sx = 88, sy = 28;
  for (let i = -2; i <= 2; i++) poly(g, [[sx + i * 4 - 2, sy - 13], [sx + i * 5, sy - 26 + Math.abs(i) * 3], [sx + i * 4 + 2, sy - 13]], i % 2 ? P.magenta : P.pink);
  blob(g, [{ x: sx, y: sy - 2, rx: 13, ry: 12, h: 11 }, { x: sx, y: sy + 8, rx: 8, ry: 6, h: 6 }], [P.s1, P.s2, P.s3, P.s4, P.white], { rim: P.white });
  for (const s of [-1, 1]) ellipse(g, sx + s * 5, sy, 3.5, 4, P.ink);
  poly(g, [[sx, sy + 4], [sx - 2, sy + 8], [sx + 2, sy + 8]], P.ink);
  for (let i = -3; i <= 3; i++) rect(g, sx + i * 2, sy + 11, 1, 3, P.ink);
  px(g, sx + 4, sy - 1, P.red); px(g, sx - 6, sy - 1, P.red);
  // Her tag, in fat letters with a drip.
  text(g, 'WHAT?', 12, 54, P.cyan, { scale: 3, outline: P.ink });
  for (const x of [20, 52, 77]) { line(g, x, 75, x, 77, P.cyan); }
  return outline(c, P.ink);
}

// A cop: big foreground figure with a cap and a flashlight, facing right (flipped for the right side).
function copSprite() {
  const [c, g] = canvas(52, 64);
  const navy = [P.ink, '#10142a', '#1c2446', '#2c3868', '#46559a'];
  blob(g, [{ x: 22, y: 50, rx: 18, ry: 16, h: 13 }, { x: 22, y: 30, rx: 9, ry: 8, h: 8, z: 6 }], navy, { rim: P.cream });
  blob(g, [{ x: 22, y: 18, rx: 8, ry: 9, h: 8 }], RAMP.skinM, { rim: P.cream });
  blob(g, [{ x: 22, y: 11, rx: 10, ry: 5, h: 5 }], navy, { rim: P.cream });
  rect(g, 22, 13, 13, 2, P.ink); rect(g, 20, 8, 4, 3, P.gold2);
  // Arm out with the flashlight.
  line(g, 30, 40, 42, 34, '#2c3868'); line(g, 30, 41, 42, 35, '#2c3868'); line(g, 31, 42, 43, 36, '#1c2446');
  rect(g, 42, 31, 8, 5, P.s1); rect(g, 48, 31, 2, 5, P.cream);
  rect(g, 14, 44, 3, 4, P.gold2);
  return outline(c);
}
// The guard's dog: a shaded shepherd, side on, facing right.
function dogSprite(open) {
  const [c, g] = canvas(40, 28);
  const fur = [P.ink, P.brown0, P.brown1, P.brown2, P.brown3];
  for (const x of [10, 15, 26, 30]) rect(g, x, 18, 3, 8, P.brown0);
  blob(g, [{ x: 20, y: 15, rx: 13, ry: 7, h: 6 }, { x: 33, y: 10, rx: 5, ry: 5, h: 5, z: 2 }, { x: 37, y: 12, rx: 3, ry: 2.5, h: 3, z: 4 }], fur, { rim: P.cream });
  poly(g, [[30, 7], [32, 1], [34, 6]], P.brown1);
  poly(g, [[7, 12], [1, 6], [6, 14]], P.brown1);
  px(g, 34, 9, P.ink); px(g, 39, 11, P.ink);
  if (open) { rect(g, 35, 14, 4, 2, P.blood); px(g, 38, 15, P.pink); }
  return outline(c);
}
// The fire-escape guard: small figure with a flashlight, facing down-left.
function guardSprite() {
  const [c, g] = canvas(20, 28);
  const gray = [P.ink, P.s0, P.s1, P.s2, P.s3];
  blob(g, [{ x: 10, y: 19, rx: 6, ry: 8, h: 6 }], gray, { rim: P.amber });
  blob(g, [{ x: 10, y: 8, rx: 4, ry: 4.5, h: 4 }], RAMP.skinL, { rim: P.amber });
  rect(g, 6, 3, 9, 2, P.s1);
  line(g, 6, 16, 2, 22, P.s2); rect(g, 0, 21, 4, 3, P.s1);
  return outline(c);
}

export default {
  id: 'rebel', track: 8, song: 'rebel', name: "She's a Rebel", title: 'LOOKOUT',
  blurb: 'She paints, you watch the corners. Footsteps, flashlights, a bark: whistle toward the noise just before they look in and she hides. Too early and the mural stops. Toss her a fresh can with A when it is clear.',
  how: ['◀▲▶ WHISTLE', 'BEFORE THEY LOOK', 'Ⓐ NEW SPRAY CAN', '3 STRIKES: BUSTED'],
  par: [3600, 5200, 6300, 7000],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng, parts = Particles(), pops = Pops();
    const MURAL = paintMural(), md = MURAL.getContext('2d').getImageData(0, 0, MW, MH).data;
    // Reveal order: left to right in rough spray strokes.
    const order = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const k = (y * MW + x) * 4;
      if (md[k + 3] === 0) continue;
      const th = x / MW * 0.86 + (Math.sin(y * 0.7 + x * 0.13) * 0.5 + 0.5) * 0.06 + R() * 0.08;
      order.push({ x, y, th, c: `rgb(${md[k]},${md[k + 1]},${md[k + 2]})` });
    }
    order.sort((a, b) => a.th - b.th);
    const [revC, revG] = canvas(MW, MH);
    let revI = 0;

    const COP = copSprite(), COPR = flipX(COP), DOG = [dogSprite(false), dogSprite(true)], DOGR = DOG.map(flipX), GUARD = guardSprite();
    // The night's schedule of trouble.
    const threats = [];
    let at = 5.2;
    while (at < TL - 1.5) {
      const dir = ['left', 'right', 'up'][R() * 3 | 0];
      const kind = dir === 'up' ? 'guard' : R() < 0.35 ? 'dog' : 'cop';
      threats.push({ dir, kind, look: at, warn: at - LEAD[kind], state: 'coming', whistle: null, steps: 0, barked: 0 });
      at += Math.max(3.0, 4.4 - threats.length * 0.1) + R() * 1.0;
    }

    let t = 0, score = 0, prog = 0, can = 1, boost = 0, hideUntil = -1, hideFrom = -1, strikes = 0, done = false, tossCd = 0, toss = null;
    let hx = MX + 10, judge = null, perfects = 0, goods = 0, falseAl = 0, whistleT = -9, whistleDir = '', spotT = -9, sprayT = 0;
    const hidden = () => t >= hideFrom && t < hideUntil;
    const looking = () => threats.find(th => th.state === 'look');
    const say = (s, c) => { judge = { s, c, t: 1.1 }; };

    function whistle(dir) {
      whistleT = t; whistleDir = dir;
      ctx.A.noteNow('flute', 91, 0.07, 1.3); ctx.A.noteNow('sqSoft', 98, 0.12, 0.7);
      const next = threats.find(th => th.state === 'coming' && th.look >= t - 0.05 && th.look - t <= 2.8);
      const start = Math.max(t + REACT, hidden() ? hideFrom : t + REACT);
      hideFrom = hidden() ? hideFrom : start; hideUntil = t + HIDE;
      if (!next) { falseAl++; score = Math.max(0, score - 50); say('FALSE ALARM', P.s3); return; }
      if (next.dir !== dir) { say('WRONG WAY?', P.s3); return; }
      if (next.look - t > ONTIME) { say('TOO EARLY', P.amber); next.whistle = 'early'; return; }
      next.whistle = next.look - t <= PERFECT ? 'perfect' : 'good';
    }
    function spotted(th) {
      strikes++; score = Math.max(0, score - 300); spotT = t;
      th.state = 'leave'; th.leaveT = t;
      hideFrom = t + 0.3; hideUntil = t + 1.6;
      say('HEY! YOU THERE!', P.red); ctx.sfx('alarm'); ctx.shake(4); ctx.flash(0.4);
      if (strikes >= 3) { done = true; inst.result = { win: false, score: Math.round(score), lines: ['BUSTED', `MURAL ${Math.round(prog * 100)}%`, `STRIKES ${strikes}`] }; }
    }

    const inst = {
      result: null,
      threats,
      update(dt) {
        t += dt;
        parts.update(dt); pops.update(dt);
        if (judge && (judge.t -= dt) <= 0) judge = null;
        if (done) return;
        tossCd -= dt; boost -= dt;
        // Input.
        for (const d of ['left', 'right', 'up']) if (ctx.I.hit(d)) whistle(d);
        if (ctx.I.hit('a') && tossCd <= 0) {
          tossCd = 1.2;
          if (looking()) { say('THE CAN RATTLED!', P.red); spotted(looking()); if (done) return; }
          else if (!hidden()) { toss = { t: 0 }; ctx.sfx('jump'); }
        }
        if (toss) { toss.t += dt; if (toss.t >= 0.45) { toss = null; can = 1; boost = 2; ctx.sfx('spray'); pops.add('FRESH CAN', hx, 100, P.lime, 0.7); } }
        // Painting.
        const painting = !hidden();
        if (painting) {
          const rate = RATE * (can > 0 ? 1 : 0.3) * (boost > 0 ? 1.4 : 1);
          prog = Math.min(1, prog + rate * dt);
          can = Math.max(0, can - dt / 6.5);
          sprayT -= dt;
          if (sprayT <= 0) { sprayT = can > 0 ? 0.9 : 1.6; ctx.sfx('spray', can > 0 ? 0.5 : 0.25); }
          score += rate * dt * 3000;
        }
        while (revI < order.length && order[revI].th <= prog) { const o = order[revI++]; revG.fillStyle = o.c; revG.fillRect(o.x, o.y, 1, 1); }
        const front = MX + Math.min(MW - 6, Math.max(6, (revI < order.length ? order[revI].x : MW)));
        const target = hidden() || t < hideFrom ? 40 : Math.max(MX + 4, Math.min(MX + MW - 4, front));
        const sp = hidden() || t < hideFrom ? 900 : 140;
        hx += Math.max(-sp * dt, Math.min(sp * dt, target - hx));
        if (painting && (t * 30 | 0) % 2) parts.burst(front, MY + 10 + R() * (MH - 20), 1, can > 0 ? [P.s3, P.s4] : [P.s1], 14, 0.4, -10);
        // Trouble.
        for (const th of threats) {
          if (th.state === 'coming') {
            if (t >= th.warn) {
              const k = (t - th.warn) / (th.look - th.warn), gap = th.kind === 'dog' ? 0.35 : 0.5 - k * 0.25;
              if (th.kind !== 'dog' && t - (th.lastStep || -9) > gap) { th.lastStep = t; ctx.sfx('tick', 0.6 + k); }
              if (th.kind === 'dog' && th.barked < 2 && t >= th.look - (th.barked ? 0.55 : 1.3)) { th.barked++; ctx.A.noteNow('fmSlap', 55, 0.07, 1.6); ctx.A.noteNow('voxBlip', 62, 0.06, 1.2); }
              if (th.kind === 'guard' && t - (th.lastStep || -9) > 0.3) th.lastStep = t;
            }
            if (t >= th.look) { th.state = 'look'; th.lookT = t; th.clean = true; }
          }
          if (th.state === 'look') {
            if (!hidden()) { th.clean = false; spotted(th); if (done) return; continue; }
            if (t >= th.look + LOOKD) {
              th.state = 'leave'; th.leaveT = t;
              if (th.whistle === 'perfect') { perfects++; score += 300; say('PERFECT', P.amber); pops.add('+300', 128, 140, P.amber); ctx.sfx('perfect'); }
              else if (th.whistle === 'good') { goods++; score += 150; say('GOOD', P.cyan); pops.add('+150', 128, 140, P.cyan); ctx.sfx('good'); }
              else { score += 50; say('CLOSE CALL', P.lime); }
            }
          }
          if (th.state === 'leave' && t - th.leaveT > 0.7) th.state = 'gone';
        }
        if (prog >= 1) {
          done = true;
          const left = Math.max(0, TL - t);
          score += Math.round(left * 60) + (strikes ? 0 : 800);
          ctx.flash(0.6); ctx.sfx('crowd');
          inst.result = { win: true, score: Math.round(score), lines: ['THE MURAL IS DONE', `PERFECT WARNINGS ${perfects}`, `GOOD WARNINGS    ${goods}`, `FALSE ALARMS     ${falseAl}`, `STRIKES          ${strikes}`, `TIME LEFT        ${left.toFixed(1)}`] };
        } else if (t >= TL) {
          done = true;
          inst.result = { win: false, score: Math.round(score), lines: ['SUNRISE. TIME TO RUN.', `MURAL ${Math.round(prog * 100)}%`] };
        }
      },
      draw(g) {
        const lk = looking();
        // The back wall: bricks, old tags, the mural.
        rect(g, 0, 13, W, 137, '#2a1a1c');
        for (let y = 13; y < 150; y += 6) for (let x = ((y - 13) / 6 % 2) * 7 - 7; x < W; x += 14) { rect(g, x, y, 13, 5, '#3a2224'); rect(g, x, y, 13, 1, '#46282a'); }
        const r = rng(91);
        for (let i = 0; i < 16; i++) { const x = r() * W, y = 30 + r() * 110, c = [P.lime, P.cyan, P.magenta, P.amber][i % 4]; if (x > MX - 10 && x < MX + MW + 6 && y > MY - 6 && y < MY + MH + 4) continue; for (let k = 0; k < 9; k++) px(g, x + k * 2, y + Math.sin(k + i) * 3, mix(c, '#2a1a1c', 0.45)); }
        g.drawImage(revC, MX, MY);
        // Ghost outline of what's left to paint (chalk sketch).
        g.globalAlpha = 0.12; g.drawImage(MURAL, MX, MY); g.globalAlpha = 1;
        // Fire escape across the top.
        const coming = threats.find(th => th.state === 'coming' && th.dir === 'up' && t >= th.warn);
        const rattle = coming ? Math.round(Math.sin(t * 50) * (0.5 + (t - coming.warn) / 2)) : 0;
        g.save(); g.translate(rattle, 0);
        rect(g, 24, 44, 208, 3, P.s1); rect(g, 24, 44, 208, 1, P.s3);
        for (let x = 24; x < 232; x += 6) rect(g, x, 33, 1, 11, P.s1);
        rect(g, 24, 32, 208, 2, P.s1);
        for (let k = 0; k < 7; k++) rect(g, 30 + k * 3, 47 + k * 6, 10, 1, P.s1);
        line(g, 30, 47, 48, 86, P.s0); line(g, 40, 47, 58, 86, P.s0);
        g.restore();
        // Door at the top right; its light comes on when the guard is coming.
        rect(g, 206, 20, 16, 24, P.ink); rect(g, 205, 19, 18, 1, P.s1);
        if (coming || (lk && lk.dir === 'up')) { rect(g, 208, 22, 12, 22, P.amber); g.globalAlpha = 0.18; poly(g, [[208, 44], [220, 44], [236, 60], [192, 60]], P.amber); g.globalAlpha = 1; }
        // Ground, puddles, the dumpster.
        rect(g, 0, 150, W, 50, '#141016'); rect(g, 0, 150, W, 2, '#241a22');
        for (let x = 0; x < W; x += 4) px(g, x + ((x * 7) % 3), 158 + ((x * 13) % 30), '#1d161f');
        g.globalAlpha = 0.22; ellipse(g, 150, 176, 34, 4, P.magenta); ellipse(g, 70, 190, 22, 3, P.cyan); g.globalAlpha = 1;
        // Whatsername: painting at the frontier, or crouched behind the dumpster.
        const hid = hidden();
        if (hid) {
          const f = WHATS[0];
          g.drawImage(f, 0, 0, f.width, 9, Math.round(hx - f.width), 110, f.width * 2, 18);
        } else {
          const f = WHATS[(t * 4 | 0) % 2 && Math.abs((hx) - (MX + 4)) > 1 ? 1 : 0];
          g.drawImage(f, Math.round(hx - f.width), 116, f.width * 2, f.height * 2);
          // Spray arm and can.
          const ax = hx + 10, ay = 124 + Math.round(Math.sin(t * 9) * 2);
          line(g, hx + 6, 132, ax, ay, '#283c68'); rect(g, ax, ay - 4, 3, 6, can > 0 ? P.red : P.s2); px(g, ax + 1, ay - 5, P.s4);
        }
        rect(g, 16, 124, 50, 28, P.forest); rect(g, 16, 124, 50, 4, P.green); rect(g, 14, 121, 54, 4, P.s1);
        rect(g, 20, 132, 42, 1, '#16341f'); rect(g, 20, 140, 42, 1, '#16341f'); rect(g, 18, 150, 4, 4, P.ink); rect(g, 60, 150, 4, 4, P.ink);
        text(g, 'NO DUMPING', 41, 136, '#16341f', { align: 'center' });
        // You, at the mouth of the alley.
        const jf = JESUS[0];
        g.drawImage(jf, Math.round(128 - jf.width), 164, jf.width * 2, jf.height * 2);
        if (t - whistleT < 0.5) { const wx = whistleDir === 'left' ? 104 : whistleDir === 'right' ? 152 : 128; text(g, '♪', wx, 156 - (t - whistleT) * 20, P.cream, { shadow: P.ink }); }
        // The can in flight.
        if (toss) { const k = toss.t / 0.45, x = 128 + (hx + 10 - 128) * k, y = 166 + (124 - 166) * k - Math.sin(k * Math.PI) * 30; rect(g, x - 1, y - 3, 3, 6, P.red); px(g, x, y - 4, P.s4); }
        // Trouble arriving.
        for (const th of threats) {
          if (th.state === 'gone' || (th.state === 'coming' && t < th.warn)) continue;
          const k = th.state === 'coming' ? (t - th.warn) / (th.look - th.warn) : 1;
          const out = th.state === 'leave' ? Math.min(1, (t - th.leaveT) / 0.7) : 0;
          if (th.dir === 'up') {
            if (th.state !== 'coming') {
              const gx = 186 - out * 40, gy = 16;
              g.drawImage(GUARD, Math.round(gx), Math.round(gy + 1));
              if (th.state === 'look') beam(g, gx + 2, gy + 22, 200 - (t - th.lookT) / LOOKD * 140, 122, 12);
            }
          } else {
            const left = th.dir === 'left';
            // Flashlight spill / shadow creeping in at the edge before they show.
            if (th.state === 'coming' && th.kind === 'cop') { g.globalAlpha = 0.08 + k * 0.22; ellipse(g, left ? 0 : W, 186, 20 + k * 30, 10 + k * 6, P.cream); g.globalAlpha = 1; }
            if (th.state !== 'coming' || k > 0.75) {
              const show = th.state === 'coming' ? (k - 0.75) / 0.25 : 1 - out;
              if (th.kind === 'cop') {
                const x = left ? -40 + show * 36 : W - 12 - show * 36;
                g.drawImage(left ? COP : COPR, Math.round(x), 150);
                if (th.state === 'look') { const sw = (t - th.lookT) / LOOKD; beam(g, left ? x + 50 : x + 2, 183, left ? 60 + sw * 150 : 200 - sw * 150, 70, 14); }
              } else {
                const x = left ? -36 + show * 34 : W - 4 - show * 34, open = (t * 6 | 0) % 2 && th.state === 'look';
                g.drawImage(left ? DOG[open ? 1 : 0] : DOGR[open ? 1 : 0], Math.round(x), 172);
                if (th.state === 'look') text(g, '?!', left ? x + 30 : x + 2, 162, P.amber, { shadow: P.ink });
              }
            }
          }
        }
        // Edge warnings: which way the noise is coming from.
        for (const th of threats) {
          if (th.state !== 'coming' || t < th.warn) continue;
          const k = Math.min(1, (t - th.warn) / (th.look - th.warn)), on = (t * (4 + k * 10) | 0) % 2;
          const col = k > 1 - ONTIME / (th.look - th.warn) ? P.amber : P.s3;
          const icon = th.kind === 'dog' ? 'WOOF' : th.kind === 'guard' ? 'CLANG' : 'STEPS';
          if (th.dir === 'left') { text(g, '◀', 4, 100, on ? col : P.s1, { scale: 2, shadow: P.ink }); text(g, icon, 4, 116, col, { shadow: P.ink }); for (let i = 0; i < Math.ceil(k * 3); i++) text(g, ')', 18 + i * 4, 100, col); }
          if (th.dir === 'right') { text(g, '▶', W - 15, 100, on ? col : P.s1, { scale: 2, shadow: P.ink }); text(g, icon, W - 4, 116, col, { align: 'right', shadow: P.ink }); for (let i = 0; i < Math.ceil(k * 3); i++) text(g, '(', W - 22 - i * 4, 100, col); }
          if (th.dir === 'up') { text(g, '▲', 112, 16, on ? col : P.s1, { scale: 2, shadow: P.ink }); text(g, icon, 126, 20, col, { shadow: P.ink }); }
        }
        if (t - spotT < 0.4) { g.globalAlpha = 0.25; rect(g, 0, 13, W, 187, P.red); g.globalAlpha = 1; }
        parts.draw(g); pops.draw(g);
        if (judge) text(g, judge.s, 128, 92, judge.c, { align: 'center', scale: judge.s.length > 11 ? 1 : 2, shadow: P.ink });
        // HUD.
        rect(g, 0, 200, W, 24, P.ink); rect(g, 0, 200, W, 1, P.s0);
        for (let i = 0; i < 3; i++) text(g, 'X', 8 + i * 9, 205, i < strikes ? P.red : P.s1, { shadow: i < strikes ? P.blood : null });
        text(g, 'MURAL', 36, 205, P.s3); bar(g, 68, 206, 64, prog, P.magenta);
        text(g, 'CAN', 140, 205, P.s3); bar(g, 160, 206, 34, can, can > 0.25 ? P.lime : P.red);
        if (can <= 0 && (t * 3 | 0) % 2) text(g, 'Ⓐ!', 160, 194, P.lime, { shadow: P.ink });
        const left = Math.max(0, Math.ceil(TL - t));
        text(g, 'TIME', 204, 205, P.s3); text(g, String(left), 250, 205, left <= 10 ? P.red : P.cream, { align: 'right' });
        text(g, 'LOOK OUT: ◀ ▲ ▶   NEW CAN: Ⓐ', 128, 215, P.s2, { align: 'center' });
        topBar(g, 'TRACK 08  SHE\'S A REBEL', Math.round(score));
        function beam(g, x0, y0, tx, ty, w) {
          g.globalAlpha = 0.2; poly(g, [[x0, y0], [tx - w, ty], [tx + w, ty]], P.cream); g.globalAlpha = 0.35; ellipse(g, tx, ty, w + 2, w * 0.7, P.cream); g.globalAlpha = 1;
        }
      },
      // Bot: whistle toward each threat a third of a second before it looks; restock the can when clear.
      auto() {
        if (done) return [];
        const next = threats.find(th => th.state === 'coming');
        if (next && !next.whistle && next.look - t <= 0.4 && next.look - t > 0.12 && !(hidden() && hideUntil >= next.look + LOOKD)) return [next.dir];
        const soon = next ? next.look - t : 9;
        if (can < 0.12 && !hidden() && !looking() && tossCd <= 0 && soon > 0.8 && !toss) return ['a'];
        return [];
      },
    };
    return inst;
  },
};
