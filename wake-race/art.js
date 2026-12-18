// Original low-poly race kit. Each static model is baked into one colored mesh.
// A skinned rider keeps all the moving pieces in a single draw call.
import * as THREE from './three.module.js';

const TAU = 2 * Math.PI;
const navy = '#101932', black = '#081125', white = '#fcfeff', metal = '#90adbf', neon = '#ecff38';
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const scale = (a, t) => [a[0]*t, a[1]*t, a[2]*t];
const mix = (a, b, t) => add(scale(a, 1-t), scale(b, t));
const circle = (n, f) => Array.from({length:n}, (_, i) => f(i * TAU / n, i));
const tint = (color, factor) => new THREE.Color(color).multiplyScalar(factor);
function randomSource(seed) {
  let n = 7;
  for (const c of String(seed)) n = Math.imul(n, 31) + c.charCodeAt(0) | 0;
  n = Math.imul(n ^ (n >>> 15), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return () => ((n = Math.imul(n,1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}

class Paint {
  positions = [];
  colors = [];
  color = new THREE.Color();

  tri(a, b, c, color) {
    this.positions.push(...a,...b,...c);
    const {r,g,b:blue} = this.color.set(color);
    this.colors.push(r,g,blue,r,g,blue,r,g,blue);
  }
  quad(a,b,c,d,color) {
    this.tri(a,b,c,color);
    this.tri(a,c,d,color);
  }
  cap(ring,color) {
    for (let i=1; i<ring.length-1; i++) this.tri(ring[0],ring[i],ring[i+1],color);
  }
  connect(lower,upper,color) {
    for (let i=0; i<lower.length; i++) {
      const j = (i+1) % lower.length;
      this.quad(lower[i],lower[j],upper[j],upper[i],color);
    }
  }
  loft(rings,colors) {
    this.cap([...rings[0]].reverse(),colors[0]);
    for (let i=1; i<rings.length; i++) this.connect(rings[i-1],rings[i],colors[i-1]);
    this.cap(rings.at(-1),colors.at(-1));
  }
  box(x,y,z,w,h,d,color) {
    const side = y => [[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]];
    this.loft([side(y-h/2),side(y+h/2)],[color]);
  }
  // Each section is [height, half width, half depth, z offset, x offset].
  profile(sections,colors,n=12) {
    this.loft(sections.map(([y,w,d,z=0,x=0]) => circle(n,a =>
      [x + w*Math.sin(a), y, z + d*Math.cos(a)])), colors);
  }
  tube(a,b,r,s,color,n=7) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const ref = Math.abs(axis.y) > .9 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0);
    const x = axis.clone().cross(ref).normalize().toArray();
    const z = new THREE.Vector3(...x).cross(axis).toArray();
    const ring = (p,r) => circle(n,t => add(p,add(scale(x,r*Math.sin(t)),scale(z,r*Math.cos(t)))));
    this.loft([ring(a,r),ring(b,s)],[color]);
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    g.computeVertexNormals();
    return new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  }
}

// Stenciled race numerals, with a forward rake.
function bib(p,number,point,color) {
  const masks = [63,6,91,79,102,109,125,7,127,111];
  const bars = [[0,0,5,1],[4,0,1,4],[4,3,1,4],[0,6,5,1],[0,3,1,4],[0,0,1,4],[0,3,5,1]];
  const digits = String(number).slice(-2);
  for (let i=0; i<digits.length; i++) {
    const xy = (x,y) => point((x+i*6-(digits.length*6-1)/2+(3.5-y)*.14)/7,y/7);
    bars.forEach(([x,y,w,h],j) => {
      if (masks[digits[i]] & 1<<j)
        p.quad(xy(x,y),xy(x+w,y),xy(x+w,y+h),xy(x,y+h),color);
    });
  }
}

function hull(p,team,number) {
  const shade = tint(team,.45);
  // Planing hull, rubber rub rail, deck, console and saddle.
  const stations = [
    [-1.88,.055,.41],[-1.64,.36,.29],[-1.04,.61,.14],[-.47,.708,.07],
    [.44,.715,.04],[1.26,.678,.04],[1.65,.568,.08]
  ];
  const section = (width,height) => stations.map(([z,w,h]) => [width*w,height+h,z]);
  const layers = [
    [.48,-.28,black],[.93,-.059,navy],[1,.063,team],[1.025,.105,black],
    [1.026,.16,white],[.98,.212,team],[.82,.285,shade]
  ];
  const perimeter = (w,y) => {
    const right = section(w,y);
    return right.concat([...right].reverse().map(([x,y,z])=>[-x,y,z]));
  };
  p.loft(layers.map(([w,y])=>perimeter(w,y)),layers.map(l=>l[2]));
  p.profile([[.33,.53,.91,-.725],[.57,.504,.78,-.72],[.77,.38,.59,-.58],
    [.935,.276,.34,-.566],[.98,.216,.222,-.57]],[team,white,team,navy,black]);
  p.profile([[.96,.21,.14,-.623],[1.083,.246,.086,-.72],[1.115,.22,.036,-.727]],
    ['#086189','#50ddef',navy]);
  p.profile([[.288,.315,.93,.40],[.58,.283,.858,.36],[.695,.25,.821,.37]],
    [shade,team,white]);
  p.profile([[.649,.249,.776,.39],[.734,.253,.753,.39],[.779,.212,.68,.39]],
    [white,black,navy]);
  // Rear kick-up, grab bar and ribbed boarding platform.
  p.profile([[.762,.228,.368,.79],[.866,.209,.29,.823],[.909,.164,.226,.83]],
    [navy,team,black]);
  p.box(0,.388,1.383,.97,.059,.379,navy);
  for (let i=-4;i<=4;i++) p.box(i*.1,.423,1.383,.065,.014,.306,'#20324a');
  p.tube([-.269,.645,1.216],[.269,.645,1.216],.042,.042,black);
  p.tube([-.45,1.108,-.423],[.45,1.108,-.423],.025,.025,metal);
  p.tube([0,.867,-.424],[0,1.114,-.423],.086,.052,black);
  p.box(0,1.098,-.416,.255,.078,.084,team);
  p.box(0,1.112,-.366,.176,.041,.019,'#62faff');
  for (const s of [-1,1]) {
    p.tube([s*.291,1.108,-.423],[s*.475,1.108,-.423],.043,.043,navy);
    p.tube([s*.221,.632,1.215],[s*.205,.531,1.016],.036,.041,black);
    p.box(s*.442,.34,.491,.237,.054,1.39,navy);
    for (let i=0;i<5;i++) p.box(s*.442,.368,.697+i*.087,.184,.015,.02,metal);
    p.tube([s*.576,.36,.44],[s*.525,.392,1.493],.057,.052,team);
    p.box(s*.302,.289,1.644,.298,.081,.03,white);
    p.box(s*.302,.293,1.667,.223,.044,.018,'#ff3f28');
    // Three bands around the grab rails.
    for (let j=0;j<3;j++) {
      const a=[s*.576,.36,.44], b=[s*.525,.392,1.493];
      const t=.3+.145*j;
      p.tube(mix(a,b,t),mix(a,b,t+.089),.059,.059,[white,navy,neon][j]);
    }
    const side = (x,y,z) => [s*x,y,z];
    // Knee panels with a tapered white number plate.
    const panel = (x,y,d=0) => side(.508+.086*y+d,.756-y*.368,-.566+x+.06*y);
    p.quad(panel(-.35,0),panel(.35,0),panel(.429,1),panel(-.429,1),navy);
    p.quad(panel(-.207,.116,.006),panel(.207,.116,.006),
      panel(.273,.784,.006),panel(-.273,.784,.006),white);
    bib(p,number,(x,y)=>panel(-s*x*.185,.183+.518*y,.012),black);
    p.tube(side(.336,.67,-.51),side(.534,.843,-.746),.037,.052,navy);
    p.box(s*.526,.861,-.752,.17,.09,.107,team);
    p.box(s*.526,.863,-.694,.132,.06,.018,'#a0edff');
  }
  // Waterjet, exhaust bezel and trim flaps.
  for (const [z,r,color] of [[1.657,.147,black],[1.685,.113,metal],[1.718,.092,black]]) {
    p.tube([0,.106,1.63],[0,.106,z],r,r,color,12);
  }
}


const V = THREE.Vector3;
const up = new V(0,1,0);
const ease = (x,a,b) => {
  const u = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
};
const lerp = THREE.MathUtils.lerp;

// A rigid weight on each panel keeps the graphics sharp. All the bones are
// bound at the origin, since each piece is built in its own joint coordinates.
class RiderRig {
  paint = new Paint();
  bones = [];
  indices = [];
  weights = [];
  joint(name,part,parent) {
    const bone = new THREE.Bone();
    bone.name = name;
    parent?.add(bone);
    if (part) {
      this.paint.positions.push(...part.positions);
      this.paint.colors.push(...part.colors);
      for(let i=0;i<part.positions.length;i+=3) {
        this.indices.push(this.bones.length,0,0,0);
        this.weights.push(1,0,0,0);
      }
    }
    this.bones.push(bone);
    return bone;
  }
  finish() {
    const {geometry,material} = this.paint.mesh();
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.indices,4));
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.weights,4));
    const mesh = new THREE.SkinnedMesh(geometry,material);
    mesh.add(this.bones[0]);
    mesh.bind(new THREE.Skeleton(this.bones));
    // Ejections take the swimmer outside the original bind-pose bounds.
    mesh.frustumCulled = false;
    return mesh;
  }
}

