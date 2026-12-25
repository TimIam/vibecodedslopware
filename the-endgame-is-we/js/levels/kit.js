// The Endgame is We: what the ten levels share. Waves of heroes, heart plates that need the pair of you, the gates they
// open, and the prop kinds that are new in this game. No DOM, and nothing random but g.rng (see world.js).
import * as P from '../props.js';
import { gap, living, nearBoss } from '../pair.js';
import farms from '/the-endgame-is-me/js/levels/farms.js';
import forest, { scatter } from '/the-endgame-is-me/js/levels/forest.js';
import village from '/the-endgame-is-me/js/levels/village.js';
import city from '/the-endgame-is-me/js/levels/city.js';

export { scatter };
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const hyp = Math.hypot;

const SMALL = { flammable: true, burnTime: 3, spread: 0.35 };
// props the first game has (trees, crops, houses, stalls, tents) and the ones it does not
export const kinds = {
  ...forest.kinds, ...farms.kinds, ...village.kinds, ...city.kinds,
  we_table: { ...SMALL, w: 14, h: 8, slow: 0.35, slowR: 8, leaves: '#f0e6d8', value: { pts: 90, venge: 0.05, chaos: 0.7 } },
  we_chair: { ...SMALL, r: 1.6, leaves: '#c9a06a', value: { pts: 15, venge: 0.008, chaos: 0.07 } },
  we_pew: { ...SMALL, w: 22, h: 4, slow: 0.3, slowR: 6, leaves: '#8a5a36', value: { pts: 40, venge: 0.02, chaos: 0.3 } },
  we_cake: { r: 5, hp: 260, solid: true, leaves: '#fff1f4', value: { pts: 2500, venge: 0.5, chaos: 4 } },
  we_arch: { ...SMALL, w: 22, h: 4, burnTime: 5, leaves: '#ff9ac0', value: { pts: 400, venge: 0.2, chaos: 2 } },
  we_picnic: { ...SMALL, w: 13, h: 9, leaves: '#d8473a', value: { pts: 60, venge: 0.04, chaos: 0.6 } },
  we_snowman: { r: 3, hp: 1, leaves: '#eef6ff', value: { pts: 75, venge: 0.04, chaos: 0.3 } },
  we_rock: { r: 7, hp: 1e9, solid: true, value: { pts: 0, venge: 0, chaos: 0 }, onHit: () => true },
  we_column: { r: 4, hp: 420, solid: true, leaves: '#d8d4c8', value: { pts: 300, venge: 0.12, chaos: 1 } },
  we_banner: { ...SMALL, r: 1.5, leaves: '#a63a5a', value: { pts: 35, venge: 0.02, chaos: 0.2 } },
  we_brazier: { r: 4, hp: 1e9, solid: true, value: { pts: 0, venge: 0, chaos: 0 }, onHit: () => true },
  we_lighthouse: { r: 17, hp: 1e9, solid: true, value: { pts: 0, venge: 0, chaos: 0 }, onHit: () => true },
  // opened by its plates, never by force (it just rings)
  we_gate: { w: 10, h: 20, hp: 1e9, solid: true, value: { pts: 0, venge: 0, chaos: 0 }, onHit: g => { g.gateRing = g.t; return true; } },
  we_cage: { r: 15, hp: 1e9, solid: false, value: { pts: 0, venge: 0, chaos: 0 }, onHit: () => true },
};
export const critters = { ...farms.critters, ...village.critters, ...city.critters };
export const adds = { ...farms.adds };

// ------------------------------------------------------------------------------------------------ heroes, in waves

