import {surface} from './waves.js';
import {tracks,onLeg,legDistance} from './courses.js';
import {recordWake,wakeAt} from './wake.js';
import {debrisImpact} from './contact.js';
export {tracks,recordWake};
export const tricks={left:'Left 360°',right:'Right 360°',up:'Front flip',down:'Back flip'};
export const recoveryTime=4.2;
const gravity=9.81;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const distance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
const heading = (p, q) => Math.atan2(q.x - p.x, p.z - q.z);
const blend = (a, b, t) => a + (b - a) * t;
const along = (p, g) => (p.x - g.x) * Math.sin(g.a) - (p.z - g.z) * Math.cos(g.a);
const across = (p, g) => (p.x - g.x) * Math.cos(g.a) + (p.z - g.z) * Math.sin(g.a);
const lateral = (p, a, d) => ({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d });

// The grid is clear of the start arch. All racers aim for gate 1.
export function spawn(track, index = 0) {
  const grid = onLeg(track.gates, 0, [0,-5,5,-10,10][index % 5], 0);
  const lead = 10 - Math.floor(index / 5) * 5;
  return {
    ...grid, z: grid.z - lead, v: 0, vx: 0, vz: 0, y: 0, vy: 0, lean: 0,
    boost: 1, boosting: false, lap: 1, next: 1, finished: false, progress: lead,
    clock:0, dx:0, dz:0, velocity:0, water:0, peak:0, bank:0, pitch:0, wash:0,
    wipe:0, slam:0, trick:'', lastTrick:'', spins:0, spin:0, flying:0, waveJump:0, wake: [], bump: 0, missed: 0, hopT: 0, ramp: false, steer: 0,
  };
}

// Signed distances to both gate planes give continuous race position, even
// when two riders take different lines across the same pair of buoys.
function progress(track, s, prev, gate) {
  const from = Math.max(0, along(s, prev)), to = Math.max(0, -along(s, gate));
  const end = s.next === 0 ? track.length : gate.at;
  s.progress = track.length * (s.lap - 1) + blend(prev.at, end, from / (from + to || 1));
}

// A reset never awards a gate. A miss costs a run-up, but avoids making a
// new racer circle back against traffic. Manual recovery cannot skip ahead.
export function recover(track, s) {
  if (s.finished || s.wipe>0) return;
  const { gates } = track, prev = gates.at(s.next - 1), gate = gates[s.next];
  const a = heading(prev, gate), d = distance(prev, gate);
  const ahead = (s.x - prev.x) * Math.sin(a) - (s.z - prev.z) * Math.cos(a);
  const spot = clamp(ahead, 0, Math.max(d - 34, 0));
  const v = Math.min(s.v, 12);
  Object.assign(s, {
    x: prev.x + Math.sin(a) * spot, z: prev.z - Math.cos(a) * spot, a,
    v, vx: Math.sin(a) * v, vz: -Math.cos(a) * v, y: 0, vy: 0, lean: 0,
    steer: 0, boosting: false, ramp: false, hopT: .6, wake: [], spin:0, trick:'', trickReady:false, wash:0, flying:0, peak:0,
  });
  progress(track, s, prev, gate);
}

function advance(track, s) {
  const { gates } = track, gate = gates[s.next], prev = gates.at(s.next - 1);
  if (along(s, gate) >= 0) {
    const error = Math.abs(across(s, gate));
    if (error > gate.w + 1) {
      s.missed = 1.4;
      recover(track, s);
      return;
    }
    s.boost = Math.min(1, s.boost + (error < gate.w * .35 ? .16 : .10));
    if (s.next === 0) {
      if (s.lap === track.laps) {
        s.finished = true;
        s.progress = track.length * track.laps;
        s.boosting = false;
        return;
      }
      s.lap++;
    }
    s.next = (s.next + 1) % gates.length;
    progress(track, s, gate, gates[s.next]);
  } else if (legDistance(s, prev, gate) > 60) {
    recover(track, s);
    s.missed = 1.4;
  } else {
    progress(track, s, prev, gate);
  }
}

