// What the siege endgame puts into the world (docs/SIEGE.md): the portals, the keeps with their doors and flags, the camp of a
// warband, and the Understock's rooms. The art is js/siege/art/*; this file says what stands where, when it is made and put away,
// and what the state (G.siege.state) does to it. Ground, moat, lava and the light of the wings are js/scenery.js's own.
//
//   const SV = createSiegeView({ THREE, scene, camera, G, landAt, env, RIG });
//   SV.build(zone, group)    after env.field(zone): group is the zone's group in the scene (any field zone: nothing to do in most)
//   SV.clear()               before that group goes
//   SV.sync(dt)              every frame
//
// Far things cost nothing: a keep is made when the hero comes within KEEP_IN metres of it, a room of the Understock within
// ROOM_IN, one a frame, and each is out of the picture beyond the haze. Everything that stands is a child of the group at its own
// x and z, so js/land-view.js lifts it onto its hill; what is merged from many walls is set to its height here.
// Whatever hides the hero is cut away round him (seeThrough in js/scenery-scatter.js), as trees and houses are.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeThrough } from '../scenery-scatter.js';
import * as Warm from '../warm.js';
import { WINGS, SIEGE_ZONES, PORTAL, DOORS, PLAYERS_FLAG, MONSTER_FLAG, DEFAULT_FLAG } from './data.js';
import { buildPortal } from './art/portal.js';
import { buildKeepWalls } from './art/keep-wall.js';
import { buildDoor } from './art/door.js';
import { buildFlag } from './art/flag.js';
import { buildDepths } from './art/depths.js';
import { buildRaidCamp } from './art/raid-camp.js';

const KEEP_IN = 330, KEEP_OUT = 420, ROOM_IN = 250, ROOM_NOW = 70, ROOM_OUT = 420;      // metres: made, made at once, put away again
const POLE = 9, FLAG_MOVES = 130;      // how tall a flag pole on a tower is; flags farther than this hang still
/** Whose flag flies over a keep. owner: G.siege.state.keeps[id].owner */
export const flagOf = owner => (!owner ? MONSTER_FLAG : owner.kind === 'players' ? PLAYERS_FLAG : owner.flag || DEFAULT_FLAG);

