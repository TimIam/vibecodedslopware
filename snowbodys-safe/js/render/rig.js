// Characters: loads a look, puts it on the common skeleton and lets anim.js move it.
//
//   const c = createCharacter('kid', 0)       -> at once; the body appears when the file arrives (c.ready)
//   c.update(dt, view)                        view as in docs/SPEC.md. Optional extras: view.bench {x,y,z,ry} (where a player who is out goes
//                                             to sulk and cheer, spread by view.slot), view.seat (true: that bench can be sat on)
//   c.handWorld(v) the ball in the hand   c.headWorld(v) between the eyes   c.footWorld(0|1, v)   c.stepped -> a foot came down this frame
//   c.setFirstPerson(on)  c.flash()  c.hit({ vx,vy,vz, part })  c.emote(1 wave 2 taunt 3 dance 4 snow angel 5 cheer)  c.setTeam(t)
//   c.setGround((x, z) => y)                  optional: feet follow slopes      c.dispose()
//
// Cost: one draw call per material of the model, one for the whole shadow, one for held ball and stuck snow. No THREE.Bone is moved: anim.js
// writes plain arrays and we turn them straight into the skinning texture, which is why 16 people fit in a fraction of a millisecond.
import * as THREE from 'three';
import { createAnimator, CORE, PRIVATE, XB, PARENT, REST, N_FIXED } from './anim.js';

const strip = s => s.replace(/[.\s]/g, ''), CORE_AT = Object.fromEntries(CORE.map((b, i) => [strip(b), i]));
const sphere = new THREE.Sphere(new THREE.Vector3(0, .85, 0), 2.1);
const looks = new Map();
let assets = null, surf = null, tried = null;
const libs = () => tried ??= Promise.all([import('./assets.js').then(m => assets = m, e => console.warn('[rig] assets.js:', e.message)), import('./surfaces.js').then(m => surf = m, e => console.warn('[rig] surfaces.js:', e.message))]);
async function file(id) {
  await libs(); if (assets?.loadChar) { const r = await assets.loadChar(id); return r.scene || r; }
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return (await new GLTFLoader().loadAsync(new URL(`../../assets/chars/${id}.glb`, import.meta.url).href)).scene;
}

// ---- a look, prepared once and shared by everybody who wears it ----
function loadLook(id) {
  if (!looks.has(id)) looks.set(id, prepare(id).catch(e => { console.warn(`[rig] ${id}:`, e.message); looks.delete(id); if (id === 'kid') throw e; return loadLook('kid'); }));
  return looks.get(id);
}
export const preloadLooks = ids => Promise.allSettled(ids.map(loadLook));

