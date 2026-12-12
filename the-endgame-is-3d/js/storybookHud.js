import { view3d } from './hud.js';
// The Endgame is 3D: the HUD, drawn exactly as the 2D game draws it, onto a transparent 320×180 canvas that is scaled
// up pixelated over the 3D view. drawHud, drawBlood, drawCursor and the bubbles are copies of the ones in
// /the-endgame-is-me/js/render.js (keep them in step with it); the floating texts, barks, thought bubble and the little
// health bars are the 2D ones too, but placed where their 3D owners are on screen (project(x, height, y) → overlay px).

import { PAL, drawText as drawText2D, textWidth, ICONS, hash } from '/the-endgame-is-me/js/art.js';
import { W, H, RAID_LAPS, FINAL_LAPS, SLOT_KEYS, KEY_HINT, spaceKey } from '/the-endgame-is-me/js/world.js';

export { W, H };

function fmt(n) { return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function px(ctx, x, y, col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); }

// The 2D colours were picked for a dark ground; the 3D meadow is bright, so over the 3D view every line of text gets
// a full 1 px ink outline instead of the 2D game's drop shadow (same glyphs, same places, same colours). Text drawn
// with shadow: false (on a bubble's own backing) is left as it is, unless it asks for the outline with outline: true.
// (while text fades, the outlined line is drawn opaque to a scratch layer and laid down once at the fade's alpha, so
// the outline and the letters don't stack into a smeared double image)
let layer = null;
function drawText(ctx, s, x, y, col, o = {}) {
  const { shadow = true, outline = shadow, alpha = 1 } = o;
  if (outline && alpha < 0.999) {
    if (alpha <= 0.003) return;
    if (!layer) { layer = document.createElement('canvas'); layer.width = W; layer.height = H; layer.ctx = layer.getContext('2d'); }
    const sc = o.scale || 1, w = textWidth(String(s), sc), al = o.align || 'left';
    const lx = Math.floor((al === 'center' ? x - w / 2 : al === 'right' ? x - w : x) - 2), ly = Math.floor(y - 2);
    const x0 = Math.max(0, lx), y0 = Math.max(0, ly);
    const bw = Math.min(W, lx + Math.ceil(w + 5)) - x0, bh = Math.min(H, ly + 5 * sc + 6) - y0;
    if (bw <= 0 || bh <= 0) return;
    layer.ctx.clearRect(x0, y0, bw, bh);
    drawText(layer.ctx, s, x, y, col, { ...o, alpha: 1 });
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = alpha; ctx.drawImage(layer, x0, y0, bw, bh, x0, y0, bw, bh); ctx.globalAlpha = ga;
    return;
  }
  if (outline) {
    const a = Math.min(1, alpha * 1.1);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [1, 2]]) {
      drawText2D(ctx, s, x + dx, y + dy, PAL.ink, { ...o, shadow: false, alpha: a * (dy === 2 ? 0.6 : 0.9) });
    }
  }
  drawText2D(ctx, s, x, y, col, { ...o, shadow: false });
}
// a faint ink backing behind a line of text over the 3D view (like the top-left one drawHud always had)
function backing(ctx, x, y, w, h, a = 0.35) {
  ctx.fillStyle = PAL.ink; ctx.globalAlpha = a; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------------------------------------ from render.js

// a bloody fringe round the screen while health is under a quarter, thicker and redder the lower it goes
export function drawBlood(ctx, g) {
  const b = g.boss;
  if (b.dead || b.hp >= b.maxhp * 0.25) return;
  const k = 1 - b.hp / (b.maxhp * 0.25), beat = 0.75 + 0.25 * Math.sin(g.t * (4 + k * 4));
  const T = Math.round(10 + 14 * k);
  const cell = (x, y) => {
    const e = Math.min(x, y, W - 1 - x, H - 1 - y);
    const d = e + (hash(Math.floor(x / 3), Math.floor(y / 3)) * 4 + hash(x, y) * 2) * (1 - 0.4 * k);
    if (d >= T) return;
    ctx.globalAlpha = Math.min(0.92, (1.15 - d / T) * (0.7 + 0.3 * k) * beat);
    ctx.fillStyle = d < T * 0.3 ? '#5a0606' : hash(x * 3, y) < 0.1 ? '#e01c22' : '#a00c12';
    ctx.fillRect(x, y, 1, 1);
  };
  for (let y = 0; y < H; y++) {
    if (y < T || y >= H - T) { for (let x = 0; x < W; x++) cell(x, y); continue; }
    for (let x = 0; x < T; x++) { cell(x, y); cell(W - 1 - x, y); }
  }
  ctx.globalAlpha = 1;
}

export function drawHud(ctx, g, view) {
  const b = g.boss;
  // (the 2D game's two big backing boxes would sit over the 3D forest as muddy rectangles: here each line gets its own
  // snug pill instead, under the 1 px ink outline every line already has)
  const pill = (x, y, w, h) => backing(ctx, x - 2, y - 2, w + 4, h + 4, 0.22);
  // (the banner's backing goes down first: a long banner, LEVEL 5: THE UDDERLY SECRET LEVEL, reaches over the Hoard
  // line, and its backing must not grey that out; the banner's own text is still drawn last, as in 2D)
  const ban = g.banner && (() => {
    const t = g.banner.t, d = g.banner.dur;
    return { a: t < 0.2 ? t / 0.2 : t > d - 0.5 ? Math.max(0, (d - t) / 0.5) : 1 };
  })();
  if (ban) {
    const bw2 = textWidth(g.banner.s, 2) + 12;
    backing(ctx, W / 2 - bw2 / 2, 31, bw2, 16, 0.35 * ban.a);
    if (g.banner.sub) { const sw = textWidth(g.banner.sub) + 10; backing(ctx, W / 2 - sw / 2, 45, sw, 10, 0.35 * ban.a); }
  }
  pill(4, 3, textWidth(fmt(g.score), 2), 10);
  drawText(ctx, fmt(g.score), 4, 3, PAL.cream, { scale: 2 });
  const mc = g.mult >= 4 ? PAL.gold : g.mult >= 2 ? PAL.yellow : PAL.cream;
  const mp = g.map, L = mp.level;
  const multS = `${mp.mode === 'patrol' ? 'AIMLESS' : 'VENGEANCE'} X${g.mult.toFixed(2)}`;
  pill(4, 15, textWidth(multS), 5);
  drawText(ctx, multS, 4, 15, mc);
  // where this level is up to: laps or Chaos to the 25-man and the 40-man, or the level's own goal
  const goal = g.won ? (L.hudWon ? L.hudWon(g) : 'YOU WIN') : g.clear ? 'LEVEL CLEARED' : L.hud ? L.hud(g) : g.dir.final ? 'BEAT THE 40-MAN'
    : mp.mode === 'patrol' ? (g.lapsMap < RAID_LAPS ? `LAP ${g.lapsMap}/${RAID_LAPS} TO THE RAID` : `LAP ${g.lapsMap}/${FINAL_LAPS} TO THE BIG ONE`)
    : `CHAOS ${Math.floor(g.chaos * 100)}%  ${g.chaos < 0.5 ? 'RAID AT 50' : 'BIG ONE AT 100'}`;
  const line = `LV ${mp.label || mp.n}  ${goal}`, lw = textWidth(line) + 8;
  pill(4, 22, lw - 8, 5);
  drawText(ctx, line, 4, 22, g.dir.final ? PAL.red : PAL.rock3);
  if (mp.mode === 'chaos') {
    // the Chaos meter, with a tick at the 25-man
    const cx = 8 + textWidth('HOARD ' + fmt(g.points));
    ctx.fillStyle = PAL.ink; ctx.fillRect(cx - 1, 29, 44, 6);
    ctx.fillStyle = g.chaos >= 1 ? PAL.red : PAL.orange; ctx.fillRect(cx + 1, 31, Math.round(40 * Math.min(1, g.chaos)), 2);
    ctx.fillStyle = PAL.cream; ctx.fillRect(cx + 21, 30, 1, 4);
  }
  pill(4, 29, textWidth(`HOARD ${fmt(g.points)}`), 5);
  drawText(ctx, `HOARD ${fmt(g.points)}`, 4, 29, PAL.gold, { alpha: 0.85 });

  // the target frame, as the adventurers see it
  pill(W - 4 - textWidth(b.name), 3, textWidth(b.name), 5);
  drawText(ctx, b.name, W - 4, 3, PAL.cream, { align: 'right' });
  const bw = 100, bx = W - 4 - bw, by = 10;
  ctx.fillStyle = PAL.ink; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
  ctx.fillStyle = PAL.hpBg; ctx.fillRect(bx, by, bw, 5);
  // green while healthy, yellow in the middle, red when low; blue for as long as a bone priest's ward is soaking hits
  const fw = Math.round(bw * b.hp / b.maxhp), fr = b.hp / b.maxhp;
  const [lo, hi] = b.ward > 0 ? ['#2a5a9a', '#6ab0ff'] : fr > 0.6 ? ['#2a7a2e', '#5ccf4a'] : fr > 0.3 ? ['#9a7a16', '#f0d040'] : ['#8a1a14', '#e8402a'];
  ctx.fillStyle = lo; ctx.fillRect(bx, by, fw, 5);
  ctx.fillStyle = hi; ctx.fillRect(bx, by, fw, 3);
  if (b.flash > 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx + fw - 1, by, 1, 5); }
  // the ward sits over the right-hand end of the bar, in blue
  const ww = b.ward > 0 ? Math.max(1, Math.round(bw * b.ward / b.maxhp)) : 0;
  if (ww) { ctx.fillStyle = PAL.frost; ctx.fillRect(bx + bw - ww, by, ww, 2); }
  ctx.fillStyle = PAL.ink;
  for (let i = 1; i < 10; i++) ctx.fillRect(bx + i * 10, by + 4, 1, 1);
  const hpS = `${Math.ceil(b.hp)} / ${b.maxhp}`;
  pill(W - 4 - textWidth(hpS), 17, textWidth(hpS), 5);
  drawText(ctx, hpS, W - 4, 17, PAL.rock3, { align: 'right' });
  if (ww) { const ws = `WARD ${Math.ceil(b.ward)}`; pill(bx, 17, textWidth(ws), 5); drawText(ctx, ws, bx, 17, PAL.frost); }

  // patrol status (with a backing behind it and behind the clock: the meadow is bright, and a raid walking in from the
  // south is drawn down there)
  const blink = Math.floor(g.t * 3) % 2;
  {
    const st = b.dead ? 'DEFEATED' : b.evade ? 'EVADING...' : g.map.mode !== 'patrol' ? (g.vengeT > 4 && g.mult > 1 ? 'VENGEANCE FADING' : 'WRECK IT')
      : g.onPatrol ? 'ON PATROL' : g.offLane > 3 ? 'AIMLESSNESS FADING' : 'OFF THE PATH';
    backing(ctx, 0, 167, textWidth(st) + 8, 11);
    const clk = `${Math.floor(g.t / 60)}:${String(Math.floor(g.t % 60)).padStart(2, '0')}`;
    backing(ctx, W - textWidth(clk) - 8, view.muted ? 160 : 167, textWidth(clk) + 8, view.muted ? 18 : 11);
  }
  if (b.dead) drawText(ctx, 'DEFEATED', 4, 170, PAL.red);
  else if (b.evade) drawText(ctx, 'EVADING...', 4, 170, PAL.cream, { alpha: blink ? 1 : 0.5 });
  else if (g.map.mode !== 'patrol') drawText(ctx, g.vengeT > 4 && g.mult > 1 ? 'VENGEANCE FADING' : 'WRECK IT', 4, 170, g.vengeT > 4 && g.mult > 1 ? PAL.red : PAL.orange, { alpha: g.vengeT > 4 && g.mult > 1 && !blink ? 0.6 : 1 });
  else if (g.onPatrol) drawText(ctx, 'ON PATROL', 4, 170, PAL.tuftHi);
  else drawText(ctx, g.offLane > 3 ? 'AIMLESSNESS FADING' : 'OFF THE PATH', 4, 170, PAL.red, { alpha: blink ? 1 : 0.6 });
  const m = Math.floor(g.t / 60), s = Math.floor(g.t % 60);
  drawText(ctx, `${m}:${String(s).padStart(2, '0')}`, W - 4, 170, PAL.rock3, { align: 'right' });
  if (view.muted) drawText(ctx, 'MUTED', W - 4, 163, PAL.rock2, { align: 'right' });

  // the five ability slots, then Space: Roar, or Shake for as long as somebody is in the fur
  const n = 6, bs = 14, gap = 3, x0 = Math.round(W / 2 - (n * bs + (n - 1) * gap) / 2), y0 = 160;
  backing(ctx, x0 - 2, y0 + bs, n * bs + (n - 1) * gap + 4, 7);
  [...g.slots.slice(0, 5).map(k => k === 'roar' ? null : k), spaceKey(g)].forEach((k, i) => {
    const x = x0 + i * (bs + gap), key = i < 5 ? SLOT_KEYS[i] : KEY_HINT.space;
    ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.8; ctx.fillRect(x, y0, bs, bs); ctx.globalAlpha = 1;
    if (!k) {
      ctx.fillStyle = PAL.rock1;
      ctx.fillRect(x, y0, bs, 1); ctx.fillRect(x, y0 + bs - 1, bs, 1); ctx.fillRect(x, y0, 1, bs); ctx.fillRect(x + bs - 1, y0, 1, bs);
      ICONS.empty.forEach((row, r) => { for (let c = 0; c < 8; c++) if (row[c] === '#') ctx.fillRect(x + 3 + c, y0 + 3 + r, 1, 1); });
      drawText(ctx, key, x + bs / 2 + 1, y0 + bs + 1, PAL.rock1, { align: 'center' });
      return;
    }
    const cd = b.cd[k], max = g.abil[k].cd, ready = cd <= 0 && !b.dead;
    const active = b.act?.kind === k;
    ctx.fillStyle = active ? PAL.gold : ready ? PAL.rock3 : PAL.rock1;
    ctx.fillRect(x, y0, bs, 1); ctx.fillRect(x, y0 + bs - 1, bs, 1); ctx.fillRect(x, y0, 1, bs); ctx.fillRect(x + bs - 1, y0, 1, bs);
    ctx.fillStyle = ready ? (active ? PAL.gold : PAL.cream) : PAL.rock2;
    ICONS[k].forEach((row, r) => { for (let c = 0; c < 8; c++) if (row[c] === '#') ctx.fillRect(x + 3 + c, y0 + 3 + r, 1, 1); });
    if (cd > 0) {
      const h = Math.ceil((bs - 2) * cd / max);
      ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.6; ctx.fillRect(x + 1, y0 + 1, bs - 2, h); ctx.globalAlpha = 1;
      if (cd > 1) drawText(ctx, String(Math.ceil(cd)), x + bs / 2 + 1, y0 + 5, PAL.cream, { align: 'center' });
    }
    drawText(ctx, key, x + bs / 2 + 1, y0 + bs + 1, PAL.rock3, { align: 'center' });
  });
  if (b.haste > 0) { pill(x0 - 4 - textWidth('ZOOMIES'), 163, textWidth('ZOOMIES'), 5); drawText(ctx, 'ZOOMIES', x0 - 4, 163, PAL.gold, { align: 'right' }); }

  const climber = g.units.find(u => u.role === 'rider' && u.state === 'climb');
  if (climber && !b.dead) { const cs = `HE IS IN YOUR FUR! SHAKE! [${KEY_HINT.shake}]`; backing(ctx, W / 2 - textWidth(cs) / 2 - 4, 148, textWidth(cs) + 8, 11); }
  if (climber && !b.dead) drawText(ctx, `HE IS IN YOUR FUR! SHAKE! [${KEY_HINT.shake}]`, W / 2, 151, PAL.gold, { align: 'center', alpha: blink ? 1 : 0.55 });
  else if (b.taunt) { pill(W / 2 - textWidth('TAUNTED') / 2, 151, textWidth('TAUNTED'), 5); drawText(ctx, 'TAUNTED', W / 2, 151, PAL.red, { align: 'center' }); }

  if (ban) {
    const a = ban.a;
    drawText(ctx, g.banner.s, W / 2, 34, PAL.cream, { scale: 2, align: 'center', alpha: a });
    if (g.banner.sub) drawText(ctx, g.banner.sub, W / 2, 47, PAL.rock4, { align: 'center', alpha: a });
  }
}

