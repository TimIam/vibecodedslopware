// The simpler shapes of a piece of scenery, made from the loaded model in a worker (js/simple-worker.js); no three.js and no
// DOM in here. Solid parts lose corners (js/simplify.js); a crown of leaf cards keeps some of its cards: those one sees,
// a little larger, so that it stays as full, as wide and as bright as it was.
//
//   shapes({ groups, levels, shadow }) -> { levels: [mesh], shadow: mesh | null }
//     groups   [{ pos, nor, col (4 each, linear), uv, idx, leaf, tint }]      one for each material. tint: what a surface does to the
//              paint on average (js/surfaces.js averageOf), for a level that is drawn without it
//              (a level's shapes stay well inside its error, for a thin bar that goes altogether shows more than an edge that moves;
//              loose: not so with trunks and branches)
//     levels   [{ error, cards, flat, merge }]     cards: the share of the cards that stay, least: but no fewer than this, flat: a bent one becomes a plain one,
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
// the four corners of a card that is nearly flat, by where they are on the leaf picture
function flatten(p, vs, size) {
  const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const v of vs) for (const k of [0, 1]) { lo[k] = Math.min(lo[k], p.uv[v * 2 + k]); hi[k] = Math.max(hi[k], p.uv[v * 2 + k]); }
  const near = (u, w) => { let b = -1, bd = 1e9; for (const v of vs) { const d = Math.hypot(p.uv[v * 2] - u, p.uv[v * 2 + 1] - w); if (d < bd) { bd = d; b = v; } } return b; }, [a, b, c, d] = [near(lo[0], lo[1]), near(hi[0], lo[1]), near(hi[0], hi[1]), near(lo[0], hi[1])];
  if (new Set([a, b, c, d]).size < 4) return null;
  const at = v => p.pos.slice(v * 3, v * 3 + 3), o = at(a), u = at(c).map((x, k) => x - o[k]), w = at(d).map((x, k) => x - at(b)[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
  return vs.some(v => Math.abs(at(v).reduce((s, x, k) => s + (x - o[k]) * n[k], 0)) / l > size * 0.14) ? null : [a, b, c, a, c, d];      // a bough that bends a lot keeps its bend: flat, it would vanish from the side
}

// -> { idx, pos, col }: which triangles stay, where the corners of the larger cards are now, and their paint
function crown(p, { error, cards, least = 0, flat = false, heart = 0 }) {
  const pos = Float32Array.from(p.pos), col = Float32Array.from(p.col), idx = [], isles = islands(p), isCard = isles.map(i => open(p, i)), core = []; const see = visible(p, isles, isCard), list = [];
  isles.forEach((isle, id) => { if (isCard[id]) list.push(id); else if (see[id] > 0) for (const t of isle) core.push(p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]); });
  const corners = id => [...new Set(isles[id].flatMap(t => [p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]]))], of = list.map(corners), n = list.length;
  const mid = of.map(vs => [0, 1, 2].map(k => vs.reduce((s, v) => s + p.pos[v * 3 + k], 0) / vs.length)), paint = of.map(vs => [0, 1, 2].map(k => vs.reduce((s, v) => s + p.col[v * 4 + k], 0) / vs.length)), size = of.map((vs, i) => Math.max(...vs.map(v => Math.hypot(...[0, 1, 2].map(k => p.pos[v * 3 + k] - mid[i][k])))));
  // the card that shows least goes, and the nearest one like it takes over what it showed: its room and its colour. So every bough keeps its share
  const top = of.reduce((s, vs) => Math.max(s, ...vs.map(v => p.pos[v * 3 + 1])), -1e9), low = of.reduce((s, vs) => Math.min(s, ...vs.map(v => p.pos[v * 3 + 1])), 1e9), first = list.map(id => see[id] + 1), w = first.slice(), mix = paint.map((c, i) => c.map(v => v * w[i])), gone = new Uint8Array(n);
  const tip = of.map(vs => vs.some(v => p.pos[v * 3 + 1] > top - (top - low) * 0.03));
  for (let left = n, goal = Math.max(1, least, Math.ceil(n * cards)); left > goal; left--) {
    let i = -1; for (let q = 0; q < n; q++) if (!gone[q] && !tip[q] && (i < 0 || w[q] < w[i])) i = q; if (i < 0) break; gone[i] = 1;
    let j = -1, best = 1e9; const lum = 0.08 + paint[i][0] + paint[i][1] + paint[i][2]; for (let q = 0; q < n; q++) if (!gone[q]) { const d = Math.hypot(...mid[i].map((v, k) => v - mid[q][k])) / (size[i] + size[q]) + 2 * (Math.abs(paint[i][0] - paint[q][0]) + Math.abs(paint[i][1] - paint[q][1]) + Math.abs(paint[i][2] - paint[q][2])) / lum; if (d < best) { best = d; j = q; } }
    if (j < 0) break; w[j] += w[i]; for (let k = 0; k < 3; k++) mix[j][k] += mix[i][k];
  }
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) sum[k] += paint[i][k] * first[i]; sum[3] += first[i]; if (gone[i]) continue;
    const grow = Math.min(1.5, Math.max(1, Math.sqrt(w[i] / first[i]))), vs = of[i];
    for (const v of vs) for (let k = 0; k < 3; k++) { pos[v * 3 + k] = mid[i][k] + (p.pos[v * 3 + k] - mid[i][k]) * grow; col[v * 4 + k] = p.col[v * 4 + k] * (paint[i][k] > 1e-4 ? mix[i][k] / w[i] / paint[i][k] : 1); }
    const isle = isles[list[i]], quad = flat && isle.length > 2 && flatten(p, vs, size[i]); if (quad) idx.push(...quad); else if (flat && isle.length > 2) idx.push(...simplify(full({ ...p, idx: isle.flatMap(t => [p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]]) }), { error: size[i] * 0.16, ratio: 0.3, speck: 0, metres: false })); else for (const t of isle) idx.push(p.idx[t * 3], p.idx[t * 3 + 1], p.idx[t * 3 + 2]);
  }
  // the dark heart shows through more: it takes on some of the leaves' light
  if (core.length && sum[3] && heart) { const m = [0, 0, 0]; for (const v of core) for (let k = 0; k < 3; k++) m[k] += p.col[v * 4 + k] / core.length; for (const v of new Set(core)) for (let k = 0; k < 3; k++) col[v * 4 + k] *= 1 + heart * Math.max(0, sum[k] / sum[3] / Math.max(1e-4, m[k]) - 1); }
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
  const one = (p, o) => p.leaf ? crown(p, o) : { idx: simplify(full(p), { error: o.error * (o.loose ? 0.9 : 0.42), ratio: 0.04, speck: o.error * (o.loose ? 1.2 : 0.6), metres: true }), pos: p.pos };
  const made = levels.map(o => join(groups.map((p, mat) => { const r = one(p, o); return { p, tris: r.idx, at: r.pos, col: r.col, mat }; }), o.merge));
  // The shadow is one shape at every distance, so it never jumps. Of a crown it has what it always had: the cores, which
  // come first, and a third of the cards (js/scenery-scatter.js thin).
  const cast = shadow ? join(groups.map((p, mat) => ({ p, mat, at: p.pos, tris: p.leaf ? p.idx.slice(0, Math.floor(p.idx.length / 3 * shadow.cards) * 3) : simplify(full(p), { error: shadow.error, ratio: 0.04, speck: shadow.error, metres: true }) })), true) : null;
  return { levels: made, shadow: cast };
}
export const buffers = r => [...r.levels, ...(r.shadow ? [r.shadow] : [])].flatMap(m => [m.pos.buffer, m.nor.buffer, m.col.buffer, m.uv.buffer, m.idx.buffer, ...Object.values(m.more).map(v => v.a.buffer)]);
// the same corners with fewer triangles between them: [index], for a shape only its shadow is seen of
export const thin = ({ part, error }) => Uint32Array.from(simplify(full(part), { error, ratio: 0.05, speck: error, metres: true }));
