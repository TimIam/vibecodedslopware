import * as T from 'three'
import {bar as barPose,stepToStance} from './lounge.mjs'
import {HIP,EYE,TIP,PULL,stance} from './pose.mjs'
import {decorate,texture} from './decor.mjs'
import {rack,R,W,L,rgb,BED,TIP_LIMIT} from './game.mjs'
const root=document.querySelector('#world')
const renderer=new T.WebGLRenderer({canvas:root,antialias:true,powerPreference:'high-performance'})
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
const scene=new T.Scene(),camera=new T.PerspectiveCamera(53,1,.025,60),over=new T.OrthographicCamera(-3,3,2,-2,.05,20)
scene.background=new T.Color('#201517')
scene.fog=new T.FogExp2(0x24141a,.024)
const rig=decorate(scene)
const hemisphere=new T.HemisphereLight(0xfff9ed,0x698378,1.63);scene.add(hemisphere)
const lamp=new T.DirectionalLight(0xfff5d9,2.04);lamp.position.set(-2,5,1);scene.add(lamp)
const rim=new T.DirectionalLight(0xbadfff,1.2);rim.position.set(2,1,-3);scene.add(rim)
const avatars=new Map()
function shape(parent,geo,color,x,y,z,shine=false){
 const m=new T.Mesh(geo,new T.MeshPhongMaterial({color,specular:shine?0xdddddd:0x262021,shininess:shine?55:19}))
 m.position.set(x,y,z);parent.add(m);return m
}
const sphere=new T.SphereGeometry(1,32,24)
const shade=texture(96,96,c=>{
 const g=c.createRadialGradient(48,48,12,48,48,48);g.addColorStop(0,'#020507ed');g.addColorStop(.45,'#02050788');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,96,96)
})
function shadow(parent,size,y){
 const m=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}))
 m.rotation.x=-Math.PI/2;m.position.y=y;parent.add(m)
}
const initial=rack()
const balls=initial.map(({v,x,z})=>{
 const g=new T.Group();g.position.set(x,BED,z);scene.add(g)
 const b=shape(g,sphere,rgb[v],0,R,0,true);b.scale.setScalar(R)
 shadow(g,R*4,.002)
 if(!v){
  // Six small markings make cloth slip and spin visible on the white.
  const disk=new T.CircleGeometry(.115,16),ink=new T.MeshBasicMaterial({color:0x9e241d})
  for(const axis of [new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)]){
   for(const s of [-1,1]){
    const mark=new T.Mesh(disk,ink)
    mark.position.copy(axis).multiplyScalar(s*1.001)
    mark.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis.clone().multiplyScalar(s))
    b.add(mark)
   }
  }
 }
 return g
})
const up=new T.Vector3(0,1,0)
// Stretches a unit cylinder between two points.
function fit(m,a,b){
 m.position.lerpVectors(a,b,.5);m.scale.y=a.distanceTo(b)
 m.quaternion.setFromUnitVectors(up,new T.Vector3().subVectors(b,a).normalize())
}
function avatar(seat){
 const body=new T.Group(),hips=new T.Group(),torso=new T.Group(),legs=[],loose=[],skin=[0xb97454,0xf5bc91,0x8b4f3a,0xc4936b][seat],vest=[0x254843,0x7c2733,0x1c304c,0x563769][seat]
 // Everything above the legs hangs from the hips, so the player can bend
 // over the table.
 hips.position.y=HIP;torso.position.y=-HIP;hips.add(torso);body.add(hips)
 const part=(col,x,y,z,w,h,d,parent=torso)=>{
  const m=shape(parent,sphere,col,x,y,z);m.scale.set(w,h,d);return m
 }
 shadow(body,1.18,.022)
 part(0x222127,0,.9,0,.192,.162,.129,body)
 for(const s of [-1,1]){
  const leg=new T.Group();body.add(leg);leg.position.set(.098*s,.87,0);legs.push(leg)
  shape(leg,new T.CapsuleGeometry(.083,.65),0x262126,0,-.389,0)
  part(0x171417,0,-.8,-.047,.092,.071,.151,leg)
  const sleeve=part(0xe8dbbd,.242*s,1.263,0,.082,.231,.092);sleeve.rotation.z=.19*s
  const fore=part(0xe6d5b8,.29*s,.986,-.038,.066,.18,.072);fore.rotation.x=.32
  loose.push(sleeve,fore,part(skin,.294*s,.831,-.096,.053,.098,.066))
 }
 shape(torso,new T.CylinderGeometry(.222,.178,.483,12),vest,0,1.166,0).scale.z=.679
 part(0xeee1c9,0,1.403,0,.211,.085,.134)
 part(skin,0,1.485,0,.078,.101,.084)
 const neck=new T.Group(),head=new T.Group()
 neck.position.y=1.49;head.position.y=-1.49;neck.add(head);torso.add(neck)
 part(skin,0,1.649,-.017,.13,.177,.139,head)
 part(0x241814,0,1.754,.004,.141,.105,.151,head);part(0x241814,0,1.681,.073,.13,.118,.078,head)
 for(const s of [-1,1]){
  part(0x241814,s*.048,EYE,-.145,.013,.012,.01,head)
  part(skin,s*.126,1.632,0,.026,.038,.026,head)
  part(0x19151f,s*.035,1.422,-.13,.044,.031,.018)
 }
 part(skin,0,1.624,-.153,.022,.029,.022,head)
 for(let i=0;i<4;i++)part(0xc2984e,0,1.29-i*.078,-.142+i*.005,.012,.012,.012)
 // Arms that reach for the cue while the player lines up a shot.
 const reach=[-1,1].map(s=>{
  const segment=(r1,r2,col)=>shape(body,new T.CylinderGeometry(r1,r2,1,14),col,0,0,0)
  const upper=segment(.057,.074,0xe8dbbd),lower=segment(.042,.057,0xe6d5b8)
  const shoulder=part(0xe8dbbd,0,0,0,.075,.077,.075,body)
  const elbow=part(0xe8dbbd,0,0,0,.058,.058,.058,body)
  const cuff=segment(.047,.05,0xfff2d5),hand=part(skin,0,0,0,.052,.044,.061,body)
  const meshes=[upper,lower,shoulder,elbow,cuff,hand]
  for(const m of meshes)m.visible=false
  return {s,upper,lower,shoulder,elbow,cuff,hand,meshes}
 })
 const tag=document.createElement('div');tag.className='tag';document.body.append(tag)
 scene.add(body);return {body,hips,neck,legs,loose,reach,tag}
}
function bartender(){
 const bar=new T.Group()
 bar.position.set(barPose[0],0,barPose[1]);bar.rotation.y=barPose[2];scene.add(bar)
 const barLight=new T.PointLight(0xffdab1,2.25,2.7)
 barLight.position.set(.25,2.23,1.9);bar.add(barLight)
 const group=(parent,x,y,z)=>{
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
 }
 const body=group(bar,.25,.05,.744),head=group(body,0,1.61,.025)
 const skin=0xbc754d,hair=0x27181a,shirt=0xf6e7c9,vest=0x1d2530,wine=0x8b1929,brass=0xdd9644
 const oval=(parent,c,x,y,z,w,h,d,angle=0)=>{
  const m=shape(parent,sphere,c,x,y,z)
  m.scale.set(w,h,d);m.rotation.z=angle;return m
 }
 const metal=(g,y,h,a,b,c)=>shape(g,new T.CylinderGeometry(a,b,h,24),c,0,y,0,true)
 const torso=shape(body,new T.CylinderGeometry(.233,.18,.51,24),vest,0,1.196,0)
 torso.scale.z=.613
 oval(body,shirt,0,1.42,0,.245,.074,.122)
 // Shirt front, lapels, bow and chain.
 const bib=shape(body,new T.ConeGeometry(.119,.225,3),shirt,0,1.363,.137)
 bib.rotation.z=Math.PI;bib.scale.z=.17
 oval(body,skin,0,1.50,0,.081,.102,.086)
 for(const s of [-1,1]){
  oval(body,0x323540,s*.098,1.355,.143,.034,.132,.011,-s*.49)
  oval(body,wine,s*.046,1.452,.174,.051,.035,.024,s*.2)
  oval(head,skin,s*.135,.028,0,.032,.046,.026)
 }
 oval(body,wine,0,1.452,.18,.028,.027,.027)
 for(let i=0;i<3;i++)oval(body,brass,0,1.236-i*.067,.135,.011,.011,.009)
 oval(body,wine,-.151,1.36,.11,.044,.016,.025,-.15)
 oval(head,skin,0,.04,.012,.145,.19,.139)
 oval(head,skin,0,-.035,.063,.122,.108,.087)
 oval(head,hair,0,.124,-.021,.154,.134,.158)
 oval(head,hair,-.022,.202,.061,.146,.067,.098,.14)
 oval(head,hair,.056,.201,.088,.112,.061,.075,-.27)
 const eyes=[]
 for(const s of [-1,1]){
  oval(head,hair,s*.13,.105,.038,.016,.07,.04)
  oval(head,0x796556,s*.14,.095,.036,.009,.033,.028)
  oval(head,hair,s*.056,.098,.141,.039,.009,.01,s*.1)
  eyes.push(oval(head,0x281b18,s*.055,.06,.146,.012,.016,.008))
  oval(head,hair,s*.034,-.012,.159,.047,.018,.022,-s*.32)
 }
 oval(head,skin,0,.026,.15,.027,.036,.033)
 oval(head,0x652e24,0,-.046,.147,.033,.006,.005)
 const tin=group(body,.1,1.35,.405)
 metal(tin,0,.176,.062,.043,0xa1aab4)
 metal(tin,.112,.05,.032,.062,0xd6cfb8)
 metal(tin,.09,.012,.067,.066,brass)
 metal(tin,.154,.034,.034,.034,0x9da4af)
 metal(tin,-.085,.012,.046,.045,brass)
 const arms=[]
 for(const s of [-1,1]){
  const shoulder=new T.Vector3(.226*s,1.398,.018)
  oval(body,shirt,shoulder.x,shoulder.y,shoulder.z,.088,.091,.084)
  const segment=(c,r)=>shape(body,new T.CylinderGeometry(r,r*.82,1,14),c,0,0,0)
  arms.push({s,shoulder,upper:segment(shirt,.086),elbow:oval(body,shirt,0,0,0,.07,.07,.07),
   lower:segment(skin,.054),cuff:segment(shirt,.078),hand:oval(body,skin,0,0,0,.061,.046,.054)})
 }
 // Both hands stay attached to the shaker as it tilts between pours.
 return (time,visible)=>{
  bar.visible=visible
  if(!visible)return
  const swing=Math.sin(time*14),lift=T.MathUtils.smoothstep(Math.sin(time*.94),-.24,.44)
  body.position.x=.22+.12*Math.sin(time*.52)
  head.rotation.y=.24*Math.sin(time*.76)+.12*lift
  head.rotation.x=.075+.07*Math.sin(time*2.4)+.1*(1-lift)
  for(const eye of eyes)eye.scale.y=(time%4.7<.135)?.002:.016
  tin.position.set(-.012+lift*(.185+swing*.077),1.273+lift*(.27+swing*.042),.395-.02*lift)
  tin.rotation.z=-.88-lift*(.22+.16*Math.cos(time*14))
  for(const {s,shoulder,upper,elbow,lower,cuff,hand} of arms){
   const palm=new T.Vector3(0,s>0?.14:-.074,.021).applyQuaternion(tin.quaternion).add(tin.position)
   const joint=elbow.position.set(s*.325+lift*.063,1.242+lift*(.102+s*.061),.199)
   hand.position.copy(palm);hand.rotation.z=tin.rotation.z
   fit(upper,shoulder,joint);fit(lower,joint,palm)
   fit(cuff,joint,joint.clone().lerp(palm,.29))
  }
 }
}
const animateBar=bartender()
// A cue is 1.47 m long. TIP is the gap from the centre of the cue ball to the
// tip before any pull back. My own cue is drawn over everything in the view
// from above. The cue of the player I am watching sits in the room.

