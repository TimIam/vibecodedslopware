// Is the crosshair honest, and does the camera behave? Runs the real camera.js and the real match, without a browser.
//   node tools/feel-check.mjs [--n 40] [--level id] [-v]        exit code 1 if something is out of bounds
//
// 1. Honest: on every level somebody runs about, stops, looks at a random place and throws, over both shoulders, through the eyes, standing and
//    crouched. We note where the middle of the screen pointed when the ball left the hand and measure how far off it is at 8, 15 and 25 m, and
//    whether it would have hit a person standing there with the crosshair on their chest (at 25 m: with the range mark of rig.mark() on it).
// 2. Smooth: long random runs past everything on the court. The camera must never be inside a prop, nor jump.
import * as THREE from '../vendor/three/build/three.module.js';
import { createCameraRig } from '../js/render/camera.js';
import { stickCurve } from '../js/input.js';
import { createSim, stepPlayer, flyBall, BTN, bodyHeight } from '../js/shared/sim.js';
import { LEVELS } from '../js/shared/levels/index.js';
import { MOVE, TICK } from '../js/shared/tune.js';
import { rng } from '../js/shared/rng.js';
import { ballFromPack, ballProps } from '../js/shared/physics.js';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; }, N = +opt('n', 40), only = opt('level', ''), V = args.includes('-v');
let bad = 0; const fail = t => { bad++; console.log('  FAIL ' + t); }, pct = (a, p) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN, f = (v, n = 2) => (v >= 0 ? ' ' : '') + v.toFixed(n);

function stage(levelId, seed) {
  const sim = createSim({ seed, levelId }), engine = { THREE, camera: new THREE.PerspectiveCamera(60, 16 / 9, .08, 900), scene: new THREE.Scene(), renderer: { domElement: { height: 1080 } } };
  const input = { yaw: 0, pitch: 0, first: false, left: false, aiming: false, lookedAt: -1e9, settings: { fov: 60, fovFirst: 74, motion: 1, arc: true }, tapped: () => false, setLook(y, p) { this.yaw = y; this.pitch = p; } };
  const app = { playing: true, me: 0, views: new Array(16).fill(null), input, world: sim.world, level: sim.level, state: sim.state, stage: null };
  const rig = createCameraRig(engine, app), st = sim.state; st.phase = 'fight'; st.phaseEnd = 1e9;
  // One quiet person a side in a far corner keeps the round going; everybody else is on the bench.
  for (const p of st.players) if (p.slot > 0) { if (p.team === 1 && p.slot === 8) { p.x = 16.4; p.z = 24.4; } else if (p.slot === 1) { p.x = -16.4; p.z = -24.4; } else p.alive = false; }
  const me = st.players[0]; let seq = 0;
  const view = (p, v = app.views[p.slot] || { ammo: [] }) => { for (const k of ['slot', 'team', 'x', 'y', 'z', 'vx', 'vz', 'yaw', 'pitch', 'act', 'actT', 'charge', 'crouch', 'rollX', 'rollZ', 'alive', 'view', 'q', 'ammo', 'builds', 'cool']) v[k] = p[k]; v.height = bodyHeight(p); return v; };
  return { sim, app, rig, input, engine, me, step(mx, mz, btn) {
    sim.setInput(0, { seq: ++seq, mx, mz, yaw: input.yaw, pitch: input.pitch, btn: btn | (input.first ? BTN.first : 0) | (input.left ? BTN.left : 0) }); sim.step(); const ev = sim.drain();
    app.views[0] = app.myView = view(me); for (const e of ev) rig.event(e); rig.update(1 / 60); engine.camera.updateMatrixWorld(true); return ev; } };
}
const eye = c => { const o = new THREE.Vector3(), d = new THREE.Vector3(); c.getWorldPosition(o); c.getWorldDirection(d); return { o, d }; };

