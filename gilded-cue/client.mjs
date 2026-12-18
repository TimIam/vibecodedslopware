import {draw,angleAt,hitsJukebox,hitsBartender} from './scene.mjs'
import {nearTable,names} from './game.mjs'
import {TABLE} from './lounge.mjs'
import {motion} from './motion.mjs'
import {songs,genres} from './catalog.mjs'
const $=id=>document.getElementById(id),show=(id,value)=>$(id).hidden=!value
const icon=(i,name)=>i.style.setProperty('--icon','url(/gilded-cue/vendor/lucide-static/icons/'+name+'.svg)')
document.querySelectorAll('[data-i]').forEach(i=>icon(i,i.dataset.i))
const playback=motion()
let resumeTable=sessionStorage.gildedTable
const view={yaw:0,pitch:-.225,angle:-.09,power:.7,english:0,follow:0,table:false}
let ws,id,state,offset=0,auto=false,locked=false,lastNotice,chatTimeout,chatLength=0,moveTime=0,reconnectAttempt=0
let switching=false,lastAim='',aimTime=0,listTimer
const me=()=>state?.players.find(p=>p.id===id)
const mine=()=>state?.turn===id
const serverTime=()=>Date.now()+offset
const send=(type,body={})=>ws?.readyState===1&&ws.send(JSON.stringify({type,...body}))
function note(message){
 $('notice').textContent=message;show('notice',true);clearTimeout(lastNotice)
 lastNotice=setTimeout(()=>show('notice',false),2600)
}
const seatKey='cueSeat:'+(location.hash.match(/^#table=([a-f0-9]{32})$/)?.[1]||'public')
const newToken=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
let resume=performance.getEntriesByType('navigation')[0]?.type==='reload'
let token=sessionStorage.gildedSeat||localStorage[seatKey]||newToken()
sessionStorage.gildedSeat=token
const invite=location.hash.match(/^#table=([a-f0-9]{32})$/)?.[1]||''
const linkButton=document.createElement('button')
linkButton.className='gold'
linkButton.style.cssText='margin:0 auto 18px;width:100%;font-size:14px;height:42px'
linkButton.textContent=invite?'Copy table invite':'Create private table'
$('options').querySelector('h1').after(linkButton)
linkButton.onclick=async()=>{
 if(!invite){
  send('quit')
  location.hash='table='+crypto.randomUUID().replaceAll('-','')
  location.reload()
  return
 }
 try{
  await navigator.clipboard.writeText(location.href)
  linkButton.textContent='Invite copied'
  setTimeout(()=>linkButton.textContent='Copy table invite',1800)
 }catch{prompt('Copy this link to invite a player',location.href)}
}
if(invite){
 const leave=document.createElement('button')
 leave.textContent='Return to public matchmaking'
 leave.style.cssText='margin-bottom:16px;width:100%;font-size:13px;color:var(--gold)'
 leave.onclick=()=>{send('quit');location.replace(location.pathname+'?public=1')}
 linkButton.after(leave)
}

function connect(){
 ws=new WebSocket('wss://gilded-cue-club.vercel.app/api/play')
 ws.onopen=()=>{reconnectAttempt=0;send('join',{name:localStorage.cueName,invite,token,resume,room:Number(sessionStorage.gildedRoom||localStorage[seatKey+':room'])||0})}
 ws.onclose=event=>{
  show('scoreboard',false);panel(false)
  if(event.code===4011){resetControls();state=null;exit();$('status').textContent='Seat resumed in another window';return}
  if(event.code===4004){$('status').textContent='This lounge is full';return}
  if(event.code===4009){resume=false;token=newToken();sessionStorage.gildedSeat=token}
  if(view.table)resumeTable=id
  const delay=switching?150:Math.min(10000,800*2**Math.min(reconnectAttempt++,4))+Math.random()*250
  resetControls();$('status').textContent=switching?'Changing lounge…':'Reconnecting…';state=null;exit();setTimeout(connect,delay)
  switching=false
 }
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.rejected==='join')localStorage.removeItem('cueName')
  if(m.rejected==='name')nameError(m.reason)
  else if(m.rejected)note(m.reason)
  if(m.profile){
   if(m.profile.error)nameError(m.profile.error)
   else{
    localStorage.cueName=m.profile.name
    if($('modal').open&&!$('options').hidden)$('modal').close()
    note('Playing as '+m.profile.name)
   }
  }
  if(m.blocked&&auto){resetControls();note('Path blocked. Move around the other players and try again.')}
  if(m.you){resume=true;id=m.you;state=null;chatLength=0;send('clock',{seconds:+$('clock').value})}
  if(m.rooms)lounges(m.rooms)
  if(m.state){
   if(!m.state.players.some(p=>p.id===id)||!playback.push(m.state,!state))return
   const prev=state;state=m.state
   if(!prev){
    localStorage[seatKey]=token
    if(seatKey==='cueSeat:public')sessionStorage.gildedRoom=localStorage[seatKey+':room']=state.id
   }
   if(!prev){
    view.yaw=me().yaw;offset=state.now-Date.now()
    if(resumeTable===id&&nearTable(me())&&(state.rolling||!mine()||state.until))table()
    resumeTable=null
   }
   else offset=Math.max(offset,state.now-Date.now())
   if(prev&&state.players.length===2&&prev.players.length===1){exit();note('Match started')}
   if(prev?.turn!==state.turn&&prev&&mine())tone(660,.12,.12)
   if(prev?.rolling&&!state.rolling)locked=false
   if(state.rolling||prev?.turn!==state.turn||state.over)setSpin(0,0)
   if(view.table&&mine()&&!state.rolling&&(!prev||prev.rolling||prev.turn!==id))centerAim()
   if(view.table&&prev?.turn===id&&!mine()&&!state.rolling)exit()
   if(view.table&&mine()&&!state.until&&!state.rolling&&!state.over&&(prev?.until||prev?.rolling))exit()
   if(state.over&&prev?.over!==state.over)note(state.over)
   if(state.since!==prev?.since)changeSong()
   if(!prev||prev.waiting?.until!==state.waiting?.until||prev.waiting?.ids.join()!==state.waiting?.ids.join()||prev.players.length!==state.players.length||state.turn!==prev.turn||state.over!==prev.over||state.players.some((p,i)=>{
    const old=prev.players[i]
    return p.id!==old.id||p.name!==old.name||p.score!==old.score
   }))scores()
   hud()
  }
  if(m.chat)messages(m.chat)
  if(m.strike!=null)tone(210,.06,.22)
  if(m.impact)tone(720,.048,Math.min(.18,m.impact*.061))
  if(m.pot)tone(125,.185,.24)
 }
}
function scores(){
 $('lounge').textContent=invite?'Private table':'Lounge '+String(state.id).padStart(2,'0');$('count').textContent=state.players.length+' / 4'
 const best=Math.max(...state.players.map(p=>p.score))
 const rows=state.players.map(p=>{
  const row=document.createElement('span'),name=document.createElement('span'),points=document.createElement('strong')
  const winner=state.over&&p.score===best,active=!state.over&&p.id===state.turn
  row.className='scoreRow'
  row.dataset.seat=p.seat
  if(active)row.setAttribute('aria-current','true')
  if(winner)row.classList.add('winner')
  name.textContent=p.name
  if(state.waiting?.ids.includes(p.id)){name.textContent+=' (away)';row.style.opacity='.65'}
  row.append(name)
  if(p.id===id){
   const you=document.createElement('em')
   you.textContent='You ✎';you.title='Edit your name';row.append(you)
  }
  points.textContent=p.score;row.append(points)
  row.setAttribute('aria-label',p.name+(p.id===id?', you':'')+', '+p.score+' points'+(winner?', winner':active?', at the table':''))
  return row
 })
 $('board').replaceChildren(...rows.map(row=>row.cloneNode(true)))
 $('liveScores').replaceChildren(...rows)
 show('scoreboard',true)
}
// The lounges that have players in them, with a seat count and a way in.
// Rows are updated in place so a click on Join is never lost to a refresh.
const loungeRows=new Map()
function lounges(rows){
 const open=new Set(rows.map(r=>r.id))
 for(const [n,row] of loungeRows)if(!open.has(n)){row.remove();loungeRows.delete(n)}
 for(const {id:n,n:count} of rows.sort((a,b)=>a.id-b.id)){
  let row=loungeRows.get(n)
  if(!row){
   row=document.createElement('div')
   row.append(document.createElement('span'),document.createElement('span'),document.createElement('button'))
   row.firstChild.textContent='Lounge '+String(n).padStart(2,'0')
   row.lastChild.onclick=()=>joinLounge(n)
   loungeRows.set(n,row)
  }
  const here=state?.id===n&&!location.hash.startsWith('#table='),[,seats,join]=row.children
  seats.textContent=count+' / 4'
  join.textContent=here?'You are here':count>=4?'Full':'Join'
  join.disabled=here||count>=4
  row.className=here?'self':''
  $('lounges').append(row)
 }
 $('noLounges').hidden=rows.length>0
}
function joinLounge(n){
 sessionStorage.gildedRoom=n
 // From a private table the page reloads into public matchmaking.
 if(location.hash.startsWith('#table=')){location.replace(location.pathname);return}
 switching=true;panel(false);send('quit');ws.close()
}
function panel(open){
 show('scores',open);clearInterval(listTimer)
 $('scoreboard').setAttribute('aria-expanded',String(open))
 if(!open)return
 send('rooms');listTimer=setInterval(()=>{if($('scores').hidden)clearInterval(listTimer);else if(!document.hidden)send('rooms')},2000)
}
$('timer').onclick=$('room').onclick=()=>panel($('scores').hidden)
$('scoreboard').onclick=e=>e.target.closest('em')?editName():panel($('scores').hidden)
$('editName').onclick=editName
// Each player asks for a shot clock. Only they see their choice. The lounge
// plays to the shortest one.
$('clock').value=[45,60,90,120,180,240,300].includes(+localStorage.cueClock)?localStorage.cueClock:'45'
$('clock').onchange=e=>{localStorage.cueClock=e.target.value;send('clock',{seconds:+e.target.value});e.target.blur()}
function messages(rows){
 $('log').replaceChildren()
 for(const m of rows){
  const row=document.createElement('div')
  if(m.name){const b=document.createElement('strong');b.textContent=m.name+'  ';row.append(b)}
  else row.className='system'
  row.append(document.createTextNode(m.text));$('log').append(row)
 }
 $('log').scrollTop=99999
 const m=rows.at(-1)
 if(m&&chatLength){
  if(m.name&&$('history').hidden){
   $('latest').replaceChildren($('log').lastChild.cloneNode(true));show('latest',true);clearTimeout(chatTimeout)
   chatTimeout=setTimeout(()=>show('latest',false),4800)
  }else if(!m.name&&!m.text.includes('joined')&&!m.text.includes('Match started'))note(m.text)
 }
 chatLength=rows.length
}
function chat(open){
 if(open)resetControls()
 $('chat').classList.toggle('open',open);show('history',open);show('latest',false)
 if(open){$('msg').focus();$('log').scrollTop=99999}else $('msg').blur()
}
$('chatbar').onclick=()=>chat(true)
$('msg').onfocus=()=>chat(true)
$('closeChat').onclick=()=>chat(false)
$('chatbar').onsubmit=e=>{e.preventDefault();if($('msg').value.trim())send('chat',{text:$('msg').value});$('msg').value='';chat(false)}
let muted=true,ctx,source=-1,tab=4,started=false
const audio=new Audio()
audio.preload='none';audio.volume=Number(localStorage.cueVolume??.35);$('volume').value=audio.volume*100
function tone(hz,duration,gain){
 if(!ctx||muted)return
 const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime
 o.type='triangle';o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(hz*.48,t+duration)
 g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
 o.connect(g);g.connect(ctx.destination);o.start();o.stop(t+duration)
}
function sound(play){
 started=true;muted=!play
 if(!ctx)ctx=new AudioContext()
 ctx.resume()
 if(play)playSong();else audio.pause()
 icon($('mute').firstChild,play?'volume-2':'volume-x')
 document.body.classList.toggle('playing',play)
}
function playSong(){
 if(muted||!state)return
 const start=state.since
 const seek=()=>{if(state?.since===start)audio.currentTime=Math.max(0,(serverTime()-start)/1000)%60}
 if(audio.readyState)seek();else audio.onloadedmetadata=seek
 audio.play().catch(e=>{if(e.name!=='AbortError')note('Audio unavailable')})
}
function changeSong(){
 const song=songs[state.song]
 $('song').textContent=song.title;$('genre').textContent=song.genre+'  •  Jukebox'
 if(source!==song.id){source=song.id;audio.src='https://gilded-cue-club.vercel.app/music/'+source+'.mp3'}
 playSong()
 if($('modal').open)tracks()
}
window.addEventListener('pointerdown',e=>{if(!started&&!e.target.closest('#mute'))sound(true)},true)
$('mute').onclick=()=>sound(muted)
$('volume').oninput=e=>{audio.volume=e.target.value/100;localStorage.cueVolume=audio.volume;if(muted)sound(true)}
function tracks(){
 $('tracks').replaceChildren()
 Array.from($('genres').children).forEach((el,i)=>el.classList.toggle('selected',tab===i))
 for(const song of songs.filter(s=>s.genre===genres[tab])){
  const b=document.createElement('button'),n=document.createElement('span'),i=document.createElement('i')
  const active=source===song.id
  n.textContent=String(song.id%10+1).padStart(2,'0');i.dataset.i='';icon(i,active?'audio-lines':'play')
  b.append(n,document.createTextNode(song.title),i);b.classList.toggle('selected',active)
  b.onclick=()=>{send('song',{id:song.id});if(muted)sound(true)}
  $('tracks').append(b)
 }
}
genres.forEach((genre,i)=>{
 const b=document.createElement('button');b.textContent=genre;b.onclick=()=>{tab=i;tracks()};$('genres').append(b)
})
function modal(music){
 resetControls()
 chat(false);panel(false);show('jukebox',music);show('options',!music)
 if(music){tab=Math.max(0,Math.floor(source/10));tracks()}else{$('name').value=me()?.name||'';clearNameError()}
 $('modal').showModal()
}
$('music').onclick=()=>modal(true);$('settings').onclick=()=>modal(false)
$('close').onclick=()=>$('modal').close()
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()}
const nameHint=$('nameHint').textContent
function clearNameError(){
 $('name').removeAttribute('aria-invalid');$('nameHint').textContent=nameHint
}
function editName(){
 modal(false);$('name').focus();$('name').select()
}
function nameError(reason){
 if(!$('modal').open||$('options').hidden){note(reason);return}
 $('nameHint').textContent=reason;$('name').setAttribute('aria-invalid','true');$('name').focus()
}
$('name').oninput=clearNameError
$('profile').onsubmit=e=>{
 e.preventDefault()
 const name=$('name').value.trim()
 if(!name)return nameError('Enter a display name.')
 if(!me()||ws.readyState!==1)return nameError('Reconnect to the lounge and try again.')
 send('name',{name})
 $('nameHint').textContent='Saving…'
}
function centerAim(){
 if(!state.balls[0])return
 let [x,z]=state.balls[0]
 let best=Infinity
 state.balls.forEach((p,i)=>{
  if(!p||!i)return
  const v=i<=6?i+1:1
  if(state.on===8?v===1:v!==state.on)return
  const dist=Math.hypot(p[0]-x,p[1]-z)+(state.on===1?Math.abs(p[0]-.12)*3:0)
  if(dist<best){best=dist;view.angle=Math.atan2(p[0]-x,z-p[1])}
 })
}
function exit(){
 sessionStorage.removeItem('gildedTable')
 if(lastAim){send('aim',{off:true});lastAim=''}
 spinPanel(false);setSpin(0,0)
 view.table=false;auto=locked=false;document.body.classList.remove('shooting');show('shot',false)
 if(state)hud()
}
function hud(){
 const solo=state.players.length===1,turn=state.players.find(p=>p.id===state.turn)
 const aiming=mine()&&!state.rolling&&!state.over&&!state.waiting
 show('timer',!!state.until||state.rolling||view.table||!solo)
 $('whose').textContent=state.over||(mine()?'Your turn':turn.name+' to play')
 $('target').textContent=state.over?'Next frame':state.rolling?'Balls rolling':(state.on===8?'Any colour':names[state.on])+'  •  Break '+state.run
 $('approach').querySelector('strong').textContent=auto?'Walking…':aiming?'Walk to table':'Watch table'
 $('status').textContent=solo?invite?'Practice while your guest joins':'Practice while we find players':aiming?'Your turn  •  Get to the table':state.rolling?'Shot in progress':turn.name+' at the table'
 $('aimtip').textContent=aiming?'Click to aim  ·  ← → fine-tune  ·  Scroll for power  ·  WASD spin':state.rolling?'Shot in progress':'Spectating'
 if(state.waiting&&!state.rolling){
  const away=state.players.find(p=>state.waiting.ids.includes(p.id))
  $('whose').textContent='Frame paused'
  $('target').textContent='Reconnecting'
  $('status').textContent=$('aimtip').textContent='Waiting for '+away.name+' to reconnect'
 }
 $('fire').disabled=!aiming||locked
 $('power').disabled=!aiming||locked
 $('spinButton').disabled=!aiming||locked
 if(!aiming||locked)spinPanel(false)
}
function table(){
 resetControls()
 if(!me())return
 sessionStorage.gildedTable=id
 auto=false;view.table=true;show('shot',true);document.body.classList.add('shooting');panel(false)
 centerAim();hud()
 if(mine()&&!state.rolling)send('ready')
}
function approach(){
 if(!me())return
 if(view.table){exit();return}
 chat(false)
 if(nearTable(me()))table()
 else{auto=!auto;hud()}
}
$('approach').onclick=approach;$('back').onclick=exit
function shoot(){
 if(locked||!view.table||!mine()||state.waiting||state.rolling||state.over||!state.until)return
 locked=true;send('shoot',{angle:view.angle,power:view.power,english:view.english,follow:view.follow});hud()
 setTimeout(()=>{if(state&&!state.rolling){locked=false;hud()}},500)
}
$('fire').onclick=shoot
function spinPanel(open){
 show('spinPanel',open)
 $('spinButton').setAttribute('aria-expanded',String(open))
}
function setSpin(x,y){
 const l=Math.max(1,Math.hypot(x,y))
 x/=l;y/=l
 if(Math.hypot(x,y)<.08)x=y=0
 if(x===view.english&&y===view.follow)return
 view.english=x;view.follow=y
 const root=$('spinControl')
 root.style.setProperty('--sx',50+x*41+'%')
 root.style.setProperty('--sy',50-y*41+'%')
 const words=[Math.abs(y)>.08?(y>0?'Follow':'Draw'):'',Math.abs(x)>.08?(x<0?'Left':'Right'):''].filter(Boolean)
 $('spinLabel').textContent=words.join(' ')||'Spin'
 $('spinButton').title=words.join(' ')||'Cue spin (W A S D)'
}
$('spinButton').onclick=()=>spinPanel($('spinPanel').hidden)
$('spinReset').onclick=()=>setSpin(0,0)
const spinPad=$('spinPad')
function tipAt(e){
 const r=spinPad.getBoundingClientRect()
 setSpin((e.clientX-r.x-r.width/2)/(.41*r.width),(r.y+r.height/2-e.clientY)/(.41*r.height))
}
spinPad.onpointerdown=e=>{
 if(e.button!==0)return
 e.preventDefault();spinPad.setPointerCapture(e.pointerId);tipAt(e)
}
spinPad.onpointermove=e=>{if(spinPad.hasPointerCapture(e.pointerId))tipAt(e)}
spinPad.onpointerup=e=>{if(spinPad.hasPointerCapture(e.pointerId))tipAt(e)}
document.addEventListener('pointerdown',e=>{if(!$('spinControl').contains(e.target))spinPanel(false)},true)
const power=$('power')
power.oninput=()=>{view.power=power.valueAsNumber/100;$('pct').textContent=power.value+'%'}
let wheelRemainder=0,lastWheel=0
window.addEventListener('wheel',e=>{
 if(!view.table||power.disabled||!state||e.ctrlKey||e.metaKey||e.altKey)return
 if($('modal').open||!$('history').hidden||!$('scores').hidden||e.target.closest('#spinPanel'))return
 const unit=e.deltaMode===1?3:e.deltaMode===2?1:100
 const delta=e.deltaY||(e.shiftKey?e.deltaX:0)
 if(!delta)return
 e.preventDefault()
 // Accumulate small trackpad movements without carrying them across gestures.
 if(e.timeStamp-lastWheel>250||wheelRemainder*delta>0)wheelRemainder=0
 lastWheel=e.timeStamp
 wheelRemainder-=delta/unit*(e.shiftKey?1:5)
 const steps=Math.trunc(wheelRemainder)
 if(!steps)return
 wheelRemainder-=steps
 power.value=power.valueAsNumber+steps
 power.dispatchEvent(new Event('input',{bubbles:true}))
},{passive:false})
const keys=new Set(),walkKeys=['KeyW','KeyA','KeyS','KeyD']
let joy=[0,0],drag=null,tapTarget=null,stickId=null,tip=0
function barTip(){
 const tips=['The shot clock starts before the walk.','Pick your own shot clock under the lounge name. The shortest pick wins.','A little less power keeps the white close.','Try the jukebox. I like Midnight Velvet.','Hold Shift with the arrow keys to fine-tune your aim.']
 note('Bartender  ·  '+tips[tip++%tips.length])
}
function stopWalking(){
 if(!me())return
 const current=[0,0,view.yaw,false].join()
 if(last!==current)send('move',{x:0,z:0,yaw:view.yaw})
 last=current;moveTime=0
}
function finishDrag(){drag=null;tapTarget=null}
function releaseStick(){
 stickId=null;joy=[0,0];$('stick').firstChild.style.transform=''
 if(!walkKeys.some(k=>keys.has(k))&&!auto)stopWalking()
}
function resetControls(){
 keys.clear();finishDrag()
 if(auto){auto=false;if(me())hud()}
 releaseStick()
}
function releaseKey(e){
 if(keys.delete(e.code)&&walkKeys.includes(e.code)&&!auto&&!joy[0]&&!joy[1]&&!walkKeys.some(k=>keys.has(k)))stopWalking()
}
// Capture releases before focused controls can swallow them. Send the stop
// immediately, including when rendering is paused in the background.
window.addEventListener('keyup',releaseKey,true)
window.addEventListener('blur',resetControls)
window.addEventListener('pagehide',resetControls)
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetControls()})
document.addEventListener('pointerlockchange',resetControls)
window.addEventListener('contextmenu',resetControls,true)
document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea,[contenteditable]'))resetControls()})
window.addEventListener('keydown',e=>{
 if($('modal').open)return
 if(!started)sound(true)
 if(e.key==='Escape'&&!$('spinPanel').hidden){spinPanel(false);return}
 if(e.key==='Escape'&&!$('scores').hidden){panel(false);return}
 if(e.key==='Escape'){chat(false);exit();return}
 if(e.target===$('msg')||e.target===$('clock'))return
 if(e.key==='Enter'){e.preventDefault();chat(true);return}
 if(view.table&&mine()&&!state.rolling){
  if(e.code==='KeyC'){setSpin(0,0);return}
  if(walkKeys.includes(e.code)){
   if(e.repeat)return
   const amount=e.shiftKey?.1:.25
   setSpin(view.english+amount*((e.code==='KeyD')-(e.code==='KeyA')),view.follow+amount*((e.code==='KeyW')-(e.code==='KeyS')))
   return
  }
 }
 if(e.repeat)return
 keys.add(e.code)
 if(e.code==='KeyE')approach()
 if(e.code==='KeyJ')modal(true)
 if(e.code==='Space'){e.preventDefault();shoot()}
 if(view.table&&e.code.startsWith('Arrow'))e.preventDefault()
})

