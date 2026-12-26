// Aisle of the Damned: what you gather in the wild (docs/FARMING.md): the names and colours of every kind of node, and the
// act of felling a tree. No DOM, no three.js: js/zone.js places the nodes, js/game.js gathers, js/wild-view.js draws.
//
//   wildName(kind, mat)          what a tree, a patch or a fruit tree is called
//   nodeLabel(n, prof)           what it says over a node, and what you still have to learn for it
//   NODE_LOOK[kind]              { dot: on the minimap, ring, glint, wide: its ring on the ground (js/vfx.js) }
//   createChop(G, { ... })       felling: four swings and it is down. While it lasts:
//       G.hero.chopping = { node, t (seconds so far), swing (how many blows have landed, 0..4), k (0..1 of the whole), secs, hits }
//       G.fx  { type: 'chop', id, tier, k, x, z }   each blow as it lands, k 0..3; id the node's
//             { type: 'fell', id, tier, x, z }      the last one, and the tree goes over (its wood is in the bag by then)
//             { type: 'chopstop', id, x, z }        you let it be
import { MATERIALS, PROFESSIONS, gatherSkill } from './items.js';

export const CHOP = { secs: 2.5, hits: [0.45, 1.1, 1.75, 2.4], reach: 3.2, near: 0.9, stand: 1.6, slip: 0.35 };      // reach: E works from here; near..stand: how far from the trunk the axe is swung; slip: metres you may be pushed before you lose your place

// The species of the lumber trees, as js/tree-models.js builds them: a wood tier each
export const LUMBER = { crate_pine: 'Scots Pine', mossbark: 'Mossy Linden', boneash_wood: 'Ash Tree', ember_oak: 'Red Oak', lanternwood: 'Golden Birch' };

export function wildName(kind, mat) {
  if (kind === 'tree') return LUMBER[mat] || 'Tree';
  const name = MATERIALS[mat]?.name || mat;
  return kind === 'crop' ? 'Wild ' + name : `Wild ${name.split(' ').at(-1)} Tree`;
}

export const NODE_LOOK = {
  herb: { dot: '#5fd06a', ring: 0x9cff7a, glint: 0xe4ffb0, wide: 1.7 },
  ore: { dot: '#c0c8d8', ring: 0xc8e4ff, glint: 0xe8f6ff, wide: 1.7 },
  mushroom: { dot: '#c890ff', ring: 0xc890ff, glint: 0xc890ff, wide: 2.3 },
  tree: { dot: '#c98a4a', ring: 0xffb45e, glint: 0xffdca0, wide: 2.9 },
  crop: { dot: '#e8d24a', ring: 0xffe25e, glint: 0xfff2a8, wide: 2.2 },
  fruit: { dot: '#ff8a5c', ring: 0xff9a78, glint: 0xffd0b8, wide: 2.9 },
};
const DEED = { tree: ['Felled', 'fell it'], crop: ['Picked', 'pick it'], fruit: ['Picked', 'pick it'], herb: ['Picked', 'pick it'], ore: ['Mined', 'mine it'] };
export const didWhat = n => (MATERIALS[n.mat]?.use === 'root' ? 'Dug up' : (DEED[n.kind] || DEED.ore)[0]);
const profName = id => PROFESSIONS[id]?.name || id;

/** prof: the character's professions { known: [...], secondary: { id: skill } } */
export function nodeLabel(n, prof) {
  if (n.kind === 'mushroom') return `${n.name} (anyone can pick)`;
  const name = n.kind === 'tree' ? `${n.name}: ${MATERIALS[n.mat].name}` : n.name;      // a tree says what it is, and what wood it gives
  if (prof && !prof.known.includes(n.prof)) return `${name} (learn ${profName(n.prof)} to ${(DEED[n.kind] || DEED.ore)[1]})`;
  return `${name} (${n.prof}${gatherSkill(n.tier) ? ' ' + gatherSkill(n.tier) : ''})`;
}
/** Why this one is beyond you, or null. */
export function beyondYou(n, prof) {
  if (!prof.known.includes(n.prof)) return `Learn ${profName(n.prof)} first (it is free: the craft window teaches it).`;
  const req = gatherSkill(n.tier);
  return (prof.secondary[n.prof] || 0) < req ? `${n.name} needs ${profName(n.prof)} ${req}.` : null;
}

