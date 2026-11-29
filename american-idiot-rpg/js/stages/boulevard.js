// Track 4: Boulevard of Broken Dreams. STEP ON A CRACK.
// Three in the morning on an empty boulevard. Jesus walks one slab per beat, on his own, down a
// three-lane sidewalk full of cracked slabs. Up/down queue a lane change for the next step. Under
// every streetlight, press A on the beat to stay in step: your shadow walks beside you and the
// score multiplies. Some lights sputter, and in those stretches the cracks only show in the flicker.
import { W, H, P, rect, px, line, ellipse, sky, stars, skyline, drawStrip, bake, mix, win, flat, dith, rng } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, hearts, Pops, Particles, banner, beatLamp } from '../hud.js';
import { person, drawPerson } from '../sprites.js';

const START = 8, STEPS = 64, OUTRO = 6, LAST = STEPS + OUTRO - 1;
const COL = 24, LANE_Y = [164, 180, 196], SLAB_H = 16, PSX = 76;
const MOVE0 = 0.4, MOVE1 = 0.04;
const LAMPS = 16, LAMP_TYPES = ['on', 'on', 'on', 'on', 'on', 'flicker', 'on', 'on', 'on', 'on', 'flicker', 'flicker', 'on', 'flicker', 'on', 'on'];
const lampCol = j => 4 * j + 2;
const lampType = j => j < 0 || j >= LAMPS ? 'on' : LAMP_TYPES[j];
const DINER_COL = 71;

// ----------------------------------------------------------------- baked art
const SLAB_RAMP = ['#0c0c12', '#16161e', '#202028', '#2c2a32', '#3e3838', '#564a44', '#726252', '#928064'];
const slab = (lv, v) => bake(`blvd:slab:${lv}:${v}`, COL, SLAB_H, g => {
  const base = SLAB_RAMP[lv], dk = mix(base, '#000000', 0.45), hi = mix(base, '#fff2d8', 0.12);
  rect(g, 0, 0, COL, SLAB_H, base);
  const r = rng(v * 97 + 13);
  for (let i = 0; i < 14; i++) px(g, 2 + r() * 20, 2 + r() * 12, r() < 0.5 ? dk : hi);
  rect(g, 0, 0, COL, 1, hi);
  rect(g, COL - 1, 0, 1, SLAB_H, dk); rect(g, 0, SLAB_H - 1, COL, 1, dk);
});
const crackImg = v => bake('blvd:crack:' + v, COL, SLAB_H, g => {
  const r = rng(v * 31 + 7);
  const walk = (x, y, dx, n, w) => {
    for (let i = 0; i < n; i++) {
      x += dx; y += (r() - 0.5) * 2.4;
      y = Math.max(1, Math.min(SLAB_H - 3, y));
      rect(g, x, y, w, 1, '#050508'); px(g, x, y + 1, '#7a7a84');
      if (r() < 0.12 && n > 6) walk(x, y, dx, 4 + (r() * 4 | 0), 1);
    }
  };
  const left = r() < 0.5;
  walk(left ? 0 : COL - 1, 3 + r() * 9, left ? 1 : -1, 18 + (r() * 5 | 0), 1);
  // A chip knocked out of the middle.
  const cx = 6 + r() * 12, cy = 4 + r() * 7;
  rect(g, cx, cy, 3, 2, '#050508'); px(g, cx + 1, cy + 2, '#7a7a84');
});
// Sodium light falling from a lamp head onto the sidewalk.
const CONE = () => bake('blvd:cone', 96, 128, g => {
  for (let j = 0; j < 128; j++) {
    const hw = 3 + j * 0.34, dens = 0.26 * (1 - j / 150);
    for (let i = Math.round(48 - hw); i <= Math.round(48 + hw); i++) {
      const edge = 1 - Math.abs(i - 48) / hw;
      if (dith(i, j, dens * Math.min(1, edge * 2.2))) { g.fillStyle = j > 70 ? '#ffd890' : P.sodium; g.fillRect(i, j, 1, 1); }
    }
  }
});

