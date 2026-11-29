// Track 2, movements IV-V: the mirror makeover and sneaking out of the house.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, ring, bake, mix, rampAt, tvFlicker } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob, bust, CAST, JESUS } from '../art.js';
import { Particles, Pops } from '../hud.js';
import { timeBar, hudStrip, tapper } from './jos-a.js';

// ================================================================= IV. THE MIRROR
const MX0 = 58, MY0 = 26, MX1 = 198, MY1 = 168;     // mirror glass
const BX = 80, BY = 56;                             // where the bust sits in the glass
const ZONE = [0.6, 0.78];
const PIN_T = 0.5;
function bathBg() {
  return bake('jos:bath', W, H, g => {
    rect(g, 0, 0, W, H, '#0f3036');
    for (let y = 13; y < 176; y += 10) for (let x = ((y / 10) & 1) * 5 - 5; x < W; x += 10) { rect(g, x + 1, y + 1, 9, 9, '#1b5a6a'); px(g, x + 2, y + 2, '#2a7484'); }
    // Light bar.
    rect(g, 66, 13, 124, 7, P.s2); rect(g, 66, 13, 124, 1, P.s4);
    for (let i = 0; i < 5; i++) { ellipse(g, 78 + i * 25, 17, 4, 3, P.cream); px(g, 77 + i * 25, 16, P.white); }
    // Mirror frame and the glass.
    rect(g, MX0 - 4, MY0 - 4, MX1 - MX0 + 8, MY1 - MY0 + 8, P.s1); rect(g, MX0 - 3, MY0 - 3, MX1 - MX0 + 6, 1, P.s4); rect(g, MX0 - 3, MY0 - 3, 1, MY1 - MY0 + 6, P.s3);
    for (let y = MY0; y < MY1; y++) for (let x = MX0; x < MX1; x++) { g.fillStyle = rampAt(['#0a1a20', '#10262e', '#16343e', '#1d4450'], 0.85 - (y - MY0) / (MY1 - MY0) * 0.8, x, y); g.fillRect(x, y, 1, 1); }
    // The reflected bathroom door behind him.
    rect(g, 70, 40, 34, 128, '#0c1c22'); rect(g, 72, 42, 30, 126, '#122a32'); ellipse(g, 98, 108, 2, 2, P.s2);
    // Counter and sink.
    rect(g, 0, 176, W, 28, P.s3); rect(g, 0, 176, W, 2, P.white); rect(g, 0, 202, W, 2, P.s1);
    ellipse(g, 128, 186, 40, 8, P.s4); ellipse(g, 128, 186, 34, 6, P.s2); ellipse(g, 128, 187, 4, 2, P.s0);
    rect(g, 125, 172, 6, 8, P.s2); rect(g, 125, 172, 6, 2, P.s4);
    rect(g, 196, 162, 12, 16, P.cyan); rect(g, 196, 162, 12, 2, P.ice); line(g, 200, 162, 198, 150, P.red); line(g, 204, 162, 207, 152, P.amber);
  });
}

