export const BODY=.31
// Half the width and length of the table over its rails: the regulation
// playing area plus a 180 mm rail all round.
export const TABLE=[1.069,1.9645]
export const bar=[-4.95,-3.73,.66], stools=[-1.68,-.56,.56,1.68]
export const jukebox=[3.64,-2.81,-.55]
export const couches=[[0,-4.86,0,3.42],[6.16,.35,-Math.PI/2,4.6]]
export const drinks=[[-1.06,-4.2],[1.06,-4.2],[5.21,-.97],[5.21,1.67]]
export const plants=[[2.86,-4.44],[5.16,-2.68],[-6.2,1.5]]
const obstacles=[]
const clamp=(n,m)=>Math.max(-m,Math.min(m,n))
function point([x,z,angle],u,v){
 return [x+u*Math.cos(angle)+v*Math.sin(angle),z-u*Math.sin(angle)+v*Math.cos(angle)]
}
function box(x,z,angle,w,d){
 obstacles.push({x,z,c:Math.cos(angle),s:Math.sin(angle),w:w/2,d:d/2,range:Math.hypot(w,d)/2+BODY})
}
function disc(x,z,r){obstacles.push({x,z,r:r+BODY,range:r+BODY})}
box(0,0,0,2*TABLE[0],2*TABLE[1])
box(...point(bar,0,.88),bar[2],5.03,1.98)
for(const x of stools)disc(...point(bar,x,2.21),.269)
box(...point(jukebox,0,.07),jukebox[2],1.69,1.02)
for(const [x,z,a,width] of couches)box(x,z,a,width+.28,1.04)
for(const p of drinks)disc(...p,.42)
for(const p of plants)disc(...p,.39)
for(const s of [-1,1]){
 for(const z of [-5.04,-1.68,1.68,5.04])disc(6.48*s,z,.13)
 disc(2.14*s,-4.98,.13);disc(2.78*s,4.98,.13)
}
const wallX=6.44,wallZ=4.91
export function nearTable(p){
 return Math.hypot(Math.max(0,Math.abs(p.x)-TABLE[0]),Math.max(0,Math.abs(p.z)-TABLE[1]))<.85
}
export function free(x,z,players,self){
 if(Math.abs(x)>wallX||Math.abs(z)>wallZ)return false
 for(const o of obstacles){
  const u=x-o.x,v=z-o.z
  if(Math.abs(u)>o.range||Math.abs(v)>o.range)continue
  if(o.r){if(u*u+v*v<o.r*o.r)return false}
  else{
   const a=Math.max(0,Math.abs(o.c*u-o.s*v)-o.w),b=Math.max(0,Math.abs(o.s*u+o.c*v)-o.d)
   if(a*a+b*b<BODY*BODY)return false
  }
 }
 return !players.some(p=>p!==self&&Math.hypot(p.x-x,p.z-z)<2*BODY)
}
export function placePlayer(p,players){
 if(free(p.x,p.z,players,p))return
 // The usual spawn may be occupied by someone who walked there earlier.
 for(let i=1;i<90;i++){
  for(let j=0;j<8*i;j++){
   const angle=j*Math.PI/(4*i)
   const x=p.x+.2*i*Math.sin(angle),z=p.z+.2*i*Math.cos(angle)
   if(free(x,z,players,p)){p.x=x;p.z=z;return}
  }
 }
 throw Error('No free seat')
}