// The storefront row behind the sidewalk: shuttered shops, dark upper floors. 512 wide, repeats.
const SIGNS = [
  { x: 16, y: 54, s: 'MOTEL', c: P.pink, f: 0 }, { x: 58, y: 67, s: 'VACANCY', c: P.neonG, f: 1 },
  { x: 140, y: 58, s: 'PAWN', c: P.neonB, f: 0 }, { x: 218, y: 52, s: 'TATTOO', c: P.red, f: 2 },
  { x: 296, y: 60, s: 'LAUNDROMAT', c: P.cyan, f: 0 }, { x: 400, y: 54, s: 'OPEN 24 HRS', c: P.red, f: 1 },
];
const FACADE = () => bake('blvd:facade', 512, 96, g => {
  const r = rng(404);
  let x = 0;
  while (x < 512) {
    const w = Math.min(512 - x, 52 + (r() * 46 | 0)), top = 4 + (r() * 22 | 0);
    const wall = ['#2a1614', '#1e1e28', '#18202c', '#24201c'][(r() * 4) | 0];
    rect(g, x, top, w, 96 - top, wall);
    rect(g, x, top, w, 2, mix(wall, '#ffffff', 0.12)); rect(g, x + w - 1, top, 1, 96 - top, mix(wall, '#000000', 0.5));
    // Upper floors: dark windows, a rare dim one.
    for (let wy = top + 6; wy < 52; wy += 12) for (let wx = x + 5; wx < x + w - 8; wx += 11) {
      rect(g, wx, wy, 6, 7, '#0a0a10');
      if (r() < 0.12) rect(g, wx + 1, wy + 1, 4, 5, '#3a2e22');
      else px(g, wx + 4, wy + 1, '#26263a');
    }
    // Storefront: a roll-down shutter or a dark plate-glass window, and a door.
    rect(g, x + 2, 62, w - 4, 2, mix(wall, '#ffffff', 0.18));
    if (r() < 0.55) { for (let sy = 66; sy < 94; sy += 2) rect(g, x + 4, sy, w - 20, 1, sy % 4 ? '#3a3a44' : '#2a2a32'); }
    else { rect(g, x + 4, 66, w - 20, 28, '#0c0e16'); line(g, x + 8, 92, x + 18, 68, '#1e2434'); line(g, x + 12, 92, x + 22, 68, '#161a28'); }
    rect(g, x + w - 14, 70, 9, 26, '#0a0a10'); px(g, x + w - 7, 82, P.s2);
    x += w;
  }
});
const DINER = () => bake('blvd:diner', 112, 100, g => {
  rect(g, 0, 10, 112, 90, '#5a1e22'); rect(g, 0, 10, 112, 3, '#c8c8d0'); rect(g, 0, 44, 112, 2, '#c8c8d0');
  for (let i = 0; i < 4; i++) { rect(g, 6 + i * 26, 52, 20, 26, '#ffd27a'); rect(g, 6 + i * 26, 52, 20, 3, '#fff0c0'); rect(g, 6 + i * 26, 70, 20, 8, '#e8a850'); }
  rect(g, 0, 80, 112, 20, '#3a3a44'); for (let x = 0; x < 112; x += 8) rect(g, x, 80, 4, 20, '#c8c8d0');
  rect(g, 20, 0, 72, 12, P.ink); rect(g, 21, 1, 70, 10, '#2a0a10');
});

