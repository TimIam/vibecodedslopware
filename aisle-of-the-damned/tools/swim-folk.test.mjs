#!/usr/bin/env node
// The swim clips of folk, undead, imps and things (tools/art/swim_folk.mjs) as they stand in the GLBs: there for every model, they
// loop without a seam, keep the head out of the water, and cost little.   node aisle-of-the-damned/tools/swim-folk.test.mjs
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { CLIPS, build } from './art/swim_folk.mjs'; import { DIR, readGlb, strip, Pose } from './art/swimclip.mjs'; import { SWIM_LINES } from '../js/swim-lines.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const N = { SCALAR: 1, VEC3: 3, VEC4: 4 }, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swim-'));
const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)) / (Math.hypot(...a) * Math.hypot(...b)))) * 180 / Math.PI;
for (const m of Object.keys(CLIPS)) {
  const file = path.join(DIR, m + '.glb'), g = readGlb(file), { json: j, bin } = g, P = new Pose(j);
  const keys = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = N[a.type], o = (v.byteOffset || 0) + (a.byteOffset || 0); return Array.from({ length: a.count }, (_, r) => Array.from({ length: k }, (_, c) => a.componentType === 5126 ? bin.readFloatLE(o + (r * k + c) * 4) : bin.readInt16LE(o + (r * k + c) * 2) / 32767)); };
  const clip = c => j.animations.find(a => a.name === c), secs = a => keys(a.samplers[0].input).at(-1)[0], line = SWIM_LINES[m], names = Object.keys(CLIPS[m](line));
  ok(j.animations.filter(a => a.name === 'swim').length === 1, m + ': one swim clip'); ok(line > 0, m + ': a waterline');
  for (const c of names) {
    const a = clip(c); if (!a) { ok(false, `${m}: no ${c}`); continue; }
    ok(c === 'swim' ? secs(a) >= 0.8 && secs(a) <= 1.6001 : Math.abs(secs(a) - secs(clip('attack'))) < 0.03, `${m} ${c}: ${secs(a)} s`);
    const at = [];
    for (const ch of a.channels) {
      const s = a.samplers[ch.sampler], k = keys(s.output), what = `${m} ${c} ${j.nodes[ch.target.node].name}.${ch.target.path}`, d = ch.target.path === 'rotation' ? angle : (x, y) => Math.max(...x.map((v, i) => Math.abs(v - y[i])));
      ok(k.every(r => r.every(Number.isFinite)), what + ': a number that is none'); ok(d(k[0], k.at(-1)) < (ch.target.path === 'rotation' ? 0.6 : 1e-4), what + ': ends where it began');
      if (c === 'swim') {                                   // and goes through the seam no faster, nor with a harder jerk, than it goes elsewhere
        const st = k.slice(1).map((r, i) => d(k[i], r)), jerk = k.slice(1, -1).map((r, i) => Math.max(...r.map((v, q) => Math.abs(k[i][q] - 2 * v + k[i + 2][q])))), seam = Math.max(...k[0].map((v, q) => Math.abs(k.at(-2)[q] - 2 * v + k[1][q] * 1)));
        const neg = Math.max(...k[0].map((v, q) => Math.abs(k.at(-2)[q] - 2 * k.at(-1)[q] + k[1][q] * (k[0].reduce((s, v2, i) => s + v2 * k.at(-1)[i], 0) < 0 && ch.target.path === 'rotation' ? -1 : 1))));
        ok(Math.max(st[0], st.at(-1)) <= Math.max(...st.slice(1, -1)) * 1.25 + 0.5, what + ': a jump at the seam'); ok(Math.min(seam, neg) <= Math.max(...jerk) * 1.3 + 0.004, what + ': a jerk at the seam');
        if (ch.target.path === 'rotation') ok(Math.max(...st) < 60, `${what}: turns ${Math.max(...st).toFixed(0)} degrees between two keys`);
      }
      else if (ch.target.path === 'rotation') { const w = Math.max(...k.slice(1).map((r, i) => angle(k[i], r))); ok(w < 100, `${what}: turns ${w.toFixed(0)} degrees between two keys`); }
      k.forEach((r, i) => ((at[i] ??= {})[ch.target.node] ??= {})[ch.target.path[0]] = r);
    }
    if (c === 'swim' && P.id.has('head')) { let low = 9; for (const f of at) { P.clear(); for (const i in f) Object.assign(P.cur[i], f[i]); low = Math.min(low, P.at([ 'head', P.rest('head')[0], P.rest('head')[1] + 0.12, P.rest('head')[2] ])[1]); } ok(low > line - 0.02, `${m}: its head goes ${(line - low).toFixed(2)} m under`); }
  }
  const bare = strip(g); ok(!bare.json.animations.some(a => /^swim/.test(a.name)) && ['idle', 'move', 'attack', 'hit', 'death'].every(c => bare.json.animations.some(a => a.name === c)), m + ': the land clips are all there');
  fs.copyFileSync(file, path.join(tmp, m + '.glb')); const r = build(m, tmp); ok(r.bytes <= 30 * 1024, `${m}: ${(r.bytes / 1024).toFixed(1)} KB`); ok(fs.readFileSync(path.join(tmp, m + '.glb')).equals(fs.readFileSync(file)), m + ': the GLB is not what swim_folk.mjs writes, run it');
}
console.log(`${n - bad} of ${n} checks passed`); process.exit(bad ? 1 : 0);
