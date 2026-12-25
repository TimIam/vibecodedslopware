// A drifting log, shipping crate or steel drum sits near one of the racing
// lines. All clients use the heat clock rather than a frame dependent offset.
export function debrisFor(gates,ramps,index,difficulty){
  const debris=[];
  for(let i=1;i<gates.length;i++){
    const a=gates[i],b=gates[(i+1)%gates.length];
    const heading=Math.atan2(b.x-a.x,a.z-b.z);
    const side=(i*7+index*23)%5<2?-1:1;
    const ramp=ramps.find(p=>p.gate===(i+1)%gates.length);
    const offset=ramp?side*(a.w*.68):side*(3+((i*3+index)%8));
    const count=(i+index)%4===0&&difficulty>=3?2:1;
    for(let j=0;j<count;j++){
      const dist=j?-offset*.86:offset,f=j?.72:.37+.07*((index+i)%4);
      const x=a.x+(b.x-a.x)*f+Math.cos(heading)*dist;
      const z=a.z+(b.z-a.z)*f+Math.sin(heading)*dist;
      if(ramps.some(r=>Math.hypot(r.x-x,r.z-z)<11))continue;
      const kind=(i+j+index)%3;
      debris.push({x,z,kind,gate:(i+1)%gates.length,phase:i*1.875+j+index,heading,
        radius:[1.04,.72,.56][kind],reach:kind===2?1.67:0});
    }
  }
  return debris;
}
export function drift(p,time,out){
  out.x=p.x+1.68*Math.sin(time*.74+p.phase);
  out.z=p.z+1.25*Math.cos(time*.57+p.phase*3);
  out.a=p.heading+.65*Math.sin(time*.46+p.phase);
  return out;
}
const dot=(s,nx,nz)=>s.vx*nx+s.vz*nz;
function deflect(s,nx,nz,k,push,kind){
  s.x+=nx*push;s.z+=nz*push;
  s.vx+=nx*k;s.vz+=nz*k;
  s.v=Math.hypot(s.vx,s.vz);
  if(k>1.4){
    s.bump=.48;s.hit=kind;
    s.slam=Math.min(1,k*.115);
    const side=nx*Math.cos(s.a)+nz*Math.sin(s.a);
    s.bank-=side*s.slam*.32;
    s.a+=side*s.slam*.23;
    s.a=Math.atan2(Math.sin(s.a),Math.cos(s.a));
  }
}
const obstacle={};
export function debrisImpact(track,s){
  if(s.y>1.45||s.wipe||s.finished)return;
  for(const p of track.debris||[]){
    if(Math.abs(p.x-s.x)>6||Math.abs(p.z-s.z)>6)continue;
    const d=drift(p,s.clock,obstacle),c=Math.cos(d.a),b=Math.sin(d.a);
    const reach=Math.min(p.reach,Math.max(-p.reach,(s.x-d.x)*c+(s.z-d.z)*b));
    const x=s.x-d.x-reach*c,z=s.z-d.z-reach*b;
    const len=Math.hypot(x,z),gap=p.radius+.87;
    if(len>=gap||s.y>[1.25,.82,.5][p.kind])continue;
    const nx=len?x/len:c,nz=len?z/len:b;
    const closing=Math.max(0,-dot(s,nx,nz));
    deflect(s,nx,nz,closing*1.18,gap-len+.015,'Debris');
    if(closing>3){
      s.vx*=.87;s.vz*=.87;s.v=Math.hypot(s.vx,s.vz);
      s.vy=Math.min(3.6,closing*.13);s.y=Math.max(.05,s.y);
      s.hopT=.52;
    }
  }
}

// Three circles approximate each long hull. Resolve only the deepest
// overlap once per pair. Online each browser owns its half of the impulse.
export function contacts(riders,local=null){
  for(let i=0;i<riders.length;i++)for(let j=i+1;j<riders.length;j++){
    const a=riders[i],b=riders[j];
    if(a.out||b.out||a.finished||b.finished||a.wipe||b.wipe||local&&a!==local&&b!==local)continue;
    const x=a.x-b.x,z=a.z-b.z;
    if(x*x+z*z>16||Math.abs(a.water+a.y-b.water-b.y)>1.03)continue;
    const ax=Math.sin(a.a),az=-Math.cos(a.a),bx=Math.sin(b.a),bz=-Math.cos(b.a);
    let depth=0,nx=0,nz=0;
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      const dx=x+u*ax-v*bx,dz=z+u*az-v*bz;
      const d=Math.hypot(dx,dz),pen=1.66-d-.08*(Math.abs(u)+Math.abs(v));
      if(pen>depth){depth=pen;nx=d?dx/d:1;nz=d?dz/d:0}
    }
    if(!depth)continue;
    const k=Math.max(0,(dot(b,nx,nz)-dot(a,nx,nz))*.67);
    const correction=depth*.505;
    if(!local||a===local)deflect(a,nx,nz,k,correction,'Contact');
    if(!local||b===local)deflect(b,-nx,-nz,k,correction,'Contact');
  }
}
