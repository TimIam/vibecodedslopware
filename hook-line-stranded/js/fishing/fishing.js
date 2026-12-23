// Fishing, start to finish: aim and charge, the cast, the wait, nibble and bite, the fight, the landing.
// The numbers of the fight are in fishingFight.js; the visible fish and hotspots in fishingShoal.js; the line in line.js.
import * as THREE from 'three';
import { rollCatch, makeFish } from '../core/catch.js';
import { FISH_BY_ID, JUNK_BY_ID } from '../data/fish.js';
import { clamp, damp, lerp, smooth } from '../core/util.js';
import { createFish, specOf } from '../fish/fish.js';
import { preloadGearTextures } from './gearModels-mats.js';
import { createJunk } from '../fish/junk.js';
import { createRod, createLure } from './gearModels.js';
import { createLine, createArc } from './line.js';
import { createDrops } from './fishingDrops.js';
import { createShoal, mouthPoint } from './fishingShoal.js';
import { createFight } from './fishingFight.js';

export const TUNE = {
  chargeTime: 1.05, minCast: 4, gravity: 7,
  wait: [3.6, 8.5], hotspotWait: 0.5, biteWindow: 1.15, bigBiteWindow: 0.95, perfect: 0.38,
  revealTime: 1.25, baitDepth: 0.5,
};
const rand = (a, b) => lerp(a, b, Math.random());

