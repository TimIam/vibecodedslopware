// Aisle of the Damned: the cow or sheep on your lead, the ones in your pasture and those other players lead, drawn from
// js/livestock.js (G.herd). The field's own herds are monsters and are drawn as those (js/main.js syncEntities).
//
//   STOCKV = createStockView({ scene, G, objs, camera, env, viewOf, confirm })   STOCKV.sync(dt) after the poses
//   syncAnimals({ group, G, dt, now })     the pasture alone into any group (sync() does this in the yard by itself)
//   farmSection                            { html(G, UI), wire(el, G, UI, again) }: the animals of the farm page, in the
//                                          shape of ui-farm.js sections.animals
//
// Parts are made on first use and kept; nothing is allocated in a frame while nothing changes. No lights are added.
import * as THREE from 'three';
import { riseOf } from './footing.js';
import { FARM } from './farming.js';
import { BODY, moodOf, WORK_SECS, cleanName, givenName, defaultName } from './livestock.js';
import { spawn, release, keep } from './models.js';
import { driveAnim } from './monanim.js';
import { matIcon } from './ui-farm.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const SINK = { cow: 0.56, sheep: 0.2 }, TOP = { cow: 1.95, sheep: 1.25 }, PEERS = 12;

// ---------------------------------------------------------------- a shorn sheep
// The fleece (every vertex the wool bones, the chest or the body carry) is laid on a slim body, pink and short; topknot,
// tail and legs stay. One geometry for all of them, made from the first sheep that needs it.
let shornGeo = null;
function shear(mesh) {
  if (shornGeo) return shornGeo;
  const g = mesh.geometry, P = g.attributes.position, C = g.attributes.color, J = g.attributes.skinIndex, W = g.attributes.skinWeight, sk = mesh.skeleton, n = P.count;
  const wool = sk.bones.map(b => /^(wool|chest$|body$)/.test(b.name));
  // where a vertex is in metres, standing at rest: the inverse bind matrices hold the scale the file was packed with
  const D = new THREE.Matrix4().copy(sk.boneInverses[0]), root = sk.bones[0].matrix.clone(), back = new THREE.Matrix4();
  D.premultiply(root); back.copy(D).invert();
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), v = new THREE.Vector3(), d = new THREE.Vector3(), N = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(back);
  const R = [0.165, 0.15, 0.335], O = [0, 0.475, -0.075];
  for (let i = 0; i < n; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (wool[J.getComponent(i, k)]) w += W.getComponent(i, k);
    v.fromBufferAttribute(P, i); d.fromBufferAttribute(N, i); let c = [C.getX(i), C.getY(i), C.getZ(i)];
    if (w > 0.5) {
      v.applyMatrix4(D); d.set((v.x - O[0]) / R[0], (v.y - O[1]) / R[1], (v.z - O[2]) / R[2]).normalize();
      const h = 1 + 0.018 * Math.sin(v.z * 46 + v.y * 9) + 0.012 * Math.sin(v.y * 71 + v.x * 33);       // the tracks of the shears
      v.set(O[0] + d.x * R[0] * h, O[1] + d.y * R[1] * h, O[2] + d.z * R[2] * h).applyMatrix4(back);
      d.set(d.x / R[0], d.y / R[1], d.z / R[2]).normalize().applyMatrix3(nm).normalize();
      const s = 0.92 + (h - 1) * 3; c = [0.74 * s, 0.56 * s, 0.47 * s];
    }
    pos.set([v.x, v.y, v.z], i * 3); nor.set([d.x, d.y, d.z], i * 3); col.set(c, i * 3);
  }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
  o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.BufferAttribute(col, 3));
  o.setIndex(g.index); for (const k of g.groups) o.addGroup(k.start, k.count, k.materialIndex);
  return shornGeo = keep(o);
}

