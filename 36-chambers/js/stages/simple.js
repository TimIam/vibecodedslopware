// Track 5, "Can It Be All So Simple": PAPER KITE. A breather between fights. The disciple walks
// the rooftops of the projects flying a paper kite: hold Ⓐ and the wind lifts it, let go and it
// sinks. Fly it through the gold rings; keep it off the rooftops, TV antennas, water towers,
// power lines and pigeons. Every ring sits on a clear line, and everything else sits off it.
//   Chamber 1 'Sunset': gentle.  Chamber 2 'Street Lamps': night, gusts of wind.  Chamber 3
//   'Daybreak': faster, more birds and more clutter, tighter rings.
import { W, H, P, rect, px, line, poly, ellipse, ring, sky, stars, skyline, drawStrip, mix, ball, ditherRect, bake } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, banner } from '../hud.js';
import { tower } from '../cine.js';

const KX = 150, MAN_X = 52, TOP = 24, LIFT = 180, GRAV = 115, VMAX = 80, DRAG = 2.4;
const CH = [
  { speed: 42, need: 8, ry: 13, gap: 132, dy: 40, band: [60, 136], birds: 0.25, obst: 0.55, clear: 26, gust: null, sky: 'sunset' },
  { speed: 50, need: 10, ry: 11, gap: 122, dy: 50, band: [52, 142], birds: 0.45, obst: 0.7, clear: 22, gust: { every: [5, 7], acc: 120 }, sky: 'night' },
  { speed: 58, need: 12, ry: 9, gap: 112, dy: 50, band: [46, 148], birds: 0.75, obst: 0.9, clear: 20, gust: { every: [4, 5.5], acc: 135 }, sky: 'dawn' },
];
const SKIES = {
  sunset: [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber],
  night: [P.ink, P.deep, P.navy, P.indigo, P.violet],
  dawn: [P.indigo, P.violet, P.purple, P.pink, P.cream],
};
const WIDTHS = [48, 56, 64, 72, 80], ROOFS = [176, 182, 188, 194];
const ME = FIGHTERS.disciple, MK = 0.7;

function drawKite(g, x, y, tilt, hist, t) {
  // Tail: bows trailing back along where the kite has been.
  let lx = x, ly = y + 8;
  for (let k = 1; k <= 7; k++) {
    const hy = hist[Math.min(hist.length - 1, k * 3)] ?? y;
    const tx = x - k * 4, ty = hy + 8 + k * 1.5 + Math.sin(t * 7 - k) * 1.5;
    line(g, lx, ly, tx, ty, P.s3);
    if (k % 2 === 0) { rect(g, tx - 1, ty - 1, 3, 2, k % 4 ? P.cream : P.red); }
    lx = tx; ly = ty;
  }
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const pt = (dx, dy) => [x + dx * c - dy * s, y + dx * s + dy * c];
  const T = pt(0, -9), R = pt(6, -1), B = pt(0, 9), Lp = pt(-6, -1), C = pt(0, -1);
  poly(g, [pt(0, -10), pt(7, -1), pt(0, 10), pt(-7, -1)], P.ink);
  poly(g, [T, C, B, Lp], P.red);
  poly(g, [T, R, B, C], P.amber);
  poly(g, [T, R, C], P.gold3);
  line(g, T[0], T[1], B[0], B[1], P.brown1); line(g, Lp[0], Lp[1], R[0], R[1], P.brown1);
}

