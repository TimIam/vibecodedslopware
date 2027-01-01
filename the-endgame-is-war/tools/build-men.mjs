// The soldiers: bodies, horses and beasts from the realistic pack, re-armed and re-posed, with baked animation.
import { THREE, readGlb, soupOf, nodeNamed, Soup, MAT, box, rod, ball, torus, lathe, fromGeo, join } from './glb.mjs';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t), cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// ------------------------------------------------------------------ a rig that can be posed by hand
class Rig {
  constructor(file) {
    const g = this.g = readGlb(file), j = g.j, s = j.skins[0];
    this.names = s.joints.map(i => j.nodes[i].name); this.ix = Object.fromEntries(this.names.map((n, i) => [n, i]));
    const par = {}; j.nodes.forEach((q, i) => (q.children || []).forEach(c => par[c] = i));
    this.parent = s.joints.map(i => s.joints.indexOf(par[i]));
    this.rest = s.joints.map(i => { const q = j.nodes[i]; return { t: V(...(q.translation || [0, 0, 0])), r: new THREE.Quaternion(...(q.rotation || [0, 0, 0, 1])), s: V(...(q.scale || [1, 1, 1])) }; });
    const ib = g.acc(s.inverseBindMatrices); this.inv = s.joints.map((_, i) => new THREE.Matrix4().fromArray(ib, i * 16));
    this.clips = Object.fromEntries((j.animations || []).map(a => [a.name, { a, dur: Math.max(...a.samplers.map(q => j.accessors[q.input].max[0])) }]));
    this.joints = s.joints; this.order = []; const seen = new Set(); const go = i => { if (seen.has(i)) return; if (this.parent[i] >= 0) go(this.parent[i]); seen.add(i); this.order.push(i); }; this.names.forEach((_, i) => go(i));
    this.reset();
  }
  reset() { this.l = this.rest.map(r => ({ t: r.t.clone(), r: r.r.clone(), s: r.s.clone() })); return this; }
  sample(clip, t) {   // t in seconds
    this.reset(); const c = this.clips[clip], g = this.g; if (!c) throw new Error('no clip ' + clip);
    for (const ch of c.a.channels) {
      const k = this.joints.indexOf(ch.target.node); if (k < 0) continue;
      const sm = c.a.samplers[ch.sampler], I = sm.I || (sm.I = g.acc(sm.input)), O = sm.O || (sm.O = g.acc(sm.output));
      let e = 0; while (e < I.length - 2 && I[e + 1] <= t) e++;
      const e2 = Math.min(e + 1, I.length - 1), f = I[e2] > I[e] ? cl((t - I[e]) / (I[e2] - I[e])) : 0, L = this.l[k];
      if (ch.target.path === 'rotation') L.r.fromArray(O, e * 4).slerp(Q().fromArray(O, e2 * 4), f);
      else { const v = V().fromArray(O, e * 3).lerp(V().fromArray(O, e2 * 3), f); (ch.target.path === 'translation' ? L.t : L.s).copy(v); }
    }
    return this;
  }
  solve() { const W = this.w = []; for (const i of this.order) { const L = this.l[i], m = new THREE.Matrix4().compose(L.t, L.r, L.s); W[i] = this.parent[i] >= 0 ? W[this.parent[i]].clone().multiply(m) : m; } return this; }
  pos(n, off = null) { const m = this.w[this.ix[n]]; return off ? off.clone().applyMatrix4(m) : V().setFromMatrixPosition(m); }
  rotW(n) { const m = new THREE.Matrix4().extractRotation(this.w[this.ix[n]]); return Q().setFromRotationMatrix(m); }
  setRotW(n, q) { const i = this.ix[n], p = this.parent[i]; const pq = p >= 0 ? Q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.w[p])) : Q(); this.l[i].r.copy(pq.invert().multiply(q)); this.solve(); }
  turn(n, axis, a) { this.setRotW(n, Q().setFromAxisAngle(axis, a).multiply(this.rotW(n))); }
  aim(n, from, to) { const a = from.clone().normalize(), b = to.clone().normalize(); this.setRotW(n, Q().setFromUnitVectors(a, b).multiply(this.rotW(n))); }
}
const HAND = rig => rig.names.includes('forearm_L') ? 'forearm_' : 'hand_';
const legDown = rig => rig.rest[rig.ix[HAND(rig) + 'R']].t.y > 0 ? 1 : -1;
const foreLen = rig => rig.rest[rig.ix[HAND(rig) + 'R']].t.length();
export const fistOff = rig => V(0, legDown(rig) * foreLen(rig) * 0.98, 0);
function reach(rig, side, target, pole) {   // two-bone reach: shoulder, elbow, fist
  const up = 'arm_' + side, lo = HAND(rig) + side, S = rig.pos(up), a = foreLen(rig), b = a * 0.98;
  const d = target.clone().sub(S); let L = cl(d.length(), Math.abs(a - b) + 0.05, (a + b) * 0.995); d.normalize();
  const c = cl((a * a + L * L - b * b) / (2 * a * L), -1, 1), h = a * Math.sqrt(1 - c * c);
  const pv = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, a * c).addScaledVector(pv, h);
  rig.aim(up, rig.pos(lo).sub(S), E.clone().sub(S));
  const e = rig.pos(lo); rig.aim(lo, rig.pos(lo, fistOff(rig)).sub(e), S.clone().addScaledVector(d, L).sub(e));
}

