// Fish. createFish(id, { length, hi }) grows a whole animal from its species file (js/fish/species/*.js, schema in
// docs/FISH.md): fishShape (body function) -> fishPaint (pattern canvases) -> fishBake (scales, relief, fin rays on
// the GPU) -> fishGeo (mesh) -> fishMat (wet skin, translucent fins, swimming in the vertex shader).
// Everything up to the mesh takes 0.3 to 1.4 s a fish, so it happens in a worker (fishWorker.js, fishBuild.js). The
// object comes back at once; its meshes arrive with `ready` (at once for a fish already built).
import * as THREE from 'three';
import { FISH_BY_ID } from '../data/fish.js';
import { clamp } from './fishShape.js';
import { warpMaterial, makeUniforms, depthMaterial, texture } from './fishMat.js';
import { buildLow, buildHero, SPECIES, specOf } from './fishBuild.js';
import { readyBake } from './fishBake.js';
export { SPECIES, specOf };

// ---- the worker: one job at a time, the fish wanted on screen first --------------------------------------------
let worker = null, noWorker = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || /[?&]noworker\b/.test(globalThis.location?.search || '');
const queue = []; let running = null;
function send() {
  if (running || !queue.length) return;
  if (!worker && !noWorker) {
    try { worker = new Worker(new URL('./fishWorker.js', import.meta.url), { type: 'module' }); } catch (e) { console.warn('[fish] no worker', e); noWorker = true; }
    if (worker) {
      worker.onmessage = ({ data }) => { const job = running; running = null; clearTimeout(job?.late); if (data.error) { console.warn('[fish] worker:', data.error); job.local(); } else job.done(data.result); send(); };
      worker.onerror = e => drop(e.message);
    }
  }
  let best = 0; queue.forEach((j, i) => { if (j.prio > queue[best].prio) best = i; });
  const job = queue.splice(best, 1)[0];
  if (noWorker) { setTimeout(() => { job.local(); send(); }); running = null; return; }
  running = job; worker.postMessage({ kind: job.kind, id: job.id });
  job.late = setTimeout(() => drop('no answer'), 30000);
}
// give the worker up and build on this thread from here on
function drop(why) { console.warn('[fish] worker failed:', why); noWorker = true; worker?.terminate(); worker = null; const job = running; running = null; clearTimeout(job?.late); job?.local(); send(); }
function order(kind, id, prio, done, fail) {
  const local = () => { try { done((kind === 'hi' ? buildHero : buildLow)(id)); } catch (e) { fail(e); } };
  const job = { kind, id, prio, done: r => { try { done(r); } catch (e) { fail(e); } }, local };
  queue.push(job); queueMicrotask(send); return job;
}
// compile the bake shaders in the worker ahead of the first order
export function startFishWorker() { if (noWorker) readyBake().catch(() => {}); else order('warm', '', -1, () => {}, () => {}); }

function geometry(p) {
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of p.attributes) g.setAttribute(k, new THREE.BufferAttribute(a, n));
  g.setIndex(new THREE.BufferAttribute(p.index, 1)); for (const q of p.groups) g.addGroup(...q);
  if (p.box) g.boundingBox = new THREE.Box3(new THREE.Vector3(...p.box.slice(0, 3)), new THREE.Vector3(...p.box.slice(3)));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.75); g.userData.shared = true; return g;
}
const fullInfo = i => ({ ...i, z: t => (i.Tm - t) * i.K, y: y => (y - i.yc) * i.K });

// ---- one shared low model per species: one geometry, one material's worth of textures, one draw call
const LOW = new Map(), HI = new Map(), MAKING = new Map();
function takeLow(id, r) {
  const o = { geo: geometry(r.geo), info: fullInfo(r.info), S: specOf(id), map: texture(r.tex.map, { srgb: true, shared: true, aniso: 4 }), aux: texture(r.tex.aux, { shared: true, aniso: 2 }), normal: texture(r.tex.normal, { shared: true, aniso: 2 }) };
  LOW.set(id, o); return o;
}
const lowMaterial = (L, U, school) => { const s = L.S.skin || {}, m = warpMaterial(new THREE.MeshStandardMaterial({ map: L.map, alphaMap: L.aux, metalnessMap: L.aux, normalMap: L.normal, alphaTest: 0.38, metalness: 0.85, roughness: s.lowRough ?? 0.34, side: THREE.DoubleSide }), U, { school, through: '( vMapUv.y < .5 ? .55 : 0. )' }); return m; };   // light comes through the fins, the lower half of the atlas, and not through the body

