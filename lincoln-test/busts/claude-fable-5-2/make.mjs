// make.mjs - writes bust.sculta, the Sculta-Pipe source of the bust. Run: node make.mjs
// This script only computes numbers (grids of points for Sculta's sheet(), sections for loft(), a revolve profile).
// Every mesh is built by Sculta from bust.sculta:  sculta eval --scene --out bust.glb bust.sculta
// Units here are centimetres (written out as metres). x = sitter's left, the face looks to -y, z is up, z = 0 at the chin.
import fs from 'fs';

// ===================== helpers =====================
// small numeric helpers for make.mjs (numbers only; all geometry is built by Sculta)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const G=(d,s)=>Math.exp(-(d*d)/(s*s));
function G2(x,z,cx,cz,sx,sz,rot=0){const c=Math.cos(rot*Math.PI/180),s=Math.sin(rot*Math.PI/180);const dx=x-cx,dz=z-cz;const u=(dx*c+dz*s)/sx,v=(-dx*s+dz*c)/sz;return Math.exp(-(u*u+v*v));}
function smin(a,b,k){const h=clamp(0.5+0.5*(b-a)/k,0,1);return lerp(b,a,h)-k*h*(1-h);}
function smax(a,b,k){return -smin(-a,-b,k);}
function curve(pts0){const pts=[...pts0].sort((a,b)=>a[0]-b[0]);const n=pts.length;const m=new Array(n);
  for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];m[i]=(b[1]-a[1])/((b[0]-a[0])||1);}
  return t=>{if(t<=pts[0][0])return pts[0][1];if(t>=pts[n-1][0])return pts[n-1][1];let i=0;while(pts[i+1][0]<t)i++;
    const h=pts[i+1][0]-pts[i][0],s=(t-pts[i][0])/h;const s2=s*s,s3=s2*s;
    return (2*s3-3*s2+1)*pts[i][1]+(s3-2*s2+s)*h*m[i]+(-2*s3+3*s2)*pts[i+1][1]+(s3-s2)*h*m[i+1];};}
// distance from (x,z) to polyline [[x,z],...]; returns d, t (0..1 by length), sd (signed, + = left of travel direction)
function polyDist(pl,x,z){let best=1e9,bt=0,bs=1;let L=0;const segL=[];for(let i=0;i<pl.length-1;i++){const l=Math.hypot(pl[i+1][0]-pl[i][0],pl[i+1][1]-pl[i][1]);segL.push(l);L+=l;}
  let acc=0;for(let i=0;i<pl.length-1;i++){const ax=pl[i][0],az=pl[i][1],bx=pl[i+1][0],bz=pl[i+1][1];const vx=bx-ax,vz=bz-az;const l2=vx*vx+vz*vz;let u=((x-ax)*vx+(z-az)*vz)/l2;u=clamp(u,0,1);
    const px=ax+u*vx,pz=az+u*vz;const d=Math.hypot(x-px,z-pz);if(d<best){best=d;bt=(acc+u*segL[i])/L;bs=(vx*(z-az)-vz*(x-ax))>=0?1:-1;}acc+=segL[i];}
  return {d:best,t:bt,sd:best*bs};}
// smooth polyline (Catmull-Rom resample) for nicer distance fields
function smoothPoly(pl,n=40){const xs=curve(pl.map((p,i)=>[i,p[0]])),zs=curve(pl.map((p,i)=>[i,p[1]]));const out=[];for(let i=0;i<=n;i++){const t=i/n*(pl.length-1);out.push([xs(t),zs(t)]);}return out;}
// deterministic value noise
function hash(i,j,k){let h=(i*374761393+j*668265263+k*2147483647)^0x5bd1e995;h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return (h>>>0)/4294967295;}
function noise2(x,y,seed=0){const xi=Math.floor(x),yi=Math.floor(y);const fx=x-xi,fy=y-yi;const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const a=hash(xi,yi,seed),b=hash(xi+1,yi,seed),c=hash(xi,yi+1,seed),d=hash(xi+1,yi+1,seed);return lerp(lerp(a,b,u),lerp(c,d,u),v)*2-1;}
function noise3(x,y,z,seed=0){const zi=Math.floor(z),fz=z-zi;const w=fz*fz*(3-2*fz);return lerp(noise2(x+zi*17.3,y+zi*9.1,seed+zi*31),noise2(x+(zi+1)*17.3,y+(zi+1)*9.1,seed+(zi+1)*31),w);}
const f5=v=>{const s=(v*0.01).toFixed(5);return s==='-0.00000'?'0.00000':s;}; // cm -> m
function sheetSrc(name,grid,t,opts=''){ // grid[j][i]=[x,y,z] in cm
  const rows=grid.map(r=>'['+r.map(p=>`(${f5(p[0])},${f5(p[1])},${f5(p[2])})`).join(',')+']');
  return `${name} = sheet([${rows.join(',\n')}], t=${(t*0.01).toFixed(5)}${opts})`;}
function loftSrc(name,secs,segs){ // secs: [[z,[[x,y],...]],...] in cm
  const s=secs.map(([z,pts])=>`(${f5(z)},[${pts.map(p=>`(${f5(p[0])},${f5(p[1])})`).join(',')}])`);
  return `${name} = loft([${s.join(',\n')}], segs=${segs})`;}
// ---- sheet safety: a sheet's two walls can cross where a cell is twisted more than the walls are apart.
const v3={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len:a=>Math.hypot(a[0],a[1],a[2]),norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];}};
function relaxSheet(grid,t,{kappa=0.55,maxIter=60,wrap=false,log=''}={}){
  const M=grid.length,N=grid[0].length;const NC=wrap?N:N-1;
  const cellN=(j,i)=>{const a=grid[j][i],b=grid[j][(i+1)%N],c=grid[j+1][(i+1)%N],d=grid[j+1][i];return v3.cross(v3.sub(c,a),v3.sub(d,b));};
  let bad=0;
  for(let it=0;it<maxIter;it++){
    const cn=[];for(let j=0;j<M-1;j++){cn.push([]);for(let i=0;i<NC;i++)cn[j].push(cellN(j,i));}
    const vn=[];for(let j=0;j<M;j++){vn.push([]);for(let i=0;i<N;i++){let s=[0,0,0];for(const dj of [-1,0])for(const di of [-1,0]){const jj=j+dj;let ii=i+di;if(wrap)ii=(ii+N)%N;if(jj<0||jj>=M-1||ii<0||ii>=NC)continue;s=v3.add(s,v3.norm(cn[jj][ii]));}vn[j].push(v3.norm(s));}}
    const mark=new Set();bad=0;
    for(let j=0;j<M-1;j++)for(let i=0;i<NC;i++){const i1=(i+1)%N;const a=grid[j][i],b=grid[j][i1],c=grid[j+1][i1],d=grid[j+1][i];const Nn=v3.norm(cn[j][i]);
      const tau=[(a[0]+c[0]-b[0]-d[0])/2,(a[1]+c[1]-b[1]-d[1])/2,(a[2]+c[2]-b[2]-d[2])/2];
      const sep=t*Math.min(v3.dot(vn[j][i],Nn),v3.dot(vn[j][i1],Nn),v3.dot(vn[j+1][i1],Nn),v3.dot(vn[j+1][i],Nn));
      if(Math.abs(v3.dot(tau,Nn))>kappa*sep){bad++;mark.add(j*N+i);mark.add(j*N+i1);mark.add((j+1)*N+i1);mark.add((j+1)*N+i);}}
    if(it===0&&log)console.log(log,'twisted cells at start:',bad);
    if(!bad)break;
    const upd=[];for(const k of mark){const j=Math.floor(k/N),i=k%N;if(j<=0||j>=M-1)continue;if(!wrap&&(i<=0||i>=N-1))continue;
      const p=grid[j][i],l=grid[j][(i-1+N)%N],r=grid[j][(i+1)%N],u=grid[j+1][i],dn=grid[j-1][i];const w=0.35;
      upd.push([j,i,[0,1,2].map(q=>p[q]*(1-w)+w*(l[q]+r[q]+u[q]+dn[q])/4)]);}
    for(const [j,i,p] of upd)grid[j][i]=p;
  }
  if(log)console.log(log,'twisted cells left:',bad);
  return grid;}