// ------------------------------------------------------------------ gear, built along +Y with the grip at the origin
const blade = (len, w = 0.17) => { const s = new THREE.Shape([[-w, 0], [w, 0], [w * 0.8, len * 0.85], [0, len], [-w * 0.8, len * 0.85]].map(p => new THREE.Vector2(...p))); return fromGeo(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035), 'steel'); };
const shift = (s, y) => s.map(q => ({ p: [q.p[0], q.p[1] + y, q.p[2]] }));
const lance = (back, front, head = 0.9, r = 0.075) => join(rod('wood_pale', r, r * 0.8, -back, front, 6), shift(blade(head, 0.14), front), torus('iron', r * 1.3, 0.04, [0, front, 0], [Math.PI / 2, 0, 0], 4, 6));
const flagOn = (y, w = 2.2, h = 1.2) => join(box('cloth1', [-w / 2, y, 0], [w, h, 0.06]), box('cloth2', [-w * 0.5, y, 0], [w * 0.99, h * 0.25, 0.08]));
const GEAR = {
  pike: () => lance(3.2, 13.2, 0.9), spear: () => lance(2.4, 5.6, 1.0, 0.085), lance: () => join(lance(2.2, 8.4, 0.9, 0.1), flagOn(7.4, 1.6, 0.9)),
  sword: () => join(shift(blade(3.0, 0.16), 0.35), box('dark', [0, 0.3, 0], [0.9, 0.14, 0.16]), rod('leather', 0.09, 0.09, -0.35, 0.3, 6), ball('iron', 0.14, [0, -0.42, 0], 6, 4)),
  halberd: () => join(lance(2.6, 5.4, 1.2, 0.1), fromGeo(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.5, -0.1], [1.15, -0.55], [1.25, 0.2], [1.1, 0.95], [0.45, 0.75], [0, 0.8]].map(p => new THREE.Vector2(...p))), { depth: 0.1, bevelEnabled: false }).translate(0.05, 4.3, -0.05), 'steel'), box('steel', [-0.5, 4.7, 0], [0.9, 0.16, 0.1])),
  axe: () => join(rod('wood', 0.1, 0.1, -1.4, 3.2, 6), fromGeo(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.9, -0.5], [1.15, 0.35], [0.9, 1.2], [0, 0.75]].map(p => new THREE.Vector2(...p))), { depth: 0.14, bevelEnabled: false }).translate(0.05, 2.3, -0.07), 'steel')),
  bow: () => { const c = new THREE.CatmullRomCurve3([[-0.55, 2.3], [0.05, 1.7], [0.25, 0.8], [0.12, 0], [0.25, -0.8], [0.05, -1.7], [-0.55, -2.3]].map(p => V(p[0], p[1], 0))); return join(fromGeo(new THREE.TubeGeometry(c, 16, 0.085, 5), 'wood'), rod('rope', 0.02, 0.02, -2.3, 2.3, 3, [-0.55, 0, 0]), box('leather', [0.12, 0, 0], [0.24, 0.6, 0.24])); },
  // (crossbow and gun: built pointing along +Y as well, "up" of the stock is -X)
  crossbow: () => join(box('wood', [0, 0.5, 0], [0.26, 3.2, 0.24]), fromGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.05, 1.2, -1.5], [-0.05, 1.75, -0.8], [-0.05, 1.95, 0], [-0.05, 1.75, 0.8], [-0.05, 1.2, 1.5]].map(p => V(...p))), 12, 0.1, 5), 'iron'), fromGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.16, 1.2, -1.5), V(-0.16, 0.6, 0), V(-0.16, 1.2, 1.5)]), 4, 0.025, 3), 'rope'), box('iron', [0.25, -0.1, 0], [0.3, 0.6, 0.06]), rod('wood_pale', 0.04, 0.04, 0.6, 2.4, 4, [-0.18, 0, 0])),
  gun: () => join(rod('dark', 0.14, 0.11, 0.2, 4.2, 8, [-0.12, 0, 0]), box('wood', [0.05, 0.9, 0], [0.22, 3.4, 0.24]), box('wood', [0.22, -1.1, 0], [0.5, 1.5, 0.22], [0, 0, 0.18]), box('bronze', [-0.14, 0.15, 0.14], [0.2, 0.5, 0.12]), torus('bronze', 0.15, 0.03, [-0.12, 3.9, 0], [Math.PI / 2, 0, 0], 4, 8)),
  drum: () => new Soup(),
};
const morion = (scale = 1) => { const s = join(lathe('steel', [[0, 0.82], [0.2, 0.78], [0.45, 0.55], [0.56, 0.2], [0.58, 0], [0.86, -0.1], [0.84, -0.16], [0.56, -0.06]].map(p => [p[0] * scale, p[1] * scale]), 14), box('steel', [0, 0.72 * scale, 0], [1.05 * scale, 0.24 * scale, 0.07])); return s; };
const kettle = () => lathe('iron', [[0, 0.62], [0.3, 0.56], [0.52, 0.3], [0.56, 0.02], [0.95, -0.14], [0.94, -0.2], [0.55, -0.06]], 14);
const roundShield = () => join(lathe('cloth1', [[0, 0.24], [0.5, 0.2], [1.05, 0.06], [1.05, 0], [0, 0.1]], 16), torus('iron', 1.06, 0.07, [0, 0.04, 0], [Math.PI / 2, 0, 0], 5, 16), ball('iron', 0.24, [0, 0.2, 0], 8, 5));
const kite = () => { const sh = new THREE.Shape([[-0.85, 1.1], [0, 1.25], [0.85, 1.1], [0.9, 0.2], [0.55, -0.9], [0, -1.7], [-0.55, -0.9], [-0.9, 0.2]].map(p => new THREE.Vector2(...p))); return join(fromGeo(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), 'cloth1'), box('cloth2', [0, -0.1, 0.13], [0.34, 2.3, 0.05]), box('cloth2', [0, 0.35, 0.13], [1.6, 0.34, 0.05])); };

