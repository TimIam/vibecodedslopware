// The siege endgame's rules (js/siege/rules.js) and a whole siege played offline (js/siege/siege.js, js/siege/raids.js):
//   node --test tools/siege-rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/siege/rules.js';
import { RULES, KEEP_IDS, DOORS, DEPTHS, PORTAL } from '../js/siege/data.js';

const T0 = 1_800_000_000_000, SEC = 1000, half = () => 0.5;
const me = { id: 'a', syndicate: null }, red = { id: 'r', syndicate: { id: 1, name: 'Red', tag: 'RED', flag: null } }, blue = { id: 'b', syndicate: { id: 2, name: 'Blue', tag: 'BLU', flag: null } };
const K = KEEP_IDS[0];
// hits until it is down, one a second
const breakDoor = (s, keep, door, who, at) => { let r, n = 0; do { r = R.hitDoor(s, keep, door, 1e9, who, at); assert.ok(r.ok, r.reason); s = r.state; n++; } while (s.keeps[keep].doors[door].hp > 0); return [s, n, r]; };
const killLord = (s, keep, who, at) => { let r; do { r = R.hitLord(s, keep, 1e9, who, at); assert.ok(r.ok, r.reason); s = r.state; } while (s.keeps[keep].lord.hp > 0); return [s, r]; };
const conquer = (s, keep, who, at) => { for (const d of DOORS) if (s.keeps[keep].doors[d].hp > 0) [s] = breakDoor(s, keep, d, who, at); [s] = killLord(s, keep, who, at); const r = R.takeKeep(s, keep, who, at); assert.ok(r.ok, r.reason); return r.state; };

test('a new state: four keeps in monster hands, whole', () => {
  const s = R.newState('pve', T0); assert.deepEqual(Object.keys(s.keeps), KEEP_IDS);
  for (const k of Object.values(s.keeps)) { assert.equal(k.owner, null); assert.deepEqual(k.doors.gate, { hp: RULES.doorHp.gate, max: RULES.doorHp.gate }); assert.equal(k.lord.hp, RULES.lordHp); assert.equal(k.raid, null); }
  assert.equal(R.depthsOpen(s, me), false); assert.equal(R.bonusFor(s, me).keeps, 0);
});

test('gate, inner door, lord, flag: in that order, and each hit is capped', () => {
  let s = R.newState('pve', T0); const s0 = s, copy = JSON.stringify(s);
  assert.equal(R.hitDoor(s, K, 'inner', 5, me, T0).reason, 'gate'); assert.equal(R.hitLord(s, K, 5, me, T0).reason, 'gate'); assert.equal(R.takeKeep(s, K, me, T0).reason, 'gate');
  assert.equal(R.hitDoor(s, 'nowhere', 'gate', 5, me, T0).reason, 'keep'); assert.equal(R.hitDoor(s, K, 'roof', 5, me, T0).reason, 'door');
  assert.equal(R.hitDoor(s, K, 'gate', 1e9, me, T0).state.keeps[K].doors.gate.hp, RULES.doorHp.gate - RULES.hitMax);
  for (const bad of [-500, NaN, undefined, 'x']) assert.equal(R.hitDoor(s, K, 'gate', bad, me, T0).state.keeps[K].doors.gate.hp, RULES.doorHp.gate);
  let n, r; [s, n, r] = breakDoor(s, K, 'gate', me, T0); assert.equal(n, Math.ceil(RULES.doorHp.gate / RULES.hitMax)); assert.ok(r.events[0].broken);
  assert.equal(R.hitDoor(s, K, 'gate', 5, me, T0).reason, 'broken'); assert.equal(R.hitLord(s, K, 5, me, T0).reason, 'inner');
  [s] = breakDoor(s, K, 'inner', me, T0); assert.equal(R.takeKeep(s, K, me, T0).reason, 'lord');
  [s, r] = killLord(s, K, me, T0); assert.ok(r.events[0].dead); assert.equal(R.hitLord(s, K, 5, me, T0).reason, 'dead');
  r = R.takeKeep(s, K, me, T0); assert.ok(r.ok); assert.deepEqual(r.state.keeps[K].owner, { kind: 'players' }); assert.equal(r.events[0].type, 'taken');
  assert.equal(r.state.keeps[K].doors.gate.hp, RULES.doorHp.gate * RULES.rebuildPct); assert.equal(r.state.keeps[K].lockUntil, T0 + RULES.lockSecs * SEC);
  assert.equal(R.hitDoor(r.state, K, 'gate', 5, me, T0 + 1e9).reason, 'held', 'nobody attacks what the players hold');
  assert.equal(JSON.stringify(s0), copy, 'the old state is never touched');
});

