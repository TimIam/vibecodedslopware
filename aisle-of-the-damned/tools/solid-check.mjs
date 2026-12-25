#!/usr/bin/env node
// The real game in a headless Chrome: a hero walks into a tree, a rock and a cart, jumps up on a rock and off again, and
// what stops him is where it is drawn. Also a city's furniture.   node tools/solid-check.mjs [--shots <dir>]     exit 1 on a failure
import fs from 'node:fs'; import path from 'node:path';
import { open } from './cam-page.mjs';
const a = process.argv.slice(2), dir = a[a.indexOf('--shots') + 1] && a.includes('--shots') ? a[a.indexOf('--shots') + 1] : null; if (dir) fs.mkdirSync(dir, { recursive: true });
const g = await open({ size: '1600x900' }); let bad = 0;
const ok = (yes, what, more = '') => { console.log(yes ? 'ok  ' : 'BAD ', what, more); if (!yes) bad++; };
const shot = async (name, phase = 0.5, mode = 'third', yaw = null, pitch) => { if (!dir) return; await g.settle(4000); await g.shot(mode, yaw, pitch, phase); await g.p.screenshot({ path: path.join(dir, name + '.png') }); };
const walk = o => g.p.evaluate(async o => {
  const A = window.__ad, G = A.G, S = await import('/aisle-of-the-damned/js/solids.js'), z = G.zone, h = G.hero, free = G.world.canStand; G.world.ents = G.world.ents.filter(e => e === h); G.stream = null;
  const like = new RegExp(o.like), clear = w => [1, 1.8, 2.6, 3.4, 4.2, 5].every(k => free(w.x - (w.r ?? Math.hypot(w.hw, w.hd)) - k, w.z)), list = o.tree ? S.solidsOf(z).filter(w => w.tree) : S.wallsOf(z).filter(w => w.lift && like.test(w.lift.name) && w.up > (o.min || 0) && w.up < (o.max || 9));
  const w = list.filter(clear).sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))[0]; if (!w) return null;
  const R = w.r ?? Math.hypot(w.hw, w.hd), run = (n, dx, on) => { G.input.dx = dx; G.input.dz = 0; for (let i = 0; i < n; i++) { on?.(i); G.step(1 / 60); } G.input.dx = 0; };
  h.x = w.x - R - 3; h.z = w.z; const x0 = h.x; let top = 0; run(o.jump ? 26 : 26, 1); const before = h.x; if (o.jump) { G.jump(); } run(o.on || (o.jump ? 22 : 40), 1, () => { top = Math.max(top, G.perch.y); }); for (let i = 0; i < 50; i++) { G.step(1 / 60); top = Math.max(top, G.perch.y); }
  const there = { x: h.x, y: G.perch.y, up: G.perch.up };
  if (o.off) { run(110, 1); }
  A.render(); return { name: w.lift?.name || 'tree', r: +R.toFixed(2), x0, before, gap: +(Math.hypot(there.x - w.x, 0)).toFixed(2), y: +there.y.toFixed(2), up: there.up, top: +top.toFixed(2), end: { x: h.x - w.x, y: G.perch.y, free: free(h.x, h.z) }, at: [w.x, w.z] };
}, o);
await g.go('middling_wood');
let r = await walk({ tree: true }); ok(r && r.gap > 0.6 && r.gap < 1.6 && !r.up, 'a tree stops him', JSON.stringify(r)); await shot('tree-stops');
r = await walk({ like: '^rock' , max: 1.2 }); ok(r && !r.up && r.gap >= r.r + 0.38, 'a rock stops him', JSON.stringify(r)); await shot('rock-stops');
r = await walk({ like: '^rock', min: 0.7, max: 1.15, jump: true }); ok(r?.up && r.y > 0.3, 'he jumps up on it', JSON.stringify(r)); await shot('rock-top'); await shot('rock-top-night', 0.8); await shot('rock-top-side', 0.5, 'third', 1.6, 0.25); await shot('rock-top-over', 0.5, 'classic');
r = await walk({ like: '^rock', min: 0.7, max: 1.15, jump: true, off: true }); ok(r && r.end.y === 0 && r.end.free && r.end.x > r.r, 'and walks off it, down again', JSON.stringify(r));
r = await walk({ like: '^rock', min: 1.7, jump: true }); if (r) ok(!r.up, 'a tall rock is a wall', JSON.stringify(r));
r = await walk({ like: '^cart' }); ok(r && !r.up, 'a cart stops him', JSON.stringify(r)); r = await walk({ like: '^cart', jump: true, on: 30 }); ok(r?.up && r.y > 0.5, 'he can stand in it', JSON.stringify(r)); await shot('cart-top');
r = await walk({ like: '^crates', jump: true }); ok(r?.up, 'and on crates', JSON.stringify(r)); await shot('crates-top');
// what is drawn is what is solid: every tree of the plan near him has its instance
const seen = await g.p.evaluate(async () => { const A = window.__ad, S = await import('/aisle-of-the-damned/js/solids.js'), P = S.groundPlan(A.G.zone), at = new Set(); A.env.S.group.updateMatrixWorld?.(true); A.env.S.group.traverse(o => { if (!o.isInstancedMesh) return; const m = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) at.add(m[i * 16 + 12].toFixed(1) + ',' + m[i * 16 + 14].toFixed(1)); }); const h = A.G.hero, near = [...P.trees, ...P.rocks, ...P.clutter].filter(t => Math.hypot(t.x - h.x, t.z - h.z) < 60); return { near: near.length, missing: near.filter(t => !at.has(Math.fround(t.x).toFixed(1) + ',' + Math.fround(t.z).toFixed(1))).map(t => t.name) }; });
ok(seen.near > 10 && seen.missing.length <= seen.near * 0.02, 'what stops him is drawn', JSON.stringify(seen));
for (const place of ['town', 'gillshade_glen']) {
  await g.go(place); await g.p.waitForFunction(() => window.__ad.G.world.furnished, null, { timeout: 60000 }).catch(() => {}); await g.settle(3000);
  const c = await g.p.evaluate(() => { const G = window.__ad.G, w = G.world.furnished; if (!w) return null; const people = [...(G.zone ? G.zone.npcs : []), ...(G.market || [])]; const free = G.world.canStand; let shut = 0; for (const p of people) { let any = false; for (let r = 0.8; r <= 2.4 && !any; r += 0.4) for (let i = 0; i < 16; i++) if (free(p.x + Math.cos(i * 0.393) * r, p.z + Math.sin(i * 0.393) * r)) { any = true; break; } if (!any) shut++; } return { walls: w.length, trees: w.filter(q => q.tree).length, people: people.length, shut, hero: free(G.hero.x, G.hero.z) }; });
  if (place === 'town' || c) ok(c && c.trees > 20 && !c.shut && c.hero, 'the furniture of ' + place, JSON.stringify(c));
}
// a city with its furniture: every door and everybody can still be got to on foot, as without it (a flood on a half metre grid)
for (const place of ['town', 'gillshade_glen', 'furrowfield', 'foothill_lots']) {
  await g.go(place); await g.p.waitForFunction(() => window.__ad.G.world.furnished, null, { timeout: 60000 }).catch(() => {});
  const c = await g.p.evaluate(async () => {
    const G = window.__ad.G, w = G.world.furnished; if (!w) return null; const { outdoorSurface } = await import('/aisle-of-the-damned/js/nav.js'), { buildCity } = await import('/aisle-of-the-damned/js/city.js');
    const city = G.zone ? G.zone.cityLayout : buildCity('brindlemarket'), was = G.zone ? outdoorSurface(G.zone.blockers, G.zone.half, G.zone.half, { radius: 0.4, boxes: G.zone.boxes }) : outdoorSurface(city.blockers, ...city.half, 0.4, { boxes: city.boxes });
    const goals = [...city.plots.map(p => ['plot ' + p.id, ...p.door]), ...(city.civic || []).map(p => [p.id, p.x, p.z]), ...[...(G.zone ? G.zone.npcs : []), ...(G.market || [])].map(p => [p.id || p.name, p.x, p.z])].filter(q => Number.isFinite(q[1]) && Number.isFinite(q[2]));
    const H = [Math.min(260, G.zone ? 200 : city.half[0]), Math.min(260, G.zone ? 200 : city.half[1])], k = 2, W = 2 * H[0] * k, D = 2 * H[1] * k;
    const flood = free => { const seen = new Uint8Array(W * D), q = []; let s = null; for (let r = 0; r < 12 && !s; r += 0.5) for (let i = 0; i < 16 && !s; i++) { const x = G.hero.x + Math.cos(i * 0.393) * r, z = G.hero.z + Math.sin(i * 0.393) * r, a = Math.floor((x + H[0]) * k), b = Math.floor((z + H[1]) * k); if (free((a + 0.5) / k - H[0], (b + 0.5) / k - H[1])) s = b * W + a; } seen[s] = 1; q.push(s); for (let h = 0; h < q.length; h++) { const c = q[h], i = c % W, j = (c - i) / W, x = (i + 0.5) / k - H[0], z = (j + 0.5) / k - H[1]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, n = v * W + u; if (u < 0 || v < 0 || u >= W || v >= D || seen[n] || !free.clearLine(x, z, x + a / k, z + b / k)) continue; seen[n] = 1; q.push(n); } } return (x, z, r) => { for (let i = Math.floor((x + H[0] - r) * k); i <= (x + H[0] + r) * k; i++) for (let j = Math.floor((z + H[1] - r) * k); j <= (z + H[1] + r) * k; j++) if (i >= 0 && j >= 0 && i < W && j < D && seen[j * W + i] && Math.hypot((i + 0.5) / k - H[0] - x, (j + 0.5) / k - H[1] - z) <= r) return true; return false; }; };
    const a = flood(was), b = flood(G.world.canStand); let before = 0; const lost = []; for (const [n, x, z] of goals) if (a(x, z, 2)) { before++; if (!b(x, z, 2)) lost.push(n + ' ' + x.toFixed(0) + ',' + z.toFixed(0)); }
    return { goals: goals.length, before, lost: lost.length, which: lost.slice(0, 12) };
  });
  if (c) ok(c.before > 20 && !c.lost, 'every door and person of ' + place + ' can be walked to', JSON.stringify(c));
}
ok(!g.bad(), 'no errors on the page', g.log.slice(0, 4).join(' | ')); await g.close(); process.exit(bad ? 1 : 0);
