// Abraham Lincoln: this script works out the numbers of the bust and writes them down as Sculta source.
//
//   node make.mjs                                       writes bust.sculta beside this file (about ten seconds)
//   sculta eval --scene --out bust.glb bust.sculta      makes the bust
//
// Millimetres throughout. x = his left, f = forward (Sculta's -Y), z = up; the origin lies midway between the pupils.
//
// How it goes:
//   1  the bare head is described as a distance field: skull, cheekbones, jaw, nose, lips, lids, a little lopsided as he was
//   2  what life did to it is painted on a map of its skin: folds, pouches, furrows, the mole
//   3  the face is taken off that form as a relief on a grid whose lines run along the lids, the lips and the folds,
//      so that every crease follows an edge of the stone
//   4  hair, beard and brows are caps whose grid lines are the strands themselves, combed along guides
//   5  eyes, ears, the skull and neck beneath the hair, and the clothes
// Every piece is laid down as a flat slab, which Sculta cuts, raises and rolls back into place.
// No randomness: the same bust comes out every time.
import fs from 'node:fs';import os from 'node:os';import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';

// ====================================================================================================
// 1. THE BARE HEAD
// The bare head as a signed distance field. x = his left, f = forward, z = up, millimetres;
// origin midway between the pupils, at the depth of the ear canal.
const HEAD=(()=>{const smin=(a,b,k)=>{const h=k-Math.abs(a-b);return h<=0?(a<b?a:b):(a<b?a:b)-h*h/(4*k);};
const smax=(a,b,k)=>-smin(-a,-b,k);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const sstep=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const hyp=Math.hypot;
const ell=(x,y,z,a,b,c)=>{const k0=hyp(x/a,y/b,z/c),k1=hyp(x/(a*a),y/(b*b),z/(c*c));return k0<1e-6?-Math.min(a,b,c):k0*(k0-1)/k1;};
// round cone between two spheres
function rcone(px,py,pz,ax,ay,az,ra,bx,by,bz,rb){
  const dx=bx-ax,dy=by-ay,dz=bz-az,ux=px-ax,uy=py-ay,uz=pz-az;const L2=dx*dx+dy*dy+dz*dz,rr=ra-rb,a2=L2-rr*rr,il2=1/L2;
  const y=ux*dx+uy*dy+uz*dz,zz=y-L2;const vx=ux*L2-dx*y,vy=uy*L2-dy*y,vz=uz*L2-dz*y;const x2=vx*vx+vy*vy+vz*vz,y2=y*y*L2,z2=zz*zz*L2;const k=Math.sign(rr)*rr*rr*x2;
  if(Math.sign(zz)*a2*z2>k)return Math.sqrt(x2+z2)*il2-rb;if(Math.sign(y)*a2*y2<k)return Math.sqrt(x2+y2)*il2-ra;return (Math.sqrt(x2*a2*il2)+y*rr)*il2-ra;}
// cubic Hermite through (t,v) knots, tangents by finite differences
function spline(ts,vs){const n=ts.length,m=new Float64Array(n);for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);m[i]=(vs[b]-vs[a])/(ts[b]-ts[a]);}
  return t=>{if(t<=ts[0])return vs[0]+(t-ts[0])*0;if(t>=ts[n-1])return vs[n-1];let i=0;while(t>ts[i+1])i++;const h=ts[i+1]-ts[i],u=(t-ts[i])/h,u2=u*u,u3=u2*u;return (2*u3-3*u2+1)*vs[i]+(u3-2*u2+u)*h*m[i]+(-2*u3+3*u2)*vs[i+1]+(u3-u2)*h*m[i+1];};}
// ---- cross-sections of the face block: [z, [(x,f) from the front midline round to the back]]
const FC=10; // axis of the cross-sections
const SEC=[
 [ 62,[[0,88],[15,87],[30,83],[42,76],[52,65],[60,50],[67,32],[72,12],[74,-12],[72,-36],[62,-60],[44,-79],[21,-88],[0,-90]]],
 [ 45,[[0,94],[15,93],[30,89.2],[42,82],[51,72],[59,57],[66,38],[72,15],[74.5,-10],[72.5,-35],[63.5,-60],[45.5,-80],[22,-90],[0,-92]]],
 [ 30,[[0,97],[15,96],[30,91.8],[41.5,84],[50,73],[57,59],[64,40],[70.5,15],[73.5,-10],[71.5,-35],[62.5,-61],[45,-81],[22,-91],[0,-93]]],
 [ 18,[[0,99],[12,98.5],[25,95.5],[38,89],[47.5,79],[54,65.5],[60,46],[67,20],[71.5,-8],[69.5,-34],[60.5,-60],[43,-79],[21,-89],[0,-91]]],
 [  5,[[0,94],[10,92.5],[25,90.5],[38,86],[48.5,77],[55,63.5],[61,45],[67,20],[70,-8],[67.5,-34],[57.5,-59],[40,-77],[20,-86],[0,-88]]],
 [ -8,[[0,93],[12,91.5],[25,89],[38,85.5],[50,77],[58,63],[65,44],[69,22],[69.5,-8],[65.5,-34],[54.5,-57],[38,-73],[19,-81],[0,-83]]],
 [-20,[[0,92.5],[12,91.5],[25,89],[38,85],[51,76.5],[60,62],[67,43],[69.5,22],[68.5,-8],[62.5,-34],[50.5,-54],[35,-68],[17,-75],[0,-77]]],
 [-32,[[0,93],[12,92],[25,88.5],[37,82.5],[48.5,72],[57.5,56.5],[64.5,39],[67.5,20],[65.5,-8],[58.5,-33],[46.5,-51],[32,-62],[16,-68],[0,-70]]],
 [-45,[[0,95],[12,94],[25,89],[35.5,80.5],[45,67],[52.5,50],[59.5,34],[64,17],[63.5,-8],[56.5,-32],[44,-48],[30,-57],[15,-62],[0,-64]]],
 [-58,[[0,97.5],[12,96.3],[25,89.8],[34.5,79.5],[42,65.5],[48.5,48.5],[55.5,32],[60.5,16],[61,-6],[54.5,-30],[43,-45],[30,-54],[15,-59],[0,-61]]],
 [-70,[[0,99.2],[12,97.8],[24,91.5],[33.5,80],[41,64.5],[47,47.5],[53,31],[58,15],[58.5,-5],[53,-28],[42,-43],[29,-52],[15,-57],[0,-59]]],
 [-82,[[0,98.8],[12,97.2],[24,91],[33.5,79],[41,63.5],[46.5,47],[51.5,31],[55.5,15],[56,-5],[51,-26],[41,-41],[28,-50],[15,-55],[0,-57]]],
 [-95,[[0,95.5],[12,94.5],[24,88.5],[33.5,77],[40.5,62],[45.5,46],[49.5,31],[52,15],[52,-5],[48,-24],[39,-38],[27,-47],[14,-52],[0,-54]]],
 [-108,[[0,98.5],[12,97],[23,90],[31.5,77],[38,61.5],[42.5,46],[46,31],[48,15],[48,-4],[44,-22],[36,-35],[25,-43],[13,-48],[0,-50]]],
 [-118,[[0,97],[11,95.3],[21,88],[28.5,75],[34.5,60],[39,45],[42,30],[44,15],[44,-3],[40,-19],[33,-31],[23,-39],[12,-44],[0,-46]]],
 [-130,[[0,93],[10,91],[18,83.5],[25,71],[31,57],[35,43],[38,29],[40,15],[40,-3],[36,-17],[30,-28],[21,-36],[11,-41],[0,-43]]],
].reverse();
const NA=721,NZ=769,Z0=-130,Z1=62;const RT=new Float32Array(NA*NZ),GT=new Float32Array(NA*NZ);
{const secR=SEC.map(([z,p])=>{const t=p.map(([x,f])=>Math.atan2(x,f-FC)),r=p.map(([x,f])=>hyp(x,f-FC));return [z,spline(t,r)];});const zs=secR.map(s=>s[0]);
 for(let a=0;a<NA;a++){const th=Math.PI*a/(NA-1);const sp=spline(zs,secR.map(s=>s[1](th)));for(let j=0;j<NZ;j++)RT[j*NA+a]=sp(Z0+(Z1-Z0)*j/(NZ-1));}
 const dz=(Z1-Z0)/(NZ-1),da=Math.PI/(NA-1);for(let j=0;j<NZ;j++)for(let a=0;a<NA;a++){const R=RT[j*NA+a];const ra=(RT[j*NA+Math.min(NA-1,a+1)]-RT[j*NA+Math.max(0,a-1)])/(da*(a===0||a===NA-1?1:2))/R*(a===0||a===NA-1?0:1);const rz=(RT[Math.min(NZ-1,j+1)*NA+a]-RT[Math.max(0,j-1)*NA+a])/(dz*2);GT[j*NA+a]=1/Math.sqrt(1+ra*ra+rz*rz);}}
function block(x,f,z){const rf=f-FC,rho=hyp(x,rf);const a=Math.atan2(Math.abs(x),rf)/Math.PI*(NA-1);const zz=clamp((z-Z0)/(Z1-Z0)*(NZ-1),0,NZ-1.001);const i=Math.min(NA-2,a|0),j=zz|0,u=a-i,v=zz-j;const k=j*NA+i;
  const R=(RT[k]*(1-u)+RT[k+1]*u)*(1-v)+(RT[k+NA]*(1-u)+RT[k+NA+1]*u)*v;const g=(GT[k]*(1-u)+GT[k+1]*u)*(1-v)+(GT[k+NA]*(1-u)+GT[k+NA+1]*u)*v;let d=(rho-R)*g+5*sstep(26,58,z);if(z>40)d=smax(d,(z-56)*0.9,16);return d;}
function cranium(x,f,z){const up=z>28?z-28:0;const fs=f+0.10*up+0.0006*up*up;const b=fs>0?95:93,c=z>28?85:75,a=75.5-0.045*clamp(fs,-60,90);const X=Math.abs(x)/a,Y=Math.abs(fs)/b,W=Math.abs(z-28)/c;
  const q=Math.pow(Math.pow(X,2.16)+Math.pow(Y,2.16),2/2.16);const F=Math.pow(Math.pow(q,1.05)+Math.pow(W,2.1),1/2.1);if(F<1e-4)return -70;return hyp(x,fs,z-28)*(1-1/F)*0.95;}
const EYE={x:32,f:72.2,z:0,R:12.6};
// asymmetry of the living face: his left side is a little smaller, its eye and brow ride higher
function warp(x,f,z){const face=sstep(20,70,f);const L=sstep(-12,12,x);
  const xs=x*(1+0.035*L*face)-0.6*face*sstep(-20,-90,z)*1;const zs=z-face*(1.3*L*sstep(-30,0,z)*(1-sstep(30,60,z)))+face*0.9*sstep(-55,-80,z)*(x/30)*0.8;return [xs,f+0.8*L*face,zs];}
// soft thumb pressure: [x,f,z, sx,sf,sz, amount, tilt in the front plane (rad)], both sides
const THUMB=[
 [54,66,-19, 15,17,8.5, 3.4, 0.15],[68,36,-13, 9,24,6.5, 2.6,0],      // cheekbone and its arch
 [36,82,-27, 12,12,8, 1.2,0.2],                                        // flesh under the eye
 [48,70,-52, 13,22,15, -4.6,0.1],[56,48,-60, 10,18,16, -2.2,0],       // hollow cheeks
 [60,58,20, 9,16,15, -3.6,0],                                          // temples
 [15,96,21, 11,10,6.5, 2.0,0.12],[33,90,22, 13,12,6, 2.2,0],[50,74,15, 7,10,8, 2.4,-0.6], // brow
 [0,98,19, 6,8,6, 0.6,0],[20,92,46, 16,14,12, 1.2,0],                  // glabella, frontal bosses
 [0,92,33, 26,12,5, -1.0,0],
 [0,99,-111, 15,12,9, 2.4,0],[0,96,-97, 17,10,5, -2.2,0],              // chin and the furrow above it
 [52,34,-90, 9,14,10, 1.6,0],                                          // corner of the jaw
];
const TH=THUMB.map(t=>[...t.slice(0,7),Math.cos(t[7]),Math.sin(t[7])]);
const g1=(x,s)=>Math.exp(-(x/s)*(x/s));
const mouthZ=x=>{const X=Math.abs(x);return -77.2+.014*x+.55*g1(X-9,5)-.3*g1(X,4)-.0022*Math.pow(Math.max(0,X-14),2);};
const mouthF=x=>{const X=Math.abs(x)*1.0;return 100.6-.0135*X*X-.000006*X*X*X*X;};
// how far the two lips reach above and below the line between them, at x
const LIPX=1.15;const lipA=q=>q<1?Math.pow(1-Math.pow(q,2.4),.8):0,lipB=q=>q<1?Math.pow(1-Math.pow(q,1.9),1.02):0;   // upper lip, lower lip
const lipBorder=x0=>{const X=Math.abs(x0*LIPX);return [1.4+4.6*lipA(X/31.5)+.8*g1(X-6.4,3.4)-.6*g1(X,2.6),2.4+7.6*lipB(X/31.5)];};
// the mouth as one continuous relief over the teeth: thin upper lip, heavy lower lip, tucked corners
function lips(x0,z){const x=x0*LIPX,X=Math.abs(x),q=X/31.5,m=mouthZ(x);const A=lipA(q),B=lipB(q),off=q<1?1:Math.exp(-(q-1)*9);const t=z-m;let h=0;
  const hu=1.4+4.6*A+.8*g1(X-6.4,3.4)-.6*g1(X,2.6),hl=2.4+7.6*B;
  if(t>=0){const u=t/hu;if(u<1.25)h+=5.4*A*Math.sqrt(u)*Math.pow(Math.max(0,1-u/1.25),1.0)*1.05;h+=(.27*A+.06)*off*g1(u-1.04,.34);h-=.9*g1(X,2.7)*g1(t-hu-6.5,5);h+=.55*g1(X-4.8,2.0)*g1(t-hu-5,5.5);}
  else{const u=-t/hl;if(u<1.35)h+=8.6*(.08*A+.92*B)*Math.sqrt(u)*Math.pow(Math.max(0,1-u/1.35),1.2);h-=1.8*(.05+.95*Math.pow(B,2.2))*off*g1(u-1.5,.6);}
  h-=(1.35*(q<1?1-q*q*q*q*.5:.5*Math.exp(-(q-1)*9)))*Math.exp(-Math.pow(Math.abs(t)/1.25,1.3));       // the line between the lips
  h-=2.0*g1(X-32,4.0)*g1(t+.4,3.6);h+=1.5*g1(X-38.5,4.2)*g1(t-1,8);                    // corner and the knot of muscle beside it
  return h;}
function unwarp(x,f,z){let p=[x,f,z];for(let i=0;i<30;i++){const w=warp(p[0],p[1],p[2]);p=[p[0]+(x-w[0]),p[1]+(f-w[1]),p[2]+(z-w[2])];}return p;}
function skin(x0,f0,z0){
  const w=warp(x0,f0,z0);const x=w[0],f=w[1],z=w[2],X=Math.abs(x);
  let d=smin(cranium(x,f,z),block(x,f,z),4);
  // lower border of the jaw climbs from the chin to the angle
  const zj=-126+ (f<78?(78-f)*0.36+(78-f)*(78-f)*0.0035:0);d=smax(d,(zj-z)*0.86,15);
  // neck
  {const t=clamp((-30-z)/170,0,1.4),cf=mix(-13,-34,t),a=mix(49,55,t),b=mix(50,58,t);const q=hyp(x/a,(f-cf)/b);const dn=(q-1)*Math.min(a,b)*0.98;const dn2=smax(dn,z+30,10);d=smin(d,dn2,16);}
  if(f<0)return d;
  if(d<40)for(const t of TH){const dx=X-t[0],df=(f-t[1])/t[4],dz=z-t[2];const u=(dx*t[7]+dz*t[8])/t[3],v=(-dx*t[8]+dz*t[7])/t[5];let q=u*u+v*v+df*df;if(q<9){let e=Math.exp(-q);if(t[0]>0&&t[0]<20){const u2=(-X-t[0])/t[3];e+=Math.exp(-(u2*u2+v*v+df*df));}d-=t[6]*e;}}
  if(f<30)return d;
  // eye sockets
  d=smax(d,-ell(X-31.5,f-102,z+1.0,20,19.5,13.2),11);
  // nose: long, straight, with a trace of a hump; broad blunt tip that hangs a little; wings that stand off from it
  let n=rcone(X,f,z,0,87.6,9,7.0,0,97.6,-11,7.9);n=smin(n,rcone(X,f,z,0,97.6,-11,7.9,0,107.6,-31,9.2),3);
  n=smin(n,ell(X,f-110.9,z+38.9,11.3,11.6,10.2),5);
  n=smin(n,ell(X-3.6,f-113.2,z+42.0,6.6,7.6,7.4),3);
  n=smin(n,rcone(X,f,z,5.5,82.5,-2,6.6,9.6,89.5,-31,8.4),10);
  {const c=Math.cos(.42),s=Math.sin(.42);for(const S of X<9?[1,-1]:[1]){const ax=X*S-11.9,af=f-100.0,az=z+42.6;n=smin(n,ell(ax*c+af*s,-ax*s+af*c,az+.13*af,5.2,12.2,7.7),3.6);}}
  n=smin(n,rcone(X,f,z,0,100.5,-49.6,3.4,0,114.6,-47.8,4.0),4);
  d=smin(d,n,mix(7,5,sstep(-22,-34,z)*sstep(9,13,X)));
  {const c=Math.cos(.40),s=Math.sin(.40);const ax=X-8.3,af=f-105.6,az=z+52.4;d=smax(d,-ell(ax*c+af*s,-ax*s+af*c,az,3.2,7.0,6.9),1.6);}
  if(z<-56&&z>-104&&X<44)d-=lips(x,z)+1.5*g1(X-17,10)*g1(z+64,7)*sstep(-58,-64,z);
  return d;
}
const EX0=17,EX1=45.8;
function margins(X){const t=clamp((X-EX0)/(EX1-EX0),0,1);const zc=mix(-2.4,-1.2,t);return [zc+Math.pow(Math.sin(Math.PI*Math.pow(t,.84)),.80)*4.6,zc-Math.pow(Math.sin(Math.PI*Math.pow(t,1.12)),.82)*3.5];}
function almond(X,z){const m=margins(X);return Math.max(z-m[0],m[1]-z,EX0-X,X-EX1);}
function lids(x0,f0,z0,d){const w=warp(x0,f0,z0);const x=w[0],f=w[1],z=w[2],X=Math.abs(x);if(f<60||X>64||X<6||Math.abs(z)>28)return d;
  const E=EYE;const ex=X-E.x+0.8,ef=f-E.f,ez=z-E.z;
  const lid=ell(ex,ef,ez,18.6,E.R+1.75,E.R+1.4);d=smin(d,lid,5.5);
  const o=almond(X,z)*0.85;const ball=ell(ex,ef+5.4*Math.exp(-((ex-.8)*(ex-.8)+(ez+.3)*(ez+.3))/15),ez,16.4,E.R-1.2,E.R-.8); // a pit just behind the eyeball, deeper behind the pupil
  d=smax(d,-Math.max(o,-ball),mix(1.05,.55,sstep(-3.4,-1.2,z)));return d;}
function beard(x,f,z){const X=Math.abs(x);if(z>-60||f<0)return 60;
  const d=ell(X>3?X-3:0,f-78.5,z+113,23.5,21.5,24.5);return smin(d,rcone(X,f,z,20,72,-109,15,43,42,-94,6),10);}
function base(x,f,z){return smin(lids(x,f,z,skin(x,f,z)),beard(x,f,z),5);}
return {EX0,EX1,EYE,base,clamp,lipBorder,margins,mix,mouthF,mouthZ,skin,spline,sstep,unwarp};})();

