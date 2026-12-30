// The thin adapter between the game and the network. Uses js/net.js (createNet: Supabase when configured,
// else its own localStorage world with bot neighbours) when it loads; if net.js is missing or throws, the
// game still runs on local fakes. The game only ever talks to this module.
//
// Online, load_character owns the inventory, gold, shelves and sales ledger. Movement and
// shop notifications use the shared channel. Open-world PvP uses the field combat RPC.
import { CHOP } from './wild.js';
import * as Shop from './shop.js';
import { NEIGHBOR_NAMES, GOODS, makeGood, FIXTURES, RACES } from './data.js';
import { CLASSES } from './classes.js';
import { LEGENDARIES } from './story.js';
import { SIEGE_GEAR, lookId } from './siege/art/gear/index.js';
import { hashStr } from './rng.js';
import { MATERIALS } from './items.js';
import * as Prop from './property.js';
import { PROPERTY } from './economy.js';
import { buildCity, plotById, CITY_IDS } from './city.js';
import { studioId, isStudio } from './home.js';
import { ZONE } from './world.js';

export const SERVER_CAP = 128;
const SAVE_KEY = 'aotd.save.v1';
let net = null, netMod = null, mode = 'offline', server = null, charId = null, channel = null, me = null;
const neighbors = new Map();   // ownerId (house id online) -> { ownerId, name, shop, remote }
const posListeners = new Set();
const remote = new Map();      // character id -> last position message
let fakeTimer = 0;

// Pure: first server of the ruleset with room, else the next one up (PvE-1 full -> PvE-2).
export function pickServer(servers, ruleset, cap = SERVER_CAP) {
  const same = servers.filter(s => s.ruleset === ruleset).sort((a, b) => a.index - b.index);
  const open = same.find(s => s.pop < cap);
  if (open) return open;
  const index = (same.at(-1)?.index || 0) + 1;
  return { id: `${ruleset}-${index}`, index, ruleset, pop: 0, cap, name: `${ruleset === 'pvp' ? 'PvP' : 'PvE'}-${index}` };
}

async function tryNet(fn, ...args) {
  if (!net || typeof net[fn] !== 'function') return undefined;
  try { return await net[fn](...args); } catch (e) { console.warn('[aotd] net.' + fn + ':', e?.message || e); return undefined; }
}

export async function init() {
  try { netMod = await import('./net.js'); } catch { netMod = null; }
  if (netMod?.createNet) {
    try { net = await netMod.createNet(); await net.signIn(); } catch (e) { console.warn('[aotd] net.js unavailable, local fakes:', e?.message || e); net = null; }
  }
  return { netLoaded: !!net, netMode: net?.mode || null };
}
export function isOnline() { return mode === 'online'; }
export function netMode() { return net ? net.mode : 'none'; }
export function currentServer() { return server; }
export const selfId = () => charId;

// A broadcast only asks the other clients to fetch the authoritative snapshot.
export function onCombatHint(fn) {
  return channel?.on('field', m => { if (m?.to === charId && m.c !== charId) fn(); }) || (() => {});
}
export async function fieldCombat(action, { target, id } = {}) {
  if (!isOnline() || !charId || server?.ruleset !== 'pvp') throw new Error('Join a PvP server first.');
  const snap = await net.fieldCombat(charId, action, target, id);
  if (action !== 'poll' && action !== 'dismiss' && snap?.id) {
    const players = new Set([snap.a.id, snap.b.id, ...(snap.others || []).map(o => o.id)]);
    for (const to of players) if (to !== charId) channel?.send('field', { to });
  }
  return snap;
}
export const takeFieldLoot = corpse => net.lootCorpse(charId, corpse);
// The door used into a room (a property id for a store or a visit, 'cellar', 'duel', a field dungeon id): game.js sets
// it on entering, field_path gets it as p_gate (docs/MASSIVE-WORLD.md, RPC contract).
let roomGate = null;
export const setRoomGate = id => { roomGate = id || null; };
// A ghost's way through the air (20261230200000_aotd_ghost_flight.sql). No zone: only asks whether this server knows it.
export const flyField = (zone, x, z) => net.fieldFly(charId, zone, x, z);
export function markField(zone, x, z, warned, move, points) {
  const gate = ['shop', 'visit', 'dungeon', 'duel'].includes(zone) ? roomGate : null;
  return net.fieldHeartbeat(charId, zone, x, z, warned, move, points, gate);
}

// tools: drop the server channel (an open BroadcastChannel keeps node from exiting after the tests)
export function closeChannel() { channel?.close(); channel = null; clearInterval(positionTimer); }
// agents: a server with computer-run players (js/agents.js). It is found by its flag when no serverId is given.
export async function joinServer({ ruleset, name, cls, race, serverId, serverCharacterId, agents = false }) {
  channel?.close();
  channel = me = charId = netHouse = null;
  localName = String(name || 'you');
  beatAt = 0;
  clearInterval(positionTimer);
  lastPosition = null;
  remote.clear(); roster.clear(); neighbors.clear();
  const online = net?.mode === 'online';
  if (agents && serverId == null && net) {
    const all = ((await net.serverList())?.servers || []).filter(s => s.agents && s.ruleset === ruleset);
    serverId = (all.find(s => s.population < s.capacity) || all[0])?.id ?? null;
    if (online && serverId == null) throw new Error('The servers with agents are not open yet.');
  }
  const r = online ? await net.joinServer(ruleset, serverId) : await tryNet('joinServer', ruleset, serverId ?? null);
  if (r?.server) {
    mode = net.mode === 'online' ? 'online' : 'netoffline';
    const s = r.server;
    server = { id: s.id, name: s.name, ruleset: s.ruleset || ruleset, pop: s.population ?? 1, cap: s.capacity ?? SERVER_CAP, online: net.mode === 'online', backend: net.mode, agents: !!s.agents };
    const mine = (r.characters || []).find(c => c.name?.toLowerCase() === String(name).toLowerCase());
    if (online && serverCharacterId && mine?.id !== serverCharacterId) throw new Error('This character is unavailable. Refresh the character list and try again.');
    if (online && mine && (mine.class !== cls || mine.race !== race)) throw new Error('That character already exists with a different race or class.');
    const made = mine ? null : online ? await net.createCharacter(s.id, name, race, cls) : await tryNet('createCharacter', s.id, name, race, cls);
    const character = mine || made?.character;
    charId = character?.id ?? null;
    if (online) {
      if (!charId) throw new Error('The server did not return a character.');
      // join_server reserves the user's seat. heartbeat selects the specific returning character.
      await net.heartbeat(charId, character.pos || [0, 0, 0], null);
      beatAt = Date.now();
    }
    me = { c: charId || 'guest-' + hashStr(name), n: name, cls, race, lvl: character?.level || 1 };
    try {
      channel = net.openServerChannel(s.id, me);
      channel.on('pos', m => {
        if (!m || m.c === me.c || typeof m.c !== 'string' || !/^[\w-]{1,64}$/.test(m.c)) return;
        if (m.hidden) { remote.delete(m.c); return; }
        if (!Number.isFinite(m.x) || !Number.isFinite(m.z)) return;
        const was = remote.get(m.c);
        const same = !!was && was.l === m.l && was.lt === m.lt && was.v === m.v, hop = was && Number.isInteger(m.j) && m.j !== was.j ? Date.now() : was?.hop;      // (a new number: they have just jumped)
        remote.set(m.c, { ...was, ...m, ...(m.l === undefined ? {} : { lt: m.lt, v: m.v }), look: m.l === undefined || same ? was?.look : decodeLook(m.l, m.lt, m.v), hop, chopAt: m.w === 1 ? was?.chopAt || Date.now() : 0, seen: Date.now() });
      });
      channel.on('shop', m => { if (m?.c !== me.c && Number.isSafeInteger(m?.house)) for (const cb of shopListeners) cb(m.house); });
      channel.on('raise', m => { const p = m?.to === me.c && remote.get(m.c), who = p && roster.get(m.c); if (p) for (const cb of raiseListeners) cb({ id: m.c, name: String(p.n || who?.n || 'A healer').slice(0, 16), cls: p.cls || who?.cls, zone: m.zone, x: m.x, z: m.z }); });
      channel.on('presence', st => { roster.clear(); for (const [k, v] of Object.entries(st || {})) { const p = Array.isArray(v) ? v[0] : v; if (p && k !== me.c) roster.set(k, p); } });   // who is here: name, class, race (old clients never put them in pos)
      channel.on('chat', m => { if (m.c !== me.c) for (const cb of chatListeners) { try { cb({ id: m.c, from: m.n, text: m.m, chan: m.ch || 'say', zone: m.a ?? null, x: m.x, z: m.z }); } catch { } } });
    } catch (e) { channel = null; }
    if (online) {
      // Browser tabs may stop rendering while another window is focused.
      positionTimer = setInterval(() => {
        if (lastPosition && Date.now() - sentAt >= 1500) sendPosition(lastPosition);
      }, 2000);
    }
    return server;
  }
  mode = 'offline';
  const fake = [{ id: `${ruleset}-1`, index: 1, ruleset, pop: SERVER_CAP, cap: SERVER_CAP }, { id: `${ruleset}-2`, index: 2, ruleset, pop: 6 + (hashStr(name || 'x') % 40), cap: SERVER_CAP }];
  if (ruleset === 'pve') fake[0].pop = 12;
  server = { ...pickServer(fake, ruleset), online: false, backend: 'none', agents: false };
  server.name = `${ruleset === 'pvp' ? 'PvP' : 'PvE'}-${server.index}`;
  server.pop = Math.min(SERVER_CAP, server.pop + 1);
  if (agents) Object.assign(server, { id: 'agents-' + ruleset, name: `${ruleset === 'pvp' ? 'PvP' : 'PvE'}-A1`, pop: 1, agents: true });
  return server;
}

