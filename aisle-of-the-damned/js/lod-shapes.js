// The simpler shapes of a piece of scenery, made from the loaded model in a worker (js/simple-worker.js); no three.js and no
// DOM in here. Solid parts lose corners (js/simplify.js); a crown of leaf cards keeps some of its cards: those one sees,
// a little larger, so that it stays as full, as wide and as bright as it was.
//
//   shapes({ groups, levels, shadow }) -> { levels: [mesh], shadow: mesh | null }
//     groups   [{ pos, nor, col (4 each, linear), uv, idx, leaf, tint }]      one for each material. tint: what a surface does to the
//              paint on average (js/surfaces.js averageOf), for a level that is drawn without it
//     levels   [{ error, cards, flat, merge }]     cards: the share of the cards that stay, flat: a bent one becomes a plain one,
//              heart: how far the inside of a crown takes on the colour of its leaves; merge: all in one group, solid parts with a UV below nought
//              (merge 'one': in one group, but with their own UVs, for a material that knows them apart: js/surfaces.js dressMany)
//     fix, each: of a group: more numbers for its corners, { name: [the same for all] } and { name: { n, a: for each } }; si, sw: bones
//     mesh     { pos, nor, col, uv, idx, groups: [[start, count, material]] }
//   islands(part)                      which triangles hang together: [[triangle]]
import { simplify } from './simplify.js';

const CARD = 12;                      // this many triangles and fewer hanging together can be a leaf card
export const SOLID = -1;              // the UV of a corner that has no leaf picture on it (js/lod-mats.js)

export function islands({ pos, idx }) {
  const n = pos.length / 3, up = new Int32Array(n).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map(), out = new Map();
  for (let i = 0; i < n; i++) { const k = Math.round(pos[i * 3] * 1e4) + ',' + Math.round(pos[i * 3 + 1] * 1e4) + ',' + Math.round(pos[i * 3 + 2] * 1e4), j = at.get(k); if (j === undefined) at.set(k, i); else up[root(i)] = root(j); }
  for (let t = 0; t < idx.length; t += 3) { up[root(idx[t + 1])] = root(idx[t]); up[root(idx[t + 2])] = root(idx[t]); }
  for (let t = 0; t < idx.length; t += 3) { const r = root(idx[t]); (out.get(r) || out.set(r, []).get(r)).push(t / 3); }
  return [...out.values()];
}
const full = p => { const n = p.pos.length / 3; return { ...p, si: p.si || new Float32Array(n * 4), sw: p.sw || new Float32Array(n * 4), mat: new Float32Array(n * 4) }; };

