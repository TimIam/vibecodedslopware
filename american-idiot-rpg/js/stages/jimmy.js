// ST. JIMMY / CATCH THE SAINT: a 190 BPM chase. St. Jimmy legs it through the back alleys and
// over the rooftops, and you are right behind him. Ⓐ jumps (hold it to clear the tall stuff),
// ▼ slides under pipes, signs and washing lines. Every obstacle sits on a beat, and a spray-
// painted arrow on the ground marks the moment to move: hit it on the beat for a PERFECT.
// Clean clears close the gap, crashes open it again. Catch him before the song runs out.
import { W, H, P, rect, px, line, ellipse, ring, poly, sky, stars, skyline, drawStrip, mix, bake, rng as mkrng, ditherRect, win } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, Pops, Particles, banner, beatLamp } from '../hud.js';
import { person, drawPerson } from '../sprites.js';

const PXB = 48;                     // world pixels per beat (152 px/s at 190 BPM)
const PX = 64;                      // the hero's screen x
const GY_ALLEY = 198, GY_ROOF = 184;
const V0 = 250, GRAV = 820, HOLD_T = 0.2, HOLD_G = 0.4;
const START = 98, CLEAN = 2.5, PERF = 1.0, HIT = 1.5, PERFECT_WIN = 0.2;
const INTRO_END = 12, ROOF_AT = 104, END_BEAT = 214;
const LEAD = { jump: 0.95, high: 1.3, slide: 0.75, gap: 0.95 };
const TAUNTS = ['Too slow!', 'Keep up, suburb kid!', 'Over here!', 'You run like a mall cop!', 'Come on, Jingletown!', 'Is that all you got?', 'Catch me and I\'m yours!'];

// ----------------------------------------------------------------- the song
// Frantic A-major punk: eighth-note downstrokes, snare rolls into every chorus, a stop-time
// bridge, then the last chorus jumps up a whole step.
const LEAD_A = "1' . 1' . 7 . 5 . 6 . 5 . 3 . 5 . | 6 . 6 . 5 . 3 . 2 - - - 3 . . . | 1' . 1' . 7 . 5 . 6 . 5 . 3 . 1 . | 2 . 3 . 5 . 3 . 1 - - - - . . .";
const LEAD_B = "5 - - - 5 - 6 - 5 - - - 3 - 1 - | 4 - - - 4 - 5 - 6 - 5 - 4 - 3 - | 5 - - - 5 - 6 - 1' - - - 2' - 1' - | 6 - 5 - 3 - 2 - 1 - - - - - - -";
const ROLL8 = '....x.......x...'.repeat(7) + '....x...xxxxxxxx';
const music = {
  title: 'Catch the Saint', bpm: 190, key: 'A', mode: 'major',
  ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP' }, oct: { lead: 5, lead2: 4, bass: 2 }, vol: { lead2: 0.75, lead: 0.9 },
  parts: {
    in: {
      chords: '1 1', gtr: 'm.m.m.m.m.m.m.m.', bass: 'R.R.R.R.R.R.R.R.',
      drums: { S: 'x.......x.......x...x...x.x.xxxx', y: '..............................x.' },
    },
    A: {
      chords: '1 5 4 5 1 5 4 1', gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.',
      drums: { B: 'x.......x.x.....', S: ROLL8, h: 'x.x.x.x.x.x.x.x.', y: 'x' + '.'.repeat(127) },
      lead: LEAD_A + ' | ' + LEAD_A,
    },
    B: {
      chords: '4 5 1 6 4 5 1 1', gtr: 'X.x.x.x.X.x.x.x.', bass: 'R.R.R.R.R.R.R.R.',
      drums: { B: 'x...x...x...x...', S: ROLL8, o: 'x.x.x.x.x.x.x.x.', y: ('x' + '.'.repeat(31)).repeat(4) },
      lead: LEAD_B + ' | ' + LEAD_B,
      lead2: '1 - - - - - - - - - - - - - - - | 2 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 1 - - - - - - - - - - - - - - - | 1 - - - - - - - - - - - - - - - | 2 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 3 - - - - - - - 5 - - - - - - -',
    },
    C: {
      chords: '6 4 5 5', gtr: 'X-----..X-----..', bass: 'R-----..R-----..',
      drums: { B: 'x.......x.......', S: 'x.......x.......'.repeat(3) + 'x.x.x.x.xxxxxxxx', y: 'x.......x.......' },
      lead2: "6 - - - - - - - 5 - - - - - - - | 4 - - - - - - - 6 - - - - - - - | 5 - - - - - - - 7 - - - - - - - | 2' - - - - - - - - - - - - - - -",
    },
    B2: {
      chords: '4 5 1 6 4 5 1 1', tr: 2, gtr: 'X.x.x.x.X.x.x.x.', bass: 'R.R.R.R.R.R.R.R.',
      drums: { B: 'x...x...x...x...', S: ROLL8, o: 'x.x.x.x.x.x.x.x.', y: ('x' + '.'.repeat(31)).repeat(4) },
      lead: LEAD_B + ' | ' + LEAD_B,
      lead2: '1 - - - - - - - - - - - - - - - | 2 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 1 - - - - - - - - - - - - - - - | 1 - - - - - - - - - - - - - - - | 2 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 3 - - - - - - - 5 - - - - - - -',
    },
  },
  order: ['in', 'A', 'B', 'A', 'B', 'C', 'B', 'B2'], loop: 1,
};