// ====================================================================================================
// 2. THE LINES OF THE FACE
// the lines of the face, seen from the front, as (x, z) in millimetres; x to his left. Where the two sides differ, R is his right.
const DRAWING=(()=>{const mirror=p=>p.map(q=>[-q[0],q[1]]);
const FOLD={R:[[18.2,-32],[22,-36.5],[27,-46],[32,-57],[35.3,-68],[36.5,-80],[35,-88]],L:[[18.5,-31.5],[22.5,-36],[27.5,-45],[32.5,-55],[36,-66],[37.6,-77],[36.5,-86]]};
const FURROW={R:[[47,-27],[50.5,-40],[50,-54],[46.5,-67],[42,-78]],L:[[47.5,-27],[50.5,-39],[49.5,-52],[46,-64],[42.5,-74]]};
const LIDFOLD=[[17,1],[22.5,6.3],[31.5,8.6],[41,6.6],[49.5,-.5]];
const UNDERLID=[[18,-5.5],[24,-9.6],[32,-11.4],[40,-9.4],[46.5,-4.6]];
const POUCH=[[14.5,-4],[18.5,-11.5],[25,-18],[34,-21.5],[43,-20],[50,-14]];
const WING=[[17.4,-34.6],[19.4,-38],[20.3,-42],[20,-46],[18.4,-50]];
const ALAR=[[19,-37],[17.4,-34.6],[15,-33.6],[13,-35],[11.8,-38],[11.4,-42]];
const BROW=[[12,10.6],[19,12.4],[29,13.7],[40,13.6],[48,11],[55,6.5]];
const WRINKLE=[[[-41,31],[-28,36.5],[-13,36],[0,33.5],[12,35.5],[27,38.5],[43,34.5]],[[-44,40.5],[-29,46.5],[-12,45.5],[3,43.5],[18,46],[34,47.5],[45,43]],[[-38,51],[-21,56.5],[-3,54.5],[16,56.5],[36,55]],[[-24,65],[-7,64.5],[10,66],[25,64.5]]];
const cut=(p,a,b)=>p.slice(a,b);
const LINES=[
 {k:'col',fade:.3,L:[mirror(cut(FOLD.R,1,6)),cut(FOLD.L,1,6)]},{k:'col',L:[mirror(FURROW.R),FURROW.L]},{k:'col',fade:.35,L:[mirror(WING),WING]},
 {k:'row',fade:.36,L:[mirror(LIDFOLD),LIDFOLD]},{k:'row',L:[mirror(UNDERLID),UNDERLID]},{k:'row',L:[mirror(cut(POUCH,1,6)),cut(POUCH,1,6)]},{k:'row',fade:.36,L:[mirror(BROW),BROW]},
 ...WRINKLE.map(w=>({k:'row',L:[w]})),
];
return {ALAR,FOLD,FURROW,LIDFOLD,LINES,POUCH,UNDERLID,WING,WRINKLE,mirror};})();

// ====================================================================================================
// 3. A MAP OF THE SKIN, AND THREADS TO WORK ON IT
// threads, displacement map around the head, stroke tools, relief tracing
const MAP=(()=>{const {clamp}=HEAD;
const C=[0,8,-12],MW=2400,MH=1200; // map centre, size
function lookup(H,x,f,z){const dx=x-C[0],df=f-C[1],dz=z-C[2];const r=Math.hypot(dx,df,dz);let u=(Math.atan2(dx,df)+Math.PI)/(2*Math.PI)*MW-0.5,v=Math.acos(clamp(dz/r,-1,1))/Math.PI*MH-0.5;
  if(u<0)u+=MW;v=clamp(v,0,MH-1.001);const i=u|0,j=v|0,a=u-i,b=v-j,i1=(i+1)%MW;return (H[j*MW+i]*(1-a)+H[j*MW+i1]*a)*(1-b)+(H[(j+1)*MW+i]*(1-a)+H[(j+1)*MW+i1]*a)*b;}
const F32=n=>new Float32Array(new SharedArrayBuffer(n*4));
class Pool{constructor(file,data,n=Math.max(2,os.availableParallelism()-2)){this.w=[];for(let i=0;i<n;i++)this.w.push(new Worker(file,{workerData:data}));}
  run(kind,rows,args){return new Promise((ok,no)=>{let next=0,left=0;const step=Math.max(1,Math.ceil(rows/this.w.length/6));for(const w of this.w){w.removeAllListeners('message');const go=()=>{if(next>=rows){if(--left===0)ok();return;}const a=next;next=Math.min(rows,next+step);w.postMessage({kind,a,b:next,args});};w.on('message',go);w.removeAllListeners('error');w.on('error',no);left++;go();}});}
  end(){for(const w of this.w)w.terminate();}}
// frame of a relief: u right, v up, d outward (towards the viewer of that side)
function frame(tilt,yaw){const a=(90+tilt)*Math.PI/180,p=yaw*Math.PI/180;const cz=Math.cos(p),sz=Math.sin(p),ca=Math.cos(a),sa=Math.sin(a);const R=(x,y,z)=>{const y1=y*ca-z*sa,z1=y*sa+z*ca;return [x*cz-y1*sz,x*sz+y1*cz,z1];};return {u:R(1,0,0),v:R(0,1,0),d:R(0,0,1)};} // xyz with y=-f
return {C,F32,MH,MW,Pool,frame,lookup};})();

// ====================================================================================================
// 4. STROKES
// strokes laid on the head: every stroke measures true distances on the skin
const PAINT=(()=>{const {MW,MH,C}=MAP,{clamp}=HEAD;
class Canvas{
  constructor(P,H){this.P=P;this.H=H;this.best=new Float32Array(MW*MH).fill(1e9);this.bs=new Float32Array(MW*MH);this.bb=new Float32Array(MW*MH);this.list=new Int32Array(MW*MH);this.n=0;}
  texel(x,f,z){const dx=x-C[0],df=f-C[1],dz=z-C[2],r=Math.hypot(dx,df,dz);return [(Math.atan2(dx,df)+Math.PI)/(2*Math.PI)*MW-0.5,Math.acos(clamp(dz/r,-1,1))/Math.PI*MH-0.5,r];}
  at(x,f,z){const [u,v]=this.texel(x,f,z);const i=((Math.round(u)%MW)+MW)%MW,j=clamp(Math.round(v),0,MH-1);return j*MW+i;}
  pos(k){return [this.P[k*3],this.P[k*3+1],this.P[k*3+2]];}
  snap(p){let [u,v]=this.texel(p[0],p[1],p[2]);if(u<0)u+=MW;v=clamp(v,0,MH-1.001);const i=u|0,j=v|0,a=u-i,b=v-j,i1=(i+1)%MW,P=this.P;const q=[0,0,0];for(let c=0;c<3;c++)q[c]=(P[(j*MW+i)*3+c]*(1-a)+P[(j*MW+i1)*3+c]*a)*(1-b)+(P[((j+1)*MW+i)*3+c]*(1-a)+P[((j+1)*MW+i1)*3+c]*a)*b;return q;}
  normal(k){const j=clamp((k/MW)|0,1,MH-2),i=k%MW;const D=2;const a=this.pos(j*MW+(i+D)%MW),b=this.pos(j*MW+(i-D+MW)%MW),c=this.pos(Math.min(MH-1,j+D)*MW+i),d=this.pos(Math.max(0,j-D)*MW+i);
    const ux=a[0]-b[0],uy=a[1]-b[1],uz=a[2]-b[2],vx=d[0]-c[0],vy=d[1]-c[1],vz=d[2]-c[2];let n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];const l=Math.hypot(...n)||1;n=n.map(v=>v/l);const p=this.pos(k);if(n[0]*(p[0]-C[0])+n[1]*(p[1]-C[1])+n[2]*(p[2]-C[2])<0)n=n.map(v=>-v);return n;}
  // visit all texels within R of a polyline of 3d points: cb(k, s(0..1), b(signed side), dist)
  near(pts,R,cb){const {P,best,bs,bb,list}=this;this.n=0;let L=0;const len=[0];for(let i=1;i<pts.length;i++){L+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1],pts[i][2]-pts[i-1][2]);len.push(L);}L=L||1;
    for(let q=0;q<pts.length-1;q++){const a=pts[q],b=pts[q+1];const A=this.texel(...a),B=this.texel(...b);const rm=Math.min(A[2],B[2])*0.93-R*0.3;const mar=R/Math.max(20,rm)*1.12;const dv=mar/Math.PI*MH+1;const v0=Math.max(0,Math.floor(Math.min(A[1],B[1])-dv)),v1=Math.min(MH-1,Math.ceil(Math.max(A[1],B[1])+dv));
      const sn=Math.max(0.02,Math.min(Math.sin(v0/MH*Math.PI),Math.sin(v1/MH*Math.PI)));let du=mar/(2*Math.PI)*MW/sn+1;let ua=A[0],ub=B[0];if(ub-ua>MW/2)ub-=MW;if(ua-ub>MW/2)ub+=MW;let u0=Math.floor(Math.min(ua,ub)-du),u1=Math.ceil(Math.max(ua,ub)+du);if(u1-u0>=MW){u0=0;u1=MW-1;}
      const ex=b[0]-a[0],ey=b[1]-a[1],ez=b[2]-a[2],e2=ex*ex+ey*ey+ez*ez||1e-9;
      // side vector from the skin normal at the segment middle
      const nk=this.normal(this.at((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2));const sx=ey*nk[2]-ez*nk[1],sy=ez*nk[0]-ex*nk[2],sz=ex*nk[1]-ey*nk[0];
      for(let v=v0;v<=v1;v++)for(let uu=u0;uu<=u1;uu++){const u=((uu%MW)+MW)%MW,k=v*MW+u,k3=k*3;const px=P[k3]-a[0],py=P[k3+1]-a[1],pz=P[k3+2]-a[2];const t=clamp((px*ex+py*ey+pz*ez)/e2,0,1);const dx=px-ex*t,dy=py-ey*t,dz=pz-ez*t;const d=Math.sqrt(dx*dx+dy*dy+dz*dz);if(d>R)continue;
        if(best[k]>1e8)list[this.n++]=k;if(d<best[k]){best[k]=d;bs[k]=(len[q]+(len[q+1]-len[q])*t)/L;bb[k]=(dx*sx+dy*sy+dz*sz)<0?-d:d;}}}
    for(let i=0;i<this.n;i++){const k=list[i];cb(k,bs[k],bb[k],best[k]);best[k]=1e9;}return L;}
  // smooth curve through control points, dropped onto the skin
  curve(pts,step=2.2){const out=[];const n=pts.length;const g=(i)=>pts[clamp(i,0,n-1)];for(let i=0;i<n-1;i++){const p0=g(i-1),p1=g(i),p2=g(i+1),p3=g(i+2);const m=Math.max(1,Math.round(Math.hypot(p2[0]-p1[0],p2[1]-p1[1],p2[2]-p1[2])/step));for(let j=0;j<m+(i===n-2?1:0);j++){const t=j/m,t2=t*t,t3=t2*t;const q=[0,1,2].map(c=>0.5*(2*p1[c]+(p2[c]-p0[c])*t+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t2+(3*p1[c]-p0[c]-3*p2[c]+p3[c])*t3));out.push(this.snap(q));}}return out;}
  front(x,z){// skin point seen from the front at (x,z)
    let lo=null;for(let f=128;f>-20;f-=1.0){const k=this.at(x,f,z);const p=this.pos(k);const r=Math.hypot(p[0]-C[0],p[1]-C[1],p[2]-C[2]),q=Math.hypot(x-C[0],f-C[1],z-C[2]);if(q<=r){lo=[x,f,z];break;}}return lo||[x,0,z];}
  line(xz){return xz.map(p=>p.length===3?p:this.front(p[0],p[1]));}
}
function rng(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};}
const hsh=(i,j,k)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(k,1274126177);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
function noise(x,y,z){const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let u=x-i,v=y-j,w=z-k;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);const L=(a,b,t)=>a+(b-a)*t;
  return L(L(L(hsh(i,j,k),hsh(i+1,j,k),u),L(hsh(i,j+1,k),hsh(i+1,j+1,k),u),v),L(L(hsh(i,j,k+1),hsh(i+1,j,k+1),u),L(hsh(i,j+1,k+1),hsh(i+1,j+1,k+1),u),v),w)*2-1;}
// soften the map to what the grids can carry: three box passes each way, radius in millimetres, mask 0..1
function soften(H,P,mask,sig){const W=MW,N=MH;const T=new Float32Array(H.length);let A=H.slice();const box=Math.sqrt(12*sig*sig/3+0);// width of one of three boxes
  for(let pass=0;pass<3;pass++){
    for(let j=0;j<N;j++){const o=j*W;const k=o,p=k*3,q=(o+((W/8)|0))*3;const c=Math.sin((j+.5)/N*Math.PI);const px=Math.max(.02,2*Math.PI*90*c/W);let r=Math.min(W/6|0,box/px/2);const ri=Math.floor(r),fr=r-ri;const den=2*ri+1+2*fr;let s=0;for(let i=-ri;i<=ri;i++)s+=A[o+((i+W)%W)];for(let i=0;i<W;i++){T[o+i]=(s+fr*(A[o+(i-ri-1+W)%W]+A[o+(i+ri+1)%W]))/den;s+=A[o+(i+ri+1)%W]-A[o+(i-ri+W)%W];}}
    {const px=Math.PI*92/N;const r=box/px/2,ri=Math.floor(r),fr=r-ri,den=2*ri+1+2*fr;const cl=j=>j<0?0:j>=N?N-1:j;for(let i=0;i<W;i++){let s=0;for(let j=-ri;j<=ri;j++)s+=T[cl(j)*W+i];for(let j=0;j<N;j++){A[j*W+i]=(s+fr*(T[cl(j-ri-1)*W+i]+T[cl(j+ri+1)*W+i]))/den;s+=T[cl(j+ri+1)*W+i]-T[cl(j-ri)*W+i];}}}}
  for(let k=0;k<H.length;k++){const m=mask(k);if(m>0)H[k]+=(A[k]-H[k])*m;}}
return {Canvas,noise,rng,soften};})();

// ====================================================================================================
// 5. WHAT LIFE HAS DONE TO THE SKIN
// what life has done to the skin: folds, pouches, furrows, the brow, the mole. Every stroke measures true distances on the head.
const SKIN=(()=>{const {MW,MH}=MAP,{mix,sstep}=HEAD,{Canvas,noise,soften}=PAINT,{mirror,FOLD,FURROW,LIDFOLD,UNDERLID,POUCH,WING,ALAR,WRINKLE}=DRAWING;
const exp=Math.exp;
function carve(P,H){const cv=new Canvas(P,H);const env=(s,a,b)=>sstep(0,a||.001,s)*(1-sstep(1-(b||.001),1,s));
  const crease=(xz,d,w,o={})=>cv.near(cv.curve(cv.line(xz)),w*6+2,(k,s,b,dd)=>{const e=env(s,o.a??.3,o.b??.3)*(o.v?1-o.v*(.5+.5*noise(s*o.n||s*5,o.q||1.7,.3)):1);const u=dd/w;H[k]+=e*(-d*Math.pow(1+u*u,-1.4)+(o.bank??.35)*d*exp(-(((u-3)/1.6)**2)));});
  // a fold: steep cheek side that hangs over, gentle rise towards the lip
  const fold=(xz,d,lift,reach,side,o={})=>cv.near(cv.curve(cv.line(xz)),reach*2.6,(k,s,b,dd)=>{const e=env(s,o.a??.2,o.b??.3);const u=b*side;const q=mix(o.r??1.1,o.r2??3.4,sstep(.3,.85,s)),rd=Math.sqrt(u*u+q*q)-q;
    H[k]+=e*(u>0?lift*(1-exp(-Math.pow(rd/2.6,1.2)))*exp(-((u/reach)**2))-d*exp(-rd/2.0):-d*exp(-rd/(o.lip??4.6)));});
  const swell=(xz,h,w,o={})=>cv.near(cv.curve(cv.line(xz)),w*2.6,(k,s,b,dd)=>{H[k]+=env(s,o.a??.25,o.b??.25)*h*exp(-((dd/w)**2));});
  for(const S of [-1,1]){const r=S<0,X=r?'R':'L';const m=p=>S<0?mirror(p):p;
    fold(m(FOLD[X]),r?2.4:2.1,r?2.6:2.3,11,S,{a:.16,b:.55});                                      // nose to mouth
    crease(m([[31,-80.5],[33.4,-85],[33.4,-93]]),1.0,2.4,{a:.3,b:.55,bank:.25});                 // the corner of the mouth drags down
    crease(m(FURROW[X]),r?2.1:1.7,2.9,{a:.4,b:.4,bank:.3});
    crease(m(r?[[41.5,-43],[44,-53],[43.5,-63],[40.5,-72]]:[[42,-41],[44.5,-51],[43.5,-61]]),r?.6:.5,1.7,{a:.35,b:.5,bank:.4,v:.4});     // lesser lines beside it
    crease(m(r?[[54.5,-33],[56.5,-42],[56,-52]]:[[55,-34],[56.5,-44],[55.5,-55]]),.5,1.7,{a:.4,b:.5,bank:.4});                                    // furrow down the cheek
    crease(m(LIDFOLD),1.5,.9,{a:.15,b:.2,bank:.2});                                              // lid fold
    swell(m([[22,12.5],[32,14],[42,11.5],[51,4.5]]),1.5,4.2,{a:.3,b:.25});                       // skin sagging over it
    crease(m(UNDERLID),.9,.9,{bank:.3});
    swell(m([[21,-10.5],[28,-14.5],[36,-14.8],[43,-11]]),1.1,3.4);                                // pouch
    crease(m(POUCH),1.6,1.8,{a:.12,b:.4,bank:.15});
    crease(m([[50,1.5],[55,4.5],[61,9.5],[66,13]]),.85,1.3,{a:.2,b:.6});crease(m([[51,-2],[56.5,-2.6],[63,-1.5],[67.5,.5]]),1.0,1.3,{a:.2,b:.6});crease(m([[50,-5.5],[55.5,-9],[61,-14]]),.85,1.3,{a:.2,b:.6});crease(m([[53.5,-5.6],[59,-6.9],[65,-8]]),.55,1.1,{a:.3,b:.6});
    crease(m([[23,-12.4],[30,-15.2],[37.5,-15.4]]),.4,1.1,{a:.35,b:.5,v:.5});crease(m([[29,-17.8],[36,-18.2],[43,-15.9]]),.35,1.1,{a:.4,b:.5,v:.5});   // laughter lines
    crease(m(WING),.9,1.5,{a:.3,b:.3,bank:.1});crease(m(ALAR),1.25,2.0,{a:.25,b:.55,bank:.15});       // the wing of the nose, all round
    crease(m(r?[[6.5,11],[7.6,18],[6.4,25],[4.5,31]]:[[7,11],[8.4,18],[7.6,26]]),r?1.25:.95,1.8,{a:.3,b:.5,bank:.5});} // frown
  crease([[-11,9],[0,6.3],[11,9.6]],.55,1.7,{});
  crease(WRINKLE[0],.95,1.7,{a:.3,b:.3,bank:.45,v:.45,q:1.7});
  crease(WRINKLE[1],1.05,1.8,{a:.25,b:.3,bank:.45,v:.4,q:4.1});
  crease(WRINKLE[2],.75,1.8,{a:.3,b:.35,bank:.45,v:.5,q:7.3});
  crease(WRINKLE[3],.4,1.8,{a:.35,b:.35,bank:.4});
  crease([[-34,42],[-22,42.5],[-11,41]],.35,1.2,{a:.35,b:.45,v:.4});crease([[9,40.5],[21,42.5],[31,41.5]],.35,1.2,{a:.35,b:.45,v:.4});crease([[-9,51],[4,49.8],[17,51.6]],.3,1.2,{a:.35,b:.45,v:.4});crease([[14,30],[23,33],[33,32]],.4,1.3,{a:.35,b:.5,v:.4});
  crease([[0,-53],[0,-60],[0,-67]],1.0,2.0,{a:.2,b:.2,bank:.5});
  {const p=cv.front(-37.8,-60.5);cv.near([cv.snap(p),cv.snap([p[0]+.1,p[1],p[2]])],7,(k,s,b,d)=>{H[k]+=1.7*exp(-Math.pow(d/2.5,2.6));});}            // the mole
  // the ridge of flesh the eyebrows grow on
  for(const S of [-1,1]){const lift=x=>(S>0?1.7:0)*sstep(12,38,x);const m=p=>p.map(q=>[q[0]*S,q[1]+lift(q[0])]);
    cv.near(cv.curve(cv.line(m([[11,13.2],[18,15.2],[28,16.6],[38,16.8],[47,15],[56,12]]))),24,(k,s,b,dd)=>{const top=(P[k*3+2]>0)&&(b*S>0);H[k]+=env(s,.12,.4)*2.1*exp(-Math.pow(dd/(top?9:5.2),2));});}
  for(let k=0;k<MW*MH;k++)if(P[k*3+1]>15){const x=P[k*3],f=P[k*3+1],z=P[k*3+2];H[k]+=.40*noise(x*.10,f*.10,z*.10)+.15*noise(x*.23+9,f*.23,z*.23);}
  soften(H,P,k=>P[k*3+1]>20?1:0,.34);}
return {carve};})();
const SKINMAP=(()=>{const {F32,MW,MH}=MAP;
async function skinMap(pool){const w2=MW/2,h2=MH/2;const half=F32(w2*h2*3);await pool.run('map',h2,{out:half,W:w2,H:h2});
  const P=F32(MW*MH*3);for(let j=0;j<MH;j++){const v=Math.min(h2-1.001,Math.max(0,(j+.5)/2-.5)),j0=v|0,b=v-j0;for(let i=0;i<MW;i++){let u=(i+.5)/2-.5;if(u<0)u+=w2;const i0=u|0,a=u-i0,i1=(i0+1)%w2;for(let c=0;c<3;c++)P[(j*MW+i)*3+c]=(half[(j0*w2+i0)*3+c]*(1-a)+half[(j0*w2+i1)*3+c]*a)*(1-b)+(half[((j0+1)*w2+i0)*3+c]*(1-a)+half[((j0+1)*w2+i1)*3+c]*a)*b;}}return P;}
return {skinMap};})();

