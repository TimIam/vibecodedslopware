// Track 3, "Holiday": SKATE AND TAG. Parade day downtown. Jesus skateboards right on his own,
// faster and faster. A ollies (hold it for a higher jump); B sprays paint. Pass a propaganda
// poster or billboard with it in reach and press B to tag over it: low posters on the hoarding
// are reachable from the ground, the big billboards on poles only from the top of a held ollie.
// Cones and barricades want a quick ollie; the marching band and the cops want a big one.
// Three crashes and the parade wins. Tag the quota before the route runs out.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, sky, skyline, drawStrip, spr, rng, mix, outline, ditherRect } from '../gfx.js';
import { text, wrap, measure } from '../font.js';
import { blob, JESUS } from '../art.js';
import { topBar, hearts, Particles, Pops, banner } from '../hud.js';

const DUR = 52;                 // seconds of parade route
const QUOTA = 10;               // tags needed to clear
const PX = 66;                  // the skater's screen x
const GY = 182;                 // ground line (feet)
const V0 = 250, G_HOLD = 380, G_FALL = 1000, HOLD_T = 0.2;
const PUFF = 18, PUFF_T = 0.22, PUFF_CD = 0.3;
const SLOGANS = ['CELEBRATE!', 'BUY BONDS', 'STAY SCARED', 'OBEY', 'TRUST US', "DON'T ASK", 'SHOP MORE', 'BE PROUD', 'ALL IS WELL', 'SMILE!', 'STAY TUNED', 'NO WORRIES'];
const MARKS = ['heart', 'bolt', 'no', 'x'];
// Obstacles: height to clear, hitbox width, walking speed (px/s, leftward).
const OBS = { cone: { h: 10, w: 8, v: 0 }, barricade: { h: 18, w: 22, v: 0 }, marcher: { h: 30, w: 12, v: 22 }, cop: { h: 34, w: 10, v: 34 } };

const speedAt = t => 100 + 56 * Math.min(1, t / 40);

// Ollie physics, shared by the game and the bot's planner: height over time for a tap or a hold.
const OLLIE = [false, true].map(hold => {
  const tab = [];
  let h = 0, v = V0;
  for (let i = 0; i < 120; i++) {
    tab.push(Math.max(0, h));
    for (let k = 0; k < 2; k++) { const s = (i * 2 + k) / 240, g = hold && s < HOLD_T && v > 0 ? G_HOLD : G_FALL; v -= g / 240; h += v / 240; }
  }
  return tab;
});
const ollie = (tau, hold) => OLLIE[hold ? 1 : 0][Math.min(119, Math.round(tau * 120))];
function peakTime(hold) { return hold ? HOLD_T + (V0 - G_HOLD * HOLD_T) / G_FALL : V0 / G_FALL; }
// Take-off distances (obstacle centre ahead of the skater) from which a jump clears it.
function jumpWindow(rel, w, oh, hold) {
  let lo = null, hi = null;
  for (let d = 0; d <= 160; d += 1) {
    let ok = true;
    for (let i = 0; i < 120; i++) {
      const p = rel * i / 120;
      if (Math.abs(d - p) < w / 2 + 5 && ollie(i / 120, hold) < oh - 1) { ok = false; break; }
      if (p > d + w / 2 + 6) break;
    }
    if (ok) { if (lo === null) lo = d; hi = d; } else if (lo !== null) break;
  }
  return lo === null ? null : [lo, hi];
}

