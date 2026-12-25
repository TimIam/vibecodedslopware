// The maths between the camera and the avatar. tracked.json is real tracker output for stills of a
// computer-made streamer: numbers only. "Flipped" is the same still seen in reverse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRecovery } from '../app/core/recovery.js';
import { createMotion, SETTINGS } from '../app/core/motion.js';
import { createAnimator, createSpring } from '../app/core/animate.js';
import { createLevel, shapeOf } from '../app/core/voice.js';
import { oneEuro } from '../app/core/filter.js';
import { merge, pack, NEUTRAL } from '../app/core/state.js';
import { pickMouth, pickEye } from '../app/core/faces.js';
import { MODELS } from '../app/models/index.js';
import { SLOTS, findGear } from '../app/core/gear-list.js';
import { SANTA, tall } from '../app/core/santa.js';

const T = JSON.parse(readFileSync(new URL('./fixtures/tracked.json', import.meta.url)));
function perform(name, { settings = {}, flip = '' } = {}) { // sit neutral for a second, then hold the pose
  const m = createMotion(), s = { ...SETTINGS, ...settings }; let t = 0, out; m.begin(0);
  for (; t < 1000; t += 33) { m.feed(T['neutral' + flip], t); m.update(t, s); }
  for (; t < 2400; t += 33) { m.feed(T[name + flip], t); out = m.update(t, s); }
  return out.state;
}
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a} is not near ${b}`);

test('sitting still means an avatar that sits still', () => {
  for (const flip of ['', 'Flipped']) { const s = perform('neutral', { flip }); for (const k of ['yaw', 'pitch', 'roll', 'x', 'mouth', 'blinkL', 'blinkR', 'expr', 'gazeX', 'tRoll', 'tYaw']) near(s[k], 0, 0.03, k); assert.equal(s.live, 1); }
});
test('he is a mirror: every direction, both ways round', () => {
  const a = perform('turn'), b = perform('turn', { flip: 'Flipped' }); assert.ok(a.yaw < -0.5, 'nose to image right goes screen left'); assert.ok(b.yaw > 0.5); near(a.yaw, -b.yaw, 0.1, 'symmetry');
  const w = perform('wink'), x = perform('wink', { flip: 'Flipped' }); assert.ok(w.blinkR > 0.8 && w.blinkL < 0.2); assert.ok(x.blinkL > 0.8 && x.blinkR < 0.2); assert.ok(w.mouth > 0.9);
  const h = perform('wave'), i = perform('wave', { flip: 'Flipped' }); assert.ok(h.limbs.RightForeArm[1] > 0.6 && !(h.limbs.LeftForeArm?.[1] > 0)); assert.ok(i.limbs.LeftForeArm[1] > 0.6 && !(i.limbs.RightForeArm?.[1] > 0));
  assert.ok(h.tRoll > 0.05 && i.tRoll < -0.05, 'the raised shoulder is the high one'); assert.ok(perform('down').pitch > 0.2); assert.ok(perform('down').brow > 0.4);
  const g = perform('scowl'), j = perform('scowl', { flip: 'Flipped' }); assert.ok(g.gazeX < -0.6 && j.gazeX > 0.6); assert.ok(g.pucker > 0.6 && g.brow < 0); assert.equal(j.expr, 2);
});
test('with the mirror off, left and right swap and nothing else does', () => {
  const on = perform('turn'), off = perform('turn', { settings: { mirror: false } }); near(on.yaw, -off.yaw, 0.01, 'yaw'); near(on.pitch, off.pitch, 0.01, 'pitch');
  assert.ok(perform('wink', { settings: { mirror: false } }).blinkL > 0.8); assert.ok(perform('wave', { settings: { mirror: false } }).limbs.LeftForeArm[1] > 0.6);
});
test('a blink is a blink, a smile is happy, a shout is not', () => {
  const b = perform('blink'); assert.ok(b.blinkL > 0.8 && b.blinkR > 0.8, `${b.blinkL} ${b.blinkR}`); assert.ok(b.mouth < 0.4);
  assert.equal(perform('wave').expr, 1); assert.notEqual(perform('wink').expr, 1); assert.equal(perform('wave', { settings: { autoReact: false } }).expr, 0);
});
test('body tracking can be off, and lost limbs relax', () => {
  assert.equal(perform('wave', { settings: { body: false } }).limbs, null);
  const m = createMotion(); let t = 0; m.begin(0); for (; t < 1000; t += 33) { m.feed(T.wave, t); m.update(t); } assert.ok(m.update(t).state.limbs); assert.equal(m.update(t + 700).state.limbs, null); assert.equal(m.update(t + 700).state.live, 0);
});

const center = { yaw: 0.025, pitch: -0.035, roll: 0.05, tx: 0, ty: 0, tz: -27 }, pose = (d = {}) => ({ ...center, ...d, jaw: 0.15, blinkL: 0, blinkR: 0 });
test('recentering uses a steady median and stores only the pose', () => {
  const r = createRecovery(); r.begin(0); for (const t of [0, 100, 200, 300, 400]) assert.equal(r.tick(t, pose()).savedPose, undefined);
  const s = r.tick(450, pose({ yaw: 0.06 })); assert.deepEqual(s.savedPose, center); assert.equal(s.calibrating, false);
});
test('a camera off to one side can still be centred, a profile cannot', () => {
  const r = createRecovery(); r.begin(0); let s; for (let t = 0; t <= 600; t += 50) s = r.tick(t, pose({ yaw: 0.42 })).savedPose || s; near(s.yaw, 0.42, 1e-6, 'side camera');
  const q = createRecovery(center); q.begin(0); for (let t = 0; t <= 4500; t += 90) assert.equal(q.tick(t, pose({ yaw: 0.91 })).savedPose, undefined); assert.equal(q.tick(4501, pose({ yaw: 0.91 })).warning, 'kept'); assert.deepEqual(q.neutral, center);
});
test('losing the face, or one bad frame, cannot move the centre or spike the pose', () => {
  const r = createRecovery(center); r.tick(0, pose()); assert.equal(r.tick(33, pose({ yaw: 2.1 })).raw.yaw, center.yaw); r.tick(66, null); assert.equal(r.tick(500, null).raw, null); assert.equal(r.tick(1700, null).warning, 'lost');
  assert.equal(r.tick(1733, pose()).raw, null); assert.deepEqual(r.tick(1766, pose()).raw, pose()); assert.deepEqual(r.neutral, center);
  const bad = createRecovery(center); assert.equal(bad.tick(0, pose({ tx: NaN })).raw, null); bad.reset(); assert.deepEqual(bad.neutral, center);
});
test('big fast head moves pass straight through', () => {
  const r = createRecovery(center); r.tick(0, pose()); for (const [t, d] of [[33, 0.35], [66, 0.7], [99, 1.05], [132, 0.7], [165, 0.35], [198, 0]]) { const e = pose({ yaw: center.yaw + d, pitch: center.pitch + d * 0.7 }); assert.deepEqual(r.tick(t, e).raw, e); }
});
test('the filter calms jitter without adding much lag', () => {
  const f = oneEuro(1.6, 3), rnd = (i) => Math.sin(i * 127.1) * 0.01; let out = []; for (let i = 0; i < 90; i++) out.push(f(rnd(i), i * 33)); const spread = (a) => Math.max(...a) - Math.min(...a);
  assert.ok(spread(out.slice(30)) < 0.02 * 0.55, 'jitter ' + spread(out.slice(30))); const g = oneEuro(1.6, 3); let t = 0; for (; t < 10; t++) g(0, t * 33); let n = 0; while (g(0.6, t * 33) < 0.5 && n < 30) { n++; t++; } assert.ok(n <= 5, `took ${n} frames`);
});
test('animation survives stalls, nonsense and long sessions', () => {
  const a = createAnimator(() => 0.5); a.set({ live: 1, yaw: 0.6, mouth: 1, expr: 2 }); for (const dt of [0, -5, NaN, 90, 1 / 60, 0.1, 1e9]) a.step(dt); for (let i = 0; i < 20000; i++) a.step(1 / 60);
  const flat = (o) => Object.values(o).flatMap((v) => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? flat(v) : [])); assert.ok(flat(a.pose).every(Number.isFinite)); near(a.pose.yaw, 0.6, 0.01, 'yaw');
  a.rest(); a.set({ expr: 0 }); for (let i = 0; i < 600; i++) { a.step(1 / 60); assert.ok(Math.abs(a.pose.yaw) < 0.75 && Math.abs(a.pose.pop) < 0.13); } const s = createSpring(300, 18); s.kick(2); for (let i = 0; i < 100; i++) assert.ok(Math.abs(s(0, 0.1)) < 1);
});
test('state from the wire is cleaned', () => {
  const s = merge({ ...NEUTRAL }, { yaw: 'x', mouth: Infinity, roll: 0.2, pitch: 1e9, __proto__: { a: 1 }, extra: 5, limbs: { LeftArm: [1, 0, NaN], RightArm: [0, -1, 0], Bogus: [1, 1, 1] } });
  assert.equal(s.yaw, 0); assert.equal(s.mouth, 0); assert.equal(s.roll, 0.2); assert.equal(s.pitch, 10); assert.equal(s.extra, undefined); assert.equal(s.limbs.LeftArm, null); assert.deepEqual(s.limbs.RightArm, [0, -1, 0]); assert.equal(s.limbs.Bogus, undefined);
  merge(s, null); merge(s, 'hi'); merge(s, []); assert.ok(JSON.stringify(pack({ ...s, limbs: perform('wave').limbs })).length < 1200);
});
test('drawn mouths and eyes do not flicker on the edge of a step', () => {
  let m = 0, changes = 0; for (let i = 0; i < 200; i++) { const n = pickMouth(m, 0.38 + 0.03 * Math.sin(i * 2.1), 0, 0); if (n !== m) changes++; m = n; } assert.ok(changes <= 2); let e = 0; changes = 0; for (let i = 0; i < 200; i++) { const n = pickEye(e, 0.58 + 0.05 * Math.sin(i * 1.7), 0); if (n !== e) changes++; e = n; } assert.ok(changes <= 3);
  assert.deepEqual([pickMouth(0, 0, 0, 0), pickMouth(0, 0.2, 0, 0), pickMouth(0, 0.5, 0, 0), pickMouth(0, 1, 0, 0), pickMouth(0, 0.1, 1, 0), pickMouth(0, 0, 0, 1)], [0, 1, 2, 3, 4, 5]);
});
test('a noisy room does not hold his mouth open, a voice does', () => {
  const l = createLevel(); let v; for (let i = 0; i < 900; i++) v = l(0.012 + 0.002 * Math.sin(i), 1, 1 / 30); assert.equal(v, 0, 'fan noise'); for (let i = 0; i < 8; i++) v = l(0.09, 1, 1 / 30); assert.ok(v > 0.5, 'speech ' + v); for (let i = 0; i < 15; i++) v = l(0.012, 1, 1 / 30); assert.equal(v, 0, 'closes');
  const spec = (f1, f2) => Float32Array.from({ length: 512 }, (_, i) => { const f = i * 47; return 10 * Math.log10(1e-9 + Math.exp(-(((f - f1) / 130) ** 2)) + 0.5 * Math.exp(-(((f - f2) / 200) ** 2))); });
  assert.ok(shapeOf(spec(320, 800), 47).round >= 0 && shapeOf(spec(300, 2300), 47).wide > 0.6, 'ee'); assert.ok(shapeOf(spec(330, 420), 47).round > 0.6, 'oo'); assert.ok(shapeOf(spec(750, 1200), 47).round < 0.1 && shapeOf(spec(750, 1200), 47).wide < 0.1, 'ah');
});
test('gear: every piece has a button address, and names never clash', () => {
  const server = readFileSync(new URL('../app/server.cjs', import.meta.url), 'utf8'), actions = [.../ACTIONS = new Set\(\[([\s\S]*?)\]\)/.exec(server)[1].matchAll(/'([\w-]+)'/g)].map((m) => m[1]), ids = SLOTS.flatMap((s) => s.items.map(([id]) => id));
  for (const id of [...ids, ...SLOTS.map((s) => s.id), 'bare', 'santa']) assert.ok(actions.includes(id), id); assert.equal(new Set([...actions, ...MODELS.map((m) => m.id)]).size, actions.length + MODELS.length);
  for (const s of SLOTS) { assert.ok(s.id in NEUTRAL && s.items.length <= 10); s.items.forEach(([id], i) => assert.deepEqual(findGear(id), { slot: s.id, n: i + 1 })); }
});
test('Santa hats: every avatar can wear them, and a taller pile asks for more room', () => {
  for (const m of MODELS.filter((x) => x.id !== 'amanita2')) assert.match(readFileSync(new URL(`../app/models/${m.id}/avatar.js`, import.meta.url), 'utf8'), /\bcrown(\(|:)/, m.id);
  const heights = SANTA.map(([, n]) => tall(n)); assert.equal(heights[0], 0); for (let i = 1; i < heights.length; i++) assert.ok(heights[i] > heights[i - 1] && heights[i] < 3); assert.equal(NEUTRAL.santa, 0);
});
test('every avatar in the list exists, with a picture', () => { for (const m of MODELS) for (const f of ['avatar.js', 'thumb.webp']) assert.ok(readFileSync(new URL(`../app/models/${m.id}/${f}`, import.meta.url)).length > 100, m.id + '/' + f); assert.equal(new Set(MODELS.map((m) => m.id)).size, MODELS.length); });
