// Plays whole shifts without a screen. Asks: is every cheater catchable from what a
// moderator can see, does every honest player stay clean, and do the lazy tells mislead?
//   node banhammer/tools/sim-check.mjs [shifts]
import { Sim, NP, SHIFT, LEGAL } from '../js/sim.js';
import { B, isAir } from '../js/world.js';
const N = +process.argv[2] || 60; let bad = 0; const fail = m => { bad++; if (bad < 25) console.log('FAIL', m); };
const lazy = { ratio: [0, 0], peak: [0, 0], kd: [0, 0] }, first = { xray: [], aura: [], speed: [] }, count = {}, grades = {}; let baitTried = 0, baitTook = 0, ghostTried = 0, ghostHit = 0, ms = 0;
for (let seed = 1; seed <= N; seed++) {
  const t = performance.now(), s = new Sim(seed * 7919), hid = Array.from({ length: NP }, () => []), slow = Array.from({ length: NP }, () => []);
  const peaks = Array(NP).fill(0), top1 = Array(NP).fill(0);
  while (!s.over) {
    s.step();
    if (s.tick === 60 * 20 || s.tick === 200 * 20) for (const p of s.players) if (p.role === 'miner' && p.y < 8 && !s.bait(p.id) && p.cheat) baitTried++;
    if (s.tick % 700 === 0) { const f = s.players.filter(p => p.role === 'fighter'), p = f[(s.tick / 700) % 3]; if (!s.haunt(p.id) && p.cheat) ghostTried++; }
    if (s.tick % 100 === 0) for (const p of s.players) if (p.role === 'runner') { const v = s.speeds(p.id, s.t, 5).filter(x => x > 1).sort((a, b) => a - b); if (v.length > 6) slow[p.id].push(v[v.length >> 1]); }
    if (s.tick % 20 === 0) for (const p of s.players) if (p.role === 'runner') for (const v of s.speeds(p.id, s.t, 1)) { if (v > 11) peaks[p.id]++; top1[p.id] = Math.max(top1[p.id], v); }
    for (const p of s.players) if (![p.x, p.y, p.z, p.yaw].every(Number.isFinite)) { fail(`${seed} ${p.role} NaN`); s.over = true; }
  }
  ms += performance.now() - t;
  const g = s.players.filter(p => p.cheat); count[g.length] = (count[g.length] || 0) + 1;
  for (const p of s.players) {
    const E = s.events.filter(e => e.pid === p.id), M = s.moments.filter(m => m.pid === p.id), back = E.filter(e => e.type === 'hit' && e.ang > 1.25).length;
    if (p.role === 'fighter' && p.stats.hits < 15) fail(`${seed} ${p.name} barely fought (${p.stats.hits})`);
    if (p.role === 'miner' && p.stats.stone < 120) fail(`${seed} ${p.name} barely mined (${p.stats.stone})`);
    if (p.role === 'runner' && p.stats.metres < 700) fail(`${seed} ${p.name} barely ran (${p.stats.metres | 0})`);
    if (E.some(e => e.type === 'bait')) { if (p.cheat === 'xray') baitTook++; else fail(`${seed} honest ${p.name} took bait`); }
    if (E.some(e => e.type === 'phantom')) { if (p.cheat !== 'aura') fail(`${seed} honest ${p.name} hit phantom`); }
    ghostHit += E.filter(e => e.type === 'phantom').length;
    // bags: they add up, tools survive the shift, and the log replays to what is really there
    const bagD = p.bag.count('diamond'), baits = E.filter(e => e.type === 'bait').length;
    if (p.role === 'miner' && (bagD !== p.stats.diamond + baits || p.bag.count('coal') !== p.stats.coal || p.bag.count('iron') !== p.stats.iron)) fail(`${seed} ${p.name} bag does not match what they dug`);
    if (p.role === 'miner' && p.bag.count('torch') < 1) fail(`${seed} ${p.name} ran out of torches`);
    if (p.role === 'runner' && !p.bag.count('crate')) fail(`${seed} ${p.name} has no parcels`);
    if (p.bag.s.some(i => i && (i.n < 1 || i.n > 64 || (i.max && i.left < 2)))) fail(`${seed} ${p.name} has a broken slot`);
    s.t += 1; const now = JSON.stringify(p.bag.at(s.t - .5)); s.t -= 1; if (now !== JSON.stringify({ s: p.bag.s, sel: p.bag.sel })) fail(`${seed} ${p.name} bag log does not replay`);
    const med = slow[p.id].sort((a, b) => a - b), fastShare = med.filter(v => v > 6.6).length;
    if (p.cheat) {
      if (M.length < 5) fail(`${seed} ${p.name} ${p.cheat} only ${M.length} moments`); else first[p.cheat].push(M[0].t0);
      if (p.cheat === 'aura' && back < 10) fail(`${seed} aura ${back} back hits`);
      if (p.cheat === 'speed' && fastShare < 6) fail(`${seed} speeder steady-fast only ${fastShare}`);
    } else {
      if (M.length) fail(`${seed} honest ${p.name} has moments`);
      if (back) fail(`${seed} honest ${p.name} ${back} hits behind`);
      if (p.trait === 'laggy' && peaks[p.id] < 40) fail(`${seed} laggy player barely lagged (${peaks[p.id]} jumps)`);
      if (p.role === 'runner' && fastShare) fail(`${seed} honest runner (${p.trait}) steady-fast ${fastShare}`);
    }
  }
  const top = (role, f) => s.players.filter(p => p.role === role).sort((a, b) => f(b) - f(a))[0];
  const L = (k, role, cheat, f) => { if (g.some(p => p.cheat === cheat)) { lazy[k][1]++; if (top(role, f).cheat) lazy[k][0]++; } };
  L('ratio', 'miner', 'xray', p => p.stats.diamond); L('kd', 'fighter', 'aura', p => p.stats.kills); L('peak', 'runner', 'speed', p => top1[p.id]);
  for (const p of s.players) p.cheat ? s.clips.push({ pid: p.id, t0: 0, t1: 480 }) && s.judge(p.id, 'ban', p.cheat) : s.judge(p.id, 'clear');
  if (s.results().grade !== 'S') fail(`${seed} perfect play is ${s.results().grade}`);
  if (seed === 1) for (const p of s.players) console.log(p.name.padEnd(14), p.role.padEnd(8), String(p.cheat || p.trait || '-').padEnd(6), JSON.stringify(p.stats), 'moments', s.moments.filter(m => m.pid === p.id).length);
}
const a = new Sim(5), b = new Sim(5); for (let k = 0; k < 4000; k++) { a.step(); b.step(); } if (a.rec.slice(0, 4000 * 100).some((v, i) => v !== b.rec[i])) fail('same seed, different shift');
const avg = l => (l.reduce((x, y) => x + y, 0) / l.length).toFixed(0);
console.log({ shifts: N, msPerShift: ms / N | 0, cheatersPerShift: count, firstCheatAt: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, avg(v)])), bait: `${baitTook}/${baitTried}`, phantom: `${ghostHit}/${ghostTried}`, 'guessing by diamonds': lazy.ratio.join('/'), 'by kills': lazy.kd.join('/'), 'by top speed': lazy.peak.join('/') });
console.log(bad ? `${bad} FAILED` : 'all checks passed'); process.exit(bad ? 1 : 0);
