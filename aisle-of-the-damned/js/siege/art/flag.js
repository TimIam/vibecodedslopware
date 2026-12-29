// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// buildFlag(THREE, { flag, h }) -> { object, update(t), setFlag(flag), dispose() }; drawFlag(ctx, w, h, flag) for the 2D designer.
import { FLAG, DEFAULT_FLAG } from '../data.js';

const pick = (list, i, d) => (Number.isInteger(i) && i >= 0 && i < list.length ? i : d);
function parts(flag) {
  const f = flag || DEFAULT_FLAG;
  return {
    a: FLAG.colors[pick(FLAG.colors, f.a, DEFAULT_FLAG.a)],
    b: FLAG.colors[pick(FLAG.colors, f.b, DEFAULT_FLAG.b)],
    pattern: FLAG.patterns[pick(FLAG.patterns, f.pattern, 0)],
    emblem: FLAG.emblems[pick(FLAG.emblems, f.emblem, 0)],
  };
}

export function drawFlag(ctx, w, h, flag) {
  const { a, b, pattern, emblem } = parts(flag);
  const rect = (x, y, rw, rh) => ctx.fillRect(x, y, rw, rh);
  const poly = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
  const disc = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  ctx.save();
  ctx.fillStyle = a; rect(0, 0, w, h);
  ctx.fillStyle = b;
  if (pattern === 'halves') rect(w / 2, 0, w / 2, h);
  else if (pattern === 'stripes') { rect(0, h * 0.2, w, h * 0.2); rect(0, h * 0.6, w, h * 0.2); }
  else if (pattern === 'bars') { rect(w * 0.2, 0, w * 0.2, h); rect(w * 0.6, 0, w * 0.2, h); }
  else if (pattern === 'cross') { rect(w * 0.42, 0, w * 0.16, h); rect(0, h * 0.38, w, h * 0.24); }
  else if (pattern === 'diagonal') poly([[0, h], [w, 0], [w, h]]);
  else if (pattern === 'border') { const e = h * 0.12; rect(0, 0, w, e); rect(0, h - e, w, e); rect(0, 0, e, h); rect(w - e, 0, e, h); }
  else if (pattern === 'checks') for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) rect(i * w / 6, j * h / 4, w / 6, h / 4);

  if (emblem !== 'none') {
    // a disc of the first colour behind, so the emblem reads on any pattern; coordinates then run -1..1
    ctx.translate(w / 2, h / 2);
    const s = Math.min(w, h) * 0.34;
    ctx.scale(s, s);
    ctx.fillStyle = a; disc(0, 0, 1.15);
    const ink = a === b ? '#f2efe6' : b;
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.lineWidth = 0.18; ctx.lineCap = 'round';
    const line = (...pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
    const star = (n, r0, r1) => poly(Array.from({ length: n * 2 }, (_, i) => { const t = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r1 : r0; return [Math.cos(t) * r, Math.sin(t) * r]; }));
    if (emblem === 'cart') { poly([[-0.6, -0.4], [0.75, -0.4], [0.5, 0.25], [-0.4, 0.25]]); line([-0.85, -0.65], [-0.6, -0.55], [-0.35, 0.45], [0.55, 0.45]); disc(-0.25, 0.68, 0.14); disc(0.45, 0.68, 0.14); }
    else if (emblem === 'crown') poly([[-0.75, 0.5], [-0.8, -0.45], [-0.35, 0], [0, -0.7], [0.35, 0], [0.8, -0.45], [0.75, 0.5]]);
    else if (emblem === 'skull') { disc(0, -0.15, 0.62); rect(-0.32, 0.25, 0.64, 0.5); ctx.fillStyle = a; disc(-0.25, -0.1, 0.17); disc(0.25, -0.1, 0.17); rect(-0.13, 0.5, 0.07, 0.26); rect(0.06, 0.5, 0.07, 0.26); }
    else if (emblem === 'coin') { disc(0, 0, 0.75); ctx.fillStyle = a; disc(0, 0, 0.52); ctx.fillStyle = ink; rect(-0.1, -0.36, 0.2, 0.72); }
    else if (emblem === 'flame') { poly([[0, -0.85], [0.35, -0.25], [0.55, -0.4], [0.62, 0.3], [0.3, 0.75], [-0.3, 0.75], [-0.62, 0.3], [-0.4, -0.25], [-0.2, -0.05]]); ctx.fillStyle = a; poly([[0, 0], [0.25, 0.45], [0, 0.65], [-0.25, 0.45]]); }
    else if (emblem === 'leaf') { poly([[0, -0.85], [0.5, -0.4], [0.6, 0.1], [0, 0.6], [-0.6, 0.1], [-0.5, -0.4]]); line([0, 0.5], [0, 0.85]); ctx.strokeStyle = a; ctx.lineWidth = 0.09; line([0, -0.55], [0, 0.5]); }
    else if (emblem === 'snowflake') for (let i = 0; i < 6; i++) { line([0, 0], [0, -0.82]); line([-0.22, -0.72], [0, -0.5], [0.22, -0.72]); ctx.rotate(Math.PI / 3); }
    else if (emblem === 'star') star(5, 0.85, 0.36);
    else if (emblem === 'key') { disc(-0.45, 0, 0.36); rect(-0.2, -0.1, 1.0, 0.2); rect(0.4, 0, 0.14, 0.4); rect(0.66, 0, 0.14, 0.32); ctx.fillStyle = a; disc(-0.45, 0, 0.15); }
    else if (emblem === 'mushroom') { ctx.beginPath(); ctx.arc(0, 0, 0.78, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); rect(-0.22, 0, 0.44, 0.72); ctx.fillStyle = a; disc(-0.32, -0.34, 0.13); disc(0.22, -0.48, 0.11); }
    else if (emblem === 'fish') { poly([[-0.8, 0], [-0.3, -0.45], [0.3, -0.25], [0.85, -0.5], [0.7, 0], [0.85, 0.5], [0.3, 0.25], [-0.3, 0.45]]); ctx.fillStyle = a; disc(-0.45, -0.08, 0.09); }
  }
  ctx.restore();
}

