// two machines and a bad line between them, no browser:  node the-endgame-is-we/tools/netsim.mjs [seed] [seconds] [level]
import './hook.mjs';
const X = await import('../js/session.js'), { createBot, botShop } = await import('../js/bot.js'), W = await import('../js/world.js');
const [seed = 1, secs = 240, level = 1, loss = 0.08] = process.argv.slice(2).map(Number);
const q = []; let now = 0, bytes = 0, rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
const line = to => ({ fast: (k, d) => { const s = JSON.stringify(d); bytes += s.length; if (R() > loss) q.push({ at: now + 0.03 + R() * 0.05, to, k, d: s }); }, send: (k, d) => { const s = JSON.stringify(d); q.push({ at: now + 0.09, to, k, d: s }); if (k === 'state') console.log('  state', (s.length / 1024).toFixed(0) + ' KB at', now.toFixed(1)); } });
const ends = [];
const g0 = X.newWorld(seed, [{}, {}], ['ME', 'YOU'], { level });
ends[0] = X.createSession({ g: g0, me: 0, host: true, link: line(1) });
ends[1] = X.createSession({ g: null, me: 1, host: false, link: line(0) });
ends[0].needState = true;
const bots = [createBot(), createBot()], seen = {}; let bad = 0, checked = 0, corrupted = false; const sums = [new Map(), new Map()];
while (now < secs) {
  now += 1 / 60;
  for (let i = q.length - 1; i >= 0; i--) if (q[i].at <= now) { const m = q.splice(i, 1)[0]; ends[m.to].receive(m.k, JSON.parse(m.d)); }
  ends.forEach((e, i) => {
    if (!e.g) { e.run(1 / 60); return; }
    e.input(bots[i](e.g, i));
    if (e.g.hold && !e.g.hold.ok[i] && !e.cmds.length) e.command('seen', e.g.hold.id);
    if (e.g.over && !e.g.ready[i] && !e.cmds.length) e.command('retry');
    if (e.g.store && !e.g.ready[i] && !e.cmds.length) { const a = botShop(W, e.g, i); e.command(...(a || ['ready'])); }
    e.run(1 / 60 * (i ? 0.97 + R() * 0.06 : 1));
    e.g.events.length = 0;
    if (e.g.tick % 30 === 0) sums[i].set(e.g.tick, X.fingerprint(e.g));
  });
  if (!corrupted && now > secs / 2) { corrupted = true; ends[1].g.kits[0].boss.x += 0.001; sums[1].clear(); console.log('  (nudged the guest world by a thousandth at', now.toFixed(1) + ')'); }
}
let first = null; for (const [t, h] of sums[1]) if (sums[0].has(t)) { checked++; if (sums[0].get(t) !== h) { bad++; first ??= t; } }
console.log(`checked ${checked} fingerprints, ${bad} wrong${first ? ' from ' + first : ''}; resyncs ${ends[0].stats.resyncs}; guest ${ends[0].g.tick - ends[1].g.tick} frames behind; level ${ends[0].g.map.level.id}; ${(bytes / secs / 1024).toFixed(1)} KB/s both ways`);
if (bad > 6 || ends[0].stats.resyncs !== 1) process.exit(1);
