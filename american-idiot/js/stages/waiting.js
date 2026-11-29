// Track 5, "Are We the Waiting": SEND A MESSAGE. The folded bus ticket, thrown from a roof,
// glides across the night city to somebody waiting. Hold A to lift, let go to sink: it floats,
// it doesn't flap. Pass the lit windows where people sit up waiting (each one lights up), ride
// the warm air over chimneys, and keep clear of TV aerials, water towers, power lines, pigeons
// and the push of the rain. Three creases and the ticket is done. The last window is waving.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, sky, stars, skyline, drawStrip, rng, mix, ditherRect } from '../gfx.js';
import { text } from '../font.js';
import { blob } from '../art.js';
import { topBar, Pops, Particles, banner } from '../hud.js';

const V = 62;                 // scroll speed, px a second (foreground)
const PAR_MID = 0.7;          // facades with the waiting windows scroll a little slower
const PX0 = 72;               // the plane's screen x
const TOP = 24, STREET = 214;
const LIFT = 165, GRAV = 92;

export default {
  id: 'waiting', track: 5, song: 'waiting', name: 'Are We the Waiting', title: 'SEND A MESSAGE',
  blurb: 'A paper airplane folded from your bus ticket. Pass the lit windows where people sit up waiting, ride the warm air, and dodge aerials, wires, rain and pigeons.',
  how: ['HOLD Ⓐ TO LIFT', 'LET GO TO GLIDE', 'PASS LIT WINDOWS', '3 CREASES: DOWN'],
  par: [2000, 3600, 5200, 6800],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng, pops = Pops(), parts = Particles();
    const LEN = ctx.song.len, FLY = LEN - 3.2;          // seconds of flying before the final approach
    const XEND = V * FLY + 200;
    let t = 0, cx = 0, y = 70, vy = 0, creases = 0, inv = 0, score = 0, combo = 0, bestCombo = 0, lit = 0;
    let done = false, ending = 0, endY0 = 0, fallT = 0, hold = false, draftT = 0, delivered = false;

    // Foreground rooftops (scroll 1.0) with aerials, chimneys and water towers on them.
    const roofs = [];
    for (let x = -60; x < XEND + 400;) {
      const late = Math.max(0, x / XEND);
      const w = 46 + R() * 70, top = 156 + R() * 32 - late * 14;
      const rf = { x, w, top, items: [], col: R() };
      const nItems = R() < 0.25 ? 0 : 1 + (R() < 0.3 + late * 0.3 ? 1 : 0);
      const used = [];
      for (let k = 0; k < nItems; k++) {
        const ix = x + 10 + R() * (w - 20);
        if (used.some(u => Math.abs(u - ix) < 24) || x < 200) continue;
        used.push(ix);
        const roll = R();
        if (roll < 0.42) rf.items.push({ kind: 'ant', x: ix, top: top - (26 + R() * 30 + late * 16) });
        else if (roll < 0.72) rf.items.push({ kind: 'chim', x: ix, top: top - 12 });
        else rf.items.push({ kind: 'tower', x: ix, top: top - 44 - R() * 8 });
      }
      roofs.push(rf);
      x += w + (R() < 0.55 ? 12 + R() * 26 : 0);
    }
    const roofAt = wx => { for (const r of roofs) if (wx >= r.x && wx < r.x + r.w) return r; return null; };
    // Power lines strung between poles over the rooftops.
    const wires = [];
    for (let x = 340; x < XEND - 120;) {
      const span = 90 + R() * 60, h0 = 96 + R() * 56, h1 = h0 + (R() - 0.5) * 30, sag = 10 + R() * 8;
      wires.push({ x0: x, x1: x + span, y0: h0, y1: h1, sag });
      x += span + 220 + R() * 260 - Math.min(140, x / XEND * 160);
    }
    const wireY = (w, wx) => { const f = (wx - w.x0) / (w.x1 - w.x0); return w.y0 + (w.y1 - w.y0) * f + Math.sin(f * Math.PI) * w.sag; };
    // Background facades (scroll 0.7) and the windows where people wait, placed clear of hazards.
    const facades = [];
    for (let x = -40; x < XEND * PAR_MID + 300;) { const w = 40 + R() * 46; facades.push({ x, w, top: 34 + R() * 60, tone: R(), seed: (R() * 1e6) | 0 }); x += w + 2 + R() * 10; }
    const wins = [];
    let wyPrev = 90;
    for (let k = 0, tArr = 2.6; ; k++, tArr += 1.6 + R() * 0.8) {
      // tArr: seconds after the start when this window passes the plane.
      if (tArr > FLY - 1) break;
      const mx = PX0 + tArr * V * PAR_MID;                // its x in facade space
      let wy = Math.max(40, Math.min(160, wyPrev + (R() - 0.5) * 90));
      // Keep it clear of what will be under the plane at that moment.
      const fx = PX0 + tArr * V;
      for (let tries = 0; tries < 8 && hazardAt(fx, wy, 14); tries++) wy = 40 + R() * 110;
      wyPrev = wy;
      wins.push({ mx, y: wy, t: tArr, state: 0, wave: 0, who: R() });
    }
    // Rain gusts and pigeons on a timetable.
    const rains = [], pigeons = [];
    const timeline = [];
    for (let tt = 6; tt < FLY - 2; tt += 5 + R() * 4) timeline.push({ at: tt, kind: 'rain', y: 30 + R() * 10 });
    for (let tt = 3.5; tt < FLY - 1.5; tt += Math.max(1.4, 4.2 - tt / FLY * 2.6) + R() * 1.5) timeline.push({ at: tt, kind: 'pigeon', y: 40 + R() * 130, sp: 34 + R() * 40, ph: R() * 6 });
    timeline.sort((a, b) => a.at - b.at);

    // A hazard test in world space (foreground), used for placement and for collisions.
    function hazardAt(wx, wy, pad = 0) {
      const r = roofAt(wx);
      if (r && wy > r.top - pad) return 'roof';
      if (!r && wy > STREET - 4 - pad) return 'street';
      for (const rf of roofs) {
        if (rf.x > wx + 30 || rf.x + rf.w < wx - 30) continue;
        for (const it of rf.items) {
          if (it.kind === 'ant' && Math.abs(wx - it.x) < 2 + pad * 0.4 && wy > it.top - pad) return 'aerial';
          if (it.kind === 'ant' && Math.abs(wx - it.x) < 7 && wy > it.top - 2 - pad * 0.4 && wy < it.top + 9) return 'aerial';
          if (it.kind === 'tower' && Math.abs(wx - it.x) < 12 + pad * 0.3 && wy > it.top - pad) return 'tower';
          if (it.kind === 'chim' && Math.abs(wx - it.x) < 5 && wy > it.top - pad * 0.3) return 'chimney';
        }
      }
      for (const w of wires) {
        if (wx < w.x0 - 2 || wx > w.x1 + 2) continue;
        if (Math.abs(wy - wireY(w, Math.max(w.x0, Math.min(w.x1, wx)))) < 2.5 + pad * 0.3) return 'wire';
        if ((Math.abs(wx - w.x0) < 2 && wy > w.y0) || (Math.abs(wx - w.x1) < 2 && wy > w.y1)) return 'pole';
      }
      return null;
    }
    const draftAt = (wx, wy) => { for (const rf of roofs) for (const it of rf.items) if (it.kind === 'chim' && Math.abs(wx - it.x) < 8 && wy < it.top && wy > it.top - 80) return 1 - (it.top - wy) / 80; return 0; };
    const rainAt = sxp => { for (const r of rains) if (Math.abs(sxp - r.x) < 16) return 1; return 0; };

    function crease(why) {
      creases++; inv = 1.6; combo = 0;
      ctx.sfx('hurt'); ctx.shake(3); vy = -40;
      parts.burst(PX0, y, 10, [P.cream, P.s3, P.white], 50, 0.5, 80);
      pops.add(creases >= 3 ? 'CRUMPLED' : 'CREASED!', PX0 + 10, y - 14, P.red);
      if (creases >= 3) { done = true; fallT = 0; inst.result = { win: false, score: Math.round(score), lines: lines('THE TICKET HIT THE STREET') }; }
      void why;
    }

    const inst = {
      result: null,
      get state() { return { y, vy, creases, cx, t }; },
      update(dt) {
        t += dt;
        pops.update(dt); parts.update(dt);
        if (done) { fallT += dt; return; }
        hold = ctx.I.down('a');
        const wx = cx + PX0;
        if (t < FLY) {
          cx += V * dt;
          // Floaty flight: a gentle lift while A is held, a slow sink when it isn't.
          vy += (hold ? -LIFT : GRAV) * dt;
          const dr = draftAt(wx, y);
          if (dr > 0) { vy -= (120 + dr * 220) * dt; draftT += dt; if (draftT > 0.5) { draftT = 0; score += 15; pops.add('+15', PX0, y - 10, P.amber, 0.5); } }
          const rn = rainAt(PX0);
          if (rn) vy += 150 * dt;
          vy *= Math.exp(-1.5 * dt);
          vy = Math.max(-72, Math.min(70, vy));
          y += vy * dt;
          if (y < TOP) { y = TOP; vy = Math.max(0, vy); }
          // Collisions (nose and belly), with a grace period after each crease.
          inv = Math.max(0, inv - dt);
          if (inv <= 0) {
            const hit = hazardAt(wx + 9, y) || hazardAt(wx, y + 2) || hazardAt(wx - 6, y - 1);
            if (hit) crease(hit);
            for (const p of pigeons) if (!p.hit && Math.abs(p.x - PX0) < 8 && Math.abs(p.y - y) < 6) { p.hit = true; crease('pigeon'); }
          }
          if (done) return;
          if (y > STREET - 6) { y = STREET - 6; vy = -50; }
          // Windows: pass one and it lights up.
          for (const w of wins) {
            const wsx = w.mx - cx * PAR_MID;
            if (w.state === 0 && wsx < PX0 - 7) {
              if (Math.abs(y - w.y) <= 9) {
                w.state = 1; lit++; combo++; bestCombo = Math.max(bestCombo, combo);
                const pts = 100 + Math.min(combo - 1, 8) * 25;
                score += pts; pops.add('+' + pts, PX0, w.y - 12, P.amber);
                ctx.sfx(combo > 2 ? 'perfect' : 'good'); parts.burst(wsx, w.y, 8, [P.amber, P.cream, P.white], 40, 0.5, 20);
              } else { w.state = 2; if (combo > 1) pops.add('MISSED ONE', PX0, 30, P.s3, 0.6); combo = 0; }
            }
            if (w.state === 1) w.wave += dt;
          }
          // Timetable: rain clouds drift in, pigeons fly at you.
          while (timeline.length && timeline[0].at <= t) {
            const e = timeline.shift();
            if (e.kind === 'rain') { rains.push({ x: W + 30, y: e.y }); ctx.sfx('whoosh', 0.5); }
            else pigeons.push({ x: W + 10, y: e.y, sp: e.sp, ph: e.ph, hit: false });
          }
          for (const r of rains) r.x -= V * 0.55 * dt;
          for (const p of pigeons) { p.x -= (V + p.sp) * dt; p.y += Math.sin(t * 3 + p.ph) * 12 * dt; }
          for (let i = rains.length - 1; i >= 0; i--) if (rains[i].x < -40) rains.splice(i, 1);
          for (let i = pigeons.length - 1; i >= 0; i--) if (pigeons[i].x < -12) pigeons.splice(i, 1);
          score += dt * 4;
        } else {
          // The final approach: the scroll stops and the ticket glides in through her window.
          for (const p of pigeons) p.x -= (V + p.sp) * dt;
          for (const r of rains) r.x -= V * 0.55 * dt;
          if (!ending) { ending = 0.0001; endY0 = y; delivered = Math.abs(y - 92) < 36; }
          ending += dt;
          const k = Math.min(1, ending / 2.4), e = k * k * (3 - 2 * k);
          y = endY0 + (92 - endY0) * e;
          if (ending > 2.6 && !inst.result) {
            done = true;
            score += (3 - creases) * 500 + (delivered ? 600 : 200);
            ctx.flash(0.5); ctx.sfx('heart');
            inst.result = { win: true, score: Math.round(score), lines: lines(delivered ? 'SOMEBODY WAVED BACK' : 'IT FOUND THE WINDOW') };
          }
        }
      },
      draw(g) {
        // Sky, stars, moon, the far city.
        sky(g, 13, H - 13, [P.ink, P.deep, P.navy, P.indigo, P.violet, '#3a2a52']);
        stars(g, t, { n: 70, seed: 515, y0: 14, y1: 120, drift: cx * 0.05 });
        ellipse(g, 200, 40, 11, 11, P.s3); ellipse(g, 199, 39, 10, 10, P.s4); px(g, 196, 36, P.s2); px(g, 202, 43, P.s2); px(g, 203, 37, P.s3);
        for (const [dx, dy] of [[-13, 0], [13, 0], [0, -13], [0, 13], [-9, -9], [9, 9], [-9, 9], [9, -9]]) px(g, 200 + dx, 40 + dy, P.s1);
        drawStrip(g, skyline(555, 80, '#1a1830', '#5a4a3a', { tall: 1.3 }), cx * 0.2, 96);
        // Facades with their windows (scroll 0.7).
        const mcx = cx * PAR_MID;
        for (const f of facades) {
          const x = Math.round(f.x - mcx);
          if (x > W || x + f.w < 0) continue;
          const body = f.tone < 0.33 ? '#221d33' : f.tone < 0.66 ? '#1d1a2c' : '#27203a';
          rect(g, x, f.top, f.w, H - f.top, body);
          rect(g, x, f.top, f.w, 2, mix(body, P.s2, 0.4)); rect(g, x, f.top, 1, H - f.top, mix(body, P.s2, 0.25)); rect(g, x + f.w - 1, f.top, 1, H - f.top, P.ink);
          const r = rng(f.seed);
          for (let wy = f.top + 6; wy < H - 6; wy += 9) for (let wx2 = x + 4; wx2 < x + f.w - 6; wx2 += 7) { const v = r(); rect(g, wx2, wy, 4, 5, v < 0.1 ? '#6a5530' : v < 0.14 ? '#3a4a66' : '#141221'); }
        }
        // The waiting windows: warm light, someone sitting up.
        for (const w of wins) {
          const x = Math.round(w.mx - mcx), yy = Math.round(w.y);
          if (x < -20 || x > W + 20) continue;
          const on = w.state === 1, pulse = (Math.sin(t * 3 + w.who * 6) + 1) / 2;
          if (!on) { const k = 0.5 + pulse * 0.5; g.globalAlpha = 0.18 * k; ellipse(g, x, yy + 2, 13, 10, P.orange); g.globalAlpha = 1; if (pulse > 0.5) { rect(g, x - 10, yy - 9, 20, 1, P.amber); rect(g, x - 10, yy + 8, 20, 1, P.amber); rect(g, x - 10, yy - 9, 1, 18, P.amber); rect(g, x + 9, yy - 9, 1, 18, P.amber); } }
          else { g.globalAlpha = 0.16; ellipse(g, x, yy + 4, 16, 12, P.amber); g.globalAlpha = 1; for (let i = 0; i < 5; i++) px(g, x - 8 + i * 4, yy + 9 + (i % 2), P.gold3); }
          rect(g, x - 8, yy - 7, 16, 14, P.ink);
          rect(g, x - 7, yy - 6, 14, 12, on ? P.cream : w.state === 2 ? '#5a4520' : P.amber);
          rect(g, x - 7, yy - 6, 14, 2, on ? P.white : P.gold3);
          // A silhouette: head and shoulders; it waves once the ticket goes by.
          const sc = on ? P.brown1 : P.ink;
          ellipse(g, x + (w.who < 0.5 ? -2 : 2), yy - 1, 2.5, 2.5, sc); rect(g, x - 4 + (w.who < 0.5 ? -2 : 2), yy + 2, 9, 4, sc);
          if (on && Math.sin(w.wave * 12) > -0.2 && w.wave < 2) rect(g, x + 4, yy - 5 + (Math.sin(w.wave * 12) > 0.5 ? 0 : 1), 2, 5, sc);
          rect(g, x - 1, yy - 6, 1, 12, P.ink);
        }
        // The final window, sliding in at the end of the city.
        if (t > FLY - 3) {
          const k = Math.min(1, (t - (FLY - 3)) / 3), x = Math.round(W + 50 - k * 70);
          rect(g, x - 26, 40, 60, H - 40, '#2a2240'); rect(g, x - 26, 40, 60, 2, P.s2);
          g.globalAlpha = 0.14; ellipse(g, x, 96, 30, 26, P.amber); g.globalAlpha = 1;
          rect(g, x - 15, 74, 30, 36, P.ink); rect(g, x - 14, 75, 28, 34, P.amber); rect(g, x - 14, 75, 28, 3, P.gold3);
          blob(g, [{ x: x + 2, y: 102, rx: 7, ry: 7, h: 6 }, { x: x + 2, y: 90, rx: 4.5, ry: 5, h: 5, z: 2 }], [P.ink, '#3a0f2a', '#7a1d52', P.magenta, P.pink]);
          const wave = Math.sin(t * 10) > 0;
          line(g, x + 7, 98, x + 11, wave ? 86 : 88, '#7a1d52'); line(g, x + 8, 98, x + 12, wave ? 86 : 88, '#7a1d52');
          rect(g, x - 1, 75, 2, 34, P.ink); rect(g, x - 14, 92, 28, 1, P.ink);
        }
        // Rain clouds and their push.
        for (const r of rains) {
          for (let i = 0; i < 6; i++) blob(g, [{ x: r.x - 14 + i * 6, y: r.y + (i % 2) * 3, rx: 9, ry: 6, h: 5 }], [P.ink, P.deep, P.s0, P.s1, P.s2]);
          for (let i = 0; i < 22; i++) { const xx = r.x - 15 + ((i * 37 + t * 40) % 30), yy = r.y + 8 + ((i * 53 + t * 220) % (STREET - r.y)); line(g, xx, yy, xx - 2, yy + 6, P.s3); }
          g.globalAlpha = 0.08; rect(g, r.x - 16, r.y, 32, STREET - r.y, P.s3); g.globalAlpha = 1;
        }
        // Wires and poles.
        for (const w of wires) {
          const x0 = w.x0 - cx, x1 = w.x1 - cx;
          if (x1 < -4 || x0 > W + 4) continue;
          for (const [px0, py] of [[x0, w.y0], [x1, w.y1]]) { const rf = roofAt(px0 + cx), base = rf ? rf.top : STREET; rect(g, px0 - 1, py - 3, 3, base - py + 3, '#0c0b12'); rect(g, px0 - 5, py - 3, 11, 2, '#0c0b12'); }
          for (let xx = Math.max(0, Math.floor(x0)); xx <= Math.min(W, x1); xx++) px(g, xx, wireY(w, xx + cx), P.s1);
        }
        // Foreground rooftops and what stands on them.
        for (const rf of roofs) {
          const x = Math.round(rf.x - cx);
          if (x > W + 30 || x + rf.w < -30) continue;
          const body = rf.col < 0.5 ? '#100e18' : '#140f1a';
          rect(g, x, rf.top, rf.w, H - rf.top, body); rect(g, x - 1, rf.top - 2, rf.w + 2, 3, '#24202e'); rect(g, x - 1, rf.top - 2, rf.w + 2, 1, '#3a3446');
          for (const it of rf.items) {
            const ix = Math.round(it.x - cx);
            if (it.kind === 'ant') {
              rect(g, ix - 1, it.top, 2, rf.top - it.top, '#2a2836'); px(g, ix - 1, it.top, P.s2);
              rect(g, ix - 7, it.top + 2, 14, 1, '#3a3848'); rect(g, ix - 5, it.top + 5, 10, 1, '#3a3848'); rect(g, ix - 3, it.top + 8, 6, 1, '#3a3848');
              if ((t * 2 + it.x) % 3 < 0.3) px(g, ix, it.top - 1, P.red);
            } else if (it.kind === 'chim') {
              rect(g, ix - 4, it.top, 8, rf.top - it.top, P.brown1); rect(g, ix - 5, it.top, 10, 2, P.brown2);
              // Warm air, shimmering up.
              for (let k = 0; k < 7; k++) { const yy = it.top - 6 - ((t * 30 + k * 11) % 76), a = 1 - (it.top - yy) / 80; g.globalAlpha = 0.35 * a; px(g, ix + Math.sin(yy * 0.3 + t * 4) * 3, yy, P.orange); px(g, ix + 2 + Math.sin(yy * 0.25 + t * 3) * 3, yy - 3, P.amber); }
              g.globalAlpha = 0.05; rect(g, ix - 7, it.top - 80, 14, 80, P.orange); g.globalAlpha = 1;
            } else {
              const tt = it.top;
              for (const lx of [-9, -3, 3, 9]) rect(g, ix + lx, tt + 18, 1, rf.top - tt - 18, '#0c0b12');
              line(g, ix - 9, tt + 22, ix + 9, rf.top - 2, '#0c0b12'); line(g, ix + 9, tt + 22, ix - 9, rf.top - 2, '#0c0b12');
              blob(g, [{ x: ix, y: tt + 10, rx: 12, ry: 9, h: 8, ey: 4 }], [P.ink, P.brown0, P.brown1, P.brown2, P.brown3], { rim: P.cyan });
              poly(g, [[ix - 13, tt + 3], [ix, tt - 6], [ix + 13, tt + 3]], P.brown0);
            }
          }
        }
        // Pigeons.
        for (const p of pigeons) {
          const f = (t * 10 + p.ph) % 2 < 1, x = Math.round(p.x), yy = Math.round(p.y);
          ellipse(g, x, yy, 4, 2.5, P.s2); ellipse(g, x - 3, yy - 1, 2, 2, P.s3); px(g, x - 5, yy - 1, P.amber); px(g, x - 3, yy + 1, P.teal);
          if (f) poly(g, [[x - 1, yy - 1], [x + 3, yy - 7], [x + 4, yy - 1]], P.s3); else poly(g, [[x - 1, yy], [x + 3, yy + 5], [x + 4, yy]], P.s1);
          rect(g, x + 3, yy, 3, 1, P.s1);
        }
        // The plane: a folded bus ticket, pitched by its climb.
        const blink = inv > 0 && (t * 14 | 0) % 2;
        if (!blink) drawPlane(g, PX0 + (ending ? (236 - PX0) * endE() : 0) + (done && !inst.result?.win ? fallT * 30 : 0), done && !inst.result?.win ? y + fallT * fallT * 120 : y, done && !inst.result?.win ? 0.6 + fallT * 4 : ending ? 0.05 : vy * 0.009, creases, ending ? Math.max(0.25, 1.3 - ending * 0.45) : 1.3);
        if (hold && !done && t < FLY) { g.globalAlpha = 0.5; for (let i = 0; i < 3; i++) px(g, PX0 - 10 - i * 4 - ((t * 40) % 4), y + 3 + i, P.s3); g.globalAlpha = 1; }
        parts.draw(g); pops.draw(g);
        // HUD.
        topBar(g, 'TRACK 05  ARE WE THE WAITING', Math.round(score));
        for (let i = 0; i < 3; i++) { g.globalAlpha = i < 3 - creases ? 1 : 0.25; drawPlane(g, 12 + i * 16, 21, 0, 0, 0.7); g.globalAlpha = 1; }
        text(g, 'WINDOWS ' + lit + '/' + wins.length, 60, 17, P.s3);
        if (combo > 1) text(g, 'x' + combo, 250, 17, P.amber, { align: 'right' });
        const prog = Math.min(1, t / FLY);
        rect(g, 20, 217, 216, 3, P.ink); rect(g, 21, 218, 214, 1, P.s1); rect(g, 21, 218, Math.round(214 * prog), 1, P.amber);
        rect(g, 232, 214, 6, 7, P.amber); px(g, 234, 216, P.ink);
        px(g, 21 + Math.round(214 * prog), 217, P.white);
        if (t < 2.4 && (t * 4 | 0) % 2) banner(g, 'HOLD Ⓐ TO FLY', 96, P.amber);
      },
      // Bot: model-predictive. Every frame it simulates a handful of hold/release plans over the
      // next ~1.3 s with the real flight physics, throws out any that hit something, and keeps
      // the one that passes closest to the next lit window (or a comfortable cruising height).
      auto() {
        if (done || t >= FLY) return [];
        const wx = cx + PX0, DT = 1 / 30, N = 40;
        const goals = [];
        for (const w of wins) {
          if (w.state !== 0) continue;
          const tw = (w.mx - cx * PAR_MID - (PX0 - 7)) / (V * PAR_MID);
          if (tw >= -0.05 && tw < N * DT) goals.push({ i: Math.max(0, Math.round(tw / DT)), y: w.y });
        }
        const sim = plan => {
          let yy = y, v = vy, cost = 0;
          for (let i = 0; i < N; i++) {
            const tau = (i + 1) * DT, dx = V * tau;
            v += (plan(i) ? -LIFT : GRAV) * DT;
            const dr = draftAt(wx + dx, yy); if (dr > 0) v -= (120 + dr * 220) * DT;
            for (const r of rains) if (Math.abs(r.x - V * 0.55 * tau - PX0) < 16) { v += 150 * DT; break; }
            v *= Math.exp(-1.5 * DT); v = Math.max(-72, Math.min(70, v));
            yy += v * DT; if (yy < TOP) { yy = TOP; v = Math.max(0, v); }
            if (hazardAt(wx + dx + 9, yy, 4) || hazardAt(wx + dx, yy + 2, 4) || hazardAt(wx + dx - 6, yy, 4)) return { bad: i, cost: 1e9 };
            for (const p of pigeons) if (!p.hit && Math.abs(p.x - (V + p.sp) * tau - PX0) < 11 && Math.abs(p.y - yy) < 10) return { bad: i, cost: 1e9 };
            for (const gl of goals) if (gl.i === i) cost += Math.abs(yy - gl.y) * 40;
            cost += Math.abs(yy - 100) * 0.05 + Math.max(0, yy - 150) * 0.6;
          }
          return { bad: N, cost };
        };
        let best = null, bestHold = false;
        for (let k = 0; k <= N; k += 4) for (const first of [true, false]) {
          const r = sim(i => (i < k) === first);
          const better = !best || (r.bad > best.bad) || (r.bad === best.bad && r.cost < best.cost);
          if (better) { best = r; bestHold = k > 0 ? first : !first; }
        }
        return bestHold ? ['a'] : [];
      },
    };
    function endE() { const k = Math.min(1, ending / 2.4); return k * k * (3 - 2 * k); }
    function drawPlane(g, x, yy, ang, cr, sc = 1) {
      const c = Math.cos(ang), s = Math.sin(ang);
      const P2 = (dx, dy) => [x + (dx * c - dy * s) * sc, yy + (dx * s + dy * c) * sc];
      const bend = cr * 1.2;
      poly(g, [P2(9, 0), P2(-7, -5 + bend), P2(-4, 0)], P.cream);
      poly(g, [P2(9, 0), P2(-4, 0), P2(-7, 3)], P.s3);
      poly(g, [P2(9, 0), P2(-7, 3), P2(-6, 4.5)], P.s2);
      line(g, ...P2(8, 0), ...P2(-5, 0), P.s2);
      line(g, ...P2(2, -2 + bend * 0.4), ...P2(-6, -4 + bend), P.red);
      if (cr) px(g, ...P2(0, -2), P.s2);
    }
    function lines(head) { return [head, `WINDOWS LIT ${lit} OF ${wins.length}`, `BEST RUN ${bestCombo}`, `CREASES ${creases}`]; }
    return inst;
  },
};
