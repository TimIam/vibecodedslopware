// Aisle of the Damned: every 2D icon in the game, as inline SVG. The pictures themselves are painted (js/ui-icons-art.js,
// assets/ui/); the glyphs drawn below stand in wherever there is no picture.
// One hidden <svg> holds the shared gradients; each icon is a 48x48 tile: a lit background in a palette, a glyph
// built from the shapes below with a dark outline and a drop shadow, and a gloss band on top.
//   abilityIcon(ability, classId)  itemIcon(item)  slotIcon(slot)  classCrest(id)  raceCrest(id)  mobIcon(entity)
//   profIcon(id)  fixtureIcon(type)  menuIcon(name)  glyph(name, palette)

import { MATERIALS } from './items.js';
import * as Art from './ui-icons-art.js';   // the painted pictures (second art pass)
import { foodArt, foodPicture, FARM_PICTURES, FARM_TILE } from './ui-icons-food.js';   // fish, dishes, the pantry and the Fishing and Cooking badges
import { legendaryDefs, legendaryIcon } from './ui-legendary.js';
import { lookId } from './siege/art/gear/index.js';
export { legendaryIcon };

// ---------------------------------------------------------------- shared paint
const FILLS = {
  steel: ['#f4f8fc', '#aab6c4', '#5c6878'], iron: ['#8a8f9a', '#565b66', '#2c2f38'], gold: ['#fff1a8', '#f0b93a', '#a8690f'],
  wood: ['#d9a066', '#9a6234', '#5a3418'], leather: ['#b98a5a', '#7d5230', '#44290f'], paper: ['#fffdf2', '#efe4c8', '#c9b88e'],
  bone: ['#fffaf0', '#e6dcc6', '#b3a488'], red: ['#ff8a70', '#d8392c', '#8a1410'], green: ['#b6f58a', '#4fc24a', '#1c7026'],
  blue: ['#9fd4ff', '#3d8be6', '#173f96'], purple: ['#e0b0ff', '#9a4fe0', '#4a1a86'], teal: ['#aef7ea', '#34c8b4', '#0f6e68'],
  pink: ['#ffd0e6', '#f078b0', '#a82e68'], orange: ['#ffd08a', '#f08a2a', '#a04a08'], yellow: ['#fffbc0', '#ffd83a', '#c8900a'],
  glass: ['#f2fbff', '#bfe2f2', '#7fa8c0'], dark: ['#5a4a58', '#2e2430', '#140e16'], tan: ['#f0d8a8', '#cfa56a', '#8a6230'],
};
const PALS = {
  navy: ['#4f78c8', '#1d2f66', '#0b1230'], crimson: ['#d85a48', '#7a1c18', '#2c0808'], amber: ['#f0b848', '#8a5a14', '#33200a'],
  violet: ['#8a62c8', '#3a2470', '#150c30'], rust: ['#d8884a', '#7a4018', '#2c1608'], plum: ['#b858b8', '#5a1f66', '#200a28'],
  teal: ['#48b8b0', '#14605e', '#062624'], forest: ['#6ac86a', '#22682c', '#0a2810'], rose: ['#f08ab0', '#8a2c58', '#300e20'],
  sand: ['#d8c088', '#7a6434', '#2c2410'], slate: ['#7a8698', '#343c4c', '#12151c'], crate: ['#b08a5c', '#5a4026', '#20160c'],
  heal: ['#8af08a', '#1f8a3a', '#082c14'], cc: ['#c88af8', '#5a2a9a', '#1c0c38'], buff: ['#ffe07a', '#a8780f', '#3a2804'],
  util: ['#7ad8f0', '#1c6a8a', '#08242e'], dark: ['#5a5068', '#231d30', '#0a0810'], blood: ['#c84038', '#5a100e', '#1c0404'],
  frost: ['#b8e8ff', '#3a7ab0', '#0e2840'], void: ['#3a3440', '#16131c', '#060508'],
};
// tiles behind gear, by quality
Object.assign(PALS, {
  'q-poor': ['#8c8a86', '#4a4844', '#1c1a18'], 'q-common': ['#b8a88a', '#5e4e38', '#241a10'], 'q-uncommon': ['#74c86a', '#1f6a30', '#08240f'], 'q-rare': ['#6ab0f4', '#1c4c98', '#081a3c'],
  'q-epic': ['#c48af4', '#5c2496', '#200a3c'], 'q-legendary': ['#ffb45a', '#a84a0c', '#3a1404'], 'q-masterwork': ['#ffe88a', '#a87a0c', '#3a2404'],
});
const INK = '#170e08';

let defsDone = false;
export function ensureDefs(doc = globalThis.document) {
  if (defsDone || !doc?.body) return;
  defsDone = true;
  const lin = (id, [a, b, c]) => `<linearGradient id="f-${id}" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  const rad = (id, [a, b, c]) => `<radialGradient id="bg-${id}" cx=".5" cy=".36" r=".82"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
  const holder = doc.createElement('div');
  holder.innerHTML = `<svg id="ui-defs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>
    ${Object.entries(FILLS).map(([k, v]) => lin(k, v)).join('')}${Object.entries(PALS).map(([k, v]) => rad(k, v)).join('')}
    <radialGradient id="ic-vig" cx=".5" cy=".5" r=".72"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>
    <radialGradient id="ic-pool"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="ic-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient>
    <filter id="ic-sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.1" flood-color="#000" flood-opacity=".7"/></filter>
    ${legendaryDefs()}
  </defs></svg>`;
  doc.body.appendChild(holder.firstChild);
}

// ---------------------------------------------------------------- shape helpers (all glyphs are centred on 0,0, about +-17)
const fillOf = k => (k[0] === '#' || k === 'none' ? k : `url(#f-${k})`);
const P = (k, d, x = '') => `<path fill="${fillOf(k)}" d="${d}" ${x}/>`;
const C = (k, cx, cy, r, x = '') => `<circle fill="${fillOf(k)}" cx="${cx}" cy="${cy}" r="${r}" ${x}/>`;
const E = (k, cx, cy, rx, ry, x = '') => `<ellipse fill="${fillOf(k)}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${x}/>`;
const L = (col, d, w = 3) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 2.6}"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
const T = (d, w = 1.1, col = INK, op = 0.6) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" opacity="${op}"/>`;
const HL = (d, op = 0.4) => `<path d="${d}" fill="#fff" stroke="none" opacity="${op}"/>`;
const SH = (d, op = 0.3) => `<path d="${d}" fill="#000" stroke="none" opacity="${op}"/>`;
const NS = 'stroke="none"';
const at = (x, y, s, r, body) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${body}</g>`;
const txt = (s, x, y, size, col = INK, x2 = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" font-family="Georgia, 'Times New Roman', serif" text-anchor="middle" fill="${col}" stroke="none" ${x2}>${s}</text>`;
function starPath(n, ro, ri, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const a = (rot + i * 180 / n) * Math.PI / 180, r = i % 2 ? ri : ro; d += (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); }
  return d + 'Z';
}
function gearPath(n, ri, ro) {
  let d = '';
  const step = 360 / n;
  for (let i = 0; i < n; i++) {
    const pts = [[-0.32, ri], [-0.2, ro], [0.2, ro], [0.32, ri]];
    for (const [o, r] of pts) { const a = (i + o) * step * Math.PI / 180; d += (d ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1); }
  }
  return d + 'Z';
}
const BURST = starPath(8, 11, 5.2);
const STAR4 = 'M0-7Q1.2-1.2 7 0Q1.2 1.2 0 7Q-1.2 1.2-7 0Q-1.2-1.2 0-7Z';
const STAR5 = starPath(5, 7, 3);
const PLUS = 'M-4-13H4V-4H13V4H4V13H-4V4H-13V-4H-4Z';
const HEART = 'M0 13C-17 2-13-12-5-12C-2-12 0-10 0-8C0-10 2-12 5-12C13-12 17 2 0 13Z';
const CHEV = 'M-6-11L4 0L-6 11H0L10 0L0-11Z';
const sparkle = (x, y, s = 0.5, col = '#fff') => at(x, y, s, 0, P(col, STAR4, NS));

