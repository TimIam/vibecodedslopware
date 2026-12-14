// Fine ground detail follows the same height field as the painted tiles.
// Build the placement list just once, keeping the landing edges clear.
import { hash2 } from './pix.js';
import { FACE_FRONT, FACE_BACK } from './tiles.js';
import { artFrame, blit } from './sprites.js';
import { W, H } from './world.js';

const palettes = {
  hallo: ['#3c3e24', '#859137', '#e8b855'],
  july: ['#244c32', '#569633', '#c3de66'],
  pat: ['#105438', '#30a454', '#8fe869'],
  easter: ['#418746', '#86c84b', '#e6f97a'],
  val: ['#274d38', '#58925a', '#ff8e96'],
  thanks: ['#774220', '#cb7125', '#ffe061'],
  xmas: ['#708cb7', '#cbe3ff', '#fff']
};

export function groundDetails(g) {
  const [world, place] = g.def.theme.split('_');
  if (!palettes[world]) return [];
  const items = [], plants = [], heights = g.map.H;
  const inside = place !== 'out', snow = world === 'xmas';
  const seed = [...g.def.id].reduce((n, c) => n + c.charCodeAt(0), 0);
  const spacing = inside ? 157 : 97;
  for (let i = 0; i * spacing < heights.length; i++) {
    const x = Math.floor((i + 0.62 + hash2(i, seed) * 0.39) * spacing), y = heights[x];
    if (x < 20 || x >= heights.length-20 || !Number.isFinite(y) || Math.abs(heights[x - 20] - y) > 4 || Math.abs(heights[x + 20] - y) > 4) continue;
    const variant = inside ? 2 : plants.length % 2;
    plants.push({ x, y: y - FACE_BACK + 3, variant, world, mirror: hash2(i, 2, seed) < 0.5 });
  }
  if (inside) return plants;
  // Use small reusable stamps instead of thousands of path draws each frame.
  const tufts = Array.from({length: 12}, (_, i) => {
    const c = document.createElement('canvas');
    c.width = 60; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.scale(4, 4); ctx.translate(7, 8);
    const [shade, mid, light] = palettes[world];
    const back = i < 6;
    const grad = ctx.createLinearGradient(0, -5, 0, 2);
    grad.addColorStop(0, light); grad.addColorStop(0.54, mid); grad.addColorStop(1, shade);
    for (let j = 0; j < 13; j++) {
      const x = j * 0.57 - 3.6, r = hash2(i, j, 21);
      const h = (back ? 6 : 2.7) * (0.26 + r);
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (snow) ctx.ellipse(x, 0, 2.8, h * 0.36, 0, 0, Math.PI * 2);
      else {
        ctx.moveTo(x - 0.92, 1.7);
        ctx.quadraticCurveTo(x, -h * 0.6, x + (hash2(j, i) - 0.5) * 5, -h);
        ctx.quadraticCurveTo(x + 0.6, -h * 0.49, x + 0.92, 1.7);
      }
      ctx.fill();
    }
    if (!back && i % 3 === 1) {
      const h = i + 1;
      if (snow) {
        ctx.fillStyle = '#b6e2fa';
        ctx.beginPath(); ctx.moveTo(-1.4, 0); ctx.lineTo(0, h); ctx.lineTo(1.4, 0); ctx.fill();
      } else {
        ctx.strokeStyle = shade; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-2, h / 2, 1, h); ctx.stroke();
        for (let j = 0; j < h; j += 1.35) {
          const side = Math.floor(j / 1.35) % 2 ? 1 : -1;
          ctx.fillStyle = j < 3 ? mid : shade;
          ctx.beginPath(); ctx.ellipse(side * 1.25, j + 2, 0.96, 2.1, -side * 0.85, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    return c;
  });
  for (let x = 5; x < heights.length - 5; x += 5) {
    const y = heights[x];
    if (!Number.isFinite(y) || Math.abs(heights[x - 5] - y) > 6 || Math.abs(heights[x + 5] - y) > 6) continue;
    items.push({x, y:y-FACE_BACK+1, stamp: tufts[Math.floor(hash2(x, 6, seed)*6)]});
    if (snow || hash2(x, 1, seed) > 0.39)
      items.push({x, y:y+FACE_FRONT-1, stamp: tufts[6+Math.floor(hash2(x, 4, seed)*6)]});
  }
  return items.concat(plants);
}

export function paintDetails(ctx, items, cx, cy) {
  for (const d of items) {
    if (d.x < cx-24 || d.x > cx+W+24 || d.y < cy-18 || d.y > cy+H+32) continue;
    if (d.stamp) {
      ctx.drawImage(d.stamp, d.x-7, d.y-8, 15, 24);
      continue;
    }
    const sprite = artFrame('scenery', d.world, d.variant);
    if (!sprite) continue;
    ctx.save();
    ctx.translate(d.x,d.y);
    if (d.mirror) ctx.scale(-1,1);
    ctx.fillStyle = 'rgba(19,8,36,.38)';
    ctx.beginPath(); ctx.ellipse(0,0,18,2.1,0,0,Math.PI*2); ctx.fill();
    ctx.globalAlpha = 0.94;
    blit(ctx, sprite, -24, -31);
    ctx.restore();
  }
}
