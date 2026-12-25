// Draws a game state into a 320×180 buffer. Everything lands on whole pixels.

import { PAL, drawText, textWidth, ICONS, makeBossSprites, bossKey, coatRamp, BOSS_DIRS, BOSS_SIZE, tinted, hash, newCanvas } from './art.js';
import { W, H, LEASH, CLASS, ADDS, SLOT_KEYS, KEY_HINT, RAID_LAPS, FINAL_LAPS, BALL, angDiff, pathDist, pathNearest, zoneFace, beamEnd, destRock, spaceKey, sigilGlow, SCENE } from './world.js';
import { LEVELS } from './levels/index.js';
import { KINDS, CRITTERS } from './props.js';

// what the levels know how to draw: their props, animals, adds and the animals' bodies
const PROP_ART = Object.assign({}, ...LEVELS.map(L => L.art?.props || {}));
const CRITTER_ART = Object.assign({}, ...LEVELS.map(L => L.art?.critters || {}));
const LEVEL_ADD_ART = Object.assign({}, ...LEVELS.map(L => L.art?.adds || {}));
const CORPSE_ART = Object.assign({}, ...LEVELS.map(L => L.art?.corpses || {}));
// the camera for this frame (world pixels of the screen's top-left), and a sprite cache the level art can use
const VIEW = { x: 0, y: 0 };
// Painting sprites pixel by pixel is slow, and a toppling tower can ask for dozens at once, so each frame gets a few
// milliseconds of it. Past that, a missing sprite borrows the last one painted with the same name prefix and size
// ('cb|castle_wall|…' → 'cb|castle_wall') and gets painted properly on a later frame.
const sprites = new Map(), similar = new Map();
let spriteBudget = 0;
function sprite(key, w, h, paint) {
  let c = sprites.get(key);
  if (c) return c;
  const pre = key.split('|', 2).join('|') + '#' + w + 'x' + h;
  if (spriteBudget <= 0 && similar.has(pre)) return similar.get(pre);
  const t0 = performance.now();
  c = newCanvas(w, h); paint(c.getContext('2d'));
  sprites.set(key, c); similar.set(pre, c);
  spriteBudget -= performance.now() - t0;
  return c;
}
const onScreen = (x, y, m = 30) => x > VIEW.x - m && x < VIEW.x + W + m && y > VIEW.y - m && y < VIEW.y + H + m;

const TAU = Math.PI * 2;

function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const s = t => t * t * (3 - 2 * t);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  const u = s(xf), v = s(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// each map's ground, path, trees and flowers
const THEME_PAL = {
  clearing: { grass: [PAL.grass0, PAL.grass1, PAL.grass2, PAL.grass3], tuft: [PAL.tuft, PAL.tuftHi], canopy: [PAL.canopy0, PAL.canopy1, PAL.canopy2, PAL.canopy3],
    dirt: [PAL.dirt0, PAL.dirt1, PAL.dirt2, PAL.dirt3], flowers: [PAL.cream, PAL.yellow, PAL.pink, PAL.frost] },
  autumn: { grass: ['#3a2a16', '#4a3519', '#5c4220', '#6e5126'], tuft: ['#8a5a22', '#b06f26'], canopy: ['#1c0e08', '#4a1a0e', '#7a2c12', '#b0501c'],
    dirt: ['#33251a', '#4a3825', '#5e4830', '#72583a'], flowers: [PAL.gold, PAL.red, PAL.orange] },
  ash: { grass: ['#24221e', '#2c2a25', '#35322c', '#3f3b34'], tuft: ['#4a463e', '#5a554b'], canopy: ['#0b0a09', '#161412', '#211e1b', '#2e2a25'],
    dirt: ['#1a1714', '#26221e', '#322d27', '#3e3830'], flowers: ['#ff6a2a', '#ffb02e', '#c0392b'] },
  snow: { grass: ['#aab8c3', '#bccad4', '#cfdbe3', '#e2eaf0'], tuft: ['#93a5b3', '#a3b4c1'], canopy: ['#0b1812', '#13261d', '#1d382a', '#dfe8ee'],
    dirt: ['#6e6459', '#83786b', '#968a7c', '#a99d8e'], flowers: ['#ffffff', '#9fd8ff'] },
};


let calm = false;   // Settings: screen shake off, for every renderer on the page
export function setCalm(on) { calm = on; }

export function createRenderer() {
  const buf = newCanvas(W, H), ctx = buf.getContext('2d');
  const shadow = makeShadow();
  let trail = newCanvas(W, H), tctx = trail.getContext('2d');
  let boss = null, bg = null, fg = null, bgFor = null, bossDrawn = null;

  function render(g, view = {}) {
    if (!boss || boss.key !== bossKey(g.look)) boss = makeBossSprites(g.look);
    const m = g.map, art = m.level.art || {};
    if (bgFor !== m) {
      bg = m.mode === 'patrol' ? makeBackground(m) : makeGround(m);
      if (art.decorate && !m.plain) art.decorate(bg.getContext('2d'), m, H_ART);
      fg = art.canopy ? makeForeground(m.theme.id) : null;
      bgFor = m;
      trail = newCanvas(m.w, m.h); tctx = trail.getContext('2d');
    }
    VIEW.x = Math.round(g.cam.x); VIEW.y = Math.round(g.cam.y);
    spriteBudget = 6;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    const s = g.shake > 0 && !calm ? Math.ceil(g.shake * 4) : 0;
    const ox = s ? ((Math.floor(g.t * 40) % 2) ? s : -s) : 0, oy = s ? ((Math.floor(g.t * 33) % 2) ? s : -s) * 0.6 : 0;
    ctx.fillStyle = PAL.night; ctx.fillRect(0, 0, W, H);
    ctx.translate(Math.round(ox) - VIEW.x, Math.round(oy) - VIEW.y);
    // a map that goes all the way round (the City Wall) is drawn once per lap the screen can see
    // (and one that goes round up and down too, the secret level, once per lap each way)
    const laps = m.wrapW ? [Math.floor(VIEW.x / m.wrapW), Math.floor((VIEW.x + W) / m.wrapW)] : [0, 0];
    const lapsY = m.wrapH ? [Math.floor(VIEW.y / m.wrapH), Math.floor((VIEW.y + H) / m.wrapH)] : [0, 0];
    const tiles = img => { for (let j = lapsY[0]; j <= lapsY[1]; j++) for (let k = laps[0]; k <= laps[1]; k++) ctx.drawImage(img, k * (m.wrapW || 0), j * (m.wrapH || 0)); };
    tiles(bg);
    // scorch marks are painted into the persistent ground layer once
    const wrapped = (v, n) => n ? ((v % n) + n) % n : v;
    for (const a of g.ashes) if (!a.stamped) { a.stamped = true; stampAsh(tctx, m.wrapW || m.wrapH ? { ...a, x: wrapped(a.x, m.wrapW), y: wrapped(a.y, m.wrapH) } : a); }
    if (g.ashes.length) tiles(trail);

    if (g.water) drawWater(ctx, g);
    art.under?.(ctx, g, H_ART);
    for (const i of g.ice) drawIce(ctx, i, g);
    drawFires(ctx, g);
    drawTelegraph(ctx, g);
    for (const c of g.corpses) if (onScreen(c.x, c.y)) drawCorpse(ctx, c);
    for (const r of g.rings) if (r.col !== 'slash') drawRing(ctx, r);
    const patrol = m.mode === 'patrol' && !m.plain;
    if (patrol && !g.clear) drawMarker(ctx, g, false);

    // y-sorted: adventurers, loose horses, adds, the boss
    const list = [];
    for (const u of g.units) {
      if (u.wallEntry) {
        list.push({ y: u.y + u.wallEntry.z, f: () => drawWallEntry(ctx, u, g) });
        continue;
      }
      if (u.role === 'rider') {
        if (!u.mounted) list.push({ y: u.horse.y, f: () => drawHorse(ctx, u.horse.x, u.horse.y, u.horse.face, u.horse.walk, false, g.t) });
        if (u.state !== 'climb') list.push({ y: u.y, f: () => drawRider(ctx, u, g) });
      } else list.push({ y: u.y, f: () => drawUnit(ctx, u, g) });
    }
    for (const p of g.parts) if (p.horse) list.push({ y: p.y, f: () => drawHorse(ctx, p.x, p.y, p.face, p.walk, false, g.t) });
    for (const a of g.adds) list.push({ y: a.y, f: () => drawAdd(ctx, a, g) });
    // scenery: fallen things lie under everybody, standing things sort by their foot
    for (const p of g.props) {
      if (p.state === 'gone' || !onScreen(p.x, p.y, 40)) continue;
      const draw = PROP_ART[p.kind];
      if (!draw) continue;
      if (p.state === 'carried') continue;   // (rubble in the boss's mouth is drawn last of all, over everything)
      const sy = p.state === 'down' ? p.y - 40 : p.y + (p.h ? p.h / 2 : 0) + (p.sortY || 0);
      list.push({ y: sy, f: () => { draw(ctx, p, g, H_ART); if (p.burning) drawFlames(ctx, p, g.t); } });
    }
    if (g.loot?.length) for (const l of g.loot) if (onScreen(l.x, l.y, 8)) list.push({ y: l.y - (l.z > 0 ? 0 : 30), f: () => drawLoot(ctx, l, g.t) });
    if (g.stuck?.length) for (const o of g.stuck) if (onScreen(o.x, o.y, 12)) list.push({ y: o.y, f: () => drawLanded(ctx, o) });
    for (const c of g.critters) if (onScreen(c.x, c.y)) list.push({ y: c.y, f: () => drawCritterNow(ctx, c, g) });
    if (g.balls) for (const o of g.balls) if (onScreen(o.x, o.y, 8)) list.push({ y: o.y + 1, f: () => drawBall(ctx, o, g) });
    list.push({ y: g.boss.y + 2, f: () => drawBoss(ctx, g) });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.f();
    if (g.balls && g.balls.length) drawBallLight(ctx, g);
    for (const u of g.units) if (u.role === 'rider' && u.state === 'climb') drawClimber(ctx, u, g);
    art.over?.(ctx, g, H_ART);
    if (patrol && !g.clear) drawMarker(ctx, g, true);

    drawBeam(ctx, g);
    if (g.drains?.length) for (const d of g.drains) drawDrain(ctx, d, g);
    for (const o of g.bolts) drawBolt(ctx, o);
    if (g.shots?.length) for (const o of g.shots) drawShot(ctx, o);
    if (g.scene) drawScene(ctx, g, H_ART);
    for (const r of g.rings) if (r.col === 'slash') drawSlash(ctx, r);
    for (const p of g.parts) if (!p.horse && onScreen(p.x, p.y, 4)) drawPart(ctx, p);
    if (fg) ctx.drawImage(fg, VIEW.x, VIEW.y);
    drawSmoke(ctx, g);
    if (g.steam) for (const s of g.steam) if (onScreen(s.x, s.y, 20)) drawSteam(ctx, s);
    for (const o of g.ghosts) drawGhost(ctx, o);
    if (g.boss.carry?.state === 'carried') drawCarried(ctx, g);
    for (const t of g.texts) {
      const k = t.t / t.life, a = k > 0.7 ? (1 - k) / 0.3 : 1;
      drawText(ctx, t.s, t.x, t.y - k * 10, t.col, { align: 'center', alpha: a });
    }
    for (const k of g.barks) drawBark(ctx, k);
    if (g.thought && !g.boss.dead) drawThought(ctx, g);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!view.bare) drawBlood(ctx, g);
    if (!view.bare) drawHud(ctx, g, view);
    if (view.cursor) drawCursor(ctx, view.mx, view.my, g);
    return buf;
  }

  function drawBoss(ctx, g) {
    const b = g.boss;
    const a = ((b.face % TAU) + TAU) % TAU;
    const dir = Math.round(a / TAU * BOSS_DIRS) % BOSS_DIRS;
    const act = b.act;
    const mouth = act && (act.kind === 'breath' || act.kind === 'roar' || act.kind === 'beam' || act.kind === 'summon') ? 1 : 0;
    let frame = b.moving ? Math.floor(b.walk / 2.2) % 4 : 0;
    let lift = 0, jx = 0;
    if (act?.kind === 'stomp' && !act.fired) lift = -Math.round(act.t / g.abil.stomp.wind * 3);
    if (act?.kind === 'charge' && !act.fired) jx = -Math.round(Math.cos(b.face) * 2);
    if (act?.kind === 'charge' && act.z > 0) lift = -Math.round(act.z);   // the leap back; the shadow stays on the ground
    if (act?.kind === 'shake') { jx = (Math.floor(act.t * 30) % 2) ? 1 : -1; frame = Math.floor(act.t * 20) % 4; }
    if (act?.kind === 'beam' && !act.fired) jx = (Math.floor(act.t * 24) % 2) ? 1 : 0;
    // pinned by a ballista bolt it struggles on the spot; dropping into a level it falls from the sky
    if (b.pinned > 0) { jx = (Math.floor(g.t * 14) % 3) - 1; frame = Math.floor(g.t * 9) % 4; }
    if (b.stunT > 0) jx = (Math.floor(g.t * 6) % 2) ? 1 : -1;
    if (b.z > 0) lift -= Math.round(b.z);
    const sc = b.scale ?? 1;
    if (sc < 0.999) {
      // sucked down into a cutscene's crater: smaller and smaller, and spinning
      if (sc <= 0.02) return;
      const spr = boss.get(Math.floor(g.t * 12) % BOSS_DIRS, 0), S = Math.max(1, Math.round(BOSS_SIZE * sc));
      ctx.drawImage(spr, Math.round(b.x - S / 2), Math.round(b.y - S / 2), S, S);
      ctx.globalAlpha = 0.5 * (1 - sc); ctx.drawImage(tinted(spr, g.scene?.kind === 'mino' ? '#b04aff' : '#2a4aff'), Math.round(b.x - S / 2), Math.round(b.y - S / 2), S, S); ctx.globalAlpha = 1;
      return;
    }
    const x = Math.round(b.x) - BOSS_SIZE / 2 + jx, y = Math.round(b.y) - BOSS_SIZE / 2;
    ctx.globalAlpha = b.z > 0 ? Math.max(0.1, 0.4 - b.z / 200) : 0.4;
    ctx.drawImage(shadow, Math.round(b.x) - 14, Math.round(b.y) - 9);
    ctx.globalAlpha = 1;
    if (b.pin) drawPin(ctx, b, false);
    // zoomies leave afterimages
    if (b.haste > 0 && b.moving) {
      const back = boss.get(dir, frame);
      ctx.globalAlpha = 0.18; ctx.drawImage(tinted(back, PAL.gold), x - Math.round(Math.cos(b.face) * 6), y - Math.round(Math.sin(b.face) * 6));
      ctx.globalAlpha = 1;
    }
    const spr = boss.get(dir, mouth * 4 + frame);
    if (b.evade) ctx.globalAlpha = (Math.floor(g.t * 12) % 2) ? 0.55 : 0.85;
    ctx.drawImage(spr, x, y + lift);
    bossDrawn = { spr, x, y: y + lift, a: dir / BOSS_DIRS * TAU };
    if (b.dead) { ctx.globalAlpha = Math.min(0.6, b.deadT * 0.4); ctx.drawImage(tinted(spr, PAL.rock0), x, y); }
    else if (b.flash > 0) { ctx.globalAlpha = 0.55; ctx.drawImage(tinted(spr, '#ffffff'), x, y + lift); }
    else if (act?.kind === 'beam') { ctx.globalAlpha = act.fired ? 0.35 : Math.min(0.6, act.t / g.abil.beam.wind * 0.6) * (0.6 + 0.4 * Math.sin(g.t * 40)); ctx.drawImage(tinted(spr, PAL.beam), x, y + lift); }
    else if (act?.kind === 'summon') { ctx.globalAlpha = 0.3; ctx.drawImage(tinted(spr, PAL.shadow), x, y + lift); }
    ctx.globalAlpha = 1;
    // a taunt is a tether to the tank who did it
    if (b.taunt && !b.dead) {
      const u = b.taunt.u, n = Math.ceil(Math.hypot(u.x - b.x, u.y - b.y) / 2);
      ctx.fillStyle = PAL.red;
      for (let i = 1; i < n; i++) if ((i + Math.floor(g.t * 20)) % 3) ctx.fillRect(Math.round(b.x + (u.x - b.x) * i / n), Math.round(b.y + (u.y - b.y) * i / n), 1, 1);
    }
    // arrows stuck in the hide, and the ballista bolt holding it down
    if (b.arrows?.length) drawStuck(ctx, b, lift);
    if (b.pin) drawPin(ctx, b, true);
    // the weak spot on the back: there only while the horse guy is about (or due), and it flares when he is up there
    const glow = b.dead ? 0 : sigilGlow(g);
    if (glow > 0) {
      const c = Math.cos(b.face), sn = Math.sin(b.face);
      const sx = Math.round(b.x - 4 * c), sy = Math.round(b.y - 4 * sn) + lift;
      const climbed = glow >= 1 && g.units.some(u => u.role === 'rider' && u.state === 'climb');
      const pulse = climbed ? (Math.floor(g.t * 8) % 2) : (Math.sin(g.t * (2 + glow * 3)) > 0.2 ? 1 : 0);
      ctx.fillStyle = PAL.sigil;
      ctx.globalAlpha = (climbed ? 0.9 : 0.55 + pulse * 0.3) * glow;
      ctx.fillRect(sx, sy, 1, 1);
      if (pulse) { ctx.globalAlpha *= 0.5; ctx.fillRect(sx - 1, sy, 1, 1); ctx.fillRect(sx + 1, sy, 1, 1); ctx.fillRect(sx, sy - 1, 1, 1); ctx.fillRect(sx, sy + 1, 1, 1); }
      ctx.globalAlpha = 1;
    }
    // the bone priests' ward: a see-through blue bubble with a soft glow, brighter the fuller it is
    if (b.ward > 0 && !b.dead) {
      const k = Math.min(1, b.ward / (b.maxhp * 0.1)), beat = 0.85 + 0.15 * Math.sin(g.t * 3);
      const wx = Math.round(b.x) - WARD_R - 4, wy = Math.round(b.y) - 1 - WARD_R - 4 + lift;
      ctx.globalAlpha = (0.3 + 0.3 * k) * beat; ctx.drawImage(wardSprite(true), wx, wy);
      ctx.globalAlpha = (0.55 + 0.45 * k) * beat; ctx.drawImage(wardSprite(false), wx, wy);
      if (b.wardHit > 0) { ctx.globalAlpha = 0.5; ctx.drawImage(tinted(wardSprite(false), '#ffffff'), wx, wy); }
      ctx.globalAlpha = 1;
    }
  }

  // the lump of rubble in the boss's mouth: held at the very tip of the snout as drawn, on top of everything
  function drawCarried(ctx, g) {
    const p = g.boss.carry, d = bossDrawn, draw = PROP_ART[p.kind];
    if (!d || !draw) return;
    const t = snoutTip(d.spr, d.a), c = Math.cos(d.a), s = Math.sin(d.a);
    ctx.save();
    ctx.translate(Math.round(d.x + t.x - c * 1.5 - p.x), Math.round(d.y + t.y - s * 1.5 - p.y));
    draw(ctx, p, g, H_ART);
    ctx.restore();
  }

  function reset() { tctx.clearRect(0, 0, W, H); }

  return { buf, render, reset };
}

