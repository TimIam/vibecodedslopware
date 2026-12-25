#!/usr/bin/env node
// node tools/multiplayer.mjs --preflight    local-only startup check (no multiplayer verdict)
// node tools/multiplayer.mjs --online       local client with a configured backend
// node tools/multiplayer.mjs --online --url https://<site>/aisle-of-the-damned/ [--json result.json]
// --online creates TWO anonymous users and PvP characters, trades both starter stacks, then
// exercises corpse RPCs between those characters. Shutdown removes unsold listings and leaves
// the server. Characters, transactions and kill history persist (no public delete API).
// For a local client only, AOTD_SUPABASE_URL + AOTD_SUPABASE_ANON_KEY can override page config.
// --session-dir <private-dir> on Windows saves DPAPI-encrypted auth for retries.
// --retain keeps it on success too. These runs still leave the server after every test.
// --recheck --session-dir <same-dir> --url <deployment> reuses the two original
// characters, verifies movement in town and field, and sells the captured thread once.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

const { values: options } = parseArgs({ options: {
  online: { type: 'boolean' }, preflight: { type: 'boolean' }, url: { type: 'string' }, json: { type: 'string' },
  'session-dir': { type: 'string' },
  retain: { type: 'boolean' },
  recheck: { type: 'boolean' },
} });
if (options.recheck) {
  assert.ok(!options.online && options.url && options['session-dir'], 'Expected --recheck --session-dir <dir> --url <deployment>');
  options.online = true;
}
if (!!options.online === !!options.preflight || (options.preflight && options.url))
  throw Error('Choose --preflight (local only) or --online [--url <game-page>]. Online creates persistent test characters.');