const canvas=$('world')
canvas.onpointerdown=e=>{
 if(e.button!==0||drag)return
 e.preventDefault()
 panel(false);chat(false)
 drag={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId)
 if(!view.table){
  const action=hitsJukebox(e.clientX,e.clientY)?()=>modal(true):hitsBartender(e.clientX,e.clientY)?barTip:null
  if(action)tapTarget={...drag,action}
 }
 if(view.table)view.angle=angleAt(e.clientX,e.clientY)
}
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 if(!(e.buttons&1)){finishDrag();return}
 if(view.table){
  if(drag)view.angle=angleAt(e.clientX,e.clientY)
 }else if(drag){
  view.yaw+=(e.clientX-drag.x)*.005;view.pitch=Math.max(-1.35,Math.min(.57,view.pitch-(e.clientY-drag.y)*.004))
  drag={x:e.clientX,y:e.clientY,id:e.pointerId}
 }
}
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return
 const tap=tapTarget;finishDrag()
 if(tap&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<6)tap.action()
}
canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)finishDrag()}
canvas.onpointercancel=resetControls
$('stick').onpointerdown=e=>{
 if(stickId!==null)return
 stickId=e.pointerId;$('stick').setPointerCapture(stickId);stick(e)
}
function stick(e){
 const r=$('stick').getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2,l=Math.max(32,Math.hypot(x,y))
 joy=[x/l,y/l];$('stick').firstChild.style.transform='translate('+32*joy[0]+'px,'+32*joy[1]+'px)'
}
$('stick').onpointermove=e=>{if(e.pointerId===stickId&&e.buttons)stick(e)}
for(const event of ['pointerup','pointercancel','lostpointercapture']){
 $('stick').addEventListener(event,e=>{if(e.pointerId===stickId)releaseStick()})
}
const down=k=>Number(keys.has(k))
let last='',before=performance.now()
function loop(now){
 const dt=Math.min(.12,(now-before)/1000);before=now
 if(me()){
  let x=0,z=0
  if(!$('modal').open&&$('history').hidden){
   if(view.table)view.angle+=(down('ArrowRight')-down('ArrowLeft'))*dt*(down('ShiftLeft')?.028:.16)
   else{
    const side=down('KeyD')-down('KeyA')+joy[0],fwd=down('KeyW')-down('KeyS')-joy[1]
    view.yaw+=(down('ArrowRight')-down('ArrowLeft'))*dt*1.9
    x=Math.sin(view.yaw)*fwd+Math.cos(view.yaw)*side;z=-Math.cos(view.yaw)*fwd+Math.sin(view.yaw)*side
    if(auto){
     if(side||fwd){auto=false;hud()}
     else if(nearTable(me()))table()
     else{
      const p=me();x=-Math.sign(p.x)*Math.max(.001,Math.abs(p.x)-TABLE[0]+.03);z=-Math.sign(p.z)*Math.max(.001,Math.abs(p.z)-TABLE[1]+.03)
      const l=Math.hypot(x,z);x/=l;z/=l;view.yaw=Math.atan2(-p.x,p.z);view.pitch=-.32
     }
    }
   }
  }
  const r3=n=>Math.round(n*1000)/1000
  const rx=r3(x),rz=r3(z),ry=r3(view.yaw)
  const current=[rx,rz,ry,auto].join()
  if((current!==last&&now-moveTime>35)||((rx||rz)&&now-moveTime>120)){
   send('move',{x:rx,z:rz,yaw:ry,auto});last=current;moveTime=now
  }
  // While lining up a shot, tell the lounge where the cue points.
  if(view.table&&mine()&&!state.rolling&&!state.over&&!state.waiting&&state.until){
   const ra=r3(view.angle),re=Math.round(view.english*100)/100,rf=Math.round(view.follow*100)/100
   const aim=[ra,view.power,re,rf].join()
   if((aim!==lastAim&&now-aimTime>70)||now-aimTime>1500){
    send('aim',{angle:ra,power:view.power,english:re,follow:rf});lastAim=aim;aimTime=now
   }
  }else if(lastAim&&!state.rolling){send('aim',{off:true});lastAim=''}
  const left=Math.max(0,Math.ceil(((state.waiting?.until??state.until)-serverTime())/1000))
  $('seconds').textContent=state.rolling?'•••':left>99?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):left
  $('seconds').classList.toggle('long',left>99&&!state.rolling)
  $('seconds').style.borderColor=left<=5&&!state.rolling?'#ff6749':''
 }
 if(state)draw(playback.sample(dt),id,view,dt)
 requestAnimationFrame(loop)
}
connect();requestAnimationFrame(loop)
