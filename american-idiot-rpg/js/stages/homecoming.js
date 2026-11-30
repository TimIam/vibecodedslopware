// HOMECOMING / THE DEATH OF ST. JIMMY: the last battle is against the party member who was never
// really there. Beat St. Jimmy down and he gets right back up; blows stop landing. The only way
// to win is the new command, LET GO: four bars where you loosen your grip on the downbeat while
// he fades, and the song turns into the long walk home.
import { W, H, P, rect, px, line, ellipse, ring, poly, mix, dith, bake, sky, skyline, drawStrip, flat, rampAt } from '../gfx.js';
import { text, measure, wrap } from '../font.js';
import { battle } from '../battle.js';
import { person } from '../sprites.js';
import { getSong, register } from '../songs.js';

const JIMMY = person('jimmy');

// ----------------------------------------------------------------- St. Jimmy, large
function drawJimmy(g, b) {
  const f = b.foe, t = b.t;
  const lg = b.flags.lg;
  const fade = lg ? lg.ok / 4 : 0;
  const step = b.phase === 'foe' ? ((t * 10) | 0) % 4 : 0;
  const img = f.hurt > 0 ? JIMMY.pose('hurt', 'right') : b.flags.revived && !lg ? JIMMY.pose('cheer') : JIMMY.frame('right', step);
  const x = Math.round(f.x - img.width), y = Math.round(f.y - img.height * 2 + 2);
  g.globalAlpha = 0.4 * (1 - fade); ellipse(g, f.x, f.y + 1, 18, 4, P.ink); g.globalAlpha = 1;
  // A red aura that throbs on the beat.
  const pulse = Math.max(0, 1 - (b.ctx.beat() % 1) * 2.5);
  const aura = flat(img, b.flags.revived ? P.magenta : P.red);
  g.globalAlpha = (0.25 + pulse * 0.35) * (1 - fade);
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) g.drawImage(aura, x + dx, y + dy, img.width * 2, img.height * 2);
  g.globalAlpha = 1 - fade * 0.9;
  if (b.flags.revived && ((t * 12) | 0) % 9 === 0) {
    // He glitches: the sprite tears into offset bands.
    for (let s = 0; s < img.height; s += 4) g.drawImage(img, 0, s, img.width, 4, x + (((s * 7 + (t * 60 | 0)) % 9) - 4), y + s * 2, img.width * 2, 8);
  } else g.drawImage(f.flash > 0 ? flat(img, P.white) : img, x, y, img.width * 2, img.height * 2);
  g.globalAlpha = 1;
}

// ----------------------------------------------------------------- the rooftop in the rain
const roof = bake('home:roof', 256, 160, g => {
  sky(g, 0, 100, [P.ink, P.deep, P.navy, '#3a1830', '#7a2030', '#c04030']);
  drawStrip(g, skyline(71, 60, '#120e1a', '#ffb04a'), 40, 52);
  drawStrip(g, skyline(72, 40, P.ink, '#ff6a5e', { spires: false }), 140, 74);
  // Water tower on the left, a neon sign on the right.
  rect(g, 14, 40, 34, 30, '#2b1710'); for (let x = 16; x < 48; x += 4) rect(g, x, 40, 1, 30, '#1e100a');
  poly(g, [[10, 40], [31, 28], [52, 40]], '#1e100a');
  for (const lx of [16, 44]) rect(g, lx, 70, 2, 26, '#120a06');
  line(g, 17, 72, 45, 94, '#120a06'); line(g, 45, 72, 17, 94, '#120a06');
  // Roof surface: tar and gravel, a low ledge at the back.
  rect(g, 0, 96, 256, 6, '#2a2a32'); rect(g, 0, 96, 256, 1, '#4a4a56');
  for (let y = 102; y < 160; y++) for (let x = 0; x < 256; x++) { g.fillStyle = dith(x * 3, y * 5, 0.25) ? '#26242c' : '#1c1a22'; g.fillRect(x, y, 1, 1); }
  // An AC unit and a skylight.
  rect(g, 200, 82, 40, 22, '#4a4a56'); rect(g, 200, 82, 40, 2, '#6a6a76'); for (let x = 204; x < 236; x += 3) rect(g, x, 88, 1, 12, '#2a2a32');
  rect(g, 110, 104, 40, 10, '#1a2a3a'); rect(g, 110, 104, 40, 1, '#5a7a9a');
});

