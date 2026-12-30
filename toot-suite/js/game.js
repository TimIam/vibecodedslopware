import * as THREE from "../three.module.js";
import { loadPaper, picture, rect, sizeOf, iconURL, Paper, canvasTexture, board, snip, word } from "./paper.js";
import * as snd from "./sound.js";
import { ACTS } from "./acts.js";

// ---- feel ----
export const FEEL = { run: 6.6, accel: 52, stop: 62, jump: 13.4, gravity: 36, cut: 0.45, coyote: 0.1, buffer: 0.13, flip: 15, tootReach: 3.5, tootWait: 0.42, sideRun: 0.45, crawl: 0.28, glide: 3.4, climb: 3.8, depth: 0.7, turnWait: 0.2, turnTime: 0.6, safe: 1.5, lives: 4 };
const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---- the theatre ----
const canvas = $("#stage"), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120d0b); scene.fog = new THREE.Fog(0x120d0b, 32, 54);
const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 80); cam.rotation.order = "YXZ"; scene.add(cam);
const amb = new THREE.HemisphereLight(0xfff4e0, 0x6b5a48, 1.75), lamp = new THREE.DirectionalLight(0xfff0d6, 2.1); scene.add(amb, lamp, lamp.target);
lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); Object.assign(lamp.shadow.camera, { left: -15, right: 15, top: 13, bottom: -7, near: 1, far: 45 }); lamp.shadow.bias = -0.0015; lamp.shadow.normalBias = 0.02;
const velvet = canvasTexture(512, 512, (c, w, h) => { for (let x = 0; x < w; x++) { const f = 0.5 + 0.5 * Math.sin(x / w * TAU * 7) * 0.8 + 0.1 * Math.sin(x / w * TAU * 19); c.fillStyle = `rgb(${50 + f * 105},${12 + f * 18},${14 + f * 16})`; c.fillRect(x, 0, 1, h); } const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0008"); g.addColorStop(0.3, "#0000"); g.addColorStop(0.9, "#0000"); g.addColorStop(0.93, "#d9b25a"); g.addColorStop(0.97, "#a07a2c"); g.addColorStop(1, "#5c4215"); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const drape = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: velvet, depthTest: false, fog: false })); m.renderOrder = 10; m.userData.s = s; cam.add(m); return m; });
const valance = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: velvet.clone(), depthTest: false, fog: false })); valance.material.map.wrapS = THREE.RepeatWrapping; valance.material.map.repeat.set(2, 1); valance.renderOrder = 11; cam.add(valance);
let open = 0, openTo = 0, viewH = 1, viewW = 1;
let sharp = 2, slow = 0; // sharpness steps down on a device that can't keep up (see frame)
function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, sharp)); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); viewH = 2 * Math.tan(cam.fov * Math.PI / 360) * 5; viewW = viewH * cam.aspect; }
new ResizeObserver(() => { size(); if (A) draw(); }).observe(canvas);
{ const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (Math.random() - 0.5) * 190; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); $("#film").style.backgroundImage = `url(${c.toDataURL()})`; }

// ---- shared card stock ----
const cardboard = canvasTexture(256, 128, (c, w, h) => { c.fillStyle = "#a98a5f"; c.fillRect(0, 0, w, h); c.fillStyle = "#c7a878"; c.fillRect(0, 0, w, 12); c.strokeStyle = "#7d6240"; c.lineWidth = 3; for (let r = 0; r < 3; r++) { c.beginPath(); for (let x = 0; x <= w; x += 2) c.lineTo(x, 34 + r * 38 + Math.sin(x / w * TAU * 8) * 10); c.stroke(); } }, true);
const planks = canvasTexture(512, 512, (c, w, h) => { for (let i = 0; i < 8; i++) { const v = 168 + ((i * 37) % 30); c.fillStyle = `rgb(${v},${v - 6},${v - 18})`; c.fillRect(0, i * 64, w, 64); c.fillStyle = "#4a4036"; c.fillRect(0, i * 64, w, 3); c.fillRect((i * 173) % w, i * 64, 3, 64); c.globalAlpha = 0.16; c.strokeStyle = "#30271f"; for (let k = 0; k < 6; k++) { c.beginPath(); const y = i * 64 + 9 + k * 9; c.moveTo(0, y); c.bezierCurveTo(w / 3, y + 5, w / 1.5, y - 5, w, y); c.stroke(); } c.globalAlpha = 1; } }, true);
const lawn = canvasTexture(512, 512, (c, w, h) => { c.fillStyle = "#cbc6ba"; c.fillRect(0, 0, w, h); c.strokeStyle = "#8d877b"; c.lineWidth = 2; for (let i = 0; i < 90; i++) { const x = (i * 197) % w, y = (i * 311) % h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5, y - 10); c.moveTo(x + 7, y); c.lineTo(x + 9, y - 8); c.stroke(); } }, true);
const scallop = (w, n, h, base) => { const p = [[-w / 2, -base]]; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8); p.push([-w / 2 + t * w, Math.sqrt(Math.abs(Math.sin(t * n * Math.PI))) * h]); } p.push([w / 2, -base]); return p; };

// ---- state ----
let world = null, act = 0, A = null, mode = "title", time = 0, lives = FEEL.lives, notes = 0, total = 0, clock = 0, falls = 0, flattened = 0, shake = 0, pics = {};
let spawnLane = 0, camX = 0, camZ = 0, wing = null;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const laneAt = (l = 0) => A.lanes?.[l] || { z: 0, y: 0 };
let solids, foes, picks, pots, checks, bouncers, hooks, bits, waves, says, follower, boss, shots, spawn, ship, sayT = 0;
const keys = { left: 0, right: 0, jump: 0, toot: 0, down: 0, side: 0 }, press = { jump: 0, toot: 0, side: 0 };
const P = { x: 0, y: 0, vx: 0, vy: 0, dir: 1, rot: 0, vr: 0, ground: false, coyote: 0, buffer: 0, wait: 0, edge: 0, turned: false, turnWait: 0, view: 0, face: 1, vd: 0, lie: 0, z: 0, lane: 0, stair: null, walk: 0, safe: 0, step: 0, hook: null, on: null, squash: 0, trail: [], paper: null, tooting: 0 };

// How far the stage has swung round: 0 seen from the front, a quarter turn seen from the side.
const yaw = () => P.view * P.view * (3 - 2 * P.view) * Math.PI / 2;
const pan = (x) => P.turned ? 0 : clamp((x - camX) / 10, -1, 1);
let touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
const NAMES = { jump: ["Space", "Jump"], toot: ["X", "Toot"], down: ["↓", "Down"], side: ["Shift", "Side"], in: ["→", "Right"], Press: ["Press", "Tap"] }, named = (t) => t.replace(/\{(\w+)\}/g, (_, k) => NAMES[k][+touch]);
function say(t, s = 3.6) { const e = $("#say"); e.textContent = named(t); e.classList.add("on"); sayT = s; }
function hud() { $("#lives").querySelectorAll("i").forEach((e, i) => e.classList.toggle("lost", i >= lives)); $("#tally").textContent = `♪ ${notes} / ${total}`; $("#act").textContent = A?.name || ""; }

function bit(obj, x, y, z, vx, vy, life, { g = 20, spin = 4, grow = 0 } = {}) { obj.position.set(x, y, z + P.z); obj.rotation.y = yaw(); world.add(obj); bits.push({ obj, vx, vy, life, max: life, g, spin, grow }); }
function burst(name, x, y, n, scale = 0.6) { for (let i = 0; i < n; i++) bit(new Paper(name, { scale: scale * (0.7 + rnd() * 0.5), shadow: false }), x, y, 0.4 + rnd(), (rnd() - 0.5) * 9, 4 + rnd() * 6, 0.9); }
function shout(text, x, y, s = 1) { const w = word(text, s); w.rotation.z = (rnd() - 0.5) * 0.3; bit(w, x, y, 1.2, 0, 2.2, 0.8, { g: 0, spin: 0, grow: 0.7 }); }

