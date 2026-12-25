// node --test flight-risk/tools/physics.test.mjs
// Flies each craft and checks it against what the real thing does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCraft, stepCraft, coefficients, MAX_TILT, SPECS, FLAT_HOLD } from '../js/craft.js';
import { DT, Run } from '../js/sim.js';
import { RUNWAY, TOWER } from '../js/terrain.js';

const start = { x:0, y:3000, z:0, yaw:0 }, deg = 180/Math.PI;
const flat = c => Math.hypot(c.vx,c.vz), total = c => Math.hypot(c.vx,c.vy,c.vz);
const near = (v, want, slack, what) => assert(Math.abs(v-want) <= slack, `${what}: ${v.toFixed(2)}, wanted ${want} ± ${slack}`);
const within = (v, lo, hi, what) => assert(v >= lo && v <= hi, `${what}: ${v.toFixed(2)}, wanted ${lo} to ${hi}`);
function fly(c, seconds, controls={}, env={}) {
  const air = {wind:[0,0], lift:()=>0, groundY:-1e4, ...env};
  for (let i=0; i<Math.round(seconds/DT); i++) {
    const want = typeof controls === 'function' ? controls(c,i*DT) : controls;
    stepCraft(c,{roll:0, pitch:0, thrust:0, ease:0, ...want, action:!!want.action && i===0},air,DT);
    assert([c.x,c.y,c.z,c.vx,c.vy,c.vz,c.pitch,c.bank,c.yaw].every(Number.isFinite));
  }
  return c;
}
const hold = (v) => Math.max(-1,Math.min(1,v));
const open = (controls) => { const c = fly(makeCraft('skydiver',start),12); fly(c,DT,{action:true}); return fly(c,16,controls); };

// ── Wings ──────────────────────────────────────────────────────
test('lift grows with angle of attack, peaks at the stall and falls off past it', () => {
  for (const s of [SPECS.glider,SPECS.plane]) {
    const at = (a,stall=0) => coefficients(s,a,stall)[0];
    assert(at(.05) < at(.15) && at(.15) < at(s.stallAt));
    near(at(s.stallAt),s.clMax,.01,'peak lift');
    assert(at(s.stallAt+.1,1) < .75*s.clMax);
    assert(coefficients(s,s.stallAt+.1,1)[1] > 2*coefficients(s,s.stallAt)[1]);
  }
});

test('hands off, the hang glider trims well above its stall and glides about 9 to 1', () => {
  const c = fly(makeCraft('glider',{...start,v:11}),60);
  near(c.v,11,.3,'trim speed');
  assert(c.v > 1.25*SPECS.glider.vs);
  within(flat(c)/-c.vy,8,10,'glide ratio');
  within(-c.vy,.9,1.4,'sink');
  // A dive or a zoom comes back to the same speed, without a porpoise.
  fly(c,2.5,{pitch:-1});
  assert(c.v > 17);
  fly(c,12);
  near(c.v,11,.8,'speed after a dive');
  let least=99, most=0;
  fly(c,15,() => { least=Math.min(least,c.v); most=Math.max(most,c.v); return {}; });
  assert(most-least < 1);
});

test('height and speed are traded, never created', () => {
  for (const [kind,v] of [['glider',11],['plane',40]]) {
    const c = makeCraft(kind,{...start,v});
    const energy = () => c.y + total(c)**2/19.62;
    let last = energy();
    fly(c,40,(_,t) => {
      const now = energy();
      assert(now <= last+1e-4, `${kind} gained energy at ${t.toFixed(1)} s`);
      last = now;
      return { roll:Math.sin(t*.9), pitch:Math.sin(t*1.7) };
    });
  }
});

test('a steep turn is banked to match, costs height and tightens with bank', () => {
  for (const [kind,v] of [['glider',11],['plane',40]]) {
    const c = fly(makeCraft(kind,{...start,v,throttle:.5}),5), straight = -c.vy;
    fly(c,6,{roll:1});
    const before = Math.atan2(-c.vx,-c.vz), bank = c.bank;
    fly(c,.5,{roll:1});
    const turned = Math.atan2(-c.vx,-c.vz)-before, rate = Math.abs(Math.atan2(Math.sin(turned),Math.cos(turned)))/.5;
    near(Math.atan(rate*flat(c)/9.81)*deg,bank*deg,9,`${kind} bank for its turn rate`);
    if (kind === 'glider') assert(-c.vy > straight*1.4);
  }
});

