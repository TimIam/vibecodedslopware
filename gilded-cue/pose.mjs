import {Vector3 as V} from 'three'
import {free} from './lounge.mjs'
import {R,W,L,TIP_LIMIT,BED} from './game.mjs'

export const HIP=.9,EYE=1.657,TIP=R+.012,PULL=.13
const Y=new V(0,1,0),X=new V(1,0,0)
const upper=.322,lower=.337
// Closest distance between two finite segments, for capsule contacts.
export function clearance(a,b,c,d){
 const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c)
 const uu=u.lengthSq(),vv=v.lengthSq(),uv=u.dot(v),uw=u.dot(w),vw=v.dot(w)
 const det=uu*vv-uv*uv
 const unit=t=>Math.min(1,Math.max(0,t))
 let s=det>1e-10?unit((uv*vw-uw*vv)/det):0
 const t=unit((uv*s+vw)/vv)
 s=unit((uv*t-uw)/uu)
 return w.addScaledVector(u,s).addScaledVector(v,-t).length()
}
function hits(a,b,r,volumes){
 return volumes.some(([c,d,radius])=>clearance(a,b,c,d)<radius+r)
}
function bendPoint(x,y,bend){
 return new V(x,y-HIP,0).applyAxisAngle(X,-bend).setY(HIP+(y-HIP)*Math.cos(bend))
}
// The elbow travels on the circle where the two fixed length bones meet.
// Swivel outward around the shoulder-to-wrist axis until both sleeves clear.
function arm(s,shoulder,hand,rear,volumes,shaft){
 const axis=hand.clone().sub(shoulder),length=axis.length()
 if(length>upper+lower-.003||length<.115)return
 axis.normalize()
 const along=(upper*upper-lower*lower+length*length)/(2*length)
 const center=shoulder.clone().addScaledVector(axis,along)
 const pole=rear?new V(s*.65,1,.3):new V(s,-.24,.12)
 pole.addScaledVector(axis,-axis.dot(pole)).setLength(Math.sqrt(upper*upper-along*along))
 for(const angle of [0,.36,-.36,.72,-.72,1.12,-1.12,1.55,-1.55]){
  const elbow=pole.clone().applyAxisAngle(axis,angle).add(center)
  if(elbow.y<.92||s*elbow.x<.12)continue
  if(hits(shoulder,elbow,.065,volumes)||hits(elbow,hand,.054,volumes))continue
  if(hits(shoulder,elbow,.065,shaft)||hits(elbow,hand.clone().lerp(elbow,.29),.052,shaft))continue
  return {s,shoulder,elbow,hand}
 }
}
export function stance(ball,angle,english,follow,power,players=[],self,prior){
 const back=new V(-Math.sin(angle),0,Math.cos(angle)),right=new V(back.z,0,-back.x)
 const base=new V(ball[0],BED+R+follow*TIP_LIMIT*R,ball[1]).addScaledVector(right,english*TIP_LIMIT*R)
 const rail=Math.min(back.x?(Math.sign(back.x)*W-base.x)/back.x:Infinity,back.z?(Math.sign(back.z)*L-base.z)/back.z:Infinity)
 const pitch=Math.min(.32,Math.atan2(.875-base.y,Math.max(.025,rail)))
 const slope=Math.max(.042,Math.tan(pitch))
 const at=z=>base.clone().addScaledVector(back,z).setY(base.y+z*slope)
 const offset=(TIP+power*PULL)/Math.hypot(1,slope)
 const tip=at(offset)
 // Search behind the white on both sides of the cue. Stand clear of
 // the rails, furniture and other players. A long shot needs a rest.
 const first=prior?.side||1
 for(let i=0;i<=51;i++){
  const distance=i<4?[1.12,1.2,1.04,.96][i]:1.2+(i-3)*.075
  for(const side of [first,-first])for(const width of [.32,.36,.295,.405]){
   const feet=at(distance).setY(0).addScaledVector(right,-side*width)
   if(!free(feet.x,feet.z,players,self))continue
   const yaw=-angle-side*(width-.085)
   const local=p=>p.clone().sub(feet).applyAxisAngle(Y,-yaw)
   const bend=Math.max(.55,1.19-.99*slope)
   const chest=bendPoint(0,1.4,bend)
   const neck=bendPoint(0,1.49,bend),lift=.72*bend
   const head=y=>new V(0,y-1.49,0).applyAxisAngle(X,lift-bend).add(neck)
   const volumes=[
    [new V(-.075,HIP,0),new V(.075,HIP,0),.127],
    [bendPoint(0,.99,bend),chest,.161],
    [chest,bendPoint(0,1.54,bend),.097],
    [head(1.595),head(1.755),.158]
   ]
   const grip=distance+.045+power*.105
   const end=at(Math.max(offset+1.438/Math.hypot(1,slope),grip+.14))
   const shaft=[[local(tip),local(end),.021]]
   if(hits(shaft[0][0],shaft[0][1],.025,volumes))continue
   const rear=arm(side,bendPoint(.235*side,1.38,bend),local(at(grip)),true,volumes,shaft)
   if(!rear)continue
   const extended=distance>1.34
   for(const span of [.76,.69,.62,.83,.55]){
    const support=at(distance-span).addScaledVector(right,-side*(extended ? .205 : .035))
    support.y=Math.max(.887,support.y-(extended ? .045 : .012))
    const bridge=arm(-side,bendPoint(-.235*side,1.38,bend),local(support),false,volumes,shaft)
    if(!bridge)continue
    if(clearance(rear.elbow,rear.hand,bridge.elbow,bridge.hand)<.12)continue
    const rest=extended?[at(.33).add(new V(0,-.023,0)),support]:null
    return {feet,yaw,bend,lift,side,tip,end,rest,arms:[rear,bridge],volumes,shaft}
   }
  }
 }
 return {tip,end:at(offset+1.438/Math.hypot(1,slope))}
}
