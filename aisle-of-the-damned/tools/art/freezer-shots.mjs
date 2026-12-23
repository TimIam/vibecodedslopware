// The Freezer Aisle's pack in the real game: one monster (or a row of them) stood in front of the hero, held in one clip at one moment.
//   node tools/art/freezer-shots.mjs --out <dir> [--mons freezer_frostling,freezer_yeti,...] [--clips idle:0.3,attack:0.42] [--mode classic|third|first]
//        [--dist 3] [--turn 20] (degrees off facing you; --clips death:1@90 turns one picture) [--row] (all in one picture) [--gap 2.2] [--clip x,y,w,h] [--gfx high] [--sheet name.png --cols 4] (all the pictures in one) [--portraits] (the target frame of each, --size 1280x720)
//        [--over <dir>] (a folder laid over the repo: the finished cave from another branch) [--grey] (greyscale sheet) [--at start|den|gulf|boss]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), out = path.resolve(opt('out', 'freezer-shots')); fs.mkdirSync(out, { recursive: true });
const over = opt('over', null) && path.resolve(opt('over'));
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (over) { const g = path.join(over, path.relative(root, f)); if (fs.existsSync(g) && fs.statSync(g).isFile()) return r.writeHead(200, { 'content-type': types[path.extname(g)], 'cache-control': 'no-store' }), fs.createReadStream(g).pipe(r); } if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)], 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const [W, H] = String(opt('size', '900x700')).split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: W, height: H } }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('ERROR', e.message); }); p.on('console', m => { const t = m.text(); if (/error|warn/.test(m.type()) && !/404/.test(t)) { bad++; console.log(m.type(), t.slice(0, 1500)); } });
try {
  await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await p.evaluate(async g => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls: 'butcher', ruleset: 'pve' }); A.closeModals(); A.setLevel(30); if (g) A.env.setQuality?.(g); A.teleport('dungeon', { dungeon: 'dun_freezer_aisle', seed: '7' }); A.freeze(true); await A.env.S.caveReady; }, opt('gfx', null));
  if (!opt('portraits', false)) await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
  const mons = String(opt('mons', 'freezer_frostling,freezer_yeti,icebound_cultist,glacial_skitterer')).split(','), mode = opt('mode', 'third');
  const ids = await p.evaluate(async ({ mons, mode, dist, gap, turn, row, at }) => {
    const A = window.__ad, G = A.G, F = await import('/aisle-of-the-damned/js/fight.js'), Wd = await import('/aisle-of-the-damned/js/world.js');
    const r = G.floor.rooms.find(r => r.type === at) || G.floor.rooms.at(-1); F.prune(G.world, e => e.team === G.hero.team); G.hero.x = r.cx; G.hero.z = r.cz;
    const yaw = Math.PI / 4; A.camMode(mode, mode === 'classic' ? null : yaw); A.closeModals();
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    return mons.map((id, i) => { const u = row ? (i - (mons.length - 1) / 2) * gap : 0, x = G.hero.x + fx * dist + sx * u, z = G.hero.z + fz * dist + sz * u;
      const m = F.makeMonster(G.world, Wd.MONSTERS.find(m => m.id === id), { x, z, level: 25 }); m.face = yaw + turn * Math.PI / 180; m.aggroR = 0; m.ai = 'scripted'; m.speed = 0; m.home2 = [x, z]; return m.id; });
  }, { mons, mode, dist: +opt('dist', 4), gap: +opt('gap', 2.2), turn: +opt('turn', 18), row: !!opt('row', false), at: opt('at', 'boss') });
  await p.evaluate(async () => { const { surfaceState } = await import('/aisle-of-the-damned/js/surfaces.js'); for (let i = 0; i < 60; i++) { window.__ad.render(); await new Promise(r => setTimeout(r, 60)); if (i > 25 && surfaceState().ready) break; } });
  const pics = [], shot = async f => { const c = opt('clip', null); pics.push([f, await p.screenshot({ path: path.join(out, f), ...(c ? { clip: Object.fromEntries(c.split(',').map((v, i) => [['x', 'y', 'width', 'height'][i], +v])) } : {}) })]); };
  if (opt('portraits', false)) for (let i = 0; i < ids.length; i++) { await p.evaluate(id => window.__ad.target(id), ids[i]); await p.waitForTimeout(2600); pics.push([mons[i], await p.screenshot({ path: path.join(out, `portrait-${mons[i]}.png`), clip: { x: 490, y: 5, width: 300, height: 170 } })]); }
  else for (const cl of String(opt('clips', 'idle:0.3')).split(',')) for (let i = 0; i < (opt('row', false) ? 1 : mons.length); i++) {
    const [what, tn] = cl.split('@'), [name, t] = what.split(':');
    if (tn) await p.evaluate(({ ids, tn }) => { const A = window.__ad; for (const id of ids) A.G.world.ents.find(e => e.id === id).face = Math.PI / 4 + tn * Math.PI / 180; for (let k = 0; k < 30; k++) A.render(); }, { ids, tn: +tn });
    const ok = await p.evaluate(({ ids, i, row, name, t, hero }) => {
      const A = window.__ad, G = A.G; let n = 0;
      const pose = () => ids.forEach((id, k) => { const e = G.world.ents.find(e => e.id === id), o = A.objOf('e' + id); if (!o) return; const on = row || k === i; o.visible = on; if (!on) return;
        const c = o.userData.clips?.[name] || o.userData.clips?.idle; if (!c) return; n++; for (const q of Object.values(o.userData.clips)) { q.stop(); q.enabled = true; } c.reset(); c.setEffectiveWeight(1); c.play(); c.time = c.getClip().duration * t; (name === 'wait' ? c.timeScale = 1e-6 : c.paused = true); const mx = c.getMixer(); mx.update(0); });
            window.__pose = () => { pose(); const h2 = A.heroObj?.(); if (h2 && !hero) h2.visible = false; }; pose(); return n;
    }, { ids, i, row: !!opt('row', false), name, t: +t || 0, hero: !!opt('hero', false) });
    // the game's own frame would move the clip on: draw once more with the pose put back right before three draws
    await p.evaluate(() => { const A = window.__ad; let S = A.objOf('e' + A.G.hero.id); while (S.parent) S = S.parent; S.onBeforeRender = () => window.__pose(); A.render(); A.render(); });
    const f = `${mode}-${opt('row', false) ? 'row' : mons[i]}-${name}${t || ''}${tn ? '@' + tn : ''}.png`; await shot(f); console.log(f, ok);
  }
  if (opt('sheet', null)) { const s = await b.newPage({ viewport: { width: 1500, height: 400 } }); await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${opt('cols', 4)},1fr);gap:3px;background:#222;font:12px sans-serif;color:#fff${opt('grey', false) ? ';filter:grayscale(1)' : ''}">${pics.map(([f, d]) => `<div>${f}<br><img style="width:100%" src="data:image/png;base64,${d.toString('base64')}"></div>`).join('')}`); await s.screenshot({ path: path.join(out, opt('sheet')), fullPage: true }); }
} catch (e) { bad++; console.log('FAILED', e.message); }
console.log(bad ? bad + ' problems' : 'no errors'); await b.close(); server.close(); process.exit(bad ? 1 : 0);
