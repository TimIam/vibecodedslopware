// Homecoming. Three moving illustrations, timed against the ending lullaby.
// All motion uses the ending simulation clock. Nothing advances while the game is suspended.
import { coatRamp, hash } from './art.js';

const plates = {
  // sky, horizon, sun, far ridge, hill, meadow, ink, leaves, glints, blossoms, stone, coat
  storybook: ['#326581','#ffb178','#fff2af','#b17366','#69495c','#255754','#132634','#78aa60','#ffe897','#f56959','#688493','#985128'],
  pixel:     ['#533687','#fa785c','#ffe974','#ab496f','#653663','#333866','#1c173b','#649f5c','#fff49e','#fa5077','#87749e','#9b5727'],
  moonrise:  ['#08132d','#478b9a','#fff7d5','#275674','#183257','#122444','#070e27','#468698','#ffca73','#ff9460','#457086','#834b37'],
  sugar:     ['#946bdb','#ffbbcd','#fffaae','#eb8aca','#9d6ecc','#734d9e','#462559','#53d3bd','#fff48f','#ff5491','#9b84d4','#ffae71'],
  ashen:     ['#281831','#ee6039','#ffdc7d','#9d3e37','#552132','#361a22','#190e1a','#a24426','#ffc268','#ff552c','#64464f','#694341'],
  storm:     ['#224897','#fc9666','#ffed92','#885f94','#3e3980','#133a59','#111d46','#18a8aa','#ffc455','#37edfc','#4263a4','#2b68b8'],
  choir:     ['#1e2a35','#ccd184','#fcffba','#737952','#4b513e','#323732','#110f1b','#72774a','#eac06b','#c7ff61','#55605d','#8c3030'],
  dust:      ['#666954','#ecae63','#ffffbb','#b17a50','#7c4639','#53322a','#221c21','#9a883b','#fcda77','#b9ff61','#787062','#90634a'],
  brass:     ['#1f3a47','#e89a56','#ffe3a6','#7f6250','#4d4743','#33403b','#16110e','#8c8a46','#ffc75e','#e8743c','#6f6c67','#7b4b2d'],
  real:      ['#164063','#efac81','#fff7d2','#937781','#485165','#194046','#0e1c2a','#71975f','#ffe4b3','#ecebfd','#607480','#8a5235'],
};
const names = { storybook:'Storybook', pixel:'Classic', moonrise:'Moonrise', sugar:'Sugarbell', ashen:'Ashen Crown', storm:'Stormvale', choir:'Iron Choir', dust:'Dustwave', brass:'Brasswick', real:'Realism' };
export const duration = 39;
const { sin, cos, PI } = Math, TAU = 2*PI;
const ramp = (a,b,t) => Math.max(0, Math.min(1,(t-a)/(b-a)));
const ease = (a,b,t) => { const q=ramp(a,b,t); return q*q*(3-2*q); };
const rand = i => hash(i, 91);
const mix = (a,b,t) => '#' + [1,3,5].map(i => {
  const n = parseInt(a.slice(i,i+2),16), m = parseInt(b.slice(i,i+2),16);
  return Math.round(n+(m-n)*t).toString(16).padStart(2,'0');
}).join('');
const leaf = 'M0 0 Q-8 -17 0 -34 Q12 -15 0 0';
const heart = 'M0 8 Q-17 -4 -8 -9 Q-3 -11 0 -6 Q4 -12 9 -9 Q17 -3 0 8';
const star = 'M0 -16 Q2 -2 10 0 Q2 2 0 16 Q-2 2 -10 0 Q-2 -2 0 -16';
const paths = new Map();
for (const path of [leaf,heart,star]) paths.set(path, new Path2D(path));

