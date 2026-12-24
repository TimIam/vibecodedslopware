// Aisle of the Damned: property UI (docs/MASSIVE-WORLD.md section 5). Two windows, built here so index.html does
// not change:
//   the building panel   press E at any door in a city: one building's page. It closes when you walk away from the door
//   the Property window  P, or the house button on the menu bar: your store, what you own with each building's day
//                        (income less tax), and the city's buildings for sale or for rent. Store details, Manage and
//                        Details turn it to that building's page, wherever the building is; Back returns to the list
//                        as you left it
// A building's page (makeDetail) is the same in both: size, price and rent, owner and tenant, and what you can do
// (rent, buy, visit, and for your own: move your store in, leave it empty, rent it out, give notice, list or sell).
// What needs you at the door (going in) says so there and offers the way.
// Every action is G.property.* (game.js), which asks the server (online.js) and logs what happened.
import * as City from './city.js';
import * as Prop from './property.js';
import * as Home from './home.js';
import { PROPERTY, propertyTax } from './economy.js';
import { menuIcon } from './ui-icons.js';

let G = null, num = n => String(n), confirmBox = null, panel = null, page = null, busy = false, filter = { tier: 'all', want: 'any' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const g = n => `${num(Math.round(n))}g`;
// A floor as players compare them: cells and area (the price sets it, city.js floorFor).
const floorText = g => `${g[0]} x ${g[1]} (${g[0] * g[1]} cells)`;
// ... against the floor your store has now
const floorVs = v => {
  if (!G.store || !G.shop) return '';
  const a = v.grid[0] * v.grid[1], b = G.shop.w * G.shop.d;
  return a === b ? ', the same as yours' : `, ${Math.round(Math.abs(a / b - 1) * 100)}% ${a > b ? 'bigger' : 'smaller'} than yours`;
};
const districtName = v => City.buildCity(v.city).districts.find(d => d.id === v.district)?.name || '';      // the capitals share district ids

// Writes a section only when it changed, so a refresh in the background never takes away the button under the mouse,
// a number being typed or the place of the keyboard.
const last = new WeakMap();
function put(el, html) {
  if (last.get(el) === html) return;
  const typed = [...el.querySelectorAll('input')].filter(i => i.value !== i.defaultValue).map(i => [i.className, i.defaultValue, i.value]);
  const a = document.activeElement, key = a && el.contains(a) ? (a.dataset.act ? `[data-act="${a.dataset.act}"][data-id="${a.dataset.id}"]` : a.className ? `input.${a.className}` : null) : null;
  el.innerHTML = html; last.set(el, html);
  for (const [cls, was, now] of typed) { const i = el.querySelector('input.' + cls); if (i && i.defaultValue === was) i.value = now; }
  if (key) el.querySelector(key)?.focus({ preventScroll: true });
}
const shown = el => !!el && !el.classList.contains('hidden');

function makePanel(id, title, body) {
  const el = document.createElement('div');
  el.id = 'panel-' + id; el.className = 'panel prop-panel hidden';
  el.innerHTML = `<header><h3>${esc(title)}</h3><b class="x" title="Close">&times;</b></header><div class="prop-body">${body}</div>`;
  el.querySelector('.x').onclick = () => el.classList.add('hidden');
  document.body.appendChild(el);
  el.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act, b.dataset.id, el); });
  el.addEventListener('change', ev => { const f = ev.target.closest('[data-filter]'); if (f) { filter[f.dataset.filter] = f.value; renderList(); } });
  el.addEventListener('pointerdown', () => { pressed = performance.now(); });
  return el;
}
const SECTIONS = ['status', 'facts', 'acts', 'away', 'note', 'manage', 'foot'];
const detailHtml = SECTIONS.map(k => `<div data-sec="${k}"></div>`).join('');
const sec = (el, k) => el.querySelector(`[data-sec="${k}"]`);

// The building each window shows (the Property window: null is its list), what the last action answered, and where the list was.
const at = { door: null, page: null }, note = { door: '', page: '' };
let listTop = 0, pressed = 0, doorPlace = '';
const slot = el => (el === page ? 'page' : 'door');
const placeKey = () => `${G.mode}|${G.zoneId || ''}`;