// ---- the hero: kept for a while after use, because the catch card, the guide and the game all ask for the same fish
const KEEP = 3;
function takeHero(id, r) {
  const T = {}; for (const [k, c] of Object.entries(r.tex)) T[k] = texture(c, { srgb: /^(map2?|fmap|eye)$/.test(k), shared: true });
  const h = { id, S: specOf(id), info: fullInfo(r.info), users: 0, G: Object.fromEntries(Object.entries(r.geos).map(([k, p]) => [k, geometry(p)])), T };
  HI.set(id, h); return h;
}
const cached = (id, hi) => { if (!hi) return LOW.get(id); const h = HI.get(id); if (h) { HI.delete(id); HI.set(id, h); } return h; };
// resolves to the built model, building it if need be. prio: higher goes first
function model(id, hi, prio = hi ? 2 : 1) {
  const have = cached(id, hi); if (have) return Promise.resolve(have);
  const key = (hi ? 'hi:' : 'lo:') + id; let m = MAKING.get(key);
  if (!m) {
    m = {}; MAKING.set(key, m);
    m.promise = new Promise((res, rej) => { m.job = order(hi ? 'hi' : 'low', id, prio, r => { MAKING.delete(key); res((hi ? takeHero : takeLow)(id, r)); }, e => { MAKING.delete(key); rej(e); }); });
  } else m.job.prio = Math.max(m.job.prio, prio);
  return m.promise;
}
// build ahead of time, behind everything that is wanted now
export const wantFish = (id, { hi = false } = {}) => model(id, hi, 0).catch(e => console.warn('[fish]', id, e));
function trim() { for (const [k, h] of HI) { if (HI.size <= KEEP) break; if (h.users > 0) continue; for (const t of Object.values(h.T)) t.dispose(); for (const q of ['skin', 'fins', 'bits']) h.G[q]?.dispose(); HI.delete(k); } }
function heroMaterials(h, U) {
  const S = h.S, s = S.skin || {}, T = h.T, v = k => new THREE.Vector2(k, k);
  const skin = q => warpMaterial(new THREE.MeshPhysicalMaterial({ map: T['map' + q], normalMap: T['nrm' + q], normalScale: v(s.normal ?? 1), roughnessMap: T['orm' + q], metalnessMap: T['orm' + q], iridescenceMap: T['orm' + q], roughness: 1, metalness: 1, specularIntensity: s.spec ?? 0.55, iridescence: s.irid ?? 0.35, iridescenceIOR: s.iridIOR ?? 1.45, iridescenceThicknessMinimum: 100, iridescenceThicknessMaximum: s.iridNm ?? 330, clearcoat: s.wet ?? 0.7, clearcoatRoughness: s.wetRough ?? 0.13, clearcoatNormalMap: T['nrm' + q], clearcoatNormalScale: v(s.wetNormal ?? 0.22), side: THREE.DoubleSide }), U, { wet: true, fray: S.tailBase !== 0 && !Object.values(S.fins || {}).flat().some(F => F.lobe) });
  const fins = warpMaterial(new THREE.MeshPhysicalMaterial({ map: T.fmap, alphaMap: T.faux, normalMap: T.fnrm, normalScale: v(S.finSkin?.normal ?? 0.8), roughness: S.finSkin?.rough ?? 0.46, metalness: S.finSkin?.metal ?? 0, clearcoat: (S.finSkin?.wet ?? 0.5) * 0.6, clearcoatRoughness: 0.32, transparent: true, alphaTest: 0.03, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true }), U, { through: 0.75 });
  const bits = warpMaterial(new THREE.MeshPhysicalMaterial({ map: T.eye, vertexColors: true, roughnessMap: T.eaux, metalnessMap: T.eaux, clearcoatMap: T.eaux, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide }), U);
  return { skin: S.paintOther ? [skin(''), skin('2')] : skin(''), fins, bits };
}