// Solve a two-link chain from shoulder to grip or hip to boot. Projecting a
// pole onto the plane of the joint circle controls where the elbow/knee bends.
function limb(rig,parent,name,a,b,tip,l1,l2) {
  const first=rig.joint(name+'Upper',a,parent), last=rig.joint(name+'Lower',b,parent);
  const end=rig.joint(name+'End',tip,parent), axis=new V(), bend=new V(), delta=new V();
  function span(bone,from,to) {
    bone.position.copy(from);
    bone.scale.y=delta.subVectors(to,from).length();
    bone.quaternion.setFromUnitVectors(up,delta.normalize());
  }
  return (base,target,pole,pitch,roll=0) => {
    const d=Math.max(.001,axis.subVectors(target,base).length());
    axis.divideScalar(d);
    const reach=Math.min(l1+l2-.003,d);
    const along=(reach*reach+l1*l1-l2*l2)/(2*reach);
    const height=Math.sqrt(Math.max(0,l1*l1-along*along));
    bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize()
      .multiplyScalar(height).addScaledVector(axis,along*d/reach).add(base);
    span(first,base,bend);
    span(last,bend,target);
    end.position.copy(target);
    end.rotation.set(pitch,0,roll);
  };
}

function limbs(rig,root,s,color) {
  const arm = new Paint(), sleeve = new Paint(), hand = new Paint();
  const thigh = new Paint(), calf = new Paint(), foot = new Paint();
  arm.profile([[-.21,.064,.064],[.03,.106,.106],[.47,.101,.101],[.59,.096,.096],
    [.83,.089,.089],[.91,.087,.087],[1.11,.067,.067]],
    [color,color,white,navy,neon,black,black],9);
  sleeve.profile([[-.12,.065,.065],[.22,.082,.082],[.63,.073,.073],
    [.79,.065,.065],[1.02,.055,.055]],[black,color,white,navy,navy],9);
  hand.box(0,0,0,.122,.093,.14,navy);
  hand.box(0,.041,0,.112,.03,.108,color);
  hand.box(s*-.051,-.008,.023,.053,.055,.075,black);
  thigh.profile([[-.12,.114,.114],[.14,.129,.129],[.37,.123,.123],[.57,.116,.116],
    [.656,.113,.113],[1.11,.089,.089]],[navy,navy,color,white,navy,navy],10);
  calf.profile([[-.146,.078,.078],[.049,.104,.104],[.29,.1,.1],
    [.67,.084,.084],[1.05,.067,.067]],[metal,metal,navy,black,black],9);
  foot.box(0,-.012,-.092,.149,.108,.292,black);
  foot.box(0,-.053,-.092,.15,.037,.298,color);
  foot.box(0,.044,-.12,.146,.023,.067,white);
  return {
    s,
    arm:limb(rig,root,'arm'+s,arm,sleeve,hand,.349,.34),
    leg:limb(rig,root,'leg'+s,thigh,calf,foot,.456,.45)
  };
}

