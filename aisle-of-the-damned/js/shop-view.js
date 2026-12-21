// The look of a shop interior (yours and the neighbours'): the room shell, light, decor, the fixtures with their
// stock and price tags on show, and customers that move like people. View only: shop.js stays the rules.
// main.js calls buildRoom() when the zone is built, update() every frame and framing() for the camera.
// Models come from tools/art/shop.py (fix_*, good_*, shop_*); textures are drawn here on canvases.
import * as THREE from 'three';
import { spawn, preload, release, keep, heroFile } from './models.js';   // release(): free what leaves the room; keep(): geometry shared by every tag
import { shopToWorld } from './game.js';
import * as D from './data.js';
import * as Shop from './shop.js';
import { rng, hashStr } from './rng.js';
import { LOFT } from './home.js';
import { carry as carryInHands, npcRace } from './chars.js';   // a rigged customer holds what it picked in its two hands; staff come in every race

const STRIP = 0.8;        // decor strip behind the back walls' grid edge (nobody walks there)
const LAMP_POOL = 6;      // real hanging-lamp lights in a big room (the nearest lanterns get them); a stall has three
const SHOP_ZOOM = 1.15;   // a floor too big to show whole at this zoom is followed instead (framing)
const WALL_H = 3.3;
const BG = '#0c0a11';
// wall schemes: yours is teal; a neighbour gets one by name
const SCHEMES = [
  { wall: '#2c5a58', motif: '#e8c878', wood: '#5b3a24', trim: '#3d2617', rug: '#7c2230', rug2: '#d8a850' },
  { wall: '#573456', motif: '#e8b0c8', wood: '#4f3324', trim: '#34211a', rug: '#274a66', rug2: '#d8c070' },
  { wall: '#2f4168', motif: '#b8d0f0', wood: '#60402a', trim: '#3a271a', rug: '#6a2a52', rug2: '#e0b060' },
  { wall: '#4d5a30', motif: '#f0e0a0', wood: '#573823', trim: '#372417', rug: '#7a3a1e', rug2: '#e8d090' },
  { wall: '#6a3030', motif: '#f0c890', wood: '#4a2f20', trim: '#2e1d15', rug: '#22504a', rug2: '#d8b868' },
];
const GEN = { dry: ['good_gen_box', 'good_gen_sack', 'good_gen_can', 'good_gen_jar'], chilled: ['good_gen_bottle', 'good_gen_carton', 'good_gen_jar'], produce: ['good_gen_crate'] };
const GOOD_TINT = [[/honey|cider|oil|nectar/, '#f0a418'], [/salt/, '#5fa0e0'], [/flour/, '#e8cf8a'], [/cream|ice/, '#8fe0f0'], [/egg/, '#f0d8b0'], [/gossamer/, '#d08af0'], [/candy/, '#f0509a'], [/coal|ember/, '#e8501c'], [/kelp|eel/, '#3fb088'], [/spore/, '#9a6ad0'], [/lint|fluff|dust/, '#a898d8'], [/grease|spring/, '#6f8fc0'], [/truffle|jerky/, '#9a5a30'], [/tail/, '#d07070']];
const ARMOR_TINT = { cloth: '#8468c8', leather: '#a06c38', mail: '#8ea2bc', plate: '#d6dce6' };
const DECOR_MODELS = ['shop_window', 'shop_sconce', 'shop_candles', 'shop_barrel', 'shop_crates', 'shop_sacks', 'shop_plant', 'shop_wallshelf', 'shop_baskets', 'shop_broom', 'shop_clock', 'shop_sandwich', 'shop_streetlamp', 'shop_cauldron', 'shop_cabinet', 'shop_gumball', 'fix_door', 'fix_cart'];

// ---------------------------------------------------------------- canvas textures
const texCache = new Map();
function canvasTex(key, w, h, draw, { repeat = false, srgb = true } = {}) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };

