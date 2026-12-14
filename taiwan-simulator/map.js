// A painted world with a screen-space overlay so city names stay readable at any scale.
const islandMap = (() => {
  const el=document.getElementById('map'),world=document.getElementById('world');
  const layer=document.getElementById('cities'), left=document.getElementById('left'), brief=document.getElementById('brief');
  const sea=document.getElementById('sea'),life=document.getElementById('life'),c=life.getContext('2d');
  const nodes=Taiwan.cities.map((city,i)=>{
    const b=document.createElement('button');
    b.className='city '+(city.side===1?'east':'west')+(i===0?' capital':'');
    b.dataset.do='city'; b.dataset.id=i;
    b.innerHTML='<span class="label">'+(i===0?pic('star',19):'')+city.name+'<i></i></span><span class="line"></span><span class="pin"></span>';
    b.setAttribute('aria-label',city.name+' projects');
    b.title=city.name+' · '+city.tag;
    layer.appendChild(b);
    return b;
  });
  const names=['Taiwan Strait','Pacific Ocean'].map(name=>{
    const span=document.createElement('div');span.className='ocean';span.textContent=name;
    layer.appendChild(span);return span;
  });
  let w=0,h=0,scale=1,factor=1,dx=0,dy=0,x=0,y=0,baseX,baseY,baseScale;
  let mobile=false,small=false;
  function place(){
    scale=baseScale*factor;
    const boundX=Math.max(w*.12,scale*370),boundY=Math.max(h*.2,scale*470);
    dx=Math.max(-boundX,Math.min(boundX,dx));dy=Math.max(-boundY,Math.min(boundY,dy));
    x=baseX+dx-730*scale;y=baseY+dy-512*scale;
    world.style.cssText='width:'+1536*scale+'px;height:'+1024*scale+'px;transform:translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
    nodes.forEach((node,i)=>{
      const city=Taiwan.cities[i];
      node.style.left=Math.round(x+city.x*scale)+'px';node.style.top=Math.round(y+city.y*scale)+'px';
      node.classList.toggle('below',i===7);
      node.classList.toggle('compact',i===7 && (scale<.50 || x+city.x*scale<65));
      node.classList.toggle('tiny',scale<.29 && (i===1||i===3));
      node.hidden=i===7 && scale<.36;
    });
    names.forEach((node,i)=>{
      node.style.left=(x+(i?1195:415)*scale)+'px';node.style.top=(y+(i?695:212)*scale)+'px';
      node.hidden=scale<.54 || (i===0 && x+415*scale<left.offsetWidth+105) || (i===1 && x+1195*scale>w-brief.offsetWidth-115);
    });
    document.querySelector('[data-do="out"]').disabled=factor<=.8;
    document.querySelector('[data-do="in"]').disabled=factor>=2.8;
    draw(performance.now());
  }
  function measure(){
    w=el.clientWidth;h=el.clientHeight;
    if(!w||!h)return;
    mobile=matchMedia('(max-width: 760px)').matches;
    small=matchMedia('(max-height: 615px), (max-width: 1000px)').matches;
    const portrait=mobile&&innerHeight>500;
    const top=small?58:14, bottom=portrait?150:small?80:18;
    const available=small?w-26:w-left.offsetWidth-brief.offsetWidth-52;
    baseScale=Math.max(.17,Math.min((h-top-bottom)/1024,(available-(mobile?111:150))/674,
      small?(w/2-9)/505:1.65));
    baseX=small?w*.50+(portrait?10:0):w*.5+(left.offsetWidth-brief.offsetWidth)*.46+10;
    baseY=(h+top-bottom)*.5;
    sea.width=life.width=w;sea.height=life.height=h;
    paintSea();place();
  }
  function paintSea(){
    const g=sea.getContext('2d');
    g.fillStyle='#068ae1';g.fillRect(0,0,w,h);
    let seed=258;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<w*h/640;i++){
      const px=rand()*w|0,py=rand()*h|0;
      g.fillStyle=rand()<.65?'#66d8fc47':'#1050b521';
      g.fillRect(px,py,rand()*8+2|0,1);g.fillRect(px+4,py+2,rand()*7|0,1);
    }
  }
  function draw(ms){
    c.clearRect(0,0,w,h);
    const t=ms/1000;
    // Flecks of sunlight, kept over open water.
    for(let i=0;i<108;i++){
      const px=(i*317.85%w)|0,py=(i*i*73.77%h)|0;
      const a=(px-x)/scale,b=(py-y)/scale;
      if(a>Math.max(300,715-b*.9) && a<Math.min(1150,1550-b*.75))continue;
      if(a>35&&a<340&&b>335&&b<560)continue;
      const glow=Math.sin(t*2.2+i*34);
      if(glow<.3)continue;
      c.fillStyle='rgba(208,255,255,'+(glow-.27)+')';
      c.fillRect(px-3,py,7,1);
      if(glow>.88)c.fillRect(px,py-2,1,5);
      if(glow>.98)c.fillRect(px+6,py+2,3,1);
    }
    for(let i=0;i<6;i++){
      const px=Math.round(x+(i<3?1080:415)*scale+Math.sin(t*.13+i%3*.11)*55+(i%3)*13);
      const py=Math.round(y+(i<3?586:289)*scale+Math.cos(t*.37)*9-(i%3)*6);
      const flap=Math.round(Math.sin(t*4+i)*1.3);
      c.fillStyle='#224765a6';c.fillRect(px-2,py+2,5,1);
      c.fillStyle='#fff';c.fillRect(px-1,py,3,2);
      c.fillRect(px-4,py+flap,3,1);c.fillRect(px+2,py+flap,3,1);
    }
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let last=0;
  function frame(ms){
    if(!reduced.matches && ms-last>64){last=ms;draw(ms)}
    requestAnimationFrame(frame);
  }
  function zoom(by,px=w/2,py=h/2){
    const old=factor;
    factor=by?Math.max(.8,Math.min(2.8,factor*by)):1;
    dx=by?dx+(px-baseX-dx)*(1-factor/old):0;
    dy=by?dy+(py-baseY-dy)*(1-factor/old):0;
    place();
  }
  const pointers=new Map();
  function distance(){
    const [a,b]=pointers.values();return Math.hypot(b.x-a.x,b.y-a.y);
  }
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('button'))return;
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    el.classList.add('panning');
  });
  el.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const d=pointers.size===2?distance():0;
    dx+=(e.clientX-p.x)/pointers.size;dy+=(e.clientY-p.y)/pointers.size;
    p.x=e.clientX;p.y=e.clientY;
    if(d>3)zoom(distance()/d);
    else place();
  });
  el.addEventListener('lostpointercapture',e=>{
    pointers.delete(e.pointerId);if(!pointers.size)el.classList.remove('panning');
  });
  el.addEventListener('wheel',e=>{
    e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY-el.getBoundingClientRect().top);
  },{passive:false});
  function update(s){
    nodes.forEach((n,i)=>{
      const work=s.works.find(a=>a.city===i);
      const planning=s.plan?.city===i;
      const sign=n.querySelector('i');
      sign.innerHTML=planning||work?.left?pic('build',17):work?pic(Taiwan.getProject(work).icon,16):'';
      n.classList.toggle('built',!!work&&!work.left);
      n.classList.toggle('planned',planning||!!work?.left);
      n.title=Taiwan.cities[i].name+' · '+(work?Taiwan.getProject(work).name:planning?'Planned':'Choose a project');
    });
  }
  new ResizeObserver(measure).observe(el);
  requestAnimationFrame(frame);
  return {zoom,update,measure};
})();