function bg(g, b) {
  g.drawImage(roof, 0, 0);
  const t = b.t;
  // Neon sign: HOTEL with a dead letter that flickers.
  const on = ((t * 3) | 0) % 7 !== 0;
  text(g, 'HOTEL', 186, 46, on ? P.pink : '#5a2040', { shadow: on ? '#7a1040' : null });
  if (((t * 5) | 0) % 3) text(g, 'H', 186, 46, '#3a1828');
  // Puddle shimmer.
  for (let i = 0; i < 6; i++) { const px0 = (i * 53 + 20) % 256, py = 120 + (i * 17) % 34; rect(g, px0, py, 18, 1, mix('#26242c', P.pink, 0.25 + 0.15 * Math.sin(t * 2 + i))); }
  // Rain.
  g.fillStyle = '#6a7aa0';
  for (let i = 0; i < 90; i++) {
    const x = (i * 97 + t * 40) % 270 - 7, y = (i * 61 + t * 260) % 170 - 10;
    g.fillRect(x | 0, y | 0, 1, 4);
  }
  rect(g, 0, 160, W, H - 160, P.ink);
  // During LET GO the world dims to the two of you.
  if (b.flags.lg) { g.globalAlpha = Math.min(0.55, b.flags.lg.t * 0.4); rect(g, 0, 0, W, 160, P.ink); g.globalAlpha = 1; }
}

const ATTACKS = {
  kick: { name: "SAINT'S KICK", msg: 'He comes in boots first.', hits: [0, 0.5, 1], dmg: 0.08, proj: 'fist' },
  spit: { name: 'SPITFIRE', msg: 'A sneer, then a barrage.', hits: [0, 0.25, 0.5, 0.75, 1.5], dmg: 0.045, proj: 'spit' },
  denial: { name: 'DENIAL', msg: 'Nothing is wrong. Nothing was ever wrong.', hits: [0.5], dmg: 0.05, proj: 'static', heal: 0.12 },
  burn: { name: 'BURN IT ALL DOWN', msg: 'Everything you own, everyone you know, on fire!', hits: [0, 1, 1.5, 2, 2.5, 3], dmg: 0.055, proj: 'note', arc: 18 },
  lure: { name: 'THE EASY WAY OUT', msg: 'He offers you the easy way out. Refuse it!', mash: { need: 13, beats: 4 }, dmg: 0.1, status: 'hypno' },
  plead: { name: 'DON\'T LEAVE ME', msg: '"Who else ever listened to you?"', hits: [0, 2], dmg: 0.04, proj: 'note', arc: 6 },
};

// Taunts and hints once his blows stop mattering.
const HINTS = [
  'ST. JIMMY: You can\'t hit me, kid. I\'m the best idea you ever had.',
  'Your guitar passes straight through him.',
  'He was never in the photos. He was never on the bus.',
  'Some fights you only win by letting go.',
];

// The anthem for the walk home, when he's gone.
register('homecoming-2', {
  title: 'The Long Way Home', bpm: 128, key: 'E', mode: 'major',
  ins: { lead: 'gtrLead', lead2: 'choir', bass: 'bassP', arp: 'acou' }, oct: { lead: 4, lead2: 4, bass: 2, arp: 4 }, vol: { lead: 0.7, lead2: 0.9 },
  parts: {
    A: {
      chords: '1 5 4 1 | 6m 4 5 5', bars: 8, gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............' },
      lead2: '3 - - - - - - - 2 - - - - - - - | 2 - - - - - - - 1 - - - - - - - | 1 - - - 2 - - - 3 - - - 4 - - - | 3 - - - - - - - - - - - - - - - | 1 - - - - - - - 6, - - - - - - - | 6, - - - 1 - - - 4 - - - 3 - - - | 2 - - - - - - - 5, - - - - - - - | 2 - - - - - - - - - - - - - - -',
      lead: "5 - - - 3 - 5 - 6 - 5 - 3 - - - | 7 - - - 5 - 2' - 1' - 7 - 5 - - - | 6 - - - 4 - 6 - 1' - - - 6 - 4 - | 5 - - - - - - - - - - - - - - - | 3 - - - 1 - 3 - 4 - 3 - 1 - - - | 4 - 3 - 4 - 6 - 1' - - - 6 - - - | 7 - - - - - 5 - 2' - - - 1' - 7 - | 5 - - - - - - - - - - - - - - -",
    },
  },
  order: ['A'], loop: 0,
});

