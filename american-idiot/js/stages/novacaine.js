// Track 7, "Give Me Novacaine": FEEL NOTHING. A dodge game. Your heart floats in a box and every
// feeling in the world comes at it in time with the music: rose thorns, shards of a broken
// mirror, ringing alarm clocks, sparks, and words you don't want to read drifting across. A numb
// grey fog creeps in from the edges as the song goes on, so you see less and less of what's
// coming. Three hits crack the heart for good. Brushing past things without touching them
// (grazing) scores. Patterns spawn on the beat; the choruses come harder.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, mix, dith, outline } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob } from '../art.js';
import { topBar, hearts, Particles, Pops, banner, beatLamp } from '../hud.js';

// The box: everything happens in here.
const BX = 24, BY = 22, BW = 208, BH = 174, CX = BX + BW / 2, CY = BY + BH / 2;
const SPD = 80, HR = 2.5, GRAZE = 10, HP = 3, END = 64;
const WORDS = ['MISS YOU', 'CALL HOME', 'REMEMBER?', 'COME BACK', 'WHY', 'SORRY', 'WAKE UP', 'IT HURTS'];

// ----------------------------------------------------------------- sprites
// The heart: an implicit heart shape, blob-shaded red with a pink rim and an ink outline.
function heartSprite(cracks) {
  const [c, g] = canvas(19, 17);
  const inside = (x, y) => { const X = (x + 0.5 - 9.5) / 7.6, Y = -(y + 0.5 - 8.2) / 6.8; return (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y <= 0; };
  blob(g, [{ x: 7, y: 6, rx: 5, ry: 5, h: 5 }, { x: 12, y: 6, rx: 5, ry: 5, h: 5 }, { x: 9.5, y: 9, rx: 6.5, ry: 6, h: 4 }], ['#2a0610', P.blood, P.red, '#ff6a5e', P.pink], { rim: P.pink, clip: inside });
  px(g, 6, 4, P.white); px(g, 5, 5, P.white);
  if (cracks >= 1) { line(g, 9, 3, 8, 7, P.ink); line(g, 8, 7, 10, 9, P.ink); line(g, 10, 9, 9, 13, P.ink); }
  if (cracks >= 2) { line(g, 13, 5, 12, 8, P.ink); line(g, 12, 8, 14, 10, P.ink); line(g, 5, 7, 7, 10, P.ink); }
  return outline(c);
}
const HEARTS = [0, 1, 2].map(heartSprite);

// An alarm clock: red body, cream face, two bells, little feet.
function clockSprite(ring) {
  const [c, g] = canvas(17, 17);
  for (const s of [-1, 1]) blob(g, [{ x: 8.5 + s * 5, y: 3.5 + (ring ? -1 : 0), rx: 3, ry: 2.5, h: 2 }], RAMP.gold);
  blob(g, [{ x: 8.5, y: 9, rx: 6.5, ry: 6.5, h: 6 }], ['#2a0610', P.blood, P.red, '#ff6a5e', P.pink], { rim: P.pink });
  ellipse(g, 8.5, 9, 4.5, 4.5, P.cream);
  line(g, 8, 9, 8, 6, P.ink); line(g, 8, 9, 10, 10, P.ink);
  rect(g, 4, 15, 2, 1, P.s1); rect(g, 11, 15, 2, 1, P.s1);
  return outline(c);
}
const CLOCKS = [clockSprite(false), clockSprite(true)];

// The numb fog, baked per depth: dithered grey-lilac thickening toward the box edges.
const fogCache = new Map();
function fogLayer(d) {
  d = Math.max(0, Math.round(d / 2) * 2);
  if (fogCache.has(d)) return fogCache.get(d);
  const [c, g] = canvas(BW, BH);
  if (d > 0) {
    const img = g.createImageData(BW, BH), a = img.data;
    const C1 = [0x8c, 0x88, 0xa8], C2 = [0xc8, 0xc4, 0xd8];
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const e = Math.min(x, BW - 1 - x, y, BH - 1 - y);
      if (e >= d) continue;
      const dens = 0.88 * (1 - e / d) ** 0.8;
      if (!dith(x, y, dens)) continue;
      const k = (y * BW + x) * 4, col = dith(x + 1, y + 2, dens - 0.35) ? C2 : C1;
      a[k] = col[0]; a[k + 1] = col[1]; a[k + 2] = col[2]; a[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  fogCache.set(d, c);
  return c;
}

export default {
  id: 'novacaine', track: 7, song: 'novacaine', name: 'Give Me Novacaine', title: 'FEEL NOTHING',
  blurb: 'Keep your heart out of the way of everything: thorns, broken glass, alarm clocks, words you do not want to read. A numb fog closes in as the song goes on. Brush past things to score.',
  how: ['◀▲▼▶ MOVE HEART', '3 HITS: IT BREAKS', 'GRAZE FOR POINTS', 'LAST THE SONG'],
  par: [2600, 4000, 5400, 6600],
  restartSong: true,
  make(ctx) {
    const R = ctx.rng, parts = Particles(), pops = Pops();
    const beatDur = ctx.song.beatDur;
    let hx = CX, hy = CY + 20, hp = HP, inv = 0, t = 0, score = 0, grazes = 0, hits = 0, done = false, lastBeat = 0;
    let bannerT = 0, bannerS = '', crackT = 0;
    const bul = [];
    const chorus = b => (b >= 16 && b < 32) || (b >= 48 && b < 64);

    // ------------------------------------------------------------- patterns
    // Edge points sit just outside the box so things slide in.
    const edgePoint = side => side === 0 ? [BX + 12 + R() * (BW - 24), BY - 6] : side === 1 ? [BX + BW + 6, BY + 12 + R() * (BH - 24)]
      : side === 2 ? [BX + 12 + R() * (BW - 24), BY + BH + 6] : [BX - 6, BY + 12 + R() * (BH - 24)];
    const add = o => bul.push(Object.assign({ t: 0, life: 9, rot: R() * 6.28, vr: 0, grazed: false, r: 2.5 }, o));
    const P_ = {
      // A row of thorns falling (or sliding) with one gap to slip through.
      thorns(dir = 0, sp = 52, gapW = 46) {
        const horiz = dir === 1 || dir === 3, len = horiz ? BH : BW, gap = 16 + R() * (len - 32 - gapW);
        for (let s = 6; s < len - 4; s += 13) {
          if (s > gap && s < gap + gapW) continue;
          const [x, y] = dir === 0 ? [BX + s, BY - 6] : dir === 2 ? [BX + s, BY + BH + 6] : dir === 1 ? [BX + BW + 6, BY + s] : [BX - 6, BY + s];
          const [vx, vy] = [[0, sp], [-sp, 0], [0, -sp], [sp, 0]][dir];
          add({ kind: 'thorn', x, y, vx, vy, r: 2.5 });
        }
      },
      // A fan of mirror shards flung in from one edge toward the middle.
      shards(n = 7, sp = 58, spread = 1.0) {
        const side = R() * 4 | 0, [x, y] = edgePoint(side), a0 = Math.atan2(CY - y, CX - x);
        for (let i = 0; i < n; i++) { const a = a0 + (i / (n - 1) - 0.5) * spread; add({ kind: 'shard', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vr: (R() - 0.5) * 8, r: 3 }); }
      },
      // Sparks aimed at the heart, a short burst.
      sparks(n = 3, sp = 92) {
        const side = R() * 4 | 0, [x, y] = edgePoint(side);
        for (let i = 0; i < n; i++) {
          const a = Math.atan2(hy - y, hx - x) + (i - (n - 1) / 2) * 0.14;
          add({ kind: 'spark', x: x - Math.cos(a) * i * 9, y: y - Math.sin(a) * i * 9, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2 });
        }
      },
      // An alarm clock bouncing around the box, ringing on the beat; it leaves after a while.
      clock() {
        const side = R() * 4 | 0, [x, y] = edgePoint(side), a = Math.atan2(CY - y, CX - x) + (R() - 0.5) * 0.8;
        add({ kind: 'clock', x, y, vx: Math.cos(a) * 46, vy: Math.sin(a) * 46, r: 6, bounce: 6 * beatDur, life: 14 });
      },
      // A word drifting slowly across.
      word() {
        const s = WORDS[R() * WORDS.length | 0], w = measure(s), left = R() < 0.5, y = BY + 14 + R() * (BH - 34);
        add({ kind: 'word', txt: s, w, h: 7, x: left ? BX - w - 4 : BX + BW + 4, y, vx: left ? 30 : -30, vy: 0, life: 14 });
      },
      // A spray of sparks wheeling out of a corner for a beat and a half.
      spiral() {
        const corner = R() * 4 | 0, x = corner % 2 ? BX + BW - 2 : BX + 2, y = corner < 2 ? BY + 2 : BY + BH - 2;
        const a0 = Math.atan2(CY - y, CX - x), dirn = R() < 0.5 ? -1 : 1;
        for (let i = 0; i < 10; i++) {
          const a = a0 + dirn * (i / 9 - 0.5) * 1.5;
          add({ kind: 'spark', x, y, vx: Math.cos(a) * 62, vy: Math.sin(a) * 62, r: 2, delay: i * beatDur * 0.15 });
        }
      },
    };

    // The chart: a pattern on most beats, more on the choruses, the last chorus hardest.
    const events = [];
    const ev = (beat, fn) => events.push({ beat, fn });
    for (let k = 2; k < END - 1; k++) {
      const ch = chorus(k), late = k >= 32, last = k >= 48;
      if (k % 8 === 4) { ev(k, () => P_.word()); continue; }
      if (ch && k % 8 === 0) { ev(k, () => P_.clock()); if (last) ev(k + 0.5, () => P_.sparks(3)); continue; }
      const roll = R();
      if (!ch) {
        if (k % 2 && !late) continue;                                    // first verse breathes
        if (roll < 0.4) ev(k, () => P_.thorns(late ? (R() * 4 | 0) : 0, 50, late ? 42 : 50));
        else if (roll < 0.75) ev(k, () => P_.shards(late ? 8 : 6, 56));
        else ev(k, () => P_.sparks(late ? 3 : 2, 86));
      } else {
        if (roll < 0.3) ev(k, () => P_.thorns(R() * 4 | 0, 56, last ? 40 : 46));
        else if (roll < 0.6) ev(k, () => P_.shards(last ? 9 : 8, 62, 1.2));
        else if (roll < 0.8 && last) ev(k, () => P_.spiral());
        else ev(k, () => P_.sparks(3, 96));
        if (k % 2 === 1) ev(k + 0.5, () => P_.sparks(last ? 2 : 1, 100));
      }
    }
    events.sort((a, b) => a.beat - b.beat);
    let ei = 0;

    function hit() {
      hp--; hits++; inv = 1.4; crackT = 0.5;
      ctx.sfx('glass'); ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.35);
      parts.burst(hx, hy, 14, [P.red, P.pink, P.white], 70, 0.6);
      if (hp <= 0) {
        done = true; parts.burst(hx, hy, 30, [P.red, P.blood, P.pink, P.white], 110, 0.9);
        inst.result = { win: false, score, lines: ['THE HEART BROKE', `BEATS LASTED  ${Math.floor(lastBeat)}/${END}`, `GRAZES  ${grazes}`] };
      }
    }

    const inst = {
      result: null,
      bullets: bul,
      update(dt) {
        t += dt;
        const b = ctx.beat();
        parts.update(dt); pops.update(dt);
        if (bannerT > 0) bannerT -= dt;
        if (crackT > 0) crackT -= dt;
        if (done) return;
        // Survival ticks on every beat.
        if (Math.floor(b) > Math.floor(lastBeat) && b > 0) score += 25;
        lastBeat = b;
        if (b >= 15.5 && b < 16 && bannerS !== 'one') { bannerS = 'one'; bannerT = 1.4; }
        if (b >= 47.5 && b < 48 && bannerS !== 'two') { bannerS = 'two'; bannerT = 1.4; }
        // Spawn on the beat.
        while (ei < events.length && events[ei].beat <= b) { events[ei].fn(); ei++; }
        // Move the heart.
        const [ax, ay] = ctx.I.axis(), k = ax && ay ? 0.7071 : 1;
        hx = Math.max(BX + 6, Math.min(BX + BW - 6, hx + ax * SPD * k * dt));
        hy = Math.max(BY + 6, Math.min(BY + BH - 6, hy + ay * SPD * k * dt));
        if (inv > 0) inv -= dt;
        // Move everything else; collide and graze.
        for (const o of bul) {
          if (o.delay > 0) { o.delay -= dt; continue; }
          o.t += dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
          if (o.kind === 'clock') {
            if (o.t < o.bounce) {
              if ((o.x < BX + 7 && o.vx < 0) || (o.x > BX + BW - 7 && o.vx > 0)) { if (o.t > 0.6) o.vx = -o.vx; }
              if ((o.y < BY + 7 && o.vy < 0) || (o.y > BY + BH - 7 && o.vy > 0)) { if (o.t > 0.6) o.vy = -o.vy; }
            }
            o.ringing = (b % 1) < 0.25;
          }
          let d;
          if (o.kind === 'word') {
            const nx = Math.max(o.x, Math.min(hx, o.x + o.w)), ny = Math.max(o.y, Math.min(hy, o.y + o.h));
            d = Math.hypot(hx - nx, hy - ny); o.r = 0;
          } else d = Math.hypot(hx - o.x, hy - o.y) - o.r;
          if (d < HR && inv <= 0) { o.dead = true; hit(); if (done) return; continue; }
          if (d < HR + GRAZE && !o.grazed && inv <= 0) {
            o.grazed = true; grazes++; score += 40;
            parts.burst(hx, hy, 3, [P.ice, P.white], 30, 0.25);
            if (grazes % 5 === 0) pops.add('GRAZE x' + grazes, hx, hy - 12, P.ice, 0.6);
            ctx.A.noteNow('glock', 84 + (grazes % 5) * 2, 0.08, 0.35);
          }
        }
        for (let i = bul.length - 1; i >= 0; i--) {
          const o = bul[i];
          const out = o.x < BX - 60 - (o.w || 0) || o.x > BX + BW + 60 || o.y < BY - 60 || o.y > BY + BH + 60;
          if (o.dead || o.t > o.life || (out && o.t > 1)) bul.splice(i, 1);
        }
        if (b >= END) {
          done = true;
          score += hp * 800;
          ctx.flash(0.5);
          inst.result = { win: true, score, lines: ['YOU FELT NOTHING. ALMOST.', `HEART LEFT   ${hp}/${HP}`, `GRAZES       ${grazes}`, `HITS TAKEN   ${hits}`] };
        }
      },
      draw(g) {
        const b = ctx.beat(), fogD = Math.min(1, Math.max(0, lastBeat) / END) * 60 + (lastBeat > 4 ? Math.sin(t * 1.3) * 3 + 2 : 0);
        // Outside the box: a dark dreamy room, slow drifting motes.
        for (let y = 13; y < H; y += 2) rect(g, 0, y, W, 2, mix(P.deep, P.ink, Math.abs(Math.sin(y * 0.02 + t * 0.2)) * 0.6));
        for (let i = 0; i < 26; i++) { const x = (i * 53 + t * (4 + i % 5)) % W, y = 16 + (i * 37 + Math.sin(t * 0.5 + i) * 8) % 200; px(g, x, y, i % 3 ? P.indigo : P.violet); }
        // The box: a dark void with a slow pulse from the heart on each beat.
        rect(g, BX - 3, BY - 3, BW + 6, BH + 6, P.s1); rect(g, BX - 2, BY - 2, BW + 4, BH + 4, P.ink);
        rect(g, BX - 3, BY - 3, BW + 6, 1, P.s3); rect(g, BX - 3, BY - 3, 1, BH + 6, P.s3);
        g.save(); g.beginPath(); g.rect(BX, BY, BW, BH); g.clip();
        rect(g, BX, BY, BW, BH, '#0e0c16');
        for (let y = BY; y < BY + BH; y += 8) for (let x = BX + ((y / 8) % 2) * 4; x < BX + BW; x += 8) px(g, x, y, '#17142a');
        const f = b - Math.floor(b);
        if (b > 0 && f < 0.5) { g.globalAlpha = (0.5 - f) * 0.5; ring(g, hx, hy, 8 + f * 70, chorus(b) ? P.magenta : P.violet, 1); g.globalAlpha = 1; }
        // Everything coming at the heart.
        for (const o of bul) {
          if (o.delay > 0) continue;
          if (o.kind === 'thorn') {
            const a = Math.atan2(o.vy, o.vx), ca = Math.cos(a), sa = Math.sin(a);
            const tip = [o.x + ca * 5, o.y + sa * 5], l = [o.x - ca * 3 - sa * 3, o.y - sa * 3 + ca * 3], r = [o.x - ca * 3 + sa * 3, o.y - sa * 3 - ca * 3];
            poly(g, [tip, l, r], P.blood); line(g, tip[0], tip[1], (l[0] + r[0]) / 2, (l[1] + r[1]) / 2, '#ff6a5e'); px(g, tip[0], tip[1], P.pink);
            line(g, o.x - ca * 3, o.y - sa * 3, o.x - ca * 8, o.y - sa * 8, P.forest);
          } else if (o.kind === 'shard') {
            const ca = Math.cos(o.rot), sa = Math.sin(o.rot);
            const pts = [[o.x + ca * 5, o.y + sa * 5], [o.x - sa * 2, o.y + ca * 2], [o.x - ca * 4, o.y - sa * 4], [o.x + sa * 1.5, o.y - ca * 1.5]];
            poly(g, pts, P.ice); line(g, pts[0][0], pts[0][1], pts[2][0], pts[2][1], P.white); px(g, pts[1][0], pts[1][1], P.cyan); px(g, pts[3][0], pts[3][1], P.teal);
          } else if (o.kind === 'spark') {
            const on = (t * 20 + o.x) % 2 < 1;
            rect(g, o.x - 1, o.y - 1, 3, 3, on ? P.amber : P.orange); px(g, o.x, o.y, P.white);
            px(g, o.x - 2, o.y, P.orange); px(g, o.x + 2, o.y, P.orange); px(g, o.x, o.y - 2, P.orange); px(g, o.x, o.y + 2, P.orange);
          } else if (o.kind === 'clock') {
            const sh = o.ringing ? Math.round(Math.sin(t * 60)) : 0;
            g.drawImage(CLOCKS[o.ringing ? 1 : 0], Math.round(o.x - 8 + sh), Math.round(o.y - 9));
            if (o.ringing) { px(g, o.x - 10, o.y - 9, P.amber); px(g, o.x + 10, o.y - 9, P.amber); px(g, o.x - 11, o.y - 6, P.amber); px(g, o.x + 11, o.y - 6, P.amber); }
          } else if (o.kind === 'word') {
            text(g, o.txt, o.x, o.y, P.pink, { outline: P.blood });
          }
        }
        // The fog closes in over all of it.
        if (fogD >= 2) g.drawImage(fogLayer(fogD), BX, BY);
        // The heart, above the fog.
        const blink = inv > 0 && (t * 16 | 0) % 2;
        if (!(done && hp <= 0) && !blink) g.drawImage(HEARTS[Math.min(2, HP - Math.max(1, hp))], Math.round(hx - 9.5), Math.round(hy - 8.5));
        if (crackT > 0 && (t * 20 | 0) % 2) { g.globalAlpha = 0.5; ring(g, hx, hy, 12 + (0.5 - crackT) * 30, P.white); g.globalAlpha = 1; }
        parts.draw(g); pops.draw(g);
        g.restore();
        // Bottom HUD.
        rect(g, 0, 200, W, 24, P.ink); rect(g, 0, 200, W, 1, P.s0);
        hearts(g, hp, HP, 8, 206);
        const prog = Math.max(0, Math.min(1, lastBeat / END));
        text(g, 'NUMB', 48, 207, P.s3);
        rect(g, 74, 207, 120, 7, P.s0); rect(g, 74, 207, Math.round(120 * prog), 7, '#8c88a8'); rect(g, 74, 207, Math.round(120 * prog), 1, '#c8c4d8');
        text(g, 'GRAZE ' + grazes, 250, 207, P.ice, { align: 'right' });
        beatLamp(g, 200, 210, b, P.magenta);
        if (bannerT > 0 && (t * 6 | 0) % 2) banner(g, bannerS === 'two' ? 'NUMB IT ALL!' : 'HERE IT COMES', 96, P.pink, P.blood);
        topBar(g, 'TRACK 07  GIVE ME NOVACAINE', score);
      },
      // Bot: look ahead half a second for each of nine moves, take the safest, drift toward the middle.
      auto() {
        if (done) return [];
        const opts = [];
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) opts.push([dx, dy]);
        let best = null, bestC = 1e9;
        for (const [dx, dy] of opts) {
          const k = dx && dy ? 0.7071 : 1;
          let cost = 0;
          for (let s = 1; s <= 12; s++) {
            const tt = s * 0.045;
            const px_ = Math.max(BX + 6, Math.min(BX + BW - 6, hx + dx * SPD * k * Math.min(tt, 0.25))), py_ = Math.max(BY + 6, Math.min(BY + BH - 6, hy + dy * SPD * k * Math.min(tt, 0.25)));
            const w = 1 / (1 + tt * 4);
            for (const o of bul) {
              if (o.delay > tt) continue;
              const ot = tt - Math.max(0, o.delay || 0);
              let ox = o.x + o.vx * ot, oy = o.y + o.vy * ot, d;
              if (o.kind === 'word') { const nx = Math.max(ox - 2, Math.min(px_, ox + o.w + 2)), ny = Math.max(oy - 2, Math.min(py_, oy + o.h + 2)); d = Math.hypot(px_ - nx, py_ - ny); }
              else d = Math.hypot(px_ - ox, py_ - oy) - o.r;
              if (d < HR + 1.5) cost += 4000 * w;
              if (d < HR + 7) cost += (HR + 7 - d) ** 2 * w * 10;
            }
            if (s === 12) {
              const e = Math.min(px_ - BX, BX + BW - px_, py_ - BY, BY + BH - py_);
              if (e < 30) cost += (30 - e) * 3;
              cost += Math.hypot(px_ - CX, py_ - CY) * 0.08;
            }
          }
          if (cost < bestC - 0.01) { bestC = cost; best = [dx, dy]; }
        }
        const out = [];
        if (best[0] < 0) out.push('left'); if (best[0] > 0) out.push('right');
        if (best[1] < 0) out.push('up'); if (best[1] > 0) out.push('down');
        return out;
      },
    };
    return inst;
  },
};
