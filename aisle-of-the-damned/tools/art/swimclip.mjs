// Adds a hand-posed looping clip to a finished monster GLB without touching anything else in it: the mesh, the materials, the
// skin and the other clips keep every byte. No Blender: the poses are written in code, here and in the files that use this
// (swim_beasts.mjs: animals, insects, slimes, plants; swim_folk.mjs: folk, undead, things). Running it again replaces the clip.
//
//   import { addClips, wave } from './swimclip.mjs';
//   addClips('mon_wolf', [{ name: 'swim', seconds: 1, keys: 17, pose(P, t) { P.turn('head', 'x', -20); ... } }]);
//
// The model stands in ITS OWN axes: +x = its left, +y = up, +z = the way it faces, metres at scale 1, floor at y = 0.
// pose(P, t) is called with t = 0 .. 1 over the loop and starts from the rest pose every time; use wave(t, phase) and
// whole multiples of t, so that the last key equals the first (it is copied, so there is never a seam, only a jump if you
// do not). Pose parents before children: turn() is carried by the parents, aim() and reach() look at where they are now.
//   P.turn(bone, 'x' | 'y' | 'z', degrees)   about the model's axis, on top of what it has (+x: nose down, +y: to its left, +z: left side up)
//   P.move(bone, x, y, z)                    metres, in the model's axes as its parent carries them
//   P.size(bone, sx, sy, sz)                 along the model's axes (exact when the bone lies along one)
//   P.aim(bone, child | [x, y, z] rest point, [dx, dy, dz], amount = 1)    turns the bone so that the child lies that way, in model space
//   P.reach(upper, lower, tip, [x, y, z], [bx, by, bz])   two bones put the tip (a bone or a rest point of the lower one) there, the joint bent toward b
//   P.at(bone | [bone, x, y, z])             where a joint, or a rest point carried by a bone, is now
//   P.rest(bone)                             where the joint is at rest
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'blockout');
export const wave = (t, ph = 0) => Math.sin(2 * Math.PI * (t + ph));
export const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---- a little vector and quaternion algebra ([x, y, z, w])
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => a.map(v => v * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(...a), unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qc = q => [-q[0], -q[1], -q[2], q[3]];
const qv = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
const qa = (axis, rad) => { const s = Math.sin(rad / 2); return [...mul(unit(axis), s), Math.cos(rad / 2)]; };
const between = (a, b, k = 1) => { a = unit(a); b = unit(b); let ax = cross(a, b); const c = Math.max(-1, Math.min(1, dot(a, b))); if (len(ax) < 1e-6) { if (c > 0) return [0, 0, 0, 1]; ax = cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]); } return qa(ax, Math.acos(c) * k); };
const AXIS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

// ---- the file: its JSON and its one binary chunk
export function readGlb(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), bl = b.readUInt32LE(20 + jl);
  return { json: JSON.parse(b.toString('utf8', 20, 20 + jl)), bin: b.subarray(28 + jl, 28 + jl + bl), size: b.length };
}
export function writeGlb(file, json, bin) {
  let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]), h = Buffer.alloc(20), c = Buffer.alloc(8);
  h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + b.length, 8); h.writeUInt32LE(j.length, 12); h.writeUInt32LE(0x4E4F534A, 16);
  c.writeUInt32LE(b.length, 0); c.writeUInt32LE(0x004E4942, 4);
  fs.writeFileSync(file, Buffer.concat([h, j, c, b]));
}
// Takes the clips this tool added off the end again: what is left is the file the art script wrote.
const OURS = /^swim(_|$)/;
export function strip({ json, bin }) {
  json = structuredClone(json);
  while (json.animations?.length && OURS.test(json.animations.at(-1).name)) {
    const a = json.animations.pop(), accs = [...new Set(a.samplers.flatMap(s => [s.input, s.output]))].sort((x, y) => x - y), view = json.accessors[accs[0]].bufferView;
    if (accs.at(-1) !== json.accessors.length - 1 || view !== json.bufferViews.length - 1) throw new Error(`${a.name} was not added by this tool: build the model again first`);
    json.accessors.length = accs[0]; bin = bin.subarray(0, json.bufferViews.pop().byteOffset);
  }
  json.buffers[0].byteLength = bin.length;
  return { json, bin };
}