// list: [ (g, api) => {...}, … ]. The next comes when the last is finished (or has been fighting for `limit` seconds)
export function waves(g, dt, api, list, limit = 70) {
  const s = g.map.waves ||= { i: -1, t: 0, rest: 3 };
  s.t += dt;
  const up = g.parties.some(p => !p.done && !p.fleeing && p.units.some(u => !u.dead && !u.gone));
  if (s.i >= list.length - 1) return !up && s.t > 3;
  if (up && s.t < limit) { s.rest = 1.6; return false; }
  s.rest -= dt;
  if (s.rest > 0) return false;
  s.i++; s.t = 0; s.rest = 2.4;
  list[s.i](g, api);
  return false;
}
export const wavesLeft = (g, n) => Math.max(0, n - 1 - (g.map.waves?.i ?? -1));

// ------------------------------------------------------------------------------------------------ heart plates

// { a: {x, y}, b: {x, y}, gate: prop ids, any }. Pressed while one boss stands on each. With `one` a single plate
// (a: only) opens it for the other
export function plates(g, dt, api) {
  for (const q of g.map.plates || []) {
    if (q.open) continue;
    const on = p => p && g.kits.findIndex(k => !k.boss.dead && hyp(k.boss.x - p.x, k.boss.y - p.y) < 13);
    const A = on(q.a), B = q.b ? on(q.b) : A;
    q.la = A >= 0; q.lb = q.b ? B >= 0 : false;
    const ok = q.b ? A >= 0 && B >= 0 && A !== B : A >= 0;
    q.t = clamp((q.t || 0) + (ok ? dt / 0.9 : -dt / 0.5), 0, 1);
    if (q.t < 1) continue;
    q.open = true;
    for (const p of g.props) if (p.gate === q.id) { p.state = 'gone'; p.openT = g.t; g.propsDirty = true; for (let i = 0; i < 18; i++) { const a = g.rng() * TAU; api.part(g, p.x, p.y - 5, Math.cos(a) * 34, Math.sin(a) * 34 - 8, 0.8, '#ff7ab8'); } }
    g.shake = Math.max(g.shake, 0.3); g.love = Math.min(1, g.love + (q.b ? 0.12 : 0.05));
    api.sound(g, 'collapse'); g.events.push('gate');
    api.text(g, q.a.x, q.a.y - 14, q.b ? 'TOGETHER' : 'GO, MY LOVE', 'pink', 1.4);
    q.then?.(g, api);
  }
}
// a wall of gate pieces across x at the column, from y0 to y1
export function gateAt(g, id, x, y0, y1) {
  const n = Math.max(1, Math.round((y1 - y0) / 20)), step = (y1 - y0) / n;
  for (let i = 0; i < n; i++) P.addProp(g, 'we_gate', x, y0 + step * (i + 0.5), { gate: id, h: step });
}
// both of them near a spot
export const bothNear = (g, x, y, r) => living(g).length === 2 && g.kits.every(k => hyp(k.boss.x - x, k.boss.y - y) < r);
export const anyNear = (g, x, y, r) => g.kits.some(k => !k.boss.dead && hyp(k.boss.x - x, k.boss.y - y) < r);
export { gap, living, nearBoss, P };

// where an AI partner (and the arrows at the edge of the screen) should be heading, if a level has somewhere to be
export function plateGoal(g, who) {
  const q = (g.map.plates || []).find(q => !q.open && (!q.after || q.after(g)));
  if (!q) return null;
  if (!q.b) return q.for == null || q.for === who ? q.a : null;
  const me = g.kits[who].boss, you = g.kits[1 - who].boss;
  const straight = hyp(me.x - q.a.x, me.y - q.a.y) + hyp(you.x - q.b.x, you.y - q.b.y), crossed = hyp(me.x - q.b.x, me.y - q.b.y) + hyp(you.x - q.a.x, you.y - q.a.y);
  if (hyp(you.x - q.a.x, you.y - q.a.y) < 16) return q.b;
  if (hyp(you.x - q.b.x, you.y - q.b.y) < 16) return q.a;
  return straight <= crossed ? q.a : q.b;
}
// a garrison with its own list of classes
export const post = (api, g, x, y, comp, o = {}) => api.garrison(g, { x, y, comp, size: comp.length > 6 ? 25 : 5, guard: o.guard || 70, power: o.power, pets: o.pets });
