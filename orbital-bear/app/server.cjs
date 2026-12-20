// Orbital Bear: one server for every bear model.
//   /            the studio shell with the model selector
//   /overlay     the OBS Browser Source; always shows the selected model
//   /m/<id>/     a model's own studio page;  /m/<id>/overlay its overlay page
// Each model's studio posts its face/body state to /state and its overlay listens on /events.
// The two are matched up by which model's page made the request, so models never mix.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 4848;
const HERE = __dirname;
const MODELS = {
  '3d':       { name: '3D full body',     dir: HERE,                                index: 'index.html', overlay: 'overlay.html',      blurb: 'Rigged 3D bear. Arms, torso, legs and face follow the webcam.' },
  'puppet':   { name: 'Layered puppet',   dir: path.join(HERE, 'models/puppet'),   index: 'index.html', overlay: 'overlay.html', blurb: 'Painted bust with real mouth shapes, eye glances, brows and springy ears.' },
  'toon':     { name: 'Toon',             dir: path.join(HERE, 'models/toon'),     index: 'index.html', overlay: 'overlay.html', blurb: 'Cartoon bear with big reactions on keys 1 to 5 and an AFK visor.' },
  'cutout':   { name: 'Full-body cutout', dir: path.join(HERE, 'models/cutout'), index: 'index.html', overlay: 'overlay.html', blurb: 'Flat jointed puppet with arm and leg tracking.' },
  'photo':    { name: 'Photo bust',       dir: HERE,                                index: 'flat.html',  overlay: 'flat-overlay.html', blurb: 'The first version: painted bust that leans and talks.' },
  'amanita':  { name: 'Amanita',         dir: path.join(HERE, 'models/amanita'),  index: 'index.html', overlay: 'overlay.html', blurb: 'A friendly red-capped mushroom with a tracked face.' },
  'signal':   { name: 'Signal',           dir: path.join(HERE, 'models/signal'),   index: 'index.html', overlay: 'overlay.html', blurb: 'A tiny CRT robot with a glowing, expressive face.' },
};
for (const id of Object.keys(MODELS)) if (!fs.existsSync(path.join(MODELS[id].dir, MODELS[id].index))) delete MODELS[id];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const SAVE = path.join(HERE, '.selected');
let selected = '3d';
try { const s = fs.readFileSync(SAVE, 'utf8').trim(); if (MODELS[s]) selected = s; } catch {}
if (!MODELS[selected]) selected = Object.keys(MODELS)[0];

const channels = {};          // model id -> { last, clients }
const chan = (id) => (channels[id] ||= { last: '{}', clients: new Set() });
const pickers = new Set();    // pages waiting to hear about a model change
const modelOf = (req) => { const m = /\/m\/([\w-]+)\//.exec(req.headers.referer || ''); return m && MODELS[m[1]] ? m[1] : selected; };
const sse = (res) => res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });

function sendFile(res, file, root) {
  file = path.normalize(file);
  if (!file.startsWith(path.normalize(root))) return res.writeHead(403).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end('not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);

  if (p === '/events') {
    const c = chan(modelOf(req)); sse(res); res.write(`data: ${c.last}\n\n`);
    c.clients.add(res); req.on('close', () => c.clients.delete(res)); return;
  }
  if (p === '/state' && req.method === 'POST') {
    const c = chan(modelOf(req)); let body = '';
    req.on('data', (d) => { body += d; if (body.length > 16384) req.destroy(); });
    req.on('end', () => { try { JSON.parse(body); c.last = body; for (const r of c.clients) r.write(`data: ${body}\n\n`); } catch {} res.writeHead(204).end(); });
    return;
  }
  if (p === '/models') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify({ selected, models: Object.entries(MODELS).map(([id, m]) => ({ id, name: m.name, blurb: m.blurb })) }));
  }
  if (p === '/select' && req.method === 'POST') {
    const id = url.searchParams.get('id');
    if (!MODELS[id]) return res.writeHead(400).end('unknown model');
    selected = id; fs.writeFile(SAVE, id, () => {});
    for (const r of pickers) r.write(`data: ${id}\n\n`);
    return res.writeHead(204).end();
  }
  if (p === '/selected-events') {
    sse(res); res.write(`data: ${selected}\n\n`); pickers.add(res); req.on('close', () => pickers.delete(res)); return;
  }
  if (p === '/') return sendFile(res, path.join(HERE, 'studio.html'), HERE);
  if (p === '/shared/tracking-recovery.mjs') return sendFile(res, path.join(HERE, 'tracking-recovery.mjs'), HERE);
  if (p === '/overlay') return sendFile(res, path.join(HERE, 'overlay-shell.html'), HERE);

  const m = /^\/m\/([\w-]+)(\/.*)?$/.exec(p);
  if (m && MODELS[m[1]]) {
    const model = MODELS[m[1]], rest = m[2];
    if (!rest) { res.writeHead(302, { Location: `/m/${m[1]}/` }); return res.end(); }
    if (rest === '/') return sendFile(res, path.join(model.dir, model.index), model.dir);
    if (rest === '/overlay') return sendFile(res, path.join(model.dir, model.overlay), model.dir);
    return sendFile(res, path.join(model.dir, rest), model.dir);
  }
  res.writeHead(404).end('not found');
}).listen(PORT, '127.0.0.1', () => {
  if (process.platform === 'darwin' && process.argv.includes('--open-chrome')) {
    const { spawn } = require('child_process');
    const browser = spawn('/usr/bin/open', ['-a', 'Google Chrome', `http://localhost:${PORT}/`], { stdio: 'ignore' });
    const manual = () => console.log(`Chrome did not open. Open http://localhost:${PORT}/ in Chrome manually.`);
    browser.once('error', manual);
    browser.once('exit', (code) => { if (code !== 0) manual(); });
  }
  console.log(`Orbital Bear is up with ${Object.keys(MODELS).length} models.\n  Studio (open in Chrome):   http://localhost:${PORT}/\n  OBS Browser Source URL:    http://localhost:${PORT}/overlay`);
});