export class Pose {
  constructor(json) {
    this.nodes = json.nodes; this.id = new Map(json.nodes.map((n, i) => [n.name, i])); this.up = new Map();
    json.nodes.forEach((n, i) => (n.children || []).forEach(c => this.up.set(c, i)));
    this.base = json.nodes.map(n => ({ t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1] }));
    this.clear(); this.world = this.base.map((_, i) => this.now(i));
  }
  clear() { this.cur = this.base.map(b => ({ ...b })); }
  n(name) { const i = typeof name === 'number' ? name : this.id.get(name); if (i === undefined) throw new Error('no bone ' + name); return i; }
  now(i) {                                                                    // model-space place, turn and size of a node
    const c = this.cur[i], u = this.up.get(i); if (u === undefined) return { p: c.t, q: c.r, s: c.s };
    const w = this.now(u); return { p: add(w.p, qv(w.q, c.t.map((v, k) => v * w.s[k]))), q: qm(w.q, c.r), s: c.s.map((v, k) => v * w.s[k]) };
  }
  rest(b) { return this.world[this.n(b)].p; }
  _spin(i, q) { const u = this.up.get(i), pw = u === undefined ? [0, 0, 0, 1] : this.world[u].q; this.cur[i].r = unit(qm(qm(qm(qc(pw), q), pw), this.cur[i].r)); }     // q in the model's axes as the parent carries them
  _face(i, q) { const u = this.up.get(i), pw = u === undefined ? [0, 0, 0, 1] : this.now(u).q; this.cur[i].r = unit(qm(qm(qm(qc(pw), q), pw), this.cur[i].r)); }       // q in model space, as things are now
  turn(b, axis, deg) { this._spin(this.n(b), qa(AXIS[axis] || axis, deg * Math.PI / 180)); return this; }
  move(b, x, y, z) { const i = this.n(b), u = this.up.get(i), pw = u === undefined ? [0, 0, 0, 1] : this.world[u].q; this.cur[i].t = add(this.cur[i].t, qv(qc(pw), [x, y, z])); return this; }
  size(b, x, y = x, z = x) { const i = this.n(b), q = qc(this.world[i].q), l = [0, 1, 2].map(k => { const a = qv(this.world[i].q, [+(k === 0), +(k === 1), +(k === 2)]).map(v => v * v); return a[0] * x + a[1] * y + a[2] * z; }); this.cur[i].s = this.cur[i].s.map((v, k) => v * l[k]); return this; }
  carried(i, pt) { const w = this.world[i], c = this.now(i), l = qv(qc(w.q), sub(pt, w.p)); return add(c.p, qv(c.q, l.map((v, k) => v * c.s[k]))); }
  at(b) { return Array.isArray(b) ? this.carried(this.n(b[0]), b.slice(1)) : this.now(this.n(b)).p; }
  aim(b, child, dir, k = 1) { const i = this.n(b), tip = this.carried(i, Array.isArray(child) ? child : this.rest(child)); this._face(i, between(sub(tip, this.now(i).p), dir, k)); return this; }
  reach(a, b, tip, to, bend) {
    const A = this.n(a), B = this.n(b), T = Array.isArray(tip) ? tip : this.rest(tip), p = this.now(A).p, l1 = len(sub(this.world[B].p, this.world[A].p)), l2 = len(sub(T, this.world[B].p));
    const d0 = sub(to, p), d = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min((l1 + l2) * 0.999, len(d0))), u = unit(d0), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const s = unit(sub(bend, mul(u, dot(bend, u)))); this.aim(a, b, add(mul(u, x), mul(s, h)));
    this.aim(b, T, sub(add(p, mul(u, d)), this.now(B).p)); return this;
  }
}

// clips: [{ name, seconds, keys, pose, round }]; round: a joint may go right round (an arm that windmills), its last key is then the first
// one with the other sign, which is the same turn. Returns what it cost.
export function addClips(model, clips, dir = DIR) {
  const file = path.join(dir, model + '.glb'), was = readGlb(file), { json, bin } = strip(was), P = new Pose(json), parts = [bin]; let end = bin.length;
  for (const c of clips) {
    const N = c.keys || 17, frames = [];
    for (let k = 0; k < N - 1; k++) { P.clear(); c.pose(P, k / (N - 1)); frames.push(P.cur); }
    P.clear(); frames.push(frames[0]);
    const view = json.bufferViews.length, start = (end + 3) & ~3, chunks = [Buffer.alloc(start - end)]; let off = 0;
    const put = (arr, type, comp, extra) => {
      const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - buf.length % 4) % 4; chunks.push(buf, Buffer.alloc(pad));
      json.accessors.push({ bufferView: view, byteOffset: off, componentType: comp, count: N, type, ...extra }); off += buf.length + pad; return json.accessors.length - 1;
    };
    const times = Float32Array.from({ length: N }, (_, k) => c.seconds * k / (N - 1)), input = put(times, 'SCALAR', 5126, { min: [0], max: [times[N - 1]] }), channels = [], samplers = [];
    const track = (node, path_, out) => { channels.push({ sampler: samplers.length, target: { node, path: path_ } }); samplers.push({ input, interpolation: 'LINEAR', output: out }); };
    const joints = new Set((json.skins || []).flatMap(s => s.joints));
    json.nodes.forEach((_, i) => {
      if (!joints.has(i) && !frames.some(f => f[i].r !== P.base[i].r || f[i].t !== P.base[i].t)) return;
      const far = (k, eps) => frames.some(f => f[i][k].some((v, j) => Math.abs(v - P.base[i][k][j]) > eps));
      if (far('r', 1e-4)) {
        const q = new Int16Array(N * 4); let last = P.base[i].r;
        frames.forEach((f, k) => { let r = f[i].r; if (dot(r, last) + r[3] * last[3] < 0) r = r.map(v => -v); last = r; r.forEach((v, j) => { q[k * 4 + j] = Math.round(Math.max(-1, Math.min(1, v)) * 32767); }); });
        if (!c.round && [0, 1, 2, 3].some(j => Math.abs(q[j] - q[(N - 1) * 4 + j]) > 1)) throw new Error(`${model} ${c.name}: ${json.nodes[i].name} goes right round`);
        track(i, 'rotation', put(q, 'VEC4', 5122, { normalized: true }));
      }
      if (far('t', 1e-4)) track(i, 'translation', put(Float32Array.from(frames.flatMap(f => f[i].t)), 'VEC3', 5126));
      if (far('s', 1e-3)) track(i, 'scale', put(Float32Array.from(frames.flatMap(f => f[i].s)), 'VEC3', 5126));
    });
    json.bufferViews.push({ buffer: 0, byteLength: off, byteOffset: start }); json.animations.push({ channels, name: c.name, samplers });
    parts.push(...chunks); end = start + off;
  }
  json.buffers[0].byteLength = end; const before = strip(was);
  writeGlb(file, json, Buffer.concat(parts));
  return { model, bytes: fs.statSync(file).size - (28 + Math.ceil(Buffer.byteLength(JSON.stringify(before.json)) / 4) * 4 + before.bin.length), clips: clips.map(c => c.name) };
}