// Pit Crew 2027 summer break handling, rescaled to metres. Separate the
// hull's forward and sideways velocities, so momentum lags the nose in turns.
function drive(s, { gas = 0, brake, turn = 0, boost }, dt) {
  s.lean += (turn - s.lean) * Math.min(1, dt * 5);
  s.steer += (turn - s.steer) * (1 - Math.exp(-16 * dt));
  const braking=Number(brake)||0;
  const airborne = s.y > 0 && !s.ramp;
  s.boosting = !!(boost && !brake && gas > 0 && s.boost > 0 && !airborne);
  const fx = Math.sin(s.a), fz = -Math.cos(s.a);
  const forward = s.vx * fx + s.vz * fz;
  const lateral = -s.vx * fz + s.vz * fx;
  const yawRate = (1.05 + .50 * Math.min(1, s.v / 15)) * (1+braking*.36);
  const acrossFace=s.dx*Math.cos(s.a)+s.dz*Math.sin(s.a);
  const uphill=s.dx*fx+s.dz*fz;
  const load=clamp(s.v/32,0,1.25);
  // A steep face takes purchase away from the jet. Backing off restores grip.
  const skid=airborne?0:Math.min(.46,Math.abs(acrossFace)*1.6)*load*(1-.75*braking);
  const yaw=s.steer*dt*yawRate*(airborne?.46:1-skid)
    -(airborne?0:acrossFace*dt*load*(1.35-braking));
  s.a = wrap(s.a + yaw);
  if (!airborne) {
    if (s.boosting) s.boost = Math.max(0, s.boost - .38 * dt);
    const thrust = brake ? -24*braking : gas * (s.boosting ? 37 : 21);
    const drag = .34 + .009 * Math.abs(forward) + .08 * Math.abs(s.steer);
    const vF = Math.max(0, forward + (thrust - drag * forward - 30*uphill*load) * dt);
    const vL = (lateral - vF * yaw * .62 - 36*acrossFace*load*dt) * Math.exp((-3.8+4.5*skid) * dt);
    s.vx = Math.sin(s.a) * vF + Math.cos(s.a) * vL;
    s.vz = -Math.cos(s.a) * vF + Math.sin(s.a) * vL;
  }
  s.x += s.vx * dt;
  s.z += s.vz * dt;
}

function collide(track, s) {
  for (const p of track.islands) {
    const dx = s.x - p.x, dz = s.z - p.z, r = p.r + 1.5;
    if (dx * dx + dz * dz >= r * r) continue;
    const d = Math.hypot(dx, dz);
    const nx = d ? dx / d : 1, nz = d ? dz / d : 0;
    s.x = p.x + nx * r;
    s.z = p.z + nz * r;
    const vn = s.vx * nx + s.vz * nz;
    if (vn >= 0) continue;
    s.vx = (s.vx - 1.42 * vn * nx) * .7;
    s.vz = (s.vz - 1.42 * vn * nz) * .7;
    if (vn < -3) {
      s.a = Math.atan2(s.vx, -s.vz);
      s.bump = .5;s.hit='Shore';s.slam=Math.min(1,-vn/19);
    }
  }
}

