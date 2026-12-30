// Lincoln bust generator -> bust.sculta (Sculta-Pipe)
import fs from 'fs';
// ---- helpers
function hermite(tab, z) {
  const n = tab.length;
  if (z <= tab[0][0]) return tab[0][1];
  if (z >= tab[n-1][0]) return tab[n-1][1];
  let i = 0; while (z > tab[i+1][0]) i++;
  const [z0,v0]=tab[i],[z1,v1]=tab[i+1];
  const h=z1-z0, t=(z-z0)/h;
  const sl=(k)=>{ if(k<=0) return (tab[1][1]-tab[0][1])/(tab[1][0]-tab[0][0]);
    if(k>=n-1) return (tab[n-1][1]-tab[n-2][1])/(tab[n-1][0]-tab[n-2][0]);
    // monotone-ish: harmonic mean
    const a=(tab[k][1]-tab[k-1][1])/(tab[k][0]-tab[k-1][0]), b=(tab[k+1][1]-tab[k][1])/(tab[k+1][0]-tab[k][0]);
    return a*b<=0?0:2*a*b/(a+b); };
  const m0=sl(i)*h, m1=sl(i+1)*h;
  const t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*v0+(t3-2*t2+t)*m0+(-2*t3+3*t2)*v1+(t3-t2)*m1;
}
const W=[[20,15.0],[28,14.6],[33,13.2],[36,10.6],[38.5,7.6],[40.5,5.8],[42,5.3],[45,5.1],[47,5.3],[48.5,5.3],[50,5.4],[52,5.8],[54,6.3],[56.5,6.8],[60,6.9],[63,6.8],[66,6.8],[68,6.2],[69.8,4.8],[71.2,2.5],[72,0]];
const DF=[[20,9.8],[30,9.0],[35,8.2],[38,7.0],[40.5,5.8],[44,5.3],[46.2,5.3],[47.1,8.0],[48.5,9.0],[50,8.8],[53,8.6],[56,8.2],[59,8.5],[62,8.8],[65,8.5],[67.5,7.8],[69.8,6.0],[71.2,3.0],[72,0]];
const DB=[[20,8.4],[32,7.6],[38,6.6],[44,6.6],[48,6.9],[52,8.4],[56,9.9],[60,10.8],[65,10.8],[68,9.3],[70,6.0],[71.4,2.8],[72,0]];
const CY=[[20,1.5],[40,0.8],[46,0],[50,-0.9],[72.8,-1.4]];
const NEXP=[[20,3.0],[30,2.6],[38,2.0],[47,2.0],[56,2.2],[72.8,2.0]];

