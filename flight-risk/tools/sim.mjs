// Flies every test with the autopilot and prints the score card.
//   node flight-risk/tools/sim.mjs [mission-id] [--trace]
import { MISSIONS, rate } from '../js/missions.js';
import { Run, fmtTime } from '../js/sim.js';
import { autopilot } from '../js/auto.js';

const only = process.argv.find(a => !a.startsWith('-') && MISSIONS.some(m => m.id === a));
const trace = process.argv.includes('--trace');
let fails = 0;
for (const m of MISSIONS) {
  if (only && m.id !== only) continue;
  const run = new Run(m);
  let n = 0;
  while ((run.state === 'fly' || run.state === 'rollout') && n++ < 60 * 600) {
    run.step(autopilot(run));
    if (trace && n % 60 === 0) {
      const c = run.craft;
      console.log(`${run.t.toFixed(0).padStart(4)}s ${c.phase ?? ''} pos ${c.x.toFixed(0)},${c.y.toFixed(0)},${c.z.toFixed(0)} agl ${(c.y - run.groundAt(c.x, c.z)[0]).toFixed(0)} v ${c.v.toFixed(1)} vy ${c.vy.toFixed(1)} g ${(c.gamma ?? 0).toFixed(2)} thr ${(c.throttle ?? 0).toFixed(2)} fuel ${(c.fuel ?? 0).toFixed(0)} rings ${run.rings.filter(r => r.done).length}/${run.rings.length} pads ${run.pads.filter(p => p.done).length}`);
    }
  }
  const r = run.result || { total: 0, reason: 'timeout (sim)' };
  const [, word] = rate(r.total);
  if (r.total < 55) fails++;
  console.log(`${m.id.padEnd(12)} ${String(r.total).padStart(3)} ${word.padEnd(5)} ${fmtTime(run.t)}  ${r.reason || r.parts.map(p => `${p[0]} ${p[1]} ${p[2]}/${p[3]}`).join(' · ')}`);
}
process.exit(fails ? 1 : 0);