// Wake elevation contributes to heave, pitch and bank, including when
// a faster rider passes a stationary ski. Use relative velocity for launch.
function waterAt(track,s,rivals){
  const y=surface(track.waves,s.x,s.z,s.clock,s);
  s.wash=wakeAt(rivals,s.x,s.z,s);
  s.water=y+s.wash;
}
function jump(track,s,controls,dt,previousWater){
  const rise=s.velocity+s.dx*s.vx+s.dz*s.vz;
  const slope=s.dx*Math.sin(s.a)-s.dz*Math.cos(s.a);
  const sideways=s.dx*Math.cos(s.a)+s.dz*Math.sin(s.a);
  const face=Math.atan(slope), bank=Math.atan(sideways);
  if(s.y>0||s.hopT>0||controls.brake||rise<0)s.peak=0;
  else s.peak=Math.max(s.peak,rise);
  s.bank+=((s.y>0?0:bank)-s.bank)*(1-Math.exp(-dt*12));
  s.pitch+=((s.y>0?Math.atan2(s.vy,Math.max(14,s.v)):face)-s.pitch)*(1-Math.exp(-dt*14));
  if(s.y>0&&!s.ramp){
    // Ballistic height relative to the *moving* landing surface.
    s.y+=previousWater-s.water+s.vy*dt-.5*gravity*dt*dt;
    s.vy-=gravity*dt;
    s.flying+=dt;
    if(!s.spin&&tricks[controls.trick]&&s.y>.15){
      const flip=controls.trick==='up'||controls.trick==='down';
      const airtime=(s.vy+Math.sqrt(s.vy*s.vy+2*gravity*s.y))/gravity;
      if(airtime>(flip?.46:.30)){
        s.trick=controls.trick;
        s.trickTime=clamp(airtime*.82,flip?.57:.37,flip?.87:.69);
        s.spin=.001;
      }
    }
    if(s.spin)s.spin=Math.min(1,s.spin+dt/s.trickTime);
    if(s.y<=0){
      const impact=rise-s.vy;
      s.slam=clamp(impact/14,0,1);
      const crooked=Math.abs(s.steer)*.7+Math.abs(sideways)*2;
      const badSpin=s.spin>0&&s.spin<.92;
      if(track.mode!==0&&((impact>11&&crooked>.88&&s.v>28&&!controls.brake)||badSpin)){
        s.wipe=recoveryTime;s.boosting=false;s.boost*=.55;
        s.v=Math.min(s.v*.29,9);s.vx=s.v*Math.sin(s.a);s.vz=-s.v*Math.cos(s.a);s.lean=0;s.steer=0;
      }else if(s.spin>=.92){
        s.spins++;s.lastTrick=s.trick;s.boost=Math.min(1,s.boost+.35);
      }
      s.y=s.vy=s.flying=s.spin=0;s.trickReady=false;s.trick="";
      s.hopT=Math.max(.24,s.hopT);
    }
    return;
  }
  for (const ramp of track.ramps) {
    const u = along(s, ramp);
    if (u < -4 || u > 4 || Math.abs(across(s, ramp)) > ramp.w) continue;
    if (!s.ramp && (u > -2 || Math.cos(s.a - ramp.a) < .55)) continue;
    const deck=surface(track.waves||[],ramp.x,ramp.z,s.clock)+(u+4)*1.15/8;
    s.y=Math.max(.001,deck-s.water);
    s.vy = s.v * 1.15 / 8;
    s.ramp = true;
    s.rampRun=(u+4)/8;
    return;
  }
  if (s.ramp) {
    s.ramp = false;
    if (s.rampRun > .82 && s.v > 12) {
      s.vy = 1.1 + s.v * .146;
      s.trickReady=true;
      // Carry extra horizontal speed from a clean launch.
      const kick=Math.min(5,Math.max(0,48-s.v));
      s.vx+=kick*Math.sin(s.a);s.vz-=kick*Math.cos(s.a);s.v=Math.hypot(s.vx,s.vz);
      s.launchCount=(s.launchCount||0)+1;
      s.boost = Math.min(1, s.boost + .30);
      s.hopT = 1.7;
    } else s.vy = 0;
  }else{
    if(s.hopT<=0&&s.wash>.105&&rise>3.7&&s.v>15&&!controls.brake){
      s.vy=Math.min(4.1,rise*.44+.5);s.y=.045;s.hopT=.75;
    }
    // Take off on the shoulder of a substantial crest. There is no dice roll.
    if(track.mode!==0&&s.hopT<=0&&s.v>19&&s.water>.5&&s.peak>(track.mode===2?7.1:5.4)&&rise<3.9&&slope>.032&&!controls.brake){
      s.y=.045;s.vy=Math.min(5.1,1.45+s.peak*.34);
      s.waveJump++;s.hopT=.72;
    }
  }
}