// The client keeps its own save (bag, gear, shop layout) in localStorage on every backend for now.
export async function loadCharacter(name) {
  try { const all = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); return all[name] || null; } catch { return null; }
}
export function saveLocalCharacter(ch) {
  try { const all = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); all[ch.name] = ch; localStorage.setItem(SAVE_KEY, JSON.stringify(all)); } catch { }
}
export async function saveCharacter(ch) {
  saveLocalCharacter(ch);
  if (charId && ch.pos && !(isOnline() && server.ruleset === 'pvp')) await tryNet('heartbeat', charId, [ch.pos.x, 0, ch.pos.z], ch.zone || null);
}

// --- net.js shapes -> the client's ----------------------------------------------------------------
const GOOD_ALIAS = { ectoplasm_soda: 'ecto_soda', dragon_peppers: 'dragon_pepper' };
const FIX_ALIAS = { shelf: 'fix_shelf', fridge: 'fix_fridge', bin: 'fix_bin', produce_stand: 'fix_bin', endcap: 'fix_shelf', display_case: 'fix_shelf', armor_rack: 'fix_armor_rack', weapon_rack: 'fix_armor_rack', checkout: 'fix_checkout' };
// A server item row (aotd.item_json / net.js itemJson) -> the client's item, carrying its server id as netId.
// Gear and materials go through net.js fromServer (the items.js shape); goods use data.js makeGood.
export function itemFromNet(i) {
  if (!i) return null;
  let it = null;
  if (i.kind === 'goods') { const id = GOOD_ALIAS[i.def] || i.def; if (GOODS[id]) it = makeGood(id, i.qty || 1); }
  if (!it && netMod?.fromServer) it = netMod.fromServer(i);
  if (!it) return null;
  for (const k of ['db', 'container', 'slot_index', 'gear_slot']) delete it[k];
  if (it.type === 'gear') delete it.id;
  if ((it.type === 'mat' || it.type === 'consumable') && i.fair) it.fair = Math.max(1, Math.round(i.fair / (i.qty || 1)));   // the server prices the stack
  // provenance (items.looted_by): your own loot carries your character's name, as the client stamps it; anyone else's their id
  if (i.looted_by) it.lootedBy = i.looted_by === charId && me?.n ? me.n : i.looted_by;
  return Object.assign(it, { uid: 'n' + i.id, netId: i.id });
}
const SERVER_SLOTS = { shelf: 8, fridge: 6, endcap: 3, bin: 4,produce_stand: 4, armor_rack: 4, weapon_rack: 4, display_case: 3, checkout: 0 };
function shopFromHouse(h, grid = null) {
  const s = Shop.newShop(hashStr(String(h.id)), h.owner || h.name, grid || (Array.isArray(h.grid) && h.grid[0] ? h.grid : null));
  s.netId = h.id;
  const byFix = new Map();
  for (const f of h.fixtures || []) {
    const type = FIX_ALIAS[f.kind] || 'fix_shelf';
    const r = Shop.placeFixture(s, type, Math.min(f.x, s.w - 2), Math.min(f.y, s.d - 3), (f.rot || 0) / 90 % 2);
    if (r.ok) {
      if (isOnline()) {
        r.fixture.id = f.id;
        r.fixture.netId = f.id;
        r.fixture.slots = r.fixture.slots.slice(0, SERVER_SLOTS[f.kind] ?? r.fixture.slots.length);
        s.nextFix = Math.max(s.nextFix, f.id + 1);
      }
      byFix.set(f.id, r.fixture);
    }
  }
  for (const l of h.listings || []) {
    const fx = byFix.get(l.fixture_id) || s.fixtures.find(f => FIXTURES[f.type].slots && f.slots.some(x => !x.item));
    const it = itemFromNet(l.item);
    if (!fx || !it) continue;
    const slot = fx.slots[l.shelf_slot] && !fx.slots[l.shelf_slot].item ? l.shelf_slot : fx.slots.findIndex(x => !x.item);
    if (slot < 0) continue;
    it.netListing = l.id;
    fx.slots[slot] = { item: it, price: l.price, netListing: l.id, listedDays: l.listed_days ?? 0 };
  }
  s.ownerLevel = h.owner_level ?? null;
  return s;
}
function localListingId(shop, netListing) {
  for (const f of shop.fixtures) { const i = f.slots.findIndex(x => x.netListing === netListing); if (i >= 0) return `${f.id}:${i}`; }
  return null;
}

