// Plays hundreds of matches with random and scripted players and checks the rules on every tick.
//   node tools/sim-check.mjs                 everything (uses several cores)
//   node tools/sim-check.mjs --matches 40    fewer matches     --seed 7   other matches     --unit   only the small tests
//   node tools/sim-check.mjs --one 123       one match, by its seed, with a trace when it fails
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { createSim, stepPlayer, aimThrow, aimRay, lookFor, flyBall, wallSpot, bodyHeight, cleanInput, emptyInput, spawnYaw, stormAt,
  BTN, PHASES, ACTS, MOTION, VIEW, DID } from '../js/shared/sim.js';
import { TICK, DT, MATCH, MOVE, ROLL, THROW, AIM, PACK, WALL, TEAMS } from '../js/shared/tune.js';
import { solveAim, ballFromPack, makeBall, throwSpeed } from '../js/shared/physics.js';
import { makeWorld } from '../js/shared/world.js';
import { rng, hash } from '../js/shared/rng.js';
import { LEVELS } from '../js/shared/levels/index.js';

const fail = msg => { throw new Error(msg); };
const ok = (cond, msg) => { if (!cond) fail(msg); };
const near = (a, b, tol, msg) => { if (!(Math.abs(a - b) <= tol)) fail(`${msg}: ${a} should be ${b} +- ${tol}`); };

// ---------------------------------------------------------------------------------------------- players made of dice

// Each seat gets a temper: some hunt, some wander, some lean on every button at once, some send rubbish.
function makeCrowd(seed) {
  const R = rng(hash(seed, 4242));
  const minds = Array.from({ length: 16 }, () => ({ temper: R() < 0.7 ? 'hunter' : R() < 0.5 ? 'masher' : R() < 0.7 ? 'wanderer' : 'vandal', until: 0, plan: null, seq: 0, in: emptyInput() }));
  return sim => {
    const s = sim.state;
    for (const p of s.players) {
      const m = minds[p.slot];
      m.seq++;
      if (s.tick >= m.until) {
        m.until = s.tick + 6 + Math.floor(R() * 60);
        m.plan = { mx: R() * 2 - 1, mz: R() * 2 - 1, yaw: p.yaw + (R() - 0.5) * 3, pitch: (R() - 0.5) * 0.8, btn: Math.floor(R() * 8192), foe: Math.floor(R() * 16), hold: 6 + Math.floor(R() * 50), t0: s.tick, r: R() };
      }
      const a = m.plan, i = { seq: m.seq, mx: a.mx, mz: a.mz, yaw: a.yaw, pitch: a.pitch, btn: 0 }, age = s.tick - a.t0;
      if (m.temper === 'masher') { i.btn = age < a.hold ? a.btn : 0; }
      else if (m.temper === 'vandal') {
        const junk = [NaN, Infinity, -Infinity, 1e308, 'left', null, undefined, {}, -5, 2 ** 40][Math.floor(R() * 10)];
        i[['seq', 'mx', 'mz', 'yaw', 'pitch', 'btn'][Math.floor(R() * 6)]] = junk;
        if (R() < 0.02) { sim.setInput(p.slot, R() < 0.5 ? null : 'hello'); sim.setInput(junk, i); }
      } else {
        if (a.r < 0.25) i.btn |= BTN.sprint;
        if (a.r > 0.9 && age < 2) i.btn |= BTN.roll;
        if (a.r > 0.6 && a.r < 0.7) i.btn |= BTN.crouch;
        if (s.phase === 'prep') i.btn |= p.ammo.length < 4 ? BTN.pack : p.builds ? BTN.build : 0;
        else if (!p.ammo.length || (a.r < 0.15 && p.ammo.length < 5)) i.btn |= age < 55 ? BTN.pack : 0;
        else if (m.temper === 'hunter') {
          let foe = null;
          for (let k = 0; k < 16 && !foe; k++) { const o = s.players[(a.foe + k) % 16]; if (o.alive && o.team !== p.team) foe = o; }
          if (foe && (s.phase === 'fight' || s.phase === 'whiteout')) {
            const from = aimThrow(p, p.ammo[0], 1), flat = Math.hypot(foe.x - p.x, foe.z - p.z), far = flat / 23;
            const dx = foe.x + foe.vx * far - from.x, dz = foe.z + foe.vz * far - from.z;
            const look = lookFor(p, Math.atan2(dx, dz) + (R() - 0.5) * 0.05, Math.atan2(foe.y + 0.9 - from.y, flat) + flat * 0.0085, p.ammo[0], 1);
            i.yaw = look.yaw; i.pitch = look.pitch;
            if (age < a.hold) i.btn |= BTN.fire; else if (a.r > 0.95) i.btn |= BTN.cancel;
            if (s.phase === 'whiteout') { i.mx = a.mx * 0.4; i.mz = 1; }        // go and find them
          }
        }
        if (R() < 0.003) i.btn |= BTN.e1 << Math.floor(R() * 4);
        if (a.r > 0.5 && a.r < 0.55) i.btn |= BTN.first; else if (a.r > 0.8) i.btn |= BTN.left;
      }
      sim.setInput(p.slot, i);
    }
  };
}

// ------------------------------------------------------------------------------------------------- rules, every tick

const AFTER = { warmup: ['prep'], prep: ['fight'], fight: ['whiteout', 'roundEnd', 'matchEnd'], whiteout: ['roundEnd', 'matchEnd'], roundEnd: ['prep'], matchEnd: ['warmup'] };
const LONGEST = Object.fromEntries(PHASES.map(p => [p, MATCH[p] * TICK]));