// main.js calls this once with the game, the number formatter and its own yes/no box.
export function init(opts) {
  G = opts.G; if (opts.num) num = opts.num; confirmBox = opts.confirm || null;
  if (typeof document === 'undefined') return;
  panel = makePanel('property', 'Property', detailHtml);
  const options = l => l.map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  page = makePanel('properties', 'Property', `<div class="prop-home"><div data-sec="mine"></div>
      <h4><span class="prop-city"></span> <select data-filter="tier" aria-label="Size">${options([['all', 'every size'], ...City.TIER_ORDER.map(t => [t, City.TIERS[t].label.toLowerCase()])])}</select> <select data-filter="want" aria-label="For rent or for sale">${options([['any', 'for rent or for sale'], ['rent', 'for rent'], ['sale', 'for sale']])}</select></h4>
      <div data-sec="list"></div></div>
    <div class="prop-detail hidden"><button data-act="back" class="prop-back">&lsaquo; Back to all property</button>${detailHtml}</div>`);
  // a press that is still down when a refresh comes in would lose its button: the refresh waits for it (tick)
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { pressed = 0; }), true);
  const bar = document.querySelector('#menubar .micro');
  if (bar && !bar.querySelector('[data-prop]')) {
    const b = document.createElement('button');
    b.dataset.prop = '1'; b.title = 'Property: your store, your buildings, what is for sale (P)'; b.innerHTML = `<i>${menuIcon('property')}</i><kbd>P</kbd>`;
    b.addEventListener('click', ev => { ev.stopImmediatePropagation(); togglePage(); });      // first in line: main.js gives every menu key an onclick for its own windows
    bar.insertBefore(b, bar.querySelector('[data-panel="help"]'));
  }
  addEventListener('keydown', ev => {
    if (ev.key?.toLowerCase() !== 'p' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !G?.char) return;
    togglePage();
  });
}
export const isOpen = () => shown(panel);
export function togglePage() { if (!page) return; if (shown(page)) page.classList.add('hidden'); else openPage(); }
// Escape (main.js): true when there was a window to close.
export function close() { const was = shown(panel) || shown(page); panel?.classList.add('hidden'); page?.classList.add('hidden'); return was; }
export function openBuilding(id) {
  if (!panel || !id) return;
  at.door = id; note.door = ''; doorPlace = placeKey(); panel.classList.remove('hidden'); render(panel);
}
export function openPage() {
  if (!page) return;
  showInPage(null); page.classList.remove('hidden'); render(page);
  G.refreshProperty?.().then(() => { if (shown(page)) render(page); }).catch(() => {});
}
// Turns the Property window to a building's page, or back to its list where you left it.
function showInPage(id) {
  if (id && !at.page) listTop = page.scrollTop;
  at.page = id; note.page = '';
  page.querySelector('.prop-home').classList.toggle('hidden', !!id);
  page.querySelector('.prop-detail').classList.toggle('hidden', !id);
  render(page); page.scrollTop = id ? 0 : listTop;
}
// main.js's frame: close the building panel when you walk away from its door; keep both fresh.
let drawn = 0, who = null;
export function tick() {
  if (!G?.char) return;
  if (who !== G.char.name) { if (who) { close(); at.page = null; listTop = 0; } who = G.char.name; }
  if (shown(panel) && G.hero && at.door) {
    const p = City.plotById(at.door);
    if (doorPlace !== placeKey() || (p && Math.hypot(p.door[0] - G.hero.x, p.door[1] - G.hero.z) > 12)) panel.classList.add('hidden');
  }
  const now = performance.now();
  if (now - drawn < 400 || (pressed && now - pressed < 3000)) return;
  drawn = now;
  if (shown(panel)) render(panel);
  if (shown(page)) render(page);
}

function view(id) { return G.property.view(id); }
const btn = (act, id, label, opts = {}) => `<button data-act="${act}" data-id="${esc(id)}"${opts.disabled ? ' disabled' : ''}${opts.title ? ` title="${esc(opts.title)}"` : ''} class="${opts.cls || ''}">${label}</button>`;
const cityName = id => City.buildCity(id).name;
const cityHere = () => (G.mode === 'town' ? 'brindlemarket' : G.mode === 'field' && G.zone?.city?.plots ? G.zone.city.id : null);      // the Middling Wood only has the road to Brindlemarket, not its buildings

