// Mycology checks, run by tools/backend-check.mjs (section 7). Static checks on 20261221130000_aotd_mycology.sql
// against js/items.js and js/net.js, then (with PGlite) every migration in order and the mycology RPCs played as
// players: pick, the secret staying secret, listing, a mycologist's eye on someone else's shelf, buying,
// identifying for skill, stacking, the guard against minting mushrooms any other way.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as I from '../js/items.js';
import * as N from '../js/net.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const MYCOLOGY_MIGRATION = '20261221130000_aotd_mycology.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
const RPCS = ['learn_profession', 'pick_mushroom', 'identify_mushroom', 'inspect_mushroom'];

export async function checkMycology({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  const text = fs.readFileSync(path.join(dir, MYCOLOGY_MIGRATION), 'utf8');
  const code = text.replace(/--[^\n]*/g, '');
  const fns = [...code.matchAll(/create (?:or replace )?function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)]
    .map(m => ({ name: m[1], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));
  ok(fns.length >= 7, `mycology: ${fns.length} functions`);
  ok(!/create function /.test(code) && !/create table aotd\./.test(code), 'mycology: create or replace / if not exists only (safe to run again)');
  for (const f of fns) ok(/set search_path = ''/.test(f.head) && /security definer/.test(f.head), `${f.name} pins search_path, security definer`);
  for (const r of RPCS) ok(/aotd\.mine\(p_character/.test(fns.find(f => f.name === 'aotd.' + r)?.body || ''), `${r} checks the caller`);
  const grants = [...code.matchAll(/grant execute on function([^;]*?)to authenticated/g)].map(m => [...m[1].matchAll(/aotd\.(\w+)\(/g)].map(x => x[1])).flat();
  eq(grants.sort(), [...RPCS].sort(), 'mycology grants players exactly learn_profession and the three mushroom RPCs');
  ok(/revoke all on function aotd\.mushroom_guard\(\), aotd\.identify_skill\(text\), aotd\.roll_mushroom\(int\),[\s\S]*?from public, anon, authenticated;/.test(code), 'mycology takes PUBLIC execute back from every function it makes');
  for (const t of ['aotd.mushroom_secrets', 'aotd.mycology_picks'])
    ok(code.includes(`alter table ${t} enable row level security;`) && new RegExp(`revoke all on [^;]*${t.replace('.', '\\.')}[ ,;]`).test(code), `${t} has RLS and no grants`);
  ok(!/create policy/.test(code) && !/grant (select|insert|update|delete|all)/.test(code), 'mycology adds no policy and no table grant: nobody reads the secrets');
  // the secrets are touched only where they must be
  const touch = fns.filter(f => /mushroom_secrets/.test(f.body)).map(f => f.name).sort();
  eq(touch, ['aotd.identify_mushroom', 'aotd.inspect_mushroom', 'aotd.pick_mushroom'], 'only pick, identify and inspect touch the secrets');
  // buying back a sold mushroom puts its secret back: tools/backend-buyback.mjs checks that nothing tells it
  const others = allFiles().filter(f => f !== MYCOLOGY_MIGRATION && f !== '20261225120000_aotd_buy_back.sql').some(f => /mushroom_secrets/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  ok(!others, 'no other migration but buying back knows the secrets table');
  // the rows are items.js
  const rows = [...text.matchAll(/^\s*\('([a-z_]+)', '((?:[^']|'')+)', 'material', (\d+), (\d+), '(\w+)', '(\w+)', (\d+)\)/gm)]
    .map(m => [m[1], m[2].replace(/''/g, "'"), +m[3], +m[4], m[5], m[6], +m[7]]);
  const want = [I.UNIDENTIFIED, ...I.MUSHROOMS].map(id => { const m = I.MATERIALS[id]; return [id, m.name, m.fair, m.tier, m.source, m.use, N.maxQtyOf('material', id)]; });
  eq(rows, want, 'item_defs: the 26 mushroom rows are js/items.js MATERIALS (unidentified never stacks)');
  ok(Object.values(I.MATERIALS).filter(m => ['forage', 'mycology'].includes(m.source)).length === 26, 'items.js has exactly those mushrooms');
  const cfg = k => JSON.parse(text.match(new RegExp(`\\('${k}', '([^']*)'::jsonb\\)`))?.[1] ?? 'null');
  eq(cfg('myco_weights'), Object.fromEntries(I.MYCO_CLASS_IDS.map(c => [c, I.MYCO_CLASSES[c].w])), 'config myco_weights is items.js MYCO_CLASSES');
  eq(cfg('myco_rare_extra'), I.MYCO_CLASSES.rare.extra, 'config myco_rare_extra is items.js MYCO_CLASSES.rare.extra');
  eq(cfg('myco_pick_secs'), N.RULES.mycoPickSecs, 'config myco_pick_secs is js/net.js RULES.mycoPickSecs');
  ok(/'mycology'\)\);/.test(code) && /'salvaging', 'mycology'\) then/.test(code), 'the professions check and learn_profession take mycology');
  ok(I.SECONDARY.includes('mycology') && I.PROFESSIONS.mycology.kind === 'secondary', 'items.js: mycology is a secondary profession');
  const off = N.offlineNet();
  ok(['pickMushroom', 'identifyMushroom', 'inspectMushroom'].every(k => typeof off[k] === 'function'), 'js/net.js offers the three calls (online and offline)');
  await offlinePlay({ ok, eq });
  if (!PGlite) return;

  // ---- real Postgres --------------------------------------------------------------------------------------
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text);     // safe to run again
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222', 'c3333333-3333-3333-3333-333333333333'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(U[0], `select aotd.join_server('pve')`)).server.id;
  for (const u of U.slice(1)) await as(u, `select aotd.join_server('pve')`);
  const mk = async (u, name, race) => (await as(u, `select aotd.create_character($1, $2, $3, 'bouncer')`, [srv, name, race])).character.id;
  const A = await mk(U[0], 'Picker', 'hearthfolk'), B = await mk(U[1], 'Myco', 'mosskin'), C = await mk(U[2], 'Nosy', 'tuskling');
  for (const [u, c] of [[U[0], A], [U[1], B], [U[2], C]]) await as(u, `select aotd.heartbeat($1, 0, 0, 0, 'furrowfield')`, [c]);
  const unthrottle = c => db.query('update aotd.mycology_picks set picked_at = now() - interval \'1 minute\' where character_id = $1', [c]);
  const secretOf = async id => one('select def_id from aotd.mushroom_secrets where item_id = $1', [id]);

  // nobody mints a mushroom through claim_loot (with a full drop budget, so only the mushroom rule can refuse)
  await db.query(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes' where id = $1`, [A]);
  const cl = await as(U[0], `select aotd.claim_loot($1, $2::jsonb)`, [A, JSON.stringify([{ kind: 'material', id: I.UNIDENTIFIED, qty: 1 }, { kind: 'material', id: 'myco_golden_chanterelle', qty: 1 }])]);
  eq([cl.items?.length, cl.refused?.length], [0, 2], 'pg: claim_loot refuses mushrooms, unknown or known');
  ok(cl.refused?.every(r => /picked/.test(r.why)), 'pg: ... because mushrooms are picked: ' + JSON.stringify(cl.refused?.map(r => r.why)));

  // anyone picks
  const p1 = await as(U[0], 'select aotd.pick_mushroom($1, 1)', [A]);
  eq([p1.item?.def, p1.item?.name, p1.item?.qty, p1.item?.fair, p1.item?.container], [I.UNIDENTIFIED, 'Unidentified Mushroom', 1, I.UNIDENTIFIED_FAIR, 'bag'], 'pg: anyone picks an Unidentified Mushroom at the flat price, no profession needed');
  eq((await as(U[0], 'select aotd.pick_mushroom($1, 1)', [A])).code, 'PT429', 'pg: one pick per myco_pick_secs');
  const picked = [p1.item.id];
  for (let k = 0; k < 4; k++) { await unthrottle(A); picked.push((await as(U[0], 'select aotd.pick_mushroom($1, 5)', [A])).item.id); }
  ok(new Set(picked).size === 5, 'pg: five picks, five rows: they never stack');
  for (const id of picked.slice(1)) ok(I.MATERIALS[await secretOf(id)].tier <= I.tierOf(1) + 1, 'pg: a level 1 picker in a tier 5 zone gets at most tier 2 kinds');
  const L = await as(U[0], 'select aotd.load_character($1)', [A]);
  ok(!JSON.stringify(L).includes('myco_'), 'pg: load_character shows nothing of what they are');
  ok(L.items.filter(i => i.def === I.UNIDENTIFIED).length === 5 && L.items.filter(i => i.def === I.UNIDENTIFIED).every(i => i.fair === I.UNIDENTIFIED_FAIR), 'pg: five identical rows, one flat price');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[0]]);
  await db.exec('set role authenticated');
  await db.query('select * from aotd.mushroom_secrets').then(() => ok(false, 'pg: a player read the secrets'), () => ok(true, ''));
  await db.query('select * from aotd.mycology_picks').then(() => ok(false, 'pg: a player read the pick times'), () => ok(true, ''));
  await db.exec('reset role');
  eq((await as(U[0], 'select aotd.inspect_mushroom($1, $2)', [A, picked[0]])).ERR, 'learn mycology first', 'pg: a non-mycologist\'s eye sees nothing');
  eq((await as(U[0], 'select aotd.identify_mushroom($1, $2)', [A, picked[0]])).ERR, 'learn mycology first', 'pg: nor can they identify');

  // the guard
  await db.query('update aotd.items set qty = 3 where id = $1', [picked[0]]).then(() => ok(false, 'pg: an unknown mushroom stacked up'), e => ok(/picked/.test(e.message), 'pg: the guard stops a mushroom stack growing outside the RPCs'));
  await db.query(`update aotd.items set def_id = 'myco_golden_chanterelle' where id = $1`, [picked[0]]).then(() => ok(false, 'pg: an unknown mushroom changed kind'), e => ok(/picked/.test(e.message), 'pg: and a row turning into a mushroom'));

  // a store with a mushroom on the shelf
  await db.query('update aotd.characters set gold = 1000000 where id = any($1)', [[A, B, C]]);
  const props = (await as(U[0], `select aotd.list_properties($1, 'brindlemarket')`, [srv])).properties;
  const stall = props.filter(p => p.tier === 'stall' && p.for_rent).sort((a, b) => a.rent - b.rent)[0];
  const rent = await as(U[0], 'select aotd.rent_property($1, $2, $3)', [A, stall.id, stall.rent]);
  ok(rent.store?.fixtures?.length, 'pg: the picker opens a store: ' + (rent.ERR || ''));
  const shelf = rent.store.fixtures.find(f => f.kind === 'shelf').id;
  const [m1, m2, m3] = picked;
  await db.query(`update aotd.mushroom_secrets set def_id = 'myco_blue_ribbon_truffle' where item_id = $1`, [m1]);   // a tier 2 rare: needs 85
  await db.query(`update aotd.mushroom_secrets set def_id = 'myco_thicket_oyster' where item_id = any($1)`, [[m2, m3]]);   // tier 2 food: 60
  const li = await as(U[0], 'select aotd.list_item($1, $2, $3, 0, 40)', [A, m1, shelf]);
  ok(li.id, 'pg: an unknown mushroom goes on a shelf like anything else: ' + (li.ERR || ''));
  const shop = await as(U[1], 'select aotd.list_shop($1)', [rent.store.id]);
  ok(shop.listings?.length === 1 && !JSON.stringify(shop).includes('myco_'), 'pg: list_shop shows an Unidentified Mushroom and nothing more');
  // a mycologist's eye
  eq((await as(U[1], `select aotd.learn_profession($1, 'mycology')`, [B])).professions?.find(p => p.prof === 'mycology')?.skill, 0, 'pg: mycology is learned at 0');
  eq(Object.entries(await as(U[1], 'select aotd.inspect_mushroom($1, $2)', [B, m1])).sort(), [['known', false], ['req', 85]], 'pg: a new mycologist reads only how much skill this one needs');
  await db.query(`update aotd.professions set skill = 100 where character_id = $1 and prof = 'mycology'`, [B]);
  const eye = await as(U[1], 'select aotd.inspect_mushroom($1, $2)', [B, m1]);
  eq([eye.known, eye.def, eye.name, eye.fair, eye.req], [true, 'myco_blue_ribbon_truffle', 'Blue-Ribbon Truffle', I.MATERIALS.myco_blue_ribbon_truffle.fair, I.identifySkill('myco_blue_ribbon_truffle')], 'pg: a mycologist reads someone else\'s listing');
  eq((await as(U[1], 'select aotd.inspect_mushroom($1, $2)', [B, m2])).ERR, 'you cannot see that item', 'pg: but not what sits in someone\'s bag');
  eq((await as(U[2], 'select aotd.inspect_mushroom($1, $2)', [C, m1])).ERR, 'learn mycology first', 'pg: a shopper without Mycology sees a gamble');
  // buy it, identify it
  const bought = await as(U[1], 'select aotd.buy_from_shop($1, $2)', [B, li.id]);
  ok(bought.item?.id === m1 && bought.item.def === I.UNIDENTIFIED, 'pg: bought; the row moves, still unidentified');
  eq(await secretOf(m1), 'myco_blue_ribbon_truffle', 'pg: the secret goes with the row');
  await db.query(`update aotd.professions set skill = $2 where character_id = $1 and prof = 'mycology'`, [B, I.identifySkill('myco_blue_ribbon_truffle')]);   // at the requirement a skill-up is certain
  const skill0 = Number(await one(`select skill from aotd.professions where character_id = $1 and prof = 'mycology'`, [B]));
  const idn = await as(U[1], 'select aotd.identify_mushroom($1, $2)', [B, m1]);
  eq([idn.item?.def, idn.item?.name, idn.item?.fair, idn.def, idn.merged], ['myco_blue_ribbon_truffle', 'Blue-Ribbon Truffle', I.MATERIALS.myco_blue_ribbon_truffle.fair, 'myco_blue_ribbon_truffle', false], 'pg: identified into the real mushroom at its fair price');
  ok(idn.skill === skill0 + 1, `pg: identifying at the requirement's edge levels Mycology (${skill0} -> ${idn.skill})`);
  eq(await secretOf(m1), undefined, 'pg: the secret is gone once it is known');
  eq((await as(U[1], 'select aotd.identify_mushroom($1, $2)', [B, m1])).ERR, 'that is not an unidentified mushroom', 'pg: once');
  // two of the same kind stack once known; a kind beyond your skill stays unknown
  for (const m of [m2, m3]) await as(U[0], 'select aotd.give_item($1, $2, $3)', [A, m, B]);
  const a2 = await as(U[1], 'select aotd.identify_mushroom($1, $2)', [B, m2]), a3 = await as(U[1], 'select aotd.identify_mushroom($1, $2)', [B, m3]);
  eq([a2.merged, a3.merged, a3.item?.id, a3.item?.qty], [false, true, m2, 2], 'pg: a second Thicket Oyster tops up the first');
  eq(Number(await one('select count(*) from aotd.items where id = $1', [m3])), 0, 'pg: and its row is gone');
  await unthrottle(B);
  const hi = (await as(U[1], 'select aotd.pick_mushroom($1, 1)', [B])).item.id;
  await db.query(`update aotd.mushroom_secrets set def_id = 'myco_last_aisle_morel' where item_id = $1`, [hi]);
  eq((await as(U[1], 'select aotd.identify_mushroom($1, $2)', [B, hi])).ERR, `beyond your knowledge (needs mycology ${I.identifySkill('myco_last_aisle_morel')})`, 'pg: a kind beyond your skill stays unknown');
  eq(await secretOf(hi), 'myco_last_aisle_morel', 'pg: and keeps its secret');
  // gone with its row
  await as(U[1], 'select aotd.sell_to_vendor($1, $2)', [B, hi]);
  eq(await secretOf(hi), undefined, 'pg: a mushroom sold to a vendor takes its secret with it');
  // the SQL is items.js
  const skills = await one(`select jsonb_object_agg(id, aotd.identify_skill(id)) from aotd.item_defs where source = 'mycology'`);
  eq(Object.entries(skills).sort(), I.MUSHROOMS.map(id => [id, I.identifySkill(id)]).sort(), 'pg: identify_skill is items.js identifySkill for all 25 kinds');
  const roll = await one(`select jsonb_object_agg(use, n) from (select d.use, count(*) n from generate_series(1, 6000) g, lateral (select aotd.roll_mushroom(3 + 0 * g) id) r join aotd.item_defs d on d.id = r.id group by d.use) x`);
  const tot = I.MYCO_CLASS_IDS.reduce((s, c) => s + I.MYCO_CLASSES[c].w, 0);
  ok(I.MYCO_CLASS_IDS.every(c => Math.abs((roll['mushroom_' + c] || 0) / 6000 - I.MYCO_CLASSES[c].w / tot) < 0.025), 'pg: roll_mushroom picks classes at items.js weights: ' + JSON.stringify(roll));
  ok(Object.keys(roll).length === 5, 'pg: every class turns up in a tier');
}

