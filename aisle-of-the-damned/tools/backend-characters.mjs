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
  } finally { await db.close(); }
}
