// Track 6, "St. Jimmy": THE PIT. A basement show seen from above. Jimmy is on the stage,
// yelling you on; the pit is a ring of bodies and the crowd around it is the wall. Move with
// the pad, A shoves (a short dash in the way you face), hold B to brace when someone charges.
// Shove moshers out of the ring and the crowd surfs them away. Get shoved out yourself and it
// costs a heart. Clear all five waves, or still be standing when the set ends.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, ball, rng, mix, ditherRect } from '../gfx.js';
import { text, measure } from '../font.js';
import { JIMMY } from '../art.js';
import { topBar, hearts, Particles, Pops, banner } from '../hud.js';

const CX = 128, CY = 130, R = 94, K = 0.62;      // pit centre (screen), radius (floor units), y squash
const DUR = 70;
const WAVES = [{ n: 3, big: 0 }, { n: 4, big: 0 }, { n: 4, big: 1 }, { n: 5, big: 1 }, { n: 5, big: 2 }];
const MAXV = 92, ACC = 620, DASH_V = 235, DASH_T = 0.2, DASH_CD = 0.42;
const SHIRTS = [[P.ink, P.blood, P.red, '#ff6a5e', P.pink], [P.ink, P.forest, P.green, P.lime, P.cream], [P.s0, P.s1, P.s2, P.s3, P.s4], [P.ink, P.teal, P.cyan, P.ice, P.white], [P.ink, P.gold0, P.gold1, P.gold2, P.gold3], [P.ink, P.deep, P.violet, P.purple, P.pink]];
const HAIR = [P.ink, P.red, P.lime, P.magenta, P.cyan, P.amber, P.brown1, P.cream];
const SHOUTS = ['SHOVE!', 'AGAIN!', 'HARDER!', 'NOBODY STAYS UP!', "THAT'S IT, KID!", 'LOUDER!', 'MORE!'];

const sx = u => CX + u, sy = v => CY + v * K;

