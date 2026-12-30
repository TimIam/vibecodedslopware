// Aisle of the Damned: the front end and the game menu.
//
//   title  ->  server select (PvE / PvP, live population)  ->  character list (4 per server type, delete with
//   confirm)  ->  character creation (the form in index.html)  ->  the world
//
// and, in the world, the Esc menu: Resume, Settings, Key bindings, Handbook, Log out (back to the character list).
//
// Online characters come from the signed-in user's roster. Local saves hold offline characters
// and supplemental state such as exploration. Joining goes through main.js join() -> G.start().
//
// Automated runs (navigator.webdriver without ?fullflow) and ?nomenu skip straight to character creation, which
// is where the smoke test, the playthrough bot and the art tools expect to land.
import * as Layout from './ui-layout.js';
import * as W from './world.js';
import { classCrest, raceCrest, menuIcon, glyph, glyphBare } from './ui-icons.js';
import { num, gold } from './ui-format.js';
import { emit, automated, flag } from './ui-events.js';
import * as Prefs from './ui-prefs.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SAVE_KEY = 'aotd.save.v1', LAST_KEY = 'aotd.last.v1', RESUME_KEY = 'aotd.resume';
export const MAX_CHARS = 4;
export const flow = !automated && !flag('nomenu');     // the whole menu flow, or straight to creation
const $ = s => document.querySelector(s);
let ctx = null, root = null, screen = 'create', ruleset = 'pve', selChar = null, servers = null, agents = false, pollT = 0, polledAt = 0, kbd = false;

// The kinds of server: 'pve', 'pvp', and each with agents (computer players, js/agents.js), 'pve+' and 'pvp+'. A character
// lives on one kind for good. ruleset and agents are the two halves of the one that is chosen.
const kindOf = c => (c.ruleset || 'pve') + (c.agents ? '+' : ''), kind = () => ruleset + (agents ? '+' : '');
const setKind = k => { ruleset = k.startsWith('pvp') ? 'pvp' : 'pve'; agents = k.endsWith('+'); };
const nameOfKind = k => (k.startsWith('pvp') ? 'PvP' : 'PvE') + (k.endsWith('+') ? ' with agents' : '');
/** Where a new character goes, for main.js join(). */
export const seat = () => (flow && agents ? { agents: true, serverId: joinTarget(kind()).id } : {});

