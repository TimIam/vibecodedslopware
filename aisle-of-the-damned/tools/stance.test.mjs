// The combat stance (js/chars.js GUARD, js/main.js onGuard): every class has one, the feet stay on the floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CLASSES } from '../js/classes.js';
const src = fs.readFileSync(new URL('../js/chars.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
test('every class has a combat stance', () => { const g = src.match(/const GUARD = \{[\s\S]*?\n\};/)[0]; for (const c of Object.keys(CLASSES)) assert.ok(g.includes(`hero_${c}:`), c); });
test('both feet stay within 3 cm of the floor at any depth', () => {
  const body = src.match(/function guardLegs[\s\S]*?\n\}\n/)[0];
  const run = new Function('w', 'bob', `const D2R = Math.PI / 180, DZ = 'dz', P = { dz: 0 }; const add = (P, b, x) => { P[b] = (P[b] || 0) + x; }; ${body} guardLegs(P, w, bob, 1); return P;`);
  for (let w = 0; w <= 1.4; w += 0.1) for (const bob of [-1, 0, 1]) {
    const P = run(w, bob), r = Math.PI / 180;
    for (const s of ['L', 'R']) { const a = P['thigh_' + s], down = 0.39 * Math.cos(a * r) + 0.37 * Math.cos((a + P['shin_' + s]) * r); assert.ok(Math.abs(0.76 + P.dz - down) < 0.03, `${s} w ${w.toFixed(1)}: ${(0.76 + P.dz - down).toFixed(3)}`); }
    if (w >= 1) assert.ok(P.dz < -0.05);
  }
});
