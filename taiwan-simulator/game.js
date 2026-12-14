(() => {
  'use strict';
  const T=Taiwan, $=s=>document.querySelector(s), el=id=>document.getElementById(id);
  const key='taiwan-simulator.v1',modal=el('modal'),content=el('content');
  const paths={
    sound:'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 5q6 7 0 14',
    mute:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5M21 10l-5 5',
    guide:'M9 9a3 3 0 1 1 4 3q-1 .4-1 2M12 17h.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
    menu:'M3 5h18M3 12h18M3 19h18',
    up:'M6 15l6-6 6 6',right:'M9 6l6 6-6 6',back:'M15 6l-6 6 6 6',
    close:'M6 6l12 12M6 18L18 6',in:'M5 12h14M12 5v14',out:'M5 12h14',
    fit:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
    check:'M4 13l5 5L20 6',next:'M3 4v16l9-8zM13 4v16l9-8z'
  };
  const icon=(name,size=21)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(name==='next'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(name==='next'?1:2.5)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
  const sign=n=>n>0?'+'+n:String(n).replace('-','−');
  const money=n=>'NT$'+n+'B';
  const signedCash=n=>(n>=0?'+':'−')+money(Math.abs(n));
  const scoreColor=n=>n<0?'neg':n>0?'pos':'';
  const color={econ:'#4ec783',power:'#ffbf2e',water:'#53acf4',guard:'#a08be8',heart:'#ff8279'};
  const scene=i=>{
    const pos=[.32,33.42,66.55,99.68];
    return '<div class="scene" aria-hidden="true" style="--scene:'+pos[i%4]+'% '+pos[Math.floor(i/4)]+'%"></div>';
  };
  const bar=(value,shade)=>'<span class="track"><span class="fill" style="width:'+Math.min(100,value)+'%;--color:'+shade+'"></span></span>';
  const fx=obj=>'<span class="fx">'+Object.entries(obj).filter(([,v])=>v).map(([k,v])=>{
    const str=sign(v)+(k==='cash'?'B':'');
    return '<span class="'+scoreColor(v)+'" title="'+T.labels[k]+' '+str+'" aria-label="'+T.labels[k]+' '+str+'">'+pic(k,17)+str+'</span>';
  }).join('')+'</span>';
  const sub=(label,value)=>'<div class="sub"><span>'+label+'</span>'+value+'</div>';
  const primary=(action,name,extra='')=>'<button class="primary" data-do="'+action+'" '+extra+'>'+name+'</button>';
  const row=(action,name,art,extra='',note='')=>'<button class="row" data-do="'+action+'" '+extra+'>'+pic(art,28)+'<span>'+name+(note?'<small>'+note+'</small>':'')+'</span>'+icon('right',17)+'</button>';
  let state,sound=false,ctx,saved=true;
  try {
    const loaded=JSON.parse(localStorage.getItem(key));
    if(loaded?.version===1 && loaded.deck?.length===16 && loaded.history?.length===loaded.turn &&
      loaded.turn>=0 && loaded.turn<=16 && Array.isArray(loaded.works))state=loaded;
    sound=localStorage.getItem(key+'.audio')==='on';
  }catch{saved=false}
  state=state||T.create();
  function save(){
    try{
      localStorage.setItem(key,JSON.stringify(state));
      localStorage.setItem(key+'.audio',sound?'on':'off');
      saved=true;
    }catch{saved=false}
  }
  function play(notes=[587],len=.085){
    if(!sound||!window.AudioContext)return;
    ctx=ctx||new AudioContext();
    if(ctx.state==='suspended')ctx.resume();
    notes.forEach((hz,i)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+i*len;
      osc.type='triangle';osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.105,t+.009);gain.gain.exponentialRampToValueAtTime(.0001,t+len*2.5);
      osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+len*2.6);
    });
  }
  const compact=matchMedia('(max-width:1000px), (max-height:615px)');
  let statusFold=compact.matches,eventFold=compact.matches;
  let toastTimer;
  function toast(message,ms=2900){
    const node=el('toast');
    node.textContent=message;node.classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),ms);
  }
  const over=()=>state.turn>=16;
  const forecast=()=>over()?{next:state,income:0,delta:{},items:[]}:T.forecast(state);
  const statusNames=['econ','power','water','guard'];
  const parts=[['build','Projects'],['budget','Budget'],['goal','Goals'],['log','History']];
  function setup(){
    $('[data-sprite="flag"]').innerHTML=pic('flag',48);
    for(const id of ['guide','menu','out','fit','in','close','back'])$('[data-do="'+id+'"]').innerHTML=icon(id);
    compact.addEventListener('change',()=>{eventFold=statusFold=compact.matches;render();islandMap.measure()});
    render();islandMap.measure();
    if(over())ending();
  }
  function panel(id,art,name,fold,body){
    const node=el(id);
    node.classList.toggle('folded',fold);
    node.innerHTML='<button class="bar" data-do="'+id+'" aria-expanded="'+(!fold)+'">'+pic(art,25)+'<span class="title">'+name+'</span>'+icon('up',18)+'</button><div class="inside">'+body+'</div>';
  }
  function render(){
    const s=state,f=forecast();
    const audio=$('[data-do="sound"]');
    audio.innerHTML=icon(sound?'sound':'mute');audio.title=sound?'Mute sound':'Enable sound';
    audio.setAttribute('aria-label',audio.title);
    el('metrics').innerHTML=[
      ['cash','Treasury',money(s.cash),'budget'],
      ['income','Income',over()?'Final':signedCash(f.income)+' <em>/ qtr</em>','budget'],
      ['heart','Approval',s.heart+'%','goal']
    ].map(([art,label,value,action])=>'<button data-do="'+action+'">'+pic(art,34)+'<span><small>'+label+'</small><span class="big '+(art==='income'?scoreColor(f.income):'')+'">'+value+'</span></span></button>').join('');
    panel('status','island','Island status',statusFold,statusNames.map(k=>{
      const d=f.delta[k],show=(s.choice!==null||s.plan||s.tax!==1||s.fund!==0)&&d;
      return '<button class="stat" data-do="forecast" title="See quarter forecast">'+pic(k,29)+'<span class="read"><span>'+T.labels[k]+'<b>'+s[k]+'%</b>'+(show?'<small class="'+scoreColor(d)+'">'+sign(d)+'</small>':'')+'</span>'+bar(s[k],s[k]<35?'#ed7357':color[k])+'</span></button>';
    }).join(''));
    if(!over()&&Math.min(s.water,s.power)<35){
      const notice=document.createElement('span');
      notice.className='alert';notice.title='Utility shortage';notice.textContent='!';
      el('status').querySelector('img').replaceWith(notice);
    }
    if(over()){
      panel('brief','goal','Term complete',false,scene(15)+'<div class="event-body"><h2>'+resultName()+'</h2>'+primary('ending','View results')+'</div>');
    }else{
      const e=T.current(s),hit=T.shock(s);
      const options=e.choices.map((c,i)=>{
        const selected=s.choice===i;
        const affordable=T.forecast({...s,choice:i}).next.cash>=0;
        return '<button data-do="choose" data-id="'+i+'" class="choice '+(selected?'selected':'')+'" aria-pressed="'+selected+'" '+(!affordable?'disabled':'')+'>'+c.name+fx(c.effect)+icon(selected?'check':'right',18)+(!affordable?'<small>Over budget</small>':'')+'</button>';
      }).join('');
      panel('brief','event',eventFold&&s.choice!==null?'Decision made':'Quarterly event',eventFold,
        scene(s.deck[s.turn])+'<div class="event-body"><h2>'+e.title+'</h2><p>'+e.text+'</p>'+
        (hit?'<div class="warn">'+hit.name+' '+(Object.values(hit.effect).some(Boolean)?fx(hit.effect):' · No damage')+'</div>':'')+options+'</div>');
    }
    el('dock').innerHTML=parts.map(([id,name])=>'<button data-do="'+id+'">'+pic(id,30)+name+(id==='build'&&(s.plan||s.works.some(w=>w.left))?'<small>'+(Number(!!s.plan)+s.works.filter(w=>w.left).length)+'</small>':'')+'</button>').join('');
    el('time').innerHTML='<button data-do="forecast" id="date" title="Quarter forecast">'+pic('calendar',32)+'<span><span class="big">'+T.date(Math.min(s.turn,15))+'</span><small>'+(over()?'Term complete':'Year '+(1+Math.floor(s.turn/4))+' of 4')+'</small></span></button>'+
      '<button class="primary next '+(s.choice!==null?'ready':'')+'" data-do="advance">'+(over()?'Results':s.turn===15?'Finish term':'Next quarter')+icon('next',20)+'</button>';
    islandMap.update(s);
  }
  let active='',fromProjects=false;
  function show(view,title,art,html,back=false,keep=false){
    const scroll=keep?content.scrollTop:0;active=view;
    el('dialogTitle').innerHTML=pic(art,29)+title;
    $('[data-do="back"]').hidden=!back;
    content.innerHTML=html;
    if(!modal.open)modal.showModal();
    content.scrollTop=scroll;
  }
  function projects(){
    const s=state;
    show('build','City projects','build','<p>Start one project per quarter. Each city has room for one project this term.</p>'+
      T.cities.map((c,i)=>{
        const w=s.works.find(w=>w.city===i),p=s.plan?.city===i?s.plan:null;
        const a=w||p;
        const note=a?T.getProject(a).name+' · '+(p?'Planned':w.left?w.left+' qtr left':'Open'):c.tag+' · From '+money(Math.min(...c.projects.map(p=>p.cost)));
        return row('city',c.name+' <span lang="zh-Hant">'+c.zh+'</span>',a?T.getProject(a).icon:c.projects[0].icon,'data-id="'+i+'"',note);
      }).join(''));
  }
  function city(i){
    const s=state,c=T.cities[i],work=s.works.find(w=>w.city===i);
    const other=s.plan&&s.plan.city!==i;
    const intro=work?(work.left?'Opens at the end of '+T.date(s.turn+work.left-1)+'.':'This project is complete.') :
      other?'Choosing here will replace your plan for '+T.cities[s.plan.city].name+'.':'Choose one project for '+c.name+'. You can change your plan until the quarter ends.';
    const options=c.projects.map((p,id)=>{
      if(work&&work.id!==id)return '';
      const sel=s.plan?.city===i&&s.plan.id===id;
      const afford=!over()&&T.forecast({...s,plan:{city:i,id}}).next.cash>=0;
      const late=s.turn+p.turns>16;
      return '<button class="option '+(sel?'selected':'')+'" data-do="plan" data-city="'+i+'" data-id="'+id+'" '+(work||late||(!sel&&!afford)?'disabled':'')+'>'+pic(p.icon,30)+'<span>'+p.name+'<small>'+
        (work?'Funded':money(p.cost)+' · '+p.turns+' qtr'+(p.turns>1?'s':''))+'</small><small>On opening '+fx(p.effect)+'</small><small>Each later quarter '+fx(p.passive)+'</small>'+
        (sel?'<b class="pos">Planned · Tap to cancel</b>':work?'':late?'<b class="neg">Too late to finish</b>':!afford?'<b class="neg">Over budget</b>':'')+'</span>'+(!work?icon(sel?'check':'right',18):'')+'</button>';
    }).join('');
    show('city',c.name+' · '+c.zh,'island',scene(c.scene)+'<p>'+intro+'</p>'+options+
      (work?'':sub('Available before projects','<b>'+money(forecast().next.cash+(s.plan?T.getProject(s.plan).cost:0))+'</b>'))+
      '<p class="hint">Effects use percentage points. B means billion NT dollars.</p>',fromProjects);
  }
  function budget(keep=false){
    const s=state,f=forecast();
    const list=(key,items)=>items.map((v,i)=>{
      const able=T.forecast({...s,[key]:i}).next.cash>=0;
      return '<button class="option '+(s[key]===i?'selected':'')+'" data-do="'+key+'" data-id="'+i+'" aria-pressed="'+(s[key]===i)+'" '+(!able?'disabled':'')+'><span>'+v.name+'</span>'+fx(v.effect)+'</button>';
    }).join('');
    show('budget','Quarterly budget','budget',
      '<div class="summary">'+pic('cash',27)+'After this quarter<strong>'+money(f.next.cash)+'</strong></div>'+
      sub('Current treasury','<b>'+money(s.cash)+'</b>')+sub('Net income','<b class="'+scoreColor(f.income)+'">'+signedCash(f.income)+'</b>')+
      sub('Decision & construction','<b>'+signedCash(f.delta.cash-f.income)+'</b>')+
      '<h3>Tax policy</h3><div class="options">'+list('tax',T.taxes)+'</div><h3>Spending priority</h3>'+list('fund',T.funds)+
      '<p class="hint" style="margin-top:14px">Policies carry over. Extra spending stops if you cannot afford it. Net income includes taxes, spending and operating projects.</p>'+primary('forecast','See full forecast'),false,keep);
  }
  const ledger=items=>items.map(i=>sub(i.name,fx(i.effect))).join('');
  function projection(){
    const s=state,f=forecast();
    show('forecast',T.date(s.turn)+' forecast','calendar',
      '<p>'+(s.choice===null?'Choose an event response to include it here.':'Your response and any planned project are included.')+'</p>'+
      ledger(f.items)+'<div class="total">'+sub('Change',fx(f.delta))+sub('Closing treasury','<b>'+money(f.next.cash)+'</b>')+'</div>'+
      '<p class="hint">Changes are in percentage points, capped at 0 and 100. Each utility below 35% at the start of the quarter costs 5 approval points. Below 20% the penalty grows to 11.</p>'+primary('budget','Adjust budget')+
      (s.choice===null?'':row('advance',s.turn===15?'Finish term':'Next quarter','calendar')));
  }
  function objectives(){
    return T.goals.map(g=>{
      const value=g.value(state);
      return '<div class="goal">'+pic(value>=g.target?'star':'goal',29)+'<div><b>'+g.name+'<span>'+value+' / '+g.target+'</span></b>'+bar(value*100/g.target,value>=g.target?'#59c18d':'#ffca49')+'<p>'+g.text+'</p></div></div>';
    }).join('');
  }
  function goals(){
    show('goal','Term goals','goal',
      '<p>Win re-election with at least <b>50% approval</b> at the end of Q4 2030. Each goal met at the finish adds a star.</p>'+
      sub('Approval','<b>'+state.heart+'%</b>')+bar(state.heart,color.heart)+
      '<h3>Bonus stars · '+T.stars(state)+' / 3</h3>'+objectives()+
      '<p class="hint">Your lowest energy, water or resilience score counts toward the last goal.</p>'+primary('guide','How to play'));
  }
  function history(){
    const list=state.history.map((e,i)=>{
      const event=T.events[e.event],opt=event.choices[e.choice];
      return '<details '+(i===state.history.length-1?'open':'')+'><summary>'+T.date(i)+' · '+event.title+'</summary>'+
        '<p><b>'+opt.name+'</b><br>'+opt.story+'</p>'+
        (e.finished.length?'<p class="pos">Opened '+e.finished.join(', ')+'</p>':'')+
        ledger(e.items)+'<div class="total">'+sub('Net change',fx(e.delta))+'</div></details>';
    }).reverse().join('');
    show('log','Quarterly history','log',list||'<p>Your first report will appear here when you finish a quarter.</p>'+primary('guide','How to play'));
  }
  function guide(){
    show('guide','How to play','log',
      '<p>Run Taiwan for 16 quarters. Finish with <b>50% approval</b> to win re-election.</p>'+
      '<h3>1. Choose a response</h3><p>Open Quarterly event and pick an option. Green numbers are gains and red numbers are costs. B means billion NT dollars.</p>'+
      '<h3>2. Invest in a city</h3><p>Select a map label or open Projects. You can start one project each quarter and build once per city. Benefits begin when construction finishes.</p>'+
      '<h3>3. Balance the budget</h3><p>Adjust taxes and spending. Tap the date or a meter for the full forecast. Your plans stay reversible until you press Next quarter.</p>'+
      '<h3>Watch the meters</h3><p>Each 8 points of economy earn NT$1B above a base of NT$4B. At 80% the economy uses more power and water but boosts approval if both stay at 60% or more.</p>'+
      '<p>Energy or water below 35% costs jobs and 5 approval points each quarter. Below 20% the approval loss grows to 11. Resilience reduces losses from storms, heat and rockfalls.</p>'+
      '<p class="hint">Drag to pan. Pinch or scroll to zoom. This illustrated map and its numbers are fictional game models. Progress saves on this device.</p>'+primary('close','Got it'));
  }
  function menu(){
    show('menu','Game menu','island',
      '<p>'+T.date(Math.min(state.turn,15))+' · '+(saved?'Saved on this device':'Local saving unavailable')+'</p>'+
      row('guide','How to play','log')+row('goal','Term goals','goal')+
      row('restart','Start a new term','calendar')+
      '<div class="links"><a href="/">← More games</a><a href="https://buymeacoffee.com/twilliamja0" target="_blank" rel="noopener">Buy me a coffee</a></div>');
  }
  function restart(){
    show('restart','Start over?','calendar','<p>This will replace your current term and its saved history. The next term has a new event order.</p>'+primary('reset','Start a new term')+row('close','Keep current term','log'));
  }
  const resultName=()=>state.heart>=50?'Re-elected!':'A change of leadership';
  function ending(){
    show('ending',resultName(),'goal',scene(state.heart>=50?15:6)+
      '<h3>'+state.heart+'% approval · '+T.stars(state)+' of 3 stars</h3><p>'+
      (state.heart>=50?'Voters have given you another term.':'You needed 50% approval to win another term.')+
      ' You opened '+state.works.length+' city projects and finished with '+money(state.cash)+'.</p>'+
      objectives()+primary('reset','Play another term')+row('log','Review your decisions','log'));
  }
  function advance(){
    if(over()){ending();return}
    if(state.choice===null){
      if(modal.open)modal.close();
      eventFold=false;if(compact.matches)statusFold=true;render();
      toast('Choose a quarterly event response first.');
      el('brief').querySelector('.choice:not(:disabled)')?.focus({preventScroll:true});
      return;
    }
    const next=T.advance(state);if(next===state){toast('Adjust spending to balance your budget.');return}
    const result=next.history.at(-1);state=next;
    if(modal.open)modal.close();
    eventFold=compact.matches;statusFold=compact.matches;
    save();render();
    play(over()?[523,659,784,1047]:[523,659,784],.12);
    if(over()){ending();return}
    const shortage=['power','water'].filter(k=>next[k]<35).map(k=>T.labels[k]).join(' & ');
    toast((result.finished.length?'Opened '+result.finished.join(', ')+' · ':'')+
      (shortage?shortage+' low. Check your budget.':'Approval '+sign(result.delta.heart)+' · '+signedCash(result.delta.cash)),2800);
  }
  const views={build:projects,budget,goal:goals,log:history,guide,menu,restart,ending,forecast:projection};
  function act(action,b){
    const id=Number(b.dataset.id);
    if(!['advance','sound'].includes(action))play([494],.045);
    if(action in views){
      if(over()&&['build','budget','forecast'].includes(action))ending();else views[action]();
      return;
    }
    switch(action){
      case 'sound':sound=!sound;play([523,784]);break;
      case 'close':modal.close();return;
      case 'back':projects();return;
      case 'out':case 'in':case 'fit':islandMap.zoom(action==='in'?1.25:action==='out'?.8:0);return;
      case 'status':statusFold=!statusFold;if(compact.matches&&!statusFold)eventFold=true;break;
      case 'brief':if(over()){ending();return}eventFold=!eventFold;if(compact.matches&&!eventFold)statusFold=true;break;
      case 'advance':advance();return;
      case 'choose':
        state.choice=state.choice===id?null:id;
        if(state.choice!==null){
          if(compact.matches){eventFold=true;toast('Selected '+T.current(state).choices[id].name,1700)}
          play([659,880]);
        }
        break;
      case 'city':
        if(over()){ending();return}
        fromProjects=modal.open&&active==='build';city(id);return;
      case 'plan':{
        const city=Number(b.dataset.city);
        state.plan=state.plan?.city===city&&state.plan.id===id?null:{city,id};
        modal.close();toast(state.plan?T.getProject(state.plan).name+' planned':'Project removed from plan');break;
      }
      case 'tax':case 'fund':state[action]=id;budget(true);break;
      case 'reset':modal.close();state=T.create();islandMap.zoom(0);statusFold=eventFold=compact.matches;break;
      default:return;
    }
    save();render();
  }
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-do]');if(btn&&!btn.disabled)act(btn.dataset.do,btn);
    if(e.target===modal){
      const r=modal.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||modal.open||e.repeat)return;
    if(e.key==='Escape')menu();
    if(e.key==='?')guide();
    if(e.key==='+'||e.key==='=')islandMap.zoom(1.25);
    if(e.key==='-')islandMap.zoom(.8);
    if(e.key==='0')islandMap.zoom(0);
  });
  setup();
})();
