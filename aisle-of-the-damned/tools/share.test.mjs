// A dungeon shared by a group (js/dungeon-net.js, js/dungeon-share.js): two and three whole games in one process, joined by
// a wire of their own with delay, loss and reordering, on a clock of their own.  node tools/share.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { closeChannel } from '../js/online.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import { rng } from '../js/rng.js';
import { layoutSig, sameLayout, num, word, plain, entry, PROTO } from '../js/dungeon-net.js';
import { crowdHp, SHARE } from '../js/dungeon-share.js';
after(() => closeChannel?.());

const DT = 1 / 60;
// lab: the clock, the group's channel and the direct lines. net: { loss, delay: [lo, hi], direct: are there direct lines }
function lab(net = {}) {
  const o = { loss: 0.08, delay: [15, 70], relay: [30, 120], relayLoss: 0.02, direct: true, ...net }, r = rng(99), Q = [], L = { t: 1000, o, players: [], taps: [], cut: new Set() };
  const later = (ms, f) => { Q.push({ at: L.t + ms, f }); };
  const wait = ([a, b]) => a + (b - a) * r();
  const down = (a, b) => L.cut.has(a) || L.cut.has(b);
  L.tick = ms => { L.t += ms; const due = Q.filter(q => q.at <= L.t).sort((a, b) => a.at - b.at); for (const q of due) Q.splice(Q.indexOf(q), 1); for (const q of due) q.f(); };
  const subs = new Map();                 // id -> [f]
  const channel = id => ({ on: (ev, f) => { if (!subs.has(id)) subs.set(id, []); subs.get(id).push(f); },
    send: (ev, p) => { const s = JSON.stringify({ ...p, c: id }); L.taps.forEach(f => f(id, JSON.parse(s), s.length, 'relay')); for (const [k, l] of subs) if (k !== id && !down(k, id) && r() >= o.relayLoss) later(wait(o.relay), () => l.forEach(f => f(JSON.parse(s)))); } });
  L.wire = id => { subs.delete(id); return channel(id); };      // a new group's channel
  L.shout = (id, p) => channel(id).send('dun', p);
  const ends = new Map();
  const direct = me => ({ caller, signal, onData, onState, peer }) => {
    const end = { onData, up: false }; ends.set(me + '>' + peer, end);
    const open = () => { end.up = true; onState(true); };
    if (caller) later(5, () => signal({ sdp: { type: 'offer' } }));
    return {
      signal(d) { if (d.sdp?.type === 'offer') { signal({ sdp: { type: 'answer' } }); open(); } else if (d.sdp) open(); },
      send(s) { L.taps.forEach(f => f(me, JSON.parse(s), s.length, 'direct')); const other = ends.get(peer + '>' + me); if (!down(me, peer) && r() >= o.loss) later(wait(o.delay), () => { if (other?.up) other.onData(s); }); return true; },
      close() { end.up = false; },
    };
  };
  L.join = async (id, name, cls = 'bouncer', level = 12) => {
    const p = { id, name, on: true }; L.players.push(p);
    const G = p.G = createGame({ seed: 5 + L.players.length, share: { now: () => L.t, timers: false, direct: o.direct ? direct(id) : null,
      plug: { me: () => id, channel: () => p.ch, inGroup: x => !p.lonely && L.players.some(q => q.id === x && !q.lonely), name: x => L.players.find(q => q.id === x)?.name } } });
    p.ch = channel(id);
    await G.start({ name, race: 'hearthfolk', cls, ruleset: 'pve' });
    G.char.level = level; G.rebuildHero(); G.hero.hp = G.hero.maxHp;
    return p;
  };
  L.run = (secs, f, stop) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) { L.tick(1000 * DT); for (const p of L.players) if (p.on) { f?.(p, p.G); p.G.share.pump(); p.G.step(DT); } if (stop?.()) return (i + 1) / 60; } return stop ? null : secs; };
  return L;
}
const mon = (G, nid) => G.world.ents.find(e => e.nid === nid && e.alive), living = G => G.world.ents.filter(e => e.kind === 'monster' && e.alive).map(e => e.nid).sort((a, b) => a - b);
const inRun = G => G.share.players.map(p => p.id).sort().join();
const at = (G, x, z) => { G.hero.x = x; G.hero.z = z; };
const heal = G => { G.hero.hp = G.hero.maxHp; };
const strong = (G, k = 1) => { G.hero.maxHp = 60000; G.hero.hp = 60000; };
const errs = [], warn = console.warn; console.warn = (...a) => { errs.push(a.join(' ')); warn(...a); };

async function party(net, n = 2, dungeon = 'dun_root_cellar') {
  const L = lab(net), P = [];
  for (let i = 0; i < n; i++) P.push(await L.join('abc'[i], ['Ann', 'Bob', 'Cat'][i], ['bouncer', 'mender', 'hexer'][i]));
  L.run(0.5); const home = [P[1].G.hero.x, P[1].G.hero.z];
  P[0].G.enter('dungeon', { dungeon }); L.run(6, null, () => P.slice(1).every(p => p.G.share.offers().length));
  for (const p of P.slice(1)) { const off = p.G.share.offers(); assert.equal(off.length, 1, `${p.name} hears of the run`); p.G.share.join(off[0].run); }
  L.run(2.5);
  return { L, P, home, G: P.map(p => p.G) };
}

