// node --test flight-risk/tools/physics.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCraft, stepCraft, MAX_TILT } from '../js/craft.js';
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

function drop(controls, ticks=23, yaw=0, wind=[0,0]) {
  const c = makeCraft('skydiver',{...start,y:3000,vz:0,vx:0,yaw},wind);
  fly(c,ticks*DT,controls,wind);
  const pose = [c.tiltForward,c.tiltRight,c.yaw];
  fly(c,26,{},wind);
  assert.deepEqual([c.tiltForward,c.tiltRight,c.yaw],pose);
  return c;
}

test('release holds all four tilts without yaw and each glides toward its low side', () => {
  const w=drop({pitch:-1}), s=drop({pitch:1}), a=drop({roll:-1}), d=drop({roll:1});
  assert(w.vz < -35 && s.vz > 35 && a.vx < -35 && d.vx > 35);
  assert.equal(w.vx,0);
  assert.equal(d.vz,0);
  assert.equal(w.yaw,0);
  assert.equal(d.yaw,0);
  assert.equal(w.vy,d.vy);
  assert(w.vz/w.vy > 1.2);
  const rotated=drop({roll:1},23,Math.PI/2);
  assert(Math.abs(rotated.vz-w.vz)<1e-6);
});

test('diagonals tilt at the same rate and holding stops before a flip', () => {
  const diagonal=drop({pitch:-1,roll:1}), straight=drop({pitch:-1});
  assert(Math.abs(diagonal.vy-straight.vy)<1e-6);
  assert(Math.abs(diagonal.vx+diagonal.vz)<1e-6 && diagonal.vx>25);
  const flat=drop({});
  assert(Math.abs(flat.vy+43)<.1 && straight.vy>flat.vy);
  for (const controls of [{pitch:-1},{pitch:1},{roll:-1},{roll:1},{pitch:-1,roll:-1}]) {
    const dive=drop(controls,360);
    assert(Math.abs(Math.hypot(dive.tiltForward,dive.tiltRight)-MAX_TILT)<1e-6);
    assert(dive.vy < -75 && dive.vy > -82);
    assert.equal(dive.yaw,0);
  }
});

test('a counter-tilt levels out, then reverses the glide', () => {
  const c=drop({pitch:-1});
  fly(c,23*DT,{pitch:1});
  assert(Math.abs(c.tiltForward)<1e-6);
  fly(c,23*DT,{pitch:1});
  fly(c,6);
  assert(c.vz>0);
});

test('a crosswind changes ground track and a gust changes the airflow', () => {
  const calm=drop({pitch:-1}), windy=drop({pitch:-1},23,0,[5,0]);
  assert(Math.abs(windy.vx-calm.vx-5)<1e-6);
  assert(Math.abs(windy.vy-calm.vy)<1e-6);
  fly(calm,1,{},[5,0]);
  assert(calm.vx>0 && calm.vx<5);
});

test('canopy takes up the load gradually from a glide in any direction', () => {
  for (const controls of [{roll:1},{pitch:1},{pitch:-1},{roll:-1,pitch:1}]) {
    const c = drop(controls);
    const {vx,vz} = c;
    fly(c,DT,{action:true});
    assert(Math.hypot(c.vx-vx,c.vz-vz)<.25);
    fly(c,2);
    assert.equal(c.phase,'canopy');
    assert(Math.hypot(c.vx,c.vz+10)<4);
  }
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
