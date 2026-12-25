// Aisle of the Damned: what the ground's tricks look like (the rules are js/hazards.js). js/vfx.js makes one of these and
// hands it its own primitives (K), so everything here lands in the same few draw calls as the rest of the effects.
//   const hv = createGroundFx(K, { scene, G, SP, DC });  hv.event(ev)  one { type: 'ground' }   hv.frame(dt)  every frame
// The special ground itself is drawn by each dungeon's own floor (caveField(p).b, docs/DUNGEONS-2.md). A dungeon whose pack
// has no floor shader of its own gets the plain one in js/ground-look.js.
import * as THREE from 'three';
import { caveMaterial } from './cave-view.js';
import { spawn, preload } from './models.js';
import { TUNE } from './hazards.js';

const rnd = (a, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), rs = a => (Math.random() * 2 - 1) * a, TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

// a puffball: a short foot, a round body, a puckered mouth on top
function puffGeo() {
  const pts = [[0, 0], [0.2, 0], [0.17, 0.1], [0.2, 0.17], [0.38, 0.3], [0.46, 0.5], [0.42, 0.7], [0.28, 0.86], [0.13, 0.93], [0.1, 0.99], [0.06, 0.96], [0, 0.9]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 14); g.computeVertexNormals(); return g;
}

export function createGroundFx(K, { scene, G, SP, DC }) {
  const { PS, PD, spr, dec, burst, ringG, ringB, sparks, puffs, debris, rise, iconPop, stain, spray, splash, chunks, lamp, shake, RB, amt, chestY, headY, ent, bodyR } = K;
  let hz = null, group = null, puffM = null, carts = [], tracks = [], t = 0, acc = 0, zt = 0, stepD = 0, lx = 0, lz = 0, side = 1, arcT = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  function leave() { if (!group) return; scene.remove(group); puffM?.geometry.dispose(); puffM?.material.dispose(); group = puffM = null; carts = []; tracks = []; }
  function enter() {
    leave(); hz = G.haz; if (!hz) return;
    group = new THREE.Group(); group.name = 'ground-things'; scene.add(group); lx = G.hero?.x || 0; lz = G.hero?.z || 0;
    if (hz.puffs.length) {
      const m = caveMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }), { key: 'puffball', fragment: 'diffuseColor.rgb *= 0.72 + 0.4 * caveNoise(vCave.xz * 9.0 + vCave.y * 7.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 0.8), smoothstep(0.62, 0.7, caveNoise(vCave.xz * 14.0 + vCave.y * 11.0)) * 0.6);', emissive: 'totalEmissiveRadiance += vColor.rgb * vColor.rgb * 0.55 * smoothstep(0.05, 0.7, vCave.y);' });
      puffM = new THREE.InstancedMesh(puffGeo(), m, hz.puffs.length); puffM.castShadow = puffM.receiveShadow = true; puffM.frustumCulled = false; puffM.name = 'puffballs';
      hz.puffs.forEach((p, i) => puffM.setColorAt(i, C.set(0x4fae90))); group.add(puffM);
    }
    if (hz.carts.length) { preload(['fix_cart']); for (const c of hz.carts) { const o = spawn('fix_cart', {}); o.position.set(c.x, 0, c.z); o.rotation.y = c.yaw; group.add(o); carts.push(o); } }
  }

  const flakes = (x, y, z, n, vx, vz, c = 0xe8f8ff, size = 0.13) => { n = amt(n); for (let k = 0; k < n; k++) { const i = spr(k % 3 ? SP.dot : SP.flake, x + rs(0.16), y + rnd(0.1), z + rs(0.16), vx * rnd(0.3, 1) + rs(0.9), rnd(0.5, 2.6), vz * rnd(0.3, 1) + rs(0.9), rnd(0.35, 0.75), size * rnd(0.6, 1.5), size * 0.3, c, 0xffffff, 0.95, 0.35); PS.grav[i] = -7; PS.drag[i] = 1.4; PS.bnc[i] = 1; PS.vr[i] = rs(6); } };
  const bolt = (x0, y0, z0, x1, y1, z1, w, life = 0.16, c = 0x8ad8ff) => { const n = 5; let px = x0, py = y0, pz = z0; for (let k = 1; k <= n; k++) { const u = k / n, j = k < n ? 0.28 : 0, x = x0 + (x1 - x0) * u + rs(j), y = y0 + (y1 - y0) * u + rs(j), z = z0 + (z1 - z0) * u + rs(j); RB.path({ x0: px, z0: pz, x1: x, z1: z, y0: py, y1: y, st: 7, c, c2: 0xffffff, w, life, add: 0.6, fade: 0.7 }); px = x; py = y; pz = z; } };
  const near = (x, z) => G.hero && Math.hypot(x - G.hero.x, z - G.hero.z) < 40;

  function event(ev) {
    if (!near(ev.x, ev.z)) return;
    const { x, z } = ev;
    switch (ev.what) {
      case 'enter':
        if (ev.ground === 'mud') { stain(DC.splat, x, z, 1.3, 0x3a2414, 4); spray(x, 0.15, z, 0, 0, 7, 0x4a2e1a, 3, 0.13); }
        else if (ev.ground === 'ice') flakes(x, 0.05, z, 5, 0, 0);
        else if (ev.ground === 'lint') puffs(x, 0.12, z, 3, 0xf2eefc, 0.9, 0.8, 0.5, 0.5, 0.7);
        break;
      case 'bump': {                                    // into the wall: a puff of frost off it, and a few splinters
        const c = ev.ground === 'wax' ? 0xe8d8b8 : 0xe4f4ff, k = 0.6 + ev.s * 0.7;
        puffs(x, 0.7, z, 5, c, 1.3 * k, 0.6, 0.5, 0.5, 0.85); ringB(x, 0.9, z, 0.3, 1.5 * k, c, 0.22, 0.7);
        if (ev.ground === 'ice') { debris(x, 0.9, z, 5, SP.shard, 0xbfe6ff, 2.6, 0.2, 0.7); flakes(x, 0.8, z, 8, ev.nx * 2.5, ev.nz * 2.5); }
        if (ev.id === G.hero?.id) shake(0.1 * ev.s, x, z); break;
      }
      case 'dash': for (let k = 0; k < 3; k++) flakes(x - ev.dx * k * 0.5, 0.08, z - ev.dz * k * 0.5, 5, ev.dx * 3, ev.dz * 3, ev.ground === 'wax' ? 0xfff0d0 : 0xe8f8ff); break;
      case 'past': puffs(x, 0.2, z, 4, 0xe4f4ff, 1.4, 0.6, 0.6, 0.5, 0.8); break;
      case 'free': spray(x, 0.3, z, 0, 0, 12, 0x4a2e1a, 5, 0.16); stain(DC.splatB, x, z, 1.7, 0x3a2414, 4); ringG(x, z, 0.5, 2.4, 0x8a5a34, 0.32, 0.7); break;
      case 'creak': { const i = dec(DC.crack, x, z, 2.6, 1.2, 2.3, 0xe8f8ff, 0xcfeaff, 0.9, 0.25); PD.rot[i] = rnd(TAU); PD.grow[i] = 5; PD.fin[i] = 0; PD.fout[i] = 0.6; flakes(x, 0.05, z, 6, 0, 0, 0xffffff, 0.09); break; }
      case 'crackle': { const i = dec(DC.crack, x + rs(0.4), z + rs(0.4), 2.2, 0.5, 1.3, 0xe8f8ff, 0xcfeaff, 0.7, 0.25); PD.rot[i] = rnd(TAU); PD.grow[i] = 4; PD.fin[i] = 0; break; }
      case 'swell': iconPop(SP.bang, x, 1.7, z, 0xd8ff70, 0.7, Math.min(0.8, ev.dur)); rise(x, z, 6, SP.dot, 0xb8ffd8, 0.4, 0.4, 0.9, 0.12, 0.8, -1, 0.6, 1); break;
      case 'burst':
        puffs(x, 0.7, z, 9, 0x6adcb0, 2, 1.1, ev.r * 0.62, 0.7, 0.75); puffs(x, 0.4, z, 5, 0xc8f088, 1.5, 0.9, ev.r * 0.8, 0.4, 0.6); burst(x, 0.7, z, 1.9, 0xc8ffb0, 0.18);
        ringG(x, z, 0.5, ev.r * 2, 0x90ffc8, 0.38, 0.85); lamp(x, 0.8, z, 0x70ffc0, 0.9); rise(x, z, 16, SP.dot, 0xa8ffd8, ev.r * 0.9, 0.2, 1.3, 0.13, 1.7, -1, 0.7, 0.7); break;
      case 'alight': burst(x, 0.4, z, 1.5, 0xff9030, 0.16); lamp(x, 0.4, z, 0xff7020, 0.6); break;
      case 'douse': puffs(x, 0.5, z, 5, 0xd8d4d0, 1.2, 0.8, 0.5, 1, 0.8); ringG(x, z, 0.4, 2.2, 0xffe0b0, 0.3, 0.7); break;
      case 'static': { const e = ent(ev.id); ringB(x, 0.8, z, 0.2, 0.7, 0x8ad8ff, 0.2, 0.7); if (e) bolt(x + rs(0.4), 0.1, z + rs(0.4), x, 0.9, z, 0.05); break; }
      case 'charged': ringB(x, 1, z, 0.3, 2, 0xa8e8ff, 0.3, 0.9); ringG(x, z, 0.4, 2.4, 0x8ad8ff, 0.35, 0.8); for (let k = 0; k < 4; k++) bolt(x + rs(0.8), 0.1, z + rs(0.8), x, 1.2, z, 0.06, 0.22); lamp(x, 1, z, 0x80c8ff, 0.7); break;
      case 'zap': {
        for (let k = 1; k < ev.pts.length; k++) {
          const a = ev.pts[k - 1], b = ev.pts[k], y0 = k === 1 ? 1.2 : 0.9;
          K.after((k - 1) * 0.07, () => { bolt(a[0], y0, a[1], b[0], 0.9, b[1], 0.13, 0.26); bolt(a[0], y0, a[1], b[0], 0.9, b[1], 0.06, 0.32, 0xc8a8ff); burst(b[0], 0.9, b[1], 1.3, 0xbfe8ff, 0.16); sparks(b[0], 0.9, b[1], 7, 0xffffff, 0x70b8ff, 5, 0.09, 0.35); });
        }
        lamp(x, 1, z, 0x80c8ff, 1.1); shake(0.16, x, z); break;
      }
      case 'racket': for (let k = 0; k < 2; k++) K.after(k * 0.12, () => ringG(x, z, 1, ev.r * 2, 0xffe6b0, 0.6, 0.5)); chunks(x, 0.15, z, 5, 0xe6dcc6, 3, 0.09); break;
      case 'stir': { const m = ent(ev.id); if (m) iconPop(SP.curl, x + 0.3, headY(m), z, 0xffe0a0, 0.5, 0.6); break; }
      case 'wake': { const m = ent(ev.id); if (m) iconPop(SP.bang, x, headY(m) + 0.2, z, 0xff5030, 0.95, 0.9, 0, ev.id); break; }
      case 'shove': puffs(x, 0.12, z, 3, 0xd8ccb8, 0.9, 0.4, 0.4, 0.3, 0.7); sparks(x, 0.1, z, 4, 0xffffff, 0xffd070, 3, 0.07, 0.25); break;
      case 'clang': sparks(x, 0.5, z, 10, 0xffffff, 0xffc050, 5, 0.1, 0.35); burst(x, 0.5, z, 1.1, 0xffe0a0, 0.14); break;
      case 'crash': burst(x, 0.8, z, 2.3, 0xffd890, 0.2, SP.pow); sparks(x, 0.7, z, 14, 0xffffff, 0xffb040, 6, 0.11, 0.4); ringG(x, z, 0.5, 3, 0xffd890, 0.3, 0.8); shake(0.24 * ev.s, x, z); break;
      default: break;
    }
  }

  // ---- every frame
  function frame(dt) {
    if (G.haz !== hz) enter();
    if (!hz || !G.hero) return;
    t += dt;
    const h = G.hero, b = hz.body(h), now = G.world.t, on = hz.under, moved = Math.hypot(h.x - lx, h.z - lz), v = Math.min(12, dt > 0 ? moved / dt : 0); lx = h.x; lz = h.z;
    if (hz.slick) slides(dt);
    if (h.alive && moved < 2) {
      stepD += moved;
      if (stepD > 0.8) { stepD = 0; side = -side; const a = h.moving && h.move ? Math.atan2(h.move.x, h.move.y) : h.face || 0, x = h.x + Math.cos(a) * 0.16 * side, z = h.z - Math.sin(a) * 0.16 * side; foot(on, x, z, v); }
      if (b.heat > 0.05 || b.burn > 0) heat(b, h, dt);
      if (b.charge) charge(b, h, dt);
    }
    // footprints of frost on the clear bridges, going from the oldest
    const F = G.floor?.steps; if (F?.length) for (const s of F) { const u = (now - s.t) / 16; if (u > 1 || u < 0) continue; const k = Math.min(1, (1 - u) * 2.2); PD.immFlat(DC.disc, s.x, 0.05, s.z, 0.17, 0.4, s.a, 0xeaf8ff, 0.85 * k, 0.15); PD.immFlat(DC.frost, s.x, 0.052, s.z, 0.75 * Math.min(1, 0.4 + u * 14), 0.75 * Math.min(1, 0.4 + u * 14), s.a, 0xdff4ff, 0.7 * k, 0.2); }
    if (puffM) puffs3d(dt);
    for (let i = 0; i < carts.length; i++) { const c = hz.carts[i], o = carts[i], w = Math.hypot(c.vx, c.vz); o.position.set(c.x, 0, c.z); o.rotation.set(0, c.yaw, w > 0.5 ? Math.sin(t * 31 + i) * 0.012 * Math.min(1, w / 6) : 0); if (w > 3) track(c.x, c.z, 0.28, c.yaw, 0xfff4dc, 0.35, c, dt); }
    if (hz.kind === 'bones') sleep(dt, h);
  }
  function foot(on, x, z, v) {
    switch (on) {
      case 'mud': stain(Math.random() < 0.5 ? DC.splat : DC.splatB, x, z, rnd(0.6, 0.9), 0x2e1c10, 5); spray(x, 0.1, z, 0, 0, 4, 0x4a2e1a, 2.4, 0.1); break;
      case 'bones': if (v > TUNE.bones.quiet) { chunks(x, 0.08, z, 3, 0xe6dcc6, 1.8, 0.06); ringG(x, z, 0.3, 1.2 + v * 0.25, 0xffecc0, 0.3, 0.35 + 0.4 * hz.noise); } break;
      case 'spores': rise(x, z, 3, SP.dot, 0x90f0c8, 0.25, 0.05, 0.2, 0.09, 1.1, -1, 0.7, 0.7); break;
      case 'embers': sparks(x, 0.08, z, 5, 0xffe080, 0xff5010, 2.2, 0.07, 0.5); puffs(x, 0.1, z, 1, 0x4a4040, 0.6, 0.6, 0.2, 0.8, 0.5); break;
      case 'lint': puffs(x, 0.1, z, 2, 0xf2eefc, 0.65, 0.9, 0.3, 0.5, 0.65); break;
      default: break;
    }
  }
  // skating: two scratched lines behind the feet, spray off the outside edge
  function track(x, z, w, a, c, alpha, o, dt) {
    if (o.lx !== undefined && Math.hypot(x - o.lx, z - o.lz) < 1.5) { o.ld = (o.ld || 0) + Math.hypot(x - o.lx, z - o.lz); if (o.ld > 0.3) { const vx = x - o.sx, vz = z - o.sz, l = Math.hypot(vx, vz), s = Math.atan2(vx, vz); for (const q of [-1, 1]) tracks.push({ x: (x + o.sx) / 2 + Math.cos(a) * w * q * 0.5, z: (z + o.sz) / 2 - Math.sin(a) * w * q * 0.5, l: l * 1.25, a: s, t, c, k: alpha }); o.ld = 0; o.sx = x; o.sz = z; } } else { o.sx = x; o.sz = z; o.ld = 0; }
    o.lx = x; o.lz = z;
  }
  const wake = new Map();
  function slides(dt) {
    while (tracks.length && (tracks.length > 170 || t - tracks[0].t > 7)) tracks.shift();
    for (const s of tracks) { const k = clamp((7 - (t - s.t)) / 3); PD.immFlat(DC.disc, s.x, 0.045, s.z, 0.07, s.l, s.a, s.c, s.k * k, 0.1); }
    for (const [id, b] of hz.bodies) {
      const e = ent(id); if (!e || !near(e.x, e.z)) { wake.delete(id); continue; }
      let o = wake.get(id); if (!o) wake.set(id, o = { a: 0 });
      const v = Math.hypot(b.vx, b.vz), k = Math.max(e.skid || 0, b.past > 0 ? 1 : 0), ice = hz.kind === 'ice', big = e.boss ? 2 : 1;
      if (!(b.slid || b.past > 0) || v < 1.2) { o.lx = undefined; continue; }
      track(e.x, e.z, 0.32 * big, e.face || 0, ice ? 0xffffff : 0xfff2d4, ice ? 0.3 + 0.55 * k : 0.12 + 0.3 * k, o, dt);
      if (k > 0.18) {
        o.a += dt * k * v * (ice ? 9 : 2.5) * big; let n = Math.floor(o.a); o.a -= n;
        if (n) { const dx = b.vx / v, dz = b.vz / v; flakes(e.x + dx * 0.3, 0.05, e.z + dz * 0.3, Math.min(n, 6), b.vx * 0.55, b.vz * 0.55, ice ? 0xe4f6ff : 0xfff0d0, ice ? 0.12 : 0.07); }
        if (ice && Math.random() < dt * 9 * k) puffs(e.x + b.vx * 0.05, 0.08, e.z + b.vz * 0.05, 1, 0xdff0fa, 0.9 * big, 0.5, 0.2, 0.5, 0.55);
      }
    }
  }
  function heat(b, h, dt) {
    const k = b.burn > 0 ? 1 : b.heat;
    PD.immFlat(DC.disc, h.x, 0.07, h.z, 1.1 + k * 0.6, 1.1 + k * 0.6, 0, 0xff5a10, 0.25 + 0.45 * k * (0.8 + 0.2 * Math.sin(t * 16)), 0.8);
    acc += dt * (b.burn > 0 ? 16 : 5 * k);
    while (acc > 1) { acc--; const a = rnd(TAU), i = b.burn > 0 ? spr(Math.random() < 0.5 ? SP.fire1 : SP.fire3, h.x + Math.cos(a) * 0.26, rnd(0.12, 0.55), h.z + Math.sin(a) * 0.26, rs(0.3), rnd(0.9, 1.9), rs(0.3), rnd(0.3, 0.5), 0.55, 0.9, 0xff9428, 0xc01806, 1, 0.12) : spr(SP.dot, h.x + Math.cos(a) * 0.3, 0.1, h.z + Math.sin(a) * 0.3, rs(0.3), rnd(1, 2), rs(0.3), 0.5, 0.1, 0.03, 0xffc060, 0xff5010, 1, 0.8); PS.fout[i] = 0.7; }
  }
  function charge(b, h, dt) {
    const k = b.charge / TUNE.lint.stacks, full = k >= 1;
    if (full) PD.immFlat(DC.ring, h.x, 0.06, h.z, 1.9 + 0.15 * Math.sin(t * 9), 1.9 + 0.15 * Math.sin(t * 9), t * 2, 0x8ad8ff, 0.75, 0.6);
    arcT -= dt * (1 + k * 3); if (arcT > 0) return; arcT = rnd(0.35, 0.7);
    const a = rnd(TAU), r = 0.45, y = rnd(0.2, 1.5); bolt(h.x + Math.cos(a) * r, y, h.z + Math.sin(a) * r, h.x + Math.cos(a + 1.4) * r, y + rnd(0.2, 0.5), h.z + Math.sin(a + 1.4) * r, full ? 0.06 : 0.035, 0.14);
  }
  function puffs3d(dt) {
    const P = hz.puffs, N = TUNE.spores;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], ph = i * 2.4 + t; let s = p.s * 0.78, y = 1, g = 0;
      if (p.state === 'ready') { s *= 1 + 0.03 * Math.sin(ph * 1.6); g = 0.12 + 0.06 * Math.sin(ph * 1.1); }
      else if (p.state === 'swell') { const u = 1 - p.t / (p.fuse || 1), w = Math.sin(t * (14 + u * 26)) * 0.05 * u; s *= 1 + 0.75 * u * u + w; y = 1 - 0.12 * u + w; g = 0.2 + 1.1 * u; if (near(p.x, p.z)) K.zone(p.x, p.z, TUNE.spores.r * (0.72 + 0.28 * p.s), u, 0x9cf060); }
      else { const u = 1 - p.t / N.grow; s *= u < 0.08 ? 0.5 : 0.35 + 0.65 * u; y = u < 0.5 ? 0.35 + u * 1.3 : 1; g = 0; }
      Q.setFromAxisAngle(UP, i * 2.1); puffM.setMatrixAt(i, M.compose(V.set(p.x, 0, p.z), Q, S.set(s, s * y, s)));
      puffM.setColorAt(i, C.setRGB(0.3 + g * 0.9, 0.55 + g * 1.1, 0.44 + g * 0.55));
    }
    puffM.instanceMatrix.needsUpdate = true; puffM.instanceColor.needsUpdate = true;
  }
  function sleep(dt, h) {
    zt -= dt; if (zt > 0) return; zt = 0.42;
    const n = hz.noise;
    for (const m of G.world.ents) if (m.sleeping && m.alive && Math.hypot(m.x - h.x, m.z - h.z) < 26 && Math.random() < 0.4) { const i = spr(SP.zzz, m.x + 0.25, headY(m), m.z, 0.25, 0.6, 0, 2, 0.4, 0.95, n > 0.5 ? 0xffd080 : 0xcfe0ff, 0x8aa8ff, 0.95, 0.15); PS.rot[i] = rs(0.3); PS.fin[i] = 0.2; }
  }
  return { event, frame, clear: () => { tracks = []; } };
}
