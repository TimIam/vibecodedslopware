// North is always up. The chart draws from the outdoor layout, never from
// the camera. Only the simulation can reveal new ground (exploration.js).
import { directions } from './map-coast.js';
import { KEEPS, WINGS, PORTAL } from './siege/data.js';
import { flagCanvas, flagOf, newsOf } from './siege/flag-pic.js';
import { pin } from './ui-waypoints.js';
const W = 740, H = 450, X = W/2, Y = H/2-12;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
function sheet(w,h) {
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas;
}
function path(c,points,color,w) {
  if (!points?.length) return;
  c.beginPath();
  for (const [x,y] of points) c.lineTo(x,y);
  c.strokeStyle=color; c.lineWidth=w; c.stroke();
}
function disc(c,x,y,r,color,edge,width=1) {
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
  c.fillStyle=color; c.fill();
  if (edge) { c.lineWidth=width; c.strokeStyle=edge; c.stroke(); }
}
function shape(c,pts,color,edge) {
  c.beginPath();
  for (const [x,y] of pts) c.lineTo(x,y);
  c.closePath(); c.fillStyle=color; c.fill();
  if (edge) { c.strokeStyle=edge; c.lineWidth=1.6; c.stroke(); }
}
function ink(c,text,x,y,size=13,col='#fff1bb') {
  c.font='700 '+size+'px "Trebuchet MS",sans-serif';
  c.textAlign='center'; c.lineJoin='round'; c.strokeStyle='#112c2c'; c.lineWidth=3.4;
  c.strokeText(text,x,y); c.fillStyle=col; c.fillText(text,x,y);
}

// Hills lit from the north-west, and the cliffs: a dark edge with strokes down the side it falls to.
function hills(c,land,s) {
  const d=5, w=Math.ceil(2*s.hx/d), h=Math.ceil(2*s.hz/d), high=new Float32Array(w*h), tint=sheet(w,h), g=tint.getContext('2d'), img=g.createImageData(w,h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) high[j*w+i]=land.at((i+.5)*d-s.hx,(j+.5)*d-s.hz,3);
  for (let j=1;j<h-1;j++) for (let i=1;i<w-1;i++) {
    const q=j*w+i, lit=(high[q+1]+high[q+w]-high[q-1]-high[q-w])/(2*d), up=Math.min(.3,high[q]*.018), k=Math.min(.34,Math.abs(lit)*.5), a=up+k;
    if (a<.01) continue;
    [122,92,44].forEach((v,n) => { img.data[q*4+n]=(v*up+(lit>0?[255,246,206]:[66,44,20])[n]*k)/a; }); img.data[q*4+3]=a*255;
  }
  g.putImageData(img,0,0); c.imageSmoothingEnabled=true; c.drawImage(tint,-s.hx,-s.hz,w*d,h*d);
  for (const e of land.edges) {
    if (Math.max(e.ha,e.hb)<1) continue;
    const l=Math.hypot(e.bx-e.ax,e.bz-e.az), n=Math.max(1,Math.round(l/3)), long=2+Math.min(4,(e.ha+e.hb)*.25);
    path(c,[[e.ax,e.az],[e.bx,e.bz]],'#5a3d24',1.9);
    for (let i=0;i<n;i++) { const t=(i+.5)/n, x=e.ax+(e.bx-e.ax)*t, y=e.az+(e.bz-e.az)*t; path(c,[[x,y],[x+e.nx*long,y+e.nz*long]],'#5a3d24c0',.8); }
  }
}