let ART = null;
function art() {
  if (ART) return ART;
  const cone = spr(`
....o....
...oOo...
...wWw...
..oOOOo..
..wWWWw..
.oOOOOOo.
kkkkkkkkk
`, { o: P.orange, O: '#ffa45a', w: P.s4, W: P.white, k: P.s1 }, { outline: true });
  const barricade = spr(`
rrwwrrwwrrwwrrwwrrwwrr
rrwwrrwwrrwwrrwwrrwwrr
RRWWRRWWRRWWRRWWRRWWRR
..k................k..
..k................k..
.k..................k.
.k..................k.
.k..................k.
k....................k
`, { r: P.red, R: P.blood, w: P.white, W: P.s3, k: P.s2 }, { outline: true });
  const marcherArt = (a, b) => `
.....W.........
....WWW........
....rrr........
....rRr........
....rrr........
...kkkkk.......
....sSs........
....sSs.GGGG...
...rrrrrGYYYYG.
..rRRRRrGYkkYG.
..rRgRRrGYYYYG.
..rRgRRr.GGGG..
..sRRRRrs......
...rRRRr.......
...wwwww.......
...${a}.......
...${b}.......
..kkk.kkk......
`;
  const MP = { W: P.white, r: P.red, R: P.blood, k: P.ink, s: '#c58c66', S: '#efc29a', G: P.gold1, Y: P.gold2, g: P.gold3, w: P.s4 };
  const marcher = [spr(marcherArt('ww.ww', 'ww.ww'), MP, { outline: true }), spr(marcherArt('ww..w', 'w...w'), MP, { outline: true })];
  const copArt = (a, b) => `
...nnnnn...
..NNNNNNN..
...kkkkk...
...sSSSs...
...sSeSs...
...sSSSs...
..nnnnnnn..
.nNNNyNNNn.
.nNNNNNNNn.
.sNNNNNNNs.
.s.nNNNn.sb
...nnnnn..b
...${a}...
...${b}...
...nn.nn...
..kkk.kkk..
`;
  const CP = { n: P.navy, N: P.indigo, k: P.ink, s: '#8f5a36', S: '#c48a5a', e: P.ink, y: P.gold2, b: P.s2 };
  const cop = [spr(copArt('nn.nn', 'nn.nn'), CP, { outline: true }), spr(copArt('nn..n', 'n...n'), CP, { outline: true })];
  const board = spr(`
.kkkkkkkkkkkkkk.
kRRRRRRRRRRRRRRk
.kkkkkkkkkkkkkk.
..ww........ww..
`, { k: P.ink, R: P.red, w: P.s3 });
  const can = spr(`
.c.
rrr
rWr
rrr
rrr
`, { c: P.s4, r: P.red, W: P.white }, { outline: true });
  return (ART = { cone, barricade, marcher, cop, board, can });
}

// The route: a list of chunks, each a few things at world x positions.
function buildRoute(R) {
  const items = [];
  let x = 360, n = 0;
  const end = 6500;
  const slogan = () => SLOGANS[(R() * SLOGANS.length) | 0];
  while (x < end) {
    const k = R();
    const early = x < 1300;
    if (k < 0.2) items.push({ kind: 'poster', x, w: 40, text: slogan() });
    else if (k < 0.36) items.push({ kind: 'board', x, w: 60, text: slogan() });
    else if (k < 0.5) items.push({ kind: 'obs', type: 'cone', x }), items.push({ kind: 'poster', x: x + 110, w: 40, text: slogan() });
    else if (k < 0.62) items.push({ kind: 'obs', type: 'barricade', x }), items.push({ kind: 'board', x: x + 30, w: 60, text: slogan() });
    else if (k < 0.74) items.push({ kind: 'obs', type: early ? 'cone' : 'marcher', x: x + (early ? 0 : 60) });
    else if (k < 0.86) items.push({ kind: 'obs', type: early ? 'barricade' : 'cop', x: x + (early ? 0 : 80) });
    else items.push({ kind: 'poster', x, w: 40, text: slogan() }), items.push({ kind: 'obs', type: 'cone', x: x + 150 });
    x += 230 + R() * 70 - Math.min(40, n * 1.5);
    n++;
  }
  for (const it of items) if (it.kind === 'obs') Object.assign(it, OBS[it.type], { hit: false, fly: 0 });
  for (const it of items) if (it.kind !== 'obs') Object.assign(it, { tagged: false, missed: false, k: 0, mark: MARKS[(R() * MARKS.length) | 0] });
  return items;
}

// Screen y ranges of the two kinds of target.
const POSTER_Y = [118, 146], BOARD_Y = [50, 84];

