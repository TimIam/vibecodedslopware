import * as T from './three.module.js';
import {makeSki, makeIsland, makeSailboat} from './art.js';
import {crest,wakeAt} from './wake.js';
import {flotsam} from './flotsam.js';
import {surface} from './waves.js';
import {ocean} from './sea.js';

const {sin,cos,abs,min,max,PI}=Math;
export const colors=['#ff481c','#00deff','#ffca12','#d955ff'];
const group=(parent,x,y,z,a=0)=>{
  const g=new T.Group();g.position.set(x,y,z);g.rotation.y=-a;parent.add(g);return g;
};
function paint(w,h,fn) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  fn(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map,side:T.DoubleSide});
}
function course(scene,track) {
  const marker=paint(256,256,b=>{
    b.fillStyle='#ff4923';b.fillRect(0,0,256,256); b.fillStyle='white';
    for(let i=0;i<2;i++){b.beginPath();b.moveTo(35+i*94,40);b.lineTo(95+i*94,40);b.lineTo(160+i*94,128);b.lineTo(95+i*94,216);b.lineTo(35+i*94,216);b.lineTo(100+i*94,128);b.fill()}
  });
  const banner=paint(2048,160,(b,w,h)=>{
    b.fillStyle='#051734';b.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=40)if(x<460||x>w-460)for(let j=0;j<4;j++){
      b.fillStyle=(x/40+j)%2?'white':'#092950';b.fillRect(x,j*40,40,40)
    }
    b.font='128px Racing, sans-serif';b.textAlign='center';b.fillStyle='white';
    b.fillText('WAKE',w/2-178,123);b.fillStyle='#22efff';b.fillText('RACE',w/2+178,123);
  });
  const ramp=paint(512,512,b=>{
    b.fillStyle='#163164';b.fillRect(0,0,512,512);
    for(let i=0;i<4;i++){
      b.fillStyle=i%2?'#ff6923':'#ffde17';
      b.beginPath();b.moveTo(45,i*132+82);b.lineTo(256,i*132);b.lineTo(467,i*132+82);
      b.lineTo(467,i*132+143);b.lineTo(256,i*132+61);b.lineTo(45,i*132+143);b.fill()
    }
    b.fillStyle='#edffff';for(const x of [12,477])b.fillRect(x,0,23,512);
  });
  const orange=new T.MeshBasicMaterial({color:0xff4819}), white=new T.MeshBasicMaterial({color:0xf6ffff});
  const dark=new T.MeshLambertMaterial({color:0x193056});
  const box=new T.BoxGeometry(),plane=new T.PlaneGeometry(),round=new T.CylinderGeometry(.72,1,1,10);
  function part(g,geo,mat,x,y,z,w,h,d=1) {
    const obj=new T.Mesh(geo,mat);obj.position.set(x,y,z);obj.scale.set(w,h,d);g.add(obj);return obj;
  }
  const floats=[];
  for (const [i,gate] of track.gates.entries()){
    const row=group(scene,gate.x,0,gate.z,gate.a);
    for (const side of [-1,1]){
      const tower=group(row,gate.w*side,0,0);
      if(side>0)tower.rotation.y=PI;
      if(i)floats.push({obj:tower,x:gate.x+side*gate.w*cos(gate.a),z:gate.z+side*gate.w*sin(gate.a),offset:0});
      part(tower,round,dark,0,.18,0,1.65,1.4,1.65);
      part(tower,round,white,0,1.1,0,1.24,.6,1.24);
      part(tower,round,orange,0,1.91,0,1.05,1.25,1.05);
      part(tower,box,i?white:orange,0,i?4:6,0,i?.16:1,i?4.3:10,i?.16:1);
      if(i)part(tower,plane,marker,1.58,4.55,0,3.16,2.68);
    }
    if(!i)part(row,plane,banner,0,9.6,0,gate.w*2,3.4);
  }
  for(const r of track.ramps){
    const base=group(scene,r.x,.59,r.z,r.a);base.rotation.order='YXZ';base.rotation.x=.143;
    floats.push({obj:base,x:r.x,z:r.z,offset:.59});
    part(base,plane,ramp,0,.04,0,r.w*2,8.1).rotation.x=-PI/2;
    part(base,box,dark,0,-.45,0,r.w*2,.95,8.1);
    for(const side of [-1,1])part(base,box,orange,r.w*side,0,0,.28,.34,8.1);
  }
  for(const p of track.islands){
    const island=makeIsland(p.seed,p.r,track.theme);island.position.set(p.x,0,p.z);scene.add(island);
  }
  // Distant peaks and a spectator flotilla outside the course.
  let seed=123;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const boats=[];
  const cx=track.gates.reduce((s,g)=>s+g.x,0)/track.gates.length, cz=track.gates.reduce((s,g)=>s+g.z,0)/track.gates.length;
  // Faceted headlands with overlapping spurs and broken ridgelines.
  const positions=[],shades=[];
  const alpine=track.theme==='alpine',lava=track.theme==='volcanic';
  for(let i=0;i<58;i++){
    const a=i*2.4,r=445+rand()*130,h=(alpine?216:116)*(.22+rand()),width=55+rand()*112;
    const x=cx+cos(a)*r,z=cz+sin(a)*r,skew=rand()-.5;
    const rings=[];
    for(let k=0;k<5;k++){
      const f=k*.25;
      const ring=[];
      for(let j=0;j<19;j++){
        const angle=j*PI*2/19;
        const rad=width*(1.08-f*.92)*(.76+rand()*.4);
        ring.push([x+rad*cos(angle)+skew*f*width,h*(f*(.88+rand()*.21)-.08),z+rad*sin(angle)]);
      }
      if(k)for(let j=0;j<19;j++){
        const b=(j+1)%19,prev=rings[k-1];
        const shade=new T.Color(alpine&&k===4?0xe4f8ff:lava?0x503553:k>2?0x288792:0x19526a).multiplyScalar(.74+rand()*.48);
        for(const p of [prev[j],ring[j],ring[b],ring[b],prev[b],prev[j]]){
          positions.push(...p);shades.push(shade.r,shade.g,shade.b);
        }
      }
      rings.push(ring);
    }
    if(i%3===0){
      const boat=makeSailboat(i+7);boat.position.set(cx+cos(a)*382,0,cz+sin(a)*382);boat.rotation.y=a;scene.add(boat);boats.push(boat);
    }
  }
  const ridge=new T.BufferGeometry();
  ridge.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  ridge.setAttribute('color',new T.Float32BufferAttribute(shades,3));ridge.computeVertexNormals();
  scene.add(new T.Mesh(ridge,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
  for(const obj of boats)floats.push({obj,x:obj.position.x,z:obj.position.z,offset:0});
  return floats;
}

function spray(scene){
  const count=1900, pos=new T.BufferAttribute(new Float32Array(count*3),3), size=new T.BufferAttribute(new Float32Array(count),1);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',pos);geometry.setAttribute('radius',size);
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`attribute float radius;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(radius*700./max(1.,-p.z),1.,56.);if(radius<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader:`void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.88,.99,1.,.84*(1.-smoothstep(.25,.5,d)));}`});
  const points=new T.Points(geometry,mat);points.frustumCulled=false;scene.add(points);
  const drops=Array.from({length:count},()=>({life:0}));let head=0;
  const rand=Math.random;
  return (dt,riders,models)=>{
    for (const [i,r] of riders.entries()){
      if(r.wipe){
        const {phase,riderPosition:p}=models[i].userData;
        if(phase==='splash'||phase==='swim'||phase==='climb'){
          const impact=phase==='splash',k=impact?1:.32;
          for(let j=0;j<dt*(impact?1250:95);j++){
            const d=drops[head];head=(head+1)%count;
            const a=rand()*PI*2,v=(1+rand()*6)*k;
            Object.assign(d,{x:p.x+.44*cos(a),z:p.z+.44*sin(a),y:p.y+.16,
              vx:v*cos(a),vz:v*sin(a),vy:(2+rand()*6)*k,life:.26+rand()*.36,radius:.06+rand()*.16});
          }
        }
        if(r.wipe<3.95)continue;
      }
      if(r.out||r.finished||(r.v<3&&!r.wipe)||r.y>.25)continue;
      const speed=r.wipe?1:min(1,r.v/32+r.slam*.6), c=cos(r.a), s=sin(r.a);
      for(let j=0;j<dt*1100*speed;j++){
        const side=rand()<.5?-1:1, lateral=side*(1+rand()*6)*speed, aft=rand()*6, u=rand();
        const d=drops[head];head=(head+1)%count;
        Object.assign(d,{x:r.x+side*c*.54-u*s*1.4,y:r.water+.09,z:r.z+side*s*.54+u*c*1.4,
          vx:c*lateral-s*aft,vy:rand()*(4+2*abs(r.lean))*speed,vz:s*lateral+c*aft,
          radius:.035+rand()*.19,life:.24+rand()*.42});
      }
    }
    for(let i=0;i<count;i++){
      const d=drops[i];if(d.life<=0)continue;
      d.life-=dt;d.x+=dt*d.vx;d.y+=dt*d.vy;d.z+=dt*d.vz;d.vy-=dt*19;
      pos.setXYZ(i,d.x,d.y,d.z);size.setX(i,d.radius*min(1,d.life*6));
    }
    pos.needsUpdate=size.needsUpdate=true;
  };
}

function trail(scene,waves) {
  const rows=46, geo=new T.PlaneGeometry(1,1,2,rows-1),pos=geo.attributes.position;
  const triangles=geo.index.array.slice();
  const mat=paint(256,512,(b,w,h)=>{
    for(let j=0;j<3400;j++){
      const f=Math.random(),v=Math.random();
      b.fillStyle='rgba(210,255,255,'+(1-f)*.48+')';
      const x=(Math.random()<.5?v*v:1-v*v)*w;
      b.fillRect(x,f*h,Math.random()*12+2,Math.random()*30+3);
    }
  });mat.transparent=true;mat.depthWrite=false;
  const obj=new T.Mesh(geo,mat);obj.frustumCulled=false;scene.add(obj);
  return (r,t,riders,recovering)=>{
    const path=r.wake;
    if (!path.length) {obj.visible=false;return}
    obj.visible=!r.out&&r.v>2&&!r.finished;mat.opacity=min(1,r.v/12)*(recovering?.34:1);
    if(!obj.visible)return;
    let count=0;
    const length=min(rows,path.length+1);
    let prev;
    for(let i=0;i<length;i++){
      const p=i===0?r:path[i-1],s=sin(p.a),c=cos(p.a);
      // Break the foam strip at airborne gaps, leaving the old wake behind.
      if(i&&Math.hypot(prev.x-p.x,prev.z-p.z)<4.5&&!(i===1&&(r.ramp||r.y>.24))){
        const start=(i-1)*12;
        geo.index.array.set(triangles.subarray(start,start+12),count);
        count+=12;
      }
      prev=p;
      for(let j=-1;j<=1;j++){
        const w=j*(i?crest(p):.66),x=p.x+c*w-(i?0:s),z=p.z+s*w+(i?0:c);
        pos.setXYZ(i*3+j+1,x,surface(waves,x,z,t)+wakeAt(riders,x,z)+(p.y>.45?-.72:.105),z);
      }
    }
    geo.setDrawRange(0,count);geo.index.needsUpdate=true;
    pos.needsUpdate=true;
  };
}
export function createView(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const cam=new T.PerspectiveCamera(62,1,.12,1600),v=new T.Vector3();
  let scene,water,floats,models,wakes,fx,waves,salvage,follow=0,bob=0,yaw=0,zoom=0;
  let quality=Math.min(1.45,devicePixelRatio),frames=0,elapsed=0;
  function build(track,riders){
    if(scene){
      water.dispose();
      scene.traverse(o=>{o.skeleton?.dispose();if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    }
    scene=new T.Scene();water=ocean(scene,track);floats=course(scene,track);waves=track.waves;bob=follow=0;salvage=flotsam(scene,track);
    models=riders.map((r,i)=>{
      const model=makeSki(colors[i],[27,16,8,45][i]);scene.add(model);return model;
    });
    wakes=riders.map(()=>trail(scene,waves));fx=spray(scene);yaw=zoom=0;
  }
  function draw(riders,me,t,dt,preview=false) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(frames++>60){
      if(elapsed>1.55&&quality>.64)quality=Math.max(.62,quality*.81);
      elapsed=frames=0;
    }
    elapsed+=dt;
    const ratio=min(quality,Math.sqrt(2600000/(w*h)));
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(w*ratio,h*ratio,false);
    cam.aspect=w/h;
    water.time.value=t;
    water.wake(riders,me);
    salvage(t,riders);
    const level=(x,z)=>surface(waves,x,z,t)+wakeAt(riders,x,z);
    for(let i=0;i<4;i++){
      const r=riders[i];water.shadows[i].set(r?.x||0,r?.z||0,r?.a||0,r&&!r.out?1/(1+r.y*.8):0);
    }
    for(const f of floats)f.obj.position.y=level(f.x,f.z)+f.offset;
    riders.forEach((r,i)=>{
      const model=models[i];model.visible=!r.out;
      const y=level(r.x,r.z),speed=min(1,r.v/35);
      model.position.set(r.x,r.y+y,r.z);
      const pitch=(r.pitch||0)+.06*speed+.018*sin(t*3+r.x*.4+r.z*.42);
      const twist=r.spin*r.spin*(3-2*r.spin)*PI*2;
      const flip=r.trick==='up'?-twist:r.trick==='down'?twist:0;
      const spin=r.trick==='left'?twist:r.trick==='right'?-twist:0;
      model.rotation.set(pitch+flip,spin-r.a,r.bank-r.lean*.32-.02*cos(t*3),'YXZ');
      // Rotate the airborne hull around its mass centre, above the keel.
      if(flip){
        model.position.y+=.83*(1-cos(flip));
        model.position.x+=.83*sin(flip)*sin(r.a);
        model.position.z-=.83*sin(flip)*cos(r.a);
      }
      const c=cos(r.a),b=sin(r.a);
      model.userData.pose(r.lean,t,speed,r.wipe,r,dt,(x,z)=>
        level(r.x+c*x-b*z,r.z+b*x+c*z)-model.position.y);
      wakes[i](r,t,riders,me.wipe);
    });
    fx(dt,riders,models);
    if(preview){
      cam.position.set(4.3+sin(t*.24)*.85,2.25+sin(t*.4)*.22,-13.5);
      cam.lookAt(0,.8+models[0].position.y*.78,-10);cam.fov=42;
      if(cam.aspect>1){
        cam.fov=max(42,67/cam.aspect);
        cam.setViewOffset(w,h,-w*.212,0,w,h);
      }
      else {
        const available=Math.max(100,h-505);
        cam.fov=Math.min(106,Math.max(62,40/cam.aspect,13500/available));
        cam.setViewOffset(w,h,0,(h-available)*.5,w,h);
      }
    }else{
      cam.clearViewOffset();
      const diff=me.a-yaw;
      yaw+=Math.atan2(sin(diff),cos(diff))*(1-Math.exp(-12*dt));
      zoom+=((me.boosting?1:0)-zoom)*(1-Math.exp(-6*dt));
      follow+=((me.wipe?1:0)-follow)*(1-Math.exp(-dt*5));
      const d=7.65+follow*2.35+max(0,1-cam.aspect)*1.15+min(1,me.v/36)*1.1;
      bob+=((me.water+me.y)*.72-bob)*(1-Math.exp(-7*dt));
      cam.position.set(me.x-sin(yaw)*d,3.85+follow*1.3+bob+sin(t*3)*.055,me.z+cos(yaw)*d);
      const focus=6-follow*8.55;
      cam.lookAt(me.x+sin(yaw)*focus,1.6+bob*.73+me.y*.20-follow*.95,me.z-cos(yaw)*focus);
      cam.rotateZ(me.lean*.045);
      cam.fov=58+min(1,me.v/36)*8+zoom*8+max(0,1-cam.aspect)*18;
    }
    cam.updateProjectionMatrix();
    water.reflect(renderer,cam,quality>=.81);
    renderer.render(scene,cam);
  }
  return {build,draw,project(x,y,z){
    v.set(x,y,z).project(cam);return {x:(1+v.x)/2,y:(1-v.y)/2,behind:v.z>1};
  }};
}
