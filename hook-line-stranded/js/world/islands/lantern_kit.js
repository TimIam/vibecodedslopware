// Geometry kit for Lantern Harbor: everything static is merged per material, and the light of every lantern and lit
// window is baked into two vertex attributes (colour + direction) which the shader treats as one extra PBR light.
// A town with 200 lamps therefore costs nothing at run time, yet wet stone still glints under each of them.
import * as THREE from 'three';
import { rng, clamp, lerp } from '../../core/util.js';

const V = new THREE.Vector3(), N = new THREE.Vector3(), M3 = new THREE.Matrix3();
class Buf {
  constructor(T, n = 4096) { this.T = T; this.a = new T(n); this.n = 0; }
  need(k) { if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  get out() { return this.a.slice(0, this.n); }
}

export function createKit(ctx) {
  const sets = new Map(), lamps = [], stack = [new THREE.Matrix4()], R = rng(4107);
  let lampBoost = 1;
  const top = () => stack[stack.length - 1];
  const set = name => { let s = sets.get(name); if (!s) sets.set(name, s = { p: new Buf(Float32Array, 65536), n: new Buf(Float32Array, 65536), u: new Buf(Float32Array, 65536), c: new Buf(Float32Array, 65536), i: new Buf(Uint32Array, 65536), v: 0 }); return s; };
  // positions, normals, uvs, indices in the current local frame; col = [r,g,b] or fn(x,y,z, world)->[r,g,b]
  const ID = new THREE.Matrix4(), m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  function mat(at) {
    if (!at) return top();
    if (at === 'world') return ID;
    if (at.isMatrix4) return m4.multiplyMatrices(top(), at);
    e.set(at.rx || 0, at.ry || 0, at.rz || 0, 'YXZ'); q.setFromEuler(e); P.set(at.x || 0, at.y || 0, at.z || 0);
    return m4.multiplyMatrices(top(), new THREE.Matrix4().compose(P, q, one));
  }
  function raw(name, p, n, u, idx, at, col = [1, 1, 1], colv) {
    const s = set(name), m = mat(at), k = p.length / 3, el = m.elements; M3.getNormalMatrix(m);
    s.p.need(k * 3); s.n.need(k * 3); s.c.need(k * 3); s.u.need(k * 2); s.i.need(idx.length);
    for (let j = 0; j < k; j++) {
      const x = p[j * 3], y = p[j * 3 + 1], z = p[j * 3 + 2];
      s.p.a[s.p.n++] = el[0] * x + el[4] * y + el[8] * z + el[12]; s.p.a[s.p.n++] = el[1] * x + el[5] * y + el[9] * z + el[13]; s.p.a[s.p.n++] = el[2] * x + el[6] * y + el[10] * z + el[14];
      N.set(n[j * 3], n[j * 3 + 1], n[j * 3 + 2]).applyMatrix3(M3).normalize(); s.n.a[s.n.n++] = N.x; s.n.a[s.n.n++] = N.y; s.n.a[s.n.n++] = N.z;
      s.u.a[s.u.n++] = u[j * 2]; s.u.a[s.u.n++] = u[j * 2 + 1];
      const c = colv ? colv[j] : 1, t = c.length ? c : null;
      s.c.a[s.c.n++] = col[0] * (t ? t[0] : c); s.c.a[s.c.n++] = col[1] * (t ? t[1] : c); s.c.a[s.c.n++] = col[2] * (t ? t[2] : c);
    }
    for (let j = 0; j < idx.length; j++) s.i.a[s.i.n++] = idx[j] + s.v;
    s.v += k;
  }

  // Box with worn (chamfered, smooth shaded) edges. Grain runs along the longest side (texture U).
  const box = (() => {
    const AX = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
    const idx = [], vid = (ax, sx, sy, sz) => ax * 8 + (sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 4 : 0);
    const dirs = [];
    for (let ax = 0; ax < 3; ax++) for (let k = 0; k < 8; k++) dirs.push([ax, k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]);
    const pt = (i) => { const d = dirs[i], b = 0.1; return [0, 1, 2].map(a => d[a + 1] * (1 - (a === d[0] ? 0 : b))); };
    const tri = (a, b, c) => { const A = pt(a), B = pt(b), C = pt(c), u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]); const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = A.map((v, i) => v + B[i] + C[i]); (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0) ? idx.push(a, b, c) : idx.push(a, c, b); };
    const id = (ax, s) => vid(ax, s[0], s[1], s[2]);
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const c = (u, v) => { const o = [0, 0, 0]; o[ax] = s; o[AX[ax][1]] = u; o[AX[ax][2]] = v; return id(ax, o); };
      tri(c(-1, -1), c(1, -1), c(1, 1)); tri(c(-1, -1), c(1, 1), c(-1, 1));
    }
    for (let ax = 0; ax < 3; ax++) { const a = AX[ax][1], b = AX[ax][2]; for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const c = (w, f) => { const o = [0, 0, 0]; o[ax] = w; o[a] = u; o[b] = v; return id(f, o); };
      tri(c(-1, a), c(1, a), c(1, b)); tri(c(-1, a), c(1, b), c(-1, b)); } }
    for (let k = 0; k < 8; k++) { const o = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]; tri(id(0, o), id(1, o), id(2, o)); }
    // faces that are always buried (the back of a wall block, the underside of a slab) can be left out: hide = '-z', '-y', '-y+z'
    const cut = {}, hidden = (h, full) => cut[h + full] || (cut[h + full] = (() => { const off = new Set(); for (let j = 0; j < h.length; j += 2) { const ax = 'xyz'.indexOf(h[j + 1]), s = h[j] === '-' ? -1 : 1; dirs.forEach((d, i) => { if (d[0] === ax && d[ax + 1] === s) off.add(i); }); } const src = full ? idx : plain, o = []; for (let i = 0; i < src.length; i += 3) if (!off.has(src[i]) && !off.has(src[i + 1]) && !off.has(src[i + 2])) o.push(src[i], src[i + 1], src[i + 2]); return o; })());
    const plain = idx.slice(0, 36), p = new Float32Array(72), n = new Float32Array(72), u = new Float32Array(48);
    return (name, w, h, d, at, col, b = 0.02, jit = 0, hide = '') => {
      const S = [w / 2, h / 2, d / 2]; b = Math.min(b, S[0] * 0.6, S[1] * 0.6, S[2] * 0.6);
      if (b <= 0.012 && !jit) b = 0; // thin sticks: 12 triangles
      const L = w >= h && w >= d ? 0 : h >= d ? 1 : 2, ou = R() * 7, ov = R() * 7;
      for (let i = 0; i < 24; i++) {
        const [ax] = dirs[i], sg = dirs[i], q3 = [0, 0, 0];
        for (let a = 0; a < 3; a++) q3[a] = sg[a + 1] * (S[a] - (a === ax ? 0 : b)) ;
        if (jit) { const h1 = Math.sin((i % 8) * 12.9 + ou * 50) * jit, h2 = Math.sin((i % 8) * 7.1 + ov * 31) * jit; q3[0] += h1; q3[1] += h2; q3[2] += (h1 + h2) * 0.5; }
        p[i * 3] = q3[0]; p[i * 3 + 1] = q3[1]; p[i * 3 + 2] = q3[2];
        n[i * 3] = n[i * 3 + 1] = n[i * 3 + 2] = 0; n[i * 3 + ax] = sg[ax + 1];
        let ua, va; if (ax === L) { ua = AX[ax][1]; va = AX[ax][2]; } else { ua = L; va = 3 - L - ax; }
        u[i * 2] = q3[ua] + ou; u[i * 2 + 1] = q3[va] + ov;
      }
      raw(name, p, n, u, hide ? hidden(hide, !!b) : b ? idx : plain, at, col);
    };
  })();

  // Surface from fn(u,v)->[x,y,z]; uv in metres through uvw=[lu,lv]; both=true draws the back as well
  function grid(name, nu, nv, fn, { uv = [1, 1], at, col, colf, both = false, flip = false, uvf } = {}) {
    const w = nu + 1, k = w * (nv + 1), p = new Float32Array(k * 3), n = new Float32Array(k * 3), u = new Float32Array(k * 2), cv = colf ? new Array(k) : null, idx = [], ou = R() * 9, ov = R() * 9;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv, c = j * w + i, r = fn(a, b, i, j); p[c * 3] = r[0]; p[c * 3 + 1] = r[1]; p[c * 3 + 2] = r[2];
      if (uvf) { const t = uvf(a, b, r); u[c * 2] = t[0]; u[c * 2 + 1] = t[1]; } else { u[c * 2] = a * uv[0] + ou; u[c * 2 + 1] = b * uv[1] + ov; }
      if (cv) cv[c] = colf(a, b, r);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    const g = (i) => { V.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); return V; };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) { A.copy(g(idx[t])); B.copy(g(idx[t + 1])).sub(A); C.copy(g(idx[t + 2])).sub(A); B.cross(C); for (let s = 0; s < 3; s++) { const o = idx[t + s] * 3; n[o] += B.x; n[o + 1] += B.y; n[o + 2] += B.z; } }
    // close seams (tubes, revolves): share normals of coincident first/last columns
    for (let j = 0; j <= nv; j++) { const a = j * w * 3, b = (j * w + nu) * 3; if (Math.abs(p[a] - p[b]) + Math.abs(p[a + 1] - p[b + 1]) + Math.abs(p[a + 2] - p[b + 2]) < 1e-5) for (let s = 0; s < 3; s++) { const q = n[a + s] + n[b + s]; n[a + s] = n[b + s] = q; } }
    for (let i = 0; i < k; i++) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; n[i * 3] /= l; n[i * 3 + 1] /= l; n[i * 3 + 2] /= l; }
    raw(name, p, n, u, idx, at, col, cv);
    if (both) { for (let i = 0; i < n.length; i++) n[i] = -n[i]; const r = []; for (let t = 0; t < idx.length; t += 3) r.push(idx[t], idx[t + 2], idx[t + 1]); raw(name, p, n, u, r, at, col, cv); }
  }
  // revolve a [r,y] profile about Y
  function lathe(name, prof, seg, { at, col, colf, rFn } = {}) {
    let len = 0; const L = prof.map((q3, i) => i ? len += Math.hypot(q3[0] - prof[i - 1][0], q3[1] - prof[i - 1][1]) : 0), rm = Math.max(...prof.map(a => a[0]));
    grid(name, seg, prof.length - 1, (u, v, i, j) => { const a = -u * Math.PI * 2, r = prof[j][0] * (rFn ? rFn(u, j) : 1); return [Math.cos(a) * r, prof[j][1], Math.sin(a) * r]; }, { at, col, colf, uvf: (u, v, r) => { const a = u * Math.PI * 2 * rm, l = L[Math.round(v * (prof.length - 1))]; return name === 'timber' || name === 'red' ? [l, a] : [a, l]; } });
  }
  const cyl = (name, r0, r1, h, seg, at, col, b = 0.015) => lathe(name, [[0, h], [r1 - b, h], [r1, h - b], [r0, b], [r0 - b, 0], [0, 0]].reverse(), seg, { at, col });
  // tube along world points
  function tube(name, pts, r, seg = 5, { col, closed, rf } = {}) {
    const c = pts.map(a => Array.isArray(a) ? new THREE.Vector3(...a) : a), T = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(), Y = new THREE.Vector3();
    let len = 0; const L = c.map((a, i) => i ? len += a.distanceTo(c[i - 1]) : 0);
    const fr = c.map((a, i) => { T.copy(c[Math.min(i + 1, c.length - 1)]).sub(c[Math.max(i - 1, 0)]).normalize(); X.crossVectors(Math.abs(T.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, T).normalize(); Y.crossVectors(T, X); return [X.clone(), Y.clone()]; });
    grid(name, seg, c.length - 1, (u, v, i, j) => { const a = u * Math.PI * 2, [x, y] = fr[j], rr = rf ? rf(v) : r, ca = Math.cos(a) * rr, sa = Math.sin(a) * rr; return [c[j].x + x.x * ca + y.x * sa, c[j].y + x.y * ca + y.y * sa, c[j].z + x.z * ca + y.z * sa]; }, { at: 'world', col, uvf: (u, v, _r) => [L[Math.round(v * (c.length - 1))], u * Math.PI * 2 * r] });
  }
  const sag = (a, b, s, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return new THREE.Vector3(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - s * 4 * t * (1 - t), lerp(a[2], b[2], t)); });

  const kit = {
    R, box, grid, lathe, cyl, tube, sag, raw, lamps, sets,
    push(at) { const m = mat(at).clone(); stack.push(m); return kit; }, pop() { stack.pop(); return kit; },
    world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(top()); },
    get frame() { return top(); },
    tint(c, k = 0.12) { const v = 1 + (R() - 0.5) * 2 * k, h = (R() - 0.5) * k * 0.5; return [c[0] * (v + h), c[1] * v, c[2] * (v - h)]; },
    // a light that is only baked, local coordinates. dir: optional [x,y,z] it shines towards
    lamp(x, y, z, color = [1, 0.5, 0.17], power = 1, range = 9) { const p = kit.world(x, y, z); lamps.push({ x: p.x, y: p.y, z: p.z, c: color, w: power, r: range }); },
    bake(geo) {
      if (!kit.cells) { kit.cells = new Map(); for (const l of lamps) for (let x = Math.floor((l.x - l.r) / 4); x <= Math.floor((l.x + l.r) / 4); x++) for (let z = Math.floor((l.z - l.r) / 4); z <= Math.floor((l.z + l.r) / 4); z++) { const k = x * 4096 + z; let c = kit.cells.get(k); if (!c) kit.cells.set(k, c = []); c.push(l); } }
      const p = geo.attributes.position.array, n = geo.attributes.normal.array, k = p.length / 3, g = new Float32Array(k * 3), d = new Float32Array(k * 3);
      for (let i = 0; i < k; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], cell = kit.cells.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)); if (!cell) continue;
        const nx = n[i * 3], ny = n[i * 3 + 1], nz = n[i * 3 + 2]; let gr = 0, gg = 0, gb = 0, dx = 0, dy = 0, dz = 0;
        for (const l of cell) {
          const lx = l.x - x, ly = l.y - y, lz = l.z - z, d2 = lx * lx + ly * ly + lz * lz; if (d2 > l.r * l.r) continue;
          const dd = Math.sqrt(d2) + 1e-4, nl = (lx * nx + ly * ny + lz * nz) / dd; if (nl < -0.35) continue;
          const f = 1 - d2 / (l.r * l.r), w = l.w * f * f / (d2 + 0.35) * Math.min(1, (nl + 0.35) * 1.6);
          gr += l.c[0] * w; gg += l.c[1] * w; gb += l.c[2] * w; dx += lx / dd * w; dy += ly / dd * w; dz += lz / dd * w;
        }
        // compress hot spots so nothing next to a lamp burns out
        const mx = Math.max(gr, gg, gb), s = 1 / (1 + mx * 0.1);
        g[i * 3] = gr * s; g[i * 3 + 1] = gg * s; g[i * 3 + 2] = gb * s; const dl = Math.hypot(dx, dy, dz) || 1; d[i * 3] = dx / dl; d[i * 3 + 1] = dy / dl; d[i * 3 + 2] = dz / dl;
      }
      geo.setAttribute('aGlow', new THREE.BufferAttribute(g, 3)); geo.setAttribute('aGlowDir', new THREE.BufferAttribute(d, 3));
      return geo;
    },
    glowUniform: { value: 2.3 },
    // material that understands the baked light
    // puddle: 0..1, rain left standing on paving (flat, dark, mirror-smooth; it fills the joints first)
    lit(base, over = {}, own = false, puddle = 0) {
      const m = own ? base : base.clone(); m.userData = { ...base.userData, shared: false }; Object.assign(m, over);
      const prev = base.onBeforeCompile, key = base.customProgramCacheKey?.() || '';
      m.onBeforeCompile = (sh, r) => {
        prev?.call(m, sh, r);
        sh.uniforms.uGlow = kit.glowUniform;
        sh.vertexShader = 'attribute vec3 aGlow; attribute vec3 aGlowDir; varying vec3 vGlow; varying vec3 vGlowDir;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGlow = aGlow; vGlowDir = mat3(viewMatrix) * mat3(modelMatrix) * aGlowDir;');
        sh.fragmentShader = 'uniform float uGlow; varying vec3 vGlow; varying vec3 vGlowDir;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          if (dot(vGlow, vec3(1.0)) > 0.0005) {
            IncidentLight lampLight; lampLight.color = vGlow * uGlow; lampLight.direction = normalize(vGlowDir + geometryNormal * 0.15 + 1e-4); lampLight.visible = true;
            RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            reflectedLight.indirectDiffuse += vGlow * uGlow * 0.09 * diffuseColor.rgb;
            ${puddle ? 'reflectedLight.indirectSpecular += vGlow * uGlow * 0.07 * sfPud;' : ''}
          }`);
        if (puddle) sh.fragmentShader = 'float sfPud;\n' + sh.fragmentShader
          .replace('sfWet=uWet;', `sfWet=uWet;
    float pn=texture2D(uNoise,vSW.xz*.047+.13).r*.62+texture2D(uNoise,vSW.zx*.19+.4).g*.3+texture2D(uNoise,vSW.xz*.9).b*.08, damp=smoothstep(.40,.56,pn);
    sfPud=smoothstep(.555,.62,pn+(1.-sfOrm.r)*.09-(1.-${puddle.toFixed(2)})*.2); sfWet=max(sfWet,max(damp*.6,sfPud));`)
          .replace('normal=normalize(mix(normal,nonPerturbedNormal,sfWet*.35));', 'normal=normalize(mix(normal,nonPerturbedNormal,max(sfWet*.35,sfPud*.97))); roughnessFactor=mix(roughnessFactor,.15,sfPud);')
          .replace('reflectedLight.indirectDiffuse*=sfOrm.r;', `reflectedLight.indirectDiffuse*=sfOrm.r; 
  { float stand=max(sfPud,sfWet*.35); if(stand>.01){ // what the water shows: lit shopfronts where the ray meets the rows of houses round the quay, sky above the eaves
      vec3 V=normalize(vSW-cameraPosition), q=vSW*7.; vec3 rn=normalize(vec3(sin(q.x*1.3+q.z*.7)*.006+(texture2D(uNoise,vSW.xz*.7).r-.5)*.05,1.,(texture2D(uNoise,vSW.zx*.8).g-.5)*.05)), r=reflect(V,rn); r.y=max(r.y,.004);
      float tz=r.z<-.001&&vSW.z>10.?(9.9-vSW.z)/r.z:1e3, tx=r.x<0.?(-30.3-vSW.x)/r.x:(30.-vSW.x)/r.x; if(vSW.y>2.) tz=tx=1e3; float t=min(tz,abs(tx)); vec3 h=vSW+r*t; float u=tz<tx?h.x:h.z, y=h.y-1.35, wall=(1.-smoothstep(6.2,7.4,y))*step(t,200.);
      float shop=smoothstep(.8,1.1,y)*(1.-smoothstep(2.3,2.6,y))*smoothstep(.08,.16,abs(fract(u/6.)-.5))*(.6+.4*sin(floor(u/6.)*7.)), up=smoothstep(3.7,3.9,y)*(1.-smoothstep(5.,5.25,y))*smoothstep(.1,.2,abs(fract(u/2.9)-.5))*step(.25,fract(sin(floor(u/2.9)*12.9)*43.7));
      vec3 town=vec3(.018,.012,.014)+vec3(1.,.5,.19)*(shop*.36+up*.34); float F=.05+.95*pow(1.-saturate(dot(-V,rn)),4.);
      reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular*mix(1.,.45,stand),town*F,wall*stand*.9); } }`); // the town, not open sky, stands in most of that reflection
      };
      m.customProgramCacheKey = () => key + '|lampbake' + (puddle ? '|pud' + puddle : '');
      return m;
    },
    geometry(name) {
      const s = sets.get(name), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(s.p.out, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.n.out, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(s.u.out, 2)); g.setAttribute('color', new THREE.BufferAttribute(s.c.out, 3)); g.setIndex(new THREE.BufferAttribute(s.i.out, 1));
      return g;
    },
    // turn everything collected so far into meshes; mats = { set name: material }
    build(mats, group, { cast = true, bake = true } = {}) {
      const out = {};
      for (const name of sets.keys()) {
        const g = kit.geometry(name); if (bake) kit.bake(g);
        const m = mats[name]; if (!m) { console.warn('lantern: no material for', name); continue; }
        const mesh = new THREE.Mesh(g, m); mesh.name = name; mesh.castShadow = cast && !m.userData.noCast; mesh.receiveShadow = true; group.add(mesh); out[name] = mesh;
      }
      sets.clear(); return out;
    },
  };
  return kit;
}

// ---- painted textures ----------------------------------------------------------------------------------------------
const tex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const fibres = (g, w, h, n, R, a = 0.05) => { for (let i = 0; i < n; i++) { g.strokeStyle = R() < 0.5 ? `rgba(255,250,220,${a})` : `rgba(90,40,10,${a})`; g.lineWidth = 0.6 + R() * 1.2; g.beginPath(); const x = R() * w, y = R() * h, l = 10 + R() * 40, an = R() * 6.3; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(an) * l * 0.5 + R() * 8, y + Math.sin(an) * l * 0.5 + R() * 8, x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); } };
export function fishMark(g, x, y, s, rot = 0) { // a brushed fish: the harbour's mark, on lanterns, curtains and signs
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.beginPath(); g.moveTo(1, 0); g.bezierCurveTo(0.55, -0.55, -0.25, -0.5, -0.62, -0.05); g.lineTo(-1.05, -0.42); g.quadraticCurveTo(-0.88, 0, -1.05, 0.42); g.lineTo(-0.62, 0.05); g.bezierCurveTo(-0.25, 0.5, 0.55, 0.55, 1, 0); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0.62, -0.1, 0.075, 0, 7); g.fill(); g.lineWidth = 0.05; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0.55 - i * 0.32, 0, 0.36, 2.2, 4.1); g.stroke(); } g.restore();
}
// paper lantern skin: four panels (plain, fish, waves, dots) in a 2x2 atlas
export function lanternTexture() {
  const R = rng(77);
  return tex(1024, 1024, (g, W) => {
    const S = W / 2;
    for (let k = 0; k < 4; k++) {
      const c = document.createElement('canvas'); c.width = c.height = S; const q = c.getContext('2d');
      const gr = q.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#5a4a3c'); gr.addColorStop(0.18, '#b8a890'); gr.addColorStop(0.55, '#fffaf0'); gr.addColorStop(0.8, '#f4e6d0'); gr.addColorStop(1, '#8a7864'); q.fillStyle = gr; q.fillRect(0, 0, S, S);
      fibres(q, S, S, 900, R, 0.07);
      const l = document.createElement('canvas'); l.width = l.height = S; const m = l.getContext('2d'); m.fillStyle = '#2a0d06'; m.strokeStyle = '#2a0d06';
      if (k === 1) { fishMark(m, S * 0.25, S * 0.5, S * 0.13, -0.5); fishMark(m, S * 0.75, S * 0.5, S * 0.13, -0.5); }
      if (k === 2) for (let r = 0; r < 3; r++) for (let i = 0; i <= 8; i++) for (let a = 1; a < 4; a++) { m.lineWidth = 3; m.beginPath(); m.arc((i + (r % 2) * 0.5) * S / 8, S * (0.72 + r * 0.055), a * S / 52, Math.PI, 0); m.stroke(); }
      if (k === 3) { m.fillRect(0, S * 0.3, S, S * 0.025); m.fillRect(0, S * 0.68, S, S * 0.025); }
      q.globalAlpha = 0.8; q.drawImage(l, 0, 0); q.globalAlpha = 1;
      for (let i = 0; i < 15; i++) { const y = (i + 0.5) / 15 * S; q.fillStyle = 'rgba(60,20,5,.42)'; q.fillRect(0, y - 1.5, S, 3); q.fillStyle = 'rgba(255,240,210,.14)'; q.fillRect(0, y + 2, S, 5); }
      g.drawImage(c, (k % 2) * S, Math.floor(k / 2) * S);
    }
  });
}
// lit windows, 4x2 atlas. 0-3 paper lattice (with silhouettes), 4 glass lattice, 5 shop interior, 6 door, 7 dark window
export function windowTexture() {
  const R = rng(31), warm = ['#ffcf83', '#ffbb63', '#ffe0a4', '#ffc070'];
  return tex(2048, 1024, (g) => {
    for (let k = 0; k < 8; k++) {
      const S = 512, x = (k % 4) * S, y = k < 4 ? 0 : S; g.save(); g.beginPath(); g.rect(x, y, S, S); g.clip(); g.translate(x, y);
      if (k === 7) { const d = g.createLinearGradient(0, 0, S, S); d.addColorStop(0, '#090b10'); d.addColorStop(0.5, '#1a1f29'); d.addColorStop(1, '#07080b'); g.fillStyle = d; g.fillRect(0, 0, S, S);
        g.filter = 'blur(9px)'; for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,${120 + R() * 70 | 0},50,${0.1 + R() * 0.22})`; g.beginPath(); g.ellipse(R() * S, S * (0.35 + R() * 0.4), 9 + R() * 16, 14 + R() * 22, 0, 0, 7); g.fill(); } g.filter = 'none'; // the street's lanterns in the glass
        g.fillStyle = '#0a0503'; for (let i = 1; i < 6; i++) g.fillRect(i * S / 6 - 5, 0, 10, S); for (let i = 1; i < 4; i++) g.fillRect(0, i * S / 4 - 5, S, 10); g.fillRect(S / 2 - 13, 0, 26, S); }
      else if (k === 5) {
        const d = g.createLinearGradient(0, 0, 0, S); d.addColorStop(0, '#ffd08a'); d.addColorStop(0.45, '#d8853a'); d.addColorStop(1, '#4a1c08'); g.fillStyle = d; g.fillRect(0, 0, S, S);
        for (let r = 0; r < 4; r++) { const yy = 95 + r * 98; g.fillStyle = '#3a1606'; g.fillRect(0, yy, S, 10); let px = 8; while (px < S - 20) { const w = 14 + R() * 34, h = 20 + R() * 52; g.fillStyle = `hsl(${R() * 40 + (R() < 0.2 ? 150 : 5)},${35 + R() * 35}%,${14 + R() * 26}%)`; if (R() < 0.45) { g.beginPath(); g.ellipse(px + w / 2, yy - h * 0.42, w / 2, h * 0.42, 0, 0, 7); g.fill(); g.fillRect(px + w * 0.3, yy - h, w * 0.4, h * 0.3); } else g.fillRect(px, yy - h, w, h); g.fillStyle = 'rgba(255,220,150,.25)'; g.fillRect(px + 2, yy - h * 0.8, 3, h * 0.6); px += w + 4 + R() * 16; } }
        const v = g.createRadialGradient(S / 2, S * 0.3, 40, S / 2, S * 0.4, S * 0.75); v.addColorStop(0, 'rgba(255,220,150,.45)'); v.addColorStop(1, 'rgba(20,5,0,.6)'); g.fillStyle = v; g.fillRect(0, 0, S, S);
      } else {
        const d = g.createRadialGradient(S * (0.3 + R() * 0.4), S * 0.35, 20, S / 2, S / 2, S * 0.85); d.addColorStop(0, '#fff2cf'); d.addColorStop(0.4, warm[k % 4]); d.addColorStop(1, '#a14e17'); g.fillStyle = d; g.fillRect(0, 0, S, S);
        fibres(g, S, S, 700, R, 0.05);
        g.filter = 'blur(5px)'; g.fillStyle = 'rgba(70,24,6,.55)';
        if (k === 1) { g.beginPath(); g.ellipse(330, 230, 40, 48, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(240, 512); g.quadraticCurveTo(250, 290, 330, 285); g.quadraticCurveTo(415, 290, 425, 512); g.fill(); }
        if (k === 2) { g.fillRect(90, 330, 90, 182); g.beginPath(); g.ellipse(135, 290, 70, 60, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(100, 240, 40, 34, 0, 0, 7); g.fill(); }
        if (k === 3) { g.fillRect(0, 400, S, 112); g.beginPath(); g.ellipse(390, 360, 34, 42, 0, 0, 7); g.fill(); g.fillRect(180, 340, 60, 70); }
        g.filter = 'none';
        // lattice
        const nx = k === 4 ? 8 : k === 6 ? 4 : 5, ny = k === 4 ? 2 : k === 6 ? 7 : 6; g.fillStyle = '#1d0e07';
        for (let i = 0; i <= nx; i++) g.fillRect(i * S / nx - 6, 0, 12, S); for (let i = 0; i <= ny; i++) g.fillRect(0, i * S / ny - 5, S, 10);
        g.fillRect(S / 2 - 14, 0, 28, S); if (k === 6) { g.fillRect(0, S * 0.72, S, S); }
      }
      g.fillStyle = '#160b06'; g.fillRect(0, 0, S, 16); g.fillRect(0, S - 16, S, 16); g.fillRect(0, 0, 16, S); g.fillRect(S - 16, 0, 16, S); g.restore();
    }
  });
}
// split door curtains, 4 designs side by side (alpha cut between the strips is geometry, not texture)
export function clothTexture() {
  const R = rng(9), base = ['#22406a', '#8c2a1c', '#d8cba8', '#1f5a52'], ink = ['#e9e2cf', '#f0dcb4', '#23385c', '#efe4c4'];
  return tex(2048, 512, (g) => { for (let k = 0; k < 4; k++) {
    const S = 512, l = document.createElement('canvas'); l.width = l.height = S; const m = l.getContext('2d'); m.fillStyle = m.strokeStyle = ink[k];
    if (k === 0) fishMark(m, 256, 250, 150, 0); if (k === 1) { m.lineWidth = 22; m.beginPath(); m.arc(256, 250, 130, 0, 7); m.stroke(); fishMark(m, 256, 250, 88, -0.7); }
    if (k === 2) for (let r = 0; r < 5; r++) for (let i = -1; i < 7; i++) for (let a = 1; a < 4; a++) { m.lineWidth = 6; m.beginPath(); m.arc((i + (r % 2) * 0.5) * 90, 250 + r * 60, a * 14, Math.PI, 0); m.stroke(); }
    if (k === 3) { for (let i = 0; i < 3; i++) fishMark(m, 130 + i * 125, 170 + i * 80, 62, 0.5); }
    g.fillStyle = base[k]; g.fillRect(k * S, 0, S, S); g.globalAlpha = 0.92; g.drawImage(l, k * S, 0); g.globalAlpha = 1;
    for (let i = 0; i < 2600; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.06)'; R() < 0.5 ? g.fillRect(k * S + R() * S, R() * S, 1.4, 20 + R() * 50) : g.fillRect(k * S + R() * S, R() * S, 20 + R() * 40, 1.4); }
  } });
}

