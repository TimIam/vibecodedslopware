// The crossing between two islands: about forty seconds at the wheel of the boat you just bought.
import * as THREE from 'three';
import { clamp, damp, rng, smooth, fmtMoney } from '../core/util.js';
import { ISLAND_BY_ID } from '../data/islands.js';
import { createVessel } from './sea-vessel.js';
import { createIsle, PROFILES } from './sea-isles.js';
import { createFlock } from './sea-fx.js';
import { flotsamModel } from './salvage.js';

// what the vendor sold you, and what is loose in the water on that leg
const LEGS = {
  mangrove: { kind: 'dinghy', speed: 12, cash: 6, hazard: 'log', hint: 'Mind the drifting trunks' },
  frostfang: { kind: 'skiff', speed: 14, cash: 22, hazard: 'ice', hint: 'Mind the ice' },
  lantern: { kind: 'cruiser', speed: 14, cash: 70, hazard: 'rock', hint: 'Mind the skerries' },
  ember: { kind: 'trawler', speed: 13.5, cash: 220, hazard: 'basalt', hint: 'Mind the black rocks' },
  castaway: { kind: 'dinghy', speed: 12, cash: 6, hazard: 'log', hint: 'Mind the drifting trunks' },
};
const LANE = `varying vec2 u;uniform float t;uniform vec3 c;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float e=smoothstep(0.,.25,u.x)*smoothstep(1.,.75,u.x)*smoothstep(0.,.14,u.y)*smoothstep(1.,.7,u.y);vec2 p=vec2(u.x*16.,u.y*9.-t*1.5);float s=n(p)*.6+n(p*vec2(2.1,1.7)+4.)*.4;float a=smoothstep(.58,.8,s)*e*.75+e*.05;if(a<.01)discard;gl_FragColor=vec4(c,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

// a clone keeps the shape but leaves the flora batches alone: these drift about
const tame = o => { o.traverse(q => { q.userData = { noBatch: true }; }); return o; };

export async function buildVoyage(ctx, V) {
  const leg = LEGS[V.to] || LEGS.mangrove, r = rng(V.to.length * 131 + 7), group = new THREE.Group(), D = 455 + PROFILES[V.to].r;
  const isle = createIsle(ctx, V.to, { x: 0, z: D, yaw: Math.PI }); group.add(isle.group);
  const behind = PROFILES[V.from] && V.from !== V.to ? createIsle(ctx, V.from, { x: 40, z: -PROFILES[V.from].r - 150, yaw: 0.2 }) : null; if (behind) group.add(behind.group);
  const vessel = await createVessel(ctx, leg.kind, { speed: leg.speed }); group.add(vessel.root);
  vessel.throttle = 1; vessel.v = leg.speed * 0.5;
  const path = z => Math.sin(z * 0.017 + 0.6) * 21 * smooth(0, 90, z) * smooth(D - PROFILES[V.to].r - 10, D - 190, z);
  // things worth steering for
  const kinds = ['crate', 'barrel', 'chest', 'crate', 'barrel', 'drum', 'crate', 'barrel', 'chest'], loot = [];
  kinds.forEach((k, i) => { const z = 78 + i * 37, x = path(z) + (r() - 0.5) * 5, o = flotsamModel(ctx, k); o.scale.setScalar(1.35); o.rotation.y = r() * 6; group.add(o); loot.push({ o, x, z, cash: Math.round(leg.cash * (k === 'chest' ? 3 : 0.8 + r() * 0.6)), got: 0, r: r() * 9 }); });
  const lanes = [], laneGeo = new THREE.PlaneGeometry(9, 46, 6, 30).rotateX(-Math.PI / 2), laneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(0.95, 1, 1) } }, vertexShader: 'varying vec2 u;void main(){u=uv;u.y=1.-u.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: LANE });
  for (const z of [120, 232, 340]) { const g = laneGeo.clone(), m = new THREE.Mesh(g, laneMat); m.position.set(path(z) + (z === 232 ? -7 : 6), 0, z); m.layers.set(ctx.LAYER_NOREFLECT); m.renderOrder = 2; group.add(m); lanes.push(m); }
  // hazards off the racing line
  const hazards = [], proto = leg.hazard === 'log' ? null : ctx.flora.rock({ size: 2.6, seed: 9, kind: leg.hazard === 'basalt' ? 'basalt' : 'granite' });
  for (let i = 0; i < 17; i++) {
    const z = 60 + i * 23 + r() * 10, x = path(z) + (i % 2 ? 1 : -1) * (12 + r() * 26), s = 0.7 + r() * 0.8; let o;
    if (leg.hazard === 'log') { o = ctx.flora.deadTree({ height: 8, seed: 1 + i % 3 }); o = tame(o.clone()); o.rotation.set(Math.PI / 2 - 0.06, 0, 0); const w = new THREE.Group(); w.add(o); o.position.set(0, -0.12, -4); w.rotation.y = r() * 6; o = w; }
    else { o = tame(proto.clone()); if (leg.hazard === 'ice') { const ice = ctx.surfaces.get('ice'); o.traverse(q => { if (q.isMesh) q.material = ice; }); o.scale.set(s * 1.7, s * 0.62, s * 1.4); } else o.scale.set(s * 1.2, s * 1.35, s * 1.1); o.rotation.y = r() * 6; }
    group.add(o); hazards.push({ o, x, z, r: leg.hazard === 'log' ? 2.2 : 2.7 * s, float: leg.hazard === 'log' || leg.hazard === 'ice', hit: 0, y: leg.hazard === 'ice' ? -0.2 : -0.9 * s });
  }
  const flock = createFlock(ctx, 16); group.add(flock.mesh); const homes = [{ x: 14, z: 170, n: 7 }, { x: 0, z: D - PROFILES[V.to].r - 20, n: 9 }];
  let purse = 0, boostT = 0, idle = 0, done = false, time = 0;
  const heightAt = (x, z) => Math.max(isle.heightAt(x, z), behind ? behind.heightAt(x, z) : -40);
  Object.defineProperties(V, Object.fromEntries(Object.entries({ purse: () => purse, done: () => done, time: () => time }).map(([k, get]) => [k, { get, configurable: true, enumerable: true }]))); // live: Object.assign would copy each value once
  Object.assign(V, { vessel, isle, D,
    // returns true on arrival
    drive(dt, t, hud) {
      time += dt; const i = ctx.input, st = (i.down('KeyA') || i.down('ArrowLeft') ? 1 : 0) - (i.down('KeyD') || i.down('ArrowRight') ? 1 : 0), dr = (i.down('KeyW') || i.down('ArrowUp') ? 1 : 0) - (i.down('KeyS') || i.down('ArrowDown') ? 1 : 0);
      idle = st ? 0 : idle + dt; let steer = st; const a = Math.atan2(isle.x - vessel.pos.x, isle.z - vessel.pos.z) - vessel.yaw, da = Math.atan2(Math.sin(a), Math.cos(a));
      if (idle > 2.4 || Math.abs(da) > 1.25) steer = clamp(st + clamp(da * 1.6, -0.7, 0.7), -1, 1); // hands off: she finds her own way
      boostT = Math.max(0, boostT - dt); vessel.boost = damp(vessel.boost, boostT > 0 ? 0.55 : 0, 3, dt);
      vessel.update(dt, t, { steer, drive: dr });
      if (vessel.throttle < 0.25 && !dr) vessel.throttle += dt * 0.12;
      const p = vessel.pos, W = vessel.width / 2;
      for (const l of loot) if (!l.got && Math.hypot(l.x - p.x, l.z - p.z) < 2.7 + W + vessel.length * 0.16) { l.got = 0.01; purse += l.cash; ctx.state.earn(l.cash); ctx.fx.splash?.(l.o.position, 0.8); ctx.events.emit('sfx', { name: 'salvage' }); hud.note(`+${fmtMoney(l.cash)}`, 'Fished out of the drink', 1.4); }
      for (const m of lanes) if (Math.abs(p.x - m.position.x) < 5 && Math.abs(p.z - m.position.z) < 23) { if (boostT <= 0) { ctx.events.emit('sfx', { name: 'splash_big', volume: 0.5 }); hud.note('Following sea', 'Ride it', 1.2); } boostT = 1.6; }
      for (const h of hazards) { h.hit = Math.max(0, h.hit - dt); const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz), R = h.r + W * 0.9; if (d < R) { const n = (R - d) + 0.05; vessel.knock(dx / (d || 1) * n, dz / (d || 1) * n, h.hit ? 0.985 : 0.4); if (!h.hit) { h.hit = 1.4; ctx.events.emit('sfx', { name: 'splash_big' }); ctx.fx.splash?.(new THREE.Vector3((p.x + h.x) / 2, p.y + 0.3, (p.z + h.z) / 2), 1.6); hud.note('Bump!', leg.hint, 1.4); } } }
      if (p.z > isle.z - isle.r - 34 - vessel.length / 2 || heightAt(p.x + Math.sin(vessel.yaw) * vessel.length / 2, p.z + Math.cos(vessel.yaw) * vessel.length / 2) > -2.5) done = true;
      return done;
    } });
  return {
    group, heightAt, decks: vessel.decks, colliders: vessel.colliders, spawn: { x: 0, z: 0, yaw: Math.PI }, mooring: { x: 0, z: 0, yaw: 0 }, interactables: [], voyage: true,
    update(dt, t) {
      isle.update(dt, t); behind?.update(dt, t); flock.update(dt, t, homes); laneMat.uniforms.t.value = t;
      for (const m of lanes) { const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, ctx.water.heightAt(m.position.x + q.getX(i), m.position.z + q.getZ(i), t) + 0.05); q.needsUpdate = true; }
      for (const l of loot) { if (l.got) { l.got += dt * 2.4; if (l.got > 1) { l.o.visible = false; continue; } vessel.toWorld(0, 1.2, 0, l.o.position).lerp(new THREE.Vector3(l.x, 0, l.z), 1 - l.got); l.o.position.y += Math.sin(l.got * 3.14) * 2; l.o.scale.setScalar(1.35 * (1 - l.got * 0.8)); continue; } const y = ctx.water.heightAt(l.x, l.z, t); l.o.position.set(l.x, y + 0.02, l.z); l.o.rotation.set(Math.sin(t * 0.9 + l.r) * 0.16, l.o.rotation.y + dt * 0.12, Math.cos(t * 0.8 + l.r) * 0.16); }
      for (const h of hazards) { h.o.position.set(h.x, (h.float ? ctx.water.heightAt(h.x, h.z, t) : 0) + h.y * (h.float ? 0.5 : 1), h.z); if (h.float) h.o.rotation.z = Math.sin(t * 0.7 + h.x) * 0.06; }
    },
    dispose() { vessel.dispose(); },
  };
}
export const legName = to => ISLAND_BY_ID[to]?.name || 'The Open Blue';
