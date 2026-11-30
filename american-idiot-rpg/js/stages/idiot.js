// AMERICAN IDIOT / CHANNEL SURFER: the first boss is the living-room television, nine hours into
// a broadcast that has started talking back. A JRPG battle (battle.js) where every hit and every
// block lands on the beat of a fast punk song.
import { W, H, P, rect, px, line, ellipse, ring, poly, mix, dith, ditherRect, bake, rampAt } from '../gfx.js';
import { text, measure } from '../font.js';
import { battle } from '../battle.js';

// ----------------------------------------------------------------- the television
const CAB = ['#2b1710', '#4e2c1c', '#7a4a2c', '#a8703f', '#c89060'];
const cabinet = bake('idiot:cab', 76, 60, g => {
  // Rounded wood-grain cabinet with a darker bevel.
  for (let y = 0; y < 60; y++) for (let x = 0; x < 76; x++) {
    const cx = Math.min(x, 75 - x), cy = Math.min(y, 59 - y);
    if (cx + cy < 4 && cx < 3 && cy < 3 && cx * cy < 3 && cx + cy < 3) continue;
    const grain = Math.sin(y * 0.9 + Math.sin(x * 0.11) * 3) * 0.5 + 0.5;
    let v = 0.45 + grain * 0.2 - (y / 60) * 0.25;
    if (x < 2 || y < 2) v += 0.25; if (x > 73 || y > 57) v -= 0.3;
    g.fillStyle = rampAt(CAB, v, x, y); g.fillRect(x, y, 1, 1);
  }
  // Screen bezel and the knob panel.
  rect(g, 5, 5, 50, 40, '#1a1410'); rect(g, 6, 6, 48, 38, '#0c0a08');
  rect(g, 59, 8, 12, 40, '#3a2418'); rect(g, 60, 9, 10, 38, '#24160e');
  for (const [ky, c] of [[14, P.s3], [26, P.s3]]) { ellipse(g, 65, ky, 4, 4, P.ink); ellipse(g, 65, ky, 3, 3, c); px(g, 64, ky - 2, P.white); rect(g, 65, ky - 3, 1, 3, P.ink); }
  for (let i = 0; i < 4; i++) rect(g, 61, 36 + i * 3, 8, 1, '#120c08');
  // Speaker grille under the screen.
  for (let x = 8; x < 52; x += 3) rect(g, x, 49, 1, 7, '#24160e');
});

function drawTV(g, b) {
  const f = b.foe, t = b.t;
  const beat = b.ctx.beat(), pulse = Math.max(0, 1 - (beat % 1) * 3);
  const x = Math.round(f.x - 38), y = Math.round(f.y - 66 + Math.sin(t * 2.4) * 2 - pulse);
  // Shadow, legs, power cord.
  g.globalAlpha = 0.45; ellipse(g, f.x, f.y + 4, 40, 6, P.ink); g.globalAlpha = 1;
  for (const lx of [x + 8, x + 62]) { rect(g, lx, y + 58, 5, f.y - y - 56, '#24160e'); rect(g, lx - 1, f.y + 1, 7, 2, P.ink); }
  for (let i = 0; i < 30; i++) { const cx = x + 76 + i * 1.3, cy = y + 40 + Math.sin(i * 0.4 + t * 3) * 5 + i * 0.9; px(g, cx, cy, P.ink); px(g, cx, cy + 1, P.s0); }
  // Rabbit ears.
  const sw = Math.sin(t * 3) * 4;
  line(g, x + 34, y, x + 18 + sw, y - 26, P.s3); line(g, x + 35, y, x + 19 + sw, y - 26, P.s2);
  line(g, x + 40, y, x + 58 - sw, y - 24, P.s3); line(g, x + 41, y, x + 59 - sw, y - 24, P.s2);
  ellipse(g, x + 18 + sw, y - 26, 2, 2, P.s4); ellipse(g, x + 58 - sw, y - 24, 2, 2, P.s4);
  ellipse(g, x + 37, y + 1, 6, 3, P.s1);
  g.drawImage(cabinet, x, y);
  // The screen: a bulging CRT with an angry face, scanlines and the news ticker.
  const sx = x + 6, sy = y + 6, sw2 = 48, sh = 38;
  const hurt = f.hurt > 0 || f.flash > 0;
  const low = f.hp < f.max * 0.35;
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw2; i++) {
    const nx = (i - sw2 / 2) / (sw2 / 2), ny = (j - sh / 2) / (sh / 2);
    if (nx * nx * 0.6 + ny * ny * 0.7 > 1.05) continue;
    let c;
    if (hurt || (low && ((t * 7 + j) % 9 < 1))) c = Math.random() < 0.5 ? P.s3 : Math.random() < 0.5 ? P.white : P.s1;
    else { const v = 0.55 - ny * 0.25 - (nx * nx + ny * ny) * 0.25 + (j % 2 ? -0.08 : 0); c = rampAt(low ? ['#200810', '#5a1020', '#a01830', '#e04050'] : ['#0a1a3a', '#1a3a7a', '#3a6ac0', '#7ab0f0'], v, i, j); }
    g.fillStyle = c; g.fillRect(sx + i, sy + j, 1, 1);
  }
  if (!hurt && f.dead === 0) {
    // Eyes track the hero; brows slam down on the beat.
    const look = Math.sign(b.hero.x - f.x);
    const by = sy + 9 + Math.round(pulse * 2);
    poly(g, [[sx + 8, by - 2], [sx + 20, by + 2], [sx + 20, by + 4], [sx + 8, by + 1]], P.ink);
    poly(g, [[sx + 40, by - 2], [sx + 28, by + 2], [sx + 28, by + 4], [sx + 40, by + 1]], P.ink);
    for (const ex of [sx + 11, sx + 29]) { rect(g, ex, sy + 14, 8, 6, P.white); rect(g, ex + 3 + look * 2, sy + 15, 3, 4, P.ink); }
    // Shouting mouth with teeth, wider when attacking.
    const open = b.phase === 'foe' ? 7 : 4 + Math.round(pulse * 3);
    rect(g, sx + 14, sy + 24, 20, open, P.ink);
    for (let i = 0; i < 5; i++) rect(g, sx + 15 + i * 4, sy + 24, 3, 2, P.white);
    if (open > 5) rect(g, sx + 17, sy + 24 + open - 2, 14, 2, P.red);
  }
  // Glass glare.
  px(g, sx + 6, sy + 4, P.white); rect(g, sx + 7, sy + 3, 6, 1, mix(P.white, P.cyan, 0.4)); rect(g, sx + 5, sy + 5, 1, 4, mix(P.white, P.cyan, 0.4));
  // The ticker never stops.
  const tick = 'BREAKING: EVERYTHING IS FINE · STAY TUNED · DO NOT TOUCH THAT DIAL · ';
  g.save(); g.beginPath(); g.rect(x + 6, y + 46, 50, 11); g.clip();
  rect(g, x + 6, y + 46, 50, 11, P.blood);
  const tw = measure(tick), off = (t * 30) % tw;
  text(g, tick + tick, x + 6 - off, y + 48, P.amber);
  g.restore();
  // On-air light.
  if ((t * 2 | 0) % 2) { rect(g, x + 63, y + 3, 6, 3, P.red); px(g, x + 64, y + 3, P.pink); }
}