// a still of the boss for the store: one look, one heading, drawn at 1 px per pixel
const previews = new Map();
export function bossPreview(look, dir, frame = 0) {
  const k = bossKey(look);
  if (!previews.has(k)) previews.set(k, makeBossSprites(look));
  return previews.get(k).get(dir, frame);
}

// Settings' look at a destination marker: a rock wearing it, in a canvas the size of the boss preview
let markerCv = null;
export function markerPreview(style, t) {
  markerCv ||= newCanvas(BOSS_SIZE, BOSS_SIZE);
  const c = markerCv.getContext('2d'), x = 28, y = 40;
  c.clearRect(0, 0, BOSS_SIZE, BOSS_SIZE);
  markerAt(c, style, x, y, t, false, null);
  drawRock(c, x, y, 6.2, 1, 3);
  markerAt(c, style, x, y, t, true, '42 M');
  return markerCv;
}

// ------------------------------------------------------------------------------------------------ level art support

// what level art gets to draw with
const H_ART = { px: (ctx, x, y, c) => px(ctx, x, y, c), PAL, hash, vnoise, drawText, sprite, tinted, ring: (...a) => ring(...a), textWidth, VIEW, W, H };

// a level's whole world, painted once by its ground() art
function makeGround(m) {
  const c = newCanvas(m.w, m.h), x = c.getContext('2d');
  x.fillStyle = PAL.grass1; x.fillRect(0, 0, m.w, m.h);
  m.level.art?.ground?.(x, m, H_ART);
  return c;
}

function stampAsh(c, a) {
  const R = Math.ceil(a.r) + 1;
  for (let py = -R; py <= R; py++) for (let qx = -R; qx <= R; qx++) {
    const inside = a.w ? Math.abs(qx) <= a.w / 2 + 1 && Math.abs(py) <= a.h / 2 + 1 : Math.hypot(qx, py) <= a.r;
    if (!inside) continue;
    const h = hash(qx + a.seed, py + Math.round(a.x));
    if (h < 0.25) continue;
    c.fillStyle = h > 0.92 ? '#5a5248' : h > 0.6 ? '#1c1814' : '#2a241e';
    c.fillRect(Math.round(a.x) + qx, Math.round(a.y) + py, 1, 1);
  }
}

// open water ripples; filled cells are a heap of rubble you can walk on
function drawWater(ctx, g) {
  const w = g.water, cs = w.cs, fr = Math.floor(g.t * 3);
  // (water that goes all the way round, the City Wall's moat, is drawn wherever the screen is, lap after lap)
  const c0 = w.wrap ? Math.floor(VIEW.x / cs) : Math.max(0, Math.floor(VIEW.x / cs)), c1 = w.wrap ? Math.ceil((VIEW.x + W) / cs) : Math.min(w.cols - 1, Math.ceil((VIEW.x + W) / cs));
  const r0 = Math.max(0, Math.floor(VIEW.y / cs)), r1 = Math.min(w.rows - 1, Math.ceil((VIEW.y + H) / cs));
  for (let r = r0; r <= r1; r++) for (let cc = c0; cc <= c1; cc++) {
    const c = w.wrap ? ((cc % w.cols) + w.cols) % w.cols : cc;
    const v = w.a[r * w.cols + c];
    if (!v) continue;
    const x = cc * cs, y = r * cs;
    if (v === 1) {
      ctx.fillStyle = (c + r) & 1 ? '#2a4a5e' : '#2e5266'; ctx.fillRect(x, y, cs, cs);
      if (hash(c + fr, r) > 0.8) { ctx.fillStyle = '#5f8ea6'; ctx.fillRect(x + (hash(c, r + fr) * cs | 0), y + (hash(r, c) * cs | 0), 2, 1); }
      // a dark lip where water meets land
      if (r > 0 && !w.a[(r - 1) * w.cols + c]) { ctx.fillStyle = '#16262e'; ctx.fillRect(x, y, cs, 1); }
    } else {
      for (let k = 0; k < 6; k++) { ctx.fillStyle = ['#6b6c63', '#55564f', '#7a5a3a', '#8f8f84', '#5a3d29', '#3f403a'][(hash(c * 7 + k, r) * 6) | 0]; ctx.fillRect(x + (hash(k, c + r * 31) * (cs - 1) | 0), y + (hash(c, k + r) * (cs - 1) | 0), 2, 2); }
      ctx.fillStyle = 'rgba(30,40,46,.35)'; ctx.fillRect(x, y, cs, cs);
    }
  }
}

// little flames licking up off anything that is burning
function drawFlames(ctx, p, t) {
  const w = p.w || p.r * 2 + 4, top = p.y - (p.state === 'up' ? (p.h ? p.h / 2 + 3 : 9) : 2);
  const fr = Math.floor(t * 12), n = Math.min(16, 3 + Math.floor(w / 2));
  for (let i = 0; i < n; i++) {
    const x = Math.round(p.x - w / 2 + hash(i + p.seed, fr) * w), y = Math.round(top + hash(i * 3, fr + p.seed) * 5);
    const h = hash(i, fr * 7 + p.seed);
    ctx.fillStyle = h > 0.75 ? PAL.fire3 : h > 0.4 ? PAL.fire2 : PAL.fire1;
    ctx.fillRect(x, y, 1, h > 0.5 ? 2 : 1);
  }
}

// an animal with no art of its own: a small coloured lump
function drawCritter(ctx, c) {
  const x = Math.round(c.x), y = Math.round(c.y);
  ctx.fillStyle = c.hitT > 0 ? '#ffffff' : PAL.brown; ctx.fillRect(x - 1, y - 2, 3, 2);
  px(ctx, x + c.fx, y - 3, PAL.ink);
}

// ------------------------------------------------------------------------------------------------ the ground

function makeBackground(m) {
  const T = THEME_PAL[m.theme.id];
  const c = newCanvas(W, H), x = c.getContext('2d');
  const so = m.seed % 1000;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const n = vnoise(px / 22 + so, py / 22) * 0.55 + vnoise(px / 7 + 40 + so, py / 7) * 0.3 + hash(px + so, py) * 0.2;
    const lvl = Math.max(0, Math.min(3, Math.floor(n * 3.4 - 0.35 + ((px + py) & 1) * 0.3)));
    x.fillStyle = T.grass[lvl];
    x.fillRect(px, py, 1, 1);
  }
  // the path, worn by a thousand years of pacing (the store's demo field has none)
  if (!m.plain) for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const d = m.df[py * W + px];
    const w = 5.2 + vnoise(px / 6 + so, py / 6) * 2.6;
    if (d > w + 1.5) continue;
    const n = vnoise(px / 3, py / 3) + hash(px * 3, py) * 0.4;
    if (d > w) { if (hash(px, py * 7) < 0.45) { x.fillStyle = T.dirt[0]; x.fillRect(px, py, 1, 1); } continue; }
    x.fillStyle = d > w - 1.3 ? T.dirt[0] : n > 1.05 ? T.dirt[3] : n > 0.7 ? T.dirt[2] : T.dirt[1];
    x.fillRect(px, py, 1, 1);
  }
  // tufts, pebbles, flowers
  let seed = 7 + m.n * 101;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 700; i++) {
    const px = Math.floor(r() * W), py = Math.floor(r() * H);
    if (!m.plain && m.df[py * W + px] < 9) continue;
    x.fillStyle = r() < 0.5 ? T.tuft[0] : T.tuft[1];
    x.fillRect(px, py, 1, 1);
    x.fillStyle = T.tuft[0]; x.fillRect(px + (r() < 0.5 ? -1 : 1), py + 1, 1, 1);
  }
  for (let i = 0; i < 60; i++) {
    const px = Math.floor(r() * W), py = Math.floor(r() * H);
    if (!m.plain && m.df[py * W + px] < 9) continue;
    x.fillStyle = T.flowers[Math.floor(r() * T.flowers.length)];
    if (m.n === 1 && px === 128 && py === 47) continue;   // it sat in the top of the H of THE HORSE SEEMS RELIEVED and made an A of it
    x.fillRect(px, py, 1, 1);
  }
  for (let i = 0; i < 40; i++) {
    const px = Math.floor(r() * W), py = Math.floor(r() * H);
    x.fillStyle = PAL.rock1; x.fillRect(px, py, 1, 1);
    x.fillStyle = PAL.rock0; x.fillRect(px + 1, py + 1, 1, 1);
  }
  if (m.plain) return c;
  const { A, B } = m;
  drawRock(x, Math.round(A.x), Math.round(A.y), 6.2, 1, 3);
  drawRock(x, Math.round(B.x), Math.round(B.y), 5.6, 2, 7);
  drawText(x, 'ROCK', A.x, A.y + 10, PAL.rock3, { align: 'center', alpha: 0.75 });
  drawText(x, 'OTHER ROCK', B.x, B.y + 10, PAL.rock3, { align: 'center', alpha: 0.75 });
  return c;
}

function drawRock(x, cx, cy, R, kind, sd) {
  const shapeR = a => R + (hash(Math.round((a + 4) * 3) + sd, sd) - 0.5) * 2.2 * (kind === 1 ? 1.4 : 0.8);
  const inside = (px, py) => { const dx = px - cx, dy = (py - cy) * (kind === 1 ? 1.15 : 1); return Math.hypot(dx, dy) < shapeR(Math.atan2(dy, dx)); };
  for (let py = cy - 12; py < cy + 12; py++) for (let px = cx - 12; px < cx + 12; px++) {
    if (inside(px - 2, py - 2) && !inside(px, py)) { x.fillStyle = 'rgba(10,14,8,.45)'; x.fillRect(px, py, 1, 1); }
  }
  for (let py = cy - 12; py < cy + 12; py++) for (let px = cx - 12; px < cx + 12; px++) {
    if (!inside(px, py)) continue;
    const edge = !inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1);
    const l = (-(px - cx) * 0.6 - (py - cy) * 0.8) / R + hash(px * 5, py * 3) * 0.35;
    let col = edge ? PAL.ink : l > 0.75 ? PAL.rock4 : l > 0.25 ? PAL.rock3 : l > -0.3 ? PAL.rock2 : PAL.rock1;
    if (!edge && kind === 2 && l < 0.1 && hash(px, py * 9) < 0.45) col = PAL.moss;
    x.fillStyle = col; x.fillRect(px, py, 1, 1);
  }
}