export function mirror(ctx, R, cap) {
  const parts = Particles(), pops = Pops(), tap = tapper();
  const spec = { ...CAST.jesus, hair: 'short', extras: [] };
  const steps = [];       // 'p' | 'g' | 'x'
  let step = 0, ph = 'intro', t = 0, T = 0, h = 0, holding = false, pos = 0.5, ang = 0, label = '', lcol = P.cream, flop = false;
  const STEPN = ['SPIKE IT', 'LINE THE EYES', 'PIN IT'];
  const judge = (q, lab) => {
    steps.push(q);
    const good = q !== 'x';
    if (good) { const s = q === 'p' ? 600 : 400; m.score += s; pops.add('+' + s, 128, 70, P.amber); ctx.sfx(q === 'p' ? 'perfect' : 'good'); }
    else ctx.sfx('miss');
    if (good && step === 0) spec.hair = 'spiky';
    if (good && step === 1) spec.extras = [...spec.extras, 'eyeliner'];
    if (good && step === 2) spec.extras = [...spec.extras, 'pins'];
    if (good) parts.burst(128, step === 0 ? 76 : step === 1 ? 102 : 140, 12, [P.white, P.cyan, P.amber], 60, 0.5, 40);
    label = lab; lcol = q === 'p' ? P.amber : good ? P.lime : P.red;
    ph = 'res'; t = 0;
  };
  const finish = () => { if (m.done) return; m.done = true; m.pass = steps.filter(s => s !== 'x').length >= 2; };
  const m = {
    done: false, pass: false, score: 0,
    update(dt) {
      T += dt; t += dt; parts.update(dt); pops.update(dt);
      if (m.done) return;
      const I = ctx.I;
      if (ph === 'intro') { if (t > 0.6) { ph = 'aim'; t = 0; h = 0; holding = false; } }
      else if (ph === 'aim') {
        if (step === 0) {
          if (I.down('up')) { holding = true; h += (0.32 + h * 0.85) * dt; if ((T * 10 | 0) % 2) ctx.A.noteNow('sqThin', 60 + h * 30, 0.03, 0.4); }
          if (h > 1) { flop = true; judge('x', 'TOO TALL!'); }
          else if (holding && !I.down('up')) judge(h < ZONE[0] ? 'x' : h > ZONE[1] ? 'x' : Math.abs(h - 0.69) < 0.03 ? 'p' : 'g', h < ZONE[0] ? 'TOO FLAT' : h > ZONE[1] ? 'TOO TALL' : Math.abs(h - 0.69) < 0.03 ? 'PERFECT!' : 'GOOD');
          else if (!holding && t > 6) judge('x', 'TOO SLOW');
        } else if (step === 1) {
          pos = 0.5 + 0.5 * Math.sin(t * 4.4 - 1.2);
          if (I.hit('a')) { const d = Math.abs(pos - 0.5); judge(d < 0.025 ? 'p' : d < 0.07 ? 'g' : 'x', d < 0.025 ? 'PERFECT!' : d < 0.07 ? 'GOOD' : 'SMUDGED'); }
          else if (t > 6) judge('x', 'TOO SLOW');
        } else {
          ang = Math.sin(t * 3.2) * 1.25;
          if (I.hit('a')) { const d = Math.abs(ang - PIN_T); judge(d < 0.06 ? 'p' : d < 0.16 ? 'g' : 'x', d < 0.06 ? 'PERFECT!' : d < 0.16 ? 'GOOD' : 'OUCH!'); }
          else if (t > 6) judge('x', 'TOO SLOW');
        }
      } else if (ph === 'res' && t > 0.9) {
        step++; t = 0; ph = 'intro';
        if (step >= 3) finish();
      }
      if (T >= cap) finish();
    },
    draw(g) {
      g.drawImage(bathBg(), 0, 0);
      // The reflection, mirrored.
      g.save(); g.beginPath(); g.rect(MX0, MY0, MX1 - MX0, MY1 - MY0); g.clip();
      g.translate(BX * 2 + 96, 0); g.scale(-1, 1); g.drawImage(bust(spec, false), BX, BY); g.restore();
      g.save(); g.beginPath(); g.rect(MX0, MY0, MX1 - MX0, MY1 - MY0); g.clip();
      // Spikes going up while Up is held.
      if (step === 0 && (ph === 'aim' || (ph === 'res' && flop))) {
        const L = flop ? 6 : 2 + Math.min(h, 1.1) * 24;
        const hr = CAST.jesus.hairRamp;
        for (const a of [-1.0, -0.66, -0.33, 0, 0.33, 0.66, 1.0]) {
          const bx = 128 + Math.sin(a) * 16, by = 90 - Math.cos(a) * 14;
          const aa = flop ? a * 2.2 + 1.3 : a * 1.1 + Math.sin(T * 9 + a * 5) * 0.03 * h;
          const tx = bx + Math.sin(aa) * L, ty = by - Math.cos(aa) * L, nx = Math.cos(a) * 3, ny = Math.sin(a) * 3;
          poly(g, [[bx - nx, by - ny], [tx, ty], [bx, by]], hr[3]); poly(g, [[bx, by], [tx, ty], [bx + nx, by + ny]], hr[1]); line(g, bx - nx * 0.4, by - ny * 0.4, tx, ty, hr[4]);
        }
      }
      // The eyeliner pencil sweeping under the eyes.
      if (step === 1 && ph === 'aim') {
        const x = 104 + pos * 48;
        line(g, x, 103, x + 14, 118, P.ink); line(g, x + 1, 103, x + 15, 118, P.red); px(g, x, 102, P.ink);
      }
      // The safety pin swinging at the collar, and where it should go.
      if (step === 2 && ph === 'aim') {
        const ox = 112, oy = 138;
        for (let i = 0; i < 14; i += 2) px(g, ox + Math.sin(PIN_T) * i, oy + Math.cos(PIN_T) * i, P.lime);
        const ex = ox + Math.sin(ang) * 14, ey = oy + Math.cos(ang) * 14;
        line(g, ox, oy, ex, ey, P.s4); line(g, ox + 1, oy, ex + 1, ey, P.s2); ellipse(g, ex, ey, 2, 2, P.gold2); ring(g, ox, oy, 2, P.s4);
      }
      // A cold streak of reflection across the glass.
      g.globalAlpha = 0.08; poly(g, [[150, MY0], [170, MY0], [110, MY1], [90, MY1]], P.white); g.globalAlpha = 1;
      g.restore();
      // Spike gauge on the tiles, right of the mirror.
      if (step === 0) {
        const x = 212, y0 = 40, y1 = 160, yv = v => y1 - v * (y1 - y0);
        rect(g, x - 1, y0 - 1, 10, y1 - y0 + 3, P.ink); rect(g, x, y0, 8, y1 - y0 + 1, P.s0);
        rect(g, x, yv(ZONE[1]), 8, yv(ZONE[0]) - yv(ZONE[1]), P.forest); rect(g, x, yv(0.69), 8, 1, P.lime);
        rect(g, x, yv(Math.min(1, h)), 8, y1 - yv(Math.min(1, h)) + 1, h > ZONE[1] ? P.red : P.amber);
        text(g, '▲', x + 4, y0 - 10, P.s3, { align: 'center' });
      }
      // Eyeliner bar on the counter.
      if (step === 1 && ph !== 'res') {
        const x0 = 72, w = 112, y = 190;
        rect(g, x0 - 1, y - 1, w + 2, 6, P.ink); rect(g, x0, y, w, 4, P.s1);
        rect(g, x0 + w * 0.43, y, w * 0.14, 4, P.forest); rect(g, x0 + w / 2, y, 1, 4, P.lime);
        rect(g, x0 + pos * w - 1, y - 3, 3, 10, P.amber);
      }
      // Step tally top left of the mirror.
      for (let i = 0; i < 3; i++) {
        const s = steps[i], col = s === 'p' ? P.amber : s === 'g' ? P.lime : s === 'x' ? P.red : i === step && (T * 3 | 0) % 2 ? P.s4 : P.s1;
        rect(g, 10, 30 + i * 14, 34, 11, P.ink); rect(g, 11, 31 + i * 14, 32, 9, col);
        text(g, ['HAIR', 'EYES', 'PIN'][i], 27, 32 + i * 14, P.ink, { align: 'center' });
      }
      parts.draw(g); pops.draw(g);
      if (ph === 'intro' && step < 3) { rect(g, 0, 84, W, 24, P.ink); text(g, STEPN[step], W / 2, 89, P.amber, { align: 'center', scale: 2, shadow: P.blood }); }
      if (ph === 'res') text(g, label, W / 2, 150, lcol, { align: 'center', scale: 2, shadow: P.ink });
      const how = step === 0 ? ['HOLD ▲ TO SPIKE IT UP', 'LET GO IN THE GREEN, NOT TOO TALL'] : step === 1 ? ['Ⓐ WHEN THE PENCIL IS DEAD CENTRE', 'ONE STEADY LINE'] : ['Ⓐ WHEN THE PIN SWINGS ONTO', 'THE DOTTED LINE'];
      hudStrip(g, how[0], how[1]);
    },
    auto() {
      if (m.done || ph !== 'aim') return [];
      if (step === 0) return h < 0.688 && t > 0.15 ? ['up'] : [];
      if (step === 1) return t > 0.4 && Math.abs(pos - 0.5) < 0.03 ? tap('a') : [];
      return t > 0.4 && Math.abs(ang - PIN_T) < 0.045 ? tap('a') : [];
    },
  };
  return m;
}

