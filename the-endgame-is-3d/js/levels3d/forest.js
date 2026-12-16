import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
// The Endgame is 3D, Level 2: The Low Wood. A dim old wood that scrolls sideways: the forest floor with its two deer
// trails (the 2D ground's own formula), sunlit glades wherever the rules left the trees out, the border wood that
// closes the far side and both ends, ferns, mushrooms and litter underfoot, and how the three prop kinds (pine, oak,
// bush) stand, fall and burn. Nothing here changes a rule: the trees are g.props, drawn by world3d from the specs
// below. (The interface is in docs/engine-core.md; what this module does is in docs/level-forest.md.)

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { kinds as RULES } from '/the-endgame-is-me/js/levels/forest.js';   // read only: burn times
import { REAL } from '../look3d.js';   // (the stylized-realism look: everything it changes here stands behind this)

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const col = c => new THREE.Color(c);

// the 2D ground's deer trails (levels/forest.js ground()): centre line of trail k = 0, 1 at world x
export const trailY = (x, k) => 60 + k * 60 + Math.sin(x / 70 + k * 2.1) * 18 + Math.sin(x / 23) * 4;
const offTrail = (x, y) => Math.min(Math.abs(y - trailY(x, 0)), Math.abs(y - trailY(x, 1)));

// ground colours: [0-3] the floor's four greens, [4] needle litter under the crowns, [5] moss, [6-7] glade grass,
// [8-9] the trails, [10-13] fallen leaves, [14] a moss fleck (the 2D palette, lifted for the 3D light)
const FLOOR = {
  // (the real look: its sun and sky light the floor themselves and its trees throw real shade on it, so the paint is
  // lighter and less saturated: moss and leaf mould, not poster green)
  storybook: REAL ? ['#34482c', '#3f5633', '#4b663a', '#587642', '#6b5c3e', '#62853f', '#63874a', '#86a558', '#86714e', '#a08a64', '#8a7140', '#a68a4c', '#6e5a34', '#b89c58', '#78a444']
    : ['#243a25', '#2d4729', '#37562f', '#436536', '#54482d', '#568238', '#557f3d', '#739c4a', '#75603f', '#8e7752', '#8a7140', '#a68a4c', '#6e5a34', '#b89c58', '#78a444'],
  moonrise: ['#0c172d', '#10213c', '#163451', '#1b5160', '#4b2438', '#296d6a', '#277278', '#479686', '#864335', '#c8793b', '#9a3334', '#f38744', '#9d5437', '#ffb552', '#57b297'],
  ashen: ['#10151e', '#212433', '#3c3945', '#65535a', '#522924', '#465052', '#555056', '#866453', '#693b2c', '#ca8661', '#932217', '#c94d28', '#6f3942', '#d99c52', '#9d7741'],
  sugar: ['#407d76', '#40a88f', '#52c693', '#73d687', '#945f87', '#5bca92', '#47b797', '#91dd78', '#c5818e', '#f2aa9e', '#e79b7d', '#ffc180', '#c17e9b', '#ffda88', '#d2ef85'],
  storm: ['#102d33', '#144447', '#1a5a4d', '#2d7355', '#6c381e', '#4e9430', '#3e672b', '#8ea423', '#975122', '#c07223', '#9a5024', '#d08b38', '#5d3421', '#feb735', '#96b836'],
  choir: ['#13171b', '#23262c', '#353d35', '#46493d', '#4c3e32', '#4b4b37', '#434433', '#585444', '#5a4a37', '#806139', '#705117', '#947a4c', '#584033', '#b9a26a', '#7f8a30'],
  brass: ['#1a2127', '#29333a', '#3a474a', '#525f5c', '#4a3429', '#465a50', '#435550', '#677664', '#5f4434', '#9a6a3c', '#7d4526', '#c08a42', '#563c30', '#dfb163', '#6f8e74'],
  dust: ['#3c3227', '#565039', '#685032', '#816643', '#6b5035', '#8a7147', '#937946', '#a89058', '#836338', '#ae7945', '#b18840', '#b4985e', '#78603a', '#d5b379', '#a19642'],
};

// the openness mask: one texel every CELL px over the map; r = px to the nearest trunk / OPEN_MAX
const CELL = 4, OPEN_MAX = 40;

// ---------------------------------------------------------------------------------------------- the props' looks

