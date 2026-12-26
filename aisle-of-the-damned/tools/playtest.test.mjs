import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { CLASSES, COMBAT, SOLO_CHIME } from '../js/classes.js';
import { makeHero, makeMonster, newWorld, recoveryDelay, stepWorld, C } from '../js/fight.js';
import { MONSTER } from '../js/world.js';
import { pickQuestTarget, resolvePin } from '../js/questnav.js';
import { canRespawn, questMobs, spawnHint, RESPAWN } from '../js/camps.js';
import * as Q from '../js/quests.js';
import { explore } from '../js/exploration.js';

const weevils = 'q_weevils_in_the_rye', crumbs = 'q_crumbs_everywhere';
test('a 104 HP Prairie Nibbler dies below 1 HP and awards exactly one kill, quest credit and respawn', async () => {
  const g=createGame({seed:856});
  await g.start({name:'NibblerTest',race:'tuskling',cls:'butcher',ruleset:'pve'});
  assert.ok(g.acceptQuest('q_nibblers').ok);
  const spawn = g.zone.camps.flatMap(camp=>camp.members.map(m=>({camp,m})))
    .find(({m})=>m.def==='prairie_nibbler' && m.level===2 && !m.champion);
  assert.ok(spawn);
  const t=makeMonster(g.world,MONSTER.prairie_nibbler,{level:2,x:g.hero.x+2,z:g.hero.z});
  t.spawn=spawn;
  g.selectTarget(t);
  assert.equal(t.maxHp,104);
  C.dealDamage(g.world,g.hero,t,103,{fixed:true});
  assert.equal(t.hp,1);
  assert.ok(t.alive);
  C.dealDamage(g.world,g.hero,t,.01,{fixed:true});
  assert.equal(t.hp,0);
  assert.equal(t.alive,false);
  assert.equal(C.dealDamage(g.world,g.hero,t,3,{fixed:true}),0);
  g.step(.05);
  assert.equal(g.target,null);
  const xp=g.char.xp;
  assert.ok(xp>0);
  g.step(.05);
  assert.equal(g.char.xp,xp);
  assert.equal(g.char.kills,1);
  assert.equal(g.char.quests.active.q_nibblers.count,1);
  assert.equal(g.respawns.filter(r=>r.m===spawn.m).length,1);
});

test('ordinary hits finish fractional monster HP without bypassing protected phases or changing player health', () => {
  const w=newWorld(3), hero=makeHero(w,'butcher'), m=makeMonster(w,MONSTER.prairie_nibbler,{level:2});
  C.dealDamage(w,m,hero,hero.hp-.35,{fixed:true});
  assert.ok(hero.alive && hero.hp>0 && hero.hp<1);
  m.hpFloor=1;
  C.dealDamage(w,hero,m,120,{fixed:true});
  assert.ok(m.alive && m.hp===1);
  m.hpFloor=0;
  C.dealDamage(w,hero,m,.25,{direct:true});
  assert.ok(!m.alive && m.hp===0);
});
test('fog is local to each zone and character and never reveals the gap after a jump', () => {
  const flags={}, s=explore(flags,'field',[640,640]);
  s.reveal(-450,0);
  const n=s.count;
  assert.equal(s.mark(0,0),false);
  assert.ok(s.mark(-430,0));
  s.reveal(-431,0);
  assert.equal(s.waypoint,null);
  s.reveal(450,0);
  assert.ok(s.count>n);
  assert.equal(s.seen(0,0),false);
  s.save();
  const loaded=explore(JSON.parse(JSON.stringify(flags)),'field',[640,640]);
  assert.deepEqual(loaded.grid,s.grid);
  assert.ok(loaded.seen(-450,0) && loaded.seen(450,0));
  assert.equal(explore(flags,'next',[640,640]).count,0);
  assert.equal(explore({},'field',[640,640]).count,0);
  assert.equal(explore(flags,'field',[300,240]).count,0);
});

test('field movement charts ground with the map closed, indoor steps do not, and a visit preserves the chart', async () => {
  const g=createGame({seed:83});
  await g.start({name:'Scout',cls:'greeter',race:'hearthfolk',ruleset:'pve'});
  const zone=g.zoneId, n=g.survey.count;
  g.hero.x=175;g.step(.05);
  assert.ok(g.survey.count>n);
  const saved=g.snapshot().flags.explored[zone];
  g.enter('town');
  assert.equal(g.survey.id,'town');
  assert.equal(g.char.flags.explored[zone],saved);
  g.enter('dungeon',{dungeon:'dun_root_cellar'});
  assert.equal(g.survey,null);
  g.step(.05);
  g.enter('field',{zone});
  assert.ok(g.survey.seen(175,4));
});
function context(quests) {
  return {quests, zone:'furrowfield', level:3, x:0,z:0, npcs:[{id:'farmer_wendt',x:4,z:0}],
    mobs:[{mon:'weevil_rat',x:1,z:1},{mon:'crumb_slime',x:48,z:35}]};
}

test('a pin beats a nearer objective, follows the hand-in, and expires when the quest leaves the log', async () => {
  const g = createGame();
  await g.start({name:'Guide',cls:'butcher',race:'hearthfolk',ruleset:'pve'});
  const state = g.char.quests;
  Q.accept(state,weevils); Q.accept(state,crumbs);
  const ctx = context(state);
  assert.equal(pickQuestTarget(ctx).questId,weevils);
  g.char.flags.questPin = crumbs;
  assert.equal(g.snapshot().flags.questPin,crumbs);
  ctx.pin = resolvePin(g.questLog(),crumbs);
  assert.equal(pickQuestTarget(ctx).questId,crumbs);
  state.active[crumbs].count = 8;
  const hand = pickQuestTarget(ctx);
  assert.deepEqual([hand.kind,hand.x,hand.z],['turnin',4,0]);
  assert.ok(Q.turnIn(state,crumbs,'farmer_wendt',{}).ok);
  assert.equal(resolvePin(g.questLog(),crumbs),null);
  Q.abandon(state,weevils);
  assert.equal(resolvePin(g.questLog(),weevils),null);
});

