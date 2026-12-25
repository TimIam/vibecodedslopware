// Sugarbell's cast. These bind-space pieces share the game's existing skeleton,
// clips and phenotype slots, including the unlocked calf and the extra legs.
import { Vector3 } from '../vendor/three/build/three.module.js';

export const candy = {
  fur:'ffad79', fur_spot:'ffae7a', muzzle:'ffe6bf', blush:'ff6381', gold:'ffbe23', honey:'ffea79',
  teal:'00667b', mint:'61f3d4', jam:'f72171', ink:'221137', eye:'08b7bc', glint:'ffffff',
  mouth:'892457', cherry:'d30958', hoof:'fff0c8', wing:'af8eff', leaf:'31bb78', moss:'7fda74',
  petal_white:'fffdfb', petal_pink:'ffa2db', petal_yellow:'fff070', grass:'92e577', bark:'935883',
  leaf_pine:'44cfb3', leaf_bush:'60df93', stone:'b7a0ea', stone_light:'ffe8e5', stone_dark:'9375c9',
  wood:'bb7377', wood_old:'996083', wood_light:'f8b988', wood_dark:'77507c', roof_slate:'9772e4',
  roof_tile:'eb5e9c', roof_shingle:'ac74df', roof_lead:'9580ef', thatch:'ffb958', plaster:'fff1cd',
  hay:'ffcf57', wheat:'ffde7c', brick:'e08c99', cobble:'ccacf4', cloth_red:'f5317d', window:'77efff',
  metal:'b9c4fb', metal_dark:'61538e', hair:'884160', claw:'fff4d1', horn:'ffe672',
};
const sides = [-1,1];
export function pony(piece,{sweep, lump, pointy, surface, point}) {
  const [slot,id] = piece.split('_'), i=+id, H='head', B='body', S='spine', N='neck';
  // High-resolution silhouettes for close-ups. Turn ellipsoids around Y so
  // painted layers on each cheek follow the front three-quarter view.
  function oval(role,b,x,y,z,w,h,d,yaw=0,n=16) {
    const s=surface(role), at=s.p.length;
    const rings=Array.from({length:11},(_,k)=>{
      const a=1.56*(k-5)/5;
      return [x,y+h*Math.sin(a),z,w*Math.cos(a),d*Math.cos(a)];
    });
    sweep(role,b,rings,n);
    if(yaw) for(let j=at;j<s.p.length;j+=3){
      const X=s.p[j]-x, Z=s.p[j+2]-z, c=Math.cos(yaw), sn=Math.sin(yaw);
      s.p[j]=x+c*X+sn*Z; s.p[j+2]=z-sn*X+c*Z;
    }
  }
  function star(b,x,y,z,r,role='honey'){
    sweep(role,b,[[x,y,z-r*.33,.05],[x,y,z,r,r],[x,y,z+r*.33,.05]],8,.72);
  }
  // A lock of hair is a bundle of tapered ribbons following a shared curl.
  // Use a Catmull-Rom centreline and a fixed lateral parting for the stripes.
  function lock(b,points,axis=2,colors=['teal','mint','jam','gold','teal']){
    const rings=[];
    for(let j=0;j<points.length-1;j++){
      const a=points[Math.max(0,j-1)],p=points[j],q=points[j+1],d=points[Math.min(j+2,points.length-1)];
      for(let t=0;t<1;t+=.25) rings.push(p.map((v,k)=>.5*(2*v+(q[k]-a[k])*t+
        (2*a[k]-5*v+4*q[k]-d[k])*t*t+(3*(v-q[k])+d[k]-a[k])*t*t*t)));
    }
    rings.push(points.at(-1));
    // Sweep contiguous stripes around the outside of the lock. Keeping one
    // frame along the entire bend prevents stripes crossing at a tight curl.
    const band=colors.length===5?[0,0,1,1,2,2,2,3,4,4]:[0,0,1,1,2,2];
    const n=band.length*2;
    let u=new Vector3().setComponent(axis,1);
    let last;
    for(let j=0;j<rings.length;j++){
      const t=new Vector3().fromArray(rings[Math.min(j+1,rings.length-1)])
        .sub(new Vector3().fromArray(rings[Math.max(0,j-1)])).normalize();
      const v=t.clone().cross(u).normalize();
      u=v.clone().cross(t).normalize();
      const row=[];
      for(let k=0;k<n;k++){
        const a=2*Math.PI*k/n, r=Math.max(.01,rings[j][3]);
        row.push(new Vector3().fromArray(rings[j]).addScaledVector(u,r*Math.cos(a)*1.36)
          .addScaledVector(v,r*Math.sin(a)).toArray());
      }
      if(last) for(let k=0;k<n;k++){
        const s=surface(colors[band[k%band.length]]), q=(k+1)%n;
        const a=point(s,last[k],b), c=point(s,last[q],b), d=point(s,row[k],b), e=point(s,row[q],b);
        s.idx.push(a,c,d,d,c,e);
      }
      last=row;
    }
  }
  if(slot==='core'){
    oval('fur',B,-1,8.1,0,9.1,4.45,4.9);
    oval('fur',S,4,8,0,4.15,4.3,4.58);
    oval('fur',B,-5.25,8.4,0,5.1,4.62,5.22);
    for(const f of sides){
      // Hindquarters, coat patches for the unlockable two-tone skin, and cherries.
      oval('fur_spot',B,-5.55,8,f*3.06,3.78,4.03,2.64);
      lump('fur_spot',S,2.8,8.9,f*3.65,1.8,1.95,1.06);
      for(const k of sides){
        const x=-5.55+k*.72;
        sweep('teal',B,[[x,8,f*5.78,.1],[-5.6+k*.37,9,f*5.72,.11],[-5.8,9.67,f*5.42,.12]]);
        lump('cherry',B,x,7.72,f*5.67,.73,.74,.36);
        lump('glint',B,x+.19,8.04,f*6,.16,.16,.065);
      }
      lump('leaf',B,-5.23,9.58,f*5.47,.62,.35,.21);
      star(B,-7.33,8.6,f*5.42,.66); star(B,-6.99,7.02,f*5.52,.41);
    }
  }
  if(slot==='head'){
    oval('fur',H,9.55,13.18,0,5.95,5.68,5.92,0,28);
    for(const f of sides){
      const ear='ear_'+(f<0?'L':'R');
      sweep('fur',ear,[[7.6,15.3,f*3.6,2.33,1.45],[7.48,17.42,f*4.78,2.13,1.34],
        [7.51,19.06,f*5.22,1.52,1.02],[7.81,20.49,f*5.47,.61,.6],[8,20.94,f*5.49,.1]],14);
      sweep('blush',ear,[[8.94,16.62,f*4.88,.58,.7],[9.01,17.98,f*5.02,.75,.96],[8.08,20.28,f*5.53,.03]],12);
      oval('fur',H,12,11.08,f*3.11,2.87,2.2,2.02);
      for(const [ox,oy] of [[0,0],[.65,.05],[.35,-.45]])
        lump('blush',H,12.42+ox,11.19+oy,f*(5.13-.19*ox),.19,.16,.09);
    }
    for(const f of i===1?[0]:sides){
      const yaw=f?f*.96:Math.PI/2;
      const layer=(role,du,dv,depth,w,h,d)=>{
        // The mirrored cheek faces local -Z. Stack iris and glints outwards on both sides.
        if(f<0) depth=-depth;
        const x=(f?13.92:15.18)+Math.sin(yaw)*depth+Math.cos(yaw)*du;
        const z=f?(f*3.32+Math.cos(yaw)*depth-Math.sin(yaw)*du):0;
        oval(role,H,x,(i===1?13.8:13.72)+dv,z,w*(i===1?1.37:1),h,d,yaw,22);
      };
      layer('ink',0,.14,0,2.27,2.88,.63);
      layer('glint',.04,-.03,.15,2.11,2.63,.64);
      layer('eye',.37,-.04,.44,1.61,2.45,.57);
      layer('mint',.4,-.85,.58,1.46,1.61,.46);
      layer('ink',.52,.12,.79,1.14,1.96,.44);
      layer('glint',.2,1.15,1.19,.55,.68,.14);
      layer('glint',.91,.24,1.26,.21,.28,.08);
      if(f) for(let j=0;j<3;j++){
        const y=15.4-j*.91, x=12.71-.27*j, z=(4.94+.16*j)*f;
        sweep('ink',H,[[x,y,z,.23],[x-.63,y+.17,z+f*.53,.19],[x-1.04,y+.76,z+f*.65,.022]],8);
      }
    }
    // Each mouth keeps its own reach, jaw and spell attachment.
    const tip=[16.2,16.2,20.8,18.4,22.5,17.2][i], w=tip-13.45;
    const bill=i===3||i===4, long=i===2||bill;
    oval('mouth','jaw',13.7+w*.43,9.44,0,w*.52,.56,1.92);
    oval(i===5?'blush':'muzzle','jaw',13.54+w*.4,9.03,0,w*.55,.63,1.96);
    if(bill){
      sweep(i===4?'gold':'honey',H,[[13.56,10.78,0,2.73,1.56],[15.7,11,0,2.26,1.55],
        [tip-.85,10.62,0,1.16,1.05],[tip,9.22,0,.18,.2]],14);
    } else {
      oval(i===5?'blush':'muzzle',H,13.65+w*.38,10.52,0,w*.65,1.37,i===5?3.12:2.38);
      if(!long) for(const f of sides){
        sweep('mouth',H,[[tip-.77,9.58,f*1.87,.12],[tip-1.54,9.77,f*2.22,.12],[tip-2.12,10.16,f*2.4,.08],[tip-2.31,10.38,f*2.5,.03]]);
      }
      if(i===2) oval('fur',H,tip-1.44,10.8,0,1.66,1.31,2.14);
      for(const f of sides){
        oval('mouth',H,tip+(long?-.11:-.12),10.91,f*.92,.15,i===5?.45:.24,i===5?.36:.19);
        if(i===2) for(let k=0;k<4;k++)pointy('glint',H,[15.37+k*1.3,10.13,f*1.69],[15.54+k*1.3,9.07,f*1.79],.45);
      }
    }
    lock(H,[[6.3,16,0,2.7],[9.19,18.31,-1.2,2.05],[12.21,18.06,-3.17,1.52],
      [13.21,17.32,-.6,1.04],[12.39,17.94,3.89,1.45],[10.04,17,5.38,1.18],[9.43,15.72,5.25,.06]],1);
    lock(H,[[7.3,17,-2.4,2.1],[7.6,16,-5,1.94],[7.17,13.4,-5.55,1.82],
      [6.64,10.49,-5.92,1.37],[8.97,9.41,-5.72,.87],[9.31,10.62,-5.41,.02]],2);
  }
  if(slot==='horns'){
    if(i===0) for(let j=0;j<5;j++){
      const t=j/5, r=1.38*(1-t);
      sweep('gold',H,[[11.3+t*2.5,18+t*6,0,r],[11.8+t*2.5,19.2+t*6,0,Math.max(.06,r-.23)]],12);
      sweep('honey',H,[[11.34+t*2.5,18.1+t*6,0,r+.07],[11.48+t*2.5,18.46+t*6,0,r]],12);
    }
    else for(const f of sides){
      if(i===1) lock(H,[[6,16,f*3,.99],[4.3,16,f*6.6,1.16],[3.4,13,f*7,1],
        [5.36,11.6,f*7.31,.81],[6.36,13.4,f*7.1,.65],[5.3,13.67,f*7,.04]],2,['gold','honey','blush']);
      if(i===2){
        sweep('gold',H,[[8.56,16.7,f*2.4,.96],[7.1,20.22,f*3.74,.68],[4.8,22.2,f*5.44,.53],[4,24,f*6,.07]]);
        for(let j=0;j<2;j++){
          const x=8.15-2*j,y=21.56+1.31*j,z=f*(5.4+j*2);
          pointy('honey',H,[x-1.24,y-1.86,z-f*1.5],[x,y,z],.62);
          star(H,x,y,z,1.05,'jam');
        }
      }
      if(i===4) sweep('honey',H,[[10.32,17,f*2.61,1],[11.04,18.64,f*3.58,.82],[11.83,20.39,f*3.56,.12]]);
    }
  }
  if(slot==='neck'){
    const dx=i===3?3.5:0, dy=i===3?2.2:0;
    sweep('fur',N,[[3.91,6,0,3.15,3.42],[5.1,9,0,3.81,3.65],[6.94+dx,12.3+dy,0,2.88,3.35],[8.1+dx,13.75+dy,0,2.51,2.5]],18);
    // The bow and bell follow the chest, even when the head stretches forward.
    const x=8.8+dx*.29;
    for(const f of sides){
      sweep('jam',S,[[x,7.79,0,.61],[x-.39,8.34,f*2,1.49,.69],[x-.45,8.27,f*2.7,1.2,.62]],10);
      pointy('cherry',S,[x,7.31,f*.61],[x-.58,5.69,f*2.6],.72);
    }
    lump('jam',S,x,7.87,0,.88,.95,.96);
    oval('gold',S,x+.34,6.66,0,1.21,1.22,1.21);
    lump('honey',S,x+.42,6.68,0,1.25,.18,1.25);
    lump('ink',S,x+1.49,6.24,0,.12,.32,.27);
    if(i!==2) lock(N,[[5.01+dx,15.84+dy,0,2.57],[2.4+dx,15.45+dy,-.2,2.1],[1+dx,13.11+dy,.2,1.99],
      [-.4+dx,11.85+dy,.5,1.09],[-2+dx,13.09+dy,0,.035]]);
    if(i===1||i===4) for(let k=0;k<11;k++){
      const a=k*2*Math.PI/11,y=Math.cos(a),z=Math.sin(a);
      sweep(i===1?['teal','mint','jam'][k%3]:k%2?'wing':'blush',N,
        [[5,10+y*2,z*2,1.65],[3.72,10+y*5,z*5,1.92],[i===1?1.53:4.18,10+y*7,z*(i===1?6.7:8.44),i===1?.06:.83]],10);
    }
    if(i===2) for(let k=0;k<12;k++){
      const a=k*Math.PI/6;
      lump('jam',N,5.81,9.08+Math.cos(a)*4.39,Math.sin(a)*4.66,1.07,1.8,1.85);
      star(N,6.25,9.08+Math.cos(a)*5.98,Math.sin(a)*6.32,1.26);
    }
  }
  if(slot==='back'){
    if(i===0) for(const f of sides) lock(S,[[4,14,0,1.71],[3.53,13.63,f*3,1.53],[2.41,11.65,f*4.6,1.42],
      [.39,10.22,f*4.68,.94],[-.77,11.16,f*4.55,.56],[-.11,11.6,f*4.5,.06]],2);
    if(i===1) for(let k=0;k<7;k++){
      const x=1.56-1.64*k;
      star(B,x,13.18-.059*x*x,0,2.74-.1*k,['jam','gold','mint'][k%3]);
    }
    if(i===2){
      oval('wing',B,-2.74,11.76,0,7.03,4.7,5.6);
      oval('honey',B,-2.74,11.69,0,7.5,1.24,6.06);
      for(let k=-2;k<3;k++)for(const f of sides)
        lump(k%2?'jam':'mint',B,-2.74+2.36*k,14.35-.29*k*k,f*3.79,1.32,.91,1.09);
    }
    if(i===3) for(let j=0;j<5;j++){
      const x=.5-1.79*j,z=j%2?-2:1.7,y=14.92-.073*x*x+(j%2);
      lump('muzzle',B,x,y-2,z,.74,2.48,.7);
      lump(j%2?'jam':'wing',B,x,y,z,2,1.42,2);
      for(let k=-1;k<=1;k++) lump('glint',B,x+k,y+1.1,z+.61,.46,.47,.48);
    }
    if(i===4) for(const f of sides){
      const bone='wing_'+(f<0?'L':'R');
      for(let j=0;j<5;j++){
        sweep(['wing','mint','glint','blush','jam'][j],bone,[[1,10,f*2,1.35],[-1-j,12.5,f*6,2],
          [-1-j*2.45,15-j*.5,f*(12-.62*j),1.91],[-.84-j*2.85,18-j*.87,f*(14.25-.73*j),.05]],11);
      }
      star(bone,-1,13,f*7.5,2.1);
    }
  }
  if(slot==='tail'){
    const t='tail3';
    sweep('teal','tail1',[[-7.45,9.73,0,1.55],[-10.86,10.69,0,1.51]],12);
    oval('teal','tail2',-11.2,10.65,0,2.24,1.41,1.36);
    const strand=(p,colors)=>lock(t,[[-10.02,10.18,0,1.21],...p],2,colors);
    if(i===0) strand([[-13,12,0,2.24],[-16.14,10,0,2.14],[-16.2,6,0,1.91],
      [-18.8,3.32,0,1.67],[-21.1,4.74,0,1.14],[-20.17,6.5,0,.55],[-19.11,5.68,0,.02]]);
    if(i===1) {
      strand([[-15,9.69,0,.75],[-18.91,8.12,0,.85]]);
      oval('gold',t,-19.5,8,0,3.24,3.28,3.24);
      lump('honey',t,-19.5,8,0,3.61,.53,3.61);
      for(const f of sides) star(t,-19.5,7,f*3.12,1.19,'jam');
    }
    if(i===2){
      strand([[-15.3,11.23,0,1.52],[-17.43,14.36,0,1.38],[-15.37,16.57,0,.87]],['jam','gold','honey']);
      star(t,-14.49,16.36,0,2.84,'gold');
    }
    if(i===3) strand([[-14,11.96,0,.84],[-16,8.4,0,.71],[-20.63,7.06,0,.54],[-23.94,11.9,0,.017]],['jam','mint','gold']);
    if(i===4) strand([[-14,10.95,0,2.19],[-17.25,11.26,0,3.1],[-21.52,14.02,0,1.9],[-22.31,17.5,0,.05]],['jam','blush','muzzle','gold','jam']);
    if(i===5){
      strand([[-14,10,0,.58],[-17,7.2,0,.36],[-18.5,5.4,0,.47]],['fur','muzzle','fur']);
      oval('teal',t,-18.6,4,0,1.22,2.13,1.24);
      star(t,-18.6,5.6,0,1.86,'jam');
    }
  }
  if(slot==='legs'&&i===3){
    for(let j=0;j<6;j++) oval(j%2?'mint':'glint','slug',6-3*j,2.31,0,3.25,2.39,4.51);
    return;
  }
  if(slot!=='legs'&&slot!=='limbs') return;
  const count=slot==='legs'?i:Number(piece.at(-1));
  for(const f of sides) for(const row of ['FB','FNB','FMOB'][count]){
    const pivot={F:[4.34,2.9,4.43],B:[-5.39,-3.94,-5.34],N:[1.09,1.08,1.3],M:[-.6,-.61,-.44],O:[-2.19,-2.22,-2.03]};
    const [x,k,p]=pivot[row], extra='NMO'.includes(row), z=f*(extra?7.22:3.95), y=extra?6.1:4.11;
    const key=row+(f<0?'L':'R'), up='leg_'+key+'_up',low='leg_'+key+'_low',paw='paw_'+key;
    const r=extra?(count===2?.76:1.12):1.6;
    if(slot==='legs'){
      sweep('fur',up,[[x,8,f*3.3,r*1.34],[x,7,f*4.05,r*1.38],[k,y,z,r*.84]],13);
      oval('fur',low,k,y,z,r*.9,r*.9,r*.9,0,10);
      sweep('fur',low,[[k,y,z,r*.83],[p,2.01,z,r*1.01],[p,1.24,z,r*1.02]],13);
    } else if(i===3){
      sweep('wing',up,[[x,8,f*3.3,r*1.16],[x,7.52,f*4.47,r*1.45],[k,y,z,r]],12);
      sweep('wing',low,[[k,y+.47,z,r],[p,2.1,z,r*.82],[p+1.1,.83,z+f*r,r*.63],[p+2.24,1.58,z+f*r,.04]],12);
      for(let j=0;j<3;j++)lump('blush',low,p,1.41+j*.99,z+f*r*.76,r*.42,.41,.37);
    } else {
      oval(i===2?'gold':'hoof',paw,p+.22,1.07,z,r*1.18,1.17,r*1.09,0,12);
      if(i===1) {
        sweep('jam',paw,[[p,1.43,z,r*1.19],[p,2.12,z,r*1.19]],12);
        star(paw,p,1.75,z+f*r*1.25,.71);
      } else for(let j=-1;j<=1;j++){
        if(i===0) lump('honey',paw,p+r*1.16,.77,z+j*r*.53,r*.42,.58,r*.29);
        else sweep('jam',paw,[[p+r*.63,1.14,z+j*r*.59,r*.46],[p+r*1.64,.89,z+j*r*.7,r*.37],[p+r*1.92,.19,z+j*r*.74,.05]]);
      }
    }
  }
}

