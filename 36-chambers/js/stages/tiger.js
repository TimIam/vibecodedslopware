// Track 7, "Wu-Tang Clan Ain't Nuthing ta F' Wit": TIGER STYLE. Fighters walk in on the
// disciple, each with a move command over his head, fighting-game style: a few d-pad motions and
// a button. Type the nearest one's command before he reaches you and the disciple throws a
// special (tiger claw, crane kick, dragon fist) that sends him flying. A wrong input resets the
// command. Inputs that land on the half-beats of the song score extra.
//   Chamber 19 'Tiger': 3 inputs, one at a time, from the right.
//   Chamber 20 'Crane': 4-5 inputs, both sides, two at once, faster.
//   Chamber 21 'Dragon': 5-6 inputs, fastest, and some commands flash then hide.
import { W, H, P, rect, px, line, poly, ellipse, ring, sky, mix, bake, flat } from '../gfx.js';
import { text, measure } from '../font.js';
import { fighter, fighterSize, FIGHTERS } from '../art.js';
import { hearts, Pops, Particles, beatLamp, banner } from '../hud.js';
import { beam } from '../cine.js';

const CX = 128, FLOOR = 176, HITD = 20, START_D = 150;
const GLYPH = { up: '▲', down: '▼', left: '◀', right: '▶', a: 'Ⓐ', b: 'Ⓑ' };
const ROUNDS = [
  { n: 8, len: [3, 3], sides: [1], speed: 26, gap: 0.7, max: 1, hide: 0 },
  { n: 10, len: [4, 5], sides: [-1, 1], speed: 34, gap: 2.6, max: 2, hide: 0 },
  { n: 12, len: [5, 6], sides: [-1, 1], speed: 40, gap: 2.4, max: 2, hide: 0.45 },
];
// Motion templates, written with f (toward the foe) and k (away from him).
const TPL = {
  3: ['d f A', 'k f A', 'd k B', 'f f B', 'd d A', 'u d B'],
  4: ['f d f A', 'k d f A', 'd k k B', 'u u d B', 'd f f A', 'k k f B'],
  5: ['d f d f A', 'k k f f B', 'f d k u A', 'd d u f B', 'u d k f A'],
  6: ['d k d f f A', 'u d k f d B', 'f k f k d A', 'd f u k d B', 'k d f u f A'],
};
const ME = FIGHTERS.disciple;
const FOE = [
  { ...FIGHTERS.thug, top: [P.ink, '#2a1a06', '#5a3a0c', '#8a5a14', '#c08a2a'], head: 'bandana', hair: [P.ink, '#2a1a06', '#5a3a0c', '#8a5a14', '#c08a2a'], mask: '#2a1a06', rim: P.orange },
  { ...FIGHTERS.thug, top: [P.ink, '#0e1a2a', '#1a3050', '#2a4a78', '#4a70a8'], head: 'kufi', hair: [P.ink, P.s0, P.s1, P.s2, P.s3], rim: P.cyan },
  { ...FIGHTERS.thug, top: [P.ink, '#24102a', '#401c48', '#5e2a6a', '#8a4a96'], rim: P.magenta },
  { ...FIGHTERS.thug, top: [P.ink, '#1a2a10', '#2c4a1c', '#3f6a2a', '#6a9a48'], head: 'beanie', hair: [P.ink, P.forest, P.green, P.lime, P.cream], rim: P.lime },
];
// One input as a 9x9 key icon (s = pixel scale): solid arrows, or the font's button badges.
function key(g, c, x, y, col, s = 1) {
  x = Math.round(x); y = Math.round(y);
  if (c === 'a' || c === 'b') return text(g, c === 'a' ? 'Ⓐ' : 'Ⓑ', x, y + s, col, { scale: s });
  if (c === '?') return text(g, '?', x + 2 * s, y + s, col, { scale: s });
  if (c === 'up') { poly(g, [[x + 4.5 * s, y], [x + 9 * s, y + 5 * s], [x, y + 5 * s]], col); rect(g, x + 3 * s, y + 5 * s, 3 * s, 4 * s, col); }
  if (c === 'down') { poly(g, [[x + 4.5 * s, y + 9 * s], [x + 9 * s, y + 4 * s], [x, y + 4 * s]], col); rect(g, x + 3 * s, y, 3 * s, 4 * s, col); }
  if (c === 'left') { poly(g, [[x, y + 4.5 * s], [x + 5 * s, y], [x + 5 * s, y + 9 * s]], col); rect(g, x + 5 * s, y + 3 * s, 4 * s, 3 * s, col); }
  if (c === 'right') { poly(g, [[x + 9 * s, y + 4.5 * s], [x + 4 * s, y], [x + 4 * s, y + 9 * s]], col); rect(g, x, y + 3 * s, 4 * s, 3 * s, col); }
}
function special(cmd) {
  const n = cmd.length, b = cmd[n - 1] === 'b';
  if (n <= 3) return b ? ['CRANE KICK', 'kick'] : ['TIGER CLAW', 'cross'];
  if (n === 4) return b ? ['CRANE WING', 'lowkick'] : ['DOUBLE CLAW', 'punch'];
  return b ? ['FLYING DRAGON', 'flykick'] : ['DRAGON FIST', 'uppercut'];
}