const root = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright-core');
const report = { mode: options.recheck ? 'deployment recheck' : options.online ? 'online' : 'local preflight', steps: [], errors: [], cleanup: [] };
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
const players = ['Dawn', 'Dusk'].map((name, i) => ({
  spec: { name: name + tag, race: 'hearthfolk', cls: i ? 'hexer' : 'bouncer', ruleset: 'pvp' }, price: i ? 13 : 7,
}));
let browser, server;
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
  if (options.preflight) {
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
    if (options.url) assert.ok(fs.existsSync(file), 'Missing retained test session');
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
    if (res.status() >= 400 && /^\/(rest|auth)\/v1\//.test(route)) report.errors.push(p.spec.name + ' HTTP ' + res.status() + ' ' + route);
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
  const state = await p.page.evaluate(async ({ spec, online }) => {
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
    if (G.mode !== 'town') G.enter('town');
    return { user: auth.id, id: c.id, server: c.server_id, house: house.id, gold: c.gold, sales: (house.sales || []).map(s => s.id) };
  }, { spec: p.spec, online: !!options.online });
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

async function walk(p) {
  const at = () => p.page.evaluate(() => { const { x, z } = window.__ad.G.hero; return { x, z }; });
  const before = await at();
  await p.page.bringToFront();
  await p.page.keyboard.down('w');
  try {
    await p.page.waitForFunction(({ x, z }) => {
      const h = window.__ad.G.hero; return Math.hypot(h.x - x, h.z - z) > 1;
    }, before, { timeout: 5000 });
  } finally { await p.page.keyboard.up('w'); }
  return at();
}

// Each player shelves their own starter stack before either buys. Distinct prices
// make lost seller credits observable even when both players have purchased.
async function stock(p) {
  const offer = await p.page.evaluate(async ({ price, item }) => {
    const { G } = window.__ad;
    G.enter('shop');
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
  }, { price: p.price, item: options.recheck ? 'thread' : 'slime_jelly' });
  p.offer = offer;
}

async function buy(p, seller) {
  await p.page.evaluate(async ({ house, offer }) => {
    const { G } = window.__ad;
    G.enter('town');
    await G.refreshNeighbors();
    const n = G.neighbors.find(x => x.remote && x.ownerId === house);
    if (!n) throw Error('Test store missing from neighbors');
    G.enter('visit', { ownerId: n.ownerId });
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

// The duel post fights a local bot. This section tests only authorized server
// operations for the two new characters. It does not simulate player combat.
async function corpse(killer, victim) {
  for (const p of [killer, victim]) await p.page.evaluate(async id => {
    const { G, net } = window.__ad;
    G.enter('field', { zone: 'furrowfield' });
    await net._net().heartbeat(id, [G.hero.x, 0, G.hero.z], G.zoneId);
  }, p.id);
  const drop = await victim.page.evaluate(async ({ id, killerId, keep }) => {
    const { G, net } = window.__ad;
    await net._net().buySupplies(id, 'thread', 1);
    const { data } = await G.syncServer();
    const thread = data.items.find(i => i.def === 'thread' && i.container === 'bag');
    const safe = data.character.protected_slots;
    if (!thread || !data.items.some(i => i.id === keep && safe.includes(i.slot))) throw Error('Protected stack or thread missing');
    const to = G.char.bag.slots.findIndex((it, i) => !it && !safe.includes(i));
    if (to < 0 || !(await G.moveBag(thread.slot, to))?.ok) throw Error('Could not move thread to unprotected slot');
    const rows = (await G.syncServer()).data.items.filter(i => i.container === 'bag' && !safe.includes(i.slot));
    if (rows.length !== 1 || rows[0].id !== thread.id) throw Error('Unexpected items at risk, stopping before PvP');
    await net._net().confirmDefeat(id, killerId);
    return thread.id;
  }, { id: victim.id, killerId: killer.id, keep: killer.offer.item });
  await killer.page.evaluate(async ({ id, victimId, drop }) => {
    const { G, net } = window.__ad;
    const api = net._net(), body = await api.reportKill(id, victimId);
    if (body.killer_id !== id || body.victim_id !== victimId || body.items?.length !== 1 || body.items[0].id !== drop)
      throw Error('Wrong PvP corpse or protected item dropped');
    const loot = await api.lootCorpse(id, body.id, [drop]);
    if (loot.taken?.[0]?.id !== drop || loot.left !== 0) throw Error('Corpse pickup failed');
    await G.syncServer();
    if (!G.char.bag.slots.some(i => i?.netId === drop)) throw Error('Loot missing from killer');
  }, { id: killer.id, victimId: victim.id, drop });
  await victim.page.evaluate(async ({ drop, keep }) => {
    const { G } = window.__ad;
    await G.syncServer();
    if (G.char.bag.slots.some(i => i?.netId === drop) || !G.char.bag.slots.some(i => i?.netId === keep))
      throw Error('Victim lost protected stack or retained corpse loot');
  }, { drop, keep: killer.offer.item });
}

async function clean(p) {
  if (!p.page || p.page.isClosed()) return;
  const retain = !!(p.session && (options.retain || report.errors.length));
  const failures = await p.page.evaluate(async ({ id, house, retain }) => {
    const A = window.__ad, api = A?.net._net();
    if (!api) return [];
    A.freeze(true);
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
  }, { id: p.id, house: p.house, retain });
  if (p.session && !retain && !failures.length && fs.existsSync(p.session)) fs.unlinkSync(p.session);
  if (failures.length) report.errors.push(p.spec.name + ' cleanup: ' + failures.join(', '));
  else report.cleanup.push(p.spec.name);
}

async function run() {
  const url = options.url ? new URL(options.url) : await localPage();
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error('Expected local or HTTPS game page');
  if (url.username || url.password || (options.online && url.searchParams.has('offline'))) throw Error('Expected a public game page URL');
  url.searchParams.set('gfx', 'soft');
  url.searchParams.set('nointro', '1');
  if (options.preflight) url.searchParams.set('offline', '1');
  report.page = url.origin + url.pathname;
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling',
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
  await see(b, a, await walk(a));
  if (options.recheck) {
    await see(a, b, await walk(b));
    mark('game', 'Mutual presence and reciprocal movement in town');
    for (const p of players) await p.page.evaluate(() => { window.__ad.G.enter('field', { zone: 'furrowfield' }); });
    await see(a, b); await see(b, a);
    await see(b, a, await walk(a)); await see(a, b, await walk(b));
    mark('game', 'Mutual presence and reciprocal movement in Furrowfield');
    a.price = 4;
    await stock(a); await buy(b, a);
    await verifyBalance(a, null, true); await verifyBalance(b, a.offer);
    mark('game', 'One thread sold at the displayed 4g via buy_at_price, item, ledger and both balances verified');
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
  await corpse(a, b);
  mark('backend RPC only', 'Victim confirmed defeat in Furrowfield, protected stack retained, unprotected thread transferred by item ID');
}
try { await run(); }
catch (e) { report.errors.push(String(e.message || e).split('\n').slice(0, 2).join(' ')); }
finally {
  for (const p of players) {
    try { await clean(p); } catch { report.errors.push(p.spec.name + ' could not clean up'); }
    await p.ctx?.close().catch(() => {});
  }
  await browser?.close();
  server?.close();
}
report.ok = !report.errors.length;
if (options.json) fs.writeFileSync(options.json, JSON.stringify(report, null, 2) + '\n');
for (const error of report.errors) console.error(error);
console.log(report.mode + (report.ok ? ' passed' : ' failed') + ', sessions closed: ' + report.cleanup.length);
process.exitCode = report.ok ? 0 : 1;