test('an untouched monster keep heals, a keep under attack does not', () => {
  let s = R.hitDoor(R.newState('pve', T0), K, 'gate', 5000, me, T0).state;
  let r = R.settle(s, T0 + RULES.resetSecs * SEC - 1, half); assert.equal(r.state, s, 'nothing due: the same state');
  s = R.hitDoor(s, K, 'gate', 5000, me, T0 + 300 * SEC).state; assert.equal(R.settle(s, T0 + RULES.resetSecs * SEC, half).events.length, 0);
  r = R.settle(s, T0 + (300 + RULES.resetSecs) * SEC, half); assert.equal(r.events[0].type, 'reset'); assert.equal(r.state.keeps[K].doors.gate.hp, RULES.doorHp.gate); assert.equal(r.state.keeps[K].touched, 0);
});

test('repairs: the owners only, up to whole', () => {
  let s = R.newState('pve', T0); assert.equal(R.repairDoor(s, K, 'gate', me, T0).reason, 'notyours');
  s = conquer(s, K, me, T0); let n = 0, r;
  while ((r = R.repairDoor(s, K, 'gate', me, T0)).ok) { s = r.state; n++; }
  assert.equal(r.reason, 'whole'); assert.equal(n, 5); assert.equal(s.keeps[K].doors.gate.hp, RULES.doorHp.gate);
});

const raided = () => { const s = R.settle(conquer(R.newState('pve', T0), K, me, T0), T0, half).state; return [s, s.keeps[K].nextRaid]; };
test('a warband: warned of, started, beaten', () => {
  let [s, at] = raided(), r; const [a, b] = RULES.raidEvery; assert.equal(at, T0 + (RULES.lockSecs + (a + b) / 2) * SEC);
  assert.equal(R.canAttack(s, K, R.RAIDERS, at).reason, 'raid');
  r = R.settle(s, at - RULES.raidWarnSecs * SEC, half); assert.equal(r.events[0].phase, 'warning'); s = r.state; assert.equal(s.keeps[K].raid.at, at);
  assert.equal(R.hitRaid(s, K, 1, at - 1).reason, 'raid'); assert.equal(R.hitDoor(s, K, 'gate', 5, R.RAIDERS, at - 1).ok, false);
  r = R.settle(s, at, half); assert.equal(r.events[0].phase, 'start'); s = r.state; assert.equal(R.settle(s, at + 1, half).state, s);
  assert.ok(R.hitDoor(s, K, 'gate', 500, R.RAIDERS, at + 1).ok);
  assert.equal(R.hitRaid(s, K, 1e6, at + 1).state.keeps[K].raid.strength, RULES.raidStrength - R.RAID_KILLS_MAX, 'a report is capped');
  let waves = 0; for (let i = 0; i < RULES.raidStrength; i++) { r = R.hitRaid(s, K, 1, at + 2); assert.ok(r.ok); s = r.state; waves += r.events.filter(e => e.phase === 'wave').length; }
  assert.equal(waves, R.RAID_WAVES - 1); assert.deepEqual([r.events[0].type, r.events[0].won], ['raidOver', true]); assert.equal(s.keeps[K].raid, null); assert.ok(s.keeps[K].owner);
  assert.ok(R.settle(s, at + 3, half).state.keeps[K].nextRaid > at + a * SEC, 'and another will come');
});

