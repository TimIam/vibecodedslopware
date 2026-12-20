#!/usr/bin/env node
// Game-feel simulator for Aisle of the Damned. Plays scripted fights through js/vfx-feel.js (the same state
// machine the game uses for camera shake and hitstop) at 60 frames a second and measures what the player
// would feel, so the numbers in FEEL are tuned against targets instead of by guesswork:
//   peak     the furthest the picture moves, in pixels on a 1080p screen
//   moving   how long one hit keeps the picture more than 1 px off (short = punchy)
//   rate     zero crossings per second while it moves (below ~8 Hz reads as a sway and is what makes people queasy)
//   frozen   share of the fight spent in hitstop, and the longest single hold
// Exit code 1 if any scenario breaks a limit.
//
//   node aisle-of-the-damned/tools/vfx-feel-sim.mjs [--strength 1.5] [--quiet]
import { createFeel, FEEL } from '../js/vfx-feel.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const STR = Number(opt('strength', 1)), quiet = !!opt('quiet', false);
const PX = 1080, DT = 1 / 60;
let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0), ((seed >>> 8) & 0xffff) / 0x10000);

// events: [{ t, fn(feel) }]; returns the measurements
function play(events, dur) {
  const f = createFeel(); f.shake = STR; f.hitstop = STR;
  events = events.slice().sort((a, b) => a.t - b.t);
  let ei = 0, simT = 0, frozen = 0, hold = 0, longest = 0, peak = 0, moving = 0, cross = 0, lastX = 0, lastY = 0, sumSq = 0, n = 0, run = 0, longestRun = 0;
  for (let t = 0; t < dur; t += DT) {
    // the game loop: hitstop first (real time), then the simulation if it is not held
    if (f.hold(DT)) { frozen += DT; hold += DT; longest = Math.max(longest, hold); }
    else { hold = 0; simT += DT; while (ei < events.length && events[ei].t <= simT) events[ei++].fn(f); }
    f.step(DT);
    // screen travel: the rattle is already in screen axes; the kick lies on the ground (seen at about 45 degrees)
    const x = (f.sx + f.wx * 0.71 - f.wz * 0.71) * PX, y = (f.sy + (f.wx + f.wz) * 0.5) * PX, d = Math.hypot(x, y);
    peak = Math.max(peak, d); sumSq += d * d; n++;
    if (d > 1) { moving += DT; run += DT; longestRun = Math.max(longestRun, run); if (x * lastX < 0) cross++; if (y * lastY < 0) cross++; } else run = 0;
    lastX = x; lastY = y;
  }
  return { peak, moving, longestRun, rate: moving > 0.05 ? cross / 4 / moving : 0, rms: Math.sqrt(sumSq / n), frozen, frozenPct: frozen / dur * 100, longest };
}
const dir = () => { const a = rnd() * 6.283; return [Math.cos(a), Math.sin(a)]; };

// ---- one hit of each kind, alone
const SINGLES = {
  'your basic hit (3% of its health)': f => f.onDealt(1, 0, 0.03, false, false),
  'your big skill (12%)': f => { f.onDealt(1, 0, 0.12, false, true); f.addTrauma(0.2 * 0.6, FEEL.dealtCap); },
  'your critical hit': f => f.onDealt(1, 0, 0.08, true, false),
  'you take a light hit (3%)': f => f.onHurt(1, 0, 0.03, false),
  'you take a heavy hit (25%)': f => f.onHurt(1, 0, 0.25, false),
  'a kill': f => f.onKill('kill'),
  'a champion kill': f => f.onKill('killChampion'),
  'boss stomp next to you (0.5)': f => f.addTrauma(0.5),
  'boss roar (0.45)': f => f.addTrauma(0.45),
  'pallet drop (0.42)': f => f.addTrauma(0.42),
  'boss death': f => f.onKill('killBoss'),
  'your own death': f => f.setTrauma(FEEL.heroDeath.trauma),
};
// limits per single hit: [max peak px, max seconds of visible movement]
const LIMIT = { peak: 26, moving: 0.5, small: 0.16, rate: 8, frozenPct: 9, longest: 0.18 };
let bad = 0;
const row = (name, m, extra = '') => `${name.padEnd(34)} peak ${m.peak.toFixed(1).padStart(5)} px   moving ${(m.longestRun * 1000).toFixed(0).padStart(4)} ms   ${m.rate ? m.rate.toFixed(0).padStart(3) + ' Hz' : '   - '}   hold ${(m.longest * 1000).toFixed(0).padStart(3)} ms${extra}`;
if (!quiet) console.log(`single hits (1080p, strength ${STR}):`);
for (const [name, fn] of Object.entries(SINGLES)) {
  const m = play([{ t: 0.1, fn }], 1.5);
  const fail = m.peak > LIMIT.peak * STR || m.longestRun > LIMIT.moving || (m.rate && m.longestRun > 0.12 && m.rate < LIMIT.rate) || m.longest > LIMIT.longest * Math.max(1, STR);
  if (/basic|light/.test(name) && m.longestRun > LIMIT.small) { bad++; console.log('  TOO LONG for a small hit:', name); }
  if (fail) bad++;
  if (!quiet || fail) console.log('  ' + row(name, m, fail ? '   <-- over a limit' : ''));
}

