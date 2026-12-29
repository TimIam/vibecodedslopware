// Aisle of the Damned: how the jobs of a dungeon look. The things themselves (assets/blockout/dun_quest_props.glb, built by
// tools/art/quest_props.py, and a few of the scatter props), the people let out, what the hero carries, the marks over
// what still wants doing. State comes from js/dungeon-quests.js, never the other way round: this file only looks.
//
//   const QV = createQuestView({ scene, G, spawn, release, camera, mode, sees })      (sees(x, z): can the camera see that spot? default: always)
//   QV.sync(dt)       every frame, in any mode
//   QV.bubbles()      [{ id, text, x, y, z }]  what the freed say        QV.info()  for tests
import * as THREE from 'three';
import { loadParts, propParts } from './scenery-kit.js';
import { caveMaterial } from './cave-view.js';
import * as Cave from './cave.js';
import * as Q from './dungeon-quests.js';
import * as Warm from './warm.js';

const FILE = 'dun_quest_props', FAR = 46, TAU = Math.PI * 2;
// model -> what it is made of. kit: nodes of the quest GLB, atlas: scatter props [name, scale]. lamp: its glow is off until it is lit.
const LOOK = {
  cage: { kit: ['q_cage'], door: true }, jar: { kit: ['q_jar'] }, spore: { atlas: [['spore_pod', 0.6]] }, sheet: { kit: ['q_sheet'] }, sock: { kit: ['q_sock'] },
  bell: { kit: ['q_bell'], s: 1.15 }, badge: { kit: ['q_badge'] }, tag: { kit: ['q_tag'] }, note: { kit: ['q_note'] },
  lamp: { kit: ['q_lamp'], lamp: '#ffc070', top: 1.85 }, candles: { kit: ['q_candles'], lamp: '#ffc070', top: 1.5 }, opensign: { kit: ['q_opensign'], lamp: '#8dff9a', top: 1.55 },
  fire: { atlas: [['campfire', 1.25]], fire: '#ff8a3a' }, brazier: { atlas: [['d_brazier', 1]], pool: '#ff9a40' }, barrel: { atlas: [['barrel', 1.45]], water: true }, sparkbox: { kit: ['q_sparkbox'], pool: '#6af0ff' },
  valve: { kit: ['q_valve'], tint: 'q_valve_tint', at: [0, 1.03, -0.1], turn: true }, till: { kit: ['q_till'], tint: 'q_till_tint', at: [0, 0.6, 0.28], slide: -0.3 }, drawers: { kit: ['q_drawers'], tint: 'q_drawers_tint', at: [0, 1.02, 0.02], slide: 0.3 },
  timeclock: { kit: ['q_timeclock'] }, furnace: { atlas: [['boiler', 0.86]], pool: '#ff7a30' }, closesign: { kit: ['q_closesign'] },
  parcel: { kit: ['q_parcel'] }, thermostat: { kit: ['q_thermostat'] }, door: { kit: ['q_door'] }, pallet: { atlas: [['pallet', 1.35]] }, bracket: { kit: ['q_bracket'] }, frame: { kit: ['q_frame'] },
  desk: { kit: ['q_desk'] }, hook: { kit: ['q_hook'] }, shrine: { atlas: [['shrine', 1]], pool: '#c08aff' }, freezer: { atlas: [['freezer_chest', 1]], pool: '#a8e4ff' }, tannoy: { kit: ['q_tannoy'] },
  crack: { kit: ['q_crack'] }, iced: { iced: true },
};
// where a thing that was brought home stands on its place: x, y, z, scale
const HOME = { desk: [0.4, 1.08, 0.1, 0.8], pallet: [0, 0.2, 0, 1], bracket: [0, 0.88, 0.16, 0.95], hook: [0.15, 1.13, 0.3, 0.72], frame: [0, 0.12, 0.02, 1.06] };
const ATLAS = [...new Set(Object.values(LOOK).flatMap(l => (l.atlas || []).map(a => a[0]))), 'd_rubble'];
const FOLK = ['customer_villager', 'staff_stocker', 'customer_adventurer', 'staff_cashier'], RACES = ['hearthfolk', 'mosskin', 'tuskling', 'glimmerfae'];

