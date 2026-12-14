import * as T from 'three'
import {bar,stools,jukebox,plants,drinks,couches} from './lounge.mjs'
import {W,L,D,LINE,SPOTS,pockets,BED,RAIL,CORNER,MIDDLE,CORNER_END,MIDDLE_END} from './game.mjs'
let seed=4567
function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
export function texture(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h
 paint(c.getContext('2d',{willReadFrequently:true}),w,h)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 return map
}
function noise(c,w,h,a){
 const d=c.getImageData(0,0,w,h)
 for(let i=0;i<d.data.length;i+=4){const k=(rnd()-.5)*a;for(let j=i;j<i+3;j++)d.data[j]+=k}
 c.putImageData(d,0,0)
}
function radial(c,x,y,r,from,to){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,from);g.addColorStop(1,to);c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function timber(c,w,h){
 c.fillStyle='#a35a34';c.fillRect(0,0,w,h)
 for(let i=0;i<1200;i++){
 c.fillStyle=rnd()>.4?'rgba(36,4,0,'+rnd()*.19+')':'rgba(255,198,114,'+rnd()*.12+')'
 c.fillRect(rnd()*w*.9-w*.4,rnd()*h,w*rnd()+10,rnd()*2)
 }
 noise(c,w,h,15)
}
function floor(c,w,h){
 c.fillStyle='#321b15';c.fillRect(0,0,w,h)
 for(let j=0;j<44;j++)for(let i=-1;i<=9;i++){
 const x=i*240+j*93%240,y=j*35
 c.save();c.translate(x,y);timber(c,238,33);c.fillStyle='rgba(32,9,6,'+(.1+rnd()*.45)+')';c.fillRect(0,0,238,33);c.restore()
 }
}
function rug(c,w,h){
 c.fillStyle='#6f2423';c.fillRect(0,0,w,h)
 for(const b of [5,12,23,31,96,101,115,125]){
 c.strokeStyle=b%2?'#d79750':'#2a2220';c.lineWidth=b===31?10:4;c.strokeRect(b,b,w-b*2,h-b*2)
 }
 for(let x=60;x<w;x+=62)for(let y=60;y<h;y+=62){
 c.save();c.translate(x,y);c.rotate(Math.PI/4)
 const edge=x<120||x>w-125||y<120||y>h-125
 c.strokeStyle=edge?'#df9e58':'#ac5136';c.lineWidth=3
 c.strokeRect(-20,-20,40,40);c.rotate(Math.PI/4);c.strokeRect(-13,-13,26,26)
 c.fillStyle=edge?'#2c2e28':'#622223';c.fillRect(-8,-8,16,16);c.restore()
 }
 radial(c,w/2,h/2,w*.64,'#180900f5','#18090000');noise(c,w,h,40)
}
function felt(c,w,h){
 c.fillStyle='#086449';c.fillRect(0,0,w,h)
 radial(c,w*.52,h*.38,h*.62,'#27995e','#05634900')
 radial(c,w*.47,h*.78,w*.55,'#168158','#06745a00')
 c.strokeStyle='#efffdbbd';c.lineWidth=2.4;c.beginPath()
 let line=(LINE+L)*w/(2*W)
 c.moveTo(0,line);c.lineTo(w,line);c.moveTo(w/2+D*w/(W*2),line);c.arc(w/2,line,D*w/(W*2),0,Math.PI);c.stroke()
 c.fillStyle='#efffdbbd'
 for(const [x,z] of SPOTS.slice(2)){c.beginPath();c.arc((x+W)*w/2/W,(z+L)*w/2/W,3,0,7);c.fill()}
 for(let i=0;i<29;i++){c.strokeStyle='rgba(0,18,14,'+(.065*(1-i/29))+')';c.lineWidth=3;c.strokeRect(i,i,w-2*i,h-2*i)}
 for(const [x,z] of pockets)radial(c,(x+W)*w/2/W,(z+L)*w/2/W,62,'#000a','#0000')
 noise(c,w,h,22)
}
function skyline(c,w,h){
 c.fillStyle='#10142c';c.fillRect(0,0,w,h)
 radial(c,380,475,520,'#794956','#13366b55')
 for(let j=0;j<35;j++){
 const x=rnd()*w,y=260+rnd()*400,b=30+rnd()*100
 c.fillStyle=j<10?'#28304b':'#0e1629';c.fillRect(x,y,b,h);c.fillRect(x+b/2,y-30,3,40)
 for(let i=x+5;i<x+b-8;i+=12)for(let k=y+6;k<h;k+=17)if(rnd()>.57){c.fillStyle=['#ffc078','#e1fff5','#6f97cf','#5577ac','#242a48'][Math.floor(rnd()*5)];c.fillRect(i,k,5,8)}
 }
 c.fillStyle='#1c488533';c.fillRect(0,0,w,h)
 for(let j=0;j<700;j++){c.fillStyle='#93bfeb36';c.fillRect(rnd()*w,rnd()*h,1,rnd()*18)}
}
function sign(c,w,h){
 c.translate(w/2,h/2);c.rotate(-.065);c.textAlign='center';c.textBaseline='middle'
 c.font='italic bold 215px "Brush Script MT","Segoe Script",cursive'
 const width=c.measureText('After Hours').width;c.scale(1260/width,1)
 for(const blur of [90,60,26,10,0]){
 c.shadowColor='#ff321c';c.shadowBlur=blur;c.fillStyle=blur?'#ff502c':'#ffdfae'
 c.fillText('After Hours',0,0)
 c.strokeStyle=c.fillStyle;c.lineWidth=6;c.beginPath();c.moveTo(-width*.43,128);c.quadraticCurveTo(0,95,width*.47,115);c.stroke()
 }
}
function label(c,w,h,text,size=50){
 c.textAlign='center';c.textBaseline='middle';c.font='600 '+size+'px Cinzel,Georgia';c.fillStyle='#ffdb8a';c.fillText(text,w/2,h/2,w*.95)
}
const lighting=`
 vec3 p=vRoom, n=normalize(vNrm), eye=normalize(cameraPosition-p);
 float top=max(0.,n.y);
 vec3 lum=vec3(.33,.242,.209)+top*vec3(.19,.149,.12);
 float t=length(p.xz*vec2(.7,.44));
 lum+=vec3(1.12,1.19,1.05)*(1.-smoothstep(.15,1.7,t))*(.43+top*.58)*smoothstep(.1,.9,p.y);
 vec3 d=vec3(abs(p.x)-2.13,p.y-2.27,p.z+5.18);
 lum+=vec3(3.9,1.57,.45)/(.28+dot(d,d)*2.);
 d=vec3(p.x,p.y-2.53,p.z+5.45);lum+=vec3(2.3,.21,.065)/(.35+dot(d,d)*2.);
 d=vec3(p.x-3.63,p.y-1.12,p.z+2.88);lum+=vec3(2.,.51,.13)/(.42+dot(d,d));
 d=vec3(p.x+4.72,p.y-1.87,p.z+3.44);lum+=vec3(3.25,1.45,.56)/(.4+dot(d,d*vec3(.42,1.,.9)));
 d=vec3(abs(p.x)-6.68,p.y-2.1,mod(p.z+2.,3.4)-1.7);lum+=vec3(2.4,1.,.31)/(.36+dot(d,d));
 d=vec3(abs(p.x)-2.78,p.y-1.3,p.z-4.62);lum+=vec3(2.4,1.1,.4)/(.28+dot(d,d));
 lum+=vec3(.095,.21,.47)*smoothstep(3.,7.,abs(p.x));
 float shine=pow(1.-abs(dot(n,eye)),4.);
 vec3 refl=reflect(-eye,n);
 float high=pow(max(0.,dot(refl,normalize(vec3(-.2,.85,-.6)))),18.);
 float edge=smoothstep(1.45,2.9,max(abs(p.x),abs(p.z)*.63));
 float wallTop=smoothstep(2.9,4.45,p.y);
 float sideLight=.64+.36*abs(dot(n,normalize(vec3(-.4,.82,.41))));
 float occ=.42+.58*smoothstep(.0,.82,p.y);
 lum*=mix(1.,.55,edge)*sideLight*mix(1.,occ,edge)*mix(1.,.35,wallTop);
 lum*=1.-.44*smoothstep(1.18,1.85,abs(p.x))*(1.-smoothstep(.01,.6,p.y));
 outgoingLight*=lum;
 outgoingLight+=vec3(1.,.73,.41)*finish*(shine*.34+high*.6+.24*pow(abs(sin(refl.y*5.+refl.x*2.)),8.));
`
export function decorate(scene){
 const wood=texture(512,128,timber),view=texture(640,960,skyline)
 wood.wrapS=wood.wrapT=T.RepeatWrapping
 const mahogany='#703421',dark='#291718',gold='#e9ad55',bronze='#aa662f',red='#821f21',black='#100d10'
 const batches=new Map(),cube=new T.BoxGeometry(),flat=new T.PlaneGeometry(),sphere=new T.SphereGeometry(1,16,12)
 let base=new T.Matrix4()
 function at(x,y,z,angle,fn){
  const prev=base;base=prev.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,y,z));fn();base=prev
 }
 function add(g,x,y,z,a,b,d,col,opt='',rx=0,ry=0,rz=0){
  const key=opt
  if(!batches.has(key))batches.set(key,{pos:[],norm:[],uv:[],colors:[],index:[]})
  const m=batches.get(key),i0=m.pos.length/3,color=new T.Color(col)
  const mat=base.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).scale(new T.Vector3(a,b,d)).setPosition(x,y,z))
  const nm=new T.Matrix3().getNormalMatrix(mat),v=new T.Vector3()
  for(let i=0;i<g.attributes.position.count;i++){
   v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mat);m.pos.push(v.x,v.y,v.z)
   v.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(nm);m.norm.push(v.x,v.y,v.z)
   m.uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i));m.colors.push(color.r,color.g,color.b)
  }
  if(g.index)for(const i of g.index.array)m.index.push(i0+i)
  else for(let i=0;i<g.attributes.position.count;i++)m.index.push(i0+i)
 }
 const box=(x,y,z,w,h,d,c,o,rz=0)=>add(cube,x,y,z,w,h,d,c,o,0,0,rz)
 const ball=(x,y,z,w,h,d,c,o)=>add(sphere,x,y,z,w,h,d,c,o)
 const plane=(x,y,z,w,h,map,rx=0,mode='')=>add(flat,x,y,z,w,h,1,'white',mode+map.uuid,rx)
 const cyl=(x,y,z,r,h,c,o,ratio=1,rx=0,rz=0,sides=28)=>add(new T.CylinderGeometry(ratio,1,1,sides),x,y,z,r,h,r,c,o,rx,0,rz)
 const ring=(x,y,z,r,t,c,o,half=false,rx=0)=>add(new T.TorusGeometry(r,t,9,48,half?Math.PI:Math.PI*2),x,y,z,1,1,1,c,o,rx)
 const tex={}
 const paint=(w,h,fn)=>{const m=texture(w,h,fn);tex[m.uuid]=m;return m}
 const halo=texture(128,128,(c,w,h)=>radial(c,64,64,64,'#ffad55aa','#ff710000'))
 function glow(x,y,z,w,h,opacity=.5){
  const s=new T.Sprite(new T.SpriteMaterial({map:halo,opacity,blending:T.AdditiveBlending,depthWrite:false,transparent:true}))
  s.scale.set(w,h,1);s.position.set(x,y,z).applyMatrix4(base);scene.add(s)
 }
 const shadow=paint(128,128,(c)=>radial(c,64,64,64,'#080001ed','#0000'))
 const shade=(x,z,w,d)=>plane(x,.016,z,w,d,shadow,-Math.PI/2,'alpha')
 plane(0,0,0,14,11,paint(2048,1536,floor),-Math.PI/2)
 plane(0,.009,0,4.8,6.85,paint(1128,1624,rug),-Math.PI/2)
 shade(0,0,3.7,5.9)
 box(0,4.38,0,14,.16,11,'#251517')
 for(let i=-6;i<=6;i+=2){box(i,4.22,0,.2,.2,11,mahogany);box(i,4.1,0,.13,.02,11,bronze)}
 function wall(width){
  box(0,2.15,-.085,width,4.3,.16,'#26302b')
  box(0,.63,0,width,1.26,.12,'#47271e')
  for(let i=-width/2+.5;i<width/2;i++){
   box(i,.62,.065,.84,.96,.04,mahogany);box(i,.62,.09,.74,.86,.03,'#391c18')
   box(i,2.65,0,.04,2.75,.05,bronze)
  }
  for(const y of [.11,1.19,1.31,3.96,4.12]){
   box(0,y,.09,width,.095,.18,mahogany);box(0,y+.05,.19,width,.018,.016,gold,'metal')
  }
 }
 function pillar(x){
  box(x,2.14,.14,.36,4.28,.25,'#66341e')
  for(let i=-2;i<=2;i++)box(x+i*.065,2.24,.27,.034,3.55,.065,bronze)
  for(const y of [.3,1.16,3.8,3.95])box(x,y,.21,.43,.08,.34,gold,'metal')
 }
 function sconce(x){
  box(x,2.29,.33,.24,.56,.09,bronze,'metal')
  cyl(x,2.36,.52,.09,.54,'#fff2bc','lit')
  for(let i of [-1,1])cyl(x,2.36+i*.28,.52,.115,.075,gold,'metal')
  glow(x,2.36,.65,.93,1.45,.7)
 }
 tex[view.uuid]=view
 function windowPane(x){
  box(x,2.38,.065,2.23,2.97,.08,dark);plane(x,2.4,.115,2.05,2.77,view,0,'lit')
  for(const i of [-1,-.33,.33,1])box(x+i*1.025,2.4,.15,.05,2.8,.07,bronze)
  for(const y of [1.02,2.8,3.78])box(x,y,.15,2.12,.07,.09,bronze)
  for(const j of [-1,1])for(let i=0;i<5;i++)cyl(x+j*(1.12+i*.064),2.23,.21+i*.016,.084,3.39,i%2?'#771b22':'#460f19')
 }
 at(0,0,-5.5,0,()=>{
  wall(14)
  for(let i=-17;i<=17;i++)box(i*.105,2.53,.095,.071,2.77,.13,'#421f1a')
  for(const s of [-1,1]){
   pillar(s*2.14);sconce(s*2.14);windowPane(s*3.82)
  }
  plane(0,2.19,.22,3.53,1.27,paint(1500,510,sign),0,'litAlpha')
  glow(0,2.19,.27,4.2,1.9,.24)
 })
 for(const s of [-1,1])at(s*7,0,0,-s*Math.PI/2,()=>{
  wall(11)
  for(const i of [-1,0,1])windowPane(i*3.37)
  for(const x of [-5.04,-1.68,1.68,5.04]){pillar(x);sconce(x)}
 })
 at(0,0,5.5,Math.PI,()=>{
  wall(14)
  for(const s of [-1,1]){
   pillar(s*2.78);sconce(s*2.78);windowPane(s*4.65)
   box(.65*s,1.54,.14,1.28,3.05,.16,'#713c25')
   for(const y of [.8,2.24]){box(.65*s,y,.235,1.04,1.22,.05,bronze);box(.65*s,y,.27,.97,1.16,.05,mahogany)}
   cyl(.18*s,1.43,.36,.04,.52,gold,'metal')
  }
  plane(0,3.43,.22,2.4,.45,paint(768,110,(c,w,h)=>label(c,w,h,'THE GILDED CUE',66)),0,'litAlpha')
 })
 function couch(width){
  shade(0,.35,width*1.45,2.1)
  box(0,.31,0,width,.42,.83,dark)
  box(0,.74,-.35,width,1,.32,red)
  const n=Math.floor(width/.17)
  for(let i=0;i<n;i++){
   let x=(i+.5-n/2)*width/n
   ball(x,.84,-.18,.124,.49,.14,i%2?red:'#8d2421')
   if(i%2===0)for(const y of [.69,1.03])ball(x,y,-.052,.023,.023,.016,bronze,'metal')
  }
  for(let i=-1;i<=1;i++){box(i*width/3,.47,.14,width/3-.018,.19,.69,red);box(i*width/3,.41,.49,width/3-.018,.014,.015,bronze)}
  for(const s of [-1,1]){box(s*width/2,.56,.01,.21,.57,.93,red);cyl(s*width/2,.84,0,.14,1.02,red,'',1,Math.PI/2)}
 }
 function cocktail(){
  shade(0,0,1.25,1.25);cyl(0,.06,0,.29,.075,bronze,'metal',.63);cyl(0,.36,0,.055,.56,gold,'metal')
  cyl(0,.64,0,.41,.075,mahogany,wood);cyl(0,.62,0,.42,.015,gold,'metal')
  cyl(0,.84,0,.026,.31,gold,'metal');cyl(0,.99,0,.143,.22,'#ffbd61','lit',.53);glow(0,1,.03,.87,.85)
  for(const x of [-.21,.19]){cyl(x,.75,.1,.055,.14,'#c37b41','metal');cyl(x,.81,.1,.054,.009,'#ffe3bc','lit')}
 }
 for(const [x,z,a,width] of couches)at(x,0,z,a,()=>couch(width))
 for(const [x,z] of drinks)at(x,0,z,0,cocktail)
 function bottle(x,y,z,r,h){
  let col=['#16735e','#6f200e','#3c2511','#ad5117','#254a39','#bf7831','#163039'][Math.floor(rnd()*7)]
  cyl(x,y+h*.31,z,r,h*.62,col,'metal',1,0,0,9)
  cyl(x,y+h*.67,z,r,h*.12,col,'metal',.42,0,0,9)
  cyl(x,y+h*.85,z,r*.4,h*.25,col,'metal',1,0,0,9)
  cyl(x,y+h*.99,z,r*.46,h*.065,gold,'metal',1,0,0,9)
  cyl(x,y+h*.36,z,r*1.02,h*.24,rnd()>.35?'#f8ce8d':'#5a2813','',1,0,0,9)
 }
 at(bar[0],0,bar[1],bar[2],()=>{
  box(0,1.9,0,4.8,3.77,.29,dark)
  for(const x of [-2.3,-.8,.8,2.3]){box(x,2.1,.3,.14,3.28,.49,mahogany);box(x,2.1,.56,.026,3.28,.025,gold,'metal')}
  for(let row=0;row<4;row++){
   const y=1.15+row*.59
   box(0,y,.29,4.7,.089,.5,mahogany);box(0,y+.056,.29,4.57,.027,.24,'#ffad4c','lit')
   box(0,y+.19,.154,4.58,.32,.02,'#974011','lit')
   for(const x of [-1.55,0,1.55]){
    for(let i=-4;i<=4;i++)if(rnd()>.12)bottle(x+i*.148,y+.066,.36,.046+.021*rnd(),.28+rnd()*.21)
    glow(x,y+.2,.46,1.73,.64,.38)
   }
  }
  box(0,3.55,.29,4.95,.21,.59,mahogany);box(0,3.45,.52,4.86,.03,.17,gold,'metal')
  box(0,.56,1.31,4.85,1.11,.75,'#512313')
  for(let i=-13;i<=13;i++)box(i*.177,.55,1.71,.135,.92,.066,'#713318')
  box(0,1.12,1.34,5.03,.141,1.05,mahogany,wood);box(0,1.02,1.76,4.85,.034,.045,'#ffad4e','lit')
  box(0,.18,1.85,4.87,.042,.035,gold,'metal')
  for(let i=0;i<4;i++)bottle(-1.8+i*.18,1.19,1.22,.064,.37)
  for(const x of stools){
   shade(x,2.21,1.12,1.12)
   cyl(x,.08,2.21,.245,.09,bronze,'metal',.65);cyl(x,.4,2.21,.052,.68,gold,'metal')
   ring(x,.31,2.21,.173,.018,gold,'metal',false,Math.PI/2)
   cyl(x,.73,2.21,.26,.05,gold,'metal');cyl(x,.81,2.21,.269,.14,red)
   cyl(x,3.56,1.32,.013,1.44,black);cyl(x,2.88,1.32,.21,.22,bronze,'metal',.35)
   ball(x,2.73,1.32,.101,.123,.101,'#ffdfa0','lit');glow(x,2.65,1.32,.7,.8)
  }
 })
 // Vintage cabinet, illuminated arch, chrome grille and selection keys.
 at(jukebox[0],0,jukebox[1],jukebox[2],()=>{
  shade(0,0,2.7,1.9);box(0,.78,0,1.54,1.54,.72,dark)
  cyl(0,1.5,0,.77,.72,mahogany,'',1,Math.PI/2)
  box(0,.12,0,1.69,.22,.86,black);box(0,.24,.38,1.57,.04,.12,gold,'metal')
  for(const [r,t,col,mode] of [[.73,.052,bronze,'metal'],[.65,.059,'#ff4521','lit'],[.565,.034,'#ffe88b','lit'],[.508,.023,gold,'metal'],[.45,.02,'#48e5cc','lit']]){
   ring(0,1.5,.409,r,t,col,mode,true)
   for(let s of [-1,1])cyl(s*r,.88,.409,t,1.26,col,mode)
  }
  cyl(0,1.5,.4,.423,.05,black,'',1,Math.PI/2)
  for(let i=1;i<8;i++)ring(0,1.5,.438,i*.052,.007,bronze,'metal',true)
  cyl(0,1.55,.46,.117,.03,'#e23f19','lit',1,Math.PI/2)
  box(0,.78,.435,.92,.99,.085,'#391616')
  for(let i=-4;i<=4;i++)for(const s of [-1,1])box(i*.098,.664,.49,.022,.71,.022,gold,'metal',s*.37)
  for(const y of [.31,1.02,1.44])box(0,y,.51,1.07,.046,.056,gold,'metal')
  box(0,1.3,.5,1.01,.204,.046,'#ffbd66','lit')
  plane(0,1.3,.531,.95,.17,paint(512,98,(c,w,h)=>{c.fillStyle='#622211';c.textAlign='center';c.font='bold 70px Georgia';c.fillText('JUKEBOX',w/2,75)}),0,'litAlpha')
  for(let i=-6;i<=6;i++)box(i*.07,1.114,.539,.052,.079,.088,i%3?'#fff2b1':'#eb4029','lit')
  for(const s of [-1,1]){glow(s*.63,1.08,.56,.47,1.93,.45);for(const y of [.36,1.47])box(s*.633,y,.46,.327,.129,.2,gold,'metal')}
  glow(0,2.05,.5,1.8,.79,.46)
 })
 function palm(){
  cyl(0,.365,0,.25,.73,'#452520','',1.44);cyl(0,.72,0,.38,.07,gold,'metal')
  for(let i=0;i<25;i++)at(0,.67,0,i*2.4,()=>{
   const h=.47+rnd()*.92
   add(sphere,.23,h*.52,0,.076,h*.64,.032,rnd()<.5?'#437437':'#265931','',0,0,-.16-rnd()*.51)
  })
 }
 for(const [x,z] of plants)at(x,0,z,0,palm)
 // The table. A regulation bed, six cushions with rounded jaws, one wooden
 // rail that runs unbroken behind every pocket, and brass plates over the
 // corner pockets. Plan points are [x,z].
 const OW=W+RAIL,OL=L+RAIL,NOSE=.05,TOP=BED+.04,ROUND=.09
 const arc=(cx,cz,r,a0,a1,n=20)=>Array.from({length:n+1},(_,i)=>{
  const a=a0+(a1-a0)*i/n
  return [cx+r*Math.cos(a),cz+r*Math.sin(a)]
 })
 const mirror=(points,sx,sz)=>points.map(([x,z])=>[x*sx,z*sz])
 function slab(points,y,h,col,mode='',grain=''){
  const g=new T.ExtrudeGeometry(new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z))),{depth:h,bevelEnabled:false})
  if(grain){
   // The grain follows the length of each rail.
   const {position:p,uv}=g.attributes
   for(let i=0;i<uv.count;i++){
    const along=grain==='x'?p.getX(i):p.getY(i),across=grain==='x'?p.getY(i):p.getX(i)
    uv.setXY(i,along*.8,(across+p.getZ(i))*4.5)
   }
  }
  add(g,0,y,0,1,1,1,col,mode,-Math.PI/2)
 }
 for(let i of [-1,1])for(let z of [-(OL-.32),0,OL-.32]){
  const x=i*(OW-.24)
  shade(x,z,.8,.8)
  cyl(x,.25,z,.104,.5,mahogany,'',1.27)
  for(let y of [.075,.245,.42])ball(x,y,z,.134,.084,.134,'#51251a')
  for(let y of [.036,.155,.35,.49])cyl(x,y,z,.13,.038,gold,'metal')
 }
 // Hollow apron and a solid base below the six wells.
 // The apron sits far enough in to stay under the rounded rail corners.
 box(0,.53,0,2*OW-.1,.06,2*OL-.1,'#522318',wood)
 for(const s of [-1,1]){
  box(s*(OW-.05),.66,0,.025,.3,2*OL-.1,'#522318',wood)
  box(0,.66,s*(OL-.05),2*OW-.1,.3,.026,'#522318',wood)
  for(const y of [.515,.7,.775]){
   box(s*(OW-.038),y,0,.017,.012,2*OL-.07,gold,'metal')
   box(0,y,s*(OL-.038),2*OW-.07,.012,.014,gold,'metal')
  }
 }
 const plaque=paint(800,128,(c,w,h)=>label(c,w,h,'G I L D E D   C U E',66))
 for(const s of [-1,1])at(0,0,0,s===1?0:Math.PI,()=>{
  box(0,.62,OL-.032,.6,.11,.02,bronze,'metal');box(0,.62,OL-.02,.58,.093,.012,black)
  plane(0,.62,OL-.013,.53,.085,plaque,0,'litAlpha')
 })
 // The cloth runs under the cushions and is cut away over each drop.
 const deck=new T.Shape(),w=OW-.05,l=OL-.05
 deck.moveTo(-w,-l);deck.lineTo(-w,l);deck.lineTo(w,l);deck.lineTo(w,-l);deck.closePath()
 for(const [x,z,r] of pockets){
  const hole=new T.Path()
  hole.absarc(x,-z,r,0,2*Math.PI,false);deck.holes.push(hole)
 }
 const cloth=new T.ShapeGeometry(deck,36)
 const {uv,position}=cloth.attributes
 for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)/(2*W),.5+position.getY(i)/(2*L))
 add(cloth,0,BED,0,1,1,1,'white',paint(1024,2048,felt).uuid,-Math.PI/2)
 // One corner pocket and one middle pocket are worked out in the positive
 // quarter and mirrored. LEATHER is the liner's inner face, CUT the hole in
 // the wood behind it.
 const [hx,hz,hr]=pockets.find(p=>p[0]>0&&p[1]>0),[mx,,mr]=pockets.find(p=>p[0]>0&&!p[1])
 const LEATHER=.006,CUT=.018,rubber='#096443'
 const clear=(cx,cz,r)=>([x,z])=>Math.hypot(x-cx,z-cz)>=r
 // Where a circle about the pocket meets the wood line beside it.
 const meet=(centre,r)=>centre-Math.sqrt(r*r-(hx-W-NOSE)**2)
 // Side cushion from a middle pocket up to a corner: jaw, nose, jaw.
 const side=[
  [W+NOSE,Math.sqrt((mr+LEATHER)**2-(mx-W-NOSE)**2)],
  ...arc(W+MIDDLE.jaw,MIDDLE_END,MIDDLE.jaw,Math.PI*1.5,Math.PI,24).filter(p=>p[0]<W+NOSE).filter(clear(mx,0,mr+LEATHER)),
  ...arc(W+CORNER.jaw,L-CORNER_END,CORNER.jaw,Math.PI,Math.PI/2,32).filter(p=>p[0]<W+NOSE).filter(clear(hx,hz,hr+LEATHER)),
  [W+NOSE,meet(hz,hr+LEATHER)],
 ]
 // Half an end cushion, from the centre line out to the corner.
 const end=[
  ...arc(W-CORNER_END,L+CORNER.jaw,CORNER.jaw,-Math.PI/2,0,32).filter(p=>p[1]<L+NOSE).filter(clear(hx,hz,hr+LEATHER)),
  [meet(hx,hr+LEATHER),L+NOSE],
 ]
 // Half a side rail and half an end rail. They meet on the mitre behind the
 // corner pocket. The wood carries on round the back of every pocket.
 const cut=hr+CUT,mcut=mr+CUT,back=Math.atan2(meet(hz,cut)-hz,W+NOSE-hx)
 const sideRail=[
  ...arc(mx,0,mcut,0,Math.atan2(Math.sqrt(mcut**2-(mx-W-NOSE)**2),W+NOSE-mx),16),
  ...arc(hx,hz,cut,back,Math.PI/4,20),
  ...arc(OW-ROUND,OL-ROUND,ROUND,Math.PI/4,0,8),
 ]
 const endRail=[
  ...arc(hx,hz,cut,Math.PI/2-back,Math.PI/4,20),
  ...arc(OW-ROUND,OL-ROUND,ROUND,Math.PI/4,Math.PI/2,8),
 ]
 for(const s of [-1,1]){
  slab([...mirror(sideRail,s,1),...mirror(sideRail,s,-1).reverse().slice(0,-1)],BED-.02,.064,'#ad6540',wood,'z')
  slab([...mirror(endRail,1,s),...mirror(endRail,-1,s).reverse()],BED-.02,.064,'#b86b47',wood,'x')
  slab([...mirror(end,1,s),...mirror(end,-1,s).reverse()],BED,.04,rubber)
  for(const j of [-1,1])slab(mirror(side,s,j),BED,.04,rubber)
 }
 const band=(cx,cz,r,a0,a1,sx,sz,y,h,col,mode)=>slab(mirror([...arc(cx,cz,r,a0,a1,40),...arc(cx,cz,r+CUT-LEATHER,a1,a0,40)],sx,sz),y,h,col,mode)
 for(const [x,z,r] of pockets){
  const sx=Math.sign(x),sz=Math.sign(z)
  const well=new T.CylinderGeometry(r,r,.2,64,1,true)
  well.scale(-1,1,1)
  add(well,x,BED-.1,z,1,1,1,'#150e0b','lit')
  cyl(x,BED-.2,z,r,.005,'#060405','lit',1,0,0,64)
  add(new T.RingGeometry(r,r+LEATHER,64),x,BED+.0004,z,1,1,1,'#1c120d','',-Math.PI/2)
  // Leather round the back of the pocket, from the bed up to the rail.
  if(!sz){
   const a=Math.atan2(Math.sqrt((mr+LEATHER)**2-(mx-W-NOSE)**2),W+NOSE-mx)
   band(mx,0,mr+LEATHER,-a,a,sx,1,BED-.03,.071,'#2c1a12')
   continue
  }
  const a=Math.atan2(meet(hz,hr+LEATHER)-hz,W+NOSE-hx)
  band(hx,hz,hr+LEATHER,a,Math.PI/2-a,sx,sz,BED-.03,.071,'#2c1a12')
  // A brass plate over the corner. It hides the mitre, overhangs the back of
  // the drop and runs a hand's width along each rail.
  const bite=hr-.01,arm=.09,inset=.004,b=Math.atan2(meet(hz,bite)-hz,W+NOSE-hx)
  const plate=[
   [W+NOSE,L-arm],
   ...arc(hx,hz,bite,b,Math.PI/2-b,40),
   [W-arm,L+NOSE],[W-arm,OL-inset],
   ...arc(OW-ROUND,OL-ROUND,ROUND-inset,Math.PI/2,0,12),
   [OW-inset,L-arm],
  ]
  slab(mirror(plate,sx,sz),BED+.043,.007,gold,'metal')
  // The plate turns down over the outside of the rail.
  const skirt=[[W-arm,OL-inset],...arc(OW-ROUND,OL-ROUND,ROUND-inset,Math.PI/2,0,12),[OW-inset,L-arm],[OW+.003,L-arm],...arc(OW-ROUND,OL-ROUND,ROUND+.003,0,Math.PI/2,12),[W-arm,OL+.003]]
  slab(mirror(skirt,sx,sz),BED+.012,.038,gold,'metal')
  for(const [u,v] of [[W+.115,L-.055],[W-.055,L+.115],[W+.118,L+.118]])cyl(sx*u,BED+.051,sz*v,.006,.003,bronze,'metal',.7)
 }
 // Three enamel shades on a single brass bar.
 const rig=new T.Group();scene.add(rig)
 function flush(target){
  for(const [key,v] of batches){
   const g=new T.BufferGeometry();g.setIndex(v.index)
   for(const [k,arr,n] of [['position',v.pos,3],['normal',v.norm,3],['color',v.colors,3],['uv',v.uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(arr,n))
   const lit=String(key).startsWith('lit'),alpha=String(key).toLowerCase().includes('alpha')
   const mat=new T.MeshBasicMaterial({vertexColors:true,map:key===wood?wood:tex[String(key).replace(/^(litAlpha|alpha|lit)/,'')]||null,transparent:alpha,depthWrite:!alpha})
   if(!lit){
    const finish=key==='metal'?1:key===wood?.13:0
    mat.customProgramCacheKey=()=>String(finish)
    mat.onBeforeCompile=s=>{
     const vars='varying vec3 vRoom; varying vec3 vNrm;\n'
     s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRoom=position; vNrm=normal;')
     s.fragmentShader=vars+s.fragmentShader.replace('#include <opaque_fragment>','float finish='+finish.toFixed(2)+';\n'+lighting+'\n#include <opaque_fragment>')
    }
   }
   target.add(new T.Mesh(g,mat))
  }
  batches.clear()
 }
 flush(scene)
 cyl(0,2.927,-.42,.032,2.1,gold,'metal',1,0,Math.PI/2)
 for(const x of [-.66,.66])cyl(x,3.61,-.42,.017,1.35,bronze,'metal')
 for(const x of [-.86,0,.86]){
  cyl(x,2.79,-.42,.046,.29,gold,'metal')
  ball(x,2.91,-.42,.077,.092,.077,bronze,'metal')
  cyl(x,2.596,-.42,.449,.32,'#08533f','',.31)
  cyl(x,2.749,-.42,.153,.084,gold,'metal',.79)
  cyl(x,2.437,-.42,.459,.037,gold,'metal')
  cyl(x,2.415,-.42,.436,.014,'#fff2bd','lit')
  ball(x,2.42,-.42,.117,.063,.117,'#fff9da','lit')
 }
 flush(rig);rig.position.y=.117
 return rig
}

