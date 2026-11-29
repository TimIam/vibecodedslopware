// Track 4, "Boulevard of Broken Dreams": WALK THE LINE. Two in the morning on an empty
// boulevard that runs to a point on the horizon. Jesus walks away from us down the dashed
// centre line, swaying with every step. Wind gusts, the slipstream of oncoming trucks and
// puddles push him off; Left/Right counter-steer, with momentum. Between the streetlights the
// dark makes the sway worse. Drift off the line and the balance meter drains; three stumbles
// and he sits down on the curb. Walk the whole tune.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, sky, stars, skyline, drawStrip, rng, mix, outline, bake } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob } from '../art.js';
import { topBar, hearts, Pops, Particles, banner } from '../hud.js';

// Pseudo-3D: camera one unit above the road, looking at the vanishing point.
const VX = 128, VY = 70, GH = 150, XS = 160;
const sy = (z, Y = 0) => VY + (1 - Y) * GH / z;
const sx = (X, z) => VX + X * XS / z;
const ZW = 1.2;                  // the walker's depth: feet at y 195, 1 world unit = 133 px there
const PXU = XS / ZW;
const SPEED = 1.7;               // units a second
const LAMP = 9;                  // streetlight pairs every 9 units (one block)
const WALL = 1.75, CURB = 1.0;
const STEER = 250;               // px/s^2 of counter-steer
const MAXOFF = 110;

const JEANS = [P.ink, '#141a30', '#1f2a48', '#33467a', '#4f68a8'];
const HOOD = [P.ink, '#121217', '#22222b', '#393946', '#5a5a6c'];
const HAIR = [P.ink, '#121219', '#1e1e2a', '#33334a', '#5a5a80'];

// The walker from behind, baked per walk phase, lean and rim colour. 32x48, feet at y 46.
function walker(ph, lean, rim, pose = 'walk') {
  return bake(`blvd:${pose}:${ph}:${lean}:${rim}`, 32, 48, (g, c) => {
    const cx = 16, s = Math.sin(ph / 8 * Math.PI * 2);
    if (pose === 'sit') {
      // Sitting on the curb, knees up, head down.
      blob(g, [{ x: cx - 6, y: 40, rx: 4, ry: 4, h: 3 }, { x: cx + 6, y: 40, rx: 4, ry: 4, h: 3 }], JEANS, { rim });
      blob(g, [{ x: cx, y: 34, rx: 9, ry: 8, h: 7 }], HOOD, { rim });
      blob(g, [{ x: cx - 8, y: 36, rx: 2.6, ry: 5, h: 2.5 }, { x: cx + 8, y: 36, rx: 2.6, ry: 5, h: 2.5 }], HOOD, { rim });
      blob(g, [{ x: cx, y: 27, rx: 5.5, ry: 5.5, h: 5 }], HAIR, { rim });
      spikes(g, cx, 26, 0.7);
      rect(g, cx - 10, 44, 7, 3, P.cream); rect(g, cx + 3, 44, 7, 3, P.cream);
      outline(c);
      return;
    }
    const st = pose === 'stumble';
    const lL = st ? 0 : Math.max(0, s) * 3, lR = st ? 5 : Math.max(0, -s) * 3;
    blob(g, [{ x: cx - 4, y: 36 - lL, rx: 3.2, ry: 8, h: 3 }], JEANS, { rim });
    blob(g, [{ x: cx + 4 + (st ? 2 : 0), y: 36 - lR, rx: 3.2, ry: 8, h: 3 }], JEANS, { rim });
    rect(g, cx - 7, 43 - lL, 6, 3, P.cream); rect(g, cx - 7, 45 - lL, 6, 1, P.s2);
    rect(g, cx + 1 + (st ? 2 : 0), 43 - lR, 6, 3, P.cream); rect(g, cx + 1 + (st ? 2 : 0), 45 - lR, 6, 1, P.s2);
    const tl = lean * 0.5;
    blob(g, [{ x: cx + tl, y: 25, rx: 8, ry: 9, h: 7 }, { x: cx + lean * 0.8, y: 18, rx: 7.5, ry: 4, h: 5 }], HOOD, { rim });
    // Arms swing against the legs; flung out when he stumbles.
    if (st) {
      blob(g, [{ x: cx - 11 + tl, y: 17, rx: 6, ry: 2.4, h: 2.4 }, { x: cx + 11 + tl, y: 19, rx: 6, ry: 2.4, h: 2.4 }], HOOD, { rim });
      rect(g, cx - 18 + tl, 16, 3, 3, RAMP.skinL[3]); rect(g, cx + 16 + tl, 18, 3, 3, RAMP.skinL[3]);
    } else {
      blob(g, [{ x: cx - 9 + tl, y: 25 + s * 1.5, rx: 2.6, ry: 7, h: 2.5 }, { x: cx + 9 + tl, y: 25 - s * 1.5, rx: 2.6, ry: 7, h: 2.5 }], HOOD, { rim });
      rect(g, cx - 10 + tl, 31 + s * 1.5, 3, 3, RAMP.skinL[2]); rect(g, cx + 8 + tl, 31 - s * 1.5, 3, 3, RAMP.skinL[2]);
    }
    blob(g, [{ x: cx + lean * 0.8, y: 15, rx: 5, ry: 3, h: 3, z: 3 }], HOOD, { rim });
    blob(g, [{ x: cx + lean, y: 9, rx: 5.5, ry: 6, h: 5 }], HAIR, { rim });
    px(g, cx + lean - 6, 10, RAMP.skinL[2]); px(g, cx + lean + 6, 10, RAMP.skinL[2]);
    spikes(g, cx + lean, 8, 1);
    outline(c);
  });
}
function spikes(g, cx, cy, k) {
  for (const [a, len] of [[-1.1, 5], [-0.6, 7], [-0.15, 8], [0.3, 7], [0.8, 6], [1.2, 4]]) {
    const bx = cx + Math.sin(a) * 4.5 * k, by = cy - Math.cos(a) * 4.5 * k, tx = bx + Math.sin(a) * len * k, ty = by - Math.cos(a) * len * k;
    poly(g, [[bx - 1.6, by + 0.5], [tx, ty], [bx + 1.6, by + 0.5]], HAIR[2]);
    line(g, bx - 0.5, by, tx, ty, HAIR[4]);
  }
}