// ----------------------------------------------------------------- the song
// Moody minor shuffle: a tremolo guitar alone, a sparse verse, then the wall of guitars.
const SONG = {
  title: 'Step on a Crack', bpm: 84, key: 'F', mode: 'minor', swing: 0.16,
  ins: { lead: 'gtrLead', lead2: 'sqSoft', arp: 'acou', bass: 'bassP', pad: 'strings' }, oct: { lead: 4, lead2: 5, arp: 4, bass: 2, pad: 3 }, vol: { lead: 0.55, lead2: 0.85, arp: 0.9, pad: 0.55 },
  parts: {
    in: { chords: '1 7', lead: "5 5 5 5 5 5 5 5 4 4 4 4 3 3 3 3 | 2 2 2 2 2 2 2 2 7, 7, 7, 7, 1 1 1 1", drums: { h: '..x...x...x...x.' } },
    A: {
      chords: '1 7 6 5M', arp: '1.5.8.5.3.5.8.5.', bass: 'R.......R.......', drums: { B: 'x.......x.......', t: '....x.......x...' },
      lead2: '5 - - - - - 4 - 3 - - - 1 - - - | 2 - - - - - 1 - 7, - - - - - - - | 1 - - - 3 - - - 6 - - - 5 - 4 - | 3 - - - - - - - #7, - - - - - - -',
    },
    A2: {
      chords: '1 7 6 5M', arp: '1.5.8.5.3.5.8.5.', gtr: 'm.m.m.m.m.m.m.m.', bass: 'R...R...R...R...', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      lead2: '5 - - - 5 - 4 - 3 - - - 4 - 5 - | 7 - - - 5 - - - 4 - - - 2 - - - | 1 - - - 3 - 4 - 6 - - - 5 - - - | 5 - - - #7, - - - 2 - - - - - - -',
    },
    B: {
      chords: '6 3 7 1', pad: true, gtr: 'x-x-x-x-x-x-x-x-', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............' },
      lead: "1' 1' 1' 1' 1' 1' 1' 1' 7 7 7 7 6 6 6 6 | 5 5 5 5 5 5 5 5 3 3 3 3 5 5 5 5 | 7 7 7 7 7 7 7 7 2' 2' 2' 2' 1' 1' 1' 1' | 1' 1' 1' 1' 1' 1' 1' 1' 1' 1' 1' 1' - - - -",
    },
    B2: {
      chords: '6 3 7 5M', pad: true, gtr: 'x-x-x-x-x-x-x-x-', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.....x.x.x.....', S: '....x.......x..g', h: 'x.x.x.x.x.x.x.xo', y: 'x...............' },
      lead: "3' 3' 3' 3' 2' 2' 2' 2' 1' 1' 1' 1' 7 7 7 7 | 1' 1' 1' 1' 1' 1' 1' 1' 5 5 5 5 6 6 6 6 | 7 7 7 7 7 7 7 7 2' 2' 2' 2' 4' 4' 4' 4' | 3' 3' 3' 3' 2' 2' 2' 2' #7 #7 #7 #7 - - - -",
    },
    out: { chords: '1 1', gtr: 'X---------------', bass: 'R---------------', arp: '1...5...8.......', lead: "1' - - - - - - - - - - - - - - - | . . . . . . . . . . . . . . . .", drums: { y: 'x...............', B: 'x...............' } },
  },
  order: ['in', 'A', 'A2', 'B', 'B2', 'out'], loop: 1,
};