// ---- building an act ----
function flat(x0, x1, l) {
  const at = laneAt(l), deep = A.lanes ? 2.8 : 5.4;
  const w = x1 - x0, top = (A.water ? lawn : planks).clone(), front = cardboard.clone(); top.repeat.set(w / 5, 1.1); front.repeat.set(w / 3, 1); top.needsUpdate = front.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.5, deep), [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshLambertMaterial({ map: i === 2 ? top : front }))); m.position.set((x0 + x1) / 2, at.y - 0.75, at.z + (A.lanes ? -0.3 : -0.5)); m.receiveShadow = m.castShadow = true; world.add(m); solids.push({ x0, x1, y: at.y, z: at.z, ground: true });
}
// A flight of steps from one deck to the next one back. st.at(z) is the height of the climb at that depth.
function steps(st) {
  const a = laneAt(st.l), b = laneAt(st.l + 1), n = 7, z0 = a.z - 1.7, z1 = b.z + 1.1; st.at = (z) => a.y + (b.y - a.y) * clamp((z0 + 0.25 - z) / (z0 - z1), 0, 1);
  for (let i = 0; i < n; i++) { const h = (b.y - a.y) * (i + 1) / n + 0.8, m = new THREE.Mesh(new THREE.BoxGeometry(2.5, h, (z0 - z1) / n), [0, 1, 2, 3, 4, 5].map((k) => new THREE.MeshLambertMaterial({ map: k === 2 ? planks : cardboard, color: k === 2 ? 0xffffff : [0xffffff, 0xd9d2c6][i % 2] }))); m.position.set(st.x, a.y - 0.8 + h / 2, z0 - (z0 - z1) * (i + 0.5) / n); m.castShadow = m.receiveShadow = true; world.add(m); }
  for (let i = 0; i < 4; i++) { const z = z0 + 0.2 - (z0 - z1) * i / 3; picks.push({ x: st.x, y: st.at(z) + 0.9, z, p: actor(i % 3 ? "note1" : "note2", st.x, st.at(z) + 0.9, 1.05, { z }), got: false, k: i }); }
  const w = word(st.exit ? "WHEELHOUSE" : "UP", st.exit ? 0.8 : 0.7); w.position.set(st.x + (st.exit ? 0 : 1.9), st.exit ? b.y + 3.1 : a.y + 0.75, st.exit ? b.z : z0 + 0.3); world.add(w);
}
function strings(x, z, y0, y1, gap) { for (const s of gap ? [-gap, gap] : [0]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, y1 - y0), new THREE.MeshBasicMaterial({ color: 0xd8cdb4 })); m.position.set(x + s, (y0 + y1) / 2, z); world.add(m); } }
function backdrop() {
  if (A.back === "pano") {
    const H = 9.9, W = H * (4780 / 1080); [0, 1, 0].forEach((k, i) => { const b = board(pics["pano" + k], W, H); b.position.set(-9 + W * (i + 0.5), H / 2 - 0.9, -7.5); world.add(b); });
    for (const x of [-9.4, -8.6 + W * 3]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 15, 20), new THREE.MeshLambertMaterial({ color: 0xe6dcc6 })); r.position.set(x, 4, -7.2); r.castShadow = true; world.add(r); }
    ship = new Paper("boat", { scale: 1.1 }); ship.position.set(14, 1.1, -5.2); world.add(ship);
    for (let i = 0; i < 9; i++) { const c = snip([...scallop(3 + rnd() * 1.6, 3, 0.8, 0.18)], 0xf4efe3); const x = 4 + i * 12 + rnd() * 4, y = 6.9 + rnd() * 0.9; c.castShadow = false; c.position.set(x, y, -4.4 + rnd()); world.add(c); strings(x, c.position.z + 0.02, y + 0.4, 14, 0.8); waves.push({ m: c, x, y, a: 0.25, s: 0.3 + rnd() * 0.3, p: rnd() * 6 }); }
    for (let i = 0; i < 34; i++) { const pts = [[-0.5, -0.3]], n = 4 + (i % 4); for (let k = 0; k < n; k++) { const a = -0.5 + k / n; pts.push([a + 0.02, 0.02], [a + 0.5 / n + (rnd() - 0.5) * 0.14, 0.18 + rnd() * 0.36]); } pts.push([0.5, 0.02], [0.5, -0.3]); const g = snip(pts, [0x8f8879, 0xa39c8b, 0x7d7668][i % 3]); g.position.set(-4 + i * 3.4 + rnd() * 2, 0, 2.05); g.castShadow = false; if (solids.some((s) => s.ground && g.position.x > s.x0 + 0.8 && g.position.x < s.x1 - 0.8)) world.add(g); }
  } else if (A.back === "decks") {
    const H = 23, W = H * (4780 / 1080); [0, 1].forEach((k, i) => { const b = board(pics["pano" + k], W, H); b.position.set(-22 + W * (i + 0.5), H / 2 - 5, -25); world.add(b); });
    for (const x of [-1.5, 14, 30]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 30, 0.35), new THREE.MeshLambertMaterial({ color: 0xcfc2a6 })); p.position.set(x, 3, -21.5); p.castShadow = true; world.add(p); }
  } else if (A.back === "panels") {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(170, 26), new THREE.MeshLambertMaterial({ color: 0x4c4138 })); wall.position.set(52, 5, -8.4); wall.receiveShadow = true; world.add(wall);
    const row = ["deck", "wall", "kitchen", "goat", "wall", "teeth", "kitchen", "deck", "wall", "goat", "kitchen", "teeth", "wall", "deck", "whistles", "kitchen", "wall"]; let x = -8;
    row.forEach((n, i) => { const t = pics["b_" + n], h = 8.6, w = h * t.image.width / t.image.height, b = board(t, w, h, { margin: 0.22 }); x += w / 2 + 0.7; b.position.set(x, 4.5 + (i % 2) * 0.35, -6.6 + (i % 2) * 0.4); b.rotation.z = (rnd() - 0.5) * 0.05; world.add(b); strings(x, b.position.z, 8.8, 15, w * 0.4); x += w / 2 + 0.7; });
    x = 112;
  } else {
    const t = pics.b_bridge, h = 13.4, w = h * t.image.width / t.image.height, b = board(t, w, h, { margin: 0.25 }); b.position.set(8, 5, -6.4); world.add(b);
    for (const s of [-1, 1]) { const f = board(pics.b_whistles, 9, 7.5, { margin: 0.2 }); f.position.set(8 + s * 14, 4.6, -7.6); f.rotation.y = -s * 0.35; world.add(f); }
    const bell = new Paper("bell", { scale: 1.3, shadow: false }); bell.position.set(8, 6.2, -1); world.add(bell); strings(8, -1, 8, 14); boss.bell = bell;
  }
  if (A.water) for (let r = 0; r < 4; r++) { const z = 1.9 - r * 1.35, m = snip(scallop(150, 110 - r * 6, 0.34, 3), [0x77828a, 0x8b969d, 0x9da7ad, 0xb0b8bc][r]); m.position.set(50, -1.15 + r * 0.1, z); world.add(m); waves.push({ m, x: 50, y: m.position.y, a: 0.5, s: 0.9 + r * 0.2, p: r * 1.7, sea: true }); }
  else if (A.lanes) { const pit = new THREE.Mesh(new THREE.PlaneGeometry(190, 30), new THREE.MeshBasicMaterial({ color: 0x0c0908 })); pit.position.set(14, -16.5, -2.2); world.add(pit); }
  else { const pit = new THREE.Mesh(new THREE.PlaneGeometry(190, 8), new THREE.MeshBasicMaterial({ color: 0x0c0908 })); pit.position.set(52, -5.4, -2.9); world.add(pit); }
}
// The picture that closes off the far end of the stage while it is seen from the side.
function endCloth() {
  wing = new THREE.Group(); wing.rotation.y = Math.PI / 2; wing.visible = false; world.add(wing); const put = (b, z, y) => { b.position.set(-z, y, 0); wing.add(b); };
  if (A.water || A.lanes) { const H = A.lanes ? 26 : 12.5, W = H * (4780 / 1080), back = A.lanes ? -25 : -7.5; put(board(pics.pano0, W, H), back + W / 2, H / 2 - (A.lanes ? 5 : 0.9)); return; }
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshLambertMaterial({ color: 0x4c4138 })); wall.receiveShadow = true; wall.position.z = -0.6; put(wall, 0, 5); wall.position.z = -0.6;
  (A.boss ? ["b_whistles", "b_deck", "b_whistles"] : ["b_kitchen", "b_deck", "b_goat"]).forEach((n, i) => { const t = pics[n], h = 8.6; put(board(t, h * t.image.width / t.image.height, h, { margin: 0.22 }), (i - 1) * 13, 4.5); });
}
function actor(name, x, y, s = 1, o = {}) { const p = new Paper(name, { scale: s, twoSided: o.two }); p.position.set(x, y, o.z || 0); world.add(p); return p; }
function build(i) {
  act = i; A = ACTS[i]; seed = 7 + i * 31; if (world) { scene.remove(world); world.traverse((m) => { if (m.isMesh && m.material && !Array.isArray(m.material) && m.material.map === undefined) m.material.dispose(); }); }
  world = new THREE.Group(); scene.add(world); solids = []; foes = []; picks = []; pots = []; checks = []; bouncers = []; hooks = []; bits = []; waves = []; shots = []; follower = null; ship = null; boss = A.boss ? { x: 12.6, hp: 5, state: "enter", t: 0, dir: -1, rot: Math.PI, arm: 0, n: 0 } : null; says = (A.says || []).map(([x, t, l = 0]) => ({ x, t, l })); P.z = P.lane = 0; P.stair = null; spawnLane = 0; camZ = 0; scene.fog.near = A.lanes ? 60 : 32; scene.fog.far = A.lanes ? 110 : 54;
  for (const g of A.ground) flat(...g);
  for (const [n, x, rise, o = {}] of A.stand) { const at = laneAt(o.l), h = at.y + rise;
    if (n === "raft") { const w = o.w || 1.8, m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 2.2), [0, 1, 2, 3, 4, 5].map((k) => new THREE.MeshLambertMaterial({ map: k === 2 ? planks : cardboard }))); m.castShadow = m.receiveShadow = true; m.position.set(x, h - 0.15, 0); world.add(m); if (!A.water) strings(x, 0, h, 14, w * 0.42); solids.push({ x0: x - w / 2, x1: x + w / 2, y: h, m, move: o.move, x, base: h, thin: true }); continue; }
    const [w0, h0] = sizeOf(n), s = 1.5 / (h0 - 0.16) * (n === "bucket" ? 0.74 : 1); const p = actor(n, x, h - 1.5 * (n === "bucket" ? 0.74 : 1), s, { z: at.z - 0.3 }), w = w0 * s * 0.92; solids.push({ x0: x - w / 2, x1: x + w / 2, y: h, z: at.z, m: p, thin: true });
    const back = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.08, 1.3), new THREE.MeshLambertMaterial({ color: 0xb99c70 })); back.position.set(x, h - 0.06, at.z - 0.95); back.castShadow = true; world.add(back);
  }
  for (const [n, x, y0 = 0, l = 0] of A.foes) { const { y: by, z } = laneAt(l), y = by + y0, f = { n, x, y, by, z, home: x, dir: -1, vx: 0, rot: Math.PI * 0, state: "walk", t: rnd() * 2, down: 0, p: actor(n === "spud" ? "potato" : n === "parrot" ? "parrot3" : "goat", x, y, n === "spud" ? 0.8 : n === "parrot" ? 0.8 : 1, { two: true, z }) }; if (n === "parrot") strings(x, z, y + 1, y + 10), f.string = world.children.at(-1); foes.push(f); }
  for (const [n, x] of A.bounce) bouncers.push({ x, w: 1.25, h: 1.35, t: 0, p: actor(n, x, 0, 0.92) });
  for (const [x, y, k] of A.pots) { strings(x, -0.2, y + 1.2, 14); pots.push({ x, y, k, t: 0, hit: 0, p: actor("pot" + k, x, y, 1.1, { z: -0.2 }) }); }
  for (const x of A.checks) checks.push({ x, on: false, p: actor("wh2", x, 0, 1.1, { z: -0.9 }) });
  for (const [x0, x1, y] of A.hooks || []) hooks.push({ x0, x1, y, x: x0, t: 0, held: false, p: actor("hook", x0, y, 1.25) });
  for (const [x, y0, n, arc, l = 0] of A.notes) for (let k = 0; k < n; k++) { const t = n > 1 ? k / (n - 1) : 0, { y: by, z } = laneAt(l), y = by + y0; picks.push({ x: x + k * 0.92, y: y + (arc ? Math.sin(t * Math.PI) * 1 : 0), z, p: actor(k % 3 ? "note1" : "note2", x + k * 0.92, y, 1.05, { z }), got: false, k }); }
  for (const [n, x, s, o = {}] of A.scene) { const { y, z } = laneAt(o.l); actor(n, x, y + (o.y || 0), s, { z: z + (o.z || -1.6) }); if (o.y) strings(x, o.z, o.y + 0.8, 14); }
  for (const st of A.stairs || []) steps(st); backdrop(); endCloth(); if (A.boss) { boss.p = actor("p_stand", boss.x, 0, 1.25, { two: true }); boss.armP = actor("p_arm", 0, 1.1, 1.15, { two: true, z: 0.1 }); boss.sleeve = new THREE.Mesh(new THREE.BoxGeometry(1, 0.42, 0.06), new THREE.MeshLambertMaterial({ color: 0x171310 })); boss.sleeve.castShadow = true; world.add(boss.sleeve); boss.armP.visible = boss.sleeve.visible = false; boss.stars = [0, 1, 2].map(() => { const s = actor("star", 0, 0, 0.7); s.visible = false; return s; }); }
  P.paper = new Paper("w_idle0", { scale: 1.02, twoSided: true }); world.add(P.paper); spawn = A.boss ? 2 : 0; place(spawn, 0); if (A.minnie === -1) follow();
  total += picks.length; lamp.color.set(A.light); amb.intensity = 1.95; camX = P.x + 2; cam.position.y = 3.7; hud();
}
function follow() { if (follower) return; follower = { p: new Paper("m_run0", { scale: 0.86, twoSided: true }), rot: 0, dir: 1, step: 0 }; world.add(follower.p); P.trail.length = 0; }
function place(x, y) { const at = laneAt(spawnLane); Object.assign(P, { x, y: y + at.y, z: at.z, lane: spawnLane, stair: null, turned: false, turnWait: 0, vd: 0, vx: 0, vy: 0, ground: false, hook: null, on: null, trail: [] }); }

