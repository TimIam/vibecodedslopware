// Aisle of the Damned: the first minutes of a new character. You start on the floor of your own shop with one thing left
// on the shelf. Somebody from your people's country needs exactly that, has no money, and pays with your first weapon:
// +1 to the stat your class wants most. It teaches the shop (the shelf and its price, the doors, the till) and the stat.
//
//   G.opening = createOpening(G, { say })
//   .begin()        you are in your shop and the scene starts (js/game.js G.start, when the page asks for it)
//   .running()      the scene has the shop: nobody else comes in, and what is on the shelf is the scene's own
//   .step(shop, dt) instead of Shop.stepShop while it runs      .tick()  every step: the story page once you are outside
//   .trade()        shake on it (or skip the scene): the weapon is yours      .stage, .who, .good, .item, .stat for js/ui-opening.js
//
// The weapon: a character is born with a plain "Worn" one, so nobody is ever without. The trade gives it its name and
// its +1: aotd.trade_opening on the server (20261226030000_aotd_opening_trade.sql), the same here offline.
import * as Shop from './shop.js';
import * as D from './data.js';

// who comes in, by race: what they came for, what they say on the way in, at the shelf, at the till, and when it is done
export const LOCALS = {
  hearthfolk: { name: 'Nan Oatcake', job: 'the baker', good: 'flour_sacks', owner: "Baker's", hello: 'Flour! Tell me you have flour.', look: 'The last sack. Oh, you beauty.',
    ask: 'The mill has stopped sending any, and I have forty loaves promised by noon.' },
  mosskin: { name: 'Old Tansy', job: 'the forager', good: 'mushroom_caps', owner: "Forager's", hello: 'Any mushroom caps left?', look: 'There they are. Just enough for the pot.',
    ask: 'Nothing has come up in the damp patch for a week, and the whole hollow is waiting for its soup.' },
  brassborn: { name: 'Pim Sprocket', job: 'the tinker', good: 'gear_grease', owner: "Tinker's", hello: 'Grease! Quickly, please!', look: 'Gearbox grease. The good kind.',
    ask: 'The lift is stuck between floors with my mother in it, and it squeaks at me.' },
  tuskling: { name: 'Hodge Bristle', job: 'the herder', good: 'thorn_jerky', owner: "Herder's", hello: 'You got jerky?', look: 'Ha! One left. Smells right, too.',
    ask: 'The herd moves tonight. Three days of walking, and nothing to chew on.' },
  glimmerfae: { name: 'Wick Farlight', job: 'the lamplighter', good: 'lantern_oil', owner: "Lamplighter's", hello: 'Is there any lantern oil?', look: 'One flask. That will do it!',
    ask: 'The last lamp on the jetty is going out, and there are boats still coming in.' },
};
export const PAYMENT = { sword: 'Sword', mace: 'Mallet', dagger: 'Knife', great_weapon: 'Cleaver', wand: 'Wand', staff: 'Staff' };
export const STAT = { bouncer: 'str', butcher: 'str', shift_lead: 'str', shoplifter: 'agi', stocker: 'agi', wrangler: 'agi', greeter: 'wis', mender: 'wis', hexer: 'int', auditor: 'int' };
export const weaponName = (race, base) => `${LOCALS[race]?.owner || "Neighbor's"} Old ${PAYMENT[base] || 'Tool'}`;
export const isWorn = it => !!it && /^Worn /.test(it.name) && it.rarity === 'common' && !Object.keys(it.stats || {}).length;