const lit = new Map();                                  // a scatter material -> the same one in the light of the cave's lamps (and, on request, a colour)
function caveLit(mat, color) {
  if (mat.name?.startsWith('glow_') || !mat.isMeshStandardMaterial) return mat;
  const k = mat.uuid + (color || ''); let m = lit.get(k);
  if (!m) { m = mat.clone(); m.name = mat.name; if (color) m.color.copy(new THREE.Color(color)); m = caveMaterial(m); lit.set(k, m); }
  return m;
}
// The Freezer Aisle's walled-up doorway: the same courses laid in blocks of ice and snow. Stone and mortar take ice colours by
// their lightness; the note pinned to the front and the light behind the cracks stay as they are.
let frozen = null;
function iceWall(list) {
  if (frozen) return frozen;
  const block = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.02, emissive: '#1d5f8c', emissiveIntensity: 0.32, flatShading: true }), snow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const deep = new THREE.Color('#3d86b8'), pale = new THREE.Color('#d9f1ff'), white = new THREE.Color('#dcebf5'), c = new THREE.Color();
  return frozen = list.map(p => {
    if (p.glow) return p;
    const stone = p.src?.name?.startsWith('srf_'), geometry = p.geometry.clone(), at = geometry.attributes.position, from = geometry.attributes.color, out = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) { c.fromBufferAttribute(from, i); const l = Math.min(1, Math.sqrt(c.r * 0.3 + c.g * 0.59 + c.b * 0.11) * 1.25); if (stone) c.lerpColors(deep, pale, l * l); else if (at.getZ(i) < 0.24) c.copy(white); c.toArray(out, i * 3); }
    geometry.setAttribute('color', new THREE.BufferAttribute(out, 3)); return { ...p, geometry, material: stone ? block : snow };
  });
}
const canvas = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
let T = null;
function art() {
  if (T) return T;
  const soft = canvas(64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.36)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  const ring = canvas(128, (g, n) => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.shadowColor = '#fff'; g.shadowBlur = 9; g.beginPath(); g.arc(n / 2, n / 2, n * 0.39, 0, TAU); g.stroke(); });
  // the mark: a price tag on its point, the way every job board in Brindlemarket draws one
  const tag = (fill, edge, ink, sign) => canvas(128, g => {
    g.lineJoin = 'round'; g.beginPath(); g.moveTo(64, 118); g.lineTo(26, 74); g.lineTo(26, 20); g.lineTo(38, 9); g.lineTo(90, 9); g.lineTo(102, 20); g.lineTo(102, 74); g.closePath();
    g.lineWidth = 15; g.strokeStyle = '#1b1208'; g.stroke(); g.fillStyle = fill; g.fill(); g.lineWidth = 5; g.strokeStyle = edge; g.stroke();
    g.strokeStyle = g.fillStyle = ink; g.lineWidth = 12; g.lineCap = 'round';
    if (sign === '!') { g.beginPath(); g.moveTo(64, 28); g.lineTo(64, 54); g.stroke(); g.beginPath(); g.arc(64, 76, 7, 0, TAU); g.fill(); }
    else { g.beginPath(); g.moveTo(44, 52); g.lineTo(59, 68); g.lineTo(86, 34); g.stroke(); }
  });
  return T = { soft, ring, todo: tag('#ffd34a', '#fff3c0', '#4a2c08', '!'), done: tag('#59c96a', '#d8ffd0', '#0f3a16', 'v') };
}

