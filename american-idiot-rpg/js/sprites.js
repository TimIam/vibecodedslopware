// Field sprites: SNES-style chibi people, 14x24 art plus a 1px ink outline (16x26 on screen).
// Every person is the same template (head, torso, legs) in three facings and three walk frames,
// then a hair style and an outfit overlay, then a palette. Right is the left facing mirrored.
//
//   const s = person('jesus');            // a cast member by id, or person(spec) for a one-off
//   s.frame('down', step)                 // step 0..3: stand, stride A, stand, stride B
//   s.pose('cheer' | 'hurt' | 'sit' | 'lie' | 'guitar' | 'look')
//   drawPerson(g, s, x, feetY, dir, step, { pose, flash, alpha, shadow })
//
// Keys in the art: h/H/d hair (main, light, dark), s/S skin (main, shade), e eye, m mouth,
// c/C top (main, shade), x accent down the chest (a tie, a tee under a jacket, buttons),
// y collar, p/P legs (main, shade), f shoes, k hand, l stockings, z skirt.
import { canvas, P, RAMP, outline, flipX, spr, rect, mix } from './gfx.js';

// ----------------------------------------------------------------- base template
// Rows 0-1 are headroom for tall hair. Head rows 2-12, body rows 13-23.
const HEAD = {
  down: [
    '..............',
    '..............',
    '....hhhhhh....',
    '..hhhhhhhhhh..',
    '.hhhHHhhhhhhh.',
    '.hhHhhhhhhhhh.',
    '.hhhhhhhhhhhh.',
    '.hhshhsshhshh.',
    '.hssssssssssh.',
    '.hssessssessh.',
    '.hssessssessh.',
    '.hssssmmssssh.',
    '...SssssssS...',
  ],
  up: [
    '..............',
    '..............',
    '....hhhhhh....',
    '..hhhhhhhhhh..',
    '.hhhHHhhhhhhh.',
    '.hhHhhhhhhhhh.',
    '.hhhhhhhhhhhh.',
    '.hhhhhhhhhhhh.',
    '.hhhhhhhhhhhh.',
    '.hhhhhhhhhhhh.',
    '.dhhhhhhhhhhd.',
    '.ddhhhhhhhhdd.',
    '...SsssssS....',
  ],
  left: [
    '..............',
    '..............',
    '.....hhhhh....',
    '...hhhhhhhhh..',
    '..hhhhHHhhhhh.',
    '.hhhhHhhhhhhhh',
    '.hhhhhhhhhhhhh',
    '.hhshhhhhhhhhh',
    '.ssssssshhhhh.',
    '.sesssssShhhh.',
    'ssesssssShhhh.',
    '.smsssssSdhh..',
    '..SssssSdd....',
  ],
};
const BODY = {
  down: [
    '....cyyyyc....',
    '...cccxxccc...',
    '..CcccxxcccC..',
    '..CcccxxcccC..',
    '..CcccxxcccC..',
    '..kppppppppk..',
    '...pppppppp...',
    '...pppPPppp...',
    '...ppp..ppp...',
    '...ppp..ppp...',
    '..ffff..ffff..',
  ],
  up: [
    '....cccccc....',
    '...cccccccc...',
    '..CccccccccC..',
    '..CccccccccC..',
    '..CccccccccC..',
    '..kppppppppk..',
    '...pppppppp...',
    '...pppPPppp...',
    '...ppp..ppp...',
    '...ppp..ppp...',
    '..ffff..ffff..',
  ],
  left: [
    '.....cyccc....',
    '....xccccc....',
    '....xcCccc....',
    '....xcCccc....',
    '.....cCccc....',
    '.....pkppp....',
    '.....ppppp....',
    '.....ppppp....',
    '......ppp.....',
    '......ppp.....',
    '.....ffff.....',
  ],
};
// Walk strides replace the bottom rows (and the arm rows on the side view).
const STRIDE = {
  down: [
    { 21: '...ppp..ppp...', 22: '...ppp..fff...', 23: '..ffff........', 18: '..kppppppppC..' },
    { 21: '...ppp..ppp...', 22: '...fff..ppp...', 23: '........ffff..', 18: '..CppppppppK..' },
  ],
  up: [
    { 21: '...ppp..ppp...', 22: '...ppp..fff...', 23: '..ffff........' },
    { 21: '...ppp..ppp...', 22: '...fff..ppp...', 23: '........ffff..' },
  ],
  left: [
    { 15: '...kxcCccc....', 16: '....xccccc....', 17: '.....cccc.....', 18: '.....ppppp....', 21: '.....pp.PP....', 22: '....pp...PP...', 23: '...ff.....ff..' },
    { 15: '....xccCcc....', 16: '....xcccCc....', 17: '.....ccccC....', 18: '.....pppppk...', 21: '.....PP.pp....', 22: '....PP...pp...', 23: '...ff.....ff..' },
  ],
};

