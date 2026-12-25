// How js/world.js and js/props.js were made: the first game's rules with these edits, so its fixes can be carried over.
//   node the-endgame-is-we/tools/fork.mjs      (writes js/world.js and js/props.js again)
// Every edit must match exactly once (or n times where it says so), or nothing is written.
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url), rd = p => fs.readFileSync(new URL(p, ROOT), 'utf8').replace(/\r\n/g, '\n');
let src, bad = 0;
const R = (a, b, n = 1) => {
  const c = src.split(a).length - 1;
  if (c !== n) { console.error(`expected ${n}, found ${c}:`, a.slice(0, 120)); bad++; return; }
  src = src.split(a).join(b);
};

// ------------------------------------------------------------------------------------------------ props.js
src = rd('the-endgame-is-me/js/props.js');
R("import { tally } from './tally.js';", "import { tally } from './stubs.js';\nimport { nearBoss } from './pair.js';");
R(`function updateCritters(g, dt) {
  const b = g.boss;
  for (const c of g.critters) {
    if (c.dead) continue;`, `function updateCritters(g, dt) {
  for (const c of g.critters) {
    if (c.dead) continue;
    const b = nearBoss(g, c.x, c.y);`);
const props = src;

// ------------------------------------------------------------------------------------------------ world.js
src = rd('the-endgame-is-me/js/world.js');
src = src.replace(/^\/\/ [\s\S]*?(?=import)/, `// The Endgame is We: the rules, with no DOM. A fork of the first game's world.js for two bosses (tools/fork.mjs has every
// edit). Each boss has a kit in g.kits: the boss itself, its abilities, their levels, its slots, its look and its points.
// g.who says whose turn it is, and g.boss, g.abil, g.slots and so on are that kit's (pair.js), so the code below still
// reads as if there were one boss. Both players run this same file on the same inputs (session.js), so everything in
// here must come out the same on both machines: chance only from g.rng, time only from g.t.

`);
R("import { tally } from './tally.js';\nimport { achieve, bump } from './achievements.js';", "import { tally, achieve, bump } from './stubs.js';\nimport { pairUp, use, nearBoss, nearWho, living, resetPair, pairStep, gap, duoReady, updateSpecials, SPECIALS } from './pair.js';");
R("export const BOSS_HP = 4000, BOSS_SPEED = 23, BOSS_R = 10;", "export const BOSS_HP = 4000, BOSS_SPEED = 25, BOSS_R = 10;");
R(`export const KEY_HINT = { space: 'SPC', shake: 'SPACE' };`, `export const KEY_HINT = { space: 'SPC', shake: 'SPACE', duo: 'F' };`);
R("  king:      { role: 'king',", "  ...SPECIALS,\n  king:      { role: 'king',");

// a seeded generator whose state can be read and set, for the copy of the world a player gets when they rejoin
const mb = src.slice(src.indexOf('function mulberry32(a) {'), src.indexOf('export const makeRng'));
R(mb, `function mulberry32(a) {
  const f = () => { f.s = (f.s + 0x6D2B79F5) | 0; let t = Math.imul(f.s ^ (f.s >>> 15), 1 | f.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.s = a | 0;
  return f;
}
export const rngFrom = s => mulberry32(s);
export { SECRET as SECRET_LEVEL };
`);

