// Plays each dungeon's special ground in the real game with a script and takes pictures while it happens.
//   node tools/hazards-check.mjs --d ice,mud --out <dir> [--modes classic,third,first] [--seed 3] [--size 1000x640]
// --hud: one more picture with the whole screen: the buff row and the tip for that ground.
// --d: ice, bridge, wax, mud, lint, embers, spores, bones. Prints what the run measured, page errors, and exits 1 on a failed check.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.resolve(opt('out', 'hazard-shots')); fs.mkdirSync(out, { recursive: true });
const D = { ice: 'dun_freezer_aisle', bridge: 'dun_freezer_aisle', wax: 'raid_grand_closing', mud: 'dun_root_cellar', lint: 'dun_lost_and_found', embers: 'dun_ember_warehouse', spores: 'dun_fungal_deeps', bones: 'dun_bone_pantry' };
const list = opt('d', Object.keys(D).join(',')).split(','), modes = opt('modes', 'classic').split(','), seed = +opt('seed', 3), [W, H] = opt('size', '1000x640').split('x').map(Number);
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: W, height: H } }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('ERROR', e.message, (e.stack || '').split('\n')[1]); }); p.on('console', m => { const t = m.text(); if (/^tip that/.test(t)) console.log('     ' + t); if (/error|warn/.test(m.type()) && !/404/.test(t)) { bad++; console.log(m.type(), t.slice(0, 1500)); } });
if (a.includes('--hud')) {      // tips are off in an automated browser; the general ones count as read, so what comes up is the ground's own
  const ids = [...fs.readFileSync(path.join(root, 'aisle-of-the-damned/js/ui-tutorial.js'), 'utf8').matchAll(/^ {2}\{ id: '(\w+)'/gm)].map(m => m[1]).filter(i => !i.startsWith('ground_'));
  await p.addInitScript(ids => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); localStorage.setItem('aotd.tips.v1', JSON.stringify(Object.fromEntries(ids.map(i => [i, 1])))); }, ids);
}
await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
await p.evaluate(async cls => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); A.setLevel(30); A.heal(); }, opt('cls', 'butcher'));

