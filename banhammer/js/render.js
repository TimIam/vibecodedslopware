// Everything on screen in 3D. Draws any moment of the recording, so live play and replays are the same code.
import * as THREE from '../vendor/three.module.js';
import { W, H, B, GROUND, MINE_Y, isAir } from './world.js';
import { NP, NM, NE, STRIDE, PHANTOM, TPS, SHIFT } from './sim.js';

import { ITEMS, TIER } from './bags.js';

const CH = 16, N = W / CH, TILE = 16, CELL = 32, COLS = 8;
const T = { grassTop: 0, grassSide: 1, dirt: 2, stone: 3, coal: 4, iron: 5, diamond: 6, logSide: 7, logTop: 8, leaf: 9, plank: 10, cobble: 11, sand: 12, bedrock: 13, glass: 14, path: 15, brick: 16, red: 17, blue: 18, chest: 19, torch: 20 };
export const FACE = { [B.GRASS]: [T.grassTop, T.dirt, T.grassSide], [B.DIRT]: T.dirt, [B.STONE]: T.stone, [B.COAL]: T.coal, [B.IRON]: T.iron, [B.DIAMOND]: T.diamond, [B.LOG]: [T.logTop, T.logTop, T.logSide], [B.LEAF]: T.leaf, [B.PLANK]: T.plank, [B.COBBLE]: T.cobble, [B.SAND]: T.sand, [B.BEDROCK]: T.bedrock, [B.GLASS]: T.glass, [B.PATH]: T.path, [B.BRICK]: T.brick, [B.RED]: T.red, [B.BLUE]: T.blue, [B.CHEST]: T.chest };
export const BLOCK_COLOR = { [B.GRASS]: '#6fae45', [B.STONE]: '#8b8f98', [B.COAL]: '#33363d', [B.IRON]: '#d8a37c', [B.DIAMOND]: '#5fe3e0', [B.DIRT]: '#8a6242', [B.PLANK]: '#c89a5c', [B.BRICK]: '#b0584a', [B.GLASS]: '#bfe6f2', [B.RED]: '#b8473a', [B.BLUE]: '#3f79ab' };

