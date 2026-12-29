// Orbital Bear's local server. No dependencies.
//   /                 the studio            /overlay    the OBS Browser Source
//   /do/<action>      a button for a Stream Deck or hotkey tool: happy, angry, shocked, sad, smug, pog, dance,
//                     helmet, afk, shades, recenter, next, a model id, or a piece of gear
//   /api/*            the link between the studio and the overlay
// It listens on this computer only, and refuses requests that come from other web sites.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');

const VERSION = '2.8.0', PORT = Number(process.env.PORT) || 4848, HERE = __dirname, URL_ = `http://localhost:${PORT}/`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.task': 'application/octet-stream' };
const PUBLIC = /^(index\.html|overlay\.html|studio\.(js|css)|(core|models|art|vendor)\/[\w./-]+)$/;
const ACTIONS = new Set(['happy', 'angry', 'shocked', 'sad', 'smug', 'none', 'pog', 'laugh', 'cry', 'nervous', 'dance', 'love', 'sleepy', 'helmet', 'afk', 'shades', 'recenter', 'next',
  'hat', 'prop', 'wear', 'bare', 'santa', // dress-up: the next piece in a slot, or everything off; then each piece (as in core/gear-list.js)
  'drover', 'outlaw', 'prospector', 'propeller', 'nosecone', 'dish', 'mustache', 'wheat', 'eyepatch', 'monocle', 'bandana', 'badge', 'poncho', 'jetpack']);
const MODELS = fs.readdirSync(path.join(HERE, 'models'), { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(HERE, 'models', d.name, 'avatar.js'))).map((d) => d.name);
const OLD = { photo: 'puppet', sprig: 'kirk' }; // earlier names

const SAVE = path.join(process.env.ORBITAL_BEAR_DATA || HERE, '.selected');
let model = MODELS.includes('3d') ? '3d' : MODELS[0];
try { const s = fs.readFileSync(SAVE, 'utf8').trim(), id = OLD[s] || s; if (MODELS.includes(id)) model = id; } catch {}

const clients = new Set(); // { res, as: 'overlay' | 'studio', id }
let lead = null, state = null, nextId = 1;
const send = (c, event, data) => { try { c.res.write(`event: ${event}\ndata: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`); } catch {} };
const all = (as, event, data) => { for (const c of clients) if (!as || c.as === as) send(c, event, data); };
// view: the shape of the newest OBS source. old: overlays still running an earlier version's page.
const status = () => { const o = [...clients].filter((c) => c.as === 'overlay'); return { overlays: o.length, old: o.filter((c) => c.v !== VERSION).length, view: o.filter((c) => c.view).pop()?.view ?? null, lead }; };
function select(id) { model = id; fs.writeFile(SAVE, id, () => {}); all(null, 'model', { id }); }

function body(req, limit) {
  return new Promise((resolve, reject) => {
    let s = ''; req.setEncoding('utf8');
    req.on('data', (d) => { s += d; if (s.length > limit) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } });
    req.on('end', () => resolve(s)); req.on('error', reject);
  });
}
// Only pages this server served, or tools on this computer, may talk to it.
function allowed(req) {
  const hosts = [`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`];
  if (!hosts.includes(req.headers.host)) return false;
  if (req.headers.origin && !hosts.some((h) => req.headers.origin === `http://${h}`)) return false;
  return !['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']) || req.headers['sec-fetch-mode'] === 'navigate';
}
function reply(res, code, text = '', type = 'text/plain; charset=utf-8') { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(text); }

