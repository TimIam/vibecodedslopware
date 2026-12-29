// Aisle of the Damned: the world map window. A painted chart of the Long Counter (assets/ui/map.webp, painted by
// tools/art/ui-map.mjs from js/world.js and the geometry below). The picture carries a stamp of the zones and roads
// it was painted from: if the world has moved on since, a simpler chart is drawn from the data here instead, so the
// map can never disagree with the game.
// On top of that: where you are, where you can go right now, quests, dungeons, world bosses, capitals.
//   render(el, { G, onTravel })   el: #worldmap.   Hover a zone for its details, click a green one to travel.
import * as W from './world.js';
import * as UI from './ui.js';
import { on } from './ui-events.js';
import { STAMP } from './ui-map-stamp.js';
import { SIEGE_ZONES, DEPTHS, KEEPS, KEEP_IDS, PORTAL, isSiege } from './siege/data.js';
import { flagUrl, flagOf, holderOf, newsOf, clock } from './siege/flag-pic.js';
import { ICON as WAY } from './ui-waypoints.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WD = 1000, HT = 800;
const REGION_COL = { breadbasket_vale: '#e2b84a', sporewood: '#9a74c8', cogspire: '#a89684', rootlands: '#cf8450', lanternmere: '#58b4d8', middling_wood: '#5aa052',
  shrinking_marches: '#9c9c9c', cold_chain: '#bfe0f2', the_clearance: '#b89a6c', last_aisle: '#c85a48' };
