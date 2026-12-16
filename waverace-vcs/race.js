import {surface} from './waves.js';
// WaveRace VCS • metres, seconds, yaw clockwise from -Z.
// Each row of chart coordinates describes a buoy gate. Jump locations are
// [preceding gate, offset to starboard, fraction of straight].
const charts = [
  ['Palm Cove', 'tropical', 'day', 1, [
    [0,0],[0,-90],[0,-176],[33,-248],[112,-291],[198,-288],[268,-246],
    [296,-172],[288,-90],[257,-12],[249,68],[211,143],[134,181],
    [52,161],[8,95],
  ], [[1,0,.46],[6,5,.46],[10,-4,.44]]],

  ['Marina Mile', 'port', 'sunset', 1, [
    [0,0],[0,-91],[-24,-177],[-86,-232],[-173,-240],[-264,-238],
    [-345,-206],[-378,-134],[-353,-58],[-284,-17],[-213,14],
    [-171,81],[-150,162],[-89,201],[-24,168],[-1,89],
  ], [[0,5,.62],[4,-3,.45],[9,0,.44]]],

  ['Pine Sound', 'alpine', 'day', 2, [
    [0,0],[0,-84],[20,-156],[91,-197],[161,-230],[205,-298],
    [279,-328],[347,-291],[365,-212],[323,-141],[259,-96],[237,-28],
    [257,53],[239,125],[173,166],[93,164],[24,145],[0,79],
  ], [[0,0,.68],[3,5,.44],[9,-5,.5],[14,2,.45]]],

  ['Sundial Bay', 'tropical', 'sunset', 2, [
    [0,0],[0,-91],[-30,-163],[-96,-207],[-131,-278],[-186,-324],
    [-260,-311],[-302,-247],[-284,-171],[-224,-121],[-174,-59],
    [-190,16],[-238,79],[-231,146],[-170,193],[-85,200],[-17,155],[1,81],
  ], [[0,4,.6],[3,-4,.45],[8,0,.5],[14,4,.43]]],

  ['Caldera', 'volcanic', 'day', 3, [
    [0,0],[0,-85],[-17,-163],[14,-235],[82,-277],[165,-295],
    [244,-264],[303,-205],[324,-125],[293,-58],[236,-52],[195,-112],
    [137,-140],[86,-104],[94,-31],[137,41],[145,113],[89,156],[24,140],[0,78],
  ], [[0,-3,.66],[4,4,.49],[7,1,.43],[14,-4,.47]]],

  ['Neon Docks', 'port', 'dusk', 3, [
    [0,0],[0,-90],[0,-173],[-42,-232],[-119,-238],[-197,-225],
    [-269,-252],[-340,-228],[-369,-156],[-366,-73],[-332,-11],
    [-265,10],[-207,-35],[-139,-22],[-121,42],[-155,104],[-155,176],
    [-97,213],[-28,182],[0,99],
  ], [[1,-4,.42],[4,6,.45],[8,0,.46],[18,-4,.41]]],

  ['Glacier Pass', 'alpine', 'sunset', 4, [
    [0,0],[0,-77],[33,-142],[16,-211],[-33,-266],[-29,-332],
    [37,-370],[107,-353],[157,-295],[171,-220],[229,-177],[297,-198],
    [365,-166],[380,-99],[335,-43],[260,-34],[189,-56],[142,-14],
    [170,51],[153,117],[99,159],[32,140],[0,78],
  ], [[0,3,.64],[3,-3,.43],[8,0,.45],[15,5,.45],[21,-3,.46]]],

  // Two passes across the same channel. Launch across on lap traffic.
  ['Crosscurrent', 'tropical', 'day', 4, [
    [0,0],[0,-84],[45,-145],[113,-163],[179,-146],[218,-89],[218,-18],
    [184,55],[131,111],[77,164],[17,224],[-36,278],[-42,352],[10,414],
    [79,436],[155,420],[204,357],[212,289],[182,221],[130,165],[73,109],[17,62],
  ], [[0,2,.61],[8,0,.19],[11,4,.46],[16,-3,.45]]],

  ['Lava Circuit', 'volcanic', 'sunset', 5, [
    [0,0],[0,-78],[-33,-135],[-96,-153],[-136,-203],[-118,-270],
    [-54,-292],[7,-264],[66,-282],[102,-342],[168,-360],[224,-323],
    [218,-255],[159,-210],[118,-159],[142,-99],[211,-90],[277,-123],
    [339,-109],[365,-43],[323,17],[240,28],[166,6],[124,54],[108,120],[44,139],[0,84],
  ], [[0,-3,.6],[4,4,.46],[12,0,.46],[20,-3,.44],[25,3,.41]]],

  ['Night Shift', 'port', 'dusk', 5, [
    [0,0],[0,-90],[29,-151],[93,-178],[135,-233],[113,-293],
    [46,-311],[-13,-274],[-71,-292],[-124,-338],[-192,-337],
    [-240,-285],[-228,-216],[-159,-196],[-106,-156],[-117,-98],
    [-183,-69],[-254,-85],[-318,-66],[-347,1],[-312,60],[-251,66],
    [-198,20],[-135,32],[-114,94],[-65,147],[-9,127],[1,70],
  ], [[0,3,.58],[6,0,.46],[12,-4,.44],[16,3,.4],[24,0,.43]]],
];