function makeReferee(sim) {
  let phase = sim.state.phase, since = sim.state.tick, score = [0, 0], out = new Set(), wins = 0, round = 1, matchNo = 1, lastTick = sim.state.tick;
  const flying = new Set(), walls = new Map(), iced = new Array(16).fill(-99);
  const tally = { hits: 0, throws: 0, rounds: 0, draws: 0, matches: 0, near: 0, rolls: 0, walls: 0, wallsDown: 0, friendly: 0, burst: 0, dodged: 0, whiteouts: 0, first: [0, 0], parts: { head: 0, body: 0, legs: 0 }, levels: new Set(), kinds: {}, empty: 0, packed: 0, emotes: 0, longest: 0 };
  function check(events) {
    const s = sim.state, size = sim.level.size, r = MOVE.radius;
    ok(s.tick === lastTick + 1, 'one step is one tick'); lastTick = s.tick;
    for (const e of events) {
      ok(typeof e.type === 'string' && e.tick === s.tick, `event ${e.type} carries tick ${e.tick}, not ${s.tick}`);
      switch (e.type) {
        case 'throw': tally.throws++; flying.add(e.ball.id); ok(phase === 'fight' || phase === 'whiteout' || s.phase === 'fight', `throw in ${phase}`);
          for (const k in e.ball) ok(Number.isFinite(e.ball[k]) || typeof e.ball[k] === 'boolean', `ball.${k} = ${e.ball[k]}`); break;
        case 'splat': ok(flying.delete(e.id), 'a dead ball splats again'); tally.kinds[e.kind] = (tally.kinds[e.kind] || 0) + 1;
          ok(Math.abs(Math.hypot(e.nx, e.ny, e.nz) - 1) < 1e-3, 'splat normal'); break;
        case 'burst': ok(flying.delete(e.id), 'a dead ball bursts'); tally.burst++; break;
        case 'friendly': ok(flying.delete(e.ball), 'a dead ball hits a friend'); tally.friendly++; break;
        case 'hit': {
          const p = s.players[e.slot], by = s.players[e.by];
          ok(flying.delete(e.ball), 'a dead ball hits');
          ok(!out.has(e.slot), `${e.slot} is out twice`); out.add(e.slot);
          ok(phase === 'fight' || phase === 'whiteout' || s.phase === 'fight', `hit in ${phase}`);
          ok(!p.alive && p.outBy === e.by && p.team !== by.team, 'hit by the other team, and out');
          tally.hits++; tally.parts[e.part]++; tally.longest = Math.max(tally.longest, e.dist); break;
        }
        case 'near': tally.near++; if (e.rolled) tally.dodged++; ok(s.players[e.slot].team !== s.players[e.by].team, 'near miss from a friend'); break;
        case 'roll': tally.rolls++; break;
        case 'empty': tally.empty++; break;
        case 'packed': tally.packed++; ok(e.q > 0 && e.q <= 1, 'packed quality'); break;
        case 'emote': tally.emotes++; ok(e.n >= 1 && e.n <= 4, 'emote number'); break;
        case 'wallUp': tally.walls++; ok(s.phase === 'prep', 'wall outside prep'); walls.set(e.wall.id, e.wall.hp);
          ok(e.wall.z * TEAMS[e.wall.team].side > 0, 'wall on the wrong side'); break;
        case 'wallHit': ok(e.hp > 0 && e.hp < walls.get(e.id), 'wall damage'); walls.set(e.id, e.hp); break;
        case 'wallDown': ok(walls.delete(e.id), 'unknown wall falls'); tally.wallsDown++; break;
        case 'roundWon': {
          const up = [0, 1].map(t => s.players.filter(p => p.team === t && p.alive).length);
          ok(e.team === (up[0] > up[1] ? 0 : up[1] > up[0] ? 1 : -1), `round to ${e.team} with ${up} standing`);
          if (e.team >= 0) score[e.team]++; else tally.draws++;
          ok(e.score.join() === score.join() && s.score.join() === score.join(), `score ${e.score}, counted ${score}`);
          ok(e.mvp >= -1 && e.mvp < 16, 'round mvp'); tally.rounds++;
          wins = e.team; break;
        }
        case 'matchWon':
          ok(score[e.team] === MATCH.winRounds && score[1 - e.team] < MATCH.winRounds, 'match won too early or late');
          ok(e.awards.length >= 1 && e.awards.every(a => a.title && a.line && !/NaN|undefined/.test(a.line) && s.players[a.slot].name === a.name), 'awards'); tally.matches++; tally.first[e.team]++; break;
        case 'phase': {
          ok(e.phase === s.phase && AFTER[phase].includes(e.phase), `${phase} -> ${e.phase}`);
          ok(s.tick - since <= LONGEST[phase], `${phase} lasted ${s.tick - since}`);
          if (phase === 'roundEnd') { round += wins >= 0 ? 1 : 0; }
          if (e.phase === 'whiteout') tally.whiteouts++;
          if (e.phase === 'warmup') { score = [0, 0]; round = 1; matchNo++; }
          if (e.phase === 'prep' || e.phase === 'warmup') { out = new Set(); flying.clear(); walls.clear(); ok(!s.balls.length && !s.walls.length, 'old snow lies about'); }
          ok(s.round === round && s.matchNo === matchNo, `round ${s.round}, counted ${round}`);
          phase = e.phase; since = s.tick; tally.levels.add(s.levelId); break;
        }
      }
    }
    ok(s.phase === phase, 'phase changed without an event');
    ok(s.tick < s.phaseEnd && s.phaseEnd - s.tick <= LONGEST[phase], `stuck in ${phase}`);
    ok(s.storm >= 0 && s.storm <= 1 && (phase === 'whiteout' || phase === 'roundEnd' || phase === 'matchEnd' || s.storm === 0), `storm ${s.storm} in ${phase}`);
    ok(s.balls.length === flying.size && s.balls.every(b => flying.has(b.id)), 'balls and events disagree');
    ok(s.walls.length === walls.size && s.walls.every(w => walls.get(w.id) === w.hp && w.hp > 0), 'walls and events disagree');
    let ember = 0;
    for (const p of s.players) {
      if (p.team === 0) ember++;
      for (const k of ['x', 'y', 'z', 'vx', 'vz', 'yaw', 'pitch', 'actT', 'stamina', 'charge', 'cool', 'rollX', 'rollZ', 'rollBuf', 'q']) ok(Number.isFinite(p[k]), `player ${p.slot}.${k} = ${p[k]}`);
      ok(ACTS.includes(p.act) && (p.act === 'out') === !p.alive, `alive ${p.alive} but ${p.act}`);
      ok(p.alive === !out.has(p.slot), 'out without a hit');
      ok(Math.abs(p.x) <= size.w / 2 - r + 1e-9 && Math.abs(p.z) <= size.l / 2 - r + 1e-9, `player ${p.slot} left the field at ${p.x}, ${p.z}`);
      if (phase === 'warmup' || phase === 'prep' || phase === 'fight') ok(p.z * TEAMS[p.team].side >= r - 1e-9, `player ${p.slot} over the line in ${phase}, z ${p.z}`);
      ok(p.ammo.length <= PACK.carry && p.ammo.every(q => q > 0 && q <= 1), 'ammo');
      ok(p.stamina >= 0 && p.stamina <= MOVE.stamina && p.charge >= 0 && p.charge <= 1 && p.cool >= 0 && p.builds >= 0, 'meters');
      ok(Math.hypot(p.vx, p.vz) <= ROLL.speed * ROLL.burst + 0.01, `player ${p.slot} does ${Math.hypot(p.vx, p.vz)} m/s`);
      if (sim.world.surface(p.x, p.z) === 'ice') iced[p.slot] = s.tick;                 // you may come sliding off it
      if (p.act === 'follow' && s.tick - iced[p.slot] > 20) ok(Math.hypot(p.vx, p.vz) < 0.9, `feet slide in the follow-through: ${Math.hypot(p.vx, p.vz)}`);
      if (p.alive && (s.tick + p.slot) % 30 === 0) {
        const g = sim.world.ground(p.x, p.z);
        ok(p.y >= g - 0.02 && p.y < g + 4, `player ${p.slot} is ${p.y - g} above the ground`);
      }
    }
    ok(ember === 8, `${ember} Embers`);
  }
  return { check, tally };
}

