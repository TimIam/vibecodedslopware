// Track 1, "Bring da Ruckus": BRING THE RUCKUS. A rival school rushes the courtyard from both
// sides. Every attacker is timed to reach striking range on a beat of the song; hit ◀ or ▶ to
// drop whoever is in reach on that side, ▲ for the ones who come in flying. Swinging at nobody
// leaves you open for a moment. Strike right on the beat for double points.
//   Chamber 1: grunts only.  Chamber 2: shield bearers take two hits.  Chamber 3: flying kicks.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, ring, sky, stars, mix, rng, bake, flat } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, beatLamp, banner } from '../hud.js';
import { pagoda } from '../cine.js';

const CX = 128, FLOOR = 186, REACH = 34, SPEED = 22;     // px; SPEED is px per beat
const NEAR = 14, FAR = REACH + 10;                        // the strike window, as distance from you
const ROUNDS = [
  { n: 16, gap: [2, 2, 1.5], shield: 0, fly: 0, double: 0 },
  { n: 22, gap: [2, 1.5, 1], shield: 0.3, fly: 0, double: 0.12 },
  { n: 28, gap: [1.5, 1, 1, 0.5], shield: 0.2, fly: 0.25, double: 0.15 },
];
const ME = FIGHTERS.disciple;
const FOE = [
  { ...FIGHTERS.thug, top: [P.ink, '#2a0608', P.blood, P.red, '#ff6a52'], mask: '#3a0a08', rim: P.red },
  { ...FIGHTERS.thug, top: [P.ink, '#0e1a2a', '#1a3050', '#2a4a78', '#4a70a8'], head: 'bandana', hair: [P.ink, '#0e1a2a', '#1a3050', '#2a4a78', '#4a70a8'], rim: P.cyan },
  { ...FIGHTERS.thug, top: [P.ink, '#1a2a10', '#2c4a1c', '#3f6a2a', '#6a9a48'], head: 'kufi', hair: [P.ink, P.s0, P.s1, P.s2, P.s3], rim: P.lime },
];