// ===================== face =====================
// Face mask: envelope + features. Units: cm. x = sitter's left (+), face looks to -y, z up, z=0 at the chin.
const zJawM=curve([[0,0.7],[20,0.9],[35,1.3],[50,2.0],[62,2.9],[70,3.7],[80,5],[93,6.5]]);

// ---------------- head envelope (superellipse rings) ----------------
const D_f = curve([[-0.5,8.2],[0,9.0],[0.8,9.72],[1.5,9.9],[3,9.72],[5,9.6],[7,9.55],[9,9.46],[10.5,9.4],[12,9.32],[12.8,9.42],[13.5,9.66],[14.3,9.72],[15.2,9.62],[16.5,9.34],[18,8.72],[19.5,7.75],[21,6.35],[22.5,4.6],[23.6,2.75],[24.2,1.3],[24.45,0.0]]);
const W_f = curve([[0,3.0],[1,4.2],[2.5,4.95],[4,5.45],[6,6.0],[8,6.55],[10,7.0],[12,7.25],[14,7.5],[16,7.6],[18,7.5],[20,6.95],[22,5.6],[23.5,3.6],[24.45,0]]);
const P_f = curve([[0,2.0],[3,2.05],[5,2.1],[8,2.2],[10,2.25],[12,2.4],[13.5,2.55],[16,2.7],[19,2.6],[22,2.3],[24,2.0]]);
const Db_f = curve([[-8,6.8],[-2,6.5],[2,6.6],[4,7.0],[7,8.2],[10,9.4],[14,9.8],[18,9.3],[21,7.6],[23,5.0],[24.45,0]]);
const YC = z => 0.9*sstep(15,24,z);
const Wm = z => W_f(z);
function envY(x,z){const W=Wm(z),D=D_f(z),p=P_f(z);const q=Math.min(0.9999,Math.abs(x)/W);return YC(z)-D*Math.pow(1-Math.pow(q,p),1/p);}
function envPhi(phi,z,Wfun=Wm){const W=Wfun(z),p=P_f(z);const sn=Math.sin(phi),cs=Math.cos(phi);const sg=sn>=0?1:-1;
  if(cs>=0) return [W*sg*Math.pow(Math.abs(sn),2/p), YC(z)-D_f(z)*Math.pow(cs,2/p)];
  return [W*sg*Math.pow(Math.abs(sn),2/2.2), YC(z)+Db_f(z)*Math.pow(-cs,2/2.2)];}

// ---------------- feature tables ----------------
const Am = curve([[1.6,0.12],[2.3,0.2],[3.1,0.26],[3.6,0.66],[4.3,0.95],[5.0,1.0],[5.5,1.03],[6.0,0.95],[6.5,0.9],[6.95,0.88],[7.4,0.5],[8.2,0.12],[9,0]]);
const hBridge = curve([[13.1,-0.4],[12.4,0.03],[11.8,0.22],[11.0,0.64],[10.3,1.14],[9.5,1.62],[8.8,2.12],[8.3,2.5],[7.8,2.72],[7.2,2.2]]);
const wBridge = curve([[13.1,0.9],[12.4,0.9],[11,0.98],[9.5,1.2],[8.6,1.42],[7.8,1.5],[7.2,1.4]]);
const sphH=(d,hc,R)=> d<0.97*R ? hc+Math.sqrt(R*R-d*d) : hc+0.2431*R-(d-0.97*R)*5;

const EYE = s => ({xE:3.2, zE: s>0?12.1:11.97, yE:-7.36, R:1.22, xi:1.7, xo:4.55, zi:-0.13, zo:-0.02, hu: s>0?0.52:0.49, hl:0.38});
const U_=t=>Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,0.82))),0.8);
const L_=t=>Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,1.15))),0.9);

const browPl = s => smoothPoly([[0.9,13.3],[2.0,13.56],[3.2,13.7],[4.3,13.54],[5.1,13.1],[5.5,12.5]].map(p=>[p[0]*s,p[1]+(s>0?0.1:0)]));
const browAmp = curve([[0,0.3],[0.3,0.42],[0.6,0.4],[0.85,0.24],[1,0.08]]);
const BROW={1:browPl(1),[-1]:browPl(-1)};
const nlPl = s => smoothPoly([[1.72,8.1],[2.3,7.05],[2.9,5.85],[3.28,4.75],[3.3,3.7],[3.1,2.8]].map(p=>[p[0]*s,p[1]]));
const NL={1:nlPl(1),[-1]:nlPl(-1)};
const nlAmp = curve([[0,0.5],[0.12,1],[0.5,1],[0.75,0.7],[1,0.25]]);
const cfPl = s => smoothPoly([[4.25,8.7],[4.55,7.2],[4.5,5.6],[4.2,4.2],[3.85,3.0]].map(p=>[p[0]*s,p[1]]));
const CF={1:cfPl(1),[-1]:cfPl(-1)};
const rimPl = s => smoothPoly([[5.3,13.1],[5.5,12.0],[5.45,11.0],[5.1,10.2]].map(p=>[p[0]*s,p[1]]));
const RIM={1:rimPl(1),[-1]:rimPl(-1)};
const bagPl = s => {const e=EYE(s);return smoothPoly([[e.xi+0.1,e.zE-0.62],[2.5,e.zE-0.98],[3.3,e.zE-1.12],[4.1,e.zE-1.0],[4.7,e.zE-0.7]].map(p=>[p[0]*s,p[1]]));};
const BAG={1:bagPl(1),[-1]:bagPl(-1)};