// Guests run stepPlayer on a copy with a world of their own: it must land on the same bits.
function makeGuest(sim) {
  let levelId = sim.state.levelId, world = makeWorld(LEVELS[levelId], sim.state.walls);
  let copies = null, inputs = null, walls = '';
  let compared = 0;
  return {
    before() {
      const key = sim.state.walls.map(w => w.id).join();
      if (levelId !== sim.state.levelId) { levelId = sim.state.levelId; world = makeWorld(LEVELS[levelId], sim.state.walls); walls = key; }
      else if (key !== walls) { world.setWalls(sim.state.walls); walls = key; }
      copies = sim.state.players.map(p => JSON.parse(JSON.stringify(Object.fromEntries(MOTION.map(k => [k, p[k]])))));
      inputs = sim.state.players.map(p => ({ ...sim.getInput(p.slot) }));
    },
    after(events) {
      if (events.some(e => e.type === 'phase' && (e.phase === 'prep' || e.phase === 'warmup')) || events.some(e => e.type === 'wallUp')) return;
      const hit = new Set(events.filter(e => e.type === 'hit').map(e => e.slot));
      // A round that ends in this very tick ends after everybody has moved.
      const ended = events.find(e => e.type === 'phase' && (e.phase === 'roundEnd' || e.phase === 'matchEnd')), moved = ended ? guestPhase : sim.state.phase;
      for (const p of sim.state.players) {
        if (hit.has(p.slot) || ended) continue;
        const g = stepPlayer(copies[p.slot], inputs[p.slot], world, moved, DT, sim.state.tick);
        for (const k of MOTION) {
          const a = JSON.stringify(g[k]), b = JSON.stringify(p[k]);
          if (a !== b) fail(`prediction differs: player ${p.slot}.${k} ${a} vs ${b} (${p.act}, ${sim.state.phase})`);
        }
        compared++;
      }
    },
    get compared() { return compared; },
  };
}
let guestPhase = '';

const roster = (n, R) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, bot: false, look: ['yeti', 'goth', 'nonsense'][Math.floor(R() * 3)] }));

function playMatch(seed) {
  const R = rng(seed);
  const sim = createSim({ seed, levelId: Object.keys(LEVELS)[seed % Object.keys(LEVELS).length], roster: roster(Math.floor(R() * 17), R) });
  const crowd = makeCrowd(seed), ref = makeReferee(sim), guest = makeGuest(sim);
  sim.drain();
  let restores = 0, twin = null, twinLeft = 0;                 // joining and leaving is not mirrored in the twin, so that ends it
  const stopAt = 2;                                         // play into the next match, then stop
  for (let guard = 0; guard < 60 * 60 * 60; guard++) {
    if (R() < 0.0006) { const people = sim.state.players.filter(p => !p.bot); if (people.length && R() < 0.5) sim.leave(people[Math.floor(R() * people.length)].slot); else sim.join({ name: 'Late' + guard, look: 'kid' }); sim.drain(); twin = null; }
    if (!twin && R() < 0.001) {
      twin = createSim.from(JSON.stringify(sim.serialize())); twinLeft = 300 + Math.floor(R() * 900); restores++;
      ok(JSON.stringify(twin.serialize()) === JSON.stringify(sim.serialize()), 'saving twice gives two answers');
    }
    crowd(sim);
    if (twin) for (let i = 0; i < 16; i++) twin.setInput(i, sim.getInput(i));
    const check = guard % 3 === seed % 3;
    if (check) guest.before();
    guestPhase = sim.state.phase;
    sim.step();
    const events = sim.drain();
    ref.check(events);
    if (check) guest.after(events);
    if (twin) {
      twin.step();
      const te = twin.drain();
      if (te.length !== events.length || (events.length && JSON.stringify(te) !== JSON.stringify(events))) fail('the restored match tells another story');
      if (--twinLeft <= 0) {
        ok(JSON.stringify(twin.serialize()) === JSON.stringify(sim.serialize()), 'the restored match drifted');
        twin = null;
      }
    }
    if (sim.state.matchNo >= stopAt && sim.state.phase === 'fight') return { ticks: sim.state.tick, tally: ref.tally, compared: guest.compared, restores };
  }
  return fail('the match never ended');
}

// ------------------------------------------------------------------------------------------------------- small tests

const FLAT = { id: 'flat', name: 'Flat', size: { w: 34, l: 50 }, seed: 1, height: () => 0, surface: () => 'snow', snow: () => 0.2, colliders: [], props: [], spawns: LEVELS['maple-court'].spawns, wind: { x: 0, z: 0, gust: 0, turb: 0 }, tempC: -5 };
const solo = (over = {}) => {
  const sim = createSim({ seed: 1, levelId: 'maple-court', roster: [] });
  return { ...JSON.parse(JSON.stringify(sim.state.players[0])), x: 0, z: -20, y: 0, yaw: 0, ...over };
};
const press = (btn, more = {}) => cleanInput({ seq: 1, mx: 0, mz: 0, yaw: 0, pitch: 0, btn, ...more });
// A real match on a real level, wound forward to the fight, everybody parked. put(slot, x, z) moves somebody.
function arena(levelId = 'maple-court') {
  const sim = createSim({ seed: 5, levelId, roster: [] });
  while (sim.state.phase !== 'fight') sim.step();
  sim.drain();
  return sim;
}