// ---------------------------------------------------------------- the siege zones (docs/SIEGE.md)
// A box { x, z, hw, hd, rot } as the rules know it, a disc { x, z, r }, or an outline { pts } (a room of the Understock).
function block(c,b,color,edge,width=1,grow=0) {
  c.save(); c.beginPath();
  if (b.pts) { for (const p of b.pts) c.lineTo(p[0],p[1]); c.closePath(); if (grow) { c.strokeStyle=color; c.lineWidth=2*grow; c.stroke(); } }
  else {
    c.translate(b.x,b.z); c.rotate(-(b.rot||0));
    if (b.r && !b.hw) c.arc(0,0,b.r+grow,0,Math.PI*2); else c.rect(-b.hw-grow,-b.hd-grow,2*(b.hw+grow),2*(b.hd+grow));
  }
  c.fillStyle=color; c.fill();
  if (edge) { c.strokeStyle=edge; c.lineWidth=width; c.stroke(); }
  c.restore();
}
const LOOK = { dock:'#a89878', sun:'#ecd890', fungal:'#8f7aa6', astral:'#6a78b8', bone:'#cfc6ac', office:'#b0685c' };
const lookOf = r => LOOK[WINGS[r.wing]?.look] || LOOK.dock;
// The Understock has floors in the dark instead of land.
function paintDepths(s,z) {
  const k=Math.min(3,1920/(2*Math.max(s.hx,s.hz))), art=sheet(Math.round(2*s.hx*k),Math.round(2*s.hz*k)), c=art.getContext('2d');
  c.scale(k,k); c.translate(s.hx,s.hz); c.lineJoin='round';
  c.fillStyle='#231d1c'; c.fillRect(-s.hx,-s.hz,2*s.hx,2*s.hz);
  for (let i=-s.hx-s.hz;i<s.hx+s.hz;i+=14) path(c,[[i,-s.hz],[i+2*s.hz,s.hz]],'#2e2624',2);
  const {rooms=[],halls=[]}=z.siege;
  // edges first, floors over them: where a hall meets a room the wall between them goes
  c.lineCap='butt';
  for (const h of halls) path(c,h.pts,'#120d0c',h.w+7);
  for (const a of rooms) block(c,a,'#120d0c',null,0,3.4);
  for (const h of halls) path(c,h.pts,'#8d8068',h.w);
  for (const a of rooms) block(c,a,lookOf(a));
  for (const b of z.boxes||[]) block(c,b,'#3b302a');
  return art;
}
// What changes while you look: doors, flags, a warband's road. Drawn at the zoom of the moment, under the fog.
function siegeLayer(c,G,cx,cz,zoom) {
  const Z=G.zone?.siege; if (!Z) return;
  const K=Z.keep, k=K && G.siege?.state?.keeps?.[K.id];
  c.save(); c.translate(X-cx*zoom,Y-cz*zoom); c.scale(zoom,zoom); c.lineCap='round'; c.lineJoin='round';
  if (K) {
    if (K.moat) {
      const m=K.moat, mid=(m.r0+m.r1)/2;
      c.beginPath(); c.arc(K.x,K.z,mid,0,Math.PI*2); c.strokeStyle=Z.lava?'#8a2a10':'#417d82'; c.lineWidth=m.r1-m.r0+1.6; c.stroke();
      c.strokeStyle=Z.lava?'#e2601e':'#76afb0'; c.lineWidth=m.r1-m.r0; c.stroke();
      for (const b of m.bridges||[]) block(c,{x:b.x,z:b.z,hw:b.w/2,hd:b.len/2,rot:b.rot},'#dbac70','#714733',1);
    }
    const tint=KEEPS[K.id]?.color||'#8a7a68';
    for (const w of K.walls) block(c,w,'#2b2320',null,0,1/zoom);
    for (const w of K.walls) block(c,w,w.kind==='tower'?tint:w.kind==='inner'?'#b9a58c':'#8f8172');
    for (const [id,d] of Object.entries(K.doors||{})) {
      const hp=k?.doors?.[id], left=hp?hp.hp/hp.max:1, big=Math.max(0,1.4/zoom-d.hd);      // a door stays a mark you can see on the whole map
      if (left>0) block(c,d,left>.5?'#e8b04a':'#e2602e','#3a2208',1/zoom,big); else block(c,d,'#0000','#ff8a6a',1.2/zoom,big);
    }
  }
  if (newsOf(k).kind==='raid' || newsOf(k).kind==='warning') {
    const pts=Z.raid?.path;
    c.setLineDash([9/zoom,7/zoom]); path(c,pts,'#2a0806c0',5/zoom); path(c,pts,'#ff6a4a',2.6/zoom); c.setLineDash([]);
  }
  if (Z.portal) {
    const r=Math.max(5,5/zoom); disc(c,Z.portal.x,Z.portal.z,r,'#3a0a2a','#ff7a4a',1.8/zoom); disc(c,Z.portal.x,Z.portal.z,r*.45,'#ffb45a');
  }
  c.restore();
  if (K) {
    const at=K.flag||K, x=X+(at.x-cx)*zoom, y=Y+(at.z-cz)*zoom, w=zoom>1?30:22, h=w*2/3;
    path(c,[[x,y],[x,y-h-10]],'#2a1c10',2.4); c.drawImage(flagCanvas(flagOf(k),96,64),x,y-h-10,w,h); c.strokeStyle='#2a1c10'; c.lineWidth=1; c.strokeRect(x,y-h-10,w,h);
  }
}

