// Aisle of the Damned: what fish and dishes look like. FISH_LOOK is shared by the item icons (js/ui-icons.js) and the
// fish that hops out of the water (js/fishing-view.js), so the thing you see on the line is the thing in your bag.
// The drawings take ui-icons.js's own shape helpers (foodArt(helpers)): that file imports this one, not the other way.
import { MATERIALS, DISHES, FISH, FISH_CLASS_IDS } from './items.js';

// fish id -> { cls, tier, body, belly, fin, long, deep }: colours, and how long / deep-bodied it is
const COLORS = {      // per class, tiers 1..5: [body, belly, fin]
  river: [['#9fb4b8', '#eef2ea', '#5f7c86'], ['#7ba43e', '#e8ecae', '#d8642c'], ['#8f92a0', '#dcdad0', '#565668'], ['#e0683a', '#ffd6a2', '#a8321c'], ['#7fbde0', '#f0faff', '#3f7cab']],
  lake: [['#b48c3e', '#f0dfa8', '#7a5a24'], ['#8a74bc', '#e4d8f4', '#54428a'], ['#4d7058', '#b6c694', '#2a4236'], ['#7c7072', '#c8b8ae', '#433a3c'], ['#d4e4ec', '#ffffff', '#8fabbd']],
  prize: [['#d07c62', '#f8dfc0', '#8a4636'], ['#558450', '#e6eec8', '#2f5230'], ['#647664', '#d2d6ba', '#37433e'], ['#ee7660', '#ffd0b0', '#a83c30'], ['#93a56e', '#ecebc6', '#ffc93e']],
  trophy: [['#ffc83a', '#fff3b4', '#f08a1a'], ['#3a7ed0', '#ffd678', '#1f4a94'], ['#eef2f8', '#ffffff', '#7fd6e4'], ['#ff7a1a', '#ffe464', '#dc2a18'], ['#2a7894', '#a2e6dc', '#113a56']],
};
const SHAPE = { river: [1, 0.8], lake: [0.92, 1.12], prize: [1.06, 1], trophy: [1.04, 1.08] };
export const FISH_LOOK = {};
for (const id of FISH) {
  const { fish: cls, tier } = MATERIALS[id], c = COLORS[cls]?.[tier - 1], s = SHAPE[cls];
  FISH_LOOK[id] = c ? { cls, tier, body: c[0], belly: c[1], fin: c[2], long: s[0], deep: s[1] } : { cls, tier };
}
FISH_LOOK.fish_bog_eel && Object.assign(FISH_LOOK.fish_bog_eel, { long: 1.25, deep: 0.55 });
export const dishKind = id => DISHES[id]?.dish || null;
export const fishClassOk = c => FISH_CLASS_IDS.includes(c);

// The portraits (tools/art/food-portraits.mjs), 5 fish, 8 dishes and 8 farm goods across. Where a picture sits, for an <image> in an icon.
// What js/farm-goods.js has a model of (this file must not load three.js, so it keeps its own list; tools/goods.test.mjs compares)
export const FARM_PICTURES = [...Object.keys(MATERIALS).filter(id => /^(crop|seed|sapling|farm)_/.test(id)), 'hay_bale', 'livestock_lead', 'trade_wool_blanket', 'badge_lumberjacking', 'badge_farming'];
// the tile behind one: what it is and how good (tier), so a row of seed packets still sorts at a glance
export const FARM_TILE = m => (m.use === 'seed' || m.use === 'herbseed' ? 'slate' : m.use === 'sapling' ? 'navy' : m.source === 'farming' ? ['forest', 'plum', 'crate', 'slate', 'navy'][m.tier - 1] : m.use === 'milk' || m.use === 'trade' ? 'navy' : m.use === 'wool' ? 'plum' : 'forest');
const SHEET = { fish: [new URL('../assets/food/fish.webp', import.meta.url).href, 5, 5, FISH], dish: [new URL('../assets/food/dishes.webp', import.meta.url).href, 8, 5, Object.keys(DISHES)],
  farm: [new URL('../assets/food/farm.webp', import.meta.url).href, 8, 5, FARM_PICTURES] };
