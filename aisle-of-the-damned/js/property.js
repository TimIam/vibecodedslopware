// Aisle of the Damned: property. Every building in every city (js/city.js plots) can be rented or bought
// (docs/MASSIVE-WORLD.md section 5 and its "RPC contract"). Pure rules, no DOM, no network: the offline backend in
// js/net.js and the no-backend fallback in js/online.js both play them on a "book"; the server (aotd.properties)
// is the authority online and follows the same rules.
//
// Property money runs on the REAL day (economy.js PROPERTY.realDaySecs = 86,400 s): rent, an NPC tenant's rent and the
// tax are charged once a real day (dayMult times their shop-day value), the first day up front, at most
// maxCatchupDays at once. Times are milliseconds (Date.now()); every rule takes `now` so tests can move the clock.
//
// A book: { props: { [plotId]: row }, credits: { [characterId]: gold their tenants paid them } }. A plot with no
// row belongs to the city, vacant: for sale at its price and to let. A row:
//   { id, city, mode, owner_id, owner_name, occupant_id, occupant_name, asking_rent, asking_price,
//     tenant_since, paid_until, owed, taxed_until, tax_owed, npc_until, notice_at, evict_at, house_id }
//   mode   'city'         the city owns it (a row only while a player rents it from the city)
//          'empty'        a player owns it, nobody is in (it costs the tax only)
//          'npc'          a player owns it and lets it to a wandering NPC merchant (occupant_id 'npc')
//          'player_rent'  a player owns it and lets it to players at asking_rent a real day
//          'owner'        the owner's own store is in it
//   paid_until   the tenant's rent is paid up to here; owed: real days it is behind (3 evicts)
//   taxed_until  the owner's tax is paid up to here; tax_owed: real days behind (3 and the city takes it back)
//   npc_until    the NPC merchant has paid the owner up to here
//   evict_at     notice: the tenant is out at this moment (the first day boundary 24 h or more after notice_at)
// On the wire (list_properties and every RPC result) a row goes out as propJson(): the contract's `prop`.
import { PROPERTY, propertyTax, npcRentOf, sellBackOf, cityRentPerDay } from './economy.js';
import { TIERS } from './city.js';
import { rng, hashStr } from './rng.js';

export const MODES = ['city', 'empty', 'npc', 'player_rent', 'owner'];
export const DAY_MS = PROPERTY.realDaySecs * 1000;
const MERCHANT_FIRST = ['Ogg', 'Pell', 'Marda', 'Fizz', 'Hobb', 'Tansy', 'Grub', 'Wick', 'Nettle', 'Bram', 'Sorrel', 'Pip', 'Dunk', 'Ivy', 'Rook', 'Moss', 'Cog', 'Lark', 'Tusk', 'Fern'];
const MERCHANT_LAST = ['the Haggler', 'Two-Coats', 'of the Long Aisle', 'Halfprice', 'the Returner', 'Fairweight', 'the Lesser', 'Coppersmile', 'No-Receipt', 'the Wanderer'];

export function newBook() { return { props: {}, credits: {} }; }
// A wandering merchant's name for a plot (the same plot and owner always draw the same merchant).
export function merchantName(plotId, salt = 0) {
  const r = rng(hashStr(plotId) + 77 + salt);
  return `${r.pick(MERCHANT_FIRST)} ${r.pick(MERCHANT_LAST)}`;
}
export const cityRow = plot => ({ id: plot.id, city: plot.city, mode: 'city', owner_id: null, owner_name: null, occupant_id: null, occupant_name: null,
  asking_rent: null, asking_price: null, tenant_since: null, paid_until: null, owed: 0, taxed_until: null, tax_owed: 0, npc_until: null, notice_at: null, evict_at: null, house_id: null });