// ---- the player ----
// Lying flat lets anything coming across pass over; sideways lets anything falling slip by; a stomp shakes the floor, so jump.
const slips = () => P.edge > 0.6 && P.lie <= 0.5;
function hurt(from, how = "across") {
  if (P.safe > 0 || mode !== "play" || (how === "across" && P.lie > 0.6) || (how === "fall" && slips())) return; lives--; falls++; P.safe = FEEL.safe; P.vy = 8; P.vx = from > P.x ? -7 : 7; P.hook = null; shake = 0.35; snd.play("stretch", { vol: 0.7 }); snd.duck(); hud();
  if (lives <= 0) lost();
}
function drown() { snd.play(A.water ? "crash" : "slide", { vol: 0.6 }); if (A.water) shout("SPLASH", P.x, 0.6, 1.1); lives--; falls++; hud(); if (lives <= 0) return lost(); place(spawn, 3); P.safe = FEEL.safe; }
function lost() { mode = "lost"; release(); snd.tune(null); snd.play("laugh", { vol: 0.8 }); openTo = 0; setTimeout(() => panel("Crumpled!", "The parrot thinks this is very funny. Everything you flattened has been stood back up.", "Smooth him out"), 900); }
function toot() {
  if (P.wait > 0 || P.edge > 0.5 || P.lie > 0.5) return; P.wait = FEEL.tootWait; P.tooting = 0.24; const n = (toot.n = (toot.n || 0) + 1); snd.play(["toot1", "toot1", "toot2"][n % 3], { vol: 0.65, pan: pan(P.x) }); snd.duck(0.45, 0.25);
  shout(["TOOT", "TOOT", "TOOOT!"][n % 3], P.x + P.dir * 1.7, P.y + 1.6, 0.85);
  for (let i = 0; i < 4; i++) { const c = snip(scallop(0.5, 2, 0.24, 0.1), 0xffffff); bit(c, P.x + P.dir * 0.7, P.y + 1 + rnd() * 0.5, 0.5, P.dir * (6 + rnd() * 7), rnd() * 3 - 1, 0.45, { g: 0, spin: 5 }); }
  const reach = (x, y, r = 0) => (x - P.x) * P.dir > -0.5 && Math.abs(x - P.x) < FEEL.tootReach + r && Math.abs(y - P.y) < 2.4 + r;
  for (const f of foes) if (!f.down && Math.abs(f.z - P.z) < 1 && reach(f.x, f.y, f.n === "parrot" ? 1.6 : 0)) flatten(f);
  for (const p of pots) if (reach(p.x, p.y, 1)) ring(p); for (const s of shots) if (!s.dead && Math.abs(s.z - P.z) < 1 && reach(s.x, s.y)) { s.dead = true; s.vx = P.dir * 9; s.vy = 6; snd.play("blip", { vol: 0.4 }); }
  if (boss && boss.state === "dizzy" && reach(boss.x, 0, 1.5)) bossHit();
}
function flatten(f) { f.down = 0.001; f.p.blank.value = 1; f.push = P.dir; flattened++; snd.play({ goat: "bleat", parrot: "honk", spud: "smack" }[f.n], { vol: 0.65, pan: pan(f.x) }); if (f.string) f.string.visible = false; burst("star", f.x, f.y + 1, 3); }
function ring(p) { p.t = 1; snd.play("plink", { vol: 0.7, rate: [0.75, 1, 1.26][p.k], pan: pan(p.x) }); if (p.hit++ < 1) { notes++; total++; burst("note1", p.x, p.y, 1, 0.9); hud(); } }
// One tap of Side: he turns through the paper's edge, then the whole stage swings a quarter turn after him, so he faces you again and
// Right leads into the picture. The next tap turns him and the stage back. tick() moves P.view once turnWait has run out.
function turn(on) { if (P.turned === on) return; P.turned = on; P.face = 1; P.vd = 0; P.turnWait = FEEL.turnWait; if (on && P.view === 0) wing.position.x = Math.min(P.x - 12, A.boss ? -6 : 1e3) - (A.lanes ? 10 : 0); for (const e of lit.side) e.classList.toggle("on", on || !!keys.side); snd.play("puff", { vol: 0.35, rate: 0.7 }); if (on && !turn.told) { turn.told = true; if (!A.lanes) say("Now you see it from the side. {side} again turns it back.", 4); } }
// Turned is the way up the steps: Right (or Jump) climbs into the picture, Left (or Down) comes back.
const flight = (dir) => P.ground && A.stairs?.find((s) => Math.abs(s.x - P.x) < 1.25 && s.l === (dir > 0 ? P.lane : P.lane - 1));
function climb(dt) {
  P.walk = 0; const dir = P.edge > 0.5 || P.stair ? clamp(keys.jump - keys.down + (P.turned ? keys.right - keys.left : 0), -1, 1) : 0; if (!P.stair && dir) P.stair = flight(dir) || null; const st = P.stair; if (!st) return false;
  const a = laneAt(st.l), b = laneAt(st.l + 1); P.x = lerp(P.x, st.x, 1 - Math.exp(-dt * 12)); P.vx = P.vy = P.buffer = 0; P.ground = true; P.on = null; P.vd = 0; P.walk = Math.abs(dir) * FEEL.climb; if (dir) P.face = dir; P.z = clamp(P.z - dir * FEEL.climb * dt, b.z - FEEL.depth, a.z + FEEL.depth); P.y = st.at(P.z);
  if (dir > 0 && P.z <= b.z) {
    P.stair = null; P.lane = st.l + 1; P.z = b.z; if (st.exit) { finishAct(); return true; }
    if (!st.done) { st.done = true; spawn = st.x; spawnLane = P.lane; snd.play("horn", { vol: 0.45 }); shout("SAVED", P.x, P.y + 3, 0.7); if (lives < FEEL.lives) lives++; hud(); }
    if (P.turned) say("Up! Tap {side} to turn the stage back.", 3);
  } else if (dir < 0 && P.z >= a.z) { P.stair = null; P.lane = st.l; }
  return true;
}
function player(dt) {
  const ax = keys.right - keys.left, was = P.ground; P.wait -= dt; P.safe -= dt; P.tooting -= dt; P.buffer -= dt; P.coyote -= dt; if (press.jump) P.buffer = FEEL.buffer; if (press.toot) toot(); if (press.side && !P.hook) turn(!P.turned); press.jump = press.toot = press.side = 0;
  const side = P.turned, lie = keys.down && !P.hook && !P.stair && !(side && flight(-1)), base = laneAt(P.lane).y; if (lie && P.lie === 0) snd.play("puff", { vol: 0.3, rate: 0.8 }); P.edge = clamp(P.edge + (side ? dt : -dt) * 11, 0, 1); P.lie = clamp(P.lie + (lie ? dt : -dt) * 7, 0, 1);
  if (P.hook) { const h = P.hook; P.x = h.x; P.y = h.y - 1.25; P.vx = h.v || 0; P.vy = 0; if (P.buffer > 0 || h.t >= 1) { h.held = false; h.wait = 0.8; P.hook = null; P.vy = 10.5; P.vx = 5.5; P.buffer = 0; snd.play("hop", { vol: 0.5 }); } }
  else if (!climb(dt)) {
    if (side && flight(1)) P.buffer = 0; const home = laneAt(P.lane).z, top = FEEL.run * (side ? FEEL.sideRun : 1) * (P.lie > 0.5 ? (P.ground ? FEEL.crawl : 0.8) : 1), tgt = side ? (P.ground || P.safe > 0 ? 0 : P.vx) : ax * top;
    if (side) { P.vd += clamp(ax * top - P.vd, -FEEL.accel * dt, FEEL.accel * dt); if (ax) P.face = ax; const z = P.z - P.vd * dt; P.z = clamp(z, home - FEEL.depth, home + FEEL.depth); if (z !== P.z) P.vd = 0; } else { P.vd = 0; P.z = Math.abs(P.z - home) < 0.01 ? home : lerp(P.z, home, 1 - Math.exp(-dt * 10)); }
    P.vx += clamp(tgt - P.vx, -(ax ? FEEL.accel : FEEL.stop) * dt, (ax ? FEEL.accel : FEEL.stop) * dt); if (ax && !side && ax !== P.dir) { P.dir = ax; snd.play("puff", { vol: 0.22, rate: 1.5 }); }
    if (P.buffer > 0 && (P.ground || P.coyote > 0)) { P.vy = FEEL.jump; P.ground = false; P.coyote = P.buffer = 0; P.squash = 1; P.on = null; snd.play("hop", { vol: 0.42, rate: 0.95 + rnd() * 0.12 }); }
    if (!keys.jump && P.vy > FEEL.jump * FEEL.cut && !P.sprung) P.vy = Math.max(FEEL.jump * FEEL.cut, P.vy - 90 * dt); if (P.vy <= 0) P.sprung = false;
    P.vy -= FEEL.gravity * dt * (P.vy < 0 ? 1.12 : 1); if (P.lie > 0.5 && P.vy < -FEEL.glide) P.vy = -FEEL.glide; if (P.on?.dx) P.x += P.on.dx; const py = P.y, px = P.x; P.x += P.vx * dt; P.y = Math.max(P.y + P.vy * dt, py - 0.6); P.ground = false; const old = P.on; P.on = null;
    if (P.vy <= 0) for (const s of solids) if (Math.abs((s.z || 0) - P.z) < 1 && P.x > s.x0 - 0.22 && P.x < s.x1 + 0.22 && py >= (s.py ?? s.y) - 0.12 && P.y <= s.y + (old === s ? 0.12 : 0)) { P.y = s.y; P.vy = 0; P.ground = true; P.on = s; }
    for (const s of solids) if (s.ground && Math.abs(s.z - P.z) < 1 && P.y < s.y - 0.12) { if (px <= s.x0 && P.x > s.x0 - 0.3) { P.x = s.x0 - 0.3; P.vx = 0; } if (px >= s.x1 && P.x < s.x1 + 0.3) { P.x = s.x1 + 0.3; P.vx = 0; } }
    if (P.ground && !was) { P.squash = -0.8; snd.play("puff", { vol: 0.16 }); } if (was && !P.ground && P.vy <= 0) P.coyote = FEEL.coyote; const xr = laneAt(P.lane).x || [A.boss ? -1.8 : -2.5, A.length + (A.boss ? 1.5 : 6)]; P.x = clamp(P.x, ...xr); if (P.y < base - 3) return drown();
  }
  for (const b of bouncers) if (P.vy < 0 && Math.abs(P.x - b.x) < b.w && P.y < b.h && P.y > b.h - 0.7) { P.vy = 19; P.sprung = true; P.y = b.h; b.t = 1; snd.play("yowl", { vol: 0.55, rate: 1.25 }); shout("OINK", b.x, 2, 0.8); }
  for (const h of hooks) if (!P.hook && !(h.wait > 0) && Math.abs(P.x - h.x) < 0.9 && Math.abs(P.y + 1.2 - h.y) < 1) { turn(false); P.hook = h; h.held = true; h.t = Math.max(h.t, 0); snd.play("whee", { vol: 0.6 }); }
  for (const p of picks) if (!p.got && Math.abs(p.z - P.z) < 0.8 && Math.abs(p.x - P.x) < 0.75 && p.y > P.y - 0.4 && p.y < P.y + 1.9) { p.got = true; notes++; snd.melody(A.voice, A.tune); snd.duck(0.5, 0.3); hud(); const q = p.p; world.remove(q); bit(q, p.x, p.y, 0.5, 0, 7, 0.4, { g: 0, spin: 14 }); }
  for (const c of checks) if (!c.on && P.x > c.x) { c.on = true; c.t = 1; spawn = c.x; snd.play("horn", { vol: 0.45 }); shout("SAVED", c.x, 3, 0.7); if (lives < FEEL.lives) { lives++; hud(); } if (A.minnie === spawn || (A.minnie > 0 && c.x >= A.minnie && !follower)) { follow(); snd.play("yoohoo", { vol: 0.8 }); say("Minnie's coming too!"); } }
  for (const s of says) if (!s.done && s.l === P.lane && !P.stair && (s.l % 2 ? P.x <= s.x : P.x >= s.x)) { s.done = true; say(s.t); }
  if (mode !== "play") return; if (A.stairs && sayT <= 0 && !P.stair && flight(1)) say(P.turned ? "Now walk up with {in}." : "Up we go: tap {side}, then {in}.", 1.2);
  if (!A.boss && !A.lanes && P.x > A.length && P.ground) finishAct();
  // The card itself: a spring turns it through the paper's edge to the drawing on the other side.
  const tgt = P.turned ? (P.face > 0 ? Math.PI / 2 : P.dir > 0 ? -Math.PI / 2 : Math.PI * 1.5) : P.dir > 0 ? 0 : Math.PI, Y = yaw(), go = P.turned ? P.vd : P.vx; P.vr += ((tgt - P.rot) * 260 - P.vr * 19) * dt; P.rot += P.vr * dt; P.squash = lerp(P.squash, 0, 1 - Math.exp(-dt * 10));
  const c = P.paper, sp = Math.max(Math.abs(go), P.walk); P.step += sp * dt * 2.1; const cyc = ["w_walk3", "w_walk4", "w_walk5", "w_walk6", "w_walk2"];
  c.show(P.tooting > 0 ? "w_cheer1" : P.hook ? "w_jump" : !P.ground ? (P.vy > 2 ? "w_jump" : "w_fall") : sp > 0.6 ? cyc[Math.floor(P.step) % 5] : Math.sin(time * 1.3) > 0.7 ? "w_idle1" : "w_idle0");
  c.position.set(P.x, P.y + (P.ground && sp > 0.6 ? Math.abs(Math.sin(P.step * Math.PI / 2.5)) * 0.1 * (1 - P.lie) : 0) + P.lie * 0.07, P.z); c.rotation.y = Y; c.spin.rotation.y = P.rot - Y; { const e = 1 - (1 - P.lie) ** 3; c.spin.rotation.x = -(Math.PI / 2 - 0.3) * e + (P.ground ? 0 : Math.sin(time * 5) * 0.16 * e); } c.spin.rotation.z = P.hook ? Math.sin(time * 4) * 0.12 : P.lie > 0.5 ? 0 : clamp(-go * 0.012, -0.1, 0.1); c.scale.set(1.02 * (1 - P.squash * 0.08), 1.02 * (1 + P.squash * 0.1), 1.02);
  c.u.uBend.value = clamp(P.vr * 0.035 + P.vy * -0.012, -0.5, 0.5) + Math.sin(time * 9) * 0.02; c.visible = P.safe <= 0 || Math.sin(time * 38) > -0.35;
  P.trail.push([P.x, P.y, P.dir, sp, P.ground, P.z, tgt]); if (P.trail.length > 26) P.trail.shift();
}
function friend(dt) {
  if (!follower) return; const f = follower, t = P.trail[0]; if (!t) return; const [x, y, d, sp, g, z, face] = t, idle = P.trail.length < 26 || !(sp > 0.6 || !g), home = laneAt(P.lane).z, apart = P.turned && !P.stair && idle; f.rot = lerp(f.rot, face, 1 - Math.exp(-dt * 13)); f.step += sp * dt * 2.6; const go = sp > 0.6 || !g;
  f.p.show(go ? "m_run" + (Math.floor(f.step) % 8) : "m_run2"); f.x = lerp(f.x ?? x - 1, x - (idle && !P.turned ? d * 1.3 * (P.stair ? 0 : 1) : 0), 1 - Math.exp(-dt * 12)); f.z = lerp(f.z ?? z - 0.55, apart ? clamp(z + P.face * 1.3, home - 1.3, home + 1) : P.turned ? z : z - 0.55, 1 - Math.exp(-dt * 12)); f.p.position.set(f.x - 0.4 * P.view, y, f.z); f.p.spin.rotation.y = f.rot; f.p.u.uBend.value = Math.sin(time * 8) * 0.05; f.p.scale.y = 0.86 * (1 + Math.sin(time * 5) * 0.012);
}