function texPlanks() {
  return canvasTex('planks', 1024, 1024, (g, W, H) => {
    const r = rng(11);
    g.fillStyle = '#24160d'; g.fillRect(0, 0, W, H);
    const rows = 16, ph = H / rows;
    for (let row = 0; row < rows; row++) {
      let x = -r() * 380;
      while (x < W) {
        const len = 300 + r() * 330, hue = 24 + r() * 8, sat = 38 + r() * 14, lum = 30 + r() * 11;
        for (const ox of [0, -W, W]) {
          const px = x + ox;
          if (px > W || px + len < 0) continue;
          g.fillStyle = `hsl(${hue},${sat}%,${lum}%)`; g.fillRect(px + 1.5, row * ph + 1.5, len - 3, ph - 3);
          const gr = g.createLinearGradient(0, row * ph, 0, row * ph + ph);
          gr.addColorStop(0, 'rgba(255,230,190,0.13)'); gr.addColorStop(0.2, 'rgba(255,230,190,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
          g.fillStyle = gr; g.fillRect(px + 1.5, row * ph + 1.5, len - 3, ph - 3);
        }
        const rr = rng(Math.floor(x * 7 + row * 131) + 5);
        for (let k = 0; k < 7; k++) {
          const gy = row * ph + 6 + rr() * (ph - 12), gx = x + rr() * len * 0.4, gl = len * (0.3 + rr() * 0.6);
          g.strokeStyle = `rgba(40,20,8,${0.1 + rr() * 0.14})`; g.lineWidth = 1 + rr();
          for (const ox of [0, -W, W]) { g.beginPath(); g.moveTo(gx + ox, gy); g.bezierCurveTo(gx + ox + gl * 0.3, gy + rr() * 5 - 2.5, gx + ox + gl * 0.7, gy + rr() * 5 - 2.5, gx + ox + gl, gy + rr() * 3 - 1.5); g.stroke(); }
        }
        if (rr() < 0.3) { const kx = x + 40 + rr() * (len - 80), ky = row * ph + ph / 2 + (rr() - 0.5) * 20; for (const ox of [0, -W, W]) { g.fillStyle = 'rgba(40,20,8,0.5)'; g.beginPath(); g.ellipse(kx + ox, ky, 9, 5, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(30,14,6,0.35)'; g.beginPath(); g.ellipse(kx + ox, ky, 15, 9, 0, 0, 7); g.stroke(); } }
        for (const ox of [0, -W, W]) { g.fillStyle = 'rgba(20,10,5,0.7)'; g.fillRect(x + ox + 12, row * ph + 12, 4, 4); g.fillRect(x + ox + 12, row * ph + ph - 16, 4, 4); }   // nails
        x += len;
      }
    }
  }, { repeat: true });
}
function texWall(si) {
  const sc = SCHEMES[si];
  return canvasTex('wall' + si, 512, 1056, (g, W, H) => {
    const ppm = 320, rail = H - 1.05 * ppm;          // wainscot below the chair rail (1.05 m)
    g.fillStyle = sc.wall; g.fillRect(0, 0, W, rail);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; g.fillRect(i * W / 8, 0, W / 8, rail); }
    g.fillStyle = sc.motif;
    for (let row = 0; row < 7; row++) for (let col = 0; col < 4; col++) {
      const x = (col + (row % 2) * 0.5) * W / 4 + W / 8, y = row * 112 + 50;
      for (const ox of [0, -W]) {
        g.save(); g.translate(x + ox, y); g.globalAlpha = 0.2;
        g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(16, -12, 16, 6, 0, 26); g.bezierCurveTo(-16, 6, -16, -12, 0, -30); g.fill();
        g.globalAlpha = 0.16; g.beginPath(); g.arc(-22, 6, 6, 0, 7); g.arc(22, 6, 6, 0, 7); g.fill();
        g.globalAlpha = 0.3; g.beginPath(); g.arc(0, -2, 4, 0, 7); g.fill();
        g.restore();
      }
    }
    let gr = g.createLinearGradient(0, 0, 0, rail);
    gr.addColorStop(0, 'rgba(8,4,16,0.42)'); gr.addColorStop(0.3, 'rgba(8,4,16,0.08)'); gr.addColorStop(1, 'rgba(8,4,16,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, rail);
    // wainscot: two framed panels per tile
    g.fillStyle = sc.wood; g.fillRect(0, rail, W, H - rail);
    for (let i = 0; i < 2; i++) {
      const x = i * W / 2 + 22, y = rail + 40, w = W / 2 - 44, h = H - rail - 100;
      g.fillStyle = shade(sc.wood, 0.72); g.fillRect(x - 6, y - 6, w + 12, h + 12);
      g.fillStyle = shade(sc.wood, 1.18); g.fillRect(x, y, w, h);
      const rr = rng(40 + i);
      for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(30,15,6,${0.08 + rr() * 0.1})`; g.lineWidth = 1 + rr(); const gx = x + rr() * w; g.beginPath(); g.moveTo(gx, y); g.bezierCurveTo(gx + rr() * 8 - 4, y + h * 0.3, gx + rr() * 8 - 4, y + h * 0.7, gx + rr() * 6 - 3, y + h); g.stroke(); }
      g.fillStyle = 'rgba(255,225,180,0.18)'; g.fillRect(x, y, w, 3); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + h - 4, w, 4);
    }
    gr = g.createLinearGradient(0, rail, 0, H);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(8,3,10,0.1)'); gr.addColorStop(1, 'rgba(8,3,10,0.6)');
    g.fillStyle = gr; g.fillRect(0, rail, W, H - rail);
  }, { repeat: true });
}
function texCobble() {
  return canvasTex('cobble', 512, 512, (g, W, H) => {
    const r = rng(23);
    g.fillStyle = '#14131c'; g.fillRect(0, 0, W, H);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 6; col++) {
      const w = 76 + r() * 16, x = col * 86 + (row % 2) * 43 + r() * 6, y = row * 64 + r() * 5, l = 20 + r() * 9;
      for (const ox of [0, W]) { g.fillStyle = `hsl(${245 + r() * 20},${10 + r() * 8}%,${l}%)`; g.beginPath(); g.roundRect(x + ox - (ox ? W : 0) + 3, y + 3, w - 6, 56, 14); g.fill(); g.fillStyle = 'rgba(190,200,255,0.07)'; g.beginPath(); g.roundRect(x + ox - (ox ? W : 0) + 6, y + 5, w - 16, 14, 7); g.fill(); }
    }
  }, { repeat: true });
}
function texRug(si) {
  const sc = SCHEMES[si];
  return canvasTex('rug' + si, 256, 512, (g, W, H) => {
    g.fillStyle = sc.rug2; g.fillRect(0, 0, W, H);
    for (let x = 4; x < W; x += 9) { g.fillStyle = shade(sc.rug2, 0.8); g.fillRect(x, 0, 4, 16); g.fillRect(x, H - 16, 4, 16); }      // fringe
    g.fillStyle = sc.rug; g.fillRect(8, 18, W - 16, H - 36);
    g.strokeStyle = sc.rug2; g.lineWidth = 6; g.strokeRect(24, 34, W - 48, H - 68);
    g.lineWidth = 2; g.strokeRect(36, 46, W - 72, H - 92);
    g.fillStyle = shade(sc.rug, 0.72);
    for (let y = 80; y < H - 60; y += 44) for (let x = 60; x < W - 40; x += 44) { g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 14); g.lineTo(x - 14, y); g.fill(); }
    // the eye in the middle
    g.save(); g.translate(W / 2, H / 2);
    g.fillStyle = sc.rug; g.beginPath(); g.ellipse(0, 0, 76, 76, 0, 0, 7); g.fill();
    g.strokeStyle = sc.rug2; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 70, 70, 0, 0, 7); g.stroke();
    g.fillStyle = sc.rug2; g.beginPath(); g.moveTo(-56, 0); g.quadraticCurveTo(0, -44, 56, 0); g.quadraticCurveTo(0, 44, -56, 0); g.fill();
    g.fillStyle = '#1a1020'; g.beginPath(); g.ellipse(0, 0, 11, 24, 0, 0, 7); g.fill();
    g.restore();
    const r = rng(5);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${0.05 + r() * 0.06})`; g.fillRect(r() * W, r() * H, 2, 1); }
  });
}
function texBlob() {
  return canvasTex('blob', 128, 128, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, 4, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(6,3,12,0.62)'); gr.addColorStop(0.55, 'rgba(6,3,12,0.3)'); gr.addColorStop(1, 'rgba(6,3,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
}
function texSoftRect() {
  return canvasTex('softrect', 128, 128, (g, W) => { g.shadowColor = 'rgba(6,3,12,0.95)'; g.shadowBlur = 22; g.shadowOffsetX = 400; g.fillStyle = '#000'; g.fillRect(-400 + 30, 30, W - 60, W - 60); });
}
function texGlow() {
  return canvasTex('glow', 128, 128, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
}
function texFeet() {       // where the line for the till forms
  return canvasTex('feet', 64, 64, (g, W) => {
    g.fillStyle = 'rgba(244,224,160,0.9)';
    for (const [x, r] of [[22, -0.12], [42, 0.12]]) { g.save(); g.translate(x, 36); g.rotate(r); g.beginPath(); g.ellipse(0, 4, 7, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, -15, 6, 5, 0, 0, 7); g.fill(); g.restore(); }
    g.globalCompositeOperation = 'destination-out';
    const r = rng(9); for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.5})`; g.fillRect(r() * W, r() * W, 1 + r() * 3, 1 + r() * 2); }
  });
}
function texVoid() {
  return canvasTex('void', 256, 256, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(12,10,17,0)'); gr.addColorStop(0.6, 'rgba(12,10,17,0.85)'); gr.addColorStop(1, 'rgba(12,10,17,1)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
}
function texTag(text, band) {
  return canvasTex('tag:' + text + band, 128, 72, (g, W, H) => {
    g.fillStyle = '#2a1a10'; g.beginPath(); g.roundRect(0, 0, W, H, 10); g.fill();
    g.fillStyle = '#fbeeb8'; g.beginPath(); g.roundRect(5, 5, W - 10, H - 10, 7); g.fill();
    g.fillStyle = band; g.fillRect(5, 5, W - 10, 13);
    g.fillStyle = '#231510'; g.font = `900 ${text.length > 4 ? 36 : 44}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, W / 2, H / 2 + 10);
  });
}
function texSign(lines, { w = 512, h = 128, bg = '#2a1a12', fg = '#f0d890', glow = null, font = 'Georgia, serif' } = {}) {
  return canvasTex('sign:' + lines.join('|') + bg + fg + glow + w + h, w, h, (g, W, H) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.globalAlpha = 0.7; g.lineWidth = 4; g.strokeRect(8, 8, W - 16, H - 16); g.globalAlpha = 1; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
    if (glow) { g.shadowColor = glow; g.shadowBlur = 14; }
    const n = lines.length;
    lines.forEach((ln, i) => {
      let size = Math.min((H - 30) / n * (i === 0 ? 1 : 0.8), 200);
      g.font = `900 ${size}px ${font}`;
      while (g.measureText(ln).width > W - 44 && size > 10) { size -= 2; g.font = `900 ${size}px ${font}`; }
      g.fillText(ln, W / 2, H * (i + 0.5) / n + (n > 1 ? (i === 0 ? 5 : -3) : 2));
    });
  });
}

// ---------------------------------------------------------------- small builders
const stdMat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
function boxAt(parent, w, h, d, x, y, z, m) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; parent.add(b); return b; }
function decal(parent, tex, w, d, x, z, y, { color = 0xffffff, opacity = 1, add = false, rot = 0, order = 1 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !add }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, y, z); m.renderOrder = order;
  parent.add(m); return m;
}
function prop(parent, name, x, y, z, rot = 0, scale = 1) {
  const o = spawn(name, { scale: scale === 1 ? undefined : scale });
  o.position.set(x, y, z); o.rotation.y = rot; parent.add(o); return o;
}

// ---------------------------------------------------------------- state
let S = null;       // the room in view

// Compile the actual room light/material combinations while the player is outdoors.
// The staging scene never receives a frame and never replaces the active shop.
let prepared = false;
export function prepareRoom({ renderer, camera, shop, race, owner, customerRace, target }) {
  if (prepared || !shop || !renderer.compileAsync) return;
  prepared = true;
  const idle = fn => globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 20);
  const queue = [() => texPlanks(), () => texWall(0), () => texCobble(), () => texRug(0)];
  const models = [...DECOR_MODELS, ...shop.fixtures.map(f => f.type), 'customer_disguised', 'customer_villager__glimmerfae'];
  for (let i = 0; i < 4; i++) for (const base of ['customer_villager', 'customer_adventurer']) {
    models.push(heroFile(base, customerRace(shop.nextCust + i)));
  }
  const ready = preload(models);
  const next = () => {
    if (queue.length) { queue.shift()(); idle(next); return; }
    ready.then(async () => {
      const scene = new THREE.Scene(), zone = new THREE.Group();
      const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
      scene.add(zone, hemi, sun);
      const previous = S;
      try { buildRoom({ scene, zone, hemi, sun, renderer, shop, mine: true, owner, race }); }
      finally { S = previous; }
      // The double-sided wings use a different character shader from a regular
      // shopper. Warm both variants before a customer reaches the door.
      zone.add(spawn('customer_villager', { race: 'glimmerfae' }), spawn('customer_disguised'));
      await Promise.resolve(); // allow models already in the GLB cache to attach
      const old = renderer.getRenderTarget();
      let compiled;
      try { renderer.setRenderTarget(target()); compiled = renderer.compileAsync(scene, camera); }
      finally { renderer.setRenderTarget(old); }
      await compiled;
      release(zone);
    }).catch(e => console.warn('Shop shader warmup failed', e));
  };
  idle(next);
}

