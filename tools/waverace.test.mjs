import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conditions, surface, modes} from '../wake-race/waves.js';
import {contacts,drift,debrisImpact} from '../wake-race/contact.js';
import {wakeAt,recordWake,makeField,fieldSize} from '../wake-race/wake.js';
import {tracks, spawn, step, ai} from '../wake-race/race.js';

test('shared water, fresh chop and repeatable large sets',()=>{
  tracks.forEach((base,i)=>{
    const t=conditions(base,i,1,32875), next=conditions(base,i,1,511);
    assert.deepEqual(t.waves,conditions(base,i,1,32875).waves);
    assert.notDeepEqual(t.waves.slice(0,4),next.waves.slice(0,4));
    assert.deepEqual(t.waves.slice(4),next.waves.slice(4));
    for(const p of t.zones){
      assert.ok(t.ramps.every(r=>Math.hypot(r.x-p.x,r.z-p.z)>15),base.name);
      const x=p.x+6,z=p.z-2,dt=.00001,d={};
      const y=surface(t.waves,x,z,9,d);
      const diff=(u,v,time)=>(surface(t.waves,u,v,time)-y)/dt;
      assert.ok(Math.abs(d.dx-diff(x+dt,z,9))<.001);
      assert.ok(Math.abs(d.dz-diff(x,z+dt,9))<.001);
      assert.ok(Math.abs(d.velocity-diff(x,z,9+dt))<.001);
    }
  });
});

test('every course finishes under all sea conditions',()=>{
  const stats=modes.map((name,mode)=>{
    let jumps=0,spills=0,spins=0,contact=0,boost=0,ramps=0;
    tracks.forEach((base,i)=>{
      const track=conditions(base,i,mode,7384);
      const riders=[0,1,2,3].map(j=>spawn(track,j));
      for(let frame=0;frame<36000&&riders.some(s=>!s.finished);frame++){
        riders.forEach((s,j)=>{
          const controls=ai(track,s,j,riders),was=s.wipe;
          if(!j){
            controls.gas=1;
            controls.boost=!controls.brake;
            controls.turn=Math.abs(controls.turn)>.25?Math.sign(controls.turn):0;
          }
          step(track,s,{...controls,rivals:riders},1/120);
          if(!was&&s.wipe)spills++;
          if(j&&s.boosting)boost++;
        });
        contacts(riders);
        if(riders.some(s=>s.hit==="Contact"&&s.bump===.48))contact++;
      }
      for(const s of riders){
        ramps+=s.launchCount||0;
        assert.ok(s.finished,name+' '+base.name);
        jumps+=s.waveJump;
        spins+=s.spins;
      }
    });
    return {jumps,spills,spins,boost,ramps,contact};
  });
  assert.equal(stats[0].spills,0);
  assert.equal(stats[0].jumps,0);
  assert.ok(stats[1].jumps>0&&stats[2].jumps>stats[1].jumps);
  assert.ok(stats.every(m=>m.spins>0&&m.boost&&m.ramps&&m.contact),JSON.stringify(stats));
});

test('a passing wake displaces another hull and the rendered water together',()=>{
  const lead={v:32,a:0,x:0,z:0,wake:[]};
  for(let i=0;i<35;i++){lead.z-=1;recordWake(lead,1/32)}
  const field=makeField(),fleet=[lead];
  field.update(fleet,0,0);
  const heights=[];
  for(let i=0;i<40;i++){
    const x=.25+i*.5,z=-16.75;
    const height=wakeAt(fleet,x,z);
    const offset=(fieldSize/2+Math.floor(x*2))+fieldSize*(fieldSize/2+Math.floor(z*2));
    assert.ok(Math.abs(height-(field.bytes[offset]-128)*.57/127)<.003);
    heights.push(height);
  }
  assert.ok(Math.max(...heights)>.14&&Math.min(...heights)<-.04);
  const course=conditions(tracks[0],0,2,235);
  const s=Object.assign(spawn(course),{x:3.75,z:-16.75});
  step(course,s,{rivals:fleet},1/120);
  assert.ok(Math.abs(s.wash)>.01);
  assert.ok(Math.abs(s.water-s.wash-surface(course.waves,s.x,s.z,s.clock))<1e-6);
  const slope={dx:0,dz:0,velocity:0},dt=1e-6,x=3.75,z=-16.75;
  const h=wakeAt(fleet,x,z,slope);
  assert.ok(Math.abs((wakeAt(fleet,x+dt,z)-h)/dt-slope.dx)<.001);
  lead.v=0;recordWake(lead,dt);
  assert.ok(Math.abs((wakeAt(fleet,x,z)-h)/dt-slope.velocity)<.001);
  recordWake(lead,2);assert.equal(lead.wake.length,0);
});

test('side hits transfer momentum and drifting debris deflects hulls',()=>{
  const track=conditions(tracks[1],1,2,299);
  const a=Object.assign(spawn(track),{x:-.72,vx:7}),b=Object.assign(spawn(track),{x:.72,vx:-7});
  contacts([a,b]);
  assert.ok(a.vx<0&&b.vx>0&&a.x<b.x);
  assert.equal(a.hit,'Contact');assert.equal(b.hit,'Contact');
  const p=track.debris.find(d=>d.kind===0),q=drift(p,0,{});
  Object.assign(a,{x:q.x-1,z:q.z,vx:12,vz:0});
  debrisImpact(track,a);assert.equal(a.hit,'Debris');assert.ok(a.vx<0);
});

test('directional stunts require airtime and earn boost after landing',()=>{
  const t={...conditions(tracks[0],0,2,134),waves:[],ramps:[],debris:[]};
  for(const dir of ['up','down','left','right',null]){
    const s=Object.assign(spawn(t),{boost:0});
    step(t,s,{trick:dir},1/120);assert.equal(s.spin,0);
    s.y=1;s.vy=6;
    for(let i=0;i<240;i++)step(t,s,{trick:i?null:dir},1/120);
    assert.equal(s.lastTrick,dir||'');assert.equal(s.boost,dir ? .35 : 0);assert.equal(s.wipe,0);
  }
});
