// A boat that floats, drives and can be stood on. Used by voyages (steer only) and by the Open Blue (steer and walk).
import * as THREE from 'three';
import { clamp, damp, smooth } from '../core/util.js';
import { createBoat } from './boats.js';
import { createTrophy } from './tournamentTrophies.js';
import { kit, mat4 } from './sea-kit.js';
import { createWake, createSpray, foamLight } from './sea-fx.js';

// where each hull steps its trophy mast (x, z): a shelf there shows the cups you have won
const MAST = { raft: [-1.8, 0.75], deck: [1.95, 2.15], sloop: [-0.75, -5.05], flagship: [2.6, -11] };
function trophyShelf(ctx, boat, kind) {
  const won = ctx.state.data.trophies || [], at = MAST[kind]; if (!won.length || !at) return;
  let y = -9; for (const d of boat.decks || []) if (Math.abs(at[0] - d.x) <= d.w / 2 + 0.6 && Math.abs(at[1] - d.z) <= d.l / 2 + 0.6) y = Math.max(y, d.y); if (y < -5) return;
  const W = 0.3 * won.length + 0.16, k = kit(), wood = ctx.surfaces.get('planks');
  k.box(wood, W, 0.035, 0.27, mat4(0, 1.05, 0.2), 0.01); k.box(wood, W, 0.05, 0.02, mat4(0, 1.09, 0.33), 0.006); for (const x of [-1, 1]) k.box(wood, 0.03, 0.2, 0.03, mat4(x * W * 0.3, 0.95, 0.12, 0, 1, 0.75), 0.006);
  const g = k.done(); won.forEach((t, i) => { const o = createTrophy(t.id, t.metal); o.scale.setScalar(0.62); o.position.set((i - (won.length - 1) / 2) * 0.3, 1.07, 0.2); g.add(o); });
  g.position.set(at[0], y, at[1]); g.rotation.y = Math.atan2(-at[0], 0.6); boat.object.add(g);
}

