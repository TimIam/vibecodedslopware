// The yard behind your building (js/yard.js, G.mode 'yard' in js/game.js): room for everything at every size, a way to
// all of it on foot, a back door that never stands behind a shelf, and the way in, out and back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, shopToWorld } from '../js/game.js';
import * as Yard from '../js/yard.js';
import * as Shop from '../js/shop.js';
import * as City from '../js/city.js';
import * as W from '../js/world.js';
import { BED } from '../js/farming.js';
import { pathTo } from '../js/nav.js';

const GRIDS = [[8, 8], [12, 10], [18, 14], [27, 19], [35, 25], [44, 31], [48, 34]];
const boxGap = (a, b) => Math.max(Math.abs(a.x - b.x) - a.hw - b.hw, Math.abs(a.z - b.z) - a.hd - b.hd);
const ballGap = (c, b) => Math.hypot(Math.max(Math.abs(c.x - b.x) - b.hw, 0), Math.max(Math.abs(c.z - b.z) - b.hd, 0)) - c.r;
// every spot you can walk to from (x, z), on a 0.2 m net
function walkable(can, x, z) {
  const seen = new Set(), todo = [[Math.round(x * 5), Math.round(z * 5)]], step = can.step || ((a, b, c, d) => can(c, d));
  while (todo.length) { const [i, j] = todo.pop(), k = i + ',' + j; if (seen.has(k)) continue; seen.add(k); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (can((i + a) / 5, (j + b) / 5) && step(i / 5, j / 5, (i + a) / 5, (j + b) / 5) !== false) todo.push([i + a, j + b]); }
  return { near: (px, pz, r) => { for (const k of seen) { const [i, j] = k.split(',').map(Number); if (Math.hypot(i / 5 - px, j / 5 - pz) <= r) return true; } return false; }, n: seen.size };
}

test('every size: nothing overlaps, all of it is inside the fence, and you can walk to all of it from the door', () => {
  for (const grid of GRIDS) for (const race of ['hearthfolk', 'glimmerfae']) {
    const p = Yard.yardPlan({ grid, race }), at = grid.join('x'), [Wd, D] = p.half, L = p.layout;
    assert.ok(p.canStand(...p.spawn), at + ' spawn'); assert.ok(p.canStand(...p.door), at + ' door');
    const solid = p.boxes.filter(b => b.tag !== 'pen');
    for (const b of solid) assert.ok(Math.abs(b.x) + b.hw <= Wd + 0.01 && Math.abs(b.z) + b.hd <= D + 0.01, `${at} ${b.tag} inside`);
    solid.forEach((a, i) => solid.forEach((b, j) => { if (j > i) assert.ok(boxGap(a, b) > 0, `${at}: ${a.tag} in ${b.tag}`); }));
    p.blockers.forEach((c, i) => {
      for (const b of p.boxes) if (!(c.tag === 'lamp' && b.tag === 'pen')) assert.ok(ballGap(c, b) > 0, `${at}: ${c.tag} in ${b.tag}`);
      p.blockers.forEach((o, j) => { if (j > i) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > c.r + o.r, `${at}: ${c.tag} in ${o.tag}`); });
    });
    const reach = walkable(p.canStand, ...p.spawn);
    for (const b of L.beds) { assert.ok(reach.near(b.x, b.z, 1.75), `${at} bed ${b.slot}`); assert.ok(!p.canStand(b.x, b.z), 'beds are walked round'); }
    for (const t of L.trees) assert.ok(reach.near(t.x, t.z, 1.1), `${at} tree ${t.slot}`);
    const P = L.pasture; assert.ok(reach.near(P.x, P.z, 0.4), at + ' the pasture, through its gate'); assert.ok(reach.near(...L.trough, 1.2)); assert.ok(reach.near(...L.pump, 1.2)); assert.ok(reach.near(...L.gate, 0.3));
    for (const it of p.items) assert.ok(reach.near(it.x + (it.len || 0) / 2, it.z, 1.9), `${at} ${it.kind}`);
    // click to walk: into the pasture and to the last tree
    for (const [x, z] of [[P.x, P.z], [L.trees.at(-1).x, L.trees.at(-1).z + 1.2]]) { const way = pathTo(p.canStand, ...p.spawn, x, z, 0.4); assert.ok(way === null || way.length, at + ' a way'); }
    assert.ok(p.lamps.length >= 2, at + ' lamps: ' + p.lamps.length);
    assert.ok(p.zone.boxes[0].z - p.zone.boxes[0].hd >= D - 0.01, 'the house is outside the walking edge');
  }
  const area = GRIDS.map(g => { const [a, b] = Yard.yardPlan({ grid: g }).half; return a * b; }); area.reduce((a, b) => { assert.ok(b > a, 'a bigger building, a bigger yard'); return b; });
});

