// Track 11, "Tearz": KEEP THE LIGHT. A quiet chamber. Carry a candle from the temple to the
// vigil wall by the bodega through the rain. Wind gusts come from either side, water drips off
// the awnings and passing cars throw up spray, each one landing on a beat of the song and
// signalled a beat and a half ahead. Hold the matching direction to shield the flame: ◀ ▶ cup
// your hands on that side, ▲ covers it from above, ▼ crouches over it. If the flame goes out
// the chamber is lost; it grows back slowly while nothing is threatening it.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, sky, stars, mix, rng, bake } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS, POSES } from '../art.js';
import { Pops, Particles, banner } from '../hud.js';
import { tower } from '../cine.js';

// Walking poses with the hands cupped round the candle in front of the chest.
const CUP = { sF: [22, 18], eF: [26, 25], hF: [28, 22], sB: [17, 18], eB: [22, 26], hB: [27, 23] };
POSES.carry1 = { ...POSES.walk1, ...CUP };
POSES.carry2 = { ...POSES.walk2, ...CUP, sF: [22, 17], eF: [26, 24], hF: [28, 21], sB: [17, 17], eB: [22, 25], hB: [27, 22] };
POSES.carryLow = { ...POSES.blockLow, sF: [23, 26], eF: [27, 33], hF: [29, 30], sB: [18, 26], eB: [23, 34], hB: [28, 31] };

const ROUNDS = [
  { n: 10, kinds: 'LR', gap: [3, 4], long: 0, dmg: 0.5, drain: 0, name: 'temple' },
  { n: 14, kinds: 'LRUD', gap: [2, 3], long: 0.25, dmg: 0.55, drain: 0, name: 'block' },
  { n: 20, kinds: 'LRUDLR', gap: [1, 2, 2], long: 0.3, dmg: 0.6, drain: 0.015, name: 'wall' },
];
const KEY = { L: 'left', R: 'right', U: 'up', D: 'down' };
const WARN = 1.5;                       // beats of warning before each threat lands
const FX = 104, FLOOR = 178;            // where the disciple walks (screen x) and the pavement
const ME = { ...FIGHTERS.disciple, sleeves: 'long', top: RAMP.black };

function scenery(round) {
  return bake('tearz:bg' + round, 512, H, g => {
    const r = rng(40 + round);
    sky(g, 0, 150, round === 0 ? [P.ink, P.deep, P.navy, P.indigo, P.violet] : [P.ink, P.deep, P.navy, P.deep]);
    for (let i = 0; i < 2; i++) {
      // Far towers, then a row of shopfronts with awnings.
      for (let x = i * 256; x < i * 256 + 256; x += 40 + (r() * 30 | 0)) { const h = 70 + (r() * 50 | 0); g.drawImage(tower(34, h, 100 + x + round * 7, { brick: round === 0 ? '#3a2018' : '#2e1a14', lit: P.amber }), x, 150 - h); }
    }
    rect(g, 0, 128, 512, 50, '#24140e');
    for (let x = 0; x < 512; x += 64) {
      rect(g, x + 4, 132, 56, 46, '#140c08');
      rect(g, x + 8, 138, 30, 26, r() < 0.5 ? '#2a3a2a' : '#3a2a1a');
      rect(g, x + 42, 140, 14, 38, '#0e0806');
      const ac = [P.red, P.teal, P.blood, P.forest][(x / 64) % 4];
      rect(g, x + 2, 124, 60, 6, ac);
      for (let k = 0; k < 60; k += 6) poly(g, [[x + 2 + k, 130], [x + 8 + k, 130], [x + 5 + k, 134]], k % 12 ? ac : P.cream);
    }
    if (round === 0) { for (let i = 0; i < 6; i++) { rect(g, 0, 160 + i * 3, 512, 3, i % 2 ? P.s1 : P.s2); } }
    rect(g, 0, 178, 512, 46, '#141210'); rect(g, 0, 178, 512, 2, P.s1);
    for (let x = 0; x < 512; x += 32) rect(g, x, 180, 1, 10, P.s0);
    rect(g, 0, 190, 512, 34, '#0e0d0c');
    for (let x = 0; x < 512; x += 40) rect(g, x + 10, 206, 18, 2, P.s2);
  });
}

