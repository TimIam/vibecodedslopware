#!/usr/bin/env node
// node tools/multiplayer.mjs --preflight    local-only startup check (no multiplayer verdict)
// node tools/multiplayer.mjs --simulate --field    isolated 3-player field PvP, simulated Auth + Realtime
// Add --all-classes to run ten field characters on those same three guests.
// node tools/multiplayer.mjs --online --field [--url <game-page>]   THREE guests, no shop trades
// Add --disengage for a rehearsal that walks back to safety instead of finishing the fight.
// node tools/multiplayer.mjs --online       local client with a configured backend
// node tools/multiplayer.mjs --online --url https://<site>/aisle-of-the-damned/ [--json result.json]
// Default --online creates TWO anonymous users and PvP characters and trades
// both starter stacks. Shutdown removes unsold listings and leaves
// the server. Characters, transactions and kill history persist except for
// --field --stealth, which removes only its two freshly created test characters.
// For a local client only, AOTD_SUPABASE_URL + AOTD_SUPABASE_ANON_KEY can override page config.
// --session-dir <private-dir> on Windows saves DPAPI-encrypted auth for retries.
// --retain keeps it on success too. These runs still leave the server after every test.
// --recheck --session-dir <same-dir> --url <deployment> reuses the two original
// characters, verifies movement in town and field, and sells the traded stack once.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { KITS } from '../js/field-kits.js';
import { matchups, testTerrain, syncHP, use } from './field-matchups.mjs';

const { values: options } = parseArgs({ options: {
  online: { type: 'boolean' }, preflight: { type: 'boolean' }, url: { type: 'string' }, json: { type: 'string' },
  'session-dir': { type: 'string' },
  retain: { type: 'boolean' },
  stealth: { type: 'boolean' },
  recheck: { type: 'boolean' },
  simulate: { type: 'boolean' }, field: { type: 'boolean' }, disengage: { type: 'boolean' }, 'all-classes': { type: 'boolean' },
} });
if (options.simulate) {
  assert.ok(!options.url && !options.online && !options.recheck && !options['session-dir'], 'Local simulation cannot use a deployment or retained sessions');
  options.online = true;
}
if (options.recheck) {
  assert.ok(!options.online && options.url && options['session-dir'], 'Expected --recheck --session-dir <dir> --url <deployment>');
  options.online = true;
}
if (!!options.online === !!options.preflight || (options.preflight && options.url))
  throw Error('Choose --preflight (local only) or --online [--url <game-page>]. Online creates persistent test characters.');
const root = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright-core');
if (options.field) assert.ok(options.online, 'Choose --simulate or --online for field tests');
if (options.disengage) assert.ok(options.field, '--disengage requires --field');
if (options.stealth) assert.ok(options.field && !options['all-classes'] && !options['session-dir'], 'Use --field --stealth with fresh accounts');
if (options['all-classes']) assert.ok(options.field, '--all-classes requires --field');
const report = { mode: options.simulate ? 'local SQL simulation' : options.recheck ? 'deployment recheck' : options.online ? 'online' : 'local preflight', steps: [], errors: [], cleanup: [] };
const mark = (area, detail) => { report.steps.push({ area, detail }); console.log('[' + area + ']', detail); };
const sessions = options['session-dir'];
let tag = [...randomBytes(9)].map(n => String.fromCharCode(97 + n % 26)).join('');
if (sessions) {
  assert.ok(options.online && process.platform === 'win32' && process.env.AOTD_SUPABASE_URL,
    'Encrypted retries require Windows and an explicit backend URL');
  if (options.url) assert.ok(['https://vibecodedslopware.com', 'https://www.vibecodedslopware.com', 'https://vibecodedslopware.vercel.app'].includes(new URL(options.url).origin),
    'Only use retained anonymous test accounts on the game deployment');
  fs.mkdirSync(sessions, { recursive: true });
  const file = path.join(sessions, 'run.json'), endpoint = new URL(process.env.AOTD_SUPABASE_URL).origin;
  if (fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file));
    assert.ok(saved.endpoint === endpoint && /^[a-z]{9}$/.test(saved.tag), 'Wrong backend or test run');
    tag = saved.tag;
  } else {
    assert.ok(!options.recheck, 'Missing retained run');
    fs.writeFileSync(file, JSON.stringify({ endpoint, tag }), { flag: 'wx' });
  }
}
function dpapi(value, decrypt = false) {
  const script = `Add-Type -AssemblyName System.Security
    $inBytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())
    $outBytes = [Security.Cryptography.ProtectedData]::${decrypt ? 'Unprotect' : 'Protect'}($inBytes,$null,'CurrentUser')
    [Console]::Out.Write([Convert]::ToBase64String($outBytes))`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
    { input: Buffer.from(value).toString('base64'), windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0 || !r.stdout) throw Error('Windows session protection failed');
  return Buffer.from(r.stdout, 'base64');
}
const classes = options.stealth ? ['shoplifter', 'shoplifter'] : options.field ? ['butcher', 'bouncer', 'hexer'] : ['bouncer', 'hexer'];
const players = classes.map((cls, i) => ({
  spec: { name: ['Dawn', 'Dusk', 'Noon'][i] + tag, race: 'hearthfolk', cls, ruleset: 'pvp' }, price: i ? 13 : 7,
}));
let browser, server, sim;
const timeout = 30000;

