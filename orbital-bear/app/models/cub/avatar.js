// The layered cartoon. A stack of separate pieces, each moved on its own:
//   glass back > suit > head > muzzle > eyes > brows > mouth > shades > visor > glass > collar front
// Suit and blank head are painted (art/). Everything on the face is drawn here, so it can take any
// shape the streamer's face asks for. Pieces nearer the nose slide further on a turn, which is what
// makes a flat drawing read as round.
import { through, mixCrown } from '../../core/santa.js';
const ART = new URL('./art/', import.meta.url).href, W = 1280, H = 1160;
const RIG = {
  body: { x: 0, y: 500 },                               // where the body art sits on the stage
  collar: { x: 640, y: 340, rx: 240, ry: 40 },          // collar opening, in body art pixels
  head: { scale: 0.825, x: 113.6, y: 311 },             // head art placement on the stage
  neck: { x: 640, y: 850 },                             // stage point the head tilts around
  // everything below is in head art pixels
  eyeL: { x: 493, y: 328 }, eyeR: { x: 780, y: 328 }, eye: { rx: 62, ry: 70 },
  browY: 222, mouth: { x: 637, y: 480 }, muzzle: { x: 637, y: 520, rx: 235, ry: 175 }, nose: { x: 637, y: 417, rx: 112, ry: 86 },
  dome: { x: 640, y: 590, r: 405 },                     // helmet bubble, on the stage
};
const INK = '#2a180e', BROW = '#5b3517', IRIS = '#4a2a14', MOUTH = '#5a1a22', TONGUE = '#f2798c';

const load = async (f) => {
  const r = await fetch(ART + f); if (!r.ok) throw new Error('missing art: ' + f);
  const i = await createImageBitmap(await r.blob()), c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
  c.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0); return c;
};
// fit the drawing to any canvas, standing on the bottom edge
function view(frame, w, h, hats) {
  if (frame === 2) { const k = (hats ? Math.min : Math.max)(w / 1000, h / 1000) * 0.98; return { k, x: w / 2 - 640 * k, y: h / 2 - 620 * k }; }
  const k = Math.min(w / 1260, h / (frame === 0 ? 1160 : 1010)); return { k, x: w / 2 - 640 * k, y: h - H * k };
}

