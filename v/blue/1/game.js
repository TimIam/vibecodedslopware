const art={"park":"park.png","batter":"batter.png","catcher":"catcher.png","mitt":"mitt.png","swing":"swing.png","players":"players.png"}
const $=id=>document.getElementById(id)
const icons={
 sound:'<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 4q8 8 0 16"/>',
 mute:'<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6"/>',
 full:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
 pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
 target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
 arrow:'<path d="m6 5 7 7-7 7m9-14 7 7-7 7"/>',
 zone:'<rect x="4" y="2" width="16" height="20" rx="1"/><path stroke-width="1.3" d="M9.3 2v20m5.4-20v20M4 9h16M4 15h16"/>',
 replay:'<path d="M2 4v6h6M3 10a9 9 0 1 1 1 8"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'
}
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[name]+'</svg>'
for(let i of ['pause','full','target','arrow'])$(i).innerHTML=icon(i)
$('replay').innerHTML=icon('replay')+'<span class="label">Replay</span><kbd>R</kbd>'
const hide=(id,h)=>$(id).hidden=!!h
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,t){let u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const random=(a,b)=>mix(a,b,Math.random()),pick=a=>a[Math.floor(Math.random()*a.length)]
let audio,master,noise,ambience,muted=false
function soundUI(){
 $('sound').innerHTML=icon(muted?'mute':'sound')
 $('sound').setAttribute('aria-label',muted?'Turn sound on':'Mute')
 if(master)master.gain.setTargetAtTime(muted||paused||document.hidden?0:.63,audio.currentTime,.04)
}
function startAudio(){
 if(!window.AudioContext)return
 if(audio){if(audio.state==='suspended')audio.resume();return}
 audio=new AudioContext();master=audio.createGain();master.connect(audio.destination)
 noise=audio.createBuffer(2,audio.sampleRate*2,audio.sampleRate)
 for(let c=0;c<2;c++){let a=noise.getChannelData(c);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}
 ambience=audio.createGain();ambience.gain.value=.5;ambience.connect(master)
 for(let f of [240,490,940,1550]){
  const n=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
  n.buffer=noise;n.loop=true;filter.type='bandpass';filter.frequency.value=f;filter.Q.value=f>600?3:1.4;gain.gain.value=.24*310/f
  n.connect(filter).connect(gain).connect(ambience);n.start(0,Math.random()*1.9)
  const lfo=audio.createOscillator(),amount=audio.createGain()
  lfo.frequency.value=random(.21,.72);amount.gain.value=.28*gain.gain.value;lfo.connect(amount).connect(gain.gain);lfo.start()
 }
 soundUI()
}
function fx(hz,vol,dur,burst=false,delay=0,end=hz){
 if(!audio||muted)return
 let t=audio.currentTime+delay,g=audio.createGain(),s
 if(burst){
 s=audio.createBufferSource();s.buffer=noise
 let b=audio.createBiquadFilter();b.type='lowpass';b.frequency.value=hz;s.connect(b).connect(g)
 }else{
 s=audio.createOscillator();s.frequency.value=hz;s.frequency.exponentialRampToValueAtTime(end,t+dur);s.connect(g)
 }
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+dur)
 g.connect(master);s.start(t);s.stop(t+dur)
}
function contact(hit){
 fx(hit?5100:1800,1.5,.16,true);fx(hit?800:160,.65,.14,false,0,hit?440:64)
 fx(hit?2100:620,.48,.27,true,.025);fx(3900,.17,.4,true,.115)
 if(hit)fx(1590,.19,.22,false,.006,1280)
 if(ambience){let t=audio.currentTime;ambience.gain.cancelScheduledValues(t);ambience.gain.setTargetAtTime(hit?2.8:1.05,t,.18);ambience.gain.setTargetAtTime(.5,t+.59,.6)}
}
const pc=$('players').getContext('2d'),ctx=$('flight').getContext('2d'),atlas=new Image()
pc.setTransform(1.5,0,0,1.5,0,-315)
ctx.scale(1.2,1.2)
function resize(){
 const innerHeight=document.querySelector('main').clientHeight
 const ratio=innerWidth/innerHeight
 let zoom=Math.max(innerWidth/1600,innerHeight/900)
 if(ratio>2.28)zoom=innerHeight/702
 if(ratio<1.1)zoom=Math.min(innerHeight/900,innerWidth/775)
 const top=ratio>1.89? -450+(900-innerHeight/zoom)*.16:-450
 $('scene').style.transform='scale('+zoom+') translate(-800px,'+top+'px)'
}
new ResizeObserver(resize).observe(document.querySelector('main'))
resize();addEventListener('resize',resize)
function player(frame,x,y,h,dir=1){
 frame=Math.round(clamp(frame,0,119))
 pc.save();pc.translate(x,y);pc.scale(dir*h/256,h/256)
 pc.fillStyle='#2116296b';pc.beginPath();pc.ellipse(-32,1,61,5,-.07,0,Math.PI*2);pc.fill()
 pc.fillStyle='#170f1b88';pc.beginPath();pc.ellipse(0,-1,28,3,0,0,Math.PI*2);pc.fill()
 pc.drawImage(atlas,(frame%12)*256,Math.floor(frame/12)*256,256,256,-128,-213,256,256)
 pc.restore()
}
const spots=[[158,439,102],[486,429,112],[1114,429,112],[1442,439,102],[310,419,54],[883,415,51],[1290,419,54]]
let lastDraw=''
function defense(frame=0,field=-1,reach=0,dir=1){
 let key=[Math.round(frame),field,Math.round(reach*16),dir].join('.')
 if(lastDraw===key)return
 lastDraw=key
 pc.clearRect(0,210,1600,340)
 for(let i of [4,5,6,0,1,2,3])player(100+(field===i?reach*16:0),...spots[i],field===i?dir:1)
 player(frame,800,438,219)
}
// The plane over the front edge of the plate uses 264 display units per 17 inches.
const radius=22.5
function classify(x,y){
 return Math.hypot(Math.max(0,Math.abs(x-800)-132),Math.max(0,Math.abs(y-510)-167))<=radius
}
const types=[['Four-seam',93,100,8,4],['Slider',82,90,100,52],['Curveball',73,82,58,128],['Changeup',79,86,-60,60],['Sinker',89,96,-78,73]]
let state,play,phase='ready',paused=false,zone=true,tempo=0,fps=false,review=false,clock=0,gameTime=0,prev=0,ready=true
let speedModes=['Training','Game speed'],replayFrom,feedback,fieldView=false
function newGame(){
 state={balls:0,strikes:0,outs:0,runs:0,bases:[false,false,false],correct:0,total:0,contactAt:3}
 phase='ready';play=null;review=false;fieldView=false;clock=0;feedback=null;scoreboard();display()
}
function generate(){
 let hit=state.total+1===state.contactAt
 let [pitch,min,max,bx,by]=state.total===0?types[0]:pick(types)
 let mph=Math.round(random(min,max)),x,y
 if(hit){x=random(725,878);y=random(477,538)}
 else if(state.total===0){x=random(737,868);y=random(462,604)}
 else{
 let strike=Math.random()<.56
 do{x=random(566,1034);y=random(264,747)}while(classify(x,y)!==strike)
 }
 let field=pick([1,2]),dir=Math.random()<.5?1:-1,caught=Math.random()<.64
 return {x,y,pitch,mph,bx,by,hit,field,dir,caught,answer:hit?caught:classify(x,y),flight:16.7/(mph*.44704*.95)}
}
function scoreboard(){
 $('count').textContent=state.balls+'-'+state.strikes
 $('runs').textContent=state.runs
 $('pct').textContent=state.total?Math.round(100*state.correct/state.total)+'%':'—'
 for(const [i,b] of Array.from($('bases').children).entries())b.classList.toggle('lit',state.bases[i])
 for(const [i,b] of Array.from($('outs').children).entries())b.classList.toggle('lit',i<state.outs)
 $('accuracy').title=state.correct+' correct in '+state.total+' calls'
}
function advance(walk){
 let b=state.bases
 if(b[2]&&(!walk||(b[1]&&b[0])))state.runs++
 if(!walk||(b[0]&&b[1]))b[2]=b[1]
 if(!walk||b[0])b[1]=b[0]
 b[0]=true
}
function call(yes){
 if(phase!=='call'||paused)return
 let correct=play.answer===yes,truth=play.hit?(play.caught?'Catch':'No catch'):(play.answer?'Strike':'Ball'),event=''
 state.total++;if(correct)state.correct++
 if(play.hit){
  state.contactAt=state.total+pick([3,4,4,5,6,7])
  if(play.caught){state.outs++;event='Batter out'}else{advance(false);event='Base hit'}
 }else if(play.answer){
  if(++state.strikes===3){state.outs++;event='Strikeout'}
 }else if(++state.balls===4){advance(true);event='Walk'}
 if(event)state.balls=state.strikes=0
 let note=play.hit?(play.caught?'Gloved in the air':'Bounced first'):locationNote(play)
 feedback={correct,title:correct?'Correct':'Missed call',detail:truth+' · '+(event||note)+(play.hit?' · '+note:'')}
 if(correct){fx(610,.15,.19);fx(920,.12,.24,false,.083)}else fx(230,.22,.32,false,0,105)
 phase='result';scoreboard();display()
}
function locationNote(p){
 let dx=p.x-800,dy=p.y-510
 if(!p.answer)return Math.abs(dx)-132>Math.abs(dy)-167?(dx<0?'Inside':'Outside'):(dy<0?'High':'Low')
 return Math.abs(dx)>130||Math.abs(dy)>165?'Clipped the edge':Math.abs(dx)<55&&Math.abs(dy)<70?'Down the middle':'In the zone'
}
function display(){
 let pitch=phase==='pitch',waiting=phase==='call',done=phase==='result'
 hide('next',pitch||waiting)
 $('action').textContent=done?(state.outs===3?'View results':'Next pitch'):'Start pitch'
 hide('left',!waiting);hide('rightCall',!waiting)
 if(waiting){
 $('left').innerHTML='<kbd>A</kbd>'+(play.hit?'No catch':'Ball')
 $('rightCall').innerHTML='<kbd>D</kbd>'+(play.hit?'Catch · Out':'Strike')
 }
 hide('feedback',!done)
 if(done){
 $('result').textContent=feedback.title;$('result').style.color=feedback.correct?'#64f5ac':'#ff927d'
 $('detail').textContent=feedback.detail
 }
 hide('status',!pitch&&!waiting)
 $('status').textContent=waiting?'Your call':review?'Slow replay':fieldView?'In play':'Live pitch'
 hide('metric',!done&&!waiting)
 if(done||waiting)$('metric').innerHTML=play.pitch+' <strong>'+play.mph+' MPH</strong>'
 hide('replay',!done&&!waiting);hide('toggle',fieldView)
 $('toggle').innerHTML=icon('zone')+'<span class="label">Zone '+(zone?'on':'off')+'</span><kbd>Z</kbd>'
 $('toggle').setAttribute('aria-pressed',zone)
 $('toggle').style.color=zone?'white':'#bcc7d6'
 $('zone').style.opacity=(!fieldView&&(zone||done))?1:0
}
function start(replay=false){
 if(paused||!ready||phase==='pitch')return
 if(replay&&!['call','result'].includes(phase))return
 if(!replay&&phase==='call')return
 startAudio()
 if(!replay&&state.outs>=3){summary();return}
 if(!replay)play=generate()
 review=replay;replayFrom=phase;fieldView=false
 clock=review?.76:0;phase='pitch';display()
 fx(400,.07,.08)
}
function setSound(){muted=!muted;startAudio();soundUI()}
function fullscreen(){
 if(document.fullscreenElement)document.exitFullscreen()
 else document.documentElement.requestFullscreen?.().catch(()=>{})
}
function toggleZone(){zone=!zone;display()}
function pause(){
 if(!ready||$('modal').dataset.end==='yes')return
 paused=!paused;hide('modal',!paused);soundUI()
 if(!paused)return
 $('panel').innerHTML='<div class="small gold">Blue &nbsp; / &nbsp; Plate umpire</div><h1>Time out</h1><p>Work the top of the first. Call each pitch with <b>A</b> for ball or <b>D</b> for strike. Any part of the ball touching the zone counts.</p><p>On a hit, watch the glove. Call <b>A</b> if it bounced first or <b>D</b> for a catch and an out. Press <b>R</b> to replay. Reviews correct missed calls before play continues.</p><div class="setting">Pitch speed<button id="tempo">'+speedModes[tempo]+'</button></div><div class="setting">Show FPS<button id="meter">'+(fps?'On':'Off')+'</button></div><button id="resume" class="primary">Resume</button><button id="restart">Restart inning</button>'
 $('tempo').onclick=()=>{$('tempo').textContent=speedModes[tempo=1-tempo]}
 $('meter').onclick=()=>{fps=!fps;hide('fps',!fps);$('meter').textContent=fps?'On':'Off'}
 $('resume').onclick=pause;$('restart').onclick=()=>{pause();newGame()}
}
function summary(){
 paused=true;soundUI();$('modal').dataset.end='yes';hide('modal',false)
 $('panel').innerHTML='<div class="small gold">Three outs &nbsp; / &nbsp; Top of the first</div><h1>Inning complete</h1><div class="setting">Call accuracy <b class="gold">'+$('pct').textContent+'</b></div><div class="setting">Correct calls <b>'+state.correct+' / '+state.total+'</b></div><div class="setting">Runs allowed <b>'+state.runs+'</b></div><button id="again" class="primary">Play again</button>'
 $('again').onclick=()=>{paused=false;hide('modal',true);$('modal').dataset.end='';soundUI();newGame()}
}
document.querySelector('.buttons').addEventListener('click',e=>e.target.closest('button')?.blur())
$('toggle').onclick=toggleZone;$('full').onclick=fullscreen;$('pause').onclick=pause;$('sound').onclick=setSound
$('next').onclick=()=>start();$('replay').onclick=()=>start(true)
$('left').onclick=()=>call(false);$('rightCall').onclick=()=>call(true)
addEventListener('keydown',e=>{
 if(e.target.closest?.('.site-topbar')&&e.code==='Space')return
 if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.code==='Space'){e.preventDefault();if(paused&&$('again'))$('again').click();else if(paused)pause();else start();return}
 if(e.code==='Escape'||e.code==='KeyP')return pause()
 if(paused)return
 const key={KeyZ:toggleZone,KeyR:()=>start(true),KeyM:setSound,KeyF:fullscreen,KeyA:()=>call(false),KeyD:()=>call(true),ArrowLeft:()=>call(false),ArrowRight:()=>call(true)}
 key[e.code]?.()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused&&phase==='pitch')pause();soundUI()})




