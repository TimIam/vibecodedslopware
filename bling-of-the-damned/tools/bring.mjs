// Brings the people and furniture of Aisle of the Damned over as plain GLBs that Godot can read:
//   node bling-of-the-damned/tools/bring.mjs        (then: godot.mjs import)
// Only the parts named here are kept, and the quantization flag goes: Godot reads the small integers
// fine but refuses a file that says it needs the extension. The MMO's own files are only read.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const FROM = path.join(here, '../../aisle-of-the-damned/assets/blockout');
const TO = path.join(here, 'game/assets');

// Who is in the game, and which loose parts (hats) they keep. Weapons stay outside: house rules.
const CAST = {
  staff_cashier: [], staff_cashier__brassborn: [], staff_cashier__mosskin: [],
  hero_auditor: ['p_hat'], hero_auditor__glimmerfae: ['p_hat'], hero_auditor__brassborn: ['p_hat'],
  hero_butcher__brassborn: ['p_hat'], hero_butcher__tuskling: ['p_hat'],
  hero_mender: [], hero_mender__mosskin: [], customer_villager: [], customer_villager__glimmerfae: [],
  customer_villager__brassborn: [], customer_adventurer: [], customer_adventurer__mosskin: [],
  customer_adventurer__tuskling: [], customer_disguised: [], staff_guard: [], hero_hexer__glimmerfae: ['p_hat'],
  hero_wrangler__tuskling: ['p_hat'], hero_greeter: ['p_hat'], hero_shoplifter: ['p_hat'], hero_bouncer: ['p_hat', 'p_shoulders'],
};
const AISLE = ['shop_hearth', 'shop_window', 'shop_sconce', 'shop_candles', 'shop_clock', 'shop_gumball', 'shop_plant',
  'shop_tapestry', 'shop_poster_a', 'shop_poster_b', 'shop_poster_c', 'shop_poster_d', 'shop_barrel', 'shop_cabinet',
  'shop_wallshelf', 'shop_cauldron', 'shop_pendant', 'shop_crates', 'shop_sacks', 'shop_broom', 'shop_crown', 'rock_a', 'rock_b', 'loot_chest'];

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function convert(from, to, keep) {
  const file = fs.readFileSync(from);
  const jsonLength = file.readUInt32LE(12);
  const g = JSON.parse(file.subarray(20, 20 + jsonLength));
  const bin = file.subarray(28 + jsonLength);
  if (keep) for (const n of g.nodes) if (/^p_/.test(n.name) && !keep.includes(n.name)) { delete n.mesh; delete n.skin; n.dropped = true; }
  // Leave out nodes that hold nothing now, and the meshes, accessors and bytes nobody uses.
  const nodeAt = [];
  const nodes = g.nodes.filter((n, i) => { if (n.dropped) return false; nodeAt[i] = nodeAt.count = (nodeAt.count ?? -1) + 1; return true; });
  for (const n of nodes) if (n.children) { n.children = n.children.filter(c => nodeAt[c] !== undefined).map(c => nodeAt[c]); if (!n.children.length) delete n.children; }
  for (const s of g.scenes) s.nodes = s.nodes.filter(c => nodeAt[c] !== undefined).map(c => nodeAt[c]);
  for (const s of g.skins || []) { s.joints = s.joints.map(c => nodeAt[c]); if (s.skeleton !== undefined) s.skeleton = nodeAt[s.skeleton]; }
  g.nodes = nodes;
  const meshes = [];
  for (const n of nodes) if (n.mesh !== undefined) { meshes.push(g.meshes[n.mesh]); n.mesh = meshes.length - 1; }
  g.meshes = meshes;
  const accessors = [], views = [], chunks = [], moved = new Map();
  let at = 0;
  const take = (i, target) => {
    if (moved.has(i)) return moved.get(i);
    const a = { ...g.accessors[i] }, v = g.bufferViews[a.bufferView];
    const one = SIZE[a.componentType] * PARTS[a.type], stride = v.byteStride || one, out = target === 34962 ? Math.ceil(one / 4) * 4 : one;
    const data = Buffer.alloc(Math.ceil(out * a.count / 4) * 4);
    for (let k = 0; k < a.count; k++) bin.copy(data, k * out, (v.byteOffset || 0) + (a.byteOffset || 0) + k * stride, (v.byteOffset || 0) + (a.byteOffset || 0) + k * stride + one);
    views.push({ buffer: 0, byteOffset: at, byteLength: data.length, ...(out !== one ? { byteStride: out } : {}), ...(target ? { target } : {}) });
    delete a.byteOffset; a.bufferView = views.length - 1;
    chunks.push(data); at += data.length;
    accessors.push(a); moved.set(i, accessors.length - 1);
    return accessors.length - 1;
  };
  for (const m of meshes) for (const p of m.primitives) {
    for (const k of Object.keys(p.attributes)) p.attributes[k] = take(p.attributes[k], 34962);
    if (p.indices !== undefined) p.indices = take(p.indices, 34963);
    delete p.targets;
  }
  for (const s of g.skins || []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = take(s.inverseBindMatrices);
  g.accessors = accessors; g.bufferViews = views; g.buffers = [{ byteLength: at }];
  delete g.animations; delete g.extensionsRequired;
  g.extensionsUsed = (g.extensionsUsed || []).filter(e => e !== 'KHR_mesh_quantization');
  if (!g.extensionsUsed.length) delete g.extensionsUsed;
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8);
  head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4);
  fs.writeFileSync(to, Buffer.concat([head, json, mid, ...chunks]));
  return 28 + json.length + at;
}

let total = 0;
for (const [folder, names] of [['cast', Object.keys(CAST)], ['aisle', AISLE]]) {
  fs.mkdirSync(path.join(TO, folder), { recursive: true });
  for (const name of names) total += convert(path.join(FROM, name + '.glb'), path.join(TO, folder, name + '.glb'), folder === 'cast' ? CAST[name] : null);
}
console.log(`brought ${Object.keys(CAST).length} people and ${AISLE.length} things, ${(total / 1024 / 1024).toFixed(1)} MB`);