export default {
  id: 'homecoming', track: 12, name: 'Homecoming', title: 'The Death of St. Jimmy',
  blurb: 'St. Jimmy is waiting on the roof. He says you two are going to burn the city down tonight. You know he is lying. You have known for a while.',
  how: ['Ⓐ ROCK ON THE BEAT', 'Ⓐ AS HITS LAND: BLOCK', 'RIFF: PLAY THE ARROWS', 'TRUST THE MENU'],
  par: [700, 1350, 1750, 2050], exp: 220, restartSong: true,
  music: {
    title: 'The Death of St. Jimmy', bpm: 172, key: 'E', mode: 'minor',
    ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP' }, oct: { lead: 5, lead2: 4, bass: 2 }, vol: { lead2: 0.75 },
    parts: {
      in: { chords: '1 1 6 7', gtr: 'mmmmmmmmx---x---', bass: 'RRRRRRRRR---R---', drums: { B: 'x.x.x.x.x.x.x.x.', S: '........x...x.x.', y: 'x...............' } },
      A: {
        chords: '1 3 7 4 | 1 3 6 7', bars: 8, gtr: 'x.m.x.m.x.x.m.m.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: "1 . 1 . 2 . 3 - - - 5 - 3 - . . | 3 . 3 . 4 . 5 - - - 7 - 5 - . . | 7, - - - 2 - 4 - - - 2 - 7, - . . | 4 - - - 3 - 2 - 1 - - - . . . . | 1 . 1 . 2 . 3 - - - 5 - 3 - . . | 5 . 5 . 6 . 7 - - - 1' - 7 - . . | 6 - - - 5 - 3 - 1 - - - 2 - 3 - | #7, - - - - - - - . . . . . . . .",
      },
      B: {
        chords: '6 7 1 1 | 6 7 5M 5M', bars: 8, gtr: 'X-------x.x.x.x.', bass: 'R...R...R.R.R.R.', drums: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
        lead2: "1' - - - - - - - 7 - - - 5 - - - | 2' - - - - - - - 1' - - - - - - - | 3' - - - 2' - 1' - 7 - - - 5 - - - | 1' - - - - - - - - - - - - - - - | 1' - - - - - - - 7 - - - 5 - - - | 2' - - - - - 3' - 2' - - - 1' - - - | #7 - - - - - - - 2' - - - - - - - | #7 - - - - - - - - - - - - - - -",
      },
    },
    order: ['in', 'A', 'B', 'A', 'B'], loop: 1,
  },
  make(ctx) {
    const st = ctx.party.stats('jesus');
    let turn = 0, hint = 0;
    const cfg = {
      hero: 'jesus',
      foe: { name: 'ST. JIMMY', hp: Math.round(st.punk * 44), atk: 1.1, x: 70, y: 150, draw: drawJimmy },
      bg,
      intro: ['I. THE DEATH OF ST. JIMMY', 'ST. JIMMY: Took you long enough. Tonight we torch the whole city, you and me.', 'You say no. He stops grinning.', 'ST. JIMMY wants a fight!'],
      attacks: ATTACKS,
      riffLen: 6,
      runMsg: 'ST. JIMMY: Run where? I live in your head, kid.',
      commands: b => b.flags.revived ? ['ROCK', 'RIFF', 'ITEM', 'LET GO'] : ['ROCK', 'RIFF', 'ITEM', 'RUN'],
      hurtMult: b => b.flags.revived ? 0 : 1,
      onFoeDown(b) {
        if (b.flags.revived) return true;
        b.flags.revived = true;
        b.foe.hp = b.foe.max;
        b.show("HE ISN'T REAL", 2.4);
        b.say('ST. JIMMY hits the gravel... and stands right back up, without a scratch. You cannot beat him. You never could.', 3.2);
        ctx.sfx('glitch'); ctx.flash(0.5);
        return false;
      },
      pick(b) {
        turn++;
        if (b.flags.revived) { b.say(HINTS[hint++ % HINTS.length], 2.6); return ['plead', 'kick', 'spit', 'plead'][(ctx.rng() * 4) | 0]; }
        if (turn === 1) return 'kick';
        if (turn % 4 === 0) return 'lure';
        if (b.foe.hp < b.foe.max * 0.5 && !b.flags.denied) { b.flags.denied = true; return 'denial'; }
        if (b.foe.hp < b.foe.max * 0.4 && ctx.rng() < 0.5) return 'burn';
        return ['kick', 'spit', 'kick', 'spit', 'burn'][(ctx.rng() * 5) | 0];
      },
      botCommand: b => b.flags.revived ? 'LET GO' : b.hero.amp >= 3 ? 'RIFF' : 'ROCK',
      custom: {
        'LET GO'(b) {
          const beat = ctx.beat();
          b.flags.lg = { ok: 0, miss: 0, target: Math.ceil((beat + 2) / 4) * 4, t: 0, judged: false, perfect: 0, out: 0 };
          b.phase = 'custom';
          b.show('LET GO', 2);
          b.say('Loosen your grip. Press Ⓐ on the first beat of each bar, four times.', 3);
        },
      },
      customUpdate(b, dt) {
        const lg = b.flags.lg, beat = ctx.beat();
        lg.t += dt;
        if (lg.ok >= 4) {
          lg.out += dt;
          if (lg.out > 0.1 && !lg.sang) { lg.sang = true; ctx.A.playSong(getSong('homecoming-2')); b.show("V. WE'RE COMING HOME AGAIN", 3); b.say('ST. JIMMY is gone. The rain is letting up. Somewhere a bus is warming up for the trip home.', 3.5); }
          if (lg.out > 3.6) { b.bonus = (b.bonus || 0) + lg.perfect * 100 + Math.max(0, 3 - lg.miss) * 60; b.win(); }
          return;
        }
        if (ctx.I.hit('a')) {
          const e = Math.abs(ctx.pressBeat('a') - lg.target) * ctx.song.beatDur;
          if (e < 0.16) {
            lg.ok++; if (e < 0.07) lg.perfect++;
            b.pops.add(e < 0.07 ? 'LET GO' : 'LOOSER', b.hero.x - 10, b.hero.y - 66, e < 0.07 ? P.amber : P.cyan, 0.9);
            ctx.sfx(e < 0.07 ? 'perfect' : 'good');
            b.parts.burst(b.foe.x, b.foe.y - 30, 14, [P.red, P.pink, P.white], 50, 0.9, -20);
            lg.target += 4;
          } else if (beat > lg.target - 1.5) { lg.miss++; b.pops.add('STILL HOLDING ON', b.hero.x - 20, b.hero.y - 66, P.s3, 0.9); ctx.sfx('miss'); lg.target += 4; }
        }
        if (beat > lg.target + 0.6) { lg.miss++; b.pops.add('STILL HOLDING ON', b.hero.x - 20, b.hero.y - 66, P.s3, 0.9); lg.target += 4; }
      },
      customAuto(b) {
        const lg = b.flags.lg;
        if (!lg || lg.ok >= 4) return [];
        return Math.abs(ctx.beat() - lg.target) * ctx.song.beatDur < 0.02 ? ['a'] : [];
      },
      drawOver(g, b) {
        const lg = b.flags.lg;
        if (!lg || lg.ok >= 4) {
          // Make LET GO pulse in the menu so nobody misses it.
          return;
        }
        const k = (lg.target - ctx.beat()) / 4;
        if (k > 0 && k < 1) { ring(g, b.foe.x - 8, b.foe.y - 28, 6 + k * 60, mix(P.white, P.red, k), 1); ring(g, b.foe.x - 8, b.foe.y - 28, 6, P.white, 1); }
        for (let i = 0; i < 4; i++) rect(g, 98 + i * 16, 140, 12, 4, i < lg.ok ? P.amber : P.win0);
      },
    };
    const inst = battle(ctx, cfg);
    return inst;
  },
};