function atlas() {
  const c = document.createElement('canvas'); c.width = COLS * CELL; c.height = 4 * CELL; const g = c.getContext('2d');
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tile = document.createElement('canvas'); tile.width = tile.height = TILE; const q = tile.getContext('2d');
  const px = (x, y, col) => { q.fillStyle = col; q.fillRect(x, y, 1, 1); };
  const hsl = (h, sa, l, v) => `hsl(${h} ${sa}% ${l + (r() - .5) * v}%)`;
  const fill = (h, sa, l, v) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, hsl(h, sa, l, v)); };
  const stone = () => { fill(222, 6, 55, 7); for (let k = 0; k < 7; k++) { const y = r() * 16 | 0, x = r() * 11 | 0; q.fillStyle = '#767a84'; q.fillRect(x, y, 3 + r() * 4, 1); } };
  const ore = (a, b) => { stone(); for (const [x, y] of [[3, 3], [10, 2], [6, 7], [12, 9], [2, 11], [8, 12]]) { q.fillStyle = b; q.fillRect(x, y, 3, 3); q.fillStyle = a; q.fillRect(x, y, 2, 2); px(x, y, '#ffffff66'); } };
  const planks = (h, sa, l) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, y % 4 === 3 ? hsl(h, sa, l - 15, 3) : hsl(h, sa, l + (y >> 2) % 2 * 3, 5)); for (const [x, y] of [[4, 0], [11, 4], [6, 8], [13, 12]]) { q.fillStyle = `hsl(${h} ${sa}% ${l - 15}%)`; q.fillRect(x, y, 1, 3); } };
  const D = {
    grassTop: () => fill(97, 42, 46, 10), dirt: () => fill(26, 36, 39, 9),
    grassSide: () => { fill(26, 36, 39, 9); for (let x = 0; x < 16; x++) for (let y = 0, h = 3 + r() * 3; y < h; y++) px(x, y, hsl(97, 42, 44, 9)); },
    stone, coal: () => ore('#2c2f36', '#484c55'), iron: () => ore('#e2ab83', '#a87456'), diamond: () => ore('#7ff2ec', '#2ba7b4'),
    logSide: () => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) px(x, y, hsl(28, 34, x % 4 === 1 ? 24 : 33, 6)); },
    logTop: () => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) | 0; px(x, y, hsl(33, 42, d === 7 ? 28 : d % 2 ? 50 : 60, 4)); } },
    leaf: () => fill(118, 40, 32, 16), plank: () => planks(34, 48, 57), red: () => planks(6, 55, 47), blue: () => planks(208, 45, 46),
    cobble: () => { fill(220, 5, 42, 5); for (const [x, y, w, h] of [[0, 0, 6, 4], [7, 0, 5, 5], [13, 1, 3, 4], [0, 5, 4, 5], [5, 6, 6, 4], [12, 6, 4, 5], [1, 11, 6, 4], [8, 11, 7, 4]]) { q.fillStyle = `hsl(220 6% ${54 + r() * 13}%)`; q.fillRect(x, y, w, h); q.fillStyle = '#ffffff22'; q.fillRect(x, y, w, 1); } },
    sand: () => fill(44, 52, 73, 6), bedrock: () => fill(230, 8, 20, 22), path: () => fill(36, 32, 55, 8),
    glass: () => { q.fillStyle = '#a9d8e6'; q.fillRect(0, 0, 16, 16); q.strokeStyle = '#eefaff'; q.strokeRect(.5, .5, 15, 15); q.fillStyle = '#d5f1fa'; for (let k = 0; k < 5; k++) q.fillRect(3 + k, 8 - k, 2, 1); },
    brick: () => { fill(16, 14, 66, 4); for (let y = 0; y < 4; y++) for (let x = -1; x < 2; x++) { q.fillStyle = `hsl(9 44% ${45 + r() * 9}%)`; q.fillRect(x * 8 + (y % 2) * 4 + 1, y * 4, 7, 3); } },
    chest: () => { planks(30, 58, 42); q.fillStyle = '#4b2f18'; q.fillRect(0, 6, 16, 1); q.fillStyle = '#f0d060'; q.fillRect(6, 5, 4, 4); },
    torch: () => { q.fillStyle = '#ffd873'; q.fillRect(0, 0, 16, 16); },
  };
  for (const [name, k] of Object.entries(T)) {
    q.clearRect(0, 0, 16, 16); D[name](); const x = k % COLS * CELL, y = (k / COLS | 0) * CELL, P = 8;
    g.imageSmoothingEnabled = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { g.save(); g.beginPath(); g.rect(x, y, CELL, CELL); g.clip(); g.drawImage(tile, x + P + a * TILE, y + P + b * TILE); g.restore(); }
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return t;
}
// direction, then the four corners; order gives outward-facing triangles
const SIDES = [
  { d: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] }, { d: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { d: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }, { d: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { d: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }, { d: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }];
const UV = [[0, 1], [1, 1], [1, 0], [0, 0]];
const M = new THREE.Matrix4(), V = new THREE.Vector3(), C = new THREE.Color();

export class View {
  constructor(canvas) {
    const g = this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    g.shadowMap.enabled = true; g.shadowMap.type = THREE.PCFShadowMap; g.toneMapping = THREE.ACESFilmicToneMapping; g.toneMappingExposure = 1.18;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, .1, 400);
    this.hemi = new THREE.HemisphereLight('#cfe6ff', '#8a7a62', 1.7); this.sun = new THREE.DirectionalLight('#fff1d6', 2.6); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); const s = this.sun.shadow.camera; s.left = s.bottom = -46; s.right = s.top = 46; s.near = 10; s.far = 220; this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .06;
    this.scene.add(this.hemi, this.sun, this.sun.target); this.scene.fog = new THREE.Fog('#a9d3ee', 70, 190); this.scene.background = new THREE.Color('#a9d3ee');
    this.mat = new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true });
    this.terrain = new THREE.Group(); this.scene.add(this.terrain);
    this.glow = new THREE.Group(); this.scene.add(this.glow); this.glow.visible = false;
    this.parts = []; this.box = new THREE.BoxGeometry(1, 1, 1);
    this.bits = new THREE.InstancedMesh(this.box, new THREE.MeshLambertMaterial(), 400); this.bits.frustumCulled = false; this.bits.count = 0; this.bits.setColorAt(0, C.set('#fff')); this.scene.add(this.bits);
    this.clouds(); this.marker(); this.makeHammer(); this.lines(); this.shake = 0; this.time = 0; this.falls = []; this.chars = [];
  }
  load(sim) {
    this.sim = sim; this.w = sim.world; this.falls = []; this.parts = []; this.editN = 0; this.glowN = -1;
    this.terrain.traverse(o => o.geometry && o.geometry.dispose()); this.terrain.clear();
    this.light(); this.chunks = []; this.dirty = new Set();
    for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); m.castShadow = m.receiveShadow = true; this.terrain.add(m); this.chunks.push(m); this.mesh(cx, cz); }
    for (const c of this.chars) { this.scene.remove(c.g); } this.dolls = [];
    this.chars = [...sim.players.map(p => this.person(p)), ...Array.from({ length: NM }, () => this.moldy()), this.ghost()];
    this.chars.forEach(c => this.scene.add(c.g));
  }
  resize() { const w = innerWidth, h = innerHeight - 52; this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.75)); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  // ---- light: sky and torch levels, 0 to 15, flooded through air
  see(b) { return b === B.AIR || b === B.TORCH || b === B.GLASS || b === B.LEAF; }
  light() {
    const w = this.w, n = W * W * H; this.sky = new Uint8Array(n); this.torch = new Uint8Array(n); const qs = [], qt = [];
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) for (let y = H - 1; y >= 0; y--) { const i = w.i(x, y, z); if (!this.see(w.b[i])) break; this.sky[i] = w.b[i] === B.LEAF ? 11 : 15; qs.push(i); }
    for (let i = 0; i < n; i++) if (w.b[i] === B.TORCH) { this.torch[i] = 14; qt.push(i); }
    this.flood(this.sky, qs); this.flood(this.torch, qt);
  }
  flood(L, q) {
    const w = this.w;
    for (let k = 0; k < q.length; k++) {
      const i = q[k], v = L[i] - 1; if (v < 1) continue; const x = i % W, z = (i / W | 0) % W, y = i / (W * W) | 0;
      for (const { d } of SIDES) { const X = x + d[0], Y = y + d[1], Z = z + d[2]; if (X < 0 || Y < 0 || Z < 0 || X >= W || Y >= H || Z >= W) continue; const j = w.i(X, Y, Z); if (L[j] < v && this.see(w.b[j])) { L[j] = v; q.push(j); } }
    }
    return q;
  }
  mesh(cx, cz) {
    const w = this.w, pos = [], nor = [], col = [], uv = [], ind = [], get = (x, y, z) => x < 0 || z < 0 || x >= W || z >= W ? B.AIR : w.get(x, y, z);
    const solid = (x, y, z) => { const b = get(x, y, z); return b !== B.AIR && b !== B.TORCH; };
    const lit = (x, y, z) => { if (x < 0 || z < 0 || x >= W || z >= W) return [15, 0]; if (y >= H) return [15, 0]; const i = w.i(x, y, z); return [this.sky[i], this.torch[i]]; };
    for (let y = 0; y < H; y++) for (let z = cz * CH; z < cz * CH + CH; z++) for (let x = cx * CH; x < cx * CH + CH; x++) {
      const b = w.b[w.i(x, y, z)]; if (b === B.AIR) continue;
      const torch = b === B.TORCH, f = FACE[b];
      for (let s = 0; s < 6; s++) {
        const { d, v } = SIDES[s], X = x + d[0], Y = y + d[1], Z = z + d[2]; if (Y < 0 || (!torch && solid(X, Y, Z))) continue;
        const [sk, to] = torch ? [15, 15] : lit(X, Y, Z), t = torch ? T.torch : Array.isArray(f) ? f[d[1] > 0 ? 0 : d[1] < 0 ? 1 : 2] : f;
        const S = Math.max(.13, (sk / 15) ** 1.6), O = (to / 15) ** 1.5, base = pos.length / 3, ao = [];
        for (let k = 0; k < 4; k++) {
          const c = v[k]; let a = 3;
          if (!torch) { const ax = [0, 1, 2].filter(i => !d[i]), e = c.map(q => q ? 1 : -1), p1 = [X, Y, Z], p2 = [X, Y, Z], p3 = [X, Y, Z]; p1[ax[0]] += e[ax[0]]; p2[ax[1]] += e[ax[1]]; p3[ax[0]] += e[ax[0]]; p3[ax[1]] += e[ax[1]]; const s1 = solid(...p1), s2 = solid(...p2); a = s1 && s2 ? 0 : 3 - s1 - s2 - solid(...p3); }
          ao.push(a); const m = [.5, .68, .85, 1][a];
          if (torch) pos.push(x + .42 + c[0] * .16, y + c[1] * .62, z + .42 + c[2] * .16); else pos.push(x + c[0], y + c[1], z + c[2]);
          nor.push(...d); col.push(Math.min(1.5, S + O * 1.15) * m, Math.min(1.4, S + O * .82) * m, Math.min(1.3, S * 1.04 + O * .45) * m);
          uv.push((t % COLS * CELL + 8 + UV[k][0] * TILE) / (COLS * CELL), ((t / COLS | 0) * CELL + 8 + UV[k][1] * TILE) / (4 * CELL));
        }
        if (ao[0] + ao[2] > ao[1] + ao[3]) ind.push(base, base + 1, base + 2, base, base + 2, base + 3); else ind.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeBoundingSphere();
    const m = this.chunks[cx + cz * N]; m.geometry.dispose(); m.geometry = g;
  }
  touch(x, z) { for (const [a, b] of [[x, z], [x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) if (a >= 0 && b >= 0 && a < W && b < W) this.dirty.add((a / CH | 0) + (b / CH | 0) * N); }
  edits() {
    const E = this.sim.edits, w = this.w;
    for (; this.editN < E.length; this.editN++) {
      const e = E[this.editN], i = w.i(e.x, e.y, e.z), b = w.b[i];
      for (const L of [this.sky, this.torch]) {
        if (!this.see(b)) { L[i] = 0; continue; }
        let v = b === B.TORCH && L === this.torch ? 14 : 0; for (const { d } of SIDES) { const X = e.x + d[0], Y = e.y + d[1], Z = e.z + d[2]; if (X >= 0 && Y >= 0 && Z >= 0 && X < W && Y < H && Z < W) v = Math.max(v, L[w.i(X, Y, Z)] - 1); }
        L[i] = v; for (const j of this.flood(L, [i])) this.touch(j % W, (j / W | 0) % W);
      }
      this.touch(e.x, e.z);
    }
    let n = 0; for (const k of this.dirty) { this.mesh(k % N, k / N | 0); this.dirty.delete(k); if (++n >= 2) break; }
  }

  // ---- people
  cube(w, h, d, col, x, y, z, parent) { const m = new THREE.Mesh(this.box, new THREE.MeshLambertMaterial({ color: col })); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
  limb(w, h, d, col, x, y, z, parent) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); this.cube(w, h, d, col, 0, -h / 2, 0, g); return g; }
  body(k) {
    const g = new THREE.Group(), b = new THREE.Group(); g.add(b);
    this.cube(.52, .56, .28, k.shirt, 0, .88, 0, b); this.cube(.54, .09, .3, '#2b2320', 0, .62, 0, b);
    const head = new THREE.Group(); head.position.y = 1.18; b.add(head);
    this.cube(.56, .52, .52, k.skin, 0, .27, 0, head);
    const c = document.createElement('canvas'); c.width = 16; c.height = 16; const q = c.getContext('2d'); q.fillStyle = k.skin; q.fillRect(0, 0, 16, 16);
    q.fillStyle = '#fff'; q.fillRect(2, 6, 4, 4); q.fillRect(10, 6, 4, 4); q.fillStyle = '#20242c'; q.fillRect(4, 7, 2, 3); q.fillRect(10, 7, 2, 3); q.fillStyle = '#00000040'; q.fillRect(6, 12, 4, 1); q.fillStyle = k.hair; q.fillRect(0, 0, 16, 3); if (k.brow) { q.fillRect(2, 4, 4, 1); q.fillRect(10, 4, 4, 1); }
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; const f = new THREE.Mesh(new THREE.PlaneGeometry(.56, .52), new THREE.MeshLambertMaterial({ map: t })); f.position.set(0, .27, .262); head.add(f);
    const L = this.limb(.17, .56, .2, k.shirt, -.355, 1.14, 0, b), R = this.limb(.17, .56, .2, k.shirt, .355, 1.14, 0, b);
    for (const a of [L, R]) this.cube(.18, .13, .21, k.skin, 0, -.52, 0, a);
    const l = this.limb(.22, .6, .24, k.pants, -.14, .6, 0, b), r = this.limb(.22, .6, .24, k.pants, .14, .6, 0, b);
    return { g, b, head, L, R, l, r, walk: 0, px: 0, pz: 0 };
  }
  person(p) {
    const k = p.look, c = this.body({ ...k, brow: true }), h = c.head, A = (...a) => this.cube(...a, h);
    A(.6, .14, .56, k.hair, 0, .5, -.02); A(.6, .34, .1, k.hair, 0, .34, -.26);
    if (k.hat === 'cap') { A(.62, .14, .58, k.shirt, 0, .58, 0); A(.5, .05, .26, k.shirt, 0, .53, .38); }
    if (k.hat === 'crown') { A(.6, .1, .58, '#ffc93c', 0, .6, 0); for (const x of [-.24, 0, .24]) A(.1, .12, .1, '#ffc93c', x, .7, .24); }
    if (k.hat === 'chef') { A(.56, .16, .54, '#fff', 0, .62, 0); A(.68, .2, .66, '#fff', 0, .8, 0); }
    if (k.hat === 'horns') { A(.12, .22, .12, '#f5ead0', -.26, .66, 0); A(.12, .22, .12, '#f5ead0', .26, .66, 0); }
    if (k.hat === 'bucket') { A(.64, .3, .62, '#9aa3ad', 0, .62, 0); A(.72, .06, .7, '#7c858f', 0, .47, 0); }
    if (k.hat === 'top') { A(.74, .05, .72, '#23262e', 0, .57, 0); A(.5, .4, .48, '#23262e', 0, .78, 0); A(.52, .07, .5, '#e4574c', 0, .64, 0); }
    if (k.hat === 'band') A(.6, .1, .56, '#ff5a36', 0, .42, 0);
    const it = new THREE.Group(); it.position.set(0, -.5, .06); it.rotation.x = 1.35; c.R.add(it); c.item = it; this.hold(c, p.bag.held[0]);
    const [chest, legs, boots] = [37, 38, 39].map(n => p.bag.first[n] && TIER[p.bag.first[n].tier]);
    if (chest) this.cube(.57, .4, .34, chest, 0, .97, 0, c.b);
    if (legs) for (const a of [c.l, c.r]) this.cube(.25, .36, .28, legs, 0, -.18, 0, a);
    if (boots) for (const a of [c.l, c.r]) this.cube(.255, .17, .3, boots, 0, -.52, .01, a);
    c.tag = this.tag(p.name); c.g.add(c.tag); return c;
  }
  // Whatever is in the selected slot is what they carry.
  hold(c, h) {
    const key = h.id + (h.tier || ''); if (c.held === key) return; c.held = key; const it = c.item; c.red = null;
    it.traverse(o => o.material && o.material.dispose()); it.clear(); if (!h.id) return;
    if (h.id === 'pick') { this.cube(.06, .62, .06, '#8a5c33', 0, .2, 0, it); this.cube(.07, .1, .52, TIER[h.tier], 0, .5, 0, it); }
    else if (h.id === 'sword') { this.cube(.05, .24, .07, '#6b4326', 0, .02, 0, it); this.cube(.06, .06, .26, '#caa24a', 0, .15, 0, it); this.cube(.05, .62, .11, TIER[h.tier], 0, .48, 0, it); }
    else if (h.id === 'crate') this.cube(.36, .3, .36, '#b8793f', 0, .22, .05, it);
    else this.cube(.26, .26, .26, BLOCK_COLOR[ITEMS[h.id].block] || '#c9c9c9', 0, .16, .05, it);
  }
  // The little figure on the inventory screen, in the same clothes, looking at your mouse.
  doll({ k, canvas, yaw, pitch, held }) {
    const p = this.sim.players[k], c = this.dolls[k] ||= this.person(p); if (c.tag.parent) c.g.remove(c.tag); this.hold(c, held);
    if (!this.booth) { this.booth = new THREE.Scene(); this.booth.background = new THREE.Color('#0f1522'); const s = new THREE.DirectionalLight('#fff', 2.6); s.position.set(2, 4, 5); this.booth.add(new THREE.HemisphereLight('#dfeaff', '#8a7a62', 2), s); this.boothCam = new THREE.PerspectiveCamera(24, 1, .1, 20); this.boothCam.position.set(0, 1.12, 6.1); this.boothCam.lookAt(0, 1.02, 0); }
    c.b.rotation.y = yaw * .55; c.head.rotation.set(pitch, yaw * .5, 0); c.R.rotation.x = -.35; c.L.rotation.x = .06;
    const g = this.gl, w = canvas.clientWidth, h = canvas.clientHeight, r = g.getPixelRatio(); if (!w || !h) return; const W2 = Math.round(w * r), H2 = Math.round(h * r); if (canvas.width !== W2 || canvas.height !== H2) { canvas.width = W2; canvas.height = H2; }
    this.boothCam.aspect = w / h; this.boothCam.updateProjectionMatrix(); this.booth.add(c.g);
    g.setViewport(0, 0, w, h); g.setScissor(0, 0, w, h); g.setScissorTest(true); g.render(this.booth, this.boothCam); g.setScissorTest(false); g.setViewport(0, 0, innerWidth, innerHeight - 52);
    canvas.getContext('2d').drawImage(g.domElement, 0, g.domElement.height - H2, W2, H2, 0, 0, W2, H2); this.booth.remove(c.g);
  }
  moldy() { const c = this.body({ shirt: '#5c6f5a', pants: '#4c4660', skin: '#93b86c', hair: '#5a7a42' }); this.cube(.2, .14, .2, '#d65b7b', .12, .58, -.05, c.head); c.mob = true; return c; }
  ghost() { const c = this.body({ shirt: '#c58cff', pants: '#c58cff', skin: '#e6ccff', hair: '#a060ff' }); c.g.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = .45; o.castShadow = false; } }); c.mob = true; return c; }
  tag(name) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 64; const q = c.getContext('2d'); q.font = '600 38px "Barlow Condensed", sans-serif'; const w = q.measureText(name).width + 24; q.fillStyle = '#10151ec0'; q.fillRect(192 - w / 2, 6, w, 52); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(name, 192, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); s.scale.set(2.4, .4, 1); s.position.y = 2.35; s.renderOrder = 20; return s;
  }
  pose(k, tf, dt) {
    const c = this.chars[k], R = this.sim.rec, a = Math.min(this.sim.tick, Math.floor(tf)), b = Math.min(this.sim.tick, a + 1), u = b === a ? 0 : tf - a, i = (a * NE + k) * STRIDE, j = (b * NE + k) * STRIDE;
    if (c.hold > 0) { c.hold -= dt; c.g.visible = true; return; }
    if (k < NP) this.hold(c, this.sim.players[k].bag.heldAt(tf / TPS));
    c.squash = 0; const here = R[i + 7] > 0; c.g.visible = here; if (!here) return;
    const far = Math.hypot(R[j] - R[i], R[j + 2] - R[i + 2]) > 1.2, m = far ? (u < .5 ? 0 : 1) : u, L = o => R[i + o] + (R[j + o] - R[i + o]) * m;
    const x = L(0), y = L(1), z = L(2); let dy = R[j + 3] - R[i + 3]; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    const v = Math.hypot(x - c.px, z - c.pz); c.walk += Math.min(v, .5) * 3.6; c.amp = (c.amp || 0) + (Math.min(1, v / Math.max(dt, .001) / 4) - (c.amp || 0)) * Math.min(1, dt * 10); c.px = x; c.pz = z;
    c.g.position.set(x, y, z); c.b.rotation.y = R[i + 3] + dy * u; c.b.scale.set(1, 1, 1); c.head.rotation.x = -L(4) * .8;
    const s = Math.sin(c.walk) * .75 * c.amp, sw = Math.max(0, R[i + 5]); c.l.rotation.x = s; c.r.rotation.x = -s; c.L.rotation.x = -s * .8 - (c.mob ? 1.3 : 0); c.R.rotation.x = s * .5 - (c.mob ? 1.3 : .25) - Math.sin(sw * Math.PI) * 1.7; c.R.rotation.z = Math.sin(sw * Math.PI) * .25;
    c.b.position.y = Math.abs(Math.sin(c.walk)) * .05 * c.amp;
    const hurt = R[i + 6]; if (hurt > 0 !== !!c.red) { c.red = hurt > 0; c.b.traverse(o => { if (o.material && o.material.emissive) o.material.emissive.set(c.red ? '#a01808' : '#000'); }); }
  }
  at(k) { return this.chars[k].g.position; }

  // ---- extras
  clouds() { const g = this.cloud = new THREE.InstancedMesh(this.box, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75, fog: false }), 60); let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 60; k += 3) { const x = r() * 300 - 100, z = r() * 300 - 100; for (let j = 0; j < 3; j++) { M.compose(V.set(x + (r() - .5) * 14, 66 + (r() * 2 | 0), z + (r() - .5) * 9), new THREE.Quaternion(), new THREE.Vector3(8 + r() * 14, 2, 6 + r() * 9)); g.setMatrixAt(k + j, M); } } g.frustumCulled = false; this.scene.add(g); }
  marker() { const m = this.mark = new THREE.Mesh(new THREE.ConeGeometry(.22, .4, 4), new THREE.MeshBasicMaterial({ color: '#ff5a36', depthTest: false, transparent: true, fog: false, toneMapped: false })); m.rotation.x = Math.PI; m.renderOrder = 21; this.scene.add(m); m.visible = false; }
  lines() {
    const mk = (n, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, fog: false, toneMapped: false })); l.renderOrder = 19; l.frustumCulled = false; l.visible = false; this.scene.add(l); return l; };
    this.trail = mk(400, '#ffd23c'); this.strike = mk(2, '#ff3b2f');
    this.cone = new THREE.Mesh(new THREE.CircleGeometry(3.2, 20, Math.PI / 2 - .6, 1.2), new THREE.MeshBasicMaterial({ color: '#54d7ff', transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.cone.rotation.order = 'YXZ'; this.scene.add(this.cone); this.cone.visible = false;
  }
  // Ore vision: rock vanishes, tunnels and ore stay.
  // In a verdict replay, only the subject's tunnel, and the ore as it was at the time.
  ores(on, pr, t) {
    this.glow.visible = on; this.terrain.visible = !on; this.cloud.visible = !on; const key = pr ? `${pr.pid}:${Math.floor(t * 4)}` : this.sim.edits.length; if (!on || this.glowN === key) return; this.glowN = key;
    if (!this.oreM) {
      const mk = (n, o, add) => { const m = new THREE.InstancedMesh(this.box, new THREE.MeshBasicMaterial({ transparent: add, opacity: o, depthWrite: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false }), n); m.frustumCulled = false; this.glow.add(m); return m; };
      this.oreM = mk(4000, 1, false); this.dugM = mk(9000, .16, true);
      const grid = new THREE.GridHelper(W, 12, '#5f7594', '#33445c'); grid.position.set(W / 2, GROUND + 1, W / 2); this.glow.add(grid);
    }
    const then = new Map(); if (pr) for (let k = this.sim.edits.length - 1; k >= 0 && this.sim.edits[k].t > t; k--) { const e = this.sim.edits[k]; then.set(this.w.i(e.x, e.y, e.z), e.was); }
    let a = 0, d = 0; const w = this.w, put = (m, n, x, y, z, s, col) => { m.setMatrixAt(n, M.makeScale(s, s, s).setPosition(x + .5, y + .5, z + .5)); m.setColorAt(n, C.set(col)); }, bait = new Set(w.veins.filter(v => v.bait).flatMap(v => v.cells.map(c => w.i(...c))));
    for (let y = 1; y < GROUND + 2; y++) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const i = w.i(x, y, z), b = then.has(i) ? then.get(i) : w.b[i];
      if (b === B.DIAMOND) { if (a < 4000) put(this.oreM, a++, x, y, z, bait.has(i) ? 1 : .72, bait.has(i) ? '#ff4fd0' : '#35d8e6'); }
      else if (y < 11 && (b === B.COAL || b === B.IRON)) { if (a < 4000) put(this.oreM, a++, x, y, z, .24, b === B.COAL ? '#59616f' : '#b0785a'); }
      else if (isAir(b) && y < GROUND && d < 9000) { const by = w.dugBy[i]; if (by >= 0 && pr && by !== pr.pid) continue; if (by >= 0) put(this.dugM, d++, x, y, z, .98, this.sim.players[by].look.shirt === '#2f3b52' ? '#8fa3d8' : this.sim.players[by].look.shirt); else if (SHAFT(x, y, z)) put(this.dugM, d++, x, y, z, .98, '#6d7480'); }
    }
    this.oreM.count = a; this.dugM.count = d; for (const m of [this.oreM, this.dugM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  makeHammer() { const g = this.hammer = new THREE.Group(); this.cube(1.1, 7, 1.1, '#8a5530', 0, 6.5, 0, g); this.cube(1.3, .5, 1.3, '#ffc93c', 0, 8.4, 0, g); this.cube(6.4, 3.2, 3.4, '#59616e', 0, 1.7, 0, g); for (const x of [-2.7, 2.7]) this.cube(1.1, 3.5, 3.7, '#ff5a36', x, 1.7, 0, g); g.visible = false; this.scene.add(g); }
  ban(k, done) { const c = this.chars[k]; c.hold = 1.15; const p = c.g.position.clone(); this.falls.push({ t: 0, p, c, done }); }
  burst(x, y, z, col, n = 7, v = 2.4, s = .13) { for (let k = 0; k < n && this.parts.length < 390; k++) this.parts.push({ x, y, z, vx: (Math.random() - .5) * v * 2, vy: Math.random() * v * 1.3 + 1, vz: (Math.random() - .5) * v * 2, t: .5 + Math.random() * .5, s: s * (.6 + Math.random() * .8), col }); }
  fx(dt) {
    for (const f of this.falls) {
      const was = f.t; f.t += dt; const h = this.hammer, T = .42; h.visible = true; h.position.copy(f.p); h.rotation.y = .5;
      if (f.t < T) h.position.y += 34 * (1 - (f.t / T) ** 2);
      else { if (was < T) { this.shake = 1; this.burst(f.p.x, f.p.y + .6, f.p.z, '#ff5a36', 40, 7, .3); this.burst(f.p.x, f.p.y + .4, f.p.z, '#e9e2d2', 50, 9, .35); f.done && f.done(); } f.c.b.scale.set(1.7, .07, 1.7); if (f.t > .95) h.position.y += (f.t - .95) ** 2 * 60; }
    }
    this.falls = this.falls.filter(f => f.t < 1.7); if (!this.falls.length) this.hammer.visible = false;
    let n = 0; this.parts = this.parts.filter(p => (p.t -= dt) > 0);
    for (const p of this.parts) { p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = p.s * Math.min(1, p.t * 3); this.bits.setMatrixAt(n, M.makeScale(s, s, s).setPosition(p.x, p.y, p.z)); this.bits.setColorAt(n++, C.set(p.col)); }
    this.bits.count = n; this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true; this.shake = Math.max(0, this.shake - dt * 2.2);
  }
  draw(tf, dt, o) {
    this.time += dt; if (!o.still) this.edits(); for (let k = 0; k < NE; k++) this.pose(k, tf, dt);
    this.ores(!!o.ores, o.proof, tf / TPS); this.fx(dt);
    const day = Math.min(1, tf / TPS / SHIFT), a = 1.05 - day * .72, tx = o.focus.x, tz = o.focus.z;
    this.sun.position.set(tx + Math.cos(a) * 80, GROUND + Math.sin(a) * 90, tz + 42); this.sun.target.position.set(tx, GROUND, tz); this.sun.color.set('#fff1d6').lerp(C.set('#ff9a55'), day * day); this.sun.intensity = 2.8 - day * .7; this.hemi.intensity = 1.75 - day * .5;
    const under = o.ores || this.cam.position.y < GROUND - 1; C.set('#9fd0f0').lerp(new THREE.Color('#f0b48c'), day * day); if (under) C.set(o.ores ? '#0c1420' : '#0b0d12'); this.scene.background.copy(C); this.scene.fog.color.copy(C); this.scene.fog.near = under ? 30 : 70; this.scene.fog.far = under ? 90 : 200;
    this.cloud.position.x = (this.time * .6) % 60; for (const m of this.oreM ? [this.dugM] : []) m.material.opacity = .15;
    this.chars.forEach((c, k) => { if (!c.tag) return; const d = this.cam.position.distanceTo(c.g.position), s = Math.max(1, d / 13); c.tag.scale.set(2.4 * s, .4 * s, 1); c.tag.position.y = 2.05 + .25 * s; c.tag.material.opacity = k === o.sel ? 1 : .8; });
    this.mark.visible = o.sel >= 0 && this.chars[o.sel].g.visible && !o.clean; if (this.mark.visible) { const c = this.chars[o.sel], s = c.tag.scale.y / .4; this.mark.position.copy(c.g.position); this.mark.position.y += 2.4 + .65 * s + Math.sin(this.time * 4) * .07; this.mark.scale.setScalar(s); this.mark.rotation.y = this.time * 2; }
    const pr = o.proof; this.cone.visible = this.strike.visible = this.trail.visible = false;
    if (pr) {
      const c = this.chars[pr.pid], p = c.g.position;
      if (pr.role === 'fighter' && c.g.visible) { this.cone.visible = true; this.cone.position.set(p.x, p.y + .06, p.z); this.cone.rotation.set(-Math.PI / 2, c.b.rotation.y + Math.PI, 0); const t = tf / TPS, h = pr.hits.find(e => t >= e.t && t < e.t + .3); if (h) { const q = this.strike.geometry.attributes.position; q.setXYZ(0, p.x, p.y + 1, p.z); q.setXYZ(1, h.x, h.y + 1, h.z); q.needsUpdate = true; this.strike.visible = true; this.strike.material.color.set(h.ang > 1.25 ? '#ff3b2f' : '#7dff8a'); } }
      if (pr.role !== 'fighter') { const q = this.trail.geometry.attributes.position, R = this.sim.rec; let n = 0; for (let k = Math.floor(pr.t0 * TPS); k <= tf && n < 400; k++) { const i = (k * NE + pr.pid) * STRIDE; if (R[i + 7]) q.setXYZ(n++, R[i], R[i + 1] + .15, R[i + 2]); } q.needsUpdate = true; this.trail.geometry.setDrawRange(0, n); this.trail.visible = n > 1; }
    }
    if (this.shake) { this.cam.position.x += (Math.random() - .5) * this.shake * .7; this.cam.position.y += (Math.random() - .5) * this.shake * .7; }
    if (o.doll) this.doll(o.doll);
    this.gl.render(this.scene, this.cam);
  }
  pick(nx, ny) { let best = -1, bd = .09; for (let k = 0; k < NP; k++) { if (!this.chars[k].g.visible) continue; for (const h of [.9, 1.5, this.chars[k].tag.position.y]) { V.copy(this.chars[k].g.position); V.y += h; V.project(this.cam); if (V.z > 1) continue; const d = Math.hypot((V.x - nx) * this.cam.aspect, V.y - ny); if (d < bd) { bd = d; best = k; } } } return best; }
}
import { SHAFTS } from './world.js';
function SHAFT(x, y, z) { return SHAFTS.some(s => z === s.z && x >= Math.min(s.x, s.hub.x) && x <= Math.max(s.x, s.hub.x) && y - (GROUND + 1 - Math.abs(x - s.x)) < 2); }
