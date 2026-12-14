// The adds' test scene: all twelve beside the boss on Level 1, spawned, idle, close, at the game camera, walking, attacking, dead.
//   node the-endgame-is-3d/tools/scenes.mjs --look real --gpu --port <port> --out <dir> --run the-endgame-is-3d/blender-real/adds_scene.js
// (the same without --look real is the toon look). Saves custom-<name>.png per stage; the report must show "errors": [].
const g = B.g, b = g.boss; b.x = 118; b.y = 96;
const K = ['skeleton','skel_tank','skel_melee','skel_caster','skel_healer','skel_rider','skel_king','necro','gnasher','spitter','skel_pig','skel_cow'];
const pos = K.map((k, i) => i < 7 ? [140 + i * 8, 106] : [142 + (i - 7) * 12, 92]);
const adds = K.map((k, i) => T.spawnAdd(g, k, pos[i][0], pos[i][1]));
const pin = () => adds.forEach((a, i) => { a.x = pos[i][0]; a.y = pos[i][1]; a.hp = a.maxhp; if (a.life != null) a.life = 20; if (a.kind === 'necro') a.charges = 2; a.mode = a.mode === 'run' || a.mode === 'leap' ? 'seek' : a.mode; });
const step = n => { for (let i = 0; i < n; i++) { B.step(1); pin(); } };
const wide = { x: 166, y: 101, dist: 60, pitch: 0.42, h: 3, yaw: 0.45 };
B.R.debugCam = wide;
step(2);
for (let i = 0; i < 60 && !K.every(k => B.models.add[k]); i++) await new Promise(r => setTimeout(r, 250));
const missing = K.filter(k => !B.models.add[k]);
adds.forEach(a => { a.t = 0.3; }); step(1); await S('spawn');
step(70); await S('idle');
const closes = { A: [148, 106], B: [164, 106], C: [182, 106], D: [148, 92], E: [172, 92], F: [190, 92] };
for (const [n, [x, y]] of Object.entries(closes)) { B.R.debugCam = { x, y, dist: 26, pitch: 0.3, h: 3.6, yaw: 0.7 }; step(1); await S('close' + n); }
// the game's own camera distance, from the south
B.R.debugCam = null; step(1); await S('game');
{ const p = B.R.project(166, 0, 100); B.zoom(p.x, p.y, 110); await window.__shotTo('gamezoom'); B.zoom(); }
B.R.debugCam = wide;
adds.forEach(a => Object.defineProperty(a, 'moving', { get: () => true, set() {}, configurable: true }));
step(22); await S('walk');
adds.forEach(a => { delete a.moving; a.moving = false; });
step(20);
adds.forEach(a => { a.swing = 0.3; }); step(3); await S('attack');
B.R.debugCam = { x: 160, y: 106, dist: 34, pitch: 0.3, h: 3.6, yaw: 0.7 }; B.shot(); await S('attack-close');
B.R.debugCam = wide;
step(40);
for (const a of adds) T.hurtAdd(g, a, 1e6);
B.step(18); await S('death-mid');
B.step(32); await S('death-end');
return { missing, files: K.map(k => B.models.add[k]?.file), adds: g.adds.length };
