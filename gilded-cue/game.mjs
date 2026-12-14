// A regulation full-size table, in metres. The playing area is 11 ft 8.5 in
// by 5 ft 10 in between the cushion noses, with 52.5 mm balls. The baulk line
// is 29 in from the baulk cushion, the D has an 11.5 in radius and the black
// spot is 12.75 in from the top cushion. The bed is 34 in off the floor.
export const W=.889,L=1.7845,R=.02625,LINE=L-.737,D=.292
export const SPOTS=[[.23,LINE+.14],null,[D,LINE],[-D,LINE],[0,LINE],[0,0],[0,-L/2],[0,.324-L]]
export const names=['white','red','yellow','green','brown','blue','pink','black','colour']
export const rgb=['#fffbed','#dd1328','#ffd328','#079d51','#944629','#1662ed','#ff87b1','#17151c']
// RAIL is the width of cushion and wood outside the playing area.
export const BED=.82, RAIL=.18, TIP_LIMIT=.585
// Pocket openings, measured where the two jaws come closest. A corner pocket
// is 3.5 in (1.7 balls). A middle pocket is 4 1/8 in (2 balls). The jaws are
// round: 100 mm radius at the corners, 40 mm at the middles. `hole` is the
// radius of the drop cut into the slate.
export const CORNER={gap:.089,jaw:.1,hole:.07}, MIDDLE={gap:.105,jaw:.04,hole:.065}
// The straight cushion stops this far short of a corner, and this far from the
// centre of a middle pocket. The jaw curves away from there.
export const CORNER_END=(CORNER.gap+2*CORNER.jaw)/Math.SQRT2-CORNER.jaw
export const MIDDLE_END=MIDDLE.gap/2+MIDDLE.jaw
// pockets holds each drop as [x,z,radius]. jaws holds each rounded cushion end
// as [x,z,radius]. A corner drop starts 4 mm beyond the corner of the playing
// area. A middle drop starts on the cushion line.
export const pockets=[],jaws=[]
for(const sx of [-1,1])for(const sz of [-1,0,1]){
 if(!sz){
  pockets.push([sx*(W+MIDDLE.hole),0,MIDDLE.hole])
  continue
 }
 const h=(CORNER.hole+.004)/Math.SQRT2
 pockets.push([sx*(W+h),sz*(L+h),CORNER.hole])
 jaws.push([sx*(W+CORNER.jaw),sz*(L-CORNER_END),CORNER.jaw],[sx*(W-CORNER_END),sz*(L+CORNER.jaw),CORNER.jaw],[sx*(W+MIDDLE.jaw),sz*MIDDLE_END,MIDDLE.jaw])
}
// A ball is potted once it has sunk this far below the bed. WELL is the depth
// at which it leaves the picture.
const SUNK=.35*R, WELL=.2
const length=Math.hypot
const G=9.81
// Object balls have unit mass. The slightly heavier white carries more
// momentum at the same launch speed. Cloth grip is independent of mass.
const CUE_MASS=1.04
const inverseMass=ball=>ball.v===0?1/CUE_MASS:1
const clampImpulse=(value,limit)=>Math.max(-limit,Math.min(limit,value))
// Angular state is expressed as surface speed, in the same units as dx,dz.
// rx,rz are the velocity for pure rolling. side is R times vertical spin.
function stopSpin(b){b.rx=b.rz=b.side=0}
export function rack(){
 const balls=SPOTS.map((p,v)=>p&&({v,x:p[0],z:p[1]})).filter(Boolean)
 // The apex red sits as close to the pink as it can without touching.
 for(let row=0;row<5;row++)for(let k=0;k<=row;k++)balls.push({v:1,x:(k-row/2)*(R*2+.0006),z:-L/2-2*R-.003-row*(R*1.732+.0006)})
 return balls.map(b=>({...b,dx:0,dz:0,rx:0,rz:0,side:0,off:false}))
}
export function strike(balls,angle,power,english=0,follow=0){
 const v=power*5.4+.2,cue=balls[0]
 cue.dx=v*Math.sin(angle);cue.dz=-v*Math.cos(angle)
 const ratio=2.5*TIP_LIMIT/Math.max(1,length(english,follow))
 cue.rx=cue.dx*follow*ratio;cue.rz=cue.dz*follow*ratio;cue.side=v*english*ratio
 return {first:0,pots:[],impact:0}
}
function traction(a,dt,live){
 // A uniform sphere has I = 2mR²/5. A friction impulse reduces the
 // contact patch's slip by 1 + 5/2 times its change in centre velocity.
 const x=a.dx-a.rx,z=a.dz-a.rz,slip=length(x,z)
 const friction=(a.v===0 ? .24 : .2)*G
 const slideTime=Math.min(dt,slip/(3.5*friction))
 if(slip>0){
  const f=friction*slideTime/slip
  a.dx-=x*f;a.dz-=z*f
  a.rx+=2.5*x*f;a.rz+=2.5*z*f
 }
 if(slideTime<dt){
  const v=length(a.dx,a.dz)
  // A ball tipping over a pocket lip keeps the small speed gravity gives it.
  const brake=v>.012||live&&v>0?Math.max(0,1-(dt-slideTime)*(.42/v+.11)):0
  a.dx*=brake;a.dz*=brake
  a.rx=a.dx;a.rz=a.dz
 }
 a.side-=clampImpulse(a.side,dt*(a.v===0 ? .46 : .54))
 return !!(a.dx||a.dz||a.rx||a.rz)
}
function rebound(a,nx,nz,shot){
 const speed=a.dx*nx+a.dz*nz
 if(speed<=0)return
 const normal=speed*1.78
 const grip=clampImpulse((a.side+a.dx*nz-a.dz*nx)/3.5,(a.v===0 ? .21 : .17)*normal)
 a.dx-=normal*nx+grip*nz;a.dz-=normal*nz-grip*nx
 a.side-=2.5*grip
 // The rubber meets the ball slightly above its equator.
 const roll=a.rx*nx+a.rz*nz
 const change=clampImpulse(roll,.38*normal)
 a.rx-=change*nx;a.rz-=change*nz
 shot.impact=Math.max(shot.impact,speed*.4)
}
// Straight cushions between the pockets, then the twelve rounded jaws.
function cushions(a,shot){
 const ax=Math.abs(a.x),az=Math.abs(a.z)
 if(ax<=W-R&&az<=L-R)return
 if(ax>W-R&&az>=MIDDLE_END&&az<=L-CORNER_END){
  const side=Math.sign(a.x);a.x=(W-R)*side;rebound(a,side,0,shot)
 }
 if(az>L-R&&ax<=W-CORNER_END){
  const side=Math.sign(a.z);a.z=(L-R)*side;rebound(a,0,side,shot)
 }
 for(const [x,z,r] of jaws){
  const ux=x-a.x,uz=z-a.z,d=length(ux,uz)
  if(d>=r+R||!d)continue
  const nx=ux/d,nz=uz/d
  a.x=x-nx*(r+R);a.z=z-nz*(r+R)
  rebound(a,nx,nz,shot)
 }
}
// A ball whose centre is past the edge of a drop is either resting on the lip,
// where it pivots like an inverted pendulum and can still roll back out, or it
// is in the air and falling. It is potted once it has sunk SUNK below the bed,
// or when it flies into the back of the pocket. A fast ball that crosses only
// the front of a drop comes back onto the cloth. Returns true while the ball
// is still moving because of the drop.
function lip(a,dt,shot){
 if(Math.abs(a.x)<W-.02){delete a.drop;return false}
 for(let index=0;index<6;index++){
  const [x,z,r]=pockets[index],ux=x-a.x,uz=z-a.z,d=length(ux,uz),s=r-d
  if(s<=0)continue
  const f=a.drop?.index===index?a.drop:(a.drop={index,depth:0,vy:0})
  f.vy+=G*dt;f.depth+=f.vy*dt
  const rim=s<R?R-Math.sqrt(R*R-s*s):Infinity
  let live=true
  if(rim<=f.depth){
   f.depth=rim;f.vy=0
   const k=s/R,pull=5/7*G*k*Math.sqrt(1-k*k)*dt
   a.dx+=ux/d*pull;a.dz+=uz/d*pull
   live=pull>.42*dt
  }
  if(f.depth>=SUNK){a.off=true;shot.pots.push(a)}
  return live
 }
 const slate=Math.abs(a.x)<W+.012&&Math.abs(a.z)<L+.012
 if(a.drop&&slate){
  // Back over the edge. Climbing the lip costs some speed.
  const keep=1-.4*a.drop.depth/SUNK
  a.dx*=keep;a.dz*=keep;a.rx*=keep;a.rz*=keep
  delete a.drop
 }else if(a.drop||Math.abs(a.x)>W+.11||Math.abs(a.z)>L+.11){
  // Into the leather at the back of the pocket. A ball can only be off the
  // slate anywhere else by a fault, and is then potted in the nearest pocket.
  let index=a.drop?.index??0
  if(!a.drop)pockets.forEach(([x,z],i)=>{if(length(x-a.x,z-a.z)<length(pockets[index][0]-a.x,pockets[index][1]-a.z))index=i})
  a.off=true;shot.pots.push(a);a.drop={index,depth:a.drop?.depth??R,vy:a.drop?.vy??0}
  return true
 }
 return false
}
function fall(a,dt){
 const f=a.drop
 f.depth+=f.vy*dt+.5*G*dt*dt;f.vy+=G*dt
 a.x+=a.dx*dt;a.z+=a.dz*dt
 const [px,pz,pr]=pockets[f.index]
 const x=a.x-px,z=a.z-pz,d=length(x,z)
 // As the equator drops through the lip, the available centre radius
 // narrows. Leather absorbs the impact against the inside wall.
 const h=Math.max(0,R-f.depth)
 const clearance=pr-Math.sqrt(Math.max(0,R*R-h*h))
 if(d>clearance){
  const nx=x/d,nz=z/d
  a.x=px+nx*clearance;a.z=pz+nz*clearance
  const out=Math.max(0,a.dx*nx+a.dz*nz)
  a.dx-=nx*out*1.22;a.dz-=nz*out*1.22
 }
 const drag=Math.exp(-dt*5)
 a.dx*=drag;a.dz*=drag
 if(f.depth<WELL)return true
 a.dx=a.dz=0;stopSpin(a);delete a.drop
 return false
}
function advance(balls,shot,dt){
 let running=false
 const tipping=new Set()
 for(const a of balls){
  if(a.off){if(a.drop&&fall(a,dt))running=true;continue}
  a.rx??=0;a.rz??=0;a.side??=0
  a.x+=a.dx*dt;a.z+=a.dz*dt
  cushions(a,shot)
  if(lip(a,dt,shot)){
   running=true
   if(!a.off)tipping.add(a)
  }
 }
 for(let i=0;i<balls.length;i++){
  const a=balls[i];if(a.off)continue
  for(let j=i+1;j<balls.length;j++){
   const b=balls[j];if(b.off)continue
   let x=b.x-a.x,z=b.z-a.z,d=x*x+z*z
   if(d>=R*R*4||!d)continue
   d=Math.sqrt(d);x/=d;z/=d
   const ia=inverseMass(a),ib=inverseMass(b),total=ia+ib
   const m=(2*R-d)/total
   a.x-=ia*m*x;a.z-=ia*m*z;b.x+=ib*m*x;b.z+=ib*m*z
   const closing=(a.dx-b.dx)*x+(a.dz-b.dz)*z
   if(closing<=0)continue
   // Both balls receive equal and opposite impulses. The normal
   // restitution stays at .964, including for equal-mass collisions.
   const k=closing*1.964/total
   if(!i&&!shot.first)shot.first=b.v
   shot.impact=Math.max(shot.impact,k)
   const slip=(a.dz-b.dz)*x-(a.dx-b.dx)*z-a.side-b.side
   const contact=(a.v===0||b.v===0) ? .06 : .045
   const grip=clampImpulse(-slip/(3.5*total),contact*k)
   const jx=k*x+grip*z,jz=k*z-grip*x
   a.dx-=ia*jx;a.dz-=ia*jz
   b.dx+=ib*jx;b.dz+=ib*jz
   a.side-=2.5*ia*grip;b.side-=2.5*ib*grip
  }
  if(traction(a,dt,tipping.has(a)))running=true
 }
 if(!running)for(const a of balls)stopSpin(a)
 return running
}
// Split the step so that no ball travels more than a third of its radius at
// a time. A full-power shot cannot skip past a jaw or a thin contact.
export function step(balls,shot,dt){
 let fast=0
 for(const a of balls)if(!a.off)fast=Math.max(fast,Math.abs(a.dx),Math.abs(a.dz))
 const n=Math.max(1,Math.ceil(fast*dt/(R*.3)))
 let running=false
 for(let i=0;i<n;i++)running=advance(balls,shot,dt/n)
 return running
}
export function respot(b,balls){
 const free=([x,z])=>!balls.some(a=>a!==b&&!a.off&&length(a.x-x,a.z-z)<2*R+.0001)
 let spot=[SPOTS[b.v],...(b.v?SPOTS.slice(2).reverse():[])].find(free)
 if(!spot)for(let i=0;i<3000;i++){
  const p=b.v?[0,SPOTS[b.v][1]+(i%2?1:-1)*i*.001]:[(i%9-4)*.045,LINE+.03+Math.floor(i/9)*.045]
  if(Math.abs(p[1])<L-R&&free(p)){spot=p;break}
 }
 ;[b.x,b.z]=spot;b.dx=b.dz=0;b.off=false;delete b.drop;stopSpin(b)
}
export function score(balls,on,{first,pots}){
 const reds=balls.some(b=>b.v===1&&!b.off)
 const legal=on===8?first>1:first===on
 const foul=!legal||pots.some(b=>b.v!==first)||(on!==1&&pots.length>1)
 const points=foul?0:pots.length*first
 const penalty=foul?Math.max(4,on===8?0:on,first,...pots.map(b=>b.v)):0
 for(const b of pots.slice().sort((a,b)=>b.v-a.v)){
  if(!b.v||b.v>1&&(foul||on===8||on===1))respot(b,balls)
 }
 const next=on===1&&points?8:reds?1:on===8||on===1?2:on+Number(points>0)
 return {points,penalty,next,end:next===8&&on===7||on===7&&foul}
}
export {move,nearTable} from './lounge.mjs'
