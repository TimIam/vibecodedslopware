// What you pick up is yours: every drop the game can roll is taken by the server (aotd.claim_loot, run for real with
// PGlite, AOTD_PGLITE), and nothing leaves the bag for a refusal, a lost line, a late heartbeat or a reload. No browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createGame } from '../js/game.js';
import * as D from '../js/data.js';
import * as Bag from '../js/bag.js';
import * as I from '../js/items.js';
import * as W from '../js/world.js';
import * as Net from '../js/online.js';
import { toDrop } from '../js/net.js';

const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.BroadcastChannel = undefined; const SI = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = SI(...a); t.unref?.(); return t; };
const rand = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ---- a character on js/net.js's world, treated as the live server (its bag is the truth)
let seq = 0;
async function online(f) {
  store.clear(); await Net.init(); const n = Net._net(), real = { ...n }; n.mode = 'online';
  try {
    const name = 'Keeper' + 'abcdefghij'[seq++], G = createGame({ seed: 40 + seq }); await G.start({ name, race: 'hearthfolk', cls: 'auditor', ruleset: 'pve' });
    assert.ok(Net.isOnline() && Net.hasServerCharacter());
    const Wd = n._world(), me = Net.selfId();
    await f({ G, n, real, name, Wd, me,
      later: async (s = 600) => { skew += s * 1000; await n.heartbeat(me, [0, 0, 0], 'hearthfolk'); },
      rows: () => Object.values(Wd.items).filter(i => i.owner_id === me && i.container === 'bag'),
      pick: it => { G.ground.push({ id: 'g' + ++seq, x: 0, z: 0, looted: true, item: it }); assert.equal(G.pickup('g' + seq), true); return it; },
      has: x => G.char.bag.slots.filter(s => s && (s.name === x.name)).reduce((t, s) => t + (s.qty || 1), 0) });
  } finally { Object.assign(n, real, { mode: 'offline' }); }
}
const D0 = Date.now; let skew = 0; Date.now = () => D0() + skew;
const gear = (level, seed = level) => { const it = I.makeItem(rand(seed * 77 + 5), { level, rarity: 'uncommon', profile: 'auditor' }); it.uid = 'g' + level + '_' + seed; return it; };
const clean = G => assert.ok(!G.log.some(l => /removed|didn't have/.test(l.msg)), 'no word of anything removed');

test('a drop far above your level, a hide without Skinning, a full stack: the server has them all', () => online(async ({ G, later, rows, pick, has }) => {
  const things = [gear(25), gear(9), I.makeMat(I.matOf('cloth', 5), 3), I.makeMat(Object.values(I.MATERIALS).find(m => m.source === 'skinning').id, 2), D.makeGood('bat_wings', 17)];
  for (const t of things) pick(t);
  await later(); await G.syncServer();
  for (const t of things) assert.equal(has(t), t.qty || 1, t.name);
  assert.equal(G.netPending.items.length, 0); assert.ok(G.char.bag.slots.filter(Boolean).every(x => x.netId)); clean(G);
}));

test('refused, for whatever reason: it stays in the bag, and is asked for again until the server takes it', () => online(async ({ G, n, real, later, pick, has, rows }) => {
  const a = pick(gear(5)), b = pick(D.makeGood('bone_meal', 3)); await later();
  n.claimLoot = async (c, drops) => ({ items: [], refused: drops.map(d => ({ drop: toDrop(d) || d, why: 'some rule nobody thought of' })), gold: 0, xp: 0, character: {} });
  for (let i = 0; i < 6; i++) { await G.syncServer(); await later(700); assert.equal(has(a), 1); assert.equal(has(b), 3); }
  assert.equal(G.netPending.items.length, 2);
  n.claimLoot = real.claimLoot; await G.syncServer();
  assert.equal(has(a), 1); assert.equal(has(b), 3); assert.equal(G.netPending.items.length, 0); assert.equal(rows().filter(r => r.def === 'bone_meal' || r.name === a.name).length, 2); clean(G);
}));

test('a refused thing can still be destroyed', () => online(async ({ G, n, later, pick, has }) => {
  const a = pick(gear(6)); await later(); n.claimLoot = async (c, drops) => ({ items: [], refused: drops.map(d => ({ drop: toDrop(d), why: 'no' })), gold: 0, xp: 0 });
  await G.flushClaim(); assert.equal((await G.destroyItem(G.char.bag.slots.find(s => s?.name === a.name))).ok, true); assert.equal(has(a), 0); assert.equal(G.netPending.items.length, 0);
  await G.syncServer(); assert.equal(has(a), 0);
}));

test('"join the server first" (a late heartbeat), a 403, a dead line: nothing is lost, items, gold or XP', () => online(async ({ G, n, real, later, pick, has }) => {
  const a = pick(gear(4)), c = pick(D.makeGood('rat_tails', 2)); G.netPending.gold += 5;
  for (const [status, msg] of [[409, 'join the server first'], [403, 'no'], [401, 'JWT expired'], [500, 'down'], [null, 'Failed to fetch']]) {
    n.claimLoot = async () => { throw Object.assign(new Error(msg), { status }); }; await later();
    await G.syncServer(); assert.equal(has(a), 1, msg); assert.equal(has(c), 2, msg); assert.equal(G.netPending.gold, 5, msg);
  }
  n.claimLoot = real.claimLoot; await later(); await G.syncServer(); assert.equal(has(a), 1); assert.equal(has(c), 2); assert.equal(G.netPending.items.length, 0); clean(G);
}));

test('granted, but the answer was lost: it does not come twice', () => online(async ({ G, n, real, later, pick, has, rows }) => {
  const a = pick(gear(7)), c = pick(D.makeGood('rat_tails', 2)); await later();
  n.claimLoot = async (...x) => { await real.claimLoot(...x); throw new TypeError('Failed to fetch'); };
  await G.flushClaim(); n.claimLoot = real.claimLoot;
  for (let i = 0; i < 3; i++) { await later(); await G.syncServer(); }
  assert.equal(has(a), 1); assert.equal(has(c), 2); assert.equal(rows().filter(r => r.name === a.name).length, 1); assert.equal(G.netPending.items.length, 0); clean(G);
}));

test('a sync while the claim is on its way keeps what it carries', () => online(async ({ G, n, real, later, pick, has }) => {
  const a = pick(gear(8)); await later(); let go; n.claimLoot = async (...x) => { await new Promise(r => { go = r; }); return real.claimLoot(...x); };
  const run = G.flushClaim(); await new Promise(r => setTimeout(r, 5)); n.loadCharacter = real.loadCharacter;
  const load = G.syncServer({ flush: false }); await new Promise(r => setTimeout(r, 300)); go(); await load; assert.equal(has(a), 1); await run; assert.equal(has(a), 1); clean(G);
}));

test('a full bag: loot the server has no room for yet stays in sight, and nothing picked up later pushes it out', () => online(async ({ G, Wd, me, later, pick, has, rows }) => {
  await later(); await G.syncServer(); const size = G.char.bag.slots.length;
  const first = pick(gear(5, 901));      // yours, and not counted yet ... when the server fills the bag (a reward, a trade)
  const used = new Set(rows().map(r => r.slot)), like = rows()[0];
  for (let s = 0; s < size; s++) if (!used.has(s)) { const id = ++Wd.seq; Wd.items[id] = { ...like, id, kind: 'gear', def: null, base: 'ring', name: 'Filler ' + s, level: 1, rarity: 'common', qty: 1, stats: {}, owner_id: me, container: 'bag', slot: s }; }
  for (let i = 0; i < 3; i++) { await later(); await G.syncServer(); assert.equal(has(first), 1, 'still to be seen'); }
  assert.equal(rows().length, size); assert.equal(Bag.freeSlots(G.char.bag), 0); assert.equal(Bag.waiting(G.char.bag), 1);
  G.ground.push({ id: 'full', x: 0, z: 0, looted: true, item: gear(6, 902) }); assert.equal(G.pickup('full'), false, 'a full bag takes no more');
  const gone = G.char.bag.slots.find(x => x?.name.startsWith('Filler')); assert.equal((await G.destroyItem(gone)).ok, true);
  assert.equal(G.pickup('full'), false, 'the free slot is for what waits');
  await later(); await G.syncServer(); assert.equal(has(first), 1); assert.ok(G.char.bag.slots.find(x => x?.name === first.name).netId, 'and now the server has it');
  assert.equal(Bag.waiting(G.char.bag), 0); assert.equal(G.char.bag.slots.length, size); assert.equal(G.netPending.items.length, 0); clean(G);
}));

test('a reload: before the claim, in the middle of it (granted or not), and with a save from before the queue was kept', () => online(async ({ G, n, real, name, later, has, pick, Wd, rows }) => {
  const again = async () => { const H = createGame({ seed: 90 }); await H.start({ name, race: 'hearthfolk', cls: 'auditor', ruleset: 'pve', serverCharacterId: Net.selfId() }); return H; };
  const count = (H, x) => H.char.bag.slots.filter(s => s?.name === x.name).reduce((t, s) => t + (s.qty || 1), 0);
  const a = pick(gear(10)), c = pick(D.makeGood('bone_meal', 4)); G.saveLocal();
  let H = await again(); assert.equal(count(H, a), 1); assert.equal(count(H, c), 4); await later(); await H.syncServer(); assert.equal(count(H, a), 1); assert.equal(count(H, c), 4); assert.equal(H.netPending.items.length, 0);
  H.enter('town');
  for (const reaches of [true, false]) {
    const g = gear(11, reaches ? 1 : 2), m = D.makeGood('bone_meal', 2), was = count(H, m); g.lootedBy = m.lootedBy = name;
    H.ground.push({ id: 'x1', x: 0, z: 0, looted: true, item: g }, { id: 'x2', x: 0, z: 0, looted: true, item: m }); H.pickup('x1'); H.pickup('x2'); await later();
    n.claimLoot = async (...x) => { if (reaches) await real.claimLoot(...x); return new Promise(() => {}); };      // the page goes before the answer
    H.flushClaim(); await new Promise(r => setTimeout(r, 5)); H.saveLocal(); n.claimLoot = real.claimLoot;
    H = await again(); assert.equal(count(H, g), 1, 'gear, reached ' + reaches); assert.equal(count(H, m), was + 2, 'stack, reached ' + reaches);
    for (let i = 0; i < 2; i++) { await later(); await H.syncServer(); } assert.equal(count(H, g), 1); assert.equal(count(H, m), was + 2); assert.equal(rows().filter(r => r.name === g.name && r.level === 11).length, 1); assert.equal(H.netPending.items.length, 0); H.enter('town');
  }
  // yesterday's save: loot in the bag, no queue beside it
  const o = gear(12), p = D.makeGood('rat_tails', 5); o.lootedBy = p.lootedBy = name; H.give(o); H.give(p); H.saveLocal();
  const key = [...store.keys()].find(k => JSON.parse(store.get(k))?.[name]), all = JSON.parse(store.get(key)); delete all[name].pending; store.set(key, JSON.stringify(all));
  H = await again(); for (let i = 0; i < 2; i++) { await later(); await H.syncServer(); } assert.equal(count(H, o), 1); assert.equal(count(H, p), 5); assert.equal(H.netPending.items.length, 0); clean(H);
}));

test('a quest\'s goods stay while the server says "not done yet", and come once', () => online(async ({ G, n, Wd, me, has }) => {
  const q = W.QUESTS.find(x => x.rewards.goods?.length && ['kill', 'bounty'].includes(x.type)), Q = await import('../js/quests.js'); let told = 0; Net.HAND_IN.soon = 200;
  G.char.quests.active[q.id] = { count: 1e6 }; const [id, k] = q.rewards.goods[0], x = D.makeGood(id, k), was = has(x), wait = () => new Promise(f => setTimeout(f, 20));
  n.turnInQuest = async () => { told++; throw Object.assign(new Error('not done yet'), { status: 429 }); };
  const r = G.turnInQuest(q.id, Q.turnInNpc(q)); assert.ok(r.ok, r.reason);
  await wait(); await G.syncServer(); assert.equal(has(x), was + k); assert.equal(told, 1); assert.equal(G.char.quests.owed.length, 1);
  n.turnInQuest = async () => { told++; const row = ++Wd.seq; Wd.items[row] = { id: row, kind: 'goods', def: id, name: x.name, level: 1, rarity: 'common', qty: k, stats: {}, owner_id: me, container: 'bag', slot: 20 }; return { minted: [], unlocks: [] }; };
  await new Promise(f => setTimeout(f, 260)); await G.syncServer(); assert.equal(told, 2); assert.equal(has(x), was + k); assert.equal(G.char.quests.owed.length, 0); clean(G);
}));

// ---- the server's half
const PG = process.env.AOTD_PGLITE;
test('the server takes everything the game rolls: monsters of every level, cows, and what is gathered', { skip: !PG && 'set AOTD_PGLITE to run this' }, async () => {
  const { PGlite } = await import(pathToFileURL(fs.statSync(PG).isDirectory() ? path.join(PG, 'dist', 'index.js') : PG)), db = new PGlite(), dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0], u = 'a1111111-1111-1111-1111-000000000001', r = rand(7);
  await db.query('insert into auth.users values ($1)', [u]); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
  const srv = (await one(`select aotd.join_server('pve')`)).server.id, id = (await one(`select aotd.create_character($1, 'Newby', 'hearthfolk', 'auditor')`, [srv])).character.id;
  await one(`select aotd.heartbeat($1, 0, 0, 0, 'hearthfolk')`, [id]); await db.exec(`update aotd.presence set heartbeat_at = now() + interval '1 day'`);
  const why = {}; let n = 0;
  const claim = async (level, items) => { for (let i = 0; i < items.length; i += 6) {
    const part = items.slice(i, i + 6); await db.query(`delete from aotd.items where owner_id = $1 and container = 'bag'`, [id]); await db.query(`update aotd.characters set level = $2, loot_claimed_at = now() - interval '600 seconds' where id = $1`, [id, level]);
    const got = await one('select aotd.claim_loot($1, $2::jsonb, 0, 0)', [id, JSON.stringify(part.map(toDrop))]); n += part.length;
    for (const x of got.refused) if (!/epic budget/.test(x.why)) why[`${x.why}: L${level} ${x.drop.name || x.drop.id} ${x.drop.level || ''}`] = 1;
    const sum = a => a.reduce((t, x) => t + (x.kind === 'gear' ? 0 : x.qty || 1), 0); if (!got.refused.length && sum(got.items) !== sum(part.map(toDrop))) why['short: ' + JSON.stringify(part.map(toDrop))] = 1;
  } };
  for (const L of [1, 6, 14, 22, 25]) for (let ml = 1; ml <= W.MAX_LEVEL; ml += 3) for (const monsterRank of ['normal', 'champion', 'boss']) {
    const items = []; for (let k = 0; k < (monsterRank === 'boss' ? 3 : 12); k++) items.push(...I.rollLoot({ monsterLevel: ml, monsterRank, ruleset: 'pve', rng: r, forClass: r() < 0.6 ? I.CLASS_IDS[Math.floor(r() * 10)] : undefined }).drops);
    await claim(L, items);
  }
  await claim(1, Object.values(D.GOODS).map(g => D.makeGood(g.id, 4))); await claim(3, [1, 2, 3, 4, 5].flatMap(t => Object.values(I.MATERIALS).filter(m => m.source === 'skinning' && m.tier === t).map(m => I.makeMat(m.id, 2))));
  for (const prof of I.GATHERING) { await one('select aotd.learn_profession($1, $2)', [id, prof]).catch(() => {}); }
  for (const prof of I.GATHERING) for (let tier = 1; tier <= 5; tier++) {
    const skill = I.gatherSkill(tier), mats = []; for (let k = 0; k < 25; k++) { const g = I.gather(prof, { tier, skill, rng: r }); if (g.ok) mats.push(...g.mats); }
    for (let i = 0; i < mats.length; i += 6) { await db.query(`update aotd.professions set skill = $2 where character_id = $1`, [id, 0]); await db.query(`update aotd.professions set skill = $3 where character_id = $1 and prof = $2`, [id, prof, Math.max(0, skill - 8)]); await claim(5, mats.slice(i, i + 6)); }
  }
  assert.deepEqual(Object.keys(why), [], 'refused or cut short'); console.log('  ' + n + ' drops, every one taken');
});