async function localPage() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const name = url.pathname === '/aisle-of-the-damned/' ? '/aisle-of-the-damned/index.html' : url.pathname;
    const type = types[path.extname(name)];
    const shared = ['/site-nav.js', '/site-nav.css', '/track.js'].includes(name);
    if (!type || (!shared && !/^\/(aisle-of-the-damned\/(index\.html|js\/|css\/|assets\/)|the-endgame-is-3d\/vendor\/three\/)/.test(name))) {
      res.writeHead(404).end(); return;
    }
    const file = fs.createReadStream(path.join(root, name));
    file.once('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); });
    file.once('open', () => { res.writeHead(200, { 'content-type': type }); file.pipe(res); });
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return new URL('http://127.0.0.1:' + server.address().port + '/aisle-of-the-damned/');
}

async function open(p, url) {
  const ctx = p.ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, serviceWorkers: 'block' });
  // Keep scripted QA visits out of the site's public visit counts.
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  if (sim) {
    await sim.install(ctx, url.origin);
  } else if (options.preflight) {
    await ctx.route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  } else if (!options.url && (process.env.AOTD_SUPABASE_URL || process.env.AOTD_SUPABASE_ANON_KEY)) {
    const endpoint = new URL(process.env.AOTD_SUPABASE_URL), key = process.env.AOTD_SUPABASE_ANON_KEY;
    assert.ok(endpoint.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(endpoint.hostname), 'Expected HTTPS or local backend');
    let anon = false;
    try { anon = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role === 'anon'; } catch {}
    assert.ok(anon || key?.startsWith('sb_publishable_'), 'Expected a public anon or publishable key');
    await ctx.addInitScript(({ origin, config }) => { if (location.origin === origin) window.AOTD_SUPABASE = config; },
      { origin: url.origin, config: { url: endpoint.origin, key } });
  }
  if (sessions) {
    const file = p.session = path.join(sessions, p.spec.name + '.dpapi');
    const marker = file + '.started';
    if (options.url && (!options.field || options.recheck)) assert.ok(fs.existsSync(file), 'Missing retained test session');
    if (fs.existsSync(file)) {
      const entries = JSON.parse(dpapi(fs.readFileSync(file), true));
      p.expectedUser = JSON.parse(entries[0][1]).user.id;
      await ctx.addInitScript(({ origin, entries }) => {
        if (location.origin === origin) for (const [k, v] of entries) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
      }, { origin: url.origin, entries });
    }
    await ctx.route('**/auth/v1/signup*', route => {
      if (route.request().method() !== 'POST') return route.continue();
      if (options.recheck || fs.existsSync(marker) || fs.existsSync(file)) return route.abort();
      fs.writeFileSync(marker, '', { flag: 'wx' });
      return route.continue();
    });
    if (options.recheck) await ctx.route('**/rest/v1/rpc/create_character*', route => route.abort());
  }
  const page = p.page = await ctx.newPage();
  // Restrict every action to its designated QA opponent. The restriction
  // applies even if another player nearby changes the client's selection.
  if (options.field) await ctx.route('**/rest/v1/rpc/field_combat*', route => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      const active = !['poll', 'dismiss'].includes(body.p_action);
      const target = p.qaOpponent;
      const self = options.stealth && ['stealth','reveal'].includes(body.p_action);
      const valid = self || (options.stealth && body.p_action === 'ambush') || body.p_action === 'attack' || KITS[p.spec.cls].some(move => move.id === body.p_action);
      if (active && (!target || !players.includes(target) || !target.id || body.p_target !== (self ? null : target.id) || body.p_character !== p.id || !valid)) {
        report.errors.push('Refusing a shot outside the test group');
        return route.abort();
      }
    }
    return route.fallback();
  });
  page.on('websocket', ws => {
    ws.on('framereceived', ({ payload }) => {
      try {
        const m = JSON.parse(payload);
        if (m.event !== 'phx_reply' || m.payload?.status !== 'error' || p.socketError) return;
        p.socketError = true;
        const why = String(m.payload.response?.reason || '');
        const reason = /permission|authoriz|forbidden/i.test(why) ? 'authorization' : /token|jwt/i.test(why) ? 'session' : 'channel';
        console.log(p.spec.name, 'Realtime subscription error:', reason);
      } catch {}
    });
  });
  page.on('pageerror', e => report.errors.push(p.spec.name + ' page error: ' + e.message.split('\n')[0]));
  page.on('response', res => {
    const route = new URL(res.url()).pathname;
    if (res.status() >= 400 && /^\/(rest|auth)\/v1\//.test(route)) {
      const action = route.endsWith('/field_combat') ? ' ' + res.request().postDataJSON()?.p_action : '';
      report.errors.push(p.spec.name + ' HTTP ' + res.status() + ' ' + route + action + (p.cleaning ? ' during cleanup' : ''));
    }
    if (res.ok() && route === '/rest/v1/rpc/buy_at_price' && res.request().method() === 'POST') p.receipt = res.request().postDataJSON();
  });
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await join(p);
}