const mouthZ = x => 4.93 - 0.032*x*x - 0.035*Math.exp(-((x/0.55)**2)) + 0.01*x;

// nose height above envelope
const hMid = curve([[13.1,-0.4],[12.4,0.03],[11.8,0.24],[11.0,0.68],[10.3,1.2],[9.5,1.72],[8.8,2.22],[8.3,2.62],[7.95,2.9],[7.7,2.98],[7.45,2.86],[7.25,2.45],[7.0,1.2]]);
const wNose = curve([[13.1,0.9],[12.4,0.9],[11,0.98],[9.5,1.15],[8.7,1.22],[8.2,1.08],[7.75,0.98],[7.2,0.9]]);
const aNose = curve([[12.4,1.7],[8.8,1.75],[8.1,2.0],[7.2,2.0]]);
const bNose = curve([[12.4,1.3],[8.9,1.25],[8.2,0.8],[7.2,0.7]]);
function noseH(x,z){const ax=Math.abs(x);let hn=-9;
  if(z<13.1&&z>6.9){const wb=wNose(z),xi=ax/wb;hn = xi<1 ? hMid(z)*Math.pow(1-Math.pow(xi,aNose(z)),bNose(z)) : -(ax-wb)*4;}
  const q=((ax-1.26)/0.66)**2+((z-7.5)/0.54)**2;
  const ala=1.66*Math.exp(-Math.pow(q,1.45))-Math.max(0,q-1.5)*2.5;
  hn=smax(hn,ala,0.22);
  // underside
  const zBase=6.93+0.14*(1-Math.exp(-((ax/0.55)**2)))+Math.max(0,ax-1.1)*0.32;
  const hSub=0.9-0.3*Math.min(ax,2);
  const under=hSub+(z-zBase)*5.0;
  if(z<7.9) hn=smin(hn,under,0.12);
  return hn;
}

// forward height (cm) of the face surface over the envelope at frontal position (x,z)
function faceH(x,z){
  const s=x>=0?1:-1, ax=Math.abs(x);
  const e=EYE(s);
  let h=0;
  // ---- broad masses
  h += Am(z)*Math.exp(-Math.pow(ax/2.75,2.6));
  h += 0.8*G2(x,z,0,1.45,1.9,1.25);
  h += 0.42*G2(x,z,0,13.45,1.0,0.75);                      // glabella
  {const r=polyDist(BROW[s],x,z);h += browAmp(r.t)*G(r.d,0.55);
   // eyebrow hair mass, slightly rough
   const zb=z+0.12; const r2=polyDist(BROW[s],x,zb); const along=sstep(0.02,0.14,r2.t)*sstep(1.0,0.8,r2.t);
   h += along*G(r2.d,0.3)*(0.07+0.03*Math.sin((x*s*0.9+z*0.8)*2*Math.PI/0.3));}
  h += 0.44*G2(x,z,s*4.8,9.9,1.45,0.9,-15*s);            // cheekbone
  h -= 0.68*G2(x,z,s*4.9,6.3,1.4,2.1,8*s);               // hollow cheek
  h -= 0.30*G2(x,z,s*5.95,15.2,1.15,1.7);                  // temple
  {const r=polyDist(RIM[s],x,z);h += 0.16*G(r.d,0.45)*sstep(1.0,0.75,r.t);}   // lateral orbital rim
  h += 0.08*G2(x,z,s*2.9,17.2,1.7,1.4);                    // frontal eminence
  h -= 0.10*G2(x,z,s*2.6,9.7,1.0,0.8);                     // infraorbital flat
  // ---- eye socket
  h -= 1.1*G2(x,z,s*1.95,e.zE+0.05,0.85,1.0);
  h -= 0.5*G2(x,z,s*3.6,e.zE+0.25,1.5,0.95);
  // ---- nasolabial fold
  {const r=polyDist(NL[s],x,z);const sd=r.sd*(-s);/* + = lateral */const a=nlAmp(r.t);
   h += a*(-0.2*G(sd,0.18)+0.2*G(sd-0.55,0.5)*sstep(-0.25,0.1,sd)-0.06*G(sd+0.4,0.4));}
  // cheek furrow
  {const r=polyDist(CF[s],x,z);h -= 0.07*G(r.d,0.24)*Math.sin(Math.PI*clamp(r.t,0,1));}
  // under-eye crease / bag
  {const r=polyDist(BAG[s],x,z);const w=Math.sin(Math.PI*clamp(r.t,0.02,0.98));h += w*(-0.075*G(r.d,0.17)+0.05*G(r.sd*s-0.3,0.28));}
  // forehead furrows
  {const f=[[15.05,3.9,0.05],[15.95,4.5,0.055],[16.85,4.3,0.05],[17.7,3.3,0.04]];
   for(let k=0;k<f.length;k++){const [z0,xe,dp]=f[k];const zz=z0+0.13*Math.cos(x*0.75+k*0.9)+0.025*x+0.1*Math.exp(-((x/1.1)**2))*(k<2?-1:0.5);
     h -= dp*G(z-zz,0.13)*sstep(xe,xe-1.4,ax);}}
  // frown lines
  h -= 0.07*G(ax-0.42-0.05*(z-13.3),0.11)*sstep(12.85,13.2,z)*sstep(14.5,13.9,z);
  // ---- lips
  {const zm=mouthZ(x);
   const tu=ax<2.7?Math.pow(1-(ax/2.7)**2,0.6):0;
   const zvb=zm+0.5*tu-0.07*Math.exp(-((x/0.3)**2))+0.03*Math.exp(-(((ax-0.5)/0.3)**2));
   if(z>zm&&z<zvb&&tu>0){const u=(z-zm)/(zvb-zm);h += 0.17*Math.pow(Math.sin(Math.PI*Math.pow(u,0.8)),0.8)*Math.sqrt(tu);}
   h += 0.035*G(z-zvb,0.07)*tu;
   const tl=ax<2.45?Math.pow(1-(ax/2.45)**2,0.55):0;
   const zlb=zm-0.8*tl;
   if(z<zm&&z>zlb&&tl>0){const u=(zm-z)/(zm-zlb);h += 0.43*Math.pow(Math.sin(Math.PI*Math.pow(u,0.85)),0.85)*Math.sqrt(tl);}
   h -= 0.34*G(z-zm,0.115)*sstep(3.0,2.6,ax);
   h -= 0.16*G2(x,z,s*2.86,mouthZ(2.86*s)-0.02,0.3,0.26);        // corner
   h += 0.1*G2(x,z,s*3.45,4.45,0.4,0.6);                         // modiolus
   // philtrum
   h -= 0.06*G(x,0.2)*sstep(5.6,5.9,z)*sstep(7.0,6.7,z);
   h += 0.03*G(ax-0.42,0.14)*sstep(5.6,5.9,z)*sstep(7.0,6.7,z);
  }
  // mole (his right cheek)
  h += 0.13*Math.exp(-Math.pow(Math.hypot(x+2.95,z-6.5)/0.24,4));
  // ---- nose
  const hn=noseH(x,z);
  h=smax(h,hn,0.16);
  // nostrils + alar crease
  h -= 0.5*G2(x,z,s*0.72,7.2,0.34,0.17,-12*s);
  // ---- eyes: lids + ball
  {const yenv=envY(x,z);const dx=ax-e.xE,dz=z-e.zE;const rho2=dx*dx+dz*dz;const Rl=e.R+0.14;
   let y=yenv-h;
   if(rho2<Rl*Rl){const ylid=e.yE-Math.sqrt(Rl*Rl-rho2);y=smin(y,ylid,0.08);}
   const t=(ax-e.xi)/(e.xo-e.xi);
   if(t>-0.3&&t<1.3){const tc=clamp(t,0,1);const base=e.zE+lerp(e.zi,e.zo,tc);const zu=base+e.hu*U_(tc),zl=base-e.hl*L_(tc);
     const edge=sstep(-0.25,0.08,t)*sstep(1.3,0.98,t);
     // upper lid crease, deep under the brow; the fold above it hangs lower toward the outer corner
     const zcr=zu+0.27+0.1*Math.sin(Math.PI*tc)-0.1*sstep(0.55,1,tc);
     y += 0.13*G(z-zcr,0.085)*edge;
     y -= (0.08+0.16*tc)*G(z-(zcr+0.3),0.26)*edge;
     // lower lid: slight roll under the margin
     y -= 0.035*G(z-(zl-0.14),0.1)*edge;
     if(t>0&&t<1){const q=Math.min(zu-z,z-zl);
       if(q>0){y += 0.14*sstep(-0.01,0.09,q);
         const d=Math.hypot(ax-3.12,z-(e.zE+0.08));y += 0.04*sstep(0.56,0.5,d)+0.11*sstep(0.24,0.16,d);}
       else y -= 0.03*G(q,0.07);}
   }
   h=yenv-y;}
  return h;
}