async function prepare(id) {
  const root = await file(id), meshes = []; root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) throw new Error('no skinned mesh in the file');
  // the extra bones of this look (eyes, lids, pom-poms...), after our fixed ones
  const sk = meshes[0].skeleton, rest = sk.boneInverses.map(m => [-m.elements[12], -m.elements[13], -m.elements[14]]), map = [], extras = [];
  sk.bones.forEach((b, i) => { const k = CORE_AT[strip(b.name)]; if (k !== undefined) map[i] = k; });
  for (let pass = 0; pass < 6; pass++) sk.bones.forEach((b, i) => {
    if (map[i] !== undefined) return; const p = map[sk.bones.indexOf(b.parent)]; if (p === undefined) return;
    map[i] = N_FIXED + extras.length; extras.push({ name: strip(b.name), parent: p, at: rest[i], stiff: b.userData.stiff ?? 1, drop: b.userData.drop ?? 0 });
  });
  const restAll = [...REST, ...PRIVATE.map(([n, p]) => n === 'x_ball' ? [0, 0, 0] : REST[p]), ...extras.map(e => e.at)];
  const headish = i => i === 3 || i === 4 || (i >= N_FIXED && (/^jig/.test(extras[i - N_FIXED].name) || headish(extras[i - N_FIXED].parent)));
  // weights: arms are handed to the roll bones, so a twist is spread out instead of wringing the sleeve
  const done = new Map(); let top = 1.75, front = .16;
  const reweigh = g => {
    const pos = g.attributes.position; if (done.has(pos)) return done.get(pos);
    const n = pos.count, J = g.attributes.skinIndex, W = g.attributes.skinWeight, ji = new Uint8Array(n * 4), wi = new Uint8Array(n * 4), hidden = new Uint8Array(n), acc = new Float64Array(restAll.length);
    const get = ['getX', 'getY', 'getZ', 'getW'];
    for (let v = 0; v < n; v++) {
      const x = Math.abs(pos.getX(v)), y = pos.getY(v), used = []; const add = (b, w) => { if (w > 0) { if (!acc[b]) used.push(b); acc[b] += w; } };
      for (let k = 0; k < 4; k++) {
        const w = W[get[k]](v); if (w <= 0) continue; const b = map[J[get[k]](v)] ?? 0;
        const chain = b === 5 ? [XB.x_armL0, XB.x_armL1, 5] : b === 8 ? [XB.x_armR0, XB.x_armR1, 8] : b === 6 ? [6, XB.x_foreL0, XB.x_foreL1] : b === 9 ? [9, XB.x_foreR0, XB.x_foreR1] : null;
        if (!chain) { add(b, w); continue; }
        const t = Math.min(1, Math.max(0, b === 5 || b === 8 ? (x - .19) / .23 : (x - .47) / .20)) * 2, i = Math.min(1, Math.floor(t)), f = t - i; add(chain[i], w * (1 - f)); add(chain[i + 1], w * f);
      }
      used.sort((a, b) => acc[b] - acc[a]); const four = used.slice(0, 4), sum = four.reduce((s, b) => s + acc[b], 0) || 1; let left = 255;
      four.forEach((b, k) => { const q = Math.round(acc[b] / sum * 255); ji[v * 4 + k] = b; wi[v * 4 + k] = q; left -= q; }); wi[v * 4] += left;
      let h = 0; for (const b of used) { if (headish(b)) h += acc[b]; acc[b] = 0; }
      hidden[v] = h > .3 || (y > 1.365 && x < .19) ? 1 : 0;
      if (x < .07 && Math.abs(pos.getZ(v)) < .07 && y > top && four[0] === 4) top = y; if (x < .06 && y > 1.14 && y < 1.26 && pos.getZ(v) > front && four[0] < 3) front = pos.getZ(v);
    }
    const r = { skinIndex: new THREE.BufferAttribute(ji, 4), skinWeight: new THREE.BufferAttribute(wi, 4, true), hidden }; done.set(pos, r); return r;
  };
  // dress first (it may touch the geometry), then share buffers: one index, body triangles of every material, then its head triangles
  const wear = [null, null]; const dressed = team => wear[team] ??= (() => {
    const src = team === 0 ? root : null; return (src ? Promise.resolve(src) : file(id)).then(o => { if (surf?.dress) surf.dress(o, { team }); else plainDress(o, team); o.traverse(m => { if (m.isSkinnedMesh) [].concat(m.material).forEach(own); }); const l = []; o.traverse(m => { if (m.isSkinnedMesh) l.push(m); }); return l; });
  })();
  const list = (await dressed(0)).sort((a, b) => count(b.geometry) - count(a.geometry)), order = list.map(m => m.name), shared = list.every(m => m.geometry.attributes.position === list[0].geometry.attributes.position), parts = [];
  const materials = [list.map(m => m.material), null]; const idx = [];
  for (const m of list) {
    const r = reweigh(m.geometry), src = m.geometry.index.array, body = [], head = [], into = shared ? idx : [];
    for (let i = 0; i < src.length; i += 3) (r.hidden[src[i]] && r.hidden[src[i + 1]] && r.hidden[src[i + 2]] ? head : body).push(src[i], src[i + 1], src[i + 2]);
    const start = into.length; for (const i of body) into.push(i); for (const i of head) into.push(i);
    parts.push({ m, r, start, all: src.length, body: body.length, into });
  }
  const buf = shared ? new THREE.BufferAttribute(new Uint16Array(idx), 1) : null;
  const build = fp => parts.map(p => {
    const g = new THREE.BufferGeometry(); for (const k in p.m.geometry.attributes) g.setAttribute(k, p.m.geometry.attributes[k]); g.setAttribute('skinIndex', p.r.skinIndex); g.setAttribute('skinWeight', p.r.skinWeight);
    g.setIndex(buf || (p.buf ??= new THREE.BufferAttribute(new Uint16Array(p.into), 1))); g.setDrawRange(p.start, fp ? p.body : p.all); g.boundingSphere = sphere; g.userData.shared = true; g.userData.range = [p.start, fp ? p.body : p.all]; return g;
  });
  return { id, extras, restAll, parts, shared, geos: build(false), fpGeos: null, fp() { return this.fpGeos ??= build(true); }, total: idx.length, top, front, order, snow: snowGeometry(top, front),
    async mats(team) { return materials[team] ??= await dressed(team).then(l => { const by = new Map(l.map(m => [m.name, m.material])); return order.map((n, i) => by.get(n) || materials[0][i]); }); } };
}
// Team cloth gives back a little light of its own. By day nobody sees it; at night, beside a fire, it is what keeps blue blue and orange orange at 25 m.
export const keep = { value: .22 };
function own(m) {
  if (!/^team/.test(m.name) || m.userData.keeps) return; m.userData.keeps = true; const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { before.call(this, sh, r); sh.uniforms.uKeep = keep; sh.fragmentShader = 'uniform float uKeep;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uKeep;'); };
  m.customProgramCacheKey = function () { return key.call(this) + '|keep'; };
}
const count = g => g.index.count;
const TINT = [[0xe8542f, 0xffc266], [0x2f86d6, 0xa9ecff]];
function plainDress(o, team) { o.traverse(m => { if (!m.isMesh) return; const n = m.material.name; m.material = new THREE.MeshStandardMaterial({ name: n, vertexColors: true, roughness: /plastic/.test(n) ? .15 : .8, color: /^team2/.test(n) ? TINT[team][1] : /^team/.test(n) ? TINT[team][0] : 0xffffff }); }); }