// ================================================================= V. SNEAKING OUT
const WORLD = 800, GOAL = 752, SPEED = 52;
const FLOOR = 190;
function houseBg() {
  return bake('jos:house', WORLD, H, g => {
    rect(g, 0, 0, WORLD, H, P.ink);
    rect(g, 0, 13, WORLD, 17, '#100d14');
    // Walls by room.
    rect(g, 0, 30, 180, 140, '#17192b');
    rect(g, 180, 30, 390, 140, '#3a2a34'); for (let x = 180; x < 570; x += 8) rect(g, x, 30, 3, 140, '#42303a');
    rect(g, 570, 30, 230, 140, '#2c2a22'); rect(g, 570, 120, 230, 50, '#3a3426'); rect(g, 570, 118, 230, 3, P.brown2);
    rect(g, 0, 166, WORLD, 4, P.brown2); rect(g, 0, 166, WORLD, 1, P.brown3);
    // Floor.
    rect(g, 0, 170, WORLD, 34, P.brown0); for (let x = 0; x < WORLD; x += 26) rect(g, x, 170, 1, 34, P.brown1); rect(g, 0, 186, WORLD, 1, P.brown1);
    rect(g, 200, 176, 350, 18, P.blood); for (let x = 204; x < 546; x += 8) { px(g, x, 180, P.amber); px(g, x + 4, 189, P.amber); } rect(g, 200, 176, 350, 1, P.red);
    // Bedroom: posters and the mattress.
    rect(g, 30, 60, 26, 36, P.red); poly(g, [[43, 64], [37, 80], [43, 79], [39, 92], [50, 74], [44, 75], [48, 64]], P.amber);
    rect(g, 70, 70, 30, 24, P.cream); text(g, 'NO', 85, 76, P.red, { align: 'center' });
    rect(g, 20, 156, 90, 14, P.s1); rect(g, 20, 156, 90, 2, P.s3); rect(g, 24, 151, 24, 7, P.s4);
    // Doorframes.
    for (const x of [176, 566]) { rect(g, x - 4, 60, 10, 110, P.brown2); rect(g, x - 4, 60, 2, 110, P.brown3); }
    // Hallway: family photos.
    for (const [x, y] of [[214, 62], [246, 76], [384, 64], [420, 78], [540, 66]]) {
      rect(g, x, y, 20, 16, P.gold1); rect(g, x + 2, y + 2, 16, 12, '#8fc8e0'); rect(g, x + 2, y + 10, 16, 4, P.green);
      ellipse(g, x + 7, y + 8, 2, 2, '#efc29a'); ellipse(g, x + 12, y + 8, 2, 2, '#efc29a'); rect(g, x + 5, y + 10, 10, 4, P.red);
    }
    // TV room door and kitchen doorway (dark until lit).
    rect(g, 298, 68, 56, 102, P.brown2); rect(g, 302, 72, 48, 98, '#0a0a12');
    rect(g, 468, 68, 54, 102, P.brown2); rect(g, 472, 72, 46, 98, '#0c0c10');
    text(g, 'KITCHEN', 495, 58, P.s2, { align: 'center' });
    // Foyer: coat rack, mat, the front door with a porch light in its window.
    rect(g, 626, 70, 3, 96, P.brown1); for (const s of [-1, 1]) line(g, 627, 74, 627 + s * 8, 70, P.brown1);
    blob(g, [{ x: 620, y: 96, rx: 7, ry: 16, h: 6 }], [P.ink, P.navy, P.indigo, P.violet, P.purple]);
    rect(g, 734, 184, 50, 6, '#3a3022');
    rect(g, 744, 66, 46, 104, P.brown1); rect(g, 748, 70, 38, 100, P.brown2); rect(g, 748, 70, 2, 100, P.brown3);
    rect(g, 756, 78, 22, 20, P.amber); rect(g, 766, 78, 2, 20, P.brown1); rect(g, 756, 87, 22, 2, P.brown1);
    rect(g, 754, 108, 26, 24, P.brown1); rect(g, 754, 138, 26, 24, P.brown1); ellipse(g, 779, 124, 2, 2, P.gold2);
  });
}