// ---------------------------------------------------------------- thoughts
const icons = new Map();
function thoughtMat(key) {
  if (icons.has(key)) return icons.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const ball = (px, py, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
  if (key !== 'sleep') {
    ball(43, 119, 6, '#2a2018'); ball(43, 119, 4, '#fffdf4'); ball(52, 106, 9, '#2a2018'); ball(52, 106, 6.5, '#fffdf4');
    ball(64, 54, 50, '#2a2018'); ball(64, 54, 45.5, '#fffdf4');
  }
  x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#2a2018'; x.lineWidth = 4;
  const path = (pts, fill) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.fillStyle = fill; x.fill(); x.stroke(); };
  if (key === 'hungry') {      // a tied sheaf of hay
    for (let i = -4; i <= 4; i++) { x.strokeStyle = i % 2 ? '#e0a92e' : '#c98a1c'; x.lineWidth = 6; x.beginPath(); x.moveTo(64 + i * 6.4, 26 + Math.abs(i) * 2.4); x.quadraticCurveTo(64 + i * 1.6, 54, 64 + i * 5, 84); x.stroke(); }
    x.strokeStyle = '#8a3b22'; x.lineWidth = 8; x.beginPath(); x.moveTo(51, 57); x.lineTo(77, 57); x.stroke();
  } else if (key === 'cow') {      // a bottle of milk
    path([[54, 22], [74, 22], [74, 38], [83, 52], [83, 86], [45, 86], [45, 52], [54, 38]], '#e9f4ff'); x.fillStyle = '#ffffff'; x.fillRect(48, 56, 32, 27); path([[52, 17], [76, 17], [76, 26], [52, 26]], '#d8432f'); x.strokeStyle = '#7fb4e0'; x.lineWidth = 4; x.beginPath(); x.moveTo(50, 60); x.lineTo(78, 60); x.stroke();
  } else if (key === 'sheep') {      // a ball of wool
    ball(64, 54, 30, '#2a2018'); ball(64, 54, 26, '#e3bd78'); x.strokeStyle = '#8a5f28'; x.lineWidth = 3.4; for (const r of [8, 15, 22]) { x.beginPath(); x.ellipse(64, 54, r, 25, 0.7, 0, 7); x.stroke(); } x.strokeStyle = '#2a2018'; x.beginPath(); x.moveTo(84, 74); x.quadraticCurveTo(98, 84, 88, 90); x.stroke();
  } else { x.fillStyle = '#eef4ff'; x.strokeStyle = '#1c2440'; x.lineWidth = 7; for (const [s, px, py] of [[30, 34, 104], [42, 58, 76], [58, 80, 44]]) { x.font = `900 ${s}px sans-serif`; x.strokeText('z', px, py); x.fillText('z', px, py); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false }); icons.set(key, m); return m;
}