// say(msg, kind), stunned() -> bool, finish(node) gives the wood
export function createChop(G, { say, stunned, finish }) {
  let c = null;                      // { hero, zone, x, z, taken, swing, at }
  const tell = (type, n, more) => G.fx.push({ type, id: n.id, tier: n.tier, x: n.x, z: n.z, ...more, t: G.time });
  const free = h => h.alive && !h.casting && !G.fishing && !G.eating && !G.pvp?.active && !G.riding?.() && !G.rideState?.() && !h.swimming && !stunned();
  function stop(word = null) {
    const h = c?.hero, job = h?.chopping;
    if (!c) return false;
    c = null; h.chopping = null;
    if (job) tell('chopstop', job.node);
    if (word) say(word, 'warn');
    return true;
  }
  const tooFar = (n, h) => Math.hypot(n.x - h.x, n.z - h.z) > CHOP.reach;
  // Up to the trunk (or a step back off it) by the ordinary walk, and then the swing: G.pending asks again on arrival.
  let walked = null;
  function stepUp(n, h, d) {
    if (d >= CHOP.near && d <= CHOP.stand + 0.1) return false;
    if (walked?.n === n && G.time - walked.at < 3 && !G.moveTo) return false;      // been there, and something is in the way: swing from here
    if (G.pending?.interact === n.id && G.moveTo) return true;                     // on the way (the key held down)
    const a = d > 0.05 ? Math.atan2(h.x - n.x, h.z - n.z) : h.face + Math.PI, r = (CHOP.near + CHOP.stand) / 2, to = { x: n.x + Math.sin(a) * r, z: n.z + Math.cos(a) * r };
    if (G.world.canStand && !G.world.canStand(to.x, to.z)) return false;
    walked = { n, at: G.time }; G.moveTo = { ...to, range: 0.2 }; G.pending = { interact: n.id };
    return true;
  }
  function start(n) {
    const h = G.hero, no = (reason, msg) => { if (msg) say(msg, 'warn'); return { ok: false, reason }; };
    if (!h?.alive) return no('dead');
    if (c && h.chopping?.node === n) return { ok: true, chopping: true };      // the key held down
    const why = beyondYou(n, G.char.prof); if (why) return no(why, why);
    if (tooFar(n, h)) return no('range', 'Stand by the tree to fell it.');
    const d = Math.hypot(n.x - h.x, n.z - h.z);
    if (G.input.dx || G.input.dz) return no('moving', 'Stand still to fell a tree.');
    G.leaveTrolley?.();
    G.stopFishing?.(null); G.stopEating?.('felling');
    if (!free(h)) return no('busy', 'You can\'t do that right now.');
    stop();
    if (stepUp(n, h, d)) return { ok: true, walking: true };
    walked = null; G.moveTo = null; G.pending = null;
    c = { hero: h, zone: G.zone, x: h.x, z: h.z, taken: h.stats.dmgTaken, swing: h.swing || 0, at: G.time };
    h.chopping = { node: n, t: 0, swing: 0, k: 0, secs: CHOP.secs, hits: CHOP.hits };
    h.face = Math.atan2(n.x - h.x, n.z - h.z);
    return { ok: true, chopping: true };
  }
  function step() {
    if (!c) return;
    const h = G.hero, job = c.hero.chopping;
    if (h !== c.hero || G.mode !== 'field' || G.zone !== c.zone || !job) return stop();
    if (h.stats.dmgTaken > c.taken) return stop('You are hit and lose your swing.');
    const struck = (h.swing || 0) > c.swing; c.swing = h.swing || 0;      // a blow of your own at somebody: the tree can wait
    if (struck || !free(h) || G.moveTo || G.input.dx || G.input.dz || Math.hypot(h.x - c.x, h.z - c.z) > CHOP.slip || !G.nodeReady(job.node)) return stop();
    const n = job.node;
    h.face = Math.atan2(n.x - h.x, n.z - h.z);
    job.t = G.time - c.at; job.k = Math.min(1, job.t / CHOP.secs);
    while (job.swing < CHOP.hits.length && job.t >= CHOP.hits[job.swing]) tell('chop', n, { k: job.swing++ });
    if (job.t < CHOP.secs) return;
    c = null; h.chopping = null;
    finish(n); tell('fell', n);
  }
  return { start, stop, step, get on() { return !!c; } };
}
