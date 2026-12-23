// Everything people built in Mangrove Hollow: the crooked pier, boardwalks, Thibodeaux's shack and his clutter.
import * as THREE from 'three';
import { lerp, noise2, rng } from '../../core/util.js';
import { V, xf, along, curve, canvasTex } from './mangrove_kit.js';

const Y = V(0, 1, 0);
export const WOOD = [0.92, 0.86, 0.78];

// A walk through nodes [x,z,y]. Returns the deck rectangles; draws posts, stringers, uneven boards.
export function boardwalk(b, nodes, w, H, { decks, seed = 1, rail = null, every = 2.6, moss = 0.5, missing = 0.04, tall = 0.1 } = {}) {
  const r = rng(seed);
  for (let s = 0; s + 1 < nodes.length; s++) {
    const [x0, z0, y] = nodes[s], [x1, z1] = nodes[s + 1], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), ext = 0.35;
    decks.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, l: L + ext * 2, yaw, y, surface: 'wood' });
    const fx = dx / L, fz = dz / L, sx = fz, sz = -fx, P = (t, o, yy) => V(x0 + fx * t + sx * o, yy, z0 + fz * t + sz * o);
    for (const o of [-w * 0.36, w * 0.36]) b.board('beam', along(P(-ext, o, y - 0.13), P(L + ext, o, y - 0.13)), 0.1, 0.16, L + ext * 2, { segs: 4, jit: 0.012, sag: 0.03 });
    for (let t = -ext + 0.08; t < L + ext - 0.04;) {
      const pw = 0.13 + r() * 0.09, over = (r() - 0.5) * 0.16, miss = r() < missing && t > 0.6 && t < L - 0.6;
      if (!miss) {
        const a = P(t + pw / 2, -w / 2 - 0.05 + over * 0.5, y - 0.022 + (r() - 0.5) * 0.014), c = P(t + pw / 2 + (r() - 0.5) * 0.035, w / 2 + 0.05 + over, y - 0.022 + (r() - 0.5) * 0.014);
        const new_ = r() < 0.06, m = along(a, c, Y, (r() - 0.5) * 0.045), len = a.distanceTo(c);
        b.board('plank', m, pw, 0.038, len, { segs: 3, jit: 0.005, sag: (r() - 0.3) * 0.012, tint: new_ ? [1.35, 1.12, 0.85] : WOOD, vary: 0.24, hue: 0.07 });
        for (const e of [-1, 1]) for (const q of [-1, 1]) { const nm = m.clone().multiply(xf(q * pw * 0.26, 0.021, e * w * 0.36 + (r() - 0.5) * 0.02)); nail(b, nm); }
      }
      t += pw + 0.012 + r() * 0.014;
    }
    for (let t = 0.2; t < L; t += every * (0.85 + r() * 0.3)) for (const sd of [-1, 1]) {
      const o = sd * (w / 2 + 0.02), p = P(t, o, 0), g = H(p.x, p.z); if (r() < 0.06) continue;
      const railed = rail && rail(s, sd, t / L), top = y + (railed ? 0.95 + r() * 0.12 : tall + r() * 0.32), lean = V((r() - 0.5) * 0.16, 0, (r() - 0.5) * 0.16);
      post(b, V(p.x - lean.x, Math.max(g - 0.8, -7), p.z - lean.z), V(p.x + lean.x * 0.5, top, p.z + lean.z * 0.5), 0.075 + r() * 0.035, r);
      if (r() < moss) for (let q = 0; q < 2; q++) { const a = r() * 6.28, d = r() * 0.05; b.cushion('moss', xf(p.x + lean.x * 0.5 + Math.cos(a) * d, top - 0.002, p.z + lean.z * 0.5 + Math.sin(a) * d, (r() - 0.5) * 0.3, a), 0.035 + r() * 0.045, 0.012 + r() * 0.022, 0.03 + r() * 0.035); }
      if (r() < 0.6) ropeWrap(b, V(p.x, y - 0.12, p.z), 0.115);
      if (g < -0.6 && sd > 0) b.board('beam', along(P(t, -o, y - 0.3), P(t + 0.05, o, y - 0.95)), 0.05, 0.09, w + 0.1, { jit: 0.01 });
    }
    if (rail) for (const sd of [-1, 1]) if (rail(s, sd, 0.5)) {
      const pts = []; for (let i = 0; i <= 10; i++) pts.push(P(L * i / 10, sd * (w / 2 + 0.05), y + 0.88 - 0.1 * Math.sin(i / 10 * Math.PI * 3) ** 2));
      b.tube('rope', pts, 0.022, { sides: 6, uv: 0.14 });
    }
    const n = Math.round(L * w * moss * 0.4);
    for (let i = 0; i < n; i++) { const e = r() < 0.75 ? (r() < 0.5 ? -1 : 1) * (0.36 + r() * 0.13) : r() - 0.5, p = P(r() * L, e * w, y + 0.0); b.cushion('moss', xf(p.x, y - 0.012, p.z, 0, r() * 6), 0.06 + r() * 0.17, 0.018 + r() * 0.022, 0.05 + r() * 0.13); }
  }
}
export const nail = (b, m) => { const p = b.part('nail'), M = b.full(m), s = p.pos.length / 3, n = V(0, 1, 0).transformDirection(M); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = V(x * 0.006, 0, z * 0.006).applyMatrix4(M); p.pos.push(v.x, v.y, v.z); p.nor.push(n.x, n.y, n.z); p.uv.push(x * 0.01, z * 0.01); p.col.push(0.5, 0.4, 0.35); } p.idx.push(s, s + 2, s + 1, s, s + 3, s + 2); };
export function post(b, a, c, rad, r) {
  const n = 7, pts = []; for (let i = 0; i <= n; i++) pts.push(a.clone().lerp(c, i / n).add(V((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.03)));
  pts.push(pts[n].clone().add(V((b.r() - 0.5) * 0.006, 0.014, (b.r() - 0.5) * 0.006)));
  b.tube('post', pts, pts.map((_, i) => i > n ? rad * 0.84 : rad * (0.94 + r() * 0.12)), { sides: 12, lump: 0.07, tint: WOOD, capMat: 'endgrain', foot: false });
}
export function ropeWrap(b, p, rad, turns = 3) { const q = []; for (let i = 0; i <= turns * 9; i++) { const a = i / 9 * 6.283; q.push(V(p.x + Math.cos(a) * rad, p.y + i / 9 * 0.036, p.z + Math.sin(a) * rad)); } b.tube('rope', q, 0.017, { sides: 5, uv: 0.1 }); }

// ---- lantern: a storm lamp. Returns the flame position ----------------------------------------------------------
export function lantern(b, x, y, z, s = 1) {               // y = the hook
  b.at(xf(x, y, z).multiply(new THREE.Matrix4().makeScale(s, s, s)), () => {
    const T = [1, 0.92, 0.8];
    b.lathe('iron', xf(0, -0.42, 0), [[0, 0], [0.085, 0], [0.092, 0.012], [0.092, 0.05], [0.07, 0.07], [0.045, 0.082], [0.045, 0.1], [0, 0.1]], { sides: 16, tint: T });
    b.lathe('lamp', xf(0, -0.325, 0), [[0.042, 0], [0.066, 0.035], [0.07, 0.075], [0.056, 0.13], [0.044, 0.15]], { sides: 16 });
    b.lathe('flame', xf(0, -0.315, 0), [[0, 0], [0.016, 0.012], [0.019, 0.035], [0.009, 0.072], [0, 0.1]], { sides: 8 });
    b.lathe('iron', xf(0, -0.18, 0), [[0.05, 0], [0.056, 0.01], [0.04, 0.03], [0.045, 0.05], [0.028, 0.075], [0, 0.08]], { sides: 16, tint: T });
    for (const sd of [-1, 1]) b.tube('iron', [V(sd * 0.082, -0.37, 0), V(sd * 0.1, -0.28, 0), V(sd * 0.09, -0.18, 0), V(sd * 0.045, -0.135, 0)], 0.0065, { sides: 5 });
    for (const yy of [-0.29, -0.23]) b.geo('iron', xf(0, yy, 0, Math.PI / 2), new THREE.TorusGeometry(0.073, 0.003, 4, 18));
    const q = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; q.push(V(Math.cos(a) * 0.088, -0.2 + Math.sin(a) * 0.2, 0)); } b.tube('iron', q, 0.004, { sides: 4 });
  });
  return V(x, y - 0.27 * s, z);
}

