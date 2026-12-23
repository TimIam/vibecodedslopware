// Aisle of the Damned: property UI (docs/MASSIVE-WORLD.md section 5). Two windows, built here so index.html does
// not change:
//   the building panel   press E at any door in a city: name, tier, district, price and rent, owner and tenant,
//                        and what you can do (rent, buy, visit the shop, and for your own: move your store in,
//                        leave it empty, let it to an NPC merchant or to players, give notice, list or sell)
//   the Property page    P, or the house button on the menu bar: your store, what you own with each building's
//                        day (income less tax), and the city's buildings for sale or to let
// Every action is G.property.* (game.js), which asks the server (online.js) and logs what happened.
import * as City from './city.js';
import * as Prop from './property.js';
import * as Home from './home.js';
import { PROPERTY, propertyTax } from './economy.js';
import { menuIcon } from './ui-icons.js';

let G = null, num = n => String(n), panel = null, page = null, current = null, busy = false, filter = { tier: 'all', want: 'any' };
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
const DISTRICT = Object.fromEntries(City.CITY_IDS.flatMap(id => City.buildCity(id).districts.map(d => [d.id, d.name])));

function makePanel(id, title) {
  const el = document.createElement('div');
  el.id = 'panel-' + id; el.className = 'panel prop-panel hidden';
  el.innerHTML = `<header><h3>${esc(title)}</h3><b class="x" title="Close">&times;</b></header><div class="prop-body"></div>`;
  el.querySelector('.x').onclick = () => el.classList.add('hidden');
  document.body.appendChild(el);
  el.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act, b.dataset.id, el); });
  el.addEventListener('change', ev => { const f = ev.target.closest('[data-filter]'); if (f) { filter[f.dataset.filter] = f.value; renderPage(); } });
  return el;
}

// main.js calls this once with the game and the number formatter.
export function init(opts) {
  G = opts.G; if (opts.num) num = opts.num;
  if (typeof document === 'undefined') return;
  panel = makePanel('property', 'Building');
  page = makePanel('properties', 'Property');
  const bar = document.querySelector('#menubar .micro');
  if (bar && !bar.querySelector('[data-prop]')) {
    const b = document.createElement('button');
    b.dataset.prop = '1'; b.title = 'Property: your store, your buildings, what is for sale (P)'; b.innerHTML = `<i>${menuIcon('property')}</i><kbd>P</kbd>`;
    b.addEventListener('click', ev => { ev.stopImmediatePropagation(); togglePage(); });      // first in line: main.js gives every menu key an onclick for its own windows
    bar.insertBefore(b, bar.querySelector('[data-panel="help"]'));
  }
  addEventListener('keydown', ev => {
    if (ev.key?.toLowerCase() !== 'p' || ev.ctrlKey || ev.metaKey || ev.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !G?.char) return;
    togglePage();
  });
}
export const isOpen = () => !!panel && !panel.classList.contains('hidden');
export function togglePage() { if (!page) return; if (page.classList.contains('hidden')) openPage(); else page.classList.add('hidden'); }
export function openBuilding(id) {
  if (!panel || !id) return;
  current = id; panel.classList.remove('hidden'); renderBuilding();
}
export function openPage() {
  if (!page) return;
  page.classList.remove('hidden'); renderPage();
  G.refreshProperty?.().then(() => { renderPage(); }).catch(() => {});
}
// main.js's frame: close the building panel when you walk away from it; keep both fresh.
let sig = '';
export function tick() {
  if (!G?.char) return;
  if (isOpen() && current && G.hero) {
    const p = City.plotById(current);
    if (p && (G.mode === 'town' || G.mode === 'field') && Math.hypot(p.door[0] - G.hero.x, p.door[1] - G.hero.z) > 12) { panel.classList.add('hidden'); return; }
  }
  const s = `${G.char.gold}|${G.store?.id}|${G.props.size}|${JSON.stringify(current && G.props.get(current))}`;
  if (s === sig) return;
  sig = s;
  if (isOpen()) renderBuilding();
  if (page && !page.classList.contains('hidden')) renderPage();
}

function view(id) { return G.property.view(id); }
const btn = (act, id, label, opts = {}) => `<button data-act="${act}" data-id="${esc(id)}"${opts.disabled || busy ? ' disabled' : ''}${opts.title ? ` title="${esc(opts.title)}"` : ''} class="${opts.cls || ''}">${label}</button>`;

