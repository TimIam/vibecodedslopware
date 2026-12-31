#!/usr/bin/env node
// A crowd on a real graphics card (js/simple.js): 60 players stand round the hero, and the nearest are drawn whole, the rest
// as simpler figures; whoever is targeted, swims or is all that is left becomes whole again; a simpler figure keeps its hat, its
// fading and its blows; nothing is left over after a change of place. Uses the GPU: not while somebody plays on this PC.
//
//   node aisle-of-the-damned/tools/crowd-check.mjs [--shots <dir>]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), at = process.argv.indexOf('--shots'), shots = at > 0 ? process.argv[at + 1] : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root)) { r.writeHead(403); return r.end(); } if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
let bad = 0; const errors = [], ok = (yes, what, more = '') => { console.log(yes ? 'ok  ' : 'BAD ', what, more); if (!yes) bad++; };
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/error/.test(m.type()) && !/404|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await p.goto(`http://localhost:${server.address().port}/aisle-of-the-damned/?seed=7&frozen&nointro=1&gfx=high`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
await p.evaluate(async () => {
  const A = window.__ad, G = A.G; await A.newChar({ name: 'Cleaver', cls: 'butcher', race: 'tuskling', ruleset: 'pve' }); A.closeModals(); A.setLevel(20); A.teleport('field', { zone: 'middling_wood' }); A.closeModals();
  const C = (await import('/aisle-of-the-damned/js/classes.js')).CLASS_IDS, R = ['hearthfolk', 'brassborn', 'glimmerfae', 'mosskin', 'tuskling'], { state } = await import('/aisle-of-the-damned/js/simple.js'), h = G.hero;
  window.peers = Array.from({ length: 60 }, (_, i) => { const r = 1.5 + 7 * Math.sqrt((i + 1) / 60), a = i * 2.4; return { id: 'b' + i, name: 'B' + i, cls: C[i % 10], race: R[(i * 3) % 5], real: true, zone: G.zoneId, x: h.x + Math.cos(a) * r, z: h.z + Math.sin(a) * r * 0.7, face: i }; });
  // half of them in siege gear, whose armour has a simple mesh of its own: it must not be taken for a part of the figure
  const { SIEGE_GEAR } = await import('/aisle-of-the-damned/js/siege/art/gear/index.js'), { classLook } = await import('/aisle-of-the-damned/js/chars.js'), wear = Object.entries(SIEGE_GEAR).filter(([, P]) => P.wear && P.slot !== 'ring');
  window.peers.forEach((q, i) => { if (i % 2) return; const L = classLook(q.cls, 4, i), [id, P] = wear[(i / 2) % wear.length]; L[P.slot] = { base: P.base || L[P.slot]?.base, rarity: 'legendary', level: 25, legendary: id }; q.look = L; });
  Object.defineProperty(G, 'others', { configurable: true, get: () => window.peers, set() { } });
  window.dressed = window.peers.slice(); const find = id => A.objOf('o' + id);
  window.run = async n => { for (let i = 0; i < n; i++) { h.hp = h.maxHp; A.step(17); A.render(); await new Promise(r => setTimeout(r, 25)); } };
  window.who = id => { const g = find(id), s = state(g), c = g?.userData.char; return !g ? null : { on: !!s?.on, was: s?.was, now: s?.now, drawn: (() => { let n = 0; g.traverse(o => { if (o.isMesh && o.name !== 'blob' && o.layers.mask && o.visible && o.parent.visible) n++; }); return n; })(), sig: c?.simple?.sig, op: c?.simple?.mat?.opacity, em: c?.simple?.mat?.emissive.getHex() }; };
  window.char = id => find(id).userData.char;
});
await p.evaluate(() => window.run(70));
const s1 = await p.evaluate(() => ({ s: window.__ad.crowd(), near: window.who('b0'), far: window.who('b59') }));
ok(s1.s.full === 16 && s1.s.simple >= 44 && !s1.s.waiting, 'the nearest 16 whole, the others simpler', JSON.stringify(s1.s));
ok(s1.near && !s1.near.on && s1.far?.on, 'near whole, far simple', JSON.stringify([s1.near, s1.far])); ok(s1.far?.now < s1.far?.was * 0.6, 'fewer triangles');
if (shots) await p.screenshot({ path: path.join(shots, 'crowd.png') });
const s2 = await p.evaluate(async () => { const c = window.char('b59'), before = window.who('b59').sig, hat = Object.keys(c.parts).find(k => /hat|helm|hood/.test(k) && c.parts[k][0].visible); if (!hat) return { hat }; for (const m of c.parts[hat]) m.visible = false; const M = c.simple.mesh; await window.__ad.render(); return { hat, before, after: c.simple.sig, tris: M.geometry.index.count / 3 }; });
ok(!s2.hat || s2.before !== s2.after, 'a hat that comes off comes off the simpler figure', JSON.stringify(s2));
const s3 = await p.evaluate(async () => { const A = window.__ad, c = window.char('b58'); for (const m of c.simple.list) { m.material.transparent = true; m.material.opacity = 0.4; m.material.emissive.setHex(0xff0000); } A.render(); const r = window.who('b58'); for (const m of c.simple.list) { m.material.transparent = false; m.material.opacity = 1; m.material.emissive.setHex(0); } A.render(); return [r, window.who('b58')]; });
ok(Math.abs(s3[0].op - 0.4) < 1e-6 && s3[0].em === 0xff0000 && s3[1].op === 1 && s3[1].em === 0, 'it fades and flashes with the whole one', JSON.stringify(s3));
const s4 = await p.evaluate(async () => { const A = window.__ad, c = window.char('b57'), n = window.who('b57').drawn; c.sw = c.sw || { fake: true }; A.crowd(); const { pick } = await import('/aisle-of-the-damned/js/simple.js'); let s = c.g; while (s.parent) s = s.parent; pick({ scene: s, camera: { isOrthographicCamera: true, position: c.g.position }, focus: A.G.hero, full: 16 }); const r = window.who('b57'); if (c.sw.fake) c.sw = null; return { n, r }; });
ok(!s4.r.on && s4.r.drawn > s4.n, 'a swimmer is whole', JSON.stringify(s4));
const s5 = await p.evaluate(async () => { const A = window.__ad; A.crowd(Infinity); A.render(); const all = A.crowd(); A.crowd(null); window.peers = window.peers.slice(0, 5); await window.run(6); return { all, few: A.crowd(), one: window.who('b3') }; });
ok(s5.all.simple === 0, 'everybody whole when asked', JSON.stringify(s5.all)); ok(!s5.one.on, 'five people are five whole people', JSON.stringify(s5.few));
const s6 = await p.evaluate(async () => { const A = window.__ad; window.peers = []; for (const [m, o] of [['town', {}], ['field', { zone: 'middling_wood' }], ['town', {}]]) { A.teleport(m, o); A.closeModals(); await window.run(12); } return A.crowd(); });
ok(s6.full + s6.simple > 0, 'other places afterwards', JSON.stringify(s6));
// the crowd walks past, so everybody is near once and far once
const s7 = await p.evaluate(async () => { const A = window.__ad, h = A.G.hero; window.peers = Array.from({ length: 40 }, (_, i) => ({ ...window.dressed[i], zone: A.G.zoneId, x: h.x + i * 0.8 - 26, z: h.z + (i % 3) })); for (let n = 0; n < 40; n++) { for (const q of window.peers) q.x += 0.6; await window.run(3); } return A.crowd(); });
ok(s7.simple > 0, 'a crowd in siege gear walks past', JSON.stringify(s7));
// rings go by the body, not by what it holds: nine metres of plank in the hand change nothing
const s8 = await p.evaluate(async () => { const A = window.__ad, T = await import('three'), id = A.G.hero.id, o = A.objOf('e' + id); window.peers = []; await window.run(4); const was = window.__vfx.sizeOf(id), m = new T.Mesh(new T.BoxGeometry(9, 0.1, 0.1)); o.add(m); window.__vfx.sizeOf(id, true); await window.run(4); const now = window.__vfx.sizeOf(id); o.remove(m); return { was, now }; });
ok(s8.now?.r > 0.3 && s8.now.r < 0.8 && s8.now.h < 3, 'the rings round a hero fit the hero', JSON.stringify(s8));
ok(!errors.length, 'no errors', errors.slice(0, 4).join(' | '));
await b.close(); server.close(); process.exit(bad ? 1 : 0);
