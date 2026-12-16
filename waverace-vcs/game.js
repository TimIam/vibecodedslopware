import {conditions,modes,surface} from './waves.js';
import {tracks,spawn,step,ai,recover,recordWake} from './race.js';
import {createView,colors} from './view.js';
import {connect} from './net.js';
import {drive,cue,audio} from './audio.js';

const $=id=>document.getElementById(id), now=()=>performance.now();
const {min,max,sin,cos,abs,round}=Math;
const pad=n=>String(n).padStart(2,'0');
const clock=ms=>Math.floor(ms/60000)+':'+pad(Math.floor(ms/1000)%60)+'.'+pad(Math.floor(ms/10)%100);
function read(k){try{return localStorage.getItem('wvcs.'+k)}catch{return null}}
function save(k,v){try{localStorage.setItem('wvcs.'+k,v)}catch{}}
const keys=new Set();
let sound=read('sound')!=='false',music=read('music')==='true',touch=matchMedia('(pointer:coarse)').matches;
let mode=modes.indexOf(read('water'));
if(mode<0)mode=1;
const bestKey=()=> 'water2.'+index+'.'+track.mode;
let view,screen='home',index=0,track,me,riders=[],preview=[],room,players=[],ticket=0;
let startAt,prevTime,pausedAt,ended,sim,sendAt,lastCount,flash='',flashUntil=0;
let animating=false,record=false;

