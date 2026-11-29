// Track 11, "Wake Me Up When September Ends": THE LAST LEAVES. The big tree at the edge of
// town at dusk. The last leaves of summer let go and flutter down; walk under them and catch
// them. Every leaf caught turns into a small memory (a bike, a kite, a baseball, an ice cream,
// the swing, the dog) that joins the row at the bottom of the screen. The light goes as the song
// plays, and near the end the rain comes in and the leaves fall faster and straighter.
// Nothing punishes a miss: a missed leaf just settles on the grass.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, sky, stars, houses, drawStrip, outline, mix, rng } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob, JESUS } from '../art.js';
import { topBar, Pops, Particles } from '../hud.js';

const GROUND = 206;          // Jesus's feet
const CATCH_Y0 = 166, CATCH_Y1 = 192, CATCH_X = 13;
const SPEED = 104;           // walking speed, px/s
const NOTES = [79, 81, 83, 86, 88, 91, 93, 95, 98];   // G major pentatonic, rising with the streak
// The canopy's leaf clumps, in screen space: [x, y, radius].
const CLUMPS = [[70, 62, 20], [100, 42, 22], [128, 28, 19], [158, 40, 22], [188, 58, 20], [84, 86, 15], [116, 70, 18], [148, 72, 17], [176, 88, 14], [50, 80, 12], [208, 78, 12], [130, 50, 15]];

// ----------------------------------------------------------------- baked art (once)
const LEAF_COLS = [[P.blood, P.red], [P.red, P.orange], [P.orange, P.amber], ['#9c6a17', P.gold2]];
let ART = null;
function art() {
  if (ART) return ART;
  // Leaves: 6x5, two flutter frames per colour.
  const leaves = LEAF_COLS.map(([d, l]) => [0, 1].map(f => {
    const [c, g] = canvas(6, 5);
    if (f === 0) { poly(g, [[0, 2.5], [3, 0], [6, 2], [3, 5]], l); line(g, 0, 3, 5, 2, d); px(g, 5, 1, d); }
    else { poly(g, [[0, 2], [3, 1], [6, 2.5], [3, 4]], d); line(g, 1, 2, 5, 3, l); }
    return c;
  }));
  // The canopy: a dozen irregular leaf clumps of different sizes in dark autumn reds and
  // ambers, each made of small tufts, with sky showing between them. Seven versions, each with
  // more tufts gone, so the tree visibly lets go through the song. Clumps are in screen space.
  const CX = 13, CY = 7, CW = 230, CH = 110, r = rng(1109);
  const tufts = [];
  CLUMPS.forEach(([sx, sy, size], ci) => {
    const n = 4 + Math.round(size / 3.5);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * size * 0.72;
      const rx = 4 + r() * (size * 0.38);
      tufts.push({ x: sx - CX + Math.cos(a) * d, y: sy - CY + Math.sin(a) * d * 0.75, rx, ry: rx * (0.65 + r() * 0.3), h: rx * 0.9, drop: r(), ci });
    }
  });
  const canopy = [];
  for (let k = 0; k <= 6; k++) {
    const [c, g] = canvas(CW, CH);
    const keep = tufts.filter(tf => tf.drop >= k * 0.13);
    if (keep.length) blob(g, keep, ['#2a0610', P.blood, P.red, P.orange, P.amber], { amb: 0.2 });
    // Ragged edges twice over, a few holes where the sky gets through, leaf noise inside and out.
    const rr = rng(77 + k);
    for (let pass = 0; pass < 2; pass++) {
      const d = g.getImageData(0, 0, CW, CH), a = d.data;
      const on = (xx, yy) => xx >= 0 && yy >= 0 && xx < CW && yy < CH && a[(yy * CW + xx) * 4 + 3];
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const i = (y * CW + x) * 4;
        if (!a[i + 3]) continue;
        const edge = !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1);
        if ((edge && rr() < 0.42) || (!edge && rr() < 0.012)) a[i + 3] = 0;
      }
      g.putImageData(d, 0, 0);
    }
    const d = g.getImageData(0, 0, CW, CH), a = d.data;
    const on = (xx, yy) => xx >= 0 && yy >= 0 && xx < CW && yy < CH && a[(yy * CW + xx) * 4 + 3];
    for (let i = 0; i < 700; i++) {
      const x = rr() * CW | 0, y = rr() * CH | 0;
      if (on(x, y)) { if (on(x + 1, y + 1)) px(g, x, y, [P.blood, '#2a0610', P.amber, P.red][i % 4]); }
      else if (on(x - 1, y) || on(x + 1, y) || on(x, y + 2)) px(g, x, y, [P.red, P.orange, P.blood][i % 3]);
    }
    canopy.push(outline(c, '#1a0508'));
  }
  // Memory icons, 9x9 each.
  const icon = paint => { const [c, g] = canvas(11, 11); g.translate(1, 1); paint(g); return outline(c, P.ink); };
  const icons = [
    icon(g => { ring(g, 2.5, 6, 2.5, P.s4); ring(g, 6.5, 6, 2.5, P.s4); line(g, 2, 6, 4, 3, P.red); line(g, 4, 3, 7, 3, P.red); line(g, 7, 3, 6, 6, P.red); line(g, 4, 3, 5, 6, P.red); px(g, 7, 2, P.s2); }),          // bike
    icon(g => { poly(g, [[4.5, 0], [8, 3.5], [4.5, 7], [1, 3.5]], P.cyan); line(g, 4, 1, 4, 6, P.ice); line(g, 2, 3, 7, 3, P.ice); line(g, 4, 7, 2, 8, P.amber); px(g, 5, 8, P.red); }),                                 // kite
    icon(g => { ellipse(g, 4.5, 4.5, 4, 4, P.white); line(g, 2, 1, 2, 7, P.red); line(g, 7, 1, 7, 7, P.red); px(g, 3, 4, P.s3); }),                                                                                       // baseball
    icon(g => { poly(g, [[1.5, 4], [7.5, 4], [4.5, 9]], P.tan); line(g, 3, 5, 5, 8, P.brown2); ellipse(g, 4.5, 3, 3.5, 3, P.pink); px(g, 3, 1, P.white); px(g, 5, 0, P.red); }),                                      // ice cream
    icon(g => { line(g, 0, 0, 8, 0, P.brown2); line(g, 2, 0, 2, 6, P.s3); line(g, 6, 0, 6, 6, P.s3); rect(g, 1, 6, 7, 2, P.red); }),                                                                                       // the swing
    icon(g => { ellipse(g, 4, 5, 3.5, 2.5, P.tan); ellipse(g, 7, 3, 2, 2, P.tan); px(g, 8, 1, P.brown2); px(g, 6, 1, P.brown2); px(g, 7, 3, P.ink); line(g, 2, 7, 2, 8, P.brown2); line(g, 6, 7, 6, 8, P.brown2); line(g, 0, 4, 1, 3, P.tan); }), // dog
  ];
  ART = { leaves, canopy, icons, CW, CH };
  return ART;
}
const NAMES = ['THE BIKE', 'THE KITE', 'THE BALLGAME', 'ICE CREAM', 'THE SWING', 'THE DOG'];

