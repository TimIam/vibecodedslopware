// The room: a kitchen table by a frosted window on a snowy night, a menorah on the sill, a lamp
// overhead, gelt everywhere. Stylized realism: real lights and materials, slightly storybook shapes.
// Every texture is drawn on a canvas here; there are no image files.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DIM, FRAME } from './physics.js';
import { LETTERS } from './rules.js';
import { item } from './catalog.js';

const TY = 0.75;            // table top height
const TR = 0.56;            // table radius
const SEAT_R = 0.40;
const POT = new THREE.Vector3(0.21, TY, -0.2);
const WIN_Z = -1.22, SILL_Y = 0.86;
const COIN_R = 0.0118, COIN_H = 0.0026;

// ---------- canvas textures ----------
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
function tex(c, { srgb = true, repeat = null } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
function woodCanvas(base, grain, { swirl = false, w = 512, h = 512, rings = 40 } = {}) {
  return canvas(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < rings * 3; i++) {
      const y0 = hash(i) * h, amp = 6 + hash(i + 9) * 18, f = 0.004 + hash(i + 3) * 0.01;
      g.strokeStyle = grain; g.globalAlpha = 0.08 + hash(i + 5) * 0.22; g.lineWidth = 0.6 + hash(i + 7) * 2.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 6) {
        const y = y0 + Math.sin(x * f + i) * amp + (swirl ? Math.sin(x * 0.02 + i * 0.7) * 30 * Math.sin(i * 0.3) : 0);
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    const id = g.getImageData(0, 0, w, h);
    for (let k = 0; k < id.data.length; k += 4) { const n = (Math.random() - 0.5) * 14; id.data[k] += n; id.data[k + 1] += n; id.data[k + 2] += n; }
    g.putImageData(id, 0, 0);
  });
}
function noiseCanvas(base, fleck, n, size = 256) {
  return canvas(size, size, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = fleck; g.globalAlpha = Math.random() * 0.8; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    g.globalAlpha = 1;
  });
}
function marbleCanvas(base, vein) {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = vein; g.globalAlpha = 0.08 + Math.random() * 0.3; g.lineWidth = 0.5 + Math.random() * 3;
      let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 40; k++) { x += (Math.random() - 0.3) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}
function clothCanvas(base, stripe, sheen) {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const id = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4, n = ((x + y) % 2 ? 6 : -6) + (Math.random() - 0.5) * (sheen ? 22 : 10); id.data[k] += n; id.data[k + 1] += n; id.data[k + 2] += n; }
    g.putImageData(id, 0, 0);
    g.strokeStyle = stripe; g.lineWidth = sheen ? 10 : 7;
    for (const r of [228, 244]) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke(); }
  });
}
function letterCanvas(he, filigree) {
  return canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 196px "Frank Ruhl Libre", "David", "Times New Roman", serif';
    g.fillText(he, w / 2, h / 2 + 8);
    if (filigree) {
      g.strokeStyle = '#fff'; g.lineWidth = 4;
      g.strokeRect(14, 14, w - 28, h - 28);
      for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.stroke(); }
    }
  });
}

// ---------- materials for a dreidel look ----------
const matCache = new Map();
function dreidelMaterials(look) {
  const key = JSON.stringify(look);
  if (matCache.has(key)) return matCache.get(key);
  let body;
  const common = { roughness: look.rough ?? 0.5, clearcoat: look.clear ?? 0, clearcoatRoughness: 0.15 };
  if (look.kind === 'wood') body = new THREE.MeshPhysicalMaterial({ ...common, map: tex(woodCanvas(look.base, look.grain, { swirl: look.swirl, w: 256, h: 256, rings: 14 })) });
  else if (look.kind === 'painted') body = new THREE.MeshPhysicalMaterial({ ...common, map: tex(canvas(256, 256, (g, w, h) => { g.fillStyle = look.base; g.fillRect(0, 0, w, h); g.fillStyle = look.band; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 22, w, 22); for (let x = 14; x < w; x += 36) { g.beginPath(); g.arc(x, 38, 6, 0, 7); g.fill(); g.beginPath(); g.arc(x, h - 38, 6, 0, 7); g.fill(); } })) });
  else if (look.kind === 'ceramic') body = new THREE.MeshPhysicalMaterial({ ...common, color: look.base, map: tex(noiseCanvas('#ffffff', '#8aa0c8', 900)) });
  else if (look.kind === 'metal') body = new THREE.MeshPhysicalMaterial({ ...common, color: look.base, metalness: 1, envMapIntensity: 1.25 });
  else if (look.kind === 'glass') body = new THREE.MeshPhysicalMaterial({ color: look.base, roughness: look.rough, transmission: 1, thickness: 0.02, ior: 1.5, attenuationColor: new THREE.Color(look.base), attenuationDistance: 0.06, clearcoat: 1, envMapIntensity: 1.3 });
  else if (look.kind === 'stone') body = new THREE.MeshPhysicalMaterial({ ...common, map: tex(noiseCanvas(look.base, look.fleck, 700)) });
  else body = new THREE.MeshPhysicalMaterial({ ...common, color: look.base, emissive: new THREE.Color(look.base).lerp(new THREE.Color(look.glow), 0.15), emissiveIntensity: 1.6, clearcoat: 1 });
  const inkOpts = { color: look.ink, roughness: look.kind === 'metal' ? 0.35 : 0.5, metalness: look.kind === 'metal' || look.kind === 'glass' || look.kind === 'stone' ? 0.9 : 0, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 };
  if (look.kind === 'glow') Object.assign(inkOpts, { emissive: new THREE.Color(look.ink), emissiveIntensity: 2.2 });
  const inks = LETTERS.map(L => { const m = new THREE.MeshStandardMaterial(inkOpts); m.alphaMap = tex(letterCanvas(L.he, look.filigree), { srgb: false }); return m; });
  const sleeve = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.kind === 'glass' ? '#cfe8ff' : look.base).lerp(new THREE.Color(look.ink), 0.25), transparent: true, opacity: 0, depthWrite: false });
  const out = { body, inks, sleeve };
  matCache.set(key, out);
  return out;
}