// ----------------------------------------------------------------- hair styles
// Sparse overlays: row -> 14 chars, '.' leaves the pixel alone, ' ' clears it.
const HAIR = {
  short: {},
  // Jesus: black, messy and spiked up, bangs over one eye-line.
  spiky: {
    down: { 0: '...h..h..h....', 1: '..hh.hhhhhh.h.', 2: '..hhhhhhhhhhh.', 3: '.hhhhhhhhhhhhh', 7: '.hhhhhshhhshh.' },
    up: { 0: '....h..h..h...', 1: '..h.hhhhhh.hh.', 2: '..hhhhhhhhhhh.', 3: '.hhhhhhhhhhhh.', 12: '...SssssS.....' },
    left: { 0: '....h..h.h....', 1: '...hh.hhhhh.h.', 2: '...hhhhhhhhhh.', 3: '..hhhhhhhhhhhh', 4: '.hhhhhhHHhhhhh' },
  },
  // St. Jimmy: bleached liberty spikes.
  liberty: {
    down: { 0: '..H..H..H..H..', 1: '..hH.hHhH.hH..', 2: '.hhhhhhhhhhhh.' },
    up: { 0: '..H..H..H..H..', 1: '..hH.hHhH.hH..', 2: '.hhhhhhhhhhhh.' },
    left: { 0: '...H..H..H..H.', 1: '...hH.hHhHhH..', 2: '..hhhhhhhhhhh.' },
  },
  // A punk's mohawk: shaved sides, one tall stripe.
  mohawk: {
    down: { 0: '......hh......', 1: '.....hHhh.....', 2: '....shHhhs....', 3: '..sssshhssss..', 4: '.ssssshhsssss.', 5: '.ssssshhsssss.', 6: '.SsssssssssS..', 7: '.Sssssssssss S'.replace(' ', 'S') },
    up: { 0: '......hh......', 1: '.....hHhh.....', 2: '....shHhhs....', 3: '..sssshhssss..', 4: '.ssssshhsssss.', 5: '.ssssshhsssss.', 6: '.ssssshhsssss.', 7: '.SsssshhssssS.', 8: '.SssssssssssS.', 9: '.SssssssssssS.', 10: '.SssssssssssS.', 11: '..SssssssssS..' },
    left: { 0: '.......hh.....', 1: '......hHhh....', 2: '.....shHhhs...', 3: '...ssssshhss..', 4: '..sssssshhsss.', 5: '.ssssssshhsss.', 6: '.sssssssshss..', 7: '.sssssssssSSs.', 8: '.ssssssssSSss.', 9: '.sesssssSSsss.', 11: '.smsssssSsss..', 12: '..SssssSss....' },
  },
  // Whatsername: a sharp black bob down to the jaw, a red streak, straight bangs.
  bob: {
    down: { 2: '...hhhhhhhh...', 3: '.hhhhhhhhhhhh.', 4: 'hhhHHhhhhhhhhh', 5: 'hhHhhhhhhhhhhh', 6: 'hhhhhhhhhhhhhh', 7: 'hhhhhhhhhhhhhh', 8: 'hhssssssssssdh', 9: 'hhsseesseessdh', 10: 'hhssessssesddh', 11: 'hhssssmmssssdh', 12: '.hdSssssssSdd.' },
    up: { 3: '.hhhhhhhhhhhh.', 4: 'hhhHHhhhhhhhhh', 5: 'hhHhhhhhhhhhhh', 6: 'hhhhhhhhhhhhhh', 7: 'hhhhhhhhhhhhhh', 8: 'hhhhhhhhhhhhhh', 9: 'hhhhhhhhhhhhhh', 10: 'hhhhhhhhhhhhhh', 11: 'dhhhhhhhhhhhhd', 12: '.ddddddddddd..' },
    left: { 3: '..hhhhhhhhhhh.', 4: '.hhhhhHHhhhhhh', 5: 'hhhhhHhhhhhhhh', 6: 'hhhhhhhhhhhhhh', 7: 'hhhhhhhhhhhhhh', 8: '.sssssshhhhhhh', 9: '.seessshhhhhhh', 10: 'ssesssshhhhhhh', 11: '.smssssdhhhhhd', 12: '..SsssSddddd..' },
  },
  // Long hair past the shoulders.
  long: {
    down: { 8: 'hhssssssssssh h'.replace(' ', '').slice(0, 14), 9: 'hhssessssesshh', 10: 'hhssessssesshh', 11: 'hhssssmmsssshh', 12: 'hh.SssssssS.hh', 13: 'hh..cyyyyc..hh', 14: '.h.cccxxccc.h.' },
    up: { 11: 'hhhhhhhhhhhhhh', 12: 'hhhhhhhhhhhhhh', 13: '.hhhhhhhhhhhh.', 14: '..hhhhhhhhhh..', 15: '..ChhhhhhhhC..' },
    left: { 8: '.sssssshhhhhhh', 9: '.seessshhhhhhh', 10: 'ssesssshhhhhhh', 11: '.smssssdhhhhhh', 12: '..SsssSdhhhhhh', 13: '.....cyhhhhhh.', 14: '....xcchhhhh..' },
  },
  // Mom: hair up in curlers.
  curlers: {
    down: { 1: '...xx.xx.xx...', 2: '..hxxhxxhxxh..', 3: '.hhhhhhhhhhhh.', 4: '.hxxhhhhhhxxh.', 5: '.hhhhhhhhhhhh.', 7: '.hhsssssssshh.' },
    up: { 1: '...xx.xx.xx...', 2: '..hxxhxxhxxh..', 4: '.hxxhxxhxxhxh.', 6: '.hhxxhxxhxxhh.', 8: '.hhhhxxhxxhhh.' },
    left: { 1: '....xx.xx.xx..', 2: '...hxxhxxhxxh.', 4: '.hhhhhxxhxxhhh', 6: '.hhhhhhhxxhhhh', 7: '.hssssshhhhhhh' },
  },
  // A cap (the clerk) or a peaked police hat (the cops): drawn in the y collar colour.
  cap: {
    down: { 2: '....yyyyyy....', 3: '..yyyyyyyyyy..', 4: '.yyyyyyyyyyyy.', 5: '.yyyyyyyyyyyy.', 6: 'yyyyyyyyyyyyyy', 7: '.hhshhsshhshh.' },
    up: { 2: '....yyyyyy....', 3: '..yyyyyyyyyy..', 4: '.yyyyyyyyyyyy.', 5: '.yyyyyyyyyyyy.', 6: '.yyyyyyyyyyyy.' },
    left: { 2: '.....yyyyy....', 3: '...yyyyyyyyy..', 4: '..yyyyyyyyyyy.', 5: '.yyyyyyyyyyyyy', 6: 'yyyyyyyyhhhhhh' },
  },
  // Thinning on top: the office boss, the old man.
  bald: {
    down: { 2: '....SSSSSS....', 3: '..SssssssssS..', 4: '.SssSsssssssS.', 5: '.hssssssssssh.', 6: '.hssssssssssh.', 7: '.hssssssssssh.' },
    up: { 2: '....SSSSSS....', 3: '..SssssssssS..', 4: '.SssSsssssssS.', 5: '.hssssssssssh.', 6: '.hhssssssshhh.', 7: '.hhhhhhhhhhhh.' },
    left: { 2: '.....SSSSS....', 3: '...SsssssssS..', 4: '..SssSssssssS.', 5: '.Sssssssssshh.', 6: '.ssssssshhhhh.', 7: '.hssssshhhhhhh' },
  },
  // Knit beanie in the collar colour.
  beanie: {
    down: { 1: '......yy......', 2: '....yyyyyy....', 3: '..yyyyyyyyyy..', 4: '.yyyyyyyyyyyy.', 5: '.YYYYYYYYYYYY.', 6: '.YYYYYYYYYYYY.' },
    up: { 1: '......yy......', 2: '....yyyyyy....', 3: '..yyyyyyyyyy..', 4: '.yyyyyyyyyyyy.', 5: '.YYYYYYYYYYYY.', 6: '.YYYYYYYYYYYY.' },
    left: { 1: '.......yy.....', 2: '.....yyyyy....', 3: '...yyyyyyyyy..', 4: '..yyyyyyyyyyy.', 5: '.YYYYYYYYYYYYY', 6: '.YYYYYYYYYYYYY' },
  },
};

