// The Endgame is 3D: which piece of a face wins where two meet: eyebrows > eyelids > eyes > the rest of the face.
// Nothing in the models says so (a brow is a bit of `hair`, a lid a bit of `skin` or `fur`), so each model's pieces
// are sorted once, when it loads, by what they are made of and where they sit round the eyes. A vertex then carries how
// far toward the camera its depth is nudged (`aFace`; assets3d.js faceDepth does the nudging): a fraction of the size
// of the eye, so a cheek or a fold of skin no longer bites into an eye, while a hand, a visor, a sword or the back of
// the head, further off than that, still hides it. No three.js in here: tools can run it on a GLB in node.

// what eyes are made of → its place within the eye, from the back to the front
const EYE = { sclera: 0, eye_white: 0, glow_socket: 0, eye: 1, glow_eye: 1, pupil: 2, eye_hi: 3, glint: 3 };
const HAIR = /^(hair|mane|fur_dark|beard|brow)/, FLESH = /^(skin|fur|hide|coat|feather|bone|lid)/;
// the face round them; whatever is none of these is worn or held
const FACE = /^(blush|mouth|lips?|nose|nostril|snout|muzzle|tooth|teeth|tongue|ear|beak|comb|whisker|stubble|sock|horn|paint)/;
// what the lenses and eye slits of a mask glow with
const LENS = /^(firetip|rune|plasma|lens|flare|glass|acid|toxic)/;
// of the eye's size. (The whole of an eye moves as one: iris, pupil and highlight already lie in order on the ball.)
const NUDGE = { eye: 0.2, lid: 0.26, brow: 0.32 };

// the separate pieces of a mesh: [{ verts, lo, hi, mid }]
function pieces({ pos, index }) {
  const n = pos.length / 3, at = new Map(), up = [], id = new Int32Array(n);
  const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const k = pos[i * 3].toFixed(3) + ',' + pos[i * 3 + 1].toFixed(3) + ',' + pos[i * 3 + 2].toFixed(3);
    let j = at.get(k);
    if (j === undefined) { at.set(k, j = up.length); up.push(j); }
    id[i] = j;
  }
  for (let t = 0; t + 2 < index.length; t += 3) { const a = top(id[index[t]]); up[top(id[index[t + 1]])] = a; up[top(id[index[t + 2]])] = a; }
  const out = new Map();
  for (let i = 0; i < n; i++) {
    const r = top(id[i]);
    let p = out.get(r);
    if (!p) out.set(r, p = { verts: [], lo: [9e9, 9e9, 9e9], hi: [-9e9, -9e9, -9e9] });
    p.verts.push(i);
    for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k]; if (v < p.lo[k]) p.lo[k] = v; if (v > p.hi[k]) p.hi[k] = v; }
  }
  for (const p of out.values()) p.mid = p.lo.map((v, k) => (v + p.hi[k]) / 2);
  return [...out.values()];
}
// the worn things round an eye, as triangles
function gearNear(parts, E) {
  const out = [], S = E.size;
  for (const { role, pos, index } of parts) {
    if (role in EYE || HAIR.test(role) || FLESH.test(role) || FACE.test(role)) continue;
    for (let t = 0; t + 2 < index.length; t += 3) {
      const v = [0, 1, 2].map(k => { const i = index[t + k] * 3; return [pos[i], pos[i + 1], pos[i + 2]]; });
      if ([0, 1, 2].every(k => Math.min(v[0][k], v[1][k], v[2][k]) < E.hi[k] + 1.2 * S && Math.max(v[0][k], v[1][k], v[2][k]) > E.lo[k] - 1.2 * S)) {
        v.lens = LENS.test(role); out.push(v);
        v.lo = [0, 1, 2].map(k => Math.min(v[0][k], v[1][k], v[2][k])); v.hi = [0, 1, 2].map(k => Math.max(v[0][k], v[1][k], v[2][k]));
      }
    }
  }
  return out;
}
// (the two checks below are made for thousands of pairs: a triangle's box rules most of them out first)
function farther(p, t, d) {
  let s = 0;
  for (let k = 0; k < 3; k++) { const g = Math.max(t.lo[k] - p[k], p[k] - t.hi[k], 0); s += g * g; }
  return s > d * d;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// the point of a triangle nearest to p
function nearest(p, [a, b, c]) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), on = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return on(a, ab, d1 / (d1 - d3 || 1));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return on(a, ac, d2 / (d2 - d6 || 1));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return on(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6 || 1));
  const k = 1 / (va + vb + vc || 1);
  return on(on(a, ab, vb * k), ac, vc * k);
}
// is p behind the triangle, seen from dead ahead?
function behind(p, t) {
  if (p[0] > t.hi[0] || p[1] < t.lo[1] - 1e-6 || p[1] > t.hi[1] + 1e-6 || p[2] < t.lo[2] - 1e-6 || p[2] > t.hi[2] + 1e-6) return false;
  const [a, b, c] = t;
  const w = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  if (Math.abs(w) < 1e-9) return false;
  const u = ((p[1] - a[1]) * (c[2] - a[2]) - (p[2] - a[2]) * (c[1] - a[1])) / w, v = ((b[1] - a[1]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[1] - a[1])) / w;
  return u >= 0 && v >= 0 && u + v <= 1 && a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v > p[0];
}
const overlap = (a, b, slack) => [0, 1, 2].every(k => a.lo[k] < b.hi[k] + slack && b.lo[k] < a.hi[k] + slack);

