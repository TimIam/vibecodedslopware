import * as realms from './realmHud.js';
import { realm, ashen, sugar } from './style3d.js';
import * as crown from './ashenHud.js';
// The 3D overlay uses the rules' 320 × 180 coordinate system at display resolution.
import { PAL as original, textWidth, hash } from '/the-endgame-is-me/js/art.js';
import { W, H, RAID_LAPS, FINAL_LAPS, SLOT_KEYS, KEY_HINT, spaceKey } from '/the-endgame-is-me/js/world.js';

export { W, H };

const PAL = {
  ...original, ink: '#071025', cream: '#fff0ca', gold: '#ffca71', orange: '#ff9751', red: '#ff7150',
  rock1: '#586d80', rock2: '#89a9ba', rock3: '#c2dce1', rock4: '#ffe1ad', tuftHi: '#87efcc', hpBg: '#451e31',
};
// The Hoard uses the same shapes as the in-game keys.
export function icon(id) {
  if (realm) return realms.icon(id);
  if (ashen) return crown.hoardIcon(id);
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${glyph[id] || glyph.empty}" fill-rule="evenodd"/></svg>`;
}

function fmt(n) { return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// Type sits in the same boxes as the old status lines. Keep a thin ink keyline over the world.
function drawText(ctx, s, x, y, col, { shadow = true, alpha = 1, scale = 1, align = 'left', serif = false } = {}) {
  if (!s || alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y + 2.5 * scale);
  ctx.scale(scale / 4, scale / 4);
  ctx.globalAlpha = alpha;
  ctx.font = sugar ? '900 23px "Trebuchet MS", sans-serif' : serif || scale > 1 ? 'bold 25px Georgia, serif' : 'bold 21px "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  const str = String(s).toUpperCase(), w = 16 * str.length;
  if (shadow) {
    ctx.lineJoin = 'round'; ctx.lineWidth = sugar ? 5 : 3.2; ctx.strokeStyle = sugar ? '#442063' : PAL.ink;
    ctx.strokeText(str, 0, 0, w);
  }
  const ink = PAL[col] || col || PAL.cream;
  ctx.fillStyle = ashen && ink === PAL.rock3 ? '#e5cdb7' : ashen && ink === PAL.tuftHi ? '#ffc283' : ink;
  ctx.fillText(str, 0, 0, w);
  ctx.restore();
}

function backing(ctx, x, y, w, h, a = .62) {
  ctx.fillStyle = sugar ? '#532576' : PAL.ink; ctx.globalAlpha = a;
  if (sugar) { ctx.beginPath(); ctx.roundRect(x,y,w,h,4); ctx.fill(); }
  else ctx.fillRect(x,y,w,h);
  ctx.globalAlpha = 1;
}

function diamond(ctx, x, y, r, colour) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
}