// ------------------------------------------------------------------ bodies
const WEAPON_ROLES = /^(blade|wood|wood_shield|paint_shield|painted_|leather_grip|tool|basket|staff|glow_holy|rope_bow)/;
const PRIMARY = /^(cloth_main|cloth$|cloth_rag|cloth_patch|cape$|painted_shield|robe)/, SECOND = /^(cloth_trim|hair_crest|cloth_hood|cloth_dark|feather$|painted_trim|cloth_scarf|cloth_roll|cloth_under|cloth_red)/;
const tintOf = r => PRIMARY.test(r) ? 1 : SECOND.test(r) ? 2 : 0;
function body(rig, { disarm = 'LR', drop = null, dye = null } = {}) {
  const g = rig.g, tn = r => dye && dye.test(r) ? 1 : tintOf(r), node = g.j.nodes.findIndex(n => n.mesh != null), s = soupOf(g, node, { tint: tn, drop: r => /^(glow_holy)$/.test(r) || (drop && drop.test(r)) });
  if (!disarm) return s;
  const lo = HAND(rig), hands = [...disarm].map(c => rig.ix[lo + c]); rig.reset().solve();
  const ends = Object.fromEntries([...disarm].map(c => [rig.ix[lo + c], [rig.pos(lo + c), rig.pos(lo + c, fistOff(rig))]]));
  // connected pieces that ride rigidly on a hand and stick out of it, or are made of weapon stuff, are weapons
  const key = q => q.p.map(x => Math.round(x * 500)).join(), up = []; const find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const id = new Map(), T = s.v.length / 3, tk = [];
  for (let t = 0; t < T; t++) { const q = s.v.slice(t * 3, t * 3 + 3); const rigid = hands.find(h => q.every(v => v.j.some((jj, k) => jj === h && v.w[k] > 0.97))); if (rigid == null) { tk.push(null); continue; }
    const ids = q.map(v => { const k = key(v) + v.role; if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } return id.get(k); }); up[find(ids[1])] = find(ids[0]); up[find(ids[2])] = find(ids[0]); tk.push({ a: ids[0], h: rigid }); }
  const far = {};
  tk.forEach((k, t) => { if (!k) return; const r = find(k.a), [A, B] = ends[k.h]; for (let e = 0; e < 3; e++) { const v = s.v[t * 3 + e], p = V(...v.p), d = new THREE.Line3(A, B).closestPointToPoint(p, true, V()).distanceTo(p); far[r] = Math.max(far[r] || 0, d, WEAPON_ROLES.test(v.role) && !/^wood$/.test(v.role) ? 9 : 0); } });
  const o = new Soup(); for (let t = 0; t < T; t++) if (!tk[t] || far[find(tk[t].a)] < 0.95) o.v.push(s.v[t * 3], s.v[t * 3 + 1], s.v[t * 3 + 2]);
  return o;
}
const onBone = (soup, rig, bone, m) => { rig.reset().solve(); const i = rig.ix[bone]; const M = rig.w[i].clone().multiply(m); return soup.xf(M).map(() => ({ j: [i, 0, 0, 0], w: [1, 0, 0, 0] })); };
const place = (pos, rot = [0, 0, 0], k = 1) => new THREE.Matrix4().compose(V(...pos), Q().setFromEuler(new THREE.Euler(...rot)), V(k, k, k));

