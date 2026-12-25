// Disposable local SQL backend for multiplayer.mjs --simulate. Real migrations,
// RPC bodies and clients. The guest identity and channel transport are test doubles.
// Install @electric-sql/pglite or set AOTD_PGLITE as in backend-check.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

// Delivered only to the isolated browser contexts, in place of the Supabase CDN module.
function createClient(_url, id) {
  const channels = new Map();
  const session = { access_token: id, user: { id, is_anonymous: true } };
  window.receiveLocal = (topic, type, payload) => channels.get(topic)?.receive(type, payload);
  return {
    auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session } }), signOut: async () => ({}) },
    realtime: { setAuth() {} },
    channel(topic) {
      let members = {};
      const events = {};
      const ch = {
        topic, state: 'joined', presenceState: () => members,
        on(type, _, cb) { events[type] = cb; return ch; },
        subscribe(cb) { queueMicrotask(() => cb('SUBSCRIBED')); },
        track: meta => window.sendLocal(topic, 'presence', meta),
        send: msg => window.sendLocal(topic, 'broadcast', msg),
        receive(type, payload) {
          if (type === 'presence') members = payload;
          events[type]?.(payload);
        },
      };
      channels.set(topic, ch);
      return ch;
    },
    getChannels: () => [...channels.values()],
    removeChannel(ch) { channels.delete(ch.topic); return window.sendLocal(ch.topic, 'leave'); },
  };
}

export async function start() {
  const spec = process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite';
  const { PGlite } = await import(spec);
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    -- what the database sends by itself (whispers, invites): kept in a table and handed out once the call is over
    create schema realtime; create table realtime.outbox (id bigserial, topic text, event text, payload jsonb);
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
      $$ insert into realtime.outbox (topic, event, payload) values (topic, event, payload) $$;`);
  const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort())
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));

  async function rpc(route, id, name) {
    const request = route.request();
    if (request.method() !== 'POST' || request.headers().authorization !== 'Bearer ' + id) return route.fulfill({ status: 401 });
    const args = request.postDataJSON();
    if (![name, ...Object.keys(args)].every(k => /^[a-z][a-z0-9_]*$/.test(k))) return route.fulfill({ status: 400 });
    const params = Object.keys(args).map((k, i) => k + ' => $' + (i + 1));
    try {
      const result = await db.transaction(async tx => {
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
        await tx.exec('set local role authenticated');
        const rows = await tx.query('select aotd.' + name + '(' + params.join(',') + ') as data', Object.values(args));
        return rows.rows[0].data;
      });
      await route.fulfill({ json: result ?? null });
      for (const m of (await db.query('delete from realtime.outbox returning *')).rows.sort((a, b) => a.id - b.id)) send({ page: null }, m.topic, 'broadcast', { type: 'broadcast', event: m.event, payload: m.payload });
    } catch (e) {
      console.warn('Local RPC', name, e.code, e.message);
      await route.fulfill({ status: /^PT\d{3}$/.test(e.code) ? Number(e.code.slice(2)) : 500, json: { message: e.message, code: e.code } });
    }
  }

  const topics = new Map();
  function send({ page }, topic, type, payload) {
    if (!topics.has(topic)) topics.set(topic, new Map());
    const peers = topics.get(topic);
    if (type === 'presence') peers.set(page, payload);
    if (type === 'leave') peers.delete(page);
    const msg = type === 'broadcast' ? payload : Object.fromEntries([...peers.values()].map(meta => [meta.c, [meta]]));
    for (const peer of peers.keys()) {
      if (type === 'broadcast' && page === peer) continue;
      peer.evaluate(([t, kind, data]) => window.receiveLocal?.(t, kind, data),
        [topic, type === 'broadcast' ? type : 'presence', msg]).catch(() => {});
    }
  }
  return {
    db,
    async install(ctx, origin) {
      const id = randomUUID();
      await db.query('insert into auth.users values ($1)', [id]);
      await ctx.addInitScript(config => { window.AOTD_SUPABASE = config; }, { url: origin, key: id });
      await ctx.exposeBinding('sendLocal', send);
      await ctx.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin) {
          const fn = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
          return fn ? rpc(route, id, fn[1]) : route.continue();
        }
        if (/^https:\/\/(esm.sh|cdn.jsdelivr.net)\//.test(url.href) && url.pathname.includes('@supabase/supabase-js'))
          return route.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': origin }, body: 'export ' + createClient.toString() });
        return route.abort();
      });
    },
    close: () => db.close(),
  };
}
