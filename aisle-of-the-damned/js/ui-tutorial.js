// Aisle of the Damned: the Handbook. Contextual tips for the first hour (each one appears once, at the moment it
// matters: the first monster in reach, the first drop on the ground, the first time you stand in your store),
// and the Handbook window (H) where every tip can be read again next to the key list and the rules.
//
//   Tips.init({ G })      once, from main.js
//   Tips.tick()           from the HUD tick (10 Hz): decides whether a tip should appear or the current one is done
//   Tips.reset()          forget what has been seen (settings: "Show again")
//
// A tip never blocks: it is a card above the chat box with a "Got it" button, it ticks itself off when you do
// the thing it describes, and it goes away by itself after a while. Automated runs (navigator.webdriver without
// ?fullflow) and ?notutorial get none; the settings window has the switch for players.
import * as Prefs from './ui-prefs.js';
import * as Keys from './ui-keys.js';
import { glyph, emoteIcon, classCrest, legendaryIcon } from './ui-icons.js';
import { LEGENDARIES, LEGENDARY_CHAINS } from './story.js';
import { CLASSES, COMBAT } from './classes.js';
import { hasDash } from './hazards.js';
import { RESPAWN } from './camps.js';
import { FIXTURES } from './data.js';
import { KITS, fieldBar } from './field-kits.js';
import { moveIcon, moveHint, moveStats } from './ui-pvp.js';
import { PLANTS } from './farming.js';
import { emit, on, automated, flag } from './ui-events.js';
import * as Cards from './ui-cards.js';   // in a fight a tip waits as a small card at the left

const KEY = 'aotd.tips.v1';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { basics: 'Basics', combat: 'Combat', loot: 'Loot and your bag', craft: 'Gathering and crafting', store: 'Your store', rules: 'Servers and rules' };
const panelOpen = id => { const p = document.querySelector('#panel-' + id); return !!p && !p.classList.contains('hidden'); };
const count = o => Object.keys(o || {}).length;
const stocked = shop => (shop?.fixtures || []).reduce((n, f) => n + f.slots.filter(s => s.item).length, 0);
const canDash = c => hasDash(CLASSES[c.G?.char?.cls]?.abilities, c.G?.char?.level);
const hostile = (G, e) => e && e.alive && !e.dead && e.kind === 'monster' && e.team !== G.hero.team && !e.def?.livestock;

// body text: {action} becomes that action's keycap, {move} the four walk keys
const kbd = id => `<kbd>${esc(Keys.label(id))}</kbd>`;
const fill = s => s.replace(/\{(\w+)\}/g, (m, id) => (id === 'move' ? `<span class="nb">${['up', 'left', 'down', 'right'].map(kbd).join('')}</span>` : id === 'esc' ? '<kbd>Esc</kbd>' : id === 'skills' ? `<span class="nb">${kbd('skill1')}&ndash;${kbd('skill6')}</span>` : kbd(id)));

