// What a dungeon must get right on the screen, as far as it can be told without a browser.
//   node --test tools/cave-look.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
globalThis.innerWidth = 1600; globalThis.innerHeight = 900;
const THREE = await import('three'), { createRig, MODES } = await import('../js/camrig.js'), { inTheWay, glowGain } = await import('../js/cave-bits.js'), { sink } = await import('../js/cave-view.js'), { CAVE_GLSL, caveMaterial } = await import('../js/cave-light.js'), { DUNGEONS } = await import('../js/world.js'), { buildDungeon } = await import('../js/zone.js');

test('the minimap keeps its shape: the two axes of the world stay square to each other, never mirrored, in all three cameras', () => {
  for (const m of MODES) for (let yaw = 0; yaw < 6.28; yaw += 0.2) {
    const camera = new THREE.OrthographicCamera(-20, 20, 11, -11, 0.1, 400), rig = createRig({ camera, view: 26 }), hero = { x: 3, z: 4 }; rig.project(); rig.follow(0, { hero, snap: true }); rig.setMode(m); rig.face(yaw); rig.follow(0, { hero, eye: 1.62, snap: true });
    const [ax, ay] = rig.onScreen(1, 0), [bx, by] = rig.onScreen(0, 1), det = ax * by - ay * bx; assert.ok(det > 0.8, `${m} ${yaw.toFixed(1)}: ${det}`);
  }
});

const box = [1.72, 0, 3.4, -0.36, 0.36], cam = (x, y, z, tx, ty, tz) => { const c = new THREE.PerspectiveCamera(); c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.updateMatrixWorld(); return c; };
test('an arch knows when it hides the hero: behind it, not in front, not beside, and never through his own eyes', () => {
  for (const turn of [0, 0.7, 2, -1.4]) {
    const o = new THREE.Object3D(); o.position.set(10, 0, -5); o.rotation.y = turn; o.updateMatrixWorld(); const at = (x, z) => { const v = o.localToWorld(new THREE.Vector3(x, 0, z)); return { x: v.x, z: v.z }; };
    const see = (hero, eye, above) => { const h = at(...hero), e = at(eye[0], eye[2]); return inTheWay(o, box, h, cam(e.x, eye[1], e.z, h.x, 1, h.z), above); };
    assert.equal(see([0, -1.5], [0, 2, 3.5]), 1, 'third person, the arch between them'); assert.equal(see([0, 2], [0, 2, 7]), 0, 'he stands in front of it'); assert.equal(see([4, -1.5], [4, 2, 3.5]), 0, 'he stands beside it');
    assert.equal(see([0, -1.5], [0, 1.6, -1.5]), 0, 'first person'); assert.ok(see([0, -1], [0, 25, 20], true) > 0.3, 'from above, right behind it'); assert.equal(see([0, -8], [0, 25, 13], true), 0, 'from above, well behind it');
  }
});

test('the portal glows about as bright in a dark dungeon as in a light one', () => {
  const out = DUNGEONS.map(D => { const e = D.theme?.exposure || 1, g = glowGain({ exposure: e }); assert.ok(g > 0.3 && g <= 1, `${D.id} ${g}`); return e * g; });
  assert.ok(glowGain({ exposure: 1 }) === 1 && glowGain({ exposure: 1.6 }) * 1.6 <= 1.05 && glowGain({ exposure: 1.6 }) * 1.6 > 0.7); assert.ok(Math.max(...out) / Math.min(...out) < 1.6, out.join(' '));
});

test('a rock one can walk round has a top, not a hole: it keeps its height until no light falls on it any more', () => {
  assert.ok(sink(5, 9) < 0.06); const [, a, b] = fs.readFileSync(new URL('../js/cave-view.js', import.meta.url), 'utf8').match(/float cd = smoothstep\((-[\d.]+), (-[\d.]+), caveField/), lit = d => { const t = Math.min(1, Math.max(0, (-d - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let d = 0; d < 9; d += 0.05) if (sink(5, d) < 4.9) assert.ok(lit(d) < 0.02, `${d.toFixed(2)} m in it sinks in the light: ${lit(d)}`);
  let n = 0, deep = 0;
  for (const D of DUNGEONS) for (const seed of [7, 101, 102]) {      // patches of rock with ground all round them
    const f = buildDungeon(D.id, seed).floor, { w, h, rock } = f, was = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) { if (was[k] || rock[k] >= 0) continue; const q = [k]; was[k] = 1; let edge = false, most = 0; while (q.length) { const c = q.pop(), x = c % w, z = (c - x) / w; most = Math.max(most, -rock[c]); if (!x || !z || x === w - 1 || z === h - 1) edge = true; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + i, b = z + j; if (a >= 0 && b >= 0 && a < w && b < h && !was[a + b * w] && rock[a + b * w] < 0) { was[a + b * w] = 1; q.push(a + b * w); } } } if (!edge) { n++; if (most > 4.4) deep++; } }
  }
  assert.ok(n > 5, 'islands found: ' + n); assert.ok(deep < n / 2, `${deep} of ${n} islands are so thick that they sink at all`);
});

test('what is cut for the camera above has no jump in its height where the samples end', () => {
  const src = CAVE_GLSL.slice(CAVE_GLSL.indexOf('float caveCut')); assert.ok(!/lim = 9\.0/.test(src) && /lim = [\d.]+ \* k/.test(src), 'it starts from the line of sight, not from full height');
});

test('the Grand Closing knows how high its roof hangs over every corner of its grid, however far from any room', async () => {
  const { ceilY } = await import('../js/dungeons/grand_closing-view.js');
  for (const seed of [2, 6, 12, 13, 16, 22, 25, 31]) { const f = buildDungeon('raid_grand_closing', seed).floor, { w, h, ox, oz } = f, at = (g, x, z) => g[Math.round((z - oz) * 2) * w + Math.round((x - ox) * 2)];
    for (let j = 0; j < h; j += 6) for (let i = 0; i < w; i += 6) assert.ok(Number.isFinite(ceilY(f, at, ox + i / 2, oz + j / 2)), seed + ''); for (const i of [0, w - 1]) for (const j of [0, h - 1]) assert.ok(Number.isFinite(ceilY(f, at, ox + i / 2, oz + j / 2)), 'seed ' + seed); }
});

test('whatever stands in a cave opens where it would hide the hero from above; the ground and the walls do not', () => {
  const made = o => { const m = caveMaterial(new THREE.MeshStandardMaterial(), o), s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s, null); return [/hd\.z > 1\.1/.test(s.fragmentShader), m.customProgramCacheKey()]; };
  const [prop, a] = made({}), [cut, b] = made({ cut: true }), [ground, c] = made({ solid: true }), [wall] = made({ cut: true, cap: true }); assert.deepEqual([prop, cut, ground, wall], [true, true, false, false]); assert.equal(new Set([a, b, c]).size, 3, 'each has a program of its own');
});

test('in the Bone Pantry everybody is drawn smaller, so that its doors and halls look 30% roomier; nowhere else', () => {
  for (const D of DUNGEONS) assert.equal(buildDungeon(D.id, 7).floor.folk, D.id === 'dun_bone_pantry' ? 0.77 : 1, D.id);
});
