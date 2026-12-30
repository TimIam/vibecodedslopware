#!/usr/bin/env node
// Height and blocking in numbers, over all zones, without a browser (docs/TERRAIN.md): does what stands somewhere stand on the ground
// as it is DRAWN (the mesh, not the formula it is made from), and does any move that is not a walk get through something solid.
//   node tools/height-sweep.mjs [--zones a,b | --shard 1/4] [--part ground,people,moves,calls] [--n 12000] [--js <another aisle-of-the-damned>] [--json]
// --js measures an older version. All zones take several minutes on a slow day: run the shards side by side. Exit 1 when something is wrong.
//   ground   random spots a body can stand on: its feet against the drawn ground. sunk / floats by more than TOO metres (the mesh has a point every 1.2 m: on a steep bank a hand's breadth is its own)
//   people   the same for everybody and everything with a place of its own: npcs, traders, camps, nodes, rares, doors, stables; and is it free there
//   moves    charges, slips, the pet's rush and pulls, by the game's own rules, from one side of a cliff, a house, a river or a bridge's rail to the other
//   calls    whoever is called in next to somebody who stands against something: pets, adds
import { registerHooks } from 'node:module'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] ?? true; };
const home = path.resolve(opt('js', path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))), J = f => import(pathToFileURL(path.join(home, 'js', f)).href);
const three = pathToFileURL(path.join(home, '../the-endgame-is-3d/vendor/three/build/three.module.js')).href; registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : next(s, c)) });
const [G3, { THEMES }, { buildZone }, { createGame, standingIn }, { KNOLL }, { rng, hashStr }, { CHUNK }, { LAND }, F, W] = await Promise.all(['scenery-ground.js', 'scenery-themes.js', 'zone.js', 'game.js', 'solids.js', 'rng.js', 'scale.js', 'land-data.js', 'fight.js', 'world.js'].map(J)), C = F.C;
const TOO = 0.3, parts = new Set(String(opt('part', 'ground,people,moves,calls')).split(',')), N = +opt('n', 12000), [si, sn] = String(opt('shard', '1/1')).split('/').map(Number);
const ids = opt('zones') ? opt('zones').split(',') : Object.keys(LAND).filter((_, i) => i % sn === si - 1), all = [];
const out = (zone, kind, what, n, bad, worst = null, unit = 'm') => all.push({ zone, kind, what, n, bad, worst, unit });