test('reading the wire: numbers in range, plain words, no markup', () => {
  assert.equal(num(5, 0, 3), 3); assert.equal(num(NaN, 0, 3), null); assert.equal(num('5', 0, 3, 1), 1); assert.equal(num(Infinity, 0, 3), 3);
  assert.equal(word('fire_breath'), 'fire_breath'); assert.equal(word('<b>'), null); assert.equal(word('x'.repeat(99)), null); for (const k of ['constructor', '__proto__', 'toString']) { assert.equal(word(k), null); assert.equal(entry({ a: 1 }, k), null); } assert.equal(entry({ a: 1 }, 'a'), 1);
  assert.equal(plain('<img src=x onerror=1>'), 'img src=x onerror=1');
  assert.equal(crowdHp(1, true), 1); assert.ok(crowdHp(6, true) > crowdHp(3, true)); assert.equal(crowdHp(99, false), crowdHp(6, false));
  assert.ok(sameLayout('12.5.6', '12.6.5')); assert.ok(!sameLayout('12.5.6', '13.5.6')); assert.ok(!sameLayout('junk', '12.5.6'));
});

test('a group in one dungeon: the same place, the same monsters, everyone in sight, home again after', async () => {
  const { L, P, G: [A, B, C3], home } = await party({}, 3);
  assert.equal(layoutSig(A.inst), layoutSig(B.inst)); assert.equal(A.inst.seed, C3.inst.seed);
  for (const G of [A, B, C3]) assert.equal(inRun(G), 'a,b,c');
  assert.ok(A.share.hosting && !B.share.hosting && !C3.share.hosting);
  assert.ok(B.share.players.every(p => p.me || p.direct), 'direct lines');
  assert.deepEqual(living(A), living(B)); assert.deepEqual(living(A), living(C3));
  for (const G of [A, B, C3]) assert.equal(G.world.ents.filter(e => e.kind === 'ally' && e.real).length, 2);
  const b = A.world.ents.find(e => e.name === 'Bob'); assert.equal(b.classId, 'mender'); assert.equal(b.maxHp, B.hero.maxHp); assert.equal(b.race, 'hearthfolk'); assert.equal(b.level, 12);
  // more of us, tougher them; the same on every screen
  const boss = A.world.ents.find(e => e.boss); assert.equal(boss.maxHp, Math.round(A.inst.spawns.find(s => s.nid === boss.nid).hp * crowdHp(3, true))); assert.equal(mon(B, boss.nid).maxHp, boss.maxHp);
  // Bob walks: he moves at once on his own screen and a little later on Ann's, smoothly
  const x0 = B.hero.x; let jump = 0, last = [b.x, b.z];
  B.input.dz = -1; L.run(1.2, (p, G) => { if (G === A) { jump = Math.max(jump, Math.hypot(b.x - last[0], b.z - last[1])); last = [b.x, b.z]; } }); B.input.dz = 0; L.run(0.6);
  assert.ok(Math.hypot(b.x - B.hero.x, b.z - B.hero.z) < 0.1, 'he stands where he stands'); assert.ok(jump < 0.5, `no jumps (${jump.toFixed(2)} m a frame)`);
  // home: Bob joined from the fields by the card and comes back to that spot; the others hear it
  B.interact('portal'); assert.equal(B.mode, 'field'); assert.deepEqual([B.hero.x, B.hero.z], home); L.run(1);
  assert.equal(inRun(A), 'a,c'); assert.ok(!A.world.ents.includes(b) && !C3.world.ents.some(e => e.name === 'Bob'));
});

test('damage lands once: from guests, from the host and from the monsters, over a bad line', async () => {
  const { L, P, G: [A, B] } = await party({ loss: 0.25, delay: [10, 160] }, 2);
  strong(A); strong(B);
  const m = mon(A, A.inst.spawns.find(s => !s.boss).nid), mb = mon(B, m.nid), [x, z] = [m.x, m.z];
  assert.ok(mb.puppet && !m.puppet);
  // twenty blows by Bob, on a monster made of iron so it neither dies nor heals
  for (const e of A.world.ents) if (e.kind === 'monster') e.ai = 'scripted';
  m.maxHp = m.hp = 1e6; m.mitigation = 0; m.auras = []; L.run(0.4);
  let sent = 0; at(B, x + 2, z); at(A, x + 40, z);
  for (let i = 0; i < 20; i++) { sent += C.dealDamage(B.world, B.hero, mb, 50, { fixed: true, direct: true }); L.run(0.05); }
  L.run(1.5);
  assert.equal(sent, 1000); assert.ok(Math.abs(1e6 - m.hp - 1000) < 1, `the host took off ${1e6 - m.hp}`); assert.equal(Math.round(mb.hp), Math.round(m.hp));
  // the ordinary way too: power, crits and armor give the same number on both sides
  m.mitigation = mb.mitigation = 0.1; const h0 = m.hp; let shown = 0;
  for (let i = 0; i < 15; i++) shown += C.dealDamage(B.world, B.hero, mb, 30, { school: 'physical', direct: true, ability: 'basic' });
  L.run(1.5); assert.ok(Math.abs(h0 - m.hp - shown) < 2, `shown ${shown.toFixed(1)}, taken ${(h0 - m.hp).toFixed(1)}`);
  // crowd control, once, by the owner's rules; a taunt; a slow burn ticks on the host only
  C.applyCC(B.world, B.hero, mb, { kind: 'stun', duration: 2 }); L.run(0.5);
  assert.ok(C.hasCC(A.world, m, 'stun') && C.hasCC(B.world, mb, 'stun')); assert.equal(m.dr.stun.level, 1);
  // a monster of Ann's bites Bob
  const hp = B.hero.hp, puppet = A.world.ents.find(e => e.name === 'Bob'); let bit = 0;
  for (let i = 0; i < 10; i++) { bit += C.dealDamage(A.world, m, puppet, 40, { fixed: true, direct: true }); L.run(0.05); }
  assert.equal(bit, 400); L.run(1); B.hero.lastCombatAt = B.world.t;
  assert.ok(Math.abs(hp - B.hero.hp - 400) < 60000 * 0.005, `Bob lost ${hp - B.hero.hp}`);
  // Ann cannot be hurt by Bob's word, and a heal reaches him once
  B.hero.hp = 1000; B.hero.lastCombatAt = B.world.t + 5; const got = C.heal(A.world, A.hero, puppet, 100, { canCrit: false }); L.run(1); assert.ok(got > 0);
  assert.ok(B.hero.hp > 1000 && B.hero.hp < 1000 + 100 * A.hero.power * 1.3, `healed to ${B.hero.hp}`);
});