export function createFishing(ctx) {
  const hud = { state: 'idle', power: 0, tension: 0, stamina: 1, distance: 0, hint: '', fishDir: 0, jumping: false, reelSpeed: 0, runSpeed: 0, slack: 0, danger: 0, salvage: false, perfect: false };
  const { events, input, camera } = ctx, L1 = ctx.LAYER_NOREFLECT;
  const line = createLine(ctx), arc = createArc(ctx), drops = createDrops(ctx), shoal = createShoal(ctx);
  const V = () => new THREE.Vector3();
  const tip = V(), lure = V(), lureV = V(), lureP = V(), target = V(), mouth = V(), a = V(), b = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler();

  // ---- state ----------------------------------------------------------------------------------------------------
  let st = 'idle', stT = 0, power = 0, chargeT = 0, castYaw = 0, flightT = 0, flightLen = 1, castHot = null, info = null;
  let next = null, waitT = 0, suitor = null, nibbles = 0, nibbleT = 0, dip = 0, dipV = 0, biteT = 0, twitchCd = 0;
  let fight = null, hooked = null, junkObj = null, held = null, heldIn = null, caught = null, reveal = 0, revealed = false, leaving = null, wakeT = 0, pre = null;
  let haul = null, msg = '', msgT = 0, bobY = 0, bobV = 0, jumpWet = true, fovKick = 0, fovBase = 0, shake = 0, spinYaw = 0, spinPitch = 0, spinV = 0, spool = 0, lookT = 0;
  const targets = new Map(), ghosts = [];

  const root = new THREE.Group(); root.name = 'rod-rig'; camera.add(root); if (!camera.parent) ctx.scene.add(camera);
  // a soft fill that only comes up for the catch, so a fish is never held up as a silhouette
  const fill = new THREE.PointLight(0xfff2e0, 0, 9, 1.6); let fillD = 1; camera.add(fill);
  let rod = null, rodKey = '', lureM = null, lureKey = '';
  let painted = false; // the gear textures are painted in a worker; the rod is made once they are in
  const painting = preloadGearTextures().then(() => { painted = true; }); ctx.pending?.add(painting);
  const pose = { p: 0.35, y: 0.1, r: 0, x: 0.3, h: -0.36, z: -0.5, vp: 0, vy: 0, vr: 0, vx: 0, vh: 0, vz: 0, bend: 0, bendV: 0, dir: 0 };
  const onLayer = o => o.traverse(c => c.layers.set(L1));

  function gearUp() {
    const e = ctx.state.data.equipped, rk = e.rod + '/' + e.reel;
    if (rk !== rodKey) {
      if (rod) { root.remove(rod.object); rod.dispose?.(); }
      rod = createRod(e.rod, e.reel); rodKey = rk; onLayer(rod.object); root.add(rod.object);
      rod.object.position.set(0.02, 0.06, -0.07); // brings both hands and the reel into frame, clear of the tension bar
    }
    if (e.bait !== lureKey) {
      if (lureM) { ctx.scene.remove(lureM.object); lureM.dispose?.(); }
      lureM = createLure(e.bait); lureKey = e.bait; onLayer(lureM.object); ctx.scene.add(lureM.object);
    }
  }
  const say = (text, t = 1.6) => { msg = text; msgT = t; };
  function set(s) { if (st === s) return; st = s; stT = 0; const h = { reelin: 'idle', lost: 'idle', haul: 'fight' }[s] || s; if (h !== hud.state) { hud.state = h; events.emit('fishing:state', { state: h }); } }
  const seaInfo = () => { const i = typeof ctx.sea?.catchInfo === 'function' ? ctx.sea.catchInfo() : null; return i && typeof i === 'object' ? i : null; };
  const travelling = () => !!ctx.sea?.voyage && typeof ctx.sea.voyage !== 'function';
  const dirOf = (yaw, out) => out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  const me = () => ctx.player.pos;
  const flat = p => Math.hypot(p.x - me().x, p.z - me().z);
  const surf = (x, z) => ctx.water.heightAt(x, z);

  // the nearest fishable water to a cast of length d along the view
  function aim(d, max, out) {
    dirOf(ctx.player.yaw, a);
    for (let i = 0; i < 40; i++) {
      const k = d + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.6; if (k < 3 || k > max + 0.1) continue;
      const x = me().x + a.x * k, z = me().z + a.z * k;
      if (shoal.openWater(x, z, 0.45)) { out.set(x, surf(x, z), z); return true; }
    }
    return false;
  }

  // ---- transitions ----------------------------------------------------------------------------------------------
  function dropPre() { if (pre) { ctx.scene.remove(pre.object); pre.dispose?.(); pre = null; } }
  // Shaders only compile when something is really drawn, so new close-up models are shown for a few frames as a speck
  // in front of the camera while nothing is happening. One hero fish is kept for good so its programs stay loaded.
  const specks = []; let keeper = null, keeperDue = false;
  function speck(object) { specks.push({ object, s: object.scale.clone(), n: 3 }); object.scale.multiplyScalar(0.0006); }
  function unspeck(i) { const k = specks.splice(i, 1)[0]; k.object.scale.copy(k.s); k.object.position.set(0, -60, 0); }
  function showSpecks() {
    for (let i = specks.length - 1; i >= 0; i--) { const k = specks[i]; if (k.n-- <= 0) unspeck(i); else k.object.position.set(0, 0, -1.2).applyQuaternion(camera.quaternion).add(camera.position); }
    if (keeper && !specks.some(k => k.object === keeper.object)) keeper.object.visible = false;
  }
  // compile a new model's shaders (for the HDR target the game draws into) before it is first drawn
  let hdr = null;
  function compile(object) {
    const R = ctx.renderer, was = R.getRenderTarget(); hdr ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    R.setRenderTarget(hdr); try { return R.compileAsync(object, camera, ctx.scene); } finally { R.setRenderTarget(was); }
  }
  function keepWarm() {
    keeperDue = false;
    try {
      if (!keeper) { // the fish worker builds it; nothing is drawn until it has arrived and its shaders are ready
        const id = Object.values(FISH_BY_ID).find(f => f.island === ctx.world.current?.id)?.id || 'sardine', k = keeper = createFish(id, { length: 0.3, hi: true, prio: 0.5 }); // after anything the loading screen waits for
        k.object.visible = false; ctx.scene.add(k.object); k.ready.then(async () => { onLayer(k.object); await compile(k.object); k.warm = true; keeperDue = true; }).catch(e => console.error('[fishing] keeper', e));
      }
      if (!keeper.warm) return;
      if (!keeper.object.visible || !specks.length) { keeper.object.visible = true; speck(keeper.object); }
    } catch (e) { console.error('[fishing] keeper', e); }
  }
  function dropFish() {
    suitor?.dispose(); suitor = null; hooked?.dispose(); hooked = null;
    if (junkObj) { ctx.scene.remove(junkObj.object); junkObj.dispose?.(); junkObj = null; }
    if (held) { ctx.scene.remove(held.object); held.stand?.drop(); held.dispose?.(); held = null; }
    dropPre(); fight = null; caught = null; leaving = null; haul = null; next = null;
  }
  function toWalk() { set('idle'); hud.power = hud.tension = hud.reelSpeed = hud.runSpeed = hud.fishDir = hud.slack = hud.danger = 0; hud.stamina = 1; hud.jumping = hud.salvage = hud.perfect = false; line.visible = false; lureP.copy(lure); }
  function cancel() {
    const was = st; dropFish(); arc.visible = false; toWalk();
    if (was !== 'idle' && (ctx.mode === 'fish' || ctx.mode === 'catch')) ctx.setMode('walk');
  }
  function flee(s, speed = 3) { if (s) { s.speed = speed; s.t = 2.6; s.thrash = 0; ghosts.push(s); } }

  function cast() {
    const R = ctx.state.gear('rod').stats, max = R.cast;
    if (!aim(lerp(TUNE.minCast, max, power), max, target)) { say('No water within reach that way'); toWalk(); return; }
    castYaw = ctx.player.yaw; ctx.state.data.stats.casts++;
    const d = flat(target); flightLen = 0.62 + d * 0.043; flightT = 0;
    launchVel(tip, target, flightLen, lureV); lure.copy(tip); lureP.copy(tip);
    pose.vp = -11 - power * 5; pose.bendV = 9; fovKick = 3 * power; set('flying'); ctx.setMode('fish'); line.visible = true; line.reset(tip, lure);
    events.emit('fishing:cast', { power });
  }
  const launchVel = (p, q, t, out) => out.set((q.x - p.x) / t, (q.y - p.y + TUNE.gravity * t * t / 2) / t, (q.z - p.z) / t);

  function splashdown() {
    lure.copy(target); lure.y = surf(lure.x, lure.z); lureV.set(0, 0, 0); bobY = -0.25; bobV = 0;
    ctx.fx.splash(lure, 0.45); ctx.fx.ripple(lure, 1); drops.burst(lure, 16, 1.7, 0.009); events.emit('fishing:splash', { pos: lure.clone() });
    info = seaInfo(); shoal.scare(lure.x, lure.z, 1.6);
    haul = null;
    for (const t of targets.values()) if (Math.hypot(t.pos.x - lure.x, t.pos.z - lure.z) < (t.radius || 1.2) + 0.3) { haul = t; t.held = true; break; }
    if (haul) { hud.salvage = true; hud.stamina = 0; set('haul'); shake = 0.5; events.emit('fishing:hooked', { salvage: haul.id }); return; }
    castHot = shoal.hotspotAt(lure.x, lure.z); if (castHot) say('Right in the ripples!', 1.8);
    roll(); set('waiting');
  }
  function roll(slow = 1) {
    dropPre();
    const d = ctx.state.data, hot = !!castHot || !!info?.hotspot, bait = ctx.state.gear('bait').stats;
    const first = !d.stats.catches; // the very first one bites soon, and is an everyday fish the stick can hold
    const draw = () => rollCatch({ where: ctx.world.current.id, bait: d.equipped.bait, rod: d.equipped.rod, hotspot: hot, luck: info?.luck || 0, favour: info?.favour || null, noJunk: first });
    next = draw(); for (let i = 0; first && next.rarity !== 'common' && i < 30; i++) next = draw();
    waitT = rand(...TUNE.wait) * slow * (hot ? TUNE.hotspotWait : 1) / (bait.bite * (info?.bite || 1)) * (first ? 0.45 : 1) + 1.2;
    nibbles = next.kind === 'fish' ? 1 + Math.floor(Math.random() * 2.6) : 0; suitor?.dispose(); suitor = null;
    if (next.kind !== 'fish') try { const w = createJunk(next.id); Promise.resolve(w.ready).then(() => w.dispose?.(), () => {}); } catch { /* reported when it is needed */ } // fetch its model now
  }
  // the fish that is going to bite swims in from somewhere you can see
  function callSuitor() {
    if (suitor || next?.kind !== 'fish') return;
    for (let i = 0; i < 14; i++) {
      const an = Math.random() * 6.28, r = rand(5, 8) + next.m * 0.7, x = lure.x + Math.sin(an) * r, z = lure.z + Math.cos(an) * r;
      if (!shoal.openWater(x, z, 0.7 + next.m * 0.2) && i < 12) continue;
      suitor = shoal.make(next.id, next.m); if (!suitor) return;
      suitor.pos.set(x, -0.9 - next.m * 0.2, z); suitor.heading = an + Math.PI; suitor.depth = TUNE.baitDepth + 0.05 + next.m * 0.1; suitor.settle(1); return;
    }
  }
  // paint the close-up while all is calm, not in the middle of the first run
  function startBite() {
    set('bite'); biteT = next.kind !== 'fish' ? 2.6 : next.rarity === 'common' || next.rarity === 'uncommon' ? TUNE.biteWindow : TUNE.bigBiteWindow;
    hud.jumping = false; dipV = -5.5; pose.vp = -3.2; pose.bendV += 3; shake = 0.35;
    ctx.fx.splash(a.set(lure.x, surf(lure.x, lure.z), lure.z), 0.35 + Math.min(1.2, (next.m || 0.3) * 0.5)); ctx.fx.ripple(a, 1.4); drops.burst(a, 10, 1.6, 0.009);
    events.emit('fishing:bite');
  }
  function spook(reason, text) { flee(suitor); suitor = null; say(text, 1.8); events.emit('fishing:lost', { reason, catch: next }); roll(1.15); dip = 0; set('waiting'); }

  function hook(perfect) {
    const G = ctx.state.gear.bind(ctx.state), dx = lure.x - me().x, dz = lure.z - me().z, d = Math.hypot(dx, dz);
    castYaw = Math.atan2(-dx, -dz); caught = next;
    fight = createFight({
      c: next, strength: Math.min(1.25, G('rod').stats.strength + (info?.strength || 0)), drag: G('reel').stats.drag, speed: G('reel').stats.speed, dist: d, starving: ctx.state.starving, perfect,
      canSwim: (an, r) => { const y = castYaw - an; return shoal.openWater(me().x - Math.sin(y) * r, me().z - Math.cos(y) * r, 0.4); },
    });
    hooked = suitor; suitor = null; jumpWet = true;
    if (next.kind === 'fish') { hooked ||= shoal.make(next.id, next.m); if (hooked && !hooked.pos.lengthSq()) hooked.pos.copy(lure).setY(-0.6); }
    else { junkObj = createJunk(next.id); ctx.scene.add(junkObj.object); junkObj.object.position.copy(lure); }
    pose.vp = 13; pose.bendV += 10; fovKick = -5; shake = 0.8; hud.perfect = perfect;
    ctx.fx.splash(lure, 0.6); if (perfect) say('Perfect hook!', 1.4);
    shoal.scare(lure.x, lure.z, 5); events.emit('fishing:hooked', { catch: next, perfect }); set('fight');
  }
  function lose(reason) {
    const text = { snapped: 'The line snapped! Let off while it runs', slipped: 'It slipped the hook. Keep the line tight', spooled: 'It took all your line!', cut: 'You let it go' }[reason];
    say(text, 2.6); flee(hooked, 4.5); hooked = null;
    if (junkObj) { ctx.scene.remove(junkObj.object); junkObj.dispose?.(); junkObj = null; }
    dropPre();
    pose.vp = reason === 'slipped' ? 4 : 9; pose.bendV = -12; shake = reason === 'slipped' ? 0.3 : 1; fovKick = 4;
    events.emit('fishing:lost', { reason, catch: caught }); fight = null; caught = null; hud.tension = 0; hud.reelSpeed = hud.runSpeed = hud.fishDir = hud.danger = 0; hud.jumping = false;
    lureV.copy(tip).sub(lure).multiplyScalar(0.6).setY(2.5); set('lost');
  }

  // ---- landing --------------------------------------------------------------------------------------------------
  function prepare(caught) { // build the close-up model while the fight is on, so the landing never hitches
    if (pre || !caught) return;
    try {
      let ready = null;
      if (caught.kind === 'fish') { const s = shoal.make(caught.id, caught.m, true); if (s) { ready = s.fish.ready; pre = { object: s.object, length: caught.m, inner: s.object.children[0], get info() { return s.fish.info; }, uniforms: s.fish.uniforms, lip: s.lip, roll: specOf(caught.id).roll || 0, built: () => s.fish.built, update: (dt, o) => s.fish.update(dt, o), dispose: () => s.dispose() }; } }
      else { const j = createJunk(caught.id); ctx.scene.add(j.object); ready = j.ready; pre = { object: j.object, length: j.length || caught.m, update: dt => j.update?.(dt), dispose: () => j.dispose?.() }; }
      const mine = pre; // shown as a speck once it is built and compiled, unless it has been landed or dropped by then
      ready?.then(async () => { onLayer(mine.object); if (pre !== mine) return; await compile(mine.object); if (pre === mine) speck(mine.object); }).catch(e => console.warn('[fishing] close-up', e));
    } catch (e) { console.error('[fishing] close-up', e); ctx.errors.push('close-up ' + caught.id + ': ' + e.message); }
  }
  function land() {
    prepare(caught); held = pre; pre = null; const sp = specks.findIndex(k => k.object === held?.object); if (sp >= 0) unspeck(sp); const src = hooked?.object || junkObj?.object;
    if (!held) { held = { object: src || new THREE.Object3D(), length: caught.m, update() {}, dispose() {} }; if (!src) ctx.scene.add(held.object); }
    heldIn = { pos: (src ? src.position : lure).clone(), quat: src ? src.quaternion.clone() : new THREE.Quaternion() };
    held.object.position.copy(heldIn.pos); held.object.quaternion.copy(heldIn.quat);
    a.copy(heldIn.pos).setY(surf(heldIn.pos.x, heldIn.pos.z)); ctx.fx.splash(a, clamp(0.6 + caught.m, 0.6, 3)); ctx.fx.ripple(a, 2); drops.burst(a, 60, 2.6 + caught.m, 0.014);
    // if the close-up model is still on its way, the one from the water stands in for it
    const old = hooked, oldJunk = junkObj, drop = () => { old?.dispose(); if (oldJunk) { ctx.scene.remove(oldJunk.object); oldJunk.dispose?.(); } };
    if (held.object !== src) { if (src && held.built?.() === false) held.stand = { object: src, drop }; else drop(); } hooked = null; junkObj = null;
    fight = null; reveal = 0; revealed = false; spinYaw = 0; spinPitch = 0; spinV = 0; leaving = null; hud.tension = 0; hud.reelSpeed = hud.runSpeed = hud.fishDir = hud.danger = 0; hud.jumping = false; hud.stamina = 0;
    fovKick = -7; pose.vp = 6; shoal.use(castHot); castHot = null; set('landed'); ctx.setMode('catch');
  }
  // how big it really is: a chest with its lid up or a sunfish is taller than its length says
  const box = new THREE.Box3();
  function measure(h) {
    const o = h.object, q = o.quaternion.clone(); o.quaternion.identity(); if (h.roll) h.inner.rotation.z = 0; o.updateMatrixWorld(true); box.setFromObject(o); o.quaternion.copy(q); if (h.roll) h.inner.rotation.z = h.roll; o.updateMatrixWorld(true);
    if (box.isEmpty()) return; // its model is still on the way
    box.getSize(a); h.top = clamp(box.max.y - o.position.y, 0, h.length); h.fit = clamp(Math.max(a.z, a.y * 1.9), h.length, h.length * 2.3); h.view ??= h.fit;
  }
  function catchFrame(dt) {
    if (held.stand) {
      if (held.built()) { held.stand.drop(); held.stand = null; onLayer(held.object); }
      else { held.stand.object.position.copy(held.object.position); held.stand.object.quaternion.copy(held.object.quaternion); }
    }
    if (!held.fit) measure(held); held.view = damp(held.view ?? held.length, held.fit ?? held.length, 6, dt);
    reveal += dt; const len = held.length, th = Math.tan((fovBase || camera.fov) * Math.PI / 360), k = smooth(0, 1, clamp(reveal / TUNE.revealTime));
    if (!leaving) { spinV += input.look.x * 0.012; spinPitch = clamp(spinPitch + input.look.y * 0.004, -0.9, 0.9); }
    spinV *= Math.exp(-3.2 * dt); spinYaw += spinV * dt * 6; spinYaw = damp(spinYaw, 0, Math.abs(spinV) < 0.02 && !input.mouseDown(0) ? 0.35 : 0, dt);
    // where it hangs in front of the camera: far enough back that a sardine looks small and a marlin just fits
    // on a phone held sideways the card takes half the screen, so the catch hangs higher and smaller above it
    const low = clamp((600 - innerHeight) / 200), dist = Math.max(0.34, held.view / (1.16 * th * Math.min(camera.aspect, 1.75))) * (1 + 0.42 * low), sway = Math.exp(-reveal * 0.55), t = ctx.time.t; fillD = clamp(dist, 0.6, 2.8);
    a.set(Math.sin(t * 1.9) * 0.05 * sway * dist, (lerp(0.16, 0.42 * th, low) + Math.sin(t * 1.3) * 0.012) * dist, -dist).applyQuaternion(camera.quaternion).add(camera.position);
    const over = Math.sin(k * Math.PI) * (0.35 + len * 0.18);
    b.lerpVectors(heldIn.pos, a, k); b.y += over;
    const tilt = caught.kind === 'fish' ? lerp(0.95, 0.2, smooth(0.5, 1.25, reveal / TUNE.revealTime)) : 0.15;
    const thrash = caught.kind === 'fish' ? clamp(1.1 - reveal * 0.35, 0, 1) + (Math.sin(t * 0.9) > 0.86 ? 0.7 : 0) : 0;
    // junk is turned three quarters on, its best side to the camera; a flatfish rolls upright as it comes to hand
    qa.copy(camera.quaternion).multiply(qb.setFromEuler(eu.set(spinPitch, spinYaw + Math.sin(t * 0.7) * 0.13 + (1 - k) * 1.2 + (caught.kind === 'fish' ? 0 : 0.35), -tilt + Math.sin(t * 2.3) * 0.035 * sway, 'XYZ'))).multiply(qb.setFromAxisAngle(eu0, -Math.PI / 2));
    if (held.roll) held.inner.rotation.z = leaving?.how === 'release' ? held.roll * clamp(leaving.t * 2) : held.roll * (1 - smooth(0.2, 0.75, k));
    const o = held.object;
    if (leaving) {
      leaving.t += dt; const u = clamp(leaving.t / leaving.len);
      if (leaving.how === 'release') {
        if (!leaving.vel) { target.copy(me()).add(dirOf(ctx.player.yaw, b).multiplyScalar(Math.max(4.5, len * 1.4))); aim(Math.max(4.5, len * 1.4), 30, target); leaving.from = o.position.clone(); leaving.vel = launchVel(o.position, target, 0.75, V()); }
        const s = Math.min(leaving.t, 0.75); o.position.copy(leaving.from).addScaledVector(leaving.vel, s); o.position.y -= TUNE.gravity * s * s / 2;
        qb.setFromUnitVectors(zAxis, a.copy(leaving.vel).setY(leaving.vel.y - TUNE.gravity * s).normalize()); o.quaternion.slerp(qb, 1 - Math.exp(-8 * dt));
        held.update(dt, { speed: 1.5, thrash: 0.6 });
        if (!leaving.hit && leaving.t >= 0.72) { leaving.hit = true; o.visible = false; ctx.fx.splash(target, clamp(0.5 + len, 0.5, 2.6)); ctx.fx.ripple(target, 2); drops.burst(target, 40, 2 + len, 0.012); events.emit('fishing:splash', { pos: target.clone() }); }
      } else { // into the cooler (or the pan)
        a.set(0.35 * dist * u, -1.5 * dist * u * u, 0).applyQuaternion(camera.quaternion); o.position.add(a.multiplyScalar(dt * 9)); o.quaternion.slerp(qa, 0.2); held.update(dt, { speed: 0.3, thrash: 0 });
      }
      if (u >= 1) { const how = leaving; dropFish(); toWalk(); if (ctx.mode === 'catch') ctx.setMode('walk'); void how; }
      return;
    }
    o.position.copy(b); o.quaternion.slerpQuaternions(heldIn.quat, qa, smooth(0.05, 0.8, k)); held.update(dt, { speed: 0.5, thrash });
    // water streams off it, first in sheets, then drip by drip
    let n = (caught.kind === 'fish' ? 230 : 160) * Math.exp(-reveal * 0.85) + 3.5; n *= dt; const reach = Math.min(1, len);
    for (n = Math.floor(n + Math.random()); n > 0; n--) {
      a.set((Math.random() - 0.5) * len * 0.05, -len * 0.09 * Math.random(), (Math.random() - 0.5) * len * 0.86).applyQuaternion(o.quaternion).add(o.position);
      drops.emit(a, (Math.random() - 0.5) * 0.25 * (1 + thrash), -0.1 - Math.random() * 0.3, (Math.random() - 0.5) * 0.25 * (1 + thrash), dist * (0.0011 + Math.random() ** 3 * 0.0022) * (0.7 + reach * 0.3), 1.6);
    }
    if (reveal > TUNE.revealTime && !revealed) {
      revealed = true; if (caught.kind === 'fish' && caught.rarity !== 'common') ctx.fx.sparkle(a.set(0, 0.16 * len, 0.2 * len).applyQuaternion(o.quaternion).add(o.position));
      const r = ctx.state.record(caught); events.emit('fishing:landed', { catch: caught, ...r });
    }
  }
  const eu0 = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1);
  events.on('catch:resolve', ({ action = 'keep' } = {}) => {
    if (st !== 'landed' || leaving || !caught || !revealed) return;
    if (action === 'keep') {
      const r = ctx.state.addCatch(caught);
      if (!r.ok) { events.emit('toast', { text: r.reason, kind: 'warn' }); events.emit('catch:refused', { reason: r.reason, catch: caught }); return; }
    } else if (action === 'eat' && caught.kind === 'fish') ctx.state.feed(18 + clamp(caught.kg * 12, 0, 62));
    leaving = { how: action === 'release' ? 'release' : 'keep', t: 0, len: action === 'release' ? 1.25 : 0.4 };
  });

  // ---- frames ---------------------------------------------------------------------------------------------------
  function watchFloat(dt) { // unless you are looking around, the view settles with the float in the upper third
    if (Math.abs(input.look.y) > 0.5) lookT = 2.5; lookT -= dt;
    if (lookT < 0) { const want = clamp(-Math.atan2(camera.position.y - lure.y, Math.max(2, flat(lure))) + 0.02, -0.42, 0); ctx.player.pitch = damp(ctx.player.pitch, want, 1.1, dt); }
  }
  function floatLure(dt) {
    watchFloat(dt);
    const w = surf(lure.x, lure.z);
    bobV += ((0 - bobY) * 70 - bobV * 7) * dt; bobY += bobV * dt; // its own bounce on top of the swell
    dipV += ((0 - dip) * (st === 'bite' ? 0 : 45) - dipV * 6) * dt; dip = clamp(dip + dipV * dt, -0.55, 0.06);
    lure.y = w + bobY + dip;
  }
  function waitFrame(dt) {
    const reeling = input.mouseDown(0) && stT > 0.35, d = flat(lure); hud.distance = d; twitchCd -= dt;
    // trying to walk off reels in too: nobody should feel rooted to the planks
    if (input.mousePressed(2) || input.pressed('KeyQ') || input.pressed('KeyW') || input.pressed('KeyS')) return reelIn();
    if (st === 'waiting') {
      let rate = 1;
      if (input.mousePressed(0) && twitchCd <= 0) { twitchCd = 0.7; bobV -= 0.9; pose.vp += 2.5; waitT -= 0.35; ctx.fx.ripple(lure, 0.7); }
      if (reeling && stT > 0.6) {
        a.set(me().x - lure.x, 0, me().z - lure.z).normalize().multiplyScalar(0.9 * dt); lure.add(a); rate = 1.3; hud.reelSpeed = 0.9;
        if ((wakeT -= dt) < 0) { wakeT = 0.28; ctx.fx.ripple(lure, 0.45); }
        if (d < 3 || !shoal.openWater(lure.x, lure.z, 0.3)) return reelIn();
      } else hud.reelSpeed = 0;
      waitT -= dt * rate;
      if (waitT < 5.5) callSuitor();
      if (waitT < 3.6 && !next.warm) { next.warm = true; prepare(next); }
      if (suitor) {
        a.set(lure.x, 0, lure.z); const gap = Math.hypot(lure.x - suitor.pos.x, lure.z - suitor.pos.z) - next.m * 0.5 - 0.3, h = Math.atan2(lure.x - suitor.pos.x, lure.z - suitor.pos.z);
        suitor.steer(h + (gap > 1.5 ? Math.sin(ctx.time.t * 1.1 + suitor.seed) * 0.45 : 0), 2.6, dt); suitor.speed = damp(suitor.speed, clamp(gap / Math.max(0.6, waitT), gap > 0.1 ? 0.25 : -0.1, 2.6), 3, dt); suitor.go(dt); suitor.settle(dt); suitor.pose(dt);
        if (waitT <= 0 && gap > 0.5 && waitT > -4) { hud.hint = ''; floatLure(dt); return; }
      }
      if (waitT <= 0) { if (nibbles > 0) { set('nibble'); nibbleT = 0.05; } else startBite(); }
      hud.hint = suitor ? 'Something is coming to look...' : castHot ? 'The water is alive here' : 'Hold to drag the bait slowly. Right-click to reel in';
    } else { // nibble
      hud.hint = 'Wait for it...'; hud.reelSpeed = 0;
      if (input.mousePressed(0)) return spook('spooked', 'Too early! You spooked it');
      if (suitor) { const h = Math.atan2(lure.x - suitor.pos.x, lure.z - suitor.pos.z), gap = Math.hypot(lure.x - suitor.pos.x, lure.z - suitor.pos.z) - next.m * 0.48; suitor.steer(h, 3, dt); suitor.speed = damp(suitor.speed, clamp((gap - (nibbleT < 0.22 ? 0.02 : 0.3)) * 4, -0.7, 2), 8, dt); suitor.go(dt); suitor.settle(dt); suitor.pose(dt); }
      if ((nibbleT -= dt) <= 0) {
        if (nibbles-- > 0) { dipV = -1.5 - Math.random(); pose.bendV += 1.6; pose.vp -= 0.5; ctx.fx.ripple(lure, 0.6); events.emit('fishing:nibble'); nibbleT = rand(0.55, 1.35); }
        else startBite();
      }
    }
    floatLure(dt);
  }
  function biteFrame(dt) {
    hud.hint = next.kind === 'fish' ? 'Strike! Click now' : 'Something heavy... click'; hud.reelSpeed = 0; hud.distance = flat(lure);
    floatLure(dt); dip = Math.max(dip, -0.5); lure.x += Math.sin(ctx.time.t * 23) * 0.004;
    if (suitor) { suitor.thrash = 0.5; suitor.steer(suitor.heading + 1.2, 2, dt); suitor.pos.x = lerp(suitor.pos.x, lure.x, 0.05); suitor.pos.z = lerp(suitor.pos.z, lure.z, 0.05); suitor.settle(dt, 0.7 + next.m * 0.12); suitor.pose(dt); }
    if ((wakeT -= dt) < 0) { wakeT = 0.16; ctx.fx.ripple(a.set(lure.x, 0, lure.z), 0.8); }
    if (input.mousePressed(0)) return hook(next.kind === 'fish' && stT < TUNE.perfect);
    if (input.mousePressed(2) || input.pressed('KeyQ')) return reelIn();
    if ((biteT -= dt) <= 0) spook('missed', next.kind === 'fish' ? 'Too slow, it spat the hook' : 'Whatever it was, it let go');
  }
  function reelIn() { dropPre(); flee(suitor); suitor = null; next = null; hud.hint = ''; hud.reelSpeed = 3; lureV.copy(lure); set('reelin'); }

  let cutT = 0;
  function fightFrame(dt) {
    const reeling = input.mouseDown(0), lean = (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0) - (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0), f = fight;
    if (stT > 0.9) prepare(caught);
    f.update(dt, reeling && stT > 0.12, lean);
    cutT = input.down('KeyQ') || input.mouseDown(2) ? cutT + dt : 0; if (cutT > 0.9) { cutT = 0; return lose('cut'); }
    Object.assign(hud, { tension: Math.min(1, f.tension), stamina: f.stamina, distance: f.dist, fishDir: f.dir, jumping: f.phase === 'jump', reelSpeed: f.reelV, runSpeed: f.outV, slack: clamp(f.slack / 2.4), danger: clamp(f.red / 0.6) });
    hud.hint = f.junk ? 'Hold to reel. It is not putting up much of a fight' : f.phase === 'jump' ? 'It jumped! Let off!' : f.nearLimit && f.dir ? 'Nearly out of line! Lean against it' : f.tension > 0.86 ? 'Ease off!' : f.slack > 0.7 ? 'Too slack! Reel!' : f.phase === 'run' ? (f.dir < 0 ? 'Running left. Lean right (D)' : 'Running right. Lean left (A)') : f.phase === 'spent' ? 'It is beaten. Bring it in' : f.phase === 'rest' ? 'It is resting. Reel!' : 'Hold to reel';
    // the real fish, in the real water
    const y = castYaw - f.ang, x = me().x - Math.sin(y) * f.dist, z = me().z - Math.cos(y) * f.dist, w = surf(x, z), toMe = Math.atan2(me().x - x, me().z - z);
    if (hooked) {
      const s = hooked, vx = (x - s.pos.x) / dt, vz = (z - s.pos.z) / dt, v = Math.hypot(vx, vz), catchUp = 1 - Math.exp(-7 * dt), len = s.length;
      s.pos.x = lerp(s.pos.x, x, catchUp); s.pos.z = lerp(s.pos.z, z, catchUp);
      const running = f.phase === 'run' || f.phase === 'hooked', side = f.dir ? f.dir * 1.15 : Math.sin(ctx.time.t * 1.7) * 0.5;
      // runs head away and sideways; otherwise the line turns its nose toward you while it shakes
      const want = running ? toMe + Math.PI + side * 0.8 : f.phase === 'jump' ? toMe + (f.dir || 1) * 1.5 : toMe + side * (f.phase === 'pull' ? 1.1 : 0.4) * f.stamina;
      s.steer(want, running ? 7 : 4, dt); s.speed = clamp(v, 0.3, 4) * (running ? 1.4 : 1); s.thrash = damp(s.thrash, f.phase === 'spent' ? 0.15 : f.phase === 'rest' ? 0.25 : 0.55 + 0.4 * f.tension, 5, dt);
      if (f.phase === 'jump') {
        const u = clamp(1 - f.phaseT / f.jumpLen), h = clamp(0.55 + len * 0.6 + caught.fight.power * 0.5, 0.6, 2.7), under = 0.35 + len * 0.15;
        const yy = w - under + (h + under) * 4 * u * (1 - u); s.pitch = Math.atan2((yy - s.pos.y) / dt, 2.2 + len * 0.6); s.pos.y = yy;
        s.roll = Math.sin(u * Math.PI * 2.5 + s.seed) * 0.9; s.thrash = 1; s.turn = Math.sin(ctx.time.t * 16) * 0.8;
        if (yy > w && Math.random() < 0.9) { a.set((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * len).applyQuaternion(s.object.quaternion).add(s.pos); drops.emit(a, (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 1.6, (Math.random() - 0.5) * 1.6, 0.006 + 0.008 * Math.random() * (1 + len * 0.6)); }
      } else { s.roll = damp(s.roll, f.phase === 'spent' ? Math.sin(ctx.time.t * 1.2) * 0.25 + 0.35 : 0, 3, dt); 
        // it fights near the top, and every so often its back and tail break the surface and tear it up
        const near = smooth(9, 3.5, f.dist), up = f.phase !== 'spent' && f.stamina > 0.1 && Math.sin(ctx.time.t * (running ? 2.3 : 1.5) + s.seed) > (running ? 0.1 : 0.45);
        if (up) { s.pos.y = damp(s.pos.y, w - len * 0.05, 3.2, dt); s.pitch = damp(s.pitch, 0.12, 4, dt); }
        else s.settle(dt, (running ? 0.7 : 0.5) * lerp(1, 0.4, near) + len * 0.08);
        if (s.pos.y > w - len * 0.14 - 0.05 && Math.random() < dt * 9) { a.set(s.pos.x - Math.sin(s.heading) * len * 0.42, w, s.pos.z - Math.cos(s.heading) * len * 0.42); ctx.fx.splash(a, 0.18 + len * 0.3 + f.tension * 0.15); drops.burst(a, 5 + len * 5, 1.3 + len * 0.7, 0.009 + len * 0.002); ctx.fx.wake?.(a, 0.3 + len * 0.35, 0.8); }
      }
      const wetNow = f.phase === 'jump' ? s.pos.y < w : true;
      if (wetNow !== jumpWet) { jumpWet = wetNow; a.set(s.pos.x, w, s.pos.z); const k = clamp(0.5 + len * 0.75, 0.5, 3); ctx.fx.splash(a, wetNow ? k * 1.25 : k); ctx.fx.ripple(a, 1.5 + len); drops.burst(a, 24 + len * 18, 2 + len * 0.9, 0.012 + len * 0.004); shake = Math.max(shake, clamp(len * 0.4, 0.15, 0.9)); events.emit('fishing:splash', { pos: a.clone(), big: len > 0.7 }); }
      s.pose(dt); s.mouth(mouth);
      if (f.phase !== 'jump' && (wakeT -= dt) < 0) { wakeT = running ? 0.13 : 0.3; const shallow = clamp(1 + s.pos.y + len * 0.2); ctx.fx.ripple(a.set(s.pos.x, 0, s.pos.z), (0.4 + len * 0.6) * (0.4 + shallow)); if (running && shallow > 0.4 && Math.random() < 0.3) ctx.fx.splash(a.setY(w), 0.25 + len * 0.3); }
    } else if (junkObj) {
      const o = junkObj.object; o.position.x = lerp(o.position.x, x, 0.1); o.position.z = lerp(o.position.z, z, 0.1); o.position.y = damp(o.position.y, w - 0.35 + 0.25 * smooth(8, 3, f.dist), 2, dt);
      o.rotation.y += dt * 0.3; o.rotation.x = Math.sin(ctx.time.t * 0.9) * 0.3; junkObj.update?.(dt); mouth.copy(o.position);
      if ((wakeT -= dt) < 0) { wakeT = 0.35; ctx.fx.ripple(a.set(x, 0, z), 0.7); }
    } else mouth.set(x, w - 0.4, z);
    // the float rides where the line goes in
    lure.copy(mouth);
    if (mouth.y < w && tip.y > w) { const k = clamp((w - mouth.y) / (tip.y - mouth.y), 0, 1.2 / Math.max(1.2, tip.distanceTo(mouth))); lure.lerp(tip, k); }
    if (f.justJumped) { events.emit('fishing:jump', { catch: caught }); fovKick = 4; shake = Math.max(shake, 0.4); }
    if (f.justRan) { fovKick = 2.5; shake = Math.max(shake, 0.25 + f.power * 0.4); pose.vp -= 2 + f.power * 4; }
    shake = Math.max(shake, (f.tension - 0.72) * 0.9);
    // the view drifts after the fish unless you are looking around yourself
    if (Math.abs(input.look.x) < 1) { let e = y - ctx.player.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) > 0.12) ctx.player.yaw += (e - Math.sign(e) * 0.12) * (1 - Math.exp(-1.6 * dt)); }
    if (f.result === 'landed') land(); else if (f.result === 'lost') lose(f.reason);
  }
  function haulFrame(dt) {
    const d = flat(haul.pos), reeling = input.mouseDown(0); lure.set(haul.pos.x, surf(haul.pos.x, haul.pos.z) + 0.05, haul.pos.z); mouth.copy(lure);
    hud.distance = d; hud.tension = damp(hud.tension, reeling ? 0.42 + Math.sin(ctx.time.t * 3) * 0.05 : 0.12, 4, dt); hud.reelSpeed = reeling ? 2 : 0; hud.hint = 'Hold to haul it in';
    if (reeling) { const v = Math.max(1.8, ctx.state.gear('reel').stats.speed) * dt; haul.pos.x += (me().x - haul.pos.x) / d * v; haul.pos.z += (me().z - haul.pos.z) / d * v; if ((wakeT -= dt) < 0) { wakeT = 0.22; ctx.fx.ripple(lure, 1); } }
    if (input.mousePressed(2) || input.pressed('KeyQ')) { haul.held = false; haul = null; hud.salvage = false; return reelIn(); }
    if (d < 3.2) { const h = haul; haul = null; targets.delete(h.id); ctx.fx.splash(lure, 0.8); drops.burst(lure, 30, 2.4); hud.salvage = false; h.onReel?.(); lureV.copy(lure); set('reelin'); }
  }

  // ---- rod, camera ----------------------------------------------------------------------------------------------
  function rig(dt) {
    const m = ctx.mode, show = m === 'walk' || m === 'fish' || (m === 'catch' && reveal < 0.7) || (m === 'menu' && st !== 'idle'); root.visible = show && !travelling();
    const f = fight, lean = f ? f.lean : 0, t = ctx.time.t, tired = ctx.state.starving ? 0.06 : 0;
    // target pose: pitch, yaw, roll, x, height, depth
    let P = 0.42, Y = 0.16, R = 0, X = 0.3, H = -0.38, Z = -0.5, k = 90, c = 13;
    if (st === 'charging') { P = 0.6 + power * 0.72; Y = 0.02 - power * 0.1; X = 0.34 + power * 0.06; H = -0.36 + power * 0.02; Z = -0.52; k = 60; }
    else if (st === 'flying') { P = 0.12; Y = 0.08; H = -0.33; Z = -0.6; k = 80; c = 12; }
    else if (st === 'waiting' || st === 'nibble' || st === 'bite') { P = 0.24 + Math.sin(t * 0.9) * 0.012; Y = 0.03; H = -0.36; if (hud.reelSpeed) P += 0.06; }
    else if (st === 'fight' || st === 'haul') { const T = hud.tension; P = 0.68 - T * 0.14 + Math.sin(t * 31) * 0.006 * T + (hud.reelSpeed ? Math.sin(t * 8.5) * 0.018 : 0); Y = 0.1 - lean * 0.46; R = -lean * 0.38; X = 0.26 + lean * 0.07; H = -0.34; }
    else if (st === 'landed') { P = 1.1; H = -0.95; X = 0.55; }
    else if (st === 'reelin' || st === 'lost') P = 0.6;
    else if (m === 'walk') { const v = clamp(ctx.player.speed / 4); P += Math.sin(t * 7.5) * 0.014 * v; H += Math.abs(Math.sin(t * 7.5)) * 0.008 * v; }
    P -= tired;
    // look lag gives the rod weight
    if (m !== 'catch') { pose.vy += input.look.x * 0.006; pose.vp += -input.look.y * 0.004; }
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      pose.vp += ((P - pose.p) * k - pose.vp * c) * h; pose.p += pose.vp * h; pose.vy += ((Y - pose.y) * 70 - pose.vy * 12) * h; pose.y += pose.vy * h; pose.vr += ((R - pose.r) * 70 - pose.vr * 12) * h; pose.r += pose.vr * h;
      const B = st === 'fight' || st === 'haul' ? 0.07 + 0.8 * Math.pow(hud.tension, 1.35) : st === 'bite' ? 0.3 : st === 'waiting' || st === 'nibble' ? 0.035 : 0.02;
      pose.bendV += ((B - pose.bend) * 160 - pose.bendV * (st === 'flying' || st === 'lost' ? 8 : 15)) * h; pose.bend += pose.bendV * h;
    }
    pose.p = clamp(pose.p, -0.45, 1.75);
    pose.x = damp(pose.x, X, 8, dt); pose.h = damp(pose.h, H, 8, dt); pose.z = damp(pose.z, Z, 8, dt);
    root.position.set(pose.x, pose.h, pose.z); root.rotation.set(pose.p, pose.y, pose.r, 'YXZ');
    if (rod) {
      a.copy(st === 'fight' || st === 'haul' ? mouth : lure).sub(tip).applyQuaternion(qa.copy(camera.quaternion).invert()).normalize();
      pose.dir = damp(pose.dir, st === 'fight' || st === 'haul' ? clamp(a.x * 1.4, -1, 1) : 0, 6, dt);
      rod.setBend(clamp(Math.abs(pose.bend)), pose.dir); spool = damp(spool, hud.reelSpeed - hud.runSpeed * 1.2, 10, dt); rod.spinReel(spool); rod.update(dt, t);
    }
  }
  function cameraFeel(dt) {
    shake = Math.max(0, damp(shake, 0, 4.5, dt)); const s = Math.min(1, shake) * 0.012, t = ctx.time.t;
    if (s > 1e-5 && (ctx.mode === 'fish' || ctx.mode === 'catch')) { camera.rotation.x += Math.sin(t * 47) * s * 0.6 + Math.sin(t * 29.3) * s * 0.4; camera.rotation.y += Math.sin(t * 41.7 + 1) * s * 0.6; camera.rotation.z += Math.sin(t * 23.1) * s * 0.5; }
    // a slow squeeze as the line loads up, plus kicks for casts, strikes and leaps
    fovKick = damp(fovKick, st === 'landed' ? -4 : st === 'fight' ? (hud.jumping ? -12 : 0) - hud.tension * 3 - clamp((hud.distance - 7) * 0.75, 0, 15) : st === 'waiting' || st === 'nibble' || st === 'bite' ? -clamp((hud.distance - 9) * 0.45, 0, 10) : st === 'charging' ? power * 2 : 0, 3.6, dt);
    if (Math.abs(fovKick) > 0.02) { if (!fovBase) fovBase = camera.fov; camera.fov = fovBase + fovKick; camera.updateProjectionMatrix(); }
    else if (fovBase) { camera.fov = fovBase; fovBase = 0; camera.updateProjectionMatrix(); }
    // it stands off to the upper left, further out for a bigger fish, and works harder when the sun is behind the catch
    fill.position.set(-0.7, 0.8, -0.3).multiplyScalar(fillD); fill.distance = 3 * fillD;
    const back = ctx.sky.sunDir ? Math.max(0, camera.getWorldDirection(a).dot(ctx.sky.sunDir)) : 0;
    fill.intensity = damp(fill.intensity, st === 'landed' && !leaving ? (0.9 + 1.3 * back + 1.3 * (ctx.sky.preset?.night || 0)) * (1.25 * fillD) ** 1.6 : 0, 4, dt);
  }
  function dangle(dt) { // the lure swings from the tip on half a metre of line
    const L = 0.34 + 0.1 * (1 - power), h = Math.min(dt, 0.03), vx = (lure.x - lureP.x) * 0.985, vy = (lure.y - lureP.y) * 0.985, vz = (lure.z - lureP.z) * 0.985; lureP.copy(lure);
    if (lure.distanceTo(tip) > 3) { lure.copy(tip).y -= L; lureP.copy(lure); return; }
    lure.x += vx; lure.y += vy - 9.8 * h * h; lure.z += vz; a.copy(lure).sub(tip); const d = a.length(); if (d > L) lure.copy(tip).addScaledVector(a, L / d);
  }
  function drawLure(dt) {
    if (!lureM) return; const o = lureM.object;
    o.visible = root.visible && !(st === 'landed') && !(st === 'lost' && stT > 0.8);
    o.position.copy(lure);
    o.scale.setScalar(st === 'fight' ? clamp(lure.distanceTo(camera.position) * 0.12, 1, 1.7) : clamp(lure.distanceTo(camera.position) * 0.3, 1, 5.5)); // a float you can still read at the end of a long cast, but life size beside a hooked fish
    const wet = st === 'waiting' || st === 'nibble' || st === 'bite';
    if (wet) { o.position.y += 0.035 * o.scale.x; ctx.water.normalAt(lure.x, lure.z, a); b.copy(tip).sub(lure).setY(0).normalize().multiplyScalar(st === 'bite' ? -0.35 : 0.1); a.add(b); a.x += Math.sin(ctx.time.t * 2.1) * 0.05; a.normalize(); }
    else a.copy(tip).sub(lure).normalize();
    if (!Number.isFinite(a.x) || a.lengthSq() < 0.1) a.set(0, 1, 0);
    qb.setFromUnitVectors(eu0, a); o.quaternion.slerp(qb, 1 - Math.exp(-14 * dt)); lureM.update?.(dt, ctx.time.t);
  }

  function update(dt) {
    const m = ctx.mode; if (dt <= 0) return;
    if (painted && m !== 'build') gearUp(); // on the title screen too, so it is compiled before play starts
    if (m === 'title' || m === 'boot' || m === 'sail' || m === 'build' || travelling()) { if (st !== 'idle') { dropFish(); arc.visible = false; toWalk(); } root.visible = false; if (lureM) lureM.object.visible = false; line.visible = false; if (m === 'title' || m === 'boot') return; shoal.update(dt, null); drops.update(dt); cameraFeel(dt); return; }
    if (keeperDue) keepWarm(); showSpecks();
    if (m === 'menu') { // frozen, line and all; with no line out the rod is put away
      if (st === 'charging') cancel();
      root.visible = st !== 'idle' && !travelling(); if (!root.visible) { line.visible = false; if (lureM) lureM.object.visible = false; }
      return;
    }
    if (m === 'walk' && st !== 'idle' && st !== 'charging') cancel();
    stT += dt; msgT -= dt; hud.hint = '';
    // free-floating bits first
    for (let i = ghosts.length - 1; i >= 0; i--) { const g = ghosts[i]; g.t -= dt; g.steer(Math.atan2(g.pos.x - me().x, g.pos.z - me().z) + Math.sin(g.seed) * 0.6, 4, dt); g.speed = damp(g.speed, 1.5, 0.8, dt); g.roll = damp(g.roll, 0, 4, dt); g.go(dt); g.settle(dt, 2.2); g.pose(dt); if (g.t < 0) { g.dispose(); ghosts.splice(i, 1); } }

    if (st === 'idle' && m === 'walk') { if (input.mousePressed(0)) { if (aim(TUNE.minCast, ctx.state.gear('rod').stats.cast, target)) { chargeT = 0; power = 0; set('charging'); } else say('Face the water to cast'); } }
    else if (st === 'charging') {
      if (input.mousePressed(2)) { arc.visible = false; power = 0; toWalk(); }
      else { chargeT += dt; const u = chargeT / TUNE.chargeTime % 2; power = u < 1 ? 1 - (1 - u) ** 1.6 : 1 - (u - 1) ** 1.6; hud.power = power; hud.hint = 'Release to cast'; }
    }
    else if (st === 'waiting' || st === 'nibble') waitFrame(dt);
    else if (st === 'bite') biteFrame(dt);
    else if (st === 'fight') fightFrame(dt);
    else if (st === 'haul') haulFrame(dt);

    rig(dt); cameraFeel(dt); camera.updateMatrixWorld(true); if (rod) rod.tip.getWorldPosition(tip);

    if (st === 'charging') {
      const max = ctx.state.gear('rod').stats.cast, ok = aim(lerp(TUNE.minCast, max, power), max, target);
      if (ok) { const T = 0.62 + flat(target) * 0.043; launchVel(tip, target, T, a); b.copy(a); arc.visible = true; arc.draw(tip, b, TUNE.gravity, T, target, true, !!shoal.hotspotAt(target.x, target.z)); hud.distance = flat(target); }
      else arc.visible = false;
      if (!input.mouseDown(0)) { arc.visible = false; if (chargeT < 0.09) { power = 0.02; } cast(); }
    }
    let slack = 0.03, tight = 0, floats = true;
    if (st === 'idle' || st === 'charging') { dangle(dt); line.visible = root.visible; slack = 0; floats = false; }
    else if (st === 'flying') {
      flightT += dt; lureV.y -= TUNE.gravity * dt; lure.addScaledVector(lureV, dt); slack = 0.05 + 0.05 * clamp(flightT / flightLen); floats = false; hud.reelSpeed = -9; hud.distance = flat(lure);
      if (flightT >= flightLen || (flightT > 0.3 && lure.y < surf(lure.x, lure.z))) { hud.reelSpeed = 0; splashdown(); }
    }
    else if (st === 'waiting' || st === 'nibble') slack = damp(0.05, hud.reelSpeed ? 0.0006 : 0.0016, 4.5, Math.min(stT, 4)); // settles to a shallow curve, not a loop
    else if (st === 'bite') { slack = 0.0012; tight = 0.4; }
    else if (st === 'fight' || st === 'haul') { tight = hud.tension; slack = lerp(0.006, 0.0003, clamp(hud.tension * 2.4)); if (fight?.phase === 'jump') slack = 0.0035; }
    else if (st === 'reelin') { const u = smooth(0, 0.5, stT); lure.lerpVectors(lureV, tip, u); lure.y += Math.sin(u * Math.PI) * 0.8 - 0.35 * u; hud.reelSpeed = 4; if (stT > 0.52) { toWalk(); if (ctx.mode === 'fish') ctx.setMode('walk'); } }
    else if (st === 'lost') { lureV.y -= 9 * dt; lure.addScaledVector(lureV, dt); lure.y = Math.max(lure.y, surf(lure.x, lure.z) - 0.1); slack = 0.25; if (stT > 1.15) { lure.copy(tip); toWalk(); if (ctx.mode === 'fish') ctx.setMode('walk'); } }
    if (st === 'landed') {
      catchFrame(dt);
      if (held && st === 'landed') { // the line runs from its mouth up out of the frame
        if (caught?.kind === 'fish') mouthPoint(held, a); else a.set(0, (held.top || 0) * 0.72, 0).applyQuaternion(held.object.quaternion).add(held.object.position);
        if (reveal < 0.5 && root.visible) b.copy(tip);
        else { // out past the fish's face, so the line leaves the jaw instead of running back through its head
          let lean = 0.1;
          if (caught?.kind === 'fish') { b.set(1, 0, 0).applyQuaternion(camera.quaternion); lean = (a.x - held.object.position.x) * b.x + (a.z - held.object.position.z) * b.z < 0 ? -0.55 : 0.55; }
          b.set(lean, 1.5, 0).applyQuaternion(camera.quaternion).add(a);
        }
        line.visible = !leaving; if (!leaving) line.step(dt, b, a, { slack: 0, tension: 0.2, floats: false });
      }
    } else if (line.visible) line.step(dt, tip, st === 'fight' || st === 'haul' ? mouth : lure, { slack, tension: tight, floats, wind: floats ? 0.5 : 0.1 });
    drawLure(dt);
    shoal.update(dt, st === 'waiting' || st === 'nibble' ? lure : null); drops.update(dt);
    if (msgT > 0) hud.hint = msg;
  }

  // ---- wiring ---------------------------------------------------------------------------------------------------
  events.on('fishing:target', t => { if (t?.id && t.pos) targets.set(t.id, t); });
  events.on('fishing:target:remove', ({ id }) => { if (haul?.id === id) { haul = null; hud.salvage = false; reelIn(); } targets.delete(id); });
  events.on('location', () => { dropFish(); arc.visible = false; toWalk(); shoal.clear(); shoal.warm(); keeperDue = true; drops.clear(); ghosts.splice(0).forEach(g => g.dispose()); });

  // test hooks: force('tarpon') = straight to the landing, hook('tarpon') = straight to the fight
  function put(id, size) {
    dropFish(); arc.visible = false; info = seaInfo(); const where = ctx.world.current.id, j = JUNK_BY_ID[id];
    next = typeof id === 'object' ? id : j ? { kind: 'junk', id, name: j.name, kg: j.kg, m: j.m, value: j.value, rarity: id === 'chest' ? 'rare' : 'common', materials: j.materials, where, blurb: j.blurb } : FISH_BY_ID[id] ? makeFish(id, { where, size }) : null;
    if (!next) throw new Error('unknown catch ' + id);
    const max = ctx.state.gear('rod').stats.cast; gearUp(); if (!aim(max * 0.75, Math.max(max, 45), lure)) { dirOf(ctx.player.yaw, a); lure.copy(me()).addScaledVector(a, 8).setY(0); }
    line.visible = true; ctx.setMode('fish');
  }
  return {
    hud, cancel, update, TUNE,
    busy: () => st !== 'idle',
    get catch() { return caught; }, get shoal() { return shoal; },
    debug: {
      get state() { return st; }, get fight() { return fight; }, get next() { return next; }, get lure() { return lure; }, get tip() { return tip; }, get held() { return held; }, get hooked() { return hooked; }, get bend() { return pose.bend; },
      hook(id, size) { put(id, size); hook(false); return next; },
      force(id, size) { put(id, size); hook(false); if (hooked) { hooked.pos.lerp(me(), 0.6).setY(-0.4); hooked.pose(0.01); } land(); return caught; },
      biteNow() { waitT = 0; nibbles = 0; if (suitor) suitor.pos.set(lure.x, -0.6, lure.z); },
    },
  };
}