// js/net.js's offline world plays the same rules as the SQL (the mirror the game runs against with no backend).
async function offlinePlay({ ok, eq }) {
  const mem = new Map(); const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const net = N.offlineNet(storage);
  await net.signIn();
  const { server } = await net.joinServer('pve');
  const A = (await net.createCharacter(server.id, 'Picker', 'hearthfolk', 'bouncer')).character.id;
  const B = (await net.createCharacter(server.id, 'Myco', 'mosskin', 'hexer')).character.id;
  await net.heartbeat(A, [0, 0, 0], 'furrowfield');
  const W = net._world(); W.chars[A].loot_claimed_at -= 600000;
  const err = p => p.then(() => null, e => e.message);
  const cl = await net.claimLoot(A, [{ kind: 'material', id: I.UNIDENTIFIED, qty: 1 }, { kind: 'material', id: 'myco_golden_chanterelle', qty: 1 }]);
  eq([cl.items.length, cl.refused.every(x => /picked/.test(x.why))], [0, true], 'offline: claim_loot refuses mushrooms');
  const p1 = await net.pickMushroom(A, 2);
  eq([p1.item.def, p1.item.name, p1.item.qty, p1.item.fair], [I.UNIDENTIFIED, 'Unidentified Mushroom', 1, I.UNIDENTIFIED_FAIR], 'offline: anyone picks an Unidentified Mushroom');
  ok(!JSON.stringify(p1).includes('myco_') && !JSON.stringify(W.items).includes('myco_'), 'offline: the kind is in no item row');
  eq(await err(net.pickMushroom(A, 2)), 'you are picking too fast', 'offline: one pick per RULES.mycoPickSecs');
  W.mycoPicks[A] = 0;
  const p2 = await net.pickMushroom(A, 2);
  ok(p2.item.id !== p1.item.id && W.items[p1.item.id].qty === 1, 'offline: two picks, two rows');
  eq(await err(net.inspectMushroom(A, p1.item.id)), 'learn mycology first', 'offline: no eye without Mycology');
  await net.learnProfession(B, 'mycology');
  W.spores[p1.item.id] = 'myco_blue_ribbon_truffle';
  W.spores[p2.item.id] = 'myco_thicket_oyster';
  Object.assign(W.items[p1.item.id], { container: 'shelf', slot: null });
  W.listings[++W.seq] = { id: W.seq, house_id: Object.values(W.houses).find(h => h.character_id === A)?.id ?? 0, fixture_id: 0, shelf_slot: 0, item_id: p1.item.id, price: 40 };
  eq(await net.inspectMushroom(B, p1.item.id), { known: false, req: 85 }, 'offline: a new mycologist learns only the requirement');
  W.profs[B].mycology = 85;
  const eye = await net.inspectMushroom(B, p1.item.id);
  eq([eye.known, eye.def, eye.fair], [true, 'myco_blue_ribbon_truffle', I.MATERIALS.myco_blue_ribbon_truffle.fair], 'offline: a mycologist reads a listing');
  eq(await err(net.inspectMushroom(B, p2.item.id)), 'you cannot see that item', 'offline: not someone\'s bag');
  Object.assign(W.items[p1.item.id], { owner_id: B, container: 'bag', slot: 20 }); delete W.listings[W.seq];
  const id1 = await net.identifyMushroom(B, p1.item.id);
  eq([id1.def, id1.item.def, id1.item.name, id1.skill], ['myco_blue_ribbon_truffle', 'myco_blue_ribbon_truffle', 'Blue-Ribbon Truffle', 86], 'offline: identified, and at the requirement Mycology goes up');
  eq(await err(net.identifyMushroom(B, p1.item.id)), 'that is not an unidentified mushroom', 'offline: once');
  W.spores[p2.item.id] = 'myco_last_aisle_morel'; Object.assign(W.items[p2.item.id], { owner_id: B, slot: 21 });
  eq(await err(net.identifyMushroom(B, p2.item.id)), `beyond your knowledge (needs mycology ${I.identifySkill('myco_last_aisle_morel')})`, 'offline: a kind beyond your skill stays unknown');
}