test('a kill pays everyone near once, their own loot, and nobody far away', async () => {
  const { L, P, G: [A, B, C3] } = await party({ loss: 0.15 }, 3);
  const s = A.inst.spawns.find(s => !s.boss), m = mon(A, s.nid);
  for (const G of [A, B]) { strong(G); at(G, s.x + 1.5, s.z); } at(C3, s.x + 300, s.z + 300);
  const n0 = [A, B, C3].map(G => [G.char.kills, G.char.xp, G.char.level, G.char.gold]);
  m.hp = 40; L.run(0.4);
  C.dealDamage(B.world, B.hero, mon(B, s.nid), 100, { fixed: true, direct: true }); L.run(1.5);
  assert.ok(!mon(A, s.nid) && !mon(B, s.nid) && !mon(C3, s.nid));
  const got = [A, B, C3].map((G, i) => [G.char.kills - n0[i][0], G.char.gold - n0[i][3]]);
  assert.equal(got[0][0], 1); assert.equal(got[1][0], 1); assert.equal(got[2][0], 0); assert.ok(got[0][1] > 0 && got[1][1] > 0); assert.equal(got[2][1], 0);
  assert.ok(B.char.xp !== n0[1][1] || B.char.level !== n0[1][2]);
  // out and in again: the dead stay dead, and what was opened stays open
  const c = B.chests[0]; if (c) B.openChest(c.id);
  const gold = B.char.gold, id = B.share.run.id; B.interact('portal'); L.run(3); assert.equal(B.mode, 'field');
  B.share.join(id); L.run(2.5); assert.equal(B.mode, 'dungeon'); assert.ok(!mon(B, s.nid)); assert.equal(B.char.kills - n0[1][0], 1); assert.equal(B.char.gold, gold); if (c) assert.ok(B.chests[0].opened);
});

test('somebody comes late: the present state, not the first one', async () => {
  const L = lab(); const a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'); L.run(0.3);
  a.G.enter('dungeon', { dungeon: 'dun_freezer_aisle' }); L.run(0.5); strong(a.G);
  const [s1, s2] = a.G.inst.spawns.filter(s => !s.boss); C.slay(a.G.world, mon(a.G, s1.nid), a.G.hero); L.run(0.3);
  const m2 = mon(a.G, s2.nid); m2.ai = 'scripted'; m2.x += 2; m2.lastCombatAt = a.G.world.t + 99; m2.hp = m2.maxHp / 2;
  assert.equal(a.G.share.players.length, 1);
  b.G.enter('dungeon', { dungeon: 'dun_freezer_aisle' }); L.run(3);          // at the door, not by the card
  assert.equal(b.G.inst.seed, a.G.inst.seed); assert.equal(inRun(b.G), 'a,b'); assert.ok(!mon(b.G, s1.nid)); assert.equal(b.G.char.kills, 0);
  const p2 = mon(b.G, s2.nid); assert.ok(Math.abs(p2.x - m2.x) < 0.05); assert.ok(Math.abs(p2.hp / p2.maxHp - 0.5) < 0.02);
});

test('the host drops out: the next one takes over in 3 seconds, nothing healed and nothing done twice', async () => {
  const { L, P, G: [A, B, C3] } = await party({ loss: 0.12 }, 3);
  for (const G of [A, B, C3]) strong(G);
  const boss = A.world.ents.find(e => e.boss), near = G => at(G, boss.x + 3, boss.z + (G === B ? 1 : -1));
  near(B); near(C3); at(A, boss.x + 3, boss.z); boss.maxHp = boss.baseHp = 5e5; boss.crowd = 3; boss.hp = 4e5; L.run(1.5);
  assert.ok(boss.autoTarget != null, 'the boss is awake'); boss.enrageAt = A.world.t + 200;
  let dealt = 0; const hit = G => { const e = mon(G, boss.nid); dealt += C.dealDamage(G.world, G.hero, e, 500, { fixed: true, direct: true }); };
  for (let i = 0; i < 20; i++) { hit(B); hit(C3); L.run(0.05); }
  L.run(0.8); const before = mon(A, boss.nid).hp; assert.ok(Math.abs(4e5 - before - dealt) < 5, `${4e5 - before} of ${dealt}`);
  // the plug is pulled in the middle of a volley
  P[0].on = false; L.cut.add('a');
  for (let i = 0; i < 10; i++) { hit(B); hit(C3); L.run(0.05); }
  const took = L.run(4, null, () => B.share.hosting && C3.share.run.host === B.share.run.slot);
  assert.ok(took != null && took + 0.5 < 3, `took over after ${took} s`);
  L.run(1.5); const e = mon(B, boss.nid);
  assert.ok(Math.abs(4e5 - e.hp - dealt) < 5, `after the change ${(4e5 - e.hp).toFixed(0)} of ${dealt} taken`); assert.equal(Math.round(mon(C3, boss.nid).hp), Math.round(e.hp));
  assert.ok(e.enrageAt > B.world.t + 180, 'its patience runs on'); assert.ok(!e.puppet && e.autoTarget != null && !C3.share.hosting);
  // it still fights
  const hp = [B, C3].map(G => G.hero.stats.dmgTaken); L.run(5); assert.ok([B, C3].some((G, i) => G.hero.stats.dmgTaken > hp[i]));
  // Ann's line comes back: she is not the host any more
  L.cut.clear(); P[0].on = true; L.run(4);
  assert.equal([A, B, C3].filter(G => G.share.hosting).length, 1); assert.ok(B.share.hosting); assert.ok(Math.abs(mon(A, boss.nid).hp - mon(B, boss.nid).hp) < 200);
});