const STYLE = { // amplitude at the tail, wave number, share of the wave at the head, where it starts, power, beats per second at 0.35 m
  carangiform: [0.055, 5.6, 0.10, 0.22, 1.7, 2.6], subcarangiform: [0.06, 6.6, 0.14, 0.12, 1.5, 2.3], thunniform: [0.05, 4.4, 0.05, 0.45, 2.2, 3.4],
  anguilliform: [0.075, 10.5, 0.30, 0, 1.0, 1.7], ribbon: [0.035, 13, 0.55, 0, 1, 1.3], balistiform: [0.018, 4.5, 0.05, 0.6, 1.6, 1.8], labriform: [0.02, 4.6, 0.05, 0.5, 1.8, 1.8], ostraciiform: [0.03, 3, 0.02, 0.7, 2, 2.4],
};
function motion(S, info, U, length, hi) {
  const sw = S.swim || {}, st = STYLE[sw.style || 'carangiform'], f0 = (sw.rate ?? st[5]) * Math.pow(0.35 / clamp(length, 0.08, 4), 0.5), amp = sw.amp ?? st[0];
  const m = { ph: Math.random() * 6.28, t: Math.random() * 100, sp: 1, tn: 0, th: 0, fp: Math.random() * 6, sag: hi ? 1 : 0, kick: 0, dir: 1, next: 0, jaw: 0 };
  U.fJ.value.set(0, 0, info.hinge[0], info.hinge[1]); U.fW.value.set(amp, m.ph, sw.k ?? st[1], sw.head ?? st[2]); U.fS.value.set(sw.start ?? st[3], sw.pow ?? st[4], 0, 0);
  const maxJaw = S.mouth?.open ?? 0.5, rest = S.mouth?.rest ?? 0.04;
  return (dt, { speed = 1, turn = 0, thrash = 0, mouth, sag } = {}) => {
    dt = Math.min(dt, 0.1); const k = 1 - Math.exp(-6 * dt); m.sp += (speed - m.sp) * k; m.tn += (turn - m.tn) * k * 0.7; m.th += (thrash - m.th) * k; m.t += dt;
    m.ph += dt * 6.283 * f0 * (0.22 + 0.78 * Math.min(m.sp, 3)) * (1 + 1.1 * m.th); m.fp += dt * 6.283 * (sw.finRate ?? 1.1) * (0.8 + 0.5 * m.sp + 1.6 * m.th) * Math.pow(0.35 / clamp(length, 0.1, 3), 0.3);
    if (m.th > 0.02) { m.next -= dt; if (m.next <= 0) { m.dir = -m.dir; m.next = 0.13 + Math.random() * (Math.random() < 0.25 ? 0.7 : 0.2); m.goal = m.dir * (0.45 + Math.random() * 0.75); } m.kick += ((m.goal || 0) - m.kick) * (1 - Math.exp(-14 * dt)); } else m.kick *= Math.exp(-5 * dt);
    U.fW.value.x = amp * (0.35 + 0.65 * Math.min(m.sp, 1.6)) * (1 + 0.9 * m.th); U.fW.value.y = m.ph;
    U.fP.value.set(m.tn * (sw.bend ?? 0.55), m.kick * m.th * (sw.bend ?? 0.55), m.fp, (sw.fin ?? 0.13) * (0.7 + 0.5 * Math.min(m.sp, 1.5) + 0.9 * m.th)); m.sag += ((sag ?? (hi && speed < 0.9 ? 1 - 0.55 * Math.min(1, thrash) : 0)) - m.sag) * (1 - Math.exp(-4 * dt)); U.fS.value.w = (sw.sag ?? 0) * m.sag;
    U.fS.value.z = (sw.flare ?? 0) + Math.sin(m.fp * 0.7) * 0.10 * (1 + m.th);
    const br = 0.5 + 0.5 * Math.sin(m.t * (2.4 + 2 * m.th)), gasp = m.th * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(m.t * 5.3 + Math.sin(m.t * 1.7) * 2), 2)); m.jaw += ((mouth ?? (rest + br * 0.05 + gasp * 0.95)) - m.jaw) * (1 - Math.exp(-16 * dt));
    U.fJ.value.x = m.jaw * maxJaw; U.fJ.value.y = (S.gill === false ? 0 : 1) * ((1 - br) * 0.004 + (0.008 * gasp));
  };
}