// standing trees are smaller than the Clearing's (the 2D crowns are ⌀ 12 and 14, and the strip is only 144 px deep);
// fallen and burnt models are made at their 2D size and are not scaled. While a tree tips over, world3d still draws
// the standing model, so it keeps the standing scale for the length of the fall.
const H1 = (s, k) => hash(s % 9973, k);
const FALL = 0.36;
const lastUp = new WeakMap();
const standing = (p, g) => {
  if (p.state === 'up') { lastUp.set(p, g.t); return true; }
  const t = lastUp.get(p);
  return p.state === 'down' && t != null && g.t - t >= 0 && g.t - t < FALL;
};
// a tree on fire stays a tree, charring, until the rules take it away (2D draws the whole crown to the end); in its
// last quarter it sinks toward the stump that is left on the scorch, so the swap is not a pop
const sink = p => {
  if (!p.burning || p.state !== 'up') return 1;
  const k = p.burnT / (RULES[p.kind]?.burnTime || 7), e = clamp((k - 0.75) / 0.25, 0, 1);
  return 1 - 0.5 * e * e * (3 - 2 * e);
};
const treeScale = (p, g) => standing(p, g) ? (0.72 + H1(p.seed, 5) * 0.14) * sink(p) : 1;
const bushScale = (p, g) => standing(p, g) ? (1.3 + H1(p.seed, 5) * 0.15) * sink(p) : 1;
// (world3d's default shows the burnt stump from 55% of the fire on, while the rules still have the tree standing and
// slowing heroes: name the standing model ourselves; nothing returned = the engine's own choice)
const upName = (p, g, api) => { const n = p.kind + '_' + (p.seed % 4 + 1); return api?.has?.(n) ? n : undefined; };
// an older, deeper wood than the Clearing: each tree a little different, pines cool and dark, oaks olive and gold
const tints = list => { const cs = list.map(col); return p => p.state === 'gone' ? null : cs[Math.floor(H1(p.seed, 11) * cs.length) % cs.length]; };   // (the burnt stump keeps its own greys)
// (the real look's leaves carry their own colours, in their texture: the tints only set one tree a shade apart from
// the next, and stay near white so the wood is not dimmed twice)
const PINE_TINT = tints(REAL ? ['#eef6f0', '#ffffff', '#e6f0ea', '#f6f6e6', '#dfece6'] : ['#a4c2b2', '#b4ccb6', '#98b8aa', '#c0d0b4', '#8fb0a6']);
const OAK_TINT = tints(REAL ? ['#f4f8e2', '#fffbe0', '#e8f2de', '#fff4d2', '#f0f2d6', '#fff0d0'] : ['#c6d4a2', '#d8da9c', '#b4ca98', '#e2d898', '#c0c890', '#eed9a0']);
const BUSH_TINT = tints(REAL ? ['#f2f8e8', '#fbfae2', '#e8f2e4', '#f8f4e0'] : ['#c4d6ac', '#d6dca4', '#b2cca4', '#dcd6a8']);
const fallYaw = p => -(p.fallA || 0);

// ---------------------------------------------------------------------------------------------- crown fire

