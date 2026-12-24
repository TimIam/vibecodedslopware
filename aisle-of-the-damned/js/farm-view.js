// Aisle of the Damned: draws what stands in your beds and tree holes (docs/FARMING.md). The yard itself is
// js/yard-view.js, the plants are js/crop-models.js and js/orchard-models.js, what they do is js/farming.js.
//
//   syncFarm({ group, farm, layout, now, at, dt })     group: an empty THREE.Group of its own in the yard. at: the plot you are at
//   createFarmView({ G }).sync(zone, dt)               the same from js/main.js, once a frame, in the yard or out of it
//
// A grand yard has fifty beds, so nothing is drawn one by one: each different picture (this crop, this stage, one of
// three shapes) is built once and every bed that shows it is an instance of it. They are laid out again only when some
// plot changes its stage.
import * as THREE from 'three';
import { keep } from './models.js';
import { BED, PLANT_OF, plotState } from './farming.js';

const TAU = Math.PI * 2, hash = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- the models, or plain stand-ins until they are there
let crops = null, trees = null, asked = null, ready = false;
const none = e => { console.warn('[aotd] farm models', e.message); return null; };
export function loadModels() {
  return (asked ||= Promise.all([import('./crop-models.js').catch(none), import('./orchard-models.js').catch(none)]).then(([c, t]) => { crops = c; trees = t; ready = true; }));
}
const plain = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const box = (g, w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
const ball = (g, r, x, y, z, m, s = 1) => { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); b.position.set(x, y, z); b.scale.y = s; b.castShadow = true; g.add(b); return b; };
function plainBed({ watered, compost }) {
  const g = new THREE.Group(), wood = plain('#7a5632'); box(g, BED.w, 0.2, BED.d, 0, 0.08, 0, plain(watered ? '#33241a' : compost ? '#46301f' : '#5b4230', 1));
  for (const s of [-1, 1]) { box(g, BED.w + 0.1, 0.26, 0.09, 0, 0.13, s * BED.d / 2, wood); box(g, 0.09, 0.26, BED.d, s * BED.w / 2, 0.13, 0, wood); }
  return g;
}
function plainCrop(id, stage) {
  const g = new THREE.Group(), leaf = plain('#5c9440'), fruit = plain({ root: '#b98a52', crop: '#d9772e', herb: '#8f7ad0' }[PLANT_OF[id].kind]), s = [0.05, 0.1, 0.17, 0.23, 0.26][stage];
  for (let i = 0; i < 8; i++) { const x = (i % 4 - 1.5) * 0.48, z = i < 4 ? -0.34 : 0.34; ball(g, s, x, 0.19 + s, z, leaf, 1.3); if (stage === 4) ball(g, 0.1, x + 0.1, 0.25, z + 0.18, fruit); }
  return g;
}
function plainTree(id, stage, { fruit = 0 }) {
  const g = new THREE.Group(), k = [0.25, 0.45, 0.65, 0.85, 1][stage], t = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * k, 0.15 * k, 1.5 * k, 7), plain('#6b4a2c')); t.position.y = 0.75 * k; t.castShadow = true; g.add(t);
  ball(g, 0.95 * k, 0, 2 * k, 0, plain('#4f8a3a')); if (fruit >= 1) for (let i = 0; i < 9; i++) { const a = i * 2.4; ball(g, 0.1, Math.cos(a) * 0.86, 1.6 + (i % 4) * 0.22, Math.sin(a) * 0.86, plain('#d2352b')); }
  return g;
}
function hole() {      // a ring of turned earth, waiting
  const g = new THREE.Group(), n = 22, pos = [], idx = [];
  for (let i = 0; i <= n; i++) for (const [r, y] of [[0.34, 0.015], [0.5, 0.11], [0.66, 0.1], [0.84, 0]]) { const a = i / n * TAU, w = 1 + (hash(i % n + r * 40) - 0.5) * 0.14; pos.push(Math.cos(a) * r * w, y * (0.8 + hash(i % n * 3 + r) * 0.5), Math.sin(a) * r * w); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 4; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const ring = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#6a4c33', roughness: 1, side: THREE.DoubleSide })); ring.receiveShadow = true; g.add(ring);
  const pit = new THREE.Mesh(new THREE.CircleGeometry(0.4, 18), plain('#2b1d14', 1)); pit.rotation.x = -Math.PI / 2; pit.position.y = 0.02; g.add(pit);
  return g;
}

// ---------------------------------------------------------------- one picture of each kind, cut into its meshes
const pictures = new Map(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
function picture(key) {
  let parts = pictures.get(key);
  if (parts) return parts;
  const [what, id, stage, a, b] = key.split('|'); let g;
  try {
    g = what === 'bed' ? (crops?.buildBed || plainBed)({ watered: id === '1', compost: stage === '1' }) : what === 'hole' ? hole()
      : what === 'crop' ? (crops?.buildCrop || plainCrop)(id, +stage, +a) : (trees?.buildFruitTree || plainTree)(id, +stage, { fruit: +a / 2, grown: b[0] === '1' }, +b.slice(1));
  } catch (e) { console.warn('[aotd] farm model ' + key, e); g = what === 'bed' ? plainBed({}) : what === 'crop' ? plainCrop(id, +stage) : what === 'tree' ? plainTree(id, +stage, { fruit: +a / 2 }) : hole(); }
  g.updateMatrixWorld(true); parts = [];
  g.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    keep(o.geometry);
    const at = []; if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); at.push(new THREE.Matrix4().multiplyMatrices(o.matrixWorld, M)); } else at.push(o.matrixWorld.clone());
    parts.push({ geometry: o.geometry, material: o.material, at, color: o.isInstancedMesh && o.instanceColor ? o.instanceColor.array.slice(0, o.count * 3) : null, cast: o.castShadow, receive: o.receiveShadow, order: o.renderOrder, depth: o.customDepthMaterial });
  });
  pictures.set(key, parts);
  return parts;
}
function lay(group, key, spots) {      // spots: [x, z, turn]
  const g = new THREE.Group(), col = new THREE.Color(); g.name = key;
  for (const p of picture(key)) {
    const n = p.at.length, m = new THREE.InstancedMesh(p.geometry, p.material, n * spots.length);
    spots.forEach(([x, z, turn], i) => {
      M2.compose(P.set(x, 0, z), Q.setFromAxisAngle(UP, turn), ONE);
      p.at.forEach((q, k) => { m.setMatrixAt(i * n + k, M.multiplyMatrices(M2, q)); if (p.color) m.setColorAt(i * n + k, col.fromArray(p.color, k * 3)); });
    });
    m.castShadow = p.cast; m.receiveShadow = p.receive; m.renderOrder = p.order; if (p.depth) m.customDepthMaterial = p.depth;
    m.computeBoundingSphere(); g.add(m);
  }
  group.add(g);
  return g;
}