function render(el) {
  if (!G?.char) return;
  if (el === page && !at.page) { page.querySelector('h3').textContent = 'Property'; renderMine(); renderList(); return; }
  renderBuilding(el, at[slot(el)]);
}

// Going in needs you at the door (the server checks it too). Where you are now: { ok } or { why, act }.
const DOOR = { room: 9, counter: 3 };
function reach(v, counter) {
  const p = City.plotById(v.id);
  if ((G.mode === 'shop' && G.store?.id === v.id) || (G.mode === 'visit' && G.visit?.plotId === v.id) || (G.mode === 'loft' && G.home?.id === v.id)) return { why: 'You are inside it now.' };
  const here = cityHere();
  if (!here && G.mode !== 'field') return { why: `To go in, stand at its door in ${esc(cityName(v.city))}: leave this place first.` };
  if (here !== v.city) return { why: `To go in, stand at its door: it is in ${esc(cityName(v.city))}.`, act: btn('map', v.id, 'Open the map') };
  const d = Math.hypot(p.door[0] - G.hero.x, p.door[1] - G.hero.z);
  if (d <= (counter ? DOOR.counter : DOOR.room)) return { ok: true };
  return { why: `To go in, stand at its door${d >= 10 ? `, about ${Math.round(d / 10) * 10} m from here` : ''}.`, act: G.moveTo?.prop === v.id ? '<span class="hint">On your way.</span>' : btn('walk', v.id, 'Walk there') };
}

