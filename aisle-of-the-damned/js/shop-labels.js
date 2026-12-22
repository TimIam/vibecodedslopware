// Aisle of the Damned: the label sheet. Every printed thing in a store (jars, boxes, sacks, fixture signs, posters, the
// till's screen) shares this one canvas, painted once in the browser: no image files.
//
//   dress(scene)      give a loaded GLB's `label` material the sheet (the models carry UVs into its cells)
//   dressAll(names)   preload those models and dress them: a GLB's materials are shared by all its clones, so goods
//                     lying in a dungeon get their labels too
//
// The cells below are read by tools/art/shopkit.py too, so a model and its label never disagree. To add one: add a
// cell, a painter in LABELS or SIGNS, and name it in the model (`label("my_cell")`, or label-my_cell-f in Sculta).
import * as THREE from 'three';
import { preload } from './models.js';

const SHEET = /*cells*/{"size":[2048,1040], "cells":{"receipt":[0,0,64,256], "bone_meal":[64,0,160,208], "flour_sacks":[224,0,160,208], "spore_flour":[384,0,160,208], "thorn_jerky":[544,0,160,208], "lantern_oil":[704,0,160,208], "kelp_crisps":[864,0,160,208], "ice_cubes":[1024,0,160,208], "ember_coals":[1184,0,160,208], "vanishing_crumbs":[1344,0,160,208], "gen_box":[1504,0,160,208], "gen_sack":[1664,0,160,208], "gen_carton":[1824,0,160,208], "poster_a":[0,256,160,208], "poster_b":[160,256,160,208], "poster_c":[320,256,160,208], "poster_d":[480,256,160,208], "mimic_teeth":[640,256,160,160], "clockwork_springs":[800,256,160,160], "dust_fluff":[960,256,160,160], "clock_face":[1120,256,160,160], "menu_board":[1280,256,160,160], "slime_jelly":[1440,256,256,128], "bat_wings":[1696,256,256,128], "mushroom_caps":[0,464,256,128], "ecto_soda":[256,464,256,128], "dragon_pepper":[512,464,256,128], "rat_tails":[768,464,256,128], "crow_eggs":[1024,464,256,128], "honeycomb":[1280,464,256,128], "gear_grease":[1536,464,256,128], "truffles":[1792,464,256,128], "glow_nectar":[0,592,256,128], "fae_gossamer":[256,592,256,128], "woodland_honey":[512,592,256,128], "contraband_candy":[768,592,256,128], "grey_lint":[1024,592,256,128], "orchard_cider":[1280,592,256,128], "frost_cream":[1536,592,256,128], "mire_eels":[1792,592,256,128], "crater_glass":[0,720,256,128], "golden_coupon":[256,720,256,128], "sea_salt":[512,720,256,128], "gen_jar":[768,720,256,128], "gen_bottle":[1024,720,256,128], "gen_can":[1280,720,256,128], "sign_endcap":[1536,720,256,128], "till_screen":[1792,720,256,128], "sign_bin":[0,848,256,128], "sign_rack":[256,848,256,128], "sign_mouse":[512,848,256,128], "sign_tips":[768,848,256,128], "sign_bank":[1024,848,256,128], "sign_cart":[1280,848,256,128], "sign_lane":[1536,848,256,128], "sign_shelf":[0,976,512,64], "sign_fridge":[512,976,320,64]}}/*end*/;

const SERIF = '"Cinzel", Georgia, serif', COND = '"Barlow Condensed", "Arial Narrow", sans-serif', HAND = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
const col = (c, k) => { const t = new THREE.Color(c); if (k < 1) t.multiplyScalar(k); else t.lerp(new THREE.Color('#fff'), k - 1); return '#' + t.getHexString(); };