// Candy-coloured quartz, flowering cherries and spiral topiary. Only the
// silhouettes change. The original scenery placements and collisions remain.
export function garden(piece,w,h,d,{sweep,lump,pillar,pointy,rand}){
  if(/^rock|^stone|^cairn/.test(piece)){
    const big=/^rock/.test(piece), r=big?3.8:w;
    pillar('stone_dark',0,0,0,r,h*.17,r*.92);
    pillar('honey',0,h*.15,0,r*.91,h*.09,r*.83);
    if(big){
      for(const f of sides) lump('jam',null,f*1.45,6.58,0,2.22,2.37,1.87);
      sweep('jam',null,[[0,2,0,.14],[0,5.7,0,3.36,1.85],[0,6.7,0,1.12,1.36]],12);
      for(const f of sides) lump('glint',null,2,7.68,f*1.53,.68,.6,.31);
    } else {
      sweep(piece.endsWith('tall')?'mint':'wing',null,[[0,h*.18,0,r*.69],[0,h*.74,0,r*.88],[0,h,0,.05]],6);
      for(const f of sides) pointy('blush',null,[f*r*.48,h*.17,0],[f*r*1.13,h*.68,0],r*.51);
    }
  } else if(/^oak|^pine/.test(piece)){
    const pine=piece.startsWith('pine'), far=piece.includes('far');
    sweep('bark',null,[[0,0,0,w*.23],[-.14*w,h*.37,0,w*.145],[0,h*.7,0,w*.11]],7);
    if(pine) for(let k=0;k<3;k++){
      const y=h*(.19+.19*k),r=w*(1-.23*k);
      sweep(k===1?'mint':'leaf_pine',null,[[0,y,0,r*.45],[0,y+h*.03,0,r],[0,y+h*.13,0,r*.91],[0,y+h*.46,0,.02]],10,.16);
    } else {
      lump('petal_pink',null,0,h*.77,0,w*.73,h*.289,w*.73,far?6:9);
      for(let k=0;k<(far?3:6);k++){
        const a=k*2.4,x=Math.sin(a)*w*.58,z=Math.cos(a)*w*.58,y=h*(.49+k*.038);
        lump(k%2?'petal_pink':'blush',null,x,y,z,w*.57,h*.21,w*.57,far?5:8);
        if(!far) {
          pointy('bark',null,[0,h*.32,0],[x,y,z],w*.115);
          lump('petal_white',null,x*1.89,y,z*1.89,w*.122,h*.054,w*.122,5);
        }
      }
    }
  } else if(/^bush/.test(piece)){
    for(const f of [-1,0,1]) lump(f?'leaf_bush':'leaf',null,f*w*.55,h*.42,0,w*.59,h*(f?.36:.61),d,7);
    for(let k=0;k<4;k++) lump('petal_pink',null,(rand()-.5)*w*1.44,h*.81,(rand()-.5)*d,h*.18,h*.18,h*.18,5);
  } else if(/^flowers/.test(piece)){
    pillar('leaf',0,0,0,.09,h*.83,.09,4);
    sweep('petal_white',null,[[0,h*.6,0,w*.14],[0,h*.81,0,w],[0,h*.98,0,w*.78]],10,.62);
    lump('gold',null,0,h,0,w*.34,h*.29,w*.34,6);
  } else {
    for(const f of [-1,0,1])pointy('grass',null,[0,0,0],[f*w,h*(f?.7:1),f*d],w*.23,4);
  }
}
