// Signal is built entirely from local geometry. Face pieces are children of the head,
// so they share its transform at every tracked angle.
import * as THREE from 'three';

export async function createAvatar(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
  renderer.setClearColor(0, 0); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x778b93, 2.0));
  const light = new THREE.DirectionalLight(0xffeed5, 2.3); light.position.set(-3, 5, 6); scene.add(light);
  const cream = new THREE.MeshStandardMaterial({color:0xe8dfc7, roughness:.7});
  const charcoal = new THREE.MeshStandardMaterial({color:0x303a3d, roughness:.65});
  const screenMat = new THREE.MeshStandardMaterial({color:0x102e30, roughness:.32, metalness:.1});
  const mint = new THREE.MeshBasicMaterial({color:0x8bffcf});
  const amber = new THREE.MeshBasicMaterial({color:0xffbd5b});
  const root = new THREE.Group(); scene.add(root);
  function box(w,h,d,r,mat,x,y,z,parent=root) {
    const shape = new THREE.Shape(); const a=-w/2,b=-h/2;
    shape.moveTo(a+r,b); shape.lineTo(a+w-r,b); shape.quadraticCurveTo(a+w,b,a+w,b+r);
    shape.lineTo(a+w,b+h-r); shape.quadraticCurveTo(a+w,b+h,a+w-r,b+h);
    shape.lineTo(a+r,b+h); shape.quadraticCurveTo(a,b+h,a,b+h-r);
    shape.lineTo(a,b+r); shape.quadraticCurveTo(a,b,a+r,b);
    const geo = new THREE.ExtrudeGeometry(shape,{depth:d-0.06, bevelEnabled:true, bevelSize:.03, bevelThickness:.03, bevelSegments:3, curveSegments:8});
    geo.translate(0,0,-(d-0.06)/2); const mesh=new THREE.Mesh(geo,mat); mesh.position.set(x,y,z); parent.add(mesh); return mesh;
  }
  function sphere(r,mat,x,y,z,parent=root) { const m=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),mat); m.position.set(x,y,z); parent.add(m); return m; }
  function rod(a,b,r,mat,parent=root) { const dir=new THREE.Vector3().subVectors(b,a); const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),12),mat); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()); parent.add(m); return m; }
  // Stout feet and a small body keep the monitor silhouette readable at overlay size.
  box(.59,.47,.34,.12,cream,0,.32,0); box(.35,.13,.05,.05,charcoal,0,.36,.2);
  sphere(.035,amber,0,.36,.236);
  box(.25,.13,.34,.06,charcoal,-.22,.065,.04); box(.25,.13,.34,.06,charcoal,.22,.065,.04);
  rod(new THREE.Vector3(-.31,.42,0),new THREE.Vector3(-.48,.23,.03),.055,charcoal);
  rod(new THREE.Vector3(.31,.42,0),new THREE.Vector3(.48,.23,.03),.055,charcoal);
  sphere(.08,cream,-.48,.23,.03); sphere(.08,cream,.48,.23,.03);
  const head = new THREE.Group(); head.position.y=1.07; root.add(head);
  box(1.32,.92,.58,.18,cream,0,0,0,head);
  box(1.18,.78,.10,.16,charcoal,0,0,.30,head);
  box(1.04,.64,.065,.13,screenMat,0,.015,.37,head);
  const left=box(.18,.25,.025,.085,mint,-.25,.105,.415,head);
  const right=box(.18,.25,.025,.085,mint,.25,.105,.415,head);
  const mouth=box(.27,.045,.025,.022,mint,0,-.17,.415,head);
  // A spring of thin coils flexes as a unit, with its warm lamp at the end.
  const aerial = new THREE.Group(); aerial.position.set(.30,.45,0); head.add(aerial);
  const pts=[]; for(let i=0;i<=72;i++){const t=i/72; pts.push(new THREE.Vector3(Math.cos(t*Math.PI*8)*.045,t*.38,Math.sin(t*Math.PI*8)*.045));}
  aerial.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),100,.013,8,false),charcoal));
  sphere(.075,amber,0,.41,0,aerial);
  const target={yaw:0,pitch:0,roll:0,x:0,mouth:0,blinkL:0,blinkR:0,live:0,frame:1}; const cur={...target};
  let last=performance.now();
  function frame(now){
    const dt=Math.min(.1,(now-last)/1000); last=now; const k=1-Math.exp(-14*dt);
    for(const key in cur) cur[key]+=(target[key]-cur[key])*k;
    head.rotation.set(cur.pitch,cur.yaw,cur.roll); root.position.x=cur.x;
    root.position.y=Math.sin(now*.002)*.012;
    left.scale.y=Math.max(.07,1-cur.blinkL*.93); right.scale.y=Math.max(.07,1-cur.blinkR*.93);
    mouth.scale.y=1+cur.mouth*3.5; mouth.scale.x=1-cur.mouth*.18;
    aerial.rotation.z=-cur.roll*.35 + Math.sin(now*.003)*.05 - cur.yaw*.12;
    const w=canvas.clientWidth||1280,h=canvas.clientHeight||720; renderer.setSize(w,h,false);
    camera.aspect=w/h; camera.updateProjectionMatrix();
    const f=Math.max(0,Math.min(2,Math.round(target.frame))); const height=[2.75,2.55,2.05][f];
    const dist=height/2/Math.tan(THREE.MathUtils.degToRad(camera.fov/2)); camera.position.set(0,1.02,dist); camera.lookAt(0,1.02,0);
    renderer.render(scene,camera); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {set(state){for(const key in target) if(typeof state[key]==='number' && Number.isFinite(state[key])) target[key]=state[key];}, get current(){return cur;}, three:{scene,camera,head,left,right,mouth}};
}
