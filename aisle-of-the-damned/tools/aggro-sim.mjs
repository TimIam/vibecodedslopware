// Whom do monsters go for, and why? Plays the real game without a page for minutes on end and writes down every time a
// monster turns to somebody: how far away they were, who had its attention before, and which line of code moved it.
// A turn is UNPROVOKED when that person (or their pet) had done nothing to the monster since it was last at peace, was not
// inside its aggro distance, and no camp mate next to it was rightly after them.
//
//   node tools/aggro-sim.mjs [--mins 6] [--js <another js folder>] [--only furrowfield] [--list]
//
// Every play runs in a process of its own, a few at a time. --js points at another copy of js/ (git worktree, git archive)
// to count what an older version did.
import { spawn } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import path from 'node:path'; import os from 'node:os';
const me = fileURLToPath(import.meta.url), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const H = Math.hypot, SLOP = 0.6, BESIDE = 13;

/** Watch every monster of G's world. each(): call after every G.step. .turns: what happened. */
export function watch(G) {
  const S = { turns: [], secs: 0 }, seen = new WeakMap(); let now = [];
  const who = e => (!e ? null : e === G.hero ? 'hero' : e.isPet ? 'pet' : e.kind);
  const head = id => { const e = id == null ? null : G.world.byId(id); return e?.isPet ? e.ownerId : id; };
  const line = () => (new Error().stack.split('\n').slice(3).find(l => !/aggro-sim/.test(l)) || '').replace(/^.*at (\S+).*\/([\w-]+\.js):(\d+).*$/, '$2 $1');
  function meet(m) {
    let on = m.autoTarget; const r = { met: new Map(), evaded: false }; seen.set(m, r);
    const note = (id, why) => { const f = G.world.byId(id); if (f) now.push({ m, r, id, f, why, d: H(f.x - m.x, f.z - m.z), was: who(G.world.byId(on)), evading: !!m.evading }); };
    if (on != null) note(on, m.isSplit ? 'half of a slime' : 'summoned');
    Object.defineProperty(m, 'autoTarget', { configurable: true, enumerable: true, get: () => on, set: v => { if (v !== on && v != null) note(v, line()); on = v; } });
  }
  S.each = dt => {
    S.secs += dt; const w = G.world;
    for (const m of w.ents) if (m.kind === 'monster' && !seen.has(m)) meet(m);
    for (const ev of w.fx) {
      const use = ev.type === 'use', src = use ? ev.id : ev.src, m = src != null && w.byId(use ? ev.tgt : ev.id), r = m && seen.get(m);
      if (r && (use || ev.type === 'dmg' || ev.type === 'cc')) r.met.set(head(src), w.t);
    }
    for (const t of now) if (t.m.tauntedBy === t.id && t.m.tauntedUntil > w.t) t.r.met.set(head(t.id), w.t);
    // near enough: now, or at the moment it turned
    const local = t => t.d <= (t.m.aggroR || 9) + SLOP || t.r.met.has(head(t.id)) || t.m.def?.livestock;
    for (const t of now) t.ok = !t.evading && local(t);
    for (const t of now) {
      t.ok ||= !t.evading && w.ents.some(o => o !== t.m && o.kind === 'monster' && (o.camp === t.m.camp || o.summoned) && o.autoTarget === t.id && H(o.x - t.m.x, o.z - t.m.z) <= BESIDE && (now.find(x => x.m === o)?.ok || seen.get(o)?.met.has(head(t.id)) || seen.get(o)?.fair === t.id));
      if (t.ok) t.r.fair = t.id;
      S.turns.push({ at: +S.secs.toFixed(1), mon: t.m.name, who: who(t.f), was: t.was, d: +t.d.toFixed(1), aggro: t.m.aggroR, why: t.why, evading: t.evading, split: !!t.m.isSplit, ok: t.ok });
    }
    now = [];
    for (const m of w.ents) { const r = seen.get(m); if (r && m.autoTarget == null && (m.evading || w.t - m.lastCombatAt > 6)) r.met.clear(); }
  };
  return S;
}