// ====================================================================================================
// 6. THE FACE AS A RELIEF
// the face is a relief: every point of its grid is a line of sight, tilted 12 degrees, along which the stone is reached
const RELIEF=(()=>{const {clamp}=HEAD,{frame}=MAP;
const VIEW={kind:'flat',tilt:12,far:190,floor:-15,over:7};
const FR=frame(VIEW.tilt,0);
// start and step (per millimetre of depth) of the line of sight through one grid point, in x, f, z
function ray(p,i,j){const [u,v]=p.at(i,j);return [[FR.u[0]*u+FR.v[0]*v,-(FR.u[1]*u+FR.v[1]*v),FR.u[2]*u+FR.v[2]*v],[FR.d[0],-FR.d[1],FR.d[2]]];}
// signed distance to a border on the map, positive inside
function fieldRow(L,P,step,out,W,j){const {pts,c}=L;const n=pts.length/3;const l=Math.hypot(...c),e=c.map(v=>v/l);let a=Math.abs(e[2])<.8?[0,0,1]:[0,1,0];let q=a[0]*e[0]+a[1]*e[1]+a[2]*e[2];a=a.map((v,k)=>v-e[k]*q);q=Math.hypot(...a);a=a.map(v=>v/q);const b=[e[1]*a[2]-e[2]*a[1],e[2]*a[0]-e[0]*a[2],e[0]*a[1]-e[1]*a[0]];
  const pr=(x,f,z)=>{const dx=x,df=f-8,dz=z+12,r=Math.hypot(dx,df,dz);const w=Math.acos(clamp((dx*e[0]+df*e[1]+dz*e[2])/r,-1,1));const u=dx*a[0]+df*a[1]+dz*a[2],v=dx*b[0]+df*b[1]+dz*b[2],h=Math.hypot(u,v)||1;return [w*u/h,w*v/h];};
  if(!L.q){L.q=[];for(let i=0;i<n;i++)L.q.push(pr(pts[i*3],pts[i*3+1],pts[i*3+2]));}const Q=L.q;
  for(let i=0;i<W;i++){const k=((j*step+(step>>1))*W*step+i*step+(step>>1))*3;const x=P[k],f=P[k+1],z=P[k+2];let m=1e9;for(let s=0;s<n;s++){const t=(s+1)%n,s3=s*3,t3=t*3;const ex=pts[t3]-pts[s3],ey=pts[t3+1]-pts[s3+1],ez=pts[t3+2]-pts[s3+2],px=x-pts[s3],py=f-pts[s3+1],pz=z-pts[s3+2];const u=clamp((px*ex+py*ey+pz*ez)/(ex*ex+ey*ey+ez*ez||1e-9),0,1);const d=(px-ex*u)**2+(py-ey*u)**2+(pz-ez*u)**2;if(d<m)m=d;}
    const [u,v]=pr(x,f,z);let c=0;for(let s=0;s<n;s++){const A=Q[s],B=Q[(s+1)%n];if((A[1]>v)!==(B[1]>v)&&u<A[0]+(v-A[1])/(B[1]-A[1])*(B[0]-A[0]))c^=1;}out[j*W+i]=Math.sqrt(m)*(c?1:-1);}}
return {VIEW,fieldRow,ray};})();
// the border of the face: the hairline, the front of the sideburns and the edge of the beard, pushed out under the hair
const BORDER=(()=>{const mir=c=>c.map(q=>[-q[0],q[1],q[2]]);const C=[0,96,-8];
const TOPL=[[37,72,79],[46,68,74],[51,65,64],[55.5,61,50],[59.5,57,37]],TOPR=[[-37,72,71],[-46,68,65],[-51,65,56],[-56,61,44],[-59.8,56.6,35]];
const SIDE=[[62,53.5,27],[64,50,17],[66.2,46.5,3],[67,41,-12],[66,38,-26],[63.5,38.5,-38],[60.5,41,-48],[55,47.5,-61],[49.5,56,-74],[42,66,-85],[31,78,-92.5],[16,89,-94.5]];
function faceLoop(cv,off=5){const pts=[[14,79,76],[27,76,78],...TOPL,...SIDE,[0,94,-93.5],...mir(SIDE).reverse(),...TOPR.slice().reverse(),[-27,76,74],[-14,79,75],[0,80,74.5]];
  const c=cv.curve([...pts,pts[0]],3);return c.map((p,i)=>{const n0=c.length;const a=c[(i-2+n0)%n0],b=c[(i+2)%n0];const n=cv.normal(cv.at(...p));const t=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];const s=[t[1]*n[2]-t[2]*n[1],t[2]*n[0]-t[0]*n[2],t[0]*n[1]-t[1]*n[0]];const l=Math.hypot(...s)||1;const w=[C[0]-p[0],C[1]-p[1],C[2]-p[2]];const q=(s[0]*w[0]+s[1]*w[1]+s[2]*w[2])<0?1:-1;return cv.snap(p.map((v,k)=>v+s[k]/l*q*off));}).filter((p,i)=>i%2===0);}
return {faceLoop};})();
// The grid the face is carved on. Its lines crowd where the detail is, and they are pulled onto the lines a sculptor draws
// first: lids, lips, folds, wings of the nose, furrows of the brow. So every crease runs along an edge of the stone.
const GRID=(()=>{const {clamp,mix,sstep,unwarp,margins,EX0,EX1,EYE,mouthZ,mouthF,skin,base,lipBorder}=HEAD,{LINES}=DRAWING;
const SP=Math.sin(12*Math.PI/180),CP=Math.cos(12*Math.PI/180);const vOf=p=>p[1]*SP+p[2]*CP;
const front=(x,z)=>{let f=128;for(let k=0;k<500;k++){const d=base(x,f,z);if(d<.01)break;f-=Math.max(.02,d*.7);if(f<0)break;}return [x,f,z];};
const lines=(knots,a,b,q)=>{const h=x=>{x=Math.abs(x)===x?x:x;if(x<=knots[0][0])return knots[0][1];for(let i=1;i<knots.length;i++)if(x<=knots[i][0]){const t=(x-knots[i-1][0])/(knots[i][0]-knots[i-1][0]);return mix(knots[i-1][1],knots[i][1],t*t*(3-2*t));}return knots[knots.length-1][1];};
  const o=[a];let x=a;while(x<b){const m=h(x)*q;x+=h(x+m/2)*q;o.push(x);}return o;};
const cat=(L,n=14)=>{const o=[],N=L.length,at=i=>L[Math.max(0,Math.min(N-1,i))];for(let i=0;i<N-1;i++)for(let j=0;j<n;j++){const t=j/n,a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);o.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));}o.push(L[N-1]);return o;};
const interp=(P,k)=>{const Q=[...P].sort((a,b)=>a[k]-b[k]);const lo=Q[0][k],hi=Q[Q.length-1][k];return {lo,hi,at:x=>{let i=1;while(i<Q.length-1&&x>Q[i][k])i++;const a=Q[i-1],b=Q[i];return a[1-k]+(b[1-k]-a[1-k])*clamp((x-a[k])/((b[k]-a[k])||1e-9),0,1);}};};
// lines of the face as (x, z) seen from the front; the same ones the folds are cut along (see dress.mjs)
function faceGrid(q=1){
  const half=lines([[0,.70],[10,.60],[16,.46],[22,.44],[36,.52],[48,.62],[56,.8],[70,1.15]],0,75,q);const U=[...half.slice(1).reverse().map(v=>-v),...half];
  const V=lines([[-92,1.25],[-74,.85],[-64,.60],[-54,.46],[-44,.62],[-34,.52],[-26,.50],[-18,.62],[-4,.60],[8,.50],[13,.42],[21,.42],[30,.48],[40,.62],[60,.74],[80,.9],[98,1.2],[112,2]],-112,112,q);
  const nu=U.length,nv=V.length,n=nu*nv;const idxU=u=>{let b=0;for(let i=0;i<nu;i++)if(Math.abs(U[i]-u)<Math.abs(U[b]-u))b=i;return b;},idxV=v=>{let b=0;for(let i=0;i<nv;i++)if(Math.abs(V[i]-v)<Math.abs(V[b]-v))b=i;return b;};
  const toUV=P=>P.map(([x,z])=>{const p=front(x,z);return [p[0],vOf(p)];});
  const rows=[],cols=[];
  const row=(sides,J,fade=.24)=>{const L=sides.map(s=>interp(s,0));if(J===undefined){let s=0,c=0;for(const l of L)for(let t=.2;t<.81;t+=.1){s+=l.at(mix(l.lo,l.hi,t));c++;}J=idxV(s/c);}rows.push({J,L,fade});return J;};
  const col=(P,I,fade=.2)=>{const l=interp(P,1);if(I===undefined){let s=0,c=0;for(let t=.1;t<.91;t+=.1){s+=l.at(mix(l.lo,l.hi,t));c++;}I=idxU(s/c);}cols.push({I,L:l,fade});return I;};
  // eyelids: the two rims never come closer than two millimetres, so that the lines between them have room at the corners
  {const up=[],lo=[];for(const S of [-1,1]){const a=[],b=[];for(let i=0;i<=60;i++){const X=mix(EX0+.4,EX1-.4,i/60),m=margins(X);const f=z=>EYE.f+(EYE.R+1.2)*Math.sqrt(Math.max(.12,1-((X-31.2)/18.2)**2-(z/14)**2));const p=unwarp(S*X,f(m[0]),m[0]),r=unwarp(S*X,f(m[1]),m[1]);const v0=vOf(p),v1=vOf(r),c=(v0+v1)/2,g=Math.max(1.0,(v0-v1)/2)+.12;a.push([p[0],c+g]);b.push([r[0],c-g]);}up.push(a);lo.push(b);}row(up,undefined,.05);row(lo,undefined,.05);}
  // lips: the line between them, the border of the upper and of the lower lip
  {const L=[[],[],[]];for(let x=-27.5;x<=27.5;x+=1){const m=mouthZ(x*1.15),b=lipBorder(x);[m,m+b[0],m-b[1]].forEach((z,k)=>{if(k&&Math.abs(x)>23.5)return;const p=unwarp(x,mouthF(x),z);let f=p[1]+9;for(let i=0;i<80;i++){const d=skin(p[0],f,p[2]);if(d<.01)break;f-=d*.7;}p[1]=f;L[k].push([p[0],vOf(p)]);});}L.forEach((l,k)=>row([l],undefined,k?.2:.08));}
  for(const f of LINES){const P=f.L.map(l=>toUV(cat(l)));if(f.k==='row')row(P,undefined,f.fade);else for(const p of P)col(p,undefined,f.fade);}
  // pull the grid: the shift of every point is the mean of its neighbours' shifts, except on the lines themselves
  const du=new Float64Array(n),dv=new Float64Array(n);const wu=new Float64Array(n),wv=new Float64Array(n),tu=new Float64Array(n),tv=new Float64Array(n);
  const soft=(l,x,f)=>{const t=(x-l.lo)/(l.hi-l.lo);return t<=0||t>=1?0:sstep(0,f,t)*(1-sstep(1-f,1,t));};
  const pin=()=>{wu.fill(0);wv.fill(0);for(const r of rows)for(const l of r.L)for(let i=0;i<nu;i++){const k=r.J*nu+i,u=U[i]+du[k],w=soft(l,u,r.fade);if(w>0){tv[k]=l.at(u)-V[r.J];wv[k]=w;}}
    for(const c of cols)for(let j=0;j<nv;j++){const k=j*nu+c.I,v=V[j]+dv[k],w=soft(c.L,v,c.fade);if(w>0){tu[k]=c.L.at(v)-U[c.I];wu[k]=w;}}};
  const om=1.86;for(let r=0;r<900;r++){if(r%12===0)pin();for(const [D,W,T] of [[du,wu,tu],[dv,wv,tv]])for(let j=1;j<nv-1;j++)for(let i=1;i<nu-1;i++){const k=j*nu+i;const w=W[k];const o=w>0?1:om;const v=D[k]+o*((D[k-1]+D[k+1]+D[k-nu]+D[k+nu])/4-D[k]);D[k]=w>0?v+(T[k]-v)*w:v;}}
  const G=new Float32Array(new SharedArrayBuffer(n*8));for(let k=0;k<n;k++){G[k*2]=U[k%nu]+du[k];G[k*2+1]=V[(k/nu)|0]+dv[k];}
  // where lines crowd so much that cells turn over, their points move to the middle of their neighbours until all is flat again
  const cr=(p,q,s)=>(G[q*2]-G[p*2])*(G[s*2+1]-G[p*2+1])-(G[s*2]-G[p*2])*(G[q*2+1]-G[p*2+1]);let bad=0;
  for(let r=0;r<400;r++){const M=new Set();bad=0;for(let j=0;j<nv-1;j++)for(let i=0;i<nu-1;i++){const a=j*nu+i,b=a+1,c=a+nu,d=c+1;if(Math.min(cr(a,b,c),cr(b,d,c),cr(a,b,d),cr(a,d,c))<.012){bad++;for(let y=Math.max(1,j-1);y<=Math.min(nv-2,j+2);y++)for(let x=Math.max(1,i-1);x<=Math.min(nu-2,i+2);x++)M.add(y*nu+x);}}if(!bad)break;
    for(const k of M)for(let c=0;c<2;c++)G[k*2+c]+=.5*((G[k*2-2+c]+G[k*2+2+c]+G[(k-nu)*2+c]+G[(k+nu)*2+c])/4-G[k*2+c]);}
  const bar=[];rows.forEach((r,q)=>{for(const l of r.L){let a=nu,b=-1;for(let i=0;i<nu;i++){const u=G[(r.J*nu+i)*2];if(soft(l,u,r.fade)>.6){a=Math.min(a,i);b=Math.max(b,i);}}if(b>a)bar.push({row:true,at:r.J,a,b,side:q===0?1:q===1?-1:0});}});
  cols.forEach(c=>{let a=nv,b=-1;for(let j=0;j<nv;j++){const v=G[(j*nu+c.I)*2+1];if(soft(c.L,v,c.fade)>.6){a=Math.min(a,j);b=Math.max(b,j);}}if(b>a)bar.push({row:false,at:c.I,a,b,side:0});});
  return {nu,nv,G,bad,bar,rows:rows.map(r=>r.J),cols:cols.map(c=>c.I)};}
return {faceGrid};})();
// the face: a relief seen from the front, traced on the grid of facegrid.mjs
const FACE=(()=>{const {F32,MW,MH}=MAP,{Canvas}=PAINT,{faceLoop}=BORDER,{faceGrid}=GRID,{ray,VIEW}=RELIEF,{sstep}=HEAD;
const f3=v=>String(+v.toFixed(3));
const pieceOf=g=>{const {nu,nv,G}=g;return {...VIEW,nu,nv,at:(i,j)=>{const k=(j*nu+i)*2;return [G[k],G[k+1]];}};};
const finer=g=>{const nu=2*g.nu-1,nv=2*g.nv-1,G=F32(nu*nv*2);for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)for(let c=0;c<2;c++){const a=i>>1,b=j>>1,p=a+(i&1),q=b+(j&1);const at=(x,y)=>g.G[(y*g.nu+x)*2+c];G[(j*nu+i)*2+c]=(at(a,b)+at(p,b)+at(a,q)+at(p,q))/4;}return {nu,nv,G};};
const sweeps=(nu,nv)=>{const nb=[[-1,0],[0,-1],[-1,-1],[1,-1],[-2,-1],[2,-1],[-1,-2],[1,-2]];return (fn,n=2)=>{for(let r=0;r<n;r++){for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)for(const [a,b] of nb)fn(j*nu+i,i,j,a,b);for(let j=nv-1;j>=0;j--)for(let i=nu-1;i>=0;i--)for(const [a,b] of nb)fn(j*nu+i,i,j,-a,-b);}};};
const linker=p=>{const {nu,nv}=p;const A=new Float32Array(nu*nv*2);for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const q=p.at(i,j);A[(j*nu+i)*2]=q[0];A[(j*nu+i)*2+1]=q[1];}return (i,j,di,dj)=>{const a=i+di,b=j+dj;if(a<0||b<0||a>=nu||b>=nv)return -1;const k=(j*nu+i)*2,l=(b*nu+a)*2;linker.d=Math.hypot(A[k]-A[l],A[k+1]-A[l+1]);return b*nu+a;};};
// the view from the front cannot follow a wall that runs along it (the sides of the nose): such walls get a slope instead
function noseWalls(p,o,slope,smooth=0){const {nu,nv}=p,link=linker(p),nose=new Uint8Array(nu*nv);for(let k=0;k<o.length;k++){if(o[k]<0)continue;const [O,D]=ray(p,k%nu,(k/nu)|0);const x=O[0]+D[0]*o[k],z=O[2]+D[2]*o[k];nose[k]=Math.abs(x)<30&&z>-60&&z<-12?1:0;}
  sweeps(nu,nv)((k,i,j,a,b)=>{if(o[k]<0||!nose[k])return;const l=link(i,j,a,b);if(l<0||o[l]<0)return;const v=o[l]-linker.d*slope;if(v>o[k]){o[k]=v;nose[k]=2;}});
  for(let r=0;r<smooth;r++){const q=o.slice();for(let k=nu;k<o.length-nu;k++){if(nose[k]!==2)continue;let s=0,n=0;for(const l of [k-1,k+1,k-nu,k+nu])if(q[l]>=0){s+=q[l];n++;}if(n===4)o[k]=.4*q[k]+.6*s/4;}}}
// The outer columns bend along the outline of the head, so that the relief ends in one clean wall and not in stairs
async function hug(pool,g,args){const nu=360,nv=200,step=.09,u0=47;const V=j=>-105+j,G=F32(nu*nv*4),out=F32(nu*nv*2),X=F32(nu*nv*2);for(let j=0;j<nv;j++)for(let s=0;s<2;s++)for(let i=0;i<nu;i++){const k=((j*2+s)*nu+i)*2;G[k]=(s?1:-1)*(u0+i*step);G[k+1]=V(j);}
  await pool.run('trace',nv*2,{...args,grid:{nu,nv:nv*2,G,over:1e9},out,G:X,und:F32(nu*nv*2),span:{skin:9,hair:9,rise:0,most:0}});
  const edge=[0,1].map(s=>{let E=new Float32Array(nv);for(let j=0;j<nv;j++){let m=0;for(let i=0;i<nu;i++)if(out[(j*2+s)*nu+i]>31)m=u0+i*step;E[j]=m;}for(let r=0;r<3;r++){const Q=E.slice();for(let j=1;j<nv-1;j++)if(Q[j-1]&&Q[j]&&Q[j+1])E[j]=Math.min(Q[j],(Q[j-1]+Q[j]+Q[j+1])/3);}return E;});
  let last=0;for(let k=0;k<g.G.length;k+=2)last=Math.max(last,Math.abs(g.G[k]));const a0=57;
  for(let k=0;k<g.G.length;k+=2){const u=g.G[k],a=Math.abs(u),y=g.G[k+1]+105;if(a<=a0||y<0||y>nv-2)continue;const E=edge[u>0?1:0],j=y|0,e=(E[j]*(1-y+j)+E[j+1]*(y-j))-.1;const w=sstep(59.5,63,e);if(w<=0)continue;const t=(a-a0)/(last-a0);const b=a0+(e-a0)*(1-Math.pow(1-t,1.45));g.G[k]=Math.sign(u)*(a+(b-a)*w);}}
async function traceFace(pool,P,H,q=1){const g=faceGrid(q);const n=g.nu*g.nv;
  const cv=new Canvas(P,H);const loop=faceLoop(cv);const pts=F32(loop.length*3);loop.forEach((q,i)=>pts.set(q,i*3));const Z=F32(MW*MH/4),DH=F32(MW*MH/4).fill(-9);await pool.run('field',MH/2,{name:'face',P,out:Z,L:{pts,c:[0,1,-.1]}});
  await hug(pool,g,{name:'face',Z,DH});const fine=finer(g),p=pieceOf(g),p2=pieceOf(fine),n2=fine.nu*fine.nv;
  const o2=F32(n2),G=F32(n2),u2=F32(n2);await pool.run('trace',fine.nv,{name:'face',grid:fine,Z,DH,out:o2,G,und:u2,span:{skin:.3,hair:.3,rise:.6,most:4}});noseWalls(p2,o2,3.6,14);
  // every point is the mean of what lies around it, but never across a line that was drawn on purpose
  const o=new Float32Array(n),und=new Float32Array(n);const W=[1,4,6,4,1];const {nu,nv}=g,m=fine.nu;
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=j*nu+i,c=2*j*m+2*i;und[k]=u2[c];if(o2[c]<0){o[k]=-1;continue;}
    const cx=fine.G[c*2],cy=fine.G[c*2+1];let b0=-2,b1=2,a0=-2,a1=2;for(const B of g.bar){if(B.row){if(i<B.a||i>B.b)continue;const d=(B.at-j)*2;if(d===0){if(B.side>0)b0=0;else if(B.side<0)b1=0;else b0=b1=0;}else if(d>0&&d<=2)b1=Math.min(b1,d-(B.side>0?1:0));else if(d<0&&d>=-2)b0=Math.max(b0,d+(B.side<0?1:0));}
      else{if(j<B.a||j>B.b)continue;const d=(B.at-i)*2;if(d===0)a0=a1=0;else if(d>0&&d<=2)a1=Math.min(a1,d);else if(d<0&&d>=-2)a0=Math.max(a0,d);}}
    let s=0,sx=0,sy=0,xx=0,xy=0,yy=0,h=0,hx=0,hy=0;for(let b=b0;b<=b1;b++)for(let a=a0;a<=a1;a++){const x=2*i+a,y=2*j+b;if(x<0||y<0||x>=m||y>=fine.nv)continue;const r=y*m+x,v=o2[r];if(v<0)continue;const w=W[a+2]*W[b+2],dx=fine.G[r*2]-cx,dy=fine.G[r*2+1]-cy;s+=w;sx+=w*dx;sy+=w*dy;xx+=w*dx*dx;xy+=w*dx*dy;yy+=w*dy*dy;h+=w*v;hx+=w*v*dx;hy+=w*v*dy;}
    const e=s*1e-4;xx+=e;yy+=e;const det=s*(xx*yy-xy*xy)-sx*(sx*yy-xy*sy)+sy*(sx*xy-xx*sy);const plane=(h*(xx*yy-xy*xy)-sx*(hx*yy-xy*hy)+sy*(hx*xy-xx*hy))/det;const mean=h/s;o[k]=Math.abs(plane-mean)<1.2?plane:mean;}
  noseWalls(p,o,3.6);return {p,o,und,g};}