test('a split group finds itself again: one host, one picture, nobody paid twice', async () => {
  const { L, P, G: [A, B, C3] } = await party({}, 3), all = [A, B, C3];
  const [s1, s2, s3] = A.inst.spawns.filter(s => !s.boss); for (const G of all) { strong(G); for (const e of G.world.ents) if (e.kind === 'monster') e.ai = 'scripted'; }
  L.cut.add('a'); L.run(14); assert.ok(A.share.hosting && B.share.hosting && !C3.share.hosting, 'two halves');
  C.slay(A.world, mon(A, s1.nid), A.hero); C.slay(B.world, mon(B, s2.nid), B.hero); L.run(0.5);
  const kills = all.map(G => G.char.kills); L.cut.clear(); L.run(9);
  assert.equal(all.filter(G => G.share.hosting).length, 1); for (const G of all) assert.equal(inRun(G), 'a,b,c');
  assert.deepEqual(living(A), living(B)); assert.deepEqual(living(C3), living(B)); assert.ok(mon(A, s1.nid), 'the later half counts');
  for (const G of all) assert.equal(G.world.ents.filter(e => e.real).length, 2);
  for (const s of [s1, s3]) { const m = mon(B, s.nid); for (const G of all) at(G, m.x + 1, m.z); L.run(0.3); C.dealDamage(A.world, A.hero, mon(A, s.nid), 900, { fixed: true, direct: true }); C.slay(B.world, mon(B, s.nid), B.hero); L.run(1); }
  assert.equal(A.char.kills - kills[0], 2, 'what Bob killed beside her meanwhile, and the new one; not the first one again'); assert.equal(B.char.kills - kills[1], 2); assert.deepEqual(living(A), living(B));
});

test('a storm: pages freeze, lines drop, tabs hide, people come and go; it always ends in one run and one picture', async () => {
  for (let k = 0; k < +(process.env.STORMS || 6); k++) {
    const r = rng(1000 + k), L = lab({ loss: 0.15 }), P = []; for (let i = 0; i < 3; i++) P.push(await L.join('abc'[i], ['Ann', 'Bob', 'Cat'][i], ['bouncer', 'mender', 'hexer'][i])); L.run(0.4);
    P[0].G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(0.4);
    for (let i = 0; i < 14; i++) {
      const p = P[Math.floor(r() * 3)], G = p.G, x = r();
      if (x < 0.3) p.on = !p.on; else if (x < 0.5) L.cut.has(p.id) ? L.cut.delete(p.id) : L.cut.add(p.id); else if (x < 0.65) G.share.hide(r() < 0.5); else if (x < 0.75 && G.mode === 'dungeon') G.interact('portal'); else if (x < 0.85 && G.mode === 'dungeon') { const m = G.world.ents.find(e => e.kind === 'monster' && e.alive && !e.boss); if (m && !m.puppet) C.slay(G.world, m, G.hero); else if (m) C.dealDamage(G.world, G.hero, m, 400, { fixed: true, direct: true }); }
      for (const q of P) { heal(q.G); if (q.G.mode !== 'dungeon' && r() < 0.6) { const o = q.G.share.offers()[0]; o ? q.G.share.join(o.run) : q.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); } }
      L.run(r() * 3.5, (q, G) => { heal(G); });
    }
    L.cut.clear(); for (const p of P) { p.on = true; p.G.share.hide(false); }
    L.run(22, (q, G) => heal(G));
    // whoever ended up in a run of their own goes out and takes the card
    for (const p of P) if (p.G.mode !== 'dungeon' || p.G.share.players.length === 1) { const big = P.find(q => q.G.mode === 'dungeon' && q.G.share.players.length > 1) || P[0]; if (big === p) continue; if (p.G.mode === 'dungeon') p.G.interact('portal'); L.run(3, (q, G) => heal(G)); if (big.G.mode !== 'dungeon') { big.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(3); } const o = p.G.share.offers().find(o => o.run === big.G.share.run.id); assert.ok(o, `storm ${k}: ${p.name} is offered the run`); p.G.share.join(o.run); L.run(4, (q, G) => heal(G)); }
    const all = P.map(p => p.G), tell = `storm ${k}: ${all.map(G => G.mode + ' ' + G.share.run?.id + ' ' + inRun(G) + ' ' + G.share.hosting).join(' | ')}`;
    for (const G of all) { assert.equal(inRun(G), 'a,b,c', tell); assert.deepEqual(living(G), living(all[0]), tell); assert.equal(G.world.ents.filter(e => e.real).length, 2, tell); }
    assert.equal(all.filter(G => G.share.hosting).length, 1, tell); assert.deepEqual(errs, []);
  }
});

test('a host whose page is hidden, or who walks out, hands the monsters over at once', async () => {
  const { L, P, G: [A, B, C3] } = await party({}, 3);
  A.share.hide(true); L.run(0.5); assert.ok(!A.share.hosting && B.share.hosting && !C3.share.hosting);
  A.share.hide(false); L.run(1); assert.ok(B.share.hosting);
  B.interact('portal'); L.run(0.6); assert.ok(A.share.hosting && !C3.share.hosting); assert.equal(inRun(A), 'a,c'); assert.deepEqual(living(A), living(C3));
});