// a new run: two of everything that is the boss's own
R('export function createGame(seed = (Math.random() * 2 ** 32) >>> 0, look) {\n  const rng = mulberry32(seed);\n  const g = {',
  `export function createGame(seed = (Math.random() * 2 ** 32) >>> 0, looks, names) {
  const pair = Array.isArray(looks) ? looks : [looks, null];
  const rng = mulberry32(seed);
  const kits = pair.map((look, i) => ({ look: { head: 0, horns: 0, neck: 0, back: 0, tail: 0, limbs: 0, legs: 0, marker: 0, fur: null, ...look }, name: names?.[i] }));
  const g = {
    kits, who: 0,`);
{
  const a = src.indexOf('    boss: {\n      x: 0, y: 0, face: 0, r: BOSS_R'), z = src.indexOf('    units: [], parties: []', a);
  const boss = src.slice(a, z); src = src.slice(0, a) + src.slice(z);
  const body = boss.trim().replace(/^boss: /, '').replace(/,$/, '');
  R('  applyLevels(g);\n  loadLevel(g, 1);\n  return g;', `  for (const k of kits) {
    k.boss = ${body.replace(/\n/g, '\n  ')};
    if (k.name) k.boss.name = k.name;
    Object.assign(k, { abil: null, lvl: {}, owned: new Set(ABILITIES.filter(a => a.start).map(a => a.id)), slots: ['swipe', 'breath', 'stomp', null, null], points: 0, spent: 0, thought: null, thoughtT: 4, lastThought: null, entering: null });
  }
  pairUp(g);
  for (let i = 0; i < 2; i++) { use(g, i); applyLevels(g); }
  loadLevel(g, 1);
  return g;`);
}
R(`    abil: null, owned: new Set(ABILITIES.filter(a => a.start).map(a => a.id)), lvl: {},
    slots: ['swipe', 'breath', 'stomp', null, null],   // Roar is not in here: it lives on Space
    look: { head: 0, horns: 0, neck: 0, back: 0, tail: 0, limbs: 0, legs: 0, marker: 0, fur: null, ...look },
`, '');
R('score: 0, points: 0, spent: 0, mult: 1,', 'score: 0, mult: 1,');
R('banner: null, thought: null, thoughtT: 4, clear: null,', 'banner: null, clear: null,');
R(`  const p = m.mode === 'patrol' ? pathAt(m, Math.min(26, m.len * 0.15)) : m.start;
  Object.assign(g.boss, { x: p.x, y: p.y, face: p.face || 0 });`, `  const p = m.mode === 'patrol' ? pathAt(m, Math.min(26, m.len * 0.15)) : m.start, q = m.start2 || { x: p.x + 4, y: p.y + 30 };
  g.kits.forEach((k, i) => { const s = i ? q : p; Object.assign(k.boss, { x: s.x, y: s.y, face: s.face || 0 }); });`);
R("  g.water = null; g.pgrid = null; g.chaos = 0; g.vengeT = 0;\n  g.boss.ward = 0;", "  g.water = null; g.pgrid = null; g.chaos = 0; g.vengeT = 0;\n  use(g, 0); resetPair(g);");
R("  g.entering = null;\n  if (m.enter) {", "  for (const k of g.kits) k.entering = null;\n  if (m.enter) {");

// the camera sits between them
R("  const m = g.map, b = g.boss;\n  const tx = m.wrapW", "  const m = g.map, A = g.kits[0].boss, B = g.kits[1].boss, b = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };\n  const tx = m.wrapW");

// the next level: both of them, and whoever was down is up again
R("  const n = L ? g.map.n : g.map.n + 1;\n  const b = g.boss;\n", "  const n = o.n ?? (L ? g.map.n : g.map.n + 1);\n  for (const { boss: b } of g.kits) {\n  if (b.dead) { b.dead = false; b.hp = b.maxhp * 0.5; }\n  b.deadT = 0; b.scale = 1; b.pin = null;\n");
R("  for (const k in b.cd) b.cd[k] = 0;\n  Object.assign(g, { lastMark", "  for (const k in b.cd) b.cd[k] = 0;\n  }\n  Object.assign(g, { lastMark");
R("if (o.drop) { g.entering = { drop: true }; b.z = 90; }", "if (o.drop) g.kits.forEach((k, i) => { k.entering = { drop: true, t: -0.3 * i }; k.boss.z = 90; });");
R("if (n > lastLevel()) { g.map.n = 5; nextMap(g, SECRET, { label: '??', drop: true }); return; }", "if (n > lastLevel()) { g.map.n = 5; nextMap(g, SECRET, { label: 'MOO', drop: true }); return; }");