// a ring of tree canopies round the clearing, drawn over everything that walks under them
function makeForeground(theme) {
  const T = THEME_PAL[theme];
  const c = newCanvas(W, H), x = c.getContext('2d');
  const trees = [];
  let seed = 31 + theme.length * 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let px = -6; px < W + 10; px += 11 + r() * 7) { trees.push([px, -4 + r() * 6, 8 + r() * 6]); trees.push([px + 5, H + 3 - r() * 6, 8 + r() * 6]); }
  for (let py = 10; py < H; py += 12 + r() * 7) { trees.push([-5 + r() * 5, py, 8 + r() * 5]); trees.push([W + 5 - r() * 5, py + 6, 8 + r() * 5]); }
  const cover = new Float32Array(W * H), owner = new Int16Array(W * H).fill(-1);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    if (px > 26 && px < W - 26 && py > 22 && py < H - 22) continue;
    let best = 0;
    trees.forEach((t, i) => {
      const dx = px - t[0], dy = py - t[1], d = Math.hypot(dx, dy);
      const rr = t[2] + (hash(Math.round((Math.atan2(dy, dx) + 4) * 5) + i * 13, i) - 0.5) * 2.5;
      const v = 1 - d / rr;
      if (v > best) { best = v; owner[py * W + px] = i; }
    });
    cover[py * W + px] = best;
  }
  const on = (px, py) => px < 0 || py < 0 || px >= W || py >= H || cover[py * W + px] > 0;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px;
    if (cover[i] <= 0) continue;
    const t = trees[owner[i]];
    const edge = !on(px - 1, py) || !on(px + 1, py) || !on(px, py - 1) || !on(px, py + 1);
    const l = (-(px - t[0]) * 0.55 - (py - t[1]) * 0.8) / t[2] + (hash(px * 3 + 1, py * 5) - 0.5) * 0.5;
    x.fillStyle = edge ? PAL.ink : l > 0.55 ? T.canopy[3] : l > 0 ? T.canopy[2] : l > -0.5 ? T.canopy[1] : T.canopy[0];
    x.fillRect(px, py, 1, 1);
  }
  return c;
}

function makeShadow() {
  const c = newCanvas(28, 22), x = c.getContext('2d');
  x.fillStyle = PAL.ink;
  for (let py = 0; py < 22; py++) for (let px = 0; px < 28; px++) {
    const dx = (px + 0.5 - 14) / 13, dy = (py + 0.5 - 12) / 10;
    if (dx * dx + dy * dy < 1) x.fillRect(px, py, 1, 1);
  }
  return c;
}

// ------------------------------------------------------------------------------------------------ world bits


// Ice Floor: a faint frost over the whole patch (where it slows), and on it a snowflake, six arms each branching and
// branching again, around a hexagonal plate. Built once per patch into a canvas. Where the patch runs into a wall face
// (the level's iceWall hook gives the wall's foot and top at a column), what lies past the foot is folded up the face,
// stretched as a wall seen square-on is against the ground, and thinning as it climbs.
const ICE_UP = 1.5;
function flakeCanvas(i) {
  if (i.cv) return i.cv;
  const R = Math.ceil(i.r), D = R * 2 + 1, cv = newCanvas(D, D), c = cv.getContext('2d');
  const jit = k => 0.85 + hash(i.seed + k * 17, 3) * 0.3;   // the same for every arm: six-fold symmetric
  // one arm, along +x, mirrored about it: [x0, y0, x1, y1, half width] (-1: the arm itself, tapering)
  const segs = [[0, 0, R * 0.97, 0, -1]];
  [0.28, 0.45, 0.6, 0.74, 0.86].forEach((f, j) => {
    const L = R * (0.36 * (1 - f) + 0.05) * jit(j), x0 = R * f, ca = 0.5, sa = 0.866;
    segs.push([x0, 0, x0 + ca * L, sa * L, 0.5 + 0.6 * (1 - f)]);
    for (const [t, ang, k] of [[0.45, 0, 0.34], [0.45, 2.094, 0.22], [0.75, 0, 0.2]]) {
      const px = x0 + ca * L * t, py = sa * L * t, l = L * k * jit(j + 7);
      segs.push([px, py, px + Math.cos(ang) * l, py + Math.sin(ang) * l, 0.45]);
    }
  });
  const dseg = (px, py, q) => {
    const dx = q[2] - q[0], dy = q[3] - q[1], l2 = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((px - q[0]) * dx + (py - q[1]) * dy) / l2));
    return Math.hypot(px - q[0] - dx * t, py - q[1] - dy * t);
  };
  const plate = R * 0.15, rot = [0, 1, 2, 3, 4, 5].map(k => [Math.cos(-k * Math.PI / 3), Math.sin(-k * Math.PI / 3)]);
  const hexN = [0, 1, 2].map(k => [Math.cos(k * Math.PI / 3 + Math.PI / 6), Math.sin(k * Math.PI / 3 + Math.PI / 6)]);
  for (let py = -R; py <= R; py++) for (let px = -R; px <= R; px++) {
    const d = Math.hypot(px, py) / i.r;
    if (d > 1) continue;
    const h = hash(px * 3 + i.seed, py * 5);
    let best = 9;
    for (const [ca, sa] of rot) {
      const x = px * ca - py * sa, y = Math.abs(px * sa + py * ca);
      if (x < -2) continue;
      for (const q of segs) { const hw = q[4] < 0 ? 0.6 + 1.5 * (1 - Math.min(1, x / R)) : q[4]; const e = dseg(x, y, q) - hw; if (e < best) best = e; }
    }
    const hx = Math.max(...hexN.map(([nx, ny]) => Math.abs(px * nx + py * ny)));
    let col, al;
    if (best < -0.7) { col = '#ffffff'; al = 0.85; }
    else if (best < 0) { col = PAL.ice1; al = 0.72; }
    else if (Math.abs(hx - plate) < 0.8) { col = PAL.ice1; al = 0.6; }
    else if (hx < plate) { col = PAL.ice2; al = 0.5; }
    else if (best < 0.8) { col = PAL.ice0; al = 0.4; }
    else { if (d > 0.88 && h < (d - 0.88) * 6) continue; col = (px + py) & 1 ? PAL.ice0 : PAL.ice2; al = 0.17; }
    c.globalAlpha = al; c.fillStyle = col; c.fillRect(px + R, py + R, 1, 1);
  }
  return i.cv = cv;
}
function drawIce(ctx, i, g) {
  const fade = i.t < 0.2 ? i.t / 0.2 : i.t > i.life - 1.2 ? Math.max(0, (i.life - i.t) / 1.2) : 1;
  const cv = flakeCanvas(i), R = (cv.width - 1) / 2, x0 = Math.round(i.x) - R, y0 = Math.round(i.y) - R, D = cv.width;
  const wall = g.map.level?.iceWall;
  ctx.globalAlpha = fade;
  if (!wall) ctx.drawImage(cv, x0, y0);
  else for (let cx = 0; cx < D; cx++) {
    const f = wall(g, x0 + cx);
    const cut = f ? Math.min(D, Math.round(f.foot) - y0) : 0;   // rows of this column past the wall's foot
    if (cut <= 0) { ctx.drawImage(cv, cx, 0, 1, D, x0 + cx, y0, 1, D); continue; }
    if (cut < D) ctx.drawImage(cv, cx, cut, 1, D - cut, x0 + cx, y0 + cut, 1, D - cut);
    // up the face: depth past the foot becomes height, stretched, clipped at the top of the wall, fading as it climbs
    const room = Math.max(0, f.foot - f.top), n = Math.min(cut, Math.floor(room / ICE_UP));
    for (let k = 0; k < n; k += 2) {
      const m = Math.min(2, n - k);
      ctx.globalAlpha = Math.min(1, fade * 1.25 * (1 - (k / Math.max(1, room / ICE_UP)) * 0.45));
      ctx.drawImage(cv, cx, cut - k - m, 1, m, x0 + cx, Math.round(f.foot - (k + m) * ICE_UP), 1, Math.round(m * ICE_UP));
    }
    // a bright seam where the ice turns up the wall
    if (n > 0) { ctx.globalAlpha = fade * 0.6; ctx.fillStyle = PAL.ice1; ctx.fillRect(x0 + cx, Math.round(f.foot) - 1, 1, 1); }
    ctx.globalAlpha = fade;
  }
  // a glint or two
  const fr = Math.floor(g.t * 4);
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 6; k++) {
    if ((fr + k) % 3) continue;
    const an = k * Math.PI / 3, d = (0.3 + hash(i.seed + fr, k) * 0.6) * i.r;
    ctx.fillRect(Math.round(i.x + Math.cos(an) * d), Math.round(i.y + Math.sin(an) * d), 1, 1);
  }
  ctx.globalAlpha = 1;
  if (i.chunks) drawChunks(ctx, i, fade);
}
// the chunks of a hero shattered on the ice: a spreading pool of blood under each once it lands, and the chunk itself
// going from ice blue to blood red over what is left of the patch's life
function drawChunks(ctx, i, fade) {
  for (const c of i.chunks) {
    const x = Math.round(i.x + c.dx), y = Math.round(i.y + c.dy);
    const k = Math.min(1, (i.t - c.t0) / Math.max(0.5, i.life - c.t0));
    ctx.globalAlpha = fade;
    if (c.pool > 0) {
      const pr = c.pool * (1.5 + c.sz), n = Math.ceil(pr);
      ctx.fillStyle = PAL.blood;
      for (let py = -1; py <= 1; py++) for (let px = -n; px <= n; px++)
        if ((px * px) / (pr * pr + 0.01) + py * py * 0.8 <= 1 && hash(c.seed + px, py) < 0.85) ctx.fillRect(x + px, y + py + 1, 1, 1);
    }
    const lift = Math.round(c.z);
    if (lift) { ctx.fillStyle = 'rgba(8,10,6,.35)'; ctx.fillRect(x, y + 1, c.sz, 1); }
    ctx.fillStyle = mixHex('#9fd8ee', '#8a1a14', k); ctx.fillRect(x, y - lift, c.sz, c.sz);
    ctx.fillStyle = mixHex('#e8f8ff', '#c8302a', k); ctx.fillRect(x, y - lift, 1, 1);
  }
  ctx.globalAlpha = 1;
}
function mixHex(a, b, t) {
  const p = h => [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16)), A = p(a), B = p(b);
  return '#' + A.map((v, j) => Math.round(v + (B[j] - v) * t).toString(16).padStart(2, '0')).join('');
}
// a hero sealed in Ice Floor's block: clear ice round them, its outline bright on the lit sides, shrinking from the top
// and fading as it melts, with a puddle spreading under it
function drawIceBlock(ctx, u, g) {
  const k = Math.max(0, Math.min(1, u.encase / (u.encaseMax || 1)));
  const x = Math.round(u.x), y = Math.round(u.y) + 1, h = Math.max(2, Math.round(9 * (0.4 + 0.6 * k))), w = 7, L = x - 3, T = y - h;
  const a = 0.35 + 0.65 * k;
  ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = PAL.ice2; ctx.fillRect(L - 1, y, w + 2, 1);
  ctx.globalAlpha = 0.3 * a; ctx.fillStyle = PAL.ice1; ctx.fillRect(L, T, w, h);
  ctx.globalAlpha = 0.85 * a; ctx.fillStyle = '#ffffff'; ctx.fillRect(L, T, w, 1); ctx.fillRect(L, T, 1, h);
  ctx.fillStyle = PAL.ice2; ctx.fillRect(L + w - 1, T + 1, 1, h - 1); ctx.fillRect(L + 1, y - 1, w - 1, 1);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(L + 2, T + 2, 1, 1); if (h > 4) ctx.fillRect(L + 3, T + 3, 1, 1);
  if (k < 0.8 && Math.floor(g.t * 6 + u.id) % 4 === 0) { ctx.fillStyle = PAL.ice0; ctx.fillRect(L + 1 + (u.id % 5), y, 1, 1); }   // a drip
  ctx.globalAlpha = 1;
}