export default {
  id: 'simple', track: 5, song: 'simple', name: 'Can It Be All So Simple', title: 'PAPER KITE', master: 'RAEKWON',
  chambers: ['Sunset', 'Street Lamps', 'Daybreak'],
  blurb: 'A breather between fights. Fly a paper kite off the project rooftops: hold A and the wind lifts it, let go and it sinks. Thread the gold rings, and keep it off everything else.',
  how: ['HOLD Ⓐ: RISE', 'LET GO: SINK', 'FLY THROUGH RINGS', 'MIND THE WIRES'],
  par: [4000, 5600, 6600, 7500],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = CH[ctx.round], S = cfg.speed, pops = Pops(), parts = Particles();
    const rnd = (a, b) => a + R() * (b - a);
    const pick = a => a[(R() * a.length) | 0];
    const night = cfg.sky === 'night';
    let t = 0, cam = 0, ky = 100, vy = 0, hp = 3, inv = 0, score = 0, got = 0, combo = 0, best = 0, missed = 0, crashes = 0, dead = 0;
    const hist = [];
    // The line: start level, then the rings.
    const rings = [];
    const nodes = [{ wx: -1e9, y: 100 }, { wx: KX + 80, y: 100 }];
    const pathY = wx => {
      let a = nodes[0], b = null;
      for (let i = 1; i < nodes.length; i++) { if (nodes[i].wx >= wx) { b = nodes[i]; break; } a = nodes[i]; }
      if (!b) return a.y;
      if (a.wx < -1e8) return b.y;
      const f = (wx - a.wx) / (b.wx - a.wx);
      return a.y + (b.y - a.y) * (1 - Math.cos(f * Math.PI)) / 2;
    };
    const lowest = (a, b) => { let m = -1e9; for (let x = a; x <= b; x += 6) m = Math.max(m, pathY(x)); return Math.max(m, pathY(b)); };
    const buildings = [], objs = [], birds = [], gusts = [];
    let ringTo = KX + 80, buildTo = -40;
    function genRings(to) {
      while (ringTo < to) {
        const last = nodes[nodes.length - 1];
        const wx = rings.length ? last.wx + cfg.gap * rnd(0.9, 1.1) : KX + 220;
        const y = Math.max(cfg.band[0], Math.min(cfg.band[1], (rings.length ? last.y : 100) + rnd(-cfg.dy, cfg.dy)));
        const r = { wx, y, done: false };
        rings.push(r); nodes.push(r); ringTo = wx;
        // A pigeon or two off the line, between this ring and the last.
        if (rings.length > 1 && R() < cfg.birds) {
          const n = R() < cfg.birds * 0.4 ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const m = last.wx + (wx - last.wx) * rnd(0.3, 0.7) + k * 26;
            const py = pathY(m), above = py - 34 > TOP + 6 && (R() < 0.5 || py + 34 > 160);
            const by = above ? py - rnd(26, 36) : py + rnd(26, 36);
            if (by > 165 || by < TOP + 4) continue;
            const vb = rnd(18, 36), tm = (m - KX) / S;
            birds.push({ m, y: by, vb, tm, ph: R() * 6 });
          }
        }
      }
    }
    function genBuildings(to) {
      while (buildTo < to) {
        const x = buildTo + (buildings.length ? rnd(8, 15) : 0), w = pick(WIDTHS), roof = pick(ROOFS), seed = (R() * 8) | 0;
        const b = { x, w, roof, seed };
        buildings.push(b); buildTo = x + w;
        if (x < KX + 120 || R() > cfg.obst) continue;
        genRings(x + w + 200);
        const kind = R(), lim = lowest(x, x + w) + cfg.clear;
        if (kind < 0.45) {
          const ax = x + rnd(10, w - 10), top = Math.max(lim, roof - rnd(30, 70));
          if (roof - top >= 20) objs.push({ k: 'antenna', x: ax, top, roof });
        } else if (kind < 0.7) {
          const tx = x + rnd(6, w - 32), top = Math.max(lim, roof - rnd(40, 56));
          if (roof - top >= 30) objs.push({ k: 'tank', x: tx, w: 26, top, roof });
        } else {
          const x1 = x + 5, x2 = x + w - 5, wy = Math.max(lim, roof - rnd(20, 46));
          if (roof - wy >= 14) objs.push({ k: 'wire', x1, x2, y: wy, roof });
        }
      }
    }
    genRings(KX + W + 300); genBuildings(W + 200);
    if (cfg.gust) { let gt = rnd(3.5, 5); while (gt < 120) { gusts.push({ t0: gt, dur: 1.1, acc: (R() < 0.5 ? -1 : 1) * cfg.gust.acc, said: false }); gt += rnd(cfg.gust.every[0], cfg.gust.every[1]); } }
    const gustAt = tt => gusts.find(q => tt >= q.t0 && tt < q.t0 + q.dur);
    const warnAt = tt => gusts.find(q => tt >= q.t0 - 0.9 && tt < q.t0 + q.dur);
    const roofAt = wx => { for (const b of buildings) if (wx >= b.x && wx <= b.x + b.w) return b.roof; return 214; };
    const birdX = (b, tt) => b.m + b.vb * (b.tm - tt);
    const wireY = (o, wx) => o.y + Math.sin(((wx - o.x1) / (o.x2 - o.x1)) * Math.PI) * 5;

    // What the kite (centre KX, ky in world x cam+KX) is touching, or ''.
    function hit(wx, y) {
      if (y + 6 >= roofAt(wx)) return 'ROOFTOP';
      for (const o of objs) {
        if (o.k === 'antenna' && Math.abs(wx - o.x) < (y < o.top + 10 ? 10 : 5) && y + 7 >= o.top) return 'ANTENNA';
        if (o.k === 'tank' && wx > o.x - 5 && wx < o.x + o.w + 5 && y + 7 >= o.top) return 'WATER TOWER';
        if (o.k === 'wire') {
          if ((Math.abs(wx - o.x1) < 5 || Math.abs(wx - o.x2) < 5) && y + 7 >= o.y) return 'POWER LINE';
          if (wx > o.x1 && wx < o.x2 && Math.abs(y - wireY(o, wx)) < 6) return 'POWER LINE';
        }
      }
      for (const b of birds) { const bx = birdX(b, t); if (Math.abs(bx - wx) < 9 && Math.abs(b.y + Math.sin(t * 5 + b.ph) * 3 - y) < 9) return 'PIGEON'; }
      return '';
    }
    function crash(why) {
      hp--; crashes++; combo = 0; inv = 1.8; dead = 0.5;
      ctx.sfx('hurt'); ctx.shake(3);
      parts.burst(KX, ky, 14, [P.red, P.amber, P.cream, P.gold3], 70, 0.7, 120);
      pops.add(why === 'PIGEON' ? 'PIGEON!' : 'TANGLED', KX, ky - 18, P.red);
      if (hp <= 0) inst.result = { win: false, score, lines: ['THE KITE IS DONE FOR', `RINGS ${got} / ${cfg.need}`, `CRASHES ${crashes}`, `BEST RUN ${best}`] };
    }

    let botLast = 0;
    const inst = {
      result: null,
      rings, objs, birds,   // for tests
      update(dt) {
        t += dt;
        pops.update(dt); parts.update(dt);
        if (inst.result) return;
        cam += S * dt;
        genRings(cam + W + 300); genBuildings(cam + W + 200);
        inv = Math.max(0, inv - dt);
        if (dead > 0) {
          dead -= dt;
          if (dead <= 0) { ky = Math.max(40, Math.min(140, pathY(cam + KX))); vy = 0; hist.length = 0; }
          return;
        }
        const hold = ctx.I.down('a');
        vy += (hold ? -LIFT : GRAV) * dt;
        const q = gustAt(t);
        if (q) vy += q.acc * dt;
        vy *= Math.exp(-DRAG * dt);
        vy = Math.max(-VMAX, Math.min(VMAX, vy));
        ky += vy * dt;
        if (ky < TOP) { ky = TOP; vy = Math.max(0, vy); }
        hist.unshift(ky); if (hist.length > 30) hist.pop();
        const w = warnAt(t);
        if (w && !w.said) { w.said = true; ctx.sfx('whoosh', 0.7); pops.add(w.acc < 0 ? 'GUST ▲' : 'GUST ▼', KX, w.acc < 0 ? 150 : 40, P.ice, 1.2); }
        const wx = cam + KX;
        // Rings resolve as the kite passes them.
        for (const r of rings) {
          if (r.done || r.wx > wx) continue;
          r.done = true;
          const d = Math.abs(ky - r.y);
          if (d <= cfg.ry - 2) {
            got++; combo++; best = Math.max(best, combo);
            const perfect = d <= 3, pts = 100 + Math.min(combo, 20) * 10 + (perfect ? 50 : 0);
            score += pts; ctx.sfx(perfect ? 'perfect' : 'coin');
            parts.burst(KX, r.y, perfect ? 12 : 7, [P.gold3, P.amber, P.white], 60, 0.5, 40);
            pops.add((perfect ? 'PERFECT ' : '') + '+' + pts, KX, r.y - cfg.ry - 6, perfect ? P.amber : P.cream);
            if (got >= cfg.need) {
              const hb = hp * 300; score += hb;
              inst.result = { win: true, score, lines: [`ALL ${cfg.need} RINGS`, `BEST RUN ${best}`, `CRASHES ${crashes}`, `HEALTH BONUS ${hb}`] };
              ctx.sfx('chime');
              return;
            }
          } else { missed++; combo = 0; pops.add('MISSED', KX, r.y - cfg.ry - 6, P.s3, 0.5); }
        }
        if (inv <= 0) { const why = hit(wx, ky); if (why) crash(why); }
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); },
      draw(g) {
        // Sky.
        sky(g, 13, 150, SKIES[cfg.sky]);
        if (cfg.sky === 'sunset') for (let y = -26; y < 26; y++) { if (y > 2 && (y % 5) < (y - 2) / 5) continue; const hw = Math.sqrt(676 - y * y); rect(g, 200 - hw, 106 + y, hw * 2, 1, y < 0 ? P.amber : P.orange); }
        if (night) { stars(g, t, { n: 50, seed: 55, y0: 14, y1: 100 }); ball(g, 60, 40, 10, 10, [P.s2, P.s3, P.s4, P.cream, P.white]); }
        if (cfg.sky === 'dawn') { g.globalAlpha = 0.5; ellipse(g, 40, 120, 40, 22, P.cream); g.globalAlpha = 1; ellipse(g, 40, 122, 14, 14, P.white); }
        // Far skyline and the Iron Label tower, across the water.
        drawStrip(g, skyline(71, 50, night ? '#120f1a' : '#3a2440', night ? P.gold3 : P.amber, { tall: 1.2 }), cam * 0.12, 98);
        const ix = 300 - ((cam * 0.12) % 620);
        rect(g, ix - 7, 74, 14, 74, night ? '#0f0d0b' : '#2a1a2e');
        const k = Math.abs(Math.cos(t * 1.4)); ellipse(g, ix, 62, Math.max(1, 6 * k), 6, P.gold2); ellipse(g, ix, 62, Math.max(1, 1.5 * k), 1.5, P.ink);
        // Mid towers.
        for (let i = 0; i < 10; i++) {
          const w = [26, 34, 30, 40, 24][i % 5], h = [70, 96, 82, 104, 64][(i * 3) % 5];
          const x = ((i * 62 - cam * 0.4) % 620 + 620) % 620 - 60;
          if (x > W || x < -w) continue;
          g.drawImage(tower(w, h, 20 + i % 4, { brick: night ? '#1c1218' : '#2e1a2a', mortar: night ? '#120c10' : '#22121e', lit: night ? '#c89a2a' : '#c86a3a', dark: night ? '#0e0a0e' : '#1a0e16' }), Math.round(x), 150 - Math.round(h * 0.5));
        }
        // Haze between the far towers and the near roofs.
        const hz = SKIES[cfg.sky][night ? 2 : 3];
        g.drawImage(bake('simple:haze:' + hz, W, 54, hg => { for (let i = 0; i < 6; i++) ditherRect(hg, 0, i * 9, W, 9, hz, 0.06 + i * 0.06); }), 0, 124);
        // Front rooftops.
        for (const b of buildings) {
          const x = b.x - cam;
          if (x > W || x + b.w < 0) continue;
          g.drawImage(tower(b.w, H - b.roof, 40 + b.seed, { brick: night ? '#3a2014' : '#5a2c1c', mortar: '#2a160e', lit: night ? P.amber : P.cream }), Math.round(x), b.roof);
          rect(g, x - 1, b.roof - 3, b.w + 2, 3, P.s1); rect(g, x - 1, b.roof - 3, b.w + 2, 1, P.s2);
          if (night) { g.globalAlpha = 0.12; ellipse(g, x + b.w + 6, b.roof + 20, 10, 30, P.amber); g.globalAlpha = 1; }
        }
        // Rooftop clutter.
        for (const o of objs) {
          if (o.k === 'antenna') {
            const x = Math.round(o.x - cam); if (x < -12 || x > W + 12) continue;
            rect(g, x - 1, o.top, 2, o.roof - o.top, P.s2); rect(g, x, o.top, 1, o.roof - o.top, P.s3);
            for (let i = 0; i < 3; i++) rect(g, x - 9 + i * 2, o.top + 2 + i * 5, 19 - i * 4, 1, P.s3);
            px(g, x, o.top - 1, P.red);
          } else if (o.k === 'tank') {
            const x = Math.round(o.x - cam); if (x < -30 || x > W) continue;
            const tankTop = o.top + 6, tankBot = Math.min(o.roof - 10, o.top + 34);
            poly(g, [[x - 2, tankTop], [x + o.w / 2, o.top], [x + o.w + 2, tankTop]], P.brown1);
            rect(g, x, tankTop, o.w, tankBot - tankTop, P.brown2);
            for (let i = 2; i < o.w; i += 4) rect(g, x + i, tankTop, 1, tankBot - tankTop, P.brown1);
            rect(g, x, tankTop, o.w, 1, P.brown3);
            for (const lx of [x + 3, x + o.w / 2, x + o.w - 4]) rect(g, lx, tankBot, 2, o.roof - tankBot, P.s1);
            rect(g, x, tankBot + 3, o.w, 1, P.s1);
          } else {
            const x1 = o.x1 - cam, x2 = o.x2 - cam; if (x2 < -4 || x1 > W + 4) continue;
            for (const xx of [x1, x2]) { rect(g, xx - 1, o.y - 3, 3, o.roof - o.y + 3, P.brown1); rect(g, xx - 4, o.y - 3, 9, 2, P.brown2); }
            for (let xx = Math.max(x1, 0); xx <= Math.min(x2, W); xx++) { px(g, xx, wireY(o, xx + cam), P.s3); px(g, xx, wireY(o, xx + cam) + 1, P.ink); }
            for (let xx = Math.max(x1, 0); xx <= Math.min(x2, W); xx += 9) { px(g, xx, wireY(o, xx + cam) + 2, P.red); }
          }
        }
        // Pigeons.
        for (const b of birds) {
          const x = Math.round(birdX(b, t) - cam), y = Math.round(b.y + Math.sin(t * 5 + b.ph) * 3);
          if (x < -8 || x > W + 8) continue;
          const up = (t * 9 + b.ph | 0) % 2;
          ellipse(g, x, y, 4, 2.5, P.s3); px(g, x - 4, y - 1, P.s4); px(g, x - 5, y - 1, P.orange);
          line(g, x - 1, y - 1, x + 3, y - (up ? 5 : -2), P.s2); line(g, x + 1, y - 1, x + 5, y - (up ? 4 : -3), P.s4);
          px(g, x - 4, y - 2, P.ink);
        }
        // Rings: the back half behind the kite, the front half after it.
        const drawRing = (r, front) => {
          const x = Math.round(r.wx - cam); if (x < -10 || x > W + 10) return;
          const col = r.done ? P.s2 : P.gold2, hi = r.done ? P.s3 : P.gold3;
          for (let a = 0; a < 40; a++) {
            const ang = a / 40 * Math.PI * 2, c = Math.cos(ang);
            if ((c > 0) !== front) continue;
            const xx = x + c * 4, yy = r.y + Math.sin(ang) * cfg.ry;
            px(g, xx, yy, Math.sin(ang) < -0.3 ? hi : col); px(g, xx + (c > 0 ? 1 : -1), yy, P.gold0);
          }
        };
        for (const r of rings) drawRing(r, false);
        // The disciple walks the roofs; in an alley he hops across.
        const sz = fighterSize(MK), mw = cam + MAN_X;
        let feet = roofAt(mw) - 3, pose = (t * 4 | 0) % 2 ? 'walk1' : 'walk2';
        if (feet > 205) {
          const prev = buildings.filter(b => b.x + b.w < mw).pop(), next = buildings.find(b => b.x > mw);
          if (prev && next) { const f = (mw - prev.x - prev.w) / Math.max(1, next.x - prev.x - prev.w); feet = prev.roof - 3 + (next.roof - prev.roof) * f - Math.sin(f * Math.PI) * 10; pose = 'jump'; }
        }
        const spr = fighter(ME, pose, MK);
        const sx = MAN_X - Math.round(sz.w / 2), sy = Math.round(feet - sz.feet);
        g.drawImage(spr, sx, sy);
        // The string, sagging from his hand to the kite.
        const hx = sx + 22, hy = sy + 13;
        if (dead <= 0) {
          let lx = hx, ly = hy;
          const cx = (hx + KX) / 2, cy = Math.max(hy, ky) + 16;
          for (let i = 1; i <= 16; i++) { const f = i / 16, x = (1 - f) ** 2 * hx + 2 * (1 - f) * f * cx + f * f * KX, y = (1 - f) ** 2 * hy + 2 * (1 - f) * f * cy + f * f * (ky + 6); line(g, lx, ly, x, y, night ? P.s3 : P.cream); lx = x; ly = y; }
          if (!(inv > 0 && (t * 14 | 0) % 2)) drawKite(g, KX, ky, Math.max(-0.4, Math.min(0.4, vy / 200)) + Math.sin(t * 3) * 0.05, hist, t);
        }
        for (const r of rings) drawRing(r, true);
        // Wind.
        const w = warnAt(t);
        if (w) { const live = t >= w.t0, dir = w.acc < 0 ? -1 : 1; g.globalAlpha = live ? 0.55 : 0.3; for (let i = 0; i < 14; i++) { const x = (i * 37 + 11) % W, y = ((i * 53 + t * 220 * dir) % 160 + 160) % 160 + 20; line(g, x, y, x + 1, y - dir * (live ? 9 : 5), P.white); } g.globalAlpha = 1; }
        parts.draw(g); pops.draw(g);
        ctx.bar(g, score, `RINGS ${got}/${cfg.need}`);
        hearts(g, hp, 3, 6, 17);
        if (combo > 1) text(g, 'RUN ' + combo, 250, 17, P.amber, { align: 'right', shadow: P.ink });
        if (t < 3 && !inst.result) { g.globalAlpha = 0.75; rect(g, 64, 28, 128, 12, P.ink); g.globalAlpha = 1; if ((t * 3 | 0) % 2) text(g, 'HOLD Ⓐ TO RISE', 128, 31, P.amber, { align: 'center' }); }
        void banner; void mix; void ring;
      },
      // Bot: a little controller that leans on the line ahead, and knows the wind's schedule.
      auto() {
        if (dead > 0 || inst.result) return [];
        const look = 0.3, target = pathY(cam + KX + S * look);
        const q = gustAt(t) || gustAt(t + 0.25);
        let pv = vy + (q ? q.acc * 0.3 : 0);
        const predict = ky + pv * 0.28;
        const hold = predict > target + 1;
        botLast = hold;
        return hold ? ['a'] : [];
      },
    };
    return inst;
  },
};
