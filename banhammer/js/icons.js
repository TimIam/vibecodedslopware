// Item pictures, 16 by 16, drawn once each. Blocks are little cubes cut from the world's own tiles.
import { ITEMS, TIER } from './bags.js';
const cache = new Map();
const SPR = {
  pick: ['', '......HHHHH', '.....HhhhhhHH', '......HHHHhhhH', '.........bBhhH', '........bB.HhhH', '.......bB..HhhH', '......bB....HhH', '.....bB.....HhH', '....bB......HhH', '...bB........H', '..bB', '.bB', '.B'],
  sword: ['.............HHH', '............HhhH', '...........HhhH', '..........HhhH', '.........HhhH', '........HhhH', '..G....HhhH', '..GG..HhhH', '...GGHhhH', '....GGhH', '....bGG', '...bB.GG', '..bB...G', '.bB', '.B'],
  chest: ['', '.HHHH......HHHH', '.HhhhH....HhhhH', '.HhhhhHHHHhhhhH', '.HhhhhhhhhhhhhH', '.HHhhhhhhhhhhHH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HHHHHHHHHH'],
  legs: ['', '...HHHHHHHHHH', '...HhhhhhhhhH', '...HhhhhhhhhH', '...HhhhHHhhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HhhH..HhhH', '...HHHH..HHHH'],
  boots: ['', '', '', '', '..HHHH....HHHH', '..HhhH....HhhH', '..HhhH....HhhH', '..HhhH....HhhH', '..HhhH....HhhH', 'HHHhhH....HhhHHH', 'HhhhhH....HhhhhH', 'HhhhhH....HhhhhH', 'HHHHHH....HHHHHH'],
  coal: ['', '', '.....HHHHH', '...HHhhhhHH', '..HhhwwhhhhH', '..HhwhhhhhhHH', '.HhhhhhhHhhhH', '.HhhHhhhhhhhH', '.HhhhhhhhhHhH', '..HhhhhhhhhH', '..HHhhHhhhHH', '....HHHHHH'],
  iron: ['', '', '......HHHH', '....HHhhhhHH', '...HhwwhhhhhH', '..HhwhhhhHhhH', '..HhhhhhhhhhHH', '.HhhhHhhhhhhhH', '.HhhhhhhHhhhhH', '..HHhhhhhhhHH', '....HHHHHHH'],
  diamond: ['', '', '....HHHHHHHH', '...HwwhhhhhhH', '..HwwhhhhhhhhH', '..HHHHHHHHHHHH', '..HwhHhhhhHhhH', '...HwhHhhHhhH', '....HwHhhHhH', '.....HhHHhH', '......HhhH', '.......HH'],
  torch: ['', '', '......yyyy', '......ywwy', '......ywwy', '......yyyy', '......bBBB', '......bBBB', '......bBBB', '......bBBB', '......bBBB', '......bBBB', '......bBBB', '......bBBB'],
  mold: ['', '', '....HHHHH', '...HhhhhhHH', '..HhwhhHhhhH', '..HhhhhhhhhHH', '.HhhHhhhwhhhH', '.HhhhhhhhhhhH', '.HhwhhhHhhhH', '..HhhhhhhhhH', '...HHhhHHHH', '.....HH'],
  bread: ['', '', '', '.........HHHH', '.......HHhwhhH', '.....HHhwhhhhH', '...HHhwhhhhhhH', '..HhwhhhhhhhH', '.HhwhhhhhhhH', '.HhhhhhhhHH', '.HhhhhhHH', '..HHHHH'],
  string: ['', '..ww......ww', '....w....w..w', '.....w..w....w', '......ww.....w', '.....w..w...w', '....w....www', '...w', '..w...www', '..w..w...w', '...ww.....w', '..........w', '.........w', '.......ww'],
  feather: ['', '...........www', '.........wwhhw', '........whhhhw', '.......whhBhw', '......whhBhhw', '.....whhBhhw', '.....whBhhw', '....whBhhw', '....wBhww', '....Bww', '...B', '..B'],
  door: ['...HHHHHHHHH', '...HhhhHhhhH', '...HhwhHhwhH', '...HhhhHhhhH', '...HHHHHHHHH', '...HhhhhhhhH', '...HhhhhhhhH', '...HhhhhhGhH', '...HhhhhhhhH', '...HHHHHHHHH', '...HhhhHhhhH', '...HhhhHhhhH', '...HhhhHhhhH', '...HhhhHhhhH', '...HHHHHHHHH'],
  flower: ['', '.....HHH', '....HhhhH', '..HHHhyhHHH', '..HhhyyyhhH', '..HHHhyhHHH', '....HhhhH', '.....HHH', '......s', '......s.ss', '......sss', '...ss.s', '....sss', '......s', '......s'],
  letter: ['', '', '', '.HHHHHHHHHHHHHH', '.HHwwwwwwwwwwHH', '.HwHHwwwwwwHHwH', '.HwwwHHwwHHwwwH', '.HwwwwwHHwwwwwH', '.HwwwwwrrwwwwwH', '.HwwwwwrrwwwwwH', '.HwwwwwwwwwwwwH', '.HwwwwwwwwwwwwH', '.HHHHHHHHHHHHHH'],
  rock: ['', '', '', '', '......HHHHH', '....HHhwwhhH', '...HhwwhhhhhH', '..HhhhhhhhhhhH', '.HhhhhhhhHhhhH', '.HhhHhhhhhhhhH', '.HhhhhhhhhhhhH', '..HHHHHHHHHHH'],
  fish: ['', '', '', '', '.....HHHHHH', '.H..HhhhhhhHH', '.HHHhhwhhhhhhH', '.HhhhhhwhhhBhH', '.HHHhhwhhhhhhH', '.H..HhhhhhhHH', '.....HHHHHH'],
};
const PAL = { coal: ['#16181d', '#33363d'], iron: ['#8f6147', '#d8a37c'], diamond: ['#1b8794', '#5fe3e0'], mold: ['#4c6b38', '#93b86c'], bread: ['#6e431a', '#c98a3c'], string: ['#888', '#ddd'], feather: ['#8a8f99', '#d8dde4'], door: ['#5e3c1d', '#b07b42'], flower: ['#8f2c58', '#f07ab0'], letter: ['#6b6556', '#eee'], rock: ['#4d515a', '#8f949e'], fish: ['#35566b', '#7fa9bd'], leather: ['#57341b', '#9a6238'], tierIron: ['#6b727c', '#cfd6de'], tierDiamond: ['#1b8794', '#5fe0dc'] };
const shade = { b: '#6b4326', B: '#8f5f35', G: '#caa24a', w: '#ffffff', y: '#ffb53c', s: '#4f9a3c', r: '#d23f34' };
function hat(q, h, col) {
  const R = (c, ...a) => { q.fillStyle = c; q.fillRect(...a); };
  if (h === 'cap') { R('#0006', 2, 11, 13, 1); R(col, 3, 5, 8, 6); R(col, 4, 4, 6, 1); R(col, 11, 9, 4, 2); R('#ffffff50', 4, 5, 2, 3); R('#00000030', 3, 10, 12, 1); }
  if (h === 'crown') { R('#ffc93c', 2, 8, 12, 5); for (const x of [2, 7, 12]) R('#ffc93c', x, 4, 2, 4); R('#c98f16', 2, 12, 12, 1); R('#e4574c', 7, 9, 2, 2); R('#3fa9d8', 3, 9, 2, 2); R('#3fa9d8', 11, 9, 2, 2); }
  if (h === 'chef') { R('#fff', 2, 3, 12, 6); R('#fff', 4, 2, 8, 1); R('#e3e6ec', 4, 9, 8, 4); R('#c4cad4', 4, 12, 8, 1); R('#d5dae2', 6, 5, 1, 4); R('#d5dae2', 10, 5, 1, 4); }
  if (h === 'horns') { R('#f5ead0', 2, 3, 2, 6); R('#f5ead0', 12, 3, 2, 6); R('#c9b98f', 3, 8, 3, 3); R('#c9b98f', 10, 8, 3, 3); R('#6b4326', 5, 10, 6, 2); }
  if (h === 'bucket') { R('#7c858f', 2, 3, 12, 2); R('#9aa3ad', 3, 5, 10, 8); R('#c2cad2', 4, 5, 2, 8); R('#7c858f', 4, 13, 8, 1); }
  if (h === 'top') { R('#4a5060', 4, 2, 8, 10); R('#23262e', 5, 3, 7, 9); R('#e4574c', 4, 9, 8, 2); R('#4a5060', 1, 12, 14, 2); }
  if (h === 'band') { R('#ff5a36', 1, 6, 12, 3); R('#c23a1b', 1, 8, 12, 1); R('#ff5a36', 12, 9, 2, 4); R('#c23a1b', 14, 8, 1, 4); }
}
// tiles: the world's texture sheet; face: which tiles a block uses
export function icon(item, look, tiles, face) {
  const key = `${item.id}|${item.tier || ''}|${item.hat ? item.hat + look.shirt : ''}`; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'), b = ITEMS[item.id].block, q = c.getContext('2d');
  if (b) {
    c.width = c.height = 64; q.imageSmoothingEnabled = false; const f = face(b), [top, side] = Array.isArray(f) ? [f[0], f[2]] : [f, f];
    const F = (t, dark, ...m) => { q.setTransform(...m); q.drawImage(tiles, t % 8 * 32 + 8, (t >> 3) * 32 + 8, 16, 16, 0, 0, 16, 16); q.fillStyle = `rgba(0,0,0,${dark})`; q.fillRect(0, 0, 16, 16); };
    F(top, 0, 1.75, .875, -1.75, .875, 32, 4); F(side, .2, 1.75, .875, 0, 1.875, 4, 18); F(side, .42, 1.75, -.875, 0, 1.875, 32, 32);
  } else {
    c.width = c.height = 16;
    if (item.id === 'hat') hat(q, item.hat, look.shirt);
    else { const [H, h] = PAL[item.tier ? { leather: 'leather', iron: 'tierIron', diamond: 'tierDiamond' }[item.tier] : item.id] || ['#000', TIER.iron]; SPR[item.id].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') return; q.fillStyle = ch === 'H' ? H : ch === 'h' ? h : shade[ch]; q.fillRect(x, y, 1, 1); })); }
  }
  const url = c.toDataURL(); cache.set(key, url); return url;
}