// world3d sizes a prop's fire by its rules footprint, which for a tree is the trunk (r 2 to 4): one or two small
// tongues on an 18 px tree. In 2D a burning tree is covered in flame (up to 16 licks across the crown), and fire is
// what this level is about, so the crowns get their own tongues here, through world3d's flame call.
const CROWN = { pine: [22, 5.2], oak: [17, 6.2], bush: [2.6, 2.2] };   // model height and crown radius at scale 1
const burnList = [];
function crownFire(g, ctx, t) {
  const W = ctx.world;
  if (!W?.flame || !W.seenBox) return;
  burnList.length = 0;
  for (const p of g.props || []) if (p.burning && (p.state === 'up' || p.state === 'down') && CROWN[p.kind] && W.seenBox(p.x, p.y, 24)) burnList.push(p);
  if (!burnList.length) return;
  // (thinned out when the whole wood is alight: the flame layer is shared)
  const per = burnList.length <= 30 ? 1 : burnList.length <= 70 ? 0.8 : 0.6;
  for (const p of burnList) {
    const [h0, r0] = CROWN[p.kind], bush = p.kind === 'bush', sd = p.seed % 997;
    const k = clamp(p.burnT / (RULES[p.kind]?.burnTime || 7), 0, 1);
    const pow = clamp(p.burnT / 0.7, 0, 1) * (k > 0.85 ? 0.35 + 0.65 * (1 - k) / 0.15 : 1);
    const n = Math.max(1, Math.round((bush ? 2 : 5) * per));
    if (p.state === 'up') {
      const sc = bush ? bushScale(p, g) : treeScale(p, g), top = h0 * sc, rad = r0 * sc;
      for (let j = 0; j < n; j++) {
        const a = hash(sd, j + 40) * TAU, up = bush ? 0.3 + 0.5 * hash(sd, j + 50) : 0.34 + 0.6 * (j + hash(sd, j + 50)) / n;
        // (a pine narrows to its tip; an oak's crown is a ball; flames sit on the camera's side of it)
        const rr = rad * (p.kind === 'pine' ? 1.05 - up : bush ? 0.7 : 0.75 * Math.sin(Math.min(1, (up - 0.25) / 0.75) * Math.PI) + 0.15) * (0.5 + 0.5 * hash(sd, j + 60));
        const fl = 0.8 + 0.25 * Math.sin(t * (6.5 + j) + j * 1.9 + sd);
        W.flame(p.x + Math.cos(a) * rr, p.y + Math.abs(Math.sin(a)) * rr * 0.6 + 0.4, top * up, (bush ? 3 : 5.4 + 4 * hash(sd, j + 70)) * fl * pow, (bush ? 2.3 : 3.5 + 1.9 * hash(sd, j + 80)), hash(sd, j + 90), 0.95 * Math.min(1, pow * 1.6));
      }
      if (!bush && ctx.glow) ctx.glow.add(p.x, top * 0.7, p.y + 1, '#ff9a3a', 0.3 * pow, rad * 2.2);
    } else {
      // lying along fallA: the stump at p, the trunk 11 long, the crown at its far end
      const ca = Math.cos(p.fallA || 0), sa = Math.sin(p.fallA || 0), len = bush ? 4 : 15;
      for (let j = 0; j < n; j++) {
        const d = len * (bush ? 0.4 + 0.6 * hash(sd, j + 40) : 0.25 + 0.75 * (j + hash(sd, j + 40)) / n), o = (hash(sd, j + 50) - 0.5) * (d > 9 ? 6 : 1.5);
        const fl = 0.8 + 0.25 * Math.sin(t * (6.5 + j) + j * 1.9 + sd);
        W.flame(p.x + ca * d - sa * o, p.y + sa * d + ca * o, bush ? 0.5 : 1.2, (bush ? 2.4 : 3.4 + 2.6 * hash(sd, j + 70)) * fl * pow, (bush ? 1.8 : 2.4 + 1.4 * hash(sd, j + 80)), hash(sd, j + 90), 0.95 * Math.min(1, pow * 1.6));
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------- lazy glade work

// The rules do not keep the glades: they only show as gaps in g.props, and decorate() has no game. So the first
// frame a game stands on this map, the trunks are stamped into the openness mask (the ground shader paints sun and
// grass where the wood is open) and the glades get their grass and flowers.
const swayed = new WeakMap();
function bakeGlades(g, ctx) {
  const st = ctx.state, m = ctx.m;
  const W = st.mw, H = st.mh, dist = st.dist;
  dist.fill(OPEN_MAX);
  const stamp = (x, y) => {
    const c0 = Math.max(0, Math.floor((x - OPEN_MAX) / CELL)), c1 = Math.min(W - 1, Math.ceil((x + OPEN_MAX) / CELL));
    const r0 = Math.max(0, Math.floor((y - OPEN_MAX) / CELL)), r1 = Math.min(H - 1, Math.ceil((y + OPEN_MAX) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const d = Math.hypot((c + 0.5) * CELL - x, (r + 0.5) * CELL - y), i = r * W + c;
      if (d < dist[i]) dist[i] = d;
    }
  };
  for (const p of g.props || []) if (p.kind === 'pine' || p.kind === 'oak') stamp(p.x, p.y);
  for (const t of st.border) stamp(t.x, t.y);
  const data = st.tex.image.data;
  for (let i = 0; i < W * H; i++) data[i * 4] = Math.round(dist[i] / OPEN_MAX * 255);
  st.tex.needsUpdate = true;

  // grass and wildflowers where the sun gets in (never on a trail)
  const tufts = [[], [], []], flowers = [[], [], []];
  const openAt = (x, y) => dist[clamp(Math.floor(y / CELL), 0, H - 1) * W + clamp(Math.floor(x / CELL), 0, W - 1)];
  const step = ctx.quality === 'low' ? 4.6 : 3.4;
  for (let cy = 0; cy * step < m.h; cy++) for (let cx = 0; cx * step < m.w; cx++) {
    const x = (cx + hash(cx, cy * 7 + 1)) * step, y = (cy + hash(cx + 31, cy)) * step;
    if (y < 14 || y > m.h - 12) continue;
    const o = openAt(x, y) + (hash(cx * 3 + 5, cy) - 0.5) * 6;
    if (o < 21 || offTrail(x, y) < 4.5) continue;
    const k = clamp((o - 21) / 9, 0, 1), h = hash(cx * 5 + 2, cy * 3 + 9);
    if (h < 0.75 * k) tufts[(cx + cy) % 3].push({ x, y, rot: hash(cx, cy + 99) * TAU, s: 0.9 + hash(cx + 57, cy) * 0.8 });
    else if (h > 1 - 0.05 * k && hash(Math.floor(x / 34), Math.floor(y / 30) + 7) > 0.45) flowers[Math.floor(hash(cx, cy + 13) * 2)].push({ x, y, rot: hash(cx + 4, cy) * TAU, s: 0.9 + hash(cx, cy + 41) * 0.5 });
  }
  const grp = st.glade = new THREE.Group(); grp.name = 'forest glades';
  const put = (name, list, bend) => {
    const rec = ctx.models.env[name];
    if (!rec || !list.length) return;
    const g3 = ctx.instanceModel(rec.scene, list, { shadows: false });
    if (bend) g3.traverse(o => { if (o.isMesh) { let mt = swayed.get(o.material); if (!mt) swayed.set(o.material, mt = ctx.sway(ctx.cloneMat(o.material), bend)); o.material = mt; } });
    grp.add(g3);
  };
  for (let i = 0; i < 3; i++) { put('grass_tuft_' + (i + 1), tufts[i], 2.2); put('flowers_' + (i + 1), flowers[i], 1.4); }
  ctx.group.add(grp);
  st.counts = { tufts: tufts.reduce((n, l) => n + l.length, 0), flowers: flowers.reduce((n, l) => n + l.length, 0) };
}

// ---------------------------------------------------------------------------------------------- the module

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#37303c' },
  storybook: {
    background: '#3f5f4c', fog: '#5f8a76', sky: ['#4f8a9a', '#7fb0a4', '#b9d2b0'],
    hemi: ['#b4d2c8', '#4a6a3a', 0.98], sun: ['#ffe4ac', 2.4], fill: ['#9cc6c8', 0.4],
    beyond: '#1f3226', hills: true, clouds: true, cloudShadows: 0.75,
    dust: ['#5e5440', '#8a7c5c', '#b8ab86'], foot: '#cfc5a4', clod: '#4e3a24', crack: ['#2c2218', '#4c3c28'],
    leaves: ['#2e5a3a', '#4e7a32', '#6a8f3a', '#8a6a3a', '#c9a24a', '#3d5f2a', '#a7c957'],
  },
  moonrise: {
    fog: '#193a53', hemi: ['#89c6ff', '#553257', 0.92], sun: ['#ffe6b2', 2.52], fill: ['#8bbaff', .54],
    beyond: '#0d1e33', hills: true, clouds: false, cloudShadows: 0.75,
    dust: ['#5e5440', '#8a7c5c', '#b8ab86'], foot: '#cfc5a4', clod: '#4e3a24', crack: ['#2c2218', '#4c3c28'],
    leaves: ['#d53d31', '#f47827', '#983347', '#ffc865', '#ad412b'],
  },
};

// The real look (js/look3d.js) is drawn on the Storybook style: its light for this level, over that style's.
// (real look only: more of the sky and of the bounce off the floor than the Clearing's defaults, since this wood
// is mostly shade; see docs/real-look.md)
const realLight = REAL ? { ...lighting.storybook, ...{ env: 1.0, hemiReal: 0.66, sunReal: 1.3, exposure: 1.06 } } : null;

export default {
  id: 'forest',
  assets: ['env_forest.glb'],
  chunk: 512,
  get palette() { return realLight || lighting[style]; },

  ground(m, ctx) {
    const st = ctx.state;
    st.mw = Math.ceil(m.w / CELL); st.mh = Math.ceil(m.h / CELL);
    st.dist = new Float32Array(st.mw * st.mh).fill(9);
    st.border = [];
    // (closed wood everywhere until the first frame stamps the real trunks in: see bakeGlades)
    st.tex = ctx.mask(() => [9 / OPEN_MAX, 0, 0, 1], { cell: CELL });
    return {
      key: 'lowwood2',
      uniforms: { uOpen: { value: st.tex }, uFC: { value: FLOOR[style].map(col) }, uSeed: { value: ((m.seed ?? 0) % 1000) / 37 } },
      fragmentHead: /* glsl */`
      uniform sampler2D uOpen; uniform vec3 uFC[15]; uniform float uSeed;
      float lwTrail(float x, float k) { return 60.0 + k * 60.0 + sin(x / 70.0 + k * 2.1) * 18.0 + sin(x / 23.0) * 4.0; }`,
      color: /* glsl */`
      // the forest floor: the 2D ground's two octaves (÷26 and ÷8 px) as soft washes of its four dark greens
      float n = eg_noise(p / 26.0 + uSeed) * 0.55 + eg_noise(p / 8.0 + 30.0) * 0.3 + eg_noise(p / 2.7 + 11.0) * 0.15;
      c = mix(uFC[0], uFC[1], smoothstep(0.24, 0.42, n));
      c = mix(c, uFC[2], smoothstep(0.42, 0.58, n));
      c = mix(c, uFC[3], smoothstep(0.58, 0.76, n));
      // how open the wood is here: px to the nearest trunk (0..40), frayed a little
      float fray = (eg_noise(p / 11.0 + 5.0) - 0.5) * 8.0 + (eg_noise(p / 37.0 + 15.0 + uSeed) - 0.5) * 9.0;
      float inMap = smoothstep(-10.0, 6.0, min(min(p.x, uEgMap.x - p.x), min(p.y, uEgMap.y - p.y)) + fray);
      float od = mix(6.0, texture2D(uOpen, p / uEgMap.xy).r * 40.0, inMap);
      float open = smoothstep(18.0, 36.0, od + fray);
      float under = 1.0 - smoothstep(2.0, 15.0, od + fray * 0.5);
      // under the crowns: brown needle and leaf mould, a little darker
      float mould = eg_noise(p / 13.0 + 9.0);
      c = mix(c, uFC[4], under * (0.22 + 0.4 * smoothstep(0.35, 0.7, mould)));
      c *= 1.0 - under * 0.14;
      // cushions of moss in the shade
      float moss = smoothstep(0.64, 0.8, eg_noise(p / 9.0 + 71.0 + uSeed));
      c = mix(c, uFC[5], moss * 0.55 * (1.0 - open));
      // the glades: grass in the sun, warm
      vec3 glade = mix(uFC[6], uFC[7], smoothstep(0.3, 0.72, eg_fbm(p / 30.0 + 3.0 + uSeed)));
      c = mix(c, glade, open * 0.66);
      c = mix(c, (uMoonrise ? vec3(.06,.32,.37) : vec3(1.0, 0.92, 0.62)), open * 0.08);
      // soft painterly strokes
      float st = eg_noise(vec2(p.x * 0.09 + p.y * 0.05, p.y * 0.6 - p.x * 0.1));
      c *= 0.93 + st * 0.11;
      // light through the leaves: small warm dabs that drift a little with the wind, only where the wood is closed
      vec2 dq = p / 6.5 + uWind * uTime * 0.006;
      float dap = smoothstep(0.55, 0.8, eg_noise(dq) * 0.62 + eg_noise(dq * 2.3 + 4.0) * 0.38);
      c = mix(c, c * vec3(1.42, 1.36, 1.0), dap * 0.6 * (1.0 - open));
      // the two deer trails: 5 px wide, broken up, packed earth (levels/forest.js: cy = 60 + 60k + sin(x/70 + 2.1k)·18
      // + sin(x/23)·4)
      for (int k = 0; k < 2; k++) {
        float fk = float(k);
        float slope = cos(p.x / 70.0 + fk * 2.1) * 18.0 / 70.0 + cos(p.x / 23.0) * 4.0 / 23.0;
        float d = abs(p.y - lwTrail(p.x, fk)) / sqrt(1.0 + slope * slope);
        float w = 2.3 + eg_noise(vec2(p.x / 9.0, fk * 7.0 + 2.0)) * 1.5;
        float brk = smoothstep(0.2, 0.48, eg_noise(vec2(p.x / 15.0 + fk * 31.0, p.y / 8.0)));
        float on = (1.0 - smoothstep(w - 1.3, w + 0.9, d)) * (0.5 + 0.5 * brk);
        vec3 dirt = mix(uFC[8], uFC[9], smoothstep(0.35, 0.75, eg_noise(p / 2.6 + fk * 13.0)));
        dirt = mix(dirt, uFC[9] * 1.07, (1.0 - smoothstep(0.0, w * 0.6, d)) * 0.35);
        c = mix(c, dirt, on * 0.92);
      }
      // fallen leaves and flecks of moss: small slanted dabs (the 2D ground's 4320 single pixels)
      {
        vec2 cell = floor(p / 2.6);
        float fh = eg_hash(cell + 17.0);
        if (fh > 0.9) {
          float fa = eg_hash(cell + 29.0) * 6.283;
          vec2 q = fract(p / 2.6) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.5;
          q = vec2(q.x * cos(fa) - q.y * sin(fa), q.x * sin(fa) + q.y * cos(fa));
          float r = length(q * vec2(1.0, ${REAL ? '2.7' : '1.9'}));
          vec3 lc = fh > 0.98 ? uFC[14] : uFC[10 + int(mod(floor(fh * 977.0), 4.0))];
          c = mix(c, lc, ${REAL ? '(1.0 - smoothstep(0.1, 0.17, r)) * 0.6' : '(1.0 - smoothstep(0.17, 0.25, r)) * 0.78'});
        }
      }
      // the wood closes in round the strip: cool shade under the border trees and in the near foreground
      float edge = max(max(1.0 - smoothstep(0.0, 24.0, p.y), smoothstep(150.0, 186.0, p.y) * 0.85), max(1.0 - smoothstep(-26.0, 16.0, p.x + fray), smoothstep(uEgMap.x - 16.0, uEgMap.x + 26.0, p.x + fray)));
      c = mix(c, c * vec3(0.56, 0.68, 0.72), edge * ${REAL ? '0.4' : '0.7'});`,
    };
  },

  decorate(m, ctx) {
    const st = ctx.state, border = st.border ||= [];
    // (built before env_forest.glb has landed, e.g. behind the title: place nothing rather than have the engine warn
    // about every missing model; it builds the level again when the file is in)
    if (!ctx.has('pine_far_1')) return;
    const X0 = -128, X1 = m.w + 128;
    // (each row of the border wood has its own materials: cooler and paler with depth, as distance paints them)
    const rowMat = (k, deep) => src => {
      const mt = ctx.cloneMat(src);
      // (real look: the fog does the distance; the rows only cool a little toward the back)
      if (mt.color) { if (REAL) mt.color.multiply(col('#ffffff').lerp(col('#a9c6c2'), deep * 0.5)); else mt.color.multiply(col('#ffffff').lerp(col('#6f9a98'), deep * 0.6)).multiplyScalar(0.9 - deep * 0.3); }
      return mt;
    };
    const farTree = (x, y, i, row, s, opts) => {
      // (the back rows, mostly hidden, use the two big models only: half the draw calls)
      const pine = hash(i, row * 13 + 40) < 0.6, v = opts === backRows ? 2 : 1 + Math.floor(hash(i, row * 7 + 30) * 2);
      ctx.place((pine ? 'pine_far_' : 'oak_far_') + v, { x, y, rot: hash(i, row + 2) * TAU, s: s * (pine ? 1 : 0.92) }, opts);
      if (x > -OPEN_MAX && x < m.w + OPEN_MAX && y > -OPEN_MAX && y < m.h + OPEN_MAX) border.push({ x, y });
    };
    // the far side: eight rows from just behind the arena's edge to 140 px out, taller toward the back
    const ROWS = [9, -5, -21, -40, -62, -88, -118];
    const nearRows = { group: 'far0', material: rowMat(0, 0.45) }, backRows = { group: 'far1', shadows: false, material: rowMat(1, 1) };
    ROWS.forEach((y0, row) => {
      const deep = row / (ROWS.length - 1), gap = 12.5 + row * 2.4;
      const opts = row < 3 ? nearRows : backRows;
      let i = 0;
      for (let x = X0 + hash(row, 3) * gap; x < X1; x += gap * (0.75 + hash(i, row + 60) * 0.6), i++)
        farTree(x, y0 + (hash(i, row + 80) - 0.5) * (6 + row * 1.5), i, row, 0.9 + deep * 0.5 + hash(i, row + 3) * 0.25, opts);
    });
    // both ends of the strip: the wood goes on (the arena stops at x 5 and x w − 5)
    {
      const opts = nearRows;
      let i = 0;
      for (const [a, b] of [[X0, -9], [m.w + 9, X1]]) for (let y = 18; y < m.h - 8; y += 14) for (let x = a + 6; x < b; x += 15, i++) {
        const px = clamp(x + (hash(i, 5) - 0.5) * 11, a, b), py = y + (hash(i, 6) - 0.5) * 10;
        // (nothing tall right at the bottom of the screen)
        if (py > m.h - 14) continue;
        farTree(px, py, i, 9, 0.88 + hash(i, 8) * 0.3, opts);
      }
    }

    // underfoot. Ferns sway, lit flat like grass; nothing here casts a shadow or looks solid inside the arena
    const fern = { group: 'fern', shadows: false, material: src => { const mt = ctx.sway(ctx.cloneMat(src), 1.7); if (!REAL) mt.color?.multiply(col('#b8cfae')); return mt; } };
    const low = { shadows: false };
    const dead = { group: 'deadwood', shadows: false, material: src => { const mt = ctx.cloneMat(src); mt.color?.multiply(col(REAL ? '#d6d0bc' : '#a39c84')); return mt; } };
    const fernAt = (x, y, k, s = 1) => ctx.place('fern_' + (1 + Math.floor(hash(k, 61) * 3)), { x, y, rot: hash(k, 62) * TAU, s: s * (0.8 + hash(k, 63) * 0.5) }, fern);
    const litterAt = (x, y, k) => ctx.place('litter_' + (1 + (k & 1)), { x, y, h: 0.02, rot: hash(k, 64) * TAU, s: 1 + hash(k, 65) * 0.6 }, low);
    const shroomAt = (x, y, k) => ctx.place('mushrooms_' + (1 + (k & 1)), { x, y, rot: hash(k, 66) * TAU, s: 1 + hash(k, 67) * 0.5 }, low);
    const bushAt = (x, y, k, s) => ctx.place('bush_' + (1 + Math.floor(hash(k, 68) * 2) * 2), { x, y, rot: hash(k, 69) * TAU, s }, { group: 'underbrush', shadows: false, material: rowMat(0, 0.2) });
    // inside the playfield: about one small thing per 480 px², off the trails
    let k = 0;
    for (let cy = 0; cy * 22 < m.h - 28; cy++) for (let cx = 0; cx * 22 < m.w; cx++, k++) {
      const x = (cx + hash(cx, cy + 200)) * 22, y = 16 + (cy + hash(cx + 9, cy + 210)) * 22;
      if (y > m.h - 18 || offTrail(x, y) < 5) continue;
      const h = hash(k, 70);
      if (h < 0.46) fernAt(x, y, k); else if (h < 0.58) shroomAt(x, y, k); else if (h < 0.84) litterAt(x, y, k);
      // (real look: the painted leaf dabs are smaller there; fallen leaves lie in their place)
      else if (REAL) litterAt(x + (hash(k, 91) - 0.5) * 8, y + (hash(k, 92) - 0.5) * 8, k + 1);
    }
    // ...and thicker along the edges of the trails
    for (let t = 0; t < 2; t++) for (let x = 4; x < m.w; x += 9 + hash(k, 71) * 12, k++) {
      const side = hash(k, 72) < 0.5 ? -1 : 1, y = trailY(x, t) + side * (5.5 + hash(k, 73) * 4.5);
      if (y < 18 || y > m.h - 20) continue;
      if (hash(k, 74) < 0.5) litterAt(x, y, k); else if (hash(k, 74) < 0.86) fernAt(x, y, k, 0.9); else shroomAt(x, y, k);
    }
    // the near side (y > 164): only low things, so nothing hides the bottom of the strip from the camera
    for (let cy = 0; cy * 11 < 92; cy++) for (let cx = Math.floor(X0 / 11); cx * 11 < X1; cx++, k++) {
      const x = (cx + hash(cx, cy + 300)) * 11, y = m.h - 15 + (cy + hash(cx + 5, cy + 310)) * 11;
      const h = hash(k, 75), thin = y > m.h + 30 ? 0.5 : 1;
      if (hash(k, 76) > thin) continue;
      if (h < 0.12) bushAt(x, y, k, 1.2 + hash(k, 77) * 0.9); else if (h < 0.5) fernAt(x, y, k, 1.15);
      else if (h < 0.52 && y > m.h - 9) ctx.place('log_mossy', { x, y, rot: hash(k, 78) * TAU, s: 1 + hash(k, 79) * 0.4 }, dead);
      else if (h < 0.54 && y > m.h - 12) ctx.place('stump_mossy', { x, y, rot: hash(k, 78) * TAU, s: 1 + hash(k, 79) * 0.5 }, dead);
      else if (h < 0.57 && y > m.h - 12) ctx.place('root_1', { x, y, rot: hash(k, 78) * TAU, s: 1.1 + hash(k, 79) * 0.5 }, dead);
      else if (h < 0.7) shroomAt(x, y, k); else if (h < 0.8) litterAt(x, y, k);
    }
    // the far side's understory, between the trunks, and the two ends
    for (let cy = 0; cy * 13 < 96; cy++) for (let cx = Math.floor(X0 / 13); cx * 13 < X1; cx++, k++) {
      const x = (cx + hash(cx, cy + 400)) * 13, y = 13 - (cy + hash(cx + 5, cy + 410)) * 13;
      const h = hash(k, 80);
      if (h < 0.3) fernAt(x, y, k, 1.2); else if (h < 0.37 && y > -50) bushAt(x, y, k, 1.3 + hash(k, 77) * 0.9);
      else if (h < 0.47 && y < 11) ctx.place('log_mossy', { x, y, rot: hash(k, 78) * TAU, s: 1 + hash(k, 79) * 0.4 }, dead);
      else if (h < 0.52 && y < 11) ctx.place('stump_mossy', { x, y, rot: hash(k, 78) * TAU, s: 1 + hash(k, 79) * 0.5 }, dead);
      else if (h < 0.58 && y < 11) ctx.place('root_1', { x, y, rot: hash(k, 78) * TAU, s: 1.1 + hash(k, 79) * 0.5 }, dead);
      else if (h < 0.64) shroomAt(x, y, k);
    }
    for (const [a, b] of [[X0, -7], [m.w + 7, X1]]) for (let y = 14; y < m.h - 14; y += 10) for (let x = a; x < b; x += 10, k++) {
      const px = clamp(x + hash(k, 81) * 9, a, b), py = y + hash(k, 82) * 9, h = hash(k, 83);
      if (h < 0.3) fernAt(px, py, k, 1.2); else if (h < 0.36) bushAt(px, py, k, 1.3 + hash(k, 77) * 0.8); else if (h < 0.47) ctx.place('stump_mossy', { x: px, y: py, rot: hash(k, 78) * TAU, s: 1.2 }, dead); else if (h < 0.55) shroomAt(px, py, k);
    }
  },

  // (no grass here: the glades get theirs in bakeGlades, once the trees are known)

  // (fire: 'plain': this module stands its own crown fire on them, see crownFire; world3d keeps to its few tongues)
  props: {
    pine: { fire: 'plain', scale: treeScale, tint: PINE_TINT, states: { up: upName } },
    oak: { fire: 'plain', scale: treeScale, tint: OAK_TINT, states: { up: upName } },
    bush: { fire: 'plain', scale: bushScale, tint: BUSH_TINT, downYaw: fallYaw, states: { up: upName } },
  },

  under(g, ctx, dt, t) {
    const st = ctx.state;
    if (!st.baked && st.tex) { st.baked = true; bakeGlades(g, ctx); }
  },

  // crown fire, then motes in the sun: slow gold specks rising where the wood is open (only what the camera sees)
  over(g, ctx, dt, t) {
    const st = ctx.state, glow = ctx.glow, seen = ctx.seen;
    crownFire(g, ctx, t);
    if (!st.baked || !glow || !seen) return;
    const G = 26, T = ctx.clock, W = st.mw, H = st.mh, m = ctx.m;
    const x0 = Math.max(0, Math.floor(seen.x0 / G)), x1 = Math.min(Math.floor(m.w / G), Math.floor(seen.x1 / G));
    for (let cy = 0; cy * G < m.h; cy++) for (let cx = x0; cx <= x1; cx++) {
      const bx = (cx + hash(cx, cy + 500)) * G, by = (cy + hash(cx + 3, cy + 510)) * G;
      if (by < 16 || by > m.h - 16) continue;
      const o = st.dist[clamp(Math.floor(by / CELL), 0, H - 1) * W + clamp(Math.floor(bx / CELL), 0, W - 1)];
      if (o < 22) continue;
      for (let j = 0; j < 2; j++) {
        const ph = hash(cx * 2 + j, cy + 520), life = (T * (0.05 + ph * 0.04) + ph * 7 + j * 0.5) % 1;
        const a = Math.sin(life * Math.PI) * (0.4 + 0.3 * Math.sin(T * 2.3 + ph * 40));
        if (a <= 0.02) continue;
        glow.add(bx + Math.sin(T * 0.4 + ph * 30) * 7 + (j - 0.5) * 9, 3 + life * 17, by + Math.cos(T * 0.31 + ph * 17) * 5, '#fff0b0', a * 0.6, 1.1 + ph * 0.8);
      }
    }
  },

  // the 2D window on g.cam, as the engine frames it; only the haze is this level's: nearer and thicker than the
  // Clearing's, so the border wood sinks into green mist toward the back
  camera(g, cam, ctx) {
    if (cam.crop) return;
    cam.fogNear = cam.dist * 0.98; cam.fogFar = cam.dist * 2.5;
  },

  dispose(ctx) { ctx.state.glade?.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); },
};
