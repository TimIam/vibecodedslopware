// The agents of an agent server (js/agents.js, js/agents-play.js, js/agent-talk.js) and the server kinds.
//   node --test tools/agents.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/agents.js';
import * as Z from '../js/zone.js';
import * as W from '../js/world.js';
import { SIEGE_ZONES, DEPTHS } from '../js/siege/data.js';
import * as Folk from '../js/townsfolk.js';
import * as Net from '../js/online.js';
import * as N from '../js/net.js';
import { outdoorSurface } from '../js/nav.js';
import { answer, chatter, danceBack } from '../js/agent-talk.js';
import { PLAY } from '../js/agents-play.js';
import { gestureOf } from '../js/commands.js';
import { createGame } from '../js/game.js';

test('the cast: 128 of them, all different, the same for everybody', () => {
  const a = A.createCast(3), b = A.createCast(3), c = A.createCast(4);
  assert.equal(a.length, 128); assert.deepEqual(a, b); assert.notDeepEqual(a.map(x => x.name), c.map(x => x.name));
  assert.equal(new Set(a.map(x => x.name.toLowerCase())).size, 128); assert.equal(new Set(a.map(x => x.id)).size, 128);
  for (const x of a) { assert.match(x.name, /^[A-Za-z][A-Za-z' -]{1,15}$/); assert.ok(W.RACE[x.race] && x.level >= 1 && x.level <= 25); assert.ok(A.isAgent(x.id)); }
  assert.equal(A.seats(1), 127); assert.equal(A.seats(128), 0); assert.equal(A.seats(200), 0); assert.equal(A.seats(0), 127);
});

test('every hour has company for whoever is out there, at every level', () => {
  const cast = A.createCast(3);
  for (const [zone, z] of Object.entries(W.ZONE)) {
    if (!cast.some(a => A.zonesFor(a.level).includes(zone))) continue;      // no agent of that level: a zone for the cap
    let least = 99, most = 0;
    for (let h = 0; h < 24; h++) { const t = 1.8e9 + h * 3600, n = cast.filter(a => A.placeOf(a, A.turnOf(a, t).n, [zone]).zone === zone).length; least = Math.min(least, n); most = Math.max(most, n); }
    assert.ok(least >= 3, `${zone} (${z.levels}): only ${least}`); assert.ok(most < 75, `${zone}: ${most} at once`);
  }
  for (const a of cast) { const p = A.placeOf(a, 5, ['furrowfield']); assert.ok(p.zone === 'town' || (W.ZONE[p.zone].levels[0] <= a.level && a.level <= W.ZONE[p.zone].levels[1])); }
});

test('their rounds: along the roads, on open ground, without a jump', () => {
  const cast = A.createCast(3); let hunts = 0;
  for (const id of ['furrowfield', 'middling_wood', W.ZONES.at(-1).id]) {
    const zone = Z.buildZone(id), free = outdoorSurface(zone.blockers, zone.half, zone.half, { radius: 0.4, boxes: zone.boxes }); let bad = 0, all = 0;
    for (const a of cast.filter(a => A.zonesFor(a.level).includes(id)).slice(0, 12)) {
      const line = A.planRoads(zone, a, A.seedOf(a.id, 9)); assert.ok(line.at(-1).t1 >= A.TURN); let was = A.at(line, 0);
      for (let t = 0.5; t < A.TURN; t += 0.5) {
        const p = A.at(line, t); assert.ok(Number.isFinite(p.x + p.z + p.face)); assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 10, `${id}: ${a.name} jumps at ${t}`); was = p;
        all++; if (!free(p.x, p.z)) bad++; if (p.hunt) { hunts++; assert.ok(p.hunt.level <= a.level + 1); }
      }
    }
    assert.ok(bad / all < 0.08, `${id}: ${(100 * bad / all).toFixed(1)}% of their way is inside something`);
  }
  assert.ok(hunts > 1000);
  const place = Folk.placeOfGame('field', Z.buildZone('furrowfield'), null), line = A.planStreets(Folk.buildPlan(place), 7);
  for (let t = 0; t < A.TURN; t += 1) { const p = A.at(line, t); assert.ok(Number.isFinite(p.x) && place.inside(p.x, p.z, 0)); }
  // where it stops at a door, a fountain or a person it faces that: a facing that is no number leaves a name with nobody under it
  const plan = Folk.buildPlan(place); let looked = 0;
  for (let seed = 0; seed < 12; seed++) for (const s of A.planStreets(plan, seed)) if (s.act === 'stand') {
    assert.ok(Number.isFinite(s.face), `faces ${s.face}`);
    const n = plan.nodes.find(n => n.x === s.x && n.z === s.z); if (!n.look || s.t0 === 0) continue;
    const d = Math.hypot(n.look[0] - s.x, n.look[1] - s.z); assert.ok(Math.hypot(s.x + Math.sin(s.face) * d - n.look[0], s.z + Math.cos(s.face) * d - n.look[1]) < 0.01); looked++;
  }
  assert.ok(looked > 5);
});

test('what they say: honest about what they are, and never empty', () => {
  const a = A.createCast(3)[0], x = { r: Math.random, zone: 'Furrowfield', doing: 'on the road', hero: { name: 'Tess', level: 4 }, cls: 'Mender', pvp: false, party: false };
  for (let i = 0; i < 40; i++) for (const q of ['are you a bot?', 'r u real', 'are you human', 'is that a bot?']) assert.match(answer(q, a, x), /computer|run by the game|bot/i, q);
  for (const chan of ['zone', 'trade', 'say', 'pull', 'gank', 'hit', 'help']) for (let i = 0; i < 60; i++) { const s = chatter(chan, a, x); assert.ok(s && !/undefined|NaN|\$\{/.test(s), s); }
  assert.equal(answer('the weather is nice', a, x), null); assert.ok(answer('the weather is nice', a, { ...x, must: true }));
});

test('asked to dance: by temper, and always with a gesture the others can see', () => {
  const tempers = A.createCast(3).map(A.temperOf), n = k => tempers.filter(x => x === k).length;
  for (const k of ['lively', 'friendly', 'shy', 'grumpy']) assert.ok(n(k) >= 12, k + ' ' + n(k));
  assert.deepEqual(A.createCast(3).map(A.temperOf), tempers);
  const ask = (k, o) => danceBack(k, { r: Math.random, hero: { name: 'Tess' }, ...o });
  for (let i = 0; i < 20; i++) {
    for (const k of ['lively', 'friendly']) { assert.ok(ask(k).dances); assert.equal(gestureOf(ask(k).act), 'dance'); }
    assert.equal(ask('grumpy').dances || ask('grumpy', { again: true }).dances || ask('shy').dances || ask('lively', { busy: true }).dances, false);
    assert.ok(ask('shy', { again: true }).dances); assert.equal(gestureOf(ask('grumpy').act), 'no'); assert.equal(gestureOf(ask('shy').act), 'shrug');
  }
});

test('four kinds of server, and nobody lands on agents unasked', () => {
  const l = [{ id: 1, ruleset: 'pve', num: 1, capacity: 2 }, { id: 3, ruleset: 'pve', num: 101, capacity: 2, agents: true }];
  assert.equal(N.pickServer(l, 'pve', () => 0).id, 1); assert.equal(N.pickServer(l, 'pve', () => 0, null, true).id, 3);
  assert.equal(N.pickServer(l, 'pve', s => (s.id === 1 ? 2 : 0)), null, 'a full one does not spill onto agents');
  assert.equal(N.pickServer(l, 'pve', () => 0, l[1]).id, 1, 'coming from an agent server without asking for one');
});

let clock = 1.8e9;
async function game(ruleset, { agents = true, level = 5, name = 'Tess' } = {}) {
  const G = createGame({ seed: 5 }); G.agents.now = () => clock;
  await G.start({ name, race: 'hearthfolk', cls: 'bouncer', ruleset, agents });
  G.char.level = level; G.popup = null; G.rebuildHero(); G.hero.hp = G.hero.maxHp;
  const run = (secs, each) => { for (let t = 0; t < secs; t += 0.05) { clock += 0.05; G.step(0.05); each?.(); } };
  return { G, run };
}
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const meet = (g, ok = () => true, secs = 400) => {      // stand by the first of them that is out hunting
  const { G, run } = g; let q = null;
  for (let i = 0; i < secs && !q; i += 2) { run(2); q = G.agents.debug().recs.find(q => q.on && q.shown && q.line && q.place.zone === G.zoneId && q.place.part === 'roads' && q.pos?.hunt && !q.leaveAt && G.agents.now() - q.start < A.TURN - 120 && ok(q)); }
  assert.ok(q, 'somebody is out hunting'); G.hero.x = q.pos.x + 13; G.hero.z = q.pos.z; [G.hero.x, G.hero.z] = [q.pos.x + 13, q.pos.z];
  run(1.5, () => { G.hero.hp = G.hero.maxHp; }); assert.ok(q.ent?.alive, 'and becomes a fighter next to you'); return q;
};

test('a server without agents has none, one with them is full', async () => {
  const plain = await game('pve', { agents: false }); plain.run(1);
  assert.equal(plain.G.agents.on, false); assert.equal(plain.G.server.agents, false); assert.equal(Net.players().length, 0); assert.ok(!plain.G.others.some(o => o.agent));
  const g = await game('pve'); g.run(1);
  assert.equal(g.G.server.agents, true); assert.match(g.G.server.name, /^PvE-A/); assert.equal(g.G.char.agents, true); assert.equal(g.G.agents.count(), 127);
  assert.equal(Net.players().length, 127); assert.equal(Net.players({ agents: false }).length, 0);
  assert.ok(g.G.agents.debug().here > 6, `${g.G.agents.debug().here} in your zone`); assert.ok(!g.G.others.some(o => o.id === 'f1'), 'and no decoys');
});

test('near you they are fighters: they kill monsters, and take their own kills only', async () => {
  const g = await game('pve', { level: 4 }), { G, run } = g; G.gainXp = () => { }; let died = 0, theirs = 0, most = 0;
  meet(g); const xp = G.char.xp, lv = G.char.level, kills = G.char.kills;
  run(150, () => { G.hero.hp = G.hero.maxHp; most = Math.max(most, G.agents.debug().fighters); for (const f of G.world.fx) if (f.type === 'death') { const e = G.world.byId(f.id); if (e?.kind === 'monster') { died++; if (G.agents.took(e)) theirs++; } } });
  assert.ok(most >= 1 && most <= 14); assert.ok(theirs >= 1, `agents killed ${theirs} of ${died}`);
  assert.equal(G.char.kills - kills, died - theirs, 'what they killed is not yours');
  if (died === theirs) { assert.equal(G.char.xp, xp); assert.equal(G.char.level, lv); }
  assert.ok(G.agents.debug().recs.every(q => !q.foe), 'on a PvE server nobody turns on you');
  assert.equal(G.agents.attack(G.agents.debug().recs.find(q => q.ent)?.a.id || 'x'), false);
});

test('they come along when asked, at their own level, and talk back', async () => {
  const g = await game('pve', { level: 5 }), { G, run } = g, heard = []; G.social = { heard: m => heard.push(m), ignores: () => false };
  const q = meet(g, q => Math.abs(q.a.level - 5) <= 4), id = q.a.id;
  assert.equal(G.agents.whisper(q.a.name.toUpperCase(), 'hello'), q.a.name); run(8, () => { G.hero.hp = G.hero.maxHp; }); assert.ok(heard.some(m => m.chan === 'whisper' && m.from === q.a.name), 'answers a whisper');
  for (let i = 0; i < 20 && G.inCombat(); i++) run(1); for (const m of G.world.ents) if (m.kind === 'monster') m.autoTarget = null; G.hero.lastCombatAt = -99;
  G.invite({ id, name: q.a.name, agent: true }); run(4, () => { G.hero.lastCombatAt = -99; });
  assert.ok(G.party.some(p => p.id === id && p.level === q.a.level), heard.map(h => h.text).join(' | ')); const ally = G.world.ents.find(e => e.kind === 'ally' && e.partyId === id); assert.ok(ally); assert.equal(ally.level, q.a.level);
  assert.equal(G.world.ents.filter(e => e.agentId === id).length, 0, 'not there twice'); assert.ok(!G.others.some(o => o.id === id));
  G.leaveParty(id); run(2); assert.ok(!G.party.some(p => p.id === id));
  // a fight breaks out before it has said yes: it is in the group, and comes when the fight is over, once
  const late = G.agents.debug().recs.find(o => o.on && o !== q && Math.abs(o.a.level - 5) <= 4), bodies = () => G.world.ents.filter(e => e.kind === 'ally' && e.partyId === late.a.id).length; G.hero.lastCombatAt = -99;
  G.invite({ id: late.a.id, name: late.a.name, agent: true }); run(4, () => { G.hero.hp = G.hero.maxHp; G.hero.lastCombatAt = G.world.t; }); assert.ok(G.party.some(p => p.id === late.a.id)); assert.equal(bodies(), 0);
  run(3, () => { G.hero.hp = G.hero.maxHp; G.hero.lastCombatAt = -99; }); assert.equal(bodies(), 1, 'a member of the group with nobody there'); G.leaveParty(late.a.id); run(2, () => { G.hero.lastCombatAt = -99; }); assert.equal(bodies(), 0);
  const far = G.agents.debug().recs.find(q => q.a.level > 15); G.invite({ id: far.a.id, name: far.a.name, agent: true }); run(4); assert.ok(!G.party.some(p => p.id === far.a.id), 'level 15 and up will not follow a level 5');
});

test('the PvP server: you can attack one and are paid for it once, and one of them attacks you', async () => {
  const g = await game('pvp', { level: 9 }), { G, run } = g;
  const q = meet(g, q => Math.abs(q.a.level - 9) <= 6 && Math.hypot(q.pos.x, q.pos.z) > 90); assert.equal(q.ent.team, G.hero.team, 'left alone it is friendly');
  assert.equal(G.agents.attack(q.a.id), true); assert.notEqual(q.ent.team, G.hero.team); assert.equal(G.target, q.ent);
  const hp = G.hero.hp = G.hero.maxHp; let low = hp; for (let i = 0; i < 40 && low === hp; i++) { G.hero.x = q.ent.x + 1; G.hero.z = q.ent.z; run(0.5); low = Math.min(low, G.hero.hp); } assert.ok(low < hp, 'it fights back');
  const e = q.ent, gold = G.char.gold; G.ground.length = 0; const gear = () => G.ground.length + G.char.bag.slots.filter(Boolean).length, had = gear(); e.hp = 1; G.hero.hp = G.hero.maxHp; const F = await import('../js/combat.js'); F.dealDamage(G.world, G.hero, e, 50, { fixed: true, direct: true }); run(0.1);
  assert.ok(!e.alive); assert.ok(G.char.gold > gold); assert.equal(gear() - had, 1, 'and drops a piece of gear, once'); assert.equal(q.on && !q.downUntil, false);
  // and one of them comes for you: nobody provokes it
  PLAY.ambush.first = 0; PLAY.ambush.odds = 1;
  const g2 = await game('pvp', { level: 7, name: 'Tilda' }), h = () => g2.G.hero, q2 = meet(g2, q => q.a.pk && Math.abs(q.a.level - 7) <= 3 && Math.hypot(q.pos.x, q.pos.z) > 90, 20000);
  for (let i = 0; i < 40 && !q2.foe; i++) { h().hp = h().maxHp; if (!q2.ent) break; h().x = q2.ent.x + 6; h().z = q2.ent.z; g2.run(0.5); }
  assert.ok(G.agents !== g2.G.agents && g2.G.agents.debug().foes.length === 1, 'one of them attacks'); const foe = g2.G.agents.debug().recs.find(q => q.foe);
  for (let i = 0; i < 400 && !g2.G.deathReport && foe.ent; i++) { for (const m of g2.G.world.ents) if (m.kind === 'monster') m.autoTarget = null; h().hp = Math.min(h().hp, 40); h().x = foe.ent.x + 1; h().z = foe.ent.z; g2.run(0.25); }
  assert.equal(g2.G.deathReport?.killerIsPlayer, true, 'killed by an agent counts as killed by a player'); assert.equal(g2.G.deathReport.killer, foe.a.name);
  g2.run(1); assert.equal(g2.G.agents.debug().foes.length, 0, 'and that is the end of it');
});

test('through towns, doors and other zones nobody is left behind or doubled', async () => {
  const g = await game('pve', { level: 7 }), { G, run } = g;
  const sane = () => { const ids = [...G.others.map(o => o.id), ...G.agents.near().map(o => o.id)]; assert.equal(new Set(ids).size, ids.length); assert.ok(G.others.every(o => Number.isFinite(o.x + o.z))); };
  for (const [mode, o] of [['town', {}], ['field', { zone: 'furrowfield' }], ['field', { zone: 'middling_wood' }], ['town', {}]]) { G.enter(mode, o); run(3); sane(); assert.ok(G.agents.debug().shown >= 4, `${mode} ${o.zone || ''}: ${G.agents.debug().shown} about`); }
  G.enter('shop'); run(2); assert.equal(G.others.length, 0);
});

test('dance with one and it stands still, faces you and dances, if it is the type', async () => {
  const g = await game('pve', { level: 5 }), { G, run } = g, said = [], hear = Net.onChat(m => said.push(m));
  const calm = () => { G.hero.hp = G.hero.maxHp; for (const m of G.world.ents) if (m.kind === 'monster') { m.x = m.home[0] = 900; m.z = m.home[1] = 900; m.autoTarget = null; } for (const q of G.agents.debug().recs) if (q.ent) q.ent.lastCombatAt = -99; };
  const ask = q => { said.length = 0; G.agents.hear('emote', `dances with ${q.a.name}.`); run(2, calm); return said.find(m => m.id === q.a.id && m.chan === 'emote')?.text; };
  for (const temper of ['friendly', 'grumpy', 'shy']) {
    const q = meet(g, q => A.temperOf(q.a) === temper, 4000); calm(); run(1, calm); G.hero.x = q.ent.x + 3; G.hero.z = q.ent.z;
    if (temper === 'grumpy') { assert.match(ask(q), /^shakes their head at Tess/); assert.match(ask(q), /^shakes/); assert.ok(!(q.danceTill > clock)); continue; }
    if (temper === 'shy') assert.match(ask(q), /^shrugs/);
    assert.equal(ask(q), 'dances with Tess.');
    const [x, z] = [q.ent.x, q.ent.z]; run(4, calm); assert.ok(Math.hypot(q.ent.x - x, q.ent.z - z) < 0.05, 'stands'); assert.ok(Math.abs(q.ent.face - Math.atan2(G.hero.x - x, G.hero.z - z)) < 0.05, 'faces you');
    run(6, calm); assert.ok(!(q.danceTill > clock), 'and goes on with its day');
  }
  // in the streets, where they are figures on a timetable
  G.enter('town'); run(3); const q = G.agents.debug().recs.find(q => q.on && q.shown && q.place?.zone === 'town' && q.pos && A.temperOf(q.a) === 'lively' && !q.leaveAt); assert.ok(q);
  G.hero.x = q.pos.x + 2; G.hero.z = q.pos.z; assert.equal(ask(q), 'dances with Tess.'); const p = { ...q.pos }; run(4); assert.ok(Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 0.3, 'stands in the street too');
  hear?.();
});

test('one of your group is where its body is: in a dungeon, a siege zone, the Understock, and nowhere in your shop', async () => {
  const g = await game('pve', { level: 25 }), { G, run } = g; G.gainXp = () => { };
  const q = G.agents.debug().recs.find(q => q.on && Math.abs(q.a.level - 25) <= 4), id = q.a.id, body = () => G.world.ents.find(e => e.kind === 'ally' && e.partyId === id), P = { id, name: q.a.name, agent: true };
  const calm = () => { G.hero.hp = G.hero.maxHp; G.hero.lastCombatAt = -99; for (const e of G.world.ents) if (e.kind === 'monster') { e.ai = 'scripted'; e.autoTarget = null; } };
  G.invite({ ...P }); run(4, calm); assert.ok(G.party.some(p => p.id === id));
  G.enter('town'); run(3, calm); const town = G.agents.whereIs(id); assert.ok(town && D(town, G.hero) < 12, 'in town it walks with you'); const was = { x: town.x, z: town.z };
  for (const [what, mode, o] of [['a dungeon', 'dungeon', { dungeon: 'dun_root_cellar' }], ['a siege zone', 'field', { zone: SIEGE_ZONES[0].id }], ['the Understock', 'field', { zone: DEPTHS.id }]]) {
    G.enter(mode, o); run(1, calm); assert.equal(G.mode, mode, what); const b = body(); assert.ok(b, `${what}: it came along`);
    assert.equal(G.agents.whereIs(id), b, `${what}: where it stands, not where it was in town (${Math.round(D(was, G.hero))} m off)`); assert.equal(G.trade.tooFar(P), null, `${what}: next to you`);
    b.x = G.hero.x + 30; b.z = G.hero.z; assert.match(G.trade.tooFar(P), /^30 m away/, `${what}: and really far off is far off`);
    assert.equal(G.trade.unfit(P), null, `${what}: a trade can be had`); assert.ok(G.agents.list().find(a => a.id === id).zone, `${what}: the lists know where it is`);
  }
  G.enter('dungeon', { dungeon: 'dun_root_cellar' }); run(1, calm); body().alive = false; assert.equal(G.agents.whereIs(id), null, 'the dead are not traded with');
  G.enter('town'); run(2, calm); G.enter('shop'); run(1, calm); if (G.mode === 'shop') { assert.equal(G.agents.whereIs(id), null, 'it waits outside'); assert.match(G.trade.tooFar(P), /not near you/); assert.equal(G.trade.unfit(P)[0], 'zone'); }
});
