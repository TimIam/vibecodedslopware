#!/usr/bin/env node
// How near each other a group's computer-run members come, with the formation (js/formation.js) and without it.
//   node aisle-of-the-damned/tools/formation-report.mjs
import { group, drive, place, openSpot, fight } from './formation-lab.mjs';
const T = {
  'running straight': t => [0, 1],
  'quick turns': t => [[0, 1], [1, 0], [0, -1], [-1, 0]][Math.floor(t / 1.2) % 4],
  circling: t => [Math.sin(t * 1.2), Math.cos(t * 1.2)],
  'back and forth': t => [Math.floor(t / 1.5) % 2 ? -1 : 1, 0],
  'run then stop': t => (t < 2 ? [1, 0] : [0, 0]),
  standing: () => [0, 0],
};
for (const [name, keys] of Object.entries(T)) for (const before of [true, false]) {
  const G = await group({ before }), [x, z] = openSpot(G, 16); place(G, x, z - (name === 'running straight' ? 12 : 0));
  const S = drive(G, name === 'running straight' ? 4.5 : 9, keys, { from: name === 'standing' || name === 'run then stop' ? 4 : 1.5 });
  console.log(`${before ? name.padEnd(18) : ''.padEnd(18)}${before ? 'before' : 'after '}  nearest ${S.min.toFixed(2)}  usual nearest ${S.avg.toFixed(2)}  under 0.5 m ${(S.stacked * 100).toFixed(0).padStart(3)}%  to you ${S.lead.toFixed(2)}-${S.far.toFixed(1)}  sharpest change ${S.shake.toFixed(1)} m/s  moved ${S.moved.toFixed(1)}`);
}
for (const cls of ['bouncer', 'hexer']) for (const before of [true, false]) {
  const R = await fight({ before, cls, seeds: 10 }), f = o => Object.entries(o).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ');
  console.log(`fight (${cls}) ${before ? 'before' : 'after '}  damage/s ${R.dmg.toFixed(1)}  healing/s ${R.heal.toFixed(1)}  taken/s ${R.taken.toFixed(1)}  usual nearest ${R.near.toFixed(2)}  under 0.5 m ${(R.stacked * 100).toFixed(0)}%  each walks ${R.walked.toFixed(2)} m/s\n    damage/s: ${f(R.by)}\n    metres from it: ${f(R.reach)}`);
}
process.exit(0);