const tests = {
  'inputs from strangers': () => {
    for (const bad of [null, undefined, 5, 'x', [], {}, { mx: NaN, mz: Infinity, yaw: NaN, pitch: 'up', btn: -1, seq: -4 }, { yaw: 1e300, btn: 1.5e300, mx: 1e9, mz: -1e9 }]) {
      const c = cleanInput(bad, emptyInput(1));
      for (const k in c) ok(Number.isFinite(c[k]), `${k} from ${JSON.stringify(bad)}`);
      ok(Math.hypot(c.mx, c.mz) <= 1.0000001 && Math.abs(c.yaw) <= Math.PI && c.btn >= 0 && c.btn < 8192, 'range');
    }
    ok(cleanInput({ btn: 0xffffffff }).btn === 8191, 'unknown buttons dropped');
    const s = createSim({ seed: 1, levelId: 'nowhere', roster: [{ slot: 3, name: '<b>\u202eBob\n' + 'x'.repeat(99) }, { slot: 3, name: '' }, null, 7, { slot: 99, team: 1 }] });
    ok(LEVELS[s.state.levelId], 'unknown level replaced'); ok(s.state.players[3].name === 'bBobxxxxxxxxxxxx', s.state.players[3].name);
    s.setInput(-1, {}); s.setInput(16, {}); s.setInput('0', {}); s.setInput('__proto__', {}); s.leave(99); s.step();
  },
  'seats and teams': () => {
    for (let n = 0; n <= 20; n++) {
      const s = createSim({ seed: n, roster: Array.from({ length: n }, (_, i) => ({ name: 'p' + i })) }).state.players;
      const people = [0, 1].map(t => s.filter(p => p.team === t && !p.bot).length);
      ok(s.filter(p => p.team === 0).length === 8 && Math.abs(people[0] - people[1]) <= 1 && people[0] + people[1] === Math.min(16, n), `${n} people: ${people}`);
    }
    const bots = createSim({ seed: 2, roster: [{ slot: 0, bot: true, name: 'B' }, { slot: 0, name: 'Person' }] }).state.players;
    ok(!bots[0].bot && bots[0].name === 'Person', 'people before bots');
  },
  'join and leave': () => {
    const sim = createSim({ seed: 3, roster: [] }), got = [];
    for (let i = 0; i < 18; i++) got.push(sim.join({ name: 'J' + i }));
    ok(new Set(got.slice(0, 16)).size === 16 && got[16] === -1 && got[17] === -1, `seats ${got}`);
    for (let i = 1; i < 16; i++) { const t = got.slice(0, i).map(s => sim.state.players[s].team); ok(Math.abs(t.filter(x => x).length * 2 - i) <= 1, 'uneven joining'); }
    ok(sim.leave(4) && !sim.leave(4) && sim.state.players[4].bot && sim.join({ name: 'New' }) === 4, 'seat reused');
    ok(sim.drain().filter(e => e.type === 'join').length === 17, 'join events');
  },
  'teams evened after a match': () => {
    for (let seed = 0; seed < 60; seed++) {
      const R = rng(seed), sim = createSim({ seed, roster: Array.from({ length: 16 }, (_, i) => ({ slot: i, bot: R() < 0.5, name: 'x' + i })) });
      const names = sim.state.players.map(p => p.name), level = sim.state.levelId;
      Object.assign(sim.state, { phase: 'matchEnd', phaseEnd: sim.state.tick + 1, score: [3, 0] });
      sim.state.players.forEach(p => { p.hits = Math.floor(R() * 9); });
      sim.step();
      const s = sim.state, n = [0, 1].map(t => s.players.filter(p => p.team === t && !p.bot).length);
      ok(s.matchNo === 2 && s.phase === 'warmup' && s.levelId !== level, 'new match, new level');
      ok(Math.abs(n[0] - n[1]) <= 1 && s.players.filter(p => p.team === 0).length === 8, `people a side ${n}`);
      ok(s.players.every((p, i) => p.name === names[i] && p.hits === 0 && p.z * TEAMS[p.team].side > 0), 'same people, own half, clean slate');
      const spots = new Set(s.players.map(p => p.x + ',' + p.z)); ok(spots.size === 16, 'everybody has a spawn of their own');
    }
  },
  'throwing: pins you, can be cancelled, keeps count': () => {
    const w = makeWorld(FLAT, []), p = solo(), walk = { mz: 1 };
    for (let i = 0; i < 30; i++) stepPlayer(p, press(0, walk), w, 'fight', DT, i);
    near(Math.hypot(p.vx, p.vz), MOVE.run, 1e-6, 'run');
    for (let i = 0; i < 60; i++) stepPlayer(p, press(BTN.fire, walk), w, 'fight', DT, i);
    ok(p.act === 'windup' && p.charge === 1, 'wound up'); near(p.vz, MOVE.windup, 1e-6, 'crawl');
    stepPlayer(p, press(BTN.fire | BTN.roll, walk), w, 'fight'); ok(p.act === 'windup', 'no roll with the arm back');
    stepPlayer(p, press(BTN.fire | BTN.cancel, walk), w, 'fight'); ok(p.act !== 'windup' && p.ammo.length === 1, 'cancelled');
    for (let i = 0; i < 80; i++) stepPlayer(p, press(BTN.fire | BTN.cancel, walk), w, 'fight');
    ok(p.act === 'free', 'does not start again by itself');
    stepPlayer(p, press(BTN.cancel), w, 'fight');                                   // still aiming with the right button
    let threw = 0, planted = 0, t = 0;
    for (; t < 60; t++) { stepPlayer(p, press(BTN.cancel | (t < 30 ? BTN.fire : 0), walk), w, 'fight'); threw += p.did & DID.throw ? 1 : 0; if (p.act === 'follow') planted = Math.max(planted, Math.hypot(p.vx, p.vz)); }
    ok(threw === 1 && p.ammo.length === 0, 'one throw, one ball'); near(planted, 0, 1e-9, 'feet planted');
    stepPlayer(p, press(BTN.fire), w, 'fight'); ok(p.did & DID.empty, 'empty hands say so');
    stepPlayer(p, press(BTN.fire), w, 'fight'); ok(!(p.did & DID.empty), 'once');
    const q = solo(); for (let i = 0; i < 60; i++) { stepPlayer(q, press(i < 40 ? BTN.fire : 0), w, 'prep'); ok(q.act === 'free' && !q.did, 'no throwing in prep'); }
    const tap = solo(); let n = 0; for (let i = 0; i < 60; i++) { stepPlayer(tap, press(i < 1 ? BTN.fire : 0), w, 'fight'); if (tap.did & DID.throw) n = i; }
    near(n, (THROW.minWind + THROW.release) * TICK, 1.01, 'a tap throws at once');
  },
  'dodge roll': () => {
    const w = makeWorld(FLAT, []), p = solo();
    stepPlayer(p, press(BTN.roll, { mx: 1 }), w, 'fight');
    ok(p.act === 'roll', 'rolls on the very tick'); let i = 1, low = 9;
    const x0 = p.x;
    for (; p.act !== 'free' && i < 100; i++) { stepPlayer(p, press(BTN.roll, { mz: 1 }), w, 'fight'); low = Math.min(low, bodyHeight(p)); }
    ok(p.x < -4 && Math.abs(p.z + 20) < 0.5, `goes right and stays committed: ${p.x}, ${p.z}`);
    near(low, MOVE.rollHeight, 1e-9, 'low'); near(i / TICK, ROLL.time + ROLL.recover, 0.035, 'length');
    for (; i < 200; i++) { stepPlayer(p, press(BTN.roll), w, 'fight'); ok(p.act !== 'roll', 'holding the key is one roll'); }
    // Pressed a little early, it still happens; pressed far too early, it does not.
    for (const [early, want] of [[0.15, true], [0.4, false]]) {
      const r = solo(); let rolls = 0;
      for (let k = 0; k < 160; k++) { const at = k === 0 || (k >= (ROLL.cooldown - early) * TICK && k < (ROLL.cooldown - early) * TICK + 1); stepPlayer(r, press(at ? BTN.roll : 0), w, 'fight'); if (r.did & DID.roll) rolls++; }
      ok(rolls === (want ? 2 : 1), `press ${early} s early: ${rolls} rolls`);
    }
    return `${Math.abs(x0 - p.x).toFixed(1)} m sideways`;
  },
  'packing': () => {
    const w = makeWorld(FLAT, []);
    for (const [sec, n] of [[0.2, 0], [0.4, 1], [1, 1], [2.3, 1], [2.65, 2]]) {
      const p = solo({ ammo: [] });
      for (let i = 0; i < sec * TICK; i++) { stepPlayer(p, press(BTN.pack, { mz: 1 }), w, 'prep'); ok(p.act === 'pack' && p.vz === 0, 'kneels'); }
      stepPlayer(p, press(0), w, 'prep'); ok(p.ammo.length === n, `${sec} s of packing gives ${p.ammo.length}`);
    }
    const p = solo({ ammo: [] }); for (let i = 0; i < 20 * TICK; i++) stepPlayer(p, press(BTN.pack), w, 'prep');
    ok(p.ammo.length === PACK.carry && p.ammo.every(q => q === 1) && p.act === 'free', 'five ice balls and no more');
  },
  'sprint runs out and comes back': () => {
    const w = makeWorld(FLAT, []), p = solo({ z: -24 }); let fast = 0, i = 0;
    for (; i < 12 * TICK; i++) { stepPlayer(p, press(BTN.sprint, { mz: 1 }), w, 'whiteout'); p.z = -20; if (Math.hypot(p.vx, p.vz) > MOVE.run + 0.1) fast++; }
    ok(fast / TICK > MOVE.stamina && fast / TICK < 10, `sprinted ${fast / TICK} of 12 s`);
  },
  'snow walls': () => {
    const w = makeWorld(FLAT, []), p = solo({ z: -10 });
    ok(wallSpot(p, w).ok, 'free ground'); ok(!wallSpot({ ...p, z: -1.8 }, w).ok, 'not on the line'); ok(!wallSpot({ ...p, x: 16.5, yaw: Math.PI / 2 }, w).ok, 'not through the fence');
    let up = 0; for (let i = 0; i < 4 * TICK; i++) { stepPlayer(p, press(BTN.build), w, 'prep'); if (p.did & DID.wall) up = i; }
    near(up / TICK, WALL.build, 0.04, 'time to build'); ok(p.builds === 0, 'one each');
    const wall = { id: 9, slot: 0, team: 0, ...wallSpot(solo({ z: -10 }), w), hp: 4 };
    w.setWalls([wall]);
    ok(!wallSpot(solo({ z: -10 }), w).ok, 'not where one stands');
    const hit = w.sweep(0, 0.6, -5, 0, 0.6, -15, 0.06); ok(hit && hit.kind === 'wall' && hit.id === 9, `a ball finds the wall: ${JSON.stringify(hit)}`);
    const turned = { ...wall, ry: Math.PI / 2 }; w.setWalls([turned]);
    ok(w.sweep(-3, 0.6, turned.z + 0.8, 3, 0.6, turned.z + 0.8, 0.02), 'width runs along local X');
    // Through the sim: shoves whoever stands there, takes damage, falls.
    const sim = createSim({ seed: 1, levelId: 'maple-court' });
    while (sim.state.phase !== 'prep') sim.step();
    const a = sim.state.players[0], b = sim.state.players[1]; Object.assign(a, { x: 0, z: -9 }); sim.drain();
    let made = null;
    for (let i = 0; i < 130 && !made; i++) { Object.assign(b, { x: 0.3, z: -7.95 }); sim.setInput(0, { btn: BTN.build, yaw: 0 }); sim.step(); made = sim.drain().find(e => e.type === 'wallUp'); }
    ok(made, 'wall built in a match'); ok(Math.abs(b.z - made.wall.z) >= WALL.thick / 2 + MOVE.radius - 0.02, `bystander moved: ${b.z}`);
  },
  'the throw goes where the crosshair points': () => {
    let worst = 0, note = [];
    for (const view of [VIEW.right, VIEW.left, VIEW.first]) for (const sec of [PACK.packed, PACK.ice]) for (const d of [5, 8, 12, 16]) for (const pitch of [0, -0.06, 0.05]) {
      const q = ballFromPack(sec), p = solo({ view, pitch, q, charge: 1, act: 'release', yaw: 0.7 }), a = aimThrow(p), v = throwSpeed(q, 1), r = aimRay(p);
      const ball = makeBall({ id: 1, owner: 0, team: 0, tick: 0, x: a.x, y: a.y, z: a.z, vx: a.dx * v, vy: a.dy * v, vz: a.dz * v, q, seed: 1 });
      let px = ball.x, py = ball.y, pz = ball.z;
      const along = (x, z) => (x - r.x) * Math.sin(0.7) + (z - r.z) * Math.cos(0.7);
      for (let i = 1; i < 200 && along(ball.x, ball.z) < d; i++) { px = ball.x; py = ball.y; pz = ball.z; flyBall(ball, FLAT, i, 0); }
      const f = (d - along(px, pz)) / (along(ball.x, ball.z) - along(px, pz)), k = d / Math.cos(pitch);
      const side = Math.hypot(px + (ball.x - px) * f - r.x - r.dx * k, pz + (ball.z - pz) * f - r.z - r.dz * k), up = py + (ball.y - py) * f - r.y - r.dy * k;
      if (process.argv.includes('--arc')) console.log(view, sec, d, pitch, side.toFixed(2), up.toFixed(2));
      if (d <= 12) worst = Math.max(worst, Math.hypot(side, up));
      if (view === 0 && pitch === 0) note.push(`${d}m ${up.toFixed(2)}`);
      ok(process.argv.includes('--arc') || d > 12 || (side < 0.25 && Math.abs(up) < 0.27), `view ${view}, ${d} m: ${side.toFixed(2)} aside, ${up.toFixed(2)} up`);
    }
    return `within ${worst.toFixed(2)} m to 12 m; height off the line: ${note.join(', ')}`;
  },
  'lookFor undoes aimThrow': () => {
    const R = rng(3);
    for (let i = 0; i < 500; i++) {
      const p = solo({ view: i % 3, x: R() * 9, y: R(), z: R() * 9 }), q = R(), c = R(), yaw = R() * 6 - 3, pitch = R() * 1.4 - 0.6;
      const l = lookFor(p, yaw, pitch, q, c), a = aimThrow({ ...p, act: 'release', yaw: l.yaw, pitch: l.pitch }, q, c);
      near(Math.cos(a.yaw - yaw), 1, 1e-6, 'yaw'); near(a.pitch, pitch, 1e-3, 'pitch');
    }
  },
  'aimed throws hit, and land by the numbers': () => {
    const sim = arena(), a = sim.state.players[0], b = sim.state.players[8], clear = findLane(sim.world);
    let hits = 0, tries = 0; const parts = {};
    for (const aimY of [0.25, 0.9, 1.6]) for (let k = 0; k < 6; k++) {
      sim.state.phase = 'fight'; sim.state.phaseEnd = sim.state.tick + 4000; sim.state.balls = [];
      for (const p of sim.state.players) { p.alive = true; p.act = 'free'; p.lock = 0; if (p !== a && p !== b) p.x = p.x > 0 ? 16 : -16; }
      Object.assign(a, { x: clear.x, z: -clear.d, y: sim.world.ground(clear.x, -clear.d), ammo: [0.5 + k * 0.1] }); Object.assign(b, { x: clear.x, z: clear.d, y: sim.world.ground(clear.x, clear.d) });
      const from = aimThrow({ ...a, act: 'windup' }, a.ammo[0], 1), s = solveAim(from, { x: b.x, y: b.y + aimY, z: b.z }, { x: 0, y: 0, z: 0 }, a.ammo[0], 1, sim.level, sim.state.tick + 57);
      ok(s, 'the target is in reach'); const look = lookFor(a, s.yaw, s.pitch, a.ammo[0], 1); tries++;
      let hit = null;
      for (let i = 0; i < 160 && !hit; i++) { sim.setInput(0, { yaw: look.yaw, pitch: look.pitch, btn: i < 50 ? BTN.fire : 0 }); sim.step(); for (const e of sim.drain()) if (e.type === 'hit') hit = e; }
      if (hit) { hits++; parts[aimY] = (parts[aimY] || new Set()).add(hit.part); near(hit.dist, clear.d * 2, 1, 'distance'); }
    }
    ok(hits >= tries - 1, `${hits} of ${tries} aimed throws hit`);
    ok(parts[0.25].has('legs') && parts[0.9].has('body') && parts[1.6].has('head'), 'legs, body and head');
    return `${hits}/${tries}`;
  },
  'a hand inside cover does not put the ball there': () => {
    let n = 0, blocked = 0;
    for (const id in LEVELS) {
      const sim = arena(id), p = sim.state.players[0], R = rng(9);
      for (const c of sim.level.colliders) for (let k = 0; k < 12; k++) {
        const ang = R() * 6.283, reach = c.t === 'cyl' ? c.r : Math.hypot(c.hx, c.hz);
        p.x = c.x + Math.sin(ang) * (reach + 1.2); p.z = -Math.abs(c.z + Math.cos(ang) * (reach + 1.2)); p.y = sim.world.ground(p.x, p.z);
        if (Math.abs(p.x) > 16 || p.z < -24 || p.z > -0.5) continue;
        for (let i = 0; i < 40; i++) sim.world.move(p, MOVE.radius, MOVE.height, -Math.sin(ang) * 0.05, -Math.cos(ang) * 0.05);
        if (p.z > -0.4) continue;
        sim.state.balls = []; sim.state.phase = 'fight'; sim.state.phaseEnd = sim.state.tick + 4000;
        sim.state.players.forEach((o, i) => { o.alive = true; if (i) o.x = o.x > 0 ? 16 : -16; });
        Object.assign(p, { act: 'release', actT: 1, q: 0.5, ammo: [0.5], charge: 1, vx: 0, vz: 0 });
        sim.setInput(0, { yaw: ang + Math.PI + R() - 0.5, pitch: 0, btn: R() < 0.5 ? BTN.left : 0 }); sim.step();
        const ev = sim.drain().find(e => e.type === 'throw'); ok(ev, 'threw');
        const b = ev.ball, a = aimThrow(p), moved = Math.hypot(b.x - a.x, b.z - a.z); n++; if (moved > 0.01) blocked++;
        const back = sim.world.sweep(p.x, b.y, p.z, b.x, b.y, b.z, b.radius); ok(!back || back.t > 0.96 || Math.hypot(b.x - p.x, b.z - p.z) < 0.03, `${id}/${c.id}: ball starts behind ${JSON.stringify(back)}`);
      }
    }
    return `${n} throws, ${blocked} from a shortened arm`;
  },
  'a swept hit misses nothing': () => {
    // Rolling and running players against fast balls, compared with the same throw cut into 200 slices.
    const sim = arena(), R = rng(11), a = sim.state.players[0], b = sim.state.players[8]; let agree = 0, hits = 0, odd = 0;
    for (let k = 0; k < 3000; k++) {
      sim.state.phase = 'whiteout'; sim.state.phaseEnd = sim.state.tick + 3500; sim.state.balls = [];
      sim.state.players.forEach((p, i) => { p.alive = true; p.act = 'free'; p.actT = 0; if (i !== 8) p.x = p.x > 0 ? 16 : -16; });
      const g = sim.world.ground(0, 16); const act = ['free', 'roll', 'pack'][k % 3];
      Object.assign(b, { x: 0, z: 17, y: g, vx: 0, vz: 0, act, actT: act === 'roll' ? 0.2 : 0.1, rollX: R() < 0.5 ? 1 : -1, rollZ: 0, crouch: 0, lock: 0 });
      sim.setInput(8, { mx: 0, mz: 0, yaw: Math.PI, btn: act === 'pack' ? BTN.pack : 0 });
      const yaw = R() * 6.28, up = (R() - 0.5) * 6, v = 28, d = 0.2 + R() * 0.5;
      const ball = makeBall({ id: 1e6 + k, owner: 0, team: 0, tick: sim.state.tick, x: b.x - Math.sin(yaw) * d + (R() - 0.5) * 0.9, y: g + R() * 2, z: b.z - Math.cos(yaw) * d + (R() - 0.5) * 0.9, vx: Math.sin(yaw) * v, vy: up, vz: Math.cos(yaw) * v, q: 0.7, seed: 1 });
      ball.ox = ball.x; ball.oz = ball.z; ball.near = 0;
      const from = { x: b.x, y: b.y, z: b.z }, start = { ...ball }; sim.state.balls.push(ball); sim.step();
      const hit = sim.drain().some(e => e.type === 'hit');
      if (sim.world.sweep(start.x, start.y, start.z, ball.x, ball.y, ball.z, ball.radius)) continue;    // snow got in the way
      const h = bodyHeight({ ...b, act, actT: (act === 'roll' ? 0.2 : 0.1) + DT });
      const lo = MOVE.hitRadius, hi = Math.max(lo, h - lo), to = b;
      let best = 9;
      for (let i = 0; i <= 200; i++) {
        const t = i / 200, x = start.x + (ball.x - start.x) * t - from.x - (to.x - from.x) * t, y = start.y + (ball.y - start.y) * t - from.y - (to.y - from.y) * t, z = start.z + (ball.z - start.z) * t - from.z - (to.z - from.z) * t;
        const cy = Math.min(hi, Math.max(lo, y)); best = Math.min(best, Math.hypot(x, y - cy, z) - MOVE.hitRadius - ball.radius);
      }
      if (Math.abs(best) < 0.004) continue;                                           // too close to call by slices
      if (hit) hits++;
      if ((best < 0) === hit) agree++; else { odd++; }
    }
    ok(odd === 0 && hits > 300, `${odd} disagreements, ${hits} hits`);
    return `${agree} throws agree, ${hits} hits`;
  },
  'two last players falling together is a draw, and the round is played again': () => {
    const sim = arena(), s = sim.state; s.players.forEach((p, i) => { if (i % 8) { p.alive = false; p.act = 'out'; } });
    for (const [from, to] of [[0, 8], [8, 0]]) {
      const t = s.players[to]; const b = makeBall({ id: 5000 + from, owner: from, team: from ? 1 : 0, tick: s.tick, x: t.x, y: t.y + 1, z: t.z - 0.5, vx: 0, vy: 0, vz: 20, q: 0.6, seed: 1 }); b.ox = b.oz = b.near = 0; s.balls.push(b);
    }
    sim.step(); const e = sim.drain(), won = e.find(x => x.type === 'roundWon');
    ok(won && won.team === -1 && s.score.join() === '0,0' && s.phase === 'roundEnd', 'draw');
    while (s.phase === 'roundEnd') sim.step();
    ok(s.phase === 'prep' && s.round === 1 && s.players.every(p => p.alive), 'again');
  },
  'bad saved matches are refused': () => {
    const good = createSim({ seed: 1 }).serialize(); createSim.from(good); createSim.from(JSON.stringify(good));
    for (const bad of [{}, null, { state: {} }, { state: { ...good.state, players: [] } }, { state: { ...good.state, levelId: '__proto__' } },
      { state: { ...good.state, players: good.state.players.map((p, i) => (i === 3 ? { ...p, vx: null } : p)) } }, { state: { ...good.state, balls: [{}] } }, { state: { ...good.state, phaseEnd: 1e9 } }]) {
      let threw = false; try { createSim.from(bad); } catch { threw = true; } ok(threw, 'accepted ' + JSON.stringify(bad)?.slice(0, 40));
    }
  },
  'levels': () => {
    const notes = [];
    for (const id in LEVELS) {
      const L = LEVELS[id], w = makeWorld(L, []), hw = L.size.w / 2, hl = L.size.l / 2;
      ok(L.id === id && L.name && L.spawns.length === 2 && L.bench.length === 2, `${id}: fields`);
      for (const t of [0, 1]) {
        ok(L.spawns[t].length === 8, `${id}: 8 spawns`);
        L.spawns[t].forEach((s, i) => {
          ok(Math.abs(s.x) < hw - MOVE.radius && Math.abs(s.z) < hl - MOVE.radius && s.z * TEAMS[t].side > 5, `${id}: spawn ${t}/${i} at ${s.x}, ${s.z}`);
          const p = { x: s.x, y: w.ground(s.x, s.z), z: s.z }; w.move(p, MOVE.radius, MOVE.height, 0, 0);
          near(Math.hypot(p.x - s.x, p.z - s.z), 0, 0.01, `${id}: spawn ${t}/${i} is inside something, pushed`);
          L.spawns[t].forEach((o, j) => ok(i === j || Math.hypot(o.x - s.x, o.z - s.z) > 0.8, `${id}: spawns ${i} and ${j} share a spot`));
        });
      }
      // Can everybody walk from every spawn to everywhere open? Flood the floor in 25 cm steps with the real mover.
      const step = 0.25, seen = new Set(), key = (i, j) => i * 1000 + j, todo = [];
      const start = L.spawns[0][0]; todo.push([Math.round(start.x / step), Math.round(start.z / step)]); seen.add(key(todo[0][0], todo[0][1]));
      while (todo.length) {
        const [i, j] = todo.pop();
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj; if (seen.has(key(a, b)) || Math.abs(a * step) > hw - 0.4 || Math.abs(b * step) > hl - 0.4) continue;
          const p = { x: i * step, y: w.ground(i * step, j * step), z: j * step }; w.move(p, MOVE.radius, MOVE.height, di * step, dj * step);
          if (Math.hypot(p.x - a * step, p.z - b * step) < 0.06) { seen.add(key(a, b)); todo.push([a, b]); }
        }
      }
      for (const t of [0, 1]) L.spawns[t].forEach((s, i) => ok([0, 1, -1].some(a => [0, 1, -1].some(b => seen.has(key(Math.round(s.x / step) + a, Math.round(s.z / step) + b)))), `${id}: spawn ${t}/${i} is walled in`));
      // Pockets: open floor nobody can reach is fine, floor you can reach but not leave would show up as a stuck runner below.
      const R = rng(4); let stuck = 0, runs = 0;
      const cells = [...seen];
      for (let k = 0; k < 400; k++) {
        const c = cells[Math.floor(R() * cells.length)], j0 = ((c % 1000) + 1500) % 1000 - 500, i0 = Math.round((c - j0) / 1000);
        const p = { x: i0 * step, y: w.ground(i0 * step, j0 * step), z: j0 * step }; let far = 0;
        for (let dir = 0; dir < 8; dir++) { const q = { ...p }; for (let n = 0; n < 30; n++) w.move(q, MOVE.radius, MOVE.height, Math.sin(dir * 0.785) * 0.09, Math.cos(dir * 0.785) * 0.09); far = Math.max(far, Math.hypot(q.x - p.x, q.z - p.z)); }
        runs++; if (far < 1) stuck++;
      }
      ok(!stuck, `${id}: ${stuck} of ${runs} spots cannot be left`);
      // Nobody is hit at their spawn by a flat throw from the other half.
      let open = 0; const seenBy = [];
      for (const t of [0, 1]) for (const s of L.spawns[t]) {
        let lines = 0; const y = w.ground(s.x, s.z) + 1.1;
        for (let x = -hw + 1; x < hw; x += 1) for (const d of [1, 4, 7]) { const z = -TEAMS[t].side * d; if (!w.sweep(x, w.ground(x, z) + 1.6, z, s.x, y, s.z, 0.06)) lines++; }
        if (lines > 3) { open++; seenBy.push(`${t}:${s.x},${s.z} (${lines})`); }
      }
      const walk = seen.size * step * step / (L.size.w * L.size.l);
      notes.push(`\n     ${id}: ${L.colliders.length} colliders, ${(walk * 100).toFixed(0)}% walkable, spawns in open view: ${open}${open ? ' ' + seenBy.join(' ') : ''}`);
    }
    return notes.join('');
  },
};

