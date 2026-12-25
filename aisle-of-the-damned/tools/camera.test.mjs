// The camera's rules without a browser: the rig (js/camrig.js), the hand that turns it (js/cam-input.js) and what it leaves out (js/cull.js).
//   node --test tools/camera.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/three.module.js', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : next(s, c)) });
globalThis.innerWidth = 1600; globalThis.innerHeight = 900;
const THREE = await import('three'), { createRig, LENS, MODES, ZOOM, FOV } = await import('../js/camrig.js'), { createLook, SPEED } = await import('../js/cam-input.js'), Cull = await import('../js/cull.js'), { under } = await import('../js/pick.js'), { solidOf, wayOut } = await import('../js/cam-solid.js');

const VIEW = 26, near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} is not ${b}`), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function make(mode = 'classic', at = { x: 12, z: -7 }) {
  const camera = new THREE.OrthographicCamera(-20, 20, 11, -11, 0.1, 400), rig = createRig({ camera, view: VIEW }), hero = { ...at };
  rig.project(); rig.follow(0, { hero, snap: true }); rig.setMode(mode); const s = (o = {}) => { rig.follow(o.dt ?? 0, { hero, eye: 1.62, snap: true, ...o }); camera.updateMatrixWorld(); }; s();
  return { camera, rig, hero, follow: s, run(t, o = {}) { for (let i = 0; i < t * 60; i++) s({ dt: 1 / 60, snap: false, ...o }); } };
}
const screen = (c, x, y, z) => { const v = new THREE.Vector3(x, y, z).project(c); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z]; };
const YAWS = [0, 0.4, Math.PI / 4, 1.9, Math.PI, -2.2, -0.7];

test('each mode has its lens, and the hero is in the picture or behind the eye', () => {
  for (const m of MODES) {
    const { camera, rig, hero } = make(m); assert.equal(rig.mode, m); assert.equal(rig.lens, m); assert.equal(camera.isOrthographicCamera, m === 'classic'); assert.equal(!!camera.isPerspectiveCamera, m !== 'classic');
    if (m === 'first') { near(camera.position.x, hero.x); near(camera.position.z, hero.z); near(camera.position.y, 1.62); continue; }
    const [x, y, z] = screen(camera, hero.x, 1, hero.z); assert.ok(z < 1 && x > 600 && x < 1000 && y > 200 && y < 760, `${m}: ${x}, ${y}`);
  }
});
test('W walks up the screen, D to the right, in every mode at any yaw', () => {
  for (const m of MODES) for (const yaw of YAWS) {
    const { camera, rig, hero, follow } = make(m); rig.face(yaw, m === 'classic' ? null : 0.3); follow();
    const c = [hero.x + rig.heading[0] * 6, hero.z + rig.heading[1] * 6], from = screen(camera, c[0], 0, c[1]);
    for (const [sx, sy, name] of [[0, -1, 'W'], [0, 1, 'S'], [1, 0, 'D'], [-1, 0, 'A']]) {
      const [dx, dz] = rig.step(sx, sy); near(Math.hypot(dx, dz), 1); const to = screen(camera, c[0] + dx, 0, c[1] + dz), ex = to[0] - from[0], ey = to[1] - from[1];
      if (sx) assert.ok(Math.sign(ex) === sx && Math.abs(ey) < 0.02 * Math.abs(ex) + 0.5, `${m} ${yaw} ${name}: ${ex}, ${ey}`); else assert.ok(Math.sign(ey) === sy && Math.abs(ex) < 0.02 * Math.abs(ey) + 0.5, `${m} ${yaw} ${name}: ${ex}, ${ey}`);
    }
  }
});
test('the arrows on the screen (minimap, quest arrow) point where the thing is', () => {
  for (const m of MODES) for (const yaw of YAWS) { const { rig } = make(m); rig.face(yaw); const [fx, fz] = rig.heading; let [r, d] = rig.onScreen(fx * 9, fz * 9); near(r, 0); near(d, -1); [r, d] = rig.onScreen(-fz * 9, fx * 9); near(r, 1); near(d, 0); }
});
test('a point on the ground goes to the screen and comes back the same', () => {
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  for (const m of MODES) for (const yaw of YAWS) {
    const { camera, rig, hero, follow } = make(m); rig.face(yaw, m === 'classic' ? null : 0.35); follow(); const [fx, fz] = rig.heading;
    for (const [ahead, side] of [[4, 0], [7, 2], [9, -3]]) {
      const x = hero.x + fx * ahead - fz * side, z = hero.z + fz * ahead + fx * side, [sx, sy] = screen(camera, x, 0, z);
      ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2), camera); assert.ok(ray.ray.intersectPlane(plane, hit)); near(hit.x, x, 1e-3, m); near(hit.z, z, 1e-3, m);
    }
  }
});
test('turning: right looks right, down looks down, and never over the top', () => {
  for (const m of ['third', 'first']) {
    const { rig, follow, camera } = make(m), y = rig.yaw, d0 = new THREE.Vector3(), d1 = new THREE.Vector3(); camera.getWorldDirection(d0); rig.look(0.3, 0); near(wrap(rig.yaw - y), -0.3); follow(); camera.getWorldDirection(d1);
    assert.ok(new THREE.Vector3().crossVectors(d0, d1).y < 0, 'to the right'); const h = d1.y; rig.look(0, 0.2); follow(); camera.getWorldDirection(d1); assert.ok(d1.y < h);
    rig.look(0, 99); near(rig.pitch, LENS[m].hi); rig.look(0, -99); near(rig.pitch, LENS[m].lo); follow(); assert.ok(Number.isFinite(camera.position.y));
  }
  const { rig, run } = make('classic'); rig.look(1.4, 0.5); near(wrap(rig.yaw - Math.PI / 4), -1.4); rig.north(); run(1); near(wrap(rig.yaw - Math.PI / 4), 0, 1e-3);
});
test('the wheel: zoom from above, distance behind, all the way in to the eyes and out again', () => {
  const a = make('classic'); for (let i = 0; i < 40; i++) a.rig.wheel(-100); a.run(2); near(a.rig.zoom, ZOOM.max, 1e-3); assert.equal(a.rig.mode, 'classic');
  const { rig, run, camera, hero } = make('third'), said = []; rig.onMode = m => said.push(m);
  for (let i = 0; i < 40 && rig.mode === 'third'; i++) { rig.wheel(-100); run(0.1); } assert.equal(rig.mode, 'first'); run(1); near(Math.hypot(camera.position.x - hero.x, camera.position.z - hero.z), 0, 1e-3);
  rig.wheel(100); assert.equal(rig.mode, 'third'); run(1); assert.ok(rig.reach >= LENS.third.min); for (let i = 0; i < 40; i++) rig.wheel(100); run(2); near(rig.dist, LENS.third.max, 0.01); assert.deepEqual(said, ['first', 'third']);
});
test('a swoop from one mode to another arrives, without a jump on the way', () => {
  for (const from of MODES) for (const to of MODES) if (from !== to) {
    const { rig, run, camera, follow } = make(from); rig.setMode(to, false); let last = null;
    for (let i = 0; i < 60; i++) { follow({ dt: 1 / 60, snap: false }); if (rig.lens !== 'classic') { if (last) assert.ok(camera.position.distanceTo(last) < 6, `${from} to ${to}: ${camera.position.distanceTo(last)} m in a frame`); last = camera.position.clone(); } else last = null; }
    run(0.5); assert.equal(rig.lens, to); assert.equal(rig.swooping, false);
  }
});
test('a shop keeps its framed camera and gives the player back his own', () => {
  for (const m of MODES) {
    const { rig, follow } = make(m); rig.look(1, 0); follow(); const y = rig.yaw, shop = { x: 0, z: 0, zoom: 1 };
    follow({ shop }); assert.equal(rig.lens, 'classic'); near(rig.yaw, Math.PI / 4); rig.look(0.5, 0); near(rig.yaw, Math.PI / 4); assert.equal(rig.mode, m); follow(); assert.equal(rig.lens, m); near(rig.yaw, y);
  }
});
test('a wall behind the hero brings the camera in at once and lets it out slowly; it never goes under the ground', () => {
  const { rig, run, hero, camera } = make('third'); rig.clear = () => 0.4; run(0.5); assert.ok(rig.reach < rig.dist * 0.45); rig.clear = null; run(0.1); assert.ok(rig.reach < rig.dist * 0.75); run(3); near(rig.reach, rig.dist, 0.05);
  rig.ground = () => 0; rig.look(0, -99); run(1); assert.ok(camera.position.y > 0.2, 'y ' + camera.position.y); assert.ok(Math.hypot(camera.position.x - hero.x, camera.position.z - hero.z) > 0.3);
});
// a wall this far behind him (his own way back, +z), and a roof 2.88 m over his eyes
const backed = (gap = 0.08) => (x0, y0, z0, x1, y1, z1) => Math.min(1, gap / Math.max(1e-6, z1 - z0), 2.88 / Math.max(1e-6, y1 - y0));
const pitchOf = c => { const d = new THREE.Vector3(); c.getWorldDirection(d); return -Math.asin(d.y); };
test('with no room behind it the camera goes up over the hero, who stays in the picture, with a crosshair too', () => {
  for (const at of [{}, { pitch: 0 }, { shoulder: 0.62 }, { gap: 0.5, shoulder: 0.62 }]) {
    const { rig, run, hero, camera } = make('third'); rig.face(0, at.pitch ?? 0.3); rig.shoulder = at.shoulder || 0; rig.clear = backed(at.gap); run(3);
    assert.ok(rig.reach > 1.1 && rig.near > 0.95, `reach ${rig.reach}, ${rig.near} m from him`); assert.ok(camera.position.z - hero.z < (at.gap || 0.2) && camera.position.y > 2.6 && camera.position.y < 4.6, `camera ${camera.position.z - hero.z} back, ${camera.position.y} up`);
    const [x, y, z] = screen(camera, hero.x, 1.5, hero.z); assert.ok(z < 1 && Math.abs(x - 800) < 330 && y > 450 && y < 880, `hero at ${x}, ${y}`); const [, ahead] = screen(camera, hero.x, 0, hero.z - 4); assert.ok(ahead < 450, 'the way ahead at ' + ahead);
    assert.equal(rig.pitch, at.pitch ?? 0.3); rig.clear = null; run(5); near(rig.reach, rig.dist, 0.05); near(rig.tilt, 0, 1e-3); near(pitchOf(camera), rig.pitch, 1e-3); near(camera.position.y, 1.62 + rig.dist * Math.sin(rig.pitch), 0.05);
  }
});
test('what the camera helps is slow: it never throws the view, however suddenly the wall comes and goes', () => {
  for (const shoulder of [0, 0.62]) {
    const { rig, run, camera } = make('third'); rig.face(0, 0.3); rig.shoulder = shoulder; run(1); let was = pitchOf(camera), v = 0, most = 0, jerk = 0;
    for (let i = 0; i < 900; i++) { rig.clear = i % 300 < 120 ? backed() : null; run(1 / 60); const p = pitchOf(camera), d = p - was; most = Math.max(most, Math.abs(d)); jerk = Math.max(jerk, Math.abs(d - v)); v = d; was = p; } assert.ok(most < 0.035, `${most} radians in a frame`); assert.ok(jerk < 0.01, 'jerk ' + jerk);
    // a bump one walks past, a fifth of a second of wall, does not tilt it at all to speak of
    rig.clear = null; run(4); rig.clear = backed(); run(0.2); rig.clear = null; let off = 0; for (let i = 0; i < 90; i++) { run(1 / 60); off = Math.max(off, Math.abs(pitchOf(camera) - 0.3)); } assert.ok(off < 0.12, 'a bump tilts it by ' + off);
  }
});
test('the player\'s own mouse moves the view as ever, under the help too, and somebody who looks up is not turned down', () => {
  const { rig, run, camera } = make('third'); rig.face(0, 0.3); rig.clear = backed(); run(3); assert.ok(rig.tilt > 0.3); for (const dy of [-0.004, -0.2, 0.1, -0.3]) { const p = pitchOf(camera); rig.look(0, dy); run(1 / 60); near(pitchOf(camera) - p, dy, 0.012); run(1); near(pitchOf(camera) - p, dy, 0.03, 'and it stays there'); }
  const up = make('third'); up.rig.face(0, -0.6); up.rig.clear = backed(); up.run(3); near(pitchOf(up.camera), -0.6, 1e-3); assert.ok(up.rig.near > 0.9, 'over his head, not in it');
});
test('nowhere to go at all: the camera is close, never through the wall', () => {
  const { rig, run, hero, camera } = make('third'); rig.face(0, 0.3); rig.inside = (x, y, z) => z - hero.z > 0.4; run(1); rig.clear = (x0, y0, z0, x1, y1, z1) => Math.min(1, 0.3 / Math.hypot(x1 - x0, y1 - y0, z1 - z0)); for (let i = 0; i < 60; i++) { run(1 / 60); assert.ok(camera.position.z - hero.z <= 0.4 + 0.09, 'in the wall at frame ' + i + ': ' + (camera.position.z - hero.z)); }
});
test('no room behind and none overhead: the camera goes round to the open side, and back when there is room', () => {
  const { rig, run, hero, camera } = make('third'); rig.face(0, 0.3); rig.clear = (x0, y0, z0, x1, y1, z1) => { const a = Math.atan2(x1 - x0, z1 - z0); return a > 0.4 && a < 1.6 ? Math.min(1, 0.7 / Math.max(1e-6, y1 - y0)) : 0.05; }; run(3);      // (a roof 0.7 m over his eyes)
  assert.ok(rig.reach > 1.1, 'reach ' + rig.reach); const [x, y, z] = screen(camera, hero.x, 1.2, hero.z); assert.ok(z < 1 && Math.abs(x - 800) < 330 && y > 300 && y < 880, `hero at ${x}, ${y}`); assert.equal(rig.yaw, 0, 'forward stays'); const d = new THREE.Vector3(); camera.getWorldDirection(d); assert.ok(Math.abs(Math.atan2(d.x, -d.z)) < 0.35, 'and the view turns a little at most'); rig.clear = null; run(4); near(camera.position.x, hero.x, 0.05);
});
test('the shoulder it looks over is given up where that side is shut', () => {
  const { rig, run, hero, camera } = make('third'); rig.face(0, 0.1); rig.shoulder = 0.62; run(1); near(camera.position.x - hero.x, 0.62, 0.02); rig.clear = (x0, y0, z0, x1) => (x1 - x0 > 0.3 ? 0.3 / (x1 - x0) : 1); run(3); assert.ok(camera.position.x - hero.x < 0.3 && rig.reach > 2.5, `${camera.position.x - hero.x} aside, reach ${rig.reach}`); rig.clear = null; run(3); near(camera.position.x - hero.x, 0.62, 0.02);
});
test('the walls as they are drawn stop the camera, a root over its way too, and what is no wall does not', () => {
  const box = (name, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.name = name; m.position.set(x, y, z); return m; };
  const at = { w: 40, h: 40, cell: 0.5, ox: -10, oz: -10 }, s = solidOf([box('cave-wall', 20, 4, 0.02, 0, 2, 3), null, box('cave:barrel', 1, 4, 1, 0, 2, -3)], at);
  assert.ok(s(0, 1, 3)); assert.ok(s(1.3, 3.8, 3)); assert.ok(!s(0, 1, 2)); assert.ok(!s(0, 1, -2.5), 'a barrel thins out by itself'); assert.ok(!s(0, 9, 3)); assert.ok(!s(99, 1, 99));
  for (let k = 0; k < 60; k++) { const a = -1 + k / 30, d = 5 * wayOut(s, 0, 1.7, 0, Math.sin(a) * 5, 2.4, Math.cos(a) * 5), wall = 3 / Math.cos(a) * Math.hypot(5, 0.7) / 5; if (wall < 5) assert.ok(d < wall && d > wall - 0.9, `at ${a}: ${d} of ${wall}`); }
  assert.equal(wayOut(s, 0, 1.7, 0, 0, 2.4, -5), 1); const low = solidOf([box('cave:roots', 6, 0.1, 0.1, 0, 2.1, 2)], at), q = 5 * wayOut(low, 0, 1.7, 0, 0, 3.4, 4.7); assert.ok(q < 5, 'the eyes see over the root, the shoulders do not: ' + q);
});
test('left alone the camera brings a boss into view, and never while the player turns it', () => {
  const { rig, run, hero } = make('third'); rig.face(0, 0.3); const frame = { pts: [{ x: hero.x, y: 2, z: hero.z + 12 }], bias: 0, margin: 4, minZoom: 0.85 };      // right behind the player
  for (let i = 0; i < 180; i++) { rig.look(1e-9, 0); run(1 / 60, { frame }); } near(rig.yaw, 0, 1e-4); run(8, { frame }); const off = Math.abs(wrap(rig.yaw - Math.atan2(0, -12))); assert.ok(off < 0.6, 'off by ' + off);
  const b = make('third'); b.rig.turn = false; b.rig.face(0, 0.3); b.run(6, { frame }); near(b.rig.yaw, 0);
});
test('the field of view stays in its limits', () => { const { rig, camera } = make('first'); rig.fov = 300; near(camera.fov, FOV.max); rig.fov = 10; near(camera.fov, FOV.min); rig.fov = 74; near(camera.fov, 74); });

function hand(mode, prefs = {}) {
  const on = {}, win = { innerWidth: 1600, innerHeight: 900, addEventListener: (k, f) => (on[k] ??= []).push(f) }, taps = [], turns = []; let north = 0, t = 0, busy = false, lock = null;
  const doc = { get pointerLockElement() { return lock; }, addEventListener: win.addEventListener, exitPointerLock() { lock = null; fire('pointerlockchange'); } }, canvas = { classList: { toggle() {} }, requestPointerLock() { lock = canvas; fire('pointerlockchange'); } };
  const fire = (k, e = {}) => { for (const f of on[k] || []) f({ preventDefault() {}, ...e }); };
  const look = createLook({ canvas, doc, win, now: () => t, rig: { lens: mode, look: (x, y) => turns.push([x, y]), north: () => north++ }, prefs: { get: k => prefs[k] }, busy: () => busy, tap: e => taps.push(e) });
  return { look, fire, canvas, taps, turns, later: ms => (t += ms), busy: v => (busy = v), north: () => north, move: (x, buttons = 0, y = 0) => fire('mousemove', { movementX: x, movementY: y, clientX: 500 + x, clientY: 400 + y, buttons }) };
}
test('a right click without a drag is a click; a drag turns and clicks nothing', () => {
  for (const m of ['third', 'first']) {
    const h = hand(m); assert.equal(h.look.down({ button: 2, clientX: 500, clientY: 400 }), true); h.move(2, 2); h.fire('mouseup', { button: 2 }); assert.equal(h.taps.length, 1); assert.equal(h.taps[0].button, 2); assert.equal(h.turns.length, 0);
    h.look.down({ button: 2, clientX: 500, clientY: 400 }); h.move(30, 2); h.move(10, 2); assert.ok(h.look.turning); h.fire('mouseup', { button: 2 }); assert.equal(h.taps.length, 1); assert.ok(h.turns.length >= 2); assert.equal(h.look.turning, false);
    assert.equal(h.look.down({ button: 0 }), false);
  }
  assert.equal(hand('classic').look.down({ button: 2 }), false, 'from above the right button attacks at once');
});
test('Alt turns the camera in every mode, and a double tap goes back north', () => {
  for (const m of MODES) {
    const h = hand(m); h.fire('keydown', { key: 'Alt' }); h.move(20); h.fire('keyup', { key: 'Alt' }); h.move(20); assert.equal(h.turns.length, 1); near(h.turns[0][0], 20 * SPEED);
    h.later(1000); for (let i = 0; i < 2; i++) { h.fire('keydown', { key: 'Alt' }); h.fire('keyup', { key: 'Alt' }); h.later(120); } assert.equal(h.north(), 1); h.fire('keydown', { key: 'Alt' }); h.fire('blur'); h.move(9); assert.equal(h.turns.length, 1);
  }
});
test('mouse look takes the pointer and gives it to an open window; sensitivity and invert count', () => {
  const h = hand('first', { camLook: true, camSens: 2, camInvert: true }); assert.equal(h.look.down({ button: 0 }), true); assert.ok(h.look.locked); h.move(10, 0, 10); near(h.turns[0][0], 20 * SPEED); near(h.turns[0][1], -20 * SPEED); assert.deepEqual(h.look.at({ clientX: 3, clientY: 3 }), [800, 450]);
  assert.equal(h.look.down({ button: 0 }), false, 'then a click is a click'); h.busy(true); h.look.tick(0.1); assert.equal(h.look.locked, false); h.busy(false); h.look.tick(0.1); assert.ok(h.look.locked);
  assert.equal(hand('classic', { camLook: true }).look.down({ button: 0 }), false);
});
test('the browser menu stays shut for a right press that began on the world, in every mode, wherever it ends, and open in a text field', () => {
  for (const m of MODES) for (const locked of [false, true]) {
    const h = hand(m, { camLook: locked }), slot = { closest: () => null }, chat = { closest: q => (q.includes('input') ? {} : null) }; let heard;
    const menu = target => { let shut = false; heard = true; h.fire('contextmenu', { target, preventDefault: () => (shut = true), stopPropagation: () => (heard = false) }); return shut; };
    const press = target => { h.fire('mousedown', { button: 2, target, clientX: 500, clientY: 400 }); if (target === h.canvas) h.look.down({ button: 2, target, clientX: 500, clientY: 400 }); }, drag = () => { h.move(30, 2); h.move(30, 2); }, up = () => h.fire('mouseup', { button: 2 });
    if (locked && m !== 'classic') { h.look.down({ button: 0 }); assert.ok(h.look.locked); }
    h.later(5000); assert.equal(menu(slot), true, 'a panel'); assert.equal(heard, true); assert.equal(menu(chat), false, m + ': a text field keeps its own');
    press(h.canvas); drag(); h.fire('keydown', { key: 'w' }); h.later(4000); up(); h.later(900); assert.equal(menu(chat), true, m + ': the end of a press on the world, however long and late'); assert.equal(heard, false);
    press(h.canvas); drag(); up(); assert.equal(menu(slot), true); assert.equal(heard, false, 'the slot it ends on hears nothing'); press(h.canvas); up(); assert.equal(menu(h.canvas), true, 'a click'); assert.equal(heard, true);
    press(chat); up(); assert.equal(menu(chat), false, m + ': right after it, a right click in the chat'); press(slot); up(); assert.equal(menu(slot), true); assert.equal(heard, true, 'a right click on a slot is one');
    press(h.canvas); up(); h.fire('keydown', { key: 'ContextMenu' }); assert.equal(menu(chat), false, 'the menu key');
  }
});
test('a click counts anywhere on a body, the nearer of two is meant, and never one behind a wall', () => {
  for (const m of ['third', 'first']) {
    const { camera, rig, hero, follow } = make(m); rig.face(0, 0.05); follow(); const project = (x, y, z) => { const [a, b, c] = screen(camera, x, y, z); return [a, b, c < 1]; };
    const near1 = { id: 'near', z: hero.z - 3 }, far = { id: 'far', z: hero.z - 7 }, side = { id: 'side', x: hero.x + 2.5, z: hero.z - 4 }, list = [far, near1, side], bodies = o => [{ x: o.x ?? hero.x, z: o.z, top: 1.8 }];
    const at = (o, y, more = {}, l = list) => under(l, ...project(o.x ?? hero.x, y, o.z).slice(0, 2), { bodies, project, eye: camera.position, ...more })?.it.id;
    for (const y of [0.2, 0.6, 1.3, 1.7]) { assert.equal(at(near1, y), 'near', `${m} at ${y} m`); assert.equal(at(side, y), 'side', `${m} at ${y} m`); }
    assert.equal(at(near1, 1.2, { blocked: (x, y, z) => z === near1.z }), 'far', 'a wall in front of the nearer one'); assert.equal(at(far, 1.2, { far: 1 }), undefined, 'too far off'); assert.equal(at(near1, 1.2, { near: camera.position.z - near1.z + 0.5 }), 'far', 'one right at the camera'); assert.equal(at(near1, 5), undefined, 'over its head');
    assert.equal(at(near1, 1.2, { bodies: o => (o.id === 'near' ? [] : bodies(o)) }), 'far', 'what has no body (a hidden prompt) is not there'); const tiny = { id: 'tiny', z: hero.z - 40 }; assert.equal(under([tiny], project(hero.x, 0.3, tiny.z)[0] + 18, project(hero.x, 0.3, tiny.z)[1], { bodies: o => [{ x: hero.x, z: o.z, top: 0.4 }], project, eye: camera.position })?.it.id, 'tiny', 'a small thing far off keeps its few pixels');
    assert.equal(at({ z: hero.z + 9 }, 1, {}, [{ id: 'behind', z: hero.z + 9 }]), undefined, 'behind the camera');
  }
});
test('culling keeps what is in the picture, and what throws a shadow into it', () => {
  const sun = new THREE.Vector3(0.5, 0.6, 0.3).normalize();
  for (const m of MODES) for (const yaw of YAWS) {
    const { camera, rig, hero, follow } = make(m); rig.face(yaw, m === 'classic' ? null : 0.1); follow(); Cull.aim(camera, sun, false, 120); assert.equal(Cull.inWorld(), true); const [fx, fz] = rig.heading, box = (a, s) => { const g = new THREE.Group(), o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); g.add(o); g.position.set(hero.x + fx * a - fz * s, 0.5, hero.z + fz * a + fx * s); Cull.watch(g, o, new THREE.Vector3(), 0.9); g.updateMatrixWorld(true); return g; };
    assert.equal(Cull.isOut(box(5, 0)), false, m + ' ahead'); assert.equal(Cull.isOut(box(-60, 0)), true, m + ' behind'); assert.equal(Cull.isOut(box(300, 0)), true, m + ' beyond the haze'); assert.equal(Cull.isOut(box(5, 60)), true, m + ' far aside');
  }
  Cull.aim(null); assert.equal(Cull.inWorld(), false);
});