// when(c): the moment has come. done(c, s): the player did it (s: what start(c) returned). hold: seconds before it leaves by itself.
export const TOPICS = [
  { id: 'move', cat: 'basics', title: 'Getting around', icon: ['map', 'forest'],
    body: () => 'Click the ground to walk there, or hold {move}. {jump} jumps. The mouse wheel zooms. A ring on the ground marks someone or something you can use: walk up and press {interact}.',
    when: c => c.mode === 'field' || c.mode === 'town', start: c => ({ x: c.h.x, z: c.h.z }), done: (c, s) => Math.hypot(c.h.x - s.x, c.h.z - s.z) > 6 },
  { id: 'camera', cat: 'basics', title: 'Look around you', icon: ['map', 'forest'],
    body: () => 'Press {camera} to change the camera: from above, behind you, or through your own eyes. Hold <kbd>Alt</kbd> or the middle button and move the mouse to turn it; behind you and in first person a right drag does too. Tap Alt twice for the usual view. Settings has more.',
    when: c => seen.move && (c.mode === 'field' || c.mode === 'town' || c.mode === 'dungeon'), start: () => ({ at: Prefs.get('camMode') }), done: (c, s) => Prefs.get('camMode') !== s.at },
  { id: 'pvp', cat: 'rules', title: 'This is a PvP server', icon: ['swords', 'blood'],
    body: () => 'Outside safe towns, anyone can attack you. Right-click a nearby player or choose <b>Attack</b>. Your field skills appear when combat starts. See the PvP page in the Handbook {help}. Lock your valuables first. You start with <b>6 locks</b>. In exchange you find about 30% more loot, and better loot.',
    when: c => c.pvp && c.mode === 'field', hold: 26 },
  { id: 'quest', cat: 'basics', title: 'Work for hire', icon: ['scroll', 'amber'],
    body: () => 'Walk up to a gold <b class="qm">!</b> and press {interact}. Select an objective in the tracker or press {quests} and choose <b>Pin</b> to aim the arrow. Click the arrow to run there. Unpin to resume automatic guidance.',
    when: c => (c.mode === 'field' || c.mode === 'town') && c.G.interactables().some(i => /\[!\]/.test(i.label || '') && c.dist(i) < 16), start: c => ({ n: count(c.ch.quests.active) }), done: (c, s) => count(c.ch.quests.active) > s.n },
  { id: 'target', cat: 'combat', title: 'Pick a fight', icon: ['sword', 'crimson'],
    body: () => '<b>Right-click a monster to attack it.</b> Left-click only selects it, and {target} selects the nearest one; a skill that hurts starts the fight too, one that only holds it does not. The round button on the action bar, or {attack}, turns your attack on and off. Its level is on its nameplate: a few levels above yours is a bad idea. {esc} lets go of a target.',
    when: c => c.mode !== 'town' && c.G.world?.ents.some(e => hostile(c.G, e) && !e.grubb && c.dist(e) < 16), done: c => hostile(c.G, c.G.target) },
  { id: 'skills', cat: 'combat', title: 'Skills', icon: ['bolt', 'buff'],
    body: c => c.ch.cls === 'butcher' ? 'Right-click a monster to swing for free. Dealing or taking damage builds Rage. Spend 30 Rage on {skill1} Prime Cut.' :
      c.ch.cls === 'greeter' ? 'While alone in the field, target a monster and press {skill7} for Door Chime. Press {skill1} to heal yourself or a friendly target.' :
      `{skills} use your skills. With the pointer over somebody a key casts on them and your target stays as it is: a red cross for an enemy, a green plus for a friend, and the skills that can go to them light up. Hover over a skill to see its ${esc(c.h.resName || 'resource')} cost and cooldown. Grey ones unlock at later levels.`,
    when: c => hostile(c.G, c.G.target), start: c => ({ k: c.ch.kills || 0 }), done: (c, s) => (c.ch.kills || 0) > s.k },
  { id: 'orders', cat: 'combat', title: 'Tell your group', icon: ['party', 'navy'],
    body: () => '<b>Click the middle button</b> on an enemy and your group attacks it; click it on the ground and you all move there. For more, hold it <b>still</b>, or hold {orders}: the order wheel opens. Move to a slice and let go. Everybody in your group sees the mark; companions act on it. <b>Attack</b> is one target, <b>Crowd control</b> keeps others out of the fight, <b>Leave alone</b> means hands off. Let go in the middle or press {esc} to cancel. Moving at once turns the camera, as before. On a phone, hold a finger on it or tap Orders.',
    when: c => c.G.party.length > 1 && (c.mode === 'field' || c.mode === 'dungeon') && c.G.world?.ents.some(e => hostile(c.G, e) && c.dist(e) < 20), start: c => ({ n: c.G.orders.rev }), done: (c, s) => c.G.orders.rev > s.n, hold: 45 },
  { id: 'loot', cat: 'loot', title: 'Loot', icon: ['crate', 'crate'],
    body: () => 'Monsters drop gear for you and goods for your store. Click a drop to pick it up. The beam is its rarity: grey, white, <span class="r-uncommon">green</span>, <span class="r-rare">blue</span>, <span class="r-epic">purple</span>, <span class="r-legendary">orange</span>.',
    when: c => c.G.ground.some(g => c.dist(g) < 22), start: c => ({ n: c.bagUsed }), done: (c, s) => c.bagUsed > s.n },
  { id: 'bag', cat: 'loot', title: 'The Bag of Saving', icon: ['backpack', 'sand'],
    body: c => `{bag} opens your bag. <b>Right-click a slot to lock it.</b> ${c.ch?.bag?.goodsSlot != null || c.ch?.bag?.maxProtected === 7 ? 'You have 27 slots, 6 regular locks and a seventh for goods and materials.' : 'You start with 25 slots and 6 locks.'} ${c.pvp ? 'When you die, what is in unlocked slots stays in your body, and anyone can loot it.' : 'When you die, what is in unlocked slots stays in your body until you run back for it.'}`,
    when: c => (c.bagUsed > 0 && seen.loot) || panelOpen('bag'), start: c => ({ n: c.ch.bag.protected.length }), done: (c, s) => c.ch.bag.protected.length > s.n, hold: 45 },
  { id: 'gear', cat: 'loot', title: 'New gear', icon: ['chest', 'navy', 'steel'],
    body: () => 'Double-click a piece of gear in your bag to wear it. Hover it first: the receipt shows what changes against what you have on. Nothing ever binds, so whatever you outgrow can go on a shelf.',
    when: c => c.ch.bag.slots.some(it => it && it.type === 'gear' && c.canWear(it)), start: c => ({ sig: equipSig(c.ch) }), done: (c, s) => equipSig(c.ch) !== s.sig, hold: 45 },
  { id: 'cc', cat: 'combat', title: 'Crowd control', icon: ['hourglass', 'cc'],
    body: () => 'Stuns, roots, snares and mesmerizes last two and a half times as long on monsters. Repeats on the same target wear thin: half, a quarter, then it is immune for 15 seconds. Any damage wakes a mesmerized monster.',
    when: c => (c.ch.kills || 0) >= 2 && hostile(c.G, c.G.target), hold: 26 },
  { id: 'gather', cat: 'craft', title: 'Herbs, ore, trees and crops', icon: ['herb', 'forest'],
    body: () => 'Anything with a soft ring under it can be gathered. The skills are free and you can learn them all: open Professions ({craft}) and pick Herbalism, Mining, Skinning, Lumberjacking (trees, for wood) or Farming (wild crops and fruit, and seeds to plant at home). Then stand beside it and press {interact}. A tree takes a few swings: stand still until it falls.',
    when: c => c.mode === 'field' && c.G.zone?.nodes.some(n => c.G.nodeReady(n) && c.dist(n) < 13), start: c => ({ n: gathered(c.ch) }), done: (c, s) => gathered(c.ch) > s.n, hold: 45 },
  { id: 'fishing', cat: 'craft', title: 'Gone fishing', icon: ['fishing', 'teal'],
    body: () => 'You can fish in any river or lake, and Fishing is free to learn: open Professions ({craft}) and pick it. Stand still by the water, press {interact} to cast, and press it again when the bobber goes under. Sell the catch, or learn Cooking (free too) and make a meal of it.',
    when: c => c.mode === 'field' && !!c.G.waterNear?.(), done: c => !!c.ch.prof?.known?.includes('fishing'), hold: 45 },
  { id: 'wildcrop', cat: 'craft', title: 'Dinner, growing wild', icon: ['herb', 'forest'],
    body: () => 'Those are wild crops. Learn Farming (free, like the rest: {craft}, then the Farming page), stand beside them and press {interact}. What you dig up you can eat, cook, sell, or plant at home.',
    when: c => c.mode === 'field' && c.G.zone?.nodes.some(n => n.prof === 'farming' && c.G.nodeReady(n) && c.dist(n) < 13), start: c => ({ n: gathered(c.ch) }), done: (c, s) => gathered(c.ch) > s.n, hold: 45 },
  { id: 'seed', cat: 'craft', title: 'Something to plant', icon: ['herb', 'amber'],
    body: () => 'There is something in your bag that grows. Seeds and wild roots go in a garden bed, saplings in a tree hole. Both are in the yard behind your store, or behind your studio flat if you have no store.',
    when: c => c.mode !== 'yard' && c.ch.bag.slots.some(it => it?.type === 'mat' && PLANTS[it.id]), done: c => c.mode === 'yard', hold: 34 },
  { id: 'yard', cat: 'craft', title: 'Your own back yard', icon: ['sign', 'forest'],
    body: () => 'Walk up to a bed or a tree hole and press {interact}: it plants, waters or harvests, whichever comes next. Water saves a quarter of the wait and compost gives two more. Plants grow while you are away and wait for you when they are ripe. A bigger building has a bigger yard.',
    when: c => c.mode === 'yard' && !!c.G.farm, start: c => ({ n: c.G.farm.plots.length }), done: (c, s) => (c.G.farm?.plots.length || 0) > s.n, hold: 45 },
  { id: 'craft', cat: 'craft', title: 'A trade of your own', icon: ['anvil', 'rust'],
    body: () => 'You may hold one primary craft at a time ({craft}). Crafted gear rolls a quality from 94 to 101, and 100 or better is yellow masterwork. Switching crafts throws the old skill away, so choose once.',
    when: c => panelOpen('craft') || (c.ch.prof.known.length > 0 && !c.ch.prof.primary), done: c => !!c.ch.prof.primary, hold: 45 },
  { id: 'map', cat: 'basics', title: 'The Long Counter', icon: ['map', 'sand'],
    body: () => 'Click the minimap or open {map} and choose Local. Walking reveals nearby ground. <b>Click the map to add a waypoint:</b> it shows on your minimap, and your whole group sees it on theirs. Click it again to remove it, drag it to move it. Scroll to zoom and drag to pan. Choose World to travel along a green road out of combat.',
    when: c => c.ch.level >= 2 && c.mode === 'field' && !c.G.inCombat(), done: () => panelOpen('map'), hold: 40 },
  { id: 'town', cat: 'store', title: 'Brindlemarket', icon: ['sign', 'amber'],
    body: () => 'The trade city, and nobody can be attacked inside it. Every building here can be rented or bought: walk up to any door and press {interact}. The Market Square has the pawnbroker (15% of an item\'s worth), the Lettings office and the stalls; the Guild Hall forms groups. <kbd>P</kbd> opens the Property page.',
    when: c => c.mode === 'town', hold: 26 },
  { id: 'chat', cat: 'basics', title: 'Good company', icon: ['person', 'navy'],
    body: () => 'Press <kbd>Enter</kbd> to talk to people near you. Type <b>/follow</b> and a name to run along behind somebody, <b>/wave</b> or <b>/dance</b> to show some manners, and <b>/help</b> for every command.',
    when: c => c.mode === 'town' && c.G.others.some(o => c.dist(o) < 14), hold: 26 },
  { id: 'homeless', cat: 'store', title: 'No roof yet', icon: ['sign', 'amber'],
    body: () => 'You start with no store. Sell what you loot to the pawnbroker for now, then rent a market stall for about 75 gold a day (press {interact} at a stall\'s door, or <kbd>P</kbd> for the list), or wait for Auntie Brindle in Brindlemarket: at level 5 she rents you a corner stall with the first week paid. Your store opens there; save up and buy a building of your own later: owners pay a small tax instead of rent, and can let what they own to NPC merchants or to other players.',
    when: c => (c.mode === 'town' || c.mode === 'field') && !c.G.store && (c.G.char?.gold || 0) >= 30 && c.ch.level >= 2, done: c => !!c.G.store, hold: 45 },
  { id: 'shop', cat: 'store', title: 'Your store', icon: ['shelf', 'crate'],
    body: () => 'This floor is yours. It comes with one shelf and a checkout by the door; everything else you buy from the Store panel on the left (a shelf is ' + FIXTURES.fix_shelf.cost + ' gold, a produce bin ' + FIXTURES.fix_bin.cost + ') and click the floor to place it ({rotate} turns it, right-click cancels). Fill them, set prices, then open the doors.',
    when: c => c.mode === 'shop', start: c => ({ n: c.G.shop.fixtures.length }), done: (c, s) => c.G.shop.fixtures.length > s.n, hold: 30 },
  { id: 'stock', cat: 'store', title: 'Stock the shelves', icon: ['box', 'teal', 'wood'],
    body: () => 'Click a shelf to open it, then drag goods from your bag onto a slot. You can also drop them straight onto the fixture. Shelves take dry goods, fridges take drinks, racks take gear you do not need.',
    when: c => c.mode === 'shop' && stocked(c.G.shop) === 0 && c.ch.bag.slots.some(it => it && it.type !== 'mat'), done: c => stocked(c.G.shop) > 0, hold: 60 },
  { id: 'price', cat: 'store', title: 'Name your price', icon: ['pricetag', 'buff'],
    body: () => 'Every stocked slot has a yellow price tag: type what you want for it. Customers show what they think on their faces, from "cheap" to "robbery", and the Ledger writes down what each look taught you.',
    when: c => c.mode === 'shop' && stocked(c.G.shop) > 0, start: c => ({ sig: priceSig(c.G.shop) }), done: (c, s) => priceSig(c.G.shop) !== s.sig, hold: 30 },
  { id: 'open', cat: 'store', title: 'Open the doors', icon: ['door', 'forest'],
    body: () => 'Press <b>Open doors</b> on the Store panel. Customers browse, then queue at the till: stand behind the checkout to ring them up yourself.',
    when: c => c.mode === 'shop' && stocked(c.G.shop) > 0 && !c.G.shop.open, done: c => c.G.shop.open, hold: 60 },
  { id: 'hire', cat: 'store', title: 'Help wanted', icon: ['person', 'navy'],
    body: () => 'A cashier works the till so the store keeps selling while you are out delving. Hire one from the job board: the <b>Hire</b> button on the Store panel. They take a cut of each sale.',
    when: c => c.mode === 'shop' && !c.G.shop.cashier && c.G.shop.sales.length > 0, done: c => !!c.G.shop.cashier, hold: 40 },
  { id: 'dungeon', cat: 'combat', title: 'Dungeons', icon: ['door', 'dark'],
    body: () => 'Dungeons are built for six: a tank, a healer and damage. None can be soloed at its level. Computer companions fight beside you: press {party} and invite up to five. The glowing portal where you came in is the way out.',
    when: c => c.mode === 'dungeon', hold: 28 },
  // the ground of each dungeon, the first time you stand on it (js/hazards.js)
  { id: 'ground_ice', cat: 'combat', title: 'Ice', icon: ['boots', 'frost'],
    body: () => 'You keep sliding when you let go of the keys. Steer early, and use the walls: they only nudge you back. Dashes carry you further here. Hold {careful} to dig your heels in. You cannot slide off an edge.',
    when: c => c.G.haz?.seen.has('ice'), hold: 22 },
  { id: 'ground_bridge', cat: 'combat', title: 'Clear bridges', icon: ['eye', 'frost'],
    body: () => 'Some bridges are ice so clear you barely see them. They creak, and your footprints freeze where you step. They hold.',
    when: c => c.G.haz?.seen.has('bridge'), hold: 16 },
  { id: 'ground_mud', cat: 'combat', title: 'Mud', icon: ['boots', 'rust'],
    body: c => 'Mud slows you down. ' + (canDash(c) ? 'A dash pulls you free for a moment; going round it is free all day.' : 'Go round it, or cross where it is narrow, and do not pick a fight in the middle.'),
    when: c => c.G.haz?.seen.has('mud'), hold: 16 },
  { id: 'ground_spores', cat: 'combat', title: 'Puffballs', icon: ['mushroom', 'teal'],
    body: () => 'Step near a puffball and it swells, then bursts: the circle shows how far. It stings you, but it hurts monsters more, slows them and makes them easier to hit. Set one off and step back.',
    when: c => c.G.haz?.seen.has('spores'), hold: 22 },
  { id: 'ground_bones', cat: 'combat', title: 'Let them sleep', icon: ['bell', 'sand'],
    body: () => 'Running over bones is loud, and some of the packs here are asleep. Go round, stop and listen, or hold {careful} to tread carefully. They wake if you come very close, too.',
    when: c => c.G.haz?.seen.has('bones'), hold: 22 },
  { id: 'ground_embers', cat: 'combat', title: 'Embers', icon: ['flame', 'amber'],
    body: c => 'Embers warm your soles first, then you burn, a little at a time. Keep moving. ' + (canDash(c) ? 'A dash or a cleanse puts you out at once.' : 'Off the embers the fire soon goes out, and a cleanse puts it out at once.'),
    when: c => c.G.haz?.seen.has('embers'), hold: 18 },
  { id: 'ground_lint', cat: 'combat', title: 'Static', icon: ['bolt', 'util'],
    body: () => 'Lint slows you, but wading through it charges you up. At five, your next hit jumps from enemy to enemy. It passes over anything mezzed and packs that have not noticed you.',
    when: c => c.G.haz?.seen.has('lint'), hold: 18 },
  { id: 'ground_wax', cat: 'combat', title: 'Fresh wax', icon: ['cart', 'amber'],
    body: () => 'The floor is polished: you glide a little. So do shopping carts. Walk into a loose one and it rolls until it hits something. Whatever charges at you here slides right past.',
    when: c => c.G.haz?.seen.has('wax'), hold: 18 },
  { id: 'death', cat: 'rules', title: 'Back on your feet', icon: ['revive', 'heal'],
    body: c => 'You wake in the nearest town. Your unlocked items stay in your body where you fell: follow the body arrow on the minimap and press the interact key by it. ' + (c.pvp ? 'Anyone can loot it, so hurry: in 30 minutes it rots away.' : 'Only you can loot it. After 30 minutes the Counting House in Brindlemarket keeps it in its Lost and Found.') + ' Death wears down your gear. A vendor or smith can mend it.',
    when: c => died && c.h.alive, hold: 26 },
  { id: 'contested', cat: 'rules', title: 'Contested ground', icon: ['shield', 'navy'],
    body: () => 'Zones with a red X on the map are where the five races meet. Players can see one another here. Open combat is exclusive to PvP servers.',
    when: c => !c.pvp && c.mode === 'field' && c.G.zone?.contested, hold: 22 },
];
const equipSig = ch => Object.values(ch.equip || {}).map(i => i?.uid || i?.name).join();
const gathered = ch => Object.values(ch.prof?.secondary || {}).reduce((a, b) => a + (b || 0), 0) + (ch.prof?.known?.length || 0);
const priceSig = shop => shop.fixtures.map(f => f.slots.map(s => s.price || 0).join()).join('|');