// ---- the cast ----
function drop(name, x, y, vx, vy, s = 0.5, z = 0) { shots.push({ x, y, z, by: y < 0 ? 0 : laneAt(P.lane).y, vx, vy, p: actor(name, x, y, s, { z }), r: 0.42 }); }
function cast(dt) {
  for (const f of foes) {
    f.t += dt; const p = f.p, here = Math.abs(f.z - P.z) < 1; if (A.lanes) { p.visible = f.z < P.z + 2; if (f.string) f.string.visible = p.visible && !f.down; } if (f.down) { f.down = Math.min(1, f.down + dt * 3.4); const e = 1 - (1 - f.down) ** 3, b = f.down > 0.7 ? Math.sin((f.down - 0.7) * 10.5) * 0.12 : 0; p.spin.rotation.x = -(Math.PI / 2 - 0.05) * e + b; p.position.y = f.n === "parrot" ? Math.max(f.by + 0.05, f.y - f.down * f.down * (f.y - f.by)) : f.by + 0.045; p.spin.rotation.y = f.rot + Math.PI * e * (f.n === "spud" ? 0 : 1); if (f.down === 1 && !f.slap) { f.slap = true; snd.play("puff", { vol: 0.5, rate: 0.7, pan: pan(f.x) }); } continue; }
    const dx = here ? P.x - f.x : 999, up = P.y - f.by, near = Math.abs(dx) < 9; let hit = false;
    if (f.n === "goat") {
      if (f.state === "walk") { f.vx = f.dir * 1.3; if (Math.abs(f.x - f.home) > 2) f.dir = Math.sign(f.home - f.x); if (Math.abs(dx) < 5.6 && Math.abs(up) < 1.2 && f.t > 1.2) { f.state = "wind"; f.t = 0; f.dir = Math.sign(dx) || 1; snd.play("tug", { vol: 0.45, max: 0.5, pan: pan(f.x) }); } }
      else if (f.state === "wind") { f.vx = -f.dir * 0.8; if (f.t > 0.55) { f.state = "charge"; f.t = 0; } } else { f.vx = f.dir * 7.2; if (f.t > 0.75 || Math.abs(f.x - f.home) > 6) { f.state = "walk"; f.t = 0; } }
      const g = solids.find((s) => s.ground && s.z === f.z && f.x >= s.x0 && f.x <= s.x1), nx = f.x + f.vx * dt; if (g && nx > g.x0 + 0.9 && nx < g.x1 - 0.9) f.x = nx; else f.dir *= f.state === "walk" ? -1 : 1;
      p.show(f.state === "walk" ? "goat" : f.state === "wind" ? "goat_open" : "goat_mad"); f.rot = lerp(f.rot, f.dir < 0 ? Math.PI : 0, 1 - Math.exp(-dt * 11)); p.position.set(f.x, f.by, f.z); p.spin.rotation.y = f.rot; p.spin.rotation.z = Math.sin(f.t * (f.state === "charge" ? 26 : 9)) * 0.06; hit = Math.abs(dx) < 1 && up < 1.25;
      if (hit && P.vy < -2 && up > 0.75 && P.lie < 0.5) { flatten(f); P.vy = 11; P.sprung = true; hit = false; }
    } else if (f.n === "parrot") {
      f.x = f.home + Math.sin(f.t * 0.9) * 2.6; p.position.set(f.x, f.y + Math.sin(f.t * 2.4) * 0.18, f.z); f.string.position.x = f.x; f.rot = lerp(f.rot, Math.cos(f.t * 0.9) < 0 ? Math.PI : 0, 1 - Math.exp(-dt * 9)); p.spin.rotation.y = f.rot; f.wait = (f.wait ?? 1) - dt; if (near && f.wait < 0) { f.wait = 2.1; f.say = 0.5; drop("brush", f.x, f.y, 0, 1.5, 0.55, f.z); snd.play(rnd() > 0.5 ? "say" : "laugh", { vol: 0.5, max: 0.9, pan: pan(f.x) }); } f.say = (f.say || 0) - dt; p.show(f.say > 0 ? "parrot2" : "parrot3"); hit = Math.abs(dx) < 0.8 && Math.abs(P.y + 0.7 - f.y - 0.6) < 0.8;
    } else {
      if (f.state === "walk") { p.visible = false; f.x = f.home; if (dx < 0 && dx > -13) { f.state = "roll"; p.visible = true; f.vy = 0; f.y = f.by; } else continue; }
      f.x -= 4.6 * dt; f.vy = (f.vy || 0) - 30 * dt; f.y += f.vy * dt; const over = solids.some((s) => s.ground && s.z === f.z && f.x > s.x0 && f.x < s.x1); if (f.y < f.by && over && f.y > f.by - 0.8) { f.y = f.by; f.vy = 4.5; if (near) snd.play("smack", { vol: 0.25, max: 0.15, pan: pan(f.x) }); } p.position.set(f.x, f.y, f.z + 0.05); p.spin.rotation.z = f.t * 5; if (f.y < f.by - 4 || f.x < f.home - 22) f.state = "walk"; hit = Math.abs(dx) < 0.75 && P.y < f.y + 1 && P.y + 1.4 > f.y;
    }
    if (hit) hurt(f.x);
  }
  for (const s of shots) { s.vy -= 20 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.p.position.set(s.x, s.y, s.z + 0.05); s.p.spin.rotation.z += dt * (s.spin ?? 3); if (!s.dead && Math.abs(s.z - P.z) < 1 && Math.abs(s.x - P.x) < s.r + 0.3 && s.y > P.y - 0.5 && s.y < P.y + (P.lie > 0.5 ? 0.4 : 1.4)) { hurt(s.x, "fall"); if (!slips()) s.dead = true, s.vy = 5; } if (!s.dead && s.y < s.by) { s.dead = true; s.vy = 4; s.vx = 1; snd.play("smack", { vol: 0.3, max: 0.2, pan: pan(s.x) }); } if (s.y < s.by - 5) s.gone = true; } for (const s of shots) if (s.gone) s.p.drop(); shots = shots.filter((s) => !s.gone);
  for (const s of solids) { s.py = s.y; s.dx = 0; if (s.move) { s.y = s.base + (s.move[1] - s.move[0]) * (0.5 + 0.5 * Math.sin(time * s.move[2] + s.x)); s.m.position.y = s.y - 0.15; } }
  for (const b of bouncers) { b.t = lerp(b.t, 0, 1 - Math.exp(-dt * 6)); b.p.scale.set(0.92 * (1 + b.t * 0.16), 0.92 * (1 - b.t * 0.3 + Math.sin(time * 3) * 0.015), 0.92); }
  for (const p of pots) { p.t = lerp(p.t, 0, 1 - Math.exp(-dt * 2)); p.p.spin.rotation.z = Math.sin(time * 15) * p.t * 0.4; if (Math.abs(P.x - p.x) < 0.6 && P.vy > 0 && Math.abs(P.y + 1.5 - p.y) < 0.35 && p.t < 0.6) { ring(p); P.vy = 0; } }
  for (const h of hooks) { h.wait = (h.wait || 0) - dt; const o = h.x; if (h.held) h.t = Math.min(1, h.t + dt * 0.34); else if (h.wait <= 0) h.t = Math.max(0, h.t - dt * 0.6); h.x = lerp(h.x0, h.x1, h.t); h.v = (h.x - o) / dt; h.p.position.set(h.x, h.y, 0.1); }
  for (const p of picks) if (!p.got) { p.p.position.set(p.x, p.y + Math.sin(time * 3 + p.k) * 0.09, p.z); if (A.lanes) p.p.visible = p.z < P.z + 1.5; /* seen from the side, notes further along would hang in front of him */ p.p.scale.setScalar(1.05 * (p.x > P.x + 0.9 && Math.abs(p.z - P.z) < 2 ? Math.max(0.001, 1 - P.view) : 1)); p.p.spin.rotation.y = Math.sin(time * 2 + p.k * 0.6) * 0.9; }
  for (const c of checks) { c.t = lerp(c.t || 0, 0, 1 - Math.exp(-dt * 3)); c.p.scale.set(1.1 * (1 + c.t * 0.25), 1.1 * (1 - c.t * 0.2 + (c.on ? Math.sin(time * 8) * 0.012 : 0)), 1.1); c.p.u.uHot.value = c.t * 0.4; }
}

