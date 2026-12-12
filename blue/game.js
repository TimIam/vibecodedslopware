const art={"park":"park.png","batter":"batter.png","catcher":"catcher.png","mitt":"mitt.png","swing":"swing.png","follow":"follow.png","players":"players.png"}
// The count is private to the umpire grader. Only the inning, bases, outs and runs go on the board.
const teams=['BOS','CHI']
function freshGame(){
 return {balls:0,strikes:0,outs:0,bases:[false,false,false],inning:1,side:0,
  runs:[0,0],lines:[[0],[]],hits:[0,0],total:0,correct:0,missedCounts:0,over:false}
}
function ruling(s,p){
 if(p.foul)return 'foul'
 if(p.hit)return p.caught?'catch':'single'
 if(p.miss||p.answer)return s.strikes===2?'strikeout':'strike'
 return s.balls===3?'walk':'ball'
}
function advanceBases(s,walk,sendRunner=false){
 const b=s.bases
 if(b[2]&&(!walk||b[0]&&b[1])){
  s.runs[s.side]++
  s.lines[s.side][s.inning-1]++
 }
 // A runner on second may score on a single. Stop at the winning run.
 if(!walk&&b[1]&&sendRunner&&!(s.inning>=9&&s.side===1&&s.runs[1]>s.runs[0])){
  s.runs[s.side]++;s.lines[s.side][s.inning-1]++;b[1]=false
 }
 if(!walk||b[0]&&b[1])b[2]=b[1]
 if(!walk||b[0])b[1]=b[0]
 b[0]=true
}
function scorePlay(s,p,choice){
 const truth=ruling(s,p)
 const correct=choice===truth
 const countMiss=!correct&&[['strike','strikeout'],['ball','walk']].some(pair=>pair.includes(choice)&&pair.includes(truth))
 s.total++
 if(correct)s.correct++
 if(countMiss)s.missedCounts++
 const before=s.runs[s.side]
 switch(truth){
  case 'ball':s.balls++;break
  case 'strike':s.strikes++;break
  case 'foul':s.strikes=Math.min(2,s.strikes+1);break
  case 'walk':advanceBases(s,true);break
  case 'single':s.hits[s.side]++;advanceBases(s,false,p.sendRunner);break
  case 'strikeout':case 'catch':s.outs++;break
 }
 const scored=s.runs[s.side]-before
 if(!['ball','strike','foul'].includes(truth))s.balls=s.strikes=0
 const change=s.outs===3
 const walkoff=s.inning>=9&&s.side===1&&s.runs[1]>s.runs[0]
 s.over=walkoff||change&&s.inning>=9&&(s.side===0?s.runs[1]>s.runs[0]:s.runs[0]!==s.runs[1])
 if(change&&!s.over){
  if(s.side===1)s.inning++
  s.side=1-s.side
  s.lines[s.side].push(0)
  s.outs=0
  s.bases=[false,s.inning>9,false]
 }
 return {truth,correct,countMiss,scored,change,walkoff}
}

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
let state,play,phase='ready',paused=false,hud=true,tempo=1,fps=false,review=false,clock=0,gameTime=0,prev=0,ready=true
let pendingCall,interval,replayFrom,feedback,fieldView=false,auto=true,delay=0,autoHeld=false
const speedModes=['Training','Game speed','Fast']
const saveKey='blue.game.v2'
const labels={ball:'Ball',strike:'Strike',strikeout:'Strikeout',walk:'Walk',catch:'Catch · Out',single:'No catch',foul:'Foul'}
const half=()=> (state.side?'Bottom ':'Top ')+state.inning
function saveGame(){
 try{
  if(state.over||!state.total)localStorage.removeItem(saveKey)
  else localStorage.setItem(saveKey,JSON.stringify(state))
 }catch{}
}
function newGame(resume=false){
 state=freshGame()
 if(resume)try{
  const saved=JSON.parse(localStorage.getItem(saveKey))
  if(saved?.total>0&&saved.lines?.length===2&&!saved.over)state=saved
 }catch{}
 else saveGame()
 phase='ready';play=null;review=false;fieldView=false;clock=0;feedback=null;scoreboard();display()
}
function generate(){
 const roll=Math.random()
 const hit=roll<.245,foul=roll>=.245&&roll<.405,miss=roll>=.405&&roll<.535
 const [pitch,min,max,bx,by]=pick(types)
 const mph=Math.round(random(min,max))
 let x,y
 if(hit||foul){x=random(718,887);y=random(466,548)}
 else{
  const strike=Math.random()<(miss?.44:.42)
  do{x=random(566,1034);y=random(264,747)}while(classify(x,y)!==strike)
 }
 const field=pick([1,2]),dir=pick([-1,1]),caught=Math.random()<.655
 return {x,y,pitch,mph,bx,by,hit,foul,miss,field,dir,caught,sendRunner:Math.random()<(state.outs===2?.88:.63),high:Math.random()<.43,
  answer:classify(x,y),flight:16.7/(mph*.44704*.95)}
}
function scoreboard(){
 $('inning').textContent=state.inning
 $('inning').classList.toggle('bottom',!!state.side)
 $('inning').setAttribute('aria-label',half())
 $('batting').textContent=state.over?'FINAL':teams[state.side]
 $('runs').textContent=state.runs[0];$('homeRuns').textContent=state.runs[1]
 $('pct').textContent=state.total?Math.round(100*state.correct/state.total)+'%':'—'
 for(const [i,b] of Array.from($('bases').children).entries())b.classList.toggle('lit',state.bases[i])
 for(const [i,b] of Array.from($('outs').children).entries())b.classList.toggle('lit',i<state.outs)
 $('accuracy').title=state.correct+' correct in '+state.total+' calls'
}
function call(choice){
 if(paused)return
 // Accept quick keyboard calls during the last frames of the catch or follow-through.
 if(phase==='pitch'&&!review){
  const elapsed=clock-64/60-play.flight
  if(elapsed>=(play.hit?1.5:play.foul?.47:0)&&!pendingCall)pendingCall=choice
  return
 }
 if(phase!=='call')return
 if(choice==='left')choice=play.hit||play.foul?'single':'ball'
 if(choice==='right')choice=play.hit||play.foul?'catch':'strike'
 const result=scorePlay(state,play,choice)
 const {correct,truth,change,countMiss,scored,walkoff}=result
 let note=play.foul?(play.high?'Into the seats':'Outside the line'):play.hit?(play.caught?'Gloved in the air':'Bounced first'):play.miss?'Swing and miss':locationNote(play)
 if(truth==='walk')note='Ball four'
 if(walkoff)note='Walk-off'
 else if(scored)note+=scored===2?' · Two runs score':' · Run scores'
 if(change)note=state.over?'Final out':'Side retired · '+half()
 feedback={...result,title:correct?'Correct':countMiss?'Lost count':'Missed call',detail:labels[truth]+' · '+note}
 if(correct){fx(610,.15,.19);fx(920,.12,.24,false,.083)}else fx(230,.22,.32,false,0,105)
 if(change||state.over){fx(460,.14,.35,false,.35);fx(690,.14,.5,false,.55)}
 interval=delay=state.over?1.7:change?2.1:correct?.78:1.38
 autoHeld=false;phase='result';scoreboard();saveGame();display()
}
function locationNote(p){
 let dx=p.x-800,dy=p.y-510
 if(!p.answer)return Math.abs(dx)-132>Math.abs(dy)-167?(dx<0?'Inside':'Outside'):(dy<0?'High':'Low')
 return Math.abs(dx)>130||Math.abs(dy)>165?'Clipped the edge':Math.abs(dx)<55&&Math.abs(dy)<70?'Down the middle':'In the zone'
}
function display(){
 const live=phase==='pitch',waiting=phase==='call',done=phase==='result'
 const contact=play?.hit||play?.foul
 $('next').classList.toggle('running',done&&auto&&!autoHeld)
 $('next').style.setProperty('--progress','1')
 hide('next',live||waiting)
 $('action').textContent=done?(state.over?'Final score':feedback.change?half():'Next pitch'):state.total?'Resume game':'Start game'
 hide('tip',phase!=='ready')
 hide('left',!waiting);hide('rightCall',!waiting);hide('foul',!waiting)
 hide('walk',!waiting||contact);hide('strikeout',!waiting||contact)
 $('center').classList.toggle('calling',waiting)
 $('hud').classList.toggle('calling',waiting)
 if(waiting){
  $('left').innerHTML='<kbd>A</kbd>'+(contact?'No catch':'Ball')
  $('rightCall').innerHTML='<kbd>D</kbd>'+(contact?'Catch · Out':'Strike')
 }
 hide('feedback',!done)
 if(done){
  $('result').textContent=feedback.title;$('result').style.color=feedback.correct?'#64f5ac':'#ff927d'
  $('detail').textContent=feedback.detail
 }
 hide('status',!live&&!waiting)
 $('status').textContent=waiting?'Your call':review?'Slow replay':fieldView?'In play':'Live pitch'
 hide('metric',!done&&!waiting)
 if(done||waiting)$('metric').innerHTML=play.pitch+' <strong>'+play.mph+' MPH</strong>'
 hide('replay',!done&&!waiting)
 $('toggle').innerHTML=icon('zone')+'<span class="label">Hide HUD</span><kbd>Z</kbd>'
 $('zone').style.opacity=hud&&!fieldView?1:0
}
function start(replay=false){
 if(paused||!ready||phase==='pitch')return
 if(replay&&!['call','result'].includes(phase))return
 if(!replay&&phase==='call')return
 startAudio()
 if(!replay&&state.over){summary();return}
 if(!replay)play=generate()
 else if(phase==='result')autoHeld=true
 pendingCall=null;review=replay;replayFrom=phase;fieldView=false
 clock=review?.78:0;phase='pitch';display()
 fx(400,.07,.08)
}
function setSound(){muted=!muted;startAudio();soundUI()}
function fullscreen(){
 if(document.fullscreenElement)document.exitFullscreen()
 else document.documentElement.requestFullscreen?.().catch(()=>{})
}
function toggleHUD(){
 hud=!hud
 document.body.classList.toggle('clean',!hud)
 hide('hud',!hud);hide('zone',!hud)
 display()
 if(!paused)animate(0)
}
function lineScore(){
 let rows=[['INN',...Array.from({length:state.inning},(_,i)=>i+1),'R','H']]
 for(let i=0;i<2;i++){
  const row=state.lines[i].slice()
  if(row.length<state.inning)row.push(state.over?'×':'–')
  rows.push([teams[i],...row,state.runs[i],state.hits[i]])
 }
 return '<div class="lines"><table>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</table></div>'
}
function pause(){
 if(!ready||$('modal').dataset.end==='yes')return
 paused=!paused;hide('modal',!paused);soundUI()
 if(!paused)return
 $('panel').innerHTML='<div class="small gold">Blue &nbsp; / &nbsp; '+half()+'</div><h1>Time out</h1>'+lineScore()+
 '<p>Keep your own count. Use <b>A</b> for ball, <b>D</b> for strike, <b>W</b> for ball four and <b>K</b> for strike three. A swing and miss is a strike. Call <b>F</b> for foul, even with two strikes.</p>'+
 '<p>On a fair hit, use <b>A</b> for a bounce or <b>D</b> for a catch. <b>R</b> replays the pitch. Missed calls are corrected. <b>Z</b> hides everything. Press it again or tap the field to restore the HUD.</p>'+
 '<div class="setting">Pitch speed<button id="tempo">'+speedModes[tempo]+'</button></div><div class="setting">Automatic next pitch<button id="auto">'+(auto?'On':'Off')+'</button></div><div class="setting">Show FPS<button id="meter">'+(fps?'On':'Off')+'</button></div><button id="resume" class="primary">Resume</button><button id="restart">Restart game</button>'
 $('tempo').onclick=()=>{$('tempo').textContent=speedModes[tempo=(tempo+1)%speedModes.length]}
 $('auto').onclick=()=>{auto=!auto;$('auto').textContent=auto?'On':'Off';display()}
 $('meter').onclick=()=>{fps=!fps;hide('fps',!fps);$('meter').textContent=fps?'On':'Off'}
 $('resume').onclick=pause
 $('restart').onclick=()=>{if($('restart').dataset.confirm){pause();newGame()}else{$('restart').dataset.confirm='1';$('restart').textContent='Confirm restart'}}
}
function summary(){
 paused=true;soundUI();$('modal').dataset.end='yes';hide('modal',false)
 const winner=state.runs[0]>state.runs[1]?0:1
 $('panel').innerHTML='<div class="small gold">Final &nbsp; / &nbsp; '+state.inning+' innings</div><h1>'+teams[winner]+' wins '+state.runs[winner]+'–'+state.runs[1-winner]+'</h1>'+lineScore()+'<div class="setting">Call accuracy <b class="gold">'+$('pct').textContent+'</b></div><div class="setting">Correct calls <b>'+state.correct+' / '+state.total+'</b></div><div class="setting">Count mistakes <b>'+state.missedCounts+'</b></div><button id="again" class="primary">Play again</button>'
 $('again').onclick=()=>{paused=false;hide('modal',true);$('modal').dataset.end='';soundUI();newGame()}
}
document.querySelector('.buttons').addEventListener('click',e=>e.target.closest('button')?.blur())
$('toggle').onclick=toggleHUD;$('full').onclick=fullscreen;$('pause').onclick=pause;$('sound').onclick=setSound
$('next').onclick=()=>start();$('replay').onclick=()=>start(true)
for(const id of ['left','rightCall','foul','walk','strikeout'])$(id).onclick=()=>call(id==='rightCall'?'right':id)
document.querySelector('main').addEventListener('click',e=>{if(!hud&&!paused&&!e.target.closest('button,#modal'))toggleHUD()})
addEventListener('keydown',e=>{
 if(e.target.closest?.('.site-topbar')&&['Space','Enter'].includes(e.code))return
 if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.code==='Space'){e.preventDefault();if(paused&&$('modal').dataset.end)$('again').click();else if(paused)pause();else start();return}
 if(e.code==='Escape'||e.code==='KeyP')return pause()
 if(paused)return
 const key={KeyZ:toggleHUD,KeyR:()=>start(true),KeyM:setSound,Enter:fullscreen,KeyF:()=>call('foul'),KeyW:()=>call('walk'),KeyK:()=>call('strikeout'),KeyA:()=>call('left'),KeyD:()=>call('right'),ArrowLeft:()=>call('left'),ArrowRight:()=>call('right')}
 if(key[e.code]){e.preventDefault();key[e.code]()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused&&['pitch','result'].includes(phase))pause();soundUI()})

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
 }else if(hud&&phase==='result'){
 let gx=sx+dir*23,gy=sy-21
 ctx.strokeStyle='#ffdc45';ctx.lineWidth=3;ctx.beginPath();ctx.arc(ox+gx*scale,oy+gy*scale,32,0,Math.PI*2);ctx.stroke()
 }
}
// The chalk lines run from the plate to the two lower corners of the infield.
// A low foul skips on the dirt beyond the chalk. A pop foul carries into the stands.
function foulPlay(t){
 const {dir,x,y,high}=play
 const u=clamp(t/.84),flight=high?u:clamp(u/.68)
 const travel=flight*(1.34-.34*flight)
 const hop=clamp((u-.68)/.32)
 const bx=mix(x,800+dir*(high?890:575),travel)+dir*hop*260
 const by=mix(y,high?335:683,travel)-4*flight*(1-flight)*(high?264:86)-hop*(1-hop)*202-45*hop*(!high)
 const r=mix(radius,high?6:12,travel)
 const pan=smooth(0,.58,t),scale=1+.6*pan,ox=800-(800+dir*292*pan)*scale
 const oy=450-(450+(high?-124:90)*pan)*scale
 $('world').style.transform='translate('+ox+'px,'+oy+'px) scale('+scale+')'
 defense(99)
 if(!high&&hop>0){
  ctx.save();ctx.fillStyle='#dca978';ctx.globalAlpha=.9*(1-hop)
  for(let i=1;i<=19;i++){
   ctx.beginPath();ctx.arc(ox+scale*(800+dir*575)+hop*65*Math.sin(i*5),oy+scale*694-hop*(i%7)*9,2+i%5,0,Math.PI*2);ctx.fill()
  }
  ctx.restore()
 }
 if(u<1&&(!high||Math.abs(bx-800)<800)){
  ctx.save()
  ctx.shadowColor='#28191baa';ctx.shadowBlur=6;ctx.shadowOffsetY=3
  baseball(ox+bx*scale,oy+by*scale,r*scale,t)
  ctx.restore()
 }
}