// ---------------------------------------------------------------- the room
export function buildRoom({ scene, zone, hemi, sun, renderer, shop, mine, owner, race, loft = false }) {
  scene.background = new THREE.Color(BG);
  hemi.intensity = 0; sun.intensity = 0;            // the shop brings its own light (removed with the zone)
  const si = mine ? 0 : 1 + hashStr(String(owner || shop.owner || 'n')) % (SCHEMES.length - 1), sc = SCHEMES[si];
  const r = rng(hashStr(String(owner || shop.owner || 'shop')) + 3);
  const [x0, z0] = shopToWorld(0, 0), [x1, z1] = shopToWorld(shop.w, shop.d);
  const xW = x0 - STRIP, zN = z0 - STRIP, W = x1 - xW, Dp = z1 - zN;
  const root = new THREE.Group(); root.name = 'shop-room'; zone.add(root);
  S = { shop, mine, zone, root, t: 0, fix: new Map(), fixGroup: null, lamps: [], spots: null, pool: [], focus: null, blobs: new Map(), cashier: null, cashierId: null, openSign: null, openState: null, x0, z0, x1, z1, queue: [], queueKey: null, motes: null, shadows: !!renderer?.shadowMap?.enabled, race: race || null };   // race: whose capital the store stands in

  // ---- light: violet ambient, a warm key from the front left, a cold moon rim from the windows
  // big: how much bigger than a stall's 12 x 10 floor this one is across (1 for a stall, 4 for a grand house)
  const big = Math.max(1, Math.sqrt(shop.w * shop.d / 120)), half = Math.hypot(W, Dp) / 2 + 2;
  const amb = new THREE.HemisphereLight(0xb0a6e0, 0x4a3840, 2.0 + 0.12 * (big - 1)); root.add(amb);
  const key = new THREE.DirectionalLight(0xffdfb4, 2.5); key.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  key.position.copy(key.target.position).add(new THREE.Vector3(-5, 14, 9).setLength(Math.max(17.5, half + 6))); root.add(key, key.target);
  if (S.shadows) {      // the shadow box holds the whole floor (a stall's was 22 m across)
    const e = Math.max(11, half), c = key.shadow.camera;
    key.castShadow = true; key.shadow.mapSize.set(big > 2 ? 4096 : 2048, big > 2 ? 4096 : 2048);
    c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 1; c.far = Math.max(40, key.position.distanceTo(key.target.position) + half + 4);
    key.shadow.bias = -0.0015; key.shadow.normalBias = 0.03;
  }
  const rim = new THREE.DirectionalLight(0x8fa6ff, 1.2); rim.position.set((x0 + x1) / 2 + 9, 7, (z0 + z1) / 2 - 6); rim.target.position.copy(key.target.position); root.add(rim, rim.target);

  // ---- floor, the street outside, darkness around
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, Dp), stdMat(0xffffff, { map: texPlanks(), roughness: 0.78 }));
  fl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? Dp / 4 : W / 4); });
  fl.rotation.x = -Math.PI / 2; fl.position.set(xW + W / 2, 0, zN + Dp / 2); fl.receiveShadow = true; root.add(fl);
  const cobM = stdMat(0xffffff, { map: texCobble(), roughness: 0.9 });
  for (const [cw, cd, cx, cz] of [[W + 9, 7, xW + W / 2 + 2.5, z1 + 3.5], [7, Dp + 2, x1 + 3.5, zN + Dp / 2 - 1]]) {      // the street runs along the front and the open side only
    const cob = new THREE.Mesh(new THREE.PlaneGeometry(cw, cd), cobM);
    const uv = cob.geometry.attributes.uv, p = cob.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + cx) / 3, (p.getY(i) - cz) / 3);
    cob.rotation.x = -Math.PI / 2; cob.position.set(cx, -0.06, cz); cob.receiveShadow = true; root.add(cob);
  }
  decal(root, texVoid(), W + 15, Dp + 15, xW + W / 2 + 1.2, zN + Dp / 2 + 1.2, -0.03, { order: 0 });

  // ---- back walls (north and west), cut-away front walls (east and south)
  const wallTex = texWall(si), wood = stdMat(sc.wood), trim = stdMat(sc.trim), cap = stdMat(shade(sc.trim, 0.55));
  const wallN = new THREE.Mesh(new THREE.PlaneGeometry(W, WALL_H), stdMat(0xffffff, { map: wallTex, roughness: 0.9 }));
  wallN.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * W / 1.6; });
  wallN.position.set(xW + W / 2, WALL_H / 2, zN); wallN.receiveShadow = true; root.add(wallN);
  const wallW = new THREE.Mesh(new THREE.PlaneGeometry(Dp, WALL_H), stdMat(0xffffff, { map: wallTex, roughness: 0.9 }));
  wallW.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * Dp / 1.6; });
  wallW.rotation.y = Math.PI / 2; wallW.position.set(xW, WALL_H / 2, zN + Dp / 2); wallW.receiveShadow = true; root.add(wallW);
  boxAt(root, W + 0.3, WALL_H, 0.3, xW + W / 2 - 0.15, WALL_H / 2, zN - 0.151, cap);
  boxAt(root, 0.3, WALL_H, Dp, xW - 0.151, WALL_H / 2, zN + Dp / 2, cap);
  for (const [len, hor] of [[W, true], [Dp, false]]) {          // skirting, chair rail, crown
    for (const [h, y, t, m] of [[0.2, 0.1, 0.07, trim], [0.09, 1.07, 0.06, trim], [0.16, WALL_H - 0.08, 0.1, trim]]) {
      if (hor) boxAt(root, len, h, t, xW + len / 2, y, zN + t / 2, m); else boxAt(root, t, h, len, xW + t / 2, y, zN + len / 2, m);
    }
  }
  boxAt(root, 0.2, WALL_H, 0.2, xW + 0.1, WALL_H / 2, zN + 0.1, trim);                    // corner post
  boxAt(root, 0.34, WALL_H + 0.04, 0.34, x1 + 0.02, WALL_H / 2, zN - 0.02, trim);          // where the cut walls start
  boxAt(root, 0.34, WALL_H + 0.04, 0.34, xW - 0.02, WALL_H / 2, z1 + 0.02, trim);
  // the walls in runs of a stall's length: one run on a stall's floor, more along a bigger one (the decor below)
  const segN = Math.max(1, Math.round(shop.w / 12)), segWd = Math.max(1, Math.round(shop.d / 10));
  const nAt = (k, fx) => x0 + (k + fx / 12) * shop.w / segN, wAt = (k, fz) => z0 + (k + fz / 10) * shop.d / segWd;
  const studsN = Array.from({ length: 3 * segN + 1 }, (_, i) => xW + W * i / (3 * segN)), studsW = Array.from({ length: 2 * segWd + 1 }, (_, i) => zN + Dp * i / (2 * segWd));
  for (const x of studsN.slice(1, -1)) boxAt(root, 0.16, WALL_H, 0.07, x, WALL_H / 2, zN + 0.035, trim);     // timber studs
  for (const z of studsW.slice(1, -1)) boxAt(root, 0.07, WALL_H, 0.16, xW + 0.035, WALL_H / 2, z, trim);
  const stub = 0.42, [dx] = shopToWorld(shop.door + 0.5, 0);
  boxAt(root, 0.3, stub, Dp + 0.2, x1 + 0.15, stub / 2, zN + Dp / 2 + 0.1, wood); boxAt(root, 0.34, 0.05, Dp + 0.24, x1 + 0.15, stub + 0.025, zN + Dp / 2 + 0.1, cap);
  const sl = dx - 1.12 - xW, sr = x1 + 0.3 - (dx + 1.12);
  boxAt(root, sl, stub, 0.3, xW + sl / 2, stub / 2, z1 + 0.15, wood); boxAt(root, sl + 0.04, 0.05, 0.34, xW + sl / 2, stub + 0.025, z1 + 0.15, cap);
  boxAt(root, sr, stub, 0.3, dx + 1.12 + sr / 2, stub / 2, z1 + 0.15, wood); boxAt(root, sr + 0.04, 0.05, 0.34, dx + 1.12 + sr / 2, stub + 0.025, z1 + 0.15, cap);

  // ---- soft dark where the walls meet the floor
  decal(root, texSoftRect(), W + 1.2, 2.4, xW + W / 2, zN + 0.25, 0.006, { opacity: 0.7 });
  decal(root, texSoftRect(), 2.4, Dp + 1.2, xW + 0.25, zN + Dp / 2, 0.006, { opacity: 0.7 });
  decal(root, texSoftRect(), 1.6, Dp + 1, x1 + 0.2, zN + Dp / 2, 0.006, { opacity: 0.45 });
  decal(root, texSoftRect(), W + 1, 1.6, xW + W / 2, z1 + 0.2, 0.006, { opacity: 0.45 });

  // ---- door, sign, the street (the loft upstairs has none: buildLoft puts the stairs there)
  if (!loft) {
  prop(root, 'fix_door', dx, 0, z1 + 0.15);
  const name = String(owner || shop.owner || 'YOUR').toUpperCase().slice(0, 14);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.46), new THREE.MeshBasicMaterial({ map: texSign([name + "'S", 'DAMNED GOODS'], { w: 512, h: 128, bg: '#3a2416', fg: '#f4dc98' }), color: 0xd8d0c0 }));
  sign.position.set(dx, 2.98, z1 + 0.15 + 0.112); root.add(sign);
  S.openSign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.3), new THREE.MeshBasicMaterial({ transparent: true })); S.openSign.position.set(dx - 0.48, 1.72, z1 + 0.15 + 0.06); root.add(S.openSign);
  decal(root, texRug(si), 1.7, 3.4, dx, z1 - 1.9, 0.012, { order: 2 }).material.color.set(0xb8b0a8);
  const mat = decal(root, texSign(['WELCOME', '(no refunds)'], { w: 256, h: 128, bg: '#3a2a22', fg: '#d8c090' }), 1.3, 0.62, dx, z1 + 0.86, -0.045, { order: 2 }); mat.material.color.set(0x9088a0);
  prop(root, 'shop_streetlamp', dx - 2.9, -0.06, z1 + 1.7, Math.PI * 0.2);
  prop(root, 'shop_sandwich', dx + 2.0, -0.06, z1 + 1.35, -0.35);
  const special = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.82), new THREE.MeshBasicMaterial({ map: texSign(['BAT', 'WINGS', '2 for 5g'], { w: 192, h: 288, bg: null, fg: '#e8e4d0', font: '"Comic Sans MS", "Segoe Print", cursive' }), transparent: true, opacity: 0.9 }));
  const sw = new THREE.Group(); sw.position.set(dx + 2.0, -0.06, z1 + 1.35); sw.rotation.y = -0.35; root.add(sw);
  special.position.set(0, 0.55, 0.335); special.rotation.x = -0.245; sw.add(special);
  for (let i = 0; i < 2; i++) prop(root, 'fix_cart', dx + 3.5 + i * 0.62, -0.06, z1 + 1.0 + i * 0.12, Math.PI / 2 + 0.1 * i);
  const street = new THREE.PointLight(0xffb060, 9, 7, 1.8); street.position.set(dx - 2.5, 2.6, z1 + 1.4); root.add(street);
  decal(root, texGlow(), 5, 5, dx - 2.6, z1 + 1.5, -0.04, { color: 0xff9a40, opacity: 0.22, add: true });
  decal(root, texGlow(), 3.2, 2.4, dx, z1 + 0.9, -0.04, { color: 0xffb050, opacity: 0.3, add: true });
  }
  // a studio flat's shop: the stairs up to the loft in its back right corner (js/home.js HOME.stairs)
  if (shop.stairs) {
    const [sx, sz] = shopToWorld(shop.stairs[0] + 0.5, shop.stairs[1] + 0.2);
    prop(root, 'dun_stairs', sx, 0, sz, Math.PI, 0.45);
    const t = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.36), new THREE.MeshBasicMaterial({ map: texSign(['UPSTAIRS', '(home)'], { w: 256, h: 76, bg: '#3a2416', fg: '#f4dc98' }) }));
    t.position.set(sx, 2.5, zN + 0.03); root.add(t);
  }

  // ---- decor in the strip behind the grid: the north wall faces you (+Z), the west wall faces +X. A stall's walls
  // (12 x 10 cells) carry one run of it; a bigger floor repeats the run along each wall (segN runs north, segWd
  // west), so a grand house has a long wall of windows, sconces and clutter, not a stall's few pieces pulled apart.
  const N = (k, name, fx, y = 0, back = 0.4, rot = 0, s = 1) => prop(root, name, nAt(k, fx), y, zN + back, rot, s);
  const Wd = (k, name, fz, y = 0, back = 0.4, rot = 0, s = 1) => prop(root, name, xW + back, y, wAt(k, fz), Math.PI / 2 + rot, s);
  prop(root, 'shop_cauldron', xW + 0.52, 0, zN + 0.56, Math.PI / 4, 0.82);
  for (let k = 0; k < segN; k++) {
    const last = k === segN - 1, alt = (a, b) => (k && r() < 0.45 ? b : a);       // later runs vary their clutter
    N(k, alt('shop_cabinet', 'shop_wallshelf'), 2.05, 0, 0.27);
    N(k, 'shop_sconce', 3.5, 2.25, 0.0);
    N(k, 'shop_window', 4.75, 1.15, 0.0);
    N(k, r() < 0.5 ? 'shop_sacks' : 'shop_crates', 4.75, 0, 0.42, r() * 0.3 - 0.15, 0.9);
    N(k, 'shop_wallshelf', 6.35, 1.8, 0.0);
    N(k, 'shop_barrel', 5.95, 0, 0.42, r() * 6);
    N(k, alt('shop_crates', 'shop_baskets'), 7.0, 0, 0.42, 0.1, 0.85);
    N(k, 'shop_sconce', 7.85, 2.25, 0.0);
    N(k, 'shop_window', 9.0, 1.15, 0.0);
    N(k, 'shop_plant', 8.3, 0, 0.42, r() * 6, 0.9);
    if (last) {
      N(k, 'shop_clock', 10.45, 2.15, 0.0);
      N(k, 'shop_broom', 10.5, 0, 0.42, 0);
      N(k, 'shop_candles', 11.45, 0, 0.42, 0.4, 1.2);
    } else {
      N(k, 'shop_wallshelf', 10.6, 1.8, 0.0);
      N(k, alt('shop_barrel', 'shop_sacks'), 10.9, 0, 0.42, r() * 6, 0.9);
    }
  }
  for (let k = 0; k < segWd; k++) {
    const last = k === segWd - 1, alt = (a, b) => (k && r() < 0.45 ? b : a);
    Wd(k, 'shop_wallshelf', 1.5, 1.8, 0.0);
    Wd(k, 'shop_barrel', 1.25, 0, 0.42, r() * 6);
    Wd(k, alt('shop_sacks', 'shop_crates'), 2.1, 0, 0.42, 0.2, 0.8);
    Wd(k, 'shop_window', 3.6, 1.15, 0.0);
    Wd(k, 'shop_sconce', 5.15, 2.25, 0.0);
    Wd(k, 'shop_plant', 5.2, 0, 0.42, r() * 6, 0.85);
    Wd(k, 'shop_window', 6.8, 1.15, 0.0);
    Wd(k, alt('shop_baskets', 'shop_barrel'), 8.2, 0, 0.42, 0);
    Wd(k, last ? 'shop_gumball' : 'shop_cabinet', 9.2, 0, last ? 0.4 : 0.27, 0);
  }
  // notices pinned to the walls, and bunting under the crown
  const notice = (lines, w, h, north, at, y, tilt) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stdMat(0xffffff, { map: texSign(lines, { w: 256, h: Math.round(256 * h / w), bg: '#dcc89c', fg: '#3a2416' }), roughness: 0.95 }));
    if (north) m.position.set(at, y, zN + 0.02); else { m.position.set(xW + 0.02, y, at); m.rotation.y = Math.PI / 2; }
    m.rotateZ(tilt); root.add(m);
  };
  notice(['NO REFUNDS', 'NO RETURNS', 'NO REVENANTS'], 0.78, 0.62, true, nAt(segN - 1, 11.45), 1.75, 0.04);
  notice(['SHOPLIFTERS', 'WILL BE', 'HEXED'], 0.74, 0.62, false, wAt(segWd - 1, 8.5), 1.85, -0.05);
  notice(['TODAY', 'BAT WINGS', '2 for 5g'], 0.62, 0.7, true, nAt(0, 3.45), 1.55, -0.03);
  if (segN > 1) notice(['STAFF', 'ONLY', '(and ghosts)'], 0.62, 0.62, true, nAt(segN - 2, 11.2), 1.6, 0.03);
  if (segWd > 1) notice(['MIND', 'THE', 'MIMICS'], 0.62, 0.62, false, wAt(0, 8.4), 1.7, 0.04);
  const flags = [], fcol = [], pal = [sc.rug, sc.rug2, '#e8dcc0', sc.motif, '#5a8a50'].map(c => new THREE.Color(c));
  const span = (ax, az, bx, bz, n, k0) => {
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 0.82) / n, um = (i + 0.41) / n, sag = u => 2.86 - 0.34 * Math.sin(u * Math.PI);
      const P = (u, y) => [ax + (bx - ax) * u, y, az + (bz - az) * u];
      flags.push(...P(u0, sag(u0)), ...P(u1, sag(u1)), ...P(um, sag(um) - 0.3));
      const c = pal[(i + k0) % pal.length]; for (let v = 0; v < 3; v++) fcol.push(c.r * (v === 2 ? 0.7 : 1), c.g * (v === 2 ? 0.7 : 1), c.b * (v === 2 ? 0.7 : 1));
    }
  };
  for (let i = 0; i < studsN.length - 1; i++) span(studsN[i] + 0.15, zN + 0.14, studsN[i + 1] - 0.15, zN + 0.14, 13, i);
  for (let i = 0; i < studsW.length - 1; i++) span(xW + 0.14, i === studsW.length - 2 ? z1 - 0.3 : studsW[i + 1] - 0.15, xW + 0.14, i ? studsW[i] + 0.15 : zN + 0.3, 14, i % 2 ? 3 : 1);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(flags, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3)); bg.computeVertexNormals();
  root.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })));

  // ---- lamp light: hanging lanterns with real light, sconces and cursed things with painted glow. A stall hangs
  // three; a bigger floor hangs one every ~11 m, every one with its pool of light on the floor, and a few real
  // lights (LAMP_POOL) go to the lanterns nearest the player (update()), so the shader stays the same size.
  const lampAt = (lx, lz, y, color, power, dist, pool) => {
    const l = new THREE.PointLight(color, power, dist, 1.7); l.position.set(lx, y, lz); root.add(l);
    const d = pool ? decal(root, texGlow(), pool, pool, lx, lz, 0.008, { color, opacity: 0.2, add: true }) : null;
    S.lamps.push({ l, d, base: power, ph: r() * 10, op: 0.2 });
  };
  const hang = segN * segWd === 1 ? [[0.24, 0.42], [0.74, 0.42], [0.5, 0.78]].map(([fx, fz]) => [x0 + shop.w * fx, z0 + shop.d * fz]) : [];
  if (!hang.length) {
    const cols = Math.max(2, Math.round(shop.w / 11)), rows = Math.max(2, Math.round(shop.d / 11));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) hang.push([x0 + shop.w * (i + 0.5) / cols, z0 + shop.d * (j + 0.45) / rows]);
  }
  if (segN * segWd === 1) for (const [lx, lz] of hang) lampAt(lx, lz, 3.0, 0xffb468, 34, 11, 6.5);          // lamps hang above the cut-away: only their light shows
  else {          // every bigger floor has the same six lights (one shader for all of them)
    S.spots = hang.map(([lx, lz]) => ({ x: lx, z: lz, ph: r() * 10, d: decal(root, texGlow(), 6.5, 6.5, lx, lz, 0.008, { color: 0xffb468, opacity: 0.2, add: true }), light: null }));
    for (let i = 0; i < LAMP_POOL; i++) { const l = new THREE.PointLight(0xffb468, 0, 11, 1.7); l.position.set(hang[i % hang.length][0], 3.0, hang[i % hang.length][1]); root.add(l); S.pool.push({ l, spot: null, k: 0 }); }
  }
  const halo = (north, at, y, color, size, opacity) => {       // painted bloom on the wall behind a light
    const h = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: texGlow(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    if (north) h.position.set(at, y, zN + 0.03); else { h.position.set(xW + 0.03, y, at); h.rotation.y = Math.PI / 2; }
    h.renderOrder = 2; root.add(h);
  };
  for (let k = 0; k < segN; k++) { halo(true, nAt(k, 3.5), 2.2, 0xffb060, 2.4, 0.32); halo(true, nAt(k, 7.85), 2.2, 0xffb060, 2.4, 0.32); }
  for (let k = 0; k < segWd; k++) halo(false, wAt(k, 5.15), 2.2, 0xffb060, 2.4, 0.32);
  for (let k = 0; k < segN; k++) { halo(true, nAt(k, 4.75), 2.0, 0x5f7cff, 3.4, 0.3); halo(true, nAt(k, 9.0), 2.0, 0x5f7cff, 3.4, 0.3); }
  for (let k = 0; k < segWd; k++) { halo(false, wAt(k, 3.6), 2.0, 0x5f7cff, 3.4, 0.3); halo(false, wAt(k, 6.8), 2.0, 0x5f7cff, 3.4, 0.3); }
  lampAt(xW + 0.6, zN + 0.6, 1.3, 0x66ff6a, 7, 5, 3.4);                                    // the cauldron
  S.lamps.at(-1).op = 0.3; S.lamps.at(-1).d.material.opacity = 0.3;

  // ---- moonlight through the windows: a cold pool on the floor in front of each, against the warm lamps
  const moon = [];
  for (let k = 0; k < segN; k++) moon.push([true, nAt(k, 4.75)], [true, nAt(k, 9.0)]);
  for (let k = 0; k < segWd; k++) moon.push([false, wAt(k, 3.6)], [false, wAt(k, 6.8)]);
  for (const [north, at] of moon) {
    const mx = north ? at + 0.25 : xW + 1.55, mz = north ? zN + 1.55 : at + 0.25;
    decal(root, texGlow(), north ? 2.5 : 3.6, north ? 3.6 : 2.5, mx, mz, 0.009, { color: 0x4f6cff, opacity: 0.34, add: true });
  }

  // ---- dust in the air (more of it on a bigger floor, up to 400 motes)
  const n = Math.min(400, Math.round(90 * shop.w * shop.d / 120)), pos = new Float32Array(n * 3), seed = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = xW + r() * W; pos[i * 3 + 1] = 0.4 + r() * 2.6; pos[i * 3 + 2] = zN + r() * Dp; seed.push(r() * 6.28, 0.2 + r() * 0.5); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  S.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: texGlow(), color: 0xffe2b0, size: 0.07, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  S.motes.userData = { seed, base: pos.slice() }; S.motes.renderOrder = 5; root.add(S.motes);

  S.fixGroup = new THREE.Group(); S.fixGroup.name = 'shop-fixtures'; zone.add(S.fixGroup);
  syncFixtures(shop);
  return root;
}