export function createSiegeView({ THREE, G, landAt = () => 0, env = null }) {
  let zone = null, group = null, keep = null, rooms = null, wing, time = 0, tick = 0;
  const things = new Set();      // everything made: { object, update?, dispose, x, z, see }
  const here = () => G.hero || { x: zone?.arrive?.[0] || 0, z: zone?.arrive?.[1] || 0 };
  const mats = (o, f) => o.traverse(m => { if (m.isMesh || m.isPoints || m.isLine) for (const k of [].concat(m.material)) f(k, m); });

  // art on stage. at: { x, z, rot, y }, or nothing for art that is in world metres already. see: how far off it is still drawn
  function add(art, at = null, { see = 260, cast = false, cut = true } = {}) {
    const o = art.object;
    if (at) { o.position.set(at.x, at.y || 0, at.z); o.rotation.y = at.rot || 0; } else o.userData.grounded = true;
    mats(o, (k, m) => { if (cut) seeThrough(k, undefined, true); if (m.isMesh && !k.isShaderMaterial && !k.isMeshBasicMaterial) { m.receiveShadow = true; m.castShadow = cast; } });
    const t = { ...art, object: o, x: at?.x, z: at?.z, see };
    group.add(o); Warm.add(o); things.add(t);
    return t;
  }
  function drop(t) { if (!t || !things.delete(t)) return; t.object.removeFromParent(); t.dispose?.(); }

  // ------------------------------------------------------------ a keep
  const element = () => SIEGE_ZONES.find(z => z.id === zone.id)?.element || 'fire';
  // One mesh for a quarter of the keep instead of one for every wall, as long as the art lets itself be joined. Each wall stands
  // on the lowest ground under it (its foot goes three metres down).
  function walls(plan) {
    const art = buildKeepWalls(THREE, { walls: plan.walls, element: element() }), list = art.object.userData.walls || [], first = list[0]?.mesh.material;
    const foot = b => { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); let y = Infinity; for (const u of [-1, 0, 1]) for (const v of [-1, 1]) y = Math.min(y, landAt(b.x + u * b.hw * c + v * b.hd * s, b.z - u * b.hw * s + v * b.hd * c)); return y; };
    for (const { box, mesh } of list) mesh.position.y += foot(box);
    const same = first && !Array.isArray(first) && list.every(({ mesh: { material: m } }) => m.type === first.type && !m.map && m.color?.equals(first.color));
    if (!same) return add(art, null, { see: 1e9, cast: true });
    const parts = new Map();
    for (const { box, mesh } of list) { mesh.updateMatrix(); const k = (box.x > plan.x) + '|' + (box.z > plan.z); (parts.get(k) || parts.set(k, []).get(k)).push(mesh.geometry.clone().applyMatrix4(mesh.matrix)); }
    const object = new THREE.Group(), geos = [];
    for (const gs of parts.values()) { const g = mergeGeometries(gs); gs.forEach(q => q.dispose()); if (!g) { geos.forEach(q => q.dispose()); return add(art, null, { see: 1e9, cast: true }); } geos.push(g); }
    const mat = first.clone(); for (const g of geos) object.add(new THREE.Mesh(g, mat));
    art.dispose();
    return add({ object, dispose() { geos.forEach(g => g.dispose()); mat.dispose(); } }, null, { see: 1e9, cast: true });
  }
  function raiseKeep() {
    const plan = zone.siege.keep, k = { own: [walls(plan)], doors: {}, flags: [], flagKey: '', hp: {} };
    for (const id of DOORS) { const d = plan.doors[id]; if (d) k.own.push(k.doors[id] = add(buildDoor(THREE, { hw: d.hw, hd: d.hd, h: d.h, element: element() }), d, { see: 1e9, cast: true })); }
    const flag = flagOf(state()?.owner); k.flagKey = JSON.stringify(flag);
    for (const f of plan.flags) k.flags.push(add(buildFlag(THREE, { flag, h: POLE }), { x: f.x, z: f.z, y: f.h, rot: plan.rot }, { see: 1e9 }));
    k.flags.push(add(buildFlag(THREE, { flag, h: 7 }), { ...plan.flag, rot: plan.rot }, { see: 1e9 }));      // the one in the hall: who stands by it takes the keep
    k.own.push(...k.flags); return k;
  }
  const state = () => G.siege?.state?.keeps?.[zone?.id] || null;
  function syncKeep(h) {
    const plan = zone.siege.keep, d = Math.hypot(h.x - plan.x, h.z - plan.z) - plan.r, st = state();
    if (!keep && d < KEEP_IN) keep = raiseKeep(); else if (keep && d > KEEP_OUT) { keep.own.forEach(drop); keep = null; }
    if (keep && st) {
      for (const id of DOORS) { const q = st.doors?.[id]; if (!q || !keep.doors[id]) continue; const f = q.hp <= 0 ? 0 : Math.max(0.05, Math.ceil(q.hp / q.max * 20) / 20); if (keep.hp[id] !== f) { keep.hp[id] = f; keep.doors[id].setHealth(f); } }      // twenty steps are enough to see it break
      const flag = flagOf(st.owner), key = JSON.stringify(flag); if (key !== keep.flagKey) { keep.flagKey = key; for (const f of keep.flags) f.setFlag(flag); }
    }
  }
  let camp = null;
  function syncCamp(h) {      // the tents stand from the warning until the raid is over
    const r = zone.siege.raid, on = !!(r && state()?.raid), near = r && Math.hypot(h.x - r.spawn[0], h.z - r.spawn[1]) < KEEP_IN;
    if (on && near && !camp) { const [x, z] = r.spawn, to = r.path?.[1] || [0, 0]; camp = add(buildRaidCamp(THREE, { element: element() }), { x, z, rot: Math.atan2(to[0] - x, to[1] - z) }, { cast: true }); }
    else if (camp && !on) { drop(camp); camp = null; }
  }

  // ------------------------------------------------------------ the Understock
  // Cut into its rooms: each with the walls nearest to it, the lintels over its mouths and the halls that start there.
  function planRooms() {
    const S = zone.siege, off = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
    const list = S.rooms.map(room => { const b = room.b || [room.x - room.r, room.z - room.r, room.x + room.r, room.z + room.r]; return { room, b: [...b], near: b, walls: [], lintels: [], halls: [], art: null }; });
    const by = (x, z, w) => list.reduce((m, p) => { const d = off(p.near, x, z) + (p.room.wing === w ? 0 : 1); return d < m[1] ? [p, d] : m; }, [list[0], Infinity])[0];
    const grow = (p, x, z, r) => { p.b[0] = Math.min(p.b[0], x - r); p.b[1] = Math.min(p.b[1], z - r); p.b[2] = Math.max(p.b[2], x + r); p.b[3] = Math.max(p.b[3], z + r); };
    for (const k of ['walls', 'lintels']) for (const w of S[k] || []) { const p = by(w.x, w.z, w.wing); p[k].push(w); grow(p, w.x, w.z, Math.hypot(w.hw, w.hd)); }
    for (const h of S.halls || []) { const p = list.find(q => q.room.id === h.from) || list[0]; p.halls.push(h); for (const [x, z] of h.pts) grow(p, x, z, h.w / 2); }
    return list.map(p => ({ ...p, off: (x, z) => off(p.b, x, z) }));
  }
  function raiseRoom(p) {
    return [add(buildDepths(THREE, { walls: p.walls, lintels: p.lintels, rooms: [p.room], halls: p.halls }), null, { see: 1e9 })];
  }
  function syncRooms(h, all = 1) {
    const fog = 300; let made = 0;
    for (const p of rooms) p.d = p.off(h.x, h.z);
    for (const p of [...rooms].sort((a, b) => a.d - b.d)) {
      if (!p.art && p.d < ROOM_IN && (p.d < ROOM_NOW || made < all)) { p.art = raiseRoom(p); made++; }
      else if (p.art && p.d > ROOM_OUT) { p.art.forEach(drop); p.art = null; }
      if (p.art) for (const t of p.art) t.object.visible = p.d < fog;
    }
  }
  function syncWing(h, secs) {
    const w = zone.siege.wingAt?.(h.x, h.z) || wing; if (w === wing) return;      // in a wall, or over a pit: the last one's
    wing = w; env?.mood?.(WINGS[w]?.look || null, secs);
  }

  // ------------------------------------------------------------
  function clear() { for (const t of [...things]) drop(t); zone = group = keep = rooms = camp = null; wing = undefined; }
  return {
    build(Zn, into) {
      clear(); if (!Zn || !into) return; zone = Zn; group = into; tick = 0;
      const S = Zn.siege, gate = S?.portal || (Zn.id === PORTAL.zone ? Zn.siegePortal || G.siege?.portal || null : null);
      if (gate) add(buildPortal(THREE, { size: 14 }), gate, { cast: true });
      if (!S) return;
      const h = here();
      if (S.rooms) { rooms = planRooms(); syncRooms(h, 0); syncWing(h, 0.01); }
      if (S.keep) syncKeep(h);
      if (S.raid) syncCamp(h);
    },
    clear,
    sync(dt) {
      if (!group || !things.size && !zone.siege) return;
      time += dt; const h = here(), n = tick++;
      if (rooms) { if (n % 4 === 0) syncRooms(h); if (n % 10 === 0) syncWing(h, 2.5); }
      if (zone.siege?.keep && n % 10 === 0) { syncKeep(h); syncCamp(h); }
      let i = 0;
      for (const t of things) {
        const d = t.x === undefined ? 0 : Math.hypot(t.x - h.x, t.z - h.z); if (t.see < 1e9) t.object.visible = d < t.see;
        if (!t.update || !t.object.visible || t.setFlag && (d > FLAG_MOVES || (n + i++) % 2)) continue;      // the cloths take turns
        t.update(time);
      }
    },
    /** For tools: what stands. */
    stats: () => ({ things: things.size, keep: !!keep, rooms: rooms?.filter(p => p.art).length || 0, wing, camp: !!camp }),
  };
}