// ---------------------------------------------------------------- saved characters
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch { return d; } };
const saves = () => readJson(SAVE_KEY, {});
const last = () => readJson(LAST_KEY, { played: {} });
// Online the account roster owns slots and levels. Keep the local save for offline
// play and as a fallback on a failed read, never as permission to delete online.
let roster = null, rosterRequest = null, deleting = false;
const live = () => ctx?.Net._net?.()?.mode === 'online';
const keyOf = c => roster ? c.serverCharacterId : c.name;
// ---- the hero beside the list and in the creation form (js/ui-hero-stage.js)
let stage = null, gear = {}, gearAsked = '', making = { race: 'hearthfolk', cls: null };
const className = id => ctx.classes[id]?.name || id, raceName = id => W.RACE[id]?.name || '';
// What an owned character wears: from the server for one that lives there, else the save in this browser.
function worn(c) {
  const at = roster ? gear[c.serverCharacterId] : null;
  if (at) return { look: at.equip, bag: at.bag };
  const s = saves()[c.name];
  if (s?.equip && s.cls === c.cls && s.race === c.race && (!roster || !s.serverCharacterId || s.serverCharacterId === c.serverCharacterId)) return { look: s.equip, bag: !!s.flags?.legendaries?.includes('leg_bag_holding_on') };
  return { level: c.level || 1 };      // not known (yet): what its class wears at that level
}
async function paintHero() {
  const at = current();
  if (at !== 'chars' && at !== 'create') return;
  stage ||= import('./ui-hero-stage.js').then(m => m.heroStage(), () => null);
  const s = await stage;
  if (!s || current() !== at) return;
  if (at === 'create') {
    // before a class is picked somebody has to wear the race
    const cls = making.cls || 'bouncer';
    s.mount($('#create-stage'));
    s.caption(raceName(making.race) + (making.cls ? ' ' + className(cls) : ''), making.cls ? 'Drag to turn' : 'Shown as a ' + className(cls) + '. Pick a class.');
    s.show({ cls, race: making.race, fresh: true });
    return;
  }
  const c = characters(kind()).find(ch => keyOf(ch) === selChar), host = root.querySelector('.fe-chars .stage-host');
  if (!c || !host) return;
  s.mount(host);
  s.caption(c.name, describe(c));
  s.show({ cls: c.cls, race: c.race, ...worn(c) });
}
export function previewNew(p) { making = { race: p.race, cls: p.cls }; if (root) paintHero(); }
export const heroState = async () => (await stage)?.state() || null;      // tests
// Asked for apart from the list, so that a list without pictures is the worst that can happen.
function refreshGear() {
  const net = ctx.Net._net?.(), ids = (roster || []).map(c => c.serverCharacterId), key = ids.join();
  if (!ids.length || !net?.rosterGear || gearAsked === key) return;
  gearAsked = key;
  net.rosterGear(ids).then(g => { gear = g; if (current() === 'chars') paintHero(); }, () => { gearAsked = ''; });
}
export function characters(rs) {
  const played = last().played || {};
  return (roster || Object.values(saves())).filter(c => c && c.name && c.cls && (!rs || kindOf(c) === rs))
    .sort((a, b) => (played[b.name] || 0) - (played[a.name] || 0) || a.name.localeCompare(b.name));
}
function recent() {
  const l = last();
  return characters(l.ruleset && kindOf(l)).find(c => roster && l.id ? c.serverCharacterId === l.id : c.name === l.name);
}
function refreshRoster() {
  if (!live() || rosterRequest) return rosterRequest;
  rosterRequest = ctx.Net._net().characterRoster().then(rows => { roster = rows; refreshGear(); })
    .catch(() => { /* Keep the last good roster. Never infer that the server has free slots. */ })
    .finally(() => {
      rosterRequest = null;
      if (current() === 'title') {
        const focus = document.activeElement?.dataset.fe;
        paintTitle();
        if (focus) root.querySelector(`.fe-title [data-fe="${focus}"]`)?.focus({ preventScroll: true });
      } else if (current() === 'chars') paintChars();
      else if (current() === 'servers') paintServers();
    });
  return rosterRequest;
}
function forget(c) {
  const all = saves(), saved = all[c.name];
  if (saved && (!roster || (saved.serverCharacterId ? saved.serverCharacterId === c.serverCharacterId :
    saved.ruleset === c.ruleset && saved.cls === c.cls && saved.race === c.race))) {
    delete all[c.name];
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(all)); } catch { return false; }
  }
  const l = last();
  if (l.played) delete l.played[c.name];
  if (roster && l.id ? l.id === c.serverCharacterId : l.name === c.name) {
    const next = characters()[0];
    l.name = next?.name; l.ruleset = next?.ruleset; l.agents = next?.agents; l.id = next?.serverCharacterId;
  }
  try { localStorage.setItem(LAST_KEY, JSON.stringify(l)); } catch { }
  return true;
}
export function deleteCharacter(name) {
  const c = saves()[name];
  return !!c && !live() && forget(c);
}
const usedSlots = rs => characters(rs).filter(c => !roster || c.server === joinTarget(rs).name).length;
export function nameError(name) {
  const rs = kind();
  if (!flow || !name) return '';
  if (live() && !roster) return 'Waiting for your server characters. Return to server selection to retry.';
  if (characters().some(c => c.name.toLowerCase() === name.toLowerCase())) return `You already have a character called ${name}.`;
  if (usedSlots(rs) >= MAX_CHARS) return `All ${MAX_CHARS} slots on ${joinTarget(rs).name} are occupied. Go back to manage your characters.`;
  return '';
}
export function entered(o) {
  const l = last(); l.name = o.name; l.ruleset = o.ruleset; l.agents = !!ctx.G.server?.agents; l.id = live() ? ctx.Net.selfId() : undefined;
  (l.played ||= {})[o.name] = Date.now();
  try { localStorage.setItem(LAST_KEY, JSON.stringify(l)); } catch { }
  clearInterval(pollT);
  stage?.then(s => s?.stop());
  emit('screen', { id: 'world' });
}
const describe = c => `${rosterRequest && !roster ? '' : 'Level ' + (c.level || 1) + ' '}${W.RACE[c.race]?.name || c.race || ''} ${ctx.classes[c.cls]?.name || c.cls}`.trim();
const continueLabel = c => `${c.name} · ${describe(c)} · ${nameOfKind(kindOf(c))}`;
const whereIs = c => (c.zone === 'town' ? 'Brindlemarket' : W.ZONE[c.zone]?.name || W.ZONE[W.RACE[c.race]?.startZone]?.name || '');