export function sneak(ctx, R, cap) {
  const parts = Particles(), pops = Pops();
  const mk = (who, door, zone, cp, t0) => ({ who, door, zone, cp, st: 'tv', t: t0, dur: 1.6 + R() * 1.6 });
  const watchers = [mk('mom', [302, 350], [222, 420], 40, 0), mk('dad', [472, 518], [458, 600], 440, 1.0)];
  let x = 40, T = 0, moving = false, walkT = 0, caught = 0, caughtT = 0, caughtBy = null;
  const finish = ok => { if (m.done) return; m.done = true; m.pass = ok; if (ok) m.score += Math.max(300, 1000 + Math.round(Math.max(0, cap - T) * 40) - caught * 150); };
  const tick = w => {
    w.t += 1 / 60;
    if (w.st === 'tv' && w.t >= w.dur) { w.st = 'turn'; w.t = 0; ctx.A.noteNow('fmSlap', 40, 0.25, 0.9); ctx.A.noteNow('sqThin', 47, 0.2, 0.5); }
    else if (w.st === 'turn' && w.t >= 0.7) { w.st = 'look'; w.t = 0; w.dur = 1.0 + R() * 0.8; }
    else if (w.st === 'look' && w.t >= w.dur) { w.st = 'tv'; w.t = 0; w.dur = 1.5 + R() * 1.8; }
  };
  const inZone = (w, xx) => xx + 6 >= w.zone[0] && xx - 6 <= w.zone[1];
  const m = {
    done: false, pass: false, score: 0,
    update(dt) {
      T += dt; parts.update(dt); pops.update(dt);
      for (const w of watchers) tick(w);
      if (m.done) return;
      if (caughtT > 0) { caughtT -= dt; if (caughtT <= 0) { x = caughtBy.cp; caughtBy.st = 'tv'; caughtBy.t = 0; caughtBy.dur = 2.4; } return; }
      const I = ctx.I;
      const dx = (I.down('right') ? SPEED : 0) - (I.down('left') && !I.down('right') ? SPEED * 0.8 : 0);
      moving = dx !== 0;
      x = Math.max(24, Math.min(WORLD - 20, x + dx * dt));
      if (moving) walkT += dt;
      for (const w of watchers) if (w.st === 'look' && moving && inZone(w, x)) {
        caught++; caughtT = 1.3; caughtBy = w; ctx.sfx('alarm'); ctx.shake(3); ctx.flash(0.3);
        break;
      }
      if (x >= GOAL) { ctx.sfx('coin'); finish(true); }
      else if (T >= cap) finish(false);
    },
    draw(g) {
      const cam = Math.round(Math.max(0, Math.min(WORLD - W, x - 100)));
      g.drawImage(houseBg(), -cam, 0);
      for (const w of watchers) {
        const [d0, d1] = w.door, cx = (d0 + d1) / 2 - cam, look = w.st === 'look', turn = w.st === 'turn';
        if (cx < -80 || cx > W + 80) continue;
        if (w.who === 'mom') {
          const fl = tvFlicker(T);
          g.globalAlpha = 0.55; rect(g, d0 - cam, 72, d1 - d0, 98, fl); g.globalAlpha = 1;
          rect(g, d0 - cam, 142, d1 - d0, 28, P.brown1); rect(g, d0 - cam, 142, d1 - d0, 2, P.brown3);
          const hx = cx + (turn ? -2 : look ? -4 : 3);
          blob(g, [{ x: cx, y: 140, rx: 11, ry: 9, h: 7 }, { x: hx, y: 124, rx: 7, ry: 8, h: 6, z: 3 }], [P.ink, P.ink, P.deep, P.s0, P.s1], { rim: fl });
          for (let i = 0; i < 3; i++) ellipse(g, hx - 5 + i * 5, 116, 2, 2, P.pink);
          if (look) { px(g, hx - 3, 124, P.white); px(g, hx + 2, 124, P.white); }
        } else {
          rect(g, d0 + 22 - cam, 76, 22, 70, P.cream); g.globalAlpha = 0.3; rect(g, d0 - cam, 72, d1 - d0, 98, P.cream); g.globalAlpha = 1;
          const bend = w.st === 'tv' ? 8 : 0, hx = cx - 6 - (look ? 2 : 0);
          blob(g, [{ x: cx - 6, y: 142, rx: 10, ry: 18, h: 8 }, { x: hx + bend, y: 116 + bend, rx: 7, ry: 7, h: 6, z: 3 }], [P.ink, P.ink, P.deep, P.s0, P.s1], { rim: P.cream });
          if (look) { px(g, hx - 3, 116, P.white); px(g, hx + 2, 116, P.white); }
        }
        // Telegraph and gaze.
        if (turn && (T * 8 | 0) % 2) text(g, '!', cx, 46, P.amber, { align: 'center', scale: 2, shadow: P.ink });
        if (look) {
          g.globalAlpha = 0.2;
          poly(g, [[d0 - cam, 170], [d1 - cam, 170], [w.zone[1] - cam, 204], [w.zone[0] - cam, 204]], P.ice);
          poly(g, [[d0 - cam, 80], [w.zone[0] - cam, 60], [w.zone[0] - cam, 204], [d0 - cam, 170]], P.ice);
          poly(g, [[d1 - cam, 80], [w.zone[1] - cam, 60], [w.zone[1] - cam, 204], [d1 - cam, 170]], P.ice);
          g.globalAlpha = 1;
          text(g, w.who === 'mom' ? 'MOM IS LOOKING' : 'HE IS LOOKING', cx, 46, P.red, { align: 'center', shadow: P.ink });
        }
      }
      // The kid, tiptoeing, with his bag. Drawn at 2x.
      const sx = x - cam;
      g.globalAlpha = 0.45; ellipse(g, sx, FLOOR + 1, 12, 3, P.ink); g.globalAlpha = 1;
      if (!(caughtT > 0 && (T * 10 | 0) % 2)) {
        const f = moving ? 1 + ((walkT * 5) | 0) % 2 : 0, s = JESUS[f];
        blob(g, [{ x: sx - 11, y: FLOOR - 22, rx: 6, ry: 8, h: 6 }], [P.ink, '#3a0610', P.blood, P.red, '#ff6a5e'], { rim: P.amber });
        g.drawImage(s, 0, 0, s.width, s.height, Math.round(sx - s.width), FLOOR - s.height * 2, s.width * 2, s.height * 2);
      }
      if (x > GOAL - 120 && (T * 3 | 0) % 2) text(g, 'FRONT DOOR ▶', 760 - cam, 52, P.amber, { align: 'center', shadow: P.ink });
      if (caughtT > 0) {
        rect(g, 20, 78, 216, 30, P.blood); rect(g, 20, 78, 216, 1, P.pink); rect(g, 20, 107, 216, 1, P.pink);
        text(g, caughtBy.who === 'mom' ? 'BACK TO YOUR ROOM!' : 'WHERE YOU GOING?!', W / 2, 87, P.white, { align: 'center', scale: 1, shadow: P.ink });
        text(g, 'CAUGHT', W / 2, 97, P.cream, { align: 'center' });
      }
      parts.draw(g); pops.draw(g);
      rect(g, 0, 204, W, 20, P.ink); rect(g, 0, 204, W, 1, P.s1);
      text(g, 'HOLD ▶ TO SNEAK · FREEZE WHEN THEY LOOK', 8, 207, P.s3);
      text(g, 'CAUGHT ' + caught, 8, 216, caught ? P.red : P.s2);
      // Progress strip: you, the two doors, the exit.
      const bx = 70, bw = 80; rect(g, bx, 218, bw, 1, P.s1);
      for (const w of watchers) rect(g, bx + w.zone[0] / WORLD * bw, 217, (w.zone[1] - w.zone[0]) / WORLD * bw, 3, w.st === 'look' ? P.red : P.s0);
      rect(g, bx + x / WORLD * bw - 1, 215, 3, 6, P.amber); rect(g, bx + bw - 2, 215, 2, 6, P.lime);
      timeBar(g, 160, 216, 88, 1 - T / cap);
    },
    auto() {
      if (m.done || caughtT > 0) return [];
      for (const w of watchers) {
        const danger = w.st === 'turn' || w.st === 'look' || (w.st === 'tv' && w.dur - w.t < 0.12);
        if (danger && (inZone(w, x) || inZone(w, x + SPEED * 0.3))) return [];
      }
      return ['right'];
    },
  };
  return m;
}