// ---- the captain ----
function bossHit() {
  boss.hp--; boss.state = "flip"; boss.t = 0; shake = 0.4; snd.play("snap", { vol: 0.8 }); snd.play("bell", { vol: 0.5 }); burst("star", boss.x, 2.5, 7, 0.8); boss.ding = 1; for (const s of boss.stars) s.visible = false; if (boss.hp <= 0) { boss.state = "fall"; snd.tune(null); snd.play("growl", { vol: 0.9 }); }
}
function captain(dt) {
  if (!boss) return; const b = boss, p = b.p, fast = 1 + (5 - b.hp) * 0.13; b.t += dt; b.ding = lerp(b.ding || 0, 0, 1 - Math.exp(-dt * 1.6)); b.bell.spin.rotation.z = Math.sin(time * 13) * b.ding * 0.5; const face = Math.sign(P.x - b.x) || -1; let hit = Math.abs(P.x - b.x) < 1.15 && P.y < 3 && !["dizzy", "flip", "fall", "down"].includes(b.state), arm = 0; if (b.state !== "dizzy") for (const s of b.stars) s.visible = false; let bob = Math.sin(time * 4) * 0.02;
  const go = (s) => { b.state = s; b.t = 0; };
  if (b.state === "enter") { p.show("p_arms"); if (b.t > 1.6) { go("idle"); } if (b.t < 0.05) snd.play("growl", { vol: 0.8 }); }
  else if (b.state === "idle") { p.show("p_stand"); b.dir = face; b.x += clamp(P.x + (b.x > P.x ? 7 : -7) - b.x, -1, 1) * 2 * dt * fast; b.x = clamp(b.x, 0, 16); if (b.t > 1.05 / fast) { go(["armW", "kickW", "armW", "stompW"][b.n++ % 4]); snd.play(b.state === "armW" ? "stretch" : b.state === "kickW" ? "tug" : "spit", { vol: 0.6, max: 0.7 }); } }
  else if (b.state === "armW") { p.show("p_arms"); bob = -0.12 * Math.min(1, b.t * 2); if (b.t > 0.72 / fast) { go("arm"); snd.play("whee", { vol: 0.7, rate: 1.2 }); } }
  else if (b.state === "arm") { p.show("p_arms"); arm = b.t < 0.26 ? b.t / 0.26 : b.t < 0.7 ? 1 : Math.max(0, 1 - (b.t - 0.7) / 0.25); const tip = b.x + b.dir * (1 + arm * 13); if (b.t < 0.75 && (P.x - b.x) * b.dir > 0.5 && Math.abs(P.x - b.x) < Math.abs(tip - b.x) && P.y < 1.75) hurt(b.x); if (b.t > 0.98) go("dizzy"); }
  else if (b.state === "kickW") { p.show("p_wheel"); bob = Math.sin(time * 40) * 0.03; if (b.t > 0.6 / fast) { go("kick"); b.vx = b.dir * 11; snd.play("hop", { vol: 0.7, rate: 0.6 }); } }
  else if (b.state === "kick") { p.show("p_kick"); b.x = clamp(b.x + b.vx * dt, 0, 16); b.vx *= Math.exp(-dt * 1.7); if ((P.x - b.x) * b.dir > -0.4 && Math.abs(P.x - b.x) < 2.7 && P.y < 1.9 && b.t < 0.6) hurt(b.x); if (b.t > 0.85) { snd.play("crash", { vol: 0.5, max: 0.6 }); shake = 0.2; go("dizzy"); } }
  else if (b.state === "stompW") { p.show("p_wheel"); bob = Math.min(1, b.t * 2.2) * 1.4; if (b.t > 0.75 / fast) { go("stomp"); shake = 0.5; snd.play("stomp", { vol: 0.8 }); b.ding = 1; for (let i = 0; i < 4; i++) drop(i % 2 ? "pot0" : "potato", clamp(P.x + (i - 1.5) * 2.7 + (rnd() - 0.5), -2, 17), 9 + i * 1.3, 0, 0, 0.7); if (P.ground && P.y < 0.2) hurt(b.x, "floor"); } }
  else if (b.state === "stomp") { p.show("p_wheel"); if (b.t > 1.5) go("dizzy"); }
  else if (b.state === "dizzy") { p.show("p_stand"); hit = false; p.spin.rotation.z = Math.sin(time * 5) * 0.1; b.stars.forEach((s, i) => { s.visible = true; const a = time * 4 + i * TAU / 3; s.position.set(b.x + Math.cos(a) * 1.3, 4.6 + Math.sin(a * 2) * 0.1, Math.sin(a) * 0.8); }); if (b.t < 0.05 && !b.told) { b.told = true; say("He's seeing stars. Toot him!"); } if (b.t > 2.5) { go("idle"); b.stars.forEach((s) => (s.visible = false)); } }
  else if (b.state === "flip") { hit = false; p.spin.rotation.z = 0; b.x = clamp(b.x + P.dir * 5 * dt * Math.max(0, 1 - b.t), 0, 16); if (b.t > 0.9) go("idle"); }
  else if (b.state === "fall") { hit = false; p.show("p_arms"); const e = clamp(b.t / 0.9, 0, 1) ** 2.4; p.spin.rotation.x = -(Math.PI / 2 - 0.04) * e; if (b.t > 0.9) { b.state = "down"; b.t = 0; shake = 0.7; snd.play("crash", { vol: 0.9 }); snd.play("bell", { vol: 0.7 }); shout("TIMBER", b.x, 3, 1.4); mode = "won"; } }
  else if (b.state === "down" && b.t > 1.7 && !b.done) { b.done = true; openTo = 0; setTimeout(ending, 1300); }
  if (b.state !== "dizzy" && b.state !== "flip") p.spin.rotation.z = lerp(p.spin.rotation.z, 0, 0.2);
  // p_wheel is drawn facing left and mirrored on load, so every pose faces right at rotation 0.
  const turn = b.dir > 0 ? 0 : Math.PI; b.rot = lerp(b.rot, turn + (b.state === "flip" ? TAU * clamp(b.t / 0.8, 0, 1) : 0), b.state === "flip" ? 1 : 1 - Math.exp(-dt * 10)); if (b.state === "flip" && b.t > 0.85) b.rot = turn; p.spin.rotation.y = b.rot; p.position.set(b.x, Math.max(0, bob), -0.1); p.u.uBend.value = Math.sin(time * 3) * 0.03; p.u.uHot.value = b.state === "flip" ? Math.max(0, 0.5 - b.t) : 0;
  b.armP.visible = b.sleeve.visible = arm > 0.02; if (arm > 0.02) { const len = arm * 12; b.sleeve.scale.x = len; b.sleeve.position.set(b.x + b.dir * (0.8 + len / 2), 1.62, 0.1); b.armP.position.set(b.x + b.dir * (0.8 + len + 0.5), 0.98, 0.1); b.armP.spin.rotation.y = b.dir > 0 ? Math.PI : 0; }
  if (hit) hurt(b.x);
}

