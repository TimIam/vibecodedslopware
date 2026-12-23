// Aisle of the Damned: the map of a dungeon. It draws the cave from its fields (js/cave.js) on the minimap ring and on the
// map panel (M), and uncovers it as the hero walks: what he could see round the next bend, never through rock.
import { CELL, sample } from './cave.js';

const SEE = 17, K = 4, PW = 1480, PH = 900;      // metres seen along the way, pixels per metre of the drawing, size of the panel's canvas
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const INK = [38, 22, 10], PAPER = [226, 200, 150], DEEP = [46, 58, 78], SHALLOW = [92, 142, 150], ROCK = [96, 72, 48];

/** What has been seen of a floor, a bit per half metre. step(x, z) says whether there is anything new. No DOM: tools/cave.test.mjs walks it. */
export function caveFog(floor) {
  const { w, h, ox, oz, rock } = floor, seen = new Uint8Array(w * h), reach = Math.round(SEE / CELL), dist = new Uint16Array(w * h), mark = new Uint32Array(w * h); let n = 0, all = 0, lx = 1e9, lz = 1e9, turn = 0; for (let k = 0; k < rock.length; k++) if (rock[k] > 0) all++;
  return {
    seen, w, h, get part() { return n / all; }, at: (x, z) => !!seen[clamp(Math.round((z - oz) / CELL), 0, h - 1) * w + clamp(Math.round((x - ox) / CELL), 0, w - 1)],
    step(x, z) {
      if (Math.hypot(x - lx, z - lz) < 0.8) return false; lx = x; lz = z; turn++; let fresh = false; const s = clamp(Math.round((z - oz) / CELL), 1, h - 2) * w + clamp(Math.round((x - ox) / CELL), 1, w - 2), q = [s]; mark[s] = turn; dist[s] = 0;
      for (let i = 0; i < q.length; i++) { const k = q[i]; if (!seen[k]) { seen[k] = 1; fresh = true; if (rock[k] > 0) n++; } if (rock[k] < -0.9 || dist[k] >= reach) continue; for (const o of [1, -1, w, -w]) { const j = k + o; if (j > 0 && j < seen.length && mark[j] !== turn) { mark[j] = turn; dist[j] = dist[k] + 1; q.push(j); } } }
      return fresh;
    },
  };
}
// The whole cave in ink on brown paper, once per floor; then only its uncovered part is copied from it.
function paint(floor) {
  const W = Math.round((floor.w - 1) * CELL * K), H = Math.round((floor.h - 1) * CELL * K), art = sheet(W, H), c = art.getContext('2d'), im = c.createImageData(W, H), d = im.data, fluid = floor.surface && floor.surface.kind !== 'ice';
  for (let j = 0, i = 0; j < H; j++) for (let x0 = 0; x0 < W; x0++, i += 4) {
    const x = floor.ox + x0 / K, z = floor.oz + j / K, r = sample(floor, floor.rock, x, z); if (r < -1.1) continue;
    const p = sample(floor, floor.pit, x, z), grain = 1 + (((x0 * 73 ^ j * 151) & 15) / 15 - 0.5) * 0.05; let q, k = 1, a = 255;
    if (r < 0) { q = r > -0.42 ? INK : ROCK; a = 255 * clamp((1.1 + r) / 0.7, 0, 1); if (((x0 + j) % 7) < 2 && r < -0.42) k = 0.7; }
    else if (p < 0) { q = fluid && p > -1.6 ? SHALLOW : DEEP; k = clamp(1 + p * 0.1, 0.55, 1); if (p > -0.3) { q = INK; k = 1.3; } }
    else { q = PAPER; k = 0.74 + 0.26 * clamp(r / 1.8, 0, 1); if (floor.surface && sample(floor, floor.surf, x, z) > 0) q = [190, 206, 200]; }
    d[i] = q[0] * k * grain; d[i + 1] = q[1] * k * grain; d[i + 2] = q[2] * k * grain; d[i + 3] = a;
  }
  c.putImageData(im, 0, 0); c.save(); c.scale(K, K); c.translate(-floor.ox, -floor.oz);
  for (const b of floor.bridges) { const line = (s, w) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(...b.a); c.lineTo(...b.b); c.stroke(); }; line('#26160a', b.w + 0.7); line(b.kind === 'clear' ? '#bfe4ee' : '#c08a50', b.w); if (b.kind !== 'clear') { c.setLineDash([0.18, 0.75]); line('#6b4420', b.w); c.setLineDash([]); } }
  for (const p of floor.props || []) if (!p.over && p.r > 0.45) { c.fillStyle = '#7c5c3a'; c.beginPath(); c.arc(p.x, p.z, Math.min(p.r, 1.6) * 0.8, 0, 7); c.fill(); }
  c.restore(); return art;
}
export function caveMap() {
  let floor = null, fog, art, shown, mask, bits, view = null, live = 0; const M = {
    get fog() { return fog; },
    /** Every frame in a dungeon: walk the map open. */
    step(f, x, z) {
      if (f !== floor) { floor = f; fog = caveFog(f); art = null; view = null; } if (!art) { art = paint(f); shown = sheet(art.width, art.height); mask = sheet(f.w, f.h); bits = mask.getContext('2d').createImageData(f.w, f.h); }
      if (!fog.step(x, z) && live === floor) return; live = floor; for (let k = 0; k < fog.seen.length; k++) bits.data[k * 4 + 3] = fog.seen[k] * 255; mask.getContext('2d').putImageData(bits, 0, 0);
      const c = shown.getContext('2d'); c.globalCompositeOperation = 'copy'; c.imageSmoothingEnabled = true; c.drawImage(mask, -K / 4, -K / 4, f.w * CELL * K, f.h * CELL * K); c.globalCompositeOperation = 'source-in'; c.drawImage(art, 0, 0); c.globalCompositeOperation = 'source-over';
    },
    /** The part round (x, z) on the minimap ring: dirOf turns the world's axes to the screen's, scale is pixels per metre. */
    mini(cx, x, z, dirOf, scale, R) { if (!shown) return; const [ax, ay] = dirOf(1, 0), [bx, by] = dirOf(0, 1), s = scale / K, u = (x - floor.ox) * K, v = (z - floor.oz) * K; cx.save(); cx.beginPath(); cx.arc(0, 0, R - 1, 0, 7); cx.clip(); cx.globalAlpha = 0.86; cx.transform(ax * s, ay * s, bx * s, by * s, 0, 0); cx.drawImage(shown, -u, -v); cx.restore(); },
    /** The map panel. marks: { hero: { x, z, a }, portal, exit, boss, open, chests, quests: [{ x, z, done }], mates: [{ x, z, name }], foes } */
    render(el, marks) {
      let cv = el.querySelector('canvas'); if (!cv) { el.innerHTML = `<div class="local-chart"><canvas width="${PW}" height="${PH}" aria-label="Map of this dungeon, as far as you have walked it"></canvas><div class="mapctl"><button data-cv="in" aria-label="Zoom in">+</button><button data-cv="out" aria-label="Zoom out">−</button><button data-cv="all" class="mc-home" title="Show all you have found">All</button></div><div class="local-key cave-key"><span style="color:#fff">▲ You</span><span style="color:#ffe167">◆ Quest</span><span style="color:#ff9a5a">☠ Boss</span><span style="color:#8fe6ff">◯ Portal</span><span style="color:#8dffb4">● Group</span></div></div>`; cv = el.querySelector('canvas'); const again = () => M.render(el, el._marks);
        el.querySelectorAll('[data-cv]').forEach(b => b.onclick = () => { const v = b.dataset.cv; if (v === 'all') view = null; else M.zoom(v === 'in' ? 1.4 : 1 / 1.4); again(); });
        cv.onwheel = e => { e.preventDefault(); M.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); again(); }; cv.onpointerdown = e => { const s = { x: e.clientX, y: e.clientY }, q = PW / cv.getBoundingClientRect().width; cv.setPointerCapture(e.pointerId); M.zoom(1); cv.onpointermove = m => { view.x -= (m.clientX - s.x) * q / view.k; view.z -= (m.clientY - s.y) * q / view.k; s.x = m.clientX; s.y = m.clientY; again(); }; cv.onpointerup = cv.onpointercancel = () => cv.onpointermove = null; }; }
      el._marks = marks; if (!shown) return; const c = cv.getContext('2d'), v = view || M.whole(), P = (x, z) => [(x - v.x) * v.k + PW / 2, (z - v.z) * v.k + (PH - 40) / 2]; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#20160e'; c.fillRect(0, 0, PW, PH);
      c.strokeStyle = '#3a2a1a'; c.lineWidth = 1; for (let i = 0; i < 40; i++) { c.beginPath(); c.moveTo(i * 60 - 400, 0); c.lineTo(i * 60, PH); c.stroke(); }
      const [x0, y0] = P(floor.ox, floor.oz); c.shadowColor = '#000c'; c.shadowBlur = 16; c.drawImage(shown, x0, y0, shown.width / K * v.k, shown.height / K * v.k); c.shadowBlur = 0;
      const ink = (t, x, y, col, size = 24) => { c.font = `700 ${size}px "Trebuchet MS",sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#1a0f06'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }, disc = (x, y, r, col) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = '#1a0f06'; c.stroke(); };
      for (const o of marks.foes || []) if (fog.at(o.x, o.z)) { const p = P(o.x, o.z); disc(...p, 6, '#ff5a4a'); } for (const o of marks.chests || []) if (fog.at(o.x, o.z)) { const [x, y] = P(o.x, o.z); c.fillStyle = '#e0a040'; c.strokeStyle = '#1a0f06'; c.lineWidth = 3; c.fillRect(x - 9, y - 7, 18, 14); c.strokeRect(x - 9, y - 7, 18, 14); }
      if (marks.portal) { const [x, y] = P(...marks.portal); c.lineWidth = 9; c.strokeStyle = '#1a0f06'; c.beginPath(); c.arc(x, y, 13, 0, 7); c.stroke(); c.lineWidth = 5; c.strokeStyle = '#7fe2ff'; c.stroke(); ink('Way in', x, y + 40, '#a8eeff', 21); }
      if (marks.boss) { const seen = fog.at(...marks.boss), [x, y] = P(...marks.boss); if (seen) { disc(x, y, 19, marks.open ? '#6a5a48' : '#c23a1c'); ink('☠', x, y + 10, '#fff', 27); if (!marks.open) ink('Boss', x, y + 48, '#ffb27a', 21); } }
      if (marks.exit && (marks.open || fog.at(...marks.exit))) { const [x, y] = P(...marks.exit); c.fillStyle = marks.open ? '#ffd76a' : '#8a7a62'; c.strokeStyle = '#1a0f06'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 13, y + 13); c.lineTo(x - 13, y - 4); c.arc(x, y - 4, 13, Math.PI, 0); c.lineTo(x + 13, y + 13); c.closePath(); c.fill(); c.stroke(); ink(marks.open ? 'Way out' : 'Shut', x, y + 40, marks.open ? '#ffe9a0' : '#cbbb9c', 21); }
      for (const q of marks.quests || []) { const [x, y] = P(q.x, q.z); c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = q.done ? '#9ad07a' : '#ffe14a'; c.strokeStyle = '#1a0f06'; c.lineWidth = 3; c.fillRect(-11, -11, 22, 22); c.strokeRect(-11, -11, 22, 22); c.restore(); c.fillStyle = '#3a2200'; c.font = '700 20px sans-serif'; c.textAlign = 'center'; c.fillText(q.done ? '✓' : '!', x, y + 7); }
      for (const m of marks.mates || []) { const [x, y] = P(m.x, m.z); disc(x, y, 9, '#7dffb0'); ink(m.name || '', x, y - 16, '#c8ffdc', 19); }
      const h = marks.hero, [x, y] = P(h.x, h.z); c.save(); c.translate(x, y); c.rotate(h.a); c.beginPath(); c.moveTo(0, -20); c.lineTo(13, 14); c.lineTo(0, 7); c.lineTo(-13, 14); c.closePath(); c.fillStyle = '#fff'; c.strokeStyle = '#1a0f06'; c.lineWidth = 4; c.stroke(); c.fill(); c.restore();
    },
    whole() { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const { w, seen } = fog; for (let k = 0; k < seen.length; k++) if (seen[k]) { const i = k % w, j = (k / w) | 0; if (i < a) a = i; if (i > c) c = i; if (j < b) b = j; if (j > d) d = j; } const k = Math.min(PW / ((c - a) * CELL + 8), (PH - 40) / ((d - b) * CELL + 8), 22); return { x: floor.ox + (a + c) / 2 * CELL, z: floor.oz + (b + d) / 2 * CELL, k }; },
    zoom(f) { view ||= M.whole(); view.k = clamp(view.k * f, 4, 60); },
  }; return M;
}