export function createOpening(G, { say, online, send }) {
  const O = { stage: null, who: null, good: null, item: null, stat: null, price: 0, busy: false };
  let cust = null, wait = 0, story = null;
  const shelf = shop => shop.fixtures.find(f => D.FIXTURES[f.type].slots);
  O.running = () => !!O.stage && O.stage !== 'leave';
  O.armed = () => !O.stage || O.stage === 'bye' || O.stage === 'leave';                 // before the trade your hands are empty
  O.has = (fixId, i) => O.running() && !!O.item && i === 0 && shelf(G.shop)?.id === fixId && !!shelf(G.shop).slots[0].item?.opening;
  O.setPrice = p => { if (Number.isFinite(p) && p >= 1) { O.price = Math.min(9999, Math.round(p)); const s = shelf(G.shop)?.slots[0]; if (s?.item?.opening) s.price = O.price; } return true; };
  O.customer = () => cust;
  O.payName = () => weaponName(G.char.race, G.char.equip.main_hand?.base);

  // Is this character's first time in the world still to come, and is the shop as a new one should be?
  O.wanted = () => { const c = G.char; return !!c && c.level === 1 && !c.xp && !c.flags.introSeen && !!G.store && !G.shop.packed && !!shelf(G.shop) && !shelf(G.shop).slots[0].item && !!Shop.checkouts(G.shop).length && !!c.equip.main_hand
    && (online() ? isWorn(c.equip.main_hand) : c.equip.main_hand.name !== O.payName()); };
  // a scene cut short by closing the page left its good on the shelf and its customer on the floor of the offline save
  O.tidy = () => { if (!G.shop) return; for (const f of G.shop.fixtures) (f.slots || []).forEach((s, i) => { if (s?.item?.opening) f.slots[i] = { ...s, item: null, price: 0 }; }); G.shop.customers = G.shop.customers.filter(c => c.state !== 'opening'); };
  O.begin = page => {
    O.who = LOCALS[G.char.race] || LOCALS.hearthfolk; O.good = D.GOODS[O.who.good]; O.stat = STAT[G.char.cls]; story = page || null;
    const w = G.char.equip.main_hand;
    if (!online() && w) { w.stats = {}; w.name = 'Worn ' + (PAYMENT[w.base] || 'Tool'); }
    O.item = { ...D.makeGood(O.who.good, 1), opening: true }; O.price = O.good.fair; O.stage = 'shelf'; cust = null;
    G.rebuildHero?.();
  };
  // The page says what the player has looked at; the rest is seen from the shop itself.
  O.saw = what => { if (O.stage === 'shelf' && what === 'shelf') O.stage = 'open'; };

  O.step = (shop, dt) => {
    if (G.mode !== 'shop') return;                                 // out of the door already? They wait until you are back.
    const f = shelf(shop), co = Shop.checkouts(shop)[0]; if (!f || !co) { O.trade(); return; }
    // the server's word on the shop may come at any moment and knows nothing of this: put the scene back into it
    if (O.item && !f.slots[0].item) f.slots[0] = { ...f.slots[0], item: O.item, price: O.price };
    if (shop.customers.length !== (cust ? 1 : 0) || (cust && shop.customers[0] !== cust)) shop.customers = cust ? [cust] : [];
    if (O.stage === 'open' && shop.open) { O.stage = 'come'; wait = 1.2; }
    if (O.stage === 'shelf' && shop.open) { O.stage = 'come'; wait = 1.2; }      // some go straight for the doors
    if (O.stage === 'come' && (wait -= dt) <= 0) {
      const [dx, dz] = [shop.door, shop.d - 1];
      cust = { id: shop.nextCust++, x: dx + 0.5, z: shop.d + 0.6, face: Math.PI, state: 'opening', emote: null, model: 'customer_villager', say: O.who.hello, path: [[dx + 0.5, dz + 0.5], ...Shop.findPath(shop, [dx + 0.5, dz + 0.5], Shop.accessCell(shop, f))] };
      shop.customers = [cust]; O.stage = 'look'; wait = 2.6;
    } else if (O.stage === 'look') {
      if (Shop.stepWalk(cust, dt)) {
        const a = Shop.accessCell(shop, f); cust.face = Math.atan2(f.x + 0.5 - (a[0] + 0.5), f.z + 0.5 - (a[1] + 0.5));
        if (cust.say !== O.who.look) { cust.say = O.who.look; cust.emote = { type: 'fair', t: 9 }; }
        if ((wait -= dt) <= 0) {
          f.slots[0] = { ...f.slots[0], item: null, price: 0 }; cust.carrying = O.item; O.item = null; cust.emote = null; cust.say = null;
          const s = Shop.queueSpot(shop, co, 0); cust.path = Shop.findPath(shop, [cust.x, cust.z], [Math.floor(s[0]), Math.min(shop.d - 1, Math.floor(s[1]))]); O.stage = 'till';
        }
      }
    } else if (O.stage === 'till') {
      if (Shop.stepWalk(cust, dt)) { cust.face = Math.atan2(co.x + 1 - cust.x, co.z + 0.5 - cust.z); cust.say = 'Hello? Shopkeeper?'; if (G.playerAtTill()) { O.stage = 'trade'; cust.say = null; } }
    } else if (O.stage === 'bye') {
      if (Shop.stepWalk(cust, dt)) { cust = null; shop.customers = []; O.stage = 'leave'; }
    }
  };
  O.trade = async () => {
    if (!O.running() || O.stage === 'bye' || O.busy) return false;
    O.busy = true;
    try {
      const w = G.char.equip.main_hand;
      if (online()) { const r = await send(); if (!r.ok && !/waiting to trade/.test(r.error || r.reason || '')) { say('The trade did not go through. Try again.', 'warn'); return false; } await G.syncServer(); }
      else if (w) { w.name = weaponName(G.char.race, w.base); w.stats = { [O.stat]: 1 }; }
      const got = G.char.equip.main_hand;
      say(`${O.who.name} trades you ${got?.name || 'a weapon'} for the ${O.good.name.toLowerCase()}.`, 'loot');
      const f = shelf(G.shop); if (f?.slots[0].item?.opening) f.slots[0] = { ...f.slots[0], item: null, price: 0 };
      O.item = null; Shop.setOpen(G.shop, false);
      if (cust) { cust.say = 'Bless you. Mind how you go!'; cust.emote = null; const d = [G.shop.door, G.shop.d - 1]; cust.path = [...Shop.findPath(G.shop, [cust.x, cust.z], d), [d[0] + 0.5, G.shop.d + 0.8]]; O.stage = 'bye'; }
      else { O.stage = 'leave'; G.shop.customers = []; }
      G.rebuildHero?.(); G.saveLocal?.();
      return true;
    } finally { O.busy = false; }
  };
  O.tick = () => {
    if (!O.stage || (G.mode !== 'field' && G.mode !== 'town')) return;
    if (story) { G.popup = { ...story, fly: true }; story = null; G.char.flags.introSeen = true; }
    if (O.stage === 'leave') O.stage = null;
    else if (O.stage === 'bye') { cust = null; G.shop.customers = []; O.stage = null; }
  };
  return O;
}