// parts: [{ role, pos: Float32Array, index }], all in one space (x ahead, y up, z to the side). Returns, per part, a
// Float32Array of nudges or null: above 0 for lids and brows, below 0 for eyes (the same nudge, told apart because an
// ink outline follows only the first two), HIDDEN for what a mask takes the place of. `found` gets one entry per eye, for the tests.
export const HIDDEN = -99;
// beast: the boss. Its horns and ears are separate models this never sees, so its nudges are halved to stay clear of
// them, and it wears no mask: what glows on its face is its eyes.
export function faceLayers(parts, { beast = false, found = null } = {}) {
  const out = parts.map(() => null), eyes = [], flesh = [];
  parts.forEach((part, i) => {
    const order = EYE[part.role];
    if (order === undefined && !HAIR.test(part.role) && !FLESH.test(part.role)) return;
    for (const p of pieces(part)) (order === undefined ? flesh : eyes).push({ ...p, part: i, role: part.role, order });
  });
  // one eye: everything of the eye's stuff that touches
  const balls = [];
  for (const p of eyes.sort((a, b) => a.order - b.order)) {
    const size = Math.max(p.hi[1] - p.lo[1], p.hi[2] - p.lo[2]);
    let E = balls.find(b => overlap(b, p, 0.02 * size) && Math.abs(b.mid[2] - p.mid[2]) < 0.7 * b.size);
    // (a glint with no eye under it is a shine on a nose)
    if (!E) { if (p.order === 3) continue; balls.push(E = { lo: [...p.lo], hi: [...p.hi], mid: [...p.mid], size, all: [], lids: [], brows: [] }); }
    E.all.push(p);
  }
  const at = (p, v) => { const q = parts[p.part].pos; return [q[v * 3], q[v * 3 + 1], q[v * 3 + 2]]; };
  // (never so far as to come out in front of something worn: a visor, a hat brim, a bridle)
  const mark = (p, d, gear) => {
    const a = out[p.part] ||= new Float32Array(parts[p.part].pos.length / 3), far = Math.abs(d) / 0.8;
    gear = gear.filter(t => [0, 1, 2].every(k => t.lo[k] < p.hi[k] + far && t.hi[k] > p.lo[k] - far));
    for (const v of p.verts) {
      if (d === HIDDEN) { a[v] = d; continue; }
      const q = at(p, v);
      let room = far;
      for (const t of gear) { if (farther(q, t, room)) continue; const n = sub(nearest(q, t), q); if (n[0] > -0.15 * Math.abs(d)) room = Math.min(room, Math.hypot(...n)); }
      a[v] = Math.sign(d) * room * 0.8;
    }
  };
  for (const E of balls) {
    const S = E.size, h = E.hi[1] - E.lo[1], w = E.hi[2] - E.lo[2];
    const near = flesh.filter(p => p.hi[1] - p.lo[1] < 1.3 * S && p.hi[2] - p.lo[2] < 4.2 * S            // a small piece
      && p.mid[1] > E.mid[1] + 0.05 * h && p.lo[1] < E.hi[1] + 0.45 * S                                  // over the eye, or on its upper half
      && Math.abs(p.mid[2] - E.mid[2]) < 0.9 * w + 0.1 * S && (Math.abs(E.mid[2]) < 0.3 * w || p.mid[2] * E.mid[2] > 0)   // on its side of the face
      && p.hi[0] > E.mid[0] - 0.2 * S && p.lo[0] < E.hi[0] + 0.6 * S);                                             // and at the front of it
    const hair = near.filter(p => HAIR.test(p.role)), soft = near.filter(p => !HAIR.test(p.role)).sort((a, b) => a.mid[1] - b.mid[1]);
    E.brows = hair;
    // all of fur: the upper of two is the brow
    if (!hair.length && soft.length > 1 && /^fur/.test(soft[0].role)) E.brows = [soft.pop()];
    E.lids = soft;
    // goggles and masks with eyes of their own: an eye they partly cover is not left peeping out round the edge
    const gear = E.gear = gearNear(parts, E), lens = gear.filter(t => t.lens);
    if (!found && (beast || !lens.length)) continue;   // (no mask to look for)
    const front = E.all.flatMap(p => p.verts.map(v => at(p, v))).filter(q => q[0] > E.mid[0]);
    const covered = E.covered = front.filter(q => gear.some(t => behind(q, t))).length / (front.length || 1);
    const over = t => [1, 2].every(k => Math.min(t[0][k], t[1][k], t[2][k]) < E.hi[k] + 0.3 * S && Math.max(t[0][k], t[1][k], t[2][k]) > E.lo[k] - 0.3 * S) && Math.max(t[0][0], t[1][0], t[2][0]) > E.mid[0];
    E.masked = lens.length > 0 && (covered > 0.2 || lens.some(over));
  }
  // (a mask takes the place of both eyes or neither)
  const masked = !beast && balls.length > 0 && balls.every(E => E.masked);
  for (const E of balls) {
    const { gear, covered } = E, S = E.size * (beast ? 0.5 : 1);
    for (const p of E.all) mark(p, masked ? HIDDEN : -S * NUDGE.eye, gear);
    for (const p of E.lids) mark(p, masked ? HIDDEN : S * NUDGE.lid, gear);
    for (const p of E.brows) mark(p, masked ? HIDDEN : S * NUDGE.brow, gear);
    found?.push({ covered, masked, at: E.mid, size: E.size, eye: E.all.length, lids: E.lids.length, brows: E.brows.length });
  }
  return out;
}