test('a kill in the very moment the monsters change hands: dead for all, paid once, told once', async () => {
  const { L, G: [A, B, C3] } = await party({}, 3), all = [A, B, C3], boss = A.world.ents.find(e => e.boss);
  for (const G of all) { strong(G); at(G, boss.x + 1, boss.z); } L.run(0.4); const k = all.map(G => G.char.kills);
  C.slay(A.world, mon(A, boss.nid), A.hero); A.share.hide(true); L.run(2); assert.ok(!A.share.hosting);
  for (const [i, G] of all.entries()) { assert.ok(!mon(G, boss.nid)); assert.equal(G.char.kills - k[i], 1); assert.equal(G.log.filter(l => l.msg.startsWith(boss.name + ' falls')).length, 1); }
});

test('down, a hand up, and a wipe that starts the fight over', async () => {
  const { L, P, G: [A, B] } = await party({ loss: 0.1 }, 2);
  const s = A.inst.spawns.find(s => !s.boss), hurt = mon(A, s.nid);
  const [sx, sz] = A.floor.start; at(A, sx, sz); at(B, sx + 1, sz); L.run(0.4);
  const bag = B.char.bag.slots.filter(Boolean).length;
  C.slay(B.world, B.hero, null); L.run(0.6);
  assert.equal(B.mode, 'dungeon'); assert.ok(!B.hero.alive); assert.equal(B.char.bag.slots.filter(Boolean).length, bag, 'nothing is lost yet');
  const help = A.interactables().find(o => o.kind === 'helpup'); assert.ok(help, 'Ann can help'); assert.match(help.label, /Bob/);
  A.hero.casting = { ab: A.hero.abilities[0], targetId: A.hero.id, endsAt: A.world.t + 3 };      // in the middle of something else
  A.interact(help.id); assert.equal(A.hero.casting.ab.id, 'help_up'); L.run(SHARE.help.cast + 1);
  assert.ok(B.hero.alive); assert.ok(B.hero.hp < B.hero.maxHp * 0.8);
  // Bob is down and Ann's line hangs for five seconds: he keeps lying there, and she can still help him
  C.slay(B.world, B.hero, null); L.run(0.5); L.cut.add('a'); L.run(5); assert.equal(B.mode, 'dungeon'); assert.ok(!B.hero.alive && B.share.run); L.cut.clear(); L.run(5);
  const again = A.interactables().find(o => o.kind === 'helpup'); assert.ok(again, 'he is still there'); at(A, again.x, again.z); A.interact(again.id); L.run(SHARE.help.cast + 1.5); assert.ok(B.hero.alive);
  // both fall: what lives patches itself up and they wake at the door
  hurt.hp = hurt.maxHp * 0.3; hurt.lastCombatAt = A.world.t + 3; at(B, sx + 6, sz);
  C.slay(B.world, B.hero, null); L.run(0.4); C.slay(A.world, A.hero, null); L.run(SHARE.wipe + 1.5);
  for (const G of [A, B]) { assert.equal(G.mode, 'dungeon'); assert.ok(G.hero.alive); assert.ok(Math.hypot(G.hero.x - sx, G.hero.z - sz) < 3); assert.equal(mon(G, s.nid).hp, mon(G, s.nid).maxHp); }
  // alone in it, a death is the old death
  B.interact('portal'); L.run(1); C.slay(A.world, A.hero, null); L.run(0.5); assert.notEqual(A.mode, 'dungeon'); assert.ok(A.hero.alive);
});

test('no direct line: the same run over the group channel', async () => {
  const { L, P, G: [A, B] } = await party({ direct: false }, 2);
  assert.ok(B.share.players.every(p => p.me || !p.direct)); let n = 0, bytes = 0; L.taps.push((id, m, len) => { if (id === 'a') { n++; bytes += len; } });
  const s = A.inst.spawns.find(s => !s.boss); at(B, s.x + 1.5, s.z); strong(B); mon(A, s.nid).hp = 30; L.run(1);
  C.dealDamage(B.world, B.hero, mon(B, s.nid), 100, { fixed: true, direct: true }); L.run(2);
  assert.ok(!mon(A, s.nid)); assert.equal(B.char.kills, 1); assert.ok(n / 3 < 9, `${(n / 3).toFixed(1)} messages a second`);
});

test('what the wire costs: a dozen packets a second, small ones', async () => {
  const { L, P, G: [A, B] } = await party({}, 2, 'raid_grand_closing');
  strong(A); strong(B); const s = A.inst.spawns.find(s => !s.boss); at(A, s.x + 2, s.z); at(B, s.x + 2, s.z + 1); L.run(1);
  let n = 0, bytes = 0, big = 0; L.taps.push((id, m, len, way) => { if (id === 'a' && way === 'direct') { n++; bytes += len; big = Math.max(big, len); } });
  L.run(6); assert.ok(n / 6 > 9 && n / 6 < 14, `${n / 6} a second`); assert.ok(bytes / 6 < 90000, `${Math.round(bytes / 6)} bytes a second`); assert.ok(big < 50000, `the biggest ${big}`);
});