// A straight open lane across the middle of a level, for throwing tests.
function findLane(w) {
  for (const d of [8, 7, 6, 5]) for (let x = 0; x < 15; x += 0.5) for (const s of [1, -1]) {
    let clear = true;
    for (const y of [0.3, 0.9, 1.7]) for (const o of [-0.5, 0, 0.5]) if (w.sweep(x * s + o, w.ground(x * s, -d) + y, -d, x * s + o, w.ground(x * s, d) + y, d, 0.1)) clear = false;
    if (clear) return { x: x * s, d };
  }
  return fail('no open lane in the test level');
}

function speed() {
  const sim = createSim({ seed: 99, levelId: Object.keys(LEVELS)[0] }), crowd = makeCrowd(99);
  while (sim.state.phase !== 'fight') { crowd(sim); sim.step(); sim.drain(); }
  let n = 0, spent = 0, worst = 0, balls = 0;
  while (n < 20000) { crowd(sim); const t = performance.now(); sim.step(); const d = performance.now() - t; spent += d; if (n > 2000) worst = Math.max(worst, d); balls += sim.state.balls.length; n++; sim.drain(); }
  const t = performance.now(); for (let i = 0; i < 200; i++) sim.serialize();
  return `${(spent / n * 1000).toFixed(0)} us a tick (${(16667 / (spent / n * 1000)).toFixed(0)}x real time), worst ${worst.toFixed(2)} ms, save ${((performance.now() - t) / 200).toFixed(2)} ms / ${(JSON.stringify(sim.serialize()).length / 1024).toFixed(1)} KB`;
}

