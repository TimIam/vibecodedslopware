// Track 8, "C.R.E.A.M.": STACK IT STRAIGHT. An arcade stacker on a bodega counter. A bundle of
// bills slides back and forth over the stack; Ⓐ drops it. Whatever hangs over the edge is
// sliced off and flutters away, and the next bundle is only as wide as what landed. Land one
// dead on (within a pixel) to keep the full width; three in a row grows it back a little. Stack
// to the line before the bill comes due. The camera climbs with the stack, from the counter
// past the brick to the rooftops.
//   Chamber 22 'Rent': 12 high.  Chamber 23 'Light Bill': 15 high, faster.
//   Chamber 24 'Phone Bill': 18 high, fastest, and the wind sways the stack.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, sky, stars, skyline, drawStrip, rng, bake, ball } from '../gfx.js';
import { text } from '../font.js';
import { fighter, FIGHTERS } from '../art.js';
import { Pops, Particles, banner, beatLamp } from '../hud.js';
import { tower } from '../cine.js';

const BH = 8;                         // bundle height
const FLOOR = 196;                    // screen y of the counter top before the camera climbs
const BGH = 330, COUNTER = 290;       // background strip height, counter top inside it
const XMIN = 18, XMAX = 238;
const ROUNDS = [
  { target: 12, width: 64, speed: 60, accel: 1.5, time: 40, wind: 0, bill: 'RENT', late: 'THE RENT IS LATE', amount: '$650' },
  { target: 15, width: 56, speed: 85, accel: 2, time: 42, wind: 0, bill: 'LIGHT BILL', late: 'THE LIGHTS WENT OUT', amount: '$84' },
  { target: 18, width: 52, speed: 105, accel: 2.5, time: 48, wind: 1, bill: 'PHONE BILL', late: 'THE PHONE GOT CUT OFF', amount: '$61' },
];

// The building, bottom to top: the bodega inside, brick, the roof, the sky over the river.
function backdrop() {
  return bake('cream:bg', W, BGH, g => {
    sky(g, 0, 130, [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    stars(g, 0, { n: 50, seed: 81, y1: 90 });
    ball(g, 206, 30, 10, 10, [P.s2, P.s3, P.s4, P.cream, P.white]);
    drawStrip(g, skyline(83, 44, '#120f1a', P.gold3, { tall: 1.3 }), 30, 78);
    // The Iron Label's gold record, far off.
    rect(g, 52, 60, 10, 62, '#0f0d0b'); ellipse(g, 57, 50, 7, 7, P.gold2); ellipse(g, 57, 50, 2, 2, P.ink);
    // Rooftop parapet and a water tower.
    rect(g, 0, 120, W, 12, P.s0); rect(g, 0, 120, W, 2, P.s2);
    rect(g, 196, 82, 30, 30, P.brown2); for (let x = 198; x < 226; x += 4) rect(g, x, 82, 1, 30, P.brown1);
    poly(g, [[193, 82], [211, 70], [229, 82]], P.brown1); for (const x of [199, 211, 222]) rect(g, x, 112, 2, 8, P.s1);
    // Brick.
    rect(g, 0, 132, W, COUNTER - 132, '#5a2a18');
    for (let y = 132; y < COUNTER; y += 4) for (let x = (y / 4 % 2) * 4; x < W; x += 8) rect(g, x, y, 1, 4, '#3e1c10');
    for (let y = 132; y < COUNTER; y += 4) rect(g, 0, y, W, 1, '#4a2214');
    const r = rng(82);
    for (const wy of [142, 182]) for (const wx of [14, 66, 160, 212]) {
      const lit = r() < 0.55;
      rect(g, wx - 2, wy - 2, 34, 28, '#2a120a'); rect(g, wx, wy, 30, 24, lit ? '#e8a640' : '#1a1410');
      if (lit) { rect(g, wx, wy, 30, 2, P.gold3); rect(g, wx + 4, wy + 6, 8, 18, '#b0702a'); }
      rect(g, wx + 14, wy, 2, 24, '#2a120a'); rect(g, wx, wy + 11, 30, 2, '#2a120a');
    }
    // Fire escape.
    for (const y of [170, 210]) { rect(g, 8, y, 50, 2, P.s1); for (let x = 8; x < 58; x += 4) rect(g, x, y - 8, 1, 8, P.s1); rect(g, 8, y - 8, 50, 1, P.s1); }
    line(g, 12, 172, 52, 208, P.s1);
    // The bodega: awning, sign, shelves, register.
    rect(g, 0, 222, W, 6, P.red); for (let x = 0; x < W; x += 12) rect(g, x, 222, 6, 6, P.cream);
    rect(g, 0, 228, W, COUNTER - 228, '#1c1610');
    for (const sy of [236, 254, 272]) {
      rect(g, 0, sy + 12, W, 2, P.brown2);
      for (let x = 4; x < W - 6; x += 7) { const c = [P.red, P.amber, P.lime, P.cyan, P.orange, P.cream, P.pink][(x * 3 + sy) % 7]; rect(g, x, sy + 4 + (x % 3), 5, 8 - (x % 3), c); }
    }
    rect(g, 70, 230, 116, 10, P.ink); text(g, 'CHECKS CASHED', 128, 231, P.lime, { align: 'center' });
    // Counter.
    rect(g, 0, COUNTER, W, BGH - COUNTER, P.brown1); rect(g, 0, COUNTER, W, 3, P.brown3); rect(g, 0, COUNTER + 3, W, 1, P.brown0);
    for (let x = 0; x < W; x += 24) rect(g, x, COUNTER + 4, 1, BGH, P.brown0);
    // Register at the left end of the counter.
    rect(g, 6, COUNTER - 18, 26, 18, P.s2); rect(g, 6, COUNTER - 18, 26, 2, P.s3); rect(g, 10, COUNTER - 26, 18, 8, P.s1); rect(g, 12, COUNTER - 24, 14, 4, '#0e2a1a');
    text(g, '$', 15, COUNTER - 25, P.lime);
  });
}

// One bundle of bills, w wide: green, a paper band round the middle, stacked-edge lines.
function bundle(g, x, y, w, hi = false) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w);
  if (w <= 0) return;
  rect(g, x, y, w, BH, hi ? '#4fa848' : P.green);
  rect(g, x, y, w, 1, P.lime); rect(g, x, y + BH - 1, w, 1, P.forest);
  for (const ly of [3, 5]) rect(g, x + 1, y + ly, w - 2, 1, '#2f6e2c');
  if (w > 10) { const bx = x + Math.round(w / 2) - 3; rect(g, bx, y, 6, BH, P.cream); rect(g, bx, y, 6, 1, P.white); rect(g, bx, y + BH - 1, 6, 1, P.s3); px(g, bx + 2, y + 3, P.green); px(g, bx + 3, y + 4, P.green); }
  rect(g, x, y, 1, BH, P.forest); rect(g, x + w - 1, y, 1, BH, P.forest);
}