// ---- running the show ----
function tick(dt) {
  time += dt; if (mode === "play") clock += dt;
  if (mode === "play") { player(dt); if (mode === "play" || mode === "won") friend(dt); } if (world && mode !== "title" && A) { if (mode === "play" || mode === "won" || mode === "lost") { cast(dt); captain(dt); } }
  for (const b of bits) { b.life -= dt; b.vy -= b.g * dt; b.obj.position.x += b.vx * dt; b.obj.position.y += b.vy * dt; b.obj.rotation.z += b.spin * dt; const k = clamp(b.life / b.max * 3, 0, 1) * (1 + b.grow * (1 - b.life / b.max)); b.obj.scale.setScalar(Math.max(0.001, k * (b.s ??= b.obj.scale.x))); if (b.life <= 0) { b.obj.removeFromParent(); if (b.obj.isMesh) { b.obj.geometry.dispose(); b.obj.material.map?.dispose(); b.obj.material.dispose(); } } } bits = bits?.filter((b) => b.life > 0);
  for (const w of waves || []) { w.m.position.x = w.x + Math.sin(time * w.s + w.p) * w.a; w.m.position.y = w.y + Math.cos(time * w.s * 1.3 + w.p) * (w.sea ? 0.07 : 0.05); }
  if (ship) { ship.position.x = Math.max(ship.position.x + dt * 1.2, P.x + 5); ship.position.x = Math.min(ship.position.x, mode === "title" ? 11 : 100); ship.position.y = 0.7 + Math.sin(time * 1.4) * 0.08; ship.spin.rotation.z = Math.sin(time * 1.1) * 0.02; }
  if (sayT > 0 && (sayT -= dt) <= 0) $("#say").classList.remove("on"); shake = Math.max(0, shake - dt);
  open += clamp(openTo - open, -dt * 0.95, dt * 0.95);
  if ((P.turnWait -= dt) <= 0) P.view = clamp(P.view + (P.turned ? dt : -dt) / (calm ? 0.12 : FEEL.turnTime), 0, 1); if (wing) wing.visible = P.view > 0;
  const ground = !A ? 0 : P.stair ? P.y : laneAt(P.lane).y; const far = Math.max(17.4, (A?.boss ? 17 : 12.6) / (0.536 * Math.max(cam.aspect, 1))), low = touch && cam.aspect > 1.35 ? 1.25 : 0, tx = A?.boss ? clamp(P.x * 0.35 + 5.4, 6.2, 9.6) : clamp(P.x + P.dir * 1.3 + 0.8, 3, (A?.length || 100) - 2); camX = lerp(camX, tx, 1 - Math.exp(-dt * 3.6)); cam.position.y = lerp(cam.position.y, 3.55 - low + ground + Math.max(0, P.y - ground - 1.5) * 0.45, 1 - Math.exp(-dt * 3)); camZ = lerp(camZ, P.z, 1 - Math.exp(-dt * 4)); const Y = yaw(), sn = Math.sin(Y), cs = Math.cos(Y), px = lerp(camX, P.x, sn * sn); cam.position.x = px + far * sn; cam.position.z = camZ + far * cs; cam.rotation.set(-0.02 + (shake ? (Math.random() - 0.5) * shake * 0.05 : 0), Y, (A?.sway ? Math.sin(time * 0.7) * 0.014 : 0) + (shake ? (Math.random() - 0.5) * shake * 0.05 : 0));
  const ly = cam.position.y - 3.55 + low; lamp.position.set(px - 5 * cs + 13 * sn, 13 + ly, camZ + 13 * cs + 5 * sn); lamp.target.position.set(px + cs - 3 * sn, 1.5 + ly, camZ - 3 * cs - sn); lamp.intensity = 2.1 + Math.sin(time * 23) * 0.03 + Math.sin(time * 7.3) * 0.03;
}
function dress() { const e = open * open * (3 - 2 * open), w = viewW * 0.56; for (const m of drape) { const vis = lerp(w, Math.min(viewW * 0.055, 0.2), e); m.scale.set(w, viewH * 1.06, 1); m.position.set(m.userData.s * (viewW / 2 + w / 2 - vis), 0, -5); } valance.scale.set(viewW * 1.05, viewH * 0.16, 1); valance.position.set(0, viewH / 2 - viewH * lerp(0.05, 0.005, e), -5); }
let last = 0, acc = 0, frozen = false; const STEP = 1 / 60;
function frame(t) { requestAnimationFrame(frame); const d = Math.min(0.1, (t - last) / 1000 || 0); last = t; if (d > 0.024) slow++; else slow = Math.max(0, slow - 1); if (slow > 60 && sharp > 1.4) { sharp = Math.min(sharp, devicePixelRatio) - 0.35; slow = 0; size(); } if (!frozen) { acc += d; let n = 0; while (acc >= STEP && n++ < 5) { tick(STEP); acc -= STEP; } if (n >= 5) acc = 0; } draw(); if (Math.random() < 0.4) $("#film").style.transform = `translate(${Math.random() * 50 | 0}px,${Math.random() * 50 | 0}px)`; }
function draw() { dress(); renderer.render(scene, cam); }

