// The street is drawn at native pixel resolution and scaled with nearest-neighbor sampling.
(() => {
const canvas = document.querySelector('#city'), ctx=canvas.getContext('2d')
const W=432,H=192, base=document.createElement('canvas')
base.width=canvas.width=W; base.height=canvas.height=H
let c=base.getContext('2d'),seed=29816
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
const pick=a=>a[rand(a.length)]
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(Math.floor(x),Math.floor(y),w,h)}
function grad(y,h,colors,x=0,w=W){
 const g=c.createLinearGradient(0,y,0,y+h)
 colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s))
 rect(x,y,w,h,g)
}
function glow(x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
 rect(x-r,y-r,r*2,r*2,g)
}
function line(x,y,a,b,col,width=1){
 let d=Math.max(Math.abs(a-x),Math.abs(b-y),1)
 for(let i=0;i<=d;i++)rect(Math.round(x+(a-x)*i/d),Math.round(y+(b-y)*i/d),width,width,col)
}
function cable(x,y,a,b,sag,col){
 for(let j=x;j<=a;j++){
  const p=(j-x)/(a-x)
  rect(j,y+(b-y)*p+4*p*(1-p)*sag,1,1,col)
 }
}
function disk(x,y,r,color){
 for(let j=-r;j<=r;j++){let m=Math.round(Math.sqrt(r*r-j*j));rect(x-m,y+j,2*m+1,1,color)}
}
const letters={
 A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',
 F:'1f10101e101010',G:'0f10101711110f',H:'1111111f111111',I:'0e04040404040e',J:'0702020212120c',
 K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191915131311',O:'0e11111111110e',
 P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',
 U:'1111111111110e',V:'11111111110a04',W:'11111115151b11',X:'11110a040a1111',Y:'11110a04040404',Z:'1f01020408101f',
 '2':'0e11010204081f','4':'02060a121f0202','7':'1f010204040404','/':'01010204081010','!':'04040404040004',
 '$':'040f140e051e04','.':'00000000000004'}