function renderBuilding(el, id) {
  const v = view(id), box = el === page ? page.querySelector('.prop-detail') : panel, S = (k, html) => put(sec(box, k), html);
  if (!v) { for (const k of SECTIONS) S(k, k === 'status' ? '<p class="hint">Nothing here.</p>' : ''); return; }
  el.querySelector('h3').textContent = v.name;
  const gold = G.char.gold, owner = v.mine === 'owner', home = G.store?.id === v.id, tenant = v.mine === 'tenant', studio = v.tier === 'studio';
  const rows = [
    ['Where', esc([v.address, districtName(v)].filter(Boolean).join(', '))],
    ['Size', `${esc(v.tierLabel)}`],
    ['Store floor', `${floorText(home ? [G.shop?.w || v.grid[0], G.shop?.d || v.grid[1]] : v.grid)}${home ? '' : floorVs(v)}`],
    ...(studio ? [['Yours', `for good: no rent, no tax, never for sale. Room for ${Home.HOME.maxFixtures} fixtures; you live upstairs with a bank chest of ${Home.HOME.bankSlots} slots`]] : [
    ['Price', g(v.price) + (v.mode !== 'city' && v.for_sale ? ` (the owner asks ${g(v.sale_price)})` : '')],
    ['Rent from the city', `${g(v.cityRent)} a day`],
    ...(v.mode === 'player_rent' ? [['Rent from the owner', `${g(v.rent)} a day`]] : []),
    ['Tax', `${g(v.tax)} a day, paid by whoever owns it`],
    ['Rented to a merchant', `earns its owner ${g(v.npcRent)} a day`]]),
    ...(v.mine && !studio && Prop.dueText(v) ? [['Your next payment', `${Prop.dueText(v)}${v.unpaid_days ? ` (${v.unpaid_days} day${v.unpaid_days > 1 ? 's' : ''} unpaid)` : ''}`]] : []),
  ];
  const forSale = v.for_sale || (tenant && v.mode === 'city');      // the city sells to its own tenant
  const acts = [], counter = G.publicCounter(v.id), visit = v.hasShop && !home, goIn = counter || visit || home, r = goIn ? reach(v, counter) : { ok: true }, off = { disabled: !r.ok };
  if (counter) acts.push(btn('browse', v.id, `Enter the ${esc(counter.role.toLowerCase())}'s shop`, { ...off, cls: 'gold' }));
  if (!owner && !home && v.for_rent) acts.push(btn('rent', v.id, `Rent it: ${g(v.rent)} a day`, { disabled: gold < v.rent, title: gold < v.rent ? 'Not enough gold' : G.store ? 'Your store moves here (a building you rent now is given up)' : 'Your store opens here; the first day is paid now' }));
  if (!owner && forSale) acts.push(btn('buy', v.id, `Buy it: ${g(v.sale_price)}`, { disabled: gold < v.sale_price, cls: 'gold', title: gold < v.sale_price ? 'Not enough gold' : G.store && !tenant ? 'You keep your store where it is; move it in from here when you like' : 'Your store moves in' }));
  if (visit) acts.push(btn('visit', v.id, 'Visit the shop', off));
  if (home) acts.push(btn('enter', v.id, 'Enter your store', off));
  if (tenant) acts.push(btn('leave', v.id, 'Give up the building', { title: 'Your store packs up until you rent or buy again (no refund)' }));
  let manage = '';
  if (owner && studio) manage = home ? '' : `<h4>Manage</h4><div class="prop-acts">${btn('owner', v.id, 'Move my store here', { title: `The store moves back into your studio: it keeps its till and oldest fixtures, ${Home.HOME.maxFixtures} in all; the rest come down (stock to your bag, cost refunded)` })}</div>`;
  else if (owner) {
    const tenantPlayer = v.occupant === 'tenant';
    const why = home ? 'Your store is in it: to rent it out or leave it empty, first move your store to another building.' : tenantPlayer ? `${esc(v.occupant_name)} rents it: to use it another way, give notice first.` : '';
    manage = `<h4>Manage</h4>${why ? `<p class="hint">${why}</p>` : ''}<div class="prop-acts">
      ${home ? '' : btn('owner', v.id, 'Move my store here', { disabled: tenantPlayer, title: 'Fixtures that do not fit come down: stock to your bag, cost refunded' })}
      ${btn('empty', v.id, 'Leave it empty', { disabled: v.mode === 'empty' || home || tenantPlayer, title: 'Nobody in it: it earns nothing and costs only its tax' })}
      ${btn('npc', v.id, `Rent it to a merchant (+${g(v.npcRent)} a day)`, { disabled: v.mode === 'npc' || home || tenantPlayer, title: 'A computer-run merchant moves in at once and pays you every day' })}
      </div>
      <div class="prop-row"><label>Rent it to players for <input type="number" min="1" step="1" class="prop-rent" value="${v.asking_rent ?? v.cityRent}"${home || tenantPlayer ? ' disabled' : ''}> g a day</label>${btn('player_rent', v.id, v.mode === 'player_rent' ? 'Change the rent' : 'Offer it for rent', { disabled: home || tenantPlayer })}</div>
      ${tenantPlayer ? `<div class="prop-row">${v.notice_at != null ? `<span class="hint">Notice given: ${esc(v.occupant_name)} is out ${v.evict_at ? 'at ' + new Date(v.evict_at).toLocaleString() : 'soon'}.</span>` : btn('notice', v.id, `Give ${esc(v.occupant_name)} notice to leave`, { title: 'They are out at their first rent day at least 24 hours from now' })}</div>` : ''}
      <div class="prop-row"><label>Sell it to players for <input type="number" min="1" step="50" class="prop-price" value="${v.asking_price ?? Math.round(v.price * 1.1 / 50) * 50}"> g</label>${btn('list', v.id, v.asking_price != null ? 'Change the price' : 'Put up for sale')}${v.asking_price != null ? btn('unlist', v.id, 'Stop selling') : ''}</div>
      <div class="prop-row">${btn('sell', v.id, `Sell to the city now: ${g(v.sellBack)}`, { cls: 'warn', title: home ? 'Your store closes (packs up)' : `${Math.round(PROPERTY.sellBack * 100)}% of the price` })}</div>`;
  }
  S('status', `<p class="prop-status ${v.mode}">${esc(v.status)}${v.notice_at != null && !owner ? ` (${tenant ? 'you are ' : ''}under notice${tenant && v.evict_at ? `: out at ${new Date(v.evict_at).toLocaleString()}` : ''})` : ''}</p>`);
  S('facts', `<table class="prop-facts">${rows.map(([k, val]) => `<tr><th>${k}</th><td>${val}</td></tr>`).join('')}</table>`);
  S('acts', acts.length || !owner ? `<div class="prop-acts">${acts.join('') || '<span class="hint">Not for sale or for rent.</span>'}</div>` : '');
  S('away', r.ok ? '' : `<div class="prop-row prop-away"><span>${r.why}</span>${r.act || ''}</div>`);
  S('note', note[slot(el)] ? `<p class="prop-note" role="status">${esc(note[slot(el)])}</p>` : '');
  S('manage', manage);
  S('foot', !G.store ? '<p class="hint">You have no store yet. Rent a market stall for a few gold a day to start selling; save up to buy.</p>' : '');
}