async function join(p) {
  await p.page.waitForFunction(() => window.__ad?.ready, null, { timeout });
  if (p.session) {
    const entries = await p.page.evaluate(() => Object.entries(localStorage).filter(([k]) => /^sb-.+-auth-token$/.test(k)));
    if (entries.length !== 1) throw Error('Anonymous sign-in unavailable. Stopping before further account creation.');
    if (p.expectedUser) assert.ok(JSON.parse(entries[0][1]).user.id === p.expectedUser, 'Unexpected authentication session');
    fs.writeFileSync(p.session, dpapi(JSON.stringify(entries)));
  }
  const state = await p.page.evaluate(async ({ spec, online, field }) => {
    const A = window.__ad, { G, net } = A;
    if (net.netMode() !== (online ? 'online' : 'offline')) throw Error('Unexpected backend mode: ' + net.netMode());
    const auth = await net._net().signIn();
    if (!auth?.id || !auth.is_anonymous) throw Error('Test requires a fresh anonymous account');
    await A.newChar(spec);
    if (!G.char) throw Error(document.querySelector('#join-error')?.textContent || 'Game could not join server');
    A.closeModals();
    if (net.isOnline() !== online || G.server.online !== online || !net.hasServerCharacter()) throw Error('Join fell back from requested backend');
    const state = await G.syncServer();
    if (!state.ok || state.sync.authoritative !== online) throw Error(state.error || 'No synchronized character');
    const { character: c, house } = state.data;
    if (c.name !== spec.name || c.class !== spec.cls || c.race !== spec.race || c.id !== house.owner_id ||
        G.server.id !== c.server_id || G.server.ruleset !== spec.ruleset) throw Error('Wrong character, server or store');
    if (!field && !online && G.mode !== 'town') G.enter('town');
    return { user: auth.id, id: c.id, server: c.server_id, house: house.id, gold: c.gold, sales: (house.sales || []).map(s => s.id) };
  }, { spec: p.spec, online: !!options.online, field: !!options.field });
  if (!options.field && options.online) await travel(p, state.id, 'town');
  if (p.id) {
    for (const k of ['user', 'id', 'server', 'house']) assert.ok(state[k] === p[k], 'Changed ' + k + ' on reload');
  } else {
    Object.assign(p, state);
    if (sessions) {
      const record = path.join(sessions, p.spec.name + '.character');
      if (options.recheck || fs.existsSync(record)) assert.ok(fs.readFileSync(record, 'utf8').trim() === p.id, 'Unexpected character');
      else fs.writeFileSync(record, p.id, { flag: 'wx' });
    }
    if (sessions) console.log('Test character', p.spec.name, p.id, 'anonymous user', p.user);
  }
}

// Shop fixtures use the in-game map route from the starting plaza. Wait for
// each arrival to be persisted before requesting the next leg.
async function travel(p, id, destination) {
  const route = ['furrowfield', 'millbrook_downs', 'middling_wood', 'town'];
  const from = await p.page.evaluate(() => {
    const { G } = window.__ad;
    return G.mode === 'town' ? 'town' : G.zoneId;
  });
  let index = route.indexOf(from);
  const end = route.indexOf(destination);
  assert.ok(index >= 0 && end >= 0, 'Unexpected shop test route');
  while (index !== end) {
    index += Math.sign(end - index);
    const zone = route[index];
    const result = await p.page.evaluate(to => window.__ad.G.travel(to), zone);
    assert.ok(result.ok, result.reason || 'Map travel failed');
    const deadline = Date.now()+15000;
    for (;;) {
      const arrived = await p.page.evaluate(async ({ id, zone }) => {
        const { G, net } = window.__ad;
        const { character } = await net._net().loadCharacter(id);
        return character.zone === zone && (G.mode === 'town' ? 'town' : G.zoneId) === zone;
      }, { id, zone });
      if (arrived) break;
      if (Date.now()>deadline) throw Error('No confirmed arrival in '+zone);
      await p.page.waitForTimeout(250);
    }
  }
}