export function makeSki(color='#ff4714', number=27) {
  const group = new THREE.Group();
  const body = new Paint(), rider = new Paint(), helmet = new Paint();
  hull(body,color,number);
  rider.profile([[-.083,.198,.146,.004],[.029,.215,.166,-.011],
    [.183,.193,.123,-.079],[.479,.252,.156,-.241],[.548,.147,.102,-.267]],
    [black,navy,black,color,navy]);
  // PFD, shoulder piping and race card. A flat back panel keeps the number sharp.
  const torso = (y,w,z,d) => [[-w*.78,y,z],[w*.78,y,z],[w,y,z-.077],
    [w*.91,y,z-d],[0,y,z-d-.052],[-w*.91,y,z-d],[-w,y,z-.077]];
  rider.loft([torso(.05,.211,.16,.307),torso(.11,.211,.136,.317),
    torso(.153,.216,.12,.338),torso(.464,.264,-.029,.364),
    torso(.511,.248,-.052,.343),torso(.56,.184,-.097,.294)],
    [color,black,color,white,color,color]);
  const back = (x,y)=>[x,y,.199-y*.48];
  rider.quad(back(-.155,.43),back(.155,.43),back(.143,.18),back(-.143,.18),black);
  bib(rider,number,(x,y)=>[x*.174,.397-y*.178,.205-(.397-y*.178)*.48],white);
  for (const s of [-1,1]) {
    rider.quad(back(s*.161,.406),back(s*.198,.406),back(s*.175,.23),back(s*.153,.23),neon);
  }
  rider.tube([0,.486,-.27],[0,.681,-.311],.11,.104,black,10);
  // Full-face race helmet, tinted visor, chin guard, crown and spoiler.
  helmet.profile([[.582,.111,.129,-.342],[.621,.155,.191,-.353],[.681,.178,.214,-.344],
    [.755,.189,.221,-.329],[.818,.176,.189,-.306],[.875,.136,.138,-.303],
    [.903,.071,.093,-.303]],[black,color,white,navy,color,color,white],16);
  helmet.profile([[.665,.146,.114,-.467],[.705,.179,.142,-.448],[.777,.182,.135,-.423],
    [.809,.162,.114,-.418]],[black,'#02405b','#08bedd',black],12);
  helmet.box(0,.804,-.135,.268,.042,.076,black);
  helmet.box(0,.829,-.135,.254,.017,.072,neon);
  helmet.box(0,.728,-.11,.118,.041,.028,color);
  for (const s of [-1,1]) {
    helmet.tube([s*.173,.727,-.333],[s*.196,.727,-.333],.046,.043,black,10);
    helmet.tube([s*.193,.727,-.333],[s*.199,.727,-.333],.024,.022,neon,10);
  }
  const neck = new V(0,.591,-.302);
  for(let i=0;i<helmet.positions.length;i+=3) {
    helmet.positions[i+1]-=neck.y;
    helmet.positions[i+2]-=neck.z;
  }
  const rig = new RiderRig();
  const root=rig.joint('hips'), chest=rig.joint('vest',rider,root), head=rig.joint('helmet',helmet,chest);
  const sides=[-1,1].map(s=>limbs(rig,root,s,color));
  group.add(body.mesh(),rig.finish());
  head.position.copy(neck);

  // Poses are built in a frame at the pelvis. During a swim this frame follows
  // the ocean, independently of the hull. Contact points stay in hull space.
  const base=new V(), target=new V(), pole=new V(), contact=new V(), shoulder=new V();
  const invRoot=new THREE.Quaternion(), free=new THREE.Quaternion();
  const yawQuat=new THREE.Quaternion(), identity=new THREE.Quaternion(), axisX=new V(1,0,0);
  const deck=new V(), mounted=new V(), swimmer=new V();
  const {userData:data}=group;
  data.riderPosition=new V();
  const onDeck=(x,y,z)=>contact.set(x,y,z).sub(root.position).applyQuaternion(invRoot);
  const side=number%2?1:-1;
  let suspension=0, velocity=0, pitchLag=0, bankLag=0;
  data.pose=(lean=0,t=0,speed=0,wipe=0,r={},dt=1/60,waterOffset=null)=>{
    const {sin,cos,PI}=Math;
    const elapsed=Math.max(0,4.2-wipe);
    const phase=!wipe?'riding':elapsed<.78?'eject':elapsed<1.12?'splash':elapsed<2.95?'swim':'climb';
    data.phase=phase;
    const release=ease(elapsed,0,.22), flight=ease(elapsed,0,.67);
    const plunge=ease(elapsed,.72,1.13), progress=ease(elapsed,1,3.03);
    const stroke=(elapsed-1.12)*TAU*1.17;
    const crawl=ease(elapsed,.92,1.25)*(1-ease(elapsed,2.65,3.02));
    const reach=ease(elapsed,2.64,3.044);
    const pull=ease(elapsed,3.12,3.59), step=ease(elapsed,3.46,3.91);
    const seat=ease(elapsed,3.79,4.2), ride=1-release+seat;

    // The knees extend on takeoff and compress against the saddle on impact.
    const air=ease(r.y||0,0,.73), shock=r.slam||0;
    const tuck=sin(PI*(r.spin||0));
    const flip=r.trick==='up'||r.trick==='down';
    const squat=shock*.108+(r.bump||0)*.089;
    const lift=air*(.145+.05*ease(r.vy||0,-8,4))+.095*(r.wash||0)-squat;
    const delta=Math.min(.045,Math.max(0,dt));
    const damping=1-Math.exp(-11*delta);
    pitchLag+=((r.pitch||0)-pitchLag)*damping;
    bankLag+=((r.bank||0)-bankLag)*damping;
    // Critically damped leg travel, stable across changes in frame rate.
    const spring=(velocity+21*(suspension-lift))*delta, decay=Math.exp(-21*delta);
    velocity=(velocity-21*spring)*decay;
    suspension=lift+(suspension-lift+spring)*decay;
    mounted.set(.043*lean,.891+.006*sin(t*5)+Math.max(-.029,suspension),
      .384-.082*air-.021*lean*lean+.041*tuck);
    const pitch=.045-.24*speed-.21*Math.abs(lean)-.119*air-.294*shock-.276*tuck*(flip?1:.46)
      -.32*pitchLag-.45*((r.pitch||0)-pitchLag)+.017*velocity;
    const leanAngle=-.338*lean-.241*bankLag-.302*((r.bank||0)-bankLag);
    let swimPitch=0;

    if(!wipe) {
      root.quaternion.identity();
      root.position.copy(mounted);
    } else {
      // Ballistic departure relative to the coasting hull. Drag arrests the
      // swimmer on entry, then a curved crawl lines them up with the transom.
      const f=Math.min(1,elapsed/.78), drift=ease(elapsed,.78,1.22);
      const x=side*(2.35*f*(1.37-.37*f)+.15*drift)*(1-progress)*(1-.38*progress);
      const z=.384+(3.016*f*(1.22-.22*f)+.75*drift)-1.7*progress+.05*reach;
      const yaw=side*flight*(.847+.096*sin(progress*PI))*(1-ease(elapsed,2.09,2.966));
      const surface=waterOffset?.(x,z)??0;
      const ahead=waterOffset?.(x-.78*sin(yaw),z-.78*cos(yaw))??0;
      swimPitch=Math.atan2(ahead-surface,.78)*plunge;
      const y=lerp(.89,surface-.019+.112*crawl,f)+4.07*f*(1-f)
        -.37*sin(PI*ease(elapsed,.76,1.12))+.043*sin(2*stroke)*crawl+.035*reach;
      // Cancel hull pitch and roll until the arms start to lift body weight.
      free.copy(group.quaternion).invert().multiply(
        yawQuat.setFromAxisAngle(up,-(r.a||0)+yaw));
      root.quaternion.copy(free).slerp(identity,1-release+reach);
      // Preserve the actual takeoff point on a banked or nose-down ski.
      deck.copy(mounted).applyQuaternion(group.quaternion).applyAxisAngle(up,r.a||0);
      deck.y-=.89;
      deck.z-=.384;
      swimmer.set(x,y,z).addScaledVector(deck,1-release)
        .applyAxisAngle(up,-yaw).applyQuaternion(free);
      deck.set(.075*side*pull*(1-step),.02+.675*pull+.471*step,
        2.472-.711*pull-.705*step).lerp(mounted,seat);
      root.position.copy(swimmer).lerp(deck,reach);
    }
    invRoot.copy(root.quaternion).invert();
    data.riderPosition.copy(root.position).applyQuaternion(group.quaternion).add(group.position);
    // A shoulder-first entry, then roll the trunk with each stroke. The head
    // stays lifted to sight the grab bar while the shoulders rotate underneath.
    const flop=sin(PI*flight);
    const swim=-1.035+swimPitch+.041*sin(stroke*2)*crawl;
    const prone=lerp(-1.273,swim,plunge);
    const roll=-side*(1.08*flop+.36*flight*(1-plunge))+.336*sin(stroke)*crawl;
    chest.rotation.set(pitch*ride+prone*flight*(1-reach)-.62*reach*(1-seat)-.13*step*(1-seat),
      -.227*lean*ride-.31*side*flop+.098*side*sin(step*PI),
      leanAngle*ride+roll+.17*side*sin(step*PI),'YXZ');
    head.rotation.set(-.51*pitch*ride+.73*plunge*(1-seat)+.068*sin(t*7)*shock,
      -.262*lean*ride+.56*crawl*Math.max(0,sin(stroke))-.09*side*flop,
      -.462*leanAngle*ride-.24*roll,'YXZ');

    for (const {s,arm,leg} of sides) {
      shoulder.set(s*.217,.461,-.237).applyQuaternion(chest.quaternion);
      const angle=stroke+(s<0?PI:0);
      const wave=sin(angle), over=cos(angle), kick=sin(2*stroke+s*PI/2);
      const brace=ease(elapsed,.04,.35)*(1-ease(elapsed,.67,1.1));
      // High elbow recovery, a long entry, then sweep back under water.
      target.set(s*(.254+.078*wave-.15*brace),.392*over*crawl+(.11+.19*s*side)*brace,
        -.559*wave*crawl-.253*(1-crawl)-(.143-.123*s*side)*brace).add(shoulder);
      target.x+=s*(.212+.081*s*side)*brace;
      const plant=ease(elapsed,2.747+(s+1)*.057,3.033+(s+1)*.057);
      target.lerp(onDeck(s*.371,.428,1.519),plant);
      const bar=ease(elapsed,3.167+(s+1)*.059,3.454+(s+1)*.059);
      target.lerp(onDeck(s*.215,.653,1.214),bar);
      const saddle=ease(elapsed,3.542+(s+1)*.041,3.877+(s+1)*.041);
      target.lerp(onDeck(s*.258,.927,.468),saddle);
      const grip=ease(elapsed,3.834+(s+1)*.028,4.171+(s+1)*.012);
      target.lerp(onDeck(s*.381,1.125,-.412),1-ease(elapsed,0,.092)+grip);
      target.y+=.112*sin(grip*PI)+.068*sin(saddle*PI)+.076*sin(bar*PI);
      target.x+=s*.086*sin(saddle*PI);
      pole.set(s*.97,-.407*ride+.76*Math.max(0,over)*crawl,.68-.47*brace);
      arm(shoulder,target,pole,-.28*ride+.43*sin(angle)*crawl,.12*s*ride);

      // Kicking from the hip. The first boot finds the platform while the
      // second is still in the water. The knees pass outside the raised seat.
      base.set(s*.155,-.006,-.004);
      target.set(s*(.189+.238*brace),-.113+.181*kick*crawl-(.435+.136*s*side)*brace,
        .841-(.266+.196*s*side)*brace-.076*kick*kick*crawl).applyAxisAngle(axisX,swimPitch);
      const climb=ease(elapsed,3.117+(s+1)*.163,3.635+(s+1)*.117);
      target.lerp(onDeck(s*.368,.518,1.549),climb);
      target.y-=.358*sin(PI*climb);
      target.x+=s*.192*sin(PI*climb);
      const foot=ease(elapsed,3.69+(s+1)*.062,4.132+(s+1)*.022);
      target.lerp(onDeck(s*.413,.462,.358),1-release+foot);
      target.y+=.094*sin(PI*foot);
      target.x+=s*.119*sin(PI*foot);
      pole.set(s*(.324+.481*climb*(1-foot)+.245*brace),
        .109*ride-.78*(1-climb)*plunge,-1+.86*plunge*(1-climb));
      leg(base,target,pole,-1.62*release*(1-climb)+.25*kick*crawl);
    }
  };
  data.pose();
  return group;
}