// ----------------------------------------------------------------- the living room
const room = bake('idiot:room', 256, 160, g => {
  // Wallpaper: dull stripes with a faded diamond pattern.
  for (let y = 0; y < 118; y++) for (let x = 0; x < 256; x++) {
    const stripe = (x % 16) < 8;
    let c = stripe ? '#2a2440' : '#241f38';
    if (((x + y) % 16 === 0 || (x - y + 512) % 16 === 0) && stripe) c = '#342c50';
    g.fillStyle = c; g.fillRect(x, y, 1, 1);
  }
  // Window with blinds and a night sky, a family photo, a lamp.
  rect(g, 150, 18, 60, 46, '#1a1410'); rect(g, 152, 20, 56, 42, '#0c1430');
  for (let i = 0; i < 9; i++) { px(g, 156 + ((i * 37) % 50), 24 + ((i * 23) % 30), P.s3); }
  for (let y = 22; y < 60; y += 4) { rect(g, 152, y, 56, 2, '#3a3a52'); rect(g, 152, y, 56, 1, '#5a5a72'); }
  rect(g, 30, 26, 22, 18, '#5a3c0e'); rect(g, 32, 28, 18, 14, '#7a8aa0'); rect(g, 36, 33, 4, 9, '#3a3a52'); rect(g, 42, 31, 4, 11, '#8a5a34');
  // Baseboard and carpet.
  rect(g, 0, 116, 256, 4, '#1a1410'); rect(g, 0, 118, 256, 1, '#3a2a20');
  for (let y = 120; y < 160; y++) for (let x = 0; x < 256; x++) { g.fillStyle = dith(x, y, 0.3 + (y - 120) / 120) ? '#3a2e28' : '#2e2420'; g.fillRect(x, y, 1, 1); }
  // The couch on the right where Jesus stands, and a coffee table with a dead remote.
  rect(g, 168, 96, 88, 28, '#5a3a2a'); rect(g, 168, 92, 88, 8, '#6a4632'); rect(g, 170, 100, 84, 2, '#7a5642');
  rect(g, 100, 128, 46, 6, '#4e2c1c'); rect(g, 102, 134, 4, 10, '#2b1710'); rect(g, 140, 134, 4, 10, '#2b1710');
  rect(g, 112, 125, 10, 3, P.s1); px(g, 114, 126, P.red);
  for (let i = 0; i < 4; i++) rect(g, 126 + i * 3, 124, 2, 4, i % 2 ? P.red : P.s3);
});

function bg(g, b) {
  g.drawImage(room, 0, 0);
  // The TV's glow floods the room, flickering with every cut.
  const f = ((b.t * 6) | 0) % 5;
  const glow = b.foe.hp < b.foe.max * 0.35 ? P.red : [P.cyan, P.indigo, P.cyan, P.violet, P.cyan][f];
  g.globalAlpha = 0.12 + (b.foe.flash > 0 ? 0.2 : 0);
  for (let r = 110; r > 20; r -= 18) { ellipse(g, b.foe.x, b.foe.y - 30, r * 1.3, r, glow); }
  g.globalAlpha = 1;
  rect(g, 0, 160, W, H - 160, P.ink);
}

