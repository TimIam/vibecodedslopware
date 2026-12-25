// Everything that happens on the water: voyages, sailing your own vessel, the shipyard, the chart and harbours.
// Exposes for others: voyage, catchInfo(), ground, frenzy, vessel, dock. See docs/CONTRACT.md.
import * as THREE from 'three';
import { clamp, fmtMoney, noise2 } from '../core/util.js';
import { rollCatch } from '../core/catch.js';
import { ISLAND_BY_ID } from '../data/islands.js';
import { GROUNDS, ISLES, LANDMARKS, MATS, canPay, hullOf, nextGoal, status, topSpeed } from './sea-data.js';
import { createHud, ICON } from './sea-hud.js';
import { createShipyard } from './build.js';
import { createChase, createVessel } from './sea-vessel.js';
import { PROFILES } from './sea-isles.js';
import { legName } from './voyage.js';

export function createSea(ctx) {
  const { events, input } = ctx, hud = createHud(ctx), chase = createChase(ctx);
  let open = null, voyage = null, waypoint = null, frenzy = null, frenzyT = 70, ground = null, dock = null, back = 'walk', holderT = 40, enteredAt = -1, busy = false, edgeT = 0, guest = null, saveT = 0, helmed = false, welcomeT = 0;
  const d = () => ctx.state.data, has = id => d().modules.includes(id), here = () => open && ctx.world.current?.decks === open.vessel.decks;
  const known = g => g.known || has('fish_finder') || d().flags['ground_' + g.id];

  // --- helpers -------------------------------------------------------------------------------------------------
  const api = {
    hud, get vessel() { return voyage?.vessel || open?.vessel || null; }, get open() { return open; }, get voyage() { return voyage; }, get frenzy() { return frenzy; }, get ground() { return ground; }, get dock() { return dock; }, get waypoint() { return waypoint; }, set waypoint(w) { waypoint = w; },
    async fade(fn) { let ran = false; await ctx.ui.fade?.(async () => { ran = true; await fn(); }); if (!ran) await fn(); },
    // what the sea does to the odds right here; null away from the Open Blue
    catchInfo() {
      if (!open || voyage) return null; const hot = !!ground, f = ground && ground === frenzy;
      return { ground: ground?.name || null, hotspot: hot, luck: (ground?.luck || 0) + (hot && has('outriggers') ? 0.14 : 0) + (f ? 0.25 : 0), favour: ground?.favour || {}, bite: (has('lanterns') ? 1.1 : 1) * (hot ? 1.2 : 1) * (f ? 1.35 : 1), strength: has('fighting_chair') ? 0.15 : 0 };
    },
    // somewhere on deck a person can stand, by the helm if possible, looking over the bow
    standing(v = open.vessel) {
      const h = v.boat.helm, free = (x, z) => { const ok = v.decks.some(k => Math.abs(x - k.local.x) < k.w / 2 - 0.25 && Math.abs(z - k.local.z) < k.l / 2 - 0.25); return ok && !v.colliders.some(c => Math.hypot(x - c.local.x, z - c.local.z) < c.r + 0.34); };
      let best = null, bd = 1e9; for (let x = -v.width / 2; x <= v.width / 2; x += 0.35) for (let z = -v.length / 2; z <= v.length / 2; z += 0.35) { if (!free(x, z)) continue; const q = Math.hypot(x - h.x, z - h.z - 0.9); if (q < bd) { bd = q; best = [x, z]; } }
      const [x, z] = best || [h.x, h.z], c = Math.cos(v.yaw), s = Math.sin(v.yaw); return { x: v.pos.x + x * c + z * s, z: v.pos.z - x * s + z * c, yaw: v.yaw + Math.PI };
    },
    resettle() { if (!here()) return; const p = api.standing(); for (const it of ctx.world.current.interactables) it.move?.(); ctx.player.pos.x = p.x; ctx.player.pos.z = p.z; ctx.player.teleport(p.x, p.z, ctx.player.yaw); },
    enterOpen(o) { open = o; helmed = false; ground = dock = null; chase.reset(o.vessel); },
    leaveOpen(o) { if (open === o) { open = null; ground = dock = null; if (hud.sheetOpen) hud.close(); hud.show({}); } },
    interactables(o) {
      // how squarely the player faces a point: the wheel stands within arm's reach on a small raft, so E goes to the flotsam you are looking at, not to the helm
      const facing = q => { const p = ctx.player.pos, dx = q.x - p.x, dz = q.z - p.z; return (-dx * Math.sin(ctx.player.yaw) - dz * Math.cos(ctx.player.yaw)) / (Math.hypot(dx, dz) || 1); };
      const v = o.vessel, helm = { id: 'helm', pos: new THREE.Vector3(), radius: 1.9, label: 'Take the helm', enabled: () => !(gaff.it && facing(gaff.it.pos) > 0.7), action: takeHelm, move() { const h = v.boat.helm; v.toWorld(h.x, h.y, h.z, helm.pos); } };
      const gaff = { id: 'gaff', pos: new THREE.Vector3(0, -99, 0), radius: 5.6, it: null, enabled: () => !!gaff.it, label: () => `Haul in the ${gaff.it?.name || 'flotsam'}`, action: () => gaff.it && o.salvage.collect(gaff.it), move() { const q = o.salvage.nearest(ctx.player.pos, 5.2, it => facing(it.pos) > 0.3); gaff.it = q; if (q) { q.name = { crate: 'crate', barrel: 'barrel', drum: 'drum', pallet: 'pallet', hatch: 'steel hatch', sail: 'sailcloth', chest: 'chest' }[q.kind]; gaff.pos.copy(q.pos); } else gaff.pos.set(0, -99, 0); } };
      helm.move(); return [helm, gaff];
    },
    openSheet(kind, render) { if (ctx.mode !== 'build') back = ctx.mode === 'menu' ? 'walk' : ctx.mode; ctx.setMode('build'); events.emit('prompt', { text: null }); events.emit('sfx', { name: 'ui_open' }); hud.open(kind, render); },
    closeSheet() { if (!hud.sheetOpen) return; hud.close(); events.emit('sfx', { name: 'ui_click' }); if (ctx.mode === 'build') ctx.setMode(back); if (back === 'walk') { chase.leave(); ctx.player.applyCamera(); } },
  };
  const yard = createShipyard(ctx, api); api.yard = yard;

  // --- voyages -------------------------------------------------------------------------------------------------
  events.on('passage:bought', async ({ to }) => {
    if (busy) return; busy = true; ctx.ui.closePanel?.();
    try {
      if (to === 'open' || !PROFILES[to]) { await api.fade(async () => { d().flags.seaPos = null; await ctx.travelTo(to); }); if (to === 'open') { welcome(); } return; }
      await api.fade(async () => {
        voyage = { from: ctx.world.current?.id, to }; await ctx.world.load('open');
        ctx.sky.setLocation(to); // the crossing takes the light of where you are going
        chase.reset(voyage.vessel); ctx.setMode('sail'); syncRider(voyage.vessel); chase.update(0.016, voyage.vessel);
      });
      hud.note(legName(to), 'Dead ahead. Pick up anything that floats.', 5); events.emit('voyage:started', { to }); hud.show({ compass: true, helm: true });
    } catch (e) { voyage = null; await ctx.travelTo(to); throw e; } finally { busy = false; }
  });
  async function arrive(skipped) {
    if (busy) return; busy = true; const v = voyage; hud.show({}); events.emit('sfx', { name: 'horn' });
    try { await api.fade(async () => { voyage = null; chase.leave(); await ctx.travelTo(v.to); }); } finally { voyage = null; busy = false; hud.show({}); }
    events.emit('voyage:arrived', { id: v.to, skipped: !!skipped }); if (v.purse) events.emit('toast', { text: `Salvaged on the way: ${fmtMoney(v.purse)}` });
  }

  // --- the vessel ----------------------------------------------------------------------------------------------
  function takeHelm() { if (!here()) return; helmed = true; enteredAt = ctx.time.t; chase.reset(open.vessel); ctx.setMode('sail'); events.emit('prompt', { text: null }); }
  function leaveHelm() { helmed = false; const p = api.standing(); chase.leave(); ctx.player.teleport(p.x, p.z, p.yaw); ctx.setMode('walk'); savePos(); }
  function savePos() { if (!open) return; const v = open.vessel; d().flags.seaPos = { x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), yaw: +v.yaw.toFixed(3) }; ctx.state.save(); }
  // keep the player's body at the wheel: shadows, sound and life follow it
  const tmp = new THREE.Vector3(); function syncRider(v) { const h = v.boat.helm; v.toWorld(h.x, h.y, h.z, tmp); ctx.player.pos.copy(tmp); ctx.player.yaw = v.yaw + Math.PI; }

  // the first-time note waits until you are really on the water with your hands free (see sailOpen)
  function welcome() { welcomeT = 11; }

  // --- harbours ------------------------------------------------------------------------------------------------
  function harbour(isle) {
    const info = ISLAND_BY_ID[isle.id], bonus = has('trophy_mast') ? 1.1 : 1;
    api.openSheet('harbour', s => {
      const v = Math.round(ctx.state.coolerValue() * bonus), n = d().cooler.length, page = document.createElement('div'); page.className = 'sea-page';
      page.innerHTML = `<h2>${info.name}</h2><p>${info.subtitle}</p><div class="sea-stats"><div><b>${fmtMoney(d().money)}</b>in hand</div><div><b>${n}/${ctx.state.coolerCap()}</b>in the cooler</div><div><b>${Math.round(d().hunger)}%</b>fed</div></div><div class="sea-list"></div><h3>Chandlery</h3>`;
      const list = page.querySelector('.sea-list'), btn = (a, b, fn, off, quiet) => { const e = document.createElement('button'); e.innerHTML = `<span>${a}</span><span>${b}</span>`; e.disabled = !!off; if (quiet) e.className = 'quiet'; e.onclick = fn; list.append(e); };
      btn('Sell the whole catch', n ? fmtMoney(v) : 'Cooler is empty', () => { const base = ctx.state.sellAll(); if (bonus > 1) ctx.state.earn(base * (bonus - 1)); hud.refresh(); }, !n);
      btn(info.food.name, fmtMoney(info.food.price), () => { if (ctx.state.spend(info.food.price)) ctx.state.feed(info.food.restore); hud.refresh(); }, d().money < info.food.price || d().hunger > 97);
      btn(`Row ashore to ${info.vendorName}`, '', () => ashore(isle.id), false, true);
      for (const [k, m] of Object.entries(MATS)) { const e = document.createElement('div'); e.className = 'sea-buy'; e.innerHTML = `${ICON[k]}<span>${m.name} <span style="opacity:.6">(have ${d().materials[k]})</span></span>`; for (const q of [1, 5]) { const b = document.createElement('button'); b.className = 'quiet'; b.textContent = `${q} for ${fmtMoney(m.price * q)}`; b.disabled = d().money < m.price * q; b.onclick = () => { if (ctx.state.spend(m.price * q)) { d().materials[k] += q; ctx.state.save(); events.emit('sfx', { name: 'buy' }); hud.bump([k]); hud.refresh(); } }; e.append(b); } page.append(e); }
      const x = document.createElement('button'); x.className = 'sea-x quiet'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close'); x.onclick = () => api.closeSheet(); page.append(x); s.append(page);
    });
  }
  async function ashore(id) { if (busy) return; busy = true; savePos(); hud.close(); chase.leave(); try { await api.fade(() => ctx.travelTo(id)); } finally { busy = false; } }
  // on an island in phase 2 the dock boat rows you back to your own ship, which lies at anchor in the bay
  events.on('location', async ({ id }) => {
    guest = null; if (id === 'open' || d().phase !== 2) return; const loc = ctx.world.current, isl = ISLAND_BY_ID[id]; if (!isl) return;
    const it = loc.interactables.find(i => i.id === 'boat'); if (it) { it.label = 'Row back to your ship'; it.action = async () => { if (busy) return; busy = true; try { await api.fade(() => ctx.travelTo('open')); } finally { busy = false; } }; }
    try { const m = loc.mooring || { x: 3, z: isl.radius * 1.3 }, L = [6, 9, 13, 19, 30][['raft', 'deck', 'sloop', 'trawler_own', 'flagship'].indexOf(d().boat)] || 8, v = await createVessel(ctx, d().boat || 'raft', { modules: d().modules, x: m.x + 26 + L * 0.6, z: m.z + 12 + L * 0.8, yaw: 1.15 }); if (ctx.world.current !== loc) return v.dispose(); loc.group.add(v.root); guest = { v, loc }; const od = loc.dispose; loc.dispose = () => { od?.call(loc); v.dispose(); if (guest?.v === v) guest = null; }; } catch (e) { console.warn('anchored ship', e); }
  });

  // --- the chart -----------------------------------------------------------------------------------------------
  const coast = {}; for (const i of ISLES) { const p = PROFILES[i.id], pts = []; for (let a = 0; a < 90; a++) { const q = a / 90 * Math.PI * 2; let r = p.r * 1.35; while (r > 4 && p.h(Math.cos(q) * r, Math.sin(q) * r) < 0) r -= 2; pts.push([Math.cos(q) * r, Math.sin(q) * r]); } coast[i.id] = pts; }
  let paper = null;
  function chart() {
    if (!open) return;
    api.openSheet('chart', s => {
      s.style.justifyContent = 'center'; const box = document.createElement('div'); box.className = 'sea-chart'; const cv = document.createElement('canvas'), W = cv.width = 1500, H = cv.height = 1200, g = cv.getContext('2d'), K = 0.86, X = x => W / 2 - x * K, Y = z => H / 2 + 70 - z * K; box.append(cv);
      if (!paper) { paper = document.createElement('canvas'); paper.width = 375; paper.height = 300; const q = paper.getContext('2d'), im = q.createImageData(375, 300); for (let y = 0, o = 0; y < 300; y++) for (let x = 0; x < 375; x++, o += 4) { const n = noise2(x * 0.02, y * 0.02) * 0.5 + noise2(x * 0.09, y * 0.09) * 0.3 + noise2(x * 0.6, y * 0.6) * 0.2, e = Math.min(x, y, 374 - x, 299 - y), v = 0.82 + n * 0.2 - Math.max(0, 1 - e / 34) * 0.2; im.data[o] = 236 * v; im.data[o + 1] = 219 * v; im.data[o + 2] = 182 * v; im.data[o + 3] = 255; } q.putImageData(im, 0, 0); }
      g.drawImage(paper, 0, 0, W, H); g.strokeStyle = '#6a4a2a55'; g.lineWidth = 2; g.strokeRect(34, 34, W - 68, H - 68); g.lineWidth = 6; g.strokeRect(24, 24, W - 48, H - 48);
      g.lineWidth = 1; g.strokeStyle = '#6a4a2a26'; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.beginPath(); g.moveTo(X(-560), Y(-430)); g.lineTo(X(-560) + Math.cos(a) * 2200, Y(-430) + Math.sin(a) * 2200); g.save(); g.beginPath(); g.rect(34, 34, W - 68, H - 68); g.clip(); g.beginPath(); g.moveTo(X(-560), Y(-430)); g.lineTo(X(-560) + Math.cos(a) * 2200, Y(-430) + Math.sin(a) * 2200); g.stroke(); g.restore(); }
      g.save(); g.translate(X(-560), Y(-430)); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); g.fillStyle = i % 2 ? '#8a6238' : '#4a2f1a'; const R = i % 2 ? 42 : 70; g.beginPath(); g.moveTo(0, -R); g.lineTo(9, -11); g.lineTo(0, 0); g.fill(); g.globalAlpha = 0.45; g.beginPath(); g.moveTo(0, -R); g.lineTo(-9, -11); g.lineTo(0, 0); g.fill(); g.restore(); } g.fillStyle = '#4a2f1a'; g.textAlign = 'center'; g.font = '600 26px Georgia'; g.fillText('N', 0, -80); g.restore();
      const ink = '#4a2f1a', label = (t, x, y, f = '600 27px Georgia', c = ink) => { g.font = f; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#ead9b4cc'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
      // names step aside for the ship and the course mark: returns the baseline to use for lines of text reaching from y-up to y+down
      const v = open.vessel, marks = [[X(v.pos.x), Y(v.pos.z), 26]]; if (waypoint) marks.push([X(waypoint.x), Y(waypoint.z), 15]);
      const clearOf = (x, y, lines, up, down) => { const w = Math.max(...lines.map(([t, f]) => (g.font = f, g.measureText(t).width))); let b = y; for (let k = 0; k < 2; k++) for (const [mx, my, r] of marks) if (Math.abs(mx - x) < w / 2 + r && my + r > b - up && my - r < b + down) b = my > y + (down - up) / 2 ? my - r - down - 3 : my + r + up + 3; return b; };
      for (const i of open.isles) { const c = Math.cos(i.yaw), n = Math.sin(i.yaw), poly = coast[i.id].map(([x, z]) => [i.x + x * c + z * n, i.z - x * n + z * c]); for (let k = 4; k >= 0; k--) { g.beginPath(); poly.forEach(([x, z], q) => { const f = 1 + k * 0.075; g[q ? 'lineTo' : 'moveTo'](X(i.x + (x - i.x) * f), Y(i.z + (z - i.z) * f)); }); g.closePath(); if (k) { g.strokeStyle = `rgba(60,90,100,${0.42 - k * 0.08})`; g.lineWidth = 1.6; g.stroke(); } else { g.fillStyle = { castaway: '#dcc083', mangrove: '#94975c', frostfang: '#c9cfcb', lantern: '#a3a56b', ember: '#7c6152' }[i.id]; g.fill(); g.strokeStyle = ink; g.lineWidth = 2.6; g.stroke(); } }
        g.strokeStyle = '#4a2f1a99'; g.lineWidth = 2; const pk = { frostfang: 6, ember: 3, lantern: 4 }[i.id] || 0; for (let q = 0; q < pk; q++) { const x = X(i.x) + (q - (pk - 1) / 2) * 24, y = Y(i.z) + (q % 2) * 14, h = i.id === 'lantern' ? 13 : 28; g.beginPath(); g.moveTo(x - h * 0.6, y); g.lineTo(x, y - h); g.lineTo(x + h * 0.6, y); g.stroke(); } const name = ISLAND_BY_ID[i.id].name; label(name, X(i.x), clearOf(X(i.x), Y(i.z) + i.r * K + 36, [[name, '600 27px Georgia']], 21, 7)); }
      for (const l of LANDMARKS) { const x = X(l.x), y = Y(l.z); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 2.6; g.beginPath(); if (l.kind === 'lighthouse') { g.moveTo(x - 7, y + 9); g.lineTo(x - 4, y - 14); g.lineTo(x + 4, y - 14); g.lineTo(x + 7, y + 9); g.closePath(); g.moveTo(x - 9, y - 18); g.lineTo(x - 20, y - 23); g.moveTo(x + 9, y - 18); g.lineTo(x + 20, y - 23); } else if (l.kind === 'arch') { g.moveTo(x - 13, y + 8); g.arc(x, y - 3, 13, Math.PI, 0); g.lineTo(x + 13, y + 8); } else { g.moveTo(x - 15, y + 4); g.quadraticCurveTo(x, y + 14, x + 15, y); g.moveTo(x - 3, y + 6); g.lineTo(x + 4, y - 17); g.moveTo(x - 5, y - 9); g.lineTo(x + 9, y - 6); } g.stroke(); }
      for (const q of GROUNDS) { if (!known(q)) { label('?', X(q.x), Y(q.z) + 9, '600 30px Georgia', '#4a2f1a77'); continue; } const f = frenzy?.id === q.id; g.setLineDash([8, 7]); g.beginPath(); g.arc(X(q.x), Y(q.z), q.r * K, 0, 7); g.strokeStyle = f ? '#b3321c' : '#2f6472'; g.lineWidth = f ? 4 : 2.4; g.stroke(); g.setLineDash([]); g.fillStyle = f ? '#b3321c22' : '#2f647216'; g.fill(); const sub = f ? 'Feeding frenzy' : ctx.state.fishInfo(Object.keys(q.favour)[0])?.name, ty = clearOf(X(q.x), Y(q.z) - 2, [[q.name, 'italic 600 21px Georgia'], [sub, 'italic 17px Georgia']], 17, 28); label(q.name, X(q.x), ty, 'italic 600 21px Georgia', f ? '#9c2816' : '#24505c'); label(sub, X(q.x), ty + 23, 'italic 17px Georgia', f ? '#9c2816' : '#24505c'); }
      if (waypoint) { g.setLineDash([12, 9]); g.strokeStyle = '#9c2816'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(v.pos.x), Y(v.pos.z)); g.lineTo(X(waypoint.x), Y(waypoint.z)); g.stroke(); g.setLineDash([]); const x = X(waypoint.x), y = Y(waypoint.z); g.lineWidth = 6; g.beginPath(); g.moveTo(x - 11, y - 11); g.lineTo(x + 11, y + 11); g.moveTo(x + 11, y - 11); g.lineTo(x - 11, y + 11); g.stroke(); }
      g.save(); g.translate(X(v.pos.x), Y(v.pos.z)); g.rotate(-v.yaw); g.fillStyle = '#9c2816'; g.strokeStyle = '#f4e6c4'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -23); g.quadraticCurveTo(14, -3, 9, 17); g.lineTo(-9, 17); g.quadraticCurveTo(-14, -3, 0, -23); g.stroke(); g.fill(); g.restore(); label('The Open Blue', 300, H - 92, '600 50px Georgia'); label('and everything in it', 300, H - 56, 'italic 22px Georgia');
      cv.onclick = e => { const r = cv.getBoundingClientRect(), x = -((e.clientX - r.left) / r.width * W - W / 2) / K, z = -((e.clientY - r.top) / r.height * H - H / 2 - 70) / K; const near = [...ISLES.map(i => ({ ...i, name: ISLAND_BY_ID[i.id].name, rr: PROFILES[i.id].r })), ...GROUNDS.filter(known).map(q => ({ ...q, rr: q.r }))].find(q => Math.hypot(q.x - x, q.z - z) < q.rr + 14); waypoint = near ? { x: near.x, z: near.z, r: near.rr, name: near.name } : { x, z, r: 12, name: 'Your mark' }; events.emit('sfx', { name: 'ui_click' }); hud.refresh(); };
      const bar = document.createElement('div'); bar.className = 'bar'; const dist = waypoint ? Math.hypot(waypoint.x - v.pos.x, waypoint.z - v.pos.z) : 0; bar.innerHTML = `<span>${waypoint ? `Course set for <b>${waypoint.name}</b>, ${Math.round(dist)} m, about ${Math.max(1, Math.round(dist / v.topSpeed))} seconds at full speed` : 'Click the chart to set a course'}</span>`; const bx = document.createElement('div'); bx.style.cssText = 'display:flex;gap:8px';
      const add = (t, fn, q) => { const b = document.createElement('button'); b.textContent = t; if (q) b.className = 'quiet'; b.onclick = fn; bx.append(b); };
      if (waypoint && has('cabin') && dist > 90 && !ctx.tournament?.active) add('Sleep until we arrive', sleep); if (waypoint) add('Clear', () => { waypoint = null; hud.refresh(); }, true); add('Close', () => api.closeSheet(), true); bar.append(bx); box.append(bar); s.append(box);
    });
  }
  async function sleep() {
    if (busy || !waypoint) return; busy = true; const w = waypoint, v = open.vessel; api.closeSheet();
    try { await api.fade(async () => { const a = Math.atan2(w.x - v.pos.x, w.z - v.pos.z), stop = w.name === ISLAND_BY_ID[ISLES.find(i => i.x === w.x)?.id]?.name ? w.r + 26 + v.length / 2 : 6; let q = Math.hypot(w.x - v.pos.x, w.z - v.pos.z) - stop; v.v = 0; v.yaw = a; while (q > 0 && open.heightAt(w.x - Math.sin(a) * (stop), w.z - Math.cos(a) * stop) > -4 && q-- > 0) w.r++; v.pos.x = w.x - Math.sin(a) * stop; v.pos.z = w.z - Math.cos(a) * stop; let guard = 0; while (open.heightAt(v.pos.x, v.pos.z) > -5 && guard++ < 60) { v.pos.x -= Math.sin(a) * 3; v.pos.z -= Math.cos(a) * 3; } v.wake.reset(); v.place(); ctx.state.tick(45); open.salvage.seed(5); if (ctx.mode === 'sail') chase.reset(v); else if (!helmed) api.resettle(); savePos(); }); hud.note(w.name, 'You slept like an anchor', 4); } finally { busy = false; }
  }

  // --- each frame ----------------------------------------------------------------------------------------------
  function marks() {
    const out = open.isles.map(i => ({ x: i.x, z: i.z, label: ISLAND_BY_ID[i.id].name, color: '#f3ead6' })); for (const g of GROUNDS) if (known(g) && g !== ground && g.id !== frenzy?.id) out.push({ x: g.x, z: g.z, label: g.name, color: '#7fd0dc' });
    if (frenzy && (has('fish_finder') || known(frenzy))) out.push({ x: frenzy.x, z: frenzy.z, label: `${frenzy.name} (frenzy)`, color: '#ff8a5c', big: !waypoint }); if (waypoint) out.push({ x: waypoint.x, z: waypoint.z, label: waypoint.name, color: '#e9b861', big: true }); return out;
  }
  function sailOpen(dt, t) {
    const v = open.vessel, i = input, sailing = ctx.mode === 'sail', p = ctx.player, riding = here() && !sailing && !helmed; let l0, y0, yaw0;
    if (riding) { l0 = v.toLocal(p.pos.x, p.pos.z); y0 = v.decks[0]?.y ?? 0; yaw0 = v.yaw; }
    let steer = 0, drive = null;
    if (sailing) { steer = (i.down('KeyA') || i.down('ArrowLeft') ? 1 : 0) - (i.down('KeyD') || i.down('ArrowRight') ? 1 : 0); drive = (i.down('KeyW') || i.down('ArrowUp') ? 1 : 0) - (i.down('KeyS') || i.down('ArrowDown') ? 1 : 0); if (i.pressed('Space')) { v.throttle = 0; } if (!drive && Math.abs(v.throttle) < 0.06) v.throttle = 0; }
    v.topSpeed = topSpeed(d()); v.update(dt, t, { steer, drive });
    // shallow water and rock push back
    for (const s of [1, -1]) { const a = v.length * 0.5 * s, x = v.pos.x + Math.sin(v.yaw) * a, z = v.pos.z + Math.cos(v.yaw) * a; if (open.heightAt(x, z) > -3) { const o = [...open.isles, ...open.marks].reduce((m, q) => Math.hypot(q.x - x, q.z - z) - q.r < Math.hypot(m.x - x, m.z - z) - m.r ? q : m), dx = v.pos.x - o.x, dz = v.pos.z - o.z, n = Math.hypot(dx, dz) || 1; if (Math.abs(v.v) > 3) { ctx.fx.splash?.(tmp.set(x, 0, z), 1.6); events.emit('sfx', { name: 'splash_big' }); hud.note('Too shallow', 'Give her more water', 2); } v.knock(dx / n * 7 * dt + dx / n * 0.05, dz / n * 7 * dt + dz / n * 0.05, 0.4); if (v.throttle * s > 0) v.throttle = 0; v.place(); } }
    // fend off the committee barge: nearest point along the keel
    const bg = ctx.tournament?.barge; if (bg && Number.isFinite(bg.x)) { const l = v.toLocal(bg.x, bg.z), hl = Math.max(0, v.length / 2 - v.width / 2), kz = clamp(l.z, -hl, hl), c = Math.cos(v.yaw), n = Math.sin(v.yaw), kx = v.pos.x + kz * n, kzz = v.pos.z + kz * c, dx = kx - bg.x, dz = kzz - bg.z, q = Math.hypot(dx, dz) || 1, need = (bg.r || 9) * 0.82 + v.width / 2; if (q < need) { if (Math.abs(v.v) > 3) { events.emit('sfx', { name: 'splash_big', volume: 0.6 }); hud.note('Mind the paintwork!', 'The committee is watching', 2.4); } v.knock(dx / q * (need - q), dz / q * (need - q), 0.6); v.place(); } }
    const R = Math.hypot(v.pos.x, v.pos.z); if (R > 900) { v.pos.x *= 900 / R; v.pos.z *= 900 / R; if ((edgeT -= dt) < 0) { edgeT = 8; hud.note('Nothing but weather out there', 'Turn back toward the islands', 4); } }
    if (riding) { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); p.pos.x = v.pos.x + l0.x * c + l0.z * s; p.pos.z = v.pos.z - l0.x * s + l0.z * c; p.pos.y += (v.decks[0]?.y ?? 0) - y0; p.yaw += v.yaw - yaw0; if (['walk', 'fish', 'menu'].includes(ctx.mode)) p.applyCamera(); }
    else { syncRider(v); if (sailing || ctx.mode === 'menu') chase.update(dt, v); }
    if (here()) for (const it of ctx.world.current.interactables) it.move?.();
    open.salvage.onGot ||= null; open.salvage.update(dt, t, { crane: has('crane') });

    const g = open.grounds.find(q => Math.hypot(q.x - v.pos.x, q.z - v.pos.z) < q.r + 8) || null;
    if (g !== ground) { ground = g; if (g) { if (!d().flags['ground_' + g.id]) { d().flags['ground_' + g.id] = 1; ctx.state.save(); } hud.note(g.name, g === frenzy ? 'Feeding frenzy! Get a line in!' : g.blurb, 5); events.emit('sea:ground', { id: g.id, name: g.name }); } }
    frenzyT -= dt; if (frenzyT <= 0) { if (frenzy) { frenzy = null; frenzyT = 80 + Math.random() * 60; } else { const c = open.grounds.filter(known); frenzy = c[Math.floor(Math.random() * c.length)]; frenzyT = 170; if (frenzy) { events.emit('sea:frenzy', { id: frenzy.id, name: frenzy.name }); if (!ctx.tournament?.active && ctx.mode !== 'build') hud.note(`Feeding frenzy: ${frenzy.name}`, 'Gulls are going mad over there', 5); } } }
    if (has('rod_holders') && ground && !ctx.tournament?.active && !busy) { holderT -= dt; if (holderT <= 0) { holderT = 55 + Math.random() * 20; idleCatch(); } }
    const o = open.isles.find(q => Math.hypot(q.x - v.pos.x, q.z - v.pos.z) < q.r + 62 + v.length / 2) || null; if (o !== dock) { dock = o; if (o && ctx.mode !== 'build') hud.note(ISLAND_BY_ID[o.id].name, ctx.ui.touch ? 'Tap Harbour to put in' : '<kbd>F</kbd> Put in at the harbour', 5); }

    const goal = nextGoal(d()), ready = !!goal && !status(d(), goal), m = ctx.mode;
    hud.show({ compass: ['sail', 'walk'].includes(m), helm: m === 'sail', stock: !!goal && ['sail', 'walk'].includes(m) && !ctx.tournament?.active });
    if (m === 'sail' || m === 'walk') { hud.compass(v.pos, m === 'sail' ? v.yaw : p.yaw - Math.PI, marks()); hud.stock(d(), goal, ready); }
    if (m === 'sail') { const th = v.throttle; hud.speed(v.v, th, th < -0.02 ? 'Astern' : th < 0.02 ? 'Stopped' : th < 0.4 ? 'Slow ahead' : th < 0.85 ? 'Half ahead' : 'Full ahead'); hud.keys(`${dock ? '<kbd>F</kbd>Harbour &nbsp; ' : ''}<kbd>E</kbd>Leave helm &nbsp; <kbd>C</kbd>View &nbsp; <kbd>B</kbd>Shipyard &nbsp; <kbd>M</kbd>Chart`); }
    if (welcomeT > 0 && (m === 'sail' || m === 'walk') && !ctx.tournament?.active && (welcomeT -= dt) <= 0) hud.note('Cast at the flotsam', `Hook drifting crates for materials. ${ctx.ui.touch ? 'Tap Build for the shipyard, Chart for the chart.' : '<kbd>B</kbd> opens the shipyard, <kbd>M</kbd> the chart.'}`, 9);
    // keys
    if ((m === 'sail' || m === 'walk') && !busy) {
      if (m === 'sail' && i.pressed('KeyE') && t - enteredAt > 0.25) return leaveHelm(); if (m === 'sail' && i.pressed('KeyC')) chase.toggle();
      if (i.pressed('KeyB')) yard.open(); else if (i.pressed('KeyM')) chart(); else if (i.pressed('KeyF') && dock) harbour(dock);
    } else if (m === 'build') { if (i.pressed('Escape') || i.pressed('KeyB') && hud.sheetOpen?.kind === 'yard' || i.pressed('KeyM') && hud.sheetOpen?.kind === 'chart' || i.pressed('KeyF') && hud.sheetOpen?.kind === 'harbour') api.closeSheet(); else if (hud.sheetOpen?.kind !== 'chart') yard.camera(dt); }
    if ((saveT += dt) > 15) { saveT = 0; savePos(); }
  }
  function idleCatch() {
    let c; for (let q = 0; q < 12; q++) { c = rollCatch({ where: 'open', bait: d().equipped.bait, rod: d().equipped.rod, noJunk: true, favour: ground.favour }); if (c.rarity === 'common' || (c.rarity === 'uncommon' && q > 3)) break; } if (c.rarity !== 'common' && c.rarity !== 'uncommon') return;
    if (d().cooler.length >= ctx.state.coolerCap()) return; ctx.state.record(c); ctx.state.addCatch(c); ctx.events.emit('sfx', { name: 'plop' }); events.emit('toast', { text: `Rod holder: ${c.name}, ${c.kg.toFixed(1)} kg` });
  }
  events.on('salvage', ({ name, got, cash }) => { hud.bump(Object.keys(got)); hud.note(name, Object.entries(got).map(([k, n]) => `+${n} ${MATS[k].name.toLowerCase()}`).join(', ') + (cash ? `, +${fmtMoney(cash)}` : ''), 2.4); });
  events.on('game:started', () => { if (ctx.world.current?.id === 'open' && open && !d().modules.length) welcome(); });
  events.on('tournament:end', async e => { if (e?.place >= 1 && e.place <= 3 && open?.vessel && has('trophy_mast')) { await open.vessel.setBoat(d().boat, d().modules); if (here() && !helmed) api.resettle(); } });
  events.on('reset', () => { waypoint = frenzy = null; });

  api.update = (dt, t) => {
    hud.update(dt);
    if (voyage?.vessel && ctx.world.current?.voyage) {
      if (busy) { chase.update(dt, voyage.vessel); return; } // fading in or out
      if (ctx.mode !== 'sail') { if (ctx.mode === 'menu') chase.update(dt, voyage.vessel); return; } const v = voyage.vessel, arrived = voyage.drive(dt, t, hud); syncRider(v); chase.update(dt, v);
      hud.show({ compass: true, helm: true }); hud.compass(v.pos, v.yaw, [{ x: voyage.isle.x, z: voyage.isle.z - voyage.isle.r, label: legName(voyage.to), big: true }]); hud.speed(v.v, v.throttle, v.boost > 0.1 ? 'Riding the swell' : 'Making way');
      hud.keys('<kbd>W</kbd><kbd>S</kbd>Throttle &nbsp; <kbd>A</kbd><kbd>D</kbd>Steer &nbsp; <kbd>C</kbd>View &nbsp; <kbd>Enter</kbd>Skip'); if (input.pressed('KeyC')) chase.toggle();
      if (!busy && (arrived || input.pressed('Enter'))) arrive(!arrived); return;
    }
    if (open && here() && ctx.mode !== 'title') sailOpen(dt, t); else if (open && here()) open.vessel.update(dt, t, {});
    if (guest) guest.v.update(dt, t, {});
  };
  api.debug = { harbour: id => harbour(open.isles.find(i => i.id === id)), chart, takeHelm, leaveHelm, warp(x, z, yaw = open.vessel.yaw) { const v = open.vessel; v.pos.x = x; v.pos.z = z; v.yaw = yaw; v.v = 0; v.wake.reset(); v.place(); ctx.mode === 'sail' ? chase.reset(v) : api.resettle(); }, frenzyNow() { frenzyT = 0; }, sleep, arrive };
  return api;
}
