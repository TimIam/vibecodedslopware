// The Cart Golem's basket on the server, run by tools/backend-check.mjs (section 8). Static checks on
// 20261221140000_aotd_cart.sql against js/cart.js and js/net.js, the same play against net.js's offline world,
// then (with PGlite) every migration in order and the cart played as players: moves in and out, the slot count,
// the class rule, a reload keeping the cart, a PvP kill leaving it alone, the spill and anyone looting it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Cart from '../js/cart.js';
import * as N from '../js/net.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const CART_MIGRATION = '20261221140000_aotd_cart.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkCart({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  const text = fs.readFileSync(path.join(dir, CART_MIGRATION), 'utf8');
  const code = text.replace(/--[^\n]*/g, '');
  const fns = [...code.matchAll(/create (?:or replace )?function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)]
    .map(m => ({ name: m[1], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));
  eq(fns.map(f => f.name).sort(), ['aotd.cart_slots', 'aotd.consume_defeat_confirmation', 'aotd.load_character', 'aotd.move_item', 'aotd.spill_cart'], 'cart: five functions');
  const trig = fs.readFileSync(path.join(dir, '20261220222829_aotd_defeat_confirmation.sql'), 'utf8').match(/create function aotd.consume_defeat_confirmation[\s\S]*?\$\$;/)[0];
  eq(fns.find(f => f.name === 'aotd.consume_defeat_confirmation').body.replace(/\n  if new.killer_id is null[^\n]*/, ''), trig.slice(trig.indexOf('$$') + 2, -3), 'the corpse trigger is the old one plus the cart spill');
  ok(!/create function /.test(code) && !/create table /.test(code), 'cart: create or replace only (safe to run again)');
  for (const f of fns) ok(/set search_path = ''/.test(f.head) && /security definer/.test(f.head), `${f.name} pins search_path, security definer`);
  ok(/when c\.class = 'wrangler' then 8 /.test(code) && Cart.CART_SLOTS === 8 && Cart.CART_CLASSES.join() === 'wrangler', 'cart_slots is js/cart.js (8, the Wrangler)');
  ok(/aotd\.mine\(p_character/.test(fns.find(f => f.name === 'aotd.spill_cart').body), 'spill_cart checks the caller');
  // load_character is the massive world's, with the cart: nothing else changed
  const world = fs.readFileSync(path.join(dir, '20261221090000_aotd_massive_world.sql'), 'utf8');
  const lc = s => s.match(/create or replace function aotd\.load_character\([\s\S]*?\$\$;/)[0];
  eq(lc(text).replace("'equip', 'cart')", "'equip')"), lc(world), 'load_character is the massive world\'s plus the cart');
  // a later migration may redefine them (20261221180000_aotd_starter_home.sql does, for the bank chest) only with the cart in
  const redefs = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/create or replace function aotd\.(load_character|move_item)\([\s\S]*?\$\$;/g)].map(m => m[0]);
  const later = allFiles().filter(f => f > CART_MIGRATION && redefs(f).some(d => !/'cart'/.test(d)));
  eq(later, [], 'no later migration redefines load_character or move_item without the cart');
  ok(typeof N.offlineNet({ getItem: () => null, setItem() {} }).spillCart === 'function', 'js/net.js offers spillCart');
  await offlinePlay({ ok, eq });
  if (!PGlite) return;

  // ---- real Postgres --------------------------------------------------------------------------------------
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text);     // safe to run again
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(U[0], `select aotd.join_server('pve')`)).server.id;
  await as(U[1], `select aotd.join_server('pve')`);
  const A = (await as(U[0], `select aotd.create_character($1, 'Herder', 'hearthfolk', 'wrangler')`, [srv])).character.id;
  const B = (await as(U[1], `select aotd.create_character($1, 'Bystander', 'mosskin', 'bouncer')`, [srv])).character.id;
  await as(U[0], `select aotd.heartbeat($1, 12, 0, 34, 'furrowfield')`, [A]);
  await as(U[1], `select aotd.heartbeat($1, 13, 0, 34, 'furrowfield')`, [B]);
  const def = await one(`select id from aotd.item_defs where kind = 'goods' and source not in ('forage', 'mycology') order by id limit 1`);
  const put = async (owner, slot, qty) => one(`insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot) values ('goods', $1, 'Test Goods', 'common', $2, $3, 'bag', $4) returning id`, [def, qty, owner, slot]);
  const i1 = await put(A, 20, 3), i2 = await put(A, 21, 5), b1 = await put(B, 20, 1);
  const where = async id => (await db.query('select container, slot, owner_id, corpse_id from aotd.items where id = $1', [id])).rows[0];

  eq((await as(U[0], `select aotd.move_item($1, 'bag', 20, 'cart', 0)`, [A])).moved, i1, 'pg: a bag item moves into the cart');
  eq((await as(U[0], `select aotd.move_item($1, 'bag', 21, 'cart', 7)`, [A])).moved, i2, 'pg: the eighth cart slot is there');
  eq((await as(U[0], `select aotd.move_item($1, 'cart', 7, 'cart', 8)`, [A])).ERR, 'no such slot', 'pg: there is no ninth');
  eq((await as(U[1], `select aotd.move_item($1, 'bag', 20, 'cart', 0)`, [B])).ERR, 'no such slot', 'pg: a Bouncer has no cart');
  eq((await as(U[1], `select aotd.move_item($1, 'cart', 0, 'bag', 23)`, [A])).code, 'PT403', 'pg: nobody moves someone else\'s cart');
  eq((await as(U[0], `select aotd.move_item($1, 'cart', 0, 'shelf', 0)`, [A])).code, 'PT400', 'pg: the cart moves only to bag and bank');
  const L = await as(U[0], 'select aotd.load_character($1)', [A]);
  eq(L.items.filter(i => i.container === 'cart').map(i => [i.id, i.slot]).sort(), [[i1, 0], [i2, 7]], 'pg: load_character brings the cart back (logging out keeps it)');
  eq((await as(U[0], `select aotd.move_item($1, 'cart', 7, 'bag', 22)`, [A])).moved, i2, 'pg: and items come back out');
  await as(U[0], `select aotd.move_item($1, 'bag', 22, 'cart', 3)`, [A]);
  // the golem dies
  const sp = await as(U[0], 'select aotd.spill_cart($1)', [A]);
  eq([sp.items.length, sp.killer_id, sp.victim_id], [2, null, A], 'pg: spill_cart makes a corpse of the whole cart, nobody\'s kill');
  eq([sp.pos?.[0], sp.pos?.[2], sp.zone], [12, 34, 'furrowfield'], 'pg: at the owner\'s last position');
  eq((await where(i1)).container, 'corpse', 'pg: the items are on the ground');
  eq(await as(U[0], 'select aotd.spill_cart($1)', [A]), null, 'pg: an empty cart spills nothing');
  eq((await as(U[1], 'select aotd.list_corpses($1)', [srv])).map(c => c.id), [sp.id], 'pg: everyone on the server sees it');
  const tb = await as(U[1], 'select aotd.loot_corpse($1, $2, $3)', [B, sp.id, [i1]]);
  eq([tb.taken?.length, tb.left], [1, 1], 'pg: anyone may loot it at once (no killer window)');
  eq([(await where(i1)).owner_id, (await where(i1)).container], [B, 'bag'], 'pg: into the looter\'s bag');
  const ta = await as(U[0], 'select aotd.loot_corpse($1, $2, null)', [A, sp.id]);
  eq([ta.taken?.length, ta.left, (await where(i2)).owner_id], [1, 0, A], 'pg: the owner picks up the rest');
  ok((await where(b1)).container === 'bag', 'pg: the bystander\'s own bag is untouched');
  // a PvP kill takes the bag, never the cart (the corpse rules are report_kill's)
  const kill = fs.readFileSync(path.join(dir, '20261220225312_aotd_live_duels.sql'), 'utf8');
  ok(/set container = 'corpse', slot = null, corpse_id = v_corpse\.id\s+where owner_id = v_v\.id and container = 'bag'/.test(kill) && !/cart/.test(kill), 'report_kill drops bag items only');
  await db.close();
}

async function offlinePlay({ ok, eq }) {
  const mem = new Map(); const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const net = N.offlineNet(storage);
  await net.signIn();
  const { server } = await net.joinServer('pve');
  const A = (await net.createCharacter(server.id, 'Herder', 'hearthfolk', 'wrangler')).character.id;
  const B = (await net.createCharacter(server.id, 'Bystander', 'mosskin', 'bouncer')).character.id;
  await net.heartbeat(A, [5, 0, 6], 'furrowfield');
  const W = net._world(); W.chars[A].loot_claimed_at -= 600000;
  const err = p => p.then(() => null, e => e.message);
  const cl = await net.claimLoot(A, [{ kind: 'goods', def: 'rat_tails', qty: 2 }]);
  const id = cl.items.length && Object.values(W.items).find(i => i.owner_id === A && i.container === 'bag')?.id, row = () => W.items[id];
  ok(id != null, 'offline: loot to put in the cart');
  await net.moveItem(A, 'bag', row().slot, 'cart', 2);
  eq([row().container, row().slot], ['cart', 2], 'offline: move_item into the cart');
  eq(await err(net.moveItem(A, 'cart', 2, 'cart', 8)), 'no such slot', 'offline: eight slots');
  eq((await net.loadCharacter(A)).items.filter(i => i.container === 'cart').length, 1, 'offline: load_character has the cart');
  const sp = await net.spillCart(A);
  eq([sp.items.length, sp.killer_id, row().container], [1, null, 'corpse'], 'offline: spill_cart');
  const t = await net.lootCorpse(B, sp.id);
  eq([t.taken.length, row().owner_id], [1, B], 'offline: anyone loots it');
  eq(await net.spillCart(A), null, 'offline: an empty cart spills nothing');
}