function panel(title, text, button, extra = "") { $("#sheet h1").textContent = title; $("#blurb").textContent = text; $("#go").textContent = button; $("#keys").innerHTML = extra; $("#card").hidden = false; $("#hud").hidden = true; document.body.classList.remove("playing"); release(); $("#say").classList.remove("on"); $("#go").focus({ preventScroll: true }); }
function begin(i) { if (i === 0) { notes = total = clock = falls = flattened = 0; snd.melodyReset(); } saved = [notes, total]; lives = FEEL.lives; build(i); P.dir = P.face = 1; P.rot = P.vr = P.edge = P.lie = P.view = press.side = 0; P.safe = 1; mode = "play"; openTo = 1; $("#card").hidden = true; $("#hud").hidden = false; document.body.classList.add("playing"); document.body.classList.toggle("decks", !!A.lanes); size(); $("#sheet .over").textContent = A.name; snd.tune(A.tune); hud(); }
let saved = [0, 0];
function finishAct() { mode = "between"; P.paper.show("w_cheer0"); snd.play("horn", { vol: 0.6 }); shout("ALL ABOARD", P.x, 3.4, 1.1); openTo = 0; setTimeout(() => { if (mode === "between") begin(act + 1); }, local && frozen ? 0 : 1700); }
function ending() {
  mode = "end"; const pct = total ? notes / total : 0, spuds = Math.max(3, Math.round(120 - pct * 90 - flattened * 1 + falls * 6)), m = Math.floor(clock / 60), s = String(Math.floor(clock % 60)).padStart(2, "0"); snd.tune("m_end", 0.5); snd.play("laugh", { vol: 0.6 });
  const best = Math.min(spuds, +(localStorage.getItem("toot-best") || 999)); localStorage.setItem("toot-best", best); $("#sheet .over").textContent = "The End";
  panel(`${spuds} potatoes`, "You beat the captain, so naturally you're on potato duty. Better playing means fewer to peel.", "Play it again", `<div><dt>♪</dt><dd>${notes} of ${total} notes</dd></div><div><dt>✂</dt><dd>${flattened} cutouts flattened</dd></div><div><dt>⏱</dt><dd>${m}:${s}</dd></div><div><dt>★</dt><dd>best: ${best} potatoes</dd></div>`);
  if (!$("#sheet img")) { const i = new Image(); i.src = "art/b_end.webp"; i.alt = "Willie laughing beside the potato bin"; i.style.cssText = "height:min(170px,22vh);display:block;margin:0 auto 6px;border:7px solid #fffaf0;box-shadow:0 3px 10px #0006"; $("#sheet").prepend(i); }
}
async function go() { await snd.wake(); $("#sheet img")?.remove(); snd.play("bell", { vol: 0.5 }); if (mode === "lost") { [notes, total] = saved; begin(act); } else if (mode === "title" || mode === "end") begin(0); }
$("#go").onclick = go;
const label = () => ($("#mute").innerHTML = `♪ <span class="site-long">Sound </span>${snd.mute() ? "off" : "on"}`); $("#mute").onclick = (e) => { snd.mute(!snd.mute()); label(); e.currentTarget.blur(); }; label();