// the lightning beam: a white core, a cyan sheath and forks of lightning crawling along it
function drawBeam(ctx, g) {
  const b = g.boss, a = b.act;
  if (!a || a.kind !== 'beam' || !a.fired || b.dead) return;
  const e = beamEnd(g), c = Math.cos(b.face), s = Math.sin(b.face), w = g.abil.beam.width;
  const fr = Math.floor(g.t * 30);
  const fade = Math.min(1, (g.abil.beam.wind + g.abil.beam.dur - a.t) / 0.25);
  for (let l = 10; l < e.len; l += 0.7) {
    const bx = b.x + c * l, by = b.y + s * l;
    const wob = Math.sin(l * 0.3 + fr) * 0.6;
    for (let k = -w; k <= w; k += 0.7) {
      const px = Math.round(bx - s * (k + wob)), py = Math.round(by + c * (k + wob));
      const ak = Math.abs(k);
      ctx.globalAlpha = fade * (ak < 1.2 ? 1 : ak < w * 0.6 ? 0.8 : 0.35);
      ctx.fillStyle = ak < 1.2 ? '#ffffff' : ak < w * 0.6 ? PAL.beam : PAL.blue;
      ctx.fillRect(px, py, 1, 1);
    }
  }
  // the last level's side columns: as wide as the beam again on each side, and fainter, for half the damage
  if (g.abil.beam.side) {
    for (let l = 10; l < e.len; l += 1) {
      const bx = b.x + c * l, by = b.y + s * l;
      for (let k = w + 0.5; k <= w * 3; k += 1) for (let sd = -1; sd <= 1; sd += 2) {
        const px = Math.round(bx - s * k * sd), py = Math.round(by + c * k * sd);
        const h = hash(px * 3 + fr * 7, py * 5 + fr);
        if (((px + py + fr) & 1) && h < 0.975) continue;
        ctx.globalAlpha = fade * (h > 0.975 ? 0.7 : k > w * 3 - 1.5 ? 0.5 : 0.34);
        ctx.fillStyle = h > 0.975 ? PAL.spark : k > w * 3 - 1.5 ? PAL.beam : PAL.blue;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }
  // forks
  ctx.fillStyle = PAL.spark;
  for (let f = 0; f < 4; f++) {
    let l = (hash(fr, f) * 0.9 + 0.05) * e.len, k = 0;
    const side = hash(fr, f + 9) < 0.5 ? -1 : 1;
    for (let i = 0; i < 10; i++) {
      l += 1.5; k += side * (0.5 + hash(fr + i, f) * 1.5);
      ctx.globalAlpha = fade * 0.8;
      ctx.fillRect(Math.round(b.x + c * l - s * k), Math.round(b.y + s * l + c * k), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// what marks the rock you are walking to, in the style you picked at the store
function drawMarker(ctx, g, over) {
  const R = destRock(g), style = g.look.marker || 0;
  let label = null;
  if (style === 2 && over) {
    const b = g.boss, here = pathNearest(g.map, b.x, b.y), left = Math.max(0, Math.round(R === g.map.B ? g.map.len - here.s : here.s));
    label = left < 20 ? 'ARRIVE' : `${left} M`;
  }
  markerAt(ctx, style, Math.round(R.x), Math.round(R.y), g.t, over, label);
}
function markerAt(ctx, style, x, y, t, over, label) {
  if (style === 0) {
    if (!over) return;
    // twinkling four-point sparkles circling the rock
    for (let i = 0; i < 6; i++) {
      const a = t * 0.8 + i * TAU / 6, rr = 9 + Math.sin(t * 2 + i) * 2;
      const sx = Math.round(x + Math.cos(a) * rr), sy = Math.round(y - 3 + Math.sin(a) * rr * 0.6);
      const tw = (Math.sin(t * 6 + i * 1.7) + 1) / 2;
      ctx.globalAlpha = 0.4 + tw * 0.6;
      px(ctx, sx, sy, tw > 0.7 ? '#ffffff' : PAL.gold);
      if (tw > 0.45) { ctx.fillStyle = PAL.gold; ctx.fillRect(sx - 1, sy, 1, 1); ctx.fillRect(sx + 1, sy, 1, 1); ctx.fillRect(sx, sy - 1, 1, 1); ctx.fillRect(sx, sy + 1, 1, 1); }
      if (tw > 0.85) { ctx.globalAlpha = 0.5; ctx.fillRect(sx - 2, sy, 1, 1); ctx.fillRect(sx + 2, sy, 1, 1); ctx.fillRect(sx, sy - 2, 1, 1); ctx.fillRect(sx, sy + 2, 1, 1); }
    }
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 3);
    ring(ctx, x, y, 7, PAL.gold, ctx.globalAlpha);
    ctx.globalAlpha = 1;
  } else if (style === 1) {
    // a small black hole over the rock, eating the light around it
    const cy = y - 13;
    if (!over) { ctx.globalAlpha = 0.3; ctx.fillStyle = PAL.ink; for (let py = -9; py <= 9; py++) for (let qx = -11; qx <= 11; qx++) if ((qx / 11) ** 2 + (py / 9) ** 2 < 1 && (qx + py) & 1) ctx.fillRect(x + qx, cy + py, 1, 1); ctx.globalAlpha = 1; return; }
    for (let i = 0; i < 28; i++) {
      const a = t * (2.4 - (i % 3) * 0.4) + i * 0.7, rr = 5.5 + (i % 3) * 1.4;
      const sx = Math.round(x + Math.cos(a) * rr), sy = Math.round(cy + Math.sin(a) * rr * 0.45);
      px(ctx, sx, sy, i % 4 === 0 ? '#ffffff' : i % 2 ? PAL.orange : PAL.purple);
    }
    ctx.fillStyle = '#000000';
    for (let py = -3; py <= 3; py++) for (let qx = -3; qx <= 3; qx++) if (qx * qx + py * py <= 10) ctx.fillRect(x + qx, cy + py, 1, 1);
    ctx.globalAlpha = 0.6; ring(ctx, x, cy, 4, PAL.purple, 0.6); ctx.globalAlpha = 1;
  } else if (style === 2) {
    if (!over) return;
    // a sat-nav arrow bobbing over the rock, with the distance left along the path
    const by = y - 16 + Math.round(Math.sin(t * 4) * 1.5);
    const arrow = ['#######', '.#####.', '..###..', '...#...'];
    arrow.forEach((row, ry) => { for (let rx = 0; rx < 7; rx++) if (row[rx] === '#') { px(ctx, x - 3 + rx, by + ry, ry === 0 || rx === 0 || rx === 6 ? '#ffffff' : '#3a7bff'); } });
    ctx.fillStyle = PAL.ink; ctx.fillRect(x - 4, by - 1, 9, 1);
    drawText(ctx, label, x, by - 8, '#9fc4ff', { align: 'center' });
  } else if (style === 3) {
    if (!over) return;
    // a poor soul tied to a wooden cross above the rock
    const top = y - 22, sway = Math.round(Math.sin(t * 1.5) * 0.6);
    ctx.fillStyle = PAL.ink; ctx.fillRect(x - 1, top - 1, 3, 17); ctx.fillRect(x - 5, top + 2, 11, 3);
    ctx.fillStyle = PAL.horse; ctx.fillRect(x, top, 1, 15); ctx.fillRect(x - 4, top + 3, 9, 1);
    px(ctx, x + sway, top + 1, PAL.skin);                                // head, lolling
    ctx.fillStyle = PAL.white; ctx.fillRect(x - 1, top + 3, 3, 4);       // rags
    px(ctx, x - 3, top + 3, PAL.skin); px(ctx, x + 3, top + 3, PAL.skin); // hands
    px(ctx, x, top + 8, PAL.skin);
    if (Math.floor(t / 4) % 3 === 0 && (t % 4) < 1.6) drawText(ctx, 'HELP', x + 8, top - 2, PAL.cream, { alpha: 0.85 });
  } else if (style === 4) {
    // a disco ball on a string, throwing coloured light around the rock
    const by = y - 18;
    if (!over) {
      const cols = [PAL.pink, PAL.blue, PAL.gold, PAL.green, PAL.purple];
      for (let i = 0; i < 14; i++) {
        const a = t * 1.3 + i * 2.1, rr = 6 + (i * 7 % 13);
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.6), 2, 1);
      }
      ctx.globalAlpha = 1;
      return;
    }
    ctx.fillStyle = PAL.rock2; ctx.fillRect(x, by - 8, 1, 6);
    for (let py = -2; py <= 2; py++) for (let qx = -2; qx <= 2; qx++) {
      if (qx * qx + py * py > 5) continue;
      const lit = (qx + py + Math.floor(t * 8)) % 3 === 0;
      px(ctx, x + qx, by + py, lit ? '#ffffff' : (qx + py) & 1 ? PAL.rock3 : PAL.rock2);
    }
  }
}

// smoke (the clouds come from smoke.js). Each cloud is a cached dithered blob, one per radius step, density step and
// variant, drawn with an alpha that rises with density: thin smoke is see-through, only very dense smoke nearly solid.
const SMOKE_R = [2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 19, 22, 26, 30];
const SMOKE_COL = ['#3a3733', '#55514a', PAL.smoke, '#8a857a', '#aba69a', '#c9c4b6'];
const SMOKE_RGB = SMOKE_COL.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
function smokeSprite(R, db, v) {
  const S = 2 * R + 5;
  return sprite(`smoke|${R}|${db}|${v}`, S, S, c => {
    const img = c.createImageData(S, S), d = img.data, o = R + 2, dens = db / 4;
    // a billow: a middle lump and a ring of smaller lumps round it, each lit from the top left
    const L = [{ x: 0, y: 0, r: R * (R < 5 ? 1 : 0.64) + 0.5 }];
    if (R >= 5) {
      const n = 4 + v, a0 = v * 1.7 + R * 0.3;
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * TAU + (hash(i + R, v) - 0.5) * 0.6, r = R * (0.42 + hash(v, i * 7 + R) * 0.16);
        L.push({ x: Math.cos(a) * (R - r), y: Math.sin(a) * (R - r) * 0.85, r: r + 0.5 });
      }
    }
    // thin smoke gets a dithered, ragged rim; dense smoke is solid and darker in the middle
    const rim = 0.35 - 0.25 * dens;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - o, dy = y - o;
      let h = -1, lit = 0;
      for (const l of L) {
        const lx = dx - l.x, ly = dy - l.y, k = 1 - Math.hypot(lx, ly) / l.r;
        if (k > h) { h = k; lit = (-lx * 0.6 - ly * 0.8) / l.r; }
      }
      if (h < 0) continue;
      if (h < rim && BAYER[(y & 3) * 4 + (x & 3)] >= 0.35 + h / rim * 0.5) continue;
      const deep = 1 - Math.hypot(dx, dy) / (R + 0.5);
      let ci = 3 + Math.round(lit * 1.5) - (h < 0.12 ? 1 : 0) - Math.round(Math.max(0, deep) * dens * 2.2);
      if (hash(x * 3 + v, y * 5 + R) > 0.9) ci += 1;
      ci = Math.max(0, Math.min(5, ci));
      const i = (y * S + x) * 4, col = SMOKE_RGB[ci];
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
}
function drawSmoke(ctx, g) {
  const cs = g.smoke?.clouds;
  if (!cs || !cs.length) return;
  for (const c of cs) {
    if (!onScreen(c.x, c.y, c.r + 4)) continue;
    const dn = Math.min(1, c.m / (c.r * c.r));
    let R = SMOKE_R[0];
    for (const r of SMOKE_R) if (Math.abs(r - c.r) < Math.abs(R - c.r)) R = r;
    const spr = smokeSprite(R, Math.min(4, Math.round(dn * 4)), c.v);
    const born = (c.age < 0.35 ? c.age / 0.35 : 1) * Math.min(1, (dn - 0.045) / 0.06);
    ctx.globalAlpha = Math.min(0.9, 0.28 + 0.64 * dn ** 1.3) * born;
    ctx.drawImage(spr, Math.round(c.x) - R - 2, Math.round(c.y) - R - 2);
  }
  ctx.globalAlpha = 1;
}

// A fireball: a roiling ball about the size of a Spitter. It has no shadow; it lights the ground and whoever is near
// it instead (drawBallLight, added on top of the scene once everything that stands on the ground is drawn).
function ballSprite(f) {
  const S = BALL.r * 2 + 1;
  return sprite(`ball|${f}`, S, S, c => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - BALL.r, y - BALL.r) / (BALL.r + 0.3), h = hash(x * 7 + f * 13, y * 11 + f * 5);
      if (d > 1 || (d > 0.9 && h < 0.2)) continue;
      // a white-hot middle, and a dark red rind so a heap of them still reads as separate balls
      c.fillStyle = d < 0.35 ? (h > 0.3 ? PAL.fire3 : '#ffffff') : d < 0.62 ? (h > 0.25 ? PAL.fire2 : PAL.fire3) : d < 0.84 ? (h > 0.4 ? PAL.fire1 : PAL.fire2) : h > 0.5 ? PAL.fire0 : '#4a0e08';
      c.fillRect(x, y, 1, 1);
    }
  });
}
const BALL_GLOW = 15;
function ballGlow() {
  const S = BALL_GLOW * 2 + 1;
  return sprite('ball|glow', S, S, c => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - BALL_GLOW, (y - BALL_GLOW) * 1.25) / BALL_GLOW;
      if (d >= 1 || Math.hypot(x - BALL_GLOW, y - BALL_GLOW) < BALL.r + 0.6) continue;   // (it does not light itself)
      // three steps of warm light, dithered where one gives way to the next
      const v = (1 - d) * 3 + (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * 0.9, a = v > 2.1 ? 0.32 : v > 1.2 ? 0.2 : v > 0.4 ? 0.1 : 0;
      if (!a) continue;
      c.fillStyle = `rgba(255,${v > 2.1 ? 170 : 120},${v > 2.1 ? 70 : 30},${a})`;
      c.fillRect(x, y, 1, 1);
    }
  });
}
const ballFade = o => Math.min(1, (BALL.life - o.t) / 0.5, o.t / 0.08 + 0.4);
function drawBall(ctx, o, g) {
  ctx.globalAlpha = Math.max(0, ballFade(o));
  ctx.drawImage(ballSprite((Math.floor(g.t * 14) + o.seed) % 4), Math.round(o.x) - BALL.r, Math.round(o.y) - BALL.r);
  ctx.globalAlpha = 1;
}
function drawBallLight(ctx, g) {
  const glow = ballGlow();
  ctx.globalCompositeOperation = 'lighter';
  for (const o of g.balls) {
    if (!onScreen(o.x, o.y, BALL_GLOW + 2)) continue;
    ctx.globalAlpha = Math.max(0, ballFade(o)) * (0.8 + 0.2 * hash(Math.floor(g.t * 12), o.seed));
    ctx.drawImage(glow, Math.round(o.x) - BALL_GLOW, Math.round(o.y) - BALL_GLOW);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// the cloud of steam a fireball makes of water: a few white billows that swell, drift up and thin out over its life
function drawSteam(ctx, s) {
  const k = s.t / s.life, a = (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88) * 0.85;
  for (let i = 0; i < 6; i++) {
    const ang = i / 6 * TAU + hash(i, s.seed) * 1.2, far = (1.5 + hash(s.seed, i * 3) * 4) * (0.5 + k * 1.6), want = 2.5 + i % 3 + k * 4.5;
    let R = SMOKE_R[0];
    for (const r of SMOKE_R) if (Math.abs(r - want) < Math.abs(R - want)) R = r;
    // the smoke's own billow, washed nearly white, so the lumps keep their shading
    const spr = smokeSprite(R, 1 + i % 2, i % 3), x = Math.round(s.x + Math.cos(ang) * far) - R - 2, y = Math.round(s.y + Math.sin(ang) * far * 0.6 - k * 10 - i) - R - 2;
    const al = Math.max(0, a) * (0.6 + 0.4 * hash(i * 5, s.seed));
    ctx.globalAlpha = al; ctx.drawImage(spr, x, y);
    ctx.globalAlpha = al * 0.72; ctx.drawImage(tinted(spr, '#f4f9fb'), x, y);
  }
  ctx.globalAlpha = 1;
}

function drawFires(ctx, g) {
  const fr = Math.floor(g.t * 10);
  for (const f of g.fires) {
    const fade = f.t < 0.25 ? f.t / 0.25 : f.t > f.life - 1.2 ? Math.max(0, (f.life - f.t) / 1.2) : 1;
    const R = Math.ceil(f.r);
    for (let py = -R; py <= R; py++) for (let px = -R; px <= R; px++) {
      const d = Math.hypot(px, py) / f.r;
      if (d > 1) continue;
      const wx = Math.round(f.x) + px, wy = Math.round(f.y) + py;
      const h = hash(wx * 7 + fr * 31, wy * 13 + fr);
      if (h < 0.15 + d * 0.45 * (2 - fade)) continue;
      ctx.fillStyle = d < 0.35 && h > 0.6 ? PAL.fire3 : d < 0.6 ? PAL.fire2 : h > 0.7 ? PAL.fire1 : PAL.fire0;
      ctx.globalAlpha = fade;
      ctx.fillRect(wx, wy, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

function drawTelegraph(ctx, g) {
  const b = g.boss, a = b.act;
  if (!a || b.dead) return;
  const k = a.kind, d = g.abil[k];
  if (k === 'shake') return;
  if (k === 'charge') { if (!a.fired) drawLane(ctx, g, d.range, d.width, a.t / d.wind); return; }
  if (k === 'beam') {
    if (a.fired) return;
    if (d.side) drawLane(ctx, g, beamEnd(g).len, d.width * 3, a.t / d.wind, 0.5);   // the side columns, fainter
    drawLane(ctx, g, beamEnd(g).len, d.width, a.t / d.wind);
    return;
  }
  if (k === 'summon' || k === 'ice' || k === 'haste') return;
  if (k === 'roar') {
    if (a.fired) return;
    const rr = 6 + a.t / d.wind * 8;
    ring(ctx, b.x, b.y, rr, PAL.cream, 0.6);
    return;
  }
  if (a.fired && k !== 'breath') return;
  const prog = a.fired ? 1 : a.t / d.wind;
  const R = d.range, x0 = Math.max(VIEW.x, Math.floor(b.x - R)), x1 = Math.min(VIEW.x + W - 1, Math.ceil(b.x + R));
  const y0 = Math.max(VIEW.y, Math.floor(b.y - R)), y1 = Math.min(VIEW.y + H - 1, Math.ceil(b.y + R));
  const blink = Math.floor(g.t * (prog > 0.6 ? 24 : 10)) & 1;
  const half = d.arc / 2, face = zoneFace(g, k);
  const channel = a.fired;
  ctx.fillStyle = PAL.tele;
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const dx = px + 0.5 - b.x, dy = py + 0.5 - b.y, dist = Math.hypot(dx, dy);
    if (dist > R || dist < 8) continue;
    let edge = dist > R - 1;
    if (k !== 'stomp') {
      const ad = Math.abs(angDiff(Math.atan2(dy, dx), face));
      if (ad > half) continue;
      if ((half - ad) * dist < 1) edge = true;
    }
    let al;
    if (edge) al = channel ? 0.35 : 0.85;
    else if (dist < 8 + (R - 8) * prog) al = ((px + py + blink) & 1) ? (channel ? 0.12 : 0.42) : (channel ? 0.04 : 0.16);
    else al = ((px + py) & 1) ? 0.12 : 0;
    if (!al) continue;
    ctx.globalAlpha = al;
    ctx.fillRect(px, py, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawLane(ctx, g, range, width, prog, dim = 1) {
  const d = { range, width };
  const b = g.boss, c = Math.cos(b.face), s = Math.sin(b.face), R = d.range + 4;
  const blink = Math.floor(g.t * (prog > 0.6 ? 24 : 10)) & 1;
  ctx.fillStyle = PAL.tele;
  for (let py = Math.floor(b.y - R); py <= Math.ceil(b.y + R); py++) for (let qx = Math.floor(b.x - R); qx <= Math.ceil(b.x + R); qx++) {
    const dx = qx + 0.5 - b.x, dy = py + 0.5 - b.y, lx = dx * c + dy * s, ly = -dx * s + dy * c;
    if (qx < VIEW.x || py < VIEW.y || qx >= VIEW.x + W || py >= VIEW.y + H || lx < 8 || lx > d.range || Math.abs(ly) > d.width) continue;
    const edge = lx > d.range - 1 || Math.abs(ly) > d.width - 1;
    const al = edge ? 0.85 : lx < 8 + (d.range - 8) * prog ? (((qx + py + blink) & 1) ? 0.42 : 0.16) : (((qx + py) & 1) ? 0.12 : 0);
    if (!al) continue;
    ctx.globalAlpha = al * dim;
    ctx.fillRect(qx, py, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function ring(ctx, cx, cy, r, col, alpha) {
  ctx.fillStyle = col;
  ctx.globalAlpha = alpha;
  const n = Math.max(12, Math.floor(r * 6.3));
  let lx = null, ly = null;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
    if (x !== lx || y !== ly) ctx.fillRect(x, y, 1, 1);
    lx = x; ly = y;
  }
  ctx.globalAlpha = 1;
}

function drawRing(ctx, r) {
  const k = r.t / 0.45;
  const rr = r.r + (r.max - r.r) * (1 - (1 - k) * (1 - k));
  if (r.col === 'dust') { ring(ctx, r.x, r.y, rr, PAL.dust, (1 - k) * 0.9); ring(ctx, r.x, r.y, rr * 0.8, PAL.dirt3, (1 - k) * 0.5); }
  else if (r.col === 'poison') { ring(ctx, r.x, r.y, rr, '#9ae03a', (1 - k) * 0.8); ring(ctx, r.x, r.y, rr * 0.7, '#4a8a1a', (1 - k) * 0.5); }
  else if (r.col === 'ice') { ring(ctx, r.x, r.y, rr, '#ffffff', (1 - k) * 0.9); ring(ctx, r.x, r.y, rr * 0.85, PAL.ice0, (1 - k) * 0.6); }
  else { ring(ctx, r.x, r.y, rr, PAL.cream, (1 - k) * 0.8); ring(ctx, r.x, r.y, rr * 0.7, PAL.cream, (1 - k) * 0.45); }
}

function drawSlash(ctx, r) {
  const k = r.t / 0.18;
  ctx.fillStyle = k < 0.5 ? '#ffffff' : PAL.cream;
  ctx.globalAlpha = 1 - k;
  // (the tail's arcs reach as far as the tail does, and a second sweep comes back the other way)
  const far = r.big && r.reach ? r.reach : 0, dir = r.flip ? -1 : 1;
  for (let j = 0; j < 3; j++) {
    const rad = far ? far * (0.55 + j * 0.2) : (r.big ? 16 : 17) + j * (r.big ? 5 : 4), sweep = r.big ? 2.2 : 1.9;
    const n = far ? Math.ceil(rad * sweep * 0.8) : 18;
    for (let i = 0; i <= n; i++) {
      const a = r.face + dir * (-sweep / 2 + i / n * sweep + j * 0.08);
      if (i / n > k * 1.6 + 0.2) break;
      ctx.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

function px(ctx, x, y, col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); }

// the ward bubble, painted once: a thin bright rim, a faint fill that thickens towards the edge, a highlight top
// left; and (glow) the soft halo that sits around it
const WARD_R = 18;
function wardSprite(glow) {
  const S = WARD_R * 2 + 9, c = S / 2 - 0.5;
  return sprite(glow ? 'ward|glow' : 'ward|bubble', S, S, x => {
    for (let py = 0; py < S; py++) for (let qx = 0; qx < S; qx++) {
      const d = Math.hypot(qx - c, py - c);
      let a = 0, col = '91,140,255';
      if (glow) { if (d > WARD_R - 3 && d < WARD_R + 4) a = 0.5 * (1 - Math.abs(d - WARD_R) / 4); col = '159,216,255'; }
      else if (d <= WARD_R) {
        a = 0.1 + 0.22 * (d / WARD_R) ** 3;
        if (d > WARD_R - 1.2) { a = 0.8; col = '159,216,255'; }
        else if (Math.abs(d - (WARD_R - 4)) < 0.8 && qx < c - 3 && py < c - 3) { a = 0.7; col = '235,246,255'; }
      }
      if (a > 0) { x.fillStyle = `rgba(${col},${a.toFixed(3)})`; x.fillRect(qx, py, 1, 1); }
    }
  });
}

// In the overhead view the outside face is just offscreen. Project climbers
// onto the outer stones, leaving a shadow on the paving as they drop.
function drawWallEntry(ctx, u, g) {
  const a = u.wallEntry;
  const lift = Math.round(a.z * 0.61);
  const grip = !u.mounted && a.t > 0 && a.t < 1.24;
  const inset = grip ? Math.round(4 * Math.min(1, a.t * 6, (1.24 - a.t) / 0.4)) * a.dir : 0;
  if (a.t >= 1.24) {
    ctx.fillStyle = 'rgba(8,10,6,.45)';
    ctx.fillRect(Math.round(u.x) - 1, Math.round(u.y) + 1, 3, 1);
  }
  ctx.save();
  ctx.translate(inset, -lift);
  if (u.mounted) drawRider(ctx, u, g);
  else drawUnit(ctx, u, g);
  if (grip && !CLASS[u.cls].pet) {
    const x = Math.round(u.x), y = Math.round(u.y);
    px(ctx, x + a.dir * 2, y - 4 - (Math.floor(u.walk) % 2), PAL.tan);
  }
  ctx.restore();
}
function drawUnit(ctx, u, g) {
  if (u.zapT > g.t && !u.dead) { zapped(ctx, k => drawUnitBody(k, u, g), Math.round(u.x), Math.round(u.y), g.t + u.id * 0.03, u.fx || 1); return; }
  drawUnitBody(ctx, u, g);
  if (u.encase > 0 && !u.dead) drawIceBlock(ctx, u, g);
}
function drawUnitBody(ctx, u, g) {
  const b = g.boss;
  const x = Math.round(u.x), y = Math.round(u.y) - (u.dance ? Math.floor(u.dance * 7) % 2 : 0);
  const fx = u.moving ? u.fx : (b.x > u.x ? 1 : -1);
  const flash = u.hit > 0;
  // on fire: blackening as it goes (charred through by the time it kills them), with flames on top
  const ch = u.burn ? Math.min(1, u.burn.t / 3.2) * 0.9 : 0;
  const C = c => flash && !ch ? '#ffffff' : ch ? char(c, ch) : c;
  const col = C(PAL[CLASS[u.cls].col]);
  if (u.burn) {
    const f = Math.floor(g.t * 14 + u.id);
    px(ctx, x - 1 + (f % 3), y - 4 - (f % 2), f % 2 ? PAL.fire3 : PAL.fire2);
    px(ctx, x + ((f >> 1) % 2 ? -1 : 1), y - 3, PAL.fire1);
  }
  if (!u.wallEntry) { ctx.fillStyle = 'rgba(8,10,6,.4)'; ctx.fillRect(x - 1, Math.round(u.y) + 1, 3, 1); }
  if (u.cls === 'voidwalker') {
    // a warlock's voidwalker: a legless blue-black blob with two pale eyes and a ragged hem
    const wob = Math.floor(g.t * 4 + u.id) % 2;
    ctx.fillStyle = C('#2c2f7e'); ctx.fillRect(x - 1, y - 3, 3, 3);
    px(ctx, x, y - 4, C('#4a50c0')); px(ctx, x - 1 + wob * 2, y, C('#2c2f7e'));
    px(ctx, x + fx, y - 3, C(PAL.frost)); px(ctx, x, y - 3, C('#4a50c0'));
    if (u.swing > 0) px(ctx, x + fx * 2, y - 2, C('#4a50c0'));
    return;
  }
  if (u.cls === 'imp') {
    // a warlock's imp: a red scrap with horns and a tail, and a flame in its hand when it throws
    px(ctx, x, y, C(PAL.red)); px(ctx, x, y - 1, C(PAL.red)); px(ctx, x, y - 2, C(PAL.orange));
    px(ctx, x - 1, y - 3, C(PAL.ink)); px(ctx, x + 1, y - 3, C(PAL.ink)); px(ctx, x - fx, y, C(PAL.fire0));
    if (u.cast > 0.3) px(ctx, x + fx, y - 2, Math.floor(g.t * 10) % 2 ? PAL.fire3 : PAL.fire2);
    return;
  }
  if (u.role === 'pet') {
    const st = u.moving ? Math.floor(u.walk * 1.5) % 2 : 0;
    px(ctx, x - 1, y, C(PAL.ink)); px(ctx, x + 1, y - st, C(PAL.ink));
    ctx.fillStyle = col; ctx.fillRect(x - 1, y - 2, 3, 2);
    px(ctx, x + fx, y - 3, C(PAL.brown)); px(ctx, x + fx * 2, y - 2, C(PAL.ink));
    return;
  }
  const st = u.moving ? Math.floor(u.walk) % 2 : 2;
  if (st !== 0) px(ctx, x - 1, y, C(PAL.ink));
  if (st !== 1) px(ctx, x + 1, y, C(PAL.ink));
  const tall = u.role === 'tank' || u.role === 'king' ? 3 : 2;
  if (u.role === 'king') { ctx.fillStyle = C('#8a1e18'); ctx.fillRect(x - fx * 2, y - 3, 1, 3); px(ctx, x - fx, y, C('#8a1e18')); }   // the cape
  ctx.fillStyle = col; ctx.fillRect(x - 1, y - tall, 3, tall);
  px(ctx, x, y - tall - 1, C(u.role === 'tank' ? PAL.steelHi : PAL.skin));
  if (u.role === 'king') {
    // shiny gold plate (a darker side, a glint that runs over it now and then) and a crown with a red stone
    px(ctx, x - fx, y - 1, C('#c8962a')); px(ctx, x, y - 2, C('#fff2b0'));
    if ((Math.floor(g.t * 2.3 + u.id) % 5) === 0) px(ctx, x + fx, y - 3, '#ffffff');
    px(ctx, x - 1, y - tall - 2, C(PAL.gold)); px(ctx, x, y - tall - 2, C('#e0403a')); px(ctx, x + 1, y - tall - 2, C(PAL.gold));
    px(ctx, x - 1, y - tall - 3, C(PAL.gold)); px(ctx, x + 1, y - tall - 3, C(PAL.gold));
  }
  if (u.role === 'tank') { ctx.fillStyle = C(PAL.steelHi); ctx.fillRect(x + fx * 2, y - 3, 1, 3); }
  else if (u.role === 'melee') {
    const sw = u.swing > 0;
    px(ctx, x + fx * 2, y - (sw ? 2 : 3), C(PAL.steelHi)); px(ctx, x + fx * (sw ? 3 : 2), y - (sw ? 2 : 4), C(PAL.steelHi));
  } else if (u.role === 'ranged') {
    const casting = u.cast > 0.3;
    if (u.cls === 'hunter') { ctx.fillStyle = C(PAL.tan); ctx.fillRect(x + fx * 2, y - 3, 1, 3); }
    else { ctx.fillStyle = C(PAL.brown); ctx.fillRect(x + fx * 2, y - 4, 1, 4); px(ctx, x + fx * 2, y - 5, C(casting && (Math.floor(g.t * 10) % 2) ? '#ffffff' : u.cls === 'mage' ? PAL.frost : PAL.shadow)); }
  } else if (u.role === 'healer') {
    px(ctx, x + fx * 2, y - 2, C(PAL.cream));
    if (u.glow > 0) { px(ctx, x, y - 5, PAL.heal); px(ctx, x - 1, y - 4, PAL.heal); px(ctx, x + 1, y - 4, PAL.heal); }
  }
  if (u.state === 'afk') { const z = Math.floor(g.t * 2) % 3; drawText(ctx, 'Z', x + 2 + z, y - 9 - z * 2, PAL.cream, { shadow: false, alpha: 0.7 }); }
  if (u.inFire && u.fireOk) px(ctx, x, y - tall - 2, PAL.fire2);
  // stunned: stars round the head. Rooted: feet frozen to the ice.
  if (u.stun > 0) {
    const a = g.t * 6 + u.id;
    px(ctx, Math.round(x + Math.cos(a) * 3), Math.round(y - tall - 3 + Math.sin(a)), PAL.gold);
    px(ctx, Math.round(x - Math.cos(a) * 3), Math.round(y - tall - 3 - Math.sin(a)), PAL.gold);
  }
  if (u.root > 0) { px(ctx, x - 1, y + 1, '#ffffff'); px(ctx, x, y + 1, PAL.ice1); px(ctx, x + 1, y + 1, '#ffffff'); }
  if (u.hp < u.maxhp && u.party.engaged) {
    const w = Math.max(0, Math.ceil(3 * u.hp / u.maxhp));
    ctx.fillStyle = PAL.hpBg; ctx.fillRect(x - 1, y - tall - 3, 3, 1);
    ctx.fillStyle = u.hp / u.maxhp > 0.4 ? PAL.heal : PAL.red; ctx.fillRect(x - 1, y - tall - 3, w, 1);
  }
}

// a horse seen from above, sampled at its heading
function drawHorse(ctx, hx, hy, face, walk, rider, t) {
  const c = Math.cos(face), s = Math.sin(face);
  const gait = Math.floor(walk / 1.6) % 4;
  const cx = Math.round(hx), cy = Math.round(hy);
  const mat = (lx, ly) => {
    if (Math.hypot(lx - 5, ly) < 1.25) return 'head';
    if (Math.abs(ly) < 0.7 && lx > 1 && lx < 4.4) return 'mane';
    if (Math.abs(ly) < 1.1 && lx > 2 && lx < 5) return 'body';
    if ((lx / 3.6) ** 2 + (ly / 1.9) ** 2 < 1) return 'body';
    if (Math.hypot(lx + 4.4, ly) < 1) return 'mane';
    const ph = [0, 1, 0, -1][gait];
    for (const [fx, sy, sw] of [[2.3, 1, 1], [2.3, -1, -1], [-2.4, 1, -1], [-2.4, -1, 1]]) if (Math.hypot(lx - fx - ph * sw, ly - sy * 2) < 0.75) return 'leg';
    return null;
  };
  ctx.fillStyle = 'rgba(8,10,6,.4)'; ctx.fillRect(cx - 3, cy + 2, 7, 1);
  const cells = [];
  for (let py = -7; py <= 7; py++) for (let qx = -7; qx <= 7; qx++) {
    const lx = qx * c + py * s, ly = -qx * s + py * c;
    const m = mat(lx, ly);
    if (m) cells.push([qx, py, m]);
  }
  const has = new Set(cells.map(([a, b]) => a + ',' + b));
  for (const [qx, py, m] of cells) {
    const edge = m !== 'leg' && (!has.has((qx - 1) + ',' + py) || !has.has((qx + 1) + ',' + py) || !has.has(qx + ',' + (py - 1)) || !has.has(qx + ',' + (py + 1)));
    px(ctx, cx + qx, cy + py - 1, edge ? PAL.ink : m === 'mane' ? PAL.mane : m === 'leg' ? PAL.horseD : PAL.horse);
  }
}

function drawRider(ctx, u, g) {
  const x = Math.round(u.x), y = Math.round(u.y);
  const flash = u.hit > 0, C = c => flash ? '#ffffff' : c;
  if (u.mounted) {
    drawHorse(ctx, u.horse.x, u.horse.y, u.horse.face, u.horse.walk, true, g.t);
    px(ctx, x, y - 2, C(PAL.tan)); px(ctx, x - 1, y - 2, C(PAL.tan)); px(ctx, x, y - 3, C(PAL.hair));
    px(ctx, x + (Math.cos(u.horse.face) > 0 ? 1 : -1), y - 3, C(Math.floor(g.t * 3) % 4 ? PAL.steel : '#ffffff'));
    return;
  }
  if (u.state === 'flung' || u.state === 'stun') {
    ctx.fillStyle = C(PAL.tan); ctx.fillRect(x - 1, y - 1, 3, 1);
    px(ctx, x + 2, y - 1, C(PAL.hair));
    if (u.state === 'stun') {
      const a = g.t * 6;
      px(ctx, Math.round(x + Math.cos(a) * 3), Math.round(y - 4 + Math.sin(a)), PAL.gold);
      px(ctx, Math.round(x + Math.cos(a + Math.PI) * 3), Math.round(y - 4 + Math.sin(a + Math.PI)), PAL.gold);
    }
    return;
  }
  const st = u.moving ? Math.floor(u.walk) % 2 : 2;
  if (st !== 0) px(ctx, x - 1, y, PAL.ink);
  if (st !== 1) px(ctx, x + 1, y, PAL.ink);
  ctx.fillStyle = C(PAL.tan); ctx.fillRect(x - 1, y - 2, 3, 2);
  px(ctx, x, y - 3, C(PAL.hair));
  px(ctx, x + u.fx * 2, y - 3, C(PAL.steelHi));
}

function drawClimber(ctx, u, g) {
  const x = Math.round(u.x), y = Math.round(u.y);
  const wig = Math.floor(u.walk) % 2;
  ctx.fillStyle = PAL.ink; ctx.fillRect(x - 1 - wig, y - 3, 4, 5);
  ctx.fillStyle = PAL.tan; ctx.fillRect(x - wig, y - 1, 2, 2);
  px(ctx, x + 1 - wig, y - 2, PAL.skin); px(ctx, x - wig, y - 2, PAL.hair);
  if (u.stab > 0) { px(ctx, x - 1, y - 2, '#ffffff'); px(ctx, x - 2, y - 3, PAL.sigil); }
  else px(ctx, x + 2 - wig, y - 1, PAL.steelHi);
  // grip meter
  const w = 12, gx = Math.round(g.boss.x) - 6, gy = Math.round(g.boss.y) - 22;
  ctx.fillStyle = PAL.ink; ctx.fillRect(gx - 1, gy - 1, w + 2, 3);
  ctx.fillStyle = PAL.gold; ctx.fillRect(gx, gy, Math.max(0, Math.round(w * u.grip / 100)), 1);
}

// the boss's adds, all drawn from little pixel maps facing right (flipped when they face left)
const ADD_ART = {
  gnasher: [['.h..h.', 'kFFFFk', 'kfFFek', 'kfffFk', '.k..k.'], ['.h..h.', 'kFFFFk', 'kfFFek', 'kfffFk', '..kk..']],
  spitter: [['..kkk..', '.kRRRk.', 'kRrRRek', 'kRrRRmk', 'kRRrRRk', '.kkkkk.'], ['..kkk..', '.kRRRk.', 'kRrRRek', 'kRrRMMM', 'kRRrRRk', '.kkkkk.']],
  necro: [['..kkk..s', '.kPPPk.s', '.kPgPk.s', 'kPPPPPks', 'kPpPPPks', 'kPPPPPk.', '.kk.kk..'], ['..kkk..G', '.kPPPk.s', '.kPgPk.s', 'kPPPPPks', 'kPpPPPks', 'kPPPPPk.', '.kk.kk..']],
  skeleton: [['.b.', 'bbb', '.b.', 'b.b'], ['.b.', 'bbb', '.b.', '.b.']],
  // a hero's skeleton shows what the hero was: two walking frames, then (if there is one) the frame for a swing or a cast
  skel_tank: [['..S..', '.bbbS', '.bbbS', '..b.S', '.b.b.'], ['..S..', '.bbbS', '.bbbS', '..b.S', '..b..']],   // helm and shield
  skel_melee: [['..b.S', '.bbbS', '..b..', '.b.b.'], ['..b.S', '.bbbS', '..b..', '..b..'], ['..b..', '.bbbS', '..b.S', '.b.b.']],   // a blade
  skel_caster: [['..b.c', '.bbbs', '.VVVs', '.VVVs'], ['..b.c', '.bbbs', '.VVVs', '.V.Vs'], ['..b.W', '.bbbs', '.VVVs', '.VVVs']],   // robe and staff
  skel_healer: [['..b..', '.bbbg', '.HHH.', '.HHH.'], ['..b..', '.bbbg', '.HHH.', '.H.H.'], ['..b.g', '.bbbg', '.HHH.', '.HHH.']],   // green robe, a light in hand
  skel_rider: [['.TTT.', '..b..', '.bbbS', '..b..', '.b.b.'], ['.TTT.', '..b..', '.bbbS', '..b..', '..b..']],   // his hat, his knife, no horse
  skel_king: [['.YCY.', '..b..', 'KYYY.', 'KYyY.', '.b.b.'], ['.YCY.', '..b..', 'KYYY.', 'KYyY.', '..b..']],   // crown, gold plate, cape
};
const ADD_COL = { k: PAL.ink, F: PAL.fur3, f: PAL.fur2, e: PAL.eye, h: PAL.horn, R: '#b8452a', r: '#7e2a18', m: '#3a120a', M: PAL.fire3,
  P: '#4a2a5e', p: '#2e1a3c', g: PAL.heal, s: PAL.brown, G: PAL.heal, b: PAL.bone,
  S: PAL.steelHi, c: PAL.shadow, W: '#ffffff', V: '#3a3f8e', H: '#2f7a48', T: PAL.tan, Y: PAL.gold, y: '#c8962a', C: '#e0403a', K: '#8a1e18' };

// the summoned gnashers' colours: the add palette with its fur taken from the boss's coat (cached per look)
let gnCol = null, gnKey = null;
function gnasherCol(look) {
  const key = look ? (look.cow ? 'cow' : look.fur || '') : '';
  if (gnKey !== key || !gnCol) { const R = coatRamp(look || {}); gnCol = { ...ADD_COL, F: R[3], f: R[2] }; gnKey = key; }
  return gnCol;
}
function drawAdd(ctx, a, g) {
  const x = Math.round(a.x), y = Math.round(a.y), flip = a.fx < 0, flash = a.hit > 0;
  ctx.fillStyle = 'rgba(8,10,6,.4)'; ctx.fillRect(x - Math.ceil(a.r), y + 1, Math.ceil(a.r) * 2 + 1, 1);
  if (LEVEL_ADD_ART[a.kind]) LEVEL_ADD_ART[a.kind](ctx, a, g, H_ART);
  else {
    const frames = ADD_ART[a.kind];
    const map = a.kind === 'spitter' || a.kind === 'necro' ? frames[a.swing > 0 ? 1 : 0]
      : a.swing > 0 && frames[2] ? frames[2] : frames[a.moving ? Math.floor(a.walk) % 2 : 0];
    // (a leaping skeleton leaves its shadow on the ground)
    const w = map[0].length, h = map.length, ox = x - Math.floor(w / 2), oy = y - h + 1 - (a.kind === 'gnasher' && a.swing > 0 ? 1 : 0) - Math.round(a.z || 0);
    const col = a.kind === 'gnasher' ? gnasherCol(g.look) : ADD_COL;   // gnashers wear the boss's own fur
    map.forEach((row, ry) => { for (let rx = 0; rx < w; rx++) { const ch = row[flip ? w - 1 - rx : rx]; if (ch !== '.') px(ctx, ox + rx, oy + ry, flash ? '#ffffff' : col[ch]); } });
    if (a.kind === 'skel_king' && (Math.floor(g.t * 2.3 + a.id) % 5) === 0) px(ctx, x, y - 2, '#ffffff');   // the glint
  }
  // a necromancer's raise charges: two pips over his head, lit when ready
  if (a.kind === 'necro') for (let i = 0; i < 2; i++) px(ctx, x - 2 + i * 2, y - 8, (a.charges || 0) > i ? PAL.heal : '#2e1a3c');
  if (a.hp < a.maxhp) {
    const bw = 5, bx = x - 2, by = y - (a.kind === 'necro' ? 10 : 7);
    ctx.fillStyle = PAL.ink; ctx.fillRect(bx, by, bw, 1);
    ctx.fillStyle = PAL.gold; ctx.fillRect(bx, by, Math.max(1, Math.round(bw * a.hp / a.maxhp)), 1);
  }
}

// a colour scorched toward black by k (0..1)
const CHAR_TO = [26, 20, 16];
function char(c, k) {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return c;
  const n = parseInt(m[1], 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (CHAR_TO[i] - v) * k));
  return '#' + ch.map(v => v.toString(16).padStart(2, '0')).join('');
}

// A scratch canvas for drawing one small thing on its own, so it can be tinted (charred, or blacked out under the
// beam) without touching anything around it. (x, y) lands at SC_C in it.
const SC_W = 64, SC_H = 48, SC_X = 32, SC_Y = 36;
let scratchCv = null;
function alone(draw, x, y) {
  scratchCv ||= newCanvas(SC_W, SC_H);
  const c = scratchCv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, SC_W, SC_H);
  c.translate(SC_X - x, SC_Y - y);
  draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
// paints over whatever was drawn in the scratch canvas, keeping its shape
function tint(c, col, a = 1) {
  c.globalCompositeOperation = 'source-atop';
  c.globalAlpha = a; c.fillStyle = col; c.fillRect(0, 0, SC_W, SC_H);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}

// Burnt: whatever the thing looked like dead, blackened, flecked with grey ash, and a last ember for a while.
// (Livestock bring their own charred art; anything else is charred this way.)
function charredArt(ctx, draw, x, y, t) {
  const c = alone(draw, x, y);
  tint(c, '#1c1814', 0.9);
  const d = c.getImageData(0, 0, SC_W, SC_H).data;
  for (let j = 0; j < SC_H; j++) for (let i = 0; i < SC_W; i++) {
    if (d[(j * SC_W + i) * 4 + 3] < 128) continue;
    const h = hash(i + x * 3, j + y * 7);
    if (h > 0.8) { c.fillStyle = h > 0.93 ? '#6a655a' : '#4a463e'; c.fillRect(i, j, 1, 1); }
    else if (t < 6 && h < 0.03 && Math.floor(t * 3 + i) % 3 === 0) { c.fillStyle = PAL.fire1; c.fillRect(i, j, 1, 1); }
  }
  ctx.drawImage(scratchCv, x - SC_X, y - SC_Y);
}

// The beam holding something: it flickers between itself lit up white and a cartoon x-ray, a black body with its
// little skeleton showing (skull at the head end, spine, ribs, leg bones), as if it were being electrocuted.
function zapped(ctx, draw, x, y, t, fx = 1) {
  const c = alone(draw, x, y);
  if (Math.floor(t * 18) % 2) { tint(c, '#ffffff', 0.85); ctx.drawImage(scratchCv, x - SC_X, y - SC_Y); return; }
  const d = c.getImageData(0, 0, SC_W, SC_H).data;
  let x0 = SC_W, y0 = SC_H, x1 = -1, y1 = -1;
  for (let j = 0; j < SC_H; j++) for (let i = 0; i < SC_W; i++) if (d[(j * SC_W + i) * 4 + 3] > 127) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  tint(c, '#14100c');
  if (x1 >= 0) {
    const bone = '#f4ecd2', w = x1 - x0 + 1, h = y1 - y0 + 1;
    c.fillStyle = bone;
    if (w >= h) {
      // something on four legs (or none): a spine along it, ribs, legs, the skull at its front
      const my = y0 + Math.max(1, Math.floor(h * 0.4)), head = fx < 0 ? x0 : x1;
      c.fillRect(x0 + 1, my, Math.max(1, w - 2), 1);
      for (let i = x0 + 2; i < x1 - 1; i += 2) c.fillRect(i, my - 1, 1, 3);
      if (h > 3) for (const lx of [x0 + 1, x1 - 1]) c.fillRect(lx, my + 1, 1, y1 - my);
      c.fillRect(head - (fx < 0 ? 0 : 1), y0, 2, 2);
    } else {
      // someone standing: skull, spine, arms out, legs
      const mx = x0 + (w >> 1);
      c.fillRect(mx, y0, 1, 1);
      c.fillRect(mx, y0 + 1, 1, Math.max(1, h - 3));
      if (w > 2) c.fillRect(x0, y0 + 2, w, 1);
      c.fillRect(x0, y1, 1, 1); c.fillRect(x1, y1, 1, 1);
    }
  }
  ctx.drawImage(scratchCv, x - SC_X, y - SC_Y);
}

// a critter, as it looks this frame (lit up and x-rayed while the beam has it)
function drawCritterNow(ctx, c, g) {
  const art = CRITTER_ART[c.kind] || drawCritter;
  if (c.zapT > g.t) zapped(ctx, k => art(k, c, g, H_ART), Math.round(c.x), Math.round(c.y), g.t, c.fx || 1);
  else art(ctx, c, g, H_ART);
}

function drawCorpse(ctx, c) {
  const a = c.t > 30 ? (40 - c.t) / 10 : 1;
  const x = Math.round(c.x), y = Math.round(c.y);
  // squashed flat by a claw, a foot or a charge: a pool of blood under it, and the body spread wide and low
  if (c.squish) {
    ctx.globalAlpha = Math.max(0, a) * 0.75;
    ctx.fillStyle = PAL.blood;
    const s = c.critter ? 4 : 3;
    ctx.fillRect(x - s, y - 1, s * 2 + 1, 2); ctx.fillRect(x - s + 1, y + 1, s * 2 - 1, 1); ctx.fillRect(x - s - 1, y, 1, 1);
  }
  ctx.globalAlpha = Math.max(0, a) * 0.85;
  const draw = k => {
    if (c.critter) {
      if (CORPSE_ART[c.critter]) CORPSE_ART[c.critter](k, c, H_ART);
      else { k.fillStyle = PAL.brown; k.fillRect(x - 1, y - 1, 3, 1); px(k, x, y, PAL.blood); }
      return;
    }
    const small = CLASS[c.cls].pet || c.cls === 'pet';
    k.fillStyle = PAL[CLASS[c.cls].col]; k.fillRect(x - 1, y - 1, small ? 2 : 3, 1);
    px(k, x + 2, y - 1, small ? PAL.brown : PAL.skin);
    if (!c.charred) { px(k, x, y, PAL.blood); if (c.t < 8) px(k, x - 1, y, PAL.blood); }
  };
  const flat = k => {
    if (!c.squish) { draw(k); return; }
    k.save(); k.translate(x, y); k.scale(1.45, 0.6); k.translate(-x, -y); draw(k); k.restore();
  };
  if (c.charred && !(c.critter && CORPSE_ART[c.critter]?.charred)) {
    const t = c.t - (c.charAt || 0);
    charredArt(ctx, flat, x, y, t);
  } else flat(ctx);
  ctx.globalAlpha = 1;
}

// What a dead boss drops: tiny gold coins (one or two pixels, glinting now and then) and little bits of gear, each a
// few pixels across. Up in the air it has a shadow under it; once down it lies flat (sorted under everyone standing).
const LOOT_ART = {
  // rows of a tiny sprite, top to bottom; letters are palette keys: m metal, d dark metal, g gold, w wood, l leather, r red
  sword: ['....m', '...m.', 'gmm..', '.g...', 'w.g..'],
  axe: ['.mm.', 'mmw.', '.mw.', '..w.', '..w.'],
  helm: ['.mmm.', 'mmmmm', 'md.dm', 'm...m'],
  shield: ['rgggr', 'rrgrr', 'rrgrr', '.rgr.', '..r..'],
  chest: ['m.m.m', 'mmmmm', 'mdmdm', '.mmm.'],
  staff: ['..g', '.w.', '.w.', 'w..', 'w..'],
  boots: ['l..l', 'l..l', 'll.ll'],
};
const LOOT_COL = { m: '#c9ccd4', d: '#6d7280', g: '#ffd75a', w: '#8a5a32', l: '#6b4528', r: '#b8332a' };
function drawLoot(ctx, l, t) {
  const x = Math.round(l.x), y = Math.round(l.y - l.z);
  if (l.z > 0.5) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.fillRect(Math.round(l.x) - 1, Math.round(l.y), l.kind === 'coin' ? 2 : 4, 1); ctx.globalAlpha = 1; }
  if (l.kind === 'coin') {
    const edge = l.z > 0 && Math.cos(l.rot) > 0.3;   // spinning in the air: edge on half the time
    px(ctx, x, y, edge ? '#b8902a' : PAL.gold);
    if (!edge && l.seed > 0.5) px(ctx, x + 1, y, '#b8902a');
    if (l.z <= 0 && ((t * 0.7 + l.seed * 9) % 3) < 0.12) px(ctx, x, y - 1, '#fff8d0');   // a glint now and then
    return;
  }
  const rows = LOOT_ART[l.kind], h = rows.length, w = rows[0].length;
  const flip = l.seed > 0.5;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = rows[j][flip ? w - 1 - i : i];
    if (c !== '.') px(ctx, x - (w >> 1) + i, y - h + 1 + j, LOOT_COL[c]);
  }
  if (l.z <= 0 && ((t * 0.5 + l.seed * 7) % 4) < 0.1) px(ctx, x, y - h, '#fff8d0');
}

function drawGhost(ctx, o) {
  const a = (1 - o.t / 3.5) * 0.7;
  ctx.globalAlpha = a;
  const x = Math.round(o.x + Math.sin(o.t * 4) * 1.2), y = Math.round(o.y);
  ctx.fillStyle = PAL.ghost; ctx.fillRect(x, y - 2, 1, 1); ctx.fillRect(x - 1, y - 1, 3, 2);
  px(ctx, x - 1, y + 1, PAL.ghost); px(ctx, x + 1, y + 1, PAL.ghost);
  ctx.globalAlpha = 1;
}

function drawBolt(ctx, o) {
  const col = o.kind === 'spit' ? '#9ae03a' : PAL[o.kind];
  if (o.kind === 'spit') { ctx.fillStyle = '#2e5a10'; ctx.fillRect(Math.round(o.x) - 1, Math.round(o.y) - 1, 3, 3); }
  const x = Math.round(o.x), y = Math.round(o.y);
  const l = Math.hypot(o.vx || 0, o.vy || 0) || 1;
  px(ctx, x, y, col);
  ctx.globalAlpha = 0.6; px(ctx, Math.round(o.x - o.vx / l * 1.5), Math.round(o.y - o.vy / l * 1.5), col); ctx.globalAlpha = 1;
  if (o.kind === 'arrow') px(ctx, Math.round(o.x - o.vx / l * 2.5), Math.round(o.y - o.vy / l * 2.5), PAL.tan);
}

function drawPart(ctx, p) {
  const k = p.t / p.life;
  let col = PAL[p.kind] || p.kind;
  if (p.kind === 'flame') col = k < 0.3 ? PAL.fire3 : k < 0.6 ? PAL.fire2 : PAL.fire1;
  ctx.globalAlpha = p.kind === 'heal' || p.kind === 'dust' ? 1 - k : 1;
  px(ctx, Math.round(p.x), Math.round(p.y), col);
  ctx.globalAlpha = 1;
}

function bubble(ctx, s, x, y, bg, fg, alpha = 1) {
  const w = textWidth(s);
  const bx = Math.max(VIEW.x + 2, Math.min(VIEW.x + W - w - 6, Math.round(x - w / 2 - 2))), by = Math.max(VIEW.y + 2, Math.round(y));
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = bg; ctx.fillRect(bx, by, w + 4, 7);
  ctx.fillRect(Math.round(x), by + 7, 1, 1);
  ctx.globalAlpha = 1;
  drawText(ctx, s, bx + 2, by + 1, fg, { shadow: false, alpha });
}

function drawBark(ctx, k) {
  const a = k.t < 0.1 ? k.t / 0.1 : k.t > k.life - 0.3 ? (k.life - k.t) / 0.3 : 1;
  bubble(ctx, k.s, k.x, k.y - 14, PAL.ink, PAL.cream, a);
}

function drawThought(ctx, g) {
  const b = g.boss, t = g.thought;
  const a = t.t < 0.2 ? t.t / 0.2 : t.t > 2.1 ? (2.4 - t.t) / 0.3 : 1;
  bubble(ctx, t.s, b.x, b.y - 32, PAL.cream, PAL.ink, a);
  ctx.globalAlpha = a * 0.8; ctx.fillStyle = PAL.cream;
  ctx.fillRect(Math.round(b.x) + 1, Math.round(b.y) - 22, 1, 1);
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------------------------------------ wall shots, drains

// a point in the boss's own frame (x toward the head), out into the world
// the tip of the snout in one boss sprite (facing a): the drawn pixel furthest out that way, found once per sprite
const TIPS = new WeakMap();
function snoutTip(spr, a) {
  let t = TIPS.get(spr);
  if (t) return t;
  const n = spr.width, d = spr.getContext('2d').getImageData(0, 0, n, n).data, c = Math.cos(a), s = Math.sin(a), m = n / 2;
  let best = -Infinity, sx = m, sy = m, k = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (d[(y * n + x) * 4 + 3] < 128) continue;
    const v = (x + 0.5 - m) * c + (y + 0.5 - m) * s;
    if (v > best + 0.5) { best = v; sx = x; sy = y; k = 1; }
    else if (v > best - 0.5) { sx += x; sy += y; k++; }
  }
  t = { x: sx / k + 0.5, y: sy / k + 0.5 };
  TIPS.set(spr, t);
  return t;
}
const bossPt = (b, lx, ly) => { const c = Math.cos(b.face), s = Math.sin(b.face); return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c }; };

// arrows sticking out of the hide: a short shaft, pale fletching at its end, pointing back the way it came
function drawStuck(ctx, b, lift) {
  for (const a of b.arrows) {
    const p = bossPt(b, a.lx, a.ly), ang = a.a + b.face + Math.PI, c = Math.cos(ang), s = Math.sin(ang);
    ctx.globalAlpha = a.life - a.t < 0.5 ? (a.life - a.t) / 0.5 : 1;
    for (let i = 0; i < 4; i++) px(ctx, Math.round(p.x + c * i), Math.round(p.y + s * i) + lift, i === 3 ? '#e8e0cc' : '#6e4a2a');
    ctx.globalAlpha = 1;
  }
}
// the ballista bolt: a thick shaft through the boss into the ground (drawn in two halves, under and over the body)
function drawPin(ctx, b, over) {
  const p = bossPt(b, b.pin.lx, b.pin.ly), ang = b.pin.a + b.face + Math.PI, c = Math.cos(ang), s = Math.sin(ang);
  const from = over ? 0 : -6, to = over ? 9 : 0;
  const at = i => ({ x: Math.round(p.x + c * i), y: Math.round(p.y + s * i * 0.6 - (over ? i * 0.5 : 0)) });
  for (let i = from; i <= to; i++) { const q = at(i); ctx.fillStyle = '#14100c'; ctx.fillRect(q.x - 1, q.y - 1, 3, 3); }
  for (let i = from; i <= to; i++) { const q = at(i); px(ctx, q.x, q.y, i > 6 ? '#d8d0b8' : '#7a5232'); px(ctx, q.x, q.y - 1, i > 6 ? '#ffffff' : '#9a6a40'); }
}
// arrows are short lines, bolts long heavy ones with an iron head. In flight they are drawn up off the ground by their
// height, pointing along their arc, with a small shadow under them on the ground.
const SHAFT = { arrow: { n: 4, head: 0, tail: 3 }, bolt: { n: 11, head: 1, tail: 8 } };
function shaft(ctx, x, y, c, s, kind, from = 0) {
  const S = SHAFT[kind];
  if (kind === 'bolt') for (let i = from; i < S.n; i++) { ctx.fillStyle = '#14100c'; ctx.fillRect(Math.round(x - c * i) - 1, Math.round(y - s * i) - 1, 3, 3); }
  for (let i = from; i < S.n; i++) px(ctx, Math.round(x - c * i), Math.round(y - s * i), i <= S.head ? (kind === 'bolt' ? '#aeb4c0' : '#c8ccd4') : i >= S.tail ? '#e8e0cc' : kind === 'bolt' ? '#7a5232' : '#8a5a36');
}
function drawShot(ctx, o) {
  // the shadow first, on the ground under it
  ctx.globalAlpha = 0.3; ctx.fillStyle = '#05080a';
  const sl = Math.hypot(o.vx, o.vy) || 1, n = o.kind === 'bolt' ? 6 : 3;
  for (let i = 0; i < n; i++) ctx.fillRect(Math.round(o.x - o.vx / sl * i), Math.round(o.y - o.vy / sl * i), 1, 1);
  ctx.globalAlpha = 1;
  // which way it points on screen: along the ground, and up the screen by however fast it is climbing or falling
  const sx = o.vx, sy = o.vy - o.vz, l = Math.hypot(sx, sy) || 1;
  shaft(ctx, o.x, o.y - o.z, sx / l, sy / l, o.kind);
}
// one that came down: stuck in the ground pointing back up the way it came (an arrow partway in, a bolt a third of the
// way in), or an arrow that clattered off stone lying flat where it stopped
function drawLanded(ctx, o) {
  const k = o.t > o.life - 1 ? Math.max(0, o.life - o.t) : 1;
  ctx.globalAlpha = k;
  if (o.flat) {
    const a = o.a + o.spin;
    shaft(ctx, o.x + Math.cos(a) * 1.5, o.y + Math.sin(a) * 0.75, Math.cos(a), Math.sin(a) * 0.5, 'arrow');
  } else {
    // the way it was going as it went in (on screen, falling is down the screen): the shaft trails back up from there
    const cp = Math.cos(o.pitch), sx = Math.cos(o.a) * cp, sy = Math.sin(o.a) * cp + Math.sin(o.pitch), l = Math.hypot(sx, sy) || 1;
    const buried = o.kind === 'bolt' ? 4 : 1;   // (a third of the bolt, a little of the arrow)
    ctx.globalAlpha = k * 0.3; ctx.fillStyle = '#05080a';
    for (let i = 1; i < SHAFT[o.kind].n - buried; i++) ctx.fillRect(Math.round(o.x - Math.cos(o.a) * i * 0.8) + 1, Math.round(o.y - Math.sin(o.a) * i * 0.4), 1, 1);
    ctx.globalAlpha = k;
    shaft(ctx, o.x + sx / l * buried, o.y + sy / l * buried, sx / l, sy / l, o.kind, buried);
    if (o.kind === 'bolt') { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(Math.round(o.x) - 1, Math.round(o.y), 3, 1); }
  }
  ctx.globalAlpha = 1;
}
// a warlock's drain: a wavering purple beam from him into the boss
function drawDrain(ctx, d, g) {
  const u = d.u, b = g.boss, x0 = u.x, y0 = u.y - 3, dx = b.x - x0, dy = b.y - 2 - y0, L = Math.hypot(dx, dy), n = Math.ceil(L);
  if (!n) return;
  const nx = -dy / L, ny = dx / L, k = d.t / d.life, a = k < 0.2 ? k / 0.2 : k > 0.7 ? (1 - k) / 0.3 : 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = Math.sin(t * 9 + g.t * 30 + d.seed) * 1.2 * Math.sin(t * Math.PI);
    const x = Math.round(x0 + dx * t + nx * w), y = Math.round(y0 + dy * t + ny * w);
    ctx.globalAlpha = a * 0.9; px(ctx, x, y, (i + Math.floor(g.t * 40)) % 4 ? '#8a3ad0' : '#e0a0ff');
    ctx.globalAlpha = a * 0.35; px(ctx, x, y + 1, '#4a1a7a');
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------------------------------------ cutscenes

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
// Drawn from g.scene (world.js sceneStep): the evil cow, or the Minotaur melting into the fen
function drawScene(ctx, g, h) {
  const s = g.scene, S = SCENE[s.kind], t = s.t, x = Math.round(s.x), y = Math.round(s.y);
  const col = s.kind === 'cow' ? ['#0a1040', '#1a2a9a', '#3a5aff', '#a8c0ff'] : ['#200a30', '#5a1a8a', '#b04aff', '#f0c0ff'];
  // the crater (or vortex) on the ground: a dark pit that opens with a ring of light round it
  const open = s.kind === 'cow' ? clamp01((t - 2.2) / 1.2) : clamp01((t - 1.8) / 1.4);
  if (open > 0) {
    const R = Math.round(4 + 14 * open);
    for (let yy = -R; yy <= R; yy++) for (let xx = -R; xx <= R; xx++) {
      const d = Math.hypot(xx, yy * 1.7) / R;
      if (d > 1) continue;
      const sw = Math.atan2(yy * 1.7, xx) + t * (s.kind === 'mino' ? 3 : 1.5) + d * 4;
      const k = d > 0.85 ? 3 : d > 0.6 ? (Math.sin(sw * 3) > 0 ? 2 : 1) : d > 0.3 ? (Math.sin(sw * 2) > 0.4 ? 1 : 0) : 0;
      ctx.fillStyle = col[k]; ctx.fillRect(x + xx, y + yy, 1, 1);
    }
    // the glowing ball at the bottom of it
    const br = 2 + Math.round(open * 2 + Math.sin(t * 8));
    ring(ctx, x, y, br + 3, col[2], 0.5 + 0.3 * Math.sin(t * 10));
    ctx.fillStyle = col[3]; ctx.fillRect(x - br + 1, y - br + 1, br * 2 - 1, br * 2 - 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 2, 2);
  }
  if (s.kind === 'cow') {
    // the cow rises, shudders, splits in two, and its halves drift apart and fade
    const lift = Math.round(Math.min(1, t / 1.4) * 22), shiver = t > 1.4 && t < 2.1 ? (Math.floor(t * 30) % 2) : 0;
    const split = clamp01((t - 2.1) / 1.6), gap = Math.round(split * 14);
    const spr = cowSprite(h), hw = Math.floor(spr.width / 2);
    const cx = x - hw + shiver, cy = y - 12 - lift;
    if (split <= 0) ctx.drawImage(spr, cx, cy);
    else {
      ctx.globalAlpha = 1 - split * 0.9;
      ctx.drawImage(spr, 0, 0, hw, spr.height, cx - gap, Math.round(cy - gap * 0.3), hw, spr.height);
      ctx.drawImage(spr, hw, 0, spr.width - hw, spr.height, cx + hw + gap, Math.round(cy - gap * 0.3), spr.width - hw, spr.height);
      ctx.globalAlpha = 1;
      // dark blue energy pouring out of it onto the ground below
      for (let i = 0; i < 6; i++) {
        const bx = x - 3 + Math.round(Math.sin(t * 7 + i) * 3) + i;
        ctx.globalAlpha = 0.6 * (1 - split * 0.5);
        for (let yy = cy + 4; yy < y; yy++) if ((yy + i + Math.floor(t * 30)) % 3) px(ctx, bx, yy, i % 2 ? col[2] : col[1]);
      }
      ctx.globalAlpha = 0.35 * (1 - split * 0.4); ctx.fillStyle = col[2]; ctx.fillRect(x - 10, y - 3, 20, 6); ctx.globalAlpha = 1;
    }
  } else if (t < S.suck) {
    // the Minotaur sinks into a puddle of purple light
    const k = clamp01(t / 2.2), m = minoSprite(h), mh = Math.max(1, Math.round(m.height * (1 - k * 0.8)));
    const dx = Math.round(x - m.width / 2), dy = y - mh + 2 + (h.minoPad || 0);
    ctx.globalAlpha = 1 - k; ctx.drawImage(m, 0, 0, m.width, mh, dx, dy, m.width, mh);
    ctx.globalAlpha = 0.7 * k; ctx.drawImage(tinted(m, col[2]), 0, 0, m.width, mh, dx, dy, m.width, mh);
    ctx.globalAlpha = 1;
  }
}
// the cow and the Minotaur, as the levels that own them draw them (they hang their sprites on H_ART)
function cowSprite(h) { return h.cowSprite ? h.cowSprite() : sprite('scene-cow', 14, 10, c => { c.fillStyle = '#f2efe2'; c.fillRect(1, 2, 12, 6); c.fillStyle = '#2a2018'; c.fillRect(3, 3, 3, 2); c.fillRect(8, 5, 2, 2); }); }
function minoSprite(h) { return h.minoSprite ? h.minoSprite() : sprite('scene-mino', 16, 24, c => { c.fillStyle = '#5a3a22'; c.fillRect(3, 2, 10, 20); }); }

// a bloody fringe round the screen while health is under a quarter, thicker and redder the lower it goes
function drawBlood(ctx, g) {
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

// ------------------------------------------------------------------------------------------------ HUD

function fmt(n) { return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

function drawHud(ctx, g, view) {
  const b = g.boss;
  // a faint backing so the HUD reads on pale maps too
  ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.28;
  ctx.fillRect(0, 0, 136, 36); ctx.fillRect(W - Math.max(108, textWidth(b.name) + 8), 0, Math.max(108, textWidth(b.name) + 8), 24);
  ctx.globalAlpha = 1;
  drawText(ctx, fmt(g.score), 4, 3, PAL.cream, { scale: 2 });
  const mc = g.mult >= 4 ? PAL.gold : g.mult >= 2 ? PAL.yellow : PAL.cream;
  const mp = g.map, L = mp.level;
  drawText(ctx, `${mp.mode === 'patrol' ? 'AIMLESS' : 'VENGEANCE'} X${g.mult.toFixed(2)}`, 4, 15, mc);
  // where this level is up to: laps or Chaos to the 25-man and the 40-man, or the level's own goal
  const goal = g.won ? (L.hudWon ? L.hudWon(g) : 'YOU WIN') : g.clear ? 'LEVEL CLEARED' : L.hud ? L.hud(g) : g.dir.final ? 'BEAT THE 40-MAN'
    : mp.mode === 'patrol' ? (g.lapsMap < RAID_LAPS ? `LAP ${g.lapsMap}/${RAID_LAPS} TO THE RAID` : `LAP ${g.lapsMap}/${FINAL_LAPS} TO THE BIG ONE`)
    : `CHAOS ${Math.floor(g.chaos * 100)}%  ${g.chaos < 0.5 ? 'RAID AT 50' : 'BIG ONE AT 100'}`;
  const line = `LV ${mp.label || mp.n}  ${goal}`, lw = textWidth(line) + 8;
  // a long goal line (the castle's SEIZE YOUR VENGEANCE) gets its backing stretched to fit
  if (lw > 136) { ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.28; ctx.fillRect(136, 21, lw - 136, 9); ctx.globalAlpha = 1; }
  drawText(ctx, line, 4, 22, g.dir.final ? PAL.red : PAL.rock3);
  if (mp.mode === 'chaos') {
    // the Chaos meter, with a tick at the 25-man
    const cx = 8 + textWidth('HOARD ' + fmt(g.points));
    ctx.fillStyle = PAL.ink; ctx.fillRect(cx, 30, 42, 4);
    ctx.fillStyle = g.chaos >= 1 ? PAL.red : PAL.orange; ctx.fillRect(cx + 1, 31, Math.round(40 * Math.min(1, g.chaos)), 2);
    ctx.fillStyle = PAL.cream; ctx.fillRect(cx + 21, 30, 1, 4);
  }
  drawText(ctx, `HOARD ${fmt(g.points)}`, 4, 29, PAL.gold, { alpha: 0.85 });

  // the target frame, as the adventurers see it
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
  drawText(ctx, `${Math.ceil(b.hp)} / ${b.maxhp}`, W - 4, 17, PAL.rock3, { align: 'right' });
  if (ww) drawText(ctx, `WARD ${Math.ceil(b.ward)}`, bx, 17, PAL.frost);

  // patrol status
  const blink = Math.floor(g.t * 3) % 2;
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
  [...g.slots.slice(0, 5).map(k => k === 'roar' ? null : k), spaceKey(g)].forEach((k, i) => {
    const x = x0 + i * (bs + gap), key = i < 5 ? SLOT_KEYS[i] : KEY_HINT.space;
    ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.8; ctx.fillRect(x, y0, bs, bs); ctx.globalAlpha = 1;
    if (!k) {
      ctx.fillStyle = PAL.rock1;
      ctx.fillRect(x, y0, bs, 1); ctx.fillRect(x, y0 + bs - 1, bs, 1); ctx.fillRect(x, y0, 1, bs); ctx.fillRect(x + bs - 1, y0, 1, bs);
      ICONS.empty.forEach((row, r) => { for (let c = 0; c < 8; c++) if (row[c] === '#') ctx.fillRect(x + 3 + c, y0 + 3 + r, 1, 1); });
      drawText(ctx, key, x + bs / 2 + 1, y0 + bs + 1, PAL.rock1, { align: 'center', shadow: false });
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
    drawText(ctx, key, x + bs / 2 + 1, y0 + bs + 1, PAL.rock3, { align: 'center', shadow: false });
  });
  if (b.haste > 0) drawText(ctx, 'ZOOMIES', x0 - 4, 163, PAL.gold, { align: 'right' });

  const climber = g.units.find(u => u.role === 'rider' && u.state === 'climb');
  if (climber && !b.dead) drawText(ctx, `HE IS IN YOUR FUR! SHAKE! [${KEY_HINT.shake}]`, W / 2, 151, PAL.gold, { align: 'center', alpha: blink ? 1 : 0.55 });
  else if (b.taunt) drawText(ctx, 'TAUNTED', W / 2, 151, PAL.red, { align: 'center' });

  if (g.banner) {
    const t = g.banner.t, d = g.banner.dur;
    const a = t < 0.2 ? t / 0.2 : t > d - 0.5 ? Math.max(0, (d - t) / 0.5) : 1;
    drawText(ctx, g.banner.s, W / 2, 34, PAL.cream, { scale: 2, align: 'center', alpha: a });
    if (g.banner.sub) drawText(ctx, g.banner.sub, W / 2, 47, PAL.rock4, { align: 'center', alpha: a });
  }
}

function drawCursor(ctx, mx, my, g) {
  const x = Math.round(mx), y = Math.round(my);
  const col = g.boss.act ? PAL.gold : PAL.cream;
  for (const [dx, dy] of [[-3, 0], [-2, 0], [2, 0], [3, 0], [0, -3], [0, -2], [0, 2], [0, 3]]) {
    ctx.fillStyle = PAL.ink; ctx.fillRect(x + dx + 1, y + dy + 1, 1, 1);
  }
  for (const [dx, dy] of [[-3, 0], [-2, 0], [2, 0], [3, 0], [0, -3], [0, -2], [0, 2], [0, 3]]) px(ctx, x + dx, y + dy, col);
}

// one thing at a time with the game's own art, for the Humanstiary's portraits and debug.js
export const drawThing = {
  unit: drawUnit, rider: drawRider, add: drawAdd,
  horse: (ctx, o, g) => drawHorse(ctx, o.x, o.y, o.face, o.walk, false, g.t),
  critter: (ctx, c, g) => (CRITTER_ART[c.kind] || drawCritter)(ctx, c, g, H_ART),
  prop: (ctx, p, g) => { const draw = PROP_ART[p.kind]; if (draw) draw(ctx, p, g, H_ART); },
  rock: (ctx, x, y, other) => other ? drawRock(ctx, x, y, 5.6, 2, 7) : drawRock(ctx, x, y, 6.2, 1, 3),
};