// Verify both the private channel presence state and the game's own real player list.
// The offline wanderers shown in empty towns must never satisfy these checks.
async function see(p, other, moved = null) {
  await p.page.waitForFunction(({ id, name, cls, moved }) => {
    const { net, G } = window.__ad;
    const present = net._net().supabase.getChannels().some(ch => ch.presenceState()[id]?.some(m => m.c === id && m.n === name));
    const zone = G.mode === 'field' ? G.zoneId : G.mode;
    const o = G.others.find(x => x.real && x.id === id && x.name === name && x.cls === cls && x.zone === zone);
    return present && o && (!moved || Math.hypot(o.x - moved.x, o.z - moved.z) < 0.3);
  }, { id: other.id, name: other.spec.name, cls: other.spec.cls, moved }, { timeout, polling: 200 }).catch(async () => {
    const status = await p.page.evaluate(id => {
      const { net, G } = window.__ad;
      return { zone: G.mode, time: Math.round(G.time), peer: G.others.some(o => o.real && o.id === id),
        channels: net._net().supabase.getChannels().map(ch => ({ state: ch.state, present: !!ch.presenceState()[id], count: Object.keys(ch.presenceState()).length })) };
    }, other.id);
    throw Error(p.spec.name + (moved ? ' movement' : ' presence') + ' timeout ' + JSON.stringify(status));
  });
}

async function walk(p, key = 'w', distance = 1) {
  const at = () => p.page.evaluate(() => { const { x, z } = window.__ad.G.hero; return { x, z }; });
  const before = await at();
  await p.page.bringToFront();
  await p.page.keyboard.down(key);
  try {
    await p.page.waitForFunction(({ x, z, distance }) => {
      const h = window.__ad.G.hero; return Math.hypot(h.x - x, h.z - z) > distance;
    }, { ...before, distance }, { timeout: 9000 });
  } finally { await p.page.keyboard.up(key); }
  return at();
}

async function enterStore(p, house = null) {
  await p.page.bringToFront();
  await p.page.evaluate(async owner => {
    const { G } = window.__ad;
    if (G.mode === 'shop' || G.mode === 'visit') G.interact('exit');
    if (G.mode !== 'town') throw Error('Expected to enter the store from town');
    if (owner != null) await G.refreshNeighbors();
    const door = G.interactables().find(it => owner == null
      ? it.kind === 'store' : it.kind === 'house' && it.ownerId === owner);
    if (!door) throw Error('Store missing from the street');
    G.pending = { interact:door.id };
    G.moveTo = { x:door.x, z:door.z, range:1.5 };
  }, house);
  await p.page.waitForFunction(mode => window.__ad.G.mode === mode, house == null ? 'shop' : 'visit', { timeout });
}

// Each player shelves their own starter stack before either buys. Distinct prices
// make lost seller credits observable even when both players have purchased.
async function stock(p) {
  await enterStore(p);
  const offer = await p.page.evaluate(async ({ price, item }) => {
    const { G } = window.__ad;
    const bag = G.char.bag.slots, slot = bag.findIndex(x => x?.id === item && x.netId != null);
    const f = G.shop.fixtures.find(x => x.type === 'fix_shelf');
    if (slot < 0 || !f) throw Error('Missing ' + item + ' or shelf');
    const { netId, qty } = bag[slot];
    const r = await G.stock(f.id, 0, slot, price);
    if (!r?.ok) throw Error(r?.reason || 'Stock failed');
    const sync = await G.syncServer();
    const l = sync.data?.house?.listings.find(x => x.item.id === netId);
    if (!l || l.price !== price || l.item.qty !== qty || G.char.bag.slots.some(i => i?.netId === netId) ||
        !G.shop.fixtures.some(f => f.slots.some(s => s.item?.netId === netId))) throw Error('Stock missing after server refresh');
    return { listing: l.id, item: netId, qty, price };
  }, { price: p.price, item: 'slime_jelly' });
  p.offer = offer;
}

