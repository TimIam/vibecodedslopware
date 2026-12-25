import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../app/server.cjs', import.meta.url)), PORT = 4893; let proc, dir;
const start = (port, data, wait = true) => new Promise((resolve) => { const p = spawn(process.execPath, [FILE], { env: { ...process.env, PORT: String(port), ORBITAL_BEAR_DATA: data }, stdio: 'pipe' }); p.text = ''; p.stdout.on('data', (d) => { p.text += d; if (wait) resolve(p); }); p.stderr.on('data', (d) => { p.text += d; }); p.once('exit', (c) => { p.code = c; resolve(p); }); });
const ask = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => { const r = http.request({ host: '127.0.0.1', port: PORT, path, method, headers: { host: `localhost:${PORT}`, ...headers } }, (res) => { let s = ''; res.on('data', (d) => (s += d)); res.on('end', () => resolve({ code: res.statusCode, text: s, headers: res.headers })); }); r.on('error', reject); r.end(body); });
const listen = (as) => new Promise((resolve) => { const c = { got: [] }; c.req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/events?as=' + as, headers: { host: `localhost:${PORT}` } }, (res) => { let b = ''; res.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = /event: (\w+)\ndata: (.*)/.exec(b.slice(0, i)); b = b.slice(i + 2); if (m) c.got.push([m[1], JSON.parse(m[2])]); } if (c.got.length) resolve(c); }); }); c.req.on('error', () => {}); c.last = (n) => c.got.filter((g) => g[0] === n).pop()?.[1]; });
const soon = async (f) => { for (let i = 0; i < 60; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 25)); } return false; };

before(async () => { dir = mkdtempSync(join(tmpdir(), 'orbital-')); writeFileSync(join(dir, '.selected'), 'photo'); proc = await start(PORT, dir); });
after(() => { proc.kill(); rmSync(dir, { recursive: true, force: true }); });

test('serves the studio, the overlay and nothing it should not', async () => {
  assert.equal((await ask('/')).code, 200); assert.match((await ask('/overlay')).text, /createStage/); assert.equal((await ask('/core/stage.js')).headers['content-type'], 'text/javascript');
  for (const p of ['/server.cjs', '/.selected', '/../server.cjs', '/core/../server.cjs', '/core/%2e%2e/server.cjs', '/core/..%5cserver.cjs', '/README-FIRST.txt', '/nope', '/models/']) assert.equal((await ask(p)).code, 404, p);
  const tag = (await ask('/studio.css')).headers.etag; assert.equal((await ask('/studio.css', { headers: { 'if-none-match': tag } })).code, 304);
});
test('a choice saved by version 1 carries over', async () => { assert.equal(JSON.parse((await ask('/api/hello')).text).model, 'puppet'); });
test('bad requests cannot bring it down', async () => {
  assert.equal((await ask('/%')).code, 400); assert.equal((await ask('/api/state?id=1', { method: 'POST', body: '{oops' })).code >= 400, true); await ask('/api/state?id=1', { method: 'POST', body: 'x'.repeat(60000) }).catch(() => {}); assert.equal((await ask('/', { method: 'DELETE' })).code, 405);
  await new Promise((r) => { const s = net.connect(PORT, '127.0.0.1', () => s.end('garbage\r\n\r\n')); s.on('close', r); s.on('error', r); s.resume(); }); assert.equal((await ask('/api/hello')).code, 200);
});
test('other web sites cannot reach it', async () => {
  for (const headers of [{ origin: 'https://evil.example' }, { host: 'evil.example' }, { host: `evil.example:${PORT}` }, { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors' }, { origin: 'null' }]) { assert.equal((await ask('/do/toon', { headers })).code, 403, JSON.stringify(headers)); assert.equal((await ask('/api/model?id=toon', { method: 'POST', headers })).code, 403); }
  assert.equal((await ask('/api/model?id=cub', { method: 'POST', headers: { origin: `http://localhost:${PORT}`, 'sec-fetch-site': 'same-origin' } })).code, 204);
});
test('the newest studio drives, the overlay hears it, buttons reach it', async () => {
  const obs = await listen('overlay'), a = await listen('studio'), b = await listen('studio'); const ida = a.last('hello').id, idb = b.last('hello').id; const say = (id, s) => ask('/api/state?id=' + id, { method: 'POST', body: JSON.stringify(s) });
  assert.equal((await say(ida, { yaw: 1 })).code, 409); assert.equal((await say(idb, { yaw: 0.5 })).code, 204); assert.ok(await soon(() => obs.last('state')?.yaw === 0.5)); assert.ok(await soon(() => b.last('status')?.overlays === 1 && b.last('status').lead === idb));
  assert.equal((await ask('/do/happy')).code, 200); assert.ok(await soon(() => b.last('action')?.do === 'happy')); assert.equal(a.last('action'), undefined); assert.equal((await ask('/do/fly')).code, 404);
  assert.equal((await ask('/do/signal')).code, 200); assert.ok(await soon(() => obs.last('model')?.id === 'signal')); assert.equal(readFileSync(join(dir, '.selected'), 'utf8'), 'signal');
  const late = await listen('overlay'); assert.ok(await soon(() => late.last('state')?.yaw === 0.5), 'a refreshed overlay catches up'); b.req.destroy(); assert.ok(await soon(() => a.last('status')?.lead === ida)); assert.equal((await say(ida, { yaw: 0 })).code, 204); for (const c of [obs, a, late]) c.req.destroy();
  assert.ok(await soon(() => true)); await new Promise((r) => setTimeout(r, 60)); assert.equal((await ask('/do/happy')).code, 503);
});
test('the studio learns the shape of the OBS source, and when OBS runs an old page', async () => {
  const s = await listen('studio'), old = await listen('overlay'); assert.ok(await soon(() => s.last('status')?.old === 1 && s.last('status').view === null));
  const { version } = JSON.parse((await ask('/api/hello')).text), now = await listen(`overlay&v=${version}&w=1920&h=1080`); assert.ok(await soon(() => s.last('status')?.view?.join() === '1920,1080' && s.last('status').old === 1));
  old.req.destroy(); assert.ok(await soon(() => s.last('status')?.old === 0)); const odd = await listen(`overlay&v=${version}&w=x&h=-4`); assert.ok(await soon(() => s.last('status')?.overlays === 2)); assert.deepEqual(s.last('status').view, [1920, 1080]); for (const c of [s, now, odd]) c.req.destroy();
});
test('starting it twice says so instead of crashing, and a busy port is explained', async () => {
  const again = await start(PORT, dir, false); assert.equal(again.code, 0, again.text); assert.match(again.text, /already running/);
  const other = http.createServer((q, r) => r.end('hi')).listen(4894, '127.0.0.1'); await new Promise((r) => other.once('listening', r)); const busy = await start(4894, dir, false); other.close(); assert.equal(busy.code, 1); assert.match(busy.text, /port 4894/);
});
