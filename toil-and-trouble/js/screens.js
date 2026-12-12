// screens.js — title, world map, level card, results, game over and the ending. Pure drawing + tiny state.
import { W, H } from './world.js';
import { Painter, ramp, hex, css, drawText, textWidth, fbm, hash2, vnoise, BAYER4 } from './pix.js';
import * as S from './sprites.js';
import * as S_ from './sprites.js';
import { spr, titleBackdrop, glint } from './render.js';
import { label } from './input.js';

const R = (h, n = 6) => ramp(h, n);
let titleBg = null, mapBg = null;

// ---------------------------------------------------------------------------------------------------------------
// title
function paintTitleBg() {
  const P = new Painter(W, H);
  const sky = [hex('#0c0818'), hex('#1a1034'), hex('#2e1a4e'), hex('#5a2a5e'), hex('#9a3e5a'), hex('#e07a4a')];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = Math.min(1, Math.max(0, (y - 10) / 170));
    const v = t * (sky.length - 1), i = Math.floor(v), f = v - i;
    P.set(x, y, sky[Math.min(sky.length - 1, f > BAYER4[(y & 3) * 4 + (x & 3)] ? i + 1 : i)]);
  }
  // stars
  for (let i = 0; i < 90; i++) { const x = Math.floor(hash2(i, 1) * W), y = Math.floor(hash2(i, 2) * 110); P.set(x, y, hash2(i, 3) > 0.8 ? hex('#fff6d0') : hex('#a8a0d0')); }
  // moon
  P.ellipse(300, 50, 26, 26, R('#f4ecc8'), { flat: 0.95 });
  for (const [x, y, r] of [[292, 44, 5], [308, 58, 4], [300, 36, 3], [314, 46, 2.5]]) P.ellipse(x, y, r, r, R('#e0d4a8'), { flat: 0.7 });
  // far hills
  const hill = (base, amp, fr, col, s) => { for (let x = 0; x < W; x++) { const hgt = base - (fbm(x / fr, 0, s, 3) - 0.5) * amp * 2 - Math.sin(x / 40 + s) * amp * 0.3; for (let y = Math.floor(hgt); y < H; y++) P.set(x, y, col); } };
  hill(150, 22, 60, hex('#3a2048'), 3);
  hill(168, 18, 40, hex('#24142e'), 7);
  // conifers on the near hill
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash2(i, 9) * W), base = 172 + hash2(i, 8) * 12, h = 18 + hash2(i, 7) * 22;
    for (let y = 0; y < h; y++) { const w = Math.floor((y / h) * 7 + 1); for (let k = -w; k <= w; k++) P.set(x + k, Math.floor(base - h + y), hex('#160c1c')); }
  }
  for (let y = 186; y < H; y++) for (let x = 0; x < W; x++) P.set(x, y, hex('#120a16'));
  return P.toCanvas();
}

// Hand-lettered sign. Each glyph is a closed outline, including its counters.
// Paint the shadow, bevel, enamel and gold leaf once at the atlas resolution.
const LETTERS = {
  T: [38, 'M0 16 L2 -2 Q19 2 36 -2 L38 16 Q32 7 24 7 L25 37 L31 43 Q19 41 7 44 L13 37 L14 7 Q6 7 0 16Z'],
  O: [35, 'M17 -1 C42 -3 40 42 18 44 C-6 46 -6 1 17 -1Z M16 6 C6 7 11 40 19 37 C29 34 24 5 16 6Z'],
  I: [22, 'M0 0 Q11 2 22 -1 L16 6 L17 37 L22 43 Q10 41 0 44 L6 37 L6 7Z'],
  L: [31, 'M0 1 L22 -1 L15 6 L16 36 Q27 35 31 24 L29 44 Q10 41 0 44 L5 37 L5 7Z'],
  '&': [40, 'M35 43 Q30 43 26 39 C5 55 -10 29 7 20 C-5 1 25 -9 26 7 Q27 14 18 20 L26 29 Q29 24 24 21 L40 17 L34 25 L30 33 Q35 37 40 34 Z M14 16 C27 4 6 0 14 16Z M11 25 Q6 36 15 37 L21 35Z'],
  R: [34, 'M0 1 C9 2 31 -7 32 11 Q33 21 23 24 C28 28 29 42 36 42 Q23 50 18 34 L14 26 L14 37 L19 42 L0 44 L5 37 L5 7Z M14 6 L14 20 C26 18 25 3 14 6Z'],
  U: [36, 'M0 -1 L19 1 L14 6 L14 29 C14 40 26 38 25 29 L24 7 L20 1 L36 -1 L32 6 L32 28 C33 49 4 49 4 29 L4 6Z'],
  B: [34, 'M0 0 C11 2 31 -7 31 10 Q31 16 24 20 C40 24 35 45 17 43 L0 44 L5 37 L5 7Z M14 6 L14 18 C25 18 25 4 14 6Z M14 24 L14 37 C27 39 27 22 14 24Z'],
  E: [32, 'M0 0 Q12 2 30 -1 L32 14 Q25 5 14 7 L14 18 L26 14 L24 28 L14 24 L14 37 Q26 37 32 26 L30 44 Q15 42 0 44 L5 37 L5 6Z']
};