// ------------------------------------------------------------------ how each weapon is carried: the weapon's own track
// pose(clip, u, ctx) -> { at, dir, [roll], R, L } where R and L are the grips (distance along the weapon, or null)
const arr = (x, y, z) => V(x, y, z);
const HOLD = {
  pike: (c, u) => {
    if (c === 'ready') return { at: arr(-0.2, 3.9, 0.75), dir: arr(1, 0.05, -0.05), R: -0.9, L: 1.1 };
    if (c === 'attack') { const k = Math.sin(cl(u * 1.6) * Math.PI) ** 2; return { at: arr(-0.3 + 1.5 * k, 4.0, 0.7), dir: arr(1, 0.03, -0.05), R: -0.9, L: 1.1 }; }
    if (c === 'run') return { at: arr(0.55, 4.1, 0.85), dir: arr(0.55, 1, 0), R: -0.9, L: 0.7 };
    return { at: arr(0.6, 3.9, 0.8), dir: arr(c === 'walk' ? 0.1 : 0.0, 1, 0.02), R: 0.1, L: c === 'walk' ? 1.0 : null };
  },
  spear: (c, u) => {
    if (c === 'ready') return { at: arr(0.2, 4.1, 1.15), dir: arr(1, 0.12, -0.1), R: 0, L: null };
    if (c === 'attack') { const k = Math.sin(cl(u * 1.7) * Math.PI) ** 2; return { at: arr(-0.1 + 1.5 * k, 4.6, 1.1), dir: arr(1, -0.08, -0.12), R: 0, L: null }; }
    if (c === 'run') return { at: arr(0.4, 3.6, 1.25), dir: arr(1, 0.35, 0), R: 0, L: null };
    return { at: arr(0.55, 3.5, 1.25), dir: arr(0.05, 1, 0.03), R: 0, L: null };
  },
  halberd: (c, u) => {
    if (c === 'ready') return { at: arr(0.3, 3.7, 0.6), dir: arr(0.85, 0.75, -0.25), R: -1.0, L: 1.0 };
    if (c === 'attack') { const k = u < 0.4 ? smooth(u / 0.4) : 1 - smooth(cl((u - 0.4) / 0.18)), back = u > 0.62 ? smooth((u - 0.62) / 0.38) : 0, a = lerp(lerp(0.9, 2.1, k), 0.9, back) - (u > 0.4 ? (1 - back) * smooth(cl((u - 0.4) / 0.18)) * 1.0 : 0); return { at: arr(0.5, 4.0 + 0.6 * k, 0.5), dir: arr(Math.cos(a), Math.sin(a), -0.15), R: -0.9, L: 0.9 }; }
    return { at: arr(0.6, 3.7, 0.85), dir: arr(c === 'run' ? 0.5 : 0.1, 1, 0), R: -0.3, L: c === 'idle' ? null : 0.9 };
  },
  axe: (c, u) => { const r = HOLD.halberd(c, u); r.at.y -= 0.2; if (r.L != null) r.L = 0.6; r.R = -0.8; return r; },
  bow: (c, u) => {
    if (c === 'shoot') { const k = u < 0.5 ? smooth(u / 0.5) : 1; return { at: arr(lerp(0.9, 1.75, k), lerp(3.6, 5.2, k), lerp(-1.1, -0.55, k)), dir: arr(-0.3, 1, 0), L: 0, R: null, Rat: u < 0.55 ? arr(lerp(1.4, -0.1, k), lerp(3.8, 5.3, k), lerp(-0.4, 0.45, k)) : arr(-0.3, 4.9, 0.9) }; }
    return { at: arr(0.45, 3.0, -1.3), dir: arr(0.55, 1, 0), L: 0, R: null };
  },
  crossbow: (c, u) => {
    if (c === 'shoot') { const kick = u > 0.45 && u < 0.7 ? Math.sin((u - 0.45) / 0.25 * Math.PI) * 0.25 : 0; return { at: arr(0.75 - kick, 5.0 + kick * 0.3, 0.35), dir: arr(1, 0.1 + kick * 0.3, 0), R: -0.3, L: 1.0 }; }
    return { at: arr(0.75, 3.7, 0.35), dir: arr(0.7, c === 'run' ? 0.7 : 0.55, -0.6), R: -0.3, L: 1.0 };
  },
  gun: (c, u) => {
    if (c === 'shoot') { const kick = u > 0.45 && u < 0.75 ? Math.sin((u - 0.45) / 0.3 * Math.PI) * 0.35 : 0; return { at: arr(0.8 - kick, 5.05 + kick * 0.5, 0.35), dir: arr(1, 0.06 + kick * 0.5, 0), R: -0.3, L: 1.2 }; }
    if (c === 'attack') { const k = Math.sin(cl(u * 1.6) * Math.PI) ** 2; return { at: arr(0.5 + k, 4.2, 0.4), dir: arr(0.6, 0.8 - k, -0.3), R: -0.3, L: 1.2 }; }
    return { at: arr(0.35, 3.8, 0.9), dir: arr(-0.35, 1, 0.1), R: -0.3, L: null };
  },
  sword: (c, u) => {
    if (c === 'attack') { const a = u < 0.35 ? lerp(1.2, 2.3, smooth(u / 0.35)) : u < 0.6 ? lerp(2.3, -0.5, smooth((u - 0.35) / 0.25)) : lerp(-0.5, 1.2, smooth((u - 0.6) / 0.4)); const k = u > 0.35 && u < 0.75 ? 1 : 0.4; return { at: arr(0.7 + 0.7 * k, 4.1 + 0.9 * Math.sin(a) * 0.8, 1.0), dir: arr(Math.cos(a), Math.sin(a), -0.2), R: 0, L: null }; }
    if (c === 'ready') return { at: arr(1.0, 3.9, 1.0), dir: arr(0.7, 0.9, -0.2), R: 0, L: null };
    return { at: arr(0.35, 3.0, 1.25), dir: arr(0.8, c === 'run' ? 0.7 : 0.1, 0.1), R: 0, L: null };
  },
  // from the saddle
  lance: (c, u) => {
    if (c === 'attack' || c === 'ready' || c === 'run') { const k = c === 'attack' ? Math.sin(cl(u * 1.5) * Math.PI) ** 2 : 0; return { at: arr(0.2 + k, c === 'run' ? 4.1 : 4.0, 1.2), dir: arr(1, c === 'run' ? 0.1 : 0.0, -0.12), R: 0, L: null }; }
    return { at: arr(0.75, 3.7, 1.25), dir: arr(0.08, 1, 0.04), R: 0, L: null };
  },
};