// features
const F=[];
const g=(c,s,A,p=2)=>F.push({t:'g',c,s:s.map(v=>Math.max(v,0.34)),A,p:Math.min(p,2.4)});
const cap=(a,b,s,A,p=2)=>F.push({t:'c',a,b,s:Math.max(s,0.34),A,p:Math.min(p,2.4)});
let GID=0; const poly=(pts,s,A,p=2)=>{GID++;for(let i=0;i<pts.length-1;i++){cap(pts[i],pts[i+1],s,A,p);F[F.length-1].gid=GID;}};
const sym=(fn)=>{fn(1);fn(-1);};
const Y=-8.5; // front features ignore y
sym(sg=>{
  // sg=+1 subject's left (viewer's right): eye a touch higher. sg=-1 subject's right: lower, droopier, mole side.
  const dz = sg<0 ? -0.4 : 0.0;
  const lz = sg<0 ? 0.25 : 0;      // extra lid droop
  const X=(x)=>sg*x;
  // brow ridge arc (heavy), lateral end sweeps down
  poly([[X(1.2),Y,60.1+dz],[X(2.3),Y,60.7+dz],[X(3.6),Y,60.9+dz],[X(4.9),Y,60.4+dz],[X(6.0),Y,59.5+dz]],0.62,0.6);
  g([X(3.4),Y,60.4+dz],[2.4,1,0.8],0.3);
  // deep socket under the brow
  g([X(3.2),Y,59.0+dz],[2.2,1,1.15],-0.9);
  g([X(4.8),Y,58.0+dz],[1.6,1,1.4],-0.6);
  // eyeball
  g([X(3.2),Y,58.4+dz],[1.5,1,0.9],0.6);
  // eyelids
  //poly([[X(1.9),Y,58.3+dz],[X(2.6),Y,59.0+dz-lz],[X(3.5),Y,59.3+dz-lz],[X(4.4),Y,58.9+dz-lz*0.5],[X(4.9),Y,58.3+dz]],0.42,0.4);
  //poly([[X(1.9),Y,58.3+dz],[X(2.6),Y,57.8+dz],[X(3.6),Y,57.6+dz],[X(4.5),Y,57.9+dz],[X(4.9),Y,58.3+dz]],0.4,0.3);
  poly([[X(1.9),Y,58.3+dz],[X(3.4),Y,58.5+dz-lz*0.3],[X(4.9),Y,58.3+dz]],0.34,-0.3);  // lid slit
  poly([[X(2.0),Y,59.9+dz],[X(3.5),Y,60.2+dz],[X(4.8),Y,59.7+dz]],0.22,-0.35); // supratarsal crease
  // eye bag and cheek crease
  poly([[X(2.3),Y,57.0+dz],[X(3.5),Y,56.8+dz],[X(4.7),Y,57.1+dz]],0.28,-0.4);
  g([X(3.4),Y,57.3+dz],[1.6,1,0.45],0.35);
  // crow's feet
  cap([X(5.3),Y,58.9+dz],[X(6.7),Y,59.6+dz],0.2,-0.35);
  cap([X(5.3),Y,58.4+dz],[X(6.8),Y,58.4+dz],0.2,-0.4);
  cap([X(5.3),Y,57.9+dz],[X(6.7),Y,57.1+dz],0.2,-0.35);
  // cheekbone, hollow cheek, temple
  g([X(5.7),Y,56.3],[1.9,1,1.5],0.8);
  g([X(4.9),Y,52.8],[1.5,1,2.4],-1.1);
  g([X(6.5),Y,62.2],[1.4,1,2.0],-0.6);
  // nasolabial fold
  cap([X(1.9),Y,54.0],[X(3.0),Y,52.0],0.42,-0.75);
  cap([X(3.0),Y,52.0],[X(3.8),Y,50.0-lz*0.8],0.36,-0.85);
  // mouth corners
  g([X(3.7),Y,50.5-lz],[0.5,1,0.5],-0.3);
  // chin dimple side + jowl
  g([X(3.6),Y,49.0],[1.0,1,1.0],-0.35);
  // nostrils & wing of nose
  g([X(1.45),Y,53.1],[0.95,1,0.9],1.2);
  g([X(0.95),Y,52.2],[0.45,1,0.35],-1.1);
  cap([X(1.9),Y,54.0],[X(1.5),Y,52.8],0.3,-0.4);
  // ear: helix rim, concha, lobe
  g([X(7.5),1.0,55.6],[1.0,2.2,3.0],2.6);
  poly([[X(7.6),-0.6,57.6],[X(7.9),1.2,58.2],[X(8.0),2.8,57.0],[X(7.9),3.2,55.0],[X(7.7),2.4,53.4]],0.5,0.9);
  g([X(8.3),1.0,55.6],[0.8,1.2,1.5],-1.0);
  g([X(7.6),1.2,52.5],[1.0,1.3,1.0],0.6);
  g([X(7.5),-1.6,55.6],[0.7,0.8,1.8],0.5);
  // beard curtain along the jaw
  cap([X(6.0),-3.0,56.0],[X(6.0),-0.8,51.0],1.0,0.5);
  cap([X(6.0),-1.0,51.6],[X(5.2),-5.8,48.6],1.0,0.6);
  cap([X(5.2),-5.8,48.6],[X(2.4),-9.0,47.5],1.0,0.7);
  // neck
  cap([X(3.4),-1.5,45.0],[X(1.3),-4.6,38.5],0.9,0.3);
  g([X(1.9),-6.6,42.0],[1.2,1.8,2.0],0.5);
  // bow tie wings
  g([X(3.0),-6.4,38.2],[2.0,1.4,1.1],1.3);
  // lapels (soft ridges)
  cap([X(3.8),-6.2,40.5],[X(8.6),-9.0,26.0],0.8,0.9);
  cap([X(8.6),-9.0,26.0],[X(10.6),-9.6,20.0],0.8,0.8);
  cap([X(4.6),-6.8,36.0],[X(8.0),-9.0,23.0],1.7,-0.4);
});
// nose
cap([0,Y,59.6],[0,Y,54.6],0.8,0.45);
cap([0,Y,58.4],[0,Y,54.2],0.95,0.85);
g([0,Y,53.8],[1.25,1,0.95],1.4);
g([0,Y,53.0],[1.0,1,0.7],0.6);
g([0,Y,52.6],[0.7,1,0.55],0.7);
g([0,Y,59.2],[0.8,1,1.0],-0.3);
// brow center, furrows
g([0,Y,60.3],[1.0,1,0.7],0.35);
cap([-0.6,Y,61.0],[-0.75,Y,59.5],0.17,-0.5);
cap([0.6,Y,61.0],[0.75,Y,59.5],0.17,-0.5);
// forehead lines
[[62.0,-0.2],[63.0,-0.2],[64.0,-0.15]].forEach(([z,A])=>{
  poly([[-4.8,Y,z-0.35],[-2.5,Y,z+0.1],[0,Y,z],[2.5,Y,z-0.1],[4.8,Y,z+0.35]],0.2,A);
});
g([0,Y,63.0],[3.2,1,1.6],0.15);
// mouth
poly([[-3.7,Y,50.4],[-1.9,Y,51.0],[0,Y,50.85],[1.8,Y,51.0],[3.6,Y,51.4]],0.38,-1.0,2);
g([0,Y,52.0],[1.7,1,0.55],0.6);
g([0,Y,52.8],[0.35,1,0.6],-0.35);
g([0,Y,49.8],[1.8,1,0.6],0.8);
cap([-2.3,Y,48.6],[2.3,Y,48.6],0.3,-0.5);
g([0,Y,47.9],[2.4,1,1.2],0.9);
g([0,Y,47.1],[1.3,1,0.5],0.5);
g([-4.6,Y,53.4],[0.3,1,0.3],0.55); // mole on his right cheek
// neck
g([0,-6.0,44.2],[0.9,1.2,1.2],0.35);
F.push({t:'band',z:43.2,s:1.3,A:0.55,p:4});
g([0,-7.4,38.2],[0.9,1.3,0.9],1.4);
g([0,-8.0,29.0],[2.4,3,6],-0.3);
// hair: handled in field function
const hairTufts=[];
for(let i=0;i<26;i++){ // wild tufts
  const ph=(i*137.5)%360*Math.PI/180;
  const zz=64+((i*53)%9)-1.5;
  hairTufts.push([ph,zz]);
}
function hairLine(phi){ // z where hair starts, as function of angle phi (0 front)
  const a=Math.abs(phi); // 0..pi
  // front: 64.2; temples: 62; behind ears: 55; nape 50
  const t=[[0,64.0],[0.5,64.6],[1.0,63.4],[1.35,60.2],[1.6,56.7],[2.0,56.2],[2.6,52.5],[3.15,50.0]];
  return hermite(t,a);
}
const sm=(x)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
function field(zr,phi,P0){
  const z=zeffF(zr); const P=[P0[0],P0[1],z]; // displacement along normal
  let d=0, dh=0; const gm={};
  const fh=1-0.7*sm((1.1-Math.abs(phi))/0.8);
  for(const f of F){
    if(f.t==='g'){
      const fr=f.c[1]<-4; const mk=fr?sm((Math.cos(phi)-0.05)/0.45):1;
      const dx=(P[0]-f.c[0])/f.s[0],dy=fr?0:(P[1]-f.c[1])/f.s[1],dz=(P[2]-f.c[2])/f.s[2];
      d+=mk*f.A*Math.exp(-Math.pow(dx*dx+dy*dy+dz*dz,(f.p||2)/2));
    } else if(f.t==='c'){
      const a=f.a,b=f.b; const fr=a[1]<-4&&b[1]<-4; const mk=fr?sm((Math.cos(phi)-0.05)/0.45):1;
      const ab=[b[0]-a[0],fr?0:b[1]-a[1],b[2]-a[2]];
      const l2=ab[0]*ab[0]+ab[1]*ab[1]+ab[2]*ab[2];
      const pyy=fr?a[1]:P[1];
      let t=((P[0]-a[0])*ab[0]+(pyy-a[1])*ab[1]+(P[2]-a[2])*ab[2])/l2; t=Math.max(0,Math.min(1,t));
      const q=[a[0]+ab[0]*t-P[0],fr?0:(a[1]+ab[1]*t-P[1])*0.5,a[2]+ab[2]*t-P[2]];
      const r2=(q[0]*q[0]+q[1]*q[1]+q[2]*q[2])/(f.s*f.s);
      const v=mk*f.A*Math.exp(-Math.pow(r2,(f.p||2)/2));
      if(f.gid){ if(Math.abs(v)>Math.abs(gm[f.gid]||0)) gm[f.gid]=v; } else if(f.hair) dh+=v; else d+=v;
    } else if(f.t==='band'){
      const fr=(1+Math.cos(phi))/2*0.6+0.4;
      d+=f.A*Math.exp(-Math.pow(((z-f.z)/f.s),f.p))*fr;
    }
  }
  for(const k in gm) d+=gm[k];
  d+=dh*fh;
  // hair
  const hl=hairLine(phi);
  const top=sm((z-hl)/3.2);
  if(top>0){
    let h=0.9;
    const px=P[0]-1.6;
    h+= -0.45*Math.exp(-Math.pow(px/0.25,2))*Math.exp(-Math.pow((P[1]+8)/3,2))*sm((P[2]-62)/1.5);
    d+=h*top*(0.55+0.45*fh);
  }
  for(const [ph,zz] of hairTufts){
    let dp=Math.abs(phi-ph); dp=Math.min(dp,2*Math.PI-dp);
    // tufts keyed to angle; but phi wraps with sign: map ph to (-pi,pi]
    d+=0.0;
  }
  return d;
}
// big shaggy locks (explicit)
g([2.2,-7.6,66.0],[1.6,2.0,1.2],0.3); g([-1.8,-7.8,66.4],[1.9,2.0,1.1],0.3);
g([4.8,-5.5,66.5],[1.8,2.4,1.3],0.4); g([-5.0,-4.8,66.0],[1.8,2.4,1.3],0.4);
g([0,3,70.5],[3.5,3.5,1.4],0.8); g([-4,3,69],[2.2,3,1.4],0.6); g([4.5,2,69.5],[2.2,3,1.4],0.6);
g([7.3,2,61],[1.0,2.5,2.2],0.9); g([-7.4,3,60.5],[1.0,2.5,2.2],0.9);
g([4,9,60],[3,2,2],0.6); g([-3,9.5,62],[3,2,2],0.7); g([0,9,55],[3,2,2.2],0.5);


