// Flotsam: what drifts past, what it is worth, and getting it aboard (cast at it, gaff it, or let the crane do it).
import * as THREE from 'three';
import { clamp, noise2 } from '../core/util.js';
import { kit, mat4 } from './sea-kit.js';
import { HULLS, nextGoal } from "./sea-data.js";

export const KINDS = {
  crate: { name: 'Crate', w: 24, mats: { wood: 3, cloth: 1 }, r: 1.5 },
  barrel: { name: 'Barrel', w: 18, mats: { wood: 2, metal: 2 }, r: 1.4 },
  drum: { name: 'Plastic drum', w: 16, mats: { plastic: 4 }, r: 1.4 },
  pallet: { name: 'Broken pallet', w: 16, mats: { wood: 4 }, r: 1.6 },
  hatch: { name: 'Steel hatch on a float', w: 17, mats: { metal: 4 }, r: 1.6 },
  sail: { name: 'Bundle of sailcloth', w: 14, mats: { cloth: 4 }, r: 1.5 },
  chest: { name: 'Barnacled chest', w: 3, mats: { wood: 2, metal: 3, cloth: 1 }, r: 1.5 },
};
const YIELD = [1.4, 1.7, 2.1, 2.7, 3.2];
const cache = new Map();

export function flotsamModel(ctx, kind) {
  if (!cache.has(kind)) {
    const S = (n, o) => ctx.surfaces.get(n, o), k = kit(), old = S('old_planks'), rust = S('rust'), rope = S('rope');
    if (kind === 'crate') {
      const s = 1.05, t = 0.055;
      for (let f = 0; f < 6; f++) { const m = f < 4 ? mat4(0, 0, 0, f * Math.PI / 2) : mat4(0, 0, 0, 0, 1, f === 4 ? Math.PI / 2 : -Math.PI / 2);
        k.at(m, () => { for (let i = 0; i < 5; i++) k.box(old, s - 0.04, s / 5 - 0.012, t * 0.7, mat4((i % 2 - 0.5) * 0.012, (i - 2) * s / 5, s / 2 - t), 0.01);
          for (const x of [-1, 1]) k.box(old, 0.13, s, t, mat4(x * (s / 2 - 0.065), 0, s / 2), 0.014); for (const y of [-1, 1]) k.box(old, s - 0.26, 0.13, t, mat4(0, y * (s / 2 - 0.065), s / 2), 0.014); if (f < 4) k.box(old, 0.12, 1.02, t * 0.9, mat4(0, 0, s / 2, 0, 1, 0, 0.78), 0.012);
          for (const x of [-1, 1]) for (const y of [-1, 1]) k.cyl(rust, 0.014, 0.014, 0.02, mat4(x * 0.46, y * 0.46, s / 2 + t / 2, 0, 1, Math.PI / 2), 6); }); }
      k.add(rope, new THREE.TorusGeometry(0.76, 0.028, 6, 4, Math.PI * 2).rotateZ(Math.PI / 4), mat4(0, 0, 0.12)); 
    } else if (kind === 'barrel') {
      for (let i = 0; i < 16; i++) { const g = new THREE.CylinderGeometry(0.4, 0.4, 1.05, 3, 10, true, i / 16 * 6.283 + 0.012, 6.283 / 16 - 0.024), p = g.attributes.position, uv = g.attributes.uv; for (let q = 0; q < p.count; q++) { const y = p.getY(q), b = 1 + 0.2 * (1 - Math.pow(y / 0.525, 2)) + (i % 3) * 0.006; p.setXYZ(q, p.getX(q) * b, y, p.getZ(q) * b); uv.setXY(q, uv.getX(q) * 0.16 + i * 0.37, uv.getY(q)); } g.computeVertexNormals(); k.add(old, g); }
      for (const [y, r] of [[-0.42, 0.435], [-0.2, 0.478], [0.2, 0.478], [0.42, 0.435]]) k.cyl(rust, r, r, 0.055, mat4(0, y, 0), 28);
      for (const y of [-0.47, 0.47]) k.cyl(old, 0.4, 0.4, 0.03, mat4(0, y, 0), 24); k.cyl(old, 0.04, 0.05, 0.07, mat4(0.2, 0.5, 0), 8);
    } else if (kind === 'drum') {
      const blue = S('painted_wood', { tint: 0x2f6fa8, roughness: 0.45 }), pr = [[0, -0.46], [0.27, -0.46], [0.31, -0.43], [0.32, -0.3], [0.345, -0.28], [0.345, -0.24], [0.32, -0.22], [0.325, 0.08], [0.345, 0.1], [0.345, 0.14], [0.32, 0.16], [0.31, 0.36], [0.25, 0.43], [0.2, 0.42], [0, 0.42]];
      k.add(blue, new THREE.LatheGeometry(pr.map(a => new THREE.Vector2(...a)), 28)); k.cyl(S('iron'), 0.055, 0.055, 0.06, mat4(0.12, 0.44, 0), 10); k.add(rope, new THREE.TorusGeometry(0.34, 0.02, 6, 28).rotateX(Math.PI / 2), mat4(0, -0.05, 0)); 
      k.add(blue, new THREE.LatheGeometry(pr.map(a => new THREE.Vector2(a[0] * 0.8, a[1] * 0.8)), 24), mat4(0.62, -0.1, 0.08, 0.7, 1, 0.25, 0.2));
    } else if (kind === 'pallet') {
      for (let i = 0; i < 7; i++) if (i !== 4) k.box(old, 1.3 - (i === 5 ? 0.45 : 0), 0.035, 0.13, mat4(i === 5 ? -0.22 : 0, 0.09, (i - 3) * 0.17, (i % 3 - 1) * 0.025), 0.008);
      for (const x of [-0.58, 0, 0.58]) k.box(old, 0.09, 0.13, 1.14, mat4(x, 0.01, 0), 0.014); for (let i = 0; i < 3; i++) k.box(old, 1.3, 0.03, 0.12, mat4(0, -0.07, (i - 1) * 0.48), 0.008);
      k.box(old, 1.9, 0.05, 0.2, mat4(0.25, 0.14, 0.1, 0.5, 1, 0, 0.03), 0.012); k.box(old, 0.18, 0.18, 1.7, mat4(-0.5, 0.2, 0.1, -0.35, 1, 0.05), 0.03);
    } else if (kind === 'hatch') {
      const foam = S('plaster', { tint: 0xe08a34 }); k.box(foam, 1.05, 0.34, 1.05, mat4(0, -0.1, 0), 0.1); k.box(rust, 1.15, 0.07, 1.15, mat4(0, 0.13, 0), 0.03); k.cyl(rust, 0.36, 0.36, 0.07, mat4(0, 0.2, 0), 24);
      k.add(S('iron'), new THREE.TorusGeometry(0.24, 0.026, 8, 24).rotateX(Math.PI / 2), mat4(0, 0.33, 0)); for (let i = 0; i < 3; i++) k.cyl(S('iron'), 0.016, 0.016, 0.48, mat4(0, 0.33, 0, i * 1.047, 1, Math.PI / 2), 6); k.cyl(S('iron'), 0.035, 0.05, 0.14, mat4(0, 0.27, 0), 8);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; k.cyl(rust, 0.03, 0.03, 0.03, mat4(Math.cos(a) * 0.47, 0.18, Math.sin(a) * 0.47), 6); }
    } else if (kind === 'chest') {
      const iron = S('iron'), brass = S('brass'), W = 1.15, D = 0.7, H = 0.46, R = D / 2;
      for (let i = 0; i < 3; i++) for (const z of [-1, 1]) k.box(old, W, H / 3 - 0.012, 0.05, mat4(0, -H / 2 + (i + 0.5) * H / 3, z * (D / 2 - 0.025)), 0.01);
      for (let i = 0; i < 3; i++) for (const x of [-1, 1]) k.box(old, 0.05, H / 3 - 0.012, D - 0.1, mat4(x * (W / 2 - 0.025), -H / 2 + (i + 0.5) * H / 3, 0), 0.01);
      k.box(old, W, 0.05, D, mat4(0, -H / 2, 0), 0.01);
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI; k.box(old, W + 0.02, 0.045, Math.PI * R / 8 - 0.008, mat4(0, H / 2 + 0.02 + Math.sin(a) * R * 0.82, Math.cos(a) * R, 0, 1, Math.atan2(Math.cos(a) * 0.82, Math.sin(a))), 0.01); }
      for (const x of [-1, 1]) k.add(old, new THREE.CircleGeometry(R * 1.02, 20, 0, Math.PI).scale(1, 0.84, 1).rotateY(x * Math.PI / 2), mat4(x * (W / 2 - 0.012), H / 2 - 0.004, 0));
      for (const x of [-0.4, 0.4]) { for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI; k.box(iron, 0.075, 0.016, Math.PI * R / 8 + 0.01, mat4(x, H / 2 + 0.02 + Math.sin(a) * (R * 0.82 + 0.03), Math.cos(a) * (R + 0.03), 0, 1, Math.atan2(Math.cos(a) * 0.82, Math.sin(a))), 0.004); }
        for (const z of [-1, 1]) { k.box(iron, 0.075, H, 0.016, mat4(x, 0, z * (D / 2 + 0.006)), 0.004); for (const y of [-0.16, 0, 0.16]) k.add(brass, new THREE.SphereGeometry(0.017, 8, 6), mat4(x, y, z * (D / 2 + 0.016))); } }
      k.box(brass, 0.17, 0.2, 0.03, mat4(0, H / 2 - 0.05, D / 2 + 0.012), 0.01); k.cyl(iron, 0.02, 0.02, 0.02, mat4(0, H / 2 - 0.07, D / 2 + 0.03, 0, 1, Math.PI / 2), 10);
      for (const x of [-1, 1]) k.add(rope, new THREE.TorusGeometry(0.12, 0.018, 6, 14, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2), mat4(x * (W / 2 + 0.02), 0.05, 0));
      const shell = S('plaster', { tint: 0xcfc6b0 }); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.5 + 0.5 * Math.sin(i * 7.3), r = 0.014 + 0.018 * q, front = i % 2 ? 1 : -1; k.add(shell, new THREE.CylinderGeometry(r * 0.45, r, r * 1.3, 7).rotateX(front * Math.PI / 2), mat4(Math.sin(a) * 0.5, -0.2 + 0.16 * q, front * (D / 2 + 0.01))); }
    } else if (kind === 'sail') {
      const g = new THREE.SphereGeometry(0.5, 40, 26), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), pinch = 1 - 0.2 * Math.exp(-Math.pow((Math.abs(x) - 0.22) / 0.07, 2)), n = noise2(x * 9 + 20, Math.atan2(y, z) * 3.2 + 9) * 0.13 + noise2(x * 20, Math.atan2(y, z) * 8 + 50) * 0.05; p.setXYZ(i, x * 1.55, y * (0.72 + n) * pinch, z * (0.95 + n) * pinch); uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.6); } g.computeVertexNormals();
      k.add(S('canvas'), g); for (const x of [-0.34, 0.34]) k.add(rope, new THREE.TorusGeometry(0.385, 0.03, 7, 24).rotateY(Math.PI / 2).scale(1, 0.84, 1.06), mat4(x, 0, 0)); k.cyl(old, 0.045, 0.06, 2.3, mat4(0, 0.3, 0.05, 0, 1, 0, Math.PI / 2 + 0.05), 9);
    }
    const g = k.done(); g.traverse(o => { if (o.geometry) o.geometry.userData.shared = true; }); cache.set(kind, g);
  }
  return cache.get(kind).clone();
}
const FLOAT = { crate: [-0.12, 0.5, 0.3], barrel: [-0.08, 1.5, 0.2], drum: [-0.05, 1.45, 0.3], pallet: [0.02, 0.05, 0.05], hatch: [0.05, 0.08, 0.1], sail: [0.02, 0.05, 0.15], chest: [0, 0.2, 0.12] };

