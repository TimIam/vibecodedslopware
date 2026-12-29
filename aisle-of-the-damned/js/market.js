// Public traders work the street side of a building. Its door still belongs
// to the property system, including when a player buys or rents it.
import { hashStr, rng } from './rng.js';
import * as I from './items.js';
import { GOODS } from './data.js';

export const TRADES = {
  weaponsmith: { name: 'Weaponsmith', model: 'staff_guard', color: '#bb4933', bases: ['sword','mace','dagger','great_weapon','bow','thrown'] },
  armorsmith: { name: 'Armorsmith', model: 'staff_stocker', color: '#547ba6', bases: ['plate_chest','mail_chest','shield','plate_head','mail_head','plate_hands','mail_hands'] },
  alchemist: { name: 'Alchemist', model: 'customer_adventurer', color: '#489c7c' },
  tailor: { name: 'Tailor', model: 'customer_villager', color: '#b3578b', bases: ['cloth_chest','cloth_head','cloth_shoulders','cloth_legs','cloth_feet'] },
  leatherworker: { name: 'Leatherworker', model: 'staff_stocker', color: '#bb713a', bases: ['leather_chest','leather_head','leather_hands','leather_legs','leather_feet'] },
  jeweler: { name: 'Jeweler', model: 'staff_cashier', color: '#8560a7', bases: ['ring','neck','trinket','relic'] },
  luthier: { name: 'Luthier', model: 'staff_barker', color: '#397f95', bases: ['horn','lute','drum'] },
  arcanist: { name: 'Arcanist', model: 'customer_adventurer', color: '#7356b1', bases: ['staff','wand','tome'] },
  grocer: { name: 'Grocer', model: 'customer_villager', color: '#859943' },
  supplier: { name: 'Craft supplier', model: 'staff_cashier', color: '#c58225' },
  pawnbroker: { name: 'Pawnbroker', model: 'staff_janitor', color: '#927356', bases: ['ring','neck','dagger','mace'] },
};
const trades = Object.keys(TRADES);
const assistants = [
  ['Porter','staff_stocker'], ['Street sweeper','staff_janitor'], ['Watch officer','staff_guard'],
  ['Town crier','staff_barker'], ['Bookkeeper','staff_cashier'], ['Courier','customer_adventurer'],
];
function assistant(seed, merchantModel) {
  const team = assistants.filter(([,model]) => model !== merchantModel);
  return team[(hashStr(seed+'-job') >>> 0) % team.length];
}
const civic = { bank: ['Bank teller','staff_cashier'], guild: ['Guild steward','staff_guard'],
  smithy: ['Forge apprentice','staff_stocker'], inn: ['Innkeeper','customer_villager'] };
const first = 'Alba Bram Clover Dot Ember Finch Gull Hollis Iris Joss Kit Linn Moss Nix Olive Pip Quill Rue Sage Tansy Vale Wren'.split(' ');
const last = 'Ash Bell Buckle Button Chalk Copper Docket Flax Glint Hearth Ink Knot Ledger Mint Needle Pike Reed Spindle Thimble Wick'.split(' ');
const person = id => {
  const h = hashStr(id) >>> 0;
  return first[h % first.length] + ' ' + last[(h >>> 12) % last.length];
};
const OUT = 2.35;
const round = n => Math.round(n * 100) / 100;

