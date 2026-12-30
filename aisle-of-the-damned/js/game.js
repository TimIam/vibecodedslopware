// The game state and simulation: character, the world's zones (world.js), Brindlemarket, dungeon instances,
// the Two Rocks, quests and the story, professions, your shop, visiting neighbours, PvP duels. No DOM and no
// three.js, so it runs (and is tested) in node too. main.js renders it.
//
// Combat is js/combat.js through the fight.js adapter (one engine for the client, the duel sim and a future
// server). Server-backed state goes through online.js; the local save stays the offline path.
import * as Bag from './bag.js';
import * as Cart from './cart.js';
import * as Home from './home.js';
import { createOpening } from './opening.js';
import * as Shop from './shop.js';
import { slide, findPath, walker } from './dungeon.js';
import { createGround } from './hazards.js';
import { outdoorSurface, pathTo, navCache } from './nav.js';
import { march } from './formation.js';
import * as Yard from './yard.js';                      // the yard behind your building and its back door
import { cliffLine } from './land.js';
import { bridgeEnds, fishingWater, castSpot } from './water.js';
import { createChop, nodeLabel, didWhat, beyondYou } from './wild.js';
import { createSwim, WADE } from './swim.js';
import { createStream, streamPoints } from './stream.js';
import { SLEEP_R } from './scale.js';
import * as F from './fight.js';
import { steer } from './steer.js';
import { dashTo, pullTo, placeBy } from './reach.js';      // where a charge, a pull or a summons puts somebody
import * as D from './data.js';
import * as Net from './online.js';
import { attachPlan } from './group-plan.js';      // what the group is up to: they lead the way, start fights, ask
import { attachOrders } from './orders.js';      // marks and orders to the group
import { attachWaypoints } from './waypoints.js';
import { attachControl, onlyHolds } from './control.js';      // crowd control: what is left alone, and the attack that stops for it
import { canGo } from './hover.js';      // a skill on whoever is under the pointer
import { attachAgents } from './agents-play.js';      // the computer-run players of an agent server
import { attachGrowth } from './growth.js';      // they earn XP and level as you do
import * as W from './world.js';
import * as I from './items.js';
import * as Q from './quests.js';
import * as Z from './zone.js';
import * as Craft from './crafting.js';
import { createTwoRocks, stepTwoRocks, noteEvents, grubbOf, repossessors, encounterStatus } from './grubb.js';
import { CLASSES, SOLO_CHIME, RAISES, hiddenVersion } from './classes.js';
import { sneakMove } from './field-kits.js';
import { RESPAWN, canRespawn } from './camps.js';
import { explore } from './exploration.js';
import { LEGENDARIES } from './story.js';
import { rng, hashStr } from './rng.js';
import * as WBoss from './worldboss.js';
import { ECON, repairCost, PROPERTY } from './economy.js';
import * as City from './city.js';
import * as Prop from './property.js';
import { attachTravel, stableGround, stableSolids } from './travel.js';
import { attachBuyback } from './buyback.js';
import { attachTrade } from './trade.js';
import { attachCommissions } from './commission-play.js';
import { attachCorpseRun, retryable } from './corpse-run.js';
import { attachGhost } from './ghost.js';
import { attachFlight } from './fly.js';
import * as KeepUp from './keep-up.js';
import { passOn } from './threat.js';
import { attachRaise } from './raise.js';
import { attachSiege, understockDoor } from './siege/siege.js';      // the siege endgame (docs/SIEGE.md)
import { attachSiegePages } from './siege/pages.js';
import { siegeNet } from './siege/net.js';
import { siegeDrops } from './siege/loot.js';
import { attachCrossing } from './crossing.js';   // walking from one zone into the next
import * as Corpse from './corpse.js';
import { attachFarm } from './farm-play.js';   // beds and fruit trees in your yard (docs/FARMING.md)
import { standing } from './clearance.js';
import { createHerd } from './livestock.js';   // the cow or sheep on your lead, and the pasture in your yard
import { wallsOf, solidsOf } from './solids.js';
import { forestOf } from './forest.js';      // every ordinary tree can be felled
import { Perch } from './perch.js';
import { Leap, landing } from './leap.js';
import * as Folk from './townsfolk.js';   // townsfolk on the streets and guards at the gates (decoration with a sword arm)
import { buildMarket, stock } from './market.js';
import { attachDungeonQuests } from './dungeon-quests-run.js';
import { THINGS } from './dungeon-quests.js';
import { Hop, rising, DOWN, JUMP } from './jump.js';
import { createMeter } from './meter.js';      // who did how much damage and healing
import { createShare } from './dungeon-share.js';   // a group in one dungeon: the same monsters for all of them

const C = F.C;
// Brindlemarket is js/city.js's trade city: ~350 buildings on 17 streets in six districts, every one a property
// (js/property.js). TOWN is the view of it other modules read: its size, the civic spots by id, the city itself.
export const CITY = City.buildCity('brindlemarket');
const civicSpot = (id, kind = id) => { const c = CITY.civic.find(x => x.id === id); return { id, kind, label: c.label, x: c.x, z: c.z, door: c.door, r: 0.8, model: c.model || c.npc, rot: c.rot || 0, w: c.w, d: c.d, pvpOnly: !!c.pvpOnly }; };
const GATE = CITY.gates[0];
export const TOWN = {
  half: CITY.half, city: CITY, houses: [], spawn: CITY.spawn, arrival: CITY.arrival,
  spots: [
    civicSpot('lettings'),
    { id: 'gate', kind: 'gate', label: GATE.label, x: GATE.x, z: GATE.z, door: GATE.door, r: 0.8, model: 'town_gate', rot: GATE.rot },
    civicSpot('vendor'), civicSpot('smithy'), civicSpot('guild'), civicSpot('cellar'), civicSpot('duel'),
    civicSpot('bank'), civicSpot('inn'), civicSpot('auction'), civicSpot('fountain'),
  ],
};
const townSpot = id => TOWN.spots.find(s => s.id === id);
const STUDIO_STAIRS = Home.HOME.stairs;      // the foot of the stairs in a studio flat's shop (js/home.js)
const townFree = outdoorSurface(CITY.blockers, ...CITY.half, 0, { boxes: [...CITY.boxes, ...stableSolids('town')] });   // every building a box (js/nav.js)
// The shop room is centred on the origin; its size is the building's grid (main.js and shop-view.js read these).
let SHOP_OFF = [Shop.SHOP_W / 2, Shop.SHOP_D / 2];
export const setShopRoom = shop => { SHOP_OFF = [shop.w / 2, shop.d / 2]; };
export const shopToWorld = (x, z) => [x - SHOP_OFF[0], z - SHOP_OFF[1]];
export const worldToShop = (x, z) => [x + SHOP_OFF[0], z + SHOP_OFF[1]];
const DUNGEON_ZONE = Object.fromEntries(W.DUNGEONS.map(d => [d.id, d.entrances[0]]));
// A commissioned craft (a legendary chain's craft_order step): a master of that profession makes one attempt
// per fee, at items.js's quality odds for max skill on a level-25 recipe. A character who is that craftsman
// (skill for a level-25 recipe) makes the attempt for free at their own odds.
export const CRAFT_ORDER = { fee: ECON.craftOrderFee, level: W.MAX_LEVEL };
// The quick slots (the potion keys): what each one drinks or throws until you put something else on it.
export const QUICK_SLOTS = 4;
export const QUICK_DEFAULT = ['healing_tonic', 'pepper_bomb', 'shiv_poison', 'vigor_elixir'];
export const WEAR_MAX = 1.2;             // gear is worn out at economy.js ECON.repair.wornAt (1); it cannot get much worse
export const WORLD_BOSS_RESPAWN = 180;   // seconds
// Rare spawns (zone.js out.rares): up about half the times you arrive, back 20-40 minutes after a kill, tougher
// than a champion, and they drop like a boss (one rare-or-better piece guaranteed, a shot at epic and legendary).
export const RARE = { upChance: 0.5, downMin: 1200, downMax: 2400, hpMult: 1.8, hitMult: 1.15, scale: 1.35, coinMult: 8, xpMult: 2, seenR: 70 };
// Where to go for the steps whose text does not say (shown after the step in the quest log and tracker).
const STEP_HINT = {
  craft_order: '(Place the commission at the Smithy or with any crafting supplier: the crafting window lists it.)',
  overtime: '(The Overtime door stands beside the dungeon\'s own entrance.)',
};

// The town's NPCs: Act 1 cast and Brindlemarket's quest givers.
function townNpcs() {
  const out = [];
  for (const [id, n] of Object.entries(Z.STORY_NPC_NAMES)) { const s = Z.storyInTown(id); if (s) { const at = CITY.npcSpots[id] || [s[1], s[2]]; out.push({ id, kind: 'story', name: n, x: at[0], z: at[1] }); } }
  Z.townQuestGivers().forEach((n, i) => { const at = CITY.npcSpots['giver_' + i] || [i * 3 - 6, 6]; out.push({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: at[0], z: at[1] }); });
  return out;
}

// Shared by the runtime and the server catalogue generator.
export function marketFor(zone, canStand) {
  if (!zone) return buildMarket(null, CITY, townFree, townNpcs());
  return buildMarket(zone, zone.cityLayout, canStand || outdoorSurface(zone.blockers,zone.half,zone.half,{radius:.4,boxes:zone.boxes}), zone.npcs);
}
// A field's ground with what the zone itself puts there (the server knows it as well), for who stands where; and what
// bodies walk on: trees and dressing are in the way too (js/solids.js). more: a city's furniture, once it is there.
// fieldSurface keeps out of the water; openSurface is the same with the rivers and lakes open, for whoever swims (js/swim.js).
const boxesOf = zone => [...zone.boxes, ...stableSolids(zone.id)];
const openGround = zone => outdoorSurface(zone.blockers, zone.half, zone.half, { radius: .4, boxes: boxesOf(zone), portals: zone.water?.bridges.map(bridgeEnds) });
export const fieldSurface = (zone, more = []) => outdoorSurface([...wallsOf(zone, standingIn(zone)), ...more], zone.half, zone.half, { radius: .4, boxes: boxesOf(zone), portals: zone.water?.bridges.map(bridgeEnds) });
const openSurface = (zone, more = []) => outdoorSurface([...wallsOf(zone, standingIn(zone)).filter(b => !b.low), ...more], zone.half, zone.half, { radius: .4, boxes: boxesOf(zone).filter(b => !b.low) });
function layGround(w, zone, more) {
  w.canStand = w.canWalk = fieldSurface(zone, more);   // boxes: a capital's city buildings and walls (zone.js)
  if (zone.water) w.canStand = openSurface(zone, more);
  w.cliff = w.canStand.cliff = w.canWalk.cliff = cliffLine(zone);      // for the way round one, and who does not notice you across it
  if (zone.water) w.swim = createSwim(zone, w.canStand, w.canWalk);
}
// Everybody who stands somewhere in a field zone, or (null) in Brindlemarket, as [{ x, z, rot, trade }]: the scenery keeps
// out of them (js/clearance.js). It can be asked before the zone is entered: the ground ahead is dressed early.
const stood = new Map();
export function standingIn(zone) {
  const key = zone?.id || 'town'; if (stood.has(key)) return stood.get(key);
  const canStand = zone ? openGround(zone) : townFree, npcs = zone ? zone.npcs : townNpcs();
  const place = Folk.placeOfGame(zone ? 'field' : 'town', zone, CITY, npcs.map(n => [n.x, n.z]));
  const all = [...npcs, ...marketFor(zone, canStand), ...(place ? Folk.guardPosts(place) : []), ...stableGround(key), ...(zone ? [] : TOWN.spots.filter(s => !s.w && !/^(fountain|gate|cellar)$/.test(s.kind)))];
  stood.set(key, all);
  return all;
}
// Quill already has a model and an interaction in the old town squares.
// Give that same NPC a catalogue without spawning a second person there.
export function plazaVendor(zone) {
  const p = zone ? zone.npcs.find(n=>n.kind === 'vendor') : townSpot('vendor');
  if (!p) return null;
  const area = zone?.id || 'town';
  return {id:'market:'+area+':quill', area, trade:'pawnbroker', name:'Quill', role:'Pawnbroker',
    x:p.door?.[0] ?? p.x, z:p.door?.[1] ?? p.z, plaza:true};
}
// A class's starting weapons and chest, rolled by items.js (common, level 1) so every skill that needs a slot works.
// A new hero starts with its class's signature piece where it has one (js/chars.js GEAR: the bouncer's club, the
// greeter's megaphone, the stocker's cans), so a level 1 character already looks like its class. Type only: the
// same common level 1 roll as any other starter.
const STARTER_TYPE = { bouncer: { main_hand: 'mace' }, shift_lead: { main_hand: 'mace' }, stocker: { ranged: 'thrown' }, greeter: { instrument: 'horn' } };
function starterKit(r, cls) {
  const cg = I.CLASS_GEAR[cls], out = {}, sig = STARTER_TYPE[cls] || {};
  for (const s of ['main_hand', 'off_hand', 'ranged', 'instrument']) if (cg[s].length) out[s] = I.makeItem(r, { base: cg[s].includes(sig[s]) ? sig[s] : cg[s][0], level: 1, rarity: 'common', profile: cls });
  out.chest = I.makeItem(r, { base: `${cg.armor}_chest`, level: 1, rarity: 'common', profile: cls });
  return out;
}
export function newCharacter({ name, race, cls, ruleset }, r = rng(hashStr(name || 'x'))) {
  const raceDef = W.RACE[race] || W.RACES[0];
  return { name: name || 'Delver', race: raceDef.id, cls: cls || 'bouncer', ruleset: ruleset || 'pve', level: 1, xp: 0, gold: 60, bag: Bag.newBag(), equip: starterKit(r, cls || 'bouncer'),
    kills: 0, shop: null, zone: raceDef.startZone, pos: null, quests: Q.newQuestState(), prof: Craft.newProfessions(name || 'you'), flags: {},
    wear: 0, quick: [null, null, null, null], buffs: [], rocks: [null, null], cart: Cart.hasCart(cls) ? Cart.newCart() : null };
}

