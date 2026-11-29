// Track 12, "Wu-Tang: 7th Chamber Part II": THE 36TH CHAMBER. The last fight, on the roof of the
// Iron Label tower with Manhattan far below and the gold record sign turning behind you.
// ◀▶ move, ▲ or B jump, Ⓐ strike (punch, cross, kick), hold ▼ to crouch and block.
// The Iron Executive telegraphs everything: a raised sword means a slash (block it), a coiled
// blade means a lunge (block or jump it). After either he is open: punish him.
//   Chamber 34: one on one.
//   Chamber 35 'Hostile Takeover': A&R assassins join, and gold records fly: rolling ones along
//              the floor (jump), spinning ones at head height (crouch).
//   Chamber 36: Lord Payola throws contracts down from the sign (watch the marks on the floor)
//              while the Executive speeds up.
import { W, H, P, RAMP, rect, px, line, poly, ellipse, ring, ball, sky, stars, skyline, drawStrip, rng, bake, flat, mix } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, banner } from '../hud.js';
import { beam } from '../cine.js';

const FLOOR = 196, XMIN = 16, XMAX = 240, LIVES = 5;
const ME = FIGHTERS.disciple;
const EXEC = { skin: 'L', top: RAMP.steel, pants: [P.ink, P.s0, P.s1, P.s2, P.s3], shoes: P.gold2, sash: P.gold2, sleeves: 'long', head: 'helmet', mask: '#67625a', rim: P.red, weapon: 'sword', eye: P.red };
const ANR = { skin: 'M', top: [P.ink, P.s0, P.s1, P.s2, P.s3], pants: [P.ink, P.s0, P.s1, P.s2, P.s3], shoes: P.ink, sash: P.magenta, sleeves: 'long', head: 'short', hair: [P.ink, P.s0, P.s1, P.s2, P.s3], mask: '#a49d8f', rim: P.magenta };
const PAYOLA = { skin: 'L', top: [P.ink, '#1a1430', '#2a2050', '#3c3070', '#5a4a90'], pants: [P.ink, '#1a1430', '#2a2050', '#3c3070', '#5a4a90'], shoes: P.ink, sash: P.amber, sleeves: 'long', head: 'short', hair: RAMP.steel, rim: P.red, eye: P.ink };
const BK = 1.35, MK = 0.95;
// Per chamber: boss health, speed, wind-ups, openings, minions, records, contracts.
const CFG = [
  { hp: 20, speed: 45, windup: 0.72, twind: 0.72, recover: 1.0, cool: 1.2, block: 0.55, minions: 0, every: 0, throwP: 0, rec: 150, contracts: 0 },
  { hp: 24, speed: 55, windup: 0.58, twind: 0.6, recover: 0.85, cool: 0.95, block: 0.62, minions: 2, every: 4.5, throwP: 0.35, rec: 150, contracts: 0 },
  { hp: 30, speed: 68, windup: 0.46, twind: 0.5, recover: 0.74, cool: 0.75, block: 0.7, minions: 1, every: 6.5, throwP: 0.35, rec: 170, contracts: 2.6 },
];
const ATTACKS = ['punch', 'cross', 'kick'];