// ----------------------------------------------------------------- outfits (body overlays)
const OUTFIT = {
  plain: {},
  // A skirt over stockings and boots.
  skirt: {
    down: { 18: '..kzzzzzzzzk..', 19: '..zzZzzzZzzz..', 20: '..zzzzzzzzzz..', 21: '...lll..lll...', 22: '...lll..lll...', 23: '..ffff..ffff..' },
    up: { 18: '..kzzzzzzzzk..', 19: '..zzZzzzZzzz..', 20: '..zzzzzzzzzz..', 21: '...lll..lll...', 22: '...lll..lll...', 23: '..ffff..ffff..' },
    left: { 18: '.....zkzzz....', 19: '....zzzzzz....', 20: '....zzZzzz....', 21: '......lll.....', 22: '......lll.....', 23: '.....ffff.....' },
  },
  // A bathrobe down to the slippers.
  robe: {
    down: { 18: '..kccccccccC..', 19: '..CccccxccCC..', 20: '..CcccxcccCC..', 21: '..CccccccccC..', 22: '...ss....ss...', 23: '..ffff..ffff..' },
    up: { 18: '..kccccccccC..', 19: '..CccccccccC..', 20: '..CccccccccC..', 21: '..CccccccccC..', 22: '...ss....ss...', 23: '..ffff..ffff..' },
    left: { 18: '.....ckccC....', 19: '....ccccCC....', 20: '....ccccCC....', 21: '....cccCCC....', 22: '......ss......', 23: '.....ffff.....' },
  },
  // A long coat (cops, the boss): the top colour runs down past the hips.
  coat: {
    down: { 18: '..kcccxxccck..', 19: '...cccxxccc...', 20: '...pppPPppp...' },
    up: { 18: '..kccccccccck.'.slice(0, 14), 19: '...cccccccc...', 20: '...pppPPppp...' },
    left: { 18: '.....ckccC....', 19: '.....ccccC....' },
  },
};