// ---------------------------------------------------------------- property (docs/MASSIVE-WORLD.md section 5)
// Every city building is a property (js/city.js plots, js/property.js rules). With a backend (online, or net.js's
// offline world) the RPCs of the contract run them; with none, the client keeps its own book here, with the
// street's four shopkeepers (data.js NEIGHBOR_NAMES) in their stores on Merchant Row.
let localBook = null;
let localName = 'you';
const meKey = () => charId || 'me:' + localName;
const LOCAL_KEY = 'aotd.property.local.v1';
const saveLocal = () => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(localBook)); } catch { } };
function local() {
  if (localBook) return localBook;
  try { const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); if (saved?.props) return (localBook = saved); } catch { }
  localBook = Prop.newBook();
  const c = buildCity('brindlemarket');
  const row = c.plots.filter(p => p.street === 'merchant_row' && (p.tier === 'small' || p.tier === 'medium')).slice(0, NEIGHBOR_NAMES.length);
  NEIGHBOR_NAMES.forEach((n, i) => { const p = row[i]; if (p) localBook.props[p.id] = { ...Prop.cityRow(p), mode: 'owner', owner_id: 'npc' + i, owner_name: n, occupant_id: 'npc' + i, occupant_name: n, house_id: 'npc' + i, tenant_since: 0 }; });
  const stall = c.plots.find(p => p.tier === 'stall' && p.district === 'market'), small = c.plots.find(p => p.tier === 'small' && p.district === 'old_town');
  if (stall) localBook.props[stall.id] = { ...Prop.cityRow(stall), mode: 'player_rent', owner_id: 'npc2', owner_name: NEIGHBOR_NAMES[2], asking_rent: 66 };
  if (small) localBook.props[small.id] = { ...Prop.cityRow(small), mode: 'empty', owner_id: 'npc0', owner_name: NEIGHBOR_NAMES[0], asking_price: Math.round(small.price * 1.15 / 50) * 50 };
  return localBook;
}
export const _localBook = () => local();     // tests
export const resetLocalProperty = () => { localBook = null; };
// Who "me" is in a prop (owner_id / occupant_id): the server character, or 'me' with no backend.
export const propertyMe = () => meKey();
// The server keeps rents a shop day and charges rent_per_day (dayMult of them) a real day; the client shows and asks for
// real days, like the offline book.
const perDay = p => p?.rent_per_day == null || p.per_day ? p : { ...p, per_day: true, rent: p.rent_per_day, asking_rent: p.asking_rent == null ? p.asking_rent : p.asking_rent * PROPERTY.dayMult };
const shopRent = rent => rent != null && isOnline() ? Math.max(1, Math.round(rent / PROPERTY.dayMult)) : rent;
const mineOf = q => mineIn(perDay(q));
const mineIn = p => ({ ...p, mine: p.owner_id && p.owner_id === meKey() ? 'owner' : p.occupant_id && p.occupant_id === meKey() ? 'tenant' : null });
// Every building of a city (null: every city) as the contract's props; null when the server could not be asked.
export async function listProperties(city = null) {
  if (net && server && typeof net.listProperties === 'function') {
    const r = await tryNet('listProperties', server.id, city);
    if (Array.isArray(r?.properties)) return r.properties.map(mineOf);
    if (isOnline()) return null;
  }
  const b = local();
  const studios = Object.values(b.props).filter(r => isStudio(r.id) && r.owner_id === meKey() && (!city || plotById(r.id)?.city === city)).map(r => Prop.propJson(plotById(r.id), r, meKey()));
  return [...(city ? [city] : CITY_IDS).flatMap(id => buildCity(id).plots.map(pl => Prop.propJson(pl, Prop.rowOf(b, pl), meKey()))), ...studios];
}
// Your store's building and the buildings you own.
export async function myProperties() {
  if (isOnline()) {
    const r = await rpc('loadCharacter');
    if (r.ok) return { store: r.data?.property ? mineOf(r.data.property) : null, owned: (r.data?.properties || []).map(mineOf), closed: r.data?.closed_store || null, starter: r.data?.starter_stall || null, home: r.data?.home ? mineOf(r.data.home) : null };
  }
  const all = await listProperties(null) || [];
  return { store: all.find(p => p.occupant_id && p.occupant_id === meKey()) || null, owned: all.filter(p => p.owner_id && p.owner_id === meKey()), home: all.find(p => isStudio(p.id) && p.owner_id === meKey()) || null };
}
// Against net.js's offline world the client's purse is the truth: give it the purse before it moves gold.
function trustPurse(gold) {
  if (!net || net.mode !== 'offline' || !charId || typeof net._world !== 'function' || gold == null) return;
  const c = net._world().chars?.[charId]; if (c) c.gold = Math.max(0, Math.round(gold));
}
const cleanError = e => String(e || 'refused').replace(/^\d{3}\s*/, '');
// An RPC's result as the client reads it: the server's store is the house (its fixtures and till), the client's is the
// building it is in. When that is not the building of this RPC, G.refreshProperty, which always follows, brings it.
function storeIn(data) {
  const d = { ...data, ...(data?.property ? { property: perDay(data.property) } : {}) };
  if (d.store && !d.store.tier) { if (d.property && d.property.occupant_id === charId) d.store = d.property; else delete d.store; }
  return d;
}
// One property RPC. ctx: { gold, name, day } (the purse and the shop day; offline only). localFn plays it on the
// client's own book when there is no backend. Returns { ok, reason?, gold?, property?, store?, ... }.
async function propCall(fn, args, ctx, localFn) {
  if (net && charId && typeof net[fn] === 'function') {
    trustPurse(ctx.gold);
    const r = await rpc(fn, ...args);
    return r.ok ? { ok: true, ...storeIn(r.data) } : { ok: false, reason: cleanError(r.error || r.skipped) };
  }
  const b = local(), who = Prop.whoOf(b, meKey(), ctx.name || 'You', ctx.gold ?? 0);
  const r = localFn(b, who);
  if (!r.ok) return r;
  saveLocal();
  const plot = r.row ? plotById(r.row.id) : null;
  const store = Prop.whoOf(b, meKey()).home;
  return { ...r, ok: true, gold: (ctx.gold ?? 0) - (r.cost || 0) + (r.gain || 0), property: plot ? Prop.propJson(plot, Prop.rowOf(b, plot), meKey()) : null,
    store: store ? Prop.propJson(plotById(store), Prop.rowOf(b, plotById(store)), meKey()) : null };
}
const P = id => plotById(id);
const noPlot = { ok: false, reason: 'no such building' };
// prop: the building as last listed (buy picks the city's sale or a player's listing from it)
export function buyProperty(prop, ctx = {}) {
  const plot = P(prop.id); if (!plot) return noPlot;
  if (prop.mode !== 'city') return propCall('buyListedProperty', [prop.id, prop.sale_price], ctx, (b, w) => Prop.buyListed(b, plot, w, prop.sale_price, ctx.now ?? Date.now(), meKey()));
  return propCall('buyProperty', [prop.id], ctx, (b, w) => Prop.buy(b, plot, w, ctx.now ?? Date.now(), meKey()));
}
export function sellProperty(id, ctx = {}) { const plot = P(id); return plot ? propCall('sellProperty', [id], ctx, (b, w) => Prop.sellToCity(b, plot, w)) : noPlot; }
export function listPropertyForSale(id, price, ctx = {}) { const plot = P(id); return plot ? propCall('listPropertyForSale', [id, price ?? null], ctx, (b, w) => Prop.listForSale(b, plot, w, price ?? null)) : noPlot; }
export function setPropertyMode(id, mode, rent = null, ctx = {}) { const plot = P(id); return plot ? propCall('setPropertyMode', [id, mode, shopRent(rent)], ctx, (b, w) => Prop.setMode(b, plot, w, mode, rent, ctx.now ?? Date.now(), meKey())) : noPlot; }
export function rentProperty(id, rent = null, ctx = {}) { const plot = P(id); return plot ? propCall('rentProperty', [id, shopRent(rent)], ctx, (b, w) => Prop.rent(b, plot, w, ctx.now ?? Date.now(), meKey(), rent)) : noPlot; }
export function leaveProperty(ctx = {}) { return propCall('leaveProperty', [], ctx, (b, w) => Prop.leave(b, w)); }
// Under the Floorboards: Auntie Brindle's corner stall, the first PROPERTY.starterDays real days paid.
export function claimStarterStall(ctx = {}) {
  return propCall('claimStarterStall', [], ctx, (b, w) => {
    if (b.starter?.[meKey()]) return { ok: false, reason: 'Auntie Brindle has already given you a stall' };
    if (w.home && !isStudio(w.home)) return { ok: false, reason: 'you already have a store' };
    const stall = buildCity('brindlemarket').plots.filter(p => p.tier === 'stall' && p.district === 'market' && !b.props[p.id]).sort((a, c) => a.rentDay - c.rentDay || a.id.localeCompare(c.id))[0];
    if (!stall) return { ok: false, reason: 'no market stall is free' };
    const r = Prop.rent(b, stall, w, ctx.now ?? Date.now(), meKey(), null, PROPERTY.starterDays);
    if (r.ok) (b.starter ||= {})[meKey()] = true;
    return r;
  });
}
// Your studio flat (js/home.js): given once, safe to ask again. ctx.race: whose capital (the local book only).
export function claimHome(ctx = {}) {
  return propCall('claimHome', [], ctx, (b, w) => {
    const plot = plotById(studioId(ctx.race, meKey()));
    if (!plot) return { ok: false, reason: 'your race has no capital to live in' };
    return Prop.grantStudio(b, plot, w, ctx.now ?? Date.now(), meKey());
  });
}
export function giveNotice(id, ctx = {}) { const plot = P(id); return plot ? propCall('giveNotice', [id], ctx, (b, w) => Prop.giveNotice(b, plot, w, ctx.now ?? Date.now())) : noPlot; }
// Settle your buildings up to now (real days: rent, tax, NPC rent, tenants, notices). ctx: { gold, name, now }.
// Online the server keeps the time (now is not sent).
export async function settleProperties(ctx = {}) {
  if (net && charId && typeof net.settleProperties === 'function') {
    trustPurse(ctx.gold);
    const r = await rpc('settleProperties', isOnline() || ctx.now == null ? {} : { p_now: ctx.now });
    return r.ok ? { ok: true, ...r.data } : { ok: false, reason: cleanError(r.error || r.skipped) };
  }
  const b = local(), who = Prop.whoOf(b, meKey(), ctx.name || 'You', ctx.gold ?? 0);
  const r = Prop.settle(b, plotById, who, ctx.now ?? Date.now(), { gold: ctx.gold ?? 0 });
  saveLocal();
  const home = Prop.whoOf(b, meKey()).home;
  return { ok: true, gold: (ctx.gold ?? 0) + r.gold, delta: r.gold, lines: r.lines, evicted: r.evicted, repossessed: r.repossessed,
    store: home ? Prop.propJson(plotById(home), Prop.rowOf(b, plotById(home)), meKey()) : null };
}