// the step: ins is [player 1's input, player 2's]
R("export function step(g, inp, dt) {", "export function step(g, ins, dt) {");
R("  if (!g.balls || g.steps || !g.shots) migrate(g);\n", '');
R("  if (g.scene) sceneStep(g, dt);\n  else updateBoss(g, inp, dt);\n", "  if (g.scene) sceneStep(g, dt);\n  else for (let i = 0; i < 2; i++) { use(g, i); updateBoss(g, ins[i] || NO_INPUT, dt); }\n  use(g, 0);\n  pairStep(g, ins, dt, LAPI);\n");
R("  for (const p of g.parties) updateParty(g, p, dt);\n  for (const u of g.units) if (!u.dead) updateUnit(g, u, dt);\n  for (const a of g.adds) if (!a.dead) updateAdd(g, a, dt);\n",
  "  for (const p of g.parties) { const u = p.units.find(v => !v.dead && !v.gone); if (u) use(g, nearWho(g, u.x, u.y, p.tb)); p.tb = g.who; updateParty(g, p, dt); }\n  updateSpecials(g, dt, LAPI);\n  for (const u of g.units) if (!u.dead) { aim(g, u, dt); updateUnit(g, u, u.tempo > g.t ? dt * 1.35 : dt); }\n  for (const a of g.adds) if (!a.dead) { use(g, a.w || 0); updateAdd(g, a, dt); }\n  use(g, 0);\n");
R(`  if (g.boss.dead) {
    g.boss.deadT += dt;`, `  for (const k of g.kits) if (k.boss.dead) k.boss.deadT += dt;
  if (!living(g).length) {`);
R("if (g.boss.deadT > (g.lootChat?.long ?? 4) && !g.over)", "if (Math.min(...g.kits.map(k => k.boss.deadT)) > (g.lootChat?.long ?? 4) && !g.over)");
R("if (g.won && !g.boss.dead) {", "if (g.won && living(g).length) {");
R("if (g.clear && !g.boss.dead) {", "if (g.clear && living(g).length) {");
R("export function addScore(g, n) { g.score += n; g.points += n; }", `const NO_INPUT = { mx: 0, my: 0, ax: 0, ay: 0, press: {}, hold: {} };
// who a hero is fighting: whoever is nearer, with some reluctance to change their mind. Raids split up between the two
function aim(g, u, dt) {
  if (u.role === 'rider') { if (u.tb == null || (g.kits[u.tb].boss.dead && u.state !== 'climb')) u.tb = nearWho(g, u.x, u.y); use(g, u.tb); return; }
  u.tbT = (u.tbT ?? 0) - dt;
  if (u.tb == null || u.tbT <= 0 || g.kits[u.tb].boss.dead) {
    u.tbT = 0.8 + (u.id % 5) * 0.2;
    if (!(u.locked && u.tb != null && !g.kits[u.tb].boss.dead)) u.tb = nearWho(g, u.x, u.y, u.tb, u.party.type === 'raid' ? u.party.units.indexOf(u) & 1 : null);
  }
  use(g, u.tb);
}
// what both players earn, both players get to spend
export function addScore(g, n) { n = Math.round(n * (g.map?.level.ptsK ?? 1)); g.score += n; for (const k of g.kits) k.points += n; }`);
R("  win: g => winGame(g),", "  win: (g, title, sub) => winGame(g, title, sub),\n  newParty: (g, type) => newParty(g, type), mkUnit: (g, p, cls, x, y) => mkUnit(g, p, cls, x, y), engage: (g, p, why) => engage(g, p, why),\n  kill: (g, u) => kill(g, u), knock: (u, b, kb) => knock(u, b, kb), clampArena: u => clampArena(u), moveTo: (u, x, y, s, dt) => moveTo(u, x, y, s, dt),\n  nextMap: (g, L, o) => nextMap(g, L, o), push: (g, i, dx, dy) => { use(g, i); const b = g.boss; moveBoss(g, b.x + dx, b.y + dy); }, secret: SECRET, edgeSpot: g => edgeSpot(g, true),");