export default {
  id: 'jimmy', track: 6, song: 'jimmy', name: 'St. Jimmy', title: 'THE PIT',
  blurb: 'A basement on Fourth Street and Jimmy at the mic. Shove the moshers out of the ring; the crowd will carry them off. Brace when one of them charges. Last one standing gets to stay.',
  how: ['◀▲▼▶ MOVE', 'Ⓐ SHOVE', 'Ⓑ (HOLD) BRACE', 'STAY IN THE RING'],
  par: [6000, 11000, 17000, 24000],
  restartSong: true,
  make(ctx) {
    const Rn = ctx.rng, parts = Particles(), pops = Pops();
    const me = body(0, 30, true);
    me.face = [0, -1];
    const bodies = [me];
    const surfers = [];
    let t = 0, wave = -1, waveT = 0, score = 0, lives = 3, kos = 0, chain = 0, chainT = 0, bestChain = 0, done = false;
    let shout = null, shoutT = 2, strobe = 0, outs = 0, botDashWait = 0;
    const crowd = [];
    { const r = rng(606); for (let i = 0; i < 120; i++) { const a = r() * Math.PI * 2, d = R + 10 + r() * 30; crowd.push({ a, d, hair: mix(HAIR[(r() * HAIR.length) | 0], P.ink, 0.45), shirt: mix(SHIRTS[(r() * SHIRTS.length) | 0][2], P.ink, 0.55), p: r() * 6, arm: r() < 0.3 }); } crowd.sort((a, b) => Math.sin(a.a) * a.d - Math.sin(b.a) * b.d); }

    function body(u, v, player = false, big = false) {
      return { u, v, vu: 0, vv: 0, r: big ? 9 : 7, m: big ? 2.4 : player ? 1.2 : 1, player, big, dash: 0, cd: 0, stun: 0, inv: 0, brace: false,
        face: [0, 1], state: 'wander', st: 0, tu: 0, tv: 0, shirt: player ? [P.ink, '#121217', '#22222b', '#393946', '#5a5a6c'] : SHIRTS[(Rn() * SHIRTS.length) | 0], hair: player ? P.ink : HAIR[(Rn() * HAIR.length) | 0], mohawk: !player && Rn() < 0.4, toss: 0 };
    }
    function spawnWave() {
      wave++; waveT = 0;
      if (wave >= WAVES.length) return;
      const w = WAVES[wave];
      for (let i = 0; i < w.n + w.big; i++) {
        const a = Rn() * Math.PI * 2, big = i < w.big;
        const b = body(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88, false, big);
        b.vu = -Math.cos(a) * 60; b.vv = -Math.sin(a) * 60; b.stun = 0.5; b.st = Rn() * 1.5;
        bodies.push(b);
      }
      ctx.sfx('crowd'); ctx.sfx('chord');
      say(wave === 0 ? 'GET IN THERE!' : wave === WAVES.length - 1 ? 'LAST ONES! GO!' : SHOUTS[(Rn() * SHOUTS.length) | 0]);
    }
    function say(s) { shout = s; shoutT = 1.6; }
    const rOf = b => Math.hypot(b.u, b.v);

    function knockOut(b, by) {
      bodies.splice(bodies.indexOf(b), 1);
      kos++;
      chain = chainT > 0 ? chain + 1 : 1; chainT = 2.2; bestChain = Math.max(bestChain, chain);
      const pts = (b.big ? 450 : 220) * chain;
      score += pts;
      const n = Math.hypot(b.u, b.v) || 1;
      surfers.push({ u: b.u / n * (R + 18), v: b.v / n * (R + 18), a: Math.atan2(b.v, b.u), t: 0, shirt: b.shirt, hair: b.hair, big: b.big, spin: (Rn() - 0.5) * 2 });
      ctx.sfx('crowd'); ctx.sfx('smash', 0.6); ctx.shake(3); strobe = 0.25;
      parts.burst(sx(b.u), sy(b.v), 14, [P.cyan, P.white, b.hair], 90, 0.6);
      pops.add((chain > 1 ? 'CHAIN x' + chain + ' ' : '') + '+' + pts, Math.max(48, Math.min(W - 48, sx(b.u))), Math.max(58, sy(b.v) - 12), chain > 1 ? P.amber : P.cream);
      if (Rn() < 0.5) say(SHOUTS[(Rn() * SHOUTS.length) | 0]);
      void by;
    }
    function playerOut() {
      lives--; outs++; chain = 0;
      ctx.sfx('boom'); ctx.sfx('hurt'); ctx.shake(5); ctx.flash(0.4);
      say(lives > 0 ? 'GET BACK IN THERE!' : 'NOBODY STAYS UP...');
      if (lives <= 0) return finish(false, 'THROWN OUT OF THE SHOW');
      // The crowd tosses you back in: a short arc to near the middle.
      me.toss = 0.7; me.tossFrom = [me.u, me.v]; me.tossTo = [me.u * 0.25, me.v * 0.25]; me.vu = me.vv = 0; me.inv = 1.6;
    }
    function finish(win, msg) {
      if (done) return;
      done = true;
      let bonus = 0;
      if (win) bonus = lives * 700 + Math.max(0, Math.round((DUR - t) * 40));
      score += bonus;
      inst.result = { win, score, lines: [msg, `KNOCKOUTS ${kos}`, `BEST CHAIN ${bestChain}`, `THROWN OUT ${outs}`, win ? `WAVES ${Math.min(wave, WAVES.length)}/${WAVES.length}` : `WAVE ${wave + 1}/${WAVES.length}`, win ? `BONUS ${bonus}` : ''] };
    }

    function physics(dt) {
      for (const b of bodies) {
        if (b.toss > 0) continue;
        b.u += b.vu * dt; b.v += b.vv * dt;
        const fr = b.dash > 0 ? 1 : b.stun > 0 ? 2.2 : 4.5;
        b.vu *= Math.exp(-fr * dt); b.vv *= Math.exp(-fr * dt);
        // The crowd at the edge pushes people back in, unless they're flying.
        const r = rOf(b);
        if (r > R * 0.84) {
          const out = (b.u * b.vu + b.v * b.vv) / (r || 1);
          if (out < 120) { b.vu -= b.u / r * 260 * dt; b.vv -= b.v / r * 260 * dt; }
        }
      }
      // Collisions.
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.toss > 0 || b.toss > 0) continue;
        const du = b.u - a.u, dv = b.v - a.v, d = Math.hypot(du, dv), min = a.r + b.r;
        if (d >= min || d === 0) continue;
        const nu = du / d, nv = dv / d;
        const ma = a.brace ? a.m * 4 : a.m, mb = b.brace ? b.m * 4 : b.m;
        const pen = min - d;
        a.u -= nu * pen * mb / (ma + mb); a.v -= nv * pen * mb / (ma + mb);
        b.u += nu * pen * ma / (ma + mb); b.v += nv * pen * ma / (ma + mb);
        const rel = (a.vu - b.vu) * nu + (a.vv - b.vv) * nv;
        if (rel <= 0) continue;
        // A shove (dash or charge) hits much harder than a bump.
        let jimp = (1.5 * rel) / (1 / ma + 1 / mb);
        const hitter = a.dash > 0 ? a : b.dash > 0 ? b : null;
        if (hitter) {
          const victim = hitter === a ? b : a, sign = hitter === a ? 1 : -1;
          if (!(victim.player && (victim.inv > 0 || victim.toss > 0))) {
            const kick = (hitter.player ? 255 : 230) * (victim.brace ? 0.25 : 1) / (victim.big ? 1.9 : 1);
            victim.vu += nu * sign * kick; victim.vv += nv * sign * kick; victim.stun = victim.brace ? 0.1 : 0.55;
            hitter.vu *= 0.25; hitter.vv *= 0.25; hitter.dash = 0;
            victim.lastHit = hitter;
            ctx.sfx(hitter.player ? 'kick' : 'hurt'); ctx.shake(hitter.player ? 2 : 3);
            parts.burst(sx((a.u + b.u) / 2), sy((a.v + b.v) / 2), 6, [P.white, P.cyan], 60, 0.35);
            if (victim.brace) { pops.add('BRACED', sx(victim.u), sy(victim.v) - 14, P.cyan, 0.5); ctx.sfx('stamp'); }
            continue;
          }
        }
        a.vu -= jimp / ma * nu; a.vv -= jimp / ma * nv;
        b.vu += jimp / mb * nu; b.vv += jimp / mb * nv;
      }
    }

    function moshAI(b, dt) {
      b.st -= dt;
      if (b.stun > 0) { b.stun -= dt; return; }
      const du = me.u - b.u, dv = me.v - b.v, d = Math.hypot(du, dv) || 1;
      const aggro = 0.2 + wave * 0.12 + (b.big ? 0.15 : 0);
      if (b.state === 'wind') {
        // Telegraph: crouch and shake, then charge at where you were.
        if (b.st <= 0) { b.state = 'charge'; b.st = 0.32; b.dash = 0.32; const n = Math.hypot(b.tu - b.u, b.tv - b.v) || 1; b.vu = (b.tu - b.u) / n * (b.big ? 190 : 215); b.vv = (b.tv - b.v) / n * (b.big ? 190 : 215); ctx.sfx('whoosh', 0.6); }
        b.vu *= 0.8; b.vv *= 0.8;
        return;
      }
      if (b.state === 'charge') { b.dash = Math.max(0, b.dash - dt); if (b.st <= 0) { b.state = 'wander'; b.st = 1 + Rn() * 1.2; } return; }
      if (b.st <= 0) {
        if (d < 90 && Rn() < aggro && me.toss <= 0) { b.state = 'wind'; b.st = b.big ? 0.75 : 0.6; b.tu = me.u; b.tv = me.v; return; }
        b.state = Rn() < 0.45 ? 'chase' : 'wander'; b.st = 0.8 + Rn() * 1.4;
        const a = Rn() * Math.PI * 2, rr = Rn() * R * 0.6; b.tu = Math.cos(a) * rr; b.tv = Math.sin(a) * rr;
      }
      let gu = b.state === 'chase' ? me.u : b.tu, gv = b.state === 'chase' ? me.v : b.tv;
      // Moshers don't like the edge either.
      if (rOf(b) > R * 0.7) { gu = 0; gv = 0; }
      const n = Math.hypot(gu - b.u, gv - b.v) || 1, max = b.big ? 48 : 62;
      b.vu += (gu - b.u) / n * 300 * dt; b.vv += (gv - b.v) / n * 300 * dt;
      const s = Math.hypot(b.vu, b.vv); if (s > max && b.dash <= 0) { b.vu *= max / s; b.vv *= max / s; }
      b.face = [(gu - b.u) / n, (gv - b.v) / n];
    }

    const inst = {
      result: null,
      get stats() { return { t, wave, kos, lives, score, n: bodies.length - 1 }; },
      update(dt) {
        if (done) return;
        t += dt; waveT += dt; strobe = Math.max(0, strobe - dt); shoutT -= dt; chainT -= dt;
        if (shoutT < -3) say(SHOUTS[(Rn() * SHOUTS.length) | 0]);
        if (wave < 0 && t > 1) spawnWave();
        const left = bodies.length - 1;
        if (wave >= 0 && wave < WAVES.length && (left === 0 || (waveT > 16 && left < 4))) {
          if (left === 0 && wave === WAVES.length - 1) { spawnWave(); return finish(true, 'LAST ONE STANDING'); }
          spawnWave();
          if (wave < WAVES.length) pops.add('WAVE ' + (wave + 1), W / 2, 96, P.amber, 1.2);
        }
        // You.
        me.inv = Math.max(0, me.inv - dt); me.cd = Math.max(0, me.cd - dt); me.dash = Math.max(0, me.dash - dt);
        if (me.toss > 0) {
          me.toss -= dt;
          const k = 1 - Math.max(0, me.toss) / 0.7;
          me.u = me.tossFrom[0] + (me.tossTo[0] - me.tossFrom[0]) * k; me.v = me.tossFrom[1] + (me.tossTo[1] - me.tossFrom[1]) * k;
          me.lift = Math.sin(k * Math.PI) * 26;
          if (me.toss <= 0) { me.toss = 0; me.lift = 0; ctx.sfx('tom'); }
        } else {
          me.brace = ctx.I.down('b') && me.dash <= 0;
          const [ax, ay] = ctx.I.axis();
          if ((ax || ay) && me.stun <= 0) { const n = Math.hypot(ax, ay); me.face = [ax / n, ay / n]; }
          if (!me.brace && me.stun <= 0 && me.dash <= 0) {
            if (ax || ay) { const n = Math.hypot(ax, ay); me.vu += ax / n * ACC * dt; me.vv += ay / n * ACC * dt; }
            const s = Math.hypot(me.vu, me.vv); if (s > MAXV) { me.vu *= MAXV / s; me.vv *= MAXV / s; }
          }
          if (me.stun > 0) me.stun -= dt;
          if (ctx.I.hit('a') && me.cd <= 0 && me.stun <= 0) { me.dash = DASH_T; me.cd = DASH_CD; me.vu = me.face[0] * DASH_V; me.vv = me.face[1] * DASH_V; ctx.sfx('whoosh'); }
        }
        for (const b of bodies) if (!b.player) moshAI(b, dt);
        physics(dt);
        // Who fell out of the ring?
        for (const b of bodies.slice()) {
          if (rOf(b) <= R + 2 || b.toss > 0) continue;
          if (b.player) { if (me.inv <= 0) playerOut(); else { const r = rOf(b); b.u *= (R - 4) / r; b.v *= (R - 4) / r; b.vu *= -0.3; b.vv *= -0.3; } }
          else knockOut(b, b.lastHit);
          if (done) return;
        }
        for (const s of surfers) { s.t += dt; s.a += dt * 0.5 * (s.spin > 0 ? 1 : -1); }
        for (let i = surfers.length - 1; i >= 0; i--) if (surfers[i].t > 2.4) surfers.splice(i, 1);
        parts.update(dt); pops.update(dt);
        if (t >= DUR) finish(lives > 0, lives > 0 ? 'STILL STANDING AT THE LAST CHORD' : 'THROWN OUT');
      },
      draw(g) {
        const b8 = ctx.beat();
        // Basement floor.
        rect(g, 0, 0, W, H, '#1c1820');
        for (let y = 13; y < H; y += 2) for (let x = (y * 3) % 7; x < W; x += 7) px(g, x, y, '#221d27');
        ellipse(g, CX, CY, R + 2, (R + 2) * K, '#2b2531');
        ellipse(g, CX, CY, R - 8, (R - 8) * K, '#302a37');
        for (const [x, y, w] of [[90, 120, 10], [160, 150, 7], [120, 170, 12]]) { g.globalAlpha = 0.3; ellipse(g, x, y, w, w * 0.4, P.amber); g.globalAlpha = 1; }
        // Light beams from the stage, pulsing on the beat.
        const pulse = (b8 % 1) < 0.15 ? 0.06 : 0;
        const cols = [P.red, P.magenta, P.amber, P.cyan];
        for (let i = 0; i < 4; i++) {
          const x0 = 40 + i * 58, a = Math.PI / 2 + Math.sin(t * (0.9 + i * 0.25) + i) * 0.55;
          g.globalAlpha = 0.1 + pulse;
          poly(g, [[x0, 40], [x0 + Math.cos(a) * 200 - Math.sin(a) * 26, 40 + Math.sin(a) * 200 + Math.cos(a) * 26], [x0 + Math.cos(a) * 200 + Math.sin(a) * 26, 40 + Math.sin(a) * 200 - Math.cos(a) * 26]], cols[i]);
          g.globalAlpha = 1;
        }
        // The crowd: a ring of heads and shoulders, jumping on the beat.
        for (const c of crowd) {
          const x = CX + Math.cos(c.a) * c.d, y = CY + Math.sin(c.a) * c.d * K;
          if (y < 46) continue;
          const jump = Math.max(0, Math.sin(b8 * Math.PI * 2 + c.p)) * 2;
          ellipse(g, x, y + 1, 6, 4, P.ink);
          ellipse(g, x, y - jump, 5, 3.5, c.shirt);
          ball(g, x, y - 3 - jump, 3, 3, [P.ink, c.hair, c.hair, mix(c.hair, P.white, 0.3), mix(c.hair, P.white, 0.5)]);
          if (c.arm && Math.sin(b8 * Math.PI + c.p) > 0) { rect(g, x + 3, y - 9 - jump * 2, 2, 5, '#c58c66'); px(g, x + 3, y - 10 - jump * 2, '#efc29a'); }
        }
        // Crowd-surfed moshers: flat on their backs, carried around the ring on hands.
        for (const s of surfers) {
          const k = Math.min(1, s.t / 0.4), rr = R + 18 + k * 6, a = s.a;
          const x = CX + Math.cos(a) * rr, y = CY + Math.sin(a) * rr * K - Math.sin(Math.min(1, s.t * 3) * Math.PI) * 10 - 6;
          if (s.t > 1.8) g.globalAlpha = Math.max(0, (2.4 - s.t) / 0.6);
          for (let i = -2; i <= 2; i++) rect(g, x + i * 4, y + 5, 1, 4, '#c58c66');
          ellipse(g, x, y, s.big ? 10 : 8, 4, P.ink); ellipse(g, x, y, s.big ? 9 : 7, 3, s.shirt[2]);
          ball(g, x + Math.cos(a + 1.57) * 7, y, 3, 3, [P.ink, s.hair, s.hair, P.s3, P.white]);
          g.globalAlpha = 1;
        }
        // The stage: front edge, amps, Jimmy at the mic.
        rect(g, 0, 13, W, 36, '#140e14');
        for (const x of [6, 214]) { rect(g, x, 15, 36, 30, P.ink); rect(g, x + 2, 17, 32, 26, '#1d1d24'); for (let y = 19; y < 41; y += 2) rect(g, x + 3, y, 30, 1, P.s0); rect(g, x, 15, 36, 2, P.s2); }
        rect(g, 0, 45, W, 4, P.brown1); rect(g, 0, 45, W, 1, P.brown3); rect(g, 0, 49, W, 1, P.ink);
        const J = JIMMY[(t * (shoutT > 0 ? 6 : 2) | 0) % 2];
        g.drawImage(J, 0, 0, J.width, J.height, 112, 46 - J.height * 2 + 6, J.width * 2, J.height * 2);
        rect(g, 106, 22, 1, 25, P.s3); rect(g, 104, 21, 5, 3, P.s2);
        if (shout && shoutT > 0) {
          const w = measure(shout) + 8, x = Math.min(W - w - 4, 150);
          rect(g, x, 18, w, 12, P.cream); rect(g, x, 18, w, 1, P.white); poly(g, [[x, 26], [x - 6, 30], [x + 4, 29]], P.cream);
          text(g, shout, x + 4, 21, P.blood);
        }
        // Bodies, back to front.
        const list = bodies.slice().sort((a, b) => a.v - b.v);
        for (const b of list) drawBody(g, b);
        parts.draw(g); pops.draw(g);
        if (strobe > 0 && (t * 30 | 0) % 2) { g.globalAlpha = 0.12; rect(g, 0, 13, W, H - 13, P.white); g.globalAlpha = 1; }
        // HUD.
        topBar(g, 'TRACK 06  ST. JIMMY', score);
        rect(g, 0, 212, W, 12, P.ink); rect(g, 0, 212, W, 1, P.s0);
        hearts(g, lives, 3, 4, 214);
        text(g, `WAVE ${Math.min(WAVES.length, Math.max(1, wave + 1))}/${WAVES.length}`, 46, 215, P.s3);
        text(g, `KO ${kos}`, 104, 215, P.cream);
        if (chain > 1 && chainT > 0) text(g, 'CHAIN x' + chain, 140, 215, P.amber);
        const left = Math.max(0, DUR - t);
        rect(g, 196, 216, 56, 4, P.s0); rect(g, 196, 216, Math.round(56 * left / DUR), 4, left < 10 ? P.red : P.amber);
        if (t < 1.6 && (t * 4 | 0) % 2) banner(g, 'INTO THE PIT!', 100, P.amber, P.blood);
      },
      // Bot: picks the mosher nearest the ring edge, gets behind it (between it and the middle),
      // walks into position facing outward and shoves. Braces when a charger winds up at it,
      // and heads back to the middle when it's near the edge itself.
      auto() {
        const out = [];
        if (me.toss > 0) return out;
        // A charger winding up and aimed near us: brace.
        for (const b of bodies) if (!b.player && b.state === 'wind' && Math.hypot(b.u - me.u, b.v - me.v) < 80 && b.st < 0.35) return ['b'];
        for (const b of bodies) if (!b.player && b.state === 'charge' && b.dash > 0 && Math.hypot(b.u - me.u, b.v - me.v) < 40) return ['b'];
        const myR = rOf(me);
        let target = null, best = -1e9;
        for (const b of bodies) {
          if (b.player) continue;
          const score = rOf(b) - Math.hypot(b.u - me.u, b.v - me.v) * 0.6 - (b.big ? 20 : 0);
          if (score > best) { best = score; target = b; }
        }
        let gu = 0, gv = 0, push = false;
        if (target && myR < R * 0.78) {
          const tr = rOf(target) || 1, ou = target.u / tr, ov = target.v / tr;
          const back = target.r + me.r + 10;
          gu = target.u - ou * back; gv = target.v - ov * back;
          const du = target.u - me.u, dv = target.v - me.v, d = Math.hypot(du, dv);
          const along = (du * ou + dv * ov) / (d || 1);
          if (d < back + 12 && along > 0.82 && me.cd <= 0) push = true;
          if (Math.hypot(gu - me.u, gv - me.v) < 5) { gu = target.u; gv = target.v; }
        }
        if (push) {
          // Face straight at the target first, then shove next frame.
          const du = target.u - me.u, dv = target.v - me.v;
          const dir = dir8(du, dv);
          out.push(...dir);
          if (botDashWait > 0) { botDashWait--; return out; }
          out.push('a'); botDashWait = 1;
          return out;
        }
        botDashWait = 1;
        out.push(...dir8(gu - me.u, gv - me.v, 3));
        return out;
      },
    };

    function dir8(du, dv, dead = 0.5) {
      const o = [], n = Math.hypot(du, dv);
      if (n < dead) return o;
      if (du / n > 0.38) o.push('right'); if (du / n < -0.38) o.push('left');
      if (dv / n > 0.38) o.push('down'); if (dv / n < -0.38) o.push('up');
      return o;
    }

    // A body seen from above: shadow, shoulders, arms, head. Shaded, rim-lit, outlined.
    function drawBody(g, b) {
      const x = sx(b.u), y = sy(b.v) - (b.lift || 0);
      if (b.player && b.inv > 0 && !b.toss && (t * 14 | 0) % 2) return;
      g.globalAlpha = 0.45; ellipse(g, sx(b.u), sy(b.v) + 2, b.r + 1, (b.r + 1) * 0.55, P.ink); g.globalAlpha = 1;
      const wob = b.state === 'wind' ? Math.round(Math.sin(t * 60)) : 0;
      const sw = b.r + 1, sh = b.r * 0.7;
      // Arms: out front when shoving or charging.
      const [fu, fv] = b.face, reach = b.dash > 0 ? 8 : 3;
      for (const s of [-1, 1]) {
        const ax = x + wob + (-fv * s) * (sw - 2) + fu * reach, ay = y - 3 + (fu * s) * (sh - 2) * K + fv * reach * K;
        line(g, x + wob + (-fv * s) * (sw - 3), y - 3 + (fu * s) * (sh - 3) * K, ax, ay, P.ink);
        rect(g, ax - 1, ay - 1, 3, 3, b.player ? '#efc29a' : '#c58c66');
      }
      ellipse(g, x + wob, y - 2, sw + 1, sh + 1, P.ink);
      ball(g, x + wob, y - 2, sw, sh, b.shirt, { rim: b.player ? P.cyan : b.state === 'wind' ? P.red : null });
      // Head, with hair.
      const hx = x + wob + fu * 1.5, hy = y - 6 + fv;
      ellipse(g, hx, hy, 4.5, 4.5, P.ink);
      ball(g, hx, hy, 3.6, 3.6, b.player ? RAMP.skinL : RAMP.skinM);
      if (b.player) { for (let i = 0; i < 7; i++) { const a = -Math.PI + i * Math.PI / 6; line(g, hx, hy - 1, hx + Math.cos(a) * 6, hy - 1 + Math.sin(a) * 5, P.ink); } ball(g, hx, hy - 1, 3.4, 3, [P.ink, P.ink, '#1e1e2a', '#33334a', '#5a5a80']); }
      else if (b.mohawk) rect(g, hx - 1, hy - 6, 2, 7, b.hair);
      else ball(g, hx, hy - 1, 3.4, 2.6, [P.ink, b.hair, b.hair, mix(b.hair, P.white, 0.3), mix(b.hair, P.white, 0.5)]);
      if (b.player) {
        // Shove cooldown ring under you, the brace stance as a blue ring.
        const bob = Math.round(Math.sin(t * 8));
        poly(g, [[x - 3, y - 19 + bob], [x + 4, y - 19 + bob], [x + 0.5, y - 15 + bob]], P.cyan); rect(g, x - 3, y - 20 + bob, 7, 1, P.ice);
        if (b.brace) ring(g, sx(b.u) + 0.5, sy(b.v) + 0.5, b.r + 4, P.cyan);
        else if (b.cd <= 0) { g.globalAlpha = 0.6; ring(g, sx(b.u) + 0.5, sy(b.v) + 2.5, b.r + 3, P.cream); g.globalAlpha = 1; }
      }
      if (b.state === 'wind' && (t * 10 | 0) % 2) text(g, '!', x, y - 18, P.red, { align: 'center', shadow: P.ink });
    }
    return inst;
  },
};