// Paint the static terrain once, on first opening the map for this visit.
function paintTerrain(s,z,city) {
  if (z?.siege?.rooms) return paintDepths(s,z);
  const lava=z?.siege?.lava;
  const k=Math.min(3,1920/(2*Math.max(s.hx,s.hz)));
  const art=sheet(Math.round(2*s.hx*k),Math.round(2*s.hz*k)), c=art.getContext('2d');
  c.scale(k,k); c.translate(s.hx,s.hz);
  c.fillStyle='#dac997'; c.fillRect(-s.hx,-s.hz,2*s.hx,2*s.hz);
  if (z) { c.globalAlpha=.35; c.fillStyle=z.ground; c.fillRect(-s.hx,-s.hz,2*s.hx,2*s.hz); c.globalAlpha=1; }
  c.lineCap='round'; c.lineJoin='round';
  // A little dry brush texture, stable across visits.
  for (let i=0;i<art.width*art.height/65;i++) {
    const x=((i*37.21)%art.width-art.width/2)/k, y=Math.sin(i*1.791)*s.hz;
    c.fillStyle=i%2?'#654d2919':'#fff9ce2e'; c.fillRect(x,y,2,.8);
  }
  if (z?.coasts) for (const [side,[dx,dz]] of directions.entries()) {
    const a = [(dx-dz)*s.hx,(dz-dx)*s.hz], b = [(dx+dz)*s.hx,(dz+dx)*s.hz];
    path(c,[a,b],z.coasts[side] ? '#6aaeb5' : '#726949',z.coasts[side] ? 13 : 6);
    if (z.coasts[side]) path(c,[a,b],'#396f81',5);
  }
  for (const p of z?.pois || []) disc(c,p.x,p.z,p.r,'#b59a6229','#a3854f6e',.7);
  if (z?.land) hills(c,z.land,s);
  for (const p of [...(z?.decor || []),...(z?.props || [])]) {
    if (/tree|pine|oak|bush|palm/.test(p.type||p.name)) {
      disc(c,p.x,p.z,(p.s||1)*3,'#6d8955ac','#627652',.45);
      disc(c,p.x-.5,p.z-.55,(p.s||1)*1.7,'#96a566');
    }
  }
  if (city) {
    if (z?.cityR) disc(c,0,0,z.cityR,'#d7bd92','#997758',1.5);
    for (const p of city.water||[]) {
      c.fillStyle='#609fa0'; c.fillRect(p.x-p.hw,p.z-p.hd,2*p.hw,2*p.hd);
    }
    for (const a of city.walls||[]) path(c,[[a.x0,a.z0],[a.x1,a.z1]],'#705843',2);
  }
  const roads=[...(z?.roads||[]),...(city?.streets||[])];
  for (const r of roads) path(c,r.pts,'#98754b',(r.w||4)+1.1);
  for (const r of roads) path(c,r.pts,'#f4dfac',r.w||4);
  for (const p of city?.squares||[]) {
    if (p.r) {
      disc(c,p.x,p.z,p.r,'#ecd49c','#c39b63',1.1);
      disc(c,p.x,p.z,p.r-3,'#f4e1b4','#d2af75',.7);
      for (let i=0;i<16;i++) {
        const a=i*Math.PI/8;
        path(c,[[p.x,p.z],[p.x+Math.cos(a)*p.r,p.z+Math.sin(a)*p.r]],'#c8a56c80',.5);
      }
    } else { c.fillStyle='#f2dbab'; c.fillRect(p.x-p.hw,p.z-p.hd,2*p.hw,2*p.hd); }
  }
  for (const r of z?.water?.rivers || []) {
    const w=(r.pts[0]?.[2]||4)*2;
    path(c,r.pts,lava?'#8a2a10':'#417d82',w+1); path(c,r.pts,lava?'#e2601e':'#76afb0',w); path(c,r.pts,lava?'#ffc25a':'#a0cebf',.8);
  }
  for (const p of [...(z?.water?.lakes||[]),...(z?.ponds||[])]) disc(c,p.x,p.z,p.r,lava?'#e2601e':'#77b1b0',lava?'#8a2a10':'#477e81',1);
  for (const b of z?.water?.bridges||[]) {
    const pts=[-1,1].map(sign=>[b.x+sign*b.ux*b.len,b.z+sign*b.uz*b.len]);
    path(c,pts,'#714733',b.w+1);path(c,pts,'#dbac70',b.w);
  }
  return art;
}