// Hand-cut masks in a 24-unit square, shared by every slot that equips the ability.
const glyph = {
  swipe: 'M0 3Q9 8 13 24Q6 16 0 3M6 1Q16 7 19 22Q10 12 6 1M13 0Q23 6 24 17Q16 9 13 0',
  breath: 'M10 23C-2 19 6 12 3 8Q8 10 8 14C13 10 7 6 14 0Q13 6 17 9Q21 14 17 17Q21 16 21 11Q26 20 13 23Q17 20 12 14Q8 17 10 23',
  stomp: 'M12 5A12 8 0 1 1 11.99 5M12 7A10 5 0 1 0 12.01 7M12 1L18 12 12 16 6 12Z',
  roar: 'M1 9L5 9 12 3 12 21 5 15H1ZM14 7Q21 12 14 17Q17 12 14 7M16 2Q30 12 16 22Q24 12 16 2',
  shake: 'M0 3L6 7 12 2 18 7 24 3 18 12 12 7 6 12ZM0 13L6 17 12 12 18 17 24 13 18 22 12 17 6 22Z',
  tail: 'M1 17Q3 2 15 3C26 3 26 20 15 20C7 20 6 9 14 9Q19 9 17 15Q15 11 12 14Q13 19 18 16C25 10 14 3 9 10Q6 14 7 19L2 23Z',
  charge: 'M0 1L12 12 0 23 5 12ZM11 1L24 12 11 23 16 12Z',
  summon: 'M1 0L6 5 11 0 9 10H3ZM13 0L18 5 23 0 21 10H15ZM4 23L8 16 12 12 16 16 20 23 12 20Z',
  beam: 'M13 0H21L13 10H21L4 24 10 14H3Z',
  ice: 'M12 0L14 9 21 3 16 11 24 12 16 14 21 21 14 16 12 24 10 16 3 21 8 14 0 12 8 11 3 3 10 9Z',
  haste: 'M0 5H11L20 2 16 7H5ZM3 12L24 9 20 14H10ZM0 18L20 16 14 21Z',
  fur: 'M1 1L7 7 12 1 17 7 23 1 21 15 12 23 3 15Z',
  empty: 'M4 12L12 11 20 12 12 13Z',
};
const cuts = new Map(Object.entries(glyph).map(([id, d]) => [id, new Path2D(d)]));
const slot = new Path2D('M2 0H12L14 2V12L12 14H2L0 12V2Z');
function drawSlot(ctx, x, y, k, ready, active) {
  if (realm) return realms.ability(ctx, x, y, k, ready, active);
  if (ashen) return crown.ability(ctx, x, y, k, ready, active);
  ctx.save(); ctx.translate(x, y);
  if (sugar) {
    ctx.beginPath(); ctx.roundRect(0,0,14,14,5);
    ctx.fillStyle = active ? '#ffda41' : !ready ? '#613985' : k === 'breath' ? '#ef397f' : k === 'roar' ? '#397bb8' : '#9950c9';
    ctx.fill(); ctx.lineWidth = .72; ctx.strokeStyle = ready ? '#fff' : '#eaacf5'; ctx.stroke();
    ctx.translate(2.5, 2.5); ctx.scale(9 / 24, 9 / 24);
    ctx.fillStyle = active ? '#792461' : ready ? '#fff' : '#ebaee1';
    ctx.fill(cuts.get(k) || cuts.get('empty'), 'evenodd');
    ctx.restore(); return;
  }
  ctx.fillStyle = active ? '#b33b23' : ready ? '#102333' : '#081223cf';
  ctx.fill(slot);
  ctx.strokeStyle = active ? PAL.cream : ready ? '#e6ab60' : PAL.rock1;
  ctx.lineWidth = .52; ctx.stroke(slot);
  ctx.translate(2.5, 2.5); ctx.scale(9 / 24, 9 / 24);
  ctx.fillStyle = active ? PAL.cream : !k ? PAL.rock1 : !ready ? PAL.rock2 : k === 'breath' ? '#ff7636' : PAL.cream;
  ctx.fill(cuts.get(k) || cuts.get('empty'), 'evenodd');
  ctx.restore();
}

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
  if (realm) realms.frame(ctx);
  if (ashen) crown.frame(ctx);
  // A wash over the treetops anchors both readouts.
  const wash = ctx.createLinearGradient(0, 0, 0, 41);
  wash.addColorStop(0, sugar ? '#5922778a' : ashen ? '#0e080adc' : '#030a1ac9'); wash.addColorStop(1, '#030a1a00');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, W, 41);
  // (the banner's backing goes down first: a long banner, LEVEL 5: THE UDDERLY SECRET LEVEL, reaches over the Hoard
  // line, and its backing must not grey that out; the banner's own text is still drawn last, as in 2D)
  const ban = g.banner && (() => {
    const t = g.banner.t, d = g.banner.dur;
    return { a: t < 0.2 ? t / 0.2 : t > d - 0.5 ? Math.max(0, (d - t) / 0.5) : 1 };
  })();
  if (ban) {
    ctx.save();
    ctx.font = 'bold 25px Georgia, serif';
    const bw2 = Math.min(textWidth(g.banner.s, 2) + 2, ctx.measureText(g.banner.s.toUpperCase()).width / 2) + 14;
    backing(ctx, W / 2 - bw2 / 2, 31, bw2, 16, 0.35 * ban.a);
    ctx.font = 'bold 21px "Segoe UI", sans-serif';
    if (g.banner.sub) {
      const sw = Math.min(textWidth(g.banner.sub) + 1, ctx.measureText(g.banner.sub.toUpperCase()).width / 4) + 10;
      backing(ctx, W / 2 - sw / 2, 47, sw, 8, .35 * ban.a);
    }
    ctx.restore();
  }
  drawText(ctx, fmt(g.score), 5, 3, PAL.gold, { scale: 2 });
  ctx.fillStyle = '#d99e52'; ctx.fillRect(5, 13.2, 35, .32);
  diamond(ctx, 41, 13.35, .89, PAL.gold);
  const mc = g.mult >= 4 ? PAL.gold : g.mult >= 2 ? PAL.yellow : PAL.cream;
  const mp = g.map, L = mp.level;
  const multS = `${mp.mode === 'patrol' ? 'AIMLESS' : 'VENGEANCE'} X${g.mult.toFixed(2)}`;
  drawText(ctx, multS, 4, 15, mc);
  // where this level is up to: laps or Chaos to the 25-man and the 40-man, or the level's own goal
  const goal = g.won ? (L.hudWon ? L.hudWon(g) : 'YOU WIN') : g.clear ? 'LEVEL CLEARED' : L.hud ? L.hud(g) : g.dir.final ? 'BEAT THE 40-MAN'
    : mp.mode === 'patrol' ? (g.lapsMap < RAID_LAPS ? `LAP ${g.lapsMap}/${RAID_LAPS} TO THE RAID` : `LAP ${g.lapsMap}/${FINAL_LAPS} TO THE BIG ONE`)
    : `CHAOS ${Math.floor(g.chaos * 100)}%  ${g.chaos < 0.5 ? 'RAID AT 50' : 'BIG ONE AT 100'}`;
  const line = `LV ${mp.label || mp.n}  ${goal}`;
  drawText(ctx, line, 4, 22, g.dir.final ? PAL.red : PAL.rock3);
  if (mp.mode === 'chaos') {
    // the Chaos meter, with a tick at the 25-man
    const cx = 8 + textWidth('HOARD ' + fmt(g.points));
    ctx.fillStyle = PAL.ink; ctx.fillRect(cx - 1, 29, 44, 6);
    ctx.fillStyle = g.chaos >= 1 ? PAL.red : PAL.orange; ctx.fillRect(cx + 1, 31, Math.round(40 * Math.min(1, g.chaos)), 2);
    ctx.fillStyle = PAL.cream; ctx.fillRect(cx + 21, 30, 1, 4);
  }
  drawText(ctx, `HOARD ${fmt(g.points)}`, 4, 29, PAL.gold);

  if (realm) realms.life(ctx, b, drawText, g.look, view.portrait);
  else if (ashen) crown.life(ctx, b, drawText);
  else if (sugar) {
    drawText(ctx, b.name, W - 4, 3, '#ffffff', { align:'right' });
    const frac = Math.max(0, Math.min(1,b.hp/b.maxhp));
    ctx.save(); ctx.translate(W-91,9);
    ctx.beginPath(); ctx.roundRect(0,0,86,7,4);
    ctx.fillStyle = '#581c64'; ctx.fill(); ctx.lineWidth = .8; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = b.ward > 0 ? '#34aef0' : frac < .25 ? '#e83045' : '#ff438d';
    ctx.fillRect(0,0,86*frac,7);
    ctx.fillStyle = '#ffffff80'; ctx.fillRect(0,1,86*frac,1.6);
    if (b.flash > 0) { ctx.fillStyle = 'white'; ctx.fillRect(86*frac-1,0,1,7); }
    if (b.ward > 0) { ctx.fillStyle = '#8afff9'; ctx.fillRect(86,5,-86*b.ward/b.maxhp,2); }
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(1,9); ctx.bezierCurveTo(-11,2,-3,-5,1,0); ctx.bezierCurveTo(5,-5,13,2,1,9);
    ctx.fillStyle = '#f62178'; ctx.fill(); ctx.stroke(); ctx.restore();
    drawText(ctx, Math.ceil(b.hp)+' / '+b.maxhp, W-4, 17, '#fff', {align:'right'});
    if (b.ward > 0) drawText(ctx, 'WARD '+Math.ceil(b.ward), W-91, 17, '#8afff9');
  }
  else {
    // the target frame, as the adventurers see it
    drawText(ctx, b.name, W - 4, 3, PAL.cream, { align: 'right', serif: true });
    const bw = 86, bx = W - 6 - bw, by = 10;
    ctx.fillStyle = PAL.ink; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.strokeStyle = '#e3ad65'; ctx.lineWidth = .38; ctx.strokeRect(bx - .5, by - .5, bw + 1, 6);
    ctx.fillStyle = PAL.hpBg; ctx.fillRect(bx, by, bw, 5);
    // jade while healthy, yellow in the middle, red when low; blue for as long as a bone priest's ward is soaking hits
    const fw = Math.max(0, bw * b.hp / b.maxhp), fr = b.hp / b.maxhp;
    const [lo, hi] = b.ward > 0 ? ['#2a5a9a', '#6ab0ff'] : fr > 0.6 ? ['#137268', '#57dab0'] : fr > 0.3 ? ['#b46529', '#ffca71'] : ['#9b2d24', '#ff6240'];
    ctx.fillStyle = lo; ctx.fillRect(bx, by, fw, 5);
    ctx.fillStyle = hi; ctx.fillRect(bx, by, fw, 3);
    if (b.flash > 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx + fw - 1, by, 1, 5); }
    // the ward sits over the right-hand end of the bar, in blue
    const ww = b.ward > 0 ? Math.max(1, Math.round(bw * b.ward / b.maxhp)) : 0;
    if (ww) { ctx.fillStyle = PAL.frost; ctx.fillRect(bx + bw - ww, by, ww, 2); }
    ctx.fillStyle = PAL.ink;
    for (let i = 1; i < 10; i++) ctx.fillRect(bx + i * bw / 10, by + 3, .35, 2);
    for (const x of [bx - .5, bx + bw + .5]) {
      diamond(ctx, x, by + 2.5, 2.6, PAL.gold);
      diamond(ctx, x, by + 2.5, 1.6, '#79201f');
    }
    const hpS = `${Math.ceil(b.hp)} / ${b.maxhp}`;
    drawText(ctx, hpS, W - 4, 17, PAL.rock3, { align: 'right' });
    if (ww) { const ws = `WARD ${Math.ceil(b.ward)}`; drawText(ctx, ws, bx, 17, PAL.frost); }
  }

  // Patrol and time sit on dark tabs over the foreground.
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
  const n = 6, bs = 14, gap = 3, x0 = Math.round(W / 2 - (n * bs + (n - 1) * gap) / 2), y0 = 158;
  const rail = n * bs + (n - 1) * gap;
  if (!realm && !ashen) backing(ctx, x0 - 3, y0 - 2, rail + 6, 24, .75);
  ctx.fillStyle = sugar ? '#fff0fc' : '#ba8f5d'; ctx.fillRect(x0 - 3, y0 - 2, rail + 6, .32);
  for (const x of [x0 - 3, x0 + rail + 3]) diamond(ctx, x, y0 - 1.84, 1.34, PAL.gold);
  [...g.slots.slice(0, 5).map(k => k === 'roar' ? null : k), spaceKey(g)].forEach((k, i) => {
    const x = x0 + i * (bs + gap), key = i < 5 ? SLOT_KEYS[i] : KEY_HINT.space;
    const cd = k ? b.cd[k] : 0, ready = k && cd <= 0 && !b.dead;
    drawSlot(ctx, x, y0, k, ready, k && b.act?.kind === k);
    if (cd > 0) {
      const h = Math.ceil((bs - 2) * cd / g.abil[k].cd);
      ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.6; ctx.fillRect(x + 1, y0 + 1, bs - 2, h); ctx.globalAlpha = 1;
      if (cd > 1) drawText(ctx, String(Math.ceil(cd)), x + bs / 2 + 1, y0 + 5, PAL.cream, { align: 'center' });
    }
    drawText(ctx, key, x + bs / 2, y0 + bs + 1, k ? PAL.cream : PAL.rock2, { align: 'center' });
  });
  if (b.haste > 0) { drawText(ctx, 'ZOOMIES', x0 - 4, 163, PAL.gold, { align: 'right' }); }

  const climber = g.units.find(u => u.role === 'rider' && u.state === 'climb');
  if (climber && !b.dead) { const cs = `HE IS IN YOUR FUR! SHAKE! [${KEY_HINT.shake}]`; backing(ctx, W / 2 - textWidth(cs) / 2 - 4, 148, textWidth(cs) + 8, 11); }
  if (climber && !b.dead) drawText(ctx, `HE IS IN YOUR FUR! SHAKE! [${KEY_HINT.shake}]`, W / 2, 151, PAL.gold, { align: 'center', alpha: blink ? 1 : 0.55 });
  else if (b.taunt) { drawText(ctx, 'TAUNTED', W / 2, 151, PAL.red, { align: 'center' }); }

  if (ban) {
    const a = ban.a;
    drawText(ctx, g.banner.s, W / 2, 34, PAL.cream, { scale: 2, align: 'center', alpha: a });
    if (g.banner.sub) drawText(ctx, g.banner.sub, W / 2, 48, PAL.rock4, { align: 'center', alpha: a });
  }
}