function renderBuilding() {
  const v = view(current), body = panel.querySelector('.prop-body');
  if (!v) { body.innerHTML = '<p class="hint">Nothing here.</p>'; return; }
  panel.querySelector('h3').textContent = v.name;
  const gold = G.char.gold, owner = v.mine === 'owner', home = G.store?.id === v.id, tenant = v.mine === 'tenant', studio = v.tier === 'studio';
  const rows = [
    ['Where', `${esc(v.address)}, ${esc(DISTRICT[v.district] || v.district)}`],
    ['Building', `${esc(v.tierLabel)}`],
    ['Store floor', `${floorText(home ? [G.shop?.w || v.grid[0], G.shop?.d || v.grid[1]] : v.grid)}${home ? '' : floorVs(v)}`],
    ...(studio ? [['Yours', `for good: no rent, no tax, never for sale. Room for ${Home.HOME.maxFixtures} fixtures; you live upstairs with a bank chest of ${Home.HOME.bankSlots} slots`]] : [
    ['Price', g(v.price) + (v.mode !== 'city' && v.for_sale ? ` (asking ${g(v.sale_price)})` : '')],
    ['City rent', `${g(v.cityRent)} a day`],
    ...(v.mode === 'player_rent' ? [['Owner\'s rent', `${g(v.rent)} a day`]] : []),
    ['Tax', `${g(v.tax)} a day (owners pay it)`],
    ['NPC tenant pays', `${g(v.npcRent)} a day`]]),
    ...(v.mine && Prop.dueText(v) ? [['You', `${Prop.dueText(v)}${v.unpaid_days ? ` (${v.unpaid_days} day${v.unpaid_days > 1 ? 's' : ''} unpaid)` : ''}`]] : []),
  ];
  const acts = [];
  const counter = G.publicCounter(v.id);
  if (counter) acts.push(btn('browse',v.id,`Enter ${esc(counter.role.toLowerCase())}'s shop`,{cls:'gold'}));
  if (!owner && !home && v.for_rent) acts.push(btn('rent', v.id, `Rent: ${g(v.rent)} a day`, { disabled: gold < v.rent, title: G.store ? 'Your store moves here (the building you are in now is given up)' : 'Your store opens here; the first day is paid now' }));
  if (!owner && v.for_sale) acts.push(btn('buy', v.id, `Buy: ${g(v.sale_price)}`, { disabled: gold < v.sale_price, cls: 'gold', title: G.store && !tenant ? 'You keep your store where it is; move it in from here when you like' : 'Your store moves in' }));
  if (v.hasShop && !home) acts.push(btn('visit', v.id, `Visit the shop`));
  if (home) acts.push(btn('enter', v.id, 'Enter your store'));
  if (tenant) acts.push(btn('leave', v.id, 'Give up the tenancy', { title: 'Your store packs up until you rent or buy again (no refund)' }));
  let manage = '';
  if (owner && studio) manage = home ? '' : `<h4>Manage</h4><div class="prop-acts">${btn('owner', v.id, 'Move my store here', { title: `The store moves back into your studio: it keeps its till and oldest fixtures, ${Home.HOME.maxFixtures} in all; the rest come down (stock to your bag, cost refunded)` })}</div>`;
  else if (owner) {
    const tenantPlayer = v.occupant === 'tenant';
    manage = `<h4>Manage</h4><div class="prop-acts">
      ${home ? '' : btn('owner', v.id, 'Move my store here', { disabled: tenantPlayer, title: 'Fixtures that do not fit come down: stock to your bag, cost refunded' })}
      ${btn('empty', v.id, 'Leave it empty', { disabled: v.mode === 'empty' || home || tenantPlayer })}
      ${btn('npc', v.id, `Let to an NPC merchant (+${g(v.npcRent)} a day)`, { disabled: v.mode === 'npc' || home || tenantPlayer })}
      </div>
      <div class="prop-row"><label>Let to players at <input type="number" min="1" step="1" class="prop-rent" value="${v.asking_rent ?? v.cityRent}"> g a day</label>${btn('player_rent', v.id, v.mode === 'player_rent' ? 'Change rent' : 'Let to players', { disabled: home })}</div>
      ${tenantPlayer ? `<div class="prop-row">${v.notice_at != null ? `<span class="hint">Notice given: ${esc(v.occupant_name)} is out ${v.evict_at ? 'at ' + new Date(v.evict_at).toLocaleString() : 'soon'}.</span>` : btn('notice', v.id, `Give ${esc(v.occupant_name)} notice (out at their first rent day 24 h from now)`)}</div>` : ''}
      <div class="prop-row"><label>Sell to players for <input type="number" min="1" step="50" class="prop-price" value="${v.asking_price ?? Math.round(v.price * 1.1 / 50) * 50}"> g</label>${btn('list', v.id, v.asking_price != null ? 'Change price' : 'List for sale')}${v.asking_price != null ? btn('unlist', v.id, 'Take off the market') : ''}</div>
      <div class="prop-row">${btn('sell', v.id, `Sell to the city now: ${g(v.sellBack)}`, { cls: 'warn', title: home ? 'Your store closes (packs up)' : `${Math.round(PROPERTY.sellBack * 100)}% of the price` })}</div>`;
  }
  body.innerHTML = `<p class="prop-status ${v.mode}">${esc(v.status)}${v.notice_at != null && !owner ? ' (under notice)' : ''}</p>
    <table class="prop-facts">${rows.map(([k, val]) => `<tr><th>${k}</th><td>${val}</td></tr>`).join('')}</table>
    <div class="prop-acts">${acts.join('') || '<span class="hint">Not for sale or to let.</span>'}</div>${manage}
    ${!G.store ? '<p class="hint">You have no store yet. Rent a market stall for a few gold a day to start selling; save up to buy.</p>' : ''}`;
}