// ---- the held ball and the snow that sticks to somebody who has just been out-played ----
function snowGeometry(top, front) {
  const P = [], N = [], C = [], J = [], I = [];
  const lump = (bone, cx, cy, cz, rx, ry, rz, seed, seg = 10, ring = 7, amp = .13) => {
    const base = P.length / 3; for (let a = 0; a <= ring; a++) for (let b = 0; b < seg; b++) {
      const u = a / ring * Math.PI, w = b / seg * Math.PI * 2, x = Math.sin(u) * Math.cos(w), y = Math.cos(u), z = Math.sin(u) * Math.sin(w), k = 1 + amp * (Math.sin(x * 5.1 + seed) * Math.sin(y * 4.3 + seed * 2) + .6 * Math.sin(z * 7.7 + x * 3 + seed * 3));
      P.push(cx + x * rx * k, cy + y * ry * k, cz + z * rz * k); N.push(x / rx, y / ry, z / rz); const s = .80 + .2 * (y * .5 + .5); C.push(s * .96, s * .98, s); J.push(bone, 0, 0, 0);
    }
    for (let a = 0; a < ring; a++) for (let b = 0; b < seg; b++) { const i = base + a * seg + b, j = base + a * seg + (b + 1) % seg; I.push(i, j, i + seg, j, j + seg, i + seg); }
  };
  lump(XB.x_ball, 0, 0, 0, .050, .050, .050, 2, 14, 10, .045);
  lump(XB.x_snow_head, .02, top - .005, .01, .100, .042, .095, 1, 12, 7); lump(XB.x_snow_head, -.072, 1.655, .118, .050, .036, .030, 4, 9, 6); lump(XB.x_snow_head, .085, 1.53, .105, .030, .026, .022, 7, 8, 5);
  lump(XB.x_snow_chest, .03, 1.20, front + .002, .105, .090, .034, 3, 12, 8, .2); lump(XB.x_snow_chest, -.06, 1.08, front + .014, .050, .040, .024, 9, 8, 6, .2); lump(XB.x_snow_chest, .0, 1.37, -.12, .10, .040, .05, 5, 9, 6);
  lump(XB.x_snow_L, .235, 1.413, .0, .085, .030, .062, 6, 10, 6); lump(XB.x_snow_R, -.235, 1.413, .0, .085, .030, .062, 8, 10, 6);
  lump(XB.x_snow_lap, .0, .87, front + .012, .115, .045, .055, 11, 10, 6, .18);
  const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(J), 4)); const w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 255; g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); g.setIndex(I);
  const nn = g.attributes.normal; for (let i = 0; i < n; i++) { const l = Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i)); nn.setXYZ(i, nn.getX(i) / l, nn.getY(i) / l, nn.getZ(i) / l); } g.boundingSphere = sphere; g.userData.shared = true; return g;
}
let snowMat = null; const snowMaterial = () => snowMat ??= (() => {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'srf_snow', color: 0xffffff, roughness: .85, vertexColors: true }));
  m.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); m.geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0], 3)); m.geometry.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1], 3)); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0], 2)); m.geometry.setIndex([0, 0, 0]);
  try { surf?.dress?.(m, {}); } catch (e) { console.warn('[rig] snow:', e.message); } m.material.userData.shared = true; return m.material;
})();