async function buy(p, seller) {
  await enterStore(p, seller.house);
  await p.page.evaluate(async ({ house, offer }) => {
    const { G } = window.__ad;
    if (G.visit?.ownerId !== house) throw Error('Unexpected store owner');
    const f = G.visit.shop.fixtures.find(x => x.slots.some(s => s.netListing === offer.listing));
    const slot = f?.slots.findIndex(s => s.netListing === offer.listing);
    if (!G.visit.remote || !f || f.slots[slot].item?.netId !== offer.item || f.slots[slot].price !== offer.price)
      throw Error('Expected remote listing missing from visit');
    const gold = G.char.gold;
    const r = await G.buy(f.id + ':' + slot);
    if (!r?.ok || !r.remote || r.item?.netId !== offer.item || r.item.qty !== offer.qty || G.char.gold !== gold - offer.price ||
        !G.char.bag.slots.some(i => i?.netId === offer.item && i.qty === offer.qty)) throw Error(r?.reason || 'Purchase did not update buyer');
  }, { house: seller.house, offer: seller.offer });
  if (options.recheck) assert.ok(p.receipt?.p_buyer === p.id && p.receipt.p_price === seller.price &&
    p.receipt.p_listing === seller.offer.listing, 'Purchase did not reach buy_at_price with the displayed price');
}

async function verifyBalance(p, bought, expectBroadcast = false) {
  const gold = p.gold + (p.offer?.price || 0) - (bought?.price || 0);
  // Before any manual refresh, the buyer's announcement should update the seller's
  // open game. Keep checking the actual saved sale even if this notification fails.
  if (expectBroadcast) {
    await p.page.waitForFunction(({ gold, price, prior }) => {
      const { G } = window.__ad;
      return G.char.gold === gold && G.shop.sales.some(s => s.by === 'player' && s.paid === price && !prior.includes(s.id)) &&
        !G.shop.fixtures.some(f => f.slots.some(s => s.item));
    }, { gold, price: p.price, prior: p.sales }, { timeout: 12000, polling: 200 }).catch(() => report.errors.push(p.spec.name + ' seller view stale until manual refresh'));
  }
  await p.page.evaluate(async ({ gold, sold, bought, prior }) => {
    const { G } = window.__ad;
    const { data, sync } = await G.syncServer();
    if (!sync?.authoritative || data.character.gold !== gold || G.char.gold !== gold)
      throw Error('Unexpected server/client gold, expected ' + gold + ', got ' + data?.character?.gold + '/' + G.char.gold);
    if (sold && (data.house.listings.length || G.shop.fixtures.some(f => f.slots.some(s => s.item)) ||
        !data.house.sales.some(s => s.kind === 'player' && s.paid === sold.price && s.qty === sold.qty && !prior.includes(s.id))))
      throw Error('Seller ledger or shelf mismatch');
    const rows = data.items.filter(it => it.container === 'bag');
    if (sold && (rows.some(it => it.id === sold.item) || G.char.bag.slots.some(it => it?.netId === sold.item)))
      throw Error('Sold stack duplicated in seller bag');
    if (bought && (!rows.some(it => it.id === bought.item && it.qty === bought.qty) ||
        !G.char.bag.slots.some(it => it?.netId === bought.item && it.qty === bought.qty)))
      throw Error('Bought stack missing after server sync');
  }, { gold, sold: p.offer, bought, prior: p.sales });
}