export default {
  id: 'tearz', track: 11, song: 'tearz', name: 'Tearz', title: 'KEEP THE LIGHT', master: 'THE ELDER',
  chambers: ['Temple Steps', 'The Long Block', 'The Wall'],
  blurb: 'Carry a candle through the rain to the wall by the bodega, for everybody who is not here. Wind, drips and spray come on the beat. Shield the flame. Do not let it go out.',
  how: ['◀ ▶ CUP THAT SIDE', '▲ COVER FROM ABOVE', '▼ CROUCH FOR SPRAY', 'KEEP THE FLAME LIT'],
  par: [2500, 4500, 5800, 6700],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = ROUNDS[ctx.round], pops = Pops(), parts = Particles();
    const events = [];
    let b = ctx.nextBar(4) + 2, last = '';
    for (let i = 0; i < cfg.n; i++) {
      let k = cfg.kinds[(R() * cfg.kinds.length) | 0];
      if (k === last && R() < 0.5) k = cfg.kinds[(R() * cfg.kinds.length) | 0];
      last = k;
      const dur = R() < cfg.long ? 2 : 1;
      events.push({ beat: b, kind: k, dur, got: false, lost: 0, done: false });
      b += dur + cfg.gap[(R() * cfg.gap.length) | 0];
    }
    const start = events[0].beat - 4, end = b + 1;
    let flame = 1, score = 0, shielded = 0, missed = 0, t = 0, shield = null, lastHeld = null, arrived = false;
    const drops = [];   // falling rain drops near the flame, for the U threat
    const ev = beat => events.find(e => beat >= e.beat && beat < e.beat + e.dur);
    const nextEv = beat => events.find(e => beat < e.beat && beat >= e.beat - WARN);

    const inst = {
      result: null,
      events,   // for tests
      get flame() { return flame; },
      update(dt) {
        t += dt;
        const beat = ctx.beat(), I = ctx.I;
        // Shield: the direction you are holding (the latest press wins if you hold two).
        for (const k of ['L', 'R', 'U', 'D']) if (I.hit(KEY[k])) lastHeld = k;
        const held = ['L', 'R', 'U', 'D'].filter(k => I.down(KEY[k]));
        shield = held.includes(lastHeld) ? lastHeld : held[0] || null;
        if (!inst.result) {
          const e = ev(beat);
          if (e) {
            if (shield === e.kind) { if (!e.got) { e.got = true; shielded++; score += 100; pops.add('SHIELDED', FX + 14, 120, P.amber); ctx.sfx('good'); } }
            else { flame -= cfg.dmg * dt; e.lost += dt; if (e.lost > 0.08 && !e.hurt) { e.hurt = true; ctx.sfx('miss'); ctx.shake(1); } }
            if (e.kind === 'U' && R() < dt * 30) drops.push({ x: FX + 8 + (R() - 0.5) * 6, y: 112, vy: 140 });
            if (e.kind === 'D' && !e.splashed) { e.splashed = true; ctx.sfx('splash'); parts.burst(FX + 20, FLOOR - 4, 24, [P.ice, P.s4, P.cyan], 120, 0.6, 260); }
            if (e.kind === 'L' || e.kind === 'R') { if (!e.whoosh) { e.whoosh = true; ctx.sfx('whoosh'); } }
          } else flame = Math.min(1, flame + 0.06 * dt);
          flame -= cfg.drain * dt;
          for (const e2 of events) if (!e2.done && beat >= e2.beat + e2.dur) { e2.done = true; if (!e2.got) { missed++; pops.add('EXPOSED', FX + 14, 120, P.red); } }
          if (flame <= 0) {
            flame = 0; ctx.sfx('lose');
            inst.result = { win: false, score, lines: ['THE LIGHT WENT OUT', `SHIELDED ${shielded} / ${events.length}`, 'LIGHT IT AGAIN', 'AND TRY ONCE MORE'] };
          } else if (beat >= end) {
            arrived = true;
            const keep = Math.round(flame * 1000 + shielded * 0);
            score += keep;
            inst.result = { win: true, score, lines: [ctx.round === 2 ? 'THE CANDLE IS ON THE WALL' : 'THE LIGHT MADE IT', `SHIELDED ${shielded} / ${events.length}`, `LIGHT KEPT ${Math.round(flame * 100)}%  +${keep}`] };
          }
        }
        for (const d of drops) { d.y += d.vy * dt; d.vy += 300 * dt; }
        for (let i = drops.length - 1; i >= 0; i--) if (drops[i].y > 128) { if (shield !== 'U') parts.burst(drops[i].x, 128, 2, [P.ice], 30, 0.2); drops.splice(i, 1); }
        pops.update(dt); parts.update(dt);
      },
      endUpdate(dt) { parts.update(dt); pops.update(dt); },
      draw(g) {
        const beat = ctx.beat();
        const prog = Math.max(0, Math.min(1, (beat - start) / (end - start)));
        const scroll = Math.max(0, beat - start) * 22;
        const bg = scenery(ctx.round);
        const off = ((scroll % 512) + 512) % 512;
        g.drawImage(bg, -Math.round(off), 0); g.drawImage(bg, 512 - Math.round(off), 0);
        // The vigil wall comes into view at the end of the walk.
        const wallX = FX + 60 + (end - beat) * 22;
        if (wallX < W + 10) {
          rect(g, wallX, 116, 120, 62, '#3a2018');
          for (let y = 116; y < 178; y += 3) for (let x = wallX + ((y / 3) % 2) * 3; x < wallX + 120; x += 6) px(g, x, y, P.brown0);
          rect(g, wallX + 6, 124, 100, 18, P.navy); text(g, 'REST EASY', wallX + 56, 130, P.amber, { align: 'center' });
          const n = 6 + ctx.round * 6 + (arrived ? 1 : 0);
          for (let i = 0; i < n; i++) { const cx = wallX + 8 + (i % 12) * 9, cy = 176 - Math.floor(i / 12) * 6, fl = Math.sin(t * 15 + i * 2.1) > 0 ? 1 : 0; rect(g, cx, cy - 6, 4, 6, i % 3 ? P.cream : P.red); ellipse(g, cx + 2, cy - 8 - fl, 1.3, 2.2, P.amber); g.globalAlpha = 0.12; ellipse(g, cx + 2, cy - 6, 8, 6, P.amber); g.globalAlpha = 1; }
        }
        // Rain, slanted by the wind.
        const e = ev(beat), wind = e && e.kind === 'L' ? 1 : e && e.kind === 'R' ? -1 : 0;
        const r = rng(9);
        for (let i = 0; i < 70; i++) {
          const x = (r() * (W + 60) - t * 20 + wind * t * 90) % (W + 60), y = (r() * H + t * (170 + r() * 60)) % H;
          const xx = ((x % (W + 60)) + W + 60) % (W + 60) - 30;
          line(g, xx, y, xx - 1 + wind * 4, y + 5, i % 4 ? P.s1 : P.s2);
        }
        // Leaves and paper blown across in a gust.
        if (wind) for (let i = 0; i < 8; i++) { const k = ((t * 1.6 + i / 8) % 1); const x = wind > 0 ? k * W : W - k * W; px(g, x, 90 + i * 11 + Math.sin(t * 9 + i) * 4, i % 2 ? P.tan : P.cream); }
        // A car's spray: headlights from behind and a wave of water.
        if (e && e.kind === 'D') { const k = (beat - e.beat) / e.dur; const cx = -60 + k * (W + 120); rect(g, cx - 30, 186, 60, 16, P.s1); rect(g, cx - 22, 178, 34, 9, P.s0); rect(g, cx + 26, 190, 4, 3, P.cream); g.globalAlpha = 0.25; poly(g, [[cx + 30, 190], [cx + 90, 182], [cx + 90, 200]], P.cream); g.globalAlpha = 1; }
        // The disciple.
        const crouch = shield === 'D';
        const pose = crouch ? 'carryLow' : (Math.floor(beat) % 2 ? 'carry1' : 'carry2');
        const spr = fighter(ME, pose, 1), { feet } = fighterSize(1);
        g.globalAlpha = 0.4; ellipse(g, FX, FLOOR + 1, 12, 2.5, P.ink); g.globalAlpha = 1;
        const sx = FX - Math.round(spr.width / 2), sy = FLOOR - feet;
        g.drawImage(spr, sx, sy);
        // The candle in the cupped hands, its flame sized by how much light is left.
        const hand = (crouch ? POSES.carryLow : POSES[pose]).hF;
        const cx = sx + hand[0] + 1, cy = sy + hand[1] + 1;
        rect(g, cx - 1, cy - 7, 3, 7, P.cream); rect(g, cx - 1, cy - 7, 1, 7, P.white);
        if (flame > 0) {
          const fl = Math.sin(t * 19) * 0.5 + Math.sin(t * 31) * 0.5, s = 0.4 + flame * 0.8;
          g.globalAlpha = 0.06 + flame * 0.08; ellipse(g, cx, cy - 10, 26 * s, 22 * s, P.amber); g.globalAlpha = 1;
          ellipse(g, cx + wind * 1.5 + fl * 0.5, cy - 10 - s * 2, 1.8 * s + 0.5, 3.6 * s + 0.5, P.orange);
          ellipse(g, cx + wind * 1.2, cy - 9 - s * 1.5, 1 * s + 0.3, 2.2 * s + 0.3, P.amber);
          px(g, cx, cy - 9, P.white);
        } else { for (let i = 0; i < 6; i++) { g.globalAlpha = 0.5 - i * 0.07; px(g, cx + Math.sin(t * 3 + i) * 2, cy - 9 - i * 3, P.s3); } g.globalAlpha = 1; }
        // Shielding hands.
        const skin = RAMP.skinM;
        if (shield === 'L') { ellipse(g, cx - 6, cy - 11, 2.5, 5, skin[2]); ellipse(g, cx - 6, cy - 12, 1.5, 4, skin[3]); }
        if (shield === 'R') { ellipse(g, cx + 6, cy - 11, 2.5, 5, skin[2]); ellipse(g, cx + 6, cy - 12, 1.5, 4, skin[3]); }
        if (shield === 'U') { ellipse(g, cx, cy - 20, 6, 2.5, skin[2]); ellipse(g, cx - 1, cy - 21, 4, 1.5, skin[3]); }
        for (const d of drops) line(g, d.x, d.y, d.x, d.y + 3, P.ice);
        // Awning drip line overhead during a U threat, lit from below.
        if ((e && e.kind === 'U') || (nextEv(beat) && nextEv(beat).kind === 'U')) { rect(g, FX - 10, 108, 60, 4, P.red); for (let k = 0; k < 60; k += 6) poly(g, [[FX - 10 + k, 112], [FX - 4 + k, 112], [FX - 7 + k, 116]], k % 12 ? P.red : P.cream); }
        parts.draw(g); pops.draw(g);
        // Warnings: an arrow on the side the threat will come from, filling as it nears.
        const w = nextEv(beat);
        if (w && !inst.result) {
          const k = 1 - (w.beat - beat) / WARN, blink = (t * 8 | 0) % 2;
          const lbl = { L: '◀ WIND', R: 'WIND ▶', U: '▲ DRIPS', D: '▼ SPRAY' }[w.kind];
          const pos = { L: [30, 110], R: [196, 110], U: [FX + 8, 64], D: [FX + 8, 204] }[w.kind];
          rect(g, pos[0] - 26, pos[1] - 3, 52, 13, P.ink); rect(g, pos[0] - 26, pos[1] + 9, 52 * k, 1, P.amber);
          text(g, lbl, pos[0], pos[1], blink || k > 0.7 ? P.amber : P.cream, { align: 'center' });
        }
        // HUD: the light meter and how far to the wall.
        ctx.bar(g, score + (inst.result ? 0 : Math.round(flame * 0)), '');
        text(g, 'LIGHT', 6, 17, P.amber);
        rect(g, 36, 17, 82, 7, P.ink); rect(g, 37, 18, 80 * flame, 5, flame > 0.35 ? P.amber : P.red); rect(g, 37, 18, 80 * flame, 1, P.cream);
        text(g, 'THE WALL', 136, 17, P.s3);
        rect(g, 186, 19, 64, 3, P.s1); rect(g, 186, 19, 64 * prog, 3, P.cream); px(g, 186 + 64 * prog, 18, P.white);
        if (beat < events[0].beat - WARN && !inst.result && (t * 3 | 0) % 2) banner(g, 'CARRY IT SAFE', 52, P.amber, P.blood);
        void mix; void stars;
      },
      // Bot: hold the right shield from a little before each threat until it passes.
      auto() {
        const beat = ctx.beat();
        const e = events.find(x => beat >= x.beat - 0.35 && beat < x.beat + x.dur);
        return e ? [KEY[e.kind]] : [];
      },
    };
    return inst;
  },
};