function renderPage() {
  if (!G?.char) return;
  const body = page.querySelector('.prop-body'), me = G.store;
  const owned = (G.owned || []).map(pr => G.props.get(pr.id) || pr);
  let inc = 0, tax = 0;
  const ownedRows = owned.map(pr => {
    const net = Prop.dailyNet(pr), t = pr.tier === 'studio' ? 0 : propertyTax(pr.price);     // a studio flat is free
    inc += net + t; tax += t;
    const what = { owner: 'your store', empty: 'empty', npc: `let to ${pr.npc_name || 'a merchant'}`, player_rent: pr.occupant ? `let to ${pr.occupant_name}` : `to let, ${pr.rent}g` }[pr.mode] || pr.mode;
    return `<tr><td>${esc(pr.name)}<br><small>${esc(City.plotById(pr.id)?.address || '')}</small></td><td>${esc(what)}${pr.for_sale ? ' · listed' : ''}</td><td class="${net >= 0 ? 'pos' : 'neg'}">${net >= 0 ? '+' : ''}${num(net)}</td><td>${btn('show', pr.id, 'Manage')}</td></tr>`;
  });
  const rent = me && me.mine === 'tenant' ? Prop.homeRent(me) : 0;
  const store = me ? `<p><b>${esc(me.name)}</b>, ${esc(City.plotById(me.id)?.address || '')} (${esc(City.TIERS[me.tier]?.label || me.tier)}, floor ${floorText([G.shop?.w || me.grid[0], G.shop?.d || me.grid[1]])}).<br>
      ${me.tier === 'studio' ? `Your studio flat: free and yours for good, room for ${Home.HOME.maxFixtures} fixtures.` : me.mine === 'tenant' ? `You rent it: ${g(rent)} a day${me.owner_name ? ` to ${esc(me.owner_name)}` : ' to the city'}${Prop.dueText(me) ? `, ${Prop.dueText(me)}` : ''}.` : `You own it: no rent, only its tax${Prop.dueText(me) ? ` (${Prop.dueText(me)})` : ''}.`}</p>
      <div class="prop-acts">${btn('show', me.id, 'Building')}${me.mine === 'tenant' ? btn('leave', me.id, 'Give it up') : ''}</div>`
    : '<p class="hint">No store yet. Every building in a city can be rented or bought: rent a market stall (about 75g a day, paid once a real day) and stock it with what you loot, or buy one outright. Press E at any door, or browse below.</p>';
  // the market: buildings to let or for sale in the city you are in (Brindlemarket otherwise)
  const city = G.mode === 'field' && G.zone?.city ? G.zone.city.id : 'brindlemarket';
  const list = [...G.props.values()].filter(pr => pr.city === city && !pr.mine && (pr.for_rent || pr.for_sale))
    .filter(pr => filter.tier === 'all' || pr.tier === filter.tier)
    .filter(pr => filter.want === 'any' || (filter.want === 'rent' ? pr.for_rent : pr.for_sale))
    .sort((a, b) => (a.for_rent ? a.rent : 1e9) - (b.for_rent ? b.rent : 1e9) || a.sale_price - b.sale_price).slice(0, 40);
  const tiers = ['all', ...City.TIER_ORDER].map(t => `<option value="${t}"${filter.tier === t ? ' selected' : ''}>${t === 'all' ? 'every size' : City.TIERS[t].label.toLowerCase()}</option>`).join('');
  const want = [['any', 'to let or for sale'], ['rent', 'to let'], ['sale', 'for sale']].map(([k, l]) => `<option value="${k}"${filter.want === k ? ' selected' : ''}>${l}</option>`).join('');
  body.innerHTML = `<h4>Your store</h4>${store}
    <h4>What you own (${owned.length} of ${PROPERTY.maxOwned})</h4>
    ${owned.length ? `<table class="prop-list"><tr><th>Building</th><th>Use</th><th>Day</th><th></th></tr>${ownedRows.join('')}</table>
      <p class="prop-sum">A day (property money runs on real days): income ${g(inc)}, tax ${g(tax)}, net <b class="${inc - tax >= 0 ? 'pos' : 'neg'}">${inc - tax >= 0 ? '+' : ''}${g(inc - tax)}</b>.</p>` : '<p class="hint">Nothing yet. A building you own can hold your store (no rent), or earn: let it to an NPC merchant or to other players.</p>'}
    <h4>${esc(City.buildCity(city).name)}: <select data-filter="tier">${tiers}</select> <select data-filter="want">${want}</select></h4>
    <table class="prop-list">${list.map(pr => `<tr><td>${esc(pr.name)}<br><small>${esc(City.plotById(pr.id)?.address || '')} · ${esc(City.TIERS[pr.tier].label)} · floor ${(pr.grid || City.plotById(pr.id)?.grid || []).join(' x ')}</small></td>
      <td>${pr.for_rent ? `let ${g(pr.rent)}/day` : ''}${pr.for_rent && pr.for_sale ? '<br>' : ''}${pr.for_sale ? `buy ${g(pr.sale_price)}` : ''}</td><td>${btn('show', pr.id, 'Show')}</td></tr>`).join('') || '<tr><td class="hint">Nothing matches.</td></tr>'}</table>`;
}