// How much of each island is seen from round about, a little above the ground and from well above: [pixels], drawn small and
// without colour. Half of the cards of a crown are inside it, where nobody ever sees them.
const SIDE = 72, WAYS = [0.08, 0.75].flatMap((el, k) => Array.from({ length: 7 }, (_, i) => [(i + k / 2) / 7 * Math.PI * 2, el]));
export function visible({ pos, idx }, isles, isCard) {
  const out = new Float64Array(isles.length), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of idx) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[v * 3 + k]); hi[k] = Math.max(hi[k], pos[v * 3 + k]); }
  const mid = lo.map((v, k) => (v + hi[k]) / 2), span = Math.hypot(...lo.map((v, k) => hi[k] - v)) || 1, z = new Float32Array(SIDE * SIDE), who = new Int32Array(SIDE * SIDE), S = SIDE / span, q = new Float64Array(9);
  for (const [az, el] of WAYS) {
    const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el); z.fill(-1e9); who.fill(-1);
    isles.forEach((isle, id) => {
      let mx = 0, my = 0, r = 1e9;
      if (isCard[id]) { let c = 0; for (const t of isle) for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k] * 3, x = pos[v] - mid[0], y = pos[v + 1] - mid[1], w = pos[v + 2] - mid[2]; mx += (x * ca - w * sa) * S + SIDE / 2; my += (y * ce - (x * sa + w * ca) * se) * S + SIDE / 2; c++; } mx /= c; my /= c; r = 0; }
      for (const t of isle) {
        for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k] * 3, x = pos[v] - mid[0], y = pos[v + 1] - mid[1], w = pos[v + 2] - mid[2], d = x * sa + w * ca; q[k * 3] = (x * ca - w * sa) * S + SIDE / 2; q[k * 3 + 1] = (y * ce - d * se) * S + SIDE / 2; q[k * 3 + 2] = d * ce + y * se; if (isCard[id]) r = Math.max(r, Math.hypot(q[k * 3] - mx, q[k * 3 + 1] - my)); }
        const area = (q[3] - q[0]) * (q[7] - q[1]) - (q[6] - q[0]) * (q[4] - q[1]); if (Math.abs(area) < 1e-6) continue;
        if (isCard[id]) { const ux = pos[idx[t * 3 + 1] * 3] - pos[idx[t * 3] * 3], uy = pos[idx[t * 3 + 1] * 3 + 1] - pos[idx[t * 3] * 3 + 1], uz = pos[idx[t * 3 + 1] * 3 + 2] - pos[idx[t * 3] * 3 + 2], vx = pos[idx[t * 3 + 2] * 3] - pos[idx[t * 3] * 3], vy = pos[idx[t * 3 + 2] * 3 + 1] - pos[idx[t * 3] * 3 + 1], vz = pos[idx[t * 3 + 2] * 3 + 2] - pos[idx[t * 3] * 3 + 2]; if (Math.abs(area) < 0.3 * S * S * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)) continue; }      // seen on its edge a card is not drawn (scenery-scatter.js leafy)
        const x0 = Math.max(0, Math.floor(Math.min(q[0], q[3], q[6]))), x1 = Math.min(SIDE - 1, Math.ceil(Math.max(q[0], q[3], q[6]))), y0 = Math.max(0, Math.floor(Math.min(q[1], q[4], q[7]))), y1 = Math.min(SIDE - 1, Math.ceil(Math.max(q[1], q[4], q[7])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5, u = ((px - q[0]) * (q[7] - q[1]) - (q[6] - q[0]) * (py - q[1])) / area, v = ((q[3] - q[0]) * (py - q[1]) - (px - q[0]) * (q[4] - q[1])) / area; if (u < 0 || v < 0 || u + v > 1) continue;
          if (isCard[id] && Math.hypot(px - mx, py - my) > r * 0.72) continue;      // the corners of a leaf picture are empty
          const d = q[2] + (q[5] - q[2]) * u + (q[8] - q[2]) * v, o = y * SIDE + x; if (d > z[o]) { z[o] = d; who[o] = id; }
        }
      }
    });
    for (const id of who) if (id >= 0) out[id]++;
  }
  return out;
}
// a leaf card hangs in the air by its open edge; what is closed all round is wood or fruit, or the dark heart of a crown
function open(p, isle) { if (isle.length > CARD) return false; if (isle.length < 4) return true; const n = new Map(), at = v => [0, 1, 2].map(k => Math.round(p.pos[v * 3 + k] * 1e4)).join(); for (const t of isle) for (let k = 0; k < 3; k++) { const a = at(p.idx[t * 3 + k]), b = at(p.idx[t * 3 + (k + 1) % 3]), e = a < b ? a + '|' + b : b + '|' + a; n.set(e, (n.get(e) || 0) + 1); } return [...n.values()].includes(1); }
// the four corners of a bent card, by where they are on the leaf picture
function flatten(p, vs) {
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const v of vs) for (const k of [0, 1]) { lo[k] = Math.min(lo[k], p.uv[v * 2 + k]); hi[k] = Math.max(hi[k], p.uv[v * 2 + k]); }
  const near = (u, w) => { let b = -1, bd = 1e9; for (const v of vs) { const d = Math.hypot(p.uv[v * 2] - u, p.uv[v * 2 + 1] - w); if (d < bd) { bd = d; b = v; } } return b; }, [a, b, c, d] = [near(lo[0], lo[1]), near(hi[0], lo[1]), near(hi[0], hi[1]), near(lo[0], hi[1])];
  return new Set([a, b, c, d]).size === 4 ? [a, b, c, a, c, d] : null;
}