// ---------------------------------------------------------------- the loft upstairs in a studio flat (js/home.js)
// The shop room's walls, floor and lamps on the loft's small floor (no door or street: the stairs come up at the front),
// with a bed against the back wall, a desk and the bank chest. Existing models only (Codex owns the art).
export function buildLoft({ scene, zone, hemi, sun, renderer, room, owner, race }) {
  const root = buildRoom({ scene, zone, hemi, sun, renderer, shop: room, mine: true, owner, race, loft: true });
  const at = (cx, cz) => shopToWorld(cx, cz);
  const [bx, bz] = at(LOFT.bed[0] + 1, LOFT.bed[1] + 1);           // the bed covers 2 x 2 cells
  const bed = new THREE.Group(); bed.position.set(bx, 0, bz); root.add(bed);
  boxAt(bed, 1.9, 0.32, 1.9, 0, 0.16, 0, stdMat(0x6a4a30));          // frame
  boxAt(bed, 1.8, 0.16, 1.75, 0, 0.4, 0.04, stdMat(0xd8c8a8));        // mattress
  boxAt(bed, 1.8, 0.1, 1.05, 0, 0.5, 0.36, stdMat(0x7a4a6a));         // blanket
  boxAt(bed, 0.7, 0.14, 0.4, -0.45, 0.52, -0.62, stdMat(0xf0e8d8)); boxAt(bed, 0.7, 0.14, 0.4, 0.45, 0.52, -0.62, stdMat(0xf0e8d8));   // pillows
  const [cx, cz] = at(LOFT.chest[0] + 0.5, LOFT.chest[1] + 0.5);
  prop(root, 'loot_chest', cx, 0, cz, 0);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34), new THREE.MeshBasicMaterial({ map: texSign(['BANK', 'CHEST'], { w: 256, h: 78, bg: '#3a2416', fg: '#f4dc98' }) }));
  const [, zN] = at(0, 0); tag.position.set(cx, 2.1, zN - STRIP + 0.03); root.add(tag);
  const [dx, dz] = at(LOFT.desk[0] + 0.5, LOFT.desk[1] + 0.5);
  prop(root, 'shop_cabinet', dx, 0, dz, 0, 0.9);
  prop(root, 'shop_candles', dx + 1.1, 0, dz - 0.1, 0.3, 1.1);
  const [px, pz] = at(LOFT.plant[0] + 0.5, LOFT.plant[1] + 0.5); prop(root, 'shop_plant', px, 0, pz, 0, 0.9);
  const [sx, sz] = at(room.door + 0.5, room.d - 0.2);
  prop(root, 'dun_stairs', sx, -0.02, sz, 0, 0.45);                   // the stairs down to the shop
  const rug = decal(root, texRug(0), 1.6, 2.4, ...at(room.w / 2, room.d / 2 + 0.4), 0.012, { order: 2 }); rug.material.color.set(0xc0b0a0);
  return root;
}

