// Companions keep up with you (js/keep-up.js): nobody is a health bar without a body.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createGame } from '../js/game.js'; import { KEEP, pace, behind } from '../js/keep-up.js';

const at = (x, o) => ({ x, z: 0, alive: true, autoTarget: null, ...o }), h = at(0);
test('it hurries when it falls behind, but not in a fight', () => { assert.equal(pace(at(5), h), 1); assert.equal(pace(at(20), h), KEEP.mult); assert.equal(pace(at(20, { autoTarget: 7 }), h), 1); });
test('lost at once when far off; stuck only when it gets no nearer; never while you ride or are a ghost', () => {
  assert.equal(behind(at(KEEP.lost + 1), h, 0.05), true); assert.equal(behind(at(KEEP.lost + 1, { calm: true }), h, 0.05), false); assert.equal(behind(at(KEEP.lost + 1), at(0, { ghost: true }), 0.05), false);
  const a = at(30); let n = 0; while (!behind(a, h, 0.05)) assert.ok(++n < 200); assert.ok(n * 0.05 > KEEP.wait - 0.2);
  const b = at(40); for (let t = 0; t < 20 && b.x > KEEP.stuck; t += 0.05) { b.x -= 0.05; assert.equal(behind(b, h, 0.05), false); }
  const c = at(20, { autoTarget: 3 }); for (let t = 0; t < 20; t += 0.5) assert.equal(behind(c, h, 0.5), false);
});
test('invited from out of sight, then you go over a cliff: they are all with you again, side by side', async () => {
  let clock = 1.8e9; const G = createGame({ seed: 5 }); G.agents.now = () => clock; await G.start({ name: 'Tess', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve', agents: true });
  G.char.level = 10; G.enter('field', { zone: 'middling_wood' }); G.rebuildHero();
  const run = s => { for (let t = 0; t < s; t += 0.05) { clock += 0.05; G.hero.hp = G.hero.maxHp; G.popup = null; for (const m of G.world.ents) if (m.kind === 'monster') { m.calm = true; m.autoTarget = null; } G.hero.lastCombatAt = -99; G.step(0.05); } };
  run(2); for (const q of G.agents.debug().recs.filter(q => q.on && !q.ent && Math.abs(q.a.level - 10) <= 4).slice(0, 3)) { G.invite({ id: q.a.id, name: q.a.name, agent: true }); run(3); }
  const mates = () => G.world.ents.filter(e => e.kind === 'ally'), far = () => Math.max(...mates().map(e => Math.hypot(e.x - G.hero.x, e.z - G.hero.z))); assert.equal(mates().length, 3); assert.ok(far() < 5);
  const pts = G.zone.roads.flatMap(r => r.pts || r.points || r).map(p => (Array.isArray(p) ? p : [p.x, p.z])).filter(([x, z]) => [0, 1, 2, 3, 4, 5, 6, 7].every(a => (G.world.canWalk || G.world.canStand)(x + Math.sin(a) * 2, z + Math.cos(a) * 2) !== false)), [x, z] = pts.reduce((b, p) => (Math.hypot(p[0] - G.hero.x, p[1] - G.hero.z) > Math.hypot(b[0] - G.hero.x, b[1] - G.hero.z) ? p : b));
  G.hero.x = x; G.hero.z = z; run(0.2); assert.ok(far() < 5, `${far()} m off`);
  const m = mates(); for (let i = 0; i < 3; i++) for (let k = 0; k < i; k++) assert.ok(Math.hypot(m[i].x - m[k].x, m[i].z - m[k].z) > 0.5, 'not in one spot');
});