function renderMine() {
  const me = G.store, owned = (G.owned || []).map(pr => G.props.get(pr.id) || pr);
  let inc = 0, tax = 0;
  const ownedRows = owned.map(pr => {
    const net = Prop.dailyNet(pr), t = pr.tier === 'studio' ? 0 : propertyTax(pr.price);     // a studio flat is free
    inc += net + t; tax += t;
    const what = { owner: 'your store', empty: 'empty', npc: `rented to ${pr.npc_name || 'a merchant'}`, player_rent: pr.occupant ? `rented to ${pr.occupant_name}` : `for rent, ${pr.rent}g a day` }[pr.mode] || pr.mode;
    return `<tr><td>${esc(pr.name)}<br><small>${esc(City.plotById(pr.id)?.address || '')}</small></td><td>${esc(what)}${pr.for_sale ? ', for sale' : ''}</td><td class="${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : ''}${num(net)}g</td><td>${btn('show', pr.id, 'Manage', { title: 'Move your store in, rent it out or sell it' })}</td></tr>`;
  });
  const rent = me && me.mine === 'tenant' ? Prop.homeRent(me) : 0;
  const store = me ? `<p><b>${esc(me.name)}</b>, ${esc(City.plotById(me.id)?.address || '')} (${esc(City.TIERS[me.tier]?.label || me.tier)}, floor ${floorText([G.shop?.w || me.grid[0], G.shop?.d || me.grid[1]])}).<br>
      ${me.tier === 'studio' ? `Your studio flat: free and yours for good, room for ${Home.HOME.maxFixtures} fixtures.` : me.mine === 'tenant' ? `You rent it: ${g(rent)} a day${me.owner_name ? ` to ${esc(me.owner_name)}` : ' to the city'}${Prop.dueText(me) ? `, ${Prop.dueText(me)}` : ''}.` : `You own it: no rent, only its tax${Prop.dueText(me) ? ` (${Prop.dueText(me)})` : ''}.`}</p>
      <div class="prop-acts">${btn('show', me.id, 'Store details', { title: 'The building your store is in: its rent or tax, its size, and what you can do with it' })}${me.mine === 'tenant' ? btn('leave', me.id, 'Give up the building', { title: 'Your store packs up until you rent or buy again (no refund)' }) : ''}</div>`
    : '<p class="hint">No store yet. Every building in a city can be rented or bought: rent a market stall (about 75g a day, paid once a real day) and stock it with what you loot, or buy one outright. Press E at any door, or browse below.</p>';
  put(sec(page, 'mine'), `<h4>Your store</h4>${store}
    ${note.page ? `<p class="prop-note" role="status">${esc(note.page)}</p>` : ''}
    <h4>What you own (${owned.length} of ${PROPERTY.maxOwned})</h4>
    ${owned.length ? `<table class="prop-list"><tr><th>Property</th><th>Used as</th><th>Per day</th><th></th></tr>${ownedRows.join('')}</table>
      <p class="prop-sum">Each real day: income ${g(inc)}, tax ${g(tax)}, net <b class="${inc - tax >= 0 ? 'pos' : 'neg'}">${inc - tax >= 0 ? '+' : ''}${g(inc - tax)}</b>.</p>` : '<p class="hint">Nothing yet. A building you own can hold your store (no rent), or earn: rent it out to a merchant or to other players.</p>'}`);
}