// ---------- dreidel mesh ----------
const dreidelGeo = (() => {
  const { w, bodyBot, bodyTop, stemTop } = DIM;
  const box = new RoundedBoxGeometry(w * 2, bodyTop - bodyBot, w * 2, 3, 0.0022);
  box.translate(0, (bodyTop + bodyBot) / 2, 0);
  const cone = new THREE.ConeGeometry(w * Math.SQRT2 * 0.98, bodyBot, 4, 1, true);
  cone.rotateY(Math.PI / 4); cone.rotateX(Math.PI); cone.translate(0, bodyBot / 2 + 0.0006, 0);
  const pts = [[0.0001, stemTop + 0.0008], [0.0034, stemTop - 0.0004], [0.0046, stemTop - 0.004], [0.0031, stemTop - 0.008], [0.0029, bodyTop + 0.006], [0.0042, bodyTop + 0.0012], [0.0062, bodyTop - 0.0006]].map(([r, y]) => new THREE.Vector2(r, y));
  const stem = new THREE.LatheGeometry(pts, 20);
  const tip = new THREE.SphereGeometry(0.0016, 12, 8); tip.translate(0, 0.0012, 0);
  const sleeve = new THREE.CylinderGeometry(w * Math.SQRT2 * 1.01, w * Math.SQRT2 * 1.01, bodyTop - bodyBot - 0.001, 28, 1, true);
  sleeve.translate(0, (bodyTop + bodyBot) / 2, 0);
  const decal = new THREE.PlaneGeometry(w * 1.7, (bodyTop - bodyBot) * 0.86);
  return { box, cone, stem, tip, sleeve, decal };
})();

function makeDreidel(look) {
  const g = new THREE.Group();
  const m = dreidelMaterials(look);
  const parts = [new THREE.Mesh(dreidelGeo.box, m.body), new THREE.Mesh(dreidelGeo.cone, m.body), new THREE.Mesh(dreidelGeo.stem, m.body), new THREE.Mesh(dreidelGeo.tip, m.body)];
  for (const p of parts) { p.castShadow = true; p.receiveShadow = true; g.add(p); }
  const yMid = (DIM.bodyTop + DIM.bodyBot) / 2;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, d = new THREE.Mesh(dreidelGeo.decal, m.inks[i]);
    d.position.set(Math.cos(a) * (DIM.w + 0.00015), yMid, Math.sin(a) * (DIM.w + 0.00015));
    d.rotation.y = Math.PI / 2 - a;
    g.add(d);
  }
  const sl = new THREE.Mesh(dreidelGeo.sleeve, m.sleeve); sl.renderOrder = 2; g.add(sl);
  if (look.kind === 'glow') { const L = new THREE.PointLight(look.glow, 0.012, 0.35, 2); L.position.y = 0.05; g.add(L); }
  g.userData = { mats: m };
  return g;
}

// ---------- gelt ----------
const coinGeo = new THREE.CylinderGeometry(COIN_R, COIN_R, COIN_H, 28);
const coinMat = (() => {
  const face = canvas(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 64);
    gr.addColorStop(0, '#f6d36b'); gr.addColorStop(0.8, '#e3b23e'); gr.addColorStop(1, '#a8781e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,60,10,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, 52, 0, 7); g.stroke();
    g.fillStyle = 'rgba(110,70,10,.5)'; g.font = '700 52px "Frank Ruhl Libre", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✡', w / 2, h / 2 + 2);
    const id = g.getImageData(0, 0, w, h);
    for (let k = 0; k < id.data.length; k += 4) { const n = (Math.random() - 0.5) * 40; id.data[k] += n; id.data[k + 1] += n; id.data[k + 2] += n * 0.6; }
    g.putImageData(id, 0, 0);
  });
  return new THREE.MeshPhysicalMaterial({ map: tex(face), metalness: 1, roughness: 0.32, envMapIntensity: 1.1, color: '#ffe2a0' });
})();