// Draw buildings at the current zoom for crisp eaves and awnings.
function buildings(c,lots,cx,cz,zoom) {
  c.save(); c.translate(X-cx*zoom,Y-cz*zoom); c.scale(zoom,zoom);
  for (const b of lots) {
    if (!b.w && !/^(bld_|town_)/.test(b.model)) continue;
    if (Math.abs(b.x-cx)>W/zoom/2+30 || Math.abs(b.z-cz)>H/zoom/2+30) continue;
    const w=b.w||8,d=b.d||7;
    c.save(); c.translate(b.x,b.z); c.rotate(-(b.rot||0));
    c.fillStyle='#503f3277'; c.fillRect(-w/2+.9,-d/2+1.4,w,d);
    c.fillStyle=b.kind?'#a66e3d':'#a7593c'; c.fillRect(-w/2,-d/2,w,d);
    const green=Math.round(b.x+b.z)%3===0;
    if (green) { c.fillStyle='#447464'; c.fillRect(-w/2,-d/2,w,d); }
    c.fillStyle=green?'#85a476':'#e19a66'; c.fillRect(-w/2,-d/2,w,d/2);
    if (zoom>1) {
      const slope=Math.min(d/2,w/3);
      for (const side of [-1,1]) {
        const x=side*w/2;
        shape(c,[[x,-d/2],[x,d/2],[x-side*slope,0]],side===1?'#3d241e55':'#ffe5ab55');
      }
      path(c,[[-w/2+slope,0],[w/2-slope,0]],'#f8dfab',.45);
      c.fillStyle='#684939'; c.fillRect(-w*.25,-d*.38,1.4,1.7);
    }
    c.strokeStyle='#653f2d'; c.lineWidth=.75; c.strokeRect(-w/2,-d/2,w,d);
    c.restore();
  }
  c.restore();
}

function places(G,city) {
  const z=G.zone, out=[];
  const add=(kind,p,name)=>out.push({x:p.x,z:p.z,kind,name});
  for (const p of z?.exits || city?.gates || []) add('road',p,p.label);
  for (const p of z?.dungeons||[]) add('door',p,p.label);
  for (const p of z?.pois||[]) add('place',p,p.name);
  for (const p of city?.squares||[]) add('place',p,p.name);
  if (!city?.squares?.length && (z?.city || z?.hub)) add('place',{x:0,z:0},z.city?.name || z.hub);
  for (const p of city?.civic||[]) if (p.w) add('door',p,p.label.split(' (')[0]);
  for (const p of G.market) if (p.trade) add('trader',p,p.role+' · '+p.name);
  const S=z?.siege;
  if (S?.keep) add('place',{x:S.keep.x,z:S.keep.z+12},KEEPS[S.keep.id]?.name);
  if (S?.portal) add('door',S.portal,'Portal');
  if (z?.siegePortal) add('door',z.siegePortal,PORTAL.name);
  if (S) for (const p of z.npcs||[]) if (p.kind==='siege_merchant') add('door',p,p.name);
  for (const p of z?.camps||[]) if (!p.fill) add('camp',p,'Monster camp · Lv '+p.members[0].level);
  return out;
}

