// The Endgame is We: the cutscenes. Each is a little anime episode made on the spot: wide shots are the real 3D scene
// with a film camera on it, close-ups are the two bosses' own models (each in its own player's graphics) cut into
// drawn panels, and the drawing (speed lines, screentone, what is in the air, the lettering) is in this page's style.
import * as mineBoss from '/the-endgame-is-3d/js/boss3d.js?orig';
import { cur, mine } from './partner.js';
import { flat } from './looks.js';
import { STORY } from './story.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), out3 = k => 1 - (1 - k) ** 3;
const H = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------------------------------------ the two of them

let twin = null;   // (when both players use one style, the partner's portrait needs a stage of its own)
export const loadTwin = () => import('/the-endgame-is-3d/js/boss3d.js?twin').then(m => { twin = m; }, () => {});
export const styleOf = (who, me) => who === me ? mine : cur.style || mine;
export function portrait(canvas, look, who, me, yaw, o) {
  const m = who === me ? mineBoss : cur.pack && cur.pack.boss !== mineBoss ? cur.pack.boss : twin;
  if (!m) return false;
  try { return m.bossPortrait(canvas, look, yaw, o) !== false; } catch (e) { console.warn('[we] portrait', e); return false; }
}

export function createAnime({ R, me, styleId, onLine }) {
  const F = flat(styleId), busts = [0, 1].map(() => ({ cv: Object.assign(document.createElement('canvas'), { width: 640, height: 640 }), ink: Object.assign(document.createElement('canvas'), { width: 640, height: 640 }), t: -1, ok: false }));
  let S = null;

  // a close-up, redrawn twelve times a second (on twos, as it should be), with a cut-out edge
  function bust(who, t) {
    const b = busts[who], n = Math.floor(t * 12);
    if (b.t === n) return b; b.t = n;
    const left = who === 0;
    b.ok = portrait(b.cv, S.g.kits[who].look, who, me(), left ? .72 + .05 * Math.sin(t) : Math.PI - .72 - .05 * Math.sin(t + 1), { bust: true, clip: 'idle' }) || b.ok;
    const c = b.ink.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, 640, 640); c.drawImage(b.cv, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = F.paper; c.fillRect(0, 0, 640, 640);
    return b;
  }

  // ---------------------------------------------------------------------------------------------- the drawing

  const grad = (c, x0, y0, x1, y1, ...cs) => { const g = c.createLinearGradient(x0, y0, x1, y1); cs.forEach((k, i) => g.addColorStop(i / (cs.length - 1), k)); return g; };
  function heart(c, x, y, r) { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * .4, y + r * .6, x - r * 1.1, y + r * .2, x - r, y - r * .35); c.bezierCurveTo(x - r * .95, y - r * .9, x - r * .25, y - r, x, y - r * .4); c.bezierCurveTo(x + r * .25, y - r, x + r * .95, y - r * .9, x + r, y - r * .35); c.bezierCurveTo(x + r * 1.1, y + r * .2, x + r * .4, y + r * .6, x, y + r); c.closePath(); }
  function star4(c, x, y, r, k = .16) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 - TAU / 4, q = i % 2 ? r * k : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
  function gear(c, x, y, r, a) { c.beginPath(); for (let i = 0; i < 32; i++) { const q = i % 4 < 2 ? r : r * .78, b = a + i * TAU / 32; c.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); } c.closePath(); c.moveTo(x + r * .35, y); c.arc(x, y, r * .35, 0, TAU, true); }
  // screentone in the style's own shape, thicker toward the bottom
  function tone(c, x, y, w, h, t, col, a = .16) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalAlpha *= a; c.fillStyle = c.strokeStyle = col;
    const s = h / 26;
    if (F.tone === 'scan') for (let i = 0; i < h; i += h / 120) c.fillRect(x, y + i, w, h / 300);
    else if (F.tone === 'hatch') { c.lineWidth = s * .16; for (let i = -h; i < w; i += s * .8) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + h * .8, y + h * .1); c.stroke(); } }
    else if (F.tone === 'grain') for (let i = 0; i < 700; i++) c.fillRect(x + H(i + Math.floor(t * 12) * 3.1) * w, y + H(i * 1.7 + Math.floor(t * 12)) * h, 1.6, 1.6);
    else if (F.tone === 'gear') { c.globalAlpha *= .8; for (let i = 0; i < 7; i++) { gear(c, x + w * (.05 + i * .16), y + h * (.72 + .3 * H(i)), h * (.12 + .14 * H(i + 5)), t * (i % 2 ? .5 : -.5) * (1 + H(i))); c.fill('evenodd'); } }
    else if (F.tone === 'splat') for (let i = 0; i < 60; i++) { const r = h * .035 * H(i) ** 3 * 3; c.beginPath(); c.arc(x + H(i * 3) * w, y + h * (.3 + .7 * H(i * 7)), r, 0, TAU); c.fill(); }
    else for (let j = 0; j * s < h; j++) for (let i = 0; i * s < w + s; i++) { const r = s * .52 * clamp(j * s / h - .12, 0, 1); if (r < .6) continue; const X = x + i * s + (j % 2) * s / 2, Y = y + j * s; if (F.tone === 'heart') { heart(c, X, Y, r); c.fill(); } else { c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); } }
    c.restore();
  }
  function speed(c, w, h, t, cx, cy, col, hole = .36, n = 90) {       // the lines everything rushes along
    const f = Math.floor(t * 14), R0 = Math.hypot(w, h);
    c.fillStyle = col;
    for (let i = 0; i < n; i++) { const a = (i + H(i + f * 7.7)) / n * TAU, r = h * (hole + .3 * H(i * 3.3 + f)), d = .004 + .012 * H(i * 1.9 + f); c.beginPath(); c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * .8); c.lineTo(cx + Math.cos(a - d) * R0, cy + Math.sin(a - d) * R0); c.lineTo(cx + Math.cos(a + d) * R0, cy + Math.sin(a + d) * R0); c.fill(); }
  }
  // what is in the air
  function air(c, w, h, t, kind) {
    const k = { petals: [46, 'petal'], drift: [26, F.bit], sparkle: [30, 'spark'], hearts: [30, 'heart'], snow: [90, 'snow'], rain: [130, 'rain'], embers: [50, 'ember'], leaves: [26, 'leaf'], stars: [60, 'star'], gloom: [20, 'ash'] }[kind]; if (!k) return;
    const [n, b] = k, u = h / 100;
    for (let i = 0; i < n; i++) {
      const p = H(i * 5.1), q = H(i * 9.7), z = .5 + H(i * 2.3), life = (t * (.09 + .1 * p) * (b === 'rain' ? 14 : 1) + q) % 1;
      let x = ((p * 1.3 - .15 + t * .02 * z) % 1.2) * w, y = life * h * 1.1 - h * .05, a = Math.min(1, life * 6, (1 - life) * 6);
      if (['heart', 'ember', 'steam', 'mote'].includes(b)) y = h - y;
      if (b === 'star' || b === 'spark') { y = q * h; a = .4 + .6 * Math.abs(Math.sin(t * (1 + p * 2) + i)); }
      x += Math.sin(t * (1 + p) + i) * u * 3 * (b === 'rain' ? 0 : 1);
      c.save(); c.translate(x, y); c.globalAlpha = a * .92;
      if (b === 'petal' || b === 'leaf') { c.rotate(t * (1 + q) + i); c.fillStyle = b === 'leaf' ? ['#e0702c', '#f0b03c', '#b8442a'][i % 3] : ['#ffb6d2', '#ffd9e6', '#ff93bb'][i % 3]; c.beginPath(); c.ellipse(0, 0, u * 1.5 * z, u * .75 * z * Math.abs(Math.cos(t * 2 + i)) + u * .2, 0, 0, TAU); c.fill(); }
      else if (b === 'heart') { c.fillStyle = i % 3 ? F.hot : '#ffd3e2'; c.rotate(Math.sin(t * 2 + i) * .3); heart(c, 0, 0, u * 1.9 * z); c.fill(); }
      else if (b === 'spark' || b === 'star') { c.fillStyle = i % 4 ? '#fff' : F.a; star4(c, 0, 0, u * (b === 'star' ? 1.3 : 3) * z * a); c.fill(); }
      else if (b === 'rain') { c.strokeStyle = 'rgba(210,225,255,.55)'; c.lineWidth = u * .16; c.beginPath(); c.moveTo(0, 0); c.lineTo(-u * 1.6, u * 8 * z); c.stroke(); }
      else { c.fillStyle = b === 'ember' ? (i % 2 ? '#ffb14a' : '#ff6a2c') : b === 'snow' ? '#fff' : F.paper; if (b === 'steam' || b === 'dust' || b === 'ash') c.globalAlpha *= .35; c.beginPath(); c.arc(0, 0, u * (b === 'steam' ? 3.4 : b === 'snow' ? .75 : .5) * z, 0, TAU); c.fill(); }
      c.restore();
    }
    if (kind === 'gloom' || kind === 'rain') { c.fillStyle = grad(c, 0, 0, 0, h, 'rgba(24,26,60,.62)', 'rgba(24,26,60,.16)'); c.fillRect(0, 0, w, h); if (kind === 'gloom') { c.strokeStyle = 'rgba(20,20,50,.35)'; c.lineWidth = u * .4; for (let i = 0; i < 34; i++) { c.beginPath(); c.moveTo(i / 34 * w, 0); c.lineTo(i / 34 * w, h * (.16 + .2 * H(i))); c.stroke(); } } }
  }
  // the marks that say how somebody feels
  function mark(c, kind, x, y, r, t, k) {
    const p = Math.min(1, k * 6), s = r * (p < 1 ? 1.35 * p : 1 + .06 * Math.sin(t * 7));
    c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round'; c.lineWidth = r * .16; c.strokeStyle = F.ink;
    if (kind === 'heart' || kind === 'blush') { for (const [dx, dy, q] of kind === 'heart' ? [[0, 0, 1], [.95, -.7, .5], [-.75, -.95, .4]] : [[0, 0, .62]]) { heart(c, dx * r, dy * r - (t * 3 % 1) * r * .06, s * .72 * q); c.fillStyle = F.hot; c.fill(); c.stroke(); } if (kind === 'blush') { c.strokeStyle = F.hot; for (const d of [-1.5, -1.1, 1.1, 1.5]) { c.beginPath(); c.moveTo(d * r + r * .12, -r * .3); c.lineTo(d * r - r * .12, r * .3); c.stroke(); } } }
    else if (kind === 'vein') { c.strokeStyle = F.hot; c.lineWidth = r * .24; for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.beginPath(); c.moveTo(s * .2, s * .85); c.quadraticCurveTo(s * .2, s * .2, s * .85, s * .2); c.stroke(); } }
    else if (kind === 'sweat' || kind === 'tear') { for (const [dx, dy, q] of kind === 'tear' ? [[0, 0, 1], [-.7, .8, .6], [.8, .7, .7]] : [[0, 0, 1]]) { const X = dx * r, Y = dy * r + (t * 1.4 % 1) * r * .3, z = s * .6 * q; c.beginPath(); c.moveTo(X, Y - z * 1.5); c.quadraticCurveTo(X + z * 1.05, Y, X, Y + z * .85); c.quadraticCurveTo(X - z * 1.05, Y, X, Y - z * 1.5); c.fillStyle = '#9fdcff'; c.fill(); c.stroke(); } }
    else if (kind === 'shock') { c.fillStyle = F.a; for (let i = 0; i < 3; i++) { c.save(); c.rotate((i - 1) * .5); c.beginPath(); c.moveTo(-s * .16, -s * 1.25); c.lineTo(s * .16, -s * 1.25); c.lineTo(s * .06, -s * .35); c.lineTo(-s * .06, -s * .35); c.closePath(); c.stroke(); c.fill(); c.restore(); } }
    else if (kind === 'spark') { c.fillStyle = '#fff'; star4(c, 0, 0, s * 1.3, .13); c.stroke(); c.fill(); star4(c, r * 1.1, -r * .7, s * .55, .15); c.fill(); }
    else if (kind === 'dots') { c.fillStyle = F.paper; const n = 1 + Math.floor(k * 4) % 4; for (let i = 0; i < Math.min(3, n); i++) { c.beginPath(); c.arc((i - 1) * r * .7, 0, r * .22, 0, TAU); c.stroke(); c.fill(); } }
    c.restore();
  }
  function face(c, who, x, w, h, t, k, sh, slant) {
    const b = bust(who, t); if (!b.ok) return;
    const z = h * (1.12 + .06 * k), px = (slant === undefined ? (who ? w + x - z * .96 : x - z * .04) : who ? Math.max(x + (w - z) / 2, x + w - z * .97) : Math.min(x + (w - z) / 2, x - z * .03)) + (who ? 1 : -1) * (1 - out3(Math.min(1, k * 5))) * w * .3, py = h * .47 - z / 2 + Math.sin(t * 1.7 + who) * h * .006, e = h * .007;
    for (let i = 0; i < 8; i++) c.drawImage(b.ink, px + Math.cos(i * TAU / 8) * e, py + Math.sin(i * TAU / 8) * e, z, z);
    c.drawImage(b.cv, px, py, z, z);
    const m = sh.emo?.[who ? 'B' : 'A']; if (m) mark(c, m, x + w * (who ? .2 : .8) + (slant ? (who ? .06 : -.06) * w : 0), h * .23, h * .07, t, k);
  }
  function backdrop(c, who, w, h, t, sh) {
    const F2 = [F.a, F.b][who];
    c.fillStyle = grad(c, 0, 0, w * .3, h, F.sky[0], F2, F.sky[1]); c.fillRect(0, 0, w, h);
    c.globalAlpha = .5; speed(c, w, h, sh.fx === 'speed' || sh.fx === 'impact' ? t : Math.floor(t * 1.5) / 14, w * .5, h * .46, F.paper, .3, sh.fx === 'speed' ? 110 : 46); c.globalAlpha = 1;
    tone(c, 0, 0, w, h, t, F.ink);
  }

  function lettering(c, w, h, s, x, y, size, o = {}) {
    c.font = `${/Cinzel/.test(F.font) ? 700 : 400} ${size}px "${F.font}", "Silkscreen", sans-serif`; c.textAlign = o.align || 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const m = c.measureText(s).width, max = o.max || w * .9; if (m > max) c.font = c.font.replace(/[\d.]+px/, size * max / m + 'px');
    c.lineWidth = size * .24; c.strokeStyle = F.ink; c.strokeText(s, x, y + size * .05); c.fillStyle = o.fill || grad(c, 0, y - size / 2, 0, y + size / 2, ...F.logo.slice(0, 2)); c.fillText(s, x, y);
  }
  // between the opening bars: who is in it, and what it is called
  function eyecatch(c, w, h, t, d) {
    const k = clamp(t / .35, 0, 1), o = clamp((t - (d - .3)) / .3, 0, 1), sl = w * .09, gap = out3(k) * (1 - o * o);
    for (const who of [0, 1]) {
      c.save(); c.translate((who ? 1 : -1) * (1 - gap) * w * .62, 0); c.beginPath();
      if (who) { c.moveTo(w / 2 + sl, 0); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(w / 2 - sl, h); } else { c.moveTo(0, 0); c.lineTo(w / 2 + sl, 0); c.lineTo(w / 2 - sl, h); c.lineTo(0, h); }
      c.clip(); c.save(); if (who) c.translate(w / 2 - sl, 0); backdrop(c, who, w / 2 + sl, h, t, { fx: 'speed' }); c.restore();
      face(c, who, who ? w * .5 : 0, w / 2, h, t, clamp(t / d, 0, 1), {}, true); c.restore();
    }
    if (gap > .5) { c.strokeStyle = F.paper; c.lineWidth = h * .014 * gap; c.beginPath(); c.moveTo(w / 2 + sl, -5); c.lineTo(w / 2 - sl, h + 5); c.stroke(); }
    const q = clamp((t - .35) / .22, 0, 1); if (q > 0) { c.save(); c.globalAlpha = 1 - o; c.translate(w / 2, h * .73); c.scale(2 - out3(q), 2 - out3(q)); c.rotate(-.035); if (S.ep.ep) lettering(c, w, h, 'EPISODE ' + S.ep.ep, 0, -h * .115, h * .06, { fill: F.paper }); lettering(c, w, h, S.ep.name, 0, 0, h * .15); c.restore(); if (q < 1) { c.globalAlpha = 1 - q; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.globalAlpha = 1; } }
  }
  function subtitle(c, w, h, sh, t) {
    if (!sh.say) return;
    const [who, raw] = sh.say, line = names(raw), n = Math.floor(t * 38), s = line.slice(0, n), size = h * .044, y0 = h * .925;
    c.font = `700 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const rows = []; let row = ''; for (const word of line.split(' ')) { if (row && c.measureText(row + ' ' + word).width > w * .8) { rows.push(row); row = word; } else row = row ? row + ' ' + word : word; } rows.push(row);
    let left = s.length; const top = y0 - (rows.length - 1) * size * 1.2;
    if (who !== 'N') { const nm = S.g.kits[who === 'B' ? 1 : 0].boss.name; c.save(); c.font = `700 ${size * .62}px "Trebuchet MS", sans-serif`; const nw = c.measureText(nm).width + size; c.fillStyle = who === 'A' ? F.a : F.b; c.beginPath(); c.roundRect(w / 2 - nw / 2, top - size * 1.95, nw, size * .9, size * .2); c.fill(); c.fillStyle = F.ink; c.fillText(nm, w / 2, top - size * 1.28); c.restore(); }
    rows.forEach((r, i) => { const part = r.slice(0, Math.max(0, left)); left -= r.length + 1; if (!part) return; const y = top + i * size * 1.2, x = w / 2 - c.measureText(r).width / 2; c.textAlign = 'left'; c.lineWidth = size * .26; c.strokeStyle = 'rgba(8,8,14,.92)'; c.strokeText(part, x, y); c.fillStyle = who === 'N' ? '#ffeec2' : '#fff'; c.fillText(part, x, y); });
  }
  const names = s => s.replaceAll('{A}', S.g.kits[0].boss.name).replaceAll('{B}', S.g.kits[1].boss.name);

  // ---------------------------------------------------------------------------------------------- the 3D set

  // the level as it stands, with stand-ins for the two of them: the real ones are waiting where the game left them
  function setStage(g) {
    const st = Object.create(g), kits = g.kits.map(k => { const c = Object.create(k); c.boss = { ...k.boss, act: null, queue: null, moving: false, stunT: 0, flash: 0, haste: 0 }; if (c.boss.dead) Object.assign(c.boss, { dead: false, deadT: 0, hp: 1 }); return c; });
    const add = (k, v) => Object.defineProperty(st, k, { value: v, writable: true, configurable: true, enumerable: true });
    add('kits', kits); add('who', me()); add('t', g.t); add('banner', null); add('duo', null); add('events', []); add('texts', []); add('barks', []); add('love', 0); add('scene', null); add('fires', []); add('zones', []);
    if (S0(g)) add('units', []);
    return st;
  }
  const S0 = g => g.map.n !== 10;
  function middle(g) { const m = g.map, a = m.start, b = m.start2 || a; return S.id === 'end' && m.arch ? { x: m.arch.x, y: m.arch.y + 40 } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function pose(sh, k, dt) {
    const c = S.mid; S.st.t += dt; S.st.who = me();
    for (const i of [0, 1]) {
      const p = sh[i ? 'B' : 'A'] || S.last[i]; S.last[i] = p; const b = S.st.kits[i].boss, go = p.length > 3 && sh[i ? 'B' : 'A'], q = go ? Math.min(1, k * 1.15) : 1;
      const [x0, y0, f, x1 = x0, y1 = y0] = p, nx = c.x + lerp(x0, x1, q), ny = c.y + lerp(y0, y1, q);
      b.moving = go && q < 1; if (b.moving) b.walk = (b.walk || 0) + dt * 8; b.x = nx; b.y = ny;
      const want = b.moving && Math.hypot(x1 - x0, y1 - y0) > 2 ? Math.atan2(y1 - y0, x1 - x0) : f * Math.PI / 180; const d = Math.atan2(Math.sin(want - b.face), Math.cos(want - b.face)); b.face = S.fresh ? want : b.face + d * Math.min(1, dt * 7);
    }
    S.fresh = false;
    const cam = sh.cam || S.cam; S.cam = sh.to || cam; const to = sh.to || cam, e = ease(k), A = S.st.kits[0].boss, B = S.st.kits[1].boss;
    const at = cam[0] === 'A' ? A : cam[0] === 'B' ? B : { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, w = S.t * .7;
    R.debugCam = { x: at.x + Math.sin(w) * .5, y: at.y, dist: lerp(cam[1], to[1], e), pitch: lerp(cam[2], to[2], e) + Math.sin(w * 1.3) * .004, yaw: lerp(cam[3], to[3], e) + Math.cos(w) * .006, h: lerp(cam[4], to[4], e) };
  }

  // ---------------------------------------------------------------------------------------------- running one

  const CARD = 2.7;
  return {
    get on() { return !!S; }, get id() { return S?.id; }, get mood() { return S?.ep.mood; }, get shot() { return S?.i; },
    start(g, id) {
      const ep = STORY[id]; if (!ep) return false;
      S = { g, id, ep, i: -1, k: 0, t: 0, sh: null, last: [[-14, 0, 0], [14, 0, 180]], cam: ['mid', 110, .35, 0, 7], fresh: true }; S.mid = middle(g); S.st = setStage(g);
      return true;
    },
    skip() { if (S) S.done = true; },
    next() { if (!S) return; if (S.i < 0) { S.k = CARD; return; } const n = S.sh.say ? names(S.sh.say[1]).length / 38 : 0; if (S.k < n) S.k = n; else S.k = 99; },
    get done() { return !!S?.done; },
    stop() { S = null; R.debugCam = null; },
    update(dt) {
      if (!S || S.done) return; S.t += dt; S.k += dt;
      const len = S.i < 0 ? CARD : Math.max(S.sh.t, S.sh.say ? names(S.sh.say[1]).length / 38 + 1.15 : 0);
      if (S.k >= len) { if (++S.i >= S.ep.shots.length) { S.done = true; S.i--; return; } S.k = 0; S.sh = S.ep.shots[S.i]; S.cutAt = S.t; onLine?.(S.sh); }
      const sh = S.sh || S.ep.shots[0]; pose(S.i < 0 ? { ...sh, A: sh.A?.slice(0, 3), B: sh.B?.slice(0, 3), cam: sh.cam, to: sh.cam } : sh, S.i < 0 ? 0 : clamp(S.k / len, 0, 1), dt); S.f = clamp(S.k / len, 0, 1);
    },
    // the wide shot under the drawing (nothing is drawn in 3D while a close-up covers it)
    world(view) { if (!S) return; if (S.i >= 0 && (S.sh.cut || S.sh.card)) return; R.render(S.st, { bare: true, ...view }); },
    draw(c, w, h) {
      if (!S) return; const t = S.t, sh = S.sh;
      c.clearRect(0, 0, w, h); c.globalAlpha = 1;
      if (S.i < 0) { if (S.k > CARD - .3) { /* the first shot shows through as it parts */ } else { c.fillStyle = F.ink; c.fillRect(0, 0, w, h); } eyecatch(c, w, h, S.k, CARD); return; }
      const k = S.f, j = sh.shake ? h * .006 * Math.max(0, 1 - S.k * 1.2) : 0;
      c.save(); if (j) c.translate((H(Math.floor(t * 30)) - .5) * j * 4, (H(Math.floor(t * 30) + 9) - .5) * j * 4);
      if (sh.card) {
        c.fillStyle = grad(c, 0, 0, 0, h, F.sky[0], F.a, F.sky[1]); c.fillRect(-20, -20, w + 40, h + 40); tone(c, 0, 0, w, h, t, F.ink); air(c, w, h, t, sh.fx);
        const q = out3(clamp(S.k * 2, 0, 1)); c.save(); c.beginPath(); heart(c, w / 2, h * .4, h * .33 * q); c.fillStyle = F.paper; c.fill(); c.clip(); for (const who of [0, 1]) face(c, who, who ? w * .47 : w * .53 - w * .36, w * .36, h * .86, t, 1, {}, true); c.restore();
        lettering(c, w, h, sh.card, w / 2, h * .86, h * .13);
      } else if (sh.cut === 'AB') {
        const sl = w * .07; for (const who of [0, 1]) { c.save(); c.beginPath(); if (who) { c.moveTo(w / 2 + sl, 0); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(w / 2 - sl, h); } else { c.moveTo(0, 0); c.lineTo(w / 2 + sl, 0); c.lineTo(w / 2 - sl, h); c.lineTo(0, h); } c.clip(); c.save(); if (who) c.translate(w / 2 - sl, 0); backdrop(c, who, w / 2 + sl, h, t, sh); c.restore(); face(c, who, who ? w * .5 : 0, w / 2, h, t, k, sh, true); c.restore(); }
        c.strokeStyle = F.paper; c.lineWidth = h * .014; c.beginPath(); c.moveTo(w / 2 + sl, -5); c.lineTo(w / 2 - sl, h + 5); c.stroke();
      } else if (sh.cut) { const who = sh.cut === 'B' ? 1 : 0; backdrop(c, who, w, h, t, sh); if (sh.fx !== 'speed' && sh.fx !== 'impact') air(c, w, h, t, sh.fx); face(c, who, who ? w * .3 : 0, w * .7, h, t, k, sh); }
      else { air(c, w, h, t, sh.fx); if (sh.fx === 'speed') { c.globalAlpha = .7; speed(c, w, h, t, w / 2, h * .5, F.paper, .5, 70); c.globalAlpha = 1; }
        if (sh.kiss) { const q = clamp((k - .55) / .12, 0, 1); if (q > 0) { for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, r = out3(clamp((k - .55) * 2.4, 0, 1)) * h * (.3 + .3 * H(i)); c.fillStyle = i % 3 ? F.hot : '#ffd3e2'; c.globalAlpha = 1 - clamp((k - .7) * 3.4, 0, 1); heart(c, w / 2 + Math.cos(a) * r, h * .48 + Math.sin(a) * r * .8, h * (.02 + .03 * H(i * 3))); c.fill(); } c.globalAlpha = 1; c.save(); c.translate(w / 2, h * .22); c.scale(q, q); c.rotate(-.06); lettering(c, w, h, 'SMOOCH', 0, 0, h * .15, { fill: F.hot }); c.restore(); } } }
      c.restore();
      // an impact frame: three drawings of ink and paper only
      if (sh.fx === 'impact' && S.k < .22) { const odd = Math.floor(S.k * 14) % 2; c.fillStyle = odd ? F.ink : F.paper; c.fillRect(0, 0, w, h); speed(c, w, h, t, w / 2, h * .46, odd ? F.paper : F.ink, .12, 130); }
      if (F.tone === 'scan' || F.tone === 'grain') tone(c, 0, 0, w, h, t, F.tone === 'scan' ? '#081204' : '#fff', F.tone === 'scan' ? .3 : .1);
      c.fillStyle = '#08070b'; const bar = h * .085; c.fillRect(0, 0, w, bar); c.fillRect(0, h - bar * (sh.say ? .55 : 1), w, bar);
      if (S.k < .1 && S.i) { c.globalAlpha = .6 * (1 - S.k * 10); c.fillStyle = F.paper; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
      subtitle(c, w, h, sh, S.k);
    },
  };
}