const KS=1.1;
const zeffF=(z)=> z>=62?62+(z-62)*1.15:z>=56?z:(z>=44?56-(56-z)/KS:z+12-12/KS);
function surf(zr,phi){
  const z=zeffF(zr);
  const a=1.03*hermite(W,z),bf=hermite(DF,z),bb=hermite(DB,z),n=hermite(NEXP,z),cy=hermite(CY,z);
  const sn=Math.sin(phi),c=Math.cos(phi),b=c>=0?bf:bb;
  let r=a<0.02?0:Math.pow(Math.pow(Math.abs(sn)/a,n)+Math.pow(Math.abs(c)/b,n),-1/n);
  return [r*sn,cy-r*c,zr];
}
let seed=7; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
for(let i=0;i<230;i++){
  const phi=(rnd()*2-1)*Math.PI;
  const hl=hairLine(phi);
  const z=hl+0.5+rnd()*(69.7-hl-0.5);
  // flow: downhill from crown, swept toward his right (-x) at front, back at the rear
  const dz=-(1.8+rnd()*3.2);
  const sweep=(phi>-1.2&&phi<1.2)?-0.35:0; // front hair sweeps to subject's right
  const phi2=phi+sweep*(0.5+rnd())+ (rnd()-0.5)*0.25;
  const A=0.25+rnd()*0.28, sg=0.5+rnd()*0.35;
  const p0=surf(z,phi), p1=surf(Math.max(hl-0.3,z+dz),phi2); p0[2]=zeffF(p0[2]); p1[2]=zeffF(p1[2]);
  cap(p0,p1,sg,A*(rnd()<0.2?-0.5:1)); F[F.length-1].hair=true;
}
// ---- build lofts
const NP=140;
const zs=[];
for(let z=20;z<=33.5;z+=0.5) zs.push(z);
for(let z=34;z<=45;z+=0.5) zs.push(+z.toFixed(3));
for(let z=45.3;z<=48.0;z+=0.15) zs.push(+z.toFixed(3));
for(let z=48.2;z<=69.5;z+=0.2) zs.push(+z.toFixed(3));
for(let z=69.7;z<=70.6;z+=0.075) zs.push(+z.toFixed(3));
zs.push(70.69);
const f3=(v)=>(+v.toFixed(3)).toString();
const ZOFF=20;
let slices=[];
for(const z of zs){
  const a=1.03*hermite(W,z),bf=hermite(DF,z),bb=hermite(DB,z),n=hermite(NEXP,z),cy=hermite(CY,z);
  const pts=[];
  for(let i=0;i<NP;i++){
    const phi=-Math.PI+ (i+0.5)*2*Math.PI/NP; // start at back? keep ccw
    const P=surf(z,phi);
    const e=0.02, ep=0.01;
    const Pz=surf(z+e,phi), Pp=surf(z,phi+ep);
    let t1=[Pp[0]-P[0],Pp[1]-P[1],Pp[2]-P[2]], t2=[Pz[0]-P[0],Pz[1]-P[1],Pz[2]-P[2]];
    let nv=[t1[1]*t2[2]-t1[2]*t2[1], t1[2]*t2[0]-t1[0]*t2[2], t1[0]*t2[1]-t1[1]*t2[0]];
    let nl=Math.hypot(...nv);
    const cyy=hermite(CY,z);
    const out=[P[0],P[1]-cyy,P[2]-60];
    if(nl<1e-7){nv=[0,0,1];nl=1;}
    nv=nv.map(v=>v/nl);
    const d=field(z,phi,P);
    pts.push([P[0]+nv[0]*d,P[1]+nv[1]*d,P[2]+nv[2]*d]);
  }
  slices.push([z,pts]);
}
// signed area check orientation
const loft='bust = sheet([\n'+slices.map(([z,p])=>`[${p.map(q=>`(${f3(q[0])},${f3(q[1])},${f3(q[2])})`).join(',')}]`).join(',\n')+'\n], t=0.1, closed=true) | smooth(angle=50)\n';
fs.writeFileSync('_dbg.sculta', loft.replace(/^bust = sheet\(\[\n/,'bust = sheet([\n').split('\n').filter((l,i)=>true).join('\n'));
{ const hs=slices.filter(([z])=>z>=43.9);
  fs.writeFileSync('_dbg.sculta','bust = sheet([\n'+hs.map(([z,p])=>`[${p.map(q=>`(${f3(q[0])},${f3(q[1])},${f3(q[2])})`).join(',')}]`).join(',\n')+'\n], t=0.1, closed=true) | smooth(angle=50)\n'); }
// base/plinth
const base=`
_p1 = box(46,32,6) | align(z,min,-14) | bevel(all,0.7,2)
_p2 = box(40,27,8) | align(z,min,-8) | bevel(all,0.5,2)
_p3 = box(36,24,2.2) | align(z,min,-2.2) | bevel(all,0.5)
base = _p1 | add(_p2) | add(_p3) | move(0,0,20) | smooth(angle=40)
`;
const sig=`signature = text3d("Claude Sonnet 5.5", height=2.6, depth=0.5) | rot(90,0,180) | move(0,15.95,9) | smooth(angle=30)\n`;
const lastp=slices[slices.length-1][1];
const ax=lastp.reduce((a,p)=>a+p[0],0)/lastp.length, ay=lastp.reduce((a,p)=>a+p[1],0)/lastp.length, az=lastp.reduce((a,p)=>a+p[2],0)/lastp.length;
const capL=`crown = sphere(1.4) | scale(1,1,0.5) | move(${f3(ax)},${f3(ay)},${f3(az-0.35)}) | smooth(angle=50)\n`;
fs.writeFileSync('bust.sculta', loft+(process.env.NOCAP?'':capL)+base+sig);
console.log('slices',slices.length);