// ---- skinning straight from the animator's arrays (body space), no bone objects involved ----
class ArraySkeleton extends THREE.Skeleton {
  constructor(anim, rest) { super(Array.from({ length: anim.n }, () => idle), Array.from({ length: anim.n }, () => ident)); this.anim = anim; this.rest = rest; }
  update() { }                                                          // the renderer calls this; we have already written the numbers
  write() {
    const { WQ, WP, SC, n } = this.anim, m = this.boneMatrices, R = this.rest, slim = this.anim.firstPerson;
    for (let i = 0; i < n; i++) {
      const q = i * 4, p = i * 3, o = i * 16, x = WQ[q], y = WQ[q + 1], z = WQ[q + 2], w = WQ[q + 3], s = SC[i], r = R[i], x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      const t = slim ? SLIM[i] * s : s, l = slim && t < s && HANDS.has(i) ? t : s;      // your own sleeves, seen from inside the collar, would fill the lens
      const a = (1 - yy - zz) * l, b = (xy + wz) * l, c = (xz - wy) * l, d = (xy - wz) * t, e = (1 - xx - zz) * t, f = (yz + wx) * t, g = (xz + wy) * t, h = (yz - wx) * t, k = (1 - xx - yy) * t;
      m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 3] = 0; m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 7] = 0; m[o + 8] = g; m[o + 9] = h; m[o + 10] = k; m[o + 11] = 0;
      m[o + 12] = WP[p] - a * r[0] - d * r[1] - g * r[2]; m[o + 13] = WP[p + 1] - b * r[0] - e * r[1] - h * r[2]; m[o + 14] = WP[p + 2] - c * r[0] - f * r[1] - k * r[2]; m[o + 15] = 1;
    }
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}
// First person: arms thinner across, hands a little smaller; along the arm nothing changes, so hands stay where the ball is.
const HANDS = new Set([7, 10]), SLIM = Object.assign(new Array(256).fill(1), Object.fromEntries([5, 6, 8, 9, 19, 20, 21, 22, 23, 24, 25, 26].map(i => [i, .66])), { 7: .9, 10: .9 });
const idle = new THREE.Bone(), ident = new THREE.Matrix4();
const skinned = (g, m, sk) => { const o = new THREE.SkinnedMesh(g, m); o.bindMode = 'detached'; o.bind(sk, ident); o.boundingSphere = sphere; o.receiveShadow = true; return o; };