// ----------------------------------------------------------------- obstacles
// kind -> { act, w, h (ground) or clear (overhead: bottom edge above ground), roof }
const KIND = {
  trash: { act: 'jump', w: 12, h: 15 },
  boxes: { act: 'jump', w: 18, h: 18 },
  dumpster: { act: 'jump', w: 28, h: 20 },
  fence: { act: 'high', w: 8, h: 46 },
  pipe: { act: 'slide', w: 30, clear: 13 },
  sign: { act: 'slide', w: 26, clear: 13 },
  ac: { act: 'jump', w: 22, h: 16, roof: true },
  vent: { act: 'jump', w: 12, h: 12, roof: true },
  chimney: { act: 'high', w: 14, h: 46, roof: true },
  line: { act: 'slide', w: 34, clear: 13, roof: true },
  gap: { act: 'gap', w: 48, roof: true },
};
function section(b) { return b < 8 ? 'in' : b < 40 ? 'A' : b < 72 ? 'B' : b < 104 ? 'A' : b < 136 ? 'B' : b < 152 ? 'C' : 'B'; }
function schedule(r) {
  const list = [];
  let T = INTRO_END;
  const pick = a => a[(r() * a.length) | 0];
  let last = '';
  while (T < END_BEAT - 6) {
    if (T >= ROOF_AT - 6 && T < ROOF_AT + 4) { T = ROOF_AT + 4; continue; }
    const roof = T >= ROOF_AT, sec = section(T);
    let pool;
    if (!roof) pool = sec === 'A' ? ['trash', 'boxes', 'dumpster', 'pipe', 'sign', 'trash'] : ['dumpster', 'fence', 'pipe', 'boxes', 'sign', 'fence'];
    else pool = sec === 'C' ? ['gap', 'chimney', 'gap', 'line'] : ['ac', 'vent', 'line', 'gap', 'chimney', 'ac'];
    let k = pick(pool);
    if (k === last && r() < 0.7) k = pick(pool);
    last = k;
    const def = KIND[k];
    list.push({ T, kind: k, act: def.act, w: def.w, h: def.h || 0, clear: def.clear || 0, lead: LEAD[def.act], botOff: (r() - 0.5) * 0.6 });
    const gaps = sec === 'A' ? [4, 4, 4, 6] : sec === 'C' ? [4, 4] : [4, 3, 4, 4, 5];
    T += pick(gaps);
  }
  return list;
}

