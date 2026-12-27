#!/usr/bin/env node
// The servers with agents (section 17 of tools/backend-check.mjs; alone: node tools/backend-agents.mjs).
// Static checks on 20261227120000_aotd_agent_servers.sql, then (with PGlite) every migration in order: who lands where.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const AGENTS_MIGRATION = '20261227120000_aotd_agent_servers.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkAgents({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, AGENTS_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b|\bdelete\b/i.test(code), 'agents: nothing is dropped or deleted');
  for (const f of code.split(/create or replace function /).slice(1)) ok(/security definer set search_path = ''/.test(f), `${f.slice(0, f.indexOf('('))} pins search_path`);
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text); ok(true, 'the migration runs again');
  const q = (s, p) => db.query(s, p), one = async (s, p = []) => Object.values((await q(s, p)).rows[0] || {})[0];
  const U = Array.from({ length: 6 }, (_, i) => `${String(i + 1).repeat(8)}-1111-1111-1111-111111111111`); for (const u of U) await q('insert into auth.users values ($1)', [u]);
  const as = async (u, s, p = []) => { await q(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); try { return await one(s, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const join = async (i, rs, id = null) => (await as(U[i], 'select aotd.join_server($1, $2)', [rs, id])).server;
  const list = (await as(U[0], 'select aotd.server_list()')).servers, A = rs => list.find(s => s.ruleset === rs && s.agents);
  eq(list.filter(s => s.agents).map(s => s.name).sort(), ['PvE-A1', 'PvP-A1'], 'one server of each kind has agents'); ok(list.some(s => s.ruleset === 'pve' && !s.agents) && list.some(s => s.ruleset === 'pvp' && !s.agents), 'and one of each has none');
  eq(await one('select count(*)::int from aotd.properties where server_id = $1', [A('pve').id]), await one('select count(*)::int from aotd.city_plots'), 'an agent server has every plot');
  for (const rs of ['pve', 'pvp']) {
    const plain = await join(0, rs); ok(!plain.agents, `${rs}: nobody lands on agents unasked`);
    const on = await join(0, rs, A(rs).id); eq([on.id, on.agents], [A(rs).id, true], `${rs}: asked for, they are`);
    ok(!(await join(0, rs)).agents, `${rs}: an old client that names no server goes back to one without`);
  }
  // the wrong half of the pair does not carry the flag over
  ok(!(await join(1, 'pve', A('pvp').id)).agents, 'a PvP server named for a PvE seat is not taken');
  await q('update aotd.servers set capacity = 1 where id = $1', [A('pve').id]);
  eq((await join(2, 'pve', A('pve').id)).id, A('pve').id, 'the last seat'); const spill = await join(3, 'pve', A('pve').id);
  eq([spill.name, spill.agents, spill.num], ['PvE-A2', true, 102], 'a full one spills onto a new one of its kind'); eq((await join(2, 'pve', A('pve').id)).id, A('pve').id, 'and who is on keeps the seat');
  await q('update aotd.servers set capacity = 1 where ruleset = $1 and not agents', ['pvp']); await join(4, 'pvp'); const next = await join(5, 'pvp');
  ok(!next.agents && next.num < 100, 'a full server without agents never spills onto agents', JSON.stringify(next));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0, bad = 0; const ok = (c, what, more = '') => { n++; if (!c) { bad++; console.log('FAIL', what, more); } };
  const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist/index.js')) : '@electric-sql/pglite');
  await checkAgents({ ok, eq: (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, JSON.stringify(a)), PGlite });
  console.log(`agents: ${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
}