test('a warband nobody beats takes the keep, and one that nobody was there to be warned of waits', () => {
  let [s, at] = raided();
  const late = R.settle(s, at + 9e7, half); assert.equal(late.state.keeps[K].raid.at, at + 9e7 + RULES.raidWarnSecs * SEC); assert.ok(late.state.keeps[K].owner);
  s = R.settle(s, at - 1, half).state; s = R.settle(s, s.keeps[K].raid.at, half).state; s = R.hitRaid(s, K, 20, s.keeps[K].raid.at + 5).state;
  const r = R.settle(s, s.keeps[K].raid.until, half); assert.deepEqual(r.events.map(e => e.type), ['raidOver', 'lost']); assert.equal(r.events[0].won, false);
  assert.equal(r.state.keeps[K].owner, null); assert.equal(r.state.keeps[K].doors.gate.hp, RULES.doorHp.gate); assert.ok(R.canAttack(r.state, K, me, s.keeps[K].raid.until).ok);
});

test('PvP: a syndicate takes, the lock, the others may attack, no warbands', () => {
  let s = R.newState('pvp', T0); for (const d of DOORS) [s] = breakDoor(s, K, d, me, T0); [s] = killLord(s, K, me, T0);
  assert.equal(R.takeKeep(s, K, me, T0).reason, 'syndicate'); s = R.takeKeep(s, K, red, T0).state; assert.equal(s.keeps[K].owner.tag, 'RED');
  assert.equal(R.canAttack(s, K, red, T0).reason, 'yours'); assert.equal(R.canAttack(s, K, blue, T0 + RULES.lockSecs * SEC - 1).reason, 'locked');
  const t = T0 + RULES.lockSecs * SEC; assert.equal(R.settle(s, t + 1e9, half).state.keeps[K].nextRaid, null);
  assert.equal(R.repairDoor(s, K, 'gate', blue, t).reason, 'notyours'); assert.equal(s.keeps[K].lord.hp, RULES.lordHp, 'a steward stands in the lord\'s place');
  s = conquer(s, K, blue, t); assert.equal(s.keeps[K].owner.id, 2); assert.deepEqual(R.heldBy(s, red), []); assert.deepEqual(R.heldBy(s, blue), [K]);
});

test('the bonus counts keeps, and four open the depths to whoever holds them', () => {
  let s = R.newState('pvp', T0); KEEP_IDS.forEach((id, i) => { assert.equal(R.depthsOpen(s, red), false); s = conquer(s, id, red, T0); assert.equal(R.bonusFor(s, red).keeps, i + 1); assert.equal(R.bonusFor(s, red).damage, Math.round(RULES.bonus.damage * (i + 1) * 1000) / 1000); });
  assert.ok(R.depthsOpen(s, red)); assert.equal(R.depthsOpen(s, blue), false); assert.equal(R.depthsOpen(s, me), false); assert.equal(R.bonusFor(s, blue).keeps, 0);
  let p = R.newState('pve', T0); for (const id of KEEP_IDS) p = conquer(p, id, me, T0); assert.ok(R.depthsOpen(p, blue), 'PvE: they are everybody\'s');
});

test('a state survives a save, and time can stand still', () => {
  const [s, at] = raided(), back = R.reviveState(JSON.parse(JSON.stringify(s)), 'pve', T0); assert.deepEqual(back, s);
  assert.deepEqual(R.reviveState(s, 'pvp', T0), R.newState('pvp', T0)); assert.deepEqual(R.reviveState({ junk: 1 }, 'pve', T0), R.newState('pve', T0));
  const m = R.shiftTimes(s, 5000).keeps; assert.equal(m[K].nextRaid, at + 5000); assert.equal(m[KEEP_IDS[1]].touched, 0);
});

