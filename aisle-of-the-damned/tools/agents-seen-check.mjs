#!/usr/bin/env node
// Is everybody who has a name also drawn (js/agents.js, js/agents-play.js, js/main.js)? What the game says of each person near
// and far (a name on the screen) against what is in the picture: a model, in the scene, shown through all its parents, with
// sound numbers, solid, where the game has it, not taken by the haze. In town for minutes on end, in the fields and past the
// distances where an agent turns fighter and back, in a group in town, field and dungeon, on every graphics level. Uses the GPU.
//
//   node aisle-of-the-damned/tools/agents-seen-check.mjs [town|far|group|levels] [--shots <dir>]
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), at = a.indexOf('--shots'), shots = at < 0 ? null : a[at + 1]; if (shots) fs.mkdirSync(shots, { recursive: true });
let bad = 0; const ok = (yes, what, more = '') => { console.log(yes ? 'ok  ' : 'BAD ', what, typeof more === 'string' ? more : JSON.stringify(more)); if (!yes) bad++; };
const S = await open({ gfx: 'high', query: '&frozen' }), { p } = S; setTimeout(async () => { console.log('BAD  took too long'); await S.close(); process.exit(1); }, 240000).unref();
await p.evaluate(() => {
  const A = window.__ad, G = A.G; let t = 1.8e9; G.agents.now = () => t;      // the agents' clock runs with the game's
  window.run = async (secs, shown = 2) => { for (let i = 0; i < secs * 20; i++) { t += 0.05; G.hero.hp = G.hero.maxHp; G.step(0.05); if (i % 20 < shown) { A.render(); await new Promise(r => setTimeout(r, 8)); } } };
  window.settle = async (n = 30) => { for (let i = 0; i < n; i++) { A.render(); await new Promise(r => setTimeout(r, 25)); } };
  window.go = async (where, zone) => { A.teleport(where, { zone, seed: 7 }); A.closeModals(); A.env.setClock?.(0.3); await run(3); await settle(); };
  // everybody, and what is wrong with the figure of each
  window.people = () => {
    A.render(); const f = A.scene.fog, eye = A.cam.position, all = [...G.others.filter(o => G.mode === 'town' || o.zone === G.zoneId).map(o => ['o' + o.id, 'o' + o.id, o]), ...G.world.ents.filter(e => e !== G.hero && e.alive && !e.despawn && e.model).map(e => ['e' + e.id, 'n' + e.id, e])];
    return all.map(([key, lab, w]) => {
      const o = A.objOf(key), d = A.ui.labels.get(lab), why = [], c = o?.userData.cull;
      if (!o?.children[0]?.children.length) why.push('no body');
      else {
        for (let q = o; q !== A.scene; q = q.parent) { if (!q) { why.push('not in the scene'); break; } if (!q.visible) why.push('hidden'); }
        if (![o.position.x, o.position.y, o.position.z, o.rotation.y, o.scale.x].every(Number.isFinite)) why.push('no number'); else if (Math.hypot(o.position.x - w.x, o.position.z - w.z) > 3) why.push('elsewhere');
        let n = 0, solid = 0; o.traverse(m => { if (!m.isMesh || m.name === 'shadow' || m.name === 'char_blob' || !(m.layers.mask & 1)) return; for (let q = m; q !== o; q = q.parent) if (!q.visible && q !== c?.node) return; n++; solid = Math.max(solid, m.material.opacity ?? 1); });
        if (!n) why.push('nothing to draw'); else if (solid < 0.5 && !w.stealthed) why.push('see-through');
      }
      const named = !!d && d._on && d._op !== 0 && d._x >= 0 && d._x <= innerWidth && d._y >= 0 && d._y <= innerHeight, haze = f && A.rig.lens !== 'classic' ? (Math.hypot(w.x - eye.x, w.z - eye.z) - f.near) / (f.far - f.near) : 0;
      if (named && !why.length) { if (c?.out) why.push('left out of the picture'); if (haze > 0.7) why.push('lost in the haze'); }
      return { name: w.name, id: w.agentId || w.partyId || w.id, kind: w.kind || 'peer', d: Math.round(Math.hypot(w.x - G.hero.x, w.z - G.hero.z)), named, why };
    });
  };
  window.wrong = l => l.filter(x => x.why.length && (x.named || !x.why.includes('no body'))).map(x => `${x.name} (${x.kind}, ${x.d} m): ${x.why.join(', ')}`);
});
const start = o => p.evaluate(async o => { await __ad.newChar({ name: 'Tess', cls: 'butcher', race: 'mosskin', ruleset: 'pve', agents: true }); __ad.setLevel(8); await go(...o); }, o);
const parts = {
  async town() {
    await start(['town']);
    for (const m of [2, 6]) { const r = await p.evaluate(async m => { await run(m === 2 ? 120 : 240, 1); await settle(8); const l = people(), n = l.find(x => x.why.includes('no number')); if (n) { const o = __ad.G.others.find(q => q.id === n.id); __ad.G.hero.x = o.x + 2; __ad.G.hero.z = o.z + 2; await settle(20); } return { n: l.length, wrong: wrong(l) }; }, m); ok(r.n > 15 && !r.wrong.length, `town after ${m} minutes: ${r.n} about, everybody can be drawn`, r.wrong.slice(0, 5)); }
    if (shots) await p.screenshot({ path: path.join(shots, 'town.png') });
  },
  async far() {
    for (const [i, zone] of ['middling_wood', 'coldstore_peaks'].entries()) {
      if (i) await p.evaluate(z => go('field', z), zone); else await start(['field', zone]);
      const r = await p.evaluate(async () => {      // round about from a few spots, seen from the ground
        const G = __ad.G, bad = new Set(); let names = 0; for (let k = 0; k < 3; k++) { const o = G.others.filter(o => o.zone === G.zoneId)[k * 4]; if (o) { G.hero.x = o.x + 3; G.hero.z = o.z + 3; } await run(1); await settle(20); for (let y = 0; y < 8; y++) { __ad.camMode('third', y * 0.785, 0.1); await settle(3); __ad.ui.labels.forEach(d => { d._look = 0; }); const l = people(); names += l.filter(x => x.named).length; wrong(l).forEach(x => bad.add(x)); } } return { names, bad: [...bad] };
      }); ok(r.names > 5 && !r.bad.length, `${zone}, from the ground: ${r.names} names, a body under each`, r.bad.slice(0, 6)); if (shots) await p.screenshot({ path: path.join(shots, zone + '.png') });
    }
    const h = await p.evaluate(async () => {      // past 82 and 112 m and back: figure, fighter, figure
      await go('field', 'middling_wood'); __ad.camMode('classic'); const G = __ad.G, bad = new Set(); let turns = 0;
      for (const q of G.agents.debug().recs.filter(q => q.on && q.shown && q.line && q.place.zone === G.zoneId && q.place.part === 'roads' && q.pos).slice(0, 3)) { let was = !!q.ent; for (const d of [120, 78, 20, 100, 118]) { const b = q.ent || q.pos; G.hero.x = b.x + (b.x > 0 ? -d : d); G.hero.z = b.z; await run(0.6, 20); if (!!q.ent !== was) { was = !!q.ent; turns++; } wrong(people()).forEach(x => bad.add(x)); } }
      return { turns, bad: [...bad] };
    }); ok(h.turns >= 3 && !h.bad.length, `an agent that turns fighter and back stays drawn (${h.turns} times)`, h.bad.slice(0, 5));
  },
  async group() {
    await start(['town']);
    const r = await p.evaluate(async () => {      // one that has stood about in town for a while, taken along
      await run(150, 1); const G = __ad.G, out = {}, near = G.others.filter(o => Math.abs(o.level - G.char.level) <= 4).sort((x, y) => Number.isFinite(x.face) - Number.isFinite(y.face)).slice(0, 2); for (const o of near) { G.agents.invite({ id: o.id, name: o.name }); await run(4); }
      const mine = () => people().filter(x => near.some(o => o.id === x.id)); await settle(20); out.town = mine(); await go('field', 'middling_wood'); out.field = mine(); await go('dungeon'); await run(2, 20); out.dungeon = mine(); await go('town'); out.back = mine(); return { n: near.length, out };
    }); for (const [k, l] of Object.entries(r.out)) ok(l.length === r.n && l.every(x => !x.why.length), `the group is drawn: ${k}`, l.filter(x => x.why.length).map(x => x.name + ': ' + x.why));
  },
  async levels() {
    await start(['town']);
    for (const g of ['low', 'medium', 'high', 'ultra']) { const r = await p.evaluate(async g => { __ad.env.setQuality(g); await run(20, 1); await settle(40); const l = people(); return { n: l.length, simple: __ad.crowd().simple, wrong: wrong(l) }; }, g); ok(!r.wrong.length, `${g}: ${r.n} about, ${r.simple} of them simpler figures`, r.wrong.slice(0, 5)); }
  },
};
for (const [k, f] of Object.entries(parts)) if (!a.some(x => parts[x]) || a.includes(k)) { console.log('--', k); try { await f(); } catch (e) { ok(false, k, String(e.message || e).slice(0, 300)); } }
ok(!S.bad(), 'no errors'); await S.close(); process.exit(bad ? 1 : 0);
