// One Herd per species, built the first time a location asks for it and kept for the session.
import { Herd } from './lifeKit.js';
import { flyers, perchers } from './lifeBirdModels.js';
import * as M from './lifeSeaModels.js';
import * as A from './lifePose.js';

const DEF = {
  gullFly: [() => flyers.gull(), 14, false], frigateFly: [() => flyers.frigate(), 5, false], puffinFly: [() => flyers.puffin(), 14, false], heronFly: [() => flyers.heron(), 2, false], egretFly: [() => flyers.egret(), 4, false],
  gull: [() => perchers.gull(), 12], puffin: [() => perchers.puffin(), 16], heron: [() => perchers.heron(), 2], egret: [() => perchers.egret(), 4],
  dolphin: [M.dolphin, 6, false], whale: [M.whale, 2, false], seal: [M.seal, 8], turtle: [M.turtle, 3], ray: [M.ray, 3], gator: [M.gator, 2, false],
  crabGhost: [() => M.crab(M.CRABS.ghost), 16], crabMangrove: [() => M.crab(M.CRABS.mangrove), 16], crabLava: [() => M.crab(M.CRABS.lava), 18], crabShore: [() => M.crab(M.CRABS.shore), 12],
  sulphur: [() => M.butterfly(M.BUTTERFLIES.sulphur), 12, false], morpho: [() => M.butterfly(M.BUTTERFLIES.morpho), 10, false], zebra: [() => M.butterfly(M.BUTTERFLIES.zebra), 10, false], moth: [() => M.butterfly(M.BUTTERFLIES.moth, true), 48, false],
  dragonfly: [M.dragonfly, 10, false], minnow: [() => M.minnow(), 160, false], minnowDark: [() => M.minnow({ back: [0.03, 0.05, 0.06], side: [0.22, 0.26, 0.28] }), 160, false],
};
const REACH = { crabGhost: 32, crabMangrove: 32, crabLava: 36, crabShore: 32, sulphur: 26, morpho: 28, zebra: 26, moth: 20, dragonfly: 20, minnow: 45, minnowDark: 45, puffin: 75, gull: 85 };
const NOMIRROR = new Set(['gull', 'gullFly', 'puffin', 'puffinFly', 'crabGhost', 'crabMangrove', 'crabLava', 'crabShore', 'sulphur', 'morpho', 'zebra', 'moth', 'dragonfly', 'minnow', 'minnowDark', 'turtle', 'ray']);
const cache = new Map();
export function herd(name) {
  if (!cache.has(name)) { const [make, max, shadow = true] = DEF[name], { geometry, bones } = make(); cache.set(name, new Herd(geometry, bones, max, { shadow, reach: REACH[name], mirrored: !NOMIRROR.has(name) })); }
  return cache.get(name);
}
// studio poses
export function zoo(name) {
  const h = herd(name), bird = name.endsWith('Fly') ? name.slice(0, -3) : null, crab = name.startsWith('crab');
  const size = { gullFly: 0.8, frigateFly: 1.3, puffinFly: 0.38, heronFly: 1.1, egretFly: 1.1, gull: 0.3, puffin: 0.2, heron: 0.75, egret: 0.75, dolphin: 1.3, whale: 7.5, seal: 0.95, turtle: 1, ray: 1.2, gator: 1.9, dragonfly: 0.06, minnow: 0.55, minnowDark: 0.55 }[name] || (crab ? 0.11 : 0.055);
  const y = bird ? 0.5 : { dolphin: 0.6, whale: 3, turtle: 0.5, ray: 0.5, gator: 0.4, minnow: 0.3, minnowDark: 0.3, dragonfly: 0.03 }[name] ?? (crab || ['gull', 'puffin', 'heron', 'egret', 'seal'].includes(name) ? 0 : 0.02);
  const pose = (h, t, x) => {
    if (bird) A.flyer(h, bird === 'egret' ? 'heron' : bird, { ph: t * 6.283, flap: t === 0 ? 0 : 1 });
    else if (['gull', 'puffin', 'heron', 'egret'].includes(name)) A.percher(h, { yaw: t * 0.8 });
    else if (name === 'dolphin' || name === 'whale') A.cetacean(h, { ph: t * 6.283 }); else if (name === 'seal') A.sealLying(h, { lift: t, yaw: t * 0.6 });
    else if (name === 'turtle') A.turtleSwim(h, { ph: t * 6.283 }); else if (name === 'ray') A.raySwim(h, { ph: t * 6.283 }); else if (name === 'gator') A.gatorSwim(h, { ph: t * 6.283 });
    else if (crab) A.crabWalk(h, { gait: t, amp: t ? 1 : 0, claw: 0 }); else if (name.startsWith('minnow')) A.minnowSwim(h, t * 6.283, 1); else A.wings2(h, 0.25 + t * 0.6);
    h.put(x, y, 0);
  };
  return { herd: h, size, pose, cy: y + ({ gull: 0.18, puffin: 0.14, heron: 0.55, egret: 0.55, seal: 0.2 }[name] ?? (crab ? 0.035 : 0)) };
}