function stick(overlay){
 const cue=new T.Group();scene.add(cue)
 const shaft=(distance,h,r,col,ratio=1)=>{
  const s=shape(cue,new T.CylinderGeometry(r*ratio,r,h,18),col,0,0,TIP+distance+h*.5);s.rotation.x=Math.PI/2
  if(overlay){s.renderOrder=3;s.material.depthTest=false}
 }
 shaft(0,.018,.0062,0x448b9a);shaft(.018,.86,.0066,0xffd591,1.75);shaft(.878,.56,.0116,0x402222,1.3);shaft(.884,.045,.0122,0xd69f52)
 return cue
}
const cue=stick(true),rival=stick(false),watched={}
// A little thicker than life, so it reads from across the room.
rival.visible=false;rival.scale.set(1.4,1.4,1)
const restShaft=shape(scene,new T.CylinderGeometry(.012,.014,1,12),0x995636,0,0,0)
const restHead=shape(scene,new T.BoxGeometry(.108,.023,.023),0xe8c371,0,0,0,true)
const restFoot=shape(scene,new T.CylinderGeometry(.009,.01,1,12),0xe8c371,0,0,0,true)
const path=new T.Group();scene.add(path)
const guide=new T.Line(new T.BufferGeometry(),new T.LineDashedMaterial({color:0xfff7d2,dashSize:.058,gapSize:.035,transparent:true,opacity:.88}))
const ring=new T.Mesh(new T.RingGeometry(R*.93,R*1.09,32),new T.MeshBasicMaterial({color:0xffefc8,side:T.DoubleSide}))
ring.rotation.x=-Math.PI/2;path.add(guide,ring)
const dest=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffcc70}));path.add(dest)
function line(obj,a,b){obj.geometry.setFromPoints([a,b]);obj.geometry.computeBoundingSphere();obj.computeLineDistances()}
const V=T.Vector3
function aim(angle,power,coords,english,follow){
 const [x,z]=coords[0],d=new V(Math.sin(angle),0,-Math.cos(angle)),a=new V(x,BED+R,z)
 cue.position.copy(a).addScaledVector(d,-power*PULL)
 cue.position.addScaledVector(new V(-d.z,0,d.x),english*TIP_LIMIT*R)
 cue.position.y+=follow*TIP_LIMIT*R
 cue.rotation.y=-angle
 let reach=Math.min((Math.sign(d.x)*(W-R)-x)/d.x||Infinity,(Math.sign(d.z)*(L-R)-z)/d.z||Infinity),hit
 for(const p of coords.slice(1)){
  if(!p)continue
  const rel=new V(p[0]-x,0,p[1]-z),proj=rel.dot(d),delta=R*R*4-rel.lengthSq()+proj*proj
  if(proj<=0||delta<0)continue
  const dist=proj-Math.sqrt(delta)
  if(dist<reach){reach=dist;hit=new V(p[0],a.y,p[1])}
 }
 const end=a.clone().addScaledVector(d,reach)
 line(guide,a,end);ring.position.copy(end);dest.visible=!!hit
 if(hit)line(dest,hit,hit.clone().addScaledVector(hit.clone().sub(end).normalize(),.35))
}
// The player being watched: their cue on the cue ball, following the aim they
// send, and their figure bent over the table holding it.
function walkTo(av,target,others,dt){
 const pos=av.body.position,x=pos.x,z=pos.z
 if(stepToStance(pos,target,others,dt*2.75))return true
 relax(av)
 if(Math.hypot(x-pos.x,z-pos.z)>.001){
  av.body.rotation.y=Math.atan2(x-pos.x,z-pos.z)
  av.legs[0].rotation.x=Math.sin(performance.now()*.013)*.44
  av.legs[1].rotation.x=-av.legs[0].rotation.x
 }
 return false
}
function watch(aim,ball,av,dt,players,self){
 const same=watched.id===av,k=same?1-Math.exp(-dt*16):1
 watched.id=av
 const delta=aim[0]-(watched.angle??aim[0])
 watched.angle=(watched.angle??aim[0])+Math.atan2(Math.sin(delta),Math.cos(delta))*k
 for(const [i,key] of [[1,'power'],[2,'english'],[3,'follow']])watched[key]=(watched[key]??aim[i])+(aim[i]-(watched[key]??aim[i]))*k
 const {angle,power,english,follow}=watched
 const pose=stance(ball,angle,english,follow,power,players,self,same?av:null)
 const axis=pose.end.clone().sub(pose.tip).normalize()
 rival.scale.z=pose.tip.distanceTo(pose.end)/1.438
 rival.quaternion.setFromUnitVectors(new V(0,0,1),axis)
 rival.position.copy(pose.tip).addScaledVector(axis,-TIP*rival.scale.z)
 if(pose.rest){
  const [head,palm]=pose.rest
  restShaft.visible=restHead.visible=restFoot.visible=true
  fit(restShaft,head,palm.clone().lerp(head,-.13))
  restHead.position.copy(head);restHead.rotation.y=-angle
  fit(restFoot,head,head.clone().setY(BED))
 }
 if(!pose.feet){relax(av);return}
 const {body,hips,legs}=av
 av.returning=true;av.side=pose.side
 const distance=body.position.distanceTo(pose.feet)
 if(!walkTo(av,pose.feet,players.filter(p=>p!==self),dt))return
 body.rotation.y=pose.yaw;hips.rotation.x=-pose.bend;av.neck.rotation.x=pose.lift
 for(const m of av.loose)m.visible=false
 for(const arm of pose.arms){
  const rig=av.reach.find(r=>r.s===arm.s)
  for(const m of rig.meshes)m.visible=true
  rig.shoulder.position.copy(arm.shoulder)
  rig.elbow.position.copy(arm.elbow)
  rig.hand.position.copy(arm.hand)
  fit(rig.upper,arm.shoulder,arm.elbow);fit(rig.lower,arm.elbow,arm.hand)
  fit(rig.cuff,arm.elbow.clone().lerp(arm.hand,.73),arm.elbow.clone().lerp(arm.hand,.91))
  const leg=legs[arm.s>0?1:0]
  leg.rotation.z=arm.s*.115
  leg.rotation.x=(arm.s===pose.side?-.17:.17)+(distance>.02?Math.sin(performance.now()*.016)*.08:0)
 }
}
function relax(av){
 av.hips.rotation.x=av.neck.rotation.x=0
 for(const leg of av.legs)leg.rotation.z=0
 for(const m of av.loose)m.visible=true
 for(const arm of av.reach)for(const m of arm.meshes)m.visible=false
}
function resize(){
 const w=innerWidth,h=innerHeight
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=Math.min(84,53+Math.max(0,1.5-w/h)*30);camera.updateProjectionMatrix()
 const vertical=w/h<.93
 over.up.set(vertical?0:-1,0,vertical?-1:0);over.lookAt(0,0,0)
 // Reserve the second HUD row on narrow screens without covering the top pockets.
 const stacked=w<=550,margin=stacked?206:vertical?163:h<=560?144:205
 const available=Math.max(100,h-margin)
 const span=vertical?Math.max(1.19,2.08*w/available):Math.max(2.19,1.18*w/available)
 const shift=stacked?56*span/w:0
 over.left=-span;over.right=span;over.top=h/w*span+shift;over.bottom=-h/w*span+shift;over.updateProjectionMatrix()
}
over.position.set(0,3.85,0);over.up.set(-1,0,0);over.lookAt(0,0,0)
resize();window.addEventListener('resize',resize)
const bartenderBox=new T.Box3(new T.Vector3(-4.76,1.18,-3.78),new T.Vector3(-3.85,1.96,-2.91))
export function hitsBartender(x,y){
 picker.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),camera)
 return picker.ray.intersectsBox(bartenderBox)
}
const jukeboxBox=new T.Box3(new T.Vector3(2.8,0,-3.4),new T.Vector3(4.45,2.32,-2.24))
const picker=new T.Raycaster()
export function hitsJukebox(x,y){
 picker.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),camera)
 return picker.ray.intersectsBox(jukeboxBox)
}
export function angleAt(x,y){
 const p=new V(2*x/innerWidth-1,1-2*y/innerHeight,0).unproject(over),b=balls[0].position
 return Math.atan2(p.x-b.x,b.z-p.z)
}
export function draw(s,id,view,dt){
 const me=s.players.find(p=>p.id===id),table=view.table
 camera.position.set(me.x,EYE,me.z)
 camera.rotation.set(view.pitch,-view.yaw,0,'YXZ')
 camera.updateMatrixWorld()
 const active=table&&!s.waiting&&!s.rolling&&s.turn===id&&!s.over&&s.balls[0]
 animateBar(performance.now()/1000,!table)
 rig.visible=!table;cue.visible=path.visible=!!active
 const watching=s.aim&&s.turn!==id&&!s.rolling&&!s.over&&s.balls[0]
 rival.visible=!!watching
 restHead.visible=restShaft.visible=restFoot.visible=false
 if(!watching)delete watched.id
 if(s){
  balls.forEach((b,i)=>{
   const p=s.balls[i];b.visible=!!p
   if(!p)return
   const depth=p[2]||0
   const ball=b.children[0],shadow=b.children[1]
   b.position.set(p[0],BED-depth,p[1])
   shadow.visible=p.length===2
   const shade=1-T.MathUtils.smoothstep(depth,0,.16)
   ball.material.color.set(rgb[initial[i].v]).multiplyScalar(shade)
   ball.material.specular.setScalar(.73*shade)
   if(!i){
    ball.children.forEach(mark=>mark.visible=depth<.04)
    if(s.rolling&&s.spin){
     const [rx,rz,side]=s.spin,axis=new V(rz,side,-rx),speed=axis.length()
     if(speed>0)ball.rotateOnWorldAxis(axis.normalize(),dt*speed/R)
    }
   }
  })
  if(active)aim(view.angle,view.power,s.balls,view.english,view.follow)
  for(const p of s.players){
   if(p.id===id)continue
   if(s.waiting?.ids.includes(p.id)){
    const av=avatars.get(p.id)
    if(av){av.body.visible=false;av.tag.hidden=true}
    continue
   }
   if(!avatars.has(p.id)){
    const av=avatar(p.seat);avatars.set(p.id,av);av.body.position.set(p.x,0,p.z)
   }
   const av=avatars.get(p.id),{body,tag,legs}=av
   const v=new V(p.x,0,p.z)
   // Whoever is lining up a shot is shown at the cue, in both views.
   const lining=!!watching&&p.id===s.turn
   if(lining){
    watch(s.aim,s.balls[0],av,dt,s.players,p)
    body.visible=true;v.copy(body.position)
   }else{
    if(av.hips.rotation.x)relax(av)
    const walk=v.distanceTo(body.position)>.003
    if(av.returning)av.returning=!walkTo(av,v,s.players.filter(q=>q!==p),dt)
    if(!av.returning){body.position.copy(v);body.rotation.y=-p.yaw}
    v.copy(body.position)
    body.visible=!table&&camera.position.distanceTo(body.position)>.48
    legs[0].rotation.x=walk?Math.sin(performance.now()*.013)*.44:0;legs[1].rotation.x=-legs[0].rotation.x
   }
   const pos=v.setY(lining&&av.hips.rotation.x?1.7:2).project(table?over:camera)
   tag.hidden=!body.visible||pos.z>=1||!table&&pos.z<0
   tag.textContent=p.name;tag.style.left=(pos.x+1)*50+'%';tag.style.top=(1-pos.y)*50+'%'
  }
 }
 for(const [key,av] of avatars)if(!s?.players.some(p=>p.id===key)){
  scene.remove(av.body);av.tag.remove();avatars.delete(key)
 }
 renderer.render(scene,table?over:camera)
}