// ----------------------------------------------------------------- the cast
const SK = { P: RAMP.skinP, L: RAMP.skinL, M: RAMP.skinM, D: RAMP.skinD };
export const CAST = {
  jesus: { name: 'JESUS', hair: 'spiky', skin: 'P', h: ['#15141c', '#3c3c58', '#08080c'], c: ['#30303e', '#1b1b25'], x: P.red, y: '#454558', p: ['#272734', '#17171f'], f: '#e8e4dc', eye: '#08080c' },
  jimmy: { name: 'ST. JIMMY', hair: 'liberty', skin: 'P', h: ['#f3e8a8', '#fffbe6', '#b9a656'], c: ['#24242d', '#121217'], x: '#ececec', y: '#4a4a5a', p: ['#b01826', '#64101a'], f: '#141418', eye: '#08080c' },
  whatsername: { name: 'WHATSERNAME', hair: 'bob', outfit: 'skirt', skin: 'L', h: ['#1a1420', '#d02038', '#0a080c'], c: ['#2c2030', '#1a121e'], x: P.red, y: '#f0e8e0', p: ['#2c2030', '#1a121e'], z: ['#b81a2a', '#5e0c16'], l: '#3a3040', f: '#141418', eye: '#08080c' },
  mom: { name: 'MOM', hair: 'curlers', outfit: 'robe', skin: 'L', h: ['#8a5a34', '#b07a4e', '#5a3420'], c: ['#e890b0', '#b86488'], x: '#f8c8d8', y: '#f8c8d8', p: ['#e890b0', '#b86488'], f: '#f0d8e0', curl: '#ff6aa8' },
  clerk: { name: 'CLERK', hair: 'cap', skin: 'M', h: ['#2a1a10', '#4e2c1c', '#140a06'], c: ['#2f8a4a', '#1e5a30'], x: '#f08a34', y: '#e3202e', p: ['#3a3a48', '#24242e'], f: '#202028' },
  cop: { name: 'COP', hair: 'cap', outfit: 'coat', skin: 'M', h: ['#2a1a10', '#4e2c1c', '#140a06'], c: ['#26346a', '#161f44'], x: '#e0a92e', y: '#1a2250', p: ['#1a2250', '#10163a'], f: '#0e0e14' },
  punk1: { name: 'PUNK', hair: 'mohawk', skin: 'L', h: ['#5dd84a', '#b6ff8a', '#2a7a20'], c: ['#2a2a32', '#16161c'], x: '#e8e8e8', y: '#9d9da8', p: ['#3a4a8a', '#24305a'], f: '#141418' },
  punk2: { name: 'PUNK', hair: 'mohawk', skin: 'M', h: ['#ff5aa8', '#ffb0d8', '#a0306a'], c: ['#8a1a24', '#4e0e14'], x: '#141418', y: '#c8c8c8', p: ['#24242c', '#121216'], f: '#141418' },
  punk3: { name: 'PUNK', hair: 'beanie', skin: 'D', h: ['#141414', '#2a2a2a', '#0a0a0a'], c: ['#4a3a6a', '#2c2244'], x: '#ffc44d', y: '#e3202e', Y: '#9a1420', p: ['#2a2a32', '#16161c'], f: '#e8e4dc' },
  boss: { name: 'THE BOSS', hair: 'bald', outfit: 'coat', skin: 'L', h: ['#6a6a74', '#9a9aa4', '#3a3a44'], c: ['#4a4a58', '#2c2c36'], x: '#2c47c0', y: '#e8e8ec', p: ['#3a3a46', '#24242c'], f: '#141418' },
  kid: { name: 'KID', hair: 'short', skin: 'M', h: ['#6a3a1c', '#9a5a2c', '#3a1e0c'], c: ['#e0a92e', '#9c6a17'], x: '#e0a92e', y: '#ffe9a0', p: ['#3a5aa8', '#24386a'], f: '#e3202e' },
  oldman: { name: 'OLD MAN', hair: 'bald', skin: 'L', h: ['#d8d8dc', '#ffffff', '#9a9aa4'], c: ['#7a6a4a', '#4e4430'], x: '#a8703f', y: '#d9a66b', p: ['#5a5a64', '#3a3a44'], f: '#2b1710' },
  lady: { name: 'NEIGHBOR', hair: 'long', outfit: 'skirt', skin: 'M', h: ['#a8703f', '#d9a66b', '#5a3420'], c: ['#3a8aa8', '#24586a'], x: '#bdeaf4', y: '#bdeaf4', p: ['#3a8aa8', '#24586a'], z: ['#5a4a9c', '#352f73'], l: '#c48a5a', f: '#4e2c1c' },
  suit: { name: 'WORKER', hair: 'short', outfit: 'coat', skin: 'D', h: ['#141414', '#2a2a2a', '#0a0a0a'], c: ['#3a3a4a', '#24242e'], x: '#a01822', y: '#e8e8ec', p: ['#2a2a36', '#18181f'], f: '#141418' },
  hippie: { name: 'PROTESTER', hair: 'long', skin: 'L', h: ['#e0a92e', '#ffe9a0', '#9c6a17'], c: ['#d23c7a', '#8a1a4a'], x: '#ffc44d', y: '#a6d84d', p: ['#3a5aa8', '#24386a'], f: '#7a4a2c' },
  soldier: { name: 'SOLDIER', hair: 'cap', skin: 'M', h: ['#2a1a10', '#4e2c1c', '#140a06'], c: ['#5a6a3a', '#3a4426'], x: '#4a5a2a', y: '#4a5a2a', p: ['#5a6a3a', '#3a4426'], f: '#2b1710' },
};