function type(str,x,y,col,s=1,sy=s,weight=0){
 for(const ch of str){
  const bits=letters[ch]
  if(bits)for(let j=0;j<7;j++)for(let i=0;i<5;i++)
   if(parseInt(bits.slice(j*2,j*2+2),16)&(16>>i))rect(x+i*s,y+j*sy,s+weight,sy,col)
  x+=s*6
 }
}
const ink='#100f24',shadow='#1b1832',pink='#ff4380',gold='#ffbf57',mint='#5cf7e5'
grad(0,120,['#514791','#9464ba','#e9789a','#ff9b72','#ffdc83'])
for(let j=0;j<44;j++){
 let x=rand(W),y=rand(77),w=12+rand(65)
 for(let i=0;i<8;i++)rect(x+rand(w),y+rand(6),rand(w)+4,1+rand(4),y<33?'#69489148':'#e3578429')
 rect(x,y+5,w,1,y<33?'#d580b982':'#ffac8c88')
}
glow(210,79,72,'#ffb3439e');disk(210,77,27,'#ffdf86');disk(210,77,25,'#fff4b0')
for(let j=0;j<6;j++)rect(179,78+j*4,60,1+Math.floor(j/3),'#ffad76')
for(let i=0;i<38;i++)rect(100+rand(230),rand(70),1,1,'#ffe8c797')
function tower(x,y,w,face,side,lit,unlit,step=4){
 let h=150-y
 rect(x,y,w,h,face)
 let dx=Math.floor(w*.28)
 rect(x,y,dx,h,side);rect(x+w-1,y,1,h,'#ffb47d4a')
 rect(x+2,y-3,w-5,3,face)
 if(rand(3)){rect(x+dx,y-rand(15)-4,1,17,face);rect(x+dx+3,y-6,2,6,face)}
 const a=rand(3)
 for(let j=y+3;j<145;j+=step+1){
  if(!rand(6))continue
  for(let i=x+2;i<x+w-step+1;i+=step){
   const color=rand(5)>2?pick(lit):unlit
   rect(i,j,a?step-2:step-1,a==2?step-1:2,color)
  }
 }
}
for(let x=44;x<370;){
 let w=6+rand(14);tower(x,82+rand(26),w,'#cf7087','#ea8088',['#ffb781'],'#de8287',3);x+=w+rand(3)
}
for(let x=40;x<380;){
 let w=9+rand(16);tower(x,65+rand(36)+(Math.abs(x-212)<32?22:0),w,'#985085','#b7628a',['#ffba86','#e78390'],'#ab5a87',3);x+=w+rand(3)
}
const far=['#fc9281','#fcb482','#974b88','#db6b92']
tower(139,41,25,'#633d7a','#804581',far,'#754680')
tower(149,31,7,'#633d7a','#7b447c',far,'#73497c')
rect(152,13,1,19,'#533c78');rect(151,12,3,2,'#ff7978');glow(152,12,6,'#ff6e8590')
tower(168,72,16,'#753f7b','#9a507c',far,'#673875')
tower(232,60,19,'#733e7a','#a8547d',far,'#673875')
tower(260,27,30,'#593574','#834382',far,'#673875')
for(let j=0;j<4;j++)rect(266+j*4,23-j*3,4,60,'#563874')
for(let j=0;j<3;j++)rect(268+j*5,27-j*3,2,42,'#f38491')
rect(279,1,1,19,'#49356c');rect(278,1,3,2,pink)
tower(286,48,23,'#633a78','#8d4d84',far,'#673875')
tower(250,84,15,'#4a3269','#5a3b74',far,'#653b73')
tower(178,99,25,'#643474','#7d417c',far,'#673875')
tower(110,56,32,'#3c2e60','#493169',far,'#513673',5)
tower(299,67,36,'#432b60','#573170',far,'#663879')
for(let x=70;x<365;){
 let w=12+rand(20)
 tower(x,108+rand(20),w,'#372451','#523064',['#ef647c','#ffa478','#82518b'],'#45265d',4);x+=w+rand(4)
}
// The last train home
rect(80,130,270,26,'#261c43')
for(let i=0;i<3;i++)rect(95,129+i*3,250,1,['#ff9584','#7d4574','#111327'][i])
for(let x=90;x<355;x+=7)rect(x,125,1,5,shadow)
rect(90,125,265,1,shadow)
for(let x=100;x<350;x+=32){
 rect(x,136,5,18,ink);line(x,136,x+11,144,ink,2);line(x+29,136,x+17,144,ink,2)
 rect(x+7,138,18,3,'#65386c')
 for(let i=0;i<3;i++)rect(x+8+i*6,140,4,2,pick(far))
}
grad(145,47,['#24203f','#53436a','#292541','#1a192d','#302649'])
for(let i=0;i<600;i++)rect(rand(W),148+rand(44),rand(18)+1,1,pick(['#10112775','#7e598031','#dc7c8d22']))
// storefronts
function wall(x,w,y){
 rect(x,y,w,153-y,'#201b3a');rect(x,y,w,2,'#111026');rect(x+w-3,y,3,151-y,ink)
 for(let i=0;i<180;i++)rect(x+rand(w-7),y+rand(145-y),6,2,pick(['#2b2347','#18162f','#312346']))
 for(let j=y+8;j<86;j+=29){
  for(let i=x+6;i<x+w-16;i+=22){
   rect(i-2,j-2,16,22,ink);rect(i,j,12,17,pick(['#54447b','#ff965f','#b55670','#463559','#322549']))
   rect(i+1,j+2,9,15,'#1f173766')
   rect(i,j+8,12,2,shadow);rect(i+5,j,2,18,ink);rect(i-3,j+18,18,2,'#503362')
   for(let b=0;b<rand(6);b++)rect(i,j+b*2,12,1,shadow)
  }
 }
}
wall(84,36,46);wall(-6,90,-14);wall(313,54,59);wall(366,70,-10)
for(let i=0;i<4;i++){
 rect(76+i*3,-2,2,91,i%2?ink:'#392851');rect(413+i*3,0,2,101,i%2?ink:'#392851')
}
for(let i=0;i<3;i++){rect(0,12+i*29,77,2,ink);rect(0,11+i*29,77,1,'#392c57')}
rect(94,35,20,13,ink);rect(97,37,15,8,'#392450')
for(let k=0;k<3;k++)rect(99,38+k*2,11,1,ink)
rect(106,19,1,17,ink);rect(101,23,13,1,ink)
function shop(x,w,col,trim){
 rect(x,99,w,54,ink)
 for(let i=x+3;i<x+w-14;i+=16){
  grad(106,39,[col,trim,'#393052'],i,14)
  rect(i,107,14,2,'#ffe6b4')
  for(let k=0;k<4;k++){
   let y=121+6*k
   for(let t=0;t<4;t++)rect(i+rand(12),y-rand(5),2,5,'#251838ab')
   rect(i,y,14,1,shadow)
  }
  rect(i,128,14,1,ink);rect(i,106,2,37,'#ffffff30')
  rect(i,142,14,4,shadow)
 }
 rect(x,98,w,6,shadow);rect(x-1,101,w+2,2,col);rect(x,104,w,2,ink)
}
shop(-5,92,'#ff4278','#c8316c');shop(328,110,'#65fffa','#1b8dab')
rect(17,105,22,46,ink);grad(108,38,['#ffa477','#ce4069','#382047'],19,18)
rect(19,119,18,2,ink);rect(33,128,2,7,ink)
rect(47,115,28,12,ink);type('OPEN',50,117,'#ff8593')
rect(-1,74,97,25,ink);rect(1,76,92,20,'#5d204d');rect(1,77,91,18,'#310e31')
glow(45,84,64,'#ff12614d')
type('PAYDAY',11,80,'#ed005f',2,2,1);type('PAYDAY',11,79,'#ff80ac',2,2)
rect(0,74,95,1,'#f14980')
rect(94,63,18,54,ink);rect(96,65,14,50,'#a32253');rect(97,66,12,48,'#530f3d')
;[...'LOANS'].forEach((a,i)=>type(a,100,68+9*i,'#ffbcbb',1,1,1))
glow(103,87,22,'#ff095237')
rect(324,81,108,19,ink);rect(326,83,106,15,'#153251')
type('24/7',329,87,gold);type('MART',363,84,mint,2,2)
glow(390,99,41,'#03e5f32f')
rect(390,105,25,46,ink);rect(392,107,21,38,'#2a688a');rect(393,108,19,2,'#8ffff8')
rect(402,107,2,38,ink);rect(399,129,7,1,mint)
rect(312,96,13,54,'#28203a')
for(let i=0;i<16;i++){
 let x=pick([89,115,315,420])+rand(4),y=109+rand(30)
 rect(x,y,6,8,pick(['#d8a787','#9a6288','#75547b']))
 rect(x+1,y+2,4,1,ink);rect(x+1,y+5,3,1,ink)
}
// advertising, infrastructure, overhead wires
for(let i=0;i<4;i++)cable(99,19+i*4,347,4+i*7,26+i*6,'#1a1632')
cable(0,30,158,61,13,ink);cable(153,63,304,83,22,shadow)
for(let x of [128,292]){
 rect(x,54,3,98,ink);rect(x-6,59,16,2,ink);rect(x-3,55,1,5,shadow);rect(x+6,56,1,5,shadow)
 rect(x-2,68,6,8,shadow)
}
for(let i=0;i<2;i++)cable(130,59+i*6,293,59+i*2,14+i*4,'#211938')
cable(292,58,431,8,23,ink);cable(293,66,431,14,28,ink)
for(let x of [321,397]){rect(x,13,4,67,ink);line(x,56,x+22,81,ink,2)}
rect(302,14,119,51,ink);rect(304,16,115,47,'#684049')
grad(18,42,['#ffe685','#ffcf4e','#f79545'],306,111)
for(let i=0;i<105;i++)rect(306+rand(107),18+rand(42),1+rand(4),1,'#a757272b')
disk(325,39,14,ink);disk(325,39,12,'#ffd456')
rect(320,32,3,6,ink);rect(328,32,3,6,ink)
for(let j=-8;j<=8;j++)rect(325+j,Math.round(46-j*j*.09),1,2,ink)
type('YOU ARE',344,26,ink,1,2)
type('REPLACEABLE',344,42,ink,1,2)
for(let x=316;x<421;x+=44){rect(x,10,2,7,ink);rect(x-3,10,8,3,ink);rect(x-2,13,6,1,'#ffdf98')}
glow(362,39,67,'#ffb03617')
for(let x=116;x<=311;x+=164){
 rect(x+12,86,2,68,ink);line(x+13,87,x+20,80,ink,2);rect(x+20,80,12,3,ink)
 rect(x+21,83,10,2,'#fff6b7');glow(x+25,85,15,'#ff9c4699')
}
// pavement and wet reflections
rect(0,152,432,2,'#16142a')
for(let i=0;i<6;i++){
 let x=[22,67,106,210,352,401][i],clr=['#ff4668','#fb297d','#ff7552','#ffb27e','#30c9eb','#20d1df'][i]
 for(let j=0;j<80;j++){
  const y=154+rand(38)
  rect(x+rand(41)-27,y,2+rand(21),1,clr+(y<169?pick(['54','26','39']):pick(['2a','1a','0c'])))
 }
}
rect(0,168,432,3,ink);rect(0,167,432,1,'#836584')
for(let i=0;i<432;i+=32){rect(i,168,1,2,'#49334c');line(i,166,i+Math.round((216-i)/18),154,'#241f37')}
for(let i=0;i<432;i+=55)rect(i,183,33,2,'#bd876777')
for(let i=0;i<120;i++)rect(rand(W),171+rand(20),4+rand(16),1,'#11122677')
function bin(x,y){
 rect(x,y,32,20,ink);rect(x+3,y+19,4,3,ink);rect(x+25,y+19,4,3,ink)
 rect(x+1,y+2,29,15,'#204452');rect(x+3,y+5,24,12,'#1f313f')
 for(let i=0;i<5;i++)rect(x+3+i*5,y+6,2,10,'#141b30')
 rect(x-1,y,34,3,'#111729');rect(x,y,31,1,'#51737b')
 rect(x+17,y+7,8,5,'#bc927b');rect(x+18,y+8,6,1,'#5f4b52')
}
bin(358,137)
for(let x of [348,388,400,50,59,69]){
 let r=5+rand(4);disk(x,157-r,r,ink);rect(x-2,153-2*r,4,4,shadow)
 line(x-r+1,157-r,x-2,158-2*r,'#353352');rect(x-1,157-r*2,3,1,'#666080')
}
for(let x of [81,112,312,339]){rect(x,140,5,18,ink);rect(x+1,141,3,15,'#65425a');rect(x+1,142,3,5,gold);rect(x,156,6,2,ink)}
for(let i=0;i<17;i++){let x=rand(432);rect(x,156+rand(10),3+rand(5),1,pick(['#dfaa8e','#c9b29c','#806983']))}
for(let i=0;i<4;i++){rect(3+i*4,127,2,26,ink);line(1,132+i*4,18,132+i*4,ink)}

