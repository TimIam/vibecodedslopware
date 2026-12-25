import assert from 'node:assert/strict';
const mod = name => import(new URL('../js/' + name + '.js', import.meta.url));
const w = await mod('world'), {pack,unpack}=await mod('save');
const store = new Map();
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
globalThis.addEventListener=()=>{};
localStorage.setItem('bosshours.controls',JSON.stringify({v:3,kb:{slot0:'KeyZ',slot1:'KeyJ',up:'KeyX'},pad:{slot0:1,slot3:6}}));
const c=await mod('controls');
assert.equal(c.controls.kb.slot0,'KeyJ'); assert.equal(c.controls.kb.slot1,'KeyZ');assert.equal(c.controls.kb.up,'KeyX');
assert.equal(c.controls.pad.slot0,6); assert.equal(c.controls.pad.slot3,1);
assert.equal(c.bindKey('slot0','KeyW'),false);assert.equal(c.bindKey('slot1','KeyJ'),false);assert.equal(c.bindKey('slot1','KeyV'),true);
assert.equal(c.bindPad('slot0',10),false);assert.equal(c.bindPad('slot2',6),false);assert.equal(c.bindPad('slot2',2),true);
assert.equal(c.keyAction('KeyJ'),'slot0');
for(const slots of [['stomp','breath','swipe',null,null],['stomp','breath',null,null,null],['stomp','breath','roar','tail','haste'],['stomp','breath','summon','tail','haste']]){
 const g=w.createGame(100);g.slots=slots;w.migrate(g);
 assert.equal(g.slots[0],'swipe');assert.equal(g.slots.filter(i=>i==='swipe').length,1);
 if(!slots.includes('summon')) assert.equal(g.slots[2],'stomp');
 const expected=[...g.slots];
 w.migrate(g);w.setSlot(g,0,'breath');w.setSlot(g,2,'swipe');w.setSlot(g,'0','breath');assert.deepEqual(g.slots,expected);assert.ok(!g.loadoutChanged);
 assert.deepEqual(w.newGamePlus(g).slots,expected);
}
console.log('Bindings and migrated runs passed.');
function tick(g){w.step(g,{mx:160,my:800,press:{},hold:{},ax:0,ay:0},1/60)}
let count=0, bad=0;
for(const side of [0,1,2,3])for(const type of ['dungeon','raid','rider'])for(const y of [88,110,208,365,739,800,1110,1316]){
 let g=w.createGame(count+42);w.jumpToLevel(g,6);g.boss.y=y;g.cam.y=Math.max(0,Math.min(1170,y-90));g.map.edges=[side];g.map.sideBand=[90,90];g.t=type==='raid'?121:9;g.dir.nextType=type;
 tick(g);assert.ok(g.units.length);let all=g.units;
 if(side>=2){assert.ok(!all.some(u=>u.wallEntry));continue;}
 assert.ok(all.every(u=>u.wallEntry),'missed entrant');
 let crest=new Set(),land=new Set();g.dir.final=true;
 for(let i=0;i<500;i++){
   for(const u of all){
    if(!u.wallEntry)continue;
    const x=side?320-u.x:u.x;
    if(x>=0 && x<=2.4){assert.ok(u.wallEntry.z>=23.2,'merlon '+JSON.stringify([x,u.wallEntry.z]));crest.add(u.id)}
    if(x>2.4 && x<6){assert.ok(u.wallEntry.z>=20.45)}
    if(u.wallEntry.t>1.77) {
      land.add(u.id);
      const px=side?307:13;
      if(g.map.canals.some(c=>u.y>=c.y0&&u.y<=c.y1)||g.map.foots.some(f=>px>f.x0&&px<f.x1&&u.y>f.y0&&u.y<f.y1)){bad++;if(bad<=5)console.log('bad terrain',side,type,y,u.y);}
    }
    if(u.role==='rider'){assert.equal(u.horse.x,u.x);assert.equal(u.horse.y,u.y)}
   }
   if(i===30) {g=unpack(JSON.parse(JSON.stringify(pack(g))));all=g.units}
   tick(g)
 }
 assert.ok(all.every(u=>!u.wallEntry),'stuck '+[side,type,y,all.find(u=>u.wallEntry)?.wallEntry.t]);assert.equal(crest.size,all.length);assert.equal(land.size,all.length);
 count+=all.length;
}
console.log('Side arrivals completed',count,'blocked landings',bad);assert.equal(bad,0);
