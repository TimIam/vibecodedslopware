// All amounts are billions of simulated NT dollars. A turn is a quarter.
// Planning is reversible. Only advance() commits a turn.
globalThis.Taiwan = (() => {
  const labels = { econ:'Economy', power:'Energy', water:'Water', guard:'Resilience', heart:'Approval', cash:'Treasury' };
  const keys = ['econ','power','water','guard','heart'];
  const clamp = n => Math.min(100, Math.max(0,n));
  const date = turn => 'Q' + (turn % 4 + 1) + ' ' + (2027 + Math.floor(turn/4));
  const option = (name, effect, story) => ({name, effect, story});
  const event = (title, city, text, a, b) => ({title, city, text, choices:[a,b]});
  const events = [
    event('Night market revival', 0, 'Vendors at Shilin Night Market want to bring back the crowds. What gets your support?',
      option('Renovate the stalls', {cash:-12,econ:5,heart:4}, 'New awnings and bright counters bring a queue back to the pepper bun stall.'),
      option('Extend opening hours', {econ:3,power:-4,heart:1}, 'Late trains bring in diners, but the lights stay on until dawn.')),
    event('The chip rush', 1, 'A chipmaker needs a site in Hsinchu. The new production line would be thirsty.',
      option('Back the new fab', {cash:-10,econ:12,water:-9,power:-7}, 'The new line lands a full book of orders and a steep utility bill.'),
      option('Fund a design lab', {econ:4,heart:1}, 'A small design team moves in above a bicycle shop.')),
    event('Winds of change', 2, 'An offshore wind lease is up for a vote. Fishing crews want a share of the returns.',
      option('Offer a local stake', {cash:-15,power:13,heart:4}, 'A fishing cooperative takes its first dividend.'),
      option('Auction the lease', {cash:8,power:6,heart:-5}, 'The winning bid fills the treasury. Crews stage a slow parade through the harbor.')),
    event('A dry spring', 4, 'The reservoir is low. Farmers and factories both need a guarantee of water.',
      option('Repair leaky canals', {cash:-14,water:9,guard:3}, 'New canal linings get more water to the last farms on the line.'),
      option('Rotate water cuts', {water:4,econ:-5,heart:-4}, 'Water is back in reserve. Workers lose shifts.')),
    event('Holiday rush', 2, 'Families are trying to book the same trains for a long weekend. Seats are scarce.',
      option('Run extra trains', {cash:-8,heart:7,econ:4,power:-4}, 'Every extra seat sells before breakfast.'),
      option('Stagger departures', {heart:2,econ:1}, 'Flexible schedules take the edge off the rush.')),
    event('Typhoon landfall', 5, 'A typhoon hits the east coast. Your resilience determines how much damage gets through.',
      option('Send repair crews', {cash:-21,power:7,econ:4,heart:5}, 'Repair crews restore the last dark street by midnight.'),
      option('Mobilize volunteers', {guard:4,heart:-2}, 'Neighbors clear the streets. Several shops stay closed.')),
    event('Room to live', 0, 'Teachers in Taipei are moving farther from their schools as rents climb.',
      option('Convert empty offices', {cash:-24,heart:9,guard:2}, 'The first tenants trade a long commute for a short walk.'),
      option('Ease building limits', {econ:6,water:-5,power:-3}, 'New blocks go up faster than the pipes beneath them.')),
    event('High mountain tea', 2, 'Tea growers pitch a weekend bus route through the hills. The mountain roads are narrow.',
      option('Launch a shuttle', {cash:-9,econ:6,heart:5}, 'Tea houses sell out of their spring harvest.'),
      option('Permit more coaches', {cash:4,econ:4,guard:-6}, 'The tea shops thrive, but road crews struggle to keep up.')),
    event('A crowded harbor', 4, 'A sudden wave of container traffic is tying up berths at Kaohsiung.',
      option('Electrify the docks', {cash:-19,econ:8,guard:4,power:-5}, 'Quiet new cranes unload two ships before dawn.'),
      option('Sell priority slots', {cash:12,econ:2,heart:-5}, 'Big shippers pay to skip the line. Small exporters wait.')),
    event('Heat wave', 3, 'Hot nights in Tainan are driving up demand for air conditioning across the island.',
      option('Open cooling centers', {cash:-9,heart:6,power:-3}, 'Libraries turn into cool refuges after school.'),
      option('Schedule power cuts', {power:5,heart:-6,econ:-3}, 'The grid steadies as shops close early.')),
    event('Lantern festival', 0, 'A festival committee wants to fill the sky with light. Families are already making lanterns.',
      option('Build a lantern walk', {cash:-10,heart:8,econ:3}, 'Lanterns line the river path long past midnight.'),
      option('Host a small parade', {heart:3}, 'A single glowing dragon makes its way through the neighborhood.')),
    event('Rockfall on the pass', 5, 'A rockfall closes a mountain road. Small towns are relying on one long detour.',
      option('Stabilize the slope', {cash:-18,guard:10,heart:3}, 'The detour signs come down and the produce trucks return.'),
      option('Reopen one lane', {econ:2,guard:-4}, 'Traffic moves again, one direction at a time.')),
    event('Solar rooftops', 3, 'School rooftops in Tainan have room for a lot of solar panels. Who gets the power?',
      option('Supply public schools', {cash:-12,power:12,heart:3}, 'The meter runs backwards while the children are at lunch.'),
      option('Lease to businesses', {cash:5,power:5,econ:2}, 'Small businesses lock in lower daytime rates.')),
    event('The last ferry', 7, 'A ferry operator plans to cut its evening service to Penghu. Island residents object.',
      option('Keep evening sailings', {cash:-9,heart:6,guard:6}, 'The evening boat carries students home after their last class.'),
      option('Focus on freight', {cash:6,econ:3,heart:-4}, 'Fish reach market earlier, but families lose their late boat.')),
    event('Rice harvest', 6, 'The rice is almost ready in Taitung. A hot spell is making the last weeks difficult.',
      option('Share irrigation gear', {cash:-10,water:10,heart:3}, 'Water reaches the far paddies just in time.'),
      option('Release more water', {water:-8,econ:6,heart:4}, 'The harvest is excellent. The reservoir is visibly lower.')),
    event('The final countdown', 0, 'Your term is almost over. Taipei is planning a celebration to ring in the new year.',
      option('Light up the skyline', {cash:-15,heart:9,econ:3,power:-4}, 'On the stroke of midnight, the skyline glitters.'),
      option('Hold a street concert', {heart:3}, 'The crowd sings the last song all the way to the metro.'))
  ];

  const project = (name,icon,cost,turns,effect,passive={}) => ({name,icon,cost,turns,effect,passive});
  const city = (name,zh,x,y,side,scene,tag,a,b) => ({name,zh,x,y,side,scene,tag,projects:[a,b]});
  // Coordinates are in the native 1536 by 1024 island illustration.
  const cities = [
    city('Taipei','臺北',920,121,-1,6,'Capital',
      project('Metro extension','rail',25,2,{heart:7,econ:6},{power:-1,cash:2}),
      project('Public housing','house',31,2,{heart:9},{heart:1})),
    city('Hsinchu','新竹',660,245,-1,1,'Technology',
      project('Chip research park','chip',29,2,{econ:12,power:-6},{cash:3,water:-1}),
      project('Water recycling','water',26,2,{water:8},{water:2})),
    city('Taichung','臺中',490,435,-1,2,'Industry',
      project('Offshore wind farm','power',32,2,{power:10},{power:2}),
      project('Freight railway','rail',24,1,{econ:7,guard:4},{cash:1})),
    city('Tainan','臺南',420,609,-1,12,'Heritage',
      project('Solar rooftops','power',22,1,{power:8},{power:1}),
      project('Historic district','house',19,1,{heart:7,econ:3},{cash:1})),
    city('Kaohsiung','高雄',451,729,-1,8,'Port',
      project('Container terminal','econ',35,2,{econ:9,water:-5},{cash:4,power:-1}),
      project('Desalination plant','water',27,2,{water:12},{water:2,power:-1})),
    city('Hualien','花蓮',977,400,1,11,'East coast',
      project('Reinforce bridges','guard',26,2,{guard:12},{guard:1}),
      project('Scenic railway','rail',22,2,{econ:5,heart:6},{cash:2})),
    city('Taitung','臺東',775,764,1,14,'Agriculture',
      project('Irrigation canals','water',20,1,{water:8,econ:3},{water:1}),
      project('Farm cooperatives','leaf',25,2,{heart:5},{econ:1})),
    city('Penghu','澎湖',225,450,1,13,'Islands',
      project('Island microgrid','power',20,1,{power:5,guard:6},{power:1}),
      project('All-weather ferries','ship',18,1,{guard:8,heart:4},{cash:1}))
  ];
  const taxes = [
    {name:'Tax cut',effect:{cash:-6,heart:2,econ:1}},
    {name:'Standard',effect:{}},
    {name:'Tax hike',effect:{cash:6,heart:-3,econ:-1}}
  ];
  const funds = [
    {name:'No extra spending',effect:{}},
    {name:'Small business grants',effect:{cash:-5,econ:4}},
    {name:'Grid maintenance',effect:{cash:-5,power:6}},
    {name:'Water conservation',effect:{cash:-5,water:6}},
    {name:'Disaster readiness',effect:{cash:-5,guard:5}}
  ];
  const goals = [
    {name:'Public confidence',text:'Reach 70% approval.',value:s=>s.heart,target:70},
    {name:'Strong economy',text:'Reach 80% economy.',value:s=>s.econ,target:80},
    {name:'Ready for anything',text:'Keep energy, water and resilience at 60% or more.',value:s=>Math.min(s.power,s.water,s.guard),target:60}
  ];
  function create(random = Math.random) {
    // Shuffle within season. Keep the opening, first storm and finale in place.
    const deck = [0,1,5,8, 3,2,9,11, 10,12,14,6, 4,7,13,15];
    for (const slots of [[4,8,12],[1,5,9,13],[6,10,14],[3,7,11]]) {
      for (let i=slots.length-1;i>0;i--) {
        const a=slots[i], b=slots[Math.floor(random()*(i+1))];
        [deck[a],deck[b]]=[deck[b],deck[a]];
      }
    }
    return {version:1,turn:0,deck,cash:120,heart:68,econ:64,power:72,water:78,guard:55,
      tax:1,fund:0,choice:null,plan:null,works:[],history:[]};
  }
  const getProject = w => cities[w.city].projects[w.id];
  const current = s => events[s.deck[s.turn]];
  const total = (items,key) => items.reduce((n,i)=>n+(i.effect[key]||0),0);
  function shock(s) {
    const base = {
      3:['Drought',{water:-13}],5:['Typhoon',{econ:-9,power:-14,heart:-6}],
      9:['Extreme heat',{power:-12,water:-6}],11:['Rockfall',{econ:-8,heart:-5}]
    }[s.deck[s.turn]];
    if(!base) return null;
    const [name,raw]=base;
    const effect = {};
    for(const k of Object.keys(raw)) effect[k]=-Math.round(-raw[k]*(1-s.guard/100));
    return {name:name+' after resilience',effect};
  }
  function forecast(s) {
    const items=[];
    function add(name,effect) { if(Object.keys(effect).length) items.push({name,effect}); }
    const q=s.turn%4;
    add('Base revenue',{cash:4+Math.floor(s.econ/8)});
    add('Quarterly demand',{econ:-1,power:-3-(q===2?2:0)-(s.econ>=80?1:0),water:-3-(q===1?2:0)-(s.econ>=80?1:0),guard:-2,heart:-2});
    for(const k of ['power','water']){
      if(s[k]<20) add(labels[k]+' crisis',{econ:-5,heart:-11});
      else if(s[k]<35) add(labels[k]+' shortage',{econ:-3,heart:-5});
    }
    if(s.econ<40) add('Job losses',{heart:-3});
    if(s.econ>=80 && Math.min(s.power,s.water)>=60) add('Prosperity',{heart:2});
    add(taxes[s.tax].name,taxes[s.tax].effect);
    add(funds[s.fund].name,funds[s.fund].effect);
    const works=s.works.map(w=>({...w}));
    for(const w of works) if(!w.left) add(getProject(w).name,getProject(w).passive);
    const income=total(items,'cash');
    const hit=shock(s);
    if(hit) add(hit.name,hit.effect);
    if(s.choice!==null) {
      const c=current(s).choices[s.choice];
      add(c.name,c.effect);
    }
    if(s.plan) {
      const p=getProject(s.plan);
      add('Start '+p.name,{cash:-p.cost});
      works.push({...s.plan,left:p.turns});
    }
    const finished=[];
    for(const w of works) {
      if(w.left>0 && --w.left===0) {
        const p=getProject(w);
        finished.push(p.name);
        add('Open '+p.name,p.effect);
      }
    }
    const next={},delta={};
    for(const k of [...keys,'cash']) {
      const val=s[k]+total(items,k);
      next[k]=k==='cash'?val:clamp(val);
      delta[k]=next[k]-s[k];
    }
    return {items,next,delta,works,income,finished};
  }
  function advance(s) {
    if(s.turn>=16 || s.choice===null) return s;
    if(s.plan && (s.works.some(w=>w.city===s.plan.city) || s.turn+getProject(s.plan).turns>16))return s;
    const f=forecast(s);
    if(f.next.cash<0) return s;
    const entry={event:s.deck[s.turn],choice:s.choice,delta:f.delta,finished:f.finished,items:f.items};
    const result={...s,...f.next,turn:s.turn+1,choice:null,works:f.works,plan:null,history:[...s.history,entry]};
    if(result.turn<16 && forecast(result).next.cash<0) result.fund=0;
    return result;
  }
  const stars = s => goals.filter(g=>g.value(s)>=g.target).length;
  return {create,keys,labels,cities,events,taxes,funds,goals,date,current,getProject,forecast,shock,advance,stars};
})();