export function makeSailboat(seed) {
  const rand = randomSource(seed), p = new Paint();
  const color = ['#ff4634','#fe9e19','#0877d5','#fd3075','#03c2ae'][Math.floor(rand()*5)];
  p.profile([[-.45,.61,2.98],[.282,1.1,3.63],[.448,1.134,3.685],[.634,1.149,3.707]],
    [navy,color,white,white]);
  p.profile([[.632,.873,2.26],[.83,.856,2.074],[1.12,.762,1.67],[1.23,.706,1.522]],
    [white,navy,white,white],8);
  p.tube([0,.78,0],[0,10.4,0],.087,.046,navy);
  p.tube([0,1.54,0],[.82,1.54,3.556],.088,.062,navy);
  const main = (t,u) => [(Math.sin(Math.PI*u)*.536+u*.82)*(1-t),
    1.629+8.461*t,u*(1-t)*3.556];
  const jib = (t,u) => [-Math.sin(u*Math.PI)*.441*(1-t),1.15+t*7.8,-.147-(1-t)*3.137*u];
  for (const fn of [main,jib]) {
    const cuts = [0,.27,.32,.41,.51,.78,1];
    const colors = fn===main ? [white,navy,white,color,color,white] : [color,white,white,navy,white,white];
    for (let i=0;i<6;i++) for (let j=0;j<4;j++) {
      const a=cuts[i], b=cuts[i+1], x=j*.25, y=(j+1)*.25;
      p.quad(fn(a,x),fn(b,x),fn(b,y),fn(a,y),colors[i]);
    }
  }
  p.tri([0,10.47,0],[0,10.02,0],[.24,10.27,1.287],color);
  const group = new THREE.Group();
  group.add(p.mesh());
  return group;
}