export function drawCursor(ctx, mx, my, g) {
  const x = Math.round(mx), y = Math.round(my);
  const col = g.boss.act ? PAL.gold : PAL.cream;
  for (const [dx, dy] of [[-3, 0], [-2, 0], [2, 0], [3, 0], [0, -3], [0, -2], [0, 2], [0, 3]]) {
    ctx.fillStyle = PAL.ink; ctx.fillRect(x + dx + 1, y + dy + 1, 1, 1);
  }
  for (const [dx, dy] of [[-3, 0], [-2, 0], [2, 0], [3, 0], [0, -3], [0, -2], [0, 2], [0, 3]]) px(ctx, x + dx, y + dy, col);
}

function bubble(ctx, s, x, y, bg, fg, alpha = 1) {
  const w = textWidth(s);
  const bx = Math.max(2, Math.min(W - w - 6, Math.round(x - w / 2 - 2))), by = Math.max(2, Math.round(y));
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = bg; ctx.fillRect(bx, by, w + 4, 7);
  ctx.fillRect(Math.round(x), by + 7, 1, 1);
  ctx.globalAlpha = 1;
  drawText(ctx, s, bx + 2, by + 1, fg, { shadow: false, alpha });
}

// ------------------------------------------------------------------------------------------------ placed in 3D

