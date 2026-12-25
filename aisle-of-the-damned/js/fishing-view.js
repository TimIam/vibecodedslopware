// Aisle of the Damned: what fishing, cooking and eating look like in the world (the rules are in js/items.js and
// js/game.js; the panel over the action bar is js/ui-fishing.js).
//
//   G.fishing        a rod in the hero's fist, a line in a slack curve to a red and white bobber on the water. It
//                    drifts while you wait, is yanked under on a bite, and the line goes taut while you reel.
//   G.fx 'fish'      cast: the swing and the plop. catch: the fish hops out, turns over the hero's head, and goes in
//                    the bag. miss / cancel: the bobber skips home.
//   G.fx 'cook'      outdoors, a small fire with a pan on it by the hero's feet for a few seconds.
//   G.eating         a bowl in the left hand, a spoon in the right, steam.
//
// Everything is built once, the first time it is needed, and reused: no allocation per frame, nothing disposed, and
// while nothing is going on sync() costs one look at the newest event. It draws after js/chars.js has posed the hero
// (main.js calls it straight after syncEntities) and bends the arms on top of that pose, so chars.js knows nothing
// about it. No lights are added for the fire: a new light recompiles every material on screen.
import * as THREE from 'three';
import { WATER_Y } from './scenery-ground.js';
import { FISH_LOOK } from './ui-icons-food.js';
import { buildCatch } from './fish-models.js';
import { buildDish } from './dish-models.js';
import { MATERIALS, DISHES } from './items.js';

const D2R = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const CAST = { release: 0.42, land: 0.86 };          // seconds from the start of the swing: the bobber leaves the tip, and lands
const FLY = 0.62, SHOW = 1.15, AWAY = 0.28;          // a catch: out of the water, shown over the head, into the bag
const COOK_SECS = 3.6, SERVE = 1.9, HOME = 0.32;
const ROD = 2.15, JOINTS = 6, LINE_N = 18;
// arm poses, in chars.js's own terms: [forward, out, twist in, elbow, wrist] in degrees
const ARMS = {
  hold: { R: [46, 6, 16, 62, 6], L: [44, -6, 40, 74, 0], chest: 3 },
  wind: { R: [128, 18, 0, 92, -10], L: [36, 14, 20, 60, 0], chest: -14 },
  throw: { R: [74, 2, 10, 14, 14], L: [30, 10, 30, 70, 0], chest: 14 },
  reel: { R: [58, 4, 16, 84, -6], L: [56, -8, 46, 84, 0], chest: -9 },
  cheer: { R: [40, 14, 6, 60, 0], L: [164, 16, 0, 14, 0], chest: -8 },
  eat: { R: [46, 4, 46, 104, 20], L: [40, -2, 44, 92, 0], chest: 8 },
  stir: { R: [38, 2, 20, 44, 20], L: [6, 14, 0, 40, 0], chest: 16 },
};
const WEAPON_PARTS = ['p_prop_main', 'p_prop_off', 'p_prop_ranged', 'p_prop_instrument'];