function palm(p,x,y,z,h,rand) {
  const tilt = rand()*TAU, reach = .16+rand()*.25;
  const trunk = t => [x+Math.cos(tilt)*h*reach*Math.sin(t*1.888),y+h*t,
    z+Math.sin(tilt)*h*reach*Math.sin(t*1.888)];
  for (let i=0;i<5;i++) p.tube(trunk(i/5),trunk((i+1)/5),
    (.034-i*.003)*h,(.029-i*.003)*h,i%2?'#9f572e':'#b36d3a',5);
  const crown = trunk(1);
  for (let i=0;i<10;i++) {
    const a = tilt+i*2.4, len = (.36+rand()*.23)*h, fall = i<6?.32+rand()*.35:rand()*.17;
    const leaf = (t,w,bend=0) => {
      const b = a+t*.31;
      return add(crown,scale([Math.cos(b)*t-Math.sin(b)*w,
        t*(.771-t*(.562+fall))+bend,
        Math.sin(b)*t+Math.cos(b)*w],len));
    };
    const col = ['#3db717','#049754','#109833','#75c821','#91d420'][i%5];
    for (const side of [-1,1]) {
      const shade = side===1 ? col : tint(col,.67);
      p.tri(crown,leaf(.42,side*.147,-.077),leaf(.46,0),shade);
      p.quad(leaf(.46,0),leaf(.42,side*.147,-.077),leaf(.78,side*.113,-.117),leaf(.741,0),shade);
      p.tri(leaf(.741,0),leaf(.838,side*.082,-.126),leaf(1,0),shade);
    }
  }
  for (let i=0;i<3;i++) {
    const [cx,cy,cz] = add(crown,scale([Math.sin(2*i),-.64,Math.cos(2*i)],h*.043));
    p.tube([cx,cy,cz],[cx,cy-.069*h,cz],h*.038,h*.023,'#80492b',5);
  }
}