test('nonsense from a guest does nothing, and strangers are not heard', async () => {
  const { L, P, G: [A, B] } = await party({ loss: 0, relayLoss: 0 }, 2);
  const s = A.inst.spawns.find(s => !s.boss), m = mon(A, s.nid), run = A.share.run; at(B, s.x + 2, s.z); L.run(0.5);
  const hp = m.hp, ann = A.hero.hp, me = `${B.share.run.slot}.0`, him = `${run.slot}.0`; let n = 5e6, id = 5e6;
  const send = (extra, from = 'b') => L.shout(from, { k: 'pk', p: { v: PROTO, run: run.id, s: B.share.run.slot, n: n++, t: L.t, ep: run.epoch, hs: run.host, ...extra } });
  P[1].on = false;
  for (const r of [
    [id++, -1, 'dm', s.nid, me, 1e9, 0, 1], [id++, -1, 'dm', s.nid, me, NaN, 0, 1], [id++, -1, 'dm', s.nid, me, -500, 0, 1], [id++, -1, 'dm', s.nid, me, '99', 0, 1], [id++, -1, 'dm', 99999, me, 5, 0, 1],
    [id++, 0, 'dm', him, me, 500, 0, 1], [id++, 0, 'dm', him, s.nid, 500, 0, 1], [id++, -1, 'dm', s.nid, him, 50, 0, 1], [id++, -1, 'hl', s.nid, me, 500], [id++, -1, 'cc', s.nid, me, 'sleep', 5], [id++, 0, 'cc', him, me, 'stun', 5],
    [id++, 0, 'au', him, me, ['doom', 60000, null, { damageTaken: 99 }, 0, [500, 0.25, 0, 0, 1], 1]], [id++, -1, 'au', s.nid, me, ['x', 5000, null, { damageTaken: 1e9, speed: -5 }, 0, 0, 1, '<b>x</b>']],
    [id++, -1, 'constructor'], [id++, -1, '__proto__', {}], [id++, 0, 'wipe'], [id++, -1, 'dead', A.inst.spawns.map(s => s.nid)], [id++, 0, 'au', him, me, ['god', 60000, null, { damageDealt: 1e9, damageTaken: -5 }, 0, 0, 0]], [id++, 0, 'ev', 'job', { q: 'x', t: '__proto__' }], [id++, 0, 'ev', 'nope', 1], [id++, 0, 'rz', him, me, 1], 5, null, {}, [], ['x', 'y', 'z']]) send({ r: [r] });
  send({ m: [[s.nid, 0, 0, 0, 1, 1, 0]], d: [[s.nid, null]] }); send({ u: [[0, 1e99, null], [0, 'x', 'y'], null, 7], pf: [[0, 'h', 'wizard', '<script>', 99], [1, 'p', 0, 'x'.repeat(5000), 1]], e: [[1, 99], [9e9, 3, me, null, null, '<img>'], 'x'], a: { 0: 'x', 1: [1, 2] } });
  send({ ep: 1e8, hs: 77 }); send({ ep: 1e8, hs: B.share.run.slot });
  for (let i = 0; i < 50; i++) L.shout('b', { k: 'run', run: 'r' + i, did: 'dun_freezer_aisle', seed: i, v: PROTO, name: '<b>x', sig: '1.1.1' }); L.shout('b', { k: 'pk' }); L.shout('b', { k: 'join', run: run.id, v: 0, sig: 'x' }); L.shout('b', { k: 'run', run: '<x>', did: 'nope', seed: 'x' }); L.shout('b', { k: 'rtc', run: run.id, sdp: 5 });
  L.shout('stranger', { k: 'join', run: run.id, v: PROTO, sig: run.sig });
  L.run(0.4); assert.ok(errs.length === 0, errs.join('\n'));
  assert.ok(m.alive || hp < 2000, 'the clamp'); assert.ok(A.hero.alive && A.hero.hp >= ann - 1 && !A.hero.auras.some(a => a.key === 'doom') && !C.isHardCC(A.world, A.hero));
  const x = m.auras.find(a => a.key === 'x'); if (x) { assert.ok(x.mods.damageTaken <= 3 && x.mods.speed >= 0.2); assert.ok(!/[<>]/.test(x.name)); }
  assert.ok(living(A).length >= A.inst.spawns.length - 1, 'nobody is dead because a guest says so');
  const god = A.hero.auras.find(a => a.key === 'god'); if (god) assert.ok(god.mods.damageDealt <= 1.6 && god.mods.damageTaken >= 0.2);
  assert.equal(inRun(A), 'a,b'); assert.ok(A.share.hosting && !A.share.run.roster.some(p => p.id === 'stranger'));
  // a flood is a trickle
  const e = mon(A, A.inst.spawns.filter(s => !s.boss)[3].nid); e.maxHp = e.hp = 1e7; e.ai = 'scripted'; e.lastCombatAt = A.world.t + 99; const bobs = A.world.ents.find(o => o.name === 'Bob'); bobs.x = e.x; bobs.z = e.z; bobs.trail = null;
  for (let i = 0; i < 400; i++) send({ r: Array.from({ length: 80 }, () => [id++, -1, 'dm', e.nid, me, 1, 0, 4]) });
  L.run(0.3); assert.ok(1e7 - e.hp < 200, `${1e7 - e.hp} of 32000 got through`);
});