// castShadow: false for fish that should not. The object is returned at once; `ready` resolves when it can be seen.
// prio: where it stands in the worker's queue (see model)
export function createFish(id, { length, hi = false, castShadow = true, prio } = {}) {
  const D = FISH_BY_ID[id]; length ??= D ? (D.m[0] + D.m[1]) / 2 : 0.4;
  const object = new THREE.Group(), U = makeUniforms(); object.name = 'fish:' + id; const inner = new THREE.Group(); object.add(inner); object.scale.setScalar(length);
  const mats = []; let h = null, dead = false, move = null, pose = null;
  const mesh = (geo, mat, alpha, order = 0) => { const m = new THREE.Mesh(geo, mat); m.castShadow = castShadow; m.receiveShadow = hi; m.customDepthMaterial = depthMaterial(U, alpha); m.renderOrder = order; inner.add(m); mats.push(...[].concat(mat), m.customDepthMaterial); return m; };
  const fish = {
    object, length, id, hi, info: null, uniforms: U, ready: null, built: false,
    update(dt, o) { if (move) move(dt, o); else pose = [dt, o]; },
    dispose() { if (dead) return; dead = true; for (const m of mats) m.dispose(); object.removeFromParent(); if (h) { h.users--; trim(); } },
  };
  const attach = L => {
    if (dead) return fish;
    const { info, S } = L; fish.info = info;
    if (hi) {
      h = L; h.users++; trim(); const M = heroMaterials(h, U);
      mesh(h.G.skin, M.skin).name = 'skin'; if (h.G.bits) mesh(h.G.bits, M.bits).name = 'bits'; if (h.G.fins) mesh(h.G.fins, M.fins, h.T.faux, 1).name = 'fins';
    } else mesh(L.geo, lowMaterial(L, U), L.aux);
    if (S.roll) inner.rotation.z = S.roll;                                       // flatfish swim on their side
    move = motion(S, info, U, length, hi); move(0.016, {}); if (pose) move(...pose);
    fish.built = true; return fish;
  };
  const have = cached(id, hi);
  if (have) { attach(have); fish.ready = Promise.resolve(fish); }
  else fish.ready = model(id, hi, prio).then(attach, e => { console.error('[fish]', id, e); return fish; });
  return fish;
}

// n fish in one draw call. Place them with setAt(i, matrix) (matrix includes scale = length in metres).
export function createSchool(id, n, { length } = {}) {
  const D = FISH_BY_ID[id]; length ??= D ? (D.m[0] + D.m[1]) / 2 : 0.3; const U = makeUniforms();
  const object = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), n); object.frustumCulled = false; object.visible = false; object.name = 'school:' + id;
  let mat = null, move = null, dead = false;
  const attach = L => {
    if (dead) return;
    const geo = new THREE.InstancedBufferGeometry(); geo.index = L.geo.index; for (const k in L.geo.attributes) geo.setAttribute(k, L.geo.attributes[k]);
    const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random() * 6.28, 0.85 + Math.random() * 0.3, 0, 0], i * 4); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); geo.boundingSphere = L.geo.boundingSphere;
    object.material.dispose(); mat = object.material = lowMaterial(L, U, true); object.geometry = geo; object.customDepthMaterial = depthMaterial(U, L.aux, true); move = motion(L.S, L.info, U, length); move(0.016, {}); object.visible = true;
  };
  const have = LOW.get(id);
  if (have) attach(have); else model(id, false).then(attach, e => console.error('[fish]', id, e));
  return { object, length, count: n, setAt: (i, m) => { object.setMatrixAt(i, m); object.instanceMatrix.needsUpdate = true; }, update: (dt, o) => move?.(dt, o), dispose() { dead = true; if (mat) { mat.dispose(); object.customDepthMaterial.dispose(); } else object.material.dispose(); object.removeFromParent(); object.dispose(); } };
}