export async function createVessel(ctx, kind, { modules = [], x = 0, z = 0, yaw = 0, speed } = {}) {
  const root = new THREE.Group(), pos = new THREE.Vector3(x, 0, z), v3 = new THREE.Vector3();
  let boat, wake, spray, v = 0, throttle = 0, rudder = 0, yawRate = 0, rx = 0, rz = 0, vy = 0, y = 0, lastBow = 0, spT = 0, spin = 0;
  const decks = [], colliders = [];
  async function setBoat(k, mods) {
    const old = boat; boat = await createBoat(ctx, k, { modules: mods });
    if (old) { root.remove(old.object); old.dispose?.(); }
    if (wake) { root.parent?.remove(wake.mesh); wake.dispose(); }
    if (mods?.includes('trophy_mast')) try { trophyShelf(ctx, boat, k); } catch (e) { console.warn('sea: trophy shelf', e.message); }
    boat.object.rotation.order = 'YXZ'; root.add(boat.object); boat.object.traverse(o => { if (o.isMesh) o.frustumCulled = o.frustumCulled && !o.isSkinnedMesh; });
    wake = createWake(ctx, { length: boat.length, width: boat.wake?.w ?? boat.width * 0.8 }); api.wake = wake;
    decks.length = 0; colliders.length = 0;
    for (const d of boat.decks || []) decks.push({ local: d, w: d.w, l: d.l, x: 0, z: 0, yaw: 0, surface: d.surface || 'wood', get y() { const p = ctx.player.pos, l = api.toLocal(p.x, p.z); return pos.y + d.y + l.x * Math.sin(rz) - l.z * Math.sin(rx); } });
    for (const c of boat.colliders || []) colliders.push({ local: c, r: c.r, x: 0, z: 0, top: undefined });
    place();
  }
  // move the walkable parts along with the hull
  function place() {
    const c = Math.cos(api.yaw), s = Math.sin(api.yaw);
    boat.object.position.copy(pos); boat.object.rotation.set(rx, api.yaw, rz); boat.object.updateMatrixWorld(true);
    for (const d of decks) { d.x = pos.x + d.local.x * c + d.local.z * s; d.z = pos.z - d.local.x * s + d.local.z * c; d.yaw = api.yaw + (d.local.yaw || 0); }
    for (const q of colliders) { q.x = pos.x + q.local.x * c + q.local.z * s; q.z = pos.z - q.local.x * s + q.local.z * c; if (q.local.top !== undefined) q.top = pos.y + q.local.top; }
  }
  const api = {
    root, pos, decks, colliders, yaw, get boat() { return boat; }, get kind() { return boat.kind; }, setBoat,
    get v() { return v; }, set v(n) { v = n; }, get throttle() { return throttle; }, set throttle(n) { throttle = n; }, get rudder() { return rudder; }, get rx() { return rx; }, get rz() { return rz; },
    topSpeed: speed || 8, boost: 0, wake: null, get spray() { return spray; },
    get length() { return boat.length; }, get width() { return boat.width; },
    toLocal(wx, wz) { const dx = wx - pos.x, dz = wz - pos.z, c = Math.cos(api.yaw), s = Math.sin(api.yaw); return { x: dx * c - dz * s, z: dx * s + dz * c }; },
    toWorld(lx, ly, lz, out = new THREE.Vector3()) { return boat.object.localToWorld(out.set(lx, ly, lz)); },
    knock(nx, nz, f = 0.35) { v *= f; pos.x += nx; pos.z += nz; },
    place,
    // steer -1..1 (positive = to port), drive: signed change of throttle, or null when nobody is at the helm
    update(dt, t, { steer = 0, drive = null } = {}) {
      const L = boat.length, W = boat.width, w = ctx.water;
      if (drive === null) throttle = 0; else throttle = clamp(throttle + drive * dt * 0.85, -0.3, 1);
      rudder = damp(rudder, steer, 5, dt);
      const top = api.topSpeed * (1 + api.boost), acc = 0.75 / (0.6 + L * 0.045);
      v = damp(v, throttle * top, throttle * top > v ? acc : acc * 1.25, dt); if (drive === null && Math.abs(v) < 0.03) v = 0;
      const f = clamp(Math.abs(v) / api.topSpeed, 0, 1.4), turn = 1.05 / (0.75 + L * 0.052);
      yawRate = damp(yawRate, rudder * turn * (0.25 + 0.75 * Math.min(1, f)) * Math.min(1, Math.abs(v) * 0.7) * (v < 0 ? -1 : 1), 3.2, dt);
      api.yaw += yawRate * dt;
      const sn = Math.sin(api.yaw), cs = Math.cos(api.yaw); pos.x += sn * v * dt; pos.z += cs * v * dt;
      // ride the swell: read the surface at bow, stern and beams
      const a = L * 0.4, b = W * 0.42, hb = w.heightAt(pos.x + sn * a, pos.z + cs * a, t), hs = w.heightAt(pos.x - sn * a, pos.z - cs * a, t), hl = w.heightAt(pos.x + cs * b, pos.z - sn * b, t), hr = w.heightAt(pos.x - cs * b, pos.z + sn * b, t), hc = w.heightAt(pos.x, pos.z, t);
      const goal = (hb + hs + hl + hr + hc * 2) / 6 + f * 0.05 * Math.min(1, 9 / L), stiff = 26 / (0.6 + L * 0.06);
      vy += (goal - y) * stiff * dt; vy *= Math.exp(-dt * 5); y += vy * dt; y = clamp(y, goal - 0.35, goal + 0.35); pos.y = y;
      const r = 5.5 / (0.8 + L * 0.05), lift = f * f * (throttle > 0 ? 0.075 : 0.03) * Math.min(1, 7 / L);
      rx = damp(rx, -Math.atan2(hb - hs, 2 * a) * 0.9 - lift, r, dt);
      rz = damp(rz, Math.atan2(hl - hr, 2 * b) * 0.62 - yawRate * v * (L < 9 ? 0.032 : -0.012), r, dt);
      place();
      if (root.parent && !wake.mesh.parent) root.parent.add(wake.mesh);
      if (!spray) { spray = createSpray(ctx); } if (root.parent && !spray.mesh.parent) root.parent.add(spray.mesh);
      const light = foamLight(ctx), wz = (boat.wake?.z ?? -L * 0.44) + 0.5 + L * 0.05; wake.update(dt, t, pos.x + sn * wz, pos.z + cs * wz, sn, cs, Math.abs(v), light);
      // spray off both bows, harder when the bow drops into a sea
      const bowY = y - Math.sin(rx) * L * 0.42 - hb, slam = clamp((lastBow - bowY) / Math.max(dt, 0.004) * 0.5, 0, 2.2); lastBow = bowY;
      if (v > 3) {
        spT += dt * (v - 2.4) * (13 + slam * 34) * Math.min(1.6, 0.7 + W * 0.1);
        while (spT > 1) {
          spT--; const s = Math.random() < 0.5 ? 1 : -1, along = L * (0.42 - Math.random() * 0.2), off = W * (0.12 + (L * 0.42 - along) / L * 1.5), px = pos.x + sn * along + cs * s * off, pz = pos.z + cs * along - sn * s * off;
          const out = (0.9 + Math.random() * 1.4) * v * 0.16, up2 = (0.6 + Math.random()) * (0.45 + v * 0.13 + slam * 0.9);
          spray.emit(px, hb + 0.08, pz, cs * s * out + sn * v * 0.45, up2, -sn * s * out + cs * v * 0.45, (Math.random() < 0.22 ? 0.3 + Math.random() * 0.5 : 0.05 + Math.random() * 0.13) * (0.8 + W * 0.05) + slam * 0.06, 0.4 + Math.random() * 0.55);
        }
        if (slam > 1.6 && Math.random() < dt * 5) ctx.fx.splash?.(v3.set(pos.x + sn * a, hb, pos.z + cs * a), 0.8 + W * 0.12);
      }
      spray.update(dt, light);
      boat.throttle = Math.max(throttle, 0) || throttle; boat.rudder = rudder; boat.wind = 0.45 + f * 0.6; boat.update?.(dt, t);
    },
    dispose() { wake?.dispose(); spray?.dispose(); boat?.dispose?.(); },
  };
  await setBoat(kind, modules);
  y = ctx.water.heightAt(x, z, ctx.time.t) || 0; pos.y = y; place();
  return api;
}

