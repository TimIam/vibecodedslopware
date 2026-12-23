// Fish you can see: a handful of real ones cruising where you fish, the one that is studying your lure, and the
// hotspots (baitfish milling under nervous water, with one leaping out now and then).
import * as THREE from 'three';
import { FISH } from '../data/fish.js';
import { createFish, createSchool, wantFish } from '../fish/fish.js';
import { clamp, damp, lerp } from '../core/util.js';

const AMBIENT = 6, angleTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return d; };
export function depthAt(ctx, x, z) { return -ctx.world.heightAt(x, z); }

const LIP = { moray_eel: 0.01 }; // a mouth that hangs open: the hook sits up in the top jaw
// Where the line goes in: the fish's own jaw, not the front of the model (a billfish's bill reaches well past it).
export function mouthPoint(fish, out) {
  const m = fish.info?.mouth;
  let y = m ? m[0] + (fish.lip || 0) : 0, z = m ? m[1] - 0.012 : 0.47;
  // a long fish held in the air sags; the line end bends with it (fishSag in fish/fishMat.js)
  const sag = fish.uniforms?.fS.value.w;
  if (sag) {
    const f = s => { const c = s - 0.42; return sag * (0.09 - c * c * (c < 0 ? 0.5 : 1.5) + 0.1 * Math.sin(s * 8.5 + 1.9)); }, s = 0.5 - z, g = (f(s + 0.01) - f(s - 0.01)) / 0.02, k = 1 / Math.hypot(1, g), y0 = y;
    y = f(s) + y0 * k; z += y0 * g * k;
  }
  fish.object.updateMatrixWorld();
  return (fish.object.children[0] || fish.object).localToWorld(out.set(0, y, z));
}

// One swimming fish. steer() turns it toward a heading; the body bends into the turn.
export function createSwimmer(ctx, id, length, hi = false) {
  const fish = createFish(id, { length, hi }), object = fish.object;
  object.rotation.order = 'YXZ'; ctx.scene.add(object);
  const s = {
    id, length, fish, object, get info() { return fish.info; }, uniforms: fish.uniforms, lip: LIP[id] || 0, pos: object.position, heading: Math.random() * 6.28, pitch: 0, roll: 0, speed: 0.4, turn: 0, thrash: 0, mode: 'wander', t: 0, seed: Math.random() * 100, depth: 0.9, dead: false,
    mouth(out) { return mouthPoint(fish, out); },
    steer(h, rate, dt) { const d = angleTo(s.heading, h), k = clamp(d, -rate * dt, rate * dt); s.heading += k; s.turn = damp(s.turn, clamp(d * 0.9, -1, 1), 5, dt); },
    go(dt) { s.pos.x += Math.sin(s.heading) * s.speed * dt; s.pos.z += Math.cos(s.heading) * s.speed * dt; },
    // hold a comfortable depth between the surface and the bed
    settle(dt, want = s.depth) { const bed = ctx.world.heightAt(s.pos.x, s.pos.z) + length * 0.16 + 0.12, y = Math.min(-0.16 - length * 0.12, Math.max(bed, -want)), v = damp(s.pos.y, y, 1.6, dt); s.pitch = damp(s.pitch, clamp((v - s.pos.y) / Math.max(dt, 1e-3) / Math.max(0.6, s.speed), -0.5, 0.5), 5, dt); s.pos.y = v; },
    pose(dt) { object.rotation.set(-s.pitch, s.heading, s.roll); fish.update(dt, { speed: clamp(0.35 + s.speed / Math.max(0.25, length) * 0.45, 0.3, 3.2), turn: s.turn, thrash: s.thrash }); },
    dispose() { if (s.dead) return; s.dead = true; ctx.scene.remove(object); fish.dispose?.(); },
  };
  return s;
}

