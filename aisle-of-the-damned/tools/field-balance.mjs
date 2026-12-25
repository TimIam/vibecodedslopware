// Reproducible field loadout comparison. Run node tools/field-balance.mjs.
// Use --field for movement over real maps, --trace for SQL replay input.
// Two opening orders, no gear, 1 s GCD plus reaction time. Bots approximate
// pursuit and spacing. This is a tuning regression, not player telemetry.
import { KITS, hasSight, pursuit } from '../js/field-kits.js';
import { CLASSES } from '../js/classes.js';
import { buildZone, fieldFree, PLAZA_R } from '../js/zone.js';
import { ZONE } from '../js/world.js';
import { outdoorSurface } from '../js/nav.js';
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
const trace = process.argv.includes('--trace');
const mobile = trace || process.argv.includes('--field');
const zones = mobile ? Object.keys(ZONE).map(buildZone) : [];
for (const z of zones) z.surface = outdoorSurface(z.blockers, z.half, z.half, .4);
const kite = process.argv.includes('--kite');
let redirects = 0, cover = 0, outOfRange = 0;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function duel(first, second, zone) {
  const player = (cls, next) => ({ cls, hp: 100, next, cd: {}, fx: {} });
  let a = player(first, 0), b = player(second, 0.1 + rand() * .55), t = 0;
  const left = a, right = b, steps = [];
  const inField = (x,z) => (!zone.city || x*x+z*z > (PLAZA_R+.1)**2) && fieldFree(zone,x,z,.42);
  let gap = 2, clear = true, lastHit = 0;
  if (mobile) {
    // Some starts are ambushes, others are at the edge of opener range.
    do {
      a.x = rand()*80-40; a.z = rand()*80-40;
      const angle = rand()*Math.PI*2;
      gap = 2 + rand()*(KITS[first][0].range - 2.1);
      b.x = a.x + Math.cos(angle)*gap; b.z = a.z + Math.sin(angle)*gap;
    } while (!inField(a.x,a.z) || !inField(b.x,b.z) || !hasSight(zone,a,b));
    for (const p of [a,b]) {
      p.speed = CLASSES[p.cls].speed;
      p.range = KITS[p.cls][0].range;
      p.stand = p.range===8 ? 2 + rand()*3 : kite ? 9 + rand()*.8 : 5 + rand()*4.8;
      p.side = rand()<.5 ? 1 : -1;
    }
  }
  function velocity(p, q, dt) {
    const along = Math.max(-1, Math.min(1,(gap-p.stand)*2));
    const side = p.side * (Math.abs(along)<.9 ? .65 : .1);
    const dx = (q.x-p.x)/gap, dz = (q.z-p.z)/gap;
    const speed = p.speed + pursuit(p.cls, gap, along / Math.max(.01,Math.hypot(along,side)));
    const scale = speed*dt/Math.max(1,Math.hypot(along,side));
    const x = (dx*along - dz*side)*scale, z = (dz*along + dx*side)*scale;
    const [tx,tz] = zone.surface.step(p.x,p.z,x,z);
    if (tx!==p.x+x || tz!==p.z+z) redirects++;
    if (!zone.city || tx*tx+tz*tz > (PLAZA_R+.1)**2) return [tx-p.x,tz-p.z];
    return [0,0];
  }
  function sample(action, damage, heal) {
    if (trace) steps.push({t, pos:[left.x,left.z,right.x,right.z], actor:a===left ? 0 : 1, action, damage, heal});
  }
  function advance(to) {
    if (mobile) {
      while (to-t>1e-8) {
        const dt = Math.min(.15, to-t);
        const u = velocity(a,b,dt), v = velocity(b,a,dt);
        a.x+=u[0]; a.z+=u[1]; b.x+=v[0]; b.z+=v[1];
        gap = Math.hypot(a.x-b.x,a.z-b.z);
        t+=dt;
        if (trace && t < to-1e-8) sample();
      }
      clear = hasSight(zone,a,b);
    }
    t=to;
  }
  const active = (p, k) => p.fx[k]?.end > t;
  const mod = (p, k, sign) => 1 + (active(p, k) ? sign * p.fx[k].power / 100 : 0);
  const effect = (p, k, seconds, power = 0) => { p.fx[k] = { end: t + seconds, power }; };
  const damage = m => Math.round(m.damage * (m.id === 'backstab' && active(b,'stun') ? 1.5 : 1)
    * mod(a,'fury',1) * mod(a,'weaken',-1) * mod(b,'expose',1) * mod(b,'shield',-1) + 1e-8);
  const gain = m => Math.min(100 - a.hp, Math.round(m.heal * (m.effect === 'ward' ? 1 : mod(a,'wound',-1))));
  function score(m) {
    if (m.range && (!clear || gap > m.range)) return -Infinity;
    if (m.effect==='stun' && active(b,'ward')) return -Infinity;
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
  for (let n = 0; n < 300; n++) {
    if (b.next < a.next) [a,b] = [b,a];
    advance(a.next);
    if (t > 60 || gap > 15 || t-lastHit>=12) break;
    const kit = KITS[a.cls];
    let m = kit[0];
    if (n) {
      const options = kit.map(k => [k, score(k)]).sort((x,y) => y[1] - x[1]);
      if (options[0][1] <= 0) {
        if (!clear) cover++;
        if (gap > kit[0].range) outOfRange++;
        a.next = active(a,'stun') ? a.fx.stun.end + .06 : t + .2;
        sample();
        continue;
      }
      m = options[rand() < .12 && options[1][1] > 0 ? 1 : 0][0];
    }
    sample(n ? m.id : 'attack',Math.min(b.hp,damage(m)),gain(m));
    if (m.damage) lastHit = t;
    b.hp -= damage(m);
    if (b.hp <= 0) return { winner: a.cls, t, steps };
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
  return { winner:null, t };
}
const stats = Object.fromEntries(classes.map(cls => [cls, { wins: 0, n: 0 }]));
const times = [];
let draws = 0, pair = 0;
for (const first of classes) for (const second of classes) if (first !== second) {
  for (let i = 0; i < (trace ? 1 : mobile ? 120 : 200); i++) {
    const z = zones[(i + pair) % zones.length];
    const { winner, t, steps } = duel(first, second,z);
    if (!winner) {
      draws++;
      if (trace) {
        assert.ok(draws < 90, 'Too many inconclusive bouts for a complete replay');
        i--;
      }
      continue;
    }
    if (trace) console.log(JSON.stringify({ first, second, zone:z.id, steps, winner }));
    stats[winner].wins++;
    stats[first].n++; stats[second].n++;
    times.push(t);
  }
  pair++;
}
if (trace) process.exit(0);
if (mobile) console.log({ zones:zones.length, redirects, cover, outOfRange, draws });
if (draws > .03*(times.length+draws)) process.exitCode=1;
times.sort((a,b) => a - b);
console.log(times.length, 'simulated duels. Seconds to KO (10th, median, 90th):',
  [.1,.5,.9].map(q => times[Math.floor(q*times.length)].toFixed(1)).join(', '));
for (const [cls, { wins, n }] of Object.entries(stats)) {
  const rate = wins * 100 / n;
  console.log(cls.padEnd(12), rate.toFixed(1) + '%');
  if (rate < 40 || rate > 60) process.exitCode = 1;
}