export const rowOf = (book, plot) => book.props[plot.id] || cityRow(plot);
// A city row nobody is in is the default again: it leaves the book.
const put = (book, row) => { if (row.mode === 'city' && !row.occupant_id) delete book.props[row.id]; else book.props[row.id] = row; return row; };
const emptied = row => ({ ...row, occupant_id: null, occupant_name: null, house_id: null, tenant_since: null, paid_until: null, owed: 0, notice_at: null, evict_at: null, npc_until: null });
const no = reason => ({ ok: false, reason });
// A studio flat (js/home.js) is its character's own for good: never sold, listed, let or given notice, free of tax.
export const isStudioPlot = plot => plot?.tier === 'studio';
const STUDIO_NO = 'your studio flat is yours for good: it is not for sale or to let';
const homeOf = (book, whoId) => Object.values(book.props).find(r => r.occupant_id === whoId) || null;
// The rent a real day: the city's, or the owner's asking rent.
export const rentOf = (plot, row) => row.mode === 'city' ? cityRentPerDay(plot.rentDay) : row.mode === 'player_rent' ? row.asking_rent : null;

// The contract's `prop` for a plot and its row, as `meId` sees it.
export function propJson(plot, row, meId = null) {
  const npc = row.occupant_id === 'npc', vacant = !row.occupant_id, rent = rentOf(plot, row);
  const mine = meId && row.owner_id === meId ? 'owner' : meId && row.occupant_id === meId ? 'tenant' : null;
  const out = { id: plot.id, city: plot.city, zone: plot.zone ?? null, name: plot.name, district: plot.district, tier: plot.tier, price: plot.price, rent_day: plot.rentDay,
    grid: [...plot.grid], door: [...plot.door], mode: row.mode, owner_id: row.owner_id, owner_name: row.owner_name,
    occupant_id: npc ? null : row.occupant_id, occupant_name: npc ? null : row.occupant_name,
    occupant: vacant ? null : npc ? 'npc' : row.occupant_id === row.owner_id ? 'owner' : 'tenant', npc_name: npc ? row.occupant_name : null,
    house_id: npc ? null : row.house_id, store_name: !vacant && !npc && row.occupant_name ? `${row.occupant_name}'s store` : null,
    for_sale: row.mode === 'city' ? vacant || row.occupant_id === meId : row.asking_price != null, sale_price: row.mode === 'city' ? plot.price : row.asking_price,
    for_rent: vacant && (row.mode === 'city' || row.mode === 'player_rent'), rent,
    tenant_since: row.tenant_since, notice_at: row.notice_at, evict_at: row.evict_at, mine };
  if (mine) Object.assign(out, { unpaid_days: mine === 'tenant' ? row.owed || 0 : row.tax_owed || 0, asking_rent: row.asking_rent, asking_price: row.asking_price,
    next_day_at: mine === 'tenant' && row.owner_id !== meId ? row.paid_until : row.taxed_until });
  return out;
}

// What the property panel shows: the prop plus the numbers it needs (all a real day).
export function describe(plot, prop) {
  const T = TIERS[plot.tier], mode = prop.mode;
  const who = prop.occupant === 'npc' ? prop.npc_name : prop.occupant_name;
  const status = mode === 'city' ? (prop.occupant ? `Owned by the city, rented to ${who}` : 'Owned by the city: for sale or for rent')
    : mode === 'owner' ? `${prop.owner_name}'s store`
    : mode === 'npc' ? `Owned by ${prop.owner_name}, rented to ${who} (a merchant)`
    : mode === 'player_rent' ? (prop.occupant ? `Owned by ${prop.owner_name}, rented to ${who}` : `For rent from ${prop.owner_name}`)
    : `Owned by ${prop.owner_name} (empty)`;
  return { ...prop, address: plot.address, tierLabel: T.label, status, occupantShown: who || null, cityRent: cityRentPerDay(plot.rentDay),
    tax: propertyTax(plot.price), npcRent: npcRentOf(plot.rentDay), sellBack: sellBackOf(plot.price), hasShop: !!prop.occupant };
}
// "next rent due in 5 h" for a prop of yours (null when nothing is due from you).
export function dueText(prop, now = Date.now()) {
  if (!prop?.next_day_at) return null;
  const at = typeof prop.next_day_at === 'string' ? Date.parse(prop.next_day_at) : +prop.next_day_at;   // the server sends an ISO time, the offline book a number
  if (!Number.isFinite(at)) return null;
  const ms = at - now, h = Math.max(0, Math.ceil(ms / 3600000));
  const what = prop.mine === 'tenant' && prop.mode !== 'owner' ? 'rent' : 'tax';
  return ms <= 0 ? `${what} is due now` : h >= 24 ? `${what} due in ${Math.floor(h / 24)} d ${h % 24} h` : `${what} due in ${h} h`;
}

