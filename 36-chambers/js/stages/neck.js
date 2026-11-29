// Track 10, "Protect Ya Neck": PROTECT YA NECK. A sword duel in the temple courtyard against
// Lord Payola's A&R assassins. Every strike is telegraphed by its wind-up: sword raised
// overhead (high), blade drawn back at the waist (mid), crouched with the blade low (low).
// Parry with ▲ ▶ ▼ right as the blow lands; a clean parry staggers him and Ⓐ counters. Parry
// the wrong height, or flinch early, and the blade gets through.
//   Chamber 28 'First Blade': one assassin, slow wind-ups, the height shown over his head.
//   Chamber 29 'Second Blade': two in a row, faster, and some wind-ups switch height (feints).
//   Chamber 30 'The Contract': the head A&R, three-hit strings landing on the song's beats.
import { W, H, P, rect, px, line, poly, ellipse, sky, stars, mix, bake, flat } from '../gfx.js';
import { text } from '../font.js';
import { fighter, fighterSize, FIGHTERS, POSES } from '../art.js';
import { hearts, Pops, Particles, beatLamp, banner } from '../hud.js';
import { pagoda } from '../cine.js';

// Wind-up and low-strike poses this duel needs, added to the shared table under neck_ names.
if (!POSES.neck_mid) Object.assign(POSES, {
  neck_mid: { ...POSES.guard, hd: [19, 10], nk: [19, 16], ch: [19, 22], pv: [20, 31], sF: [21, 18], eF: [19, 25], hF: [14, 28], sB: [16, 18], eB: [12, 24], hB: [13, 28], kF: [27, 43], fF: [30, 53], kB: [14, 43], fB: [11, 53], sw: Math.PI },
  neck_low: { ...POSES.guard, hd: [21, 18], nk: [20, 24], ch: [20, 29], pv: [20, 38], hipF: [22, 39], kF: [29, 44], fF: [29, 53], hipB: [18, 39], kB: [13, 46], fB: [12, 53], sF: [22, 26], eF: [18, 33], hF: [13, 38], sB: [17, 26], eB: [13, 32], hB: [12, 37], sw: Math.PI - 0.45 },
  neck_lowStrike: { ...POSES.guard, hd: [24, 19], nk: [23, 25], ch: [22, 30], pv: [20, 38], hipF: [22, 39], kF: [30, 44], fF: [33, 53], hipB: [18, 39], kB: [12, 47], fB: [9, 53], sF: [24, 27], eF: [30, 32], hF: [35, 37], sB: [19, 27], eB: [26, 33], hB: [33, 37], sw: 0.15 },
});

const K = 1.25, FLOOR = 178, MX = 96, EX = 164;
const HEIGHTS = ['high', 'mid', 'low'];
const BTN = { high: 'up', mid: 'right', low: 'down' };
const GLY = { high: '▲', mid: '▶', low: '▼' };
const WIND = { high: 'swordHigh', mid: 'neck_mid', low: 'neck_low' };
const STRIKE = { high: 'swordSlash', mid: 'swordThrust', low: 'neck_lowStrike' };
const BLOCK = { high: 'swordBlockHigh', mid: 'swordBlockMid', low: 'swordBlockLow' };
const SPARK_Y = { high: 118, mid: 144, low: 164 };
const ROUNDS = [
  { foes: 1, hp: 4, wind: 1.0, idle: [0.8, 1.3], win: 0.14, stag: 1.0, feint: 0, string: false, icon: true },
  { foes: 2, hp: 3, wind: 0.66, idle: [0.45, 0.85], win: 0.12, stag: 0.75, feint: 0.45, string: false, icon: false },
  { foes: 1, hp: 5, wind: 0, idle: [1, 2], win: 0.11, stag: 0.9, feint: 0, string: true, icon: false },
];
const ME = { ...FIGHTERS.disciple, weapon: 'sword' };
const ANR = { skin: 'M', top: [P.ink, P.s0, P.s1, P.s2, P.s3], pants: [P.ink, P.s0, P.s1, P.s2, P.s3], shoes: P.ink, sleeves: 'long', head: 'short', hair: [P.ink, P.s0, P.s1, P.s2, P.s3], mask: '#67625a', eye: P.ink, rim: P.magenta, weapon: 'sword' };
const BOSS = { ...ANR, top: [P.ink, '#2a0608', P.blood, P.red, '#ff6a52'], pants: [P.ink, P.s0, P.s1, P.s2, P.s3], sash: P.gold2, hair: [P.s0, P.s1, P.s2, P.s3, P.s4], mask: '#ddd6c6', rim: P.amber };