test('words every object knows (constructor, __proto__) and broken packets stop nobody\'s game', async () => {
  const { L, P, G: Gs } = await party({ loss: 0, relayLoss: 0 }, 3), [A, B, C3] = Gs, run = A.share.run, slot = B.share.run.slot, was = errs.length; let n = 5e6, id = 5e6; P[1].on = false;
  const nid = A.inst.spawns.find(s => !s.boss).nid, me = slot + '.0', t0 = [A.world.t, C3.world.t], thing = { toString: 5, valueOf: 5 };
  const send = extra => { L.shout('b', { k: 'pk', p: { v: PROTO, run: run.id, s: slot, n: n++, t: L.t, ep: run.epoch, hs: run.host, ...extra } }); L.run(0.05); };
  for (const k of ['constructor', '__proto__', 'toString', 'length', thing, null, 1e999]) {
    send({ pf: [[3, 'a', k, 'x', 5, 0, 0, 0, 0, 10]] }); send({ pf: [[4, 'a', 'mender', k, k, k, k, k, k, k]], u: [[4, 0, 0, 0, 5, 5, 1, [k, 5, k], [[k, 500, 0, k]], [[k, 5, k, k, k, [k, k, k, k, k]]], k, k, k, k]] });
    send({ e: [[n, k, me, null, null, k], [n + 1, 12, me, me, me, k, k, k, k, k]] }); send({ r: [[id++, -1, k, nid, me], [id++, -1, 'au', nid, me, [k, 500, k, k, k, [k, k]]], [id++, -1, 'cc', nid, me, k, 5], [id++, 0, 'ev', 'job', { q: k, t: k, o: k }], [k, k, k]] });
    send({ a: k, u: k, pf: k, e: k, r: k, m: k, z: k, x: k, ep: k, hs: k, ro: k, d: k }); send({ t: k, n: k }); send({ u: [k], pf: [k], e: [k], r: [k] });
    // the same from the host, to the third player
    for (const p of [{ m: [[1000001, 0, 0, 0, 5, 5, 1, 0, 0, 0, 0, 0, { d: k, l: k, r: k, s: k, h: k, n: k, m: k }]] }, { m: [[nid, 0, 0, 0, 5, 5, k, [k, 1, k], [[k, 9, 9]], [k], k, k]] }, { z: [k, [k, k, k, k, k, k, k]] }, { d: [k, [k, k]], g: [k] }, { ro: [k, { s: k, id: k }] }, { x: { [typeof k === 'string' ? k : 'a']: k }, fin: 0 }])
      L.shout('a', { k: 'pk', to: 'c', p: { v: PROTO, run: run.id, s: run.slot, n: C3.share.run.players.get(run.slot).n + 1, t: L.t, ep: run.epoch, hs: run.host, ...p } });
    for (const m of [{ k: 'run', run: 'zz', did: k, seed: 4, v: PROTO, sig: k, name: k, n: k }, { k: 'run', run: 'zy', did: 'dun_freezer_aisle', seed: 4, v: k, sig: thing, name: k, n: 1 }, { k: 'join', run: run.id, v: PROTO, sig: k }, { k, run: k }]) L.shout('b', m);
    L.run(0.1);
  }
  assert.ok(A.world.t - t0[0] > 2.5 && C3.world.t - t0[1] > 2.5, 'time goes on'); assert.ok(!A.share.offers().some(o => o.run === 'zz')); assert.ok(errs.length - was <= 4, 'the log is not flooded'); errs.length = was;
  assert.ok(A.world.ents.every(e => ['x', 'y', 'z', 'hp', 'maxHp', 'power'].every(k => e[k] == null || Number.isFinite(e[k])))); assert.equal(inRun(A), 'a,b,c');
  // no army out of one page
  for (let i = 5; i < 80; i++) send({ pf: Array.from({ length: 10 }, (_, j) => [i * 10 + j, 'a', 'mender', 'x', 5, 0, 0, 0, 0, 10]) }); assert.ok(A.world.ents.filter(e => e.uref?.startsWith(slot + '.')).length <= SHARE.units);
});

test('a dungeon entered before there was a group: they can come in, to what is left of it', async () => {
  const L = lab(), a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'), [A, B] = [a.G, b.G], ch = [a.ch, b.ch]; a.lonely = b.lonely = true; a.ch = b.ch = null; L.run(0.5);
  A.enter('dungeon', { dungeon: 'dun_root_cellar' }); strong(A); L.run(1); assert.equal(A.share.run, null);
  const [s1, s2] = A.inst.spawns.filter(s => !s.boss), hold = A.inst.spawns.filter(s => s.hold).length; at(A, s1.x + 1, s1.z); C.slay(A.world, mon(A, s1.nid), A.hero); L.run(20); const kills = A.char.kills, m = mon(A, s2.nid); m.ai = 'scripted'; m.lastCombatAt = 1e9; m.hp = m.maxHp * 0.5;
  let bits = 0; A.share.extra('door', () => 7, v => { bits = v; }); if (A.chests[0]) A.chests[0].opened = true;
  [a.ch, b.ch] = ch; a.lonely = b.lonely = false; L.run(5);
  assert.equal(B.share.offers().length, 1, 'Bob gets the card'); assert.ok(A.log.some(l => /can join you/.test(l.msg))); assert.equal(A.share.run.extras.door.read(), 7);
  m.hp = m.maxHp * 0.5; m.lastCombatAt = A.world.t + 99;
  B.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(4);                 // at the door
  for (const G of [A, B]) assert.equal(inRun(G), 'a,b'); assert.equal(A.inst.seed, B.inst.seed); assert.deepEqual(living(A), living(B)); assert.ok(!mon(B, s1.nid)); assert.equal(A.inst.spawns.filter(s => s.hold).length, hold);
  assert.ok(Math.abs(mon(B, s2.nid).hp / mon(B, s2.nid).maxHp - 0.5) < 0.05); assert.equal(B.char.kills, 0); assert.equal(A.char.kills, kills);
  // the group breaks up and forms again: still the same dungeon, both keep playing in between, nothing pays twice
  a.ch = b.ch = null; a.lonely = b.lonely = true; L.run(2); for (const G of [A, B]) { strong(G); assert.equal(inRun(G).length, 1); assert.ok(G.share.hosting); assert.ok(!G.world.ents.some(e => e.puppet || e.real)); }
  const x0 = A.hero.x; at(A, x0, A.hero.z); C.slay(A.world, mon(A, s2.nid), A.hero); at(B, s2.x + 1, s2.z); C.slay(B.world, mon(B, s2.nid), B.hero); L.run(1); const k2 = [A.char.kills, B.char.kills];
  [a.ch, b.ch] = [L.wire('a'), L.wire('b')]; a.lonely = b.lonely = false; L.run(9);
  for (const G of [A, B]) assert.equal(inRun(G), 'a,b'); assert.equal([A, B].filter(G => G.share.hosting).length, 1); assert.deepEqual(living(A), living(B)); assert.deepEqual([A.char.kills, B.char.kills], k2);
});