// ----------------------------------------------------------------- scenery
const SKY = () => bake('jimmy:sky', W, 120, g => sky(g, 0, 120, [P.ink, P.deep, P.navy, '#3a2a5a', '#6a3050']));
const FAR = () => skyline(611, 60, '#1a1426', '#e0a92e', { tall: 1 });
const NEAR = () => skyline(612, 90, '#100c18', '#ffc44d', { tall: 1, spires: false });
// The alley wall: 192px of brick, windows, a fire escape and a drainpipe.
const WALL = () => bake('jimmy:wall', 192, 150, g => {
  const r = mkrng(31);
  rect(g, 0, 0, 192, 150, '#2a1418');
  for (let y = 0; y < 150; y += 5) for (let x = -(y / 5 % 2) * 6; x < 192; x += 12) rect(g, x + 1, y + 1, 10, 3, r() < 0.15 ? '#4e2420' : r() < 0.5 ? '#5a2a24' : '#542824');
  // Windows: two columns.
  for (const wx of [18, 116]) for (let wy = 12; wy < 120; wy += 36) {
    rect(g, wx - 2, wy - 2, 30, 24, '#1a0c0e');
    const lit = r() < 0.35;
    rect(g, wx, wy, 26, 20, lit ? '#e0a050' : '#141428');
    rect(g, wx + 12, wy, 2, 20, '#1a0c0e'); rect(g, wx, wy + 9, 26, 2, '#1a0c0e');
    if (lit) { rect(g, wx + 2, wy + 2, 4, 6, '#ffd890'); }
    rect(g, wx - 3, wy + 22, 32, 2, '#3a2024');
  }
  // Fire escape: platforms and a zigzag stair.
  const fx = 60;
  for (let py = 34; py < 140; py += 36) {
    rect(g, fx - 4, py, 52, 2, '#0e0e14'); for (let x = fx - 4; x < fx + 48; x += 4) rect(g, x, py - 8, 1, 8, '#0e0e14');
    rect(g, fx - 4, py - 8, 52, 1, '#0e0e14');
    for (let s = 0; s < 34; s += 3) rect(g, fx + 6 + s, py + 2 + s, 6, 1, '#16161e');
    line(g, fx + 6, py + 2, fx + 40, py + 36, '#0e0e14');
  }
  // Drainpipe.
  rect(g, 176, 0, 4, 150, '#3a3a44'); rect(g, 176, 0, 1, 150, '#5a5a66');
  for (let y = 20; y < 150; y += 40) rect(g, 175, y, 6, 2, '#24242c');
  // Graffiti tags.
  const tags = [[90, 118, P.magenta], [140, 96, P.cyan], [6, 132, P.lime]];
  for (const [tx, ty, c] of tags) { for (let i = 0; i < 14; i++) { const a = i * 0.9; px(g, tx + i * 1.5, ty + Math.sin(a) * 3, c); px(g, tx + i * 1.5, ty + 1 + Math.sin(a) * 3, c); } }
});
const ROOFS = () => bake('jimmy:roofs', 256, 60, g => {
  // Distant rooftops with water towers.
  const r = mkrng(73);
  let x = 0;
  while (x < 256) { const w = 20 + (r() * 40 | 0), h = 10 + (r() * 30 | 0); rect(g, x, 60 - h, w, h, '#15121f'); if (r() < 0.35) { const tx = x + 6; rect(g, tx, 60 - h - 14, 12, 10, '#1d1828'); poly(g, [[tx - 1, 60 - h - 14], [tx + 6, 60 - h - 20], [tx + 13, 60 - h - 14]], '#1d1828'); rect(g, tx + 1, 60 - h - 4, 1, 4, '#1d1828'); rect(g, tx + 10, 60 - h - 4, 1, 4, '#1d1828'); } x += w + 2; }
});