// one boss's turn
R("    g.vengeT += dt;\n    if (g.vengeT > 4)", "    if (g.who === 0) g.vengeT += dt;\n    if (g.who === 0 && g.vengeT > 4)");
R("  if (b.dead) return;\n  if (g.walkoff)", "  if (b.dead) { b.moving = false; b.flash = 0; return; }\n  if (g.walkoff)");
R("if (u.role !== 'rider' || u.dead || u.gone) continue;\n    if (u.state === 'climb') return 1;", "if (u.role !== 'rider' || u.dead || u.gone || (u.tb ?? g.who) !== g.who) continue;\n    if (u.state === 'climb') return 1;");
R("g.units.some(u => u.role === 'rider' && u.state === 'climb' && !u.dead) ? 'shake'", "g.units.some(u => u.role === 'rider' && u.state === 'climb' && !u.dead && u.tb === g.who) ? 'shake'");
R("      if (u.role === 'rider' && u.state === 'climb') { shakeRider(g, u); continue; }", "      if (u.role === 'rider' && u.state === 'climb') { if (u.tb === g.who) shakeRider(g, u); continue; }");
R("  // everybody sees the telegraph and decides whether they will move\n  for (const u of g.units) {", "  // everybody sees the telegraph and decides whether they will move\n  for (const u of g.units) {\n    if (u.tb !== g.who && Math.hypot(u.x - b.x, u.y - b.y) > 90) continue;");
R("      u.fear = d.fear * (0.8 + g.rng() * 0.4);", "      if (CLASS[u.cls].brave) { bark(g, u, 'NO.'); continue; }\n      u.fear = d.fear * (0.8 + g.rng() * 0.4); u.fearOf = g.who;");
R("    moveDir(u, u.x - b.x + Math.sin(g.t * 3 + u.id) * 20, u.y - b.y", "    const fb = g.kits[u.fearOf ?? g.who].boss;\n    moveDir(u, u.x - fb.x + Math.sin(g.t * 3 + u.id) * 20, u.y - fb.y");

R("  if (b.evade || b.dead || g.walkoff || g.scene || g.entering) return;   // nothing", "  if (b.evade || b.dead || g.duo || g.walkoff || g.scene || g.entering) return;   // nothing");
// a boss at nothing is down, not dead: the other one can bring it round
R("    b.hp = 0; b.dead = true; b.act = null; b.taunt = null;\n", "    b.hp = 0; b.dead = true; b.deadT = 0; b.rev = 0; b.act = null; b.queue = null; b.taunt = null; b.pinned = 0; b.pin = null; dropCarry(g);\n    if (living(g).length) {\n      g.events.push('bossdown'); g.shake = 0.5;\n      banner(g, `${b.name} IS DOWN`, 'STAND CLOSE. TRUE LOVE DOES THE REST.', 3.5);\n      return;\n    }\n");
R("  if (!b.dead || !c) return;\n  const here", "  if (living(g).length || !c) return;\n  const here");
R("  if (g.boss.dead || d.final || g.clear", "  if (!living(g).length || d.final || g.clear");
R("  if (g.units.length > 60 || g.boss.evade) {", "  if (g.units.length > 60) {");
R("Math.hypot(e.x - g.boss.x, e.y - g.boss.y) > 110) return e;", "g.kits.every(k => Math.hypot(e.x - k.boss.x, e.y - k.boss.y) > 80)) return e;");
R("if (p.final && !g.boss.dead) {", "if (p.final && living(g).length) {");
R("if (esc && (g.boss.dead || g.clear || g.won)) return;", "if (esc && (!living(g).length || g.clear || g.won)) return;");
R("  g.boss.act = null; g.boss.taunt = null;\n", "  for (const k of g.kits) { k.boss.act = null; k.boss.taunt = null; }\n");
R("  if (g.boss.taunt?.u === u) g.boss.taunt = null;", "  for (const k of g.kits) if (k.boss.taunt?.u === u) k.boss.taunt = null;");
R("function winGame(g) {", "function winGame(g, title = 'THE END', sub = 'OF THE GAME.') {");
R("  banner(g, 'THE KINGDOM IS RUBBLE', 'EVERY HERO LEFT IS RUNNING. YOU WIN.', 7);", "  banner(g, title, sub, 7);");
R("  if (b.dead && !u.burn) { u.moving = false;", "  if (!living(g).length && !u.burn) { u.moving = false;");
R("  if (b.dead) { a.moving = false; a.z = 0; return; }", "  if (b.dead) { heel(g, a, dt); a.z = 0; return; }");