test('the nose and the path are different things', () => {
  const level = v => fly(makeCraft('plane',{...start,v,throttle:.4}),40,c => ({
    pitch:hold(-c.vy*.3), thrust:c.v<v-.3 ? 1 : 0, ease:c.v>v+.3 ? 1 : 0 }));
  const slow = level(26), fast = level(56);
  near(slow.gamma*deg,0,1.5,'slow path'); near(fast.gamma*deg,0,1.5,'fast path');
  assert(slow.pitch*deg > 7 && fast.pitch*deg < 1.5);
  // Pulling swings the nose first and the path follows.
  const c = fly(makeCraft('plane',{...start,v:40,throttle:.5}),2);
  fly(c,.5,{pitch:1});
  assert(c.pitch-c.gamma > .08);
});

test('power climbs, idle glides, and the Gull holds level only while it has the speed', () => {
  const climb = fly(makeCraft('plane',{...start,v:36,throttle:1}),40,c => ({pitch:hold(((c.v-36)*.03-c.gamma)*4)}));
  within(climb.vy,3.5,7,'climb rate');
  const cruise = fly(makeCraft('plane',{...start,v:50,throttle:1}),90);
  within(cruise.v,52,68,'top speed'); near(cruise.vy,0,.3,'level');
  const idle = fly(makeCraft('plane',{...start,v:36,throttle:0}),60);
  within(flat(idle)/-idle.vy,7,10.5,'idle glide ratio');
  assert(idle.v > 1.15*SPECS.plane.vs && idle.stall < .05);
});

test('stick held back mushes and stalls, and letting go recovers', () => {
  for (const [kind,v] of [['glider',11],['plane',32]]) {
    const c = makeCraft(kind,{...start,v});
    let stalled=false, slowest=99;
    fly(c,14,() => { stalled ||= c.stall>.5; slowest=Math.min(slowest,c.v); assert(Math.abs(c.pitch)<.75); return {pitch:1}; });
    assert(stalled, `${kind} never stalled`);
    assert(slowest < SPECS[kind].vs);
    fly(c,10);
    assert(c.stall < .05 && c.v > 1.15*SPECS[kind].vs, `${kind} did not recover`);
  }
});

test('ground effect stretches the float', () => {
  const skim = groundY => { const c = makeCraft('plane',{...start,y:1,v:30}); return fly(c,4,k => ({pitch:hold(-k.vy*.8)}),{groundY}).v; };
  assert(skim(0) > skim(-500)+.3);
});

test('the takeoff run ends when the wing can carry the weight', () => {
  const c = makeCraft('plane',{...start,y:0,onGround:true});
  let t=0;
  while (c.onGround && t<40) { fly(c,DT,{thrust:1,pitch:c.v>23 ? 1 : 0},{groundY:0}); t+=DT; }
  within(Math.hypot(c.x,c.z),80,260,'takeoff run');
  within(c.v/SPECS.plane.vs,1,1.35,'liftoff over stall speed');
  fly(c,4,{thrust:1},{groundY:0});
  within(c.y,2,20,'height four seconds later, hands off');
  // It won't fly without the speed, however hard you pull.
  const slow = fly(makeCraft('plane',{...start,y:0,onGround:true}),4,{thrust:1,pitch:1},{groundY:0});
  assert(slow.onGround);
});

test('wind advects aircraft without changing their airspeed', () => {
  for (const kind of ['plane','glider','skydiver']) {
    const spawn = { ...start, v:kind==='plane' ? 38 : 13 };
    const still = fly(makeCraft(kind,spawn),3), drift = fly(makeCraft(kind,spawn,[4,0]),3,{},{wind:[4,0]});
    near(drift.x-still.x,12,.01,`${kind} drift`);
    near(drift.y,still.y,.01,`${kind} height`);
  }
});

