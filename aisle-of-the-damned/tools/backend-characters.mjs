// Run against a disposable in-memory database only. No API keys or real saves.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function checkCharacters({ eq, ok, PGlite }) {
  if (!PGlite) return;
  const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
  const db = new PGlite();
  const one = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0] || {})[0];
  const owner = '11111111-1111-1111-1111-111111111111', other = '22222222-2222-2222-2222-222222222222';
  const signIn = id => one("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
    for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) {
      await db.exec(fs.readFileSync(dir + file, 'utf8'));
    }
    await one('insert into auth.users values ($1), ($2)', [owner, other]);
    await signIn(owner);
    const sid = (await one("select aotd.join_server('pve')")).server.id;
    const create = async name => (await one("select aotd.create_character($1,$2,'brassborn','shoplifter')", [sid, name])).character.id;
    const id = await create('Four'), others = [];
    for (const name of ['One','Two','Three']) others.push(await create(name));
    const remove = (name, target = id) => one('select aotd.delete_character($1,$2)', [target, name]);
    const refused = async (request, expected, label) => {
      try { await request(); ok(false, label); } catch (e) { eq(e.code, expected, label); }
    };
    await refused(() => create('Swipe'), 'PT409', 'four slots per server');
    await one('select aotd.claim_home($1)', [id]);
    const studio = await one('select aotd.home_id($1)', [id]);
    await one("select aotd.accept_quest($1,'intro_brassborn')", [id]);
    await one('select aotd.leave_server()');
    await db.exec('set role anon');
    await refused(() => remove('Four'), '42501', 'no anonymous deletion');
    await db.exec('set role authenticated');
    await signIn(other);
    await refused(() => remove('Four'), 'PT403', 'another account cannot delete the character');
    await signIn(owner);
    await refused(() => remove('One'), 'PT400', 'wrong typed name');
    await refused(() => remove(null), 'PT400', 'missing typed name');
    const count = () => one('select count(*)::int from aotd.characters');
    eq(await count(), 4, 'unsuccessful attempts keep all four slots');
    eq((await remove('Four')).deleted, id, 'confirmed deletion returns the exact id');
    await refused(() => remove('Four'), 'PT403', 'a stale confirmation cannot delete twice');
    eq(await count(), 3, 'only one slot opened');
    await db.exec('reset role');
    for (const [table, key] of [['items','owner_id'],['houses','character_id'],['quest_progress','character_id'],['properties','prop_id'],['city_plots','prop_id']]) {
      eq(await one(`select count(*)::int from aotd.${table} where ${key}=$1`, [key === 'prop_id' ? studio : id]), 0, table + ' cleaned up');
    }
    await one("select aotd.join_server('pve')");
    ok(await create('Swipe'), 'create Swipe after freeing a slot');
    for (const sibling of others) ok(await one('select 1 from aotd.characters where id=$1', [sibling]), 'sibling retained');
    await refused(() => create('Fifth'), 'PT409', 'cap still applies after replacement');

    // a deleted landlord's tenant stays and pays the city
    await signIn(other);
    await one("select aotd.join_server('pve')");
    const tenant = await create('Tenant'), landlord = others[0];
    await db.exec('reset role');
    await db.query('update aotd.characters set gold = 1000000000 where id = any($1)', [[tenant, landlord]]);
    const shop = (await db.query("select prop_id, rent_day::int rent from aotd.city_plots where city = 'brindlemarket' and tier = 'stall' order by prop_id limit 1")).rows[0];
    await signIn(owner);
    await one('select aotd.claim_home($1)', [landlord]);   // or the buyer's own store would move in
    await one('select aotd.buy_property($1,$2)', [landlord, shop.prop_id]);
    await one("select aotd.set_property_mode($1,$2,'player_rent',5)", [landlord, shop.prop_id]);
    await signIn(other);
    await one('select aotd.rent_property($1,$2,5)', [tenant, shop.prop_id]);
    await signIn(owner);
    await remove('One', landlord);
    const building = async () => (await db.query('select * from aotd.properties where prop_id = $1 and server_id = $2', [shop.prop_id, sid])).rows[0];
    let p = await building();
    eq([p.owner_id, p.occupant_id, p.mode].join(), [null, tenant, 'city'].join(), 'the city takes over a deleted landlord\'s building');
    const credit = p.rent_credit, days = 5, mult = Number(await one("select aotd.prop_rule('day_mult')"));
    const gold = async () => Number(await one('select gold from aotd.characters where id = $1', [tenant]));
    const before = await gold();
    await db.query("update aotd.properties set settled_at = now() - make_interval(secs => aotd.prop_rule('property_day') * $2 + 1) where prop_id = $1 and server_id = $3", [shop.prop_id, days, sid]);
    const bill = await one('select aotd.settle_property($1,$2)', [sid, shop.prop_id]);
    p = await building();
    eq(bill.evicted, null, 'a tenant who can pay is not evicted');
    eq(p.occupant_id, tenant, 'the tenant still has the building');
    eq(p.unpaid_days, 0, 'no unpaid days');
    eq(before - await gold(), (days - credit) * shop.rent * mult, 'the tenant pays the city rent');
    await db.query("update aotd.characters set gold = 0 where id = $1", [tenant]);
    await db.query("update aotd.properties set settled_at = now() - make_interval(secs => aotd.prop_rule('property_day') * $2 + 1) where prop_id = $1 and server_id = $3", [shop.prop_id, days, sid]);
    eq((await one('select aotd.settle_property($1,$2)', [sid, shop.prop_id])).evicted, tenant, 'a tenant who cannot pay is still evicted');
  } finally { await db.close(); }
}