// telegraphs from either of them
R("  const tele = telegraph(g);\n  if (tele && u.state !== 'afk') {", "  let tele = telegraph(g);\n  if (!(tele && inZone(g, tele, u.x, u.y, 4))) { use(g, 1 - g.who); const t2 = telegraph(g); if (t2 && inZone(g, t2, u.x, u.y, 4)) tele = t2; else use(g, 1 - g.who); }\n  if (tele && u.state !== 'afk') {");
R("      u.cast = 0;\n      clampArena(u);\n      return;\n    }\n  } else u.inCone = false;", "      u.cast = 0;\n      clampArena(u);\n      return;\n    }\n  } else u.inCone = false;\n  use(g, u.tb);");
R("  // one of the boss's adds is in the way", "  if (CLASS[u.cls].ai && p.engaged && CLASS[u.cls].ai(g, u, dt, LAPI)) { clampArena(u); return; }\n\n  // one of the boss's adds is in the way");
R("        hurtBoss(g, c.dmg * p.power, u);\n        if (g.rng() < 0.5)", "        hurtBoss(g, c.dmg * p.power * (c.bite ? c.bite(g, u) : 1), u);\n        if (g.rng() < 0.5)");

// bolts remember who they were meant for
R("  const b = g.boss;\n  for (const o of g.bolts) {\n    o.t += dt;", "  for (const o of g.bolts) {\n    use(g, o.w ??= o.u?.tb ?? g.who);\n    const b = g.boss;\n    o.t += dt;");
R("    // nobody stands inside the boss, or inside an add\n    const b = g.boss, dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), min = b.r + 2;\n    if (d < min && d > 0.001 && !b.dead && !(b.act && b.act.z > 0)) { a.x = b.x + dx / d * min; a.y = b.y + dy / d * min; }",
  "    // nobody stands inside a boss, or inside an add\n    for (const { boss: b } of g.kits) {\n      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), min = b.r + 2;\n      if (d < min && d > 0.001 && !b.dead && !(b.act && b.act.z > 0)) { a.x = b.x + dx / d * min; a.y = b.y + dy / d * min; }\n    }");
R("  const b = g.boss;\n  for (const m of g.adds) {\n    const dx = m.x - b.x", "  for (const { boss: b } of g.kits) for (const m of g.adds) {\n    const dx = m.x - b.x");
R("const necrosOf = g => g.adds.filter(a => a.kind === 'necro' && !a.dead);", "const necrosOf = g => g.adds.filter(a => a.kind === 'necro' && !a.dead && a.w === g.who);");
R("  const a = { id: g.nextId++, kind, x: clamp(x, AR.x0, AR.x1)", "  const a = { id: g.nextId++, w: g.who, kind, x: clamp(x, AR.x0, AR.x1)");

// shots off walls: each picks the nearer boss, and hits whichever it meets
R("  const b = g.boss, L = g.map.level, cd = (g.shotCd ||= { arrow: 1, bolt: 4 });", "  use(g, living(g).length ? living(g)[Math.floor(g.t * 0.7) % living(g).length] : 0);\n  let b = g.boss;\n  const L = g.map.level, cd = (g.shotCd ||= { arrow: 1, bolt: 4 });");
R("    if (b.dead || b.evade || g.walkoff || g.scene || g.entering || o.z > SHOT_TALL", "    use(g, nearWho(g, o.x, o.y)); b = g.boss;\n    if (b.dead || b.evade || g.walkoff || g.scene || g.entering || o.z > SHOT_TALL");

