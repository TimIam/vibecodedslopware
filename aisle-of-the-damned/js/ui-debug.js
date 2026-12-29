// Aisle of the Damned: the debug menu. F9 opens it, but only when the page was opened with ?debug or this browser
// has the flag (localStorage aotd.debug = '1'; the menu's "Remember" box sets it). Nothing else in the game knows it
// exists: without the flag F9 does nothing and the window stays hidden.
//
//   Look       live multipliers on the scene's own light (scenery.js tweakLook): exposure, saturation, contrast,
//              bloom and its threshold, vignette, sun, sky fill, sky reflections, fog distance, tone mapping, the
//              time of day, the graphics tier. "Copy values" puts the numbers on the clipboard for Tim to send back.
//              The sliders are remembered in this browser (aotd.debug.look) until Reset.
//   Teleport   every town, stable, gate, named place, dungeon door, world boss, road out and quest giver in the zone you
//              are in, and a zone picker that enters another zone the game's own way (G.enter).
//   Cheats     invincible (no damage, no death), full heal, set level, give gold.
// Teleports and cheats are the local world's only: online the server owns position, health, level and gold, so they
// are switched off there and say so. None of this writes to the server.
import * as W from './world.js';
import { SIEGE_ZONES, DEPTHS } from './siege/data.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FLAG = 'aotd.debug', LOOK_KEY = 'aotd.debug.look';
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };
export const enabled = () => new URLSearchParams(location.search).has('debug') || store.get(FLAG) === '1';

const SLIDERS = [
  ['exposure', 'Brightness (exposure)', 0.3, 2.5, 0.01],
  ['sun', 'Sun intensity', 0, 3, 0.01],
  ['hemi', 'Ambient (sky fill)', 0, 3, 0.01],
  ['env', 'Sky reflections', 0, 3, 0.01],
  ['sat', 'Saturation', 0, 2, 0.01],
  ['contrast', 'Contrast', 0.5, 1.6, 0.01],
  ['bloom', 'Bloom', 0, 3, 0.01],
  ['threshold', 'Bloom threshold', 0.3, 2, 0.01],
  ['vignette', 'Vignette', 0, 2, 0.01],
  ['fog', 'Fog distance', 0.3, 4, 0.01],
];