// who: { id, name, gold, owned (buildings they own), home (plot id of their store or null) }

// Buy a vacant city building at its price (a city tenant may buy the one it rents and stays, now as owner).
// If the buyer has no store it moves in (mode 'owner'), else the building is 'empty'. Tax is due a day later.
export function buy(book, plot, who, now = Date.now(), houseId = null) {
  if (isStudioPlot(plot)) return no(STUDIO_NO);
  const row = rowOf(book, plot);
  if (row.owner_id === who.id) return no('you already own that building');
  if (row.mode !== 'city' || (row.occupant_id && row.occupant_id !== who.id)) return no('that building is not for sale');
  if ((who.owned || 0) >= PROPERTY.maxOwned) return no(`you can own ${PROPERTY.maxOwned} buildings at most`);
  if (who.gold < plot.price) return no('not enough gold');
  const tenantHere = row.occupant_id === who.id, moveIn = tenantHere || !who.home;
  const next = { ...emptied(row), mode: moveIn ? 'owner' : 'empty', owner_id: who.id, owner_name: who.name, asking_price: null, asking_rent: null, taxed_until: now + DAY_MS, tax_owed: 0 };
  if (moveIn) Object.assign(next, { occupant_id: who.id, occupant_name: who.name, tenant_since: tenantHere ? row.tenant_since : now, house_id: houseId ?? row.house_id });
  return { ok: true, cost: plot.price, payTo: null, row: put(book, next), movedIn: moveIn };
}

// Buy from a player at their asking price (price must equal it). Tenants and NPC merchants stay; the seller's own
// store closes; the buyer moves in if it has no store and the building is vacant.
export function buyListed(book, plot, who, price, now = Date.now(), houseId = null) {
  if (isStudioPlot(plot)) return no(STUDIO_NO);
  const row = rowOf(book, plot);
  if (row.owner_id === who.id) return no('you already own that building');
  if (row.mode === 'city' || row.asking_price == null) return no('that building is not for sale');
  if (price != null && price !== row.asking_price) return no('the price changed');
  if ((who.owned || 0) >= PROPERTY.maxOwned) return no(`you can own ${PROPERTY.maxOwned} buildings at most`);
  if (who.gold < row.asking_price) return no('not enough gold');
  const seller = row.owner_id, sellerOut = row.occupant_id === seller ? seller : null;
  let next = { ...row, owner_id: who.id, owner_name: who.name, asking_price: null, taxed_until: now + DAY_MS, tax_owed: 0 };
  if (sellerOut) next = { ...emptied(next), mode: 'empty' };
  if (!next.occupant_id && !who.home) Object.assign(next, { mode: 'owner', occupant_id: who.id, occupant_name: who.name, tenant_since: now, house_id: houseId });
  else if (!next.occupant_id) next.mode = 'empty';
  return { ok: true, cost: row.asking_price, payTo: seller, sellerOut, row: put(book, next), movedIn: next.occupant_id === who.id };
}

// Sell back to the city at sellBack of the price. A player tenant stays, now renting from the city; an NPC leaves;
// the owner's own store closes.
export function sellToCity(book, plot, who) {
  if (isStudioPlot(plot)) return no(STUDIO_NO);
  const row = rowOf(book, plot);
  if (row.owner_id !== who.id) return no('you do not own that building');
  const tenant = row.occupant_id && row.occupant_id !== 'npc' && row.occupant_id !== who.id;
  const next = tenant ? { ...cityRow(plot), occupant_id: row.occupant_id, occupant_name: row.occupant_name, house_id: row.house_id, tenant_since: row.tenant_since, paid_until: row.paid_until, owed: row.owed || 0 } : cityRow(plot);
  return { ok: true, gain: sellBackOf(plot.price), row: put(book, next), closed: row.occupant_id === who.id };
}