function courtyard() {
  return bake('neck:court', W, H, g => {
    rect(g, 0, 0, W, H, P.ink);
    sky(g, 0, 110, [P.ink, P.deep, P.navy, P.indigo]);
    stars(g, 0, { n: 40, seed: 44, y0: 14, y1: 70 });
    ellipse(g, 214, 34, 12, 12, P.s4); ellipse(g, 211, 31, 9, 9, P.cream);
    // The courtyard wall behind, stone blocks under a tiled cap.
    rect(g, 0, 104, W, 58, '#3a3733');
    for (let y = 106; y < 162; y += 7) for (let x = ((y - 106) / 7 % 2) * 9; x < W; x += 18) rect(g, x, y, 17, 6, '#47433d');
    rect(g, 0, 100, W, 5, P.ink); for (let x = 0; x < W; x += 6) rect(g, x, 100, 5, 3, '#24211d');
    // Temple facade with its great doors.
    rect(g, 24, 70, 208, 80, P.blood); rect(g, 24, 70, 208, 2, P.red);
    pagoda(g, 128, 70, 220, 2, P.ink, P.red);
    for (const x of [24, 74, 178, 228]) { rect(g, x, 70, 6, 80, '#4a0806'); rect(g, x + 1, 70, 1, 80, P.red); }
    for (const x of [84, 130]) {
      rect(g, x, 82, 44, 68, '#3a0a06'); rect(g, x + 2, 84, 40, 64, '#561008');
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) ellipse(g, x + 8 + c * 9, 92 + r * 12, 1.5, 1.5, P.gold2);
    }
    rect(g, 127, 82, 2, 68, P.ink);
    // Plaque.
    rect(g, 102, 76, 52, 11, P.ink); rect(g, 103, 77, 50, 9, P.gold1); text(g, 'SHAOLIN', 128, 78, P.ink, { align: 'center' });
    // Steps and floor.
    for (let i = 0; i < 3; i++) { rect(g, 70 - i * 10, 150 + i * 4, 116 + i * 20, 4, i % 2 ? P.s2 : P.s3); rect(g, 70 - i * 10, 150 + i * 4, 116 + i * 20, 1, P.s4); }
    rect(g, 0, 162, W, H - 162, '#2a2622');
    for (let y = 164; y < H; y += 6) rect(g, 0, y, W, 1, '#221f1b');
    for (let i = -10; i <= 10; i++) line(g, 128 + i * 14, 162, 128 + i * 30, H, '#221f1b');
    rect(g, 0, 162, W, 1, P.s2);
  });
}