export function createQuestView({ scene, G, spawn, release, camera, mode, twist = () => 0, sees = () => true }) {
  let run = null, root = null, items = [], folk = [], bursts = [], hand = null, bonus = null, parts = null, clock = 0;
  const v3 = new THREE.Vector3();
  const sprite = (map, color, size, add) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); s.scale.setScalar(size); return s; };
  function flat(map, color, size) {                       // light on the floor
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.05; m.scale.setScalar(size); m.renderOrder = 2; return m;
  }
  function meshes(list, { scale = 1, color = null } = {}) {
    const g = new THREE.Group(); g.userData.glow = [];
    for (const p of list || []) {
      const m = new THREE.Mesh(p.geometry, p.glow ? p.material : caveLit(p.material, color)); m.castShadow = !p.glow; m.receiveShadow = !p.glow; g.add(m); if (p.glow) g.userData.glow.push(m);
    }
    g.scale.setScalar(scale); return g;
  }
  const kit = (name, o) => meshes(parts.kit.get(name), o), atlas = (name, s, o) => meshes(parts.atlas.get(name), { scale: s, ...o });

  // ---------------------------------------------------------------- one thing of a job
  function build(q, o) {
    const L = LOOK[o.model]; if (!L) return null;
    const g = new THREE.Group(), it = { q, o, g, L, t: 0, glow: [], done: false, open: 0, hp: 1, shake: 0 }, room = run.inst.floor.rooms[o.room];
    const toMid = Math.atan2(room.cx - o.x, room.cz - o.z);
    g.position.set(o.x, 0, o.z); g.rotation.y = o.nx != null ? Math.atan2(o.nx, o.nz) : Math.max(-0.8, Math.min(0.8, toMid));      // turned to the room, and never its back to the classic camera
    if (o.nx != null) g.position.set(o.wx + o.nx * 0.24, 0, o.wz + o.nz * 0.24);
    const body = it.body = new THREE.Group(); g.add(body);
    if (o.model === 'crack' && run.inst.id === 'dun_freezer_aisle') body.add(meshes(iceWall(parts.kit.get('q_crack'))));
    else for (const n of L.kit || []) body.add(kit(n, { scale: L.s || 1, color: o.model === 'cage' ? '#' + new THREE.Color(o.color).lerp(new THREE.Color('#fff'), 0.55).getHexString() : null }));
    for (const [n, s] of L.atlas || []) body.add(atlas(n, s));
    body.traverse(m => { if (m.userData.glow) it.glow.push(...m.userData.glow); });
    if (L.door) { it.door = kit('q_cage_door'); it.door.position.set(-0.7, 0.06, 0.76); g.add(it.door); }
    if (L.tint) { it.part = kit(L.tint, { color: '#' + new THREE.Color(o.color).getHexString() }); it.part.position.set(...L.at); g.add(it.part); if (L.turn) it.part.rotation.x = 0.35; }
    if (L.door || L.iced) {
      const k = (o.i * 7 + [...q.id].reduce((n, c) => n + c.charCodeAt(0), 0) + run.inst.floor.seed) >>> 0, rot = g.rotation.y;
      const p = it.person = spawn(FOLK[k % FOLK.length], { race: RACES[(k >> 2) % 4] }); p.position.set(o.x, L.door ? 0.14 : 0.02, o.z); p.rotation.y = rot; p.scale.setScalar(0.96 * (G.floor?.folk || 1)); root.add(p);
      if (L.iced) {
        const geo = new THREE.IcosahedronGeometry(1, 2), a = geo.attributes.position; for (let i = 0; i < a.count; i++) { v3.fromBufferAttribute(a, i); const n = 1 + 0.09 * Math.sin(v3.x * 9 + v3.y * 5) * Math.cos(v3.z * 8 - v3.y * 3); a.setXYZ(i, v3.x * 0.62 * n, Math.max(0, v3.y * 1.16 * n + 1.04), v3.z * 0.56 * n); } geo.computeVertexNormals();
        it.ice = new THREE.Mesh(geo, iceMat()); it.ice.castShadow = true; it.ice.renderOrder = 1; g.add(it.ice);
      }
    }
    if (L.lamp) { it.halo = sprite(art().soft, L.lamp, 1.7, true); it.halo.position.y = L.top; it.poolC = L.lamp; it.pool = flat(art().soft, L.lamp, 7.5); g.add(it.halo, it.pool); }
    if (L.fire || L.pool) { it.pool = flat(art().soft, L.fire || L.pool, L.fire ? 7 : 5); g.add(it.pool); }
    if (L.water) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.36, 14), new THREE.MeshStandardMaterial({ color: '#4a8ab0', roughness: 0.15, metalness: 0.1, emissive: '#16384c' })); w.rotation.x = -Math.PI / 2; w.position.y = 1.03; g.add(w); }
    if (q.kind === 'gather' || o.role === 'item') { it.pool = flat(art().soft, '#ffd36a', 2.4); g.add(it.pool); }
    it.ring = flat(art().ring, '#ffd34a', o.small ? 1.5 : 2.6); it.ring.visible = false; g.add(it.ring);
    it.mark = sprite(art().todo, '#fff', 0.72); it.mark.visible = false; it.markY = (o.nid != null ? 2.95 : o.y || (o.small ? 1.35 : L.tint === 'q_valve_tint' ? 1.75 : 2.55)); root.add(it.mark);
    root.add(g); Warm.add(g); return it;
  }
  let _ice = null;
  const iceMat = () => _ice ||= caveMaterial(new THREE.MeshStandardMaterial({ color: '#8fd2ff', transparent: true, opacity: 0.6, roughness: 0.12, metalness: 0.05, emissive: '#1c4a66', emissiveIntensity: 0.55, depthWrite: false, flatShading: true }));

  // ---------------------------------------------------------------- bits that fly
  function burst(x, y, z, color, n = 18, { up = 3, out = 1.8, size = 0.22, life = 0.9, add = true } = {}) {
    const pos = new Float32Array(n * 3), vel = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + clock, k = 0.4 + (i * 0.618 % 1); pos.set([x, y, z], i * 3); vel.push([Math.cos(a) * out * k, up * (0.4 + (i * 0.37 % 1)), Math.sin(a) * out * k]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ map: art().soft, color, size, transparent: true, depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); m.frustumCulled = false;
    root.add(m); bursts.push({ m, vel, t: 0, life, size });
    if (bursts.length > 8) drop(bursts.shift().m);
  }
  const drop = o => { o.removeFromParent(); o.traverse?.(m => { if (m.isSprite || m.isPoints || m.userData.own) { m.geometry?.dispose?.(); m.material?.dispose?.(); } }); };

  // ---------------------------------------------------------------- the people let out: they thank you and limp for the stairs
  function letOut(it) {
    const p = it.person; if (!p) return; it.person = null;
    const f = run.inst.floor, o = it.o, face = it.g.rotation.y, sx = o.x + Math.sin(face) * 1.5, sz = o.z + Math.cos(face) * 1.5, path = [[sx, sz], ...Cave.findPath(f, sx, sz, f.start[0], f.start[1])];
    folk.push({ id: `${it.q.id}${o.i}`, p, path, text: (o.say || '').replace(/^"|"$/g, ''), t: 0, wait: it.L.iced ? 1.6 : 0.7 });
  }
  function walk(w, dt) {
    w.t += dt; const p = w.p, h = G.hero; if (w.t < w.wait) return true;
    const go = w.path[0]; if (!go) return false;
    const dx = go[0] - p.position.x, dz = go[1] - p.position.z, d = Math.hypot(dx, dz), step = 1.5 * dt * (0.75 + 0.45 * Math.abs(Math.sin(w.t * 3.4)));      // the limp
    if (d <= step + 0.02) w.path.shift(); else { p.position.x += dx / d * step; p.position.z += dz / d * step; let a = Math.atan2(dx, dz) - p.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); p.rotation.y += a * Math.min(1, dt * 7); }
    p.position.y += (0 - p.position.y) * Math.min(1, dt * 6); p.rotation.z = Math.sin(w.t * 3.4) * 0.05;
    const away = Math.hypot(p.position.x - h.x, p.position.z - h.z);
    return w.path.length > 0 && w.t < 40 && (w.t < 7 || away < 15);
  }

  // ---------------------------------------------------------------- what the hero holds
  function inHand(dt) {
    const q = G.dq.carried(), l = G.dq.hands(), want = q ? 'o:' + q.id : l ? 'h:' + l.carry : null;
    if (hand && hand.key !== want) { drop(hand.g); hand = null; }
    if (!want) return;
    if (!hand) {
      const g = new THREE.Group(); hand = { key: want, g, heavy: q?.kind === 'carry' };
      if (q) { const o = q.objects.find(b => b.role === 'item'), L = LOOK[o.model]; for (const n of L.kit) g.add(kit(n)); g.scale.setScalar(hand.heavy ? (o.model === 'door' ? 0.8 : 0.82) : 0.75); if (o.model === 'door') g.rotation.z = Math.PI / 2; hand.model = o.model; }
      else {
        const wood = new THREE.MeshStandardMaterial({ color: l.carry === 'bucket' ? '#8a6a44' : l.carry === 'spark jar' ? '#cfe8ee' : '#6a4a2c', roughness: 0.8, transparent: l.carry === 'spark jar', opacity: l.carry === 'spark jar' ? 0.55 : 1 });
        const m = new THREE.Mesh(l.carry === 'bucket' ? new THREE.CylinderGeometry(0.19, 0.14, 0.28, 10) : l.carry === 'spark jar' ? new THREE.CylinderGeometry(0.11, 0.12, 0.26, 10) : new THREE.CylinderGeometry(l.carry === 'taper' ? 0.022 : 0.045, 0.03, 0.7, 7), wood); m.userData.own = true; g.add(m);
        const c = l.carry === 'bucket' ? '#5aa8d0' : l.carry === 'spark jar' ? '#7af4ff' : '#ff7a18';
        hand.flame = sprite(art().soft, c, l.carry === 'bucket' ? 0.34 : 0.75);      // not additive: the caves are bright, and a flame has to show
        if (l.carry !== 'bucket') { const core = sprite(art().soft, '#fff0a0', 0.55); core.position.y = -0.1; core.renderOrder = 1; hand.flame.add(core); }
        hand.flame.position.y = l.carry === 'bucket' ? 0.14 : l.carry === 'spark jar' ? 0.02 : 0.42;
        hand.halo = flat(art().soft, c, l.carry === 'bucket' ? 1.4 : 6); g.add(hand.flame); root.add(hand.halo); hand.low = l.carry === 'bucket';
      }
      g.scale.multiplyScalar(G.floor?.folk || 1); root.add(g);
    }
    const h = G.hero, first = mode?.() === 'first', f = (h.face || 0) + (first ? 0 : twist()), sx = Math.sin(f), sz = Math.cos(f), bob = h.moving ? Math.abs(Math.sin(clock * (hand.heavy ? 5 : 8))) * 0.05 : 0, up = first ? 0 : G.hop?.y || 0, g = hand.g;
    if (hand.key[0] === 'o') { const out = first ? 1.05 : 0.62; g.position.set(h.x + sx * out, (hand.heavy ? first ? 0.5 : 0.72 : first ? 0.95 : 1.05) + bob + up, h.z + sz * out); g.rotation.y = first ? f + Math.PI : f; if (hand.model === 'door') { g.rotation.set(0, f, 0); g.position.y = 0.25 + bob; } }
    else { const out = first ? 0.85 : 0.3, side = first ? 0.45 : 0.8;      // in the free hand: the weapon has the right one
      g.position.set(h.x + sx * out + sz * side, (hand.low ? 0.72 : first ? 1.3 : 1.25) + bob + up, h.z + sz * out - sx * side); g.rotation.set(0.25, f, 0); hand.halo.position.set(h.x, 0.06, h.z);
      const left = l.left / Q.CARRY_SECS, fl = 0.9 + 0.12 * Math.sin(clock * 17) + 0.08 * Math.sin(clock * 29); if (hand.flame && !hand.low) hand.flame.scale.set(0.5 * fl, 0.85 * fl * (0.45 + 0.55 * left), 1); hand.halo.material.opacity = 0.26 * (0.35 + 0.65 * left) * fl; }
    const k = G.floor?.folk || 1; g.position.set(h.x + (g.position.x - h.x) * k, g.position.y * k, h.z + (g.position.z - h.z) * k);      // in smaller hands
    g.visible = h.alive;
  }

  // ---------------------------------------------------------------- every frame
  function clear() {
    if (root) { for (const it of items) if (it.person) release(it.person); for (const w of folk) release(w.p); if (bonus) release(bonus.g); drop(root); if (hand?.halo) drop(hand.halo); }
    run = root = hand = bonus = null; items = []; folk = []; bursts = [];
  }
  async function begin(r) {
    clear(); run = r; root = new THREE.Group(); root.name = 'dungeon-quests'; scene.add(root);
    if (!parts) { const [k, a] = await Promise.all([loadParts(FILE), propParts(ATLAS)]); parts = { kit: k, atlas: a }; }
    if (run !== r) return;
    items = (r.inst.quests || []).flatMap(q => q.objects.map(o => build(q, o))).filter(Boolean);
  }
  function sync(dt) {
    const r = G.mode === 'dungeon' && G.dq?.run(); if ((r || null) !== run) { if (r) begin(r); else clear(); }
    if (!run || !G.hero || !root) return;
    clock += dt; const h = G.hero, seen = G.dq.seen(), hands = G.dq.hands(), want = new Set(), pulse = 0.5 + 0.5 * Math.sin(clock * 3.2);
    for (const q of G.dq.quests()) for (const o of Q.objectives(q, hands?.q)) want.add(q.id + ':' + o.i);
    for (const it of items) {
      const { q, o, g, L } = it, s = q.state; let x = o.x, z = o.z;
      if (o.role === 'item') { const p = s.done ? q.objects.find(b => b.role === 'place') : Q.itemAt(q); x = p.x; z = p.z; g.position.x = x; g.position.z = z; g.visible = !s.held && sees(x, z); if (s.done && !it.home) home(it); }
      const d = Math.hypot(x - h.x, z - h.z), near = d < FAR, shown = near && sees(x, z); if (o.role !== 'item') g.visible = shown;
      if (it.casts !== d < 13) { it.casts = d < 13; g.traverse(m => { if (m.isMesh) { m.userData.throws ??= m.castShadow; m.castShadow = it.casts && m.userData.throws; } }); }      // far off, nobody misses its shadow, and it costs as much as the thing
      const on = !!s.on[o.i] || (o.role === 'item' && s.done) || (o.role === 'place' && s.done), fresh = on && !it.done && it.t > 0; it.t += dt;
      if (fresh) { burst(x, o.small ? 0.5 : 1.3, z, L.fire ? '#cfd8dc' : '#ffe08a', 22, L.fire ? { add: false, up: 2.2, size: 0.7, life: 1.6 } : {}); it.pop = 1; }
      it.done = on;
      if (q.kind === 'gather') { if (on) { it.pop = Math.max(0, (it.pop || 0) - dt * 2.4); g.visible = shown && it.pop > 0; it.body.position.y = (1 - it.pop) * 1.2; it.body.scale.setScalar(Math.max(0.01, it.pop)); } else { it.body.position.y = 0.04 + 0.05 * pulse; it.body.rotation.y += dt * 0.5 * (o.model === 'spore' ? 0 : 1); } }
      if (it.door) { const c = G.dq.channel(); it.open += ((on ? 1 : 0) - it.open) * Math.min(1, dt * 5); it.door.rotation.y = -1.9 * it.open + (c && c.q === q.id && c.o === o.i ? Math.sin(clock * 38) * 0.03 : 0); if (on && it.person) letOut(it); }
      if (it.ice) { it.open += ((on ? 1 : 0) - it.open) * Math.min(1, dt * 1.7); it.ice.visible = it.open < 0.97; it.ice.scale.set(1 - it.open * 0.35, 1 - it.open, 1 - it.open * 0.35); if (on && it.person) { burst(o.x, 1.2, o.z, '#a8e4ff', 26, { add: true, up: 2 }); letOut(it); } }
      if (it.person) { it.person.visible = shown; if (it.ice) it.person.userData.frozen = true; }
      if (it.part) {
        it.open += ((on ? 1 : 0) - it.open) * Math.min(1, dt * 5);
        if (L.turn) { it.part.rotation.y = it.open * 4.2; it.part.position.y = L.at[1] - it.open * 0.1; } else { const out = L.slide < 0 ? 1 - it.open : it.open; it.part.position.z = L.at[2] + Math.abs(L.slide) * out; }
      }
      const burning = L.lamp ? on : L.fire ? !on : true; if (L.lamp || L.fire) for (const m of it.glow) m.visible = burning;
      if (it.halo) { it.halo.visible = burning; it.halo.material.opacity = 0.42 + 0.12 * Math.sin(clock * 9 + o.x); }
      if (it.pool) { it.pool.visible = burning && !(on && (q.kind === 'gather' || o.role === 'item')); it.pool.material.opacity = q.kind === 'gather' || o.role === 'item' ? 0.35 + 0.2 * pulse : 0.24 + 0.03 * Math.sin(clock * 11 + o.z); }
      if (o.nid != null) thing(it, dt, on);
      if (o.model === 'crack') wall(it, dt);
      const open = want.has(q.id + ':' + o.i) && (seen.has(o.room) || o.role === 'item') && !on, show = open && near && d < 34 && !(q.kind === 'wave' && s.wave) && !(q.kind === 'hidden' && s.open);
      it.mark.visible = show || (it.ok > 0);
      if (on && it.shown && !it.ok && it.ok !== 0) { it.ok = 1.4; it.mark.material.map = art().done; }
      if (it.ok > 0) it.ok = Math.max(0, it.ok - dt);
      it.shown = show;
      if (it.mark.visible) { const k = 0.72 * (camera.isOrthographicCamera ? 1 : Math.max(0.42, Math.min(2.6, camera.position.distanceTo(it.mark.position) / 9))) * (it.ok > 0 ? Math.min(1, it.ok * 2) * 1.2 : 1); it.mark.scale.setScalar(k); it.mark.position.set(x, it.markY + 0.35 + 0.08 * Math.sin(clock * 2.6 + o.i) + (it.ok > 0 ? (1.4 - it.ok) * 0.5 : 0), z); it.mark.material.opacity = d < 2.2 && !(it.ok > 0) ? 0.55 : 1; }
      it.ring.visible = show; if (show) { it.ring.scale.setScalar((o.small ? 1.5 : 2.7) * (1 + 0.06 * pulse)); it.ring.material.opacity = 0.4 + 0.3 * pulse; }
    }
    rooms(dt); inHand(dt);
    folk = folk.filter(w => { w.p.userData.update?.(dt); if (walk(w, dt)) return true; burst(w.p.position.x, 1, w.p.position.z, '#ffe9b0', 14, { up: 1.6 }); release(w.p); w.p.removeFromParent(); return false; });
    for (const it of items) if (it.person && !it.ice) it.person.userData.update?.(dt);
    bursts = bursts.filter(b => { b.t += dt; const a = b.m.geometry.attributes.position; b.vel.forEach((v, i) => { v[1] -= 6 * dt; a.setXYZ(i, a.getX(i) + v[0] * dt, Math.max(0.05, a.getY(i) + v[1] * dt), a.getZ(i) + v[2] * dt); }); a.needsUpdate = true; b.m.material.opacity = Math.max(0, 1 - b.t / b.life); if (b.t < b.life) return true; drop(b.m); return false; });
    const c = G.dq.bonus();
    if (c && !bonus) { const g = spawn('loot_chest', { scale: 1.5 }); g.position.set(c.x, 0, c.z); root.add(g); const halo = sprite(art().soft, '#ffd36a', 3.4, true), pool = flat(art().soft, '#ffd36a', 6); halo.position.set(c.x, 0.7, c.z); pool.position.set(c.x, 0.05, c.z); root.add(halo, pool); bonus = { g, halo, pool }; burst(c.x, 0.6, c.z, '#ffe08a', 40, { up: 5, out: 2.6, life: 1.4 }); }
    if (bonus) { const open = c?.opened; bonus.halo.material.opacity = open ? 0 : 0.5 + 0.2 * pulse; bonus.pool.material.opacity = open ? 0.1 : 0.5 + 0.2 * pulse; bonus.g.visible = !open; if (open && !bonus.gone) { bonus.gone = true; burst(c.x, 0.8, c.z, '#ffe08a', 40, { up: 6, out: 3, life: 1.6 }); } }
  }
  function home(it) {
    const p = items.find(b => b.q === it.q && b.o.role === 'place'); if (!p) return; const [x, y, z, k] = HOME[p.o.model] || [0, 0, 0, 1];
    it.home = true; it.body.position.set(x, y, z); it.body.scale.setScalar(k); it.body.rotation.set(0, 0, 0);
    it.g.rotation.y = p.g.rotation.y;
  }
  // something being wrecked: it shakes when it is struck, leans as it goes, and falls
  function thing(it, dt, on) {
    const e = G.world.ents.find(m => m.nid === it.o.nid); const hp = e && e.alive ? e.hp / e.maxHp : on ? 0 : 1;
    if (hp < it.hp - 0.001) { it.shake = 1; burst(it.o.x, 1.4, it.o.z, '#ffb060', 7, { size: 0.16, life: 0.5 }); } it.hp = hp; it.shake = Math.max(0, it.shake - dt * 4);
    it.open += ((on ? 1 : 0) - it.open) * Math.min(1, dt * 4);
    it.body.rotation.z = Math.sin(clock * 46) * 0.05 * it.shake + (1 - hp) * 0.08 * (1 - it.open) + it.open * 1.25; it.body.position.y = -0.15 * it.open; if (it.pool) it.pool.visible = !on;
    if (on) for (const m of it.glow) m.visible = false;
  }
  // a cracked wall: the light goes out of a false one; the true one comes down
  function wall(it, dt) {
    const { q, o } = it, s = q.state;
    if (s.on[o.i] && !o.pocket) for (const m of it.glow) m.visible = false;
    if (o.pocket && s.open) {
      if (!it.fell) { it.fell = true; const f = (n, s2, dx, a) => { const m = atlas(n, s2, run.inst.id === 'dun_freezer_aisle' ? { color: '#a6dcff' } : {}); m.position.set(o.wx + o.nx * 0.5 - o.nz * dx, 0, o.wz + o.nz * 0.5 + o.nx * dx); m.rotation.y = a; root.add(m); }; f('d_rubble', 1.1, 1.35, 0.4); f('d_rubble', 0.9, -1.4, 2.2); for (const y of [0.4, 1.2, 2]) burst(o.wx, y, o.wz, '#b8a894', 26, { add: false, up: 1.6, out: 2.4, size: 0.9, life: 1.8 });
        const p = o.pocket, b = it.den = kit('q_breakroom'), a = Math.atan2(o.wx - p.x, o.wz - p.z); b.position.set(p.table[0], 0, p.table[1]); b.rotation.y = a; root.add(b); const lamp = flat(art().soft, '#ffd9a0', 8); lamp.position.set(p.x, 0.06, p.z); lamp.material.opacity = 0.4; root.add(lamp); Warm.add(b); }
      it.open = Math.min(1, it.open + dt * 1.6); it.body.position.y = -2.7 * it.open * it.open; it.body.rotation.x = 0.25 * it.open; it.body.visible = it.open < 1;
    }
  }
  function rooms() {
    for (const q of G.dq.quests()) if (q.kind === 'wave') { const it = items.find(i => i.q === q); if (it?.pool && q.state.wave) { it.pool.scale.setScalar(q.state.done ? 5 : 9 + Math.sin(clock * 5)); it.pool.material.opacity = q.state.done ? 0.3 : 0.7; } }
  }
  return { sync, bubbles: () => folk.filter(w => w.t < 6.5 && w.text).map(w => ({ id: w.id, text: w.text, x: w.p.position.x, y: 2.5, z: w.p.position.z })),
    info: () => ({ items: items.length, marks: items.filter(i => i.mark.visible).length, folk: folk.length, hand: hand?.key || null, bonus: !!bonus, ready: !!parts && !!items.length }) };
}