// Shop interiors, two side by side: board wall, loaded shelves, a warm lamp out of sight above. Painted with form
// shading and contact shadows because the player walks right up to the counter.
export function shopTexture() {
  const R = rng(404), S = 1024, pick = a => a[Math.floor(R() * a.length)];
  return tex(S * 2, S, g => { for (let k = 0; k < 2; k++) {
    g.save(); g.beginPath(); g.rect(k * S, 0, S, S); g.clip(); g.translate(k * S, 0);
    for (let x = 0; x < S;) { const w = 46 + R() * 40, l = 15 + R() * 9; g.fillStyle = `hsl(${24 + R() * 8},${42 + R() * 14}%,${l}%)`; g.fillRect(x, 0, w, S); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${R() < 0.6 ? '18,8,3' : '190,120,60'},${0.05 + R() * 0.12})`; g.lineWidth = 0.7 + R() * 1.6; const a = x + R() * w; g.beginPath(); g.moveTo(a, 0); g.bezierCurveTo(a + (R() - 0.5) * 9, S * 0.3, a + (R() - 0.5) * 9, S * 0.7, a + (R() - 0.5) * 6, S); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x + w - 2, 0, 3, S); x += w; }
    const round = (x, yb, w, h, hue, sat, li, prof) => { // a turned pot: silhouette from a profile, cylinder shading, rim light, gloss
      const p = new Path2D(), n = prof.length; prof.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](x + q[0] * w / 2, yb - q[1] * h)); for (let i = n - 1; i >= 0; i--) p.lineTo(x - prof[i][0] * w / 2, yb - prof[i][1] * h); p.closePath();
      const d = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0), c = (l, a = 1) => `hsla(${hue},${sat}%,${l}%,${a})`; d.addColorStop(0, c(li * 0.25)); d.addColorStop(0.3, c(li)); d.addColorStop(0.45, c(Math.min(88, li * 1.45))); d.addColorStop(0.7, c(li * 0.7)); d.addColorStop(1, c(li * 0.18));
      g.fillStyle = d; g.fill(p); g.save(); g.clip(p); const v = g.createLinearGradient(0, yb - h, 0, yb); v.addColorStop(0, 'rgba(255,220,160,.22)'); v.addColorStop(0.4, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,4,0,.6)'); g.fillStyle = v; g.fillRect(x - w, yb - h, w * 2, h); g.filter = 'blur(2px)'; g.fillStyle = 'rgba(255,240,210,.55)'; g.fillRect(x - w * 0.13, yb - h * 0.78, w * 0.06, h * 0.4); g.filter = 'none'; g.restore();
    };
    const VASE = [[0.45, 0], [0.8, 0.12], [1, 0.4], [0.9, 0.66], [0.5, 0.82], [0.34, 0.9], [0.46, 1]], BOTTLE = [[0.85, 0], [1, 0.08], [1, 0.5], [0.8, 0.62], [0.34, 0.74], [0.3, 0.95], [0.4, 1]], BOWL = [[0.35, 0], [0.4, 0.1], [0.8, 0.45], [1, 1]], TUB = [[0.86, 0], [0.92, 0.5], [1, 1]];
    const rows = [250, 455, 665, 880], cloth = ['#6e2017', '#27405f', '#8a7550', '#2d4f45'];
    rows.forEach((yb, r) => {
      const sh = g.createLinearGradient(0, yb - 200, 0, yb); sh.addColorStop(0, 'rgba(0,0,0,.72)'); sh.addColorStop(0.35, 'rgba(0,0,0,.18)'); sh.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = sh; g.fillRect(0, yb - 194, S, 194);
      let x = 14 + R() * 20; while (x < S - 40) {
        const t = R(), sx = x; let w = 40 + R() * 40, h = 60 + R() * 70; g.save(); g.filter = 'blur(6px)'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x + 6, yb - h * 0.8, w + 8, h * 0.8); g.restore();
        if (t < 0.24) round(x + w / 2, yb, w, h, pick([22, 28, 200, 160, 38]), 18 + R() * 32, 24 + R() * 24, VASE);
        else if (t < 0.46) { const n = 2 + Math.floor(R() * 4), bw = 24 + R() * 10, hue = pick([95, 30, 205, 18]), l = 18 + R() * 14; w = n * (bw + 3); for (let i = 0; i < n; i++) { round(x + (i + 0.5) * (bw + 3), yb, bw, h, hue, 34, l + R() * 5, BOTTLE); g.fillStyle = `rgba(226,205,160,${0.55 + R() * 0.3})`; g.fillRect(x + (i + 0.5) * (bw + 3) - bw * 0.3, yb - h * 0.45, bw * 0.6, h * 0.24); g.fillStyle = '#4a1509'; g.fillRect(x + (i + 0.5) * (bw + 3) - bw * 0.12, yb - h * 0.41, bw * 0.24, h * 0.15); } }
        else if (t < 0.62) { w = 74; const n = 2 + Math.floor(R() * 4), hue = pick([205, 32, 15]), l = 38 + R() * 22; for (let i = 0; i < n; i++) round(x + w / 2, yb - i * 13, w, 32, hue, 22, l, BOWL); }
        else if (t < 0.78) { w = 80 + R() * 50; h = 50 + R() * 46; const c = pick(cloth), d = g.createLinearGradient(x, yb - h, x + w, yb); d.addColorStop(0, '#c9975a'); d.addColorStop(1, '#4d2c14'); g.fillStyle = d; g.fillRect(x, yb - h, w, h); g.strokeStyle = 'rgba(30,12,4,.55)'; g.lineWidth = 2; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x, yb - h * i / 4); g.lineTo(x + w, yb - h * i / 4); g.stroke(); } g.fillStyle = c; g.fillRect(x + w * 0.42, yb - h, w * 0.16, h); g.fillStyle = 'rgba(255,225,170,.35)'; g.fillRect(x, yb - h, w, 3); }
        else if (t < 0.9) { w = 90; h = 56; round(x + w / 2, yb, w, 40, 30, 45, 26, TUB); for (let i = 0; i < 12; i++) { const a = x + 14 + R() * (w - 28), b = yb - 40 - R() * 20, q = 9 + R() * 4, d = g.createRadialGradient(a - 3, b - 4, 1, a, b, q); const hu = pick([18, 24, 8]); d.addColorStop(0, `hsl(${hu + 14},85%,68%)`); d.addColorStop(0.5, `hsl(${hu},78%,42%)`); d.addColorStop(1, `hsl(${hu},80%,14%)`); g.fillStyle = d; g.beginPath(); g.arc(a, b, q, 0, 7); g.fill(); } }
        else { w = 40; const c = pick(cloth); for (let i = 0; i < 4; i++) { g.fillStyle = c; g.fillRect(x, yb - 16 - i * 17, w + 26, 15); g.fillStyle = 'rgba(255,225,180,.25)'; g.fillRect(x, yb - 16 - i * 17, w + 26, 3); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, yb - 4 - i * 17, w + 26, 3); } w += 26; }
        x = sx + w + 6 + R() * (R() < 0.2 ? 90 : 20);
      }
      const b = g.createLinearGradient(0, yb, 0, yb + 17); b.addColorStop(0, '#d09a5c'); b.addColorStop(0.25, '#7c4d26'); b.addColorStop(1, '#2b1509'); g.fillStyle = b; g.fillRect(0, yb, S, 17);
      if (r < 3 && R() < 0.85) for (let i = 0, n = 3 + Math.floor(R() * 4), x0 = R() * S * 0.7; i < n; i++) { const a = x0 + i * 34; g.fillStyle = '#d8c49a'; g.fillRect(a, yb + 12, 24, 62); g.fillStyle = 'rgba(70,20,8,.8)'; g.fillRect(a + 9, yb + 22, 5, 40); g.fillRect(a + 5, yb + 30, 14, 4); g.fillRect(a + 6, yb + 46, 12, 4); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(a + 21, yb + 12, 3, 62); } // price slips
    });
    for (const x of [0, S * 0.5 - 13, S - 26]) { const d = g.createLinearGradient(x, 0, x + 26, 0); d.addColorStop(0, '#8a5a30'); d.addColorStop(0.4, '#553217'); d.addColorStop(1, '#241007'); g.fillStyle = d; g.fillRect(x, 0, 26, S); }
    g.globalCompositeOperation = 'multiply'; const v = g.createRadialGradient(S * (k ? 0.36 : 0.62), S * 0.12, 60, S / 2, S * 0.4, S * 0.85); v.addColorStop(0, '#ffe2ad'); v.addColorStop(0.45, '#d99c5e'); v.addColorStop(1, '#3a1c0d'); g.fillStyle = v; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'screen'; const l = g.createRadialGradient(S * (k ? 0.36 : 0.62), S * 0.1, 10, S * (k ? 0.36 : 0.62), S * 0.1, S * 0.42); l.addColorStop(0, 'rgba(255,190,100,.55)'); l.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = l; g.fillRect(0, 0, S, S); g.restore();
  } });
}
// ash glaze: mottled, iron-speckled, runs, fine crackle. 1 m tile, near white so the vertex colour decides
export function glazeTexture() {
  const R = rng(58), t = tex(512, 512, (g, W) => { g.fillStyle = '#d6d2c8'; g.fillRect(0, 0, W, W); const wrap = (x, y, r, f) => { for (const a of [-W, 0, W]) for (const b of [-W, 0, W]) if (x + a > -r && x + a < W + r && y + b > -r && y + b < W + r) f(x + a, y + b); };
    for (let i = 0; i < 260; i++) { const r = 14 + R() * 50, c = R() < 0.5 ? '255,252,240' : '120,100,76', a = 0.05 + R() * 0.11; wrap(R() * W, R() * W, r, (x, y) => { const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, `rgba(${c},${a})`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); }); }
    for (let i = 0; i < 34; i++) { const l = 16 + R() * 60, w = 4 + R() * 12, dk = R() < 0.6; wrap(R() * W, R() * W, 130, (x, y) => { g.fillStyle = dk ? 'rgba(70,50,34,.07)' : 'rgba(255,255,248,.1)'; g.beginPath(); g.ellipse(x, y, w, l, 0, 0, 7); g.fill(); }); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(50,30,18,${0.15 + R() * 0.5})`; g.beginPath(); g.arc(R() * W, R() * W, 0.5 + R() * R() * 2.2, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(60,45,35,.16)'; g.lineWidth = 0.8; for (let i = 0; i < 260; i++) { let x = R() * W, y = R() * W; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (R() - 0.5) * 40; y += (R() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// tall street banners, four designs side by side
export function bannerTexture() {
  const R = rng(19), B = [['#7d2418', '#ead9b2'], ['#1f3658', '#e6dcc4'], ['#d3c094', '#7a2015'], ['#254c44', '#e8d8ae']];
  return tex(1024, 1024, g => B.forEach(([base, ink], k) => { const W = 256, H = 1024, l = document.createElement('canvas'); l.width = W; l.height = H; const m = l.getContext('2d'); m.fillStyle = m.strokeStyle = ink;
    if (k === 0) { fishMark(m, 128, 250, 175, -Math.PI / 2); m.fillRect(0, 560, W, 10); for (let i = 0; i < 3; i++) fishMark(m, 128, 660 + i * 105, 62, i % 2 ? Math.PI : 0); }
    if (k === 1) { m.beginPath(); m.arc(128, 190, 82, 0, 7); m.fill(); for (let r = 0; r < 9; r++) for (let i = -1; i < 5; i++) for (let a = 1; a < 4; a++) { m.lineWidth = 6; m.beginPath(); m.arc((i + (r % 2) * 0.5) * 72, 560 + r * 52, a * 11, Math.PI, 0); m.stroke(); } }
    if (k === 2) { for (let i = 0; i < 3; i++) { const y = 200 + i * 270; m.beginPath(); m.ellipse(128, y, 74, 92, 0, 0, 7); m.fill(); m.fillRect(92, y - 112, 72, 18); m.fillRect(92, y + 94, 72, 18); m.fillRect(125, y + 108, 6, 34); m.globalCompositeOperation = 'destination-out'; for (let j = -3; j <= 3; j++) m.fillRect(40, y + j * 24 - 2, 176, 5); m.globalCompositeOperation = 'source-over'; } }
    if (k === 3) { fishMark(m, 128, 300, 170, Math.PI / 2 + 0.2); fishMark(m, 128, 680, 170, -Math.PI / 2 + 0.2); m.lineWidth = 9; m.strokeRect(20, 20, W - 40, H - 40); }
    const x = k * W; g.fillStyle = base; g.fillRect(x, 0, W, H); g.globalAlpha = 0.88; g.drawImage(l, x, 0); g.globalAlpha = 1;
    for (let i = 0; i < 3600; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,240,215,.05)' : 'rgba(10,4,0,.08)'; R() < 0.5 ? g.fillRect(x + R() * W, R() * H, 1.3, 20 + R() * 70) : g.fillRect(x + R() * W * 0.8, R() * H, 20 + R() * 40, 1.3); }
    const d = g.createLinearGradient(0, H * 0.7, 0, H); d.addColorStop(0, 'rgba(30,18,10,0)'); d.addColorStop(1, 'rgba(30,18,10,.42)'); g.fillStyle = d; g.fillRect(x, H * 0.7, W, H * 0.3);
  }));
}
