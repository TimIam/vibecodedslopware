// Aisle of the Damned: draws js/townsfolk.js. Only the townsfolk and guards near the camera get a model (streamed by
// distance, nearest first, at most MAX at once); a model that walks out of range goes back to a pool by model and
// race and comes out again for the next one, so walking round town makes no new skeletons. js/chars.js poses them
// from how they move (walk cycle, idle business, the guard's swing).
import { spawn, release } from './models.js';

const NEAR = 34, FAR = 40, MAX = 24;     // show within NEAR of the focus (about the screen: character meshes are never frustum culled), hide past FAR

export function createFolkView({ scene, heightAt = () => 0 }) {
  const shown = new Map();   // sim id -> Object3D
  const pool = new Map();    // 'model|race' -> [Object3D]
  let simRef = null;
  const keyOf = a => a.model + '|' + a.race;
  function take(a) {
    const list = pool.get(keyOf(a));
    const o = list?.pop() || spawn(a.model, { race: a.race });
    o.userData.folk = a.id; o.userData.outfit = a.outfit; o.scale.setScalar(a.size || 1);
    o.userData.ent = a.kind === 'guard' ? a : null;     // chars.js reads swing from it (the guard's blow)
    o.position.set(a.x, heightAt(a.x, a.z), a.z); o.rotation.y = a.face;
    scene.add(o);
    return o;
  }
  function put(id) {
    const o = shown.get(id); if (!o) return;
    scene.remove(o); shown.delete(id);
    const k = o.userData.model + '|' + o.userData.race;
    (pool.get(k) || pool.set(k, []).get(k)).push(o);
  }
  function clear() {
    for (const id of [...shown.keys()]) put(id);
    for (const list of pool.values()) for (const o of list) release(o);
    pool.clear(); simRef = null;
  }
  // sim: the townsfolk sim (or null), focus: { x, z } (the hero), dt: seconds.
  function sync(sim, focus, dt) {
    if (sim !== simRef) { clear(); simRef = sim; }
    if (!sim || !focus) return;
    const want = [];
    for (const a of sim.walkers) if (!a.hidden) { const d = Math.hypot(a.x - focus.x, a.z - focus.z); if (d < (shown.has(a.id) ? FAR : NEAR)) want.push([d, a]); }
    for (const a of sim.guards) { const d = Math.hypot(a.x - focus.x, a.z - focus.z); if (d < (shown.has(a.id) ? FAR : NEAR)) want.push([d, a]); }
    want.sort((p, q) => p[0] - q[0]);
    const keep = new Set();
    for (let i = 0; i < want.length && i < MAX; i++) keep.add(want[i][1].id);
    for (const id of [...shown.keys()]) if (!keep.has(id)) put(id);
    for (const [, a] of want) {
      if (!keep.has(a.id)) continue;
      let o = shown.get(a.id);
      if (!o) { o = take(a); o.userData.race = a.race; shown.set(a.id, o); }
      o.position.x = a.x; o.position.z = a.z; o.position.y = heightAt(a.x, a.z);
      let dy = a.face - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      o.rotation.y += dy * Math.min(1, dt * 8);
      o.userData.update?.(dt);
    }
  }
  // who is saying something on screen: [{ id, text, x, z, obj }]
  function barks() {
    const out = [];
    if (!simRef) return out;
    for (const a of simRef.all()) if (a.say && shown.has(a.id)) out.push({ id: a.id, text: a.say.text, x: a.x, z: a.z, obj: shown.get(a.id) });
    return out;
  }
  const stats = () => ({ shown: shown.size, pooled: [...pool.values()].reduce((n, l) => n + l.length, 0), walkers: simRef?.walkers.length || 0, guards: simRef?.guards.length || 0 });
  return { sync, clear, barks, stats, objOf: id => shown.get(id) };
}