// ---------------------------------------------------------------- base glyphs
const g = {};
g.shield = P('steel', 'M0-17L13-12V-1C13 8 6 14 0 17C-6 14-13 8-13-1V-12Z') + P('blue', 'M0-12.5L9-9V-1C9 5.5 4.5 10 0 12.5Z') + P('red', 'M0-12.5L-9-9V-1C-9 5.5-4.5 10 0 12.5Z') + HL('M-13-12L0-17V-14L-10.5-10V-1Q-10.5 3-9 6Q-13 2-13-1Z', 0.5);
g.towerShield = P('steel', 'M-11-16H11V6Q11 14 0 18Q-11 14-11 6Z') + P('gold', 'M-2.6-16H2.6V17H-2.6Z') + P('gold', 'M-11-5H11V0H-11Z') + C('gold', -7, -11, 1.5) + C('gold', 7, -11, 1.5) + HL('M-11-16H-7V10Q-11 9-11 6Z', 0.35);
g.sword = P('steel', 'M0-19L3.2-14V5H-3.2V-14Z') + T('M0-14V4', 1, '#fff', 0.7) + P('gold', 'M-8 5H8V8.5H-8Z') + P('leather', 'M-1.9 8.5H1.9V15H-1.9Z') + C('gold', 0, 16.5, 2.4);
g.dagger = P('steel', 'M0-17L3.8-7V4H-3.8V-7Z') + T('M0-11V3', 1, '#fff', 0.7) + P('gold', 'M-6.5 4H6.5V7H-6.5Z') + P('leather', 'M-1.9 7H1.9V14H-1.9Z') + C('gold', 0, 15.5, 2.2);
g.cleaver = P('steel', 'M-15-10H5V6H-15Z') + HL('M-15 2H5V6H-15Z', 0.55) + C(INK, -11, -6, 1.8, NS) + P('wood', 'M5-5H17V1H5Z') + C('gold', 8, -2, 1) + C('gold', 13, -2, 1);
g.mace = P('wood', 'M-1.9-3H1.9V18H-1.9Z') + P('steel', 'M-2.8-15L0-21L2.8-15Z') + P('steel', 'M-6.5-11.8L-12.5-9L-6.5-6.2Z') + P('steel', 'M6.5-11.8L12.5-9L6.5-6.2Z') + C('steel', 0, -9, 7.5) + C('#fff', -2.6, -11.6, 2.2, 'opacity=".55" ' + NS) + P('gold', 'M-2.6-3H2.6V0H-2.6Z');
g.mallet = P('wood', 'M-2-2H2V18H-2Z') + P('steel', 'M-11-15H11V-2H-11Z') + T('M-7-15V-2M-3-15V-2M1-15V-2M5-15V-2M9-15V-2M-11-10.6H11M-11-6.3H11', 1, INK, 0.5) + HL('M-11-15H11V-12.5H-11Z');
g.axe = P('wood', 'M-1.7-17H1.7V18H-1.7Z') + P('steel', 'M1.7-15Q13-16 15-1Q9-5 1.7-4Z') + P('steel', 'M-1.7-15Q-13-16-15-1Q-9-5-1.7-4Z') + HL('M12-9Q14.5-5 15-1Q13-2.4 11-3.2Z', 0.6) + HL('M-12-9Q-14.5-5-15-1Q-13-2.4-11-3.2Z', 0.6) + P('gold', 'M-2.7-19H2.7V-15H-2.7Z');
g.staff = P('wood', 'M-1.7-6H1.7V19H-1.7Z') + P('gold', 'M-6-5Q-9-12-3.4-17L-1.6-15Q-5.4-11-3-5Z') + P('gold', 'M6-5Q9-12 3.4-17L1.6-15Q5.4-11 3-5Z') + C('purple', 0, -11, 4.8) + C('#fff', -1.5, -12.6, 1.4, 'opacity=".7" ' + NS);
g.wand = P('wood', 'M-1.5-6H1.5V18H-1.5Z') + P('gold', 'M-2.1-8H2.1V-4H-2.1Z') + at(0, -13, 1.05, 0, P('yellow', STAR4));
g.bow = L('#b07a40', 'M-7-17Q15 0-7 17', 3.2) + T('M-7-17V17', 1, '#f4ecd8', 0.95) + P('paper', 'M-12-1H10V1H-12Z') + P('steel', 'M9-3.8L17 0L9 3.8Z') + P('red', 'M-15-3.4L-10-1V1L-15 3.4Z');
g.can = E('red', 0, 11, 8.5, 3.2) + P('red', 'M-8.5-10H8.5V11H-8.5Z') + P('paper', 'M-8.5-4H8.5V5H-8.5Z') + E('steel', 0, -10, 8.5, 3.2) + T('M-4 0.5H4', 1.4, '#c8323a', 0.9);
g.lute = P('wood', 'M-1.9-18H1.9V0H-1.9Z') + P('leather', 'M-3.4-21H3.4V-16H-3.4Z') + E('orange', 0, 7, 9.5, 10.5) + C(INK, 0, 5, 2.9, NS) + T('M-0.9-16V11M0.9-16V11', 0.6, '#fff', 0.8) + P('leather', 'M-4.5 11.5H4.5V13.5H-4.5Z') + HL('M-7 2Q-9.5 8-6 14Q-8.5 8-7 2Z', 0.5);
g.horn = P('gold', 'M-15 3Q-4 8 3-11L14-5Q10 15-13 11Z') + E('paper', 8.6, -8, 6, 3.2, 'transform="rotate(28 8.6 -8)"') + T('M-9 5.5L-8 10.5M-2 2L1 8', 1.3, '#7a4a08', 0.8) + HL('M-14 4Q-5 8 1-6Q-3 9-13 8Z', 0.35);
g.drum = P('red', 'M-12-6V7Q0 13 12 7V-6Z') + E('paper', 0, -6, 12, 4.6) + T('M-12-3L-8 7.5L-4-1.5L0 9L4-1.5L8 7.5L12-3', 1.2, '#ffd36b', 0.95) + P('wood', 'M-14-17L-12-18.6L1-8.4L-1-6.8Z') + P('wood', 'M14-17L12-18.6L-1-8.4L1-6.8Z');
g.tome = P('purple', 'M-11-14H10Q13-14 13-11V14H-11Z') + P('paper', 'M-11 10.5H13V14H-11Z') + SH('M-11-14H-7.5V10.5H-11Z', 0.35) + P('gold', 'M2-9L7-2.5L2 4L-3-2.5Z') + P('gold', 'M9-14H13V-10Z') + T('M-11 12.2H13', 0.7, INK, 0.5);
g.chalice = P('gold', 'M-9-13H9Q9-1 0 1Q-9-1-9-13Z') + E('red', 0, -13, 9, 2.6) + P('gold', 'M-1.9 1H1.9V10H-1.9Z') + P('gold', 'M-7 10H7V13.5H-7Z') + C('blue', 0, -6, 2.3) + HL('M-8-11Q-7.5-3-3-0.5Q-6.5-4-6-11Z', 0.5);
g.helm = m => SH('M-4.5-4H4.5V8H-4.5Z', 0.75) + P(m, 'M-12 8V-3C-12-11-6-16 0-16S12-11 12-3V8H4.5V-2H-4.5V8Z') + P('gold', 'M-12-6H12V-2.6H-12Z') + P('red', 'M-1-16Q4-23 12-19Q8-17.5 6-12Q3-15-1-16Z') + HL('M-10-6Q-9-12-3-14.5Q-7-11-7.5-6Z', 0.5);
g.hood = m => P(m, 'M0-16C-12-16-15-3-13 14H13C15-3 12-16 0-16Z') + P('#0c080c', 'M0-9C-6.5-9-7.5 0-6.5 9H6.5C7.5 0 6.5-9 0-9Z') + C('#ffe27a', -2.8, -1, 1.3, NS) + C('#ffe27a', 2.8, -1, 1.3, NS) + HL('M-10-8Q-8-14-2-15Q-7-12-8-6Z', 0.35);
g.shoulders = m => P(m, 'M-15 6Q-6 2 3 4Q10 3 15 6V13Q9 9 3 11Q-6 9-15 14Z') + P(m, 'M-15 4C-15-9-7-15 1-15C9-15 15-9 15 3Q8-1 0 1Q-8 2-15 4Z') + P('gold', 'M-15 4Q-8 2 0 1Q8-1 15 3V6Q8 3 0 4Q-8 5-15 7Z') + C('gold', -8, -5, 1.7) + C('gold', 0, -8, 1.7) + C('gold', 8, -5, 1.7) + HL('M-13-2Q-11-10-3-13Q-9-9-10 0Z', 0.45);
g.chest = m => P(m, 'M-12-13L-5-15Q0-10 5-15L12-13L15-4L9-1V14H-9V-1L-15-4Z') + T('M0-11V8', 1.1) + P('leather', 'M-9 8H9V11.4H-9Z') + P('gold', 'M-2.4 7.4H2.4V12H-2.4Z') + HL('M-11-12L-6-13.6Q-8-8-8 2L-13-5Z', 0.4);
g.gloves = m => P(m, 'M-6 15V2Q-13 0-11-6Q-8-9-6-4V-9C-6-17 8-17 8-9V15Z') + P('leather', 'M-7.5 9.5H9.5V15H-7.5Z') + T('M-6-4V3', 1.1) + HL('M-4-9Q-3-14 2-14.6Q-2-12-2.4-6Z', 0.45);
g.belt = P('leather', 'M-17-4.5H17V4.5H-17Z') + T('M-17-2.6H-7M7-2.6H17M-17 2.6H-7M7 2.6H17', 0.8, '#f4d8a8', 0.6) + P('gold', 'M-6.5-8H6.5V8H-6.5Z') + SH('M-3.4-5H3.4V5H-3.4Z', 0.7) + P('gold', 'M-1-1.1H7V1.1H-1Z');
g.legs = m => P(m, 'M-10-15H10L12.5 15H3.5L0-2L-3.5 15H-12.5Z') + P('leather', 'M-10-15H10V-11.4H-10Z') + C('gold', 0, -13.2, 1.3) + HL('M-9-11L-5-11L-8 14H-11.5Z', 0.3);
g.boots = m => P(m, 'M-7-16H4V2L13 7V13H-7Z') + P('iron', 'M-8 11.5H14V15.4H-8Z') + P('leather', 'M-8-16H5V-12.4H-8Z') + T('M-2-9H4M-2-5H4M-2-1H4', 1, INK, 0.5) + HL('M-6-12H-3V10H-6Z', 0.3);
g.neck = L('#f2c14e', 'M-10-15Q-13 3 0 7Q13 3 10-15', 1.7) + P('blue', 'M0 3L5.6 9.5L0 16.4L-5.6 9.5Z') + HL('M0 3L-5.6 9.5H0Z', 0.4) + C('gold', 0, 3.4, 1.7);
g.ring = `<path fill="url(#f-gold)" fill-rule="evenodd" d="M-10 4a10 10 0 1 0 20 0a10 10 0 1 0-20 0ZM-6 4a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z"/>` + P('red', 'M0-15L5.6-9.4L0-3.8L-5.6-9.4Z') + HL('M0-15L-5.6-9.4H0Z', 0.45);
g.trinket = P('red', 'M-5.5-18H5.5L3.2-8H-3.2Z') + C('gold', 0, 3, 10.4) + C('#a8690f', 0, 3, 7.4, 'opacity=".55" ' + NS) + at(0, 3, 0.95, 0, P('paper', STAR5)) + HL('M-9 0Q-7-6 0-7.4Q-5-4-6.5 1Z', 0.5);
g.potion = liquid => P('wood', 'M-3.6-18H3.6V-14H-3.6Z') + P('glass', 'M-3-14H3V-7L10 7Q12 14 5 14H-5Q-12 14-10 7L-3-7Z') + P(liquid, 'M-6.8 0H6.8L10 7Q12 14 5 14H-5Q-12 14-10 7Z') + HL('M-7 5Q-9 10-5 12Q-7 9-5.6 5Z', 0.6) + C('#fff', 2, 6, 1.2, 'opacity=".6" ' + NS) + C('#fff', 4.6, 10, 0.8, 'opacity=".6" ' + NS);
g.herb = L('#3f8a3a', 'M0 17Q-2 2 3-13', 1.5) + P('green', 'M2-13Q10-18 14-9Q6-5 2-13Z') + P('green', 'M0-4Q-10-11-14-2Q-6 2 0-4Z') + P('green', 'M0 5Q9-1 14 7Q6 11 0 5Z') + P('green', 'M-1 11Q-8 7-12 13Q-5 16-1 11Z');
g.log = P('wood', 'M-13-6H9V9H-13Z') + E('wood', -13, 1.5, 3.6, 7.5) + E('tan', 9, 1.5, 4.2, 7.5) + T('M9-2.5a2 4 0 1 0 .1 0M-8-6V-1M-2 2V9M3-6V0', 1, INK, 0.5) + P('green', 'M-4-6Q-2-13 5-12Q2-8-1-6Z');
g.pick = P('wood', 'M-1.7-9H1.7V18H-1.7Z') + P('steel', 'M-16-5Q0-19 16-5Q0-11-16-5Z') + P('gold', 'M-2.6-13.4H2.6V-8.6H-2.6Z');
g.ore = col => P('iron', 'M-13 8L-10-6L-1-13L10-8L14 4L7 13L-7 13Z') + T('M-10-6L-2 0L-1-13M-2 0L10-8M-2 0L-7 13M-2 0L7 13M-2 0L14 4', 1, INK, 0.45) + P(col, 'M-7-4L-3-8L0-3L-4 0Z') + P(col, 'M4 2L9-1L10.5 6L6 8Z') + P(col, 'M-6 6L-2 5L-3 10.5Z') + sparkle(6, -6, 0.42);
g.gem = col => P(col, 'M-9-9H9L15-1L0 15L-15-1Z') + T('M-15-1H15M-9-9L-5-1L0 15L5-1L9-9M0-9L-5-1M0-9L5-1', 1, '#fff', 0.55) + HL('M-9-9H0L-5-1H-15Z', 0.3) + sparkle(9, -11, 0.5);
g.hide = col => P(col, 'M-10-15L-3-11H3L10-15L8-5L15 0L8 4L10 15L3 11H-3L-10 15L-8 4L-15 0L-8-5Z') + T('M0-10V10', 1, INK, 0.35) + SH('M-5-4a2.4 1.8 0 1 0 .1 0ZM4 3a2.8 2 0 1 0 .1 0Z', 0.25) + HL('M-9-13L-4-10L-6-4L-8-5Z', 0.35);
g.cloth = col => P(col, 'M9 8V16Q4 12.5 0 16V8Z') + P(col, 'M-13-9H9Q14-9 14-4V9H-13Z') + E(col, -13, 0, 3.6, 9) + T('M-6-9V9M1-9V9M8-9V9', 1, INK, 0.3) + HL('M-12-8H9Q12-8 13-5H-12Z', 0.35) + T('M-13-4a1.6 4 0 1 0 .1 0', 0.9, INK, 0.5);
g.pouch = col => P('leather', 'M-9 15Q-15 2-5-5H5Q15 2 9 15Z') + P('leather', 'M-5-5L-7.4-11H7.4L5-5Z') + T('M-6.4-5H6.4', 1.8, '#f2c14e', 1) + at(0, 5, 0.85, 0, P(col, STAR4)) + sparkle(-10, -13, 0.45, '#fff') + sparkle(11, -10, 0.35, '#fff');
g.crystal = col => P(col, 'M-3 15L-7-3L-1-17L5-3L3 15Z') + P(col, 'M3 15L6 1L11-5L14 3L10 15Z') + P(col, 'M-3 15L-8 3L-13 7L-11 15Z') + T('M-1-17V15M11-5V15M-13 7L-9 15', 0.9, '#fff', 0.55) + sparkle(8, -12, 0.5);
g.spool = P('wood', 'M-9-15H9V-11H-9Z') + P('red', 'M-7-11H7V11H-7Z') + T('M-7-7L7-3M-7-1L7 3M-7 5L7 9', 1, '#fff', 0.5) + P('wood', 'M-9 11H9V15H-9Z') + P('steel', 'M10-12L11.4-12L14 12L13 13Z');
g.vial = P('wood', 'M-3-18H3V-13.5H-3Z') + P('glass', 'M-4-12H4V10Q4 15 0 15Q-4 15-4 10Z') + P('glass', 'M-5.6-13.5H5.6V-11H-5.6Z') + HL('M-2.6-9H-1V10Q-2.6 10-2.6 8Z', 0.7);
g.jar = (col, lid = 'gold') => P(lid, 'M-9-15H9V-10H-9Z') + P('glass', 'M-10-10H10Q12-8 12-5V11Q12 15 8 15H-8Q-12 15-12 11V-5Q-12-8-10-10Z') + P(col, 'M-12-3H12V11Q12 15 8 15H-8Q-12 15-12 11Z') + P('paper', 'M-7 1H7V9H-7Z') + T('M-4 4H4M-4 6.4H2', 0.9, INK, 0.5) + HL('M-10-7Q-10.5 4-10 11Q-8.5 4-8-8Z', 0.6);
g.sack = (col, mark = '') => P(col, 'M-6-8L-9-15Q0-12 9-15L6-8Z') + P(col, 'M-10 15Q-17 0-6-8H6Q17 0 10 15Z') + T('M-6.5-8H6.5', 2, '#8a5a2a', 1) + HL('M-9 10Q-12 0-5-6Q-8 0-7 10Z', 0.35) + mark;
g.bottle = col => P('gold', 'M-3-18H3V-14.5H-3Z') + P(col, 'M-2.6-14.5H2.6V-8Q8-5 8 1V13Q8 15 6 15H-6Q-8 15-8 13V1Q-8-5-2.6-8Z') + P('paper', 'M-8 2H8V10H-8Z') + T('M-4 5H4M-4 7.4H1', 0.9, INK, 0.5) + HL('M-5.6-3Q-6.4 0-6.4 13Q-5 6-4-5Z', 0.55);
g.sodacan = col => E(col, 0, 12, 8.5, 3.2) + P(col, 'M-8.5-11H8.5V12H-8.5Z') + E('steel', 0, -11, 8.5, 3.2) + P('paper', 'M-8.5-2L8.5-6V3L-8.5 7Z', 'opacity=".9"') + HL('M-7-8H-4.6V11H-7Z', 0.5) + L('#ff6a8a', 'M2-11L6-19', 1.3);
g.egg = E('bone', 0, 1.5, 10.5, 13.5) + SH('M-4-4a1.4 1.4 0 1 0 .1 0ZM3 3a1.8 1.8 0 1 0 .1 0ZM-3 8a1.2 1.2 0 1 0 .1 0ZM5-6a1 1 0 1 0 .1 0Z', 0.3) + HL('M-7-2Q-6-9 -1-10.5Q-5-7-5.4 0Z', 0.7);
g.candy = P('pink', 'M-8 0L-16-6.5V6.5Z') + P('pink', 'M8 0L16-6.5V6.5Z') + C('pink', 0, 0, 8.6) + T('M-5-7Q2 0-5 7M1-8.4Q8 0 1 8.4', 1.6, '#fff', 0.7) + HL('M-6-3Q-4-7 0-7.6Q-3-5-4-2Z', 0.6);
g.ticket = P('gold', 'M-15-8H15V-3Q12-3 12 0Q12 3 15 3V8H-15V3Q-12 3-12 0Q-12-3-15-3Z') + T('M-6-8V8', 1, INK, 0.5) + txt('%', 3, 4.6, 12, '#7a3a08') + HL('M-14-7H14V-4.6H-14Z', 0.4);
g.mushroom = (cap = 'red') => P('bone', 'M-4 0H4L6.4 14H-6.4Z') + P(cap, 'M-15 2Q-14-15 0-15Q14-15 15 2Q0-2.6-15 2Z') + C('paper', -6, -6.5, 2.5) + C('paper', 4, -9.5, 1.9) + C('paper', 8.4, -3.4, 2) + SH('M-5 1Q0 0 5 1L5.4 4H-5.4Z', 0.3);
g.batwing = P('purple', 'M-15-12Q-4-12 2-4L15-8Q12-2 14 4Q8 2 6 8Q2 5-1 11Q-4 6-8 9Q-8 0-15-12Z') + T('M-15-12Q-4-8 6 8M-15-12Q-2-6 14 4M-15-12Q-8-2-1 11', 1, INK, 0.5) + HL('M-14-11.4Q-5-11 1-4Q-6-9-12-9Z', 0.4);
g.pepper = P('red', 'M-4-9Q7-12 11-3Q15 7 5 13Q-3 17-14 13Q-3 11 0 3Q1-4-4-9Z') + P('green', 'M-6-9Q-5-16 0-17.4L2.4-14.4Q-1.6-13-1.4-7.6Z') + HL('M0-8Q7-8 9-2Q5-6 0-6Z', 0.55);
g.teeth = P('red', 'M-14-10H14V-3H-14Z') + P('bone', 'M-13-3L-9.4 9L-5.8-3Z') + P('bone', 'M-5.8-3L-1 13L3.8-3Z') + P('bone', 'M3.8-3L8.2 9L12.6-3Z') + HL('M-14-10H14V-8H-14Z', 0.3);
g.bone = P('bone', 'M-9-2.6C-9-7.4-15.4-7.4-15.4-3C-15.4-1.5-14.4-0.5-13.2 0C-14.4 0.5-15.4 1.5-15.4 3C-15.4 7.4-9 7.4-9 2.6H9C9 7.4 15.4 7.4 15.4 3C15.4 1.5 14.4 0.5 13.2 0C14.4-0.5 15.4-1.5 15.4-3C15.4-7.4 9-7.4 9-2.6Z');
g.crate = P('tan', 'M-13-6L0-13L13-6L0 1Z') + P('wood', 'M-13-6L0 1V15L-13 8Z') + P('leather', 'M13-6L0 1V15L13 8Z') + T('M-13 1L0 8L13 1M-6.5-9.5L6.5-2.5', 1, INK, 0.45);
g.box = col => P('tan', 'M-12-8H12V-3H-12Z') + P(col, 'M-11-3H11V14H-11Z') + P('paper', 'M-5 2H5V9H-5Z') + T('M0-8V-3', 1.4, '#c8323a', 0.9) + HL('M-11-3H-8V14H-11Z', 0.3);
g.cart = L('#cfd6de', 'M-17-11H-12L-8 6H10', 1.6) + P('steel', 'M-11-6H15L11.6 5H-8.4Z') + T('M-5-6L-3.6 5M1-6L1.4 5M7-6L6.4 5M-10-1H13.6', 1, INK, 0.5) + C('iron', -5, 12, 3) + C('iron', 8, 12, 3) + C('steel', -5, 12, 1, NS) + C('steel', 8, 12, 1, NS) + L('#cfd6de', 'M-8 6L-6 9H10', 1.2);
g.heart = P('red', HEART) + HL('M-5-10Q-11-10-11-3Q-9-7-4-8Z', 0.55);
g.fist = P('tan', 'M-8 8H6V17H-8Z') + P('tan', 'M-11-9Q-11-13.5-7-13.5H8Q12-13.5 12-9V3Q12 8 7 8H-11Z') + T('M-5-13V-3M1-13V-3M7-13V-3', 1.2, INK, 0.55) + P('tan', 'M-11 0H4Q8 0 8 4Q8 8 4 8H-11Z') + HL('M-10-12H10V-10H-10Z', 0.35);
g.mask = P('dark', 'M-16-3Q-8-10 0-5Q8-10 16-3Q14 7 5 5Q0 0-5 5Q-14 7-16-3Z') + E('#ffe27a', -7.4, -1, 3.4, 2.2, NS) + E('#ffe27a', 7.4, -1, 3.4, 2.2, NS) + T('M-16-3L-19-8M16-3L19-8', 1.4, '#2e2430', 1) + HL('M-14-3Q-8-8-2-5Q-8-6.4-13-1Z', 0.3);
g.clipboard = marks => P('wood', 'M-11-13H11V16H-11Z') + P('paper', 'M-8-9H8V13H-8Z') + P('steel', 'M-5-16.4H5V-10.4H-5Z') + marks;
g.megaphone = P('iron', 'M-7 4V12H-3V5Z') + P('red', 'M-12-4L8-13V13L-12 4Z') + P('paper', 'M8-13H11V13H8Z') + P('iron', 'M-16-3.4H-12V3.4H-16Z') + HL('M-11-3.4L7-11.4V-8L-11-1Z', 0.4) + T('M14-6Q18 0 14 6', 1.6, '#fff', 0.9) + T('M17-10Q23 0 17 10', 1.4, '#fff', 0.6);
g.cooker = L('#fff', 'M-6-9Q-9-12.5-6-15.5M0-10Q-3-13.5 0-17M6-9Q3-12.5 6-15.5', 2) + P('wood', 'M-17 0H17V4.4H-17Z') + P('red', 'M-13-3H13V8Q13 14 6 14H-6Q-13 14-13 8Z') + P('paper', 'M-14-6.4H14V-2H-14Z') + P('gold', 'M-3-9H3V-6H-3Z') + C('gold', 0, 6.4, 3) + HL('M-11 0H-8V8Q-8 11-6 12Q-11 11.6-11 7Z', 0.4);
g.bell = C('gold', 0, 12.4, 2.8) + P('gold', 'M0-16Q2.4-16 2.4-12.6C9.4-10.4 9.4 0 10.4 5L13.6 9.4H-13.6L-10.4 5C-9.4 0-9.4-10.4-2.4-12.6Q-2.4-16 0-16Z') + HL('M-7 4Q-7-7-2-10.6Q-5-5-4.4 5Z', 0.5) + T('M-13 9.4H13', 1, INK, 0.5);
g.hardhat = P('yellow', 'M-12 4C-12-9-5-14 0-14S12-9 12 4Z') + P('yellow', 'M-2.4-15.4H2.4V4H-2.4Z') + P('yellow', 'M-16 4H16V8.4H-16Z') + HL('M-10 2Q-10-8-4-11.6Q-7-6-7.4 2Z', 0.5) + P('paper', PLUS, 'transform="translate(7 -3) scale(.3)"');
g.clock = C('gold', 0, 0, 14.5) + C('paper', 0, 0, 11.4) + T('M0-9.4V-7.6M0 9.4V7.6M-9.4 0H-7.6M9.4 0H7.6', 1.4, INK, 0.7) + T('M0-7V0L5.4 3.6', 1.9, INK, 1) + C(INK, 0, 0, 1.3, NS);
g.flame = P('orange', 'M0-17C6-9 12-4 10 6C9 13 4 16.4 0 16.4C-5 16.4-10 12-10 5C-10 0-6-3-5-8C-2-5-1-4 0-17Z') + P('yellow', 'M0 0C4 4 5 8 3 12C1 15-3 15-4 11C-5 7-1 5 0 0Z', NS);
g.saw = P('steel', starPath(14, 15.5, 11.4)) + C('iron', 0, 0, 7) + C('steel', 0, 0, 2.6) + HL('M-9-6Q-6-10 0-11Q-5-8-7-4Z', 0.5);
g.gear = (col = 'gold') => P(col, gearPath(8, 10.6, 15.4)) + C('#000', 0, 0, 4.6, 'opacity=".55"') + T('M0 0m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 0.9, INK, 0.35);
g.hook = P('wood', 'M-5-19H9V-14.6H-5Z') + L('#cfd6de', 'M2-14V1Q2 12-6.6 12Q-14 12-14 3.4', 3.4) + P('steel', 'M-16.4 4L-14-4L-11.4 4Z');
g.rope = L('#c8323a', 'M-10-7Q0 9 10-7', 3.2) + P('gold', 'M-13-9H-9V13H-13Z') + C('gold', -11, -12, 3.3) + P('gold', 'M-15.4 13H-6.6V16.4H-15.4Z') + P('gold', 'M9-9H13V13H9Z') + C('gold', 11, -12, 3.3) + P('gold', 'M6.6 13H15.4V16.4H6.6Z');
g.door = P('wood', 'M-15-16H1V16H-15Z') + SH('M-12.4-13H-1.6V13H-12.4Z', 0.25) + C('gold', -3.4, 1, 1.6) + P('yellow', 'M-1-4H8V-10L18 0L8 10V4H-1Z');
g.envelope = P('paper', 'M-15-10H15V11H-15Z') + T('M-15-10L0 3L15-10M-15 11L-4-1M15 11L4-1', 1.1, INK, 0.5) + C('red', 0, 4, 4.6) + txt('!', 0, 7.4, 8.4, '#fff');
g.hourglass = P('gold', 'M-10-16H10V-12.4H-10Z') + P('gold', 'M-10 12.4H10V16H-10Z') + P('glass', 'M-7.4-12.4H7.4Q7.4-4 1.4 0Q7.4 4 7.4 12.4H-7.4Q-7.4 4-1.4 0Q-7.4-4-7.4-12.4Z') + P('yellow', 'M-5.4 12.4Q0 2.6 5.4 12.4Z', NS) + P('yellow', 'M-5-8H5Q3.4-3 0-1Q-3.4-3-5-8Z', NS) + T('M0-1V8', 1, '#c8900a', 0.9);
g.shrink = P('paper', 'M-4.4-4.4H4.4V4.4H-4.4Z') + P('purple', 'M-5-17H5L0-8.4Z') + P('purple', 'M-5 17H5L0 8.4Z') + P('purple', 'M-17-5V5L-8.4 0Z') + P('purple', 'M17-5V5L8.4 0Z') + txt('$', 0, 3.2, 8, '#5a1f66');
g.magnifier = P('wood', 'M3.4 5.6L5.6 3.4L17 14.8L14.8 17Z') + C('gold', -3, -3, 11) + C('glass', -3, -3, 8) + HL('M-9-5Q-8-9-3-10Q-6.4-7.6-7.4-4Z', 0.8) + T('M-7-1H1M-7 1.6H-1', 0.9, INK, 0.45);
g.uturn = L('#4fd0c0', 'M-8 15V-2Q-8-12 2-12Q12-12 12-2V4', 4) + P('teal', 'M4.4 2H19.6L12 12.4Z');
g.pricetag = P('paper', 'M-15 0L-6-10H14V10H-6Z') + C(INK, -7, 0, 2.2, 'opacity=".8"') + T('M0-4H9M0 0H9M0 4H6', 1.2, INK, 0.5) + HL('M-6-10H14V-7.6H-7.6Z', 0.5);
g.bolt = P('yellow', 'M3-17L-9 2H-1L-4 17L9-3H1Z');
g.receipt = P('paper', 'M-9-16H9V13L6 16L3 13L0 16L-3 13L-6 16L-9 13Z') + T('M-5-11H5M-5-7.4H5M-5-3.8H2M-5-0.2H5M-5 3.4H0', 1.1, INK, 0.55) + T('M-5 8H5', 1.8, INK, 0.8);
g.eye = P('paper', 'M-16 0Q0-14 16 0Q0 14-16 0Z') + C('purple', 0, 0, 7.4) + T('M0 0Q3-3 0-4.4Q-5-4.4-5 0Q-5 6 1 6', 1.3, '#fff', 0.9) + C(INK, 0, 0, 1.5, NS);
g.percent = C('teal', -7, -8, 4.8) + C('teal', 7, 8, 4.8) + C('#062624', -7, -8, 1.8, NS) + C('#062624', 7, 8, 1.8, NS) + L('#aef7ea', 'M9-13L-9 13', 2.6);
g.bubble = mark => P('paper', 'M-14-13H14V6H3L-6 15V6H-14Z') + mark;
g.papers = P('paper', 'M-4-15H13V8H-4Z', 'transform="rotate(8)"') + P('paper', 'M-9-12H8V11H-9Z', 'transform="rotate(-4)"') + P('paper', 'M-12-8H5V15H-12Z') + T('M-9-4H2M-9 0H2M-9 4H-1M-9 8H2', 1.1, INK, 0.5);
g.pie = C('teal', 0, 0, 14) + P('yellow', 'M0 0V-14A14 14 0 0 1 14 0Z') + P('red', 'M0 0H14A14 14 0 0 1 4.4 13.3Z') + HL('M-11-5Q-8-11-2-12.4Q-7-9-9-4Z', 0.4);
g.apple = P('wood', 'M-0.9-13H0.9V-7H-0.9Z') + P('red', 'M0-8C6-13 14-8 13 1C12 10 6 15 0 12C-6 15-12 10-13 1C-14-8-6-13 0-8Z') + P('green', 'M1-10Q5-17.4 11-14Q7-9 1-10Z') + HL('M-9-3Q-9-8-4-8.6Q-7-6-7 0Z', 0.6);
g.cookie = P('tan', 'M14 0A14 14 0 1 1 4-13.4A5.4 5.4 0 0 0 9-6.4A5.4 5.4 0 0 0 14 0Z') + C('#5a3418', -5, -5, 2, NS) + C('#5a3418', 2, 2, 2.2, NS) + C('#5a3418', -6, 6, 1.8, NS) + C('#5a3418', 5, 9, 1.6, NS) + C('#5a3418', -1, -9, 1.4, NS) + HL('M-11-4Q-9-10-3-12Q-8-8-9-3Z', 0.4);
g.splat = (col = 'green') => P(col, 'M-14 6Q-17-1-9-2Q-11-10-2-8Q2-14 8-8Q16-10 14-1Q19 6 10 9Q4 15-4 11Q-12 14-14 6Z') + HL('M-9 0Q-8-5-3-5.6Q-6-3-6.4 0Z', 0.6) + C('#fff', 5, -3, 1.6, 'opacity=".5" ' + NS) + C(col, 15, -10, 2.2) + C(col, -14, -8, 1.8);
g.revive = E('none', 0, -14, 7, 2.6, `stroke="#ffe27a" stroke-width="2.2"`) + P('gold', PLUS, 'transform="translate(0 3) scale(.92)"') + HL('M-3.6-9H3.6V-6.6H-3.6Z', 0.5) + T('M-15-8L-11-5M15-8L11-5M-17 3H-13.4M17 3H13.4', 1.4, '#fff', 0.8);
g.spray = P('blue', 'M-8-1H6V16H-8Z') + P('paper', 'M-8 5H6V11H-8Z') + P('steel', 'M-4-7H2V-1H-4Z') + P('red', 'M-6-14H6V-7H-6Z') + P('red', 'M6-13H11.4V-10H6Z') + T('M-2-7L-8-3', 1.6, INK, 0.9) + C('#fff', 15, -14, 1.1, NS) + C('#fff', 17.4, -10.6, 1, NS) + C('#fff', 14.6, -8.4, 0.9, NS) + C('#fff', 18.6, -15.4, 0.8, NS);
g.basket = L('#b07a40', 'M-10-2Q0-22 10-2', 2) + P('wood', 'M-14-2H14L10.4 14H-10.4Z') + T('M-13 3H13M-12 8H12M-6-2L-5 14M0-2V14M6-2L5 14', 1, INK, 0.45) + at(-6, -5, 0.36, 0, P('red', HEART)) + at(0.4, -8, 0.4, 0, P('red', HEART)) + at(6.4, -5, 0.36, 0, P('red', HEART));
g.smiley = C('yellow', 0, 0, 14.6) + C(INK, -5, -4, 1.9, NS) + C(INK, 5, -4, 1.9, NS) + T('M-7.4 2.6Q0 11 7.4 2.6', 2, INK, 1) + HL('M-11-4Q-9-11-2-12.6Q-7-9-8.6-3Z', 0.5);
g.notes = P('paper', 'M-5-12L12-16V-10.4L-5-6.4Z') + P('paper', 'M-6.4-12H-3.6V9H-6.4Z') + P('paper', 'M9.2-15H12V6H9.2Z') + E('paper', -8.4, 9.6, 4.8, 3.6, 'transform="rotate(-18 -8.4 9.6)"') + E('paper', 7.2, 6.6, 4.8, 3.6, 'transform="rotate(-18 7.2 6.6)"');
g.note = P('paper', 'M0-16H2.8V8H0Z') + P('paper', 'M2.8-16Q11-13 11-4Q8-9 2.8-9.4Z') + E('paper', -2.4, 9, 5.4, 4, 'transform="rotate(-18 -2.4 9)"');
g.mat = P('leather', 'M-16-7H16V8H-16Z') + P('tan', 'M-13-4H13V5H-13Z') + T('M-9.4-1H9.4M-7 2H7', 1.4, '#5a3418', 0.9) + T('M-14 8V11M-10 8V11M-6 8V11M-2 8V11M2 8V11M6 8V11M10 8V11M14 8V11', 1.2, '#d9a066', 0.9) + L('#4fc24a', 'M-16-10Q-12-17-6-12M16-10Q12-17 6-12', 1.5);
g.phone = P('dark', 'M-11-14H-3.4V-6.6H-6Q-6 0-6 6.6H-3.4V14H-11Q-15 0-11-14Z') + HL('M-10-12.6H-5V-10.6H-10.4Z', 0.4) + at(8, -2, 0.62, 0, g.note);
g.card = P('blue', 'M-16-10H16V10H-16Z') + P('#0b1230', 'M-16-6H16V-1.6H-16Z', NS) + P('gold', 'M-12 2H-5V7H-12Z') + T('M0 4.4H11', 1.4, '#fff', 0.6) + HL('M-16-10H16V-8.2H-16Z', 0.4);
g.coin = C('gold', 0, 0, 13.6) + C('#a8690f', 0, 0, 10, 'opacity=".5" ' + NS) + at(0, 0.4, 1.1, 0, P('yellow', STAR5)) + HL('M-11-4Q-9-10-2-12Q-7-9-8.6-3Z', 0.6);
g.lasso = L('#d8b878', 'M-6-2Q-13 5-9 15', 2.2) + `<ellipse cx="3" cy="-5" rx="11.4" ry="7.6" fill="none" stroke="${INK}" stroke-width="5.4"/><ellipse cx="3" cy="-5" rx="11.4" ry="7.6" fill="none" stroke="#d8b878" stroke-width="2.8"/>` + C('tan', -6.4, -1.4, 2.6);
g.oilcan = P('steel', 'M6 2L16-9L18-7L9 6Z') + P('red', 'M-11-3H7V13H-11Z') + P('steel', 'M-6-8H2V-3H-6Z') + L('#cfd6de', 'M-11 1Q-17 5-11 10', 1.6) + P('yellow', 'M17-3Q20.4 2 17 4.4Q13.6 2 17-3Z') + HL('M-10-2H-7.4V12H-10Z', 0.4);
g.claws = [-9, 0, 9].map(x => P('red', `M${x - 4}-15Q${x + 3} 0 ${x - 2} 15L${x + 1.6} 15Q${x + 7} 0 ${x}-15Z`)).join('');
g.links = `<rect x="-16" y="-7" width="19" height="12" rx="6" fill="none" stroke="${INK}" stroke-width="6" transform="rotate(-25)"/><rect x="-16" y="-7" width="19" height="12" rx="6" fill="none" stroke="#f0b93a" stroke-width="3.2" transform="rotate(-25)"/><rect x="-3" y="-5" width="19" height="12" rx="6" fill="none" stroke="${INK}" stroke-width="6" transform="rotate(-25)"/><rect x="-3" y="-5" width="19" height="12" rx="6" fill="none" stroke="#cfd6de" stroke-width="3.2" transform="rotate(-25)"/>`;
g.wetfloor = P('yellow', 'M0-17L13 14H-13Z') + P('iron', 'M-15 14H15V17H-15Z') + txt('!', 0, 10, 20, INK) + HL('M0-17L-13 14H-10L0-10Z', 0.4);
g.restock = L('#5fd06a', 'M-11 3A11.4 11.4 0 0 1 8-8.4', 3.2) + P('green', 'M4.4-14L14-9.4L5-3.4Z') + L('#5fd06a', 'M11-3A11.4 11.4 0 0 1-8 8.4', 3.2) + P('green', 'M-4.4 14L-14 9.4L-5 3.4Z');
g.pallet = P('red', 'M-3.4-18H3.4V-12H8.4L0-3.4L-8.4-12H-3.4Z') + at(0, 4, 0.5, 0, g.crate) + P('wood', 'M-15 10H15V13H-15Z') + P('wood', 'M-13 13H-9V17H-13ZM-2 13H2V17H-2ZM9 13H13V17H9Z');
g.calendar = P('paper', 'M-13-11H13V15H-13Z') + P('red', 'M-13-11H13V-4H-13Z') + P('steel', 'M-8-15H-5V-8H-8ZM5-15H8V-8H5Z') + T('M-9 0H-6M-1.5 0H1.5M6 0H9M-9 5H-6M-1.5 5H1.5M6 5H9M-9 10H-6M-1.5 10H1.5', 2, INK, 0.6);
g.paw = E('leather', 0, 5.4, 7.6, 6.6) + C('leather', -9, -3.4, 3.5) + C('leather', -3.4, -9.4, 3.5) + C('leather', 3.4, -9.4, 3.5) + C('leather', 9, -3.4, 3.5);
g.feather = P('paper', 'M-11 15Q-13-4 6-17Q15-6 0 6Q-4 10-11 15Z') + T('M-11 15Q0 0 6-17M-5 6L-9 0M0 0L-4-6M4-7L1-11M-2 4L4 4M3-2L8-3', 1, INK, 0.5);
g.bug = T('M-7 0L-15-5M-7 4L-16 5M-6 8L-14 14M7 0L15-5M7 4L16 5M6 8L14 14', 1.8, INK, 1) + E('dark', 0, 4, 7.6, 10) + C('dark', 0, -9, 5) + C('#ff5a4a', -2.2, -10, 1.3, NS) + C('#ff5a4a', 2.2, -10, 1.3, NS) + T('M0-4V13', 1, '#fff', 0.3);
g.leaf = P('green', 'M0 17C-15 8-15-8 0-18C15-8 15 8 0 17Z') + T('M0-14V15M0-6L-6-10M0-6L6-10M0 1L-8-3M0 1L8-3M0 8L-7 4M0 8L7 4', 1, INK, 0.45);
g.blob = (col = 'green') => P(col, 'M-14 13Q-16-2-8-9Q-2-17 4-11Q15-9 14 4Q16 12 10 13.6Q0 16-14 13Z') + E('#fff', -4, -1, 3, 3.8, NS) + E('#fff', 5, -1, 3, 3.8, NS) + C(INK, -3.4, 0, 1.5, NS) + C(INK, 5.6, 0, 1.5, NS) + HL('M-11 2Q-11-5-6-8.4Q-8.6-4-8.6 2Z', 0.5);
g.skull = P('bone', 'M0-16C9-16 14-10 14-2C14 3 11 5 9.4 7V13H-9.4V7C-11 5-14 3-14-2C-14-10-9-16 0-16Z') + E(INK, -5.6, -2, 3.8, 4.4, NS) + E(INK, 5.6, -2, 3.8, 4.4, NS) + P(INK, 'M0 3L2.2 7.4H-2.2Z', NS) + T('M-4.4 9V13M0 9V13M4.4 9V13', 1.2, INK, 0.8);
g.ghost = P('paper', 'M0-16C8-16 11.4-10 11.4-2V15L7.6 11L3.8 15L0 11L-3.8 15L-7.6 11L-11.4 15V-2C-11.4-10-8-16 0-16Z') + E(INK, -4, -4, 2.2, 3.2, NS) + E(INK, 4, -4, 2.2, 3.2, NS) + E(INK, 0, 3, 2.4, 3, NS);
g.person = C('tan', 0, -8, 6.6) + P('blue', 'M-13 16Q-13 2 0 2Q13 2 13 16Z') + HL('M-3.6-12Q-1-14 2-13Q-2-12-3-9Z', 0.5);
g.dragoneye = P('green', 'M-16 0Q0-13 16 0Q0 13-16 0Z') + E('yellow', 0, 0, 7.6, 8.4) + P(INK, 'M0-8Q3.4 0 0 8Q-3.4 0 0-8Z', NS) + HL('M-12-1Q-5-8 2-8.6Q-5-6-9 0Z', 0.4);
g.mimic = P('wood', 'M-14-1H14V14H-14Z') + P('wood', 'M-14-5Q-14-15 0-15Q14-15 14-5Z') + P('#200808', 'M-14-5H14V-1H-14Z') + P('bone', 'M-12-5L-9.6-1L-7.2-5ZM-6-5L-3.6-1L-1.2-5ZM1.2-5L3.6-1L6-5ZM7.2-5L9.6-1L12-5Z') + P('gold', 'M-3 2H3V8H-3Z') + C('#ff5a4a', -7, -9.4, 1.5, NS) + C('#ff5a4a', 7, -9.4, 1.5, NS);
g.wheat = L('#c8900a', 'M0 18V-4', 1.4) + [[-0, -15, 0], [-4.4, -10, -28], [4.4, -10, 28], [-4.8, -4, -28], [4.8, -4, 28], [-4.8, 2, -28], [4.8, 2, 28]].map(([x, y, r]) => E('yellow', x, y, 2.9, 4.8, `transform="rotate(${r} ${x} ${y})"`)).join('');
g.tusks = P('leather', 'M-9 4Q-9-8 0-8Q9-8 9 4Q9 12 0 12Q-9 12-9 4Z') + E(INK, -3, 4, 1.7, 2.4, NS) + E(INK, 3, 4, 1.7, 2.4, NS) + P('bone', 'M-9 8Q-17 6-15-12Q-10-4-6 1Z') + P('bone', 'M9 8Q17 6 15-12Q10-4 6 1Z') + C(INK, -4.4, -3, 1.2, NS) + C(INK, 4.4, -3, 1.2, NS);
g.faewing = P('pink', 'M0 1Q-6-18-16-13Q-17-2 0 1Z') + P('pink', 'M0 1Q6-18 16-13Q17-2 0 1Z') + P('purple', 'M0 1Q-13 3-11 14Q-3 12 0 1Z') + P('purple', 'M0 1Q13 3 11 14Q3 12 0 1Z') + P('yellow', 'M-1.2-6H1.2V10H-1.2Z') + sparkle(-9, -7, 0.4) + sparkle(9, -7, 0.4);
g.backpack = P('leather', 'M-6-11Q-6-18 0-18Q6-18 6-11H3.6Q3.6-15.4 0-15.4Q-3.6-15.4-3.6-11Z') + P('leather', 'M-10-11H10Q13-11 13-7V12Q13 16 9 16H-9Q-13 16-13 12V-7Q-13-11-10-11Z') + P('wood', 'M-13-7Q-13-11-10-11H10Q13-11 13-7V-2Q0 4-13-2Z') + P('gold', 'M-2.6-1H2.6V5H-2.6Z') + P('tan', 'M-8 7H8V12H-8Z') + HL('M-12-7Q-12-10-10-10H-5Q-9-8-10-3Z', 0.35);
g.scroll = P('paper', 'M-10-12H10V12H-10Z') + P('tan', 'M-13-16H13V-11H-13Z') + P('tan', 'M-13 11H13V16H-13Z') + T('M-6-6H6M-6-2H6M-6 2H2', 1.1, INK, 0.5);
g.map = P('paper', 'M-16-11L-5.4-14L5.4-11L16-14V11L5.4 14L-5.4 11L-16 14Z') + SH('M-5.4-14L5.4-11V14L-5.4 11Z', 0.14) + T('M-11 5Q-6-2-1 3Q4 8 9-3', 1.5, '#c8323a', 0.95) + T('M7-7L11 0M11-7L7 0', 1.7, '#c8323a', 1) + C('#1c7026', -11, 5, 1.8, NS);
g.anvil = P('iron', 'M-14 0H8L16-4V3Q8 3 5 7V10H9V15H-9V10H-5V7Q-8 6-14 0Z') + HL('M-13 0.4H8L15-3V-1.4L8 2H-11Z', 0.4) + at(-2, -10, 0.62, -35, g.mallet);
g.keycap = P('iron', 'M-14-11H14V15H-14Z') + P('paper', 'M-12-14H12V10H-12Z') + txt('?', 0, 5.4, 20, INK);
g.lock = L('#cfd6de', 'M-6-3V-8Q-6-15 0-15Q6-15 6-8V-3', 2.6) + P('gold', 'M-10-3H10V14H-10Z') + C(INK, 0, 4, 2.2, NS) + P(INK, 'M-1.1 4H1.1V9.4H-1.1Z', NS);
g.shelf = P('wood', 'M-15-16H-11V16H-15ZM11-16H15V16H11Z') + P('tan', 'M-15-6H15V-3H-15ZM-15 6H15V9H-15Z') + P('red', 'M-9-13H-4V-6H-9Z') + P('teal', 'M-2-12H3V-6H-2Z') + P('yellow', 'M5-14H9V-6H5Z') + P('green', 'M-8-1H-2V6H-8Z') + P('purple', 'M1 0H8V6H1Z') + P('orange', 'M-9 11H-3V16H-9ZM0 11H7V16H0Z');
g.fridge = P('glass', 'M-11-17H11V17H-11Z') + P('steel', 'M-11-3H11V-1H-11Z') + P('iron', 'M6.4-12H8.4V-6H6.4ZM6.4 2H8.4V9H6.4Z') + at(-2, 7, 0.55, 0, T('M0-10V10M-8.6-5L8.6 5M-8.6 5L8.6-5', 2.2, '#3d8be6', 1)) + HL('M-10-16H-7V16H-10Z', 0.5);
g.bin = P('wood', 'M-15-3H15L12 15H-12Z') + T('M-14 3H14M-13 9H13', 1, INK, 0.45) + C('red', -7, -6, 5) + C('orange', 2, -8, 5) + C('green', 9.4, -5, 4.4) + C('yellow', -1, -3, 4.4);
g.rack = P('wood', 'M-1.5-18H1.5V14H-1.5Z') + P('wood', 'M-10 14H10V17H-10Z') + at(0, -3, 0.72, 0, g.chest('steel'));
g.register = P('iron', 'M-14 0H14V15H-14Z') + P('iron', 'M-10-14H10V0H-10Z') + P('#0c2414', 'M-7.4-11H7.4V-5H-7.4Z') + txt('8.88', 0, -6, 5.6, '#7aff8a') + T('M-10 4H-6M-2 4H2M6 4H10M-10 8.4H-6M-2 8.4H2M6 8.4H10', 2.4, '#cfd6de', 0.9) + P('gold', 'M-14 11.4H14V15H-14Z');
g.sign = P('wood', 'M-15-9H15V9H-15Z') + P('paper', 'M-12.4-6.4H12.4V6.4H-12.4Z') + txt('OPEN', 0, 3, 7.4, '#c8323a') + T('M-9-9L0-17L9-9', 1.2, '#cfd6de', 0.9);
g.swords = at(0, 0, 0.92, 38, g.sword) + at(0, 0, 0.92, -38, g.sword);
g.question = txt('?', 0, 9, 28, '#f4e3c0', `stroke="${INK}" stroke-width="1.6" paint-order="stroke"`);

// ---------------------------------------------------------------- tiles
function tile(pal, body, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="url(#bg-${PALS[pal] ? pal : 'slate'})"/><rect width="48" height="48" fill="url(#ic-vig)"/><g transform="translate(24 24.5)" filter="url(#ic-sh)" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${body}</g><path d="M0 0H48V15Q24 21 0 15Z" fill="url(#ic-gloss)"/></svg>`;
}
// a glyph with no tile behind it (crests, menu buttons, inline marks)
function bare(body, cls = '') {
  return `<svg class="gl ${cls}" viewBox="0 0 48 48" aria-hidden="true"><g transform="translate(24 24.5)" filter="url(#ic-sh)" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
}
export function glyph(name, pal = 'slate', arg) { const pic = Art.onTile(PALS[pal] ? pal : 'slate', 'mark', Art.markFor(name, arg)); if (pic) return pic; const b = g[name]; return tile(pal, typeof b === 'function' ? b(arg) : b || g.question); }
export function glyphBare(name, arg) { const pic = Art.bareMark(Art.markFor(name, arg)); if (pic) return pic; const b = g[name]; return bare(typeof b === 'function' ? b(arg) : b || g.question); }

// ---------------------------------------------------------------- abilities
const X = L('#e23b2e', 'M-6-4L6 10M6-4L-6 10', 2.8);
const LINES = T('M-5-4H5M-5 0H5M-5 4H5M-5 8H1', 1.3, '#4a3a2c', 0.85);
const speed = (x = -18, col = '#fff') => T(`M${x}-7H${x + 8}M${x + 2} 0H${x + 9}M${x} 7H${x + 8}`, 1.5, col, 0.85);
const ABILITY = {
  // bouncer
  shield_bash: at(-4, 2, 0.86, -12, g.shield) + at(11, -9, 0.8, 0, P('yellow', BURST)),
  velvet_rope: g.rope,
  not_on_the_list: g.clipboard(X),
  escort_out: g.door,
  bum_rush: at(-11, 0, 1, 0, P('steel', CHEV)) + at(-2, 0, 1, 0, P('steel', CHEV)) + at(7, 0, 1, 0, P('gold', CHEV)),
  hold_the_line: g.towerShield,
  // butcher
  prime_cut: at(0, 0, 1, -38, g.cleaver) + P('red', 'M11 8Q14.4 13 11 15.6Q7.6 13 11 8Z'),
  hamstring_hook: g.hook,
  tenderize: at(0, 1, 1, 32, g.mallet) + at(-10, 11, 0.5, 0, P('yellow', BURST)),
  grind: g.saw,
  rush_the_counter: at(4, 0, 0.9, -38, g.cleaver) + speed(-19),
  overtime_frenzy: at(0, -1, 1.08, 0, g.flame) + at(0, 4.4, 0.6, 0, g.clock),
  // shift lead
  lead_by_example: at(0, 1, 1, 35, g.mace),
  write_up: g.clipboard(LINES) + at(8, 5, 0.9, 32, P('blue', 'M-2-12H2V5L0 10L-2 5Z') + P('gold', 'M-2-12H2V-8.6H-2Z')),
  chant_pep_talk: at(-2, 0, 0.95, 0, g.megaphone),
  pep_rally: at(0, 0, 1.1, 0, g.heart) + at(0, -1, 0.42, 0, P('paper', PLUS)),
  chant_safety_first: g.hardhat,
  mandatory_meeting: g.bell + T('M-17-8L-13.4-5M17-8L13.4-5M-18 1H-14.4M18 1H14.4', 1.6, '#fff', 0.85),
  // shoplifter
  backstab: at(1, -1, 1.02, 215, g.dagger) + P('red', 'M-12 9Q-9 14-12 16.6Q-15 14-12 9Z'),
  garrote: L('#e3faff', 'M-14 3C-21-17 9-22 12-10C15 2-8 4-9-7C-10-17 17-14 15 5', 2.1)
    + [-1, 1].map(side => at(side * 12, 9, 1, side * 19,
      P('gold', 'M-4-8H4V8Q0 11-4 8Z') + P('#794021', 'M-4-5H4V6H-4Z') + T('M-3-1L3-4M-3 3L3 0M-3 6L3 3', 1.4, '#ffcf78', 1))).join('')
    + P('#fff7c7', 'M10-20L11-15L16-14L11-13L10-8L9-13L4-14L9-15Z', 'stroke="none"'),
  five_finger_discount: g.mask,
  sucker_punch: at(8, -8, 0.82, 0, P('yellow', BURST)) + at(-3, 3, 0.92, -20, g.fist),
  expired_goods: g.potion('green') + at(0, 8, 0.36, 0, g.skull),
  dodge_the_clerk: at(3, 2, 0.92, 0, g.boots('leather')) + P('paper', 'M-4-6Q-13-9-17-17Q-10-15-6.4-13Q-11-16-11.4-19.6Q-3-15-2-7Z') + speed(-19, '#fff'),
  lost_in_the_crowd: g.hood('dark'),
  // stocker
  case_throw: at(4, -1, 0.92, -16, g.crate) + speed(-19),
  wet_floor: g.wetfloor,
  back_stock: at(-7.4, 7, 0.56, 0, g.crate) + at(7.4, 7, 0.56, 0, g.crate) + at(0, -6.4, 0.56, 0, g.crate),
  crate_turret: P('steel', 'M0-13H16V-7H0Z') + P('iron', 'M14-14.4H18V-5.6H14Z') + at(-2, 3, 0.9, 0, g.crate) + C('red', -2, -4, 2),
  pallet_drop: g.pallet,
  restock: g.restock,
  // hexer
  final_notice: g.envelope,
  late_fee: g.hourglass,
  shrinkflation: g.shrink,
  fine_print: at(-4, -2, 0.7, 0, g.receipt) + at(4, 3, 0.8, 0, g.magnifier),
  return_policy: g.uturn,
  price_gouge: at(-1, 0, 1, -12, g.pricetag) + at(5, 0, 0.82, 0, g.bolt),
  // auditor
  itemized_bill: g.receipt,
  glazed_over: g.eye,
  compound_interest: g.percent + P('yellow', 'M9-17L16-9H12V-2H6V-9H2Z'),
  objection: g.bubble(txt('!', 0, 3.6, 19, '#c8323a')),
  paper_trail: g.papers,
  quarterly_review: g.pie,
  // mender
  snack_break: g.apple,
  sticky_floor: g.splat('green'),
  quick_bite: g.cookie,
  slow_cooker: g.cooker,
  second_shift: g.revive,
  sanitize: at(-2, 0, 0.95, 0, g.spray) + sparkle(-13, -12, 0.5),
  family_pack: g.basket,
  // greeter
  have_a_nice_day: g.smiley,
  door_chime: at(-3, 1, 0.93, -16, g.bell) + at(8, -4, 0.72, 10, g.bolt),
  song_free_samples: g.notes + sparkle(-12, -12, 0.55, '#ffe27a') + sparkle(13, 12, 0.45, '#ffe27a'),
  welcome_mat: g.mat,
  song_express_lane: at(-6, 0, 0.95, 0, g.note) + at(8, 2, 0.62, 0, P('yellow', CHEV)) + at(14, 2, 0.62, 0, P('yellow', CHEV)),
  hold_music: g.phone,
  store_credit: at(0, 0, 0.95, -12, g.card) + sparkle(11, -11, 0.6, '#ffe27a'),
  // wrangler
  call_the_cart: g.cart,
  lasso: g.lasso,
  oil_the_wheels: at(-1, 1, 1, 0, g.oilcan),
  sic_em: g.claws,
  buddy_system: g.links,
  cart_frenzy: at(0, -4, 0.9, 0, g.flame) + at(0, 5, 0.72, 0, g.cart),
};
const CLASS_PAL = { bouncer: 'navy', butcher: 'crimson', shift_lead: 'amber', shoplifter: 'violet', stocker: 'rust', hexer: 'plum', auditor: 'teal', mender: 'forest', greeter: 'rose', wrangler: 'sand' };
const KIND_PAL = { heal: 'heal', stun: 'cc', mez: 'cc', root: 'cc', snare: 'frost', silence: 'cc', fear: 'cc', buff: 'buff', utility: 'util', stealth: 'dark' };
const KIND_GLYPH = { heal: g.heart, buff: at(0, 0, 1.3, 0, P('yellow', STAR5)), attack: at(0, 0, 1, 45, g.sword), spell: g.bolt, cc: g.eye, utility: g.gear('gold'), summon: g.crate, stealth: g.mask };
export function abilityPalette(a, clsId) {
  const kind = a.heal ? 'heal' : a.cc ? a.cc.kind : a.type;
  return KIND_PAL[kind] || CLASS_PAL[clsId] || 'slate';
}
export function abilityIcon(a, clsId) {
  const art = a.legendary && legendaryIcon(a.legendary);
  if (art) return art;
  const icon = a.icon || a.id;
  const pic = Art.ability(icon); if (pic) return pic;
  return tile(abilityPalette(a, clsId), ABILITY[icon] || KIND_GLYPH[a.heal ? 'heal' : a.type] || g.question);
}

const FIST = { butcher: 'great_weapon', shoplifter: 'dagger', hexer: 'staff', auditor: 'wand', mender: 'wand', greeter: 'wand' };      // what a class swings with empty hands
/** The attack button: the weapon in hand on the class's own tile. */
export function attackIcon(clsId, item = null) {
  const it = item ? { ...item, rarity: null } : { slot: clsId === 'stocker' ? 'ranged' : 'main_hand', base: clsId === 'stocker' ? 'thrown' : FIST[clsId] || 'sword', level: 1 };
  return Art.gear(it, { pal: CLASS_PAL[clsId] }) || tile(CLASS_PAL[clsId] || 'slate', WEAPON[it.base] || KIND_GLYPH.attack);
}

// ---------------------------------------------------------------- classes, races, monsters
const CLASS_GLYPH = {
  bouncer: g.shield, butcher: at(0, 0, 1, -38, g.cleaver), shift_lead: at(0, 0, 0.95, 0, g.megaphone), shoplifter: g.mask, stocker: g.crate,
  hexer: g.hourglass, auditor: g.eye, mender: at(0, 0, 1.1, 0, g.heart) + at(0, -1, 0.42, 0, P('paper', PLUS)), greeter: g.notes, wrangler: g.cart,
};
export const classPalette = id => CLASS_PAL[id] || 'slate';
export function classCrest(id) { return Art.onTile(CLASS_PAL[id] || 'slate', 'mark', Art.CLASS_MARK[id] || 'person', { cls: 'crest' }) || tile(CLASS_PAL[id] || 'slate', CLASS_GLYPH[id] || g.person, 'crest'); }
const RACE = { hearthfolk: ['amber', g.wheat], mosskin: ['forest', g.mushroom('red')], brassborn: ['rust', g.gear('gold')], tuskling: ['crimson', g.tusks], glimmerfae: ['violet', g.faewing] };
export function raceCrest(id) { const r = RACE[id] || ['slate', g.person]; return Art.onTile(r[0], 'mark', Art.RACE_MARK[id], { cls: 'crest' }) || tile(r[0], r[1], 'crest'); }
const FAMILY = {
  vermin: ['crate', g.paw], beast: ['rust', g.paw], bird: ['slate', g.feather], insect: ['forest', g.bug], spider: ['void', g.bug], crustacean: ['teal', g.bug],
  plant: ['forest', g.leaf], fungal: ['plum', g.mushroom('purple')], ooze: ['forest', g.blob('green')], construct: ['slate', g.gear('steel')], elemental: ['blood', g.flame],
  undead: ['void', g.skull], spirit: ['frost', g.ghost], fae: ['violet', g.faewing], shrunken: ['sand', g.person], humanoid: ['navy', g.person], dragonkin: ['blood', g.dragoneye], mimic: ['crate', g.mimic],
};
// e: a fight entity (monster, pvp bot, ally, pet)
export function mobIcon(e) {
  if (!e) return tile('slate', g.question, 'crest');
  if (e.kind === 'bot' || e.kind === 'ally' || e.kind === 'player' || e.kind === 'agent') return classCrest(e.classId || e.cls);
  const pic = (pal, id) => Art.onTile(pal, 'mark', id, { cls: 'crest' });
  if (e.kind === 'pet') return pic('sand', 'cart') || tile('sand', g.cart, 'crest');
  if (e.grubb) return pic('blood', 'boss') || tile('blood', g.tusks, 'crest');
  const f = FAMILY[e.def?.family] || (e.boss ? ['blood', g.skull] : ['slate', g.paw]);
  return pic(e.boss ? 'blood' : f[0], Art.FAMILY_MARK[e.def?.family] || (e.boss ? 'boss' : 'paw')) || tile(e.boss ? 'blood' : f[0], f[1], 'crest');
}

// ---------------------------------------------------------------- items
const ARMOR_FILL = { cloth: 'purple', leather: 'leather', mail: 'iron', plate: 'steel' };
const ARMOR_PAL = { cloth: 'navy', leather: 'forest', mail: 'crate', plate: 'slate' };
const WEAPON = {
  sword: at(0, 0, 1, 45, g.sword), mace: at(0, 1, 1, 35, g.mace), dagger: at(0, 0, 1.05, 40, g.dagger), great_weapon: at(0, 0, 1, 32, g.axe), wand: at(0, 1, 1, 35, g.wand), staff: at(0, 0, 1, 28, g.staff),
  shield: g.shield, tome: g.tome, relic: g.chalice, bow: at(1, 0, 1, -20, g.bow), thrown: at(3, 0, 0.95, -22, g.can) + speed(-19), lute: at(0, 1, 0.95, 32, g.lute), horn: g.horn, drum: at(0, 2, 1, 0, g.drum),
};
const SLOT = {
  head: m => (m === 'purple' || m === 'leather' ? g.hood(m) : g.helm(m)), shoulders: m => g.shoulders(m), chest: m => g.chest(m), hands: m => g.gloves(m), waist: () => g.belt, legs: m => g.legs(m), feet: m => g.boots(m),
  neck: () => g.neck, ring: () => g.ring, ring_1: () => g.ring, ring_2: () => g.ring, trinket: () => g.trinket,
  main_hand: () => WEAPON.sword, off_hand: () => g.shield, ranged: () => WEAPON.bow, instrument: () => WEAPON.lute,
};
const TIER_FILL = ['tan', 'green', 'teal', 'purple', 'orange', 'blue'];
const MAT = {
  thread: g.spool, vial: g.vial, flux: g.jar('orange', 'iron'), varnish: g.jar('yellow', 'wood'), sinew: g.lasso, glimmer_dust: g.pouch('yellow'), markdown_essence: g.potion('red'), clearance_crystal: g.crystal('yellow'),
  slime_gel: g.jar('green'), wing_membrane: g.batwing, spore_powder: g.pouch('purple'), bone_dust: g.pouch('bone'), ecto_essence: g.potion('teal'), pepper_oil: g.bottle('red'), mimic_enamel: g.teeth,
};
const WOODS = { crate_pine: 'crate', mossbark: 'forest', boneash_wood: 'void', ember_oak: 'blood', lanternwood: 'buff' };
const GEMS = new Set(['cloudy_quartz', 'spore_amber', 'bone_opal', 'fire_garnet', 'frost_sapphire']);
const GEM_FILL = { cloudy_quartz: 'glass', spore_amber: 'orange', bone_opal: 'bone', fire_garnet: 'red', frost_sapphire: 'blue' };
const ORE_FILL = { tin_scrap: 'steel', copper_coil: 'orange', iron_rebar: 'iron', emberite_ore: 'red', frostsilver_ore: 'glass' };
const HIDE_FILL = { scrappy_hide: 'tan', spongy_hide: 'green', grave_hide: 'bone', scorched_hide: 'wood', frostfur_hide: 'glass' };
const CLOTH_FILL = { burlap_scrap: 'tan', linen_scrap: 'paper', velvet_scrap: 'red', spidersilk: 'glass', moonweave: 'blue' };
const HERB_PAL = { cellar_thyme: 'forest', sporecap_sage: 'plum', gravebloom: 'void', emberleaf: 'blood', frostmint: 'frost' };
// Mycology placeholders (drawn; Codex owns the final art): the unknown one is a plain cap with a question mark,
// a known kind wears its class's cap colour. The ids come from items.js (myco_<name>), the class from the source/use.
const MYCO_CAP = { dud: ['slate', 'bone'], food: ['crate', 'wood'], reagent: ['plum', 'purple'], poison: ['forest', 'green'], rare: ['buff', 'yellow'] };
const FOOD = foodArt({ P, C, E, L, T, HL, SH, NS, at, txt, STAR5, INK, TIER_FILL });
g.fishing = FOOD.prof.fishing[1]; g.cooking = FOOD.prof.cooking[1];      // for toasts and tips, by name
// a fish or a dish: its portrait over the tile, a pool of light behind it so the dark ones read
function foodTile(id, pal, star) {
  const pic = foodPicture(id); if (!pic) return null;
  return `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="url(#bg-${pal})"/><rect width="48" height="48" fill="url(#ic-vig)"/><rect width="48" height="48" fill="url(#ic-pool)"/>${pic}${star ? `<g transform="translate(40 8) scale(.62)" stroke="${INK}" stroke-width="2" stroke-linejoin="round">${P('yellow', STAR5)}</g>` : ''}<path d="M0 0H48V15Q24 21 0 15Z" fill="url(#ic-gloss)" opacity=".55"/></svg>`;
}
// what sits behind a material's picture: a quiet tile that lets it stand out
const MAT_PAL = { herbalism: 'forest', mining: 'slate', skinning: 'crate', cloth: 'plum' };
function matPal(id, source) {
  const m = MATERIALS[id];
  return m?.myco ? MYCO_CAP[m.myco][0] : id === 'unidentified_mushroom' ? 'dark' : WOODS[id] ? 'sand' : GEMS.has(id) ? 'dark' : CLOTH_FILL[id] ? 'slate' : HIDE_FILL[id] ? 'forest' : HERB_PAL[id] ? 'sand' : ORE_FILL[id] ? 'slate' : /^trade_/.test(id) ? ['crate', 'slate', 'forest', 'navy', 'violet'][(m?.tier || 1) - 1] : MAT_PAL[source] || 'slate';
}
function matIcon(id, source) {
  if (FARM_PICTURES.includes(id)) return foodTile(id, FARM_TILE(MATERIALS[id]));
  const food = FOOD.fish(id) || FOOD.pantry[id] || (/^trade_cooking_/.test(id) ? FOOD.lunchbox(MATERIALS[id]?.tier) : null);
  if (food) return foodTile(id, food[0], MATERIALS[id]?.fish === 'trophy') || tile(food[0], food[1]);
  const pic = Art.onTile(matPal(id, source), 'item', /^trade_/.test(id) ? id.replace(/\d+$/, MATERIALS[id]?.tier || 1) : id); if (pic) return pic;
  if (id === 'unidentified_mushroom') return tile('dark', g.mushroom('wood') + txt('?', 0, 11, 13, '#fff'));
  if (MATERIALS[id]?.myco) { const [pal, cap] = MYCO_CAP[MATERIALS[id].myco]; return tile(pal, g.mushroom(cap)); }
  if (MAT[id]) return tile('slate', MAT[id]);
  if (WOODS[id]) return tile(WOODS[id], g.log);
  if (GEMS.has(id)) return tile('dark', g.gem(GEM_FILL[id]));
  if (ORE_FILL[id]) return tile('slate', g.ore(ORE_FILL[id]));
  if (HIDE_FILL[id]) return tile('crate', g.hide(HIDE_FILL[id]));
  if (CLOTH_FILL[id]) return tile('plum', g.cloth(CLOTH_FILL[id]));
  if (source === 'herbalism') return tile(HERB_PAL[id] || 'forest', g.herb);
  if (source === 'mining') return tile('slate', g.ore('gold'));
  if (source === 'skinning') return tile('crate', g.hide('tan'));
  return tile('slate', g.pouch('teal'));
}
const GOOD = {
  slime_jelly: ['forest', g.jar('green')], bat_wings: ['violet', g.batwing], mushroom_caps: ['crate', g.mushroom('wood')], bone_meal: ['slate', g.sack('bone', at(0, 5, 0.42, -35, g.bone))],
  ecto_soda: ['teal', g.sodacan('teal')], dragon_pepper: ['blood', g.pepper], mimic_teeth: ['crate', g.teeth], rat_tails: ['crate', L('#e89aa8', 'M-12 12Q-14-4 0-4Q12-4 8-14', 2.6) + L('#e89aa8', 'M-4 14Q2 4 12 6', 2.2)],
  flour_sacks: ['sand', g.sack('paper', txt('F', 0, 9, 11, '#8a6230'))], crow_eggs: ['slate', g.egg], honeycomb: ['amber', g.jar('yellow')], woodland_honey: ['amber', g.jar('orange')],
  spore_flour: ['plum', g.sack('purple')], gear_grease: ['slate', g.oilcan], clockwork_springs: ['rust', g.gear('steel')], truffles: ['crate', g.mushroom('dark')],
  thorn_jerky: ['crimson', P('red', 'M-14-6Q-4-12 6-8Q14-6 14 2Q8 10-4 8Q-12 8-14-6Z') + T('M-9-3Q-2-6 5-3M-7 2Q0 0 8 3', 1.2, INK, 0.5)], glow_nectar: ['buff', g.bottle('yellow')],
  lantern_oil: ['amber', g.bottle('orange')], kelp_crisps: ['teal', g.box('green')], sea_salt: ['frost', g.sack('glass')], fae_gossamer: ['violet', g.cloth('pink')],
  contraband_candy: ['rose', g.candy], grey_lint: ['slate', g.pouch('steel')], orchard_cider: ['amber', g.bottle('red')], dust_fluff: ['slate', g.pouch('paper')],
  frost_cream: ['frost', g.jar('glass', 'blue')], ice_cubes: ['frost', g.crystal('glass')], mire_eels: ['teal', L('#3d8be6', 'M-14 6Q-8-10 0 0Q8 10 14-6', 3.4) + C('#fff', 12.6, -6, 1, NS)], ember_coals: ['blood', g.ore('orange')],
  vanishing_crumbs: ['void', g.cookie], crater_glass: ['dark', g.gem('glass')], golden_coupon: ['buff', g.ticket],
};
const KIND_GOOD = { chilled: ['frost', g.bottle('teal')], produce: ['crate', g.apple], dry: ['sand', g.box('red')] };
export function itemIcon(it, meta = {}) {
  if (!it) return '';
  const art = (lookId(it) && legendaryIcon(lookId(it))) || (it.rarity === 'legendary' && (legendaryIcon(it.id) || legendaryIcon(it.name)));
  if (art) return art;
  if (it.type === 'gear') {
    const pic = Art.gear(it, meta); if (pic) return pic;
    const slot = it.slot || meta.slot;
    const wt = it.weaponType || meta.weaponType, jw = it.jewel || meta.jewel, at = it.armorType || meta.armorType;
    if (wt && WEAPON[wt]) return tile(wt === 'tome' || wt === 'wand' || wt === 'staff' ? 'navy' : wt === 'lute' || wt === 'horn' || wt === 'drum' ? 'forest' : 'slate', WEAPON[wt]);
    if (jw && SLOT[jw]) return tile('dark', SLOT[jw]());
    const f = SLOT[slot] || SLOT[String(slot || '').replace(/_\d$/, '')];
    if (!at && /neck|ring|trinket/.test(slot || '')) return tile('dark', f());
    return tile(ARMOR_PAL[at] || 'slate', f ? f(ARMOR_FILL[at] || 'steel') : g.chest('steel'));
  }
  if (it.type === 'good') { const d = GOOD[it.id] || KIND_GOOD[meta.kind] || KIND_GOOD.dry; return Art.onTile(d[0], 'item', it.id, { extra: Art.pips(it.rarity) }) || tile(d[0], d[1]); }
  if (it.type === 'mat') return matIcon(it.id, meta.source);
  const dish = it.type === 'consumable' && FOOD.dish(it.id);
  if (dish) return foodTile(it.id, dish[0]) || tile(dish[0], dish[1]);
  if (it.type === 'consumable') return Art.onTile('dark', 'item', Art.drinkId(it), { extra: Art.pips(it.rarity) }) || tile('dark', g.potion(/heal|health|hp/i.test(`${it.effect} ${it.stat}`) ? 'red' : /mana|res/i.test(`${it.effect} ${it.stat}`) ? 'blue' : /poison/i.test(`${it.effect} ${it.name}`) ? 'green' : 'purple'));
  return tile('slate', g.crate);
}
// the ghost shown in an empty equipment slot
export function slotIcon(slot) { const pic = Art.ghostGear(slot); if (pic) return pic; const f = SLOT[slot] || SLOT.chest; return bare(f('iron'), 'ghost'); }

// ---------------------------------------------------------------- professions, fixtures, menu
const PROF = {
  armorsmith: ['slate', g.chest('steel')], weaponsmith: ['crimson', at(0, 0, 1, 45, g.sword)], tailor: ['plum', g.spool], leatherworker: ['crate', g.hide('tan')], alchemist: ['forest', g.potion('green')],
  jeweler: ['dark', g.ring], luthier: ['amber', at(0, 1, 0.95, 32, g.lute)], herbalism: ['forest', g.herb], mining: ['slate', at(0, 0, 1, 35, g.pick)], skinning: ['crate', at(-3, 2, 0.8, 0, g.hide('tan')) + at(7, -4, 0.8, 35, g.dagger)], salvaging: ['rust', g.gear('steel')],
  mycology: ['plum', at(-2, 1, 0.9, 0, g.mushroom('purple')) + txt('?', 9, -6, 12, '#fff')],
  ...FOOD.prof,
  lumberjacking: ['forest', at(0, 0, 1, 32, g.axe)], farming: ['sand', g.leaf],
};
export function profIcon(id) { if (FARM_PICTURES.includes('badge_' + id)) return foodTile('badge_' + id, id === 'farming' ? 'sand' : 'forest'); const p = PROF[id] || ['slate', g.gear('gold')]; return Art.onTile(p[0], 'mark', Art.PROF_MARK[id] || id) || tile(p[0], p[1]); }
const FIX = { fix_shelf: ['crate', g.shelf], fix_fridge: ['frost', g.fridge], fix_bin: ['forest', g.bin], fix_armor_rack: ['slate', g.rack], fix_checkout: ['amber', g.register] };
export function fixtureIcon(type) { const p = FIX[type] || ['crate', g.crate]; return Art.onTile(p[0], 'mark', Art.FIX_MARK[type] || 'crate') || tile(p[0], p[1]); }
const MENU = { bag: g.backpack, char: g.helm('steel'), quests: g.scroll + txt('!', 0, 7, 17, '#c8323a'), map: g.map, craft: g.anvil, help: g.keycap, settings: g.gear('gold'), hire: g.person, party: g.person, ledger: g.receipt, open: g.sign, coin: g.coin, lock: g.lock, pve: g.shield, pvp: g.swords, skull: g.skull, heart: g.heart, scroll: g.scroll, cart: g.cart, pricetag: g.pricetag };
export function menuIcon(name) { return (name === 'party' && Art.pairMark('person')) || Art.bareMark(Art.MENU_MARK[name] || 'question') || bare(MENU[name] || g.question); }
// customer reactions to a price (drawn, so they match on every machine)
const FACE = (fill, eyes, mouth, extra = '') => C(fill, 0, 0, 14.6) + eyes + mouth + extra + HL('M-11-4Q-9-11-2-12.6Q-7-9-8.6-3Z', 0.5);
const DOTS = C(INK, -5, -4, 1.9, NS) + C(INK, 5, -4, 1.9, NS);
const EMOTE = {
  cheap: FACE('yellow', at(-5.4, -4, 0.36, 0, P('red', HEART)) + at(5.4, -4, 0.36, 0, P('red', HEART)), P('#7a2c10', 'M-7.4 3Q0 13 7.4 3Z') ),
  fair: FACE('yellow', DOTS, T('M-7 3Q0 10 7 3', 2, INK, 1)),
  pricey: FACE('orange', DOTS, T('M-6 6H6', 2.2, INK, 1), T('M-8-8.6L-2.6-7.4M8-8.6L2.6-7.4', 1.6, INK, 0.9)),
  robbery: FACE('red', DOTS, T('M-6.4 8.4Q0 2.4 6.4 8.4', 2.2, INK, 1), T('M-9-9.6L-2-6M9-9.6L2-6', 2.2, INK, 1)),
  notill: g.bubble(txt('?', 0, 3.6, 19, '#3d8be6')),
  paid: g.coin,
};
export function emoteIcon(type) { return EMOTE[type] ? (Art.bareMark(Art.EMOTE_MARK[type], 'emo') || bare(EMOTE[type], 'emo')) : ''; }
// the pet bar (js/ui-pet.js): orders, stances and the pet's own skills. Placeholder art, simple on purpose.
const OCT = 'M-6-15H6L15-6V6L6 15H-6L-15 6V-6Z';
const PET_ICON = {
  attack: ['crimson', g.swords],
  follow: ['forest', at(0, 0, 0.95, 0, g.uturn)],
  stay: ['slate', P('red', OCT) + P('paper', 'M-9-2.4H9V2.4H-9Z', NS) + HL('M-6-15H6L11-10H-11Z', 0.3)],
  aggressive: ['blood', at(0, 0, 1.45, 0, P('red', BURST)) + at(0, 1, 0.78, 45, g.sword)],
  defensive: ['navy', at(0, 0, 0.92, 0, g.shield)],
  passive: ['slate', txt('Z', -4, 9, 22, '#e8f2ff') + txt('z', 9, -3, 13, '#c8d8f0')],
  cart: ['crate', at(0, 2, 1, 0, g.cart)],
  rattle: ['sand', at(-2, 3, 0.8, 0, g.cart) + T('M10-16Q15-12 10-8M13-19Q20-12 13-5', 1.8, '#fff3c0', 0.95)],
};
export function petIcon(id) { const p = PET_ICON[id] || ['slate', g.question]; return Art.onTile(p[0], 'mark', Art.PET_MARK[id]) || tile(p[0], p[1]); }
export const ICON_NAMES = { pet: Object.keys(PET_ICON),  glyphs: Object.keys(g), abilities: Object.keys(ABILITY), goods: Object.keys(GOOD), profs: Object.keys(PROF), fixtures: Object.keys(FIX), menu: Object.keys(MENU), families: Object.keys(FAMILY), races: Object.keys(RACE), classes: Object.keys(CLASS_GLYPH), weapons: Object.keys(WEAPON) };