// ---- small pictures, drawn in a -1..1 square (a: main colour, b: second colour, k: ink)
const P = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
const O = (g, x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); };
const Ln = (g, pts, c, w = 0.1) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
const Q = (g, d, c, w) => { const p = new Path2D(d); if (w) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(p); } else { g.fillStyle = c; g.fill(p); } };
const ICON = {
  jelly(g, a, b, k) { Q(g, 'M-.8.7 Q-.9-.6 0-.75 Q.9-.6 .8.7 Q.55.5 .4.75 Q.2.5 0 .75 Q-.2.5-.4.75 Q-.55.5-.8.7Z', a); O(g, -0.3, -0.05, 0.13, 0.17, k); O(g, 0.3, -0.05, 0.13, 0.17, k); Q(g, 'M-.25.3Q0 .5 .25.3', k, 0.09); O(g, -0.4, -0.45, 0.16, 0.08, '#fff', -0.5); },
  bat(g, a, b, k) { Q(g, 'M0-.35 L-.15-.6 L-.2-.3 Q-.6-.65-1-.45 Q-.8-.1-.85.3 Q-.6.05-.45.35 Q-.25.1 0 .55 Q.25.1 .45.35 Q.6.05 .85.3 Q.8-.1 1-.45 Q.6-.65 .2-.3 L.15-.6Z', a); O(g, -0.1, -0.12, 0.05, 0.05, b); O(g, 0.1, -0.12, 0.05, 0.05, b); },
  shroom(g, a, b, k) { Q(g, 'M-.25.1 Q-.2.8-.35.85 L.35.85 Q.2.8 .25.1Z', b); Q(g, 'M-.95.15 Q-.9-.8 0-.85 Q.9-.8 .95.15 Q0 .4-.95.15Z', a); O(g, -0.4, -0.3, 0.17, 0.13, b); O(g, 0.2, -0.5, 0.14, 0.1, b); O(g, 0.5, -0.12, 0.13, 0.1, b); },
  skull(g, a, b, k) { Q(g, 'M-.7-.05 Q-.75-.85 0-.88 Q.75-.85 .7-.05 Q.68.25 .4.32 L.4.7 L-.4.7 L-.4.32 Q-.68.25-.7-.05Z', a); O(g, -0.3, -0.1, 0.2, 0.22, k); O(g, 0.3, -0.1, 0.2, 0.22, k); P(g, [[0, 0.1], [0.1, 0.3], [-0.1, 0.3]], k); for (const x of [-0.2, 0, 0.2]) Ln(g, [[x, 0.45], [x, 0.7]], k, 0.06); },
  ghost(g, a, b, k) { Q(g, 'M-.6.85 L-.6-.15 Q-.55-.9 0-.9 Q.55-.9 .6-.15 L.6.85 L.4.6 L.2.85 L0 .6 L-.2.85 L-.4.6Z', a); O(g, -0.2, -0.25, 0.11, 0.17, k); O(g, 0.2, -0.25, 0.11, 0.17, k); O(g, 0, 0.15, 0.12, 0.16, k); },
  pepper(g, a, b, k) { Q(g, 'M-.35-.4 Q-.75.2-.1.65 Q.4.95 .85.75 Q.4.6 .4.1 Q.4-.4 .1-.5Z', a); Q(g, 'M-.4-.42 Q-.1-.75 .15-.5 Q0-.35-.4-.42Z', b); Q(g, 'M-.1-.6Q-.2-.85 0-.95', b, 0.12); Q(g, 'M-.25 0Q-.3.3 0 .5', '#ffffff88', 0.08); },
  tooth(g, a, b, k) { Q(g, 'M-.65-.5 Q-.3-.85 0-.6 Q.3-.85 .65-.5 Q.8.1 .45.85 Q.25.9 .15.25 Q0 .05-.15.25 Q-.25.9-.45.85 Q-.8.1-.65-.5Z', a); Q(g, 'M-.4-.45Q-.5-.1-.42.2', b, 0.1); },
  tail(g, a, b, k) { Q(g, 'M-.8.6 Q-.2.9 0 .2 Q.1-.5 .5-.4 Q.95-.2 .6.2', a, 0.2); Q(g, 'M-.8-.1 Q-.3.3-.3-.3 Q-.3-.8 .1-.8', b, 0.15); },
  wheat(g, a, b, k) { Ln(g, [[0, 0.9], [0, -0.4]], a, 0.09); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) O(g, s * 0.24, 0.35 - i * 0.32, 0.12, 0.26, i % 2 ? a : b, s * 0.6); O(g, 0, -0.75, 0.12, 0.24, a); },
  egg(g, a, b, k) { O(g, 0, 0.05, 0.6, 0.8, a); for (const [x, y, r] of [[-0.2, -0.3, 0.09], [0.2, 0, 0.12], [-0.25, 0.3, 0.1], [0.15, 0.45, 0.07], [0.25, -0.4, 0.06]]) O(g, x, y, r, r, b); },
  hex(g, a, b, k) { for (const [x, y] of [[0, 0], [0.62, 0.36], [-0.62, 0.36], [0.62, -0.36], [-0.62, -0.36], [0, 0.72], [0, -0.72]]) P(g, [0, 1, 2, 3, 4, 5].map(i => [x + 0.37 * Math.cos(i * 1.0472), y + 0.37 * Math.sin(i * 1.0472)]), x || y ? a : b); },
  drop(g, a, b, k) { Q(g, 'M0-.9 Q.65-.1 .6.3 Q.5.85 0 .85 Q-.5.85-.6.3 Q-.65-.1 0-.9Z', a); Q(g, 'M-.3.2Q-.3.55 0 .6', b, 0.12); },
  gear(g, a, b, k) { g.save(); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = a; g.fillRect(-0.17, -0.92, 0.34, 0.4); } g.restore(); O(g, 0, 0, 0.68, 0.68, a); O(g, 0, 0, 0.28, 0.28, b); },
  spring(g, a, b, k) { for (let i = 0; i < 5; i++) { Q(g, `M-.5 ${-0.7 + i * 0.32} Q0 ${-0.95 + i * 0.32} .5 ${-0.62 + i * 0.32}`, b, 0.1); Q(g, `M.5 ${-0.62 + i * 0.32} Q0 ${-0.3 + i * 0.32} -.5 ${-0.4 + i * 0.32}`, a, 0.15); } },
  boar(g, a, b, k) { O(g, 0, 0, 0.75, 0.62, a); P(g, [[-0.7, -0.3], [-0.6, -0.9], [-0.25, -0.5]], a); P(g, [[0.7, -0.3], [0.6, -0.9], [0.25, -0.5]], a); O(g, 0, 0.25, 0.36, 0.26, b); O(g, -0.12, 0.25, 0.06, 0.1, k); O(g, 0.12, 0.25, 0.06, 0.1, k); O(g, -0.3, -0.15, 0.08, 0.08, k); O(g, 0.3, -0.15, 0.08, 0.08, k); Q(g, 'M-.42.35Q-.6.2-.5 0', '#fff', 0.12); Q(g, 'M.42.35Q.6.2 .5 0', '#fff', 0.12); },
  fly(g, a, b, k) { O(g, 0, 0.35, 0.32, 0.5, a); O(g, 0, -0.3, 0.2, 0.2, k); O(g, -0.5, -0.1, 0.42, 0.18, b, 0.5); O(g, 0.5, -0.1, 0.42, 0.18, b, -0.5); for (let i = 0; i < 8; i++) { const t = i * 0.785; Ln(g, [[Math.cos(t) * 0.75, 0.35 + Math.sin(t) * 0.75], [Math.cos(t) * 0.92, 0.35 + Math.sin(t) * 0.92]], a, 0.05); } },
  lamp(g, a, b, k) { Q(g, 'M-.35-.55Q0-1.05 .35-.55', k, 0.09); P(g, [[-0.5, -0.5], [0.5, -0.5], [0.4, -0.35], [-0.4, -0.35]], k); P(g, [[-0.4, -0.32], [0.4, -0.32], [0.48, 0.6], [-0.48, 0.6]], a); P(g, [[-0.6, 0.6], [0.6, 0.6], [0.6, 0.82], [-0.6, 0.82]], k); Q(g, 'M0-.2Q.25.15 0 .45Q-.25.15 0-.2Z', b); },
  kelp(g, a, b, k) { for (const [x, s] of [[-0.45, 1], [0, -1], [0.45, 1]]) Q(g, `M${x} .9 Q${x + 0.35 * s} .4 ${x} 0 Q${x - 0.35 * s} -.4 ${x} -.9`, x ? a : b, 0.24); },
  anchor(g, a, b, k) { O(g, 0, -0.7, 0.2, 0.2, a); O(g, 0, -0.7, 0.09, 0.09, b); Ln(g, [[0, -0.5], [0, 0.8]], a, 0.16); Ln(g, [[-0.4, -0.25], [0.4, -0.25]], a, 0.14); Q(g, 'M-.75.2Q-.6.8 0 .8Q.6.8 .75.2', a, 0.16); },
  moth(g, a, b, k) { for (const s of [-1, 1]) { g.save(); g.scale(s, 1); Q(g, 'M.05-.1 Q.5-.95 .95-.6 Q.95 0 .1.1Z', a); Q(g, 'M.05.05 Q.8.1 .6.75 Q.3.8 .05.2Z', b); O(g, 0.6, -0.42, 0.13, 0.13, k); g.restore(); } O(g, 0, 0, 0.1, 0.45, k); },
  bee(g, a, b, k) { O(g, -0.25, -0.45, 0.3, 0.42, b, -0.5); O(g, 0.25, -0.45, 0.3, 0.42, b, 0.5); O(g, 0, 0.15, 0.7, 0.48, a); g.save(); g.beginPath(); g.ellipse(0, 0.15, 0.7, 0.48, 0, 0, 7); g.clip(); g.fillStyle = k; g.fillRect(-0.25, -0.5, 0.18, 1.3); g.fillRect(0.12, -0.5, 0.18, 1.3); g.restore(); O(g, -0.5, 0.05, 0.07, 0.07, k); },
  candy(g, a, b, k) { P(g, [[-0.5, 0], [-0.98, -0.4], [-0.98, 0.4]], b); P(g, [[0.5, 0], [0.98, -0.4], [0.98, 0.4]], b); O(g, 0, 0, 0.55, 0.55, a); Q(g, 'M-.3-.4Q.1 0-.2.45', '#fff', 0.13); Q(g, 'M.1-.5Q.45 0 .2.5', '#fff', 0.13); },
  fluff(g, a, b, k) { for (let i = 0; i < 9; i++) O(g, Math.cos(i * 0.7) * 0.45, 0.1 + Math.sin(i * 0.7) * 0.4, 0.33, 0.33, i % 2 ? a : b); O(g, -0.2, 0, 0.1, 0.1, k); O(g, 0.2, 0, 0.1, 0.1, k); },
  bunny(g, a, b, k) { O(g, -0.28, -0.6, 0.15, 0.4, a, -0.15); O(g, 0.28, -0.6, 0.15, 0.4, a, 0.15); for (let i = 0; i < 9; i++) O(g, Math.cos(i * 0.7) * 0.4, 0.25 + Math.sin(i * 0.7) * 0.35, 0.3, 0.3, i % 2 ? a : b); O(g, -0.2, 0.12, 0.11, 0.11, k); O(g, 0.2, 0.12, 0.11, 0.11, k); O(g, 0, 0.35, 0.07, 0.05, '#e88'); },
  apple(g, a, b, k) { Q(g, 'M0-.4 Q-.85-.75-.8.1 Q-.65.9 0 .75 Q.65.9 .8.1 Q.85-.75 0-.4Z', a); Q(g, 'M0-.4Q0-.8 .2-.95', k, 0.1); Q(g, 'M.05-.6Q.5-1 .7-.6Q.35-.45 .05-.6Z', b); Q(g, 'M-.55-.1Q-.6.3-.35.5', '#ffffff88', 0.1); },
  yeti(g, a, b, k) { Q(g, 'M-.8.85 Q-.95-.8 0-.9 Q.95-.8 .8.85 L.5.65 L.3.9 L0 .68 L-.3.9 L-.5.65Z', a); O(g, 0, -0.1, 0.48, 0.42, b); O(g, -0.18, -0.2, 0.09, 0.09, k); O(g, 0.18, -0.2, 0.09, 0.09, k); Q(g, 'M-.25.05Q0 .3 .25.05', k, 0.08); },
  cube(g, a, b, k) { P(g, [[0, -0.85], [0.8, -0.42], [0, 0], [-0.8, -0.42]], '#fff'); P(g, [[-0.8, -0.42], [0, 0], [0, 0.88], [-0.8, 0.45]], a); P(g, [[0.8, -0.42], [0, 0], [0, 0.88], [0.8, 0.45]], b); Q(g, 'M-.55 0Q-.45.3-.55.4', '#fff', 0.09); },
  eel(g, a, b, k) { Q(g, 'M-.85.55 Q-.3 1 0 .3 Q.2-.6 .75-.4', a, 0.36); O(g, 0.72, -0.42, 0.28, 0.24, a); O(g, 0.78, -0.5, 0.08, 0.08, b); Q(g, 'M.5-.65Q.4-.95 .7-.95', a, 0.07); O(g, 0.72, -0.95, 0.09, 0.09, b); },
  flame(g, a, b, k) { Q(g, 'M0-.95 Q.2-.4 .55-.1 Q.85.6 0 .9 Q-.85.6-.55-.05 Q-.4-.1-.3.1 Q-.35-.55 0-.95Z', a); Q(g, 'M0-.1Q.4.3 .3.55Q.15.85 0 .85Q-.3.8-.3.5Q-.25.2 0-.1Z', b); },
  dash(g, a, b, k) { g.setLineDash([0.18, 0.16]); g.strokeStyle = a; g.lineWidth = 0.09; g.strokeRect(-0.6, -0.5, 1.2, 1.2); g.setLineDash([]); O(g, -0.25, 0.5, 0.09, 0.07, b); O(g, 0.05, 0.58, 0.06, 0.05, b); O(g, 0.3, 0.48, 0.08, 0.06, b); g.font = `900 0.9px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = a; g.fillText('?', 0, 0.05); },
  shard(g, a, b, k) { P(g, [[-0.1, -0.95], [0.3, -0.3], [0.1, 0.85], [-0.35, 0.3]], a); P(g, [[-0.1, -0.95], [0.3, -0.3], [0.02, 0.1]], '#fff'); P(g, [[0.45, -0.5], [0.8, 0.1], [0.5, 0.85], [0.3, 0.2]], b); P(g, [[-0.7, -0.3], [-0.42, 0.2], [-0.6, 0.85], [-0.92, 0.3]], b); },
  crown(g, a, b, k) { P(g, [[-0.8, 0.55], [-0.9, -0.5], [-0.4, 0], [0, -0.8], [0.4, 0], [0.9, -0.5], [0.8, 0.55]], a); O(g, 0, 0.25, 0.14, 0.14, b); O(g, -0.45, 0.3, 0.09, 0.09, b); O(g, 0.45, 0.3, 0.09, 0.09, b); },
  jerky(g, a, b, k) { Q(g, 'M-.9-.3 Q-.4-.7 0-.35 Q.5 0 .9-.3 L.85.25 Q.4.6-.1.2 Q-.5-.1-.85.25Z', a); Q(g, 'M-.7-.1Q-.3-.3 .1 0Q.5.3 .75 0', b, 0.09); },
  star(g, a, b, k) { P(g, Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.42 : 0.95, t = i * 0.628 - 1.571; return [r * Math.cos(t), r * Math.sin(t)]; }), a); },
};

// ---- printed text and the packaging styles
function text(g, s, x, y, maxW, size, c, { font = COND, w = 800, stroke = null, sw = 0, arc = 0 } = {}) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  do g.font = `${w} ${size}px ${font}`; while (g.measureText(s).width > maxW && --size > 6);
  g.lineJoin = 'round';
  const put = (ch, px, py) => { if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw || size * 0.22; g.strokeText(ch, px, py); } g.fillStyle = c; g.fillText(ch, px, py); };
  if (!arc) { put(s, x, y); return size; }
  const tot = g.measureText(s).width, R = arc; let at = -tot / 2;
  for (const pass of stroke ? [0, 1] : [1]) { at = -tot / 2; for (const ch of s) { const cw = g.measureText(ch).width, a = (at + cw / 2) / R; g.save(); g.translate(x + Math.sin(a) * R, y + R - Math.cos(a) * R); g.rotate(a); if (!pass) { g.strokeStyle = stroke; g.lineWidth = sw || size * 0.22; g.strokeText(ch, 0, 0); } else { g.fillStyle = c; g.fillText(ch, 0, 0); } g.restore(); at += cw; } }
  return size;
}
const icon = (g, name, x, y, s, a, b, k = '#1c1420') => { g.save(); g.translate(x, y); g.scale(s, s); ICON[name]?.(g, a, b, k); g.restore(); };
const rays = (g, x, y, R, n, c) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R * Math.cos(a), y + R * Math.sin(a)); g.lineTo(x + R * Math.cos(a + Math.PI / n), y + R * Math.sin(a + Math.PI / n)); g.fill(); } };
const PATTERN = {
  stripe(g, W, H, c) { g.fillStyle = c; for (let x = 0; x < W; x += 32) g.fillRect(x, 0, 16, H); },
  dots(g, W, H, c) { g.fillStyle = c; for (let y = 8, r = 0; y < H; y += 16, r++) for (let x = r % 2 ? 0 : 10; x < W + 8; x += 20) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } },
  rays(g, W, H, c) { rays(g, W / 2, H / 2, W, 14, c); },
  check(g, W, H, c) { g.fillStyle = c; for (let y = 0; y < H; y += 16) for (let x = (y / 16 % 2) * 16; x < W; x += 32) g.fillRect(x, y, 16, 16); },
  diag(g, W, H, c) { g.fillStyle = c; for (let x = -H; x < W; x += 36) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.lineTo(x + H + 18, 0); g.lineTo(x + 18, H); g.fill(); } },
  waves(g, W, H, c) { g.strokeStyle = c; g.lineWidth = 5; for (let y = 6; y < H + 14; y += 18) { g.beginPath(); for (let x = 0; x <= W; x += 6) g.lineTo(x, y + Math.sin(x / 13 + y) * 5); g.stroke(); } },
};
// a wide label: the brand on a ribbon, the picture above or beside it, the small print below
function wide(g, W, H, L) {
  g.fillStyle = L.bg; g.fillRect(0, 0, W, H); if (L.pat) PATTERN[L.pat](g, W, H, L.bg2 || col(L.bg, 0.8));
  g.fillStyle = L.rim || L.acc; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8); g.fillStyle = L.ink || '#2a1a14'; g.fillRect(0, 8, W, 2); g.fillRect(0, H - 10, W, 2);
  const ink = L.ink || '#2a1a14';
  if (L.style === 'side') {
    O(g, 56, H / 2, 47, 47, ink); O(g, 56, H / 2, 42, 42, L.disc || '#f7ecd0'); icon(g, L.icon, 56, H / 2, 32, L.a, L.b, L.k || ink);
    const s = L.name.split('|'); text(g, L.brand, 178, 32, 140, 24, L.fg2 || L.fg, { font: SERIF, w: 800 });
    s.forEach((t, i) => text(g, t, 178, (s.length > 1 ? 58 : 66) + i * 27, 142, s.length > 1 ? 32 : 40, L.fg, { stroke: L.out, sw: 6 }));
    if (L.sub) text(g, L.sub, 178, H - 20, 142, 13, L.fg2 || L.fg, { w: 600 });
  } else {
    O(g, W / 2, 46, 52, 34, ink); O(g, W / 2, 46, 47, 29, L.disc || '#f7ecd0'); icon(g, L.icon, W / 2, 45, 24, L.a, L.b, L.k || ink);
    icon(g, L.icon, 34, 44, 13, L.fg, L.bg, L.bg); icon(g, L.icon, W - 34, 44, 13, L.fg, L.bg, L.bg);
    P(g, [[6, 66], [W - 6, 66], [W - 18, 86], [W - 6, 106], [6, 106], [18, 86]], ink); P(g, [[10, 69], [W - 10, 69], [W - 21, 86], [W - 10, 103], [10, 103], [21, 86]], L.acc);
    text(g, L.name.replace('|', ' '), W / 2, 87, W - 58, 31, L.fg3 || '#fff8e6', { stroke: ink, sw: 5 });
    text(g, L.brand, W / 2, 0, 0, 1, ink); if (L.sub) text(g, L.sub, W / 2, H - 16, W - 30, 12, L.fg, { w: 700 });
  }
}
function tall(g, W, H, L) {
  const ink = L.ink || '#2a1a14';
  g.fillStyle = L.bg; g.fillRect(0, 0, W, H); if (L.pat) PATTERN[L.pat](g, W, H, L.bg2 || col(L.bg, 0.8));
  g.fillStyle = L.acc; g.fillRect(0, 0, W, 46); g.fillRect(0, H - 48, W, 48); g.fillStyle = ink; g.fillRect(0, 46, W, 3); g.fillRect(0, H - 51, W, 3);
  text(g, L.brand, W / 2, 24, W - 14, 27, L.fg3 || '#fff8e6', { font: SERIF, w: 900, stroke: ink, sw: 5 });
  O(g, W / 2, 103, 57, 52, ink); O(g, W / 2, 103, 52, 47, L.disc || '#f7ecd0'); if (L.ray) { g.save(); g.beginPath(); g.ellipse(W / 2, 103, 52, 47, 0, 0, 7); g.clip(); rays(g, W / 2, 103, 70, 12, L.ray); g.restore(); }
  icon(g, L.icon, W / 2, 103, 38, L.a, L.b, L.k || ink);
  const s = L.name.split('|'); s.forEach((t, i) => text(g, t, W / 2, H - (s.length > 1 ? 36 - i * 21 : 29), W - 12, s.length > 1 ? 24 : 32, L.fg3 || '#fff8e6', { stroke: ink, sw: 5 }));
  if (L.sub && s.length < 2) text(g, L.sub, W / 2, H - 9, W - 12, 11, L.fg3 || '#fff8e6', { w: 600 });
}
const LABELS = {
  slime_jelly: { style: 'side', bg: '#f4ecc8', bg2: '#e2efb0', pat: 'dots', acc: '#3f8f2e', fg: '#2f7a26', out: '#fffbe8', fg2: '#5a2f1a', icon: 'jelly', a: '#6fd040', b: '#fff', brand: 'WOBBLESWORTH', name: 'SLIME|JELLY', sub: 'now with fewer bones' },
  bat_wings: { style: 'side', bg: '#3b2a55', bg2: '#46336a', pat: 'diag', acc: '#f0a030', fg: '#ffd36a', out: '#20142f', disc: '#ffd98a', icon: 'bat', a: '#3b2a55', b: '#ff5030', brand: 'NIGHT SHIFT', name: 'BAT|WINGS', sub: 'cave raised, hand plucked' },
  mushroom_caps: { bg: '#f2e2bc', bg2: '#ecd29c', pat: 'stripe', acc: '#b8342a', fg: '#7a2018', icon: 'shroom', a: '#cc3a2a', b: '#fff4dc', brand: 'OLD RETURNS', name: 'MUSHROOM CAPS', sub: 'OLD RETURNS farm, no lawyers were consulted' },
  ecto_soda: { style: 'side', bg: '#0f4f58', bg2: '#13606a', pat: 'waves', acc: '#8ff5e2', fg: '#c8fff4', out: '#06282e', disc: '#062e36', icon: 'ghost', a: '#a8fff0', b: '#fff', k: '#06282e', brand: 'POLTERFIZZ', name: 'ECTO|SODA', sub: 'opens by itself' },
  dragon_pepper: { style: 'side', bg: '#f0b428', bg2: '#f6c84a', pat: 'rays', acc: '#a81c14', fg: '#a81c14', out: '#ffe9a0', disc: '#fff0c0', icon: 'pepper', a: '#d22a1c', b: '#3f8a30', brand: 'SCORCHWELL', name: 'DRAGON|PEPPER', sub: 'heat: yes' },
  rat_tails: { bg: '#e6ddc8', bg2: '#d8ccb0', pat: 'stripe', acc: '#8a4a52', fg: '#5e2e36', icon: 'tail', a: '#d88890', b: '#a85a64', brand: 'TWELVE', name: 'RAT TAILS', sub: 'BY THE DOZEN (count them yourself)' },
  crow_eggs: { style: 'side', bg: '#c8c0ac', acc: '#2c3248', fg: '#2c3248', out: '#ece6d6', icon: 'egg', a: '#4c5a7a', b: '#1f263a', brand: 'CAW & DAUGHTERS', name: 'CROW|EGGS', sub: 'free range, holds grudges' },
  honeycomb: { bg: '#ffd45a', bg2: '#f6bf38', pat: 'check', acc: '#7a3f12', fg: '#5a2c0c', icon: 'hex', a: '#e89a1c', b: '#7a3f12', brand: 'WASP', name: 'HONEYCOMB', sub: 'tastes like an apology from wasps' },
  gear_grease: { style: 'side', bg: '#28435c', bg2: '#30506c', pat: 'diag', acc: '#e8a63a', fg: '#ffcf6a', out: '#14222e', disc: '#e8a63a', icon: 'gear', a: '#28435c', b: '#ffe0a0', brand: 'SLIPWELL No.9', name: 'GEAR|GREASE', sub: 'also a spread (it is not)' },
  truffles: { style: 'side', bg: '#5a3a26', acc: '#d8b060', fg: '#f0d490', out: '#2c1a10', disc: '#e8cf98', icon: 'boar', a: '#7a4e34', b: '#d89880', brand: "SNOUT'S CHOICE", name: 'BOAR|TRUFFLES', sub: 'found by nose, sold by weight' },
  glow_nectar: { style: 'side', bg: '#1f3a2c', acc: '#ffe95a', fg: '#fff07a', out: '#0c1c14', disc: '#0f241a', icon: 'fly', a: '#ffe95a', b: '#a8e8c8', brand: 'BUTTLIGHT & CO', name: 'GLOWFLY|NECTAR', sub: 'read under the covers' },
  fae_gossamer: { bg: '#e9dcf8', bg2: '#d8c4f0', pat: 'dots', acc: '#7a4ab0', fg: '#4a2a78', icon: 'moth', a: '#a878e0', b: '#e0a8e8', brand: 'FAE', name: 'FAE GOSSAMER', sub: 'one continuous thread, do not ask from where' },
  woodland_honey: { style: 'side', bg: '#fbe6b0', bg2: '#f6d888', pat: 'check', acc: '#c8761a', fg: '#a8560c', out: '#fff6da', icon: 'bee', a: '#f2b030', b: '#cfe8f0', brand: 'THE MIDDLING WOOD', name: 'HONEY', sub: '"it is fine." (the bees)' },
  contraband_candy: { bg: '#b98a5a', acc: '#d8307a', fg: '#4a2a16', icon: 'candy', a: '#f04a90', b: '#ffc0d8', brand: 'NOT', name: 'NOT CANDY', sub: 'CONTENTS: paperwork. Smells of strawberry.' },
  grey_lint: { style: 'side', bg: '#d8d6dc', bg2: '#c8c6ce', pat: 'dots', acc: '#5c5a68', fg: '#4a4856', out: '#f2f0f4', icon: 'fluff', a: '#a8a6b2', b: '#8c8a98', brand: 'POCKET & SONS', name: 'GREY|LINT', sub: 'the original' },
  orchard_cider: { style: 'side', bg: '#f0dfb4', acc: '#8a3a1c', fg: '#8a3a1c', out: '#fff6dc', icon: 'apple', a: '#b8762e', b: '#7a8a3a', brand: 'WILTED ORCHARD', name: 'HARD|CIDER', sub: 'it has had a hard life' },
  frost_cream: { style: 'side', bg: '#dff4ff', bg2: '#c4e8fa', pat: 'stripe', acc: '#2a6ab0', fg: '#2a5a9a', out: '#ffffff', icon: 'yeti', a: '#ffffff', b: '#a8d4ec', disc: '#4a9ad0', brand: "BIG HANDS'", name: 'YETI|CREAM', sub: 'hand packed' },
  mire_eels: { style: 'side', bg: '#2e4a3c', bg2: '#365646', pat: 'waves', acc: '#c8d870', fg: '#dcec8a', out: '#14241c', disc: '#c8d8a0', icon: 'eel', a: '#3a5a4a', b: '#f8f080', brand: 'BOGBOTTOM', name: 'MIRE|EELS', sub: 'keep lid ON' },
  crater_glass: { bg: '#20384a', bg2: '#284458', pat: 'rays', acc: '#3ab8b0', fg: '#c8fff4', icon: 'shard', a: '#5ae0d0', b: '#2a9a98', disc: '#0f2230', brand: 'X', name: 'CRATER GLASS', sub: 'SHARP. WE WILL NOT SAY THIS TWICE.' },
  golden_coupon: { bg: '#ffe9a8', bg2: '#ffdd80', pat: 'rays', acc: '#b8801a', fg: '#6a4408', icon: 'crown', a: '#e0a020', b: '#c03030', brand: 'X', name: 'ONE FREE ANYTHING', sub: 'void where prohibited, void where the void is' },
  sea_salt: { style: 'side', bg: '#1f5aa0', acc: '#f4f8ff', fg: '#ffffff', out: '#123460', disc: '#f4f8ff', icon: 'anchor', a: '#1f5aa0', b: '#f4f8ff', brand: 'LANTERNMERE', name: 'SEA|SALT', sub: 'tastes of sailors' },
  gen_jar: { style: 'side', bg: '#f2e4c0', acc: '#7a5230', fg: '#5a3418', out: '#fff8e4', icon: 'star', a: '#c8452e', b: '#fff', brand: 'STORE BRAND', name: 'STUFF', sub: 'in a jar' },
  gen_bottle: { style: 'side', bg: '#f2e4c0', acc: '#7a5230', fg: '#5a3418', out: '#fff8e4', icon: 'drop', a: '#3a7ac0', b: '#fff', brand: 'STORE BRAND', name: 'FLUID', sub: 'shake or do not' },
  gen_can: { style: 'side', bg: '#f2e4c0', acc: '#7a5230', fg: '#5a3418', out: '#fff8e4', icon: 'gear', a: '#6a7280', b: '#fff', brand: 'STORE BRAND', name: 'CONTENTS', sub: 'mostly inside' },
  bone_meal: { bg: '#e9dcba', bg2: '#dfcfa4', pat: 'stripe', acc: '#5a2f28', icon: 'skull', a: '#fff8e4', b: '#c8b890', disc: '#a83428', ray: '#b84436', brand: "GRAMPA'S", name: 'BONE|MEAL' },
  flour_sacks: { bg: '#f7f0df', bg2: '#ece2c8', pat: 'stripe', acc: '#2f5f9a', icon: 'wheat', a: '#d8a030', b: '#f0c860', disc: '#fff8e0', brand: 'MOTHER TALLY', name: 'FLOUR', sub: 'every grain counted' },
  spore_flour: { bg: '#dccbe8', bg2: '#cdb8de', pat: 'dots', acc: '#5a3580', icon: 'shroom', a: '#8a58b8', b: '#f4e4ff', brand: 'PUFFCAP', name: 'SPORE|FLOUR' },
  thorn_jerky: { bg: '#c8502a', bg2: '#d8643a', pat: 'rays', acc: '#3a1c12', icon: 'jerky', a: '#7a2c18', b: '#d87a50', disc: '#ffd890', brand: 'HOGWASH', name: 'THORN|JERKY' },
  lantern_oil: { bg: '#d8482c', bg2: '#c83c24', pat: 'diag', acc: '#241a20', icon: 'lamp', a: '#ffd060', b: '#ff7a20', disc: '#fff0c8', brand: 'WICKED GOOD', name: 'LAMP OIL', sub: 'do not drink (again)' },
  kelp_crisps: { bg: '#2f9a6a', bg2: '#3cac7a', pat: 'waves', acc: '#0f4a4a', icon: 'kelp', a: '#1f7a4a', b: '#58c070', disc: '#fff0c0', ray: '#ffe090', brand: 'SOGGY JOE', name: 'KELP|CRISPS' },
  ice_cubes: { bg: '#bfe8fa', bg2: '#d8f4ff', pat: 'diag', acc: '#1f5a9a', icon: 'cube', a: '#8ad0f0', b: '#5ab0e0', disc: '#eefaff', brand: 'EVERFROST', name: 'CUBES', sub: 'est. before water' },
  ember_coals: { bg: '#3a3036', bg2: '#463a40', pat: 'diag', acc: '#d8501c', icon: 'flame', a: '#ff7a20', b: '#ffe070', disc: '#241c22', brand: 'HOT STUFF', name: 'EMBER|BRIQUETTES' },
  vanishing_crumbs: { bg: '#f4f2ec', bg2: '#e8e6e0', pat: 'check', acc: '#5a7a98', icon: 'dash', a: '#5a7a98', b: '#c89858', disc: '#ffffff', brand: 'WERE HERE', name: 'CRUMBS', sub: 'may contain nothing' },
  gen_box: { bg: '#f2e4c0', bg2: '#e8d6a8', pat: 'stripe', acc: '#7a5230', icon: 'star', a: '#c8452e', b: '#fff', brand: 'STORE BRAND', name: 'THINGS', sub: 'assorted' },
  gen_sack: { bg: '#e8d8b0', bg2: '#dcc898', pat: 'stripe', acc: '#6a4426', icon: 'wheat', a: '#a8762e', b: '#c89a4a', brand: 'STORE BRAND', name: 'BULK', sub: 'by the scoop' },
  gen_carton: { bg: '#f4f0e4', bg2: '#e4dcc8', pat: 'dots', acc: '#4a6a7a', icon: 'drop', a: '#4a8ab0', b: '#fff', brand: 'STORE BRAND', name: 'CHILLED', sub: 'keep it that way' },
};
LABELS.mimic_teeth = (g, W, H) => { g.fillStyle = '#7a2436'; g.fillRect(0, 0, W, H); PATTERN.diag(g, W, H, '#8a2e42'); text(g, 'CHOMPERS', W / 2, 24, W - 12, 34, '#ffe9b0', { stroke: '#2c0c14', sw: 6, font: SERIF, w: 900 }); g.fillStyle = '#1c0a10'; g.beginPath(); g.ellipse(W / 2, 86, 68, 36, 0, 0, 7); g.fill(); for (let i = 0; i < 7; i++) { const x = 26 + i * 18; P(g, [[x - 9, 62 - Math.sin(i / 6 * 3.14) * 10], [x + 9, 62 - Math.sin(i / 6 * 3.14) * 10], [x, 86]], '#fff6e0'); P(g, [[x - 9, 110 + Math.sin(i / 6 * 3.14) * 10], [x + 9, 110 + Math.sin(i / 6 * 3.14) * 10], [x, 88]], '#f0e2c0'); } text(g, 'GENUINE MIMIC TEETH', W / 2, 138, W - 14, 18, '#ffe9b0'); text(g, 'box may bite', W / 2, 152, W - 14, 11, '#ffc0a8', { w: 600 }); };
LABELS.clockwork_springs = (g, W, H) => { g.fillStyle = '#e8c878'; g.fillRect(0, 0, W, H); PATTERN.rays(g, W, H, '#f0d694'); g.fillStyle = '#2c4a5c'; g.fillRect(0, 0, W, 42); g.fillRect(0, H - 34, W, 34); text(g, 'SPROING', W / 2, 22, W - 14, 36, '#ffe9b0', { stroke: '#10202a', sw: 5 }); icon(g, 'spring', 48, 84, 32, '#4a5a68', '#8a9aa8'); icon(g, 'spring', 112, 84, 32, '#a8622a', '#d89a5a'); text(g, 'CLOCKWORK SPRINGS', W / 2, H - 21, W - 10, 17, '#ffe9b0'); text(g, 'opens fast', W / 2, H - 8, W - 10, 11, '#c8e0e8', { w: 600 }); };
LABELS.dust_fluff = (g, W, H) => { g.fillStyle = '#b8a4cc'; g.fillRect(0, 0, W, H); PATTERN.dots(g, W, H, '#c8b6da'); g.fillStyle = '#5c4676'; g.fillRect(0, H - 48, W, 48); O(g, W / 2, 62, 56, 50, '#fff4e4'); icon(g, 'bunny', W / 2, 60, 42, '#b4a6c0', '#9a8cac'); text(g, 'DUST BUNNY', W / 2, H - 30, W - 10, 27, '#fff4e4', { stroke: '#2c1e3c', sw: 5 }); text(g, 'adopted, not swept', W / 2, H - 10, W - 10, 13, '#e8dcf4', { w: 600 }); };

const wood = (g, W, H, c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { g.strokeStyle = i % 3 ? 'rgba(0,0,0,.13)' : 'rgba(255,230,180,.10)'; g.lineWidth = 1 + (i % 4); const y = (i * 37.7) % H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + 5, W * 0.6, y - 5, W, y + 2); g.stroke(); } };
const paper = (g, W, H, c, edge = 'rgba(80,45,15,.35)') => { g.fillStyle = c; g.fillRect(0, 0, W, H); const q = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, edge); g.fillStyle = q; g.fillRect(0, 0, W, H); };
const chalk = (g, W, H, f) => { wood(g, W, H, '#6a4326'); g.fillStyle = '#23262a'; g.fillRect(9, 9, W - 18, H - 18); for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(230,235,230,.05)'; g.lineWidth = 9; g.beginPath(); g.moveTo(12, (i * 29) % H); g.lineTo(W - 12, (i * 29 + 24) % H); g.stroke(); } f(g, W, H); };
const SIGNS = {
  sign_shelf(g, W, H) { wood(g, W, H, '#f0dcae'); g.strokeStyle = '#7a2a1c'; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12); text(g, 'FRESH FROM THE DUNGEON', W / 2, H / 2 + 2, W - 120, 36, '#8a2a1c', { font: SERIF, w: 900 }); icon(g, 'skull', 42, H / 2, 19, '#8a2a1c', '#f0dcae', '#f0dcae'); icon(g, 'skull', W - 42, H / 2, 19, '#8a2a1c', '#f0dcae', '#f0dcae'); },
  sign_fridge(g, W, H) { g.fillStyle = '#0f3a44'; g.fillRect(0, 0, W, H); g.shadowColor = '#7ff4ff'; g.shadowBlur = 12; text(g, 'KEEP SHUT', W / 2, 24, W - 24, 34, '#d8fcff', { w: 800 }); g.shadowBlur = 5; text(g, 'it gets out', W / 2, 50, W - 24, 18, '#8fe8f0', { w: 600 }); g.shadowBlur = 0; },
  sign_rack(g, W, H) { wood(g, W, H, '#3a2430'); g.strokeStyle = '#e8c060'; g.lineWidth = 5; g.strokeRect(9, 9, W - 18, H - 18); text(g, 'WORN ONCE', W / 2, 50, W - 40, 44, '#ffdc80', { font: SERIF, w: 900 }); text(g, 'previous owner no longer needs it', W / 2, 90, W - 36, 18, '#e8c8a0', { w: 600 }); },
  sign_bin(g, W, H) { chalk(g, W, H, () => { text(g, 'DUG UP', W / 2 - 30, 46, 160, 40, '#f4f2e4', { font: HAND }); text(g, 'today', W / 2 - 10, 84, 140, 32, '#ffd870', { font: HAND }); icon(g, 'shroom', W - 48, 66, 26, '#ff9080', '#f4f2e4'); }); },
  sign_endcap(g, W, H) { g.fillStyle = '#c8301f'; g.fillRect(0, 0, W, H); PATTERN.rays(g, W, H, '#d8432c'); text(g, 'DEALS', W / 2, 50, W - 20, 62, '#ffe45a', { stroke: '#5a0f0a', sw: 9 }); text(g, 'to die for', W / 2, 100, W - 20, 28, '#fff4d0', { font: HAND }); },
  sign_mouse(g, W, H) { paper(g, W, H, '#f0dfae'); text(g, 'MOUSE', W / 2, 40, W - 20, 50, '#7a2a1c', { font: SERIF, w: 900 }); text(g, 'ENTRANCE', W / 2, 90, W - 20, 42, '#7a2a1c', { font: SERIF, w: 900 }); },
  sign_tips(g, W, H) { paper(g, W, H, '#fff0c0'); text(g, 'TIPS', W / 2, 42, W - 20, 56, '#2a5a3a', { font: HAND }); text(g, '1. do not go in the cellar', W / 2, 96, W - 20, 20, '#3a2416', { font: HAND, w: 600 }); },
  sign_bank(g, W, H) { g.fillStyle = '#c89a3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#e8c468'; g.fillRect(8, 8, W - 16, H - 16); g.strokeStyle = '#6a4410'; g.lineWidth = 4; g.strokeRect(14, 14, W - 28, H - 28); text(g, 'FIRST BANK', W / 2, 46, W - 44, 40, '#5a3408', { font: SERIF, w: 900 }); text(g, 'OF YOUR BEDROOM', W / 2, 86, W - 44, 25, '#5a3408', { font: SERIF, w: 800 }); },
  sign_cart(g, W, H) { g.fillStyle = '#b8281c'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff4d8'; g.fillRect(8, 8, W - 16, H - 16); text(g, 'SQUEAKS LEFT', W / 2, 44, W - 30, 38, '#b8281c'); text(g, 'return dead or alive', W / 2, 88, W - 30, 24, '#4a2a18', { w: 600 }); },
  sign_lane(g, W, H) { g.fillStyle = '#ffeec0'; g.fillRect(0, 0, W, H); text(g, '1', W / 2, 52, 100, 96, '#a82a1c', { font: SERIF, w: 900 }); text(g, '13 ITEMS OR FEWER', W / 2, 110, W - 16, 22, '#3a2416'); },
  till_screen(g, W, H) { g.fillStyle = '#07180c'; g.fillRect(0, 0, W, H); g.shadowColor = '#7dff6a'; g.shadowBlur = 10; text(g, 'YOU OWE', W / 2, 34, W - 20, 30, '#8dff7a'); text(g, '6.66', W / 2, 84, W - 20, 74, '#b8ffa8'); g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.5); },
  receipt(g, W, H) { g.fillStyle = '#f8f4e8'; g.fillRect(0, 0, W, H); g.fillStyle = '#4a4454'; for (let y = 10; y < H - 6; y += 11) { g.fillRect(6, y, 14 + (y * 7) % 22, 3); g.fillRect(W - 18, y, 12, 3); } g.fillStyle = '#b8342a'; g.fillRect(6, H - 40, W - 12, 5); },
  clock_face(g, W, H) { O(g, W / 2, H / 2, W / 2, H / 2, '#4a2f1d'); O(g, W / 2, H / 2, W * 0.45, H * 0.45, '#f6e8c4'); const N = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', '13']; N.forEach((s, i) => { const a = i * Math.PI / 6 - Math.PI / 2; text(g, s, W / 2 + Math.cos(a) * W * 0.35, H / 2 + Math.sin(a) * H * 0.35, 30, 18, i === 11 ? '#c02a1c' : '#3a2416', { font: SERIF, w: 900 }); }); text(g, 'OVERTIME', W / 2, H * 0.66, 60, 11, '#8a5a30', { font: SERIF }); },
  menu_board(g, W, H) { chalk(g, W, H, () => { text(g, "TODAY'S", W / 2, 30, 130, 20, '#ffd870', { font: HAND }); [['wings', '2 / 5g'], ['jelly', '12g'], ['teeth', '60g'], ['advice', 'free']].forEach(([a, b], i) => { g.font = `600 17px ${HAND}`; g.fillStyle = '#f0eee0'; g.textAlign = 'left'; g.fillText(a, 20, 58 + i * 24); g.textAlign = 'right'; g.fillText(b, W - 18, 58 + i * 24); }); }); },
  poster_a(g, W, H) { paper(g, W, H, '#e8cf94'); text(g, 'WANTED', W / 2, 26, W - 16, 38, '#4a2414', { font: SERIF, w: 900 }); g.fillStyle = '#c8a868'; g.fillRect(24, 48, W - 48, 92); icon(g, 'jelly', W / 2, 96, 40, '#5f8a3a', '#fff'); text(g, 'FOR SHOPLIFTING', W / 2, 156, W - 14, 18, '#4a2414'); text(g, '500g', W / 2, 184, W - 20, 36, '#a82a1c', { font: SERIF, w: 900 }); },
  poster_b(g, W, H) { g.fillStyle = '#1f3a5a'; g.fillRect(0, 0, W, H); PATTERN.rays(g, W, H, '#2a4a6e'); icon(g, 'bat', W / 2, 74, 54, '#f0b040', '#c02a1c'); text(g, 'NIGHT SHIFT', W / 2, 138, W - 12, 32, '#ffe0a0', { stroke: '#0c1826', sw: 5 }); text(g, 'wings with character', W / 2, 166, W - 12, 17, '#c8dcf0', { w: 600 }); text(g, '2 for 5g', W / 2, 190, W - 12, 24, '#ffb0a0', { font: HAND }); },
  poster_c(g, W, H) { paper(g, W, H, '#f4e4c0'); g.fillStyle = '#a82a1c'; g.fillRect(0, 0, W, 48); text(g, 'NOTICE', W / 2, 26, W - 20, 36, '#fff0d0', { font: SERIF, w: 900 }); ['NO REFUNDS', 'NO RETURNS', 'NO REVENANTS'].forEach((s, i) => text(g, s, W / 2, 80 + i * 32, W - 16, 24, '#4a2414')); text(g, 'the management', W / 2, 182, W - 20, 16, '#7a4a2a', { font: HAND, w: 600 }); },
  poster_d(g, W, H) { g.fillStyle = '#3f8a4a'; g.fillRect(0, 0, W, H); PATTERN.stripe(g, W, H, '#4a9a56'); O(g, W / 2, 92, 62, 58, '#fff0c0'); icon(g, 'pepper', W / 2, 92, 42, '#d22a1c', '#3f8a30'); text(g, 'EAT YOUR', W / 2, 24, W - 14, 26, '#fff8e0', { stroke: '#143a1c', sw: 5 }); text(g, 'VEGETABLES', W / 2, 168, W - 12, 28, '#fff8e0', { stroke: '#143a1c', sw: 5 }); text(g, 'before they eat you', W / 2, 192, W - 12, 15, '#d8f0c0', { w: 600 }); },
};

// ---- the sheet
let sheet = null, canvas = null;
function paintSheet() {
  const g = canvas.getContext('2d');
  g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, canvas.width, canvas.height);
  for (const [name, [x, y, w, h]] of Object.entries(SHEET.cells)) {
    const L = LABELS[name] || SIGNS[name]; if (!L) continue;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y);
    if (typeof L === 'function') L(g, w, h); else (w > h ? wide : tall)(g, w, h, L);
    g.restore();
  }
}
export function labelSheet() {
  if (sheet) return sheet;
  canvas = document.createElement('canvas'); [canvas.width, canvas.height] = SHEET.size;
  paintSheet();
  sheet = new THREE.CanvasTexture(canvas); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8; sheet.flipY = false;
  // the game's fonts may still be on their way: paint again when they are here
  document.fonts?.load && Promise.all([`800 20px "Barlow Condensed"`, `900 20px "Cinzel"`].map(f => document.fonts.load(f))).then(() => { paintSheet(); sheet.needsUpdate = true; }).catch(() => {});
  return sheet;
}
/** A plane's geometry showing one cell of the sheet (posters, signs). */
export function labelPlane(cell, w, h) {
  const g = new THREE.PlaneGeometry(w, h), [x, y, cw, ch] = SHEET.cells[cell], [S, T] = SHEET.size, uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, (x + 1 + uv.getX(i) * (cw - 2)) / S, (y + 1 + (1 - uv.getY(i)) * (ch - 2)) / T);
  return g;
}
let flat = null;
export const labelMaterial = () => flat || (flat = new THREE.MeshStandardMaterial({ map: labelSheet(), roughness: 0.85, name: 'label' }));
export function dress(scene) {
  scene?.traverse(o => {
    if (!o.isMesh || o.material.name !== 'label' || o.material.map) return;
    o.material.map = labelSheet(); o.material.needsUpdate = true;
  });
  return scene;
}
export const dressAll = names => preload(names).then(rs => { for (const r of rs) if (r.ok) dress(r.scene); return rs; });
