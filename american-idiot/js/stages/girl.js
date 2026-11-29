// Track 9, "Extraordinary Girl": THE CLAW. A date at the boardwalk arcade. A claw machine full
// of plush prizes that settle and jostle like a real pile; hold Left/Right to aim, A to drop.
// The grab depends on how centred the claw is, and a weak grip lets go on the way to the chute.
// Whatsername wants one prize only: the bear with the crooked eye, buried at the bottom of the
// pile. Eight coins, seventy seconds. Win three prizes, including her bear.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, sky, stars, mix, rng, outline, ditherRect } from '../gfx.js';
import { text, wrap, measure } from '../font.js';
import { blob, bust, CAST } from '../art.js';
import { topBar, Particles, Pops } from '../hud.js';

// The glass box. L/R walls, F floor; the chute is left of the wall at CHX, open at the bottom.
const L = 12, R = 190, F = 174, TOP = 40, CHX = 47, WALL_TOP = 124, CHUTE_X = 29;
const COINS = 8, TIME = 70, GRAV = 420;
const SPEED = 55, DROP = 75, LIFT = 60, CARRY = 70;

// ----------------------------------------------------------------- plush sprites
const PINK = [P.blood, '#9a3a50', '#c06078', '#e08aa0', '#ffc0cc'];
const BROWN = [P.ink, P.brown0, P.brown1, P.brown2, P.brown3];
const CROOK = ['#1c1814', '#3a302a', '#5c4e44', '#857464', '#b0a08c'];
// 32x32 plush prizes, centre (16, 17): blob-shaded, rim-lit pink by the cabinet neon.
const eye = (g, x, y) => { rect(g, x, y, 2, 3, P.ink); px(g, x, y, P.white); };
function plush(kind, ramp) {
  const [c, g] = canvas(32, 32);
  const rim = P.pink;
  if (kind === 'bear' || kind === 'crook') {
    const cr = kind === 'crook';
    blob(g, [{ x: 7.5, y: 7.5, rx: 5.2, ry: 5.2, h: 4 }, { x: cr ? 24 : 24.5, y: cr ? 10 : 7.5, rx: cr ? 4 : 5.2, ry: cr ? 3.6 : 5.2, h: 4 }], ramp, { rim });
    ellipse(g, 7.5, 7.5, 2.4, 2.4, ramp[1]); if (!cr) ellipse(g, 24.5, 7.5, 2.4, 2.4, ramp[1]);
    blob(g, [{ x: 16, y: 18, rx: 12.5, ry: 11.5, h: 11 }], ramp, { rim });
    blob(g, [{ x: 16, y: 22.5, rx: 5.5, ry: 4, h: 4, z: 9 }], [ramp[2], ramp[3], ramp[4], P.cream, P.white]);
    rect(g, 14, 20, 4, 2, P.ink); line(g, 16, 22, 16, 23, P.ink); line(g, 14, 24, 18, 24, P.ink);
    if (cr) {
      // One big button eye sewn on too low, one eye stitched shut, a patch on the cheek.
      ellipse(g, 10.5, 16.5, 3.6, 3.6, P.ink); ellipse(g, 10.5, 16.5, 2.6, 2.6, P.s1); px(g, 10, 16, P.ink); px(g, 11, 17, P.ink); px(g, 9, 15, P.s4);
      line(g, 19, 12, 23, 16, P.ink); line(g, 23, 12, 19, 16, P.ink); line(g, 20, 12, 24, 16, P.ink);
      rect(g, 20, 21, 6, 5, P.teal); rect(g, 20, 21, 6, 1, P.cyan);
      for (let i = 0; i < 3; i++) { px(g, 20 + i * 2, 20, P.cream); px(g, 21 + i * 2, 26, P.cream); }
      for (let i = 0; i < 4; i++) px(g, 15, 8 + i * 2, ramp[0]);
    } else { eye(g, 11, 14); eye(g, 19, 14); }
  } else if (kind === 'bunny') {
    blob(g, [{ x: 10.5, y: 8, rx: 3.4, ry: 8, h: 4 }, { x: 21.5, y: 8, rx: 3.4, ry: 8, h: 4 }], ramp, { rim });
    rect(g, 10, 4, 2, 8, P.pink); rect(g, 21, 4, 2, 8, P.pink);
    blob(g, [{ x: 16, y: 20.5, rx: 11.5, ry: 10.5, h: 10 }], ramp, { rim });
    eye(g, 11, 18); eye(g, 19, 18); rect(g, 15, 22, 3, 2, P.magenta); line(g, 15, 25, 17, 25, P.ink);
    line(g, 6, 23, 11, 23, ramp[1]); line(g, 21, 23, 26, 23, ramp[1]);
  } else if (kind === 'chick') {
    blob(g, [{ x: 16, y: 18, rx: 12.5, ry: 12.5, h: 12 }], ramp, { rim });
    line(g, 14, 6, 15, 2, ramp[2]); line(g, 17, 6, 19, 2, ramp[2]); line(g, 16, 6, 16, 3, ramp[3]);
    poly(g, [[12.5, 19], [19.5, 19], [16, 24]], P.orange); line(g, 13, 19, 19, 19, P.blood);
    eye(g, 11, 14); eye(g, 20, 14);
    for (let i = 0; i < 6; i++) px(g, 24 + (i % 2), 18 + i, ramp[1]);
  } else if (kind === 'ghost') {
    blob(g, [{ x: 16, y: 15, rx: 12, ry: 13, h: 12 }], ramp, { rim, clip: (x, y) => y < 25 || (x + 2) % 6 < 3 });
    rect(g, 10, 12, 4, 6, P.ink); rect(g, 19, 12, 4, 6, P.ink); px(g, 10, 12, P.white); px(g, 19, 12, P.white);
    ellipse(g, 16, 21, 2, 1.5, P.ink);
  } else {
    // A fat star with a face.
    const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 7 : 15; pts.push([16 + Math.cos(a) * r, 17.5 + Math.sin(a) * r]); }
    poly(g, pts, ramp[3]); poly(g, [[16, 17.5], ...pts.slice(4, 9)], ramp[2]); poly(g, [[16, 17.5], pts[9], pts[0], pts[1]], ramp[4]);
    eye(g, 12, 15); eye(g, 18, 15); line(g, 14, 21, 18, 21, P.ink);
  }
  return outline(c);
}
let SPR = null;
function sprites() {
  if (SPR) return SPR;
  SPR = {
    crook: plush('crook', CROOK),
    pool: [
      plush('bear', BROWN), plush('bear', PINK), plush('bunny', [P.s1, P.s2, P.s3, P.s4, P.white]), plush('bunny', PINK),
      plush('chick', RAMP.gold), plush('ghost', RAMP.sea), plush('star', RAMP.fire), plush('bear', RAMP.sea), plush('ghost', RAMP.violet), plush('star', RAMP.leaf),
    ],
  };
  return SPR;
}