// striking the same hero, both of you, is what this is about
R("  if (g.rec) { g.rec.all.add('u' + u.id); if (!isPet(u))", "  if (CLASS[u.cls].guard) { amt = CLASS[u.cls].guard(g, u, amt, LAPI); if (!(amt > 0)) return; }\n  if (amt > 2) (u.hb ||= {})[g.who] = g.t;\n  if (g.rec) { g.rec.all.add('u' + u.id); if (!isPet(u))");
R("  const pts = Math.round(base * g.mult);\n  addScore(g, pts);\n  g.kills++;", "  const duo = !!u.hb && u.hb[0] > g.t - 4 && u.hb[1] > g.t - 4;\n  const pts = Math.round((CLASS[u.cls].pts || base) * g.mult * (duo ? 2 : 1));\n  addScore(g, pts);\n  g.kills++;\n  g.onKill?.(u, duo);\n  loveKill(g, u, duo);\n  CLASS[u.cls].die?.(g, u, LAPI);");
R("function hurt(g, u, amt) {", "// (the bond meter: see pair.js) a kill you both had a hand in is worth a good deal more\nfunction loveKill(g, u, duo) {\n  if (duo) { g.duos = (g.duos || 0) + 1; g.love = Math.min(1, g.love + 0.03); text(g, u.x, u.y - 13, 'TOGETHER', 'pink', 0.9); part(g, u.x, u.y - 4, 0, -16, 0.9, '#ff7ab8'); }\n  else g.love = Math.min(1, g.love + 0.006);\n}\n\nfunction hurt(g, u, amt) {");

// who comes: each level has its own guests, taking places among the DPS
R("  for (let i = 0; i < 3; i++) comp.push(pool.splice(Math.floor(g.rng() * pool.length), 1)[0]);\n  return comp;", "  for (let i = 0; i < 3; i++) comp.push(pool.splice(Math.floor(g.rng() * pool.length), 1)[0]);\n  const G = g.map.level.guests;\n  if (G && g.rng() < 0.75) comp[4] = pick(g, G);\n  return comp;");
R("    comp.push(lock ? 'warlock' : ranged[(i >> 1) % 2]);\n  }\n  return comp;", "    comp.push(lock ? 'warlock' : ranged[(i >> 1) % 2]);\n  }\n  const G = g.map.level.guests;\n  if (G) for (let i = 0, n = Math.round(size / 7); i < n; i++) comp[comp.length - 1 - i * 2] = G[i % G.length];\n  return comp;");
R("  banner(g, 'A QUIET MAN ON A HORSE', 'HE WANTS TO CLIMB YOUR FUR.');", "  banner(g, 'A QUIET MAN ON A HORSE', 'HE IS CHOOSING BETWEEN YOU.');");
R("if (!quiet) banner(g, 'A 5-MAN HAS ZONED IN', 'TANK, HEALER, THREE DPS. ONE IS AFK.');", "if (!quiet) banner(g, 'A 5-MAN HAS ZONED IN', 'THERE ARE TWO BOSSES. THE GUIDE SAID ONE.');");