test('rising air lifts a circling glider', () => {
  const c = fly(makeCraft('glider',{...start,v:11}),30,{roll:.8},{lift:()=>4});
  assert(c.y > start.y+40);
});

// ── Rocket belt ────────────────────────────────────────────────
test('the belt leans to go, leans to stop, and falls when dry', () => {
  const level = c => c.vy<0 ? {thrust:1} : {ease:1};
  const c = fly(makeCraft('jetpack',{...start,fuel:1e6}),10,k => ({...level(k),pitch:-1}));
  within(flat(c),12,20,'full lean speed');
  assert(c.pitch > .35);
  let t=0;
  while (flat(c)>1.5 && t<12) { fly(c,DT,level); if (t>.6 && t<1) assert(c.pitch<-.1,'leans back to brake'); t+=DT; }
  within(t,2,7,'time to stop');
  const dry = fly(makeCraft('jetpack',{...start,fuel:0}),1,{thrust:1});
  within(dry.vy,-9.7,-9,'a second of falling');
  // Full burn can undo a fall as fast as no burn makes one.
  const save = fly(makeCraft('jetpack',start),2); const fell=-save.vy;
  fly(save,2.4,{thrust:1});
  assert(fell>10 && save.vy>0);
});

test('the belt banks into a turn and its path comes round with it', () => {
  const level = c => c.vy<0 ? {thrust:1} : {ease:1};
  const c = fly(makeCraft('jetpack',{...start,fuel:1e6}),6,k => ({...level(k),pitch:-1}));
  fly(c,2,k => ({...level(k),pitch:-1,roll:1}));
  assert(c.bank > .2);
  const path = Math.atan2(-c.vx,-c.vz);
  assert(path < -.5 && path-c.yaw < .9);
});

// ── Freefall ───────────────────────────────────────────────────
function drop(controls, ticks=23, yaw=0, wind=[0,0]) {
  const c = makeCraft('skydiver',{...start,vz:0,vx:0,yaw},wind);
  fly(c,ticks*DT,controls,{wind});
  const pose = [c.tiltForward,c.tiltRight,c.yaw];
  fly(c,30,{},{wind});
  assert.deepEqual([c.tiltForward,c.tiltRight,c.yaw],pose);
  return c;
}

test('belly, track and head-down fall at real speeds', () => {
  const belly = drop({});
  near(-belly.vy,54,.5,'belly');
  const track = drop({pitch:-1});
  within(flat(track)/-track.vy,.9,1.25,'tracking glide ratio');
  within(-track.vy,36,48,'tracking fall');
  for (const controls of [{pitch:-1},{pitch:1},{roll:-1},{roll:1},{pitch:-1,roll:-1}]) {
    const dive=drop(controls,360);
    near(Math.hypot(dive.tiltForward,dive.tiltRight),MAX_TILT,1e-6,'tilt limit');
    within(-dive.vy,75,85,'head down');
    assert.equal(dive.yaw,0);
  }
  // Most of terminal speed arrives in the first ten seconds, about 450 m down.
  const c = fly(makeCraft('skydiver',start),10);
  within(-c.vy,44,52,'ten second fall');
  within(start.y-c.y,280,420,'ten second drop');
});

test('release holds all four tilts without yaw and each glides toward its low side', () => {
  const w=drop({pitch:-1}), s=drop({pitch:1}), a=drop({roll:-1}), d=drop({roll:1});
  assert(w.vz < -35 && s.vz > 35 && a.vx < -35 && d.vx > 35);
  near(w.vx,0,1e-9,'straight'); near(d.vz,0,1e-9,'straight');
  near(w.vy,d.vy,1e-9,'same fall');
  const rotated=drop({roll:1},23,Math.PI/2);
  near(rotated.vz,w.vz,1e-6,'turned');
  const diagonal=drop({pitch:-1,roll:1});
  near(diagonal.vy,w.vy,1e-6,'diagonal'); near(diagonal.vx,-diagonal.vz,1e-6,'diagonal');
});