// Resolve a spec into a character-to-colour map.
function palette(sp) {
  const sk = typeof sp.skin === 'string' ? SK[sp.skin] || RAMP.skinM : sp.skin || RAMP.skinM;
  const [h, H, d] = sp.h || ['#3a2418', '#7a4c34', '#1e110b'];
  const [c, C] = sp.c || ['#5a6a8a', '#3a4460'];
  const [p, Pp] = sp.p || ['#3a3a48', '#24242e'];
  const [z, Z] = sp.z || [c, C];
  return {
    h, H, d, s: sk[3], S: sk[2], e: sp.eye || '#14101a', m: sk[1], k: sk[3], K: sk[2],
    c, C, x: sp.x || c, y: sp.y || c, Y: sp.Y || mix(sp.y || c, '#000000', 0.3),
    p, P: Pp, f: sp.f || '#202028', l: sp.l || sk[2], z, Z,
  };
}

function compose(dir, step, sp, pose) {
  const facing = dir === 'right' ? 'left' : dir;
  const rows = [...HEAD[facing], ...BODY[facing]].map(r => r.split(''));
  const apply = (ov) => { if (!ov) return; for (const k in ov) { const r = rows[+k]; if (!r) continue; const src = ov[k]; for (let i = 0; i < 14 && i < src.length; i++) { const ch = src[i]; if (ch === '.') continue; r[i] = ch === ' ' ? '.' : ch; } } };
  if (step === 1 || step === 3) apply(STRIDE[facing][step === 1 ? 0 : 1]);
  const hs = HAIR[sp.hair || 'short'];
  apply(hs && hs[facing]);
  const os = OUTFIT[sp.outfit || 'plain'];
  apply(os && os[facing]);
  // Skirts and robes swallow the stride: redraw just the feet apart.
  if ((sp.outfit === 'skirt' || sp.outfit === 'robe') && (step === 1 || step === 3) && facing !== 'left') {
    const a = step === 1;
    rows[23] = (a ? '..ffff....ff..' : '..ff....ffff..').split('');
  }
  if (pose) POSES[pose] && POSES[pose](rows, facing, sp);
  return rows;
}