// ---------------------------------------------------------------- the game
const { createGame } = await import('../js/game.js');
const { attachSiege, portalSpot, SOLO } = await import('../js/siege/siege.js');
const Z = await import('../js/zone.js'), C = await import('../js/combat.js'), F = await import('../js/fight.js');
const DT = 1 / 20, realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;
const run = (G, secs, f) => { for (let t = 0; t < secs; t += DT) { skew += DT * 1000; f?.(); G.step(DT); } };
const put = (G, x, z) => { G.moveTo = null; G.hero.x = x; G.hero.z = z; };
const immortal = G => { G.hero.hp = G.hero.maxHp; };
async function start(ruleset = 'pve', level = 25, name = 'Siege' + ruleset + level) {
  const G = createGame({ seed: 9 }); await G.start({ name, race: 'hearthfolk', cls: 'bouncer', ruleset });
  if (!G.siege) attachSiege(G, { say: G.say, refuse: G.refuse });
  G.char.level = level; G.rebuildHero(); return G;
}
const hit = (G, e, v) => C.dealDamage(G.world, G.hero, e, v, { fixed: true, direct: true });
const atPortal = G => { G.enter('field', { zone: PORTAL.zone, at: [portalSpot().x + 4, portalSpot().z + 4] }); G.hero.lastCombatAt = -99; };

test('the portal: free ground by the Brindlemarket road, and level 25', async () => {
  const p = portalSpot(), zone = Z.buildZone(PORTAL.zone); assert.ok(Z.fieldFree(zone, p.x, p.z, 7.6));
  const road = Math.min(...zone.roads.flatMap(r => r.pts).map(q => Math.hypot(q[0] - p.x, q[1] - p.z))); assert.ok(road < 30 && road > 8, `${road} m from a road`);
  for (const n of zone.npcs) if (n.id !== 'npc_siege_herald') assert.ok(Math.hypot(n.x - p.x, n.z - p.z) > 12);
  const G = await start('pve', 10); atPortal(G);
  assert.equal(G.nearest()?.id, PORTAL.id); assert.equal(G.interact(PORTAL.id), false); assert.equal(G.siege.travel(KEEP_IDS[0]).ok, false);
  G.char.level = 25; G.rebuildHero(); G.interact(PORTAL.id); assert.equal(G.siege.ui, 'portal'); assert.equal(G.siege.travel(DEPTHS.id).ok, false, 'shut'); assert.equal(G.zoneId, PORTAL.zone);
  put(G, 100, 100); assert.equal(G.siege.travel(KEEP_IDS[0]).ok, false, 'too far off');
});