// ---- studio portrait, side on, transparent background
const SHOTS = new Map(); let studio = null;
export function studioLights(renderer) {
  if (studio?.r === renderer) return studio;
  const s = new THREE.Scene(), card = (x, y, z, w, h, i, c = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ float y=normalize(d).y; vec3 c=mix(vec3(.17,.19,.19),vec3(.36,.43,.48),smoothstep(-.1,.7,y)); c=mix(c,vec3(.16,.15,.13),smoothstep(.05,-.5,y)); gl_FragColor=vec4(c,1.); }' })); s.add(dome);
  card(1.5, 9, 0, 13, 2.2, 4.6, '#fffaf2'); card(9, 4, 5, 4, 5, 3.0, '#fff0dc'); card(9, 2, -7, 4, 7, 1.6, '#dcecff'); card(-9, 5, -3, 4, 6, 1.2, '#cfe4ff'); card(8, -5, 0, 10, 3, 0.7, '#d8d0bc');
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, 0.02).texture; pm.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  const g = new THREE.Group(), key = new THREE.DirectionalLight('#fff3e2', 2.4), fill = new THREE.DirectionalLight('#cfe2ff', 0.7), rim = new THREE.DirectionalLight('#e6f2ff', 1.6); key.position.set(4, 6, 3); fill.position.set(5, 0.5, -4); rim.position.set(-3, 4, -2); g.add(key, fill, rim);
  return studio = { r: renderer, env, lights: g };
}
const agx = x => { x = Math.max(0, x * 0.92); const v = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), c = clamp(v); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };
export async function fishPortrait(ctx, id, { w = 512, h = 320 } = {}) {
  const key = `${id}|${w}|${h}`; if (SHOTS.has(key)) return SHOTS.get(key);
  const job = (async () => {
    const r = ctx.renderer, S = specOf(id), fish = await createFish(id, { hi: true, length: 1 }).ready, L = studioLights(r), scene = new THREE.Scene(); scene.environment = L.env; scene.add(L.lights, fish.object);
    fish.update(0.016, { speed: 0.6 }); fish.uniforms.fW.value.x *= 0.5; const sag = fish.uniforms.fS.value.w *= 0.6; if (S.roll) fish.object.children[0].rotation.z = 0;
    const box = new THREE.Box3().setFromObject(fish.object); box.min.y -= sag * 0.42; box.max.y += sag * 0.06; const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), asp = w / h, hh = Math.max(sz.y / 2, sz.z / 2 / asp) * 1.06, cam = new THREE.PerspectiveCamera(20, asp, 0.05, 40), d = hh / Math.tan(cam.fov * Math.PI / 360) + sz.x / 2, a = 0.16;
    cam.position.set(c.x + Math.cos(a) * d, c.y + d * 0.09, c.z + Math.sin(a) * d); cam.lookAt(c);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), keep = [r.getRenderTarget(), r.getClearColor(new THREE.Color()), r.getClearAlpha(), r.autoClear, r.shadowMap.autoUpdate];
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = true; r.shadowMap.autoUpdate = false; r.render(scene, cam); r.setRenderTarget(keep[0]); r.setClearColor(keep[1], keep[2]); r.autoClear = keep[3]; r.shadowMap.autoUpdate = keep[4];
    const px = new Uint16Array(w * h * 4); if (r.readRenderTargetPixelsAsync) await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h, px); else r.readRenderTargetPixels(rt, 0, 0, w, h, px);
    const cn = document.createElement('canvas'); cn.width = w; cn.height = h; const g = cn.getContext('2d'), im = g.createImageData(w, h), f = THREE.DataUtils.fromHalfFloat;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, al = clamp(f(px[i + 3])); for (let k = 0; k < 3; k++) im.data[o + k] = 255 * agx(f(px[i + k]) / Math.max(al, 0.02)); im.data[o + 3] = 255 * al; }
    g.putImageData(im, 0, 0); rt.dispose(); fish.dispose(); return cn.toDataURL('image/png');
  })().catch(e => { SHOTS.delete(key); console.error('[fishPortrait]', id, e); return null; });
  SHOTS.set(key, job); return job;
}
// compile the hero's shaders ahead of the first catch, so landing a fish never hitches
export async function prewarmFish(ctx, id = 'sardine') {
  const f = await createFish(id, { hi: true }).ready; const R = ctx.renderer, was = R.getRenderTarget(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  let done; R.setRenderTarget(rt); try { done = R.compileAsync(f.object, ctx.camera, ctx.scene); } finally { R.setRenderTarget(was); }   // the game draws into an HDR target: other shader variant than the screen
  try { await done; } finally { rt.dispose(); f.dispose(); }
}