console.log('1. Where the ball goes against where the crosshair was (metres; right of it and above it)');
const KINDS = [['right shoulder', 0, 0, 0], ['left shoulder', 0, 1, 0], ['first person', 1, 0, 0], ['right, crouched', 0, 0, 1]];
for (const levelId of Object.keys(LEVELS)) if (!only || only === levelId) {
  const dice = rng(77), s = stage(levelId, 5), all = {}; let blockedRight = 0, blockedWrong = 0, squeezed = 0;
  for (const [name, first, left, low] of KINDS) {
    const off = { 8: { x: [], y: [], hit: 0, n: 0 }, 15: { x: [], y: [], hit: 0, n: 0 }, 25: { x: [], y: [], hit: 0, n: 0 } };
    for (let i = 0; i < N; i++) {
      const { sim, me, input, rig, engine } = s; input.first = !!first; input.left = !!left; input.aiming = i % 3 === 0;
      me.x = (dice() - .5) * 30; me.z = -1.5 - dice() * 22; me.y = sim.world.ground(me.x, me.z); me.act = 'free'; me.actT = 0; me.stamina = 4; me.lock = 0; me.vx = me.vz = 0; me.cool = 0; const q = ballFromPack(i % 4 ? .85 : 2.2); me.ammo = [q]; sim.state.balls.length = 0;
      input.yaw = (dice() - .5) * 1.5; input.pitch = (dice() - .5) * .16; const mx = dice() * 2 - 1, mz = dice() * 2 - 1, crouch = low ? BTN.crouch : 0;
      for (let k = 0; k < 40; k++) s.step(mx, mz, crouch | (k > 4 && k < 9 && i % 5 === 0 ? BTN.roll : 0));
      for (let k = 0; k < 8; k++) s.step(0, 0, crouch); const yaw = input.yaw;
      for (let k = 0; k < 50; k++) { input.yaw = yaw + Math.sin(k * .2) * .05; s.step(0, 0, crouch | BTN.fire); }                       // still tracking somebody while winding up
      const blocked = rig.blocked; let ball = null, cross = eye(engine.camera), m25 = null;
      for (let k = 0; k < 12 && !ball; k++) { cross = eye(engine.camera); m25 = rig.mark(25); const e = s.step(0, 0, crouch).find(e => e.type === 'throw'); if (e) ball = { ...e.ball }; }
      if (!ball) { fail(levelId + ' no throw came'); continue; }
      const head = new THREE.Vector3(me.x, cross.o.y, me.z), aimSide = Math.abs((cross.o.x - me.x) * -Math.cos(input.yaw) + (cross.o.z - me.z) * Math.sin(input.yaw)); const tightSpot = !first && aimSide < .5; if (tightSpot) squeezed++;
      const flat = Math.hypot(cross.d.x, cross.d.z), fx = cross.d.x / flat, fz = cross.d.z / flat, start = (head.x - cross.o.x) * fx + (head.z - cross.o.z) * fz, r = ball.radius; let stop = null; const seen = {}, b = ball; const x0 = b.x, z0 = b.z;
      for (let t = 1; t < 240 && !b.burst; t++) {
        const px = b.x, py = b.y, pz = b.z; flyBall(b, sim.level, sim.state.tick + t, 0); if (!stop) { const h = sim.world.sweep(px, py, pz, b.x, b.y, b.z, r); if (h && h.kind !== 'ground') stop = Math.hypot(px - x0, pz - z0); }
        for (const D of [8, 15, 25]) { const a = (px - me.x) * fx + (pz - me.z) * fz, c = (b.x - me.x) * fx + (b.z - me.z) * fz; if (a < D && c >= D) { const k = (D - a) / (c - a), bx = px + (b.x - px) * k, by = py + (b.y - py) * k, bz = pz + (b.z - pz) * k, L = (start + D) / flat; seen[D] = { x: (bx - cross.o.x - cross.d.x * L) * -fz + (bz - cross.o.z - cross.d.z * L) * fx, y: by - cross.o.y - cross.d.y * L }; } }
      }
      if (blocked) blockedRight++; if (blocked && !(stop < 3.6)) blockedWrong++;
      for (const D of [8, 15, 25]) if (seen[D]) {
        const o = off[D], size = (D + start) / flat * 2 * Math.tan(engine.camera.fov * Math.PI / 360), mk = D === 25 && m25 ? m25 : { x: 0, y: 0 }, sx = seen[D].x - mk.x * size, sy = seen[D].y + mk.y * size; if (tightSpot) { if (Math.abs(seen[D].x) > (D > 20 ? .9 : .45)) fail(`${levelId} ${name} squeezed, ${D} m: ${f(seen[D].x)}`); continue; }
        o.x.push(seen[D].x); o.y.push(seen[D].y); o.n++;
        // a person with the crosshair on their chest, 1.1 m up; everything that counts is a capsule of hitRadius
        const y = 1.1 + sy, R = MOVE.hitRadius + r, dy = Math.max(0, y - (MOVE.height - MOVE.hitRadius), MOVE.hitRadius - y); if (Math.hypot(sx, dy) < R) o.hit++; else if (V) console.log('   miss', name, D, f(sx), f(y));
      }
    }
    all[name] = off;
  }
  console.log(`${LEVELS[levelId].name}`);
  for (const [name, off] of Object.entries(all)) {
    console.log('  ' + name.padEnd(17) + [8, 15, 25].map(D => { const o = off[D]; return `${D} m: ${f(pct(o.x, .5))} (${f(pct(o.x, .05))}..${f(pct(o.x, .95))}) up ${f(pct(o.y, .5))}  hit ${(100 * o.hit / o.n).toFixed(0)}%`; }).join('  | '));
    for (const [D, lim] of [[8, .28], [15, .28], [25, .9]]) { const w = Math.max(...off[D].x.map(Math.abs)); if (w > lim) fail(`${name}: ${w.toFixed(2)} m to the side at ${D} m`); }
    for (const [D, want] of [[8, 1], [15, 1], [25, .95]]) if (off[D].hit / off[D].n < want) fail(`${name}: only ${(100 * off[D].hit / off[D].n).toFixed(0)}% hit at ${D} m`);
  }
  console.log(`  no room beside the shoulder: ${squeezed} of ${N * 4}   "blocked" shown ${blockedRight} times, ${blockedWrong} wrongly`); if (blockedWrong) fail('blocked mark without anything in the way');
}