const PLAYS = [];
for (const [zone, level] of [['furrowfield', 3], ['dewdrop_isle', 3], ['millbrook_downs', 6], ['dustmarket_ruins', 17]]) for (const agents of [true, false]) for (const [group, style] of [[0, 'walk'], [0, 'beside'], [4, 'hunt']]) {
  if (style === 'beside' && !agents) continue;
  PLAYS.push({ zone, level, agents, group, style, ruleset: zone === 'millbrook_downs' ? 'pvp' : 'pve' });
}
for (const dungeon of ['dun_root_cellar', 'dun_bone_pantry']) PLAYS.push({ zone: dungeon, dungeon, level: dungeon === 'dun_root_cellar' ? 7 : 17, agents: false, group: 4, style: 'hunt', ruleset: 'pve' });
async function play({ zone, dungeon, level, agents, group, style, ruleset }, mins, js) {
  const from = f => import(pathToFileURL(path.join(js, f)).href);
  const [{ createGame }, A, { rng }] = await Promise.all([from('game.js'), from('agents.js'), from('rng.js')]);
  Math.random = rng(77); let clock = 1.8e9;
  const G = createGame({ seed: 5 }); G.agents.now = () => clock;
  await G.start({ name: 'Tess', race: 'hearthfolk', cls: 'butcher', ruleset, agents }); G.popup = null; G.char.level = level; G.rebuildHero();
  for (let i = 0; i < group; i++) G.party.push({ id: 'm' + i, name: 'Mate' + i, cls: ['bouncer', 'mender', 'hexer', 'wrangler'][i], level });
  G.enter(dungeon ? 'dungeon' : 'field', { zone, dungeon }); G.popup = null; G.gainXp = () => {};
  const way = dungeon ? null : A.planRoads(G.zone, A.createCast(3).find(a => A.zonesFor(a.level).includes(zone)), 9), S = watch(G), dt = 0.05; let q = null, ms = 0, t0;
  let along = 40, prey = null, since = 0; if (way) { const p = A.at(way, along); G.hero.x = p.x; G.hero.z = p.z; for (const a of G.world.ents) if (a.kind === 'ally') { a.x = p.x + 1; a.z = p.z + 1; } }
  for (let t = 0; t < mins * 60; t += dt) {
    clock += dt; const h = G.hero; h.hp = h.maxHp; for (const a of G.world.ents) if (a.kind === 'ally') a.hp = Math.max(a.hp, a.maxHp * 0.5);
    G.popup = null;
    if (style === 'beside') {      // minds its own business 15 m from somebody who hunts, and goes for nobody
      if (!q?.ent?.alive || t - since > 60) { q = G.agents.debug().recs.find(o => o !== q && o.on && o.shown && !o.downUntil && o.place?.zone === zone && o.pos?.hunt) || null; since = t; }
      const p = q && (q.ent || q.pos); if (p) { const d = H(p.x - h.x, p.z - h.z); if (d > 60) { h.x = p.x + 15; h.z = p.z; } else if (d > 18) { h.x += (p.x - h.x) / d * 6 * dt; h.z += (p.z - h.z) / d * 6 * dt; } }
    } else {
      if (style === 'hunt' && (!prey?.alive || prey.evading || t - since > 40)) { prey = t - since > 5 ? G.world.ents.filter(m => m.kind === 'monster' && m.alive && !m.ai && !m.evading && !m.def?.livestock && m.level <= level + 2 && !m.worldBoss && (dungeon || H(m.x - h.x, m.z - h.z) < 28)).sort((a, b) => H(a.x - h.x, a.z - h.z) - H(b.x - h.x, b.z - h.z))[0] || null : null; if (prey) { since = t; G.attack(prey); } }
      const busy = prey?.alive, p = busy ? prey : way ? A.at(way, along % A.TURN) : h, d = H(p.x - h.x, p.z - h.z);
      if (!busy) along += dt; if (d > (busy ? 2 : 0.3)) { const s = Math.min(d, 6 * dt) / d; h.x += (p.x - h.x) * s; h.z += (p.z - h.z) * s; }
    }
    t0 = performance.now(); G.step(dt); ms += performance.now() - t0; S.each(dt);
  }
  return { turns: S.turns, ms: ms / (mins * 60 / dt) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === me) {
  const mins = +arg('mins', 6), js = path.resolve(arg('js', path.join(path.dirname(me), '..', 'js'))), one = arg('play');
  if (one != null) { const R = await play(PLAYS[+one], mins, js); process.stdout.write(JSON.stringify(R), () => process.exit(0)); } else {
    const want = PLAYS.map((p, i) => [p, i]).filter(([p]) => !arg('only') || JSON.stringify(p).includes(arg('only'))), out = [];
    const run = ([p, i]) => new Promise(ok => { const c = spawn(process.execPath, [me, '--play', String(i), '--mins', String(mins), '--js', js], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', d => s += d); c.on('close', () => { try { out[i] = JSON.parse(s); } catch { out[i] = null; } ok(); }); });
    const todo = [...want]; await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length >> 1)) }, async () => { while (todo.length) await run(todo.shift()); }));
    const all = [], count = (l, k) => { const n = {}; for (const x of l) n[k(x)] = (n[k(x)] || 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([a, b]) => `${b} x ${a}`).join('; '); };
    let failed = 0;
    for (const [p, i] of want) {
      const name = `${p.zone} ${p.ruleset} ${p.agents ? 'agents' : 'no agents'} ${p.group ? 'group of ' + (p.group + 1) : 'alone'} ${p.style}`; if (!out[i]) { failed++; console.log('FAILED', name); continue; }
      const bad = out[i].turns.filter(t => !t.ok), mine = bad.filter(t => t.who === 'hero'); all.push(...out[i].turns);
      console.log(`${name.padEnd(56)} turns ${String(out[i].turns.length).padStart(4)}  unprovoked ${String(bad.length).padStart(3)}  at the player ${String(mine.length).padStart(3)}  farthest ${Math.max(0, ...mine.map(t => t.d)).toFixed(0)} m  ${out[i].ms.toFixed(2)} ms a step`);
      if (process.argv.includes('--list')) for (const t of bad) console.log('   ', JSON.stringify(t));
    }
    const bad = all.filter(t => !t.ok), mine = bad.filter(t => t.who === 'hero');
    console.log(`\n${mins * want.length} minutes: ${all.length} turns, ${bad.length} unprovoked, ${mine.length} of them at the player`);
    console.log('at the player, by line: ', count(mine, t => t.why + (t.evading ? ' (walking home)' : '')) || '-'); console.log('at anybody, by line:    ', count(bad, t => `${t.who} ${t.why}${t.evading ? ' (walking home)' : ''}`) || '-');
    process.exit(failed ? 1 : 0);
  }
}