// the market: buildings for rent or for sale in the city you are in (Brindlemarket otherwise)
const LIST = 40;
function renderList() {
  const city = cityHere() || 'brindlemarket';
  const all = [...G.props.values()].filter(pr => pr.city === city && !pr.mine && pr.tier !== 'studio' && (pr.for_rent || pr.for_sale))
    .filter(pr => filter.tier === 'all' || pr.tier === filter.tier)
    .filter(pr => filter.want === 'any' || (filter.want === 'rent' ? pr.for_rent : pr.for_sale))
    .sort((a, b) => (a.for_rent ? a.rent : 1e9) - (b.for_rent ? b.rent : 1e9) || a.sale_price - b.sale_price), list = all.slice(0, LIST);
  const name = page.querySelector('.prop-city'), title = `Buildings in ${cityName(city)}`; if (name.textContent !== title) name.textContent = title;
  put(sec(page, 'list'), `<table class="prop-list">${list.map(pr => `<tr><td>${esc(pr.name)}<br><small>${esc(City.plotById(pr.id)?.address || '')} · ${esc(City.TIERS[pr.tier].label)} · floor ${(pr.grid || City.plotById(pr.id)?.grid || []).join(' x ')}</small></td>
      <td>${pr.for_rent ? `rent ${g(pr.rent)} a day` : ''}${pr.for_rent && pr.for_sale ? '<br>' : ''}${pr.for_sale ? `buy ${g(pr.sale_price)}` : ''}</td><td>${btn('show', pr.id, 'Details', { title: 'See this building, rent it or buy it' })}</td></tr>`).join('') || '<tr><td class="hint">Nothing matches.</td></tr>'}</table>
    ${all.length > LIST ? `<p class="hint">The ${LIST} cheapest of ${all.length}. Choose a size to see others.</p>` : ''}`);
}

async function act(what, id, el) {
  if (busy) return;
  const v = id ? view(id) : null, w = slot(el);
  const val = sel => Number(el.querySelector(sel)?.value);
  const tell = t => { note[w] = t || ''; render(el); };
  // the answer to an action shows on the page it was asked on (game.js also logs it)
  const run = async fn => {
    busy = true; el.classList.add('busy'); let r;
    try { r = await fn(); } catch (e) { console.error(e); r = { ok: false, reason: 'That did not go through. Try again.' }; } finally { busy = false; el.classList.remove('busy'); }
    note[w] = r?.ok === false ? `${String(r.reason || 'The lettings office says no').replace(/^./, c => c.toUpperCase()).replace(/[.!]?$/, '.')}` : '';
    for (const p of [panel, page]) if (shown(p)) render(p);
  };
  const ask = (title, body, yes, fn) => { if (confirmBox) confirmBox(title, body, () => run(fn), yes); else if (confirm(body)) return run(fn); };
  // a rented building is given up when the store moves out of it
  const from = G.store && G.store.id !== id && G.store.mine === 'tenant' ? G.store.name : null;
  switch (what) {
    case 'show': if (el === page) showInPage(id); else openBuilding(id); break;
    case 'back': showInPage(null); break;
    case 'map': if (!shown(document.querySelector('#panel-map'))) document.querySelector('#menubar [data-panel="map"]')?.click(); break;
    case 'walk': { const p = City.plotById(id), [x, z] = p.exit || p.door; G.pending = null; G.moveTo = { x, z, range: 1, prop: id }; tell(''); break; }
    case 'browse': if (G.browseBuilding(id)) close(); else tell('Step up to the merchant at the door.'); break;
    case 'visit': return run(async () => { if (await G.property.visit(id) === false) return { ok: false, reason: 'Nobody keeps a shop here right now' }; if (G.mode === 'visit') close(); });
    case 'enter': if (G.enter('shop') === 'shop' || G.mode === 'shop') close(); break;
    case 'rent': if (from) return ask(`Rent ${v.name}?`, `Your store moves here for ${v.rent} gold a day, and you give up ${from}.`, 'Rent it', () => G.property.rent(id)); return run(() => G.property.rent(id));
    case 'buy': return ask(`Buy ${v.name}?`, `It costs ${num(v.sale_price)} gold.`, 'Buy it', () => G.property.buy(id));
    case 'leave': return ask('Give up the building?', 'Your store packs up until you rent or buy again. The rent you have paid is not refunded.', 'Give it up', () => G.property.leave());
    case 'owner': if (from) return ask('Move your store?', `Your store moves to ${v.name}, and you give up ${from}.`, 'Move it', () => G.property.moveHere(id)); return run(() => G.property.moveHere(id));
    case 'empty': case 'npc': return run(() => G.property.setMode(id, what));
    case 'player_rent': return run(() => G.property.setMode(id, 'player_rent', val('.prop-rent')));
    case 'notice': return run(() => G.property.giveNotice(id));
    case 'list': return run(() => G.property.listForSale(id, val('.prop-price')));
    case 'unlist': return run(() => G.property.listForSale(id, null));
    case 'sell': return ask(`Sell ${v.name}?`, `The city pays ${num(v.sellBack)} gold. This cannot be undone.`, 'Sell it', () => G.property.sell(id));
  }
}