// the scene that takes them down into the secret level, and the one that brings them back
R("  const s = g.scene, b = g.boss, S = SCENE[s.kind];\n  s.t += dt;\n  b.moving = false; b.act = null;", "  const s = g.scene, S = SCENE[s.kind];\n  s.t += dt;\n  for (const { boss: b } of g.kits) { b.moving = false; b.act = null; }");
R("    b.x += (s.x - b.x) * Math.min(1, dt * (1 + 6 * k)); b.y += (s.y - b.y) * Math.min(1, dt * (1 + 6 * k));\n    b.face += dt * (3 + 14 * k);\n    b.scale = Math.max(0, 1 - k);", "    for (const { boss: b } of g.kits) {\n      b.x += (s.x - b.x) * Math.min(1, dt * (1 + 6 * k)); b.y += (s.y - b.y) * Math.min(1, dt * (1 + 6 * k));\n      b.face += dt * (3 + 14 * k);\n      b.scale = Math.max(0, 1 - k);\n    }");
R("    b.scale = 1;\n    const kind = s.kind;", "    for (const { boss: b } of g.kits) b.scale = 1;\n    const kind = s.kind;");
R("nextMap(g, SECRET, { label: '??', banner: ['THE UDDERLY SECRET LEVEL', 'SOMETHING IS MOOING IN THE DARK'], drop: true });", "{ g.foundCow = true; g.events.push('cowunlock'); nextMap(g, SECRET, { label: 'MOO', banner: ['THERE IS A COW LEVEL', 'IT WAS HERE THE WHOLE TIME. BRING A DATE.'], drop: true }); }");
R("else { g.events.push('cowunlock'); nextMap(g, null, { drop: true, banner: null }); banner(g, `LEVEL ${g.map.n}: ${g.map.level.name}`, 'COW SKIN UNLOCKED IN PHENOTYPE', 5); }", "else nextMap(g, null, { drop: true });");
R("  const b = g.boss;\n  g.scene = { kind, t: 0, x, y, seed: Math.floor(g.rng() * 1e6) };\n  Object.assign(b, { act: null, queue: null, taunt: null, haste: 0, pinned: 0, pin: null, stunT: 0 });\n  dropCarry(g);", "  g.scene = { kind, t: 0, x, y, seed: Math.floor(g.rng() * 1e6) };\n  for (let i = 0; i < 2; i++) { use(g, i); Object.assign(g.boss, { act: null, queue: null, taunt: null, haste: 0, pinned: 0, pin: null, stunT: 0 }); dropCarry(g); }\n  use(g, 0);");

// a second time through
{
  const a = src.indexOf('export function newGamePlus('), z = src.indexOf("// The ending: back in the clearing");
  src = src.slice(0, a) + `export function newGamePlus(prev, seed) {
  const g = createGame(seed, prev.kits.map(k => k.look), prev.kits.map(k => k.boss.name));
  g.ng = (prev.ng || 0) + 1;
  prev.kits.forEach((k, i) => { use(g, i); loadKit(g, k); });
  use(g, 0);
  return g;
}
// puts a saved kit (abilities, levels, slots, points) into the boss whose turn it is
export function loadKit(g, k) {
  g.owned = new Set(k.owned); g.lvl = { ...k.lvl }; g.slots = [...k.slots]; g.points = k.points || 0;
  applyLevels(g);
  g.boss.hp = k.hp > 0 ? Math.min(g.boss.maxhp, k.hp) : g.boss.maxhp;
}
`;
}
R("  const power = type === 'rider' ? 1 : 1 + (g.map.n - 1) * 0.28 +", "  const power = type === 'rider' ? 1 : 1 + (g.map.n - 1) * TUNE.perLevel +");
R('hp: c.hp * p.power * (1 + NG_HP * g.ng), maxhp: c.hp * p.power * (1 + NG_HP * g.ng),', 'hp: c.hp * p.power * TUNE.hp * (1 + NG_HP * g.ng), maxhp: c.hp * p.power * TUNE.hp * (1 + NG_HP * g.ng),');
R('g.chaos = Math.min(1.25, g.chaos + c / g.map.chaosNeed);', 'if (living(g).length === 2 && gap(g) < 70) c *= 2;   // side by side counts double\n  g.chaos = Math.min(1.25, g.chaos + c / g.map.chaosNeed);');
R("const WIPE = {", "// the pair of you hit twice as hard as one boss did, so there is more of everybody\nexport const TUNE = { perLevel: 0.12, hp: 2, dmg: 1.6 };\nconst WIPE = {");
R("  if (u.state === 'flee') {\n", "  if (u.state === 'flee') {\n    if ((u.runT = (u.runT || 0) + dt) > 14) { u.gone = true; return; }   // (a shore in the way: they swim for it)\n");
R('  let dmg = amt * (1 + NG_HIT * g.ng);', '  let dmg = amt * (1 + NG_HIT * g.ng) * (u === WALL_U ? 1 : TUNE.dmg);');
{ // (the first game's store reel is not used here)
  const a = src.indexOf("// ---------------------------------------------------------------------------------------------- the store's demo reel"), z = src.indexOf('function part(g, x, y, vx, vy, life, kind)');
  const pre = src.lastIndexOf('//', src.lastIndexOf('\n', z - 1));
  src = src.slice(0, a) + src.slice(z);
}
if (bad) { console.error(bad + ' edits did not match; nothing written'); process.exit(1); }
fs.writeFileSync(new URL('the-endgame-is-we/js/props.js', ROOT), props);
fs.writeFileSync(new URL('the-endgame-is-we/js/world.js', ROOT), src);
console.log('ok', src.split('\n').length, 'lines');

