// The Bone Pantry's boss room is made to be seen from above: the dragon under his window always looks at the classic camera, 35 degrees
// off at the most, and every den has a display and something out on its floor. Prints how it came out over many layouts.
//   node tools/bone-nave.test.mjs [seeds]
import assert from 'node:assert/strict';
import { buildDungeon } from '../js/zone.js';
const N = +process.argv[2] || 100, off = [], dens = { rooms: 0, bare: 0, none: 0, things: 0 }, bodies = [], kinds = {}; let lost = 0, hid = 0;
for (let q = 1; q <= N; q++) {
  const seed = q === 1 ? 7 : q === 2 ? 38 : q === 3 ? 53 : q * 7919 % 100003, f = buildDungeon('dun_bone_pantry', seed).floor, n = f.nave; if (!n) { lost++; continue; }
  off.push([Math.abs(((n.rot - Math.PI / 4 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 180 / Math.PI, seed]); if (n.body) bodies.push(seed);
  { const X = f.exit[0] - n.x, Z = f.exit[1] - n.z, x = X * Math.cos(n.rot) - Z * Math.sin(n.rot), z = X * Math.sin(n.rot) + Z * Math.cos(n.rot); if (z < n.sz && Math.abs(x) < 5) { hid++; console.log('way out hidden', seed); } }
  for (const r of f.rooms) if (r.type === 'den') { const S = f.sets.filter(s => s.room === r.i); dens.rooms++; if (!S.some(s => /^(till|till_s|pyramid|endcap)$/.test(s.kind))) dens.none++; const T = S.filter(s => /^(gondolas?|pallets?|spill|trolleys|basket)$/.test(s.kind)); dens.things += T.length; if (!T.some(s => !/spill|basket/.test(s.kind))) dens.bare++; for (const t of T) kinds[t.kind] = (kinds[t.kind] || 0) + 1; }
}
off.sort((a, b) => a[0] - b[0]); console.log(`dragon off the camera: median ${off[off.length >> 1][0].toFixed(0)}, most ${off.at(-1)[0].toFixed(0)} degrees (seed ${off.at(-1)[1]}); without a nave ${lost}; whole body behind the screen ${bodies.length}; way out hidden ${hid} of ${N}`);
console.log(`dens: ${dens.rooms}, without a display ${dens.none}, without anything large on the floor ${dens.bare}, ${(dens.things / dens.rooms).toFixed(1)} things each`, JSON.stringify(kinds));
assert.ok(off.at(-1)[0] <= 35.01 && !lost && !hid && !dens.none); console.log('ok');