// ------------------------------------------------------------------------------------------------------------ running

if (!isMainThread) {
  for (const seed of workerData.seeds) {
    try { const r = playMatch(seed); r.tally.levels = [...r.tally.levels]; parentPort.postMessage({ seed, ...r }); }
    catch (e) { parentPort.postMessage({ seed, error: e.stack.split('\n').slice(0, 4).join('\n') }); }
  }
} else {
  const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i < 0 ? d : Number(process.argv[i + 1]); };
  let bad = 0;
  if (process.argv.includes('--one')) { console.log(playMatch(arg('one', 1))); process.exit(0); }
  for (const [name, run] of Object.entries(tests)) {
    try { const note = run(); console.log(`ok   ${name}${note ? ': ' + note : ''}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${e.stack.split('\n').slice(0, 3).join('\n     ')}`); }
  }
  console.log(`ok   speed: ${speed()}`);
  if (!process.argv.includes('--unit')) {
    const n = arg('matches', 300), base = arg('seed', 1) * 1000, cores = Math.max(1, Math.min(4, os.cpus().length - 2));
    const lots = Array.from({ length: cores }, () => []); for (let i = 0; i < n; i++) lots[i % cores].push(base + i);
    const sum = { played: 0, ticks: 0, compared: 0, restores: 0 }, all = {};
    await Promise.all(lots.filter(l => l.length).map(seeds => new Promise((done, no) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { seeds } });
      w.on('message', r => {
        if (r.error) { bad++; console.log(`FAIL match ${r.seed}: ${r.error}`); return; }
        sum.played++; sum.ticks += r.ticks; sum.compared += r.compared; sum.restores += r.restores;
        const add = (o, t) => { for (const k in t) { if (k === 'longest') o[k] = Math.max(o[k] || 0, t[k]); else if (Array.isArray(t[k]) && k === 'levels') for (const l of t[k]) (o[k] ??= {})[l] = (o[k][l] || 0) + 1; else if (typeof t[k] === 'object') add(o[k] ??= {}, t[k]); else o[k] = (o[k] || 0) + t[k]; } };
        add(all, r.tally);
      });
      w.on('error', no); w.on('exit', done);
    })));
    console.log(`${bad ? 'FAIL' : 'ok  '} ${sum.played} of ${n} matches, ${(sum.ticks / TICK / 3600).toFixed(1)} h of play, ${sum.restores} save/restores bit-identical, ${sum.compared} predicted steps bit-identical`);
    console.log(JSON.stringify(all));
  }
  process.exit(bad ? 1 : 0);
}