test('both inside dungeons of their own when the group forms: they are told, and leaving leads to the card', async () => {
  const L = lab(), a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'), [A, B] = [a.G, b.G], ch = [a.ch, b.ch]; a.lonely = b.lonely = true; a.ch = b.ch = null; L.run(0.5);
  A.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(3); B.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(20); const seed = B.inst.seed; assert.notEqual(A.inst.seed, seed);
  [a.ch, b.ch] = ch; a.lonely = b.lonely = false; L.run(6); assert.equal(B.inst.seed, seed, 'nobody is pulled out of a dungeon they are in the middle of'); assert.ok(B.log.some(l => /Leave this one to join/.test(l.msg)));
  B.interact('portal'); L.run(1); B.share.join(B.share.offers()[0].run); L.run(3); assert.equal(inRun(A), 'a,b'); assert.equal(A.inst.seed, B.inst.seed);
});

test('down when the group ends, or when nobody gives the seat back: awake outside, not on the floor for good', async () => {
  for (const [who, how] of [[1, 'ends'], [0, 'ends'], [1, 'silent'], [1, 'refused']]) {
    const { L, P, G } = await party({ relayLoss: 0 }, 2), D = G[who], what = who + ' ' + how; for (const e of G[0].world.ents) if (e.kind === 'monster') e.ai = 'scripted';
    const s = D.inst.spawns.find(s => s.boss); at(D, s.x, s.z); L.run(0.5); C.slay(D.world, D.hero, null); L.run(1); assert.ok(!D.hero.alive && D.mode === 'dungeon', what);
    if (how === 'ends') { P[0].ch = P[1].ch = null; P[0].lonely = P[1].lonely = true; L.run(1); }
    else { L.shout('a', { k: 'gone', run: D.share.run.id, to: 'b' }); L.run(0.06); if (how === 'silent') { L.cut.add('a'); L.run(12); } else { L.shout('a', { k: 'no', run: D.share.run.id, why: 'full', to: 'b' }); L.cut.add('b'); L.run(1); } }
    assert.ok(D.hero.alive, what); assert.notEqual(D.mode, 'dungeon', what); assert.ok(D.hero.hp > 0); D.input.dz = -1; const z = D.hero.z; L.run(1); assert.notEqual(D.hero.z, z, what + ': can walk');
  }
});

test('another version of the game is turned away politely', async () => {
  const L = lab(); const a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'); L.run(0.3);
  a.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(6, null, () => b.G.share.offers().length);
  const o = b.G.share.offers()[0]; o.sig = '1.2.3'; b.G.share.join(o.run); L.run(0.5);
  assert.notEqual(b.G.mode, 'dungeon'); assert.ok(b.G.log.some(l => /another version/.test(l.msg)));
  L.run(3); assert.equal(b.G.share.offers().length, 0); assert.equal(a.G.share.players.length, 1);
  // by the door it is a dungeon of his own
  b.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(1); assert.equal(b.G.mode, 'dungeon'); assert.ok(b.G.share.hosting);
});

test('two open the same dungeon in one breath: they end up together', async () => {
  const L = lab(); const a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'); L.run(0.3);
  a.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(0.03); b.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(6);
  assert.equal(inRun(a.G), 'a,b'); assert.equal(inRun(b.G), 'a,b'); assert.equal(a.G.inst.seed, b.G.inst.seed); assert.equal([a.G, b.G].filter(G => G.share.hosting).length, 1);
});

test('hired help: the host brings it, a guest leaves theirs outside, and it makes room for people', async () => {
  const L = lab(); const a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'); L.run(0.3);
  for (let i = 0; i < 5; i++) a.G.party.push({ id: 'h' + i, name: 'Helper' + i, cls: 'mender', level: 12 }); b.G.party.push({ id: 'g1', name: 'Gus', cls: 'mender', level: 12 });
  a.G.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(4); assert.equal(a.G.world.ents.filter(e => e.kind === 'ally').length, 5);
  b.G.share.join(b.G.share.offers()[0].run); L.run(3);
  assert.equal(a.G.world.ents.filter(e => e.kind === 'ally').length, 5); assert.equal(b.G.world.ents.filter(e => e.kind === 'ally').length, 5); assert.ok(!b.G.world.ents.some(e => e.name === 'Gus'));
  assert.equal(b.G.world.ents.filter(e => /^Helper/.test(e.name)).length, 4);
});

test('a whole dungeon by three: every monster dies once, everyone is paid for each, the end is everyone\'s', async () => {
  const { L, P, G: [A, B, C3] } = await party({ loss: 0.1 }, 3);
  const order = A.inst.spawns.map(s => s.nid), all = [A, B, C3], extra = 0; let i = 0;
  for (const nid of order) {
    const m = mon(A, nid) || mon(B, nid); if (!m) continue;
    for (const G of all) { if (!G.hero.alive || G.mode !== 'dungeon') continue; strong(G); at(G, m.x + 1.2, m.z + 0.4); }
    const killer = all[i++ % 3];
    for (let k = 0; k < 200 && mon(killer, nid); k++) { const e = mon(killer, nid); C.dealDamage(killer.world, killer.hero, e, Math.min(900, e.maxHp / 3), { fixed: true, direct: true }); L.run(0.1); if (i === 9 && k === 1) { A.share.hide(true); L.run(0.2); A.share.hide(false); } }
    L.run(0.6);
  }
  L.run(2);
  for (const G of all) { assert.equal(G.mode, 'dungeon'); assert.ok(G.dungeonCleared, 'cleared'); assert.ok(!order.some(n => mon(G, n))); assert.equal(G.char.kills, order.length + extra, `${G.char.name}: ${G.char.kills} of ${order.length}`); }
  assert.equal(new Set(all.map(G => G.char.kills)).size, 1, all.map(G => G.char.kills).join());
  assert.deepEqual(errs, []);
});