function file(req, res, rel) {
  if (!PUBLIC.test(rel) || rel.split('/').includes('..')) return reply(res, 404, 'not found');
  const full = path.join(HERE, rel);
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return reply(res, 404, 'not found');
    const tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const head = { 'Content-Type': TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: tag, 'X-Content-Type-Options': 'nosniff' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
    res.writeHead(200, { ...head, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
  });
}

async function handle(req, res) {
  let p; const url = new URL(req.url, 'http://x');
  try { p = decodeURIComponent(url.pathname); } catch { return reply(res, 400, 'bad address'); }
  if (!allowed(req)) return reply(res, 403, 'Orbital Bear only answers this computer.');

  if (p === '/api/hello') return reply(res, 200, JSON.stringify({ app: 'orbital-bear', version: VERSION, model, models: MODELS, ...status() }), 'application/json');
  if (p === '/api/events') {
    const c = { res, as: url.searchParams.get('as') === 'studio' ? 'studio' : 'overlay', id: nextId++, v: url.searchParams.get('v'), view: null };
    const [w, h] = ['w', 'h'].map((k) => Number(url.searchParams.get(k))); if (w >= 16 && h >= 16 && w <= 16384 && h <= 16384) c.view = [w, h];
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    clients.add(c); if (c.as === 'studio') lead = c.id; // the newest studio window drives
    send(c, 'hello', { id: c.id, model, version: VERSION });
    if (c.as === 'overlay' && state) send(c, 'state', state); // his helmet and framing, even if the studio is closed
    all('studio', 'status', status());
    req.on('close', () => { clients.delete(c); if (lead === c.id) lead = [...clients].filter((x) => x.as === 'studio').pop()?.id ?? null; all('studio', 'status', status()); });
    return;
  }
  if (p === '/api/state' && req.method === 'POST') {
    const s = await body(req, 8192);
    if (Number(url.searchParams.get('id')) !== lead) return reply(res, 409);
    let v; try { v = JSON.parse(s); } catch { return reply(res, 400); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) return reply(res, 400);
    state = JSON.stringify(v); all('overlay', 'state', state);
    return reply(res, 204);
  }
  if (p === '/api/lead' && req.method === 'POST') { const id = Number(url.searchParams.get('id')); if ([...clients].some((c) => c.id === id && c.as === 'studio')) lead = id; all('studio', 'status', status()); return reply(res, 204); }
  if (p === '/api/model' && req.method === 'POST') { const id = url.searchParams.get('id'); if (!MODELS.includes(id)) return reply(res, 400, 'unknown model'); select(id); return reply(res, 204); }
  if (p.startsWith('/do/')) {
    const said = p.slice(4).toLowerCase(), a = OLD[said] || said;
    if (MODELS.includes(a)) { select(a); return reply(res, 200, `ok: ${a}`); }
    if (!ACTIONS.has(a)) return reply(res, 404, `unknown action. Try: ${[...ACTIONS, ...MODELS].join(', ')}`);
    if (![...clients].some((c) => c.as === 'studio')) return reply(res, 503, 'open the studio first');
    for (const c of clients) if (c.id === lead) send(c, 'action', { do: a });
    return reply(res, 200, `ok: ${a}`);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405);
  if (p === '/' || p === '/index.html') return file(req, res, 'index.html');
  if (p === '/overlay' || /^\/m\/[\w-]+\/overlay$/.test(p)) return p === '/overlay' ? file(req, res, 'overlay.html') : (res.writeHead(302, { Location: '/overlay' }), res.end());
  if (/^\/m\/[\w-]+\/?$/.test(p)) { res.writeHead(302, { Location: '/' }); return res.end(); }
  return file(req, res, p.slice(1));
}

function openBrowser() {
  const go = (cmd, args) => { try { const c = spawn(cmd, args, { stdio: 'ignore', detached: true }); c.on('error', () => {}); c.unref(); return c; } catch { return null; } };
  if (process.platform === 'win32') go('cmd', ['/c', 'start', '', URL_]);
  else if (process.platform === 'darwin') go('/usr/bin/open', ['-a', 'Google Chrome', URL_])?.once('exit', (code) => { if (code) go('/usr/bin/open', [URL_]); });
  else go('xdg-open', [URL_]);
}
const opening = process.argv.includes('--open') || process.argv.includes('--open-chrome');

const server = http.createServer((req, res) => {
  res.on('error', () => {});
  handle(req, res).catch((err) => { if (!res.headersSent) reply(res, err.code === 413 ? 413 : 500, err.code === 413 ? 'too large' : 'server error'); else res.destroy(); });
});
server.on('clientError', (err, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE') { console.error('Orbital Bear could not start: ' + err.message); process.exit(1); }
  http.get({ host: '127.0.0.1', port: PORT, path: '/api/hello', headers: { host: `localhost:${PORT}` }, timeout: 2000 }, (r) => {
    let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => {
      let ours = false; try { ours = JSON.parse(s).app === 'orbital-bear'; } catch {}
      if (ours) { console.log(`Orbital Bear is already running. Studio: ${URL_}`); if (opening) openBrowser(); process.exitCode = 0; }
      else taken();
    });
  }).on('error', taken).on('timeout', function () { this.destroy(); });
  function taken() { console.error(`Another program is using port ${PORT}. If it is an older Orbital Bear window, close it and try again.`); process.exitCode = 1; }
});
setInterval(() => { for (const c of clients) try { c.res.write(': still here\n\n'); } catch {} }, 15000).unref();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  ORBITAL BEAR ${VERSION}\n\n  Studio          ${URL_}\n  OBS source      ${URL_}overlay\n\n  Keep this window open while you stream. Close it to stop.\n`);
  if (opening) openBrowser();
});