export function localChart(el,brindle) {
  const canvas = el.querySelector('canvas'), c=canvas.getContext('2d');
  const readout=el.querySelector('#map-readout'), clear=el.querySelector('[data-view="clear"]');
  const note=document.querySelector('#map-note');
  let g,s,terrain,mask,lots,markers,lastCount=-1,lastFrame='',drag,hover,focus=true;
  let zoom=3, minZoom, cx=0,cz=0, target=null, hits=[], pins=[], held=null, pinch=null, put=0;
  const fingers=new Map();
  const pixel = p => [X+(p.x-cx)*zoom,Y+(p.z-cz)*zoom];
  const coords = (x,y) => ({x:cx+(x-X)/zoom,z:cz+(y-Y)/zoom});
  const dist = p=>Math.round(Math.hypot(p.x-g.hero.x,p.z-g.hero.z));
  const point = ev=>{
    const r=canvas.getBoundingClientRect();
    return [(ev.clientX-r.left)*W/r.width,(ev.clientY-r.top)*H/r.height];
  };
  function updateMask() {
    if (lastCount===s.count) return;
    lastCount=s.count;
    const raw=sheet(s.width,s.height), a=raw.getContext('2d'), image=a.createImageData(s.width,s.height);
    for (let i=0;i<s.grid.length;i++) image.data[i*4+3]=s.grid[i]*255;
    a.putImageData(image,0,0);
    const b=mask.getContext('2d');
    b.clearRect(0,0,mask.width,mask.height);
    b.filter='blur(2.5px)';
    b.drawImage(raw,0,0,mask.width,mask.height);
  }
  function draw() {
    if (!s) return;
    updateMask();
    if (focus) {
      const marginX=Math.max(0,s.hx-(X-45)/zoom), marginZ=Math.max(0,s.hz-(Y-58)/zoom);
      cx=clamp(g.hero.x,-marginX,marginX); cz=clamp(g.hero.z,-marginZ,marginZ);
    }
    cx=clamp(cx,-s.hx,s.hx); cz=clamp(cz,-s.hz,s.hz);
    const ox=X-(cx+s.hx)*zoom, oy=Y-(cz+s.hz)*zoom;
    const dw=s.hx*2*zoom,dh=s.hz*2*zoom;
    c.setTransform(2,0,0,2,0,0);
    c.clearRect(0,0,W,H);
    c.save();
    c.drawImage(terrain,ox,oy,dw,dh);
    buildings(c,lots,cx,cz,zoom);
    siegeLayer(c,g,cx,cz,zoom);
    c.globalCompositeOperation='destination-in';
    c.drawImage(mask,ox,oy,s.width*s.cell*zoom,s.height*s.cell*zoom);
    c.globalCompositeOperation='destination-over';
    const fog=c.createRadialGradient(W*.5,H*.4,12,W*.5,H*.5,W*.65);
    fog.addColorStop(0,'#295653'); fog.addColorStop(1,'#102d33');
    c.fillStyle=fog; c.fillRect(ox,oy,dw,dh);
    c.fillStyle='#0b2025'; c.fillRect(0,0,W,H);
    c.restore();
    c.save();
    c.beginPath(); c.rect(ox,oy,dw,dh); c.clip();
    const unit=[10,20,50,100,200,500].find(n=>n*zoom>=60)||500;
    const step=unit*zoom;
    for (let x=(X-cx*zoom)%step;x<W;x+=step) path(c,[[x,0],[x,H]],'#ede1ad2b',.75);
    for (let y=(Y-cz*zoom)%step;y<H;y+=step) path(c,[[0,y],[W,y]],'#ede1ad2b',.75);
    c.restore();
    c.lineWidth=1.5;c.strokeStyle='#d7b87999';c.strokeRect(ox,oy,dw,dh);
    // Markers are filtered before labelling or hit testing. No names through fog.
    hits=[];
    const [hx,hz]=pixel(g.hero);
    const boxes=[[hx-18,hz-14,hx+18,hz+31]];
    function label(text,x,y,size,color) {
      const w=text.length*size*.3+4;
      x=clamp(x,w+4,W-w-4);
      for (const dy of [-14,25,-33,44,-53,65]) {
        const v=y+dy;
        if (v<size || v>H-33 || boxes.some(([l,t,r,b])=>x+w>l && x-w<r && v+4>t && v-size<b)) continue;
        boxes.push([x-w,v-size,x+w,v+4]); ink(c,text,x,v,size,color); return;
      }
    }
    const used=new Set();
    for (const m of markers) {
      const [x,y]=pixel(m);
      if (x<-5||x>W+5||y<-5||y>H+5||!s.seen(m.x,m.z)) continue;
      const small=m.kind==='camp'||m.kind==='trader';
      if (small) {
        const cell=Math.floor(x/12)+':'+Math.floor(y/12);
        if (used.has(cell)) continue;
        used.add(cell);
      }
      if (m.kind==='camp') shape(c,[[x,y-5],[x+5,y+4],[x-5,y+4]],'#ce4830','#54281a');
      else if (m.kind==='trader') {
        c.fillStyle='#4f311c'; c.fillRect(x-4,y-4,8,8); c.fillStyle='#ffae41'; c.fillRect(x-2.5,y-2.5,5,5);
      } else {
        if (m.kind!=='place') disc(c,x,y,4,m.kind==='road'?'#a9ee9e':'#c6abff','#482c26',1.5);
        if (m.name && (zoom>1.05 || m.kind==='place')) label(m.name,x,y,m.kind==='place'?14:11);
      }
      hits.push({x,y,m});
    }
    const beacon = (p,color,title)=>{
      let [x,y]=pixel(p);
      const dx=x-hx,dy=y-hz,d=Math.hypot(dx,dy);
      // A quest gives a bearing into the mist, without revealing what lies there.
      if (!s.seen(p.x,p.z) && d>0) {
        const k=Math.min(1,Math.min(130,zoom*50)/d);
        x=hx+dx*k; y=hz+dy*k;
      }
      if (x<-10||y<-10||x>W+10||y>H+10) return;
      c.save();c.setLineDash([4,5]);path(c,[[hx,hz],[x,y]],'#263130c9',3);path(c,[[hx,hz],[x,y]],color,1.5);c.restore();
      shape(c,[[x,y-10],[x+8,y],[x,y+10],[x-8,y]],color,'#4a3215');
      ink(c,'!',x,y+4,12);
      label(title+' · '+dist(p)+' m',x,y-1,12,color);
    };
    if (Number.isFinite(target?.x)) beacon(target,'#ffe167',s.seen(target.x,target.z)?'Quest':'Quest bearing');
    // Waypoints, yours on top. They stand in the mist too and lift none of it. One beyond the frame waits at its edge.
    pins=[];
    for (const w of g.waypoints.list()) {
      if (held?.i===w.i && w.mine) Object.assign(w,held.at);
      let [x,y]=pixel(w), turn=0;
      const dx=x-X, dy=y-Y, edge=x<6||x>W-6||y<20||y>H-30, k=Math.min((X-84)/Math.abs(dx||1),(dy<0?Y-30:H-62-Y)/Math.abs(dy||1));      // clear of the rose, the buttons and the key
      if (edge) { x=X+dx*k; y=Y+dy*k; turn=Math.atan2(dy,dx)-Math.PI/2; }
      else if (w.mine) { c.save();c.setLineDash([4,5]);path(c,[[hx,hz],[x,y]],'#263130c9',3);path(c,[[hx,hz],[x,y]],w.color,1.5);c.restore(); }
      c.save(); c.translate(x,y); pin(c,w,1,turn); c.restore();
      pins.push({x:x+13*Math.sin(turn),y:y-13*Math.cos(turn),w,edge});
      const text=(w.mine?'Waypoint':w.name)+' · '+dist(w)+' m';
      label(text,edge?Math.min(x,W-58-text.length*3.6):x,edge?y:y-14,12,w.color);
    }
    c.save(); c.translate(hx,hz); c.rotate(Math.PI-(g.hero.face||0));
    disc(c,0,0,11,'#153030','#fff4d2',2);
    shape(c,[[0,-9],[6,6],[0,3],[-6,6]],'#faffef'); c.restore();
    ink(c,'You',hx,hz+25,12,'#fff');
    // North rose and scale stay fixed when the terrain is dragged.
    c.save(); c.translate(34,44);disc(c,0,0,20,'#0b2427db','#c4b17e',1.5);
    shape(c,[[0,-17],[5,0],[0,16],[-5,0]],'#e6c888');
    shape(c,[[0,-17],[5,0],[0,4]],'#fff9ce');
    shape(c,[[0,16],[-5,0],[0,4]],'#92543e');
    path(c,[[-16,0],[16,0]],'#edd896',1);ink(c,'N',0,-24);c.restore();
    const bar=step>128 ? step/2 : step;
    path(c,[[18,H-48],[18,H-43],[18+bar,H-43],[18+bar,H-48]],'#182f2efa',4);
    path(c,[[18,H-48],[18,H-43],[18+bar,H-43],[18+bar,H-48]],'#eedba3',1.7);
    ink(c,(bar===step?unit:unit/2)+' m',18+bar/2,H-51,11);
    note.textContent=s.percent.toFixed(1)+'% explored · Walk to lift the fog';
    const own=g.waypoints.count;
    clear.classList.toggle('hidden',!own); clear.textContent='Clear mine ('+own+')';
    describe();
  }
  function describe() {
    const over=hover && pinAt(hover,14);
    const hit=hover && hits.find(p=>Math.hypot(p.x-hover[0],p.y-hover[1])<9);
    const cursor=hover && coords(...hover);
    readout.textContent=over ? (over.w.mine ? 'Your waypoint' : over.w.name+"'s waypoint")+' · '+dist(over.w)+' m'+(over.edge ? ' · Click to look there' : over.w.mine ? ' · Click to remove, drag to move' : '') :
      hit ? hit.m.name+' · '+dist(hit.m)+' m' :
      cursor && !s.seen(cursor.x,cursor.z) ? 'Unexplored · Click to add a waypoint anyway' :
      'Click to add a waypoint'+(g.waypoints.shared ? ' for your group' : '')+(pins.some(p=>p.w.mine) ? ', click yours to remove it' : '')+' · Drag to pan · Scroll to zoom';
  }
  function magnify(by,pt=[X,Y]) {
    const p=coords(...pt);
    zoom=clamp(zoom*by,minZoom,7);
    if (!focus || pt[0]!==X || pt[1]!==Y) {
      cx=p.x-(pt[0]-X)/zoom; cz=p.z-(pt[1]-Y)/zoom; focus=false;
    }
    draw();
  }
  canvas.addEventListener('wheel',ev=>{
    ev.preventDefault(); ev.stopPropagation();
    magnify(ev.deltaY<0 ? 1.25 : .8,point(ev));
  },{passive:false});
  // Chart units to a screen pixel: a finger is as big on a phone, where the chart is small.
  const unit = ()=>W/(canvas.getBoundingClientRect().width||W);
  const pinAt = ([x,y],r)=>pins.filter(p=>Math.hypot(p.x-x,p.y-y)<r).sort((a,b)=>b.w.mine-a.w.mine || Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
  const spread = ()=>{ const [a,b]=[...fingers.values()]; return {d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),at:[(a[0]+b[0])/2,(a[1]+b[1])/2]}; };
  // A click or tap adds a waypoint, or removes your own under it. Whatever moved, or had a second finger, does neither.
  canvas.onpointerdown = ev=>{
    if (ev.button!==0 || !s) return;
    const at=point(ev), touch=ev.pointerType==='touch', u=unit();
    fingers.set(ev.pointerId,at); canvas.setPointerCapture(ev.pointerId);
    if (fingers.size>1) { if (drag) drag.moved=true; held=null; pinch=fingers.size===2 ? spread() : null; draw(); return; }
    drag={x:at[0],y:at[1],cx,cz,slop:(touch?10:4)*u,pin:pinAt(at,Math.max(14,(touch?22:0)*u))};
  };
  canvas.onpointermove = ev=>{
    hover=point(ev);
    if (fingers.has(ev.pointerId)) fingers.set(ev.pointerId,hover);
    if (pinch && fingers.size===2) {
      const now=spread(), p=coords(...pinch.at);
      zoom=clamp(zoom*now.d/pinch.d,minZoom,7); focus=false;
      cx=p.x-(now.at[0]-X)/zoom; cz=p.z-(now.at[1]-Y)/zoom; pinch=now; draw(); return;
    }
    if (!drag || fingers.size!==1) { describe(); return; }
    const dx=hover[0]-drag.x, dz=hover[1]-drag.y;
    if (!drag.moved && Math.hypot(dx,dz)<drag.slop) return;
    drag.moved=true;
    const own=drag.pin?.w.mine && !drag.pin.edge && drag.pin.w;
    if (own) { const [px,pz]=[own.x+dx/zoom,own.z+dz/zoom]; held={i:own.i,at:{x:clamp(px,-s.hx,s.hx),z:clamp(pz,-s.hz,s.hz)}}; }
    else { focus=false; cx=drag.cx-dx/zoom;cz=drag.cz-dz/zoom; }
    draw();
  };
  canvas.onpointerup = ev=>{
    if (!fingers.delete(ev.pointerId)) return;
    const ways=g.waypoints, d=drag;
    if (fingers.size) {      // one finger of two is up: the other goes on dragging from where it is
      const [[x,y]]=fingers.values(); pinch=null; drag={x,y,cx,cz,slop:0,moved:true}; return;
    }
    if (held) ways.move(held.i,held.at.x,held.at.z);
    else if (d && !d.moved) {
      const p=coords(d.x,d.y), on=d.pin;
      if (on?.edge) { focus=false; cx=on.w.x; cz=on.w.z; }
      else if (on?.w.mine) { if (performance.now()-put>400) ways.remove(on.w.i); }      // not the second half of a double click
      else if (!on && ways.add(p.x,p.z)) put=performance.now();
    }
    drag=held=pinch=null; if (ev.pointerType==='touch') hover=null; draw();
  };
  canvas.onpointercancel=canvas.onlostpointercapture=ev=>{ if (fingers.delete(ev.pointerId)) { drag=held=pinch=null; if (fingers.size) { const [[x,y]]=fingers.values(); drag={x,y,cx,cz,slop:0,moved:true}; } draw(); } };
  canvas.onpointerleave=()=>{hover=null;describe();};
  el.onclick = ev=>{
    switch(ev.target.closest('[data-view]')?.dataset.view) {
      case 'home': focus=true;zoom=2.9;break;
      case 'all': focus=false;cx=cz=0;zoom=minZoom;break;
      case 'clear': g.waypoints.clear();break;
      case 'in': return magnify(1.35);
      case 'out': return magnify(1/1.35);
      default: return;
    }
    draw();
  };
  return {update(game,quest,force=false) {
    g=game;target=quest;
    if (s!==game.survey) {
      s=game.survey;
      const city=g.mode==='town'?brindle:g.zone?.cityLayout;
      terrain=paintTerrain(s,g.zone,city);
      mask=sheet(s.width*4,s.height*4); lastCount=-1;
      lots=[...(city?.plots||[]),...(city?.civic||[]),...(g.zone?.landmarks||[])];
      markers=places(g,city);
      zoom=2.9; minZoom=Math.min((W-36)/(s.hx*2),(H-64)/(s.hz*2));
      focus=true;hover=drag=held=pinch=null;fingers.clear();force=true;
    }
    const h=g.hero;
    const frame=[s.count,h.x.toFixed(1),h.z.toFixed(1),h.face?.toFixed(2),target?.x,target?.z,g.waypoints.sig(),g.zone?.siege?g.siege?.rev:''].join('/');
    if (!force && frame===lastFrame) return;
    lastFrame=frame; draw();
  }};
}