test('a counter-tilt stops at flat, and only a fresh press or a held beat reverses the glide', () => {
  const c=drop({pitch:-1});
  fly(c,40*DT,{pitch:1});
  near(c.tiltForward,0,1e-9,'stops at flat');
  fly(c,DT);
  fly(c,23*DT,{pitch:1});
  fly(c,6);
  assert(c.vz>0);
  const held=drop({pitch:-1});
  fly(held,(23+FLAT_HOLD/DT+23)*DT,{pitch:1});
  assert(held.tiltForward<-.3,'held through the detent');
  // Flat, a jumper still carrying a track drifts on and slows, as drag allows.
  const flat=drop({pitch:-1}), before=-flat.vz;
  fly(flat,40*DT,{pitch:1}); fly(flat,5);
  assert(-flat.vz<before*.6 && -flat.vz>0);
});

test('tilt glides gently at a few degrees and tracks near 1:1 around 40', () => {
  const at = ticks => { const c=drop({pitch:-1},ticks); return flat(c)/-c.vy; };
  within(at(6),.1,.3,'nine degrees'); within(at(27),.9,1.2,'forty degrees');
});

test('wind carries a falling jumper at its own speed', () => {
  const still=drop({}), windy=drop({},23,0,[3,0]);
  near(windy.vx-still.vx,3,.05,'drift with the wind');
});

test('the jumper leaves at the speed of the plane and is thrown forward', () => {
  const c = makeCraft('skydiver',start);
  near(flat(c),38,.1,'exit speed'); assert.equal(c.vy,0);
  fly(c,20);
  within(-c.z,180,330,'forward throw');
  assert(flat(c) < 4);
});

// ── Parachute ──────────────────────────────────────────────────
test('opening takes a few seconds, pulls under five g and never swoops up hard', () => {
  for (const controls of [{},{roll:1},{pitch:1},{pitch:-1},{roll:-1,pitch:1}]) {
    const c = drop(controls);
    let peak=0, t=0;
    fly(c,DT,{action:true});
    assert.equal(c.phase,'deploy');
    while (c.phase==='deploy' && t<5) {
      const v=[c.vx,c.vy,c.vz]; fly(c,DT); t+=DT;
      peak=Math.max(peak,Math.hypot(c.vx-v[0],c.vy-v[1]+9.81*DT,c.vz-v[2])/DT/9.81);
    }
    within(t,1.8,4,'opening time'); within(peak,2,5,'opening shock');
    fly(c,5);
    assert(c.vy<-1 && c.vy>-9 && flat(c)<16);
    fly(c,8);
    near(-c.vy,4,.5,'sink'); near(flat(c),10.4,.6,'forward speed');
  }
});

test('the canopy dives in a turn, at the bank the turn needs', () => {
  const c = open({}), sink=-c.vy;
  fly(c,5,{roll:1});
  assert(-c.vy > sink*1.3);
  const before=c.yaw; fly(c,.5,{roll:1});
  near(Math.atan(Math.abs(c.yaw-before)/.5*flat(c)/9.81)*deg,c.bank*deg,9,'bank');
});

test('a flare works once, close to the ground', () => {
  const landing = h => { const c = open({}); c.y = h+6; while (c.y>0) fly(c,DT,{pitch:c.y<h ? 1 : 0}); return -c.vy; };
  const none = landing(0), good = landing(2.2), early = landing(7);
  assert(good < 2 && none > 3.4 && early > 3, `none ${none.toFixed(1)}, good ${good.toFixed(1)}, early ${early.toFixed(1)}`);
  const brakes = open({pitch:1});
  within(flat(brakes),4.5,8,'braked forward speed'); within(-brakes.vy,2.5,4.5,'braked sink');
});

// ── Arrivals ───────────────────────────────────────────────────
const attempt = (craft, at, input, seconds=40) => {
  const run = new Run({id:'t',free:true,craft,start:at,wind:[0,0],rings:[],limit:1e9});
  for (let i=0; i<seconds/DT && ['fly','rollout'].includes(run.state); i++) run.step({roll:0,pitch:0,thrust:0,ease:0,action:false,...input?.(run.craft)});
  return run;
};