// -> { idx, pos, col }: which triangles stay, where the corners of the larger cards are now, and their paint
function crown(p, { error, cards, flat = false, heart = 0 }) {
  const pos = Float32Array.from(p.pos), col = Float32Array.from(p.col), idx = [], isles = islands(p), isCard = isles.map(i => open(p, i)), core = []; const see = visible(p, isles, isCard), list = [];
  isles.forEach((isle, id) => { if (isCard[id]) list.push(id); else if (see[id] > 0) for (const t of isle) core.push(p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]); });
  list.sort((a, b) => see[b] - see[a]); const keep = list.slice(0, Math.ceil(list.length * cards)), corners = id => [...new Set(isles[id].flatMap(t => [p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]]))];
  // as much crown as before, and as bright: what the lost ones showed, the others make up for
  const sum = [0, 0, 0, 0], left = [0, 0, 0, 0]; for (const [ids, to] of [[list, sum], [keep, left]]) for (const id of ids) { const vs = corners(id); to[3] += see[id]; for (const v of vs) for (let k = 0; k < 3; k++) to[k] += see[id] * p.col[v * 4 + k] / vs.length; }
  const grow = Math.min(1.7, Math.sqrt(sum[3] / Math.max(1, left[3]))), light = [0, 1, 2].map(k => left[k] ? (sum[k] / sum[3]) / (left[k] / left[3]) : 1);
  for (const id of keep) {
    const vs = corners(id), c = [0, 1, 2].map(k => vs.reduce((s, v) => s + p.pos[v * 3 + k], 0) / vs.length);
    for (const v of vs) for (let k = 0; k < 3; k++) { pos[v * 3 + k] = c[k] + (p.pos[v * 3 + k] - c[k]) * grow; col[v * 4 + k] = p.col[v * 4 + k] * light[k]; }
    const quad = flat && isles[id].length > 2 && flatten(p, vs); if (quad) idx.push(...quad); else for (const t of isles[id]) idx.push(p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]);
  }
  // the dark heart shows through more: it takes on some of the leaves' light
  if (core.length && left[3] && heart) { const m = [0, 0, 0]; for (const v of core) for (let k = 0; k < 3; k++) m[k] += p.col[v * 4 + k] / core.length; for (const v of new Set(core)) for (let k = 0; k < 3; k++) col[v * 4 + k] *= 1 + heart * Math.max(0, sum[k] / sum[3] / Math.max(1e-4, m[k]) - 1); }
  const solid = core.length ? simplify(full({ ...p, idx: core }), { error: error * 2.5, ratio: 0.05, speck: 0, metres: true }) : [];
  return { idx: [...solid, ...idx], pos, col };
}
function join(parts, merge) {
  const pos = [], nor = [], col = [], uv = [], idx = [], groups = [], more = {};
  for (const [k, v] of Object.entries(parts[0]?.p.fix || {})) more[k] = { n: v.length, a: [] }; for (const [k, v] of Object.entries(parts[0]?.p.each || {})) more[k] = { n: v.n, a: [] };
  parts.forEach(({ p, tris, at, mat, col: C = p.col }) => {
    const seen = new Map(), start = idx.length, plain = merge === true && !p.leaf, T = plain ? p.tint : null;
    for (const v of tris) {
      let k = seen.get(v);
      if (k === undefined) {
        seen.set(v, k = pos.length / 3); pos.push(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]); nor.push(p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]);
        for (let c = 0; c < 3; c++) col.push(T ? C[v * 4 + c] * T.mul[c] + T.add[c] : C[v * 4 + c]);
        if (plain) uv.push(SOLID, SOLID); else uv.push(p.uv[v * 2], p.uv[v * 2 + 1]);
        for (const x in p.fix) more[x].a.push(...p.fix[x]); for (const x in p.each) for (let c = 0; c < p.each[x].n; c++) more[x].a.push(p.each[x].a[v * p.each[x].n + c]);
      }
      idx.push(k);
    }
    if (idx.length > start) groups.push([start, idx.length - start, mat]);
  });
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), uv: Float32Array.from(uv), idx: Uint32Array.from(idx), groups: merge ? [[0, idx.length, 0]] : groups, more: Object.fromEntries(Object.entries(more).map(([k, v]) => [k, { n: v.n, a: Float32Array.from(v.a) }])) };
}
export function shapes({ groups, levels, shadow }) {
  const one = (p, o) => p.leaf ? crown(p, o) : { idx: simplify(full(p), { error: o.error, ratio: 0.04, speck: o.error * 1.5, metres: true }), pos: p.pos };
  const made = levels.map(o => join(groups.map((p, mat) => { const r = one(p, o); return { p, tris: r.idx, at: r.pos, col: r.col, mat }; }), o.merge));
  // The shadow is one shape at every distance, so it never jumps. Of a crown it has what it always had: the cores, which
  // come first, and a third of the cards (js/scenery-scatter.js thin).
  const cast = shadow ? join(groups.map((p, mat) => ({ p, mat, at: p.pos, tris: p.leaf ? p.idx.slice(0, Math.floor(p.idx.length / 3 * shadow.cards) * 3) : simplify(full(p), { error: shadow.error, ratio: 0.04, speck: shadow.error, metres: true }) })), true) : null;
  return { levels: made, shadow: cast };
}
export const buffers = r => [...r.levels, ...(r.shadow ? [r.shadow] : [])].flatMap(m => [m.pos.buffer, m.nor.buffer, m.col.buffer, m.uv.buffer, m.idx.buffer, ...Object.values(m.more).map(v => v.a.buffer)]);
// the same corners with fewer triangles between them: [index], for a shape only its shadow is seen of
export const thin = ({ part, error }) => Uint32Array.from(simplify(full(part), { error, ratio: 0.05, speck: error, metres: true }));
