// Loads one location at a time and answers "where can I stand?". A location builder returns:
//   { group, heightAt(x,z), decks:[{x,z,w,l,yaw,y,surface}], colliders:[{x,z,r,top?}],
//     spawn:{x,z,yaw}, interactables:[{id,pos,radius,label,action,enabled?}], mooring:{x,z,yaw},
//     vendor?:{x,z,yaw}, update?(dt,t), dispose?() }
// See docs/CONTRACT.md.
import * as THREE from 'three';
import { disposeTree } from '../core/util.js';
import { BUILDERS } from './islands/index.js';

export function createWorld(ctx) {
  let current = null, loading = 0;
  const deckAt = (x, z) => {
    let best = null;
    for (const d of current.decks) {
      const c = Math.cos(d.yaw || 0), s = Math.sin(d.yaw || 0), dx = x - d.x, dz = z - d.z;
      // local axes for a three.js rotation.y = yaw
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= d.w / 2 && Math.abs(lz) <= d.l / 2 && (!best || d.y > best.y)) best = d;
    }
    return best;
  };
  const api = {
    get current() { return current; },
    heightAt: (x, z) => current ? current.heightAt(x, z) : -20,
    walkY(x, z) {
      if (!current) return 0;
      const h = current.heightAt(x, z), d = deckAt(x, z);
      return d && d.y > h ? d.y : h;
    },
    surfaceAt(x, z) { const d = current && deckAt(x, z); return d && d.y >= current.heightAt(x, z) ? (d.surface || 'wood') : 'sand'; },
    canStand(x, z, fromY) {
      if (!current) return false;
      const y = api.walkY(x, z);
      // wade to the ankles, step up or down half a metre. The same both ways: a longer drop than climb made traps.
      if (y < -0.35 || Math.abs(y - fromY) > 0.65) return false;
      // Cliffs are walls. The step limit alone is per frame, which let a slow climb go straight up a rock face. Judged
      // by the destination only, so it can never trap anyone; boards and floors (decks) are exempt.
      const h = current.heightAt, deck = deckAt(x, z);
      if (!deck || deck.y < h(x, z)) { const gx = h(x + 0.3, z) - h(x - 0.3, z), gz = h(x, z + 0.3) - h(x, z - 0.3); if (gx * gx + gz * gz > 0.81) return false; } // 1.5 m of rise per metre
      // `top` is judged by the ground being stepped onto, so a rock sunk into a hillside is solid from the low side and
      // walkable where the ground covers it. Judging it by where you came from let you walk in from above and get stuck.
      for (const c of current.colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.28 && (c.top === undefined || y < c.top)) return false;
      return true;
    },
    async load(id) {
      const ticket = ++loading;
      ctx.events.emit('location:loading', { id });
      const build = BUILDERS[id] || BUILDERS.castaway;
      const loc = await build(ctx, id);
      if (ticket !== loading) { disposeTree(loc.group); return current; }
      if (current) { ctx.scene.remove(current.group); current.dispose?.(); disposeTree(current.group); }
      loc.id = id; loc.phase = ctx.state.data.phase; loc.decks ||= []; loc.colliders ||= []; loc.interactables ||= []; loc.heightAt ||= () => -20;
      current = loc;
      ctx.scene.add(loc.group);
      ctx.sky.setLocation(id);
      ctx.water.setLocation(id);
      ctx.events.emit('location', { id });
      return loc;
    },
    spawn() { const s = current.spawn || { x: 0, z: 0 }; ctx.player.teleport(s.x, s.z, s.yaw ?? Math.PI); ctx.player.pitch = -0.08; ctx.player.applyCamera(); },
    update(dt, t) { current?.update?.(dt, t); },
    deckAt: (x, z) => current && deckAt(x, z),
    THREE,
  };
  return api;
}