// It is laid down almost flat, so that the sheet's two walls are clean shifts of one another; the lower wall is cut off, then it
// is raised to its full height and thinned out where the skin is smooth
function faceSource({p,o,und},N,log=()=>{}){const {nu,nv}=p;let i0=nu,i1=0,j0=nv,j1=0,top=-1,hn=1e9;for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const h=o[j*nu+i];if(h<0)continue;i0=Math.min(i0,i);i1=Math.max(i1,i);j0=Math.min(j0,j);j1=Math.max(j1,j);top=Math.max(top,h);hn=Math.min(hn,h);}
  i0=Math.max(0,i0-2);i1=Math.min(nu-1,i1+2);j0=Math.max(0,j0-2);j1=Math.min(nv-1,j1+2);const fl=Math.max(1,Math.floor(hn-3)),T=Math.ceil(1.25*(top-fl))/10;const link=linker(p),sweep=sweeps(nu,nv);
  // outside its own ground the relief slopes away under the hair, always inside the bare head, without cliffs
  const S=new Float32Array(nu*nv);for(let k=0;k<S.length;k++)S[k]=o[k]>=0?o[k]:-1e3;
  sweep((k,i,j,a,b)=>{if(o[k]>=0)return;const l=link(i,j,a,b);if(l<0||S[l]<-900)return;const v=S[l]-linker.d*2.4;if(v>S[k])S[k]=v;});
  for(let k=0;k<S.length;k++)if(o[k]<0)S[k]=Math.max(fl-9,Math.min(S[k],und[k]<fl+6?-1e3:und[k]));
  sweep((k,i,j,a,b)=>{if(o[k]>=0)return;const l=link(i,j,a,b);if(l<0||o[l]>=0)return;const v=S[l]+linker.d*3.2;if(v<S[k])S[k]=v;});
  for(let r=0;r<60;r++){const Q=S.slice();for(let j=1;j<nv-1;j++)for(let i=1;i<nu-1;i++){const k=j*nu+i;if(o[k]>=0||Q[k]<fl)continue;let s=0,n=0;for(const l of [k-1,k+1,k-nu,k+nu,k-2*nu,k+2*nu])if(l>=0&&l<S.length&&Q[l]>=fl){s+=Q[l];n++;}if(n)S[k]=Math.min(.3*Q[k]+.7*s/n,und[k]<fl+6?1e9:und[k]);}}
  for(let k=0;k<S.length;k++)if(S[k]<fl+3.5)S[k]=fl-9;   // always meet the floor steeply
  const R=[];for(let j=j0;j<=j1;j++){let s='[';for(let i=i0;i<=i1;i++){const q=p.at(i,j);s+=(i>i0?',(':'(')+Math.round(q[0]*100)+','+Math.round(q[1]*100)+','+f3(S[j*nu+i]/10-T/2)+')';}R.push(s+']');}
  log(`face ${i1-i0+1}x${j1-j0+1}=${(i1-i0+1)*(j1-j0+1)}, ${fl} ${hn.toFixed(1)}..${top.toFixed(1)}`);
  return `face=sheet([${R.join(',\n')}],t=${T})|bisect(normal=(0,0,1),offset=${f3(fl/10)},clear_inner=true)|scale(.01,.01,10)|decimate(faces=${N})|rot(${90+p.tilt},0,0)|bisect(normal=(0,-0.8,0.6),offset=-27,clear_inner=true)|smooth(angle=180)\n`;}
return {faceSource,traceFace};})();

// ====================================================================================================
// 7. HAIR, BEARD AND BROWS
// Hair and beard as caps that lie on the bare head. Their grids follow the combing: every line of points is a strand,
// so that a groove between two strands always runs along an edge of the stone and stays crisp.
const HAIR=(()=>{const {clamp,mix,sstep}=HEAD,{noise,rng}=PAINT;
const hyp=Math.hypot,exp=Math.exp;
const mir=c=>c.map(q=>[-q[0],q[1],q[2]]);
// ---- guides: strands from root to tip. R = his right (from the parting over the top), L = his left, B = beard
// The hair grows out of the hairline and out of the parting; from there it is combed up, over and back.
const R=[
 [[-61.8,54,25],[-67.3,44,13],[-70.6,31,7],[-72.7,17,9],[-73,2,15],[-73,-10,8],[-71,-17,-6]],
 [[-56.5,60.5,42],[-64.5,48.5,33],[-70,33,26],[-73,14,24],[-73.5,-3,20.5],[-72.5,-15,8],[-69,-24,-10]],
 [[-49.5,66,60],[-59,55,56],[-67,37,48],[-72,16,41],[-73.5,-4,32],[-71.5,-20,16],[-67.5,-28,-4],[-64,-30,-20]],
 [[-37,72,71],[-49,62,71],[-60,46,64],[-68,25,55],[-72.5,2,45],[-71.5,-18,29],[-68,-30,8],[-64,-35,-14],[-61,-36,-30]],
 [[-16,78.5,75],[-30,70,83],[-46,57,81],[-59,38,71],[-68,13,59],[-71.2,-10,44],[-70.3,-26.5,24],[-66.5,-35.5,0],[-61,-39,-24],[-58,-39.5,-42]],
 [[6,79.8,75.3],[-9,72.5,90],[-27,63,95],[-45,47,89],[-59,25,75],[-68,0,59],[-70.3,-21.5,39],[-67,-36.5,15],[-61.5,-43.5,-12],[-56,-45,-38],[-53,-45,-56]],
 [[25,76.5,78],[11,69.5,96],[-10,60,105],[-33,46,101],[-51,26,89],[-63,3,72],[-69.8,-19.5,50],[-67.3,-38.5,24],[-61.3,-48,-4],[-55,-49.5,-32],[-50,-49,-62]],
 [[37,71.5,80],[24,63,100],[1,52,110],[-26,38,108],[-47,18,96],[-60,-4,79],[-68,-27,54],[-66.5,-44,28],[-60.5,-52.5,0],[-54,-54,-28],[-48.5,-54,-55],[-45.5,-54,-73]],
 [[34.5,57,95],[19,48,110],[-7,36,116],[-33,20,108],[-52,1,93],[-64,-20,71],[-69,-38,45],[-65.5,-50.5,18],[-59,-55.5,-9],[-52.5,-56,-35],[-46.5,-55,-60],[-43,-55,-79]],
 [[30,36,106],[12,25,117],[-11,16,119.5],[-35,1,110],[-54,-16,93],[-65,-35,69],[-67,-51,42],[-62,-59,15],[-55,-61,-12],[-49,-60,-38],[-44,-58,-62],[-40.5,-58.5,-84]],
 [[22,0,113],[4,-4,118],[-18,-12,113.5],[-41,-26,100],[-56,-41,79],[-62,-55,53],[-60,-65,27],[-54,-68,1],[-47.5,-66.5,-25],[-42,-62.5,-50],[-38,-61.5,-70],[-35,-63.5,-89]],
 [[14,-30,108],[-4,-30,111],[-23,-37.5,104.5],[-42,-49.5,88],[-52,-62,65],[-54.5,-70,40],[-51,-74.5,15],[-45,-74,-9],[-39,-70,-33],[-33.5,-65,-57],[-30,-65,-78],[-28,-68,-94]],
 [[5,-53,99.5],[-4,-57.5,98.5],[-16,-65,90],[-29,-75,74],[-35,-82,54],[-36,-85,32],[-33,-85,10],[-29,-81,-14],[-24,-73,-38],[-19,-67,-60],[-17,-69,-82],[-16,-73,-99]],
 [[7,-58.5,97],[4,-69,91.5],[-1,-80,78],[-5,-88,60],[-6,-91,40],[-4,-90,18],[-2,-84,-6],[-1,-75,-30],[-1,-69,-56],[-1,-71,-80],[-1,-75,-101]],
];
const L=[
 [[61.4,54.6,27],[67.3,44.5,14],[70.6,31,7],[72.6,17,9],[73,2,15],[73,-10,8],[71,-17,-6]],
 [[56,60.7,47],[64.5,48.5,36],[70,33,28],[73,14,25],[73.5,-3,20.5],[72.5,-15,8],[69,-24,-10]],
 [[50.5,65.5,64],[59.5,54,59],[67,36,50],[72,15,41],[73.5,-5,31],[71.5,-20,15],[67.5,-28,-4],[64,-31,-22]],
 [[43,69.5,76],[54,57,74],[64,39,65],[71,16,53],[73,-6,41],[71,-23,23],[66.5,-33,0],[62,-36.5,-24],[60,-37.5,-38]],
 [[37.5,71,81],[49,58,85],[59.5,41,78],[68,20,66],[71.5,-4,52],[70.5,-23,34],[66,-37,11],[60.5,-43,-14],[56,-44,-38],[54,-44,-52]],
 [[35,58.5,94.5],[46,47,95],[58,29,86],[67,7,71],[70,-15,52],[68,-34,29],[62.5,-44.5,3],[57,-48,-23],[52.5,-48,-46],[50,-47,-64]],
 [[31,40,105],[43,28,104],[57,11,91],[66,-10,71],[68,-29,48],[65,-44,24],[59.5,-52,-3],[54,-53.5,-30],[49,-53,-55],[46.5,-53,-72]],
 [[26,16,111.5],[39.5,5,107.5],[54.5,-10,91.5],[63.5,-28,69],[65,-45,45],[61,-56,19],[55,-59,-8],[49,-58.5,-34],[44.5,-57,-58],[42,-58,-79]],
 [[21,-3,113],[36,-12,107],[51,-25,90],[60.5,-41,68],[62.5,-53,44],[59.5,-61.5,20],[54,-64,-5],[47.5,-62.5,-30],[43,-59,-57],[40,-60,-85]],
 [[14,-30,108],[27,-38,103],[41,-52,85],[50,-65,62],[51,-73,38],[47,-76,14],[42,-75,-10],[36,-69,-36],[31,-65,-62],[28,-68,-93]],
 [[11,-54,98.5],[18,-61.5,93],[27,-72,78],[33,-82,56],[34,-86,32],[31,-85,8],[27,-80,-16],[22,-72,-42],[17,-68,-68],[15,-73,-98]],
];
const B=[
 [[59.5,56.5,43],[65.5,43.5,31],[70.5,27,20],[73,8,9]],
 [[62.8,52.6,27],[67.3,40,12],[70.8,25,-2],[71.2,8,-16]],
 [[65.2,48.6,12],[68.4,37,-5],[69.5,23.5,-21],[67.5,8,-38]],
 [[66.7,45.6,-1],[68.2,34.5,-20],[66.3,22.5,-39],[61.8,9,-58]],
 [[67,41.8,-14],[66.2,31.8,-33],[62.5,21.5,-53],[56.5,11,-75]],
 [[66.8,38.2,-26],[65.2,28.8,-42.5],[60.8,20.6,-61],[54,14,-82]],
 [[64.5,38.6,-36],[62.6,31.8,-50],[58.4,26.6,-66],[53.2,23.6,-82.5],[48,22,-98]],
 [[60.5,41,-48],[58.5,37,-61],[55,35,-76],[50,34,-92],[44,33,-108]],
 [[55,47.5,-61],[52.5,46.5,-73],[49,46,-86],[44.5,45,-100],[38,44,-114]],
 [[49.5,56,-74],[46,58.5,-86],[42.5,60,-98],[37.5,59.5,-111],[31,57,-123]],
 [[42,66,-85],[37,71,-94.5],[33,75,-105],[28,76,-116],[23,74,-126],[16,67,-134]],
 [[31,78,-92.5],[27,83,-101],[23,86,-111],[19,87,-120],[15,84,-129],[10,75,-137]],
 [[16,89,-94.5],[13.5,93,-103],[11.5,95,-113],[9,95,-121],[7,91,-130],[4.5,81,-140]],
 [[0,94,-93.5],[0,97,-103],[0,99.5,-113],[0,99.5,-122],[0,95,-131],[0,84,-141]],
];
// eyebrow, seen from the front (x outwards, z), from the lower edge to the upper: the hairs climb from the root of the nose,
// lie down along the edge of the bone and run together towards the temple
const BROW=[
 [[11.7,8.9],[17,9.2],[25,10.0],[34,10.4],[42.3,9.4],[49,6.9],[54.2,3.6]],
 [[9.2,10.6],[14,12.9],[22.5,14.2],[33,14.2],[42.3,12.6],[49.5,9.4],[54.9,5.2]],
 [[7.8,13.4],[11.6,17.0],[20,18.9],[32,18.6],[42.8,16.6],[50.2,12.5],[55.6,7.0]],
 [[7.4,16.2],[10.4,20.2],[18.2,22.7],[31,22.6],[43.4,20.3],[51.2,15.5],[56.2,9.0]],
];
const GUIDES={hair:{G:[...R,...L.slice().reverse()],part:[7,R.length+L.length-5]},beard:{G:[...B.slice(0,-1).map(mir),...B.slice().reverse()]}};
// n points evenly spaced along a curve on the skin
function even(cv,pts,n){const c=cv.curve(pts,1.5);const l=[0];for(let i=1;i<c.length;i++)l.push(l[i-1]+hyp(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1],c[i][2]-c[i-1][2]));const T=l[l.length-1];const o=[];let k=0;for(let i=0;i<n;i++){const t=T*i/(n-1);while(k<l.length-2&&l[k+1]<t)k++;const u=clamp((t-l[k])/((l[k+1]-l[k])||1),0,1);o.push([0,1,2].map(q=>mix(c[k][q],c[k+1][q],u)));}return o;}
// the grid itself: nu stations along every strand, nj strands; wave(s, V) shifts the strands sideways in millimetres
function strandGrid(cv,{G,part},{nu,dv,wave,taut=null,warp=u=>u,front=false}){const last=G.length-1,pad=0;
  const M=96,C=G.map(g=>even(cv,g,M));const V=[0];for(let k=1;k<C.length;k++){let d=0,ws=0;for(let i=0;i<M;i++){const wi=front?(i<M*.45?1.9:.5):1;ws+=wi;const A=C[k-1][Math.max(0,i-1)],B=C[k-1][Math.min(M-1,i+1)];const t=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],l=hyp(...t)||1,e=[0,1,2].map(c=>C[k][i][c]-C[k-1][i][c]);const p=(t[0]*e[0]+t[1]*e[1]+t[2]*e[2])/l;d+=wi*Math.max(.3*hyp(...e),Math.sqrt(Math.max(0,e[0]**2+e[1]**2+e[2]**2-p*p)));}V.push(V[k-1]+d/ws);}
  const len=C.map(c=>{let l=0;for(let i=1;i<M;i++)l+=hyp(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1],c[i][2]-c[i-1][2]);return l;});
  const K=C.length;const seg=v=>{let k=0;while(k<K-2&&v>V[k+1])k++;return k;};
  const herm=(v,get)=>{const k=seg(v),h=V[k+1]-V[k],t=(v-V[k])/h;const tan=q=>{const a=Math.max(0,q-1),b=Math.min(K-1,q+1);return (get(b)-get(a))/(V[b]-V[a]);};const t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*get(k)+(t3-2*t2+t)*h*tan(k)+(-2*t3+3*t2)*get(k+1)+(t3-t2)*h*tan(k+1);};
  const end=V[last],nj=Math.round(end/dv)+1+pad;const n=nu*nj;const P=new Float32Array(n*3),N=new Float32Array(n*3),S=new Float32Array(n),Y=new Float32Array(n),VV=new Float32Array(nj),LL=new Float32Array(nj);
  // sideways shifts, limited so that neighbouring strands may crowd but never cross
  const DV=end/(nj-1),SH=new Float32Array(n);for(let j=0;j<nj;j++)LL[j]=herm(Math.min(j*DV,V[K-1]),k=>len[k]);
  for(let i=0;i<nu;i++){const u=warp(i/(nu-1));const up=[],lo=[];for(let j=0;j<nj;j++)up[j]=lo[j]=wave(u*LL[j],j*DV,LL[j],end);const m=.55*DV;for(let j=1;j<nj;j++){up[j]=Math.max(up[j],up[j-1]-m);lo[j]=Math.min(lo[j],lo[j-1]+m);}for(let j=nj-2;j>=0;j--){up[j]=Math.max(up[j],up[j+1]-m);lo[j]=Math.min(lo[j],lo[j+1]+m);}for(let j=0;j<nj;j++)SH[j*nu+i]=(up[j]+lo[j])/2;}
  for(let j=0;j<nj;j++){const v=j*DV;VV[j]=v;
    for(let i=0;i<nu;i++){const u=warp(i/(nu-1));const s=u*LL[j];const w=clamp(v+SH[j*nu+i],0,V[K-1]);const m=u*(M-1),a=Math.min(M-2,m|0),b=m-a;const p=cv.snap([0,1,2].map(q=>herm(w,k=>C[k][a][q]*(1-b)+C[k][a+1][q]*b)));const nn=cv.normal(cv.at(...p));const q=(j*nu+i)*3;for(let c=0;c<3;c++){P[q+c]=p[c];N[q+c]=nn[c];}}}
  // both sides of the parting start from the same line, a third of a millimetre apart
  let mid=null;if(part){const a0=Math.ceil(V[part[0]]/DV),b0=Math.floor(V[part[1]]/DV);let jc=a0;for(let j=a0;j<=b0;j++)if(P[j*nu*3+1]<P[jc*nu*3+1])jc=j;
    const tab=(j,to)=>{const o=[];for(const d=Math.sign(to-j);;j+=d){o.push([P[j*nu*3+1],P[j*nu*3]]);if(j===to)return o;}};const A=tab(a0,jc),B=tab(b0,jc);
    const at=(T,f)=>{let k=0;while(k<T.length-2&&f<T[k+1][0])k++;const [a,x]=T[k],[b,y]=T[k+1];return mix(x,y,clamp((a-f)/((a-b)||1),0,1));};mid=f=>(at(A,f)+at(B,f))/2;
    const F=new Float32Array(nj);for(let j=0;j<nj;j++)F[j]=P[j*nu*3+1];for(let j=jc+1;j<=b0;j++)F[j]=Math.max(F[j],F[j-1]+.13);for(let j=jc-1;j>=a0;j--)F[j]=Math.max(F[j],F[j+1]+.13);
    for(let j=a0;j<=b0;j++){const a=j*nu*3,df=F[j]-P[a+1],dx=mid(F[j])+.45*clamp((j-jc)*DV/6,-1,1)-P[a];for(let i=0;i<nu;i++){const w=1-sstep(0,28,warp(i/(nu-1))*LL[j]);if(w<=0)break;const q=a+i*3;const p=cv.snap([P[q]+dx*w,P[q+1]+df*w,P[q+2]]),nn=cv.normal(cv.at(...p));for(let c=0;c<3;c++){P[q+c]=p[c];N[q+c]=nn[c];}}}}
  // a strand is a taut string: it follows the skull where that bulges and spans it where it is hollow
  if(taut){const P0=P.slice();const at=(q,c)=>P[q*3+c];for(let j=0;j<nj;j++)for(let r=0;r<500;r++){let mv=0;for(let i=1;i<nu-1;i++){const q=j*nu+i;const o=[at(q,0),at(q,1)-taut[0],at(q,2)-taut[1]],l=hyp(...o);let d=0;for(let c=0;c<3;c++)d+=(.5*(at(q-1,c)+at(q+1,c))-at(q,c))*o[c]/l;if(d>.004){for(let c=0;c<3;c++)P[q*3+c]+=o[c]/l*d;mv=Math.max(mv,d);}}if(mv<.02)break;}
    // the lowest strands lie close to the skin
    for(let j=0;j<nj;j++){const w=sstep(0,24,Math.min(j,nj-1-j)*DV);for(let q=j*nu*3;q<(j+1)*nu*3;q++)P[q]=mix(P0[q],P[q],w);}
    for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const q=j*nu+i;const a=(j*nu+Math.min(nu-1,i+1))*3,b=(j*nu+Math.max(0,i-1))*3,e=(Math.min(nj-1,j+4)*nu+i)*3,f=(Math.max(0,j-4)*nu+i)*3;const u=[0,1,2].map(c=>P[a+c]-P[b+c]),v=[0,1,2].map(c=>P[e+c]-P[f+c]);let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=hyp(...n);if(l<.4)continue;const sg=(n[0]*N[q*3]+n[1]*N[q*3+1]+n[2]*N[q*3+2])<0?-1:1;for(let c=0;c<3;c++)N[q*3+c]=n[c]/l*sg;}}
  // calm the normals
  for(let r=0;r<3;r++){const A=N.slice();for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const o=[0,0,0];for(const [di,dj] of [[0,0],[1,0],[-1,0],[0,3],[0,-3]]){const a=clamp(i+di,0,nu-1),b=clamp(j+dj,0,nj-1),q=(b*nu+a)*3;for(let c=0;c<3;c++)o[c]+=A[q+c];}const l=hyp(...o),q=(j*nu+i)*3;for(let c=0;c<3;c++)N[q+c]=o[c]/l;}}
  for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const q=j*nu+i;const d=(a,b)=>hyp(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]);S[q]=i?S[q-1]+d(q,q-1):0;Y[q]=j?Y[q-nu]+d(q,q-nu):0;}
  return {nu,nj,P,N,S,Y,V:VV,L:LL,end,pad,W:V,mid};}
