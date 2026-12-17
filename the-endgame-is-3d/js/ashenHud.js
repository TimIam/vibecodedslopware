// All dimensions are in the game's logical 320 x 180 frame.
import { remastered } from '/the-endgame-is-me/js/edition.js';
const icons = new Image();
if (remastered) icons.src = new URL('../assets/ashen/skills.webp', import.meta.url).href;
const ids = ['swipe','breath','stomp','roar','shake','tail','charge','summon','beam','ice','haste','fur'];

export function hoardIcon(id) {
  const i = ids.indexOf(id);
  if (i < 0) return '<span class="ico" aria-hidden="true">—</span>';
  return `<span class="ico ashenIcon" aria-hidden="true" style="background-image:url('${icons.src}');background-position:${i%4*100/3}% ${Math.floor(i/4)*100/3}%"></span>`;
}

function inset(c,index,x,y,size) {
  if (!icons.naturalWidth || index < 0) return;
  const w=icons.width/4, h=icons.height/4;
  c.drawImage(icons,(index%4+.035)*w,(Math.floor(index/4)+.035)*h,w*.93,h*.93,x,y,size,size);
}

function metal(c,y,h) {
  const g=c.createLinearGradient(0,y,0,y+h);
  ['#ffe1a2','#956b4a','#452e25','#7c4b36','#d2ae7c'].forEach((col,i)=>g.addColorStop(i*.25,col));
  return g;
}
function ring(c,x,y,r,colour,w) {
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
  c.strokeStyle=colour; c.lineWidth=w; c.stroke();
}

export function ability(c,x,y,k,ready,active) {
  c.save(); c.translate(x,y); c.imageSmoothingEnabled=true;
  c.fillStyle='#0a0709'; c.fillRect(-.39,-.39,14.78,14.78);
  c.fillStyle=active?'#fff5a7':metal(c,0,14); c.fillRect(0,0,14,14);
  c.fillStyle='#170e0f'; c.fillRect(.65,.65,12.7,12.7);
  if (k) {
    c.globalAlpha=ready?1:.6;
    inset(c,ids.indexOf(k),1,1,12);
  } else {
    c.strokeStyle='#5c4336'; c.lineWidth=.39;
    c.translate(7,7); c.rotate(Math.PI*.25); c.strokeRect(-2,-2,4,4);
  }
  c.restore();
}

export function frame(c) {
  c.save();
  const shade=c.createRadialGradient(160,90,44,160,90,182);
  shade.addColorStop(0,'#08040800'); shade.addColorStop(.66,'#0b050938'); shade.addColorStop(1,'#090506c9');
  c.fillStyle=shade; c.fillRect(0,0,320,180);
  c.imageSmoothingEnabled=true;
  const gold=metal(c,156,23);
  for (const side of [-1,1]) {
    c.save(); c.translate(160,0); c.scale(side,1);
    c.beginPath();
    c.moveTo(0,155); c.lineTo(51,155); c.lineTo(56,159); c.lineTo(72,153);
    c.lineTo(66,166); c.lineTo(77,163); c.lineTo(64,179); c.lineTo(0,181);
    c.fillStyle='#100b0de8'; c.fill(); c.lineWidth=.64; c.strokeStyle=gold; c.stroke();
    c.beginPath(); c.arc(60,167,8,0,Math.PI*2); c.clip();
    inset(c,side===1?15:12,51.9,158.9,16.2);
    ring(c,60,167,7.3,gold,1.09);
    c.restore();
  }
  c.restore();
}

// A spherical reservoir. The level tracks actual HP and the blue arc tracks
// the ward. Keep precise numbers alongside both gauges at every fill level.
export function life(c,b,drawText) {
  const hp=Math.max(0,Math.min(1,b.hp/b.maxhp)),gold=metal(c,1,30);
  c.save(); c.translate(301,17);
  const rim=metal(c,-14,28);
  for(let i=0;i<12;i++){
    c.rotate(Math.PI/6);
    c.beginPath(); c.moveTo(-2.9,-12); c.lineTo(0,i%3?-14.6:-16.6); c.lineTo(2.9,-12);
    c.fillStyle=rim; c.fill();
  }
  ring(c,0,0,13,'#170e0a',2.1);
  ring(c,0,0,12.8,rim,1.23);
  c.save(); c.beginPath(); c.arc(0,0,12,0,Math.PI*2); c.clip();
  c.fillStyle='#230d12'; c.fill();
  const red=c.createRadialGradient(-1,5,0,0,0,12);
  red.addColorStop(0,'#ff5524'); red.addColorStop(.54,'#c0090d'); red.addColorStop(.85,'#800207'); red.addColorStop(1,'#3e0103');
  c.fillStyle=red; c.fillRect(-12,12-24*hp,24,24*hp);
  if(hp>0){c.fillStyle='#ffc072';c.fillRect(-12,12-24*hp,24,.5);}
  const glass=c.createRadialGradient(-4,-7,0,-4,-7,9);
  glass.addColorStop(0,'#fffde4b0'); glass.addColorStop(.21,'#ffdfca6b'); glass.addColorStop(1,'#ffae8800');
  c.fillStyle=glass; c.fillRect(-12,-12,24,24);
  c.restore();
  if (b.ward>0) {
    c.strokeStyle='#65d4ff'; c.lineWidth=1.7; c.beginPath();
    c.arc(0,0,12,-Math.PI/2,-Math.PI/2+Math.min(1,b.ward/b.maxhp)*2*Math.PI); c.stroke();
  }
  c.restore();
  drawText(c,b.name,282,4,'#fff0cc',{align:'right',serif:true,scale:1.36});
  c.fillStyle=gold; c.fillRect(234,12.4,48,.38);
  drawText(c,Math.ceil(b.hp)+' / '+b.maxhp,282,15,'#ffd7b0',{align:'right'});
  if(b.ward>0)drawText(c,'WARD '+Math.ceil(b.ward),282,22,'#9ddfff',{align:'right'});
}