export async function create(canvas) {
  const ctx = canvas.getContext('2d'); let cur, headAt = null, bodyAt = null;
  const [body, head] = await Promise.all([load('body.webp'), load('head.webp')]);

  // fur colour for the eyelids, read off the forehead
  const fp = head.getContext('2d').getImageData(637, 190, 1, 1).data;
  const FUR = `rgb(${fp[0]},${fp[1]},${fp[2]})`;

  // muzzle layer: lift the tan muzzle and the nose off the head (the art is flat colour, so they
  // separate cleanly by colour), and paint plain fur where they were so nothing shows through underneath
  const muzzle = document.createElement('canvas'); muzzle.width = head.width; muzzle.height = head.height;
  {
    const hg = head.getContext('2d'), m = RIG.muzzle, n = RIG.nose;
    const x0 = Math.floor(m.x - m.rx), y0 = Math.floor(n.y - n.ry), w = Math.ceil(m.rx * 2), h = Math.ceil(m.y + m.ry - y0);
    const src = hg.getImageData(x0, y0, w, h), cut = new ImageData(w, h), s = src.data, c = cut.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, px = x0 + x, py = y0 + y;
      const inNose = ((px - n.x) / n.rx) ** 2 + ((py - n.y) / n.ry) ** 2 < 1;
      const inMuzzle = ((px - m.x) / m.rx) ** 2 + ((py - m.y) / m.ry) ** 2 < 1;
      const tan = s[i + 1] > 165, dark = s[i] < 120;
      if (s[i + 3] > 200 && ((inMuzzle && tan) || (inNose && (dark || tan)))) {
        c[i] = s[i]; c[i + 1] = s[i + 1]; c[i + 2] = s[i + 2]; c[i + 3] = 255;
        s[i] = fp[0]; s[i + 1] = fp[1]; s[i + 2] = fp[2];
      }
    }
    // the blend pixels on the muzzle rim are neither colour; fur over a slightly grown copy of the cut hides them
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(cut, 0, 0);
    hg.putImageData(src, x0, y0);
    const grow = document.createElement('canvas'); grow.width = w; grow.height = h;
    const gg = grow.getContext('2d');
    for (let k = 0; k < 12; k++) gg.drawImage(tmp, Math.cos(k * Math.PI / 6) * 4, Math.sin(k * Math.PI / 6) * 4);
    gg.globalCompositeOperation = 'source-in'; gg.fillStyle = FUR; gg.fillRect(0, 0, w, h);
    hg.drawImage(grow, x0, y0);
    const mg = muzzle.getContext('2d');
    mg.drawImage(grow, x0, y0); // keeps a fur-coloured hairline under the muzzle edge instead of a hard jag
    mg.globalCompositeOperation = 'source-over'; mg.drawImage(tmp, x0, y0);
  }

  function eye(e, blink, squash) {
    const { rx, ry } = RIG.eye;
    ctx.save();
    ctx.translate(e.x, e.y); ctx.scale(squash, 1);
    const shape = () => { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); };
    if (blink > 0.88) {
      // shut: a happy arc when smiling, a flat lash line otherwise
      ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = 'round';
      const bend = cur.smile > 0.45 ? -26 : 14;
      ctx.beginPath(); ctx.moveTo(-rx * 0.9, 6); ctx.quadraticCurveTo(0, 6 + bend, rx * 0.9, 6); ctx.stroke();
      ctx.restore(); return;
    }
    shape(); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.save(); shape(); ctx.clip();
    const gx = cur.gazeX * 17 + cur.yaw * 10, gy = cur.gazeY * 15 + cur.pitch * 8;
    ctx.fillStyle = IRIS; ctx.beginPath(); ctx.ellipse(gx, gy + 4, 38, 43, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#120a06'; ctx.beginPath(); ctx.ellipse(gx, gy + 6, 24, 28, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    if (cur.sparkle > 0.5) {
      for (const [sx, sy, sr] of [[-12, -14, 15], [14, 16, 8], [16, -18, 5]]) star(gx + sx, gy + sy, sr);
    } else {
      ctx.beginPath(); ctx.ellipse(gx - 12, gy - 14, 11, 13, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(gx + 13, gy + 17, 5, 0, 7); ctx.fill();
    }
    // lids: the top one comes down with the blink, the bottom one rides up with a smile
    const top = -ry + blink * ry * 2, low = ry - cur.smile * ry * 0.55 * (1 - blink);
    ctx.fillStyle = FUR;
    ctx.beginPath(); ctx.rect(-rx - 4, -ry - 4, rx * 2 + 8, top + ry + 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-rx - 4, ry + 4); ctx.lineTo(-rx - 4, low + 10); ctx.quadraticCurveTo(0, low - 16, rx + 4, low + 10); ctx.lineTo(rx + 4, ry + 4); ctx.fill();
    const mad = Math.max(0, -cur.brow - 0.15);
    if (mad > 0 && blink < 0.5) { const inr = -Math.sign(e.x - 637), cutY = -ry + mad * 62; ctx.beginPath(); ctx.moveTo(-inr * (rx + 6), -ry - 6); ctx.lineTo(inr * (rx + 6), -ry - 6); ctx.lineTo(inr * (rx + 6), cutY); ctx.lineTo(-inr * (rx + 6), -ry + mad * 8); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(inr * (rx + 6), cutY); ctx.lineTo(-inr * (rx + 6), -ry + mad * 8); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 7;
    if (blink > 0.04) { ctx.beginPath(); ctx.moveTo(-rx, top); ctx.lineTo(rx, top); ctx.stroke(); }
    if (cur.smile > 0.3) { ctx.beginPath(); ctx.moveTo(-rx, low + 10); ctx.quadraticCurveTo(0, low - 16, rx, low + 10); ctx.stroke(); }
    ctx.restore();
    shape(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
    ctx.restore();
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.38 : r; ctx.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  function brow(e, dir) {
    // dir: -1 for the eye on screen left, 1 for the right. brow > 0 lifts, brow < 0 scowls.
    const up = Math.max(0, cur.brow), down = Math.max(0, -cur.brow);
    const y = RIG.browY - up * 30 + down * 34 - cur.frown * (1 - down) * 6;
    const inner = down * 40 - up * 4 - cur.frown * (1 - down) * 26, outer = -down * 12 + up * 4 + cur.frown * (1 - down) * 14;
    ctx.strokeStyle = BROW; ctx.lineWidth = 19 + down * 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.x - dir * 46, y + inner);
    ctx.quadraticCurveTo(e.x, y - 16 + (inner + outer) / 2, e.x + dir * 48, y + 8 + outer);
    ctx.stroke();
  }
  function mouth() {
    const m = RIG.mouth, open = cur.mouth, smile = cur.smile - cur.frown * 1.1, puck = cur.pucker;
    const w = 108 * (1 + 0.16 * smile - 0.45 * puck) * (1 - 0.22 * open * (1 - smile));
    const my = m.y + 24, cy = my - 4 - 22 * smile + 10 * puck, sag = 30 + 10 * smile;
    const lip = (g = ctx) => {
      g.moveTo(m.x - w, cy);
      g.quadraticCurveTo(m.x - w * 0.5, my + sag, m.x, my);
      g.quadraticCurveTo(m.x + w * 0.5, my + sag, m.x + w, cy);
    };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 8;
    if (open > 0.04) {
      const d = 18 + open * 105;
      const gape = new Path2D(); lip(gape);
      gape.bezierCurveTo(m.x + w * 0.95, my + d * 1.25, m.x - w * 0.95, my + d * 1.25, m.x - w, cy);
      gape.closePath();
      ctx.fillStyle = MOUTH; ctx.fill(gape);
      ctx.save(); ctx.clip(gape);
      if (cur.reaction === 'angry' && cur.mix > 0.5) { ctx.fillStyle = '#fff'; ctx.fillRect(m.x - w, my - 40, w * 2, 58); }
      ctx.fillStyle = TONGUE; ctx.beginPath(); ctx.ellipse(m.x, my + d * 1.02, w * 0.58, d * 0.42, 0, 0, 7); ctx.fill();
      ctx.restore();
      ctx.stroke(gape);
    }
    ctx.beginPath(); lip(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(m.x, m.y - 4); ctx.lineTo(m.x, my); ctx.stroke();
  }
  function shades(ex, ey) {
    const a = cur.shades; if (a < 0.02) return;
    ctx.save(); ctx.translate(ex, ey - (1 - a) * 420); ctx.globalAlpha = Math.min(1, a * 3);
    const y = RIG.eyeL.y + 4, l = RIG.eyeL.x, r = RIG.eyeR.x;
    ctx.fillStyle = '#15171c'; ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.lineJoin = 'round';
    for (const cx of [l, r]) { ctx.beginPath(); ctx.roundRect(cx - 104, y - 80, 208, 166, [30, 30, 76, 76]); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(l + 102, y - 46); ctx.quadraticCurveTo((l + r) / 2, y - 70, r - 102, y - 46); ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    for (const cx of [l, r]) { ctx.beginPath(); ctx.moveTo(cx - 66, y - 4); ctx.lineTo(cx - 22, y - 52); ctx.stroke(); }
    ctx.restore();
  }
  function domeBack(a) {
    const d = RIG.dome;
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(150,195,235,0.16)'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
    ctx.restore();
  }
  function domeFront(a) {
    const d = RIG.dome;
    ctx.save(); ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(d.x, d.y, d.r * 0.7, d.x, d.y, d.r);
    g.addColorStop(0, 'rgba(210,235,255,0)'); g.addColorStop(1, 'rgba(210,235,255,0.42)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1b2a44'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineCap = 'round';
    ctx.lineWidth = 22; ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 44, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
    ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 44, Math.PI * 1.41, Math.PI * 1.46); ctx.stroke();
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(255,255,255,.6)';
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 36, Math.PI * 0.12, Math.PI * 0.22); ctx.stroke();
    ctx.restore();
  }

  function visor(a) { // the gold sun visor drops over his face when he is away
    const d = RIG.dome, y = d.y - d.r + 2 * d.r * a;
    ctx.save(); ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 6, 0, 7); ctx.clip();
    const g = ctx.createLinearGradient(d.x - d.r * 0.5, d.y - d.r, d.x + d.r * 0.5, d.y + d.r);
    g.addColorStop(0, '#ffd75e'); g.addColorStop(0.45, '#f0a92c'); g.addColorStop(1, '#a35a10');
    ctx.fillStyle = g; ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, y - d.y + d.r);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.moveTo(d.x - 330, d.y + 60); ctx.lineTo(d.x + 40, d.y - 420); ctx.lineTo(d.x + 160, d.y - 420); ctx.lineTo(d.x - 270, d.y + 140); ctx.clip(); ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, y - d.y + d.r);
    ctx.restore(); ctx.save(); ctx.globalAlpha = Math.max(0, a * 3 - 2); ctx.fillStyle = '#5a2c08'; ctx.font = '900 190px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('AFK', d.x, d.y + 10 + 6 * Math.sin(cur.t * 1.3)); ctx.restore();
  }
  function render(p, w, h) {
    cur = p;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    const v = view(cur.frame, w, h, cur.santa); ctx.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    // whole figure: zoom and breathe from the bottom edge, lean about a point under the frame
    const breathe = 1 + 0.006 * cur.breath + cur.body.bob + cur.squash;
    ctx.translate(W / 2, H); ctx.scale(1.02 * cur.body.zoom * (1 - 0.45 * cur.squash), 1.02 * cur.body.zoom * breathe); ctx.translate(-W / 2, -H);
    ctx.translate(W / 2, H + 300); ctx.rotate(cur.body.roll); ctx.translate(-W / 2, -(H + 300));
    const lean = (cur.body.x + cur.shake) * 700;
    ctx.transform(1, 0, -lean / 900, 1, lean * (H / 900), 0); // lean: shoulders travel, the bottom edge stays put

    const glass = Math.max(cur.helmet, cur.afk), k = 1 - 0.3 * glass; // the bubble leaves his ears less room
    bodyAt = ctx.getTransform(); if (glass > 0.01) domeBack(glass);
    ctx.drawImage(body, RIG.body.x, RIG.body.y);

    // head group
    const yaw = cur.yaw * k, pitch = cur.pitch * k;
    ctx.save();
    ctx.translate(RIG.neck.x, RIG.neck.y); ctx.rotate(cur.roll * k); ctx.scale(1 + cur.pop, 1 + cur.pop); ctx.translate(-RIG.neck.x, -RIG.neck.y);
    ctx.translate(yaw * 46, pitch * 34);
    ctx.translate(RIG.head.x, RIG.head.y); ctx.scale(RIG.head.scale, RIG.head.scale);
    ctx.translate(637, 0); ctx.scale(1 - 0.07 * Math.abs(yaw), 1 - 0.04 * Math.abs(pitch)); ctx.translate(-637, 0);
    headAt = ctx.getTransform(); ctx.drawImage(head, 0, 0);
    const ex = yaw * 52, ey = pitch * 40, mx = yaw * 84, my = pitch * 62;
    ctx.drawImage(muzzle, mx, my);
    ctx.save(); ctx.translate(ex, ey);
    eye(RIG.eyeL, cur.blinkL, 1 - 0.28 * Math.max(0, -yaw));
    eye(RIG.eyeR, cur.blinkR, 1 - 0.28 * Math.max(0, yaw));
    ctx.translate(yaw * 6, pitch * 6);
    brow(RIG.eyeL, -1); brow(RIG.eyeR, 1);
    ctx.restore();
    ctx.save(); ctx.translate(mx, my); mouth(); ctx.restore();
    shades(ex * 1.1, ey * 1.1);
    ctx.restore();

    if (cur.afk > 0.01) visor(cur.afk);
    if (glass > 0.01) domeFront(glass);
    // front of the collar goes back on top, so the neck sits inside the suit
    const c = RIG.collar, by = RIG.body.y;
    ctx.save();
    ctx.beginPath(); ctx.rect(-400, by + c.y, W + 800, H);
    ctx.ellipse(RIG.body.x + c.x, by + c.y, c.rx, c.ry, 0, 0, Math.PI);
    ctx.clip('evenodd');
    ctx.drawImage(body, RIG.body.x, RIG.body.y);
    ctx.restore();
  }
  return { render, anchor(p, w, h) { const v = view(p.frame, w, h, p.santa); return { x: (v.x + (640 + p.body.x * 420 + p.yaw * 46) * v.k) / w, y: (v.y + 640 * v.k) / h, r: 330 * v.k / h }; },
    crown(p) { if (!headAt) return null; const d = RIG.dome, glass = Math.max(p.helmet, p.afk), k = 1 - 0.3 * glass; return { ...mixCrown(through(headAt, 637 + p.yaw * 20, 120, 215, { yaw: p.yaw * k, pitch: p.pitch * k }), through(bodyAt, d.x, d.y - d.r * 0.9, d.r * 0.44), glass), ink: INK }; } };
}
