// Ghosts fly (js/fly.js, js/ghost.js): node --test tools/fly.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { connectField, FLIGHT } from '../js/field-session.js';
import { FLY, topOf, ceilingOf, wish, step } from '../js/fly.js';
import { buildZone } from '../js/zone.js';
import * as W from '../js/world.js';
import * as D from '../js/data.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';

const DT = 1 / 60, HILLY = W.ZONES.map(z => z.id).sort((a, b) => topOf(buildZone(b)) - topOf(buildZone(a)))[0];
async function ghost({ seed = 91, zone = null, at = [120, -90], cls = 'bouncer' } = {}) {
  const G = createGame({ seed }); await G.start({ name: 'Fly' + seed, race: 'hearthfolk', cls, ruleset: 'pve' }); G.popup = null;
  if (zone) G.enter('field', { zone });
  G.char.bag.slots.fill(null); G.give(D.makeGood('mimic_teeth', 2)); G.hero.x = at[0]; G.hero.z = at[1];
  const foe = G.world.ents.find(e => e.kind === 'monster' && e.alive) || F.makeMonster(G.world, Object.values(D.MONSTERS)[0], { x: G.hero.x + 1, z: G.hero.z, level: 1 }); G.hero.hp = 1; G.hero.mitigation = 0; C.dealDamage(G.world, foe, G.hero, 1e6, { direct: false }); G.step(DT); G.deathReport = null; G.step(DT);
  return G;
}
const keys = (G, o) => Object.assign(G.input, { dx: 0, dz: 0, up: 0, pitch: null, ahead: [0, -1] }, o);
const run = (G, s, each) => { for (let i = 0; i < s / DT; i++) { const a = [G.hero.x, G.flight.y, G.hero.z]; G.step(DT); each?.(a, [G.hero.x, G.flight.y, G.hero.z]); } };
const len = (a, b) => Math.hypot(...a.map((v, i) => b[i] - v)) / DT;

test('twice the walking speed, whatever the direction: along, up, down, across, all at once', async () => {
  for (const cls of ['bouncer', 'shoplifter']) {
    const G = await ghost({ seed: 92, cls }), want = 2 * G.hero.speed; assert.ok(G.flight.on && Math.abs(G.flight.speed - want) < 1e-9);
    keys(G, { up: 1 }); run(G, 0.6); let top = 0;
    for (const k of [{ dx: 1 }, { dx: 0.7, dz: 0.7 }, { dx: 1, dz: 1, up: 1 }, { dz: -1, pitch: 0.9 }, { dx: 1, up: -1 }, { dz: -1, dx: 1, pitch: -0.6, up: 1 }]) {
      keys(G, k); run(G, 0.7); let v = 0; run(G, 0.2, (a, b) => { v = Math.max(v, len(a, b)); }); top = Math.max(top, v);
      assert.ok(v < want * 1.001, `${JSON.stringify(k)}: ${v}`);
    }
    assert.ok(top > want * 0.98, 'and gets there: ' + top);
  }
});

test('songs and snares do not add to it', async () => {
  const G = await ghost({ seed: 93 }), v = G.flight.speed; G.hero.auras.push({ key: 'song', src: G.hero.id, tgt: G.hero.id, until: 1e9, mods: { speed: 1.3 } }); assert.equal(G.flight.speed, v);
});

test('the ceiling is 20 to 22 m over the highest ground of the zone itself, in every zone', () => {
  for (const { id } of W.ZONES) {
    const z = buildZone(id), top = topOf(z), c = ceilingOf(z); let high = 0;
    for (let i = 0; i < 60000; i++) { const x = ((i * 0.7548776662) % 1 * 2 - 1) * z.half, y = ((i * 0.5698402910) % 1 * 2 - 1) * z.half; high = Math.max(high, z.land?.at(x, y) || 0); }
    assert.ok(c >= high + 20, `${id}: ${c} over ${high}`); assert.ok(c <= high + 22.6, `${id}: ${c} is much more than ${high}`); assert.ok(top >= high - 0.5);
  }
  assert.equal(ceilingOf({ indoor: true }), FLY.room);
});

test('it stops at the ceiling softly and hangs there without a tremble', async () => {
  const G = await ghost({ seed: 94, zone: HILLY }), top = G.flight.ceiling; keys(G, { up: 1 }); let last = null, jolt = 0;
  run(G, 12, (a, b) => { const v = b[1] - a[1]; assert.ok(v >= -1e-9 && b[1] <= top + 1e-9); if (last != null) jolt = Math.max(jolt, last - v); last = v; });
  assert.ok(G.flight.y > top - 0.05); assert.ok(jolt < 0.02, 'eased, not cut: ' + jolt);
  keys(G, {}); let still = 0; run(G, 1, (a, b) => { still = Math.max(still, Math.abs(b[1] - a[1])); }); assert.ok(still < 1e-3);
});

