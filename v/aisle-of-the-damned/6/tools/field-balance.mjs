// Reproducible field loadout comparison. Run node tools/field-balance.mjs.
// Fixed close range, both opening orders, no gear, 1 s GCD plus reaction time.
// This approximates decisions, not pathing, focus fire, or actual player skill.
import { KITS } from '../js/field-kits.js';
import assert from 'node:assert/strict';

const classes = Object.keys(KITS);
const rows = [];
for (const [cls, kit] of Object.entries(KITS)) {
  assert.equal(new Set(kit.map(m => m.id)).size, 4);
  for (const m of kit) {
    const row = [cls, m.id, m.damage, m.range, m.cd, m.effect, m.power, m.seconds, m.heal];
    rows.push('  (' + row.map(x => x == null ? 'null' : typeof x === 'string' ? "'" + x + "'" : x).join(',') + ')');
  }
}
if (process.argv.includes('--sql')) {
  console.log(rows.join(',\n') + ';');
  process.exit(0);
}
let seed = 427;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function duel(first, second) {
  const player = (cls, next) => ({ cls, hp: 100, next, cd: {}, fx: {} });
  let a = player(first, 0), b = player(second, 0.1 + rand() * .55), t = 0;
  const active = (p, k) => p.fx[k]?.end > t;
  const mod = (p, k, sign) => 1 + (active(p, k) ? sign * p.fx[k].power / 100 : 0);
  const effect = (p, k, seconds, power = 0) => { p.fx[k] = { end: t + seconds, power }; };
  const damage = m => Math.round(m.damage * (m.id === 'backstab' && active(b,'stun') ? 1.5 : 1)
    * mod(a,'fury',1) * mod(a,'weaken',-1) * mod(b,'expose',1) * mod(b,'shield',-1) + 1e-8);
  const gain = m => Math.min(100 - a.hp, Math.round(m.heal * (m.effect === 'ward' ? 1 : mod(a,'wound',-1))));
  function score(m) {
    if (a.cd[m.id] > t || active(a,'stun') && m.effect !== 'ward') return -Infinity;
    const dmg = damage(m);
    if (dmg >= b.hp) return 200;
    const rounds = Math.min(4, b.hp / 15);
    const value = {
      stun: active(b,'ward') ? -50 : Math.max(0, t + m.seconds - b.next) * 13,
      shield: Math.min(m.seconds, rounds) * 15 * m.power / 100,
      weaken: Math.min(m.seconds, rounds) * 14 * m.power / 100,
      expose: Math.min(m.seconds - .5, rounds) * 14 * m.power / 100,
      fury: Math.min(m.seconds - 1, rounds) * 15 * m.power / 100,
      ward: active(a,'stun') || active(a,'weaken') || active(a,'expose') || active(a,'wound') ? 14 : 0,
    }[m.effect] || 0;
    return dmg + gain(m) + value + rand() * 3;
  }
  for (let n = 0; n < 100; n++) {
    if (b.next < a.next) [a,b] = [b,a];
    t = a.next;
    const kit = KITS[a.cls];
    let m = kit[0];
    if (n) {
      const options = kit.map(k => [k, score(k)]).sort((x,y) => y[1] - x[1]);
      if (options[0][1] === -Infinity) { a.next = a.fx.stun.end + .06; continue; }
      m = options[rand() < .12 && options[1][1] > 0 ? 1 : 0][0];
    }
    b.hp -= damage(m);
    if (b.hp <= 0) return { winner: a.cls, t };
    a.hp += gain(m);
    if (m.effect === 'ward') {
      for (const k of ['stun','weaken','wound','expose']) delete a.fx[k];
    }
    if (m.effect) {
      effect(m.range ? b : a, m.effect, m.seconds, m.power);
      if (m.effect === 'stun') effect(b, 'ward', 4);
    }
    a.cd[m.id] = t + m.cd;
    a.next = t + 1.05 + rand() * .35;
  }
  throw Error('Stalemate ' + JSON.stringify({a,b}));
}
const stats = Object.fromEntries(classes.map(cls => [cls, { wins: 0, n: 0 }]));
const times = [];
for (const first of classes) for (const second of classes) if (first !== second) {
  for (let i = 0; i < 200; i++) {
    const { winner, t } = duel(first, second);
    stats[winner].wins++;
    stats[first].n++; stats[second].n++;
    times.push(t);
  }
}
times.sort((a,b) => a - b);
console.log(times.length, 'simulated duels. Seconds to KO (10th, median, 90th):',
  [.1,.5,.9].map(q => times[Math.floor(q*times.length)].toFixed(1)).join(', '));
for (const [cls, { wins, n }] of Object.entries(stats)) {
  const rate = wins * 100 / n;
  console.log(cls.padEnd(12), rate.toFixed(1) + '%');
  if (rate < 40 || rate > 60) process.exitCode = 1;
}