function paintSign() {
  const sign = document.createElement('canvas'); sign.width = W * 4; sign.height = 127 * 4;
  const ctx = sign.getContext('2d');
  ctx.scale(4, 4); ctx.lineJoin = 'round';
  const cx = W / 2;
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(cx + side*111, 38); ctx.scale(side,1);
    const scroll = new Path2D('M1 9 C16 -4 41 17 53 1 C65 -17 39 -19 43 -6 Q46 0 49 -6 M20 6 Q34 8 40 19 M30 7 Q34 2 34 -3');
    ctx.strokeStyle = '#220e2c'; ctx.lineWidth = 3.5; ctx.stroke(scroll);
    ctx.strokeStyle = '#efac51'; ctx.lineWidth = 1.1; ctx.stroke(scroll);
    glint(ctx, 18, -9, 6, '#ffdb80');
    glint(ctx, 29, -17, 2.2, '#fff2d8');
    glint(ctx, 62, 9, 2.7, '#92fee1');
    ctx.restore();
  }
  const gold = ['#fffac8','#ffe276','#ffbc33','#fa6e22','#ab3828'];
  const mint = ['#faffcc','#c1f77e','#68e997','#1db7a4','#0a506e'];
  const rose = ['#fff2ff','#ffb8ea','#fa6eb7','#b838a6','#6c277c'];
  function line(word, top, size, palette) {
    const glyphs = [...word].map(ch => LETTERS[ch]);
    let x = -glyphs.reduce((a,[w]) => a + w + 4, -4) / 2;
    const letters = glyphs.map(([w,d],i) => {
      const center = (x + w/2) * size;
      const y = top + center*center*0.00046 + (i%2 ? 0.55 : 0);
      const shape = new Path2D(d);
      const matrix = new DOMMatrix().translate(cx + center, y).rotate(center * 0.045).scale(size,1).translate(-w/2,0);
      const path = new Path2D(); path.addPath(shape, matrix);
      x += w+4;
      return {path, y, colors: word[i] === '&' ? rose : palette};
    });
    for (const [dy,width,ink] of [[4,7,'#150921'], [0,7,'#150921'], [2.6,5,'#652249'], [0,4,'#3d1937']]) {
      ctx.save(); ctx.translate(0,dy);
      ctx.lineWidth = width; ctx.fillStyle = ctx.strokeStyle = ink;
      for (const {path} of letters) { ctx.stroke(path); ctx.fill(path, 'evenodd'); }
      ctx.restore();
    }
    for (const {path,y,colors} of letters) {
      const grad = ctx.createLinearGradient(0,y,0,y+44);
      colors.forEach((c,i) => grad.addColorStop([0,0.24,0.53,0.89,1][i],c));
      ctx.save(); ctx.translate(0,1.85);
      ctx.strokeStyle = ctx.fillStyle = colors[4]; ctx.lineWidth = 1.4;
      ctx.stroke(path); ctx.fill(path,'evenodd'); ctx.restore();
      ctx.strokeStyle = colors[0]; ctx.lineWidth = 1.25; ctx.stroke(path);
      ctx.fillStyle = grad; ctx.fill(path,'evenodd');
      ctx.save(); ctx.clip(path,'evenodd');
      ctx.strokeStyle = '#fffad147'; ctx.lineWidth = 2.8; ctx.stroke(path);
      ctx.fillStyle = '#fffecc33';
      ctx.beginPath(); ctx.ellipse(cx,y+5,166,13,0,0,Math.PI*2); ctx.fill();
      ctx.restore();
    }
  }
  line('TOIL&', 7, 1.18, gold); line('TROUBLE', 59, 1.08, mint);
  return sign;
}