// ---- locks. T = how thick the hair is at every grid point. A lock spans k lines, splits into strands of 3 to 5 lines
// and lies on what is below it: it starts tucked in and ends proud.
function lay(g,T,locks,o){const {nu,nj,S}=g;const H=new Float32Array(nu*nj);const Dp=t=>Math.min(.55*t,o.D);
  for(let q=0;q<H.length;q++)H[q]=T[q]>0?T[q]-Dp(T[q]):T[q];
  for(const L of locks){const {j0,k,s0,len,h,tip=2,rw=.7,tilt=0,root=.1,top=.8,pr,carve=1,jd=0}=L;
    for(let i=0;i<nu;i++){for(let j=Math.max(0,j0-3);j<=Math.min(nj-1,j0+k+3);j++){const q=j*nu+i;const s=(S[q]-s0)/len;if(s<0||s>=1)continue;const th=T[q];if(th<=0)continue;
        const tp=s<.3?mix(rw,1,sstep(0,.3,s)):Math.pow(Math.max(0,1-Math.pow((s-.3)/.7,tip)),.75);const c=(j-j0-k/2)/(k/2)+jd*(s-.4),at=Math.abs(c)/Math.max(.02,tp);const D=Dp(th),e=sstep(0,.1,s)*sstep(0,o.E?o.E(q):5,th);const base=th-D*(1-mix(root,top,sstep(0,.5,s)));
        if(at<1.001){const edge=Math.pow(Math.max(0,1-Math.pow(at,3)),.7);const kk=clamp(j-j0,0,k);const kf=o.K?o.K(q):1;const y=base+e*(kf*h*(.4+.6*tp)*edge+kf*tilt*c+pr[kk]*(o.G?o.G(q):1)*(.55+.45*sstep(.02,.3,s))*mix(1,.55,sstep(.8,1,s)));if(y>H[q])H[q]=y;}
        else{const out=(at-1)*tp*k/2;if(out<2.6&&carve>0){const cut=carve*e*(1-out/2.6)*Math.min(1,tp*1.6);H[q]=Math.max(Math.min(H[q],Math.max(th-D,0)),H[q]-cut);}}}}}
  return H;}
// the cross-section of one lock: strands of unequal width, each with its own height, a sharp valley on the line between them
function profile(k,R,{dep=[.7,1.4],wob=.8,sizes=[3,4,4,5]}={}){const pr=new Array(k+1).fill(0);let a=0;while(a<k){let m=sizes[Math.floor(R()*sizes.length)];if(k-a-m<3)m=k-a;const off=(R()-.5)*wob*2,d=mix(dep[0],dep[1],R());for(let i=a;i<=a+m;i++){const t=(i-a)/m;const r=1-Math.pow(Math.abs(2*t-1),2.2);const v=off+d*(r-.65);if(i===a&&a>0)pr[i]=Math.min(pr[i],v);else pr[i]=v;}a+=m;}return pr;}
// no wall between neighbouring lines or stations steeper than the stone can take
function tame(g,H,mt,ma){const {nu,nj,P}=g;const d=(a,b)=>hyp(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]);for(let n=0;n<3;n++){for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const q=j*nu+i,ms=typeof mt==='function'?mt(q):mt;if(j&&H[q]<H[q-nu]-ms*d(q,q-nu))H[q]=H[q-nu]-ms*d(q,q-nu);if(i&&H[q]<H[q-1]-ma*d(q,q-1))H[q]=H[q-1]-ma*d(q,q-1);}
    for(let j=nj-1;j>=0;j--)for(let i=nu-1;i>=0;i--){const q=j*nu+i,ms=typeof mt==='function'?mt(q):mt;if(j<nj-1&&H[q]<H[q+nu]-ms*d(q,q+nu))H[q]=H[q+nu]-ms*d(q,q+nu);if(i<nu-1&&H[q]<H[q+1]-ma*d(q,q+1))H[q]=H[q+1]-ma*d(q,q+1);}}}
// The stone is laid on along the lines of sight of the slab the cap is made from (see ROLL): so the slab never folds over.
function lift(name,g,H){const R=ROLL[name],o=new Float32Array(g.P.length);for(let q=0;q<H.length;q++){const p=[g.P[q*3],g.P[q*3+1],g.P[q*3+2]];let d=R.axis==='x'?[p[0],p[1]-R.c[0],p[2]-R.c[1]]:R.axis==='z'?[p[0],p[1]-R.c[0],p[2]-R.c[1]]:R.d;const l=hyp(...d);const k=(d[0]*g.N[q*3]+d[1]*g.N[q*3+1]+d[2]*g.N[q*3+2])/l;const h=H[q]/Math.max(.62,k);for(let c=0;c<3;c++)o[q*3+c]=p[c]+d[c]/l*h;}return o;}
// hair does not follow every hollow of the skull and neck: it spans them
function span(g,T,n,w,keep){const {nu,nj,P,N}=g;const at=(q,c)=>P[q*3+c]+N[q*3+c]*T[q];for(let r=0;r<n;r++)for(let j=0;j<nj;j++)for(let i=2;i<nu-2;i++){const q=j*nu+i;const k=keep(q);if(k<=0)continue;let d=0;for(let c=0;c<3;c++)d+=(.5*(at(q-1,c)+at(q+1,c))-at(q,c))*N[q*3+c];if(d>0)T[q]+=d*w*k;}}
// ---- the caps
function caps(cv){const out={};
  {const rr=rng(1809);
    const wave=(s,v,Ln,end)=>{const f=sstep(6,45,s)*sstep(0,16,v)*sstep(0,16,end-v);return f*(3.6*Math.sin(s*2*Math.PI/62+noise(v*.028,3.3,.5)*8)+6.4*noise(s*.021+4,v*.030,9.1)+2.0*noise(s*.05,v*.06,2.2));};
    const g=strandGrid(cv,GUIDES.hair,{nu:42,dv:1.0,wave,front:true,taut:[4,-40],warp:u=>.55*u+.45*u*u});const {nu,nj,P,S:SS,Y,L}=g;
    const T=new Float32Array(nu*nj);const E=new Float32Array(nu*nj);
    // where the strands stand further apart they are cut deeper
    const SP=new Float32Array(nu*nj);for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const a=(Math.max(0,j-2)*nu+i)*3,b=(Math.min(nj-1,j+2)*nu+i)*3;SP[j*nu+i]=clamp(hyp(P[a]-P[b],P[a+1]-P[b+1],P[a+2]-P[b+2])/(.88*(Math.min(nj-1,j+2)-Math.max(0,j-2))),.75,2.4);}
    // where a strand starts on the forehead it starts a little sooner or later than its neighbour, and shows skin beside it
    const hl=new Float32Array(nj),off=new Float32Array(nj);{const r2=rng(77);let left=0,v=0;for(let j=0;j<nj;j++){const q=j*nu;hl[j]=Math.max(sstep(60,72,P[q*3+1]),sstep(38,46,Math.abs(P[q*3])));if(left--<=0){left=1+Math.floor(r2()*3);v=9*Math.pow(r2(),1.3);}off[j]=mix(.5+.5*noise(j*.4,2,1),Math.max(0,v+2.2*noise(j*.105,4.4,.3)),hl[j]);}}
    for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const q=j*nu+i;const x=P[q*3],f=P[q*3+1],z=P[q*3+2];const s0=SS[q],s=Math.max(0,s0-off[j]),y=Math.min(Y[q],Y[(nj-1)*nu+i]-Y[q]),right=j<nj*.55;E[q]=L[j]-s0;
      let t=10.5-4*exp(-(((f+62)/40)**2+((z-88)/34)**2))+5*noise(x*.026+3,f*.026,z*.026)+3.5*exp(-(((Math.abs(x)-68)/20)**2+((f-14)/34)**2+((z-34)/22)**2))-5*sstep(10,-60,z);
      t+=(right?6.0:-.6)*exp(-(((x+(right?20:-46))/(right?36:24))**2+((f-58)/28)**2+((z-(right?94:86))/26)**2));
      t=Math.max(4,t);t*=1-exp(-Math.pow(s/mix(right?18:23,24,hl[j]),mix(1.12,1.05,hl[j])));const e0=2.2+2.2*noise(s*.085+(right?0:40),3.1,.7)+1.2*noise(s*.21,8.8,right?1:2),y1=Math.max(0,y-Math.max(0,e0)*sstep(6,20,s));T[q]=t*(1-exp(-Math.pow(y1/(8.5+4*sstep(4,26,f)*sstep(60,40,z)+4*noise(s*.05,5.5,right?3:4)),1.15)))-2.6*exp(-y1/1.2)-(s0<off[j]+2?1.6*hl[j]*exp(-s/.7):0);}
    // behind the ears the locks thin out towards their tips and lie down on the neck
    const thin=q=>sstep(20,38,Math.abs(P[q*3]))*sstep(14,-22,P[q*3+2])*sstep(40,3,E[q]);
    for(let q=0;q<T.length;q++)T[q]=mix(-2.6,T[q]*(1-.62*thin(q)),sstep(0,9,E[q]));
    const mean=L.reduce((a,b)=>a+b,0)/nj;const row=(step,k0,k1,l0,l1,make)=>{const o=[];const rows=Math.ceil(mean/step)+1;for(let r=rows-1;r>=0;r--){let j=-Math.round(rr()*k0);while(j<nj-3){const k=Math.round(mix(k0,k1,Math.pow(rr(),1.2)));const jm=clamp(j+(k>>1),0,nj-1);const s0=r===0?-9-rr()*6:r*step+(rr()-.5)*step*.95-10;const len=mix(l0,l1,rr())+(r?0:8);if(s0<L[jm]-12)o.push({j0:j,k,s0,len:Math.min(len,L[jm]-s0+rr()*3-1),...make(r,k)});j+=Math.max(3,k-Math.round(rr()*3));}}return o;};
    // first the clumps, then the locks they fall into
    const big=row(46,17,34,84,130,(r,k)=>({h:mix(2.8,7.4,rr()),tilt:(rr()-.5)*6,tip:mix(1.2,2.1,rr()),rw:r?.45:.85,root:r?.0:.5,top:mix(.75,1.15,rr()),pr:new Array(k+1).fill(0),carve:mix(2.6,5.4,rr()),jd:(rr()-.5)*.7}));
    const near=q=>{const j=(q/nu)|0;return mix(5,1.9,Math.max(hl[j]*sstep(40,14,SS[q]),sstep(34,22,Math.min(j,nj-1-j))));};const flank=q=>{const x=Math.abs(P[q*3]),f=P[q*3+1],z=P[q*3+2];return (1-.58*sstep(54,66,x)*sstep(-42,-14,f)*sstep(12,28,z)*sstep(92,76,z))*(1-.55*hl[(q/nu)|0]*sstep(30,8,SS[q])*sstep(33,46,x))*(1-.6*thin(q));};   // calmer where the locks are seen end on
    const T2=lay(g,T,big,{D:8,E:near,K:flank});for(let q=0;q<T.length;q++)if(T[q]<=0)T2[q]=T[q];
    const small=row(30,7,15,46,84,(r,k)=>({h:mix(1.4,3.0,rr()),tilt:(rr()-.4)*2.0*(rr()<.6?1:-1),tip:mix(1.5,2.6,rr()),rw:r?.55:.85,root:r?.1:.5,top:mix(.72,1,rr()),pr:profile(k,rr,{dep:[.7,1.5],wob:.8}),carve:mix(1,2.2,rr()),jd:(rr()-.5)*.25}));
    // last a few loose locks on top of the rest
    for(let n=0;n<46;n++){const k=4+Math.round(rr()*4),j=Math.round(8+rr()*(nj-16-k)),s0=8+rr()*(L[j]*.62),len=mix(38,78,rr());small.push({j0:j,k,s0,len:Math.min(len,L[j]-s0),h:mix(2.4,4.4,rr()),tilt:(rr()-.5)*2.4,tip:mix(1.3,2,rr()),rw:.45,root:.2,top:1,pr:profile(k,rr,{dep:[.7,1.3],wob:.5}),carve:mix(1.8,3.2,rr()),jd:(rr()-.5)*.5});}
    const edge=q=>hl[(q/nu)|0]*sstep(34,10,SS[q]);const H=lay(g,T2,small,{D:4,E:near,G:q=>(1+.7*edge(q))*SP[q],K:q=>flank(q)*Math.min(1.6,Math.max(1,SP[q]))});tame(g,H,q=>2+2.5*edge(q),1.1);
    for(let j=0;j<nj;j++)H[j*nu]=-1.2;for(let i=0;i<nu;i++){H[i]=-2.6;H[(nj-1)*nu+i]=-2.6;}
    out.hair={g,H,pos:lift('hair',g,H)};}
  {const rr=rng(1861);const wave=(s,v,Ln,end)=>{const f=sstep(4,16,s)*sstep(0,12,v)*sstep(0,12,end-v)*mix(.35,1,sstep(25,75,Math.min(v,end-v)));return f*(2.6*Math.sin(s*2*Math.PI/38+noise(v*.042,7.7,.5)*8)+2.6*noise(s*.045,v*.055,4));};
    const g=strandGrid(cv,GUIDES.beard,{nu:24,dv:.88,wave,warp:u=>.68*u+.32*u*u});const {nu,nj,P,S:SS,Y,L}=g;const T=new Float32Array(nu*nj);
    const off=new Float32Array(nj);for(let j=0;j<nj;j++){const z=P[j*nu*3+2],k=mix(.8,1,sstep(-92,-70,z));off[j]=Math.max(0,k*(3.4+4.4*noise(j*.13,8.1,.4)+2.2*noise(j*.43,3.9,.2)));}
    for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const q=j*nu+i;const x=P[q*3],f=P[q*3+1],z=P[q*3+2];const s0=SS[q],s=Math.max(0,s0-off[j]),y=Math.min(Y[q],Y[(nj-1)*nu+i]-Y[q]),e=L[j]-s0;const chin=sstep(50,84,f)*sstep(-80,-104,z),up=sstep(-60,-20,z),top=sstep(-8,24,z),jaw=exp(-(((z+88)/20)**2+((f-34)/30)**2));
      let t=6.2+2.4*chin-1.6*up-2.8*top+2.4*jaw+2.0*noise(x*.05,f*.05,z*.05);t*=1-exp(-Math.pow(s/mix(17,15,Math.max(up,sstep(-92,-74,P[j*nu*3+2]))),1.25));t=t*(1-exp(-Math.pow(y/19,1.6)))-2.4*exp(-y/1.4)-(s0<off[j]+2?1.6*exp(-s/.7):0);t=mix(-2.4,t,sstep(0,8,e));T[q]=t;}
    const locks=[];const lvl=(step,k0,k1,l0,l1,make)=>{const o=[];for(let r=Math.ceil(120/step);r>=0;r--){let j=-Math.round(rr()*k0);while(j<nj-3){const k=Math.round(mix(k0,k1,rr()));const jm=clamp(j+(k>>1),0,nj-1);const s0=r===0?-6-rr()*4:r*step+(rr()-.5)*step*.9-5;const len=mix(l0,l1,rr())+(r?0:6);if(s0<L[jm]-9)o.push({j0:j,k,s0,len:Math.min(len,L[jm]-s0+rr()*2-1),...make(r,k)});j+=Math.max(3,k-Math.round(rr()*2));}}return o;};
    const big=lvl(22,11,21,34,56,(r,k)=>({h:mix(1.8,3.4,rr()),tilt:(rr()-.5)*3,tip:mix(1.2,2,rr()),rw:r?.5:.9,root:r?0:.5,top:mix(.8,1.1,rr()),pr:new Array(k+1).fill(0),carve:mix(1.6,2.8,rr()),jd:(rr()-.5)*.4}));
    const near=q=>mix(1.8,5,sstep(8,24,SS[q]));const T2=lay(g,T,big,{D:4.5,E:near});for(let q=0;q<T.length;q++)if(T[q]<=0)T2[q]=T[q];
    const small=lvl(14,6,11,24,42,(r,k)=>({h:mix(1.2,2.4,rr()),tilt:(rr()-.5)*1.6,tip:mix(1.3,2.2,rr()),rw:.6,root:r?.1:.5,top:mix(.75,1,rr()),pr:profile(k,rr,{dep:[.7,1.3],wob:.7,sizes:[3,3,4]}),carve:mix(.8,1.8,rr()),jd:(rr()-.5)*.35}));
    const H=lay(g,T2,small,{D:3,E:near});tame(g,H,1.9,.9);for(let j=0;j<nj;j++)H[j*nu]=-2.2;for(let i=0;i<nu;i++){H[i]=-2.4;H[(nj-1)*nu+i]=-2.4;}
    out.beard={g,H,pos:lift('beard',g,H)};}
  // eyebrows: coarse tufts that rise from the root of the nose and are swept outwards over the edge of the bone; his left one rides higher
  for(const S of [1,-1]){const name=S>0?'brow_left':'brow_right',rr=rng(S>0?1860:2);const up=x=>(S>0?1.7:0)*sstep(12,38,x);
    const G=BROW.map(c=>c.map(([x,z])=>cv.front(x*S,z+up(x))));const wave=(s,v,Ln,end)=>sstep(2,9,s)*sstep(0,2.5,v)*sstep(0,2.5,end-v)*(.55*Math.sin(s*2*Math.PI/19+v*.5+rr.ph)+.7*noise(s*.11,v*.3,S*3.3));rr.ph=S;
    const g=strandGrid(cv,{G},{nu:40,dv:.52,wave});const {nu,nj,S:SS,Y,L}=g;const T=new Float32Array(nu*nj);
    for(let j=0;j<nj;j++)for(let i=0;i<nu;i++){const q=j*nu+i,s=SS[q],e=L[j]-s,y1=Y[q]-.7-.9*noise(s*.33,2.2,S*7),y2=Y[(nj-1)*nu+i]-Y[q]-1.2-1.3*noise(s*.3,6.1,S*5);
      let t=2.3+.7*noise(s*.09,Y[q]*.2,S*9);t*=mix(.4,1,sstep(0,15,s))*mix(.3,1,sstep(4,26,e));const up=v=>v<=0?0:1-exp(-v);t*=up(y1/3.0)*up(y2/4.6)*up((s-.6-.8*noise(Y[q]*.7,1,S))/2.2)*up((e-2)/3.5);T[q]=t-1.0*exp(-Math.max(0,Math.min(y1,y2,s-.6,e-2))/.5);}
    const lvl=(step,k0,k1,l0,l1,make)=>{const o=[];for(let r=Math.ceil(66/step);r>=0;r--){let j=-Math.round(rr()*k0);while(j<nj-2){const k=Math.round(mix(k0,k1,rr()));const jm=clamp(j+(k>>1),0,nj-1);const s0=r===0?-1:r*step+(rr()-.5)*step*.9;const len=mix(l0,l1,rr());if(s0<L[jm]-5)o.push({j0:j,k,s0,len:Math.min(len,L[jm]-s0+rr()),...make(r,k)});j+=Math.max(2,k-Math.round(rr()));}}return o;};
    const T2=lay(g,T,lvl(11,6,11,16,28,(r,k)=>({h:mix(.7,1.7,rr()),tilt:(rr()-.5)*1.4,tip:mix(1.1,1.8,rr()),rw:.5,root:r?0:.6,top:mix(.7,1.1,rr()),pr:new Array(k+1).fill(0),carve:mix(.8,1.5,rr()),jd:-.5*rr()})),{D:1.6,E:()=>2.6});for(let q=0;q<T.length;q++)if(T[q]<=0)T2[q]=T[q];
    const H=lay(g,T2,lvl(7,3,6,9,19,(r,k)=>({h:mix(.5,1.2,rr()),tilt:(rr()-.5)*.8,tip:mix(1.2,2,rr()),rw:.6,root:r?.1:.6,top:mix(.7,1,rr()),pr:profile(k,rr,{dep:[.6,1.1],wob:.4,sizes:[2,2,3]}),carve:mix(.5,1.1,rr()),jd:-(rr()*.6)})),{D:1.3,E:()=>2.4});
    tame(g,H,1.7,.6);for(let j=0;j<nj;j++){H[j*nu]=-1.0;H[j*nu+nu-1]=-1.0;}for(let i=0;i<nu;i++){H[i]=-1.0;H[(nj-1)*nu+i]=-1.0;}
    out[name]={g,H,pos:lift(name,g,H)};}
  return out;}