function pine(p,x,y,z,h,rand) {
  p.tube([x,y,z],[x,y+h*.45,z],h*.039,h*.022,'#542e28',5);
  const foliage = rand()<.5?['#03594a','#067653','#229449']:['#084d55','#116861','#218967'];
  for (let i=0;i<3;i++) {
    const t=.16+i*.2;
    p.tube([x,y+t*h,z],[x,y+(t+.44)*h,z],(.215-i*.039)*h,.004,foliage[i],7);
  }
}

function cabin(p,x,y,z,w,roof) {
  p.box(x,y+w*.244,z,w,w*.55,w*.794,'#fff0c8');
  p.box(x,y+w*.257,z,w*1.024,w*.086,w*.812,'#c75937');
  p.box(x,y+w*.704,z,w*.119,w*.46,w*.145,'#be6131');
  for (const s of [-1,1]) {
    const face = z+s*w*.397;
    p.tri([x-w*.5,y+w*.519,face],[x+w*.5,y+w*.519,face],[x,y+w*.865,face],white);
    p.quad([x,y+w*.877,z-w*.507],[x,y+w*.877,z+w*.507],
      [x+s*w*.612,y+w*.469,z+w*.507],[x+s*w*.612,y+w*.469,z-w*.507],roof);
    p.box(x,y+w*.187,face,w*.167,w*.38,w*.068,navy);
    for (const d of [-1,1]) {
      p.box(x+w*.299*d,y+w*.307,face,w*.205,w*.176,w*.048,navy);
      p.box(x+w*.299*d,y+w*.307,face,w*.128,w*.12,w*.057,'#ffd650');
    }
  }
}