test('never under the ground, never faster over a cliff, never stuck: straight across every zone at its lowest', () => {
  for (const { id } of W.ZONES) {
    const z = buildZone(id), at = z.land ? z.land.at : () => 0, H = z.half - 1, top = ceilingOf(z), half = [H, H];
    for (const k of [-0.6, -0.2, 0.15, 0.5]) for (const turn of [0, 1]) {
      const f = { x: turn ? k * H : -H, z: turn ? -H : k * H, y: 0, vx: 0, vy: 0, vz: 0 }; f.y = at(f.x, f.z) + 1; const want = wish({ dx: turn ? 0 : 1, dz: turn ? 1 : 0, up: -0.6 }); let t = 0;
      while ((turn ? f.z : f.x) < H - 1 && t < 400) { const a = [f.x, f.y, f.z]; step(f, DT, { want, speed: 12.4, at, top, half }); t += DT; assert.ok(f.y >= at(f.x, f.z) + FLY.low - 1e-6, id); assert.ok(len(a, [f.x, f.y, f.z]) < 12.4 * 1.01, `${id}: ${len(a, [f.x, f.y, f.z])} m/s at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`); }
      assert.ok(t < 400, `${id}: held up at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`);
    }
  }
});

test('the edge of the zone holds', async () => {
  const G = await ghost({ seed: 95 }), side = G.zone.exits.some(e => e.x > 0 && Math.abs(e.z - 200) < 20) ? 230 : 200; G.hero.x = G.zone.half - 20; G.hero.z = side; keys(G, { dx: 1 }); const z = G.zoneId; run(G, 4);
  assert.equal(G.zoneId, z); assert.ok(G.hero.x <= G.zone.half - 0.4 && G.hero.x > G.zone.half - 1);
});

test('forward goes where the camera looks, sideways stays level', () => {
  const down = wish({ dx: 0, dz: -1, pitch: -0.5, ahead: [0, -1] }), side = wish({ dx: 1, dz: 0, pitch: -0.5, ahead: [0, -1] }), back = wish({ dx: 0, dz: 1, pitch: -0.5, ahead: [0, -1] });
  assert.ok(Math.abs(down[1] + Math.sin(0.5)) < 1e-9 && Math.abs(Math.hypot(...down) - 1) < 1e-9); assert.equal(side[1], 0); assert.ok(back[1] > 0.4, 'backwards out of a dive climbs');
});

test('straight above the body is at the body, and he stands on the ground there', async () => {
  const G = await ghost({ seed: 96, zone: HILLY }), g = G.char.ghost, L = G.zone.land; keys(G, { up: 1 }); run(G, 6);
  G.hero.x = g.x + 1; G.hero.z = g.z; keys(G, { up: 1 }); run(G, 5); assert.ok(G.flight.over > 15, 'high over it: ' + G.flight.over);
  assert.equal(G.nearest()?.id, 'ghost:body'); await G.interact('ghost:body');
  assert.ok(!G.char.ghost && !G.flight.on && G.hero.alive); assert.ok(Math.hypot(G.hero.x - g.x, G.hero.z - g.z) < 1.5 && G.world.canStand(G.hero.x, G.hero.z)); assert.equal(G.bodies().length, 0);
  assert.ok(G.reentry.from[1] > G.reentry.to[1] + 15); assert.equal(G.reentry.to[1], L.at(G.hero.x, G.hero.z));
  keys(G, {}); run(G, 0.5); assert.ok(!G.leap.live && !G.hop.live, 'no falling');
});

test('a click on the body, and the run to it: over whatever is between, down to it', async () => {
  const G = await ghost({ seed: 97, zone: HILLY, at: [-260, 210] }); keys(G, {}); G.pending = { interact: 'ghost:body' }; G.moveTo = { x: G.char.ghost.x, z: G.char.ghost.z, range: 1.6 };
  const d = Math.hypot(G.hero.x + 260, G.hero.z - 210); let t = 0; while (G.char.ghost && t < 90) { G.step(DT); t += DT; }
  assert.ok(!G.char.ghost, 'alive'); assert.ok(t < d / (G.hero.speed * 2) * 1.35 + 2, `${t.toFixed(1)} s for ${d.toFixed(0)} m`);
});

