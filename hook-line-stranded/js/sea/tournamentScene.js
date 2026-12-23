// Everything of a tournament you can see on the water: the committee barge (weigh-in scale, judge, scoreboard, signal
// flags, course marks), the rival boats with their anglers, and fireworks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kit, mat4, softTexture } from './sea-kit.js';
import { createBoat } from './boats.js';
import { createVendor } from '../characters/vendors.js';
import { rng, damp, disposeTree } from '../core/util.js';
import { RIVALS } from './tournamentData.js';

const ANGLER_AT = 60; // metres from you to a rival's station

function clothTexture(draw, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// flutter in the vertex shader; the hoist edge (x = 0) stays put
function waving(mat, amp = 0.12) {
  const time = { value: 0 }; mat.userData.time = time;
  mat.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = 0.0;\n#ifdef USE_INSTANCING\nph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 2.3;\n#endif
    transformed.z += sin(position.x * 7.0 - uT * 6.5 + ph) * ${amp.toFixed(3)} * smoothstep(0.0, 0.6, position.x) + sin(position.x * 13.0 + position.y * 4.0 - uT * 9.0 + ph) * ${(amp * 0.3).toFixed(3)} * position.x;`); };
  return mat;
}
// lettering that reads the right way round from either side
function bothWays(front) { const back = front.clone(), uv = back.attributes.uv, n = back.attributes.normal, ix = [...back.index.array]; for (let i = 0; i < uv.count; i++) { uv.setX(i, 1 - uv.getX(i)); n.setZ(i, -n.getZ(i)); } for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; back.setIndex(ix); return mergeGeometries([front, back]); }
const SIGNALS = [['#f4f1e6', '#1f4fa3'], ['#c8281f', '#f4f1e6'], ['#f2c12e', '#1b1b1b'], ['#1f4fa3', '#f2c12e'], ['#f4f1e6', '#c8281f'], ['#1b1b1b', '#f2c12e']];
function signalAtlas() {
  return clothTexture((g, w, h) => {
    const s = w / 6;
    SIGNALS.forEach(([a, b], i) => {
      const x = i * s; g.fillStyle = a; g.fillRect(x, 0, s, h); g.fillStyle = b;
      if (i === 0) g.fillRect(x + s * 0.3, h * 0.3, s * 0.4, h * 0.4); if (i === 1) g.fillRect(x + s * 0.5, 0, s * 0.5, h);
      if (i === 2) { g.beginPath(); g.arc(x + s / 2, h / 2, s * 0.24, 0, 7); g.fill(); } if (i === 3) { g.fillRect(x, h * 0.36, s, h * 0.28); g.fillRect(x + s * 0.36, 0, s * 0.28, h); }
      if (i === 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s, h); g.lineTo(x + s, h * 0.72); g.lineTo(x + s * 0.28, 0); g.fill(); g.beginPath(); g.moveTo(x + s, 0); g.lineTo(x, h); g.lineTo(x, h * 0.72); g.lineTo(x + s * 0.72, 0); g.fill(); }
      if (i === 5) { g.fillRect(x, 0, s / 2, h / 2); g.fillRect(x + s / 2, h / 2, s / 2, h / 2); }
    });
    for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(0, y, w, 1); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(70,45,20,.05)'; g.beginPath(); g.arc(i * 97 % w, i * 53 % h, 5 + i % 16, 0, 7); g.fill(); }
  }, 768, 128);
}

// one figure, one draw call: boots, trousers, jacket, arms on the rod, a face, a hat
function angler(v, r) {
  const parts = [], paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i++) { const s = 0.82 + 0.18 * Math.sin(p.getY(i) * 31 + p.getX(i) * 17); a[i * 3] = k.r * s; a[i * 3 + 1] = k.g * s; a[i * 3 + 2] = k.b * s; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); };
  const L = (pts, seg = 18, sx = 1, sz = 1) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(pts.length * 4), seg).scale(sx, 1, sz);
  const limb = (a, b, r0, r1) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), g = new THREE.CapsuleGeometry(1, 0.001, 5, 12); const p = g.attributes.position, len = d.length(); for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0, R = up ? r1 : r0; p.setXYZ(i, p.getX(i) * R, p.getY(i) * R + (up ? len : 0), p.getZ(i) * R); } g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...a); g.computeVertexNormals(); return g; };
  const kid = v === RIVALS.pip ? 0.78 : 1, skin = [0xc99372, 0x8a5a3c, 0xe0b496, 0x6b4430][Math.floor(r() * 4)];
  for (const s of [-1, 1]) { paint(limb([s * 0.12, 0.1, 0.02], [s * 0.1, 0.82, 0], 0.068, 0.095), 0x39414a); paint(new THREE.SphereGeometry(0.09, 12, 8).scale(0.8, 0.75, 1.5).translate(s * 0.12, 0.06, 0.05), 0x1f1a16); }
  paint(L([[0, 0.78], [0.19, 0.8], [0.18, 0.98], [0.21, 1.2], [0.23, 1.36], [0.15, 1.46], [0.07, 1.5], [0, 1.5]], 22, 1, 0.68), v.shirt);
  for (const s of [-1, 1]) { paint(limb([s * 0.22, 1.36, 0], [s * 0.27, 1.12, 0.14], 0.066, 0.052), v.shirt); paint(limb([s * 0.27, 1.12, 0.14], [s * 0.05, 1.1, 0.36 + s * 0.06], 0.05, 0.038), v.shirt); paint(new THREE.SphereGeometry(0.044, 10, 8).translate(s * 0.045, 1.1, 0.38 + s * 0.06), skin); }
  paint(limb([0, 1.46, 0], [0, 1.56, 0.01], 0.052, 0.05), skin); paint(new THREE.SphereGeometry(0.105, 18, 14).scale(0.88, 1.14, 0.98).translate(0, 1.66, 0.015), skin);
  paint(new THREE.SphereGeometry(0.022, 8, 6).translate(0, 1.65, 0.12), skin);
  paint(L([[0, 1.84], [0.09, 1.83], [0.112, 1.76], [0.115, 1.72], [0.19, 1.7], [0.205, 1.705], [0.115, 1.735], [0, 1.735]], 24), v.hat);
  paint(new THREE.CylinderGeometry(0.004, 0.016, 2.3, 6).rotateX(0.95).translate(0, 1.72, 1.2), 0x2a2320);
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3]]) { const a = new Float32Array(n * s); let o = 0; for (const g of parts) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, s)); }
  const m = new THREE.Mesh(out, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); m.castShadow = true; m.scale.setScalar(kid); return m;
}

export function createScene(ctx) {
  const heightAt = (x, z) => ctx.water?.heightAt?.(x, z) || 0, flags = new Set();
  let barge = null, fleet = [], fire = null;
  const S = (n, o) => ctx.surfaces.get(n, o);

  function buildBarge(x, z, yaw, host) {
    const g = new THREE.Group(), r = rng(41), k = kit(), W = 9, L = 6.4, Y = 0.92;
    const old = S('old_planks'), plank = S('planks'), iron = S('iron'), brass = S('brass'), rope = S('rope'), red = S('painted_wood', { tint: 0xb8402c }), white = S('painted_wood', { tint: 0xe9e2cf });
    // deck of separate boards on two pontoons of barrels
    for (let i = 0, n = 28; i < n; i++) { const w = W / n; k.box(i % 5 === 2 ? plank : old, w - 0.018 - r() * 0.014, 0.075, L + (r() - 0.5) * 0.22, mat4(-W / 2 + w * (i + 0.5), Y - 0.04 + r() * 0.014, (r() - 0.5) * 0.08, (r() - 0.5) * 0.008), 0.012); }
    for (const zz of [-2.7, 0, 2.7]) k.box(old, W - 0.1, 0.22, 0.2, mat4(0, Y - 0.19, zz), 0.02);
    for (const zz of [-2.2, 2.2]) for (let i = 0; i < 7; i++) { const bx = -3.9 + i * 1.3, col = i % 3 ? S('rust') : S('painted_wood', { tint: 0x2f6f87 }); k.at(mat4(bx, 0.26, zz, (r() - 0.5) * 0.06, 1, 0, Math.PI / 2), q => { q.cyl(col, 0.42, 0.42, 1.12, mat4(0, 0, 0), 26); for (const h of [-0.54, -0.18, 0.18, 0.54]) q.add(iron, new THREE.TorusGeometry(0.425, 0.02, 8, 30).rotateX(Math.PI / 2), mat4(0, h, 0)); }); }
    // corner posts, sagging rope rail (open at the front, where the fish come aboard)
    const posts = [[-W / 2 + 0.16, -L / 2 + 0.16], [0, -L / 2 + 0.16], [W / 2 - 0.16, -L / 2 + 0.16], [W / 2 - 0.16, 0], [W / 2 - 0.16, L / 2 - 0.16], [-W / 2 + 0.16, 0], [-W / 2 + 0.16, L / 2 - 0.16]];
    for (const [px, pz] of posts) { k.cyl(old, 0.065, 0.08, 1.15, mat4(px, Y + 0.55, pz, r() * 3, 1, (r() - 0.5) * 0.04, (r() - 0.5) * 0.04), 12); k.add(white, new THREE.SphereGeometry(0.085, 14, 10), mat4(px, Y + 1.14, pz)); }
    const sag = (a, b, drop, rad = 0.016) => { const p = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push(new THREE.Vector3().lerpVectors(a, b, u).add(new THREE.Vector3(0, -Math.sin(u * Math.PI) * drop, 0))); } const c = new THREE.CatmullRomCurve3(p); k.add(rope, new THREE.TubeGeometry(c, 24, rad, 7)); return c; };
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6]]) for (const h of [0.55, 1.02]) sag(new THREE.Vector3(posts[a][0], Y + h, posts[a][1]), new THREE.Vector3(posts[b][0], Y + h, posts[b][1]), 0.11);
    // judge's booth with a striped awning
    k.at(mat4(-2.1, Y, -1.1), q => {
      for (let i = 0; i < 9; i++) q.box(i % 2 ? red : white, 0.29, 0.86, 0.05, mat4(-1.18 + i * 0.295, 0.45, 0.55 + (r() - 0.5) * 0.012), 0.008);
      q.box(plank, 2.95, 0.07, 0.62, mat4(0, 0.93, 0.42), 0.02); for (const s of [-1, 1]) q.box(old, 0.07, 0.88, 0.8, mat4(s * 1.3, 0.45, 0.2), 0.01);
      for (const sx of [-1.42, 1.42]) for (const sz of [-0.95, 0.75]) q.cyl(old, 0.045, 0.05, 2.5, mat4(sx, 1.25, sz), 10);
      // ledger, inkwell, brass bell, stopwatch, a stack of flags
      q.box(S('paper'), 0.4, 0.05, 0.28, mat4(-0.5, 0.99, 0.45, 0.2), 0.008); q.box(S('painted_wood', { tint: 0x26332f }), 0.43, 0.02, 0.31, mat4(-0.5, 0.975, 0.45, 0.2), 0.004); q.cyl(iron, 0.03, 0.045, 0.07, mat4(-0.18, 1.0, 0.4), 14);
      q.add(brass, new THREE.LatheGeometry([[0.0, 0.19], [0.035, 0.19], [0.07, 0.14], [0.085, 0.05], [0.12, 0.0], [0.105, 0.0], [0.07, 0.05], [0.055, 0.13], [0, 0.17]].map(p => new THREE.Vector2(...p)), 30), mat4(1.28, 1.75, 0.76)); q.box(iron, 0.03, 0.06, 0.2, mat4(1.32, 1.98, 0.8), 0.006);
      q.cyl(brass, 0.06, 0.06, 0.025, mat4(0.7, 0.985, 0.5), 24); q.cyl(white, 0.05, 0.05, 0.004, mat4(0.7, 1.0, 0.5), 24);
    });
    // weigh-in gallows: two raked legs, a beam, hanging dial scale and hook
    k.at(mat4(3.12, Y, 1.0), q => {
      for (const s of [-1, 1]) for (const zz of [-1, 1]) q.box(old, 0.13, 3.35, 0.13, mat4(s * 1.12, 1.62, zz * 0.36, 0, 1, -zz * 0.2, 0), 0.02);
      for (const s of [-1, 1]) q.box(old, 0.1, 0.1, 1.0, mat4(s * 1.12, 0.8, 0), 0.015);
      q.box(plank, 2.95, 0.2, 0.17, mat4(0, 3.2, 0), 0.03); q.add(iron, new THREE.TorusGeometry(0.07, 0.016, 10, 24), mat4(0, 3.03, 0));
      q.cyl(brass, 0.29, 0.29, 0.13, mat4(0, 2.68, 0, 0, 1, Math.PI / 2), 44); q.add(brass, new THREE.TorusGeometry(0.29, 0.024, 12, 48), mat4(0, 2.68, 0.065)); q.cyl(iron, 0.012, 0.012, 0.5, mat4(0, 2.2, 0), 8);
      const hook = new THREE.CatmullRomCurve3([[0, 1.98, 0], [0, 1.82, 0], [0.05, 1.72, 0], [0.0, 1.64, 0], [-0.07, 1.68, 0], [-0.08, 1.76, 0]].map(p => new THREE.Vector3(...p))); q.add(iron, new THREE.TubeGeometry(hook, 30, 0.016, 9));
      q.box(S('painted_wood', { tint: 0x2c4a55 }), 1.0, 0.36, 0.62, mat4(0.55, 0.2, -1.4, 0.2), 0.03); q.box(white, 1.04, 0.07, 0.66, mat4(0.55, 0.41, -1.4, 0.2), 0.02);
    });
    // flag mast with stays
    k.cyl(white, 0.05, 0.095, 6.4, mat4(-0.35, Y + 3.2, -2.75), 16); k.box(white, 1.9, 0.08, 0.08, mat4(-0.35, Y + 5.1, -2.75), 0.02); k.add(brass, new THREE.SphereGeometry(0.1, 18, 12), mat4(-0.35, Y + 6.45, -2.75));
    const top = new THREE.Vector3(-0.35, Y + 6.2, -2.75), lines = [[-W / 2 + 0.2, 1.2, L / 2 - 0.2], [W / 2 - 0.2, 1.2, L / 2 - 0.2], [-W / 2 + 0.2, 1.2, -L / 2 + 0.2], [W / 2 - 0.2, 1.2, -L / 2 + 0.2]].map(p => sag(top, new THREE.Vector3(p[0], Y + p[1], p[2]), 0.32, 0.009));
    g.add(k.done());

    // awning cloth
    const aw = new THREE.PlaneGeometry(3.3, 2.3, 44, 20).rotateX(-Math.PI / 2), ap = aw.attributes.position, ac = [];
    for (let i = 0; i < ap.count; i++) { const ax = ap.getX(i), az = ap.getZ(i), edge = az > 1.02 ? 1 : 0, st = Math.floor((ax + 1.65) / 0.3) % 2, c = new THREE.Color(st ? 0xb63a26 : 0xefe6d2).multiplyScalar(0.9 + 0.1 * Math.sin(ax * 9 + az * 4)); ap.setY(i, 2.62 - (az + 1.15) * 0.17 - Math.cos(ax / 1.45 * Math.PI) * -0.05 - edge * (0.14 + 0.05 * Math.abs(Math.sin(ax * 10.47)))); if (edge) ap.setZ(i, 1.04); ac.push(c.r, c.g, c.b); }
    aw.setAttribute('color', new THREE.Float32BufferAttribute(ac, 3)); aw.computeVertexNormals(); const aU = aw.attributes.uv; for (let i = 0; i < aU.count; i++) aU.setXY(i, aU.getX(i) * 3.3, aU.getY(i) * 2.3);
    const cm = S('canvas'), awn = new THREE.Mesh(aw, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, normalMap: cm.normalMap || null })); awn.position.set(-2.1, Y, -1.15); awn.castShadow = awn.receiveShadow = true; g.add(awn);

    // signal flags along the stays: one instanced mesh, atlas picked per instance
    const atlas = signalAtlas(), perSig = SIGNALS.map((_, i) => { const p = new THREE.PlaneGeometry(0.42, 0.32, 8, 4).translate(0.21, -0.16, 0), uv = p.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (i + 0.01 + uv.getX(j) * 0.98) / 6); return p; });
    const fm = waving(new THREE.MeshStandardMaterial({ map: atlas, side: THREE.DoubleSide, roughness: 0.9 }), 0.05); flags.add(fm);
    const spots = SIGNALS.map(() => []); let fi = 0; for (const c of lines) for (let i = 1; i < 12; i++) { const p = c.getPointAt(i / 12.4), t = c.getTangentAt(i / 12.4); spots[(fi++ * 5 + 2) % 6].push(mat4(p.x, p.y, p.z, Math.atan2(-t.z, t.x) + (r() - 0.5) * 0.3)); }
    spots.forEach((list, i) => { const im = new THREE.InstancedMesh(perSig[i], fm, list.length); list.forEach((m, j) => im.setMatrixAt(j, m)); im.castShadow = true; g.add(im); });

    // the dial: painted face and a needle that kicks when a fish is weighed
    const face = clothTexture((c, w) => { c.fillStyle = '#efe7d0'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.strokeStyle = c.fillStyle = '#1c2326'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i <= 50; i++) { const a = -2.3 + i / 50 * 4.6; c.save(); c.rotate(a); c.fillRect(-1.5, -w * 0.46, i % 5 ? 2 : 5, i % 5 ? 14 : 28); c.restore(); if (i % 10 === 0) { c.font = `700 ${w * 0.085}px Georgia`; c.fillText(String(i * 20), Math.sin(a) * w * 0.32, -Math.cos(a) * w * 0.32); } } c.font = `italic ${w * 0.075}px Georgia`; c.fillText('honest weight', 0, w * 0.2); c.font = `${w * 0.05}px Georgia`; c.fillText('kilogrammes', 0, w * 0.29); }, 512, 512);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.275, 48), new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 })); dial.position.set(3.12, Y + 2.68, 1.068); g.add(dial);
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.23, 8).translate(0, 0.08, 0), new THREE.MeshStandardMaterial({ color: 0xa81e14, roughness: 0.4 })); needle.position.set(3.12, Y + 2.68, 1.078); needle.rotation.z = 2.3; g.add(needle);

    // chalk scoreboard
    const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 704; const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.65), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.92 })); board.position.set(1.02, Y + 1.95, -2.55); g.add(board);
    const bk = kit(); bk.box(old, 2.62, 0.13, 0.1, mat4(1.02, Y + 2.83, -2.58), 0.02); bk.box(old, 2.62, 0.13, 0.12, mat4(1.02, Y + 1.07, -2.56), 0.02); for (const s of [-1, 1]) { bk.box(old, 0.13, 1.85, 0.1, mat4(1.02 + s * 1.26, Y + 1.95, -2.58), 0.02); bk.box(old, 0.1, 1.2, 0.1, mat4(1.02 + s * 1.1, Y + 0.55, -2.62), 0.02); } bk.box(old, 2.44, 1.68, 0.03, mat4(1.02, Y + 1.95, -2.58), 0.004); g.add(bk.done());

    // judge
    // (added only once its model is whole: a skin that points at a missing bone would stop the renderer)
    const sound = o => { let ok = true; o.traverse(m => { if (!m.isSkinnedMesh) return; const a = m.geometry.attributes.skinIndex, n = m.skeleton?.bones.length || 0; for (let i = 0; i < (a?.array.length || 0); i++) if (!(a.array[i] < n) && m.geometry.attributes.skinWeight.array[i]) { ok = false; return; } }); return ok; };
    const place = async (v, id) => { await v?.ready; if (!v?.object || !barge || barge.g !== g || barge.hostId !== id || barge.host) return; if (!sound(v.object)) { console.warn('tournament: vendor model incomplete', id); return; } v.object.position.set(-2.1, Y, -1.35); g.add(v.object); if (barge) barge.host = v; };
    // course marks: striped inflatable cones with a topmark
    const mk = kit(), org = new THREE.MeshPhysicalMaterial({ color: 0xe8571c, roughness: 0.38, clearcoat: 0.5 }), cream = new THREE.MeshPhysicalMaterial({ color: 0xefe9d6, roughness: 0.42, clearcoat: 0.4 });
    const prof = [[0, -0.5], [0.62, -0.42], [0.8, -0.1], [0.78, 0.2], [0.66, 0.6], [0.5, 1.05], [0.34, 1.5], [0.18, 1.72], [0, 1.76]], curve = new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p)));
    for (let b = 0; b < 6; b++) { const p = []; for (let i = 0; i <= 8; i++) { const q = curve.getPoint((b + i / 8) / 6); p.push(new THREE.Vector2(Math.max(0, q.x) + Math.sin(i / 8 * Math.PI) * 0.018, q.y)); } mk.add(b % 2 ? cream : org, new THREE.LatheGeometry(p, 36)); }
    mk.cyl(iron, 0.018, 0.018, 0.7, mat4(0, 2.05, 0), 8); mk.add(rope, new THREE.TorusGeometry(0.8, 0.03, 8, 40).rotateX(Math.PI / 2), mat4(0, 0.02, 0));
    const proto = mk.done(), marks = [[-9, 9], [9.5, 7], [-14, -5], [13, -8]].map(([mx, mz], i) => { const o = proto.clone(); o.position.set(mx, 0, mz); o.userData.ph = i * 1.7; return o; });

    const root = new THREE.Group(); root.position.set(x, 0, z); root.rotation.y = yaw; root.add(g, ...marks); ctx.scene.add(root);
    barge = { root, g, marks, needle, needleTo: 2.3, bc, bt, atlas, host: null, hostId: null, setHost(id) { if (id === barge.hostId) return; barge.hostId = id; if (barge.host) { g.remove(barge.host.object); barge.host.dispose?.(); barge.host = null; } Promise.resolve().then(() => createVendor(ctx, id)).then(v => place(v, id)).catch(e => console.warn('tournament host', e)); } };
    if (host) barge.setHost(host);
    return barge;
  }

  // title + up to seven lines [left, right, colour]
  function chalk(title, sub, rows) {
    if (!barge) return; const c = barge.bc.getContext('2d'), w = 1024, hh = 704;
    c.fillStyle = '#1b2a28'; c.fillRect(0, 0, w, hh); for (let i = 0; i < 70; i++) { c.strokeStyle = `rgba(230,240,230,${0.012 + (i % 5) * 0.005})`; c.lineWidth = 12 + i * 7 % 40; c.beginPath(); c.moveTo(i * 173 % w - 90, i * 97 % hh); c.lineTo(i * 173 % w + 220, i * 97 % hh + (i % 7 - 3) * 16); c.stroke(); }
    c.textBaseline = 'alphabetic'; c.fillStyle = '#f3efdd'; c.textAlign = 'center'; let fs = 74; do c.font = `700 ${fs--}px Georgia, serif`; while (c.measureText(title).width > w - 80);
    c.fillText(title, w / 2, 96); c.font = 'italic 37px Georgia, serif'; c.fillStyle = '#e9c46a'; c.fillText(sub, w / 2, 150, w - 80); c.strokeStyle = 'rgba(243,239,221,.7)'; c.lineWidth = 4; c.beginPath(); c.moveTo(60, 178); c.quadraticCurveTo(w / 2, 186, w - 60, 175); c.stroke();
    rows.slice(0, 7).forEach(([a, b, col], i) => { const y = 242 + i * 66; c.fillStyle = col || '#f3efdd'; c.font = '700 44px Georgia, serif'; c.textAlign = 'left'; c.fillText(a, 66, y, 620); c.textAlign = 'right'; c.fillText(b, w - 66, y, 280); });
    c.globalCompositeOperation = 'destination-out'; c.globalCompositeOperation = 'source-over'; for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(27,42,40,.5)'; c.fillRect(i * 379 % w, i * 211 % hh, 2, 2); }
    barge.bt.needsUpdate = true;
  }

  function nameFlag(v) {
    const t = clothTexture((g, w, h) => { g.fillStyle = v.color; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.82)'; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = v.name.replace(/ ".*"/, '').split(' ').slice(-1)[0].toUpperCase(); let s = 120; do g.font = `800 ${s--}px Georgia`; while (g.measureText(n).width > w - 50); g.fillText(n, w / 2, h / 2 + 4); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); }, 512, 192);
    const m = waving(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), 0.12); flags.add(m); m.userData.fleet = true;
    const g = new THREE.Group(), f = new THREE.Mesh(bothWays(new THREE.PlaneGeometry(1.9, 0.72, 22, 6).translate(0.95, 0, 0)), m), p = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 3.6, 8).translate(0, 1.8, 0), S('iron')); f.position.y = 3.2; f.castShadow = true; g.add(p, f); return g;
  }
  function launchFleet(ids, center) {
    clearFleet(); const r = rng(center.x * 13 + ids.length);
    ids.forEach((id, i) => {
      const v = RIVALS[id], a = (i + 0.5) / ids.length * Math.PI * 2 + (r() - 0.5) * 0.35; let d = ANGLER_AT + (r() - 0.3) * 26;
      // keep off anybody's beach
      for (let j = 0; j < 8 && ctx.world.heightAt(center.x + Math.sin(a) * d, center.z + Math.cos(a) * d) > -3; j++) d += 14;
      const root = new THREE.Group(), home = new THREE.Vector3(center.x + Math.sin(a) * d, 0, center.z + Math.cos(a) * d);
      const e = { id, root, home, pos: home.clone().add(new THREE.Vector3(Math.sin(a) * 90, 0, Math.cos(a) * 90)), yaw: a + Math.PI, ph: r() * 9, hop: 0, boat: null, man: null, size: 5 };
      root.position.copy(e.pos); ctx.scene.add(root); fleet.push(e);
      Promise.resolve().then(() => createBoat(ctx, v.boat, {})).then(b => {
        if (!fleet.includes(e)) { b.dispose?.(); return; }
        e.boat = b; e.size = b.length || 5; root.add(b.object); const D = b.decks?.[0] || { x: 0, z: 0, y: 0.5, l: 3, w: 1.6 }, h = b.helm || { x: 0, z: -1 };
        const man = e.man = angler(v, r); man.position.set(D.x, D.y, D.z + (h.z < D.z ? 1 : -1) * D.l * 0.22); man.rotation.y = Math.PI / 2; root.add(man);
        if (id === 'tomo') { const jun = angler(v, r); jun.position.set(D.x, D.y, D.z - D.l * 0.1); jun.rotation.y = 1.2; root.add(jun); }
        const f = nameFlag(v); f.position.set(D.x - D.w * 0.4, D.y, D.z - D.l * 0.44); root.add(f);
      }).catch(err => console.warn('rival boat', err));
    });
  }
  function clearFleet() { for (const e of fleet) { ctx.scene.remove(e.root); if (e.boat) { e.root.remove(e.boat.object); e.boat.dispose?.(); } disposeTree(e.root); } fleet = []; for (const f of [...flags]) if (f.userData.fleet) flags.delete(f); }
  function rivalCatch(id, kg) {
    const e = fleet.find(f => f.id === id); if (!e) return; e.hop = 1;
    const p = e.root.position, s = new THREE.Vector3(p.x + Math.cos(e.yaw) * (e.size * 0.3 + 2), 0, p.z - Math.sin(e.yaw) * (e.size * 0.3 + 2)); s.y = heightAt(s.x, s.z);
    ctx.fx?.splash?.(s, Math.min(3.2, 0.8 + Math.cbrt(kg) * 0.33));
  }

  // fireworks: ballistic sparks with drag, trails drawn as line segments, one draw call for all of them
  function fireworks(center) {
    const N = 5200, pos = new Float32Array(N * 6), col = new Float32Array(N * 6), P = Array.from({ length: N }, () => ({ life: 0 })), r = rng(99);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); lines.frustumCulled = false;
    const heads = new THREE.BufferGeometry(); heads.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); heads.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const pts = new THREE.Points(heads, new THREE.PointsMaterial({ map: softTexture(), size: 1.9, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); pts.frustumCulled = false; ctx.scene.add(lines, pts);
    const light = new THREE.PointLight(0xffffff, 0, 400, 1.3); ctx.scene.add(light);
    let next = 0, wait = 0.3; const HUES = [0xffb347, 0xff5a4a, 0x59d5ff, 0xb98cff, 0x7dff9a, 0xfff1c4]; const free = n => { const out = []; for (let i = 0; i < N && out.length < n; i++) { const p = P[next = (next + 1) % N]; if (p.life <= 0) out.push(p); } return out; };
    const shells = [];
    const burst = (x, y, z) => {
      const a = new THREE.Color(HUES[Math.floor(r() * 6)]), b = new THREE.Color(HUES[Math.floor(r() * 6)]), kind = Math.floor(r() * 4), v = 17 + r() * 11;
      for (const p of free(kind === 3 ? 300 : 420)) { const th = r() * 6.283, cz = kind === 1 ? (r() - 0.5) * 0.12 : r() * 2 - 1, s = Math.sqrt(1 - cz * cz), sp = v * (kind === 2 ? 0.55 + 0.45 * Math.round(r()) : 0.86 + r() * 0.14); Object.assign(p, { x, y, z, vx: Math.cos(th) * s * sp, vy: cz * sp + 2, vz: Math.sin(th) * s * sp, life: 1, die: kind === 3 ? 0.27 : 0.42 + r() * 0.18, c: kind === 2 && r() < 0.5 ? b : a, drag: kind === 3 ? 0.9 : 1.35, g: kind === 3 ? 5 : 3.4, tw: r() }); }
      light.position.set(x, y, z); light.color.copy(a); light.intensity = 9000; ctx.events.emit('sfx', { name: 'firework', volume: 0.7, pos: new THREE.Vector3(x, y, z) });
    };
    fire = {
      update(dt) {
        if ((wait -= dt) <= 0) { wait = 0.25 + r() * 0.7; const c = ctx.camera.position, a = Math.atan2(center.x - c.x, center.z - c.z) + (r() - 0.5) * 1.5, d = 60 + r() * 60; shells.push({ x: center.x + Math.sin(a) * d, z: center.z + Math.cos(a) * d, y: 0, vy: 34 + r() * 12, t: 1.5 + r() * 0.5 }); }
        for (let i = shells.length; i--;) { const s = shells[i]; s.t -= dt; s.y += s.vy * dt; s.vy -= 12 * dt; const [p] = free(1); if (p) Object.assign(p, { x: s.x, y: s.y, z: s.z, vx: r() - 0.5, vy: 4, vz: r() - 0.5, life: 1, die: 2.2, c: new THREE.Color(0xffc27a), drag: 2, g: 2, tw: 0 }); if (s.t <= 0) { burst(s.x, s.y, s.z); shells.splice(i, 1); } }
        light.intensity *= Math.exp(-dt * 4.5); const hp = heads.attributes.position.array, hc = heads.attributes.color.array, t = ctx.time.t;
        for (let i = 0; i < N; i++) {
          const p = P[i], o = i * 6, q = i * 3; if (p.life <= 0) { col.fill(0, o, o + 6); hc[q] = hc[q + 1] = hc[q + 2] = 0; hp[q + 1] = pos[o + 1] = pos[o + 4] = -999; continue; }
          p.life -= dt * p.die; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          const f = Math.max(0, p.life), b = f * f * 9 * (p.life < 0.45 && p.tw > 0.5 ? 0.4 + 0.9 * Math.abs(Math.sin(t * 24 + p.tw * 60)) : 1), tl = 0.16;
          pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; pos[o + 3] = p.x - p.vx * tl; pos[o + 4] = p.y - p.vy * tl; pos[o + 5] = p.z - p.vz * tl;
          col[o] = p.c.r * b; col[o + 1] = p.c.g * b; col[o + 2] = p.c.b * b; col[o + 3] = col[o + 4] = col[o + 5] = 0; hp[q] = p.x; hp[q + 1] = p.y; hp[q + 2] = p.z; hc[q] = p.c.r * b; hc[q + 1] = p.c.g * b; hc[q + 2] = p.c.b * b;
        }
        for (const a of [geo.attributes.position, geo.attributes.color, heads.attributes.position, heads.attributes.color]) a.needsUpdate = true;
      },
      stop() { ctx.scene.remove(lines, pts, light); light.dispose(); geo.dispose(); heads.dispose(); lines.material.dispose(); pts.material.dispose(); fire = null; },
    };
    return fire;
  }

  return {
    buildBarge, chalk, launchFleet, clearFleet, rivalCatch, fireworks,
    get barge() { return barge; }, get fleet() { return fleet; },
    weigh(kg) { if (barge) { barge.needleTo = 2.3 - Math.min(1, kg / 1000) * 4.6; barge.needleHold = 3.5; } },
    removeBarge() { if (!barge) return; const b = barge; barge = null; ctx.scene.remove(b.root); if (b.host) { b.g.remove(b.host.object); b.host.dispose?.(); } disposeTree(b.root); b.atlas.dispose(); flags.clear(); },
    update(dt, t) {
      for (const f of flags) f.userData.time.value = t;
      if (barge) {
        const { root, g } = barge, hx = heightAt(root.position.x, root.position.z), far = 3; g.position.y = damp(g.position.y, hx * 0.8, 3, dt);
        g.rotation.x = damp(g.rotation.x, (heightAt(root.position.x, root.position.z - far) - heightAt(root.position.x, root.position.z + far)) * 0.09, 2, dt); g.rotation.z = damp(g.rotation.z, (heightAt(root.position.x + far, root.position.z) - heightAt(root.position.x - far, root.position.z)) * 0.09, 2, dt);
        const v = new THREE.Vector3(); for (const m of barge.marks) { root.localToWorld(v.copy(m.position)); m.position.y = heightAt(v.x, v.z) - 0.05; m.rotation.x = Math.sin(t * 1.3 + m.userData.ph) * 0.09; m.rotation.z = Math.cos(t * 1.1 + m.userData.ph * 2) * 0.1; }
        if (barge.needleHold > 0 && (barge.needleHold -= dt) <= 0) barge.needleTo = 2.3;
        barge.needle.rotation.z = damp(barge.needle.rotation.z, barge.needleTo + (barge.needleHold > 0 ? Math.sin(t * 17) * 0.05 * barge.needleHold : 0), 6, dt); barge.host?.update?.(dt, t);
      }
      const you = ctx.player?.pos;
      for (const e of fleet) {
        // motor in, then hold station, giving way if you come close
        let tx = e.home.x + Math.sin(t * 0.07 + e.ph) * 4, tz = e.home.z + Math.cos(t * 0.06 + e.ph) * 4;
        if (you) { const dx = e.pos.x - you.x, dz = e.pos.z - you.z, d = Math.hypot(dx, dz) || 1; if (d < 42) { tx = you.x + dx / d * 48; tz = you.z + dz / d * 48; e.home.set(tx, 0, tz); } }
        const dx = tx - e.pos.x, dz = tz - e.pos.z, d = Math.hypot(dx, dz), sp = Math.min(9, d * 0.35);
        if (d > 0.05) { e.pos.x += dx / d * sp * dt; e.pos.z += dz / d * sp * dt; }
        if (sp > 1.8) { const want = Math.atan2(dx, dz), df = Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw)); e.yaw += df * Math.min(1, dt * 1.4); }
        const s = Math.sin(e.yaw), c = Math.cos(e.yaw), l = e.size * 0.35, f = heightAt(e.pos.x + s * l, e.pos.z + c * l), b = heightAt(e.pos.x - s * l, e.pos.z - c * l), rt = heightAt(e.pos.x + c, e.pos.z - s), lf = heightAt(e.pos.x - c, e.pos.z + s);
        e.root.position.set(e.pos.x, damp(e.root.position.y, (f + b) / 2, 5, dt), e.pos.z); e.root.rotation.set(damp(e.root.rotation.x, Math.atan2(b - f, l * 2) - Math.min(0.09, sp * 0.012), 3, dt), e.yaw, damp(e.root.rotation.z, Math.atan2(rt - lf, 2) * 0.6, 3, dt), 'YXZ');
        e.hop = Math.max(0, e.hop - dt * 0.5); if (e.man) { e.man.rotation.x = -Math.sin(Math.min(1, e.hop * 1.4) * Math.PI) * 0.28 + Math.sin(t * 1.1 + e.ph) * 0.02; } e.boat?.update?.(dt, t);
      }
      fire?.update(dt);
    },
  };
}