// ---------------------------------------------------------------- servers
// [{ name, ruleset, num, pop, cap }] plus whether the numbers come from a live backend
async function fetchServers() {
  let rows = null, mode = 'none';
  try { const net = ctx.Net._net?.(); mode = net?.mode || 'none'; const r = await net?.serverList?.(); rows = r?.servers || (Array.isArray(r) ? r : null); } catch { rows = null; }
  let list;
  if (rows?.length) list = rows.map(s => ({ id: s.id, agents: !!s.agents, name: s.name, ruleset: s.ruleset, num: s.num ?? s.index ?? 1, pop: s.population ?? s.pop ?? 0, cap: s.capacity ?? s.cap ?? 128 }));
  else list = [{ name: 'PvE-1', ruleset: 'pve', num: 1, pop: 12, cap: 128 }, { name: 'PvP-1', ruleset: 'pvp', num: 1, pop: 128, cap: 128 }, { name: 'PvP-2', ruleset: 'pvp', num: 2, pop: 23, cap: 128 },
    { name: 'PvE-A1', ruleset: 'pve', num: 101, pop: 0, cap: 128, agents: true }, { name: 'PvP-A1', ruleset: 'pvp', num: 101, pop: 0, cap: 128, agents: true }];   // what online.js falls back to with no net.js at all
  for (const rs of ['pve', 'pvp']) if (!list.some(s => s.ruleset === rs && !s.agents)) list.push({ name: (rs === 'pvp' ? 'PvP-' : 'PvE-') + 1, ruleset: rs, num: 1, pop: 0, cap: 128 });
  list.sort((a, b) => a.ruleset.localeCompare(b.ruleset) || a.num - b.num);
  return { live: mode === 'online', mode, list };
}
// the server a new seat of this kind lands on: the first with room, else the next one to open
function joinTarget(k) {
  const rs = k.startsWith('pvp') ? 'pvp' : 'pve', ag = k.endsWith('+'), same = (servers?.list || []).filter(s => kindOf(s) === k);
  return same.find(s => s.pop < s.cap) || { name: `${rs === 'pvp' ? 'PvP' : 'PvE'}-${ag ? 'A' + ((same.at(-1)?.num || 100) - 99) : (same.at(-1)?.num || 0) + 1}`, ruleset: rs, agents: ag, pop: 0, cap: 128, fresh: true };
}
async function poll() {
  const s = await fetchServers();
  servers = s; polledAt = Date.now();
  if (screen === 'servers') paintServers();
  if (screen === 'create') paintChosen();
  if (screen === 'chars') { const h = root?.querySelector('.fe-chars .fe-h'); if (h) h.innerHTML = charsHead(); }
}
const load = s => (s.pop >= s.cap ? 'Full' : s.pop >= s.cap * 0.75 ? 'Busy' : s.pop >= s.cap * 0.3 ? 'Lively' : s.pop > 0 ? 'Quiet' : 'Empty');

