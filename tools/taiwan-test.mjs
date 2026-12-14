import test from 'node:test';
import assert from 'node:assert/strict';
import '../taiwan-simulator/sim.js';
const T=globalThis.Taiwan;
function rng(n) {
  return ()=> (n=n*16807%2147483647)/2147483647;
}

test('a term has four years of unique events with a fixed opening and finale',()=>{
  for(let i=1;i<=100;i++){
    const s=T.create(rng(i));
    assert.equal(s.deck.length,16);
    assert.equal(new Set(s.deck).size,16);
    assert.equal(s.deck[0],0);
    assert.equal(s.deck.at(-1),15);
    assert.equal(T.date(15),'Q4 2030');
  }
});

test('a forecast is reversible and agrees with the committed turn',()=>{
  const s=T.create();
  assert.equal(T.advance(s),s);
  s.choice=0;s.plan={city:2,id:0};
  const before=structuredClone(s);
  const f=T.forecast(s);
  const next=T.advance(s);
  assert.deepEqual(s,before);
  assert.equal(f.next.cash,88);
  assert.equal(f.income,12);
  for(const k of [...T.keys,'cash'])assert.equal(next[k],f.next[k]);
  assert.equal(next.history[0].choice,0);
  assert.equal(next.plan,null);
  assert.equal(next.choice,null);
});

test('projects finish on time, charge once and start recurring effects the following quarter',()=>{
  let s={...T.create(rng(42)),choice:1,plan:{city:2,id:0}};
  s=T.advance(s);
  assert.equal(s.works[0].left,1);
  assert.equal(s.history[0].finished.length,0);
  s.choice=1;
  const cash=s.cash;
  const f=T.forecast(s);
  const eventCash=T.current(s).choices[s.choice].effect.cash??0;
  assert.equal(f.next.cash,cash+f.income+eventCash);
  assert.deepEqual(f.finished,['Offshore wind farm']);
  s=T.advance(s);
  assert.ok(T.forecast(s).items.some(i=>i.name==='Offshore wind farm'&&i.effect.power===2));
  s.choice=1;s.plan={city:2,id:1};
  assert.equal(T.advance(s),s);
  s.turn=15;s.plan={city:0,id:0};
  assert.equal(T.advance(s),s);
});

test('budgets cannot go negative and resilience reduces a typhoon loss',()=>{
  const s={...T.create(),cash:0,choice:0,plan:{city:0,id:0}};
  assert.equal(T.advance(s),s);
  s.turn=2;
  assert.ok(T.shock({...s,guard:90}).effect.power>T.shock({...s,guard:10}).effect.power);
  assert.equal(T.forecast({...s,power:15}).delta.heart,T.forecast({...s,power:40}).delta.heart-11);
});

test('every event has a free option and every individual project can complete',()=>{
  for(const e of T.events)assert.ok(e.choices.some(c=>(c.effect.cash||0)>=0));
  T.cities.forEach((c,city)=>c.projects.forEach((p,id)=>{
    let s={...T.create(),plan:{city,id}};
    for(let i=0;i<p.turns;i++)s=T.advance({...s,choice:1});
    assert.equal(s.works[0].left,0);
    assert.deepEqual(s.history.at(-1).finished,[p.name]);
  }));
});

test('several investment strategies win, neglect loses, and three stars are attainable',()=>{
  let perfect=0;
  for(const cities of [[],[[2,0],[1,1],[5,0],[6,0]],[[4,0],[2,0],[1,1],[7,1],[5,0]]]){
    for(let i=1;i<=80;i++){
      let s=T.create(rng(i*1001));
      while(s.turn<16){
        const old=s.turn;
        s.choice=cities.length?0:1;
        const p=cities[old];
        if(p)s.plan={city:p[0],id:p[1]};
        if(cities.length)s.fund=s.power<70?2:s.water<70?3:s.guard<62?4:s.econ<80?1:0;
        if(T.forecast(s).next.cash<0)s.choice=1;
        if(T.forecast(s).next.cash<0)s.plan=null;
        if(T.forecast(s).next.cash<0)s.fund=0;
        s=T.advance(s);
        assert.equal(s.turn,old+1);
        assert.ok(s.cash>=0);
        for(const k of T.keys)assert.ok(s[k]>=0&&s[k]<=100);
      }
      assert.equal(T.advance(s),s);
      assert.equal(s.history.length,16);
      assert.equal(s.heart>=50,cities.length>0);
      if(T.stars(s)===3)perfect++;
    }
  }
  assert.ok(perfect>0);
});