// Project a spinning seam from a sphere, clipping stitches on its far side.
function baseball(x,y,r,t){
 ctx.save();ctx.translate(x,y);ctx.scale(r,r)
 let grad=ctx.createRadialGradient(.45,-.58,.05,.24,-.3,1.3)
 grad.addColorStop(0,'#fff');grad.addColorStop(.55,'#fff8ed');grad.addColorStop(.84,'#cdc8bf');grad.addColorStop(1,'#837d78')
 ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fillStyle=grad;ctx.fill()
 ctx.lineWidth=Math.min(.23,1/r);ctx.strokeStyle='#30151f88';ctx.stroke()
 if(r>6){
 ctx.rotate(t*9);ctx.strokeStyle='#a02c29';ctx.lineWidth=.048
 for(let side of [0,Math.PI]){
 let a=t*29+side
 ctx.beginPath()
 for(let i=-24;i<=24;i++){
 let h=i/24,b=a+.92*h*h,rr=Math.sqrt(1-h*h),w=Math.sin(b)*rr
 if(Math.cos(b)<0){ctx.moveTo(w,h);continue}
 if(i===-24)ctx.moveTo(w,h);else ctx.lineTo(w,h)
 if(i%3===0){ctx.moveTo(w-.068,h-.045);ctx.lineTo(w+.068,h+.045);ctx.moveTo(w,h)}
 }
 ctx.stroke()
 }
 }
 ctx.restore()
}
function pitchBall(u){
 const z=mix(18.26,1.56,u),s=1.56/z
 let a=s*u
 // Horizontal break and gravity act in world space before projection.
 return [mix(769,play.x,a)-play.bx*s*4*u*(1-u),mix(303,play.y,a)-(play.by+185)*s*4*u*(1-u),radius*s+1.85*(1-s)]
}
function drawPitch(u){
 let p=pitchBall(u)
 for(let i=5;i>0;i--){
 let q=pitchBall(Math.max(0,u-i*.005))
 ctx.globalAlpha=.045*(6-i);ctx.beginPath();ctx.fillStyle='white';ctx.arc(...q,0,Math.PI*2);ctx.fill()
 }
 ctx.globalAlpha=1;baseball(...p,clock)
}
function mark(){
 let {x,y,answer}=play
 ctx.save();ctx.translate(x,y)
 ctx.lineWidth=3;ctx.strokeStyle='#06111cbd';ctx.beginPath();ctx.arc(0,0,radius+3,0,Math.PI*2);ctx.stroke()
 ctx.strokeStyle=answer?'#ffdc45':'#ffffff';ctx.fillStyle=answer?'#ffdc4566':'#09152177'
 ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();ctx.stroke()
 ctx.beginPath();ctx.arc(0,0,3,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();ctx.restore()
}
function fieldPlay(t){
 const {field,dir,caught,x,y}=play,[sx,sy,h]=spots[field]
 const endX=sx+dir*35,endY=sy-7
 const u=clamp(t/1.52),zoom=smooth(.04,1.33,t)
 const scale=1+zoom*2.6
 let cx=mix(800,endX-32*dir,zoom),cy=mix(450,404,zoom)-Math.sin(Math.PI*u)*(caught?170:105)
 // Keep all four sides of the plate photograph outside the viewport.
 cx=clamp(cx,800/scale,1600-800/scale);cy=clamp(cy,450/scale,900-450/scale)
 const ox=800-cx*scale,oy=450-cy*scale
 $('world').style.transform='translate('+ox+'px,'+oy+'px) scale('+scale+')'
 let reach=smooth(.71,1.52,t)*(1-.48*smooth(1.65,2.12,t))
 defense(99,field,reach,dir)
 let bx,by,r
 const bounce=.805
 if(caught||u<=bounce){
 let v=caught?u:u/bounce
 let w=1-(1-v)**1.7
 bx=mix(x,caught?endX:endX+(800-endX)*.126,w)
 by=mix(y,caught?endY:sy-4,w)-4*v*(1-v)*(caught?275:216)
 r=mix(radius,4.1,w)
 }else{
 let v=(u-bounce)/(1-bounce)
 bx=mix(endX+(800-endX)*.126,endX,v)
 by=mix(sy-4,endY,v)-4*v*(1-v)*16
 r=4.1
 }
 if(!caught&&u>bounce&&u<1){
 ctx.save();ctx.globalAlpha=1-(u-bounce)/(1-bounce);ctx.fillStyle='#e3b483bd'
 for(let i=0;i<12;i++){
 let s=(u-bounce)*120
 ctx.beginPath();ctx.arc(ox+(endX+(800-endX)*.126)*scale+Math.sin(i*45)*s,oy+sy*scale-s*Math.abs(Math.sin(i*21)),1+i%3,0,Math.PI*2);ctx.fill()
 }
 ctx.restore()
 }
 if(u<1){
 let px=ox+bx*scale,py=oy+by*scale,pr=r*scale
 ctx.save();ctx.shadowColor='#100700a3';ctx.shadowBlur=5;ctx.shadowOffsetY=2;baseball(px,py,pr,t);ctx.restore()
 }else if(phase==='result'){
 let gx=sx+dir*23,gy=sy-21
 ctx.strokeStyle='#ffdc45';ctx.lineWidth=3;ctx.beginPath();ctx.arc(ox+gx*scale,oy+gy*scale,32,0,Math.PI*2);ctx.stroke()
 }
}
let cleared=true
function animate(dt){
 const prevClock=clock
 const release=64/60
 const live=phase==='pitch'
 if(live){
 let factor=review?.36:1
 if(clock>release-.03&&clock<release+play.flight+.065){
 let u=clamp((clock-release)/play.flight)
 factor*=tempo&&!review?1:mix(.89,.175,smooth(.5,1,u))
 }
 clock+=dt*factor
 }
 const elapsed=play?clock-release-play.flight:-5
 const hitting=play?.hit,view=hitting? smooth(.005,.42,elapsed):0
 const wind=phase==='ready'?0:Math.min(99,clock*60)
 if(live){
 if(prevClock<release&&clock>=release)fx(1200,.18,.27,true)
 if(elapsed>=0&&prevClock<release+play.flight){
  contact(hitting)
  if(hitting){fieldView=true;display()}
 }
 if(hitting&&elapsed>1.52&&prevClock<release+play.flight+1.52)contact(false)
 if(elapsed>(hitting?2.16:.36)){phase=review?replayFrom:'call';review=false;display()}
 }
 if(!cleared){ctx.clearRect(0,0,1600,900);cleared=true}
 if(fieldView){
 fieldPlay(elapsed);cleared=false
 }else{
 $('world').style.transform=''
 defense(wind)
  // Hold the actual crossing for two frames at 60 Hz, even when a fast pitch crosses between frames.
 if(clock>=release&&elapsed<(tempo&&!review?.034:.007)){
   drawPitch(clamp((clock-release)/play.flight));cleared=false
 }
 if(phase==='result'){mark();cleared=false}
 }
 const breathe=Math.sin(gameTime*1.93)
 const brace=smooth(.52,1.3,clock)*(1-smooth(.04,.47,elapsed))
 const move=play&&!hitting?smooth(tempo&&!review?-.068:-.023,tempo&&!review?.061:.016,elapsed)*(1-smooth(.105,.34,elapsed)):0
 let jolt=elapsed>0?Math.sin(elapsed*55)*Math.exp(-elapsed*17):0
 let gx=mix(981+breathe*4-28*brace,play?.x||800,move)
 let gy=mix(710-9*breathe+35*brace,(play?.y||510)+36+88*(1-smooth(tempo&&!review?.029:.006,tempo&&!review?.068:.02,elapsed)),move)+jolt*15
 let tilt=-12-5*move
 $('mitt').style.transform='translate('+gx+'px,'+gy+'px) rotate('+tilt+'deg)'

 $('arm').style.transform='rotate('+((Math.atan2(gy+100-980,1260-gx-50)*180/Math.PI+90)*-1-tilt)+'deg)'
 $('catcher').style.transform='translate('+(-32*brace+3*breathe-move*(45+(950-gx)*.35))+'px,'+(6*breathe+40*brace+jolt*7-move*(680-gy)*.16)+'px)'
 $('front').style.transform='translateY('+(view*590)+'px)'
 $('front').style.opacity=1-view
 let charge=hitting?smooth(-.033,-.01,elapsed):0
 $('batter').style.transform='translate('+(-13*brace-160*charge)+'px,'+(3*breathe+12*brace)+'px) rotate('+(breathe*.26-1.45*brace+charge*7)+'deg)'
  $('batter').style.opacity=1-charge
 $('swing').style.opacity=charge
 if(charge){
   const angle=(play.y-497)*.11+clamp(elapsed*105,-12,18)
   $('swing').style.transform='translateX('+(-90*(1-charge))+'px) rotate('+angle+'deg)'
 }
}
let frameCount=0,sample=0
function loop(now){
 let dt=Math.min(.05,(now-prev)*.001);prev=now
 if(!paused){gameTime+=dt;animate(dt)}
 if(now-sample>700){if(fps)$('fps').textContent=Math.round(1000*frameCount/(now-sample))+' FPS';frameCount=0;sample=now}
 frameCount++;requestAnimationFrame(loop)
}
ready=false
Promise.all(Object.entries(art).map(([k,src])=>{
 let el=k==='players'?atlas:$(k==='mitt'?'glove':k)
 el.src=src;return el.decode()
})).then(()=>{
 soundUI();newGame();ready=true;hide('load',true);requestAnimationFrame(loop)
}).catch(err=>{$('load').textContent='Image load failed';console.error(err)})