export function createShoal(ctx) {
  let fish = [], spots = [], spawnT = 0.5, spotT = 0, enabled = true, failed = 0;
  let primer = null;
  const v = new THREE.Vector3();
  const wet = (x, z, need = 0.7) => depthAt(ctx, x, z) > need;
  const openWater = (x, z, need) => wet(x, z, need) && !ctx.world.deckAt(x, z);

  function place(minR, maxR, need) {
    const p = ctx.player.pos, f = ctx.player.yaw;
    for (let i = 0; i < 16; i++) {
      const a = f + (Math.random() - 0.5) * (i < 10 ? 2.4 : 6.28), r = lerp(minR, maxR, Math.random()), x = p.x - Math.sin(a) * r, z = p.z - Math.cos(a) * r;
      if (openWater(x, z, need)) return v.set(x, 0, z);
    }
    return null;
  }
  function make(id, length, hi) {
    try { return createSwimmer(ctx, id, length, hi); }
    catch (e) { if (!failed++) { console.error('[shoal]', e); ctx.errors.push('shoal: ' + e.message); } return null; }
  }
  function addAmbient() {
    const where = ctx.world.current?.id, pool = FISH.filter(f => f.island === where && f.rarity !== 'legendary' && (f.rarity !== 'rare' || Math.random() < 0.15));
    if (!pool.length || failed > 3) return;
    const p = place(4, 17, 1); if (!p) return;
    const f = pool[Math.floor(Math.random() ** 1.3 * pool.length)], len = Math.min(1.5, lerp(f.m[0], f.m[1], 0.15 + Math.random() * 0.45)), s = make(f.id, len);
    if (!s) return;
    s.pos.copy(p); s.depth = 0.5 + Math.random() * Math.min(2.2, depthAt(ctx, p.x, p.z) * 0.7); s.pos.y = -s.depth; s.life = 30 + Math.random() * 50; fish.push(s);
  }

  // ---- hotspots: a ball of baitfish just under the skin of the water. Rings, fins, a fish jumping clear ----------
  const BAIT = 9, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), sc = new THREE.Vector3();
  const small = () => { const own = FISH.filter(f => f.island === ctx.world.current?.id && f.m[0] < 0.45); return own.length ? own : [FISH[0]]; }; // no small fry of its own: sardines
  function addSpot() {
    const cast = ctx.state.gear('rod')?.stats.cast || 14, p = place(6.5, clamp(cast * 0.92, 8, 26), 1.3);
    if (!p || spots.some(s => s.pos.distanceTo(p) < 7)) return;
    const r = 1.9 + Math.random() * 0.8, pool = small(), f = pool[0];
    let school = null;
    if (f) try { school = createSchool(f.id, BAIT, { length: clamp(f.m[0] * 1.4, 0.16, 0.3) }); ctx.scene.add(school.object); }
    catch (err) { if (!failed++) { console.error('[shoal]', err); ctx.errors.push('shoal: ' + err.message); } }
    const bait = Array.from({ length: BAIT }, (_, i) => ({ a: i / BAIT * 6.283 + Math.random() * 0.5, r: (0.3 + Math.random() * 0.55) * r, w: 0.8 + Math.random() * 0.5, ph: Math.random() * 6.28, k: 0.8 + Math.random() * 0.4 }));
    spots.push({ pos: p.clone(), r, school, bait, turn: Math.random() < 0.5 ? -1 : 1, life: 45 + Math.random() * 35, age: 0, ripT: 0, flickT: 0.3, leapT: 0.8 + Math.random() * 2, leaper: null });
  }
  function dropSpot(s) { s.school?.dispose(); s.leaper?.dispose(); }
  function circle(s, dt) {
    if (!s.school) return;
    const t = ctx.time.t, fade = clamp(s.age / 1.5) * clamp(s.life / 1.5), L = s.school.length;
    s.bait.forEach((b, i) => {
      b.a += s.turn * dt * b.w * (0.8 + 0.3 * Math.sin(t * 0.9 + b.ph));
      const rr = b.r * (1 + 0.18 * Math.sin(t * 1.3 + b.ph)), x = s.pos.x + Math.cos(b.a) * rr, z = s.pos.z + Math.sin(b.a) * rr;
      // backs and fins cutting the surface, each one now and then dipping under
      const y = ctx.water.heightAt(x, z) - L * 0.035 - Math.max(0, Math.sin(t * 0.8 + b.ph * 2) - 0.2) * 0.3;
      e.set(0, Math.atan2(-Math.sin(b.a) * s.turn, Math.cos(b.a) * s.turn), Math.sin(t * 5 + b.ph) * 0.12);
      m4.compose(at.set(x, y, z), q.setFromEuler(e), sc.setScalar(L * b.k * fade)); s.school.setAt(i, m4);
    });
    s.school.update(dt, { speed: 2.2 });
  }
  function disturb(s, dt) {
    const near = () => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * s.r; return v.set(s.pos.x + Math.cos(a) * r, 0, s.pos.z + Math.sin(a) * r); };
    // each back drags a short streak of foam round with it, so from the dock the patch reads as churned, nervous water (the foam map has 19 cm texels: anything finer is lost)
    const far = clamp(s.pos.distanceTo(ctx.player.pos) / 8, 1, 2.2), fade = clamp(s.age / 1.5) * clamp(s.life / 1.5);
    for (const b of s.bait) if (Math.random() < dt * 3) { const rr = b.r * (0.85 + Math.random() * 0.3); ctx.fx.wake?.(v.set(s.pos.x + Math.cos(b.a) * rr, 0, s.pos.z + Math.sin(b.a) * rr), 0.24 + Math.random() * 0.12 * far, (0.5 + Math.random() * 0.25) * fade); }
    if ((s.ripT -= dt) < 0) { s.ripT = 0.25 + Math.random() * 0.3; const p = near(); ctx.fx.ripple(p, 0.5 + Math.random() * 0.7); ctx.fx.wake?.(p, 0.12 + Math.random() * 0.22, 0.4); }
    // a fin or a tail slapping through
    if ((s.flickT -= dt) < 0) { s.flickT = 0.2 + Math.random() * 0.5; const p = near(); ctx.fx.splash(p, (0.1 + Math.random() * 0.25) * far); }
  }
  function leap(s, dt) {
    const L = s.leaper;
    if (!L) {
      if ((s.leapT -= dt) > 0) return;
      s.leapT = 1 + Math.random() * 2.5;
      const pool = small(); if (!pool.length) return;
      const f = pool[Math.floor(Math.random() * pool.length)], w = make(f.id, clamp(f.m[0] * 1.6, 0.22, 0.45)); if (!w) return;
      const a = Math.random() * 6.28; w.heading = a; w.pos.set(s.pos.x - Math.sin(a) * 0.5, -0.2, s.pos.z - Math.cos(a) * 0.5);
      w.vy = 2.7 + Math.random() * 1.1; w.vh = 1.1 + Math.random() * 0.9; w.wet = true; s.leaper = w; return;
    }
    L.vy -= 9.8 * dt; L.pos.y += L.vy * dt; L.pos.x += Math.sin(L.heading) * L.vh * dt; L.pos.z += Math.cos(L.heading) * L.vh * dt;
    L.pitch = Math.atan2(L.vy, L.vh); L.roll = Math.sin(ctx.time.t * 9) * 0.3; L.thrash = 0.8; L.speed = 1; L.pose(dt);
    const w = ctx.water.heightAt(L.pos.x, L.pos.z), under = L.pos.y < w;
    if (under !== L.wet) { L.wet = under; v.set(L.pos.x, w, L.pos.z); ctx.fx.splash(v, 0.25 + L.length * 0.5); ctx.fx.ripple(v, 0.9); if (under && v.distanceTo(ctx.player.pos) < 30) ctx.events.emit('sfx', { name: 'plop', volume: 0.35, pos: v.clone() }); }
    if (L.pos.y < w - 0.5) { L.dispose(); s.leaper = null; }
  }

  return {
    get spots() { return spots; }, get fish() { return fish; }, openWater, make,
    hotspotAt(x, z) { return spots.find(s => s.age > 0.5 && Math.hypot(x - s.pos.x, z - s.pos.z) < s.r) || null; },
    use(spot) { if (spot) spot.life = Math.min(spot.life, 4 + Math.random() * 6); }, // a caught fish calms the water
    scare(x, z, r = 3.5) { for (const f of fish) if (Math.hypot(f.pos.x - x, f.pos.z - z) < r) { f.mode = 'flee'; f.t = 1.2 + Math.random(); f.heading = Math.atan2(f.pos.x - x, f.pos.z - z); f.speed = 2.4; } },
    clear() { fish.forEach(f => f.dispose()); fish = []; spots.forEach(dropSpot); spots = []; spawnT = 0.6; spotT = 0.4; },
    // have the fish worker bake this place's fish ahead of the first one to swim by
    warm() {
      const here = FISH.filter(f => f.island === ctx.world.current?.id && f.rarity !== 'legendary');
      for (const f of here) wantFish(f.id);
      if (primer || !here.length) return;
      // one swimmer and one school kept out of sight from the start, so their shaders are compiled behind the loading
      // screen and not when the first fish shows up in play
      const one = createFish(here[0].id, { length: 0.2 }), few = createSchool(here[0].id, 1, { length: 0.2 });
      few.setAt(0, new THREE.Matrix4().makeScale(0.2, 0.2, 0.2));
      for (const o of [one.object, few.object]) { o.position.set(0, -40, 0); ctx.scene.add(o); }
      primer = [one, few]; ctx.pending?.add(one.ready);
    },
    set enabled(b) { enabled = b; },
    // lure: null or the Vector3 of something interesting in the water
    update(dt, lure) {
      if (!ctx.world.current || !enabled) return;
      const pp = ctx.player.pos;
      if ((spawnT -= dt) < 0) { spawnT = 0.7; if (fish.length < AMBIENT) addAmbient(); }
      if ((spotT -= dt) < 0) { spotT = 1.3; if (spots.length < 2) addSpot(); }
      for (let i = fish.length - 1; i >= 0; i--) {
        const f = fish[i]; f.t -= dt; f.life -= dt;
        const dp = Math.hypot(f.pos.x - pp.x, f.pos.z - pp.z);
        if (dp > 32 || (f.life < 0 && dp > 13)) { f.dispose(); fish.splice(i, 1); continue; }
        let want = f.heading + Math.sin(ctx.time.t * 0.37 + f.seed) * 0.5, cruise = 0.28 + f.length * 0.5, rate = 1.1;
        if (f.mode === 'flee') { cruise = 2.6; if (f.t < 0) f.mode = 'wander'; }
        else if (lure && Math.hypot(lure.x - f.pos.x, lure.z - f.pos.z) < 5.5) {
          // curious: circles the lure at a polite distance
          const dx = lure.x - f.pos.x, dz = lure.z - f.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), ring = 1.1 + (f.seed % 1) * 1.2;
          want = to + (d > ring ? 0.35 : 1.75) * (f.seed % 2 > 1 ? 1 : -1); rate = 2.2; f.depth = damp(f.depth, 0.75, 0.6, dt);
        }
        const look = 0.8 + f.length, ax = f.pos.x + Math.sin(want) * look, az = f.pos.z + Math.cos(want) * look;
        if (!wet(ax, az, 0.55 + f.length * 0.3)) { want = Math.atan2(pp.x - f.pos.x, pp.z - f.pos.z) + Math.PI + Math.sin(f.seed) * 0.8; rate = 3; if (!wet(f.pos.x + Math.sin(want) * look, f.pos.z + Math.cos(want) * look, 0.55)) want = f.heading + 2; }
        f.steer(want, rate, dt); f.speed = damp(f.speed, cruise * (0.8 + 0.4 * Math.sin(ctx.time.t * 0.7 + f.seed * 3)), f.mode === 'flee' ? 6 : 1.5, dt); f.go(dt); f.settle(dt); f.pose(dt);
      }
      for (let i = spots.length - 1; i >= 0; i--) {
        const s = spots[i], cast = ctx.state.gear('rod')?.stats.cast || 14; s.age += dt; s.life -= dt;
        if (Math.hypot(s.pos.x - pp.x, s.pos.z - pp.z) > cast + 14) s.life = Math.min(s.life, 1.5);
        circle(s, dt); disturb(s, dt); leap(s, dt);
        if (s.life <= 0) { dropSpot(s); spots.splice(i, 1); }
      }
    },
  };
}