export function drawCursor(ctx, mx, my, g) {
  ctx.save();
  ctx.translate(mx, my);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.moveTo(0, 1.4); ctx.lineTo(-.62, 3.2); ctx.lineTo(0, 5); ctx.lineTo(.62, 3.2); ctx.closePath();
    ctx.rotate(Math.PI / 2);
  }
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = .8; ctx.stroke();
  ctx.fillStyle = g.boss.act ? PAL.gold : PAL.cream; ctx.fill();
  diamond(ctx, 0, 0, .55, PAL.gold);
  ctx.restore();
}

function bubble(ctx, s, x, y, bg, fg, alpha, occupied) {
  ctx.save(); ctx.font = 'bold 21px "Segoe UI", sans-serif';
  const w = Math.min(textWidth(s) + 1, ctx.measureText(String(s).toUpperCase()).width / 4);
  ctx.restore();
  const bx = Math.max(2, Math.min(W - w - 6, Math.round(x - w / 2 - 2)));
  let by = Math.max(2, Math.round(y));
  // A raid can shout several lines at the same time. Stack the overlapping
  // ones, keeping each tail aligned with its speaker.
  while (by >= 11 && occupied.some(r => bx < r.end && bx + w + 4 > r.start && Math.abs(by - r.y) < 9)) by -= 9;
  occupied.push({ start: bx, end: bx + w + 4, y: by });
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = bg; ctx.fillRect(bx, by, w + 4, 7);
  diamond(ctx, Math.round(x), by + 7, 1.6, bg);
  ctx.globalAlpha = 1;
  drawText(ctx, s, bx + 2 + w / 2, by + 1, fg, { align: 'center', shadow: false, alpha });
  return by;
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
      if (p.z < 1) drawText(ctx, s, p.x, p.y - 1, PAL.cream, { align: 'center', serif: true, alpha: .78, scale: .84 });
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
  const occupied = [];
  for (const k of g.barks) {
    const a = k.t < 0.1 ? k.t / 0.1 : k.t > k.life - 0.3 ? (k.life - k.t) / 0.3 : 1;
    // (a horse guy up in the fur talks from above the boss's back, so his bubble doesn't sit on top of him)
    const u = k.u, onFoot = u && u.role === 'rider' ? (u.mounted ? HEAD.rider : u.state === 'climb' ? HEAD.boss + 6 : HEAD.unit) : HEAD.unit;
    const p = P(k.x, onFoot + 2, k.y);
    if (p.z > 1) continue;
    bubble(ctx, k.s, p.x, p.y - 10, PAL.ink, PAL.cream, a, occupied);
  }
  if (g.thought && !b.dead) {
    const t = g.thought, a = t.t < 0.2 ? t.t / 0.2 : t.t > 2.1 ? (2.4 - t.t) / 0.3 : 1;
    const p = P(b.x, HEAD.boss, b.y);
    if (p.z < 1) {
      const y = bubble(ctx, t.s, p.x, p.y - 12, PAL.cream, PAL.ink, a, occupied);
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = PAL.cream;
      ctx.fillRect(Math.round(p.x) + 1, y + 9, 1, 1);
      ctx.globalAlpha = 1;
    }
  }
}

// render3d leaves notes here for the overlay (the TomTom label)
export const view3d = { markerLabel: null };
