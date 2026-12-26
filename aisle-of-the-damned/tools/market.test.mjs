import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY, createGame, marketFor } from '../js/game.js';
import { TRADES, stock } from '../js/market.js';
import { buildZone } from '../js/zone.js';
import { ZONES } from '../js/world.js';
import { statViolation } from '../js/items.js';
import { outdoorSurface, pathTo } from '../js/nav.js';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

async function start() {
  const g = createGame({seed:55});
  await g.start({name:'MarketTester',race:'hearthfolk',cls:'butcher',ruleset:'pve'});
  return g;
}

test('all trades are present and walkable in every plaza and all properties are staffed', () => {
  for (const def of [null,...ZONES]) {
    const z = def && buildZone(def.id), city = z ? z.cityLayout : CITY;
    const people = marketFor(z);
    const surface = z ? outdoorSurface(z.blockers,z.half,z.half,{radius:.4,boxes:z.boxes}) :
      outdoorSurface(CITY.blockers,...CITY.half,{boxes:CITY.boxes});
    assert.equal(new Set(people.map(p=>p.id)).size,people.length);
    for (const p of people) assert.ok(surface(p.x,p.z),p.id);
    for (const trade of Object.keys(TRADES)) {
      assert.ok(people.some(p=>p.trade===trade && !('landmark' in p)),(z?.id||'town')+' '+trade);
    }
    for (const plot of city?.plots || []) {
      const team = people.filter(p=>p.building===plot.id);
      assert.ok(team.some(p=>p.trade) && team.some(p=>p.job),plot.id);
      assert.equal(new Set(team.map(p=>p.figure)).size,2,plot.id);
      for (const p of team) assert.ok(Math.hypot(plot.door[0]-p.x,plot.door[1]-p.z)>1.4);
    }
    for (const [i,l] of (z?.landmarks || []).entries()) {
      if (/^(bld_(house_|store_|capital_|vane_warehouse)|town_store)/.test(l.model)) {
        assert.ok(people.some(p=>p.landmark===i && p.trade),z.id+' '+l.model);
        assert.ok(people.some(p=>p.landmark===i && p.job),z.id+' '+l.model);
      }
    }
    for (const b of city?.civic || []) if (b.w) assert.ok(people.some(p=>p.service===b.kind),b.id);
  }
});

test('local levels bound equipment and determine the strongest available brews', () => {
  for(const {levels} of ZONES) for(const trade of Object.keys(TRADES)) {
    const rows = stock(trade,levels);
    assert.ok(rows.length);
    assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
    for(const {item,price} of rows) {
      assert.ok(Number.isInteger(price) && price>0);
      if (item.type==='consumable') assert.ok(Number.isInteger(item.potency) && item.potency>0,item.name);
      if (item.type==='gear') {
        assert.ok(levels.includes(item.level));
        assert.ok(!statViolation(item),item.name);
      }
    }
  }
  assert.ok(stock('alchemist',[1,5])[0].item.potency < stock('alchemist',[24,25])[0].item.potency);
  assert.equal(stock('weaponsmith',[1,5])[0].item.rarity,'common');
  assert.equal(stock('weaponsmith',[24,25]).at(-1).item.rarity,'rare');
});

test('a complete purchase adds exactly one item and charges once, rejected purchases change nothing', async () => {
  const g = await start();
  const p = g.market.find(p=>p.trade==='weaponsmith');
  Object.assign(g.hero,{x:p.x,z:p.z});
  assert.equal(g.nearest().id,p.id);
  assert.ok(g.interact(p.id));
  const row = g.vendor.stock.find(r=>r.item.base==='great_weapon');
  const before = g.char.gold;
  assert.ok((await g.buyMarket(row.key,p.id)).ok);
  assert.equal(g.char.gold,before-row.price);
  assert.equal(g.char.bag.slots.filter(i=>i?.base==='great_weapon').length,1);
  assert.equal(row.item.uid,undefined);
  const reject = async (key,id) => {
    const state = JSON.stringify([g.char.gold,g.char.bag]);
    assert.equal((await g.buyMarket(key,id)).ok,false);
    assert.equal(JSON.stringify([g.char.gold,g.char.bag]),state);
  };
  g.char.gold = 500;
  await reject(row.key,'different stall');
  await reject('made-up sku',p.id);
  g.hero.x += 5; await reject(row.key,p.id); g.hero.x = p.x;
  g.hero.alive = false; await reject(row.key,p.id); g.hero.alive = true;
  g.char.gold = 0; await reject(row.key,p.id);
  g.char.gold = 500;
  g.char.bag.slots.fill({type:'gear',name:'Full'});
  await reject(row.key,p.id);
});

test('existing plaza pawnbrokers carry secondhand stock in each local level range', async () => {
  const g = await start();
  for (const z of [null,...ZONES.filter(d=>d.city)]) {
    g.enter(z?'field':'town',{zone:z?.id});
    const p = g.interactables().find(p=>p.kind==='vendor');
    Object.assign(g.hero,{x:p.x,z:p.z});
    assert.ok(g.interact(p.id));
    assert.equal(g.vendor.trade,'pawnbroker');
    assert.equal(g.vendor.stock[0].item.rarity,'poor');
    if (z) assert.deepEqual(g.vendor.levels,z.levels);
  }
});

test('every city keeps its doors, floors have working counters and the exit returns to the right street', async () => {
  const g = await start();
  for (const z of [null,...ZONES.filter(d=>d.city && d.city!=='brindlemarket')]) {
    g.enter(z?'field':'town',{zone:z?.id});
    const floors = new Set();
    for (const plot of (z ? g.zone.cityLayout : CITY).plots) {
      const [x,y] = plot.step;
      Object.assign(g.hero,{x,z:y});
      assert.equal(g.nearest().plot,plot.id);
      if (floors.has(plot.grid.join()) || !g.publicCounter(plot.id)) continue;
      floors.add(plot.grid.join());
      assert.ok(g.browseBuilding(plot.id),plot.id);
      const p = g.visit.merchant;
      assert.equal(g.market.length,2);
      for (const o of g.market) assert.ok(g.world.canStand(o.x,o.z));
      assert.notDeepEqual(pathTo(g.world.canStand,g.hero.x,g.hero.z,p.x,p.z,1.9),[]);
      assert.ok(g.interact(p.id));
      assert.equal(g.vendor.trade,p.trade);
      assert.ok(g.interact('exit'));
      assert.equal(g.zoneId,z?.id || null);
      assert.deepEqual([g.hero.x,g.hero.z],[x,y]);
    }
    assert.ok(floors.size);
  }
});

test('server seed includes the exact storefronts, prices and item rolls offered by the game', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261221210000_aotd_town_merchants.sql',import.meta.url),'utf8');
  const seed = execFileSync(process.execPath,[fileURLToPath(new URL('market-data.mjs',import.meta.url))],{encoding:'utf8'});
  // hay and leads came with the farming migration; the applied one stays as it is
  const farm = readFileSync(new URL('../../supabase/migrations/20261224180000_aotd_farming.sql',import.meta.url),'utf8');
  const rows = s => s.split(/\r?\n/).filter(l => l.startsWith('(')).map(l => l.replace(/[,;]$/,''));
  const added = rows(farm.slice(farm.indexOf('insert into aotd.market_goods')).split('on conflict')[0]);
  const old = rows(sql), want = rows(seed);
  assert.equal(added.length, 30);
  assert.deepEqual(want.filter(r => !added.includes(r)), old);
  assert.deepEqual(added.filter(r => !want.includes(r)), []);
});