export function buildFlag(THREE, { flag = DEFAULT_FLAG, h = 6 } = {}) {
  const object = new THREE.Group();
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, h, 6).translate(0, h / 2, 0);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x3b3026 });
  object.add(new THREE.Mesh(poleGeo, poleMat));
  const cw = h * 0.45, ch = h * 0.3, SX = 12;
  const clothGeo = new THREE.PlaneGeometry(cw, ch, SX, 3).translate(cw / 2, 0, 0);
  const rest = clothGeo.attributes.position.array.slice();
  const clothMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.position.set(0.08, h - ch / 2 - 0.1, 0);
  object.add(cloth);
  let canvas = null, tex = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = 192; canvas.height = 128;
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    clothMat.map = tex;
  }
  function setFlag(f) {
    if (!tex) { clothMat.color.set(parts(f).a); return; }
    drawFlag(canvas.getContext('2d'), canvas.width, canvas.height, f);
    tex.needsUpdate = true;
  }
  function update(t) {
    const p = clothGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = rest[i * 3], k = x / cw;
      p.setZ(i, Math.sin(x * 2.4 - t * 5) * 0.28 * k);
      p.setY(i, rest[i * 3 + 1] - k * k * 0.25 + Math.sin(x * 1.7 - t * 3.3) * 0.08 * k);
    }
    p.needsUpdate = true;
    clothGeo.computeVertexNormals();
  }
  setFlag(flag);
  update(0);
  return {
    object, update, setFlag,
    dispose() { poleGeo.dispose(); poleMat.dispose(); clothGeo.dispose(); clothMat.dispose(); if (tex) tex.dispose(); },
  };
}