// ---------------------------------------------------------------- one animal on the screen
function makeBeast(kind, group) {
  const o = spawn('mon_' + kind, { onLoad: inst => { if (!inst) return; o.userData.inst = inst; inst.traverse(m => { if (m.isSkinnedMesh) (b.skins ||= []).push(m); if (m.isBone) (b.bone ||= {})[m.name] = m; }); } });
  const b = { o, kind, first: true, shorn: false, skins: null, bone: null, low: null, icon: null, y: 0 };
  group.add(o); return b;
}
const drop = b => { b.icon?.removeFromParent(); release(b.o); b.o.removeFromParent(); };
const q = new THREE.Quaternion(), LOW = ['neck', 'neck2', 'head'];
// The head held low (drinking, asleep) is a share of the grazing pose; closed eyes are the blink of the idle clip.
function lowPose(b) {
  const C = b.o.userData.clips; if (b.low || !C?.graze || !C.idle || !b.bone) return b.low;
  const at = (clip, name, pick) => { const t = clip.getClip().tracks.find(t => t.name.split('.')[0].endsWith(name) && t.name.endsWith('.quaternion')); return t ? pick(t) : null; };
  const mid = t => { const i = (t.values.length / 4 >> 1) * 4; return new THREE.Quaternion().fromArray(t.values, i); };
  const far = t => { const a = new THREE.Quaternion().fromArray(t.values, 0), c = new THREE.Quaternion(); let best = a.clone(), bd = -1; for (let i = 0; i < t.values.length; i += 4) { c.fromArray(t.values, i); const d = a.angleTo(c); if (d > bd) { bd = d; best = c.clone(); } } return best; };
  b.low = { neck: [], lids: [] };
  for (const n of LOW) { const v = b.bone[n] && at(C.graze, n, mid); if (v) b.low.neck.push([b.bone[n], v]); }
  for (const n of ['lidL', 'lidR']) { const v = b.bone[n] && at(C.idle, n, far); if (v) b.low.lids.push([b.bone[n], v]); }
  return b.low;
}
function drawBeast(b, a, dt, y = 0) {
  const o = b.o; if (b.first) { o.position.set(a.x, y, a.z); o.rotation.y = a.face; b.first = false; }
  const k = Math.hypot(a.x - o.position.x, a.z - o.position.z) > 3 ? 1 : Math.min(1, dt * 20);
  o.position.x += (a.x - o.position.x) * k; o.position.z += (a.z - o.position.z) * k;
  o.rotation.y += Math.atan2(Math.sin(a.face - o.rotation.y), Math.cos(a.face - o.rotation.y)) * (k === 1 ? 1 : Math.min(1, dt * 12));
  const down = a.down || 0, e = down * down * (3 - 2 * down);
  o.position.y = y - SINK[b.kind] * e;
  if (o.userData.clips?.idle) driveAnim(o, a, a.x, a.z, dt);
  if (o.userData.blob) o.userData.blob.position.y = 0.04 + SINK[b.kind] * e;
  o.userData.update?.(dt);
  const dip = Math.max((a.drink || 0) * (b.kind === 'cow' ? 0.62 : 0.3), e * 0.42), L = (dip > 0.01) && dt > 0 && lowPose(b);
  if (L) { for (const [n, v] of L.neck) n.quaternion.slerp(v, dip); if (e > 0) for (const [n, v] of L.lids) n.quaternion.slerp(v, e); }
}
function setShorn(b, on) {
  if (b.shorn === on || !b.skins) return; b.shorn = on;
  for (const m of b.skins) {
    m.userData.fleece ||= m.geometry;
    // the fur itself is the part with the wool bones' weight in it; the shadow mesh keeps its shape (it is a sheep's shadow either way)
    if (/fur/.test(m.material?.name || '')) m.geometry = on ? shear(m) : m.userData.fleece;
  }
}

// ---------------------------------------------------------------- the pasture
const pens = new WeakMap();
/** Draws G.herd.pen into group. now: the server's ms (G.farmNow()). Safe to call twice in a frame. */
export function syncAnimals({ group, G, dt, now }) {
  let S = pens.get(group); if (!S) pens.set(group, S = { beasts: new Map(), frame: -1, t: 0, n: 0 });
  const pen = G.herd?.pen; S.t += dt; S.n++;
  if (pen) for (const a of pen.agents) {
    let b = S.beasts.get(a.id); if (!b) S.beasts.set(a.id, b = makeBeast(a.kind, group));
    b.seen = S.n; drawBeast(b, a, dt); setShorn(b, !!a.data && G.herd.isShorn(a.data));
    const m = a.data ? moodOf(a.data, now).key : '', want = a.down > 0.8 ? 'sleep' : a.entering ? '' : m === 'ready' ? a.kind : m === 'hungry' ? 'hungry' : '';
    if (b.want !== want) { b.want = want; if (want) { if (!b.icon) { b.icon = new THREE.Sprite(thoughtMat(want)); b.icon.renderOrder = 6; group.add(b.icon); } else b.icon.material = thoughtMat(want); } if (b.icon) b.icon.visible = !!want; }
    if (want) { const sl = want === 'sleep', s = (sl ? 0.5 : 0.72) * (1 + 0.04 * Math.sin(S.t * 2.6 + a.x)); b.icon.scale.set(s, s, 1); b.icon.position.set(b.o.position.x + Math.sin(a.face) * BODY[a.kind].nose * 0.55, TOP[a.kind] - (sl ? SINK[a.kind] * 0.9 : 0) + 0.05 * Math.sin(S.t * 1.7 + a.z), b.o.position.z + Math.cos(a.face) * BODY[a.kind].nose * 0.55); }
  }
  for (const [id, b] of S.beasts) if (b.seen !== S.n) { drop(b); S.beasts.delete(id); }
  return S.beasts;
}

