// A clumsy human in freefall: keys are on or off, every decision lands a quarter
// second late, and they only think in "go that way" and "stop". Counts how many
// hoops they make across a spread of reaction times, then the autopilot flies the canopy.
//   node flight-risk/tools/human-sky.mjs [mission-id]
import { MISSIONS } from '../js/missions.js';
import { Run } from '../js/sim.js';
import { autopilot } from '../js/auto.js';

const only = process.argv.find(a => MISSIONS.some(m => m.id === a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function human(run, delay, slack, seed) {
  const queue = [];
  let rnd = seed;
  const noise = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647 - .5);
  return () => {
    const c = run.craft;
    if (c.phase !== 'freefall') return autopilot(run);
    const ring = run.ring, t = run.target;
    const g = ring || t, h = c.y - run.groundAt(c.x, c.z)[0];
    let want = { roll: 0, pitch: 0, thrust: 0, ease: 0, action: h < 650 };
    const time = Math.max(3, (c.y - (ring ? ring.y : t.y + 600)) / Math.max(20, -c.vy));
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    const axis = (dx, dz, tilt) => {
      const need = ((g.x - c.x) * dx + (g.z - c.z) * dz) / time, have = c.vx * dx + c.vz * dz;
      const err = need - have + noise() * 3;
      if (err > slack && tilt < .45) return 1;
      if (err < -slack && tilt > -.45) return -1;
      if (Math.abs(err) < slack && Math.abs(tilt) > .05) return -Math.sign(tilt);
      return 0;
    };
    want.pitch = -axis(-sin, -cos, c.tiltForward);
    want.roll = axis(cos, -sin, c.tiltRight);
    queue.push(want);
    return queue.length > delay ? queue.shift() : { roll: 0, pitch: 0, thrust: 0, ease: 0, action: false };
  };
}

for (const m of MISSIONS) {
  if (m.craft !== 'skydiver' || (only && m.id !== only)) continue;
  let hoops = 0, total = 0, landed = 0, runs = 0, seconds = 0;
  for (const delay of [10, 15, 20]) for (const slack of [3, 5, 8]) for (const seed of [7, 99]) {
    const run = new Run(m), pilot = human(run, delay, slack, seed);
    let n = 0;
    while ((run.state === 'fly' || run.state === 'rollout') && n++ < 60 * 600) run.step(pilot());
    runs++;
    hoops += run.rings.filter(r => r.done).length; total += run.rings.length;
    if (run.result && !run.result.crashed) landed++;
    seconds += run.t;
  }
  console.log(`${m.id.padEnd(10)} hoops ${(100 * hoops / total).toFixed(0).padStart(3)}%  landed ${landed}/${runs}  avg ${(seconds / runs).toFixed(0)} s`);
}