const INK = '#5a4226';
const mixInk = (hex, k = 0.62) => { const n = parseInt(hex.slice(1), 16), d = [0x3a, 0x26, 0x12]; return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (d[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const REGION_INK = Object.fromEntries(Object.entries(REGION_COL).map(([k, v]) => [k, mixInk(v)]));
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const f1 = n => n.toFixed(1);
import { isle, mainland, inPoly } from './map-coast.js';
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
const bend = (a, b) => ((hash(a + b) % 5) - 2) * 7;                       // every road bows a little, always the same way
function roadPath(a, b) {
  const A = W.ZONE[a].pos, B = W.ZONE[b].pos, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, k = bend(a, b);
  return { d: `M${A[0]} ${A[1]}Q${f1(mx - dy / l * k)} ${f1(my + dx / l * k)} ${B[0]} ${B[1]}`, mid: [mx - dy / l * k / 2, my + dx / l * k / 2], ang: Math.atan2(dy, dx) * 180 / Math.PI };
}
const boxHit = (a, b, pad = 2) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

// ---------------------------------------------------------------- terrain glyphs (drawn about 0,0, the ground is y=0)
const T = {
  tree: c => `<path d="M0 0V-5"/><circle cy="-9" r="5.2" fill="${c || '#86a25c'}"/><path d="M-2-8Q0-11 3-9" opacity=".5"/>`,
  pine: c => `<path d="M0 0V-3"/><path d="M-4.6-2L0-14L4.6-2Z" fill="${c || '#5f8a66'}"/><path d="M0-14L1.6-6" opacity=".5"/>`,
  shroom: c => `<path d="M-1.6 0Q-1-5 0-6Q1-5 1.6 0Z" fill="#efe6cf"/><path d="M-7-5Q0-15 7-5Q0-7-7-5Z" fill="${c || '#b278c8'}"/><circle cx="-2" cy="-8.4" r=".9" fill="#fff" stroke="none"/><circle cx="2.4" cy="-7.4" r=".7" fill="#fff" stroke="none"/>`,
  hill: () => `<path d="M-10 0Q0-12 10 0" fill="#d9c48e"/><path d="M-3-5Q1-7 5-3" opacity=".5"/>`,
  mount: () => `<path d="M-11 0L-3-16L1-10L4-13L11 0Z" fill="#b9a688"/><path d="M-3-16L-1-7L-5 0M4-13L5-6" opacity=".55"/>`,
  snow: () => `<path d="M-11 0L-3-17L1-11L4-14L11 0Z" fill="#c7d6de"/><path d="M-3-17L-6-10.6L-3.4-11.6L-1.6-9.4L1-11L-3-17Z" fill="#fff"/><path d="M-1-9L-4 0" opacity=".45"/>`,
  mesa: () => `<path d="M-10 0L-8-9H7L10 0Z" fill="#cf8a58"/><path d="M-8-9L-6-5H8M-2-5V0" opacity=".5"/>`,
  field: () => `<path d="M-9 0H9M-7-3.4H11M-5-6.8H13" stroke="#a8842c"/>`,
  wheat: () => `<path d="M-4 0Q-4-6-2-9M0 0V-10M4 0Q4-6 2-9" stroke="#b08a24"/><circle cx="-2" cy="-9" r="1.1" fill="#e2b84a"/><circle cy="-10.4" r="1.1" fill="#e2b84a"/><circle cx="2" cy="-9" r="1.1" fill="#e2b84a"/>`,
  grass: () => `<path d="M-4 0Q-3-4-5-7M0 0V-8M4 0Q3-4 5-7" stroke="#7c8a44"/>`,
  reed: () => `<path d="M-3 0Q-2-5-3-8M2 0V-9" stroke="#6c7a44"/><path d="M-9 2H-2M1 4H9" stroke="#4f8fa8"/>`,
  pond: () => `<ellipse cx="0" cy="-3" rx="8" ry="3.6" fill="#8ec4d6" stroke="#4f8fa8"/><path d="M-4-3.4H1" stroke="#fff" opacity=".7"/>`,
  dead: () => `<path d="M0 0V-9M0-5L-4-9M0-7L4-11M0-9L-2-13"/>`,
  ruin: () => `<path d="M-8 0H8"/><path d="M-6 0V-9H-3V0M0 0V-5H3V0M5 0V-7" fill="#cfc2a4"/>`,
  tower: () => `<path d="M-4 0V-10H-5.4V-13H-2.6V-11.4H-1.2V-13H1.2V-11.4H2.6V-13H5.4V-10H4V0Z" fill="#c9bca0"/><path d="M-1 0V-4H1V0" fill="#5a4226"/>`,
  flat: () => `<path d="M-9 0H-2M2-3H10M-6-6H3" stroke="#a8a08c"/>`,
  crater: () => `<ellipse cx="0" cy="-3" rx="10" ry="4.4" fill="#8a7a70"/><ellipse cx="0" cy="-2.4" rx="6" ry="2.2" fill="#3c3432" stroke="none"/>`,
  store: () => `<path d="M-10 0V-9H10V0Z" fill="#d8ccb0"/><path d="M-10-9H10V-12H-10Z" fill="#c85a48"/><path d="M-2 0V-5H2V0" fill="#5a4226"/>`,
  palm: () => `<path d="M0 0Q-1-6 1-10"/><path d="M1-10Q-4-13-7-10M1-10Q6-14 8-10M1-10Q0-15-3-15M1-10Q4-15 6-14" stroke="#5f8a66"/>`,
  rock: () => `<path d="M-6 0L-4-5L1-6L6-2L5 0Z" fill="#a8a094"/>`,
  stack: () => `<path d="M-3 0L-2-11H2L3 0Z" fill="#a08a78"/><path d="M0-12Q3-15 0-18Q-3-21 1-23" stroke="#8a8078" opacity=".7"/>`,
  mine: () => `<path d="M-11 0L-2-15L3-9L11 0Z" fill="#a89684"/><path d="M-3 0V-4Q0-7 3-4V0Z" fill="#33261a"/>`,
};
const BIOME = [
  [/farmland/, ['field', 'field', 'wheat', 'tree']], [/mill pond/, ['pond']], [/hills|downs|mound|barrow/, ['hill', 'hill', 'tree']], [/ridge|shrine/, ['hill', 'mount', 'wheat']],
  [/fungal forest|spore/, ['shroom', 'shroom', 'tree']], [/fungal swamp/, ['shroom', 'reed', 'reed']], [/swamp|mire|bog/, ['reed', 'reed']],
  [/foundry|terraced/, ['mount', 'stack', 'mount']], [/mountain|pass|slag/, ['mount', 'mount']], [/mines/, ['mine', 'mount']], [/foothill|lots/, ['hill', 'store', 'mount']],
  [/steppe|tallgrass|plains/, ['grass', 'grass']], [/oak|cops/, ['tree']], [/mesa|scrub/, ['mesa', 'mesa', 'grass']],
  [/tidepool|meadow/, ['palm', 'grass', 'rock']], [/shipwreck|night-bloom/, ['palm', 'grass']], [/reef|coral/, ['rock', 'rock', 'palm']],
  [/mossy wood|old wood|clearing/, ['tree', 'tree', 'pine', 'tree']], [/drained of color/, ['field', 'dead', 'grass']], [/trade road|toll/, ['tower', 'grass', 'tree']],
  [/salt flats/, ['flat', 'flat', 'grass']], [/orchard|crypt/, ['dead', 'dead', 'tree']], [/frozen valley/, ['pine', 'snow', 'pine']], [/frozen plateau/, ['snow', 'flat', 'pine']],
  [/glacier|peaks/, ['snow', 'snow', 'snow']], [/ruined market|ruin/, ['ruin', 'ruin', 'grass']], [/bazaar/, ['ruin']], [/burned|warehouse/, ['ruin', 'dead', 'stack']],
  [/half-there|shadows/, ['ruin', 'tower', 'dead']], [/crater|glassed/, ['crater', 'mount', 'dead']], [/megastore/, ['store', 'store', 'ruin']],
];
function terrainFor(z) { const out = []; for (const [re, list] of BIOME) if (re.test(z.biome)) out.push(...list); return out.length ? out : ['grass', 'tree']; }

// ---------------------------------------------------------------- labels: zone names first, then region names in what is left
let layoutCache = null;
function layout() {
  if (layoutCache) return layoutCache;
  const boxes = [], nodes = W.ZONES.map(z => ({ x: z.pos[0] - 14, y: z.pos[1] - 14, w: 28, h: 28, z: z.id }));
  const bm = W.ZONE.middling_wood.pos;
  const town = { x: bm[0] + 20, y: bm[1] - 9, w: 104, h: 22, z: 'town' };
  const frame = b => (b.x < 22 || b.y < 22 || b.x + b.w > WD - 22 || b.y + b.h > HT - 22 ? 1 : 0);
  const segs = W.CONNECTIONS.map(([a, b]) => [W.ZONE[a].pos, W.ZONE[b].pos]);
  const crosses = b => { let n = 0; const cx = b.x + b.w / 2, cy = b.y + b.h / 2; for (const [A, B] of segs) if (segDist(cx, cy, A[0], A[1], B[0], B[1]) < b.h / 2 + 1 && Math.min(A[0], B[0]) - 4 < b.x + b.w && Math.max(A[0], B[0]) + 4 > b.x) n++; return n; };
  const zl = {};
  for (const z of W.ZONES.slice().sort((a, b) => b.name.length - a.name.length)) {
    const [x, y] = z.pos, w = z.name.length * 6.9 + 8;
    const cands = [
      { k: 'top', name: { x: x - w / 2, y: y - 32, w, h: 16 }, lv: { x: x - 16, y: y + 15, w: 32, h: 13 } },
      { k: 'bottom', name: { x: x - w / 2, y: y + 15, w, h: 16 }, lv: { x: x - 16, y: y + 30, w: 32, h: 13 } },
      { k: 'right', name: { x: x + 17, y: y - 13, w, h: 16 }, lv: { x: x + 17, y: y + 2, w: 32, h: 13 } },
      { k: 'left', name: { x: x - 17 - w, y: y - 13, w, h: 16 }, lv: { x: x - 17 - 32, y: y + 2, w: 32, h: 13 } },
    ];
    let best = null, bc = 1e9;
    cands.forEach((c, i) => {
      let cost = i * 0.6;
      for (const b of [c.name, c.lv]) {
        cost += frame(b) * 100 + crosses(b) * 1.5;
        for (const n of nodes) if (n.z !== z.id && boxHit(b, n, 1)) cost += 12;
        for (const o of boxes) if (boxHit(b, o, 1)) cost += 12;
        if (boxHit(b, town, 1)) cost += 12;
      }
      if (cost < bc) { bc = cost; best = c; }
    });
    zl[z.id] = best; boxes.push(best.name, best.lv);
  }
  boxes.push(town);
  const land = mainland;
  const regions = [];
  for (const r of W.REGIONS) {
    const zs = W.ZONES.filter(z => z.region === r.id); if (!zs.length) continue;
    const words = r.name.replace(/^The /, '').toUpperCase().split(' ');
    const lines = words.join(' ').length > 11 && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [words.join(' ')];
    const w = Math.max(...lines.map(l => l.length)) * 13.4 + 6, h = lines.length * 19 + 2;
    const cx = zs.reduce((a, z) => a + z.pos[0], 0) / zs.length, cy = zs.reduce((a, z) => a + z.pos[1], 0) / zs.length;
    let best = null, bc = 1e9;
    for (let dy = -150; dy <= 150; dy += 12) for (let dx = -170; dx <= 170; dx += 14) {
      const b = { x: cx + dx - w / 2, y: cy + dy - h / 2, w, h };
      let cost = Math.hypot(dx, dy * 1.2) / 55 + frame(b) * 100;
      for (const o of boxes) if (boxHit(b, o, 3)) cost += 9;
      for (const n of nodes) if (boxHit(b, n, 3)) cost += 9;
      for (const o of regions) if (boxHit(b, o.box, 8)) cost += 20;
      const near = Math.min(...zs.map(z => Math.hypot(z.pos[0] - (cx + dx), z.pos[1] - (cy + dy))));
      const other = Math.min(...W.ZONES.filter(z => z.region !== r.id).map(z => Math.hypot(z.pos[0] - (cx + dx), z.pos[1] - (cy + dy))));
      if (other < near) cost += 6;                                    // a region's name belongs nearer its own zones than anyone else's
      if (r.id !== 'lanternmere' && !inPoly(land, cx + dx, cy + dy)) cost += 3;
      if (cost < bc) { bc = cost; best = b; }
    }
    regions.push({ id: r.id, lines, box: best });
  }
  return (layoutCache = { zl, regions, boxes: boxes.concat(regions.map(r => r.box)), land, nodes });
}

// the geometry, shared with the tool that paints the chart; stamp() is the fingerprint of everything the picture shows
export const GEO = { WD, HT, layout, roadPath, terrainFor, isle, segDist, boxHit, stamp: () => hash(JSON.stringify([W.ZONES.map(z => [z.id, z.pos, z.biome, z.region, z.name]), W.CONNECTIONS])) };
const painted = () => GEO.stamp() === STAMP;

// ---------------------------------------------------------------- the drawn chart (built once): stands in when the painted one is out of date
let baseCache = null;
function baseSvg() {
  if (baseCache) return baseCache;
  const L = layout(), r = rng(20261220);
  const landZones = W.ZONES.filter(z => !isle(z)), isles = W.ZONES.filter(isle);
  const landRoads = W.CONNECTIONS.filter(([a, b, k]) => k !== 'ferry');
  // the land mass: the hull of the mainland zones, a lobe at every zone, a neck along every road, and the islands
  let shape = `<path d="M${L.land.map(p => p.join(' ')).join('L')}Z"/>`;
  for (const z of landZones) shape += `<circle cx="${z.pos[0]}" cy="${z.pos[1]}" r="${66 + (hash(z.id) % 14)}"/>`;
  for (const [a, b] of landRoads) shape += `<path d="${roadPath(a, b).d}" fill="none" stroke="#fff" stroke-width="58" stroke-linecap="round"/>`;
  for (const z of isles) { shape += `<ellipse cx="${z.pos[0]}" cy="${z.pos[1]}" rx="${/reef/.test(z.biome) ? 40 : 52}" ry="${/reef/.test(z.biome) ? 30 : 42}"/>`; for (let i = 0; i < 4; i++) { const a = r() * 6.283, d = 58 + r() * 26; shape += `<circle cx="${f1(z.pos[0] + Math.cos(a) * d)}" cy="${f1(z.pos[1] + Math.sin(a) * d * 0.8)}" r="${f1(7 + r() * 9)}"/>`; } }
  const isLand = (x, y) => inPoly(L.land, x, y) || landZones.some(z => Math.hypot(z.pos[0] - x, z.pos[1] - y) < 52) || isles.some(z => Math.hypot(z.pos[0] - x, z.pos[1] - y) < 30);
  const GOO = `<feGaussianBlur in="SourceGraphic" stdDeviation="15" result="b"/><feTurbulence type="fractalNoise" baseFrequency=".013" numOctaves="4" seed="11" result="n"/><feDisplacementMap in="b" in2="n" scale="64" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="d" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 30 -14" result="t"/>`;
  const FR = `filterUnits="userSpaceOnUse" x="0" y="0" width="${WD}" height="${HT}"`;
  // region washes and the Middle River
  const wash = W.ZONES.map(z => `<circle cx="${z.pos[0]}" cy="${z.pos[1]}" r="${isle(z) ? 60 : 84}" fill="${REGION_COL[z.region] || '#ccc'}"/>`).join('');
  const rivers = W.CONNECTIONS.filter(c => c[2] === 'ferry').map(([a, b]) => `<path d="${roadPath(a, b).d}"/>`).join('');
  // terrain, kept clear of names, nodes and roads
  const glyphs = [], segs = W.CONNECTIONS.map(([a, b]) => [W.ZONE[a].pos, W.ZONE[b].pos]);
  for (const z of W.ZONES) {
    const kinds = terrainFor(z), n = isle(z) ? 5 : 13;
    for (let i = 0, tries = 0; i < n && tries < 90; tries++) {
      const a = r() * 6.283, d = 24 + r() * (isle(z) ? 22 : 60), x = z.pos[0] + Math.cos(a) * d, y = z.pos[1] + Math.sin(a) * d * 0.85;
      if (x < 28 || x > WD - 28 || y < 34 || y > HT - 24 || !isLand(x, y)) continue;
      const b = { x: x - 9, y: y - 15, w: 18, h: 17 };
      if (L.boxes.some(o => boxHit(b, o, 2)) || L.nodes.some(o => boxHit(b, o, 4))) continue;
      if (segs.some(([A, B]) => segDist(x, y - 5, A[0], A[1], B[0], B[1]) < 11)) continue;
      if (glyphs.some(g => Math.abs(g.x - x) < 15 && Math.abs(g.y - y) < 11)) continue;
      const near = W.ZONES.reduce((m, o) => (Math.hypot(o.pos[0] - x, o.pos[1] - y) < Math.hypot(m.pos[0] - x, m.pos[1] - y) ? o : m), z);
      if (near !== z && r() < 0.65) continue;                             // mostly stay in your own zone
      glyphs.push({ x, y, k: kinds[Math.floor(r() * kinds.length)], s: 0.8 + r() * 0.35 }); i++;
    }
  }
  glyphs.sort((a, b) => a.y - b.y);
  const terrain = glyphs.map(g => `<g transform="translate(${f1(g.x)} ${f1(g.y)}) scale(${g.s.toFixed(2)})">${T[g.k]()}</g>`).join('');
  // the sea: swell marks away from the coast
  let waves = '';
  for (let i = 0; i < 120; i++) { const x = 30 + r() * (WD - 60), y = 30 + r() * (HT - 60); if (isLand(x, y) || landZones.some(z => Math.hypot(z.pos[0] - x, z.pos[1] - y) < 100) || isles.some(z => Math.hypot(z.pos[0] - x, z.pos[1] - y) < 62)) continue; waves += `<path d="M${f1(x - 7)} ${f1(y)}q3.5-3.4 7 0t7 0"/>`; }
  // roads
  const KIND = { road: ['#6b4a26', 3, '9 6'], pass: ['#7a5a3a', 2.6, '3 5'], 'rail lift': ['#4a4038', 3, '1 4'], ferry: ['#2f6fb8', 2.4, '2 7'] };
  const roads = W.CONNECTIONS.map(([a, b, k]) => { const p = roadPath(a, b), s = KIND[k] || KIND.road;
    return `<path d="${p.d}" fill="none" stroke="#f3e6c2" stroke-width="${s[1] + 2.6}" stroke-linecap="round" opacity=".55"/><path d="${p.d}" fill="none" stroke="${s[0]}" stroke-width="${s[1]}" stroke-linecap="round" stroke-dasharray="${s[2]}" opacity=".9"/>` +
      (k === 'ferry' ? `<g transform="translate(${f1(p.mid[0])} ${f1(p.mid[1])})" stroke="#1d4a80" stroke-width="1.1" stroke-linejoin="round"><path d="M-6 0H6L4 3.4H-4Z" fill="#e8dcc0"/><path d="M0 0V-7L4.6-1.6H0" fill="#ffd36b"/></g>` : k === 'pass' ? `<path transform="translate(${f1(p.mid[0])} ${f1(p.mid[1])})" d="M-5 3L0-4L5 3" fill="none" stroke="#5a4226" stroke-width="1.6"/>` : ''); }).join('');
  const tr = W.ZONE.middling_wood.landmarks?.[0]?.pos || [520, 410];
  const rocks = `<g transform="translate(${tr[0] + 22} ${tr[1] + 30})" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"><path d="M-9 0L-7-7L-2-9L2-5L2 0Z" fill="#b0a898"/><path d="M5 0L6-5L10-6L13-2L13 0Z" fill="#b0a898"/><path d="M2.6-.6H4.4" stroke="#8a6534" stroke-dasharray="1 1.4"/></g>`;
  baseCache = `<svg class="mp-base" viewBox="0 0 ${WD} ${HT}" aria-hidden="true"><defs>
    <g id="mp-shape" fill="#fff">${shape}</g>
    <filter id="mp-goo" ${FR}>${GOO}</filter>
    <filter id="mp-coast" ${FR}>${GOO}<feMorphology in="t" operator="dilate" radius="1.7" result="fat"/><feComposite in="fat" in2="t" operator="out" result="ring"/><feFlood flood-color="${INK}"/><feComposite in2="ring" operator="in"/></filter>
    <filter id="mp-halo" ${FR}>${GOO}<feMorphology in="t" operator="dilate" radius="8" result="fat"/><feGaussianBlur in="fat" stdDeviation="6" result="soft"/><feFlood flood-color="#dff0e4" flood-opacity=".75"/><feComposite in2="soft" operator="in"/></filter>
    <filter id="mp-wash" ${FR}><feGaussianBlur stdDeviation="20"/></filter>
    <filter id="mp-grain" ${FR}><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .35 0 0 0 0 .24 0 0 0 0 .12 0 0 0 .5 -.12"/></filter>
    <mask id="mp-land" maskUnits="userSpaceOnUse" x="0" y="0" width="${WD}" height="${HT}"><use href="#mp-shape" filter="url(#mp-goo)"/></mask>
    <radialGradient id="mp-sea" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#b9d2c6"/><stop offset=".7" stop-color="#9dbcb4"/><stop offset="1" stop-color="#7a9c9a"/></radialGradient>
    <radialGradient id="mp-paper" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#f6ebcc"/><stop offset=".75" stop-color="#ead9ae"/><stop offset="1" stop-color="#d6bd88"/></radialGradient>
    <radialGradient id="mp-vig" cx=".5" cy=".5" r=".72"><stop offset=".7" stop-color="#3a2408" stop-opacity="0"/><stop offset="1" stop-color="#3a2408" stop-opacity=".42"/></radialGradient>
  </defs>
  <rect width="${WD}" height="${HT}" fill="url(#mp-sea)"/>
  <g fill="none" stroke="#5d8a8a" stroke-width="1.1" stroke-linecap="round" opacity=".55">${waves}</g>
  <use href="#mp-shape" filter="url(#mp-halo)"/>
  <g mask="url(#mp-land)"><rect width="${WD}" height="${HT}" fill="url(#mp-paper)"/><g filter="url(#mp-wash)" opacity=".62">${wash}</g>
    <g fill="none" stroke="#8ec4d6" stroke-width="6" stroke-linecap="round" opacity=".9">${rivers}</g><g fill="none" stroke="#4f8fa8" stroke-width="7.4" stroke-linecap="round" opacity=".28">${rivers}</g>
    <g fill="none" stroke="${INK}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" opacity=".86">${terrain}</g></g>
  <use href="#mp-shape" filter="url(#mp-coast)" opacity=".9"/>
  ${roads}${rocks}
  <rect width="${WD}" height="${HT}" filter="url(#mp-grain)" opacity=".34"/>
  <rect width="${WD}" height="${HT}" fill="url(#mp-vig)"/>
  <rect x="9" y="9" width="${WD - 18}" height="${HT - 18}" fill="none" stroke="#4a3418" stroke-width="3"/><rect x="16" y="16" width="${WD - 32}" height="${HT - 32}" fill="none" stroke="#4a3418" stroke-width="1"/>
  <g transform="translate(${WD - 62} ${HT - 62})" stroke="#4a3418" fill="#4a3418"><circle r="27" fill="#f1e2bd" fill-opacity=".7" stroke-width="1.5"/><path d="M0-36L6.4 0L0 36L-6.4 0Z"/><path d="M-36 0L0-6.4L36 0L0 6.4Z" fill="#c9ad78"/><path d="M0-36L6.4 0H0Z" fill="#c8322a"/><text y="-41" font-size="15" text-anchor="middle" stroke="none" font-family="Georgia, serif" font-weight="700">N</text></g>
  </svg>`;
  return baseCache;
}

// ---------------------------------------------------------------- what is where (quests, dungeons, bosses)
const pretty = id => id.replace(/^(wb|boss|dun|npc|mon)_/, '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
function marks(G) {
  const m = {}, at = z => (m[z] ||= { quests: [], ready: 0, story: [], dungeons: [], bosses: [] });
  let ql = { quests: [], story: [] };
  try { ql = G.questLog(); } catch { }
  for (const q of ql.quests) { const z = q.quest?.zone; if (!W.ZONE[z]) continue; at(z).quests.push(`${q.quest.title}: ${q.have}/${q.n}${q.done ? ' (hand in)' : ''}`); if (q.done) at(z).ready++; }
  for (const s of ql.story) { const z = W.NPC[s.step?.npc]?.zone || W.NPC[s.step?.to]?.zone || s.step?.zone || (W.DUNGEON[s.step?.dungeon] && W.ZONES.find(x => x.dungeons?.includes(s.step.dungeon))?.id); if (W.ZONE[z]) at(z).story.push(s.title); }
  for (const z of W.ZONES) for (const d of z.dungeons || []) { const D = W.DUNGEON[d]; if (D) at(z.id).dungeons.push(D); }
  for (const [b, z] of Object.entries(W.WORLD_BOSS_ZONES || {})) if (W.ZONE[z]) at(z).bosses.push(b === 'boss_grubb' ? 'Grubb, at the Two Rocks' : pretty(b));
  let bodies = []; try { bodies = G.bodies?.() || []; } catch { }
  for (const b of bodies) { const z = b.zone === 'town' ? 'middling_wood' : b.zone; if (W.ZONE[z]) at(z).body = (at(z).body || 0) + 1; }   // corpse runs: where your bodies lie
  for (const w of G.waypoints?.elsewhere() || []) { const z = w.zone === 'town' ? 'middling_wood' : w.zone; if (Object.hasOwn(W.ZONE, z)) (at(z).ways ||= []).push([w.zone === 'town' ? 'Waypoint in Brindlemarket' : 'Waypoint', w.names.join(', ')]); }      // yours and your group's (js/waypoints.js)
  return m;
}

const RING = { here: '#e09a1e', go: '#1f8a2c', danger: '#b8281c', grey: '#7a7062', ok: '#3a2614' }, TXT = { here: '#5a2c06', go: '#0e5216', danger: '#8a1c12', grey: '#544c40', ok: '#2a1c12' };
const ICON = {
  horse: `<circle r="7.4" fill="#fff3d0" stroke="#3a2406" stroke-width="1.3"/><path d="M-3.4 4.6H-1.6V2.8C-2.5 1.8-2.7.6-2.7-.6C-2.7-2.3-1.6-3.2 0-3.2S2.7-2.3 2.7-.6C2.7.6 2.5 1.8 1.6 2.8V4.6H3.4V3.4C4.3 2.4 4.6 1 4.6-.6C4.6-3.4 2.8-5.1 0-5.1S-4.6-3.4-4.6-.6C-4.6 1-4.3 2.4-3.4 3.4Z" fill="#8a4a14" stroke="none"/>`,
  dungeon: `<path d="M-5.4 5.4V-1.2Q-5.4-6.6 0-6.6Q5.4-6.6 5.4-1.2V5.4Z" fill="#2c2018" stroke="#f1e2bd" stroke-width="1.2"/><path d="M-2.6 5V-.6Q-2.6-3.6 0-3.6Q2.6-3.6 2.6-.6V5Z" fill="#ff9a40" stroke="none"/>`,
  boss: `<path d="M0-6.4Q5.6-6.4 5.6-1.2Q5.6 1.8 3.4 3V5.6H-3.4V3Q-5.6 1.8-5.6-1.2Q-5.6-6.4 0-6.4Z" fill="#f4ecd8" stroke="#3a1410" stroke-width="1.2"/><circle cx="-2.2" cy="-1.2" r="1.3" fill="#3a1410" stroke="none"/><circle cx="2.2" cy="-1.2" r="1.3" fill="#3a1410" stroke="none"/>`,
  quest: ch => `<circle r="6.6" fill="#ffd84a" stroke="#3a2406" stroke-width="1.3"/><text y="4.4" text-anchor="middle" font-size="12" font-weight="900" font-family="Georgia, serif" fill="#3a2406" stroke="none">${ch}</text>`,
  story: `<circle r="6.6" fill="#b070f0" stroke="#2a0c4a" stroke-width="1.3"/><path d="M0-4.4L1.3-1.3L4.4 0L1.3 1.3L0 4.4L-1.3 1.3L-4.4 0L-1.3-1.3Z" fill="#fff" stroke="none"/>`,
  capital: `<path d="M0-5L1.5-1.6L5-1.4L2.3.9L3.1 4.4L0 2.5L-3.1 4.4L-2.3.9L-5-1.4L-1.5-1.6Z" fill="#fff" stroke="none"/>`,
  body: `<path d="M-4.6 6V-1.6Q-4.6-6.4 0-6.4Q4.6-6.4 4.6-1.6V6Z" fill="#c8e8ff" stroke="#1c2a3a" stroke-width="1.3"/><path d="M0-4V2.4M-2.2-1.6H2.2" stroke="#1c2a3a" stroke-width="1.3"/>`,
  you: `<path d="M-16 0L-27-8V8Z" fill="#ffd84a" stroke="#3a2406" stroke-width="1.6" stroke-linejoin="round"/>`,
};

// The siege zones are nowhere on the chart (their pos is null: the only way in is the portal), so they hang on a plaque in
// the open water south of the mire: each keep under the flag that flies over it, and the Understock below.
const PLAQUE = { x: 438, y: 706, w: 208, h: 79 };
function siegeInset(G, M) {
  const S = G.siege, P = PLAQUE, now = Date.now(), here = G.mode === 'field' ? G.zoneId : null, open = !!S?.open?.();
  const ring = (id, x, y, w, h) => (here === id ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#ffd84a" fill-opacity=".28" stroke="#ffd84a" stroke-width="1.6"/>` : '');
  const cells = SIEGE_ZONES.map((z, i) => {
    const x = P.x + 7 + (i % 2) * 99, y = P.y + 17 + (i >> 1) * 21, k = S?.state?.keeps?.[z.id], n = newsOf(k, now).kind, raid = n === 'raid' || n === 'warning';
    return `<g class="z sg" data-z="${z.id}"><rect class="hit" x="${x}" y="${y}" width="97" height="20"/>${ring(z.id, x, y, 97, 20)}<image href="${flagUrl(flagOf(k))}" x="${x + 3}" y="${y + 3}" width="21" height="14"/><rect x="${x + 3}" y="${y + 3}" width="21" height="14" fill="none" stroke="${raid ? '#ff6a4a' : '#e8d6a4'}" stroke-width="${raid ? 2 : 1}"/>
      <text class="sgn" x="${x + 29}" y="${y + 14.6}" fill="${raid ? '#ffb09a' : '#fff1cf'}">${esc(KEEPS[z.id].short)}</text>${M[z.id]?.body ? `<g transform="translate(${x + 90} ${y + 10}) scale(.8)">${ICON.body}</g>` : ''}</g>`;
  }).join('');
  const dx = P.x + 7, dy = P.y + 60;
  return `<g class="siege-plaque"><rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="5" fill="#123a30" stroke="#e8d6a4" stroke-width="2"/><rect x="${P.x - 1.5}" y="${P.y - 1.5}" width="${P.w + 3}" height="${P.h + 3}" rx="6" fill="none" stroke="#04110d" stroke-width="1.2"/>
    <text class="sgt" x="${P.x + P.w / 2}" y="${P.y + 12.5}" text-anchor="middle" fill="#ffd76a">SIEGE ZONES, LEVEL 25</text>${cells}
    <g class="z sg" data-z="${DEPTHS.id}"><rect class="hit" x="${dx}" y="${dy}" width="196" height="16"/>${ring(DEPTHS.id, dx, dy, 196, 16)}<text class="sgn" x="${P.x + P.w / 2}" y="${dy + 12}" text-anchor="middle" fill="${open ? '#a6f79c' : '#b9c6b6'}">${esc(DEPTHS.name)}: ${open ? 'open' : `shut, ${S?.held?.()?.length || 0} of ${KEEP_IDS.length} held`}</text></g></g>`;
}
function siegeTip(G, id, body) {
  const S = G.siege, z = W.ZONE[id] || SIEGE_ZONES.find(x => x.id === id) || DEPTHS, lines = [{ text: z.name, color: '#ffd36b' }, { text: 'Siege zone \u00b7 level 25', color: '#ccc' }, { text: z.text, cls: 'desc' }];
  if (id === DEPTHS.id) lines.push({ row: ['Keeps held', `${S?.held?.()?.length || 0} of ${KEEP_IDS.length}`] }, { text: 'Opens while your side holds all four keeps.', cls: 'fine' });
  else {
    const k = S?.state?.keeps?.[id], n = newsOf(k);
    lines.push({ row: ['Keep', KEEPS[id].name] }, { row: ['Held by', holderOf(k)] });
    if (n.kind === 'raid') lines.push({ text: `A warband is at the gate, ${clock(n.until - Date.now())} left.`, cls: 'bad' });
    if (n.kind === 'warning') lines.push({ text: `A warband arrives in ${clock(n.until - Date.now())}.`, cls: 'bad' });
    if (n.kind === 'lock') lines.push({ row: ['Locked for', clock(n.until - Date.now())] });
  }
  if (body) lines.push({ rule: true }, { text: 'Your body lies here. Run back to recover it.', color: '#c8e8ff' });
  lines.push({ rule: true }, G.mode === 'field' && G.zoneId === id ? { text: 'You are here.', cls: 'gold' } : { text: `Way in: ${PORTAL.name}, in ${W.ZONE[PORTAL.zone].name}.`, cls: 'fine' });
  return lines;
}

export function render(el, { G, onTravel }) {
  const L = layout(), lv = G.char.level;
  const go = new Set(G.travelOptions().map(o => o.to));
  const from0 = G.stableNear?.()?.place, ride = new Map(from0 ? G.horseBoard().filter(r => r.known && r.to !== from0).map(r => [r.to, r]) : []);      // beside a stable: where its horses go (js/travel.js)
  const shoe = (x, y, r) => `<g transform="translate(${x} ${y})">${r.right || r.toward ? '<circle class="pulse" r="9" fill="none" stroke="#1f8a2c" stroke-width="2.4"/>' : ''}${ICON.horse}</g>`;
  const rideTip = id => { const r = ride.get(id); return r ? [{ row: ['By horse', `${r.fare ? r.fare + 'g' : 'free'}, ${r.roads} road${r.roads === 1 ? '' : 's'}`] }, r.right ? { text: 'Right for your level.', cls: 'ok' } : r.toward && { text: `The nearest stable you know to ${r.toward.name}, which is right for your level.`, cls: 'ok' }, { text: 'Click to ride there.', cls: 'ok' }] : null; };
  const here = G.mode === 'field' ? G.zoneId : null, inTown = G.mode !== 'field';
  const M = marks(G);
  const state = z => (z.id === here ? 'here' : go.has(z.id) ? 'go' : lv < z.levels[0] - 2 ? 'danger' : lv > z.levels[1] + 3 ? 'grey' : 'ok');
  // routes you can take right now, drawn over the chart
  const from = here || (inTown ? 'middling_wood' : null);
  const routes = from ? [...go].filter(z => W.ZONE[z] && z !== from).map(z => { const c = W.CONNECTIONS.find(([a, b]) => (a === from && b === z) || (b === from && a === z)); return c ? `<path class="route" d="${roadPath(c[0], c[1]).d}"/>` : ''; }).join('') : '';
  const regions = L.regions.map(r => `<text class="rg" fill="${REGION_INK[r.id]}" text-anchor="middle">${r.lines.map((l, i) => `<tspan x="${f1(r.box.x + r.box.w / 2)}" y="${f1(r.box.y + 16 + i * 19)}">${esc(l)}</tspan>`).join('')}</text>`).join('');
  const nodes = W.ZONES.map(z => {
    const [x, y] = z.pos, st = state(z), l = L.zl[z.id], mk = M[z.id];
    const anchor = l.k === 'right' ? 'start' : l.k === 'left' ? 'end' : 'middle';
    const nx = l.k === 'right' ? l.name.x : l.k === 'left' ? l.name.x + l.name.w : x, lx = l.k === 'right' ? l.lv.x : l.k === 'left' ? l.lv.x + l.lv.w : x;
    let extra = '', slot = 0;
    const put = (svg, dx, dy) => { extra += `<g transform="translate(${x + dx} ${y + dy})">${svg}</g>`; };
    if (mk) {
      const side = l.k === 'right' ? -1 : 1;
      for (const d of mk.dungeons) put(ICON.dungeon, side * (17 + 13 * slot++), 6);
      if (mk.bosses.length) put(ICON.boss, side * (17 + 13 * slot++), 6);
      if (mk.ways) put(WAY, side * (17 + 13 * slot++), 5);
      if (mk.quests.length) put(ICON.quest(mk.ready ? '?' : '!'), l.k === 'top' || l.k === 'bottom' ? 12 : side * -13, -10);
      if (mk.body) put(`<circle class="pulse" r="9" fill="none" stroke="#c8e8ff" stroke-width="2"/>${ICON.body}`, l.k === 'top' || l.k === 'bottom' ? 0 : side * -13, l.k === 'top' ? 15 : -22);
      if (mk.story.length) put(ICON.story, l.k === 'top' || l.k === 'bottom' ? -12 : side * -13, mk.quests.length && l.k !== 'top' && l.k !== 'bottom' ? 6 : -10);
    }
    if (ride.has(z.id)) extra += shoe(x + 10, y + 11, ride.get(z.id));
    return `<g class="z ${st}${go.has(z.id) || ride.has(z.id) ? ' go' : ''}" data-z="${z.id}">${st === 'here' ? `<circle class="pulse" cx="${x}" cy="${y}" r="16"/><circle class="spin" cx="${x}" cy="${y}" r="20.5"/>` : ''}${go.has(z.id) ? `<circle class="halo" cx="${x}" cy="${y}" r="15"/>` : ''}
      <circle class="hit" cx="${x}" cy="${y}" r="22"/><circle class="rim" cx="${x}" cy="${y}" r="${st === 'here' ? 16 : 14}"/><circle cx="${x}" cy="${y}" r="${st === 'here' ? 12.5 : 10.5}" fill="${z.contested ? '#b8483a' : REGION_COL[z.region] || '#7aa860'}" stroke="${RING[st]}" stroke-width="3.6"/>
      ${z.contested ? `<path d="M${x - 4.2} ${y - 4.2}L${x + 4.2} ${y + 4.2}M${x + 4.2} ${y - 4.2}L${x - 4.2} ${y + 4.2}" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : z.city ? `<g transform="translate(${x} ${y}) scale(1.15)">${ICON.capital}</g>` : ''}
      <text class="zn" x="${f1(nx)}" y="${f1(l.name.y + 12.6)}" fill="${TXT[st]}" text-anchor="${anchor}">${esc(z.name)}</text><text class="zl" x="${f1(lx)}" y="${f1(l.lv.y + 10.4)}" fill="${TXT[st]}" text-anchor="${anchor}">${z.levels.join('-')}</text>${extra}
      ${st === 'here' ? `<g class="you" transform="translate(${x} ${y})">${ICON.you}</g>` : ''}</g>`;
  }).join('');
  const bm = W.ZONE.middling_wood.pos, bx = bm[0] + 30, by = bm[1] + 4, tgo = go.has('town');
  const town = `<g class="z town${tgo || ride.has('town') ? ' go' : ''}${inTown ? ' here' : ''}" data-z="town">${inTown ? `<circle class="pulse" cx="${bx}" cy="${by - 1}" r="15"/>` : ''}<circle class="hit" cx="${bx + 30}" cy="${by}" r="34"/><path d="M${bx - 9} ${by + 8}V${by - 2}L${bx} ${by - 11}L${bx + 9} ${by - 2}V${by + 8}Z" fill="#e8b84a" stroke="${inTown ? RING.here : tgo ? RING.go : RING.ok}" stroke-width="3" stroke-linejoin="round"/><path d="M${bx - 2.6} ${by + 8}V${by + 1.6}H${bx + 2.6}V${by + 8}" fill="#5a2c06"/><text class="zn" x="${bx + 14}" y="${by + 5}" fill="${inTown ? TXT.here : tgo ? TXT.go : '#5a2c06'}" text-anchor="start">Brindlemarket</text>${ride.has('town') ? shoe(bx + 7, by + 13, ride.get('town')) : ''}${inTown ? `<g class="you" transform="translate(${bx - 3} ${by - 1})">${ICON.you}</g>` : ''}</g>`;
  const lg = (svg, text) => `<span><svg viewBox="-9 -9 18 18">${svg}</svg>${text}</span>`;
  // the chart underneath is built (and rasterised, with its filters) once; only the markers on top are redrawn
  if (!el.querySelector('.mapwrap')) { el.innerHTML = `<div class="mapwrap"><div class="mapinner">${painted() ? `<img class="mp-base" src="${new URL('../assets/ui/map.webp', import.meta.url).href}" alt="" draggable="false">` : baseSvg()}<svg class="mp-top" viewBox="0 0 ${WD} ${HT}"></svg></div><div class="mapctl"><button class="mc-in" title="Zoom in (or scroll)">+</button><button class="mc-out" title="Zoom out">&minus;</button><button class="mc-home" title="Show the whole map">1:1</button></div><div class="mapzoom"></div></div><div class="legend"></div>`; wireView(el); }
  const topSvg = `${regions}${routes}${nodes}${town}${siegeInset(G, M)}`, fresh = el._top !== topSvg;
  if (fresh) { el._top = topSvg; UI.hideTip(); el.querySelector('.mp-top').innerHTML = topSvg; }
  if (fresh) el.querySelector('.legend').innerHTML = `${lg(`<circle r="6" fill="#e8dcc0" stroke="${RING.here}" stroke-width="3"/>`, 'You are here')}${lg(`<circle r="6" fill="#e8dcc0" stroke="${RING.go}" stroke-width="3"/>`, 'Travel there now')}${lg(`<circle r="6" fill="#e8dcc0" stroke="${RING.danger}" stroke-width="3"/>`, `Too dangerous at level ${lv}`)}${lg(`<circle r="6.4" fill="#b8483a" stroke="#4a3420" stroke-width="2"/><path d="M-3-3L3 3M3-3L-3 3" stroke="#fff" stroke-width="1.8"/>`, 'Contested (open war on PvP)')}${lg(ICON.quest('!'), 'Quest')}${lg(ICON.story, 'Story')}${lg(ICON.dungeon, 'Dungeon')}${lg(ICON.boss, 'World boss')}${lg(ICON.body, 'Your body')}${lg(WAY, 'Waypoint')}${lg(`<circle r="7" fill="#7aa860" stroke="#4a3420" stroke-width="2"/>${ICON.capital}`, 'Capital')}`;
  const tipFor = id => {
    if (id === 'town') return [{ text: 'Brindlemarket', color: '#ffd36b' }, { text: 'Neutral grand market · sanctuary', color: '#ccc' }, { text: 'The market town beside the Two Rocks. Your store is here, and nobody may be attacked inside the walls on any server.', cls: 'desc' }, { rule: true }, ...(rideTip(id) || [inTown ? { text: 'You are here.', cls: 'gold' } : tgo ? { text: 'Click to travel.', cls: 'ok' } : { text: 'Reached from the Middling Wood.', cls: 'fine' }])].filter(Boolean);
    if (isSiege(id)) return siegeTip(G, id, M[id]?.body);
    const z = W.ZONE[id], st = state(z), mk = M[id], reg = W.REGIONS.find(r => r.id === z.region);
    const lines = [{ text: z.name, color: st === 'danger' ? '#ff6a5a' : '#ffd36b' }, { text: `${reg?.name || ''} · levels ${z.levels.join('-')}${z.contested ? ' · contested' : ''}`, color: '#ccc' }, { text: z.text || '', cls: 'desc' },
      { row: ['Land', z.biome] }, (z.city || z.hub) && { row: [z.city ? 'Capital' : 'Outpost', z.city ? W.CITIES.find(c => c.id === z.city)?.name || pretty(z.city) : z.hub] }];
    for (const d of mk?.dungeons || []) lines.push({ row: ['Dungeon', `${d.name} (${d.level})`] });
    for (const b of mk?.bosses || []) lines.push({ row: ['World boss', b] });
    if (id === PORTAL.zone) lines.push({ row: ['Portal', `${PORTAL.name} (${PORTAL.level})`] });
    for (const w of mk?.ways || []) lines.push({ row: w });
    if (mk?.body) lines.push({ rule: true }, { text: mk.body > 1 ? `${mk.body} of your bodies lie here. Run back to recover them.` : 'Your body lies here. Run back to recover it.', color: '#c8e8ff' });
    if (mk?.story.length || mk?.quests.length) { lines.push({ rule: true }); for (const s of mk.story) lines.push({ text: 'Story: ' + s, cls: 'gold' }); for (const q of mk.quests) lines.push({ text: q, cls: /hand in/.test(q) ? 'ok' : '' }); }
    if ((z.city || z.hub) && !ride.has(id) && !G.knowsPlace?.(id)) lines.push({ text: 'Its horse path is not found yet: walk into the town once.', cls: 'fine' });
    lines.push({ rule: true }, ...(rideTip(id) || [st === 'here' ? { text: 'You are here.', cls: 'gold' } : go.has(id) ? { text: G.inCombat?.() ? 'You are in combat.' : 'Click to travel.', cls: G.inCombat?.() ? 'bad' : 'ok' } : { text: st === 'danger' ? `Much too dangerous at level ${lv}.` : 'No road from where you stand.', cls: st === 'danger' ? 'bad' : 'fine' }]));
    return lines.filter(Boolean);
  };
  el._tipFor = tipFor; el._travel = onTravel;      // the handlers below outlive this call: they always read the newest closures
  if (fresh) el.querySelectorAll('.z').forEach(g => {
    const id = g.dataset.z;
    g.addEventListener('mouseenter', ev => UI.showTip(ev, el._tipFor(id), { foot: 'the long counter' }));
    g.addEventListener('mousemove', ev => UI.moveTip(ev));
    g.addEventListener('mouseleave', () => UI.hideTip());
    if (g.classList.contains('go')) g.addEventListener('click', () => { if (el._dragged) return; UI.hideTip(); el._travel?.(id); });   // (a click that ends a drag is not a click)
  });
}
// ---------------------------------------------------------------- zoom and pan
// Scroll (or + / -) zooms about the pointer, dragging moves the chart, double-click zooms in, 1:1 shows it whole.
// The chart is zoomed by making it bigger inside its frame, so it is redrawn sharp at every step.
const MAXZ = 3.2;
let mapEl = null;
const viewOf = el => el._view || (el._view = { k: 1, x: 0, y: 0 });
function applyView(el) {
  const wrap = el.querySelector('.mapwrap'); if (!wrap) return;
  const v = viewOf(el), W = wrap.clientWidth, H = wrap.clientHeight;
  v.k = Math.max(1, Math.min(MAXZ, v.k)); if (v.k < 1.02) v.k = 1;
  v.x = Math.min(0, Math.max(W * (1 - v.k), v.x)); v.y = Math.min(0, Math.max(H * (1 - v.k), v.y));
  const inner = wrap.querySelector('.mapinner');
  inner.style.width = (v.k * 100).toFixed(2) + '%'; inner.style.height = (v.k * 100).toFixed(2) + '%'; inner.style.left = v.x.toFixed(1) + 'px'; inner.style.top = v.y.toFixed(1) + 'px';
  wrap.classList.toggle('zoomed', v.k > 1);
  wrap.querySelector('.mapzoom').textContent = `Zoom ${v.k.toFixed(1)}x \u00b7 drag to move`;
  wrap.querySelector('.mc-out').disabled = wrap.querySelector('.mc-home').disabled = v.k <= 1; wrap.querySelector('.mc-in').disabled = v.k >= MAXZ;
}
// k: the new zoom. px, py: the point of the frame that stays put (frame pixels; the middle when left out)
function zoomAt(el, k, px, py) {
  const wrap = el.querySelector('.mapwrap'), v = viewOf(el);
  if (px == null) { px = wrap.clientWidth / 2; py = wrap.clientHeight / 2; }
  k = Math.max(1, Math.min(MAXZ, k));
  const r = k / v.k; v.x = px - (px - v.x) * r; v.y = py - (py - v.y) * r; v.k = k;
  applyView(el); UI.hideTip();
}
function wireView(el) {
  mapEl = el;
  const wrap = el.querySelector('.mapwrap');
  const local = ev => { const r = wrap.getBoundingClientRect(), s = r.width / Math.max(1, wrap.clientWidth); return [(ev.clientX - r.left) / s, (ev.clientY - r.top) / s, s]; };   // the window is zoomed by --ui
  wrap.addEventListener('wheel', ev => { ev.preventDefault(); const [x, y] = local(ev); zoomAt(el, viewOf(el).k * (ev.deltaY < 0 ? 1.3 : 1 / 1.3), x, y); }, { passive: false });
  wrap.addEventListener('dblclick', ev => { if (ev.target.closest('.mapctl, .z.go')) return; const [x, y] = local(ev); zoomAt(el, viewOf(el).k >= MAXZ ? 1 : viewOf(el).k * 1.8, x, y); });
  wrap.querySelector('.mapctl').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; zoomAt(el, b.classList.contains('mc-home') ? 1 : viewOf(el).k * (b.classList.contains('mc-in') ? 1.5 : 1 / 1.5)); });
  wrap.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || ev.target.closest('.mapctl')) return;
    const v = viewOf(el), [, , s] = local(ev), x0 = ev.clientX, y0 = ev.clientY, vx = v.x, vy = v.y;
    let moved = false;
    el._dragged = false;
    const move = e => {
      if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
      if (!moved) { moved = true; wrap.classList.add('drag'); UI.hideTip(); }
      v.x = vx + (e.clientX - x0) / s; v.y = vy + (e.clientY - y0) / s; applyView(el);
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); wrap.classList.remove('drag'); if (moved) { el._dragged = true; setTimeout(() => { el._dragged = false; }, 0); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  addEventListener('resize', () => applyView(el));
  on('close', e => { if (e.id === 'map') { el._view = { k: 1, x: 0, y: 0 }; applyView(el); } });     // it opens whole again next time
  applyView(el);
}
// for tests and tools: the current view, and setting it. frac: the point of the chart (0..1, 0..1) to centre on.
export function view() { if (!mapEl) return null; const v = viewOf(mapEl), w = mapEl.querySelector('.mapwrap'); return { k: +v.k.toFixed(2), x: Math.round(v.x), y: Math.round(v.y), w: w.clientWidth, h: w.clientHeight }; }
export function zoomTo(k, frac) {
  if (!mapEl) return null;
  const w = mapEl.querySelector('.mapwrap'), v = viewOf(mapEl);
  zoomAt(mapEl, k);
  if (frac) { v.x = w.clientWidth / 2 - frac[0] * w.clientWidth * v.k; v.y = w.clientHeight / 2 - frac[1] * w.clientHeight * v.k; applyView(mapEl); }
  return view();
}
// for tests: do any two labels on the chart overlap?
export function labelReport() {
  const L = layout(), b = L.boxes;
  let hits = 0;
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (boxHit(b[i], b[j], -1)) hits++;
  let onNode = 0;
  for (const o of b) for (const n of L.nodes) if (boxHit(o, n, -2) && !(o === L.zl[n.z]?.name || o === L.zl[n.z]?.lv)) onNode++;
  return { labels: b.length, overlaps: hits, onNodes: onNode, regions: L.regions.map(r => ({ id: r.id, x: Math.round(r.box.x), y: Math.round(r.box.y) })) };
}
