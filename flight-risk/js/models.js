// Local coordinates: nose along -Z and wheels or boots at y = 0.
import * as T from '../three.module.js';

const red = '#f32420', cream = '#fff2c9', ink = '#122644', gold = '#ffbb0b', metal = '#8498a5';
const V = (x,y,z) => new T.Vector3(x,y,z);
function part(parent, geometry, color, x=0,y=0,z=0) {
  const mesh = new T.Mesh(geometry,new T.MeshPhongMaterial({
    color, shininess:45, specular:'#333a47', side:T.DoubleSide
  }));
  mesh.position.set(x,y,z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
function oval(g, color, x,y,z, a,b,c) {
  const m = part(g,new T.SphereGeometry(1,20,14),color,x,y,z);
  m.scale.set(a,b,c);
  return m;
}
function rod(g,color,r,from,to,bottom=r) {
  const axis = to.clone().sub(from);
  const m = part(g,new T.CylinderGeometry(r,bottom,axis.length(),12),color);
  m.quaternion.setFromUnitVectors(V(0,1,0),axis.normalize());
  m.position.lerpVectors(from,to,.5);
  return m;
}

// Curved airfoil strips with continuous spanwise color bands.
function foil(g, span, chord, palette, point) {
  const pos=[], rgb=[], idx=[];
  for(let i=0;i<span.length-1;i++) {
    const c = new T.Color(palette[i]);
    for(let j=0;j<=chord;j++) {
      const k=pos.length/3;
      for(const x of [span[i],span[i+1]]) {
        pos.push(...point(x,j/chord));
        rgb.push(c.r,c.g,c.b);
      }
      if(j) idx.push(k-2,k,k+1,k-2,k+1,k-1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const wing = part(g,geo,'white');
  wing.material.vertexColors = true;
  return wing;
}

function gull(g, data) {
  // Cowl, fuselage, cockpit glazing and tail cone.
  const nose = V(0,1.77,-3.55);
  rod(g,red,.87,nose,V(0,1.77,-1.55),.83);
  rod(g,cream,.84,V(0,1.77,-3.88),nose,.8);
  rod(g,ink,.74,V(0,1.77,-3.9),V(0,1.77,-3.88));
  rod(g,red,.18,V(0,1.77,-1.55),V(0,1.92,4),.87);
  oval(g,cream,0,1.71,-.9,.89,.47,2.34);
  oval(g,ink,0,2.35,-.74,.7,.89,1.41);
  const glass=oval(g,'#1965a3',0,2.44,-.76,.69,.84,1.34);
  glass.material.specular.set('#c9edff');
  oval(g,cream,0,2.42,-.36,.72,.85,.065);
  oval(g,red,0,2.52,3.3,.107,1.32,.81).rotation.x=.34;
  oval(g,cream,0,2.99,3.43,.113,.18,.76).rotation.x=.12;
  for (const s of [-1,1]) {
    foil(g,[0,2.52,3.48,4.28,4.64,5.02,5.35,5.55],28,
      [red,cream,red,cream,red,red,red],(x,t)=>{
        const a = t*2*Math.PI, taper = x<5 ? 1-x*.068 : .66*Math.sqrt(Math.max(0,1-((x-5)/.55)**2));
        return [s*x,1.42+x*.072+Math.sin(a)*taper*.18,-1.15+x*.09+Math.cos(a)*1.22*taper];
      });
    foil(g,[0,1.09,1.44,1.72,1.9,1.98],16,[red,cream,red,red,red],(x,t)=>{
      const a=t*2*Math.PI, taper=Math.sqrt(Math.max(0,1-(x/1.98)**2));
      return [s*x,1.98+.085*Math.sin(a)*taper,3.25+.21*x+Math.cos(a)*taper*.77];
    });
    oval(g,s<0?'#ff0808':'#1bfda2',s*5.48,1.82,-.62,.09,.075,.09);
    const hub=V(1.21*s,.39,-1.43);
    rod(g,ink,.065,V(.36*s,1.48,-.83),hub);
    rod(g,metal,.082,V(1.31*s,1.52,-1.8),hub);
    oval(g,ink,hub.x,hub.y,hub.z,.19,.39,.39);
    oval(g,cream,hub.x+s*.12,hub.y,hub.z,.092,.18,.18);
  }
  rod(g,metal,.045,V(0,1.87,3.39),V(0,1.36,3.67));
  oval(g,ink,0,1.33,3.67,.1,.17,.17);
  const prop = new T.Group();
  prop.position.set(0,1.77,-3.97);
  oval(prop,ink,0,0,0,1.64,.105,.055);
  for(const s of [-1,1]) oval(prop,cream,1.47*s,0,0,.18,.063,.06);
  oval(prop,red,0,0,-.08,.33,.33,.47);
  g.add(prop);
  data.prop=prop;
}

function pilot(g,kind) {
  const p=new T.Group();
  g.add(p);
  const glide=kind==='glider', jump=kind==='skydiver';
  const suit=glide?'#1564bf':jump?'#5d3bcc':red;
  oval(p,suit,0,1.09,0,.34,.51,.25);
  oval(p,ink,0,.88,0,.35,.12,.26);
  oval(p,cream,0,1.8,0,.33,.35,.33);
  oval(p,red,0,1.82,0,.072,.35,.34);
  oval(p,ink,0,1.81,-.123,.336,.218,.273);
  if(jump) p.userData.arms = [];
  if(jump) oval(p,'#ff641d',0,1.16,.21,.32,.4,.21);
  if(glide) {p.rotation.x=-1.38; p.position.set(0,1.15,1.12)}
  for(const s of [-1,1]) {
    const boot=V(s*(jump ? .47 : .175),.16,.08);
    rod(p,suit,.15,boot,V(.15*s,.89,0),.121);
    oval(p,ink,boot.x,.14,0,.139,.14,.225);
    const elbow=V(s*(jump ? .65 : .47),jump?1.45:1.12,glide?-.24:0);
    const glove=glide?V(s*.63,1.52,-.37):jump?V(s*.85,1.84,-.23):V(s*.5,1.24,-.39);
    const shoulder = V(.23*s,1.4,0);
    const arm = new T.Group();
    arm.position.copy(shoulder);
    p.add(arm);
    if (jump) p.userData.arms.push(arm);
    elbow.sub(shoulder); glove.sub(shoulder);
    rod(arm,suit,.128,V(0,0,0),elbow);
    rod(arm,suit,.109,elbow,glove);
    oval(arm,ink,...glove.toArray(),.135,.13,.135);
    rod(p,gold,.04,V(s*.2,.87,.195),V(s*.19,1.5,.14));
  }
  return p;
}

function delta(g) {
  for (const s of [-1,1]) {
    const at=(x,t)=>{
      const u=x/5.25;
      return [s*x,2.96-.64*u*u+.25*Math.sin(t*Math.PI)-.28*t,
        -2.34+u*3.31+(3.19-2.5*u)*t];
    };
    foil(g,[0,.9,1.12,2.92,3.54,3.82,4.47,5.25],12,
      [red,cream,gold,cream,red,cream,red],at);
    const end=V(...at(5.25,0)), grip=V(s*.85,1.09,-.46);
    rod(g,red,.052,V(...at(0,0)),end);
    rod(g,ink,.034,V(0,2.87,-.37),grip);
    rod(g,metal,.014,grip,V(...at(3.87,.14)));
    rod(g,ink,.023,V(0,2.85,-.37),V(.13*s,1.4,.16));
    rod(g,metal,.014,V(0,3.94,-.3),end);
    for(let i=1;i<=5;i++) rod(g,'#b06332',.013,V(...at(i,.64)),V(...at(i,1)));
  }
  rod(g,ink,.032,V(0,2.78,-.3),V(0,3.94,-.3));
  rod(g,ink,.044,V(-.85,1.09,-.46),V(.85,1.09,-.46));
  rod(g,metal,.04,V(0,2.96,-2.32),V(0,2.63,1.13));
}

function rockets(g,data) {
  data.flames=[];
  for(const s of [-1,1]) {
    const x=.245*s, z=.34;
    oval(g,cream,x,1.2,z,.21,.57,.21);
    rod(g,'#4074a0',.215,V(x,.91,z),V(x,1.36,z));
    rod(g,gold,.22,V(x,1.17,z),V(x,1.27,z));
    rod(g,ink,.115,V(x,.53,z),V(x,.88,z),.21);
    const flame=new T.Group();
    flame.position.set(x,.54,z);
    g.add(flame);
    for(const [r,l,color] of [[.18,1.48,'#ff6811'],[.12,1.03,'#ffef67'],[.065,.64,'#ffffff']]) {
      const fire=rod(flame,color,r,V(0,-l,0),V(0,0,0),.005);
      fire.castShadow=false;
      Object.assign(fire.material,{transparent:true,opacity:.78,depthWrite:false,blending:T.AdditiveBlending});
    }
    data.flames.push(flame);
  }
}

function parachute(root) {
  const canopy=new T.Group();
  for(let i=-4;i<=4;i++) {
    const a=i*.127;
    const cell=oval(canopy,[gold,red,cream,red,'#274db7'][Math.abs(i)],Math.sin(a)*8,Math.cos(a)*8.3,0,.615,.49,1.76);
    cell.rotation.z=-a;
  }
  for(const s of [-1,1]) for(const k of [.5,2.5,4.3]) for(const z of [-.93,.93])
    rod(canopy,ink,.014,V(s*.29,1.42,0),V(s*k,Math.sqrt(8.25**2-k*k),z));
  root.add(canopy);
  canopy.visible=false;
  root.userData.canopy=canopy;
}

export function makeCraftModel(kind) {
  const root=new T.Group(), g=new T.Group();
  root.add(g);
  if(kind==='plane') gull(g,root.userData);
  else {
    const person = pilot(g,kind);
    if (kind === 'skydiver') {
      root.userData.arms = person.userData.arms;
      root.userData.jumper = g;
    }
    if(kind==='glider') delta(g);
    else if(kind==='jetpack') rockets(g,root.userData);
    else parachute(root);
  }
  return root;
}

export function makeJumpPlane() {
  const m = makeCraftModel('plane');
  m.scale.setScalar(1.8);
  return m;
}