// ------------------------------------------------------------------ the roster of bodies
// clips every soldier has; a model without one of its own borrows from the hero rig's idea of it
export const CLIPS = ['idle', 'walk', 'run', 'ready', 'attack', 'shoot', 'death'];
const DUR = { idle: 2, walk: 1, run: 0.6, ready: 2, attack: 0.9, shoot: 1.2, death: 1 };
const LOOP = { idle: 1, walk: 1, run: 1, ready: 1 };
const FPS = 12;

const HORSE = { file: 'horse', seat: [0, 4.81 + 0.0, 0], gait: { idle: 'idle', ready: 'idle', walk: '@cart', run: 'gallop', attack: 'idle', shoot: 'idle', death: 'death' } };
const STEER = { file: 'critter_fen_steer', seat: [-0.2, 5.75, 0], drop: /^(wood_keg|bomb|fuse|spark|paint_red)/, gait: { idle: 'idle', ready: 'idle', walk: 'walk', run: 'run', attack: 'idle', shoot: 'idle', death: '@topple' } };
const BONECOW = { file: 'add_skel_cow', seat: [-0.3, 5.1, 0], gait: { idle: 'idle', ready: 'idle', walk: 'walk', run: 'walk', attack: 'attack', shoot: 'idle', death: 'death' } };

const CAP = { at: [0, 0.78, 0], k: 1 };
export const MEN = {
  // people of every banner
  levy: { file: 'critter_villager', disarm: 'R', drop: /^(basket|tool)$/, gear: 'spear', hold: 'spear', shield: null },
  spear: { file: 'rider', dye: /^leather$/, drop: /^(cloth_main)$/, gear: 'spear', hold: 'spear', helm: kettle, shield: roundShield },
  pike: { file: 'rider', dye: /^leather$/, gear: 'pike', hold: 'pike', helm: morion },
  sword: { file: 'hero_warrior', own: { attack: 'attack_melee' }, disarm: '' },
  halberd: { file: 'hero_paladin', gear: 'halberd', hold: 'halberd', helm: kettle, drop: /^(hair)$/ },
  archer: { file: 'hero_hunter', own: { shoot: 'attack_ranged', attack: 'attack_melee' }, disarm: '' },
  crossbow: { file: 'critter_city_folk', gear: 'crossbow', hold: 'crossbow', helm: kettle, drop: /^(feather)$/, scale: 1.16 },
  gunner: { file: 'critter_city_folk', gear: 'gun', hold: 'gun', helm: morion, drop: /^(feather)$/, scale: 1.16 },
  crew: { file: 'critter_villager', disarm: 'R', drop: /^(basket|tool|hat)$/, helm: kettle },
  lightcav: { file: 'rider', dye: /^leather$/, mount: HORSE, gear: 'sword', hold: 'sword', helm: kettle },
  knight: { file: 'hero_warrior', mount: HORSE, gear: 'lance', hold: 'lance', barding: true },
  horsearcher: { file: 'hero_hunter', mount: HORSE, gear: 'bow', hold: 'bow' },
  general: { file: 'hero_king', mount: HORSE, gear: 'sword', hold: 'sword', drop: /^(blade)$/, barding: true },
  captain: { file: 'hero_paladin', mount: HORSE, gear: 'sword', hold: 'sword', barding: true },
  // the Crown, the Greenwood, the Long Riders, the Guilds
  guard: { file: 'hero_paladin', own: { attack: 'attack_melee' }, disarm: '' },
  longbow: { file: 'hero_druid', gear: 'bow', hold: 'bow', drop: /^(glow_nature|horn)$/ },
  wild: { file: 'hero_berserker', own: { attack: 'attack_melee' }, disarm: '' },
  houndman: { file: 'pet', beast: true, gait: { idle: 'idle', ready: 'idle', walk: 'walk', run: 'walk', attack: 'attack', shoot: 'idle', death: 'death' }, scale: 1.15 },
  // the Barrow Court
  b_levy: { file: 'add_skeleton', gear: 'spear', hold: 'spear' },
  b_spear: { file: 'add_skel_melee', gear: 'spear', hold: 'spear', shield: roundShield },
  b_pike: { file: 'add_skel_melee', gear: 'pike', hold: 'pike', helm: morion },
  b_sword: { file: 'add_skel_melee', own: { attack: 'attack' }, disarm: '', shield: roundShield },
  b_guard: { file: 'add_skel_tank', dye: /^metal_mail$/, gear: 'halberd', hold: 'halberd', disarm: 'LR' },
  b_archer: { file: 'add_skeleton', gear: 'bow', hold: 'bow' },
  b_gunner: { file: 'add_skel_rider', dye: /^(hat|leather)$/, gear: 'gun', hold: 'gun' },
  b_crossbow: { file: 'add_skel_rider', dye: /^(hat|leather)$/, gear: 'crossbow', hold: 'crossbow' },
  b_lightcav: { file: 'add_skel_rider', dye: /^(hat|leather)$/, mount: BONECOW, gear: 'sword', hold: 'sword' },
  b_knight: { file: 'add_skel_tank', dye: /^metal_mail$/, mount: BONECOW, gear: 'lance', hold: 'lance' },
  b_horsearcher: { file: 'add_skeleton', mount: BONECOW, gear: 'bow', hold: 'bow' },
  b_general: { file: 'add_skel_king', mount: BONECOW, gear: 'sword', hold: 'sword' },
  // the Fen Herd
  f_lightcav: { file: 'critter_villager', mount: STEER, disarm: 'R', drop: /^(basket|tool)$/, gear: 'sword', hold: 'sword' },
  f_knight: { file: 'hero_paladin', mount: STEER, gear: 'lance', hold: 'lance', helm: kettle, drop: /^hair$/ },
  f_horsearcher: { file: 'hero_hunter', mount: STEER, gear: 'bow', hold: 'bow' },
  f_mino: { file: 'critter_fen_mino', beast: true, gait: { idle: 'idle', ready: 'idle', walk: 'walk', run: 'run', attack: 'swing', shoot: 'roar', death: 'death' }, scale: 0.5 },
  f_bomb: { file: 'critter_fen_steer', beast: true, gait: { idle: 'idle', ready: 'idle', walk: 'walk', run: 'run', attack: 'idle', shoot: 'idle', death: '@topple' } },
  f_cow: { file: 'critter_cow', beast: true, gait: { idle: 'graze', ready: 'idle', walk: 'walk', run: 'run', attack: 'run', shoot: 'idle', death: 'death' } },
};