// ---- crab trap ---------------------------------------------------------------------------------------------------
export function crabTrap(b, m, s = 1) {
  b.at(m.clone().multiply(new THREE.Matrix4().makeScale(s, s, s)), () => {
    const w = 0.62, h = 0.42, bar = (a, c) => b.tube('iron', [a, a.clone().lerp(c, 0.5).add(V((b.r() - 0.5) * 0.012, (b.r() - 0.5) * 0.012, 0)), c], 0.008, { sides: 5, tint: [1.1, 0.8, 0.6] });
    for (const x of [-w / 2, w / 2]) for (const z of [-w / 2, w / 2]) bar(V(x, 0, z), V(x, h, z));
    for (const y of [0, h * 0.52, h]) for (const s2 of [-1, 1]) { bar(V(-w / 2, y, s2 * w / 2), V(w / 2, y, s2 * w / 2)); bar(V(s2 * w / 2, y, -w / 2), V(s2 * w / 2, y, w / 2)); }
    const pl = (mm, a, c) => { const g = new THREE.PlaneGeometry(a, c); b.geo('mesh', mm, g, { uvs: 1 }); const u = b.part('mesh').uv, n = u.length; for (let i = n - 8; i < n; i += 2) { u[i] *= a / 0.36; u[i + 1] *= c / 0.36; } };
    for (let i = 0; i < 4; i++) pl(xf(0, h / 2, 0, 0, i * Math.PI / 2).multiply(xf(0, 0, w / 2)), w, h);
    pl(xf(0, h, 0, -Math.PI / 2), w, w); pl(xf(0, h * 0.52, 0, -Math.PI / 2), w, w);
    b.geo('mesh', xf(0, h * 0.28, w * 0.36, Math.PI / 2), new THREE.CylinderGeometry(0.08, 0.13, 0.2, 10, 1, true));
    b.lathe('iron', xf(0, 0.03, 0), [[0.05, 0], [0.05, 0.13], [0, 0.13]], { sides: 8 });
  });
}
export function buoy(b, m, tint, tint2) {
  b.at(m, () => { b.lathe('paint', xf(), [[0, -0.16], [0.05, -0.15], [0.078, -0.1], [0.085, 0], [0.078, 0.1], [0.05, 0.15], [0, 0.16]], { tint, sides: 12 }); b.lathe('paint', xf(), [[0.0855, -0.035], [0.088, 0], [0.0855, 0.035]], { tint: tint2, sides: 12 }); b.tube('post', [V(0, -0.28, 0), V(0, 0.3, 0)], 0.012, { sides: 6 }); });
}
export function bucket(b, m, s = 1, water = true) {
  b.at(m.clone().multiply(new THREE.Matrix4().makeScale(s, s, s)), () => {
    b.lathe('tin', xf(), [[0, 0.012], [0.115, 0.012], [0.12, 0], [0.128, 0.02], [0.142, 0.14], [0.146, 0.145], [0.146, 0.155], [0.143, 0.16], [0.158, 0.28], [0.165, 0.285], [0.165, 0.295], [0.155, 0.295], [0.13, 0.06], [0, 0.05]], { sides: 18 });
    if (water) b.geo('slime', xf(0, 0.22, 0, -Math.PI / 2), new THREE.CircleGeometry(0.147, 16));
    const q = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; q.push(V(Math.cos(a) * 0.165, 0.27 - Math.sin(a) * 0.09, Math.sin(a) * 0.15)); } b.tube('iron', q, 0.005, { sides: 4 });
  });
}
export function barrel(b, m, s = 1) {
  b.at(m.clone().multiply(new THREE.Matrix4().makeScale(s, s, s)), () => {
    // staves: one bent board each, grain running its whole length, a dark seam between neighbours
    const n = 16, pos = [], nor = [], uv = [], col = [], idx = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, st = 0.72 + b.r() * 0.45, u0 = b.r() * 7, v0 = b.r() * 7, wd = 6.283 / n / 2, s0 = pos.length / 3;
      for (let k = 0; k <= 8; k++) for (const [o, d, sh] of [[-1, -0.007, 0.3], [-0.86, 0, 0.95], [0.86, 0, 1], [1, -0.007, 0.3]]) { const t = k / 8, R = 0.262 + 0.055 * Math.sin(t * Math.PI) + d, q = a + o * wd, dirt = lerp(0.55, 1, Math.min(1, t * 3)) * (t > 0.99 ? 0.75 : 1); pos.push(Math.sin(q) * R, t * 0.82, Math.cos(q) * R); nor.push(Math.sin(q), 0, Math.cos(q)); uv.push(u0 + o * wd * 0.29, v0 + t * 0.85); col.push(st * sh * dirt, st * 0.92 * sh * dirt, st * 0.82 * sh * dirt); if (k && o > -1) { const e = s0 + k * 4 + [-1, -0.86, 0.86, 1].indexOf(o); idx.push(e - 5, e - 4, e - 1, e - 4, e, e - 1); } } }
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); b.geo('plank', xf(), g); }
    for (const [y, R] of [[0.06, 0.279], [0.24, 0.308], [0.58, 0.308], [0.76, 0.279]]) b.lathe('rust', xf(0, y - 0.022, 0), [[R, 0], [R + 0.006, 0.002], [R + 0.006, 0.042], [R, 0.044]], { sides: 24 });
    b.geo('plank', xf(0, 0.79, 0, -Math.PI / 2), new THREE.CircleGeometry(0.25, 20), { tint: [0.6, 0.55, 0.48] });
  });
}

