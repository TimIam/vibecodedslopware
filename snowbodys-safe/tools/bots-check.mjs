// Lets sixteen bots play whole matches on every level and measures whether that is a game worth playing.
//   node tools/bots-check.mjs                      300 matches a level (uses several cores)
//   node tools/bots-check.mjs --matches 20         fewer        --level black-ice    one level      --seed 5    others
//   node tools/bots-check.mjs --unit               only the small tests                             --cores 4
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { createSim, BTN } from '../js/shared/sim.js';
import { createBots } from '../js/shared/bots.js';
import { TICK, MATCH, MOVE, TEAMS } from '../js/shared/tune.js';
import { gradeOf } from '../js/shared/physics.js';
import { LEVELS } from '../js/shared/levels/index.js';

const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i < 0 ? d : isNaN(process.argv[i + 1]) ? process.argv[i + 1] : Number(process.argv[i + 1]); };
const live = s => s.phase === 'fight' || s.phase === 'whiteout';
const bin = d => (d < 6 ? '0-6' : d < 10 ? '6-10' : d < 14 ? '10-14' : d < 18 ? '14-18' : d < 24 ? '18-24' : '24+');

function newTally() {
  return { matches: 0, ticks: 0, rounds: [], sides: [0, 0, 0], matchSides: [0, 0], throws: 0, hits: 0, friendly: 0, burst: 0, near: 0, rolls: 0, walls: 0, saves: 0, packed: 0, emotes: 0,
    outGrade: {}, outRange: {}, throwGrade: {}, thrownBy: {}, hitBy: {}, outsOf: {}, outAct: {}, kinds: {}, stuck: 0, line: 0, still: 0, liveTicks: 0, bodyTicks: 0, cover: 0, thinkMs: 0, worst: 0, slow: 0, empty: 0, last: [0, 0, 0], inFight: 0 };
}

export function playMatch(levelId, seed, t = newTally()) {
  const sim = createSim({ seed, levelId, roster: [] }), bots = createBots(sim, seed), s = sim.state, ps = s.players;
  let from = 0, wasZ = [];
  const mark = ps.map(() => ({ x: 0, z: 0, n: 0, want: 0 })), balls = new Map();
  sim.drain();
  for (let guard = 0; s.matchNo === 1; guard++) {
    if (guard > 3e5) throw new Error(`${levelId}/${seed}: the match never ended`);
    const t0 = performance.now();
    bots.think();
    const ms = performance.now() - t0;
    t.thinkMs += ms; if (ms > 2) t.slow++; if (ms > t.worst && s.tick > 900) t.worst = ms;
    for (const p of ps) { const i = sim.getInput(p.slot); for (const k of ['mx', 'mz', 'yaw', 'pitch']) if (!Number.isFinite(i[k])) throw new Error(`${k} ${i[k]}`); }
    sim.step(); t.ticks++;
    for (const e of sim.drain()) {
      switch (e.type) {
        case 'phase': if (e.phase === 'fight') from = e.tick; if (e.phase === 'matchEnd') { t.matches++; } break;
        case 'roundWon': {
          const sec = (e.tick - from) / TICK, out = sec >= MATCH.fight + MATCH.whiteout - 0.05;
          t.rounds.push([Math.round(sec * 10) / 10, out ? 1 : 0, e.team, ps.filter(p => p.alive).length]);
          t.sides[e.team < 0 ? 2 : e.team]++; break;
        }
        case 'matchWon': t.matchSides[e.team]++; t.saves += ps.reduce((a, p) => a + p.saves, 0); break;
        case 'throw': { t.throws++; const g = gradeOf(e.ball.q); t.throwGrade[g] = (t.throwGrade[g] || 0) + 1; const k = bots.kinds[e.slot]; t.thrownBy[k] = (t.thrownBy[k] || 0) + 1; break; }
        case 'hit': {
          t.hits++; const g = gradeOf(e.q), b = bin(e.dist), k = bots.kinds[e.by], v = bots.kinds[e.slot];
          t.outGrade[g] = (t.outGrade[g] || 0) + 1; t.outRange[b] = (t.outRange[b] || 0) + 1; t.hitBy[k] = (t.hitBy[k] || 0) + 1; t.outsOf[v] = (t.outsOf[v] || 0) + 1;
          t.outAct[mark[e.slot].act] = (t.outAct[mark[e.slot].act] || 0) + 1; break;
        }
        case 'friendly': t.friendly++; break;
        case 'burst': t.burst++; break;
        case 'near': t.near++; break;
        case 'roll': t.rolls++; break;
        case 'wallUp': t.walls++; break;
        case 'packed': t.packed++; break;
        case 'emote': t.emotes++; break;
        case 'empty': t.empty++; break;
        case 'splat': if (live(s)) t.kinds[e.kind] = (t.kinds[e.kind] || 0) + 1; break;
      }
    }
    for (const p of ps) {
      const m = mark[p.slot], i = sim.getInput(p.slot);
      m.act = p.act;
      if (!p.alive) { m.n = 0; continue; }
      if (live(s)) { t.bodyTicks++; if (s.phase === 'fight' && Math.abs(p.z) < MOVE.radius + 0.06) t.line++; if (p.crouch || p.act === 'pack') t.cover++; }
      // Stuck: two seconds of wanting to walk, hands free, and still on the same spot.
      const want = p.act === 'free' && Math.hypot(i.mx, i.mz) > 0.6;
      if (!m.n) { m.x = p.x; m.z = p.z; m.want = 0; m.far = 0; }
      m.n++; if (want) m.want++;
      m.far = Math.max(m.far, Math.hypot(p.x - m.x, p.z - m.z));
      if (m.n >= 120) { if (m.want > 110 && m.far < 0.5) { t.stuck++; if (process.argv.includes('--where')) console.log('stuck', levelId, seed, s.tick, s.phase, bots.kinds[p.slot], p.x.toFixed(2), p.z.toFixed(2), bots.minds[p.slot].mode); } m.n = 0; }
    }
    if (live(s)) t.liveTicks++;
  }
  for (const k in bots.stats) t['s_' + k] = (t['s_' + k] || 0) + bots.stats[k];
  return t;
}

