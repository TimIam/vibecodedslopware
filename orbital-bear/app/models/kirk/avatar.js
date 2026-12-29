import * as T from 'three'
import {between,perch} from '../../core/santa.js'

// Coordinates in suit space, Y up, positive Z toward camera.
// The head turns about the neck, where the helmet meets the collar. Head art is still drawn from the middle of the skull.
const NECK=400, SKULL=236, WAIST=225
export function create(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-500,500,500,-500,1,4000)
  camera.position.z=2000
  function put(parent,obj,x=0,y=0,z=0){parent.add(obj);obj.position.set(x,y,z);return obj}
  const group=(p,...xyz)=>put(p,new T.Group(),...xyz)
  const root=group(scene), torso=group(root,0,WAIST), neck=group(root,0,NECK), head=group(neck,0,SKULL), helmet=group(head)
  put(scene,new T.HemisphereLight(0xfff9ef,0xb3bfdc,1.42))
  put(scene,new T.DirectionalLight(0xffecd4,2.18),-5,6,5)
  put(scene,new T.DirectionalLight(0x99dbff,3.25),4,3,-4)
  put(scene,new T.DirectionalLight(0xcceaff,.48),3,1,4)
  const mat=(color,shine=12,specular=0x171717)=>new T.MeshPhongMaterial({color,shininess:shine,specular,side:T.DoubleSide})
  const white=mat(0xe9e7dd,48), cloth=mat(0xdad6c9), red=mat(0xb31e2a,36), blue=mat(0x375a95)
  const metal=mat(0x7b8493,28,0x454950), seal=mat(0x222936), black=mat(0x0c111c,8,0x040404)
  const skin=mat(0xb4da55,8,0x060605), eyelid=mat(0x271d19,19,0x111111), eyeWhite=mat(0xfff9ed,50)
  const iris=mat(0x0b0810,65,0x282828), gleam=new T.MeshBasicMaterial({color:0xffffff})
  const lamp=mat(0xffe3a4,36), cyan=new T.MeshBasicMaterial({color:0x75f6ff})
  const sphere=new T.SphereGeometry(1,36,24), drum=new T.CylinderGeometry(1,1,1,48)
  function mesh(g,geo,m,...xyz){return put(g,new T.Mesh(geo,m),...xyz)}
  function ball(g,m,x,y,z,a,b=a,c=a){const o=mesh(g,sphere,m,x,y,z);o.scale.set(a,b,c);return o}
  function band(g,m,x,y,z,r,h,d=r){const o=mesh(g,drum,m,x,y,z);o.scale.set(r,h,d);return o}
  function disc(g,m,x,y,z,r,d){const o=band(g,m,x,y,z,r,d);o.rotation.x=Math.PI/2;return o}
  function wire(g,m,r,...points){
    return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),24,r,10),m)
  }
  const pow=(x,n)=>Math.sign(x)*Math.abs(x)**n
  // Loft closed horizontal or front-facing contours, sharing normals around the seam.
  function loft(parent,m,rows,vertex,n=96){
    const pos=[],idx=[]
    rows.forEach((row,i)=>{
      for(let j=0;j<n;j++){
        const a=j*Math.PI*2/n,k=i*n+j,l=i*n+(j+1)%n
        pos.push(...vertex(row,Math.cos(a),Math.sin(a),a))
        if(i)idx.push(k-n,l-n,k,k,l-n,l)
      }
    })
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
    return mesh(parent,geo,m)
  }
  const shape=([y,r,d,z=0],x,s)=>[r*x,y,d*s+z]
  // Tapered jaw and swept fringe.
  loft(head,skin,[[-235,10,10],[-224,87,87],[-204,117,114],[-175,125,122],[-110,130,127],[85,132,129],[131,123,119],[153,100,99],[162,1,1]],shape).position.z=46
  // Two combed surfaces share a recessed part on the right. Along a lock
  // u runs from the part to the temple, v from the hairline to the crown.
  const locks=mat(0xffffff,32,0x1e160f)
  locks.vertexColors=true
  function sweep(shortSide){
    const cols=56,front=112,rows=146,geo=new T.PlaneGeometry(1,1,cols,rows)
    const pos=geo.attributes.position,colors=[],tint=new T.Color()
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const u=j/cols,v=Math.min(1,i/front),back=Math.max(0,(i-front)/(rows-front))
      const arch=Math.sin(Math.PI*u),crest=Math.sin(Math.PI*v)
      const wave=v+.028*arch*Math.sin(9*v+u*5)+.012*Math.sin(4*u+15*v)
      const ridges=Math.sin(wave*47)+.37*Math.sin(wave*109+.6)
      const grain=.06*Math.sin(wave*265)+.05*Math.sin(wave*179+1)
      const lift=arch**.65,root=68+14*v
      const x=root*(1-u)+(shortSide?1:-1)*(130+9*crest+3*v-5*v**7)*u+(shortSide?1:-1)*crest*lift*9
      const bottom=shortSide?111-66*u*u+6*arch:111-47*u**4-15*arch+7*Math.sin(2*Math.PI*u)-7*Math.sin(3*Math.PI*u)
      const top=shortSide?166-32*u*u:166+26*arch-32*u**3
      const y=bottom+(top-bottom)*v+lift*(shortSide?7:14)*crest+lift*ridges*1.6
      const curve=Math.sqrt(Math.max(.02,1-(x/141)**2))
      const z=46+curve*(129+lift*(shortSide?9:18)+(13+15*lift)*crest-66*v**4+1.45*ridges-6*(1-u)**8)-14*u**8
      // Continue the same strands over the crown and around the temples.
      const bend=back*Math.PI/2
      const side=u**6
      pos.setXYZ(i*(cols+1)+j,
        x*(1+.045*side*Math.sin(2*bend)-.08*back**3),
        y+Math.sin(2*bend)*(11+side*7)-back**2*(68+side*41),
        46+(z-46)*Math.cos(bend)-Math.sin(bend)*(105-55*side)-side*31*(1-v))
      const light=(.78+.22*lift)*(.85+.15*crest)*(1+.10*ridges+grain)
      tint.setHex(0x925b3e).multiplyScalar(light)
      colors.push(tint.r,tint.g,tint.b)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    mesh(head,geo,locks)
  }
  sweep(false);sweep(true)
  const freckles=mat(0x75994e,8,0x020202)
  for(const side of [-1,1])for(const [x,y,r] of [[76,-110,3.3],[88,-104,4],[97,-111,2.8]]){
    ball(head,freckles,side*x,y,46+127*Math.sqrt(1-(x/130)**2),r,r,r)
  }
  let lastColor=-1,outline
  const eyes=[]
  for(const side of [-1,1]){
    const e=group(head,side*81,-54,145), pupil=group(e)
    ball(e,eyeWhite,0,0,0,42,47,41)
    ball(pupil,iris,0,0,40,12,13.5,3.6)
    ball(pupil,gleam,-3.5,5,43.4,2.3)
    const lid=ball(head,eyelid,side*81,-54,157,37,3,5)
    eyes.push({e,pupil,lid,side})
  }
  // Wrap a dynamic mouth around the lower face.
  const sheet=document.createElement('canvas');sheet.width=512;sheet.height=256
  const ctx=sheet.getContext('2d'),map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace
  const mouthGeo=new T.PlaneGeometry(236,118,48,12),v=mouthGeo.attributes.position
  for(let i=0;i<v.count;i++){
    const a=v.getX(i)/128,y=v.getY(i)-148,r=128+Math.min(0,y+110)*.079
    v.setXYZ(i,(r+3)*Math.sin(a),y,46+r*Math.cos(a))
  }
  const lip=mesh(head,mouthGeo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  lip.renderOrder=1
  function speak(p,away){
    const m=p.mouth*(1-away),s=p.smile-p.frown*.8,w=195+25*p.smile-81*p.pucker-32*m
    const h=15+79*m+12*p.smile, bend=39*s
    ctx.clearRect(0,0,512,256);ctx.save();ctx.translate(256,110+14*m)
    ctx.beginPath();ctx.moveTo(-w,-bend)
    ctx.bezierCurveTo(-w,-bend-h*.62,-w*.53,-h*.77,0,-h*.77)
    ctx.bezierCurveTo(w*.53,-h*.77,w,-bend-h*.62,w,-bend)
    ctx.bezierCurveTo(w,h*.56-bend,w*.67,h,0,h)
    ctx.bezierCurveTo(-w*.67,h,-w,h*.56-bend,-w,-bend)
    ctx.closePath();ctx.lineWidth=10;ctx.strokeStyle=outline;ctx.stroke()
    ctx.fillStyle='#240f18';ctx.fill();ctx.clip()
    ctx.fillStyle='#cb5c65';ctx.beginPath();ctx.ellipse(0,h+16,114,47*m,0,0,7);ctx.fill()
    ctx.fillStyle='#fffaeb';ctx.beginPath();ctx.roundRect(-w+13,-150,2*w-26,150-h*.77+10+11*p.smile+5*m,12);ctx.fill()
    ctx.restore();map.needsUpdate=true
  }
  // The outer shell rolls inward to a rubber gasket and dark padded lining.
  const rim=([r,z],x,y)=>[r*pow(x,.81)*(1-.045*y),r*pow(y,y>0?.92:.64)*.96-2,z]
  const shell=(m,rows)=>loft(helmet,m,rows,rim,144)
  shell(white,[[1,-264],[125,-247],[205,-194],[253,-110],[272,-36],[273,38],[267,100],[255,150],[248,169],[242,175],[238,174]])
  shell(metal,[[238,174],[235,178],[231,178],[228,174]])
  shell(seal,[[228,174],[225,177],[220,175],[218,167],[218,151],[223,133]])
  shell(black,[[223,133],[228,42],[221,-78],[182,-147],[105,-194],[1,-202]])
  shell(metal,[[272.5,-31],[274,-28],[275,-21],[274,-18]])
  const glass=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec3 v;
      void main(){v=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;
      void main(){
        vec3 n=normalize(v)*sign(v.z);
        float f=pow(1.-abs(n.z),2.);
        vec2 p=n.xy;
        float d=length((p-vec2(-.39,.39))*vec2(8.,5.));
        float shine=.13*exp(-d*d)+.13*(1.-smoothstep(.48,.55,d));
        shine+=.22*exp(-pow(abs(p.x-.64)*48.,2.)-pow(abs(p.y+.04)*3.4,2.));
        gl_FragColor=vec4(mix(vec3(.35,.68,.95),vec3(1.),smoothstep(0.,.18,shine)),.012+.55*f+shine);
      }`})
  const visor=shell(glass,Array.from({length:40},(_,i)=>{const a=i*1.37/39;return [Math.max(.01,224*Math.sin(a)),146+117*Math.cos(a)]}))
  visor.renderOrder=3
  for(const s of [-1,1]){
    const ear=group(helmet,s*272,-15,20);ear.rotation.y=s*1.15
    ball(ear,red,0,0,0,58,109,31)
    ball(ear,seal,0,0,12,57,95,34)
    disc(ear,metal,0,0,46,43,15);disc(ear,black,0,0,53,34,6)
    disc(ear,blue,0,0,57,25,4)
    for(let i=-2;i<=2;i++)ball(ear,black,0,i*7,60,18-Math.abs(i)*3,2,2)
    const pod=group(helmet,s*113,222,141);pod.rotation.z=-s*.41
    ball(pod,red,0,0,-21,48,30,62)
    ball(pod,seal,0,-3,16,39,21,30)
    for(const x of [-15,15]){
      disc(pod,black,x,-4,40,14,9);disc(pod,metal,x,-4,45,12,5)
      ball(pod,lamp,x,-4,48,8.7,8.7,4)
    }
    const port=group(helmet,202*s,-170,134);port.rotation.y=s*.6
    disc(port,metal,0,0,0,18,10);disc(port,seal,0,0,6,12,6);disc(port,black,0,0,10,8,3)
  }
  // Pressure ring, life support pack and stitched suit panels.
  for(const [y,r,h,m] of [[137,133,32,metal],[149,146,15,white],[163,142,17,seal],[173,148,8,metal]])
    band(torso,m,0,y,0,r,h,r*.94)
  loft(torso,cloth,[[-24,1,1],[-13,80,69],[6,100,80],[48,96,80],[99,88,78],[134,116,87],[144,81,64]],shape)
  ball(torso,metal,0,73,-73,131,108,63)
  band(torso,seal,0,4,0,99,16,82)
  for(const s of [-1,1]){
    wire(torso,blue,10,[75*s,132,56],[60*s,101,66],[64*s,55,66],[81*s,15,49])
    disc(torso,metal,69*s,38,64,15,12);disc(torso,seal,69*s,38,71,10,6)
    wire(torso,metal,6,[69*s,38,72],[95*s,16,75],[131*s,26,14],[122*s,68,-65])
  }
  const panel=group(torso,0,81,80)
  function box(g,m,x,y,z,w,h,d){return mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z)}
  box(panel,metal,0,0,0,91,60,23);box(panel,white,0,0,11,85,54,9)
  box(panel,seal,-9,8,17,51,18,3)
  for(let i=0;i<4;i++)box(panel,cyan,-27+i*11,8,19,7,9,1)
  for(let i=0;i<3;i++)disc(panel,[red,blue,seal][i],-26+18*i,-12,17,6,5)
  disc(panel,blue,27,0,17,12,5);ball(panel,white,27,0,21,3,9,2).rotation.z=-.65
  band(torso,seal,0,156,0,120,73);const chains=[]
  for(const s of [-1,1]){
    const arm=group(torso,104*s,112,0), elbow=group(arm,0,-96,0)
    ball(arm,cloth,0,-41,0,42,77,42);band(arm,blue,0,-60,0,42,16)
    ball(elbow,cloth,0,-35,0,39,68,39)
    for(let j=0;j<3;j++)band(elbow,white,0,-15-j*13,0,39,6)
    band(elbow,blue,0,-73,0,43,28);band(elbow,metal,0,-88,0,42,5)
    ball(elbow,cloth,0,-119,0,36,49,31)
    for(let j=-1;j<=1;j++)ball(elbow,white,j*19,-149+5*j*s,4,15,33,22)
    ball(elbow,white,-s*28,-124,19,17,33,17).rotation.z=-s*.52
    const leg=group(torso,49*s,0,0),knee=group(leg,0,-93,0)
    ball(leg,cloth,0,-48,0,52,73,51);band(leg,red,0,-39,0,54,17)
    ball(knee,cloth,0,-21,0,50,62,51)
    band(knee,seal,0,-63,0,57,68);band(knee,metal,0,-33,0,58,12)
    for(let j=0;j<2;j++)box(knee,metal,0,-51-17*j,55,53,10,8)
    ball(knee,cloth,0,-94,21,63,30,85)
    band(knee,seal,0,-115,20,66,21,89);band(knee,metal,0,-103,20,65,6,88)
    chains.push({s,arm,elbow,leg,knee})
  }
  const down=new T.Vector3(0,-1,0),target=new T.Quaternion(),dir=new T.Vector3(),inv=new T.Quaternion()
  function aim(bone,tracked,rest,s,dt){
    dir.fromArray(tracked||rest)
    if(tracked&&dir.y<0&&s)dir.x=s*Math.max(.18,dir.x*s)
    target.setFromUnitVectors(down,dir.normalize())
    bone.quaternion.slerp(target.premultiply(inv.copy(bone.parent.getWorldQuaternion(new T.Quaternion())).invert()),1-Math.exp(-17*dt))
  }
  let height=0,bottom=0,width=0,H=0
  function render(p,w,h){
    if(w!==width||h!==H){renderer.setSize(w,h,false);width=w;H=h}
    const b=p.body,away=p.afk,dt=p.dt
    root.scale.setScalar(b.zoom)
    root.position.set(200*(b.x+p.shake),b.bob*90+p.squash*78,0)
    torso.rotation.set(0,p.tYaw*.7,-b.roll-.38*p.tRoll)
    const lean=torso.rotation.z,reach=NECK-WAIST // the neck stays on the collar as the body leans
    neck.position.set(-reach*Math.sin(lean),WAIST+reach*Math.cos(lean)+4*p.breath+55*p.pop,0)
    neck.rotation.set(.65*p.pitch+away*.22,.83*p.yaw,-.73*p.roll,'YXZ')
    lamp.emissive.setRGB(p.helmet,p.helmet*.8,p.helmet*.45)
    for(const {e,pupil,lid,side} of eyes){
      const open=1-Math.max(away,side<0?p.blinkL:p.blinkR)
      e.position.y=lid.position.y=-54+10*p.brow
      e.scale.y=Math.max(.03,open*(1+.12*p.brow))
      e.rotation.z=-side*Math.min(0,p.brow)*.45
      e.visible=open>.1;lid.visible=!e.visible
      pupil.rotation.set(p.gazeY*.53,p.gazeX*.58-side*.055,0)
      pupil.scale.x=pupil.scale.y=1-.28*Math.max(0,p.brow)
    }
    if(lastColor!==p.skin){
      lastColor=p.skin
      skin.color.setHex(p.skin)
      freckles.color.copy(skin.color).multiplyScalar(.49)
      outline=freckles.color.getStyle()
    }
    speak(p,away)
    for(const {s,arm,elbow,leg,knee} of chains){
      const side=s>0?'Left':'Right', get=n=>p.limbs?.[side+n]
      aim(arm,get('Arm'),[s*(.81+.025*p.breath),-1,.06],s,dt)
      aim(elbow,get('ForeArm'),[s*.54,-1,.29],0,dt)
      aim(leg,get('UpLeg'),[s*.14,-1,0],s,dt)
      aim(knee,get('Leg'),[s*.07,-1,0],0,dt)
    }
    const f=p.frame,k=height?1-Math.exp(-9*dt):1
    const size=Math.max([996,790,629][f],[835,720,644][f]*h/w)
    height+=(size-height)*k
    bottom+=([-42,157,322][f]-bottom)*k
    // Reserve space immediately on fast lean-ins, before the shared camera spring catches up.
    const high = root.position.y + b.zoom * (neck.position.y + SKULL * Math.cos(neck.rotation.x) * Math.cos(neck.rotation.z) + 265
      + 105 * Math.abs(Math.sin(neck.rotation.x)) + 75 * Math.abs(Math.sin(neck.rotation.z)))
    const visible = Math.max(height*p.room, (high-bottom)/.95)
    camera.top=bottom+visible;camera.bottom=bottom
    camera.right=visible*w/(2*h);camera.left=-camera.right
    camera.updateProjectionMatrix();renderer.render(scene,camera)
  }
  function screen(x,y,z){return head.localToWorld(new T.Vector3(x,y,z)).project(camera)}
  return {render,
    pivot:()=>({neck:neck.position.toArray(),skull:root.worldToLocal(head.getWorldPosition(new T.Vector3())).toArray()}), // for tests
    anchor(){const a=screen(0,0,0);return {x:.5+a.x/2,y:.5-a.y/2,r:252/(camera.top-camera.bottom)}},
    crown(p,w,h){
      const point=x=>{const v=screen(x,240,0);return [(1+v.x)*w/2,(1-v.y)*h/2]}
      return between(point(-132),point(132),{rise:.11,yaw:neck.rotation.y,pitch:neck.rotation.x,skull:perch({y:240,half:132},[0,0,0],[272,262,265])})
    },
    dispose(){scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});map.dispose();renderer.dispose();renderer.forceContextLoss()}
  }
}