// ---------------------------------------------------------------- screens
const RULES = {
  pve: [['good', 'Players cannot attack you.'], ['good', 'Die and your unlocked items wait in your body. Only you can loot it, and the bank keeps it if you are late.'], ['', 'The safe way to learn the game and run a store.']],
  pvp: [['bad', 'Anyone can attack outside safe towns.'], ['bad', 'Die and your unlocked items lie in your body for anyone to loot.'], ['good', 'About 30% more loot, and better odds of the next rarity up.']],
  'pve+': [['good', 'Never empty: agents, computer players, take every place that people leave free.'], ['good', 'They hunt, chat and join your group. Nobody can attack you.']],
  'pvp+': [['bad', 'Agents take every place people leave free. Some of them attack you outside safe towns.'], ['good', 'Beat one for XP, gold and gear. Loot is about 30% better here.']],
};
const COUNT = 128;      // js/agents.js: agents and people together
const agentsOn = s => Math.max(0, COUNT - Math.max(1, s.pop));
function paintServers() {
  const box = root?.querySelector('.fe-servers .srv-grid'); if (!box) return;
  const card = k => {
    const rs = k.replace('+', ''), ag = k !== rs, mine = characters(k).length, target = joinTarget(k), list = servers?.list.filter(s => kindOf(s) === k) || [];
    return `<div class="srv ${rs}${ag ? ' agents' : ''}${kind() === k ? ' sel' : ''}" data-ruleset="${rs}" data-kind="${k}" role="button" tabindex="0" aria-pressed="${kind() === k}">
      <div class="srv-top"><i class="rico">${menuIcon(rs)}</i><div><h3>${rs === 'pvp' ? 'PvP' : 'PvE'}<small>${ag ? 'with agents' : rs === 'pvp' ? (servers?.live ? 'open world' : 'practice duels') : 'people only'}</small></h3><span class="srv-mine">${mine ? `${mine} of ${MAX_CHARS} characters here` : 'No characters here yet'}</span></div></div>
      <ul class="srv-rules">${RULES[k].map(([k, t], i) => `<li class="${k}">${esc(rs === 'pvp' && !ag && !servers?.live && i === 0 ? 'Fight practice rivals at the Duel Post.' : t)}</li>`).join('')}</ul>
      <div class="srv-list">${list.map(s => `<div class="srv-row${s.name === target.name ? ' join' : ''}${s.pop >= s.cap ? ' full' : ''}" title="${servers.live ? `${esc(s.name)}: ${s.pop} of ${s.cap} players online` : `${esc(s.name)}: your own local world, with bot neighbours`}${ag ? `, and ${agentsOn(s)} agents` : ''}"><b>${esc(s.name)}</b><span class="popbar"><i style="width:${Math.max(s.pop ? 3 : 0, Math.min(100, 100 * s.pop / s.cap)).toFixed(1)}%"></i></span><em>${ag ? `+${agentsOn(s)} agents` : servers.live ? `${s.pop} / ${s.cap}` : 'local'}</em><u>${s.name === target.name ? 'You join here' : load(s)}</u></div>`).join('')}${target.fresh ? `<div class="srv-row join fresh"><b>${esc(target.name)}</b><span class="popbar"><i style="width:0"></i></span><em>0 / 128</em><u>Opens for you</u></div>` : ''}</div>
    </div>`;
  };
  const had = document.activeElement?.closest?.('.srv')?.dataset.kind;      // a refresh must not take the keyboard off a card
  // a server that has not been told about agents yet has none to offer
  const four = !servers?.live || servers.list.some(s => s.agents); if (!four && agents) agents = false;
  box.classList.toggle('four', four);
  box.innerHTML = card('pve') + card('pvp') + (four ? card('pve+') + card('pvp+') : '');
  if (had) box.querySelector(`[data-kind="${had}"]`)?.focus({ preventScroll: true });
  const status = root.querySelector('.fe-live');
  if (status) status.innerHTML = servers ? (servers.live ? '<i class="on"></i>Live population · field PvP and shops · groups, chat and syndicates' : `<i></i>${servers.mode === 'none' ? 'No connection' : 'Local world'}: you play offline with bot neighbours, and characters are kept in this browser`) : '<i></i>Asking for the server list';
}
const popText = t => (servers?.live ? `${t.pop} / ${t.cap} online` : 'local world') + (t.agents ? `, ${agentsOn(t)} agents` : '');
const charsHead = () => { const t = joinTarget(kind()); return `${nameOfKind(kind())}: characters<small>${esc(t.name)} &middot; ${popText(t)}</small>`; };
function paintChars() {
  const box = root?.querySelector('.fe-chars'); if (!box) return;
  const list = characters(kind()), played = last().played || {};
  if (!list.some(c => keyOf(c) === selChar)) selChar = list.length ? keyOf(list[0]) : null;
  const available = live() && !roster ? 0 : Math.max(0, MAX_CHARS - usedSlots(kind()));
  const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 90 ? `${m} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
  let slots = '';
  for (let i = 0; i < list.length + available; i++) {
    const c = list[i];
    slots += c ? `<div class="cslot has${keyOf(c) === selChar ? ' sel' : ''}" data-name="${esc(c.name)}" data-key="${esc(keyOf(c))}" role="button" tabindex="0" aria-pressed="${keyOf(c) === selChar}">
        <div class="cs-art"><i class="cs-cls">${classCrest(c.cls)}</i><i class="cs-race" title="${esc(W.RACE[c.race]?.name || '')}">${raceCrest(c.race)}</i><b class="cs-lvl">${c.level || 1}</b></div>
        <b class="cs-name">${esc(c.name)}</b><span class="cs-what">${esc(describe(c))}</span>
        <small>${roster ? esc(c.server) + ' · ' : ''}${esc(whereIs(c))}</small><small class="cs-gold"><span class="g" title="${num(c.gold || 0)} gold">${gold(c.gold || 0)}<i></i></span>${played[c.name] ? ` &middot; played ${ago(played[c.name])}` : ''}</small>
        <button class="cdel" data-del="${esc(keyOf(c))}" ${live() && !roster ? 'disabled' : ''} title="Delete ${esc(c.name)} for good">Delete</button></div>`
      : `<div class="cslot empty" data-new="1" role="button" tabindex="0"><div class="cs-art"><i class="cs-plus">+</i></div><b class="cs-name">Create character</b><span class="cs-what">Slot ${i - list.length + MAX_CHARS - available + 1} of ${MAX_CHARS}</span><small>Pick a race, a class and a name</small></div>`;
  }
  box.innerHTML = `<h2 class="fe-h">${charsHead()}</h2><div class="fe-roster${selChar ? '' : ' bare'}"><div class="stage-host"></div><div class="cslots">${slots}</div></div>
    <div class="fe-actions"><button data-fe="servers">Change server</button><span class="fe-note" role="status">${live() && !roster ? 'Unable to check slots. Change server to retry.' : available ? 'Double-click a character to enter the world.' : 'All four slots are in use. Delete a character to free a slot.'}</span><button class="primary" data-fe="enter" ${selChar ? '' : 'disabled'}>Enter world</button></div>`;
  paintHero();
}
function paintTitle() {
  const box = root?.querySelector('.fe-title .fe-menu'); if (!box) return;
  const c = recent();
  box.innerHTML = `${c ? `<button class="primary fe-big" data-fe="continue">Continue<small>${esc(continueLabel(c))}</small></button><button data-fe="play">Characters and servers</button>` : '<button class="primary fe-big" data-fe="play">Play</button>'}
    <button data-fe="settings"><i aria-hidden="true">${glyphBare('gear', 'gold')}</i>Settings</button>
    <button data-fe="handbook"><i aria-hidden="true">${glyphBare('scroll')}</i>Handbook</button>`;
}
// the "server" step of the creation form, when the server was already chosen on the way in
function paintChosen() {
  const box = $('#srv-chosen'); if (!box) return;
  const t = joinTarget(kind());
  box.innerHTML = `<i class="rico">${menuIcon(ruleset)}</i><div><b>${ruleset === 'pvp' ? 'PvP' : 'PvE'} <small>${agents ? 'with agents' : ruleset === 'pvp' ? (servers?.live ? 'open world' : 'practice duels') : 'safe server'}</small></b><span>You will join <b>${esc(t.name)}</b> (${popText(t)}).</span></div><button type="button" data-fe="servers">Change</button>`;
}

// windows over the front end: main.js's openPanel redraws every window from the character, and there is none yet
const open = id => { if (ctx.G.char) ctx.openPanel(id); else $('#panel-' + id)?.classList.remove('hidden'); };
export function go(id) {
  if (!root) return;
  screen = id;
  root.dataset.screen = id;
  clearInterval(pollT);
  if (id === 'title') paintTitle();
  if (id === 'servers') { paintServers(); poll(); pollT = setInterval(poll, 4000); }
  if (id === 'chars') { paintChars(); if (!servers) poll(); }
  if (id === 'create') {
    ctx.setRuleset(ruleset); paintChosen(); if (!servers) poll();
    const back = $('#create-back'); if (back) back.textContent = 'Back';
    ctx.validate?.();
    paintHero();
  }
  emit('screen', { id });
  root.scrollTop = 0;
  const first = id === 'create' || !kbd ? null : root.querySelector(`.fe-${id} .primary:not(:disabled), .fe-${id} .sel`);   // the keyboard keeps its place; a mouse click leaves no ring behind
  if (first) first.focus({ preventScroll: true }); else document.activeElement?.blur?.();
}
export const current = () => (root && !root.classList.contains('hidden') ? screen : 'world');
function back() {
  if (screen === 'servers') go('title');
  else if (screen === 'chars') go('servers');
  else if (screen === 'create') go(characters(kind()).length ? 'chars' : 'servers');
}
function enter(key = selChar) {
  if (deleting) return;
  const c = characters(kind()).find(ch => keyOf(ch) === key);
  if (!c) return;
  ctx.join({ name: c.name, race: c.race, cls: c.cls, ruleset: c.ruleset || 'pve',
    serverId: c.serverId, serverCharacterId: c.serverCharacterId, agents: !!c.agents });
}
async function pickServer() {
  if (live()) {
    await refreshRoster();
    if (screen !== 'servers') return;
  }
  go(characters(kind()).length || (live() && !roster) ? 'chars' : 'create');
}
// Another tab may have taken the last slot after this form opened.
export async function showFullRoster() {
  if (!flow || !live()) return;
  await refreshRoster();
  if (screen === 'create') go('chars');
}
function askDelete(key) {
  const c = characters(kind()).find(ch => keyOf(ch) === key);
  if (!c || deleting || (live() && !roster)) return;
  const online = !!roster;
  const title = online ? `Delete ${c.name} on ${c.server}?` : `Delete ${c.name}?`;
  const warning = `${describe(c)}. All quests, ${num(c.gold || 0)} gold, inventory, bank, home and shop will be lost permanently.`;
  ctx.confirm(title, warning, async typed => {
    if (deleting) return;
    if (online) {
      if (typed !== c.name) return;
      const note = root.querySelector('.fe-chars .fe-note');
      note.textContent = 'Deleting character…';
      deleting = root.inert = true;
      try {
        const reply = await ctx.Net._net().deleteCharacter(c.serverCharacterId, typed);
        if (reply?.deleted !== c.serverCharacterId) throw new Error('The server did not confirm deletion.');
        roster = roster.filter(ch => keyOf(ch) !== key);
      } catch (error) {
        note.textContent = `Deletion unconfirmed. ${error.message || 'Refresh to check the roster.'}`;
        return;
      } finally { deleting = root.inert = false; }
    }
    forget(c);
    if (selChar === key) selChar = null;
    if (characters(kind()).length) paintChars(); else go('servers');
  }, online ? 'Delete permanently' : 'Delete', online ? c.name : null);
}

function onClick(ev) {
  const t = ev.target;
  const del = t.closest('[data-del]'); if (del) { ev.stopPropagation(); askDelete(del.dataset.del); return; }
  const fe = t.closest('[data-fe]');
  if (fe) {
    const a = fe.dataset.fe;
    if (a === 'play') go('servers');
    else if (a === 'continue') {
      const resume = () => { const c = recent(); if (c && current() === 'title') { setKind(kindOf(c)); enter(keyOf(c)); } };
      if (rosterRequest) rosterRequest.then(resume); else resume();
    }
    else if (a === 'settings') open('settings');
    else if (a === 'handbook') open('help');
    else if (a === 'back') back();
    else if (a === 'servers') go('servers');
    else if (a === 'pick') pickServer();
    else if (a === 'enter') enter();
    return;
  }
  const srv = t.closest('.srv'); if (srv) { if (kind() !== srv.dataset.kind) { setKind(srv.dataset.kind); paintServers(); root.querySelector(`.srv[data-kind="${kind()}"]`)?.focus({ preventScroll: true }); } return; }
  const slot = t.closest('.cslot');
  if (slot) { if (slot.dataset.new) go('create'); else if (selChar !== slot.dataset.key) { selChar = slot.dataset.key; paintChars(); root.querySelector('.cslot.sel')?.focus({ preventScroll: true }); } }
}
function onDbl(ev) {
  if (ev.target.closest('[data-del]')) return;
  if (ev.target.closest('.srv')) pickServer();
  const slot = ev.target.closest('.cslot.has'); if (slot) enter(slot.dataset.key);
}
// arrows walk the focus through whatever the current screen offers; Enter and Space press it; Esc goes back
function onKey(ev) {
  if (deleting || !root || root.classList.contains('hidden')) return;
  if (document.querySelector('.modal:not(.hidden)')) return;                 // a confirm box has the keyboard (ui.js modalKeys)
  const panel = document.querySelector('.panel:not(.hidden)');
  if (ev.key === 'Escape') { if (panel) { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); } else if (flow) back(); ev.preventDefault(); return; }
  if (panel || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const typing = ev.target.tagName === 'INPUT' && ev.target.type !== 'radio' && ev.target.type !== 'checkbox';
  if (ev.key === 'Enter') {
    if (typing) { const j = $('#join'); if (j && !j.disabled) j.click(); ev.preventDefault(); return; }
    const a = document.activeElement;
    if (!a || a === document.body) { root.querySelector(`.fe-${screen} .primary:not(:disabled)`)?.click(); ev.preventDefault(); }
    else if (a.matches('.srv')) pickServer();                            // (the card itself was just pressed by ui.js: Enter on a card also moves on)
    else if (a.matches('.cslot.has')) enter(a.dataset.key);
    return;
  }
  if (typing) return;
  const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
  if (!dir) return;
  const scope = screen === 'create' ? root.querySelector('.title-card') : root.querySelector(`.fe-${screen}`);
  const list = [...(scope?.querySelectorAll('button:not(:disabled), [tabindex="0"], input:not([type=radio]):not([type=checkbox])') || [])].filter(e => e.offsetParent !== null);
  if (!list.length) return;
  const i = list.indexOf(document.activeElement);
  const next = list[(i < 0 ? (dir > 0 ? 0 : list.length - 1) : i + dir + list.length) % list.length];
  next.focus(); ev.preventDefault();
  if (next.matches('.srv') && kind() !== next.dataset.kind) { setKind(next.dataset.kind); paintServers(); root.querySelector(`.srv[data-kind="${kind()}"]`)?.focus(); }
  if (next.matches('.cslot.has') && selChar !== next.dataset.key) { selChar = next.dataset.key; paintChars(); root.querySelector('.cslot.sel')?.focus(); }
}

export function init(c) {
  ctx = c;
  root = $('#title');
  mountSys();
  if (!root) return;
  for (const e of root.querySelectorAll('.card-opt')) { e.setAttribute('role', 'button'); e.tabIndex = 0; }
  if (!flow) { root.dataset.screen = 'create'; screen = 'create'; paintHero(); return; }
  root.classList.add('flow');
  const music = document.createElement('button');
  music.id = 'title-music';
  const showMusic = () => {
    const on = !Prefs.get('musicMute');
    music.textContent = on ? '♫  Music on' : '♫  Music off';
    music.setAttribute('aria-pressed', String(on));
  };
  music.onclick = () => Prefs.set('musicMute', !Prefs.get('musicMute'));
  Prefs.onChange(key => { if (key === 'musicMute') showMusic(); });
  showMusic();
  root.append(music);
  refreshRoster();
  const fe = document.createElement('div'); fe.id = 'fe';
  fe.innerHTML = `<section class="fe-screen fe-title">
      <h1 class="shop-mark" aria-label="Aisle of the Damned">
        <span>Aisle</span> <em>of the</em> <span>Damned</span>
      </h1>
      <p class="shop-motto">Dungeon crawler by night. Shopkeeper by day.</p>
      <div class="fe-menu"></div>
      <footer class="fe-foot">Guest saves are tied to this browser</footer>
    </section>
    <section class="fe-screen fe-servers"><h2 class="fe-h">Choose a server<small>Agents are computer players. A character stays on the kind of server it was made on.</small></h2><div class="srv-grid"></div>
      <div class="fe-actions"><button data-fe="back">Back</button><span class="fe-live"></span><button class="primary" data-fe="pick">Continue</button></div></section>
    <section class="fe-screen fe-chars"></section>`;
  root.insertBefore(fe, root.querySelector('.title-card'));
  // the creation form: a summary of the chosen server where the server-type step was, and a way back
  const step = root.querySelector('.step[data-step="4"]');
  if (step) { const h = step.querySelector('h2'); if (h?.lastChild) h.lastChild.textContent = 'Server'; const box = document.createElement('div'); box.id = 'srv-chosen'; step.insertBefore(box, step.querySelector('.rulesets')); }
  const row = root.querySelector('.joinrow');
  if (row) { const b = document.createElement('button'); b.id = 'create-back'; b.type = 'button'; b.dataset.fe = 'back'; b.textContent = 'Back'; row.insertBefore(b, row.firstChild); const j = row.querySelector('#join'); if (j) j.textContent = 'Enter world'; }
  root.addEventListener('click', onClick);
  addEventListener('keydown', () => { kbd = true; }, true); addEventListener('pointerdown', () => { kbd = false; }, true);
  root.addEventListener('dblclick', onDbl);
  addEventListener('keydown', onKey);
  let resume = null; try { resume = sessionStorage.getItem(RESUME_KEY); sessionStorage.removeItem(RESUME_KEY); } catch { }
  if (/^pv[ep]\+?$/.test(resume)) { setKind(resume); go(characters(kind()).length ? 'chars' : 'servers'); }
  else { setKind(kindOf(last())); go('title'); }
}
// tests: where the flow is and what it shows
export const state = () => ({ flow, screen: current(), ruleset, agents, selected: selChar, characters: characters(kind()).map(c => c.name), servers: servers?.list || null, live: !!servers?.live, sys: sysOpen() });

// ---------------------------------------------------------------- the game menu (Esc)
let sys = null;
function mountSys() {
  if (sys) return;
  sys = document.createElement('div'); sys.id = 'sysmenu'; sys.className = 'modal hidden';
  sys.innerHTML = `<div class="card sys" role="dialog" aria-label="Game menu"><i class="mico">${glyph('gear', 'amber', 'gold')}</i><h2>Game Menu</h2><p class="sys-who"></p>
    <div class="sys-btns"><button data-sys="resume" class="primary">Resume</button><button data-sys="settings">Settings</button><button data-sys="keys">Key bindings</button><button data-sys="layout">Edit UI</button><button data-sys="help">Handbook</button><button data-sys="logout" class="danger">Log out</button></div>
    <p class="sys-note">The world keeps turning while this is open.</p></div>`;
  document.body.appendChild(sys);
  sys.addEventListener('click', ev => {
    if (ev.target === sys) { toggleSys(false); return; }
    const b = ev.target.closest('[data-sys]'); if (!b) return;
    const a = b.dataset.sys;
    if (a === 'logout') { logout(); return; }
    toggleSys(false);
    if (a === 'settings') { ctx.showSettings?.('general'); ctx.openPanel('settings'); }
    else if (a === 'keys') { ctx.showSettings?.('keys'); ctx.openPanel('settings'); }
    else if (a === 'help') ctx.openPanel('help');
    else if (a === 'layout') Layout.start();
  });
}
export const sysOpen = () => !!sys && !sys.classList.contains('hidden');
export function toggleSys(on = !sysOpen()) {
  if (!sys || on === sysOpen()) return;
  if (on) {
    const G = ctx.G, c = G.char;
    sys.querySelector('.sys-who').innerHTML = c ? `<b>${esc(c.name)}</b> &middot; level ${c.level} ${esc(ctx.classes[c.cls]?.name || c.cls)} &middot; <span class="${c.ruleset}">${esc(G.server?.name || '')}</span>` : '';
    sys.querySelector('.sys-note').textContent = c?.ruleset === 'pvp' ? 'The world keeps turning while this is open. You cannot log out in the middle of a fight.' : 'The world keeps turning while this is open.';
  }
  sys.classList.toggle('hidden', !on);
  if (on) sys.querySelector('[data-sys="resume"]').focus({ preventScroll: true });
  emit(on ? 'open' : 'close', { id: 'sysmenu', modal: true });
}
export function logout() {
  const G = ctx.G;
  if (!G.char) return false;
  if (G.inCombat?.() && G.hero?.alive) { G.say('You cannot log out in the middle of a fight.', 'warn'); toggleSys(false); return false; }
  ctx.stopField?.();
  try { G.save(); } catch (e) { console.warn('[aotd] save on log out:', e); }
  try { sessionStorage.setItem(RESUME_KEY, G.char.ruleset + (G.server?.agents ? '+' : '')); } catch { }
  try { ctx.Net._net?.()?.leaveServer?.()?.catch?.(() => { }); } catch { }
  ctx.loading?.('Logging out', G.char.name);
  setTimeout(() => location.reload(), 420);
  return true;
}