// What a menu can do to the local world, one set for the game however many menus use it (this one, js/siege/admin.js).
// say(text): where a refusal goes. Every one of them asks again whether the game is online.
const made = new WeakMap();
export function createTools({ G, Net, TOWN, snap }) {
  if (made.has(G)) return made.get(G);
  const online = () => Net.isOnline(), NO = 'Online the server owns your position: teleports are off.';
  let god = false;
  // ---- invincible: health can't drop (combat.js hpFloor) and is topped up every step
  const baseStep = G.step;
  const guard = () => { const h = G.hero; if (!h) return; if (god && !online()) { h.hpFloor = h.maxHp; if (h.alive) h.hp = h.maxHp; } else if (h.hpFloor) h.hpFloor = 0; };
  G.step = dt => { guard(); baseStep(dt); guard(); };

  // ---- the places in the zone you are in
  function places() {
    const out = [], add = (group, name, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) out.push({ group, name, x, z }); };
    if (G.mode === 'town') {
      add('Town', 'Brindlemarket spawn', ...TOWN.spawn);
      for (const s of TOWN.spots) add('Town', s.label || s.id, ...(s.door || [s.x, s.z]));
    } else if (G.mode === 'field' && G.zone) {
      const z = G.zone;
      if (z.city) add('Town', `${z.city.name} (capital)`, 0, 4); else add('Town', `${z.name} plaza`, ...(z.plaza || [0, 0]));
      (z.cityGates || []).forEach((g, i) => add('Town', g.to?.length ? `Gate to ${g.to.map(t => W.ZONE[t]?.name || t).join(', ')}` : `City gate ${i + 1}`, g.x, g.z));
      if (z.twoRocks) add('Places', 'The Two Rocks', ...z.twoRocks.center);
      for (const p of z.pois || []) add('Places', p.name, p.x, p.z);
      for (const d of z.dungeons || []) add('Dungeons', d.label || W.DUNGEON[d.dungeon]?.name, d.x, d.z);
      for (const b of z.worldBosses || []) add('World bosses', W.WORLD_BOSS_MONSTERS[b.id]?.name || b.id, b.x, b.z);
      for (const r of z.rares || []) r.spots.forEach(([x, zz], i) => add('Rare spawns', `${r.name} (L${r.level}) spot ${i + 1}`, x, zz));
      for (const e of z.exits || []) add('Roads out', e.label, e.x, e.z);
      for (const n of z.npcs || []) add('People', n.name, n.x, n.z);
    }
    const d = G.stableHere?.(); if (d) out.splice(1, 0, { group: 'Town', name: 'Stable (horse paths)', x: d.x, z: d.z });
    return out;
  }
  // a free spot a couple of metres from the target (a dungeon door or an NPC is not somewhere to stand)
  function freeNear(x, z) {
    const can = G.world?.canStand; if (!can) return [x, z];
    for (let r = 2.5; r <= 24; r += 1.5) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (can(px, pz)) return [px, pz]; }
    return [x, z];
  }
  function jump(x, z, say = () => {}) {
    if (online()) return say(NO);
    const h = G.hero; if (!h) return;
    [h.x, h.z] = freeNear(x, z); G.moveTo = null; G.pending = null; G.target = null;
    snap();
  }
  function goZone(id, say = () => {}) {
    if (online()) return say(NO);
    if (!G.hero) return;
    if (id === 'town') G.enter('town', {}); else G.enter('field', { zone: id });
    snap();
  }
  const T = { places, freeNear, jump, goZone, setGod: v => { god = !!v && !online(); guard(); return god; }, god: () => god };
  made.set(G, T); return T;
}
/** [id, name] of every zone a menu can send you to. The siege endgame's own are the local world's only (docs/SIEGE.md). */
export const zoneList = online => [['town', 'Brindlemarket (town)'], ...[...W.ZONES, ...(online ? [] : [...SIEGE_ZONES, DEPTHS].filter(z => W.ZONE[z.id]))].map(z => [z.id, `${z.name} (${z.levels.join('-')})${z.city ? ' - ' + (W.CITIES.find(c => c.id === z.city)?.name || z.city) : z.siege ? ' - siege' : ''}`])];