// ---- signs -------------------------------------------------------------------------------------------------------
export function signTexture(w, h, bg, draw, seed = 3) {
  return canvasTex(w, h, g => {
    const r = rng(seed); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    draw(g);
    g.globalCompositeOperation = 'source-atop';
    const rows = Math.max(2, Math.round(h / 90));
    for (let i = 0; i < 1500; i++) { const y = r() * h, x = r() * w, L = 30 + r() * 220; g.strokeStyle = r() < 0.62 ? `rgba(60,46,34,${0.05 + r() * 0.13})` : `rgba(230,214,186,${0.03 + r() * 0.08})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y + (r() - 0.5) * 7, x + L, y + (r() - 0.5) * 3); g.stroke(); }
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h; g.fillStyle = `rgba(104,84,64,${0.35 + r() * 0.45})`; g.beginPath(); g.ellipse(x, y, 4 + r() * 38, 1 + r() * 4, 0, 0, 7); g.fill(); }   // paint gone
    for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h * 0.7, L = 40 + r() * 140, gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, 'rgba(70,42,22,.28)'); gr.addColorStop(1, 'rgba(70,42,22,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + r() * 9, L); }
    for (let i = 1; i < rows; i++) { g.fillStyle = 'rgba(22,15,9,.85)'; g.fillRect(0, h * i / rows - 2, w, 4); g.fillStyle = 'rgba(255,240,210,.16)'; g.fillRect(0, h * i / rows + 2, w, 2); }
  });
}
export function sign(group, b, m, w, h, tex, { tilt = 0, back = 'plank' } = {}) {
  const M = m.clone().multiply(xf(0, 0, 0, 0, 0, tilt)), rows = Math.max(2, Math.round(h / 0.22));
  for (let i = 0; i < rows; i++) b.board(back, M.clone().multiply(xf((b.r() - 0.5) * 0.03, h * ((i + 0.5) / rows - 0.5), -0.022, 0, Math.PI / 2, 0)), 0.03, h / rows - 0.006, w * (1 + (b.r() - 0.2) * 0.04), { tint: [0.62, 0.55, 0.48] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.985, h * 0.985), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 }));
  face.applyMatrix4(b.full(M)); face.translateZ(-0.002); face.receiveShadow = true; group.add(face);
  for (const x of [-1, 1]) for (const y of [-1, 1]) b.lathe('rust', M.clone().multiply(xf(x * w * 0.45, y * h * 0.4, 0, Math.PI / 2)), [[0, 0.012], [0.008, 0.009], [0.013, 0]].reverse(), { sides: 8 });
}

// ---- corrugated tin: a sheet in local XZ, ridges run along Z ----------------------------------------------------
export function tinSheet(b, m, w, l, r, mat = 'tin') {
  const cols = Math.round(w / 0.019), rows = 5, pos = [], uv = [], idx = [], col = [], bend = (r() - 0.5) * 0.05, curl = r() < 0.35 ? 0.03 + r() * 0.07 : 0.004, u0 = r() * 9, tone = 0.82 + r() * 0.3, rusty = r();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = (i / cols - 0.5) * w, z = (j / rows - 0.5) * l, e = Math.max(0, j / rows - 0.75) * 4;
    pos.push(x, Math.sin(x / 0.076 * 6.283) * 0.009 + bend * Math.sin(j / rows * 3.14) + curl * e * e * Math.max(0, x / w * 2) ** 2 * 1.5, z); uv.push(u0 + x, z + u0);
    const n = noise2(x * 3 + u0 * 9, z * 1.3 + u0), k = Math.min(1, Math.max(0, (n + rusty * 0.5 + (j / rows) * 0.25 - 0.62) * 3.2)), v = tone * (0.88 + 0.2 * noise2(x * 13 + u0, z * 2));
    col.push(v * lerp(0.92, 0.62, k), v * lerp(0.92, 0.33, k), v * lerp(0.88, 0.17, k));
    if (i && j) { const q = j * (cols + 1) + i; idx.push(q - cols - 2, q - 1, q - cols - 1, q - cols - 1, q - 1, q); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.geo(mat, m, g);
}

// ---- the bait shack. Local frame: counter faces +Z, floor at y=0 (matrix puts it on its stilts) ------------------
export function shack(group, b, M, H, lights) {
  const r = rng(31), W = 6.2, D = 4.2, porch = 2.7, hw = W / 2, wallH = 2.35, zF = 0, zB = -D;   // front wall plane at z=0, porch to z=+2.7
  const world = (x, y, z) => V(x, y, z).applyMatrix4(M);
  // stilts
  for (const z of [zB + 0.15, zB / 2, zF, porch - 0.15]) for (const x of [-hw + 0.1, -hw / 3, hw / 3, hw - 0.1]) {
    const p = world(x, 0, z), g = H(p.x, p.z), corner = z > 2; if (p.y - g < 0.15) continue;
    post(b, V(p.x + (r() - 0.5) * 0.3, g - 0.9, p.z + (r() - 0.5) * 0.3), V(p.x, p.y - 0.1, p.z), 0.12 + r() * 0.03, r); if (!corner && r() < 0.8) ropeWrap(b, V(p.x, p.y - 0.42, p.z), 0.16, 4);
  }
  b.at(M, () => {
    for (const z of [zB + 0.15, zB / 2, zF, porch - 0.15]) b.board('beam', xf(0, -0.16, z, 0, Math.PI / 2), 0.13, 0.2, W + 0.5, { segs: 4, jit: 0.012 });
    for (const [x, z, a] of [[-hw + 0.1, zB / 4, 0.5], [hw - 0.1, zB * 0.7, -0.5], [-hw + 0.1, zB * 0.75, -0.5], [hw - 0.1, zB / 4, 0.5]]) b.board('beam', xf(x, -0.75, z, a), 0.05, 0.11, 2.2, { jit: 0.01 });
    // floor and porch
    for (let x = -hw - 0.1; x < hw + 0.1;) { const w = 0.15 + r() * 0.07; b.board('plank', xf(x + w / 2, -0.024 + (r() - 0.5) * 0.01, (porch + zB) / 2 + (r() - 0.5) * 0.12), w, 0.04, D + porch + 0.12, { segs: 5, tint: WOOD, vary: 0.2, jit: 0.004 }); x += w + 0.011; }
    // frame
    const px = [-hw, hw]; for (const x of px) for (const z of [zB, zF]) b.board('beam', xf(x, wallH / 2, z, Math.PI / 2), 0.14, 0.14, wallH + 0.1, { segs: 3 });
    for (const x of [-hw + 0.05, hw - 0.05]) b.tube('post', curve([V(x, -0.1, porch - 0.2), V(x + (r() - 0.5) * 0.1, 1.1, porch - 0.2), V(x, 2.2, porch - 0.25)], 8), 0.07, { sides: 9, lump: 0.16, tint: WOOD });
    b.board('beam', xf(0, 2.24, porch - 0.25, 0, Math.PI / 2, 0.012), 0.12, 0.14, W + 0.7, { segs: 6, sag: 0.05 });
    b.board('beam', xf(0, wallH + 0.02, zF, 0, Math.PI / 2), 0.13, 0.14, W + 0.3, { segs: 3 });
    // board-and-batten walls, faded green paint; back and sides
    const wall = (a, c, h0, h1, skip) => { const L = a.distanceTo(c), d = c.clone().sub(a).normalize(), yaw = Math.atan2(d.x, d.z);
      for (let t = 0; t < L - 0.02;) { const w = Math.min(L - t, 0.17 + r() * 0.07), q = a.clone().addScaledVector(d, t + w / 2); const parts = skip ? skip(t + w / 2) : [[0, 1]];
        for (const [f0, f1] of parts) { const y0 = lerp(h0, h1(t), f0) - (f0 ? 0 : r() * 0.06), y1 = lerp(h0, h1(t), f1); b.board('wall', xf(q.x, (y0 + y1) / 2, q.z, 0, yaw, 0).multiply(xf(0, 0, 0, 0, 0, 0)).multiply(xf(0, 0, 0, Math.PI / 2, 0, 0)), 0.026, w - 0.006, y1 - y0, { segs: 2, jit: 0.004, vary: 0.2, tint: [0.93, 1, 0.92] }); }
        t += w; } };
    const flat = () => wallH; wall(V(-hw, 0, zB), V(hw, 0, zB), -0.05, () => wallH - 0.05);
    const win = t => (t > 1.35 && t < 2.55) ? [[0, 0.42], [0.82, 1]] : [[0, 1]];
    wall(V(-hw, 0, zB), V(-hw, 0, zF), -0.05, t => wallH + 0.02 + t / D * 0.1, win); wall(V(hw, 0, zB), V(hw, 0, zF), -0.05, t => wallH + 0.02 + t / D * 0.1, win);
    // front: low wall under the counter, side panels
    wall(V(-hw, 0, zF), V(-hw + 0.75, 0, zF), -0.05, flat); wall(V(hw - 0.95, 0, zF), V(hw, 0, zF), -0.05, flat); wall(V(-hw + 0.75, 0, zF), V(hw - 0.95, 0, zF), -0.05, () => 0.94);
    // window frames, amber panes
    for (const s of [-1, 1]) { const x = s * hw, zc = zB + 1.95; for (const y of [0.97, 1.96]) b.board('beam', xf(x, y, zc), 0.09, 0.07, 1.4); for (const dz of [-0.62, 0, 0.62]) b.board('beam', xf(x, 1.46, zc + dz, Math.PI / 2), dz ? 0.08 : 0.04, dz ? 0.07 : 0.03, 1.0); b.board('beam', xf(x, 1.46, zc), 0.04, 0.03, 1.24); b.geo('pane', xf(x, 1.46, zc, 0, Math.PI / 2), new THREE.PlaneGeometry(1.22, 0.95)); }
    // counter: one thick, knife-scarred slab
    b.board('plank', xf((-0.2) / 2, 0.985, zF + 0.1, 0, Math.PI / 2), 0.62, 0.085, W - 1.55, { segs: 8, jit: 0.006, c: 0.018, tint: [1.15, 0.92, 0.7] });
    for (let i = 0; i < 4; i++) b.board('beam', xf(-hw + 1.0 + i * 1.33, 0.76, zF + 0.17, 0.75), 0.06, 0.06, 0.42);
    // awning flap propped above the counter
    // roof: porch pitch and main pitch in rusty sheets, laid a little crooked
    const rafters = z => { }; const ridgeY = 3.35, ridgeZ = -1.7, eaveF = [2.28, porch + 0.35], eaveB = [2.28, zB - 0.45];
    for (const [y1, z1] of [eaveF, eaveB]) {
      const dz = z1 - ridgeZ, dy = y1 - ridgeY, L = Math.hypot(dz, dy), a = Math.atan2(-dy, Math.abs(dz)), s = Math.sign(dz);
      for (let i = 0; i <= 6; i++) b.board('beam', along(V(-hw - 0.2 + i * (W + 0.4) / 6, ridgeY - 0.09, ridgeZ), V(-hw - 0.2 + i * (W + 0.4) / 6, y1 - 0.09, z1 - s * 0.1)), 0.07, 0.1, L - 0.1, { segs: 2 });
      const rows = L > 3.6 ? 2 : 1, n = 9;
      for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
        const t = (row + 0.5) / rows, x = (i + 0.5) / n * (W + 0.9) - (W + 0.9) / 2, y = lerp(ridgeY, y1, t) - 0.025 * row + 0.03 + (i % 2) * 0.012, z = lerp(ridgeZ, z1, t);
        tinSheet(b, xf(x, y, z, 0, s < 0 ? Math.PI : 0, 0).multiply(xf(0, 0, 0, a, (r() - 0.5) * 0.02, 0)), (W + 0.9) / n + 0.07, L / rows + 0.14 + r() * 0.12, r);
      }
    }
    b.lathe; for (let i = 0; i < 4; i++) { const x = -hw - 0.35 + (i + 0.5) * (W + 0.7) / 4; for (const s of [-1, 1]) b.board('rust', xf(x, ridgeY + 0.045, ridgeZ, s * 0.3).multiply(xf(0, 0, s * 0.09, 0, Math.PI / 2)), 0.2, 0.008, (W + 0.7) / 4 + 0.05, { c: 0.002 }); }
    // gable ends
    for (const s of [-1, 1]) for (let i = 0; i < 24; i++) { const z = zB - 0.02 + (i + 0.5) * (D + 0.04) / 24, top = z > ridgeZ ? lerp(ridgeY, eaveF[0], (z - ridgeZ) / (eaveF[1] - ridgeZ)) : lerp(ridgeY, eaveB[0], (z - ridgeZ) / (eaveB[1] - ridgeZ)); if (top - wallH > 0.04) b.board('wall', xf(s * (hw + 0.012), (top + wallH) / 2 - 0.05, z, Math.PI / 2, 0, 0), 0.022, 0.172, top - wallH, { tint: [0.93, 1, 0.92] }); }
    // moss and leaf litter on the roof
    for (let i = 0; i < 46; i++) { const f = r() < 0.6, t = r() ** 0.6, [y1, z1] = f ? eaveF : eaveB, x = (r() - 0.5) * (W + 0.6); b.cushion('moss', xf(x, lerp(ridgeY, y1, t) + 0.065, lerp(ridgeZ, z1, t), Math.atan2(ridgeY - y1, Math.abs(z1 - ridgeZ)) * (f ? 1 : -1), r() * 0.2), 0.09 + r() * 0.3, 0.03 + r() * 0.05, 0.08 + r() * 0.26); }
    // stovepipe
    b.tube('rust', [V(-1.9, 2.4, -2.9), V(-1.9, 3.75, -2.9), V(-1.88, 3.9, -2.86), V(-1.72, 4.02, -2.7), V(-1.7, 4.28, -2.68)], 0.085, { sides: 12 }); b.lathe('rust', xf(-1.7, 4.36, -2.68, 0.1), [[0.2, 0], [0.12, 0.08], [0, 0.13]], { sides: 12 }); for (const a of [0, 2.1, 4.2]) b.tube('iron', [V(-1.7 + Math.cos(a) * 0.08, 4.26, -2.68 + Math.sin(a) * 0.08), V(-1.7 + Math.cos(a) * 0.12, 4.38, -2.68 + Math.sin(a) * 0.12)], 0.006, { sides: 4 });

    // ---- stock behind the counter
    for (const [y, dep] of [[0.55, 0.36], [1.05, 0.34], [1.5, 0.3], [1.92, 0.26]]) { b.board('plank', xf(0, y, zB + 0.2 + dep / 2 - 0.1, 0, Math.PI / 2), dep, 0.035, W - 0.5, { segs: 6, sag: 0.02, tint: WOOD }); 
      for (let x = -hw + 0.4; x < hw - 0.4;) { const k = r(), z = zB + 0.2 + (r() - 0.5) * 0.06, s = 0.8 + r() * 0.5;
        if (k < 0.42) { b.at(xf(x, y + 0.02, z), () => { b.lathe('jar', xf(), [[0, 0], [0.05 * s, 0], [0.055 * s, 0.01], [0.055 * s, 0.12 * s], [0.04 * s, 0.14 * s], [0.04 * s, 0.155 * s]], { sides: 12, tint: [[1, 0.6, 0.2], [0.8, 0.25, 0.12], [0.5, 0.7, 0.25], [0.95, 0.85, 0.5]][Math.floor(r() * 4)] }); b.lathe('tin', xf(0, 0.15 * s, 0), [[0.044 * s, 0], [0.044 * s, 0.018], [0, 0.02]], { sides: 12 }); }); x += 0.13 * s; }
        else if (k < 0.62) { b.lathe('paint', xf(x, y + 0.02, z), [[0, 0], [0.045, 0], [0.045, 0.13 * s], [0.04, 0.135 * s], [0, 0.133 * s]], { sides: 14, tint: [[1.1, 0.35, 0.2], [0.3, 0.5, 0.6], [1.2, 0.95, 0.4], [0.9, 0.9, 0.8]][Math.floor(r() * 4)] }); x += 0.11; }
        else if (k < 0.8) { b.board('plank', xf(x + 0.08, y + 0.09, z, 0, (r() - 0.5) * 0.2), 0.24, 0.14 * s, 0.2, { tint: [1.1, 0.85, 0.6] }); x += 0.28; }
        else x += 0.12; } }
    // counter top: scales, bait box with worms of cork, a bell, a stack of tins
    bucket(b, xf(1.5, 1.03, 0.08), 0.62); b.board('plank', xf(-1.75, 1.08, 0.12), 0.4, 0.12, 0.3, { tint: [1.0, 0.72, 0.5] });
    for (let i = 0; i < 6; i++) b.lathe('paint', xf(-1.9 + i * 0.06, 1.17 + (i % 2) * 0.01, 0.06 + (i % 3) * 0.05, 1.2, i), [[0, -0.03], [0.02, 0], [0.012, 0.03], [0, 0.04]], { sides: 8, tint: i % 2 ? [1.2, 0.3, 0.15] : [1.2, 1.1, 0.9] });
    b.lathe('brass', xf(1.02, 1.03, 0.22), [[0, 0], [0.06, 0], [0.062, 0.008], [0.05, 0.012], [0.048, 0.03], [0.03, 0.05], [0.008, 0.056], [0.008, 0.07], [0, 0.072]], { sides: 18 });
    // spring scale from the lintel, onions of garlic, nets and floats, rods in the corner
    b.tube('iron', [V(1.9, 2.3, 0.15), V(1.9, 2.05, 0.15)], 0.006, { sides: 4 }); b.lathe('brass', xf(1.9, 1.94, 0.17, Math.PI / 2), [[0, -0.02], [0.1, -0.02], [0.105, 0], [0.1, 0.012], [0.088, 0.012], [0, 0.008]], { sides: 22 }); for (let i = 0; i < 3; i++) b.tube('iron', [V(1.9, 1.83, 0.15), V(1.9 + Math.cos(i * 2.1) * 0.13, 1.56, 0.15 + Math.sin(i * 2.1) * 0.13)], 0.003, { sides: 4 }); b.lathe('tin', xf(1.9, 1.51, 0.15), [[0, 0], [0.08, 0.008], [0.14, 0.05], [0.146, 0.052], [0.08, 0.014], [0, 0.006]], { sides: 18 });
    for (let i = 0; i < 5; i++) { const x = -hw + 0.3 + i * 0.11, z = porch - 0.5 - i * 0.22; b.tube('cane', [V(x - 0.2, 0, zF + 0.28 + i * 0.05), V(x - 0.14, 1.0, zF + 0.16 + i * 0.04), V(x - 0.02 + i * 0.03, 2.1, zF + 0.1)], [0.014, 0.011, 0.005], { sides: 6 }); }
    // clutter on the porch
    crabTrap(b, xf(hw - 0.5, 0, porch - 0.55, 0, 0.2)); crabTrap(b, xf(hw - 0.46, 0.43, porch - 0.6, 0, -0.12)); crabTrap(b, xf(hw - 0.55, 0.86, porch - 0.5, 0, 0.4)); crabTrap(b, xf(hw + 0.02 - 0.45, 0, porch - 1.32, 0, 0.05));
    barrel(b, xf(-hw + 0.42, 0, porch - 0.62), 0.98); barrel(b, xf(-hw + 0.4, 0, 0.62, 0, 1), 0.86); bucket(b, xf(-hw + 0.45, 0.8, porch - 0.6), 0.9, false);
    ropeCoil(b, -hw + 1.15, 0.0, porch - 0.5, 0.2);
    const hung = [[-hw + 0.1, 2.1, porch - 0.16, [1.2, 0.4, 0.2], [1.2, 1.1, 0.9]], [-hw + 0.24, 1.9, porch - 0.13, [0.3, 0.6, 0.6], [1.3, 0.9, 0.3]], [-hw - 0.03, 1.78, porch - 0.13, [1.3, 1.0, 0.35], [0.3, 0.35, 0.4]]];
    for (const [x, y, z, t1, t2] of hung) { buoy(b, xf(x, y - 0.2, z, 0.05, 0, 0.08), t1, t2); b.tube('rope', [V(x, y + 0.08, z), V(-hw + 0.05, 2.25, porch - 0.2)], 0.007, { sides: 4, uv: 0.05 }); }
  });
  // lanterns along the porch beam, one over the counter
  const flames = [];
  b.at(M, () => { for (const [x, y, z, s] of [[-1.75, 2.13, porch - 0.25, 0.95], [1.7, 2.12, porch - 0.25, 0.95], [-1.15, 2.3, 0.1, 1.2]]) flames.push(lantern(b, x, y, z, s)); });
  for (const f of flames) f.applyMatrix4(M);
  lights.push({ p: flames[2].clone().add(V(0, -0.1, 0)), i: 9, d: 9 });
  // name board on the roof edge, menu slate
  const name = signTexture(1024, 256, '#254b46', g => { g.strokeStyle = '#e9c98a'; g.lineWidth = 9; g.strokeRect(20, 20, 984, 216); g.fillStyle = '#f2ddb0'; g.textAlign = 'center'; g.font = 'bold 118px Georgia, serif'; g.fillText("THIBODEAUX'S", 512, 138, 900); g.font = 'italic bold 50px Georgia, serif'; g.fillStyle = '#e58a4a'; g.fillText('live bait  ·  gumbo  ·  no refunds', 512, 206, 900); }, 5);
  sign(group, b, M.clone().multiply(xf(0.0, 2.72, porch + 0.2, -0.1)), 3.5, 0.86, name, { tilt: -0.022 });
  for (const x of [-1.2, 1.2]) b.board('beam', M.clone().multiply(xf(x, 2.55, porch + 0.12, Math.PI / 2)), 0.07, 0.07, 0.9);
  const slate = signTexture(384, 512, '#23262a', g => { g.fillStyle = '#e8e4d6'; g.textAlign = 'center'; g.font = 'bold 54px "Segoe Print", "Comic Sans MS", cursive'; g.fillText('TODAY', 192, 84); g.font = '40px "Segoe Print", "Comic Sans MS", cursive'; ['shrimp   (alive)', 'shrimp   (less so)', 'gumbo   (don\'t ask)', 'advice   free', 'hats   wanted'].forEach((s, i) => g.fillText(s, 192, 164 + i * 70, 350)); }, 8);
  sign(group, b, M.clone().multiply(xf(hw - 0.47, 1.42, 0.05)), 0.62, 0.84, slate, { tilt: 0.03 });
  return { flames };
}
export function ropeCoil(b, x, y, z, R = 0.2) { const q = []; for (let i = 0; i < 80; i++) { const a = i / 14 * 6.283, k = Math.floor(i / 14); q.push(V(x + Math.cos(a) * (R - (k % 2) * 0.03 + 0.012 * Math.sin(i)), y + 0.022 + i / 14 * 0.034, z + Math.sin(a) * (R - (k % 2) * 0.03))); } b.tube('rope', q, 0.021, { sides: 6, uv: 0.13 }); }

// ---- a clinker skiff: used half-sunk, and as the pirogue tied under the shack ------------------------------------
export function skiff(b, M, { L = 4.4, W = 1.5, D = 0.62, broken = false, tint = [0.75, 0.85, 0.85], mat = 'hull' } = {}) {
  const S = 6, N = 16, sec = (t, k) => {                    // t 0 stern..1 bow, k 0 keel..1 gunwale
    const beam = W / 2 * (0.72 + 0.28 * Math.sin(Math.min(1, t * 1.7) * Math.PI / 2)) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.4)), 0.72), a = Math.pow(k, 0.62);
    return V(beam * a + 0.012, D * (Math.pow(k, 1.55) + 0.42 * Math.pow(t, 3) + 0.05 * (1 - t) * k) + 0.1 * Math.pow(t, 4), (t - 0.5) * L + 0.12 * k * t);
  };
  b.at(M, () => {
    for (const sd of [-1, 1]) for (let s = 0; s < S; s++) {
      const hole = broken && sd > 0 && s === 3;
      for (const [i0, i1] of hole ? [[0, 5], [9, N]] : [[0, N]]) {
        const pos = [], uv = [], col = [], idx = [], v = 0.8 + b.r() * 0.35;
        for (let i = i0; i <= i1; i++) for (const [e, f] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const t = i / N, p = sec(t, Math.min(1, (s + (e ? 1.12 : 0)) / S)); p.x += (e ? 0.018 : 0.0) - f * 0.02; pos.push(p.x * sd, p.y + f * 0.004, p.z); uv.push(s * 0.2 + e * 0.16, p.z); const q = v * (f ? 0.72 : 1) * (e ? 1 : 0.62); col.push(tint[0] * q, tint[1] * q, tint[2] * q);
        }
        for (let i = 0; i < i1 - i0; i++) for (let e = 0; e < 4; e++) { const a = i * 4 + e, c = i * 4 + (e + 1) % 4; sd > 0 ? idx.push(a, a + 4, c, c, a + 4, c + 4) : idx.push(a, c, a + 4, c, c + 4, a + 4); }
        const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g0.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g0.setIndex(idx);
        const g = g0.toNonIndexed(); g.computeVertexNormals(); b.geo(mat, xf(), g);
      }
    }
    for (let i = 1; i < 9; i++) for (const sd of [-1, 1]) { const q = []; for (let k = 0; k <= 6; k++) { const p = sec(i / 9.5, k / 6); q.push(V((p.x - 0.045) * sd, p.y + 0.02, p.z)); } b.tube('beam', q, 0.021, { sides: 5 }); }
    for (const sd of [-1, 1]) { const q = []; for (let i = 0; i <= N; i++) { const p = sec(i / N, 1); q.push(V(p.x * sd, p.y + 0.02, p.z)); } b.tube('beam', q, 0.03, { sides: 7, tint: [1.1, 0.9, 0.7] }); }
    { const q = []; for (let i = 0; i <= N; i++) { const p = sec(i / N, 0); q.push(V(0, p.y - 0.02, p.z)); } b.tube('beam', q, 0.035, { sides: 6 }); }
    for (let s = 0; s < 4; s++) { const p = sec(0, (s + 0.5) / 4); b.board(mat, xf(0, p.y, p.z, 0, Math.PI / 2), 0.03, D / 4 + 0.03, p.x * 2, { tint }); }
    for (const t of [0.22, 0.52, 0.76]) { const p = sec(t, 0.72); if (broken && t === 0.52) { b.board('plank', xf(0.1, p.y - 0.12, p.z, 0.2, 1.2, 0.3), 0.22, 0.03, p.x * 1.8, { tint: WOOD }); continue; } b.board('plank', xf(0, p.y, p.z, 0, Math.PI / 2), 0.24, 0.03, p.x * 2 - 0.03, { tint: WOOD }); }
  });
}