// Ask a price from players (null takes it off the market).
export function listForSale(book, plot, who, price) {
  if (isStudioPlot(plot)) return no(STUDIO_NO);
  const row = rowOf(book, plot);
  if (row.owner_id !== who.id) return no('you do not own that building');
  if (price != null && !(Number.isInteger(price) && price >= 1 && price <= 1e12)) return no('price must be 1 to 1,000,000,000,000');
  return { ok: true, row: put(book, { ...row, asking_price: price ?? null }) };
}

// The owner sets what a building is for. 'owner' moves their store in (an NPC merchant leaves; a player tenant
// needs notice first) and out of wherever it was; 'empty', 'npc' and 'player_rent' (with an asking rent a real
// day) need their own store out first; changing the rent of a sitting tenant needs notice first.
export function setMode(book, plot, who, mode, askingRent = null, now = Date.now(), houseId = null) {
  const row = rowOf(book, plot);
  if (!MODES.includes(mode) || mode === 'city') return no('unknown mode');
  if (isStudioPlot(plot) && mode !== 'owner' && mode !== 'empty') return no(STUDIO_NO);
  if (row.owner_id !== who.id) return no('you do not own that building');
  const playerTenant = row.occupant_id && row.occupant_id !== 'npc' && row.occupant_id !== who.id;
  if (mode === 'owner') {
    if (playerTenant) return no('give your tenant notice first');
    let left = null;
    if (who.home && who.home !== plot.id) left = vacate(book, who.home, who.id);
    return { ok: true, left, row: put(book, { ...emptied(rowOf(book, plot)), mode: 'owner', occupant_id: who.id, occupant_name: who.name, tenant_since: now, house_id: houseId }) };
  }
  if (row.occupant_id === who.id) return no('move your store out first');
  if (mode === 'player_rent') {
    const r = Math.round(askingRent ?? row.asking_rent ?? cityRentPerDay(plot.rentDay));
    if (!(r >= 1 && r <= 1e9)) return no('rent must be 1 to 1,000,000,000');
    if (playerTenant && row.mode === 'player_rent' && r !== row.asking_rent) return no('give your tenant notice first');
    return { ok: true, row: put(book, { ...(playerTenant ? row : emptied(row)), mode, asking_rent: r }) };
  }
  if (playerTenant) return no('give your tenant notice first');
  if (mode === 'npc') return { ok: true, row: put(book, { ...emptied(row), mode, occupant_id: 'npc', occupant_name: row.occupant_id === 'npc' ? row.occupant_name : merchantName(plot.id, hashStr(who.id || '') % 97), tenant_since: now, npc_until: row.occupant_id === 'npc' ? row.npc_until : now }) };
  return { ok: true, row: put(book, { ...emptied(row), mode: 'empty' }) };
}

// Rent a vacant building from the city or from a player (asking rent, paid to them). The first real day is paid
// now (prepaidDays: more days already paid, at no cost: a quest's gift). Your store moves in; a building you rented
// before is given up, one you own becomes empty.
export function rent(book, plot, who, now = Date.now(), houseId = null, expect = null, prepaidDays = 0) {
  if (isStudioPlot(plot)) return no(STUDIO_NO);
  const row = rowOf(book, plot);
  if (row.owner_id === who.id) return no('that is your own building: use set_property_mode');
  if (row.occupant_id === who.id) return no('your store is already here');
  const price = !row.occupant_id ? rentOf(plot, row) : null;
  if (price == null) return no('that building is not for rent');
  if (expect != null && expect !== price) return no('the rent changed');
  const cost = prepaidDays > 0 ? 0 : price;
  if (who.gold < cost) return no('not enough gold');
  const left = who.home ? vacate(book, who.home, who.id) : null;
  const payTo = row.mode === 'city' ? null : row.owner_id;
  const next = put(book, { ...row, occupant_id: who.id, occupant_name: who.name, tenant_since: now, paid_until: now + DAY_MS * Math.max(1, prepaidDays), owed: 0, house_id: houseId, notice_at: null, evict_at: null });
  return { ok: true, cost, payTo: cost ? payTo : null, left, row: next };
}

