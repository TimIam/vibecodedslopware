// A group on the move, without a page: what tools/formation.test.mjs and tools/formation-report.mjs measure.
// before: true turns the formation off (js/formation.js FORM.on), which is how companions walked before there was one.
import { createGame } from '../js/game.js';
import { FORM } from '../js/formation.js';
import * as F from '../js/fight.js';
import * as W from '../js/world.js';
export const DT = 1 / 60, H = Math.hypot;
const CLS = ['mender', 'butcher', 'hexer', 'shoplifter', 'stocker'];

export async function group({ n = 5, cls = 'wrangler', zone = 'furrowfield', dungeon = null, before = false, seed = 11, calm = true, level = 12 } = {}) {
  FORM.on = !before;
  const G = createGame({ seed }); await G.start({ name: 'Walker', race: 'hearthfolk', cls, ruleset: 'pve' }); G.popup = null; G.char.level = level; G.rebuildHero();
  for (let i = 0; i < n; i++) G.party.push({ id: 'm' + i, name: 'Mate' + i, cls: CLS[i % 5], level });
  if (dungeon) G.enter('dungeon', { dungeon }); else G.enter('field', { zone });
  if (calm) quiet(G);
  return G;
}
/** Nothing in the world but the group: no monsters, and no guards to kill the one a test puts there. */
export const quiet = G => { for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; G.respawns = []; if (G.folk) G.folk.guards.length = 0; };
export const mates = G => G.world.ents.filter(e => e.kind === 'ally' && e.alive && !e.puppet);
export const pet = G => G.world.ents.find(e => e.isPet && e.ownerId === G.hero.id && e.alive && !e.stationary);
/** Put the hero, and everybody with them, at a spot. */
export function place(G, x, z, face = 0) { const h = G.hero; h.x = x; h.z = z; h.face = face; mates(G).concat(pet(G) || []).forEach((e, i) => { e.x = x - Math.sin(face) * 2 + (i % 3 - 1) * 0.7; e.z = z - Math.cos(face) * 2 - (i >> 1) * 0.5; e.nav = null; }); }
export const pairs = l => { let d = Infinity; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) d = Math.min(d, H(l[i].x - l[j].x, l[i].z - l[j].z)); return d; };

/** Run it for secs with keys(t) -> [dx, dz]; what it looked like, from `from` seconds on. */
export function drive(G, secs, keys = () => [0, 0], { from = 0, each = null, stop = null } = {}) {
  const S = { min: Infinity, sum: 0, n: 0, lead: Infinity, far: 0, moved: 0, shake: 0, stacked: 0, ms: 0 }, last = new Map();
  for (let t = 0; t < secs; t += DT) {
    [G.input.dx, G.input.dz] = keys(t); G.hero.hp = G.hero.maxHp; const t0 = performance.now(); G.step(DT); S.ms += performance.now() - t0; each?.(t);
    const l = mates(G), h = G.hero;
    if (t >= from) {
      const d = pairs(l); S.min = Math.min(S.min, d); S.sum += d; S.n++; if (d < 0.5) S.stacked++;
      for (const a of l) {
        S.lead = Math.min(S.lead, H(a.x - h.x, a.z - h.z)); S.far = Math.max(S.far, H(a.x - h.x, a.z - h.z));
        const p = last.get(a); if (p) { const vx = (a.x - p.x) / DT, vz = (a.z - p.z) / DT; S.moved += H(a.x - p.x, a.z - p.z); if (p.vx !== undefined) S.shake = Math.max(S.shake, H(vx - p.vx, vz - p.vz)); p.vx = vx; p.vz = vz; }
      }
    }
    for (const a of l) { const p = last.get(a) || {}; p.x = a.x; p.z = a.z; last.set(a, p); }
    if (stop?.()) break;
  }
  S.avg = S.sum / Math.max(1, S.n); S.stacked /= Math.max(1, S.n); return S;
}
/** Open ground in a field, away from the guards when from is 120 or so: [x, z] with r metres free around it. */
export function openSpot(G, r = 14, from = 0) {
  const ok = G.world.canWalk || G.world.canStand; let best = null;
  for (let k = 0; k < 4000; k++) { const a = k * 2.399963, d = from + Math.sqrt(k) * 3, x = Math.cos(a) * d, z = Math.sin(a) * d; let free = ok(x, z); for (let i = 0; free && i < 16; i++) { const q = i * Math.PI / 8; free = ok.clearLine(x, z, x + Math.cos(q) * r, z + Math.sin(q) * r); } if (free) { best = [x, z]; break; } }
  return best;
}
/** Fights of secs seconds with something that does not die, one per seed: what the hired help did a second, and how they stood. */
export async function fight({ before = false, seeds = 6, secs = 40, cls = 'bouncer' } = {}) {
  const R = { dmg: 0, heal: 0, taken: 0, by: {}, near: 0, stacked: 0, n: 0, reach: {}, walked: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const G = await group({ before, seed, cls }), [x, z] = openSpot(G, 14, 130); place(G, x, z - 9); drive(G, 1); const was = new Map();
    quiet(G); const m = F.makeMonster(G.world, W.creature('weevil_rat'), { x, z: z + 2, level: 12, dmgMult: 3 }); m.maxHp = m.hp = 1e9; m.speed = 0; G.attack(m);      // (it stands: nobody roots what the group is hitting, js/control.js, and here only the formation is measured)
    drive(G, secs, undefined, { each: t => {
      for (const e of G.world.fx) {
        const s = G.world.byId(e.src), o = G.world.byId(e.id);
        if (e.type === 'dmg' && s?.kind === 'ally') { R.dmg += e.amount; R.by[s.cls] = (R.by[s.cls] || 0) + e.amount; }
        if (e.type === 'dmg' && o && o.team === G.hero.team) R.taken += e.amount;
        if (e.type === 'heal' && s?.kind === 'ally') R.heal += e.amount;
      }
      if (t < 5) return; const l = mates(G), d = pairs(l); R.near += d; R.n++; if (d < 0.5) R.stacked++;
      for (const a of l) { const p = was.get(a); if (p) R.walked += H(a.x - p[0], a.z - p[1]); was.set(a, [a.x, a.z]); }
      for (const a of l) (R.reach[a.cls] ||= []).push(H(a.x - m.x, a.z - m.z));
    } });
    if (!m.alive) throw new Error('something else killed it');
  }
  const T = seeds * secs; R.dmg /= T; R.heal /= T; R.taken /= T; for (const k in R.by) R.by[k] /= T; R.near /= R.n; R.stacked /= R.n; R.walked /= seeds * (secs - 5) * 5;
  for (const k in R.reach) { const l = R.reach[k].sort((a, b) => a - b); R.reach[k] = l[l.length >> 1]; }
  return R;
}