function show(id){
  screen=id;
  for(const page of ['home','picker','race','room'])$(page).hidden=id!==page;
  $('overlay').hidden=true;$('error').hidden=true;
  clearInput();pausedAt=0;
  drive(0,false,false,false);
  if((id==='race'||id==='picker')&&!animating){
    animating=true;prevTime=now();requestAnimationFrame(frame);
  }
}
function goHome(){
  ticket++;room?.leave();room=null;players=[];riders=[];
  show('home');
  if(location.search)history.replaceState(null,'',location.pathname);
}
function dialog(top,title,body,options){
  $('overlay').hidden=false;$('eyebrow').textContent=top;$('headline').textContent=title;
  $('details').innerHTML=body;$('options').replaceChildren();
  options.forEach(([label,action],i)=>{
    const b=document.createElement('button');b.className='action'+(i?'':' hot');b.textContent=label;
    b.onclick=action;$('options').append(b);
  });
}
function closeDialog(){
  if(pausedAt){startAt+=now()-pausedAt;pausedAt=0;prevTime=now()}
  $('overlay').hidden=true;
}
function controls(){
  dialog('Pit Crew ’27  /  Summer Break','How to play',
    '<p>Race two laps. Pass between each pair of orange buoys. Aim for the middle to refill more boost. Cross foamy crests for air. Brake to stay planted. Straighten up before landing or risk a wipeout.</p>'+
    (touch?'<p>Throttle is automatic. Hold the arrows to steer, brake for tight turns and hold boost on straights.</p>':
    '<div class="row">Throttle / brake<strong>W S &nbsp; or &nbsp; ↑ ↓</strong></div><div class="row">Steer<strong>A D &nbsp; or &nbsp; ← →</strong></div><div class="row">Boost<strong>Space</strong></div><div class="row">Reset / race menu<strong>R / Esc</strong></div>')+
    '<p>Hold boost off a striped ramp for a 360° and extra charge. Calm disables wipeouts. Online races keep running in the menu.</p>',[['Got it',closeDialog]]);
}
function menu(){
  if(ended)return;
  if(!$('overlay').hidden)return closeDialog();
  if(!room){pausedAt=now();drive(0,false,false,false)}
  clearInput();
  dialog(track.name,room?'Race live':'Paused',room?'Your friends are still racing.':'',
    [['Resume',closeDialog],['Reset to course',()=>{recover(track,me);closeDialog()}],
     ...room?[]:[['Restart',()=>begin()]], [room?'Leave race':'Main menu',goHome]]);
}
function audioButtons(){
  for(const [key,on] of [['sound',sound],['music',music]]){
    $(key).textContent=(key==='music'?'Music':'Sound')+(on?' on':' off');
    $(key).setAttribute('aria-pressed',String(on));save(key,on);
  }
}
audioButtons();
$('sound').onclick=()=>{sound=!sound;audioButtons();audio(sound,music)};
$('music').onclick=()=>{music=!music;if(music)sound=true;audioButtons();audio(sound,music)};
$('full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{})};
document.addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('#touch')){audio(sound,music);cue('click')}},true);
$('help').onclick=controls;$('pause').onclick=menu;
$('online').onclick=()=>online();
$('solo').onclick=()=>pick(index);
$('backPick').onclick=()=>room?lobby():goHome();
$('prev').onclick=()=>pick(index-1);$('next').onclick=()=>pick(index+1);
$('launch').onclick=()=>room?(room.start(index,mode)||lobby()):begin();
$('pick').onclick=()=>pick(index);
$('leave').onclick=goHome;
$('host').onclick=()=>join('');
$('join').onclick=()=>{const code=$('code').value.trim();if(!code)$('status').textContent='Enter a six-character room code.';else join(code)};
$('copy').onclick=async()=>{
  const url=location.origin+location.pathname+'?room='+room.code;
  try{await navigator.clipboard.writeText(url);$('copy').textContent='Copied!';setTimeout(()=>$('copy').textContent='Copy invite',1600)}
  catch{$('status').textContent='Share the room code above.'}
};
function ensureView(){
  if(!view)try{view=createView($('world'))}catch{
    $('error').hidden=false;$('error').textContent='This game needs WebGL 2. Enable graphics acceleration or try another browser.';return false;
  }
  return true;
}
Array.from($('seas').children).forEach((b,i)=>b.onclick=()=>{
  mode=i;save('water',modes[i]);pick(index);
});
function pick(i){
  if(!ensureView())return;
  index=(i+tracks.length)%tracks.length;track=conditions(tracks[index],index,mode,542);
  Array.from($('seas').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
  $('forecast').textContent=['Gentle water. No wipeouts.','Rolling crests. Brake to stay planted.','Heavy surf. Land straight to avoid a spill.'][mode];
  preview=[spawn(track,0)];
  show('picker');view.build(track,preview);
  $('mode').textContent=(room?'Online':'Solo')+' race   /   '+pad(index+1)+' of '+tracks.length;
  $('course').textContent=track.name;
  $('stats').innerHTML='<b>'+['','Rookie','Club','Sport','Pro','Expert'][track.difficulty]+'</b><br>'+track.laps+' laps<br>'+(track.length/1000).toFixed(2)+' km / lap<br>'+track.ramps.length+' ramps';
  const best=Number(read(bestKey()));
  $('pb').innerHTML='Personal best <span>'+(best?clock(best):'—')+'</span>';
  for(const [j,button] of Array.from($('choices').children).entries())button.classList.toggle('active',j===index);
  chart($('chart'),false);
}
tracks.forEach((t,i)=>{
  const b=document.createElement('button');b.textContent=pad(i+1);b.title=t.name;b.setAttribute('aria-label',t.name);
  b.onclick=()=>pick(i);$('choices').append(b);
});

function chart(canvas,live){
  const b=canvas.getContext('2d'),w=canvas.width,h=canvas.height,g=track.gates;
  b.clearRect(0,0,w,h);
  const xs=g.map(p=>p.x),zs=g.map(p=>p.z);
  const l=min(...xs),u=min(...zs),r=max(...xs),d=max(...zs),s=min((w-55)/(r-l),(h-55)/(d-u));
  const x=p=>w/2+(p.x-(l+r)/2)*s, y=p=>h/2+(p.z-(d+u)/2)*s;
  const dot=(p,color,radius)=>{
    b.beginPath();b.arc(x(p),y(p),radius,0,Math.PI*2);b.fillStyle=color;b.fill();
    b.lineWidth=3;b.strokeStyle='#041537';b.stroke();
  };
  b.beginPath();g.forEach(p=>b.lineTo(x(p),y(p)));b.closePath();b.lineJoin='round';
  b.strokeStyle='#05173ad9';b.lineWidth=live?22:18;b.stroke();
  b.strokeStyle=live?'#ffffffcc':'#61eaff';b.lineWidth=live?10:8;b.stroke();
  if(!live){for(const p of track.ramps)dot(p,'#ff7046',7);dot(g[0],'#ffe329',12);return}
  dot(g[me.next],'#ffea00',12);
  riders.forEach((p,i)=>{if(p!==me&&!p.out)dot(p,colors[i],11)});
  b.save();b.translate(x(me),y(me));b.rotate(me.a);b.fillStyle='#fff';b.lineWidth=4;
  b.beginPath();b.moveTo(0,-24);b.lineTo(16,18);b.lineTo(0,11);b.lineTo(-16,18);b.closePath();b.stroke();b.fill();b.restore();
}

function online(message=''){
  show('room');$('setup').hidden=false;$('lobby').hidden=true;
  $('name').value=read('name')||'';$('status').textContent=message;
  $('host').disabled=$('join').disabled=false;
}
function lobby(){
  show('room');$('setup').hidden=true;$('lobby').hidden=false;$('pin').textContent=room.code;
  $('roster').replaceChildren();
  players.forEach((p,i)=>{
    const row=document.createElement('div');
    row.textContent=(i+1)+'   '+p.name+(p.id===room.id?'  ·  You':'')+(i===0?'  ·  Host':'');
    row.style.color=colors[i];$('roster').append(row);
  });
  $('pick').hidden=!room.isHost;$('pick').disabled=players.length<2;
  $('status').textContent=!room.isHost?'Waiting for the host to start.':players.length<2?'Invite a friend with the link or room code.':'Choose a course when everyone is ready.';
}
async function join(code){
  if(!ensureView())return;
  const name=$('name').value.trim()||(code?'Sanna':'Nico'),token=++ticket;
  save('name',name);$('host').disabled=$('join').disabled=true;
  $('status').textContent='Connecting…';
  try{
    const conn=await connect({code,name,
      onLobby(list){
        if(ticket!==token)return;
        players=list;
        if(!room)return;
        if(screen==='room'||list.length<2&&screen==='picker')lobby();
        if(screen==='race'){
          for(const r of riders)if(!r.out&&!list.some(p=>p.id===r.id)){r.out=true;r.v=0;notify(r.name+' left')}
          if(list.length===1)lobby();
        }
      },
      onStart(data){if(ticket===token)begin(data)},
      onState(id,state){if(ticket===token&&screen==='race')receive(id,state)},
      onClose(reason){if(ticket===token){room=null;online(reason)}}
    });
    if(ticket!==token)return conn.leave();
    room=conn;lobby();
  }catch(e){if(ticket===token)online(e.message)}
}
function receive(id,s){
  const r=riders.find(p=>p.id===id);
  if(!r||r.out||r.finished||!Array.isArray(s)||s.length!==16||!s.every(n=>Number.isFinite(n)&&abs(n)<1e7))return;
  const [x,z,a,v,y,vy,lean,boosting,progress,time,lap,pitch,bank,wipe,spin,wash]=s;
  if(abs(x)>900||abs(z)>900||abs(a)>3.15||v<0||v>70||abs(y)>15||abs(lean)>1.1||time<0||abs(pitch)>2||abs(bank)>2||wipe<0||wipe>2||spin<0||spin>1||abs(wash)>1)return;
  Object.assign(r,{pitch,bank,wipe,spin,wash});
  r.sample={x,z,a,v,y,vy,at:now()};r.lean=lean;r.boosting=!!boosting;r.progress=progress;r.lap=lap;
  if(time>0){r.finished=true;r.time=time;r.v=0}
}
function smooth(r,dt,t){
  const s=r.sample;if(!s)return;
  const a=s.a-r.a,blend=1-Math.exp(-dt*16),ahead=r.finished?0:min(.19,(t-s.at)/1000+.035);
  r.x+=(s.x+sin(s.a)*s.v*ahead-r.x)*blend;r.z+=(s.z-cos(s.a)*s.v*ahead-r.z)*blend;
  r.a+=Math.atan2(sin(a),cos(a))*blend;r.y+=(s.y-r.y)*blend;r.vy=s.vy;r.v=r.finished?0:s.v;
}

function begin(data){
  const t=now();
  index=data?.trackIndex??index;
  track=conditions(tracks[index],index,data?.mode??mode,data?.seed??crypto.getRandomValues(new Uint32Array(1))[0]);
  const grid=data?.players||['Nico','Sanna','Mags','Big Lou'].map((name,id)=>({name,id}));
  riders=grid.map((p,i)=>Object.assign(spawn(track,i),p,{time:0}));
  me=riders.find(p=>p.id===(room?.id??0));
  startAt=t+(data?.delay??3250);
  sim=sendAt=flashUntil=0;ended=false;race.done=false;lastCount=4;record=false;
  $('names').replaceChildren();
  riders.forEach((r,i)=>{
    const el=document.createElement('div');el.textContent=r.name;el.style.borderColor=colors[i];
    $('names').append(el);r.tag=el;
  });
  $('race').classList.toggle('touch',touch);show('race');view.build(track,riders);
  document.activeElement?.blur();
}
function standings(){
  return [...riders].sort((a,b)=>Number(!!a.out)-Number(!!b.out)||(a.time||Infinity)-(b.time||Infinity)||b.progress-a.progress);
}
function results(){
  const place=standings().indexOf(me)+1;
  dialog(track.name+'   /   '+modes[track.mode]+'   /   '+(room?'Online':'Solo'),place===1?'Victory!':'Finish  /  P'+place,
   '<div id="results"></div>'+(record?'<p class="mine">New personal best!</p>':''),
   room?[...(room.isHost?[['Choose course',()=>pick(index)]]:[]),['Leave room',goHome]]:
   [['Next course',()=>pick(index+1)],['Race again',()=>begin()],['Main menu',goHome]]);
  updateResults();
}
function updateResults(){
  const el=$('results');if(!el)return;
  const list=standings();
  el.replaceChildren();
  list.forEach((r,i)=>{
    const line=document.createElement('div');line.className='row'+(r===me?' mine':'');
    line.textContent=(i+1)+'   '+r.name+(r===me?'  ·  You':'');
    const score=document.createElement('span');score.textContent=r.time?clock(r.time):r.out?'Left':'Racing';
    line.append(score);el.append(line);
  });
  $('headline').textContent=list[0]===me?'Victory!':'Finish  /  P'+(list.indexOf(me)+1);
  if(room?.isHost)$('options').firstChild.disabled=list.some(p=>!p.finished&&!p.out);
}
function notify(message){flash=message;flashUntil=now()+1100}
function race(dt,t){
  if(pausedAt)return;
  const ms=t-startAt,seconds=max(0,ms*.001),n=Math.ceil(-ms/1000);
  if(n!==lastCount&&n>=0&&n<=3)cue(n?'tick':'go');
  lastCount=n;
  const gas=touch||keys.has('ArrowUp')||keys.has('KeyW');
  const right=keys.has('ArrowRight')||keys.has('KeyD'),left=keys.has('ArrowLeft')||keys.has('KeyA');
  const controls={turn:Number(right)-Number(left),gas:gas?1:0,brake:keys.has('ArrowDown')||keys.has('KeyS'),boost:keys.has('Space')};
  const lastSpin=me.spins,lastWipe=me.wipe,lastJump=me.waveJump;
  const last=me.next,wasAir=me.y>.35,miss=me.missed,bump=me.bump;
  if(room)for(const r of riders)if(r!==me&&!r.out){smooth(r,dt,t);r.water=surface(track.waves,r.x,r.z,seconds);recordWake(r,dt)}
  // Cap catch-up after a background tab so inputs cannot simulate a whole race unseen.
  sim=max(sim,seconds-.24);
  while(sim+1/120<=seconds){
    sim+=1/120;
    riders.forEach((r,i)=>{
      if(r.finished||r.out||room&&r!==me)return;
      const buttons=r===me?controls:ai(track,r,i);
      buttons.clock=sim;buttons.rivals=riders;step(track,r,buttons,1/120);
      if(r.finished){r.time=sim*1000;r.v=0}
    });
  }
  if(me.finished&&!ended){
    ended=true;cue('finish');
    const best=Number(read(bestKey()));record=!best||me.time<best;
    if(record)save(bestKey(),me.time);
    results();
  }
  if(room&&t>=sendAt&&(!ended||ms-me.time<8000||!race.done)){
    room.send([me.x,me.z,me.a,me.v,me.y,me.vy,me.lean,+me.boosting,me.progress,me.time,me.lap,me.pitch,me.bank,me.wipe,me.spin,me.wash]);
    sendAt=t+(ended?500:100);
  }
  if(ended){
    if(!race.done&&t-(race.updated||0)>300){updateResults();race.updated=t;race.done=riders.every(p=>p.finished||p.out)}
    drive(0,false,false,false);return;
  }
  if(!lastWipe&&me.wipe)cue('miss');
  if(me.spins>lastSpin){cue('gate');notify('360°  +35% boost')}
  if(me.waveJump>lastJump)notify('Crest jump');
  if(me.missed>miss||me.bump>bump){cue('miss');notify(me.missed?'Missed gate':'Shore hit')}
  if(me.next!==last){cue('gate');if(last===0)notify('Final lap')}
  if(wasAir!==(me.y>.35))cue(wasAir?'land':'jump');
  drive(min(1,me.v/41),me.boosting,me.y>.35,ms>=0);
  view.draw(riders,me,ms<0?ms/1000:sim,dt);
  const zone=track.zones.find(z=>z.gate===me.next);
  $('seaState').textContent=modes[track.mode]+(zone&&track.mode?'  /  '+zone.name:'');
  $('place').innerHTML='<b>'+(standings().indexOf(me)+1)+'</b> / '+riders.filter(r=>!r.out).length;
  $('lap').textContent='Lap '+me.lap+' / '+track.laps;
  $('clock').textContent=clock(max(0,ms));
  $('km').textContent=round(me.v*3.6);
  $('tank').style.transform='scaleX('+me.boost+')';
  $('count').textContent=n>3?'':n>0?n:ms<770?'GO!':'';
  $('hint').hidden=ms>4000;
  $('notice').textContent=me.wipe?'Wipeout!':me.spin?'360°':t<flashUntil?flash:ms<0?(touch?'Auto throttle  •  Steer with arrows':track.name):me.boosting?'Boost!':'';
  chart($('map'),true);
  const gate=track.gates[me.next],dx=gate.x-me.x,dz=gate.z-me.z;
  const p=view.project(gate.x,6.4+surface(track.waves,gate.x,gate.z,sim),gate.z),el=$('target'),dist=Math.hypot(dx,dz);
  const sign=dx*cos(me.a)+dz*sin(me.a)>0?1:-1;
  const off=p.behind||p.x<.10||p.x>.90;
  el.hidden=ms<680||(!off&&dist<10);
  el.style.left=(off?sign>0?89:11:p.x*100)+'%';
  el.style.top=(off?47:max(25,min(59,p.y*100)))+'%';
  el.firstElementChild.textContent=(me.next===0?(me.lap===track.laps?'Finish':'Lap'):'Gate '+me.next)+' · '+round(dist)+' m';
  el.lastElementChild.style.transform='rotate('+(off?-90*sign:0)+'deg)';
  for(const r of riders){
    const q=view.project(r.x,r.water+r.y+2.35,r.z);
    r.tag.hidden=r===me||r.out||q.behind||q.y<.14||Math.hypot(r.x-me.x,r.z-me.z)>77;
    if(!r.tag.hidden){r.tag.style.left=100*q.x+'%';r.tag.style.top=100*q.y+'%'}
  }
}
function frame(t){
  const dt=min(.16,max(.001,(t-prevTime)/1000));prevTime=t;
  if(screen==='picker')view.draw(preview,preview[0],(t/1000)%1800,dt,true);
  else if(screen==='race')race(dt,t);
  else{animating=false;return}
  requestAnimationFrame(frame);
}
function clearInput(){
  keys.clear();for(const b of document.querySelectorAll('#touch button'))b.classList.remove('held');
}
for(const b of document.querySelectorAll('#touch button')){
  b.onpointerdown=e=>{
    e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);b.classList.add('held');
  };
  b.onlostpointercapture=()=>{keys.delete(b.dataset.key);b.classList.remove('held')};
  b.oncontextmenu=e=>e.preventDefault();
}
addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){touch=true;$('race').classList.add('touch')}});
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='Escape'&&!e.repeat){
    if(ended&&screen==='race')return;
    if(!$('overlay').hidden)closeDialog();
    else if(screen==='race')menu();
    else if(screen==='picker')$('backPick').click();
    else if(screen==='room')goHome();
    return;
  }
  if(!$('overlay').hidden)return;
  if(screen==='picker'&&['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault();if(!e.repeat)pick(index+(e.code==='ArrowRight'?1:-1));return;
  }
  if(screen==='room'&&e.code==='Enter'&&e.target===$('code'))$('join').click();
  if(screen!=='race'||ended)return;
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyW','KeyA','KeyS','KeyD','KeyR'].includes(e.code)){
    e.preventDefault();keys.add(e.code);
    if(e.code==='KeyR'&&!e.repeat&&now()>=startAt)recover(track,me);
  }
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&screen==='race'&&!room&&!ended&&!pausedAt)menu();
});
const invite=new URLSearchParams(location.search).get('room');
if(invite){$('code').value=invite.slice(0,6);online('Choose a name and join your friend.')}