let glow = null; const flashMat = () => (glow ??= new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } },
  vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying float r; void main(){ vec3 objectNormal = normal, transformed = position + normal * .006;\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>\n vec4 p = modelViewMatrix * vec4(transformed, 1.); vec3 n = normalize(normalMatrix * objectNormal); r = 1. - abs(dot(n, normalize(-p.xyz))); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float k; varying float r; void main(){ gl_FragColor = vec4(vec3(.85, .93, 1.) * k * (.35 + 1.5 * r * r), 1.); }`,
})).clone();

let made = 0;
export function createCharacter(lookId = 'kid', team = 0) {
  const group = new THREE.Group(); group.name = 'char:' + lookId; const seed = ++made * 1.37 % 97 + 1; let anim = createAnimator({ seed }), look = null, skel = null, meshes = [], snow = null, flash = null, dead = false, fp = false, flashT = 0, view = null, ground = null, wearing = -1;
  const c = {
    group, look: lookId, team, get anim() { return anim; }, get stepped() { return !!anim.step; }, get speed() { return anim.speed; },
    update(dt, v) {
      view = v; anim.firstPerson = fp; anim.groundAt = ground; anim.update(dt, v); place();
      if (skel) { skel.write(); const wantSnow = anim.SC[XB.x_ball] > 0 || anim.snow > 0; if (snow) snow.visible = wantSnow; }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); if (flash) { flash.visible = flashT > 0; flash.material.uniforms.k.value = (flashT / .22) ** 2 * 1.6; } }
    },
    handWorld(o) { const i = XB.x_ball * 3; return o.set(anim.WP[i], anim.WP[i + 1], anim.WP[i + 2]).applyMatrix4(group.matrixWorld); },
    headWorld(o) {
      if (fp) return o.set(0, anim.eye[1] + 0, 0).applyMatrix4(group.matrixWorld);
      const q = anim.WQ, x = q[16], y = q[17], z = q[18], w = q[19]; return o.set(0, .125, .10).applyQuaternion(tq.set(x, y, z, w)).add(tv.set(anim.WP[12], anim.WP[13], anim.WP[14])).applyMatrix4(group.matrixWorld);
    },
    footWorld(i, o) { const f = anim.feet[i]; return o.set(f.x, group.position.y + f.y, f.z); },
    setFirstPerson(on) { on = !!on; if (on === fp) return; fp = on; if (look) { const g = fp ? look.fp() : look.geos; meshes.forEach((m, i) => { m.geometry = g[i]; }); } },
    setGround(f) { ground = f; }, emote(n) { anim.emote(n); }, hit(h) { if (h) anim.hit(h); },
    flash(e) { flashT = .22; if (e && Number.isFinite(e.vx)) anim.hit(e); if (look && !flash) { flash = skinned(whole(), flashMat(), skel); flash.receiveShadow = false; flash.renderOrder = 3; group.add(flash); } },
    setTeam(t) { c.team = t; if (look && wearing !== t) { wearing = t; look.mats(t).then(l => { if (!dead && c.team === t) meshes.forEach((m, i) => { m.material = l[i]; }); }); } },
    dispose() { dead = true; group.removeFromParent(); skel?.dispose(); flash?.material.dispose(); full?.dispose(); meshes = []; },
  };
  let full = null; const whole = () => { if (!look.shared) return look.geos[0]; const g = new THREE.BufferGeometry(), s = look.geos[0]; for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); g.boundingSphere = sphere; return full = g; };
  function place() { const k = anim.pop > 0 ? 1 - .35 * (anim.pop / .3) ** 2 + .12 * Math.sin(anim.pop / .3 * Math.PI) : 1; group.position.set(anim.x, anim.y, anim.z); group.rotation.y = anim.yaw; group.scale.setScalar(k); group.updateMatrixWorld(true); }
  c.ready = loadLook(lookId).then(async l => {
    const mats = await l.mats(c.team); if (dead) return c; look = l; wearing = c.team; c.look = l.id === lookId ? lookId : l.id;
    if (l.extras.length) anim = createAnimator({ seed, extras: l.extras });
    skel = new ArraySkeleton(anim, l.restAll); const g = fp ? l.fp() : l.geos; meshes = g.map((q, i) => skinned(q, mats[i], skel));
    meshes.forEach((m, i) => {
      m.name = l.order[i]; m.castShadow = !l.shared || i === 0; group.add(m);
      if (l.shared && i === 0) {                                          // one mesh casts for all: same buffers, whole index
        m.onBeforeShadow = () => m.geometry.setDrawRange(0, l.total); m.onAfterShadow = () => m.geometry.setDrawRange(...m.geometry.userData.range);
      }
    });
    snow = skinned(l.snow, snowMaterial(), skel); snow.castShadow = true; snow.visible = false; group.add(snow);
    if (view) c.update(0, view); if (wearing !== c.team) { wearing = -1; c.setTeam(c.team); } return c;
  });
  c.ready.catch(e => console.error('[rig] no character model could be loaded:', e.message));
  return c;
}
const tq = new THREE.Quaternion(), tv = new THREE.Vector3();
