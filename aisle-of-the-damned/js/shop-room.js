// The shop's room: walls, floor, windows with the night outside, what stands along the back walls, the hanging signs
// and the street at the door. js/shop-view.js builds the light, the fixtures and the customers and calls buildShell().
//
//   bays       The back walls (north and west) are cut into bays of about 4 m by posts. Every bay gets a scene of its
//              own from BAYS (a window, an apothecary cabinet, a hearth, a staff door ...), so a grand store has a wall
//              worth walking along and a stall has its best three. Nothing stands free on the floor: the grid is the game's.
//   peoples    A store in a race's capital takes that people's posts, wallpaper pattern and lamplight (PEOPLE).
//   instances  Everything that stands still goes through placer(): one InstancedMesh per part of a model, so ninety
//              barrels, posts and panels cost as many draws as one of each. Soft shade and painted light are one mesh each.
//   weather    The panes show a small night (rain, snow or clear) and the same weather falls on the street outside.
// Models: tools/art/shop_decor.py. Textures are drawn here on canvases.
import * as THREE from 'three';
import { spawn, keep } from './models.js';
import { dress as dressSurface, surfaceState } from './surfaces.js';
import { dressAll } from './shop-labels.js';
import { rng } from './rng.js';

export const WALL_H = 3.3;
// wall schemes: yours is teal; a neighbour gets one by name
export const SCHEMES = [
  { wall: '#2f6f6a', motif: '#f0d48c', wood: '#8a5634', rug: '#8c2838', rug2: '#e0b058' },
  { wall: '#69406a', motif: '#f0bcd2', wood: '#80503a', rug: '#2c5274', rug2: '#e0c878' },
  { wall: '#3a5284', motif: '#c4d8f4', wood: '#8c5c38', rug: '#7a3060', rug2: '#e8b868' },
  { wall: '#5f7038', motif: '#f4e6ac', wood: '#865432', rug: '#8c4422', rug2: '#ecd698' },
  { wall: '#84403a', motif: '#f4d09c', wood: '#764a32', rug: '#285c54', rug2: '#e0c070' },
];
// what a capital's people do to a shop: their post, their wallpaper, their lamps
const PEOPLE = {
  hearthfolk: { wall: '#6f8040', motif: '#f6e4a4', wood: '#96622f', post: 'shop_post_hearthfolk', tintPost: true, art: 'wheat', lamp: 0xffb060 },
  mosskin: { wall: '#356a48', motif: '#c4e484', wood: '#7a5c38', post: 'shop_post_mosskin', art: 'fern', lamp: 0xe8e070 },
  brassborn: { wall: '#7c3a34', motif: '#f8c868', wood: '#7a4a34', post: 'shop_post_brassborn', art: 'cog', lamp: 0xffb458 },
  tuskling: { wall: '#c08a48', motif: '#6a2c18', wood: '#84502c', post: 'shop_post_tuskling', art: 'zigzag', lamp: 0xff9c48 },
  glimmerfae: { wall: '#64509c', motif: '#f6d0ff', wood: '#a88cc0', post: 'shop_post_glimmerfae', art: 'moth', lamp: 0xf0b8ff },
};
export function styleOf(si, race, mine) {
  const sc = SCHEMES[si], p = PEOPLE[race];
  if (!p) return { ...sc, key: 's' + si, post: 'shop_post_hearthfolk', tintPost: true, art: 'damask', lamp: 0xffb468 };
  const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
  return { ...sc, ...p, wall: mine ? p.wall : mix(p.wall, sc.wall, 0.45), key: race + (mine ? '' : si) };
}

// ---------------------------------------------------------------- canvas textures
const texCache = new Map();
export function canvasTex(key, w, h, draw, { repeat = false, srgb = true } = {}) {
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
export const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };

