// The Endgame is We: what this game draws that the first one never had to. Heart plates, harpoon lines, thrown flasks
// and what they leave, marked circles, lamps and the great light, hot springs, the blessing, and hearts.
import { REVIVE, DUO, duoReady } from './pair.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot;
const PINK = '#ff7ab8', H1 = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export function createPairFx(scene, helpers) {
  const { THREE } = helpers, root = new THREE.Group(); root.name = 'pairfx'; scene.add(root);
  const mats = {};
  const basic = (key, o) => mats[key] ||= new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o });
  // pools of plain meshes, taken again from the start each frame
  const pools = {};
  const pool = (key, make) => { const p = pools[key] ||= { list: [], n: 0, make }; const o = p.list[p.n] || (p.list[p.n] = root.add(make()).children.at(-1)); p.n++; o.visible = true; return o; };

  const heartShape = (() => { const s = new THREE.Shape(); s.moveTo(0, -1); s.bezierCurveTo(-0.35, -0.6, -1.05, -0.2, -1, 0.32); s.bezierCurveTo(-0.95, 0.85, -0.25, 0.95, 0, 0.42); s.bezierCurveTo(0.25, 0.95, 0.95, 0.85, 1, 0.32); s.bezierCurveTo(1.05, -0.2, 0.35, -0.6, 0, -1); return s; })();
  const heartGeo = new THREE.ShapeGeometry(heartShape, 10); heartGeo.rotateX(-Math.PI / 2);
  const heartUp = new THREE.ExtrudeGeometry(heartShape, { depth: 0.36, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 8 }); heartUp.translate(0, 0, -0.18);
  const rod = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); rod.rotateZ(Math.PI / 2);
  const flat = (k, x, y, s, a, col, yaw = 0, h = 0.16) => { const m = pool('flat', () => { const m = new THREE.Mesh(heartGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = 4; return m; }); m.position.set(x, h + k * 0.02, y); m.rotation.y = yaw; m.scale.set(s, 1, s); m.material.color.set(col); m.material.opacity = a; };
  const line = (x0, h0, y0, x1, h1, y1, w, col, a) => { const m = pool('rod', () => new THREE.Mesh(rod, new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }))); m.position.set((x0 + x1) / 2, (h0 + h1) / 2, (y0 + y1) / 2); const d = new THREE.Vector3(x1 - x0, h1 - h0, y1 - y0), l = d.length() || 1; m.quaternion.setFromUnitVectors(X, d.divideScalar(l)); m.scale.set(l, w, w); m.material.color.set(col); m.material.opacity = a; };
  const X = new THREE.Vector3(1, 0, 0);

  // hearts in the air: every spark the rules throw in that pink is one
  const CAP = 260, pos = new Float32Array(CAP * 3), col = new Float32Array(CAP * 4), pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.translate(32, 34); x.scale(26, -26); x.beginPath(); x.moveTo(0, -1); x.bezierCurveTo(-0.35, -0.6, -1.05, -0.2, -1, 0.32); x.bezierCurveTo(-0.95, 0.85, -0.25, 0.95, 0, 0.42); x.bezierCurveTo(0.25, 0.95, 0.95, 0.85, 1, 0.32); x.bezierCurveTo(1.05, -0.2, 0.35, -0.6, 0, -1); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 0.14; x.strokeStyle = '#8a1f4e'; x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: tex, size: 3.4, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  pts.frustumCulled = false; pts.renderOrder = 9; root.add(pts);
  const pink = new THREE.Color('#ff86bf'), rose = new THREE.Color('#ffd2e6');

  // the lighthouse's light: two long flat fans and a cone
  const fan = new THREE.Mesh(new THREE.CircleGeometry(330, 10, -0.1, 0.2), basic('fan', { color: '#ffedb0', opacity: 0.2, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); fan.geometry.rotateX(-Math.PI / 2); fan.visible = false; fan.renderOrder = 6; root.add(fan);
  const ray = new THREE.Mesh(new THREE.ConeGeometry(30, 330, 14, 1, true), basic('ray', { color: '#fff0c0', opacity: 0.12, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); ray.geometry.rotateZ(Math.PI / 2); ray.geometry.translate(165, 0, 0); ray.visible = false; ray.renderOrder = 7; root.add(ray);

  let clock = 0;
  function update(g, L, dt, view) {
    clock += dt;
    const T = clock, m = g.map, C = L.C, { SOFT, PUFF, STAR, DOT } = L.cells, { D_RING, D_DISC, D_BLOT, D_SWIRL } = L.decals;
    for (const k in pools) { pools[k].n = 0; }
    const [A, B] = g.kits.map(k => k.boss);

    // ---- on the ground
    for (const q of m.plates || []) {
      for (const [p, on] of [[q.a, q.la], [q.b, q.lb]]) {
        if (!p) continue;
        const lit = on && !q.open, a = q.open ? 0.25 : 0.95, s = 11 + (lit ? 0.6 * Math.sin(T * 9) : 0);
        L.DEC.add(p.x, p.y, 17, D_DISC, 1, q.open ? 0.12 : 0.4, 0.2, 0, 0, 0, C('#2a1420'));
        L.DEC.add(p.x, p.y, 17, D_RING, 3, a * 0.8, 14.5, 1.3, 0, 0, C(lit ? '#ffe9f4' : '#c9386f'), C(PINK));
        flat(0, p.x, p.y, s, a, q.open ? '#8d6a78' : lit ? '#ff9ac8' : '#d8417f');
        if (!q.open) flat(1, p.x, p.y, s * (lit ? 0.35 + 0.65 * q.t : 0.42), 0.9, lit ? '#fff4fa' : '#ff8fc0');
        if (lit) L.ADD.add(p.x, 3, p.y, C(PINK), 0.35, 26, SOFT);
      }
    }
    for (const z of g.zones) {
      const k = clamp(z.t / z.T, 0, 1), hot = C(z.kind === 'holy' ? '#ffd45c' : '#ff6a4a'), edge = C(z.kind === 'holy' ? '#fff6cf' : '#ffd0a8'), al = z.done ? 0.3 : 1;
      L.DEC.add(z.x, z.y, z.r + 3, D_RING, 2, 0.95 * al, z.r, 1.6, 0, 0, edge, hot);
      L.DEC.add(z.x, z.y, Math.max(2, z.r * k), D_DISC, 1, 0.42 * al, 0.1, 0, 0, 0, hot);
      if (z.kind === 'holy') for (let i = 0; i < 4; i++) { const a = T * 1.4 + i / 4 * TAU; L.ADD.add(z.x + Math.cos(a) * z.r, 1.4 + k * 5, z.y + Math.sin(a) * z.r, edge, 0.9 * al, 2.6, STAR, T * 3); }
      if (k > 0.75) L.ADD.add(z.x, 2, z.y, hot, 0.5 * al, z.r * 1.7, SOFT);
    }
    for (const o of g.goo) {
      const k = Math.min(1, o.t * 3) * Math.min(1, (o.life - o.t) / 1.2);
      L.DEC.add(o.x, o.y, o.r * 1.1, D_BLOT, o.seed % 97, 0.85 * k, 0, 0, 0, 0, C('#5e9a1c'), C('#a8e83e'));
      L.DEC.add(o.x, o.y, o.r * 0.7, D_BLOT, o.seed % 61, 0.6 * k, 0, 0, 0, 0, C('#b8f04a'), C('#e2ff8a'));
      for (let i = 0; i < 4; i++) { const s = (T * 0.7 + H1(o.seed + i)) % 1, a = H1(o.seed + i * 3 + Math.floor(T * 0.7 + H1(o.seed + i))) * TAU, r = o.r * 0.7 * H1(i * 7 + o.seed); L.NORM.add(o.x + Math.cos(a) * r, 0.4 + s * 2.4, o.y + Math.sin(a) * r, C('#c6f45a'), 0.8 * (1 - s) * k, 1 + s * 1.4, DOT); }
    }
    for (const o of g.flasks) {
      const k = clamp(o.t / o.T, 0, 1), x = o.x0 + (o.x - o.x0) * k, y = o.y0 + 5 + (o.y - o.y0 - 5) * k, h = 6 + Math.sin(k * Math.PI) * 26;
      L.DEC.add(o.x, o.y, 18, D_RING, 1, 0.7, 16, 1, 0, 0, C('#c6f45a'), C('#5e9a1c'));
      L.NORM.add(x, h, y, C('#9ae03a'), 1, 3.4, DOT); L.NORM.add(x, h + 1.6, y, C('#f2ffe0'), 1, 1.6, DOT); L.ADD.add(x, h, y, C('#9ae03a'), 0.5, 7, SOFT);
    }
    for (const s of m.springs || []) {
      if (!s.done) { const n = Math.ceil(s.k * 24); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / 24 * TAU; flat(2, s.x + Math.cos(a) * (s.r + 4), s.y + Math.sin(a) * (s.r + 4), 1.7, 1, '#ff7ab8', 0, 0.5); } }
      for (let i = 0; i < 7; i++) { const c = (T * 0.22 + i / 7 + s.x) % 1, a = H1(i + s.x) * TAU, r = s.r * 0.8 * H1(i * 5 + s.y); L.NORM.add(s.x + Math.cos(a) * r + Math.sin(T + i) * 2, 1 + c * 20, s.y + Math.sin(a) * r * 0.8, C('#ffffff'), 0.26 * Math.sin(c * Math.PI), 5 + c * 9, PUFF, i + c); }
      if (s.in === 2) L.DEC.add(s.x, s.y, s.r + 8, D_RING, 5, 0.6 + 0.2 * Math.sin(T * 5), s.r + 1, 1.5, 0, 0, C('#ffd2e6'), C(PINK));
    }
    // ---- lamps and the great light
    for (const l of m.lamps || []) {
      if (l.lit) { for (let i = 0; i < 5; i++) L.FLAMES.add(l.x + Math.cos(i * 2.4) * 1.7, l.y + Math.sin(i * 2.4) * 1.2, 9 + H1(i) * 3, 3.4, i + l.i * 9, 0.95, 0, 8.4); L.ADD.add(l.x, 12, l.y, C('#ffb050'), 0.5 + 0.08 * Math.sin(T * 11 + l.i), 34, SOFT); L.DECA.add(l.x, l.y, 46, D_DISC, l.i, 0.32, 0.4, 0, 0, 0, C('#ff9a3c')); }
      else if (l.k > 0) { const n = Math.ceil(l.k * 20); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / 20 * TAU; L.ADD.add(l.x + Math.cos(a) * 13, 1, l.y + Math.sin(a) * 13, C('#ffb050'), 1, 2.6, DOT); } L.FLAMES.add(l.x, l.y, 3 + l.k * 7, 2 + l.k * 2, 4, l.k, 0, 8.4); }
      if (!l.lit && (!l.i || m.lamps[l.i - 1].lit)) L.DEC.add(l.x, l.y, 33, D_RING, 1, 0.5 + 0.2 * Math.sin(T * 4), 30, 1, 0, 0, C('#ffe3a0'), C('#ffb040'));
    }
    fan.visible = ray.visible = !!m.beam;
    if (m.beam) { const h = 56; fan.position.set(180, 0.4, 70); fan.rotation.y = -m.beam.a; ray.position.set(180, h, 70); ray.rotation.set(0, -m.beam.a, -0.17); L.ADD.add(180, h, 70, C('#fff4d0'), 1, 40, SOFT); }
    for (const b of m.braziers || []) for (let i = 0; i < 4; i++) L.FLAMES.add(b.x + Math.cos(i * 2.4) * 1.5, b.y + Math.sin(i * 2.4), 8 + H1(i) * 3, 3, i + b.x, 0.95, 0, 8.4);

    // ---- the units with something of their own going on
    for (const u of g.units) {
      if (u.dead || u.gone) continue;
      if (u.hook) {
        const b = g.kits[u.hook.w].boss, k = clamp(u.hook.t / 0.35, 0, 1), x = u.x + (b.x - u.x) * k, y = u.y + (b.y - u.y) * k, n = 7;
        let px = u.x, ph = 5, py = u.y; for (let i = 1; i <= n; i++) { const q = i / n, qx = u.x + (x - u.x) * q, qy = u.y + (y - u.y) * q, qh = 5 + 3 * q - Math.sin(q * Math.PI) * 2.5 * (k < 1 ? 1 : 0.4); line(px, ph, py, qx, qh, qy, 0.28, '#e9dcc0', 1); px = qx; ph = qh; py = qy; }
        L.NORM.add(x, 8, y, C('#dfe6ee'), 1, 3.2, STAR, T * 2);
      }
      if (u.cls === 'bard') for (let i = 0; i < 2; i++) { const s = (T * 0.6 + i * 0.5 + u.id) % 1; L.DEC.add(u.x, u.y, 8 + s * 52, D_RING, u.id, 0.35 * (1 - s), 6 + s * 50, 0.8, 0, 0, C('#ffd76a'), C('#ff9ad0')); }
      if (u.tempo > g.t) L.ADD.add(u.x, 8.6 + Math.sin(T * 8 + u.id), u.y, C('#ffd76a'), 0.8, 1.5, STAR, T * 4);
      if (u.blindT > g.t) for (let i = 0; i < 2; i++) { const a = T * 7 + i * Math.PI; L.ADD.add(u.x + Math.cos(a) * 2, 7, u.y + Math.sin(a) * 2, C('#fff4d0'), 0.9, 1.6, STAR); }
      if (u.cls === 'engineer' && u.build > 0) L.ADD.add(u.x + 6, 3, u.y + 1, C('#ffe08a'), 0.5 + 0.5 * Math.sin(T * 40), 5, STAR, T * 9);
      if (u.cls === 'officiant') {
        const h = 16;
        if (u.bless > 0) { for (let i = 0; i < 14; i++) { const a = T * 0.9 + i / 14 * TAU; L.ADD.add(u.x + Math.cos(a) * 13, 3 + (i % 3) * 6 + Math.sin(T * 2 + i), u.y + Math.sin(a) * 13, C('#ffe9a0'), 0.9, 2.4, STAR, a); } L.DEC.add(u.x, u.y, 18, D_RING, 1, 0.9, 15, 1.8, 0, 0, C('#fff6cf'), C('#ffc84a')); L.ADD.add(u.x, h, u.y, C('#ffdc80'), 0.32, 44, SOFT); }
        else for (let i = 0; i < 5; i++) { const a = T * 5 + i / 5 * TAU; L.NORM.add(u.x + Math.cos(a) * 7, 21, u.y + Math.sin(a) * 7, C('#ffe08a'), 1, 2.4, STAR, a); }
      }
    }
    // a chaperone's line in the sand
    if (g.chap > g.t && !A.dead && !B.dead) { const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, a = Math.atan2(B.y - A.y, B.x - A.x) + Math.PI / 2; for (let i = -7; i <= 7; i++) L.ADD.add(mx + Math.cos(a) * i * 4, 1 + 7 * Math.abs(Math.sin(T * 3 + i)), my + Math.sin(a) * i * 4, C('#ffe08a'), 0.8, 2.6, DOT); }

    // ---- the two of you
    const both = !A.dead && !B.dead, ready = duoReady(g);
    if (both && g.love > 0.05 && !(g.chap > g.t)) {      // the bond: a string of lights between you, brighter as it fills
      const n = 12, k = g.love, d = hyp(A.x - B.x, A.y - B.y);
      if (d < 190) for (let i = 1; i < n; i++) { const q = (i + T * 0.8 % 1) / n; if (q > 1) continue; L.ADD.add(A.x + (B.x - A.x) * q, 9 + Math.sin(q * Math.PI) * 9 + Math.sin(T * 3 + i), A.y + (B.y - A.y) * q, C(ready ? '#ffd2e6' : PINK), (0.15 + k * 0.6) * Math.sin(q * Math.PI), 1.2 + k * 1.6, DOT); }
    }
    const big = (x, h, y, s, spin, a = 1) => { const o = pool('big', () => { const o = new THREE.Mesh(heartUp, new THREE.MeshLambertMaterial({ color: '#ff5fa2', emissive: '#c41f68', emissiveIntensity: 0.55, transparent: true })); return o; }); o.position.set(x, h, y); o.rotation.set(-0.35, spin, 0); o.scale.setScalar(s); o.material.opacity = a; };
    if (ready) big((A.x + B.x) / 2, 34 + Math.sin(T * 3) * 1.5, (A.y + B.y) / 2, 4.6 + 0.5 * Math.sin(T * 9), T * 1.6);
    if (g.duo) {
      const q = g.duo, k = clamp(q.t / DUO.at, 0, 1), af = clamp((q.t - DUO.at) / (DUO.t - DUO.at), 0, 1);
      if (q.t < DUO.at) { big(q.x, 14 + k * 26, q.y, 3 + k * 15, T * (3 + k * 14)); L.DEC.add(q.x, q.y, DUO.r + 4, D_RING, 1, 0.8 * k, DUO.r, 2, 0, 0, C('#ffd2e6'), C(PINK)); L.ADD.add(q.x, 18, q.y, C(PINK), 0.6 * k, 80, SOFT); }
      else { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, r = DUO.r * (0.15 + af * 0.95); flat(3, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, 7 * (1 - af * 0.5), 1 - af, i % 2 ? '#ff7ab8' : '#ffd2e6', -a - Math.PI / 2, 2 + 6 * Math.sin(af * Math.PI)); } L.ADD.add(q.x, 12, q.y, C('#ffe3f0'), 0.9 * (1 - af), 190, SOFT); flat(4, q.x, q.y, 20 + af * 80, 0.55 * (1 - af), '#ff9ac8'); }
    }
    for (const k of g.kits) {
      const b = k.boss;
      if (!b.dead) continue;
      const r = m.reviveR || REVIVE.r;
      if (b.held !== undefined) continue;
      L.DEC.add(b.x, b.y, r + 3, D_RING, 1, 0.55 + 0.25 * Math.sin(T * 4), r, 1.2, 0, 0, C('#ffd2e6'), C(PINK));
      const n = Math.ceil((b.rev || 0) * 28); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / 28 * TAU; flat(5, b.x + Math.cos(a) * (r - 4), b.y + Math.sin(a) * (r - 4), 2, 1, '#ff7ab8', 0, 0.6); }
      big(b.x, 24 + Math.sin(T * 2.4) * 2, b.y, 2.6 + (b.rev || 0) * 3, T * 1.2, 0.9);
    }

    // ---- hearts
    let n = 0;
    for (const p of g.parts) {
      if (p.kind !== PINK || n >= CAP) continue;
      const life = p.life ?? p.max ?? 1, a = clamp((life - (p.t || 0)) / life * 1.6, 0, 1), c = (n & 3) ? pink : rose;
      pos[n * 3] = p.x; pos[n * 3 + 1] = 7 + (p.z || 0) + (p.t || 0) * 12; pos[n * 3 + 2] = p.y;
      col[n * 4] = c.r; col[n * 4 + 1] = c.g; col[n * 4 + 2] = c.b; col[n * 4 + 3] = a; n++;
    }
    pg.setDrawRange(0, n); pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    for (const k in pools) { const p = pools[k]; for (let i = p.n; i < p.list.length; i++) p.list[i].visible = false; }
  }
  return { update };
}