// Sweep the player disk along the entire displacement. A rectangle expanded by
// the body radius has four flat faces and four circular corners.
function sweep(p,dx,dz,others){
 const speed2=dx*dx+dz*dz
 if(speed2<1e-16)return null
 let hit=null,limit=1
 function contact(t,x,z){
  if(t < -1e-7||t>limit||x*dx+z*dz>=-1e-10)return
  limit=Math.max(0,t);hit={t:limit,x,z}
 }
 function circle(x,z,r){
  const a=p.x-x,b=p.z-z,k=a*dx+b*dz
  if(k>=0)return
  const disc=k*k-speed2*(a*a+b*b-r*r)
  if(disc<=0)return
  const t=(-k-Math.sqrt(disc))/speed2
  if(t<=limit)contact(t,(a+t*dx)/r,(b+t*dz)/r)
 }
 if(dx)contact((Math.sign(dx)*wallX-p.x)/dx,-Math.sign(dx),0)
 if(dz)contact((Math.sign(dz)*wallZ-p.z)/dz,0,-Math.sign(dz))
 for(const o of obstacles){
  const a=p.x-o.x,b=p.z-o.z
  if(Math.abs(a)>o.range+Math.abs(dx)||Math.abs(b)>o.range+Math.abs(dz))continue
  if(o.r){circle(o.x,o.z,o.r);continue}
  const {s,c,w,d}=o
  const x=c*a-s*b,z=s*a+c*b,vx=c*dx-s*dz,vz=s*dx+c*dz
  if(vx){
   const n=-Math.sign(vx),t=(n*(w+BODY)-x)/vx
   if(Math.abs(z+vz*t)<=d)contact(t,c*n,-s*n)
  }
  if(vz){
   const n=-Math.sign(vz),t=(n*(d+BODY)-z)/vz
   if(Math.abs(x+vx*t)<=w)contact(t,s*n,c*n)
  }
  for(const i of [-w,w])for(const j of [-d,d])circle(o.x+c*i+s*j,o.z-s*i+c*j,BODY)
 }
 for(const other of others)circle(other.x,other.z,2*BODY)
 return hit
}
export function move(p,dx,dz,players=[]){
 const others=players.filter(other=>other!==p)
 for(let pass=0;pass<4;pass++){
  if(Math.abs(dx)+Math.abs(dz)<1e-7)return
  const h=sweep(p,dx,dz,others)
  if(!h){
   if(free(p.x+dx,p.z+dz,others,p)){p.x+=dx;p.z+=dz}
   return
  }
  const t=Math.max(0,h.t-1e-7/Math.hypot(dx,dz))
  p.x+=dx*t;p.z+=dz*t
  // Remove only the inward component, preserving motion along the surface.
  const inward=dx*h.x+dz*h.z
  dx=(dx-inward*h.x)*(1-h.t);dz=(dz-inward*h.z)*(1-h.t)
 }
}
const routes=new WeakMap()
function clear(from,to,others){return !sweep(from,to.x-from.x,to.z-from.z,others)}
function route(p,others,target){
 const goal={x:clamp(p.x,TABLE[0]),z:clamp(p.z,TABLE[1])}
 const distance=Math.hypot(goal.x-p.x,goal.z-p.z)
 goal.x+=(p.x-goal.x)*.65/distance;goal.z+=(p.z-goal.z)*.65/distance
 if(target?clear(p,target,others):clear(p,goal,others))return [target||goal]
 // Only search on a blocked approach. Sweep every edge so diagonal steps
 // cannot clip the corners of furniture, then remove redundant waypoints.
 const queue=[{x:p.x,z:p.z,i:0,j:0}],seen=new Set([0])
 for(let k=0;k<queue.length;k++){
  const node=queue[k]
  if(target?clear(node,target,others):nearTable(node)){
   const path=target?[target]:[]
   for(let n=node;n.prev;){
    path.unshift({x:n.x,z:n.z})
    let prev=n.prev
    while(prev.prev&&clear(prev.prev,n,others))prev=prev.prev
    n=prev
   }
   return path
  }
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   const i=node.i+a,j=node.j+b,key=i*256+j
   if(seen.has(key))continue
   const next={x:p.x+i*.14,z:p.z+j*.14,i,j,prev:node}
   if(!clear(node,next,others))continue
   seen.add(key);queue.push(next)
  }
 }
 return []
}
export function walkToTable(p,players,speed){
 if(nearTable(p)){routes.delete(p);return true}
 const others=players.filter(other=>other!==p)
 let path=routes.get(p)
 if(!path?.length||!clear(p,path[0],others)){
  path=route(p,others);routes.set(p,path)
 }
 if(!path.length)return false
 const dx=path[0].x-p.x,dz=path[0].z-p.z,len=Math.hypot(dx,dz)
 const scale=len>speed?speed/len:1
 move(p,dx*scale,dz*scale,players)
 if(len<=speed)path.shift()
 return true
}
export function cancelWalk(p){routes.delete(p)}

// Spectators see the shooter step around the table when changing sides.
export function stepToStance(p,target,others,speed){
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
 let path=routes.get(p)
 if(clear(p,target,others))path=[target]
 else if(!path?.length||distance(path.at(-1),target)>.22||!clear(p,path[0],others))path=route(p,others,target)
 routes.set(p,path)
 if(!path.length)return false
 const next=path[0],len=distance(p,next)
 if(len>1e-6){
  const k=Math.min(1,speed/len)
  move(p,(next.x-p.x)*k,(next.z-p.z)*k,others)
 }
 if(len<=speed)path.shift()
 return distance(p,target)<.003
}
