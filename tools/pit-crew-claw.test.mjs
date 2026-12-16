// Run with node tools/pit-crew-claw.test.mjs
import assert from 'node:assert/strict';
import { crane, makeHeap } from '../pit-crew-2027/js/minigames/crane.js';

const session = () => ({ tokens: 1, won: [], heap: makeHeap() });
{
  const s=session(), c=crane(s,()=>{},()=>.97);
  c.aim(20,-15);
  for(let i=0;i<539;i++)c.update(1/60);
  assert.equal(s.tokens,1);
  c.update(1/60);
  assert.equal(c.phase,'lower');
  assert.equal(s.tokens,0);
  for(let i=0;i<400;i++)c.update(1/60);
  assert.deepEqual([c.phase,c.x,c.z,c.seconds],['aim',-17,0,9]);
}
function attempt(s, random, x, z, cancel) {
  const c = crane(s, () => {}, random);
  const colors = s.heap.map((p) => p.color);
  c.aim(x, z);
  c.drop();
  for (let i = 0; i < 400 && c.phase !== 'aim'; i++) {
    c.update(1 / 60);
    if (c.held && cancel) c.reset();
    if (c.held) assert.equal(c.held.color, colors[c.held.id]);
  }
  assert.equal(c.phase, 'aim');
  assert.equal(s.tokens, 0);
  assert.equal(new Set([...s.heap, ...s.won].map((p) => p.id)).size, colors.length);
  c.drop();
  assert.equal(c.phase, 'aim', 'no play without tokens');
}
for (const index of [20, 24, 28]) {
  const s = session(),
    p = s.heap[index];
  attempt(s, () => 0, p.x, p.z);
  assert.equal(s.won[0], p, 'the depth axis must select the correct row');
}
for (const cancel of [false, true]) {
  const s = session();
  attempt(s, () => 0.95, -17, 0, cancel);
  assert.equal(s.won.length, 0);
}

// The old machine delivered 1267 of 1500 uniformly aimed drops.
let seed = 89,
  wins = 0;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const n = 12000;
for (let i = 0; i < n; i++) {
  const s = session();
  attempt(s, random, -60 + random() * 86, -31 + random() * 62);
  wins += s.won.length;
}
assert.ok(Math.abs(wins / n - (0.25 * 1267) / 1500) < 0.01);
console.log(wins, 'deliveries in', n, 'attempts');