test('a whole siege, alone: portal, gate, inner door, lord, flag; a raid; four keeps; the depths; a fall there', async () => {
  const G = await start(), events = []; G.siege.onChange(l => events.push(...l)); atPortal(G);
  for (const id of KEEP_IDS) {
    const r = G.siege.travel(id); assert.ok(r.ok, r.reason); assert.equal(G.zoneId, id); G.hero.lastCombatAt = -99;
    const p = G.siege.here, e = () => G.siege.foes(), cs = () => G.world.canStand; assert.ok(p, id + ' has a keep');
    assert.ok(e().gate?.e.siegeDoor === 'gate' && e().inner && e().lord?.e.siegeLord === id, 'doors and a lord');
    const g = p.doors.gate, n = [Math.sin(g.rot), Math.cos(g.rot)], across = () => cs().clearLine(g.x + n[0] * 4, g.z + n[1] * 4, g.x - n[0] * 4, g.z - n[1] * 4);
    assert.ok(cs()(g.x + n[0] * 4, g.z + n[1] * 4), 'room before the gate'); assert.equal(across(), false, 'the gate is shut'); assert.equal(cs().seeLine(g.x + n[0] * 4, g.z + n[1] * 4, g.x - n[0] * 4, g.z - n[1] * 4), false);
    for (const x of G.world.ents) if (x.siegeGuard) { x.alive = false; x.despawn = true; }      // this one is about the doors
    put(G, g.x + n[0] * 2.5 + n[1] * 2.5, g.z + n[1] * 2.5 - n[0] * 2.5);
    G.siege.attackDoor('gate'); const h0 = G.siege.state.keeps[id].doors.gate.hp; run(G, 6, () => immortal(G));
    assert.ok(G.siege.state.keeps[id].doors.gate.hp < h0, 'a plain swing beside the middle of the gate hurts it');
    hit(G, e().lord.e, 5000); run(G, 1.2); assert.equal(G.siege.state.keeps[id].lord.hp, RULES.lordHp, 'not through the walls');
    const wear = key => { for (let i = 0; i < 200 && e()[key]; i++) { hit(G, e()[key].e, RULES.hitMax / SOLO.hit); run(G, 1.05, () => immortal(G)); } assert.ok(!e()[key], key + ' is down'); };
    wear('gate'); assert.ok(across(), 'a broken gate is open'); wear('inner');
    put(G, ...(p.innerIn || [p.flag.x, p.flag.z])); wear('lord');
    put(G, p.flag.x, p.flag.z); for (const x of G.world.ents) if (x.kind === 'monster' && Math.hypot(x.x - p.x, x.z - p.z) < p.r) { x.alive = false; x.despawn = true; }
    G.hero.cc = {}; G.hero.auras = G.hero.auras.filter(a => !a.dot);      // what the lord left on you
    run(G, 0.2); assert.equal(G.nearest()?.id, 'siege:flag'); G.interact('siege:flag'); assert.ok(G.siege.taking);
    run(G, 1); put(G, p.flag.x + 1, p.flag.z); run(G, 0.2); assert.equal(G.siege.taking, null, 'moving breaks it');
    G.interact('siege:flag'); run(G, RULES.holdSecs + 0.3); assert.equal(G.siege.state.keeps[id].owner?.kind, 'players', 'taken');
    assert.ok(across(), 'your own gate lets you through'); assert.ok(!e().gate && !e().lord);
    const b = G.siege.bonus(), held = KEEP_IDS.indexOf(id) + 1; assert.equal(b.keeps, held); assert.ok(Math.abs(C.modsOf(G.world, G.hero).damageDealt - (1 + b.damage)) < 1e-9); assert.equal(G.hero.siegeHealth.max, G.hero.maxHp); assert.ok(G.hero.maxHp > G.hero.siegeHealth.plain);
    const plain = G.hero.siegeHealth.plain; G.rebuildHero(); assert.equal(G.hero.siegeHealth.plain, plain, 'the bonus does not grow on itself');
    G.hero.lastCombatAt = -99; put(G, G.zone.siege.portal.x + 4, G.zone.siege.portal.z + 4);
  }
  for (const t of ['door', 'lord', 'taken']) assert.ok(events.some(e => e.type === t), t);
  assert.ok(G.siege.open()); assert.equal(G.siege.held().length, 4);
  // it is on the character, and a reload does not make time pass
  const saved = JSON.parse(JSON.stringify(G.snapshot().siege)); assert.equal(Object.values(saved.state.keeps).filter(k => k.owner).length, 4);
  // repair
  const last = KEEP_IDS[3], p = G.siege.here; put(G, ...F_before(p.doors.gate, 3)); G.char.gold = 100; const hp = G.siege.state.keeps[last].doors.gate.hp;
  assert.ok(G.siege.repair('gate').ok); assert.equal(G.char.gold, 100 - RULES.repair.gold); assert.ok(G.siege.state.keeps[last].doors.gate.hp > hp); assert.equal(G.siege.repair('gate').ok, false, 'not so fast');
  // down
  put(G, G.zone.siege.portal.x + 4, G.zone.siege.portal.z + 4); G.hero.lastCombatAt = -99; const d = G.siege.travel(DEPTHS.id); assert.ok(d.ok, d.reason); assert.equal(G.zoneId, DEPTHS.id); assert.ok(G.siege.indoors());
  run(G, 1, () => immortal(G)); G.hero.hp = 1; C.dealDamage(G.world, F.makeMonster(G.world, { id: 'x', name: 'X', levels: [25, 25] }, { x: G.hero.x + 1, z: G.hero.z }), G.hero, 1e7, { fixed: true }); run(G, 0.1);
  assert.ok(!G.char.ghost, 'no ghost down there'); assert.equal(G.zoneId, PORTAL.zone); assert.ok(Math.hypot(G.hero.x - portalSpot().x, G.hero.z - portalSpot().z) < 20);
});
const F_before = (b, d) => [b.x + Math.sin(b.rot) * d, b.z + Math.cos(b.rot) * d];