// ---------------------------------------------------------------- the name box and an animal's card
let box = null;
function modal(html) {
  if (!box) {
    box = document.createElement('div'); box.id = 'stockcard'; box.className = 'modal hidden'; document.body.append(box);
    const css = document.createElement('style');
    css.textContent = '#stockcard input{display:block;width:min(260px,100%);box-sizing:border-box;margin:12px auto 4px;padding:9px 12px;font:600 17px/1.2 var(--f-body,inherit);text-align:center;color:#ffe9c4;background:#120b08;border:2px solid #8a6a3c;border-radius:6px}#stockcard input:focus{outline:2px solid #ffd27a;outline-offset:1px}#stockcard button{min-width:96px;margin:12px 3px 0;padding:9px 14px}#stockcard .stat{font-size:17px;color:#ffe2ae}#farm-animals .stockbtns{grid-column:2;display:flex;gap:6px;flex-wrap:wrap}';
    document.head.append(css);
  }
  box.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`; box.classList.remove('hidden');
  return box;
}
const shut = () => { if (box?.contains(document.activeElement)) document.activeElement.blur(); box?.classList.add('hidden'); };      // the keys are the game's again
/** Asks for a name. Resolves to it, or null when it was called off. */
export function askName({ kind, name }, { title = `A name for the ${kind}`, yes = 'Let it in', body = 'It will answer to this, or to hay.' } = {}) {
  return new Promise(done => {
    const m = modal(`<h2>${esc(title)}</h2><p>${esc(body)}</p><input maxlength="${FARM.nameMax}" autocomplete="off" spellcheck="false" aria-label="Name" value="${esc(name)}"><div class="btnrow"><button data-y class="primary">${esc(yes)}</button> <button data-n>Cancel</button></div>`), i = m.querySelector('input'), y = m.querySelector('[data-y]');
    const end = v => { shut(); done(v); }, ok = () => { const n = cleanName(i.value); if (n) end(n); };
    i.oninput = () => { y.disabled = !cleanName(i.value); }; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
    y.onclick = ok; m.querySelector('[data-n]').onclick = () => end(null); setTimeout(() => { i.focus(); i.select(); });      // not at once: the E that opened it would be typed into it
  });
}
const rename = (G, a) => askName(a, { title: 'A new name', yes: 'Rename', body: `${a.name || 'It'} has not been consulted.` }).then(n => (n && n !== a.name ? G.herd.rename(a.id, n) : null));
let confirm = null;
function letGo(G, a, after) {
  const K = FARM.animals[a.kind].name.toLowerCase(), n = givenName(a) || `the ${K}`;
  confirm?.(`Let ${n} go?`, `The ${K} goes back to the fields for good, and the lead goes with it. This cannot be undone.`, () => G.herd.release(a.id).then(r => after?.(r)), 'Let it go');
}
export function openCard(G, a) {
  const now = G.farmNow(), m = moodOf(a, now), f = G.herd.feed(), K = FARM.animals[a.kind], full = a.fed_until - now > (FARM.feedHours - 1) * 36e5;
  const el = modal(`<h2>${esc(a.name || K.name)}</h2><p class="stat">${esc(m.text)}</p><p>${a.fed_until > now ? `Fed for another ${Math.max(1, Math.round((a.fed_until - now) / 36e5))} h.` : 'Its trough is empty.'}</p><div class="btnrow"><button data-f${f && !full ? '' : ' disabled'}>${f ? `Feed (${esc(f.name)})` : 'Feed'}</button> <button data-r>Rename</button> <button data-g>Let go</button> <button data-x>Close</button></div>`);
  const on = (s, fn) => { el.querySelector(s).onclick = () => { shut(); fn?.(); }; };
  on('[data-f]', () => G.herd.begin(a.id, 'feed')); on('[data-r]', () => rename(G, a)); on('[data-g]', () => letGo(G, a)); on('[data-x]'); el.querySelector('[data-x]').focus();
}

// ---------------------------------------------------------------- the farm page's part
export const farmSection = {
  html(G, UI) {
    const now = G.farmNow(), A = G.farm?.animals || [], cap = G.farm?.yard?.animals;
    if (!A.length) return '<p class="trade-note">None yet. Buy a Livestock Lead from any supplier, walk up slowly to a calm cow or sheep in Furrowfield or Millbrook Downs, and bring it home. Hay in the bag helps your case.</p>';
    const housed = A.filter(a => a.state === 'yard').length;
    return `<div class="farmrows">${A.map(a => { const m = moodOf(a, now), K = FARM.animals[a.kind]; return `<div${m.key === 'ready' ? ' class="ripe"' : ''}><i>${matIcon(UI, K.makes)}</i><span><b>${esc(a.name || K.name)}</b><small>${K.name} · ${esc(m.text)}</small></span><div class="stockbtns">${a.state === 'yard' ? `<button data-stockname="${esc(a.id)}">Rename</button>` : ''}<button data-stockgo="${esc(a.id)}">Let go</button></div></div>`; }).join('')}</div>${Number.isFinite(cap) ? `<p class="trade-note">Pasture: ${housed} of ${cap}. Milk, wool and feeding are done in the yard, by hand.</p>` : ''}`;
  },
  wire(el, G, UI, again) {
    const of = id => (G.farm?.animals || []).find(a => String(a.id) === id);
    el.querySelectorAll('[data-stockname]').forEach(b => { b.onclick = () => { const a = of(b.dataset.stockname); if (a) rename(G, a).then(() => again?.()); }; });
    el.querySelectorAll('[data-stockgo]').forEach(b => { b.onclick = () => { const a = of(b.dataset.stockgo); if (a) letGo(G, a, () => again?.()); }; });
  },
};

// ---------------------------------------------------------------- everything, once a frame
const SEG = 16;
export function createStockView({ scene, G, objs, camera, env, viewOf, confirm: ask, landAt = () => 0 }) {
  confirm = ask;
  const yard = new THREE.Group(); yard.name = 'pasture'; scene.add(yard);
  const beasts = new Map(), ropes = new Map(), hand = new THREE.Vector3(), nose = new THREE.Vector3(), a = new THREE.Vector3(), t = new THREE.Vector3(), cam = new THREE.Vector3(), up = new THREE.Vector3();
  let frame = 0, last = null, clock = 0, work = null, idx = null, ropeMat = null, loopGeo = null;
  if (G.herd) { G.herd.ask = o => askName({ ...o, name: o.name || defaultName(o) }); G.herd.card = o => openCard(G, o); }
  const ground = (x, z) => (G.mode === 'field' && env.heightAt ? env.heightAt(x, z) || 0 : 0);

  function makeRope() {
    if (!idx) { idx = []; for (let i = 0; i < SEG; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } ropeMat = new THREE.MeshLambertMaterial({ color: '#c79a5a', emissive: '#4a3214', side: THREE.DoubleSide }); loopGeo = keep(new THREE.TorusGeometry(0.115, 0.018, 6, 18)); }
    const g = new THREE.BufferGeometry(), P = new Float32Array((SEG + 1) * 6), N = new Float32Array((SEG + 1) * 6); for (let i = 1; i < N.length; i += 3) N[i] = 1;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, ropeMat), loop = new THREE.Mesh(loopGeo, ropeMat); m.frustumCulled = false; m.name = 'lead'; loop.castShadow = true; scene.add(m, loop);
    return { m, loop, P };
  }
  const bonePos = (o, out) => { o.updateWorldMatrix(true, false); return out.setFromMatrixPosition(o.matrixWorld); };
  function handOf(obj, out) {
    const c = obj?.userData.char; if (!c?.bones) return false;
    if (obj.userData.leadHand?.c !== c) obj.userData.leadHand = { c, b: c.bones.find(b => b?.name === 'hand_L') || null };
    const b = obj.userData.leadHand.b; if (!b) return false; bonePos(b, out); return true;
  }
  function drawRope(id, holder, b) {
    let R = ropes.get(id);
    if (!holder?.visible || !b.bone?.neck || !handOf(holder, hand)) { if (R) R.m.visible = R.loop.visible = false; return; }
    if (!R) ropes.set(id, R = makeRope());
    R.seen = frame;
    const collar = b.kind === 'cow' ? b.bone.neck2 || b.bone.neck : b.bone.neck, head = b.bone.head;
    bonePos(collar, nose); bonePos(head, up); t.copy(up).sub(nose);
    // the rope is drawn in the world's own metres, so js/land-view.js cannot lift it: each end goes up with whoever has it
    const high = riseOf(landAt, holder), low = riseOf(landAt, b.o);
    if (b.kind === 'cow') { R.loop.visible = false; nose.addScaledVector(t, 0.55); nose.y -= 0.12; }      // it wears a collar already: the rope is on its ring
    else { nose.addScaledVector(t, 0.5); R.loop.visible = true; R.loop.position.copy(nose); R.loop.lookAt(up); nose.y -= 0.08; }
    hand.y += high; nose.y += low;
    const d = hand.distanceTo(nose), sag = clamp(1.15 - d * 0.3, 0.06, 0.75), P = R.P, flat = camera.isOrthographicCamera, px = (flat ? viewOf() : 0) / Math.max(200, innerHeight), floor = Math.min(hand.y, nose.y);
    camera.getWorldDirection(cam);
    const mx = (hand.x + nose.x) / 2, mz = (hand.z + nose.z) / 2, lie = ground(mx, mz) + landAt(mx, mz) + 0.05;
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG; a.lerpVectors(hand, nose, u); a.y = Math.max(Math.min(lie, floor), a.y - sag * 4 * u * (1 - u)); up.copy(nose).sub(hand); up.y -= sag * 4 * (1 - 2 * u);
      if (!flat) cam.copy(a).sub(camera.position);
      up.cross(cam).normalize().multiplyScalar(Math.max(0.02, flat ? px * 1.1 : 0.0012 * cam.length()));
      const o = i * 6; P[o] = a.x + up.x; P[o + 1] = a.y + up.y; P[o + 2] = a.z + up.z; P[o + 3] = a.x - up.x; P[o + 4] = a.y - up.y; P[o + 5] = a.z - up.z;
    }
    R.m.geometry.attributes.position.needsUpdate = true; R.m.visible = true;
  }
  function follower(id, f, holder, dt) {
    let b = beasts.get(id); if (b && b.kind !== f.kind) { drop(b); beasts.delete(id); b = null; }
    if (!b) beasts.set(id, b = makeBeast(f.kind, scene));
    b.seen = frame; drawBeast(b, f, dt, ground(f.x, f.z)); drawRope(id, holder, b);
  }

  // ---- milking, shearing, feeding: the pail and its squirts, tufts of wool, wisps of hay
  function kit() {
    if (work) return work;
    const tin = new THREE.MeshStandardMaterial({ color: '#b9c2c9', roughness: 0.35, metalness: 0.7 }), milk = new THREE.MeshStandardMaterial({ color: '#fffdf6', roughness: 0.4, emissive: '#55524c' }), pail = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.27, 18, 1, true), tin); tin.side = THREE.DoubleSide; body.position.y = 0.135; body.castShadow = true;
    const base = new THREE.Mesh(new THREE.CircleGeometry(0.14, 18), tin); base.rotation.x = -Math.PI / 2; base.position.y = 0.01;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 6, 22), tin); rim.rotation.x = Math.PI / 2; rim.position.y = 0.27;
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.17, 18), milk); top.rotation.x = -Math.PI / 2;
    const jet = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 1, 6), milk); pail.add(m); return m; });
    pail.add(body, base, rim, top);
    const bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), 26); bits.frustumCulled = false; bits.castShadow = true;
    const p = Array.from({ length: 26 }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, s: 0, life: 0 })); bits.setColorAt(0, new THREE.Color());
    scene.add(pail, bits); pail.visible = bits.visible = false;
    return work = { pail, top, jet, bits, p, m4: new THREE.Matrix4(), col: new THREE.Color(), next: 0, at: 0, ends: 0, ev: null };
  }
  function onFx(e) { if (e.type === 'stock' && (e.phase === 'milk' || e.phase === 'shear' || e.phase === 'feed')) { const k = kit(); k.ev = e; k.ends = clock + (e.phase === 'feed' ? 0.9 : WORK_SECS); k.start = clock; k.next = clock; } }
  function stepWork(dt) {
    const k = work; if (!k || !k.ev && !k.bits.visible) return;
    const e = k.ev, on = e && clock < k.ends && G.herd.work?.id === e.id, g = e && G.herd.pen?.agents.find(o => o.id === e.id);
    if (e && !on) k.ev = null;
    k.pail.visible = !!(on && e.phase === 'milk' && g);
    if (k.pail.visible) {
      const s = Math.sin(g.face), c = Math.cos(g.face), h = G.hero, side = Math.sign((h.x - g.x) * c - (h.z - g.z) * s) || 1, u = (clock - k.start) / WORK_SECS;      // under the udder, a hand to your side
      k.pail.position.set(g.x - s * 0.42 + c * 0.24 * side, 0, g.z - c * 0.42 - s * 0.24 * side); k.top.position.y = 0.05 + 0.18 * u;
      k.jet.forEach((m, i) => { const w = Math.sin(clock * 11 + i * Math.PI); m.visible = w > 0; m.position.set((i ? 0.05 : -0.05), 0.4, 0); m.scale.y = 0.42; });
    }
    if (on && g && e.phase !== 'milk' && clock >= k.next) {
      k.next = clock + (e.phase === 'shear' ? 0.055 : 0.07); const q = k.p[k.at], i = k.at; k.at = (k.at + 1) % k.p.length; const s = Math.sin(g.face), c = Math.cos(g.face), v = Math.random;
      if (e.phase === 'shear') { const l = (v() - 0.5) * 0.7, w = (v() - 0.5) * 0.5; Object.assign(q, { x: g.x + s * l + c * w, y: 0.6, z: g.z + c * l - s * w, vx: (v() - 0.5) * 1.6, vy: 1.4 + v(), vz: (v() - 0.5) * 1.6, s: 0.05 + v() * 0.05, life: 1.3 }); k.col.set(v() < 0.5 ? '#efe2c6' : '#d9c8a4'); }
      else { const n = BODY[g.kind].nose; Object.assign(q, { x: g.x + s * n + (v() - 0.5) * 0.2, y: b0(g.kind), z: g.z + c * n + (v() - 0.5) * 0.2, vx: (v() - 0.5) * 0.8, vy: 0.5 + v() * 0.6, vz: (v() - 0.5) * 0.8, s: 0.022, life: 0.8 }); k.col.set(v() < 0.5 ? '#e4b23a' : '#c9931f'); }
      k.bits.setColorAt(i, k.col); k.bits.instanceColor.needsUpdate = true;
    }
    let any = false;
    for (let i = 0; i < k.p.length; i++) { const q = k.p[i]; if (q.life > 0) { any = true; q.life -= dt; q.vy -= 5 * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.y = Math.max(q.s * 0.6, q.y + q.vy * dt); if (q.y <= q.s * 0.61) q.vx = q.vz = 0; } const s = q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0; k.m4.makeScale(s, s * 0.8, s); k.m4.setPosition(q.x, q.y, q.z); k.bits.setMatrixAt(i, k.m4); }
    k.bits.visible = any; if (any) k.bits.instanceMatrix.needsUpdate = true;
  }
  const b0 = kind => (kind === 'cow' ? 0.95 : 0.55);

  return {
    beasts, yard, ropes,
    sync(dt) {
      const H = G.herd; if (!H) return; frame++; clock += dt; H.night = env.S?.dayNight || 0;
      const fx = G.fx || [], newest = fx[fx.length - 1] || null;
      if (newest !== last) { for (let i = fx.length - 1; i >= 0 && fx[i] !== last; i--) onFx(fx[i]); last = newest; }
      if (H.led && G.hero) follower('me', H.led, objs.get('e' + G.hero.id), dt);
      let n = 0; for (const [id, f] of H.peers) { if (++n > PEERS) break; follower(id, f, objs.get('o' + id), dt); }
      for (const [id, b] of beasts) if (b.seen !== frame) { drop(b); beasts.delete(id); }
      for (const [id, R] of ropes) if (R.seen !== frame) { if (!beasts.has(id)) { R.m.removeFromParent(); R.loop.removeFromParent(); R.m.geometry.dispose(); ropes.delete(id); } else R.m.visible = R.loop.visible = false; }
      yard.visible = !!H.pen; const s = H.pen || pens.get(yard)?.beasts.size; if (s) syncAnimals({ group: yard, G, dt, now: H.now() });
      stepWork(dt);
    },
  };
}