// ---------------------------------------------------------------- what stands on a slot
const sceneCache = new Map();     // model name -> loaded scene (so stock can be cloned in the same frame)
function unit(name, tint, tint2) {
  const g = new THREE.Group();
  const fill = scene => {
    const inst = scene.clone(true);
    if (tint || tint2) inst.traverse(m => { if (m.isMesh && (m.material.name === 'tint' || m.material.name === 'tint2')) { const c = m.material.name === 'tint' ? tint : tint2; if (c) m.material = tinted(m.material, c); } });
    g.add(inst);
  };
  if (sceneCache.has(name)) { if (sceneCache.get(name)) fill(sceneCache.get(name)); }
  else preload([name]).then(([res]) => { sceneCache.set(name, res.ok ? res.scene : null); if (res.ok) fill(res.scene); else g.add(spawn(name)); });
  return g;
}
const tintCache = new Map();
function tinted(m, color) { const k = m.uuid + color; if (!tintCache.has(k)) { const c = m.clone(); c.color.set(color); tintCache.set(k, c); } return tintCache.get(k); }
function goodLook(item) {
  if (item.type === 'gear') {
    const s = item.slot || '', b = String(item.base || '') + ' ' + String(item.name || '').toLowerCase();
    const m = s === 'head' ? 'helm' : s === 'chest' || s === 'shoulders' ? 'chest' : s === 'feet' ? 'boots' : ['hands', 'waist', 'legs'].includes(s) ? 'bundle'
      : ['neck', 'ring_1', 'ring_2', 'trinket'].includes(s) ? 'jewel' : s === 'ranged' ? 'bow' : s === 'instrument' ? 'lute' : s === 'off_hand' ? (/tome|relic|book/.test(b) ? 'jewel' : 'shield')
        : /staff|wand|pen|gun|ladle|rod/.test(b) ? 'staff' : 'blade';
    return { name: 'shop_gear_' + m, tint: D.RARITY[item.rarity]?.color || '#ffffff', tint2: ARMOR_TINT[item.armorType] || '#b9c2d0', gear: true };
  }
  const g = D.GOODS[item.id];
  if (g && g.model === 'good_' + item.id) return { name: g.model };
  const kind = item.type === 'mat' ? 'dry' : g?.kind || 'dry', id = String(item.id || item.name || 'x'), h = hashStr(id);
  const hit = GOOD_TINT.find(([rx]) => rx.test(id));
  return { name: GEN[kind][h % GEN[kind].length], tint: hit ? hit[1] : '#' + new THREE.Color().setHSL((h % 360) / 360, 0.55, 0.56).getHexString() };
}
// where units and the tag sit, in the slot's own frame (x across, y up, z toward the customer)
const LAYOUT = {
  fix_shelf: { spots: [[-0.105, 0.09], [0.105, 0.09], [-0.105, -0.1], [0.105, -0.1]], tag: [0, -0.052, 0.262], tilt: -0.35 },
  fix_fridge: { spots: [[-0.1, 0], [0.1, 0]], tag: [0, -0.012, 0.176], tilt: 0, tagScale: 0.8 },
  fix_bin: { spots: [[-0.09, 0.08], [0.09, 0.08], [-0.09, -0.09], [0.09, -0.09], [0, 0, 0.12]], pick: true, turn: true },
  fix_endcap: { spots: [[0, 0.05], [-0.16, -0.05], [0.16, -0.05]], pick: true },
  fix_armor_rack: { spots: [[0, 0]], tag: [0, -0.04, 0.13], tilt: 0, tags: { 2: [0, -0.04, 0.19], 3: [0, -0.04, 0.19] } },
};
function slotGroup(type, idx, s) {
  const g = new THREE.Group(), it = s.item, L = LAYOUT[type] || LAYOUT.fix_shelf, look = goodLook(it);
  const rr = rng(hashStr(String(it.uid || it.id)) + idx * 7);
  const n = look.gear ? 1 : Math.max(1, Math.min(L.spots.length, it.qty || 1));
  for (let k = 0; k < n; k++) {
    const u = unit(look.name, look.tint, look.tint2), sp = look.gear ? [0, 0] : L.spots[k];
    u.position.set(sp[0] + (rr() - 0.5) * 0.02, sp[2] || 0, sp[1] + (rr() - 0.5) * 0.02);
    u.rotation.y = L.turn ? rr() * 6.28 : (rr() - 0.5) * 0.3;
    if (L.turn && k < 4) u.rotation.z = (rr() - 0.5) * 0.3;
    if (!look.gear) u.scale.setScalar(0.92 + rr() * 0.06);
    g.add(u);
  }
  const band = it.type === 'gear' ? (D.RARITY[it.rarity]?.color || '#c8402f') : '#c8402f';
  const tag = new THREE.Mesh(tagGeo, new THREE.MeshBasicMaterial({ map: texTag(s.price + 'g', band), color: 0xe6dcc8, side: THREE.DoubleSide }));
  if (L.pick) { tag.position.set(0.12, 0.34, -0.02); const stick = new THREE.Mesh(stickGeo, stickMat); stick.position.set(0.12, 0.15, -0.025); g.add(stick); }
  else { const p = L.tags?.[idx] || L.tag; tag.position.set(p[0], p[1], p[2]); tag.rotation.x = L.tilt; tag.scale.setScalar(L.tagScale || 1); }
  g.add(tag);
  return g;
}
const tagGeo = keep(new THREE.PlaneGeometry(0.2, 0.1125)), stickGeo = keep(new THREE.BoxGeometry(0.012, 0.3, 0.012)), stickMat = new THREE.MeshStandardMaterial({ color: '#4a2f1d' });