// ---------------------------------------------------------------- state
function load() { try { return JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null') || {}; } catch { return {}; } }
function save() { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(seen)); } catch { } }
let seen = load();
let G = null, card = null, cur = null, st = null, shownAt = 0, gapUntil = 0, ticks = 0, died = false, leaving = 0, canWear = () => true;
const auto = automated || flag('notutorial');
export const enabled = () => !auto && !!Prefs.get('tips');
export const current = () => cur?.id || null;
export const seenIds = () => Object.keys(seen);
export function reset() { seen = {}; save(); gapUntil = 0; renderCodex(); }
function mark(id) { if (!seen[id]) { seen[id] = 1; save(); renderCodex(); } }

export function init(c) {
  G = c.G; if (c.canWear) canWear = c.canWear;
  const hud = document.querySelector('#hud');
  if (hud && !card) {
    card = document.createElement('div'); card.id = 'tipcard'; card.className = 'hidden'; card.setAttribute('role', 'status');
    hud.appendChild(card);
    card.addEventListener('click', ev => {
      if (ev.target.closest('.tc-ok')) dismiss();
      else if (ev.target.closest('.tc-all')) { dismiss(); c.openHandbook?.(); }
    });
  }
  Cards.onFight(() => { if (cur && !small) { card.classList.add('hidden'); tuck(); } });
  mountCodex();
  on('open', e => { if (e.id === 'help') renderCodex(); });
  Keys.onChange(() => { renderCodex(); if (cur) paint(); });
}
function ctxOf() {
  const h = G.hero, ch = G.char;
  return { G, h, ch, mode: G.mode, pvp: ch.ruleset === 'pvp', bagUsed: ch.bag.slots.filter(Boolean).length, dist: o => Math.hypot(o.x - h.x, o.z - h.z), canWear };
}
function paint() {
  if (!card || !cur) return;
  const c = ctxOf(), n = TOPICS.filter(t => seen[t.id]).length + (seen[cur.id] ? 0 : 1);
  card.innerHTML = `<i class="tc-ic">${glyph(...cur.icon)}</i><div class="tc-main"><small>Handbook &middot; ${esc(CATS[cur.cat])}</small><b>${esc(cur.title)}</b><p>${fill(cur.body(c))}</p></div>
    <div class="tc-foot"><span class="tc-n">${n} of ${TOPICS.length}</span><button class="tc-all" title="Every tip, the key list and the rules">Handbook</button><button class="tc-ok primary">Got it</button></div><i class="tc-tick" aria-hidden="true"></i>`;
}
// small: the tip is a card in the column (js/ui-cards.js) and not on the big one; it still ticks itself off when you do it
let small = false, lastTick = 0;
function tuck() {
  small = true;
  const d = document.createElement('div'); d.innerHTML = fill(cur.body(ctxOf()));
  Cards.push({ key: 'tip', kind: 'tip', title: 'Handbook tip', text: cur.title, sub: d.textContent, icon: glyph(...cur.icon), weight: 'tip', hint: 'Read the tip',
    drop: dismiss, gone: () => { cur = null; st = null; small = false; }, open: () => { if (cur) { small = false; shownAt = performance.now(); reveal(); } } });
}
function show(t, c) {
  cur = t; st = t.start?.(c) || {}; shownAt = performance.now();
  clearTimeout(leaving);
  if (Cards.holding()) { card.classList.add('hidden'); tuck(); } else reveal();
  emit('tip', { id: t.id });
}
function reveal() {
  small = false;
  paint();
  card.classList.remove('hidden', 'done', 'out');
  card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
}
function hide(gap) {
  if (!cur) return;
  mark(cur.id); cur = null; st = null; gapUntil = performance.now() + gap * 1000;
  if (small) { small = false; Cards.remove('tip'); return; }
  card.classList.add('out');
  clearTimeout(leaving); leaving = setTimeout(() => { if (!cur) card.classList.add('hidden'); card.classList.remove('out', 'done'); }, 260);
}
export function dismiss() { hide(2.5); }
function complete() {
  if (!cur) return;
  mark(cur.id); const was = cur; cur = null; st = null; gapUntil = performance.now() + 5000;
  if (small) { small = false; Cards.remove('tip', true); emit('tip', { id: was.id, done: true }); return; }
  card.classList.add('done');
  clearTimeout(leaving); leaving = setTimeout(() => { if (cur) return; card.classList.add('out'); leaving = setTimeout(() => { if (!cur) card.classList.add('hidden'); card.classList.remove('out', 'done'); }, 260); }, 1300);
  emit('tip', { id: was.id, done: true });
}
// tests and screenshots: put a given tip up now
export function force(id) { const t = TOPICS.find(x => x.id === id); if (!t || !G?.hero || !card) return false; show(t, ctxOf()); return true; }