function beacon(p,y,h) {
  const red = '#f63221';
  const levels = [[0,.16],[.09,.153],[.265,.141],[.419,.126],[.57,.114],
    [.725,.099],[.755,.149],[.787,.148],[.79,.097],[.905,.097],[.911,.123],[.989,.008]];
  p.profile(levels.map(([t,r])=>[y+t*h,r*h,r*h]),
    [navy,white,red,white,red,white,navy,white,'#ffec59',navy,red,red]);
  for (let i=0;i<8;i++) {
    const x=h*.097*Math.cos(i*TAU/8), z=h*.097*Math.sin(i*TAU/8);
    p.box(x,y+h*.842,z,h*.012,h*.134,h*.012,navy);
  }
  for (let i=0;i<3;i++) p.box(0,y+h*(.225+i*.192),0,h*.036,h*.055,h*(.29-i*.031),navy);
  p.box(0,y+h*.984,0,h*.011,h*.188,h*.011,navy);
  p.quad([0,y+h*1.078,0],[.229*h,y+h*1.056,.061*h],[.219*h,y+h*.992,.062*h],
    [0,y+h*1.013,0],red);
}


function marina(p,y,r,rand) {
  const signal=['#ff4f10','#00ffd7','#fc3283','#1185ed','#ffcc24'];
  p.box(0,y,0,1.38*r,.8,1.16*r,'#8995a8');
  for (const s of [-1,1]) {
    p.box(0,y+.366,s*r*.58,1.38*r,.175,.176,'#ffb500');
    for (let i=-3;i<4;i++) p.box(i*r*.212,y-.22,s*r*.58,.542,2,.464,navy);
  }
  if (rand()<.45) {
    // Harbourside hotels with repeating balcony slabs.
    for (let i=-1;i<=1;i++) {
      const x=i*r*.419, z=(rand()-.5)*r*.47, floors=3+Math.floor(rand()*9);
      const d=Math.min(3.33,r*.143), h=floors*d, accent=signal[Math.floor(rand()*5)];
      p.box(x,y+h*.5,z,r*.352,h,r*.483,'#144864');
      p.box(x,y+h*.48,z,r*.22,h,r*.51,'#247eab');
      for (let j=1;j<=floors;j++) {
        p.box(x,y+j*d,z,r*.376,d*.195,r*.539,j===floors?accent:white);
      }
      p.box(x,y+h+d*.211,z,r*.219,d*.602,r*.339,metal);
      p.box(x+r*.187,y+h*.515,z+r*.144,d*.189,h,d*.314,accent);
    }
  } else {
    // Stacked freight containers and a lattice-boom crane.
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      if (!i && !j) continue;
      const count = 1+Math.floor(rand()*3);
      for (let k=0;k<count;k++) {
        const x=i*.421*r, z=j*.271*r, level=y+.426+r*(k+.5)*.154;
        p.box(x,level,z,r*.405,.152*r,r*.229,signal[Math.floor(rand()*5)]);
        p.box(x-.113*r,level,z,r*.092,r*.039,r*.23,white);
      }
    }
    const yellow='#ffad00';
    p.box(0,y+r*.519,0,.222*r,r*1.034,r*.213,yellow);
    p.box(0,y+r*.977,0,.414*r,r*.132,r*.292,navy);
    p.box(-.185*r,y+r*1.122,0,.235*r,r*.187,r*.268,white);
    p.box(-.185*r,y+r*1.136,0,.237*r,r*.071,r*.27,'#156599');
    p.box(.334*r,y+r*1.239,0,1.644*r,r*.081,r*.167,yellow);
    const pulley=[0,y+r*1.547,0];
    p.tube([0,y+r,0],pulley,r*.077,r*.051,yellow);
    for (const d of [-.47,1.139]) p.tube([d*r,y+r*1.265,0],pulley,r*.012,r*.012,navy,4);
    p.box(.928*r,y+r*.98,0,r*.019,r*.466,r*.019,navy);
    p.box(.928*r,y+r*.755,0,r*.059,r*.096,r*.071,yellow);
  }
}

