import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conditions, surface, modes} from '../waverace-vcs/waves.js';
import {tracks, spawn, step, ai} from '../waverace-vcs/race.js';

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
    let jumps=0,spills=0,spins=0;
    tracks.forEach((base,i)=>{
      const track=conditions(base,i,mode,7384);
      const riders=[0,1,2,3].map(j=>spawn(track,j));
      for(let frame=0;frame<18000&&riders.some(s=>!s.finished);frame++){
        riders.forEach((s,j)=>{
          const controls=ai(track,s,j),was=s.wipe;
          if(!j){
            controls.gas=1;
            controls.boost=!controls.brake;
            controls.turn=Math.abs(controls.turn)>.25?Math.sign(controls.turn):0;
          }
          step(track,s,{...controls,rivals:riders},1/120);
          if(!was&&s.wipe)spills++;
        });
      }
      for(const s of riders){
        assert.ok(s.finished,name+' '+base.name);
        jumps+=s.waveJump;
        spins+=s.spins;
      }
    });
    return {jumps,spills,spins};
  });
  assert.equal(stats[0].spills,0);
  assert.equal(stats[0].jumps,0);
  assert.ok(stats[1].jumps>0&&stats[2].jumps>stats[1].jumps);
  assert.ok(stats.every(m=>m.spins>0));
});