// Neighbours: every store in a city that is not yours, from one list_properties call (players' stores and the NPC
// merchants players let their buildings to). A store's shelves load when you walk in (loadNeighborShop); against
// the local backends they are cheap and come at once.
export async function listNeighbors(city = 'brindlemarket') {
  const props = await listProperties(city);
  if (!props) return [...neighbors.values()];
  const seen = new Set();
  for (const p of props) {
    if (!p.occupant || p.mine) continue;
    const npc = p.occupant === 'npc', houseId = p.house_id;
    const ownerId = npc ? 'npc:' + p.id : houseId ?? 'plot:' + p.id;
    seen.add(ownerId);
    const was = neighbors.get(ownerId);
    const n = Object.assign(was || {}, { ownerId, name: npc ? p.npc_name : p.occupant_name, plotId: p.id, city: p.city, grid: p.grid, npc, houseId, door: p.door,
      remote: !npc && !!net && !String(houseId).startsWith('npc') });
    if (!was) neighbors.set(ownerId, n);
  }
  for (const k of [...neighbors.keys()]) if (!seen.has(k) && neighbors.get(k).city === city) neighbors.delete(k);
  for (const n of neighbors.values()) {
    if (n.city !== city) continue;
    if (!n.remote && n.shop) Shop.restockNeighbor(n.shop);       // the street restocks between visits
    else if (!n.shop && (!n.remote || !isOnline())) await loadNeighborShop(n.ownerId);   // local and cheap: load now
  }
  return [...neighbors.values()].filter(n => n.city === city);
}
// A neighbour's shelves (fetched for a remote store, made for an NPC merchant or a local shopkeeper).
export async function loadNeighborShop(ownerId, force = false) {
  const n = neighbors.get(ownerId);
  if (!n) return null;
  if (n.shop && !force) return n.shop;
  if (n.npc) n.shop = Shop.makeNeighborShop(n.name, hashStr(n.plotId), { level: 4 + hashStr(n.plotId) % 18, grid: n.grid });
  else if (n.remote) {
    const full = await tryNet('listShop', n.houseId);
    // the store's own floor (a store can keep a floor bigger than its building's: 20261221110000)
    if (full && full.owner_id !== charId) { const s = shopFromHouse(full, Array.isArray(full.grid) && full.grid[0] ? full.grid : n.grid); if (n.shop) Object.assign(n.shop, s); else n.shop = s; n.ownerLevel = full.owner_level ?? null; }
  } else {
    const i = NEIGHBOR_NAMES.indexOf(n.name);
    n.shop = Shop.makeNeighborShop(n.name, hashStr(n.name) + Math.max(0, i), { level: [14, 6, 22, 9][Math.max(0, i) % 4], grid: n.grid });   // one of them is new at it
  }
  if (n.shop) n.ownerLevel ??= n.shop.ownerLevel ?? null;
  return n.shop || null;
}
export function neighborShop(ownerId) { return neighbors.get(ownerId)?.shop || null; }
// Bringing players back (js/raise.js): who is a ghost, with where it is and where its body lies, and the offer to one of them.
const raiseListeners = new Set();
export function onRaise(cb) { raiseListeners.add(cb); return () => raiseListeners.delete(cb); }
export function sendRaise(m) { if (channel) channel.send('raise', m); }
export function fallen() {
  const out = [];
  for (const [id, m] of remote) {
    if (m.gh !== 1 || Date.now() - m.seen >= 10000) continue;
    const b = Array.isArray(m.gb) && typeof m.gb[0] === 'string' && Number.isFinite(m.gb[1]) && Number.isFinite(m.gb[2]) ? { zone: m.gb[0], x: m.gb[1], z: m.gb[2] } : null;
    out.push({ id, name: String(m.n || roster.get(id)?.n || 'Player').slice(0, 16), body: b, ghost: { zone: m.a ?? 'town', x: m.x, z: m.z } });
  }
  return out;
}
const shopListeners = new Set();
export function onShopChange(cb) { shopListeners.add(cb); return () => shopListeners.delete(cb); }
export function announceShop(house = netHouse?.id) {
  if (isOnline() && channel && house) channel.send('shop', { house });
}
// Against net.js's offline world the client is the truth, and that world's copy of the character drifts: its
// purse only hears of loot claims, and its bag keeps rows the client sold, shelved or broke up without a server
// id. Before the offline world is asked to move gold and an item (a purchase), give it the client's purse and
// clear the bag rows the client no longer holds, so a stale copy can never refuse a real sale. Online: no-op.
// skills: { profession: skill } the client has reached (before the offline world is asked to fish or cook).
// has: material ids the client is about to use one of (a seed, a lead, hay): the world is given one when its bag has none.
export function trustClient({ gold, netIds = null, skills = null, has = null } = {}) {
  if (!net || net.mode !== 'offline' || !charId || typeof net._world !== 'function') return false;
  const Wd = net._world(), c = Wd.chars?.[charId];
  if (!c) return false;
  if (gold != null) c.gold = Math.max(0, Math.round(gold));
  if (skills) Object.assign(((Wd.profs ||= {})[charId] ||= {}), skills);
  const keep = netIds && new Set(netIds);
  if (keep) for (const i of Object.values(Wd.items)) if (i.owner_id === charId && i.container === 'bag' && !keep.has(i.id)) delete Wd.items[i.id];
  for (const def of has || []) {
    const bag = Object.values(Wd.items).filter(i => i.owner_id === charId && i.container === 'bag');
    if (!MATERIALS[def] || bag.some(i => i.def === def)) continue;
    let slot = 0; while (bag.some(i => i.slot === slot)) slot++;
    const id = ++Wd.seq;
    Wd.items[id] = { id, kind: 'material', def, name: MATERIALS[def].name, level: 1, rarity: 'common', qty: 1, stats: {}, owner_id: charId, container: 'bag', slot };
  }
  return true;
}

// Buy one listing. Through net.js when the shop came from it (the database moves gold and the item),
// then the local copy of the shelf is updated to match.
export async function buyFromShop(ownerId, listingId, price, expectedListing) {
  const n = neighbors.get(ownerId);
  if (!n || !n.shop) return { ok: false, reason: 'shop closed' };
  if (n.npc && isOnline()) return { ok: false, reason: 'NPC merchants only sell to townsfolk on a live server: window shopping only.' };
  const [fid, si] = String(listingId).split(':').map(Number);
  const slot = n.shop.fixtures.find(f => f.id === fid)?.slots[si];
  if (isOnline() && (!n.remote || !slot?.item || !slot.netListing || slot.netListing !== expectedListing || slot.price !== price)) return { ok: false, reason: 'This listing has changed. Refresh the shop.' };
  if (n.remote && slot?.netListing != null && charId) {
    try {
      // Check the displayed price under the same database lock as the transfer.
      const r = isOnline() ? await net.buyAtPrice(charId, slot.netListing, price) : await net.buyFromShop(charId, slot.netListing);
      slot.item = null;
      announceShop(ownerId);
      return { ok: true, item: itemFromNet(r.item), price: r.paid ?? price, remote: true, gold: r.gold, slot: r.item?.slot };
    } catch (e) { return { ok: false, reason: e?.message || 'could not buy' }; }
  }
  return Shop.buyListing(n.shop, listingId, price);
}

// --- server-backed state (net.js RPCs) ---------------------------------------------------------------
// The client keeps playing on its local state (the offline path and the save); when net.js has a character for
// us, every change below is also sent to the server, which validates it and owns the result. Guarded: a call is
// skipped when its shape can't be built (an item with no server id yet, a fixture with no server twin), and a
// refusal is logged and reported, never fatal. Results carry { ok, skipped?, error?, data? }.
const NET_WEAPON = { sword: 'one_hand', mace: 'one_hand', wand: 'one_hand', dagger: 'dagger', great_weapon: 'two_hand', staff: 'staff',
  shield: 'shield', tome: 'tome', relic: 'relic', bow: 'ranged', thrown: 'ranged', lute: 'instrument', horn: 'instrument', drum: 'instrument' };