// ---------------- mask grid ----------------
function maskRows(){const segs=[[2.1,2.6,0.25],[2.6,3.9,0.16],[3.9,6.72,0.115],[6.72,7.62,0.06],[7.62,8.9,0.12],[8.9,11.0,0.21],[11.0,11.4,0.1],[11.4,12.9,0.07],[12.9,14.4,0.12],[14.4,18.4,0.19],[18.4,20.2,0.36]];
  const zs=[];for(const [a,b,d] of segs){const n=Math.max(1,Math.round((b-a)/d));for(let i=0;i<n;i++)zs.push(a+(b-a)*i/n);}zs.push(20.2);return zs;}
function buildMask(){
  const zs=maskRows();const cx=[0];while(cx[cx.length-1]<1.46)cx.push(cx[cx.length-1]+0.105);while(cx[cx.length-1]<4.3)cx.push(cx[cx.length-1]+0.086);const xc=cx[cx.length-1];const K=20;
  const frac=[];{let acc=0;const sp=[];for(let k=0;k<K;k++){sp.push(1.0*Math.pow(1.09,k));}const tot=sp.reduce((a,b)=>a+b,0);for(let k=0;k<K;k++){acc+=sp[k];frac.push(acc/tot);}}
  const phiMax=88*Math.PI/180;
  const grid=[];
  for(const z of zs){const row=[];const W=Wm(z),p=P_f(z);const phi0=Math.asin(Math.pow(xc/W,p/2));
    const cols=[];
    for(let k=K-1;k>=0;k--)cols.push({phi:-(phi0+(phiMax-phi0)*frac[k])});
    for(let i=cx.length-1;i>0;i--)cols.push({x:-cx[i]});for(let i=0;i<cx.length;i++)cols.push({x:cx[i]});
    for(let k=0;k<K;k++)cols.push({phi:phi0+(phiMax-phi0)*frac[k]});
    for(const c of cols){let x,y;
      if(c.x!==undefined){x=c.x;y=envY(x,z);const h=faceH(x,z);
        // direction: forward in the middle, toward the ring normal at the sides
        row.push([x,y-h,z]);}
      else{[x,y]=envPhi(c.phi,z);const h=faceH(x,z);
        // normal of superellipse
        const D=D_f(z);const nx=Math.sign(x)*Math.pow(Math.abs(x)/W,p-1)/W, ny=-Math.pow(Math.abs(y-YC(z))/D,p-1)/D;const nl=Math.hypot(nx,ny);
        const wf=sstep(6.0,4.5,Math.abs(x));const dxn=lerp(nx/nl,0,wf),dyn=lerp(ny/nl,-1,wf);const dl=Math.hypot(dxn,dyn);
        const psi=Math.atan2(Math.abs(x),-y)*180/Math.PI;const tk=1-0.3*sstep(0.7,-0.7,z-zJawM(psi));
        row.push([(x+h*dxn/dl)*tk,(y+h*dyn/dl)*tk,z]);}
    }
    grid.push(row);}
  return grid;
}

// ===================== head: neck, beard, hair, ears =====================
// Core (skull filler + neck), beard, hair and ears. Units: cm.
const RAD=Math.PI/180;

// radius of the head envelope ring at height z along the horizontal unit direction (ux,uy) from the ring centre
function envR(ux,uy,z){const W=W_f(z);
  if(uy<=0){const p=P_f(z),D=D_f(z);return Math.pow(Math.pow(Math.abs(ux)/W,p)+Math.pow(Math.abs(uy)/D,p),-1/p);}
  const D=Db_f(z);return Math.pow(Math.pow(Math.abs(ux)/W,2.2)+Math.pow(uy/D,2.2),-1/2.2);}

