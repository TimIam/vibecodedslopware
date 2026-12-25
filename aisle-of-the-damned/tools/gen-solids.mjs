// js/solid-data.js: how much room each tree, rock and prop really takes, measured on the built models.
//   node tools/gen-solids.mjs            write js/solid-data.js      (again after env_nature.glb or env_props.glb changed, or cty_street.glb)
//   node tools/gen-solids.mjs --check    exit 1 when it is not what the models say (tools/solid.test.mjs asks this too)
//
// A tree gives the radius of its trunk: what is wood (not its leaves) between knee and chest. Everything else gives a circle, or a box
// when it is long, round what a walking body would meet, and for what a hero may jump onto a 13 x 13 grid of
// the height of its upper side.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url), OUT = new URL('js/solid-data.js', ROOT), ATLASES = ['env_props', 'env_nature'], CITY = { cty_street: /^(barrels|bed|bench|crates|mast|notice|planter|sacks|trolley)/, cty_monuments: /^mon_/ };      // a city's own: under 'cty_' + name
export const GRID = 13;
const LEAF = /fol|leaf|leaves|blossom|needle/i, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] };

// name -> [{ leaf, tri: Float32Array of 9 per triangle }]
export function readModels(url) {
  const b = fs.readFileSync(url), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), out = new Map();
  const read = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], [A, unit] = TYPES[a.componentType], w = SIZE[a.type], step = v.byteStride || A.BYTES_PER_ELEMENT * w, at = (v.byteOffset || 0) + (a.byteOffset || 0), o = new Float64Array(a.count * w);
    const view = new DataView(bin.buffer, bin.byteOffset), get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) { const x = view[get](at + k * step + c * A.BYTES_PER_ELEMENT, true); o[k * w + c] = a.normalized ? x / unit : x; }
    return o;
  };
  const turn = ([x, y, z, w], [a, b, c]) => { const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; };
  const walk = (node, chain, parts) => {
    const all = [node, ...chain];
    if (node.mesh != null) for (const p of j.meshes[node.mesh].primitives) {
      const pos = read(p.attributes.POSITION), idx = p.indices != null ? read(p.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i), tri = new Float32Array(idx.length * 3), m = j.materials[p.material] || {};
      idx.forEach((q, i) => { let v = [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]]; for (const e of all) { const s = e.scale || [1, 1, 1], t = e.translation || [0, 0, 0]; v = v.map((x, k) => x * s[k]); if (e.rotation) v = turn(e.rotation, v); v = v.map((x, k) => x + t[k]); } tri.set(v, i * 3); });
      parts.push({ leaf: LEAF.test(m.name || '') || m.alphaMode === 'MASK', tri });
    }
    for (const c of node.children || []) walk(j.nodes[c], all, parts);
  };
  for (const i of j.scenes[j.scene || 0].nodes) { const parts = []; walk(j.nodes[i], [], parts); out.set(j.nodes[i].name, parts); }
  return out;
}
// where the triangles cross the height y: points [x, z], no further apart than 5 cm
function slice(tris, y) {
  const out = [];
  for (const t of tris) for (let i = 0; i < t.length; i += 9) {
    const p = [];
    for (let a = 0; a < 3; a++) { const A = i + a * 3, B = i + (a + 1) % 3 * 3, u = t[A + 1] - y, v = t[B + 1] - y; if (u * v < 0) { const k = u / (u - v); p.push([t[A] + (t[B] - t[A]) * k, t[A + 2] + (t[B + 2] - t[A + 2]) * k]); } }
    if (p.length === 2) { const n = Math.max(1, Math.ceil(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) / 0.05)); for (let k = 0; k <= n; k++) out.push([p[0][0] + (p[1][0] - p[0][0]) * k / n, p[0][1] + (p[1][1] - p[0][1]) * k / n]); }
  }
  return out;
}
const r2 = v => Math.round(v * 100) / 100, mid = a => a.sort((x, y) => x - y)[a.length >> 1];
// the trunk: at each height the outline nearest the middle (a low branch or a prop root is not the trunk), then the middle of those
function trunk(parts) {
  const wood = parts.filter(p => !p.leaf).map(p => p.tri), rs = [];
  for (const y of [0.5, 0.7, 0.9, 1.1, 1.3]) {
    const s = slice(wood.length ? wood : parts.map(p => p.tri), y); if (!s.length) continue;
    const rays = Array.from({ length: 24 }, () => Infinity);
    for (const [x, z] of s) { const k = Math.floor((Math.atan2(z, x) / Math.PI + 1) * 12) % 24; rays[k] = Math.min(rays[k], Math.hypot(x, z)); }
    const met = rays.filter(isFinite); if (met.length) rs.push(mid(met));
  }
  return r2(Math.min(0.7, Math.max(0.2, rs.length ? mid(rs) : 0.3)));
}
function body(parts) {
  const tris = parts.map(p => p.tri), all = [0.2, 0.4, 0.6, 0.9, 1.2].flatMap(y => slice(tris, y)); if (all.length < 8) return null;
  const xs = all.map(p => p[0]).sort((a, b) => a - b), zs = all.map(p => p[1]).sort((a, b) => a - b), q = (a, k) => a[Math.round((a.length - 1) * k)];
  const x0 = q(xs, 0.01), x1 = q(xs, 0.99), z0 = q(zs, 0.01), z1 = q(zs, 0.99), hw = (x1 - x0) / 2, hd = (z1 - z0) / 2, d = {};
  if (Math.max(hw, hd) > 1.3 * Math.min(hw, hd)) Object.assign(d, { x: r2((x0 + x1) / 2), z: r2((z0 + z1) / 2), hw: r2(hw), hd: r2(hd) });
  else d.r = r2(mid(all.map(([x, z]) => Math.hypot(x, z)).sort((a, b) => a - b).slice(Math.floor(all.length * 0.6))));
  return d;
}
// the upper side: the highest point over each of GRID x GRID spots on a square of half-width e about the middle, in cm
// (a foot is wider than a point: each spot takes the highest of the nine points half a spot round it)
function upper(parts, e) {
  const n = 2 * GRID - 1, f = fine(parts, e, n), g = [];
  for (let v = 0; v < GRID; v++) for (let u = 0; u < GRID; u++) { let h = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = 2 * u + i, b = 2 * v + j; if (a >= 0 && b >= 0 && a < n && b < n) h = Math.max(h, f[b * n + a]); } g.push(h); }
  return g;
}
function fine(parts, e, n) {
  const g = new Array(n * n).fill(0), step = 2 * e / (n - 1);
  for (const { tri: t } of parts) for (let i = 0; i < t.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.subarray(i, i + 9), D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + e) / step)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, cx) + e) / step)), j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) + e) / step)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz, cz) + e) / step));
    for (let u = i0; u <= i1; u++) for (let v = j0; v <= j1; v++) { const x = u * step - e, z = v * step - e, a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D; if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) g[v * n + u] = Math.max(g[v * n + u], Math.round((a * ay + b * by + (1 - a - b) * cy) * 100)); }
  }
  return g;
}
// what may be jumped onto (when it is not too tall: js/solids.js); and what is a trunk although it is not called a tree
const CLIMB = /^(rock_(?!spire)|stump|log$|hay_bale|crates|barrels|cart|cart_hay|frozen_crate|freezer_chest|ice_chunk|pallet|minecart|cog_pile|workbench|bench|woodpile|beehive|trough|ore_pile|fallen_tree|milestone|tire_stack|dumpster|rowboat|sled|shop_cart|cty_(barrels|bed|bench|crates|planter|sacks))/, TREE = /^(tree_|cactus)/;
export function build() {
  const out = {};
  const all = [...ATLASES, ...Object.keys(CITY)].flatMap(a => [...readModels(new URL(`assets/blockout/${a}.glb`, ROOT))].filter(([name]) => !CITY[a] || CITY[a].test(name)).map(([name, parts]) => [CITY[a] ? 'cty_' + name : name, parts]));
  for (const [name, parts] of all) {
    if (out[name] || !parts.length) continue;
    if (TREE.test(name)) { out[name] = { trunk: trunk(parts) }; continue; }
    const d = body(parts); if (!d) continue;
    if (CLIMB.test(name)) {
      d.e = r2(Math.max(Math.abs(d.x || 0) + (d.hw || 0), Math.abs(d.z || 0) + (d.hd || 0), (d.r || 0) * 1.1));
      d.top = upper(parts, d.e);
      const up = d.top.filter(v => v > 8).sort((x, y) => x - y); d.up = r2((up[Math.floor(up.length * 0.6)] || 0) / 100);      // the height a jump has to make
    }
    out[name] = d;
  }
  return '// Written by tools/gen-solids.mjs from the built models: do not edit. Metres; top: cm, ' + GRID + ' x ' + GRID + ' spots over [-e, e], x first.\nexport const SOLID = {\n' + Object.keys(out).sort().map(k => `  ${k}: ${JSON.stringify(out[k]).replace(/"/g, '')},\n`).join('') + '};\n';
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const text = build();
  if (process.argv.includes('--check')) { const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8').replace(/\r/g, '') === text; console.log(same ? 'js/solid-data.js is what the models say' : 'js/solid-data.js is out of date: node tools/gen-solids.mjs'); process.exit(same ? 0 : 1); }
  fs.writeFileSync(OUT, text); console.log('js/solid-data.js written', text.length, 'bytes');
}