// ---- a cap as Sculta source: unrolled round an axis into a slab, its lower wall cut off, then rolled up again.
// hair rolls round a line from ear to ear, the beard round a plumb line through the mouth
const flatDir=S=>{const a=22*Math.PI/180;return [S*Math.cos(a),Math.sin(a),0];};
const ROLL={hair:{axis:'x',c:[6,-24],floor:14},beard:{axis:'z',c:[10,-65],floor:20},brow_left:{axis:'flat',d:[.36,.933,0],floor:64},brow_right:{axis:'flat',d:[-.36,.933,0],floor:64}};
const f5=v=>String(+v.toFixed(5));
function capSource(name,{g,pos}){const {nu,nj}=g,R=ROLL[name];const n=nu*nj;const A=new Float64Array(n),T=new Float64Array(n),H=new Float64Array(n);
  for(let q=0;q<n;q++){const x=pos[q*3],f=pos[q*3+1],z=pos[q*3+2];if(R.axis==='x'){const df=f-R.c[0],dz=z-R.c[1];let a=Math.atan2(dz,df);if(a<-Math.PI/2)a+=2*Math.PI;A[q]=-a;H[q]=hyp(df,dz);T[q]=x/H[q];}else if(R.axis==='z'){const df=f-R.c[0];A[q]=Math.atan2(x,df);H[q]=hyp(x,df);T[q]=(z-R.c[1])/H[q];}
    else{H[q]=x*R.d[0]+f*R.d[1];A[q]=R.d[1]*x-R.d[0]*f;T[q]=z;}}
  let a0=1e9,a1=-1e9,t0=1e9,t1=-1e9,h1=0;for(let q=0;q<n;q++){a0=Math.min(a0,A[q]);a1=Math.max(a1,A[q]);t0=Math.min(t0,T[q]);t1=Math.max(t1,T[q]);h1=Math.max(h1,H[q]);}
  const flat=R.axis==='flat',K=flat?100:1e4;
  // where strands crowd at the edge of the neck a cell may turn over in the slab: its points move to the middle of their neighbours until it lies flat
  {const ar=(a,b,c)=>(A[b]-A[a])*(T[c]-T[a])-(A[c]-A[a])*(T[b]-T[a]);let sg=0;for(let j=0;j<nj-1;j+=3)for(let i=0;i<nu-1;i+=3){const a=j*nu+i;sg+=Math.sign(ar(a,a+1,a+nu+1));}sg=Math.sign(sg);const least=flat?.004:4e-7;
    for(let r=0;r<300;r++){const M=new Set();for(let j=0;j<nj-1;j++)for(let i=0;i<nu-1;i++){const a=j*nu+i,b=a+1,c=a+nu,d=c+1;if(Math.min(sg*ar(a,b,d),sg*ar(a,d,c),sg*ar(a,b,c),sg*ar(b,d,c))<least)for(let y=Math.max(1,j-1);y<=Math.min(nj-2,j+2);y++)for(let x=Math.max(1,i-1);x<=Math.min(nu-2,i+2);x++)M.add(y*nu+x);}if(!M.size)break;
      for(const q of M)for(const F of [A,T,H])F[q]+=.5*((F[q-1]+F[q+1]+F[q-nu]+F[q+nu])/4-F[q]);}}
  // is the slab a proper relief? count the folded triangles
  const X=q=>Math.round((A[q]-a0)*K),Yy=q=>Math.round((T[q]-t0)*K);const area=(a,b,c)=>(X(b)-X(a))*(Yy(c)-Yy(a))-(X(c)-X(a))*(Yy(b)-Yy(a));let plus=0,minus=0;const bad=[];
  for(let j=0;j<nj-1;j++)for(let i=0;i<nu-1;i++){const a=j*nu+i,b=a+1,c=a+nu,d=c+1;for(const t of [[a,b,d],[a,d,c]]){const v=area(...t);if(v>0)plus++;else minus++;}}
  const flip=minus>plus;for(let j=0;j<nj-1;j++)for(let i=0;i<nu-1;i++){const a=j*nu+i,b=a+1,c=a+nu,d=c+1;for(const t of [[a,b,d],[a,d,c]]){const v=area(...t);if((v>0)===flip||v===0)bad.push([j,i]);}}
  const fl=R.floor,th=Math.ceil(12*(h1-fl))/100;const rows=[];for(let j=0;j<nj;j++){const r=[];for(let i=0;i<nu;i++){const q=j*nu+i;r.push(`(${X(q)},${Yy(q)},${f5(H[q]/10-th/2)})`);}if(flip)r.reverse();rows.push('['+r.join(',')+']');}
  let s=`${name}=sheet([${rows.join(',\n')}],t=${th})|bisect(normal=(0,0,1),offset=${f5(fl/10)},clear_inner=true)`;
  if(flat){s+=`|scale(.01,.01,10)|move(${f5(a0)},${f5(t0)},0)|rot(90,0,${f5(Math.atan2(R.d[0],R.d[1])*180/Math.PI)})|smooth(angle=180)\n`;return {bad,src:s};}   // slab x -> across, y -> up, z -> outwards
  const w=a1-a0,m=(a0+a1)/2,rm=(fl+h1)/2;const c=[];for(const h of [fl,h1])for(const t of [t0,t1])for(const x of [w*rm/2,-w*rm/2])c.push(`(${f5(x)},${f5(h*t)},${f5(-h)})`);
  const turn=R.axis==='x'?`rot(180,${f5(-m*180/Math.PI-90)},90)|move(0,${-R.c[0]},${R.c[1]})`:`rot(90,0,${f5(180+m*180/Math.PI)})|move(0,${-R.c[0]},${R.c[1]})`;
  return {bad,src:s+`|deform("lattice",corners=[${c.join(',')}])|deform("bend",axis=x,angle=${f5(w*180/Math.PI)})|${turn}|smooth(angle=180)\n`};}
// the skin that shows at the bottom of the parting
function partingSource(cv,mid){const pts=[];for(let f=62;f>=-60;f-=8){const p=cv.snap([mid(f),f,Math.sqrt(Math.max(0,1-((f+4)/96)**2))*112]),n=cv.normal(cv.at(...p));pts.push(p.map((v,c)=>v-n[c]*1.05));}
  return `parting=tube([${pts.map(p=>`(${p[0].toFixed(2)},${(-p[1]).toFixed(2)},${p[2].toFixed(2)})`).join(',')}],r=1)|smooth(angle=60)\n`;}
return {capSource,caps,partingSource};})();

// ====================================================================================================
// 8. EYES AND EARS
// eyes and ears
const EYES=(()=>{const {EYE,unwarp}=HEAD;
const n3=v=>String(+v.toFixed(3));
// The eye: a flattened ball that fills the opening from corner to corner, with the iris cut into it as a shallow dish and
// the pupil as a deep hole. Rings round the pupil, as heights over the plane of the face.
const DISH=[[.12,5.9],[1.2,5.7],[2.0,4.9],[2.5,3.6],[2.78,2.2],[2.96,1.62],[3.25,1.5],[4.2,1.36],[5.1,1.2],[5.65,1.02],[5.95,.6],[6.12,.16],[6.35,0]];
function eyeSource(S,name,c,look){const A=17.6,B=EYE.R,C=12.7,n=40,R=[];const [ix,iz]=look;
  const h=(x,z)=>B*Math.sqrt(Math.max(0,1-(x/A)**2-(z/C)**2))+.9*Math.exp(-(((x*S+13)/1.7)**2+((z+2.1)/1.5)**2));      // the ball and the small bead in the inner corner
  const ring=(f,d)=>{const r=[];for(let i=0;i<n;i++){const t=2*Math.PI*i/n,[x,z]=f(Math.cos(t),Math.sin(t));r.push(`(${(x*100).toFixed(1)},${(z*100).toFixed(1)},${((h(x,z)-d)/10-2).toFixed(4)})`);}R.push('['+r.join(',')+']');};
  for(const [r,d] of DISH)ring((c,s)=>[ix+r*c,iz+r*s],d);for(const t of [.16,.36,.58,.8,1])ring((c,s)=>[ix*(1-t)+c*(6.35+(15.9-6.35)*t),iz*(1-t)+s*(6.35+(9.6-6.35)*t)],0);
  const v=x=>x.toFixed(2),p=(x,z,d)=>`(${v(c[0]+ix+x)},${v(-(c[1]+h(ix+x,iz+z)-d))},${v(c[2]+iz+z)})`;
  return `eye_${name}=sheet([${R.join(',\n')}],t=4,closed=true)|scale(.01,.01,10)|bisect(normal=(0,0,1),offset=3,clear_inner=true)|rot(90,0,0)|move(${v(c[0])},${v(-c[1])},${v(c[2])})|smooth(angle=50)\n`
    +`glint_${name}=tube([${p(-1.5,2.75,1.75)},${p(-1.15,1.75,1.55)},${p(-.95,1.15,1.45)}],r=.62)|smooth(angle=60)`;}
// ---- the ear: a thin shell drawn in its own plane (p back, q up, r out from the head), then turned out from the skull
const g=(d,w)=>Math.exp(-(d/w)*(d/w));
const segd=(p,q,L)=>{let m=1e9,s=0,best=0,len=0;const tot=[0];for(let i=1;i<L.length;i++)tot.push(tot[i-1]+Math.hypot(L[i][0]-L[i-1][0],L[i][1]-L[i-1][1]));for(let i=0;i<L.length-1;i++){const a=L[i],b=L[i+1];const ex=b[0]-a[0],ey=b[1]-a[1];const t=Math.max(0,Math.min(1,((p-a[0])*ex+(q-a[1])*ey)/(ex*ex+ey*ey)));const d=Math.hypot(p-a[0]-ex*t,q-a[1]-ey*t);if(d<m){m=d;best=(tot[i]+(tot[i+1]-tot[i])*t)/tot[tot.length-1];}}return [m,best];};
const cat=(L,n,closed)=>{const o=[],N=L.length,at=i=>closed?L[((i%N)+N)%N]:L[Math.max(0,Math.min(N-1,i))];const S=closed?N:N-1;for(let i=0;i<S;i++)for(let j=0;j<n;j++){const t=j/n,a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);o.push([0,1].map(k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));}if(!closed)o.push(L[N-1]);return o;};
const OUT=cat([[-7,12],[-6,24],[0,34],[10,39.5],[21,38],[29.5,29],[32.5,16],[31,2],[27.3,-11],[22.3,-22],[16,-31],[8,-37.5],[-1,-38],[-6.5,-31],[-8,-21],[-8,-10],[-8,1]],10,true);
const HELIX=cat([[3.5,2.5],[-1.5,5.5],[-4.8,12],[-4.4,21],[-.5,29.5],[6,35],[13.5,36.6],[21,33.5],[27,26.5],[29.6,16],[28.4,4],[25,-8],[20,-18]],8);
const ANTI=cat([[8.6,-19],[13.2,-14.5],[17.2,-7],[19.2,2],[19,11],[16.6,19],[12.4,26],[8.6,31]],8),CRUS=cat([[18.8,8],[16.4,14.5],[11,19],[4.5,20.6],[-2,20.4]],8);
const ss=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);},soft=(a,b,k)=>{const h=Math.max(0,Math.min(1,.5+.5*(a-b)/k));return b+(a-b)*h+k*h*(1-h);};
const relief=(p,q)=>{let r=2.0;const [dh,sh]=segd(p,q,HELIX);const [da,sa]=segd(p,q,ANTI);const [dc,sc]=segd(p,q,CRUS);
  const anti=5.3*g(da,4.1)*(.55+.45*ss(0,.22,sa))*(1-.62*ss(.62,1,sa)),crus=4.2*g(dc,3.3)*ss(0,.3,sc)*(1-.35*ss(.75,1,sc));r+=soft(anti,crus,1.4)-.35;
  r+=5.4*g(dh,3.1)*(1-ss(.66,1,sh))*(.42+.58*ss(0,.16,sh));
  const bowl=(p0,q0,a,b,t,e=1.25)=>{const x=p-p0,y=q-q0,c=Math.cos(t),s=Math.sin(t);return Math.exp(-Math.pow(((x*c+y*s)/a)**2+((-x*s+y*c)/b)**2,e));};
  r-=8.6*bowl(7.6,-5.5,7.2,10,-.35);r-=4.4*bowl(8.6,10.6,7.4,5.6,.35,1);                                                  // the bowl, below and above the root of the rim
  r-=5.5*Math.exp(-(((p-1.6)/2.3)**2)-(((q+4.4)/2.9)**2));                                                           // the canal
  r-=1.9*bowl(8.2,26.5,4.2,5.2,-.6);                                                                                  // hollow between the two arms
  r-=2.7*Math.exp(-(((p-24.6)/2.7)**2)-(((q-8)/17)**2));                                                              // the hollow behind the rim
  r+=6.0*Math.exp(-(((p+3.6)/3.0)**2)-(((q+5.2)/5.4)**2));r+=3.4*Math.exp(-(((p-7.4)/4.2)**2)-(((q+18.6)/3.4)**2));       // tragus and its opposite
  r+=3.0*Math.exp(-(((p-3)/8)**2)-(((q+29.5)/7)**2));r-=2.2*Math.exp(-(((p-.8)/2.6)**2)-(((q+16)/3.2)**2));             // lobe, notch
  return r;};
// the ear in its own plane: rings from the bowl out over the rim, laid down as a slab (hundredths across, tenths up) that
// Sculta raises, cuts off slantwise at the back and turns out from the side of the head
function earFlat(S,o={}){const m=o.rings||32;const c=[1.6,-4.4];const R=[];   // the rings start in the ear canal
 const size=o.size??1.0;const rot=(o.lean??-10)*Math.PI/180,fl=o.flare??35;
  const put=(p,q,r)=>{p*=size;q*=size;return [S*(p*Math.cos(rot)-q*Math.sin(rot)),p*Math.sin(rot)+q*Math.cos(rot),r];};
  for(let j=0;j<m;j++){const t=j/(m-1),k=1-Math.pow(1-t,1.25);R.push(OUT.map(e=>{const x=e[0]-c[0],y=e[1]-c[1],l=Math.hypot(x,y);const rr=(.8+(l-.8)*k*.975)/l;const p=c[0]+x*rr,q=c[1]+y*rr;return [p,q,relief(p,q)-1.0*Math.pow(k,12)];}));}
  const last=R[m-1];for(const [k,dr] of [[1.0,-.9],[1.02,-2.4],[1.028,-4.2],[1.03,-22]])R.push(OUT.map((e,i)=>[c[0]+(e[0]-c[0])*k,c[1]+(e[1]-c[1])*k,last[i][2]+dr]));
  return {rows:R.map(r=>{const v=r.map(q=>put(...q));return S<0?v.reverse():v;}),cut:{n:[-.30*S,0,1],at:[32*S,0,-2.2]},rot:[90,0,S*(90-fl)],move:[S*(o.x??73.5),o.f??6,o.z??-14]};}
// ---- both eyes and both ears, set into the head
function headSource(){const o=[];
  for(const [S,n] of [[1,'left'],[-1,'right']])o.push(eyeSource(S,n,unwarp(S*31.2,EYE.f,EYE.z),[.8*S+(S>0?.1:0),S>0?-.1:-.6]));
  for(const [S,n] of [[1,'left'],[-1,'right']]){const e=earFlat(S),N=Math.hypot(...e.cut.n),nn=e.cut.n.map(v=>v/N),off=nn.reduce((a,v,k)=>a+v*e.cut.at[k],0);
    o.push(`ear_${n}=sheet([${e.rows.map(r=>'['+r.map(p=>`(${+(p[0]*100).toFixed(1)},${+(p[1]*100).toFixed(1)},${n3(p[2]/10-2)})`).join(',')+']').join(',\n')}],t=4,closed=true)|scale(.01,.01,10)|bisect(normal=(${nn.map(v=>v.toFixed(5)).join(',')}),offset=${n3(off)},clear_inner=true)|decimate(faces=3100)|rot(${e.rot.join(',')})|move(${e.move[0]},${-e.move[1]},${e.move[2]})|smooth(angle=60)`);}
  return o.join('\n')+'\n';}
return {headSource};})();

// ====================================================================================================
// 9. SKULL AND NECK
// the head under the hair: crown, temples, the skin round the ears, jaw and neck in one loft of level sections.
// Where the face, the hair and the beard lie on it, it keeps a little back.
const SKULL=(()=>{const {base,clamp,mix,sstep}=HEAD;
const bump=(a,c,w)=>Math.exp(-(((a-c)/w)**2));const n2=v=>String(+v.toFixed(2));
// how far forward the bare skin reaches at each height before the sideburn or the beard covers it
const COVER=[[-131,60],[-123,56],[-114,43],[-108,32],[-98,21],[-94,12],[-79,11],[-48,15],[-12,22],[33,26],[60,26]];
const cover=z=>{const T=COVER;if(z<=T[0][0])return 200;for(let i=1;i<T.length;i++)if(z<=T[i][0])return mix(T[i-1][1],T[i][1],(z-T[i-1][0])/(T[i][0]-T[i-1][0]));return T[T.length-1][1];};
// under the chin the skin slopes back to the throat: front end and half width of that lobe at each height
const THROAT=[[-147,34,30],[-143,43,33],[-139,53,35],[-135,63,36],[-131,72,37],[-127,79,38],[-122.5,84,38.6],[-115,85,39.5],[-108,82,40.5],[-101,72,41.5],[-94,52,42.5]];
const throat=z=>{if(z<THROAT[0][0]||z>-94)return null;for(let i=1;i<THROAT.length;i++)if(z<=THROAT[i][0]){const A=THROAT[i-1],B=THROAT[i],t=(z-A[0])/(B[0]-A[0]);return [mix(A[1],B[1],t),mix(A[2],B[2],t)];}return null;};
// from (0,ax) along (dx,df) to the edge of the ellipse round (0,10)
const lobe=(ax,dx,df,F,W)=>{const b=F-10,p=ax-10;const A=(dx/W)**2+(df/b)**2,B=2*p*df/(b*b),C=p*p/(b*b)-1;const D=B*B-4*A*C;return D<0?0:Math.max(0,(-B+Math.sqrt(D))/(2*A));};
const smax=(a,b,k)=>{const h=k-Math.abs(a-b);return h<=0?Math.max(a,b):Math.max(a,b)+h*h/(4*k);};
function skullSource(segs=72){const Z=[-172,-155,-147,-143,-139,-135,-131,-127];for(let z=-122.5;z<30;z+=6.95)Z.push(z);for(const z of [36,56,76,92,102,109,112.6])Z.push(z);
  // the underside of the jaw does not end in a shelf, it runs down into the neck
  const n=180,R=[];let shelf=null;for(const z of [-122.5,...Z]){const top=!shelf;const t=clamp((-30-z)/170,0,1.4),cf=mix(-13,-34,t),a=mix(49,55,t)-.2,b=mix(50,58,t)-.2;const low=sstep(-104,-128,z),nk=1-sstep(-96,-78,z);const ax=z<-60?mix(cf,-4,sstep(-100,-60,z)):-4;const ring=[],rs=[];
    for(let i=0;i<n;i++){const th=2*Math.PI*i/n+Math.PI;const dx=Math.sin(th),df=Math.cos(th);let r=130;if(z<-125)r=0;else for(let k=0;k<600;k++){const d=base(dx*r,ax+df*r,Math.max(z,-146));if(d<.004)break;r-=d*.7;if(r<3)break;}
      // cords of the neck and the larynx
      if(nk>0){const at=Math.abs(((th+Math.PI)%(2*Math.PI))-Math.PI)*180/Math.PI;let q=1/Math.hypot(dx/a,df/b)+low*(2.6*bump(at,34-.18*(z+130),9)-2.2*bump(at,18,8)-1.6*bump(at,56,12)+2.4*bump(at,0,8)*Math.exp(-(((z+134)/13)**2)));
        const x=dx*q,f=cf+df*q;const r2=Math.hypot(x,f-ax);r=z<-125?r2:Math.max(r,r2*nk);const u=throat(z);if(u)r=smax(r,lobe(ax,dx,df,...u),6);}
      const f=ax+df*r,c=cover(z);let back=9*sstep(c+3,c+22,f)*sstep(-126,-118,z);if(z>34)back=Math.max(back,1.2);if(z>-10)back=Math.max(back,sstep(-10,34,z)*.9);back=Math.max(back,11*Math.exp(-Math.pow(((f-6)/12)**2+((z+17)/15)**2,2)));r-=back;
      if(shelf&&z<-125)r=smax(r,shelf[i]-1.6*(-122.5-z),5);rs.push(r);ring.push([dx*r,ax+df*r]);}
    if(top){shelf=rs;continue;}
    R.push(`(${n2(z)},[${ring.map(p=>`(${n2(p[0])},${n2(-p[1])})`).join(',')}])`);}
  return `skull=loft([${R.join(',\n')}],segs=${segs})|smooth(angle=60)\n`;}
return {skullSource};})();