// the pattern on the paper: drawn at 0, 0, about 100 px tall, in two tones
const ART = {
  damask(g, a, b) {       // a bat, folded into a palmette; look twice
    g.fillStyle = a;
    g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(20, -24, 20, 0, 0, 30); g.bezierCurveTo(-20, 0, -20, -24, 0, -46); g.fill();
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 9, 8); g.bezierCurveTo(s * 34, -26, s * 50, -8, s * 46, 14); g.bezierCurveTo(s * 40, 4, s * 34, 8, s * 32, 18); g.bezierCurveTo(s * 26, 10, s * 20, 14, s * 17, 26); g.bezierCurveTo(s * 13, 20, s * 8, 20, s * 4, 24); g.fill();
      g.beginPath(); g.arc(s * 22, -34, 5, 0, 7); g.fill();
    }
    g.fillStyle = b; g.beginPath(); g.ellipse(0, -10, 7, 12, 0, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(0, -10, 3, 0, 7); g.fill();
  },
  wheat(g, a) {
    g.strokeStyle = a; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 46); g.quadraticCurveTo(6, 0, 0, -20); g.stroke(); g.fillStyle = a;
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { g.save(); g.translate(s * 9, -4 - i * 10); g.rotate(s * 0.6); g.beginPath(); g.ellipse(0, 0, 5, 10, 0, 0, 7); g.fill(); g.restore(); }
    g.beginPath(); g.ellipse(0, -54, 5, 10, 0, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(2, 34); g.quadraticCurveTo(s * 26, 24, s * 34, 0); g.quadraticCurveTo(s * 14, 10, 2, 34); g.fill(); }
  },
  fern(g, a, b) {
    g.strokeStyle = a; g.lineWidth = 4; g.beginPath(); g.moveTo(-6, 48); g.quadraticCurveTo(12, 0, 6, -44); g.stroke(); g.fillStyle = a;
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { g.save(); g.translate(5 - i * 0.6, 28 - i * 13); g.rotate(s * (1 - i * 0.06)); g.beginPath(); g.ellipse(0, -14 + i * 1.4, 4.5, 16 - i * 2, 0, 0, 7); g.fill(); g.restore(); }
    g.beginPath(); g.ellipse(-34, 26, 13, 8, 0, Math.PI, 0); g.fill(); g.fillRect(-37, 26, 6, 13); g.fillStyle = b; g.beginPath(); g.arc(-37, 21, 2, 0, 7); g.arc(-30, 22, 2, 0, 7); g.fill();
  },
  cog(g, a, b) {
    for (const [x, y, r, n] of [[0, -10, 26, 10], [30, 28, 15, 8]]) {
      g.save(); g.translate(x, y); g.fillStyle = a;
      for (let i = 0; i < n; i++) { g.save(); g.rotate(i / n * 6.283); g.fillRect(-4, -r - 6, 8, 12); g.restore(); }
      g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(0, 0, r * 0.26, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); g.fillRect(-2.5, 0, 5, r * 0.7); g.restore(); }
      g.restore();
    }
  },
  zigzag(g, a) {
    g.fillStyle = a;
    for (const y of [-34, 26]) { g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(-64 + i * 16, y + (i % 2 ? -12 : 4)); for (let i = 8; i >= 0; i--) g.lineTo(-64 + i * 16, y + (i % 2 ? -4 : 12)); g.fill(); }
    g.beginPath(); g.arc(0, -4, 12, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 10, 2); g.quadraticCurveTo(s * 30, 4, s * 26, -18); g.quadraticCurveTo(s * 22, -4, s * 8, -8); g.fill(); }
  },
  moth(g, a, b) {
    g.fillStyle = a;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -4); g.bezierCurveTo(s * 16, -40, s * 48, -34, s * 42, -10); g.bezierCurveTo(s * 38, 4, s * 16, 4, 0, 2); g.fill(); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 26, 4, s * 30, 26, s * 16, 30); g.bezierCurveTo(s * 8, 28, s * 4, 14, 0, 4); g.fill(); }
    g.beginPath(); g.ellipse(0, 4, 4, 18, 0, 0, 7); g.fill(); g.fillStyle = b; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 26, -16, 5, 0, 7); g.fill(); }
    g.fillStyle = a; for (const [x, y] of [[-40, 40], [38, 44], [0, -48]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 2 : 8; g.lineTo(x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r); } g.fill(); }
  },
};
function texPaper(st) {      // 1.6 m x 2.2 m of wallpaper above the wainscot
  return canvasTex('paper' + st.key, 768, 1056, (g, W, H) => {
    const r = rng(17), lit = shade(st.wall, 1.22), dk = shade(st.wall, 0.8);
    g.fillStyle = st.wall; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? lit : st.wall; g.globalAlpha = 0.5; g.fillRect(i * W / 8, 0, W / 8, H); g.globalAlpha = 0.8; g.fillStyle = dk; g.fillRect(i * W / 8, 0, 2, H); g.globalAlpha = 0.25; g.fillStyle = st.motif; g.fillRect(i * W / 8 + 6, 0, 2, H); }
    g.globalAlpha = 1;
    const cols = 4, rows = 6;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = (col + 0.25 + (row % 2) * 0.5) * W / cols, y = (row + 0.5) * H / rows;
      for (const ox of [0, -W]) {
        g.save(); g.translate(x + ox, y); g.scale(1.12, 1.12);
        g.save(); g.translate(2.5, 3.5); g.globalAlpha = 0.35; ART[st.art](g, dk, dk); g.restore();
        g.globalAlpha = 0.6; ART[st.art](g, st.motif, st.wall); g.restore();
      }
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.6 ? 'rgba(20,8,24,0.05)' : 'rgba(255,240,210,0.05)'; const s = 2 + r() * 16; g.beginPath(); g.ellipse(r() * W, r() * H, s, s * 0.6, r() * 3, 0, 7); g.fill(); }
  }, { repeat: true });
}
export function texRug(st) {
  return canvasTex('rug' + st.key, 512, 1024, (g, W, H) => {
    const a = st.rug, b = st.rug2, dk = shade(a, 0.62), hi = shade(a, 1.35);
    g.fillStyle = shade(b, 0.8); for (let x = 6; x < W; x += 15) { g.fillRect(x, 0, 8, 34); g.fillRect(x, H - 34, 8, 34); }      // fringe
    g.fillStyle = b; g.fillRect(8, 26, W - 16, H - 52); g.fillStyle = dk; g.fillRect(20, 38, W - 40, H - 76);
    for (let y = 60; y < H - 50; y += 40) for (const x of [42, W - 42]) { g.fillStyle = b; g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 13, y); g.lineTo(x, y + 13); g.lineTo(x - 13, y); g.fill(); }
    for (let x = 82; x < W - 60; x += 40) for (const y of [60, H - 60]) { g.fillStyle = b; g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 13, y); g.lineTo(x, y + 13); g.lineTo(x - 13, y); g.fill(); }
    g.fillStyle = b; g.fillRect(66, 84, W - 132, H - 168); g.fillStyle = a; g.fillRect(74, 92, W - 148, H - 184);
    for (let y = 130; y < H - 110; y += 74) for (let x = 112; x < W - 90; x += 72) { g.fillStyle = (x + y) % 3 ? dk : hi; g.beginPath(); g.moveTo(x, y - 24); g.quadraticCurveTo(x + 6, y - 6, x + 24, y); g.quadraticCurveTo(x + 6, y + 6, x, y + 24); g.quadraticCurveTo(x - 6, y + 6, x - 24, y); g.quadraticCurveTo(x - 6, y - 6, x, y - 24); g.fill(); }
    g.save(); g.translate(W / 2, H / 2);            // the eye in the middle; it follows the till
    g.fillStyle = dk; g.beginPath(); g.ellipse(0, 0, 162, 200, 0, 0, 7); g.fill(); g.strokeStyle = b; g.lineWidth = 9; g.stroke(); g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 146, 184, 0, 0, 7); g.stroke();
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillStyle = b; g.beginPath(); g.moveTo(0, -132); g.lineTo(9, -100); g.lineTo(-9, -100); g.fill(); g.restore(); }
    g.fillStyle = b; g.beginPath(); g.moveTo(-112, 0); g.quadraticCurveTo(0, -92, 112, 0); g.quadraticCurveTo(0, 92, -112, 0); g.fill();
    g.fillStyle = a; g.beginPath(); g.arc(0, 0, 42, 0, 7); g.fill(); g.fillStyle = '#1a1020'; g.beginPath(); g.ellipse(0, 0, 13, 36, 0, 0, 7); g.fill(); g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(-13, -14, 6, 0, 7); g.fill();
    g.restore();
    const r = rng(5); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,4,12' : '255,240,220'},${0.04 + r() * 0.07})`; g.fillRect(r() * W, r() * H, 4, 1.5); }
  });
}
export function texBlob() {
  return canvasTex('blob', 128, 128, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, 4, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(6,3,12,0.62)'); gr.addColorStop(0.55, 'rgba(6,3,12,0.3)'); gr.addColorStop(1, 'rgba(6,3,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
}
export function texSoftRect() {
  return canvasTex('softrect', 128, 128, (g, W) => { g.shadowColor = 'rgba(6,3,12,0.95)'; g.shadowBlur = 22; g.shadowOffsetX = 400; g.fillStyle = '#000'; g.fillRect(-400 + 30, 30, W - 60, W - 60); });
}
export function texGlow() {
  return canvasTex('glow', 128, 128, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
}
export function texFeet() {       // where the line for the till forms
  return canvasTex('feet', 64, 64, (g, W) => {
    g.fillStyle = 'rgba(244,224,160,0.9)';
    for (const [x, r] of [[22, -0.12], [42, 0.12]]) { g.save(); g.translate(x, 36); g.rotate(r); g.beginPath(); g.ellipse(0, 4, 7, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, -15, 6, 5, 0, 0, 7); g.fill(); g.restore(); }
    g.globalCompositeOperation = 'destination-out';
    const r = rng(9); for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.5})`; g.fillRect(r() * W, r() * W, 1 + r() * 3, 1 + r() * 2); }
  });
}
export function texVoid() {
  return canvasTex('void', 256, 256, (g, W) => { const gr = g.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(12,10,17,0)'); gr.addColorStop(0.6, 'rgba(12,10,17,0.85)'); gr.addColorStop(1, 'rgba(12,10,17,1)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
}
export function texSign(lines, { w = 512, h = 128, bg = '#2a1a12', fg = '#f0d890', glow = null, font = 'Georgia, serif' } = {}) {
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
export const stdMat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const surfMats = new Map();
/** A painted surface of js/surfaces.js with vertex colours. UVs in metres. */
function surf(name, color = '#ffffff', { vertexColors = false } = {}) {
  const k = name + color + vertexColors;
  if (!surfMats.has(k)) { const m = stdMat(color, { vertexColors }); m.name = name; surfMats.set(k, dressSurface(m)); }
  return surfMats.get(k);
}
// With graphics on 'soft' (no graphics card) the surface library is off, and a floor of bare colour reads as unfinished:
// the boards, the pavement and the cobbles then wear a small drawn tile instead. floorMesh() makes such a ground.
const PLAIN = {
  srf_planks: { size: 2.4, draw(g, W, H) {
    const r = rng(5), n = 12, h = H / n;
    for (let j = 0; j < n; j++) {
      const cut = r() * W, v = [0.84 + r() * 0.16, 0.84 + r() * 0.16];
      for (let i = 0; i < 2; i++) { g.fillStyle = tone(v[i]); g.fillRect(i ? 0 : cut, j * h, i ? cut : W - cut, h); }
      for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(70,40,24,0.10)'; g.fillRect(r() * W, j * h + 2 + r() * (h - 4), 40 + r() * 150, 1.2); }
      g.fillStyle = 'rgba(46,24,16,0.62)'; g.fillRect(0, j * h, W, 1.6); g.fillRect(cut, j * h, 1.8, h); g.fillRect(0, j * h, 1.8, h);
    }
  } },
  srf_stone_block: { size: 2, draw(g, W, H) { stones(g, W, H, 4, 6, 7); } },
  srf_cobble: { size: 2, draw(g, W, H) { stones(g, W, H, 8, 10, 14); } },
};
const tone = k => { const v = Math.round(255 * Math.min(1, k)); return `rgb(${v},${v},${v})`; };
function stones(g, W, H, n, m, round) {
  const r = rng(9), w = W / n, h = H / m; g.fillStyle = tone(0.5); g.fillRect(0, 0, W, H);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const x = (i + (j % 2) * 0.5) * w, k = tone(0.78 + r() * 0.22), a = 2 + r() * 2;
    for (const q of [x, x - W]) { g.fillStyle = k; g.beginPath(); g.roundRect(q + a, j * h + 2, w - a - 2, h - 4, round); g.fill(); }      // the half stone at the edge comes back on the other side
  }
}
const grounds = new Set(), plainMats = new Map();
const libraryOff = () => surfaceState().quality < 1;
function plain(name, color, vertexColors) {
  const k = name + color + vertexColors, p = PLAIN[name];
  if (!plainMats.has(k)) { const t = canvasTex('plain' + name, 512, 512, p.draw, { repeat: true }); t.repeat.set(1 / p.size, 1 / p.size); plainMats.set(k, stdMat(color, { vertexColors, map: t })); }
  return plainMats.get(k);
}
function floorMesh(geo, name, color, vertexColors = false) {
  const m = new THREE.Mesh(geo, null), pick = () => { m.material = libraryOff() ? plain(name, color, vertexColors) : surf(name, color, { vertexColors }); };
  pick(); m.userData.pick = pick; grounds.add(m); return m;
}
/** The player changed the graphics while inside (called now and then by tick). */
function repick() { for (const m of grounds) { if (m.parent) m.userData.pick(); else grounds.delete(m); } }
export function boxAt(parent, w, h, d, x, y, z, m) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; parent.add(b); return b; }
// a beam or a slab with its UVs in metres, the grain along its length
function slab(parent, w, h, d, x, y, z, m) {
  const b = boxAt(parent, w, h, d, x, y, z, m), uv = b.geometry.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = f * 4; i < f * 4 + 4; i++) { const [a, c] = S[f], u = uv.getX(i) * a, v = uv.getY(i) * c; if (c > a) uv.setXY(i, v, u); else uv.setXY(i, u, v); }
  return b;
}
export function decal(parent, tex, w, d, x, z, y, { color = 0xffffff, opacity = 1, add = false, rot = 0, order = 1 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !add }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, y, z); m.renderOrder = order;
  parent.add(m); return m;
}
export function prop(parent, name, x, y, z, rot = 0, scale = 1) {
  const o = spawn(name, { scale: scale === 1 ? undefined : scale });
  o.position.set(x, y, z); o.rotation.y = rot; parent.add(o); return o;
}
// many soft quads in one mesh: floor(x, z, y, w, d, color, opacity), wall(north, along, y, size, ...)
function quadBatch(tex, add, order) {
  const pos = [], uv = [], col = [], idx = [], c = new THREE.Color();
  const quad = (P, color, o) => { const n = pos.length / 3; c.set(color); for (const [x, y, z, u, v] of P) { pos.push(x, y, z); uv.push(u, v); if (add) col.push(c.r * o, c.g * o, c.b * o, 1); else col.push(c.r, c.g, c.b, o); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  return {
    floor(x, z, y, w, d, color, o) { quad([[x - w / 2, y, z + d / 2, 0, 0], [x + w / 2, y, z + d / 2, 1, 0], [x + w / 2, y, z - d / 2, 1, 1], [x - w / 2, y, z - d / 2, 0, 1]], color, o); },
    north(x, y, z, s, color, o) { quad([[x - s / 2, y - s / 2, z, 0, 0], [x + s / 2, y - s / 2, z, 1, 0], [x + s / 2, y + s / 2, z, 1, 1], [x - s / 2, y + s / 2, z, 0, 1]], color, o); },
    west(x, y, z, s, color, o) { quad([[x, y - s / 2, z + s / 2, 0, 0], [x, y - s / 2, z - s / 2, 1, 0], [x, y + s / 2, z - s / 2, 1, 1], [x, y + s / 2, z + s / 2, 0, 1]], color, o); },
    done(parent) {
      if (!idx.length) return null;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !add }));
      m.renderOrder = order; parent.add(m); return m;
    },
  };
}
// things that stand still, gathered by model and put up as instances
function placer(S, parent) {
  const by = new Map(), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
  return {
    add(name, x, y, z, rot = 0, scale = 1, tint = null) {
      if (Array.isArray(scale)) o.scale.set(...scale); else o.scale.setScalar(scale);
      o.position.set(x, y, z); o.rotation.set(0, rot, 0); o.updateMatrix();
      if (!by.has(name)) by.set(name, []); by.get(name).push([o.matrix.clone(), tint]);
    },
    done() {
      const names = [...by.keys()];
      dressAll(names).then(res => { if (S.dead) return; names.forEach((n, i) => { if (res[i].ok) S.inst.push(...instances(parent, res[i].scene, by.get(n), /pendant|deptsign|wainscot|crown|poster|window|menu|clock|sconce|tapestry/.test(n))); }); });
    },
  };
}
/** One InstancedMesh for each mesh of a loaded model. list: [[matrix, tint | null], ...] */
export function instances(parent, scene, list, flat = false) {
  scene.updateMatrixWorld(true);
  const out = [], m4 = new THREE.Matrix4(), white = new THREE.Color(1, 1, 1);
  scene.traverse(m => {
    if (!m.isMesh) return;
    const im = new THREE.InstancedMesh(m.geometry, m.material, list.length);
    list.forEach(([mx], i) => im.setMatrixAt(i, m4.multiplyMatrices(mx, m.matrixWorld)));
    if (list.some(l => l[1]) && /timber/.test(m.material.name)) list.forEach(([, t], i) => im.setColorAt(i, t || white));
    im.castShadow = !flat && !/^(glow|glass)/.test(m.material.name); im.receiveShadow = true; parent.add(im); out.push(im);
  });
  return out;
}

// ---------------------------------------------------------------- the night in the windows, the weather outside
const uTime = { value: 0 };
const PANE_V = /* glsl */`varying vec2 vP; varying float vS; varying vec3 vV;
void main(){ vec4 w = vec4(position, 1.0);
#ifdef USE_INSTANCING
  w = instanceMatrix * w; vS = fract(instanceMatrix[3].x * 0.731 + instanceMatrix[3].z * 0.377);
#else
  vS = 0.3;
#endif
  vP = position.xy; vec4 mv = modelViewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`;
const PANE_F = /* glsl */`precision highp float; varying vec2 vP; varying float vS; uniform float uT, uWet, uDay; uniform vec3 uHi, uLo;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = vP; float y = p.y / 1.65;
  vec3 c = mix(uLo, uHi, smoothstep(0.1, 1.0, y));
  vec2 m = p - vec2(0.2 - vS * 0.5, 1.22); float d = length(m);                                // the moon, nearly
  c += vec3(0.5, 0.6, 0.95) * exp(-d * 5.0) * 0.8 * (1.0 - uDay);
  c = mix(c, vec3(1.5, 1.45, 1.15), smoothstep(0.125, 0.11, d) * (1.0 - uDay) * (uWet > 0.5 && uWet < 1.5 ? 0.45 : 1.0));
  c += (1.0 - uDay) * step(0.985, h(floor(p * 26.0) + vS * 90.0)) * step(0.7, y) * vec3(0.7, 0.75, 1.0) * (0.5 + 0.5 * sin(uT * 2.0 + p.x * 70.0));
  for (int i = 0; i < 2; i++) {                                                                  // two rows of roofs across the lane
    float f = float(i), k = 3.1 - f * 1.1, x = p.x * k + vS * 17.0 + f * 5.3, id = floor(x), u = fract(x) - 0.5;
    float top = 0.62 - f * 0.2 + 0.22 * h(vec2(id, f + 3.0)) - abs(u) * (0.34 + 0.3 * h(vec2(id, 7.0)));
    top = max(top, step(abs(u - 0.2), 0.055) * (0.72 - f * 0.2 + 0.2 * h(vec2(id, 9.0))));
    if (p.y < top) {
      c = mix(vec3(0.045, 0.05, 0.12), vec3(0.018, 0.018, 0.05), f) * (1.0 + 7.0 * uDay);
      vec2 w = vec2(fract(u * 3.0 + 0.5) - 0.5, fract(p.y * 5.0) - 0.5); float on = step(0.45, h(vec2(id * 3.0 + floor(u * 3.0 + 0.5), floor(p.y * 5.0) + f * 11.0)));
      if (p.y < top - 0.14 && abs(w.x) < 0.2 && abs(w.y) < 0.27) c += on * vec3(1.5, 0.78, 0.26) * (0.8 + 0.2 * sin(uT * 3.0 + id));
    }
  }
  if (uWet > 0.5 && uWet < 1.5) {                                                                // rain down the glass
    vec2 q = vec2(p.x * 22.0, p.y * 2.4 + uT * (1.6 + h(vec2(floor(p.x * 22.0), 1.0)))); float s = h(floor(q));
    c += step(0.72, s) * smoothstep(0.5, 0.1, abs(fract(q.x) - 0.5)) * smoothstep(0.0, 0.6, fract(q.y)) * vec3(0.12, 0.16, 0.3);
  } else if (uWet > 1.5) {                                                                       // snow, and a drift on the sill
    for (int i = 0; i < 3; i++) { float f = float(i), s = 7.0 + f * 5.0; vec2 q = p * s + vec2(sin(uT * 0.6 + f + p.y * 3.0) * 0.5, uT * (0.9 + f * 0.5)), e = floor(q); q = fract(q) - 0.5 - 0.3 * (vec2(h(e), h(e + 5.0)) - 0.5); c += smoothstep(0.13, 0.05, length(q)) * step(0.45, h(e + 9.0)) * vec3(0.75, 0.8, 1.0); }
    c = mix(c, vec3(0.75, 0.82, 1.05), smoothstep(0.02, -0.02, p.y - 0.09 - 0.05 * sin(p.x * 7.0 + vS * 9.0)));
  }
  float e = min(p.x + 0.5, 0.5 - p.x); c *= 0.72 + 0.28 * smoothstep(0.0, 0.12, e);
  c += vec3(0.5, 0.6, 0.9) * smoothstep(0.05, 0.0, abs(p.x + p.y * 0.5 - 0.3 - vS * 0.4)) * 0.07;     // a sheen across the panes
  gl_FragColor = vec4(c, 1.0);
}`;
const paneGeo = () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 1.15); s.absarc(0, 1.15, 0.5, 0, Math.PI, false); s.closePath(); return new THREE.ShapeGeometry(s, 10); };
let pane = null;
function streetWeather(S, root, kind, x0, x1, z0, z1) {
  if (!kind) return;
  const n = Math.min(900, Math.round((x1 - x0) * (z1 - z0) * (kind === 1 ? 5 : 4))), r = rng(77), p = [], k = [];
  for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = r() * 3.2, z = z0 + r() * (z1 - z0), s = 0.7 + r() * 0.6; for (const e of kind === 1 ? [0, 1] : [0]) { p.push(x, y, z); k.push(e, s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 2));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 2.5, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, 5) / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: uTime, uC: { value: new THREE.Color(kind === 1 ? 0x3a4a78 : 0x8a92b0) } },
    vertexShader: kind === 1 ? 'attribute vec2 k; uniform float uT; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - uT * 8.0 * k.y, 3.2) + k.x * 0.36; p.x += k.x * 0.05; vA = 0.2 + 0.8 * k.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }'
      : 'attribute vec2 k; uniform float uT; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - uT * 0.6 * k.y, 3.2); p.x += sin(uT * 0.7 + position.z * 3.0) * 0.25; vA = min(1.0, p.y * 3.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = 0.075 * k.y * projectionMatrix[1][1] * 400.0; }',
    fragmentShader: kind === 1 ? 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA, 1.0); }' : 'uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uC * vA * smoothstep(0.5, 0.2, d), 1.0); }' });
  const o = kind === 1 ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.renderOrder = 6; root.add(o);
}

// ---------------------------------------------------------------- the bays: [model, along the wall from the bay's middle, height, out from the wall, turn, size]
const F = 0.42;             // how far out a floor piece stands
const BAYS = {
  window: [['shop_window', 0, 1.15, 0]],
  cabinet: [['shop_cabinet', 0.1, 0, 0.26], ['shop_poster_b', 1.62, 1.95, 0]],
  larder: [['shop_wallshelf', -0.62, 1.62, 0], ['shop_wallshelf', 0.72, 2.14, 0], ['shop_barrel', -1.15, 0, F], ['shop_sacks', -0.25, 0, F, 0.1, 0.95], ['shop_crates', 0.9, 0, F, -0.1, 0.9]],
  hearth: [['shop_hearth', 0, 0, 0.32], ['shop_poster_a', -1.42, 1.95, 0], ['shop_broom', 1.35, 0, F]],
  posters: [['shop_poster_a', -0.95, 1.9, 0], ['shop_poster_c', -0.08, 2.06, 0], ['shop_poster_d', 0.82, 1.88, 0], ['shop_baskets', -0.85, 0, F], ['shop_gumball', 0.0, 0, 0.45], ['shop_plant', 0.95, 0, F]],
  staff: [['shop_staffdoor', -0.45, 0, 0], ['shop_poster_c', 0.95, 1.9, 0], ['shop_broom', 0.85, 0, F]],
  tapestry: [['shop_tapestry', 0, 2.96, 0], ['shop_candles', -0.92, 0, F, 0.3, 1.3], ['shop_barrel', 1.02, 0, F, 2]],
  pans: [['shop_potrack', 0, 2.55, 0], ['shop_crates', -0.9, 0, F, 0.1, 0.9], ['shop_barrel', 0.12, 0, F, 1], ['shop_sacks', 0.98, 0, F, -0.1, 0.95]],
  clock: [['shop_clock', 0.45, 2.42, 0], ['shop_menu', -0.65, 1.94, 0], ['shop_baskets', -0.75, 0, F], ['shop_plant', 0.5, 0, F, 1.2], ['shop_gumball', 1.25, 0, 0.45]],
  stairs: [['shop_barrel', -1.45, 0, F], ['shop_poster_b', -1.5, 1.95, 0]],
  // the flat upstairs
  bedside: [['shop_window', -0.35, 1.15, 0], ['shop_candles', 1.2, 0, 0.36, 0, 1.1]],
  banker: [['shop_tapestry', 0.35, 2.96, 0], ['shop_wallshelf', -1.35, 1.95, 0]],
  wardrobe: [['shop_wardrobe', 0.2, 0, 0.32], ['shop_poster_d', -1.1, 1.95, 0]],
};
const UNDER = [['shop_crates', -0.75], ['shop_sacks', 0.75], ['shop_plant', -0.8], ['shop_baskets', 0.85], ['shop_planter', 0]];     // under the windows
const HALF = { shop_window: 0.72, shop_cabinet: 1.1, shop_hearth: 1.15, shop_crates: 0.6, shop_sacks: 0.55, shop_wardrobe: 0.65, shop_planter: 0.65, shop_staffdoor: 0.7, shop_tapestry: 0.7, shop_potrack: 0.8, shop_wallshelf: 0.6, shop_menu: 0.55 };
function walls(shop, loft, r) {
  const nN = Math.max(2, Math.round((shop.w + 0.8) / 3.95)), nW = Math.max(2, Math.round((shop.d + 0.8) / 3.95));
  if (loft) return [['bedside', 'banker'], ['window', 'wardrobe']];
  if (shop.stairs) return [['window', 'stairs'], ['larder', 'window']];
  const run = (n, first, last, set) => { const out = [first]; let k = 0; while (out.length < n - 1) out.push(out.length % 2 ? 'window' : set[k++ % set.length]); if (n > 1) out.push(last); return out; };
  const roll = a => { const i = Math.floor(r() * a.length); return [...a.slice(i), ...a.slice(0, i)]; };
  return [run(nN, 'cabinet', 'clock', ['hearth', ...roll(['tapestry', 'staff', 'larder'])]), run(nW, 'larder', 'posters', roll(['pans', 'tapestry', 'cabinet']))];
}

// ---------------------------------------------------------------- the whole shell
/** Builds everything of the room that does not move. Returns { hot: where the fire burns, st }. */
export function buildShell({ S, root, shop, st, r, xW, zN, x0, z0, x1, z1, dx, loft, weather = 0, day = 0, back = null }) {
  const W = x1 - xW, Dp = z1 - zN, put = placer(S, root), glow = quadBatch(texGlow(), true, 2), dark = quadBatch(texSoftRect(), false, 1), names = new Set();
  // instance colours multiply the pieces' pale paint: this brings it to the scheme's wood
  const wood = new THREE.Color(st.wood), wt = new THREE.Color(Math.min(1.5, wood.r / 0.44), Math.min(1.5, wood.g / 0.35), Math.min(1.5, wood.b / 0.26));
  const dk = shade(st.wood, 0.5), lay = new THREE.Color();

  // ---- the floor: boards, worn pale where people walk, dark along the walls
  // the departments: a big floor is laid in fields between its aisles, each with its own shade of board and an inlaid border
  const cz0 = z0 + Math.round(shop.d * 0.5), zones = shop.w < 16 || loft ? [] : [[x0 + 0.5, dx - 1.6], [dx + 1.6, x1 - 0.5]].flatMap(([a, b]) => (shop.w >= 24 ? [[z0 + 0.9, cz0 - 1.6], [cz0 + 1.6, z1 - 0.6]] : [[z0 + 0.9, z1 - 0.6]]).map(([c, d]) => [a, c, b, d]));
  const TONE = [[1.02, 0.98, 0.94], [0.8, 0.72, 0.68], [0.86, 0.8, 0.72], [0.96, 0.84, 0.76]];
  const nx = Math.ceil(W), nz = Math.ceil(Dp), fg = new THREE.PlaneGeometry(W, Dp, nx, nz), fp = fg.attributes.position, fc = [], hsh = rng(31), big = shop.w >= 16;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i) + xW + W / 2, z = -fp.getY(i) + zN + Dp / 2, edge = Math.min(x - xW, x1 - x, z - zN, z1 - z), walk = Math.exp(-Math.pow((x - dx) / 1.6, 2)) * Math.min(1, Math.max(0, (z - zN) / Dp + 0.2));
    const k = (0.72 + 0.28 * Math.min(1, edge / 1.6)) * (0.93 + hsh() * 0.14) * (1 + 0.16 * walk); lay.set('#b98656').multiplyScalar(k); const zi = zones.findIndex(q => x > q[0] - 0.5 && x < q[2] + 0.5 && z > q[1] - 0.5 && z < q[3] + 0.5); if (zi >= 0) { lay.r *= TONE[zi][0]; lay.g *= TONE[zi][1]; lay.b *= TONE[zi][2]; } fc.push(lay.r * 1.02, lay.g * (0.98 + hsh() * 0.04), lay.b * (0.95 + hsh() * 0.1));
    fg.attributes.uv.setXY(i, x, z);
  }
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  grounds.clear(); const fl = floorMesh(fg, 'srf_planks', '#ffffff', true); fl.rotation.x = -Math.PI / 2; fl.position.set(xW + W / 2, 0, zN + Dp / 2); fl.receiveShadow = true; root.add(fl);
  // a tiled aisle from the door to the back wall (and across, in a big store), so the floor has a street plan
  if (big && !loft) {
    const pos = [], col = [], uv = [], a = new THREE.Color('#e2cfa8'), b = new THREE.Color(st.wall).lerp(new THREE.Color('#90806c'), 0.25), line = new THREE.Color(dk), T = 0.5;
    const quad = (x, z, w, d, c, y = 0.004) => { for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]]) { pos.push(x + u * w, y, z + v * d); uv.push(x + u * w, z + v * d); col.push(c.r, c.g, c.b); } };
    const strip = (ax, az, bx, bz) => {
      const n = Math.round((bx - ax) / T), m = Math.round((bz - az) / T);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = 0.86 + hsh() * 0.2; lay.copy((i + j) % 2 ? a : b).multiplyScalar(k); quad(ax + i * T, az + j * T, T, T, lay); }
      quad(ax - 0.09, az - 0.09, 0.09, bz - az + 0.18, line, 0.005); quad(bx, az - 0.09, 0.09, bz - az + 0.18, line, 0.005); quad(ax, az - 0.09, bx - ax, 0.09, line, 0.005); quad(ax, bz, bx - ax, 0.09, line, 0.005);
    };
    strip(dx - 1, z0 + 1, dx + 1, z1 - 0.5);
    if (shop.w >= 24) { const cz = z0 + Math.round(shop.d * 0.5); strip(x0 + 1, cz - 1, dx - 1.09, cz + 1); strip(dx + 1.09, cz - 1, x1 - 0.5, cz + 1); }
    const gold = new THREE.Color(st.rug2).multiplyScalar(0.62), ink = new THREE.Color(st.rug).multiplyScalar(0.8), frame = (q, t, c) => { const [x, z, X, Z] = q; quad(x, z, X - x, t, c, 0.003); quad(x, Z - t, X - x, t, c, 0.003); quad(x, z + t, t, Z - z - 2 * t, c, 0.003); quad(X - t, z + t, t, Z - z - 2 * t, c, 0.003); };
    for (const q of zones) {
      const off = d => [q[0] + d, q[1] + d, q[2] - d, q[3] - d]; frame(off(0), 0.07, line); frame(off(0.17), 0.16, ink); frame(off(0.43), 0.05, gold);
      for (const [x, z] of [[q[0], q[1]], [q[2] - 0.5, q[1]], [q[0], q[3] - 0.5], [q[2] - 0.5, q[3] - 0.5]]) { quad(x, z, 0.5, 0.5, line, 0.0035); quad(x + 0.07, z + 0.07, 0.36, 0.36, gold, 0.004); quad(x + 0.16, z + 0.16, 0.18, 0.18, ink, 0.0045); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, surf('srf_stone_smooth', '#ffffff', { vertexColors: true })); m.receiveShadow = true; root.add(m);
  }

  // ---- the street: a pavement along the front, a kerb, cobbles, and dark beyond
  if (!loft) {
    const ground = (w, d, cx, cz, y, name, color) => { const g = new THREE.PlaneGeometry(w, d), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) + cx, p.getY(i) - cz); const m = floorMesh(g, name, color); m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); m.receiveShadow = true; root.add(m); };
    const wet = weather === 1 ? '#50526e' : weather === 2 ? '#a8aeca' : '#66627a', wet2 = weather === 1 ? '#3c3e5a' : weather === 2 ? '#8a90b4' : '#504c66';
    const kerb = weather === 1 ? '#565876' : weather === 2 ? '#a4a8c4' : '#6c687e';
    ground(W + 5, 2.5, xW + W / 2 + 2.5, z1 + 1.25, -0.06, 'srf_stone_block', wet); ground(2.5, Dp + 1, x1 + 1.25, zN + Dp / 2 - 0.5, -0.062, 'srf_stone_block', wet);
    slab(root, W + 5, 0.14, 0.2, xW + W / 2 + 2.5, -0.09, z1 + 2.6, surf('srf_stone_smooth', kerb)); slab(root, 0.2, 0.14, Dp + 1.5, x1 + 2.6, -0.09, zN + Dp / 2 - 0.7, surf('srf_stone_smooth', kerb));
    ground(W + 9, 4.6, xW + W / 2 + 2.5, z1 + 5, -0.14, 'srf_cobble', wet2); ground(4.4, Dp + 5, x1 + 4.9, zN + Dp / 2, -0.142, 'srf_cobble', wet2);
    decal(root, texVoid(), W + 15, Dp + 15, xW + W / 2 + 1.2, zN + Dp / 2 + 1.2, -0.012, { order: 0 });
  } else decal(root, texVoid(), W + 9, Dp + 9, xW + W / 2, zN + Dp / 2, -0.03, { order: 0 });

  // ---- back walls (north and west): wallpaper lit where the posts' lanterns hang, wainscot, cornice; the front walls are cut away
  const [bn, bw] = walls(shop, loft, r), lenN = W / bn.length, lenW = Dp / bw.length, cap = stdMat(shade(st.wood, 0.28));
  const paperM = stdMat(0xffffff, { map: texPaper(st), roughness: 0.9, vertexColors: true });
  const wall = (len, posts, north) => {
    const n = Math.ceil(len / 0.5), m = 5, g = new THREE.PlaneGeometry(len, 2.24, n, m), p = g.attributes.position, c = [], u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) + len / 2, y = p.getY(i) + 1.12 + 1.06; let k = 0.74 - 0.2 * Math.max(0, (y - 2.4) / 0.9);
      const warm = posts.reduce((s, q) => s + Math.exp(-((a - q) * (a - q) + (y - 2.5) * (y - 2.5)) * 0.9), 0); k += Math.min(0.75, 0.62 * warm);
      c.push(k * (1 + 0.1 * warm), k, k * (1.04 - 0.16 * Math.min(1, warm))); u.setXY(i, a / 1.6, (y - 1.06) / 2.2);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const o = new THREE.Mesh(g, paperM); o.receiveShadow = true;
    if (north) o.position.set(xW + len / 2, 2.18, zN); else { o.rotation.y = Math.PI / 2; o.position.set(xW, 2.18, zN + len / 2); }
    root.add(o);
  };
  const pN = bn.map((_, i) => (i + 1) * lenN).slice(0, -1), pW = bw.map((_, i) => Dp - (i + 1) * lenW).slice(0, -1);
  wall(W, pN, true); wall(Dp, pW, false);
  boxAt(root, W + 0.3, WALL_H, 0.3, xW + W / 2 - 0.15, WALL_H / 2, zN - 0.151, cap); boxAt(root, 0.3, WALL_H, Dp, xW - 0.151, WALL_H / 2, zN + Dp / 2, cap);
  for (const [len, north] of [[W, true], [Dp, false]]) {
    const n = Math.round(len), s = len / n;
    for (let i = 0; i < n; i++) for (const [name, y] of [['shop_wainscot', 0], ['shop_crown', WALL_H]]) {
      const k = new THREE.Color().copy(wt).multiplyScalar(0.9 + hsh() * 0.2);
      if (north) put.add(name, xW + (i + 0.5) * s, y, zN, 0, [s, 1, 1], k); else put.add(name, xW, y, zN + (i + 0.5) * s, Math.PI / 2, [s, 1, 1], k);
    }
  }
  const tim = surf('srf_timber', shade(st.wood, 1.05)), timD = surf('srf_timber', shade(st.wood, 0.62));
  const col = (x, z, w) => { slab(root, w, WALL_H + 0.05, w, x, WALL_H / 2, z, timD); slab(root, w + 0.1, 0.26, w + 0.1, x, 0.13, z, tim); slab(root, w + 0.1, 0.14, w + 0.1, x, WALL_H + 0.02, z, tim); };
  col(xW + 0.08, zN + 0.08, 0.24); col(x1 + 0.04, zN - 0.02, 0.32); col(xW - 0.02, z1 + 0.04, 0.32);
  // the cut walls: stone footing, timber top; the gap is the door (or the stairs, upstairs)
  const stub = 0.42, ft = surf('srf_stone_block', '#a89c94'), sl = dx - 1.12 - xW, sr = x1 + 0.3 - (dx + 1.12);
  slab(root, 0.3, stub, Dp + 0.2, x1 + 0.15, stub / 2, zN + Dp / 2 + 0.1, ft); slab(root, 0.4, 0.09, Dp + 0.26, x1 + 0.15, stub + 0.045, zN + Dp / 2 + 0.1, tim);
  slab(root, sl, stub, 0.3, xW + sl / 2, stub / 2, z1 + 0.15, ft); slab(root, sl + 0.04, 0.09, 0.4, xW + sl / 2, stub + 0.045, z1 + 0.15, tim);
  slab(root, sr, stub, 0.3, dx + 1.12 + sr / 2, stub / 2, z1 + 0.15, ft); slab(root, sr + 0.04, 0.09, 0.4, dx + 1.12 + sr / 2, stub + 0.045, z1 + 0.15, tim);

  // ---- soft dark where walls meet floor
  dark.floor(xW + W / 2, zN + 0.25, 0.006, W + 1.2, 2.4, 0xffffff, 0.75); dark.floor(xW + 0.25, zN + Dp / 2, 0.006, 2.4, Dp + 1.2, 0xffffff, 0.75);
  dark.floor(x1 + 0.2, zN + Dp / 2, 0.006, 1.6, Dp + 1, 0xffffff, 0.45); dark.floor(xW + W / 2, z1 + 0.2, 0.006, W + 1, 1.6, 0xffffff, 0.45);

  // ---- the bays
  const at = (north, a, y, out, name, rot = 0, s = 1, tint = null) => (north ? put.add(name, xW + a, y, zN + out, rot, s, tint) : put.add(name, xW + out, y, zN + Dp - a, Math.PI / 2 + rot, s, tint));   // a: metres along the wall, left to right as you face it
  const panes = [], WIDE = { shop_cabinet: 2.3, shop_hearth: 2.3, shop_crates: 1.3, shop_sacks: 1.2, shop_wardrobe: 1.3, shop_planter: 1.4 };
  let hot = loft ? null : [xW + 0.52, zN + 0.56, 0x66ff6a];
  if (!loft) { put.add('shop_cauldron', xW + 0.56, 0, zN + 0.6, Math.PI / 4, 0.86); dark.floor(xW + 0.56, zN + 0.6, 0.007, 1.5, 1.5, 0xffffff, 0.8); glow.floor(xW + 0.9, zN + 0.95, 0.009, 3.4, 3.4, 0x66ff6a, 0.14); }
  const cool = day > 0.5 ? 0xb8c8e8 : weather === 2 ? 0x86a0ff : 0x5f7cff, lampC = st.lamp;
  let under = Math.floor(r() * 3);
  [[bn, lenN, true, pN], [bw, lenW, false, pW]].forEach(([bays, len, north, posts]) => {
    for (const p of posts) { at(north, p, 0, 0, st.post, 0, 1, st.tintPost ? wt : null); if (north) { glow.north(xW + p, 2.45, zN + 0.03, 2.5, lampC, 0.24); glow.floor(xW + p, zN + 1.0, 0.009, 3, 2.6, lampC, 0.14); } else { glow.west(xW + 0.03, 2.45, zN + Dp - p, 2.5, lampC, 0.24); glow.floor(xW + 1.0, zN + Dp - p, 0.009, 2.6, 3, lampC, 0.14); } }
    bays.forEach((bay, i) => {
      const k = north ? i : bays.length - 1 - i, mid = (k + 0.5) * len + (north && i === 0 && !loft ? 0.32 : 0) - (!north && i === 0 && !loft ? 0.3 : 0);      // the first bays leave room for the cauldron
      const seen = [...BAYS[bay]];
      if (bay === 'window' && !loft) { const u = UNDER[under++ % UNDER.length], v = UNDER[under++ % UNDER.length]; seen.push([u[0], u[1], 0, F, 0.1, 0.9]); if (v[1] * u[1] < 0) seen.push([v[0], v[1], 0, F, -0.1, 0.9]); }
      for (const [name, u, y, out, rot, s] of seen) {
        const lim = len / 2 - 0.3; if (Math.abs(u) > lim) continue;
        if (back && north === (back.wall === 'n') && Math.abs(mid + u - (north ? back.at + 0.8 : shop.d - back.at)) < 0.72 + (HALF[name] || 0.48)) continue;      // the door to the yard is here
        at(north, mid + u, y, out, name, rot, s);
        if (!y) { const w = WIDE[name] || 1; if (north) dark.floor(xW + mid + u, zN + out + 0.05, 0.007, w * 1.25, 1.3, 0xffffff, 0.8); else dark.floor(xW + out + 0.05, zN + Dp - mid - u, 0.007, 1.3, w * 1.25, 0xffffff, 0.8); }
        if (name === 'shop_window') {
          const o = new THREE.Object3D(); if (north) o.position.set(xW + mid + u, y, zN + 0.012); else { o.position.set(xW + 0.012, y, zN + Dp - mid - u); o.rotation.y = Math.PI / 2; } o.updateMatrix(); panes.push(o.matrix);
          if (north) { glow.north(xW + mid + u, y + 0.9, zN + 0.028, 3.2, cool, 0.22); glow.floor(xW + mid + u + 0.25, zN + 1.55, 0.009, 2.5, 3.6, cool, 0.3); } else { glow.west(xW + 0.028, y + 0.9, zN + Dp - mid - u, 3.2, cool, 0.22); glow.floor(xW + 1.55, zN + Dp - mid - u + 0.25, 0.009, 3.6, 2.5, cool, 0.3); }
        }
        if (name === 'shop_hearth') { const x = north ? xW + mid + u : xW + 1, z = north ? zN + 1 : zN + Dp - mid - u; glow.floor(x, z + 0.4, 0.009, 4.6, 3.6, 0xff8a30, 0.42); hot = [x, z, 0xff9a48]; }
        if (name === 'shop_cabinet' || name === 'shop_staffdoor' || name === 'shop_candles') { if (north) glow.north(xW + mid + u, 1.6, zN + 0.05, 1.8, lampC, 0.12); else glow.west(xW + 0.05, 1.6, zN + Dp - mid - u, 1.8, lampC, 0.12); }
      }
    });
  });
  if (panes.length) {
    if (!pane) pane = { geo: keep(paneGeo()), mat: new THREE.ShaderMaterial({ vertexShader: PANE_V, fragmentShader: PANE_F, uniforms: { uT: uTime, uWet: { value: 0 }, uDay: { value: 0 }, uHi: { value: new THREE.Color() }, uLo: { value: new THREE.Color() } } }) };
    const u = pane.mat.uniforms; u.uWet.value = weather; u.uDay.value = day; u.uHi.value.set('#0c1448').lerp(new THREE.Color('#5a9ae0'), day); u.uLo.value.set('#3c4c9c').lerp(new THREE.Color('#d8e4f4'), day);
    const im = new THREE.InstancedMesh(pane.geo, pane.mat, panes.length); panes.forEach((m, i) => im.setMatrixAt(i, m)); root.add(im); S.inst.push(im);
  }

  // ---- the street's furniture: lamps, planters, the carts in their corral
  if (!loft) {
    const zp = z1 + 1.35, front = [xW + 1, x1 + 3];
    const lamps = [dx - 2.7]; for (let x = dx - 11.5; x > front[0]; x -= 8.8) lamps.push(x); for (let x = dx + 8.6; x < front[1]; x += 8.8) lamps.push(x);
    for (const x of lamps) { put.add('shop_streetlamp', x, -0.06, z1 + 2.15, Math.PI * 0.85); glow.floor(x, z1 + 1.7, -0.045, 5, 4.4, 0xff9a40, 0.16); }
    put.add('shop_planter', dx - 1.75, -0.06, z1 + 0.62); dark.floor(dx - 1.75, z1 + 0.62, -0.05, 1.7, 1, 0xffffff, 0.8);
    for (let x = dx - 5.4; x > front[0]; x -= 4.4) { put.add('shop_planter', x, -0.06, z1 + 0.62); dark.floor(x, z1 + 0.62, -0.05, 1.7, 1, 0xffffff, 0.8); }
    for (let x = dx + 8; x < x1 - 1; x += 4.4) { put.add('shop_planter', x, -0.06, z1 + 0.62); dark.floor(x, z1 + 0.62, -0.05, 1.7, 1, 0xffffff, 0.8); }
    put.add('shop_sandwich', dx + 1.75, -0.06, zp - 0.1, -0.3); dark.floor(dx + 1.75, zp - 0.1, -0.05, 1.3, 1.2, 0xffffff, 0.8);
    put.add('shop_corral', dx + 4.1, -0.06, z1 + 1.05); dark.floor(dx + 4.1, z1 + 1.05, -0.05, 2.8, 1.5, 0xffffff, 0.6);
    for (let i = 0; i < 3; i++) put.add('fix_cart', dx + 3.7 + i * 0.52, -0.06, z1 + 1.05 + (i % 2) * 0.03, Math.PI / 2 + 0.03 * (i - 1));
    if (weather === 1) for (const [x, z, w, d] of [[dx + 1.2, z1 + 3.9, 2.2, 1], [dx - 3.4, z1 + 4.6, 2.8, 1.1], [dx + 6, z1 + 3.4, 1.8, 0.8]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), stdMat('#1c2348', { roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.75 })); p.scale.set(w, d, 1); p.rotation.x = -Math.PI / 2; p.position.set(x, -0.13, z); root.add(p); glow.floor(x, z, -0.12, w * 0.8, d * 0.8, 0xffa050, 0.1); }
    streetWeather(S, root, weather, xW + 1, x1 + 6, z1 + 0.7, z1 + 6.5);
    glow.floor(dx, z1 + 0.95, -0.044, 3.6, 2.8, 0xffb050, 0.36);
  }

  // ---- bunting between the posts
  const flags = [], fcol = [], pal = [st.rug, st.rug2, '#f0e4c8', st.wall, '#6a9a58'].map(c => new THREE.Color(c));
  const span = (ax, az, bx, bz, n, k0) => {
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 0.82) / n, um = (i + 0.41) / n, sag = u => 2.84 - 0.24 * Math.sin(u * Math.PI), P = (u, y) => [ax + (bx - ax) * u, y, az + (bz - az) * u];
      flags.push(...P(u0, sag(u0)), ...P(u1, sag(u1)), ...P(um, sag(um) - 0.26));
      const c = pal[(i + k0) % pal.length]; for (let v = 0; v < 3; v++) { const k = v === 2 ? 0.75 : 1; fcol.push(c.r * k, c.g * k, c.b * k); }
    }
  };
  if (!loft) {
    bn.forEach((b, i) => { if (b !== 'hearth' && b !== 'tapestry') span(xW + i * lenN + 0.2, zN + 0.17, xW + (i + 1) * lenN - 0.2, zN + 0.17, Math.round(lenN * 3.2), i); });
    bw.forEach((b, i) => { if (b !== 'hearth' && b !== 'tapestry') span(xW + 0.17, zN + (i + 1) * lenW - 0.2, xW + 0.17, zN + i * lenW + 0.2, Math.round(lenW * 3.2), i + 2); });
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(flags, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3)); bg.computeVertexNormals();
    root.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })));
  }
  glow.done(root); dark.done(root); S.put = put;
  return { hot, bays: [bn, bw] };
}
let picked = 0;
export const tick = t => { uTime.value = t % 3600; if (Math.abs(t - picked) > 1) { picked = t; repick(); } };

// ---------------------------------------------------------------- hanging signs that name what is under them
const DEPT = { fix_fridge: ['COLD & DAMP', 'KEEPS (LONGER)', 'THE CHILL AISLE'], fix_bin: ['FRESH-ISH', 'STILL MOVING', 'LOCALLY DUG'], fix_armor_rack: ['ARMS & ARMOUR', 'LIGHTLY HAUNTED'], fix_shelf: ['DRY & CURSED', 'POWDERS & BITS', 'JARS, MOSTLY', 'BOXED REGRETS'], none: ['COMING SOON', 'HAUNTED AISLE', 'MIND THE GAP'] };
const DEPT_COL = { fix_fridge: ['#1d5a6e', '#d4f6ff'], fix_bin: ['#3c6a2c', '#f2f6c8'], fix_armor_rack: ['#6a2a30', '#ffe0b8'], fix_shelf: ['#5a3a1e', '#ffe6a4'], none: ['#3c3444', '#d8cce8'] };
export function deptSigns(S, shop, spots) {
  if (S.signs) { for (const m of S.signs) { S.root.remove(m); m.geometry.dispose(); m.material.dispose(); } S.signs = null; }
  if (!spots?.length) return;
  S.signs = []; const used = {};
  spots.forEach(([x, z, w, d], i) => {
    const n = {}; for (const f of shop.fixtures) if (f.type !== 'fix_checkout' && Math.abs(f.x + 0.5 + S.x0 - x) < w / 2 && Math.abs(f.z + 0.5 + S.z0 - z) < d / 2) n[f.type] = (n[f.type] || 0) + 1;
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || 'none', words = DEPT[top], k = used[top] = (used[top] ?? -1) + 1, [bg, fg] = DEPT_COL[top];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), new THREE.MeshBasicMaterial({ map: texSign([words[k % words.length]], { w: 512, h: 144, bg, fg }), color: 0xd8d0c4 }));
    m.position.set(x, 2.62, z + 0.048); S.root.add(m); S.signs.push(m);
  });
}
