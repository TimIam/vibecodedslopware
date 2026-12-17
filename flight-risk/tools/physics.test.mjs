// node --test flight-risk/tools/physics.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCraft, stepCraft } from '../js/craft.js';
import { DT } from '../js/sim.js';

const start = { x:0, y:1800, z:0, yaw:0 };
function fly(c, seconds, controls={}, wind=[0,0]) {
  const air = {wind, lift:()=>0, groundY:0};
  const input = {roll:0, pitch:0, thrust:0, ease:0, action:false, ...controls};
  for (let i=0; i<Math.round(seconds/DT); i++) {
    stepCraft(c,input,air,DT);
    input.action = false;
    assert([c.x,c.y,c.z,c.vx,c.vy,c.vz].every(Number.isFinite));
  }
  return c;
}

test('freefall drag limits descent, tracks forward and brakes', () => {
  const dive = pitch => fly(makeCraft('skydiver', start),24,{pitch});
  const fast=dive(-1), normal=dive(0), slow=dive(1);
  assert(Math.abs(normal.vy+52)<.1);
  assert(fast.vy < normal.vy && slow.vy > normal.vy);
  assert(fast.vz < -28 && slow.vz > normal.vz);
  assert(fast.pitch < normal.pitch && normal.pitch < slow.pitch);
});

test('side input produces mirrored turns and lateral displacement', () => {
  const steer = roll => fly(fly(makeCraft('skydiver',start),5),.6,{roll});
  const left=steer(-1), right=steer(1);
  assert(left.x < -1 && right.x > 1 && Math.abs(left.x+right.x)<1e-5);
  assert(left.yaw > 0 && right.yaw < 0);
});

test('deployment takes time, then stabilizes and allows a flare', () => {
  const c = fly(makeCraft('skydiver',start),10);
  const speed = c.vy;
  fly(c,DT,{action:true});
  assert.equal(c.phase,'deploy');
  assert(Math.abs(c.vy-speed)<1);
  fly(c,5);
  assert.equal(c.phase,'canopy');
  assert(Math.abs(c.vy+4.6)<.1 && Math.abs(c.v-10)<.1);
  fly(c,.6,{pitch:1});
  assert(c.v<8 && c.vy > -4);
});

test('wind advects aircraft without changing their airspeed', () => {
  for (const kind of ['plane','glider','skydiver']) {
    const spawn = { ...start, v:kind==='plane' ? 38 : 13 };
    const still = fly(makeCraft(kind,spawn),3);
    const drift = fly(makeCraft(kind,spawn,[4,0]),3,{},[4,0]);
    assert(Math.abs(drift.x-still.x-12)<.01);
    assert(Math.abs(drift.y-still.y)<.01);
  }
});

test('runway rotation creates a climb, gliding loses energy, and a dry belt falls', () => {
  const plane = makeCraft('plane',{...start,y:0,onGround:true});
  fly(plane,6.5,{thrust:1,pitch:1});
  fly(plane,2,{thrust:1});
  assert(!plane.onGround && plane.y>1);
  const glider = fly(makeCraft('glider',{...start,v:13}),8);
  assert(glider.y < start.y && glider.v < 13);
  const belt = fly(makeCraft('jetpack',{...start,fuel:0}),1,{thrust:1});
  assert(belt.vy < -5 && belt.fuel===0);
});