export default {
  id: 'neck', track: 10, song: 'neck', name: 'Protect Ya Neck', title: 'PROTECT YA NECK', master: 'RZA',
  chambers: ['First Blade', 'Second Blade', 'The Contract'],
  blurb: "Lord Payola's A&R men came with a contract and a sword. Read each wind-up, parry as the blade lands, then cut back while he reels. Flinch early and it gets through.",
  how: ['▲ ▶ ▼ PARRY HEIGHT', 'Ⓐ COUNTER', 'PARRY ON THE HIT', 'DON\'T FLINCH EARLY'],
  par: [8500, 11500, 13800, 15400],
  restartSong: false,
  make(ctx) {
    const R = ctx.rng, cfg = ROUNDS[ctx.round], pops = Pops(), parts = Particles();
    const bd = ctx.song.beatDur;
    let t = 0, hp = 3, score = 0, parries = 0, perfect = 0, counters = 0, beaten = 0, best = 0, chain = 0;
    const me = { pose: 'swordReady', t: 0, lock: 0, block: null, hurt: 0, dash: 0 };
    let foe = null, foeN = 0, nextT = 0.2, botWait = 0;

    function newFoe() {
      foeN++;
      foe = { spec: ctx.round === 2 ? BOSS : ANR, hp: cfg.hp, max: cfg.hp, state: 'enter', t: 0, x: W + 40, h: 'high', h0: null, T: 0, swap: 0, string: null, si: 0, res: false, countered: false, kb: 0 };
    }
    const rand = (a, b) => a + R() * (b - a);
    const pick = () => HEIGHTS[(R() * 3) | 0];

    function startWind() {
      foe.res = false; foe.state = 'wind'; foe.t = 0;
      if (foe.string) { foe.h = foe.string[foe.si]; foe.T = foe.stringT[foe.si]; foe.h0 = null; return; }
      foe.h = pick(); foe.T = t + cfg.wind; foe.h0 = null;
      if (R() < cfg.feint) { let h0 = pick(); while (h0 === foe.h) h0 = pick(); foe.h0 = h0; foe.swap = t + cfg.wind * 0.55; }
    }
    function startString() {
      const b = ctx.beat(), sb = Math.ceil(b + 1.4);
      foe.string = [pick(), pick(), pick()];
      if (foe.string[0] === foe.string[1] && foe.string[1] === foe.string[2]) foe.string[2] = HEIGHTS[(HEIGHTS.indexOf(foe.string[2]) + 1) % 3];
      foe.stringT = foe.string.map((_, i) => t + (sb + i - b) * bd);
      foe.si = 0; foe.stringOk = true;
      startWind();
    }
    // The blow resolves: parried (ok) or through.
    function resolve(ok, press) {
      foe.res = true; foe.strikeT = 0.22;
      if (ok) {
        const pf = Math.abs(press - foe.T) <= cfg.win * 0.5;
        parries++; chain++; best = Math.max(best, chain);
        let pts = 150 + (pf ? 100 : 0) + (foe.h0 ? 100 : 0);
        if (pf) perfect++;
        score += pts;
        me.pose = BLOCK[foe.h]; me.t = 0.25; me.lock = 0.12;
        ctx.sfx('clang'); ctx.flash(0.15); ctx.shake(2);
        parts.burst(128, SPARK_Y[foe.h], pf ? 16 : 10, [P.white, P.gold3, P.amber], 100, 0.35, 40);
        pops.add(pf ? 'PERFECT ' + pts : 'PARRY ' + pts, 128, SPARK_Y[foe.h] - 18, pf ? P.amber : P.cream);
      } else {
        hp--; chain = 0; me.hurt = 0.45; me.pose = 'hit'; me.t = 0.45; me.lock = 0.3;
        ctx.sfx('slash'); ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.25);
        parts.burst(MX + 4, SPARK_Y[foe.h], 10, [P.red, P.blood, P.pink], 80, 0.4, 120);
        pops.add('CUT!', MX, FLOOR - 92, P.red);
        if (foe.string) foe.stringOk = false;
      }
      // What comes after this blow.
      if (foe.string && foe.si < 2) { foe.si++; foe.next = 'wind'; foe.wait = 0.12; return; }
      const stag = ok && (!foe.string || foe.stringOk);
      foe.next = stag ? 'stagger' : 'recover'; foe.wait = 0.16;
    }

    newFoe();

    const inst = {
      result: null,
      get foe() { return foe; },   // for tests
      update(dt) {
        t += dt;
        me.t = Math.max(0, me.t - dt); me.lock = Math.max(0, me.lock - dt); me.hurt = Math.max(0, me.hurt - dt); me.dash = Math.max(0, me.dash - dt);
        if (me.t <= 0) me.pose = me.block && me.lock > 0 ? BLOCK[me.block] : 'swordReady';
        if (me.lock <= 0) me.block = null;
        const f = foe;
        if (f) {
          f.t += dt; f.kb = Math.max(0, f.kb - dt);
          if (f.strikeT) f.strikeT = Math.max(0, f.strikeT - dt);
          if (f.state === 'enter') { f.x = Math.max(EX, f.x - 140 * dt); if (f.x <= EX) { f.state = 'idle'; f.t = 0; f.idle = rand(...cfg.idle) + 0.4; } }
          else if (f.state === 'idle') { if (f.t >= f.idle) cfg.string ? startString() : startWind(); }
          else if (f.state === 'wind') {
            if (f.h0 && t >= f.swap) { f.h0 = null; ctx.sfx('slash', 0.5); }
            if (!f.res && t > f.T + cfg.win) resolve(false, t);
            if (f.res) { f.wait -= dt; if (f.wait <= 0) { if (f.next === 'wind') startWind(); else { f.state = f.next; f.t = 0; f.countered = false; } } }
          }
          else if (f.state === 'stagger') { if (f.t >= (cfg.string ? cfg.stag * bd / 0.6 : cfg.stag)) { f.state = 'recover'; f.t = 0; } }
          else if (f.state === 'recover') { if (f.t >= 0.55) { f.state = 'idle'; f.t = 0; f.idle = rand(...cfg.idle) * (cfg.string ? bd / 0.6 : 1); } }
          else if (f.state === 'ko') {
            if (f.t > 1.2) {
              beaten++;
              if (foeN < cfg.foes) newFoe(); else foe = null;
            }
          }
        }
        // Player input.
        if (!inst.result && foe && me.hurt <= 0) {
          for (const h of HEIGHTS) {
            if (!ctx.I.hit(BTN[h]) || me.lock > 0) continue;
            me.block = h; me.pose = BLOCK[h]; me.t = 0;
            if (foe.state === 'wind' && !foe.res) {
              if (t >= foe.T - cfg.win) resolve(h === foe.h && !foe.h0, t);
              else { me.lock = foe.T + cfg.win - t + 0.02; pops.add('TOO EARLY', MX, FLOOR - 92, P.s3); ctx.sfx('block', 0.6); }
            } else me.lock = 0.25;
          }
          if (ctx.I.hit('a') && me.lock <= 0) {
            if (foe.state === 'stagger' && !foe.countered) {
              foe.countered = true; foe.hp--; counters++;
              me.pose = 'swordSlash'; me.t = 0.3; me.dash = 0.3; me.lock = 0.2;
              foe.kb = 0.3; foe.state = foe.hp <= 0 ? 'ko' : 'recover'; foe.t = 0;
              let pts = 300; if (foe.hp <= 0) { pts += 600; ctx.sfx('gong'); }
              score += pts;
              ctx.sfx('slash'); ctx.sfx('punch'); ctx.shake(3); ctx.flash(0.3);
              parts.burst(EX - 10, FLOOR - 40, 14, [P.white, P.red, P.amber], 110, 0.5, 90);
              pops.add((foe.hp <= 0 ? 'DOWN! ' : 'COUNTER ') + pts, EX, FLOOR - 96, P.amber);
            } else { me.pose = 'swordThrust'; me.t = 0.2; me.lock = 0.35; ctx.sfx('slash', 0.5); }
          }
        }
        pops.update(dt); parts.update(dt);
        if (!inst.result) {
          if (hp <= 0) inst.result = { win: false, score, lines: ['THE BLADE GOT THROUGH', `PARRIES ${parries}`, `COUNTERS ${counters}`, `BEST CHAIN ${best}`] };
          else if (!foe && beaten >= cfg.foes) {
            const bonus = hp * 400; score += bonus;
            inst.result = { win: true, score, lines: [cfg.foes > 1 ? 'BOTH BLADES DOWN' : 'CONTRACT REFUSED', `PARRIES ${parries}  PERFECT ${perfect}`, `COUNTERS ${counters}`, `HEALTH BONUS ${bonus}`] };
          }
        }
      },
      endUpdate(dt) { me.pose = inst.result && inst.result.win ? 'victory' : 'ko'; me.t = 1; parts.update(dt); pops.update(dt); },
      draw(g) {
        const beat = ctx.beat();
        g.drawImage(courtyard(), 0, 0);
        const sz = fighterSize(K);
        // The assassin.
        if (foe) {
          const f = foe;
          let pose = 'swordReady', dx = 0;
          if (f.state === 'enter') pose = (t * 6 | 0) % 2 ? 'walk1' : 'walk2';
          else if (f.state === 'wind') { if (f.res && f.strikeT > 0) { pose = STRIKE[f.h]; dx = -20; } else pose = WIND[f.h0 || f.h]; }
          else if (f.state === 'stagger') { pose = 'hit'; dx = 6; }
          else if (f.state === 'recover') pose = f.kb > 0 ? 'hit' : 'swordReady';
          else if (f.state === 'ko') pose = 'ko';
          if (f.kb > 0) dx += 14 * f.kb / 0.3;
          const x = Math.round(f.x + dx), spr = fighter(f.spec, pose, K);
          if (!(f.state === 'ko' && f.t > 0.8 && (t * 20 | 0) % 2)) {
            g.globalAlpha = 0.4; ellipse(g, x, FLOOR + 1, 15, 3, P.ink); g.globalAlpha = 1;
            g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(f.kb > 0.2 ? flat(spr, P.white) : spr, -Math.round(sz.w / 2), FLOOR - sz.feet); g.restore();
          }
          // The tell over his head: the coming height (first chamber), or the whole string (last).
          if (f.state === 'wind' && !f.res && cfg.icon) {
            const s = GLY[f.h0 || f.h];
            rect(g, EX - 8, FLOOR - 104, 17, 14, P.ink); rect(g, EX - 7, FLOOR - 103, 15, 12, P.blood);
            text(g, s, EX + 1, FLOOR - 100, P.white, { align: 'center' });
          }
          if (f.string && f.state === 'wind') {
            for (let i = 0; i < 3; i++) {
              const done = i < f.si || (i === f.si && f.res), cur = i === f.si && !f.res, x0 = EX - 26 + i * 18;
              rect(g, x0 - 1, FLOOR - 105, 16, 14, P.ink); rect(g, x0, FLOOR - 104, 14, 12, cur ? P.blood : P.deep);
              text(g, GLY[f.string[i]], x0 + 7, FLOOR - 101, done ? P.s2 : cur ? P.white : P.s4, { align: 'center' });
            }
          }
          if (f.state === 'stagger' && !f.countered && (t * 8 | 0) % 2) text(g, 'Ⓐ COUNTER!', EX, FLOOR - 98, P.amber, { align: 'center', shadow: P.ink });
          // His health.
          for (let i = 0; i < f.max; i++) { const x0 = W - 8 - (f.max - i) * 10; rect(g, x0, 16, 8, 5, P.ink); rect(g, x0 + 1, 17, 6, 3, i < f.hp ? P.magenta : P.s0); }
        }
        // You.
        {
          const spr = fighter(ME, me.pose, K), x = MX + (me.dash > 0 ? Math.round(28 * Math.sin(me.dash / 0.3 * Math.PI)) : 0);
          g.globalAlpha = 0.4; ellipse(g, x, FLOOR + 1, 15, 3, P.ink); g.globalAlpha = 1;
          g.drawImage(me.hurt > 0.3 ? flat(spr, P.red) : spr, x - Math.round(sz.w / 2), FLOOR - sz.feet);
        }
        parts.draw(g); pops.draw(g);
        // The key: what each wind-up looks like.
        rect(g, 0, 190, W, H - 190, P.ink); rect(g, 0, 190, W, 1, P.gold1);
        HEIGHTS.forEach((h, i) => {
          const x = 52 + i * 76, s = fighter(foe ? foe.spec : ANR, WIND[h], 0.42), on = foe && foe.state === 'wind' && !foe.res && cfg.icon && foe.h === h;
          g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(s, -Math.round(s.width / 2), 221 - s.height); g.restore();
          text(g, GLY[h] + ' ' + h.toUpperCase(), x + 30, 202, on ? P.white : P.s3, { align: 'center' });
        });
        // HUD.
        ctx.bar(g, score, cfg.foes > 1 ? `${Math.min(foeN, cfg.foes)}/${cfg.foes}` : '');
        hearts(g, hp, 3, 6, 17);
        beatLamp(g, 128, 24, beat, P.red);
        if (chain > 2) text(g, 'CHAIN ' + chain, 128, 34, P.amber, { align: 'center', shadow: P.ink });
        if (foe && foe.state === 'enter' && foeN > 1 && (t * 4 | 0) % 2) banner(g, 'SECOND BLADE', 54, P.amber, P.blood);
        void px; void poly; void mix;
      },
      // Bot: parry the true height as the blow lands, counter in the opening.
      auto() {
        if (botWait > 0) { botWait--; return []; }
        const f = foe;
        if (!f || me.hurt > 0) return [];
        if (f.state === 'wind' && !f.res && me.lock <= 0 && t >= f.T - 0.025 && !f.h0) { botWait = 2; return [BTN[f.h]]; }
        if (f.state === 'stagger' && !f.countered && f.t > 0.1 && me.lock <= 0) { botWait = 2; return ['a']; }
        return [];
      },
    };
    return inst;
  },
};