let cleared=true
function animate(dt){
 if(phase==='result'&&auto&&!autoHeld){
   delay-=dt; if(hud)$('next').style.setProperty('--progress',clamp(delay/interval))
   if(delay<=0){start();return}
 }
 const prevClock=clock
 const release=64/60
 const live=phase==='pitch'
 if(live){
 let factor=review?.38:clock<release?(tempo===2?2.35:1.78):tempo===2?1.25:1
 if(!review&&clock<release&&clock+dt*factor>release)factor=(release-clock)/dt
 if(clock>=release&&clock<release+play.flight+.065){
 let u=clamp((clock-release)/play.flight)
 factor*=tempo&&!review?1:mix(.89,.175,smooth(.5,1,u))
 }
 clock+=dt*factor
 }
 const elapsed=play?clock-release-play.flight:-5
 const hitting=play?.hit||play?.foul
 const swinging=hitting||play?.miss
 const view=hitting?smooth(.025,play.foul?.26:.35,elapsed):0
 const wind=phase==='ready'?0:Math.min(99,clock*60)
 if(live){
 if(prevClock<release&&clock>=release)fx(1200,.18,.27,true)
 if(swinging&&elapsed>=-.09&&prevClock<release+play.flight-.09)fx(2350,.46,.19,true)
 if(elapsed>=0&&prevClock<release+play.flight){
  contact(hitting)
  if(hitting){fieldView=true;display()}
 }
 if(play.foul&&!play.high&&elapsed>=.5712&&prevClock<release+play.flight+.5712)fx(580,.93,.13,true)
 if(play.hit&&elapsed>=1.52&&prevClock<release+play.flight+1.52)contact(false)
 if(elapsed>=(play.hit?1.68:play.foul?.86:play.miss?.24:.145)){
  const restored=review?replayFrom:'call'
  review=false;phase=restored;display()
  if(pendingCall&&restored==='call'){call(pendingCall);pendingCall=null}
 }
 }
 if(!cleared){ctx.clearRect(0,0,1600,900);cleared=true}
 if(fieldView){
 if(play.foul)foulPlay(elapsed);else fieldPlay(elapsed);cleared=false
 }else{
 $('world').style.transform=''
 defense(wind)
  // Hold the actual crossing for two frames at 60 Hz, even when a fast pitch crosses between frames.
 if(clock>=release&&elapsed<(tempo&&!review?.034:.007)){
   drawPitch(clamp((clock-release)/play.flight));cleared=false
 }
 if(hud&&phase==='result'){mark();cleared=false}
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
 const charge=swinging?smooth(-.091,-.027,elapsed):0
 const follow=swinging?smooth(.046,.127,elapsed):0
 $('batter').style.transform='translate('+(-13*brace-160*charge)+'px,'+(3*breathe+12*brace)+'px) rotate('+(breathe*.26-1.45*brace+charge*7)+'deg)'
  $('batter').style.opacity=1-charge
 $('swing').style.opacity=charge*(1-follow)
 $('follow').style.opacity=follow
 if(follow)$('follow').style.transform='translateX('+(-22*(1-follow))+'px)'
 if(charge){
   const targetY=play.miss?(play.y<510?571:436):play.y
   const angle=(targetY-497)*.13-clamp(elapsed*194,-15,29)
   $('swing').style.transform='translateX('+(-90*(1-charge))+'px) rotate('+angle+'deg)'
 }
}
let frameCount=0,sample=0,lastPhase
function loop(now){
 let dt=Math.min(.05,(now-prev)*.001);prev=now
 if(!paused){
   gameTime+=dt
   if(phase==='pitch'||phase==='ready'||(phase==='result'&&auto&&!autoHeld))animate(dt)
   else if(phase==='result'&&lastPhase!=='result')animate(0)
   lastPhase=phase
 }
 if(now-sample>700){if(fps)$('fps').textContent=Math.round(1000*frameCount/(now-sample))+' FPS';frameCount=0;sample=now}
 frameCount++;requestAnimationFrame(loop)
}
ready=false
Promise.all(Object.entries(art).map(([k,src])=>{
 let el=k==='players'?atlas:$(k==='mitt'?'glove':k)
 el.src=src;return el.decode()
})).then(()=>{
 soundUI();newGame(true);ready=true;hide('load',true);requestAnimationFrame(loop)
}).catch(err=>{$('load').textContent='Image load failed';console.error(err)})




