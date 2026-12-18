// Wake arms consist of travelling crests with a trailing trough. A sample
// carries its original direction after the ski turns. Distances in metres.
export const crest=p=>.66+p.age*6.8;
const radius=2.55, inv=1/(radius*radius), limit=1.9;
const clamp=v=>Math.min(1,Math.max(0,v));

// A compact radial wavelet. Its derivative supplies hull slope and heave.
const shape=q=>(1-q)**3*(1-6*q);
const gradient=q=>(1-q)**2*(24*q-9);
export function recordWake(s,dt){
  const trail=s.wake;
  for(const p of trail){
    p.age+=dt;
    p.spread=crest(p);
    const fadeIn=clamp(p.age*7),fadeOut=clamp((limit-p.age)*2);
    const amplitude=p.strength*Math.exp(-.48*p.age);
    p.amp=amplitude*fadeIn*fadeOut;
    p.rate=amplitude*((fadeIn<1?7*fadeOut:0)-(fadeOut<1?2*fadeIn:0))-.48*p.amp;
  }
  while(trail.length&&trail.at(-1).age>=limit)trail.pop();
  if(s.v<3||s.out||s.finished||s.wipe||s.y>.24||s.ramp)return;
  const c=Math.cos(s.a),b=Math.sin(s.a),x=s.x-b*1.32,z=s.z+c*1.32;
  const last=trail[0],d=last?Math.hypot(last.x-x,last.z-z):1;
  if(d<.85)return;
  // Subdivide the longer distance between received multiplayer snapshots.
  const count=d>9||last?.age>.18?1:Math.max(1,Math.floor(d/.85));
  for(let i=1;i<=count;i++){
    const f=i/count;
    trail.unshift({x:count===1?x:last.x+f*(x-last.x),z:count===1?z:last.z+f*(z-last.z),
      a:s.a,c,b,age:(1-f)*dt,spread:.66,amp:0,rate:0,
      strength:.30*clamp(s.v/32)*Math.min(1.5,d/count)*(s.boosting?1.16:1)});
  }
}

// Superpose the wakes with the open-water spectrum, including interference
// between different boats. The gentle limiter prevents spikes in tight turns.
export function wakeAt(riders,x,z,out){
  let height=0,dx=0,dz=0,velocity=0;
  if(!riders)return 0;
  for(const r of riders){
    if(r.out)continue;
    for(const p of r.wake){
      const a=x-p.x,b=z-p.z;
      if(Math.abs(a)>17||Math.abs(b)>17)continue;
      for(let side=-1;side<=1;side+=2){
        const u=a-side*p.c*p.spread,v=b-side*p.b*p.spread,q=(u*u+v*v)*inv;
        if(q>=1)continue;
        height+=p.amp*shape(q);
        if(out){
          const g=p.amp*gradient(q)*2*inv;
          dx+=g*u;dz+=g*v;
          velocity+=p.rate*shape(q)-side*6.8*g*(u*p.c+v*p.b);
        }
      }
    }
  }
  const h=Math.tanh(height/.57);
  if(out){
    const gain=1-h*h;
    out.dx+=dx*gain;out.dz+=dz*gain;out.velocity+=velocity*gain;
  }
  return h*.57;
}

// Rasterize only the patches around wake samples. The vertex shader samples
// this camera-local elevation texture without changing the water material.
export const fieldSize=224;
export function makeField(){
  const n=fieldSize,values=new Float32Array(n*n),bytes=new Uint8Array(n*n);
  function update(riders,cx,cz){
    values.fill(0);
    for(const r of riders){
      if(r.out)continue;
      for(const p of r.wake)for(let side=-1;side<=1;side+=2){
        const x=(p.x+side*p.c*p.spread-cx)*2+n/2-.5;
        const z=(p.z+side*p.b*p.spread-cz)*2+n/2-.5;
        const endX=Math.min(n-1,x+5.1),endZ=Math.min(n-1,z+5.1);
        for(let j=Math.max(0,Math.ceil(z-5.1));j<=endZ;j++){
          for(let i=Math.max(0,Math.ceil(x-5.1));i<=endX;i++){
            const q=((i-x)**2+(j-z)**2)*.25*inv;
            if(q<1)values[i+n*j]+=p.amp*shape(q);
          }
        }
      }
    }
    for(let i=0;i<values.length;i++)bytes[i]=values[i]?Math.round(128+127*Math.tanh(values[i]/.57)):128;
  }
  return {update,bytes};
}
