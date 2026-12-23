// The way to the next cow level, start to finish: node tools/cow.mjs [seed]
import './hook.mjs';
const W = await import('../js/world.js'), { newWorld, advance, packInput, idle } = await import('../js/session.js'), { createBot } = await import('../js/bot.js');
const K = () => ({ owned: ['swipe', 'roar', 'breath', 'stomp', 'tail', 'charge'], lvl: { breath: 2, stomp: 2, swipe: 2 }, slots: ['swipe', 'breath', 'stomp', 'tail', 'charge'], points: 0, hp: 0 });
const g = newWorld(+process.argv[2] || 3, [{}, {}], ['ME', 'YOU'], { level: 5, kits: [K(), K()], scene: null }); g.hold = null; let bad = 0; const ok = (c, s) => { console.log(c ? 'ok  ' : 'FAIL', s); if (!c) bad++; };
const still = () => { const c = g.critters.find(c => c.id === g.map.cow?.id); return g.kits.map((k, i) => packInput({ ...idle(), mx: c?.x ?? 0, my: c?.y ?? 0 })); };
const cow = g.critters.find(c => c.id === g.map.cow.id);
g.kits[0].boss.x = cow.x - 14; g.kits[0].boss.y = cow.y + 14; for (let i = 0; i < 420; i++) advance(g, still()); ok(!g.scene && !g.map.level.secret, 'one boss alone does nothing');
g.units.length = 0; for (const p of g.parties) p.done = true; g.kits[0].boss.x = cow.x - 14; g.kits[1].boss.x = cow.x + 10; g.kits[0].boss.y = g.kits[1].boss.y = cow.y + 14; let n = 0; while (!g.scene && n++ < 900) { g.units.length = 0; advance(g, still()); }
ok(g.scene?.kind === 'cow', `both of you, ${(n / 60).toFixed(1)} s`); n = 0; while (!g.map.level.secret && n++ < 900) advance(g, still()); ok(g.map.level.secret && g.foundCow, 'down the hole: ' + g.map.level.name);
const B = [createBot(1), createBot(1)]; n = 0; while (g.map.level.secret && !g.over && n++ < 60 * 600) advance(g, B.map((b, i) => { g.who = i; const r = packInput(b(g, i)); g.who = 0; return r; })); ok(!g.over && !g.map.level.secret, `cow level cleared in ${(n / 60).toFixed(0)} s` + (g.over ? ' (LOST)' : ''));

for (let i = 0; i < 5; i++) advance(g, still()); ok(g.map.n === 6 && g.hold?.id === "s6", "back up the hole into level 6, episode six waiting");
process.exit(bad ? 1 : 0);