// ---------------- core: neck (visible) + skull filler (hidden) ----------------
const Dc=curve([[-10,4.7],[-9,4.55],[-7,4.5],[-5,4.7],[-3,4.5],[-1.5,4.6],[0,5.5],[1.5,7.5],[3,8.4],[5,8.6],[8,8.7],[10,8.7],[12,8.5],[14,8.9],[16,8.8],[18,8.2],[20,6.9],[22,4.8],[23.4,2.7]]);
const Wc=curve([[-10,6.6],[-9,6.2],[-7,5.7],[-5,5.25],[-3,4.95],[-1.5,4.9],[0,4.95],[1.5,5.0],[3,5.1],[5,5.55],[8,6.25],[10,6.7],[12,6.9],[14,7.1],[16,7.2],[18,7.1],[20,6.5],[22,5.1],[23.4,3.2]]);
const Dbc=curve([[-10,7.0],[-9,6.6],[-7,6.0],[-5,5.6],[-3,5.4],[-1.5,5.45],[0,5.6],[1.5,5.95],[3,6.45],[5,7.25],[8,8.3],[10,9.0],[12,9.35],[14,9.5],[16,9.35],[18,8.9],[20,7.8],[22,5.8],[23.4,3.8]]);
const Yc=z=>0.9*sstep(15,24,z)+0.6*sstep(-1,-9,z);   // neck leans back a little toward the shoulders
function coreR(ux,uy,z){const W=Wc(z);const D=uy<=0?Dc(z):Dbc(z);let R=Math.pow(Math.pow(Math.abs(ux)/W,2.15)+Math.pow(Math.abs(uy)/D,2.15),-1/2.15);
  // keep well inside the face in front of the ears
  const fr=sstep(-0.1,-0.62,uy)*sstep(-0.5,1.5,z);return R*(1-0.2*fr);}
const scmPl=s=>smoothPoly([[78*s,0.8],[60*s,-2.2],[38*s,-5.2],[16*s,-8.6]]);
const SCM={1:scmPl(1),[-1]:scmPl(-1)};
function buildCore(part){const secs=[];const zs=[];const NS=part==='neck'?128:48;
  if(part==='neck'){for(let z=-10;z<3;z+=0.6)zs.push(z);for(let z=3;z<=14.01;z+=1.0)zs.push(z);}else{for(let z=13.4;z<=23.41;z+=1.25)zs.push(z);}
  for(const z of zs){const pts=[];const yc=Yc(z);
    for(let i=0;i<NS;i++){const psi=-Math.PI+2*Math.PI*(i+0.5)/NS;const ux=Math.sin(psi),uy=-Math.cos(psi);let R=coreR(ux,uy,z);
      if(z<1){const deg=psi/RAD;const s=deg>=0?1:-1;
        R += 0.3*G2(deg*0.085,z,0,-3.3,0.85,0.9);                       // larynx
        R += 0.08*G2(deg*0.085,z,0,-1.8,0.9,0.9);
        const r=polyDist(SCM[s],deg,z*9);R += 0.22*Math.exp(-((r.d/7.5)**2))*sstep(1.5,-1,z);   // sternomastoid
        R -= 0.18*G2(deg*0.085,z,0,-8.6,1.1,1.2);                        // pit of the neck
        R -= 0.1*G2(deg*0.085,z,s*2.6,-5.5,0.9,2.2);
      }
      pts.push([ux*R,yc+uy*R]);}
    secs.push([z,pts]);}
  return secs;}

// ---------------- beard (chin curtain + sideburns) ----------------
const zTopB=curve([[0,3.0],[9,2.68],[15,2.6],[22,2.85],[30,3.3],[40,4.3],[50,5.6],[58,7.0],[65,8.4],[70,9.6],[73,11.0],[75.5,12.6],[78,14.0],[81,14.5],[102,14.5]]);
const zBotB=curve([[0,-2.25],[12,-2.25],[23,-1.95],[33,-0.9],[45,0.6],[58,2.0],[68,3.1],[78,4.5],[86,5.8],[93,6.7],[102,7.2]]);
const zJawB=curve([[0,0.7],[20,0.9],[35,1.3],[50,2.0],[62,2.9],[70,3.7],[80,5],[93,6.5],[102,7]]);
const T0B=curve([[0,1.0],[15,0.98],[30,0.8],[50,0.62],[65,0.5],[75,0.42],[84,0.36],[90,0.3],[93.5,0.12],[97,-0.5],[102,-0.6]]);
function beardR(deg,z,opt={}){ // outer radius of the beard face at azimuth deg (signed), height z
  const a=Math.abs(deg),s=deg>=0?1:-1;const ux=Math.sin(deg*RAD),uy=-Math.cos(deg*RAD);
  const zt=zTopB(a),zj=zJawB(a),zb=zBotB(a);const ze=Math.max(z,zj);
  const Re=envR(ux,uy,ze);const skin=clamp(faceH(ux*Re,ze),-0.8,1.3)*sstep(1.2,2.2,ze);
  let R=Re+skin;
  const d=zt-z;                                    // distance below the upper edge
  R += T0B(a)*(0.3*sstep(0,0.3,d)+0.7*sstep(0.1,1.7,d))-0.4*(1-sstep(0,0.22,d));
  if(z<zj) R -= lerp(0.14,0.42,sstep(20,46,a))*(zj-z)+0.04*(zj-z)*(zj-z); // curtain tapers in below the jaw
  // locks
  const arc=deg*0.115;const lam=lerp(0.62,0.82,sstep(15,55,a));
  const ph=arc/lam+0.22*Math.sin(z*1.15+deg*0.07)+0.45*noise2(arc*0.8,z*0.45,7);
  const g=Math.pow(Math.abs(Math.sin(Math.PI*ph)),0.7);
  const amp=(0.15+0.04*sstep(40,0,a))*sstep(0.02,0.35,d);
  R -= amp*(1-g);
  R += 0.08*noise2(arc*1.3,z*0.8,11)*sstep(0.2,0.8,d);
  return R;}
function buildBeard(){
  const cols=[];{const n1=27;for(let i=0;i<=n1;i++)cols.push(25*i/n1);const n2=33;for(let i=1;i<=n2;i++)cols.push(25+(97-25)*Math.pow(i/n2,0.92));}
  const degs=[...cols.slice(1).reverse().map(d=>-d),...cols];
  const NV=28;const grid=[];for(let j=0;j<NV;j++)grid.push([]);
  for(const deg of degs){const a=Math.abs(deg);const ux=Math.sin(deg*RAD),uy=-Math.cos(deg*RAD);
    const zt=zTopB(a)+0.25,zb=zBotB(a);const rc=lerp(0.9,0.45,sstep(20,70,a));
    const Rin=coreR(ux,uy,zb+0.3)-0.35;
    // profile polyline (R,z): front face, bottom corner, underside
    const prof=[];const nf=40;for(let k=0;k<=nf;k++){const z=lerp(zt,zb+rc,k/nf);prof.push([beardR(deg,z),z]);}
    const Rb=prof[prof.length-1][0];
    for(let k=1;k<=8;k++){const t=k/8*Math.PI/2;prof.push([Rb-rc*(1-Math.cos(t)),zb+rc-rc*Math.sin(t)]);}
    const Rc=Rb-rc;const nu=12;for(let k=1;k<=nu;k++){const t=k/nu;prof.push([lerp(Rc,Math.min(Rin,Rc-0.3),t),zb+0.35*t*t]);}
    // resample by arc length with a few more rows near the upper edge
    const L=[0];for(let k=1;k<prof.length;k++)L.push(L[k-1]+Math.hypot(prof[k][0]-prof[k-1][0],prof[k][1]-prof[k-1][1]));
    const tot=L[L.length-1];
    for(let j=0;j<NV;j++){const v=j/(NV-1);const sv=tot*(0.62*v+0.38*v*v);let k=1;while(k<L.length-1&&L[k]<sv)k++;const f=(sv-L[k-1])/((L[k]-L[k-1])||1);
      const R=lerp(prof[k-1][0],prof[k][0],f),z=lerp(prof[k-1][1],prof[k][1],f);
      grid[j].push([ux*R,uy*R,z]);}
  }
  return grid;}