// All three guests start in their race's plaza. Walk out and flee with real
// keys. Attack exclusively via the HUD, with no position overrides.
async function fieldCombat(a, b, c) {
  a.qaOpponent = c.qaOpponent = b;
  b.qaOpponent = a;
  for (const key of ['user', 'id', 'house']) assert.equal(new Set(players.map(p => p[key])).size, 3);
  assert.equal(c.server, a.server);
  const snap = async (p, name) => {
    if (sim && options.json) await p.page.screenshot({ path: options.json + '.' + name + '.png' });
  };
  const clear = async p => p.page.evaluate(() => {
    const { G } = window.__ad;
    return !G.pvp?.active && !document.querySelector('#pvp-warning[data-danger="true"]') &&
      !document.querySelector('#pvp-nearby [data-attack]');
  });
  async function verifyPosition(p, safe) {
    const { zone, pos, distance, kills, deaths } = await p.page.evaluate(async id => {
      const { G, net } = window.__ad;
      const ch = (await net._net().loadCharacter(id)).character;
      return { zone: ch.zone, pos: ch.pos, kills: ch.kills, deaths: ch.deaths,
        distance: Math.hypot(ch.pos[0] - G.hero.x, ch.pos[2] - G.hero.z) };
    }, p.id);
    assert.equal(zone, 'furrowfield');
    assert.equal(Math.hypot(pos[0], pos[2]) <= 11, safe);
    assert.ok(distance < .3, 'Client and saved position disagree for ' + p.spec.name);
    return { kills, deaths };
  }
  for (const p of players) {
    assert.ok(await p.page.evaluate(() => {
      const { G } = window.__ad;
      return G.mode === 'field' && G.zoneId === 'furrowfield' && Math.hypot(G.hero.x, G.hero.z) <= 11;
    }), 'Expected protected Furrowfield spawn');
  }
  const stake = await b.page.evaluate(async id => {
    const { G, net } = window.__ad;
    const api = net._net();
    const bag = data => data.items.filter(i => i.container === 'bag');
    let data = await api.loadCharacter(id);
    const safe = data.character.protected_slots;
    const keep = bag(data).find(i => i.def === 'slime_jelly' && safe.includes(i.slot));
    if (!keep) throw Error('Missing protected starter item');
    if (!bag(data).some(i => i.def === 'thread')) await api.buySupplies(id, 'thread', 1);
    data = (await G.syncServer()).data;
    const drop = bag(data).find(i => i.def === 'thread');
    if (!drop) throw Error('Missing test thread');
    if (safe.includes(drop.slot)) {
      const free = G.char.bag.slots.findIndex((it, i) => !it && !safe.includes(i));
      if (free < 0 || !(await G.moveBag(drop.slot, free))?.ok) throw Error('Could not expose test thread');
    }
    const risk = bag((await G.syncServer()).data).filter(i => !safe.includes(i.slot));
    if (risk.length !== 1 || risk[0].id !== drop.id) throw Error('Unexpected items at risk');
    return { keep: keep.id, drop: drop.id, deaths: data.character.deaths };
  }, b.id);
  for (const p of players) p.kills = await p.page.evaluate(async id => (await window.__ad.net._net().loadCharacter(id)).character.kills, p.id);

  await Promise.all([see(a, b), see(b, a), see(c, b), see(b, c)]);
  for (const p of players) assert.ok(await clear(p), 'Combat offered inside protected plaza');
  mark('field', 'Butcher, Bouncer and Hexer share a safe Furrowfield plaza. One unlocked thread at risk');
  // Validate the authoritative speed limit on our stationary test character.
  // Do not move the local hero, apply the reply or send any attack.
  if (sim || options.recheck) {
    await verifyPosition(a, true);
    const { before, rejected, after } = await a.page.evaluate(async id => {
      const api = window.__ad.net._net();
      const position = async () => {
        const { zone, pos } = (await api.loadCharacter(id)).character;
        return { zone, x: pos[0], z: pos[2] };
      };
      const before = await position();
      const rejected = await api.fieldHeartbeat(id, 'furrowfield', 48, 4, true);
      return { before, rejected, after: await position() };
    }, a.id);
    assert.equal(rejected.ok, false);
    assert.equal(rejected.reason, 'speed');
    assert.equal(rejected.eligible, false);
    assert.deepEqual({ zone: rejected.zone, x: rejected.x, z: rejected.z }, before);
    assert.deepEqual(after, before);
    assert.ok(await clear(a), 'Rejected position activated combat');
    mark('field', 'Server rejected impossible speed, returned the safe coordinates and preserved the stored position');
  }

  // The southwest road is clear of scenery and monsters for more than 30m.
  const attackButton = p => p.page.locator('#pvp-nearby [data-attack="' + b.id + '"]');
  for (const p of players) {
    await walk(p, 'a', 12);
    await p.page.locator('#pvp-warning[data-danger="true"]').waitFor({ state: 'visible', timeout: 7000 });
    if (p === a) await snap(a, 'warning');
  }
  await Promise.all([attackButton(a).waitFor(), attackButton(c).waitFor()]);
  await b.page.waitForTimeout(1300);
  await Promise.all(players.map(p => verifyPosition(p, false)));
  mark('field', 'Warning on leaving safe plaza, all three positions match the server, nearby players attackable');
  if (options['all-classes']) await testTerrain(a, mark);

  const first = KITS[a.spec.cls][0].damage;
  const shield = KITS[b.spec.cls].find(m => m.id === 'hold_the_line');
  const basic = KITS[c.spec.cls][0].damage;
  const blockedHit = Math.round(basic * (100 - shield.power) / 100);
  if (sim) {
    await use(a, 'attack');
    await syncHP(a, b, 100 - first);
    const escaped = await walk(b, 'a', 16);
    await see(a, b, escaped);
    await Promise.all([a, b].map(p => p.page.waitForFunction(() => !window.__ad.G.pvp?.active, null, { timeout: 6000 })));
    assert.ok(!await attackButton(a).isVisible());
    mark('field', 'Running over 15m away ended the fight without a death');
    await walk(b, 'd', 16);
    await b.page.waitForTimeout(12500);  // health resets after twelve peaceful seconds
  }

  assert.equal((await use(a, 'attack')).damage, first);
  await syncHP(a, b, 100 - first);
  await see(b, a, await walk(a, 'd'));
  mark('field', 'Butcher hit for ' + first + '. Defender saw the attacker move in combat');
  await use(b, 'hold_the_line');
  const blocked = await use(c, 'attack');
  assert.equal(blocked.damage, blockedHit);
  assert.equal(blocked.blocked, basic - blockedHit);
  let hp = 100 - first - blockedHit;
  await Promise.all([syncHP(c, b, hp), syncHP(a, b, hp)]);
  await b.page.waitForFunction(ids => ids.every(id => window.__ad.G.world.ents.some(e => e.kind === 'rival' && e.peerId === id)),
    [a.id, c.id], { timeout: 4000 });
  await snap(b, 'guard');
  mark('field', 'Hold the Line blocked ' + blocked.blocked + ' damage. Both attackers see ' + hp + ' HP');
  await b.page.waitForTimeout(shield.seconds * 1000 + 100);
  for (const [p, action] of [[a, 'prime_cut'], [c, 'final_notice']]) {
    const expected = KITS[p.spec.cls].find(m => m.id === action).damage;
    assert.equal((await use(p, action)).damage, expected);
    hp -= expected;
    await Promise.all([syncHP(c, b, hp), syncHP(a, b, hp)]);
  }
  mark('field', 'Prime Cut and Final Notice landed. All three HUDs show ' + hp + ' HP remaining');
  await snap(c, 'fight');
  if (options.disengage) {
    for (const p of [b, c, a]) await walk(p, 'd', p === a ? 11 : 12);
    await b.page.waitForTimeout(1600);
    for (const p of players) {
      assert.ok(await clear(p), 'Combat persisted in the safe plaza');
      const saved = await verifyPosition(p, true);
      assert.equal(saved.kills, p.kills);
      if (p === b) assert.equal(saved.deaths, stake.deaths);
    }
    mark('field', 'All three walked back into safety without a kill');
    return;
  }
  while (hp > 0) {
    const expected = Math.min(hp, basic);
    assert.equal((await use(c, 'basic')).damage, expected);
    hp -= expected;
    if (hp > 0) await syncHP(c, b, hp);
  }
  await b.page.waitForFunction(() => window.__ad.G.mode === 'town', null, { timeout: 12000 });
  mark('field', 'Hexer landed the final blow, loser respawned in town');
  for (const p of [c, b, a]) {
    const winner = p === c, victim = p === b;
    await p.page.waitForFunction(({ stake, winner, victim }) => {
      const { G } = window.__ad;
      const bag = G.char.bag.slots;
      return !G.pvp?.active && G.mode === (victim ? 'town' : 'field') &&
        bag.some(i => i?.netId === stake.drop) === winner && bag.some(i => i?.netId === stake.keep) === victim;
    }, { stake, winner, victim }, { timeout: 12000, polling: 150 });
    await snap(p, winner ? 'winner' : victim ? 'loser' : 'assist');
    await p.page.evaluate(async ({ id, winner, victim, stake, kills }) => {
      const { character, items } = await window.__ad.net._net().loadCharacter(id);
      const owned = item => items.some(i => i.id === item && i.container === 'bag');
      if (owned(stake.drop) !== winner || owned(stake.keep) !== victim ||
          character.kills !== kills + Number(winner) || (victim && character.deaths !== stake.deaths + 1))
        throw Error('Server kill/death count, protected stack or transferred loot mismatch');
    }, { id: p.id, winner, victim, stake, kills: p.kills });
  }
  assert.ok(await clear(b), 'Combat offered in respawn town');
  mark('field', 'Exactly 1 kill and 1 death recorded. Only the final attacker received the thread, protected stack stayed with victim');
}