let titleScene, sign;
export function drawTitle(ctx, t, opts = {}) {
  titleScene ||= titleBackdrop();
  const scroll = Math.round(90 + Math.sin(t * 0.16) * 70);
  if (titleScene) titleScene.drawBack(ctx, scroll, 0, t);
  else ctx.drawImage(titleBg ||= paintTitleBg(), 0, 0);
  const cx = W / 2;
  // Animated cauldron light, with witches circling in opposite phases.
  const aura = ctx.createRadialGradient(cx, 148, 2, cx, 148, 72);
  aura.addColorStop(0, 'rgba(127,255,158,.56)'); aura.addColorStop(1, 'rgba(58,230,121,0)');
  ctx.fillStyle = aura; ctx.fillRect(cx - 72, 76, 144, 130);
  spr(ctx, S.goalSprite(Math.floor(t * 8)), cx, 174, 24, 38);
  for (let i = 0; i < 16; i++) {
    const f = (i / 16 + t * 0.6) % 1;
    glint(ctx, cx + Math.cos(i + t) * (6 + f * 13), 151 - f * 43, 2.3 - f, i % 2 ? '#e2ff8a' : '#5bfcc1');
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * (116 + 13 * Math.sin(t)), 178 + 4 * Math.sin(t * 2) * side);
    ctx.scale(-side * 1.77, 1.77);
    const kind = side < 0 ? 'mags' : 'pip', frame = Math.floor(t * 8);
    const closeup = S.artFrame(kind + '_title', 'ride', frame);
    spr(ctx, closeup || S.witchSprite(kind, 'ride', frame), 0, 0, 28, 50);
    ctx.restore();
  }
  ctx.drawImage(sign ||= paintSign(), 0, Math.sin(t * 2) * 1.2, W, 127);
  for (let i = 0; i < 15; i++) {
    const size = Math.round(Math.max(0, Math.sin(t * 3 + i * 13.7) - 0.65) * 10);
    if (!size) continue;
    const x = Math.floor(37 + hash2(i, 7) * 310), y = Math.floor(5 + hash2(i, 3) * 110);
    glint(ctx, x, y, size*1.45, '#fffed4');
  }
  ctx.fillStyle = '#150a20'; ctx.fillRect(0, 199, W, 17);
  const foil = ctx.createLinearGradient(0,178,0,196);
  foil.addColorStop(0,'#fff8bd'); foil.addColorStop(0.5,'#f9b64b'); foil.addColorStop(1,'#973939');
  ctx.beginPath(); ctx.roundRect(cx-59,178,118,17,8.5);
  ctx.fillStyle = '#351031'; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = foil; ctx.stroke();
  for (const side of [-1,1]) glint(ctx, cx+side*52, 186.5, 3.3+Math.cos(t*3)*0.6, '#ffe681');
  drawText(ctx, 'PRESS ' + label('ok') + ' TO PLAY', cx, 183, '#fff2ac', { align: 'center' });
  drawText(ctx, opts.hint || '', cx, 204, '#dfc5f6', { align: 'center', shadow: null });
}