// ---------------------------------------------------------------- glints on what is ripe, a puff where you worked, the mark you stand at
const quad = keep(new THREE.PlaneGeometry(1, 1));
const billboard = (frag, vert) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
  vertexShader: `attribute vec4 spot; uniform float t; varying vec2 vUv; varying float a; varying float kind; void main() { vUv = uv * 2.0 - 1.0; float size; vec3 c = spot.xyz; ${vert} vec4 p = modelViewMatrix * vec4(c, 1.0); p.xy += position.xy * size; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vUv; varying float a; varying float kind; void main() { ${frag} }` });
const glintMat = billboard('float d = length(vUv), s = max(0.0, 1.0 - d); float ray = max(0.0, 1.0 - abs(vUv.x) * 11.0) * s + max(0.0, 1.0 - abs(vUv.y) * 11.0) * s; gl_FragColor = vec4(vec3(1.5, 1.15, 0.5) * (ray * 0.9 + s * s * s * 0.6) * a, 1.0);',
  'float k = fract(t * 0.42 + spot.w); a = pow(max(0.0, sin(k * 3.14159 * 2.6) * step(k, 0.385)), 1.5); kind = 0.0; c.y += k * 0.16; size = 0.22 + 0.2 * a;');
const PUFF = 18, TINT = { water: 0, plant: 1, compost: 1, uproot: 1, harvest: 2 };
const puffMat = billboard('float d = length(vUv); if (d > 1.0) discard; vec3 c = kind < 0.5 ? vec3(0.45, 0.8, 1.2) : kind < 1.5 ? vec3(0.42, 0.27, 0.15) : vec3(0.95, 0.85, 0.3); gl_FragColor = vec4(c, a * (1.0 - d * d));',
  'float i = fract(spot.w) * 6.28318 * 7.0; kind = floor(spot.w); float r = 0.25 + 0.75 * fract(spot.w * 91.7), up = kind < 0.5 ? 0.9 : 1.5; c.x += cos(i) * r * (0.25 + t * 0.9); c.z += sin(i) * r * (0.2 + t * 0.6); c.y += 0.25 + (kind < 0.5 ? 0.85 : 0.0) + up * r * t - 2.4 * t * t; a = clamp(1.0 - t / 0.75, 0.0, 1.0); size = 0.075 + 0.05 * r;');
