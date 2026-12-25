#!/usr/bin/env node
// Floor check for the monster GLBs: skins every vertex on the CPU at 30 fps through every clip, exactly as the
// game does (linear blend, four influences), and reports per clip how far the lowest vertex gets from the floor.
//
//   node aisle-of-the-damned/tools/art/mon-floor.mjs [--names mon_rat,boss_lich] [--src dir] [--json out.json] [--strict]
//
// Columns, in cm:
//   rest   the lowest vertex of the rest pose (flyers and floaters rest well above 0)
//   air    the highest the lowest vertex gets above where it rests = the whole model off the ground (a hop).
//          0 = something always touches the floor
//   dip    the lowest any vertex gets (negative = under the floor; the build allows 1.2 cm)
//   root   the biggest upward root-bone shift baked into the clip (the build's floor fix)
//   end    death only, absolute height: the lowest vertex on the last frame, then the lowest vertex of the torso
//          (the bone that carries the most vertices): a corpse whose torso is well off the floor floats
//   --detail attack   also prints every frame of that clip: lowest vertex, root shift, the lowest bones
// --strict exits 1 when attack/idle/hit hop more than 2 cm, anything dips more than 4 cm, or a corpse that
// falls rests more than 2.5 cm off the floor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const src = path.resolve(opt('src', path.join(here, '..', '..', 'assets', 'blockout')));
const names = opt('names', '') ? String(opt('names')).split(',') : fs.readdirSync(src).filter(f => /^(mon_(?!w_)|boss_).*\.glb$/.test(f)).map(f => f.slice(0, -4)).sort();      // mon_w_: they live in the water and never touch a floor

// clips in which a model is meant to leave the floor (m.airborne in its definition)
const JUMPS = { mon_dustling: ['attack'] };

const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const trs = (t, q, s) => { const [x, y, z, w] = q, o = new Float64Array(16);
  o[0] = (1 - 2 * (y * y + z * z)) * s[0]; o[1] = 2 * (x * y + z * w) * s[0]; o[2] = 2 * (x * z - y * w) * s[0];
  o[4] = 2 * (x * y - z * w) * s[1]; o[5] = (1 - 2 * (x * x + z * z)) * s[1]; o[6] = 2 * (y * z + x * w) * s[1];
  o[8] = 2 * (x * z + y * w) * s[2]; o[9] = 2 * (y * z - x * w) * s[2]; o[10] = (1 - 2 * (x * x + y * y)) * s[2];
  o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1; return o; };
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function load(file) {
  const buf = fs.readFileSync(file), jl = buf.readUInt32LE(12), js = JSON.parse(buf.slice(20, 20 + jl).toString('utf8'));
  const bin = buf.slice(20 + jl + 8);
  const acc = i => { const a = js.accessors[i], bv = js.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || T.BYTES_PER_ELEMENT * n, out = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { const p = off + k * stride + c * T.BYTES_PER_ELEMENT;
      out[k * n + c] = T === Float32Array ? bin.readFloatLE(p) : T === Uint8Array ? bin.readUInt8(p) : T === Uint16Array ? bin.readUInt16LE(p) : T === Uint32Array ? bin.readUInt32LE(p) : T === Int8Array ? bin.readInt8(p) : bin.readInt16LE(p);
      if (a.normalized && T !== Float32Array) out[k * n + c] /= T === Uint8Array ? 255 : 65535; }
    return out; };
  return { js, acc };
}