const NET_FIX = { fix_shelf: 'shelf', fix_fridge: 'fridge', fix_bin: 'bin', fix_armor_rack: 'armor_rack', fix_checkout: 'checkout' };
export const syncLog = [];   // last RPC outcomes, for the HUD and the smoke test
let netHouse = null;
function note(fn, r) { syncLog.push({ fn, ok: r.ok, skipped: r.skipped || null, error: r.error || null, status: r.status || null, t: Date.now() }); if (syncLog.length > 50) syncLog.shift(); return r; }
// PT404 'you have no store yet' from any store RPC: game.js says so and looks at its property again.
const noStore = new Set();
// What is being written on the server: n counts every write ever sent, open those not answered yet. A load_character
// that ran beside one may show the bag from before it (game.js syncServer asks again).
const READS = new Set(['buybackList', 'loadCharacter', 'horseBook', 'myBodies', 'inspectMushroom', 'farmState', 'tradeState', 'agentTrade', 'commissionBoard']);
// A write with no answer for STUCK ms no longer holds a sync up (late() hears it if it comes back after all).
const STUCK = 5000, openWrites = new Set();
export const writes = { n: 0, late: null, get open() { const now = Date.now(); let k = 0; for (const w of openWrites) if (now - w.t < STUCK) k++; return k; } };
let idle = [], moves = Promise.resolve();
export const writesDone = (ms = STUCK) => (writes.open ? Promise.race([new Promise(res => idle.push(res)), new Promise(res => { setTimeout(res, ms); })]) : Promise.resolve());
export const onNoStore = cb => { noStore.add(cb); return () => noStore.delete(cb); };
async function rpc(fn, ...args) {
  if (!net || !charId) return note(fn, { ok: false, skipped: 'no server character' });
  if (typeof net[fn] !== 'function') return note(fn, { ok: false, skipped: 'net.js has no ' + fn });
  const w = READS.has(fn) ? null : { t: Date.now() };
  if (w) { writes.n++; openWrites.add(w); }
  try {
    const send = () => net[fn](charId, ...args);
    let sent;
    if (fn === 'moveItem') { sent = moves.then(send); moves = sent.catch(() => {}); } else sent = send();      // moves name slots: one after another, in order
    return note(fn, { ok: true, data: await sent });
  }
  catch (e) {
    if (/no store yet|store is closed/i.test(e?.message || '')) { for (const cb of noStore) { try { cb(fn); } catch { } } return note(fn, { ok: false, error: `404 ${e.message}`, noStore: true }); }
    console.warn('[aotd] ' + fn + ' refused:', e?.status || '', e?.message || e); return note(fn, { ok: false, error: `${e?.status || ''} ${e?.message || e}`.trim(), status: e?.status || null });
  } finally {
    if (w) {
      openWrites.delete(w);
      if (!writes.open) { const wake = idle; idle = []; for (const f of wake) f(); }
      if (Date.now() - w.t >= STUCK) writes.late?.(fn);
    }
  }
}
export const hasServerCharacter = () => !!(net && charId);
export async function buyMarket(stand, key, hero, zone) {
  // PvP location is maintained by field_path. Refresh the slower PvE heartbeat
  // before checkout so the server sees the stall we just walked up to.
  if (server?.ruleset !== 'pvp') {
    const beat = await rpc('heartbeat', [hero.x,0,hero.z], zone);
    if (!beat.ok) return beat;
  }
  return rpc('buyMarket', stand, key);
}
// Horse paths and the recall (js/travel.js). A PvE server knows where you stand by the heartbeat: a fresh one goes first.
export async function horse(fn, ...args) {
  const p = lastPosition;
  if (server?.ruleset !== 'pvp' && fn !== 'horseBook' && p && (p.zone === 'town' || /^[a-z_]+$/.test(p.zone || '')) && !['shop', 'visit', 'dungeon', 'duel', 'loft'].includes(p.zone)) {
    const beat = await rpc('heartbeat', [p.x, 0, p.z], p.zone);
    if (!beat.ok) return beat;
    beatAt = Date.now();
  }
  return rpc(fn, ...args);
}
let mounted = false;                              // on a stable's horse: the others see it, and a PvE server is not told of the way
export const setRiding = on => { mounted = !!on; };
// Trading face to face (js/trade.js). The server measures how far apart the two stand, so where you are goes first (on a
// PvP server it knows). { ok, data, error, status }.
let tradeBeat = 0, tradeAt = [1e9, 1e9];
// In a dungeon it cannot know: it is told which run you are in, and that you are in none again before you trade outside.
let runSource = null, saidRun, saidAt = 0, saidBy = null;
export function setRunSource(fn) { runSource = typeof fn === 'function' ? fn : null; }      // js/trade.js
async function sayRun() {
  const run = runSource?.() || null, t = Date.now(); if (saidBy === charId && saidRun === run && (!run || t - saidAt < 10000)) return;
  const who = charId; if (await tryNet('tradeInside', who, run)) { saidBy = who; saidRun = run; saidAt = t; }
}
export async function trade(fn, ...args) {
  const p = lastPosition;
  if (isOnline() && fn.startsWith('trade') && (fn !== 'tradeState' || args[0] != null)) await sayRun();
  if (isOnline() && server?.ruleset !== 'pvp' && !mounted && p && (fn !== 'tradeState' || args[0] != null) && (Date.now() - tradeBeat > 2500 || Math.hypot(p.x - tradeAt[0], p.z - tradeAt[1]) > 1) && (p.zone === 'town' || ZONE[p.zone])) {
    tradeBeat = beatAt = Date.now(); tradeAt = [p.x, p.z]; await tryNet('heartbeat', charId, [p.x, 0, p.z], p.zone);
  }
  return rpc(fn, ...args);
}
// net.js's offline world is about to trade things out of the bag: give it the bag as it is, a row for every slot.
export function trustBag(ch) {
  if (!net || net.mode !== 'offline' || !charId || typeof net._world !== 'function' || !ch) return false;
  const Wd = net._world(), c = Wd.chars?.[charId]; if (!c) return false;
  c.level = ch.level; c.gold = Math.max(0, Math.round(ch.gold));
  const keep = new Set();
  ch.bag.slots.forEach((it, slot) => {
    if (!it) return;
    let row = it.netId != null && Wd.items[it.netId]; if (row && (row.owner_id !== charId || row.container !== 'bag' || keep.has(row.id))) row = null;
    if (!row) {
      const n = it.type === 'gear' ? { kind: 'gear', base: it.base, profile: it.profile, quality: it.quality ?? null, crafter: it.crafter ?? null, display: {} } : { ...itemToNet(it), ...(it.type === 'consumable' ? { quality: it.quality ?? null, crafter: it.crafter ?? null, potency: it.potency } : {}) };
      if (!n.kind) return;
      const id = ++Wd.seq; row = Wd.items[id] = { stats: it.stats || {}, ...n, id, name: it.name, level: it.level || 1, rarity: it.rarity || 'common', owner_id: charId, container: 'bag', ...(it.lootedBy && it.lootedBy === me?.n ? { looted_by: charId } : {}) };
      it.netId = id;
    }
    row.slot = slot; row.qty = it.qty || 1; keep.add(row.id);
  });
  for (const i of Object.values(Wd.items)) if (i.owner_id === charId && i.container === 'bag' && !keep.has(i.id)) delete Wd.items[i.id];
  return true;
}
// A client item in net.js's item shape (BACKEND.md "Items").
export function itemToNet(it) {
  if (!it) return null;
  if (it.type === 'gear') {
    const slotType = it.slot === 'ring_1' || it.slot === 'ring_2' ? 'ring' : ['main_hand', 'off_hand', 'ranged', 'instrument'].includes(it.slot) ? 'weapon' : it.slot;
    return { kind: 'gear', name: String(it.name).replace(/[^A-Za-z0-9 '.,:-]/g, '').slice(0, 60), slot_type: slotType, armor: it.armorType || undefined,
      weapon: it.weaponType ? NET_WEAPON[it.weaponType] : undefined, ilvl: it.level || 1, rarity: it.rarity === 'masterwork' ? 'rare' : it.rarity, stats: it.stats || {} };
  }
  if (it.type === 'good') return { kind: 'goods', def: it.id, qty: it.qty || 1, rarity: 'common' };
  if (it.type === 'mat') return { kind: 'material', def: it.id, qty: it.qty || 1, rarity: 'common' };
  if (it.type === 'consumable') return { kind: 'consumable', def: it.id, qty: it.qty || 1, rarity: 'common' };
  return null;
}
// Loot and gathering: the server clamps per time window and hands back item rows; their ids are written onto
// the matching client items (same order, matched by name/def) so later calls can name them. r.later: the items it
// turned away only for now, because they came too fast (its budget grows by one drop every 5 s) or its copy of the
// bag was full (a pot on the stove still holds its ingredients there): claim those again. r.held: the ones it turned away
// for any other reason; they stay yours and are asked for again more and more slowly (game.js sendClaim). Gear goes as it is:
// net.js toDrop() sends the server its base, level and profile (itemToNet's shape has none, and every piece was refused).
export async function claimLoot(items, gold = 0, xp = 0) {
  const drops = items.map(i => (i?.type === 'gear' ? i : itemToNet(i))).filter(Boolean);
  const sameGear = (i, d) => i.type === 'gear' && i.name === d.name && i.level === d.level && i.rarity === d.rarity;
  if (!drops.length && !gold && !xp) return { ok: false, skipped: 'nothing to claim' };
  const r = await rpc('claimLoot', drops, Math.round(gold), Math.round(xp));
  if (r.ok && Array.isArray(r.data?.items)) {
    const pool = items.filter(i => !i.netId);
    for (const row of r.data.items) {
      const k = pool.findIndex(i => (row.kind === 'gear' ? sameGear(i, row) : i.id === row.def));
      if (k >= 0) { pool[k].netId = row.id; pool.splice(k, 1); }
    }
  }
  if (r.ok) {
    // each drop comes back granted or refused, in the order sent, and once the budget is spent all the rest are
    // refused: so the refusals are matched from the end
    const left = items.filter(i => itemToNet(i)); r.later = []; r.held = [];
    for (const { drop, why } of (r.data?.refused || []).slice().reverse()) {
      const k = left.findLastIndex(i => { const d = itemToNet(i); return d.kind === drop?.kind && (d.kind === 'gear' ? sameGear(i, drop) : d.def === (drop.def || drop.id) && d.qty === (drop.qty || 1)); });
      if (k < 0) continue;
      const [it] = left.splice(k, 1);
      (/budget for this window|bag is full/.test(why) ? r.later : r.held).unshift(it);
    }
  }
  return r;
}
export const equipItem = (it, gearSlot) => it?.netId ? rpc('equipItem', it.netId, gearSlot) : note('equipItem', { ok: false, skipped: 'item has no server id' });
export const unequipItem = gearSlot => rpc('unequipItem', gearSlot);
export const setProtectedSlots = slots => slots.length === 6 ? rpc('setProtectedSlots', [...slots]) : note('setProtectedSlots', { ok: false, skipped: `the server takes exactly 6 slots (have ${slots.length})` });
// The Bag of Holding On's seventh protected slot (goods and materials only); null clears it. The server refuses
// it without the bag, and refuses a slot that is already one of the six.
export const setGoodsSlot = (slot = null) => rpc('setGoodsSlot', slot);
// Use one consumable: the server takes it off the stack and keeps its category's cooldown; data is
// { def, effect, stat, potency, category, cooldown_secs, duration_secs, ready_at, left }.
export const useConsumable = it => it?.netId ? rpc('useConsumable', it.netId) : note('useConsumable', { ok: false, skipped: 'item has no server id' });
// Bag slot moves. After syncCharacter() the client's slots are the server's (alignBag), so a move names the
// same item on both sides. An item the server doesn't know (no netId yet) is moved locally only.
// from / to: 'bag' (default) or 'cart' (the Cart Golem's basket, js/cart.js).
export const moveItem = (fromSlot, toSlot, item, from = 'bag', to = 'bag') => item && !item.netId
  ? note('moveItem', { ok: false, skipped: 'item has no server id' })
  : rpc('moveItem', from, fromSlot, to, toSlot);
// The Cart Golem died: the server moves its basket into a corpse anyone may loot. Returns the corpse (or null data).
export const spillCart = () => rpc('spillCart');
export const lootCorpse = (corpse, items = null) => rpc('lootCorpse', corpse, items);
// Corpse runs (js/corpse-run.js): the client died here; your bodies, others' (PvP, your zone) and the Lost and Found.
export const reportDeath = (zone, x, z) => rpc('reportDeath', zone, x, z);
export const myBodies = () => rpc('myBodies');

// load_character -> the client's bag, worn gear and gold. Online the server wins every conflict: the bag
// becomes the server's layout slot for slot (loot still waiting to be claimed goes on top of it, game.js
// loadBag), worn gear and gold are the server's, and so are the protected slots and
// profession skills. Against net.js's offline world (netoffline) the client's state stays the truth as before;
// only slots are aligned: every local item the server also has gets its netId and moves to the server's slot,
// so move_item, equip_item and listings name the right rows.
export async function syncCharacter() {
  const r = await rpc('loadCharacter');
  if (!r.ok) return r;
  const d = r.data || {};
  netHouse = d.house || netHouse;
  const c = d.character || {};
  const bag = new Array(c.bag_slots || 25).fill(null), equip = {}, rows = [];      // the server says: 50, 52 with the Bag of Holding On
  const cart = [], cartRows = [];                                                     // the Cart Golem's basket
  const bank = [], bankRows = [];                                                     // the bank chest at home (js/home.js)
  for (const si of d.items || []) {
    const it = itemFromNet(si);
    if (!it) continue;
    if (si.container === 'bag' && si.slot >= 0 && si.slot < bag.length) { bag[si.slot] = it; rows.push({ row: si, item: it }); }
    else if (si.container === 'equip' && si.gear_slot) equip[si.gear_slot] = it;
    else if (si.container === 'cart' && si.slot >= 0 && si.slot < 16) { cart[si.slot] = it; cartRows.push({ row: si, item: it }); }
    else if (si.container === 'bank' && si.slot >= 0 && si.slot < 80) { bank[si.slot] = it; bankRows.push({ row: si, item: it }); }
  }
  return { ...r, sync: { authoritative: mode === 'online', bag, equip, rows, cart, cartRows, bank, bankRows, home: d.home || null, gold: c.gold, protected: c.protected_slots || null,
    bagSlots: bag.length, goodsSlot: c.goods_slot ?? null, unlocks: d.unlocks || [], cooldowns: d.cooldowns || {},
    professions: d.professions || [], quests: d.quests || [], level: c.level, xp: c.xp, zone: c.zone, pos: c.pos,
    shop: mode === 'online' && d.house ? shopFromHouse(d.house) : null, sales: d.house?.sales || [] } };
}
// Pure: line the local bag up with the server's rows. Matches by netId first, then by the same item without a
// netId (gear: name, base and level; stacks: same id), gives it the netId and swaps it into the server's slot.
export function alignBag(bag, rows) {
  const taken = new Set(), moved = [];
  const same = (a, b) => a.type === b.type && (a.type === 'gear' ? a.name === b.name && a.base === b.base && a.level === b.level : a.id === b.id);
  for (const { row, item } of rows) {
    let k = bag.slots.findIndex(x => x && x.netId === row.id);
    if (k < 0) k = bag.slots.findIndex((x, i) => x && !x.netId && !taken.has(i) && same(x, item));
    if (k < 0) continue;
    bag.slots[k].netId = row.id;
    if (k !== row.slot) { const a = bag.slots[k]; bag.slots[k] = bag.slots[row.slot]; bag.slots[row.slot] = a; moved.push([k, row.slot]); }
    taken.add(row.slot);
  }
  return moved;
}
export const _net = () => net;   // tests: the net.js instance (offline world via _net()._world())
// Supplies from any supplier NPC (thread, flux, Trade Stock...): the server sells them too, so a craft finds them.
export const buySupplies = (def, qty = 1) => rpc('buySupplies', def, qty);
export const sellToVendor = it => it?.netId ? rpc('sellToVendor', it.netId) : note('sellToVendor', { ok: false, skipped: 'item has no server id' });
export const destroyItem = it => it?.netId ? rpc('destroyItem', it.netId) : note('destroyItem', { ok: false, skipped: 'item has no server id' });
// Buying back what was sold (js/buyback.js). missing: this server's database does not have it yet.
export async function buybackList() {
  const r = await rpc('buybackList');
  if (r.ok) r.rows = (r.data?.items || []).map(x => ({ id: x.item.id, item: itemFromNet(x.item), price: x.price, slot: x.item.slot, at: Date.parse(x.sold_at) })).filter(x => x.item);
  else if (r.status === 404) r.missing = true;
  return r;
}
export const buyBack = id => rpc('buyBack', id);
export const learnProfession = prof => rpc('learnProfession', prof);
export const unlearnProfession = prof => rpc('unlearnProfession', prof);
export const salvageItem = it => it?.netId ? rpc('salvageItem', it.netId) : note('salvageItem', { ok: false, skipped: 'item has no server id' });
// Mycology. pick_mushroom: the server rolls the kind and keeps it; online that roll is the only truth, so the
// client's own sealed guess (item.spore) is dropped and identifying and reading go through the server too.
// Against net.js's offline world the client stays the truth (its spore is kept) and the world only learns the row.
export async function pickMushroom(tier, local) {
  const r = await rpc('pickMushroom', tier);
  if (r.ok && r.data?.item && local) { local.netId = r.data.item.id; local.uid = 'n' + r.data.item.id; if (isOnline()) delete local.spore; }
  return r;
}
// Fishing: one catch, rolled by the server and already in its bag. r.item is the whole stack it landed on (its
// netId and quantity) and r.slot where that stack lies; data is { item, def, cls, skill, skill_up }.
export async function catchFish(tier, water) {
  const r = await rpc('catchFish', tier, water);
  if (r.ok && r.data?.item) { r.item = itemFromNet(r.data.item); r.slot = r.data.item.slot; }
  return r;
}
// Farming (docs/FARMING.md). Each answers { ok, farm, got, took, skill, skillUp } or { ok: false, reason, status }:
//   farm   { now, yard, plots, animals } as the server has it now (all times ms by its clock, now included)
//   got    [{ def, qty, item, slot }] what a harvest, milking or shearing gave: item is the whole stack it landed on, as catchFish
//   took   { def, qty, item, left } what was used up: item is the netId of the bag row, left what is still on it (0: gone)
async function farm(fn, ...args) {
  const r = await rpc(fn, ...args), d = r.data;
  if (!r.ok) return { ...r, reason: r.skipped ? 'the farm needs the server' : r.status === 404 && /could not find the function|no such call/i.test(r.error || '') ? 'this server has no farms yet: try again in a moment' : String(r.error || '').replace(/^\d+ /, '') };
  return { ...r, farm: { now: d.now, yard: d.yard, plots: d.plots, animals: d.animals }, took: d.took || null, skill: d.skill ?? null, skillUp: !!d.skill_up,
    got: (d.got || []).map(g => ({ def: g.def, qty: g.qty, item: itemFromNet(g.item), slot: g.item?.slot })) };
}
export const farmState = () => farm('farmState');
export const farmPlant = (kind, slot, item) => farm('farmPlant', kind, slot, item);
export const farmWater = (kind, slot) => farm('farmWater', kind, slot);
export const farmCompost = (kind, slot) => farm('farmCompost', kind, slot);
export const farmHarvest = (kind, slot) => farm('farmHarvest', kind, slot);
export const farmUproot = (kind, slot) => farm('farmUproot', kind, slot);
export const farmCatch = animal => farm('farmCatch', animal);
export const farmHouse = (id, name = null) => farm('farmHouse', id, name);
export const farmFeed = (id, item) => farm('farmFeed', id, item);
export const farmCollect = id => farm('farmCollect', id);
export const farmRename = (id, name) => farm('farmRename', id, name);
export const farmRelease = id => farm('farmRelease', id);
export async function identifyMushroom(it) {
  if (!it?.netId) return note('identifyMushroom', { ok: false, skipped: 'item has no server id' });
  const r = await rpc('identifyMushroom', it.netId);
  if (r.ok && r.data?.item) r.item = itemFromNet(r.data.item);
  return r;
}
// A mycologist's read of an unidentified mushroom on any shelf (or in their own bag): { known, def?, name?, fair?, req }.
export const inspectMushroom = it => it?.netId ? rpc('inspectMushroom', it.netId) : note('inspectMushroom', { ok: false, skipped: 'item has no server id' });
// Acceptance must land before the first kill, and an older counter must never
// arrive after a newer one. Serialize just the writes for this character and quest.
const questWrites = new Map();
function questWrite(op, id, args = [], after = []) {
  if (!isOnline()) return rpc(op, id, ...args);
  const who = charId, key = who + ':' + id, waits = [id, ...after].map(q => questWrites.get(who + ':' + q)).filter(Boolean);
  const send = () => who !== charId ? { ok: false, skipped: 'character changed' } : op === 'turnInQuest' && id.startsWith('q_') ? handIn(id, who) : rpc(op, id, ...args);
  const result = waits.length ? Promise.all(waits).then(send) : Promise.resolve(send());
  questWrites.set(key, result);
  result.then(() => { if (questWrites.get(key) === result) questWrites.delete(key); });
  return result;
}
// A board quest is paid here at once, and the next one of its chain waits for the server to have it. The server may say
// "too soon" (429), or that it never heard of the acceptance (404: the line was down): ask again instead of losing it.
export const HAND_IN = { soon: 15e3, again: 62e3, tries: 5 };
async function handIn(id, who) {
  for (let i = 1; ; i++) {
    const r = await rpc('turnInQuest', id);
    if (r.ok || i >= HAND_IN.tries || who !== charId || (r.status !== 429 && r.status !== 404)) return r;
    if (r.status === 404 && !(await rpc('acceptQuest', id)).ok) return r;
    await new Promise(f => setTimeout(f, r.status === 404 ? HAND_IN.again : HAND_IN.soon));
    if (who !== charId) return r;
  }
}
// after: the quests of its chain that must be handed in first.
export const acceptQuest = (id, after) => questWrite('acceptQuest', id, [], after);
export const saveQuestProgress = (id, progress) => questWrite('saveQuestProgress', id, [progress]);
export const turnInQuest = id => questWrite('turnInQuest', id);
// Crafting: craft_item(recipe id, for class) takes the materials from the server's bag and rolls everything
// itself (quality 94-101 on the server's 0-500 skill). When it answers, its item and skill win (game.js).
export async function craftItem(recipeId, forClass, mats = []) {
  if (mats.length && !mats.some(m => m.netId)) return note('craftItem', { ok: false, skipped: 'materials have no server ids' });
  const r = await rpc('craftItem', recipeId, forClass || null);
  if (r.ok && r.data?.item) r.item = itemFromNet(r.data.item);
  return r;
}
// Your store's fixtures on the server (from load_character), matched to the client's by kind and order.
export async function loadServerHouse() {
  const r = await rpc('loadCharacter');
  if (r.ok) netHouse = r.data?.house || null;
  return r;
}
export function serverFixtureFor(shop, fixtureId) {
  if (!netHouse?.fixtures) return null;
  const f = shop.fixtures.find(x => x.id === fixtureId); if (!f) return null;
  if (isOnline()) return f.netId ?? null;
  const same = shop.fixtures.filter(x => x.type === f.type), k = same.indexOf(f);
  return netHouse.fixtures.filter(x => x.kind === NET_FIX[f.type])[k]?.id ?? null;
}
export async function listItem(shop, fixtureId, slot, item, price) {
  if (!item?.netId) return note('listItem', { ok: false, skipped: 'item has no server id' });
  const fx = serverFixtureFor(shop, fixtureId);
  if (fx == null) return note('listItem', { ok: false, skipped: 'no server fixture for this shelf' });
  const r = await rpc('listItem', item.netId, fx, slot, Math.max(1, Math.round(price)));
  if (r.ok && r.data?.id != null) item.netListing = r.data.id;
  return r;
}
// NPC sales: report which server listings sold (the server caps the rate and the price).
// With no store the server refuses settle_shop (PT404): settle_properties settles your buildings instead.
export const settleShop = (listingIds, hasStore = true) => !hasStore ? settleProperties({}) : listingIds.length ? rpc('settleShop', listingIds) : note('settleShop', { ok: false, skipped: 'no server listings sold' });
export const unlistItem = listing => rpc('unlistItem', listing);
export const reprice = (listing, price) => rpc('reprice', listing, price);
export const placeFixture = (type, x, z, rot) => rpc('placeFixture', NET_FIX[type], x, z, rot * 90);
export const removeFixture = id => rpc('removeFixture', id);
export const tradeOpening = () => rpc('tradeOpening');

// Per-server position channel. When net.js is up, other players come from it; offline, a few wanderers.
// Chat rides the same per-server channel (js/ui-chat.js). Returns false when there is no channel (offline: local echo only).
const chatListeners = new Set();
// at: { x, z } where it was said (say and emotes carry about 40 m; zone and trade chat go without)
export function sendChat(text, chan = 'say', zone = null, at = null) { if (!channel || !me) return false; try { channel.send('chat', { n: me.n, m: String(text).slice(0, 200), ch: chan, a: zone, ...(at ? { x: Math.round(at.x), z: Math.round(at.z) } : {}) }); return true; } catch { return false; } }
// ---- playing together (js/social.js): groups, whispers, friends, syndicates. On the live server only.
export const canSocial = () => isOnline() && !!charId;
// { ok, data, error, status }; error is the server's own sentence, ready to show. The calls that move gold count as writes (rpc).
const GOLD_CALLS = new Set(['foundSyndicate', 'syndicateBank', 'syndicateLeave']);
export async function social(fn, ...args) {
  if (!canSocial()) return { ok: false, error: 'That needs the live server.' };
  if (GOLD_CALLS.has(fn)) { const r = await rpc(fn, ...args); return r.ok ? r : { ...r, error: String(r.error || r.skipped || '').replace(/^\d+ /, '') }; }
  try { return { ok: true, data: await net[fn](charId, ...args) }; }
  catch (e) { return { ok: false, error: e?.message || 'The server did not answer.', status: e?.status || null }; }
}
export const openMyChannel = () => (canSocial() ? net.openMyChannel(charId, me) : null);
export const openGroupChannel = id => (canSocial() ? net.openGroupChannel(id, me) : null);
// Everybody on this server right now, you left out: { id, name, cls, race, level, zone }. zone: where they last moved, if they do.
// With agents: the computer-run players of this server after them, marked agent: true.
export const players = ({ agents = true } = {}) => [...[...roster].map(([id, p]) => ({ id, name: String(p.n || 'Player').slice(0, 16), cls: Object.hasOwn(CLASSES, p.cls) ? p.cls : 'bouncer', race: p.race, level: p.lvl || 1, zone: remote.get(id)?.a || null })), ...(agents && agentSource ? agentSource() : [])];
let agentSource = null;
export function setAgentSource(fn) { agentSource = typeof fn === 'function' ? fn : null; }      // js/agents-play.js
export const isHere = id => roster.has(id) || (typeof id === 'string' && id.startsWith('agent:') && !!agentSource?.().some(p => p.id === id));
// The computer companions, there for anybody to fill a group with.
export const companions = () => FAKE;
/** Something said on this client only: an agent's line, by the way every player's comes in. */
export function hearChat(m) { for (const cb of chatListeners) { try { cb(m); } catch { } } }
export function onChat(cb) { chatListeners.add(cb); return () => chatListeners.delete(cb); }
// Who you are rides along (n, cls, race) with what you wear (l: 15 characters, encodeLook), so the others draw
// your real gear and not the default class kit. A client that never sends l is drawn as before.
// The seat on the server goes stale after net.js RULES.staleSecs (120 s) without a heartbeat, and a stale seat is
// refused everything ("join the server first": loot claims, purchases). saveCharacter only beats on a zone change,
// so two minutes in one zone used to drop the seat: beat from here too (game.js calls this once a second).
let beatAt = 0, sentAt = 0, positionTimer, lastPosition = null;
// Beat now with an outdoor position (game.js, stepping in at the Studio Flats door): the bank chest opens for a
// character the server last saw by that door (aotd.at_home), and the 30 s beat could be a street behind.
export function beatNow(p) { beatAt = 0; sendPosition(p); }
export function sendPosition(p) {
  lastPosition = p;
  sentAt = Date.now();
  if (charId && !mounted && sentAt - beatAt > 30000) {
    beatAt = sentAt;
    const shared = /^[a-z_]+$/.test(p.zone || '') && !['shop', 'visit', 'dungeon', 'duel', 'loft', 'yard'].includes(p.zone);
    tryNet('heartbeat', charId, shared ? [p.x, 0, p.z] : [null, null, null], shared ? p.zone : null);
  }
  if (channel && me) {
    try {
      if (p.hidden) { channel.sendPos({ hidden: true }); return; }
      const look = lookSource?.(), tag = tagSource?.();
      channel.sendPos({ x: p.x, y: p.ghost && Number.isFinite(p.y) ? Math.round(p.y * 100) / 100 : 0, z: p.z, f: p.face, a: p.zone, n: me.n, cls: me.cls, race: me.race,
        l: encodeLook(look) || undefined, lt: encodeTiers(look) || undefined, v: encodeLegends(look) || undefined, g: tag || undefined, ld: p.led || undefined, h: mounted || undefined, j: jumpSource?.() || undefined, w: p.chop ? 1 : undefined, gh: p.ghost ? 1 : undefined, gb: p.ghost?.zone ? [p.ghost.zone, Math.round(p.ghost.x * 100) / 100, Math.round(p.ghost.z * 100) / 100] : undefined });      // w: at work felling a tree (js/wild.js)
    } catch { }
  }
}
// ---- looks on the wire. A look is what chars.js needs of an equip map: { slot: { base, rarity } }.
// Seven armour slots, one character each for the rarity ('-' = empty), then four weapon slots, two characters each:
// rarity and weapon type. 'cc-c---umuh----' = a bouncer in three common pieces with an uncommon mace and shield.
const LOOK_ARMOR = ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet'], LOOK_WEAPON = ['main_hand', 'off_hand', 'ranged', 'instrument'];
const LOOK_RARITY = { p: 'poor', c: 'common', u: 'uncommon', r: 'rare', e: 'epic', l: 'legendary', m: 'masterwork' };
const LOOK_TYPE = { s: 'sword', m: 'mace', d: 'dagger', g: 'great_weapon', w: 'wand', t: 'staff', h: 'shield', o: 'tome', r: 'relic', b: 'bow', x: 'thrown', l: 'lute', n: 'horn', u: 'drum' };
const RARITY_CODE = Object.fromEntries(Object.entries(LOOK_RARITY).map(([k, v]) => [v, k])), TYPE_CODE = Object.fromEntries(Object.entries(LOOK_TYPE).map(([k, v]) => [v, k]));
export function encodeLook(equip) {
  if (!equip) return '';
  let s = '';
  for (const k of LOOK_ARMOR) s += equip[k] ? RARITY_CODE[equip[k].rarity] || 'c' : '-';
  for (const k of LOOK_WEAPON) { const it = equip[k], t = it && TYPE_CODE[it.weaponType || it.base]; s += t ? (RARITY_CODE[it.rarity] || 'c') + t : '--'; }
  return s;
}
// The four weapons' tiers (levels 1-5, 6-10 ...: which of its five looks a weapon shows, chars.js gearTier), one digit
// each, 0 = empty hand. It travels beside the look and not in it, so a client that has never heard of it reads the look as before.
export const encodeTiers = equip => equip ? LOOK_WEAPON.map(k => equip[k] ? Math.min(5, Math.max(1, Math.ceil((equip[k].level || 1) / 5))) : 0).join('') : '';
// null for anything that is not a look (an old client, a damaged message): the caller then draws the class kit.
export function decodeLook(s, tiers, visuals) {
  if (typeof s !== 'string' || s.length !== LOOK_ARMOR.length + 2 * LOOK_WEAPON.length) return null;
  const look = {};
  LOOK_ARMOR.forEach((k, i) => { const r = LOOK_RARITY[s[i]]; if (r) look[k] = { base: 'armor', rarity: r }; });
  LOOK_WEAPON.forEach((k, i) => { const j = LOOK_ARMOR.length + i * 2, r = LOOK_RARITY[s[j]], t = LOOK_TYPE[s[j + 1]]; if (r && t) look[k] = { base: t, rarity: r }; });
  if (typeof tiers === 'string' && /^[0-5]{4}$/.test(tiers)) LOOK_WEAPON.forEach((k, i) => { if (look[k] && +tiers[i]) look[k].level = +tiers[i] * 5; });
  // Reject unknown armour codes and half-present weapon pairs. An intentionally
  // empty outfit is still a valid look and different from an old client.
  if (encodeLook(look) !== s) return null;
  // Cosmetic extension only. Keep the fixed-width outfit readable by older clients.
  if (typeof visuals === 'string' && visuals.length <= 400) for (const id of visuals.split(',')) {
    const [art, at] = id.split(':'), where = LOOK_ART[at], held = look[where], p = where && Object.hasOwn(SIEGE_GEAR, art) && SIEGE_GEAR[art];      // siege gear: 'sg_gap_dagger:1', the look and where it is worn
    if (p) {
      if (at > 10) { if (p.slot === where.replace(/_\d$/, '')) look[where] = { base: p.base, rarity: 'epic', art }; }      // jewellery is not part of the outfit's own letters
      else if (held && (at < 4 ? p.base === held.base : p.slot === where) && /^(epic|legendary)$/.test(held.rarity)) held.art = art;
      continue;
    }
    if (!Object.hasOwn(LEGENDARIES, id)) continue;
    const { slot, base } = LEGENDARIES[id];
    if (slot === 'bag') look.legendBag = true;
    else if (slot === 'trinket') look.trinket = { base, rarity: 'legendary', legendary: id };
    else if (base && look[slot]?.base === base && look[slot].rarity === 'legendary') look[slot].legendary = id;
  }
  return look;
}
export function encodeLegends(equip) {
  if (!equip) return '';
  const ids = [];
  for (const slot of LEGEND_SLOTS) if (equip[slot]?.legendary) ids.push(equip[slot].legendary);
  LOOK_ART.forEach((slot, i) => { const art = !equip[slot]?.legendary && lookId(equip[slot]); if (art) ids.push(art + ':' + i); });
  if (equip.legendBag) ids.push('leg_bag_holding_on');
  return ids.join(',');
}
const LOOK_ART = [...LOOK_WEAPON, ...LOOK_ARMOR, 'neck', 'ring_1', 'ring_2', 'trinket'];
const LEGEND_SLOTS = [...LOOK_WEAPON, 'trinket'];
let lookSource = null, tagSource = null, jumpSource = null;
// The jump on the wire (js/jump.js): j, a number that changes with every jump, sent for a second after one. A client that
// has never heard of it reads the rest as before; nothing depends on it.
export function setJumpSource(fn) { jumpSource = typeof fn === 'function' ? fn : null; }
/** When somebody last jumped: { n, at (ms, Date.now) } or null. */
export function jumpOf(id) { const m = remote.get(id); return m?.hop ? { n: m.j, at: m.hop } : null; }
export function setTagSource(fn) { tagSource = typeof fn === 'function' ? fn : null; }      // js/social.js: () => your syndicate's tag
export function setLookSource(fn) { lookSource = typeof fn === 'function' ? fn : null; }   // main.js: () => the hero's equip map
const roster = new Map();      // character id -> presence meta ({ n, cls, race, lvl })
export function onPositions(cb) { posListeners.add(cb); return () => posListeners.delete(cb); }
const FAKE = [{ id: 'f1', name: 'Pellwyn', cls: 'mender', race: 'glimmerfae', l: 'uuruucuumur----' }, { id: 'f2', name: 'Brakk', cls: 'butcher', race: 'tuskling', l: 'rrerurrrg------' },
  { id: 'f3', name: 'Ozzle', cls: 'hexer', race: 'mosskin', l: '-cucc-cut------' },
  { id: 'f4', name: 'Hobb', cls: 'bouncer', race: 'hearthfolk', l: 'uuuuuuuumuh----' }, { id: 'f5', name: 'Skiv', cls: 'stocker', race: 'brassborn', l: 'uucuuuu------ub' }].map(f => ({ ...f, look: decodeLook(f.l) }));   // race: which hero model, look: what they wear (chars.js)
export function tickFake(dt, zone = 'town') {
  fakeTimer += dt;
  const now = Date.now();
  const real = [];
  for (const [id, m] of remote) {
    if (now - m.seen >= 10000) { remote.delete(id); continue; }
    if (!zone || (m.a ?? 'town') !== zone) continue;
    const who = roster.get(id);
    const cls = m.cls || who?.cls, race = m.race || who?.race;
    if (!Object.hasOwn(CLASSES, cls)) continue;
    real.push({ id, name: String(m.n || who?.n || 'Player').slice(0, 16), cls, race: Object.hasOwn(RACES, race) ? race : undefined,
      look: m.look || null, tag: /^[A-Za-z0-9]{2,5}$/.test(m.g) ? m.g : null, x: m.x, z: m.z, face: Number.isFinite(m.f) ? m.f : 0, zone, ride: m.h === true, led: m.ld === 'cow' || m.ld === 'sheep' ? m.ld : null, ghost: m.gh === 1, y: m.gh === 1 && Number.isFinite(m.y) ? Math.max(-5, Math.min(300, m.y)) : 0, real: true, chopping: m.chopAt ? { t: Math.min(CHOP.secs, (now - m.chopAt) / 1000), hits: CHOP.hits } : null });
  }
  const fakes = real.length ? [] : FAKE.slice(0, 3).map((f, i) => {
    const a = fakeTimer * 0.15 + i * 2.1;
    return { ...f, x: Math.cos(a) * (9 + i * 3), z: 4 + Math.sin(a * 1.3) * (6 + i), face: a + Math.PI / 2, zone: 'town' };
  });
  const list = [...real, ...fakes];
  for (const cb of posListeners) cb(list);
}