export function createFishingView({ scene, G, camera, env, viewOf }) {
  const calmMq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const calm = () => !!calmMq?.matches;
  const rich = () => env.quality !== 'soft' && env.quality !== 'low';
  let clock = 0, seenT = -1, seen = null;

  // ---- parts, made on first use
  let kit = null, fire = null, meal = null;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
  const glow = (color, opacity = 0.9) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const put = (parent, geo, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; parent.add(o); return o; };
  const rings = [], drops = { n: 0, at: 0, p: [], mesh: null };
  function makeWater() {
    if (drops.mesh) return;
    const geo = new THREE.RingGeometry(0.86, 1, 40); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#eefaff', transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 3; m.visible = false; m.userData = { t: 1, life: 1, r: 1, a: 1 }; scene.add(m); rings.push(m); }
    drops.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 5), new THREE.MeshBasicMaterial({ color: '#e6f7ff', transparent: true, opacity: 0.92 }), 28);
    drops.mesh.renderOrder = 4; drops.mesh.frustumCulled = false; drops.mesh.visible = false; scene.add(drops.mesh);
    for (let i = 0; i < 28; i++) drops.p.push({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, s: 0 });
  }
  function ripple(x, z, r, life, a = 0.8) {
    let m = rings[0]; for (const q of rings) { if (!q.visible) { m = q; break; } if (q.userData.t > m.userData.t) m = q; }
    const u = m.userData; u.t = 0; u.r = r; u.life = life; u.a = a; m.position.set(x, WATER_Y + 0.02, z); m.visible = true;
  }
  function splash(x, z, power) {
    ripple(x, z, 0.75 + power * 0.7, 0.75, 0.95);
    if (calm() || env.quality === 'soft') return;
    const n = Math.round((rich() ? 9 : 5) * (0.6 + power));
    for (let i = 0; i < n; i++) {
      const p = drops.p[drops.n = (drops.n + 1) % drops.p.length], a = i * 2.4 + clock, v = (0.5 + (i * 0.37 % 1)) * power;
      p.x = x; p.y = WATER_Y + 0.05; p.z = z; p.vx = Math.cos(a) * v * 1.3; p.vz = Math.sin(a) * v * 1.3; p.vy = 1.7 + v * 2.3; p.s = 0.7 + (i * 0.61 % 1) * 0.9;
    }
    drops.mesh.visible = true;
  }
  const M4 = new THREE.Matrix4();
  function stepWater(dt) {
    let busy = false;
    for (const m of rings) if (m.visible) {
      const u = m.userData; u.t += dt / u.life;
      if (u.t >= 1) { m.visible = false; continue; }
      busy = true; const k = 0.12 + u.r * (1 - (1 - u.t) * (1 - u.t)); m.scale.set(k, 1, k); m.material.opacity = u.a * (1 - u.t);
    }
    if (drops.mesh?.visible) {
      let any = false;
      for (let i = 0; i < drops.p.length; i++) {
        const p = drops.p[i];
        if (p.y > WATER_Y - 0.05) { any = true; p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
        const s = p.y > WATER_Y - 0.05 ? p.s : 0; M4.makeScale(s, s, s); M4.setPosition(p.x, p.y, p.z); drops.mesh.setMatrixAt(i, M4);
      }
      drops.mesh.instanceMatrix.needsUpdate = true; drops.mesh.visible = any; busy ||= any;
    }
    return busy;
  }

  function makeKit() {
    if (kit) return kit;
    makeWater();
    // the rod: a mop handle with ambitions. Six joints, each the parent of the next, so it bends without new geometry.
    const wood = std('#d99a4e', { roughness: 0.6 }), grip = std('#c8322a', { roughness: 0.6 }), metal = std('#c4ccd6', { metalness: 0.6, roughness: 0.35 }), dark = std('#2b2a30');
    const rod = new THREE.Group(); rod.name = 'fishing_rod'; rod.visible = false; scene.add(rod);
    const joints = [], len = ROD / JOINTS;
    let parent = rod;
    for (let i = 0; i < JOINTS; i++) {
      const j = new THREE.Group(); j.position.y = i ? len : -0.12; parent.add(j); joints.push(j); parent = j;
      const r0 = 0.044 - 0.0052 * i, r1 = 0.044 - 0.0052 * (i + 1);
      const c = put(j, new THREE.CylinderGeometry(r1, r0, len, 8), wood, 0, len / 2, 0); c.castShadow = i < 4;
      if (i) put(j, new THREE.TorusGeometry(0.04 - 0.003 * i, 0.011, 5, 10), metal, 0, 0, 0.03, false);
    }
    put(joints[0], new THREE.CylinderGeometry(0.052, 0.056, 0.34, 10), grip, 0, 0.1, 0);
    put(joints[0], new THREE.SphereGeometry(0.06, 10, 8), dark, 0, -0.08, 0);
    const reel = new THREE.Group(); reel.position.set(0, 0.36, 0.09); joints[0].add(reel);
    const drum = put(reel, new THREE.CylinderGeometry(0.085, 0.085, 0.09, 14), metal); drum.rotation.z = Math.PI / 2;
    const crank = new THREE.Group(); crank.position.x = -0.07; reel.add(crank);
    put(crank, new THREE.BoxGeometry(0.02, 0.15, 0.025), dark, 0, 0.05, 0, false); put(crank, new THREE.SphereGeometry(0.032, 8, 6), grip, -0.03, 0.12, 0, false);
    const tip = new THREE.Object3D(); tip.position.y = len; joints[JOINTS - 1].add(tip);
    // the line: a camera-facing ribbon about a pixel and a half wide at any zoom (a GL line is always one)
    const lg = new THREE.BufferGeometry(), lp = new Float32Array((LINE_N + 1) * 6), idx = [];
    for (let i = 0; i < LINE_N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setIndex(idx);
    const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: '#fbfdff', transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }));
    line.frustumCulled = false; line.renderOrder = 4; line.visible = false; scene.add(line);
    // the bobber, a size or two up so it reads from the default zoom
    const bob = new THREE.Group(); bob.visible = false; scene.add(bob);
    const red = std('#e8281e', { roughness: 0.35, emissive: '#5a0804' }), white = std('#ffffff', { roughness: 0.4, emissive: '#3a3a38' });
    put(bob, new THREE.SphereGeometry(0.17, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), red);
    put(bob, new THREE.SphereGeometry(0.17, 18, 9, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
    put(bob, new THREE.CylinderGeometry(0.173, 0.173, 0.03, 18), dark); put(bob, new THREE.CylinderGeometry(0.02, 0.026, 0.16, 6), dark, 0, 0.23, 0);
    const eye = new THREE.Object3D(); eye.position.y = 0.3; bob.add(eye);
    return kit = { rod, joints, reel: crank, tip, line, lp, bob, eye, fish: makeFish() };
  }
  // The real thing: js/fish-models.js sculpts what was caught, js/dish-models.js what was cooked. The last few are kept.
  const models = new Map();
  function model(id) {
    let m = models.get(id); if (m) { models.delete(id); models.set(id, m); return m; }
    const o = id.startsWith('dish_') ? buildDish(id) : buildCatch(id); m = new THREE.Group(); m.add(o); m.visible = false; m.userData.size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    m.traverse(q => { if (q.isMesh) q.castShadow = true; }); models.set(id, m);
    if (models.size > 6) { const [k, old] = models.entries().next().value; models.delete(k); old.removeFromParent(); old.traverse(q => { if (!q.isMesh) return; q.geometry.dispose(); for (const t of ['map', 'bumpMap', 'emissiveMap']) q.material[t]?.dispose(); q.material.dispose(); }); }
    return m;
  }
  // a trophy's glory: a soft glow with rays in it
  function raysTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128);
    for (let i = 0; i < 14; i++) { x.save(); x.rotate(i / 14 * Math.PI * 2); const L = i % 2 ? 122 : 92, q = x.createLinearGradient(0, 0, L, 0); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.beginPath(); x.moveTo(0, 0); x.lineTo(L, -13); x.lineTo(L, 13); x.fill(); x.restore(); }
    const gr = x.createRadialGradient(0, 0, 0, 0, 0, 100); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(0.5, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(-128, -128, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  function makeFish() {
    const g = new THREE.Group(), live = new THREE.Group(); g.visible = false; g.add(live); scene.add(g);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTex(), color: '#ffce4a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.renderOrder = -1; halo.visible = false; g.add(halo);
    return { g, live, halo };
  }
  function paintFish(id) {
    const f = kit.fish, k = FISH_LOOK[id] ? id : 'fish_drainpipe_minnow', l = FISH_LOOK[k], m = model(k);
    f.live.clear(); f.live.add(m); m.visible = true; f.halo.visible = l.cls === 'trophy';
    const want = { junk: 0.95, river: 1.2, lake: 1.3, prize: 1.45, trophy: 1.7 }[l.cls] || 1, big = Math.max(m.userData.size.x, m.userData.size.y);
    m.scale.setScalar(want / big); f.halo.scale.setScalar(want * 1.75); return 1;
  }

  // ---- the hero's arms. Angles are chars.js's (its arm() helper), written over the pose it just set, eased by `w`.
  const A = { R: new Float32Array(5), L: new Float32Array(5), chest: 0 }, eul = new THREE.Euler(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  let armW = 0, bonesOf = null, B = null;
  const BN = ['upperarm_', 'forearm_', 'hand_'];
  function bones(char) {
    if (bonesOf === char) return B;
    bonesOf = char; B = {};
    for (const s of ['R', 'L']) for (const n of BN) { const i = char.bones.findIndex(b => b?.name === n + s); B[n + s] = i < 0 ? null : { b: char.bones[i], rest: char.rest[i] }; }
    B.chest = char.inst.getObjectByName('chest'); A.R.fill(0); A.L.fill(0); armW = 0;
    return B;
  }
  function pose(char, p, dt, k = 14) { const e = armW < 0.05 ? 1 : 1 - Math.exp(-dt * k); for (const s of ['R', 'L']) for (let i = 0; i < 5; i++) A[s][i] += (p[s][i] - A[s][i]) * e; A.chest += (p.chest - A.chest) * e; }
  function bend(o, x, y, z) { if (!o) return; eul.set(x * D2R, y * D2R, z * D2R); q1.copy(o.rest).multiply(q2.setFromEuler(eul)); o.b.quaternion.slerp(q1, armW); }
  let posing = true;                                                   // false on a frame with no time in it: chars.js leaves the last pose standing, ours with it
  function writeArms(char, both) {
    if (!posing) return;
    const b = bones(char);
    for (const s of both ? ['R', 'L'] : ['R']) { const a = A[s], m = s === 'L' ? -1 : 1; bend(b['upperarm_' + s], -a[0], a[1] * m, a[2] * m); bend(b['forearm_' + s], -a[3], 0, 0); bend(b['hand_' + s], -a[4], 0, 0); }
    if (b.chest) { eul.set(A.chest * armW * D2R, 0, 0); b.chest.quaternion.multiply(q2.setFromEuler(eul)); }
  }
  // Both hands are busy: put the weapons away, and give them back exactly as dress() left them.
  let stowed = null;
  function stow(char) {
    if (stowed && stowed !== char) unstow();
    stowed = char;
    for (const p of WEAPON_PARTS) for (const m of char.parts?.[p] || []) m.visible = false;
    for (const k in char.kitOn) char.kitOn[k].node.visible = false;
  }
  function unstow() {
    const c = stowed; stowed = null; if (!c) return;
    for (const p of WEAPON_PARTS) for (const m of c.parts?.[p] || []) m.visible = !!c.partVis[p];
    for (const k in c.kitOn) c.kitOn[k].node.visible = true;
  }

  // ---- fishing
  const S = { on: false, startedAt: -1, castAt: -9, landed: false, bitAt: -9, wasBite: false, x: 0, z: 0, rip: 0, catchAt: -9, size: 1, from: new THREE.Vector3(), homeAt: -9, handY: 0 };
  const hand = new THREE.Vector3(), dirH = new THREE.Vector3(), dir = new THREE.Vector3(), ax = new THREE.Vector3(), az = new THREE.Vector3(), tip = new THREE.Vector3(), end = new THREE.Vector3(), mid = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t3 = new THREE.Vector3(), cam = new THREE.Vector3(), m4 = new THREE.Matrix4();
  let bendNow = 0, pitchNow = 55;
  const boneAt = (char, name, out) => { const o = bones(char)[name]?.b; if (!o) return false; o.updateWorldMatrix(true, false); out.setFromMatrixPosition(o.matrixWorld); return true; };
  function drawLine(sag) {
    const P = kit.lp, flat = camera.isOrthographicCamera, one = flat ? 0.8 * viewOf() / Math.max(200, innerHeight) : 1.6 * Math.tan(camera.fov * Math.PI / 360) / Math.max(200, innerHeight);     // half of 1.6 pixels, in metres (through a lens: at one metre)
    camera.getWorldDirection(cam);
    mid.copy(tip).add(end).multiplyScalar(0.5); mid.y -= sag;
    for (let i = 0; i <= LINE_N; i++) {
      const t = i / LINE_N, u = 1 - t;
      a.set(0, 0, 0).addScaledVector(tip, u * u).addScaledVector(mid, 2 * u * t).addScaledVector(end, t * t);
      b.set(0, 0, 0).addScaledVector(tip, -2 * u).addScaledVector(mid, 2 * (u - t)).addScaledVector(end, 2 * t);     // tangent
      if (!flat) cam.copy(a).sub(camera.position);
      t3.crossVectors(b, cam).normalize().multiplyScalar(Math.max(flat ? 0.006 : 0.003, one * (flat ? 1 : cam.length())));
      const o = i * 6; P[o] = a.x + t3.x; P[o + 1] = a.y + t3.y; P[o + 2] = a.z + t3.z; P[o + 3] = a.x - t3.x; P[o + 4] = a.y - t3.y; P[o + 5] = a.z - t3.z;
    }
    kit.line.geometry.attributes.position.needsUpdate = true; kit.line.visible = true;
  }
  function onFx(ev, hero) {
    if (ev.type === 'fish') {
      if (ev.phase === 'cast') startCast(ev.x, ev.z);
      else if (ev.phase === 'catch') {
        makeKit(); const id = typeof ev.item === 'string' ? ev.item : ev.item?.id;
        S.size = paintFish(MATERIALS[id] ? id : null); S.catchAt = clock; S.from.set(ev.x ?? S.x, WATER_Y, ev.z ?? S.z); S.homeAt = clock; splash(S.from.x, S.from.z, 1.1);
      } else if (ev.phase === 'miss' || ev.phase === 'cancel') { if (S.on || S.castAt > -9) S.homeAt = clock; }
    } else if (ev.type === 'cook' && G.mode !== 'shop' && G.mode !== 'visit') lightFire(ev, hero);
  }
  function startCast(x, z) { makeKit(); S.castAt = clock; S.landed = false; S.wasBite = false; S.catchAt = -9; S.homeAt = -9; if (x != null) { S.x = x; S.z = z; } }

  function syncRod(heroObj, char, dt) {
    const F = G.fishing;
    if (F) {
      if (!S.on || F.startedAt !== S.startedAt) { S.on = true; S.startedAt = F.startedAt; if (clock - S.castAt > 0.3) startCast(F.x, F.z); }
      S.x = F.x; S.z = F.z;
    } else if (S.on) { S.on = false; if (S.homeAt < S.castAt) S.homeAt = clock; }
    const caught = clock - S.catchAt, show = caught < FLY + SHOW + AWAY, home = clock - S.homeAt, homing = home < HOME;
    if (!F && !show && !homing) { if (kit) { kit.rod.visible = kit.line.visible = kit.bob.visible = kit.fish.g.visible = false; } return false; }
    const k = makeKit(), T = clock - S.castAt, biting = F?.phase === 'bite', reeling = F?.phase === 'reel' || homing || (show && caught < FLY);
    // the way the rod points: from the hero to the bobber, or straight ahead when they are the same place
    dirH.set(S.x - heroObj.position.x, 0, S.z - heroObj.position.z); if (dirH.lengthSq() < 0.04) dirH.set(Math.sin(heroObj.rotation.y), 0, Math.cos(heroObj.rotation.y)); dirH.normalize();
    const casting = F && T < 1.05;
    pose(char, casting ? (T < 0.3 ? ARMS.wind : ARMS.throw) : show && caught > FLY * 0.6 ? ARMS.cheer : reeling || biting ? ARMS.reel : ARMS.hold, dt, casting ? 20 : 12);
    if (reeling && !calm()) { A.L[3] += Math.sin(clock * 22) * 5; A.L[0] += Math.cos(clock * 22) * 4; }
    armW = Math.min(1, armW + dt * 7); writeArms(char, true); stow(char);
    // the rod in the fist
    const want = casting ? (T < 0.3 ? 128 : 26) : biting ? 40 + (calm() ? 0 : Math.sin(clock * 38) * 3) : show && caught > FLY * 0.6 ? 6 : reeling ? 74 : 50 + Math.sin(clock * 1.3) * 1.2;      // down, out of the catch's way
    pitchNow += (want - pitchNow) * (1 - Math.exp(-dt * (casting ? 17 : 11)));
    const bendWant = casting ? (T < 0.3 ? -9 : T < 0.5 ? 13 : 3) : biting ? 13 + (calm() ? 0 : Math.sin(clock * 38) * 2) : reeling ? 12 : 3.2;
    bendNow += (bendWant - bendNow) * (1 - Math.exp(-dt * 14));
    if (!boneAt(char, 'hand_R', hand)) return false;
    dir.copy(dirH).multiplyScalar(Math.cos(pitchNow * D2R)).addScaledVector(UP, Math.sin(pitchNow * D2R));
    ax.crossVectors(UP, dirH); az.crossVectors(ax, dir); m4.makeBasis(ax, dir, az);
    k.rod.quaternion.setFromRotationMatrix(m4); k.rod.position.copy(hand).addScaledVector(UP, -0.03); k.rod.visible = true;
    for (let i = 1; i < JOINTS; i++) k.joints[i].rotation.x = bendNow * D2R * (0.5 + i * 0.22);
    if (reeling) k.reel.rotation.x -= dt * 16;
    k.rod.updateWorldMatrix(true, true); tip.setFromMatrixPosition(k.tip.matrixWorld);
    // the bobber: in the air, on the water, or on its way home
    const bob = k.bob; let sag = 0.75; bob.rotation.set(0, 0, 0); bob.visible = true;
    if (homing || (show && !F)) {
      const h = clamp(home / HOME, 0, 1); end.set(S.x, WATER_Y, S.z).lerp(tip, h); end.y += Math.sin(h * Math.PI) * 0.7; sag = 0.05;
      bob.position.copy(end).addScaledVector(UP, -0.3); if (h >= 1) { bob.position.copy(tip).addScaledVector(UP, -0.55); end.copy(tip).addScaledVector(UP, -0.25); sag = 0; }
    } else if (T < CAST.land) {
      const h = clamp((T - CAST.release) / (CAST.land - CAST.release), 0, 1);
      if (h <= 0) { bob.position.copy(tip).addScaledVector(UP, -0.5); sag = 0; } else { bob.position.set(S.x, WATER_Y, S.z); bob.position.x = tip.x + (S.x - tip.x) * h; bob.position.z = tip.z + (S.z - tip.z) * h; bob.position.y = tip.y + (WATER_Y - tip.y) * h * h + Math.sin(h * Math.PI) * 0.6; sag = -0.25 * (1 - h); }
      end.copy(bob.position).addScaledVector(UP, 0.3);
    } else {
      if (!S.landed) { S.landed = true; S.rip = clock; splash(S.x, S.z, 0.55); }
      let y = WATER_Y + 0.075 + Math.sin(clock * 2.3) * 0.03;
      if (biting) {
        if (!S.wasBite) { S.wasBite = true; S.bitAt = clock; splash(S.x, S.z, 1); S.rip = clock; }
        const d = clock - S.bitAt; y = WATER_Y - 0.17 + (calm() ? 0 : Math.abs(Math.sin(d * 13)) * 0.13 * (0.5 + 0.5 * Math.sin(d * 4.1)));
        bob.rotation.z = calm() ? 0.3 : Math.sin(clock * 21) * 0.5; if (clock - S.rip > 0.32) { S.rip = clock; ripple(S.x, S.z, 1.15, 0.8, 0.95); if (!calm() && ((d * 10) | 0) % 2) splash(S.x, S.z, 0.4); }
        sag = 0.06;
      } else {
        S.wasBite = false; bob.rotation.z = Math.sin(clock * 1.7) * 0.14; bob.rotation.x = Math.cos(clock * 1.35) * 0.12;
        if (clock - S.rip > 1.9) { S.rip = clock; ripple(S.x, S.z, 0.62, 1.7, 0.5); }
        if (F?.phase === 'reel') { sag = 0.02; if (clock - S.rip > 0.28) { S.rip = clock; ripple(S.x, S.z, 0.8, 0.7, 0.8); } }
      }
      bob.position.set(S.x, y, S.z); bob.updateMatrixWorld(true); end.setFromMatrixPosition(k.eye.matrixWorld);
    }
    drawLine(sag);
    // the catch
    const f = k.fish.g; f.visible = show;
    if (show) {
      const top = heroObj.position.y + (char.height?.() || 1.9) + 0.55, t = clamp(caught / FLY, 0, 1), out = sstep(0, AWAY, caught - FLY - SHOW);
      const hx = heroObj.position.x, hz = heroObj.position.z;
      f.position.set(S.from.x + (hx - S.from.x) * t, S.from.y + (top - S.from.y) * t + Math.sin(t * Math.PI) * 1.25, S.from.z + (hz - S.from.z) * t);
      if (t >= 1) f.position.y = top + (calm() ? 0 : Math.abs(Math.sin((caught - FLY) * 5)) * 0.1) - out * 1.3;
      f.rotation.set(0, Math.PI / 4, calm() ? 0 : t < 1 ? -t * Math.PI * 4 : Math.sin(clock * 9) * 0.16);
      f.scale.setScalar(S.size * (0.6 + 0.4 * t) * (1 - out * 0.9));
      k.fish.live.rotation.y = calm() ? 0 : Math.sin(clock * 24) * 0.14;      // still wriggling
      k.fish.halo.material.rotation = calm() ? 0 : clock * 0.5; k.fish.halo.material.opacity = calm() ? 0.7 : 0.7 + 0.2 * Math.sin(clock * 5);
      if (caught - dt < 0.02) S.rip = clock;
    }
    return true;
  }

  // ---- the camp fire
  const puffTex = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  let puffMap = null;
  const makeSteam = (parent, n, y) => { puffMap ||= puffTex(); const out = []; for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, color: '#fff', transparent: true, opacity: 0, depthWrite: false })); s.renderOrder = 5; parent.add(s); out.push(s); s.userData.y = y; } return out; };
  const stepSteam = (list, size, rise, a) => { for (let i = 0; i < list.length; i++) { const s = list[i], t = (clock * 0.62 + i / list.length) % 1; s.position.set(Math.sin(i * 2.1 + t * 3) * 0.09, s.userData.y + t * rise, Math.cos(i * 1.7 + t * 2) * 0.05); s.scale.setScalar(size * (0.5 + t)); s.material.opacity = a * Math.sin(t * Math.PI); } };
  const place = () => G.mode + '|' + (G.zone?.id || '');
  function lightFire(ev, hero) {
    if (!fire) {
      const g = new THREE.Group(); g.visible = false; scene.add(g);
      const bark = std('#5e3d22'), stone = std('#8a8680', { roughness: 0.95 }), iron = std('#2e2f36', { metalness: 0.5, roughness: 0.45 });
      for (let i = 0; i < 3; i++) { const l = put(g, new THREE.CylinderGeometry(0.055, 0.065, 0.6, 7), bark, 0, 0.08 + i * 0.015, 0); l.rotation.set(Math.PI / 2, 0, i * Math.PI / 3 + 0.2, 'YXZ'); l.rotation.set(0, i * Math.PI / 3, Math.PI / 2, 'YXZ'); }
      for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, r = put(g, new THREE.DodecahedronGeometry(0.085 + (i % 3) * 0.015), stone, Math.cos(an) * 0.4, 0.05, Math.sin(an) * 0.4); r.rotation.set(i, i * 2, 0); }
      const flames = []; for (const [c, r, h, x, z] of [['#ff6a14', 0.15, 0.4, 0, 0], ['#ffa024', 0.1, 0.34, 0.1, 0.06], ['#ffa024', 0.1, 0.32, -0.1, 0.02], ['#ffe27a', 0.07, 0.24, 0.02, 0.1]]) { const geo = new THREE.ConeGeometry(r, h, 8); geo.translate(0, h / 2, 0); const m = put(g, geo, glow(c, 0.85), x, 0.09, z, false); m.renderOrder = 4; flames.push(m); }
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), glow('#ff9a3a', 0.3)); disc.material.map = puffMap ||= puffTex(); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; disc.renderOrder = 3; g.add(disc);
      const pan = new THREE.Group(); pan.position.set(0, 0.5, 0); g.add(pan);
      put(pan, new THREE.CylinderGeometry(0.27, 0.22, 0.09, 18, 1, false), iron); put(pan, new THREE.CylinderGeometry(0.235, 0.235, 0.01, 18), std('#7a4a22', { roughness: 0.3 }), 0, 0.047, 0, false);
      const hnd = put(pan, new THREE.CylinderGeometry(0.022, 0.028, 0.46, 8), iron, -0.45, 0.05, 0); hnd.rotation.z = Math.PI / 2 - 0.15;
      for (const s of [[-0.09, 0, 0.6], [0.08, 0.06, -0.4], [0.04, -0.1, 1.2]]) { const c = put(pan, new THREE.SphereGeometry(0.06, 8, 6), std('#e8b060', { roughness: 0.5 }), s[0], 0.06, s[1], false); c.scale.set(1.5, 0.55, 0.8); c.rotation.y = s[2]; }
      const plate = new THREE.Group(); g.add(plate);
      fire = { g, flames, disc, pan, plate, steam: makeSteam(g, 5, 0.62), until: -9, at: -9 };
    }
    const id = typeof ev.item === 'string' ? ev.item : ev.item?.id; fire.plate.clear(); fire.dish = DISHES[id] && !ev.simmer ? id : null; fire.where = place();
    // in front of the hero as the camera sees him, a little to his side: never behind his legs, and out of the bobber's way
    if (clock > fire.until) { const x = ev.x ?? hero.position.x, z = ev.z ?? hero.position.z; fire.g.position.set(x + 0.95, Math.max(0, env.heightAt?.(x + 0.95, z + 0.2) || 0), z + 0.2); fire.at = clock; }
    fire.until = clock + COOK_SECS;
  }
  function syncFire(heroObj, char, dt, free) {
    if (!fire) return false;
    const left = fire.until - clock; if (left > 0 && fire.where !== place()) fire.until = clock; fire.g.visible = left > 0 && fire.where === place();
    if (left <= 0) return false;
    const k = Math.min(1, (clock - fire.at) * 5, left * 3.5); fire.g.scale.setScalar(0.3 + 0.7 * k);
    fire.flames.forEach((f, i) => { const s = calm() ? 1 : 0.85 + 0.28 * Math.sin(clock * (13 + i * 3.1) + i * 2); f.scale.set(1, s, 1); f.rotation.z = calm() ? 0 : Math.sin(clock * 7 + i) * 0.12; });
    fire.disc.material.opacity = 0.42 + (calm() ? 0 : 0.07 * Math.sin(clock * 17));
    fire.pan.rotation.z = calm() ? 0 : Math.sin(clock * 9) * 0.05; fire.pan.position.y = 0.5 + (calm() ? 0 : Math.max(0, Math.sin(clock * 4.5)) * 0.03);
    const up = sstep(SERVE, SERVE + 0.35, COOK_SECS - left);
    if (fire.dish && up > 0 && G.eating?.id !== fire.dish) {      // there is one model of each dish: the hand has it first
      if (!fire.plate.children.length) { const m = model(fire.dish); m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(0.95 / Math.max(m.userData.size.x, m.userData.size.z)); fire.plate.add(m); }
      fire.plate.visible = true; fire.plate.position.set(0, 0.55 + up * 0.75, 0); fire.plate.scale.setScalar(0.3 + 0.7 * up); fire.plate.rotation.set(0.22, calm() ? 0.5 : 0.5 + (COOK_SECS - left - SERVE) * 0.8, 0);
    } else fire.plate.visible = false;
    stepSteam(fire.steam, 0.3, 0.85 + up * 0.6, rich() ? 0.55 : 0.35);
    if (free && !G.hero.moving && char) { pose(char, ARMS.stir, dt, 10); if (!calm()) { A.R[0] += Math.sin(clock * 7) * 2; A.R[2] += Math.cos(clock * 7) * 4; } armW = Math.min(1, armW + dt * 6); writeArms(char, false); stow(char); return true; }
    return false;
  }

  // ---- a meal in the hand
  function syncMeal(heroObj, char, dt) {
    if (!G.eating || !char) { if (meal) { meal.g.visible = meal.spoon.visible = false; meal.id = null; } return false; }
    if (!meal) {
      const g = new THREE.Group(); scene.add(g);
      const spoon = new THREE.Group(); scene.add(spoon); const tin = std('#d8dee8', { metalness: 0.6, roughness: 0.3 });
      put(spoon, new THREE.CylinderGeometry(0.013, 0.013, 0.26, 6), tin, 0, 0.08, 0, false); const bw = put(spoon, new THREE.SphereGeometry(0.05, 8, 6), tin, 0, 0.23, 0, false); bw.scale.set(0.75, 1, 0.35);
      meal = { g, spoon, steam: makeSteam(g, 4, 0.2) };
    }
    if (meal.id !== G.eating.id || meal.dish.parent !== meal.g) { meal.id = G.eating.id; if (meal.dish) meal.g.remove(meal.dish); const m = meal.dish = model(DISHES[meal.id] ? meal.id : 'dish_cellar_carp_stew'); m.visible = true; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(0.78 / Math.max(m.userData.size.x, m.userData.size.z)); meal.g.add(m); }
    const bite = calm() ? 0 : sstep(0.35, 0.95, Math.sin(clock * 4.2) * 0.5 + 0.5);
    pose(char, ARMS.eat, dt, 12); armW = Math.min(1, armW + dt * 6);
    const el = A.R[3], fw = A.R[0]; A.R[3] = el + bite * 34; A.R[0] = fw + bite * 22; writeArms(char, true); A.R[3] = el; A.R[0] = fw; stow(char);
    if (boneAt(char, 'hand_L', a) && boneAt(char, 'hand_R', b)) {
      const ry = heroObj.rotation.y; meal.g.position.set(a.x + Math.sin(ry) * 0.3, a.y + 0.03, a.z + Math.cos(ry) * 0.3); meal.g.rotation.y = ry; meal.g.visible = true;
      meal.spoon.position.copy(b); meal.spoon.rotation.set(0, ry, 0.5 + bite * 0.7); meal.spoon.visible = true;
    }
    stepSteam(meal.steam, 0.2, 0.5, 0.5);
    return true;
  }

  // Once a frame, after the characters are posed. heroObj: the hero's group (or null). dt: seconds.
  let wasBusy = false;
  function sync(heroObj, dt) {
    clock += dt; posing = dt > 0;
    const fx = G.fx, newest = fx?.length ? fx[fx.length - 1] : null, last = newest ? newest.t : -1;
    if (last < seenT - 0.5) { seenT = -1; seen = null; }                                 // a new game: its clock started again
    if (newest && newest !== seen) {                                     // by the event, not its time: two can share a tick
      let i = fx.length; while (i > 0 && fx[i - 1] !== seen && fx[i - 1].t >= seenT) i--;
      if (heroObj) for (; i < fx.length; i++) if (fx[i].type === 'fish' || fx[i].type === 'cook') onFx(fx[i], heroObj);
      seenT = last; seen = newest;
    }
    if (!wasBusy && !G.fishing && !G.eating && !(fire && clock < fire.until) && clock - S.catchAt > 3 && clock - S.castAt > 3) return;
    const char = heroObj?.userData.char, ok = char && char.bones && G.hero?.alive !== false;
    const water = stepWater(dt);
    let hands = false;
    if (ok) { hands = syncRod(heroObj, char, dt); if (!hands) hands = syncMeal(heroObj, char, dt); else if (meal) syncMeal(heroObj, null, dt); }
    else hide();
    const stir = syncFire(heroObj, ok ? char : null, dt, !hands);
    if (!hands && !stir) { armW = 0; if (stowed) unstow(); }
    wasBusy = hands || stir || water || !!(fire && clock < fire.until);
  }
  function hide() { if (kit) { kit.rod.visible = kit.line.visible = kit.bob.visible = kit.fish.g.visible = false; } if (meal) meal.g.visible = meal.spoon.visible = false; S.on = false; S.catchAt = S.homeAt = S.castAt = -9; }
  return {
    sync,
    // where the bobber is, for the 'Reel in!' prompt over it (null when it is not on the water)
    bobber(out) { return kit?.bob.visible && G.fishing && S.landed ? out.set(S.x, WATER_Y, S.z) : null; },
    stats: () => ({ built: !!kit, fire: !!fire, meal: !!meal, stowed: !!stowed, rod: !!kit?.rod.visible, busy: wasBusy, clock }),
  };
}