test('a warband marches to the gate, breaks it, and kills break the warband', async () => {
  for (const id of KEEP_IDS) {
    const G = await start('pve', 25, 'Raid' + id); G.siege.debug.setOwner(id, 'me'); atPortal(G); assert.ok(G.siege.travel(id).ok);
    const p = G.siege.here; G.world.ents.forEach(e => { if (e.kind === 'monster') e.aggroR = 0.1; });
    assert.ok(G.siege.startRaid(id).ok); G.char.ghost = null; put(G, p.x + (p.r + 60), p.z); G.hero.stealthed = true;
    const gate0 = G.siege.state.keeps[id].doors.gate.hp; let arrived = null;
    run(G, 330, () => { G.hero.stealthed = true; immortal(G); for (const e of G.siege.raiders()) { e.aggroR = 0.1; e.autoTarget = null; } if (arrived === null && G.siege.state.keeps[id].doors.gate.hp < gate0) arrived = G.siege.state.keeps[id].raid.until; });
    const k = G.siege.state.keeps[id]; assert.ok(arrived, id + ': they reach the gate'); assert.ok(k.doors.gate.hp < gate0, 'the gate suffers');
    const left = k.raid.strength, one = G.siege.raiders()[0]; assert.ok(one, 'there they are'); C.slay(G.world, one, G.hero); run(G, 0.2); assert.equal(G.siege.state.keeps[id].raid.strength, left - SOLO.kill);
    for (let i = 0; i < 400 && G.siege.state.keeps[id].raid; i++) { for (const e of G.siege.raiders()) C.slay(G.world, e, G.hero); run(G, 0.5, () => immortal(G)); }
    assert.equal(G.siege.state.keeps[id].raid, null); assert.ok(G.siege.state.keeps[id].owner, 'the keep stands'); assert.equal(G.siege.raiders().length, 0);
  }
});

test('a warband nobody stops takes the keep back, wherever you are', async () => {
  const G = await start('pve', 25, 'Lost'); G.siege.debug.openAll(); assert.ok(G.siege.open()); G.siege.startRaid(KEEP_IDS[1]);
  skew += RULES.raidSecs * 1000 + 500; run(G, 1); assert.equal(G.siege.state.keeps[KEEP_IDS[1]].owner, null); assert.equal(G.siege.open(), false); assert.equal(G.siege.bonus().keeps, 3);
});

test('time stands still while nobody plays, and PvP offline is a syndicate of one', async () => {
  const G = await start('pvp', 25, 'Solo'); G.siege.debug.setOwner(K, 'me'); const o = G.siege.state.keeps[K].owner; assert.equal(o.kind, 'syndicate'); assert.equal(o.id, 'me'); assert.deepEqual(G.siege.held(), [K]);
  assert.ok(G.siege.setFlag({ a: 1, b: 2, pattern: 3, emblem: 4 }).ok); assert.equal(G.siege.state.keeps[K].owner.flag.emblem, 4); assert.equal(G.siege.setFlag({ a: 99 }).ok, false);
  const s = JSON.parse(JSON.stringify(G.snapshot())), since = s.siege.state.keeps[K].since; skew += 1e9; G.char = s; G.step(DT);
  assert.ok(Math.abs(G.siege.state.keeps[K].since - since - 1e9) < 5000); assert.deepEqual(G.siege.held(), [K]);
  G.siege.debug.setOwner(K, 'rivals'); assert.deepEqual(G.siege.held(), []); atPortal(G); assert.ok(G.siege.travel(K).ok); assert.match(G.siege.foes().lord.e.name, /^Steward/);
});

