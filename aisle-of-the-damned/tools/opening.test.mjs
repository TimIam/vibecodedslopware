// The first sale (js/opening.js): every class and people plays it through offline, its edges, and, with PGlite
// (AOTD_PGLITE), the server's half: the same weapon for the same character, once, and nobody else's. No browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createGame, shopToWorld } from '../js/game.js';
import * as D from '../js/data.js';
import * as I from '../js/items.js';
import * as Shop from '../js/shop.js';
import * as Net from '../js/online.js';
import { LOCALS, STAT, weaponName } from '../js/opening.js';

const RACES = Object.keys(LOCALS), CLASSES = Object.keys(STAT);
const born = async (race, cls, opening = true) => { const G = createGame({ seed: 5 }); await G.start({ name: 'Newby', race, cls, ruleset: 'pve', opening }); return G; };
const run = (G, s, until) => { for (let t = 0; t < s; t += 0.05) { if (until()) return true; G.step(0.05); } return until(); };
const toTill = G => { const [x, z] = Shop.accessCell(G.shop, Shop.checkouts(G.shop)[0]); [G.hero.x, G.hero.z] = shopToWorld(x + 0.5, z + 0.5); };

test('the stat is the one the class wants most', () => {
  assert.deepEqual(CLASSES.slice().sort(), I.CLASS_IDS.slice().sort());
  for (const c of CLASSES) assert.ok(I.CLASS_GEAR[c].primary.includes(STAT[c]), c);
  for (const r of RACES) assert.ok(D.GOODS[LOCALS[r].good], r);
});
test('all fifty new characters: look at the shelf, open up, serve, trade, step outside', async () => {
  for (const race of RACES) for (const cls of CLASSES) {
    const G = await born(race, cls), O = G.opening, who = race + ' ' + cls;
    assert.equal(G.mode, 'shop', who); assert.equal(O.stage, 'shelf', who); assert.equal(O.armed(), false); assert.equal(G.popup, null, who);
    G.step(0.05); const f = G.shop.fixtures.find(f => D.FIXTURES[f.type].slots); assert.equal(f.slots[0].item.id, LOCALS[race].good, who);
    assert.equal(G.unstock(f.id, 0), null); G.setPrice(f.id, 0, 33); assert.equal(f.slots[0].price, 33);
    O.saw('shelf'); assert.equal(O.stage, 'open'); G.setOpen(true);
    assert.ok(run(G, 30, () => O.stage === 'till'), who + ' customer reaches the till, stage ' + O.stage); G.step(0.05);
    toTill(G); assert.ok(run(G, 15, () => O.stage === 'trade'), who + ' trade, stage ' + O.stage);
    const base = G.char.equip.main_hand.base, gold = G.char.gold; assert.equal(await O.trade(), true);
    const w = G.char.equip.main_hand; assert.equal(w.name, weaponName(race, base)); assert.deepEqual(w.stats, { [STAT[cls]]: 1 }); assert.equal(G.char.gold, gold); assert.equal(O.armed(), true);
    assert.ok(run(G, 20, () => O.stage === 'leave'), who + ' leaves'); assert.equal(G.shop.customers.length, 0); assert.equal(G.shop.open, false); assert.ok(!f.slots[0].item);
    G.enter('field', G.returnTo ? { zone: G.returnTo.zone, at: G.returnTo.at } : {}); G.step(0.05); assert.equal(G.popup?.kind, 'story', who); assert.equal(O.stage, null); assert.equal(await O.trade(), false);
  }
});
test('skipping, walking out half way, and starting without it', async () => {
  const G = await born('mosskin', 'shoplifter'); G.step(0.05); assert.equal(await G.opening.trade(), true); assert.deepEqual(G.char.equip.main_hand.stats, { agi: 1 }); assert.equal(G.opening.stage, 'leave');
  const H = await born('tuskling', 'hexer'); H.step(0.05); H.enter('field', { zone: H.returnTo.zone, at: H.returnTo.at }); H.step(0.05); assert.equal(H.opening.stage, 'shelf', 'they wait'); H.enter('shop'); H.step(0.05); assert.ok(H.shop.fixtures.some(f => f.slots?.[0]?.item?.opening)); assert.equal(await H.opening.trade(), true);
  const P = await born('brassborn', 'mender', false); assert.equal(P.mode, 'field'); assert.equal(P.opening.stage, null); assert.equal(P.popup?.kind, 'story'); assert.equal(P.opening.armed(), true);
});
test('the server gives the same weapon, once, to its owner', { skip: !process.env.AOTD_PGLITE }, async () => {
  let m = process.env.AOTD_PGLITE; if (fs.statSync(m).isDirectory()) m = path.join(m, 'dist', 'index.js');
  const { PGlite } = await import(pathToFileURL(m)); const db = new PGlite(), dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const as = async (u, q, p = []) => { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  let n = 0, last = null;
  for (const race of RACES) for (const cls of CLASSES) {
    const u = `a1111111-1111-1111-1111-${String(++n).padStart(12, '0')}`; await db.query('insert into auth.users values ($1)', [u]);
    const srv = (await as(u, `select aotd.join_server('pve')`)).server.id, c = await as(u, `select aotd.create_character($1, $2, $3, $4)`, [srv, 'Newby' + String.fromCharCode(65 + n / 26, 97 + n % 26), race, cls]), id = c.character?.id;
    assert.ok(id, JSON.stringify(c)); if (last) assert.equal((await as(u, 'select aotd.trade_opening($1)', [last])).code, 'PT403');
    const r = await as(u, 'select aotd.trade_opening($1)', [id]); assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.item.name, weaponName(race, r.item.base)); assert.deepEqual(r.item.stats, { [STAT[cls]]: 1 }); assert.equal(r.item.gear_slot, 'main_hand');
    assert.equal((await as(u, 'select aotd.trade_opening($1)', [id])).code, 'PT409'); last = id;
  }
  assert.equal(await one(`select has_function_privilege('anon', 'aotd.trade_opening(uuid)', 'execute')`), false);
});
test('signed in: the scene survives a word from the server, the trade is the server\'s, and it does not come twice', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) } });
  t.after(() => { Net.closeChannel(); if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage; });
  await Net.init(); const n = Net._net(); n.mode = 'online';
  const hero = { name: 'Fern', race: 'tuskling', cls: 'hexer', ruleset: 'pve', opening: true };
  const G = createGame({ seed: 7 }); await G.start(hero); const O = G.opening;
  assert.equal(O.stage, 'shelf', JSON.stringify([G.mode, G.char.equip.main_hand?.name, G.store?.id])); G.step(0.05);
  await G.syncServer(); G.step(0.05); assert.equal(G.shop.fixtures.find(f => f.slots?.length).slots[0].item?.id, LOCALS.tuskling.good, 'still on the shelf');
  O.saw('shelf'); G.setOpen(true); assert.ok(run(G, 10, () => O.stage === 'look')); await G.syncServer();
  assert.ok(run(G, 30, () => O.stage === 'till'), O.stage); toTill(G); assert.ok(run(G, 15, () => O.stage === 'trade'), O.stage);
  assert.equal(await O.trade(), true); const w = G.char.equip.main_hand; assert.equal(w.name, weaponName('tuskling', w.base)); assert.equal(w.stats.int, 1);
  const again = createGame({ seed: 8 }); await again.start(hero); assert.equal(again.opening.stage, null, 'closed the page before the door: the trade is done'); assert.equal(again.char.equip.main_hand.name, w.name);
});