export function init({ G, env, Net, TOWN, snap, setLevel, openPanel }) {
  const on = enabled();
  window.__adDebug = { enabled: on };
  if (!on) return null;
  const panel = $('#panel-debug'), body = $('#debugbody');
  const online = () => Net.isOnline();
  const { places, setGod, god, ...T } = createTools({ G, Net, TOWN, snap });
  let lastKey = '', lastPlaces = '', held = null;   // held: the time of day the menu holds (zone entry resets scenery's clock; tick() puts it back)
  // ---- the sliders, remembered in this browser
  try { const saved = JSON.parse(store.get(LOOK_KEY) || 'null'); if (saved) { env.tweakLook(saved.look || {}); if (saved.clock != null) held = saved.clock; if (saved.quality) env.setQuality(saved.quality); } } catch { }
  const saveLook = () => store.set(LOOK_KEY, JSON.stringify({ look: env.lookTweak(), clock: held, quality: env.gfxHeld ? env.quality : null }));

  const say = t => { const n = body.querySelector('.dbg-note'); if (n) { n.textContent = t; n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 600); } };

  // ---- the window
  function sliderRow([k, label, min, max, step]) {
    const v = env.lookTweak()[k];
    return `<label class="dbg-sl"><span>${label}</span><input type="range" data-look="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><b data-val="${k}">${(+v).toFixed(2)}</b></label>`;
  }
  function build() {
    const lt = env.lookTweak(), clk = held, off = online(), noDay = env.clock === -1 && held == null;
    const zones = zoneList(off);
    body.innerHTML = `
      <p class="dbg-note">${off ? 'Online: the look works; teleports and cheats are off (the server owns position, health, level and gold). Add &amp;offline to the address to play the local world.' : 'Local world: everything works. Nothing here reaches the server.'}</p>
      <h4>Look <small>multipliers on the game's own light: 1 = unchanged</small></h4>
      ${SLIDERS.map(sliderRow).join('')}
      <label class="dbg-sl"><span>Tone mapping</span><select data-aces><option value="">theme's own</option><option value="1"${lt.aces === 1 ? ' selected' : ''}>ACES (filmic)</option><option value="0"${lt.aces === 0 ? ' selected' : ''}>none</option></select><b></b></label>
      <label class="dbg-sl"><span>Time of day</span><input type="range" data-clock min="0" max="1" step="0.005" value="${clk == null ? 0.3 : clk}"${clk == null ? ' disabled' : ''}><b data-clockval>${clk == null ? (noDay ? 'fixed' : 'runs') : clk.toFixed(2)}</b></label>
      <label class="dbg-chk"><input type="checkbox" data-hold${clk != null ? ' checked' : ''}> Hold the clock (0.3 noon, 0.62 dusk, 0.8 night)${noDay ? ' <i>- this place has no day and night</i>' : ''}</label>
      <label class="dbg-sl"><span>Graphics tier</span><select data-quality>${['ultra', 'high', 'medium', 'low', 'soft', ...(env.quality === 'custom' ? ['custom'] : [])].map(q => `<option${env.quality === q ? ' selected' : ''}>${q}</option>`).join('')}</select><b></b></label>
      <div class="dbg-row"><button data-act="copy">Copy values</button><button data-act="reset">Reset look</button></div>
      <pre class="dbg-base"></pre>
      <h4>Teleport <small>${esc(where())}</small></h4>
      <div class="dbg-places"></div>
      <div class="dbg-row"><select data-zone>${zones.map(([id, n]) => `<option value="${id}"${(G.mode === 'town' ? 'town' : G.zoneId) === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><button data-act="zone"${off ? ' disabled' : ''}>Go to zone</button></div>
      <h4>Cheats</h4>
      <label class="dbg-chk"><input type="checkbox" data-god${god() ? ' checked' : ''}${off ? ' disabled' : ''}> Invincible (no damage taken, can't die)${off ? ' <i>- off online: the server owns your health</i>' : ''}</label>
      <div class="dbg-row"><button data-act="heal"${off ? ' disabled' : ''}>Full heal</button><input type="number" data-level min="1" max="${W.MAX_LEVEL}" value="${G.char?.level || 1}"${off ? ' disabled' : ''}><button data-act="level"${off ? ' disabled' : ''}>Set level</button></div>
      <div class="dbg-row"><button data-act="gold100"${off ? ' disabled' : ''}>+100 gold</button><button data-act="gold1000"${off ? ' disabled' : ''}>+1000 gold</button><button data-act="docks"${off ? ' disabled' : ''}>Learn every horse path</button></div>
      <label class="dbg-chk"><input type="checkbox" data-remember${store.get(FLAG) === '1' ? ' checked' : ''}> Remember the debug menu on this browser (no ?debug needed)</label>`;
    lastPlaces = ''; renderPlaces(); renderBase();
  }
  const where = () => (G.mode === 'town' ? 'Brindlemarket' : G.mode === 'field' ? `${G.zone?.name}` : G.mode);
  function renderPlaces() {
    const ps = places(), key = (G.mode + ':' + G.zoneId + ':' + ps.length + ':' + online());
    if (key === lastPlaces) return; lastPlaces = key;
    const box = body.querySelector('.dbg-places'); if (!box) return;
    const groups = [...new Set(ps.map(p => p.group))];
    box.innerHTML = !ps.length ? '<p class="hint">No places to jump to here (inside a shop or a dungeon).</p>' : groups.map(g => `<div class="dbg-grp"><b>${esc(g)}</b>${ps.map((p, i) => p.group === g ? `<button data-place="${i}"${online() ? ' disabled' : ''} title="${Math.round(p.x)}, ${Math.round(p.z)}">${esc(p.name)}</button>` : '').join('')}</div>`).join('');
    box._places = ps;
  }
  function values() {
    return { look: env.lookTweak(), clock: held, quality: env.quality, base: env.lookBase(), where: G.mode === 'field' ? G.zoneId : G.mode, theme: G.zone?.theme || null, at: G.hero ? [Math.round(G.hero.x), Math.round(G.hero.z)] : null };
  }
  function renderBase() { const pre = body.querySelector('.dbg-base'); if (pre) { const b = env.lookBase(); pre.textContent = `this frame before sliders: exposure ${b.exposure} sat ${b.sat} contrast ${b.contrast} bloom ${b.bloom}\nsun ${b.sun} sky ${b.hemi} reflections ${b.env} fog ${b.fog ? b.fog.join('-') + ' m' : 'none'} tonemap ${b.aces ? 'ACES' : 'none'}`; } }

  body.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset.look) { env.tweakLook({ [t.dataset.look]: +t.value }); body.querySelector(`[data-val="${t.dataset.look}"]`).textContent = (+t.value).toFixed(2); saveLook(); }
    else if ('clock' in t.dataset) { held = +t.value; env.setClock(held); body.querySelector('[data-clockval]').textContent = (+t.value).toFixed(2); saveLook(); }
  });
  body.addEventListener('change', ev => {
    const t = ev.target;
    if ('aces' in t.dataset) { env.tweakLook({ aces: t.value === '' ? null : +t.value }); saveLook(); }
    else if ('hold' in t.dataset) { const s = body.querySelector('[data-clock]'); s.disabled = !t.checked; held = t.checked ? +s.value : null; env.setClock(held); body.querySelector('[data-clockval]').textContent = t.checked ? (+s.value).toFixed(2) : 'runs'; saveLook(); }
    else if ('quality' in t.dataset) { env.setQuality(t.value); saveLook(); }
    else if ('god' in t.dataset) { say(setGod(t.checked) ? 'Invincible: hits land but take nothing.' : 'Mortal again.'); }
    else if ('remember' in t.dataset) store.set(FLAG, t.checked ? '1' : null);
  });
  body.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.place != null) { const p = body.querySelector('.dbg-places')._places[+b.dataset.place]; if (p) { T.jump(p.x, p.z, say); if (!online()) say(`Jumped to ${p.name}.`); } return; }
    const off = online();
    switch (b.dataset.act) {
      case 'copy': { const txt = JSON.stringify(values(), null, 1); navigator.clipboard?.writeText(txt).then(() => say('Copied. Paste them to Claude.'), () => say('The browser refused the clipboard: the values are in the box below.')); body.querySelector('.dbg-base').textContent = txt; break; }
      case 'reset': env.tweakLook(null); if (held != null) env.setClock(null); held = null; store.set(LOOK_KEY, null); build(); say('The game\'s own look.'); break;
      case 'zone': T.goZone(body.querySelector('[data-zone]').value, say); lastKey = ''; break;
      case 'heal': if (!off && G.hero) { G.hero.hp = G.hero.maxHp; G.hero.res.cur = G.hero.res.max; } break;
      case 'level': if (!off) { setLevel(+body.querySelector('[data-level]').value || 1); say(`Level ${G.char.level}.`); } break;
      case 'gold100': case 'gold1000': if (!off && G.char) { G.char.gold += b.dataset.act === 'gold100' ? 100 : 1000; say(`${G.char.gold}g.`); } break;
      case 'docks': if (!off && G.char) { G.char.quests.paths = W.ZONES.map(z => z.id); say('Every horse path is known to you.'); } break;
    }
  });
  // F9 toggles; while open the place list follows you between zones
  addEventListener('keydown', ev => {
    if (ev.key !== 'F9') return;
    ev.preventDefault();
    if (panel.classList.contains('hidden')) { openPanel(); build(); } else panel.classList.add('hidden');
  }, true);
  const chip = $('#debugchip'); if (chip) { chip.hidden = false; chip.onclick = () => { if (panel.classList.contains('hidden')) { openPanel(); build(); } else panel.classList.add('hidden'); }; }
  function tick() {
    if (held != null && env.clock !== held && env.clock !== -1) env.setClock(held);
    if (panel.classList.contains('hidden')) return;
    const k = G.mode + ':' + G.zoneId + ':' + online();
    if (k !== lastKey) { lastKey = k; build(); return; }
    if ((G.time * 4 | 0) % 4 === 0) renderBase();
    renderPlaces();
  }
  return { tick, places, jump: (x, z) => T.jump(x, z, say), goZone: id => T.goZone(id, say), values, setGod, god };
}