// ---------------- hair ----------------
const C=[0,0,10.5];
function envF(x,y,z){const zz=clamp(z,-8,24.44);if(z>24.44)return 5;const W=W_f(zz),yc=YC(zz);const dy=y-yc;
  if(dy<=0){const p=P_f(zz);return Math.pow(Math.abs(x)/W,p)+Math.pow(-dy/D_f(zz),p)-1;}
  return Math.pow(Math.abs(x)/W,2.2)+Math.pow(dy/Db_f(zz),2.2)-1;}
function skullRho(d){let lo=2,hi=22;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(envF(C[0]+d[0]*m,C[1]+d[1]*m,C[2]+d[2]*m)<0)lo=m;else hi=m;}return (lo+hi)/2;}
const BM=72;
const aF0=curve([[0,45.5],[12,46],[22,48.5],[31,56],[39,59],[47,52],[56,42],[65,34],[72,30]]);
const aB0=curve([[0,215],[30,216],[50,222],[65,232],[72,236]]);
const aFront=b=>aF0(Math.abs(b))-5.5*G(b+15,15)+4.5*G(b-25,8)+1.5*G(b-10,8);   // higher at the part (his left), lower where the forelock falls
function buildHair(){
  const NU=72,NV=76;const grid=[];
  for(let j=0;j<NV;j++){const row=[];const v=j/(NV-1);
    for(let i=0;i<NU;i++){const u=i/(NU-1);const w=2*u-1;const b=BM*(0.82*w+0.18*w*w*w);   // degrees, a bit denser on top
      const af=aFront(b),ab=aB0(Math.abs(b));const vv=0.62*v+0.38*v*v;const al=lerp(af,ab,vv);
      const cb=Math.cos(b*RAD),sb=Math.sin(b*RAD),ca=Math.cos(al*RAD),sa=Math.sin(al*RAD);const d=[sb,-cb*ca,cb*sa];
      const rho=skullRho(d);
      // distances (cm) to the edges of the hair area
      const dF=(al-af)*RAD*rho*cb,dB=(ab-al)*RAD*rho*cb,dS=(BM-Math.abs(b))*RAD*rho;
      const sc=0.5+0.5*Math.sin(b*RAD*9.5/0.95*2+1.3*Math.sin(b*0.09)+0.6);const dF2=Math.max(0,dF-0.3*sc*sstep(60,40,Math.abs(b)));
      const dE=Math.min(dF2,dB,dS);
      // mass
      let H=0.9-0.3*sstep(30,58,Math.abs(b))*sstep(150,100,al);
      H += 0.35*G(al-62,26)*sstep(60,25,Math.abs(b));           // forelock / top front
      H += 0.42*G(b+14,20)*G(al-60,22);                         // swept over to his right
      H -= 0.5*sstep(165,212,al);                             // thinner to the nape
                    // over the temples and ears
      let th=H*(0.32*sstep(0,0.35,dF2)+0.68*sstep(0.2,2.6,dF2))*(0.4*sstep(0,0.4,dB)+0.6*sstep(0.2,2.2,dB))*sstep(0,0.6,dS);
      // part on his left
      th -= 0.38*G(b-25-0.05*(al-60),3.2)*sstep(40,52,al)*sstep(125,95,al);
      // locks: across on top, down the back
      const wb=sstep(105,165,al);
      const sTop=al*RAD*10.5-0.035*b*(1-0.6*wb)*4, sBack=b*RAD*9.5;
      const P=[C[0]+d[0]*rho,C[1]+d[1]*rho,C[2]+d[2]*rho];
      const sfield=lerp(sTop,sBack,wb)+0.55*noise3(P[0]*0.22,P[1]*0.22,P[2]*0.22,3)+0.25*Math.sin(P[0]*0.5+P[2]*0.35);
      const lam=1.25;const ph=sfield/lam;
      const g=Math.pow(Math.abs(Math.sin(Math.PI*ph)),0.75);
      const big=0.5+0.5*noise3(P[0]*0.3+5,P[1]*0.3,P[2]*0.3,9);
      th -= (0.17+0.09*big)*(1-g)*sstep(0.05,0.5,dE);
      th += 0.17*noise3(P[0]*0.33,P[1]*0.33,P[2]*0.33,5)*sstep(0.2,1.0,dE);
      // tuck the rim under the skin
      th -= 0.75*(1-sstep(0,0.45,dE));
      const r=rho+th;row.push([C[0]+d[0]*r,C[1]+d[1]*r,C[2]+d[2]*r]);}
    grid.push(row);}
  return grid;}

// ---------------- ears ----------------
const antiPl=smoothPoly([[0.12,-0.58],[0.36,-0.25],[0.42,0.12],[0.27,0.48],[-0.08,0.62]]);
const anti2=smoothPoly([[0.4,0.2],[0.1,0.3],[-0.25,0.32]]);
function buildEar(s){const NP=22,NQ=36;const grid=[];const th=25*RAD,tilt=11*RAD;const Hh=7.1;
  const A=[Math.sin(th)*s,Math.cos(th),0],N=[Math.cos(th)*s,-Math.sin(th),0];
  for(let j=0;j<NQ;j++){const row=[];const v=2*j/(NQ-1)-1;
    for(let i=0;i<NP;i++){const u=2*i/(NP-1)-1;
      const X=u*Math.sqrt(1-v*v/2),Y=v*Math.sqrt(1-u*u/2);const rho=Math.hypot(X,Y);const q=(Y+1)/2;
      const hw=lerp(1.0,1.78,sstep(0.08,0.72,q));const cw=Math.sqrt(Math.max(0,1-Y*Y));
      const a=hw*cw*0.93+0.12+X*hw;const b=Hh*q;
      const ang=Math.atan2(Y,X);                                  // 0 = back, +90 = top, 180 = front
      const wh=sstep(-1.2,-0.5,ang)*sstep(2.9,2.2,ang);          // helix runs over the top and down the back
      let e=0;
      e += 0.19*G(rho-0.82,0.17)*wh;
      e -= 0.07*G(rho-0.56,0.12)*wh*sstep(-0.3,0.2,Y);
      e -= 0.55*G2(X,Y,-0.12,-0.06,0.36,0.3);
      {const r=polyDist(antiPl,X,Y);e += 0.2*G(r.d,0.13);const r2=polyDist(anti2,X,Y);e += 0.1*G(r2.d,0.11);}
      e += 0.2*G2(X,Y,-0.66,-0.08,0.17,0.15);                    // tragus
      e += 0.1*G2(X,Y,-0.12,-0.52,0.2,0.1);                      // antitragus
      e += 0.05*G2(X,Y,0.05,-0.8,0.5,0.2);                       // lobe
      e -= 0.18*X*X;                                              // gently cupped
      e *= sstep(1.02,0.7,rho);
      const z=7.1+b*Math.cos(tilt);const yb=0.55+b*Math.sin(tilt)*0.9;
      const x0=s*(W_f(clamp(z,7.4,14))-0.5-0.3*sstep(9,7.2,z));
      row.push([x0+A[0]*a+N[0]*e,yb+A[1]*a+N[1]*e,z]);}
    grid.push(row);}
  return grid;}