// Poses edit the composed grid.
const POSES = {
  // Both fists up.
  cheer(r, f) {
    if (f !== 'down') return;
    for (const [y, s] of [[10, 'k............k'], [11, 'k............k'], [12, 'C..SssssssS..C'], [13, '.C..cyyyyc..C.'], [14, '..CcccxxcccC..'], [15, '...cccxxccc...'], [16, '...cccxxccc...'], [17, '...cccxxccc...'], [18, '...pppppppp...']]) {
      const row = s.split(''); for (let i = 0; i < 14; i++) if (row[i] !== '.') r[y][i] = row[i]; else if (y >= 13 && (i < 2 || i > 11)) r[y][i] = '.';
    }
    r[11][6] = 'e'; r[11][7] = 'e';
  },
  // Eyes squeezed shut, mouth open.
  hurt(r, f) {
    if (f === 'up') return;
    if (f === 'down') { r[9][4] = 's'; r[9][9] = 's'; r[10][3] = 'e'; r[10][4] = 'e'; r[10][9] = 'e'; r[10][10] = 'e'; r[11][6] = 'e'; r[11][7] = 'e'; }
    else { r[9][2] = 's'; r[10][2] = 'e'; r[10][3] = 'e'; r[11][2] = 'e'; }
  },
  // Eyes closed (sleeping, remembering).
  sleep(r, f) {
    if (f === 'down') { r[9][4] = 's'; r[9][9] = 's'; r[10][4] = 'e'; r[10][9] = 'e'; r[10][3] = 'e'; r[10][10] = 'e'; r[11][6] = 's'; r[11][7] = 'm'; }
    else if (f === 'left') { r[9][2] = 's'; r[10][2] = 'e'; r[10][3] = 'e'; }
  },
  // Sitting: knees up, feet forward.
  sit(r, f) {
    for (let y = 19; y < 24; y++) r[y] = '..............'.split('');
    if (f === 'left') { r[18] = '.....ppppp....'.split(''); r[19] = '...ppppppp....'.split(''); r[20] = '..ff..........'.split(''); }
    else { r[18] = '..kppppppppk..'.split(''); r[19] = '..pppp..pppp..'.split(''); r[20] = '..ffff..ffff..'.split(''); }
  },
  // Looking up at something.
  look(r, f) { if (f === 'down') { r[9][4] = 'e'; r[9][9] = 'e'; r[10][4] = 's'; r[10][9] = 's'; r[11][6] = 's'; r[11][7] = 'm'; } },
};