test('a healer: stood up on the ground where the ghost hangs, or at the healer\'s feet if a wall is between', async () => {
  const G = await ghost({ seed: 98 }), free = G.world.canStand; let spot = null, wall = null;
  for (let a = 0; a < 6.28 && !wall; a += 0.05) for (let r = 40; r < 260 && !wall; r += 1) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z)) continue; spot ||= [x, z]; if (Math.hypot(x - G.char.ghost.x, z - G.char.ghost.z) > 30) for (const s of [6, 9, 12]) if (free(x + s, z) && !free.clearLine(x, z, x + s, z)) wall = [x, z, s]; }
  const offer = (x, z) => { G.raiseOffer = { from: 'Doc', zone: G.zoneId, x, z, until: Date.now() + 6e4 }; };
  G.hero.x = spot[0]; G.hero.z = spot[1]; keys(G, { up: 1 }); run(G, 3); offer(spot[0] + 1, spot[1]); await G.acceptRaise();
  assert.ok(!G.char.ghost && !G.flight.on && G.world.canStand(G.hero.x, G.hero.z)); assert.ok(Math.hypot(G.hero.x - spot[0], G.hero.z - spot[1]) < 2);
  const H = await ghost({ seed: 99 }); H.hero.x = wall[0] + wall[2]; H.hero.z = wall[1]; keys(H, {}); run(H, 0.1); H.raiseOffer = { from: 'Doc', zone: H.zoneId, x: wall[0], z: wall[1], until: Date.now() + 6e4 }; await H.acceptRaise();
  assert.ok(Math.hypot(H.hero.x - wall[0], H.hero.z - wall[1]) < 2, 'not on the other side');
});

test('in a wall, over a roof: whoever comes alive stands free', async () => {
  const G = await ghost({ seed: 100 }), free = G.world.canStand; let at = null; for (let x = -300; x < 300 && !at; x += 1) for (let z = -300; z < 300; z += 7) if (!free(x, z)) { at = [x, z]; break; }
  G.hero.x = at[0]; G.hero.z = at[1]; keys(G, {}); run(G, 0.2); G.char.ghost.until = Date.now() - 1; run(G, 0.05); assert.ok(!G.char.ghost); assert.ok(G.world.canStand(G.hero.x, G.hero.z));
});

test('over a border at height, and into a dungeon on foot', async () => {
  const G = await ghost({ seed: 101 }), e = G.zone.exits[0], out = e.out || [e.x / Math.hypot(e.x, e.z), e.z / Math.hypot(e.x, e.z)], from = G.zoneId;
  G.hero.x = e.x - out[0] * 14; G.hero.z = e.z - out[1] * 14; keys(G, { up: 1 }); run(G, 1.2); const over = G.flight.over; assert.ok(over > 8);
  keys(G, { dx: out[0], dz: out[1] }); for (let i = 0; i < 400 && (G.mode === 'field' ? G.zoneId : G.mode) === from; i++) G.step(DT); assert.notEqual(G.mode === 'field' ? G.zoneId : G.mode, from, 'the road takes it'); keys(G, {}); G.step(DT);
  assert.ok(G.flight.on && G.char.ghost && Math.abs(G.flight.over - over) < 3, `${G.flight.over} after ${over}`);
  G.enter('dungeon', { dungeon: 'dun_root_cellar' }); G.step(DT); assert.ok(!G.flight.on && !G.char.ghost);
});

test('on a PvP server: its own call, first the landing and then the first step alive; an old server lets it walk', async () => {
  for (const knows of [true, false]) {
    const G = await ghost({ seed: 102 }), calls = [], net = { selfId: () => 'me', onCombatHint: () => () => {}, fieldCombat: async () => ({}), flyField: async (z, x, y) => { if (!knows) throw Object.assign(new Error('no'), { status: 404 }); if (z) calls.push(['fly', x, y]); return { ok: true, zone: z, x, z: y }; }, markField: async (z, x, y) => { calls.push(['walk', x, y]); return { ok: true, eligible: false }; } };
    G.flight.stop(); const S = connectField(G, net, () => ({ update() {}, notice() {}, tick() {} }), { warn() {}, onFight() {}, ready: () => true }), wait = () => new Promise(r => setTimeout(r, 5)); await wait(); G.step(DT); assert.equal(G.flight.on, knows);
    const tick = async () => { S.tick(); await wait(); };
    await tick(); keys(G, { dx: 1 }); run(G, 0.5); await new Promise(r => setTimeout(r, 360)); await tick(); assert.equal(calls.at(-1)[0], knows ? 'fly' : 'walk');
    if (knows) { keys(G, {}); G.hero.x = G.char.ghost.x + 2; G.hero.z = G.char.ghost.z; const g = G.char.ghost; run(G, 0.05); await G.interact('ghost:body'); assert.equal(G.fieldStep(G.hero, G.hero.x + 0.1, G.hero.z), false, 'not a step before the server knows'); await tick(); await tick(); assert.deepEqual(calls.filter(c => c[0] === 'fly').at(-1).slice(1), [G.hero.x, G.hero.z]); assert.ok(Math.hypot(G.hero.x - g.x, G.hero.z - g.z) < 1.5); assert.equal(G.fieldStep(G.hero, G.hero.x + 0.1, G.hero.z), true); }
    S.stop?.();
  }
  assert.ok(FLIGHT.cap < 80);
});