export default {
  id: 'cream', track: 8, song: 'cream', name: 'C.R.E.A.M.', title: 'STACK IT STRAIGHT', master: 'RAEKWON',
  chambers: ['Rent', 'Light Bill', 'Phone Bill'],
  blurb: 'Stack the bundles straight, up to the line, before the bill comes due. Overhang gets cut off, so every miss makes the next bundle thinner. Dead-on drops keep it wide.',
  how: ['Ⓐ DROP THE BUNDLE', 'OVERHANG IS CUT', 'DEAD ON: FULL WIDTH', 'REACH THE LINE'],
  par: [6000, 11000, 15500, 19500],
  restartSong: false,
  make(ctx) {
    const cfg = ROUNDS[ctx.round], R = ctx.rng, pops = Pops(), parts = Particles();
    const stack = [{ x: 128 - cfg.width / 2, w: cfg.width }];       // index 0 is the base bundle, already down
    let slide = { x: XMIN, w: cfg.width, dir: 1 }, falling = null, flutter = [];
    let score = 0, streak = 0, perfects = 0, t = 0, time = cfg.time, cam = 0, done = false;
    const level = () => stack.length - 1;                          // bundles stacked on the base
    const sway = i => cfg.wind ? Math.sin(t * 1.3) * Math.min(16, i * 0.95) + Math.sin(t * 3.1 + i * 0.2) * Math.min(3, i * 0.15) : 0;
    const topX = () => { const i = stack.length - 1; return stack[i].x + sway(i); };
    const speed = () => cfg.speed + cfg.accel * level();
    const screenY = i => FLOOR - (i + 1) * BH + cam;               // top edge of layer i
    const sliderY = () => screenY(stack.length) - 18;

    function land() {
      const i = stack.length, top = stack[i - 1], tx = topX(), sw = falling.w, sx = falling.x;
      falling = null;
      let lo = Math.max(sx, tx), hi = Math.min(sx + sw, tx + top.w);
      if (Math.abs(sx - tx) <= 1.5) { lo = tx; hi = tx + Math.min(sw, top.w); }
      const w = hi - lo;
      if (w <= 0.5) {
        // Clean miss: the whole bundle goes over the side.
        flutter.push({ x: sx, y: screenY(i), w: sw, vx: (sx < tx ? -1 : 1) * 40, vy: -20, t: 0, spin: R() * 6 });
        ctx.sfx('miss'); ctx.shake(4);
        done = true;
        inst.result = { win: false, score, lines: ['THE STACK FELL', `STACKED ${level()} / ${cfg.target}`, `DEAD-ON DROPS ${perfects}`] };
        return;
      }
      const perfect = Math.abs(sx - tx) <= 1.5;
      let nw = w;
      if (perfect) {
        streak++; perfects++;
        if (streak % 3 === 0) { nw = Math.min(cfg.width, w + 4); pops.add('WIDER!', 128, screenY(i) - 14, P.lime); }
        const pts = 100 + 50 * Math.min(streak, 6);
        score += pts; ctx.sfx('perfect'); ctx.sfx('cash', 0.6);
        pops.add('DEAD ON! ' + pts, lo + w / 2, screenY(i) - 6, P.amber);
        parts.burst(lo + w / 2, screenY(i), 10, [P.gold3, P.lime, P.white], 70, 0.5, 60);
      } else {
        streak = 0; ctx.sfx('drop');
        // The sliced overhang flutters down as loose bills.
        if (sx < lo) flutter.push({ x: sx, y: screenY(i), w: lo - sx, vx: -30 - R() * 20, vy: -30, t: 0, spin: R() * 6 });
        if (sx + sw > hi) flutter.push({ x: hi, y: screenY(i), w: sx + sw - hi, vx: 30 + R() * 20, vy: -30, t: 0, spin: R() * 6 });
        ctx.sfx('slash', 0.5);
      }
      score += 40 + 6 * i;
      stack.push({ x: lo - sway(i), w: perfect ? nw : w });
      if (level() >= cfg.target) {
        done = true;
        const bonus = Math.round(stack[stack.length - 1].w * 15 + time * 20);
        score += bonus; ctx.sfx('cash'); ctx.flash(0.4);
        pops.add('PAID IN FULL!', 128, 60, P.amber, 1.4);
        inst.result = { win: true, score, lines: [`${cfg.bill} PAID`, `DEAD-ON DROPS ${perfects}`, `WIDTH LEFT ${Math.round(stack[stack.length - 1].w)}`, `BONUS ${bonus}`] };
        return;
      }
      // Next bundle comes in from alternate sides, as wide as what landed.
      const from = i % 2 ? XMAX - stack[stack.length - 1].w : XMIN;
      slide = { x: from, w: stack[stack.length - 1].w, dir: i % 2 ? -1 : 1 };
    }

    const inst = {
      result: null,
      get stack() { return stack; },   // for tests
      update(dt) {
        t += dt;
        pops.update(dt); parts.update(dt);
        for (const f of flutter) { f.t += dt; f.vy = Math.min(f.vy + 120 * dt, 46); f.x += (f.vx + Math.sin(f.t * 5 + f.spin) * 30) * dt; f.vx *= 1 - dt * 0.8; f.y += f.vy * dt; }
        for (let i = flutter.length - 1; i >= 0; i--) if (flutter[i].t > 3) flutter.splice(i, 1);
        // The camera keeps the top of the stack about two-thirds up the screen.
        const want = Math.max(0, (stack.length) * BH - 62);
        cam += (want - cam) * Math.min(1, dt * 4);
        if (done) return;
        time -= dt;
        if (time <= 0) { time = 0; done = true; ctx.sfx('alarm'); inst.result = { win: false, score, lines: [cfg.late, `STACKED ${level()} / ${cfg.target}`, `DEAD-ON DROPS ${perfects}`] }; return; }
        if (falling) {
          falling.y += dt * 420;
          if (falling.y >= screenY(stack.length)) land();
          return;
        }
        if (ctx.I.hit('a')) { falling = { x: slide.x, w: slide.w, y: sliderY() }; ctx.sfx('flip'); return; }
        slide.x += slide.dir * speed() * dt;
        if (slide.x < XMIN) { slide.x = XMIN + (XMIN - slide.x); slide.dir = 1; }
        if (slide.x + slide.w > XMAX) { slide.x = XMAX - slide.w - (slide.x + slide.w - XMAX); slide.dir = -1; }
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); t += dt; for (const f of flutter) { f.t += dt; f.y += f.vy * dt; } },
      draw(g) {
        const beat = ctx.beat();
        g.drawImage(backdrop(), 0, Math.round(FLOOR - COUNTER + cam));
        // Raekwon's shadow at the register, nodding to the beat.
        const fy = Math.round(FLOOR + cam);
        if (fy < H + 60) {
          // Behind the counter: only his top half shows.
          const f = fighter({ ...FIGHTERS.clan, rim: P.orange, head: 'bandana', hair: RAMP.red }, (beat | 0) % 2 ? 'stand' : 'breath', 0.8);
          g.save(); g.beginPath(); g.rect(0, 0, W, fy); g.clip(); g.drawImage(f, 214, fy - f.height + 18); g.restore();
        }
        // Wind streaks.
        if (cfg.wind) {
          const r = rng(5), dir = Math.cos(t * 1.3) > 0 ? 1 : -1;
          for (let i = 0; i < 26; i++) { const y = 20 + r() * 180, x = ((r() * W + t * 160 * dir) % (W + 40) + W + 40) % (W + 40) - 20; g.globalAlpha = 0.3; rect(g, x, y, 10 + r() * 14, 1, P.s4); g.globalAlpha = 1; }
          text(g, dir > 0 ? 'WIND ▶' : '◀ WIND', 250, 28, P.s4, { align: 'right', shadow: P.ink });
        }
        // The line to reach.
        const ly = screenY(cfg.target);
        if (ly > 12 && ly < H) {
          for (let x = 0; x < W; x += 6) rect(g, x, ly - 1, 3, 1, P.gold2);
          text(g, 'PAID', 4, ly - 9, P.gold3, { shadow: P.ink }); text(g, 'PAID', W - 4, ly - 9, P.gold3, { align: 'right', shadow: P.ink });
        }
        // The stack.
        for (let i = 0; i < stack.length; i++) { const y = screenY(i); if (y > H || y < -BH) continue; bundle(g, stack[i].x + sway(i), y, stack[i].w); }
        for (const f of flutter) {
          const k = Math.abs(Math.cos(f.t * 6 + f.spin));
          if (f.t > 2.4 && (f.t * 16 | 0) % 2) continue;
          const w = Math.max(2, f.w * (0.3 + 0.7 * k));
          rect(g, f.x + (f.w - w) / 2, f.y, w, k > 0.5 ? 4 : 2, k > 0.5 ? P.green : P.lime);
          if (k > 0.5 && w > 6) rect(g, f.x + f.w / 2 - 1, f.y, 2, 4, P.cream);
        }
        // The sliding (or falling) bundle, with a guide down to the stack.
        if (!done) {
          const b = falling || slide, y = falling ? falling.y : sliderY();
          if (!falling) { g.globalAlpha = 0.25; rect(g, b.x, y + BH, 1, screenY(stack.length) - y - BH, P.cream); rect(g, b.x + b.w - 1, y + BH, 1, screenY(stack.length) - y - BH, P.cream); g.globalAlpha = 1; }
          bundle(g, b.x, y, b.w, (t * 8 | 0) % 2 === 0);
        }
        parts.draw(g); pops.draw(g);
        // The bill: what's due and when.
        ctx.bar(g, score, `${level()}/${cfg.target}`);
        rect(g, 6, 17, 84, 32, P.ink); rect(g, 7, 18, 82, 30, P.cream); rect(g, 7, 18, 82, 1, P.white);
        for (let x = 9; x < 87; x += 4) px(g, x, 47, P.s3);
        text(g, cfg.bill, 11, 21, P.blood); text(g, cfg.amount, 85, 21, P.ink, { align: 'right' });
        const sec = Math.ceil(time), low = time < 10;
        if (!(low && (t * 4 | 0) % 2 && !done)) text(g, 'DUE IN 0:' + String(sec).padStart(2, '0'), 11, 33, low ? P.red : P.s1);
        rect(g, 11, 43, 74 * Math.min(1, level() / cfg.target), 2, P.green);
        if (streak > 1 && !done) text(g, 'STREAK ' + streak, 250, 17, P.amber, { align: 'right', shadow: P.ink });
        beatLamp(g, 128, 24, beat, P.lime);
        if (level() === 0 && !falling && t < 3 && (t * 3 | 0) % 2) banner(g, 'STACK IT STRAIGHT', 66, P.amber, P.forest);
      },
      // Bot: drop the moment the slider lines up with the top of the stack.
      auto() {
        if (done || falling) return [];
        return Math.abs(slide.x - topX()) <= Math.max(0.9, speed() / 60 * 0.5) ? ['a'] : [];
      },
    };
    return inst;
  },
};