const quiet = () => document.body.classList.contains('cine') || !!document.querySelector('.modal:not(.hidden), #sysmenu:not(.hidden), #loading:not(.hidden)');
export function tick() {
  if (!G?.hero || !G.char || !card) return;
  if (!G.hero.alive) died = true;
  if (!enabled() || G.opening?.stage) { if (cur) { cur = null; small = false; Cards.remove('tip'); card.classList.add('hidden'); } return; }
  const now = performance.now();
  if (small && Cards.holding()) shownAt += now - lastTick;      // its time on screen starts when the fight is over
  lastTick = now;
  if (cur) {
    const c = ctxOf();
    let ok = false; try { ok = !!cur.done?.(c, st); } catch { }
    if (ok) complete();
    else if (now - shownAt > (cur.hold || 60) * 1000 && !card.matches(':hover')) hide(4);
    return;
  }
  if (++ticks % 4 || now < gapUntil || quiet()) return;        // look for the next one a few times a second
  const c = ctxOf();
  for (const t of TOPICS) {
    if (seen[t.id]) continue;
    let go = false; try { go = !!t.when(c); } catch { }
    if (go) { if (t.id === 'death') died = false; show(t, c); return; }
  }
}

// ---------------------------------------------------------------- the Handbook window (#panel-help)
let codex = null, tab = 'tips';
let selectedLegend;
function showLegend(id) {
  const def = LEGENDARIES[id], chain = LEGENDARY_CHAINS.find(q => q.legendary === id);
  const detail = codex.querySelector('.legend-detail');
  if (!detail || !def) return;
  selectedLegend = id;
  for (const btn of codex.querySelectorAll('[data-legend]')) btn.setAttribute('aria-pressed', String(btn.dataset.legend === id));
  detail.innerHTML = `<div class="legend-show">
      <button class="legend-stage" title="Drag to rotate, click to play" aria-label="Rotate ${esc(def.name)} with arrow keys or drag">${legendaryIcon(id)}</button>
      <div class="legend-controls" hidden><button data-inspect>Inspect item</button><button data-play>Play action</button></div>
    </div><div class="legend-story">
      <small>${esc(CLASSES[def.class]?.name || 'All classes')} &middot; ${esc(def.kind.split(' (')[0])}</small>
      <h4>${esc(def.name)}</h4><p>${esc(def.fantasy)}</p>
      <div class="legend-power">${esc(def.effect.pve || def.effect.shop)}</div>
      <div class="legend-quest">Level ${chain.level} &middot; ${esc(chain.title)}</div>
    </div>`;
  // The icon and lore stay usable if this browser cannot open another GL context.
  import('./ui-legend-view.js').then(v => {
    if (detail.isConnected && selectedLegend === id) return v.previewLegend(detail, id, def, G?.char);
  }).catch(e => console.warn('Legend preview unavailable', e));
}
function mountCodex() {
  const p = document.querySelector('#panel-help'); if (!p || codex) return;
  const h3 = p.querySelector('header h3'); if (h3) h3.textContent = 'Handbook';
  codex = p.querySelector('.help') || p.appendChild(document.createElement('div'));
  codex.className = 'help codex';
  codex.addEventListener('click', ev => {
    const b = ev.target.closest('[data-cx]'); if (b) { tab = b.dataset.cx; renderCodex(); return; }
    const choice = ev.target.closest('[data-legend]');
    if (choice) { showLegend(choice.dataset.legend); return; }
    if (ev.target.closest('[data-cxreset]')) reset();
  });
  renderCodex();
}
const RULES = [
  ['Town markets', 'Gold dots on the compass mark traders. Every town and field hub has eleven trades. Choose <b>Find a trade</b> at any counter to walk to another shopkeeper. Unleased buildings also have shops inside. Weapons and armor match the local level range. Later towns carry better gear and stronger brews.'],
  ['Rarity', '<span class="r-poor">poor</span> &middot; <span class="r-common">common</span> &middot; <span class="r-uncommon">uncommon</span> &middot; <span class="r-rare">rare</span> &middot; <span class="r-epic">epic</span> &middot; <span class="r-legendary">legendary</span> &middot; <span class="r-masterwork">masterwork</span> (crafted, quality 100+). Nothing binds: anything can be sold, shelved or traded.'],
  ['Levels', 'Level 25 is the cap. Killing monsters is how you level; quests mostly pay gold and goods. Dungeons open at 5, 10, 15, 20 and 25 and want a group of six.'],
  ['Monster camps', `Red rings on the minimap show nearby camps. Ordinary monsters return after ${RESPAWN.normal} seconds and champions after ${RESPAWN.champion} seconds. Move at least ${RESPAWN.clearance} m from the marked spawn point. Outside the ring you can wait or hunt elsewhere. The timer keeps running while you explore this zone.`],
  ['Butcher Rage', `Right-click for free cleaver swings. Every 100 damage dealt earns ${COMBAT.rageFromDealt*100} Rage and every 100 taken earns ${COMBAT.rageFromTaken*100}. Prime Cut costs 25. After ${COMBAT.outOfCombat} seconds out of combat, Rage drains at ${COMBAT.rageDecay} per second.`],
  ['Health recovery', `After ${COMBAT.healDelay} seconds without combat you recover ${COMBAT.healRate*100}% of maximum health per second. You can keep moving. Attacking or getting hit restarts the timer.`],
  ['Solo Greeter', 'Door Chime hits one monster from up to 18 m away every 4 seconds. Use its extra button while alone in the field. Have a Nice Day remains your heal.'],
  ['Crowd control', 'Lasts 2.5 times as long on monsters as on players. Diminishing returns per kind: full, half, a quarter, then immune for 15 seconds.'],
  ['Holding an enemy', 'Sleep and a daze end at any damage, a root once it has soaked up 8% of the health. Your own attack stops when you put one on your target, and your group and your pet keep off whoever is held until it ends, unless you attack that enemy yourself or order it. Stuns, snares and silences hold whatever you hit them with.'],
  ['PvE servers', 'Players cannot attack each other. Dying sends you back with everything you carried.'],
  ['PvP servers', 'Brindlemarket and the green circles around starting plazas are safe. Outside them, any player can attack. Right-click a nearby player or choose Attack. See the PvP page for each class’s field skills. You have 100 PvP health, even against several enemies. Escape beyond 15 m or return to safety. You drop unlocked items when killed. The Duel Post in town offers practice against a computer rival. Equipped gear stays with you. You start with 6 locks and 25 slots. The Bag of Holding On adds two slots and a seventh lock for goods or materials.'],
  ['Quick items', 'Double-click a consumable in your bag to use it. Drag it onto one of the four buttons under the bag to assign a shortcut. Change the keys in Settings.'],
  ['Repairs', 'Kills and deaths wear down your gear. Worn-out gear gives half its usual bonuses. Visit a vendor or smith to pay for repairs.'],
  ['Job board', 'Choose Hire inside your store to manage staff and the returns desk. Cashiers take a fee per sale. Other staff earn daily wages. The legendary Register can run the till on its own.'],
  ['Property', 'Every building in a city is for sale or to let. You start with no store: rent a building from the city or from a player, or buy one. Property money runs on real days: rent, an NPC tenant\'s rent and the tax are settled once every 24 hours, the first day up front, at most a week at once (Auntie Brindle\'s quest at level 5 gives you a corner stall with the first week paid). Your store is the one building you occupy. A pricier building has a bigger floor (the Property page and every door show it), from 10 x 9 for the cheapest stall to 48 x 34 for the dearest grand house. A new store comes with one shelf and a checkout by the door: every other fixture is bought. Moving takes the fixtures and stock along, the whole layout moved to the new door (what does not fit the new floor comes down: stock to your bag, the fixture refunded in full). Owners pay 0.6% of the price in tax a day per building, and can leave one empty, let it to an NPC merchant (70% of the city rent), let it to players at their own rent a day, give a tenant notice (out at their first rent day 24 hours later), list it for sale or sell it back to the city at 60%. Three unpaid days of rent evict; three unpaid days of tax and the city takes the building back. Your fixtures, staff and stock are never lost: they wait packed up for your next building. Press P for the Property page.'],
  ['Your store', `Customers judge every price: <i class="em">${emoteIcon('cheap')}</i> cheap, <i class="em">${emoteIcon('fair')}</i> fair, <i class="em">${emoteIcon('pricey')}</i> pricey, <i class="em">${emoteIcon('robbery')}</i> robbery. The pawnbroker pays 15%; your own shelf gets the rest. Staff keep it running while you are away.`],
  ['Crafting', 'One primary craft, every gathering skill. Crafted gear rolls quality 94 to 101, and only a maxed crafter can roll a 101.'],
  ['During a fight', 'Popups wait as small cards under your portrait. Click one to read it, or its &times; to drop it. After the fight small news leaves by itself; level-ups and finished quests stay longer, and a story page waits for you. <kbd>Shift</kbd>+<kbd>Tab</kbd> reaches the cards from the keyboard.'],
  ['Windows', 'Drag a window by its title bar; it reopens where you left it. Double-click the bar to send it home. Esc closes them all.'],
];
export function renderCodex() {
  if (!codex) return;
  const tabs = [['tips', 'Tips'], ['keys', 'Keys'], ['rules', 'Rules'], ['pvp', 'PvP'], ['legends', 'Legendaries']];
  let body = '';
  if (tab === 'tips') {
    const c = G?.hero && G.char ? ctxOf() : null, n = TOPICS.filter(t => seen[t.id]).length;
    body = `<p class="cx-lead">${n} of ${TOPICS.length} tips seen. They appear once, when they matter; every one is here to read again.${enabled() ? '' : ' <b>Tips are switched off</b> (Settings, or this is an automated run).'} <button data-cxreset title="Forget which tips you have seen, so they appear again">Show them again</button></p>` +
      Object.entries(CATS).map(([cat, name]) => `<h4>${esc(name)}</h4>` + TOPICS.filter(t => t.cat === cat).map(t => { let txt = ''; try { txt = fill(t.body(c || { pvp: false, h: {} })); } catch { } return `<div class="cx-tip${seen[t.id] ? ' seen' : ''}"><i>${glyph(...t.icon)}</i><div><b>${esc(t.title)}${seen[t.id] ? '<em title="You have seen this tip">seen</em>' : ''}</b><p>${txt}</p></div></div>`; }).join('')).join('');
  } else if (tab === 'legends') {
    selectedLegend ||= LEGENDARY_CHAINS.find(q => q.class === G?.char?.cls)?.legendary || 'leg_velvet_rope';
    body = '<div class="legend-grid">' + Object.entries(LEGENDARIES).map(([id,d]) =>
      `<button data-legend="${id}" title="${esc(d.name)}" aria-label="${esc(d.name)}">${legendaryIcon(id)}</button>`).join('') +
      '</div><div class="legend-detail"></div>';
  } else if (tab === 'pvp') {
    const mine = G?.char?.cls;
    body = `<div class="cx-rule"><b>Open PvP</b>
      <p>In a live PvP field, right-click another player or choose Attack to open with your basic attack. Attacks start a one-second cooldown on your field skills.</p>
      <p>Shoplifters can use ${kbd('skill2')} Stealth before or during combat. For five seconds every other field skill is its stealth version, on the same key and the same cooldown. ${kbd('skill1')} Garrote becomes Backstab: approach within 3 m and stand inside the green rear arc to hit for 24 damage. ${kbd('skill3')} Express Jab becomes Sucker Punch, a longer stun from 4 m. ${kbd('skill4')} Expired Goods becomes Sweet Dreams, which puts them to sleep without revealing you. Every other attack does.</p>
      <p>When you see <b>Cover</b>, move around the obstacle to land a hit. You can still heal or defend yourself behind cover. Bouncers, Butchers, Shift Leads and Shoplifters move 1.2 m/s faster while closing on a target more than 5 m away.</p>
      <p>Stuns stop actions but you can still move. A stun grants four seconds of Ward from the moment it hits. Wait for Ward to end before trying another stun.</p>
      <p>Escape by moving more than 15 m from every opponent, returning to a safe town or going 12 seconds without dealing or taking damage. A defeat costs you your unlocked items.</p></div>` +
      Object.keys(KITS).sort((a, b) => Number(b === mine) - Number(a === mine)).map(cls => `
        <details class="cx-kit"${cls === mine ? ' open' : ''}><summary><i>${classCrest(cls)}</i>${esc(CLASSES[cls].name)}</summary>
          ${fieldBar(cls).map((m, i) => `<div class="cx-tip"><i>${moveIcon(cls, m)}</i>
            <div><b>${kbd('skill' + (i + 1))} ${esc(m.title)} <em>${moveStats(m)}</em></b><p>${esc(moveHint(m))}</p></div>
          </div>`).join('')}${cls !== 'shoplifter' ? '' : '<h4>From stealth</h4>' + fieldBar(cls, true).filter(m => m.hidden).map(m => `<div class="cx-tip"><i>${moveIcon(cls, m)}</i>
            <div><b>${esc(m.title)} <em>${moveStats(m)}</em></b><p>${esc(moveHint(m))}</p></div>
          </div>`).join('')}
        </details>`).join('');
  } else if (tab === 'keys') {
    const groups = [...new Set(Keys.ACTIONS.map(a => a.group))];
    body = `<p class="cx-lead">Your keys right now. Change any of them in Settings, on the Keys page.</p><div class="cx-keys">${groups.map(gr => `<div><h4>${esc(gr)}</h4>${Keys.ACTIONS.filter(a => a.group === gr).map(a => `<div class="cx-key"><span>${esc(a.label)}</span><i>${Keys.keysOf(a.id).map(k => `<kbd>${esc(Keys.pretty(k))}</kbd>`).join('') || '<em>none</em>'}</i></div>`).join('')}</div>`).join('')}
      <div><h4>Always</h4>${Keys.FIXED.map(([what, ks, note]) => `<div class="cx-key"><span>${esc(what)}${note ? `<small>${esc(note)}</small>` : ''}</span><i>${ks.map(k => `<kbd>${esc(k)}</kbd>`).join('')}</i></div>`).join('')}</div></div>`;
  } else body = RULES.map(([k, v]) => `<div class="cx-rule"><b>${esc(k)}</b><p>${v}</p></div>`).join('');
  codex.innerHTML = `<div class="cx-tabs" role="tablist">${tabs.map(([id, label]) => `<b data-cx="${id}" role="tab" tabindex="0" aria-selected="${tab === id}" class="${tab === id ? 'on' : ''}">${label}</b>`).join('')}</div><div class="cx-body">${body}</div>`;
  if (tab === 'legends') showLegend(selectedLegend);
}
export const state = () => ({ enabled: enabled(), current: current(), seen: seenIds(), total: TOPICS.length, tab });