// ====================================================================================================
// 10. CLOTHES AND SOCLE
// A curved piece of stone as one Sculta expression. Its points are unrolled round an axis (or seen along one direction) into a slab:
// across in ten-thousandths of a radian, up in tenths. Laid down like that, the two walls of a sheet are clean shifts of one another;
// the lower wall is cut off at the floor, the slab is rolled up again. R = {axis:'x'|'z', c:[..], floor} or {axis:'flat', S, d, floor}
const SLAB=(()=>{const hyp=Math.hypot;const f5=v=>String(+v.toFixed(5));
const flatDir=(S,deg)=>{const a=deg*Math.PI/180;return [S*Math.cos(a),Math.sin(a),0];};
// where a point lies in the slab
function unroll(R,x,f,z){if(R.axis==='x'){const df=f-R.c[0],dz=z-R.c[1];let a=Math.atan2(dz,df);if(a<-Math.PI/2)a+=2*Math.PI;const h=hyp(df,dz);return [-a,x/h,h];}
  if(R.axis==='z'){const df=f-R.c[0];let a=Math.atan2(x,df);if(R.back){a=a-Math.PI;if(a<-Math.PI)a+=2*Math.PI;}const h=hyp(x,df);return [a,(z-R.c[1])/h,h];}
  return [R.d[1]*x-R.d[0]*f,z,x*R.d[0]+f*R.d[1]];}
// the line of sight through a point of the skin, as a unit vector
const sight=(R,p)=>{const d=R.axis==='flat'?R.d:[p[0],p[1]-R.c[0],p[2]-R.c[1]];const l=hyp(...d);return d.map(v=>v/l);};
function slabSource(name,{nu,nj,pos},R,o={}){const n=nu*nj;const A=new Float64Array(n),T=new Float64Array(n),H=new Float64Array(n);let a0=1e9,a1=-1e9,t0=1e9,t1=-1e9,h1=0;
  for(let q=0;q<n;q++){const [a,t,h]=unroll(R,pos[q*3],pos[q*3+1],pos[q*3+2]);A[q]=a;T[q]=t;H[q]=h;a0=Math.min(a0,a);a1=Math.max(a1,a);t0=Math.min(t0,t);t1=Math.max(t1,t);h1=Math.max(h1,h);}
  const flat=R.axis==='flat',K=flat?100:1e4;const X=q=>Math.round((A[q]-a0)*K),Y=q=>Math.round((T[q]-t0)*K);
  const area=(a,b,c)=>(X(b)-X(a))*(Y(c)-Y(a))-(X(c)-X(a))*(Y(b)-Y(a));let up=0,down=0;const tri=fn=>{for(let j=0;j<nj-1;j++)for(let i=0;i<nu-1;i++){const a=j*nu+i,b=a+1,c=a+nu,d=c+1;fn(area(a,b,d),j,i);fn(area(a,d,c),j,i);}};tri(v=>v>0?up++:down++);
  const flip=down>up,bad=[];tri((v,j,i)=>{if((v>0)===flip||v===0)bad.push([j,i]);});
  const fl=R.floor,th=Math.ceil(12*(h1-fl))/100;const rows=[];for(let j=0;j<nj;j++){const r=[];for(let i=0;i<nu;i++){const q=j*nu+i;r.push(`(${X(q)},${Y(q)},${f5(H[q]/10-th/2)})`);}if(flip)r.reverse();rows.push('['+r.join(',')+']');}
  // the bend splits the triangles of a small mesh; so the pieces that are rolled up are thinned out afterwards
  const roll=R.axis!=='flat';const thin=(low,high)=>o.faces&&!roll?`|scale(.01,.01,${low})|decimate(faces=${o.faces})|scale(1,1,${high})`:`|scale(.01,.01,${low*high})`;const lo=o.low||1;
  let s=`${name}=sheet([${rows.join(',\n')}],t=${th})|bisect(normal=(0,0,1),offset=${f5(fl/10)},clear_inner=true)`+thin(lo,10/lo);
  const end=`${o.faces&&roll?`|decimate(faces=${o.faces})`:''}${o.then||''}|smooth(angle=${o.smooth||180})\n`;
  if(flat)return {bad,src:s+`|move(${f5(a0)},${f5(t0)},0)|rot(90,0,${f5(Math.atan2(R.d[0],R.d[1])*180/Math.PI)})`+end};
  const w=a1-a0,m=(a0+a1)/2,rm=(fl+h1)/2;const c=[];for(const h of [fl,h1])for(const t of [t0,t1])for(const x of [w*rm/2,-w*rm/2])c.push(`(${f5(x)},${f5(h*t)},${f5(-h)})`);
  const turn=R.axis==='x'?`rot(180,${f5(-m*180/Math.PI-90)},90)|move(0,${-R.c[0]},${R.c[1]})`:`rot(90,0,${f5((R.back?0:180)+m*180/Math.PI)})|move(0,${-R.c[0]},${R.c[1]})`;
  return {bad,src:s+`|deform("lattice",corners=[${c.join(',')}])|deform("bend",axis=x,angle=${f5(w*180/Math.PI)})|${turn}`+end};}
return {slabSource};})();
// The clothed bust. x his left, f forward, z up; the whole of it is turned a little against the head (TURN).
const CLOTHES=(()=>{const {clamp,mix,sstep,spline}=HEAD,{noise}=PAINT,{slabSource}=SLAB;
const hyp=Math.hypot,PI=Math.PI,exp=Math.exp;const n2=v=>String(+v.toFixed(2));
const P3=p=>`(${n2(p[0])},${n2(-p[1])},${n2(p[2])})`;const rows=R=>'['+R.map(r=>'['+r.map(P3).join(',')+']').join(',\n')+']';
const g1=(d,w)=>exp(-(d/w)*(d/w));const mirror=r=>r.map(p=>[-p[0],p[1],p[2]]);
const TURN={deg:-9,f:-28};const UP=8;const turn=`|move(0,${TURN.f},0)|rot(0,0,${TURN.deg})|move(0,${-TURN.f},${UP})`;
// ---- level sections of the coat: z, half width, front depth, back depth, centre, squareness
const T=[[-335,120,40,40,-26,2.1],[-300,146,64,64,-27,2.2],[-286,152,76,72,-28,2.25],[-268,158,85,80,-30,2.3],[-248,162,90,86,-32,2.32],[-228,164,91,88,-34,2.32],[-212,162,88,88,-35,2.28],[-200,157,82,86,-35,2.2],[-190,148,76,83,-35,2.12],[-180,134,70,79,-34,2.02],[-170,114,64,74,-33,1.95],[-160,91,58,68,-32,1.92],[-150,70,54,61,-31,1.95],[-140,56,50,56,-30,2],[-125,52,48,53,-28,2]];
const tz=T.map(t=>t[0]);const [fa,fb,fk,fc,fn]=[1,2,3,4,5].map(i=>spline(tz,T.map(t=>t[i])));const secAt=z=>[fa(z),fb(z),fk(z),fc(z),fn(z)];
function radius(x,f,z){const [a,b,k,c,n]=secAt(clamp(z,-335,-125));const df=f-c,l=hyp(x,df)||1e-6;const s=Math.abs(x)/l/a,q=Math.abs(df)/l/(df>0?b:k);return [Math.pow(Math.pow(s,n)+Math.pow(q,n),-1/n),l,c];}
const inside=(x,f,z)=>{const [r,l]=radius(x,f,z);return l-r;};const O=[0,-32,-232];
function cast(p){const d=[p[0]-O[0],p[1]-O[1],p[2]-O[2]];const L=hyp(...d);const u=d.map(v=>v/L);let a=0,b=260;for(let i=0;i<34;i++){const m=(a+b)/2;const q=O.map((o,k)=>o+u[k]*m);if(q[2]>-126||inside(...q)>0)b=m;else a=m;}return O.map((o,k)=>o+u[k]*a);}
function normalAt(p){const e=1.2;const g=[0,1,2].map(k=>{const q=[...p],r=[...p];q[k]+=e;r[k]-=e;return inside(...q)-inside(...r);});const l=hyp(...g)||1;return g.map(v=>v/l);}
const frontF=(x,z)=>{const [a,b,k,c,n]=secAt(z);return c+b*Math.pow(Math.max(0,1-Math.pow(Math.abs(x)/a,n)),1/n);};
const on=p=>p.length===2?[p[0],frontF(p[0],p[1]),p[1]]:cast(p);const lift=(p,o)=>{const n=normalAt(p);return p.map((v,k)=>v+n[k]*o);};
const cat3=(L,m)=>{const out=[],N=L.length,g=i=>L[clamp(i,0,N-1)];for(let i=0;i<N-1;i++)for(let j=0;j<m;j++){const t=j/m,a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);out.push(b.map((_,k)=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));}out.push(L[N-1]);return out;};
// the line along which the bust is cut, seen from the front (his left half)
const CUT=[[0,-300],[46,-300],[70,-297],[94,-290],[117,-279],[136,-265],[150,-249],[158.5,-234],[162,-219],[240,-204],[240,-60],[0,-60]];
const cutZ=x=>{const X=Math.abs(x);for(let i=0;i<CUT.length-3;i++)if(X<=CUT[i+1][0])return mix(CUT[i][1],CUT[i+1][1],(X-CUT[i][0])/(CUT[i+1][0]-CUT[i][0]));return -204;};
const CORE=CUT.map(([x,z],i)=>i>7?[x,z]:[x*.985,z+2.2+.6*sstep(0,120,x)]);const corePoly=[...CORE,...CORE.slice(1,-1).reverse().map(p=>[-p[0],p[1]])];
function core(){const Z=[];for(let z=-325;z<=-138;z+=6)Z.push(z);return `core=loft([${Z.map(z=>{const [a,b,k,c]=secAt(z);const r=[];for(let i=0;i<120;i++){const th=2*PI*i/120,sx=Math.sin(th),cf=-Math.cos(th);const [q]=radius(sx,c+cf,z);const x=sx*q;const e=mix(xRoll(z)+6,xRoll(z)-17,sstep(-190,-172,z));const d=5.5+13*(c+cf*q>c?1-sstep(e,e+12,Math.abs(x)):0);r.push(`(${n2(sx*(q-d))},${n2(-(c+cf*(q-d)))})`);}return `(${z},[${r.join(',')}])`;}).join(',\n')}],segs=80)|intersect(extrude2d([${corePoly.map(p=>`(${n2(p[0])},${n2(p[1])})`).join(',')}],-260,260)|rot(90,0,0))|decimate(faces=1300)|smooth(angle=30)${turn}\n`;}
// ---- roll line and outer edge of lapel and collar in one, from below the hem up round the neck to the nape (his left side)
const ROLL=[[17,-300],[24,-284],[31,-262],[38,-238],[45,-214],[52,-192],[59,-174],[66,0,-157],[69,-26,-147],[62,-55,-137],[43,-78,-130],[21,-89,-127],[0,-92,-126]];
const EDGE=[[52,-300],[66,-284],[82,-263],[95,-241],[103,-221],[106,-209],[84,-194.5],[99,-181],[103,8,-170],[103,-20,-164],[95,-48,-157],[72,-78,-150],[46,-95,-146],[23,-103,-144],[0,-106,-143]];
const EPAR=[0,.08,.17,.265,.35,.42,.445,.48,.55,.61,.69,.79,.87,.935,1];
const zx=(P,z)=>{for(let i=0;i<P.length-1;i++)if(P[i+1].length===3||z<=P[i+1][1]){if(P[i+1].length===3)return P[i][0];const t=clamp((z-P[i][1])/(P[i+1][1]-P[i][1]),0,1);return mix(P[i][0],P[i+1][0],t);}return 58;};const xRoll=z=>zx(ROLL,z);
const RC={axis:'z',c:[-32,-232],floor:25,back:true};
// push a point of the coat's skin out along the line of sight from the middle of the chest
const push=(p,o)=>{const n=normalAt(p),s=[p[0]-O[0],p[1]-O[1],p[2]-O[2]],l=hyp(...s);const cs=Math.max(.6,(n[0]*s[0]+n[1]*s[1]+n[2]*s[2])/l);return p.map((v,k)=>v+s[k]/l*o/cs);};
const CORNER=new Set([0,5,6,7]);
function pair(m){const R=cat3(ROLL.map(on),12),ek=EDGE.map(on);const out=[[],[]];const len=[0];for(let i=1;i<R.length;i++)len.push(len[i-1]+hyp(...R[i].map((v,k)=>v-R[i-1][k])));const at=s=>{const q=s*len[len.length-1];let i=0;while(i<len.length-2&&len[i+1]<q)i++;const t=(q-len[i])/(len[i+1]-len[i]||1);return R[i].map((v,k)=>mix(v,R[i+1][k],t));};
  const N=ek.length;let seam=0;for(let i=0;i<N-1;i++){const k=Math.max(1,Math.round((EPAR[i+1]-EPAR[i])*m));if(i===6)seam=out[0].length;const ts=Array.from({length:k},(_,j)=>j/k);if(i===5)ts.push(.86);if(i===6)ts.splice(1,0,.14);for(const t of ts){const a=CORNER.has(i)?ek[i]:ek[Math.max(0,i-1)],d=CORNER.has(i+1)?ek[i+1]:ek[Math.min(N-1,i+2)],b=ek[i],c=ek[i+1];const e=b.map((_,q)=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t*t*t));out[0].push(at(mix(EPAR[i],EPAR[i+1],t)));out[1].push(e);}}
  out[0].push(at(1));out[1].push(ek[N-1]);out.push(seam);return out;}
const ROLLP=[[2.8,-7.4],[1.1,-3.2],[.3,.6],[.25,3.4],[1.1,5.9],[2.7,7.6],[4.8,8.4]];
// the lower end of a line of points is cut off level with the hem and closed
const hem=(L,zc)=>{let m=0,x=0;if(L[0][2]>zc){x=1;const u=(L[0][2]-zc+.5)/(L[1][2]-L[0][2]);L=[L[0].map((v,k)=>v+(v-L[1][k])*u),...L];}for(let i=0;i<L.length&&i<30;i++)if(L[i][2]<zc)m=i+1;const t=m?(zc-L[m-1][2])/(L[m][2]-L[m-1][2]):0;const A=m?L[m].map((v,k)=>mix(L[m-1][k],v,t)):L[0];const e=m+3,seg=[A,...L.slice(Math.max(m,1),e+1)];const c=[0];for(let i=1;i<seg.length;i++)c.push(c[i-1]+hyp(...seg[i].map((v,k)=>v-seg[i-1][k])));const n=e+1-x,o=[];for(let i=0;i<n;i++){const s=c[c.length-1]*i/(n-1);let q=0;while(q<c.length-2&&c[q+1]<s)q++;const u=clamp((s-c[q])/(c[q+1]-c[q]||1),0,1);o.push(seg[q].map((v,k)=>mix(v,seg[q+1][k],u)));}
  return [o[0],...o,...L.slice(e+1)];};
const SEAM=.8;
function lapels(){const [r,e,seam]=pair(92);const half=[];const put=fn=>half.push(hem(r.map((p,i)=>{const L=hyp(...e[i].map((v,k)=>v-p[k]))||1;const [d,h]=fn(L,i);return push(cast(p.map((v,k)=>mix(v,e[i][k],d/L))),h);}),-300.4));
  for(const [d,h] of ROLLP)put(L=>[d,h]);for(const t of [.15,.31,.48,.65,.82,.925,1])put((L,i)=>[mix(4.8,L,t),mix(8.4,2.9,Math.pow(t,.65))+.9*Math.sin(PI*t)-(t===.925?.25:0)+.5*noise(i*.11,t*3,7)*Math.sin(PI*t)-(i===seam?SEAM*sstep(.05,.3,t)*(1-.6*sstep(.8,.95,t)):0)]);put(L=>[L+.3,-.9]);
  const N=half.length-1,a=half[0][1],b=half[N][1];half.forEach((row,k)=>{const t=k/N;row[0]=[mix(a[0]+3,b[0]-2.2,t),mix(a[1]+1.6,b[1]-1.4,t),a[2]];});
  return half.map(row=>[...row,...mirror(row).reverse().slice(1)]);}
// ---- the cloth: folds [points, height, width, softness of the far side], valleys are negative. Drawn for his left, with changes for the right
const FOLD=[
 [[[127,18,-214],[112,34,-226],[92,46,-243],[70,55,-262]],4.6,8.5],[[[129,14,-229],[112,35,-250],[95,45,-271],[80,46,-292]],3.8,8.5],[[[132,10,-250],[122,28,-268],[110,34,-286]],1.6,8],
 [[[116,2,-181],[120,24,-198],[112,40,-216],[98,48,-230]],2.0,8],
 [[[143,18,-216],[154,-2,-232],[158,-22,-250]],2.6,8.5],[[[141,20,-240],[150,4,-254],[150,-14,-268]],1.3,7],[[[146,-60,-206],[158,-40,-222],[160,-18,-236]],2.2,8.5],
 [[[132,-78,-212],[112,-98,-228],[88,-110,-250],[70,-112,-280]],4.2,9.5],[[[118,-86,-200],[94,-106,-214],[66,-117,-234],[44,-120,-262]],3.2,9.5],[[[136,-76,-238],[118,-92,-262],[100,-96,-288]],2.4,8.5],
 [[[60,-100,-184],[36,-113,-190],[0,-118,-191]],2.6,7.5],
];
const RIGHT={0:[.8,-4],1:[1.15,5],2:[.8,2],3:[1.2,-3],4:[.8,4],5:[1.2,-5],6:[.9,3],7:[.85,6],8:[1.2,-6],9:[.9,4],10:[1,0]};
const CUTS=[[[[114,-82,-276],[128,-84,-244],[136,-76,-214],[134,-58,-190],[126,-32,-177],[135,-8,-188],[140,14,-206],[134,26,-228],[126,24,-252],[118,16,-276]],1.7,2.3],[[[70,-34,-150],[98,-36,-163],[121,-33,-174.5]],1.0,1.7]];
function field(){const L=[];const near=(pts)=>{const c=cat3(pts.map(cast),7),n=c.map(normalAt);const s=[0];for(let i=1;i<c.length;i++)s.push(s[i-1]+hyp(...c[i].map((v,k)=>v-c[i-1][k])));const len=s[s.length-1];let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const p of c)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}
    return (p,R)=>{for(let k=0;k<3;k++)if(p[k]<lo[k]-R||p[k]>hi[k]+R)return null;let m=1e9,u=0,b=0;for(let i=0;i<c.length-1;i++){const a=c[i],d=c[i+1];const e=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],w=[p[0]-a[0],p[1]-a[1],p[2]-a[2]];const t=clamp((w[0]*e[0]+w[1]*e[1]+w[2]*e[2])/(e[0]**2+e[1]**2+e[2]**2||1),0,1);const r=[w[0]-e[0]*t,w[1]-e[1]*t,w[2]-e[2]*t],q=hyp(...r);if(q<m){m=q;u=(s[i]+(s[i+1]-s[i])*t)/len;const v=n[i];b=(r[0]*(e[1]*v[2]-e[2]*v[1])+r[1]*(e[2]*v[0]-e[0]*v[2])+r[2]*(e[0]*v[1]-e[1]*v[0]))>0?1:-1;}}return m<R?[m,u,b]:null;};};
  for(const S of [1,-1]){FOLD.forEach(([p,h,w],i)=>{if(S<0&&i===10)return;const [q,dz]=S<0?RIGHT[i]:[1,0];const pts=(i===10?[...p,...mirror(p).reverse().slice(1)]:p).map((v,k)=>[v[0]*S,v[1],v[2]+dz*(k-1)*.6]);const N=near(pts);L.push(P=>{const r=N(P,w*3.2);if(!r)return 0;const u=r[0]*r[2]*S/w;const e=sstep(0,.28,r[1])*(1-sstep(.5,1,r[1]));return h*q*e*((u>0?exp(-Math.pow(u/.62,2)):exp(-Math.pow(-u/1.25,1.7)))-.42*g1(u-1.25,.62));});});
    {const N=CUTS.map(([p,h,w])=>[near(p.map(v=>[v[0]*S,v[1],v[2]])),h,w]);L.push(P=>{let m=16,v=0;N.forEach(([n,h,w])=>{const r=n(P,16);if(r&&r[0]<m){m=r[0];v=-h*exp(-Math.pow(m/w,1.7))+.75*g1(m-6,3.8)*(.6+.5*noise(P[0]*.16,P[1]*.16,P[2]*.16));}});return v;});}}
  const N=near([[0,-96,-150],[0,-118,-190],[0,-122,-230],[0,-112,-270],[0,-90,-310]]);L.push(P=>{const r=N(P,8);return r?-1.3*exp(-Math.pow(r[0]/1.4,1.5)):0;});return L;}