// Whatsername's lines (all written for the game).
const SAY = {
  start: 'THE CROOKED BEAR. HE IS AT THE BOTTOM.', drop: 'EASY... EASY...', grab: 'YOU GOT IT! DON\'T DROP IT!',
  slip: 'NO NO NO!', miss: 'THIS CLAW IS RIGGED.', prize: 'CUTE. NOT HIM, THOUGH.', bear: 'THAT\'S HIM! HE\'S PERFECT.',
  low: 'LAST COINS, HERO.', idle: 'LEFT A LITTLE. NO, RIGHT.', win: 'MY HERO. KIND OF.',
};

export default {
  id: 'girl', track: 9, song: 'girl', name: 'Extraordinary Girl', title: 'THE CLAW',
  blurb: 'The boardwalk arcade. She wants the crooked-eye bear at the bottom of the claw machine. Eight coins: win three prizes, and one has to be him.',
  how: ['◀▶ AIM THE CLAW', 'Ⓐ DROP', 'CENTRE = GOOD GRIP', 'WIN HER BEAR + 2'],
  par: [2500, 3400, 4300, 5300],
  restartSong: true,
  make(ctx) {
    const S = sprites(), R0 = ctx.rng, parts = Particles(), pops = Pops();
    // ------------------------------------------------------------- the pile
    const bodies = [];
    const add = (x, y, spr, crook = false) => bodies.push({ x, y, vx: 0, vy: 0, r: crook ? 13.5 : 13, spr, crook, held: false, won: false });
    let k = (R0() * 10) | 0;
    for (let i = 0; i < 5; i++) { const x = 62 + i * 26.5; if (i === 3) add(x, F - 14, S.crook, true); else add(x, F - 14, S.pool[k++ % 10]); }
    for (let i = 0; i < 4; i++) add(75 + i * 26.5, F - 38, S.pool[k++ % 10]);
    for (let i = 0; i < 2; i++) add(88 + i * 26.5, F - 62, S.pool[k++ % 10]);
    for (let n = 0; n < 240; n++) physics(1 / 60);

    // ------------------------------------------------------------- state
    let phase = 'aim', pt = 0, cx = CHUTE_X, cy = TOP, open = 1, coins = COINS, time = TIME, t = 0;
    let heldB = null, grip = 0, slipAt = Infinity, travelled = 0, touched = null, score = 0, done = false;
    const won = []; let bear = false;
    let say = SAY.start, sayT = 4, talkT = 2;
    const speak = (s, d = 2.4) => { say = s; sayT = d; talkT = Math.min(1.4, s.length * 0.05); };
    let lowSaid = false, idleT = 0, shake = 0, botAim = null;

    function physics(dt) {
      for (const b of bodies) {
        if (b.held || b.won) continue;
        b.vy += GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        b.vx *= 0.985;
      }
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i]; if (a.held || a.won) continue;
          for (let j = i + 1; j < bodies.length; j++) {
            const b = bodies[j]; if (b.held || b.won) continue;
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
            if (d >= m || d < 0.001) continue;
            const nx = dx / d, ny = dy / d, o = (m - d) / 2;
            a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rv < 0) { const imp = rv * 0.6; a.vx += nx * imp; a.vy += ny * imp; b.vx -= nx * imp; b.vy -= ny * imp; a.vx *= 0.97; b.vx *= 0.97; }
          }
        }
        for (const b of bodies) {
          if (b.held || b.won) continue;
          if (b.x < CHX) {
            // Over the chute: no floor, just the outer wall.
            if (b.x - b.r < L) { b.x = L + b.r; b.vx = Math.abs(b.vx) * 0.3; }
            continue;
          }
          if (b.x + b.r > R) { b.x = R - b.r; b.vx = -Math.abs(b.vx) * 0.3; }
          if (b.y + b.r > F) { b.y = F - b.r; if (b.vy > 0) b.vy = -b.vy * 0.15; b.vx *= 0.85; }
          // The chute wall: a post from WALL_TOP down. Push prizes off its side or top.
          if (b.x - b.r < CHX + 1) {
            if (b.y > WALL_TOP) { b.x = CHX + 1 + b.r; b.vx = Math.max(0, b.vx); }
            else if (b.y + b.r > WALL_TOP && Math.abs(b.x - CHX) < b.r) { b.x += (b.x < CHX ? -1 : 1) * 0.6; }
          }
        }
      }
      for (const b of bodies) if (!b.held && !b.won && Math.abs(b.vx) < 2 && Math.abs(b.vy) < 6 && b.y + b.r >= F - 0.5) b.vx = 0;
    }

    // The prize the claw would close on if dropped at x: the highest one within reach.
    function contactAt(x) {
      let best = null;
      for (const b of bodies) {
        if (b.held || b.won || b.x < CHX) continue;
        if (Math.abs(b.x - x) < b.r + 1.5 && (!best || b.y - b.r < best.y - best.r)) best = b;
      }
      return best;
    }
    const tipY = () => cy + 17;

    function winPrize(b) {
      b.won = true; won.push(b);
      parts.burst(CHUTE_X, F + 8, 14, [P.pink, P.white, P.amber], 70, 0.6);
      if (b.crook) { bear = true; score += 1500; ctx.sfx('perfect'); ctx.flash(0.4); speak(SAY.bear, 3); pops.add('+1500 HER BEAR!', 100, 120, P.amber, 1.2); }
      else { score += 500; ctx.sfx('coin'); speak(SAY.prize); pops.add('+500', 60, 150, P.cream); }
      if (bear && won.length >= 3) finish(true);
    }
    function finish(win) {
      if (done) return;
      done = true;
      if (win) { score += coins * 400 + Math.ceil(Math.max(0, time)) * 20; speak(SAY.win, 9); ctx.sfx('crowd'); }
      inst.result = {
        win, score,
        lines: [win ? 'SHE GOT HER BEAR' : bear ? 'NOT ENOUGH PRIZES' : 'NO CROOKED BEAR', `PRIZES      ${won.length}`, `HER BEAR    ${bear ? 'YES' : 'NO'}`, `COINS LEFT  ${coins}`, `TIME LEFT   ${Math.ceil(Math.max(0, time))}`],
      };
    }

    const inst = {
      result: null,
      get bodies() { return bodies; }, get phase() { return phase; }, get claw() { return { x: cx, y: cy }; },
      update(dt) {
        t += dt; pt += dt;
        if (sayT > 0) sayT -= dt; if (talkT > 0) talkT -= dt;
        if (shake > 0) shake = Math.max(0, shake - dt * 20);
        if (!done) time -= dt;
        physics(dt);
        // Prizes that fall through the chute are won.
        for (const b of bodies) if (!b.won && !b.held && b.x < CHX && b.y > F + 6) { if (!done) winPrize(b); else b.won = true; }
        const I = ctx.I;
        if (phase === 'aim') {
          open = 1;
          if (done) return;
          const ax = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
          cx = Math.max(L + 10, Math.min(R - 10, cx + ax * SPEED * dt));
          if (ax) idleT = 0; else idleT += dt;
          if (idleT > 6 && sayT <= 0) { speak(SAY.idle); idleT = 0; }
          if (time <= 0) return finish(false);
          if (coins <= 0) return finish(false);
          if (I.hit('a')) { coins--; phase = 'drop'; pt = 0; ctx.sfx('coin'); ctx.sfx('whoosh', 0.5); if (sayT <= 0.5) speak(SAY.drop, 1.6); if (coins <= 2 && !lowSaid) { lowSaid = true; } }
        } else if (phase === 'drop') {
          cy += DROP * dt;
          touched = contactAt(cx);
          const stop = touched ? touched.y - touched.r + 7 : F - 3;
          if (tipY() >= stop) { cy = stop - 17; phase = 'close'; pt = 0; ctx.sfx('tick'); }
        } else if (phase === 'close') {
          open = Math.max(0, 1 - pt / 0.35);
          if (pt >= 0.35) {
            const b = contactAt(cx);
            heldB = null; travelled = 0; slipAt = Infinity;
            if (b) {
              const q = Math.max(0, 1 - Math.abs(b.x - cx) / (b.r + 1.5)) * (b.crook ? 0.94 : 1);
              const p = Math.min(1, 0.08 + 0.95 * q ** 1.5);
              if (R0() < p) {
                heldB = b; b.held = true; grip = q;
                const hold = q + R0() * 0.35;
                if (hold < 0.82) slipAt = 10 + R0() * 150;
                ctx.sfx('lock'); speak(SAY.grab, 1.8);
                // The rest of the pile shifts into the gap.
                for (const o of bodies) if (o !== b && !o.held && !o.won && Math.hypot(o.x - b.x, o.y - b.y) < 24) o.vy -= 20;
              } else {
                b.vx += (R0() - 0.5) * 60; b.vy -= 50;
                ctx.sfx('miss'); speak(SAY.miss, 1.8); shake = 2;
              }
            } else { ctx.sfx('miss'); speak(SAY.miss, 1.8); }
            phase = 'lift'; pt = 0;
          }
        } else if (phase === 'lift' || phase === 'carry') {
          if (phase === 'lift') { cy = Math.max(TOP, cy - LIFT * dt); travelled += LIFT * dt; if (cy <= TOP) { phase = 'carry'; pt = 0; } }
          else { const d = CHUTE_X - cx; const s = Math.sign(d) * Math.min(Math.abs(d), CARRY * dt); cx += s; travelled += Math.abs(s); if (Math.abs(d) < 0.5) { phase = 'release'; pt = 0; } }
          if (heldB) {
            heldB.x = cx; heldB.y = cy + 15; heldB.vx = 0; heldB.vy = 0;
            if (travelled >= slipAt) { heldB.held = false; heldB.vy = 10; heldB.vx = (R0() - 0.5) * 20; heldB = null; ctx.sfx('miss'); speak(SAY.slip, 2); shake = 3; open = 0.6; }
          }
        } else if (phase === 'release') {
          open = Math.min(1, pt / 0.3);
          if (heldB && pt > 0.12) { heldB.held = false; heldB.vy = 30; heldB = null; ctx.sfx('jump'); }
          if (pt > 0.9) { phase = 'aim'; pt = 0; if (coins <= 2 && coins > 0 && !done) speak(SAY.low, 2); }
        }
        parts.update(dt); pops.update(dt);
      },
      draw(g) {
        const sh = shake > 0 ? Math.round(Math.sin(t * 80) * shake) : 0;
        drawRoom(g, t);
        g.save(); g.translate(sh, 0);
        drawCabinet(g, t);
        // Glass interior.
        g.save(); g.beginPath(); g.rect(L, 32, R - L, F - 32 + 1); g.clip();
        drawInside(g, t);
        for (const b of bodies) if (!b.won && !b.held) g.drawImage(b.spr, Math.round(b.x - 16), Math.round(b.y - 17));
        if (heldB) g.drawImage(heldB.spr, Math.round(heldB.x - 16), Math.round(heldB.y - 17));
        drawClaw(g, cx, cy, open);
        // Glass: reflection streaks and an edge.
        g.globalAlpha = 0.09; for (const [x0, w] of [[30, 14], [52, 5], [130, 10], [148, 3]]) poly(g, [[x0, 32], [x0 + w, 32], [x0 + w - 40, F], [x0 - 40, F]], P.white); g.globalAlpha = 1;
        g.restore();
        // Aim guide while aiming: a faint drop line to what the claw would hit.
        if (phase === 'aim' && !done) {
          const b = contactAt(cx), y1 = b ? b.y - b.r : F;
          for (let y = TOP + 16; y < y1; y += 4) px(g, cx, y, P.pink);
        }
        drawTray(g, t);
        g.restore();
        parts.draw(g); pops.draw(g);
        drawPanel(g, t);
        topBar(g, 'TRACK 09  EXTRAORDINARY GIRL', score);
      },
      // Bot: dig toward the bear (take whatever sits on him), then any prize near the chute.
      auto() {
        if (phase !== 'aim' || done) return [];
        const crook = bodies.find(b => b.crook && !b.won && !b.held);
        let tgt = null;
        if (crook && crook.x >= CHX) {
          tgt = contactAt(crook.x);
          for (let i = 0; i < 4 && tgt; i++) { const c2 = contactAt(tgt.x); if (c2 === tgt) break; tgt = c2; }
        } else {
          let best = null;
          for (const b of bodies) if (!b.won && !b.held && b.x >= CHX && contactAt(b.x) === b && (!best || b.x < best.x)) best = b;
          tgt = best;
        }
        if (!tgt) return [];
        botAim = tgt.x;
        const d = tgt.x - cx;
        if (Math.abs(d) < 0.6) return pt > 0.25 ? ['a'] : [];
        return [d > 0 ? 'right' : 'left'];
      },
    };

    // ------------------------------------------------------------- painting
    function drawRoom(g, t) {
      sky(g, 0, 206, [P.ink, '#120e1c', '#1c1428', '#241a34']);
      // Other cabinets glowing behind, on the right.
      for (let i = 0; i < 2; i++) { const x = 204 + i * 26; rect(g, x, 120, 22, 86, P.s0); rect(g, x + 3, 128, 16, 12, (t * 3 + i) % 2 < 1 ? P.teal : P.violet); rect(g, x, 120, 22, 4, i ? P.lime : P.cyan); }
      rect(g, 0, 206, W, 18, '#1c1428');
      for (let x = 0; x < W; x += 16) for (let y = 206; y < H; y += 6) rect(g, x + ((y / 6) % 2) * 8, y, 8, 6, '#2a1f3c');
    }
    function drawCabinet(g, t) {
      // Body.
      rect(g, 4, 14, 194, 194, P.blood); rect(g, 6, 16, 190, 190, P.magenta); rect(g, 6, 16, 190, 2, P.pink);
      rect(g, 6, 204, 190, 2, P.blood);
      // Marquee.
      rect(g, 10, 18, 182, 13, P.ink);
      const on = (t * 2 | 0) % 2;
      text(g, 'CLAW KING', 101, 21, on ? P.amber : P.gold2, { align: 'center', shadow: P.blood });
      for (let x = 14; x < 190; x += 10) { const lit = ((x / 10 | 0) + (t * 8 | 0)) % 3 === 0; ellipse(g, x, 30, 1.5, 1.5, lit ? P.white : P.gold1); }
      // Bulbs up the sides.
      for (let y = 36; y < 200; y += 10) for (const x of [7, 195]) { const lit = ((y / 10 | 0) + (t * 8 | 0)) % 3 === 0; px(g, x, y, lit ? P.white : P.pink); px(g, x, y + 1, lit ? P.amber : P.blood); }
      rect(g, L - 2, 32 - 2, R - L + 4, F - 32 + 4, P.ink);
    }
    function drawInside(g, t) {
      sky(g, 32, F - 32, ['#2a1638', '#3a1d4c', '#2a1638', '#1c0f28']);
      stars(g, t, { n: 18, seed: 91, y0: 40, y1: 110, cols: [P.violet, P.pink, P.white] });
      // The rail the claw rides on.
      rect(g, L, 33, R - L, 3, P.s2); rect(g, L, 33, R - L, 1, P.s4);
      // Chute: a hole in the floor behind a short wall, an arrow over it.
      rect(g, L, WALL_TOP, CHX - L, F - WALL_TOP + 1, '#0a0610');
      for (let y = WALL_TOP + 4; y < F; y += 6) rect(g, L + 2, y, CHX - L - 4, 1, '#160c1e');
      rect(g, CHX - 1, WALL_TOP, 3, F - WALL_TOP + 1, P.s2); rect(g, CHX - 1, WALL_TOP, 3, 1, P.s4);
      const bob = (t * 4 | 0) % 2;
      text(g, 'PRIZE', CHUTE_X, WALL_TOP - 20, P.amber, { align: 'center' });
      poly(g, [[CHUTE_X - 4, WALL_TOP - 10 + bob], [CHUTE_X + 5, WALL_TOP - 10 + bob], [CHUTE_X + 0.5, WALL_TOP - 4 + bob]], P.amber);
      rect(g, CHX + 1, F, R - CHX, 1, P.s1);
    }
    function drawClaw(g, x, y, o) {
      x = Math.round(x); y = Math.round(y);
      // Carriage on the rail, cable down to the head.
      rect(g, x - 6, 33, 13, 6, P.s1); rect(g, x - 6, 33, 13, 1, P.s3); px(g, x - 4, 36, P.red);
      rect(g, x, 39, 1, Math.max(0, y - 41), P.s3);
      blob(g, [{ x: x + 0.5, y: y - 3, rx: 7, ry: 4.5, h: 4 }], RAMP.steel, { rim: P.pink });
      const prong = (s) => {
        const p1 = [x + s * (5 + 9 * o), y + 7], p2 = [x + s * (1 + 13 * o), y + 17];
        line(g, x + s * 2, y, p1[0], p1[1], P.s3); line(g, x + s * 2 + s, y, p1[0] + s, p1[1], P.s1);
        line(g, p1[0], p1[1], p2[0], p2[1], P.s3); line(g, p1[0] + s, p1[1], p2[0] + s, p2[1], P.s1);
        px(g, p2[0] - s, p2[1], P.s4);
      };
      prong(-1); prong(1);
      line(g, x, y + 1, x, y + 12 - o * 3, P.s2); line(g, x + 1, y + 1, x + 1, y + 12 - o * 3, P.s1);
    }
    function drawTray(g, t) {
      // Control deck under the glass: joystick, the button, the coin slot, the prize door.
      rect(g, 10, 178, 182, 24, P.blood); rect(g, 10, 178, 182, 2, P.red);
      rect(g, 14, 182, 48, 18, P.ink); rect(g, 15, 183, 46, 16, '#140a14');
      // Won prizes pile up in the prize door, latest in front.
      won.slice(-2).forEach((b, i) => g.drawImage(b.spr, 0, 0, 32, 18, 14 + i * 18, 182, 32, 18));
      text(g, 'PUSH', 38, 200, P.s2, { align: 'center' });
      const ax = (ctx.I.down('right') ? 1 : 0) - (ctx.I.down('left') ? 1 : 0);
      rect(g, 96, 192, 12, 4, P.ink); line(g, 102, 192, 102 + ax * 4, 184, P.s3); ellipse(g, 102 + ax * 4, 183, 3, 3, P.red); px(g, 101 + ax * 4, 182, P.pink);
      const down = ctx.I.down('a');
      ellipse(g, 130, 190 + (down ? 1 : 0), 7, 5, P.ink); ellipse(g, 130, 189 + (down ? 1 : 0), 6, 4, down ? P.amber : P.gold2); px(g, 128, 187 + (down ? 1 : 0), P.gold3);
      rect(g, 160, 184, 22, 14, P.s1); rect(g, 170, 187, 2, 8, P.ink); text(g, '25C', 171, 200, P.s3, { align: 'center' });
    }
    function drawPanel(g, t) {
      // Whatsername watches from the right: a portrait, her speech, the coins and the clock.
      rect(g, 200, 13, 56, 108, P.ink);
      const face = bust(CAST.whats, talkT > 0 && (t * 8 | 0) % 2 === 0);
      rect(g, 203, 16, 50, 58, P.navy);
      g.drawImage(face, 23, 8, 48, 56, 204, 17, 48, 56);
      rect(g, 203, 16, 50, 1, P.pink); rect(g, 203, 73, 50, 1, P.pink);
      text(g, 'SHE SAYS', 228, 76, P.pink, { align: 'center' });
      if (sayT > 0 || done) {
        rect(g, 202, 86, 52, 34, P.cream); poly(g, [[214, 86], [222, 86], [212, 80]], P.cream);
        wrap(say, 48).slice(0, 4).forEach((l, i) => text(g, l, 205, 88 + i * 8, P.ink));
      }
      // Coins.
      rect(g, 200, 124, 56, 58, P.ink);
      text(g, 'COINS', 204, 127, P.s3);
      for (let i = 0; i < COINS; i++) { const x = 206 + (i % 4) * 12, y = 140 + (i >> 2) * 12; ellipse(g, x, y, 4.5, 4.5, i < coins ? P.gold1 : P.s0); ellipse(g, x, y, 3.5, 3.5, i < coins ? P.gold2 : P.s0); if (i < coins) px(g, x - 1, y - 2, P.gold3); }
      const tl = Math.max(0, Math.ceil(time));
      text(g, 'TIME', 204, 166, P.s3); text(g, String(tl), 252, 166, tl <= 10 && (t * 4 | 0) % 2 ? P.red : P.white, { align: 'right' });
      text(g, 'BEAR', 204, 175, P.s3); text(g, bear ? '♥' : '?', 252, 175, bear ? P.pink : P.s2, { align: 'right' });
    }
    return inst;
  },
};