// Hand-pixelled worker. The bag and shoulders move on the breathing cycle.
const hair=['       kk   kk      ',
'    kkkbbkkkbkkk    ',
'   kbbbbbdbbbbbbkk  ',
'  kbbllbbbbblbbbbk  ',
' kblbbbbbbbbbbdbbbk ',
' kbbbbbbdbbdkdbbbbk ',
' kdbdbbkbbdkpkkddk  ',
'  kddbkpkdkpssppsk  ',
'  kddkspfkpppppppk  ',
'  kddkspppbppppbbk  ',
'  kskpsppppppppppk  ',
'  kpspsppkkppppkpk  ',
'  ksspappkkppppkpk  ',
'   kkaspassppppsak  ',
'     kssppppkkppk   ',
'     kkaspppppsk    ',
'    kwkkkaaaakkwk   ']
const body=[
'   kwfwfkspskwfwk   ',
'  kwffwfwkrkfwfwwk  ',
'  kffwkwfkrkfwkwfk  ',
'  kwwkwffkrkffkwwk  ',
'  kggkwffkrkffkggk  ',
'  kppkwffkrkfwkppk  ',
'  kpskgwwkmkwgkspk  ',
'  kpskdddkqkddkspk  ',
' kkkkkttttttttkkkk  ',
'kduuuuktthktthk     ',
'kbbbbbkttdktthk     ',
'kbbqbbktthktthk     ',
'kbbbbbkthhkthhk     ',
'kbbbbbkthhkthhk     ',
' kkkkkkdddkdddk     ',
'     kkkkdkdkkkk    ',
'     kkkkkkkkkkk    ']
const pal={k:'#100e20',b:'#52303a',d:'#2c1e2e',l:'#86504b',p:'#ffcd93',s:'#e68e6b',a:'#b85b51',f:'#fff5d9',w:'#c0c6db',g:'#8587aa',r:'#ff4239',m:'#9d2236',q:'#ffc456',t:'#414263',h:'#292741',u:'#ba7850'}
function sprite(src,x,y){
 src.forEach((row,j)=>{for(let i=0;i<row.length;i++)if(pal[row[i]])rect(x+i*2,y+j*2,2,2,pal[row[i]])})
}
let start=performance.now(),last=-1,act=-5000
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
window.stepWorker=()=>{act=performance.now()}
c=ctx
// The street changes with the outcome of the tenant and union votes.
function neighbor(x,y,coat,skin,hair,sign){
 if(sign){
  rect(x-12,y-39,2,29,'#b5754f')
  rect(x-23,y-51,27,15,ink);rect(x-22,y-50,25,13,'#ffeca4')
  type(sign,x-21,y-47,ink)
 }
 rect(x-9,y-1,20,2,'#1a152bcc')
 rect(x-6,y-12,5,12,ink);rect(x+1,y-12,5,12,ink)
 rect(x-8,y-2,3,2,ink);rect(x+6,y-2,2,2,ink)
 rect(x-8,y-22,16,14,ink);rect(x-6,y-23,12,14,coat)
 rect(x-7,y-18,3,8,'#170d254d');rect(x+4,y-18,3,9,'#170d2555')
 rect(x-7,y-33,14,13,ink);rect(x-6,y-31,12,10,skin)
 rect(x-7,y-35,13,6,hair);rect(x-4,y-36,8,2,hair);rect(x-7,y-30,3,7,hair)
 rect(x-2,y-27,2,3,ink);rect(x+4,y-27,2,3,ink)
 if(sign){rect(x-12,y-19,6,5,ink);rect(x-12,y-18,5,3,skin)}
}
function updateStreet(s){
 if(!s)return
 const slogans=[['YOU ARE','REPLACEABLE'],['HUSTLE','OR STARVE'],['RENT IS','FOREVER'],['TIME IS','OUR MONEY'],['WORK','BUY REPEAT']]
 let [top,bottom]=s.strike?['GENERAL','STRIKE!']:s.sold?['YOU ARE','THE BOSS']:s.union?['UNION','YES!']:slogans[Math.floor((s.day-1)/6)]
 if(s.day>6){
  let banner=s.union||s.strike?'#7df6db':'#ffcf50'
  grad(18,42,[banner,s.union||s.strike?'#3dd3cc':'#ffa450'],341,76)
  for(const [label,y] of [[top,24],[bottom,41]]){
   const size=label.length<=6?2:1
   type(label,379-label.length*size*3,y,ink,size,2)
  }
 }
 if(s.coOp){
  rect(46,114,30,14,ink);type('COOP',50,117,mint)
 }
 if(s.solidarity>=30)neighbor(156,156,'#e5694a','#b3654c',ink,s.solidarity>=60?'MORE':'')
 if(s.solidarity>=45)neighbor(288,158,'#4d8db7','#f8b279','#60344a',s.union?'PAY!':'')
 if(s.solidarity>=60)neighbor(173,159,'#76b08b','#f8ce8f','#a8533f','')
 if(s.solidarity>=75)neighbor(258,159,'#d6924c','#a96650','#261937',s.solidarity>=80?'FAIR':'')
 if(s.strike)for(let i=0;i<4;i++)neighbor([94,124,314,345][i],157+i%2*3,['#ac6ea7','#e26949','#8d9fbb','#61b3ac'][i],'#df936c',ink,i%2?'NOW!':'FAIR')
}
let lastDay,lastEnd
function paint(now){
 requestAnimationFrame(paint)
 if(now-last<70 || (reduced.matches&&lastDay===window.cityState?.day&&lastEnd===window.cityState?.end&&last>0))return
 lastDay=window.cityState?.day;lastEnd=window.cityState?.end
 last=now
 let t=now-start
 c.drawImage(base,0,0)
 let train=(Math.floor(t*.034)%760)-240
 c.save();c.beginPath();c.rect(132,111,158,18);c.clip()
 for(let i=0;i<4;i++){
  let x=train+i*53
  rect(x,116,52,13,'#281f41');rect(x+1,116,50,1,'#a07193');rect(x,125,52,1,'#e05677')
  for(let j=0;j<6;j++)rect(x+3+j*8,119,6,4,'#ffb977')
 }
 c.restore()
 if(t%3900<120 || t%3900>3750)rect(9,78,15,16,'#2b102dbb')
 if(t%1800<700)glow(152,12,4,'#ff4879e0')
 for(let i=0;i<4;i++){
  let x=(t*.009+i*11)%610+150,y=38+Math.sin(i*43)*6
  line(x,y,x+2,y+Math.round(Math.sin(t*.01+i)*2),'#39264d')
  line(x,y,x-2,y+Math.round(Math.sin(t*.01+i)*2),'#39264d')
 }
 updateStreet(window.cityState)
 rect(189,160,50,3,'#17122daa');rect(196,159,37,5,'#141329bc')
 let y=94 - Math.max(0,Math.round(5*Math.sin(Math.PI*Math.min((now-act)/330,1))))
 let bob=Math.sin(t*.003)>0?1:0
 sprite(body,195,y+34);sprite(hair,195,y+bob)
 if(window.cityState?.health<25||t%3400>3250){rect(213,y+22+bob,4,2,pal.p);rect(225,y+22+bob,2,2,pal.p)}
 for(let i=0;i<36;i++){
  let x=(i*149+Math.floor(t*.013))%432, y=161+(i*23)%31
  if((Math.floor(t/120)+i)%9<2)rect(x,y,4+i%5,1,'#faac922e')
 }
}
requestAnimationFrame(paint)
})()