function courtyard(t, b) {
  return bake('ruckus:court', W, H, g => {
    sky(g, 0, 120, [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    stars(g, 0, { n: 40, seed: 31, y0: 14, y1: 80 });
    // Temple wall and roofs.
    rect(g, 0, 96, W, 70, P.blood); rect(g, 0, 96, W, 2, P.red);
    for (let x = 0; x < W; x += 32) { rect(g, x, 98, 4, 68, '#4a0806'); rect(g, x + 1, 98, 1, 68, P.red); }
    pagoda(g, 128, 96, 120, 2, P.ink, P.red);
    pagoda(g, 30, 98, 60, 1, P.ink, P.orange); pagoda(g, 226, 98, 60, 1, P.ink, P.orange);
    // Stone floor in perspective.
    rect(g, 0, 166, W, H - 166, '#2a2622');
    for (let y = 168; y < H; y += 6) rect(g, 0, y, W, 1, '#221f1b');
    for (let i = -10; i <= 10; i++) line(g, 128 + i * 14, 166, 128 + i * 30, H, '#221f1b');
    rect(g, 0, 166, W, 2, P.s2);
  });
}

export default {
  id: 'ruckus', track: 1, song: 'ruckus', name: 'Bring da Ruckus', title: 'BRING THE RUCKUS', master: 'GHOSTFACE KILLAH',
  chambers: ['Both Sides', 'Shields Up', 'Flying Feet'],
  blurb: 'A rival school rushes the courtyard from both sides, every one of them timed to the drum. Drop whoever reaches you. Swing at nobody and you are wide open.',
  how: ['◀ ▶ STRIKE THAT SIDE', '▲ HITS FLYING KICKS', 'HIT ON THE BEAT: X2', '3 HITS AND YOU FALL'],
  par: [10000, 18000, 24000, 29000],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = ROUNDS[ctx.round], pops = Pops(), parts = Particles();
    // Schedule: every attacker arrives at striking range on a beat.
    const foes = [];
    let b = ctx.nextBar(4) + 2;
    for (let i = 0; i < cfg.n; i++) {
      const type = R() < cfg.fly ? 'fly' : R() < cfg.shield ? 'shield' : 'grunt';
      const side = R() < 0.5 ? -1 : 1;
      foes.push({ arrive: b, side, type, hp: type === 'shield' ? 2 : 1, look: (R() * FOE.length) | 0, state: 'come', x: 0, y: 0, vx: 0, vy: 0, t: 0 });
      if (R() < cfg.double && i + 1 < cfg.n) { i++; foes.push({ arrive: b, side: -side, type: 'grunt', hp: 1, look: (R() * FOE.length) | 0, state: 'come', x: 0, y: 0, vx: 0, vy: 0, t: 0 }); }
      const gaps = cfg.gap;
      b += gaps[(i * 7 + (R() * gaps.length | 0)) % gaps.length];
    }
    const total = foes.length;
    let hp = 3, score = 0, combo = 0, best = 0, down = 0, onBeat = 0, t = 0;
    let me = { pose: 'guard', face: 1, t: 0, hurt: 0, whiff: 0, inv: 0 };
    const botHit = new Map(); let botLast = false;

    const dist = f => Math.abs(f.x - CX);
    const posAt = (f, beat) => {
      // Flyers leap from far out, landing in range on the beat; walkers walk.
      const d = REACH + (f.arrive - beat) * SPEED * (f.type === 'fly' ? 1.4 : 1);
      f.x = CX + f.side * Math.max(NEAR - 2, d);
      f.y = f.type === 'fly' ? -Math.min(30, Math.max(0, d - NEAR) * 0.6) : 0;
    };
    const strikeable = (f, up) => f.state === 'come' && dist(f) <= FAR && dist(f) >= NEAR - 2 && (up ? f.type === 'fly' : f.type !== 'fly');

    function strike(dir) {
      const up = dir === 0;
      const beat = ctx.pressBeat(up ? 'up' : dir < 0 ? 'left' : 'right');
      me.face = up ? me.face : dir; me.t = 0.16;
      me.pose = up ? 'uppercut' : (down + combo) % 2 ? 'kick' : 'punch';
      // The nearest foe this strike can reach.
      let tgt = null;
      for (const f of foes) if (strikeable(f, up) && (up || Math.sign(f.x - CX) === dir) && (!tgt || dist(f) < dist(tgt))) tgt = f;
      if (!tgt) { me.whiff = 0.32; combo = 0; ctx.sfx('slash'); pops.add('MISS', CX + (up ? 0 : dir * 30), FLOOR - 60, P.s3); return; }
      const near = Math.abs(beat - tgt.arrive) <= 0.16 || Math.abs(beat - Math.round(beat)) <= 0.1;
      tgt.hp--;
      ctx.shake(near ? 3 : 2);
      parts.burst(tgt.x - tgt.side * 6, FLOOR - 30 + tgt.y, near ? 14 : 8, [P.white, P.amber, P.cream], 90, 0.4, 60);
      if (tgt.hp > 0) {
        // Shield knocked loose: he staggers back two beats and comes again.
        ctx.sfx('block'); tgt.arrive = Math.max(tgt.arrive, ctx.beat()) + 2; tgt.type = 'grunt'; tgt.shieldOff = 0.5;
        pops.add('SHIELD!', tgt.x, FLOOR - 64, P.cyan); score += 50;
        return;
      }
      ctx.sfx('punch');
      tgt.state = 'fly'; tgt.vx = tgt.side * (140 + R() * 60); tgt.vy = -150 - R() * 60; tgt.t = 0; tgt.y = Math.min(tgt.y, 0);
      combo++; best = Math.max(best, combo); down++;
      const pts = (100 + Math.min(combo, 20) * 10) * (near ? 2 : 1);
      score += pts; if (near) onBeat++;
      pops.add(near ? 'ON BEAT! ' + pts : String(pts), tgt.x, FLOOR - 62, near ? P.amber : P.cream);
    }

    const inst = {
      result: null,
      foes,   // for tests
      update(dt) {
        t += dt;
        const beat = ctx.beat();
        me.t = Math.max(0, me.t - dt); me.whiff = Math.max(0, me.whiff - dt); me.hurt = Math.max(0, me.hurt - dt); me.inv = Math.max(0, me.inv - dt);
        if (me.t <= 0 && me.hurt <= 0) me.pose = (Math.floor(beat) % 2) ? 'breath' : 'guard';
        if (!inst.result && me.whiff <= 0 && me.hurt <= 0) {
          if (ctx.I.hit('left')) strike(-1);
          else if (ctx.I.hit('right')) strike(1);
          else if (ctx.I.hit('up')) strike(0);
        }
        for (const f of foes) {
          if (f.shieldOff) f.shieldOff = Math.max(0, f.shieldOff - dt);
          if (f.state === 'come') {
            posAt(f, beat);
            f.dx = f.dx == null ? f.x : f.dx + (f.x - f.dx) * Math.min(1, dt * 14);
            // Too close: he lands his hit, and bounces back for another go.
            if (dist(f) <= NEAR - 1 && beat > f.arrive) {
              if (me.inv <= 0) {
                hp--; combo = 0; me.hurt = 0.4; me.inv = 0.8; me.pose = 'hit'; me.face = f.side;
                ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.25);
                pops.add('OUCH', CX, FLOOR - 70, P.red);
              }
              f.arrive = beat + 2.5;
            }
          } else if (f.state === 'fly') {
            f.t += dt; f.x += f.vx * dt; f.dx = f.x; f.y += f.vy * dt; f.vy += 520 * dt;
            if (f.y >= 0 && f.t > 0.1) { f.y = 0; f.vx *= 0.3; f.vy = 0; f.state = 'down'; f.t = 0; ctx.sfx('drop', 0.6); }
          } else if (f.state === 'down') f.t += dt;
        }
        pops.update(dt); parts.update(dt);
        if (!inst.result) {
          if (hp <= 0) inst.result = { win: false, score, lines: ['THE RUCKUS WON', `DOWN ${down} / ${total}`, `ON BEAT ${onBeat}`, `BEST COMBO ${best}`] };
          else if (down >= total) {
            const bonus = hp * 500;
            score += bonus;
            inst.result = { win: true, score, lines: [`ALL ${total} DOWN`, `ON BEAT ${onBeat}`, `BEST COMBO ${best}`, `HEALTH BONUS ${bonus}`] };
          }
        }
      },
      endUpdate(dt) { me.pose = inst.result && inst.result.win ? 'victory' : 'ko'; parts.update(dt); pops.update(dt); },
      draw(g) {
        const beat = ctx.beat();
        g.drawImage(courtyard(), 0, 0);
        // Lanterns swing to the beat.
        for (const lx of [50, 206]) {
          const sw = Math.sin(beat * Math.PI) * 3;
          line(g, lx, 98, lx + sw, 112, P.s1);
          ellipse(g, lx + sw, 120, 7, 9, P.red); rect(g, lx + sw - 6, 112, 13, 2, P.gold1); rect(g, lx + sw - 6, 128, 13, 2, P.gold1);
          g.globalAlpha = 0.15 + (beat % 1 < 0.15 ? 0.15 : 0); ellipse(g, lx + sw, 120, 18, 18, P.amber); g.globalAlpha = 1;
        }
        // Strike range marks on the floor.
        for (const s of [-1, 1]) { const x0 = CX + s * NEAR, x1 = CX + s * FAR; rect(g, Math.min(x0, x1), FLOOR + 2, Math.abs(x1 - x0), 2, '#3a342c'); rect(g, CX + s * REACH, FLOOR, 1, 6, P.gold1); }
        const { feet } = fighterSize(1), sz = fighterSize(0.9);
        // Foes, the downed ones first.
        const list = foes.filter(f => f.state !== 'come' || f.arrive - beat < 14).sort((a, b) => (a.state === 'come') - (b.state === 'come'));
        for (const f of list) {
          if (f.state === 'down' && f.t > 1.2) continue;
          const pose = f.state === 'fly' ? 'hit' : f.state === 'down' ? 'ko' : f.type === 'fly' ? (f.y < -4 ? 'flykick' : 'kick') : dist(f) < REACH + 6 ? ((beat * 2 | 0) % 2 ? 'punch' : 'guard') : (beat * 2 | 0) % 2 ? 'run1' : 'run2';
          const spr = fighter(FOE[f.look], pose, 0.9);
          const x = Math.round(f.dx ?? f.x), y = Math.round(FLOOR + f.y - sz.feet);
          if (f.state === 'down' && f.t > 0.8 && (t * 20 | 0) % 2) continue;
          // Shadow.
          g.globalAlpha = 0.35; ellipse(g, x, FLOOR + 1, 10, 2, P.ink); g.globalAlpha = 1;
          const faceLeft = f.side > 0;
          if (faceLeft) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(spr, -Math.round(sz.w / 2), y); g.restore(); } else g.drawImage(spr, x - Math.round(sz.w / 2), y);
          if (f.type === 'shield' && f.hp > 1) {
            const sx = x - f.side * 12, sy = FLOOR - 28;
            ellipse(g, sx, sy, 5, 11, P.ink); ellipse(g, sx, sy, 4, 10, P.brown2); ellipse(g, sx, sy, 2, 4, P.gold2); px(g, sx - 1, sy - 6, P.tan);
          }
          if (f.state === 'come' && strikeable(f, f.type === 'fly') && (t * 8 | 0) % 2) text(g, f.type === 'fly' ? '▲' : f.side < 0 ? '◀' : '▶', x, y - 8, f.type === 'fly' ? P.cyan : P.amber, { align: 'center' });
        }
        // You.
        const spr = fighter(ME, me.pose, 1);
        g.globalAlpha = 0.4; ellipse(g, CX, FLOOR + 1, 12, 2.5, P.ink); g.globalAlpha = 1;
        if (!(me.inv > 0 && (t * 16 | 0) % 2)) {
          const img = me.hurt > 0 ? flat(spr, me.hurt > 0.3 ? P.white : P.red) : spr;
          const y = FLOOR - feet;
          if (me.face < 0) { g.save(); g.translate(CX, 0); g.scale(-1, 1); g.drawImage(me.hurt > 0.35 ? img : spr, -Math.round(spr.width / 2), y); g.restore(); }
          else g.drawImage(me.hurt > 0.35 ? img : spr, CX - Math.round(spr.width / 2), y);
        }
        if (me.whiff > 0) text(g, 'OPEN!', CX, FLOOR - 74, P.red, { align: 'center', shadow: P.ink });
        parts.draw(g); pops.draw(g);
        // HUD.
        ctx.bar(g, score, `${down}/${total}`);
        hearts(g, hp, 3, 6, 17);
        beatLamp(g, 128, 24, beat, P.amber);
        if (combo > 2) text(g, 'COMBO ' + combo, 250, 17, P.amber, { align: 'right', shadow: P.ink });
        const first = foes[0];
        if (first && beat < first.arrive - 1 && !inst.result) { const k = Math.ceil(first.arrive - beat); if (k <= 4 && (t * 4 | 0) % 2) banner(g, 'HERE THEY COME', 54, P.amber, P.blood); }
        void RAMP; void mix; void rng; void ring; void poly;
      },
      // Bot: strike each attacker as he reaches range on his beat.
      auto() {
        if (me.whiff > 0 || me.hurt > 0 || botLast) { botLast = false; return []; }
        const beat = ctx.beat();
        let best = null;
        for (const f of foes) if (f.state === 'come' && botHit.get(f) !== f.hp && beat >= f.arrive - 0.02 && strikeable(f, f.type === 'fly') && (!best || dist(f) < dist(best))) best = f;
        if (!best) return [];
        botHit.set(best, best.hp); botLast = true;
        return [best.type === 'fly' ? 'up' : best.side < 0 ? 'left' : 'right'];
      },
    };
    return inst;
  },
};