export default {
  id: 'holiday', track: 3, song: 'holiday', name: 'Holiday', title: 'SKATE AND TAG',
  blurb: 'Parade day, and every wall is selling the war. Skate the route and spray over the propaganda. Low posters you can tag from the ground; the big billboards only from the top of a big ollie.',
  how: ['Ⓐ OLLIE (HOLD=HIGH)', 'Ⓑ SPRAY PAINT', 'TAG ' + QUOTA + ' TO CLEAR', '3 CRASHES = OUT'],
  par: [8000, 13000, 18000, 23000],
  restartSong: true,
  make(ctx) {
    const A = art(), R = ctx.rng, parts = Particles(), pops = Pops();
    const route = buildRoute(R);
    let t = 0, cam = 0, speed = speedAt(0), slow = 1, h = 0, vy = 0, grounded = true, holdT = 0;
    let lives = 3, inv = 0, paint = 100, puff = 0, sprayCd = 0, score = 0, combo = 0, bestCombo = 0, tags = 0, airTags = 0, crashes = 0, done = false;
    let pushT = 0, airTagThisJump = 0, botHoldA = false, botBig = false, rattleT = 0;
    const confetti = Array.from({ length: 46 }, () => ({ x: R() * W, y: R() * H, v: 14 + R() * 20, c: [P.red, P.amber, P.cyan, P.white, P.pink][(R() * 5) | 0], p: R() * 6 }));
    const targets = route.filter(i => i.kind !== 'obs').length;

    const headY = () => GY - h - 22;
    const reach = () => [headY() - 30, headY() + 12];
    const yRange = it => it.kind === 'poster' ? POSTER_Y : BOARD_Y;
    const inReach = it => {
      const sx = it.x - cam;
      if (PX + 8 < sx || PX - 8 > sx + it.w) return false;
      const [a, b] = reach(), [y0, y1] = yRange(it);
      return a <= y1 && b >= y0;
    };

    function crash(o) {
      if (inv > 0) return;
      lives--; crashes++; inv = 1.4; combo = 0; slow = 0.55;
      o.hit = true; o.fly = 0.001;
      ctx.sfx('hurt'); ctx.sfx('skid'); ctx.shake(4);
      parts.burst(PX, GY - 8, 14, [P.s4, P.red, P.amber], 90, 0.6);
      pops.add('CRASH!', PX, GY - 40, P.red);
      if (lives <= 0) finish(false, 'THE PARADE ROLLED OVER YOU');
    }
    function tag(it) {
      it.tagged = true; tags++; combo++; bestCombo = Math.max(bestCombo, combo);
      const air = !grounded;
      if (air) { airTags++; airTagThisJump++; }
      const mult = 1 + Math.min(combo - 1, 8) * 0.25;
      const pts = Math.round(((it.kind === 'board' ? 320 : 220) + (air ? 120 : 0)) * mult);
      score += pts;
      ctx.sfx('spray', 1.2); ctx.sfx(it.kind === 'board' ? 'perfect' : 'good');
      const sx = it.x - cam + it.w / 2, [y0, y1] = yRange(it);
      parts.burst(sx, (y0 + y1) / 2, 16, [P.red, P.pink, P.cream, P.amber], 70, 0.6, 40);
      pops.add('+' + pts + (combo > 1 ? ' x' + combo : ''), sx, y0 - 6, it.kind === 'board' ? P.amber : P.cream);
      if (tags === QUOTA) { ctx.sfx('power'); pops.add('QUOTA!', W / 2, 60, P.lime, 1.4); }
    }
    function finish(win, msg) {
      if (done) return;
      done = true;
      if (win) score += lives * 600 + Math.max(0, tags - QUOTA) * 300;
      inst.result = { win, score, lines: [msg, `TAGGED   ${tags} OF ${targets}`, `AIR TAGS ${airTags}`, `CRASHES  ${crashes}`, `BEST COMBO ${bestCombo}`, win ? `HEARTS BONUS ${lives * 600}` : ''] };
    }

    const inst = {
      result: null,
      route,
      get stats() { return { t, tags, lives, score, cam }; },
      update(dt) {
        if (done) return;
        t += dt;
        inv = Math.max(0, inv - dt); sprayCd = Math.max(0, sprayCd - dt); puff = Math.max(0, puff - dt); rattleT = Math.max(0, rattleT - dt);
        slow = Math.min(1, slow + dt * 0.5);
        speed = speedAt(t) * slow;
        cam += speed * dt;
        pushT += dt;
        paint = Math.min(100, paint + dt * 13);
        // Jump.
        if (ctx.I.hit('a') && grounded) { vy = V0; grounded = false; holdT = 0; airTagThisJump = 0; ctx.sfx('jump'); }
        if (!grounded) {
          holdT += dt;
          const grav = ctx.I.down('a') && holdT < HOLD_T && vy > 0 ? G_HOLD : G_FALL;
          vy -= grav * dt; h += vy * dt;
          if (h <= 0) {
            h = 0; vy = 0; grounded = true; ctx.sfx('tom');
            parts.burst(PX, GY, 5, [P.s3, P.s2], 40, 0.3);
            if (airTagThisJump > 0) { const b = 150 * airTagThisJump; score += b; pops.add('AIR TAG +' + b, PX + 10, GY - 50, P.cyan); }
          }
        }
        // Spray.
        if (ctx.I.down('b') && sprayCd <= 0) {
          if (paint >= PUFF) { paint -= PUFF; puff = PUFF_T; sprayCd = PUFF_CD; ctx.sfx('spray', 0.7); }
          else if (ctx.I.hit('b') && rattleT <= 0) { ctx.sfx('tick'); rattleT = 0.2; pops.add('EMPTY', PX, headY() - 10, P.s3, 0.5); }
        }
        if (puff > 0) {
          for (let i = 0; i < 3; i++) parts.burst(PX + 10, headY() - 2, 1, [P.pink, P.cream, P.red], 60, 0.35, -20);
          for (const it of route) if (it.kind !== 'obs' && !it.tagged && inReach(it)) tag(it);
        }
        for (const it of route) {
          if (it.kind === 'obs') {
            if (it.hit) { if (it.fly) it.fly += dt; continue; }
            if (it.x - cam < W + 30) it.x -= it.v * dt;        // walkers start walking once they're in view
            const sx = it.x - cam;
            if (sx + it.w / 2 > PX - 5 && sx - it.w / 2 < PX + 5 && h < it.h - 2) crash(it);
            else if (!it.cleared && sx + it.w / 2 < PX - 5) { it.cleared = true; if (!it.hit) { score += 100; if (it.h > 20) pops.add('NICE AIR', PX, GY - 46, P.lime, 0.6); } }
          } else {
            if (it.tagged) { it.k = Math.min(1, it.k + dt * 5); continue; }
            if (!it.missed && it.x + it.w - cam < PX - 12) { it.missed = true; combo = 0; pops.add('MISSED', PX - 20, yRange(it)[0], P.s2, 0.6); }
          }
        }
        // Confetti.
        for (const c of confetti) { c.y += c.v * dt; c.x -= speed * dt * 0.3; c.p += dt * 6; if (c.y > H) { c.y = 14; c.x = Math.random() * W; } if (c.x < 0) c.x += W; }
        parts.update(dt); pops.update(dt);
        if (t >= DUR) finish(tags >= QUOTA, tags >= QUOTA ? 'THE WALLS ARE OURS' : `ONLY ${tags} OF ${QUOTA} TAGGED`);
      },
      draw(g) {
        // Late-afternoon parade sky and a city in three depths.
        sky(g, 0, 132, [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber]);
        drawStrip(g, skyline(301, 70, '#3a2a4e', P.amber, { tall: 1.2 }), cam * 0.12, 44);
        drawStrip(g, skyline(302, 64, '#24183a', P.cream, { tall: 1 }), cam * 0.3, 62);
        // Crowd behind the hoarding, bobbing, little flags.
        const cr = rng(17), off = cam * 0.8;
        for (let i = 0; i < 60; i++) {
          const wx = i * 9 + cr() * 6, x = ((wx - off) % 540 + 540) % 540 - 10, c = [P.ink, '#1a1226', P.deep][i % 3];
          const bob = Math.max(0, Math.sin(t * 7 + i * 1.7)) * 2;
          ellipse(g, x, 108 - bob, 3.5, 4, c); rect(g, x - 5, 111 - bob, 10, 8, c);
          if (i % 4 === 0) { rect(g, x + 3, 98 - bob, 1, 10, P.s2); rect(g, x + 4, 98 - bob, 5, 3, [P.red, P.cream, P.cyan][i % 3]); }
        }
        // High billboards on their poles (behind the hoarding).
        for (const it of route) {
          if (it.kind !== 'board') continue;
          const sx = Math.round(it.x - cam);
          if (sx > W + 10 || sx + it.w < -10) continue;
          rect(g, sx + 10, BOARD_Y[1], 3, 40, P.ink); rect(g, sx + it.w - 13, BOARD_Y[1], 3, 40, P.ink);
          drawSign(g, sx, BOARD_Y[0], it.w, BOARD_Y[1] - BOARD_Y[0], it, true);
        }
        // Hoarding with the low posters.
        rect(g, 0, 114, W, 38, P.brown1);
        for (let x = -((cam | 0) % 12); x < W; x += 12) { rect(g, x, 114, 1, 38, P.brown0); }
        rect(g, 0, 114, W, 2, P.brown3); rect(g, 0, 150, W, 2, P.brown0);
        for (const it of route) {
          if (it.kind !== 'poster') continue;
          const sx = Math.round(it.x - cam);
          if (sx > W + 10 || sx + it.w < -10) continue;
          drawSign(g, sx, POSTER_Y[0], it.w, POSTER_Y[1] - POSTER_Y[0], it, false);
        }
        // Lamp posts and bunting.
        const lg = 128, lo = ((cam % lg) + lg) % lg;
        for (let x = -lo; x < W + lg; x += lg) {
          rect(g, x, 22, 2, 130, P.ink); ellipse(g, x + 1, 22, 3, 2, P.ink);
          for (let i = 0; i < lg; i += 2) {
            const f = i / lg, y = 26 + Math.sin(f * Math.PI) * 10;
            px(g, x + i, y, P.s2);
            if (i % 12 === 4) poly(g, [[x + i - 2, y], [x + i + 4, y], [x + i + 1, y + 6]], [P.red, P.cream, P.cyan][Math.abs(Math.floor((x + cam + i) / 12)) % 3]);
          }
        }
        // Sidewalk, curb and road.
        rect(g, 0, 152, W, 10, P.s1); rect(g, 0, 152, W, 1, P.s2);
        for (let x = -((cam | 0) % 24); x < W; x += 24) rect(g, x, 152, 1, 10, P.s0);
        rect(g, 0, 162, W, 3, P.s3); rect(g, 0, 165, W, H - 165, '#1e1c26');
        for (let y = 166; y < H; y += 3) for (let x = ((y * 7) % 5) - ((cam | 0) % 5); x < W; x += 5) px(g, x, y, '#24222e');
        for (let x = -((cam * 1 | 0) % 40); x < W; x += 40) rect(g, x, 202, 20, 2, P.amber);
        // Obstacles.
        for (const it of route) {
          if (it.kind !== 'obs') continue;
          const sx = it.x - cam;
          if (sx < -40 || sx > W + 40) continue;
          let s = A[it.type];
          if (Array.isArray(s)) s = s[(t * 4 | 0) % 2];
          if (it.fly) {
            const k = it.fly;
            g.save(); g.translate(Math.round(sx + k * 120), Math.round(GY - s.height / 2 - k * 120 + k * k * 400)); g.rotate(k * 9);
            g.drawImage(s, -s.width / 2 | 0, -s.height / 2 | 0); g.restore();
          } else g.drawImage(s, Math.round(sx - s.width / 2), GY - s.height + 1);
        }
        // Shadow, board, skater, spray can.
        const sh = Math.max(3, 9 - h / 8);
        g.globalAlpha = 0.4; ellipse(g, PX, GY + 1, sh, 1.5, P.ink); g.globalAlpha = 1;
        if (!(inv > 0 && (t * 16 | 0) % 2)) {
          const y = Math.round(GY - h);
          const tilt = grounded ? 0 : (vy > 0 ? -0.18 : 0.12);
          g.save(); g.translate(PX, y - 2); g.rotate(tilt); g.drawImage(A.board, -8, -2); g.restore();
          const fr = !grounded ? JESUS[3] : (pushT % 1.6 < 0.25 ? JESUS[(pushT * 8 | 0) % 2 ? 1 : 2] : JESUS[0]);
          g.drawImage(fr, PX - 8, y - 23);
          if (puff > 0 || ctx.I.down('b')) g.drawImage(A.can, PX + 6, y - 22);
          if (puff > 0) { g.globalAlpha = 0.35; poly(g, [[PX + 10, y - 22], [PX + 32, y - 46], [PX + 34, y - 22]], P.pink); g.globalAlpha = 1; }
        }
        parts.draw(g);
        // Foreground crowd along the near curb, silhouetted, faster than the street.
        const fr2 = rng(23), off2 = cam * 1.35;
        for (let i = 0; i < 40; i++) {
          const x = ((i * 14 + fr2() * 8 - off2) % 560 + 560) % 560 - 20, bob = Math.max(0, Math.sin(t * 8 + i * 2.1)) * 2;
          const c = i % 2 ? P.ink : '#100c16';
          ellipse(g, x, 211 - bob, 5, 5.5, c); poly(g, [[x - 9, 224], [x - 7, 216 - bob], [x + 7, 216 - bob], [x + 9, 224]], c);
          if (i % 5 === 0) { rect(g, x + 6, 196 - bob * 2, 2, 16, c); rect(g, x + 4, 194 - bob * 2, 3, 4, c); }
          if (i % 7 === 3) { rect(g, x - 1, 192 - bob, 1, 16, P.s2); rect(g, x, 192 - bob, 7, 4, [P.red, P.cream, P.cyan][i % 3]); }
        }
        // Confetti on top of the scene.
        for (const c of confetti) { g.fillStyle = c.c; g.fillRect(c.x | 0, c.y | 0, Math.sin(c.p) > 0 ? 2 : 1, 1); }
        pops.draw(g);
        // HUD.
        topBar(g, 'TRACK 03  HOLIDAY', score);
        // A strip under the top bar: hearts, the paint can, combo, tags, route left.
        rect(g, 0, 13, W, 13, P.ink); rect(g, 0, 26, W, 1, P.s0);
        hearts(g, lives, 3, 4, 15);
        g.drawImage(A.can, 38, 14);
        rect(g, 44, 17, 32, 6, P.s0); rect(g, 45, 18, Math.round(30 * paint / 100), 4, paint >= PUFF ? P.red : P.s2); rect(g, 45, 18, Math.round(30 * paint / 100), 1, P.pink);
        if (combo > 1) text(g, 'COMBO x' + combo, 128, 16, P.amber, { align: 'center' });
        text(g, `TAGS ${tags}/${QUOTA}`, 252, 16, tags >= QUOTA ? P.lime : P.cream, { align: 'right' });
        const left = Math.max(0, DUR - t);
        rect(g, 0, 26, Math.round(W * left / DUR), 1, left < 10 ? P.red : P.amber);
        if (t < 2.2 && (t * 4 | 0) % 2) banner(g, 'TAG THE WALLS!', 80, P.amber, P.blood);
        if (left < 6 && left > 0 && (t * 3 | 0) % 2) text(g, 'END OF THE ROUTE!', W / 2, 44, P.amber, { align: 'center', shadow: P.ink });
      },
      // Bot: plans each jump by simulating the ollie. For the next obstacle it finds the window of
      // take-off distances that clear it and jumps in the middle of it; billboards get a held
      // ollie timed so the top of the jump passes the sign. Sprays whenever a target is in reach.
      auto() {
        const out = [];
        if (grounded && botHoldA) { botHoldA = false; return out; }   // release a frame between jumps
        if (!grounded) {
          if (botHoldA && botBig && vy > 0) out.push('a'); else botHoldA = false;
        } else {
          let obs = null, board = null;
          for (const it of route) {
            if (it.kind === 'obs' && !it.hit && it.x - cam > PX - it.w / 2 - 6 && (!obs || it.x < obs.x)) obs = it;
            if (!board && it.kind === 'board' && !it.tagged && !it.missed && it.x + it.w - cam > PX) board = it;
          }
          let jump = false, hold = false;
          if (obs) {
            const d = obs.x - cam - PX, rel = speed + obs.v;
            const nearBoard = board && board.x - obs.x < 90 && board.x - obs.x > -20;
            hold = obs.h > 20 || nearBoard;
            const win = obs.win && obs.winSpeed === Math.round(rel / 4) && obs.winHold === hold ? obs.win : (obs.winSpeed = Math.round(rel / 4), obs.winHold = hold, obs.win = jumpWindow(rel, obs.w, obs.h, hold));
            // Over a barricade into a billboard: leave late, so the top of the jump is over the sign.
            const go = win && (nearBoard ? win[0] + 5 : (win[0] + win[1]) / 2);
            if (win && d <= go && d >= win[0] - 2) jump = true;
            else if (win && d < win[0] - 2 && d > -obs.w) jump = true;     // late: try anyway
          }
          if (!jump && board) {
            const d = board.x + board.w / 2 - cam - PX, lead = peakTime(true) * speed;
            const obsFirst = obs && obs.x < board.x + board.w && obs.x - cam - PX < d + 30;
            if (!obsFirst && d <= lead + 2 && d > lead - 30) { jump = true; hold = true; }
          }
          if (jump) { botHoldA = true; botBig = hold; out.push('a'); }
        }
        for (const it of route) if (it.kind !== 'obs' && !it.tagged && inReach(it) && paint >= PUFF) { out.push('b'); break; }
        return out;
      },
    };

    // A propaganda sign, and the paint over it once tagged (wiped on left to right).
    function drawSign(g, x, y, w, hh, it, big) {
      rect(g, x - 1, y - 1, w + 2, hh + 2, P.ink);
      const bg = big ? (it.text.length % 2 ? P.red : P.cream) : (it.text.length % 3 === 0 ? P.cyan : it.text.length % 3 === 1 ? P.cream : P.amber);
      const fg = bg === P.red ? P.white : bg === P.cyan ? P.navy : P.blood;
      rect(g, x, y, w, hh, bg); rect(g, x, y, w, 1, mix(bg, P.white, 0.4)); rect(g, x, y + hh - 2, w, 2, mix(bg, P.ink, 0.25));
      if (big) { for (let i = 0; i < 3; i++) { rect(g, x + 3 + i * 5, y + 3, 3, 3, P.white); } }
      const ls = wrap(it.text, w - 6);
      ls.slice(0, 2).forEach((l, i) => text(g, l, x + w / 2, y + hh / 2 - ls.length * 4 + 1 + i * 9, fg, { align: 'center' }));
      if (!it.tagged) return;
      g.save(); g.beginPath(); g.rect(x - 2, y - 4, (w + 4) * it.k, hh + 12); g.clip();
      const cx = x + w / 2, cy = y + hh / 2;
      const paintC = it.mark === 'bolt' ? P.amber : it.mark === 'x' ? P.ink : P.red;
      if (it.mark === 'heart') blob(g, [{ x: cx - 5, y: cy - 3, rx: 7, ry: 7, h: 6 }, { x: cx + 5, y: cy - 3, rx: 7, ry: 7, h: 6 }, { x: cx, y: cy + 5, rx: 6, ry: 7, h: 5 }], RAMP.red, { rim: P.pink });
      else if (it.mark === 'bolt') poly(g, [[cx + 2, cy - hh / 2 + 1], [cx - 7, cy + 2], [cx - 1, cy + 1], [cx - 4, cy + hh / 2 - 1], [cx + 8, cy - 3], [cx + 1, cy - 2], [cx + 6, cy - hh / 2 + 1]], P.amber);
      else if (it.mark === 'no') { rect(g, x + 2, cy - 7, w - 4, 15, P.ink); text(g, 'NO!', cx, cy - 6, P.red, { align: 'center', scale: 2 }); }
      else { for (let i = -6; i <= 6; i++) { rect(g, cx + i - 1, cy + i - 1, 3, 3, P.ink); rect(g, cx + i - 1, cy - i - 1, 3, 3, P.ink); } }
      // Drips.
      for (let i = 0; i < 4; i++) { const dx = x + 6 + ((i * 13 + it.x) % (w - 10)); rect(g, dx, y + hh - 2, 1, 3 + (i * 7 + it.x) % 6, paintC === P.ink ? P.s0 : paintC); }
      g.restore();
    }
    return inst;
  },
};
