#!/usr/bin/env node
// The real game on hills and at cliffs, in a headless Chrome (docs/TERRAIN.md): a cliff stops the hero, a bank lets him up,
// everything is drawn standing on the ground, the camera stays out of the hill, a click lands where it points, a monster
// finds its way round, and whoever loads inside a wall gets out.   node tools/land-check.mjs [--zone furrowfield]     exit 1 on a failure
import { open } from './cam-page.mjs';
const a = process.argv.slice(2), id = a.includes('--zone') ? a[a.indexOf('--zone') + 1] : 'furrowfield', g = await open({ size: '1280x720', level: 5, query: '&frozen' }); let bad = 0;
const ok = (yes, what, more = '') => { console.log(yes ? 'ok  ' : 'BAD ', what, more); if (!yes) bad++; };
await g.go(id);
await g.p.evaluate(async () => {
  const A = window.__ad, G = A.G, L = G.zone.land, T = window.__t = { L };
  T.alone = () => { G.world.ents = G.world.ents.filter(e => e === G.hero); G.stream = null; };
  T.run = (n, dx, dz) => { const h = G.hero; for (let i = 0; i < n; i++) { G.input.dx = dx; G.input.dz = dz; G.step(1 / 60); } G.input.dx = G.input.dz = 0; return h; };
  // where a body is while the picture is made
  T.seen = f => { let s = A.env.S.group, r; while (s.parent) s = s.parent; const was = s.onBeforeRender; s.onBeforeRender = () => { r ||= f(); }; A.render(); s.onBeforeRender = was; return r; };
  T.walls = L.walls.filter(w => w.hw > 3).filter(w => { const s = Math.sin(w.rot), c = Math.cos(w.rot); return [2, 3, 4, 5].every(k => G.world.canStand(w.x + s * k, w.z + c * k) && G.world.canStand(w.x - s * k, w.z - c * k)); });
});
const E = (f, x) => g.p.evaluate(f, x);
let r = await E(() => { const { L, run, walls, alone } = window.__t, G = window.__ad.G, h = G.hero; alone(); let n = 0, over = [];
  for (const w of walls.slice(0, 60)) for (const side of [1, -1]) { const s = Math.sin(w.rot) * side, c = Math.cos(w.rot) * side; h.x = w.x + s * 4; h.z = w.z + c * 4; const low = L.at(h.x, h.z); run(50, -s, -c); const d = (h.x - w.x) * s + (h.z - w.z) * c; n++; if (d < 1.3) over.push([w.x, w.z, side, +d.toFixed(2)]); }
  return { n, over: over.slice(0, 5) }; }); ok(r.n > 40 && !r.over.length, 'sixty cliffs stop him, from below and from above', JSON.stringify(r));
// jumping (js/leap.js): from the hill (+z) down over every one, unhurt; from below never up a tall one
r = await E(async () => { const { low } = await import('/aisle-of-the-damned/js/leap.js'), { run, walls } = window.__t, G = window.__ad.G, h = G.hero, L = G.zone.land, held = [], over = [], hp = h.hp; let hurt = 0, tall = 0;
  const go = (w, side) => { const s = Math.sin(w.rot) * side, c = Math.cos(w.rot) * side; G.leap.clear(); G.hop.stop(); h.x = w.x + s * 3; h.z = w.z + c * 3; if (!G.world.canStand(h.x, h.z)) return null; for (let k = 0; k < 4; k++) { G.jump(); run(25, -s, -c); } run(60, 0, 0); return (h.x - w.x) * s + (h.z - w.z) * c < 0; };
  for (const w of walls.slice(0, 25)) { if (go(w, 1) === false) held.push([w.x, w.z]); if (h.hp < hp) hurt++; const s = Math.sin(w.rot), c = Math.cos(w.rot); let any = false; for (let u = -w.hw - 4; u <= w.hw + 4; u += 0.5) any ||= low(L.lows, w.x + u * c, w.z - u * s); if (any) continue; tall++; if (go(w, -1)) over.push([w.x, w.z]); }
  return { held, over, hurt, tall }; });
ok(r.held.length <= 2 && !r.hurt, 'jumping down over them, unhurt', JSON.stringify(r)); ok(r.tall > 0 && !r.over.length, 'no jumping up a tall one', JSON.stringify(r.over));
r = await E(() => { const { L, run, seen } = window.__t, A = window.__ad, G = A.G, h = G.hero; const out = [];
  for (const m of L.mesas) { let i = m.c.findIndex((c, i) => c === 0 && m.c[(i + 3) % 72] === 0 && m.c[(i + 69) % 72] === 0); if (i < 0) continue; const an = i * Math.PI / 36, ux = Math.cos(an), uz = Math.sin(an); h.x = m.x + ux * (m.r[i] + 5); h.z = m.z + uz * (m.r[i] + 5); if (!G.world.canStand(h.x, h.z)) continue; const from = L.at(h.x, h.z); let top = from; for (let k = 0; k < 14; k++) { run(30, -ux, -uz); top = Math.max(top, L.at(h.x, h.z)); } out.push(+(top - from).toFixed(1)); if (out.length > 9) break; }
  return out; }); ok(r.filter(v => v > 3).length > r.length * 0.6, 'he walks up the banks', JSON.stringify(r));
