const $=id=>document.getElementById(id)
const {create,current,advance,endings,names,cash,pad}=Sim
const key='lsc-save-1'
let state=create(),sound=false,context,lastInput=-Infinity
try{
 const saved=JSON.parse(localStorage.getItem(key))
 if(saved&&saved.deck?.length===30&&saved.day>=1&&saved.day<=30&&Array.isArray(saved.log))state=saved
 sound=localStorage.getItem('lsc-audio')==='true'
}catch{$('save').textContent='Session only'}
const news=[
 'CEO thanks laid-off staff for record profits',
 'Median home price now one rich uncle',
 'City approves luxury condos on site of former affordable housing office',
 'Bank posts record earnings from insufficient funds',
 'Local man abandons dream of owning a dentist appointment',
 'Senate votes to study the possibility of scheduling a vote',
 'Food bank opens express lane for its own employees',
 'New study finds 4 in 5 workers are the fifth worker’s other job',
 'Landlord paints over carbon monoxide alarm',
 'Markets rally on promising new forms of human suffering'
]
$('headlines').innerHTML=[...news,...news].map(t=>'<span>'+t+'</span>').join('')
function play(notes){
 if(!sound)return
 try{
  context??=new AudioContext()
  context.resume()
  notes.forEach((n,i)=>{
   const t=context.currentTime+i*.082, osc=context.createOscillator(),vol=context.createGain()
   osc.type='square';osc.frequency.value=n;vol.gain.setValueAtTime(.025,t)
   vol.gain.exponentialRampToValueAtTime(.0001,t+.14)
   osc.connect(vol);vol.connect(context.destination);osc.start(t);osc.stop(t+.15)
  })
 }catch{}
}
function soundLabel(){
 $('sound').innerHTML='<i>'+icon(sound?'sound':'mute')+'</i>'
 $('sound').title='Turn sound '+(sound?'off':'on')
 $('sound').setAttribute('aria-label',$('sound').title)
}
$('sound').onclick=()=>{
 sound=!sound
 try{localStorage.setItem('lsc-audio',sound)}catch{}
 soundLabel();play([330,494,659])
}
const statColor=k=>'style="--color:var(--'+k+')"'
function renderStats(){
 $('day').textContent='Day '+pad(state.day)
 $('values').innerHTML=Object.keys(names).map(k=>{
  const n=state[k],money=k==='cash'||k==='debt'
  return '<div '+statColor(k)+' class="'+(money?'amount':'meter')+'"><div class="row">'+icon(k)+names[k]+'<strong>'+(money?cash(n):n+'<small>/100</small>')+'</strong></div>'+
  (money?'':'<div class="track"><div style="width:'+n+'%;--size:'+(n?10000/n:100)+'%"></div></div>')+'</div>'
 }).join('')
 const left=7-(state.day-1)%7-1
 $('rentdate').textContent=state.end?'Weekly rent':left?'Rent due in '+left+(left===1?' day':' days'):'Rent due today'
 $('rent').textContent=cash(state.rent)
}
function costs(action){
 return Object.entries(action.changes).map(([k,v])=>{
  const label=(v>0?'+':'−')+(k==='cash'||k==='debt'?cash(v):Math.abs(v))
  return '<span class="cost" '+statColor(k)+' title="'+names[k]+' '+label+'" aria-label="'+names[k]+' '+label+'">'+icon(k)+label+'</span>'
 }).join('')
}
function historyMarkup(full){
 return state.log.map(([day,message])=>{
  const [story,delta,detail,alert]=message.split('|')
  return '<div class="entry"><time>Day '+pad(day)+'</time><div>'+story+
  (delta?'<div class="delta">'+delta.split(' · ').map(n=>'<b '+statColor(n.split(' ')[1])+'>'+n+'</b>').join(' · ')+'</div>':'')+
  (!full&&alert?'<div class="warning">'+alert+'</div>':'')+
  (full&&detail?'<div class="detail">'+detail+'</div>':'')+'</div></div>'
 }).join('')
}
function render(){
 window.cityState=state
 renderStats()
 $('history').innerHTML=historyMarkup(false);$('history').scrollTop=0
 if(state.end){
  const [title,desc]=endings[state.end]
  $('event').innerHTML='<div class="category">'+icon('calendar')+'Day '+pad(state.day)+' · '+(state.day===30&&state.health&&state.morale?'Month complete':'Game over')+'</div><h3>'+title+'</h3><p>'+desc+'</p><p class="summary">Rent paid '+cash(state.paidRent)+' · Interest added '+cash(state.interest)+' · Emergency loans '+state.loans+'</p><button class="primary" id="again">Play again</button>'
  $('again').onclick=reset;return
 }
 const {title,prompt,category,choices,threshold}=current(state)
 const artName=({'Healthcare':'health','Housing':'calendar','Rent day':'calendar','Payday':'cash','Credit':'debt','Banking':'cash','Cost of living':'cash','Family':'morale','Final day':'solidarity'})[category]||'work'
 $('event').innerHTML='<div class="category">'+icon(artName)+category+(threshold?'<small>'+threshold+' solidarity '+(state.solidarity>=threshold?'· Unlocked':'· Needed to win')+'</small>':'<small class="daily">Daily costs −$32</small>')+'</div><h3>'+title+'</h3><p>'+prompt+'</p><div class="actions">'+
 choices.map((a,i)=>'<button class="choice" data-choice="'+i+'"><span class="choiceTitle"><kbd>'+(i+1)+'</kbd>'+a.label+'</span><span class="costs">'+costs(a)+'</span></button>').join('')+'</div>'
}
function choose(index){
 const t=performance.now()
 if(t-lastInput<350||state.end||$('modal').open)return
 lastInput=t
 const old=state.loans
 advance(state,index)
 try{localStorage.setItem(key,JSON.stringify(state))}catch{$('save').textContent='Session only'}
 play(state.end?(state.health&&state.morale?[330,415,494,659]:[294,220,175,110]):state.loans>old?[175,130]:[392,523])
 window.stepWorker()
 render()
 if(matchMedia('(max-width:950px)').matches&&!state.end){
  const latest=$('history').querySelector('.entry>div')
  const result=document.createElement('div');result.className='recent';result.innerHTML=latest.innerHTML
  $('event').append(result)
  if($('event').getBoundingClientRect().top<0)$('values').scrollIntoView({block:'start'})
 }
}
$('event').onclick=e=>{
 const a=e.target.closest('.choice')
 if(a)choose(+a.dataset.choice)
}
document.addEventListener('keydown',e=>{
 if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&['1','2','3'].includes(e.key))choose(+e.key-1)
})
function show(title,body){
 $('modalBody').innerHTML='<h2>'+title+'</h2><div class="explain">'+body+'</div>'
 $('modal').showModal()
 $('modal').scrollTop=0
}
$('help').onclick=()=>show('How to play',`
<p><b>Survive 30 days.</b> Choose one response a day with the buttons or keys 1, 2 and 3. The icons show immediate effects. Health is the heart, morale is the smile, and solidarity is the fist. Lose all your health or morale and the run ends.</p>
<p><b>Every day</b> food and transit cost $32 after your choice. On days 7, 14, 21 and 28 you collect pay (currently ${cash(state.wage)}), pay rent (${cash(state.rent)}) and add 1% interest to your debt, rounded up. If debt then reaches $20,000 or more, collectors take 20% of that paycheck toward your balance.</p>
<p><b>Out of cash?</b> An automatic payday loan covers the gap, adds a $45 fee to your debt and costs 6 morale. Check the full activity log for the daily breakdown.</p>
<p><b>Solidarity</b> opens new choices. Reach 30 by day 7 to fight a rent hike, 45 by day 14 for a union, 60 by day 21 for a housing co-op and 80 by day 30 to call a strike.</p>
<p>Each run shuffles the days between major decisions. Your progress saves on this device when storage is available.</p>`)
$('expand').onclick=()=>show('Activity log',historyMarkup(true))
$('close').onclick=()=>$('modal').close()
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close()}
function reset(){
 $('modal').close();state=create()
 try{localStorage.removeItem(key)}catch{}
 render();play([262,392]);window.scrollTo(0,0)
}
$('restart').onclick=()=>{
 show('Restart game?','<p>This will erase your current run and start a new month.</p><div class="confirm"><button id="cancel">Keep playing</button><button id="reset" class="primary">Restart</button></div>')
 $('reset').onclick=reset;$('cancel').onclick=()=>$('modal').close()
 $('cancel').focus()
}
soundLabel();render()