// The guitar: a black-and-red solid body slung low, drawn over the torso.
const GUITAR = {
  down: { 15: '..........ttt.'.slice(0), 16: '.........tt...', 17: '..gGGgtt......', 18: '.gGgggGg......', 19: '.gGggGGg......', 20: '..gGGgg.......' },
  left: { 16: '.tt...........', 17: '..tt..........', 18: '...ttgGg......', 19: '....gGggg.....', 20: '....gGGgg.....', 21: '.....ggg......' },
};

// ----------------------------------------------------------------- render + cache
const cache = new Map();
function render(sp, dir, step, pose) {
  const rows = compose(dir, step, sp, pose === 'guitar' ? null : pose);
  const pal = palette(sp);
  if (sp.curl) pal.x = pal.x; // robe sash keeps x
  const [c, g] = canvas(16, 26);
  const curl = sp.curl;
  rows.forEach((r, y) => r.forEach((ch, x) => {
    if (ch === '.') return;
    let col = pal[ch];
    if (curl && y < 10 && ch === 'x') col = curl;
    if (!col) return;
    g.fillStyle = col; g.fillRect(x + 1, y + 1, 1, 1);
  }));
  if (pose === 'guitar') {
    const facing = dir === 'right' ? 'left' : dir;
    const gt = GUITAR[facing === 'up' ? 'down' : facing];
    const gp = { g: '#1a1a22', G: P.red, t: '#a8703f' };
    for (const k in gt) for (let i = 0; i < 14; i++) { const ch = gt[k][i]; if (!ch || ch === '.') continue; g.fillStyle = gp[ch]; g.fillRect(i + 1, +k + 1, 1, 1); }
  }
  outline(c, P.ink);
  return dir === 'right' ? flipX(c) : c;
}

export function person(idOrSpec) {
  const sp = typeof idOrSpec === 'string' ? CAST[idOrSpec] : idOrSpec;
  if (!sp) throw new Error('no person ' + idOrSpec);
  const key = typeof idOrSpec === 'string' ? idOrSpec : JSON.stringify(sp);
  const get = (dir, step, pose) => {
    const k = key + '|' + dir + '|' + step + '|' + (pose || '');
    let c = cache.get(k);
    if (!c) { c = render(sp, dir, step, pose); cache.set(k, c); }
    return c;
  };
  return {
    spec: sp, name: sp.name || '', w: 16, h: 26,
    frame: (dir = 'down', step = 0) => get(dir, step % 4 === 2 ? 0 : step % 4, null),
    pose: (name, dir = 'down') => name === 'lie' ? lying(get('down', 0, 'sleep')) : get(dir, 0, name),
  };
}
// Lying down: the standing sprite turned on its side (head to the left).
const lieCache = new WeakMap();
function lying(c) {
  let o = lieCache.get(c); if (o) return o;
  const [cv, g] = canvas(c.height, c.width);
  g.translate(0, c.width); g.rotate(-Math.PI / 2); g.drawImage(c, 0, 0);
  lieCache.set(c, cv);
  return cv;
}

// Feet at (x, y); a soft shadow under them.
export function drawPerson(g, s, x, y, dir = 'down', step = 0, o = {}) {
  const img = o.pose ? s.pose(o.pose, dir) : s.frame(dir, step);
  x = Math.round(x); y = Math.round(y);
  if (o.shadow !== false) { g.globalAlpha = 0.35 * (o.alpha ?? 1); g.fillStyle = P.ink; g.fillRect(x - 5, y - 1, 10, 2); g.fillRect(x - 4, y - 2, 8, 1); g.fillRect(x - 4, y + 1, 8, 1); g.globalAlpha = 1; }
  const a = g.globalAlpha;
  if (o.alpha != null) g.globalAlpha = a * o.alpha;
  const bob = o.bob ? -1 : 0;
  g.drawImage(o.flash ? flash(img, o.flash) : img, x - (img.width >> 1), y - img.height + 1 + bob + (o.dy || 0));
  g.globalAlpha = a;
}
const flashCache = new WeakMap();
function flash(img, col) {
  let m = flashCache.get(img); if (!m) flashCache.set(img, m = new Map());
  let c = m.get(col); if (c) return c;
  const [cv, g] = canvas(img.width, img.height);
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, img.width, img.height);
  m.set(col, cv);
  return cv;
}