export function homecoming(id, look, bossName, calm, skip) {
  const [sky, peach, sun, mist, hill, turf, ink, green, light, bloom, stone, natural] = plates[id];
  const sugar=id==='sugar', ash=id==='ashen', storm=id==='storm', dust=id==='dust', choir=id==='choir', brass=id==='brass';
  const moon=id==='moonrise', real=id==='real', pixel=id==='pixel', metal=ash||choir||dust||storm||brass;
  const fur = (look.cow || look.fur) ? coatRamp(look)[3] : natural;
  const shade = mix(fur,ink,.48), shine = mix(fur,light,.38);
  const frame = document.createElement('div');
  frame.id = 'homecoming';
  frame.style.cssText = 'position:fixed;inset:'+(document.querySelector('.site-topbar')?'52px':'0')+' 0 0;z-index:50;background:#080612;display:grid;place-items:center;touch-action:none;cursor:pointer';
  const view = document.createElement('canvas');
  view.width=1920; view.height=1080;
  view.style.cssText='display:block;width:min(100%,calc((100dvh - '+(document.querySelector('.site-topbar')?'52px':'0px')+') * 16 / 9));height:auto';
  view.setAttribute('role','img');
  frame.append(view);
  document.body.append(frame);
  frame.addEventListener('pointerdown', e=>{ e.preventDefault(); skip(); });
  const out=view.getContext('2d',{alpha:false});
  const plane=document.createElement('canvas');
  plane.width=pixel?320:view.width; plane.height=pixel?180:view.height;
  const c=plane.getContext('2d',{alpha:false});
  c.lineCap=c.lineJoin='round';
  out.imageSmoothingEnabled=!pixel;
  function at(x,y,s,angle,draw,sy=s) {
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(s,sy); draw(); c.restore();
  }
  function path(d,fill,line,w=3) {
    const p=paths.get(d)||new Path2D(d);
    if(fill){ c.fillStyle=fill; c.fill(p); }
    if(line){ c.strokeStyle=line; c.lineWidth=w; c.stroke(p); }
  }
  function oval(x,y,w,h,color) {
    c.fillStyle=color; c.beginPath(); c.ellipse(x,y,w,h,0,0,TAU);c.fill();
  }
  function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function grad(y,h,...cols) {
    const g=c.createLinearGradient(0,y,0,y+h);
    cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col)); return g;
  }
  function glow(x,y,r,col) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');box(x-r,y-r,2*r,2*r,g);
  }
  function fir(x,y,s,color) {
    at(x,y,s,0,()=>{
      if(dust){
        path('M-7 0V-29Q-34 -27 -30 -53Q-27 -60 -23 -53Q-25 -37 -7 -39V-76Q0 -84 6 -76V-49Q21 -48 20 -68Q28 -76 28 -66Q31 -41 6 -39V0Z',color);
      }else if(sugar){
        box(-4,-52,8,52,color);oval(-10,-40,19,22,color);oval(12,-42,17,18,color);oval(0,-65,18,30,color);
      }else{
        path('M-4 0L-3 -22L-28 -14L-11 -41L-23 -36L-8 -63L-15 -60L0 -102L14 -59L8 -63L21 -37L12 -41L28 -15L3 -22L4 0Z',color);
      }
    });
  }
  // Brasswick: a toothed wheel with a hub and spokes, drawn round its own centre.
  function cog(x,y,r,turn,color) {
    at(x,y,1,turn,()=>{
      for(let i=0;i<12;i++)at(0,0,1,TAU*i/12,()=>path('M'+(-r*.11)+' '+(-r*.9)+'L'+(-r*.07)+' '+(-r*1.13)+'H'+(r*.07)+'L'+(r*.11)+' '+(-r*.9)+'Z',color));
      c.strokeStyle=color;c.lineWidth=r*.17;c.beginPath();c.arc(0,0,r*.86,0,TAU);c.stroke();
      for(let i=0;i<5;i++)at(0,0,1,TAU*i/5,()=>box(-r*.05,-r*.8,r*.1,r*.8,color));
      oval(0,0,r*.2,r*.2,color);
    });
  }
  function smoke(t,x,y,s) {
    for(let i=0;i<7;i++){
      const f=calm?i/7:(t*.16+i/7)%1;
      c.globalAlpha=.34*Math.min(1,f*6)*(1-f);
      oval(x-(26+i)*f*s,y-96*f*s+sin(i*4)*5,(8+25*f)*s,(7+19*f)*s,mix(stone,sun,.5));
    }
    c.globalAlpha=1;
  }
  function skyPlate(t,night) {
    const x=night?892:387, y=night?226:232+3*t;
    box(-150,-100,1650,870,grad(0,465,night?mix(ink,sky,.5):sky,night?sky:mix(sky,peach,.58),night?mix(sky,peach,.74):peach));
    if(real) {
      for(let i=0;i<5;i++) {
        const g=c.createLinearGradient(0,70,0,316);
        g.addColorStop(0,'#d2ffce00');g.addColorStop(.53,'#8effd328');g.addColorStop(1,'#5fe7f600');
        at(-45,54+i*15,1,0,()=>path('M-45 64C323 316 402 -72 801 75S1021 22 1415 35V240C1000 81 944 357 752 200S144 400 -46 230Z',g));
      }
    }
    if(sugar) for(let i=0;i<5;i++){
      c.beginPath();c.arc(710,597,512-i*15,PI,2*PI);c.lineWidth=16;c.strokeStyle=['#ff6f99','#ffb371','#ffe47e','#67ecde','#c9b7ff'][i]+'70';c.stroke();
    }
    for(let i=0;i<118;i++){
      const u=rand(3*i)*1350, v=rand(i+862)*385;
      const q=(1+.55*sin(t*2+i))*(night?1:.48);
      if(i%11===0)at(u,v,.54*q,0,()=>path(star,sun));
      else oval(u,v,q,q,sun);
    }
    glow(x,y,330,sun+'77');
    const r=night?92:111;
    oval(x,y,r,r,sun);
    if(ash || moon || choir)oval(x+(moon?31:0),y-(moon?17:0),r*(moon?.9:.93),r*(moon?.9:.93),mix(ink,sky,.4));
    if(choir||storm){
      for(let i=0;i<24;i++) at(x,y,1,TAU*i/24,()=>path('M-3 -120L0 -'+(i%3?146:180)+'L3 -120Z',light));
      c.strokeStyle=light;c.lineWidth=2;c.beginPath();c.arc(x,y,114,0,TAU);c.stroke();
    }
    if(dust)for(let i=0;i<7;i++)box(x-r-2,y+7+i*14,r*2+4,i+1,peach);
    if(storm)oval(x+154,y-81,26,26,'#acfffc');
    if(brass){
      const turn=calm?0:t*.09, wheel=light+'3d';
      cog(x,y,r*1.5,turn,wheel);cog(x+r*2.53,y-r*.62,r*.93,-turn*1.6+.13,wheel);cog(x-r*2.27,y+r*.5,r*.68,-turn*2.2,wheel);
      // the evening airship, going home as well
      at(night?332+t*5:640+t*7,night?188:142,night?.74:.86,sin(t*.7)*.015,()=>{
        path('M-104 0Q-66 -43 22 -39Q92 -32 108 0Q92 32 22 39Q-66 43 -104 0Z',mix(hill,peach,.3),ink,3);
        path('M-96 -4L-131 -31L-123 0L-131 31L-96 4Z',bloom,ink,3);
        path('M-76 -24Q8 -44 88 -20M-82 0H106M-76 24Q8 44 88 20',null,light+'a8',2);
        path('M-30 44H34L26 61H-21Z',hill,ink,3);
        for(let i=0;i<4;i++)box(-19+12*i,48,6,6,light);
        path('M-25 37L-21 46M30 37L26 46',null,ink,2);
      });
    }
    for(let i=0;i<17;i++){
      const xx=rand(i+400)*1600-200+(calm?0:t*(i%3+1)*2), yy=rand(i+1000)*232+75;
      at(xx,yy,.3+rand(40+i)*1.2,0,()=>path('M-141 0Q-128 -6 -89 -8Q-79 -25 -40 -20Q-20 -57 19 -32Q56 -40 67 -17Q93 -21 103 -8L171 0Z',sun+(moon?'17':'32')));
    }
    for(let j=0;j<3;j++){
      const h=night?428:367, color=j===0?mix(mist,night?sky:peach,.32):j===1?mist:hill;
      let d='M-190 650';
      for(let i=-3;i<26;i++){
        const xx=i*67, yy=h+j*43-rand(i+j*91)*110-50*cos(i*.62+j);
        if(dust) d+='L'+(xx-15)+' '+yy+'h44';
        else if(sugar) d+='Q'+(xx-32)+' '+(yy-49)+' '+xx+' '+yy;
        else d+='L'+xx+' '+yy;
      }
      path(d+'V720H-190Z',color);
    }
    if(real) {
      for(let i=0;i<170;i++){
        const xx=rand(i+660)*1400-60;
        fir(xx,446+cos(xx/95)*40,rand(i+723)*1.4,mix(turf,hill,.62));
      }
    }
    if(moon) for(let i=0;i<112;i++) box(rand(i+207)*1300,rand(i+33)*345+64,rand(i+31)*102,1,sun+'25');
  }
  function ruins(t) {
    // The battle is over. A tattered banner still moves above the empty court.
    at(922,364,1,0,()=>{
      path('M-190 36L-110 -41L-57 -55L6 -36L64 -57L128 -25L194 44Z',hill);
      for(const [x,h] of [[-99,105],[-46,65],[3,170],[57,95],[98,143]]){
        at(x,-h,1,0,()=>{
          box(-18,0,36,h-12,hill);
          if(choir||ash) path('M-25 0L-15 -18L-10 -8L0 -69L10 -6L18 -22L23 0Z',hill);
          else if(!dust && h===143)path('M-26 0L0 -62L26 0Z',hill);
          else path('M-21 4V-15H-12V-7H-5V-22H4V-6H13V-12H21V5Z',hill);
          for(let i=0;i<2;i++)box(-12+16*i,17,6,15,light);
        });
      }
      box(-1,-260,3,99,hill);
      at(0,-260,1,0,()=>path('M0 0 Q22 -14 50 2 T102 '+(sin(t*2)*8-3)+' L71 15L103 22 Q69 39 41 25 Q20 15 0 32Z',bloom));
      if(brass)for(const [x,h] of [[-176,104],[-151,76],[158,122]]){
        path('M'+(x-11)+' 0L'+(x-8)+' '+-h+'H'+(x+8)+'L'+(x+11)+' 0Z',hill,ink,2);
        box(x-11,-h-6,22,8,light+'b0');box(x-10,-h*.5,20,4,light+'70');
        smoke(t,x,-h-8,.8);
      }
      if(dust||choir)for(const x of [-181,155]){
        at(x,-11,.9,0,()=>path('M-28 0L0 -149L28 0M-15 -79L18 -79L-21 -44L24 -44L-27 -9M-36 -76H36M-27 -113H27',null,hill,5));
      }
    });
    for(let i=0;i<7;i++){
      const x=720-i*48-t*28,y=139+sin(i*5)*21-t*4;
      at(x,y,1,0,()=>{const a=8*sin(t*4+i); path('M-14 '+a+' Q-7 -4 0 3 Q8 -4 14 '+a,null,ink,2.8);});
    }
  }

  function bank(t,night) {
    for(let i=0;i<85;i++){
      const x=i*18-100;
      const h=465-48*cos(x/194);
      fir(x,h,.3+rand(i+487)*.92,hill);
    }
    path('M-150 381 Q70 340 492 437 Q771 486 1053 396 Q1234 343 1450 384 V830H-150Z',grad(414,280,mix(green,turf,.4),turf,ink));
    if(!night) {
      path('M882 401 C773 412 500 403 679 440 C831 477 1013 481 856 542 Q685 631 323 734 H-119 Q143 623 428 579 C695 536 922 503 649 449 Q464 406 882 401',grad(402,303,light,mix(peach,turf,.5),turf));
      for(let i=0;i<19;i++){
        const a=i*.12;
        oval(661+143*sin(a*3)-Math.max(0,(a-1.1)*360),444+40*a*a,6+a*5,1+a,light+'72');
      }
    }else{
      oval(600,541,500,74,turf);
      glow(617,540,247,light+'52');
    }
    for(let i=0;i<202;i++){
      const x=rand(i+310)*1480-100, y=455+rand(i+473)*238;
      const col=[sun+'46',green,ink+'77',bloom][i%4];
      oval(x,y,rand(i)*15+2,1+rand(i+4)*2,col);
    }
    for(let i=0;i<8;i++){
      const x=i<4?i*64-20:1299-(i-4)*54;
      fir(x,497,2+rand(i+708)*2.4-i%4*.5,i%2?turf:mix(turf,ink,.35));
    }
  }
  function flowers(t) {
    for(let i=0;i<80;i++) {
      const x=rand(i+212)*1450-90, y=568+rand(i+88)*172;
      const s=(.52+rand(i+316)*1.2)*(y-458)/184, a=calm?0:sin(t*2.4+i)*.12;
      at(x,y,s,a,()=>{
        at(0,0,1,-.95,()=>path(leaf,turf));
        at(0,0,1,.8,()=>path(leaf,green));
        if(i%3===0){
          path('M0 0 Q5 -26 0 -48',null,green,2);
          at(0,-41,.92,a,()=>{
            const color=[bloom,sun,light][(i/3)%3];
            if(ash||storm||choir) path('M0 -22L8 -6L0 12L-9 -5Z',color);
            else for(let j=0;j<5;j++) at(0,0,1,j*TAU/5,()=>oval(0,-7,5,7,color));
            oval(0,0,4,4,ink);oval(0,-1,3,3,light);
          });
        } else path(leaf,i%2?turf:ink);
      });
    }
    for(const x of [0,1280])at(x,0,x? -1:1,0,()=>{
      path('M-50 668Q62 471 19 401L-55 214L-85 -94H272Q52 26 98 269Q81 523 197 661Z',ink);
      path('M65 268 Q148 106 337 86Q206 85 114 153Q118 58 264 15L100 -6Z',ink);
      for(let i=0;i<51;i++){
        const xx=rand(i+905)*349, yy=135-xx*.37+rand(70+i)*92;
        at(xx,yy,1.9,i*.56,()=>path(leaf,i%3?ink:turf));
        oval(xx,yy-57,55,54,ink);
      }
    },1);
    for(let i=0;i<65;i++){
      const x=rand(i)*1400-60+(calm?0:24*sin(i+t*.8)), y=588-rand(i+490)*421-17*cos(i+t);
      const r=(1+sin(i+t*1.8))*.6+.65;
      if(i%4===0)glow(x,y,9*r,light+'90');
      oval(x,y,r,r,light);
    }
  }
  function rock(x,y,s,other) {
    at(x,y,s,other?.08:-.07,()=>{
      oval(0,1,125,19,ink+'89');
      path('M-110 -18L-95 -89L-61 -131L27 -143L82 -113L104 -41L90 -5Q16 13 -90 0Z',grad(-125,130,mix(stone,sun,.29),stone,mix(stone,ink,.5)),ink,6);
      path('M-95 -86L-61 -128L27 -140L79 -111L46 -82L-45 -70Z',mix(stone,sun,.37));
      path('M46 -82L80 -110L101 -41L88 -7L30 -4L18 -38Z',mix(stone,ink,.42));
      path('M-51 -69L-28 -42L-32 -31L-10 -11M-29 -42L-2 -48',null,ink+'89',3);
      path('M-100 -75Q-103 -99 -75 -103Q-63 -143 -32 -132Q-8 -156 22 -141Q66 -145 78 -113Q44 -95 29 -111Q24 -82 -11 -94L-23 -77Q-43 -89 -67 -72Z',green,ink,3);
      path('M-81 -106Q-53 -136 -34 -126Q-13 -148 23 -137Q5 -121 -22 -120Q-46 -107 -81 -106',mix(green,sun,.47));
      for(let i=0;i<19;i++) oval(rand(i+201)*130-74,rand(i+82)*40-62,2+rand(i)*4,2,light+'43');
      for(let i=0;i<5;i++)at(-61+i*5,-106,rand(i)*.64+.5,i*.6-1,()=>path(leaf,light));
    });
  }
  function crown(x,y,s,a) {
    at(x,y,s,a,()=>{
      path('M-76 -65L-38 -34L0 -86L38 -34L76 -65L61 -5Q0 10 -61 -5Z',grad(-72,76,'#ffffa7','#ffbc38','#ae4b22'),ink,6);
      path('M-64 -22Q0 -8 64 -22L62 -4Q-2 11 -62 -4Z','#ffdb5f',ink,4);
      path('M0 -61L14 -41L0 -23L-14 -41Z',bloom,ink,3);
      for(const k of [-1,0,1]){oval(k*76,k?-65:-86,9,9,ink);oval(k*76,k?-65:-86,6,6,sun);}
      path('M-48 -15L-25 -12M18 -12L50 -15',null,sun,4);
    });
  }
  let gaugeT=0;
  function regalia() {
    if(look.cow||!metal)return;
    const enamel=storm?'#2051a4':choir?'#9a2733':dust?'#727354':brass?'#a4652b':'#44333b';
    path('M-122 -57L-134 -120L-92 -96L-71 -158L0 -129L71 -158L92 -96L134 -120L122 -57L0 -19Z',enamel,ink,8);
    path('M-112 -96L-77 -69L0 -102L77 -69L112 -96M-119 -66L0 -37L119 -66',null,light,6);
    if(choir)for(const k of [-1,1])at(k*80,-72,k,0,()=>path('M0 10L62 -61L40 -13L98 -24L44 28Z',light,ink,4),1);
    if(dust) {
      box(-51,-127,102,41,ink);
      for(let i=0;i<7;i++)box(-43+13*i,-119,9,25,i<5?bloom:hill);
    }else if(brass) {
      // a riveted boiler collar with its pressure gauge, safely in the gold
      for(let i=0;i<9;i++)oval(-96+24*i,-76+Math.abs(i-4)*-5,3.6,3.6,light);
      oval(0,-104,29,29,ink);oval(0,-104,24,24,'#fff2cf');
      for(let i=0;i<7;i++)at(0,-104,1,-1.9+i*.63,()=>box(-1.2,-22,2.4,6,ink));
      at(0,-104,1,.55+.12*sin(gaugeT*3),()=>path('M-3 0L0 -19L3 0Z',bloom));oval(0,-104,3.4,3.4,ink);
    }else path('M0 -132L23 -105L0 -74L-23 -105Z',bloom,light,5);
  }
  function horn(k) {
    at(76*k,-67,k,-k*.13,()=>{
      if(look.horns===3 || sugar) return;
      const bone=grad(-86,118,'#fff8c7',light,'#b1683d');
      if(look.horns===2) {
        path('M0 8Q88 -47 64 -124M47 -37L24 -99M63 -67L99 -88',null,ink,21);
        path('M0 8Q88 -47 64 -124M47 -37L24 -99M63 -67L99 -88',null,light,12);
      } else if(look.horns===1) {
        path('M-5 -3C46 -91 123 -41 85 12Q50 56 34 5Q58 23 64 -3Q56 -30 14 20Z',bone,ink,6);
      } else at(0,0,look.horns===4?.52:1,0,()=>{
        path('M-16 -15Q67 -16 81 -83Q107 12 12 35Q-16 24 -16 -15Z',bone,ink,6);
        path('M29 -17L41 17M47 -29L60 1',null,ink+'50',4);
      });
    },1);
  }
  function face(t, closed) {
    gaugeT=calm?0:t;
    for(const k of [-1,1]) {
      at(k*87,-44,k,0,()=>path('M-18 0Q-6 -70 38 -55Q42 -20 7 10Z',fur,ink,6),1);
      horn(k);
    }
    path('M-98 -45Q-83 -115 -12 -101Q71 -115 101 -48L119 2L100 -3L115 43L89 34Q92 87 0 88Q-83 90 -90 44L-115 54L-99 9L-119 14Z',grad(-95,164,shine,fur,shade),ink,7);
    if(look.cow)path('M-93 -54 Q-60 -107 2 -91 Q-23 -55 -14 -25 Q-71 32 -93 -54 M82 64Q44 63 94 17L103 31Z',ink);
    for(const k of [-1,1])at(k*94,5,k,0,()=>{
      path('M-29 22L-1 14L-12 26L6 23L-11 36',shine);
    },1);
    if (sugar) {
      path('M-94 -62Q-128 -126 -43 -99Q110 -154 118 -33Q62 -91 20 -59Q-69 -23 -94 -62Z','#ff3381',ink,6);
      path('M-96 -83Q-54 -48 23 -90Q73 -113 101 -71',null,'#3bffdb',17);
      path('M-15 -90L0 -164L19 -90Q5 -81 -15 -90Z',light,ink,5);
    } else {
      path('M-48 -94Q-8 -137 37 -109L63 -86Q-1 -100 -14 -63L-13 -91L-48 -67Z',shine);
      if(real)for(let k=0;k<180;k++){
        const x=rand(k+9)*164-82,y=rand(k+124)*122-72;
        at(x,y,.18+rand(k)*.22,PI-.43*x/82,()=>path(leaf,k%3?shine+'5a':ink+'51'));
      }
      regalia();
    }
    const squeezed=closed?0:ease(.035,.096,Math.abs((t+.67)%3.21-1.6));
    for(const side of look.head===1?[0]:[-1,1])at(side*47,-9,sugar?1.24:1,0,()=>{
      if(squeezed<.13)path('M-18 -2Q-3 13 18 -3',null,ink,7);
      else at(0,0,1,0,()=>{
        oval(0,0,23,29,ink);oval(0,1,19,24,sugar?'#fff':light);
        const follow=ease(12.3,13.4,t)-ease(15,16,t);
        c.translate(-5*follow,-6*Math.sin(ramp(12.32,14.22,t)*PI));
        oval(-3,2,13,20,sugar?'#13dac2':bloom);oval(-4,2,10,17,ink);
        oval(-8,-7,5,7,'#fff'); oval(2,10,2,3,'#fff');
      },squeezed);
      if(!sugar)path('M-23 -35Q-5 -45 16 -36',null,ink,7);
    });
    if(brass&&!look.cow&&look.head!==1) {
      c.strokeStyle=ink;c.lineWidth=13;c.beginPath();c.arc(47,-9,33,0,TAU);c.stroke();
      c.strokeStyle=light;c.lineWidth=7;c.stroke();
      path('M76 8Q104 44 82 82',null,light,3);
      if(!closed)path('M30 -20Q36 -33 49 -35',null,'#fff8e4',4);
    }
    if(look.head===3||look.head===4)path('M-51 38Q0 -9 51 38L0 85Z',light,ink,6);
    else at(0,47,look.head===2?1.24:1,0,()=>{
      oval(0,2,65,43,ink);oval(0,0,60,38,look.cow||look.head===5?'#ed9891':mix(fur,sun,.48));
      for(const k of [-1,1])oval(k*21,-5,8,6,ink);
      path('M-28 11Q0 29 28 11',null,ink,5);
    });
    if(!look.cow&&!sugar)for(const k of [-1,1])at(k*54,61,k,0,()=>path('M-5 5L15 -20L11 12Z',sun,ink,3),1);
  }
  function boss(t,x,y,s,sleep,walk) {
    const gait=walk?sin(t*5):0, breathe=sin(t*2.6)*2;
    at(x,y,s,0,()=>{
      oval(0,7,158,24,ink+'91');
      const settle=137-73*sleep+Math.abs(gait)*9+breathe;
      oval(0,-settle*.91,141,settle*.83,ink);oval(0,-settle*.91,134,settle*.79,shade);
      for(const k of [-1,1])at(k*83,-18-gait*k*16,1,0,()=>{
        oval(0,-4,52,36,ink);oval(0,-5,46,30,fur);
        for(let i=-1;i<=1;i++)oval(i*23,15,8,11,look.limbs===1?ink:sun);
      });
      at(0,-settle,1,gait*.054-.12*sleep,()=>face(t,sleep>.72));
    });
  }

  function shot(t) {
    const opening=t<8, arrival=t>=8&&t<16, credits=ease(23,25,t);
    const travel=ease(8,12.9,t);
    const zoom=opening?1.08-.08*ease(0,8,t):arrival?1.1-.1*travel:1.24-.24*ease(16,24,t);
    c.setTransform(plane.width/1280,0,0,plane.height/720,0,0);
    at(640,360,calm?1:zoom,0,()=>{
      c.translate(-640,-360);
      skyPlate(t,!opening);
      if(opening)ruins(t);
      bank(t,!opening);
      if(opening) {
        const walk=ramp(0,8,t);
        const size=.25+.59*walk, x=728-264*walk, y=457+147*walk;
        boss(t,x,y,size,0,true);
        crown(x,y-size*(234+9*Math.abs(sin(t*5))),size*.82,.09*sin(t*5));
      }else{
        const x=arrival?1106-436*travel:640-222*credits;
        const y=arrival?561:556, s=arrival?.92:1.17;
        const sleepy=ease(18,21,t);
        at(642-222*credits,0,1,0,()=>{
          rock(-221,547,1.16,false); rock(204,550,.96,true);
        });
        const toss = ease(11.8,12.23,t)-ease(12.23,12.5,t);
        const spring = ease(12.22,12.48,t)-ease(12.48,12.87,t);
        boss(t,x,y+16*toss-23*spring,s,sleepy,arrival&&t<12.7);
        if(arrival) {
          const f=ramp(12.45,14.22,t);
          const arc=4*f*(1-f);
          const bob=13*Math.exp(-8*Math.max(0,t-14.22))*Math.abs(sin(18*Math.max(0,t-14.22)));
          if(!calm) for(let j=0;j<16;j++){
            const u=ramp(12.45,14.22,t-.027*j);
            if(u>0 && u<1) at(670-252*u,342+42*u-816*u*(1-u)+sin(j*2)*24,.28+.43*(1-j/16),j,()=>path(star,light));
          }
          crown(x+(418-x)*f, y-220+42*f-204*arc-bob+16*toss-23*spring,.8+.11*f,-.14+f*TAU);
        }else {
          crown(421-222*credits,387,.97,-.13);
          for(let i=0;i<6;i++){
            const f=((t-16)*.38+i/6)%1;
            at(x+162*sin(i*8)+18*cos(t+i),339-217*f,1.46*sin(f*PI),.24*sin(i+t),()=>path(heart,sugar?'#ff3287':bloom,sun,1.2));
          }
          // A tiny night visitor settles on Other Rock.
          const land=ease(16,20,t);
          at(x+209+220*(1-land),407-170*(1-land)+11*sin(t*5)*(1-land),1,0,()=>{
            for(const k of [-1,1]) at(0,0,k*(.65+.32*cos(t*(land<1?14:3))),0,()=>{
              path('M0 0C-4 -52 54 -39 25 -15Q45 12 0 0',light,ink,3);oval(19,-23,5,5,bloom);
            },1);
            oval(0,-6,4,10,ink);
          });
        }
      }
      flowers(t);
    });
    if(moon) {
      // Cut marks in the print follow the paper, independent of the drifting sky.
      for(let i=0;i<1250;i++)box(rand(i)*1280,rand(i+42)*720,rand(i+85)*29,.86,i%2?'#0809172f':'#ffeac117');
    }
    if(real||ash||dust||brass) {
      for(let i=0;i<920;i++)oval(rand(i+91)*1280,rand(i+39)*720,rand(i+606)*2,1,light+'21');
    }
    if(pixel)for(let i=0;i<720;i+=8)box(0,i,1280,4,ink+'19');
    if(credits>0){
      c.globalAlpha=credits;
      const side=c.createLinearGradient(566,0,880,0);
      side.addColorStop(0,ink+'00');side.addColorStop(1,ink+'fd');box(540,0,740,720,side);
      c.globalAlpha=1;
    }
    box(0,0,1280,54,'#0b0813');box(0,626,1280,94,'#0b0813');
    box(0,54,1280,2,light);box(0,624,1280,2,light);
  }
  const credits = [
    ['Brought to you by','vibecodedslopware.com'],
    ['Starring',bossName || 'The Boss'],
    ['As themselves','Rock & Other Rock'],
    ['Special thanks','The last healer online'],
    ['Illustrated in',names[id]],
    ['And to you','Thanks for playing'],
  ];
  const lines = [
    [0,3.8,'The last hero logged off.'],
    [3.8,8,'The crown was yours. The kingdom could keep the rest.'],
    [8,12.5,'Two old friends were still on duty.'],
    [12.5,16,'One of them needed a hat.'],
    [16,20,'Other Rock preferred the company.'],
    [20,24,'For once, the boss stood still.'],
  ];
  function label(str,x,y,size,color,width=1140,small=false) {
    const type=pixel?'"Silkscreen", monospace':sugar?'system-ui, sans-serif':'Georgia, serif';
    out.font=(small?'600 '+size+'px system-ui, sans-serif':'bold '+size+'px '+type);
    out.fillStyle=color;out.textAlign='center';out.textBaseline='middle';
    out.fillText(str,x,y,width);
  }
  const creditLabel='Credits. '+credits.map(pair=>pair.join(' ')).join('. ');
  let lastCaption='',lastFrame=-1;
  function paint(t) {
    // Animate on twos for a hand-drawn cadence. Text scrolls on every refresh.
    const f=Math.floor(t*(pixel?12:24));
    if(f!==lastFrame){ shot(t);lastFrame=f; }
    out.setTransform(1,0,0,1,0,0);
    out.drawImage(plane,0,0,view.width,view.height);
    out.setTransform(1.5,0,0,1.5,0,0);
    const line=lines.find(([a,b])=>t>=a&&t<b);
    if(line) {
      out.globalAlpha=ease(line[0],line[0]+.34,t)*ease(line[1],line[1]-.32,t);
      label(line[2],640,671,31,'#fff2d7');
    } else {
      out.save();out.beginPath();out.rect(630,72,645,530);out.clip();
      for(let i=0;i<credits.length;i++){
        const y=636+i*159-(t-23.6)*108;
        if(y<-10||y>602)continue;
        out.globalAlpha=ease(68,138,y)*ease(605,495,y);
        label(credits[i][0].toUpperCase(),955,y,18,light,550,true);
        label(credits[i][1],955,y+45,35,'#fff6e1',538);
      }
      out.globalAlpha=ease(35.8,36.8,t);
      label('◆',954,237,30,light);
      label('The End',954,322,68,'#fff4d7',530);
      label('LUMBER ON, BOSS!',954,399,20,light,500,true);
      out.restore();
    }
    const caption=line?.[2]||creditLabel;
    if(lastCaption!==caption){view.setAttribute('aria-label',caption);lastCaption=caption;}
    out.globalAlpha=1;
    label('◆    '+names[id].toUpperCase()+'    ◆',640,28,16,light,500,true);
    if(t>1) label('SKIP  ›',1197,28,16,'#f7e8d7',113,true);
    const fade=Math.max(1-ease(0,.75,t),ease(37.8,duration,t),...([8,16].map(cut=>1-ease(0,.42,Math.abs(t-cut)))));
    if(fade>0) {out.globalAlpha=fade;out.fillStyle=ink;out.fillRect(0,0,1280,720);out.globalAlpha=1;}
  }
  paint(0);
  return {paint,remove:()=>frame.remove()};
}