// Select positions once on zone entry, using the finished walking surface.
// Never add terrain blockers or consume the world generator's random stream.
export function buildMarket(zone, city, canStand, reserved = []) {
  const area = zone?.id || 'town', people = [], keep = [...reserved];
  const spot = (key, trade, x, z, rot, extra = {}) => {
    x = round(x); z = round(z);
    if (!canStand(x,z) || keep.some(p => (p.x-x)**2 + (p.z-z)**2 < 1.5**2)) return false;
    const id = 'market:' + area + ':' + key;
    const [role,model] = extra.job || [TRADES[trade].name,TRADES[trade].model];
    const p = { id, kind: extra.job ? 'worker' : 'merchant', trade, area, x, z, rot,
      role, figure: model, label: role, name: person(id), ...extra };
    people.push(p); keep.push(p);
    return true;
  };
  // Work out from either side of the threshold, keeping the door itself clear.
  function frontage(b, key, trade, side, extra) {
    const r = b.rot || 0, c = Math.cos(r), s = Math.sin(r);
    for (const out of [.85,1.55,2.4,3.3]) for (const along of [1.95,-1.95,2.65,-2.65,0]) {
      if (spot(key,trade,b.door[0]+out*s+along*side*c,b.door[1]+out*c-along*side*s,r,extra)) return true;
    }
    return false;
  }
  if (city) {
    const plots = [...city.plots].sort((a,b) => (a.x*a.x+a.z*a.z) - (b.x*b.x+b.z*b.z) || a.id.localeCompare(b.id));
    for (const b of [...plots,...city.civic]) if (b.door) keep.push({x:b.door[0],z:b.door[1]});
    for (const b of city.civic) if (civic[b.kind]) frontage(b,b.id,null,1,{ job:civic[b.kind], service:b.kind });
    // One of each on the innermost streets. Further out, districts favour their own trades.
    const districts = { craftsmen: ['tailor','weaponsmith','leatherworker','armorsmith','luthier'],
      docks: ['supplier','grocer','pawnbroker'], lantern_hill: ['jeweler','arcanist','alchemist'] };
    const jobs = new Map();
    for (const [i,b] of plots.entries()) {
      const pool = districts[b.district] || trades;
      const trade = trades[i] || pool[(hashStr(b.id) >>> 0) % pool.length];
      frontage(b,b.id,trade,1,{ building:b.id });
      jobs.set(b.id,assistant(b.id,TRADES[trade].model));
    }
    for (const b of plots) {
      const job = jobs.get(b.id);
      frontage(b,b.id+'-worker',null,-1,{ job, building:b.id });
    }
  } else {
    // Wayside plazas have no lots. Leave the radial roads and the central quest circle open.
    for (const [i,trade] of trades.entries()) {
      for (let j=0;j<48;j++) {
        const a = (i + .35 + (j % 8) * .095) * 2*Math.PI/trades.length, r = 16 + Math.floor(j/8);
        if (spot(trade,trade,Math.cos(a)*r,Math.sin(a)*r,-Math.PI/2-a,{ stall:true })) break;
      }
    }
  }
  if (!city) for (const [i,job] of assistants.entries()) {
    const a = (i+.5)*2*Math.PI/assistants.length;
    spot('helper-'+i,null,Math.cos(a)*12.8,Math.sin(a)*12.8,-Math.PI/2-a,{job});
  }
  for (const [i,b] of (zone?.landmarks || []).entries()) {
    if (!/^(bld_(house_|store_|capital_|vane_warehouse)|town_store)/.test(b.model)) continue;
    const trade = b.model.includes('warehouse') ? 'supplier' : trades[i%trades.length], first = people.length;
    for(let j=0;j<48;j++) {
      const a = b.rot + (j%8) * Math.PI/4, r = 5 + 1.6 * Math.floor(j/8);
      const x=b.x+Math.sin(a)*r, z=b.z+Math.cos(a)*r;
      if (spot('building-'+i,trade,x,z,a,{ landmark:i })) {
        for (const side of [2,-2,3,-3]) if (spot('helper-building-'+i,null,x+Math.cos(a)*side,z-Math.sin(a)*side,a,
          { landmark:i, job:assistant(area+i,TRADES[trade].model) })) break;
        if (b.model.includes('warehouse')) for (const p of people.slice(first)) outFront(p);
        break;
      }
    }
  }
  // Vane's stores are drawn 7 m out to the front (docks, porch, the cottage), past the circles that block the way: whoever
  // sells there stands in front of all that, not in it. The server keeps the old spot (aotd.market_stands) and sells within
  // 5 m of it, so it stays in `stand`; OUT and the 2.6 m from which a shop opens (game.js nearest) stay within those 5.
  function outFront(p) {
    const x = round(p.x+Math.sin(p.rot)*OUT), z = round(p.z+Math.cos(p.rot)*OUT);
    if (canStand(x,z)) Object.assign(p, { stand:[p.x,p.z], x, z });
  }
  return people;
}

// A rank is the area's level range, never the shopper's level. Stock and prices
// are stable across visits. The SQL generator reads these exact offers.
export function stock(trade, levels) {
  const [low,high] = levels, rows = [];
  function offer(key,item,price) { rows.push({key,item,price}); }
  const bases = TRADES[trade]?.bases;
  if (bases) {
    for (const level of [low,high]) {
      const rarity = trade === 'pawnbroker' ? (level === low ? 'poor' : 'common') :
        level === low ? (low >= 12 ? 'uncommon' : 'common') : (high >= 16 ? 'rare' : 'uncommon');
      for (const base of bases) {
        const key = base + '-' + level;
        const item = I.makeItem(rng(hashStr(trade+key+rarity)),{level,base,rarity});
        delete item.uid;
        offer(key,item,Math.ceil(item.fair * 1.45));
      }
    }
  } else if (trade === 'alchemist') {
    const level = I.RECIPE_LEVELS.filter(n => n <= (high === I.MAX_LEVEL ? high : low)).at(-1);
    for (const [id,c] of Object.entries(I.CONSUMABLES)) {
      const recipe = I.RECIPE['alchemist:'+id+':'+level];
      if (!recipe) continue;
      const fair = Math.max(2,Math.round(recipe.mats.reduce((sum,m)=>sum+I.MATERIALS[m.id].fair*m.qty,0)*.75));
      offer(id,{type:'consumable',id,name:c.name,level,effect:c.effect,stat:c.stat||null,
        potency:Math.round((c.base+c.per*level)*I.QUALITY[94].mult),quality:94,qty:1,fair,rarity:'common',tradable:true,bound:false},Math.ceil(fair*1.35));
    }
  } else if (trade === 'supplier') {
    for (const m of Object.values(I.MATERIALS)) if (m.source === 'vendor') offer(m.id,I.makeMat(m.id),m.fair);
  } else if (trade === 'grocer') {
    const goods = ['flour_sacks','slime_jelly','mushroom_caps','kelp_crisps','thorn_jerky','honeycomb','orchard_cider','dragon_pepper'];
    for (const id of goods.slice(0,4+Math.floor(low/6))) {
      const g=GOODS[id];
      offer(id,{id,name:g.name,type:'good',qty:1,rarity:'common',fair:g.fair},Math.ceil(Math.max(g.fair,g.sticker)*1.3));
    }
  }
  return rows;
}