// ---- whole fights
function melee(dur, critRate, heavyEvery) {
  const ev = [];
  for (let t = 0.5; t < dur; t += 1.6) ev.push({ t, fn: f => { const [x, z] = dir(); f.onDealt(x, z, 0.03 + rnd() * 0.03, rnd() < critRate, false); } });
  for (let t = 2; t < dur; t += heavyEvery) ev.push({ t, fn: f => { const [x, z] = dir(); f.onDealt(x, z, 0.1, rnd() < critRate, true); f.addTrauma(0.2 * 0.6, FEEL.dealtCap); } });
  for (let t = 1.1; t < dur; t += 2) ev.push({ t, fn: f => { const [x, z] = dir(); f.onHurt(x, z, 0.02 + rnd() * 0.03, false); } });
  return ev;
}
function aoe(dur) {
  const ev = [];
  for (let t = 1; t < dur; t += 1.5) for (let k = 0; k < 6; k++) ev.push({ t: t + k * 0.001, fn: f => { const [x, z] = dir(); f.onDealt(x, z, 0.06, rnd() < 0.3, k === 0); if (rnd() < 0.12) f.onKill('kill'); } });
  for (let t = 0.7; t < dur; t += 0.5) ev.push({ t, fn: f => { const [x, z] = dir(); f.onHurt(x, z, 0.02, false); } });
  return ev;
}
function boss(dur) {
  const ev = melee(dur, 0.25, 6);
  for (let t = 3; t < dur; t += 4) ev.push({ t, fn: f => { const [x, z] = dir(); f.onHurt(x, z, 0.25, false); } });
  for (let t = 5; t < dur; t += 6) ev.push({ t, fn: f => f.addTrauma(0.5) });
  for (let t = 8; t < dur; t += 20) ev.push({ t, fn: f => f.addTrauma(0.45) });
  ev.push({ t: dur - 2, fn: f => f.onKill('killBoss') });
  return ev;
}
const FIGHTS = {
  'trading blows with one monster, 30 s': [melee(30, 0.15, 6), 30],
  'a crit every second, 10 s': [Array.from({ length: 10 }, (_, i) => ({ t: 0.5 + i, fn: f => f.onDealt(1, 0, 0.08, true, false) })), 10],
  'area skills on six monsters, 30 s': [aoe(30), 30],
  'a boss fight, 60 s': [boss(60), 60],
};
if (!quiet) console.log('\nwhole fights:');
for (const [name, [ev, dur]] of Object.entries(FIGHTS)) {
  const m = play(ev, dur);
  const fail = m.frozenPct > LIMIT.frozenPct * Math.max(1, STR) || m.longest > LIMIT.longest * Math.max(1, STR) || m.peak > LIMIT.peak * STR || m.moving / dur > 0.4;
  if (fail) bad++;
  if (!quiet || fail) console.log(`  ${name.padEnd(40)} peak ${m.peak.toFixed(1).padStart(5)} px   rms ${m.rms.toFixed(2)} px   moving ${(m.moving / dur * 100).toFixed(0).padStart(2)}% of the time   frozen ${m.frozenPct.toFixed(1)}%   longest hold ${(m.longest * 1000).toFixed(0)} ms${fail ? '   <-- over a limit' : ''}`);
}
console.log(bad ? `${bad} feel checks over their limits` : 'feel: every hit is short and every fight is under the freeze budget');
process.exit(bad ? 1 : 0);