test('pinned targets follow roads and story steps without diverting to another quest when unmapped', () => {
  const s = Q.newQuestState();
  Q.accept(s,weevils);
  const ctx = context(s);
  ctx.pin = {id:weevils,title:'Weevils'};
  const far = pickQuestTarget({...ctx,zone:'millbrook_downs',mobs:[],exits:[{to:'furrowfield',x:100,z:20}]});
  assert.equal(far.via.to,'furrowfield');
  Q.storyRefresh(s,'hearthfolk','pve',1);
  ctx.pin = {id:'intro_hearthfolk',title:'Story',hint:'Gather thyme'};
  ctx.npcs.push({id:'npc_miller_dunnet',x:10,z:10});
  assert.equal(pickQuestTarget(ctx).x,10);
  Q.storyEvent(s,{type:'talk',id:'npc_miller_dunnet'});
  assert.equal(pickQuestTarget(ctx).x,1);
  Q.storyEvent(s,{type:'kill',id:'weevil_rat',qty:10});
  assert.equal(pickQuestTarget(ctx).kind,'hint');
  ctx.nodes = [{mat:'cellar_thyme',prof:'herbalism',x:35,z:6}];
  assert.equal(pickQuestTarget(ctx).x,35);
});

test('navigation uses the moving monster once, skips defeated spawns and knows about sleeping camps', () => {
  const s = Q.newQuestState();
  Q.accept(s,weevils);
  const member = x=>({def:'weevil_rat',x,z:0});
  const a=member(1), b=member(2), c=member(200);
  const z={camps:[{members:[a,b,c]}]}, rs={m:a,at:45};
  const live={kind:'monster',monId:a.def,x:12,z:3,alive:true,spawn:{m:b}};
  const ctx = {...context(s),pin:{id:weevils},mobs:questMobs(z,[live],[rs])};
  assert.equal(ctx.mobs.length,3);
  assert.equal(pickQuestTarget(ctx).x,12);
  ctx.mobs=questMobs(z,[],[rs,{m:b,at:47}]);
  assert.equal(pickQuestTarget(ctx).x,200);
  ctx.mobs=questMobs(z,[],[rs,{m:b,at:47},{m:c,at:90}]);
  assert.equal(pickQuestTarget(ctx).respawn,rs);
});

test('countdown and advice agree with both the timer and the 14 m clearance check', () => {
  const rs={m:{x:2,z:3},at:RESPAWN.normal+0.1}, inside={x:15.5,z:3}, safe={x:16,z:3};
  assert.match(spawnHint(rs,safe,.1),/45s.*wait here/);
  assert.equal(canRespawn(rs,safe,45),false);
  assert.equal(canRespawn(rs,inside,50),false);
  assert.equal(canRespawn(rs,safe,rs.at),true);
  assert.match(spawnHint(rs,inside,50),/Ready.*Move 1 m/);
});

test('solo Door Chime hits at level one, respects cooldown and party restrictions, and preserves the heal', async () => {
  const g=createGame({seed:4242});
  await g.start({name:'Solo',cls:'greeter',race:'hearthfolk',ruleset:'pve'});
  const h=g.hero, t=makeMonster(g.world,MONSTER.weevil_rat,{x:h.x+12,z:h.z,level:1});
  g.selectTarget(t);
  assert.equal(g.abilityList()[0].id,'have_a_nice_day');
  assert.equal(CLASSES.greeter.abilities.length,6);
  assert.equal(g.abilityList()[6],SOLO_CHIME);
  assert.ok(g.cast(6,true).ok);
  assert.ok(t.hp<t.maxHp);
  assert.equal(h.autoTarget,t.id);
  g.rebuildHero();
  assert.equal(h.abilities.filter(a=>a.id===SOLO_CHIME.id).length,1);
  assert.equal(g.cast(6,true).ok,false);
  g.party.push({id:'friend'});
  assert.deepEqual(g.abilityList().slice(6).map(a=>a.id),['welcome_back']);      // no chime in company
  assert.equal(g.cast(7,true).reason,'no skill');
  g.party.pop();
  g.enter('town');
  assert.equal(g.abilityList().some(a=>a===SOLO_CHIME),false);
  assert.equal(h.res.type,'mana');
});

test('Butcher earns Rage from both sides of a hit and recovers after six seconds without fighting', () => {
  const w=newWorld(13), h=makeHero(w,'butcher'), mob=makeMonster(w,MONSTER.weevil_rat,{level:2,x:2,z:0});
  assert.equal(h.res.cur,0);
  C.dealDamage(w,h,mob,12,{school:'physical'});
  const dealt=h.res.cur;
  assert.ok(dealt>0);
  C.dealDamage(w,mob,h,80,{school:'physical'});
  assert.ok(h.res.cur>dealt);
  assert.equal(recoveryDelay(w,h),6);
  const damaged=h.hp;
  w.t=5.8;
  stepWorld(w,.05);
  assert.equal(h.hp,damaged);
  w.t=6.1;
  assert.equal(recoveryDelay(w,h),0);
  stepWorld(w,.05);
  assert.equal(h.hp,damaged+h.maxHp*COMBAT.healRate*.05);
  C.dealDamage(w,mob,h,5,{school:'physical'});
  assert.equal(recoveryDelay(w,h),6);
});