function roof() {
  return bake('finale:roof', W, H, g => {
    sky(g, 0, 176, [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    stars(g, 0, { n: 60, seed: 41, y0: 14, y1: 120 });
    ball(g, 226, 48, 10, 10, [P.s2, P.s3, P.s4, P.cream, P.white]);
    g.globalAlpha = 0.1; ellipse(g, 226, 48, 22, 22, P.cream); g.globalAlpha = 1;
    // The city far below.
    drawStrip(g, skyline(61, 44, '#151020', P.gold2, { tall: 0.9 }), 30, 134);
    drawStrip(g, skyline(62, 26, '#0e0b14', P.amber, { spires: false }), 80, 152);
    // Antenna mast on the left, water tower on the right.
    rect(g, 14, 60, 2, 116, P.s1); for (let y = 70; y < 176; y += 10) line(g, 10, y, 19, y + 8, P.s0);
    ellipse(g, 15, 58, 2, 2, P.red);
    rect(g, 214, 118, 30, 34, P.brown1); for (let x = 216; x < 244; x += 4) rect(g, x, 118, 1, 34, P.brown0);
    poly(g, [[212, 118], [229, 106], [246, 118]], P.brown0); for (const x of [217, 229, 240]) rect(g, x, 152, 2, 24, P.s0);
    // Parapet and deck.
    rect(g, 0, 172, W, 6, P.s1); rect(g, 0, 172, W, 1, P.gold2); for (let x = 0; x < W; x += 16) rect(g, x, 173, 1, 5, P.s0);
    rect(g, 0, 178, W, H - 178, '#16140f');
    for (let y = 182; y < H; y += 8) rect(g, 0, y, W, 1, '#1e1b15');
    for (let i = -8; i <= 8; i++) line(g, 128 + i * 18, 178, 128 + i * 34, H, '#1e1b15');
    for (let x = 4; x < W; x += 24) { px(g, x, 206, P.s1); px(g, x + 12, 216, P.s1); }
    rect(g, 0, 178, W, 1, P.s2);
  });
}

function drawF(g, spr, x, feetY, feet, face) {
  const y = Math.round(feetY - feet);
  if (face < 0) { g.save(); g.translate(Math.round(x), 0); g.scale(-1, 1); g.drawImage(spr, -Math.round(spr.width / 2), y); g.restore(); }
  else g.drawImage(spr, Math.round(x - spr.width / 2), y);
}

export default {
  id: 'finale', track: 12, song: 'finale', name: 'Wu-Tang: 7th Chamber Part II', title: 'THE 36TH CHAMBER', master: 'THE CLAN',
  chambers: ['First Offer', 'Hostile Takeover', 'The 36th Chamber'],
  blurb: 'The roof of the Iron Label. The Executive shows every move before he makes it: block the raised sword, block or jump the lunge, then hit him while he is open.',
  how: ['◀▶ MOVE ▲ JUMP', 'Ⓐ STRIKE', '▼ HOLD TO BLOCK', 'PUNISH OPENINGS'],
  par: [8000, 13000, 16500, 19200],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = CFG[ctx.round], pops = Pops(), parts = Particles();
    const pz = fighterSize(1), bz = fighterSize(BK), mz = fighterSize(MK), yz = fighterSize(0.7);
    const p = { x: 64, y: 0, vy: 0, face: 1, atk: 0, atkN: 0, atkDone: true, lastAtk: -9, hurt: 0, inv: 0, block: false, hp: LIVES };
    const boss = { x: 190, hp: cfg.hp, face: -1, state: 'walk', st: 0, cool: 1.4, wind: cfg.windup, dashT: 0, hitT: 0, dead: false, flash: 0 };
    const minions = [], recs = [], contracts = [];
    const pay = { x: 128, dir: 1, throwT: 0 };
    let t = 0, score = 0, hits = 0, blocks = 0, kos = 0, nextMinion = 2.0, nextContract = 2.2, botA = false, done = false;

    const nearestEnemy = () => {
      let best = boss, bd = Math.abs(boss.x - p.x);
      for (const m of minions) if (m.state !== 'ko' && Math.abs(m.x - p.x) < bd) { best = m; bd = Math.abs(m.x - p.x); }
      return best;
    };
    function hurtPlayer(srcX, blockable, label) {
      if (p.inv > 0 || done) return 'miss';
      const dir = Math.sign(srcX - p.x) || p.face;
      if (blockable && p.block && dir === p.face) {
        blocks++; score += 50; ctx.sfx('clang'); ctx.shake(2);
        parts.burst(p.x + p.face * 10, FLOOR - 26, 8, [P.white, P.amber], 70, 0.3, 40);
        p.x -= dir * 8; pops.add('BLOCK', p.x, FLOOR - 66, P.cyan);
        return 'blocked';
      }
      p.hp--; p.inv = 1.0; p.hurt = 0.35; p.atk = 0; p.x -= dir * 14; p.face = dir;
      ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.25);
      pops.add(label || 'OUCH', p.x, FLOOR - 70, P.red);
      return 'hit';
    }
    function hitBoss(dmgBase) {
      let dmg = dmgBase, label = '';
      if (boss.state === 'guard' || (boss.state === 'walk' && R() < cfg.block)) {
        if (boss.state !== 'guard') { boss.state = 'guard'; boss.st = 0; }
        ctx.sfx('clang'); parts.burst(boss.x - boss.face * 10, FLOOR - 40, 6, [P.white, P.s4], 60, 0.25, 40);
        pops.add('GUARDED', boss.x, FLOOR - 90, P.s3); return;
      }
      if (boss.state === 'recover') { dmg *= 2; label = 'OPEN!'; }
      else if (boss.state === 'windup' || boss.state === 'tWindup') { dmg *= 2; label = 'COUNTER!'; score += 100; }
      boss.hp = Math.max(0, boss.hp - dmg); boss.flash = 0.12; hits++;
      score += dmg * 100;
      ctx.sfx('punch'); ctx.shake(3);
      parts.burst(boss.x - boss.face * 8, FLOOR - 44, 10, [P.white, P.amber, P.red], 90, 0.35, 50);
      pops.add(label || String(dmg * 100), boss.x, FLOOR - 92, label ? P.amber : P.cream);
      if (boss.state === 'walk' || boss.state === 'hit') { boss.state = 'hit'; boss.st = 0; boss.x += boss.face * -6; }
      if (boss.hp <= 0) { boss.state = 'ko'; boss.st = 0; boss.dead = true; ctx.sfx('boom'); ctx.flash(0.8); }
    }
    function hitMinion(m) {
      m.hp--; score += 100; ctx.sfx('punch'); ctx.shake(2);
      parts.burst(m.x, FLOOR - 30, 8, [P.white, P.magenta], 80, 0.3, 50);
      if (m.hp <= 0) { m.state = 'ko'; m.st = 0; m.vx = p.face * 120; m.vy = -160; m.y = 0; kos++; score += 300; pops.add('+300', m.x, FLOOR - 60, P.amber); }
      else { m.state = 'hit'; m.st = 0; m.x += p.face * 10; }
    }
    function throwRecord(x, face, low, fromY = null) {
      recs.push({ x: x + face * 14, h: fromY ?? (low ? 7 : 40), vx: face * cfg.rec, low, spin: 0 });
      ctx.sfx('whoosh', 0.6);
    }

    const inst = {
      result: null,
      boss, p, minions, recs, contracts,   // for tests
      update(dt) {
        t += dt;
        const I = ctx.I;
        p.inv = Math.max(0, p.inv - dt); p.hurt = Math.max(0, p.hurt - dt); boss.flash = Math.max(0, boss.flash - dt);
        // ---------------------------------------------------------------- you
        const grounded = p.y >= 0;
        if (!done && p.hurt <= 0) {
          const dx = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
          p.block = grounded && I.down('down') && p.atk <= 0;
          if (dx && !p.block) { p.x += dx * 82 * dt; if (p.atk <= 0) p.face = dx; }
          else if (!p.block && p.atk <= 0) { const e = nearestEnemy(); p.face = Math.sign(e.x - p.x) || p.face; }
          if ((I.hit('up') || I.hit('b')) && grounded && !p.block) { p.vy = -300; p.y = -0.1; ctx.sfx('jump'); }
          if (I.hit('a') && p.atk <= 0) {
            p.atkN = t - p.lastAtk < 0.55 ? (p.atkN + 1) % 3 : 0; p.lastAtk = t;
            p.atk = 0.26; p.atkDone = false; p.block = false; ctx.sfx('slash', 0.5);
          }
        } else p.block = false;
        if (p.atk > 0) {
          p.atk -= dt;
          const el = 0.26 - p.atk;
          if (!p.atkDone && el >= 0.05) {
            p.atkDone = true;
            const reach = p.atkN === 2 || !grounded ? 42 : 36;
            // The nearest target in front of you.
            let tgt = null, td = 1e9;
            const consider = (e, isBoss) => {
              const d = (e.x - p.x) * p.face;
              if (d > -6 && d <= reach + (isBoss ? 4 : 0) && d < td && (isBoss ? !boss.dead : e.state !== 'ko')) { tgt = isBoss ? 'boss' : e; td = d; }
            };
            consider(boss, true); for (const m of minions) consider(m, false);
            if (tgt === 'boss') hitBoss(p.atkN === 2 ? 1 : 1);
            else if (tgt) hitMinion(tgt);
          }
        }
        if (!grounded || p.vy < 0) { p.vy += 900 * dt; p.y += p.vy * dt; if (p.y >= 0) { p.y = 0; p.vy = 0; } }
        p.x = Math.max(XMIN, Math.min(XMAX, p.x));
        // Don't walk through the Executive.
        if (!boss.dead && boss.state !== 'thrust' && Math.abs(boss.x - p.x) < 18 && p.y > -20) p.x = boss.x - (Math.sign(boss.x - p.x) || 1) * 18;
        p.x = Math.max(XMIN, Math.min(XMAX, p.x));
        // ---------------------------------------------------------------- the Executive
        boss.st += dt;
        const bdx = p.x - boss.x, bdist = Math.abs(bdx);
        if (!boss.dead) {
          if (boss.state !== 'thrust' && boss.state !== 'swing') boss.face = Math.sign(bdx) || boss.face;
          switch (boss.state) {
            case 'walk': {
              boss.cool -= dt;
              if (bdist > 62) boss.x += Math.sign(bdx) * cfg.speed * dt;
              else if (bdist < 42) boss.x -= Math.sign(bdx) * cfg.speed * 0.7 * dt;
              if (boss.cool <= 0 && !done) {
                const r = R();
                if (bdist < 84) { boss.state = r < 0.65 ? 'windup' : 'tWindup'; boss.wind = boss.state === 'windup' ? cfg.windup : cfg.twind; }
                else if (bdist < 170) { boss.state = r < cfg.throwP ? 'throw' : 'tWindup'; boss.wind = boss.state === 'throw' ? 0.5 : cfg.twind; boss.low = R() < 0.5; }
                boss.st = 0;
                if (boss.state !== 'walk') ctx.sfx('kiai', 0.6);
              }
              break;
            }
            case 'windup':
              if (boss.st < 0.25) boss.x += Math.sign(bdx) * 20 * dt;
              if (boss.st >= boss.wind) { boss.state = 'swing'; boss.st = 0; ctx.sfx('slash'); if (bdist < 58 && p.y > -26) hurtPlayer(boss.x, true, 'SLASHED'); }
              break;
            case 'swing': if (boss.st >= 0.2) { boss.state = 'recover'; boss.st = 0; } break;
            case 'tWindup': if (boss.st >= boss.wind) { boss.state = 'thrust'; boss.st = 0; boss.dashDir = Math.sign(bdx) || boss.face; boss.face = boss.dashDir; boss.hitDone = false; ctx.sfx('whoosh'); } break;
            case 'thrust': {
              boss.x += boss.dashDir * 420 * dt;
              const rel = (p.x - boss.x) * boss.dashDir;
              if (!boss.hitDone && rel < 26 && rel > -10 && p.y > -22) {
                boss.hitDone = true;
                const r = hurtPlayer(boss.x, true, 'RUN THROUGH');
                if (r === 'blocked') { boss.x = p.x - boss.dashDir * 22; boss.state = 'recover'; boss.st = 0; break; }
              }
              if (boss.st >= 0.32 || boss.x < XMIN + 4 || boss.x > XMAX - 4) { boss.state = 'recover'; boss.st = 0; }
              break;
            }
            case 'throw':
              if (boss.st >= boss.wind) { throwRecord(boss.x, boss.face, boss.low); boss.state = 'walk'; boss.st = 0; boss.cool = cfg.cool * 0.7 + R() * 0.4; }
              break;
            case 'recover': if (boss.st >= cfg.recover) { boss.state = 'walk'; boss.st = 0; boss.cool = cfg.cool + R() * 0.6; } break;
            case 'guard': if (boss.st >= 0.35) { boss.state = 'windup'; boss.st = 0; boss.wind = cfg.windup * 0.8; ctx.sfx('kiai', 0.6); } break;
            case 'hit': if (boss.st >= 0.24) { boss.state = 'walk'; boss.st = 0; boss.cool = Math.min(boss.cool, 0.45); } break;
          }
          boss.x = Math.max(XMIN + 4, Math.min(XMAX - 4, boss.x));
        }
        // ---------------------------------------------------------------- A&R assassins
        if (cfg.minions && !done && !boss.dead) {
          nextMinion -= dt;
          if (nextMinion <= 0 && minions.filter(m => m.state !== 'ko').length < cfg.minions) {
            const side = p.x > 128 ? -1 : 1;
            minions.push({ x: side < 0 ? XMIN - 10 : XMAX + 10, y: 0, hp: 2, state: 'walk', st: 0, face: -side, thrower: R() < 0.4, cool: 0 });
            nextMinion = cfg.every; pops.add('A&R!', side < 0 ? 30 : 226, FLOOR - 70, P.magenta);
          }
        }
        for (const m of minions) {
          m.st += dt;
          const mdx = p.x - m.x, md = Math.abs(mdx);
          if (m.state !== 'ko' && m.state !== 'punch') m.face = Math.sign(mdx) || m.face;
          if (m.state === 'walk') {
            m.cool -= dt;
            const stop = m.thrower ? 96 : 24;
            if (md > stop) m.x += Math.sign(mdx) * 40 * dt;
            if (!done && m.cool <= 0 && md <= stop + 4) {
              m.state = m.thrower && md > 50 ? 'wthrow' : 'windup'; m.st = 0; m.low = R() < 0.5;
            }
          } else if (m.state === 'windup') { if (m.st >= 0.48) { m.state = 'punch'; m.st = 0; if (md < 32 && p.y > -20) hurtPlayer(m.x, true, 'SIGNED!'); } }
          else if (m.state === 'wthrow') { if (m.st >= 0.5) { throwRecord(m.x, m.face, m.low); m.state = 'walk'; m.st = 0; m.cool = 1.6; m.thrower = R() < 0.5; } }
          else if (m.state === 'punch') { if (m.st >= 0.2) { m.state = 'walk'; m.st = 0; m.cool = 0.8; m.x -= m.face * 10; } }
          else if (m.state === 'hit') { if (m.st >= 0.28) { m.state = 'walk'; m.st = 0; m.cool = 0.5; } }
          else if (m.state === 'ko') { m.x += m.vx * dt; m.y += m.vy * dt; m.vy += 700 * dt; if (m.y > 0) { m.y = 0; m.vx *= 0.5; } }
          if (m.state !== 'ko') m.x = Math.max(XMIN - 12, Math.min(XMAX + 12, m.x));
        }
        for (let i = minions.length - 1; i >= 0; i--) if (minions[i].state === 'ko' && minions[i].st > 1.4) minions.splice(i, 1);
        // ---------------------------------------------------------------- records
        for (const r of recs) {
          r.x += r.vx * dt; r.spin += dt * 14;
          if (r.dead) continue;
          if (Math.abs(r.x - p.x) < 9) {
            const ph = -p.y;
            const hit = r.low ? ph < 14 : !p.block;
            if (hit && p.inv <= 0) { r.dead = true; hurtPlayer(r.x, false, r.low ? 'TRIPPED' : 'GOLD RECORD'); }
          }
        }
        for (let i = recs.length - 1; i >= 0; i--) if (recs[i].dead || recs[i].x < -20 || recs[i].x > W + 20) recs.splice(i, 1);
        // ---------------------------------------------------------------- Lord Payola
        if (cfg.contracts) {
          pay.x += pay.dir * 22 * dt; if (pay.x < 92 || pay.x > 164) pay.dir *= -1;
          pay.throwT = Math.max(0, pay.throwT - dt);
          nextContract -= dt;
          if (nextContract <= 0 && !done && !boss.dead) {
            const tx = Math.max(XMIN + 6, Math.min(XMAX - 6, p.x + (R() - 0.5) * 20));
            contracts.push({ sx: pay.x, sy: 56, tx, t0: t, land: t + 1.05, done: false });
            nextContract = cfg.contracts + R() * 0.8; pay.throwT = 0.3; ctx.sfx('flip');
          }
          for (const c of contracts) if (!c.done && t >= c.land) {
            c.done = true; c.doneT = t; ctx.sfx('drop', 0.5);
            parts.burst(c.tx, FLOOR - 2, 8, [P.cream, P.white], 60, 0.4, 80);
            if (Math.abs(p.x - c.tx) < 14 && -p.y < 18) hurtPlayer(c.tx, false, 'FINE PRINT!');
          }
          for (let i = contracts.length - 1; i >= 0; i--) if (contracts[i].done && t - contracts[i].doneT > 0.5) contracts.splice(i, 1);
        }
        pops.update(dt); parts.update(dt);
        // ---------------------------------------------------------------- outcome
        if (!inst.result) {
          if (p.hp <= 0) { done = true; inst.result = { win: false, score, lines: ['TERMS ACCEPTED', `HITS ${hits}`, `BLOCKS ${blocks}`, `EXECUTIVE AT ${Math.round(boss.hp / cfg.hp * 100)}%`] }; }
          else if (boss.dead && boss.st > 0.6) {
            done = true;
            const bonus = p.hp * 600 + Math.max(0, Math.round(1500 - t * 12));
            score += bonus;
            inst.result = { win: true, score, lines: [ctx.round === 2 ? 'THE 36TH CHAMBER IS OPEN' : 'THE EXECUTIVE FALLS', `HITS ${hits}  BLOCKS ${blocks}`, `TIME ${t.toFixed(1)} S`, `BONUS ${bonus}`] };
          }
        }
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); t += dt; },
      draw(g) {
        g.drawImage(roof(), 0, 0);
        // Searchlights from the parapet.
        for (const [x, s] of [[40, 0.6], [216, -0.5]]) beam(g, x, 176, -Math.PI / 2 + Math.sin(t * s + x) * 0.55, 180, 12, P.cream, 0.07);
        // The gold record sign, turning.
        rect(g, 84, 66, 3, 110, P.s0); rect(g, 169, 66, 3, 110, P.s0);
        for (let y = 74; y < 172; y += 12) { line(g, 87, y, 168, y + 10, '#1e1b15'); line(g, 168, y, 87, y + 10, '#1e1b15'); }
        rect(g, 80, 64, 96, 4, P.s1); rect(g, 80, 64, 96, 1, P.gold2);
        const k = Math.abs(Math.cos(t * 1.2)), cx = 128, cy = 102;
        ellipse(g, cx, cy, Math.max(1.5, 30 * k), 30, P.gold0);
        ellipse(g, cx, cy, Math.max(1, 28 * k), 28, P.gold2);
        for (const rr of [22, 16]) if (k > 0.3) { g.globalAlpha = 0.5; ellipse(g, cx, cy, rr * k, rr, P.gold1); g.globalAlpha = 1; ellipse(g, cx, cy, Math.max(1, (rr - 1) * k), rr - 1, P.gold2); }
        ellipse(g, cx, cy, Math.max(1, 6 * k), 6, P.blood); ellipse(g, cx, cy, Math.max(1, 1.5 * k), 1.5, P.ink);
        if (k > 0.5) { px(g, cx - 10 * k, cy - 18, P.gold3); px(g, cx - 9 * k, cy - 19, P.white); }
        rect(g, 92, 136, 72, 12, P.ink); rect(g, 92, 136, 72, 1, P.gold2);
        text(g, 'IRON LABEL', 128, 139, (t * 2 | 0) % 2 ? P.gold3 : P.gold2, { align: 'center' });
        // Lord Payola on the sign.
        if (cfg.contracts) {
          const s = fighter(PAYOLA, pay.throwT > 0 ? 'punch' : 'stand', 0.7);
          drawF(g, s, pay.x, 64, yz.feet, Math.sign(p.x - pay.x) || 1);
          px(g, pay.x, 64 - 24, P.gold3);
        }
        // Contract landing marks.
        for (const c of contracts) {
          if (c.done) continue;
          const f = Math.min(1, (t - c.t0) / (c.land - c.t0));
          const a = 4 + f * 9, col = (t * 10 | 0) % 2 ? P.red : P.amber;
          line(g, c.tx - a, FLOOR - 2, c.tx + a, FLOOR + 2, col); line(g, c.tx - a, FLOOR + 2, c.tx + a, FLOOR - 2, col);
        }
        // Shadows.
        const shadow = (x, w) => { g.globalAlpha = 0.4; ellipse(g, x, FLOOR + 1, w, 2.5, P.ink); g.globalAlpha = 1; };
        // The Executive.
        const bpose = { walk: (t * 4 | 0) % 2 ? 'walk1' : 'walk2', windup: 'swordHigh', swing: 'swordSlash', tWindup: 'swordReady', thrust: 'swordThrust', throw: 'punch', recover: 'breath', guard: 'swordBlockMid', hit: 'hit', ko: boss.st > 0.3 ? 'ko' : 'hit' }[boss.state] || 'swordReady';
        const bspec = boss.state === 'walk' && Math.abs(p.x - boss.x) > 90 ? EXEC : EXEC;
        shadow(boss.x, 18);
        let bs = fighter(bspec, boss.state === 'walk' ? 'swordReady' : bpose, BK);
        if (boss.state === 'walk' && (t * 3 | 0) % 2) bs = fighter(bspec, 'swordBlockMid', BK);
        if (boss.flash > 0) bs = flat(bs, P.white);
        if (!(boss.dead && boss.st > 0.3 && (t * 12 | 0) % 2 && boss.st < 0.6)) drawF(g, bs, boss.x, FLOOR, bz.feet, boss.face);
        // Tells.
        if ((boss.state === 'windup' || boss.state === 'tWindup' || boss.state === 'throw') && (t * 10 | 0) % 2) {
          const sym = boss.state === 'windup' ? '!' : boss.state === 'tWindup' ? '!!' : '?';
          text(g, sym, boss.x, FLOOR - 92, boss.state === 'windup' ? P.amber : boss.state === 'tWindup' ? P.red : P.cyan, { align: 'center', scale: 2, shadow: P.ink });
        }
        if (boss.state === 'tWindup') { const gx = boss.x + boss.face * 30, gy = FLOOR - 52; px(g, gx, gy, P.white); px(g, gx - 1, gy, P.ice); px(g, gx + 1, gy, P.ice); px(g, gx, gy - 1, P.ice); px(g, gx, gy + 1, P.ice); }
        if (boss.state === 'thrust') { g.globalAlpha = 0.4; rect(g, Math.min(boss.x, boss.x - boss.dashDir * 50), FLOOR - 40, 50, 2, P.white); g.globalAlpha = 1; }
        if (boss.state === 'swing' && boss.st < 0.12) { g.globalAlpha = 0.7; for (let i = 0; i < 3; i++) line(g, boss.x + boss.face * 10, FLOOR - 70 + i * 4, boss.x + boss.face * 58, FLOOR - 30 + i * 4, P.white); g.globalAlpha = 1; }
        if (boss.state === 'recover' && (t * 6 | 0) % 2) text(g, 'OPEN', boss.x, FLOOR - 92, P.lime, { align: 'center', shadow: P.ink });
        // A&R assassins.
        for (const m of minions) {
          const pose = { walk: (t * 5 | 0) % 2 ? 'walk1' : 'walk2', windup: 'cross', punch: 'punch', wthrow: 'crouch', hit: 'hit', ko: m.y < 0 ? 'hit' : 'ko' }[m.state] || 'guard';
          if (m.state === 'ko' && m.st > 0.9 && (t * 16 | 0) % 2) continue;
          shadow(m.x, 11);
          const s = fighter(ANR, m.state === 'windup' && (t * 10 | 0) % 2 ? 'guard' : pose, MK);
          drawF(g, s, m.x, FLOOR + m.y, mz.feet, m.face);
          if (m.state === 'windup' && (t * 10 | 0) % 2) text(g, '!', m.x, FLOOR - 64, P.magenta, { align: 'center', shadow: P.ink });
          if (m.state === 'wthrow') text(g, m.low ? '▼' : '▲', m.x, FLOOR - 62, P.cyan, { align: 'center', shadow: P.ink });
        }
        // You.
        const air = p.y < 0;
        let pose = p.hurt > 0 ? 'hit' : p.atk > 0 ? (air ? 'flykick' : ATTACKS[p.atkN]) : p.block ? 'blockLow' : air ? 'jump' : (ctx.I.down('left') || ctx.I.down('right')) ? ((t * 8 | 0) % 2 ? 'walk1' : 'walk2') : (t * 2 | 0) % 2 ? 'breath' : 'guard';
        if (done && inst.result && !inst.result.win) pose = 'ko';
        shadow(p.x, 12);
        if (!(p.inv > 0 && p.hurt <= 0 && (t * 16 | 0) % 2)) drawF(g, fighter(ME, pose, 1), p.x, FLOOR + p.y, pz.feet, p.face);
        // Gold records in flight: rolling on the floor, or spinning at head height.
        for (const r of recs) {
          const y = FLOOR - r.h;
          if (r.low) { ellipse(g, r.x, y - 1, 5, 6, P.gold1); ellipse(g, r.x, y - 1, 4, 5, P.gold2); const a = r.spin; px(g, r.x + Math.cos(a) * 3, y - 1 + Math.sin(a) * 3, P.gold3); ellipse(g, r.x, y - 1, 1, 1, P.ink); }
          else { const w = 5 + Math.abs(Math.sin(r.spin)) * 2; ellipse(g, r.x, y, w + 1, 3, P.gold1); ellipse(g, r.x, y, w, 2, P.gold2); px(g, r.x, y, P.ink); g.globalAlpha = 0.3; rect(g, r.x - Math.sign(r.vx) * 16, y, 12, 1, P.gold3); g.globalAlpha = 1; }
        }
        // Contracts falling.
        for (const c of contracts) {
          if (c.done) continue;
          const f = Math.min(1, (t - c.t0) / (c.land - c.t0));
          const x = c.sx + (c.tx - c.sx) * f, y = 56 + (FLOOR - 56) * f - Math.sin(f * Math.PI) * 30;
          const fl = (t * 12 | 0) % 2;
          rect(g, x - 4, y - 5, 8 + fl, 10 - fl, P.ink); rect(g, x - 3, y - 4, 6 + fl, 8 - fl, P.cream);
          for (let i = 0; i < 3; i++) rect(g, x - 2, y - 2 + i * 2, 4, 1, P.s2);
          px(g, x + 1, y + 2, P.red);
        }
        parts.draw(g); pops.draw(g);
        // HUD: top bar, the Executive's health, your hearts.
        ctx.bar(g, score, 'HITS ' + hits);
        rect(g, 0, 13, W, 12, P.ink);
        text(g, 'IRON EXECUTIVE', 4, 15, P.red);
        const bw = 150, bx = W - bw - 6, f = boss.hp / cfg.hp;
        rect(g, bx - 1, 15, bw + 2, 7, P.s1); rect(g, bx, 16, bw, 5, P.blood);
        rect(g, bx, 16, Math.round(bw * f), 5, f < 0.3 && (t * 6 | 0) % 2 ? P.amber : P.red); rect(g, bx, 16, Math.round(bw * f), 1, P.pink);
        hearts(g, p.hp, LIVES, 6, 28);
        if (cfg.contracts && t < 2.2 && !inst.result) { if ((t * 4 | 0) % 2) banner(g, 'LORD PAYOLA!', 52, P.red, P.ink); }
        else if (cfg.minions && t < 1.8 && !inst.result) { if ((t * 4 | 0) % 2) banner(g, 'HOSTILE TAKEOVER', 52, P.magenta, P.ink); }
        void mix; void ring; void rng;
      },
      // Bot: dodge contracts, jump rolling records, crouch under flying ones, block every
      // telegraphed swing, clear the assassins, and punish the Executive when he's open.
      auto() {
        if (p.hurt > 0 || done) return [];
        const dx = boss.x - p.x, dist = Math.abs(dx), dirB = Math.sign(dx) || 1;
        const go = d => [d < 0 ? 'left' : 'right'];
        const tap = () => { botA = !botA; return botA ? ['a'] : []; };
        const threat = !boss.dead && ['windup', 'swing', 'tWindup', 'thrust', 'guard'].includes(boss.state) && dist < 130;
        const blockedAt = x => x < XMIN + 6 || x > XMAX - 6 || (!boss.dead && Math.abs(boss.x - x) < 26);
        // Contracts: step out from under them, or jump if there's nowhere to step.
        for (const c of contracts) {
          if (c.done || Math.abs(c.tx - p.x) >= 22) continue;
          const tl = c.land - t;
          if (tl < 0.4 && tl > 0.06) { if (p.y >= 0) return ['up']; continue; }
          if (tl < 1.0 && !threat) {
            let d = p.x < c.tx ? -1 : 1;
            if (blockedAt(p.x + d * 26)) d = -d;
            if (!blockedAt(p.x + d * 26)) return go(d);
          }
        }
        // Records.
        for (const r of recs) {
          if (r.dead) continue;
          const rel = r.x - p.x;
          if (Math.sign(rel) !== -Math.sign(r.vx) && Math.abs(rel) > 6) continue;
          const tti = Math.abs(rel) / Math.abs(r.vx);
          if (r.low && tti < 0.16) return ['up'];
          if (!r.low && tti < 0.45) return ['down'];
        }
        const live = minions.filter(m => m.state !== 'ko');
        let m = null; for (const q of live) if (!m || Math.abs(q.x - p.x) < Math.abs(m.x - p.x)) m = q;
        const md = m ? Math.abs(m.x - p.x) : 1e9, mdir = m ? Math.sign(m.x - p.x) || 1 : 1;
        // An assassin about to punch: hit him first unless the Executive is mid-swing.
        if (m && md < 34 && (m.state === 'windup' || !threat)) { if (mdir !== p.face) return go(mdir); return tap(); }
        // Telegraphed attacks: face him and block.
        if (threat) { if (p.face !== dirB) return go(dirB); return ['down']; }
        // Punish.
        if (boss.state === 'recover' || boss.state === 'hit') {
          if (dist > 32) return go(dirB);
          if (p.face !== dirB) return go(dirB);
          return tap();
        }
        // Go clear the assassins.
        if (m && m.x > XMIN && m.x < XMAX) return go(mdir);
        // Spacing: just outside his reach.
        if (dist < 64 && !(p.x < XMIN + 8 || p.x > XMAX - 8)) return go(-dirB);
        if (dist > 110) return go(dirB);
        return [];
      },
    };
    return inst;
  },
};