// Building facades along the sidewalk: one segment every 2.5 units, per side.
const SEG = 2.5;
function segInfo(i, side) {
  const r = rng((i * 7919 + (side > 0 ? 104729 : 1299709)) >>> 0);
  r(); r();
  const kind = r() < 0.16 ? 'gap' : r() < 0.5 ? 'shop' : 'flat';
  return { kind, h: 2.2 + r() * 1.6, tone: r(), win: Array.from({ length: 12 }, () => r()), sign: r() < 0.25 ? (r() * 4 | 0) : -1 };
}
const SIGNS = [['BAR', P.magenta], ['DINER', P.cyan], ['PAWN', P.amber], ['24 HR', P.lime]];

export default {
  id: 'boulevard', track: 4, song: 'boulevard', name: 'Boulevard of Broken Dreams', title: 'WALK THE LINE',
  blurb: 'Two in the morning, not a soul around. Keep to the dashed line while wind, trucks and puddles shove you off it. The dark between streetlights is the worst.',
  how: ['◀▶ COUNTER-STEER', 'STAY ON THE LINE', 'WATCH FOR TRUCKS', '3 STUMBLES: OUT'],
  par: [3000, 5200, 7200, 9000],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng, pops = Pops(), parts = Particles();
    const LEN = ctx.song.len;
    let t = 0, d = 0, off = 0, vel = 0, bal = 1, strikes = 0, stumble = 0, sitT = 0, score = 0, done = false;
    let steady = 0, steadyN = 0, onLine = 0, total = 0, light = 1, steerHeld = 0, bannerT = 2.2;
    let curForce = 0;
    const ph0 = [R() * 6.3, R() * 6.3, R() * 6.3];
    // The night's events, rolled up front: gusts, trucks, puddles.
    const events = [];
    for (let et = 4.2; et < LEN - 3;) {
      const late = et / LEN;
      const roll = R();
      const kind = roll < 0.4 ? 'gust' : roll < 0.75 ? 'truck' : 'puddle';
      events.push({ kind, at: et, dir: R() < 0.5 ? -1 : 1, mag: 90 + R() * 60 + late * 50, x: (R() - 0.5) * 0.1, state: 0 });
      et += 5.2 - late * 2.2 + R() * 1.6;
    }
    const trucks = [], puddles = [], papers = [];
    let windDir = 0, windAmt = 0, windWarn = 0;

    function lightAt(z) {
      const k = Math.round(z / LAMP) * LAMP, dist = Math.abs(z - k);
      return Math.max(0, Math.min(1, 1.25 - dist / 2.4));
    }
    function noise(tt) { return Math.sin(1.3 * tt + ph0[0]) + 0.6 * Math.sin(2.9 * tt + ph0[1]) + 0.35 * Math.sin(5.3 * tt + ph0[2]); }
    function eventForce() {
      let f = windDir * windAmt;
      for (const tr of trucks) {
        // Slipstream: drawn toward the truck as it passes, then shoved by its wake.
        const rel = tr.z - ZW;
        if (rel < 0.9 && rel > -1.4) f += rel > -0.3 ? -tr.mag * 1.5 : tr.mag * 0.7;
      }
      return f;
    }

    const inst = {
      result: null,
      get state() { return { off, vel, bal, strikes, light, d }; },
      update(dt) {
        t += dt; bannerT -= dt;
        pops.update(dt); parts.update(dt);
        if (done) { sitT += dt; return; }
        const walking = stumble <= 0;
        d += SPEED * dt * (walking ? 1 : 0.35);
        light = lightAt(d + ZW);
        // Events come due.
        for (const e of events) {
          if (e.state === 0 && t >= e.at - (e.kind === 'gust' ? 0.9 : e.kind === 'truck' ? 2.6 : 6)) {
            e.state = 1;
            if (e.kind === 'truck') { trucks.push({ z: ZW + 2.6 * (14 + SPEED), mag: e.mag, honk: false, passed: false, col: R() < 0.5 ? P.red : P.s3 }); }
            if (e.kind === 'puddle') puddles.push({ z: d + ZW + 6 * SPEED, x: e.x, hit: false });
            if (e.kind === 'gust') { windWarn = 0.9; windDir = e.dir; e.end = e.at + 1.4; for (let i = 0; i < 3; i++) papers.push({ x: e.dir > 0 ? -20 - i * 30 : W + 20 + i * 30, y: 120 + R() * 70, vy: -10 + R() * 20, spin: R() * 6, dir: e.dir }); }
          }
          if (e.kind === 'gust' && e.state === 1 && t >= e.at) { e.state = 2; ctx.sfx('whoosh', 1.2); }
          if (e.kind === 'gust' && e.state === 2) {
            const k = t < e.at + 0.3 ? (t - e.at) / 0.3 : t > e.end ? Math.max(0, 1 - (t - e.end) / 0.3) : 1;
            windAmt = e.mag * k; windDir = e.dir;
            if (t > e.end + 0.3) { e.state = 3; windAmt = 0; }
          }
        }
        windWarn = Math.max(0, windWarn - dt);
        for (const tr of trucks) {
          tr.z -= (14 + SPEED) * dt;
          if (!tr.honk && tr.z < ZW + 18) { tr.honk = true; ctx.sfx('honk', 0.8); }
          if (!tr.passed && tr.z < ZW) { tr.passed = true; ctx.sfx('whoosh', 1.4); ctx.shake(2); }
        }
        for (let i = trucks.length - 1; i >= 0; i--) if (trucks[i].z < -2) trucks.splice(i, 1);
        for (const p of puddles) {
          if (!p.hit && p.z - d <= ZW) {
            p.hit = true;
            if (Math.abs(off / PXU - p.x) < 0.085) { vel += (R() < 0.5 ? -1 : 1) * 130; ctx.sfx('skid', 1.1); parts.burst(VX + off, 192, 14, [P.ice, P.cyan, P.s3], 60, 0.5, 160); pops.add('SPLASH!', VX + off, 160, P.ice); }
          }
        }
        for (let i = puddles.length - 1; i >= 0; i--) if (puddles[i].z - d < 0.5) puddles.splice(i, 1);
        for (const p of papers) { p.x += p.dir * 150 * dt; p.y += p.vy * dt + Math.sin(t * 5 + p.spin) * 0.6; p.spin += dt * 8; }
        for (let i = papers.length - 1; i >= 0; i--) if (papers[i].x < -60 || papers[i].x > W + 60) papers.splice(i, 1);

        // The sway: an unstable balance (worse in the dark), a drunken wobble, the night's shoves.
        const dark = 1 - light, late = t / LEN;
        const kInst = 1.1 + dark * 1.5 + late * 0.5;
        const wob = 28 + dark * 60 + late * 25;
        curForce = eventForce();
        let acc = kInst * off + wob * noise(t * 1.15) + curForce;
        const steer = (ctx.I.down('right') ? 1 : 0) - (ctx.I.down('left') ? 1 : 0);
        steerHeld = steer;
        if (walking) acc += steer * STEER;
        else acc = -off * 6 - vel * 4;          // catching himself: pulled back to the line
        vel += acc * dt;
        vel *= Math.exp(-1.7 * dt);
        off += vel * dt;
        if (Math.abs(off) > MAXOFF) { off = Math.sign(off) * MAXOFF; vel *= -0.3; }

        // Balance and score.
        const a = Math.abs(off);
        total += dt;
        if (walking) {
          if (a <= 10) { bal = Math.min(1, bal + dt * 0.3); onLine += dt; }
          else bal -= dt * (a <= 24 ? 0.28 : a <= 44 ? 0.75 : 1.5);
          score += dt * (a <= 4 ? 44 : a <= 10 ? 24 : a <= 18 ? 6 : 0);
          if (a <= 7) { steady += dt; if (steady >= 4) { steady = 0; steadyN++; score += 300; pops.add('STEADY! +300', VX, 140, P.lime); ctx.sfx('good'); } }
          else steady = Math.max(0, steady - dt * 3);
          if (bal <= 0) {
            strikes++; bal = 0.75; stumble = 1.2; steady = 0;
            ctx.sfx('hurt'); ctx.shake(3); pops.add(strikes >= 3 ? 'DOWN.' : 'STUMBLE!', VX + off, 140, P.red);
            if (strikes >= 3) { done = true; stumble = 0; sitT = 0; }
          }
        } else stumble -= dt;
        score = Math.round(score * 1000) / 1000;

        if (done) {
          inst.result = { win: false, score: Math.round(score), lines: lines('HE SAT DOWN ON THE CURB') };
          return;
        }
        if (t >= LEN - 0.15) {
          done = true;
          score += 1000 + (3 - strikes) * 600;
          ctx.flash(0.4);
          inst.result = { win: true, score: Math.round(score), lines: lines('WALKED ALL NIGHT') };
        }
      },
      draw(g) {
        const z0 = d;
        // Sky, a moon, the city asleep on the horizon.
        sky(g, 13, VY - 13 + 2, [P.ink, P.deep, P.navy, P.indigo]);
        stars(g, t, { n: 40, seed: 404, y0: 14, y1: VY - 14 });
        ellipse(g, 96, 32, 8, 8, P.s3); ellipse(g, 98, 31, 7, 7, P.s4); ellipse(g, 101, 29, 6, 6, P.deep);
        drawStrip(g, skyline(442, 30, P.deep, P.amber, { spires: true }), z0 * 0.4, VY - 28);
        // Ground, one scanline at a time: asphalt bands, curbs, sidewalks, the dashed line.
        for (let y = VY + 1; y < H; y++) {
          const z = GH / (y - VY), wz = z + z0, fog = Math.min(1, z / 34);
          const band = Math.floor(wz * 1.25) % 2;
          rect(g, 0, y, W, 1, mix(band ? '#1a1820' : '#1d1b24', '#2a2840', fog));
          const rx = XS / z;
          const cl = VX - CURB * rx, cr = VX + CURB * rx;
          const sw = mix(Math.floor(wz * 2) % 2 ? '#2b2733' : '#29252f', '#2e2b44', fog);
          rect(g, cl - (WALL - CURB) * rx, y, (WALL - CURB) * rx, 1, sw); rect(g, cr, y, (WALL - CURB) * rx, 1, sw);
          rect(g, cl - Math.max(1, rx * 0.03), y, Math.max(1, rx * 0.03), 1, P.s1); rect(g, cr, y, Math.max(1, rx * 0.03), 1, P.s1);
          if (((wz / 1.6) % 1 + 1) % 1 < 0.5) { const w = Math.max(1, 0.035 * rx); rect(g, VX - w / 2, y, w, 1, mix(P.cream, '#3a3850', fog)); }
          // Streetlight pools.
          const kz = Math.round(wz / LAMP) * LAMP, dz = wz - kz;
          if (Math.abs(dz) < 1.6) {
            const hc = Math.sqrt(1.6 * 1.6 - dz * dz) * 0.9;
            g.globalAlpha = 0.16 * (1 - Math.abs(dz) / 1.6) + 0.06;
            for (const s of [-1, 1]) { const xa = sx(s * 0.9 - hc, z), xb = sx(s * 0.9 + hc, z); rect(g, xa, y, xb - xa, 1, P.orange); }
            g.globalAlpha = 1;
          }
        }
        // Puddles: little mirrors on the asphalt.
        for (const p of puddles) {
          const z = p.z - z0;
          if (z < 0.7 || z > 30) continue;
          const y = sy(z), x = sx(p.x, z), rw = 0.12 * XS / z, rh = Math.max(1, 0.05 * GH / z);
          ellipse(g, x, y, rw, rh, '#25344c'); ellipse(g, x - rw * 0.2, y - rh * 0.2, rw * 0.6, rh * 0.5, '#3a5578');
          if (z < 8) { px(g, x + rw * 0.3, y, P.ice); px(g, x - rw * 0.5, y - rh * 0.3, P.s4); }
        }
        // Facades, far to near, both sides.
        const iFar = Math.floor((z0 + 34) / SEG), iNear = Math.floor((z0 + 0.6) / SEG);
        for (let i = iFar; i >= iNear; i--) for (const side of [-1, 1]) {
          const info = segInfo(i, side);
          let za = i * SEG - z0, zb = za + SEG;
          if (zb < 0.6) continue;
          za = Math.max(0.6, za);
          const X = side * WALL, fog = Math.min(1, za / 34);
          if (info.kind === 'gap') {
            const Xb = side * (WALL + 1.2);
            poly(g, [[sx(X, zb), sy(zb, 0)], [sx(X, zb), sy(zb, 2.4)], [sx(Xb, zb), sy(zb, 2.4)], [sx(Xb, zb), sy(zb, 0)]], mix('#120e18', '#262438', fog));
            continue;
          }
          const hT = info.h;
          const base = mix(info.tone < 0.5 ? '#2a1e2c' : '#23202e', '#2e2b44', fog);
          poly(g, [[sx(X, za), sy(za, 0)], [sx(X, za), sy(za, hT)], [sx(X, zb), sy(zb, hT)], [sx(X, zb), sy(zb, 0)]], base);
          // Edge highlight on the near post of the segment.
          line(g, sx(X, za), sy(za, 0), sx(X, za), sy(za, hT), mix(P.s1, '#2e2b44', fog));
          // Upper-floor windows: a few still lit at 2 a.m.
          for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 4; c2++) {
            const wy0 = 1.4 + r * 0.45; if (wy0 + 0.25 > hT) continue;
            const f0 = 0.1 + c2 * 0.22, f1 = f0 + 0.12;
            const zA = za + (zb - za) * f0, zB = za + (zb - za) * f1;
            if (zB - zA < 0.02) continue;
            const lit = info.win[r * 4 + c2] < 0.18;
            poly(g, [[sx(X, zA), sy(zA, wy0)], [sx(X, zA), sy(zA, wy0 + 0.25)], [sx(X, zB), sy(zB, wy0 + 0.25)], [sx(X, zB), sy(zB, wy0)]], mix(lit ? P.amber : '#141220', '#2e2b44', fog));
          }
          if (info.kind === 'shop') {
            // A shuttered storefront at street level, maybe a dead neon sign.
            const zA = za + (zb - za) * 0.1, zB = za + (zb - za) * 0.9;
            poly(g, [[sx(X, zA), sy(zA, 0)], [sx(X, zA), sy(zA, 0.9)], [sx(X, zB), sy(zB, 0.9)], [sx(X, zB), sy(zB, 0)]], mix('#3a3a46', '#2e2b44', fog));
            for (let k = 1; k < 6; k++) { const ya = sy(zA, k * 0.15), yb = sy(zB, k * 0.15); line(g, sx(X, zA), ya, sx(X, zB), yb, mix('#262630', '#2e2b44', fog)); }
            if (info.sign >= 0 && za < 16) {
              const [s, col] = SIGNS[info.sign], on = (t * 3 + i) % 5 > 0.6;
              const zm = (za + zb) / 2, xm = sx(X, zm), ym = sy(zm, 1.15);
              if (zm > 1.2) text(g, s, xm, ym, on ? col : '#1a1820', { align: 'center' });
            }
          }
        }
        // Streetlights, far to near.
        for (let k = Math.floor((z0 + 34) / LAMP); k * LAMP - z0 > 0.5; k--) {
          const z = k * LAMP - z0;
          if (z < 0.5) break;
          for (const s of [-1, 1]) {
            const X = s * 1.15, x = sx(X, z), yb = sy(z, 0), yt = sy(z, 1.9), w = Math.max(1, 0.05 * XS / z);
            rect(g, x - w / 2, yt, w, yb - yt, '#0c0b10');
            const xa = sx(s * 0.85, z);
            rect(g, Math.min(x, xa), yt, Math.abs(xa - x) + 1, Math.max(1, w * 0.7), '#0c0b10');
            const r = Math.max(1, 0.07 * XS / z);
            ellipse(g, xa, yt + r * 0.6, r * 1.2, r * 0.8, P.amber);
            if (z < 14) { g.globalAlpha = 0.12; ellipse(g, xa, yt + r, r * 5, r * 3, P.amber); g.globalAlpha = 1; }
          }
        }
        // Oncoming trucks behind the walker.
        const drawTruck = tr => {
          const z = tr.z; if (z < 0.35 || z > 46) return;
          const X = -0.6, hw = 0.38, x0 = sx(X - hw, z), x1 = sx(X + hw, z), yb = sy(z, 0), yt = sy(z, 1.3), ym = sy(z, 0.45);
          rect(g, x0, yt, x1 - x0, yb - yt, '#16151d');
          rect(g, x0, yt, x1 - x0, Math.max(1, (yb - yt) * 0.08), tr.col);
          rect(g, x0 + (x1 - x0) * 0.12, sy(z, 1.05), (x1 - x0) * 0.76, (yb - yt) * 0.22, '#2a3a52');
          const r = Math.max(1, 0.07 * XS / z);
          for (const fx of [0.2, 0.8]) { const hx = x0 + (x1 - x0) * fx; ellipse(g, hx, ym, r, r * 0.8, P.cream); g.globalAlpha = 0.25; ellipse(g, hx, ym, r * 3, r * 2, P.amber); g.globalAlpha = 1; }
          if (z < 6) { g.globalAlpha = 0.12; poly(g, [[x0, ym], [x1, ym], [x1 + 60, H], [x0 - 60, H]], P.cream); g.globalAlpha = 1; }
        };
        for (const tr of trucks) if (tr.z >= ZW) drawTruck(tr);
        // The walker and his long shadow, thrown by the nearest streetlight.
        const fx = VX + off, fy = sy(ZW);
        // Shadows on the ground from both lamps of the nearest pair (and a faint moon shadow).
        const offW = off / PXU;
        for (const k of [Math.floor((z0 + ZW) / LAMP), Math.ceil((z0 + ZW) / LAMP)]) {
          const lz = k * LAMP - z0;
          for (const s of [-1, 1]) {
            const Lx = s * 0.85, ddx = offW - Lx, ddz = ZW - lz, dist = Math.hypot(ddx, ddz);
            const a = Math.max(0, 1 - dist / 5.5) * 0.55;
            if (a < 0.04) continue;
            const len = Math.min(2.6, 0.9 * dist / 1.0), ux = ddx / dist, uz = ddz / dist;
            const ez = Math.max(0.45, ZW + uz * len), exw = offW + ux * len;
            const ex = sx(exw, ez), ey = sy(ez);
            g.globalAlpha = a;
            poly(g, [[fx - 5, fy], [fx + 5, fy], [ex + 2 * Math.abs(uz) + 1, ey], [ex - 2 * Math.abs(uz) - 1, ey]], P.ink);
            ellipse(g, ex, ey, Math.max(2, 5 * ZW / ez), Math.max(1, 3 * ZW / ez), P.ink);
          }
        }
        g.globalAlpha = 0.18; poly(g, [[fx - 4, fy], [fx + 4, fy], [fx - 16, fy - 7], [fx - 24, fy - 7]], P.ink); g.globalAlpha = 1;
        const rim = light > 0.4 ? P.orange : P.cyan;
        let spr;
        if (done && !inst.result?.win) spr = walker(0, 0, rim, 'sit');
        else if (stumble > 0) spr = walker(0, Math.sign(off || 1) * 3, rim, 'stumble');
        else spr = walker(Math.floor(d * 5) % 8, Math.max(-3, Math.min(3, Math.round(vel / 35))), rim);
        const wx = done && !inst.result?.win ? Math.max(30, Math.min(W - 30, fx + Math.sign(off || 1) * Math.min(40, sitT * 40))) : fx;
        g.drawImage(spr, Math.round(wx - 16), Math.round(fy - 46));
        for (const tr of trucks) if (tr.z < ZW) drawTruck(tr);
        // Wind-blown newspapers.
        for (const p of papers) {
          const c = Math.cos(p.spin);
          poly(g, [[p.x - 6 * c, p.y - 3], [p.x + 6 * c, p.y - 4], [p.x + 5 * c, p.y + 3], [p.x - 6 * c, p.y + 4]], P.s4);
          line(g, p.x - 4 * c, p.y - 1, p.x + 4 * c, p.y - 1, P.s2); line(g, p.x - 4 * c, p.y + 1, p.x + 3 * c, p.y + 1, P.s2);
        }
        // The dark between lamps closes in from the edges.
        const dark = 1 - light;
        if (dark > 0.05) {
          g.globalAlpha = dark * 0.4;
          rect(g, 0, 13, 26, H - 13, P.ink); rect(g, W - 26, 13, 26, H - 13, P.ink);
          g.globalAlpha = dark * 0.22; rect(g, 26, 13, 30, H - 13, P.ink); rect(g, W - 56, 13, 30, H - 13, P.ink);
          g.globalAlpha = 1;
        }
        parts.draw(g); pops.draw(g);
        // HUD: stumbles left, balance, a spirit level for the line, blocks walked.
        topBar(g, 'TRACK 04  BOULEVARD OF BROKEN DREAMS', Math.round(score));
        hearts(g, 3 - strikes, 3, 6, 17);
        text(g, 'BALANCE', 172, 17, P.s3);
        rect(g, 211, 17, 40, 7, P.ink); rect(g, 212, 18, 38, 5, P.s0);
        rect(g, 212, 18, Math.round(38 * Math.max(0, bal)), 5, bal > 0.5 ? P.lime : bal > 0.25 ? P.amber : P.red);
        rect(g, 212, 18, Math.round(38 * Math.max(0, bal)), 1, P.white);
        rect(g, 78, 210, 100, 11, P.ink); rect(g, 79, 211, 98, 9, '#1c2a1c');
        rect(g, 116, 211, 24, 9, '#24402a'); rect(g, 127, 210, 2, 11, P.s3);
        const bx = Math.round(128 + Math.max(-46, Math.min(46, off * 0.75)));
        ellipse(g, bx, 215, 4, 3, Math.abs(off) <= 10 ? P.lime : Math.abs(off) <= 24 ? P.amber : P.red); px(g, bx - 1, 214, P.white);
        text(g, 'BLOCK ' + (1 + Math.floor(d / LAMP)), 6, 212, P.s3);
        const left = Math.max(0, LEN - t);
        text(g, Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0'), 250, 212, P.s3, { align: 'right' });
        if (windWarn > 0 || windAmt > 20) {
          const s = windDir > 0 ? 'WIND ▶▶' : '◀◀ WIND';
          if ((t * 8 | 0) % 2 || windAmt > 20) text(g, s, windDir > 0 ? 200 : 56, 40, P.ice, { align: 'center', shadow: P.ink });
        }
        if (bannerT > 0 && (t * 4 | 0) % 2) banner(g, 'WALK THE LINE', 92, P.amber);
      },
      // Bot: a PD controller that also cancels the forces it can see coming.
      auto() {
        if (done || stumble > 0) return [];
        const dark = 1 - light, kInst = 1.1 + dark * 1.5 + (t / LEN) * 0.5;
        const want = -off * 9 - vel * 4.2;
        const need = (want - kInst * off - curForce) / STEER;
        if (need > 0.12) return ['right'];
        if (need < -0.12) return ['left'];
        return [];
      },
    };
    function lines(head) {
      return [head, `BLOCKS WALKED ${1 + Math.floor(d / LAMP)}`, `ON THE LINE ${Math.round(100 * onLine / Math.max(1, total))}%`, `STEADY STRETCHES ${steadyN}`, `STUMBLES ${strikes}`];
    }
    return inst;
  },
};