function drawObstacle(g, o, ox, gy, t) {
  const x = Math.round(ox - o.w / 2);
  const k = o.kind;
  const knocked = o.state === 'hit' ? Math.min(1, (t - o.hitT) * 3) : 0;
  if (knocked && k !== 'gap') { g.save(); g.translate(Math.round(ox), gy); g.rotate(knocked * 0.6); g.translate(-Math.round(ox), -gy - knocked * 6); }
  if (k === 'trash') {
    rect(g, x, gy - 15, 12, 15, P.ink); rect(g, x + 1, gy - 14, 10, 13, '#6a6a74'); rect(g, x + 1, gy - 14, 2, 13, '#9a98a0');
    for (let y = gy - 11; y < gy - 1; y += 3) rect(g, x + 1, y, 10, 1, '#4a4a54');
    rect(g, x - 1, gy - 17, 14, 3, P.ink); rect(g, x, gy - 16, 12, 1, '#9a98a0'); rect(g, x + 5, gy - 19, 2, 2, P.ink);
  } else if (k === 'boxes') {
    rect(g, x, gy - 18, 18, 18, P.ink); rect(g, x + 1, gy - 9, 16, 8, '#a8703f'); rect(g, x + 3, gy - 17, 12, 8, '#d9a66b');
    rect(g, x + 1, gy - 6, 16, 1, '#7a4a2c'); rect(g, x + 3, gy - 14, 12, 1, '#a8703f'); rect(g, x + 8, gy - 17, 2, 8, '#a8703f');
  } else if (k === 'dumpster') {
    rect(g, x, gy - 20, 28, 20, P.ink); rect(g, x + 1, gy - 18, 26, 16, '#2f6a3a'); rect(g, x + 1, gy - 18, 26, 2, '#4c9a3a');
    rect(g, x - 1, gy - 21, 30, 3, '#1f4a2a'); rect(g, x + 4, gy - 13, 20, 1, '#1f4a2a'); rect(g, x + 4, gy - 8, 20, 1, '#1f4a2a');
    rect(g, x + 2, gy - 2, 3, 2, P.ink); rect(g, x + 23, gy - 2, 3, 2, P.ink);
  } else if (k === 'fence') {
    rect(g, x - 1, gy - 46, 10, 46, P.ink);
    for (let y = gy - 45; y < gy; y += 3) for (let i = 0; i < 8; i += 3) px(g, x + i + (y % 2), y, '#9a98a0');
    rect(g, x, gy - 46, 8, 2, '#c4c2c4'); rect(g, x + 3, gy - 46, 2, 46, '#6a6a74');
    for (let i = 0; i < 8; i += 2) px(g, x + i, gy - 48 - (i % 4 === 0 ? 1 : 0), '#c4c2c4');
  } else if (k === 'pipe') {
    const by = gy - o.clear;
    rect(g, x, by - 6, o.w, 6, P.ink); rect(g, x, by - 5, o.w, 4, '#6a5a4a'); rect(g, x, by - 5, o.w, 1, '#a8906a');
    rect(g, x + 4, 13, 3, by - 18, '#3a3440'); rect(g, x + o.w - 7, 13, 3, by - 18, '#3a3440');
    for (let i = 0; i < 3; i++) px(g, x + 8 + i * 7, by + 1 + ((t * 6 + i) % 3 | 0) * 3, P.cyan);
  } else if (k === 'sign') {
    const by = gy - o.clear;
    rect(g, x + 12, 13, 2, by - 24, '#2a2a32');
    rect(g, x - 1, by - 14, o.w + 2, 14, P.ink); rect(g, x, by - 13, o.w, 12, '#7a0e18');
    const on = Math.sin(t * 8 + ox) > -0.6;
    text(g, 'BAR', ox, by - 10, on ? '#ff8fb0' : '#5a2a3a', { align: 'center' });
  } else if (k === 'ac') {
    rect(g, x, gy - 16, 22, 16, P.ink); rect(g, x + 1, gy - 15, 20, 14, '#6a6a74'); rect(g, x + 1, gy - 15, 20, 1, '#9a98a0');
    ring(g, x + 7, gy - 8, 5, '#3a3a44'); for (let y = gy - 13; y < gy - 2; y += 2) rect(g, x + 14, y, 6, 1, '#3a3a44');
  } else if (k === 'vent') {
    rect(g, x, gy - 12, 12, 12, P.ink); rect(g, x + 1, gy - 11, 10, 11, '#4a4a58'); rect(g, x - 1, gy - 13, 14, 3, '#6a6a74');
  } else if (k === 'chimney') {
    rect(g, x, gy - 46, 14, 46, P.ink); rect(g, x + 1, gy - 44, 12, 44, '#6a2a24');
    for (let y = gy - 44; y < gy; y += 4) rect(g, x + 1, y, 12, 1, '#3a1814');
    rect(g, x - 1, gy - 47, 16, 4, '#4a4a58');
    for (let i = 0; i < 4; i++) { const sy = gy - 50 - i * 5 - ((t * 10) % 5); ellipse(g, ox + Math.sin(t * 2 + i) * 2, sy, 2 + i * 0.6, 2, mix('#5f5f6b', '#16141f', i / 4)); }
  } else if (k === 'line') {
    const by = gy - o.clear;
    rect(g, x - 2, by - 30, 2, 30 + o.clear, '#3a3440'); rect(g, x + o.w, by - 30, 2, 30 + o.clear, '#3a3440');
    for (let i = 0; i <= o.w; i++) px(g, x + i, by - 12 + Math.round(Math.sin(i / o.w * Math.PI) * 3), '#c4c2c4');
    const cl = [[2, '#e3202e', 7], [11, '#4fc8e0', 9], [22, '#f6ecd2', 6]];
    for (const [cx, c, h] of cl) { const yy = by - 11 + Math.round(Math.sin((cx + 4) / o.w * Math.PI) * 3); rect(g, x + cx - 1, yy, 9, h + 2, P.ink); rect(g, x + cx, yy + 1, 7, h, c); }
  }
  if (knocked && k !== 'gap') g.restore();
}

// Spray-painted arrows on the ground say when to move.
function drawMark(g, o, mx, gy) {
  if (mx < -8 || mx > W + 8 || o.state) return;
  const col = o.act === 'slide' ? P.cyan : o.act === 'high' ? P.amber : P.red;
  const s = o.act === 'slide' ? '↓' : o.act === 'high' ? '↑↑' : '↑';
  g.globalAlpha = 0.85;
  text(g, s, mx, gy + 4, col, { align: 'center', outline: P.ink });
  rect(g, Math.round(mx) - 4, gy + 12, 9, 1, col);
  g.globalAlpha = 1;
}

