// two bots play the campaign with no page:  node the-endgame-is-we/tools/sim.mjs [seed] [first level] [last level] [skill]
import './hook.mjs';
const W = await import('../js/world.js'), { createBot, botShop } = await import('../js/bot.js'), L = await import('../js/levels/index.js');
const [seed = 1, from = 1, to = 10, skill = 1, verbose] = process.argv.slice(2).map(Number);
const g = W.createGame(seed, [{}, {}], ['ME', 'YOU']);
const bots = [createBot(skill), createBot(skill)];
const shop = () => { for (const who of [0, 1]) for (let i = 0; i < 40; i++) { const a = botShop(W, g, who); if (!a) break; g.who = who; if (a[0] === 'heal') W.healBoss(g); else if (a[0] === 'buy') W.buyAbility(g, a[1]); else W.upgradeAbility(g, a[1]); } g.who = 0; };
if (from === 0) { W.nextMap(g, L.SECRET, {}); } else if (from > 1) { for (const k of g.kits) k.points = [0, 9e3, 25e3, 45e3, 70e3, 95e3, 125e3, 160e3, 200e3, 240e3][from - 1]; shop(); W.nextMap(g, null, { n: from }); }
const DT = 1 / 60; let t0 = 0, downs = 0, tick = 0, low = [1, 1];
const row = why => { console.log(`L${g.map.level.secret ? '??' : g.map.n}`.padEnd(5), g.map.level.id.padEnd(11), why.padEnd(6), `${(g.t - t0).toFixed(0)}s`.padEnd(6), `hp ${g.kits.map(k => Math.round(k.boss.hp / k.boss.maxhp * 100) + '%').join(' ')}`.padEnd(14), `low ${low.map(v => Math.round(v * 100)).join(' ')}`.padEnd(11), `downs ${downs}`.padEnd(9), `duos ${g.duoBlasts || 0}`.padEnd(8), `pts ${g.kits.map(k => Math.round(k.points)).join(' ')}`, `kills ${g.kills}`, g.map.level.hud?.(g) || `chaos ${g.chaos.toFixed(2)}`); t0 = g.t; downs = 0; g.duoBlasts = 0; low = [1, 1]; };
while (true) {
  const ins = bots.map((b, i) => b(g, i));
  W.step(g, ins, DT); tick++;
  for (const e of g.events) { if (e === 'bossdown') downs++; if (e === 'cowunlock') console.log('  the cow level!'); }
  g.events.length = 0; g.kits.forEach((k, i) => { low[i] = Math.min(low[i], k.boss.hp / k.boss.maxhp); });
  if (g.kits.some(k => !Number.isFinite(k.boss.x + k.boss.hp + k.boss.y))) { console.log('NaN', g.kits.map(k => [k.boss.x, k.boss.y, k.boss.hp])); process.exit(1); }
  if (verbose && tick % 1200 === 0) console.log('   ', g.t.toFixed(0), g.kits.map(k => `${k.boss.x | 0},${k.boss.y | 0} ${k.boss.hp | 0}`).join(' / '), 'units', g.units.length, 'love', g.love.toFixed(2), g.map.level.hud?.(g) || g.chaos.toFixed(2));
  if (g.over) { row('LOST'); process.exit(2); }
  if (g.won && g.winT > 4) { row('WON'); break; }
  if (g.store) { row('clear'); if (g.map.n >= to && !g.map.level.secret) break; shop(); W.nextMap(g); }
  if (g.t - t0 > 1200) { row('STUCK'); console.log(g.kits.map(k => [k.boss.x | 0, k.boss.y | 0, k.boss.dead]), g.units.map(u => `${u.cls}@${u.x | 0},${u.y | 0} ${u.state}`).slice(0, 12)); process.exit(3); }
}
