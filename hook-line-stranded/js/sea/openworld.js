// The phase 2 location: your vessel in the middle of a small ocean, five islands on the rim, landmarks and fishing
// grounds between them. During an island-to-island voyage the same location id is used for the crossing instead.
import * as THREE from 'three';
import { GROUNDS, ISLES, LANDMARKS, topSpeed } from './sea-data.js';
import { createIsle, createLandmark } from './sea-isles.js';
import { createFlock } from './sea-fx.js';
import { createSalvage } from './salvage.js';
import { createVessel } from './sea-vessel.js';
import { buildVoyage } from './voyage.js';

export async function build(ctx) {
  const sea = ctx.sea;
  if (sea.voyage) return buildVoyage(ctx, sea.voyage);
  const d = ctx.state.data, group = new THREE.Group(); d.boat ||= 'raft';
  const isles = ISLES.map(i => createIsle(ctx, i.id, { x: i.x, z: i.z, yaw: Math.atan2(-i.x, -i.z) })), marks = LANDMARKS.map(l => createLandmark(ctx, l.kind, l));
  for (const o of [...isles, ...marks]) group.add(o.group);
  const at = d.flags.seaPos || { x: 0, z: 0, yaw: 0.12 };
  const vessel = await createVessel(ctx, d.boat, { modules: d.modules, speed: topSpeed(d), ...at }); group.add(vessel.root);
  const heightAt = (x, z) => { for (const i of isles) { const h = i.heightAt(x, z); if (h > -39) return h; } for (const m of marks) { const h = m.heightAt(x, z); if (h > -39) return h; } return -40; };
  const flock = createFlock(ctx, 46); group.add(flock.mesh);
  const open = { vessel, isles, marks, heightAt, depthAt: heightAt, salvage: null, grounds: GROUNDS.map(g => ({ ...g, boil: 0 })) };
  const salvage = open.salvage = createSalvage(ctx, vessel); group.add(salvage.group);
  const v3 = new THREE.Vector3();
  sea.enterOpen(open); salvage.seed(9);
  return {
    group, heightAt, decks: vessel.decks, colliders: vessel.colliders, spawn: sea.standing(vessel), mooring: { x: at.x + 9, z: at.z, yaw: at.yaw }, interactables: sea.interactables(open), radius: 700,
    update(dt, t) {
      for (const o of [...isles, ...marks]) { const far = Math.hypot(o.x - vessel.pos.x, o.z - vessel.pos.z); o.update(dt, t); o.far = far; }
      flock.update(dt, t, open.grounds.map(g => ({ x: g.x, z: g.z, n: g === sea.frenzy ? 16 : 4 })), (x, z) => { if (Math.hypot(x - vessel.pos.x, z - vessel.pos.z) < 220) ctx.fx.splash?.(v3.set(x, 0, z), 0.5); });
      // the water over a ground never quite sits still
      for (const g of open.grounds) { const far = Math.hypot(g.x - vessel.pos.x, g.z - vessel.pos.z); if (far > 170) continue; g.boil -= dt * (g === sea.frenzy ? 5 : 1.5); if (g.boil < 0) { g.boil = Math.random(); const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * g.r; v3.set(g.x + Math.cos(a) * r, 0, g.z + Math.sin(a) * r); v3.y = ctx.water.heightAt(v3.x, v3.z); Math.random() < 0.4 ? ctx.fx.splash?.(v3, 0.45) : ctx.fx.ripple?.(v3, 1.3); } }
    },
    dispose() { salvage.dispose(); vessel.dispose(); sea.leaveOpen(open); },
  };
}