test('the mega-bosses walk their rounds, and come back ten minutes after a fall', async () => {
  const G = await start('pve', 25, 'Roam'), id = KEEP_IDS[1], big = () => G.world.ents.filter(e => e.siegeBoss && e.alive); atPortal(G); assert.ok(G.siege.travel(id).ok);
  const n = G.zone.siege.bosses.length; assert.equal(big().length, n); const b = big()[0], at = [b.x, b.z]; run(G, 20, () => immortal(G)); assert.ok(Math.hypot(b.x - at[0], b.z - at[1]) > 15, 'it walks');
  const [x, z] = [b.x, b.z]; run(G, 15, () => { put(G, b.x + 60, b.z); G.hero.stealthed = true; immortal(G); }); assert.ok(Math.hypot(b.x - x, b.z - z) > 10, 'and with somebody watching');
  C.slay(G.world, b, G.hero); run(G, 1); assert.equal(big().length, n - 1); skew += 601e3; run(G, 1); assert.equal(big().length, n);
});

test('lanyards buy things', async () => {
  const { MERCHANT_STOCK } = await import('../js/siege/loot.js'), { makeMat } = await import('../js/items.js'), G = await start('pve', 25, 'Shop'), o = [...MERCHANT_STOCK].sort((a, b) => a.cost - b.cost)[0];
  assert.equal((await G.siege.buy(o.id)).ok, false); G.give(makeMat('lost_lanyard', o.cost)); const r = await G.siege.buy(o.id); assert.ok(r.ok, r.reason); assert.ok(r.item); assert.equal((await G.siege.buy(o.id)).ok, false);
});

test('lava burns the living', async () => {
  const id = KEEP_IDS[0], G = await start('pve', 25, 'Hot'); atPortal(G); G.siege.travel(id); const zone = G.zone, m = G.siege.here.moat; assert.ok(zone.siege.lava && m);
  const a = G.siege.here.rot + 2, x = G.siege.here.x + Math.sin(a) * (m.r0 + m.r1) / 2, z = G.siege.here.z + Math.cos(a) * (m.r0 + m.r1) / 2;
  put(G, x, z); immortal(G); run(G, 3); assert.ok(G.char.ghost || G.hero.hp < G.hero.maxHp * 0.8, 'it hurts'); if (G.char.ghost) return;
  G.hero.ghost = true; G.char.ghost = { zone: id, x: 0, z: 0, until: Date.now() + 1e6 }; const hp = G.hero.hp; put(G, x, z); run(G, 2); assert.ok(G.hero.hp >= hp);
});

test('online: a server without the sieges says so and nothing breaks; with them its answer wins', async () => {
  let S = null; const sent = [], ok = () => (S ? { ok: true, data: S } : { ok: false, missing: true });
  const net = { state: async () => ok(), hit: async (...a) => { sent.push(a); return ok(); }, travel: async () => ({ ok: true, data: {} }), take: async () => ok(), repair: async () => ok(), raidKills: async () => ok(), setFlag: async () => ok() };
  const G = createGame({ seed: 3 }); await G.start({ name: 'Net', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.siege = null;
  attachSiege(G, { say: G.say, refuse: G.refuse, net, online: () => true }); G.char.level = 25; G.rebuildHero();
  const wait = async s => { for (let t = 0; t < s; t += 0.5) { run(G, 0.5, () => immortal(G)); await new Promise(r => setImmediate(r)); } };
  await wait(1); assert.ok(G.siege.closed); atPortal(G); assert.match((await G.siege.travel(K)).reason, /not opened/);
  S = R.newState('pve', Date.now()); await wait(40); assert.equal(G.siege.closed, false); atPortal(G); assert.ok((await G.siege.travel(K)).ok); assert.equal(G.zoneId, K);
  const e = G.siege.foes().gate.e; assert.equal(e.maxHp, RULES.doorHp.gate); hit(G, e, 700); hit(G, e, 300);
  S = R.hitDoor(S, K, 'gate', 4000, me, Date.now()).state; await wait(2); assert.equal(sent.length, 1, 'one report a second'); assert.deepEqual(sent[0], [K, 'gate', 1000]); assert.equal(e.hp, RULES.doorHp.gate - 4000);
  S = R.setOwner(S, K, { kind: 'players' }, Date.now()).state; await wait(7); assert.deepEqual(G.siege.held(), [K]); assert.ok(!G.siege.foes().gate); assert.equal(G.siege.startRaid(K).ok, false);
});
test.after(() => { Date.now = realNow; setTimeout(() => process.exit(), 200).unref(); });
