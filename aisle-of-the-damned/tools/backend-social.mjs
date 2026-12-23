// The social migration (20261222190000_aotd_social.sql) played as five players on an in-memory Postgres: groups, private
// chat, friends and ignores, syndicates and their gold, and what a cheater would try. realtime.send is a stand-in that
// writes down who was told what, so the checks can read every player's private topic.
//   AOTD_PGLITE=<package folder> node tools/backend-social.mjs     (also part of tools/backend-check.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function checkSocial({ eq, ok, PGlite }) {
  if (!PGlite) return;
  const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
  const db = new PGlite();
  const one = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0] || {})[0];
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema realtime;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.told(n serial, topic text, event text, payload jsonb);
      create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
        $$ insert into public.told(topic, event, payload) values (topic, event, payload) $$;`);
    const files = fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
    for (const f of files) await db.exec(fs.readFileSync(dir + f, 'utf8'));
    await db.exec(fs.readFileSync(dir + '20261222190000_aotd_social.sql', 'utf8'));      // twice does no harm
    const uid = i => `${String(i).repeat(8)}-1111-4111-8111-111111111111`;
    const P = {};
    const as = async (who, sql, params) => {
      await db.exec('reset role'); await one("select set_config('request.jwt.claim.sub',$1,false)", [uid(P[who]?.i ?? who)]);
      await db.exec('set role authenticated');
      try { return await one(sql, params); } finally { await db.exec('reset role'); }
    };
    const rpc = (who, fn, ...args) => as(who, `select aotd.${fn}(${['', ...args].map((_, i) => '$' + (i + 1)).join(',')})`, [P[who].id, ...args]);
    const no = async (code, text, label) => { try { await text(); ok(false, label + ' was allowed'); } catch (e) { eq(e.code, code, label + ' (' + e.message + ')'); } };
    const heard = async who => { const r = (await db.query('select payload from public.told where topic = $1 order by n', ['aotd:char:' + P[who].id])).rows.map(x => x.payload); await db.query('delete from public.told where topic = $1', ['aotd:char:' + P[who].id]); return r; };
    const chat = l => l.filter(x => x.k === 'chat').map(x => `${x.ch}|${x.n}|${x.m}`);
    const names = ['Alice', 'Bob', 'Cara', 'Dan', 'Eve'];
    for (const [k, name] of names.entries()) {
      const i = k + 1; await db.query('insert into auth.users values ($1)', [uid(i)]); P[name] = { i };
      const sid = (await as(name, "select aotd.join_server('pve')")).server.id;
      P[name].id = (await as(name, "select aotd.create_character($1,$2,'hearthfolk','mender')", [sid, name])).character.id;
    }
    const ids = who => (async () => (await rpc(who, 'my_social')).group?.members.map(m => m.name).join() ?? null)();

    // ---- groups
    await rpc('Alice', 'invite_to_group', P.Bob.id);
    eq((await heard('Bob')).map(x => x.k), ['sync'], 'the invited player is told at once');
    const inv = (await rpc('Bob', 'my_social')).invites[0];
    ok(inv.from === 'Alice' && inv.left > 100 && inv.class === 'mender', 'the invite says who and how long');
    await rpc('Bob', 'decline_invite', inv.group_id);
    eq((await heard('Alice')).map(x => x.m), ['Bob declined your group invite.'], 'the sender hears of a refusal');
    // Alice now has a group of one: she can still be invited, and accept
    await rpc('Cara', 'invite_to_group', P.Alice.id);
    await rpc('Alice', 'accept_invite', (await rpc('Alice', 'my_social')).invites[0].group_id);
    eq(await ids('Alice'), 'Cara,Alice', 'a group of one is no obstacle');
    await rpc('Cara', 'invite_to_group', P.Bob.id);
    await no('PT404', () => rpc('Dan', 'accept_invite', 3), 'accepting an invite meant for another');
    await rpc('Bob', 'accept_invite', (await rpc('Bob', 'my_social')).invites[0].group_id);
    eq(await ids('Cara'), 'Cara,Alice,Bob', 'three in the group');
    await no('PT403', () => rpc('Bob', 'invite_to_group', P.Dan.id), 'a member inviting');
    await no('PT409', () => rpc('Dan', 'invite_to_group', P.Bob.id), 'inviting somebody out of their group');
    await no('PT403', () => rpc('Dan', 'leave_group', P.Bob.id), 'a stranger removing a member');
    await no('PT403', () => as('Bob', 'select aotd.invite_to_group($1,$2)', [P.Alice.id, P.Dan.id]), 'acting as another character');
    await heard('Alice'); await heard('Bob'); await heard('Cara'); await heard('Dan');
    await rpc('Alice', 'send_chat', 'party', 'pull the left one');
    eq([chat(await heard('Bob')), chat(await heard('Cara')), await heard('Dan'), chat(await heard('Alice'))], [['party|Alice|pull the left one'], ['party|Alice|pull the left one'], [], []], 'party chat reaches the group and nobody else');
    await rpc('Cara', 'pass_lead', P.Bob.id);
    eq((await rpc('Alice', 'my_social')).group.leader_id, P.Bob.id, 'the lead was passed on');
    await db.query("update aotd.presence set heartbeat_at = now() - interval '10 minutes' where character_id = $1", [P.Bob.id]);
    await rpc('Alice', 'leave_group', P.Bob.id);
    eq(await ids('Alice'), 'Cara,Alice', 'with the leader gone from the world a member can take over');
    await no('PT409', () => rpc('Alice', 'invite_to_group', P.Bob.id), 'inviting somebody who is not online');
    await db.query('update aotd.presence set heartbeat_at = now()');
    await rpc('Cara', 'leave_group');
    eq([await ids('Alice'), await ids('Cara')], [null, null], 'the last two part and the group is gone');
    await no('PT409', () => rpc('Alice', 'send_chat', 'party', 'anyone?'), 'party chat without a group');
    // both invite each other: whoever accepts first, both end up together
    await rpc('Alice', 'invite_to_group', P.Bob.id); await rpc('Bob', 'invite_to_group', P.Alice.id);
    await rpc('Bob', 'accept_invite', (await rpc('Bob', 'my_social')).invites[0].group_id);
    eq(await ids('Alice'), 'Alice,Bob', 'two invites that crossed');
    await rpc('Bob', 'leave_group');
    for (const n of names) await heard(n);

    // ---- whispers, friends, ignore
    await db.query('delete from aotd.chat_meter');
    const w = await rpc('Alice', 'send_chat', 'whisper', '  got any\nsalt?  ', 'bOB');
    eq([w.to, w.text], ['Bob', 'got any salt?'], 'a whisper finds its player whatever the capitals');
    eq([chat(await heard('Bob')), (await one('select count(*)::int from public.told'))], [['whisper|Alice|got any salt?'], 0], 'only the listener gets a whisper');
    await no('PT404', () => rpc('Alice', 'send_chat', 'whisper', 'hi', 'Nobody'), 'whispering to a name nobody has');
    await no('PT400', () => rpc('Alice', 'send_chat', 'whisper', ' \n ', 'Bob'), 'an empty whisper');
    await no('PT400', () => rpc('Alice', 'send_chat', 'shout', 'hi'), 'a made-up channel');
    await no('PT403', () => as('Bob', "select aotd.send_chat($1,'whisper','x','Cara')", [P.Alice.id]), "speaking in another's name");
    await rpc('Alice', 'set_contact', 'bob', 'friend');
    let f = (await rpc('Alice', 'my_social')).friends;
    eq([f.length, f[0].name, f[0].online, f[0].zone], [1, 'Bob', true, null], 'a friend shows, but not where they are until it is mutual');
    await rpc('Bob', 'set_contact', 'Alice', 'friend');
    ok((await rpc('Alice', 'my_social')).friends[0].zone, 'mutual friends see each other\'s zone');
    await rpc('Bob', 'set_contact', 'Alice', 'ignore');
    await no('PT403', () => rpc('Alice', 'send_chat', 'whisper', 'why', 'Bob'), 'whispering to somebody who ignores you');
    await no('PT403', () => rpc('Alice', 'invite_to_group', P.Bob.id), 'inviting somebody who ignores you');
    eq((await rpc('Bob', 'my_social')).ignored.map(x => x.name), ['Alice'], 'the ignore list');
    await rpc('Bob', 'set_contact', 'Alice', null);
    let spam = 0; try { for (; spam < 30; spam++) await rpc('Alice', 'send_chat', 'whisper', 'x' + spam, 'Bob'); } catch (e) { eq(e.code, 'PT429', 'too fast'); }
    ok(spam > 5 && spam <= 12, 'a flood stops after ' + spam);
    await db.query("update aotd.chat_meter set since = now() - interval '11 seconds'");
    ok(await rpc('Alice', 'send_chat', 'whisper', 'sorry', 'Bob'), 'and the tongue comes back');
    for (const n of names) await heard(n);

    // ---- syndicates
    const gold = who => one('select gold::int from aotd.characters where id = $1', [P[who].id]);
    const setGold = (who, g) => db.query('update aotd.characters set gold = $2 where id = $1', [P[who].id, g]);
    for (const n of names) await setGold(n, 50);
    await no('PT402', () => rpc('Alice', 'found_syndicate', 'Salted Earth', 'SALT'), 'founding without the gold');
    await setGold('Alice', 500);
    for (const bad of [['x', 'SALT'], ['<b>Hi</b>', 'SALT'], ['Salted Earth', 'S'], ['Salted Earth', 'TOOLONG'], ['Salted Earth', '<>']]) await no('PT400', () => rpc('Alice', 'found_syndicate', ...bad), 'the name ' + bad);
    const S = await rpc('Alice', 'found_syndicate', ' Salted   Earth ', 'SALT');
    eq([S.name, S.tag, S.members[0].rank, await gold('Alice')], ['Salted Earth', 'SALT', 2, 400], 'founded, paid for, with a Chair');
    await no('PT409', () => rpc('Alice', 'found_syndicate', 'Another One', 'TWO'), 'a second syndicate');
    await setGold('Bob', 200);
    await no('PT409', () => rpc('Bob', 'found_syndicate', 'salted earth', 'XX'), 'a name already taken');
    eq(await gold('Bob'), 200, 'a refused founding costs nothing');
    await rpc('Alice', 'syndicate_invite', P.Bob.id); await rpc('Alice', 'syndicate_invite', P.Cara.id); await rpc('Alice', 'syndicate_invite', P.Dan.id);
    eq((await rpc('Bob', 'my_social')).offers.map(o => [o.name, o.from]), [['Salted Earth', 'Alice']], 'the offer');
    await no('PT404', () => rpc('Eve', 'syndicate_answer', S.id, true), 'joining uninvited');
    await rpc('Bob', 'syndicate_answer', S.id, true); await rpc('Cara', 'syndicate_answer', S.id, true); await rpc('Dan', 'syndicate_answer', S.id, false);
    await no('PT403', () => rpc('Bob', 'syndicate_invite', P.Eve.id), 'an Associate inviting');
    await no('PT403', () => rpc('Bob', 'syndicate_rank', P.Bob.id, 2), 'an Associate promoting themself');
    await no('PT403', () => rpc('Bob', 'syndicate_notice', 'mine now'), 'an Associate writing the notice');
    await rpc('Alice', 'syndicate_rank', P.Bob.id, 1);
    await rpc('Bob', 'syndicate_notice', 'Raid the freezer at nine');
    await no('PT403', () => rpc('Bob', 'syndicate_leave', P.Alice.id), 'a Partner removing the Chair');
    for (const n of names) await heard(n);
    await rpc('Cara', 'send_chat', 'syndicate', 'evening all');
    eq([chat(await heard('Alice')), chat(await heard('Bob')), await heard('Dan'), await heard('Eve')], [['syndicate|Cara|evening all'], ['syndicate|Cara|evening all'], [], []], 'syndicate chat stays inside');
    await no('PT409', () => rpc('Eve', 'send_chat', 'syndicate', 'let me in'), 'an outsider in syndicate chat');
    // gold: in for everybody, out for the Chair, and none made or lost
    const total = async () => await one('select ((select sum(gold) from aotd.characters) + (select coalesce(sum(treasury),0) from aotd.syndicates))::int');
    const before = await total();
    await rpc('Bob', 'syndicate_bank', 150);
    await no('PT402', () => rpc('Bob', 'syndicate_bank', 51), 'paying in more than you have');
    await no('PT403', () => rpc('Bob', 'syndicate_bank', -10), 'a Partner taking gold out');
    await no('PT409', () => rpc('Alice', 'syndicate_bank', -151), 'taking out more than there is');
    await no('PT400', () => rpc('Alice', 'syndicate_bank', 0), 'moving nothing');
    await rpc('Alice', 'syndicate_bank', -50);
    const s2 = (await rpc('Cara', 'my_social')).syndicate;
    eq([s2.treasury, s2.notice, s2.ledger.map(l => [l.who, l.amount])], [100, 'Raid the freezer at nine', [['Alice', -50], ['Bob', 150]]], 'treasury, notice and ledger');
    eq([await gold('Alice'), await gold('Bob'), await total()], [450, 50, before], 'the gold adds up');
    await rpc('Alice', 'syndicate_rank', P.Bob.id, 2);
    eq((await rpc('Bob', 'my_social')).syndicate.members.map(m => m.name + m.rank), ['Bob2', 'Alice1', 'Cara0'], 'the seat was handed over');
    await as('Bob', "select aotd.delete_character($1,'Bob')", [P.Bob.id]);
    eq((await rpc('Alice', 'my_social')).syndicate.members.map(m => m.name + m.rank), ['Alice2', 'Cara0'], 'a deleted Chair is followed by the next in rank');
    await rpc('Alice', 'syndicate_leave', P.Cara.id);
    const last = await rpc('Alice', 'syndicate_leave');
    eq([last.paid, await gold('Alice'), await one('select count(*)::int from aotd.syndicates')], [100, 550, 0], 'the last one out takes the treasury and the syndicate is wound up');

    // ---- private things stay private
    await one("select set_config('request.jwt.claim.sub',$1,false)", [uid(1)]);
    eq([await one('select aotd.can_use_topic($1)', ['aotd:char:' + P.Alice.id]), await one('select aotd.can_use_topic($1)', ['aotd:char:' + P.Cara.id]), await one('select aotd.can_use_topic($1)', ['aotd:char:x'])], [true, false, false], 'a private topic opens to its owner only');
    for (const t of ['contacts', 'syndicates', 'syndicate_members', 'syndicate_ledger', 'syndicate_invites', 'chat_meter']) await no('42501', () => as('Alice', `select count(*) from aotd.${t}`), 'reading ' + t);
    for (const call of [`tell('${P.Cara.id}','{}')`, `syndicate_json(1)`, `tell_group(1,null,'{}')`, `ignores('${P.Cara.id}','${P.Cara.id}')`]) await no('42501', () => as('Alice', 'select aotd.' + call), 'calling ' + call.split('(')[0]);
    await db.exec('set role anon'); await no('42501', () => one('select aotd.my_social($1)', [P.Alice.id]), 'not signed in'); await db.exec('reset role');
  } finally { await db.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite');
  let pass = 0, failed = 0;
  const ok = (c, m) => { if (c) pass++; else { failed++; console.error('FAIL', m); } };
  await checkSocial({ ok, eq: (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`), PGlite });
  console.log(`${pass} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
}