function hall() {
  return bake('tiger:hall', W, H, g => {
    rect(g, 0, 0, W, H, '#1a100a');
    // Paper screens lit from behind.
    for (let i = 0; i < 6; i++) {
      const x = 6 + i * 42;
      rect(g, x, 22, 38, 118, '#5c4428');
      for (let y = 24; y < 138; y++) for (let xx = x + 2; xx < x + 36; xx++) if ((xx * 3 + y * 5) % 11 === 0) px(g, xx, y, '#6a5030');
      for (let gx = x + 9; gx < x + 36; gx += 9) rect(g, gx, 22, 1, 118, '#2a1a0e');
      for (let gy = 34; gy < 140; gy += 14) rect(g, x, gy, 38, 1, '#2a1a0e');
      rect(g, x, 22, 38, 2, P.brown1); rect(g, x, 138, 38, 2, P.brown1);
    }
    for (const x of [0, 252]) rect(g, x, 14, 4, 140, P.brown1);
    rect(g, 0, 14, W, 8, P.brown1); rect(g, 0, 20, W, 2, P.brown0);
    // The tiger scroll.
    const sx = 104, sy = 30;
    rect(g, sx - 3, sy - 3, 54, 3, P.brown2); rect(g, sx - 3, sy + 92, 54, 3, P.brown2);
    rect(g, sx, sy, 48, 92, P.cream); rect(g, sx + 2, sy + 2, 44, 88, '#f3e4b4');
    const cx = sx + 24, cy = sy + 40;
    poly(g, [[cx - 15, cy - 8], [cx - 12, cy - 20], [cx - 5, cy - 11]], P.orange); poly(g, [[cx + 15, cy - 8], [cx + 12, cy - 20], [cx + 5, cy - 11]], P.orange);
    px(g, cx - 11, cy - 15, P.ink); px(g, cx + 11, cy - 15, P.ink);
    ellipse(g, cx, cy, 16, 14, P.orange);
    ellipse(g, cx, cy + 6, 9, 6, P.cream);
    for (const [x0, y0, x1, y1] of [[cx, cy - 13, cx, cy - 6], [cx - 4, cy - 13, cx - 3, cy - 8], [cx + 4, cy - 13, cx + 3, cy - 8], [cx - 15, cy - 2, cx - 9, cy], [cx + 15, cy - 2, cx + 9, cy], [cx - 14, cy + 4, cx - 9, cy + 4], [cx + 14, cy + 4, cx + 9, cy + 4]]) line(g, x0, y0, x1, y1, P.ink);
    for (const s of [-1, 1]) { rect(g, cx + s * 6 - 2, cy - 4, 5, 3, P.amber); px(g, cx + s * 6, cy - 4, P.ink); px(g, cx + s * 6, cy - 3, P.ink); }
    poly(g, [[cx - 2, cy + 3], [cx + 2, cy + 3], [cx, cy + 5]], P.pink);
    for (const s of [-1, 1]) { line(g, cx + s * 2, cy - 8, cx + s * 9, cy - 6, P.ink); poly(g, [[cx + s * 4, cy + 8], [cx + s * 2, cy + 8], [cx + s * 3, cy + 12]], P.white); }
    line(g, cx - 3, cy + 8, cx, cy + 7, P.ink); line(g, cx, cy + 7, cx + 3, cy + 8, P.ink);
    for (let i = 0; i < 4; i++) { rect(g, sx + 14 + i * 6, sy + 68, 4, 14, P.blood); }
    // Floor.
    rect(g, 0, 140, W, H - 140, P.brown1);
    for (let y = 142; y < H; y += 5) rect(g, 0, y, W, 1, P.brown0);
    for (let i = -12; i <= 12; i++) line(g, 128 + i * 12, 140, 128 + i * 30, H, '#3a2012');
    rect(g, 0, 140, W, 2, P.tan);
  });
}