const MAP = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump", Space: "jump", KeyZ: "jump", KeyX: "toot", KeyJ: "toot", KeyK: "toot", Enter: "toot", ArrowDown: "down", KeyS: "down", ShiftLeft: "side", ShiftRight: "side", KeyC: "side" };
const lit = {}; for (const e of document.querySelectorAll("[data-k],[data-for]")) (lit[e.dataset.k || e.dataset.for] ??= []).push(e);
const set = (k, v) => { if (v && !keys[k] && k in press) press[k] = 1; keys[k] = v; for (const e of lit[k]) e.classList.toggle("on", !!v || (k === "side" && P.turned)); };
// Buttons or keys: starts from the kind of device, then follows whichever you last used.
function input(t) { touch = t; document.body.classList.toggle("touch", t); for (const e of document.querySelectorAll("#keys dt[data-touch]")) { e.dataset.key ??= e.textContent; e.textContent = t ? e.dataset.touch : e.dataset.key; } }
input(touch);
addEventListener("keydown", (e) => { const k = MAP[e.code]; if (!k || mode !== "play" || e.ctrlKey || e.metaKey) return; e.preventDefault(); if (touch) input(false); if (!e.repeat) set(k, 1); });
addEventListener("keyup", (e) => { const k = MAP[e.code]; if (k) set(k, 0); }); addEventListener("blur", () => release());
// One entry per finger, so a thumb can slide from one button to the next and two can be held at once.
const fingers = new Map(), pad = $("#touch");
function hold(id, k) { const was = fingers.get(id); if (was === k) return; k ? fingers.set(id, k) : fingers.delete(id); if (was && ![...fingers.values()].includes(was)) set(was, 0); if (k) set(k, 1); }
function release() { fingers.clear(); for (const k in keys) set(k, 0); }
const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.("#touch button")?.dataset.k;
pad.addEventListener("pointerdown", (e) => { const k = under(e); if (!k) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {} hold(e.pointerId, k); snd.wake(); });
pad.addEventListener("pointermove", (e) => { if (fingers.has(e.pointerId)) { const k = under(e); if (k) hold(e.pointerId, k); } });
for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(n, (e) => hold(e.pointerId, null));
for (const n of ["touchstart", "touchmove", "contextmenu"]) $("#house").addEventListener(n, (e) => { if (n === "contextmenu" ? touch : mode === "play" && !e.target.closest("#card")) e.preventDefault(); }, { passive: false });
addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && !touch) input(true); }, true);
document.addEventListener("visibilitychange", () => { if (document.hidden) snd.tune(null); else { snd.wakeIfOn(); if (mode === "play") snd.tune(A.tune); } });

(async () => {
  size(); dress(); await Promise.all([loadPaper(), snd.load(), ...["pano0", "pano1", "b_deck", "b_wall", "b_kitchen", "b_goat", "b_teeth", "b_whistles", "b_bridge"].map(async (n) => (pics[n] = await picture(`art/${n}.webp`)))]);
  $("#lives").innerHTML = "<i></i>".repeat(FEEL.lives); for (const i of $("#lives").children) i.style.backgroundImage = `url(${iconURL("ring")})`;
  build(0); total = 0; mode = "title"; openTo = 1; P.paper.show("w_cheer0"); P.paper.position.set(8.3, 0, 0.4); { const m = actor("m_run2", -2.4, 0, 0.95, { z: 0.4 }); m.name = "title"; ship.position.x = 9; for (const f of foes) f.p.visible = false; camX = 3; cam.position.y = 3.6; } requestAnimationFrame(frame); $("#go").disabled = false; document.documentElement.dataset.ready = "1";
  addEventListener("pointerdown", async () => { if (mode === "title") { await snd.wake(); if (mode === "title") snd.tune("m_title"); } }, { once: true });
  if (local) window.__ts = { P, keys, press, FEEL, ACTS, get s() { return { mode, act, lives, notes, total, clock, falls, flattened, boss, foes, solids, hooks, shots, open, A }; }, start: (i = 0) => begin(i), drop: (x, y) => drop("brush", x, y, 0, 0, 0.55, P.z), freeze: (v = true) => (frozen = v), step(n = 1) { for (let i = 0; i < n; i++) tick(STEP); }, draw, set, god: (v) => { FEEL.lives = v ? 99 : 4; lives = FEEL.lives; }, tp: (x, y = 2, l = 0) => { spawnLane = l; place(x, y); camZ = P.z; cam.position.y = 3.55 + laneAt(l).y; }, scene, cam, renderer, curtain: (v) => (open = openTo = v) };
})();