export default {
  id: 'boulevard', track: 4, name: 'Boulevard of Broken Dreams', title: 'Step on a Crack',
  blurb: 'Three in the morning, an empty boulevard, nobody else awake. Walk it one slab per beat, keep off the cracks, and stay in step under the streetlights so your shadow stays with you.',
  how: ['▲▼ CHANGE LANE', 'AVOID CRACKS', 'Ⓐ ON THE BEAT', 'UNDER EACH LIGHT'],
  par: [0, 1000, 1600, 2150], exp: 140, restartSong: true, music: SONG,

  make(ctx) {
    const { I } = ctx;
    const r = ctx.rng;
    const jesus = person('jesus');
    const parts = Particles(), pops = Pops();
    const totalBeats = ctx.song.steps / 4;

    // Cracks: every column stays passable from any lane (one crack, or the two edges with the
    // middle left whole), and they thicken as the night goes on.
    const cracks = Array.from({ length: LAST + 8 }, () => [false, false, false]);
    const cv = Array.from({ length: LAST + 8 }, () => [r() * 6 | 0, r() * 6 | 0, r() * 6 | 0]);
    let prevTwo = false;
    for (let c = 2; c < STEPS; c++) {
      const d = c < 12 ? 0.4 : c < 28 ? 0.6 : c < 44 ? 0.74 : 0.84;
      if (r() >= d) { prevTwo = false; continue; }
      const two = c >= 18 && !prevTwo && r() < (c < 44 ? 0.26 : 0.4);
      if (two) { cracks[c][0] = cracks[c][2] = true; }
      else cracks[c][r() * 3 | 0] = true;
      prevTwo = two;
    }

    let hp = 3, score = 0, combo = 0, bestMult = 1, clean = 0, stumbles = 0, inStep = 0, perfect = 0;
    let committed = 1, queued = 1, nextCommit = 0, nextLand = 0, stumbleT = 0, endT = -1, t = 0, beat = 0;
    const steps = [];
    const lampJudged = new Array(LAMPS).fill(null);
    let shadowOff = -100, shadowA = 0, ringFlash = 0, lastJudge = '', botDir = null, botAFor = -1;

    const mult = () => 1 + 0.5 * Math.min(4, combo);
    const flickerOn = (j, b) => { const f = ((b % 1) + 1) % 1; if (f > 0.5 && f < 0.68) return true; const k = Math.floor(b * 9); return ((k * 2654435761 + j * 97) >>> 0) % 100 < 14; };
    const lampI = (j, b) => { const ty = lampType(j); return ty === 'on' ? 1 : flickerOn(j, b) ? 0.95 : 0.05; };
    function bright(c, b) {
      if (c >= DINER_COL - 3) return 1;
      let v = 0.1;
      const j0 = Math.round((c - 2) / 4);
      for (let j = j0 - 1; j <= j0 + 1; j++) { const d = Math.abs(c - lampCol(j)); v = Math.max(v, lampI(j, b) * Math.max(0, 1 - d / 3.4)); }
      return v;
    }
    const crackAlpha = v => Math.max(0, Math.min(1, (v - 0.2) / 0.35));

    function judgeLamp(j, d) {
      const ad = Math.abs(d);
      if (ad <= 0.1) { lampJudged[j] = 'perfect'; perfect++; inStep++; combo++; score += 30; pops.add('PERFECT', PSX, 120, P.amber); ctx.sfx('perfect'); ringFlash = 0.3; }
      else if (ad <= 0.2) { lampJudged[j] = 'good'; inStep++; combo++; score += 15; pops.add('IN STEP', PSX, 120, P.cream); ctx.sfx('good'); ringFlash = 0.2; }
      else { lampJudged[j] = 'miss'; loseStep(d < 0 ? 'TOO SOON' : 'TOO LATE'); }
      bestMult = Math.max(bestMult, mult());
      // Four lights in step and your shadow helps you back up.
      if (combo > 0 && combo % 4 === 0 && hp < 3) { hp++; pops.add('SECOND WIND', PSX, 108, P.lime); ctx.sfx('heal'); }
    }
    function loseStep(msg) {
      if (combo > 0) ctx.sfx('miss');
      combo = 0; lastJudge = msg; pops.add(msg, PSX, 120, P.s3);
    }

    function land(k) {
      const st = steps[k] || { to: committed };
      if (k < STEPS && cracks[k][st.to]) {
        stumbles++; hp--; stumbleT = 0.5; combo = 0;
        ctx.sfx('hurt'); ctx.shake(3); ctx.flash(0.15);
        parts.burst(PSX, LANE_Y[st.to] + 10, 10, ['#5a5a64', '#2a2a32', P.s3], 40, 0.5, 120);
        pops.add('CRACK!', PSX, 132, P.red);
        cracks[k][st.to] = 'hit';
        if (hp <= 0) endT = 0;
      } else if (k < STEPS) {
        clean++;
        score += Math.round(10 * mult());
        ctx.sfx('step');
        parts.burst(PSX + 4, LANE_Y[st.to] + 13, 2, ['#5a5048', '#3a3a44'], 12, 0.3, 40);
      }
    }

    // Where Jesus is right now, in columns and lanes.
    function where(rel) {
      const k = nextLand;
      if (k > LAST) return { col: LAST, lane: committed, moving: false };
      const st = steps[k];
      if (st && rel >= k - MOVE0) {
        const f = Math.max(0, Math.min(1, (rel - (k - MOVE0)) / (MOVE0 - MOVE1)));
        const e = f * f * (3 - 2 * f);
        return { col: k - 1 + e, lane: st.from + (st.to - st.from) * e, moving: f < 1, k };
      }
      return { col: k - 1, lane: committed, moving: false };
    }

    function finish(win) {
      return {
        win, score,
        lines: [`CLEAN STEPS ${clean}/${STEPS}`, `IN STEP ${inStep}/${LAMPS} LIGHTS`, `PERFECT ${perfect}`, `BEST SHADOW x${bestMult.toFixed(1)}`, `STUMBLES ${stumbles}`],
      };
    }

    const inst = {
      result: null,
      update(dt) {
        t += dt;
        beat = ctx.beat();
        const rel = beat - START;
        stumbleT = Math.max(0, stumbleT - dt); ringFlash = Math.max(0, ringFlash - dt);
        if (endT >= 0) {
          endT += dt;
          if (hp <= 0 && endT > 1.4 && !this.result) this.result = finish(false);
          parts.update(dt); pops.update(dt);
          return;
        }
        // Lane input: queue at most one lane away from the last committed step.
        if (I.hit('up')) { const q = Math.max(0, Math.max(committed - 1, queued - 1)); if (q !== queued) { queued = q; ctx.sfx('cursor'); } }
        if (I.hit('down')) { const q = Math.min(2, Math.min(committed + 1, queued + 1)); if (q !== queued) { queued = q; ctx.sfx('cursor'); } }
        // Commit each step as its move begins, then land it on the beat.
        while (nextCommit <= LAST && rel >= nextCommit - MOVE0) {
          steps[nextCommit] = { from: committed, to: nextCommit >= STEPS ? committed : queued };
          committed = steps[nextCommit].to; queued = committed;
          nextCommit++;
        }
        while (nextLand <= LAST && nextLand < nextCommit && rel >= nextLand) { land(nextLand); nextLand++; if (endT >= 0) break; }
        // The beat under the lights.
        if (I.hit('a')) {
          const pr = ctx.pressBeat('a') - START;
          let bj = -1, bd = 9;
          for (let j = 0; j < LAMPS; j++) { if (lampJudged[j]) continue; const d = pr - lampCol(j); if (Math.abs(d) < Math.abs(bd)) { bd = d; bj = j; } }
          if (bj >= 0 && Math.abs(bd) <= 0.5) judgeLamp(bj, bd);
          else if (rel > -1 && rel < STEPS) loseStep('OFF BEAT');
        }
        for (let j = 0; j < LAMPS; j++) if (!lampJudged[j] && rel > lampCol(j) + 0.25) { lampJudged[j] = 'miss'; loseStep('MISSED'); }
        // Your shadow keeps up only while you keep in step.
        const tgt = combo > 0 ? -11 : -110;
        shadowOff += (tgt - shadowOff) * Math.min(1, dt * (combo > 0 ? 5 : 1.2));
        shadowA += ((combo > 0 ? 0.5 + Math.min(0.2, combo * 0.04) : 0) - shadowA) * Math.min(1, dt * 3);
        parts.update(dt); pops.update(dt);
        if (beat >= totalBeats - 1.2) { endT = 0; this.result = finish(true); }
      },
      endUpdate(dt) { parts.update(dt); pops.update(dt); },
      draw(g) { drawScene(g); },
      auto() {
        if (endT >= 0) return [];
        const out = [];
        const rel = beat - START;
        // Lanes: look a few steps ahead from the committed lane and pick the first move of a safe path.
        const k = nextCommit;
        if (k < STEPS) {
          const safe = (c, l) => c >= STEPS || !cracks[c][l];
          const ok = (c, l, depth) => { if (!safe(c, l)) return false; if (depth === 0) return true; for (const d of [0, -1, 1]) { const n = l + d; if (n >= 0 && n <= 2 && ok(c + 1, n, depth - 1)) return true; } return false; };
          let want = committed;
          const slop = window.__blvdSloppy || 0;
          if (slop && (steps['s' + k] ?? (steps['s' + k] = Math.random())) < slop) { botDir = null; } else
          for (const d of [0, -1, 1]) { const n = committed + d; if (n >= 0 && n <= 2 && ok(k, n, 3)) { want = n; break; } }
          const dir = want < queued ? 'up' : want > queued ? 'down' : null;
          if (dir && botDir !== dir) { out.push(dir); botDir = dir; } else botDir = null;
        }
        // A: right on the beat at each light.
        for (let j = 0; j < LAMPS; j++) {
          if (lampJudged[j] || botAFor === j) continue;
          const L = lampCol(j);
          const jit = (window.__blvdSloppy || 0) * 0.5 * (((j * 7919) % 13) / 6.5 - 1);
          if (rel >= L - 0.011 + jit && rel < L + 0.3) { out.push('a'); botAFor = j; }
          break;
        }
        return out;
      },
    };

    // ---------------------------------------------------- drawing
    function drawScene(g) {
      const rel = beat - START;
      const pos = where(rel);
      const camX = Math.round(pos.col * COL + COL / 2 - PSX);
      // Night sky, a thin moon, the city far off.
      sky(g, 13, 100, [P.ink, P.deep, '#141a3a', P.navy, '#2a2a5a']);
      stars(g, t, { n: 50, seed: 9, y0: 14, y1: 70 });
      ellipse(g, 206, 34, 9, 9, '#e8e4cc'); ellipse(g, 210, 31, 8, 8, P.deep);
      drawStrip(g, skyline(41, 50, '#121026', '#7a5a30', { tall: 1.2 }), camX * 0.12, 62);
      drawStrip(g, skyline(43, 34, '#0c0a18', P.sodium, { spires: false }), camX * 0.25, 82);
      // Storefronts, then their neon.
      const fx = camX * 0.6;
      drawStrip(g, FACADE(), fx, 68);
      for (const s of SIGNS) {
        let sx = ((s.x - fx) % 512 + 512) % 512;
        for (const xx of [sx, sx - 512]) {
          if (xx < -80 || xx > W + 10) continue;
          const on = s.f === 0 || (s.f === 1 ? Math.sin(t * 7 + s.x) > -0.6 : ((t * 5 + s.x) | 0) % 7 !== 0);
          const w = measure(s.s) + 6;
          rect(g, xx - 3, 68 + s.y - 3, w, 13, P.ink);
          text(g, s.s, xx, 68 + s.y, on ? s.c : mix(s.c, P.ink, 0.75), on ? { outline: mix(s.c, P.ink, 0.65) } : {});
        }
      }
      // The diner at the end of the road.
      const dx = DINER_COL * COL - camX - 40;
      if (dx < W + 10) {
        g.drawImage(DINER(), dx, 64);
        const on = Math.sin(t * 3) > -0.8;
        text(g, 'DINER', dx + 56, 66, on ? P.red : P.blood, { align: 'center', outline: on ? '#5a0a10' : P.ink });
        text(g, 'OPEN', dx + 94, 120, P.neonG, { align: 'center', outline: '#0a3a1a' });
      }
      // Lamp posts and their light.
      const cone = CONE();
      const c0 = Math.floor(camX / COL) - 2, c1 = c0 + Math.ceil(W / COL) + 4;
      for (let j = Math.floor((c0 - 2) / 4) - 1; j <= Math.ceil((c1 - 2) / 4) + 1; j++) {
        if (j < -2 || j > LAMPS + 1) continue;
        const lx = lampCol(j) * COL + COL / 2 - camX;
        const I0 = lampI(j, beat);
        rect(g, lx - 12, 92, 3, 72, '#1a1a22'); rect(g, lx - 12, 92, 1, 72, '#4a4a58'); rect(g, lx - 10, 92, 1, 72, '#0a0a10'); rect(g, lx - 14, 160, 7, 4, '#1a1a22');
        rect(g, lx - 12, 88, 8, 2, '#1a1a22'); rect(g, lx - 6, 86, 12, 4, '#24242e');
        rect(g, lx - 5, 90, 10, 1, I0 > 0.5 ? '#fff0c0' : '#3a3a30');
        if (I0 > 0.5) {
          g.globalAlpha = 0.75 * I0; g.drawImage(cone, Math.round(lx - 48), 90); g.globalAlpha = 1;
          ellipse(g, lx, 91, 7, 3, mix(P.sodium, P.ink, 0.4)); ellipse(g, lx, 90, 5, 2, P.amber); rect(g, lx - 3, 90, 6, 1, P.white);
        }
        // Which lights still want a beat: a small amber tick on the post.
        if (j >= 0 && j < LAMPS && !lampJudged[j]) rect(g, lx - 12, 118, 3, 2, P.amber);
        else if (j >= 0 && j < LAMPS) rect(g, lx - 12, 118, 3, 2, lampJudged[j] === 'miss' ? P.blood : P.lime);
      }
      // Sidewalk slabs, lit by whatever light reaches them.
      for (let c = c0; c <= c1; c++) {
        const sx = c * COL - camX;
        const v = c < -6 ? 0.3 : bright(c, beat), lv = Math.max(0, Math.min(7, Math.round(v * 7)));
        for (let l = 0; l < 3; l++) {
          g.drawImage(slab(lv, ((c * 7 + l * 3) % 6 + 6) % 6), sx, LANE_Y[l]);
          const ck = c >= 0 && c < cracks.length ? cracks[c][l] : false;
          if (ck) {
            const a = ck === 'hit' ? 1 : crackAlpha(v);
            if (a > 0.02) { g.globalAlpha = a; g.drawImage(crackImg(cv[c][l]), sx, LANE_Y[l]); g.globalAlpha = 1; }
            if (ck === 'hit') rect(g, sx + 10, LANE_Y[l] + 6, 4, 3, '#050508');
          }
        }
      }
      // Curb and the empty street.
      rect(g, 0, 212, W, 3, '#5f5f6b'); rect(g, 0, 212, W, 1, '#8a8a96');
      rect(g, 0, 215, W, 9, P.asph0);
      for (let x = -((camX * 1) % 40); x < W; x += 40) rect(g, x, 220, 18, 1, '#4a4030');
      // Where the next step lands.
      if (nextCommit < STEPS && nextCommit === nextLand && endT < 0 && rel > -2) {
        const nx = nextCommit * COL - camX, ny = LANE_Y[queued];
        const a = 0.55 + 0.35 * Math.sin(t * 10);
        g.globalAlpha = a;
        rect(g, nx + 1, ny + 1, COL - 2, 1, P.cream); rect(g, nx + 1, ny + SLAB_H - 2, COL - 2, 1, P.cream);
        rect(g, nx + 1, ny + 1, 1, SLAB_H - 2, P.cream); rect(g, nx + COL - 2, ny + 1, 1, SLAB_H - 2, P.cream);
        g.globalAlpha = 1;
      }
      // The shadow, then Jesus.
      const ly = LANE_Y[0] + pos.lane * SLAB_H + 13;
      const stepF = pos.moving ? ((pos.k | 0) % 2 ? 1 : 3) : 0;
      const pose = hpPose();
      const img = pose ? jesus.pose(pose, 'right') : jesus.frame('right', stepF);
      if (shadowA > 0.02) {
        g.globalAlpha = shadowA;
        g.drawImage(flat(img, '#050510'), Math.round(PSX - 8 + shadowOff), Math.round(ly - img.height + 3));
        g.globalAlpha = 1;
      }
      drawPerson(g, jesus, PSX + (stumbleT > 0 ? Math.round(Math.sin(t * 60) * 2) : 0), ly, 'right', stepF, { pose });
      // Timing ring: closes on the beat under each light.
      for (let j = 0; j < LAMPS; j++) {
        if (lampJudged[j]) continue;
        const d = lampCol(j) - rel;
        if (d > 1.5 || d < -0.25) break;
        const rr = Math.max(5, 5 + d * 22);
        ringFlashDraw(g, PSX, ly - 30, rr, d);
        break;
      }
      if (ringFlash > 0) { g.globalAlpha = ringFlash / 0.3; ellipse(g, PSX, ly - 30, 7, 7, P.amber); g.globalAlpha = 1; }
      parts.draw(g); pops.draw(g);

      // HUD.
      topBar(g, 'STEP ON A CRACK', score);
      hearts(g, hp, 3, 4, 17);
      const m = mult();
      if (m > 1) text(g, `SHADOW x${m.toFixed(1)}`, W / 2, 17, m >= 3 ? P.amber : P.cream, { align: 'center', shadow: P.ink });
      beatLamp(g, 244, 21, beat, P.sodium);
      const left = Math.max(0, STEPS - Math.max(0, nextLand));
      text(g, `${left} TO GO`, 234, 17, P.s3, { align: 'right', shadow: P.ink });
      // The opening.
      if (rel < -2.5 && endT < 0) {
        const a = Math.min(1, (-2.5 - rel) / 1.5);
        g.globalAlpha = a;
        win(g, 24, 30, 208, 54);
        text(g, 'THE BOULEVARD, 3 A.M. NOBODY ELSE.', W / 2, 38, P.white, { align: 'center' });
        text(g, 'JUST YOU AND YOUR SHADOW.', W / 2, 48, P.s4, { align: 'center' });
        text(g, '▲▼ CHANGE LANE   DON\'T STEP ON A CRACK', W / 2, 62, P.amber, { align: 'center' });
        text(g, 'Ⓐ ON THE BEAT UNDER EVERY LIGHT', W / 2, 72, P.amber, { align: 'center' });
        g.globalAlpha = 1;
      } else if (rel < 0 && rel >= -2.5 && endT < 0) {
        const n = Math.ceil(-rel);
        text(g, n > 0 ? String(n) : 'WALK', W / 2, 44, P.cream, { align: 'center', scale: 2, shadow: P.ink });
      }
      if (hp <= 0) banner(g, 'YOU SIT ON THE CURB', 50, P.s4, P.ink);
      else if (endT >= 0) banner(g, 'MADE IT TO MORNING', 50, P.amber);
    }
    function hpPose() { if (hp <= 0 && endT >= 0) return 'sit'; if (stumbleT > 0) return 'hurt'; return null; }
    function ringFlashDraw(g, x, y, rr, d) {
      const col = Math.abs(d) < 0.12 ? P.white : P.amber;
      const n = Math.max(12, rr * 3 | 0);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; px(g, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, col); }
    }

    return inst;
  },
};