// -- the horse has no walk of its own: the cart horse's stride, joint by joint
function cartWalk(rig, t) {
  const c = cartWalk.rig ||= new Rig('critter_cart'); c.sample('walk', t * c.clips.walk.dur); rig.reset();
  for (const n of ['neck', 'head', 'tail', 'leg_FL', 'shin_FL', 'leg_FR', 'shin_FR', 'leg_HL', 'shin_HL', 'leg_HR', 'shin_HR']) { if (!(n in c.ix) || !(n in rig.ix)) continue; const k = c.ix[n], d = c.rest[k].r.clone().invert().multiply(c.l[k].r); rig.l[rig.ix[n]].r.copy(rig.rest[rig.ix[n]].r).multiply(d); }
  rig.l[rig.ix.body].t.y += Math.sin(t * TAU * 2) * 0.06;
}
const gaitAt = (rig, clip, u) => { if (clip === '@cart') cartWalk(rig, u); else if (clip === '@topple') { rig.sample('idle', 0); const k = smooth(cl(u * 1.7)), r = rig.ix.root; rig.l[r].r.setFromAxisAngle(V(1, 0, 0), k * 1.42); rig.l[r].t.set(0, k * 1.5 + Math.sin(k * Math.PI) * 0.4, -k * 2.4); } else rig.sample(clip, u * rig.clips[clip].dur); return rig.solve(); };