// Heights (world px above the ground) where the 2D game puts things over its sprites, in 3D terms.
export const HEAD = { boss: 19, unit: 9.5, pet: 5.5, rider: 12.5 };

// Everything the 2D renderer writes over the world (texts, bubbles, small bars), placed over the 3D scene.
// P(x, h, y) → { x, y, z } overlay px (z > 1 means behind the camera).
const lifted = new WeakMap();
let liftN = 0;
export function drawWorldText(ctx, g, P, look) {
  const b = g.boss;
  // the rock names, painted on the ground under the rocks in 2D
  if (g.map.mode === 'patrol' && !g.map.plain) {
    const { A, B } = g.map;
    for (const [r, s] of [[A, 'ROCK'], [B, 'OTHER ROCK']]) {
      const p = P(r.x, 0, r.y + 10);
      if (p.z < 1) drawText(ctx, s, p.x, p.y - 2, PAL.rock3, { align: 'center', alpha: 0.75 });
    }
  }
  // little health bars over hurt heroes in an engaged party, Zs over the AFK, the rider's grip meter
  for (const u of g.units) {
    if (u.dead || u.gone) continue;
    const pet = u.role === 'pet' || u.cls === 'imp';
    const top = u.role === 'rider' ? (u.mounted ? HEAD.rider : u.state === 'climb' ? HEAD.boss : HEAD.unit) : pet ? HEAD.pet : HEAD.unit;
    const p = P(u.x, top, u.y);
    if (p.z > 1) continue;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (u.state === 'afk') { const z = Math.floor(g.t * 2) % 3; drawText(ctx, 'Z', x + 2 + z, y - 4 - z * 2, PAL.cream, { shadow: false, alpha: 0.7 }); }
    if (u.role !== 'rider' && !pet && u.hp < u.maxhp && u.party?.engaged) {
      const w = Math.max(0, Math.ceil(3 * u.hp / u.maxhp));
      ctx.fillStyle = PAL.ink; ctx.fillRect(x - 2, y - 2, 5, 3);
      ctx.fillStyle = PAL.hpBg; ctx.fillRect(x - 1, y - 1, 3, 1);
      ctx.fillStyle = u.hp / u.maxhp > 0.4 ? PAL.heal : PAL.red; ctx.fillRect(x - 1, y - 1, w, 1);
    }
    if (u.role === 'rider' && u.state === 'climb' && !b.dead) {
      // grip meter over the boss
      const q = P(b.x, HEAD.boss + 4, b.y), w = 12, gx = Math.round(q.x) - 6, gy = Math.round(q.y) - 4;
      ctx.fillStyle = PAL.ink; ctx.fillRect(gx - 1, gy - 1, w + 2, 3);
      ctx.fillStyle = PAL.gold; ctx.fillRect(gx, gy, Math.max(0, Math.round(w * u.grip / 100)), 1);
    }
  }
  // the adds' health bars
  for (const a of g.adds) {
    if (a.hp >= a.maxhp) continue;
    const p = P(a.x, 6, a.y);
    if (p.z > 1) continue;
    const bw = 5, bx = Math.round(p.x) - 2, by = Math.round(p.y) - 2;
    ctx.fillStyle = PAL.ink; ctx.fillRect(bx, by, bw, 1);
    ctx.fillStyle = PAL.gold; ctx.fillRect(bx, by, Math.max(1, Math.round(bw * a.hp / a.maxhp)), 1);
  }
  // the TomTom marker's distance label
  if (look?.marker === 2 && g.map.mode === 'patrol' && !g.clear && view3d.markerLabel) {
    const { x, y, s } = view3d.markerLabel, p = P(x, 30, y);
    if (p.z < 1) drawText(ctx, s, p.x, p.y, '#9fc4ff', { align: 'center' });
  }
  // floating numbers and words, rising as they fade
  // (3D: with the ink outline every number is a small dark plate, and three of them over the boss hide it whole (it
  // tramples wheat and the scores pop where it stands). A text that would sit on the boss goes above its head
  // instead, stacked, so the fight stays readable; everything else is where 2D has it.)
  const feet = b.dead ? null : P(b.x, 0, b.y), crown = feet && P(b.x, HEAD.boss + 3 + Math.max(0, b.z || 0), b.y);
  for (const t of g.texts) {
    const k = t.t / t.life, a = k > 0.7 ? (1 - k) / 0.3 : 1;
    const p = P(t.x, 6, t.y);
    if (p.z > 1) continue;
    let y = p.y - k * 10;
    if (feet && feet.z < 1 && (lifted.has(t) || (Math.abs(p.x - feet.x) < 11 + textWidth(t.s) / 2 && y + 6 > crown.y && y < feet.y + 2))) {
      if (!lifted.has(t)) lifted.set(t, liftN++ % 4);   // (it keeps its place in the stack, and stays with the boss, for as long as it lives)
      y = crown.y - 6 - lifted.get(t) * 7 - k * 4;
    }
    drawText(ctx, t.s, p.x, y, t.col, { align: 'center', alpha: a });
  }
  for (const k of g.barks) {
    const a = k.t < 0.1 ? k.t / 0.1 : k.t > k.life - 0.3 ? (k.life - k.t) / 0.3 : 1;
    // (a horse guy up in the fur talks from above the boss's back, so his bubble doesn't sit on top of him)
    const u = k.u, onFoot = u && u.role === 'rider' ? (u.mounted ? HEAD.rider : u.state === 'climb' ? HEAD.boss + 6 : HEAD.unit) : HEAD.unit;
    const p = P(k.x, onFoot + 2, k.y);
    if (p.z > 1) continue;
    bubble(ctx, k.s, p.x, p.y - 10, PAL.ink, PAL.cream, a);
  }
  if (g.thought && !b.dead) {
    const t = g.thought, a = t.t < 0.2 ? t.t / 0.2 : t.t > 2.1 ? (2.4 - t.t) / 0.3 : 1;
    const p = P(b.x, HEAD.boss, b.y);
    if (p.z < 1) {
      bubble(ctx, t.s, p.x, p.y - 12, PAL.cream, PAL.ink, a);
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = PAL.cream;
      ctx.fillRect(Math.round(p.x) + 1, Math.round(p.y) - 2, 1, 1);
      ctx.globalAlpha = 1;
    }
  }
}

// render3d leaves notes here for the overlay (the TomTom label)

export function icon(id) {
  const rows = ICONS[id] || ICONS.empty;
  return `<svg class="ico" viewBox="0 0 8 8" aria-hidden="true">${rows.map((r, y) => [...r].map((c, x) => c === '#' ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : '').join('')).join('')}</svg>`;
}