// the ground as it is drawn: the mesh of the full detail tiles (js/scenery-ground.js tileGeometry), and the strip over a cliff's brow (js/scenery-cliffs.js)
export function drawn(z) {
  const T = THEMES[z.theme] || THEMES.wood, spec = { half: z.half, seed: hashStr(z.id) % 100000, roads: z.roads, ponds: z.ponds, bays: z.bays, water: z.water && { rivers: z.water.rivers, lakes: z.water.lakes }, coasts: z.coasts, border: T.border, land: z.land ? z.id : null, knolls: z.decor.filter(d => d.type === 'rock').map(d => ({ x: d.x, z: d.z, r: 1.1 * d.s + 1.8, h: KNOLL * d.s })) };
  const at = G3.makeHeight(spec), S = CHUNK / G3.tileRes(spec, 0).cells, lip = Math.min(2.7, S * 1.42 + 1), L = z.land, memo = new Map();
  const v = (i, j) => { const k = i * 8192 + j; let h = memo.get(k); if (h === undefined) memo.set(k, h = at(i * S, j * S, lip)); return h; };
  const mesh = (x, zz) => { const u = x / S, w = zz / S, i = Math.floor(u), j = Math.floor(w), s = u - i, t = w - j, b = v(i + 1, j), c = v(i, j + 1); return s + t <= 1 ? v(i, j) * (1 - s - t) + b * s + c * t : v(i + 1, j + 1) * (s + t - 1) + c * (1 - s) + b * (1 - t); };
  const brow = (x, zz) => {      // it lies as far back as this from the outline, round corners too
    if (!L?.edgeNear(x, zz, 4.35)) return false; let near = 4.35, inside = false;
    for (const e of L.edges) { if (e.ha + e.hb < 0.1 || Math.abs(e.ax - x) > 9 || Math.abs(e.az - zz) > 9) continue; const dx = e.bx - e.ax, dz = e.bz - e.az, t = Math.max(0, Math.min(1, ((x - e.ax) * dx + (zz - e.az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - e.ax - dx * t, zz - e.az - dz * t); if (d < near) { near = d; inside = (x - e.ax) * e.nx + (zz - e.az) * e.nz < 0; } }
    return inside;
  };
  const docks = z.exits.filter(e => e.kind === 'ferry' && e.to !== 'town').map(e => ({ x: e.x + e.out[0] * 4.2, z: e.z + e.out[1] * 4.2, o: e.out })), dock = (x, zz) => docks.some(d => { const b = (x - d.x) * d.o[0] + (zz - d.z) * d.o[1], s = (x - d.x) * d.o[1] - (zz - d.z) * d.o[0]; return s > -1.35 && s < 1.5 && b > -3 && b < 2.9; });      // its boards, measured on the model
  return { at, plain: at.plain, dock, docks, mesh: (x, zz) => { if (dock(x, zz)) return 0.3; const m = mesh(x, zz); return brow(x, zz) ? Math.max(m, L.at(x, zz)) : m; } };
}
// how high the game draws somebody's feet (js/land-view.js, js/swim-view.js, js/footing.js)
const { footAt } = await J('footing.js').catch(() => ({})), feet = (z, D, x, zz) => { const wet = z.water ? Math.max(0, z.water.depth(x, zz)) : 0; return (z.land?.at(x, zz) || 0) + (wet > 0 ? Math.min(0, D.plain(x, zz)) : footAt ? footAt(z, D.plain, x, zz) : 0); };
const G = createGame({ seed: 5 }); await G.start({ name: 'Sweep', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' }); G.popup = null;

for (const id of ids) {
  const z = buildZone(id), r = rng(hashStr(id) + 77), H = z.half - 1; G.enter('field', { zone: id, at: [0, 30] }); G.stream = null;
  const w = G.world, h = G.hero, free = w.canStand, clear = () => { for (let i = w.ents.length; i--;) if (w.ents[i] !== h) { w._ix?.delete(w.ents[i].id); w.ents.splice(i, 1); } w._grid = null; h.alive = true; h.hp = h.maxHp; h.casting = null; h.cc = {}; };
  const D = parts.has('ground') || parts.has('people') ? drawn(z) : null, onDeck = (x, zz) => (z.water?.bridges || []).some(b => Math.hypot(b.x - x, b.z - zz) < b.len / 2 + 2), deep = (x, zz) => z.water && z.water.depth(x, zz) >= 0.95;
  const gap = (x, zz) => D.mesh(x, zz) - feet(z, D, x, zz);      // + sunk, - floats
  if (parts.has('ground')) {
    const T = {}; let n = 0; const tally = (k, g, x, zz) => { const t = T[k] ||= { bad: 0, worst: [0] }; t.bad++; if (Math.abs(g) > Math.abs(t.worst[0])) t.worst = [+g.toFixed(2), +x.toFixed(1), +zz.toFixed(1)]; };
    const look = (x, zz) => { if (Math.abs(x) > H || Math.abs(zz) > H || !free(x, zz) || deep(x, zz) || onDeck(x, zz) || D.docks.some(d => Math.hypot(d.x - x, d.z - zz) < 4.5) && !D.dock(x, zz)) return; n++; const g = gap(x, zz); if (Math.abs(g) > TOO) { const p = D.plain(x, zz), where = D.dock(x, zz) ? 'dock' : p < -0.03 ? (z.water?.depth(x, zz) > -1.2 ? 'bank' : z.ponds.some(q => Math.hypot(q.x - x, q.z - zz) < q.r * 1.8) ? 'pond' : 'shore') : p > 0.05 ? 'knoll' : z.land?.edgeNear(x, zz, 6) ? 'cliff' : 'slope'; tally((g > 0 ? 'sunk ' : 'floats ') + where, g, x, zz); } };
    for (let i = 0; i < N; i++) look((r() * 2 - 1) * H, (r() * 2 - 1) * H);
    for (const e of z.land?.edges || []) for (const d of [-4, -2.8, -1.7, 1.7]) look((e.ax + e.bx) / 2 + e.nx * d, (e.az + e.bz) / 2 + e.nz * d);
    for (const rv of z.water?.rivers || []) for (let i = 1; i < rv.pts.length; i++) { const [x, y, hw] = rv.pts[i], [px, py] = rv.pts[i - 1], l = Math.hypot(x - px, y - py) || 1; for (const d of [0.2, 0.6, -0.4, -0.8]) for (const s of [-1, 1]) look(x - (y - py) / l * s * (hw + d), y + (x - px) / l * s * (hw + d)); }
    for (const d of D.docks) for (let b = -2.7; b < 2.8; b += 0.5) for (let s = -1; s < 1.4; s += 0.5) look(d.x + d.o[0] * b + d.o[1] * s, d.z + d.o[1] * b - d.o[0] * s);
    for (const p of z.ponds) for (let k = 0; k < 24; k++) for (let d = p.r * 0.8; d < p.r * 1.9; d += 0.4) { const x = p.x + Math.cos(k * 0.262) * d, y = p.z + Math.sin(k * 0.262) * d; if (free(x, y)) { look(x, y); break; } }
    z.coasts?.forEach((c, i) => { if (c) for (let t = -H; t <= H; t += 6) for (const e of [0.5, 1.5, 3, 5]) { const q = z.half - e; look(...(i < 2 ? [t, i ? q : -q] : [i === 3 ? q : -q, t])); } });
    if (!Object.keys(T).length) out(id, 'ground', 'on the ground', n, 0); for (const [k, t] of Object.entries(T)) out(id, 'ground', k, n, t.bad, t.worst);
  }
  if (parts.has('people')) {
    const list = [...standingIn(z).map(p => ['person', p.x, p.z]), ...z.camps.flatMap(c => c.members.map(m => [W.creature(m.def)?.water === 'fish' ? 'fish' : 'monster', m.x, m.z])), ...z.nodes.map(q => [q.kind + ' node', q.x, q.z]), ...z.rares.flatMap(q => q.spots.map(s => { const e = G.spawnRare(q, s); return [W.creature(q.def)?.water === 'fish' ? 'fish' : 'rare', e.x, e.z]; })), ...z.worldBosses.map(q => ['world boss', q.x, q.z]), ...z.dungeons.map(q => ['door', q.x, q.z]), ...z.exits.map(q => ['exit', q.x, q.z])], T = {};
    for (const [k, x, y] of list) { const t = T[k] ||= { n: 0, bad: 0, shut: 0, worst: [0], s: null }; t.n++; if (k === 'fish') { if (!(z.water?.depth(x, y) > 1)) t.shut++, t.s ||= [+x.toFixed(1), +y.toFixed(1)]; continue; } const g = gap(x, y); if (Math.abs(g) > TOO && !onDeck(x, y)) { t.bad++; if (Math.abs(g) > Math.abs(t.worst[0])) t.worst = [+g.toFixed(2), +x.toFixed(1), +y.toFixed(1)]; } if (/monster|rare|boss/.test(k) && !free(x, y)) { t.shut++; t.s ||= [+x.toFixed(1), +y.toFixed(1)]; } }
    for (const [k, t] of Object.entries(T)) { out(id, 'people', k + ' off the ground', t.n, t.bad, t.bad ? t.worst : null); if (t.shut) out(id, 'people', k + ' stands in something', t.n, t.shut, t.s); }
  }
  // ---- both sides of what cannot be crossed: [ax, az, bx, bz, what]
  const pairs = []; if (parts.has('moves')) {
    const side = (b, what, far) => { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), u = (r() * 1.6 - 0.8) * b.hw, d = b.hd + 1 + r() * far, e = b.hd + 1 + r() * far, k = r() < 0.5 ? 1 : -1; pairs.push([b.x + u * c + d * k * s, b.z - u * s + d * k * c, b.x + u * c - e * k * s, b.z - u * s - e * k * c, what]); };
    for (const b of z.boxes) if (!b.low && b.hw > 1) side(b, b.cliff ? 'cliff' : 'house', b.cliff ? 4 : 2.5);
    for (const b of z.blockers) if (!b.low && b.r > 1) { const t = r() * 6.283, c = Math.cos(t) * (b.r + 1 + r() * 3), s = Math.sin(t) * (b.r + 1 + r() * 3); pairs.push([b.x + c, b.z + s, b.x - c, b.z - s, 'rock or building']); }
    for (const rv of z.water?.rivers || []) for (let i = 1; i < rv.pts.length; i += 2) { const [x, y, hw] = rv.pts[i], [px, py] = rv.pts[i - 1], l = Math.hypot(x - px, y - py) || 1, d = hw + 1.2; if (d < 6.4) pairs.push([x - (y - py) / l * d, y + (x - px) / l * d, x + (y - py) / l * d, y - (x - px) / l * d, 'river']); }
    for (const b of z.water?.bridges || []) for (const s of [-1, 1]) for (const t of [-0.2, 0, 0.2]) { const at = q => [b.x + b.ux * b.len * t - b.uz * q * s, b.z + b.uz * b.len * t + b.ux * q * s]; pairs.push([...at(b.w / 2 + 4.5), ...at(0), 'rail']); }
    const beast = W.MONSTERS.find(m => m.abilities?.some(x => F.monsterAbility(x, 10)?.dash) && m.rank === 'normal') || W.MONSTERS.find(m => m.abilities?.some(x => F.monsterAbility(x, 10)?.dash)), golem = { ...beast, water: 'avoid' };
    const T = {}, note = (who, what, through, inside, x, y) => { const t = T[who + ' ' + what] ||= { n: 0, bad: 0, s: null, stuck: 0, q: null }; t.n++; if (through) { t.bad++; t.s ||= [+x.toFixed(1), +y.toFixed(1)]; } if (inside) { t.stuck++; t.q ||= [+x.toFixed(1), +y.toFixed(1)]; } };
    const thin = b => !!b.thin, pick = (cls, test) => { const x = F.makeHero(w, cls, { x: 0, z: 0, name: 'A', kind: 'ally', level: 25 }); x.gcdUntil = 0; x.res.cur = x.res.max; const ab = x.abilities.map(q => C.findAbility(x, q.id)).find(test); return ab && [x, ab]; };
    const CL = Object.keys((await J('classes.js')).CLASSES);
    for (const [ax, az, bx, bz, what] of pairs) {
      if (!free(ax, az) || !free(bx, bz)) continue; const ground = q => (w.swim ? w.swim.surface(q, q.def?.water) : free), solid = what === 'river' ? null : free;
      const go = (who, make) => {
        clear(); h.x = bx; h.z = bz; const o = make(); if (!o) return; const { e, foe, id: ab, body = e } = o; body.x = ax; body.z = az; foe.x = bx; foe.z = bz; foe.face = Math.atan2(bx - ax, bz - az); for (const q of [body, foe]) { q.wet = 0; q.swimming = false; q.deck = q.under = null; w.swim?.touch(q, q.def?.water); }
        const g = ground(body), blocked = what === 'rail' ? foe.deck && !body.deck && body.wet > 0 : solid ? !free.clearLine(ax, az, bx, bz, thin) : !g.clearLine(ax, az, bx, bz, thin); if (!blocked) return;
        e.gcdUntil = 0; e.cooldowns = {}; e.res.cur = e.res.max; const was = o.pulled ? [foe.x, foe.z] : [ax, az], who2 = o.pulled ? foe : body; const R = C.useAbility(w, e, ab, foe.id); void R;
        const moved = Math.hypot(who2.x - was[0], who2.z - was[1]) > 0.6, through = moved && (what === 'rail' ? true : !(solid ? free : g).clearLine(was[0], was[1], who2.x, who2.z, thin)); note(who, 'through a ' + what, through, moved && !ground(who2)(who2.x, who2.z), ax, az);
      };
      const mob = (x = beast) => F.makeMonster(w, x, { x: bx, z: bz, level: 20 });
      if (what === 'river') { go('a golem charges', () => { const e = mob(golem); return { e, foe: h, id: e.abilities.find(q => q.dash).id }; }); continue; }
      go('a monster charges', () => { const e = mob(); const ab = e.abilities.find(q => q.dash); ab.minRange = 0; return { e, foe: h, id: ab.id }; });
      go('a companion charges', () => { for (const c of CL) { const p = pick(c, q => q.dash); if (p) { p[1].minRange = 0; const base = p[0].abilities.find(q => q.id === p[1].id); base.minRange = 0; return { e: p[0], foe: mob(), id: p[1].id }; } clear(); } });
      go('the pet rushes', () => { for (const c of CL) { const p = pick(c, q => q.petCommand?.dash); if (p) { const e = p[0]; e.x = ax; e.z = az; const s = e.abilities.find(q => q.summon && !q.summon.stationary); e.res.cur = 999; e.casting = null; C.useAbility(w, e, s.id, e.id); for (let i = 0; i < 400 && e.casting; i++) C.step(w, 0.02); F.dressPets(w); const body = w.byId(e.petId); return body && { e, foe: mob(), id: p[1].id, body }; } clear(); } });
      if (what !== 'rail') go('somebody is pulled', () => { for (const c of CL) { const p = pick(c, q => q.pull); if (p) return { e: p[0], foe: mob(), id: p[1].id, pulled: true }; clear(); } });
    }
    clear(); for (const [k, t] of Object.entries(T)) { out(id, 'moves', k, t.n, t.bad, t.s, 'at'); if (t.stuck) out(id, 'moves', k + ', and ends inside something', t.n, t.stuck, t.q, 'at'); }
  }
  if (parts.has('calls')) {
    const caller = W.MONSTERS.find(m => m.abilities?.some(x => F.monsterAbility(x, 10)?.special === 'summon')), T = { pet: { n: 0, bad: 0, s: null }, adds: { n: 0, bad: 0, s: null } }, CL = (await J('classes.js')).CLASSES, cls = Object.keys(CL).find(c => CL[c].abilities.some(q => q.petCommand?.dash));
    const spots = []; for (const b of [...z.boxes.filter(b => !b.low), ...z.blockers.filter(b => !b.low && b.r > 0.8)]) { const t = r() * 6.283, R = b.r ?? 0, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), p = b.hw ? [b.x + s * (b.hd + 0.6) * (t < 3 ? 1 : -1), b.z + c * (b.hd + 0.6) * (t < 3 ? 1 : -1)] : [b.x + Math.cos(t) * (R + 0.6), b.z + Math.sin(t) * (R + 0.6)]; if (free(...p)) spots.push(p); }
    const judge = (t, e, x, y) => { t.n++; if (!free(e.x, e.z) || !free.clearLine(x, y, e.x, e.z)) { t.bad++; t.s ||= [+x.toFixed(1), +y.toFixed(1)]; } };
    for (const [x, y] of spots.slice(0, 700)) {
      clear(); const o = F.makeHero(w, cls, { x, z: y, name: 'A', kind: 'ally', level: 25 }), s = o.abilities.find(q => q.summon && !q.summon.stationary); o.res.cur = o.res.max; C.useAbility(w, o, s.id, o.id); for (let i = 0; i < 400 && o.casting; i++) C.step(w, 0.02); const p = w.byId(o.petId); F.dressPets(w); if (p) judge(T.pet, p, x, y);
      if (caller) { clear(); h.x = x; h.z = y; h.hp = h.maxHp = 1e6; const m = F.makeMonster(w, caller, { x, z: y, level: 10 }); m.hp = m.maxHp * 0.5; m.autoTarget = h.id; const had = new Set(w.ents); G.step(0.001); for (const e of w.ents) if (e.summoned && !had.has(e)) judge(T.adds, e, x, y); }
    }
    clear(); out(id, 'calls', 'a pet called into or behind something', T.pet.n, T.pet.bad, T.pet.s, 'at'); if (T.adds.n) out(id, 'calls', 'adds called into or behind something', T.adds.n, T.adds.bad, T.adds.s, 'at');
  }
}
const bad = all.reduce((s, q) => s + q.bad, 0);
if (a.includes('--json')) console.log(JSON.stringify(all)); else {
  const by = {}; for (const q of all) { const t = by[q.kind + ': ' + q.what] ||= { n: 0, bad: 0, zones: 0, worst: null }; t.n += q.n; t.bad += q.bad; if (q.bad) { t.zones++; if (!t.worst || Math.abs(q.worst?.[0]) > Math.abs(t.worst[1][0])) t.worst = [q.zone, q.worst, q.unit]; } }
  for (const [k, t] of Object.entries(by)) console.log(t.bad ? 'BAD' : 'ok ', k.padEnd(60), `${t.bad} of ${t.n}`, t.bad ? `in ${t.zones} zones, e.g. ${t.worst[0]} ${t.worst[1]?.join(', ')} ${t.worst[2] === 'm' ? '(metres, x, z)' : ''}` : '');
  console.log(`${ids.length} zones, ${bad} problems`);
}
process.exitCode = bad ? 1 : 0;