async function act(what, id, el) {
  if (busy) return;
  const v = id ? view(id) : null;
  const val = sel => Number(el.querySelector(sel)?.value);
  const run = async fn => { busy = true; try { await fn(); } finally { busy = false; sig = ''; renderBuilding(); if (!page.classList.contains('hidden')) renderPage(); } };
  switch (what) {
    case 'show': openBuilding(id); break;
    case 'browse':
      if (G.browseBuilding(id)) { panel.classList.add('hidden'); page.classList.add('hidden'); }
      break;
    case 'rent': return run(() => G.property.rent(id));
    case 'buy': if (confirm(`Buy ${v.name} for ${v.sale_price} gold?`)) return run(() => G.property.buy(id)); break;
    case 'visit': panel.classList.add('hidden'); return G.property.visit(id);
    case 'enter': panel.classList.add('hidden'); G.enter('shop'); break;
    case 'leave': if (confirm('Give up the building? Your store packs up until you rent or buy again.')) return run(() => G.property.leave()); break;
    case 'owner': return run(() => G.property.moveHere(id));
    case 'empty': case 'npc': return run(() => G.property.setMode(id, what));
    case 'player_rent': return run(() => G.property.setMode(id, 'player_rent', val('.prop-rent')));
    case 'notice': return run(() => G.property.giveNotice(id));
    case 'list': return run(() => G.property.listForSale(id, val('.prop-price')));
    case 'unlist': return run(() => G.property.listForSale(id, null));
    case 'sell': if (confirm(`Sell ${v.name} to the city for ${v.sellBack} gold? This cannot be undone.`)) return run(() => G.property.sell(id)); break;
  }
}