async function clean(p) {
  if (!p.page || p.page.isClosed()) return;
  const retain = !!(p.session && (options.retain || report.errors.length));
  const failures = await p.page.evaluate(async ({ id, house, retain }) => {
    const A = window.__ad, api = A?.net._net();
    if (!api) return [];
    A.freeze(true);
    // Freeze pauses simulation only. Stop frame-driven movement samples
    // before releasing this character's server seat.
    A.G.mode = 'title';
    const failed = [];
    if (id) try {
      const save = await api.loadCharacter(id);
      if (save.house.owner_id === id && save.house.id === house) {
        for (const l of save.house.listings) await api.unlistItem(id, l.id);
      }
    } catch { failed.push('unsold listings'); }
    if (A.net.isOnline() || id) try { await api.leaveServer(); } catch { failed.push('leave server'); }
    if (!retain) try { if ((await api.signOut())?.error) failed.push('sign out'); } catch { failed.push('sign out'); }
    return failed;
  }, { id: p.removed ? null : p.id, house: p.house, retain });
  if (p.session && !retain && !failures.length && fs.existsSync(p.session)) fs.unlinkSync(p.session);
  if (failures.length) report.errors.push(p.spec.name + ' cleanup: ' + failures.join(', '));
  else report.cleanup.push(p.spec.name);
}