// Integrate with a fixed step of 1/60 second or smaller.
export function step(track, s, controls, dt) {
  if (s.finished) return;
  s.clock=controls.clock??(s.clock+dt);
  s.slam=Math.max(0,s.slam-dt*3.8);
  if(s.wipe>0){
    s.v*=Math.exp(-3.5*dt);s.vx*=Math.exp(-3.5*dt);s.vz*=Math.exp(-3.5*dt);
    s.x+=s.vx*dt;s.z+=s.vz*dt;
    s.wipe=Math.max(0,s.wipe-dt);s.pitch*=.91;s.bank*=.91;
    waterAt(track,s,controls.rivals);
    recordWake(s,dt);
    return;
  }
  const previousWater=s.water;
  s.hopT = Math.max(0, s.hopT - dt);
  s.missed = Math.max(0, s.missed - dt);
  s.bump = Math.max(0, s.bump - dt);
  drive(s, controls, dt);
  collide(track, s);
  s.v = Math.hypot(s.vx, s.vz);
  waterAt(track,s,controls.rivals);
  jump(track,s,controls,dt,previousWater);
  debrisImpact(track,s);
  recordWake(s,dt);
  if(!s.wipe)advance(track,s);
}

// Pick a passing lane or attack the ramp, then look through the turn.
export function ai(track,s,index=1,riders=[]){
  const {gates,difficulty}=track,g=gates[s.next],q=gates[(s.next+1)%gates.length];
  const ramp=track.ramps.find(p=>p.gate===s.next&&along(s,p)<-3);
  const toGate=distance(g,s);
  let lane=[0,-3.8,3.6,-1.2][index%4]+Math.sin(g.at*.033+index+s.lap)*1.6;
  const rival=riders.find(p=>p!==s&&!p.wipe&&!p.out&&!p.finished&&distance(s,p)<16&&along(p,s)>1.5&&Math.abs(across(p,s))<2.7);
  if(rival)lane=across(rival,s)>0?-5.5:5.5;
  const debris=track.debris?.find(p=>p.gate===s.next&&along(p,s)>0&&along(p,s)<29&&Math.abs(across(p,s))<3.5);
  if(debris)lane=across(debris,s)>0?-6:6;
  const target=lateral(g,g.a,lane);
  const look=clamp(s.v*.67+along(s,g),0,24);
  const h=heading(g,q);
  target.x+=Math.sin(h)*look;
  target.z-=Math.cos(h)*look;
  if(ramp&&Math.abs(wrap(heading(s,ramp)-s.a))<1.35){
    const entry=lateral(ramp,ramp.a,[0,-2.4,2.4,0][index%4]);
    const lead=clamp(14+along(s,ramp),0,14);
    target.x=entry.x+Math.sin(ramp.a)*lead;
    target.z=entry.z-Math.cos(ramp.a)*lead;
  }
  const da=wrap(heading(s,target)-s.a),cross=s.dx*Math.cos(s.a)+s.dz*Math.sin(s.a);
  const turn=clamp(da*3.95+cross*(.48+difficulty*.11),-1,1);
  const bend=Math.abs(wrap(h-heading(gates.at(s.next-1),g)));
  const pace=32+difficulty*.92-(index%4)*.7;
  const corner=clamp((43-toGate)/36,0,1)*Math.max(0,bend-.45);
  const want=pace-Math.min(15,Math.abs(da)*6+corner*11)-Math.abs(cross)*4;
  const brake=Math.abs(da)>1.04||s.v>want+7;
  const boost=!brake&&Math.abs(da)<.22&&(ramp||toGate>44||bend<.48||rival)&&s.boost>.045&&s.v<43;
  const gas=boost?1:clamp((want*(.34+.009*want)/21)+(want-s.v)*.23,0,1);
  const trick=s.trickReady&&s.vy>4?(index%2?'right':'down'):null;
  return {turn,gas,brake,boost:!!boost,trick};
}
