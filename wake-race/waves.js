// One set of wave parameters drives the vertex shader and the hull simulation.
// [approach swell, crossing swell, following swell] are gate numbers, not RNG.
const patterns = [
  [3, 8, 12], [2, 7, 12], [5, 9, 14], [3, 11, 16], [4, 11, 17],
  [3, 11, 15], [5, 12, 18], [4, 14, 19], [6, 10, 20], [5, 12, 22]
];
export const modes=['Calm','Swell','Storm'];
export const modeScale=[.22,1,1.45];
const tau=Math.PI*2;
export function conditions(track, index, mode=1, seed=0){
  let n=seed>>>0;
  const random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
  const waves=[], power=modeScale[mode], difficulty=track.difficulty;
  const add=(a,length,speed,height,phase,center=null,radius=1)=>{
    const k=tau/length;
    waves.push({kx:k*Math.sin(a),kz:-k*Math.cos(a),omega:-k*speed,amplitude:height*power,phase,
      x:center?.x||0,z:center?.z||0,falloff:center?1/(radius*radius):0});
  };
  // Four moving trains of small waves interfere differently every heat.
  const wind=index*1.817+random()*.78;
  const chop=.78+difficulty*.11;
  for(const [i,length] of [29,16,9,5].entries()){
    add(wind+i*2.38+random()*.54,length*(.85+.3*random()),6.8-i*1.15,
      [.26,.16,.085,.037][i]*chop,random()*tau);
  }
  // The big sets keep their position, direction and phase on every retry.
  const zones=patterns[index].map((gate,i)=>{
    const p=track.gates[gate],q=track.gates[gate-1];
    const center={x:(p.x+q.x)*.5,z:(p.z+q.z)*.5};
    const a=Math.atan2(p.x-q.x,q.z-p.z)+[Math.PI+.15,index%2?1.14:-1.14,.36][i];
    const height=[1.08,.91,.86][i]*(.79+.10*difficulty);
    add(a,[32,26,38][i],[7.1,5.2,9.8][i],height,index*1.25+i,center,60+4*difficulty);
    return {...center,gate,name:['Head seas','Cross swell','Following seas'][i]};
  });
  return {...track,mode,seed,waves,zones,power};
}

// Spatial gradient and vertical velocity of the same surface at a given instant.
export function surface(waves,x,z,t,out){
  let y=0,dx=0,dz=0,velocity=0;
  for(const w of waves){
    const u=x-w.x,v=z-w.z;
    const f=1-(u*u+v*v)*w.falloff;
    if(f<=0)continue;
    const a=w.kx*x+w.kz*z+w.omega*t+w.phase;
    const h=Math.sin(a)*w.amplitude*f, slope=Math.cos(a)*w.amplitude*f*f;
    y+=h*f;
    if(out){
      dx+=slope*w.kx-4*u*w.falloff*h;
      dz+=slope*w.kz-4*v*w.falloff*h;
      velocity+=slope*w.omega;
    }
  }
  if(out){out.dx=dx;out.dz=dz;out.velocity=velocity}
  return y;
}