async function run() {
  if (options.simulate) sim = await (await import('./multiplayer-local.mjs')).start();
  const url = options.url ? new URL(options.url) : await localPage();
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error('Expected local or HTTPS game page');
  if (url.username || url.password || (options.online && url.searchParams.has('offline'))) throw Error('Expected a public game page URL');
  url.searchParams.set('gfx', 'soft');
  url.searchParams.set('nointro', '1');
  if (options.preflight) url.searchParams.set('offline', '1');
  report.page = url.origin + url.pathname;
  const gpu = options.field || options.simulate ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...gpu,
    '--ignore-gpu-blocklist', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio'] });
  const [a, b] = players;
  for (const p of players) await open(p, url);
  assert.ok(a.id && b.id && a.id !== b.id && a.user !== b.user, 'Expected two isolated users and characters');
  if (options.preflight) {
    await walk(a);
    mark('local only', 'Two isolated offline starts and keyboard movement. Online checks NOT RUN.');
    return;
  }
  assert.ok(a.server === b.server && a.house !== b.house, 'Expected two stores on the same PvP server');
  mark('game', a.spec.name + ' and ' + b.spec.name + ' joined PvP server ' + a.server);
  await see(a, b); mark('game', 'First client sees second');
  await see(b, a); mark('game', 'Second client sees first');
  if (options.stealth) {
    a.qaOpponent = b; b.qaOpponent = a;
    return (await import('./field-stealth.mjs')).exercise(a,b,mark);
  }
  if (options['all-classes']) await matchups(players, { join, see, walk, mark, tag, options });
  if (options.field) return fieldCombat(...players);
  await see(b, a, await walk(a));
  if (options.recheck) {
    await see(a, b, await walk(b));
    mark('game', 'Mutual presence and reciprocal movement in town');
    for (const p of players) await travel(p, p.id, 'furrowfield');
    await see(a, b); await see(b, a);
    await see(b, a, await walk(a)); await see(a, b, await walk(b));
    mark('game', 'Mutual presence and reciprocal movement in Furrowfield');
    for (const p of players) await travel(p, p.id, 'town');
    a.price = 4;
    await stock(a); await buy(b, a);
    await verifyBalance(a, null, true); await verifyBalance(b, a.offer);
    mark('game', 'Stack sold at the displayed 4g via buy_at_price, item, ledger and both balances verified');
    for (const p of players) {
      await p.page.evaluate(() => window.__ad.G.save());
      await p.page.reload({ waitUntil: 'domcontentloaded' });
      await join(p);
      await verifyBalance(p, p === b ? a.offer : null);
    }
    mark('game', 'Same characters, traded item and exact balances after reload');
    return;
  }
  mark('game', 'Mutual presence and real player movement in town');
  await stock(a); await stock(b);
  await buy(b, a);
  await verifyBalance(a, null, true);
  await buy(a, b);
  for (const [p, other] of [[a, b], [b, a]]) {
    await verifyBalance(p, other.offer, p === b);
    await p.page.evaluate(() => window.__ad.G.save());
  }
  mark('game', 'Both purchases, buyer bags, seller credits, ledgers and empty shelves after sync');
  for (const [p, other] of [[a, b], [b, a]]) {
    await p.page.reload({ waitUntil: 'domcontentloaded' });
    await join(p);
    await verifyBalance(p, other.offer);
  }
  mark('game', 'Same characters, items and balances after reload');
}
try { await run(); }
catch (e) {
  report.errors.push(String(e.message || e).split('\n').slice(0, 2).join(' '));
  if (sim && options.json) await Promise.all(players.map(p => p.page?.screenshot({ path: options.json + '.' + p.spec.name + '.error.png', timeout: 3000 }).catch(() => {})));
}
finally {
  if (options.stealth) {
    const { removeTestCharacter } = await import('./field-stealth.mjs');
    for (const p of players) p.cleaning = true;
    await Promise.all(players.filter(p => p.id).map(p => removeTestCharacter(p, options.simulate)
      .catch(e => report.errors.push('Test character cleanup failed: ' + e.message))));
  }
  for (const p of players) {
    try { await clean(p); } catch { report.errors.push(p.spec.name + ' could not clean up'); }
    await p.ctx?.close().catch(() => {});
  }
  await browser?.close();
  await sim?.close();
  server?.close();
}
report.ok = !report.errors.length;
if (options.json) fs.writeFileSync(options.json, JSON.stringify(report, null, 2) + '\n');
for (const error of report.errors) console.error(error);
console.log(report.mode + (report.ok ? ' passed' : ' failed') + ', sessions closed: ' + report.cleanup.length);
process.exitCode = report.ok ? 0 : 1;