// ----------------------------------------------------------------- the fight
const ATTACKS = {
  news: { name: 'BREAKING NEWS', msg: 'The headlines come in rolled up and swinging!', hits: [0, 1, 2, 3], dmg: 0.07, proj: 'paper', arc: 14 },
  beam: { name: 'CATHODE RAY', msg: 'A burst of pure screen-glow!', hits: [0, 0.5], dmg: 0.12, proj: 'beam' },
  hysteria: { name: 'MASS HYSTERIA', msg: 'Panic! Static! Your thumbs feel backwards.', hits: [0, 0.75, 1.5], dmg: 0.06, proj: 'static', status: 'confused' },
  commercial: { name: 'COMMERCIAL BREAK', msg: 'A jingle burrows into your skull. Snap out of it!', mash: { need: 11, beats: 4 }, dmg: 0.1, status: 'hypno' },
  cycle: { name: '24-HOUR NEWS CYCLE', msg: 'It never, ever stops.', hits: [0, 0.5, 1, 1.5, 2, 3], dmg: 0.05, proj: 'paper', arc: 8 },
};

export default {
  id: 'idiot', track: 1, name: 'American Idiot', title: 'Channel Surfer',
  blurb: 'Nine hours of cable news and the TV has started talking back. It wants your attention. All of it. Unplug it.',
  how: ['Ⓐ ROCK ON THE BEAT', 'Ⓐ AS HITS LAND: BLOCK', 'RIFF: PLAY THE ARROWS', 'SODA HEALS'],
  par: [550, 1100, 1450, 1750], exp: 120, restartSong: true,
  music: {
    title: 'Channel Surfer', bpm: 186, key: 'Ab', mode: 'major',
    ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP' }, oct: { lead: 5, lead2: 4, bass: 2 }, vol: { lead2: 0.7, lead: 0.9 },
    parts: {
      in: { chords: '1 1 4 b7M', gtr: 'X-------m.m.m.m.', bass: 'R-------R.R.R.R.', drums: { B: 'x.......x.x.x.x.', y: 'x...............', S: '............x.x.' } },
      A: {
        chords: '1 1 4 b7M | 1 1 5 5', bars: 8, gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: "1 . 1 . 3 . 5 - - - 4 - 3 - . . | 1 . 1 . 3 . 5 - - - 6 - 5 - . . | 4 - - - 6 - 1' - - - 6 - 4 - . . | b7 - - - - - 6 - 5 - - - . . . . | 1 . 1 . 3 . 5 - - - 4 - 3 - . . | 3 - 4 - 5 - 6 - 5 - 4 - 3 - . . | 5 - - - 4 - - - 2 - - - 7, - - - | 1 - - - - - - - . . . . . . . .",
      },
      B: {
        chords: '4 4 1 1 | 4 5 1 1', bars: 8, gtr: 'X---x.x.x---x.x.', bass: 'R...R.R.R...R.R.', drums: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
        lead2: "1' - - - - - - - 6 - - - 4 - - - | 6 - - - - - - - 5 - - - - - - - | 5 - - - 6 - 5 - 3 - - - 1 - - - | 3 - - - - - - - 2 - - - - - - - | 1' - - - - - - - 6 - - - 4 - - - | 2' - - - - - 1' - 7 - - - - - - - | 1' - - - - - - - - - - - 5 - - - | 1' - - - - - - - - - - - - - - -",
      },
      C: {
        chords: 'b6M b7M 1 1', gtr: 'm.m.m.m.m.m.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.x.x.x.x.x.x.x.', S: '....x.......x.xx' },
        lead: "b6 - - - - - - - b7 - - - - - - - | 1' - - - b7 - - - 6 - - - 5 - - - | b6 - - - 5 - 4 - b7 - - - 6 - 5 - | 1' - - - - - - - - - - - - - - -",
      },
    },
    order: ['in', 'A', 'B', 'A', 'C', 'B'], loop: 1,
  },
  make(ctx) {
    const st = ctx.party.stats('jesus');
    let turn = 0;
    return battle(ctx, {
      hero: 'jesus',
      foe: { name: 'THE TELEVISION', hp: Math.round(st.punk * 36), atk: 1, x: 74, y: 128, draw: drawTV },
      bg,
      intro: ['The TV has been on for nine hours straight.', 'Tonight it turns to face you.', 'THE TELEVISION wants your full attention!'],
      attacks: ATTACKS,
      runMsg: 'The remote is lost somewhere in the couch. No escape.',
      riffLen: 4,
      pick(b) {
        turn++;
        const low = b.foe.hp < b.foe.max * 0.4;
        if (turn === 1) return 'news';
        if (turn % 4 === 0) return 'commercial';
        if (low && ctx.rng() < 0.45) return 'cycle';
        return ['news', 'beam', 'hysteria', 'beam', 'news'][(ctx.rng() * 5) | 0];
      },
    });
  },
};