const play = async ({ kind, mode }) => {
  const A = window.__ad, G = A.G, Cave = await import('/aisle-of-the-damned/js/cave.js'), f = G.floor, h = G.hero, pics = [], log = [], num = {};
  const canvas = A.env.renderer?.domElement || document.querySelector('#view canvas') || document.querySelector('canvas');
  // the middle of the biggest patch of the special ground, and the longest straight way over it
  const mid = () => { let best = null, bv = 0; for (let k = 0; k < f.surf.length; k += 1) { const x = f.ox + (k % f.w) * 0.5, z = f.oz + Math.floor(k / f.w) * 0.5, v = Math.min(f.surf[k], f.walk[k] - 0.4, 3); if (v <= Math.max(0.4, bv - 0.01) || f.busy.some(q => Math.hypot(x - q[0], z - q[1]) < q[2] + 2)) continue; if (v > bv) { bv = v; best = [x, z]; } } return best; };
  const way = (x, z, far = 14) => { let b = null, bl = 0; for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2; let l = 0; while (l < far && Cave.walkAt(f, x + Math.sin(a) * l, z + Math.cos(a) * l) > 0.7) l += 0.25; if (l > bl) { bl = l; b = a; } } return [b, bl]; };
  const quiet = () => { const E = G.world.ents; for (let i = E.length; i--;) if (E[i].team !== h.team) E.splice(i, 1); };   // (in place: world.ents and world.entities are one array)
  const put = (x, z) => { h.x = x; h.z = z; h.hp = h.maxHp; h.cc = {}; G.moveTo = null; G.haz.bodies.clear(); G.haz.step(1 / 60); A.step(17); };
  const run = (secs, dir = null, each) => { for (let k = 0, n = Math.round(secs * 60); k < n; k++) { const d = typeof dir === 'function' ? dir() : dir; G.input.dx = d == null ? 0 : Math.sin(d); G.input.dz = d == null ? 0 : Math.cos(d); A.step(17); for (const e of G.world.fx) if (e.type === 'ground' || e.type === 'dmg') log.push({ ...e }); each?.(k / 60); } G.input.dx = G.input.dz = 0; };
  // the way a player dashes: the skill's own key, between two steps of the game. What it set off must reach G.fx (vfx.js and audio.js read that)
  const dash = () => {
    const i = G.abilityList().findIndex(q => q.leapBack || q.dash), m = spare, off = (G.abilityList()[i].minRange || 1) + 1; const at = [h.x, h.z];
    if (m) { if (!G.world.ents.includes(m)) G.world.ents.push(m); m.x = h.x + Math.sin(dir) * off; m.z = h.z + Math.cos(dir) * off; m.ai = 'scripted'; m.sleeping = false; G.target = m; }
    h.res.cur = h.res.max; h.cooldowns = {}; h.face = dir; const T = G.time;
    for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { key: String(i + 1), code: 'Digit' + (i + 1), bubbles: true }));
    num.dashed = +Math.hypot(h.x - at[0], h.z - at[1]).toFixed(1); A.step(17); num.dashFx = G.fx.filter(e => e.type === 'ground' && e.t >= T && ['dash', 'free', 'douse'].includes(e.what)).map(e => e.what).join();
  };
  const spare = G.world.ents.find(e => e.kind === 'monster' && e.alive && !e.boss && !e.dungeonBoss);
  const snap = name => { A.render(); pics.push([name, canvas.toDataURL('image/jpeg', 0.92)]); };
  const cam = yaw => { A.camMode(mode, mode === 'classic' ? null : yaw); A.render(); };
  const mon = (def, x, z, more) => { const m = G.world.ents.find(e => e.kind === 'monster' && e.alive && !e.boss && !e.used); if (m) { m.used = true; m.x = x; m.z = z; m.home = [x, z]; m.sleeping = false; Object.assign(m, more); } return m; };
  const count = w => log.filter(e => e.what === w).length;
  let [x, z] = mid(), [dir, len] = way(x, z); const sx = x - Math.sin(dir) * 2, sz = z - Math.cos(dir) * 2;
  if (Cave.walkAt(f, sx, sz) > 0.6 && (kind !== 'embers' || Cave.sample(f, f.surf, sx, sz) > 0.3)) {      // (who stands still to be burnt has to stand on the embers) x = sx; z = sz; len += 2; }
  num.patch = [+x.toFixed(1), +z.toFixed(1), +len.toFixed(1)];
  switch (kind) {
    case 'ice': case 'wax': {
      quiet(); put(x, z); cam(dir + Math.PI); run(0.75, dir); snap('run'); const x0 = h.x, z0 = h.z; let ts = 0;
      run(0.28, dir + Math.PI * 0.55); snap('drift'); num.skid = +(h.skid || 0).toFixed(2); run(0.5, dir + Math.PI * 0.55); snap('drift2');
      put(x, z); run(0.8, dir); const y0 = h.x, w0 = h.z; run(0.25, null); snap('letgo'); run(2, null, () => { const b = G.haz.body(h); if (Math.hypot(b.vx, b.vz) > 0.1) ts += 1 / 60; }); num.stop = +Math.hypot(h.x - y0, h.z - w0).toFixed(2); num.secs = +(ts + 0.25).toFixed(2);
      // into the nearest wall
      put(x, z); let a = dir, bl = 1e9; for (let k = 0; k < 24; k++) { const q = k / 24 * 6.283; let l = 0; while (l < 20 && Cave.walkAt(f, x + Math.sin(q) * l, z + Math.cos(q) * l) > 0.4) l += 0.2; const X = x + Math.sin(q) * l, Z = z + Math.cos(q) * l; if (l > 1.5 && l < bl && Cave.rockAt(f, X, Z) < 0.7) { bl = l; a = q; } }
      const n = log.length; run(2.4, a, () => { if (!num.bumped && log.slice(n).some(e => e.what === 'bump')) { num.bumped = true; } }); num.bumps = count('bump');
      put(x, z); run(4, a, function () { if (!this?.x && log.length && log[log.length - 1].what === 'bump' && !num.shot) { num.shot = 1; for (let i = 0; i < 4; i++) A.step(17); snap('bump'); } }.bind({}));
      // click-to-move there and back
      put(x, z); G.moveTo = { x: x + Math.sin(dir) * Math.min(8, len - 2), z: z + Math.cos(dir) * Math.min(8, len - 2) }; const g = { ...G.moveTo }; let tm = 0; while (G.moveTo && tm < 8) { A.step(17); tm += 1 / 60; } run(1); num.click = [+tm.toFixed(2), +Math.hypot(h.x - g.x, h.z - g.z).toFixed(2)];
      put(x, z); dash(); snap('dash'); run(0.25, null); snap('dash2'); const E = G.world.ents, si = E.indexOf(spare); if (si >= 0) E.splice(si, 1); G.target = null;
      if (kind === 'wax') {
        const c = G.haz.carts; num.carts = c.length;
        if (c[0]) { put(x, z); const C = c[0]; C.x = x + Math.sin(dir) * 1.6; C.z = z + Math.cos(dir) * 1.6; C.yaw = dir + 0.4; A.step(17); snap('cart'); run(0.55, dir); snap('shove'); const cx = C.x, cz = C.z; run(3); num.rolled = +C.dist.toFixed(1); }
      }
      break;
    }
    case 'bridge': {
      quiet(); const br = f.bridges.find(q => q.kind === 'clear'); if (!br) { num.none = true; break; }
      const d = Math.atan2(br.b[0] - br.a[0], br.b[1] - br.a[1]), L = Math.hypot(br.b[0] - br.a[0], br.b[1] - br.a[1]); let back = 0.5; while (back < 3 && Cave.bridgeAt(f, br.a[0] - Math.sin(d) * back, br.a[1] - Math.cos(d) * back, 0.2)) back += 0.1; put(br.a[0] - Math.sin(d) * back, br.a[1] - Math.cos(d) * back); log.length = 0; cam(d + Math.PI + 0.25); run(0.6, d); snap("on"); run(Math.min(2.4, L / 6 - 0.6), d); snap('across'); cam(d + 0.3); snap('back'); num.creak = count('creak'); num.prints = count('print'); break;
    }
    case 'mud': quiet(); put(x, z); cam(dir + Math.PI); { const q = [h.x, h.z]; run(1, dir); num.mudSpeed = +Math.hypot(h.x - q[0], h.z - q[1]).toFixed(2); } snap('wade'); dash(); { const q = [h.x, h.z]; run(0.2, dir); snap('free'); run(0.8, dir); num.freeSpeed = +Math.hypot(h.x - q[0], h.z - q[1]).toFixed(2); } break;
    case 'embers': { quiet(); put(x, z); cam(dir + Math.PI); run(0.5, null); snap('warn'); const hp = h.hp; num.before = log.filter(e => e.type === 'dmg').length; run(0.2, null); run(1.6, null); snap('burn'); num.lost = +((hp - h.hp) / h.maxHp * 100).toFixed(1); dash(); run(0.12, null); snap('douse'); break; }
    case 'spores': {
      const P = G.haz.puffs; num.puffs = P.length; const m = [0, 1, 2].map(() => mon()); quiet(); G.world.ents.push(...m.filter(Boolean));
      const q = P.reduce((b, q) => { const v = P.filter(o => Math.hypot(o.x - q.x, o.z - q.z) < 2.6).length + (Cave.walkAt(f, q.x, q.z) > 2 ? 1 : 0); return !b || v > b[1] ? [q, v] : b; }, null)[0];
      const a = way(q.x, q.z)[0]; m.forEach((e, i) => { if (e) { e.x = q.x + Math.sin(a + 0.5 * i) * 1.8; e.z = q.z + Math.cos(a + 0.5 * i) * 1.8; e.ai = 'scripted'; } });
      put(q.x - Math.sin(a) * 0.9 , q.z - Math.cos(a) * 0.9); cam(a + Math.PI); snap('ready'); run(0.7, null); snap('swell'); const hp = h.hp, mh = m.map(e => e?.hp); run(0.32, null); snap('burst'); run(0.9, null); snap('after'); num.me = +((hp - h.hp) / h.maxHp * 100).toFixed(1); num.mons = m.map((e, i) => e && +((mh[i] - e.hp) / e.maxHp * 100).toFixed(0)); break;
    }
    case 'bones': {
      const nap = G.world.ents.filter(e => e.sleeping); num.asleep = nap.length; num.packs = G.haz.naps; if (!nap.length) break;
      // a sleeper with bones near it
      let best = null; for (const m of nap) for (let k = 0; k < 40; k++) { const q = k * 0.7, d = 4 + k % 5, X = m.x + Math.sin(q) * d, Z = m.z + Math.cos(q) * d; if (Cave.surfaceAt(f, X, Z) === 'bones' && Cave.walkAt(f, X, Z) > 0.8) { const s = Cave.sample(f, f.surf, X, Z); if (!best || s > best[2]) best = [X, Z, s, m]; } }
      num.near = !!best; const [X, Z, , m] = best || [x, z, 0, nap[0]]; put(X, Z); if (!best) { m.x = x + 6; m.z = z; } const to = Math.atan2(m.x - h.x, m.z - h.z); cam(to + Math.PI);
      run(1.2, null); snap('asleep'); let t = 0; const s0 = h.x, s1 = h.z; run(0.9, () => (Math.floor((t += 1 / 60) / 0.3) % 2 ? to : to + Math.PI) + 1.57); snap('stir'); num.noise = +G.haz.noise.toFixed(2); num.stillAsleep = m.sleeping;
      run(1.6, () => (Math.floor((t += 1 / 60) / 0.3) % 2 ? to : to + Math.PI) + 1.57, () => { if (!m.sleeping && !num.w) { num.w = +t.toFixed(2); for (let i = 0; i < 6; i++) A.step(17); snap('wake'); } }); num.awake = !m.sleeping; break;
    }
    case 'lint': {
      const m = [0, 1, 2, 3].map(() => mon()); quiet(); put(x, z); cam(dir + Math.PI); let t = 0; run(1.3, () => Math.floor((t += 1 / 60) / 0.7) % 2 ? dir + Math.PI : dir); snap('wade'); run(2.8, () => Math.floor((t += 1 / 60) / 0.7) % 2 ? dir + Math.PI : dir); num.static = G.haz.body(h).charge; snap('charged');
      m.forEach((e, i) => { if (!e) return; const a = dir + (i - 1.5) * 0.4, d = 2 + i * 1.3; e.x = h.x + Math.sin(a) * d; e.z = h.z + Math.cos(a) * d; if (Cave.walkAt(f, e.x, e.z) < 0.5) { e.x = h.x + (i - 1); e.z = h.z + 1; } e.ai = 'scripted'; G.world.ents.push(e); }); A.step(17);
      const hp = m.map(e => e.hp); h.autoTarget = m[0].id; G.target = m[0]; run(3, null, () => { if (count('zap') && !num.z) { num.z = 1; for (let i = 0; i < 4; i++) A.step(17); snap('zap'); } }); num.zaps = count('zap'); num.hit = m.map((e, i) => Math.round(hp[i] - e.hp)); break;
    }
  }
  return { num, pics, under: G.haz.under, auras: h.auras.filter(q => q.ground).map(q => q.name + (q.stacks ? ' x' + q.stacks : '')) };
};
const need = { ice: n => n.dashFx === 'dash' && n.stop > 1 && n.stop < 3.6 && n.bumps > 0 && n.click[1] < 0.6, wax: n => n.dashFx === 'dash' && n.stop < 2.2 && n.carts > 0 && n.rolled > 5 && n.click[1] < 0.6, bridge: n => n.none || n.creak > 0 && n.prints > 5, mud: n => n.dashFx === 'free' && n.freeSpeed > n.mudSpeed * 1.3, embers: n => n.dashFx === 'douse' && n.before === 0 && n.lost > 1 && n.lost < 8, spores: n => n.me > 2 && n.me < 8 && n.mons.some(v => v > 3), bones: n => n.asleep > 0 && n.stillAsleep && n.awake, lint: n => n.static === 5 && n.zaps === 1 && n.hit.filter(v => v > 0).length > 1 };
let fails = 0;
for (const kind of list) for (const mode of modes) {
  await p.evaluate(({ d, seed }) => { const A = window.__ad; A.camMode('classic'); A.freeze(true); A.teleport('dungeon', { dungeon: d, seed }); A.closeModals(); A.render(); }, { d: D[kind], seed });
  await p.evaluate(async () => { const A = window.__ad; await A.env.S.caveReady; const { surfaceState } = await import('/aisle-of-the-damned/js/surfaces.js'); for (let i = 0; i < 80; i++) { A.render(); await new Promise(r => setTimeout(r, 120)); if (i > 6 && !surfaceState().waiting && !A.models.pending) break; } });
  const r = await p.evaluate(`(${play})(${JSON.stringify({ kind, mode })})`), ok = need[kind](r.num); if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', kind, mode, JSON.stringify(r.num), r.auras.join(', '));
  for (const [name, url] of r.pics) fs.writeFileSync(path.join(out, `${kind}-${mode}-${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  if (a.includes('--hud')) { await p.evaluate(async k => { const A = window.__ad, T = await import('/aisle-of-the-damned/js/ui-tutorial.js'); console.log('tip that came up by itself:', T.current()); T.force('ground_' + k);      // (the script plays slower than the clock: its own may have timed out)
    A.G.hero.cc = {}; for (let i = 0; i < 5; i++) { A.G.hero.hp = A.G.hero.maxHp; A.step(17); A.render(); await new Promise(r => setTimeout(r, 60)); } }, kind);
    const b = p.locator('.auras > *, #auras > *, [class*=aura]').first(); if (await b.count()) await b.hover({ timeout: 600 }).catch(() => { });
    await p.screenshot({ path: path.join(out, `${kind}-${mode}-hud.png`) }); }
}
await b.close(); server.close(); console.log(bad ? bad + ' problems on the page' : 'no page errors'); process.exit(bad || fails ? 1 : 0);