// ---------------------------------------------------------------------------------------------------------------
// world select and the per-world maps
const WSTYLE = {
  hallo: { land: '#5a4a3a', grass: '#4a5a2a', sea: '#1e1a3a', sand: '#8a7a5a', accent: '#ff8a2a', icon: 'pumpkin' },
  july: { land: '#5a8a3a', grass: '#3a7a2e', sea: '#1e3a7a', sand: '#d8c890', accent: '#e84a4a', icon: 'rocket' },
  pat: { land: '#3ab050', grass: '#1e8a3a', sea: '#2a5a8a', sand: '#d8d0a0', accent: '#f0d040', icon: 'clover' },
  easter: { land: '#9ad880', grass: '#6ab86a', sea: '#7ab8e8', sand: '#f8e8c8', accent: '#ff9ad0', icon: 'egg' },
  val: { land: '#d88a9a', grass: '#b85a7a', sea: '#7a3a6a', sand: '#f8d8d0', accent: '#ff3a6a', icon: 'heart' },
  thanks: { land: '#c89a3a', grass: '#9a6a22', sea: '#3a4a6a', sand: '#e8c890', accent: '#ff6a2a', icon: 'leaf' },
  xmas: { land: '#e8f0ff', grass: '#b8c8e0', sea: '#2a3a6a', sand: '#c8d8f0', accent: '#d82a3a', icon: 'tree' },
};
function icon(ctx, kind, x, y, s = 1, col) {
  // tiny pixel emblem for a world
  x = Math.round(x); y = Math.round(y);
  const P = (dx, dy, c, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x + dx * s, y + dy * s, w * s, h * s); };
  switch (kind) {
    case 'pumpkin': P(-4, -3, '#e86a1a', 9, 7); P(-3, -4, '#e86a1a', 7, 9); P(0, -6, '#3a6a2a', 1, 2); P(-2, -1, '#ffe070', 1, 1); P(2, -1, '#ffe070', 1, 1); P(-2, 2, '#ffe070', 5, 1); break;
    case 'rocket': P(-1, -6, '#e84a4a', 3, 9); P(-1, -7, '#f0f0f0', 3, 1); P(-3, 2, '#3a5ad8', 2, 3); P(2, 2, '#3a5ad8', 2, 3); P(0, 4, '#ffd040', 1, 3); break;
    case 'clover': P(-3, -4, '#2ec84a', 3, 3); P(1, -4, '#2ec84a', 3, 3); P(-3, 0, '#2ec84a', 3, 3); P(1, 0, '#2ec84a', 3, 3); P(0, 2, '#1e8a3a', 1, 4); break;
    case 'egg': P(-3, -4, '#ffb0d8', 7, 9); P(-2, -5, '#ffb0d8', 5, 11); P(-3, -1, '#8ad0ff', 7, 2); P(-2, 2, '#fff0a0', 5, 1); break;
    case 'heart': P(-4, -3, '#ff3a6a', 4, 4); P(1, -3, '#ff3a6a', 4, 4); P(-3, 0, '#ff3a6a', 7, 3); P(-1, 3, '#ff3a6a', 3, 2); P(-3, -2, '#ffc0d0', 1, 1); break;
    case 'leaf': P(-3, -3, '#e86a1a', 7, 6); P(-1, -5, '#f0a030', 3, 10); P(0, 4, '#7a4a22', 1, 3); break;
    case 'tree': P(-1, -6, '#2a8a3a', 3, 3); P(-3, -3, '#2a8a3a', 7, 3); P(-4, 0, '#2a8a3a', 9, 3); P(0, 3, '#7a4a22', 1, 3); P(0, -7, '#ffd040', 1, 1); P(-2, -1, '#ff3a3a', 1, 1); P(2, 1, '#4ab8ff', 1, 1); break;
    case 'castle': P(-5, -3, '#4a4458', 11, 8); P(-5, -5, '#4a4458', 2, 2); P(-1, -5, '#4a4458', 2, 2); P(3, -5, '#4a4458', 2, 2); P(-1, 1, '#1a1020', 3, 4); P(-1, -8, col || '#d83a3a', 1, 3); break;
    case 'house': P(-4, -1, '#c8b090', 9, 5); P(-5, -2, '#6a3a8a', 11, 1); P(-3, -4, '#6a3a8a', 7, 2); P(0, 1, '#ffd060', 1, 2); break;
    default: break;
  }
}
const mapCache = {};
export function worldNodes(w, n) {
  // home, n stages, the boss castle: a winding road across the map
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: Math.round(30 + t * 320), y: Math.round(150 - Math.sin(t * Math.PI * 1.6 + w.id.length) * 46 - t * 30) });
  }
  return out;
}
function paintWorldMap(w, nodes) {
  const P = new Painter(W, H);
  const S = WSTYLE[w.id];
  const land = R(S.land), grass = R(S.grass), sea = R(S.sea), sand = R(S.sand);
  const seed = w.id.length * 11;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm(x / 70, y / 70, seed, 4);
    const edge = Math.min(x, W - x, y + 30, H - y) / 60;
    const v = n * 0.9 + Math.min(1, edge) * 0.55;
    if (v < 0.62) { P.set(x, y, P.pick(sea, Math.max(0.1, 0.4 + (v - 0.45) * 2 + (Math.sin(x / 6 + y / 9) > 0.92 ? 0.25 : 0)), x, y)); continue; }
    if (v < 0.65) { P.set(x, y, P.pick(sand, 0.7, x, y)); continue; }
    const d = fbm(x / 14, y / 14, seed + 9, 3);
    P.set(x, y, d > 0.55 ? P.pick(grass, 0.35 + vnoise(x / 3, y / 3, seed) * 0.5, x, y) : P.pick(land, 0.45 + d * 0.4, x, y));
  }
  // themed scatter
  for (let i = 0; i < 40; i++) {
    const x = 20 + hash2(i, 1, seed) * (W - 40), y = 40 + hash2(i, 2, seed) * (H - 70);
    if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 14)) continue;
    P.ellipse(x, y - 2, 2.4, 3, R(S.grass), { flat: 0.3 + hash2(i, 3) * 0.3 });
  }
  // road
  const road = R('#c8a878');
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1], b = nodes[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5);
    for (let k = 1; k < n; k++) { const t = k / n, x = a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * (i % 2 ? 6 : -6), y = a.y + (b.y - a.y) * t; P.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, road[1]); P.set(Math.round(x), Math.round(y), road[4]); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = Math.min(x, y, W - 1 - x, H - 1 - y); if (e < 4) P.set(x, y, e < 1 ? hex('#1a1020') : e < 3 ? hex('#6a4a2a') : hex('#c8a060')); }
  return P.toCanvas();
}
export function nodePath(nodes, a, b, t) {
  const i = Math.max(a, b), tt = a < b ? t : 1 - t, P0 = nodes[Math.min(a, b)], P1 = nodes[Math.max(a, b)];
  return { x: P0.x + (P1.x - P0.x) * tt + Math.sin(tt * Math.PI) * (i % 2 ? 6 : -6), y: P0.y + (P1.y - P0.y) * tt };
}
// st: { node, walk, face }; wl: this world's levels (stages then boss); first: global index of its first level
export function drawMap(ctx, st, w, wl, first, save, t) {
  const nodes = worldNodes(w, wl.length);
  if (!mapCache[w.id]) mapCache[w.id] = paintWorldMap(w, nodes);
  ctx.drawImage(mapCache[w.id], 0, 0);
  const S = WSTYLE[w.id];
  icon(ctx, 'house', nodes[0].x, nodes[0].y, 1);
  for (let i = 1; i < nodes.length; i++) {
    const L = wl[i - 1], gi = first + i - 1, n = nodes[i];
    const open = gi <= save.reached, done = !!save.cleared[L.id];
    if (L.isBoss) { icon(ctx, 'castle', n.x, n.y, 1, done ? '#8cf05a' : S.accent); continue; }
    ctx.fillStyle = '#170c1e'; ctx.fillRect(n.x - 5, n.y - 3, 11, 7);
    ctx.fillStyle = done ? '#8cf05a' : open ? '#f0c040' : '#5a5060'; ctx.fillRect(n.x - 4, n.y - 2, 9, 5);
    ctx.fillStyle = done ? '#e8ff9a' : open ? '#fff0a0' : '#7a7080'; ctx.fillRect(n.x - 4, n.y - 2, 9, 1);
    if (open && !done && Math.floor(t * 3) % 2 === 0) { ctx.fillStyle = '#fff6c8'; ctx.fillRect(n.x, n.y - 7, 1, 3); }
  }
  const pos = st.walk ? nodePath(nodes, st.walk.from, st.walk.to, st.walk.t) : nodes[st.node];
  const moving = !!st.walk;
  const face = st.walk ? (nodes[st.walk.to].x >= nodes[st.walk.from].x ? 1 : -1) : st.face || 1;
  ctx.save(); ctx.translate(Math.round(pos.x), Math.round(pos.y + 2)); ctx.scale(0.75, 0.75);
  spr(ctx, S_.witchSprite('pip', moving ? 'walk' : 'idle', Math.floor(t * (moving ? 10 : 3))), -10 * face, 0, 28, 50, face);
  spr(ctx, S_.witchSprite('mags', moving ? 'walk' : 'idle', Math.floor(t * (moving ? 10 : 3))), 2 * face, 0, 28, 50, face);
  ctx.restore();
  // info panel
  ctx.fillStyle = 'rgba(18,8,24,0.84)'; ctx.fillRect(6, 6, W - 12, 26);
  ctx.fillStyle = '#c8a060'; ctx.fillRect(6, 31, W - 12, 1);
  const i = st.walk ? null : st.node;
  if (i === 0 || i == null) {
    drawText(ctx, w.name.toUpperCase(), 14, 11, '#fff6c8', { outline: true });
    drawText(ctx, w.holiday.toUpperCase(), 14, 21, '#b8a8d0', { shadow: null });
  } else {
    const L = wl[i - 1];
    drawText(ctx, L.name.toUpperCase(), 14, 11, '#fff6c8', { outline: true });
    drawText(ctx, (L.blurb || '').toUpperCase(), 14, 21, '#b8a8d0', { shadow: null });
    if (!L.isBoss) {
      let x = W - 14;
      const pg = !!save.pages[L.id], brew = !!save.brew[L.id];
      if (L.rooms?.length || L.id === 'hallo5') { drawText(ctx, 'PAGE', x, 15, pg ? '#ff9af0' : '#4a3a5a', { align: 'right', shadow: pg ? '#120818' : null }); x -= 30; }
      drawText(ctx, 'BREW', x, 15, brew ? '#f0c040' : '#4a3a5a', { align: 'right', shadow: brew ? '#120818' : null });
    } else if (save.cleared[L.id]) drawText(ctx, 'DEFEATED', W - 14, 15, '#8cf05a', { align: 'right' });
  }
  ctx.fillStyle = 'rgba(18,8,24,0.75)'; ctx.fillRect(6, H - 18, W - 12, 12);
  drawText(ctx, `PAGES ${Object.keys(save.pages).length}`, 12, H - 16, '#ff9af0', { shadow: null });
  drawText(ctx, `LIVES ${save.lives}  CARDS ${save.cards}`, 86, H - 16, '#fff0c0', { shadow: null });
  drawText(ctx, `${label('ok')} PLAY  ${label('back')} BACK`, W - 12, H - 16, '#8a7aa8', { align: 'right', shadow: null });
}
export function drawWorlds(ctx, sel, worlds, levels, save, t) {
  if (!titleBg) titleBg = paintTitleBg();
  ctx.drawImage(titleBg, 0, 0);
  ctx.fillStyle = 'rgba(8,4,14,0.55)'; ctx.fillRect(0, 0, W, H);
  drawText(ctx, 'CHOOSE A WORLD', W / 2, 18, '#fff6c8', { align: 'center', scale: 2, outline: true });
  let first = 0;
  worlds.forEach((w, i) => {
    const wl = levels.filter((l) => l.wi === i);
    const gi0 = levels.indexOf(wl[0]);
    const open = gi0 <= save.reached;
    const done = wl.filter((l) => save.cleared[l.id]).length;
    const x = 30 + i * 54, y = 92 + (i === sel ? -6 + Math.sin(t * 4) * 1.5 : 0);
    const S = WSTYLE[w.id];
    const window = ctx.createLinearGradient(0,y-21,0,y+21);
    window.addColorStop(0, open ? S.sea : '#241b33');
    window.addColorStop(1, open ? S.land : '#4c3751');
    ctx.beginPath(); ctx.roundRect(x-21,y-22,42,42,[19,19,5,5]);
    ctx.fillStyle = window; ctx.fill();
    ctx.lineWidth = i === sel ? 1.6 : 0.85;
    ctx.strokeStyle = i === sel ? '#ffe095' : '#795774'; ctx.stroke();
    if (i === sel) glint(ctx,x,y-22,4,'#fff4cf');
    const badge = S_.artFrame('scenery', w.id, 0);
    if (open && badge) spr(ctx, badge, x, y + 11, 24, 31);
    else if (open) icon(ctx, S.icon, x, y - 2, 2);
    else drawText(ctx, '?', x, y - 8, '#8a7a9a', { align: 'center', scale: 2 });
    drawText(ctx, `${done}/${wl.length}`, x, y + 24, done === wl.length ? '#8cf05a' : '#b8a8d0', { align: 'center', shadow: null });
    first += wl.length;
  });
  const w = worlds[sel];
  drawText(ctx, w.name.toUpperCase(), W / 2, 142, '#ffe070', { align: 'center', scale: 2, outline: true });
  drawText(ctx, w.holiday.toUpperCase(), W / 2, 162, '#b8a8d0', { align: 'center', outline: true });
  const gi0 = levels.findIndex((l) => l.wi === sel);
  if (gi0 > save.reached) drawText(ctx, 'BEAT THE WORLD BEFORE IT TO OPEN THIS ONE', W / 2, 180, '#8a7a9a', { align: 'center', shadow: null });
  else if (Math.floor(t * 2) % 2 === 0) drawText(ctx, `PRESS ${label('ok')}`, W / 2, 184, '#fff6c8', { align: 'center', outline: true });
}