export function measure(file, fps = 30, detail = '') {
  const { js, acc } = load(file);
  const skin = js.skins[0], joints = skin.joints, ibm = acc(skin.inverseBindMatrices);
  const parent = new Array(js.nodes.length).fill(-1);
  js.nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; }));
  const order = []; const visit = i => { if (order.includes(i)) return; if (parent[i] >= 0) visit(parent[i]); order.push(i); };
  js.nodes.forEach((_, i) => visit(i));
  const prims = [];
  for (const n of js.nodes) if (n.mesh !== undefined && n.skin !== undefined) for (const p of js.meshes[n.mesh].primitives)
    prims.push({ pos: acc(p.attributes.POSITION), j: acc(p.attributes.JOINTS_0), w: acc(p.attributes.WEIGHTS_0) });
  const rootJoint = joints.find(j => !joints.includes(parent[j]));
  const lowAt = pose => {       // pose: node index -> {t, r, s}
    const world = new Array(js.nodes.length);
    for (const i of order) { const n = js.nodes[i], p = pose[i] || {};
      const m = n.matrix ? Float64Array.from(n.matrix) : trs(p.t || n.translation || [0, 0, 0], p.r || n.rotation || [0, 0, 0, 1], p.s || n.scale || [1, 1, 1]);
      world[i] = parent[i] >= 0 ? mul(world[parent[i]], m) : m; }
    const jm = joints.map((j, k) => mul(world[j], ibm.subarray(k * 16, k * 16 + 16)));
    let low = 1e9; const per = new Float64Array(joints.length).fill(1e9);
    for (const pr of prims) { const n = pr.pos.length / 3;
      for (let v = 0; v < n; v++) { const x = pr.pos[v * 3], y = pr.pos[v * 3 + 1], z = pr.pos[v * 3 + 2]; let Y = 0, tw = 0, bw = 0, bj = 0;
        for (let k = 0; k < 4; k++) { const w = pr.w[v * 4 + k]; if (!w) continue; const m = jm[pr.j[v * 4 + k]]; Y += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); tw += w; if (w > bw) { bw = w; bj = pr.j[v * 4 + k]; } }
        if (tw > 0) Y /= tw; if (Y < low) low = Y; if (Y < per[bj]) per[bj] = Y; } }
    return { low, per };
  };
  const rest = lowAt({}).low;
  // the bone that carries the most vertices = the torso (where a corpse should touch the floor)
  const cnt = new Array(joints.length).fill(0);
  for (const pr of prims) for (let v = 0; v < pr.pos.length / 3; v++) { let bw = 0, bj = 0; for (let k = 0; k < 4; k++) if (pr.w[v * 4 + k] > bw) { bw = pr.w[v * 4 + k]; bj = pr.j[v * 4 + k]; } cnt[bj]++; }
  const named = joints.map((j, k) => /^(body|chest|torso|hips|pelvis|abd|trunk)$/.test(js.nodes[j].name) ? cnt[k] : -1);
  const torso = Math.max(...named) > 0 ? named.indexOf(Math.max(...named)) : cnt.indexOf(Math.max(...cnt));
  const out = { rest, torso: js.nodes[joints[torso]].name, clips: {} };
  for (const an of js.animations || []) {
    const tracks = an.channels.map(c => { const s = an.samplers[c.sampler]; return { node: c.target.node, path: c.target.path, times: acc(s.input), vals: acc(s.output) }; });
    const dur = Math.max(...tracks.map(t => t.times[t.times.length - 1]));
    const nfr = Math.max(2, Math.round(dur * fps) + 1);
    const restY = (js.nodes[rootJoint].translation || [0, 0, 0])[1];
    let air = -1e9, dip = 1e9, root = 0, drop = 0, end = 0, airT = 0, torsoEnd = 0, endAbs = 0; const stand = Math.max(rest, 0);
    for (let f = 0; f < nfr; f++) { const t = dur * f / (nfr - 1), pose = {};
      for (const tr of tracks) { const n = tr.path === 'rotation' ? 4 : 3, T = tr.times; let i = 0; while (i < T.length - 2 && T[i + 1] < t) i++;
        const u = T.length < 2 ? 0 : Math.min(1, Math.max(0, (t - T[i]) / ((T[i + 1] - T[i]) || 1))), v = [];
        for (let c = 0; c < n; c++) v.push(tr.vals[i * n + c] * (1 - u) + (tr.vals[(i + 1) * n + c] ?? tr.vals[i * n + c]) * u);
        if (n === 4) { const l = Math.hypot(...v) || 1; for (let c = 0; c < 4; c++) v[c] /= l; }
        (pose[tr.node] ||= {})[tr.path === 'translation' ? 't' : tr.path === 'rotation' ? 'r' : 's'] = v; }
      const la = lowAt(pose), low = la.low - rest;
      if (f === nfr - 1) { torsoEnd = la.per[torso]; endAbs = la.low; }
      if (detail && an.name === detail) { const ry = (pose[rootJoint]?.t?.[1] ?? restY) - restY, pj = [...la.per].map((y, k) => [y, js.nodes[joints[k]].name]).filter(a => a[0] < 1e8).sort((a, b) => a[0] - b[0]);
        console.log(`  ${an.name} f${String(f).padStart(2)} low ${(la.low * 100).toFixed(1).padStart(6)} root ${(ry * 100).toFixed(1).padStart(5)}  ` + pj.slice(0, 7).map(a => `${a[1]} ${(a[0] * 100).toFixed(1)}`).join('  ')); }
      if (la.low - stand > air) { air = la.low - stand; airT = f / (nfr - 1); } if (la.low < dip) dip = la.low; if (f === nfr - 1) end = low;
      const ry = (pose[rootJoint]?.t?.[1] ?? restY) - restY; if (ry > root) root = ry; if (ry < drop) drop = ry; }
    out.clips[an.name] = { air, airT, dip, root, drop, end, endAbs, torsoEnd, dur };
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cm = x => (x * 100).toFixed(1).padStart(6);
  const all = {}; let bad = 0;
  console.log('model                   rest |' + ['idle', 'move', 'attack', 'hit', 'death'].map(c => ` ${c.padEnd(7)} air   dip  root |`).join('') + ' death: end torso (absolute)');
  for (const n of names) {
    const f = path.join(src, n + '.glb'); if (!fs.existsSync(f)) { console.log(n, 'missing'); continue; }
    const r = measure(f, 30, opt('detail', '') || ''); all[n] = r;
    let line = n.padEnd(22) + cm(r.rest) + ' |';
    for (const c of ['idle', 'move', 'attack', 'hit', 'death']) { const k = r.clips[c]; line += k ? `        ${cm(k.air)}${cm(k.dip)}${cm(k.root)} |` : '            -             |'; }
    const d = r.clips.death; line += d ? cm(d.endAbs) + cm(d.torsoEnd) + ' ' + r.torso : '';
    const flags = [], notes = [];
    for (const c of ['idle', 'attack', 'hit']) if (r.clips[c] && r.clips[c].air > 0.02 && r.rest < 0.05) (JUMPS[n]?.includes(c) ? notes : flags).push(c + ' hop');
    for (const c of Object.keys(r.clips)) if (!/^swim/.test(c) && r.clips[c].dip < Math.min(-0.04, r.rest - 0.01)) flags.push(c + ' dip');
    if (d && r.rest < 0.05 && d.endAbs > 0.025 && d.endAbs < 0.5) flags.push('corpse floats');
    if (flags.length) { line += '  !! ' + flags.join(', '); bad++; }
    if (notes.length) line += '  (meant: ' + notes.join(', ') + ')';
    console.log(line);
  }
  if (opt('json', '')) fs.writeFileSync(path.resolve(String(opt('json'))), JSON.stringify(all, null, 1));
  console.log(`${names.length} models, ${bad} flagged`);
  if (opt('strict', false) && bad) process.exit(1);
}
