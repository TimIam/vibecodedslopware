// Track 3: Holiday. FLOWERS NOT BOMBS.
// The city throws a victory parade at dusk. Bombers, jets and parachute bombs come over the
// rooftops; Jesus runs the street throwing flowers up at them, and every bomb a flower touches
// bursts into petals and confetti. In the bridge a blimp drifts over with THE REPRESENTATIVE at
// his podium, dropping pamphlets worth catching. Survive the song with any block standing.
import { W, H, P, RAMP, rect, px, line, ellipse, ball, sky, stars, skyline, drawStrip, spr, blitC, bake, mix, win, dith } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, bar, Pops, Particles, banner } from '../hud.js';
import { person, drawPerson } from '../sprites.js';

const GROUND = 196, FEET = 216, FLOOR_H = 9;
const BX0 = 10, BW = 36, BSTEP = 40;
const SPEED = 116, FLOWER_V = 250, FIRE_GAP = 0.12, MAX_FLOWERS = 5;
const CHARGE_T = 0.5, COOLDOWN = 4.5, INHERIT = 0.35;
const LAUNCH_Y = FEET - 26;

// ----------------------------------------------------------------- sprites
const BOMBER = spr(`
..dd..........................
..dGd.........................
..dGGd........................
..dGGGddddddddddddddddddddd...
.ddGGGGGGGGGGGGGGGGGGGGGGGGwd.
dGGGGGGGGGGwGGGGGGGGGGGGGGGwwd
.dgggggggggggggggggggggggggggd
...dddddddddwwwwwwwwwdddddddd.
.........dddddddddddddd.......
`, { d: '#2f3820', G: '#7a8a4a', g: '#55653a', w: '#9aa868' }, { outline: true });
const WING = spr(`
..........kkkkkkkkkkkk........
.........kgggggggggggggk......
`, { k: '#2f3820', g: '#45522e' });

const JET = spr(`
.dd..................
.dGd.................
.dGGddddddddddd......
ddGGGGGGGGGGGGGGGwwd.
.dgggggggggggggggggggd
..dddddgggggggdddd...
`, { d: '#2c2c38', G: '#a4a4b4', g: '#6e6e80', w: P.cyan }, { outline: true });

const BOMB = spr(`
f.f.f
fffff
.kkk.
kKkkk
kKkkk
rrrrr
kkkkk
.kkk.
`, { f: '#6e6e7a', k: '#2a2a34', K: '#6a6a7a', r: P.red }, { outline: true });
const MISSILE = spr(`
f.f
fff
kKk
kKk
krk
kKk
kkk
.k.
`, { f: '#8a8a96', k: '#3a3a46', K: '#9a9aa8', r: P.amber }, { outline: true });

const FLOWER = [spr(`
..p..
.pPp.
pPyPp
.pPp.
..p..
`, { p: P.pink, P: P.magenta, y: P.amber }, { outline: true }), spr(`
p...p
.pPp.
.PyP.
.pPp.
p...p
`, { p: P.pink, P: P.magenta, y: P.amber }, { outline: true })];

const LEAF = spr(`
.wwwwww.
wWWWWWWw
wwwrrwww
wWWrrWWw
wwwwwwww
`, { w: P.cream, W: P.s3, r: P.red }, { outline: true });

// The blimp: a shaded envelope with a campaign stripe, baked once.
const BLIMP = () => bake('holiday:blimp', 112, 40, g => {
  ball(g, 54, 18, 48, 15, ['#3a3a46', '#5f5f6b', '#8a8a96', '#b4b4c0', '#dcdce2'], { lx: -0.4, ly: -0.8 });
  // Tail fins.
  for (const [y0, dy] of [[8, -1], [28, 1]]) for (let i = 0; i < 9; i++) rect(g, 2 + i, y0 + dy * (8 - i) * 0.6 - (dy < 0 ? 2 : 0), 3, 3, i < 2 ? P.ink : '#5f5f6b');
  rect(g, 4, 16, 10, 4, '#5f5f6b');
  // Campaign stripe.
  for (let x = 14; x < 96; x++) {
    const hw = 15 * Math.sqrt(Math.max(0, 1 - ((x - 54) / 48) ** 2));
    rect(g, x, 18 - 3, 1, 2, P.red); rect(g, x, 18 - 1, 1, 2, P.cream); rect(g, x, 18 + 1, 1, 2, P.navy);
    void hw;
  }
  text(g, 'VOTE FOR ME', 56, 15, P.white, { align: 'center', shadow: P.ink });
});