export function makeIsland(seed,radius,theme='tropical') {
  const rand = randomSource(seed), p = new Paint(), r=radius;
  const alpine = theme==='alpine', port=theme==='port', hot=theme==='volcanic';
  const top = Math.min(3.1,.142*r), rock = hot?'#4c3b50':alpine?'#6d8594':'#99785a';
  const roll = rand(), sides=20;
  const shape = circle(sides,()=>.893+rand()*.107);
  const ring = (w,y,rough=0) => circle(sides,(a,i)=>[
    Math.sin(a)*shape[i]*r*w,y+rough*rand(),Math.cos(a)*shape[i]*r*w
  ]);
  p.loft([ring(1.02,-3.5),ring(1,.176),ring(.918,.476,.234),
    ring(.789,top*.834,.108),ring(.711,top)],
    hot ? ['#382938',rock,'#67414a','#50364b','#5f3941'] :
    port ? ['#485269',rock,metal,'#788da1','#8798ac'] :
    alpine ? [rock,'#98a7a8','#c7bfa2','#729346','#78a93e'] :
    ['#ffb752','#f6c36b','#ffe398','#9ccb32','#73bb21']);
  // Granite boulders breaking the tide line.
  for (let i=0;i<r*.44;i++) {
    const a = rand()*TAU, d = (.772+rand()*.169)*r, w=(.042+rand()*.103)*r;
    const x=Math.cos(a)*d,z=Math.sin(a)*d;
    p.profile([[-.35,w,w,z,x],[.421*w,.984*w,.805*w,z,x],
      [(.65+rand()*.756)*w,.561*w,.433*w,z+w*.12,x+w*.14]],
      [rock,tint(rock,1.27),tint(rock,1.53)],6);
  }
  if (port) {
    if (roll>.773) beacon(p,top,r*1.235);
    else marina(p,top,r,rand);
  } else if (hot && roll<.79) {
    const height=r*(.676+rand()*.887);
    const basin=ring(.159,top+height*.856);
    const rim=ring(.21,top+height*.947,.096*height);
    const slope=ring(.468,top+.334*height,.18*height);
    const base=ring(.766,top*.6,top*.15);
    p.loft([base,slope,rim,basin],['#814145','#582b3f','#ff5b0c','#ffcc1a']);
    for (let i=0;i<sides;i++) {
      p.tri(rim[i],rim[(i+1)%sides],mix(rim[i],slope[i],rand()*.697),'#ff5327');
      if (i%4===0) {
        const a = scale(rim[i],1.008), b = scale(slope[i],1.014), c=scale(base[i],1.012);
        const edge=(arr,t)=>scale(mix(arr[i],arr[(i+1)%sides],t),1.02);
        p.quad(a,b,edge(slope,.255),edge(rim,.53),'#ff7211');
        p.tri(b,edge(slope,.24),c,'#ff4918');
      }
    }
  } else {
    if (roll<.195) beacon(p,top,Math.min(30,r*1.442));
    else if (roll<.535) cabin(p,0,top,0,Math.min(10,r*.591),alpine?'#9c2420':'#ff4427');
    const n = Math.round(alpine ? r*.521+3 : r*.112+2);
    for (let i=0;i<n;i++) {
      const a = i*TAU/n+.438*rand(), d=(roll<.535?.487:.116+rand()*.427)*r;
      const h=(alpine?1.179:1)*Math.min(14,r*.899)*(.589+rand()*.617);
      (alpine?pine:palm)(p,d*Math.cos(a),top-.224,d*Math.sin(a),h,rand);
    }
  }
  if (!port && (!hot || roll>=.79)) {
    // Dune grass and clusters of bright, broad leaves around the tree line.
    for(let i=0;i<12;i++) {
      const a=i*TAU/12, d=(.342+rand()*.246)*r, w=(.052+rand()*.076)*r;
      const x=Math.sin(a)*d,z=Math.cos(a)*d;
      const base=hot?'#662b21':alpine?'#326c3c':'#4b9f14';
      const col=hot?'#c33706':alpine?'#227449':rand()<.5?'#139026':'#72bd06';
      p.cap(circle(7,t=>[x+Math.sin(t)*w*1.27,top+.029+i*.003,z+Math.cos(t)*w*1.27]),base);
      for(let j=0;j<6;j++) {
        const t=j*1.047, h=(.5+rand()*.772)*w, v=j%2?.467:.861;
        const point=(b,dist,h)=>[x+w*dist*Math.sin(b),top+h,z+w*dist*Math.cos(b)];
        const tip=point(t,v,h), root=point(t,0,-.13), ridge=point(t,.229,h*.51);
        for(const s of [-1,1]) p.quad(root,point(t+.662*s,.531,h*.328),tip,ridge,
          s>0?col:tint(col,.64));
      }
    }
    if (!alpine && !hot && roll>.48) {
      for (let i=0;i<2;i++) {
        const a=roll*TAU+i*.44,x=.758*r*Math.sin(a),z=.758*r*Math.cos(a);
        const y=top*.926+2.24;
        p.tube([x,.34,z],[x,y,z],.043,.041,white,5);
        const edge=circle(10,b=>[x+1.56*Math.sin(b),y-.474,z+1.56*Math.cos(b)]);
        for (let j=0;j<10;j++) p.tri([x,y,z],edge[j],edge[(j+1)%10],
          j%2?white:i?'#008df3':'#ff272f');
      }
    }
  }
  const group = new THREE.Group();
  group.add(p.mesh());
  group.rotation.y=rand()*TAU;
  return group;
}
