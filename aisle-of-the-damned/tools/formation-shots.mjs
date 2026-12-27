#!/usr/bin/env node
// Pictures from above of a full group (js/formation.js): running, turning, standing, over a bridge, in a corridor, in a fight, and
// one from the usual camera. Uses the GPU.   node tools/formation-shots.mjs --out <dir> [--only run,fight] [--before]
import { open, sleep } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true; };
const out = path.resolve(opt('out', 'formation-shots')), only = opt('only', null); fs.mkdirSync(out, { recursive: true });
const S = await open({ size: '1100x760', cls: 'wrangler', gfx: 'medium', level: 12 }), { p } = S;
await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
await p.evaluate(async before => {
  const A = window.__ad, G = A.G; (await import('/aisle-of-the-damned/js/formation.js')).FORM.on = !before; A.freeze(true);
  ['mender', 'butcher', 'hexer', 'shoplifter', 'stocker'].forEach((cls, i) => G.party.push({ id: 'm' + i, name: 'Mate' + i, cls, level: 12 }));
  window.quiet = () => { for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; G.respawns = []; if (G.folk) G.folk.guards.length = 0; };
  window.cart = () => { const ab = G.abilityList().findIndex(a => a?.summon); if (ab >= 0 && !G.hero.petId) G.cast(ab); };
  window.go = async (secs, keys, stop) => { for (let i = 0; i < secs * 60; i++) { G.hero.hp = G.hero.maxHp; [G.input.dx, G.input.dz] = keys ? keys(i / 60) : [0, 0]; G.step(1 / 60); if (i % 3 === 0) { A.render(); await new Promise(r => setTimeout(r, 4)); } if (stop?.()) break; } };
  window.open_ = r => { const ok = G.world.canWalk || G.world.canStand; for (let k = 0; k < 4000; k++) { const q = k * 2.4, d = 130 + Math.sqrt(k) * 3, x = Math.cos(q) * d, z = Math.sin(q) * d; let f = ok(x, z); for (let i = 0; f && i < 16; i++) f = ok.clearLine(x, z, x + Math.cos(i * 0.3927) * r, z + Math.sin(i * 0.3927) * r); if (f) return [x, z]; } };
  window.put = (x, z) => { const h = G.hero; h.x = x; h.z = z; for (const e of G.world.ents) if (e.kind === 'ally' || e.isPet) { e.x = x - 1; e.z = z - 1; } };
  window.near = () => { const l = G.world.ents.filter(e => e.kind === 'ally' && e.alive); let d = 99; l.forEach((a, i) => l.slice(i + 1).forEach(b => { d = Math.min(d, Math.hypot(a.x - b.x, a.z - b.z)); })); return +d.toFixed(2); };
}, !!opt('before', false));
const snap = async (name, span = 15) => { if (span) await p.evaluate(s => { const A = window.__ad, h = A.G.hero; A.overview(h.x, h.z, s); A.render(); }, span); await sleep(500); await p.evaluate(() => window.__ad.render()); await p.screenshot({ path: path.join(out, name + '.png') }); console.log(name, 'nearest', await p.evaluate(() => near())); await p.evaluate(() => window.__ad.overview()); };
const want = n => !only || only.split(',').includes(n), field = async () => { await S.go('furrowfield'); await p.evaluate(async () => { quiet(); put(...open_(17)); cart(); await go(3); }); };
if (want('run') || want('stand')) {
  await field(); await p.evaluate(() => go(1.5, () => [1, 0])); await snap('run'); await p.evaluate(() => go(0.5, () => [0, 1])); await snap('turn'); await p.evaluate(() => go(3)); await snap('stand'); await snap('stand-usual-camera', 0);
}
if (want('fight')) { await field(); await p.evaluate(async () => { const G = __ad.G, F = await import('/aisle-of-the-damned/js/fight.js'), W = await import('/aisle-of-the-damned/js/world.js'); const m = F.makeMonster(G.world, W.creature('weevil_rat'), { x: G.hero.x + 9, z: G.hero.z, level: 12 }); m.maxHp = m.hp = 1e8; G.attack(m); await go(9); }); await snap('fight', 24); }
if (want('bridge')) { await S.go('furrowfield'); await p.evaluate(async () => { const G = __ad.G, b = G.zone.water.bridges[0]; quiet(); put(b.x - b.ux * (b.len / 2 + 4), b.z - b.uz * (b.len / 2 + 4)); cart(); await go(2.5); const n = (b.len / 2 + 6) / 6; await go(n, () => [b.ux, b.uz]); }); await snap('bridge'); }
if (want('corridor')) { await S.go('dungeon:dun_bone_pantry'); await p.evaluate(async () => { const G = __ad.G; quiet(); cart(); await go(3); const r = G.floor.rooms[5]; G.moveTo = { x: r.cx ?? r.x, z: r.cz ?? r.z, range: 0.5 }; const { formOf } = await import('/aisle-of-the-damned/js/formation.js'); let n = 0; await go(45, null, () => { n = [...(formOf(G.hero)?.men.values() || [])].filter(m => m.level === 2).length >= 4 ? n + 1 : 0; return n > 40 || !G.moveTo; }); }); await snap('corridor', 18); }
console.log(S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);