// ===================== shoulders, clothes, base =====================
// Shoulders, coat, collar, tie, socle. Units: cm.
const YT=0.6;
const neckYc=z=>0.6*sstep(-1,-9,z);
const Wt=curve([[-4.6,4.6],[-5.5,5.2],[-6.5,6.0],[-7.5,7.6],[-8.5,10.2],[-9.5,13.2],[-10.5,15.6],[-12,17.4],[-14,17.6],[-17,16.6],[-20,14.4],[-22.5,11.4],[-24.5,8.6],[-26,6.7],[-26.6,6.1]]);
const Dtf=curve([[-4.6,3.6],[-5.5,3.9],[-6.5,4.3],[-7.5,4.9],[-8.5,6.0],[-10,7.3],[-12,8.1],[-15,8.5],[-18,8.4],[-21,7.8],[-23.5,6.8],[-25.5,6.0],[-26.6,5.7]]);
const Dtb=curve([[-4.6,5.6],[-5.5,6.1],[-6.5,6.6],[-8,7.4],[-10,7.9],[-13,8.1],[-17,7.9],[-21,7.2],[-24,6.4],[-26.6,5.7]]);
const Pt=curve([[-4.6,2.1],[-8,2.2],[-10.5,2.7],[-14,2.9],[-19,2.7],[-24,2.2],[-26.6,2.0]]);
function torsoR(ux,uy,z){const W=Wt(z),D=uy<=0?Dtf(z):Dtb(z),p=Pt(z);return Math.pow(Math.pow(Math.abs(ux)/W,p)+Math.pow(Math.abs(uy)/D,p),-1/p);}
function coatY(x,z){const W=Wt(z),D=Dtf(z),p=Pt(z);const q=Math.min(0.999,Math.abs(x)/W);return YT-D*Math.pow(1-Math.pow(q,p),1/p);}
// height of the shoulder surface at horizontal radius r along direction (ux,uy)
function zSurf(ux,uy,r){let lo=-13,hi=-4.6;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(torsoR(ux,uy,m)>r)lo=m;else hi=m;}return (lo+hi)/2;}
function buildTorso(){const secs=[];const zs=[];
  for(let z=-26.6;z<-22;z+=0.75)zs.push(z);for(let z=-22;z<-12;z+=1.25)zs.push(z);for(let z=-12;z<-6.5;z+=0.5)zs.push(z);for(let z=-6.5;z<=-4.59;z+=0.63)zs.push(z);
  for(const z of zs){const pts=[];for(let i=0;i<128;i++){const psi=-Math.PI+2*Math.PI*(i+0.5)/128;const ux=Math.sin(psi),uy=-Math.cos(psi);const R=torsoR(ux,uy,z);pts.push([ux*R,YT+uy*R]);}secs.push([z,pts]);}
  return secs;}

// ---- coat collar + lapels: one strip from the right lapel tip, round the back of the neck, to the left tip
function station(k,s){ // returns [inner,outer] 3D points for station k on side s
  const F=[[[0.2,-19.7],[1.7,-20.8]],[[1.6,-16.9],[5.2,-18.2]],[[2.9,-13.9],[8.4,-15.2]],[[3.9,-11.6],[10.4,-12.9]],[[4.25,-10.9],[9.1,-11.75]],[[4.75,-9.7],[9.7,-10.4]],[[5.2,-8.6],[10.0,-9.5]]];
  if(k<F.length){const [[xi,zi],[xo,zo]]=F[k];const lift=lerp(0.6,0.55,k/(F.length-1));
    return [[s*xi,coatY(xi,zi)-lift,zi],[s*xo,coatY(xo,zo)-0.34,zo]];}
  const B=[[72,6.15,-6.0,9.7],[95,6.1,-4.9,8.5],[122,6.15,-4.0,8.0],[152,6.2,-3.5,7.6],[180,6.2,-3.3,7.35]];
  const [deg,ri,zi,ro]=B[k-F.length];const ux=Math.sin(deg*RAD)*s,uy=-Math.cos(deg*RAD);
  return [[ux*ri,YT+uy*ri,zi],[ux*ro,YT+uy*ro,zSurf(ux,uy,ro-0.3)+0.1]];}
function buildLapels(){const K=12;const st=[];
  for(let k=0;k<K;k++)st.push(station(k,-1));for(let k=K-2;k>=0;k--)st.push(station(k,1));
  const n=st.length;const cs=[0,1].map(e=>[0,1,2].map(c=>curve(st.map((p,i)=>[i,p[e][c]]))));
  const NU=97,NV=8;const grid=[];
  for(let j=0;j<NV;j++){const v=j/(NV-1);const row=[];
    for(let i=0;i<NU;i++){const t=i/(NU-1)*(n-1);const I=cs[0].map(f=>f(t)),O=cs[1].map(f=>f(t));
      const P=[0,1,2].map(c=>lerp(I[c],O[c],v));
      // roll: bulge away from the body
      const hx=P[0],hy=P[1]-YT;const hl=Math.hypot(hx,hy)||1;const front=sstep(2,-3,P[1]);
      const nx=lerp(hx/hl*0.7,0,front),ny=lerp(hy/hl*0.7,-1,front),nz=lerp(0.7,0.15,front);
      const b=0.3*Math.sin(Math.PI*Math.pow(v,0.8));
      row.push([P[0]+nx*b,P[1]+ny*b,P[2]+nz*b]);}
    grid.push(row);}
  return grid;}
// ---- vest edge (a V inside the lapels)
function buildVest(s){const NU=14,NV=4;const grid=[];
  for(let j=0;j<NV;j++){const v=j/(NV-1);const row=[];for(let i=0;i<NU;i++){const u=i/(NU-1);
    const xi=lerp(-0.15,3.5,u),z=lerp(-16.4,-8.9,u);const x=xi+2.6*v;row.push([s*x,coatY(x,z)-0.22-0.1*Math.sin(Math.PI*v),z-0.5*v]);}
    grid.push(row);}return grid;}