export function foodPicture(id) {
  const s = MATERIALS[id]?.fish ? SHEET.fish : DISHES[id] ? SHEET.dish : FARM_PICTURES.includes(id) ? SHEET.farm : null, i = s ? s[3].indexOf(id) : -1; if (i < 0) return null;
  const [src, w, h] = s; return `<svg x="1" y="1" width="46" height="46" viewBox="${i % w * 256} ${Math.floor(i / w) * 256} 256 256"><image href="${src}" width="${w * 256}" height="${h * 256}"/></svg>`;
}
const TIER_TILE = ['crate', 'forest', 'void', 'blood', 'frost'];                  // the tile behind a fish: its water's tier
const JUNK_TILE = 'dark';
const BROTH = ['#d8903c', '#9ab04a', '#8a7a9a', '#d8501e', '#a8d8e8'];            // what a dish's tier does to its sauce

export function foodArt({ P, C, E, L, T, HL, SH, NS, at, txt, STAR5, INK, TIER_FILL }) {
  const steam = T('M-6-10Q-9-13-6-16M0-11Q-3-14 0-17M6-10Q3-13 6-16', 1.8, '#fff', 0.75);
  const fish = (l, marks = '') => at(0, 0, 1, -18, at(0, 0, 1, 0, `<g transform="scale(${l.long} ${l.deep})">`
    + P(l.fin, 'M8 0L17-9Q14 0 17 9Z') + P(l.fin, 'M-5-7Q0-15 8-6L3-5Z') + P(l.fin, 'M-2 6Q1 12 7 5Z')
    + P(l.body, 'M-16 1Q-10-9 0-8Q8-7 11 0Q8 7 0 8Q-10 9-16 1Z')
    + `<path fill="${l.belly}" stroke="none" d="M-14.4 2Q-6 4 9.4 1.4Q6 6.6 0 7Q-9 7.8-14.4 2Z"/>` + marks
    + T('M-7-6Q-3.5 0-7 6', 1.4, INK, 0.55) + HL('M-12-2Q-8-6.6 0-6.4Q-7-4-10-1Z', 0.45) + C('#fff', -11, -1.4, 2, NS) + C(INK, -11.3, -1.4, 1.1, NS) + '</g>'));
  const spots = T('M0-3h.1M4-2h.1M2 1h.1M7 0h.1', 2.4, INK, 0.45);
  const stripes = T('M0-6Q2 0 0 5M4-5Q6 0 4 4', 1.6, INK, 0.4);
  const JUNK = [
    at(0, 0, 1, 28, P('teal', 'M-6-15Q0-19 6-15Q9-6 6 4Q8 13 3 16Q-3 18-6 14Q-8 6-6-2Q-9-10-6-15Z') + L('#e8484a', 'M0-10Q-5-6-6 0M0-10Q5-6 6 0', 2)) + T('M-14 13Q-11 16-14 18', 1.6, '#8fd0e8', 0.8),
    P('paper', 'M-9-16L-6-13L-3-16L0-13L3-16L6-13L9-16V13Q5 17 1 13Q-4 9-9 14Z') + T('M-5-8H5M-5-4H2M-5 0H5M-5 4H0', 1.5, '#4a5a70', 0.8) + SH('M-9 6Q0 2 9 7V13Q5 17 1 13Q-4 9-9 14Z', 0.18),
    C('dark', 0, 2, 13) + C('iron', 0, 2, 8) + T('M0-6V10M-8 2H8M-5.6-3.6L5.6 7.6M5.6-3.6L-5.6 7.6', 1.8, '#c87838', 0.95) + C('orange', 0, 2, 2.6) + P('iron', 'M-5-16H5V-9H-5Z'),
    at(0, 0, 1, -14, P('iron', 'M-9-12V12Q0 17 9 12V-12Z') + E('dark', 0, -12, 9, 3.4) + SH('M-9 2Q-3-2 1 3Q5 8 9 3V12Q0 17-9 12Z', 0.55) + P('steel', 'M-8-14L-3-19Q5-20 9-14Z')),
    P('glass', 'M-13-6L0-13L13-6V9L0 16L-13 9Z') + HL('M-13-6L0-13L13-6L0 1Z', 0.5) + T('M0 1V16M-9-1L-5 5M6 4L9 9', 1.4, '#3a7ab0', 0.7),
  ];
  const bowl = (fill, inside) => E('dark', 0, 1, 15, 4.6) + `<ellipse cx="0" cy="1" rx="13" ry="3.6" fill="${inside}" stroke="none"/>` + P(fill, 'M-15 1Q-13 14-5 15H5Q13 14 15 1Q8 6 0 6Q-8 6-15 1Z') + HL('M-13 5Q-11 12-5 13.4Q-9 9-9.6 6Z', 0.35);
  const little = (l, x, y, s, r) => at(x, y, s, r, `<g transform="scale(${l.long} ${l.deep})">` + P(l.fin, 'M8 0L17-9V9Z') + P(l.body, 'M-14 0Q-6-9 2-7Q9-5 11 0Q9 5 2 7Q-6 9-14 0Z') + C(INK, -8, -1.6, 1.6, NS) + '</g>');
  const leaf = (x, y, r) => at(x, y, 0.5, r, P('green', 'M0-9Q8-4 0 9Q-8-4 0-9Z') + T('M0-7V7', 1.4));
  const lookOf = (cls, t) => FISH_LOOK[FISH[(t - 1) * FISH_CLASS_IDS.length + FISH_CLASS_IDS.indexOf(cls)]];
  const DISH = {
    stew: t => steam + bowl('rust', BROTH[t - 1]) + little(lookOf('lake', t), -2, 0, 0.44, -30) + C('orange', 6, 1, 2) + leaf(10, -1, 60),
    fry: t => P('iron', 'M8 6L18 14L16 17L6 10Z') + E('dark', -2, 2, 14.4, 10) + `<ellipse cx="-2" cy="1.4" rx="11.6" ry="7.6" fill="#3a2c22" stroke="none"/>` + little(lookOf('river', t), -2.6, 1.6, 0.68, -16) + T('M-11-9Q-13-12-11-15M-3-11Q-5-14-3-17', 1.8, '#fff', 0.75),
    soup: t => steam + bowl('blue', BROTH[t - 1]) + leaf(-4, 0, 70) + leaf(4, 1.4, -40) + L('#d8dde6', 'M9 0L16-12', 2),
    pie: t => steam + P('wood', 'M-15 3H15L11 13H-11Z') + P('tan', 'M-16 3Q-12-9 0-9Q12-9 16 3Q12 6 8 3Q4 6 0 3Q-4 6-8 3Q-12 6-16 3Z') + T('M-6-3L-2-6M0-2V-6M6-3L2-6', 1.8, '#7a3c10', 0.9) + at(0, 9, 0.34, 0, P(TIER_FILL[t - 1], 'M-12 0Q-12-13 0-13Q12-13 12 0Q6 3 0 3Q-6 3-12 0Z') + P('bone', 'M-4 2H4L5 12H-5Z')),
    supper: t => E('paper', 0, 4, 17, 9.6) + `<ellipse cx="0" cy="3.4" rx="12" ry="6" fill="#d8cdb4" stroke="none"/>` + little(lookOf('prize', t), -1, 1, 0.86, -10) + leaf(8, 7, 80) + leaf(-9, 7, 110) + E('yellow', 2, 8.4, 3.6, 2),
    roast: t => steam + P('iron', 'M-17 0H17L13 13H-13Z') + C('orange', -8, -2, 5) + C('tan', 1, -4, 6) + C('orange', 9, -1, 4.6) + `<ellipse cx="0" cy="2" rx="12" ry="3" fill="${BROTH[t - 1]}" stroke="none"/>` + leaf(4, -4, 60),
    crumble: t => steam + P('paper', 'M-15 1H15L12 14H-12Z') + P('tan', 'M-16 2Q-13-6-7-5Q-3-11 2-7Q8-10 10-4Q15-4 16 2Z') + at(5, 7, 0.4, 0, P(TIER_FILL[t - 1], 'M-12 0Q-12-13 0-13Q12-13 12 0Q6 10 0 10Q-6 10-12 0Z')),
    feast: t => E('gold', 0, 7, 17.6, 8) + `<ellipse cx="0" cy="6" rx="13.6" ry="5" fill="#7a4a18" stroke="none"/>` + little(lookOf('trophy', t), -1, 0, 1, -12) + leaf(-11, 8, 100) + leaf(11, 9, 70) + C('red', -4, 9, 2.4) + C('red', 5, 9.6, 2.4) + at(11, -11, 0.8, 0, P('yellow', STAR5)),
  };
  return {
    // [palette, body] for a fish or junk material, or null
    fish(id) {
      const l = FISH_LOOK[id]; if (!l) return null;
      if (l.cls === 'junk') return [JUNK_TILE, JUNK[l.tier - 1]];
      if (l.cls === 'trophy') return ['buff', fish(l, stripes) + at(11, -11, 0.85, 0, P('yellow', STAR5))];
      return [TIER_TILE[l.tier - 1], fish(l, l.cls === 'prize' ? spots : l.cls === 'river' ? stripes : '') + (l.cls === 'prize' ? at(12, -12, 0.75, 0, C('red', 0, 0, 6.4) + txt('1', 0, 4, 11, '#fff')) : '')];
    },
    // a dish, by its item id ('dish_...'): one drawing a kind, sauce and fish coloured by tier
    dish(id) { const d = DISHES[id]; return d && DISH[d.dish] ? [['crate', 'forest', 'plum', 'blood', 'navy'][d.tier - 1], DISH[d.dish](d.tier)] : null; },
    // the pantry shelf
    pantry: {
      cooking_salt: ['slate', P('blue', 'M-9-9H9V15H-9Z') + P('steel', 'M-9-9L-6-15H6L9-9Z') + C('paper', 0, 4, 6) + T('M-2 2h.1M2 2h.1M0 5h.1M-3 6h.1M3 6h.1', 2, INK, 0.7) + T('M-3-12h.1M0-12.6h.1M3-12h.1', 1.8, INK, 0.9)],
      cooking_oil: ['amber', P('yellow', 'M-4-16H4V-9Q10-5 10 2V15H-10V2Q-10-5-4-9Z') + P('red', 'M-5-18H5V-13H-5Z') + P('paper', 'M-7 2H7V11H-7Z') + P('orange', 'M0 3Q4 7 0 10Q-4 7 0 3Z', NS) + HL('M-8 0Q-8-4-4-7V-1L-7 1Z', 0.5)],
      flour: ['sand', P('paper', 'M-11-10Q-13 4-11 15H11Q13 4 11-10Z') + P('tan', 'M-11-10L-8-16H8L11-10Z') + T('M0-4V10M0-1Q-5-2-6-6M0-1Q5-2 6-6M0 4Q-5 3-6-1M0 4Q5 3 6-1', 1.8, '#a8762a', 0.95)],
    },
    // a boxed-lunch order: the wire-handled box, its label the colour of the grade
    lunchbox: tier => ['rust', L('#c8d0da', 'M-7-8Q0-19 7-8', 2) + P('red', 'M-15-8H15V13H-15Z') + SH('M-15 4H15V13H-15Z', 0.2) + P('paper', 'M-8-3H8V8H-8Z') + at(0, 2.6, 0.42, 0, P(TIER_FILL[(tier || 1) - 1], 'M8 0L17-9V9Z') + P(TIER_FILL[(tier || 1) - 1], 'M-14 0Q-6-9 2-7Q9-5 11 0Q9 5 2 7Q-6 9-14 0Z')) + P('steel', 'M-3-10H3V-6H-3Z') + HL('M-15-8H15L11-4H-15Z', 0.3)],
    prof: {
      fishing: ['teal', L('#c88a4a', 'M-14 14L10-14', 2.4) + T('M10-14Q17-6 12 4', 1.3, '#fff', 0.95) + C('red', 12, 6, 4) + `<path d="M8.4 7.6A4 4 0 0 0 15.6 7.6Z" fill="#fff" stroke="none"/>` + at(-1, 8, 0.62, 0, fish(FISH_LOOK.fish_coupon_trout)) ],
      cooking: ['rust', T('M-6-9Q-9-12-6-15M1-9Q-2-12 1-15M8-9Q5-12 8-15', 2, '#fff', 0.8) + P('iron', 'M-14-5H14V8Q14 14 8 14H-8Q-14 14-14 8Z') + P('steel', 'M-16-7H16V-3H-16Z') + L('#5a5f6c', 'M-15 0Q-19 1-15 5M15 0Q19 1 15 5', 1.6) + HL('M-11 0H-7V9Q-10 8-11 5Z', 0.35)],
    },
  };
}