const add = (o, t) => { for (const k in t) { const v = t[k]; if (k === 'worst') o[k] = Math.max(o[k] || 0, v); else if (k === 'rounds') o[k].push(...v); else if (Array.isArray(v)) v.forEach((x, i) => { o[k][i] = (o[k][i] || 0) + x; }); else if (typeof v === 'object') add(o[k] ??= {}, v); else o[k] = (o[k] || 0) + v; } return o; };
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
const share = o => { const n = Object.values(o).reduce((a, b) => a + b, 0); return Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / n).toFixed(0)}`).join(', '); };

function report(id, t) {
  const len = t.rounds.map(r => r[0]).sort((a, b) => a - b), q = f => len[Math.min(len.length - 1, Math.floor(f * len.length))], out = t.rounds.filter(r => r[1]).length, n = t.sides[0] + t.sides[1];
  const side = t.sides[0] / n, wide = 1.96 * Math.sqrt(0.25 / n), hit = t.hits / t.throws, med = q(0.5), bad = [];
  if (med < 45 || med > 75) bad.push('median length'); if (out / len.length > 0.08) bad.push('time-outs'); if (Math.abs(side - 0.5) > 0.05) bad.push('unfair'); if (hit < 0.06 || hit > 0.12) bad.push('hits per throw');
  if (t.stuck / t.matches > 0.2) bad.push('stuck');
  console.log(`\n${bad.length ? 'LOOK' : 'ok  '} ${id}: ${t.matches} matches, ${len.length} rounds${bad.length ? '   <- ' + bad.join(', ') : ''}`);
  console.log(`     fighting: median ${med} s (10% ${q(0.1)}, 25% ${q(0.25)}, 75% ${q(0.75)}, 90% ${q(0.9)}), time-outs ${pct(out, len.length)}, decided before the whiteout ${pct(len.filter(x => x < MATCH.fight).length, len.length)}, left standing ${(t.rounds.reduce((a, r) => a + r[3], 0) / len.length).toFixed(1)}`);
  console.log(`     Ember wins ${(side * 100).toFixed(1)}% of rounds (+-${(wide * 100).toFixed(1)}), ${pct(t.matchSides[0], t.matches)} of matches, draws ${t.sides[2]}`);
  console.log(`     ${pct(t.hits, t.throws)} of throws hit; a round has ${(t.throws / len.length).toFixed(0)} throws, ${(t.hits / len.length).toFixed(1)} outs, ${(t.near / len.length).toFixed(1)} near misses, ${(t.rolls / len.length).toFixed(1)} rolls, ${(t.walls / len.length).toFixed(1)} walls that stop ${(t.saves / len.length).toFixed(1)}, ${pct(t.friendly, t.throws)} hit a friend, ${pct(t.burst, t.throws)} burst`);
  console.log(`     outs by grade: ${share(t.outGrade)} (thrown: ${share(t.throwGrade)}); by metres: ${share(t.outRange)}; while: ${share(t.outAct)}`);
  console.log(`     hit rate: ${Object.keys(t.thrownBy).sort().map(k => `${k} ${pct(t.hitBy[k] || 0, t.thrownBy[k])}`).join(', ')}; outs: ${share(t.outsOf)}`);
  console.log(`     low ${pct(t.cover, t.bodyTicks)} of the time; stuck ${t.stuck} times in ${(t.ticks / TICK / 3600).toFixed(1)} h; leaning on the line ${pct(t.line, t.bodyTicks)}; empty-handed clicks ${t.empty}; think ${(t.thinkMs / t.ticks * 1000).toFixed(0)} us a tick, ${pct(t.slow, t.ticks)} over 2 ms; ${Object.keys(t).filter(k => k.startsWith('s_')).map(k => k.slice(2) + ' ' + (t[k] / t.matches).toFixed(1)).join(', ')} a match`);
  return { bad, side: side * 100, med, hit: hit * 100, out: 100 * out / len.length };
}

// ------------------------------------------------------------------------------------------------------- small tests

const ok = (c, msg) => { if (!c) throw new Error(msg); };

// A bot at the wheel of somebody the game takes for a person: a second set of minds that only sees that seat as its own.
function standIn(sim, slot, skill, seed) {
  const state = new Proxy(sim.state, { get: (o, k) => (k === 'players' ? people : o[k]) });
  const people = sim.state.players.map(p => new Proxy(p, { get: (o, k) => (k === 'bot' ? o.slot === slot : k === 'skill' ? skill : o[k]) }));
  return createBots({ state, get world() { return sim.world; }, get level() { return sim.level; }, setInput: (s, i) => { if (s === slot) sim.setInput(s, i); } }, seed);
}

const tests = {
  'same seed, same match': () => {
    const end = () => { const sim = createSim({ seed: 11, levelId: 'maple-court' }), b = createBots(sim, 11); for (let i = 0; i < 9000; i++) { b.think(); sim.step(); } return JSON.stringify(sim.serialize()); };
    ok(end() === end(), 'two runs differ');
  },
  'a new host takes over mid-match': () => {
    for (const at of [200, 1300, 2500, 5000, 7000]) {
      let sim = createSim({ seed: 12, levelId: 'frostmarket' }), b = createBots(sim, 12);
      for (let i = 0; i < at; i++) { b.think(); sim.step(); }
      sim = createSim.from(sim.serialize()); b = createBots(sim, 12);
      let throws = 0; for (let i = 0; i < 6000; i++) { b.think(); sim.step(); for (const e of sim.drain()) if (e.type === 'throw') throws++; }
      ok(throws > 40, `only ${throws} throws after taking over at ${at}`);
    }
  },
  'people come and go': () => {
    const sim = createSim({ seed: 13, roster: [{ name: 'A' }, { name: 'B' }] }), b = createBots(sim, 13);
    for (let i = 0; i < 20000; i++) {
      if (i % 700 === 350) sim.join({ name: 'P' + i }); if (i % 900 === 899) { const p = sim.state.players.find(q => !q.bot); if (p) sim.leave(p.slot); }
      const mine = sim.state.players.filter(p => !p.bot).map(p => [p.slot, JSON.stringify(sim.getInput(p.slot))]);
      b.think(); for (const [k, was] of mine) ok(JSON.stringify(sim.getInput(k)) === was, 'a bot pressed a person\'s keys');
      sim.step(); sim.drain();
    }
  },
  'nobody is followed through a wall': () => {
    // An enemy walks to and fro behind a tall hedge. A bot that has not seen him must not turn with him.
    const sim = createSim({ seed: 14, levelId: 'maple-court' }), b = createBots(sim, 14), s = sim.state;
    while (s.phase !== 'fight') { b.think(); sim.step(); }
    for (const p of s.players) if (p.slot !== 0 && p.slot !== 8) { p.alive = false; p.act = 'out'; }
    const e = s.players[8], me = s.players[0]; let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < 2400; i++) {
      e.x = -12 + Math.sin(i / 37) * 1.6; e.z = 21.2; e.y = sim.world.ground(e.x, e.z); me.x = -12; me.z = -9; me.alive = true; me.act = 'free'; me.ammo = [0.5];
      s.balls = []; s.phaseEnd = s.tick + 3000; b.think(); sim.setInput(8, { yaw: Math.PI, btn: 0 }); sim.step(); if (s.phase !== 'fight') break;
      if (i < 200) continue;
      const a = e.x + 12, c = b.minds[0].wy; n++; sx += a; sy += c; sxx += a * a; syy += c * c; sxy += a * c;
    }
    const r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy) || 1);
    ok(Math.abs(r) < 0.35, `the gaze follows him, r = ${r.toFixed(2)}`); return `correlation ${r.toFixed(2)}`;
  },
  'nobody throws into the hedge in front of him': () => {
    // How many throws end on something solid within four metres of the hand?
    let throws = 0, near = 0;
    for (const levelId of ['black-ice', 'last-chair']) {
      const sim = createSim({ seed: 500, levelId, roster: [] }), b = createBots(sim, 500), s = sim.state, from = new Map();
      while (s.matchNo === 1) {
        b.think(); sim.step();
        for (const e of sim.drain()) {
          if (e.type === 'throw' && live(s)) { throws++; from.set(e.ball.id, e.ball); }
          const o = e.type === 'splat' && e.kind !== 'ground' && from.get(e.id);
          if (o && Math.hypot(e.x - o.x, e.z - o.z) < 4) near++;
        }
      }
    }
    ok(throws > 300 && near / throws < 0.015, `${near} of ${throws}`); return `${near} of ${throws}`;
  },
  'somebody casual has a fair evening': () => {
    // One stand-in of a given skill against and beside bots, ten matches each. How often is he out first, and does the difficulty follow?
    const notes = [];
    for (const skill of [0.15, 0.4, 0.9]) {
      let outs = 0, rounds = 0, hits = 0, wins = 0, easeSum = 0, first = 0, late = 0;
      for (let k = 0; k < 10; k++) {
        const sim = createSim({ seed: 900 + k, levelId: Object.keys(LEVELS)[k % 5], roster: [{ slot: 0, name: 'Tim', team: 0 }] }), b = createBots(sim, 900 + k), me = standIn(sim, 0, skill, 77 + k);
        let falls = 0;
        while (sim.state.matchNo === 1) {
          b.think(); me.think(); sim.step();
          for (const e of sim.drain()) { if (e.type === 'phase' && e.phase === 'fight') falls = 0; if (e.type === 'hit') { falls++; if (e.slot === 0) { outs++; if (falls <= 3) first++; } if (e.by === 0) hits++; } if (e.type === 'roundWon') { rounds++; if (e.team === 0) wins++; } }
        }
        easeSum += b.ease[1]; late++;
      }
      notes.push(`\n     skill ${skill}: out in ${pct(outs, rounds)} of rounds (among the first three ${pct(first, rounds)}), ${(hits / rounds).toFixed(2)} hits a round, his side wins ${pct(wins, rounds)}, enemies' skill ends ${(easeSum / late).toFixed(2)}`);
    }
    return notes.join('');
  },
  'time to think': () => {
    const sim = createSim({ seed: 15, levelId: 'frostmarket' }), b = createBots(sim, 15); let sum = 0, n = 0, worst = 0;
    for (let i = 0; i < 30000; i++) { const t = performance.now(); b.think(); const d = performance.now() - t; sim.step(); sim.drain(); if (i > 1500 && live(sim.state)) { sum += d; n++; worst = Math.max(worst, d); } }
    ok(sum / n < 0.6, `${(sum / n).toFixed(2)} ms`); return `${(sum / n * 1000).toFixed(0)} us a tick while fighting, worst ${worst.toFixed(1)} ms`;
  },
};

