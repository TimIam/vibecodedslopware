// The Freezer Aisle's monsters alive: each is stood some way off and left to its own devices. A strip of pictures, and how far a planted foot slides.
//   node tools/art/freezer-film.mjs --out <dir> [--mons a,b] [--over <dir>] (as in freezer-shots.mjs) [--mode third|classic|first] [--dist 7] [--secs 3] [--every 0.25] [--scale 0.5] [--at boss|den|...] [--lead 4.4 (its true speed over the floor while it is led)] [--walk 1.2 (first led past at 4.4 m/s for so long)]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), out = path.resolve(opt('out', 'freezer-film')), over = opt('over', null) && path.resolve(opt('over')); fs.mkdirSync(out, { recursive: true });
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const isFile = f => fs.existsSync(f) && fs.statSync(f).isFile();
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(root)) return r.writeHead(404).end(); const g = over && path.join(over, path.relative(root, f)); if (g && isFile(g)) f = g; if (!types[path.extname(f)] || !isFile(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)], 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 900, height: 700 } }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('ERROR', e.message); });
await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
await p.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls: 'butcher', ruleset: 'pve' }); A.closeModals(); A.setLevel(30); A.teleport('dungeon', { dungeon: 'dun_freezer_aisle', seed: '7' }); A.freeze(true); await A.env.S.caveReady; });
await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
for (const mon of String(opt('mons', 'glacial_skitterer,freezer_frostling,icebound_cultist,freezer_yeti')).split(',')) {
  const id = await p.evaluate(async ({ mon, dist, mode, at }) => {
    const A = window.__ad, G = A.G, F = await import('/aisle-of-the-damned/js/fight.js'), Wd = await import('/aisle-of-the-damned/js/world.js'), r = G.floor.rooms.find(r => r.type === at) || G.floor.rooms.at(-1);
    F.prune(G.world, e => e === G.hero); G.hero.x = r.cx; G.hero.z = r.cz; A.heal(); const yaw = Math.PI / 4; A.camMode(mode, mode === 'classic' ? null : yaw); A.closeModals();
    const m = F.makeMonster(G.world, Wd.MONSTERS.find(q => q.id === mon), { x: r.cx - Math.sin(yaw) * dist, z: r.cz - Math.cos(yaw) * dist, level: 25 }); m.face = yaw; m.maxHp = m.hp = 1e6; m.__t = m.team; m.team = G.hero.team; m.aggroR = 0; window.requestAnimationFrame = () => 0;      // no frames but ours: the game's own would run the clips on the wall clock
    for (let i = 0; i < 40; i++) { A.render(); await new Promise(r => setTimeout(r, 60)); } return m.id;
  }, { mon, dist: +opt('dist', 7), mode: opt('mode', 'third'), at: opt('at', 'boss') });
  const pics = [], every = +opt('every', 0.25), log = [];
  for (let t = 0; t < +opt('secs', 3); t += every) {
    const s = await p.evaluate(({ id, every, t, walk, lead, kill }) => {
      const A = window.__ad, G = A.G, m = G.world.ents.find(e => e.id === id), o = A.objOf('e' + id); if (t >= kill && !m.dead) { m.dead = true; m.hp = 0; } /* --kill s: it dies there */ if (t >= walk && t >= every) { m.team = m.__t; m.aggroR = 40; m.hp = Math.min(m.hp, m.maxHp - 1); m.target = m.target || G.hero.id; if (m.__s) { m.speed = m.__s; m.ai = m.__ai; m.__s = 0; } } else if (t < walk && !m.__s) { m.__s = m.speed; m.__ai = m.ai; m.speed = 0; m.ai = 'scripted'; } A.heal(); const S = [];
      let R = o; while (R.parent) R = R.parent; R.onBeforeRender = () => { const h = A.heroObj?.(); if (h) h.visible = false; };
      for (let i = 0; i < Math.round(every * 60); i++) { if (t < walk) { m.x += Math.sin(m.face = Math.PI / 4) * lead / 60; m.z += Math.cos(m.face) * lead / 60; } A.step(1000 / 60); o.updateMatrixWorld(true); const q = {}; o.traverse(b => { if (b.isBone && /^foot/.test(b.name)) { const e = b.matrixWorld.elements; q[b.name] = [e[12], e[13], e[14]]; } }); S.push({ clip: o.userData.anim?.st || '', spd: o.userData.anim?.spd, x: m.x, z: m.z, q }); }
      return S;
    }, { id, every, t, walk: +opt("walk", 0), lead: +opt("lead", 4.4), kill: +opt("kill", 1e9) }); log.push(...s); pics.push([`${mon} ${(t + every).toFixed(2)} s ${s.at(-1).clip} ${(+s.at(-1).spd).toFixed(1)} m/s`, await p.screenshot({ clip: { x: 225, y: 100, width: 450, height: 400 } })]);
  }
  // slide: how fast a foot travels over the floor while it is at its lowest
  const mv = log.filter(s => s.clip === 'move' && s.spd > 0.8), feet = Object.keys(log[0].q), sl = [], ln = [];
  for (const f of feet) { const lo = mv.map(s => s.q[f][1]).sort((x, y) => x - y)[mv.length >> 2] ?? 0; /* the height it stands at, not the frame in which it lands */ for (let i = 1; i < mv.length; i++) { const A = mv[i - 1].q[f], B = mv[i].q[f]; if (Math.abs(A[1] - lo) < 0.012 && Math.abs(B[1] - lo) < 0.012) sl.push(Math.hypot(B[0] - A[0], B[2] - A[2]) * 60); } }
  const med = v => v.sort((x, y) => x - y)[v.length >> 1]; const runs = []; for (const s of log) runs.at(-1)?.[0] === s.clip ? runs.at(-1)[1]++ : runs.push([s.clip, 1]);
  console.log(mon, 'clips', runs.map(r => r[0] + ' ' + (r[1] / 60).toFixed(2)).join(' > '), '| speed', med(mv.map(s => s.spd))?.toFixed(2), 'm/s | planted foot slides', med(sl)?.toFixed(2), 'm/s');
  const s = await b.newPage({ viewport: { width: 1500, height: 300 } }); await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${opt('cols', 4)},1fr);gap:3px;background:#222;font:12px sans-serif;color:#fff">${pics.map(([f, d]) => `<div>${f}<br><img style="width:100%" src="data:image/png;base64,${d.toString('base64')}"></div>`).join('')}`); await s.screenshot({ path: path.join(out, `film-${mon}.png`), fullPage: true }); await s.close();
}
console.log(bad ? bad + ' problems' : 'no errors'); await b.close(); server.close(); process.exit(0);