const stocked = grid => { const s = Shop.newShop(7, 'you', grid); for (const f of Shop.starterLayout(grid)) Shop.placeFixture(s, f.type, f.x, f.z, f.rot); assert.equal(s.fixtures.length, 2); return s; };
test('the back door: a free spot of the back wall on every floor with the starter layout, clear of stairs and shelves', () => {
  const floors = new Map(); for (const c of City.CITY_IDS) for (const p of City.buildCity(c).plots) floors.set(p.grid.join('x'), p.grid);
  for (const grid of [...floors.values(), ...GRIDS]) {
    const s = stocked(grid); if (grid[0] === 8) s.stairs = [7, 0];
    const door = Yard.backDoor(s), at = grid.join('x'); assert.equal(door?.wall, 'n', at);
    assert.ok(!Shop.occupied(s).has(door.x + ',' + door.z), at); if (s.stairs) assert.ok(Math.abs(door.x - 7) >= 2);
    assert.ok(Math.abs(door.x - s.door) <= 2, `${at}: by the aisle (${door.x}, front door ${s.door})`);
  }
  // a shelf put in front of it: it moves along; a whole wall of them: the other wall; and it never blocks placing one
  const s = stocked([12, 10]), was = Yard.backDoor(s); s.fixtures.push({ ...s.fixtures[0], id: 'a', x: was.x, z: 0, rot: 0 });
  const now = Yard.backDoor(s); assert.ok(now && now.x !== was.x && !Shop.occupied(s).has(now.x + ',' + now.z));
  for (let x = 0; x < 12; x++) s.fixtures.push({ ...s.fixtures[0], id: 'w' + x, x, z: 0, rot: 0 }); assert.equal(Yard.backDoor(s)?.wall, 'w');
});

async function start(cls = 'wrangler', race = 'hearthfolk') { const G = createGame({ seed: 11 }); await G.start({ name: 'Herder', race, cls, ruleset: 'pve' }); G.popup = null; const run = s => { for (let t = 0; t < s; t += 0.05) { G.hero.hp = G.hero.maxHp; G.step(0.05); } }; return { G, run }; }
const use = (G, kind) => { const it = G.interactables().find(i => i.kind === kind); assert.ok(it, `${kind} in ${G.mode}`); G.hero.x = it.x; G.hero.z = it.z; G.interact(it.id); return it; };

test('shop, yard, shop: by the back door, golem and basket along, and you come in where you went out', async () => {
  const { G, run } = await start(); assert.ok(G.cast(0, true).ok); run(3); assert.ok(G.pet());
  const leek = { id: 'leek', uid: 'u1', name: 'Leek', qty: 3 }; G.char.cart.slots[2] = leek;
  G.enter('town'); G.enter('shop'); assert.equal(G.mode, 'shop');
  const back = Yard.backDoor(G.shop), [bx, bz] = shopToWorld(back.x + 0.5, back.z + 0.5);
  use(G, 'yard-door'); assert.equal(G.mode, 'yard'); assert.deepEqual(G.yard.layout.spawn, [G.hero.x, G.hero.z]); assert.equal(G.yard.from, 'shop');
  assert.ok(G.pet() && Math.hypot(G.pet().x - G.hero.x, G.pet().z - G.hero.z) < 3 && G.world.canStand(G.pet().x, G.pet().z)); assert.equal(G.char.cart.slots[2], leek);
  // things of the other parts: they are asked every time
  G.yard.things.push(list => list.push({ id: 'bed0', kind: 'farm', x: 0, z: 0 })); assert.ok(G.interactables().some(i => i.id === 'bed0'));
  // walk a long way: nothing holds you back
  const L = G.yard.layout, from = [G.hero.x, G.hero.z]; G.moveTo = { x: L.trees[0].x, z: L.trees[0].z + 1.3 }; for (let t = 0; t < 12; t += 0.05) G.step(0.05); assert.ok(Math.hypot(G.hero.x - from[0], G.hero.z - from[1]) > 8, 'walked across it');
  use(G, 'house-door'); assert.equal(G.mode, 'shop'); assert.ok(Math.hypot(G.hero.x - bx, G.hero.z - bz) < 0.8, 'just inside the back door'); assert.equal(G.yard, null); assert.ok(G.pet());
  G.enter('town'); assert.equal(G.mode, 'town');
});

test('loft, yard, loft when the store is somewhere else; one door only when it is downstairs', async () => {
  const { G } = await start('hexer'); G.enter('town'); assert.equal(G.enter('loft'), 'loft');
  if (G.store?.id === G.home?.id) assert.ok(!G.interactables().some(i => i.kind === 'yard-door'), 'the shop has the door');
  const p = City.buildCity('brindlemarket').plots.find(q => q.tier === 'medium'); G.store = { ...G.store, id: p.id, grid: p.grid, city: 'brindlemarket' };
  use(G, 'yard-door'); assert.equal(G.mode, 'yard'); assert.equal(G.yard.from, 'loft'); assert.deepEqual(G.yard.grid, p.grid, 'the yard of the building the store is in'); assert.equal(G.yard.theme, 'town');
  use(G, 'house-door'); assert.equal(G.mode, 'loft'); assert.ok(G.world.canStand(G.hero.x, G.hero.z));
});

test('saved and loaded in the yard: you are back outdoors, and a fall there leaves the body at the door you came by', async () => {
  const { G, run } = await start('hexer'); const before = G.snapshot(); G.enter('shop'); G.enter('yard'); run(1);
  const snap = G.snapshot(); assert.equal(JSON.stringify(snap.char?.pos ?? snap.pos ?? null), JSON.stringify(before.char?.pos ?? before.pos ?? null)); assert.ok(!JSON.stringify(snap).includes('"yard"'));
  assert.doesNotThrow(() => G.enter('field', { zone: 'furrowfield' }));
});

test('every city has ground for it', () => { for (const c of W.CITIES) { const g = Yard.groundOf(c.id, c.race); assert.ok(g.theme && g.style, c.id); if (c.race) assert.equal(g.style, c.race); } });