// ---- shirt collar and cravat: closed bands round the neck
function neckPt(deg,z,off){const ux=Math.sin(deg*RAD),uy=-Math.cos(deg*RAD);const R=coreR(ux,uy,z)+off;return [ux*R,neckYc(z)+uy*R,z];}
function buildCollar(){const N=72,M=6;const grid=[];
  for(let j=0;j<M;j++){const v=j/(M-1);const row=[];for(let i=0;i<N;i++){const deg=-180+360*i/N;const a=Math.abs(deg);
    const zt=-3.6+1.0*sstep(40,180,a)-1.7*G(deg,22);const z=lerp(-8.2,zt,v);
    row.push(neckPt(deg,z,0.26+0.12*v));}grid.push(row);}return grid;}
// turned-down leaf of the collar, open at the throat, with two points over the cravat
function buildLeaf(){const N=70,M=6;const grid=[];
  for(let j=0;j<M;j++){const v=j/(M-1);const row=[];for(let i=0;i<N;i++){const deg=7+346*i/(N-1);const dd=deg>180?deg-360:deg;const a=Math.abs(dd);
    const zt=-3.4+1.0*sstep(40,180,a)-1.45*G(a,20);const zl=-5.55+0.5*sstep(50,180,a)-1.45*G(a-15,10)-0.5*G(a,26);
    const z=lerp(zt,zl,v);const off=0.64+0.46*Math.pow(v,0.8)+0.1*Math.sin(Math.PI*v)+0.25*G(a-12,12)*v;
    row.push(neckPt(dd,z,off));}grid.push(row);}return grid;}
function buildCravat(){const N=72,M=5;const grid=[];
  for(let j=0;j<M;j++){const v=j/(M-1);const row=[];for(let i=0;i<N;i++){const deg=-180+360*i/N;
    const z=lerp(-7.9,-5.3-0.25*G(deg,30),v);row.push(neckPt(deg,z,0.62+0.14*Math.sin(Math.PI*v)+0.04*noise2(deg*0.05,v*3,4)));}grid.push(row);}return grid;}
// ---- bow: wings are lofts built along z and laid over on their side
function buildWing(s){const secs=[];const n=14;
  for(let k=0;k<=n;k++){const u=k/n;const sd=0.35+4.3*u;const hh=0.5+1.05*Math.pow(u,0.75)-0.25*sstep(0.8,1,u);const ht=lerp(0.42,0.26,u);const pts=[];
    for(let i=0;i<40;i++){const a=2*Math.PI*i/40;const cx=Math.cos(a),sy=Math.sin(a);
      const pleat=1+0.3*Math.cos(3*Math.PI*cx)*sstep(1,0.15,u);
      pts.push([hh*Math.sign(cx)*Math.pow(Math.abs(cx),0.8),ht*sy*pleat]);}
    secs.push([sd,pts]);}
  return secs;}
const TIE={y:-5.55,z:-6.75};
function socleProfile(){ // (r,z) from bottom to top
  return [[0,-35.0],[8.6,-35.0],[8.6,-34.4],[8.2,-34.0],[7.6,-33.5],[7.9,-32.9],[7.5,-32.3],[6.3,-31.8],[5.3,-30.9],[4.8,-29.8],[4.75,-28.9],[5.0,-28.1],[5.6,-27.5],[6.3,-27.0],[6.5,-26.6],[6.2,-26.2],[0,-26.2]];}

// ===================== assemble =====================
const FACE_ONLY=false,HEAD_ONLY=false;
const out=[];let tris=0;const UP=1.2;const up=()=>` | move(0,0,${f5(UP)})`;
function sheet(name,grid,t,angle=55,closed=false,dz=0){if(dz)for(const r of grid)for(const p of r)p[2]+=dz;relaxSheet(grid,t,{log:name,wrap:closed});const M=grid.length,N=grid[0].length;tris+=(M-1)*(closed?N:N-1)*4;out.push(sheetSrc(name,grid,t,closed?', closed=true':'')+` | smooth(angle=${angle})`);}
function loft(name,secs,segs,extra=''){tris+=(secs.length-1)*segs*2;out.push(loftSrc(name,secs,segs)+extra+' | smooth(angle=60)');}
sheet('face',buildMask(),0.06);
if(!FACE_ONLY)loft('neck',buildCore('neck'),128);
loft('skull',buildCore('skull'),48);
sheet('beard',buildBeard(),0.08);
sheet('hair',buildHair(),0.08);
sheet('ear_l',buildEar(1),0.16,70);
sheet('ear_r',buildEar(-1),0.16,70);
if(!HEAD_ONLY){
  loft('coat',buildTorso(),128,up());
  sheet('lapels',buildLapels(),0.45,50,false,UP);
  sheet('vest_l',buildVest(1),0.3,50,false,UP);
  sheet('vest_r',buildVest(-1),0.3,50,false,UP);
  sheet('collar',buildCollar(),0.22,50,true,UP);
  sheet('cravat',buildCravat(),0.3,50,true,UP);
  sheet('collar_leaf',buildLeaf(),0.18,50,false,UP);
  out.push(`knot = sphere(${f5(1.0)}) | scale(1.0,0.62,0.8) | move(0,${f5(TIE.y)},${f5(TIE.z+UP)}) | smooth(angle=60)`);
  loft('bow_l',buildWing(1),40,` | rot(0,90,0) | rot(0,0,-6) | rot(0,7,0) | move(0,${f5(TIE.y)},${f5(TIE.z+UP)})`);
  loft('bow_r',buildWing(-1),40,` | rot(0,-90,0) | rot(0,0,6) | rot(0,-4,0) | move(0,${f5(TIE.y)},${f5(TIE.z+UP)})`);
  out.push(`socle = revolve([${socleProfile().map(p=>`(${f5(p[0])},${f5(p[1])})`).join(',')}],segs=72) | move(0,${f5(0.6)},${f5(UP)}) | smooth(angle=40)`);
  out.push(`plinth = box(${f5(22)},${f5(19.6)},${f5(2.6)}) | move(0,${f5(0.6)},${f5(-36.3+UP)}) | bevel(vertical,${f5(0.3)})`);
  out.push(`signature = text3d("Claude Fable 5.2", height=${f5(1.25)}, depth=${f5(0.22)}) | rot(90,0,0) | rot(0,0,180) | move(0,${f5(0.6+9.8)},${f5(-36.3+UP)})`);
}
fs.writeFileSync(FACE_ONLY?'t/facezoom.sculta':HEAD_ONLY?'t/head.sculta':'bust.sculta',out.join('\n')+'\n');
console.log('approx tris',tris);