// Your store leaves the building it is in (a tenancy ends, no refund; your own building becomes empty).
function vacate(book, plotId, whoId) {
  const row = book.props[plotId];
  if (!row || row.occupant_id !== whoId) return null;
  return put(book, { ...emptied(row), mode: row.owner_id === whoId ? 'empty' : row.mode });
}
export function leave(book, who) {
  const home = homeOf(book, who.id);
  if (!home) return no('you have no store to leave');
  return { ok: true, row: vacate(book, home.id, who.id) };
}

// Notice to a player tenant: out at the first boundary of their rent day at least 24 h from now.
export function giveNotice(book, plot, who, now = Date.now()) {
  if (isStudioPlot(plot)) return no(STUDIO_NO);
  const row = rowOf(book, plot);
  if (row.owner_id !== who.id) return no('you do not own that building');
  if (row.mode !== 'player_rent' || !row.occupant_id) return no('there is no tenant to give notice to');
  if (row.notice_at != null) return no('your tenant already has notice');
  const want = now + PROPERTY.noticeDays * DAY_MS;
  let at = row.paid_until ?? want;
  if (at < want) at += Math.ceil((want - at) / DAY_MS) * DAY_MS;
  return { ok: true, row: put(book, { ...row, notice_at: now, evict_at: at }) };
}

// Whole real days since `from` up to now (at most maxCatchupDays; days before those are let go).
function daysDue(from, now) {
  if (from == null || now < from) return { n: 0, skip: 0 };
  const all = Math.floor((now - from) / DAY_MS) + 1, n = Math.min(all, PROPERTY.maxCatchupDays);
  return { n, skip: all - n };
}

// Settle everything due for a character up to `now`: their tenancy (rent from their purse; to the owner when the
// owner is a player), their buildings' tax (three unpaid days and the city takes it back), their NPC tenants' rent,
// what their player tenants paid them, notices that ran out. gold: their purse.
// Returns { gold: +in -out, rentPaid, rentIncome, npcIncome, tax, lines, evicted: [plot ids], repossessed: [plot ids] }.
export function settle(book, plotOf, who, now = Date.now(), { gold = who.gold ?? Infinity } = {}) {
  const lines = [], evicted = [], repossessed = [];
  let delta = 0, purse = gold, rentPaid = 0, rentIncome = 0, npcIncome = 0, taxPaid = 0;
  const pay = n => { delta -= n; purse -= n; };
  const take = n => { delta += n; purse += n; };
  if (book.credits[who.id]) { const c = book.credits[who.id]; take(c); rentIncome += c; lines.push(`Rent from your tenants: +${c}g`); delete book.credits[who.id]; }
  for (const row of Object.values(book.props)) {
    const plot = plotOf(row.id); if (!plot) continue;
    if (isStudioPlot(plot)) continue;          // a studio flat costs nothing and nobody else is ever in it
    // notices first: a tenant under notice is out at evict_at (whoever's settlement gets there first)
    if (row.evict_at != null && now >= row.evict_at && row.occupant_id && row.occupant_id !== row.owner_id) {
      if (row.occupant_id === who.id) { evicted.push(plot.id); lines.push(`${plot.name}: your notice ran out, your store is packed up`); }
      vacate(book, plot.id, row.occupant_id);
      continue;
    }
    if (row.owner_id === who.id) {
      if (row.mode === 'npc' && row.occupant_id === 'npc') {
        const { n, skip } = daysDue(row.npc_until, now);
        if (n) { const g = n * npcRentOf(plot.rentDay); take(g); npcIncome += g; row.npc_until += (n + skip) * DAY_MS; lines.push(`${plot.name}: ${row.occupant_name} paid ${g}g rent`); }
      }
      const { n, skip } = daysDue(row.taxed_until, now), t = propertyTax(plot.price);
      let gone = false;
      for (let k = 0; k < n; k++) {
        if (purse >= t + (row.tax_owed || 0) * t) { pay(t * (1 + (row.tax_owed || 0))); taxPaid += t * (1 + (row.tax_owed || 0)); row.tax_owed = 0; }
        else if (++row.tax_owed >= PROPERTY.repossessDays) { gone = true; break; }
      }
      if (n) { row.taxed_until += (n + skip) * DAY_MS; if (!gone) lines.push(row.tax_owed ? `${plot.name}: tax unpaid (${row.tax_owed} of ${PROPERTY.repossessDays} days)` : `${plot.name}: tax -${n * t}g`); }
      if (gone) {
        repossessed.push(plot.id); lines.push(`${plot.name}: three days of tax unpaid, the city has taken it back`);
        const tenant = row.occupant_id && row.occupant_id !== 'npc' && row.occupant_id !== who.id;
        if (row.occupant_id === who.id) evicted.push(plot.id);
        put(book, tenant ? { ...cityRow(plot), occupant_id: row.occupant_id, occupant_name: row.occupant_name, house_id: row.house_id, tenant_since: row.tenant_since, paid_until: row.paid_until, owed: row.owed } : cityRow(plot));
        continue;
      }
    }
    if (row.occupant_id === who.id && row.owner_id !== who.id) {
      const { n, skip } = daysDue(row.paid_until, now), r = rentOf(plot, row);
      let out = false;
      for (let k = 0; k < n; k++) {
        const want = r * (1 + (row.owed || 0));
        if (purse >= want) { pay(want); rentPaid += want; if (row.mode === 'player_rent' && row.owner_id) book.credits[row.owner_id] = (book.credits[row.owner_id] || 0) + want; row.owed = 0; }
        else if (++row.owed >= PROPERTY.evictDays) { out = true; break; }
      }
      if (n) row.paid_until += (n + skip) * DAY_MS;
      if (n && !out) lines.push(row.owed ? `${plot.name}: rent unpaid (${row.owed} of ${PROPERTY.evictDays} days)` : `${plot.name}: rent -${rentPaid}g`);
      if (out) { evicted.push(plot.id); vacate(book, plot.id, who.id); lines.push(`${plot.name}: three days of rent unpaid, you are evicted`); }
    }
  }
  return { gold: delta, rentPaid, rentIncome, npcIncome, tax: taxPaid, lines, evicted, repossessed };
}