r = await E(() => { const { L, seen } = window.__t, A = window.__ad, G = A.G, h = G.hero, m = [...L.mesas].sort((a, b) => b.h - a.h).find(m => G.world.canStand(m.x + 3, m.z + 4)); h.x = m.x + 3; h.z = m.z + 4; A.render(); A.render();
  let scene = A.env.S.group; while (scene.parent) scene = scene.parent; const list = seen(() => { const out = []; scene.traverse(o => { if (o.userData?.char && o.visible) { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; out.push([e[12], e[13], e[14]]); } }); return out; });
  const off = list.filter(([x, y, z]) => (x || z) && Math.abs(y - L.at(x, z)) > 0.6); const after = []; scene.traverse(o => { if (o.userData?.char && o.visible && o.position.y > 2) after.push(o.position.y); });
  return { bodies: list.length, up: Math.max(...list.map(l => l[1])), off: off.slice(0, 5), after }; }); ok(r.bodies && r.up > 2.5 && !r.off.length && !r.after.length, 'everybody is drawn on the ground they stand on, and put back after', JSON.stringify(r));
r = await E(() => { const { L } = window.__t, A = window.__ad, G = A.G, h = G.hero; const bad = []; let n = 0; const eye = A.eye;
  for (const m of L.mesas.slice(0, 12)) for (let i = 0; i < 72; i += 9) for (const out of [3, -4]) { const an = i * Math.PI / 36, x = m.x + Math.cos(an) * (m.r[i] + out), z = m.z + Math.sin(an) * (m.r[i] + out); if (!G.world.canStand(x, z)) continue; h.x = x; h.z = z; for (const mode of ['third', 'first']) for (const yaw of [an, an + 1.6, an + 3.14]) for (const pitch of [0.05, 0.5]) { A.camMode(mode, yaw, pitch); A.render(); const p = eye(), g = L.at(p.x, p.z); n++; if (p.y < g + 0.1) bad.push([mode, +x.toFixed(1), +z.toFixed(1), +yaw.toFixed(2), pitch, +(p.y - g).toFixed(2)]); } }
  A.camMode('classic'); return { n, under: bad.length, bad: bad.slice(0, 4) }; }); ok(r.n > 300 && !r.under, 'the camera is never inside the hill', JSON.stringify(r));
r = await E(() => { const { L } = window.__t, A = window.__ad, G = A.G, h = G.hero, out = []; for (const mode of ['classic', 'third']) for (const m of L.mesas.slice(0, 8)) { h.x = m.x; h.z = m.z; A.camMode(mode, 0.8, 0.35); A.render(); for (const [dx, dz] of [[4, 0], [-3, -3], [0, 4]]) { const x = h.x + dx, z = h.z + dz, [sx, sy] = A.project(x, 0, z), p = A.groundAt(sx, sy); if (sx > 0 && sy > 0 && sx < innerWidth && sy < innerHeight) out.push(p ? Math.hypot(p.x - x, p.z - z) : 99); } } A.camMode('classic'); return { n: out.length, worst: +Math.max(...out).toFixed(2) }; }); ok(r.n > 20 && r.worst < 0.6, 'a click lands on the ground under it', JSON.stringify(r));
r = await E(() => { const { walls } = window.__t, G = window.__ad.G, held = []; for (const w of walls.slice(0, 5)) { G.enter('field', { zone: G.zoneId, at: [w.x, w.z] }); if (!G.world.canStand(G.hero.x, G.hero.z) || Math.hypot(G.hero.x - w.x, G.hero.z - w.z) > 4) held.push([w.x, w.z]); } return held; }); ok(!r.length, 'whoever comes back to where a cliff is now stands beside it', JSON.stringify(r));
r = await E(async () => { const { walls } = window.__t, A = window.__ad, G = A.G, h = G.hero, F = await import('/aisle-of-the-damned/js/fight.js'), W = await import('/aisle-of-the-damned/js/world.js'); let hit = 0, n = 0, stuck = [];
  const def = W.MONSTERS.find(m => m.rank === 'normal' && !(m.abilities || []).includes('ranged_shot') && F.makeMonster(F.newWorld(1), m, { x: 0, z: 0, level: 2 }).ranged === false) || W.MONSTERS[0]; h.maxHp = 1e8;
  for (const w of walls.filter((_, i) => i % 9 === 0).slice(0, 8)) { const s = Math.sin(w.rot), c = Math.cos(w.rot); G.world.ents = G.world.ents.filter(e => e === h); G.stream = null; h.hp = 1e8; h.alive = true; h.x = w.x + s * 3; h.z = w.z + c * 3; const m = F.makeMonster(G.world, def, { x: w.x - s * 3, z: w.z - c * 3, level: 2 }); if (!G.world.ents.includes(m)) G.world.ents.push(m); m.autoTarget = h.id; m.threat && (m.threat[h.id] = 100); const x0 = m.x, z0 = m.z, hp = h.hp; let moved = 0; n++;
    for (let i = 0; i < 60 * 30 && h.hp >= hp; i++) { G.step(1 / 60); moved = Math.max(moved, Math.hypot(m.x - x0, m.z - z0)); if (!G.world.canStand(m.x, m.z)) { stuck.push(['inside', m.x, m.z]); break; } } if (h.hp < hp) hit++; else stuck.push([w.x, w.z, +moved.toFixed(1), !!m.evading, m.autoTarget]); }
  return { n, hit, stuck }; }); ok(!r.stuck.some(q => q[0] === 'inside' || q[4] != null && !q[3]) && r.hit >= 2, 'a monster comes round the cliff, or gives up and goes home; none walks through', JSON.stringify(r));
ok(!g.bad(), 'no errors on the page', g.log.slice(0, 3).join(' | ')); await g.close(); process.exit(bad ? 1 : 0);