// ---------------------------------------------------------------- fixtures, kept in step with the shop without rebuilding what did not change
const slotSig = s => s.item ? `${s.item.uid}|${s.item.id || s.item.slot}|${s.item.qty || 1}|${s.price}|${s.item.rarity}` : '';
function addFixture(shop, f, key) {
  const fp = Shop.footprint(f.type, f.rot), [wx, wz] = shopToWorld(f.x + fp.w / 2, f.z + fp.d / 2);
  const rec = { key, sigs: [], groups: [], slotM: [], ready: false, extra: [] };
  const o = spawn(f.type, { onLoad: inst => {
    o.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
    for (let i = 0; i < f.slots.length; i++) {
      const node = inst?.getObjectByName('slot_' + String(i + 1).padStart(2, '0'));
      if (node) rec.slotM[i] = new THREE.Matrix4().multiplyMatrices(inv, node.matrixWorld);
      else { const n = f.slots.length, per = n > 4 ? n / 2 : n, row = n > 4 ? Math.floor(i / per) : 0, col = i % per; rec.slotM[i] = new THREE.Matrix4().makeTranslation(((col + 0.5) / per - 0.5) * D.FIXTURES[f.type].w * 0.85, 0.5 + row * 0.55, 0); }
    }
    rec.ready = true;
  } });
  o.position.set(wx, 0, wz); o.rotation.y = f.rot * Math.PI / 2; o.userData.fixId = f.id;
  S.fixGroup.add(o); rec.obj = o;
  rec.extra.push(decal(S.fixGroup, texSoftRect(), fp.w + 0.75, fp.d + 0.75, wx + 0.1, wz - 0.12, 0.016, { opacity: S.shadows ? 0.45 : 0.85, order: 3 }));   // contact shade; the key light adds the cast shadow when shadow maps are on
  if (f.type === 'fix_fridge') {
    const [ox, oz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][f.rot % 4];
    rec.extra.push(decal(S.fixGroup, texGlow(), 2.4, 2.4, wx + ox * 0.9, wz + oz * 0.9, 0.018, { color: 0x58e8ff, opacity: 0.17, add: true, order: 4 }));
  }
  if (f.type === 'fix_checkout') {
    const [ox, oz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][f.rot % 4];
    rec.extra.push(decal(S.fixGroup, texGlow(), 3.2, 3.2, wx + ox * 0.3, wz + oz * 0.3, 0.018, { color: 0xffc070, opacity: 0.2, add: true, order: 4 }));
  }
  return rec;
}
function dropFixture(rec) {
  release(rec.obj); S.fixGroup.remove(rec.obj);
  for (const e of rec.extra) { release(e); S.fixGroup.remove(e); }
}
export function syncFixtures(shop) {
  if (!S || S.shop !== shop) return S?.fixGroup || null;
  const seen = new Set();
  for (const f of shop.fixtures) {
    seen.add(f.id);
    const key = `${f.type}:${f.x},${f.z},${f.rot}`;
    let rec = S.fix.get(f.id);
    if (rec && rec.key !== key) { dropFixture(rec); rec = null; }
    if (!rec) { rec = addFixture(shop, f, key); S.fix.set(f.id, rec); }
    if (!rec.ready) continue;
    for (let i = 0; i < f.slots.length; i++) {
      const sig = slotSig(f.slots[i]);
      if (rec.sigs[i] === sig) continue;
      rec.sigs[i] = sig;
      if (rec.groups[i]) { release(rec.groups[i]); rec.obj.remove(rec.groups[i]); rec.groups[i] = null; }
      if (!f.slots[i].item) continue;
      const g = slotGroup(f.type, i, f.slots[i]);
      rec.slotM[i].decompose(g.position, g.quaternion, g.scale);
      rec.obj.add(g); rec.groups[i] = g;
    }
  }
  for (const [id, rec] of S.fix) if (!seen.has(id)) { dropFixture(rec); S.fix.delete(id); }
  // painted feet on the floor where the queue for the first till stands (shop.js queueSpot)
  const co0 = Shop.checkouts(shop)[0], qk = co0 ? shop.fixtures.map(f => `${f.type}${f.x},${f.z},${f.rot}`).join() : '';
  if (qk !== S.queueKey) {
    S.queueKey = qk;
    for (const m of S.queue) { release(m); S.fixGroup.remove(m); }
    S.queue = [];
    const acc = co0 && Shop.accessCell(shop, co0);
    const occ = Shop.occupied(shop);
    if (acc) for (let n = 0; n < 4 && acc[1] + n < shop.d && !occ.has(acc[0] + ',' + (acc[1] + n)); n++) { const [wx, wz] = shopToWorld(acc[0] + 0.5, acc[1] + 0.5 + n); S.queue.push(decal(S.fixGroup, texFeet(), 0.56, 0.56, wx, wz, 0.014, { opacity: 0.55 - n * 0.09, order: 2 })); }
  }
  // the hired cashier stands behind the first till
  const co = S.mine && shop.cashier ? Shop.checkouts(shop)[0] : null, cid = co ? `${shop.cashier.id}:${co.x},${co.z},${co.rot}` : null;
  if (cid !== S.cashierId) {
    if (S.cashier) { release(S.cashier); S.fixGroup.remove(S.cashier); S.cashier = null; }
    S.cashierId = cid;
    if (co) {
      const fp = Shop.footprint(co.type, co.rot), [wx, wz] = shopToWorld(co.x + fp.w / 2, co.z - 0.3);
      S.cashier = spawn(shop.cashier.model || 'staff_cashier', { race: npcRace('staff:' + shop.cashier.id, S.race) }); S.cashier.position.set(wx, 0, wz); S.fixGroup.add(S.cashier);
    }
  }
  return S.fixGroup;
}