export default {
  id: 'tiger', track: 7, song: 'tiger', name: "Wu-Tang Clan Ain't Nuthing ta F' Wit", title: 'TIGER STYLE', master: 'INSPECTAH DECK',
  chambers: ['Tiger', 'Crane', 'Dragon'],
  blurb: 'Every fighter who comes at you wears his weakness over his head. Read the command and put it in clean before he reaches you. Some commands show once, then hide.',
  how: ['TYPE THE COMMAND', '◀▲▼▶ Ⓐ Ⓑ', 'WRONG KEY: RESET', 'ON THE BEAT: BONUS'],
  par: [11000, 17000, 22500, 26800],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = ROUNDS[ctx.round], pops = Pops(), parts = Particles();
    const foes = [];
    for (let i = 0; i < cfg.n; i++) {
      const side = cfg.sides[(R() * cfg.sides.length) | 0];
      const len = cfg.len[0] + ((R() * (cfg.len[1] - cfg.len[0] + 1)) | 0);
      let cmd;
      if (len === 6 && R() < 0.5) {
        // A freehand six: five motions without three alike in a row, then a button.
        const dirs = ['u', 'd', 'f', 'k']; cmd = [];
        while (cmd.length < 5) { const d = dirs[(R() * 4) | 0]; if (cmd.length >= 2 && cmd[cmd.length - 1] === d && cmd[cmd.length - 2] === d) continue; cmd.push(d); }
        cmd.push(R() < 0.5 ? 'A' : 'B');
      } else { const l = TPL[len]; cmd = l[(R() * l.length) | 0].split(' '); }
      const fwd = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
      cmd = cmd.map(c => ({ u: 'up', d: 'down', f: fwd, k: back, A: 'a', B: 'b' })[c]);
      foes.push({ side, cmd, prog: 0, onBeat: 0, d: START_D, state: 'wait', hide: R() < cfg.hide, seen: 0, t: 0, x: 0, y: 0, vx: 0, vy: 0, look: (R() * FOE.length) | 0, shake: 0 });
    }
    const total = foes.length;
    let hp = 3, score = 0, down = 0, t = 0, spawnT = 1.0, combo = 0, best = 0, pocket = 0;
    let me = { pose: 'guard', face: 1, t: 0, hurt: 0, inv: 0 };
    let fx = null;          // the special: { t, name, side }
    let botWait = 0;

    const alive = () => foes.filter(f => f.state === 'come');
    const target = () => { let b = null; for (const f of foes) if (f.state === 'come' && f.d < 132 && (!b || f.d < b.d)) b = f; return b; };
    const posOf = f => CX + f.side * f.d;

    function input(btn) {
      const f = target();
      if (!f) return;
      const pb = ctx.pressBeat(btn), off = Math.abs(pb * 2 - Math.round(pb * 2)) / 2;
      if (btn !== f.cmd[f.prog]) {
        f.prog = 0; f.onBeat = 0; f.shake = 0.25; combo = 0;
        ctx.sfx('miss'); ctx.shake(1);
        pops.add('WRONG', posOf(f), FLOOR - 80, P.red);
        return;
      }
      f.prog++;
      const on = off <= 0.09;
      if (on) f.onBeat++;
      ctx.A.noteNow('koto', 64 + [0, 3, 5, 7, 10, 12][Math.min(5, f.prog - 1)], 0.15, on ? 1.2 : 0.8);
      if (f.prog >= f.cmd.length) finish(f);
    }
    function finish(f) {
      const [name, pose] = special(f.cmd);
      const all = f.onBeat === f.cmd.length;
      let pts = 100 + 30 * f.cmd.length + 40 * f.onBeat + Math.round(f.d) * 2;
      if (all) { pts = Math.round(pts * 1.5); pocket++; }
      combo++; best = Math.max(best, combo);
      score += pts; down++;
      if (cfg.max === 1) spawnT = Math.max(spawnT, cfg.gap);
      me.pose = pose; me.face = f.side; me.t = 0.45;
      fx = { t: 0, name, side: f.side, all };
      f.state = 'fly'; f.x = posOf(f); f.vx = f.side * (220 + Math.random() * 60); f.vy = -200; f.t = 0;
      ctx.sfx('kiai'); ctx.sfx('punch'); ctx.flash(0.5); ctx.shake(4);
      parts.burst(f.x - f.side * 8, FLOOR - 36, 18, [P.white, P.amber, P.orange], 120, 0.5, 80);
      pops.add((all ? 'IN THE POCKET ' : '') + pts, f.x, FLOOR - 84, all ? P.amber : P.cream);
    }

    const inst = {
      result: null,
      foes,   // for tests
      update(dt) {
        t += dt;
        me.t = Math.max(0, me.t - dt); me.hurt = Math.max(0, me.hurt - dt); me.inv = Math.max(0, me.inv - dt);
        if (fx) { fx.t += dt; if (fx.t > 0.55) fx = null; }
        const beat = ctx.beat();
        if (me.t <= 0 && me.hurt <= 0) { me.pose = (Math.floor(beat) % 2) ? 'breath' : 'guard'; const tg = target(); if (tg) me.face = tg.side; }
        // Spawning.
        spawnT -= dt;
        const waiting = foes.find(f => f.state === 'wait');
        if (waiting && spawnT <= 0 && alive().length < cfg.max) {
          // Never two at once from the same side.
          if (!alive().some(f => f.side === waiting.side)) { waiting.state = 'come'; spawnT = cfg.gap; }
          else if (cfg.sides.length > 1) { waiting.side = -waiting.side; const fwd = waiting.side > 0 ? 'right' : 'left', back = waiting.side > 0 ? 'left' : 'right'; waiting.cmd = waiting.cmd.map(c => c === 'left' || c === 'right' ? (c === back ? fwd : back) : c); }
        }
        if (cfg.max === 1 && !alive().length && waiting && spawnT > cfg.gap) spawnT = cfg.gap;
        // Input (frozen for a moment while the special lands).
        if (!inst.result && me.hurt <= 0 && !(fx && fx.t < 0.15)) for (const b of ['up', 'down', 'left', 'right', 'a', 'b']) if (ctx.I.hit(b)) input(b);
        const frozen = fx && fx.t < 0.25;
        for (const f of foes) {
          f.shake = Math.max(0, f.shake - dt);
          if (f.state === 'come') {
            if (f.d < 132) f.seen += dt;
            if (!frozen) f.d -= cfg.speed * dt;
            if (f.d <= HITD) {
              if (me.inv <= 0) { hp--; combo = 0; me.hurt = 0.45; me.inv = 0.9; me.pose = 'hit'; me.face = f.side; ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.2); pops.add('OUCH', CX, FLOOR - 76, P.red); }
              f.d = HITD + 70; f.prog = 0; f.onBeat = 0;
            }
          } else if (f.state === 'fly') {
            f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 600 * dt;
            if (f.y >= 0 && f.t > 0.1) { f.y = 0; f.vx *= 0.25; f.state = 'down'; f.t = 0; ctx.sfx('drop', 0.6); }
          } else if (f.state === 'down') { f.t += dt; f.x += f.vx * dt; f.vx *= 0.9; }
        }
        pops.update(dt); parts.update(dt);
        if (!inst.result) {
          if (hp <= 0) inst.result = { win: false, score, lines: ['TOO SLOW ON THE DRAW', `DOWN ${down} / ${total}`, `IN THE POCKET ${pocket}`, `BEST COMBO ${best}`] };
          else if (down >= total) {
            const bonus = hp * 400; score += bonus;
            inst.result = { win: true, score, lines: [`ALL ${total} DOWN`, `IN THE POCKET ${pocket}`, `BEST COMBO ${best}`, `HEALTH BONUS ${bonus}`] };
          }
        }
      },
      endUpdate(dt) { me.pose = inst.result && inst.result.win ? 'victory' : 'ko'; me.t = 1; parts.update(dt); pops.update(dt); },
      draw(g) {
        const beat = ctx.beat();
        g.drawImage(hall(), 0, 0);
        // The special: speed lines and a colour wash behind everything.
        if (fx && fx.t < 0.45) {
          const k = 1 - fx.t / 0.45;
          g.globalAlpha = 0.35 * k; rect(g, 0, 13, W, FLOOR - 13, fx.all ? P.amber : P.red); g.globalAlpha = 1;
          for (let i = 0; i < 28; i++) beam(g, CX, FLOOR - 32, i * 0.2244 + fx.t * 2, 260, 1.5 + (i % 3), P.cream, 0.4 * k);
        }
        const sz = fighterSize(0.9), mz = fighterSize(1);
        // Foes.
        for (const f of foes) {
          if (f.state === 'wait' || (f.state === 'down' && f.t > 1.4)) continue;
          if (f.state === 'down' && f.t > 0.9 && (t * 20 | 0) % 2) continue;
          const x = Math.round(f.state === 'come' ? posOf(f) + (f.shake > 0 ? Math.sin(t * 80) * 2 : 0) : f.x), y = Math.round(FLOOR + f.y - sz.feet);
          const pose = f.state === 'fly' ? 'hit' : f.state === 'down' ? 'ko' : f.d < 44 ? ((beat * 2 | 0) % 2 ? 'punch' : 'guard') : (t * 5 | 0) % 2 ? 'walk1' : 'walk2';
          const spr = fighter(FOE[f.look], pose, 0.9);
          g.globalAlpha = 0.35; ellipse(g, x, FLOOR + 1, 10, 2, P.ink); g.globalAlpha = 1;
          if (f.side > 0) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(spr, -Math.round(sz.w / 2), y); g.restore(); } else g.drawImage(spr, x - Math.round(sz.w / 2), y);
        }
        // You.
        {
          const spr = fighter(ME, me.pose, 1), y = FLOOR - mz.feet + (me.pose === 'flykick' ? -10 : 0);
          g.globalAlpha = 0.4; ellipse(g, CX, FLOOR + 1, 12, 2.5, P.ink); g.globalAlpha = 1;
          if (!(me.inv > 0 && (t * 16 | 0) % 2)) {
            const img = me.hurt > 0.3 ? flat(spr, P.white) : spr;
            if (me.face < 0) { g.save(); g.translate(CX, 0); g.scale(-1, 1); g.drawImage(img, -Math.round(spr.width / 2), y); g.restore(); }
            else g.drawImage(img, CX - Math.round(spr.width / 2), y);
          }
        }
        // Command boxes over the foes' heads.
        const tg = target();
        for (const f of foes) {
          if (f.state !== 'come' || f.d > 140) continue;
          const on = f === tg, n = f.cmd.length, bw = n * 11 + 6;
          let bx = Math.round(posOf(f) - bw / 2); bx = Math.max(2, Math.min(W - bw - 2, bx));
          const by = FLOOR - 82 - (on ? 2 : 0);
          rect(g, bx - 1, by - 1, bw + 2, 15, P.ink);
          rect(g, bx, by, bw, 13, on ? P.navy : P.deep);
          rect(g, bx, by, bw, 1, on ? P.amber : P.s1);
          const hidden = f.hide && f.seen > 1.4;
          f.cmd.forEach((c, i) => {
            const done = i < f.prog, gx = bx + 4 + i * 11;
            const col = done ? P.amber : !on ? P.s2 : i === f.prog ? ((t * 6 | 0) % 2 ? P.white : P.cream) : P.s4;
            key(g, done || !hidden ? c : '?', gx, by + 2, col);
          });
          if (on) poly(g, [[bx + bw / 2 - 3, by + 13], [bx + bw / 2 + 3, by + 13], [bx + bw / 2, by + 16]], P.amber);
          if (f.hide && f.seen <= 1.4 && (t * 8 | 0) % 2) text(g, 'MEMORIZE', bx + bw / 2, by - 9, P.cyan, { align: 'center', shadow: P.ink });
        }
        parts.draw(g); pops.draw(g);
        // The command panel at the bottom: the target's command, big.
        rect(g, 0, 190, W, H - 190, P.ink); rect(g, 0, 190, W, 1, P.gold1);
        if (tg) {
          const hidden = tg.hide && tg.seen > 1.4;
          const n = tg.cmd.length, w = n * 22;
          let x = W / 2 - w / 2 + 4;
          tg.cmd.forEach((c, i) => {
            const done = i < tg.prog;
            key(g, done || !hidden ? c : '?', x + i * 22, 197, done ? P.amber : i === tg.prog ? P.white : P.s2, 2);
          });
        } else text(g, 'WAIT FOR IT', W / 2, 203, P.s2, { align: 'center' });
        beatLamp(g, 14, 206, beat * 2, P.amber);
        // HUD.
        ctx.bar(g, score, `${down}/${total}`);
        hearts(g, hp, 3, 6, 17);
        if (combo > 1) text(g, 'COMBO ' + combo, 250, 17, P.amber, { align: 'right', shadow: P.ink });
        if (fx && fx.t < 0.5 && fx.t > 0.04) banner(g, fx.name + '!', 40, fx.all ? P.amber : P.cream, P.blood);
        void mix; void ring; void measure;
      },
      // Bot: types the target's command, one input on each half-beat.
      auto() {
        if (botWait > 0) { botWait--; return []; }
        const f = target();
        if (!f || me.hurt > 0 || (fx && fx.t < 0.15)) return [];
        const b2 = ctx.beat() * 2, frac = b2 - Math.floor(b2);
        if (frac > 0.12 && f.d > HITD + 26) return [];
        botWait = 3;
        return [f.cmd[f.prog]];
      },
    };
    return inst;
  },
};