// ---------------------------------------------------------------------------------------------------------------
// overlays
export function drawCard(ctx, L, k) {
  // level name card: band slides in, holds, slides out (k 0..1)
  const a = k < 0.2 ? k / 0.2 : k > 0.8 ? (1 - k) / 0.2 : 1;
  ctx.fillStyle = `rgba(8,4,14,${0.85 * a})`;
  const h = Math.round(48 * a);
  ctx.fillRect(0, H / 2 - h / 2, W, h);
  ctx.fillStyle = `rgba(200,160,96,${a})`;
  ctx.fillRect(0, H / 2 - h / 2, W, 1); ctx.fillRect(0, H / 2 + h / 2 - 1, W, 1);
  if (a > 0.6) {
    drawText(ctx, L.name.toUpperCase(), W / 2, H / 2 - 9, '#fff6c8', { align: 'center', scale: 2, outline: true });
    if (L.blurb) drawText(ctx, L.blurb.toUpperCase(), W / 2, H / 2 + 9, '#b8a8d0', { align: 'center', shadow: null });
  }
}
export function drawPause(ctx, sel, items) {
  ctx.fillStyle = 'rgba(8,4,14,0.6)'; ctx.fillRect(0, 0, W, H);
  drawText(ctx, 'MAGS   HOLD ' + label('jump') + ' TO GLIDE', W / 2, 158, '#b1ffca', { align: 'center', outline: true });
  drawText(ctx, 'GOLD FORK   HOLD ' + label('jump') + ' FOR THE HIGH ROUTE', W / 2, 171, '#ffe48c', { align: 'center', outline: true });
  drawText(ctx, 'HOLD ' + label('act') + ' IN CAULDRONS TO BOOST', W / 2, 184, '#bfdfff', { align: 'center', outline: true });
  const h = 22 + items.length * 14;
  const y0 = Math.round(H / 2 - h / 2);
  ctx.fillStyle = 'rgba(18,8,24,0.92)'; ctx.fillRect(W / 2 - 70, y0, 140, h);
  ctx.fillStyle = '#c8a060'; ctx.fillRect(W / 2 - 70, y0, 140, 1); ctx.fillRect(W / 2 - 70, y0 + h - 1, 140, 1);
  drawText(ctx, 'PAUSED', W / 2, y0 + 6, '#fff6c8', { align: 'center', outline: true });
  items.forEach((it, i) => drawText(ctx, (i === sel ? '> ' : '  ') + it, W / 2 - 46, y0 + 20 + i * 14, i === sel ? '#ffe070' : '#b8a8d0', { shadow: null }));
}
export function drawResults(ctx, L, st, t) {
  ctx.fillStyle = 'rgba(8,4,14,0.7)'; ctx.fillRect(0, 0, W, H);
  drawText(ctx, L.name.toUpperCase(), W / 2, 34, '#fff6c8', { align: 'center', scale: 2, outline: true });
  drawText(ctx, 'CLEARED!', W / 2, 54, '#8cf05a', { align: 'center', scale: 2, outline: true });
  const rows = [
    ['TAROT CARDS', `${st.cards}`, '#f0d890'],
    ['LETTERS', 'BREW'.split('').map((c, i) => (st.letters[i] ? c : '-')).join(' '), st.letters.every(Boolean) ? '#f0c040' : '#b8a8d0'],
    ['SPELLBOOK PAGE', st.page ? 'FOUND' : st.hasPage ? 'NOT FOUND' : '-', st.page ? '#ff9af0' : '#6a5a7a'],
  ];
  rows.forEach(([a, b, c], i) => {
    if (t < 0.4 + i * 0.35) return;
    drawText(ctx, a, W / 2 - 90, 90 + i * 18, '#b8a8d0', { outline: true });
    drawText(ctx, b, W / 2 + 90, 90 + i * 18, c, { align: 'right', outline: true });
  });
  if (t > 1.8 && Math.floor(t * 2) % 2 === 0) drawText(ctx, `PRESS ${label('ok')}`, W / 2, 170, '#fff6c8', { align: 'center', outline: true });
}
export function drawGameOver(ctx, t) {
  ctx.fillStyle = '#0a0610'; ctx.fillRect(0, 0, W, H);
  drawText(ctx, 'GAME OVER', W / 2, 80, '#d84a4a', { align: 'center', scale: 3, outline: true });
  drawText(ctx, 'THE COVEN REGROUPS AT THE COTTAGE.', W / 2, 120, '#b8a8d0', { align: 'center', shadow: null });
  spr(ctx, S.witchSprite('mags', 'dead', Math.floor(t * 4)), W / 2 - 16, 170, 28, 50, 1);
  spr(ctx, S.witchSprite('pip', 'dead', Math.floor(t * 4) + 1), W / 2 + 16, 170, 28, 50, -1);
}
export function drawEnding(ctx, t, save) {
  if (!titleBg) titleBg = paintTitleBg();
  ctx.drawImage(titleBg, 0, 0);
  ctx.fillStyle = 'rgba(10,6,20,0.35)'; ctx.fillRect(0, 0, W, H);
  // hoard of cauldrons
  const kinds = ['clay', 'iron', 'clay', 'brew', 'clay', 'iron'];
  for (let i = 0; i < 22; i++) {
    const row = i < 9 ? 0 : i < 16 ? 1 : i < 20 ? 2 : 3;
    const inRow = [9, 7, 4, 2][row], idx = i - [0, 9, 16, 20][row];
    const x = W / 2 - (inRow - 1) * 8 + idx * 16, y = 196 - row * 12;
    spr(ctx, S.potSprite(kinds[i % kinds.length], Math.floor(t * 6) + i), x, y, 14, 25);
  }
  spr(ctx, S.witchSprite('mags', 'victory', Math.floor(t * 4)), W / 2 - 96, 196, 28, 50, 1);
  spr(ctx, S.witchSprite('pip', 'victory', Math.floor(t * 4) + 1), W / 2 + 96, 196, 28, 50, -1);
  const lines = [
    'THE DUCKING ENGINE LIES IN PIECES.',
    'THE WITCHFINDER RAN OFF WITHOUT HIS HAT.',
    'AND EVERY LAST CAULDRON IS HOME.',
  ];
  lines.forEach((l, i) => { if (t > 1 + i * 1.4) drawText(ctx, l, W / 2, 40 + i * 14, '#fff6c8', { align: 'center', outline: true }); });
  if (t > 5.5) {
    const pages = Object.keys(save.pages).length, brew = Object.keys(save.brew).length;
    drawText(ctx, `SPELLBOOK PAGES ${pages}/${save.totalPages || pages}    BREW SPELLED ${brew}/${save.totalBrew || brew}`, W / 2, 96, pages === 6 ? '#ff9af0' : '#b8a8d0', { align: 'center', outline: true });
    if (save.totalPages && pages >= save.totalPages) drawText(ctx, 'THE SPELLBOOK IS WHOLE AGAIN. NICE BREWING.', W / 2, 110, '#ffe070', { align: 'center', outline: true });
  }
  if (t > 7) drawText(ctx, 'THE END', W / 2, 128, '#8cf05a', { align: 'center', scale: 2, outline: true });
}
