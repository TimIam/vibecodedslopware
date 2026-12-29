#!/usr/bin/env node
// A group member leading you across the real maps, in the real game without a screen: trips from a road or a hub to a place in
// the same field zone, at the zone's level, with the way bent round enemies (LEAD.avoid) and without. Counts what matters:
//   there     trips that got there        pulls   packs that attacked though nobody meant them to    ignored   enemies on the group
//   for 5 s while nobody fought at all            fetched members put back at your side (js/keep-up.js)       stuck    trips that stood still
//   cleared   packs fought on purpose     way     metres walked against the plain way                 ms       of the plan, a step
//   (processor time), worst: its longest step, slow: steps over 4 ms in 10,000
// The player here walks behind whoever leads, fights what fights, and says yes to clearing the way.
//   node tools/lead-sim.mjs [--trips 6] [--zones furrowfield,...] [--jobs 4] [--seed 1] [--v]       about a minute on a quiet machine
import { fork } from 'node:child_process'; import { fileURLToPath } from 'node:url'; 
import { ZONE, ZONES, QUESTS } from '../js/world.js'; import { rng, hashStr } from '../js/rng.js';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; }, DT = 1 / 20, H = Math.hypot;

async function zoneRun(zid, trips, seed) {
  const { createGame } = await import('../js/game.js'), { LEAD } = await import('../js/group-plan.js'), { pathTo } = await import('../js/nav.js'), { questMobs } = await import('../js/camps.js'); void questMobs;
  const spec = ZONE[zid], lv = Math.max(5, Math.round((spec.levels[0] + spec.levels[1]) / 2)), visit = QUESTS.find(q => q.objective.visit), out = [];
  const G = createGame({ seed }); await G.start({ name: 'Walker', race: 'hearthfolk', cls: 'stocker', ruleset: 'pve' }); G.char.level = lv; G.rebuildHero(); G.popup = null;
  for (const [i, cls] of ['bouncer', 'mender', 'hexer'].entries()) G.party.push({ id: 'k' + i, name: 'K' + i, cls, level: lv });
  G.enter('field', { zone: zid }); const Zn = G.zone, r = rng(hashStr('trips' + zid + seed)), pick = l => l[Math.floor(r() * l.length)], ground = () => G.world.canWalk || G.world.canStand;
  const roads = Zn.roads.filter(o => o.pts.length > 6).flatMap(o => o.pts), half = Zn.half - 20, inside = p => Math.abs(p[0]) < half && Math.abs(p[1]) < half;
  const quiet = p => !Zn.camps.some(c => c.members.some(m => H(m.x - p[0], m.z - p[1]) < 14));
  const plan = [];
  for (let k = 0; k < 4000 && plan.length < trips; k++) {
    const a = pick(roads), n = plan.length % 3, b = n === 0 ? pick(roads) : n === 1 ? (o => [o.x, o.z])(pick([...Zn.pois.map(p => (p.spot ? { x: p.spot[0], z: p.spot[1] } : p)), ...Zn.npcs, ...Zn.exits])) : [a[0] + (r() - 0.5) * 360, a[1] + (r() - 0.5) * 360], d = H(a[0] - b[0], a[1] - b[1]);
    if (d < 90 || d > 240 || !inside(a) || !inside(b) || !quiet(a) || !ground()(...a) || !ground()(...b)) continue;
    const way = pathTo(ground(), ...a, ...b, 1); if (way && !way.length) continue; const pts = [a, ...(way || [b])]; let len = 0; for (let i = 1; i < pts.length; i++) len += H(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (len > d * 2.2) continue; plan.push({ a, b, len });
  }
  for (const avoid of [true, false]) for (const t of plan) {
    LEAD.avoid = avoid; G.respawns = []; G.char.level = lv; G.char.xp = 0; G.char.ghost = null; G.enter('field', { zone: zid, at: t.a }); G.popup = null; const h = G.hero, w = G.world, P = G.plan; P.choose({ id: 'follow' });
    const ctx = () => ({ level: 25, quests: { active: { [visit.id]: { count: 0 } }, done: {}, story: {}, storyItems: [] }, prof: null, counts: {}, zone: zid, x: G.hero.x, z: G.hero.z, npcs: [], mobs: [], nodes: [], exits: [], dungeons: [], store: null, pois: [{ id: visit.objective.visit, x: t.b[0], z: t.b[1] }] });
    P.plug({ on: () => true, ctx, busy: () => false, sees: () => true }); P.choose({ id: 'quest' });
    const o = { avoid, there: 0, pulls: 0, ignored: 0, fetched: 0, stuck: 0, cleared: 0, walked: 0, len: t.len, ms: 0, worst: 0, slow: 0, n: 0, secs: 0, dead: 0, why: '' }, packs = new Set(), quietFor = new Map(), meant = new Set(), cleared = new Set();
    const cpu0 = process.cpuUsage().user, tick = P.tick; P.tick = () => { const a = process.cpuUsage(); tick(); const d = process.cpuUsage(a).user / 1000; o.ms += d; o.n++; if (d > o.worst) o.worst = d; if (d > 4) o.slow++; };
    let x = h.x, z = h.z, stood = 0, gone = 0; const most = 60 + t.len / 6 * 3, at = new Map();
    for (let i = 0; i < 240 / DT && o.secs < most; i++) {
      if (!h.alive || G.world !== w) { o.dead = 1; o.why = 'dead'; break; }
      const L = P.lead, us = new Set([h.id, ...w.ents.filter(e => e.kind === 'ally' || e.ownerId != null).map(e => e.id)]);
      if (P.target) meant.add(P.target.m.camp ?? P.target.m.id); if (L?.clear) for (const id of L.clear) { const m = w.byId(id); if (m) { meant.add(m.camp ?? id); cleared.add(m.camp ?? id); } }
      const foes = w.ents.filter(m => m.kind === 'monster' && m.alive && m.autoTarget != null && us.has(m.autoTarget) && !m.evading);
      for (const m of foes) { const k = m.camp ?? m.id; if (!packs.has(k)) { packs.add(k); if (!meant.has(k)) o.pulls++; } const f = w.ents.some(e => (e.kind === 'ally' || e === h) && e.alive && e.autoTarget != null && foes.some(o => o.id === e.autoTarget)) ? 0 : (quietFor.get(m.id) || 0) + DT; if (f > 5 && (quietFor.get(m.id) || 0) <= 5) o.ignored++; quietFor.set(m.id, f); }
      if (L?.block?.asked && G.time - L.block.at > 2) P.clear(true);
      const lead = L && w.ents.find(e => e.partyId === L.who); if (i % 5 === 0) {
        if (foes.length) { if (!G.fightTarget()) G.attack(foes.sort((a, b) => H(a.x - h.x, a.z - h.z) - H(b.x - h.x, b.z - h.z))[0]); }
        else if (lead && L.spot && L.phase !== 'out' && H(lead.x - h.x, lead.z - h.z) > 4) G.moveTo = { x: lead.x, z: lead.z, range: 3 };
      }
      for (const e of w.ents) if (e.kind === 'ally') { const p = at.get(e); if (p && H(p[0] - e.x, p[1] - e.z) > 8 && e.autoTarget == null && H(e.x - h.x, e.z - h.z) < 4) o.fetched++; at.set(e, [e.x, e.z]); }
      G.step(DT); G.popup = null; h.lastAct = 0; o.secs += DT; const d = H(h.x - x, h.z - z); x = h.x; z = h.z; if (d < 3) o.walked += d; if (foes.length) { stood = 0; o.fight = (o.fight || 0) + DT; } else stood = d > 0.01 ? 0 : stood + DT;
      if (H(h.x - t.b[0], h.z - t.b[1]) < 9) { o.there = 1; break; }
      if (!P.lead && i > 5 / DT) { gone += DT; if (gone > 30) { o.why ||= 'gave up: ' + P.over; break; } } else gone = 0;
      if (process.env.LEADSIM_LIVE && avoid && L?.clear && !P.target && !foes.length && i % 60 === 0) process.stderr.write(`  ${zid} idle clearing: ${[...L.clear].map(id => { const m = w.byId(id); return m ? `${m.name} L${m.level} ${m.alive ? H(m.x - h.x, m.z - h.z).toFixed(0) + ' m' : 'dead'} r${m.aggroR} sees ${w.canStand.clearLine(h.x, h.z, m.x, m.z)} cliff ${!!w.cliff?.(h.x, h.z, m.x, m.z)}` : 'gone'; }).join('; ')} hero L${lv} hp ${(h.hp / h.maxHp).toFixed(2)}\n`);
      if (process.env.LEADSIM_LIVE && avoid && !foes.length && stood > 6 && i % 100 === 0) process.stderr.write(`  ${zid} ${o.trip || ''} stands ${stood.toFixed(0)} s at ${h.x.toFixed(1)},${h.z.toFixed(1)}: ${L ? JSON.stringify({ phase: L.phase, s: +L.s.toFixed(1), len: +L.way.len.toFixed(0), at: L.at_, spot: L.spot, hold: L.hold, search: !!L.search, block: L.block && { s: L.block.s, big: L.block.big, asked: L.block.asked, pack: L.block.pack.map(m => m.name + ' ' + H(m.x - h.x, m.z - h.z).toFixed(0)) }, clear: !!L.clear, fought: !!L.fought, lead: lead && [lead.x, lead.z].map(Math.round) }) : 'over: ' + P.over} moveTo ${JSON.stringify(G.moveTo && { x: G.moveTo.x, z: G.moveTo.z, path: G.moveTo.path?.length })}\n`);
      if (stood > 40) { o.stuck = 1; o.why = 'stood ' + (P.lead?.phase || P.over) + (P.lead?.block ? ' block' : ''); break; }
    }
    if (!o.there && !o.why) o.why = 'late'; o.cleared = cleared.size; delete P.tick; P.tick = tick; o.trip = `${t.a.map(Math.round)}>${t.b.map(Math.round)}`; o.said = G.log.filter(l => /^\[Party\]/.test(l.msg)).slice(-3).map(l => l.msg.slice(8, 80)); o.zone = zid; o.cpu = (process.cpuUsage().user - cpu0) / 1e6; out.push(o); if (process.env.LEADSIM_LIVE) process.stderr.write(`${zid} ${avoid ? 'round' : 'straight'} ${o.trip} ${o.why || 'there'} pulls ${o.pulls} ignored ${o.ignored} cleared ${o.cleared} ${o.secs.toFixed(0)} s, cpu ${o.cpu.toFixed(1)} s, plan ${(o.ms / o.n).toFixed(3)} ms, worst ${o.worst.toFixed(1)} | ${o.said.join(' / ')}\n`);
  }
  return out;
}
if (process.send) { process.on('disconnect', () => process.exit()); process.on('message', async ({ zid, trips, seed }) => { let l; const log = console.log; console.log = () => { }; try { l = await zoneRun(zid, trips, seed); } catch (e) { l = { zid, error: e.stack.split('\n').slice(0, 4).join(' ') }; } console.log = log; process.send(l); }); }
else {
  const zones = opt('zones', '') ? opt('zones', '').split(',') : ZONES.map(z => z.id), trips = +opt('trips', 6), seed = +opt('seed', 1), all = []; let bad = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: Math.min(+opt('jobs', 4), zones.length) }, () => new Promise(done => { const c = fork(fileURLToPath(import.meta.url), [], { stdio: 'inherit' }), next = () => { const zid = zones.shift(); if (!zid) { c.kill(); return done(); } c.send({ zid, trips, seed }); }; c.on('message', l => { if (l.error) { bad++; console.log(l.zid, l.error); } else all.push(...l); next(); }); next(); })));
  const sum = (l, k) => l.reduce((n, o) => n + (o[k] || 0), 0), row = (name, l) => { const ok = l.filter(o => o.there); return `${name.padEnd(22)} ${String(sum(l, 'there')).padStart(4)}/${l.length} ${String(sum(l, 'pulls')).padStart(6)} ${String(sum(l, 'ignored')).padStart(8)} ${String(sum(l, 'fetched')).padStart(8)} ${String(sum(l, 'stuck')).padStart(6)} ${String(sum(l, 'dead')).padStart(5)} ${String(sum(l, 'cleared')).padStart(8)} ${(sum(ok, 'walked') / (sum(ok, 'len') || 1)).toFixed(2).padStart(6)} ${(sum(l, 'ms') / (sum(l, 'n') || 1)).toFixed(3).padStart(7)} ${Math.max(0, ...l.map(o => o.worst)).toFixed(1).padStart(6)} ${(sum(l, 'slow') / (sum(l, 'n') || 1) * 1e4).toFixed(1).padStart(5)}`; };
  console.log(`${''.padEnd(22)} there/trips  pulls  ignored  fetched  stuck  dead  cleared    way     ms  worst  slow`);
  if (args.includes('--v')) { for (const z of new Set(all.map(o => o.zone))) for (const a of [true, false]) { const l = all.filter(o => o.zone === z && o.avoid === a); if (l.length) console.log(row((a ? '' : '  straight ') + z, l)); } for (const o of all) if (o.avoid && (!o.there || o.pulls || o.ignored)) console.log(o.zone, o.trip, o.why || 'there', `pulls ${o.pulls} ignored ${o.ignored} cleared ${o.cleared} ${o.secs.toFixed(0)} s, fight ${(o.fight || 0).toFixed(0)} s`, o.said.join(' / ')); }
  console.log(row('round them', all.filter(o => o.avoid))); console.log(row('straight on', all.filter(o => !o.avoid))); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(bad ? 1 : 0);
}