// A random townsperson, seeded, so crowds vary but stay the same every frame.
const RANDO = {
  hair: ['short', 'short', 'long', 'bald', 'beanie', 'cap', 'mohawk', 'spiky', 'bob'],
  skin: ['P', 'L', 'M', 'D', 'L', 'M'],
  hairCol: [['#15141c', '#3c3c58', '#08080c'], ['#6a3a1c', '#9a5a2c', '#3a1e0c'], ['#e0a92e', '#ffe9a0', '#9c6a17'], ['#a8703f', '#d9a66b', '#5a3420'], ['#8a1a24', '#d23c3c', '#4e0e14'], ['#5dd84a', '#b6ff8a', '#2a7a20'], ['#d8d8dc', '#ffffff', '#9a9aa4']],
  top: [['#3a8aa8', '#24586a'], ['#e3202e', '#7a0e18'], ['#2a2a32', '#16161c'], ['#e0a92e', '#9c6a17'], ['#5a4a9c', '#352f73'], ['#3a8a4a', '#1f4a2a'], ['#d8d8dc', '#9d9da8'], ['#a8703f', '#4e2c1c']],
  legs: [['#3a5aa8', '#24386a'], ['#2a2a32', '#16161c'], ['#5a5a64', '#3a3a44'], ['#7a4a2c', '#4e2c1c']],
};
export function townie(seed) {
  let s = (seed * 2654435761 >>> 0) || 1;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const pick = a => a[(r() * a.length) | 0];
  const hair = pick(RANDO.hair), top = pick(RANDO.top);
  const skirt = (hair === 'long' || hair === 'bob') && r() < 0.6;
  return person({ name: 'TOWNIE', hair, skin: pick(RANDO.skin), h: pick(RANDO.hairCol), c: top, x: r() < 0.5 ? top[0] : pick(RANDO.top)[0], y: pick(RANDO.top)[0], p: pick(RANDO.legs), outfit: skirt ? 'skirt' : 'plain', z: pick(RANDO.top), l: '#3a3040', f: pick(['#141418', '#e8e4dc', '#4e2c1c']) });
}

// ----------------------------------------------------------------- icons
export const HEART = spr(`
.rr.rr.
rRrrrrr
rRrrrrr
rrrrrrr
.rrrrr.
..rrr..
...r...
`, { r: P.red, R: P.pink }, { outline: true });

// The heart grenade: Whatsername's signature, a red heart with a pin and lever.
export const GRENADE = spr(`
.....yy...
....y..y..
....yy.y..
...ss.....
.rrsrrr...
rRrrrrrr..
rRrrrrrr..
rrrrrrrr..
.rrrrrr...
..rrrr....
...rr.....
`, { r: P.red, R: P.pink, s: P.s3, y: P.gold2 }, { outline: true });

export const ICONS = {
  soda: spr(`
.ww.
rrrr
rWrr
rrrr
rWrr
rrrr
`, { w: P.s4, r: P.red, W: P.white }, { outline: true }),
  guitar: spr(`
......tt
.....tt.
....tt..
.ggtt...
gGggg...
gGGgg...
.ggg....
`, { t: P.brown3, g: '#1a1a22', G: P.red }, { outline: true }),
  ticket: spr(`
yyyyyyyy
y.kk.k.y
yyyyyyyy
`, { y: P.amber, k: P.brown1 }, { outline: true }),
  letter: spr(`
wwwwwwww
wWwwwwWw
wwWwwWww
wwwrrwww
wwwwwwww
`, { w: P.cream, W: P.s3, r: P.red }, { outline: true }),
  tie: spr(`
.rr.
.rr.
rRrr
rRrr
.rr.
..r.
`, { r: P.red, R: '#ff6a5e' }, { outline: true }),
  liner: spr(`
...kk
..kk.
.ss..
ss...
`, { k: P.ink, s: P.s3 }, { outline: true }),
  cash: spr(`
gggggggg
gGg..gGg
gggggggg
`, { g: P.green, G: P.lime }, { outline: true }),
  jacket: spr(`
kk..kk
kkwwkk
kkwwkk
kk..kk
`, { k: '#24242d', w: '#ececec' }, { outline: true }),
  pick: spr(`
rrrr
rRrr
.rr.
`, { r: P.red, R: P.pink }, { outline: true }),
  key: spr(`
yy....
y.yyyy
yy..y.
`, { y: P.gold2 }, { outline: true }),
};