test('hillsides and walls are solid', () => {
  for (const [craft,at] of [['glider',{x:240,z:-300,y:260,yaw:0,v:12}],['plane',{x:240,z:-150,y:200,yaw:0,v:32,throttle:.5}]]) {
    const run = attempt(craft,at);
    assert.equal(run.state,'crash',`${craft} into the mountain`);
  }
  const wall = attempt('jetpack',{x:TOWER[0]-60,z:TOWER[1],y:40,yaw:-Math.PI/2},c => ({pitch:-1,thrust:c.y<40 ? 1 : 0,ease:1}));
  assert.equal(wall.state,'crash');
  assert(wall.craft.y < 45, 'not lifted onto the roof');
});

test('the plane rolls off an edge instead of floating, and can land and stop', () => {
  const run = attempt('plane',{x:RUNWAY.x-RUNWAY.len/2-60,z:RUNWAY.z,y:RUNWAY.h+9,yaw:-Math.PI/2,v:28},c => ({pitch:hold((((c.y-RUNWAY.h<4) ? -.02 : -.09)-c.gamma)*5)}),60);
  assert.equal(run.touch?.kind,'runway');
  assert(run.touch.sink < 2);
  assert(Math.abs(run.craft.x-run.touch.x) < 260 && run.craft.v < 1, 'stops on the runway');
});

// ── Landing gear ───────────────────────────────────────────────
// Down the last few metres onto the runway at a set slope, with a set bank held till the wheels touch.
function arrive({ gamma=-.05, flare=-.02, roll=0, v=28 }) {
  const run = new Run({id:'t',craft:'plane',start:{x:RUNWAY.x-RUNWAY.len/2+80,z:RUNWAY.z,y:RUNWAY.h+5,yaw:-Math.PI/2,v,gamma,throttle:0},
    wind:[0,0],rings:[],target:{kind:'runway',r:160},par:60,limit:200,weights:{land:25,soft:20,time:15}});
  const c = run.craft, hits = [];
  for (let i=0; i<60*40 && ['fly','rollout'].includes(run.state); i++) {
    run.step({roll:run.touch ? 0 : roll,pitch:c.onGround ? 0 : hold((((c.y-RUNWAY.h<3) ? flare : gamma)-c.gamma)*5),thrust:0,ease:1,action:false});
    for (const e of run.events.splice(0)) if (e.wheel) hits.push({id:e.wheel,bank:c.bank,yaw:c.yaw+Math.PI/2,t:run.t});
  }
  return { run, hits };
}

test('the mains take a gentle arrival and it settles onto the nosewheel', () => {
  const { run, hits } = arrive({});
  assert.equal(run.state,'done');
  assert.deepEqual(hits.slice(0,2).map(h => h.id).sort(),['L','R']);
  assert.equal(run.touch.bounces,0);
});

test('a firm arrival bounces, and a hard one takes the gear off', () => {
  const firm = arrive({gamma:-.09,flare:-.09});
  assert.equal(firm.run.state,'done');
  assert(firm.run.touch.bounces >= 1, 'bounced');
  const hard = arrive({gamma:-.2,flare:-.2});
  assert.equal(hard.run.state,'crash');
});

test('one wheel first throws the other down and drags the nose its way', () => {
  for (const side of [-1,1]) {
    const { run, hits } = arrive({roll:.2*side});
    assert.equal(run.state,'done');
    const first = hits[0], other = hits.find(h => h.id === (side < 0 ? 'R' : 'L'));
    assert.equal(first.id,side < 0 ? 'L' : 'R');
    assert(Math.sign(first.bank) === side && Math.abs(first.bank) > .1, 'touched banked');
    assert(other && other.t-first.t < .5 && Math.abs(other.bank) < .05, 'rolled onto the other wheel');
    // Yaw grows to the left (+) when the left tyre drags.
    assert((other.yaw-first.yaw)*-side > .005, 'dragged toward the first wheel');
  }
});

test('a dropped wing on the runway is a wingtip strike', () => {
  const { run } = arrive({roll:-1});
  assert.equal(run.state,'crash');
});