// ------------------------------------------------------------------------------------------------ render3d.js
bad = 0;
src = rd('the-endgame-is-3d/js/render3d.js');
src = src.replace(/from '\.\//g, "from '/the-endgame-is-3d/js/");
R('export const hooks = {', `// (two bosses: whichever of them this one is after)
const foeOf = (g, u) => g.kits ? g.kits[u.tb ?? g.who].boss : g.boss;
export const hooks = {`);
R('const b = g.boss, c = CLASS[u.cls] || {}', 'const b = foeOf(g, u), c = CLASS[u.cls] || {}', 2);
R('heading(v, u.x, u.y, b.x, b.y, dt)', 'heading(v, u.x, u.y, foeOf(g, u).x, foeOf(g, u).y, dt)', 4);
R(`_be.set(0, -Math.atan2(b.y - u.y, b.x - u.x), 0);`, `_be.set(0, -Math.atan2(foeOf(g, u).y - u.y, foeOf(g, u).x - u.x), 0);`);
R(`const dist = castR < 1e9 || inkR < 1e9 ? Math.hypot(u.x - b.x, u.y - b.y) : 0;`, `const dist = castR < 1e9 || inkR < 1e9 ? Math.min(...g.kits.map(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y))) : 0;`);
R(`? dist || Math.hypot(u.x - b.x, u.y - b.y) : 0;`, `? dist || Math.min(...g.kits.map(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y))) : 0;`);
R(`_dist[n++] = Math.hypot(u.x - b.x, u.y - b.y);`, `_dist[n++] = Math.min(...g.kits.map(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y)));`);
R('    if (freeEpoch !== registry.epoch) {', '    if (dressed !== registry.epoch) { dressed = registry.epoch; dress(); }   // (new files: this game\'s own models go back in)\n    if (freeEpoch !== registry.epoch) {');
R('export const hooks = {', "import { dress } from '/the-endgame-is-we/js/models.js';\nlet dressed = -1;\nexport const hooks = {");
R("'/the-endgame-is-3d/js/world3d.js'", "'/the-endgame-is-we/js/world3d.js'");
src = '// The Endgame is We: the 3D game\'s renderer with a handful of edits for two bosses (tools/fork.mjs has them). Generated.\n' + src;
if (bad) process.exit(1);
fs.writeFileSync(new URL('the-endgame-is-we/js/render3d.js', ROOT), src);
console.log('ok render3d');

// ------------------------------------------------------------------------------------------------ world3d.js
src = rd('the-endgame-is-3d/js/world3d.js').replace(/from '\.\//g, "from '/the-endgame-is-3d/js/");
// water that reaches the edge of a map goes on past it
R('if (wuv.y < 0.0 || wuv.y > 1.0 || (uWGrid.z < 0.5 && (wuv.x < 0.0 || wuv.x > 1.0))) discard;', 'wuv = clamp(wuv, 0.5 * uWGrid.w / uWGrid.xy, 1.0 - 0.5 * uWGrid.w / uWGrid.xy);');
R("const x0 = s ? s.x0 - 60 : 0, x1 = s ? s.x1 + 60 : g.map.w, y0 = Math.max(0, s ? s.y0 - 60 : 0), y1 = Math.min(wt.rows * wt.cs, s ? s.y1 + 60 : g.map.h);", 'const x0 = -700, x1 = g.map.w + 700, y0 = -600, y1 = g.map.h + 200;');
if (bad) process.exit(1);
fs.writeFileSync(new URL('the-endgame-is-we/js/world3d.js', ROOT), '// The Endgame is We: the 3D game\'s world3d.js, with water that goes on past the edge of the map (tools/fork.mjs). Generated.\n' + src);
console.log('ok world3d');