if (!isMainThread) {
  for (const [level, seed] of workerData.jobs) {
    try { parentPort.postMessage({ level, t: playMatch(level, seed) }); } catch (e) { parentPort.postMessage({ level, error: `${level}/${seed}: ${e.stack.split('\n').slice(0, 4).join('\n')}` }); }
  }
} else {
  let bad = 0;
  if (!process.argv.includes('--play')) for (const [name, run] of Object.entries(tests)) {
    try { const note = run(); console.log(`ok   ${name}${note ? ': ' + note : ''}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${e.stack.split('\n').slice(0, 4).join('\n     ')}`); }
  }
  if (!process.argv.includes('--unit')) {
    const n = arg('matches', 300), base = arg('seed', 1) * 100000, only = arg('level', ''), ids = Object.keys(LEVELS).filter(id => !only || id === only), cores = arg('cores', Math.max(1, Math.min(8, os.cpus().length - 4)));
    const jobs = []; for (let i = 0; i < n; i++) for (const id of ids) jobs.push([id, base + i]);
    const lots = Array.from({ length: cores }, (_, c) => jobs.filter((_, i) => Math.floor(i / ids.length + i) % cores === c)), sums = Object.fromEntries(ids.map(id => [id, newTally()])), begun = Date.now();
    await Promise.all(lots.filter(l => l.length).map(lot => new Promise((done, no) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { jobs: lot }, argv: process.argv.slice(2) });
      w.on('message', r => { if (r.error) { bad++; console.log('FAIL ' + r.error); } else add(sums[r.level], r.t); });
      w.on('error', no); w.on('exit', done);
    })));
    const all = newTally();
    for (const id of ids) { if (sums[id].matches) { if (report(id, sums[id]).bad.length) bad++; add(all, sums[id]); } }
    if (ids.length > 1) report('all levels', all);
    console.log(`\n${((Date.now() - begun) / 1000).toFixed(0)} s`);
  }
  process.exit(bad ? 1 : 0);
}