// ---------- the scene ----------
export function createScene(canvasEl) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0f1f');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 40);

  // Lights
  scene.add(new THREE.HemisphereLight('#6d7fb8', '#2a1a10', 0.25));
  const lamp = new THREE.SpotLight('#ffd6a0', 6, 4, 0.75, 0.55, 2);
  lamp.position.set(0.05, 1.95, 0.15); lamp.target.position.set(0, TY, -0.05);
  lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -0.0004; lamp.shadow.radius = 4;
  lamp.shadow.camera.near = 0.5; lamp.shadow.camera.far = 3;
  scene.add(lamp, lamp.target);
  const moon = new THREE.DirectionalLight('#8fb0ff', 0.6);
  moon.position.set(-1.2, 2.6, -3.5); moon.target.position.set(0, TY, 0);
  scene.add(moon, moon.target);
  const candleLight = new THREE.PointLight('#ffa64d', 1.6, 2.6, 1.6);
  candleLight.position.set(0, SILL_Y + 0.25, WIN_Z + 0.12);
  scene.add(candleLight);

  // Lamp shade (just visible at the top of the wide shots)
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#3a2716', side: THREE.DoubleSide, roughness: 0.7, emissive: '#ffb46b', emissiveIntensity: 0.05 }));
  shade.position.set(0.05, 2.02, 0.15); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff1d6' }));
  bulb.position.set(0.05, 1.97, 0.15); scene.add(bulb);

  // Room: back wall with a window, side walls, floor
  const wallTex = tex(canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#4a3a5c'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,220,170,.06)';
    for (let y = 0; y < h; y += 64) for (let x = (y / 64) % 2 ? 32 : 0; x < w; x += 64) { g.beginPath(); g.ellipse(x + 16, y + 32, 10, 20, 0, 0, 7); g.fill(); }
    for (let x = 0; x < w; x += 128) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x, 0, 3, h); }
  }), { repeat: [6, 3] });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const panelMat = new THREE.MeshStandardMaterial({ map: tex(woodCanvas('#3b2414', '#1d0f06'), { repeat: [4, 1] }), roughness: 0.55 });
  const room = new THREE.Group(); scene.add(room);
  const winW = 1.5, winB = SILL_Y, winT = 2.15;
  const addWall = (w, h, x, y, z, ry = 0, mat = wallMat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; room.add(m); return m; };
  addWall((6 - winW) / 2, 3, -(winW / 2 + (6 - winW) / 4), 1.5, WIN_Z);
  addWall((6 - winW) / 2, 3, winW / 2 + (6 - winW) / 4, 1.5, WIN_Z);
  addWall(winW, 3 - winT, 0, winT + (3 - winT) / 2, WIN_Z);
  addWall(winW, winB, 0, winB / 2, WIN_Z, 0, panelMat);
  addWall(5, 3, -2.2, 1.5, 0.8, Math.PI / 2);
  addWall(5, 3, 2.2, 1.5, 0.8, -Math.PI / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ map: tex(woodCanvas('#5a3a22', '#2c190b'), { repeat: [6, 6] }), roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; room.add(floor);
  // Window frame, mullions and sill
  const frameMat = new THREE.MeshStandardMaterial({ color: '#cfc6b6', roughness: 0.6 });
  const bar = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; room.add(m); return m; };
  bar(winW + 0.14, 0.07, 0.08, 0, winT + 0.035, WIN_Z);
  bar(0.07, winT - winB, 0.08, -winW / 2 - 0.035, (winT + winB) / 2, WIN_Z);
  bar(0.07, winT - winB, 0.08, winW / 2 + 0.035, (winT + winB) / 2, WIN_Z);
  bar(winW, 0.03, 0.03, 0, winB + (winT - winB) * 0.55, WIN_Z - 0.02);
  const sill = bar(winW + 0.3, 0.04, 0.26, 0, winB - 0.02, WIN_Z + 0.08);
  // Curtains
  const curtainGeo = (() => { const g = new THREE.PlaneGeometry(0.55, 2.3, 40, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 50) * 0.03); g.computeVertexNormals(); return g; })();
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#6b1f2e', roughness: 0.85, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(curtainGeo, curtainMat); c.position.set(s * (winW / 2 + 0.24), 1.2, WIN_Z + 0.12); c.castShadow = true; room.add(c); }

  // Outside: night sky, rooftops with lit windows, falling snow
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: tex(canvas(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#05081a'); gr.addColorStop(0.6, '#16224a'); gr.addColorStop(1, '#3a3f66');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; g.fillRect(Math.random() * w, Math.random() * h * 0.55, 1.2, 1.2); }
    g.fillStyle = '#fdf6df'; g.shadowColor = '#cfe0ff'; g.shadowBlur = 30; g.beginPath(); g.arc(w * 0.72, h * 0.2, 22, 0, 7); g.fill(); g.shadowBlur = 0;
    // rooftops
    let x = 0;
    while (x < w) {
      const bw = 70 + Math.random() * 120, bh = 90 + Math.random() * 140, top = h - bh;
      g.fillStyle = '#0d1022'; g.fillRect(x, top, bw, bh);
      g.beginPath(); g.moveTo(x - 6, top); g.lineTo(x + bw / 2, top - 30 - Math.random() * 30); g.lineTo(x + bw + 6, top); g.fill();
      g.fillStyle = '#e8eefc'; g.beginPath(); g.moveTo(x - 6, top); g.lineTo(x + bw / 2, top - 28); g.lineTo(x + bw + 6, top); g.lineTo(x + bw + 6, top + 4); g.lineTo(x + bw / 2, top - 22); g.lineTo(x - 6, top + 4); g.fill();
      for (let wy = top + 20; wy < h - 20; wy += 34) for (let wx = x + 12; wx < x + bw - 18; wx += 28) if (Math.random() < 0.45) {
        g.fillStyle = Math.random() < 0.8 ? '#ffc56b' : '#9fd0ff'; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.fillRect(wx, wy, 12, 16); g.shadowBlur = 0;
        if (Math.random() < 0.18) { for (let k = 0; k < 9; k++) { g.fillStyle = '#ffdf8a'; g.fillRect(wx - 4 + k * 2.4, wy - 4 - (k === 4 ? 3 : 0), 1.2, 2); } }
      }
      x += bw + 10 + Math.random() * 30;
    }
    g.fillStyle = '#dfe6f5'; g.fillRect(0, h - 18, w, 18);
  })) }));
  sky.position.set(0, 2.05, WIN_Z - 2.2); sky.material.color.set('#7c84a3'); room.add(sky);
  const snowN = 700, snowGeo = new THREE.BufferGeometry(), snowPos = new Float32Array(snowN * 3);
  for (let i = 0; i < snowN; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 3.2; snowPos[i * 3 + 1] = SILL_Y + Math.random() * 1.6; snowPos[i * 3 + 2] = WIN_Z - 0.15 - Math.random() * 1.8; }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flake = tex(canvas(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: flake, size: 0.018, transparent: true, depthWrite: false, color: '#aab6d6' }));
  room.add(snow);
  // Frost on the glass corners
  const frost = new THREE.Mesh(new THREE.PlaneGeometry(winW, winT - winB), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(canvas(512, 512, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.45, w / 2, h / 2, w * 0.75); gr.addColorStop(0, 'rgba(220,235,255,0)'); gr.addColorStop(1, 'rgba(200,215,240,.22)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  })) }));
  frost.position.set(0, (winT + winB) / 2, WIN_Z - 0.005); room.add(frost);

  // Table
  const table = new THREE.Group(); scene.add(table);
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, 0.04, 96), new THREE.MeshPhysicalMaterial());
  tableTop.position.y = TY - 0.02; tableTop.receiveShadow = true; tableTop.castShadow = true; table.add(tableTop);
  const legMat = new THREE.MeshStandardMaterial({ color: '#4a2f1a', roughness: 0.5 });
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry([[0.25, 0], [0.22, 0.04], [0.07, 0.1], [0.06, 0.5], [0.09, 0.6], [0.1, TY - 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 32), legMat);
  pedestal.castShadow = true; table.add(pedestal);
  const skirt = new THREE.Mesh((() => { const g = new THREE.CylinderGeometry(TR + 0.006, TR + 0.05, 0.28, 128, 1, true); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = (0.14 - y) / 0.28, f = 1 + Math.sin(a * 28) * 0.03 * k; p.setX(i, x * f); p.setZ(i, z * f); } g.computeVertexNormals(); return g; })(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
  skirt.position.y = TY - 0.14; skirt.castShadow = true; skirt.visible = false; table.add(skirt);

  // Props: a plate of sufganiyot and a teacup
  const props = new THREE.Group(); scene.add(props);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.012, 48), new THREE.MeshPhysicalMaterial({ color: '#d6d0c6', roughness: 0.35, clearcoat: 0.4 }));
  plate.position.set(-0.27, TY + 0.006, -0.27); plate.castShadow = plate.receiveShadow = true; props.add(plate);
  const doughMat = new THREE.MeshStandardMaterial({ map: tex(noiseCanvas('#c98b45', '#fff6e8', 1400)), roughness: 0.85 });
  const sugarMat = new THREE.MeshStandardMaterial({ color: '#d2c9bb', roughness: 1 });
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.034, 24, 16), doughMat); d.scale.y = 0.66;
    const a = i * 1.7 + 0.3, r = i === 3 ? 0 : 0.045;
    d.position.set(plate.position.x + Math.cos(a) * r, TY + 0.034 + (i === 3 ? 0.03 : 0), plate.position.z + Math.sin(a) * r);
    d.castShadow = true; props.add(d);
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.0345, 24, 8, 0, Math.PI * 2, 0, 0.9), sugarMat); s.position.copy(d.position); s.scale.y = 0.66; props.add(s);
    const jelly = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#9b1027', roughness: 0.1, clearcoat: 1 }));
    jelly.position.copy(d.position).add(new THREE.Vector3(Math.cos(a) * 0.028, 0.008, Math.sin(a) * 0.028)); props.add(jelly);
  }

  // Pot bowl
  const bowl = new THREE.Mesh(new THREE.LatheGeometry([[0.0001, 0.002], [0.05, 0], [0.085, 0.012], [0.105, 0.035], [0.11, 0.036], [0.1, 0.03], [0.08, 0.012], [0.0001, 0.008]].map(([r, y]) => new THREE.Vector2(r, y)), 48), new THREE.MeshPhysicalMaterial({ map: tex(woodCanvas('#6a3b1c', '#2d1406', { w: 256, h: 256 })), roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide }));
  bowl.position.copy(POT); bowl.castShadow = bowl.receiveShadow = true; scene.add(bowl);

  // Gelt: one instanced mesh for every resting coin, another for coins in the air.
  const MAXC = 700;
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, MAXC); coins.castShadow = coins.receiveShadow = true; coins.count = 0; scene.add(coins);
  const flyers = new THREE.InstancedMesh(coinGeo, coinMat, 120); flyers.castShadow = true; flyers.count = 0; scene.add(flyers);
  const piles = { pot: 0, seats: [0, 0, 0, 0] }; // displayed coin counts
  let flights = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const seatDir = d => { const a = Math.PI / 2 + d * Math.PI / 2; return new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); };
  const seatBase = d => seatDir(d).multiplyScalar(SEAT_R).setY(TY);
  // Where the k-th coin of a pile rests: seat piles are neat towers of 10, the pot is a heap.
  function coinSpot(where, k, out) {
    if (where === 'pot') {
      const ring = Math.floor(Math.sqrt(k)), a = k * 2.399, r = Math.min(0.075, 0.012 + ring * 0.011);
      out.pos.set(POT.x + Math.cos(a) * r, POT.y + 0.006 + Math.floor(k / 26) * 0.0035 + (k % 3) * 0.0012, POT.z + Math.sin(a) * r);
      out.rot.set(hash(k) * 0.5 - 0.25, a, hash(k + 3) * 0.5 - 0.25);
      return out;
    }
    const d = where, base = seatBase(d), dir = seatDir(d), side = new THREE.Vector3(-dir.z, 0, dir.x);
    const tower = Math.floor(k / 10), h = k % 10;
    const col = tower % 4, row = Math.floor(tower / 4);
    out.pos.copy(base).addScaledVector(side, (col - 1.5) * COIN_R * 2.3).addScaledVector(dir, row * COIN_R * 2.3);
    out.pos.y = TY + COIN_H / 2 + h * COIN_H * 1.02;
    out.pos.x += (hash(k * 3) - 0.5) * 0.0015; out.pos.z += (hash(k * 7) - 0.5) * 0.0015;
    out.rot.set(0, hash(k) * 6, 0);
    return out;
  }
  const spot = { pos: new THREE.Vector3(), rot: new THREE.Euler() };
  function layoutCoins() {
    let n = 0;
    const put = (where, count) => { for (let k = 0; k < count && n < MAXC; k++) { coinSpot(where, k, spot); tmpQ.setFromEuler(spot.rot); tmpM.compose(spot.pos, tmpQ, one); coins.setMatrixAt(n++, tmpM); } };
    put('pot', piles.pot);
    for (let d = 0; d < 4; d++) put(d, piles.seats[d]);
    coins.count = n; coins.instanceMatrix.needsUpdate = true;
  }
  const coinsFor = (amount, stake) => Math.max(0, Math.min(120, Math.round(amount / Math.max(1, stake))));

  // Menorah on the sill
  const menorahG = new THREE.Group(); menorahG.position.set(0, SILL_Y, WIN_Z + 0.1); scene.add(menorahG);
  const flames = [];
  const flameTex = tex(canvas(64, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.68, 2, w / 2, h * 0.6, h * 0.5);
    gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,214,120,1)'); gr.addColorStop(0.6, 'rgba(255,120,30,.55)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h * 0.6, w * 0.32, h * 0.46, 0, 0, 7); g.fill();
  }));
  const flameMat = new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, color: '#ffffff' });
  const glowMat = new THREE.SpriteMaterial({ map: flake, blending: THREE.AdditiveBlending, depthWrite: false, color: '#ff9a3c', opacity: 0.35 });
  const candleColors = ['#f4f0e6', '#3a6fd1', '#f4f0e6', '#e8c24a', '#f4f0e6', '#3a6fd1', '#f4f0e6', '#e8c24a', '#f4f0e6'];
  function addFlame(parent, x, y, z, scale = 1) {
    const f = new THREE.Sprite(flameMat); f.scale.set(0.012 * scale, 0.026 * scale, 1); f.position.set(x, y + 0.011 * scale, z); parent.add(f);
    const gl = new THREE.Sprite(glowMat); gl.scale.setScalar(0.07 * scale); gl.position.set(x, y + 0.012 * scale, z); parent.add(gl);
    flames.push({ f, gl, base: 0.026 * scale, ph: Math.random() * 10 });
  }
  function addCandle(parent, x, y, z, i, scale = 1) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0045 * scale, 0.005 * scale, 0.07 * scale, 12), new THREE.MeshStandardMaterial({ color: candleColors[i], roughness: 0.6 }));
    c.position.set(x, y + 0.035 * scale, z); c.castShadow = true; parent.add(c);
    addFlame(parent, x, y + 0.07 * scale, z, scale);
  }
  let menorahId = 'clay';
  function buildMenorah(id) {
    menorahId = id;
    for (const c of [...menorahG.children]) { menorahG.remove(c); c.traverse(o => o.geometry && o.geometry.dispose()); }
    flames.length = 0;
    const look = item('menorah', id).look;
    candleLight.userData.base = 1.2; candleLight.position.set(0, SILL_Y + 0.22, WIN_Z + 0.34);
    if (look.kind === 'clay') {
      const clay = new THREE.MeshStandardMaterial({ map: tex(noiseCanvas('#9a5a34', '#5a2e16', 400)), roughness: 0.9 });
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 0.072, y = i === 4 ? 0.05 : 0;
        if (i === 4) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.05, 16), clay); st.position.set(x, 0.025, 0); st.castShadow = true; menorahG.add(st); }
        const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), clay);
        lampM.scale.set(1.25, 0.6, 1); lampM.position.set(x, y + 0.015, 0); lampM.castShadow = true; menorahG.add(lampM);
        const spout = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.022, 10), clay); spout.rotation.z = -Math.PI / 2.4; spout.position.set(x + 0.028, y + 0.02, 0); menorahG.add(spout);
        addFlame(menorahG, x + 0.036, y + 0.022, 0, 0.9);
      }
      return;
    }
    if (look.kind === 'grand') {
      // A giant electric menorah filling the window.
      const m = new THREE.MeshStandardMaterial({ color: '#c99a3a', metalness: 1, roughness: 0.45, envMapIntensity: 0.5 });
      const bulbM = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcf6a', emissiveIntensity: 1.5 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.06, 24), m); base.position.y = 0.03; menorahG.add(base);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.55, 16), m); stem.position.y = 0.33; menorahG.add(stem);
      for (let k = 1; k <= 4; k++) {
        const r = k * 0.155, arc = new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 8, 48, Math.PI), m);
        arc.rotation.z = Math.PI; arc.position.y = 0.6; menorahG.add(arc);
        for (const s of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 10), m); post.position.set(s * r, 0.69, 0); menorahG.add(post);
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), bulbM); b.scale.y = 1.5; b.position.set(s * r, 0.81, 0); menorahG.add(b);
        }
      }
      const shPost = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.32, 12), m); shPost.position.y = 0.76; menorahG.add(shPost);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), bulbM); sh.scale.y = 1.5; sh.position.set(0, 0.95, 0); menorahG.add(sh);
      for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), bulbM); const a = k / 6 * Math.PI; d.position.set(Math.cos(a) * 0.62 * (i / 8), 0.6 - Math.sin(a) * 0.62 * (i / 8), 0.012); if (i > 0) menorahG.add(d); }
      candleLight.userData.base = 1.6; candleLight.intensity = 1.6; candleLight.position.set(0, SILL_Y + 0.7, WIN_Z + 0.35);
      return;
    }
    const crystal = look.kind === 'crystal';
    const mat = crystal ? new THREE.MeshPhysicalMaterial({ color: '#eaf6ff', transmission: 1, thickness: 0.02, roughness: 0.03, ior: 1.6, iridescence: 0.6, clearcoat: 1 })
      : new THREE.MeshPhysicalMaterial({ color: look.metal, metalness: 1, roughness: Math.max(0.3, look.rough), envMapIntensity: 0.7 });
    candleLight.userData.base = 0.7;
    const S = look.tall ? 1.25 : 1, armY = 0.16 * S;
    const base = new THREE.Mesh(new THREE.LatheGeometry([[0.0001, 0], [0.07 * S, 0], [0.072 * S, 0.008], [0.04 * S, 0.02], [0.014 * S, 0.04], [0.012 * S, armY], [0.0001, armY]].map(([r, y]) => new THREE.Vector2(r, y)), 32), mat);
    base.castShadow = true; menorahG.add(base);
    if (look.tall) for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, foot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), mat); foot.position.set(Math.cos(a) * 0.06, 0.008, Math.sin(a) * 0.06); menorahG.add(foot); }
    const spacing = 0.034 * S, cupY = armY + 0.03 * S;
    for (let k = 1; k <= 4; k++) {
      const r = k * spacing;
      if (look.arms === 'curved' || crystal) {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0035 * S, 8, 40, Math.PI), mat);
        arc.rotation.z = Math.PI; arc.position.y = cupY; arc.castShadow = true; menorahG.add(arc);
        if (look.ornate) for (let j = 1; j < 6; j++) { const a = Math.PI + j / 6 * Math.PI, b = new THREE.Mesh(new THREE.SphereGeometry(0.0048 * S, 10, 8), mat); b.position.set(Math.cos(a) * r, cupY + Math.sin(a) * r, 0); menorahG.add(b); }
      }
    }
    if (look.arms === 'straight' && !crystal) {
      const barM = new THREE.Mesh(new THREE.BoxGeometry(spacing * 8 + 0.02, 0.008, 0.012), mat); barM.position.y = cupY; barM.castShadow = true; menorahG.add(barM);
    }
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * spacing, sh = i === 4, y = cupY + (sh ? 0.03 * S : 0);
      if (sh) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.03 * S, 12), mat); st.position.set(0, cupY + 0.015 * S, 0); menorahG.add(st); }
      const cupM = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * S, 0.006 * S, 0.012 * S, 16), mat); cupM.position.set(x, y + 0.006 * S, 0); cupM.castShadow = true; menorahG.add(cupM);
      addCandle(menorahG, x, y + 0.012 * S, 0, i, S);
    }
  }

  // Dreidels: the one in play, plus a shop preview.
  let dreidel = makeDreidel(item('dreidel', 'maple').look); scene.add(dreidel);
  let dreidelSkin = 'maple';
  function setDreidelSkin(id) {
    if (id === dreidelSkin) return;
    const p = dreidel.position.clone(), q = dreidel.quaternion.clone();
    scene.remove(dreidel); dreidel.traverse(o => { if (o.isPointLight) o.dispose(); });
    dreidel = makeDreidel(item('dreidel', id).look); dreidel.position.copy(p); dreidel.quaternion.copy(q); scene.add(dreidel);
    dreidelSkin = id;
  }
  function setTable(id) {
    const look = item('table', id).look, m = tableTop.material;
    m.map && m.map.dispose();
    m.map = look.kind === 'wood' ? tex(woodCanvas(look.base, look.grain, { w: 1024, h: 1024, rings: 60 })) : look.kind === 'marble' ? tex(marbleCanvas(look.base, look.vein)) : tex(clothCanvas(look.base, look.stripe, look.sheen));
    m.roughness = look.rough; m.clearcoat = look.clear || 0; m.clearcoatRoughness = 0.12;
    m.sheen = look.sheen ? 1 : 0; m.sheenColor = new THREE.Color(look.sheen ? '#6d7fe0' : '#000'); m.sheenRoughness = 0.5;
    m.needsUpdate = true;
    skirt.visible = look.kind === 'cloth';
    if (skirt.visible) { skirt.material.color.set(look.base); skirt.material.roughness = 0.9; }
  }

  // ---------- post ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.4, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- camera ----------
  const cam = { pos: new THREE.Vector3(0, 1.08, 0.95), look: new THREE.Vector3(0, 0.86, -0.4), tPos: new THREE.Vector3(), tLook: new THREE.Vector3(), mode: 'overview', t: 0 };
  function camTarget(now) {
    const m = cam.mode;
    if (m === 'lobby') { const s = Math.sin(now * 0.00012); cam.tPos.set(0.25 * s, 1.02, 0.7); cam.tLook.set(0.05 * s, 1.05, WIN_Z); }
    else if (m === 'spin' || m === 'hold') {
      const d = dreidel.position;
      cam.tPos.set(d.x * 0.5, TY + (m === 'hold' ? 0.36 : 0.34), d.z * 0.5 + 0.56); cam.tLook.set(d.x * 0.8, TY + 0.02, d.z * 0.8 - 0.1);
    }
    else if (m === 'land') { const d = dreidel.position; cam.tPos.set(d.x * 0.9, TY + 0.2, d.z * 0.9 + 0.17); cam.tLook.set(d.x, TY + 0.01, d.z); }
    else if (m === 'shop-dreidel') { const a = now * 0.0004; cam.tPos.set(Math.sin(a) * 0.22, TY + 0.12, Math.cos(a) * 0.22); cam.tLook.set(0, TY + 0.045, 0); }
    else if (m === 'shop-menorah') { const g = menorahId === 'grand'; cam.tPos.set(0, SILL_Y + (g ? 0.55 : 0.25), WIN_Z + (g ? 2.1 : 0.85)); cam.tLook.set(0, SILL_Y + (g ? 0.5 : 0.17), WIN_Z); }
    else if (m === 'shop-table') { cam.tPos.set(0, TY + 0.85, 0.62); cam.tLook.set(0, TY, -0.05); }
    else { cam.tPos.set(0, 1.17, 1.02); cam.tLook.set(0, 0.84, -0.4); }
  }

  // ---------- spin playback ----------
  let play = null, holdT = 0, holdAng = 0, holding = false, previewSpin = false;
  const qOff = new THREE.Quaternion(), qF = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  function placeDreidel(fr, i, offQ) {
    const k = i * FRAME;
    dreidel.position.set(fr[k], TY + fr[k + 1], fr[k + 2]);
    qF.set(fr[k + 3], fr[k + 4], fr[k + 5], fr[k + 6]);
    dreidel.quaternion.copy(qF).multiply(offQ);
    const rate = fr[k + 7], mats = dreidel.userData.mats;
    mats.sleeve.opacity = Math.max(0, Math.min(0.9, (rate - 2.2) / 3));
    for (const m of mats.inks) m.opacity = 1;
  }
  function spin({ sim, letter, skin, onImpact, onDone }) {
    setDreidelSkin(skin || dreidelSkin);
    // Turn the dreidel about its own axis so `letter` ends up on the face that lands on top.
    const off = ((letter - sim.up) % 4 + 4) % 4;
    const offQ = new THREE.Quaternion().setFromAxisAngle(Y, off * Math.PI / 2);
    if (play && !play.done) clearTimeout(play.timer);
    play = { sim, offQ, t0: performance.now(), imp: 0, onImpact, onDone, done: false };
    // Hidden tabs draw no frames; finish on a timer too so the game never waits on one.
    const p = play; p.timer = setTimeout(() => { if (!p.done) { placeDreidel(sim.frames, sim.n - 1, offQ); finishSpin(p); } }, sim.duration * 1000 + 250);
    holding = false;
    cam.mode = 'spin';
  }
  function finishSpin(p) {
    if (p.done) return;
    p.done = true; clearTimeout(p.timer);
    if (play === p) cam.mode = 'land';
    if (p.onDone) p.onDone();
  }
  function hold(skin) {
    setDreidelSkin(skin || dreidelSkin);
    if (!holding) { holdT = 0; holdAng = new THREE.Euler().setFromQuaternion(dreidel.quaternion, 'YXZ').y; }
    holding = true; play = null; cam.mode = 'hold';
  }
  function rest() { holding = false; }

  // ---------- coin flights ----------
  function transfer(from, to, amount, stake, delay = 0) {
    const n = Math.min(14, Math.max(1, coinsFor(amount, stake)));
    const total = coinsFor(amount, stake);
    const now = performance.now();
    for (let i = 0; i < n; i++) {
      const fromCount = from === 'pot' ? piles.pot : piles.seats[from];
      const k = Math.max(0, fromCount - 1 - i);
      const a = coinSpot(from, k, { pos: new THREE.Vector3(), rot: new THREE.Euler() }).pos;
      flights.push({ from, to, a, t0: now + delay + i * 55, dur: 520 + Math.random() * 160, share: i === n - 1 ? total - Math.floor(total / n) * (n - 1) : Math.floor(total / n), took: false, spin: Math.random() * 10 });
    }
  }
  function setPiles(pot, seatStacks, stake) {
    piles.pot = coinsFor(pot, stake);
    for (let d = 0; d < 4; d++) piles.seats[d] = coinsFor(seatStacks[d] || 0, stake);
    flights = []; flyers.count = 0;
    layoutCoins();
  }
  function stepFlights(now) {
    let n = 0, changed = false;
    flights = flights.filter(f => {
      if (now < f.t0) return true;
      if (!f.took) { f.took = true; if (f.from === 'pot') piles.pot = Math.max(0, piles.pot - f.share); else piles.seats[f.from] = Math.max(0, piles.seats[f.from] - f.share); changed = true; }
      const k = Math.min(1, (now - f.t0) / f.dur);
      const toCount = f.to === 'pot' ? piles.pot : piles.seats[f.to];
      const b = coinSpot(f.to, toCount, { pos: new THREE.Vector3(), rot: new THREE.Euler() }).pos;
      if (k >= 1) { if (f.to === 'pot') piles.pot += f.share; else piles.seats[f.to] += f.share; changed = true; if (api.onCoin) api.onCoin(f.to === 'pot' ? 0.5 : 0.8); return false; }
      tmpV.lerpVectors(f.a, b, k); tmpV.y += Math.sin(k * Math.PI) * 0.12;
      tmpE.set(f.spin * k * 6, f.spin, k * 9); tmpQ.setFromEuler(tmpE); tmpM.compose(tmpV, tmpQ, one);
      if (n < 120) flyers.setMatrixAt(n++, tmpM);
      return true;
    });
    flyers.count = n; flyers.instanceMatrix.needsUpdate = true;
    if (changed) layoutCoins();
  }

  // ---------- frame loop ----------
  const clock = { last: performance.now() };
  let w = 0, h = 0;
  function resize() {
    const r = canvasEl.getBoundingClientRect();
    if (r.width === w && r.height === h) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.fov = camera.aspect < 0.8 ? 58 : camera.aspect < 1.2 ? 46 : 40;
    applyShift();
  }
  // Shift the picture left when a side panel covers the right of the screen.
  let shiftPx = 0, shiftPy = 0;
  function applyShift() {
    if (shiftPx || shiftPy) camera.setViewOffset(w, h, shiftPx, shiftPy, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const api = {
    renderer, scene, camera, TY,
    onFrame: null, onCoin: null,
    setLook({ dreidel: d, menorah, table: t }) { if (d) setDreidelSkin(d); if (menorah) buildMenorah(menorah); if (t) setTable(t); },
    setDreidelSkin, buildMenorah, setTable, setPiles, transfer, spin, hold, rest,
    // Checking the clock here (not only in frames or timers) keeps hidden, throttled tabs in step.
    get spinning() {
      if (play && !play.done && performance.now() - play.t0 > play.sim.duration * 1000 + 250) { placeDreidel(play.sim.frames, play.sim.n - 1, play.offQ); finishSpin(play); }
      return !!play && !play.done;
    },
    camMode(m) { cam.mode = m; },
    setShift(px, py = 0) { shiftPx = px; shiftPy = py; if (w) applyShift(); },
    centerDreidel() { if (play) clearTimeout(play.timer); play = null; holding = false; dreidel.position.set(0, TY, 0.0); dreidel.quaternion.identity(); dreidel.userData.mats.sleeve.opacity = 0; },
    previewSpin(on) { previewSpin = on; },
    project(d, y = 0.1) { const v = seatDir(d).multiplyScalar(d === 0 ? SEAT_R - 0.02 : SEAT_R + 0.08).setY(TY + y); v.project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, vis: v.z < 1 }; },
    projectPot() { const v = POT.clone().setY(TY + 0.09); v.project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }; },
    projectDreidel() { const v = dreidel.position.clone().setY(dreidel.position.y + 0.09); v.project(camera); return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }; },
    screenshot() { composer.render(); return canvasEl.toDataURL('image/png'); },
  };
  buildMenorah('clay'); setTable('pine');
  dreidel.position.set(0, TY, 0);

  function frame(now) {
    resize();
    const dt = Math.min(0.05, (now - clock.last) / 1000); clock.last = now;
    // Snow
    const p = snowGeo.attributes.position;
    for (let i = 0; i < snowN; i++) {
      let y = p.getY(i) - dt * (0.12 + (i % 7) * 0.02);
      if (y < SILL_Y - 0.1) y = SILL_Y + 1.5;
      p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(now * 0.0007 + i) * dt * 0.02);
    }
    p.needsUpdate = true;
    // Candles flicker
    let fl = 0;
    for (const f of flames) { const k = 0.85 + Math.sin(now * 0.012 + f.ph) * 0.06 + Math.sin(now * 0.031 + f.ph * 2) * 0.05 + (Math.random() - 0.5) * 0.04; f.f.scale.y = f.base * k; f.gl.material.opacity = 0.3 + k * 0.06; fl += k; }
    candleLight.intensity = (candleLight.userData.base ?? 1.6) * (flames.length ? 0.85 + 0.15 * fl / flames.length : 1);
    // Dreidel
    if (play && !play.done) {
      const t = (now - play.t0) / 1000, sim = play.sim;
      const i = Math.min(sim.n - 1, Math.floor(t * sim.fps));
      placeDreidel(sim.frames, i, play.offQ);
      while (play.imp < sim.impacts.length && sim.impacts[play.imp].t <= t) { if (play.onImpact) play.onImpact(sim.impacts[play.imp]); play.imp++; }
      if (api.onSpinFrame) api.onSpinFrame(sim.frames[i * FRAME + 7], sim.frames[i * FRAME + 8]);
      if (i >= sim.n - 1) finishSpin(play);
    } else if (holding) {
      holdT += dt;
      const ease = Math.min(1, holdT / 0.6), e = ease * ease * (3 - 2 * ease);
      holdAng += dt * (0.8 + (api.holdRate || 0) * 16);
      tmpV.set(0, TY + 0.03 + Math.sin(holdT * 3) * 0.004, 0);
      dreidel.position.lerp(tmpV, e < 1 ? Math.min(1, dt * 8) : 1);
      qF.setFromAxisAngle(Y, holdAng);
      if (e < 1) dreidel.quaternion.slerp(qF, Math.min(1, dt * 8)); else dreidel.quaternion.copy(qF);
      dreidel.userData.mats.sleeve.opacity = Math.max(0, ((api.holdRate || 0) * 14 - 6) / 10);
    } else if (previewSpin) {
      dreidel.position.set(0, TY + 0.0, 0);
      dreidel.quaternion.setFromAxisAngle(Y, now * 0.0012);
    }
    // Camera
    camTarget(now);
    const k = 1 - Math.exp(-dt * (cam.mode === 'spin' ? 2.2 : 2.8));
    cam.pos.lerp(cam.tPos, k); cam.look.lerp(cam.tLook, k);
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    stepFlights(now);
    if (api.onFrame) api.onFrame(now);
    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return api;
}