// Chase camera: trails the stern, mouse swings it round, wheel zooms.
export function createChase(ctx) {
  let ox = 0, oy = 0, idle = 9, zoom = 1, yaw = 0, y = 3, roll = 0, helm = false; const at = new THREE.Vector3(), eye = new THREE.Vector3();
  return {
    reset(v) { yaw = v.yaw; ox = oy = 0; idle = 9; y = 3 + v.length * 0.3; at.copy(v.pos); },
    toggle() { helm = !helm; }, get first() { return helm; },
    update(dt, v) {
      const l = ctx.input.look, s = 0.0022 * (ctx.state.data.settings.sens || 1);
      if (l.x || l.y) { idle = 0; ox -= l.x * s; oy = clamp(oy + l.y * s, -0.25, 0.9); } else idle += dt;
      if (idle > 2.6 && Math.abs(v.v) > 1.5) { ox = damp(ox, 0, 1.6, dt); oy = damp(oy, 0, 1.6, dt); }
      ox = Math.atan2(Math.sin(ox), Math.cos(ox)); zoom = clamp(zoom + ctx.input.wheel * 0.09, 0.6, 2.2);
      const f = clamp(v.v / 14, 0, 1), cam = ctx.camera, L = v.length;
      yaw += Math.atan2(Math.sin(v.yaw - yaw), Math.cos(v.yaw - yaw)) * (1 - Math.exp(-2.8 * dt));
      if (helm) { const h = v.boat.helm; v.toWorld(h.x, h.y + 1.66, h.z, eye); cam.position.copy(eye); cam.rotation.set(-oy * 0.9 - v.rx * 0.25 - 0.03, v.yaw + Math.PI + ox, -v.rz * 0.35, 'YXZ'); }
      else {
        const d = (v.boat.chase?.dist ? v.boat.chase.dist * 0.95 : 4.4 + L * 1.12) * zoom, pit = 0.24 + oy + 0.02 * L / 10, a = yaw + ox;
        at.x = damp(at.x, v.pos.x, 22, dt); at.z = damp(at.z, v.pos.z, 22, dt); at.y = damp(at.y, v.pos.y, 3, dt);
        const cx = v.pos.x - Math.sin(a) * Math.cos(pit) * d, cz = v.pos.z - Math.cos(a) * Math.cos(pit) * d, wy = ctx.water.heightAt(cx, cz, ctx.time.t) || 0;
        y = damp(y, Math.max(wy + 0.9, at.y + 1.3 + L * 0.07 + Math.sin(pit) * d), 7, dt); cam.position.set(cx, y, cz);
        roll = damp(roll, v.rz * 0.22, 4, dt); cam.up.set(0, 1, 0); cam.lookAt(v.pos.x + Math.sin(a) * L * 0.35, at.y + 1.1 + L * 0.1, v.pos.z + Math.cos(a) * L * 0.35); cam.rotateZ(roll);
      }
      const fov = 62 + f * 9; if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 2.5, dt); cam.updateProjectionMatrix(); }
    },
    leave() { ctx.camera.fov = 62; ctx.camera.updateProjectionMatrix(); },
  };
}