// Every character's studio flat (js/home.js), given once: owned by them, free. Their store opens in it when they have
// none (mode 'owner'), else it stands empty until they move the store in (setMode 'owner'). Safe to call again.
export function grantStudio(book, plot, who, now = Date.now(), houseId = null) {
  if (!isStudioPlot(plot)) return no('that is not a studio flat');
  const row = book.props[plot.id];
  if (row) return row.owner_id === who.id ? { ok: true, row, granted: false, movedIn: false } : no('that studio flat belongs to someone else');
  const moveIn = !who.home;
  const next = { ...cityRow(plot), mode: moveIn ? 'owner' : 'empty', owner_id: who.id, owner_name: who.name, taxed_until: null, tax_owed: 0 };
  if (moveIn) Object.assign(next, { occupant_id: who.id, occupant_name: who.name, tenant_since: now, house_id: houseId });
  return { ok: true, row: put(book, next), granted: true, movedIn: moveIn };
}

// What a character owns and where their store is: for the Property page.
export function holdings(book, plotOf, whoId) {
  const owned = [];
  let home = null;
  for (const row of Object.values(book.props)) {
    const plot = plotOf(row.id); if (!plot) continue;
    if (row.owner_id === whoId) owned.push({ plot, row });
    if (row.occupant_id === whoId) home = { plot, row };
  }
  return { owned, home };
}
export const whoOf = (book, id, name, gold) => {
  const rows = Object.values(book.props);
  return { id, name, gold, owned: rows.filter(r => r.owner_id === id).length, home: rows.find(r => r.occupant_id === id)?.id || null };
};
// A building's real day for its owner from a prop: + income, - tax.
export function dailyNet(prop) {
  if (prop.tier === 'studio') return 0;                      // a studio flat (js/home.js) costs nothing
  let n = -(prop.tax_per_day ?? propertyTax(prop.price));   // the server sends what it charges (rent_per_day, tax_per_day)
  if (prop.mode === 'npc') n += npcRentOf(prop.rent_day);
  if (prop.mode === 'player_rent' && prop.occupant) n += prop.rent || 0;
  return n;
}
// The rent your store pays a real day where it is: 0 in your own building (you pay its tax instead).
export const homeRent = prop => !prop || prop.mine !== 'tenant' ? 0 : prop.rent_per_day ?? prop.rent ?? cityRentPerDay(prop.rent_day);