const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const distance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
const heading = (p, q) => Math.atan2(q.x - p.x, p.z - q.z);
const blend = (a, b, t) => a + (b - a) * t;
const along = (p, g) => (p.x - g.x) * Math.sin(g.a) - (p.z - g.z) * Math.cos(g.a);
const across = (p, g) => (p.x - g.x) * Math.cos(g.a) + (p.z - g.z) * Math.sin(g.a);
const lateral = (p, a, d) => ({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d });

function onLeg(gates, i, offset, t) {
  const p = gates[i], q = gates[(i + 1) % gates.length], a = heading(p, q);
  const point = { x: blend(p.x, q.x, t), z: blend(p.z, q.z, t) };
  return { ...lateral(point, a, offset), a };
}

function legDistance(p, g, q) {
  const dx = q.x - g.x, dz = q.z - g.z;
  const t = clamp(((p.x - g.x) * dx + (p.z - g.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - g.x - dx * t, p.z - g.z - dz * t);
}

// A stable chart seed keeps scenery and collision volumes identical on all clients.
function shores(gates, seed) {
  const islands = [];
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  function plant(i, side, r, t, gap) {
    const g = gates[i], q = gates[(i + 1) % gates.length];
    const { x, z } = onLeg(gates, i, side * (r + Math.max(g.w, q.w) + gap), t);
    const island = { x, z, r, seed: Math.floor(rand() * 1000000) };
    if (islands.some(p => distance(p, island) < p.r + r + 6)) return;
    for (let j = 0; j < gates.length; j++) {
      const a = gates[j], b = gates[(j + 1) % gates.length];
      if (legDistance(island, a, b) < Math.max(a.w, b.w) + r + 3) return;
    }
    islands.push(island);
  }
  plant(0, -1, 24, .42, 4);
  plant(0, 1, 19, .79, 6);
  plant(1, -1, 30, .53, 9);
  for (let k = 0; k < 240 && islands.length < 28; k++) {
    plant(k % gates.length, rand() < .5 ? -1 : 1, 9 + rand() * 26, rand(), 4 + rand() * (k < 35 ? 14 : 70));
  }
  return islands;
}

export const tracks = charts.map(([name, theme, sky, difficulty, points, jumps], index) => {
  const gates = points.map(([x,z], i) => ({ x, z, w: i === 0 ? 22 : 23 - 2 * difficulty }));
  let length = 0;
  gates.forEach((g, i) => {
    const prev = gates[(i + gates.length - 1) % gates.length], next = gates[(i + 1) % gates.length];
    const a = heading(prev, g);
    g.a = i === 0 ? 0 : wrap(a + wrap(heading(g, next) - a) / 2);
    g.at = length;
    length += distance(g, next);
  });
  const ramps = jumps.map(([i, offset, t]) => ({ ...onLeg(gates, i, offset, t), w: 5 }));
  return { name, theme, sky, difficulty, laps: 2, gates, length, ramps, islands: shores(gates, index + 27) };
});

// The grid is clear of the start arch. All racers aim for gate 1.
export function spawn(track, index = 0) {
  const grid = onLeg(track.gates, 0, [0,-5,5,-10,10][index % 5], 0);
  const lead = 10 - Math.floor(index / 5) * 5;
  return {
    ...grid, z: grid.z - lead, v: 0, vx: 0, vz: 0, y: 0, vy: 0, lean: 0,
    boost: 1, boosting: false, lap: 1, next: 1, finished: false, progress: lead,
    clock:0, dx:0, dz:0, velocity:0, water:0, peak:0, bank:0, pitch:0, wash:0,
    wipe:0, spins:0, spin:0, flying:0, waveJump:0, wake: [], bump: 0, missed: 0, hopT: 0, ramp: false, steer: 0,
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
    steer: 0, boosting: false, ramp: false, hopT: .6, wake: [], spin:0, trickReady:false, wash:0, flying:0, peak:0,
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
  const airborne = s.y > 0 && !s.ramp;
  s.boosting = !!(boost && !brake && gas > 0 && s.boost > 0 && !airborne);
  const fx = Math.sin(s.a), fz = -Math.cos(s.a);
  const forward = s.vx * fx + s.vz * fz;
  const lateral = -s.vx * fz + s.vz * fx;
  const yawRate = (1.05 + .50 * Math.min(1, s.v / 15)) * (brake ? 1.36 : 1);
  const acrossFace=s.dx*Math.cos(s.a)+s.dz*Math.sin(s.a);
  const uphill=s.dx*fx+s.dz*fz;
  const load=clamp(s.v/32,0,1.25);
  // A steep face takes purchase away from the jet. Backing off restores grip.
  const skid=airborne?0:Math.min(.46,Math.abs(acrossFace)*1.6)*load*(brake?.25:1);
  const yaw=s.steer*dt*yawRate*(airborne?.46:1-skid)
    -(airborne?0:acrossFace*dt*load*(brake?.35:1.35));
  s.a = wrap(s.a + yaw);
  if (!airborne) {
    if (s.boosting) s.boost = Math.max(0, s.boost - .38 * dt);
    const thrust = brake ? -24 : gas * (s.boosting ? 37 : 21);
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
      s.bump = .5;
    }
  }
}

// Summer Break v19, lagoon.js: leave points at the stern and let the
// two crests expand and decay. In metres, the hull crosses its wake
// at a speed relative to that expanding front, even after a turn.
export function recordWake(s, dt) {
  const wake = s.wake;
  for (const p of wake) p.age += dt;
  while (wake.length && wake.at(-1).age > 1.7) wake.pop();
  if (s.v < 2 || s.out || s.finished) return;
  const last = wake[0];
  if (last && distance(s,last) < .65) return;
  if (last && distance(s,last) > 10) wake.length = 0;
  wake.unshift({x:s.x, z:s.z, a:s.a, y:s.y, age:0, v:s.v});
}

export function crest(p) {
  return .66 + p.age * 6.8;
}

function hop(s, rivals, dt) {
  s.wash*=Math.exp(-dt*7);
  if (!rivals) return;
  let lift = 0;
  for (const other of rivals) {
    if (other.out) continue;
    for (const p of other.wake || []) {
      if (p.age < (other === s ? 1.5 : .18) || p.y > .4 || p.v < 15) continue;
      const dx=s.x-p.x, dz=s.z-p.z;
      if (Math.abs(dx)>15 || Math.abs(dz)>15) continue;
      const c=Math.cos(p.a), q=Math.sin(p.a);
      if (Math.abs(dx*q-dz*c)>1.4) continue;
      const side=dx*c+dz*q;
      const u=Math.abs(Math.abs(side)-crest(p))/(1+p.age*.34);
      if (u>=.65) continue;
      const height=.46 * Math.min(1,p.v/29) * Math.exp(-p.age*.49) * (1-u*u)**2;
      const crossing=Math.abs((s.vx*c+s.vz*q)*Math.sign(side)-6.8);
      s.wash=Math.max(s.wash,height*.68);
      if (crossing>5 && s.hopT<=0 && s.v>=18) lift=Math.max(lift,Math.sqrt(40*height)*Math.min(1.28,crossing/10));
    }
  }
  if (lift>1.85) {
    s.vy=lift;
    s.y=.06;
    s.hopT=1.15;
  }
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
    s.y+=previousWater-s.water+s.vy*dt-10*dt*dt;
    s.vy-=20*dt;
    s.flying+=dt;
    if(controls.boost&&s.trickReady&&s.vy>6.8&&!s.spin)s.spin=.001;
    if(s.spin)s.spin=Math.min(1,s.spin+dt/.63);
    if(s.y<=0){
      const impact=rise-s.vy;
      const crooked=Math.abs(s.steer)*.7+Math.abs(sideways)*2;
      const badSpin=s.spin>0&&s.spin<.92;
      if(track.mode!==0&&((impact>12&&crooked>.76&&s.v>28&&!controls.brake)||badSpin)){
        s.wipe=1.65;s.boosting=false;s.boost*=.55;
        s.v=s.vx=s.vz=0;s.lean=0;s.steer=0;
      }else if(s.spin>=.92){
        s.spins++;s.boost=Math.min(1,s.boost+.35);
      }
      s.y=s.vy=s.flying=s.spin=0;s.trickReady=false;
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
      s.vy = 5.4 + s.v * .17;
      s.trickReady=true;
      s.boost = Math.min(1, s.boost + .30);
      s.hopT = 1.7;
    } else s.vy = 0;
  }else{
    hop(s,controls.rivals,dt);
    // Take off on the shoulder of a substantial crest. There is no dice roll.
    if(s.hopT<=0&&s.v>19&&s.water>.5&&s.peak>(track.mode===2?7.1:5.4)&&rise<3.9&&slope>.032&&!controls.brake){
      s.y=.045;s.vy=Math.min(8.1,2.5+s.peak*.53);
      s.waveJump++;s.hopT=.72;
    }
  }
}

// Integrate with a fixed step of 1/60 second or smaller.
export function step(track, s, controls, dt) {
  if (s.finished) return;
  s.clock=controls.clock??(s.clock+dt);
  if(s.wipe>0){
    s.wipe=Math.max(0,s.wipe-dt);s.pitch*=.91;s.bank*=.91;
    s.water=surface(track.waves||[],s.x,s.z,s.clock,s);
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
  s.water=surface(track.waves||[],s.x,s.z,s.clock,s);
  jump(track,s,controls,dt,previousWater);
  recordWake(s,dt);
  if(!s.wipe)advance(track,s);
}

// Follow a line that extends through the gate and bends into the next leg.
// More experienced rivals carry higher corner speed and spend boost earlier.
export function ai(track, s, index = 1) {
  const { gates, difficulty } = track;
  const g = gates[s.next], q = gates[(s.next + 1) % gates.length];
  const lane = [0, -3, 4, -6, 6][index % 5];
  const offset = lane * .68 + Math.sin(index * 5 + g.at * .02 + s.lap) * 1.7;
  const target = lateral(g, g.a, offset);
  const look = Math.max(0, Math.min(23, s.v * .7) + along(s, g));
  const h = heading(g, q);
  target.x += Math.sin(h) * look;
  target.z -= Math.cos(h) * look;
  const da = wrap(heading(s, target) - s.a);
  const cross=s.dx*Math.cos(s.a)+s.dz*Math.sin(s.a);
  const turn=clamp(da*3.8+cross*(.45+difficulty*.12),-1,1);
  const pace = 28.5 + difficulty * .9 - (index % 5) * .9;
  const want = pace - Math.abs(cross)*7 - Math.min(9, Math.abs(da) * 7);
  const boost = difficulty >= 3 && Math.abs(da) < .10 && distance(g, s) > 45 && s.boost > .15;
  const gas = boost ? 1 : clamp((want * (.34 + .009 * want) / 21) + (want - s.v) * .23, 0, 1);
  return { turn, gas, brake: Math.abs(da) > 1 || s.v > want + 6, boost };
}