// ---------------------------------------------------------------- every frame: flicker, dust, customers, the door sign
const MOVING = new Set(['enter', 'walk', 'out']);
export function update(dt, { shop, objs, visiting = false }) {
  if (!S || S.shop !== shop) return;
  S.t += dt;
  const t = S.t;
  syncFixtures(shop);
  const flicker = ph => 1 + 0.05 * Math.sin(t * 9 + ph) + 0.035 * Math.sin(t * 23.7 + ph * 3) + 0.03 * Math.sin(t * 3.1 + ph);
  for (const L of S.lamps) { const f = flicker(L.ph); L.l.intensity = L.base * f; if (L.d) L.d.material.opacity = L.op * f; }
  if (S.spots) {          // a big floor: the six real lights go to the lanterns nearest the player and fade in where they land
    if (!(S.nearT > 0)) {
      S.nearT = 0.25;
      const [fx, fz] = S.focus || [(S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2];
      const near = S.spots.map(s => [Math.hypot(s.x - fx, s.z - fz), s]).sort((a, b) => a[0] - b[0]).slice(0, LAMP_POOL).map(x => x[1]);
      const keep = new Set(near), lit = new Set(S.pool.filter(p => p.spot && keep.has(p.spot)).map(p => p.spot));
      const idle = S.pool.filter(p => !p.spot || !keep.has(p.spot));
      for (const s of near) if (!lit.has(s)) { const p = idle.shift(); if (!p) break; p.spot = s; p.k = 0; p.l.position.set(s.x, 3.0, s.z); }
    }
    S.nearT -= dt;
    for (const p of S.pool) { p.k = p.spot ? Math.min(1, p.k + dt * 2) : 0; p.l.intensity = p.spot ? 34 * flicker(p.spot.ph) * p.k : 0; }
    for (const s of S.spots) s.d.material.opacity = 0.2 * flicker(s.ph);
  }
  if (S.motes) {
    const p = S.motes.geometry.attributes.position, { seed, base } = S.motes.userData;
    for (let i = 0; i < p.count; i++) { const ph = seed[i * 2], sp = seed[i * 2 + 1]; p.array[i * 3] = base[i * 3] + Math.sin(t * sp * 0.5 + ph) * 0.35; p.array[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * sp * 0.33 + ph * 2) * 0.25; p.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * sp * 0.4 + ph) * 0.35; }
    p.needsUpdate = true;
  }
  const open = visiting || shop.open;
  if (S.openState !== open) {
    S.openState = open;
    S.openSign.material.map = texSign([open ? 'OPEN' : 'CLOSED'], { w: 256, h: 128, bg: '#1a1410', fg: open ? '#9dff8a' : '#ff6a5a', glow: open ? '#4dff5a' : '#ff3020' });
    S.openSign.material.needsUpdate = true;
  }
  if (S.cashier) { const h = S.cashier.children[0]; if (h) h.rotation.y = 0.14 * Math.sin(t * 0.6); if (!S.cashier.userData.char) S.cashier.userData.update?.(dt); }
  // customers: a step in their walk, a lean at the shelf, what they picked in their hands
  const live = new Set();
  for (const c of shop.customers) {
    const o = objs.get('c' + c.id); if (!o) continue;
    live.add('c' + c.id);
    const h = o.children[0], a = o.userData.sv || (o.userData.sv = { ph: (c.id * 1.7) % 6.28, walk: 0, lean: 0, hop: 0 });
    const moving = (MOVING.has(c.state) || c.state === 'queue' || c.state === 'toQueue') && c.path && c.path.length > 0;
    const rigged = !!o.userData.char;                    // chars.js walks and idles the rigged ones; here only what the shop adds
    a.walk += ((moving && !rigged ? 1 : 0) - a.walk) * Math.min(1, dt * 10);
    a.lean += ((c.state === 'look' ? 1 : 0) - a.lean) * Math.min(1, dt * 6);
    a.hop = c.emote?.type === 'paid' || c.emote?.type === 'cheap' ? Math.min(1, a.hop + dt * 6) : Math.max(0, a.hop - dt * 4);
    a.ph += dt * (moving ? 10.5 : 2.2);
    o.position.y = a.walk * Math.abs(Math.sin(a.ph)) * 0.07 + a.hop * Math.abs(Math.sin(t * 9)) * 0.14;      // a happy hop (the group, not the holder: chars.js reads the holder)
    if (h) {
      h.rotation.z = a.walk * Math.sin(a.ph) * 0.07 + (c.state === 'queue' && !moving ? 0.03 * Math.sin(t * 0.9 + c.id) : 0);
      h.rotation.x = a.lean * (0.13 + 0.05 * Math.sin(t * 3 + c.id)) + (c.emote?.type === 'robbery' ? -0.12 : 0);
      h.rotation.y = a.lean * 0.3 * Math.sin(t * 1.3 + c.id * 2);
    }
    if (!rigged) o.userData.play?.(moving ? 'walk' : 'idle');
    const carryKey = c.carrying ? String(c.carrying.uid || c.carrying.id) : null;
    if (a.carryKey !== carryKey) {
      if (a.carry) { if (a.inHands) carryInHands(o, null); a.carry.parent?.remove(a.carry); a.carry = null; a.inHands = false; }
      a.carryKey = carryKey;
      if (c.carrying) { const look = goodLook(c.carrying); a.carry = unit(look.name, look.tint, look.tint2); a.carry.position.set(0.02, 0.86, 0.36); a.carry.scale.setScalar(0.85); (h || o).add(a.carry); }
    }
    if (a.carry && rigged && !a.inHands) a.inHands = carryInHands(o, a.carry);   // into the hands once the model is in (the spot at the chest above is the stand-in until then)
  }
  // soft shadows under everyone on the floor
  for (const [k, o] of objs) {
    if ((k[0] === 'c' && !live.has(k)) || o.userData.char || S.shadows) continue;      // rigged characters bring their own; shadow maps replace the rest
    let b = S.blobs.get(k);
    if (!b) { b = decal(S.root, texBlob(), 1.25, 1.25, 0, 0, 0.02, { order: 3 }); S.blobs.set(k, b); }
    b.position.x = o.position.x + 0.05; b.position.z = o.position.z - 0.05; b.visible = o.visible;
  }
  for (const [k, b] of S.blobs) if (!objs.has(k)) { release(b); S.root.remove(b); S.blobs.delete(k); }
}