// ----------------------------------------------------------------- the song
// Fast minor punk with a marching snare intro and a pompous organ-and-brass bridge.
const SONG = {
  title: 'Flowers Not Bombs', bpm: 146, key: 'F', mode: 'minor',
  ins: { lead: 'sqLead', lead2: 'fmBrass', bass: 'bassP', pad: 'organ' }, oct: { lead: 5, lead2: 4, bass: 2, pad: 4 }, vol: { lead2: 0.85, pad: 0.55 },
  parts: {
    in1: { chords: '1 1', drums: { S: 'x..xx.x.x..xx.x.', B: 'x.......x.......', h: '....x.......x...' } },
    in2: { chords: '1 1', gtr: 'm.m.m.m.m.m.mmmm', bass: 'R.R.R.R.R.R.RRRR', drums: { S: 'x..xx.x.x..xxxxx', B: 'x...x...x...x...', y: '...............x' } },
    A: {
      chords: '1 6 3 7 | 1 6 3 7', bars: 8, gtr: 'x.m.m.x.m.m.x.m.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      lead: "1 - - - 1 - 3 - 5 - - - 4 - 3 - | 3 - - - 1 - - - 7, - - - - - - - | 3 - - - 3 - 5 - 1' - - - 7 - 5 - | 7 - - - - - 5 - 4 - - - - - - -",
    },
    B: {
      chords: '6 7 1 1 | 6 7 3 5M', bars: 8, gtr: 'X-x.x.x.X-x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', y: 'x...............' },
      lead: "1' - - - - - - - 7 - - - 6 - - - | 7 - - - - - - - 1' - - - 2' - - - | 3' - - - 2' - 1' - 2' - - - - - - - | 1' - - - - - - - - - - - - - - - | 1' - - - - - - - 7 - - - 6 - - - | 7 - - - 1' - 2' - 3' - - - - - - - | 3' - - - 2' - - - 1' - - - 7 - - - | #7 - - - - - - - - - - - - - - -",
    },
    C: {
      chords: '4 4 1 1 | 6 6 5M 5M', bars: 8, pad: true, gtr: 'x-------........', bass: 'R.......R.......', drums: { B: 'x.......x.......', S: '........x.......', h: 'x...x...x...x...' },
      lead2: "1' - - - 7 - 6 - 5 - - - 4 - - - | 5 - - - - - - - - - - - - - - - | 3' - - - 2' - 1' - 7 - - - 1' - - - | 5 - - - - - - - - - - - - - - - | 1' - - - 7 - 6 - 5 - - - 6 - 7 - | 1' - - - - - - - 6 - - - - - - - | #7 - - - - - - - 2' - - - - - - - | #7 - - - - - - - - - - - - - - -",
    },
    end: { chords: '1 1', gtr: 'X---------------', bass: 'R---------------', drums: { B: 'x...............', y: 'x...............', S: 'x...............' } },
  },
  order: ['in1', 'in2', 'A', 'B', 'A', 'B', 'C', 'B', 'end'], loop: 2,
};

const SPEECH = ['MY FELLOW TAXPAYERS!', 'THE CHAIR RECOGNIZES... ME!', 'SUPPORT THE PARADE!', 'READ MY PAMPHLETS!', 'I YIELD MY TIME TO MYSELF!', 'NO QUESTIONS! THANK YOU!', 'GOD BLESS THIS BLIMP!', 'ORDER! ORDER!'];
const BANNERS = { 2: 'BOMBERS!', 3: 'FIGHTER JETS!', 4: 'PARACHUTES!', 5: 'ALL AT ONCE!', 6: 'ORDER! ORDER!', 7: 'FINAL WAVE!', 8: 'CEASEFIRE!' };