const JESUS = person('jesus'), JIMMY = person('jimmy');

export default {
  id: 'jimmy', track: 6, name: 'St. Jimmy', title: 'Catch the Saint',
  blurb: 'A blur in a leather jacket just stole your bus ticket and took off laughing. He runs like the city owes him money. Run him down before the song ends.',
  how: ['Ⓐ JUMP', 'HOLD Ⓐ HIGH JUMP', '▼ SLIDE', 'MOVE ON THE ARROWS'],
  par: [0, 5000, 7600, 9600],
  exp: 150,
  music,
  restartSong: true,
  make(ctx) {
    const c = ctx.song;
    const obs = schedule(ctx.rng);
    let t = 0, phase = 'play', pt = 0, dist = START, score = 0;
    let y = 0, vy = 0, air = false, holdT = 0, slideT = 0, sliding = false, stun = 0, inv = 0, jumpBuf = 0;
    let clean = 0, perfect = 0, hits = 0, caughtAt = 0, roofFlash = 0, wasRoof = false;
    let taunt = null, tauntT = 0, nextTaunt = 6;
    let jy = 0, jvy = 0, jSlide = 0, jJumpFor = null, jSlideFor = null;
    let scroll = 0, endScroll = 0;
    const pops = Pops(), parts = Particles();
    const gyAt = b => b >= ROOF_AT ? GY_ROOF : GY_ALLEY;
    const say = (s, d = 1.4) => { taunt = s; tauntT = d; };

    const oxOf = (o, b) => PX + (o.T + o.lead - b) * PXB;
    const xOf = o => PX + (o.T + o.lead) * PXB - scroll;
    const jx = () => PX + 14 + Math.max(0, dist) / START * 150;

    function claim(act, pb) {
      let best = null, bd = 0.75;
      for (const o of obs) {
        if (o.state || o.press != null) continue;
        const ok = act === 'slide' ? o.act === 'slide' : o.act !== 'slide';
        if (!ok) continue;
        const d = Math.abs(o.T - pb);
        if (d < bd) { bd = d; best = o; }
        if (o.T > pb + 1) break;
      }
      if (best) best.press = pb;
    }
    function jump(pb, buffered = false) { vy = -V0; air = true; holdT = 0; sliding = false; slideT = 0; ctx.sfx('jump'); if (!buffered) claim('jump', pb); }
    function hit(o, why) {
      o.state = 'hit'; o.hitT = t;
      hits++; dist += HIT; score = Math.max(0, score - 50);
      stun = 0.45; inv = 0.9; sliding = false; slideT = 0;
      ctx.sfx('hurt'); ctx.shake(4);
      pops.add(why, PX, gyAt(ctx.beat()) - 40, P.red);
      parts.burst(PX + 6, gyAt(ctx.beat()) - 10, 10, [P.s3, P.s4, P.amber], 70, 0.5, 200);
      if (Math.random() < 0.6) say(['Ha! Watch your feet!', 'Ouch! That looked fun.', 'Smooth, real smooth.'][(Math.random() * 3) | 0], 1.1);
    }

    return {
      result: null,
      get debug() { return { obs, dist, air, sliding, phase }; },
      update(dt) {
        t += dt; pt += dt;
        const b = ctx.beat();
        pops.update(dt); parts.update(dt);
        roofFlash = Math.max(0, roofFlash - dt);
        if (tauntT > 0) tauntT -= dt;
        const roof = b >= ROOF_AT;
        if (roof && !wasRoof) { wasRoof = true; roofFlash = 1.4; ctx.flash(0.5); ctx.sfx('whoosh'); y = 0; vy = 0; air = false; }
        const gy = gyAt(b);
        if (phase === 'play') {
          scroll = b * PXB;
          const I = ctx.I;
          stun = Math.max(0, stun - dt); inv = Math.max(0, inv - dt); jumpBuf = Math.max(0, jumpBuf - dt);
          if (stun <= 0) {
            if (I.hit('a')) { if (!air) jump(ctx.pressBeat('a')); else { jumpBuf = 0.12; claim('jump', ctx.pressBeat('a')); } }
            if (I.hit('down') && !air) { sliding = true; slideT = 0; ctx.sfx('whoosh', 0.5); claim('slide', ctx.pressBeat('down')); }
          }
          if (sliding) { slideT += dt; if (slideT > 0.9 || (slideT > 0.45 && !I.down('down'))) sliding = false; }
          if (air) {
            let gr = GRAV;
            if (I.down('a') && vy < 0 && holdT < HOLD_T) { gr *= HOLD_G; holdT += dt; }
            vy += gr * dt; y -= vy * dt;
            if (y <= 0) { y = 0; vy = 0; air = false; if (jumpBuf > 0 && stun <= 0) jump(ctx.beat(), true); else ctx.sfx('step'); }
          }
          // Obstacles.
          const ph = sliding ? 9 : 22;
          const top = gy - y - ph, bottom = gy - y;
          for (const o of obs) {
            if (o.state) continue;
            const ox = oxOf(o, b);
            if (ox - o.w / 2 > PX + 10) break;
            const l = ox - o.w / 2 + 2, r = ox + o.w / 2 - 2;
            if (o.act === 'gap') {
              if (!air && PX > l + 2 && PX < r - 2 && inv <= 0) { hit(o, 'FELL!'); y = 0; continue; }
            } else if (PX + 4 > l && PX - 4 < r && inv <= 0) {
              if (o.act === 'slide') { if (top < gy - o.clear) { hit(o, 'CLONK!'); continue; } }
              else if (bottom > gy - o.h + 1) { hit(o, 'CRASH!'); continue; }
            }
            if (ox + o.w / 2 < PX - 6) {
              o.state = 'clear'; clean++;
              const pf = o.press != null && Math.abs(o.press - o.T) <= PERFECT_WIN;
              dist -= CLEAN + (pf ? PERF : 0);
              score += 100 + (pf ? 150 : 0);
              if (pf) { perfect++; pops.add('PERFECT', PX + 4, gy - 44, P.amber); ctx.sfx('good'); }
              else pops.add('CLEAR', PX + 4, gy - 44, P.lime, 0.5);
            }
          }
          // He tires: you gain a little every beat, and a lot more late in the song if you are far behind.
          if (b > INTRO_END - 4) dist -= (b > 120 && dist > 25 ? 0.5 : 0.12) * dt / c.beatDur;
          // Jimmy does it all perfectly, of course.
          const JX = jx();
          for (const o of obs) {
            const ox = oxOf(o, b) - (JX - PX);
            const tb = (ox - PX) / PXB; // beats until it reaches him, shifted to his spot
            if (tb < 0 || tb > 2) continue;
            if (o.act === 'slide' && jSlideFor !== o && tb <= o.lead) { jSlideFor = o; jSlide = 0.5; }
            if (o.act !== 'slide' && jJumpFor !== o && tb <= o.lead && jy === 0) { jJumpFor = o; jvy = -(o.act === 'high' ? 330 : V0); }
          }
          if (jvy !== 0 || jy > 0) { jvy += GRAV * dt; jy -= jvy * dt; if (jy <= 0) { jy = 0; jvy = 0; } }
          jSlide = Math.max(0, jSlide - dt);
          if (b > nextTaunt && b > INTRO_END - 6) { nextTaunt = b + 18 + Math.random() * 14; say(TAUNTS[(Math.random() * TAUNTS.length) | 0]); }
          if (dist <= 0) {
            dist = 0; phase = 'caught'; pt = 0; caughtAt = b; endScroll = scroll;
            score += Math.max(0, Math.round((END_BEAT - b) * 25)) + (hits === 0 ? 1000 : 0);
            ctx.sfx('crowd'); ctx.flash(0.4); say('Ha! Took you long enough.', 3);
            y = 0; vy = 0; air = false; sliding = false;
          } else if (b >= END_BEAT) { phase = 'lost'; pt = 0; endScroll = scroll; say('Later, suburb kid!', 2); ctx.sfx('lose'); }
        } else if (phase === 'caught') {
          scroll = endScroll + PXB * 3 * (1 - Math.exp(-pt * 1.6)) / 1.6;
          if (pt > 1.6 && pt - dt <= 1.6) { ctx.sfx('chord', 1.2); parts.burst(PX + 10, gy - 16, 18, [P.amber, P.cream, P.white], 60, 0.7, 30); ctx.flash(0.5); }
          if (pt > 3.6 && !this.result) {
            const sec = Math.round((END_BEAT - caughtAt) * c.beatDur);
            this.result = { win: true, score, lines: [`CAUGHT HIM WITH ${sec}s TO SPARE`, `CLEAN ${clean}   PERFECT ${perfect}`, `CRASHES ${hits}`, hits === 0 ? 'NOT A SCRATCH ON YOU' : 'ST. JIMMY IS IMPRESSED'] };
          }
        } else if (phase === 'lost') {
          scroll = endScroll + pt * PXB * 2;
          if (pt > 2.4 && !this.result) this.result = { win: false, score, lines: ['HE GOT AWAY', `STILL ${Math.ceil(dist)}m AHEAD`, `CLEAN ${clean}   CRASHES ${hits}`] };
        }
      },
      auto() {
        if (phase !== 'play' || stun > 0) return [];
        const b = ctx.beat(), fr = 1 / 60 / c.beatDur;
        for (const o of obs) {
          if (o.state) continue;
          const at = o.T + o.botOff;
          if (o.act === 'slide') {
            if (b >= at - fr * 0.5 && b < o.T + o.lead + 0.8) return air ? [] : ['down'];
            return [];
          }
          if (b >= at - fr * 0.5 && b < at + (o.act === 'high' ? 0.75 : 0.08)) return ['a'];
          if (air && o.act === 'high' && vy < 0) return ['a'];
          return [];
        }
        return [];
      },
      draw(g) {
        const b = ctx.beat();
        const roof = b >= ROOF_AT;
        const gy = gyAt(b);
        // Sky and parallax.
        g.drawImage(SKY(), 0, 13);
        stars(g, t, { n: 40, seed: 61, y0: 14, y1: 80, drift: scroll * 0.05 });
        ellipse(g, 206, 34, 8, 8, '#e8e2c8'); ellipse(g, 209, 32, 7, 7, '#1e1a32');
        drawStrip(g, FAR(), scroll * 0.12, roof ? 70 : 52);
        if (!roof) {
          drawStrip(g, NEAR(), scroll * 0.25, 40);
          const wall = WALL(), off = ((scroll * 0.6) % 192 + 192) % 192;
          for (let x = -off; x < W; x += 192) g.drawImage(wall, Math.round(x), 40);
          // Alley floor.
          rect(g, 0, 188, W, H - 188, '#1c1b24'); rect(g, 0, 188, W, 1, '#3a3848');
          const r = ((scroll) % 64 + 64) % 64;
          for (let x = -r; x < W; x += 64) { rect(g, Math.round(x) + 6, 205, 22, 1, '#2a2834'); ellipse(g, Math.round(x) + 44, 214, 10, 2, '#24304a'); px(g, Math.round(x) + 40, 213, '#4a6a9a'); }
        } else {
          rect(g, 0, 133, W, GY_ROOF - 133, '#120e1c');
          drawStrip(g, NEAR(), scroll * 0.3, 74);
          const rf = ROOFS(), off2 = ((scroll * 0.5) % 256 + 256) % 256;
          for (let x = -off2; x < W; x += 256) g.drawImage(rf, Math.round(x), 112);
          // Roof surface with gaps cut out.
          rect(g, 0, GY_ROOF - 2, W, H - GY_ROOF + 2, '#2c2a36'); rect(g, 0, GY_ROOF - 2, W, 2, '#5a5868');
          const r = ((scroll) % 40 + 40) % 40;
          for (let x = -r; x < W; x += 40) rect(g, Math.round(x), GY_ROOF + 6, 1, H - GY_ROOF - 6, '#24222e');
          for (const o of obs) {
            if (o.act !== 'gap') continue;
            const ox = xOf(o);
            if (ox + o.w < -4 || ox - o.w > W + 4) continue;
            const x0 = Math.round(ox - o.w / 2);
            rect(g, x0, GY_ROOF - 2, o.w, H - GY_ROOF + 2, '#07060c');
            for (let wy = GY_ROOF + 8; wy < H; wy += 7) for (let wx = x0 + 4; wx < x0 + o.w - 3; wx += 6) if (((wx * 7 + wy * 3) % 11) < 3) rect(g, wx, wy, 2, 2, '#3a2a18');
            rect(g, x0 - 2, GY_ROOF - 3, 2, H, '#4a4858'); rect(g, x0 + o.w, GY_ROOF - 3, 2, H, '#4a4858');
          }
        }
        // Arrows, then obstacles.
        if (phase === 'play') for (const o of obs) { const mx = PX + o.T * PXB - scroll; if (mx > W + 10) break; drawMark(g, o, mx, gy); }
        for (const o of obs) {
          if (o.act === 'gap') continue;
          const ox = xOf(o);
          if (ox - o.w > W + 10) break;
          if (ox + o.w < -10) continue;
          if ((o.T >= ROOF_AT) !== roof) continue;
          drawObstacle(g, o, ox, gy, t);
        }
        // St. Jimmy.
        let JX = jx();
        if (phase === 'lost') JX += pt * 120;
        if (phase === 'caught') JX = PX + 18;
        const jstep = (b * 2 | 0) % 4;
        if (phase === 'caught') {
          drawPerson(g, JIMMY, JX, gy, pt > 0.8 ? 'left' : 'right', pt > 0.8 ? 0 : jstep, pt > 1.6 && pt < 2.6 ? { pose: 'cheer' } : {});
        } else if (jSlide > 0) {
          const lie = JIMMY.pose('lie'); g.drawImage(lie, Math.round(JX - 13), gy - lie.height + 1);
        } else drawPerson(g, JIMMY, JX, gy - jy, 'right', jy > 0 ? 1 : jstep, { shadow: jy < 30 });
        // The hero.
        const blink = inv > 0 && (t * 20 | 0) % 2;
        if (!blink) {
          if (phase === 'caught' && pt > 1.4 && pt < 2.6) drawPerson(g, JESUS, PX + 4, gy, 'right', 0, { pose: 'cheer' });
          else if (sliding) { const lie = JESUS.pose('lie'); g.drawImage(lie, PX - 13, gy - lie.height + 1); if ((t * 30 | 0) % 2) parts.burst(PX - 12, gy - 1, 1, [P.s3], 30, 0.2, 60); }
          else if (stun > 0) drawPerson(g, JESUS, PX - 2, gy - y, 'right', 0, { pose: 'hurt' });
          else {
            const st = phase === 'caught' ? (pt < 1.2 ? (pt * 8 | 0) % 4 : 0) : air ? 1 : (b * 2 | 0) % 4;
            drawPerson(g, JESUS, phase === 'caught' ? PX + Math.min(4, pt * 4) : PX, gy - y, 'right', st, { shadow: y < 30 });
          }
        }
        if (phase === 'caught' && pt > 1.6 && pt < 2.8) text(g, '★', PX + 11, gy - 36 - Math.min(6, (pt - 1.6) * 20), P.amber, { align: 'center', outline: P.ink });
        parts.draw(g);
        pops.draw(g);
        // Jimmy's mouth.
        if (taunt && tauntT > 0) {
          const s = taunt, w = Math.min(150, measure(s) + 12);
          const bx = Math.max(4, Math.min(W - w - 4, Math.round(JX - w / 2))), by = Math.max(30, gy - 62 - (phase === 'play' ? jy : 0));
          win(g, bx, by, w, 15);
          text(g, s, bx + w / 2, by + 4, P.white, { align: 'center' });
        }
        // HUD: distance track, time, beat lamp.
        rect(g, 0, 13, W, 14, P.ink); rect(g, 0, 26, W, 1, P.s0);
        const tx0 = 16, tx1 = 164;
        rect(g, tx0, 20, tx1 - tx0, 1, P.s1);
        const k = Math.max(0, Math.min(1, dist / START));
        const jxHud = tx0 + 8 + k * (tx1 - tx0 - 8);
        rect(g, tx0 + 8, 19, Math.round(jxHud - tx0 - 8), 3, dist < 25 ? P.amber : P.red);
        g.drawImage(JESUS.frame('right', 0), 0, 2, 16, 12, tx0 - 14, 14, 16, 12);
        g.drawImage(JIMMY.frame('right', 0), 0, 2, 16, 12, Math.round(jxHud) - 8, 14, 16, 12);
        text(g, Math.ceil(dist) + 'm', jxHud + 10, 17, P.cream);
        const secs = Math.max(0, Math.ceil((END_BEAT - Math.min(b, END_BEAT)) * c.beatDur));
        text(g, `TIME ${secs}`, W - 18, 17, secs <= 10 ? P.red : P.cream, { align: 'right' });
        beatLamp(g, W - 9, 20, b, P.red);
        if (phase === 'play' && b < INTRO_END - 1) {
          banner(g, 'CATCH ST. JIMMY!', 70, P.red);
          text(g, 'MOVE WHEN THE ARROW HITS YOUR FEET', W / 2, 96, P.cream, { align: 'center', shadow: P.ink });
        }
        if (roofFlash > 0) banner(g, 'UP ON THE ROOFTOPS!', 70, P.amber);
        if (phase === 'lost' && pt > 0.6) banner(g, 'HE GOT AWAY', 90, P.red);
        if (phase === 'caught' && pt > 2.2) banner(g, 'GOTCHA!', 90, P.amber);
        topBar(g, 'ST. JIMMY', score);
      },
    };
  },
};