puffMat.blending = THREE.NormalBlending;
const instanced = (mat, spots) => {
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4)); g.instanceCount = spots.length / 4;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; return m;
};
let bedMark = null, treeMark = null;
const markMat = new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
function mark(kind) {
  if (kind === 'tree') return new THREE.Mesh((treeMark ||= keep(new THREE.RingGeometry(0.98, 1.08, 44).rotateX(-Math.PI / 2))), markMat);
  if (!bedMark) {
    const rr = (s, w, h, r) => { s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2); s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5); return s; };
    const w = BED.w / 2 + 0.2, d = BED.d / 2 + 0.2, s = rr(new THREE.Shape(), w + 0.08, d + 0.08, 0.26); s.holes.push(rr(new THREE.Path(), w, d, 0.2)); bedMark = keep(new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2));
  }
  return new THREE.Mesh(bedMark, markMat);
}

// ---------------------------------------------------------------- the whole of it
const states = new WeakMap();
/** What each plot looks like now: picture key -> spots, and where it glints. */
export function pictureOf(farm, layout, now) {
  const want = new Map(), glints = [], put = (k, s) => { const l = want.get(k); if (l) l.push(s); else want.set(k, [s]); };
  const by = new Map(farm.plots.map(p => [p.kind + p.slot, p]));
  for (const b of layout.beds) {
    const p = by.get('bed' + b.slot), v = Math.floor(hash(b.slot + 3) * 3);
    put(`bed|${p?.watered ? 1 : 0}|${p?.compost ? 1 : 0}`, [b.x, b.z, 0]);
    if (!p || !PLANT_OF[p.crop]) continue;
    const st = plotState(p, now); put(`crop|${p.crop}|${st.stage}|${v}`, [b.x, b.z, hash(b.slot) < 0.5 ? 0 : Math.PI]);
    if (st.ready) for (let i = 0; i < 3; i++) glints.push(b.x + (hash(b.slot * 7 + i) - 0.5) * 1.7, 0.45 + hash(b.slot * 5 + i) * 0.3, b.z + (hash(b.slot * 3 + i + 9) - 0.5), hash(b.slot + i * 31));
  }
  for (const b of layout.trees) {
    const p = by.get('tree' + b.slot);
    if (!p || !PLANT_OF[p.crop]) { put('hole', [b.x, b.z, hash(b.slot) * TAU]); continue; }
    const st = plotState(p, now), full = p.grown || st.ready;
    put(`tree|${p.crop}|${full ? 4 : st.stage}|${st.ready ? 2 : p.grown && st.t > 0.5 ? 1 : 0}|${full ? 1 : 0}${b.slot % 2}`, [b.x, b.z, hash(b.slot + 0.5) * TAU]);
    if (st.ready) for (let i = 0; i < 5; i++) { const a = hash(b.slot * 7 + i) * TAU; glints.push(b.x + Math.cos(a) * 0.95, 1.5 + hash(b.slot * 5 + i) * 1.3, b.z + Math.sin(a) * 0.95, hash(b.slot + i * 31)); }
  }
  return { want, glints };
}
export function syncFarm({ group, farm, layout, now, at = null, did = null, dt = 1 / 60 }) {
  let S = states.get(group);
  if (!S) states.set(group, S = { t: 0, seen: 0, farm: null, live: new Map(), glint: null, glintKey: '', mark: null, puff: null, did: did?.n || 0 });
  S.t += dt; glintMat.uniforms.t.value = S.t;
  if (!ready || !farm || !layout) { loadModels(); return S; }
  if (S.farm !== farm || S.layout !== layout || Math.abs(now - S.seen) >= 400) {       // looked at when the farm changes and a few times a second: a stage passes by itself
    S.farm = farm; S.layout = layout; S.seen = now;
    const { want, glints } = pictureOf(farm, layout, now);
    for (const [k, l] of S.live) if (l.sig !== want.get(k)?.join(';')) { group.remove(l.g); for (const m of l.g.children) m.dispose(); S.live.delete(k); }
    for (const [k, spots] of want) if (!S.live.has(k)) S.live.set(k, { sig: spots.join(';'), g: lay(group, k, spots) });
    const gk = glints.join(); if (gk !== S.glintKey) { S.glintKey = gk; if (S.glint) { group.remove(S.glint); S.glint.geometry.dispose(); S.glint = null; } if (glints.length) group.add(S.glint = instanced(glintMat, glints)); }
  }
  // where you stand
  const spot = at && layout[at.kind + 's'][at.slot], mk = at && spot ? at.kind : null;
  if (S.markKind !== mk) { if (S.mark) group.remove(S.mark); S.mark = mk && mark(mk); if (S.mark) { S.mark.renderOrder = 3; group.add(S.mark); } S.markKind = mk; }
  if (S.mark) { S.mark.position.set(spot.x, 0.05, spot.z); markMat.opacity = 0.5 + 0.22 * Math.sin(S.t * 3.4); }
  // a puff of water, earth or leaves
  if (did && did.n !== S.did) {
    S.did = did.n; const p = layout[did.kind + 's'][did.slot], k = TINT[did.op];
    if (p && k != null) { if (S.puff) { group.remove(S.puff); S.puff.geometry.dispose(); } const a = []; for (let i = 0; i < PUFF; i++) a.push(p.x, 0, p.z, k + 0.02 + 0.96 * hash(i * 3.7 + did.n)); group.add(S.puff = instanced(puffMat, a)); puffMat.uniforms.t.value = 0; }
  } else if (S.puff && (puffMat.uniforms.t.value += dt) > 0.8) { group.remove(S.puff); S.puff.geometry.dispose(); S.puff = null; }
  return S;
}
export function createFarmView({ G }) {
  let zone = null, group = null;
  return {
    sync(z, dt) {
      if (G.farm && !asked) loadModels();                          // on their way before you open the back door
      if (G.mode !== 'yard') { zone = group = null; return; }      // js/main.js clearZone has freed it with the rest of the yard
      if (zone !== z) { zone = z; group = new THREE.Group(); group.name = 'farm'; group.userData.own = true; z.add(group); }
      syncFarm({ group, farm: G.farm, layout: G.farmLayout(), now: G.farmNow(), at: G.farmHere(), did: G.farmDid, dt });
    },
    stats: () => { let meshes = 0, tris = 0; group?.traverse(o => { if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : g.instanceCount || 1); } }); return { meshes, tris, pictures: pictures.size, real: !!crops && !!trees }; },
  };
}