export default {
  id: 'september', track: 11, song: 'september', name: 'Wake Me Up When September Ends', title: 'THE LAST LEAVES',
  blurb: 'Summer is letting go of the big tree at the edge of town. Catch the last leaves before they reach the grass; each one is a memory. The rain is coming.',
  how: ['◀ ▶ WALK', 'CATCH THE LEAVES', 'STREAKS SCORE', 'MISSES ARE OK'],
  par: [2500, 5000, 7500, 10000],
  restartSong: true,
  make(ctx) {
    const A = art(), R = ctx.rng, pops = Pops(), parts = Particles();
    const DUR = Math.max(30, ctx.song && ctx.song.len ? ctx.song.len : 46);
    const RAIN = DUR * 0.66, STOP = DUR - 3.2;
    // The schedule: when each leaf lets go, deterministic for this attempt.
    const sched = [];
    for (let s = 1.2; s < STOP;) {
      sched.push(s);
      const p = s / STOP;
      if (p > 0.35 && R() < 0.18) sched.push(s + 0.15);   // a pair, now and then
      s += (0.95 - p * 0.38) * (0.8 + R() * 0.45);
    }
    let si = 0, t = 0, score = 0, streak = 0, best = 0, caught = 0, released = 0, done = false, endHold = 0;
    let x = 36, vx = 0, face = 1, dist = 0, reach = 0, rainSaid = 0;
    const leaves = [], ground = [], mem = [], floaters = [];
    const rainDrops = Array.from({ length: 90 }, () => ({ x: R() * 300, y: R() * H, s: 150 + R() * 60 }));

    // A leaf's path is a pure function of its age, so the bot (and the catch test) can predict it.
    const posAt = (l, age) => ({ x: l.x0 + l.drift * age + l.amp * Math.sin(l.ph + l.w * age), y: l.y0 + l.vy * age });
    function spawn() {
      const rain = t > RAIN, p = t / DUR;
      // From one of the leaf clumps.
      const cl = CLUMPS[(R() * CLUMPS.length) | 0], a = R() * 6.283, rr = Math.sqrt(R()) * cl[2] * 0.6;
      const x0 = cl[0] + Math.cos(a) * rr, y0 = cl[1] + Math.sin(a) * rr * 0.7;
      const l = {
        x0, y0, age: 0, c: (R() * 4) | 0,
        vy: rain ? 42 + R() * 14 : 15 + p * 10 + R() * 7,
        amp: rain ? 2 + R() * 3 : 9 + R() * 14, w: rain ? 3 + R() * 2 : 1.5 + R() * 1.2,
        drift: rain ? 9 + R() * 6 : (R() - 0.5) * 8, ph: R() * 6.283,
        land: GROUND - 4 + R() * 16, state: 'fall',
      };
      leaves.push(l); released++;
    }
    function catchLeaf(l, p) {
      l.state = 'caught';
      caught++; streak++; best = Math.max(best, streak);
      const pts = 100 + Math.min(streak, 20) * 10;
      score += pts;
      reach = 0.22;
      pops.add('+' + pts, p.x, p.y - 6, streak >= 10 ? P.amber : P.cream, 0.7);
      parts.burst(p.x, p.y, 5, [LEAF_COLS[l.c][1], P.cream], 26, 0.5, 40);
      ctx.A.noteNow('glock', NOTES[(streak - 1) % NOTES.length] - (t > RAIN ? 5 : 0), 0.4, 0.55);
      // The memory floats down into the row.
      const kind = (caught - 1) % A.icons.length;
      floaters.push({ kind, x: p.x, y: p.y, t: 0 });
      if (caught % 6 === 1 && caught > 1) pops.add(NAMES[kind], p.x, p.y - 18, P.ice, 1.1);
    }

    const inst = {
      result: null,
      get leaves() { return leaves; },
      update(dt) {
        t += dt;
        if (done) return;
        // Walk: quick to start, quick to stop.
        const [ax] = ctx.I.axis();
        const want = ax * SPEED;
        vx += Math.max(-700 * dt, Math.min(700 * dt, want - vx));
        x = Math.max(16, Math.min(W - 16, x + vx * dt));
        if (ax) face = ax;
        dist += Math.abs(vx * dt);
        reach = Math.max(0, reach - dt);
        // Leaves let go on schedule.
        while (si < sched.length && t >= sched[si]) { spawn(); si++; }
        for (const l of leaves) {
          if (l.state !== 'fall') continue;
          l.age += dt;
          const p = posAt(l, l.age);
          if (p.y >= CATCH_Y0 && p.y <= CATCH_Y1 && Math.abs(p.x - x) <= CATCH_X) { catchLeaf(l, p); continue; }
          if (p.y > l.land) {
            l.state = 'ground';
            if (streak >= 5) pops.add('...', p.x, p.y - 8, P.s3, 0.5);
            streak = 0;
            ground.push({ x: p.x, y: l.land, c: l.c, f: (l.ph * 3 | 0) % 2 });
            if (ground.length > 160) ground.shift();
          }
        }
        for (let i = leaves.length - 1; i >= 0; i--) if (leaves[i].state !== 'fall') leaves.splice(i, 1);
        for (const f of floaters) f.t += dt;
        while (floaters.length && floaters[0].t > 0.9) mem.push(floaters.shift().kind);
        for (const d of rainDrops) { d.y += d.s * dt; d.x -= d.s * 0.2 * dt; if (d.y > H) { d.y -= H + 10; d.x = R() * 300; } if (d.x < -10) d.x += 300; }
        if (t > RAIN && !rainSaid) rainSaid = t;
        pops.update(dt); parts.update(dt);
        // The end: the song is over and the last leaf is down.
        if (t >= STOP && si >= sched.length && !leaves.length) endHold += dt;
        if (endHold > 1.0 || t > DUR + 6) {
          done = true;
          const share = released ? caught / released : 0;
          const win = share >= 0.4;
          if (win) score += Math.round(share * 2000);
          inst.result = { win, score, lines: [win ? 'YOU KEPT THE SUMMER' : 'THE LEAVES ALL FELL', `LEAVES CAUGHT ${caught}/${released}`, `BEST STREAK  ${best}`, `MEMORIES     ${caught}`, win ? `KEPT ${Math.round(share * 100)}%` : 'CATCH 40% TO CLEAR'] };
        }
      },
      draw(g) {
        const dusk = Math.min(1, t / DUR), rk = Math.max(0, Math.min(1, (t - RAIN) / 3));
        // Sky: dusk, going dark, then grey with rain.
        sky(g, 13, 160, [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber]);
        if (dusk > 0.05) { g.globalAlpha = dusk * 0.55; sky(g, 13, 160, [P.ink, P.deep, P.navy, P.indigo, P.violet]); g.globalAlpha = 1; }
        stars(g, t, { n: 24, seed: 111, y0: 14, y1: 80, cols: dusk > 0.45 && rk < 1 ? [P.s1, P.s2, P.s3] : [P.indigo, P.violet] });
        if (rk > 0) { g.globalAlpha = rk * 0.85; sky(g, 13, 160, [P.ink, P.deep, P.navy, P.s1, P.s2]); g.globalAlpha = 1; }
        // Striped sun, sinking behind the houses.
        const sy = 150 + dusk * 26;
        for (let y = -22; y < 22; y++) { if (y > 2 && (y % 5) < (y - 2) / 5) continue; const hw = Math.sqrt(484 - y * y); g.globalAlpha = 1 - rk * 0.9; rect(g, 210 - hw, sy + y, hw * 2, 1, y < 0 ? P.amber : P.orange); g.globalAlpha = 1; }
        drawStrip(g, houses(91, 30, '#2a1a30', P.amber, { dark: 0.6 }), 0, 148);
        if (dusk > 0.2) { g.globalAlpha = Math.min(0.6, dusk * 0.6); drawStrip(g, houses(91, 30, P.ink, P.amber, { dark: 0.6 }), 0, 148); g.globalAlpha = 1; }
        // Grass.
        rect(g, 0, 176, W, 48, rk > 0.5 ? '#2a2a18' : '#3a3018');
        for (let xx = 0; xx < W; xx += 3) { px(g, xx, 176 + (xx * 7 % 3), P.brown2); px(g, xx + 1, 186 + (xx * 5 % 9), P.brown1); px(g, xx, 199 + (xx * 11 % 7), P.brown1); }
        // Trunk: thick, flared at the roots, lit from the left. Branches reach into every clump.
        poly(g, [[104, 207], [152, 207], [142, 198], [137, 150], [136, 108], [120, 108], [119, 150], [114, 198]], P.brown0);
        poly(g, [[114, 198], [119, 150], [120, 108], [124, 108], [123, 150], [119, 198]], P.brown1);
        line(g, 121, 112, 120, 196, P.brown2);
        for (let y = 118; y < 196; y += 9) { line(g, 126 + (y % 4), y, 128 + (y % 4), y + 4, P.ink); line(g, 131 - (y % 3), y + 3, 132 - (y % 3), y + 7, P.ink); }
        line(g, 134, 110, 137, 200, P.ink);
        for (const [cx, cy, size] of CLUMPS) {
          const bx = 128 + Math.sign(cx - 128) * 3, by = 112 + Math.abs(cx - 128) * 0.05;
          const mx = (bx + cx) / 2 + (cx - 128) * 0.08, my = (by + cy) / 2 + 6;
          const th = size > 17 ? 4 : 3;
          for (let i = 0; i < th; i++) { line(g, bx - 1 + i, by, mx - 1 + i * 0.7, my, P.brown0); line(g, mx - 1 + i * 0.5, my, cx + i * 0.4, cy, P.brown0); }
          line(g, bx - 1, by, mx - 1, my, P.brown1);
        }
        // The swing hangs from the low right bough.
        poly(g, [[132, 118], [192, 78], [194, 81], [134, 123]], P.brown0); line(g, 132, 118, 192, 78, P.brown1);
        const sw = Math.sin(t * 1.2) * 4;
        line(g, 162, 98, 162 + sw, 156, P.s3); line(g, 176, 89, 176 + sw, 156, P.s3); rect(g, 159 + sw, 156, 20, 3, P.brown2); rect(g, 159 + sw, 156, 20, 1, P.tan);
        // Canopy, thinning as it lets go.
        const k = Math.min(6, Math.floor((released / Math.max(1, sched.length)) * 6.6));
        g.drawImage(A.canopy[k], 128 - A.CW / 2, 7);
        // Darkening over the whole landscape.
        g.globalAlpha = dusk * 0.32 + rk * 0.12; rect(g, 0, 13, W, 198, P.ink); g.globalAlpha = 1;
        // Leaves on the ground.
        for (const l of ground) g.drawImage(A.leaves[l.c][l.f], Math.round(l.x - 3), Math.round(l.y - 2));
        // Jesus, 2x, reaching up on a catch.
        const fr = reach > 0 ? 3 : Math.abs(vx) > 12 ? 1 + ((dist / 12 | 0) % 2) : 0;
        const s = JESUS[fr];
        g.globalAlpha = 0.4; ellipse(g, x, GROUND + 1, 14, 3, P.ink); g.globalAlpha = 1;
        g.save(); g.translate(Math.round(x), 0); if (face < 0) g.scale(-1, 1);
        g.drawImage(s, 0, 0, s.width, s.height, -s.width, GROUND - s.height * 2 + 2, s.width * 2, s.height * 2);
        g.restore();
        // Falling leaves.
        for (const l of leaves) { const p = posAt(l, l.age); g.drawImage(A.leaves[l.c][Math.sin(l.ph + l.w * l.age * 2) > 0 ? 0 : 1], Math.round(p.x - 3), Math.round(p.y - 2)); }
        parts.draw(g);
        // Rain.
        if (rk > 0) {
          g.globalAlpha = 0.35 + rk * 0.4;
          for (let i = 0; i < rainDrops.length * rk; i++) { const d = rainDrops[i]; line(g, d.x, d.y, d.x - 2, d.y + 6, P.s3); }
          for (let i = 0; i < 10 * rk; i++) { const xx = (i * 53 + (t * 97 | 0) * 31) % W, yy = 180 + (i * 17 + (t * 7 | 0) * 13) % 40; px(g, xx, yy, P.s4); px(g, xx - 1, yy - 1, P.s3); px(g, xx + 1, yy - 1, P.s3); }
          g.globalAlpha = 1;
        }
        // Memories drifting down into the row.
        for (const f of floaters) {
          const slot = Math.min(mem.length + floaters.indexOf(f), 23);
          const tx = W - 14 - (23 - slot) * 0 - 4, ty = 212;
          const e = Math.min(1, f.t / 0.9), ee = e * e * (3 - 2 * e);
          g.drawImage(A.icons[f.kind], Math.round(f.x + (tx - f.x) * ee - 5), Math.round(f.y + (ty - f.y) * ee - 5 - Math.sin(e * Math.PI) * 18));
        }
        // The row of memories along the bottom, newest at the right.
        rect(g, 0, 210, W, 14, P.ink); rect(g, 0, 210, W, 1, P.s0);
        const show = mem.slice(-22);
        show.forEach((kind, i) => { const xx = W - 16 - (show.length - 1 - i) * 11; g.globalAlpha = 0.45 + 0.55 * ((i + 1) / show.length); g.drawImage(A.icons[kind], xx - 5, 211); g.globalAlpha = 1; });
        if (mem.length > 22) text(g, '+' + (mem.length - 22), 4, 214, P.s2);
        pops.draw(g);
        if (rainSaid && t - rainSaid < 3) { g.globalAlpha = Math.min(1, (3 - (t - rainSaid)) * 1.5, (t - rainSaid) * 2); text(g, 'AND THEN THE RAIN', W / 2, 120, P.ice, { align: 'center', shadow: P.ink }); g.globalAlpha = 1; }
        if (streak >= 5) text(g, 'STREAK ' + streak, 6, 16, P.amber, { shadow: P.ink });
        topBar(g, 'TRACK 11  SEPTEMBER', score, `${caught}/${released}`);
      },
      // Bot: walk to where the soonest catchable leaf will cross hand height.
      auto() {
        let bestL = null, bestT = 1e9, bestX = x;
        for (const l of leaves) {
          if (l.state !== 'fall') continue;
          const tc = (CATCH_Y0 + 8 - l.y0) / l.vy - l.age;    // time until it reaches the hands
          if (tc < -0.3) continue;
          const p = posAt(l, l.age + Math.max(0, tc));
          const need = Math.abs(p.x - x) / SPEED;
          if (need > Math.max(0, tc) + 0.15) continue;
          if (tc < bestT) { bestT = tc; bestL = l; bestX = p.x; }
        }
        if (!bestL) return [];
        const dx = bestX - x;
        return Math.abs(dx) < 3 ? [] : [dx > 0 ? 'right' : 'left'];
      },
    };
    return inst;
  },
};