export function buildMan(id) {
  const D = MEN[id], rig = new Rig(D.file), K = D.scale || 1, mr = D.mount ? new Rig(D.mount.file) : null, bodyBone = rig.names.includes('body') ? 'body' : 'hips';
  let soup = body(rig, { disarm: D.beast ? '' : D.disarm ?? 'LR', drop: D.drop, dye: D.dye });
  const H = 'head' in rig.ix && !D.beast;
  if (D.helm) { rig.reset().solve(); const hy = rig.pos('head').y + 0.5 * foreLen(rig); soup = soup.filter((a, b, c) => a.role !== 'hair' || Math.max(a.p[1], b.p[1], c.p[1]) < hy); const big = foreLen(rig) / 1.0, sk = D.file.startsWith('add_'); soup.add(onBone(D.helm(), rig, 'head', place([sk ? 0.12 : 0.02, (sk ? 0.98 : 0.84) * big, 0], [0, 0, -0.06], big * (sk ? 1.06 : 1.02)))); }
  if (D.shield) { const sgn = legDown(rig); soup.add(onBone(D.shield(), rig, HAND(rig) + 'L', new THREE.Matrix4().compose(V(0, sgn * 0.55, 0), rig.reset().solve().rotW(HAND(rig) + 'L').invert().multiply(Q().setFromEuler(new THREE.Euler(0, Math.PI * 0.16, 0)).multiply(Q().setFromUnitVectors(UP, V(0.35, 0, -1).normalize()))), V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 0.28, 0)))); }
  // one skeleton for everything: [mount bones][man's bones][weapon]
  const nb = mr ? mr.names.length : 0, wi = nb + rig.names.length, out = new Soup();
  if (mr) { const ms = body(mr, { disarm: '', drop: D.mount.drop }); out.add(ms.map(q => ({ tint: D.mount === HORSE && /^(cloth_trim|cloth_roll)/.test(q.role) ? 1 : q.tint }))); }
  if (D.barding && mr) {   // a caparison: two cloth sides, a chest piece and a steel shaffron
    const i = mr.ix.body, j4 = { j: [i, 0, 0, 0], w: [1, 0, 0, 0] }, side = z => { const s = new Soup(), pts = []; for (let a = 0; a <= 8; a++) for (let b = 0; b <= 3; b++) { const x = lerp(-3.1, 2.1, a / 8), y = lerp(4.7, 2.0 + 0.25 * Math.sin(a * 2.4), b / 3), bulge = 1.3 + 0.24 * Math.sin(b / 3 * 2.2) + 0.1 * Math.cos(a / 8 * 5); pts.push([x, y, z * bulge]); } const at = (a, b) => pts[a * 4 + b]; const vx = (p, t) => ({ ...MATV(t), p, n: [0, 0.15, z] }); for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) { const t = b === 2 ? 'cloth2' : 'cloth1', A = vx(at(a, b), t), B = vx(at(a + 1, b), t), C = vx(at(a + 1, b + 1), t), E = vx(at(a, b + 1), t); if (z > 0) { s.tri(A, E, C); s.tri(A, C, B); } else { s.tri(A, C, E); s.tri(A, B, C); } } return s; };
    out.add(side(1).add(side(-1)).map(() => j4));
  }
  out.add(soup.map(q => ({ p: q.p, j: q.j.map(x => x + nb) })));
  if (D.gear) out.add(GEAR[D.gear]().map(() => ({ j: [wi, 0, 0, 0], w: [1, 0, 0, 0] })));
  const inv = [...(mr ? mr.inv : []), ...rig.inv, new THREE.Matrix4()], clips = {}, frames = [];
  const skel = D.file.startsWith('add_'), has = c => rig.clips[c];
  const KM = new THREE.Matrix4().makeScale(K, K, K), seatRig = mr && [mr.names.includes('saddle') ? 'saddle' : 'body'];
  for (const clip of CLIPS) {
    const loop = LOOP[clip], own = D.own?.[clip], base = D.beast ? D.gait[clip] : own || (clip === 'death' ? 'death' : clip === 'walk' || clip === 'run' ? (has(clip) ? clip : 'walk') : 'idle');
    const dur = D.beast && base !== '@cart' ? (base === '@topple' ? 0.9 : Math.min(2, rig.clips[base].dur)) : mr && clip === 'run' ? (D.mount === BONECOW ? 0.6 : 0.42) : own ? rig.clips[own].dur : skel && clip === 'run' ? 0.55 : DUR[clip];
    const n = Math.max(2, Math.round(dur * FPS)), f0 = frames.length;
    for (let f = 0; f < n; f++) {
      const u = loop ? f / n : f / (n - 1), M = [];
      if (D.beast) { gaitAt(rig, base, u); rig.w.forEach((w, i) => M[i] = KM.clone().multiply(w).multiply(rig.inv[i])); M[wi] = new THREE.Matrix4(); frames.push(M); continue; }
      let seatM = null;
      if (mr) {
        const gc = D.mount.gait[clip]; gaitAt(mr, gc, u);
        const sb = mr.ix[seatRig[0]], delta = mr.w[sb].clone().multiply(mr.inv[sb]);   // how the back has moved since rest
        seatM = delta.multiply(new THREE.Matrix4().makeTranslation(...D.mount.seat));
        mr.w.forEach((w, i) => M[i] = w.clone().multiply(mr.inv[i]));
      }
      if (mr) rig.sample('idle', (u % 1) * 2);
      else if (clip === 'run' && !skel && has('run')) { rig.sample('run', u * rig.clips.run.dur); const arms = rig.clips.walk, keep = rig.l.map(l => l.r.clone()); rig.sample('walk', u * arms.dur); for (const k of ['chest', 'head', 'arm_L', 'arm_R', HAND(rig) + 'L', HAND(rig) + 'R']) keep[rig.ix[k]].copy(rig.l[rig.ix[k]].r); rig.sample('run', u * rig.clips.run.dur); keep.forEach((r, i) => rig.l[i].r.copy(r)); }   // (their own run is a panic run: the legs from it, the arms from the walk)
      else rig.sample(base, u * rig.clips[base].dur * (loop || own || clip === 'death' ? 1 : 0.4));
      rig.solve();
      if (mr) {   // in the saddle: hips down on it, thighs out and forward, shins back
        const hb = rig.ix[bodyBone]; rig.l[rig.ix.root].t.set(0, 0, 0); rig.l[hb].t.set(0, 0.55, 0); rig.solve();
        for (const s of ['L', 'R']) { const z = s === 'L' ? -1 : 1, has2 = ('shin_' + s) in rig.ix, a = rig.pos('leg_' + s); const kn = has2 ? rig.pos('shin_' + s) : rig.pos('leg_' + s, V(0, -3, 0)); rig.aim('leg_' + s, kn.sub(a), V(has2 ? 0.72 : 0.3, -0.62, z * (D.mount === HORSE ? 0.66 : 0.8))); if (has2) { const k = rig.pos('shin_' + s); rig.aim('shin_' + s, rig.pos('shin_' + s, V(0, 1.5, 0)).sub(k), V(-0.28, -1, z * 0.06)); } }
        const lean = clip === 'run' ? -0.22 : clip === 'attack' ? -0.25 * Math.sin(u * Math.PI) : -0.04; rig.turn('chest', V(0, 0, 1), lean);
      } else if (!own && (clip === 'ready' || clip === 'attack')) {   // braced: one foot forward, weight down
        rig.l[rig.ix[bodyBone]].t.y -= 0.18; rig.solve();
        const step = clip === 'attack' ? 0.12 * Math.sin(cl(u * 1.5) * Math.PI) : 0;
        if ('shin_L' in rig.ix) for (const [s, x] of [['L', 0.42 + step], ['R', -0.38 - step]]) { const a = rig.pos('leg_' + s), k = rig.pos('shin_' + s); rig.aim('leg_' + s, k.sub(a), V(x + (s === 'L' ? 0.25 : 0.05), -1, s === 'L' ? -0.12 : 0.12)); const k2 = rig.pos('shin_' + s); rig.aim('shin_' + s, rig.pos('shin_' + s, V(0, 1.5, 0)).sub(k2), V(s === 'L' ? -0.05 : -0.45, -1, 0)); }
        rig.turn('chest', V(0, 0, 1), -0.12 - step * 0.8);
      } else if (!own && clip === 'run' && skel) rig.turn('chest', V(0, 0, 1), -0.18);
      // the weapon goes where the drill says, and the arms follow it
      let W = new THREE.Matrix4();
      if (D.hold) {
        const k = foreLen(rig) / 1.0, hipY = rig.pos(bodyBone).y, off = V(0, mr ? rig.pos('chest').y - 3.99 * k : hipY - 3.29 * k, 0);
        const scaleY = v => v.clone().multiplyScalar(k).add(off);
        if (clip === 'death') {
          const s = cl(u * 1.6), hp = HOLD[D.hold]('idle', 0), a = scaleY(hp.at), g = V(-0.5, (mr ? -3.6 : 0.15), 1.6); const d = hp.dir.clone().normalize().lerp(V(0.9, 0.0, 0.45), smooth(s)).normalize(); a.lerp(g, smooth(s)); W = new THREE.Matrix4().compose(a, Q().setFromUnitVectors(UP, d), V(k, k, k));
        } else {
          const h = HOLD[D.hold](clip, u), dir = h.dir.clone().normalize(), a = scaleY(h.at);
          const q = Q().setFromUnitVectors(UP, dir);
          if (D.hold === 'crossbow' || D.hold === 'gun' || D.hold === 'halberd' || D.hold === 'axe') { /* keep -X of the stock upward: the swing from +Y to +X already does */ }
          W = new THREE.Matrix4().compose(a, q, V(k, k, k));
          const grip = y => V(0, y, 0).applyMatrix4(W), elbow = s => V(-0.5, -0.8, s === 'L' ? -0.45 : 0.45);
          if (h.R != null) reach(rig, 'R', grip(h.R), elbow('R')); else if (h.Rat) reach(rig, 'R', scaleY(h.Rat), V(-0.6, 0.2, 0.7)); else if (D.hold === 'bow') reach(rig, 'R', scaleY(V(0.3, 2.9, 1.3)), elbow('R'));
          if (h.L != null) reach(rig, 'L', grip(h.L), elbow('L'));
          else if (mr) reach(rig, 'L', scaleY(V(1.1, 3.1, -0.35)), elbow('L'));
          else if (D.shield) reach(rig, 'L', scaleY(clip === 'ready' || clip === 'attack' ? V(1.0, 4.0, -0.75) : V(0.55, 3.5, -1.25)), V(-0.4, -0.7, -0.6));
        }
      }
      const B = seatM ? seatM.clone().multiply(KM) : KM;
      rig.w.forEach((w, i) => M[nb + i] = B.clone().multiply(w).multiply(rig.inv[i]));
      M[wi] = B.clone().multiply(W);
      frames.push(M);
    }
    clips[clip] = { f: f0, n, dur, loop: !!loop };
  }
  return { soup: out, bones: wi + 1, frames, clips };
}
const MATV = m => { const q = MAT[m], c = new THREE.Color(q[0]).toArray(); return { c, surf: q[1], tint: q[2] || 0, j: null, w: null, uv: null, role: m, img: null }; };
