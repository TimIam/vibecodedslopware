import { realm, style, onStyleChange } from './style3d.js';

// One atlas per world. Only request a world's sheet when it is selected.
const sheets = new Map();
const ids = ['swipe','breath','stomp','roar','shake','tail','charge','summon','beam','ice','haste','fur'];
function preload() {
  if (!realm || sheets.has(style)) return;
  const img = new Image();
  img.src = new URL('../assets/'+style+'/skills.webp',import.meta.url).href;
  sheets.set(style,img);
}
preload();
onStyleChange(preload);

export function icon(id) {
  const i=ids.indexOf(id);
  if (i<0) return '<span class="ico">—</span>';
  return '<span class="ico realmIcon" aria-hidden="true" style="background-image:url('+sheets.get(style).src+');background-position:'+(i%4*100/3)+'% '+(Math.floor(i/4)*100/3)+'%"></span>';
}
function tile(c,i,x,y,r) {
  const img=sheets.get(style);
  if (!img?.naturalWidth || i<0)return;
  const w=img.width/4, h=img.height/4;
  c.drawImage(img,(i%4+.029)*w,(Math.floor(i/4)+.029)*h,w*.942,h*.942,x,y,r,r);
}
function rim(c,y,h){
  const g=c.createLinearGradient(0,y,0,y+h);
  const stops=style==='brass'?['#ffedb0','#d7983a','#6d3b18','#b56e2c','#ffd98c']:style==='dust'?['#b8ff91','#74c66f','#42683c','#558641','#9cea75']:style==='choir'?['#c2bc98','#796045','#302f30','#605348','#c6b59b']:['#fff7ad','#da8d32','#652e09','#b06316','#ffe585'];
  stops.forEach((a,i)=>g.addColorStop(i/4,a));
  return g;
}
function box(c,x,y,w,h,r,fill,line,width=.8){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(line){ c.lineWidth=width;c.strokeStyle=line;c.stroke(); }
}
function cogPath(c,x,y,r,teeth){
  c.beginPath();
  for(let i=0;i<teeth;i++)for(const [t,q] of [[.08,.85],[.22,1],[.52,1],[.66,.85]]){const a=(i+t)/teeth*Math.PI*2;c.lineTo(x+Math.cos(a)*r*q,y+Math.sin(a)*r*q);}
  c.closePath();
}
export function ability(c,x,y,k,ready,active){
  c.save(); c.translate(x,y);c.imageSmoothingEnabled=true;
  const r=style==='choir'||style==='dust'?0:1.48;
  box(c,-.56,-.56,15.12,15.12,r,'#09090b',active?realm.accent:rim(c,0,14),active?1.18:.65);
  if(k){
    c.globalAlpha=ready||active?1:.43;
    tile(c,ids.indexOf(k),.35,.35,13.3);
  }else{
    c.translate(7,7);c.rotate(Math.PI*.25);
    box(c,-2,-2,4,4,.3,realm.shade,'#a78b52',.42);
  }
  c.restore();
}
export function frame(c){
  c.save(); c.imageSmoothingEnabled=true;
  if (style==='dust') {
    box(c,105,155,110,28,1,realm.shade,realm.accent,.75);
    for (const x of [88,216]) {
      box(c,x,157,16,16,2,realm.shade,realm.accent,.64);
      tile(c,x===88?13:15,x+1,158,14);
    }
    c.fillStyle='#0030070a';
    for(let y=0;y<180;y+=3)c.fillRect(0,y,320,.5);
    c.restore();
    return;
  }
  if (style==='brass') {
    // a riveted copper panel fed by steam pipes, a lit gauge at either end
    const soot=c.createRadialGradient(160,90,70,160,90,209);
    soot.addColorStop(0,'#00000000');soot.addColorStop(1,'#150d0886');
    c.fillStyle=soot;c.fillRect(0,0,320,180);
    const pipe=(y,h)=>{const p=c.createLinearGradient(0,y,0,y+h);['#5d2c17','#e79a63','#b5602f','#6b3119','#2f150c'].forEach((a,i)=>p.addColorStop(i/4,a));return p;};
    for(const s of [-1,1]){
      c.save();c.translate(160,0);c.scale(s,1);
      for(const [y,x1] of [[159,93],[169,104]]){
        c.fillStyle=pipe(y,4.4);c.fillRect(54,y,x1-54,4.4);
        c.fillStyle=pipe(y+4,4);c.beginPath();c.moveTo(x1,y);c.quadraticCurveTo(x1+5,y,x1+5,y+6);c.lineTo(x1+5,181);c.lineTo(x1+.6,181);c.lineTo(x1+.6,y+6);c.quadraticCurveTo(x1+.6,y+4.4,x1,y+4.4);c.closePath();c.fill();
        c.fillStyle=rim(c,y-1,6.4);for(const x of [80,x1-2])c.fillRect(x,y-1,2.4,6.4);
      }
      c.restore();
    }
    const edge=rim(c,153,28);
    box(c,104,154,112,30,3,'#2a1710f2',edge,1.5);
    c.fillStyle='#f3c877';
    for(const x of [107,135,160,185,213])for(const y of [156.4])c.fillRect(x-.45,y-.45,.9,.9);
    for(const s of [-1,1]){
      const x=160+66*s;
      cogPath(c,x,166,10.6,12);c.fillStyle=edge;c.fill();c.lineWidth=.5;c.strokeStyle='#1c0f09';c.stroke();
      c.save();c.beginPath();c.arc(x,166,7.3,0,Math.PI*2);c.strokeStyle='#2a1510';c.lineWidth=1.2;c.stroke();c.clip();
      tile(c,s===1?15:13,x-7.4,158.6,14.8);c.restore();
    }
    c.restore();
    return;
  }
  const choir=style==='choir',edge=rim(c,153,26);
  const g=c.createRadialGradient(160,90,63,160,90,209);
  g.addColorStop(0,'#00000000');g.addColorStop(1,choir?'#0d1311df':'#08214891');
  c.fillStyle=g;c.fillRect(0,0,320,180);
  box(c,105,155,110,28,choir?1:4,realm.shade,edge,1.4);
  for(const s of [-1,1]){
    c.save();c.translate(160+55*s,165);c.scale(s,1);
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(1,10-i*5);c.lineTo(14,9-i*5);
      c.lineTo(22-i*2,choir?-i*5:2-i*5);c.lineTo(6,-i*5);
      c.closePath();c.fillStyle=choir?'#751321':'#164789';c.fill();c.strokeStyle=edge;c.lineWidth=.75;c.stroke();
    }
    c.beginPath();c.arc(6,1,7.83,0,Math.PI*2);
    c.strokeStyle=edge;c.lineWidth=1.5;c.stroke();c.clip();
    tile(c,s===1?15:13,-1.3,-6.3,14.6);
    c.restore();
  }
  c.restore();
}
// Retain the illustrated badge for the default look. Render a custom head
// once per change so a bare coat never displays an armoured portrait.
let badge, badgeKey;
function portrait(c, look, render) {
  if (render && (look?.cow || look?.fur || look?.head || look?.horns || look?.neck)) {
    const key=style+JSON.stringify(look);
    if (badgeKey!==key) {
      badge ||= document.createElement('canvas');
      badge.width=badge.height=160;
      if(render(badge,look,1.22,{bust:true,frozen:true,clip:'idle'})) badgeKey=key;
    }
    if(badgeKey===key) {
      c.fillStyle=realm.shade;c.fillRect(-11,-11,22,22);
      c.drawImage(badge,-11,-11,22,22);
      return;
    }
    if(look.cow) return tile(c,11,-11,-11,22);
  }
  tile(c,12,-11,-11,22);
}
export function life(c,b,text,look,render){
  const choir=style==='choir',hp=Math.max(0,Math.min(1,b.hp/b.maxhp));
  c.save(); c.imageSmoothingEnabled=true;
  const edge=rim(c,3,23);
  box(c,210,3,93,21,choir?1:4,'#0a0b10df',edge,1.08);
  box(c,212,12,83,9,1,'#3e1614','#050609');
  const bar=c.createLinearGradient(0,12,0,21);
  const fill=hp<.24?['#ff683f','#bd1115','#540303']:choir?['#d9fd75','#709725','#384017']:style==='brass'?['#ffdf86','#e27a22','#7c2a0c']:['#9bff8b','#239536','#124d22'];
  fill.forEach((s,i)=>bar.addColorStop(i*.5,s));
  c.fillStyle=b.flash>0?'#ffddb0':bar;c.fillRect(212,12,hp*83,9);
  if(choir||style==='dust'||style==='brass')for(let i=1;i<12;i++){c.fillStyle='#101308a6';c.fillRect(212+i*83/12,12,.45,9);}
  if(b.ward>0){c.fillStyle='#52dfff';c.fillRect(212,21,Math.min(1,b.ward/b.maxhp)*83,1.35);}
  // Keep the portrait separate from the numeric readouts.
  c.save(); c.translate(304,14);
  c.beginPath();
  if(choir){for(let i=0;i<24;i++){const a=i*Math.PI/12,r=i%2?12.2:14.4;c.lineTo(Math.cos(a)*r,Math.sin(a)*r);}c.closePath();}
  else if(style==='brass')cogPath(c,0,0,14.6,14);
  else c.arc(0,0,13,0,Math.PI*2);
  c.fillStyle=edge;c.fill();c.lineWidth=.59;c.strokeStyle='#080b0e';c.stroke();
  c.beginPath();c.arc(0,0,11,0,Math.PI*2);c.strokeStyle='#16131a';c.lineWidth=1.1;c.stroke();c.clip();
  portrait(c,look,render);c.restore();
  text(c,b.name,252,5,realm.bright,{align:'center',serif:true,scale:Math.min(1,19/b.name.length)});
  text(c,Math.ceil(b.hp)+' / '+b.maxhp,252,14,'#fff',{align:'center'});
  if(b.ward>0)text(c,'WARD '+Math.ceil(b.ward),291,25,'#9aeaff',{align:'right'});
  c.restore();
}