// ---------------------------------------------------------------- camera: hold the whole room, lean toward the player
// A stall (and anything that fits at SHOP_ZOOM) is held whole. A bigger floor would shrink everyone to ants, so the
// camera holds SHOP_ZOOM and follows the player instead, kept inside the room: it never shows more of the dark
// outside than a whole-room view does (the street at the door, a strip past the cut-away walls).
export function framing(hero, aspect, view = 24) {
  if (!S) return null;
  S.focus = [hero.x, hero.z];
  const cx = (S.x0 - STRIP + S.x1) / 2, cz = (S.z0 - STRIP + S.z1) / 2, w = S.x1 - S.x0 + STRIP, d = S.z1 - S.z0 + STRIP;
  const span = (w + d) * Math.SQRT1_2;
  const needW = span + 2.5, needH = span * 0.735 + WALL_H * 0.68 + 3.4;
  const zoom = Math.min(view * aspect / needW, view / needH) * 1.06;
  // up the screen is (-x, -z): shift the aim a little that way so the back walls fit under the top bar
  if (zoom >= SHOP_ZOOM) return { x: cx + (hero.x - cx) * 0.3 - 0.75, z: cz + (hero.z - cz) * 0.3 - 0.75, zoom };
  // screen axes on the floor: right is (x - z) / sqrt 2, up is -(x + z) / sqrt 2 (foreshortened by the pitch: a
  // screen half-height of h metres covers h / 0.735 on the floor, the needH factor above)
  const toU = (x, z) => (x - z) * Math.SQRT1_2, toV = (x, z) => -(x + z) * Math.SQRT1_2;
  const xs = [S.x0 - STRIP, S.x1 + 1.2], zs = [S.z0 - STRIP, S.z1 + 2.2];
  const us = xs.flatMap(x => zs.map(z => toU(x, z))), vs = xs.flatMap(x => zs.map(z => toV(x, z)));
  const hu = view * aspect / SHOP_ZOOM / 2, hv = view / SHOP_ZOOM / 2 / 0.735;
  const clamp = (a, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, a)));
  const u = clamp(toU(hero.x, hero.z), Math.min(...us) + hu, Math.max(...us) - hu);
  const v = clamp(toV(hero.x, hero.z), Math.min(...vs) + hv, Math.max(...vs) - hv + WALL_H);      // the back walls stand up above their floor line
  return { x: (u - v) * Math.SQRT1_2, z: (-u - v) * Math.SQRT1_2, zoom: SHOP_ZOOM };
}