console.log('\n2. Running past everything, 100 s a level');
const inside = (c, x, y, z) => { if (c.t === 'cyl') return Math.max(Math.hypot(x - c.x, z - c.z) - c.r, c.y - y, y - c.y - c.h); const s = Math.sin(c.ry || 0), k = Math.cos(c.ry || 0), dx = x - c.x, dz = z - c.z; const q = [Math.abs(dx * k - dz * s) - c.hx, Math.abs(y - c.y) - c.hy, Math.abs(dx * s + dz * k) - c.hz]; return Math.max(...q) > 0 ? Math.hypot(...q.map(v => Math.max(0, v))) : Math.max(...q); };
for (const levelId of Object.keys(LEVELS)) if (!only || only === levelId) {
  const s = stage(levelId, 9), dice = rng(31), { me, input, engine, sim } = s; let close = 9, zoom = [], jump = [], turnV = 0, mx = 0, mz = 1, btn = 0, worst = '', was = null; me.z = -20;
  for (let t = 0; t < 6000; t++) {
    if (t % 45 === 0) { turnV = (dice() - .5) * 5; mx = dice() * 2 - 1; mz = dice() < .75 ? 1 : -1; btn = (dice() < .4 ? BTN.sprint : 0) | (dice() < .15 ? BTN.crouch : 0) | (dice() < .2 ? BTN.roll : 0); if (dice() < .06) input.left = !input.left; } if (Math.hypot(me.x, me.z + 12) > 14 && t % 45 === 20) turnV = 6;
    input.yaw += turnV / 60; input.pitch = Math.sin(t / 70) * .4; s.step(mx, mz, btn);
    const c = engine.camera.position, dist = Math.hypot(c.x - me.x, c.y - me.y - 1.8, c.z - me.z), side = [-Math.cos(input.yaw), Math.sin(input.yaw)], off = (c.x - me.x) * side[0] + (c.z - me.z) * side[1]; let d = 9; for (const k of sim.level.colliders) d = Math.min(d, inside(k, c.x, c.y, c.z)); if (d < close) { close = d; worst = `at ${f(c.x)},${f(c.y)},${f(c.z)}`; }
    if (was && t > 90) { zoom.push(Math.abs(dist - was.dist)); jump.push(Math.abs(off - was.off)); if (V && Math.abs(dist - was.dist) > .5) console.log('   jump', t, f(was.dist), '->', f(dist), 'turn', f(turnV, 1), 'at', f(me.x), f(me.z), 'cam', f(c.x), f(c.y), f(c.z), me.act); } was = { dist, off };
  }
  const z99 = pct(zoom, .99), z = Math.max(...zoom), j = Math.max(...jump), pops = zoom.filter(v => v > .5).length;
  console.log(`  ${LEVELS[levelId].name.padEnd(13)} nearest prop ${close.toFixed(2)} m   in/out per frame: 99% under ${z99.toFixed(3)}, worst ${z.toFixed(2)}, jumps over 0.5 m: ${pops} of ${zoom.length}   sideways worst ${j.toFixed(2)}`);
  if (close < .1) fail(`camera ${close.toFixed(2)} m from the inside of a prop ${worst}`); if (z99 > .3) fail('restless'); if (pops > 3) fail('pops');
}

console.log('\n3. Sticks'); { const a = stickCurve(.1, 0) * .1, b = stickCurve(.5, 0) * .5, c = stickCurve(1, 0), d = Math.hypot(.7071, .7071) * stickCurve(.7071, .7071); console.log(`  rest ${a.toFixed(2)}  half ${b.toFixed(2)}  full ${c.toFixed(2)}  full diagonal ${d.toFixed(2)}`); if (a !== 0 || !(b > .1 && b < .4) || c !== 1 || Math.abs(d - 1) > 1e-6) fail('stick curve'); }
console.log(bad ? `\n${bad} problem(s)` : '\nall good'); process.exit(bad ? 1 : 0);