export function createSalvage(ctx, vessel) {
  const group = new THREE.Group(), items = new Map(); let uid = 0, spawnT = 0, onGot = null; const v3 = new THREE.Vector3();
  const stage = () => Math.max(0, HULLS.findIndex(h => h.id === ctx.state.data.boat));
  function choose() {
    // the sea is kind: it leans toward what the next upgrade is short of
    const g = nextGoal(ctx.state.data), m = ctx.state.data.materials, list = Object.entries(KINDS).map(([id, k]) => { let w = k.w; if (g) for (const [q, n] of Object.entries(k.mats)) if ((g.cost[q] || 0) > m[q] && n >= 2) w *= 1.8; return [id, w]; });
    let t = Math.random() * list.reduce((a, b) => a + b[1], 0); for (const [id, w] of list) if ((t -= w) <= 0) return id; return 'crate';
  }
  function spawn(near, kind = choose()) {
    const a = vessel.v > 2 ? vessel.yaw + (Math.random() - 0.5) * 1.0 : Math.random() * 6.283, d = near ? 14 + Math.random() * 60 : 90 + Math.random() * 90;
    const x = vessel.pos.x + Math.sin(a) * d, z = vessel.pos.z + Math.cos(a) * d;
    if (ctx.world.current && ctx.sea.open?.depthAt(x, z) > -5) return;
    add(kind, x, z);
  }
  function add(kind, x, z) {
    const object = flotsamModel(ctx, kind), f = FLOAT[kind], id = 'flotsam' + (++uid), it = { id, kind, object, pos: new THREE.Vector3(x, 0, z), spin: Math.random() * 6.283, sr: (Math.random() - 0.5) * 0.12, tilt: f, held: false, radius: KINDS[kind].r + 0.9, r: Math.random() * 100, fly: 0 };
    object.rotation.order = 'YXZ'; group.add(object); items.set(id, it);
    it.onReel = () => collect(it, 'line'); ctx.events.emit('fishing:target', it); return it;
  }
  function drop(it) { items.delete(it.id); group.remove(it.object); ctx.events.emit('fishing:target:remove', { id: it.id }); }
  function collect(it) {
    if (it.fly) return; it.fly = 0.001; it.from = it.object.position.clone(); ctx.events.emit('fishing:target:remove', { id: it.id });
    const mul = YIELD[stage()], got = {}, m = ctx.state.data.materials; for (const [k, n] of Object.entries(KINDS[it.kind].mats)) { got[k] = Math.max(1, Math.round(n * mul * (0.85 + Math.random() * 0.4))); m[k] += got[k]; }
    let cash = 0; if (it.kind === 'chest') { cash = Math.round((500 + Math.random() * 900) * (1 + stage() * 0.5)); ctx.state.earn(cash); }
    ctx.state.data.stats.salvaged = (ctx.state.data.stats.salvaged || 0) + 1; ctx.state.save(); ctx.fx.splash?.(it.pos, 0.7); ctx.events.emit('sfx', { name: 'salvage' }); ctx.events.emit('salvage', { kind: it.kind, name: KINDS[it.kind].name, got, cash }); onGot?.(it, got, cash);
  }
  return {
    group, items, add, collect, set onGot(f) { onGot = f; },
    seed(n) { for (let i = 0; i < n; i++) spawn(true); },
    nearest(p, max, ok) { let b = null, bd = max; for (const it of items.values()) { if (it.fly || it.held || ok && !ok(it)) continue; const d = Math.hypot(it.pos.x - p.x, it.pos.z - p.z); if (d < bd) { bd = d; b = it; } } return b; },
    update(dt, t, { crane = false } = {}) {
      spawnT -= dt; if (items.size < 16 && spawnT <= 0) { spawnT = vessel.v > 2 ? 1 : 3.5; spawn(items.size < 5); }
      const cur = 0.5 + 0.12 * Math.sin(t * 0.05), ca = 0.8 + Math.sin(t * 0.011) * 0.6;
      for (const it of [...items.values()]) {
        const o = it.object, dv = Math.hypot(it.pos.x - vessel.pos.x, it.pos.z - vessel.pos.z);
        if (it.fly) { // an arc over the rail
          it.fly += dt * 1.5; const q = Math.min(1, it.fly), h = vessel.boat.helm; vessel.toWorld(h.x * 0.3, h.y + 0.15, h.z * 0.3, v3); if (ctx.mode !== 'sail') { const p = ctx.player.pos, dx = it.from.x - p.x, dz = it.from.z - p.z, m = Math.hypot(dx, dz) || 1; v3.set(p.x + dx / m * 1.5, p.y + 0.1, p.z + dz / m * 1.5); } o.position.lerpVectors(it.from, v3, q); o.position.y += Math.sin(q * Math.PI) * (ctx.mode === 'sail' ? 2.2 + vessel.width * 0.2 : 0.9); o.rotation.x += dt * 2; o.scale.setScalar(clamp((1 - q) * 1.8)); if (q < 0.4 && Math.random() < 0.4) ctx.fx.drip?.(o.position);
          if (it.fly >= 1) { items.delete(it.id); group.remove(o); } continue;
        }
        if (it.held) { const k = it.pos.x + it.pos.z; it.stuck = k === it.lastK ? (it.stuck || 0) + dt : 0; it.lastK = k; if (it.stuck > 4) it.held = false; } // the line let go
        if (!it.held) {
          it.pos.x += Math.sin(ca) * cur * dt; it.pos.z += Math.cos(ca) * cur * dt; it.spin += it.sr * dt;
          const l = vessel.toLocal(it.pos.x, it.pos.z), hw = vessel.width / 2 + 0.7, hl = vessel.length / 2 + 0.7; // the hull shoulders it aside
          if (Math.abs(l.x) < hw && Math.abs(l.z) < hl) { const s = Math.sign(l.x) || 1, push = (hw - Math.abs(l.x)) * Math.min(1, dt * 6), c = Math.cos(vessel.yaw), n = Math.sin(vessel.yaw); it.pos.x += c * s * push; it.pos.z -= n * s * push; it.sr += s * dt * 0.5; }
          it.sr *= Math.exp(-dt * 0.05);
        }
        const y = ctx.water.heightAt(it.pos.x, it.pos.z, t) || 0; it.pos.y = y;
        const hx = ctx.water.heightAt(it.pos.x + 0.6, it.pos.z, t) - y, hz = ctx.water.heightAt(it.pos.x, it.pos.z + 0.6, t) - y;
        o.position.set(it.pos.x, y + it.tilt[0] + Math.sin(t * 1.3 + it.r) * 0.035, it.pos.z);
        o.rotation.set(-hz * 0.9 + it.tilt[2] + Math.sin(t * 0.9 + it.r) * 0.07, it.spin, hx * 0.9 + it.tilt[1] + Math.cos(t * 0.75 + it.r) * 0.07);
        if (crane && dv < vessel.length / 2 + 18) collect(it); else if (dv > 230 && !it.held) drop(it);
        if (Math.random() < dt * 0.35 && dv < 60) ctx.fx.ripple?.(it.pos, 0.7);
      }
    },
    dispose() { for (const it of [...items.values()]) drop(it); },
  };
}