function coat(S,F,faces=4250){const nu=290,nz=150,z0=-318,z1=-139,NL=180;
  // points at equal steps round the ring at every level, from one front edge round the back to the other
  const LV=[];for(let l=0;l<=NL;l++){const z=mix(z0,z1,l/NL);const c=secAt(z)[3],a=secAt(z)[0];const xe=Math.min(xRoll(z)+5,.93*a);const the=PI-Math.atan2(xe,frontF(xe,z)-c);const m=400,cum=[0],TH=[];let pv=null;
    for(let i=0;i<=m;i++){const th=S*(-.012+(the+.012)*i/m);const sx=Math.sin(th),cf=-Math.cos(th);const [r]=radius(sx,c+cf,z);const p=[sx*r,c+cf*r];if(i)cum.push(cum[i-1]+hyp(p[0]-pv[0],p[1]-pv[1]));pv=p;TH.push(th);}
    const o=new Float64Array(nu);let q=0;for(let i=0;i<nu;i++){const w=cum[m]*i/(nu-1);while(q<m-1&&cum[q+1]<w)q++;o[i]=mix(TH[q],TH[q+1],clamp((w-cum[q])/(cum[q+1]-cum[q]||1),0,1));}LV.push(o);}
  const at=(i,z)=>{const l=clamp((z-z0)/(z1-z0)*NL,0,NL-1e-6),k=l|0;const th=mix(LV[k][i],LV[k+1][i],l-k);const c=secAt(z)[3];const sx=Math.sin(th),cf=-Math.cos(th);const [r]=radius(sx,c+cf,z);return [sx*r,c+cf*r,z];};
  // the upper edge hides under the collar
  const RZ=cat3(ROLL.map(on),10).map(p=>[Math.atan2(p[0],p[1]-O[1]),p[2]]);const zTop=p=>{const a=Math.atan2(Math.abs(p[0]),p[1]-O[1]);if(a<=RZ[0][0])return RZ[0][1];for(let i=1;i<RZ.length;i++)if(a<=RZ[i][0])return mix(RZ[i-1][1],RZ[i][1],(a-RZ[i-1][0])/(RZ[i][0]-RZ[i-1][0]||1));return RZ[RZ.length-1][1];};
  let low=Array.from({length:nu},(_,i)=>{let lo=z0,hi=-200;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(m<cutZ(at(i,m)[0]))lo=m;else hi=m;}return lo;});for(let r=0;r<160;r++)low=low.map((v,i)=>i&&i<nu-1?(low[i-1]+2*v+low[i+1])/4:v);
  const pos=new Float32Array(nu*nz*3);for(let i=0;i<nu;i++){let top=-190;while(top<z1&&top<zTop(at(i,top))-4.5)top+=.5;const lo=low[i];
    for(let j=0;j<nz;j++){const z=mix(lo,top,j/(nz-1));const p=at(i,z);let d=.55*noise(p[0]*.045+3,p[1]*.045,p[2]*.045);for(const f of F)d+=f(p);d*=mix(.35,1,sstep(0,16,z-lo));
      const s=[p[0]-O[0],p[1]-O[1],p[2]-O[2]],l=hyp(...s);const n=normalAt(p);const cs=Math.max(.6,(n[0]*s[0]+n[1]*s[1]+n[2]*s[2])/l);d=clamp(d,-5,9)/cs;const k3=(j*nu+i)*3;for(let c2=0;c2<3;c2++)pos[k3+c2]=p[c2]+s[c2]/l*d;}}
  return slabSource(S>0?'coat_left':'coat_right',{nu,nj:nz,pos},RC,{faces,low:1,smooth:60,then:turn});}
// ---- what shows between the lapels: shirt, waistcoat, collar, tie
const VEE=[[0,-240],[13.5,-220],[26,-202],[37,-185],[46,-170],[52,-155]];const zV=x=>{const X=Math.abs(x);for(let i=0;i<VEE.length-1;i++)if(X<=VEE[i+1][0]){const t=(X-VEE[i][0])/(VEE[i+1][0]-VEE[i][0]);return mix(VEE[i][1],VEE[i+1][1],t);}return -155;};
const front=(name,R,o)=>{const nu=R[0].length,nj=R.length;const pos=new Float32Array(nu*nj*3);R.forEach((q,j)=>q.forEach((p,i)=>pos.set(p,(j*nu+i)*3)));return slabSource(name,{nu,nj,pos},{axis:'flat',S:1,d:[0,1,0],floor:4},{low:1,smooth:50,then:turn,...o});};
const fwd=(p,o)=>[p[0],p[1]+o/Math.max(.6,normalAt(p)[1]),p[2]];
function vest(faces){const R=[];const nu=61;const V=[0,.012,.03,.05,.068,.085,.12];for(let v=.17;v<1.001;v+=.052)V.push(Math.min(1,v));for(const v of V){const row=[];for(let i=0;i<nu;i++){const u=i/(nu-1)*2-1;const zt=zV(u*52);const zz0=mix(zt,-299.7,v);const x=u*Math.min(54,xRoll(zz0)+11);const z=mix(zV(x),-299.7,v);const X=Math.abs(x+1);
      let d=-6.4;d-=.95*g1(v-.058,.014);d+=1.5*(1-sstep(5.5,6.6,X))*sstep(.07,.09,v);d-=.9*g1(X-6.6,.9)*sstep(.07,.1,v);for(const [zb] of BTN)d+=1.1*Math.sin((z-zb)*.34)*g1(z-zb,9)*sstep(8,16,X)*(1-sstep(24,46,X));d+=.8*noise(x*.05,z*.05,2);row.push(fwd([x,frontF(x,z),z],d));}R.push(row);}return front('waistcoat',R,{faces});}
const BTN=[[-252],[-270],[-288]];
function shirt(faces){const R=[];for(let j=0;j<12;j++){const z=mix(-146,-252,j/11);const row=[];for(let i=0;i<53;i++){const x=(i/52*2-1)*62;const f=(X=>frontF(X,Math.min(z,-150)))(x);const pl=((Math.abs(x)-9)/6.4);const fr=pl-Math.floor(pl);let d=-11.5;if(Math.abs(x)>9&&Math.abs(x)<42)d+=1.3*(1-fr)*Math.min(1,fr*6);d+=1.2*(1-sstep(7,8.4,Math.abs(x)));row.push(fwd([x,f,z],d));}R.push(row);}return front('shirt',R,{faces});}
function shirtCollar(){const R=[];const nu=73;const prof=[[2.0,-26,0],[2.4,-14,0],[2.8,-5,0],[3.4,-1,0],[4.8,.6,0],[6.6,.2,0],[7.8,-2.5,0],[8.6,-8,.25],[9.4,-15,.5],[10.6,-22,.75],[12.4,-29,1]];
  for(const [dr,dz,ft] of prof){const row=[];for(let i=0;i<nu;i++){const s=i/(nu-1)*2-1;const as=Math.abs(s);const th=PI-PI*s*.93;const fr=sstep(.62,1,as);const zt=mix(-107,-146,sstep(.1,1,as));const z=zt+dz*(dz<-6?mix(.95,.9,fr):1);
      const t=clamp((-30-z)/170,0,1.4),cf=mix(-13,-34,t),a=mix(49,55,t),b=mix(50,58,t);const flare=ft*(-3.6+14*fr);const spread=ft*fr*.16*Math.sign(s);const T2=th+spread;const r=1/hyp(Math.sin(T2)/(a+dr+flare),Math.cos(T2)/(b+dr+flare));row.push([Math.sin(T2)*r,cf+Math.cos(T2)*r,z]);}R.push(row);}return R;}
// a wing of the bow tie: level sections from the knot outwards, gathered at the knot, folded over and rounded at the end
function wing(o){const S=[];const n=40;for(const t of [0,.08,.17,.27,.38,.5,.61,.71,.8,.87,.925,.965,.99,1]){const L=o.L*t;const c=Math.max(0,(t-.62)/.38);const h=mix(6,o.h,Math.pow(sstep(0,.8,t),.8))*(1-.17*Math.pow(Math.max(0,(t-.8)/.2),2.4)),d=Math.max(.7,mix(5.4,o.d,sstep(0,.45,t))*Math.sqrt(Math.max(0,1-Math.pow(c,2.3))));const ring=[];for(let i=0;i<n;i++){const a=2*PI*i/n;const g=1-sstep(.25,1,t);const pl=1+(.22*Math.cos(3*a+o.p)+.13*Math.cos(5*a+1))*g+.07*Math.cos(2*a+t*4)*(1-c);const dent=1-.30*exp(-Math.pow((Math.sin(a)-.15)/.36,2))*sstep(.1,.5,t)*(1-c*.6);ring.push([Math.cos(a)*d*pl*dent,Math.sin(a)*h*(1+.05*Math.cos(3*a+t*3))]);}S.push(`(${n2(L)},[${ring.map(p=>`(${n2(p[0])},${n2(p[1])})`).join(',')}])`);}return S.join(',\n');}
const TIE={f:47,z:-160};
const wingSrc=(name,S,o)=>`${name}=loft([${wing(o)}],segs=40)|rot(${S>0?`90,${o.droop},${90-o.back}`:`90,${-o.droop},${-90+o.back}`})|move(${S*2},${-TIE.f},${TIE.z})|smooth(angle=50)${turn}\n`;
function band(){const R=[];const nu=27;for(const [dr,dz] of [[3.4,-19.5],[5.6,-19],[7.0,-16.5],[7.5,-13],[6.7,-11.2],[7.6,-9],[7.8,-5.5],[7.0,-2.4],[5.2,-.8],[3.2,-1]]){const row=[];for(let i=0;i<nu;i++){const th=(i/(nu-1)*2-1)*.62;const z=-149+dz+1.2*Math.sin(th*3+dz*.2)*(1-Math.abs(th));const t=clamp((-30-z)/170,0,1.4),cf=mix(-13,-34,t),a=mix(49,55,t),b=mix(50,58,t);const r=1/hyp(Math.sin(th)/(a+dr),Math.cos(th)/(b+dr));row.push([Math.sin(th)*r,cf+Math.cos(th)*r,z]);}R.push(row);}return R;}
// the knot: a short turn of cloth, pleated
const knot=()=>{const S=[];for(const [z,r] of [[-9.8,4.4],[-8.2,6.5],[-4.6,7.9],[.2,8.4],[5,7.8],[8.4,6.3],[9.8,4.2]]){const ring=[];for(let i=0;i<36;i++){const a=2*PI*i/36,q=r*(1+.075*Math.cos(4*a+.7+z*.13)+.05*Math.cos(7*a-z*.1));ring.push(`(${n2(Math.cos(a)*q)},${n2(Math.sin(a)*q*.9)})`);}S.push(`(${z},[${ring.join(',')}])`);}return `tie_knot=loft([${S.join(',')}],segs=36)|rot(0,7,0)|move(0,${-TIE.f-2},${TIE.z})|smooth(angle=60)${turn}\n`;};
function tails(S){const R=[];const n=11,m=15;for(let i=0;i<m;i++){const t=i/(m-1);const row=[];for(let j=0;j<n;j++){const u=j/(n-1)*2-1;const w=mix(4.5,S>0?11:9.6,sstep(0,.8,t));const x=S*(3+t*(S>0?14:8))+u*w;const z=TIE.z-3-t*(S>0?48:38)+u*S*3*sstep(.6,1,t);const f=mix(TIE.f+1,frontF(x,Math.min(z,-172))-2.5,sstep(0,.45,t))+2.3*Math.cos(u*2.4+S)*(1-.3*t)+1.4*Math.sin(t*6+S);row.push([x,f,z]);}R.push(row);}return R;}
// ---- socle and plinth
const BASE={f:-27,s:60,z0:-384,z1:-359,b:2.2};
const SOC=[[0,-240],[24,-240],[28,-280],[34,-294],[42,-298],[45.5,-301],[47,-304.5],[45.5,-308],[41.5,-310.5],[39.5,-311.5],[36.5,-316],[34.6,-322],[34.8,-329],[37.5,-336],[42.5,-341],[46.5,-343],[47,-344.5],[51.5,-346],[54,-349.5],[53.5,-353.5],[51.5,-356],[54.5,-356.8],[55,-360],[0,-360]];
function clothesSource(want,o={}){const s={};const sheet=(n,R,t,x='')=>`${n}=sheet(${rows(R)},t=${t})${x}|smooth(angle=50)${turn}\n`;
  const say=(n,c)=>{if(c.bad.length)console.log(n+' folded',c.bad.length,c.bad.slice(0,6).join(' '));s[n]=c.src;};if(want('coat')){const F=field();say('coat_left',coat(1,F,o.coat));say('coat_right',coat(-1,F,o.coat));}if(want('core'))s.core=core();if(want('lapels'))s.lapels=sheet('lapels',lapels(),.8,`|decimate(faces=${o.lapels||4900})`);
  if(want('waistcoat'))say('waistcoat',vest(o.waistcoat||2100));
  if(want('shirt'))say('shirt',shirt(o.shirt||1100));if(want('collar'))s.collar=sheet('collar',shirtCollar(),2.4,`|decimate(faces=${o.collar||1500})`);
  if(want('tie')){s.tie=wingSrc('tie_left',1,{L:46,h:15,d:8.5,p:1,droop:9,back:24})+wingSrc('tie_right',-1,{L:42,h:13.5,d:8,p:2.4,droop:17,back:26})+knot()+sheet('tie_band',band(),1)+sheet('tie_end_left',tails(1),2.2)+sheet('tie_end_right',tails(-1),2.2);}
  if(want('buttons'))s.buttons=BTN.map(([z],i)=>{const p=lift([-1.2,frontF(-1.2,z),z],-3.4);return `button_${i+1}=revolve([(0,3.1),(1.6,3.0),(3.2,2.4),(4.1,2.7),(4.9,2.5),(5.5,1.4),(5.5,-1.5),(0,-1.5)],segs=26)|rot(90,0,0)|move(${n2(p[0])},${n2(-p[1])},${n2(p[2])})|smooth(angle=40)${turn}\n`;}).join('');
  if(want('base')){const B=BASE;s.base=`socle=revolve([${SOC.map(p=>`(${p[0]},${p[1]})`).join(',')}],segs=64)|move(0,${-B.f},${UP})|smooth(angle=40)\nplinth=box(${2*B.s},${2*B.s},${B.z1-B.z0})|bevel(all,${B.b})|move(0,${-B.f},${(B.z0+B.z1)/2+UP})|smooth(angle=40)\n`;}
  return s;}
return {clothesSource};})();

// ====================================================================================================
// 11. AT WORK
// what the worker threads do: find the skin along many lines of sight at once
const work=()=>{const {C,MW,MH,lookup}=MAP,{base,clamp,sstep}=HEAD,{ray,fieldRow,VIEW}=RELIEF;const PH=workerData.H;
  const head=(x,f,z)=>base(x,f,z)-lookup(PH,x,f,z);              // the finished skin: the bare form pushed out by the painted map
  const deep=(x,f,z)=>base(x,f,z)+3.6;                           // well inside the bare head
  const ZW=MW/2,ZH=MH/2;const zlook=(Z,x,f,z)=>{const dx=x-C[0],df=f-C[1],dz=z-C[2],r=Math.hypot(dx,df,dz);let u=(Math.atan2(dx,df)+Math.PI)/(2*Math.PI)*ZW-.5,v=Math.acos(clamp(dz/r,-1,1))/Math.PI*ZH-.5;if(u<0)u+=ZW;v=clamp(v,0,ZH-1.001);const i=u|0,j=v|0,a=u-i,b=v-j,i1=(i+1)%ZW;return (Z[j*ZW+i]*(1-a)+Z[j*ZW+i1]*a)*(1-b)+(Z[(j+1)*ZW+i]*(1-a)+Z[(j+1)*ZW+i1]*a)*b;};
  // the skin all round, seen from the middle of the head
  const round=(F,steps,eps,k,{out,W,H},a,b)=>{for(let j=a;j<b;j++)for(let i=0;i<W;i++){const an=(i+.5)/W*2*Math.PI-Math.PI,bb=(j+.5)/H*Math.PI,s=Math.sin(bb);const dx=Math.sin(an)*s,df=Math.cos(an)*s,dz=Math.cos(bb);let t=210;for(let n=0;n<steps;n++){const d=F(C[0]+dx*t,C[1]+df*t,C[2]+dz*t);if(d<eps)break;t-=d*k;if(t<5)break;}const q=(j*W+i)*3;out[q]=C[0]+dx*t;out[q+1]=C[1]+df*t;out[q+2]=C[2]+dz*t;}};
  const cache={};
  parentPort.on('message',({kind,a,b,args})=>{
    if(kind==='map')round(base,120,.003,.78,args,a,b);
    if(kind==='hmap')round(head,400,.01,.6,args,a,b);
    if(kind==='field'){const {P,L,out,name}=args;const l=cache[name]||(cache[name]={...L});for(let j=a;j<b;j++)fieldRow(l,P,2,out,ZW,j);}
    if(kind==='trace'){const {Z,DH,out,G,und,span,grid}=args,nu=grid.nu,over=grid.over??VIEW.over,far=VIEW.far,low=VIEW.floor;const p={at:(i,j)=>{const k=(j*nu+i)*2;return [grid.G[k],grid.G[k+1]];}};const {rise,most}=span;
      for(let j=a;j<b;j++)for(let i=0;i<nu;i++){const [O,D]=ray(p,i,j),L=Math.hypot(...D),q=j*nu+i;const at=(F,h0,eps,it,k)=>{let h=h0;for(let n=0;n<it;n++){const d=F(O[0]+D[0]*h,O[1]+D[1]*h,O[2]+D[2]*h);if(d<eps)return h;h-=Math.max(d*k,.0015)/L;if(h<low)return -1;}return -1;};
        let h=at(head,far,.0025,4000,.7);if(h>=far-1e-6)h=-1;let g=-99;if(h>0)g=zlook(Z,O[0]+D[0]*h,O[1]+D[1]*h,O[2]+D[2]*h);G[q]=g;const ok=h>0&&g>-over;if(ok&&g<-.8){const dead=span.skin+(span.hair-span.skin)*sstep(-1,2.5,zlook(DH,O[0]+D[0]*h,O[1]+D[1]*h,O[2]+D[2]*h));if(g<-dead)h-=Math.min(most,(-g-dead)*rise);}out[q]=ok?h:-1;und[q]=ok?h:at(deep,far,.02,2000,.8);}}
    parentPort.postMessage(1);});};

const carveBust=async()=>{const {Pool,F32,MW,MH}=MAP,t0=Date.now(),log=s=>console.log(((Date.now()-t0)/1000).toFixed(1).padStart(5)+' s  '+s);
  const H=F32(MW*MH),pool=new Pool(new URL(import.meta.url),{H});                    // H = the painted map, shared with the threads
  const P=await SKINMAP.skinMap(pool);SKIN.carve(P,H);log('the head stands, its lines are cut');
  const S={};const relief=await FACE.traceFace(pool,P,H,1.065);S.face=FACE.faceSource(relief,48500);log('the face');
  const Q=F32(MW*MH*3);await pool.run('hmap',MH,{out:Q,W:MW,H:MH});pool.end();
  const cv=new PAINT.Canvas(Q,H),caps=HAIR.caps(cv);for(const [n,c] of Object.entries(caps))S[n]=HAIR.capSource(n,c).src;S.parting=HAIR.partingSource(cv,caps.hair.g.mid);log('hair, beard and brows');
  S.skull=SKULL.skullSource(72);S.eyes=EYES.headSource();Object.assign(S,CLOTHES.clothesSource(()=>true));log('skull, eyes, ears and clothes');
  S.signature='signature=text3d("Claude Opus 5.6",height=8,depth=2.4)|rot(90,0,180)|move(0,86.4,-363.5)|smooth(angle=30)\n';
  const NOTE={face:'the face, a relief seen from the front',skull:'the head beneath the hair, and the neck',hair:'the hair: every line of points is a strand, from the root to the tip',parting:'the skin at the bottom of the parting',beard:'the beard, from one temple round the chin to the other',brow_left:'the eyebrows',eyes:'eyes and ears',shirt:'shirt, collar, tie and waistcoat',core:'the coat',base:'socle and plinth',signature:'the signature, on the back of the plinth'};
  const order=['face','skull','hair','parting','beard','brow_left','brow_right','eyes','shirt','collar','tie','waistcoat','buttons','core','coat_left','coat_right','lapels','base','signature'];
  const src='# Abraham Lincoln, a portrait bust. Millimetres; Z is up and he looks toward -Y. Written by make.mjs\n'+order.map(k=>(NOTE[k]?`# ${NOTE[k]}\n`:'')+S[k]).join('');
  const file=new URL('./bust.sculta',import.meta.url);fs.writeFileSync(file,src);log(`bust.sculta written, ${(src.length/1e6).toFixed(2)} MB`);process.exit(0);};

if(isMainThread)await carveBust();else work();