export default {
  id: 'holiday', track: 3, name: 'Holiday', title: 'Flowers Not Bombs',
  blurb: 'The city throws a victory parade for a war nobody voted for, and the sky fills with bombers. Turn every bomb into a flower before it hits a block.',
  how: ['◀▶ RUN', 'Ⓐ THROW A FLOWER', 'HOLD Ⓑ BOUQUET', 'CATCH PAMPHLETS'],
  par: [0, 1000, 1500, 2000], exp: 150, restartSong: true, music: SONG,

  make(ctx) {
    const { I } = ctx;
    const r = ctx.rng;
    const song = ctx.song, marks = song.marks, totalBeats = song.steps / 4;
    const jesus = person('jesus'), rep = person('boss'), soldier = person('soldier');
    const marchers = ['hippie', 'punk1', 'lady', 'punk2', 'kid', 'punk3'].map(person);

    const blocks = Array.from({ length: 6 }, (_, i) => { const f = 6 + (r() * 3 | 0); return { i, x: BX0 + i * BSTEP, floors: f, max: f, style: [0, 1, 2, 1, 0, 2][i], smoke: 0, hit: 0, seed: (r() * 1e6) | 0 }; });
    const totalFloors = blocks.reduce((a, b) => a + b.max, 0);
    const flowers = [], bombs = [], planes = [], leaflets = [], booms = [], confetti = [], marchersOn = [];
    const parts = Particles(), pops = Pops();
    let pxp = W / 2, dir = 'right', walkT = 0, moving = false, throwT = 0, fireCD = 0, charge = 0, cooldown = 0, stun = 0;
    let score = 0, combo = 0, best = 0, conv = 0, spawned = 0, thrown = 0, caught = 0, landed = 0, rebuilt = 0;
    let lastBar = -1, bannerT = 0, bannerS = '', endT = -1, t = 0, beat = 0, sec = 0;
    let blimp = null, speech = '', botA = false, botB = false;

    const mult = () => Math.min(5, 1 + Math.floor(combo / 5));
    const floorsLeft = () => blocks.reduce((a, b) => a + b.floors, 0);
    const blockAt = x => blocks.find(b => x >= b.x - 1 && x <= b.x + BW + 1);
    const roofY = x => { const b = blockAt(x); return b && b.floors > 0 ? GROUND - b.floors * FLOOR_H - 2 : GROUND; };

    // Where to aim: weighted toward standing blocks.
    function pickTarget() {
      const live = blocks.filter(b => b.floors > 0);
      const pool = live.length ? live : blocks;
      const b = pool[(r() * pool.length) | 0];
      return b.x + 6 + r() * (BW - 12);
    }
    function fallTime(dy, vy, g) { if (g <= 0) return dy / Math.max(1, vy); return (-vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, dy))) / g; }

    function spawnPlane(kind, n) {
      const fromLeft = r() < 0.5;
      const y = kind === 'jet' ? 32 + r() * 14 : 36 + r() * 24;
      const v = kind === 'jet' ? 175 : 48 + r() * 14;
      const p = { kind, x: fromLeft ? -36 : W + 36, y, vx: fromLeft ? v : -v, drops: [], t: r() * 6 };
      const vy0 = kind === 'jet' ? 55 : 10, g = kind === 'jet' ? 95 : 58;
      for (let i = 0; i < n; i++) {
        const tx = pickTarget();
        const tau = fallTime(roofY(tx) - y, vy0, g);
        let dx = tx - p.vx * INHERIT * tau;
        dx = Math.max(14, Math.min(W - 14, dx));
        p.drops.push({ x: dx, vy0, g, kind: kind === 'jet' ? 'missile' : 'bomb' });
      }
      p.drops.sort((a, b) => fromLeft ? a.x - b.x : b.x - a.x);
      planes.push(p);
    }
    function spawnChute() {
      const x = pickTarget();
      bombs.push({ kind: 'chute', x, x0: x, y: 4, vx: 0, vy: 24, g: 0, t: r() * 6 });
      spawned++;
    }
    function dropBomb(p, d) {
      bombs.push({ kind: d.kind, x: p.x, y: p.y + 8, vx: p.vx * INHERIT, vy: d.vy0, g: d.g, t: 0 });
      spawned++;
    }
    function startMarch(list, v = 30) { list.forEach((s, i) => marchersOn.push({ s, x: -20 - i * 22, step: 0, v })); }

    function onBar(mi, k) {
      const name = marks[mi] ? marks[mi].name : '';
      if (k === 0 && BANNERS[mi]) { bannerS = BANNERS[mi]; bannerT = 2; if (mi >= 2) ctx.sfx(mi === 8 ? 'crowd' : 'alarm'); }
      if (mi === 0 && k === 0) startMarch([soldier, soldier, soldier, soldier, soldier, soldier]);
      if (mi === 2) { if (k % 2 === 0) spawnPlane('bomber', 2); }
      else if (mi === 3) { if (k % 2 === 0) spawnPlane('bomber', 2); else spawnPlane('jet', 1); }
      else if (mi === 4) { if (k % 2 === 0) spawnPlane('bomber', 2); else spawnChute(); }
      else if (mi === 5) { if (k % 2 === 0) spawnPlane('bomber', 2); else spawnPlane('jet', 2); if (k === 3) spawnChute(); }
      else if (mi === 6) {
        if (k === 0) blimp = { x: W + 64, y: 42, t: 0, drop: 0 };
        if (k % 3 === 1) spawnChute();
      } else if (mi === 7) {
        if (k % 2 === 0) spawnPlane('bomber', 3); else spawnPlane('jet', 2);
        if (k % 3 === 2) spawnChute();
      } else if (mi === 8 && k === 0) {
        startMarch(marchers, 52);
        for (let i = 0; i < 60; i++) confetti.push({ x: r() * W, y: 14 - r() * 60, vy: 18 + r() * 24, ph: r() * 6, c: [P.pink, P.amber, P.cyan, P.lime, P.cream, P.magenta][i % 6], life: 6 });
      }
      void name;
    }

    function convert(b, f) {
      combo++; best = Math.max(best, combo); conv++;
      const pts = 10 * mult();
      score += pts;
      pops.add('+' + pts, b.x, b.y - 6, combo >= 10 ? P.amber : P.pink);
      parts.burst(b.x, b.y, 14, [P.pink, P.magenta, P.cream, P.amber, P.red], 70, 0.7, 60);
      for (let i = 0; i < 6; i++) confetti.push({ x: b.x + (r() - 0.5) * 10, y: b.y, vy: 10 + r() * 20, ph: r() * 6, c: [P.pink, P.amber, P.cyan, P.lime, P.cream, P.magenta][i], life: 3 + r() * 2 });
      ctx.sfx(combo % 5 === 0 ? 'perfect' : 'good');
      // Every eighth flower in a row, the neighbours patch up the worst-hit block.
      if (combo % 8 === 0) {
        let worst = null;
        for (const k of blocks) if (k.floors < k.max && (!worst || k.floors < worst.floors)) worst = k;
        if (worst) { worst.floors++; worst.hit = 0.25; rebuilt++; pops.add('+1 FLOOR', worst.x + BW / 2, GROUND - worst.floors * FLOOR_H - 10, P.lime); ctx.sfx('heal'); parts.burst(worst.x + BW / 2, GROUND - worst.floors * FLOOR_H, 10, [P.lime, P.cream], 40, 0.6, 40); }
      }
      if (f) f.dead = true;
      b.dead = true;
    }
    function land(b) {
      b.dead = true; landed++;
      const blk = blockAt(b.x);
      const y = roofY(b.x);
      booms.push({ x: b.x, y, t: 0 });
      parts.burst(b.x, y, 16, [P.amber, P.orange, P.red, P.s2, P.s1], 80, 0.8, 140);
      ctx.sfx('boom'); ctx.shake(3);
      if (combo >= 5) pops.add('COMBO LOST', b.x, y - 14, P.s3);
      combo = 0;
      if (blk && blk.floors > 0) {
        blk.floors = Math.max(0, blk.floors - 1);
        blk.smoke = 5; blk.hit = 0.25;
        if (blk.floors === 0) { pops.add('BLOCK DOWN', blk.x + BW / 2, GROUND - 20, P.red); ctx.flash(0.25); }
      } else if (Math.abs(b.x - pxp) < 18 && stun <= 0) { stun = 0.8; ctx.sfx('hurt'); }
    }

    function fire(vx = 0) {
      flowers.push({ x: pxp + vx * 0.02, y: LAUNCH_Y, vx, vy: FLOWER_V, t: 0 });
      thrown++;
    }

    function finish(win) {
      const standing = blocks.filter(b => b.floors > 0).length, fl = floorsLeft();
      if (win) score += fl * 15 + standing * 40;
      const res = {
        win, score,
        lines: [`BOMBS TURNED ${conv}/${spawned}`, `BEST COMBO ${best}`, `PAMPHLETS ${caught}`, `BLOCKS STANDING ${standing}/6`, win ? `CITY BONUS +${fl * 15 + standing * 40}` : 'THE PARADE WON'],
      };
      return res;
    }

    // ---------------------------------------------------- bot helpers
    const LANDT = b => b.kind === 'chute' ? Math.max(0, (roofY(b.x) - b.y) / b.vy) : fallTime(roofY(b.x) - b.y, b.vy, b.g);
    function meet(bx, by, vx, vy, g) {
      // A flower launched now from LAUNCH_Y meets the bomb after tau seconds.
      const A = 0.5 * g, B = vy + FLOWER_V, C = by - LAUNCH_Y;
      let tau;
      if (A < 1e-6) tau = -C / B; else { const d = B * B - 4 * A * C; tau = (-B + Math.sqrt(Math.max(0, d))) / (2 * A); }
      return { tau, x: bx + vx * tau };
    }
    function plan(b) {
      let m = 0, ix = b.x;
      for (let k = 0; k < 3; k++) {
        const by = b.y + b.vy * m + 0.5 * b.g * m * m, vy = b.vy + b.g * m, bx = b.x + b.vx * m;
        const mt = meet(bx, by, b.vx, vy, b.g);
        ix = mt.x; m = Math.abs(ix - pxp) / SPEED;
      }
      return { ix, m };
    }

    const inst = {
      result: null,
      update(dt) {
        t += dt;
        beat = ctx.beat();
        const step = beat * 4;
        let mi = 0; for (let i = 0; i < marks.length; i++) if (marks[i].step <= step) mi = i;
        sec = mi;
        const barAbs = Math.floor(beat / 4);
        if (barAbs !== lastBar && beat < totalBeats - 0.5) { lastBar = barAbs; onBar(mi, Math.floor((step - marks[mi].step) / 16)); }

        // Player.
        if (stun > 0) stun -= dt;
        const ax = stun > 0 || endT >= 0 ? 0 : I.axis()[0];
        moving = ax !== 0;
        if (moving) { pxp = Math.max(8, Math.min(W - 8, pxp + ax * SPEED * dt)); dir = ax < 0 ? 'left' : 'right'; walkT += dt; }
        fireCD -= dt; cooldown = Math.max(0, cooldown - dt); throwT -= dt;
        if (stun <= 0 && endT < 0) {
          if (I.hit('a') && fireCD <= 0 && flowers.length < MAX_FLOWERS) { fire(); fireCD = FIRE_GAP; throwT = 0.14; ctx.sfx('flip'); }
          if (I.down('b') && cooldown <= 0) { charge = Math.min(CHARGE_T, charge + dt); }
          else if (charge > 0) {
            if (charge >= CHARGE_T) { for (const vx of [-110, -55, 0, 55, 110]) fire(vx); cooldown = COOLDOWN; throwT = 0.25; ctx.sfx('power'); parts.burst(pxp, LAUNCH_Y, 10, [P.pink, P.amber, P.lime], 50, 0.4, 0); }
            charge = 0;
          }
        }

        // Planes.
        for (const p of planes) {
          p.x += p.vx * dt; p.t += dt;
          while (p.drops.length && (p.vx > 0 ? p.x >= p.drops[0].x : p.x <= p.drops[0].x)) dropBomb(p, p.drops.shift());
          if ((p.vx > 0 && p.x > W + 50) || (p.vx < 0 && p.x < -50)) p.dead = true;
        }
        // The blimp and its pamphlets.
        if (blimp) {
          blimp.t += dt; blimp.x -= 26 * dt; blimp.y = 48 + Math.sin(blimp.t * 1.3) * 2;
          const bi = Math.floor(blimp.t / (song.beatDur * 4));
          speech = SPEECH[bi % SPEECH.length];
          blimp.drop -= dt;
          if (blimp.drop <= 0 && blimp.x > 12 && blimp.x < W - 12 && sec === 6) { blimp.drop = song.beatDur * 1.5; leaflets.push({ x: blimp.x + (r() - 0.5) * 16, y: blimp.y + 40, vy: 22 + r() * 8, ph: r() * 6 }); ctx.sfx('flip'); }
          if (blimp.x < -70) blimp = null;
        }
        // Bombs.
        for (const b of bombs) {
          b.t += dt;
          if (b.kind === 'chute') { b.y += b.vy * dt; b.x = b.x0 + Math.sin(b.t * 2) * 5; }
          else { b.vy += b.g * dt; b.y += b.vy * dt; b.x += b.vx * dt; }
          if (b.y >= roofY(b.x)) land(b);
        }
        // Flowers.
        for (const f of flowers) {
          f.t += dt; f.x += f.vx * dt; f.y -= f.vy * dt;
          if (f.y < 14 || f.x < -6 || f.x > W + 6) f.dead = true;
          for (const b of bombs) {
            if (b.dead || f.dead) continue;
            const rr = b.kind === 'chute' ? 10 : 7, cy = b.kind === 'chute' ? b.y - 4 : b.y;
            if ((f.x - b.x) ** 2 + (f.y - cy) ** 2 < rr * rr) convert(b, f);
          }
          for (const l of leaflets) {
            if (l.dead || f.dead) continue;
            if (Math.abs(f.x - l.x) < 6 && Math.abs(f.y - l.y) < 5) { l.dead = true; f.dead = true; parts.burst(l.x, l.y, 8, [P.cream, P.s3], 40, 0.6, 80); }
          }
        }
        for (const l of leaflets) {
          l.ph += dt * 3; l.y += l.vy * dt; l.x += Math.sin(l.ph) * 12 * dt;
          if (Math.abs(l.x - pxp) < 13 && l.y > FEET - 34 && l.y < FEET) { l.dead = true; caught++; score += 25; pops.add('+25', l.x, l.y - 6, P.cream); ctx.sfx('coin'); }
          else if (l.y > FEET) { l.dead = true; parts.burst(l.x, FEET - 2, 4, [P.cream, P.s3], 20, 0.5, 40); }
        }
        for (const bm of booms) bm.t += dt;
        for (const c of confetti) { c.life -= dt; c.ph += dt * 4; c.y += c.vy * dt; c.x += Math.sin(c.ph) * 10 * dt; if (c.y > FEET + 4) c.life = 0; }
        for (const blk of blocks) {
          blk.hit = Math.max(0, blk.hit - dt);
          if (blk.smoke > 0) { blk.smoke -= dt; if (r() < dt * 6) parts.burst(blk.x + 6 + r() * (BW - 12), GROUND - blk.floors * FLOOR_H - 3, 1, [P.s2, P.s1, P.s3], 8, 1.6, -14); }
        }
        for (const m of marchersOn) { m.x += m.v * dt; m.step += dt; }
        const sweep = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i].dead || a[i].life <= 0 || (a[i].t != null && a[i].t > 0.9 && a === booms)) a.splice(i, 1); };
        sweep(planes); sweep(bombs); sweep(flowers); sweep(leaflets); sweep(confetti); sweep(booms);
        for (let i = marchersOn.length - 1; i >= 0; i--) if (marchersOn[i].x > W + 30) marchersOn.splice(i, 1);
        parts.update(dt); pops.update(dt);
        bannerT -= dt;

        // End.
        if (endT >= 0) { endT += dt; return; }
        if (floorsLeft() <= 0) { endT = 0; this.pendingLose = true; }
        else if (beat >= totalBeats - 0.25) { endT = 0; this.result = finish(true); }
      },
      endUpdate(dt) { parts.update(dt); pops.update(dt); },
      draw(g) { drawScene(g); },
      auto() {
        if (stun > 0 || endT >= 0) return [];
        const out = [];
        // Bouquet: hold B until charged, then let go.
        if (botB) { if (charge >= CHARGE_T) { botB = false; return []; } return ['b']; }
        let bestT = null;
        const slop = window.__holidaySloppy || 0;
        for (const b of bombs) {
          if (b.dead || b.y < 16) continue;
          if (slop && (b.sl ?? (b.sl = Math.random())) < slop) continue; // dev: a sloppier bot for difficulty checks
          const lt = LANDT(b);
          const covered = flowers.some(f => { const mt = meet(b.x, b.y, b.vx, b.vy, b.g); return Math.abs(f.x - mt.x) < 5 && f.y > b.y && f.vx === 0; });
          if (covered) continue;
          const p = plan(b);
          const flight = meet(b.x, b.y, b.vx, b.vy, b.g).tau;
          if (p.m + flight > lt + 0.05) continue;
          if (!bestT || lt < bestT.lt) bestT = { b, ix: p.ix, lt };
        }
        if (cooldown <= 0 && charge === 0) {
          const near = bombs.filter(b => !b.dead && b.y > 50 && Math.abs(b.x - pxp) < 60).length;
          if (near >= 4) { botB = true; return ['b']; }
        }
        let goal = null;
        if (bestT) goal = bestT.ix;
        else {
          let lf = null;
          for (const l of leaflets) if (!l.dead && (!lf || l.y > lf.y)) lf = l;
          goal = lf ? lf.x : W / 2;
        }
        const dx = goal - pxp;
        if (dx > 2) out.push('right'); else if (dx < -2) out.push('left');
        if (bestT && Math.abs(dx) <= 4 && fireCD <= 0) { botA = !botA; if (botA) out.push('a'); }
        else botA = false;
        return out;
      },
    };

    // The lose result lands a beat after the last block falls.
    const baseUpdate = inst.update;
    inst.update = function (dt) {
      baseUpdate.call(inst, dt);
      if (inst.pendingLose && !inst.result && endT > 1.2) inst.result = finish(false);
    };

    // ---------------------------------------------------- drawing
    function drawBuilding(g, b) {
      const wall = ['#7a3a2a', '#5f5f6b', '#2a5a6a'][b.style], dark = ['#5a2a1e', '#454550', '#1d4450'][b.style], trim = ['#d9a66b', '#9d9da8', '#5ab0c0'][b.style];
      const top = GROUND - b.floors * FLOOR_H;
      const flashC = b.hit > 0 && ((b.hit * 30) | 0) % 2;
      for (let f = 0; f < b.floors; f++) {
        const y = GROUND - (f + 1) * FLOOR_H;
        rect(g, b.x, y, BW, FLOOR_H, flashC ? P.cream : wall);
        rect(g, b.x, y + FLOOR_H - 1, BW, 1, dark);
        if (b.style === 0) for (let k = 0; k < 2; k++) rect(g, b.x + (k + f) % 2 * 9, y + 4, BW, 1, dark);
        for (let w = 0; w < 3; w++) {
          const wx = b.x + 4 + w * 11, lit = ((b.seed >> ((f * 3 + w) % 20)) & 1) === 1;
          rect(g, wx - 1, y + 1, 8, 6, dark);
          rect(g, wx, y + 2, 6, 4, lit ? '#ffd27a' : '#1a1a2c');
          if (lit) rect(g, wx, y + 2, 6, 1, P.gold3); else px(g, wx + 4, y + 2, '#3a3a5a');
        }
      }
      if (b.floors > 0) {
        rect(g, b.x - 1, top - 2, BW + 2, 2, trim);
        if (b.floors === b.max) {
          if (b.style === 0) { rect(g, b.x + 22, top - 11, 9, 7, '#6a4a2c'); rect(g, b.x + 21, top - 12, 11, 2, '#4e2c1c'); rect(g, b.x + 23, top - 4, 1, 2, P.ink); rect(g, b.x + 29, top - 4, 1, 2, P.ink); }
          else if (b.style === 1) { rect(g, b.x + 8, top - 14, 1, 12, P.s2); rect(g, b.x + 5, top - 10, 7, 1, P.s2); if (((t * 2) | 0) % 2) px(g, b.x + 8, top - 15, P.red); }
          else { rect(g, b.x + 27, top - 16, 1, 14, P.s3); rect(g, b.x + 28, top - 16, 6, 4, P.red); rect(g, b.x + 28, top - 14, 6, 1, P.cream); }
        } else {
          // Broken roofline.
          for (let i = 0; i < BW; i += 3) rect(g, b.x + i, top - 1 - ((i * 7 + b.seed) % 3), 2, 2, dark);
        }
      }
      // Rubble at the base.
      const rub = b.max - b.floors;
      for (let i = 0; i < Math.min(8, rub * 2); i++) { const rx = b.x + ((i * 13 + b.seed) % (BW + 6)) - 3; rect(g, rx, GROUND - 2 - (i % 3), 4, 3, i % 2 ? P.s2 : P.s1); }
    }

    function drawBunting(g) {
      for (let i = 0; i < blocks.length - 1; i++) {
        const a = blocks[i], b = blocks[i + 1];
        if (a.floors === 0 || b.floors === 0) continue;
        const y0 = GROUND - a.floors * FLOOR_H - 2, y1 = GROUND - b.floors * FLOOR_H - 2;
        const x0 = a.x + BW - 2, x1 = b.x + 2;
        for (let k = 0; k <= 8; k++) {
          const u = k / 8, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 5;
          px(g, x, y, P.s3);
          if (k < 8 && k % 1 === 0) { const c = [P.red, P.cream, P.navy][k % 3]; rect(g, x + 1, y + 1, 2, 2, c); px(g, x + 1, y + 3, c); }
        }
      }
    }

    function drawPlane(g, p) {
      const flip = p.vx < 0;
      if (p.kind === 'jet') {
        blitC(g, JET, p.x, p.y, flip);
        const tx = p.x + (flip ? 12 : -12);
        if (((t * 30) | 0) % 2) { rect(g, tx - 2, p.y, 4, 2, P.amber); px(g, tx + (flip ? 2 : -3), p.y, P.orange); }
      } else {
        blitC(g, BOMBER, p.x, p.y, flip);
        blitC(g, WING, p.x, p.y + 2, flip);
        const nx = p.x + (flip ? -16 : 16);
        const k = ((t * 40) | 0) % 2;
        rect(g, nx, p.y - 3 + k, 1, 4 + k * 2, P.s3);
      }
    }

    function drawBomb(g, b) {
      if (b.kind === 'chute') {
        const cx = b.x, cy = b.y - 14;
        for (let i = -8; i <= 8; i++) { const h = Math.round(Math.sqrt(64 - i * i) * 0.55); rect(g, cx + i, cy - h, 1, h + 1, i % 4 === 0 ? P.red : P.cream); }
        rect(g, cx - 9, cy + 1, 19, 1, P.s3);
        line(g, cx - 8, cy + 1, cx - 1, b.y - 4, P.s3); line(g, cx + 8, cy + 1, cx + 1, b.y - 4, P.s3);
        blitC(g, BOMB, cx, b.y, false);
      } else blitC(g, b.kind === 'missile' ? MISSILE : BOMB, b.x, b.y, false);
      // Shadow marker on the target roof.
      const ry = roofY(b.x), d = ry - b.y;
      if (d < 90) { g.globalAlpha = 0.25 + 0.5 * (1 - d / 90); rect(g, b.x - 3, ry - 1, 7, 1, P.red); g.globalAlpha = 1; }
    }

    function drawBlimp(g) {
      if (!blimp) return;
      const bx = Math.round(blimp.x), by = Math.round(blimp.y);
      // The envelope, then cables down to an open platform with a podium and the man himself.
      const img = BLIMP();
      g.drawImage(img, bx - 54, by - 18);
      const fy = by + 40;
      line(g, bx - 14, by + 11, bx - 18, fy, P.s2); line(g, bx + 14, by + 11, bx + 18, fy, P.s2);
      drawPerson(g, rep, bx - 6, fy, 'down', 0, { shadow: false, pose: ((blimp.t * 3) | 0) % 2 ? 'cheer' : null });
      rect(g, bx + 1, fy - 10, 11, 10, P.brown2); rect(g, bx, fy - 11, 13, 2, P.brown3); rect(g, bx + 4, fy - 7, 5, 3, P.amber);
      rect(g, bx - 22, fy, 44, 3, P.s1); rect(g, bx - 22, fy, 44, 1, P.s3);
      // Speech.
      if (speech && sec === 6) {
        const w = measure(speech) + 12, sx = Math.max(4, Math.min(W - w - 4, bx - w / 2)), sy = fy + 6;
        win(g, sx, sy, w, 15);
        text(g, speech, sx + 6, sy + 4, P.white);
      }
    }

    function drawScene(g) {
      // Dusk sky and the far city.
      sky(g, 13, 132, [P.deep, P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber]);
      stars(g, t, { n: 30, seed: 5, y0: 14, y1: 60 });
      ellipse(g, 196, 132, 22, 22, P.amber); ellipse(g, 196, 132, 18, 18, P.gold3);
      drawStrip(g, skyline(31, 56, '#3a1e44', P.amber, { tall: 1.1 }), t * 3, 100);
      drawStrip(g, skyline(33, 40, '#24142e', P.orange, { spires: false }), t * 6, 118);
      rect(g, 0, 145, W, GROUND - 145, '#24142e');
      for (const p of planes) drawPlane(g, p);
      drawBlimp(g);
      drawBunting(g);
      for (const b of blocks) drawBuilding(g, b);
      // Explosions.
      for (const bm of booms) {
        const k = bm.t / 0.9;
        if (k < 0.45) { const rr = 3 + k * 26; ellipse(g, bm.x, bm.y, rr, rr * 0.8, k < 0.15 ? P.cream : P.orange); ellipse(g, bm.x, bm.y, rr * 0.6, rr * 0.5, k < 0.2 ? P.white : P.amber); }
        else { g.globalAlpha = 1 - k; ellipse(g, bm.x, bm.y - (k - 0.45) * 30, 8 + k * 10, 6 + k * 6, P.s1); g.globalAlpha = 1; }
      }
      // Sidewalk and street.
      rect(g, 0, GROUND, W, 6, P.con2); rect(g, 0, GROUND, W, 1, P.con3);
      for (let x = 0; x < W; x += 16) rect(g, x, GROUND + 1, 1, 5, P.con1);
      rect(g, 0, GROUND + 6, W, 2, P.con1);
      rect(g, 0, GROUND + 8, W, H - GROUND - 8, P.asph1);
      for (let x = 4; x < W; x += 28) rect(g, x, 219, 14, 2, P.amber);
      // Parade.
      for (const m of marchersOn) drawPerson(g, m.s, m.x, GROUND + 5, 'right', ((m.step * 3) | 0) % 4);
      for (const l of leaflets) g.drawImage(LEAF, Math.round(l.x - 5), Math.round(l.y - 4));
      for (const b of bombs) drawBomb(g, b);
      for (const f of flowers) g.drawImage(FLOWER[((f.t * 12) | 0) % 2], Math.round(f.x - 3), Math.round(f.y - 3));
      // Jesus.
      const pose = stun > 0 ? 'hurt' : throwT > 0 || charge > 0 ? 'cheer' : null;
      drawPerson(g, jesus, pxp, FEET, pose ? 'down' : dir, moving ? 1 + ((walkT * 8) | 0) % 4 : 0, { pose });
      if (charge > 0) { const k = charge / CHARGE_T; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.4; px(g, pxp + Math.cos(a) * 14 * k, FEET - 30 + Math.sin(a) * 14 * k, k >= 1 ? P.amber : P.pink); } }
      if (stun > 0) text(g, '?!', pxp + 6, FEET - 36, P.amber, { shadow: P.ink });
      for (const c of confetti) px(g, c.x, c.y, c.c);
      parts.draw(g); pops.draw(g);

      // HUD.
      const m = mult();
      topBar(g, 'FLOWERS NOT BOMBS', score);
      if (combo > 1) text(g, m > 1 ? `x${m} COMBO ${combo}` : `COMBO ${combo}`, 4, 27, m >= 4 ? P.amber : m > 1 ? P.pink : P.s3, { shadow: P.ink });
      rect(g, 0, 13, W, 2, P.ink); rect(g, 0, 13, Math.round(W * Math.min(1, beat / totalBeats)), 2, P.amber);
      const fl = floorsLeft() / totalFloors;
      bar(g, 34, 19, 62, fl, fl > 0.5 ? P.lime : fl > 0.25 ? P.amber : P.red, 'CITY');
      bar(g, 194, 19, 54, cooldown > 0 ? 1 - cooldown / COOLDOWN : charge / CHARGE_T, cooldown > 0 ? P.s2 : charge >= CHARGE_T ? P.amber : P.pink, 'BOUQUET');
      if (bannerT > 0 && (bannerT > 0.6 || ((bannerT * 10) | 0) % 2 === 0)) banner(g, bannerS, 64, sec === 8 ? P.lime : P.amber);
      // The opening: read the street before the sky fills.
      if (beat < 15 && endT < 0) {
        const a = Math.min(1, Math.max(0, (15 - beat) / 2));
        g.globalAlpha = a;
        win(g, 34, 52, 188, 60);
        text(g, 'THE VICTORY PARADE IS IN TOWN.', W / 2, 60, P.white, { align: 'center' });
        text(g, 'NOBODY SAYS WHAT WE WON.', W / 2, 71, P.s4, { align: 'center' });
        text(g, '◀▶ RUN   Ⓐ FLOWER   HOLD Ⓑ BOUQUET', W / 2, 88, P.amber, { align: 'center' });
        text(g, 'SOMETHING IS COMING OVER THE ROOFS', W / 2, 99, P.pink, { align: 'center' });
        g.globalAlpha = 1;
      }
      if (inst.pendingLose && !inst.result) banner(g, 'CITY FLATTENED', 90, P.red, P.blood);
    }

    return inst;
  },
};