export function createGame({ seed = 1, share = {} } = {}) {      // share: how a shared dungeon talks (tests: a clock and a wire of their own)
  D.setItemsModule(I);
  const classes = Object.fromEntries(Object.entries(CLASSES).map(([id, c]) => [id, { id, name: c.name, roles: c.roles, desc: c.fantasy, armorType: c.armor, resource: c.resource.type, abilities: c.abilities }]));
  const G = {
    mode: 'title', classes, time: 0, seed, r: rng(seed), char: null, server: null, hero: null, world: null, floor: null, zone: null, zoneId: null, inst: null,
    ground: [], chests: [], corpses: [], nodeCd: {}, target: null, looking: null, picked: null /* { id, name }: the player last clicked or named in /target */, moveTo: null, pending: null, input: { dx: 0, dz: 0 }, log: [], shop: null, visit: null, neighbors: [],
    others: [], party: [], duel: null, deathReport: null, fx: [], built: 0, enc: null, dialog: null, popup: null, ui: null, returnTo: null, respawns: [],
    netPending: { items: [], gold: 0, xp: 0, t: 0 }, soldListings: [], dungeonCleared: false, craftResult: null, wbDown: {}, rareDown: {}, storyLevel: 0,
    itemCd: {}, channel: null, lastPlayerDmg: -999, rocksReadyAt: 0, fishing: null, eating: null,
  };
  const say = (msg, kind = 'info', pressed = false) => { const last = G.log.at(-1); if (last && last.msg === msg && G.time - last.t < 1.5) return; G.log.push({ t: G.time, msg, kind, pressed }); if (G.log.length > 80) G.log.shift(); };
  G.say = say;
  G.herd = createHerd(G, { say });
  G.opening = createOpening(G, { say, online: () => Net.isOnline(), send: () => Net.tradeOpening() });      // js/opening.js: the first sale of a new character
  // A skill, bottle or pet button that did nothing this time: the line says why, and it sounds like any other press
  // (js/audio.js counts these), never like an error.
  G.refusals = 0;
  const refuse = G.refuse = msg => { G.refusals++; say(msg, 'warn', true); };
  G.xpToNext = L => (L >= W.MAX_LEVEL ? Infinity : W.xpToLevel(L));

  // ---------- character ----------
  G.clsDef = () => G.classes[G.char.cls];
  // what the gear still gives (economy.js: worn-out gear gives less) and what the bottles add on top
  const liveBuffs = () => (G.char.buffs || []).filter(b => b.until > G.time);
  const buffStats = it => (it.effect === 'buff' ? { [it.stat]: it.potency } : it.effect === 'meal' ? it.stats || {} : {});      // an elixir's one stat, or what a meal left you with
  const heroExtra = () => ({ wear: G.char.wear || 0, stats: liveBuffs().reduce((s, b) => { for (const [k, v] of Object.entries(buffStats(b.item))) s[k] = (s[k] || 0) + v; return s; }, {}) });
  G.gearStats = () => F.gearBonuses(G.char.cls, G.char.level, G.char.equip, heroExtra()).stats;
  G.rebuildHero = () => {
    if (G.hero && !G.pvp?.active) {
      F.refreshHero(G.hero, G.char.level, G.char.equip, undefined, heroExtra());
      addFieldSkill(G.hero);
    }
    return G.hero;
  };
  G.counts = () => Craft.bagCounts(G.char.bag);
  function addToBag(item) {
    if (!item.uid) item.uid = 'u' + Math.floor(G.r() * 1e9).toString(36) + (G.built++).toString(36);
    return Bag.addItem(G.char.bag, item);
  }
  G.give = item => addToBag(item);

  let stopPositions, stopShop, refreshing;
  G.refreshNeighbors = () => {
    if (!refreshing) refreshing = Net.listNeighbors().then(list => {
      G.neighbors = list;
      const visiting = G.visit && list.find(n => n.ownerId === G.visit.ownerId);
      if (visiting) Object.assign(G.visit.shop, visiting.shop);
      return list;
    }).finally(() => { refreshing = null; });
    return refreshing;
  };
  G.start = async ({ name, race, cls, ruleset, serverId, serverCharacterId, agents = false, opening = false }) => {
    G.opening.stage = null;
    stopPositions?.(); stopShop?.();
    const saved = await Net.loadCharacter(name);
    race ||= saved?.race || W.RACES[0].id;
    G.server = await Net.joinServer({ ruleset, name, cls, race, serverId, serverCharacterId, agents });
    const matches = saved && saved.cls === cls && saved.race === race && saved.ruleset === ruleset &&
      (!Net.isOnline() || (saved.serverCharacterId ? saved.serverCharacterId === Net.selfId() : !saved.server || saved.server === G.server.name));
    G.char = matches && saved.quests ? reviveChar(saved) : newCharacter({ name, race, cls, ruleset }, G.r);
    G.char.agents = !!G.server.agents;      // which kind of server it lives on (js/ui-menu.js lists local characters by it)
    restorePending(matches && Net.isOnline() ? saved.pending : null);
    G.shop = G.char.shop ? reviveShop(G.char.shop) : starterShop();
    // Offline cooldowns use simulation seconds, just like the buffs saved below.
    G.itemCd = {};
    for (const [category, left] of Object.entries(G.char.cooldowns || {})) {
      if (Number.isFinite(left) && left > 0) G.itemCd[category] = G.time + left;
    }
    G.party = [{ id: 'me', name: G.char.name, cls: G.char.cls, level: G.char.level, me: true }];
    G.agents.start(G.server);
    stopPositions = Net.onPositions(list => { G.others = G.agents.peers(list); wetPeers(); });
    if (!saved && !Net.isOnline()) { addToBag(D.makeGood('slime_jelly', 4)); addToBag(D.makeGood('mushroom_caps', 3)); addToBag(D.makeGood('bone_meal', 2)); }
    if (Net.hasServerCharacter()) {
      const loaded = await G.syncServer({ flush: false, initial: true });
      if (Net.isOnline() && !loaded.ok) throw new Error(loaded.error || 'Unable to load the character from this server.');
      G.char.bodies = []; G.char.lostFound = [];      // the server's, never a stale local copy
      await G.refreshBodies();
      if (G.bodies().length) say(`Your body still lies in ${G.zoneName(G.bodies()[0].zone)} (${Corpse.clock(G.bodies()[0])} left).`, 'warn');
      if (G.lostFound().length) say(`The Counting House is holding ${G.lostFound().length} stack${G.lostFound().length > 1 ? 's' : ''} for you in its Lost and Found.`, 'warn');
    }
    G.neighbors = await Net.listNeighbors();
    await G.refreshProperty();
    await G.ensureHome().catch(() => {});
    if (!G.store && saved?.shop?.fixtures?.length && !G.char.flags.cityNotice) say('Brindlemarket has grown into a city. Your store is packed up until it has a building: rent or buy one (press E at any door, or the Lettings office on the Market Square).', 'warn');
    G.char.flags.cityNotice = true;
    if (Net.isOnline()) {
      // Broadcasts only invalidate cached views. Prices, purchases and gold always come from RPCs.
      let pendingRefresh, ownerChanged = false;
      const remove = Net.onShopChange(house => {
        if (house !== G.shop.netId && G.mode !== 'town' && G.visit?.ownerId !== house) return;
        if (house === G.shop.netId) ownerChanged = true;
        if (pendingRefresh) return;
        pendingRefresh = setTimeout(() => {
          pendingRefresh = null;
          if (ownerChanged) G.syncServer();
          ownerChanged = false;
          if (G.mode === 'town' || G.mode === 'visit') G.refreshNeighbors();
        }, 600);
      });
      stopShop = () => { clearTimeout(pendingRefresh); remove(); };
    }
    const started = refreshStory();
    G.enter(G.char.zone === 'town' ? 'town' : 'field', { zone: G.char.zone, at: G.char.pos ? [G.char.pos.x, G.char.pos.z] : undefined });
    say(`Joined ${G.server.name} (${G.server.pop}/${G.server.cap})${G.server.online ? '' : ' - offline mode'}.`);
    if (ruleset === 'pvp') say((Net.isOnline() ? 'Players can attack outside safe towns. ' : '') + 'The Duel Post uses a practice rival. Only protected bag slots are safe in PvP.', 'warn');
    if (!G.char.flags.introSeen) {
      const intro = started.map(id => Z.storyChainFor(G.char.race).find(l => l.id === id)).find(l => l?.kind === 'race_intro');
      const R = W.RACE[G.char.race];
      const page = { title: intro ? `${R.name}: ${intro.title}` : R.name, text: `${R.lore}\n\n${intro ? intro.steps[0].text : ''}`, kind: 'story' };
      G.opening.tidy();
      if (opening && G.opening.wanted() && G.enter('shop') === 'shop') G.opening.begin(page);      // the page waits until you step outside
      else { G.popup = page; G.char.flags.introSeen = true; }
    }
    if (Net.isOnline()) await G.save();
    else G.saveLocal();
    return G.char;
  };
  function reviveChar(c) {
    const ch = { ...newCharacter(c, G.r), ...c };
    ch.bag = c.bag?.slots ? Bag.grow(Bag.cloneBag(c.bag)) : Bag.newBag();
    ch.cart = Cart.hasCart(ch.cls) ? Cart.cloneCart(c.cart) : null;      // the golem's basket keeps what it held
    ch.bank = Home.cloneBank(c.bank);                                     // the bank chest in your studio flat (js/home.js)
    ch.quests = { ...Q.newQuestState(), ...(c.quests || {}) };
    for (const o of ch.quests.owed || []) { delete o.asking; delete o.retryAt; }
    ch.prof = { ...Craft.newProfessions(c.name), ...(c.prof || {}) };
    ch.flags = c.flags || {};
    if (ch.flags.legendaries?.includes('leg_bag_holding_on')) Bag.upgradeToHoldingOn(ch.bag);
    ch.wear = c.wear || 0; ch.quick = Array.isArray(c.quick) ? c.quick.slice(0, QUICK_SLOTS) : [null, null, null, null];
    ch.rocks = Array.isArray(c.rocks) ? c.rocks : [null, null];
    ch.bodies = Array.isArray(c.bodies) ? c.bodies.filter(b => b && Array.isArray(b.items) && !b.pending) : [];   // corpse runs (js/corpse.js); online the server's replace these
    ch.lostFound = Array.isArray(c.lostFound) ? c.lostFound : [];
    ch.buyback = Array.isArray(c.buyback) ? c.buyback.map(r => ({ ...r })) : [];      // js/buyback.js
    ch.buffs = (c.buffs || []).filter(b => b?.item && b.left > 0).map(b => ({ item: b.item, until: G.time + b.left }));   // saved as time left
    return ch;
  }
  function starterShop() {
    // one shelf and the till by the door (shop.js starterLayout, as the server's open_store); the rest is bought
    const s = Shop.newShop(hashStr(G.char.name) || 7, G.char.name);
    for (const f of Shop.starterLayout([s.w, s.d])) Shop.placeFixture(s, f.type, f.x, f.z, f.rot);
    return s;
  }
  function reviveShop(saved) {
    // the floor it was saved on (the building's; setStore regrids if that changed); a save from before floors were
    // saved gets one that holds every fixture it had, so none is lost on the way to its building's floor
    let grid = Array.isArray(saved.grid) && saved.grid[0] > 0 ? saved.grid : null;
    if (!grid) { grid = [Shop.SHOP_W, Shop.SHOP_D]; for (const f of saved.fixtures || []) { const fp = D.FIXTURES[f.type] ? Shop.footprint(f.type, f.rot || 0) : { w: 1, d: 1 }; grid = [Math.max(grid[0], f.x + fp.w + 1), Math.max(grid[1], f.z + fp.d + 3)]; } }
    const s = Shop.newShop(saved.seed || 7, G.char.name, grid);
    for (const f of saved.fixtures || []) { const r = Shop.placeFixture(s, f.type, f.x, f.z, f.rot || 0); if (r.ok) f.slots?.forEach((sl, i) => { if (sl?.item && r.fixture.slots[i]) r.fixture.slots[i] = { item: sl.item, price: sl.price }; }); }
    s.ledger = saved.ledger || {}; s.cashier = saved.cashier || null; s.open = !!saved.open;
    s.staff = (saved.staff || []).filter(x => Shop.STAFF.some(y => y.id === x.id)); s.returnsDesk = !!saved.returnsDesk;
    if (Array.isArray(saved.returnable)) s.returnable = saved.returnable.slice(-Shop.RETURNS.keep);
    for (const k of ['time', 'day', 'earned', 'feesPaid', 'rentPaid', 'wagesPaid', 'tipsDay', 'tipsToday', 'tipsTotal', 'npcDay', 'npcSpent', 'caught', 'returned']) if (typeof saved[k] === 'number') s[k] = saved[k];
    return s;
  }
  G.snapshot = () => {
    G.survey?.save();
    return {
    ...G.char, bag: Bag.cloneBag(G.char.bag), server: G.server?.name, buffs: liveBuffs().map(b => ({ item: b.item, left: Math.round(b.until - G.time) })),
    pending: Net.isOnline() ? pendingSave() : G.char.pending,      // loot the server has yet to take: a reload goes on claiming it
    zone: G.mode === 'field' ? G.zoneId : G.mode === 'town' ? 'town' : G.char.zone, pos: G.hero && (G.mode === 'field' || G.mode === 'town') ? foothold() : G.char.pos,
    cooldowns: Object.fromEntries(Object.entries(G.itemCd).filter(([, until]) => until > G.time).map(([category, until]) => [category, until - G.time])),
    shop: { seed: G.shop.seed, grid: [G.shop.w, G.shop.d], open: G.shop.open, cashier: G.shop.cashier, ledger: G.shop.ledger, staff: G.shop.staff, returnsDesk: G.shop.returnsDesk, returnable: G.shop.returnable, earned: G.shop.earned, time: G.shop.time, day: G.shop.day, feesPaid: G.shop.feesPaid, rentPaid: G.shop.rentPaid,
      wagesPaid: G.shop.wagesPaid, tipsDay: G.shop.tipsDay, tipsToday: G.shop.tipsToday, tipsTotal: G.shop.tipsTotal, npcDay: G.shop.npcDay, npcSpent: G.shop.npcSpent, caught: G.shop.caught, returned: G.shop.returned, fixtures: G.shop.fixtures.map(f => ({ type: f.type, x: f.x, z: f.z, rot: f.rot, slots: f.slots })) },
    };
  };
  G.save = () => Net.saveCharacter(G.snapshot());
  G.saveLocal = () => {
    if (G.mode !== 'title' && G.char && G.hero && G.shop) Net.saveLocalCharacter(G.snapshot());
  };
  // A single kill can advance several objectives and a level. Save once after
  // the event settles, without a heartbeat or a dependency on pagehide firing.
  let checkpointQueued = false;
  function checkpoint() {
    if (checkpointQueued) return;
    checkpointQueued = true;
    queueMicrotask(() => { checkpointQueued = false; G.saveLocal(); });
  }
  G.saveSoon = checkpoint;
  function saveQuest(id) {
    checkpoint();
    if (!Net.isOnline()) return;
    const progress = Q.checkpoint(G.char.quests, id);
    if (progress) Net.saveQuestProgress(id, progress);
  }

  // ---------- modes ----------
  function addFieldSkill(h) {
    if (G.mode === 'field' && h.classId === 'greeter') h.abilities.push(SOLO_CHIME);
    const r = RAISES[h.classId]; if (r && G.mode !== 'duel' && h.level >= r.unlock) h.abilities.push(r);
  }
  function spawnHero(x, z) {
    const old = G.hero;
    const h = F.makeHero(G.world, G.char.cls, { x, z, name: G.char.name, level: G.char.level, equip: G.char.equip, extra: heroExtra() });
    addFieldSkill(h);
    h.race = G.char.race; h.purse = G.char.gold;
    for (const b of liveBuffs()) F.addConsumableAura(G.world, h, b.item, b.until - G.time);      // the bottles you drank come with you
    if (old) { h.hp = Math.max(1, Math.round(h.maxHp * Math.min(1, old.hp / old.maxHp || 1))); if (h.res.type !== 'rage') h.res.cur = Math.min(h.res.max, old.res.cur); }
    if (!old || old.hp <= 0) h.hp = h.maxHp;
    G.hero = h;
    return h;
  }
  // A group member's gear: what a player of that class and level would be wearing (an uncommon piece from
  // items.js in every slot the class fills), rolled once per member and level so it is the same in every zone.
  // Without it a companion fought bare: no gear power, and none of the skills that need a weapon in hand.
  // One who has levelled since it started (p.base, js/growth.js) wears the same things made for a higher level, a third
  // of them replaced at each: never worse than before, and not a new look every time.
  const allyKits = new Map();
  function allyKit(p, level) {
    const from = p.base < level ? p.base : level, key = `${p.id}:${p.cls}:${from}`, k = `${key}>${level}`;
    if (!allyKits.has(k)) {
      const r = rng(hashStr(key) + 1), cg = I.CLASS_GEAR[p.cls], kit = {};
      I.slotsForClass(p.cls).forEach((s, i) => {
        const weapon = ['main_hand', 'off_hand', 'ranged', 'instrument'].includes(s);
        if (s === 'off_hand' && kit.main_hand?.hands === 2) return;
        const base = weapon ? cg[s][0] : I.ARMOR_SLOTS.includes(s) ? `${cg.armor}_${s}` : s.startsWith('ring') ? 'ring' : s;
        if (I.BASE[base]) kit[s] = I.makeItem(r, { base, level: from === level ? level : Math.max(from, level - (level + i) % 3), rarity: 'uncommon', profile: p.cls });
      });
      if (allyKits.size > 60) allyKits.clear();
      allyKits.set(k, kit);
    }
    return allyKits.get(k);
  }
  function makeAlly(p, x, z) {
    const level = p.level || G.char.level;
    const a = F.makeHero(G.world, p.cls, { x, z, name: p.name, kind: 'ally', level, equip: allyKit(p, level) });
    a.partyId = p.id; if (G.agents.get(p.id)) a.raceId = G.agents.get(p.id).a.race;
    return a;
  }
  G.enter = (mode, opts = {}) => {
    if (G.pvp?.active) return G.mode;
    const homeCity = Home.homeCityOf(G.char?.race);
    if (mode === 'loft' && !G.home) { say('You have no studio flat yet.', 'warn'); return G.mode; }
    if ((mode === 'shop' || mode === 'loft' || mode === 'yard') && Net.isOnline() && G.hero && G.mode === 'field' && G.zone?.city?.id === homeCity && Home.atHome(G.char.race, { zone: G.zoneId, x: G.hero.x, z: G.hero.z }))
      Net.beatNow({ x: G.hero.x, z: G.hero.z, face: G.hero.face, zone: G.zoneId });     // the server sees you at the Studio Flats door (the bank chest's rule)
    if (mode === 'shop' && (!G.store || G.shop?.packed)) { say('You have no store yet: rent a stall or buy a building first (press E at any door in a city, or ask at the Lettings office on the Market Square).', 'warn'); G.ui = 'properties'; return G.mode; }
    if (mode === 'yard' && !G.home && (!G.store || G.shop?.packed)) { say('You have no yard yet: it is behind the building your store is in.', 'warn'); return G.mode; }
    const prev = G.mode, prevZone = G.zoneId;
    if (prev === 'dungeon') G.dq.end();
    if (G.char && G.hero && (prev === 'field' || prev === 'town')) { G.char.zone = prev === 'town' ? 'town' : prevZone; G.char.pos = foothold(); }
    opts = G.share.door(mode, opts);                // out of a shared run, or into the one your group has open
    G.mode = mode; G.target = null; G.moveTo = null; G.pending = null; G.ground = []; G.chests = []; G.corpses = []; G.respawns = []; G.stream = null;
    G.stopFishing(null); G.stopEating(null);        // the line and the plate stay behind
    G.hop.stop(); G.perch.clear(); G.leap.clear();
    // the pet comes through every door with you, except into a duel: there it waits outside, basket and all
    const pack = G.hero && G.world ? C.packPet(G.world, G.hero) : null;
    if (prev !== 'duel' || pack) G.petPack = prev === 'title' ? null : pack;
    G.world = F.newWorld(G.seed + Math.floor(G.time * 10));
    { const w = G.world; w.walkPet = (p, tx, tz, s, range) => steer(w, p, tx, tz, s, move, range); w.besideOwner = o => besideHero(o);
      w.dashTo = (e, x, z, foe) => e === G.hero ? (w.swim?.detour(e, x, z, foe) ? null : [x, z]) : dashTo(w, e, x, z, foe);      // (the hero's own way is looked at below, where he may be up on a rock)
      w.pullTo = (e, x, z) => pullTo(w, e, x, z); w.placeBy = (e, by) => placeBy(w, e, by); }
    G.haz?.leave(G.hero); G.haz = null;             // what the ground did to you stays there (js/hazards.js)
    G.floor = null; G.visit = null; G.duel = null; G.enc = null; G.inst = null; G.dungeonCleared = false; G.loft = null; G.yard = null;
    if (mode !== 'field') { G.zone = null; }
    let x = 0, z = 0;
    if (mode === 'town') {
      const from = opts.from || prev;
      const home = from === 'shop' && G.store?.city === 'brindlemarket' ? City.plotById(G.store.id) : null;
      const spot = home ? { id: 'home', door: home.exit } : from === 'field' ? { id: 'gate', door: [CITY.arrival[0], CITY.arrival[1] + 2] } : from === 'dungeon' ? townSpot('cellar') : null;
      [x, z] = opts.at || (spot ? [spot.door[0], spot.door[1] + (spot.id === 'gate' ? -2 : spot.id === 'home' ? 0 : 1.5)] : [...CITY.spawn]);
      G.world.canStand = townFree;
      if (!townFree(x, z)) [x, z] = CITY.spawn;      // a save from before the city grew, or a spot a building now stands on
      G.zoneId = null;
    } else if (mode === 'field') {
      const zid = opts.zone || G.char.zone || W.RACE[G.char.race].startZone;
      G.zoneId = zid; G.zone = Z.buildZone(zid); G.char.zone = zid;
      [x, z] = opts.at || Z.arrivalPoint(G.zone, opts.from);
      layGround(G.world, G.zone);
      [x, z] = roomNear(G.world.canStand, x, z);      // a save from before the trees were solid
      // camps stream in and out around the players (js/stream.js); a zone no bigger than SLEEP_R corner to corner spawns them all
      const camps = [...G.zone.camps];
      if (G.zone.twoRocks) {
        G.enc = createTwoRocks(G.world, { rock: G.zone.twoRocks.rock, otherRock: G.zone.twoRocks.otherRock, hp: opts.grubbHp });
        camps.push(...repoPatrols());
      }
      G.stream = fieldStream(camps);
      if (G.zone.half * 2 * Math.SQRT2 <= SLEEP_R) G.stream.wakeAll(); else G.stream.update([[x, z]]);
      if (G.char.level >= W.MAX_LEVEL) for (const wb of G.zone.worldBosses || []) if (!(G.wbDown[wb.id] > G.time)) spawnWorldBoss(wb);
      for (const r of G.zone.rares || []) {    // a rare is out about half the times you arrive; otherwise it may turn up later
        if (G.rareDown[r.id] > G.time) continue;
        if (G.r() < RARE.upChance) spawnRare(r);
        else G.rareDown[r.id] = G.time + (RARE.downMin + G.r() * (RARE.downMax - RARE.downMin)) / 2;
      }
      const fresh = !G.char.quests.visited?.includes(zid);
      if (fresh) { (G.char.quests.visited ||= []).push(zid); say(`${G.zone.name} (levels ${[...new Set(G.zone.levels)].join('-')})${G.zone.contested ? ' - contested' : ''}: ${G.zone.text}`); }
      else say(`${G.zone.name} (levels ${[...new Set(G.zone.levels)].join('-')}).`);
    } else if (mode === 'dungeon') {
      const did = opts.dungeon || 'dun_root_cellar';
      G.inst = Z.buildDungeon(did, opts.seed ?? (G.seed * 1000 + Math.floor(G.time)), { overtime: !!opts.overtime });
      G.inst.deaths = 0;
      G.floor = G.inst.floor;
      [x, z] = G.floor.start;
      G.world.canStand = walker(G.floor);
      for (const s of G.inst.spawns) if (!s.hold) wakeSpawn(s);        // hold: a wave of a dungeon job, called later (js/dungeon-quests.js)
      G.haz = createGround(G.floor, G.world, { seed: G.inst.seed, monsters: G.world.ents.filter(e => e.kind === 'monster'), careful: () => G.input.careful });
      G.chests = G.floor.chests.map((c, i) => ({ ...c, id: i }));
      G.portal = { x: G.floor.portal[0], z: G.floor.portal[1] };
      const D_ = W.DUNGEON[did];
      say(`${D_.name}${G.inst.overtime ? ' - OVERTIME' : ''} (level ${G.inst.level}, built for ${D_.recommended.tank} tank, ${D_.recommended.healer} healer, ${D_.recommended.dps} DPS). ${D_.recommended.note}`, 'warn');
      if (G.inst.overtime) say('Overtime: everything here is level 25 and every boss has one more trick than you remember.', 'warn');
    } else if (mode === 'shop') {
      setShopRoom(G.shop);
      if (prev === 'field' || prev === 'town') G.returnTo = { mode: prev, zone: prevZone, at: G.hero ? [G.hero.x, G.hero.z] : null };
      const back = prev === 'yard' && Yard.backDoor(G.shop);      // in from the yard: you stand just inside the back door
      const [dx, dz] = back ? shopToWorld(back.x + 0.5, back.z + 0.5) : prev === 'loft' ? shopToWorld(STUDIO_STAIRS[0] + 0.5, STUDIO_STAIRS[1] + 1.5) : shopToWorld(G.shop.door + 0.5, G.shop.d - 1.6);
      x = dx; z = dz;
      G.world.canStand = (px, pz) => shopFree(G.shop, px, pz);
      if (!G.world.canStand(x, z)) [x, z] = shopToWorld(G.shop.door + 0.5, G.shop.d - 1.6);     // a fixture at the foot of the stairs
    } else if (mode === 'loft') {
      // upstairs in your studio flat: a bed and the bank chest (js/home.js LOFT; shop-view.js buildLoft draws it)
      if (prev === 'field' || prev === 'town') G.returnTo = { mode: prev, zone: prevZone, at: G.hero ? [G.hero.x, G.hero.z] : null };
      G.loft = { w: Home.LOFT.w, d: Home.LOFT.d, door: Home.LOFT.door, fixtures: [], blocked: Home.loftBlocked() };
      setShopRoom(G.loft);
      [x, z] = prev === 'yard' ? shopToWorld(Yard.loftDoor().at, Yard.loftDoor().z + 0.6) : shopToWorld(G.loft.door + 0.5, G.loft.d - 1.2);
      G.world.canStand = (px, pz) => loftFree(G.loft, px, pz);
      if (prev !== 'shop' && prev !== 'yard') say(G.store?.id === G.home?.id ? 'Your studio flat: the shop is downstairs, this is where you live. The chest is your bank.' : 'Up the stairs to your room above the studio (your store is elsewhere). The chest is your bank.');
    } else if (mode === 'yard') {
      // behind the building the store is in, else behind the studio (js/yard.js; js/yard-view.js draws it)
      if (prev === 'field' || prev === 'town') G.returnTo = { mode: prev, zone: prevZone, at: G.hero ? [G.hero.x, G.hero.z] : null };
      const plan = Yard.yardPlan({ grid: Yard.yardGrid(G), race: G.char.race, city: Yard.yardCity(G) });
      // things: the farm's and the animals' parts add what can be used here: each is out => void, pushing interactables
      G.yard = { ...plan, from: prev === 'loft' || !G.store || G.shop?.packed ? 'loft' : 'shop', things: [] };
      [x, z] = G.yard.spawn;
      G.world.canStand = G.yard.canStand;
    } else if (mode === 'visit' && opts.counter) {
      // The public shop fills the unleased floor. No player ledger or stock is
      // involved, and leaving the room returns to this exact city and door.
      const {counter,worker,plot,entry} = opts;
      const shop = Shop.newShop(hashStr(plot.id),counter.name,plot.grid);
      Shop.furnish(shop,Shop.neighborFixtures(shop));
      const goods = stock(counter.trade,counter.levels);
      let next = 0;
      for (const f of shop.fixtures) for (const slot of f.slots) {
        const row = goods[next++ % goods.length];
        slot.item = row.item;
        slot.price = row.price;
      }
      const co = Shop.checkouts(shop)[0];
      shop.cashier = {id:counter.id,model:counter.figure};
      setShopRoom(shop);
      const [cx,cz] = shopToWorld(co.x+Shop.footprint(co.type,co.rot).w/2,co.z-.3);
      const merchant = {...counter, x:cx,z:cz,inside:true};
      const crew = [merchant];
      if (worker) {
        const [wx,wz] = shopToWorld(shop.door-1.5,shop.d-2.5);
        crew.push({...worker,x:wx,z:wz,rot:Math.PI/4,inside:true});
      }
      G.visit = { ownerId:counter.id, name:counter.name, shop, plotId:plot.id, entry, crew, merchant };
      [x,z] = shopToWorld(shop.door+.5,shop.d-1.6);
      G.world.canStand = (px,pz) => shopFree(shop,px,pz);
      say(`Welcome to ${counter.name}'s shop. Click a shelf or speak to the ${counter.role.toLowerCase()}.`);
    } else if (mode === 'visit') {
      const n = G.neighbors.find(n => n.ownerId === opts.ownerId);
      const shop = n?.shop || Net.neighborShop(opts.ownerId) || Shop.makeNeighborShop(n?.name || 'Neighbour', 9);
      // A live shop refresh can change the neighbor list during a visit.
      G.visit = { ownerId: opts.ownerId, name: n?.name || 'Neighbour', shop, remote: !!n?.remote, npc: !!n?.npc, plotId: n?.plotId || null, door: houseDoor(opts.ownerId) || (prev === 'town' && G.hero ? [G.hero.x, G.hero.z] : [...CITY.spawn]) };
      setShopRoom(shop);
      const [dx, dz] = shopToWorld(shop.door + 0.5, shop.d - 1.6);
      x = dx; z = dz;
      G.world.canStand = (px, pz) => shopFree(shop, px, pz);
      say(`Welcome to ${G.visit.name}'s shop. Click a shelf or use the list to buy.`);
    } else if (mode === 'duel') {
      G.floor = Z.buildDungeon('dun_root_cellar', 77).floor;
      const c = G.floor.rooms[0];
      x = c.cx - 3; z = c.cz;
      G.world.canStand = walker(G.floor);
      const ids = Object.keys(G.classes);
      const botCls = G.classes[opts.botClass] ? opts.botClass : ids[(hashStr(G.char.name) + G.char.level) % ids.length];
      const bot = F.makeHero(G.world, botCls, { x: c.cx + 3, z: c.cz, team: F.TEAM.rivals, kind: 'bot', name: 'Skarn the Ganker', level: Math.max(1, G.char.level) });
      const bb = Bag.newBag(), br = rng(77 + G.char.level);
      [D.makeGood('dragon_pepper', 2), D.makeGood('ecto_soda', 3), lootGear(br, Math.max(1, G.char.level), 'champion', botCls), D.makeGood('mimic_teeth', 1), lootGear(br, Math.max(1, G.char.level), 'normal', botCls)]
        .filter(Boolean).forEach(it => Bag.addItem(bb, { ...it, uid: it.uid || 'b' + Math.floor(br() * 1e9) }));
      Bag.toggleProtect(bb, 0); Bag.toggleProtect(bb, 2);
      if (G.char.level >= W.MAX_LEVEL) {    // at the cap Skarn carries a Bag of Holding On: his seventh lock keeps a stack of goods, and the insurer pays you a bounty for it
        Bag.upgradeToHoldingOn(bb); for (const i of [5, 6, 7, 8]) Bag.toggleProtect(bb, i);
        Bag.toggleProtect(bb, 1);
      }
      bot.bag = bb;
      G.world.pvp = true;
      G.duel = { bot, over: false };
      G.target = bot;
      say(`Duel! ${bot.name} (${G.classes[botCls].name}) wants your stuff. PvP rules: base CC durations, the loser drops everything outside the protected slots.`, 'warn');
    }
    G.vendor = null;
    G.market = mode === 'town' || mode === 'field' ? marketFor(G.zone, mode === 'town' ? townFree : openGround(G.zone)) : G.visit?.crew || [];
    const h = spawnHero(x, z);
    if (mode === 'dungeon') G.dq.begin(G.inst);
    G.survey?.save();
    G.survey = mode === 'town' ? explore(G.char.flags,'town',CITY.half) :
      mode === 'field' ? explore(G.char.flags,G.zoneId,[G.zone.half,G.zone.half]) : null;
    G.survey?.reveal(h.x,h.z);
    if (opts.fullHp) h.hp = h.maxHp;
    if (mode !== 'duel' && G.petPack) { C.unpackPet(G.world, h, G.petPack, ...besideHero(h)); F.dressPets(G.world); G.petPack = null; }
    if (mode === 'field' || (mode === 'dungeon' && !opts.run)) G.hireParty();        // in a run somebody else opened, only their help comes along
    wetAll();
    G.share.entered(mode, opts);
    if (mode === 'town') G.refreshNeighbors().catch(() => {});
    Net.setRoomGate?.(mode === 'loft' || (mode === 'yard' && G.yard.from === 'loft') || ((mode === 'shop' || mode === 'yard') && Home.isStudio(G.store?.id)) ? Home.FLATS_GATE : mode === 'shop' || mode === 'yard' ? G.store?.id : mode === 'visit' ? G.visit?.plotId : mode === 'dungeon' ? (prev === 'town' ? 'cellar' : opts.dungeon) : mode === 'duel' ? 'duel' : null);
    if (mode === 'town' || (mode === 'field' && G.zone?.city)) G.loadProps(mode === 'town' ? 'brindlemarket' : G.zone.city.id).catch(() => {});
    if (Net.isOnline()) Net.sendPosition({ x: h.x, z: h.z, face: h.face, zone: mode === 'field' ? G.zoneId : mode, ghost: G.char?.ghost, y: G.flight?.on ? G.flight.y : 0 });
    if (G.char && prev !== 'title') G.save();
    return mode;
  };
  // Somewhere free within reach of the hero, behind them if it can be: where the pet comes in.
  function besideHero(h, who = null) {      // who: a companion, which leaves room for the others
    for (const r of [1.8, 2.4, 1.2]) for (const a of [Math.PI, 2.4, -2.4, 1.6, -1.6, 0.8, -0.8, 0]) {
      const x = h.x + Math.sin(h.face + a) * r, z = h.z + Math.cos(h.face + a) * r;
      if (who && G.world.ents.some(o => o !== who && o.kind === 'ally' && o.alive && Math.hypot(o.x - x, o.z - z) < 1)) continue;
      const free = !(h.wet > 0) && G.world.canWalk || G.world.canStand;      // whoever is on land, or on a bridge, gets it on the land
      if (free?.(x, z) !== false && free?.((x + h.x) / 2, (z + h.z) / 2) !== false) return [x, z];
    }
    return [h.x, h.z];
  }
  G.hireParty = () => G.party.filter(p => !p.me && !p.real).forEach((p, i) => G.world.placeBy(makeAlly(p, G.hero.x + 1.2 + i * 0.6, G.hero.z + 1.2), G.hero));
  function spawnCampMonster(camp, m) {
    const def = W.creature(m.def);
    const boss = !!(camp.boss || m.boss);      // the Understock's bosses are camps of one (js/siege/depths.js)
    const e = F.makeMonster(G.world, def, { x: m.x, z: m.z, level: m.level, camp: camp.id, champion: !boss && (def.rank === 'champion' || !!m.champion), ...(boss ? { rank: 'boss', hp: def.hp } : {}) });   // m.champion: an elite of a normal kind (zone.js)
    e.spawn = { camp, m }; if (camp.eye) e.aggroR = camp.eye;      // the packs between the camps mind you later (zone.js EYES)
    G.stream?.track(camp, m, e);
    return e;
  }
  // The field's camp stream (js/stream.js): spawn near the players, put away far from all of them and out of a fight.
  function fieldStream(camps) {
    const Wd = G.world;
    return createStream(camps, {
      spawn: (camp, m) => spawnCampMonster(camp, m),
      sleep: (camp, ents) => {
        const gone = new Set(ents);
        // its summoned adds and splits go with it, unless they are still fighting
        for (const e of Wd.ents) if (e.alive && e.camp === camp.id && !e.spawn && (e.summoned || e.isSplit) && e.autoTarget == null) gone.add(e);
        if (G.target && gone.has(G.target)) G.target = null;
        for (const e of gone) { e.alive = false; e.despawn = true; }   // anything still holding one (a follow) lets go; no death, no loot
        F.prune(Wd, e => !gone.has(e));
      },
      busy: e => e.autoTarget != null || e.evading || Wd.t - e.lastCombatAt < 6,
      pending: (camp, m) => G.respawns.some(rs => rs.m === m),
    });
  }
  // A world boss (world.js WORLD_BOSS_MONSTERS) at its spot in the zone. Level 25 characters only see them.
  function spawnWorldBoss(wb) {
    const def = W.WORLD_BOSS_MONSTERS[wb.id];
    const e = F.makeMonster(G.world, def, { x: wb.x, z: wb.z, level: def.levels[1], rank: 'boss', hp: def.hp });
    e.worldBoss = wb.id; e.enrageSec = def.enrageSec; e.aggroR = 8;
    WBoss.armWorldBoss(e, wb.id);          // its own mechanics (js/worldboss.js)
    return e;
  }
  // One monster of a dungeon's list (zone.js). rare: a job's named one; thing: something to be wrecked, which never moves.
  function wakeSpawn(s) {
    const def = s.overtimeDef || W.MONSTER[s.def] || THINGS[s.def];
    const m = F.makeMonster(G.world, def, { x: s.x, z: s.z, level: s.level, dungeon: true, champion: !!s.rare, rank: s.boss ? 'boss' : 'normal', hp: s.boss ? s.hp : undefined, camp: s.pack });
    m.nid = s.nid;
    if (s.boss) { m.dungeonBoss = true; m.enrageSec = s.enrageSec; m.mechanics = s.mechanics; m.aggroR = 7; }
    if (s.rare) { m.name = s.rare; m.scale *= s.scale || 1; m.quest = s.quest; }
    if (s.thing) Object.assign(m, { ai: 'scripted', model: null, thing: s.def, noLoot: true, basic: null, speed: 0, quest: s.quest });
    return m;
  }
  // A rare (zone.js out.rares) at one of its spots: a named, tougher champion that drops like a boss.
  function spawnRare(r, spot) {
    const def = W.MONSTER[r.def];
    if (!def) return null;
    const at = spot || r.spots[Math.floor(G.r() * r.spots.length)], [x, z] = roomNear(G.world.canStand, ...at);      // the spots were chosen before the trees stood there
    const e = F.makeMonster(G.world, def, { x, z, level: r.level, champion: true });
    e.rare = r.id; e.name = r.name; e.scale *= RARE.scale; e.aggroR += 2;
    e.maxHp = e.hp = Math.round(e.maxHp * RARE.hpMult); e.hit *= RARE.hitMult;
    if (e.basic) e.basic = { ...e.basic, damage: Math.round(e.basic.damage * RARE.hitMult) };
    return e;
  }
  G.spawnRare = spawnRare;
  // Level-25 Repossessors on the road by the Two Rocks, while a legendary chain asks you to turn them back
  // (the ones in Grubb's encounter belong to the encounter). Camps like any other: they respawn.
  function repoPatrols() {
    if (!Q.storyActive(G.char.quests, G.char.prof).some(s => s.step.type === 'kill' && s.step.target === 'mon_repossessor' && !s.step.phase)) return [];
    const out = [];
    const ring = (G.zone.cityR || Z.PLAZA_R) + 70;   // outside the town: 70 m past a capital's wall or the plaza
    for (const [i, [cx, cz]] of [[36, 46], [-36, 46], [40, 26], [-40, 26]].map(([x, z]) => { const m = Math.hypot(x, z); return [x / m * ring, z / m * ring]; }).entries()) {
      let at = null;
      for (let k = 0; k < 40 && !at; k++) { const x = cx + (k % 5) * 1.5 - 3, z = cz + Math.floor(k / 5) * 1.5 - 4; if (Z.fieldFree(G.zone, x, z, 1.5)) at = [x, z]; }
      if (!at) continue;
      out.push({ id: 'repo' + i, x: at[0], z: at[1], members: [0, 1, 2].map(k => ({ def: 'repossessor', level: W.MAX_LEVEL, x: at[0] + Math.cos(k * 2.1) * 1.8, z: at[1] + Math.sin(k * 2.1) * 1.8 })) });
    }
    return out;
  }
  // The legendary chains' Overtime dungeons open at level 25 once you hold the Spare Key.
  G.overtimeOpen = () => !!G.char && G.char.level >= W.MAX_LEVEL && !!G.char.quests.story.main_a5_spare_key?.done;

  // The loft: inside its walls, off the bed, the chest and the desk; the stairs come up at the front (its door).
  function loftFree(room, x, z) {
    const [cx, cz] = worldToShop(x, z);
    if (cx < 0.3 || cx > room.w - 0.3 || cz < 0.3 || cz > room.d - 0.3) return false;
    return !room.blocked.has(Math.floor(cx) + ',' + Math.floor(cz));
  }
  function shopFree(shop, x, z) {
    const [cx, cz] = worldToShop(x, z);
    if (cx < 0.3 || cx > shop.w - 0.3 || cz < 0.3) return false;
    if (cz > shop.d - 0.3) return Math.abs(cx - (shop.door + 0.5)) < 0.6 && cz < shop.d + 1.5;
    return !Shop.occupied(shop).has(Math.floor(cx) + ',' + Math.floor(cz));
  }

  // ---------- zones and travel ----------
  G.travelOptions = () => {
    if (G.mode === 'town') return [{ to: 'middling_wood', label: 'The Middling Wood' }];
    if (G.mode !== 'field') return [];
    const out = W.ZONE[G.zoneId].neighbors.map(n => ({ to: n.zone, kind: n.kind, label: W.ZONE[n.zone].name, levels: W.ZONE[n.zone].levels }));
    if (G.zoneId === 'middling_wood') out.push({ to: 'town', kind: 'road', label: 'Brindlemarket', levels: [1, 25] });
    return out;
  };
  G.inCombat = () => !!G.hero && (G.pvp?.active || G.world.t - G.hero.lastCombatAt < 5);
  // walk: you took the road at its exit (allowed in combat); otherwise it is the map's quick travel (not in combat).
  G.travel = (to, { walk = false } = {}) => {
    if (!G.travelOptions().some(o => o.to === to)) return { ok: false, reason: 'not a neighbouring zone' };
    if (!walk && G.inCombat()) return { ok: false, reason: 'You are in combat' };
    return G.cross(to, { walk });      // js/crossing.js
  };

  // ---------- loot ----------
  function lootGear(r, level, rank, forClass) {
    for (let k = 0; k < 6; k++) {
      const out = I.rollLoot({ monsterLevel: level, monsterRank: rank === 'elite' ? 'champion' : rank, ruleset: G.char?.ruleset || 'pve', rng: r, forClass });
      if (out.gear.length) return out.gear[0];
    }
    return I.makeItem(r, { level, rarity: 'common', profile: forClass });
  }
  function rollDrops(m) {
    const pvp = G.char.ruleset === 'pvp', mult = pvp ? I.PVP.dropMult : 1, r = G.r;
    const rank = m.boss || m.rare ? 'boss' : m.champion ? 'champion' : 'normal';     // a rare drops like a boss
    const out = [], L = m.def;
    if (L.livestock) { const [use, p] = L.drops; return r() < p * mult ? [I.makeMat(I.matOf(use, I.tierOf(m.level)), 1 + (r() < 0.3 ? 1 : 0))] : []; }
    let goods = (m.def.goods || []).filter(g => D.GOODS[g]);
    const have = G.counts(), asked = goods.filter(g => Q.wants(G.char.quests, m.monId, g, have));      // what a quest sent you to this monster for comes first
    if (asked.length) goods = asked;
    if (goods.length && r() < Math.min(1, (m.boss ? 1 : 0.55) * mult)) out.push(D.makeGood(goods[Math.floor(r() * goods.length)], 1 + (r() < 0.35 ? 1 : 0) + (m.boss ? 2 : 0)));
    const res = I.rollLoot({ monsterLevel: m.level, monsterRank: m.dungeon && rank === 'normal' ? (r() < 0.3 ? 'champion' : 'normal') : rank, ruleset: G.char.ruleset, rng: r, forClass: r() < 0.6 ? G.char.cls : undefined });
    out.push(...res.drops);
    return out;
  }
  // looted: a monster's or a chest's drop (whoever picks it up looted it themselves: item.lootedBy)
  function dropAt(items, x, z, looted = true) {
    items.forEach(it => {
      const a = G.r() * Math.PI * 2, d = 0.6 + G.r() * 1.2;
      G.ground.push({ id: 'g' + (G.built++), x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, looted, item: { ...it, uid: it.uid || 'u' + (G.built++) + Math.floor(G.r() * 1e6) } });
    });
  }
  // XP for work (world.js xpForWork: crafting, gathering, skinning, mushrooms), shown over your head and claimed.
  function workXp(kind, level) {
    const xp = W.xpForWork(kind, level, G.char.level);
    G.growth.share(L => W.xpForWork(kind, level, L));
    if (!xp) return 0;
    gainXp(xp); queueClaim([], 0, xp);
    G.fx.push({ type: 'text', id: G.hero.id, text: `+${xp} XP`, x: G.hero.x, z: G.hero.z, t: G.time });
    return xp;
  }
  // A PvP kill pays XP like a champion at the victim's level, once per victim every PVP_XP_SECS (no trading kills).
  G.pvpXp = (victimId, level) => {
    const k = String(victimId ?? '?'), last = (G.pvpXpAt ||= {})[k];
    if (last != null && G.time - last < W.PVP_XP_SECS) return 0;
    G.pvpXpAt[k] = G.time;
    const lv = level || G.char.level, xp = W.xpForKill(lv, G.char.level, { rank: 'champion' });
    G.growth.share(L => W.xpForKill(lv, L, { rank: 'champion' }));
    if (xp) { gainXp(xp); queueClaim([], 0, xp); say(`+${xp} XP for the kill.`, 'loot'); }
    return xp;
  };
  // What comes in is claimed from the server in batches. It grants one drop for every CLAIM_SECS since the last claim (any
  // claim starts that clock again, even one that got nothing) and gold and XP by the same clock: what came too soon
  // waits in the queue for the next one. wanted: herbs a pot is waiting for, which go to the head of the queue.
  // NOTHING LEAVES THIS QUEUE until the server has it (or you destroy it, or it falls with a body or a basket): not for a
  // refusal, an error, a lost line or a reload (it is saved with the character). An item you picked up is yours.
  const CLAIM_SECS = 5, wanted = new Set();
  let claimedAt = Date.now(), claiming = null, claimRun = null;      // one claim at a time: claiming is what it carries
  const nextClaim = n => claimedAt + Math.min(n, 12) * CLAIM_SECS * 1000 + 250 - Date.now();      // ms until a claim can carry n drops
  const unclaimed = () => [...(claiming?.items || []), ...G.netPending.items];
  function queueClaim(items = [], gold = 0, xp = 0) {
    G.netPending.items.push(...items); G.netPending.gold += gold; G.netPending.xp += xp;
    if (items.length && Net.isOnline()) checkpoint();
  }
  // What is known of a claim, by the item's uid: tries and until (refused: asked for again in 20 s, 40 s ... 10 minutes),
  // had (how much of a stack the server held when it was sent) and maybe (sent, and no answer: it may have it already).
  let claims = new Map();
  const claimOf = it => { it.uid ||= 'q' + (G.built++) + Math.floor(Math.random() * 1e9).toString(36); let c = claims.get(it.uid); if (!c) claims.set(it.uid, c = {}); return c; };
  const resting = it => (claims.get(it.uid)?.until || 0) > Date.now();
  const stackIn = (slots, id) => (slots || []).reduce((n, x) => n + (x?.id === id ? x.qty || 1 : 0), 0);
  const holdings = c => [...c.bag.slots, ...(c.cart?.slots || []), ...(c.bank?.slots || [])];
  function pendingSave() {
    const p = G.netPending, items = unclaimed().filter(Boolean);
    if (!items.length && !p.gold && !p.xp) return null;
    const sent = new Set(claiming?.items || []);
    return { items: items.map(i => ({ ...i })), gold: p.gold, xp: p.xp, claims: items.map(i => [i.uid, { ...claimOf(i), ...(sent.has(i) ? { maybe: true } : {}) }]) };
  }
  function restorePending(p) {
    G.netPending = { items: (p?.items || []).filter(i => i && !i.netId), gold: p?.gold || 0, xp: p?.xp || 0, t: 0 };
    claims = new Map(p?.claims || []); granted.clear(); dress.clear(); claiming = null; wanted.clear();
  }
  // Of these, the ones the server's bag (cart, bank, worn gear) already shows: claims whose answer has not come, or never will.
  function arrived(s, items) {
    const all = [...s.bag, ...(s.cart || []), ...(s.bank || []), ...Object.values(s.equip)].filter(Boolean), used = new Set(), extra = {};
    const stats = o => JSON.stringify(Object.entries(o || {}).sort());
    return new Set(items.filter(it => {
      if (it.type === 'gear') {
        const k = all.findIndex((x, i) => !used.has(i) && x.type === 'gear' && x.base === it.base && x.name === it.name && x.level === it.level && x.rarity === it.rarity && stats(x.stats) === stats(it.stats));
        if (k >= 0) used.add(k);
        return k >= 0;
      }
      const had = claims.get(it.uid)?.had, n = it.qty || 1;
      if (had == null || stackIn(all, it.id) < had + (extra[it.id] || 0) + n) return false;
      extra[it.id] = (extra[it.id] || 0) + n;
      return true;
    }));
  }
  const LOOT = new Set(['drop', 'understock', ...I.GATHERING]);      // materials claim_loot takes
  const lootable = x => x.type === 'gear' || x.type === 'good' || (x.type === 'mat' && LOOT.has(I.MATERIALS[x.id]?.source));
  // Loot the server has not counted yet cannot be sold, taken apart or crafted with: say so, and claim it next.
  function putAway(items) {
    const mine = new Set(items.map(i => i.uid)), q = G.netPending.items;
    for (const i of q) if (mine.has(i.uid) || items.some(x => x.id && x.id === i.id)) claimOf(i).until = 0;      // you are waiting for it: ask now
    q.sort((a, b) => mine.has(b?.uid) - mine.has(a?.uid));
    flushClaim();
    const names = [...new Set(items.map(i => i.name))].join(' and ');
    say(`${names}: still being put away. Try again in a few seconds.`, 'warn');
    return { ok: false, reason: 'item pending' };
  }
  const isFresh = it => Net.isOnline() && !it.netId;
  // Fresh gear you put on at once: uid -> the slot it is worn in, told to the server when it has the piece.
  const dress = new Map(), granted = new Set();      // granted: uids the server took, whose rows the bag may not show yet
  async function flushClaim({ sync = true } = {}) {
    while (claimRun) await claimRun;
    const online = Net.isOnline(), doubt = () => online && G.netPending.items.some(i => claims.get(i.uid)?.maybe);
    if (doubt()) {      // sent before, and never answered: see whether the server has it, so that it never comes twice
      await G.syncServer({ flush: false });
      while (claimRun) await claimRun;
      if (doubt()) return { ok: false, skipped: 'no answer yet' };
    }
    const p = { ...G.netPending };
    if (!Net.hasServerCharacter()) { if (!G.char?.serverCharacterId) G.netPending = { items: [], gold: 0, xp: 0, t: 0 }; return; }
    const rest = online ? p.items.filter(resting) : [];
    p.items = p.items.filter(i => !rest.includes(i));
    if (!p.items.length && !p.gold && !p.xp) return;
    if ((wanted.size || (p.items.length && Net.isOnline())) && nextClaim(1) > 0) return { ok: false, skipped: 'too soon' };      // it would get nothing and only start the clock again
    G.netPending = { items: rest, gold: 0, xp: 0, t: 0 };
    if (online) for (const it of p.items) { const c = claimOf(it); if (it.type !== 'gear') c.had = Math.max(0, stackIn(holdings(G.char), it.id) - stackIn([...p.items, ...rest], it.id)); }
    if (wanted.size) p.items.sort((a, b) => wanted.has(b) - wanted.has(a));
    claiming = p;
    const who = G.char, run = claimRun = sendClaim(p, who).finally(() => { if (claiming === p) claiming = null; if (claimRun === run) claimRun = null; if (online && G.char === who) checkpoint(); });
    const r = await run;
    if (G.char !== who) return r;
    if (sync && r.ok && r.data?.items?.length) await G.syncServer({ flush: false });   // put the new rows' ids and slots on the bag
    return r;
  }
  async function sendClaim(p, who) {
    const online = Net.isOnline(), r = await Net.claimLoot(p.items, p.gold, p.xp);
    claimedAt = Date.now();
    if (G.char !== who) return r;      // another character by now: the claim is in the first one's save
    // no answer or a server error (not a refusal): the claim goes back in the queue whole, so the next sync keeps
    // its items (they are still pending) and the next flush sends it again
    // online that goes for every claim that failed: "join the server first" is a heartbeat that came late, not a no
    if (retryable(r) || (online && !r.ok)) {
      if (online && retryable(r) && r.status !== 429) for (const it of p.items) claimOf(it).maybe = true;
      G.netPending.items.unshift(...p.items); G.netPending.gold += p.gold; G.netPending.xp += p.xp; return r;
    }
    // the server pays XP at most so fast (claim_loot's budget): what it held back goes with the next claim, not lost
    if (r.ok && p.xp > 0 && Number.isFinite(r.data?.xp) && r.data.xp < p.xp) G.netPending.xp += p.xp - r.data.xp;
    if (r.ok && p.gold > 0 && Number.isFinite(r.data?.gold) && r.data.gold < p.gold) G.netPending.gold += p.gold - r.data.gold;
    if (r.later?.length) G.netPending.items.unshift(...r.later);      // and so do the drops
    const held = online ? r.held || [] : [];
    for (const it of held) { const c = claimOf(it); c.tries = (c.tries || 0) + 1; c.until = Date.now() + Math.min(600e3, 20e3 * 2 ** (c.tries - 1)); }
    G.netPending.items.push(...held);      // refused for good, it seems: it stays in the bag all the same
    if (online) for (const it of p.items) if (it && !held.includes(it) && !r.later?.includes(it)) { granted.add(it.uid); claims.delete(it.uid); }
    for (const it of p.items) if (it && dress.has(it.uid)) {
      const slot = dress.get(it.uid);
      if (it.netId) { dress.delete(it.uid); await Net.equipItem(it, slot); } else if (!r.later?.includes(it) && !held.includes(it)) dress.delete(it.uid);
    }
    return r;
  }
  G.flushClaim = flushClaim;
  // Can this be put on the table of a trade (js/trade.js)? Loot the server has not counted yet cannot, nor a stack some of it went onto.
  const canOffer = it => { if (Net.isOnline() && (!it.netId || (it.type !== 'gear' && unclaimed().some(x => x?.id === it.id)))) { putAway([it]); return false; } return true; };
  Net.writes.late = () => { if (Net.isOnline() && G.char) G.syncServer({ flush: false }); };      // an answer nobody waited for any more: look again
  // load_character -> bag, worn gear, gold (online.js syncCharacter). Online the server wins; against the offline
  // world only the slots are aligned so move_item and friends name the same rows.
  // A load that ran beside a write may be the bag from before it, so it is asked for again once the writes are answered.
  let syncRevision = 0, syncing = null;
  const relearned = {};      // profession -> { n, at }: tries at teaching the server what we know
  function relearn(taught) {
    for (const prof of G.char.prof.known) {
      if (!I.SECONDARY.includes(prof) || taught.some(p => p.prof === prof)) continue;
      const who = G.char, t = (relearned[prof] ||= { n: 0, at: 0 });
      if (t.n >= 6 || Date.now() < t.at) continue;
      t.at = Date.now() + 5000 * 2 ** t.n++;            // 5 s, 10 s ... then not again until you come back
      Net.learnProfession(prof).then(r => { const p = r.ok && G.char === who && r.data?.professions?.find(x => x.prof === prof); if (p) who.prof.secondary[prof] = p.skill; });
    }
  }
  G.syncServer = async ({ flush = true, initial = false, death = false } = {}) => {
    if (!Net.hasServerCharacter() || !G.char) return { ok: false, skipped: 'no server character' };
    if (!death && G.deathBusy) await G.deathBusy;      // a death being reported: its items are on their way to the body
    if (flush) await flushClaim();
    return (syncing = loadBag(++syncRevision, initial));
  };
  async function loadBag(revision, initial) {
    const online = Net.isOnline(), who = G.char;
    let r;
    for (let k = 0; ; k++) {
      const n = Net.writes.n, open = Net.writes.open;
      r = await Net.syncCharacter();
      if (online && revision !== syncRevision) return syncing;       // a newer one is on its way: its answer is the answer
      if (!online || k >= 5) break;
      if (!r.ok) { if (initial || !retryable(r)) break; await sleep(250 * (k + 1)); }      // no answer: ask again, or what we hold stays a guess
      else if (n === Net.writes.n && !open) break;
      else await Net.writesDone();
      if (revision !== syncRevision) return syncing;
    }
    if (!r.ok || !r.sync || G.char !== who) return r;
    const s = r.sync, bag = G.char.bag;
    if (s.authoritative) {
      if (s.shop) {
        // Keep the shop object used by the current room, but rebuild shelves from the owner ledger.
        // the floor too: the server's house grid is the store's (open_store moved the layout and took down what did not fit)
        Object.assign(G.shop, { netId: s.shop.netId, fixtures: s.shop.fixtures, nextFix: s.shop.nextFix, w: s.shop.w, d: s.shop.d, door: s.shop.door });
        G.shop.sales = s.sales.slice().reverse().map(row => ({ id: row.id, by: row.kind, name: I.nameNow(row.item), qty: row.qty, price: row.price, paid: row.paid, t: row.at }));
      }
      if (initial) {
        G.char.serverCharacterId = Net.selfId();
        G.char.level = G.party[0].level = s.level;
        // The server counts lifetime XP. The bar and gainXp both use XP within this level.
        G.char.xp = Math.max(0, s.xp - W.totalXpTo(s.level));
        for (const id of Q.restoreProgress(G.char.quests, s.quests, G.char.ruleset)) saveQuest(id);
        if ((s.zone === 'town' || W.ZONE[s.zone]) && Array.isArray(s.pos) && s.pos.every(Number.isFinite)) {
          G.char.zone = s.zone;
          G.char.pos = { x: s.pos[0], z: s.pos[2] };
        }
      }
      // on top of the server's bag: what still waits for its claim, and the pots it has not heard of yet
      const there = arrived(s, G.netPending.items.filter(x => claims.get(x.uid)?.maybe));      // no answer came, and it was granted all the same
      for (const x of there) { granted.add(x.uid); claims.delete(x.uid); }
      G.netPending.items = G.netPending.items.filter(x => !there.has(x));
      for (const x of G.netPending.items) if (claims.get(x.uid)?.maybe) claims.get(x.uid).maybe = false;
      const flying = claiming ? arrived(s, claiming.items.filter(x => !x.netId)) : new Set();
      // Loot the queue does not know (a save from before it was kept): picked up by you, and the server never had it. It is
      // claimed now. What the server makes itself is not in here: crafted, cooked or bought, it has its own word on those.
      const known = new Set(unclaimed().map(x => x.uid)), queuedIds = new Set(unclaimed().map(x => x.id).filter(Boolean)), all = [...s.bag, ...(s.cart || []), ...(s.bank || [])];
      const strays = bag.slots.filter(x => x && !x.netId && x.lootedBy === who.name && lootable(x) && !known.has(x.uid) && !granted.has(x.uid) && !(x.id && queuedIds.has(x.id)) && !/^c\d/.test(x.uid || ''));
      const short = {}, lacks = x => { const n = Math.min(x.qty || 1, (short[x.id] ??= stackIn(holdings(who), x.id) - stackIn(all, x.id))); short[x.id] -= Math.max(0, n); return n; };
      for (const x of strays) {
        const n = x.type === 'gear' ? 1 - arrived(s, [x]).size : lacks(x);
        if (n > 0) G.netPending.items.push({ ...x, ...(x.type === 'gear' ? {} : { qty: n }) });
      }
      const keep = unclaimed().filter(x => !x.netId && !flying.has(x)), waiting = stove.filter(p => p.state === 'waiting');
      const gone = bag.slots.filter(x => x && !x.netId && !stove.some(p => p.item.id === x.id) && !keep.some(k => k.uid === x.uid || (x.id && k.id === x.id)) && (x.type === 'gear' ? !arrived(s, [x]).size : stackIn(all, x.id) < stackIn(holdings(who), x.id)));
      if (gone.length) console.warn('[aotd] the server has no such thing (made or paid for, and refused):', gone.map(x => x.name).join(', '));
      bag.slots = s.bag.slice(); bag.size = bag.slots.length;
      const show = it => { if (!addToBag(it)) Bag.overflow(bag, it); };      // no room for it yet: in sight all the same
      if (s.unlocks.includes('leg_bag_holding_on')) bag.maxProtected = Bag.MAX_PROTECTED + 1;      // the size is the server's own
      else delete bag.maxProtected;
      G.char.flags.legendaries = s.unlocks.filter(id => LEGENDARIES[id] && !LEGENDARIES[id].base);
      // Server timestamps are wall-clock instants. Keep any in-flight local use until the RPC settles.
      for (const [category, readyAt] of Object.entries(s.cooldowns)) {
        const left = (Date.parse(readyAt) - Date.now()) / 1000;
        if (left > 0) G.itemCd[category] = Math.max(G.itemCd[category] || 0, G.time + left);
      }
      if (s.goodsSlot !== undefined) { if (s.goodsSlot == null) delete bag.goodsSlot; else bag.goodsSlot = s.goodsSlot; }
      for (const it of keep) show({ ...it });
      for (const o of G.char.quests.owed || []) for (const [id, n] of o.goods || []) show(D.makeGood(id, n));      // a quest's goods, till the server has paid them
      for (const p of waiting) { for (const m of p.rec.mats) Craft.takeFromBag(bag, m.id, m.qty); show({ ...p.item, qty: p.n }); }
      G.char.equip = { ...s.equip };
      for (const it of keep) if (dress.has(it.uid)) { const i = bag.slots.findIndex(x => x?.uid === it.uid); if (i >= 0) wear(i, dress.get(it.uid)); }
      if (G.char.cart) { const c = Cart.newCart(Math.max(Cart.CART_SLOTS, s.cart.length)); s.cart.forEach((it, i) => { c.slots[i] = it || null; }); G.char.cart = c; }
      if (s.bank) { const b = Home.newBank(Math.max(Home.HOME.bankSlots, s.bank.length)); s.bank.forEach((it, i) => { b.slots[i] = it || null; }); G.char.bank = b; }
      if (s.gold != null) G.char.gold = s.gold + G.netPending.gold;
      if (s.protected?.length === Bag.MAX_PROTECTED) bag.protected = [...s.protected].sort((a, b) => a - b);
      const prim = s.professions.find(p => p.primary);
      if (prim) { G.char.prof.primary = prim.prof; G.char.prof.primarySkill = prim.skill; }
      for (const p of s.professions.filter(p => !p.primary)) { G.char.prof.secondary[p.prof] = p.skill; if (!G.char.prof.known.includes(p.prof)) G.char.prof.known.push(p.prof); }
      relearn(s.professions);
      G.rebuildHero();
      return { ...r, replaced: true };
    }
    const moved = Net.alignBag(bag, s.rows);
    if (G.char.cart && s.cartRows?.length) Net.alignBag(G.char.cart, s.cartRows);
    if (G.char.bank && s.bankRows?.length) Net.alignBag(G.char.bank, s.bankRows);
    for (const [slot, it] of Object.entries(s.equip)) { const mine = G.char.equip[slot]; if (mine && !mine.netId && mine.name === it.name) mine.netId = it.netId; }
    return { ...r, moved };
  }
  G.pickup = gid => {
    const g = G.ground.find(o => o.id === gid);
    if (!g) return false;
    if (g.looted) g.item.lootedBy = G.char.name;        // provenance: you carried this home yourself
    if (g.corpse != null) return pickupSpill(g);
    let where = '';
    if (heldRoom() && Bag.freeSlots(G.char.bag) <= heldRoom()) { say('Your bag is full until the pot is done.', 'warn'); return false; }
    if (!addToBag(g.item)) {
      if (!G.cartOpen() || Net.isOnline() || !Cart.add(G.char.cart, g.item)) { say(G.cartOpen() && !Net.isOnline() ? 'Your bag and your cart are full.' : 'Your bag is full.', 'warn'); return false; }
      where = ' into the cart';
    }
    G.ground.splice(G.ground.indexOf(g), 1);
    say(`Picked up ${g.item.name}${(g.item.qty || 1) > 1 ? ' x' + g.item.qty : ''}${where}.`, 'loot');
    queueClaim([g.item]);
    storyEvt({ type: 'gather', id: g.item.id, qty: g.item.qty || 1 });
    return true;
  };
  // ---------- the Cart Golem's basket (js/cart.js): extra bag space while the golem is out, spilled when it dies ----------
  G.cartOpen = () => !!(G.char?.cart && G.pet());
  // from / to: 'bag' | 'cart'. Online the server makes the same move (move_item with the cart container).
  G.cartMove = (from, fromSlot, to, toSlot) => {
    if ((from === 'cart' || to === 'cart') && !G.cartOpen()) { say(G.char?.cart ? 'Call the Cart first: its basket is with the golem.' : 'You have no cart.', 'warn'); return { ok: false, reason: 'closed' }; }
    const it = (from === 'cart' ? G.char.cart : G.char.bag).slots[fromSlot];
    const r = Cart.move(G.char.bag, G.char.cart, from, fromSlot, to, toSlot);
    if (!r.ok) return r;
    if (it?.netId && Net.hasServerCharacter()) Net.moveItem(fromSlot, toSlot, it, from, to).then(x => { if (!x.ok && !x.skipped) G.syncServer({ flush: false }); });
    return r;
  };
  G.toCart = bagIdx => { const k = G.char?.cart ? Cart.firstFree(G.char.cart) : -1; if (G.char?.cart && k < 0 && G.cartOpen()) { say('The cart is full.', 'warn'); return { ok: false, reason: 'full' }; } return G.cartMove('bag', bagIdx, 'cart', k); };
  G.fromCart = cartIdx => { const k = Bag.firstFree(G.char.bag); if (k < 0) { say('Your bag is full.', 'warn'); return { ok: false, reason: 'full' }; } return G.cartMove('cart', cartIdx, 'bag', k); };
  // ---------- the bank chest in your studio flat (js/home.js): extra slots that keep, only at the chest ----------
  const chestAt = () => Home.LOFT.chest.map((v, i) => v + 0.5 - [Home.LOFT.w, Home.LOFT.d][i] / 2);     // the loft is centred on the origin
  G.bankOpen = () => G.mode === 'loft' && !!G.hero && Math.hypot(G.hero.x - chestAt()[0], G.hero.z - chestAt()[1]) < 3.2;
  // from / to: 'bag' | 'bank'. Online the server makes the same move (move_item with the bank container, at home only).
  G.bankMove = (from, fromSlot, to, toSlot) => {
    if (!G.bankOpen()) { say('Your bank chest is upstairs in your studio flat: open it there.', 'warn'); return { ok: false, reason: 'closed' }; }
    G.char.bank ||= Home.newBank();
    const it = (from === 'bank' ? G.char.bank : G.char.bag).slots[fromSlot];
    const r = Home.bankMove(G.char.bag, G.char.bank, from, fromSlot, to, toSlot);
    if (!r.ok) return r;
    if (it?.netId && Net.hasServerCharacter()) Net.moveItem(fromSlot, toSlot, it, from, to).then(x => { if (!x.ok && !x.skipped) { say(x.error || 'The chest would not take that.', 'warn'); G.syncServer({ flush: false }); } });
    G.save();
    return r;
  };
  G.toBank = bagIdx => { G.char.bank ||= Home.newBank(); const k = Home.bankFree(G.char.bank); if (k < 0) { say('Your bank chest is full.', 'warn'); return { ok: false, reason: 'full' }; } return G.bankMove('bag', bagIdx, 'bank', k); };
  G.fromBank = bankIdx => { const k = Bag.firstFree(G.char.bag); if (k < 0) { say('Your bag is full.', 'warn'); return { ok: false, reason: 'full' }; } return G.bankMove('bank', bankIdx, 'bag', k); };
  // The golem died: everything in its basket falls at its body. Offline it is ground loot like any drop (G.ground);
  // online the server turns the cart into a corpse anyone may loot (spill_cart), and the pieces on the ground name it.
  async function spillCart(pet) {
    if (Cart.isEmpty(G.char.cart)) return;
    const items = Cart.spill(G.char.cart), n = items.length;
    say(`Your ${pet.name} fell: ${n} stack${n > 1 ? 's' : ''} from its basket spilled on the ground.`, 'warn');
    if (!Net.hasServerCharacter() || !Net.isOnline()) { dropAt(items, pet.x, pet.z, false); return; }
    // loot not yet confirmed by the server: its claim is called off and it falls as ordinary ground loot (claimed again on pickup)
    const local = items.filter(it => !it.netId), uids = new Set(local.map(it => it.uid));
    G.netPending.items = G.netPending.items.filter(it => !uids.has(it.uid));
    if (local.length) dropAt(local, pet.x, pet.z, true);
    if (local.length === items.length) return;
    const world = G.world, r = await Net.spillCart();
    if (G.world !== world) return;
    if (!r.ok || !r.data?.id) {       // the server did not spill it: what it holds stays in the cart (never dropped twice)
      for (const it of items.filter(x => x.netId)) Cart.add(G.char.cart, it);
      say('The server kept the cart\'s contents: they are still in the cart.', 'warn');
      G.syncServer({ flush: false });
      return;
    }
    const byNet = new Map(items.map(it => [it.netId, it]));
    for (const row of r.data.items || []) {
      const it = byNet.get(row.id) || Net.itemFromNet(row); if (!it) continue;
      const a = G.r() * Math.PI * 2, d = 0.6 + G.r() * 1.2;
      G.ground.push({ id: 'g' + (G.built++), x: pet.x + Math.cos(a) * d, z: pet.z + Math.sin(a) * d, corpse: r.data.id, item: { ...it, netId: row.id } });
    }
  }
  G.spillCart = pet => spillCart(pet);
  async function pickupSpill(g) {
    if (roomLeft() <= 0) { say('Your bag is full.', 'warn'); return false; }
    G.ground.splice(G.ground.indexOf(g), 1);
    const r = await Net.lootCorpse(g.corpse, [g.item.netId]);
    if (!r.ok) { G.ground.push(g); say(String(r.error || 'Someone else got there first.').replace(/^\d{3}\s*/, ''), 'warn'); return false; }
    await G.syncServer({ flush: false });
    say(`Picked up ${g.item.name}${(g.item.qty || 1) > 1 ? ' x' + g.item.qty : ''}.`, 'loot');
    return true;
  }
  G.openChest = id => {
    const c = G.chests.find(o => o.id === id);
    if (!c || c.opened) return false;
    c.opened = true; G.share.opened(id);
    const r = G.r, lvl = G.inst?.level || G.char.level;
    const goods = Object.keys(D.GOODS);
    const items = [D.makeGood(goods[Math.floor(r() * 7)], 1 + Math.floor(r() * 3)), lootGear(r, lvl, c.kind === 'chest' ? 'champion' : 'normal', G.char.cls)];
    dropAt(items.filter(Boolean), c.x, c.z);
    say(c.kind === 'chest' ? 'The treasure chest bursts open.' : 'The crate splits into goods.', 'loot');
    return true;
  };

  // ---------- party ----------
  // Out in the fields everybody in the group stands beside you. Nobody turns up in the middle of a fight: whoever joined during one comes when it is over (G.step asks).
  function joinUp() {
    if (G.mode !== 'field' || !G.hero?.alive || G.hero.ghost || G.inCombat()) return;
    for (const p of G.party) if (!p.me && !p.real && !G.world.ents.some(e => e.kind === 'ally' && e.partyId === p.id)) makeAlly(p, ...besideHero(G.hero));
  }
  // other.real: a player. They are asked, and join when they accept (js/social.js); a companion joins at once.
  G.invite = other => {
    if (other.agent) return G.agents.invite(other);      // an agent thinks about it, then comes back here as a companion
    if (other.real) { G.social?.invite(other); return true; }
    if (G.party.length >= D.GROUP_SIZE) { say(`A group holds ${D.GROUP_SIZE}.`, 'warn'); return false; }
    if (G.party.some(p => p.id === other.id)) return false;
    G.party.push({ id: other.id, name: other.name, cls: other.cls, ...G.growth.join(other) });
    joinUp();
    say(`${other.name} joined your group.`);
    return true;
  };
  G.leaveParty = id => { G.party = G.party.filter(p => p.me || p.id !== id); G.dropAlly(id); };
  // A companion who left the group is gone at once, wherever that is and whatever is going on, with whatever it had called up.
  G.dropAlly = id => {
    const w = G.world, off = new Set(w?.ents.filter(e => e.kind === 'ally' && e.partyId === id && !e.real && !e.puppet).map(e => e.id)); if (!off.size) return;
    const goes = e => off.has(e.id) || off.has(e.ownerId);
    if (G.target && goes(G.target)) G.target = null;
    F.prune(w, e => !goes(e));
  };

  // ---------- gear, vendor ----------
  function wear(bagIdx, s) {
    const it = G.char.bag.slots[bagIdx], old = G.char.equip[s];
    G.char.equip[s] = it;
    G.char.bag.slots[bagIdx] = old || null;
    if (s === 'main_hand' && it.hands === 2 && G.char.equip.off_hand) { const off = G.char.equip.off_hand; delete G.char.equip.off_hand; if (!addToBag(off)) { G.char.equip.off_hand = off; } }
  }
  G.equip = (bagIdx, slot) => {
    const it = G.char.bag.slots[bagIdx];
    if (!it || it.type !== 'gear') return { ok: false, reason: 'not gear' };
    let s = slot || it.slot;
    if (!slot && it.base) { const fits = I.fitsSlots(it); s = fits.find(x => !G.char.equip[x] && D.canEquip(G.char.cls, it, x)) || fits.find(x => D.canEquip(G.char.cls, it, x)) || s; }
    if (!D.canEquip(G.char.cls, it, s)) return { ok: false, reason: `${G.clsDef().name} can't use that` };
    if ((it.reqLevel || 1) > G.char.level) return { ok: false, reason: `requires level ${it.reqLevel}` };
    if (s === 'off_hand' && G.char.equip.main_hand?.hands === 2) return { ok: false, reason: `${G.char.equip.main_hand.name} needs both hands` };      // as the server's equip_item
    wear(bagIdx, s);
    G.rebuildHero();
    if (isFresh(it) && unclaimed().some(i => i.uid === it.uid)) dress.set(it.uid, s); else Net.equipItem(it, s);
    say(`Equipped ${it.name}.`);
    return { ok: true, slot: s };
  };
  G.unequip = slot => {
    const it = G.char.equip[slot];
    if (!it) return false;
    if (!addToBag(it)) { say('Bag is full.', 'warn'); return false; }
    delete G.char.equip[slot];
    dress.delete(it.uid);
    G.rebuildHero();
    Net.unequipItem(slot);
    return true;
  };
  const nearby = p => !!p && Math.hypot(G.hero.x-p.x,G.hero.z-p.z) < 4 && (!p.stand || Math.hypot(G.hero.x-p.stand[0],G.hero.z-p.stand[1]) < 4.98);      // stand: where the server has them (js/market.js)
  G.nearVendor = () => nearby(G.vendor) || (G.mode === 'town' && nearby(townSpot('vendor'))) ||
    (G.mode === 'field' && G.zone?.npcs.some(n => n.kind === 'vendor' && nearby(n)));
  G.buyMarket = async (key, vendorId) => {
    const shop = G.vendor, char = G.char;
    const fail = reason => { say(reason,'warn'); return { ok:false, reason }; };
    if (!shop || shop.id !== vendorId || !nearby(shop) || !G.hero.alive || G.pvp?.active) return fail('Move back to the shopkeeper to trade.');
    const row = shop.stock.find(r => r.key === key);
    if (!row || G.buying) return {ok:false, reason:'unavailable'};
    if (char.gold < row.price) return fail('Not enough gold.');
    if (Net.isOnline()) {
      G.buying = true;
      try {
        await flushClaim();
        if (char !== G.char || shop !== G.vendor || !nearby(shop) || !G.hero.alive || G.pvp?.active) return fail('Trade interrupted.');
        const res = await Net.buyMarket(shop.id, key, G.visit?.entry || G.hero, shop.area);
        if (!res.ok) return fail(res.error || 'The shopkeeper is unavailable.');
        const sync = await G.syncServer({flush:false});
        if (!sync.ok) return fail('Purchase complete. Reconnect to refresh your bag.');
      } finally { G.buying = false; }
    } else {
      const it = { ...row.item };
      if (it.stats) it.stats = { ...it.stats };
      if (!addToBag(it)) return fail('Your bag is full.');
      char.gold -= row.price;
    }
    say(`Bought ${row.item.name} for ${row.price}g.`, 'gold');
    return {ok:true, paid:row.price};
  };
  G.vendorPrice = it => Math.max(1, Math.round(D.vendorPrice(it) * (G.char.race === 'hearthfolk' && !(it.trade || I.MATERIALS[it.id]?.use === 'trade') ? 16 / 15 : 1)));   // Born Haggler (not on Trade Order crates)
  G.sellToVendor = bagIdx => {
    const it = G.char.bag.slots[bagIdx];
    if (!it) return 0;
    if (isFresh(it)) { putAway([it]); return 0; }
    const p = G.vendorPrice(it);
    G.char.bag.slots[bagIdx] = null;
    G.char.gold += p;
    const sent = Promise.resolve(Net.sellToVendor(it));
    sent.then(r => { if (!r.ok && !r.skipped && Net.isOnline()) G.syncServer({ flush: false }); });
    say(`The pawnbroker paid ${p}g for ${it.name}. (A shop shelf would fetch about ${Math.round(D.fairPriceOf(it) * (it.type === 'gear' ? 1 : it.qty || 1))}g.)`, 'gold');
    G.buyback.sold(it, p, bagIdx, sent);   // it can be bought back; also the race intros' first sale (quests.js orVendor)
    return p;
  };
  // Gone for good and for nothing. `it`: the very stack the player said yes to, wherever it lies by now. Online the server goes
  // first, so a refusal (a fight with another player, a lost connection) leaves the bag as it was.
  G.destroyItem = async it => {
    const at = () => G.char.bag.slots.findIndex(x => x && (x === it || (it.netId && x.netId === it.netId))), no = reason => { say(reason, 'warn'); return { ok: false, reason }; };
    const char = G.char, qty = it?.qty || 1;
    if (!it || at() < 0) return no('That is no longer in your bag.');
    if (G.pvp?.active || !G.hero?.alive) return no('Finish the fight first.');
    const theirs = isFresh(it) ? G.netPending.items.filter(x => x.uid === it.uid || (x.id && x.id === it.id)) : [];
    if (theirs.length && theirs.every(x => claims.get(x.uid)?.tries)) {      // refused by the server so far: it is only here, so it goes here
      G.netPending.items = G.netPending.items.filter(x => !theirs.includes(x)); char.bag.slots[at()] = null;
      say(`You destroyed ${it.name}${qty > 1 ? ' ×' + qty : ''}.`); checkpoint();
      return { ok: true };
    }
    if (isFresh(it)) { putAway([it]); return { ok: false, reason: 'being put away' }; }
    const r = await Net.destroyItem(it);
    if (Net.isOnline() && !r.ok) { G.syncServer({ flush: false }); return no(r.status === 409 && r.error ? r.error : 'The item could not be destroyed. Try again.'); }
    if (char !== G.char) return r;
    const i = at(); if (i >= 0) char.bag.slots[i] = null;
    say(`You destroyed ${it.name}${qty > 1 ? ' ×' + qty : ''}.`);
    return { ok: true };
  };
  G.toggleProtect = i => {
    if (hasLegendary('leg_bag_holding_on')) Bag.upgradeToHoldingOn(G.char.bag);
    const r = Bag.toggleProtect(G.char.bag, i);
    if (!r.ok) say(r.reason, 'warn');
    else if (r.goods) { Net.setGoodsSlot?.(G.char.bag.goodsSlot ?? null); if (r.locked) say('The seventh lock: it keeps goods and materials through a death (nothing else).'); }
    else if (G.char.bag.protected.length === Bag.MAX_PROTECTED) Net.setProtectedSlots(G.char.bag.protected);
    return r;
  };
  G.moveBag = (from, to) => { const it = G.char.bag.slots[from]; Bag.moveSlot(G.char.bag, from, to); return Promise.resolve(Net.moveItem(from, to, it)).then(r => { if (!r.ok && !r.skipped && Net.isOnline()) G.syncServer({ flush: false }); return r; }); };

  // ---------- your shop ----------
  // The server moves the actual item and charges the actual price. Never create a local
  // listing or remove a stack on a rejected request. Reload even after a conflict.
  async function shopMutation(request) {
    const result = await request;
    if (!result.ok) {
      const reason = result.error || result.skipped || 'The store could not be updated.';
      say(reason, 'warn');
      await G.syncServer();
      return { ...result, reason };
    }
    await G.syncServer();
    Net.announceShop();
    return result;
  }
  G.placeFixture = (type, x, z, rot = 0) => {
    const def = D.FIXTURES[type];
    if (!def) return { ok: false, reason: 'unknown fixture' };
    if (Net.isOnline()) {
      const place = Shop.canPlace(G.shop, type, x, z, rot);
      if (!place.ok) return place;
      return shopMutation(Net.placeFixture(type, x, z, rot)).then(r => ({ ...r, fixture: G.shop.fixtures.find(f => f.id === r.data?.id) }));
    }
    if (G.char.gold < def.cost) return { ok: false, reason: `need ${def.cost}g` };
    const r = Shop.placeFixture(G.shop, type, x, z, rot);
    if (r.ok) { G.char.gold -= def.cost; say(`Placed a ${def.name} (-${def.cost}g).`); }
    return r;
  };
  // May this fixture be sold back? Never the only register: customers could not pay any more.
  G.canSellFixture = id => {
    const fx = G.shop.fixtures.find(f => f.id === id);
    if (!fx) return { ok: false, reason: 'no such fixture in your store' };
    if (fx.type === 'fix_checkout' && Shop.checkouts(G.shop).length < 2) return { ok: false, last: true, reason: 'This is your only register, and customers cannot pay without one. Place another before you sell it.' };
    if (Net.isOnline() && fx.slots.some(s => s.item)) return { ok: false, reason: 'Take the items off it first.' };
    return { ok: true, fixture: fx, refund: Math.floor(D.FIXTURES[fx.type].cost / 2) };
  };
  G.removeFixture = id => {
    const fx = G.shop.fixtures.find(f => f.id === id);
    if (!fx) return false;
    if (G.opening.running()) { say('Finish your first sale before you sell the furniture.', 'warn'); return false; }
    const may = G.canSellFixture(id); if (!may.ok) { say(may.reason, 'warn'); return false; }
    if (Net.isOnline()) return shopMutation(Net.removeFixture(fx.netId)).then(r => r.ok);
    const items = Shop.removeFixture(G.shop, id) || [];
    items.forEach(addToBag);
    const refund = Math.floor(D.FIXTURES[fx.type].cost / 2);
    G.char.gold += refund;
    say(`Sold the ${D.FIXTURES[fx.type].name} back for ${refund}g.`);
    return true;
  };
  G.stock = (fixId, slotIdx, bagIdx, price) => {
    const it = G.char.bag.slots[bagIdx];
    if (!it) return { ok: false, reason: 'empty bag slot' };
    if (Net.isOnline()) {
      const slot = G.shop.fixtures.find(f => f.id === fixId)?.slots[slotIdx];
      if (!slot || slot.item) return { ok: false, reason: 'no free shelf slot' };
      if (!it.netId) {
        return putAway([it]);
      }
      const amount = price ?? Shop.suggestPrice(G.shop, it) * (it.qty || 1);
      return shopMutation(Net.listItem(G.shop, fixId, slotIdx, it, amount));
    }
    const r = Shop.stockSlot(G.shop, fixId, slotIdx, it, price);
    if (r.ok) { G.char.bag.slots[bagIdx] = null; const sl = G.shop.fixtures.find(f => f.id === fixId)?.slots[slotIdx]; Net.listItem(G.shop, fixId, slotIdx, it, sl?.price || price || 1); }
    else say(r.reason, 'warn');
    return r;
  };
  G.unstock = (fixId, slotIdx) => {
    if (G.opening.has(fixId, slotIdx)) { say('Leave it on the shelf: somebody may want it.', 'warn'); return null; }
    const slot = G.shop.fixtures.find(f => f.id === fixId)?.slots[slotIdx];
    if (Net.isOnline()) {
      if (!slot?.netListing) return null;
      if (!Bag.freeSlots(G.char.bag)) { say('Make room in your bag first.', 'warn'); return null; }
      return shopMutation(Net.unlistItem(slot.netListing)).then(r => r.ok ? slot.item : null);
    }
    const it = Shop.unstockSlot(G.shop, fixId, slotIdx);
    if (it && !addToBag(it)) Shop.stockSlot(G.shop, fixId, slotIdx, it);
    return it;
  };
  G.setPrice = (fixId, slotIdx, p) => {
    if (G.opening.has(fixId, slotIdx)) return G.opening.setPrice(p);
    if (!Net.isOnline()) return Shop.setPrice(G.shop, fixId, slotIdx, p);
    const slot = G.shop.fixtures.find(f => f.id === fixId)?.slots[slotIdx];
    if (!slot?.netListing || !Number.isFinite(p)) return false;
    return shopMutation(Net.reprice(slot.netListing, Math.max(1, Math.round(p)))).then(r => r.ok);
  };
  G.setOpen = open => { Shop.setOpen(G.shop, open); say(open ? 'Doors open. Customers incoming.' : 'Doors closed.'); };
  G.hire = id => {
    if (Shop.STAFF.some(s => s.id === id || s.role === id)) {     // the rest of the job board: guard, barker, stocker, janitor
      const r = Shop.hireStaff(G.shop, id, G.char.gold);
      if (r.ok) { G.char.gold -= r.cost; say(`Hired ${r.staff.name}: ${ECON.wages[r.staff.role]}g a shop day (-${r.cost}g up front).`); } else say(r.reason, 'warn');
      return r;
    }
    const r = Shop.hireCashier(G.shop, id, G.char.gold);
    if (r.ok) { G.char.gold -= r.cost; say(`Hired ${G.shop.cashier.name}. Sales now happen while you are away.`); } else say(r.reason, 'warn');
    return r;
  };
  G.fire = id => { const s = Shop.fireStaff(G.shop, id); if (s) say(`${s.name} hands in the apron.`); return !!s; };
  G.setReturnsDesk = on => { G.shop.returnsDesk = !!on; say(on ? 'The returns desk is open: customers can bring things back for their money.' : 'The returns desk is closed.'); return G.shop.returnsDesk; };
  G.storeRating = () => Shop.rating(G.shop, { selfCheckout: hasLegendary('leg_register_first_sale') });
  // ---------- repairs (economy.js): kills wear your gear a little, a death a lot; a vendor or smith mends it
  G.repairCost = () => repairCost(G.char.equip, G.char.wear, it => D.fairPriceOf(it));
  G.nearSmith = () => (G.mode === 'town' && Math.hypot(G.hero.x - townSpot('smithy').door[0], G.hero.z - townSpot('smithy').door[1]) < 5) || (G.mode === 'field' && !!G.zone?.npcs.some(n => n.kind === 'supplies' && Math.hypot(G.hero.x - n.x, G.hero.z - n.z) < 4));
  G.repair = () => {
    if (!(G.char.wear > 0)) return { ok: false, reason: 'nothing to mend' };
    if (!G.nearVendor() && !G.nearSmith()) { say('A vendor or a smith can mend your gear.', 'warn'); return { ok: false, reason: 'no one to mend it here' }; }
    const cost = G.repairCost();
    if (G.char.gold < cost) { say(`Mending your gear costs ${cost}g.`, 'warn'); return { ok: false, reason: 'gold', cost }; }
    G.char.gold -= cost; G.char.wear = 0; G.rebuildHero();
    say(`Your gear is mended (-${cost}g).`, 'gold');
    return { ok: true, cost };
  };
  function wearGear(n) {
    const w0 = G.char.wear || 0, at = ECON.repair.wornAt;
    G.char.wear = Math.min(WEAR_MAX, w0 + n);
    if (w0 < at && G.char.wear >= at) { G.rebuildHero(); say('Your gear is worn out: it gives half of what it should until a vendor or a smith mends it.', 'warn'); }
    else if (w0 < at * 0.75 && G.char.wear >= at * 0.75) say('Your gear is getting worn. A vendor or a smith can mend it.', 'warn');
  }
  // ---------- consumables: the quick slots (potion keys), cooldowns per kind, effects by items.js CONSUMABLE_USE
  const consumableIdx = id => { let best = -1; G.char.bag.slots.forEach((it, i) => { if (it?.type === 'consumable' && it.id === id && (best < 0 || (it.potency || 0) > (G.char.bag.slots[best].potency || 0))) best = i; }); return best; };
  G.quickSlots = () => Array.from({ length: QUICK_SLOTS }, (_, i) => {
    const id = G.char.quick?.[i] || QUICK_DEFAULT[i], def = I.CONSUMABLES[id], rule = I.CONSUMABLE_USE[def?.effect];
    const count = G.char.bag.slots.reduce((n, it) => n + (it?.type === 'consumable' && it.id === id ? it.qty || 1 : 0), 0);
    const left = Math.max(0, (G.itemCd[rule?.category] || 0) - G.time);
    return { slot: i, id, name: def?.name || id, effect: def?.effect, category: rule?.category, count, cooldown: rule?.cooldown || 0, left, ready: count > 0 && left <= 0 };
  });
  G.setQuick = (i, id) => { if (i < 0 || i >= QUICK_SLOTS || (id && !I.CONSUMABLES[id])) return false; (G.char.quick ||= [null, null, null, null])[i] = id || null; return true; };
  G.useQuick = i => {
    const q = G.quickSlots()[i];
    if (!q) return { ok: false, reason: 'no such slot' };
    const idx = consumableIdx(q.id);
    if (idx < 0) { refuse(`No ${q.name} in your bag.`); return { ok: false, reason: 'none' }; }
    return G.useConsumable(idx);
  };
  G.useConsumable = (bagIdx, quiet = false) => {
    const it = G.char.bag.slots[bagIdx], h = G.hero;
    if (!it || it.type !== 'consumable') return { ok: false, reason: 'not a consumable' };
    if (!h || !h.alive) return { ok: false, reason: 'dead' };
    const rule = I.consumableUse(it);
    if (!rule) return { ok: false, reason: 'not a consumable' };
    const left = (G.itemCd[rule.category] || 0) - G.time;
    if (left > 0) { if (!quiet) refuse(`${it.name} is not ready (${Math.ceil(left)} s).`); return { ok: false, reason: 'cooldown', left }; }
    let tgt = null;
    if (rule.category === 'flask') { tgt = G.target && G.target.alive && G.target.team !== h.team ? G.target : autoTarget(); if (!tgt) { if (!quiet) refuse('Nothing to throw it at.'); return { ok: false, reason: 'bad target' }; } }
    if (rule.category === 'meal') {
      const no = (reason, msg) => { if (!quiet) say(msg, 'warn'); return { ok: false, reason }; };
      if (rule.peace && G.inCombat()) return no('combat', 'You cannot sit down to eat in the middle of a fight.');
      if (h.moving || G.input.dx || G.input.dz) return no('moving', 'Stand still to eat.');      // or the first step would waste the dish
      if (Net.isOnline() && !it.netId) return no('item pending', `${it.name} is still coming off the stove. Try again in a moment.`);
    }
    const r = F.useConsumable(G.world, h, it, { target: tgt });
    if (r.healed) G.meter.hear({ type: 'heal', src: h.id, id: h.id, amount: r.healed });      // drunk between two steps: its event is gone by the next
    if (!r.ok) { if (!quiet) say(r.reason === 'full health' ? 'You are at full health.' : r.reason === 'range' ? 'Out of range.' : r.reason === 'cc' ? 'You can\'t do that right now.' : `You can't use ${it.name} now.`, 'warn'); return r; }
    Bag.takeFrom(G.char.bag, bagIdx, 1);
    if (rule.cooldown) G.itemCd[rule.category] = G.time + rule.cooldown;
    if (r.effect === 'buff' || r.effect === 'poison') {      // the bottle is the character's, not the zone's: it comes along (spawnHero)
      const rec = { item: { id: it.id, name: it.name, effect: r.effect, stat: r.stat, potency: r.potency, level: it.level }, until: G.time + rule.duration };
      G.char.buffs = liveBuffs().filter(b => !(b.item.effect === r.effect && (r.effect === 'poison' || b.item.stat === r.stat)));
      G.char.buffs.push(rec);
      if (r.effect === 'buff') G.rebuildHero();
    }
    const told = Net.useConsumable?.(it);
    if (r.effect === 'meal') { sitDown(it, r, told); return r; }
    say(r.effect === 'heal' ? `${it.name}: +${r.healed} health.` : r.effect === 'buff' ? `${it.name}: +${r.potency} ${D.STAT_NAMES[r.stat] || r.stat} for ${Math.round(rule.duration / 60)} min.`
      : r.effect === 'poison' ? `${it.name} on your weapon for ${Math.round(rule.duration / 60)} min.` : `${it.name} bursts over ${r.hit} of them.`, 'loot');
    return r;
  };
  // ---------- eating (items.js DISHES): eatSecs of sitting still and out of combat, the dish's share of your health a
  // second at a time, and at the end you are Well Fed. The dish is gone from the first bite, wherever you stop.
  let plate = null;      // what stops it: where you sat down, the damage you had taken by then, and the bites so far
  function sitDown(it, r, told) {
    const h = G.hero, who = G.char;
    G.stopFishing('eating'); G.moveTo = null; G.pending = null;
    G.leaveTrolley?.();
    G.eating = { id: it.id, name: it.name, from: G.time, until: G.time + r.eatSecs, heal: Math.round(h.maxHp * r.heal), startedAt: G.time };
    plate = { x: h.x, z: h.z, taken: h.stats.dmgTaken, bites: 0, secs: r.eatSecs, stats: r.stats, level: it.level, duration: r.duration };
    G.fx.push({ type: 'eat', id: h.id, item: it.id, x: h.x, z: h.z, t: G.time });
    say(`${it.name}: eating...`, 'loot');
    // the server took the dish off its stack; if it would not, there is nothing on the plate
    const meal = G.eating;
    if (Net.isOnline()) r.server = told?.then(async res => {
      if (res.ok || G.char !== who) return res;
      if (!retryable(res) && G.eating === meal) G.stopEating('refused');
      await G.syncServer({ flush: false });
      return res;
    });
  }
  G.stopEating = (reason = null) => {
    if (!G.eating) return false;
    G.eating = null; plate = null;
    if (reason) say('You leave the rest of your meal.', 'warn');
    return true;
  };
  function stepEating() {
    const m = G.eating, h = G.hero;
    if (!m) return;
    if (!h.alive || G.inCombat() || h.stats.dmgTaken > plate.taken || Math.hypot(h.x - plate.x, h.z - plate.z) > 0.3 || h.casting || G.riding?.() || C.isHardCC(G.world, h)) return G.stopEating('stopped');
    const done = G.time >= m.until, due = done ? plate.secs : Math.min(plate.secs, Math.floor(G.time - m.startedAt));
    let real = 0;
    for (; plate.bites < due; plate.bites++) { const n = Math.min(Math.round(m.heal * (plate.bites + 1) / plate.secs) - Math.round(m.heal * plate.bites / plate.secs), h.maxHp - h.hp - real); if (n > 0) real += n; }
    if (real > 0) { h.hp += real; h.stats.healDone += real; G.fx.push({ type: 'heal', id: h.id, src: h.id, amount: Math.round(real), x: h.x, z: h.z, t: G.time }); }
    if (!done) return;
    const { stats, level, duration } = plate;
    G.eating = null; plate = null;
    const rec = { item: { id: m.id, name: m.name, effect: 'meal', stats, level }, until: G.time + duration };
    G.char.buffs = [...liveBuffs().filter(b => b.item.effect !== 'meal'), rec];
    F.addConsumableAura(G.world, h, rec.item, duration);
    G.rebuildHero();
    say(`Well Fed: ${F.mealText(stats)} for ${Math.round(duration / 60)} min.`, 'loot');
  }
  // ---------- the legendary you wear: its skill (the Velvet Rope's Guest List, the Manager's Key's Override)
  G.legendarySkill = () => G.hero?.abilities.find(a => a.legendary) || null;
  G.castLegendary = (quiet = false, over = null) => {
    const ab = G.legendarySkill(), h = G.hero;
    if (!ab || !h || !h.alive) return { ok: false, reason: 'no legendary skill' };
    if (!canGo(ab, over, h)) over = null;
    const ally = ab.target === 'ally' ? over || (G.target && G.target.alive && G.target.team === h.team ? G.target : h) : null;
    const r = F.cast(G.world, h, ab.id, ally ? ally.id : G.target?.id);
    if (!r.ok && !quiet) { const msg = F.REASONS[r.reason]; if (msg) refuse(r.reason === 'cooldown' ? `${ab.name}: ${Math.ceil(F.cooldownLeft(G.world, h, ab.id))} s.` : msg); }
    else if (r.ok) { G.stopFishing('casting'); G.stopEating('casting'); say(`${ab.name}!`, 'loot'); }
    return r;
  };
  // ---------- Pocket Rock, Other Pocket Rock: two points in the open world and the path between them
  const rocksPower = () => G.hero?.powers?.rocks || null;
  const hereKey = () => (G.mode === 'town' ? 'town' : G.mode === 'field' ? G.zoneId : null);
  const nearRock = i => { const p = G.char.rocks?.[i], P = rocksPower(); return !!p && !!P && p.zone === hereKey() && Math.hypot(G.hero.x - p.x, G.hero.z - p.z) <= P.radius; };
  G.setRock = i => {
    const P = rocksPower();
    if (!P) return { ok: false, reason: 'you are not wearing the pocket rocks' };
    if (i !== 0 && i !== 1) return { ok: false, reason: 'two rocks: 0 or 1' };
    if (!hereKey()) { say('Not in here: the rocks want open sky.', 'warn'); return { ok: false, reason: 'not in the open world' }; }
    if (G.world.ents.some(e => e.alive && e.worldBoss && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < P.bossRange)) { say('Not this close to a world boss.', 'warn'); return { ok: false, reason: 'too close to a world boss' }; }
    const point = { zone: hereKey(), x: G.hero.x, z: G.hero.z };
    const set = ok => {
      if (!ok) { say('Cannot anchor here. Stand still and wait for combat to end.', 'warn'); return { ok: false }; }
      (G.char.rocks ||= [null, null])[i] = point;
      say(i ? 'You set Other Pocket Rock down.' : 'You set Pocket Rock down.', 'loot');
      return { ok: true };
    };
    return G.fieldRock ? G.fieldRock('rock_set' + i, point).then(set) : set(true);
  };
  G.walkThePath = () => {
    const P = rocksPower();
    if (!P) return { ok: false, reason: 'you are not wearing the pocket rocks' };
    const from = nearRock(0) ? 0 : nearRock(1) ? 1 : -1, to = G.char.rocks?.[1 - from];
    if (from < 0 || !to) { say('Stand by one of your pocket rocks, with the other set down somewhere.', 'warn'); return { ok: false, reason: 'stand by one rock with the other set' }; }
    if (G.rocksReadyAt > G.time) { refuse(`The path is not ready (${Math.ceil((G.rocksReadyAt - G.time) / 60)} min).`); return { ok: false, reason: 'cooldown', left: G.rocksReadyAt - G.time }; }
    if (G.time - G.lastPlayerDmg < P.pvpDamageLock) { say('Not while a player is on you.', 'warn'); return { ok: false, reason: 'player damage' }; }
    const point = { zone: hereKey(), x: G.hero.x, z: G.hero.z };
    G.moveTo = null;
    const start = ok => {
      if (!ok) { say('Path unavailable. Check both rocks and wait for combat and cooldowns to end.', 'warn'); return { ok: false }; }
      G.channel = { kind: 'rocks', until: G.time + P.channel, taken: G.hero.stats.dmgTaken, to, ...point };
      say('You start down the path between the rocks...', 'info');
      return { ok: true, channel: P.channel };
    };
    return G.fieldRock ? G.fieldRock('rock_start' + from, point).then(start) : start(true);
  };
  function stepChannel() {
    const ch = G.channel, h = G.hero;
    if (!ch) return;
    if (!rocksPower() || !h.alive || h.stats.dmgTaken > ch.taken || Math.hypot(h.x - ch.x, h.z - ch.z) > 0.3 || C.isHardCC(G.world, h)) { G.channel = null; say('The path slips away.', 'warn'); return; }
    if (G.time < ch.until) return;
    G.channel = null; G.rocksReadyAt = G.time + rocksPower().cooldown;
    if (G.fieldRock) G.rockLanding = ch.to;
    if (ch.to.zone === hereKey()) { h.x = ch.to.x; h.z = ch.to.z; }
    else if (ch.to.zone === 'town') G.enter('town', { at: [ch.to.x, ch.to.z] });
    else G.enter('field', { zone: ch.to.zone, at: [ch.to.x, ch.to.z] });
    say('Rock. Other Rock. You are there.', 'loot');
  }
  G.playerAtTill = () => {
    if (G.mode !== 'shop') return false;
    const [cx, cz] = worldToShop(G.hero.x, G.hero.z);
    return Shop.checkouts(G.shop).some(co => { const a = Shop.accessCell(G.shop, co); return a && Math.hypot(cx - (a[0] + 0.5), cz - (a[1] + 0.5)) < 1.6; });
  };
  function onShopSale(s) {
    if (G.mode !== 'shop' || s.by !== 'you') say(`Sold ${s.name} for ${s.price}g (${s.by}).`, 'gold'); else say(`Rang up ${s.name}: ${s.price}g.`, 'gold');
    for (const qid of Q.onSale(G.char.quests, s.id, 1)) reportProgress(qid);
    if (s.tip) say(`The Register of First Sale: a ${s.tip}g tip.`, 'gold');
    storyEvt({ type: 'sell', id: s.id, itemType: s.type, price: s.price, fair: s.fair, wage: s.wage || 0, qty: 1,
      guard: !!s.guard, staff: s.staff || 0, returned: !!s.returned, selfLooted: !!s.lootedBy && s.lootedBy === G.char.name, day: G.shop.day });
    if (s.listing != null) G.soldListings.push(s.listing);
  }

  // ---------- visiting ----------
  G.buy = async listingId => {
    if (!G.visit || G.visit.merchant) return { ok: false, reason: 'not in a player shop' };
    const l = Shop.listings(G.visit.shop).find(x => x.listingId === listingId);
    if (!l) return { ok: false, reason: 'sold out' };
    if (G.char.gold < l.price) { say('Not enough gold.', 'warn'); return { ok: false, reason: 'gold' }; }
    if (!Bag.freeSlots(G.char.bag) && !G.char.bag.slots.some(s => s && Bag.merges(s) && s.type === l.item.type && s.id === l.item.id && !s.lootedBy && s.qty < Bag.STACK)) { say('Bag is full.', 'warn'); return { ok: false, reason: 'bag full' }; }
    Net.trustClient({ gold: G.char.gold, netIds: G.char.bag.slots.filter(x => x?.netId).map(x => x.netId) });   // offline: the client's purse and bag are the truth
    // what the legendary chains ask about a purchase: how long it sat on that shelf, and how new its seller is
    const shelf = G.visit.shop.fixtures.find(f => f.id === l.fixId)?.slots[l.slot];
    const listedDays = shelf?.listedDays ?? 0, sellerLevel = G.visit.shop.ownerLevel ?? G.neighbors.find(n => n.ownerId === G.visit.ownerId)?.ownerLevel ?? null;
    const visit = G.visit;
    const r = await Net.buyFromShop(visit.ownerId, listingId, l.price, shelf?.netListing);
    if (r.ok && r.item) {
      Shop.recordCharge(visit.shop);
      delete r.item.lootedBy;                           // bought, not looted
      if (Net.isOnline()) {
        // The server transfers a complete stack to its own slot. Merging it with another
        // stack loses the row id needed for subsequent actions and relisting.
        if (r.gold != null) G.char.gold = r.gold;
        if (Number.isInteger(r.slot) && !G.char.bag.slots[r.slot]) G.char.bag.slots[r.slot] = r.item;
        await G.syncServer();
      } else { G.char.gold -= r.price; addToBag(r.item); }
      say(`Bought ${r.item.name} for ${r.price}g from ${visit.name}.`, 'gold');
      storyEvt({ type: 'buy', id: r.item.id, itemType: r.item.type, armorType: r.item.armorType, crafted: !!r.item.crafted, seller: visit.ownerId, price: r.price,
        fair: D.fairPriceOf(r.item) * (r.item.type === 'gear' ? 1 : r.item.qty || 1), qty: 1, listedDays, sellerLevel });
    }
    else { say(r.reason || 'could not buy', 'warn'); if (Net.isOnline()) await G.refreshNeighbors(); }
    return r;
  };

  // ---------- quests and story ----------
  function reportProgress(id) {
    const p = Q.progress(G.char.quests, id);
    say(p.n > 1 ? `${Q.quest(id).title}: ${p.have}/${p.n}` : `${Q.quest(id).title}: done. ${W.NPC[Q.turnInNpc(Q.quest(id))]?.name || "The giver"} will want to hear.`, 'quest');
    saveQuest(id);
  }
  function storyEvt(ev) {
    const res = Q.storyEvent(G.char.quests, ev, G.char.prof);
    for (const x of res) {
      saveQuest(x.line.id);
      if (x.progress != null) { say(`${x.line.title}: ${x.progress}/${Q.stepCount(Q.effectiveStep(x.line.steps[G.char.quests.story[x.line.id].step], G.char.ruleset, G.char.prof))}`, 'quest'); continue; }
      say(`${x.line.title}: done - ${x.finishedStep.text.split('.')[0]}.`, 'quest');
      if (x.finishedLine) grantStoryRewards(x.line);
      else { const nx = Q.effectiveStep(x.line.steps[G.char.quests.story[x.line.id].step], G.char.ruleset, G.char.prof); G.popup = { title: x.line.title, text: nx.text, kind: 'story' }; }
    }
    return res;
  }
  G.storyEvent = storyEvt;
  // Start the story lines this character can start now (prerequisites done, level reached) and tell the server.
  function refreshStory() {
    const started = Q.storyRefresh(G.char.quests, G.char.race, G.char.ruleset, G.char.level);
    for (const id of started) Net.acceptQuest(id);
    for (const id of Q.storyPass(G.char.quests, G.char.prof)) saveQuest(id);      // a gathering step you have no skill for
    if (started.length) checkpoint();
    G.storyLevel = G.char.level;
    return started;
  }
  // A story gather step for a story material (receipt scraps, an evergreen sprig): each salvage / pick / skinning
  // with that profession while the step is active turns one or two up. Story materials are tracked on the step,
  // not in the bag.
  function storyFind(prof) {
    const f = Q.storyFindFor(G.char.quests, prof);
    if (!f) return;
    const qty = 1 + (G.r() < 0.5 ? 1 : 0);
    say(`Found ${qty} ${f.name} (story).`, 'quest'); storyEvt({ type: 'gather', id: f.item, qty });
  }
  // ---- rewards. A finished line's gold and XP are paid at once; its items are owed until they are in the bag.
  // With a server character the server mints them (turn_in_quest) and its rows are adopted; if it refuses offline
  // (the offline world is not the truth) or there is no server character, items.js mints them here by the same
  // rules. A full bag keeps the item owed, never lost.
  const hasLegendary = id => !!G.char?.flags.legendaries?.includes(id);
  G.hasLegendary = hasLegendary;
  function unlockLegendary(id) {
    const list = (G.char.flags.legendaries ||= []);
    if (!list.includes(id)) list.push(id);
    if (id === 'leg_bag_holding_on') Bag.upgradeToHoldingOn(G.char.bag);
    say(`${LEGENDARIES[id].name} is yours. ${LEGENDARIES[id].effect.shop || LEGENDARIES[id].effect.pve}`, 'loot');
  }
  function mintOwed(o) {
    const got = [];
    o.tokens = o.tokens.filter(t => {
      const leg = LEGENDARIES[t];
      if (leg && !leg.base) { unlockLegendary(t); got.push(leg.name); return false; }
      if (!leg && !I.rewardSpec(t, { cls: G.char.cls, level: G.char.level })) return false;
      if (Bag.freeSlots(G.char.bag) < 1) return true;               // waits for room
      const it = leg ? I.makeLegendary(G.r, { id: t, ...leg }, { cls: G.char.cls }) : I.questReward(G.r, t, { cls: G.char.cls, level: G.char.level });
      if (!it) return false;
      addToBag(it); got.push(it.name); say(`Reward: ${it.name}.`, 'loot');
      return false;
    });
    return got;
  }
  function askServer(o) {
    if (o.asking || (o.retryAt || 0) > G.time) return;
    o.asking = true;
    Net.turnInQuest(o.line).then(r => {
      o.asking = false;
      const owed = G.char?.quests.owed || [];
      if (r.ok) {
        for (const row of r.data?.minted || []) { const it = Net.itemFromNet(row); if (it && addToBag(it)) say(`Reward: ${it.name}.`, 'loot'); }
        for (const u of r.data?.unlocks || []) if (LEGENDARIES[u] && !hasLegendary(u)) unlockLegendary(u);
        if (owed.includes(o)) owed.splice(owed.indexOf(o), 1);
        if (Net.isOnline()) G.syncServer({ flush: false });
        return;
      }
      if (Net.isOnline() && o.goods) {      // a notice-board quest: "not done yet" is asked again; one it does not know is offered twice, then it was paid
        o.tries = (o.tries || 0) + (r.status === 404 ? 1 : 0); o.retryAt = G.time + 15;
        if (o.tries >= 3) { if (owed.includes(o)) owed.splice(owed.indexOf(o), 1); G.syncServer({ flush: false }); } else if (r.status === 404) Net.acceptQuest(o.line);
        return;
      }
      if (Net.isOnline()) { o.retryAt = G.time + 30; Net.acceptQuest(o.line); return; }   // the server owns the bag: ask again (too soon, bag full)
      o.local = true; deliverOwed();
    }).catch(() => { o.asking = false; o.local = true; });
  }
  function deliverOwed() {
    const owed = G.char?.quests.owed || [], got = [];
    for (const o of [...owed]) {
      if (Net.hasServerCharacter() && !o.local) { if (Bag.freeSlots(G.char.bag) >= o.tokens.filter(t => LEGENDARIES[t]?.base || I.rewardSpec(t, { cls: G.char.cls })).length) askServer(o); continue; }
      got.push(...mintOwed(o));
      if (!o.tokens.length) owed.splice(owed.indexOf(o), 1);
    }
    return got;
  }
  G.deliverOwed = deliverOwed;
  function grantStoryRewards(line) {
    const rw = line.rewards || {};
    const xp = W.questPay(W.questlineXp(rw.xpPct, G.char.level));
    G.growth.share(L => W.questPay(W.questlineXp(rw.xpPct, L)));
    G.char.gold += rw.gold || 0;
    gainXp(xp);
    const got = [], tokens = [];
    for (const t of rw.items || []) {
      if (t.startsWith('qi_')) { if (!G.char.quests.storyItems.includes(t)) G.char.quests.storyItems.push(t); got.push(t.replace(/^qi_/, '').replace(/_/g, ' ')); }
      else tokens.push(t);
    }
    if (rw.title && !(G.char.titles ||= []).includes(rw.title)) G.char.titles.push(rw.title);
    if (tokens.length || Net.hasServerCharacter()) (G.char.quests.owed ||= []).push({ line: line.id, tokens });
    got.push(...deliverOwed());
    const waiting = (G.char.quests.owed || []).some(o => o.line === line.id && o.tokens.length);
    const started = refreshStory();
    const next = Q.storyWaiting(G.char.quests, G.char.race, G.char.level)[0];
    G.popup = { title: `${line.title} complete`, text: `+${rw.gold || 0} gold, +${xp} XP${got.length ? ', ' + got.join(', ') : ''}${rw.title ? `. Title: ${rw.title}` : ''}.${waiting ? '\nYour reward is on its way (make room in your bag).' : ''}${started.length ? `\n\nNew: ${started.map(id => Q.storyLine(id)?.title || id).join(', ')}` : next ? `\n\nNext: ${next.line.title}, at level ${next.level}.` : ''}`, kind: 'reward' };
    say(`${line.title} complete: +${rw.gold || 0}g, +${xp} XP.`, 'loot');
  }
  // ---- the legendary chains: offered by the NPC of their first step once you hold the Spare Key (level 25)
  G.legendaryName = l => LEGENDARIES[l?.legendary]?.name || 'a legendary';
  G.storyOffers = npcId => Q.storyOffers(G.char.quests, { cls: G.char.cls, level: G.char.level, prof: G.char.prof }).filter(l => !npcId || Q.offerNpc(l) === npcId);
  G.storyNeedsSkill = l => Q.lineNeeds(l, G.char.prof);
  G.acceptStory = id => {
    const r = Q.storyAccept(G.char.quests, id, { cls: G.char.cls, level: G.char.level, prof: G.char.prof });
    if (!r.ok) { say(r.reason, 'warn'); return r; }
    Net.acceptQuest(id);
    checkpoint();
    say(`Accepted: ${r.line.title} (${LEGENDARIES[r.line.legendary]?.name || 'legendary'}).`, 'quest');
    G.popup = { title: r.line.title, text: `${LEGENDARIES[r.line.legendary]?.fantasy || ''}\n\n${r.line.steps[0].text}`, kind: 'story' };
    if (G.dialog?.npc === Q.offerNpc(r.line)) G.dialog.story = storyEvt({ type: 'talk', id: G.dialog.npc });   // you are already talking to them
    return r;
  };
  // ---- commissions (craft_order steps)
  G.craftOrders = () => Q.storyActive(G.char.quests, G.char.prof).filter(s => s.step.type === 'craft_order').map(s => {
    const req = I.recipeSkill(CRAFT_ORDER.level), self = G.char.prof.primary === s.step.profession && G.char.prof.primarySkill >= req;
    const odds = I.qualityOdds(self ? G.char.prof.primarySkill : I.MAX_CRAFT_SKILL, req);
    const chance = Object.entries(odds).reduce((a, [q, p]) => a + (+q >= s.step.minQuality ? p : 0), 0);
    return { line: s.line.id, title: s.line.title, text: s.step.text, profession: s.step.profession, professionName: I.PROFESSIONS[s.step.profession]?.name || s.step.profession,
      minQuality: s.step.minQuality, self, fee: self ? 0 : CRAFT_ORDER.fee, chance };
  });
  G.craftOrder = lineId => {
    const o = G.craftOrders().find(x => x.line === lineId);
    if (!o) return { ok: false, reason: 'no order to place' };
    if (G.char.gold < o.fee) { say(`A master ${o.professionName} wants ${o.fee}g an attempt.`, 'warn'); return { ok: false, reason: 'gold' }; }
    G.char.gold -= o.fee;
    const quality = I.rollQuality(G.r, o.self ? G.char.prof.primarySkill : I.MAX_CRAFT_SKILL, I.recipeSkill(CRAFT_ORDER.level));
    const done = quality >= o.minQuality;
    say(`${o.self ? 'You work' : `The master ${o.professionName} works`} the piece: quality ${quality}${done ? ' - that will do.' : ` - not good enough (needs ${o.minQuality}).`}${o.fee ? ` (-${o.fee}g)` : ''}`, done ? 'loot' : 'warn');
    if (done) storyEvt({ type: 'craft_order', line: lineId, profession: o.profession, quality });
    return { ok: true, quality, done, fee: o.fee, self: o.self };
  };
  G.describeQuest = q => Q.describe(q);
  G.npcBoard = npcId => Q.npcBoard(G.char.quests, npcId, G.char.level, G.counts(), undefined, G.char.prof);
  G.talkTo = npcId => {
    const starter = Q.storyActive(G.char.quests, G.char.prof).some(s => s.line.id === 'main_a1_root_cellar' && s.state.step === 0 && s.step.npc === npcId);
    const res = storyEvt({ type: 'talk', id: npcId });
    if (starter && !Q.storyActive(G.char.quests, G.char.prof).some(s => s.line.id === 'main_a1_root_cellar' && s.state.step === 0)) G.claimStarterStall().catch(() => {});   // Under the Floorboards: the corner stall
    G.dialog = { npc: npcId, story: res };
    return G.dialog;
  };
  G.acceptQuest = qid => {
    const abandoned = G.char.quests.abandoned?.[qid];
    const r = Q.accept(G.char.quests, qid, undefined, G.char.prof);
    if (r.ok) {
      say(`Quest accepted: ${r.quest.title} - ${Q.describe(r.quest)}.`, 'quest');
      Net.acceptQuest(qid, r.quest.prereqs);
      if (abandoned) saveQuest(qid); else checkpoint();
    } else say(r.reason, 'warn');
    return r;
  };
  G.abandonQuest = id => { Q.abandon(G.char.quests, id); saveQuest(id); };
  G.turnInQuest = (qid, npcId) => {
    const r = Q.turnIn(G.char.quests, qid, npcId, G.counts());
    if (!r.ok) { say(r.reason, 'warn'); return r; }
    r.xp = W.questPay(W.worldQuestXp(r.quest, G.char.level));
    G.growth.share(L => W.questPay(W.worldQuestXp(r.quest, L)));
    for (const c of r.consume) Craft.takeFromBag(G.char.bag, c.id, c.qty);
    G.char.gold += r.gold;
    for (const [id, n] of r.goods || []) if (D.GOODS[id]) addToBag(D.makeGood(id, n)); else if (I.MATERIALS[id]) addToBag(I.makeMat(id, n));
    gainXp(r.xp);
    if (Net.isOnline()) { const o = { line: qid, tokens: [], goods: r.goods || [] }; (G.char.quests.owed ||= []).push(o); askServer(o); }      // paid until the server has paid it
    else Net.turnInQuest(qid);
    checkpoint();
    say(`Quest complete: ${r.quest.title}. +${r.gold}g${r.goods?.length ? ', ' + r.goods.map(([id, n]) => `${n} ${D.GOODS[id]?.name || I.MATERIALS[id]?.name || id}`).join(', ') : ''}${r.xp ? `, +${r.xp} XP` : ''}.`, 'loot');
    return r;
  };
  G.questLog = () => ({
    quests: Object.keys(G.char.quests.active).map(id => ({ quest: Q.quest(id), text: Q.describe(Q.quest(id)), ...Q.progress(G.char.quests, id, G.counts()), turnIn: W.NPC[Q.turnInNpc(Q.quest(id))]?.name })),
    story: [...Q.storyActive(G.char.quests, G.char.prof).map(s => ({ id: s.line.id, title: s.line.title, step: STEP_HINT[s.step.type === 'dungeon' && s.step.mode === 'overtime' ? 'overtime' : s.step.type] ? { ...s.step, text: `${s.step.text} ${STEP_HINT[s.step.type === 'dungeon' ? 'overtime' : s.step.type]}` } : s.step,
      count: s.state.count, n: Q.stepCount(s.step), stepNo: s.state.step + 1, steps: s.line.steps.length })),
      // the next chapter, when it waits for your level
      ...Q.storyWaiting(G.char.quests, G.char.race, G.char.level).map(w => ({ id: w.line.id, title: w.line.title, waiting: true, count: G.char.level, n: w.level, stepNo: 0, steps: w.line.steps.length,
        step: { id: 'level', type: 'level', text: `Reach level ${w.level} to go on with the story (the quests of the towns get you there).` } }))],
    items: [...G.char.quests.storyItems, ...(G.char.flags.legendaries || []).map(id => LEGENDARIES[id]?.name || id)],
  });

  // ---------- professions ----------
  G.prof = () => G.char.prof;
  G.choosePrimary = prof => {
    const r = Craft.choosePrimary(G.char.prof, prof);
    if (r.ok) { say(r.lostSkill ? `You are now a ${I.PROFESSIONS[prof].name}. Your old craft's ${r.lostSkill} skill is gone.` : `You are now a ${I.PROFESSIONS[prof].name}.`, 'quest'); Net.learnProfession(prof); }
    return r;
  };
  G.learnSecondary = prof => { const r = Craft.learnSecondary(G.char.prof, prof); if (r.ok) { say(`Learned ${I.PROFESSIONS[prof].name}.`, 'quest'); Net.learnProfession(prof); } return r; };
  G.craft = (recipeId, forClass = G.char.cls) => {      // forClass: whom a piece of gear is made for
    const rec = I.RECIPE[recipeId];
    if (rec?.trade && G.time < (G.tradeReady || 0)) { const r = { ok: false, reason: `still filling the last order (${Math.ceil(G.tradeReady - G.time)} s)` }; say(`Still filling the last order (${Math.ceil(G.tradeReady - G.time)} s).`, 'warn'); G.craftResult = r; return r; }
    if (I.isCooking(rec)) return cook(rec);
    const fresh = rec && Net.isOnline() && I.hasMats(rec, G.counts()) ? freshMats(rec) : [];
    if (fresh.length) return (G.craftResult = putAway(fresh));
    const want = new Set((I.RECIPE[recipeId]?.mats || []).map(m => m.id));
    const netMats = G.char.bag.slots.filter(s => s && s.netId && want.has(s.id)).map(s => ({ netId: s.netId }));   // server ids of the stacks this uses
    const r = Craft.craftFromBag(G.char.prof, recipeId, G.char.bag, G.r, forClass);
    if (!r.ok) { say(r.reason, 'warn'); G.craftResult = r; return r; }
    r.item.uid = 'c' + (G.built++);
    if (!addToBag(r.item)) dropAt([r.item], G.hero.x, G.hero.z);
    G.craftResult = r;
    say(`Crafted ${r.item.name}: quality ${r.quality}${r.masterwork ? ' - MASTERWORK' : ''}${r.skillUp ? ` (skill ${G.char.prof.primarySkill})` : ''}.`, r.masterwork ? 'loot' : 'gold');
    storyEvt({ type: 'craft', id: r.recipe.id });
    r.xp = workXp('craft', r.recipe.level);
    if (r.recipe.trade) { G.tradeReady = G.time + I.TRADE.secs; say(`Trade order filled: any vendor pays ${G.vendorPrice(r.item)}g for it (${I.tradeProfit(r.recipe)}g over what went in).`, 'gold'); }
    // the server crafts too (from its copy of your materials) and its roll and skill win
    if (Net.hasServerCharacter()) r.server = Net.craftItem(recipeId, forClass, netMats).then(res => {
      if (!res.ok && Net.isOnline()) {      // not made: the materials are back
        return G.syncServer({ flush: false }).then(() => { if (!G.char.bag.slots.some(s => s?.netId && s.name === r.item.name)) say(`${r.item.name} was not made: ${String(res.error || res.skipped || 'no answer from the server').replace(/^\d{3}\s*/, '')}. Your materials are back.`, 'warn'); return res; });
      }
      if (!res.ok || !res.item) return res;
      const k = G.char.bag.slots.findIndex(s => s && s.uid === r.item.uid);
      if (k >= 0) G.char.bag.slots[k] = res.item;
      if (res.data.skill != null && G.char.prof.primary === r.recipe.profession) G.char.prof.primarySkill = res.data.skill;
      if (G.craftResult === r) G.craftResult = { ...r, item: res.item, quality: res.data.quality, masterwork: res.data.quality >= 100, fromServer: true };
      return res;
    });
    return r;
  };
  // ---------- cooking: a dish has no quality to roll and stacks, so nothing is swapped for the server's item as above.
  // The dish goes into your bag at once; online the server's answer decides whether it was cooked (the line, the XP
  // and the skill wait for it) and the bag is then the server's. Two pots at once settle together, after the last.
  // Herbs you have only just picked are not the server's yet: the pot waits for their claim, POT_SECS at most.
  // stove: the pots since it was last cold, { rec, item, n, state: 'waiting' | 'sent' | 'ok' | 'no', ... }.
  const POT_SECS = 45, sleep = ms => new Promise(res => { setTimeout(res, ms); });
  const onStove = p => p.state === 'waiting' || p.state === 'sent';
  let stove = [], supplyBusy = Promise.resolve();
  const holding = id => G.char.bag.slots.reduce((n, s) => n + (s?.id === id ? s.qty || 1 : 0), 0);
  // bag slots a pot's ingredients have left here but not yet on the server: nothing new may count on those
  const heldRoom = () => (Net.isOnline() ? stove.reduce((n, p) => n + (onStove(p) ? p.freed : 0), 0) : 0);
  const roomLeft = () => Bag.freeSlots(G.char.bag) - heldRoom();
  // which unclaimed loot a recipe would use: the bag's count less what is still to be claimed is what the server has
  function freshMats(rec) {
    const need = [];
    for (const m of rec.mats) {
      const queue = unclaimed().filter(i => i.id === m.id);
      let short = m.qty - holding(m.id) + queue.reduce((s, i) => s + (i.qty || 1), 0);
      for (const i of queue) { if (short <= 0) break; need.push(i); short -= i.qty || 1; }
    }
    return need;
  }
  function cook(rec) {
    const bag = G.char.bag, online = Net.isOnline(), skill0 = I.craftSkill(G.char.prof, 'cooking'), free0 = Bag.freeSlots(bag);
    if (I.hasMats(rec, G.counts())) {      // room for it once the ingredients are gone: asked before they are
      const after = Bag.cloneBag(bag);
      for (const m of rec.mats) Craft.takeFromBag(after, m.id, m.qty);
      if (!Bag.addItem(after, rec.trade ? I.makeMat(rec.output.id, rec.yields || 1) : I.makeDish(rec.output.id, rec.yields || 1))) { const r = { ok: false, reason: 'bag full' }; say('Bag is full.', 'warn'); G.craftResult = r; return r; }
    }
    const before = holding(rec.output.id), tradeBefore = G.tradeReady, need = freshMats(rec);
    const r = Craft.craftFromBag(G.char.prof, rec.id, bag, G.r, G.char.cls);
    if (!r.ok) { say(r.reason[0].toUpperCase() + r.reason.slice(1) + '.', 'warn'); G.craftResult = r; return r; }
    r.item.uid = 'c' + (G.built++);
    addToBag(r.item);
    G.craftResult = r;
    if (rec.trade) G.tradeReady = G.time + I.TRADE.secs;
    const waits = online && need.length > 0, plate = simmer => G.hero && G.fx.push({ type: 'cook', x: G.hero.x, z: G.hero.z, item: r.item, simmer, t: G.time });
    plate(waits);                                                // simmer: the pan only, the dish comes when it is cooked
    const served = () => {
      if (waits) plate(false);
      say(`Cooked ${r.item.name}.${r.skillUp ? ` (cooking ${G.char.prof.secondary.cooking})` : ''}`, 'gold');
      storyEvt({ type: 'craft', id: rec.id });
      r.xp = workXp(rec.trade ? 'craft' : 'cook', rec.level);      // a boxed-lunch order pays what any trade order does
      if (rec.trade) say(`Trade order filled: any vendor pays ${G.vendorPrice(r.item)}g for it (${I.tradeProfit(rec)}g over what went in).`, 'gold');
    };
    if (online) { G.char.prof.secondary.cooking = skill0; r.skillUp = false; } else served();
    if (Net.hasServerCharacter()) {
      if (!stove.some(onStove)) stove = [];
      const pot = { rec, item: { ...r.item }, n: rec.yields || 1, state: 'waiting', freed: Math.max(0, Bag.freeSlots(bag) - free0), done: new Set(stove.filter(p => !onStove(p))) };
      // what the server had of the dish: the bag's count less the pots it has not answered yet
      pot.had = before - stove.filter(p => onStove(p) && p.item.id === pot.item.id).reduce((s, p) => s + p.n, 0);
      stove.push(pot);
      r.server = settlePot(rec, r, pot, { who: G.char, skill0, need, tradeBefore, served });
    }
    return r;
  }
  // Until the server has the herbs a pot needs, or POT_SECS are up. True when it has them (or will never have them:
  // then its own refusal says so).
  async function awaitHerbs(rec, need, who, pot) {
    const queued = () => G.netPending.items.filter(i => need.includes(i)), end = Date.now() + POT_SECS * 1000;
    const busy = () => queued().length || claiming?.items.some(i => need.includes(i));
    if (!busy()) return true;
    for (const i of need) wanted.add(i);
    try {
      let told = false;
      while (G.char === who && busy()) {
        if (Date.now() >= end) return false;
        const wait = nextClaim(1);
        if (claiming) { await sleep(50); continue; }
        if (wait <= 0) { await flushClaim({ sync: false }); continue; }
        if (!told && wait > 1000 && Net.isOnline()) { told = true; say(`${rec.name} is simmering: herbs fresh from the field take a few seconds.`); }
        await sleep(Math.min(wait, 3000));
        if (G.char === who && G.hero) G.fx.push({ type: 'cook', x: G.hero.x, z: G.hero.z, item: pot.item, simmer: true, t: G.time });      // the pan stays on
      }
      return true;
    } finally { for (const i of need) wanted.delete(i); }
  }
  async function settlePot(rec, r, pot, { who, skill0, need, tradeBefore, served }) {
    const online = Net.isOnline();
    let res;
    await supplyBusy;                                            // salt you just bought, herbs you just picked: the server's first
    if (await awaitHerbs(rec, need, who, pot)) {
      if (G.char !== who) { pot.state = 'no'; return { ok: false, skipped: 'another character' }; }
      if (!online) Net.trustClient({ skills: { cooking: skill0 } });
      pot.state = 'sent';
      res = await Net.craftItem(rec.id, who.cls);
    } else res = { ok: false, status: 409, error: 'your herbs are still being put away, try again in a moment' };
    pot.state = res.ok ? 'ok' : 'no';
    if (G.char !== who) return res;
    if (res.ok && res.item) {
      // the row it went to: the stack that has its id already, or the one it just started here
      const s = G.char.bag.slots;
      if (!s.some(x => x?.netId === res.item.netId)) { const mine = s.find(x => x && !x.netId && x.id === res.item.id && !x.lootedBy); if (mine) mine.netId = res.item.netId; }
      if (online) { if (res.data.skill != null) who.prof.secondary.cooking = res.data.skill; r.skillUp = !!res.data.skill_up; served(); }
      else Net.trustClient({ skills: { cooking: who.prof.secondary.cooking || 0 } });      // the offline world rolled its own: the client's stands
      if (G.craftResult === r) G.craftResult = { ...r, fromServer: true };
    }
    const settled = res.ok && stove.some(onStove) ? null : await G.syncServer({ flush: false });
    if (online && !res.ok && G.char === who) {
      // no answer: it may have been cooked all the same, and then the bag we were just sent has one more of them than
      // the other pots since account for
      const others = stove.filter(p => p !== pot && p.item.id === pot.item.id && !pot.done.has(p) && p.state !== 'no').reduce((s, p) => s + p.n, 0);
      if (retryable(res) && res.status !== 429 && settled?.replaced && holding(rec.output.id) - others > pot.had) { pot.state = 'ok'; served(); }
      else {
        G.tradeReady = tradeBefore;
        say(`${rec.name} did not get cooked: ${String(res.error || 'no answer from the server').replace(/^\d{3}\s*/, '')}.`, 'warn');
        if (G.craftResult === r) G.craftResult = { ok: false, reason: res.error || 'no answer' };
      }
    }
    return res;
  }
  G.salvage = bagIdx => {
    const it = G.char.bag.slots[bagIdx];
    // What the Shrink leaves behind (grey lint, off every Shrunken thing) is where the story's receipt scraps
    // are: while a step wants them, a salvager of any skill can pick a piece of lint apart for one or two.
    if (it?.type === 'good' && it.id === 'grey_lint' && Craft.knows(G.char.prof, 'salvaging') && Q.storyFindFor(G.char.quests, 'salvaging')?.item === 'mat_receipt_scraps') {
      Bag.takeFrom(G.char.bag, bagIdx, 1);
      say('You pick the grey lint apart.', 'loot');
      storyFind('salvaging');
      return { ok: true, mats: [], from: it, story: true };
    }
    if (it && isFresh(it)) return putAway([it]);
    const r = Craft.salvageSlot(G.char.prof, G.char.bag, bagIdx, G.r);
    if (!r.ok) { say(r.reason, 'warn'); return r; }
    for (const m of r.mats) addToBag(m);
    Promise.resolve(Net.salvageItem(it)).then(() => { if (Net.isOnline()) G.syncServer({ flush: false }); });      // its parts are the server's roll
    say(`Salvaged ${r.from.name}: ${r.mats.map(m => `${m.qty} ${m.name}`).join(', ')}.`, 'loot');
    storyFind('salvaging');
    return r;
  };
  G.buySupply = (matId, qty = 1) => {
    const m = I.MATERIALS[matId];
    if (!m || m.source !== 'vendor') return { ok: false, reason: 'not sold here' };
    const cost = m.fair * qty;
    if (G.char.gold < cost) { say('Not enough gold.', 'warn'); return { ok: false, reason: 'gold' }; }
    const after = Bag.cloneBag(G.char.bag);
    if (!Bag.addItem(after, I.makeMat(matId, qty)) || Bag.freeSlots(after) < heldRoom()) { say('Bag is full.', 'warn'); return { ok: false, reason: 'bag full' }; }      // asked first: a part of them would have gone in for nothing
    addToBag(I.makeMat(matId, qty));
    G.char.gold -= cost;
    say(`Bought ${qty} ${m.name} for ${cost}g.`, 'gold');
    // online the server sells it too (buy_supplies), so the stack has a server id when you craft with it
    const server = Net.hasServerCharacter() ? Net.buySupplies(matId, qty).then(res => (res.ok || Net.isOnline() ? G.syncServer({ flush: false }).then(() => res) : res)) : null;      // online refused or unanswered too: the bag and the purse are the server's
    if (server) supplyBusy = server.catch(() => {});
    return { ok: true, server };
  };
  G.nodeReady = n => (G.nodeCd[G.zoneId + n.id] || 0) <= G.time;
  G.forest = () => (G.mode === 'field' && G.zone ? forestOf(G.zone, standingIn(G.zone)) : null);
  G.gather = nodeId => {
    const n = G.zone?.nodes.find(x => x.id === nodeId) || G.forest()?.byId(nodeId);
    if (!n || !G.nodeReady(n)) return { ok: false, reason: 'nothing to gather' };
    if (n.kind === 'mushroom') return G.pickMushroom(n);
    if (n.kind === 'tree') return chop.start(n);       // a few swings first (js/wild.js)
    return gatherNode(n);
  };
  const chop = createChop(G, { say, stunned: () => C.isHardCC(G.world, G.hero), finish: n => gatherNode(n) });
  G.stopChop = chop.stop;
  function gatherNode(n) {
    const r = Craft.gatherWith(G.char.prof, n.prof, n.tier, G.r, { mat: n.mat, bonusChance: G.char.race === 'tuskling' && (n.prof === 'herbalism' || n.kind === 'crop') ? 0.03 : 0 });
    if (!r.ok) { say(beyondYou(n, G.char.prof) || r.reason, 'warn'); return r; }
    G.nodeCd[G.zoneId + n.id] = G.time + 60;
    if (n.plain) G.forest().down.add(n);
    const kept = [], got = r.mats.map(m => `${m.qty} ${m.name}`).join(', ');
    for (const m of r.mats) {
      m.lootedBy = G.char.name; const all = m.qty, fits = addToBag(m), n = fits ? all : all - m.qty;      // (addItem leaves in m what did not fit)
      if (n) { kept.push(fits ? m : { ...m, qty: n }); storyEvt({ type: 'gather', id: m.id, qty: n }); }
      if (!fits) { dropAt([m], G.hero.x, G.hero.z); say(`Your bag is full: ${m.name} is on the ground.`, 'warn'); }      // claimed when it is picked up
    }
    queueClaim(kept);
    workXp('gather', W.TIER_LEVEL(n.tier));
    storyFind(n.prof);
    say(`${didWhat(n)} ${got}${r.skillUp ? ` (${n.prof} ${G.char.prof.secondary[n.prof]})` : ''}.`, 'loot');
    return r;
  }
  // ---------- fishing (items.js "Fishing and Cooking"): cast by any water, wait, and reel in while the bite lasts
  const waters = new WeakMap();      // a zone or the town -> its water as one field (js/water.js fishingWater)
  const waterHere = () => {
    const at = G.mode === 'town' ? CITY : G.mode === 'field' ? G.zone : null;
    if (!at) return null;
    if (!waters.has(at)) waters.set(at, fishingWater(at === CITY ? { basins: CITY.water } : { water: at.water, ponds: at.ponds, bays: at.bays, basins: at.cityLayout?.water }));
    return waters.get(at);
  };
  const waterTier = () => (G.mode === 'field' ? I.tierOf((G.zone.levels[0] + G.zone.levels[1]) / 2) : 1);     // the middle of the zone's levels: what most of its nodes are
  let shore = null;                  // the last answer and where you stood: this is asked several times a frame
  G.waterNear = () => {
    const h = G.hero, f = h && waterHere();
    if (!f || G.zone?.siege?.lava) return null;      // nothing bites in lava
    if (!shore || shore.f !== f || Math.hypot(h.x - shore.x, h.z - shore.z) > 0.25) {
      const s = castSpot(f, h.x, h.z, I.FISHING.reach);
      shore = { f, x: h.x, z: h.z, spot: s && { ...s, tier: waterTier() } };
    }
    return shore.spot && { ...shore.spot };
  };
  // why this water is beyond you, or null (the server holds the same two rules: skill, and one tier over your level)
  const beyond = tier => {
    if ((G.char.prof.secondary.fishing || 0) < I.gatherSkill(tier)) return `This water needs Fishing ${I.gatherSkill(tier)}`;
    return tier > I.tierOf(G.char.level) + 1 ? `This water needs level ${(tier - 2) * 5 + 1}` : null;
  };
  function fishEntry() {
    const f = G.fishing;
    if (f) return { id: 'fish', kind: 'fish', label: f.phase === 'bite' ? 'Reel in!' : 'Reel in', x: f.x, z: f.z };
    if (G.pvp?.active || G.hero.wet >= WADE) return null;
    const w = G.waterNear(), knows = Craft.knows(G.char.prof, 'fishing');
    if (!w || (!knows && w.d > 4)) return null;
    return { id: 'fish', kind: 'fish', label: !knows ? 'Water: learn Fishing to cast a line' : beyond(w.tier) || 'Cast a line (Fishing)', x: w.x, z: w.z };
  }
  const splash = (phase, f, item) => G.fx.push({ type: 'fish', phase, x: f.x, z: f.z, ...(item ? { item } : {}), t: G.time });
  let rod = null;                    // where you stood when you cast, and the damage you had taken by then
  G.castLine = () => {
    const h = G.hero, no = (reason, msg) => { say(msg, 'warn'); return { ok: false, reason }; };
    if (!h?.alive) return { ok: false, reason: 'dead' };
    if (G.fishing) return { ok: false, reason: 'your line is already out' };
    if (G.inCombat()) return no('combat', 'You cannot fish in the middle of a fight.');
    if (h.casting || C.isHardCC(G.world, h)) return no('busy', 'You can\'t do that right now.');
    if (G.input.dx || G.input.dz) return no('moving', 'Stand still to fish.');      // or the next step would pull the line in again
    if (h.wet >= WADE) return no('wet', 'You need dry feet to fish.');
    const w = G.waterNear();
    if (!w) return no('no water', 'There is no water within reach of a line.');
    if (!Craft.knows(G.char.prof, 'fishing')) return no('learn Fishing first', 'Learn Fishing first (the craft window teaches it).');
    const why = beyond(w.tier);
    if (why) return no(why, why + '.');
    if (roomLeft() < 1) return no('bag full', 'Bag is full.');
    G.leaveTrolley?.();                                  // nobody fishes from a moving trolley
    G.stopEating('fishing');
    G.moveTo = null; G.pending = null;
    const biteAt = G.time + I.FISHING.waitMin + G.r() * (I.FISHING.waitMax - I.FISHING.waitMin);
    G.fishing = { phase: 'wait', x: w.x, z: w.z, water: w.water, tier: w.tier, startedAt: G.time, biteAt, until: biteAt + I.FISHING.biteSecs };
    rod = { x: h.x, z: h.z, taken: h.stats.dmgTaken };
    h.face = Math.atan2(w.x - h.x, w.z - h.z);
    splash('cast', G.fishing);
    say('You cast your line.');
    return { ok: true };
  };
  // reason null: no word about it (you left the place). While the server is asked for the catch ('reel') only the line
  // goes: the fish is on its way whatever you do next.
  G.stopFishing = (reason = null) => {
    const f = G.fishing;
    if (!f) return false;
    G.fishing = null; rod = null;
    if (f.phase === 'reel') return true;
    splash('cancel', f);
    if (reason) say('You reel in an empty line.', 'warn');
    return true;
  };
  function stepFishing() {
    const f = G.fishing, h = G.hero;
    if (!f) return;
    if (!h.alive || G.pvp?.active || h.stats.dmgTaken > rod.taken || Math.hypot(h.x - rod.x, h.z - rod.z) > 0.3 || h.casting || G.riding?.() || C.isHardCC(G.world, h)) return G.stopFishing('stopped');
    if (f.phase === 'reel') { if (G.time >= f.until) G.stopFishing(null); return; }      // no answer yet: you may cast again, and it still counts when it comes
    if (f.phase === 'wait' && G.time >= f.biteAt) { f.phase = 'bite'; splash('bite', f); say('A bite! Reel it in!', 'quest'); }
    if (f.phase === 'bite' && G.time >= f.until) { G.fishing = null; rod = null; splash('miss', f); say('It got away.', 'warn'); }
  }
  G.reelIn = () => {
    const f = G.fishing;
    if (!f) return { ok: false, reason: 'your line is not out' };
    if (f.phase === 'reel') return { ok: false, reason: 'reeling in' };
    if (f.phase === 'wait' && G.time - f.startedAt < 0.4) return { ok: false, reason: 'just cast' };      // the second tap of a double tap
    if (f.phase === 'wait') { G.stopFishing('early'); return { ok: false, reason: 'too early' }; }
    if (roomLeft() < 1) { G.fishing = null; rod = null; splash('miss', f); say('Bag is full: you let it go.', 'warn'); return { ok: false, reason: 'bag full' }; }
    if (!Net.hasServerCharacter()) { G.fishing = null; rod = null; return ownCatch(f); }
    f.phase = 'reel'; f.until = G.time + 10;
    const out = { ok: true };
    out.server = serverCatch(f, out);
    return out;
  };
  // A fish in hand: the word, the XP (junk is work too) and the story.
  function landed(f, item, up) {
    splash('catch', f, { ...item, qty: 1 });
    say(`Caught ${/^[aeiou]/i.test(item.name) ? 'an' : 'a'} ${item.name}.${up ? ` (fishing ${G.char.prof.secondary.fishing})` : ''}`, 'loot');
    storyEvt({ type: 'gather', id: item.id, qty: 1 });
    workXp('fish', W.TIER_LEVEL(f.tier));
  }
  function ownCatch(f) {
    const r = Craft.catchWith(G.char.prof, f.tier, f.water, G.r);
    if (!r.ok) { splash('miss', f); say(r.reason[0].toUpperCase() + r.reason.slice(1) + '.', 'warn'); return r; }
    r.mat.lootedBy = G.char.name;
    if (!addToBag({ ...r.mat })) dropAt([r.mat], G.hero.x, G.hero.z);
    landed(f, r.mat, r.skillUp);
    return { ok: true, item: r.mat, cls: r.cls, skillUp: r.skillUp };
  }
  // The server rolls the catch and puts it in its own bag, maybe on top of a stack: ours follows. Its answer names the
  // whole stack, so the fish goes on the stack with that id, else into the slot the server gave it. A refusal means
  // there is no fish. No answer at all: it may have been landed, so ask for the bag instead of casting again.
  // Against the offline world the client is the truth (online.js): a refusal there is a stale copy, and we roll.
  async function serverCatch(f, out) {
    const who = G.char, prof = who.prof, online = Net.isOnline();
    const creel = () => new Map(I.FISH.map(id => [id, holding(id)]).filter(([, n]) => n)), before = creel();
    Net.trustClient({ netIds: who.bag.slots.filter(x => x?.netId).map(x => x.netId), skills: { fishing: prof.secondary.fishing || 0 } });
    const res = await Net.catchFish(f.tier, f.water);
    if (G.char !== who) return res;                       // another character by now: it is in the first one's bag
    if (G.fishing === f) { G.fishing = null; rod = null; }
    if (res.ok && res.item) {
      if (res.data.skill != null) prof.secondary.fishing = res.data.skill;
      const s = who.bag.slots, k = s.findIndex(x => x?.netId === res.item.netId);
      if (k >= 0 && (online || s[k].qty < Bag.STACK)) s[k].qty = online ? res.item.qty : s[k].qty + 1;
      else {
        // offline a stack of ours can be full where the world's was not: the fish starts a new one, without that row's id
        const at = k < 0 && Number.isInteger(res.slot) && res.slot < s.length && !s[res.slot] ? res.slot : s.indexOf(null), one = { ...res.item, qty: online ? res.item.qty : 1, ...(k >= 0 ? { netId: undefined } : {}) };
        if (at >= 0) s[at] = one; else if (!online) dropAt([one], G.hero.x, G.hero.z);       // filled up while you were reeling; online the bag is sent again below
      }
      out.item = { ...res.item, qty: 1 }; out.cls = res.data.cls; out.skillUp = !!res.data.skill_up;
      landed(f, out.item, out.skillUp);
      await G.syncServer({ flush: false });
      return res;
    }
    if (!online) { Object.assign(out, ownCatch(f)); return res; }
    const sync = await G.syncServer({ flush: false });
    if (G.char !== who) return res;
    const got = retryable(res) && res.status !== 429 && sync.replaced ? I.FISH.find(id => holding(id) > (before.get(id) || 0)) : null;
    if (got) { out.item = I.makeMat(got); landed(f, out.item, false); return res; }
    Object.assign(out, { ok: false, reason: res.error || 'no answer' });
    splash('miss', f);
    say(`It got away: ${String(res.error || 'no answer from the server').replace(/^\d{3}\s*/, '')}.`, 'warn');
    return res;
  }
  // ---- Mycology (items.js): anyone picks an Unidentified Mushroom; a mycologist identifies it for skill, and can
  // read one on anyone's shelf. Offline the kind is sealed on the item; online the server rolled it and keeps it.
  G.pickMushroom = n => {
    if (roomLeft() < 1) { say('Bag is full.', 'warn'); return { ok: false, reason: 'bag full' }; }
    const it = I.pickMushroom(n.tier, G.r);
    it.lootedBy = G.char.name;
    addToBag(it);
    G.nodeCd[G.zoneId + n.id] = G.time + 60;
    storyEvt({ type: 'gather', id: it.id, qty: 1 });
    workXp('pick', W.TIER_LEVEL(Math.min(n.tier, I.tierOf(G.char.level) + 1)));      // the tier the server gives you (pick_mushroom), or one from a far zone would be worth a whole level to a beginner
    const server = Net.hasServerCharacter() ? Net.pickMushroom(n.tier, it) : null;
    say(`Picked an Unidentified Mushroom.${Craft.knows(G.char.prof, 'mycology') ? '' : ' Only a mycologist can tell what it is.'}`, 'loot');
    return { ok: true, mats: [it], item: it, server };
  };
  const mycoReads = new Map();     // online: listing item id -> the server's read of it (inspect_mushroom)
  // What you can tell about an unidentified mushroom: { known, name?, fair?, req?, reason, pending? }.
  G.mycoEye = it => {
    if (!I.isUnidentified(it)) return null;
    if (!Craft.knows(G.char.prof, 'mycology')) return { known: false, reason: 'learn Mycology to tell mushrooms apart' };
    if (it.spore) return Craft.mycoEye(G.char.prof, it);
    if (!it.netId || !Net.hasServerCharacter()) return { known: false, reason: 'you cannot make this one out' };
    const key = it.netId + ':' + (G.char.prof.secondary.mycology || 0);
    if (!mycoReads.has(key)) {
      mycoReads.set(key, { known: false, pending: true, reason: 'looking closely...' });
      Net.inspectMushroom(it).then(r => {
        const d = r.data || {};
        mycoReads.set(key, !r.ok ? { known: false, reason: 'you cannot make this one out' }
          : d.known ? { known: true, id: d.def, name: d.name, fair: d.fair, req: d.req, cls: I.MATERIALS[d.def]?.myco }
          : { known: false, req: d.req, reason: `beyond your knowledge (needs Mycology ${d.req})` });
        G.mycoRevision = (G.mycoRevision || 0) + 1;
      });
    }
    return mycoReads.get(key);
  };
  G.identify = bagIdx => {
    const it = G.char.bag.slots[bagIdx];
    if (!I.isUnidentified(it)) { say('That is not an unidentified mushroom.', 'warn'); return { ok: false, reason: 'not a mushroom' }; }
    if (!Craft.knows(G.char.prof, 'mycology')) { say('Learn Mycology first.', 'warn'); return { ok: false, reason: 'learn Mycology first' }; }
    // no seal on it (online, or bought from a store in net.js's offline world): only the server knows what it
    // is, so ask it, then put its answer in the slot
    if (!it.spore && it.netId && Net.hasServerCharacter()) {
      return Net.identifyMushroom(it).then(r => {
        if (!r.ok) { say(String(r.error || 'You cannot make this one out.').replace(/^\d+\s*/, ''), 'warn'); return r; }
        const k = G.char.bag.slots.indexOf(it);
        if (k >= 0) G.char.bag.slots[k] = null;
        if (r.item) addToBag(r.item);
        if (r.data?.skill != null) G.char.prof.secondary.mycology = r.data.skill;
        const m = I.MATERIALS[r.item?.id] || {};
        workXp('identify', W.TIER_LEVEL(m.tier));
        say(`Identified: ${m.name || 'a mushroom'}${m.myco ? ` (${m.myco}, about ${m.fair}g)` : ''} (mycology ${G.char.prof.secondary.mycology}).`, m.myco === 'rare' ? 'gold' : 'loot');
        return { ok: true, mat: r.item, fromServer: true };
      });
    }
    const was = G.char.prof.secondary.mycology || 0;
    const r = Craft.identifySlot(G.char.prof, G.char.bag, bagIdx, G.r);
    if (!r.ok) { say(r.reason[0].toUpperCase() + r.reason.slice(1) + '.', 'warn'); return r; }
    addToBag(r.mat);
    if (Net.hasServerCharacter() && it.netId) Net.identifyMushroom(it);     // the offline world follows along
    const m = I.MATERIALS[r.mat.id];
    workXp('identify', W.TIER_LEVEL(m.tier));
    say(`Identified: ${m.name} (${m.myco}, about ${m.fair}g)${r.skillUp ? ` (mycology ${G.char.prof.secondary.mycology})` : ''}.`, m.myco === 'rare' ? 'gold' : 'loot');
    return { ...r, skillBefore: was };
  };
  G.skin = corpseId => {
    const c = G.corpses.find(x => x.id === corpseId);
    if (!c) return { ok: false, reason: 'nothing to skin' };
    const r = Craft.gatherWith(G.char.prof, 'skinning', c.tier, G.r);
    if (!r.ok) { say(r.reason, 'warn'); return r; }
    G.corpses.splice(G.corpses.indexOf(c), 1);
    for (const m of r.mats) { m.lootedBy = G.char.name; addToBag(m); storyEvt({ type: 'gather', id: m.id, qty: m.qty }); }
    queueClaim(r.mats);
    workXp('skin', W.TIER_LEVEL(c.tier));
    storyFind('skinning');
    say(`Skinned ${r.mats.map(m => `${m.qty} ${m.name}`).join(', ')}.`, 'loot');
    return r;
  };

  // Working in the open: every gather that starts ends stealth, whoever hides and whatever is gathered. A new kind of node
  // goes through G.gather and gets this for free; a new way to gather is one more name in the list. A refusal starts nothing.
  for (const work of ['gather', 'pickMushroom', 'skin', 'castLine']) {
    const start = G[work];
    G[work] = (...a) => { const r = start(...a); if (r?.ok) { G.hero.stealthed = false; G.pvp?.reveal(); } return r; };
  }
  // both hands taken: a line is out, a skill is being cast or the Two Rocks are being worked, so nobody slips into stealth
  G.handsFull = () => !!(G.fishing || G.channel || G.hero?.casting || G.hero?.chopping);
  G.hunted = () => !!G.hero && C.hunted(G.world, G.hero);      // a monster is after you: no hiding from it but by a vanish
  G.noHiding = () => (G.pvp?.canHide ? G.hunted() : !!C.noHiding(G.world, G.hero));      // PvP Stealth has the server's rules: before or in a fight, on a long cooldown

  // ---------- interact ----------
  G.interactables = () => {
    const out = [];
    if (G.mode === 'town') {
      for (const s of TOWN.spots) if (!s.pvpOnly || G.char.ruleset === 'pvp') out.push({ id: s.id, kind: s.kind, label: s.label, x: s.door[0], z: s.door[1] });
      if (G.overtimeOpen()) out.push({ id: 'overtime:dun_root_cellar', kind: 'overtime', dungeon: 'dun_root_cellar', label: 'The Root Cellar: Overtime (level 25)', x: townSpot('cellar').door[0] + 2.8, z: townSpot('cellar').door[1] });
      plotDoors(CITY, out);
      for (const n of townNpcs()) if (!(n.kind === 'story' && LATE_CAST.has(n.id) && !storyNeeds(n.id))) out.push({ id: 'npc:' + n.id, kind: n.kind, npc: n.id, label: n.name + questMark(n.id), x: n.x, z: n.z, model: n.kind === 'story' ? 'customer_adventurer' : 'customer_villager' });
    } else if (G.mode === 'field' && G.zone) {
      for (const e of G.zone.exits) out.push({ id: e.id, kind: 'exit', to: e.to, label: e.label, x: e.x, z: e.z });
      for (const d of G.zone.dungeons) out.push({ id: d.id, kind: 'dungeon', dungeon: d.dungeon, label: d.label, x: d.x, z: d.z });
      if (G.overtimeOpen()) for (const d of G.zone.dungeons) {      // the Overtime door stands beside the dungeon's own
        const l = Math.hypot(d.x, d.z) || 1;
        out.push({ id: 'overtime:' + d.dungeon, kind: 'overtime', dungeon: d.dungeon, label: `${W.DUNGEON[d.dungeon].name}: Overtime (level 25)`, x: d.x - d.z / l * 2.8, z: d.z + d.x / l * 2.8 });
      }
      if (G.zone.cityLayout) plotDoors(G.zone.cityLayout, out);
      if (G.home && G.zone.city?.id === G.home.city) out.push({ id: 'home', kind: 'home', label: `${Home.FLATS_NAME}: your studio flat (${G.store?.id === G.home.id ? 'your store downstairs, ' : ''}your room and bank chest upstairs)`, x: Home.FLATS_DOOR[0], z: Home.FLATS_DOOR[1], model: 'fix_door' });
      for (const n of G.zone.npcs) {
        const kind = n.kind;
        if (kind === 'story' && LATE_CAST.has(n.id) && !storyNeeds(n.id)) continue;
        out.push({ id: 'npc:' + n.id, kind, npc: n.id, label: n.name + (kind === 'giver' || kind === 'story' ? questMark(n.id) : ''), x: n.x, z: n.z, model: kind === 'store' ? 'fix_sign_price' : kind === 'vendor' ? 'staff_janitor' : kind === 'supplies' ? 'staff_stocker' : kind === 'story' ? 'customer_adventurer' : 'customer_villager' });
      }
      for (const n of G.zone.nodes) if ((n.prof !== 'lumberjacking' && n.prof !== 'farming' || !G.hero || Math.abs(n.x - G.hero.x) + Math.abs(n.z - G.hero.z) < 90) && G.nodeReady(n)) out.push(nodeEntry(n));      // (hundreds of trees and crops: the near ones)
      if (G.hero) for (const n of G.forest().near(G.hero.x, G.hero.z, 7)) if (G.nodeReady(n)) out.push(nodeEntry(n));      // and the ordinary trees beside you
      for (const c of G.corpses) out.push({ id: c.id, kind: 'skin', label: `Skin ${c.name} (${I.MATERIALS[c.skin]?.name || c.skin})`, x: c.x, z: c.z });
      // Grubb is a story NPC too (Other Rock): talk to it, or hand it Other Rock, while it walks its path
      const g = G.grubb();
      if (g && G.enc.phase === 1 && storyNeeds('npc_grubb'))
        out.push({ id: 'npc:npc_grubb', kind: 'story', npc: 'npc_grubb', label: 'Grubb' + questMark('npc_grubb'), x: g.x, z: g.z, live: true });
    } else if (G.mode === 'dungeon') {
      out.push({ id: 'portal', kind: 'portal', label: 'Leave the dungeon', x: G.portal.x, z: G.portal.z });
      if (G.dungeonCleared) out.push({ id: 'exit', kind: 'dexit', label: 'Way out (cleared)', x: G.inst.exit[0], z: G.inst.exit[1] });
      G.dq.interactables(out);
      for (const c of G.chests) if (!c.opened) out.push({ id: 'chest:' + c.id, kind: 'chest', label: c.kind === 'chest' ? 'Treasure chest' : 'Loot crate', x: c.x, z: c.z, chest: c.id });
      G.share.things(out);
    } else if (G.mode === 'shop' || G.mode === 'visit') {
      const shop = G.mode === 'shop' ? G.shop : G.visit.shop;
      const [x, z] = shopToWorld(shop.door + 0.5, shop.d + 0.8);
      out.push({ id: 'exit', kind: 'exit-shop', label: 'Back outside', x, z });
      if (G.mode === 'shop' && G.home && G.store?.id === G.home.id) { const [sx, sz] = shopToWorld(STUDIO_STAIRS[0] + 0.5, STUDIO_STAIRS[1] + 0.5); out.push({ id: 'stairs-up', kind: 'stairs-up', label: 'Up the stairs to your room (the bank chest)', x: sx, z: sz }); }
      const back = G.mode === 'shop' && Yard.backDoor(G.shop);
      if (back) { const [bx, bz] = shopToWorld(back.x + (back.wall === 'w' ? 0.2 : 0.5), back.z + (back.wall === 'w' ? 0.5 : 0.2)); out.push({ id: 'yard-door', kind: 'yard-door', label: 'Out the back to your yard', x: bx, z: bz }); }
      else if (G.mode === 'shop') out.push({ id: 'yard-door', kind: 'yard-door', label: 'Round the side to your yard (the back wall is full)', x: x + 1.2, z });
    } else if (G.mode === 'yard' && G.yard) {
      const [bx, bz] = G.yard.door;
      out.push({ id: 'house-door', kind: 'house-door', label: G.yard.from === 'loft' ? 'Up the back steps to your room' : 'Back into the shop', x: bx, z: bz });
      for (const add of G.yard.things) add(out);
    } else if (G.mode === 'loft' && G.loft) {
      const at = c => shopToWorld(c[0] + 0.5, c[1] + 0.5);
      const [sx, sz] = shopToWorld(G.loft.door + 0.5, G.loft.d - 0.5), [cx, cz] = at(Home.LOFT.chest), [bx, bz] = at(Home.LOFT.bed);
      out.push({ id: 'stairs-down', kind: 'stairs-down', label: G.store?.id === G.home?.id ? 'Down to your shop' : 'Down the stairs and out', x: sx, z: sz });
      out.push({ id: 'homebank', kind: 'homebank', label: `Your bank chest (${Home.bankUsed(G.char.bank)} of ${Home.HOME.bankSlots} slots used)`, x: cx, z: cz });
      out.push({ id: 'bed', kind: 'bed', label: 'Your bed (rest)', x: bx + 0.5, z: bz + 0.5 });
      if (G.store?.id !== G.home?.id || G.shop?.packed) { const [yx, yz] = shopToWorld(Yard.loftDoor().at, 0.2); out.push({ id: 'yard-door', kind: 'yard-door', label: 'Down the back steps to your yard', x: yx, z: yz }); }
    } else if (G.mode === 'duel' && G.duel?.over) out.push({ id: 'leave', kind: 'leave', label: 'Leave the arena', x: G.hero.x, z: G.hero.z });
    if (G.mode === 'field' || G.mode === 'town') for (const b of G.bodiesShown()) {
      const mine = G.bodies().includes(b), n = b.items.length;
      out.push({ id: 'body:' + b.id, kind: 'body', body: b.id, x: b.x, z: b.z,
        label: mine ? `Recover your body (${n} stack${n > 1 ? 's' : ''}, ${Corpse.clock(b)} left)` : `Loot ${b.ownerName}'s body (${n} stack${n > 1 ? 's' : ''})` });
    }
    if ((G.mode === 'field' || G.mode === 'town') && G.hero) { const w = fishEntry(); if (w) out.push(w); }
    for (const p of G.nearMarket()) out.push(p);
    if (G.mode === 'yard') G.farmThings(out);
    G.herd.interactables(out);
    return out;
  };
  // A field has hundreds of nodes and this list is asked for several times a frame: each keeps its entry until what it says changes.
  const nodeEntries = new WeakMap();
  function nodeEntry(n) {
    const knows = G.char.prof.known.includes(n.prof); let e = nodeEntries.get(n);
    if (!e || e.knows !== knows) nodeEntries.set(n, e = { knows, it: { id: n.id, kind: 'node', node: n.id, of: n.kind, label: nodeLabel(n, G.char.prof), x: n.x, z: n.z, ...(n.plain ? { plain: true } : {}) } });
    return e.it;
  }
  G.nearMarket = (radius = 32) => (G.market || []).filter(p => (p.x-G.hero.x)**2 + (p.z-G.hero.z)**2 <= radius*radius);
  // The Act 2-5 cast only stands in the world while the story wants them (Nox on Rock is the ending, not a greeter).
  const LATE_CAST = new Set(['npc_prosper_vane', 'npc_clerk_osric', 'npc_nox']);
  const storyNeeds = npcId => Q.storyActive(G.char.quests, G.char.prof).some(s => s.step.npc === npcId || s.step.to === npcId) || G.storyOffers(npcId).length > 0;
  G.storyNeeds = storyNeeds; G.LATE_CAST = LATE_CAST;
  function questMark(npcId) {
    const b = G.npcBoard(npcId);
    const story = storyNeeds(npcId);
    return b.active.some(a => a.ready) ? ' [?]' : story || b.offers.length ? ' [!]' : '';
  }
  G.interact = id => {
    const it = G.interactables().find(o => o.id === id);
    if (!it || (G.pvp?.active && it.kind !== 'exit')) return false;
    switch (it.kind) {
      case 'store': G.enter('shop'); break;
      case 'gate': G.cross('middling_wood'); break;
      case 'cellar': G.enter('dungeon', { dungeon: 'dun_root_cellar' }); break;
      case 'worker': {
        if (!nearby(it)) return false;
        if (it.service) return G.interact(it.service);
        if (it.inside) { say(`${it.name}, ${it.role}: Click a shelf and we'll meet you at the counter.`); break; }
        const keeper = G.market.find(p=>p.kind === 'merchant' &&
          ((it.building && p.building === it.building) || (it.landmark != null && p.landmark === it.landmark)));
        if (keeper) say(`${it.name}, ${it.role}: ${keeper.name} runs the ${keeper.role.toLowerCase()} counter here.`);
        else say(`${it.name}, ${it.role}: Gold marks on your compass lead to traders. Ask any trader for directions.`);
        break;
      }
      case 'vendor': case 'merchant': {
        const counter = it.kind === 'vendor' ? plazaVendor(G.zone) : it;
        if (!nearby(counter) || !G.hero.alive) return false;
        const levels = counter.levels || G.zone?.levels || W.ZONE.middling_wood.levels;
        const offers = stock(counter.trade,levels);
        if (offers[0]?.item.type === 'gear') {
          offers.sort((a,b)=>Number(D.canEquip(G.char.cls,b.item))-Number(D.canEquip(G.char.cls,a.item)));
        }
        G.vendor = { ...counter, levels, stock:offers };
        G.ui = 'vendor';
        break;
      }
      case 'guild': G.ui = 'party'; break;
      case 'smithy': case 'supplies': G.ui = 'craft'; break;
      case 'giver': case 'story': G.talkTo(it.npc); G.ui = 'npc'; break;
      case 'duel': G.enter('duel'); break;
      case 'house': G.enter('visit', { ownerId: it.ownerId }); break;
      case 'plot': G.propertyAt = it.plot; G.ui = 'property'; break;
      case 'lettings': case 'auction': G.ui = 'properties'; break;
      case 'body': G.recoverBody(it.body); break;
      case 'bank': if (G.lostFound().length) { G.collectLostFound(); break; } say('The Counting House: your gold is already counted, twice. (Buy a building to put it to work: the Property page lists what you own.)'); G.ui = 'properties'; break;
      case 'inn': G.hero.hp = G.hero.maxHp; say('The Wandering Aisle: a bowl of stew and a sit by the fire. You feel rested.', 'loot'); break;
      case 'fountain': say('You toss a copper into the Brindle Fountain. It sinks next to a great many receipts.'); break;
      case 'exit': G.travel(it.to, { walk: true }); break;
      case 'dungeon': G.enter('dungeon', { dungeon: it.dungeon }); break;
      case 'overtime': G.enter('dungeon', { dungeon: it.dungeon, overtime: true }); break;
      case 'node': G.gather(it.node); break;
      case 'skin': G.skin(it.id); break;
      case 'stock': return G.herd.use(it);
      case 'fish': if (G.fishing) G.reelIn(); else if (Craft.knows(G.char.prof, 'fishing')) G.castLine(); else G.ui = 'craft'; break;
      case 'farmplot': G.farmAct(it.plot, it.slot); break;
      case 'portal': case 'dexit': leaveDungeon(); break;    // (js/dungeon-share.js: a group's run goes on without you)
      case 'chest': G.openChest(it.chest); break;
      case 'dq': return G.dq.use(it);
      case 'helpup': case 'release': return G.share.use(it);
      case 'exit-shop': {
        if (G.visit?.entry) {
          const {mode,zone,x,z} = G.visit.entry;
          G.enter(mode,{from:'visit',zone,at:[x,z]}); break;
        }
        if (G.mode === 'visit') { G.enter('town', { from: 'visit', at: G.visit.door }); break; }
        const rt = G.returnTo;
        if (rt?.mode === 'field') G.enter('field', { zone: rt.zone, at: rt.at });
        else G.enter('town', { from: 'shop' });
        break;
      }
      case 'leave': G.enter('town', { from: 'duel' }); break;
      case 'home': G.enter(G.store && G.store.id === G.home?.id && !G.shop?.packed ? 'shop' : 'loft'); break;
      case 'stairs-up': G.enter('loft'); break;
      case 'yard-door': G.enter('yard'); break;
      case 'house-door': G.enter(G.yard?.from === 'loft' ? 'loft' : 'shop'); break;
      case 'stairs-down': {
        if (G.store && G.store.id === G.home?.id && !G.shop?.packed) { G.enter('shop'); break; }
        const rt = G.returnTo;
        if (rt?.mode === 'field') G.enter('field', { zone: rt.zone, at: rt.at }); else G.enter('field', { zone: Home.homeZoneOf(G.char.race), at: City.plotById(G.home.id)?.exit });
        break;
      }
      case 'homebank': G.ui = 'bank'; say(`Your bank chest: ${Home.HOME.bankSlots} slots that keep what you put in them. Drag items between it and your bag, or click: an item in the chest comes out, Ctrl+click a bag item puts it in.`); break;
      case 'bed': G.hero.hp = G.hero.maxHp; say('You lie down for a bit. The bed is lumpy, but it is yours. You feel rested.', 'loot'); break;
    }
    return true;
  };
  G.leaveDungeon = leaveDungeon;
  function leaveDungeon(died = false) {
    if (G.share.goBack(died)) return;              // you came by the card: back to where you stood
    const did = G.inst?.id;
    const z = DUNGEON_ZONE[did];
    if (did === 'dun_root_cellar' || !z) G.enter('town', { from: 'dungeon' });
    else { const zone = Z.buildZone(z); const d = zone.dungeons.find(x => x.dungeon === did); G.enter('field', { zone: z, at: d ? [d.x + 2, d.z + 2] : undefined }); }
  }
  // Where you stand when you come out of a neighbour's store: outside its building's door.
  function houseDoor(ownerId) { const n = G.neighbors.find(n => n.ownerId === ownerId); const p = n?.plotId && City.plotById(n.plotId); return p ? [...p.exit] : null; }
  // Every building door near the hero (the store you occupy is its own door: 'store').
  function plotDoors(city, out, r = 36) {
    const h = G.hero; if (!h) return;
    for (const p of city.plots) {
      const dx = p.door[0] - h.x, dz = p.door[1] - h.z;
      if (dx * dx + dz * dz > r * r && G.store?.id !== p.id) continue;      // your own door is always listed (walk-to-store)
      if (G.store?.id === p.id) { out.push({ id: 'store', kind: 'store', plot: p.id, label: `Your store: ${p.name}`, x: p.door[0], z: p.door[1] }); continue; }
      out.push({ id: 'plot:' + p.id, kind: 'plot', plot: p.id, label: G.plotLabel(p), x: p.door[0], z: p.door[1] });
    }
  }
  // ---------- property (js/property.js; the server's RPCs through online.js) ----------
  // G.props: buildings seen (id -> the contract's prop). G.store: the one your store is in (null: homeless).
  G.props = new Map(); G.store = null; G.owned = []; G.home = null;     // G.home: your studio flat's prop (js/home.js)
  G.publicCounter = id => {
    if (!['field','town'].includes(G.mode) || G.store?.id === id) return null;
    const prop = G.prop(id);
    if (!prop || prop.mode !== 'city' || prop.occupant) return null;
    return G.market.find(p=>p.building===id && p.trade);
  };
  G.browseBuilding = id => {
    const p = G.publicCounter(id), plot = City.plotById(id);
    if (!p || !plot || !G.hero.alive || G.pvp?.active) return false;
    if (Math.hypot(plot.door[0]-G.hero.x,plot.door[1]-G.hero.z) > 3 || Math.hypot(p.x-G.hero.x,p.z-G.hero.z) > 4.9) {
      say('Move closer to the shop door.', 'warn'); return false;
    }
    const counter = {...p,levels:G.zone?.levels || W.ZONE.middling_wood.levels};
    const worker = G.market.find(o=>o.building===id && o.job);
    const entry = {mode:G.mode,zone:G.zoneId,x:G.hero.x,z:G.hero.z};
    G.enter('visit',{counter,worker,plot,entry});
    return true;
  };
  G.prop = id => G.props.get(id) || (() => { const p = City.plotById(id); return p ? Prop.propJson(p, Prop.cityRow(p), Net.propertyMe()) : null; })();
  G.plotLabel = p => {
    const pr = G.props.get(p.id);
    const who = pr?.occupant === 'npc' ? pr.npc_name : pr?.occupant_name;
    const tag = !pr || pr.mode === 'city' ? (pr?.occupant ? `let to ${who}` : 'for sale or to let') : pr.for_rent ? `to let ${pr.rent}g a day` : pr.for_sale ? `for sale ${pr.sale_price}g` : who ? `${who}'s store` : `${pr.owner_name}'s`;
    return `${p.name} (${City.TIERS[p.tier].label.toLowerCase()}, ${tag})`;
  };
  const mineOf = pr => pr && { ...pr, mine: pr.owner_id && pr.owner_id === Net.propertyMe() ? 'owner' : pr.occupant_id && pr.occupant_id === Net.propertyMe() ? 'tenant' : null };
  G.loadProps = async city => {
    const list = await Net.listProperties(city);
    if (!list) return G.props;
    for (const k of [...G.props.keys()]) if (G.props.get(k).city === city) G.props.delete(k);
    for (const pr of list) G.props.set(pr.id, pr);
    return G.props;
  };
  G.refreshProperty = async () => {
    const m = await Net.myProperties();
    G.owned = m.owned || [];
    // the server closed your store while you were away (load_character.closed_store): say what happened, once
    if (m.starter) G.char.flags.starterStall = true;     // load_character.starter_stall: Auntie Brindle has already given one
    const cl = m.closed;
    if (cl && G.char.flags.closedSeen !== JSON.stringify(cl)) {
      G.char.flags.closedSeen = JSON.stringify(cl);
      const where = cl.name || City.plotById(cl.property_id || cl.id || cl.property?.id)?.name || 'your building';
      const why = { evicted: 'you were evicted (three days of rent unpaid)', repossessed: 'the city took the building back (three days of tax unpaid)', notice: 'your landlord\'s notice ran out', sold: 'the building was sold', left: 'you gave the building up or moved your store out' }[cl.reason] || cl.reason || 'it closed';
      say(`Your store in ${where} has closed: ${why}. ${cl.message || 'Its fixtures, staff and stock are packed up, safe, until you rent or buy another building.'}`, 'warn');
    }
    for (const pr of G.owned) G.props.set(pr.id, pr);
    if (m.home) { G.home = mineOf(m.home); G.props.set(G.home.id, G.home); }
    G.setStore(m.store || null);
    if (G.mode === 'town') await G.loadProps('brindlemarket');
    else if (G.mode === 'field' && G.zone?.city) await G.loadProps(G.zone.city.id);
    return m;
  };
  // Your store moves into a building (prop) or packs up (null): its grid becomes the building's and the whole layout
  // moves toward the door (shop.js regrid); fixtures that then lie outside the floor come down (their stock to your
  // bag, their full cost back). Online the server has done it (open_store) and G.syncServer brings the house's floor
  // and fixtures, so only the offline store is moved here.
  G.setStore = prop => {
    const was = G.store?.id, s = G.shop;
    G.store = prop || null;
    if (prop) G.props.set(prop.id, prop);
    if (!s) return;
    if (!prop) { s.packed = true; s.rentDay = 0; s.customers = []; if (s.open) Shop.setOpen(s, false); s.storeId = null; return; }
    s.packed = false; s.rentDay = 0; s.storeId = prop.id;
    s.maxFixtures = prop.tier === 'studio' ? Home.HOME.maxFixtures : null;      // a studio flat has room for 8
    s.stairs = prop.tier === 'studio' ? [...STUDIO_STAIRS] : null;             // ... and its stairs up stay clear      // the building's rent is a real-day charge (G.settleProperty), not the shop day's
    if (!Net.isOnline() && (s.w !== prop.grid[0] || s.d !== prop.grid[1])) {
      const out = Shop.regrid(s, prop.grid);
      if (out.length) {
        let refund = 0;
        for (const f of out) { refund += D.FIXTURES[f.type]?.cost || 0; for (const sl of f.slots) if (sl.item && !addToBag(sl.item)) G.ground.push({ id: 'g' + (G.built++), item: sl.item, x: G.hero?.x || 0, z: G.hero?.z || 0 }); }
        G.char.gold += refund;
        say(`${out.length} fixture${out.length > 1 ? 's' : ''} did not fit the new building: taken down, stock to your bag, ${refund}g refunded.`, 'gold');
      }
      // a studio keeps its till and its oldest fixtures, 8 in all (the server's aotd.studio_trim)
      if (s.maxFixtures && s.fixtures.length > s.maxFixtures) {
        const keep = [...s.fixtures].sort((a, b) => (/checkout/.test(b.type) - /checkout/.test(a.type)) || a.id - b.id).slice(0, s.maxFixtures);
        let refund = 0, n = 0;
        for (const f of [...s.fixtures]) if (!keep.includes(f)) { n++; refund += D.FIXTURES[f.type]?.cost || 0; for (const it of Shop.removeFixture(s, f.id) || []) if (!addToBag(it)) G.ground.push({ id: 'g' + (G.built++), item: it, x: G.hero?.x || 0, z: G.hero?.z || 0 }); }
        G.char.gold += refund;
        say(`Your studio has room for ${s.maxFixtures} fixtures: ${n} came down, stock to your bag, ${refund}g refunded.`, 'gold');
      }
    }
    if (was && was !== prop.id) say(`Your store has moved to ${prop.name}.`, 'loot');
  };
  const propCtx = () => ({ gold: G.char.gold, name: G.char.name, now: Date.now() });
  async function propDone(r, msg) {
    if (!r?.ok) { say(r?.reason || 'The lettings office says no.', 'warn'); return r || { ok: false }; }
    if (Number.isFinite(r.gold)) G.char.gold = r.gold;
    if (r.property) G.props.set(r.property.id, mineOf(r.property));
    if ('store' in r) G.setStore(mineOf(r.store) || null);
    if (msg) say(typeof msg === 'function' ? msg(r) : msg, 'gold');
    await G.refreshProperty().catch(() => {});
    if (Net.isOnline()) G.syncServer?.();
    G.save();
    return r;
  }
  const P = id => G.prop(id);
  G.property = {
    view: id => { const p = City.plotById(id), pr = P(id); return p && pr ? Prop.describe(p, pr) : null; },
    buy: id => { const pr = P(id), fromStudio = !!G.home && G.store?.id === G.home.id; return Net.buyProperty(pr, propCtx()).then(async r => { const d = await propDone(r, x => `You bought ${pr.name} for ${x.paid ?? x.cost ?? pr.sale_price}g.${G.store?.id === id ? ' Your store has moved in.' : ''}`); if (d?.ok && fromStudio && G.store?.id !== id) await G.property.setMode(id, 'owner'); return d; }); },     // a store in the studio moves to the building you buy
    rent: id => { const pr = P(id); return Net.rentProperty(id, pr?.rent ?? null, propCtx()).then(r => propDone(r, () => `You rent ${pr.name} for ${pr.rent}g a day (the first day paid). Your store has moved in: press E at its door.`)); },
    sell: id => { const name = P(id)?.name; return Net.sellProperty(id, propCtx()).then(r => propDone(r, x => `Sold ${name} back to the city for ${x.refund ?? x.gain}g.`)); },
    listForSale: (id, price) => Net.listPropertyForSale(id, price == null ? null : Math.round(price), propCtx()).then(r => propDone(r, price == null ? 'Taken off the market.' : `Listed for sale at ${Math.round(price)}g.`)),
    setMode: (id, mode, rent = null) => Net.setPropertyMode(id, mode, rent == null ? null : Math.round(rent), propCtx()).then(r => propDone(r, x => ({ owner: 'Your store has moved in.', empty: 'It stands empty now.', npc: 'A wandering merchant has moved in.', player_rent: `For rent to players at ${x.property?.rent ?? rent}g a day.` })[mode])),
    moveHere: id => G.property.setMode(id, 'owner'),
    giveNotice: id => Net.giveNotice(id, propCtx()).then(r => propDone(r, 'Notice given: your tenant is out at their first rent day at least 24 hours from now.')),
    leave: () => Net.leaveProperty(propCtx()).then(r => propDone(r, 'You gave up the building. Your store is packed up until you rent or buy again.')),
    visit: async id => {
      let n = G.neighbors.find(x => x.plotId === id);
      if (!n) { await G.refreshNeighbors(); n = G.neighbors.find(x => x.plotId === id); }
      if (!n) { say('Nobody keeps a shop here.', 'warn'); return false; }
      await Net.loadNeighborShop(n.ownerId);
      G.enter('visit', { ownerId: n.ownerId });
      return true;
    },
  };
  // Your buildings up to now (property money runs on the real day: rent, tax, NPC rent, tenants, notices, eviction).
  // The step asks once a minute; the Property page and tests ask too (now: a test's clock).
  G.settleProperty = async (now = Date.now()) => {
    const r = await Net.settleProperties({ gold: G.char.gold, name: G.char.name, now });
    if (!r?.ok) return r;
    if (Number.isFinite(r.delta)) G.char.gold = Math.max(0, G.char.gold + r.delta); else if (Number.isFinite(r.gold)) G.char.gold = r.gold;
    for (const l of r.lines || []) say(l, 'gold');
    if (G.store && (r.evicted || []).includes(G.store.id)) {
      say(`You have lost ${G.store.name}: your store is packed up until you rent or buy again.`, 'warn');
      G.shop.earned = Math.max(0, G.shop.earned);      // the debt went with the building
      G.setStore(null);
    }
    if ((r.evicted || []).length || (r.repossessed || []).length) G.refreshProperty().catch(() => {});
    return r;
  };
  // Your studio flat (js/home.js): every character has one in their race's capital. Asked for once a session when the
  // server has none for you yet (a new character, or one from before the studio flats); the store opens in it when you
  // have none.
  G.ensureHome = async () => {
    if (G.home || !G.char) return G.home;
    const r = await Net.claimHome({ ...propCtx(), race: G.char.race });
    if (!r?.ok) return null;
    const h = r.home || r.property;
    if (h) { G.home = mineOf(h); G.props.set(G.home.id, G.home); }
    if (Number.isFinite(r.gold)) G.char.gold = r.gold;
    if (r.store && !G.store) { G.setStore(mineOf(r.store)); if (Net.isOnline()) await G.syncServer?.({ flush: false }); }
    if (r.granted) say(`Your studio flat in ${W.CITIES.find(c => c.id === G.home?.city)?.name || 'your capital'} is yours: ${G.store?.id === G.home?.id ? 'your store is downstairs (room for ' + Home.HOME.maxFixtures + ' fixtures), ' : ''}you live upstairs, with a bank chest of ${Home.HOME.bankSlots} slots. The door is on the plaza, by the store sign.`, 'loot');
    G.save();
    return G.home;
  };
  // Under the Floorboards: Auntie Brindle rents you a corner stall on the Market Square, the first week paid.
  G.claimStarterStall = async () => {
    if ((G.store && G.store.id !== G.home?.id) || G.char.flags.starterStall) return { ok: false, reason: G.store ? 'you already have a store' : 'already given' };     // a store in your studio moves to the stall
    const r = await Net.claimStarterStall(propCtx());
    if (r?.ok) { G.char.flags.starterStall = true; return propDone(r, x => `Auntie Brindle's corner stall is yours to run: ${x.store?.name || 'a market stall'}, the first ${PROPERTY.starterDays} days of rent paid. Press E at its door on the Market Square.`); }
    if (/already/.test(r?.reason || '')) G.char.flags.starterStall = true;
    return r || { ok: false };
  };
  // A store RPC refused with "you have no store yet" (online.js): the server closed it (eviction, repossession,
  // a sale) or it never had a building. Say so once and look again.
  let noStoreSaid = -1e9;
  Net.onNoStore?.(() => {
    if (G.time - noStoreSaid > 20) { noStoreSaid = G.time; say('You have no store right now: rent or buy a building (press E at any door, or P for the Property page). Your fixtures and stock wait for it.', 'warn'); }
    G.refreshProperty().catch(() => {});
  });
  G.nearest = (maxD = 2.6) => {
    let best = null, bd = maxD, water = null, gate = null, tree = null, td = maxD;
    for (const o of G.interactables()) {
      if (o.kind === 'fish') { water = o; continue; }    // the water is farther off than anything you would press E at: it comes last, unless your line is in it
      const d = Math.hypot(o.x - G.hero.x, o.z - G.hero.z) - (o.reach || 0);      // reach: something big, met at its side and not in its middle
      if (o.plain) { if (d < td && Craft.knows(G.char.prof, 'lumberjacking')) { td = d; tree = o; } continue; }      // a wood is full of trees: anything else you could press E at comes first, and it is no use to who cannot fell them
      // Most gates sit four metres inside the field, six for Brindlemarket.
      // Keep the prompt available when a player walks through the arch.
      if (o.kind === 'exit' && maxD === 2.6 && d <= 6.5) gate = o;
      if (o.kind === 'gate' && maxD === 2.6 && G.mode === 'town' && Math.abs(o.x - G.hero.x) < 6 && G.hero.z >= o.z - 2.6) gate = o;
      if (d < bd) { bd = d; best = o; }
    }
    return (G.fishing && water) || best || gate || (tree && (!water || td < 1.7) ? tree : water);
  };

  // ---------- combat input ----------
  const soloGreeter = [...CLASSES.greeter.abilities, SOLO_CHIME], raisers = new Map();      // a healer's skills with the resurrection behind them; each list is made once
  G.canChime = () => G.char.cls === 'greeter' && G.mode === 'field' && !G.party.some(p => !p.me && !p.real) && !G.pvp?.active;
  const hiddenKit = CLASSES.shoplifter.abilities.map(hiddenVersion);       // every skill in its stealth version (classes.js)
  const fieldKit = [...CLASSES.shoplifter.abilities];
  fieldKit[1] = { ...fieldKit[1], name: 'PvP Stealth', unlock: 1, cooldown: 20,
    description: 'Hide from players for 5s, 20% slower, unless a monster is after you. Your other skills change into their stealth versions. Strike from behind within 3 m to open PvP for 24 damage. Attacking or gathering reveals you.' };
  const hiddenFieldKit = fieldKit.map(hiddenVersion);
  const kit = () => G.pvp?.canHide ? (G.hero.stealthed ? hiddenFieldKit : fieldKit) :
    G.char.cls === 'shoplifter' && G.hero?.stealthed ? hiddenKit :
    G.canChime() ? soloGreeter : CLASSES[G.char.cls].abilities;
  G.abilityList = () => {
    const l = kit(), r = RAISES[G.char.cls]; if (!r || G.mode === 'duel' || G.char.level < r.unlock) return l;
    if (!raisers.has(l)) raisers.set(l, [...l, r]); return raisers.get(l);
  };
  // Which skill a key is for. One with a key of its own (a resurrection) answers to that key only, never to its number.
  G.skillFor = act => { const l = G.abilityList(), own = l.findIndex(a => a.key === act), i = +act.slice(5) - 1; return own >= 0 ? own : l[i]?.key ? -1 : i; };
  // over: whoever is under the pointer (js/ui-hover.js). A skill that can go to them does, and your target and your attack stay as they are.
  G.cast = (i, quiet = false, over = null) => {
    if (G.pvp?.active) return i < 6 ? G.pvp.cast(i) : {ok:false,reason:'no skill'};
    const h = G.hero;
    if (!h?.alive) return { ok: false };
    const ab = G.abilityList()[i];
    if (!ab) return { ok: false, reason: 'no skill' };
    if (!canGo(ab, over, h)) over = null;
    if (!over && G.pvp?.aim && sneakMove(ab.id)) return { ok: G.pvp.attack(G.pvp.aim, ab.id) };      // hidden, with a player in reach: this key opens PvP, at any level
    if (ab.unlock > G.char.level) { if (!quiet) refuse(`${ab.name} is learned at level ${ab.unlock}.`); return { ok: false, reason: 'locked' }; }
    if (ab.stealth && G.handsFull()) return { ok: false, reason: 'casting' };
    if (G.pvp?.canHide && ab === fieldKit[1]) return G.pvp.hide();
    if (over === G.target) over = null;      // selected as well: nothing special about it
    let tgt = over || (G.target && G.target.alive ? G.target : null);
    if (ab.target === 'enemy' && (!tgt || tgt.team === h.team)) { tgt = autoTarget(ab === SOLO_CHIME ? ab.range : 16); if (tgt) { G.target = tgt; if (onlyHolds(ab)) G.looking = tgt; } }
    if (ab === SOLO_CHIME && tgt?.kind !== 'monster') {
      if (!quiet) refuse('Choose a monster for Door Chime.');
      return {ok:false, reason:'target'};
    }
    if (G.leap.live && (ab.dash || ab.leapBack || ab.slip)) { if (!quiet) refuse('Not in the air.'); return { ok: false, reason: 'blocked' }; }
    const line = G.world.canStand?.clearLine, clearLine = line && ((...a) => line(...a, G.perch.up ? G.perch.pass : null));      // up on a rock he charges over its edge
    const x = h.x, z = h.z;
    if (clearLine && ab.slip && tgt && F.dist(h, tgt) <= ab.range) {
      const spot = C.slipSpot(tgt, ab.slip);
      if (!clearLine(x, z, spot.x, spot.y)) {
        if (!quiet) refuse('No way through to the spot behind that target.');
        return { ok: false, reason: 'blocked' };
      }
    }
    if (clearLine && ab.dash && tgt && F.dist(h, tgt) <= ab.range) {
      const k = Math.max(0, 1 - 1.5 / F.dist(h, tgt));
      if (!clearLine(x, z, x + (tgt.x - x) * k, z + (tgt.z - z) * k)) {
        if (!quiet) refuse('Move around the obstacle before charging.');
        return { ok: false, reason: 'blocked' };
      }
    }
    const fought = !!tgt && G.fightTarget() === tgt, pet = over && ab.petCommand && G.pet(), sent = pet && [pet.orderTarget, pet.autoTarget];
    const r = F.cast(G.world, h, ab.id, over ? over.id : ab.target === 'ally' ? (tgt && tgt.team === h.team ? tgt.id : h.id) : ab.target === 'deadAlly' ? (G.target && !G.target.alive && G.target.team === h.team ? G.target : G.share.fallen(ab.range) || G.soulFor(ab.range))?.id : tgt?.id);
    // Vanish still cleanses PvE effects and spends its own cooldown. Only a
    // server-approved cloak can also hide the character from other players.
    if (r.ok && ab.vanish && G.pvp?.canHide && !G.pvp.hidden) G.pvp.hide();
    if (r.ok && clearLine && (ab.dash || ab.leapBack || ab.slip)) {
      // PvE leaps are instantaneous. Stop at the first wall, even if the
      // intended landing point beyond that wall is clear.
      if (!clearLine(x, z, h.x, h.z)) {
        const dx = h.x - x, dz = h.z - z;
        let lo = 0, hi = 1;
        for (let i = 0; i < 16; i++) {
          const mid = (lo + hi) / 2;
          if (clearLine(x, z, x + dx * mid, z + dz * mid)) lo = mid;
          else hi = mid;
        }
        h.x = x + dx * lo; h.z = z + dz * lo;
      }
      G.fieldStep?.(h, h.x, h.z, ab.id);
      G.haz?.dashed(h, x, z, ab);
    }
    if (r.ok && pet) [pet.orderTarget, pet.autoTarget] = sent;      // the golem does the one thing and goes back to what it was at
    if (!r.ok && r.reason === 'range' && over) { if (!quiet) refuse(`${over.name} is out of range.`); }
    else if (!r.ok && r.reason === 'range' && tgt && ab.target === 'enemy') { G.pending = { cast: i, ab }; G.moveTo = { x: tgt.x, z: tgt.z, follow: tgt, range: r.needRange }; }
    else if (!r.ok && !quiet) {
      const msg = ab.target === 'deadAlly' && r.reason === 'bad target' ? `Nobody has fallen within ${ab.range} m.` : F.REASONS[r.reason];
      if (r.reason === 'resource' && h.res.type === 'rage')
        refuse(`Right-click to swing for free. Dealing and taking damage build Rage. ${ab.name} needs ${ab.cost}.`);
      else if (msg) refuse(r.reason === 'resource' ? msg + (h.resName || 'resource') : msg);
    }
    if (r.ok && tgt && ab.target === 'enemy') G.control.used(ab, tgt, { over: !!over, fought });      // a skill starts the fight, unless it is there to hold somebody
    if (r.ok) { G.stopFishing('casting'); G.stopEating('casting'); if (G.mode === 'dungeon' && G.dq.heavy()) G.dq.putDown('You put the {} down to fight.', x, z); }      // only a skill that went off
    return r;
  };
  // Your own attack never starts a fight: you do. In the middle of one, a skill with no target picks only from those already in it.
  const inFight = (e, hit) => !!e && (e.kind !== 'monster' || C.fighting(G.world, e, G.hero, hit));
  function autoTarget(range = 16) {
    const busy = C.mobFight(G.world, G.hero);
    const aimed = G.sight?.(range); if (aimed && G.control.mayHit(aimed) && (!busy || inFight(aimed))) return aimed;      // from behind the hero or through its eyes: what the camera looks at (main.js)
    let best = null, bd = range;
    for (const o of G.world.ents) { if (!o.alive || o.team === G.hero.team || !C.canSee(G.hero, o) || o.kind === 'npc' || o.def?.livestock && o.autoTarget == null || busy && !inFight(o) || !G.control.mayHit(o)) continue; const d = Math.hypot(o.x - G.hero.x, o.z - G.hero.z); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  // Selecting is not attacking: G.looking is the enemy that is only selected (left-click, Tab), so the hero, the pet and
  // the party leave it alone until G.attack (right-click), a skill or the pet's Attack order. keep: a fight already going
  // carries on against the new target (Tab in the middle of one), if that one is in the fight too.
  G.fightTarget = () => (G.target && G.target.alive && G.target.team !== G.hero.team && G.target !== G.looking ? G.target : null);
  G.selectTarget = (ent, { keep = false } = {}) => {
    const foe = ent?.alive && ent.team !== G.hero.team, fighting = G.fightTarget();
    if (foe && ent === fighting) return;                       // already fighting it: a click changes nothing
    if (!foe || G.pending || G.moveTo?.follow) { G.pending = null; G.moveTo = null; }   // a plain walk goes on
    G.target = ent; G.picked = null;
    G.looking = foe && !(keep && fighting && inFight(ent)) ? ent : null;
    G.hero.autoTarget = G.fightTarget()?.id ?? null;
  };
  // the pet bar (js/ui-pet.js): stances, orders and the pet's own skills, on the rules in combat.js (petCommand)
  G.pet = () => (G.hero && G.world && !G.pvp?.active ? C.petOf(G.world, G.hero) : null);
  G.petCommand = (cmd, quiet = false) => {
    const h = G.hero, p = G.pet();
    if (!p) { if (!quiet) refuse('You have no pet out.'); return { ok: false, reason: 'no pet' }; }
    const t = G.target && G.target.alive && G.target.team !== h.team ? G.target : null;
    if (cmd === 'attack' && !t) { if (!quiet) refuse('Pick a target for your pet first.'); return { ok: false, reason: 'bad target' }; }
    if (cmd === 'attack') G.control.allow(t);
    const r = C.petCommand(G.world, h, cmd, t?.id);
    if (!r.ok && !quiet) refuse(F.REASONS[r.reason] || 'Your pet can\'t do that.');
    return r;
  };
  G.petSkill = (id, quiet = false) => {
    if (!G.pet()) return { ok: false, reason: 'no pet' };
    const r = C.petSkill(G.world, G.hero, id);
    if (!r.ok && !quiet) { const m = r.reason === 'bad target' ? 'Your pet has nothing to use that on.' : F.REASONS[r.reason]; if (m) refuse(m); }
    return r;
  };
  G.petAutocast = (id, on) => C.petAutocast(G.world, G.hero, id, on);
  // /stopattack: the enemy stays selected, the fighting (and the run to it) ends. true when there was any.
  G.stopAttack = () => {
    const t = G.fightTarget(); G.control.halt();
    if (G.pending?.cast != null || G.moveTo?.follow) { G.pending = null; G.moveTo = null; }
    if (!t) return false;
    G.looking = t; G.hero.autoTarget = null;
    return true;
  };
  // The attack ends with the fight, however it ends: the enemy evades or loses interest, you hide, you put a hold on it that
  // a blow would break, or
  // it is out of reach for AWAY seconds (you ran). It stays selected: a right-click or a skill goes on.
  // A boss that is only between two acts is still in the fight. Death is handled where the hero moves.
  const AWAY = 3; let was = null, fought = false, away = 0, hid = false;
  function endFight(dt, w, h) {
    const t = G.fightTarget(), hiding = !!h.stealthed && !hid; hid = !!h.stealthed;
    if (t !== was) { was = t; fought = false; away = 0; }
    if (!t) return;
    if (hiding) { G.stopAttack(); return; }
    if (G.control.mine(t)) { G.stopAttack(); return; }
    if (t.kind !== 'monster') return;
    if (t.evading) { G.stopAttack(); return; }
    if (t.boss || t.dungeonBoss || t.ai === 'scripted') return;
    const reach = h.basic?.range || 2.8;
    if (inFight(t, Math.max(3, (h.basic?.interval || 2) + 1))) fought = true; else if (fought) { G.stopAttack(); return; }
    away = G.moveTo?.follow === t || Math.hypot(t.x - h.x, t.z - h.z) <= reach ? 0 : away + dt;
    if (away > AWAY) G.stopAttack();
  }
  G.attack = ent => {
    G.selectTarget(ent);
    if (!ent?.alive || ent.team === G.hero.team) return;
    if (G.mode === 'dungeon' && G.dq.heavy()) G.dq.putDown('You put the {} down to fight.');
    G.control.allow(ent); G.looking = null; G.pending = null; G.hero.autoTarget = ent.id;
    G.stopFishing('fighting'); G.stopEating('fighting');
    G.moveTo = { x: ent.x, z: ent.z, follow: ent, range: Math.max(1.2, (G.hero.basic?.range || 2.8) - 0.4) };
    G.control.follow(ent);
  };

  // ---------- the step ----------
  const move = (e, dx, dz) => {
    if (e === G.hero && G.leap.live) return false;      // over a cliff's edge: he comes down where he jumped to
    if (F.ropeBlocks(G.world, e, dx, dz)) return;      // a Velvet Rope in the way (monsters stop; players cross, snared)
    if (G.floor && (G.mode === 'dungeon' || G.mode === 'duel')) { const [x, z] = slide(G.floor, e.x, e.z, ...(G.haz?.carry(e, dx, dz) || [dx, dz]), 0.4); e.x = x; e.z = z; }
    else if (e === G.hero && G.world.canStand?.step) {
      let [x, z] = G.perch.walk(G.world.canStand, e.x, e.z, dx, dz);
      if (G.hop.air && G.mode === 'field' && G.zone?.land && (x - e.x) * dx + (z - e.z) * dz < 0.7 * (dx * dx + dz * dz) && leapFrom(e, dx, dz)) return false;
      if (e.deck) [x, z] = G.world.swim.rail(e, x, z);
      if (G.mode !== 'yard' && G.fieldStep?.(e, x, z) === false) return false;      // (the yard is indoors to the server: no steps are sent from it)
      e.x = x; e.z = z;
    }
    else if (G.world.canStand) {
      const sw = G.world.swim, free = sw ? sw.surface(e, e.def?.water) : G.world.canStand;
      let x = e.x, z = e.z;
      if (free(x + dx, z + dz)) { x += dx; z += dz; } else if (free(x + dx, z)) x += dx; else if (free(x, z + dz)) z += dz;
      if (e.deck && e.def?.water !== 'avoid') [x, z] = sw.rail(e, x, z);
      e.x = x; e.z = z;
    }
    else { e.x += dx; e.z += dz; }
  };
  G.move = move;
  const AI_HOOKS = {
    summon: m => {
      const kin = W.MONSTERS.find(x => (x.zone === m.def.zone || x.id === m.def.id) && x.rank === 'normal' && (x.water === 'fish') === (m.def.water === 'fish')) || m.def;
      for (let k = 0; k < 2; k++) { const e = F.makeMonster(G.world, kin, { x: m.x + (k ? 1.5 : -1.5), z: m.z + 1, level: Math.max(1, m.level - 2), dungeon: m.dungeon, dmgMult: 0.6, camp: m.camp }); G.world.placeBy(e, m); e.autoTarget = m.autoTarget; e.summoned = true; e.noLoot = true; }
      G.world.fx.push({ type: 'text', id: m.id, text: 'CALLS FOR HELP', x: m.x, z: m.z });
    },
  };
  const WB_HOOKS = {
    spawn: (def, x, z, o) => F.makeMonster(G.world, def, { x, z, level: o.level, hp: o.hp, dmgMult: o.dmgMult }),
    say: t => say(t, 'warn'), move: (e, dx, dz) => move(e, dx, dz),
  };
  const ENC_HOOKS = {
    onPhase2: () => { say('Grubb stops walking for the first time in recorded history. OTHER ROCK? The Repossessors are dragging Other Rock away: control them (mez, root, stun) and kill them.', 'warn'); storyEvt({ type: 'world_boss', id: 'boss_grubb', phase: 1 }); },
    onRepoKill: () => storyEvt({ type: 'kill', id: 'repossessor', phase: 2 }),
    onFail: () => say('Other Rock was dragged out of the clearing. The encounter resets; Grubb walks to the empty dent and sniffs it.', 'warn'),
    onWin: () => {
      say('Other Rock slides back into its dent. Grubb sniffs it, heals, and walks on - stepping around you.', 'loot');
      // finish the Repossessor step (the story asks for 6; the encounter sends 4) and the talk with Grubb
      const st = G.char.quests.story.main_a1_two_rocks;
      const line = Z.storyChainFor(G.char.race).find(l => l.id === 'main_a1_two_rocks');
      if (st && !st.done && line.steps[st.step]?.id === 's3') storyEvt({ type: 'kill', id: 'repossessor', phase: 2, qty: Q.stepCount(line.steps[st.step]) });
      storyEvt({ type: 'talk', id: 'npc_grubb' });
      if (!G.char.quests.storyItems.includes(W.TWO_ROCKS.rewards.storyItem)) G.char.quests.storyItems.push(W.TWO_ROCKS.rewards.storyItem);
      for (const [id, n] of W.TWO_ROCKS.rewards.goods) { const it = D.makeGood(id, n); addToBag(it); queueClaim([it]); }
      G.popup = { title: 'A Pebble Grubb Stepped Around', text: 'Grubb went around you. It means something.', kind: 'reward' };
    },
  };
  // ---- jumping (js/jump.js): for the eye only. Nothing in the fight or the world asks how high he is.
  G.hop = new Hop(Math.floor(Math.random() * 900));
  // ---- standing on rocks, crates and carts (js/perch.js). A PvP server checks every step against the zone's own
  // blockers: there those stay walls, and only what the client alone knows can be climbed.
  G.perch = new Perch();
  function stepPerch(dt) {
    const free = G.world.canStand, h = G.hero; if (!free?.within) return;
    G.perch.fixed = G.char.ruleset === 'pvp' && Net.isOnline();
    const to = G.perch.step(dt, G.hop, h.x, h.z, free);
    if (to && G.fieldStep?.(h, ...to) !== false) [h.x, h.z] = to;
    free.under = G.perch.up ? G.perch.on : null;
  }
  // ---- over the edge of a cliff (js/leap.js): he is in the air and what stops him is a cliff
  G.leap = new Leap();
  const foothold = () => { const p = G.leap.live ? G.leap.to : G.hero; return { x: p.x, z: p.z }; };      // where he is when it is written down
  function leapFrom(h, dx, dz) {
    if (h.swimming || h.deck || G.riding?.()) return false;
    const L = G.zone.land, free = G.world.canStand, y = L.at(h.x, h.z) + G.perch.y, to = landing(L, free, h.x, h.z, y, dx, dz); if (!to) return false;
    if (G.fieldStep?.(h, to.x, to.z, null, true) === false) return false;      // the server is told where he comes down as he sets off
    G.leap.start(L, h.x, h.z, G.perch.y < G.hop.y ? L.at(h.x, h.z) + G.hop.y : y, rising(G.hop.t, G.hop.high), to, F.moveSpeed(G.world, h));
    G.perch.clear(); free.under = null; return true;
  }
  function stepLeap(dt) {
    const q = G.leap, h = G.hero, hop = G.hop, was = q.down; if (Math.hypot(h.x - q.x, h.z - q.z) > 0.5) { q.clear(); return; }      // something has put him elsewhere
    q.step(dt); h.x = q.x; h.z = q.z; hop.live = true;
    if (!q.down) hop.t = Math.min(hop.t, DOWN - 1e-4); else if (!was) hop.t = DOWN; else if (q.live) hop.t = Math.min(hop.t, DOWN + JUMP.again - 0.01);
    if (q.live) return;
    G.perch.n = hop.n; if (G.moveTo) { G.moveTo.repath = 0; G.moveTo.stuck = 0; }
  }
  // The nearest spot a body fits, from (x, z) outwards.
  function roomNear(free, x, z) {
    if (!free || free(x, z)) return [x, z];
    for (let r = 0.5; r <= 24; r += 0.5) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (free(px, pz)) return [px, pz]; }
    return [x, z];
  }
  /** What a city's dressing put down that is solid (js/main.js, once it is there), as walls. */
  G.furnish = walls => {
    const h = G.hero, w = G.world; if (!h || !walls.length || G.mode !== 'town' && G.mode !== 'field') return;
    if (G.mode === 'town') w.canStand = outdoorSurface([...CITY.blockers, ...walls], ...CITY.half, 0.4, { boxes: [...CITY.boxes, ...stableSolids('town')] }); else layGround(w, G.zone, walls);
    w.navCache = null;
    if (!G.perch.up && !G.leap.live && !G.flight.on) [h.x, h.z] = roomNear(w.canStand, h.x, h.z);
  };
  // null: he may. Otherwise why not ('' = nothing worth saying)
  function jumpBlock() {
    const h = G.hero, w = G.world;
    if (!h?.alive || G.mode === 'title' || G.fishing || G.eating || G.riding?.() || G.rideState?.() || h.swimming) return '';
    if (C.isHardCC(w, h) || C.hasCC(w, h, 'root') || C.fleeDir(w, h)) return '';
    if (G.mode === 'dungeon' && G.dq.heavy()) return 'Too heavy to jump with. Put it down first.';
    return null;
  }
  // a jump is a step for whatever a step breaks off: a cast, the path between the rocks
  function leap() {
    if (G.hero.casting) C.cancelCast(G.world, G.hero, 'moved');
    G.stopChop();
    if (G.channel?.kind === 'rocks') { G.channel = null; say('The path slips away.', 'warn'); }
  }
  /** The jump key. True if he left the ground (or will, the moment he lands). */
  G.jump = () => {
    const no = jumpBlock();
    if (no !== null) { if (no) refuse(no); return false; }
    if (G.hop.press()) { leap(); return true; }
    return G.hop.wait;
  };
  // ---- who is in the water (js/swim.js): e.wet, e.swimming on everybody, the other players too (from where they are:
  // each game works it out for itself)
  const peersWet = new Map();
  function wetPeers() {
    const sw = G.world?.swim;
    for (const o of G.pvp?.active ? G.pvp.fieldPeers() : G.others) {
      if (!sw || o.zone !== G.zoneId) { if (o.wet) o.wet = 0; if (o.swimming) o.swimming = false; o.wet ??= 0; o.swimming ??= false; peersWet.delete(o.id); continue; }
      let s = peersWet.get(o.id); if (!s) peersWet.set(o.id, s = {});
      s.x = o.x; s.z = o.z; sw.touch(s); o.wet = s.wet; o.swimming = s.swimming; o.deck = s.deck; o.under = s.under;
    }
    if (peersWet.size > 200) peersWet.clear();
  }
  function wetAll() {
    const sw = G.world?.swim;
    if (sw) for (const e of G.world.ents) {
      if (!e.alive || e === G.hero && (G.flight.on || G.leap.live && !G.leap.down)) continue;
      const kind = e.def?.water || 'swim';
      sw.touch(e, kind);
      if (sw.settle(e, kind)) sw.touch(e, kind);
    }
    wetPeers();
  }
  G.step = dt => {
    G.time += dt;
    if (G.mode === 'title' || !G.hero) return;
    G.survey?.reveal(G.hero.x,G.hero.z);
    G.waypoints.tick();
    if (G.mode === 'field' && G.zone && (G.time % 0.3) < dt) for (const id of Q.onVisit(G.char.quests, G.zone.pois, G.hero.x, G.hero.z)) reportProgress(id);
    const Wd = G.world, h = G.hero;
    Wd.fx.length = 0;
    if (h.alive || G.hop.live) { if (G.hop.step(dt, () => jumpBlock() === null)) leap(); }
    // ---- the story: a level gained can open the next chapter; owed rewards wait for bag room / the server
    if (G.char.level !== G.storyLevel) {
      const started = refreshStory();
      if (started.length) { const l = Q.storyLine(started[0]); say(`New chapter: ${l.title}.`, 'quest'); if (!G.popup) G.popup = { title: l.title, text: l.steps[0].text, kind: 'story' }; }
    }
    G.share.before();                                // what the others in a shared dungeon did
    if (G.world !== Wd) return;
    if (G.char.quests.owed?.length && (G.time % 2) < dt) deliverOwed();
    h.purse = G.char.gold;                            // Loss Prevention detains whoever carries the most
    if (G.channel) stepChannel();
    if (G.mode === 'dungeon') G.dq.step(dt);
    if (G.hero !== h) return;                         // the path took you somewhere else
    if (G.fishing) stepFishing();
    chop.step();
    if (G.eating) stepEating();
    G.farmStep(dt);
    if (G.pending?.interact === 'fish') { G.moveTo = null; G.pending = null; G.interact('fish'); }      // a click on the water: you cast from where you stand
    if (G.char.buffs?.length && (G.time % 1) < dt && G.char.buffs.some(b => b.until <= G.time)) { G.char.buffs = liveBuffs(); G.rebuildHero(); }
    // the pocket rocks: standing still by either one mends you
    if (!G.pvp?.active && h.alive && h.powers?.rocks && !h.moving && h.hp < h.maxHp && (nearRock(0) || nearRock(1))) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * h.powers.rocks.regenPct * dt);
    G.control.step();
    // ---- the hero: keys beat click-to-move; casting stops while you walk
    const fleeing = h.alive && C.fleeDir(Wd, h);
    if (fleeing) {   // feared: your keys do nothing, you run away from whoever scared you
      G.moveTo = null; G.pending = null;
      const sp = F.moveSpeed(Wd, h);
      move(h, fleeing.x * sp * dt, fleeing.y * sp * dt); h.face = Math.atan2(fleeing.x, fleeing.y); h.moving = true; h.move = { x: fleeing.x, y: fleeing.y };
    } else if (G.flight.step(dt)) {      // a ghost flies (js/fly.js)
      if (G.world !== Wd) return;
      h.autoTarget = null; if (G.target && !G.target.alive) G.target = null;
    } else if (h.alive) {
      let mx = G.input.dx, mz = G.input.dz;
      if (mx || mz) { G.moveTo = null; G.pending = null; }
      else if (G.moveTo) {
        if (G.moveTo.follow) { if (!G.moveTo.follow.alive) { G.moveTo = null; G.pending = null; } else { G.moveTo.x = G.moveTo.follow.x; G.moveTo.z = G.moveTo.follow.z; } }
        if (G.moveTo) {
          const dx = G.moveTo.x - h.x, dz = G.moveTo.z - h.z, d = Math.hypot(dx, dz);
          let wx = G.moveTo.x, wz = G.moveTo.z;
          if (G.floor && d > (G.moveTo.range ?? 0.15)) {
            if (!G.moveTo.path || (G.moveTo.repath -= dt) <= 0) { G.moveTo.path = findPath(G.floor, h.x, h.z, G.moveTo.x, G.moveTo.z); G.moveTo.repath = 0.4; }
            while (G.moveTo.path.length > 1 && Math.hypot(G.moveTo.path[0][0] - h.x, G.moveTo.path[0][1] - h.z) < 0.3) G.moveTo.path.shift();
            [wx, wz] = G.moveTo.path[0];
          } else if (!G.floor && Wd.canStand && !G.perch.up && d > (G.moveTo.range ?? 0.15)) {   // fields, the town, shops: walk round what is in the way (js/nav.js)
            const m = G.moveTo;
            if ((m.repath = (m.repath ?? 0) - dt) <= 0) { m.repath = 0.5; m.path = Wd.swim ? Wd.swim.route(h, m, m.range ?? 0.15) : pathTo(Wd.canStand, h.x, h.z, m.x, m.z, m.range ?? 0.15, G.mode === 'field' || G.mode === 'town' || G.mode === 'yard' ? (Wd.navCache ||= navCache()) : null); }   // null: the straight line is clear
            if (m.path?.length) {
              while (m.path.length > 1 && Math.hypot(m.path[0][0] - h.x, m.path[0][1] - h.z) < 0.35) m.path.shift();
              const [px, pz] = m.path[0];
              // Stop a ground click at the nearest free cell. A pending action must still get into range.
              const projected = m.path.length === 1 && (px !== m.x || pz !== m.z);
              if (projected && Math.hypot(px - h.x, pz - h.z) < 0.25) {
                if (!m.follow && !G.pending) m.path = [];
              } else { wx = px; wz = pz; }
            }
          }
          if (!G.floor && G.moveTo.path?.length === 0 && d > (G.moveTo.range ?? 0.15)) {
            if (G.pending || G.moveTo.follow) say('No path to that target.', 'warn');
            G.moveTo = null; G.pending = null;
          } else if (d <= (G.moveTo.range ?? 0.15)) {
            G.moveTo = null;
            if (G.pending?.cast != null) {
              const { cast, ab } = G.pending; G.pending = null;
              if (!ab || ab === G.abilityList()[cast]) G.cast(cast);      // stealth came or went on the way: that key is another skill now
            }
            else if (G.pending?.interact) { const id = G.pending.interact; G.pending = null; G.interact(id); return; }
            else if (G.pending?.pickup) { G.pickup(G.pending.pickup); G.pending = null; }
          } else { const wl = Math.hypot(wx - h.x, wz - h.z) || 1; mx = (wx - h.x) / wl; mz = (wz - h.z) / wl; }
        }
      }
      const l = Math.hypot(mx, mz), speed = G.mountSpeed ? G.mountSpeed(F.moveSpeed(Wd, h)) : F.moveSpeed(Wd, h);   // riding the trolley (js/travel.js)
      const sp = G.haz ? G.haz.pace(speed * (G.mode === 'dungeon' ? G.dq.slow : 1)) : speed > 0 && l && G.pvp?.active ? speed + (G.pvp.chase?.(mx,mz) || 0) : speed;
      const go = l > 0 && !h.casting ? 1 / l : 0, slid = G.haz?.walk(h, mx * go, mz * go, sp, dt, { left: G.moveTo ? Math.max(0.01, Math.hypot(G.moveTo.x - h.x, G.moveTo.z - h.z) - (G.moveTo.range ?? 0)) : 0, held: C.hasCC(Wd, h, 'root') });   // ice and wax carry you on
      if (l > 0 && sp > 0 && !h.casting) {
        const x = h.x, z = h.z;
        const waiting = !slid && move(h, mx / l * sp * dt, mz / l * sp * dt) === false;
        h.face = Math.atan2(mx, mz); h.moving = true; h.move = { x: mx, y: mz };
        // A reachable grid cell can still leave an interaction beyond a solid wall.
        // Allow a fresh path search before giving up. Immobilized time never counts.
        if (G.moveTo && !G.floor && !waiting) {
          const m = G.moveTo;
          m.stuck = h.x === x && h.z === z ? (m.stuck || 0) + dt : 0;
          if (m.stuck > 0.8) {
            if (G.pending || m.follow) say('No path to that target.', 'warn');
            G.moveTo = null; G.pending = null; h.moving = false; h.move = null;
          }
        }
      }
      else if (l > 0 && h.casting) { C.cancelCast(Wd, h, 'moved'); h.move = null; h.moving = false; }
      else { h.moving = false; h.move = null; }
      if (G.target && (!G.target.alive || G.target.team === h.team)) { if (!G.target.alive) G.target = null; h.autoTarget = null; }
      else if (G.target) h.autoTarget = G.mode === 'dungeon' && G.dq.heavy() ? null : G.fightTarget()?.id ?? null;      // both arms full: no swinging
    }
    if (G.flight.on) { /* in the air by itself */ } else if (G.leap.live) stepLeap(dt); else stepPerch(dt);
    stepFolk(dt, Wd, h);
    G.herd.step(dt);
    // PvP uses ordinary field movement and collision. Hold the local PvE
    // simulation so only server damage can resolve a live player fight.
    if (G.pvp?.active) {
      Net.tickFake(dt, G.zoneId);
      G.pvp.animate(dt);
      wetAll();
      if ((G.time % .2) < dt) Net.sendPosition(G.pvp.origin);
      return;
    }
    // ---- AI
    G.haz?.step(dt);
    G.orders.tick();
    joinUp();
    G.plan.tick();
    const form = march(Wd, h, dt, { others: G.others });      // your group's places round you (js/formation.js)
    for (const e of [...Wd.ents]) {
      if (!e.alive || e === h || e.puppet) continue;
      if (e.kind === 'monster') { F.stepMonster(Wd, e, dt, move, AI_HOOKS); if (e.wb) WBoss.stepWorldBoss(Wd, e, dt, WB_HOOKS); }
      else if (e.kind === 'ally') { const t = G.fightTarget() || G.plan.prey(e) || G.control.nearest(), o = G.plan.guide(e, G.control.guide(e, G.orders.guide(e, { leader: h, target: t, hurry: KeepUp.pace(e, h) }, dt, move))); if (o) F.stepCompanion(Wd, e, dt, move, { ...o, form: o.leader === h ? form : null }); if (!G.orders.posted(e) && !G.plan.posted(e) && KeepUp.behind(e, h, dt)) { C.lose(Wd, e); [e.x, e.z] = besideHero(h, e); e.face = h.face; e.nav = null; e.autoTarget = null; } }
      else if (e.kind === 'bot') F.stepCompanion(Wd, e, dt, move, { target: h.alive ? h : null });
      if (e.enrageSec && !e.enrageAt && Wd.t - e.lastCombatAt < 0.5) e.enrageAt = Wd.t + e.enrageSec;
    }
    G.agents.step(dt, move);
    endFight(dt, Wd, h);
    F.separateMonsters(Wd, dt, move);   // fighting monsters do not stand inside each other (fight.js)
    if (G.enc) stepTwoRocks(G.enc, Wd, dt, move, ENC_HOOKS);
    F.stepWorld(Wd, dt);
    wetAll();
    G.haz?.after(dt);
    G.share.after();
    if (G.enc) noteEvents(G.enc, Wd, Wd.fx, ENC_HOOKS);
    // ---- events: floating text, xp, loot, deaths
    G.meter.tick();
    for (const ev of Wd.fx) {
      G.fx.push({ ...ev, t: G.time }); G.meter.hear(ev);
      if (ev.type === 'dmg' && ev.id === h.id) { const s = Wd.byId(ev.src); if (s && (s.kind === 'bot' || s.kind === 'player' || s.kind === 'agent')) G.lastPlayerDmg = G.time; }
      if (ev.type !== 'death') continue;
      const e = Wd.byId(ev.id);
      if (!e) continue;
      if (e.kind === 'monster' && !e.repo) onMonsterDeath(e, ev.killer);
      else if (e.repo) { e.diedAt = Wd.t; onMonsterDeath(e, ev.killer, true); }
      if (e.kind === 'agent') G.agents.died(e, ev.killer);
      if (e.kind === 'ally' && G.inst) G.inst.deaths++;      // the others in a shared run count too: a clean run is everybody's
      if (e.kind === 'pet' && e.ownerId === h.id && !e.stationary) { G.petPack = null; if (G.char.cart) spillCart(e); }     // the Cart Golem's basket falls with it
      if (e === h) { if (G.share.down(Wd.byId(ev.killer))) wearGear(ECON.repair.perDeath); else onHeroDeath(Wd.byId(ev.killer)); }
      if (G.duel && e === G.duel.bot) onBotDeath();
      if (G.world !== Wd) return;   // died and respawned elsewhere
    }
    if (G.fx.length > 240) G.fx.splice(0, G.fx.length - 240);
    // ---- cleanup and respawns
    F.prune(Wd, e => e === G.hero || e.alive || (!e.despawn && ((e.kind === 'monster' || e.kind === 'agent') && Wd.t - (e.diedAt ?? Wd.t) < (e.kind === 'agent' ? 5 : 3))) || e.kind === 'ally' || e.kind === 'bot');
    if (G.stream && (G.time % 0.25) < dt) G.stream.update(streamPoints(G));   // camps near the players wake, far ones sleep (js/stream.js)
    for (let i = G.respawns.length - 1; i >= 0; i--) {
      const rs = G.respawns[i];
      if (!canRespawn(rs,h,G.time)) continue;
      if (G.stream && !G.stream.isAwake(rs.camp)) continue;     // a camp put away keeps its timer until it wakes
      spawnCampMonster(rs.camp, rs.m); G.respawns.splice(i, 1);
    }
    G.corpses = G.corpses.filter(c => c.until > G.time);
    if ((G.time % 1) < dt) G.bodyTick();                 // corpse runs: bodies time out (offline) or are refreshed (online)
    // a rare that is due turns up at one of its spots out of sight; one you come near is announced once
    if (G.mode === 'field' && (G.time % 5) < dt) for (const r of G.zone.rares || []) {
      if (G.rareDown[r.id] > G.time || Wd.ents.some(e => e.rare === r.id && e.alive)) continue;
      const far = r.spots.filter(([x, z]) => Math.hypot(x - h.x, z - h.z) > 60);
      if (far.length) spawnRare(r, far[Math.floor(G.r() * far.length)]);
    }
    if (G.mode === 'field' && (G.time % 1) < dt) for (const e of Wd.ents) if (e.rare && e.alive && !e.rareSeen && Math.hypot(e.x - h.x, e.z - h.z) < RARE.seenR) {
      e.rareSeen = true;
      say(`Rare spotted: ${e.name} (level ${e.level}). It drops good loot.`, 'loot');
    }
    // a fallen world boss comes back when you are not looking
    if (G.mode === 'field' && G.char.level >= W.MAX_LEVEL && (G.time % 5) < dt) for (const wb of G.zone.worldBosses || []) {
      if (G.wbDown[wb.id] > G.time || Wd.ents.some(e => e.worldBoss === wb.id) || Math.hypot(wb.x - h.x, wb.z - h.z) < 30) continue;
      spawnWorldBoss(wb);
    }
    if (G.mode === 'dungeon' || G.mode === 'duel' || G.mode === 'field') for (const g of [...G.ground]) if (Math.hypot(g.x - h.x, g.z - h.z) < 1.1 && roomLeft() > 0) G.pickup(g.id);
    // ---- the store runs in every mode
    if (G.shop) {
      G.opening.tick();
      (G.opening.running() ? G.opening.step : Shop.stepShop)(G.shop, dt, { playerAtTill: G.playerAtTill(), selfCheckout: hasLegendary('leg_register_first_sale'), onSale: onShopSale,
        playerCell: G.mode === 'shop' ? worldToShop(h.x, h.z) : null,
        onTheft: it => say(`A shoplifter walked out with ${it.name}. (A guard stops them; so do you, standing in their way.)`, 'warn'),
        onCatch: (it, by) => say(by === 'you' ? `You caught a shoplifter: ${it.name} is back on the shelf.` : `${by} stopped a shoplifter: ${it.name} is back on the shelf.`, 'loot'),
        onReturn: (rt, shelved) => { say(`Returns desk: ${rt.name} came back (-${rt.refund}g)${shelved ? ', back on the shelf.' : '.'}`, 'gold'); if (!shelved && !addToBag(rt.item)) dropAt([rt.item], h.x, h.z, false); },
        onDay: d => { if (!G.shop.packed && d.wages) say(`Shop day ${d.day}: wages ${d.wages}g.`, 'gold'); },
        onVisit: () => storyEvt({ type: 'customer', day: G.shop.day }) });
      const g = Shop.collect(G.shop);
      if (g) G.char.gold += g;
      // rent and wages the till could not cover come out of your purse; three days behind and the landlord shuts the doors
      if (G.shop.earned < 0 && G.char.gold > 0) { const pay = Math.min(G.char.gold, Math.ceil(-G.shop.earned)); G.char.gold -= pay; G.shop.earned += pay; }
      if (G.shop.open && G.shop.rentDay > 0 && G.shop.earned < -PROPERTY.evictDays * G.shop.rentDay) { Shop.setOpen(G.shop, false); say('The landlord has shut your doors: the rent is three days behind. Pay it off or be evicted at the end of the day.', 'warn'); }
      if (G.shop.packed && G.shop.open) Shop.setOpen(G.shop, false);
    }
    // ---- the server: loot claims every 10 s, shop settles every 30 s
    G.netPending.t += dt;
    if (G.char && (G.time % 60) < dt) G.settleProperty().catch(() => {});   // property money: real days (js/property.js)
    if (G.netPending.t > 10) { G.netPending.t = 0; flushClaim(); }
    if ((G.time % 30) < dt && G.soldListings.length) { const ids = G.soldListings.splice(0); Net.settleShop(ids, !!G.store); }
    Net.tickFake(dt, G.mode === 'field' ? G.zoneId : G.mode === 'town' ? 'town' : null);
    if ((G.time % (Net.isOnline() ? 0.2 : 1)) < dt) Net.sendPosition({ x: h.x, z: h.z, face: h.face, zone: G.mode === 'field' ? G.zoneId : G.mode, name: G.char.name, cls: G.char.cls, chop: !!h.chopping, hidden: G.pvp?.hidden, led: G.herd.led?.kind, ghost: G.char?.ghost, y: G.flight?.on ? G.flight.y : 0 });
  };
  // ---- townsfolk and gate guards (js/townsfolk.js): one sim per city or hub, rebuilt when the place changes.
  // Guards hit monsters that come near a town through the normal damage path (fixed damage from a stand-in source
  // that is not in the world, so nothing can target it); a monster the guards did GUARD_STEAL or more of the damage to
  // gives nothing (onMonsterDeath). No fighting in town (no monsters there) or while a PvP fight holds the field.
  const guardSrc = { id: -900, name: 'Town guard', kind: 'guard', team: null, alive: true, auras: [], cooldowns: {}, cc: {}, stats: { dmgDone: 0, dmgTaken: 0, healDone: 0 }, res: { type: 'none', cur: 0, max: 0 }, power: 1, x: 0, y: 0 };
  function guardStrike(m, dmg, g) {
    guardSrc.team = G.hero.team; guardSrc.x = g.x; guardSrc.y = g.z;
    const v = C.dealDamage(G.world, guardSrc, m, dmg, { fixed: true, direct: true, ability: 'guard_strike' });
    return v;
  }
  G.guardHit = guardStrike;   // tests: a guard's blow
  // Did the guards take this one? (Folk.GUARD_STEAL of the damage it took or more: combat.js counts e.dmgBy)
  const guardTook = e => { const b = e.dmgBy; return !!b && b.guard > 0 && b.guard / (b.guard + b.player + (b.agent || 0)) >= Folk.GUARD_STEAL; };
  function stepFolk(dt, Wd, h) {
    const key = G.mode === 'town' ? 'town' : G.mode === 'field' && G.zone ? 'f:' + G.zoneId : null;
    if (G.folkKey !== key) {
      G.folkKey = key;
      const pl = key && Folk.placeOfGame(G.mode, G.zone, CITY, G.mode === 'town' ? townNpcs().map(n => [n.x, n.z]) : []);
      G.folk = pl ? Folk.createFolk(pl) : null; G.folkWho = pl && standing(standingIn(G.mode === 'field' ? G.zone : null));
      if (G.folk && G.mode === 'field' && !pl.city) { const free = outdoorSurface(solidsOf(G.zone, standingIn(G.zone)).filter(w => Math.hypot(w.x, w.z) < 130), 1e5, 1e5, 0.3); G.folk.floor = { hit: (x, z) => !free(x, z) }; }
      G.folk?.avoid({ things: G.folk.floor || null, who: G.folkWho });      // main.js adds what the scenery put down, once it is there (js/scenery-city.js cityFloor)
    }
    if (G.folk) G.folk.step(dt, { hero: h, ents: G.mode === 'field' ? Wd.ents : null, canStand: Wd.canWalk || Wd.canStand, strike: G.mode === 'field' && !G.pvp?.active ? guardStrike : null });
  }
  function onMonsterDeath(e, killerId, repo = false) {
    e.diedAt = G.world.t;
    if (G.target === e) G.target = null;
    // Tim: a monster the town guards did 30% or more of the damage to pays nothing: no XP, coins, drops, skin,
    // quest or story kill credit. It still counts as dead for respawns, rares and world bosses.
    // e.unpaid: a shared run's monster you were nowhere near, or were paid for before (js/dungeon-share.js).
    // The same when an agent did more than 70% of it (js/agents-play.js): it was theirs. Said only when you had a hand in it.
    const theirs = !e.unpaid && G.agents.took(e), stolen = e.unpaid || theirs || guardTook(e);
    if (theirs) { if (e.dmgBy.player > 0) say(`Another player took that ${e.name}: no reward.`, 'warn'); }
    else if (stolen) { if (!e.unpaid) say('The guards took that one: no reward.', 'warn'); }
    else G.char.kills++;
    const rank = e.boss ? 'boss' : e.champion ? 'champion' : 'normal';
    const group = 1 + G.world.ents.filter(o => o.kind === 'ally' && o.alive).length;
    const nothing = e.noLoot || stolen;
    // Tim: cows and sheep are level 1, and give XP to a level 1 character only.
    const worth = (L, groupSize) => (e.def?.livestock && L > 1 ? 0 : Math.round(W.xpForKill(e.level, L, { rank, groupSize, dungeon: !!e.dungeon }) * (e.rare ? RARE.xpMult : 1)));
    const xp = nothing ? 0 : worth(G.char.level, group);
    if (!nothing) G.growth.share(L => worth(L, group));
    if (!e.noLoot && !e.unpaid && !guardTook(e)) G.growth.kill(e, L => worth(L, 1));
    if (xp) { gainXp(xp); G.fx.push({ type: 'text', id: G.hero.id, text: `+${xp} XP`, x: G.hero.x, z: G.hero.z, t: G.time }); }
    const coins = nothing || e.def?.livestock ? 0 : Math.round((1 + e.level * 0.8) * (e.rare ? RARE.coinMult : rank === 'boss' ? 8 : rank === 'champion' ? 3 : 1) * (0.5 + G.r()));
    if (coins) G.char.gold += coins;
    if (!stolen) queueClaim([], coins, xp);
    if (!nothing) dropAt(siegeDrops(e, { rng: G.r, cls: G.char.cls, ruleset: G.char.ruleset, bonus: G.siege.bonus() }) || rollDrops(e), e.x, e.z);
    if (!stolen) for (const qid of Q.onKill(G.char.quests, e.monId)) reportProgress(qid);
    if (!repo && !stolen) storyEvt({ type: 'kill', id: e.monId });
    const skin = e.def.livestock ? I.matOf('hide', I.tierOf(e.level)) : e.def.skin;
    if (skin && G.mode === 'field' && !stolen) G.corpses.push({ id: 'corpse:' + e.id, name: e.name, skin, tier: I.MATERIALS[skin]?.tier || 1, x: e.x, z: e.z, until: G.time + 60 });
    // on-death specials
    if (!e.puppet) for (const s of e.specials || []) {
      if (s.special === 'onDeath' && s.id === 'burst') { for (const o of G.world.ents) if (o.alive && o.team !== e.team && Math.hypot(o.x - e.x, o.z - e.z) < (s.radius || 4)) C.dealDamage(G.world, e, o, e.hit * 1.5, { school: 'physical', direct: false, ability: 'burst' }); G.fx.push({ type: 'text', id: e.id, text: 'EXPIRED! (explodes)', x: e.x, z: e.z, t: G.time }); }
      if (s.special === 'onDeath' && s.id === 'split' && !e.isSplit) for (let k = 0; k < 2; k++) { const c = F.makeMonster(G.world, e.def, { x: e.x + (k ? 0.8 : -0.8), z: e.z, level: Math.max(1, e.level - 1), hp: Math.round(e.maxHp * 0.3), camp: e.camp }); G.world.placeBy(c, e); c.isSplit = true; c.scale *= 0.6; c.noLoot = true; passOn(e, c); }
    }
    if (G.mode === 'field' && e.spawn) G.respawns.push({ camp: e.spawn.camp, m: e.spawn.m, at: G.time + (e.champion ? RESPAWN.champion : RESPAWN.normal) });
    if (!nothing) wearGear(ECON.repair.perKill);
    if (e.rare) {
      G.rareDown[e.rare] = G.time + RARE.downMin + G.r() * (RARE.downMax - RARE.downMin);
      say(`${e.name} is down for ${RARE.downMin/60}–${RARE.downMax/60} minutes. Rares return at a spot over 60 m away. Keep exploring.`, 'loot');
    }
    if (e.worldBoss) {
      for (const o of G.world.ents) if (o.wbAdd === e.id && o.alive) { o.alive = false; o.hp = 0; o.despawn = true; o.diedAt = G.world.t; }   // its adds go with it
      G.wbDown[e.worldBoss] = G.time + WORLD_BOSS_RESPAWN;
      say(`${e.name} can return after ${WORLD_BOSS_RESPAWN/60} minutes. Stay at least 30 m from its spawn point.`, 'loot');
      storyEvt({ type: 'world_boss', id: e.worldBoss, phase: 1 });
    }
    if (e.monId === 'uo_end_founder' && !stolen) G.siegePage('founder_falls');
    if (G.mode === 'dungeon') G.dq.died(e);
    if (G.mode === 'dungeon' && e.monId === G.inst?.finalBoss) {
      G.dungeonCleared = true;
      say(`${e.name} falls. ${W.DUNGEON[G.inst.id].name}${G.inst.overtime ? ' (Overtime)' : ''} is cleared: the way out is open behind the throne.`, 'loot');
      if (!e.unpaid) storyEvt({ type: 'dungeon', id: G.inst.id, mode: G.inst.overtime ? 'overtime' : 'normal', deaths: G.inst.deaths || 0 });
    } else if (e.dungeonBoss) say(`${e.name} falls.`, 'loot');
  }
  function gainXp(n) {
    if (!n || G.char.level >= W.MAX_LEVEL) return;
    G.char.xp += n;
    while (G.char.level < W.MAX_LEVEL && G.char.xp >= G.xpToNext(G.char.level)) {
      G.char.xp -= G.xpToNext(G.char.level); G.char.level++;
      G.rebuildHero(); G.hero.hp = G.hero.maxHp;
      const learned = G.abilityList().filter(a => a.unlock === G.char.level).map(a => a.name);
      say(`Level ${G.char.level}!${learned.length ? ' Learned ' + learned.join(', ') + '.' : ''}`, 'loot');
      G.party[0].level = G.char.level;
      checkpoint();
    }
  }
  G.gainXp = gainXp;
  // Where a death leaves the body: where you fell, or outside the dungeon you fell in (instances do not last).
  // The Understock (js/siege/depths.js) is a field to everything but a fall: like a dungeon it puts you out by its entrance.
  const indoors = () => G.mode === 'field' && !!G.zone?.indoor;
  function deathSpot() {
    const h = G.hero;
    if (indoors()) return understockDoor();
    if (G.mode === 'field') return { zone: G.zoneId, x: h.x, z: h.z };
    if (G.mode === 'dungeon') {
      const did = G.inst?.id, z = DUNGEON_ZONE[did];
      if (did === 'dun_root_cellar' || !z) { const d = townSpot('cellar').door; return { zone: 'town', x: d[0] + 1.5, z: d[1] }; }
      const d = Z.buildZone(z).dungeons.find(x => x.dungeon === did);
      return { zone: z, x: d ? d.x - 1.5 : 0, z: d ? d.z - 1.5 : 0 };
    }
    const out = G.mode === 'yard' && G.returnTo;      // a yard's metres mean nothing out there: the body lies at the door you came in by
    if (out) return { zone: out.mode === 'field' ? out.zone : 'town', x: out.at?.[0] ?? CITY.spawn[0], z: out.at?.[1] ?? CITY.spawn[1] };
    return { zone: 'town', x: h.x, z: h.z };
  }
  G.zoneName = z => (z === 'town' ? 'Brindlemarket' : W.ZONE[z]?.name || z);
  G.bodiesShown = () => [...G.bodies(), ...(G.otherBodies || [])].filter(b => b.items.length && b.zone === (G.mode === 'field' ? G.zoneId : G.mode));
  // Helped up, or awake again at the entrance: the bottles you drank still work.
  G.risen = () => { for (const b of liveBuffs()) F.addConsumableAura(G.world, G.hero, b.item, b.until - G.time); };
  G.giveUp = killer => onHeroDeath(killer, true);
  function onHeroDeath(killer, worn = false) {
    const killerIsPlayer = !!killer && (killer.kind === 'player' || killer.kind === 'bot' || killer.kind === 'agent');
    if (G.mode === 'duel') return duelDeath(killer, killerIsPlayer);
    // corpse runs (js/corpse.js): the unprotected stacks stay in your body where you fell, and you run back for them
    const spot = deathSpot(), lost = Bag.dropOnDeath(G.char.bag);
    const body = G.leaveBody(spot, lost, killer);
    if (!worn) wearGear(ECON.repair.perDeath);
    G.channel = null; G.stopFishing(null); G.stopEating(null);
    const kept = G.char.bag.slots.filter(Boolean).length;
    const ghost = G.mode === 'field' && !indoors(); if (ghost) G.becomeGhost(spot);      // before the respawn: the server is told of it as a ghost's
    F.revive(G.hero, 1);
    respawn();
    if (ghost) G.ghostWoke();
    const here = G.mode === 'field' ? G.zoneId : G.mode, lies = body || (ghost ? spot : null);
    G.deathReport = { killer: killer?.name || 'something', pvp: G.char.ruleset === 'pvp', killerIsPlayer, lost, kept, body, ghost, zoneName: lies ? G.zoneName(lies.zone) : null,
      dist: lies && lies.zone === here ? Math.round(Math.hypot(lies.x - G.hero.x, lies.z - G.hero.z)) : null, secs: Corpse.lifeSecs(G.char.ruleset) };
    say(body ? `You died to ${killer?.name || 'something'}. ${lost.length} stack${lost.length > 1 ? 's' : ''} stayed in your body in ${G.deathReport.zoneName}: ${G.char.ruleset === 'pvp' ? 'anyone can loot it, so hurry' : 'only you can recover it'} (${Corpse.lifeSecs(G.char.ruleset) / 60} minutes).`
      : `You died to ${killer?.name || 'something'}. Your bag held nothing to drop.`, 'warn');
    if (ghost) say('You are a ghost: fly back to your body to come alive.', 'warn');
  }
  function duelDeath(killer, killerIsPlayer) {
    // the Duel Post's practice rival plays by the old PvP rule: it takes what is not protected
    const { bag, lost } = Bag.resolveDeath(G.char.bag, { pvp: true, killerIsPlayer });
    G.char.bag = bag;
    wearGear(ECON.repair.perDeath);
    G.channel = null; G.stopFishing(null); G.stopEating(null);
    if (lost.length && killer?.bag) lost.forEach(it => Bag.addItem(killer.bag, it));
    G.deathReport = { killer: killer?.name || 'something', pvp: killerIsPlayer, duel: true, lost, kept: bag.slots.filter(Boolean).length };
    say(lost.length ? `${killer.name} killed you and took ${lost.length} stacks from your bag. Your ${bag.protected.length} protected slots stayed with you.` : `You died to ${killer?.name || 'something'}.`, 'warn');
    F.revive(G.hero, 1);
    respawn();
  }
  function respawn() {
    if (indoors()) { const d = understockDoor(); G.enter('field', { zone: d.zone, at: [d.x + 2, d.z + 2], fullHp: true }); }
    else if (G.mode === 'field') { const z = G.zoneId; G.enter('field', { zone: z, at: G.zone.city ? [0, 4] : Z.arrivalPoint(G.zone, null), fullHp: true }); }
    else if (G.mode === 'dungeon' && G.fieldStep) leaveDungeon(true);
    else G.enter('town', { at: [...CITY.spawn], fullHp: true });
    G.hero.hp = G.hero.maxHp;
  }
  function onBotDeath() {
    const bot = G.duel.bot;
    if (G.duel.over) return;
    G.duel.over = true;
    const { lost, bounty, insured } = Bag.resolveDeath(bot.bag, { pvp: true, killerIsPlayer: true });
    let got = 0;
    for (const it of lost) if (addToBag(it)) got++; else dropAt([it], bot.x, bot.z, false);
    if (bounty) { G.char.gold += bounty; say(`${bot.name} carried a Bag of Holding On: its seventh lock kept ${insured.name}. The insurer pays you a ${bounty}g bounty.`, 'gold'); }
    G.deathReport = { won: true, killer: G.char.name, victim: bot.name, lost, taken: got, bounty: bounty || 0 };
    if (G.char.ruleset === 'pvp') storyEvt({ type: 'pvp_kill', id: bot.id });
    G.pvpXp('bot:' + bot.name, bot.level);
    say(`You beat ${bot.name} and took ${lost.length} stacks from their bag (their 2 protected slots stayed with them). Press E to leave.`, 'loot');
  }
  // Grubb and the encounter, for the HUD and tests.
  G.grubb = () => (G.enc ? grubbOf(G.world, G.enc) : null);
  G.repossessors = () => (G.enc ? repossessors(G.world, G.enc) : []);
  G.encounterStatus = () => (G.enc ? encounterStatus(G.world, G.enc) : null);
  attachGrowth(G, { say, allyKit });      // G.growth
  attachAgents(G, { say, Net, allyKit, lootGear, dropAt, queueClaim, storyEvt, besideHero, roomNear });      // js/agents-play.js: G.agents
  attachControl(G, { pick: () => autoTarget(25) });      // js/control.js: G.control
  attachOrders(G, { say });      // js/orders.js: G.orders
  attachWaypoints(G, { say });      // js/waypoints.js: G.waypoints
  attachTravel(G, { say, online: () => Net.isOnline(), net: Net });   // the trolley, the horse paths and the recall (js/travel.js)
  G.share = createShare(G, { say, ...share });
  G.meter = createMeter(G);      // damage and healing in the fight (js/meter.js, drawn by js/ui-meter.js)
  attachDungeonQuests(G, { say, wake: wakeSpawn, lootGear, dropAt, addToBag, gainXp, queueClaim });   // the jobs of a dungeon (js/dungeon-quests-run.js)
  attachFarm(G, { say, addToBag, dropAt, putAway, flushClaim, workXp, storyEvt, heldRoom, settled: () => supplyBusy });   // G.farm, G.farmCall ... (js/farm-play.js)
  attachTrade(G, { say, Net, addToBag, canOffer });   // trading with players and agents (js/trade.js)
  attachCommissions(G, { say, Net, gainXp, canOffer });   // what agents want made (js/commission-play.js)
  attachBuyback(G, { say, Net, flushClaim, storyEvt });   // what you sold to a shopkeeper, for what you were paid (js/buyback.js)
  attachCorpseRun(G, { say, addToBag, flushClaim });   // death leaves a body to run back to (js/corpse-run.js, js/corpse.js)
  attachFlight(G, { town: CITY.half }); attachGhost(G, { say, refuse, wear: () => wearGear(ECON.repair.perDeath), room: (x, z) => roomNear(G.world.canWalk || G.world.canStand, x, z) });   // and you run back to it as a ghost (js/ghost.js)
  attachRaise(G, { say, refuse, net: Net });      // or a healer brings you back (js/raise.js)
  attachPlan(G, { say, route: (x, z) => (G.floor ? findPath(G.floor, G.hero.x, G.hero.z, x, z) : G.world.swim ? G.world.swim.route(G.hero, { x, z }, 1) : pathTo(G.world.canStand, G.hero.x, G.hero.z, x, z, 1, G.mode === 'field' || G.mode === 'town' ? (G.world.navCache ||= navCache()) : null)) });      // js/group-plan.js: G.plan
  attachCrossing(G);
  attachSiege(G, { say, refuse, net: siegeNet(Net), online: () => Net.isOnline(), wake: wakeSpawn });      // keeps, warbands and the portal (js/siege/siege.js)
  attachSiegePages(G, { reportProgress });
  return G;
}
