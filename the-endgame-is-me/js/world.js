// The Endgame is Me: the whole simulation (the boss, the patrol path, the parties, the director, the store). No DOM, so it runs headless.
// One unit is one pixel: the arena is the 320×180 screen.

import * as P from './props.js';
import { updateSmoke } from './smoke.js';
import { tally } from './tally.js';
import { achieve, bump } from './achievements.js';
import { LEVELS, SECRET, levelFor, lastLevel } from './levels/index.js';

export const W = 320, H = 180;   // the screen; a level's world can be bigger and scrolls (g.map.w, g.map.h)
export const LANE = 11;        // half-width of the patrol path
export const LEASH = 60;       // farther than this from the path and you evade
export const ROCK_R = 4;       // the rocks are solid
export const TOUCH = 17;       // close enough to a rock to count as touching it
export const ARENA = { x0: 5, y0: 16, x1: W - 5, y1: H - 20 };
export const BOSS_HP = 4000, BOSS_SPEED = 23, BOSS_R = 10;
export const MULT_STEP = 0.25, MULT_MAX = 5;
export const RAID_LAPS = 10, FINAL_LAPS = 20;   // a 25-man comes at lap 10, the 40-man at lap 20
export const SLOT_KEYS = ['LMB', 'RMB', 'Q', 'E', 'R'];   // what the HUD calls each slot; controls.js rewrites these and KEY_HINT to follow the bindings
export const KEY_HINT = { space: 'SPC', shake: 'SPACE' };

// base numbers; g.abil holds this run's copy with upgrades applied
export const ABIL = {
  swipe:  { cd: 0.7,  wind: 0.22, dur: 0.14, move: 0.55, range: 28, arc: 2.0, dmg: 110, kb: 16 },
  stomp:  { cd: 4.5,  wind: 0.85, dur: 0.2,  move: 0,    range: 37, dmg: 190, kb: 30 },
  breath: { cd: 9,    wind: 0.45, dur: 1.7,  move: 0.3,  range: 74, arc: 0.8, dmg: 40, dps: 95 },
  roar:   { cd: 16,   wind: 0.35, dur: 0.45, move: 0,    range: 92, fear: 3.2 },
  shake:  { cd: 0.32, wind: 0,    dur: 0.3,  move: 0,    range: 16, kb: 12 },
  tail:   { cd: 3.2,  wind: 0.3,  dur: 0.16, move: 0.4,  range: 28, arc: 2.3, dmg: 120, kb: 26, back: true },
  summon: { cd: 18,   wind: 0.5,  dur: 0.3,  move: 0 },
  beam:   { cd: 14,   wind: 0.9,  dur: 1.4,  move: 0,    range: 170, width: 5, dps: 260 },
  ice:    { cd: 12,   wind: 0.3,  dur: 0.2,  move: 0.3,  range: 42, life: 7 },
  charge: { cd: 8,    wind: 0.35, dur: 4,    move: 0,    range: 52, width: 11, dmg: 150, kb: 20, speed: 150, stun: 1.6 },
  haste:  { cd: 15,   wind: 0,    dur: 0.1,  move: 1,    time: 4, boost: 0.8 },
};

// the store's catalogue. Four abilities come free; the rest are bought with points between maps.
export const ABILITIES = [
  { id: 'swipe', name: 'Swipe', start: true, desc: 'Claw a wide arc in front of you. Hold the button to keep swiping.',
    ups: ['+30% damage, longer reach', '+30% damage, longer reach', 'Longer reach. Two quick swipes per cast, each three quarters of the damage in three quarters of the time'] },
  { id: 'stomp', name: 'Stomp', start: true, desc: 'Slam the ground and hit everyone around you.',
    ups: ['+30% damage, 12% wider', '+30% damage, 12% wider', '12% wider. Two quick stomps per cast, each three quarters of the damage in three quarters of the time'] },
  { id: 'breath', name: 'Fire Breath', start: true, desc: 'A cone of fire that leaves the ground burning.',
    ups: ['+30% damage, 15% farther', '+30% damage, 15% farther', '+30% damage, 15% farther, and five fireballs that roll out past the flames, hit hardest up close and crack stone'] },
  { id: 'roar', name: 'Roar', start: true, space: true, desc: 'Everyone nearby runs away screaming. Always on Space, which shakes your fur instead while somebody is in it.',
    ups: ['15% farther, fear lasts longer', '15% farther, fear lasts longer', '15% farther, fear lasts longer, and everyone is stunned for a second before they run'] },
  { id: 'summon', name: 'Call Adds', cost: 12000, desc: 'Summon two Gnashers: melee adds that run down heroes and bite.',
    ups: ['Casters instead: four Spitters, ten hard spits each (straight, and anyone in the way gets it), every one leaving a pool of poison', 'A Necromancer instead, who raises dead heroes as skeletons'], upCost: [25000, 40000] },
  { id: 'beam', name: 'Lightning Beam', cost: 20000, desc: 'Charge up, then fire a huge beam of lightning across the map. Steer it with the mouse.',
    ups: ['+35% damage, 20% longer', '+35% damage, 20% longer', '+35% damage, 20% longer, and a column as wide as the beam down each side of it at half damage'] },
  { id: 'ice', name: 'Ice Floor', cost: 10000, desc: 'Coat the ground around you in ice. Heroes on it slow to a shuffle.',
    ups: ['25% wider, lasts 2 s longer', '25% wider, lasts 2 s longer', '25% wider, lasts 2 s longer, roots everyone caught under it for a second, and slows them 25% more'] },
  { id: 'charge', name: 'Stun Charge', cost: 12000, desc: 'Lunge forward, stunning everyone you hit, then back up to where you started, hitting them again on the way.',
    ups: ['+30% damage, 20% farther, longer stun', '+30% damage, 20% farther, longer stun', '+30% damage, 20% farther, longer stun. You trample whoever is underfoot, then leap back and land with a free Stomp'] },
  { id: 'haste', name: 'Zoomies', cost: 8000, desc: 'Run 80% faster for a few seconds. More path, more points.', up: 'Lasts 1.5 s longer, 20% faster' },
  { id: 'tail', name: 'Tail Sweep', cost: 9000, desc: 'Sweep your tail through everyone standing behind you, twice. It reaches half as far again as Swipe.',
    ups: ['+30% damage', '+30% damage', '+30% damage, and a third sweep'] },
  { id: 'fur', name: 'Thicker Fur', passive: true, cost: 6000, desc: 'Not an ability. +25% max health, permanently.', up: '+25% max health' },
];
const UP_COST = [16000, 24000, 38000];

// What each ability's last level adds on top of its numbers (applyLevels switches these on).
// The fully grown Fire Breath coughs up a stream of fireballs. They leave the mouth at v0 and lose speed (drag, per
// second), so they roll out past the end of the cone; they are solid to each other, hurt most point blank (dmg, down to
// dmg * far at farAt px from where they were spat), chip stone (dmg * stone), hiss into steam in water, and last life s.
export const BALL = { n: 5, gap: 0.2, v0: 110, drag: 0.8, r: 3, dmg: 90, far: 0.25, farAt: 130, stone: 2, life: 4, steam: 2 };
export const TWICE = 0.75;        // Stomp and Swipe at their last level: this much damage, knockback and cast time, twice over
export const TAIL_REACH = 1.5;    // Tail Sweep reaches this many times as far as Swipe does
export const BEAM_SIDE = 0.5;     // the Lightning Beam's side columns do this much of its damage
export const ROAR_BACK = 1;       // once he is shaken off, Space is Roar again but waits this long
export const ROAR_STUN = 1;       // the last Roar stuns for this long before anybody runs
export const ICE_ROOT = 1, ICE_SLOW = 0.4, ICE_DEEP = 0.75;   // rooted this long; speed on ice; and on the last level's ice, that again

// how the boss looks, part by part, and what marks the rock you are walking to. A new run starts on option 0 of
// everything; look.fur is a '#rrggbb' colour, null for the natural brown, and look.cow paints the fur white with
// spots of that colour. Booper, Short Horns and Switch (and Cow Skin) only show once the Minotaur is beaten (save.js
// hasCow); appearance.js keeps them out of a locked profile's look.
export const LOOKS = {
  head: ['Snout', 'Cyclops', 'Croc snout', 'Turtle beak', 'Bird beak', 'Booper'],
  horns: ['Bull horns', 'Ram curls', 'Antlers', 'No horns', 'Short Horns'],
  neck: ['Bare', 'Lion mane', 'Spiked collar', 'Long neck', 'Frill'],
  back: ['Shag', 'Dorsal plates', 'Shell', 'Mushrooms', 'Bat wings'],
  tail: ['Tuft', 'Club', 'Stinger', 'Whip', 'Fox brush', 'Switch'],
  limbs: ['Claws', 'Hooves', 'Talons', 'Tentacles'],
  legs: ['Four legs', 'Six legs', 'Eight legs', 'None'],
  marker: ['Sparkles', 'Black hole', 'TomTom arrow', 'Victim on a cross', 'Disco ball'],
};

export const ADDS = {
  gnasher:  { name: 'GNASHER', hp: 160, r: 2.5, spd: 36, dmg: 26, rate: 0.8, reach: 4, sense: 80 },
  // spits: how many it has in it; life: [shortest, longest] seconds it lasts (whichever runs out first). Its spit flies
  // straight and unguided, aimed where the target was, and hits whatever it meets first bar the boss (fly: its reach)
  spitter:  { name: 'SPITTER', hp: 140, r: 3, spd: 0, dmg: 110, rate: 1.5, reach: 70, sense: 70, poison: { r: 12, dps: 14, t: 4 }, spits: 10, life: [15, 25], fly: 95 },
  necro:    { name: 'NECROMANCER', hp: 220, r: 3, spd: 26, dmg: 22, rate: 2.0, reach: 70, sense: 70 },
  skeleton: { name: 'SKELETON', hp: 80, r: 2, spd: 30, dmg: 14, rate: 0.9, reach: 4, sense: 70 },   // a dead civilian
  // what a necromancer makes of a dead hero, by the hero's role
  skel_tank:   { name: 'BONE TANK', hp: 340, r: 2, spd: 26, dmg: 12, rate: 1.0, reach: 4, sense: 70 },
  skel_melee:  { name: 'BONE BLADE', hp: 190, r: 2, spd: 31, dmg: 26, rate: 0.8, reach: 4, sense: 70 },
  skel_caster: { name: 'BONE MAGE', hp: 45, r: 2, spd: 26, dmg: 32, rate: 1.4, reach: 62, sense: 75 },
  skel_healer: { name: 'BONE PRIEST', hp: 60, r: 2, spd: 26, dmg: 0, heal: 30, rate: 1.5, reach: 40, sense: 0 },
  skel_rider:  { name: 'BONE GUY', hp: 110, r: 2, spd: 30, dmg: 0, rate: 1, reach: 4, sense: 120 },
  skel_king:   { name: 'BONE KING', hp: 60, r: 2, spd: 22, dmg: 0, rate: 1, reach: 0, sense: 0 },
};
const MAX_ADDS = 8;
// necromancers: at most three, two skeletons each. A raise charge comes back every 5 s, two at most, none to start.
export const MAX_NECROS = 3, NECRO_SKELS = 2, NECRO_CHARGES = 2, NECRO_CHARGE_T = 5, NECRO_RANGE = 90;
export const SOUL = { dmg: 24, heal: 36, rate: 2.0, range: 70 };   // the soul steal, once both skeletons are up
export const WARD_MAX = 0.1;                                       // the bone priests' ward: this much of max health
// the Weird Guy's skeleton: a run-up, then a leap that kills. It wants RUN.ideal px of room and needs RUN.min.
export const RUN = { v0: 18, acc: 130, top: 120, kill: 80, min: 38, ideal: 46, leap: 13, leapT: 0.22, clump: 9, turn: 0.9, rest: 0.9 };
export const TRAMPLE = { tank: 0.5, cd: 0.8, cone: 0.35 };          // being run over: tanks lose half their health, the rest die
const SKEL_OF = { tank: 'skel_tank', melee: 'skel_melee', ranged: 'skel_caster', healer: 'skel_healer', rider: 'skel_rider', king: 'skel_king' };
// the levels bring their own scenery, animals and adds
for (const L of LEVELS) { P.registerKinds(L.kinds, L.critters); Object.assign(ADDS, L.adds || {}); }

export const CLASS = {
  warrior:   { role: 'tank',   col: 'steel',  hp: 460, spd: 25, dmg: 14, rate: 1.2 },
  priest:    { role: 'healer', col: 'white',  hp: 70,  spd: 26, heal: 34, rate: 1.7 },
  druid:     { role: 'healer', col: 'orange', hp: 80,  spd: 26, heal: 28, rate: 1.5 },
  rogue:     { role: 'melee',  col: 'yellow', hp: 85,  spd: 28, dmg: 7,  rate: 0.9 },
  berserker: { role: 'melee',  col: 'red',    hp: 95,  spd: 27, dmg: 8,  rate: 1.1 },
  paladin:   { role: 'melee',  col: 'pink',   hp: 120, spd: 25, dmg: 7,  rate: 1.1 },
  mage:      { role: 'ranged', col: 'blue',   hp: 70,  spd: 26, dmg: 13, rate: 1.8, bolt: 'frost' },
  warlock:   { role: 'ranged', col: 'purple', hp: 75,  spd: 25, dmg: 12, rate: 1.6, bolt: 'shadow' },
  hunter:    { role: 'ranged', col: 'green',  hp: 80,  spd: 27, dmg: 9,  rate: 1.3, bolt: 'arrow' },
  pet:       { role: 'pet',    col: 'brown',  hp: 40,  spd: 40, dmg: 2,  rate: 0.9, pet: true },
  // a warlock's pet: a voidwalker that brawls, or an imp that throws fire
  voidwalker: { role: 'pet',   col: 'blue',   hp: 70,  spd: 30, dmg: 3,  rate: 1.0, pet: true },
  imp:       { role: 'ranged', col: 'orange', hp: 30,  spd: 30, dmg: 6,  rate: 1.4, bolt: 'fireball', pet: true },
  rider:     { role: 'rider',  col: 'tan',    hp: 100, spd: 30, dmg: 100, rate: 1.1 },
  king:      { role: 'king',   col: 'gold',   hp: 30,  spd: 14 },   // castle.js: shiny, slow, crunchy
};

const SKILL = {
  raid:    { react: 0.24, dodge: 0.88, fire: 0.06 },
  dungeon: { react: 0.55, dodge: 0.6,  fire: 0.3 },
  rider:   { react: 0.22, dodge: 0.85, fire: 0 },
};
const PTS = { raid: 30, dungeon: 60, pet: 10, rider: 1500 };
const WIPE = { raid: 3000, dungeon: 400, final: 8000 };
const ENGAGE_R = 80;
const SIGIL = { x: -4, y: 0 };   // the weak spot on the boss's back, in boss-local pixels (x points at the head)
const HORSE_SPD = 64;

export const THEMES = [
  { id: 'clearing', name: 'THE CLEARING' }, { id: 'autumn', name: 'THE AUTUMN WOOD' },
  { id: 'ash', name: 'THE ASHLANDS' }, { id: 'snow', name: 'THE SNOWFIELD' },
];

// New Game+: per round, heroes get this much more health and damage, and turn up this much more often
export const NG_HP = 0.6, NG_HIT = 0.4, NG_PACE = 0.25;

export const BOSS_NAMES = ['GORMUND THE UNBOTHERED', 'OLD BRISTLES', 'GRUBB, WARDEN OF TWO ROCKS', 'HAROLD',
  'MORVAK THE AMBLING', 'THE PACING ONE', 'BIG LOUIS', 'UNGOR, WHO WALKS', 'MIKE', 'USIDORE THE BLUE',
  'SPRUCE BRINGSTEEN', 'HOGG', 'ZA JOY', 'CONNECTICUT YANKEE', 'NICKY LUCIFER', 'VITODON', 'SCICHAEL MOTT', 'SWAN RONSON',
  'BONTGOMERY MURNS', 'SNRUB', 'SANDY AMBERG', 'ALLORY MARCHER',
  'RORDON GAMSAY', 'SHWIGHT DRUTE', 'HABBA THE JUTT', 'MACKENZIE', 'GLURMO', 'JERRY', 'CHRIS', 'GARY'];

// what the heroes say. Bubbles are 3×5 font, so keep each line short.
const BARK = {
  raidIdle: ['HEALERS READY?', 'BUFFS PLS', 'DONT PULL', 'WHO HAS FOOD', 'ONE SEC DOG', 'READY CHECK', 'AFK 1 MIN', 'IS IT TANK SWAP?',
    'INV PLS', 'SUMMON PLS', 'LOOT RULES?', 'DKP OR ROLLS', 'LINK THE GUIDE', 'MOM SAYS DINNER', 'IS THIS TRASH?', 'WHO PULLS', 'DISCORD UP?',
    'PUSH TO TALK PLS', 'WHOS BREATHING', 'MUTE YOUR MIC', 'RES THE HUNTER', 'GEAR CHECK', 'IM ONLY 2K GS', 'FLASKS ON'],
  raidFight: ['DPS!!', 'HEAL TANK', 'PUMP', 'NICE', 'KEEP DPS', 'STAY BEHIND', 'LUST?', 'WE GOT THIS', 'DONT PANIC', 'MELEE BEHIND',
    'POP CDS', 'PARSE CHECK', 'IM OOM', 'HEALZ', 'TANK DIED???', 'WHO IS ON ADDS', 'STOP TAKING AGGRO', 'SEND IT', 'BOP IT',
    'HUNTER WHY', 'TOP METER LOL', 'SOAK IT', 'CLIP THAT', 'FOCUS', 'HOLD THREAT', 'ROTATION', 'GREED ROLL'],
  stomp: ['SPREAD!', 'MOVE OUT', 'OUT OUT OUT', 'STOMP!'],
  frontal: ['FRONTAL!', 'DODGE', 'BREATH!', 'SIDESTEP'],
  beam: ['BEAM!!', 'LOS IT!', 'GET BEHIND', 'WHAT IS THAT', 'GODZILLA??'],
  roar: ['FEAR!', 'AAAA', 'NOT AGAIN', 'TREMOR?'],
  fire: ['ITS WARM', 'LOL', 'IM FINE', 'OOPS', 'THIS IS FINE'],
  ice: ['ICE!', 'CANT MOVE', 'SLIPPY', 'MY KNEES', 'SNARED'],
  adds: ['ADDS!', 'SWITCH TO ADDS', 'KILL THE ADDS', 'ADDS ADDS ADDS', 'WHO IS ON ADDS', 'AOE THEM', 'IGNORE ADDS', 'PET TANK ADDS'],
  execute: ['EXECUTE PHASE', 'ALMOST DEAD', 'DONT DIE NOW', 'BURN IT', 'POP EVERYTHING', 'LAST PHASE?', 'IT HAS 10%'],
  died: ['REZ PLS', 'LAG', 'WTF', 'RIP', 'I WAS MOVING', 'REZ?', 'TANK??', 'MY CAT', 'HEALS??', 'UNLUCKY', 'BUGGED',
    'I WAS AFK', 'NO HEALS', 'GG', 'SPIRIT REZ?', 'CORPSE RUN', 'NERF IT', 'MY PING'],
  pull: ['WHO PULLED', 'WTF', 'GO GO GO', 'PULLED!', 'OK WE GO', 'LEEROY?', 'SOMEONE PULLED', 'BRUH'],
  evade: ['EVADE BUG?', 'IT RESET LOL', 'KITE IT BACK', 'LEASHED', 'REALLY?', 'EXPLOIT??', 'REPORTED'],
  flee: ['WIPE IT!', 'RUN!', 'RUN OUT', 'RELEASE?', 'ABANDON', 'SAVE REPAIRS'],
  dance: ['GG', 'EZ', 'LOOT!', 'NEED', '/DANCE', 'GZ', 'FUR IS MINE', 'ROLL NEED', 'FIRST TRY', 'SCREENSHOT', 'GIT GUD'],
  dungeonIdle: ['GOGO', 'PULL?', 'MANA', 'K', 'WAIT', 'ONE MORE', 'LOL', 'LFG', 'NEED TANK', 'SPEEDRUN?', 'SKIP TRASH?',
    'FIRST TIME BTW', 'SWEATY', 'WHO IS LEADER', 'R U A BOT', 'GG EZ', 'KEYS?', 'NEW HERE'],
  dungeonFight: ['TANK??', 'HEAL PLS', 'LOL', 'OMG', 'SRY', 'AGGRO', 'OOM', 'NICE', 'HEALER WHY', 'KICK HUNTER', 'GIT GUD',
    'RIP BOZO', 'NERF THIS', 'PATCH WHEN', 'ITS BUGGED', 'L', 'RATIO', 'SKILL ISSUE', 'TOUCH GRASS', 'COPE', 'MAIN CHARACTER'],
  pet: ['PET!!!', 'HUNTER WTF', 'PET PULLED', 'SORRY PET', 'TURN PET OFF', 'GROWL OFF PLS'],
  logoff: ['BRB', 'GTG', 'LOGGING', 'NOPE', 'CYA', 'BEDTIME', 'WORK TMRW', 'DC'],
  reset: ['BACK TO POSTS', 'LEASH IT', 'RESET', 'HOLD THE TOWER', 'NOT OUR JOB', 'GUARD DUTY'],
  king: ['GUARDS!', 'NOT THE FACE', 'I AM THE KING', 'SOMEONE DO SOMETHING', 'MY ARMOUR!', 'I PAY YOU PEOPLE', 'PROTECT ME'],
  wreckThoughts: ['SMASH.', 'VENGEANCE...', 'MINE NOW', 'NO MORE ROCKS', '*SNIFF* SMOKE', 'WHO BUILT THIS', 'TOO MANY HOUSES', 'HM. FLAMMABLE', 'THEY STARTED IT',
    'CRUNCHY', 'THAT WAS LOAD BEARING', 'NEXT.', 'RENOVATING', 'I AM THE ZONING BOARD', 'YOU BUILT IT WRONG', 'MORE.', 'TIMBERRR', 'SMELLS LIKE BREAD',
    'OOPS. NOT SORRY', 'FEELING BETTER', 'ROCKS WERE NICER', 'PROPERTY VALUES: DOWN', 'WHO NEEDS ROOFS', 'STOMP STOMP', 'THIS ONE NEXT',
    'MY ROCKS. MY RULES', 'WHAT IS A TAX', 'HAH. SPLINTERS', 'TOO TIDY', 'REDECORATING', 'NOBODY ASKED ME', 'FIRE IS PRETTY'],
  thoughts: ['HM.', '*SNIFF*', 'NICE ROCK', 'OTHER ROCK', 'PATROL...', 'WHERE WAS I', 'THIS WAY', 'NO, THIS WAY', 'GOOD PATH', '...',
    'ROCK. ROCK.', 'LEFT FOOT. RIGHT FOOT.', 'IS THAT A BIRD', 'ITCHY', 'NICE DAY FOR IT', 'STILL WALKING', 'GOOD ROCK', 'BEST ROCK',
    'DONT STEP ON IT', 'SO MANY STEPS', 'HUMANS AGAIN?', 'I KNOW THIS TREE', 'WAS THAT A HERO', 'COUNT THE STEPS', 'BACK AND FORTH',
    'ROCKS NEVER LEAVE', 'HMM. GRASS', 'SMELLS LIKE RAIN', 'I LIKE IT HERE', 'MY PATH', 'ONE MORE LAP'],
  fightThoughts: ['TINY STABS', 'STOP POKING', 'RUDE.', 'SHOO', 'GET OFF', 'YOU AGAIN', 'NOT THE FUR', 'HEALERS FIRST', 'SO MANY HATS',
    'I SEE YOU, HUNTER', 'LOOT? NO.', 'TANK IS MINE', 'GO HOME', 'TICKLES', 'WHO PULLED ME', 'MY TURN', 'OW. OW.', 'ENRAGE? MAYBE'],
};

const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const turnToward = (a, target, max) => a + clamp(angDiff(target, a), -max, max);
function mulberry32(a) {
  const next = function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  next.rngState = () => a;   // so a save can carry the dice
  return next;
}
export const makeRng = mulberry32;
const pick = (g, arr) => arr[Math.floor(g.rng() * arr.length)];

let AR = ARENA;              // this level's walkable bounds, in world pixels
const V = { x: 0, y: 0 };    // the camera: the screen's top-left corner, in world pixels
function syncView(g) { AR = g.map.arena; V.x = g.cam.x; V.y = g.cam.y; }

// ---------------------------------------------------------------------------------------------- maps

// Map 1 is the short straight path. Every map after it puts the rocks somewhere new and joins them with a longer,
// wigglier path. The path is a polyline sampled every ~2 px, plus a distance field so anything can ask "how far
// am I from the path" in one lookup.
export function makeMap(n, rng) {
  let A, B, ctrl;
  if (n === 1) {
    A = { x: 92, y: 98 }; B = { x: 228, y: 98 };
    ctrl = [A, B];
  } else {
    A = { x: 38 + rng() * 22, y: 48 + rng() * 90 };
    B = { x: W - 38 - rng() * 22, y: 48 + rng() * 90 };
    if (rng() < 0.5) [A, B] = [B, A];
    const k = Math.min(7, n + 1), amp = Math.min(54, 18 + n * 9);
    ctrl = [A];
    for (let i = 1; i <= k; i++) {
      const t = i / (k + 1);
      const x = A.x + (B.x - A.x) * t + (rng() - 0.5) * 16;
      const y = 98 + (i % 2 ? -1 : 1) * (amp * (0.6 + rng() * 0.4)) + (rng() - 0.5) * 12;
      ctrl.push({ x, y: clamp(y, x < 110 ? 44 : 36, 144) });
    }
    ctrl.push(B);
  }
  // Catmull-Rom through the control points
  const pts = [];
  const P = i => ctrl[clamp(i, 0, ctrl.length - 1)];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const steps = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  pts.push({ x: B.x, y: B.y });
  let len = 0;
  pts.forEach((p, i) => { if (i) len += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.s = len; });
  const df = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = Infinity;
    for (let i = 0; i < pts.length; i += 2) { const dx = x + 0.5 - pts[i].x, dy = y + 0.5 - pts[i].y, d = dx * dx + dy * dy; if (d < m) m = d; }
    df[y * W + x] = Math.sqrt(m);
  }
  return { n, theme: THEMES[(n - 1) % THEMES.length], A, B, pts, len, df, seed: Math.floor(rng() * 1e9) };
}

export function pathDist(m, x, y) { return m.df[clamp(Math.round(y - 0.5), 0, H - 1) * W + clamp(Math.round(x - 0.5), 0, W - 1)]; }
export function pathNearest(m, x, y) {
  let best = m.pts[0], bd = Infinity;
  for (const p of m.pts) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
function pathAt(m, s) {
  const p = m.pts.find(q => q.s >= s) || m.pts[m.pts.length - 1];
  const i = m.pts.indexOf(p), q = m.pts[Math.min(m.pts.length - 1, i + 1)];
  return { x: p.x, y: p.y, face: Math.atan2(q.y - p.y, q.x - p.x) };
}
export const destRock = g => g.lastMark === 'A' ? g.map.B : g.map.A;

// ---------------------------------------------------------------------------------------------- a new run

export function createGame(seed = (Math.random() * 2 ** 32) >>> 0, look) {
  const rng = mulberry32(seed);
  const g = {
    seed, rng, t: 0, map: null, cam: { x: 0, y: 0 },
    boss: {
      x: 0, y: 0, face: 0, r: BOSS_R, hp: BOSS_HP, maxhp: BOSS_HP, act: null, queue: null,
      cd: Object.fromEntries(Object.keys(ABIL).map(k => [k, 0])), walk: 0, moving: false, evade: null, taunt: null,
      flash: 0, dead: false, deadT: 0, calmT: 99, haste: 0, name: BOSS_NAMES[Math.floor(rng() * BOSS_NAMES.length)],
      // arrows: stuck in the hide; pinned: a ballista bolt holding it down; stunT/slowT: the Minotaur's charge and roar;
      // carry: a lump of rubble in its mouth; z: height off the ground during a hop or a level entrance
      arrows: [], pinned: 0, stunT: 0, slowT: 0, carry: null, z: 0,
    },
    units: [], parties: [], corpses: [], ghosts: [], fires: [], ice: [], bolts: [], parts: [], texts: [], barks: [], rings: [], adds: [],
    balls: [], steam: [],     // the last Fire Breath's fireballs, and the steam they make of water
    drains: [], shots: [], stuck: [], craters: [], loot: [],   // loot: what a dead boss drops   // warlock beams; arrows and ballista bolts off the walls; mud craters
    props: [], critters: [], ashes: [], water: null, chaos: 0, vengeT: 0, won: false, winT: 0,
    abil: null, owned: new Set(ABILITIES.filter(a => a.start).map(a => a.id)), lvl: {},
    slots: ['swipe', 'breath', 'stomp', null, null],   // Roar is not in here: it lives on Space
    look: { head: 0, horns: 0, neck: 0, back: 0, tail: 0, limbs: 0, legs: 0, marker: 0, fur: null, ...look },
    ng: 0,                    // New Game+ round: 0 the first time through
    score: 0, points: 0, spent: 0, mult: 1, laps: 0, lapsMap: 0, kills: 0, summoned: 0, maps: 0,
    wipes: { raid: 0, dungeon: 0, rider: 0, final: 0 }, escaped: 0, patrolDist: 0,
    lastMark: 'A', onPatrol: false, offLane: 0,
    banner: null, thought: null, thoughtT: 4, clear: null, store: false,
    dir: { next: 8, n: 0, lastRaid: -999, raids: 0, final: false },
    blame: { raid: 0, dungeon: 0, rider: 0 }, // recent damage by party type, for the game over line
    events: [], shake: 0, over: false, nextId: 1,
  };
  applyLevels(g);
  loadLevel(g, 1);
  return g;
}

function placeBoss(g) {
  const m = g.map;
  const p = m.mode === 'patrol' ? pathAt(m, Math.min(26, m.len * 0.15)) : m.start;
  Object.assign(g.boss, { x: p.x, y: p.y, face: p.face || 0, hopT: 0, z: 0 });
}

const ARRAYS = ['units', 'parties', 'corpses', 'ghosts', 'fires', 'ice', 'bolts', 'parts', 'texts', 'barks', 'rings', 'adds', 'balls', 'steam', 'props', 'critters', 'ashes', 'drains', 'shots', 'stuck', 'craters', 'loot'];

// Brings a run from an older save up to date (safe to call on any run, any number of times): footprints are gone,
// fireballs and steam exist, and Roar has moved out of the five slots onto Space.
export function migrate(g) {
  if (!g.balls) g.balls = [];
  if (!g.steam) g.steam = [];
  g.drains ||= []; g.shots ||= []; g.stuck ||= []; g.craters ||= [];
  g.shots = g.shots.filter(o => o.z != null);   // (shots from before they flew in arcs)
  for (const c of g.critters) if (c.kind === 'wl_cow') c.kind = 'evil_cow';
  g.boss.arrows ||= [];
  if (g.steps) delete g.steps;
  g.owned.add('roar');
  for (let i = 0; i < g.slots.length; i++) if (g.slots[i] === 'roar') g.slots[i] = null;
  if (g.boss.cd.roar == null) g.boss.cd.roar = 0;
  if (g.abil && g.abil.swipe.hits == null) applyLevels(g);   // numbers from before the last levels did anything new
  return g;
}

// builds level n: its map, its scenery and animals, and an empty field
function loadLevel(g, n, Lover) {
  const L = Lover || levelFor(n);
  for (const k of ARRAYS) g[k] = [];
  g.water = null; g.pgrid = null; g.chaos = 0; g.vengeT = 0;
  g.boss.ward = 0;
  const m = L.mode === 'patrol' ? makeMap(n, g.rng) : { w: W, h: H, scroll: 'none', ...L.build(g, g.rng, P) };
  Object.assign(m, { n, level: L, mode: L.mode, name: L.name, theme: { id: L.id, name: L.name } });
  m.w ||= W; m.h ||= H; m.scroll ||= 'none';
  m.arena = { x0: 5, y0: 16, x1: m.w - 5, y1: m.h - 20 };
  // Chaos 100% means wrecking a bit over half of what there is to wreck
  let total = 0;
  for (const p of g.props) total += P.KINDS[p.kind].value.chaos;
  for (const c of g.critters) total += P.CRITTERS[c.kind].value.chaos;
  m.chaosNeed = Math.max(1, total * (L.chaosK ?? 0.55));   // (a level can ask for a different share: chaosK)
  if (m.wrapW) m.arena.x1 = Infinity;   // (and x0 opens once the first lap is done: the level says when)
  if (m.wrapH) Object.assign(m.arena, { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity });
  g.map = m;
  g.levelT0 = g.t;
  g.lull = false; g.scene = null; g.shotCd = null;
  placeBoss(g);
  // a level that walks the boss on: it starts at m.enter and is walked to its start before control comes back
  g.entering = null;
  if (m.enter) { const b = g.boss; g.entering = { x: b.x, y: b.y }; b.x = m.enter.x; b.y = m.enter.y; b.face = Math.atan2(g.entering.y - b.y, g.entering.x - b.x); }
  updateCam(g, 0, true);
  syncView(g);
}

// the camera follows the boss along whichever axis the level scrolls
function updateCam(g, dt, snap) {
  if (g.walkoff && !snap) return;   // the camera stays put and watches you go
  const m = g.map, b = g.boss;
  const tx = m.wrapW ? Math.max(m.looped ? -Infinity : 0, b.x - W / 2) : m.scroll === 'x' || m.scroll === 'xy' ? clamp(b.x - W / 2, 0, m.w - W) : 0;
  const ty = m.wrapH ? b.y - H / 2 - 8 : m.scroll === 'y' || m.scroll === 'xy' ? clamp(b.y - H / 2 - 8, 0, m.h - H) : 0;
  const k = snap ? 1 : 1 - Math.exp(-6 * dt);
  g.cam.x += (tx - g.cam.x) * k; g.cam.y += (ty - g.cam.y) * k;
}

// called when the store closes: the next level, a fresh boss (same upgrades)
// (L: a level to go to that isn't next in the campaign, the secret one; o: { label, banner: [s, sub] | null, drop })
export function nextMap(g, L = null, o = {}) {
  const n = L ? g.map.n : g.map.n + 1;
  const b = g.boss;
  // health carries over from the level before (the Hoard sells it back: healBoss)
  Object.assign(b, { act: null, queue: null, evade: null, taunt: null, haste: 0, flash: 0, hp: clamp(b.hp, 1, b.maxhp), calmT: 99, pinned: 0, stunT: 0, slowT: 0, carry: null, arrows: [], z: 0 });
  for (const k in b.cd) b.cd[k] = 0;
  Object.assign(g, { lastMark: 'A', lapsMap: 0, clear: null, store: false, offLane: 0, mult: 1, walkoff: null });
  g.viaPortal = !L && !!o.drop;   // (up out of the secret level, through the Minotaur's vortex)
  loadLevel(g, n, L);
  if (o.label) g.map.label = o.label;
  g.dir = { next: g.t + 8, n: 0, lastRaid: g.t, raids: 0, final: false };
  if (o.banner !== null) banner(g, ...(o.banner || [`LEVEL ${n}: ${g.map.level.name}`, g.map.level.sub || '']), 4);
  if (o.drop) { g.entering = { drop: true }; b.z = 90; }
  g.events.push('newmap', 'stage');
}
export const isLastLevel = g => g.map.n >= lastLevel();
// tests only: drop straight into level n (past the last one: the secret level, entered from level 5)
export function jumpToLevel(g, n) {
  g.store = true;
  g.jumped = true;   // (Hatched Perfect wants the whole run from the start)
  if (n > lastLevel()) { g.map.n = 5; nextMap(g, SECRET, { label: '??', drop: true }); return; }
  g.map.n = n - 1; nextMap(g);
}

// ---------------------------------------------------------------------------------------------- the step

// input: { mx, my (aim, arena px), ax, ay (move, -1..1), press: {slot0..slot4, space, shake, hop} (edges), hold: {slot0} }
// press.space is the Space key: Roar, or Shake while somebody is in your fur. press.shake is always a shake.
export function step(g, inp, dt) {
  if (g.store) return;
  if (!g.balls || g.steps || !g.shots) migrate(g);
  syncView(g);
  g.t += dt;
  g.shake = Math.max(0, g.shake - dt);
  stepHop(g, inp.press?.hop, dt);
  if (g.scene) sceneStep(g, dt);
  else updateBoss(g, inp, dt);
  wrapWorld(g);
  updateCam(g, dt);
  syncView(g);
  director(g, dt);
  P.updateProps(g, dt);
  g.map.level.update?.(g, dt, LAPI);
  for (const p of g.parties) updateParty(g, p, dt);
  for (const u of g.units) if (!u.dead) updateUnit(g, u, dt);
  for (const a of g.adds) if (!a.dead) updateAdd(g, a, dt);
  separate(g);
  updateBolts(g, dt);
  updatePoison(g, dt);
  updateBalls(g, dt);
  updateShots(g, dt);
  razeCheck(g, dt);
  iceCheck(g);
  updateFx(g, dt);
  updateSmoke(g, dt);
  g.units = g.units.filter(u => !u.dead && !u.gone);
  g.adds = g.adds.filter(a => !a.dead);
  g.parties = g.parties.filter(p => !p.done);
  for (const k in g.blame) g.blame[k] *= Math.exp(-dt / 8);
  updateLoot(g, dt);
  // (with heroes on screen to rez and roll, a few seconds longer before the card)
  if (g.boss.dead) {
    g.boss.deadT += dt;
    if (g.lootChat && g.lootChat.long == null) g.lootChat.long = g.units.some(u => !u.dead && !u.gone && visible(u)) ? 8 : 4;
    if (g.boss.deadT > (g.lootChat?.long ?? 4) && !g.over) { g.over = true; g.events.push('over'); }
  }
  if (g.won && !g.boss.dead) { g.winT += dt; if (g.winT > 6 && !g.wonSent) { g.wonSent = true; g.events.push('won'); } }
  if (g.clear && !g.boss.dead) {
    g.clear.t += dt;
    // after a walk-off the store opens a moment after you leave the top of the screen; heroes still running don't matter
    if (g.walkoff) { if (g.walkoff.off && (g.walkoff.offT = (g.walkoff.offT || 0) + dt) > 1) { g.store = true; g.maps++; g.events.push('store'); } }
    else if (g.clear.t > 4.5 && !g.units.some(u => !u.gone && u.x > V.x - 8 && u.x < V.x + W + 8 && u.y > V.y - 8 && u.y < V.y + H + 8) || g.clear.t > 9) {
      g.store = true; g.maps++;
      g.events.push('store');
    }
  }
}

export function addScore(g, n) { g.score += n; g.points += n; }

// from level 2 on, wrecking things feeds Vengeance (the multiplier) and Chaos (the progress meter)
function vengeance(g, v) {
  if (g.map.mode === 'patrol') return;
  g.mult = Math.min(MULT_MAX, g.mult + v);
  g.vengeT = 0;
  if (g.mult >= MULT_MAX) achieve(g, 'BURNING_RAGE');
}
function addChaos(g, c) {
  if (g.map.mode !== 'chaos') return;
  const before = g.chaos;
  g.chaos = Math.min(1.25, g.chaos + c / g.map.chaosNeed);
  if (before < 0.5 && g.chaos >= 0.5) text(g, g.boss.x, g.boss.y - 26, 'CHAOS 50%', 'gold', 1.6);
  if (before < 1 && g.chaos >= 1) text(g, g.boss.x, g.boss.y - 26, 'CHAOS 100%', 'gold', 1.6);
}
function sound(g, e) {
  const last = (g.sndT ||= {})[e];
  if (last != null && g.t - last < 0.06) return;
  g.sndT[e] = g.t;
  g.events.push(e);
}
P.setWorldApi({ addScore, text, part, hurt: (g, u, a) => hurt(g, u, a), sound, vengeance, chaos: addChaos, critterDown: (g, c) => critterDown(g, c) });

// what a level's own update() can do
const LAPI = {
  endLevel: (g, title, sub) => levelCleared(g, title, sub),
  win: g => winGame(g),
  banner: (g, s, sub, d) => banner(g, s, sub, d),
  text, part, addScore, vengeance, sound,
  spawnRaid: (g, size) => spawnRaid(g, size), spawnDungeon: g => spawnDungeon(g),
  addAdd: (g, kind, x, y) => spawnAdd(g, kind, x, y),
  hurtUnit: (g, u, a) => hurt(g, u, a), flee: g => sendHome(g),
  // the end of the City Wall and the city: control goes, the boss walks north through the hole (towards x) and off
  // the top of the screen taking no damage, the heroes run, and the store opens once it is gone. { x, title, sub }
  walkOff: (g, o) => walkOff(g, o),
  // heroes stationed somewhere (castle.js): { x, y, size: 5 | 25 | 40, power, hp, guard, spread, comp, pets }. hp: their
  // health as a multiple of a director-sent hero's of the same class on this level. comp: the
  // classes to use instead of a picked party; pets: false for none. They stand at
  // their posts until the boss comes within guard px of one of them (or they get hit), then fight to the end, however far
  // they are led (leash is no longer used). Returns the party.
  garrison: (g, o) => garrison(g, o),
  // a king: one unit in gold armour who never fights and keeps away from the boss near his post. Returns the unit.
  king: (g, o) => spawnKing(g, o),
  scatter: (g, p) => scatter(g, p),   // a party drops everything and runs for the edge
  scene: (g, kind, x, y) => startScene(g, kind, x, y),   // a cutscene: 'cow' or 'mino' (see SCENE)
  hurtBoss: (g, amt) => hurtBoss(g, amt, WALL_U),
  hurtCritter: (g, c, amt, cause) => P.hurtCritter(g, c, amt, cause),
  stunBoss: (g, t) => { const b = g.boss; b.stunT = Math.max(b.stunT || 0, t); b.act = null; b.queue = null; dropCarry(g); },
  slowBoss: (g, t) => { g.boss.slowT = Math.max(g.boss.slowT || 0, t); },
  bark: (g, u, s) => bark(g, u, s),
  alive: p => alive(p),
};

// ---------------------------------------------------------------------------------------------- boss

// Keep the feet off the ground for a short, steerable arc. Scripted drops own z separately.
const HOP_TIME = .55, HOP_HEIGHT = 7.5;
function stepHop(g, pressed, dt) {
  const b = g.boss;
  if (g.entering || (!pressed && !b.hopT)) return;
  if (b.dead || b.evade || b.pinned > 0 || b.stunT > 0 || g.walkoff || g.scene || g.won) {
    if (b.hopT) b.z = b.hopT = 0;
    return;
  }
  if (!b.hopT && (b.act?.kind === 'charge' || b.act?.kind === 'stomp')) return;
  b.hopT = (b.hopT || 0) + dt;
  if (b.hopT + 1e-8 >= HOP_TIME) {
    b.z = b.hopT = 0;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, x = Math.cos(a), y = Math.sin(a);
      part(g, b.x + x * 7, b.y + y * 5, x * 17, y * 12 - 3, .26, 'dust');
    }
  } else {
    const t = b.hopT / HOP_TIME;
    b.z = 4 * HOP_HEIGHT * t * (1 - t);
  }
}

function updateBoss(g, inp, dt) {
  const b = g.boss, m = g.map;
  if (b.dead) return;
  if (g.walkoff) { walkOffStep(g, dt); return; }
  for (const k in b.cd) b.cd[k] = Math.max(0, b.cd[k] - dt);
  b.flash = Math.max(0, b.flash - dt);
  b.wardHit = Math.max(0, (b.wardHit || 0) - dt);
  b.haste = Math.max(0, b.haste - dt);
  b.calmT += dt;
  b.stunT = Math.max(0, (b.stunT || 0) - dt);
  b.slowT = Math.max(0, (b.slowT || 0) - dt);
  if (b.arrows?.length) { for (const a of b.arrows) a.t += dt; b.arrows = b.arrows.filter(a => a.t < a.life); }
  if (b.pinned > 0) {
    // a ballista bolt holds it to the ground: it struggles (and can still Roar, which tears it free)
    b.pinned = Math.max(0, b.pinned - dt);
    b.struggle = (b.struggle || 0) + dt;
    if (g.rng() < 4 * dt) part(g, b.x + (g.rng() - 0.5) * 16, b.y + 4, (g.rng() - 0.5) * 30, -10, 0.4, 'dust');
    if (!b.pinned) { b.pin = null; text(g, b.x, b.y - 20, 'FREE', 'cream', 1); }
  }
  if (g.entering) { enterStep(g, dt); return; }

  if (b.evade) {
    const dx = b.evade.x - b.x, dy = b.evade.y - b.y, d = Math.hypot(dx, dy);
    const s = Math.min(d, 62 * dt);
    if (d > 0.01) { b.x += dx / d * s; b.y += dy / d * s; b.face = turnToward(b.face, Math.atan2(dy, dx), 8 * dt); b.walk += s * 0.3; }
    b.hp = Math.min(b.maxhp, b.hp + (b.maxhp - b.hp) * 0.5 * dt);
    b.moving = true;
    if (d < 1) b.evade = null;
    return;
  }

  // facing: toward the mouse, unless a tank has taunted you
  let tx = inp.mx, ty = inp.my;
  if (b.taunt) {
    const u = b.taunt.u;
    b.taunt.t -= dt;
    if (u.dead || b.taunt.t <= 0) b.taunt = null; else { tx = u.x; ty = u.y; }
  }
  const channel = b.act?.fired && (b.act.kind === 'breath' || b.act.kind === 'beam');
  const locked = b.act?.kind === 'charge' && b.act.fired;
  const turn = (channel ? (b.act.kind === 'beam' ? 1.2 : 1.5) : b.taunt ? 7 : 5.5) * (b.slowT > 0 ? SLOWED : 1);
  const held = b.pinned > 0 || b.stunT > 0;
  if (!locked && !held && Math.hypot(tx - b.x, ty - b.y) > 2) b.face = turnToward(b.face, Math.atan2(ty - b.y, tx - b.x), turn * dt);

  // abilities: the five slots, plus Space, which roars unless somebody is in your fur, when it shakes instead. A press
  // during another action is queued briefly.
  for (let i = 0; i < 5; i++) {
    const k = g.slots[i];
    if (k && inp.press?.['slot' + i] && !tryCast(g, k)) b.queue = { k, t: 0.5 };
  }
  // when Space turns back from Shake into Roar, Roar waits a second, so mashing Space to shake him off cannot also roar
  const sk = spaceKey(g);
  if (b.spaceWas === 'shake' && sk === 'roar') b.cd.roar = Math.max(b.cd.roar || 0, ROAR_BACK);
  b.spaceWas = sk;
  if (inp.press?.space) { const k = sk; if (!tryCast(g, k)) b.queue = { k, t: 0.5 }; }
  if (inp.press?.shake && !tryCast(g, 'shake')) b.queue = { k: 'shake', t: 0.5 };
  // a queued press goes before a held swipe, or holding the button would starve it
  if (b.queue) { b.queue.t -= dt; if (b.queue.t <= 0 || tryCast(g, b.queue.k)) b.queue = null; }
  if (inp.hold?.slot0 && g.slots[0] && !b.act && !b.queue) tryCast(g, g.slots[0]);

  // movement
  let mx = held ? 0 : inp.ax || 0, my = held ? 0 : inp.ay || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  const sp = BOSS_SPEED * (b.haste > 0 ? 1 + g.abil.haste.boost : 1) * (b.act ? g.abil[b.act.kind].move : 1)
    * (b.slowT > 0 ? SLOWED : 1) * (m.level.bossSlow ? m.level.bossSlow(g, b.x, b.y) : 1);
  const ox = b.x, oy = b.y;
  moveBoss(g, b.x + mx * sp * dt, b.y + my * sp * dt);
  if (g.props.length || g.water) mouth(g, inp);
  if (g.props.length || g.critters.length) P.bossTouch(g, ox, oy, dt);
  if (!(b.z > 2)) trample(g, ox, oy);
  if (b.haste > 0 && (mx || my) && g.rng() < 0.5) part(g, b.x - mx * 10, b.y - my * 10 + 3, -mx * 20, -my * 20, 0.3, 'dust');
  if (b.act) advanceAct(g, dt);
  const moved = Math.hypot(b.x - ox, b.y - oy);
  b.moving = moved > 0.01;
  if (b.moving) b.walk += moved * 0.3;

  // patrol scoring (level 1); after that, Vengeance drains away if you stop wrecking things
  if (m.mode !== 'patrol') {
    g.onPatrol = false;
    g.vengeT += dt;
    if (g.vengeT > 4) g.mult = Math.max(1, g.mult - 0.1 * dt);
  } else {
  const sd = pathDist(m, b.x, b.y);
  g.onPatrol = sd < LANE;
  if (g.onPatrol) {
    addScore(g, moved * g.mult);
    g.patrolDist += moved;
    g.offLane = 0;
  } else {
    g.offLane += dt;
    if (g.offLane > 3) g.mult = Math.max(1, g.mult - 0.12 * dt);
  }
  // touching the rock you're headed for is a lap, however you got there: the path is already the shortest way
  // (the ending's walk home touches them too, and that is not a lap)
  const R = destRock(g);
  if (Math.hypot(b.x - R.x, b.y - R.y) < TOUCH && !g.end) {
    g.laps++; g.lapsMap++;
    const pts = Math.round(100 * g.mult);
    addScore(g, pts);
    g.mult = Math.min(MULT_MAX, g.mult + MULT_STEP);
    if (g.mult >= MULT_MAX) achieve(g, 'AIMLESS');
    text(g, R.x, R.y - 14, `+${pts}`, 'gold');
    text(g, R.x, R.y - 20, `AIMLESS X${g.mult.toFixed(2)}`, 'cream', 1.6);
    g.events.push('lap');
    g.lastMark = R === m.A ? 'A' : 'B';
  }
  if (sd > LEASH && !locked) startEvade(g);
  }

  // You lick your wounds once nothing has hurt you and you have used nothing for REGEN_AFTER seconds; any hit or any
  // ability puts that off again (calmT is zeroed by hurtBoss, by fire() and all the while an ability is going)
  const fighting = g.parties.some(p => p.engaged);
  if (b.act) b.calmT = 0;
  if (b.calmT > REGEN_AFTER && !b.dead) b.hp = Math.min(b.maxhp, b.hp + b.maxhp * 0.012 * dt);

  // idle thoughts
  g.thoughtT -= dt;
  if (g.thought) { g.thought.t += dt; if (g.thought.t > 2.4) g.thought = null; }
  if (g.thoughtT <= 0) {
    g.thoughtT = 7 + g.rng() * 7;
    // (a different line from the last one; mid-fight, now and then, a word about the people stabbing it)
    const own = m.level?.thoughts;
    const pool = own ? own : fighting ? (g.rng() < 0.45 ? BARK.fightThoughts : null) : m.mode === 'patrol' ? BARK.thoughts : BARK.wreckThoughts;
    if (pool) { let s = pick(g, pool); if (s === g.lastThought) s = pick(g, pool); g.lastThought = s; g.thought = { s, t: 0 }; }
  }
}

// moves the boss to (x, y), kept inside the arena and out of the rocks
function moveBoss(g, x, y) {
  const b = g.boss, m = g.map;
  x = clamp(x, AR.x0 + b.r, AR.x1 - b.r);
  y = clamp(y, AR.y0 + b.r, AR.y1 - b.r);
  if (g.water && P.hitsWater(g, x, y, b.r)) {
    // the moat and the canals are too deep to wade: slide along them instead
    if (!P.hitsWater(g, x, b.y, b.r)) y = b.y;
    else if (!P.hitsWater(g, b.x, y, b.r)) x = b.x;
    else { x = b.x; y = b.y; }
  }
  b.x = x; b.y = y;
  if (m.A) for (const R of [m.A, m.B]) {
    const dx = b.x - R.x, dy = b.y - R.y, d = Math.hypot(dx, dy), min = b.r + ROCK_R;
    if (d < min && d > 0.001) { b.x = R.x + dx / d * min; b.y = R.y + dy / d * min; }
  }
}

// Being run over. Call this right after the boss's body has moved from (ox, oy), on foot or mid-charge: every hero it
// has just rolled onto dies, bar the tanks, who lose half their health (never the last point of it) and are thrown
// aside. Someone clinging to the fur is not underfoot. Returns how many it caught.
export const trample = (g, ox, oy) => withCause(g, 'melee', () => trampleUnder(g, ox, oy));
function trampleUnder(g, ox, oy) {
  const b = g.boss, mx = b.x - ox, my = b.y - oy, ml = Math.hypot(mx, my);
  if (ml < 0.01 || b.dead) return 0;
  let n = 0;
  for (const u of g.units) {
    if (!hittable(u) || (u.trampT || 0) > g.t) continue;
    const dx = u.x - b.x, dy = u.y - b.y, d = Math.hypot(dx, dy);
    if (d > b.r + 2.05) continue;
    // only whoever is in the way: ahead of the body as it moves, not brushing past its flank
    if (d > 0.5 && (dx * mx + dy * my) / (d * ml) < TRAMPLE.cone) continue;
    u.trampT = g.t + TRAMPLE.cd;
    n++;
    if (b.haste > 0 && !isPet(u) && (g.zoomies = (g.zoomies || 0) + 1) >= 20) achieve(g, 'VROOM_VROOM');
    if (u.role === 'king') g.flatKing = true;
    for (let i = 0; i < 4; i++) part(g, u.x, u.y, (g.rng() - 0.5) * 40, (g.rng() - 0.5) * 40, 0.35, 'dust');
    if (u.role === 'tank') {
      hurt(g, u, Math.max(0, Math.min(u.maxhp * TRAMPLE.tank, u.hp - 1)));
      const side = (-dx * my + dy * mx) >= 0 ? 1 : -1;
      u.kx += -my / ml * side * 100; u.ky += mx / ml * side * 100;
      u.hit = 0.12;
      text(g, u.x, u.y - 8, 'TRAMPLED', 'steelHi', 0.9);
    } else {
      hurt(g, u, u.hp + 1e6);
      text(g, u.x, u.y - 12, 'SQUISH', 'red', 0.8);
    }
  }
  if (n) g.shake = Math.max(g.shake, 0.1);
  return n;
}

function startEvade(g) {
  const b = g.boss;
  const p = pathNearest(g.map, b.x, b.y);
  b.evade = { x: p.x, y: p.y };
  b.act = null; b.taunt = null; b.queue = null;
  const lost = g.mult > 1;
  g.mult = 1;
  text(g, b.x, b.y - 18, 'EVADE', 'white', 1.6);
  if (lost) text(g, b.x, b.y - 24, 'AIMLESSNESS RESET', 'pink', 1.8);
  g.events.push('evade');
  for (const p of g.parties) if (p.engaged && p.type !== 'rider') { const u = alive(p)[0]; if (u) bark(g, u, pick(g, BARK.evade)); }
}

// The walk-off: the input is ignored, and the boss heads north through the breach and off the top of the screen. It
// steers onto the breach's centre line as it goes so the stubs either side don't catch it, and nothing solid, no
// water and no arena edge stops it on the way.
function walkOff(g, o = {}) {
  const b = g.boss;
  if (g.walkoff || g.clear || g.won || b.dead) return;
  g.walkoff = { x: o.x ?? b.x, t: 0, off: false };
  Object.assign(b, { act: null, queue: null, evade: null, taunt: null, haste: 0 });
  levelCleared(g, o.title, o.sub);
}
function walkOffStep(g, dt) {
  const b = g.boss, w = g.walkoff;
  w.t += dt;
  b.flash = 0;
  const sp = BOSS_SPEED * 1.1;
  const vx = clamp((w.x - b.x) * 3, -sp * 0.8, sp * 0.8), vy = -Math.sqrt(sp * sp - vx * vx);
  const ox = b.x, oy = b.y;
  b.x += vx * dt; b.y += vy * dt;
  b.face = turnToward(b.face, Math.atan2(vy, vx), 6 * dt);
  const moved = Math.hypot(b.x - ox, b.y - oy);
  b.moving = moved > 0.01;
  b.walk += moved * 0.3;
  if (!w.off && b.y < V.y - 26) { w.off = true; g.events.push('walkoff'); }
}

// How brightly the weak spot on the boss's back shows, 0..1: only while a horse guy is about (or one is due within a
// few seconds), brighter the closer he is, and fully lit with him in the fur. The rest of the time it isn't there.
export const SIGIL_SOON = 5, SIGIL_NEAR = 150;
export function sigilGlow(g) {
  let k = 0;
  const b = g.boss, d = g.dir;
  for (const u of g.units) {
    if (u.role !== 'rider' || u.dead || u.gone) continue;
    if (u.state === 'climb') return 1;
    if (u.state === 'leave') continue;
    k = Math.max(k, clamp(1.25 - Math.hypot(u.x - b.x, u.y - b.y) / SIGIL_NEAR, 0.35, 1));
  }
  if (d && d.nextType === 'rider' && !d.final && !g.clear && !g.map.level.noHeroes) k = Math.max(k, clamp(1 - (d.next - g.t) / SIGIL_SOON, 0, 1) * 0.8);
  return k;
}

// ---------------------------------------------------------------------------------------------- carrying, entering,
// ---------------------------------------------------------------------------------------------- shots, cutscenes, wrap

const SLOWED = 0.45;   // the Minotaur's roar: turning and walking at this much of the usual
const MOUTH = 11;      // the mouth, this far ahead of the boss's middle
export const mouthAt = b => ({ x: b.x + Math.cos(b.face) * MOUTH, y: b.y + Math.sin(b.face) * MOUTH });

// The mouth: run it into a lump of rubble and the boss picks it up (one at a time). It carries it until the mouth meets
// water, where it drops it in, or until it Roars or breathes, when it lets go a little ahead and off to one side.
function mouth(g) {
  const b = g.boss, mo = mouthAt(b), c = b.carry;
  if (c) {
    if (c.state !== 'carried') { b.carry = null; return; }
    c.x = mo.x; c.y = mo.y;
    if (P.isWater(g, mo.x, mo.y)) {
      c.state = 'down'; c.vx = Math.cos(b.face) * 30; c.vy = Math.sin(b.face) * 30;
      b.carry = null; b.carryCd = g.t + 0.6; g.propsDirty = true;
    }
    return;
  }
  if (b.act || (b.carryCd || 0) > g.t || b.dead) return;
  for (const p of P.near(g, mo.x, mo.y, 8)) {
    if (p.state !== 'down' || !P.KINDS[p.kind].push || Math.hypot(p.x - mo.x, p.y - mo.y) > p.r + 2.5) continue;
    p.state = 'carried'; p.vx = p.vy = 0; b.carry = p; g.propsDirty = true;
    sound(g, 'crunch');
    break;
  }
}
export function dropCarry(g) {
  const b = g.boss, c = b.carry;
  if (!c) return;
  b.carry = null; b.carryCd = g.t + 0.8;
  if (c.state !== 'carried') return;
  const side = g.rng() < 0.5 ? -1 : 1, a = b.face + side * 0.9;
  c.x = b.x + Math.cos(b.face) * (MOUTH + 3) + Math.cos(a) * 6; c.y = b.y + Math.sin(b.face) * (MOUTH + 3) + Math.sin(a) * 6;
  c.state = 'down'; c.vx = Math.cos(a) * 12; c.vy = Math.sin(a) * 12;
  g.propsDirty = true;
}

// A level can bring the boss on by script: walking in to its start (g.entering = { x, y }) or dropping out of the sky
// onto it (g.entering = { drop: true }). Control comes back when it gets there.
function enterStep(g, dt) {
  const b = g.boss, e = g.entering;
  e.t = (e.t || 0) + dt;
  b.act = null; b.queue = null;
  if (e.drop) {
    const T = 0.85;
    b.z = e.t < T ? 90 * (1 - e.t / T) ** 2 : 0;
    b.moving = false;
    if (e.t >= T && !e.landed) {
      e.landed = true; g.shake = 0.6; sound(g, 'stomp');
      g.rings.push({ x: b.x, y: b.y, r: 4, max: 34, t: 0, col: 'dust' });
      for (let i = 0; i < 30; i++) { const a = g.rng() * TAU, s = 30 + g.rng() * 50; part(g, b.x + Math.cos(a) * 10, b.y + Math.sin(a) * 10, Math.cos(a) * s, Math.sin(a) * s, 0.6, 'dust'); }
    }
    if (e.t >= T + 0.5) g.entering = null;
    return;
  }
  const dx = e.x - b.x, dy = e.y - b.y, d = Math.hypot(dx, dy), s = Math.min(d, BOSS_SPEED * 0.9 * dt);
  if (d > 0.01) { b.x += dx / d * s; b.y += dy / d * s; b.face = turnToward(b.face, Math.atan2(dy, dx), 6 * dt); b.walk += s * 0.3; }
  b.moving = d > 0.5;
  if (d < 0.6) g.entering = null;
}

// Walls that shoot back (levels 5, 6 and 7): a level lists who can shoot (level.shooters(g): [{ x, y, h, kind }]: x, y
// the foot of the wall under them, h how high up they stand; kind 'arrow', 'bolt' or 'both', and only towers have a
// ballista). Arrows go up at anyone in close, ballista bolts at anyone further out. Both fly a real arc, off the wall
// and down to the ground: arrows a bit slower than a hunter's, bolts slower again and flatter. An arrow does little
// but sticks in the hide for a few seconds; a bolt does a lot and pins the boss to the ground for 10 s of struggling,
// or until it Roars. A miss lands: arrows stick in grass and dirt or clatter off stone, bolts go a third of the way
// into the ground with a thud. (level.surface(g, x, y): 'soft', 'hard' or 'water'; soft if it doesn't say)
export const SHOT = {
  arrow: { spd: 115, grav: 240, dmg: 9, every: 0.5, spread: 0.2, range: 96, stick: 4, lie: 9 },
  bolt: { spd: 80, grav: 130, dmg: 380, every: 11, spread: 0.14, range: 230, pin: 10, lie: 14 },
};
const SHOT_TALL = 15;   // how high off the ground a shot can still hit the boss
const WALL_U = { party: { type: 'raid' } };
// the same, with the shot named, so a killing blow from the wall gets a game over line of its own (g.deathBy)
const WALL_SHOT = { arrow: { party: WALL_U.party, shot: 'arrow' }, bolt: { party: WALL_U.party, shot: 'bolt' } };
function updateShots(g, dt) {
  const b = g.boss, L = g.map.level, cd = (g.shotCd ||= { arrow: 1, bolt: 4 });
  const live = L.shooters && !b.dead && !g.clear && !g.won && !g.walkoff && !g.scene && !g.lull && !g.entering && !b.evade;
  cd.arrow -= dt; cd.bolt -= dt;
  if (live) {
    // (in close or further out is how far the boss is from the nearest of them: under the wall it is all arrows,
    // unless the level's ballistas fire at any range: level.boltsClose, the Castle)
    const list = L.shooters(g);
    let near = Infinity;
    for (const s of list) near = Math.min(near, Math.hypot(b.x - s.x, b.y - s.y));
    for (const kind of ['arrow', 'bolt']) {
      if (cd[kind] > 0) continue;
      const D = SHOT[kind];
      if (kind === 'bolt' ? near < SHOT.arrow.range && !L.boltsClose : near >= D.range) continue;
      const can = list.filter(s => (s.kind === kind || s.kind === 'both') && Math.hypot(b.x - s.x, b.y - s.y) < D.range);
      if (!can.length) continue;
      const s = can[Math.floor(g.rng() * can.length)];
      cd[kind] = D.every * (0.6 + g.rng() * 0.8);
      // where it comes down: at the boss, give or take (sideways by the spread, and a little short or long)
      const d0 = Math.hypot(b.x - s.x, b.y - s.y), a = Math.atan2(b.y - s.y, b.x - s.x) + (g.rng() - 0.5) * 2 * D.spread;
      const d = Math.max(8, d0 * (0.9 + g.rng() * 0.2)), T = d / D.spd, h0 = s.h ?? 20;
      g.shots.push({ kind, x: s.x, y: s.y, z: h0, vx: Math.cos(a) * D.spd, vy: Math.sin(a) * D.spd, vz: (D.grav * T * T / 2 - h0) / T, a, t: 0 });
      sound(g, kind === 'bolt' ? 'ballista' : 'bow');
    }
  }
  for (const o of g.shots) {
    const D = SHOT[o.kind];
    o.t += dt;
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.vz -= D.grav * dt;
    if (o.z <= 0) { o.done = true; landShot(g, o); continue; }
    if (b.dead || b.evade || g.walkoff || g.scene || g.entering || o.z > SHOT_TALL || Math.hypot(o.x - b.x, o.y - b.y) > b.r + (o.kind === 'bolt' ? 1 : -1)) continue;
    o.done = true;
    // where it went in, in the boss's own frame, so it stays stuck there as the boss turns
    const dx = o.x - b.x, dy = o.y - b.y, c = Math.cos(-b.face), s = Math.sin(-b.face);
    const hit = { lx: (dx * c - dy * s) * 0.8, ly: (dx * s + dy * c) * 0.8, a: o.a - b.face, t: 0 };
    hurtBoss(g, D.dmg, WALL_SHOT[o.kind] || WALL_U);
    if (o.kind === 'arrow') {
      b.arrows.push({ ...hit, life: D.stick });
      if (b.arrows.length > 14) b.arrows.shift();
      sound(g, 'thunk');
    } else {
      b.pinned = D.pin; b.pin = hit; b.act = null; b.queue = null; b.struggle = 0;
      dropCarry(g);
      g.shake = Math.max(g.shake, 0.45);
      text(g, b.x, b.y - 24, 'PINNED! ROAR TO TEAR FREE', 'red', 2.4);
      sound(g, 'pinned');
    }
  }
  if (g.shots.length) g.shots = g.shots.filter(o => !o.done);
  // what came down and stayed: stuck in the ground, or lying where it clattered to a stop
  for (const o of g.stuck) {
    o.t += dt;
    if (o.slide > 0) { const k = Math.min(1, o.slide / 0.25); o.x += o.svx * dt * k; o.y += o.svy * dt * k; o.spin += o.sw * dt * k; o.slide -= dt; }
  }
  if (g.stuck.length && (g.stuck.length > 70 || g.stuck[0].t > g.stuck[0].life)) g.stuck = g.stuck.filter(o => o.t < o.life).slice(-70);
}
// a shot that missed comes down: into water with a splash, stuck in soft ground, or (an arrow) skittering off stone
function landShot(g, o) {
  const D = SHOT[o.kind], L = g.map.level, ground = L.surface?.(g, o.x, o.y) || (g.water && P.isWater(g, o.x, o.y) ? 'water' : 'soft');
  o.z = 0;
  // how steeply it was coming down: the shaft is left pointing back up along that
  const pitch = Math.atan2(-o.vz, Math.hypot(o.vx, o.vy));
  if (ground === 'water') {
    for (let i = 0; i < (o.kind === 'bolt' ? 8 : 3); i++) part(g, o.x, o.y, (g.rng() - 0.5) * 24, -10 - g.rng() * 20, 0.4, 'splash');
    return;
  }
  if (ground === 'hard' && o.kind === 'arrow') {
    // clatter: it skips off the stones, spinning, and comes to rest lying flat
    const sp = Math.hypot(o.vx, o.vy) * 0.25, a = o.a + (g.rng() - 0.5) * 1.4;
    g.stuck.push({ kind: 'arrow', flat: true, x: o.x, y: o.y, a: o.a, spin: 0, sw: (g.rng() - 0.5) * 30, svx: Math.cos(a) * sp, svy: Math.sin(a) * sp, slide: 0.35, t: 0, life: D.lie });
    for (let i = 0; i < 2; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 20, -8 - g.rng() * 8, 0.2, 'spark');
    sound(g, 'clatter');
    return;
  }
  g.stuck.push({ kind: o.kind, x: o.x, y: o.y, a: o.a, pitch, t: 0, life: D.lie });
  if (o.kind === 'bolt') {
    g.shake = Math.max(g.shake, 0.18);
    for (let i = 0; i < 6; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 30, -6 - g.rng() * 14, 0.5, 'dust');
    sound(g, 'boltland');
  } else part(g, o.x, o.y, (g.rng() - 0.5) * 8, -4, 0.25, 'dust');
}

// Cutscenes run on the ordinary sim with the boss's controls gone: 'cow' (the evil cow on the City Wall: it floats up,
// splits, and its dark energy burns a crater with a glowing ball in it that pulls the boss down into the secret level)
// and 'mino' (the Minotaur rots into purple light, melts into the swamp as a vortex and sends the boss on into the city).
// g.scene = { kind, t, x, y }: the page draws it from these (render.js drawScene).
export const SCENE = { cow: { suck: 3.6, end: 6.2 }, mino: { suck: 3.4, end: 6 } };
function startScene(g, kind, x, y) {
  if (g.scene) return;
  const b = g.boss;
  g.scene = { kind, t: 0, x, y, seed: Math.floor(g.rng() * 1e6) };
  Object.assign(b, { act: null, queue: null, taunt: null, haste: 0, pinned: 0, pin: null, stunT: 0 });
  dropCarry(g);
  g.lull = true;
  for (const p of g.parties) if (!p.done) scatter(g, p);
  g.events.push(kind === 'cow' ? 'moo' : 'minodie');
}
function sceneStep(g, dt) {
  const s = g.scene, b = g.boss, S = SCENE[s.kind];
  s.t += dt;
  b.moving = false; b.act = null;
  const col = s.kind === 'cow' ? '#3a5aff' : '#b04aff';
  // the energy: rising motes before the pull, a whirl into the middle during it
  if (s.t > (s.kind === 'cow' ? 2 : 0.2) && g.rng() < 0.9) {
    const a = g.rng() * TAU, r = 6 + g.rng() * 26;
    part(g, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 0.6, -Math.cos(a) * r * 1.2 + Math.sin(a) * 20, -Math.sin(a) * r * 0.7 - 6, 0.7, col);
  }
  if (s.t > S.suck) {
    const k = clamp((s.t - S.suck) / (S.end - S.suck - 0.4), 0, 1);
    b.x += (s.x - b.x) * Math.min(1, dt * (1 + 6 * k)); b.y += (s.y - b.y) * Math.min(1, dt * (1 + 6 * k));
    b.face += dt * (3 + 14 * k);
    b.scale = Math.max(0, 1 - k);
    if (!s.pulled) { s.pulled = true; g.events.push('vortex'); }
  }
  g.shake = Math.max(g.shake, s.t > S.suck ? 0.15 : 0.04);
  if (s.t >= S.end) {
    b.scale = 1;
    const kind = s.kind;
    g.scene = null; g.lull = false;
    if (kind === 'cow') nextMap(g, SECRET, { label: '??', banner: ['THE UDDERLY SECRET LEVEL', 'SOMETHING IS MOOING IN THE DARK'], drop: true });
    else { g.events.push('cowunlock'); nextMap(g, null, { drop: true, banner: null }); banner(g, `LEVEL ${g.map.n}: ${g.map.level.name}`, 'COW SKIN UNLOCKED IN PHENOTYPE', 5); }
  }
}

// The City Wall goes all the way round (map.wrapW): everything is kept within half a lap of the boss, either side, by
// moving it a whole lap at a time, so the map shows the same buildings (standing or flattened) every time round.
// The secret level goes round both ways (map.wrapH too): the same, up and down.
function wrapWorld(g) {
  const m = g.map;
  if (m.wrapW) wrapAxis(g, 'x', m.wrapW);
  if (m.wrapH) wrapAxis(g, 'y', m.wrapH);
}
function wrapAxis(g, X, WW) {
  const c0 = g.boss[X], lo = c0 - WW / 2, hi = c0 + WW / 2, T = X === 'x' ? 'tx' : 'ty', HX = X === 'x' ? 'hx' : 'hy';
  const by = o => o[X] < lo ? WW : o[X] >= hi ? -WW : 0;
  const mv = (o, s) => { if (o) o[X] += s; };
  for (const p of g.props) { const s = by(p); if (s) { p[X] += s; g.propsDirty = true; } }
  for (const c of g.critters) { const s = by(c); if (s) { c[X] += s; if (c[HX] != null) c[HX] += s; if (c[T] != null) c[T] += s; } }
  for (const u of g.units) { const s = by(u); if (s) { u[X] += s; for (const k of ['horse', 'stage', 'home', 'post', 'exit']) mv(u[k], s); if (u.horse?.[T] != null) u.horse[T] += s; } }
  for (const arr of [g.adds, g.corpses, g.fires, g.ice, g.ghosts, g.shots, g.stuck, g.craters, g.parts, g.rings, g.fen?.booms || []]) for (const o of arr) { const s = by(o); if (s) o[X] += s; }
  for (const o of g.ruins || []) { const s = by(o); if (s) o[X] += s; }
}

// what Space does right now: shake while the Weird Guy is in the fur, roar the rest of the time
export const spaceKey = g => g.units.some(u => u.role === 'rider' && u.state === 'climb' && !u.dead) ? 'shake' : 'roar';

function tryCast(g, k) {
  const b = g.boss;
  // (once a level is cleared you can keep wrecking things until the Hoard opens; only a walk-off takes control away)
  if (b.act || b.evade || b.dead || b.cd[k] > 0 || g.walkoff || g.store || g.scene || (b.pinned > 0 && k !== 'roar') || b.stunT > 0 || g.entering) return false;
  if (b.hopT && (k === 'charge' || k === 'stomp')) return false;
  if (k !== 'shake' && k !== 'roar' && !g.owned.has(k)) return false;
  const d = g.abil[k];
  // n counts the strikes of an ability that hits more than once; balls and ballT are the last Fire Breath's fireballs
  b.act = { kind: k, t: 0, fired: false, tick: 0, fireT: 0, n: 0, balls: 0, ballT: 0 };
  if (RANGED[k]) g.usedRanged = true;   // (Do You Fight?: a loop won without any of these)
  b.cd[k] = d.cd;
  g.events.push('wind_' + k);
  // everybody sees the telegraph and decides whether they will move
  for (const u of g.units) {
    const sk = u.party.skill;
    u.willDodge = g.rng() < sk.dodge;
    u.react = g.t + sk.react * (0.7 + g.rng() * 0.7);
  }
  for (const p of g.parties) {
    if (p.type !== 'raid' || !p.engaged || g.rng() > 0.7) continue;
    const u = alive(p)[Math.floor(g.rng() * 3)];
    if (!u) continue;
    if (k === 'stomp') bark(g, u, pick(g, BARK.stomp));
    if (k === 'breath') bark(g, u, pick(g, BARK.frontal));
    if (k === 'beam') bark(g, u, pick(g, BARK.beam));
    if (k === 'tail') bark(g, u, 'TAIL!');
    if (k === 'charge') bark(g, u, 'CHARGE! MOVE!');
    if (k === 'summon') bark(g, u, pick(g, BARK.adds));
  }
  if (d.wind === 0) advanceAct(g, 0);
  return true;
}

// Everything the boss's own cast touches while it runs goes in its record (act.rec, through g.rec: hurt, hurtCritter,
// hitProp and ignite add to it), so a cast can be judged on how much it caught, for the achievements.
const RANGED = { breath: 1, beam: 1, ice: 1, summon: 1 };
const REC_GOAL = { swipe: ['hum', 10, 'SLASHY'], tail: ['hum', 25, 'WHIP_IT_GOOD'], stomp: ['hum', 25, 'STOMP_STOMP'], charge: ['hum', 25, 'STUNNING'], beam: ['all', 40, 'ZAP'], breath: ['lit', 41, 'BURNINATE'] };
function advanceAct(g, dt) {
  const a = g.boss.act;
  if (!g.counts) return advanceAct0(g, dt);
  const rec = a.rec ||= { hum: new Set(), all: new Set(), lit: new Set() };
  g.rec = rec;
  try { advanceAct0(g, dt); } finally { g.rec = null; }
  const goal = REC_GOAL[a.kind];
  if (goal && rec[goal[0]].size >= goal[1]) achieve(g, goal[2]);
}
function advanceAct0(g, dt) {
  const b = g.boss, a = b.act, d = g.abil[a.kind];
  a.t += dt;
  if (!a.fired && a.t >= d.wind) { a.fired = true; fire(g, a.kind); }
  if (!b.act) return;
  if (a.kind === 'charge' && a.fired) { chargeStep(g, a, d, dt); return; }
  if ((a.kind === 'breath' || a.kind === 'beam') && a.fired) {
    a.tick -= dt;
    if (a.tick <= 0) {
      a.tick += 0.1;
      // (the beam's side columns, when it has them, do d.side of its damage)
      const share = (x, y, pad) => a.kind === 'beam' ? [0, 1, d.side][beamLane(g, x, y, pad)] : inZone(g, a.kind, x, y, pad) ? 1 : 0;
      withCause(g, a.kind === 'beam' ? 'beam' : null, () => {
      for (const u of g.units) if (hittable(u)) {
        const k = share(u.x, u.y, 1);
        if (!k) continue;
        if (a.kind === 'breath') u.fireT = g.t;
        else u.zapT = g.t + ZAP_T;   // held in place, rattling, while the beam is on them
        hurt(g, u, d.dps * 0.1 * k);
      }
      if (a.kind === 'breath') charCorpses(g, (x, y) => inZone(g, 'breath', x, y, 2));
      if (g.props.length || g.critters.length) {
        const test = (x, y) => inZone(g, a.kind, x, y, 2), reach = a.kind === 'beam' ? beamEnd(g).len + 8 : d.range + 6;
        P.igniteZone(g, test, b.x, b.y, reach, a.kind === 'beam' ? 0.7 : 0.35);
        for (const c of g.critters) if (!c.dead) {
          const k = share(c.x, c.y, 2);
          if (!k) continue;
          if (a.kind === 'beam') c.zapT = g.t + ZAP_T;
          P.hurtCritter(g, c, d.dps * 0.1 * k, a.kind === 'breath');
        }
        if (a.kind === 'beam') {
          P.damageZone(g, (x, y) => beamLane(g, x, y, 2) === 1, d.dps * 0.1, b.x, b.y, reach);
          if (d.side) P.damageZone(g, (x, y) => beamLane(g, x, y, 2) === 2, d.dps * 0.1 * d.side, b.x, b.y, reach);
        }
      }
      });
    }
  }
  if (a.kind === 'breath' && a.fired) {
    // the last level's fireballs: a stream of them out of the mouth, one every BALL.gap seconds
    if (d.balls && (a.balls || 0) < d.balls) {
      a.ballT = (a.ballT || 0) - dt;
      if (a.ballT <= 0) { a.ballT += BALL.gap; a.balls = (a.balls || 0) + 1; spit(g); }
    }
    a.fireT -= dt;
    if (a.fireT <= 0 && g.fires.length < 40) {
      a.fireT += 0.11;
      const ang = b.face + (g.rng() - 0.5) * d.arc, dist = 16 + g.rng() * (d.range - 18);
      const x = b.x + Math.cos(ang) * dist, y = b.y + Math.sin(ang) * dist;
      if (x > AR.x0 && x < AR.x1 && y > AR.y0 - 6 && y < AR.y1 + 6 && !P.isWater(g, x, y)) {
        const f = { x, y, r: 3.5 + g.rng() * 2.5, t: 0, life: 7 + g.rng() * 2 };
        g.fires.push(f);
        if (g.props.length) P.igniteZone(g, (px, py) => Math.hypot(px - x, py - y) < f.r + 3, x, y, f.r + 6);
      }
    }
    for (let i = 0; i < 3; i++) {
      const ang = b.face + (g.rng() - 0.5) * d.arc, sp = 60 + g.rng() * 60;
      part(g, b.x + Math.cos(b.face) * 14, b.y + Math.sin(b.face) * 14, Math.cos(ang) * sp, Math.sin(ang) * sp,
        0.25 + g.rng() * 0.45, g.rng() < 0.5 ? 'flame' : 'ember');
    }
  }
  if (a.kind === 'beam') {
    g.shake = Math.max(g.shake, a.fired ? 0.12 : 0.03);
    if (!a.fired && g.rng() < 0.6) { const k = g.rng() * TAU; part(g, b.x + Math.cos(k) * 11, b.y + Math.sin(k) * 11, -Math.cos(k) * 15, -Math.sin(k) * 15, 0.3, 'spark'); }
    if (a.fired) { const e = beamEnd(g); for (let i = 0; i < 2; i++) part(g, e.x, e.y, (g.rng() - 0.5) * 80, (g.rng() - 0.5) * 80, 0.3, 'spark'); }
  }
  if (a.t >= d.wind + d.dur) {
    // an ability that strikes more than once winds up again (from d.rewind of the way through) and goes again
    a.n = (a.n || 0) + 1;
    if (a.n < (d.hits || 1)) { a.t = d.wind * (d.rewind || 0); a.fired = false; }
    else b.act = null;
  }
}

// which part of the lightning beam a point is in: 1 the beam itself, 2 one of the columns the last level adds down
// each side of it (each as wide as the beam), 0 neither
export function beamLane(g, x, y, pad = 0) {
  const b = g.boss, d = g.abil.beam, dx = x - b.x, dy = y - b.y;
  const c = Math.cos(b.face), s = Math.sin(b.face), lx = dx * c + dy * s, ly = Math.abs(-dx * s + dy * c);
  if (lx <= 6 || lx >= beamEnd(g).len + pad) return 0;
  return ly < d.width + pad ? 1 : d.side && ly < d.width * 3 + pad ? 2 : 0;
}

// where the beam stops: its full length, or the edge of the world
export function beamEnd(g) {
  const b = g.boss, d = g.abil.beam, c = Math.cos(b.face), s = Math.sin(b.face);
  let len = d.range;
  if (c > 0.001) len = Math.min(len, (V.x + W + 4 - b.x) / c); else if (c < -0.001) len = Math.min(len, (V.x - 4 - b.x) / c);
  if (s > 0.001) len = Math.min(len, (V.y + H + 4 - b.y) / s); else if (s < -0.001) len = Math.min(len, (V.y - 4 - b.y) / s);
  return { x: b.x + c * len, y: b.y + s * len, len };
}

const REGEN_AFTER = 5;
// the boss's own melee strikes (Swipe, Stomp, Tail Sweep; the Stun Charge and Zoomies' trample go through
// withCause 'melee'): what shatters a hero frozen in Ice Floor's block
const STRIKES = { swipe: 1, stomp: 1, tail: 1 };
function fire(g, k) {
  g.strike = !!STRIKES[k];
  try { fire0(g, k); } finally { g.strike = false; }
}
function fire0(g, k) {
  const b = g.boss, d = g.abil[k];
  b.calmT = 0;
  g.events.push(k);
  if (k === 'roar' || k === 'breath' || k === 'beam') dropCarry(g);
  if (k === 'roar' && b.pinned > 0) { b.pinned = 0; b.pin = null; text(g, b.x, b.y - 22, 'TORN FREE', 'gold', 1.4); }
  if (k === 'stomp') slam(g, d.dmg, d.range, d.kb);
  else if (k === 'swipe' || k === 'tail') withCause(g, k === 'swipe' ? 'melee' : null, () => {
    for (const u of g.units) {
      if (!hittable(u) || !inZone(g, k, u.x, u.y, 1)) continue;
      hurt(g, u, d.dmg);
      knock(u, b, d.kb);
    }
    if (g.props.length || g.critters.length) P.damageZone(g, (x, y) => inZone(g, k, x, y, 2), d.dmg, b.x, b.y, d.range + 8);
  });
  if (k === 'swipe' || k === 'tail') {
    g.shake = Math.max(g.shake, 0.08);
    // (a tail that strikes again sweeps back the other way)
    g.rings.push({ x: b.x, y: b.y, face: zoneFace(g, k), t: 0, col: 'slash', big: k === 'tail', reach: d.range, flip: (b.act?.n || 0) % 2 === 1 });
  } else if (k === 'breath') {
    for (const u of g.units) if (hittable(u) && inZone(g, 'breath', u.x, u.y, 1)) { u.fireT = g.t; hurt(g, u, d.dmg); }
  } else if (k === 'roar') {
    g.shake = 0.25;
    g.rings.push({ x: b.x, y: b.y, r: 6, max: d.range, t: 0, col: 'roar' });
    for (const u of g.units) {
      if (u.role === 'rider' && u.state === 'climb') continue;
      if (Math.hypot(u.x - b.x, u.y - b.y) > d.range) continue;
      u.fear = d.fear * (0.8 + g.rng() * 0.4);
      u.cast = 0;
      // the last level: frozen to the spot first, and the running (all of it) starts when that wears off
      if (d.stun) { if (u.role === 'rider') u.daze = d.stun; else u.stun = Math.max(u.stun || 0, d.stun); }
      if (u.role === 'rider' && u.mounted) { u.state = 'orbit'; u.orbitT = 1 + d.fear; u.orbitA = Math.atan2(u.y - b.y, u.x - b.x); u.orbitDir ||= 1; }
    }
    for (const p of g.parties) if (p.type === 'raid' && p.engaged) { const u = alive(p)[1]; if (u) bark(g, u, pick(g, BARK.roar)); }
    for (const c of g.critters) if (Math.hypot(c.x - b.x, c.y - b.y) < d.range) c.scared = 5;
  } else if (k === 'shake') {
    for (let i = 0; i < 14; i++) { const a = g.rng() * TAU, s = 25 + g.rng() * 30; part(g, b.x + Math.cos(a) * 9, b.y + Math.sin(a) * 9, Math.cos(a) * s, Math.sin(a) * s, 0.4, 'fur'); }
    for (const u of g.units) {
      if (u.role === 'rider' && u.state === 'climb') { shakeRider(g, u); continue; }
      if (hittable(u) && Math.hypot(u.x - b.x, u.y - b.y) < b.r + d.range - 8) knock(u, b, d.kb);
    }
  } else if (k === 'charge') {
    b.act.start = { x: b.x, y: b.y }; b.act.out = 0; b.act.back = false; b.act.hitIds = new Set(); b.act.z = 0;
    g.shake = Math.max(g.shake, 0.12);
  } else if (k === 'summon') {
    summon(g);
  } else if (k === 'ice') {
    const ice = { x: b.x, y: b.y, r: d.range, t: 0, life: d.life, seed: Math.floor(g.rng() * 1e6), slow: d.slow, deep: !!d.root };
    g.ice.push(ice);
    if (g.ice.length > 3) g.ice.shift();
    // the last level: whoever it forms under is stuck fast for a moment (they can still swing and cast), sealed in a
    // block of ice that melts as the moment passes; strike them while they are in it and they shatter (see hurt)
    if (d.root) for (const u of g.units) if (hittable(u) && Math.hypot(u.x - b.x, u.y - b.y) < d.range) {
      u.root = d.root;
      if (u.role !== 'rider') { u.encase = d.root; u.encaseMax = d.root; u.encIce = ice; }
    }
    g.rings.push({ x: b.x, y: b.y, r: 6, max: d.range, t: 0, col: 'ice' });
    for (let i = 0; i < 30; i++) { const a = g.rng() * TAU, s = 20 + g.rng() * 60; part(g, b.x + Math.cos(a) * 8, b.y + Math.sin(a) * 8, Math.cos(a) * s, Math.sin(a) * s, 0.6, 'frost'); }
    for (const p of g.parties) if (p.engaged && p.type !== 'rider' && g.rng() < 0.6) { const u = alive(p)[2]; if (u) bark(g, u, pick(g, BARK.ice)); }
  } else if (k === 'haste') {
    b.haste = d.time;
    g.zoomies = 0;   // trampled this Zoomies (Vroom, Vroom!)
    text(g, b.x, b.y - 20, 'ZOOMIES', 'gold', 1.2);
  } else if (k === 'beam') {
    g.shake = 0.3;
  }
}

// a stomp's worth of damage round the boss: the Stomp itself, and the landing that ends the last Stun Charge
function slam(g, dmg, range, kb) {
  const b = g.boss;
  for (const u of g.units) {
    if (!hittable(u) || Math.hypot(u.x - b.x, u.y - b.y) > range + 1) continue;
    hurt(g, u, dmg);
    knock(u, b, kb);
  }
  if (g.props.length || g.critters.length) P.damageZone(g, (x, y) => Math.hypot(x - b.x, y - b.y) <= range + 2, dmg, b.x, b.y, range + 8);
  g.shake = 0.35;
  g.rings.push({ x: b.x, y: b.y, r: 4, max: range, t: 0, col: 'dust' });
  for (let i = 0; i < 28; i++) { const a = g.rng() * TAU, s = 30 + g.rng() * 50; part(g, b.x + Math.cos(a) * 10, b.y + Math.sin(a) * 10, Math.cos(a) * s, Math.sin(a) * s, 0.5, 'dust'); }
}

// whoever the charging boss is touching, once each per direction: hurt, stunned and bowled aside
const chargeHits = (g, a, d) => withCause(g, 'melee', () => chargeHit(g, a, d));
function chargeHit(g, a, d) {
  const b = g.boss;
  for (const u of g.units) {
    if (!hittable(u) || a.hitIds.has(u.id) || Math.hypot(u.x - b.x, u.y - b.y) > b.r + 5) continue;
    a.hitIds.add(u.id);
    hurt(g, u, d.dmg);
    if (u.dead) continue;
    stun(g, u, d.stun);
    const side = (-(u.x - b.x) * Math.sin(b.face) + (u.y - b.y) * Math.cos(b.face)) >= 0 ? 1 : -1;
    u.kx += -Math.sin(b.face) * side * d.kb * 5; u.ky += Math.cos(b.face) * side * d.kb * 5;
  }
}

// The stun charge: out along your heading, bowling over and stunning whoever you touch, then back to where you
// started, hitting them again on the way. At its last level the boss tramples whoever is underfoot on the way out
// (they die, bar the tanks), and comes back in one leap that hits nobody until it lands: the landing flattens whoever
// is under it and sets off a free Stomp at the Stomp's un-upgraded numbers.
const LEAP = { speed: 220, min: 0.25, high: 10 };
function chargeStep(g, a, d, dt) {
  const b = g.boss;
  if (!a.back) {
    const ox = b.x, oy = b.y;
    moveBoss(g, b.x + Math.cos(b.face) * d.speed * dt, b.y + Math.sin(b.face) * d.speed * dt);
    if (d.trample) trample(g, ox, oy);
    if (g.props.length || g.critters.length) {
      for (const p of P.near(g, b.x, b.y, b.r + 16)) {
        if (p.state !== 'up' || a.hitIds.has('p' + p.id) || !P.touches(p, b.x, b.y, b.r + 3)) continue;
        a.hitIds.add('p' + p.id);
        P.hitProp(g, p, d.dmg * 2, b.face);
      }
      P.bossTouch(g, ox, oy, dt);
    }
    const moved = Math.hypot(b.x - ox, b.y - oy);
    a.out += moved;
    if (g.rng() < 0.7) part(g, b.x - Math.cos(b.face) * 10, b.y - Math.sin(b.face) * 10, (g.rng() - 0.5) * 30, (g.rng() - 0.5) * 30, 0.4, 'dust');
    chargeHits(g, a, d);
    // the turn: whoever was hit on the way out can be hit again on the way back
    if (a.out >= d.range || moved < d.speed * dt * 0.3) { a.back = true; a.pause = 0.15; a.hitIds = new Set(); }
    return;
  }
  if (a.pause > 0) { a.pause -= dt; return; }
  if (d.leap) {
    if (!a.from) { a.from = { x: b.x, y: b.y }; a.jt = 0; }
    const T = Math.max(LEAP.min, Math.hypot(a.start.x - a.from.x, a.start.y - a.from.y) / LEAP.speed);
    a.jt += dt;
    const k = Math.min(1, a.jt / T), ox = b.x, oy = b.y;
    b.x = a.from.x + (a.start.x - a.from.x) * k; b.y = a.from.y + (a.start.y - a.from.y) * k;
    a.z = Math.sin(k * Math.PI) * LEAP.high;
    if (k < 1) return;
    a.z = 0;
    // it comes straight down, so whoever is under any side of it is in the way
    for (const e of [[1, 0], [-1, 0], [0, 1], [0, -1]]) trample(g, b.x + e[0], b.y + e[1]);
    if (g.props.length || g.critters.length) P.bossTouch(g, ox, oy, dt);
    slam(g, ABIL.stomp.dmg, ABIL.stomp.range, ABIL.stomp.kb);
    g.events.push('stomp');
    b.act = null;
    return;
  }
  const dx = a.start.x - b.x, dy = a.start.y - b.y, dist = Math.hypot(dx, dy);
  const s = Math.min(dist, d.speed * 0.8 * dt);
  const ox = b.x, oy = b.y;
  if (dist > 0.5) moveBoss(g, b.x + dx / dist * s, b.y + dy / dist * s);
  if (g.props.length || g.critters.length) P.bossTouch(g, ox, oy, dt);
  chargeHits(g, a, d);
  if (dist <= 0.5 || s < 0.01 || Math.hypot(b.x - ox, b.y - oy) < s * 0.3) b.act = null;
}

// ---------------------------------------------------------------------------------------------- fireballs

// one fireball out of the mouth, along the way the boss is facing
function spit(g) {
  const b = g.boss, c = Math.cos(b.face), s = Math.sin(b.face), x = b.x + c * (b.r + BALL.r + 1), y = b.y + s * (b.r + BALL.r + 1);
  g.balls.push({ id: g.nextId++, x, y, ox: x, oy: y, vx: c * BALL.v0, vy: s * BALL.v0, r: BALL.r, t: 0, hit: [], seed: Math.floor(g.rng() * 1e6) });
  g.events.push('spit');
}
// what a fireball does to whatever it touches: all of BALL.dmg point blank, falling to BALL.far of it BALL.farAt px out
export const ballDmg = o => BALL.dmg * (1 - (1 - BALL.far) * clamp(Math.hypot(o.x - o.ox, o.y - o.oy) / BALL.farAt, 0, 1));

function updateBalls(g, dt) {
  const bs = g.balls;
  if (bs.length) {
    const k = Math.exp(-BALL.drag * dt);
    for (const o of bs) {
      o.t += dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= k; o.vy *= k;
      if (o.x < AR.x0 || o.x > AR.x1) { o.x = clamp(o.x, AR.x0, AR.x1); o.vx = 0; }
      if (o.y < AR.y0 - 6 || o.y > AR.y1 + 6) { o.y = clamp(o.y, AR.y0 - 6, AR.y1 + 6); o.vy = 0; }
      // the two rocks are as solid to a fireball as they are to you
      if (g.map.A) for (const R of [g.map.A, g.map.B]) {
        const dx = o.x - R.x, dy = o.y - R.y, d = Math.hypot(dx, dy), min = o.r + ROCK_R;
        if (d >= min || d < 0.001) continue;
        o.x = R.x + dx / d * min; o.y = R.y + dy / d * min;
        const v = (o.vx * dx + o.vy * dy) / d;
        if (v < 0) { o.vx -= v * dx / d; o.vy -= v * dy / d; }
      }
    }
    // they are solid to each other: two that overlap are pushed apart, and the one behind gives up the speed it was
    // closing at, so a stream of them stacks up behind the first to stop
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], c = bs[j], min = a.r + c.r;
      let dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.001) { const q = (a.seed + j) % 628 / 100; dx = Math.cos(q); dy = Math.sin(q); d = 1; }
      const nx = dx / d, ny = dy / d, push = (min - Math.hypot(c.x - a.x, c.y - a.y)) / 2;
      a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
      const va = a.vx * nx + a.vy * ny, vc = c.vx * nx + c.vy * ny;
      if (va > vc) { const m = (va + vc) / 2; a.vx += (m - va) * nx; a.vy += (m - va) * ny; c.vx += (m - vc) * nx; c.vy += (m - vc) * ny; }
    }
    for (const o of bs) {
      // water puts it out: a cloud of steam where it went in (a level with water of its own, the fen's marsh and
      // flooded craters, says where with level.wet)
      if (P.isWater(g, o.x, o.y) || g.map.level?.wet?.(g, o.x, o.y)) {
        o.done = true;
        g.steam.push({ x: o.x, y: o.y, t: 0, life: BALL.steam, seed: o.seed });
        sound(g, 'splash');
        continue;
      }
      const dmg = ballDmg(o);
      charCorpses(g, (x, y) => Math.hypot(x - o.x, y - o.y) < o.r + 2);
      for (const u of g.units) {
        if (!hittable(u) || o.hit.includes(u.id) || Math.hypot(u.x - o.x, u.y - o.y) > o.r + 2) continue;
        o.hit.push(u.id);
        u.fireT = g.t;
        if (u.role !== 'tank' && !isPet(u) && u.role !== 'rider' && !u.burn) ignite(g, u);
        hurt(g, u, dmg);
        for (let i = 0; i < 5; i++) part(g, u.x, u.y - 1, (g.rng() - 0.5) * 40, (g.rng() - 0.5) * 40, 0.3, g.rng() < 0.5 ? 'flame' : 'ember');
      }
      for (const c of g.critters) {
        if (c.dead || o.hit.includes(c.id) || Math.hypot(c.x - o.x, c.y - o.y) > o.r + c.r) continue;
        o.hit.push(c.id);
        if (c.kind === 'fen_steer') { c.selfBoom = true; P.hurtCritter(g, c, 1e6, true); continue; }   // a fireball sets a steer off on the spot
        P.hurtCritter(g, c, dmg, true);
      }
      if (g.props.length) {
        const px = o.x, py = o.y;
        for (const p of P.near(g, o.x, o.y, o.r + 4)) {
          if (p.state !== 'up' || !P.touches(p, o.x, o.y, o.r + 0.5)) continue;
          const K = P.KINDS[p.kind];
          if (K.flammable) P.ignite(g, p);
          // stone (solid, and nothing that burns) takes the knock, once per ball
          else if (K.solid && !o.hit.includes(p.id)) {
            o.hit.push(p.id);
            P.hitProp(g, p, dmg * BALL.stone, Math.atan2(o.vy, o.vx));
            for (let i = 0; i < 6; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 50, (g.rng() - 0.5) * 50, 0.35, g.rng() < 0.5 ? 'ember' : 'dust');
          }
        }
        // and anything solid still standing stops it
        P.solidPush(g, o, o.r);
        const mx = o.x - px, my = o.y - py, ml = Math.hypot(mx, my);
        if (ml > 0.001) { const v = (o.vx * mx + o.vy * my) / ml; if (v < 0) { o.vx -= v * mx / ml; o.vy -= v * my / ml; } }
      }
      if (g.rng() < 0.35) part(g, o.x + (g.rng() - 0.5) * 3, o.y - 1, (g.rng() - 0.5) * 8, -6 - g.rng() * 10, 0.3 + g.rng() * 0.3, g.rng() < 0.6 ? 'flame' : 'ember');
      if (o.t >= BALL.life) {
        o.done = true;
        for (let i = 0; i < 6; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 24, (g.rng() - 0.5) * 24, 0.4, 'ember');
      }
    }
    g.balls = bs.filter(o => !o.done);
  }
  if (g.steam.length) {
    for (const s of g.steam) s.t += dt;
    g.steam = g.steam.filter(s => s.t < s.life);
  }
}

function stun(g, u, t) {
  if (u.role === 'rider') {
    if (u.mounted) { u.mounted = false; u.horse.tx = clamp(u.x + (g.rng() - 0.5) * 60, AR.x0 + 15, AR.x1 - 15); u.horse.ty = clamp(u.y + (g.rng() - 0.5) * 40, AR.y0 + 10, AR.y1 - 10); }
    u.state = 'stun'; u.stunT = t + 0.8;
    return;
  }
  u.stun = t;
  u.cast = 0;
}

export const zoneFace = (g, k) => g.boss.face + (g.abil[k].back ? Math.PI : 0);

export function inZone(g, k, x, y, pad = 0) {
  const b = g.boss, d = g.abil[k];
  const dx = x - b.x, dy = y - b.y, dist = Math.hypot(dx, dy);
  if (k === 'beam') return beamLane(g, x, y, pad) > 0;   // side columns and all
  if (k === 'charge') {
    // a lane straight ahead
    const c = Math.cos(b.face), s = Math.sin(b.face), lx = dx * c + dy * s, ly = -dx * s + dy * c;
    return lx > -4 && lx < d.range + pad && Math.abs(ly) < d.width + pad;
  }
  if (dist > d.range + pad) return false;
  if (k === 'stomp' || k === 'roar' || k === 'shake') return true;
  if (dist < 6) return true;
  return Math.abs(angDiff(Math.atan2(dy, dx), zoneFace(g, k))) < d.arc / 2 + pad / dist;
}

// which telegraph the adventurers are currently trying to get out of
export function telegraph(g) {
  const a = g.boss.act;
  if (!a) return null;
  if (a.kind === 'breath' || a.kind === 'beam') return a.kind;
  if ((a.kind === 'swipe' || a.kind === 'stomp' || a.kind === 'tail' || a.kind === 'charge') && !a.fired) return a.kind;
  return null;
}

function hurtBoss(g, amt, u) {
  const b = g.boss;
  if (b.evade || b.dead || g.walkoff || g.scene || g.entering) return;   // nothing touches you on the way out (or in)
  let dmg = amt * (1 + NG_HIT * g.ng);
  // the bone priests' ward takes it first
  if (b.ward > 0) { const w = Math.min(b.ward, dmg); b.ward -= w; dmg -= w; b.wardHit = 0.15; }
  const before = b.hp;
  b.hp -= dmg;
  if (dmg > 0) b.flash = 0.06;
  b.calmT = 0;
  g.blame[u.party.type] += amt;
  u.party.hitT = g.t;
  if (b.hp <= 0) {
    b.hp = 0; b.dead = true; b.act = null; b.taunt = null;
    // what landed the last blow, when it was something the game over screen has a line for
    g.deathBy = u.shot ? { kind: u.shot, dmg: Math.round(dmg), left: Math.max(1, Math.ceil(before)) } : null;
    g.events.push('bossdie');
    g.shake = 0.6;
    for (const p of g.parties) for (const v of alive(p)) if (g.rng() < 0.15) bark(g, v, pick(g, BARK.dance));
    dropLoot(g);
  }
}

// ---------------------------------------------------------------------------------------------- the loot

// A dead boss drops tiny gold coins and bits of gear (swords, axes, helms, shields, chestplates) that pop out of it
// and land all around. Any raid still standing on screen then does what raids do: the healers rez everyone, and
// they talk about the loot, and whenever a piece of gear comes up a few of them /roll for it.
const LOOT_GEAR = ['sword', 'axe', 'helm', 'shield', 'chest', 'staff', 'boots'];
const LOOT_TALK = {
  sword: ['NEED ON SWORD', 'SWORD IS BIS', 'THAT SWORD THO', 'MS ROLL SWORD'], axe: ['AXE!!', 'NEED AXE', 'BIG AXE ME PLS', 'AXE IS MINE'],
  helm: ['HELM DROPPED', 'NEED HELM', 'HELM FOR TANK', 'MY HELM'], shield: ['SHIELD = TANK', 'SHIELD PLS', 'NEED SHIELD'],
  chest: ['PLATE CHEST!', 'CHEST IS BIS', 'NEED CHEST'], staff: ['STAFF FOR ME', 'CASTER STAFF', 'NEED STAFF'], boots: ['BOOTS!', 'NEED BOOTS', 'SPEED BOOTS?'],
};
const LOOT_CHAT = ['LOOT!', 'GZ', 'GOLD!!', 'WHO LOOTS?', 'MASTER LOOTER?', 'DKP?', 'LOOT COUNCIL', 'NO NINJAS', 'FUR IS MINE', 'GG', 'FIRST KILL',
  'SCREENSHOT', 'GZ ALL', 'PASS', 'GREED', 'NEED', 'REZ ME', 'OUT OF MANA', 'SO MUCH GOLD', 'SPLIT THE GOLD'];
function dropLoot(g) {
  const b = g.boss;
  g.loot ||= [];
  const n = 26 + Math.floor(g.rng() * 10), gear = 5 + Math.floor(g.rng() * 3);
  for (let i = 0; i < n + gear; i++) {
    const a = g.rng() * TAU, s = 28 + g.rng() * 52;
    const kind = i < gear ? LOOT_GEAR[Math.floor(g.rng() * LOOT_GEAR.length)] : 'coin';
    g.loot.push({ kind, x: b.x + Math.cos(a) * 3, y: b.y + Math.sin(a) * 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6,
      z: 6 + g.rng() * 4, vz: 40 + g.rng() * 50, rot: g.rng() * TAU, spin: (g.rng() - 0.5) * 16, t: 0, seed: g.rng() });
  }
  g.lootChat = { t: 1.2, rolls: [], gear: g.loot.filter(l => l.kind !== 'coin').map(l => l.kind) };
  g.events.push('loot');
}
const visible = u => u.x > V.x - 4 && u.x < V.x + W + 4 && u.y > V.y - 4 && u.y < V.y + H + 4;
function updateLoot(g, dt) {
  for (const l of g.loot || []) {
    l.t += dt;
    if (l.z <= 0 && l.vz <= 0) continue;
    l.vz -= 260 * dt; l.z += l.vz * dt;
    l.x += l.vx * dt; l.y += l.vy * dt; l.rot += l.spin * dt;
    if (l.z <= 0) {
      l.z = 0;
      if (l.vz < -40) { l.vz = -l.vz * 0.35; l.vx *= 0.5; l.vy *= 0.5; l.spin *= 0.5; if (l.kind === 'coin' && g.rng() < 0.3) g.events.push('coin'); }
      else { l.vz = 0; l.vx = l.vy = l.spin = 0; }
    }
  }
  const b = g.boss, c = g.lootChat;
  if (!b.dead || !c) return;
  const here = g.units.filter(u => !u.dead && !u.gone && u.role !== 'rider' && !isPet(u) && visible(u));
  // the healers bring everyone back, one after another
  for (const h of here) {
    if (h.role !== 'healer') continue;
    h.rezT = (h.rezT ?? 0.6 + g.rng() * 0.8) - dt;
    if (h.rezT > 0) continue;
    h.rezT = 0.9 + g.rng() * 0.7;
    const k = g.corpses.filter(k => k.u && !k.u.gone && k.u.role !== 'rider' && !isPet(k.u) && visible(k))
      .sort((a, z) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(z.x - h.x, z.y - h.y))[0];
    if (!k) continue;
    const u = k.u;
    g.corpses.splice(g.corpses.indexOf(k), 1);
    u.dead = false; u.hp = u.maxhp * 0.6; u.x = k.x; u.y = k.y; u.fear = 0; u.stun = 0; u.burn = null; u.poison = null; u.charred = false; u.zapT = 0;
    u.state = 'fight'; u.dance = g.rng() * 3;
    if (u.party) u.party.deadList = u.party.deadList.filter(d => d.u !== u);
    g.units.push(u);
    if (g.rng() < 0.5) bark(g, h, pick(g, ['REZZING', 'REZ INC', 'UP YOU GET', 'ACCEPT REZ', 'REZZED']));
    for (let i = 0; i < 12; i++) { const a = g.rng() * TAU; part(g, u.x, u.y - 2, Math.cos(a) * 18, Math.sin(a) * 18 - 10, 0.6, 'heal'); }
    g.events.push('rez');
  }
  // the talk: mostly about the loot; a piece of gear named gets a few /rolls a moment later
  for (const r of c.rolls) {
    r.t -= dt;
    if (r.t > 0 || r.done) continue;
    r.done = true;
    if (r.u.dead || r.u.gone) continue;
    bark(g, r.u, '/ROLL');
    text(g, r.u.x, r.u.y - 15, `ROLLS ${1 + Math.floor(g.rng() * 100)}`, 'gold', 1.6);
  }
  c.rolls = c.rolls.filter(r => !r.done);
  c.t -= dt;
  if (c.t > 0 || !here.length) return;
  c.t = 0.55 + g.rng() * 0.6;
  const u = pick(g, here);
  if (c.gear.length && g.rng() < 0.5) {
    const kind = pick(g, c.gear);
    bark(g, u, pick(g, LOOT_TALK[kind]));
    const others = here.filter(v => v !== u).sort(() => g.rng() - 0.5).slice(0, 1 + Math.floor(g.rng() * 3));
    [u, ...others].forEach((v, i) => c.rolls.push({ u: v, t: 0.7 + i * (0.35 + g.rng() * 0.3) }));
  } else bark(g, u, pick(g, LOOT_CHAT));
}

// ---------------------------------------------------------------------------------------------- director

function edgeSpot(g, avoid) {
  for (let tries = 0; ; tries++) {
    // a level can shut some edges (map.edges, e.g. [0, 1, 3]) and narrow the side band (map.sideBand: [y0, y1] on screen)
    const sides = g.map.edges, s = sides ? sides[Math.floor(g.rng() * sides.length)] : Math.floor(g.rng() * 4);
    const along = g.rng(), sb = g.map.sideBand || [40, 140], sy = V.y + sb[0] + along * (sb[1] - sb[0]);
    let e;
    if (s === 0) e = { x: V.x - 8, y: sy, nx: 1, ny: 0 };
    else if (s === 1) e = { x: V.x + W + 8, y: sy, nx: -1, ny: 0 };
    else if (s === 2) e = { x: V.x + 30 + along * 260, y: V.y + 6, nx: 0, ny: 1 };
    else e = { x: V.x + 30 + along * 260, y: V.y + H + 4, nx: 0, ny: -1 };
    if (!avoid || tries > 6 || Math.hypot(e.x - g.boss.x, e.y - g.boss.y) > 110) return e;
  }
}

// 5-mans and horse guys all level long. On patrol, a 25-man raid from lap 10 and the 40-man at lap 20; on chaos levels
// the same at Chaos 50% and 100%; after the 40-man nothing else comes. Timed levels get a raid every couple of minutes.
function director(g) {
  const d = g.dir, mode = g.map.mode;
  if (g.boss.dead || d.final || g.clear || g.won || g.lull || g.scene || g.map.level.noHeroes) return;
  const raidUp = g.parties.some(p => p.type === 'raid');
  if (mode === 'timed') {
    if (!raidUp && g.t - g.levelT0 > 55 && g.t - d.lastRaid > 110) { spawnRaid(g, d.raids % 3 === 2 ? 40 : 25); d.lastRaid = g.t; return; }
  } else {
    const prog = mode === 'patrol' ? g.lapsMap / FINAL_LAPS : g.chaos;
    if (prog >= 1) { d.final = true; spawnRaid(g, 40, true); return; }
    if (prog >= RAID_LAPS / FINAL_LAPS && !raidUp && g.t - d.lastRaid > (d.raids ? 80 : 0)) { spawnRaid(g, 25); d.lastRaid = g.t; return; }
  }
  if (g.map.level.noHeroes || g.lull) return;
  // what comes next is settled as soon as the last one arrives, so the weak spot can start to glow ahead of a horse guy
  const riders = g.parties.filter(p => p.type === 'rider').length;
  d.nextType ||= ['dungeon', 'rider', 'dungeon'][d.n] || (riders < (g.map.n > 2 ? 2 : 1) && g.rng() < 0.3 ? 'rider' : 'dungeon');
  if (g.t < d.next) return;
  if (g.units.length > 60 || g.boss.evade) { d.next = g.t + 4; return; }
  let type = d.nextType;
  d.nextType = null;
  if (type === 'rider' && riders >= (g.map.n > 2 ? 2 : 1) && d.n >= 3) type = 'dungeon';
  if (type === 'rider') spawnRider(g);
  else { spawnDungeon(g); if (d.n > 6 && g.rng() < 0.3) spawnDungeon(g, true); }
  d.n++;
  d.next = g.t + (Math.max(14, 30 - d.n * 1.2 - g.map.n * 2) + g.rng() * 8) / (1 + NG_PACE * g.ng);
}

export function newParty(g, type) {
  // every party is a little better geared than the last, and every map is harder than the one before
  const power = type === 'rider' ? 1 : 1 + (g.map.n - 1) * 0.28 + (type === 'raid' ? g.dir.raids * 0.05 : g.dir.n * 0.05);
  const p = { id: g.nextId++, type, power, units: [], skill: SKILL[type], engaged: false, done: false, fleeing: false, t: 0, brez: 0, deadList: [], barkT: 3 };
  g.parties.push(p);
  return p;
}

export function mkUnit(g, p, cls, x, y) {
  const c = CLASS[cls];
  const u = {
    id: g.nextId++, party: p, cls, role: c.role, x, y, hp: c.hp * p.power * (1 + NG_HP * g.ng), maxhp: c.hp * p.power * (1 + NG_HP * g.ng), spd: c.spd, atk: g.rng() * c.rate, cast: 0,
    state: 'travel', kx: 0, ky: 0, hit: 0, dead: false, gone: false, moving: false, fx: 1, walk: g.rng() * 10,
    slotA: 0, slotD: 0, fear: 0, stun: 0, slow: 1, react: Infinity, willDodge: false, inFire: false, fireOk: false, tauntCd: 4 + g.rng() * 6,
  };
  g.units.push(u); p.units.push(u);
  return u;
}

const isPet = u => !!CLASS[u.cls].pet;

// a 5-man: a tank, a healer, and three DPS drawn from the six DPS classes, no two the same. So some have a hunter,
// some a warlock, some neither.
function dungeonComp(g) {
  const pool = ['rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter'];
  const comp = ['warrior', g.rng() < 0.5 ? 'priest' : 'druid'];
  for (let i = 0; i < 3; i++) comp.push(pool.splice(Math.floor(g.rng() * pool.length), 1)[0]);
  return comp;
}

// a hunter brings a beast; a warlock brings a voidwalker (melee) or an imp (caster). Returns the pet, or null.
function spawnPet(g, p, u, base) {
  const cls = u.cls === 'hunter' ? 'pet' : u.cls === 'warlock' ? (g.rng() < 0.5 ? 'voidwalker' : 'imp') : null;
  if (!cls) return null;
  const pet = mkUnit(g, p, cls, u.x + 2, u.y + 1);
  pet.owner = u;
  if (pet.role === 'ranged') { pet.slotA = base + (g.rng() - 0.5) * 1.6; pet.slotD = 36 + g.rng() * 10; }
  else { pet.slotA = (g.rng() - 0.5) * 2; pet.slotD = g.rng() * 3; }
  return pet;
}

function spawnDungeon(g, quiet) {
  const p = newParty(g, 'dungeon');
  const e = edgeSpot(g, true);
  const base = Math.atan2(e.y - g.boss.y, e.x - g.boss.x);
  const comp = dungeonComp(g);
  comp.forEach((cls, i) => {
    const u = mkUnit(g, p, cls, e.x - e.nx * i * 3 + (g.rng() - 0.5) * 8, e.y - e.ny * i * 3 + (g.rng() - 0.5) * 8);
    u.slotA = u.role === 'melee' ? (g.rng() - 0.5) * 1.6 : base + (g.rng() - 0.5) * 1.6;
    u.slotD = u.role === 'healer' ? 52 + g.rng() * 8 : u.role === 'ranged' ? 44 + g.rng() * 12 : g.rng() * 3;
    u.home = { x: u.x + e.nx * 14, y: u.y + e.ny * 14 };
    const pet = spawnPet(g, p, u, base);
    if (pet && cls === 'hunter') pet.state = 'pull';   // the hunter's pet has ideas of its own
  });
  const afk = alive(p).filter(u => (u.role === 'ranged' || u.role === 'melee') && !isPet(u));
  if (g.rng() < 0.55) { const u = pick(g, afk); u.state = 'afk'; u.afk = 7 + g.rng() * 6; }
  if (!quiet) banner(g, 'A 5-MAN HAS ZONED IN', 'TANK, HEALER, THREE DPS. ONE IS AFK.');
  g.events.push('horn');
}

function spawnRaid(g, size, final) {
  const p = newParty(g, 'raid');
  p.final = !!final;
  p.brez = final ? 2 : 1;
  g.dir.raids++;
  const e = edgeSpot(g, true);
  const cols = size <= 25 ? 5 : Math.ceil(Math.sqrt(size * 1.4)), sp = size <= 25 ? 6 : 5;
  const half = (cols - 1) / 2 * sp, depth = (Math.ceil(size / cols) - 1) * sp * 0.8;
  // staging spot just inside the edge they came from, with the whole block clear of the HUD
  let sx = clamp(e.x + e.nx * 40, V.x + 40, V.x + W - 40), sy = clamp(e.y + e.ny * 40, V.y + 48, V.y + H - 62);
  if (e.nx) sy = clamp(sy, V.y + 38 + half, V.y + H - 44 - half);
  else { sx = clamp(sx, V.x + 12 + half, V.x + W - 12 - half); sy = e.ny > 0 ? Math.max(sy, V.y + 38 + depth) : Math.min(sy, V.y + H - 30 - depth); }
  sx = clamp(sx, AR.x0 + 10, AR.x1 - 10); sy = clamp(sy, AR.y0 + 10, AR.y1 - 10);
  p.stage = { x: sx, y: sy };
  const base = Math.atan2(sy - g.boss.y, sx - g.boss.x);
  const comp = raidComp(g, size);
  const nMelee = comp.filter(c => CLASS[c].role === 'melee').length;
  const px = -e.ny, py = e.nx;   // along the edge
  let tank = 0, mi = 0;
  comp.forEach((cls, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const ox = (col - (cols - 1) / 2) * sp, oy = row * sp;
    const u = mkUnit(g, p, cls, e.x + px * ox - e.nx * oy, e.y + py * ox - e.ny * oy);
    u.stage = { x: sx + px * ox - e.nx * oy * 0.8, y: sy + py * ox - e.ny * oy * 0.8 };
    if (u.role === 'tank') u.slot = tank++;
    u.slotA = u.role === 'melee' ? ((mi++) / Math.max(1, nMelee - 1) - 0.5) * 2.2 : base + (g.rng() - 0.5) * 2.6;
    u.slotD = u.role === 'healer' ? 54 + g.rng() * 10 : u.role === 'ranged' ? 44 + g.rng() * 16 : g.rng() * 4;
    if (cls === 'warlock') { const pet = spawnPet(g, p, u, base); pet.stage = { x: u.stage.x + 2, y: u.stage.y + 1 }; }
  });
  p.leader = p.units[0];
  if (final) banner(g, 'A 40-MAN RAID HAS ENTERED', 'THE BIG ONE. NOTHING ELSE IS COMING.', 4);
  else banner(g, `A ${size}-MAN RAID HAS ENTERED`, 'THEY HAVE WATCHED A GUIDE.');
  g.events.push('raidhorn');
}

function spawnRider(g) {
  const p = newParty(g, 'rider');
  const e = edgeSpot(g, false);
  const u = mkUnit(g, p, 'rider', e.x, e.y);
  u.state = 'arrive'; u.mounted = true; u.grip = 100; u.hface = 0;
  u.horse = { x: e.x, y: e.y, face: 0, walk: 0 };
  p.engaged = true;
  banner(g, 'A QUIET MAN ON A HORSE', 'HE WANTS TO CLIMB YOUR FUR.');
  g.events.push('neigh');
}

// the class list of a raid of a given size: tanks, a fifth healers, the rest DPS, melee and ranged alternating. Any
// ranged place may go to a warlock (who brings a pet): two of them at most in a 25-man, three in a 40-man, often none.
function raidComp(g, size) {
  const tanks = 2 + Math.floor((size - 25) / 15), healers = Math.round(size * 0.2), dps = size - tanks - healers;
  const melee = ['rogue', 'berserker', 'paladin'], ranged = ['mage', 'hunter'];
  const comp = [], maxLocks = size >= 40 ? 3 : 2;
  let locks = 0;
  for (let i = 0; i < tanks; i++) comp.push('warrior');
  for (let i = 0; i < healers; i++) comp.push(i % 2 ? 'druid' : 'priest');
  for (let i = 0; i < dps; i++) {
    if (i % 2 === 0) { comp.push(melee[(i >> 1) % 3]); continue; }
    const lock = locks < maxLocks && g.rng() < 0.16;
    if (lock) locks++;
    comp.push(lock ? 'warlock' : ranged[(i >> 1) % 2]);
  }
  return comp;
}

// heroes stationed at a post (see LAPI.garrison), in a loose block around (x, y)
function garrison(g, o) {
  const size = o.size || 5, raid = size > 5;
  const p = newParty(g, raid ? 'raid' : 'dungeon');
  const normal = p.power;   // what the director's heroes of this kind have on this level
  if (o.power) p.power = o.power;
  p.post = { x: o.x, y: o.y };
  p.guard = o.guard || (raid ? 60 : 56);
  if (raid) { p.brez = 1; g.dir.raids++; }
  const comp = o.comp || (raid ? raidComp(g, size) : dungeonComp(g));   // (o.comp: the classes, if the level picks them)
  const cols = raid ? Math.ceil(Math.sqrt(size * 1.4)) : 3, sp = o.spread || (raid ? 5 : 6), rows = Math.ceil(comp.length / cols);
  const face = Math.atan2(g.boss.y - o.y, g.boss.x - o.x);
  const nMelee = comp.filter(c => CLASS[c].role === 'melee').length;
  let tank = 0, mi = 0;
  comp.forEach((cls, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const x = o.x + (col - (cols - 1) / 2) * sp + (g.rng() - 0.5) * 1.5, y = o.y + (row - (rows - 1) / 2) * sp * 0.8;
    const u = mkUnit(g, p, cls, x, y);
    u.state = 'post'; u.post = { x, y }; u.fx = Math.cos(face) >= 0 ? 1 : -1;
    if (u.role === 'tank') u.slot = tank++;
    u.slotA = u.role === 'melee' ? (raid ? ((mi++) / Math.max(1, nMelee - 1) - 0.5) * 2.2 : (g.rng() - 0.5) * 1.6) : face + Math.PI + (g.rng() - 0.5) * 2.2;
    u.slotD = u.role === 'healer' ? 52 + g.rng() * 10 : u.role === 'ranged' ? 44 + g.rng() * 14 : g.rng() * 3;
    if (o.pets !== false && (cls === 'warlock' || (cls === 'hunter' && !raid))) { const pet = spawnPet(g, p, u, face + Math.PI); pet.state = 'post'; pet.post = { x: x + 2, y: y + 1 }; }
  });
  // o.hp: their health as a multiple of what a hero of the same class sent by the director would have here (1.15: 15%
  // more), whatever o.power does to how hard they hit. Pets included.
  if (o.hp) for (const u of p.units) u.hp = u.maxhp = u.maxhp / p.power * normal * o.hp;
  p.leader = p.units[0];
  return p;
}

function spawnKing(g, o) {
  const p = newParty(g, 'dungeon');
  p.king = true; p.post = { x: o.x, y: o.y }; p.power = 1;
  p.skill = { react: 0.9, dodge: 0.15, fire: 0 };
  const u = mkUnit(g, p, 'king', o.x, o.y);
  u.hp = u.maxhp = o.hp || CLASS.king.hp;
  u.state = 'post'; u.post = { x: o.x, y: o.y }; u.king = true;
  return u;
}

function scatter(g, p) {
  p.fleeing = true;
  for (const u of alive(p)) { u.state = 'flee'; u.exit = nearestExit(u); u.fear = 0; }
}

// ---------------------------------------------------------------------------------------------- parties

const alive = p => p.units.filter(u => !u.dead && !u.gone);

function engage(g, p, why) {
  if (p.engaged) return;
  p.engaged = true; p.engT = g.t;
  p.countdown = null;
  for (const u of p.units) if ((u.state === 'travel' || u.state === 'stage' || u.state === 'post') && u.role !== 'king') u.state = 'fight';
  g.events.push('engage');
  const u = alive(p).find(v => !isPet(v));
  if (u) bark(g, u, why === 'pet' ? pick(g, BARK.pet) : why === 'early' ? pick(g, BARK.pull) : p.type === 'raid' ? 'GO GO GO' : 'GOGO');
}

function updateParty(g, p, dt) {
  p.t += dt;
  const live = alive(p);
  if (!live.length) { finishParty(g, p); return; }
  if (p.type === 'rider') return;
  const b = g.boss;

  if (p.post && !g.clear && !g.won) {
    // a garrison: stays home until the boss comes close. Once it is in the fight it stays in it, however far it is led
    // (no leash: drawing a garrison away from its post is a fair, risky play, not something to reset)
    if (p.king) return;
    if (!p.engaged) {
      const near = live.find(u => Math.hypot(u.x - b.x, u.y - b.y) < p.guard);
      if (near) engage(g, p, near.role === 'pet' ? 'pet' : 'near');
      return;
    }
  }
  if (!p.engaged && !g.clear) {
    // anyone wandering too close, or a pet with ideas, starts the fight
    const near = live.find(u => u.state !== 'afk' && Math.hypot(u.x - b.x, u.y - b.y) < (p.type === 'raid' ? 52 : ENGAGE_R));
    if (near) engage(g, p, near.role === 'pet' ? 'pet' : p.type === 'raid' ? 'early' : 'near');
    else if (p.type === 'raid') {
      const staged = (live.every(u => u.state === 'stage') && p.t > 5) || p.t > 10;
      if (staged && !p.countdown) { p.countdown = 5.99; }
      if (p.countdown) {
        const before = Math.ceil(p.countdown);
        p.countdown -= dt;
        if (Math.ceil(p.countdown) !== before && p.countdown > 0) { g.events.push('tick'); banner(g, `PULL IN ${Math.ceil(p.countdown)}`, null, 1.1); }
        if (p.countdown <= 0) engage(g, p, 'timer');
      }
    }
  }

  // chatter: whatever fits the moment, else the usual
  p.barkT -= dt;
  if (p.barkT <= 0) {
    p.barkT = (p.type === 'raid' ? 2.6 : 4) + g.rng() * 3;
    const u = pick(g, live);
    if (!isPet(u) && !g.clear) {
      let list = p.type === 'raid' ? (p.engaged ? BARK.raidFight : BARK.raidIdle) : (p.engaged ? BARK.dungeonFight : BARK.dungeonIdle);
      if (p.engaged && g.adds.length && g.rng() < 0.3) list = BARK.adds;
      if (p.engaged && b.hp < b.maxhp * 0.3 && g.rng() < 0.4) list = BARK.execute;
      bark(g, u, pick(g, list));
    }
  }

  // the battle res
  if (p.brez > 0 && p.engaged && !p.fleeing && p.deadList.length) {
    const healer = live.find(u => u.role === 'healer');
    const c = p.deadList.find(c => g.t - c.t > 4 && g.corpses.some(k => k.u === c.u));
    if (healer && c && g.rng() < 0.3 * dt) {
      p.brez--;
      p.deadList.splice(p.deadList.indexOf(c), 1);
      const u = c.u;
      u.dead = false; u.hp = u.maxhp * 0.5; u.state = 'fight'; u.x = c.x; u.y = c.y; u.fear = 0; u.stun = 0; u.burn = null; u.charred = false;
      g.units.push(u);
      g.corpses = g.corpses.filter(k => k.u !== u);
      bark(g, healer, 'BREZ!');
      for (let i = 0; i < 12; i++) { const a = g.rng() * TAU; part(g, u.x, u.y - 2, Math.cos(a) * 18, Math.sin(a) * 18 - 10, 0.6, 'heal'); }
      g.events.push('rez');
    }
  }

  // morale: a raid with only a few left, or with nobody left to stand in front, may give up. A raid that decided
  // to stay thinks again every 12 s, so a handful of casters can never hold a map open forever.
  p.fleeT = (p.fleeT || 0) - dt;
  if (p.engaged && p.fleeing !== true && p.fleeT <= 0) {
    const noFront = p.type === 'raid' && live.length <= p.units.length * 0.35 && !live.some(u => u.role === 'tank' || u.role === 'melee');
    const few = p.type === 'raid' ? live.length <= Math.max(3, Math.round(p.units.length * 0.12)) : (live.length === 1 && live[0].role === 'healer' && p.units.length > 2);
    if ((few || noFront) && (noFront || g.rng() < 0.55)) {
      p.fleeing = true;
      bark(g, live[0], noFront ? 'NO TANK. WIPE IT' : p.type === 'raid' ? pick(g, BARK.flee) : 'NOPE');
      for (const u of live) { u.state = 'flee'; u.exit = nearestExit(u); }
    } else if (few) { p.fleeing = 'no'; p.fleeT = 12; }
  }
}

function finishParty(g, p) {
  p.done = true;
  if (p.king) return;   // the level makes its own fuss about the king
  const esc = p.units.filter(u => u.gone).length;
  if (p.final && !g.boss.dead) { mapCleared(g, esc); return; }
  if (esc && (g.boss.dead || g.clear || g.won)) return;
  if (p.type === 'rider') {
    if (esc) return;
    g.wipes.rider++;
    banner(g, 'HORSE GUY DEFEATED', 'THE HORSE SEEMS RELIEVED.');
    g.events.push('wipe');
    return;
  }
  if (esc) {
    banner(g, esc === 1 ? 'ONE GOT AWAY' : `${esc} GOT AWAY`, 'NO WIPE BONUS. THEY WILL TELL OTHERS.');
    return;
  }
  const pts = Math.round(WIPE[p.type] * g.mult);
  addScore(g, pts);
  g.wipes[p.type]++;
  banner(g, p.type === 'raid' ? 'RAID WIPED' : 'PARTY WIPED', `+${pts}` + (p.type === 'raid' ? '  SEE YOU NEXT RESET' : ''));
  g.events.push('wipe');
}

// the 40-man is done: everyone else logs off, and the store opens once the field is empty
function mapCleared(g, esc) {
  if (g.clear) return;
  g.clear = { t: 0 };
  beatLevel(g);
  const pts = esc ? 0 : Math.round(WIPE.final * g.mult);
  if (pts) { addScore(g, pts); g.wipes.final++; }
  banner(g, 'LEVEL CLEARED', pts ? `+${pts}. THE HOARD OPENS IN A MOMENT.` : 'SOME GOT AWAY. THE HOARD OPENS IN A MOMENT.', 5);
  g.events.push('clear');
  sendHome(g);
}

// a level that ends some other way (a wall knocked down, the castle reached)
function levelCleared(g, title = 'LEVEL CLEARED', sub = 'THE HOARD OPENS IN A MOMENT.') {
  if (g.clear || g.won) return;
  g.clear = { t: 0 };
  beatLevel(g);
  banner(g, title, sub, 5);
  g.events.push('clear');
  sendHome(g);
}

// the castle is down: every hero left runs, and after a moment the game is won
function winGame(g) {
  if (g.won) return;
  g.won = true; g.winT = 0; g.dir.final = true;
  beatLevel(g);
  wonLoop(g);
  banner(g, 'THE KINGDOM IS RUBBLE', 'EVERY HERO LEFT IS RUNNING. YOU WIN.', 7);
  g.events.push('clear');
  sendHome(g);
}

function sendHome(g) {
  g.boss.act = null; g.boss.taunt = null;
  for (const u of g.units) {
    if (u.dead || u.gone) continue;
    if (u.role === 'rider') { u.state = 'leave'; u.mounted = true; u.exit = nearestExit(u); continue; }
    u.state = 'flee'; u.exit = nearestExit(u); u.fear = 0; u.stun = 0;
    if (g.rng() < 0.15) bark(g, u, pick(g, BARK.logoff));
  }
}

function nearestExit(u) {
  const opts = [{ x: V.x - 12, y: u.y }, { x: V.x + W + 12, y: u.y }, { x: u.x, y: V.y - 12 }, { x: u.x, y: V.y + H + 12 }];
  return opts.reduce((a, c) => Math.hypot(c.x - u.x, c.y - u.y) < Math.hypot(a.x - u.x, a.y - u.y) ? c : a);
}

// ---------------------------------------------------------------------------------------------- units

function moveTo(u, tx, ty, spd, dt) {
  spd *= u.slow ?? 1;
  const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
  if (d < 0.6) { u.moving = false; return true; }
  if (u.root > 0) { u.moving = false; return d < 2; }   // frozen to the ice
  const s = Math.min(d, spd * dt);
  u.x += dx / d * s; u.y += dy / d * s;
  u.moving = true;
  if (Math.abs(dx) > 0.3) u.fx = dx > 0 ? 1 : -1;
  u.walk += s * 0.5;
  return d < 2;
}
function moveDir(u, dx, dy, spd, dt) {
  if (u.root > 0) { u.moving = false; return; }
  spd *= u.slow ?? 1;
  const d = Math.hypot(dx, dy) || 1;
  u.x += dx / d * spd * dt; u.y += dy / d * spd * dt;
  u.moving = true;
  if (Math.abs(dx) > 0.1) u.fx = dx > 0 ? 1 : -1;
  u.walk += spd * dt * 0.5;
}
function clampArena(u) {
  u.x = clamp(u.x, AR.x0, AR.x1);
  u.y = clamp(u.y, AR.y0 - 6, AR.y1 + 8);
}
const hittable = u => !u.dead && !u.gone && !(u.role === 'rider' && u.state === 'climb');

function knock(u, b, kb) {
  const dx = u.x - b.x, dy = u.y - b.y, d = Math.hypot(dx, dy) || 1;
  u.kx += dx / d * kb * 5; u.ky += dy / d * kb * 5;
}

function escapeDir(g, k, u) {
  const b = g.boss, d = g.abil[k];
  const dx = u.x - b.x, dy = u.y - b.y, dist = Math.hypot(dx, dy) || 1;
  if (k === 'stomp') return { x: dx / dist, y: dy / dist };
  if (k === 'charge' || k === 'beam') { const s = (-dx * Math.sin(b.face) + dy * Math.cos(b.face)) >= 0 ? 1 : -1; return { x: -Math.sin(b.face) * s, y: Math.cos(b.face) * s }; }
  const f = zoneFace(g, k);
  const ad = angDiff(Math.atan2(dy, dx), f);
  const radial = d.range + 4 - dist;
  const lateral = dist * (d.arc / 2 + 0.2 - Math.abs(ad));
  if (lateral < radial) { const s = ad >= 0 ? 1 : -1; return { x: -Math.sin(f) * s, y: Math.cos(f) * s }; }
  return { x: dx / dist, y: dy / dist };
}

function fireAt(g, x, y) {
  for (const f of g.fires) if (f.t < f.life - 0.4 && Math.hypot(x - f.x, y - f.y) < f.r) return f;
  return null;
}
export function onIce(g, x, y) {
  for (const i of g.ice) if (i.t < i.life - 0.5 && Math.hypot(x - i.x, y - i.y) < i.r) return true;
  return false;
}
// how fast anyone can walk here for the ice: 1 off it, ICE_SLOW on it, slower still on the last level's
export function iceSlow(g, x, y) {
  let f = 1;
  for (const i of g.ice) if (i.t < i.life - 0.5 && Math.hypot(x - i.x, y - i.y) < i.r) f = Math.min(f, i.slow || ICE_SLOW);
  return f;
}

function fightSpot(g, u) {
  const b = g.boss;
  let a, d;
  if (u.role === 'tank') { a = b.face + [0, 0.95, -0.95, 0.5, -0.5][(u.slot || 0) % 5]; d = b.r + 5; }
  else if (u.role === 'melee' || u.role === 'pet') { a = b.face + Math.PI + u.slotA; d = b.r + 4 + u.slotD; }
  else { a = u.slotA; d = u.slotD; }
  return { x: clamp(b.x + Math.cos(a) * d, AR.x0, AR.x1), y: clamp(b.y + Math.sin(a) * d, AR.y0, AR.y1) };
}

function updateUnit(g, u, dt) {
  const b = g.boss, p = u.party;
  u.hit = Math.max(0, u.hit - dt);
  u.x += u.kx * dt; u.y += u.ky * dt;
  const k = Math.exp(-9 * dt); u.kx *= k; u.ky *= k;
  u.slow = iceSlow(g, u.x, u.y) * (g.props.length ? P.slowAt(g, u.x, u.y) : 1);
  if (u.root > 0) u.root -= dt;
  if (u.encase > 0) u.encase -= dt;
  if (u.role === 'rider') { updateRider(g, u, dt); return; }
  if (b.dead && !u.burn) { u.moving = false; u.dance = (u.dance || g.rng() * 3) + dt; return; }   // (anyone alight burns on)

  // fire on the ground
  const f = fireAt(g, u.x, u.y);
  if (f) {
    if (!u.inFire) {
      u.inFire = true;
      u.fireOk = g.rng() < p.skill.fire;
      if (u.fireOk && g.rng() < 0.6) bark(g, u, pick(g, BARK.fire));
    }
    u.fireT = g.t;
    hurt(g, u, 32 * dt);
    if (u.dead) return;
  } else u.inFire = false;
  if (u.burn) { burnStep(g, u, dt); return; }
  if (u.zapT > g.t) { u.moving = false; u.cast = 0; return; }   // the beam has them: rattling on the spot

  if (u.stun > 0) { u.stun -= dt; u.moving = false; u.cast = 0; return; }
  if (u.state === 'flee') {
    moveTo(u, u.exit.x, u.exit.y, u.spd * 0.95, dt);
    if (u.x < V.x - 10 || u.x > V.x + W + 10 || u.y < V.y - 10 || u.y > V.y + H + 10) { u.gone = true; if (!g.clear) g.escaped++; }
    return;
  }
  if (u.fear > 0) {
    u.fear -= dt; u.cast = 0;
    moveDir(u, u.x - b.x + Math.sin(g.t * 3 + u.id) * 20, u.y - b.y + Math.cos(g.t * 3 + u.id) * 20, u.spd * 1.1, dt);
    clampArena(u);
    return;
  }

  // telegraphs: get out (if you saw it, and you are the kind of person who moves)
  const tele = telegraph(g);
  if (tele && u.state !== 'afk') {
    const inside = inZone(g, tele, u.x, u.y, 4);
    if ((tele === 'breath' || tele === 'beam') && inside && !u.inCone) u.react = Math.max(u.react, g.t + p.skill.react * (0.4 + g.rng() * 0.5));
    u.inCone = inside;
    if (inside && u.willDodge && g.t >= u.react) {
      const e = escapeDir(g, tele, u);
      moveDir(u, e.x, e.y, u.spd * 1.8, dt);
      u.cast = 0;
      clampArena(u);
      return;
    }
  } else u.inCone = false;
  if (f && !u.fireOk) { moveDir(u, u.x - f.x, u.y - f.y, u.spd * 1.3, dt); u.cast = 0; return; }

  switch (u.state) {
    case 'afk':
      u.moving = false;
      u.afk -= dt;
      if (u.afk <= 0) { u.state = p.engaged ? 'fight' : 'travel'; bark(g, u, 'BACK'); }
      else if (!u.saidBrb && p.t > 1) { u.saidBrb = true; bark(g, u, 'BRB'); }
      if (u.home) moveTo(u, u.home.x, u.home.y, u.spd, dt);
      return;
    case 'pull': {
      moveTo(u, b.x, b.y, u.spd, dt);
      if (Math.hypot(u.x - b.x, u.y - b.y) < b.r + 8) { u.state = 'fight'; engage(g, p, 'pet'); }
      return;
    }
    case 'travel':
      if (p.type === 'raid') { if (moveTo(u, u.stage.x, u.stage.y, u.spd, dt)) u.state = 'stage'; }
      else moveTo(u, b.x, b.y, u.spd, dt);
      return;
    case 'stage':
      u.moving = false;
      return;
    case 'post': {
      // standing guard. A king keeps his distance from the boss, but never wanders far from his post.
      let tx = u.post.x, ty = u.post.y;
      const db = Math.hypot(u.x - b.x, u.y - b.y), shy = u.role === 'king' && db < 70;
      if (shy) {
        const l = db || 1, k = (70 - db) * 0.6;
        tx = clamp(u.x + (u.x - b.x) / l * k, u.post.x - 34, u.post.x + 34); ty = clamp(u.y + (u.y - b.y) / l * k, u.post.y - 22, u.post.y + 22);
        if (db < 44 && g.rng() < 0.5 * dt) bark(g, u, pick(g, BARK.king));
      }
      if (Math.hypot(tx - u.x, ty - u.y) > 1.5) moveTo(u, tx, ty, u.spd, dt);
      else u.moving = false;
      clampArena(u);
      return;
    }
  }

  // one of the boss's adds is in the way: deal with it first
  u.foeT = (u.foeT || 0) - dt;
  if (u.foeT <= 0) { u.foeT = 0.4 + g.rng() * 0.4; u.foe = pickFoe(g, u); }
  if (u.foe?.dead) u.foe = null;
  if (u.foe) { fightAdd(g, u, u.foe, dt); return; }

  // fight
  const s = fightSpot(g, u);
  const dist = Math.hypot(u.x - b.x, u.y - b.y);
  let there;
  if (u.role === 'ranged' || u.role === 'healer') {
    // casters plant their feet and only move when the spot has drifted a long way, or the boss is on top of them
    if (u.repos || Math.hypot(s.x - u.x, s.y - u.y) > 16 || dist < 22) u.repos = !moveTo(u, s.x, s.y, u.spd, dt);
    else u.moving = false;
    there = !u.repos || u.root > 0;   // stuck to the ice, they cast from where they stand
  } else there = moveTo(u, s.x, s.y, u.spd, dt);
  clampArena(u);
  const c = CLASS[u.cls];
  if (u.role === 'tank' || u.role === 'melee' || u.role === 'pet') {
    if (dist < b.r + 7) {
      u.atk -= dt;
      if (u.atk <= 0) {
        u.atk = c.rate * (0.85 + g.rng() * 0.3);
        u.swing = 0.15;
        hurtBoss(g, c.dmg * p.power, u);
        if (g.rng() < 0.5) part(g, b.x + (u.x - b.x) * 0.7, b.y + (u.y - b.y) * 0.7, (g.rng() - 0.5) * 30, (g.rng() - 0.5) * 30, 0.25, 'fur');
      }
    }
    if (u.role === 'tank') {
      u.tauntCd -= dt;
      if (u.tauntCd <= 0 && dist < 34 && !b.taunt && !b.evade && !(b.act?.kind === 'charge')) {
        u.tauntCd = 9 + g.rng() * 6;
        b.taunt = { u, t: 1.2 };
        g.events.push('taunt');
        text(g, u.x, u.y - 8, 'TAUNT', 'steelHi', 1);
      }
    }
  } else if (u.role === 'ranged') {
    if (there && dist < 84) {
      u.cast += dt;
      if (u.cast >= c.rate) {
        u.cast = 0;
        if (u.cls === 'warlock') drainLife(g, u, c.dmg * p.power * DRAIN.mult);
        else g.bolts.push({ x: u.x, y: u.y - 3, dmg: c.dmg * p.power, kind: c.bolt, u, t: 0 });
      }
    } else u.cast = 0;
  } else if (u.role === 'healer') {
    u.cast += dt;
    if (u.cast >= c.rate) {
      const tgt = alive(p).filter(v => v.hp < v.maxhp * 0.97 && Math.hypot(v.x - u.x, v.y - u.y) < 110)
        .sort((x, y) => x.hp / x.maxhp - y.hp / y.maxhp)[0];
      if (tgt) {
        u.cast = 0;
        tgt.hp = Math.min(tgt.maxhp, tgt.hp + c.heal * p.power);
        u.glow = 0.4;
        for (let i = 0; i < 4; i++) part(g, tgt.x + (g.rng() - 0.5) * 4, tgt.y - 2, 0, -10 - g.rng() * 10, 0.6, 'heal');
      } else u.cast = c.rate;
    }
  }
  u.swing = Math.max(0, (u.swing || 0) - dt);
  u.glow = Math.max(0, (u.glow || 0) - dt);
}

// A warlock's life drain: a beam straight into the boss. It hurts the boss DRAIN.ratio times as much as it heals: the
// warlock first, and whatever he can't use goes to the most hurt of his party.
export const DRAIN = { ratio: 10, mult: 1.6, life: 0.45 };
function drainLife(g, u, dmg) {
  const b = g.boss;
  if (b.dead || b.evade) return;
  hurtBoss(g, dmg, u);
  let heal = dmg / DRAIN.ratio;
  const self = Math.min(heal, u.maxhp - u.hp);
  u.hp += self; heal -= self;
  if (heal > 0) {
    const t = alive(u.party).filter(v => v !== u && v.hp < v.maxhp).sort((a, c) => a.hp / a.maxhp - c.hp / c.maxhp)[0];
    if (t) t.hp = Math.min(t.maxhp, t.hp + heal);
  }
  (g.drains ||= []).push({ u, t: 0, life: DRAIN.life, seed: Math.floor(g.rng() * 1000) });
  for (let i = 0; i < 3; i++) part(g, b.x + (g.rng() - 0.5) * 10, b.y - 2 + (g.rng() - 0.5) * 8, (u.x - b.x) * 1.5, (u.y - b.y) * 1.5, 0.5, 'shadow');
  sound(g, 'drain');
}

// ---------------------------------------------------------------------------------------------- the horse guy

function updateRider(g, u, dt) {
  const b = g.boss, h = u.horse;
  if (b.dead && u.state !== 'leave') { u.state = 'leave'; u.exit = nearestExit(u); u.mounted = true; }
  const ride = (tx, ty, spd) => {
    const ox = u.x, oy = u.y;
    moveTo(u, tx, ty, spd, dt);
    if (Math.hypot(u.x - ox, u.y - oy) > 0.01) h.face = Math.atan2(u.y - oy, u.x - ox);
    h.x = u.x; h.y = u.y; h.walk += Math.hypot(u.x - ox, u.y - oy);
  };
  const dodge = () => {
    const tele = telegraph(g);
    if (!tele) return false;
    if (inZone(g, tele, u.x, u.y, 6) && u.willDodge && g.t >= u.react) {
      const e = escapeDir(g, tele, u);
      ride(u.x + e.x * 20, u.y + e.y * 20, HORSE_SPD * 1.2);
      return true;
    }
    return false;
  };
  u.stab = Math.max(0, (u.stab || 0) - dt);
  // the last Roar: he and the horse stand stock still for a moment before they bolt
  if (u.daze > 0) { u.daze -= dt; if (u.mounted && u.state !== 'leave') { u.moving = false; return; } }

  switch (u.state) {
    case 'arrive': {
      const a = Math.atan2(u.y - b.y, u.x - b.x);
      ride(b.x + Math.cos(a) * 46, b.y + Math.sin(a) * 46, HORSE_SPD);
      if (Math.hypot(u.x - b.x, u.y - b.y) < 52) { u.state = 'orbit'; u.orbitT = 2.5 + g.rng() * 2; u.orbitDir = g.rng() < 0.5 ? -1 : 1; u.orbitA = a; }
      break;
    }
    case 'orbit': {
      if (dodge()) break;
      if (u.fear > 0) { u.fear -= dt; ride(u.x + (u.x - b.x), u.y + (u.y - b.y), HORSE_SPD); clampArena(u); break; }
      u.orbitA += u.orbitDir * 1.3 * dt;
      ride(clamp(b.x + Math.cos(u.orbitA) * 44, AR.x0, AR.x1), clamp(b.y + Math.sin(u.orbitA) * 44, AR.y0, AR.y1), HORSE_SPD);
      u.orbitT -= dt;
      if (u.orbitT <= 0) { u.state = 'charge'; if (g.rng() < 0.4) bark(g, u, '...'); }
      break;
    }
    case 'charge': {
      if (dodge()) break;
      const tx = b.x - Math.cos(b.face) * (b.r + 1), ty = b.y - Math.sin(b.face) * (b.r + 1);
      ride(tx, ty, HORSE_SPD * 1.15);
      if (Math.hypot(u.x - b.x, u.y - b.y) < b.r + 4 && !b.evade) {
        // grab the fur
        u.state = 'climb'; u.mounted = false; u.grip = 100; u.grabbed = true;
        const dx = u.x - b.x, dy = u.y - b.y, c = Math.cos(-b.face), s = Math.sin(-b.face);
        let lx = dx * c - dy * s, ly = dx * s + dy * c;
        const l = Math.hypot(lx, ly) || 1; lx = lx / l * 9; ly = ly / l * 8;
        u.lx = lx; u.ly = ly;
        const ha = g.rng() * TAU;
        h.tx = clamp(b.x + Math.cos(ha) * 60, AR.x0 + 15, AR.x1 - 15); h.ty = clamp(b.y + Math.sin(ha) * 50, AR.y0 + 10, AR.y1 - 10);
        g.events.push('climb');
        bark(g, u, '*GRABS FUR*');
      }
      break;
    }
    case 'climb': {
      const dx = SIGIL.x - u.lx, dy = SIGIL.y - u.ly, d = Math.hypot(dx, dy);
      if (d > 1.2) { const s = Math.min(d, 2.8 * dt); u.lx += dx / d * s; u.ly += dy / d * s; }
      else {
        u.atk -= dt;
        if (u.atk <= 0) {
          u.atk = CLASS.rider.rate;
          u.stab = 0.25;
          hurtBoss(g, CLASS.rider.dmg, u);
          text(g, b.x, b.y - 16, `-${CLASS.rider.dmg}`, 'red', 0.9);
          g.shake = Math.max(g.shake, 0.15);
          g.events.push('stab');
        }
      }
      u.grip = Math.min(100, u.grip + 14 * dt);
      const c = Math.cos(b.face), s = Math.sin(b.face);
      u.x = b.x + u.lx * c - u.ly * s; u.y = b.y + u.lx * s + u.ly * c;
      u.walk += dt * 6;
      break;
    }
    case 'flung': {
      u.x += u.vx * dt; u.y += u.vy * dt;
      u.vx *= Math.exp(-5 * dt); u.vy *= Math.exp(-5 * dt);
      clampArena(u);
      u.flungT -= dt;
      if (u.flungT <= 0) { u.state = 'stun'; u.stunT = 2.4; }
      break;
    }
    case 'stun':
      u.moving = false;
      u.stunT -= dt;
      if (u.stunT <= 0) { u.state = 'tohorse'; g.events.push('whistle'); }
      break;
    case 'tohorse': {
      moveTo(u, h.x, h.y, CLASS.rider.spd, dt);
      clampArena(u);
      const ox = h.x, oy = h.y;
      const hd = Math.hypot(u.x - h.x, u.y - h.y);
      if (hd > 2) { h.x += (u.x - h.x) / hd * Math.min(hd, 50 * dt); h.y += (u.y - h.y) / hd * Math.min(hd, 50 * dt); h.face = Math.atan2(h.y - oy, h.x - ox); h.walk += Math.hypot(h.x - ox, h.y - oy); }
      if (hd < 3) { u.mounted = true; u.state = 'orbit'; u.orbitT = 1.5 + g.rng() * 1.5; u.orbitA = Math.atan2(u.y - b.y, u.x - b.x); u.orbitDir = g.rng() < 0.5 ? -1 : 1; g.events.push('neigh'); }
      break;
    }
    case 'leave':
      h.x = u.x; h.y = u.y;
      ride(u.exit.x, u.exit.y, HORSE_SPD);
      if (u.x < V.x - 10 || u.x > V.x + W + 10 || u.y < V.y - 10 || u.y > V.y + H + 10) u.gone = true;
      break;
  }
  // the horse wanders about while he is busy
  if (!u.mounted && u.state !== 'tohorse' && h.tx != null) {
    const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy);
    if (d > 1) { const s = Math.min(d, 40 * dt); h.x += dx / d * s; h.y += dy / d * s; h.face = Math.atan2(dy, dx); h.walk += s; }
    else if (g.rng() < 0.3 * dt) { h.tx = clamp(h.x + (g.rng() - 0.5) * 30, AR.x0 + 15, AR.x1 - 15); h.ty = clamp(h.y + (g.rng() - 0.5) * 20, AR.y0 + 10, AR.y1 - 10); }
  }
}

function shakeRider(g, u) {
  const b = g.boss;
  u.grip -= 30 + g.rng() * 18;
  if (u.grip > 0) {
    // he slides back down the fur, away from the weak spot
    const dx = u.lx - SIGIL.x, dy = u.ly - SIGIL.y, d = Math.hypot(dx, dy) || 1;
    u.lx = clamp(u.lx + dx / d * 2.5 + (g.rng() - 0.5) * 2, -11, 9);
    u.ly = clamp(u.ly + dy / d * 2.5 + (g.rng() - 0.5) * 2, -8, 8);
    return;
  }
  const c = Math.cos(b.face), s = Math.sin(b.face);
  let wx = u.lx * c - u.ly * s, wy = u.lx * s + u.ly * c;
  const l = Math.hypot(wx, wy);
  if (l < 1) { const a = g.rng() * TAU; wx = Math.cos(a); wy = Math.sin(a); } else { wx /= l; wy /= l; }
  u.state = 'flung'; u.flungT = 0.4;
  u.x = b.x + wx * (b.r + 3); u.y = b.y + wy * (b.r + 3);
  u.vx = wx * 110; u.vy = wy * 110;
  text(g, u.x, u.y - 8, 'SHAKEN OFF', 'cream', 1.2);
  g.events.push('fling');
}

// ---------------------------------------------------------------------------------------------- damage, death

// A fireball sets anyone it hits alight, bar the tanks (and pets and horse guys): they drop everything and run about
// in a panic, flames streaming off them, blackening as they go, until it kills them (BURN.t seconds or so, whatever
// the healers do). They are charred by the end, and their corpse stays charred.
const BURN = { t: 3.6, spd: 1.35 };
const BURN_BARK = ['AAAAA', 'IM ON FIRE', 'FIRE FIRE', 'HELP', 'STOP DROP', 'HOT HOT HOT', 'WATER!!', 'MOMMY'];
function ignite(g, u) {
  u.burn = { t: 0, dir: g.rng() * TAU, turn: 0 };
  u.cast = 0; u.moving = true;
  if (g.rng() < 0.7) bark(g, u, pick(g, BURN_BARK));
}
function burnStep(g, u, dt) {
  const B = u.burn;
  B.t += dt; u.fireT = g.t;
  // a panicked zigzag: a new heading every so often, and never off the screen
  B.turn -= dt;
  if (B.turn <= 0) { B.turn = 0.25 + g.rng() * 0.45; B.dir += (g.rng() - 0.5) * 2.6; }
  const v = u.spd * BURN.spd * (u.slow || 1);
  const nx = u.x + Math.cos(B.dir) * v * dt, ny = u.y + Math.sin(B.dir) * v * dt;
  if (nx < V.x + 6 || nx > V.x + W - 6) B.dir = Math.PI - B.dir;
  if (ny < V.y + 14 || ny > V.y + H - 6) B.dir = -B.dir;
  u.x = clamp(nx, AR.x0, AR.x1); u.y = clamp(ny, AR.y0, AR.y1);
  u.moving = true; u.walk = (u.walk || 0) + v * dt; u.fx = Math.cos(B.dir) >= 0 ? 1 : -1;
  if (g.rng() < dt * 22) part(g, u.x + (g.rng() - 0.5) * 3, u.y - 2 - g.rng() * 3, (g.rng() - 0.5) * 10, -12 - g.rng() * 12, 0.25 + g.rng() * 0.25, g.rng() < 0.65 ? 'flame' : 'ember');
  if (g.rng() < dt * 0.8) bark(g, u, pick(g, BURN_BARK));
  hurt(g, u, (u.maxhp / BURN.t) * dt * 1.05 + 4 * dt);
}

// What a hit was, for how the dead look: 'melee' (swipe, trample, the stun charge: squashed, in a pool of blood),
// 'beam' (charred), or nothing. Set around the damage, read by kill() and props' hurtCritter().
function withCause(g, cause, f) {
  const was = g.cause;
  g.cause = cause;
  try { return f(); } finally { g.cause = was; }
}

function hurt(g, u, amt) {
  if (!hittable(u)) return;
  if (u.encase > 0 && (g.cause === 'melee' || g.strike)) { u.shatter = true; amt = u.hp + 1e6; }   // frozen solid: struck, they shatter
  if (g.rec) { g.rec.all.add('u' + u.id); if (!isPet(u)) g.rec.hum.add('u' + u.id); }
  if (u.role === 'rider' && u.state === 'stun') amt *= 2;
  u.hp -= amt;
  if (amt > 5) u.hit = 0.12;
  if (u.hp <= 0) kill(g, u);
  else if (!u.party.engaged && amt > 5) engage(g, u.party, 'early');
}

function kill(g, u) {
  u.dead = true;
  const p = u.party;
  const base = isPet(u) ? PTS.pet : PTS[p.type];
  const pts = Math.round(base * g.mult);
  addScore(g, pts);
  g.kills++;
  tally(g, 'u:' + u.cls);
  killed(g, u);
  text(g, u.x, u.y - 6, `+${pts}`, u.role === 'rider' ? 'gold' : 'cream', u.role === 'rider' ? 1.6 : 0.9);
  g.events.push(u.role === 'rider' ? 'riderdie' : 'kill');
  // anyone fire finished off lies there charred, for good (and doesn't bleed)
  if (u.shatter) iceChunks(g, u);
  const charred = !u.shatter && (!!u.burn || g.t - (u.fireT ?? -9) < 0.3 || g.cause === 'beam');
  const squish = !charred && g.cause === 'melee';   // stepped on, clawed or charged flat: squashed, with more blood under them
  if (u.shatter) { /* (the chunks bleed instead) */ } else if (!charred) for (let i = 0; i < (squish ? 14 : 7); i++) { const a = g.rng() * TAU, s = 10 + g.rng() * 30; part(g, u.x, u.y - 1, Math.cos(a) * s, Math.sin(a) * s, 0.35, 'blood'); }
  else for (let i = 0; i < 6; i++) part(g, u.x + (g.rng() - 0.5) * 3, u.y - 2, (g.rng() - 0.5) * 6, -8 - g.rng() * 8, 0.8 + g.rng() * 0.6, 'smoke');
  const corpse = { u, x: u.x, y: u.y, cls: u.cls, t: 0, charred, squish, fx: u.fx || 1 };
  u.charred = charred;
  if (!u.shatter) { g.corpses.push(corpse); if (g.corpses.length > 90) g.corpses.shift(); }
  if (!isPet(u)) g.ghosts.push({ x: u.x, y: u.y - 2, t: 0, vx: (g.rng() - 0.5) * 6 });
  if (!u.shatter) p.deadList.push({ u, x: u.x, y: u.y, t: g.t });   // (nothing left to raise)
  if (g.boss.taunt?.u === u) g.boss.taunt = null;
  if (p.type !== 'rider' && !isPet(u) && g.rng() < 0.3) bark(g, { x: u.x, y: u.y - 4, dead: true }, pick(g, BARK.died));
  if (u.role === 'rider') {
    const h = u.horse;
    g.ghosts.push({ x: u.x, y: u.y - 2, t: 0, vx: 0 });
    g.parts.push({ horse: true, x: h.x, y: h.y, vx: (h.x < V.x + W / 2 ? -1 : 1) * 70, vy: 0, t: 0, life: 4, face: h.x < V.x + W / 2 ? Math.PI : 0, walk: h.walk });
  }
}

// A hero shattered in Ice Floor's block: pale blue chunks of ice-and-hero thrown across the patch. They land, slide on the
// ice and bleed, reddening as they go, and are gone when the patch is (they live on it, placed relative to it)
function iceChunks(g, u) {
  const ic = (u.encIce && g.ice.includes(u.encIce)) ? u.encIce : g.ice.find(i => Math.hypot(u.x - i.x, u.y - i.y) < i.r) || g.ice[g.ice.length - 1];
  for (let i = 0; i < 14; i++) { const a = g.rng() * TAU, s = 15 + g.rng() * 40; part(g, u.x, u.y - 3, Math.cos(a) * s, Math.sin(a) * s - 10, 0.5, 'frost'); }
  g.shake = Math.max(g.shake, 0.1);
  if (!ic) return;
  const list = ic.chunks ||= [];
  for (let i = 0; i < 9; i++) {
    const a = g.rng() * TAU, s = 14 + g.rng() * 34;
    list.push({ dx: u.x - ic.x + (g.rng() - 0.5) * 3, dy: u.y - ic.y, z: 2 + g.rng() * 5, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7,
      vz: 15 + g.rng() * 35, sz: i < 3 ? 2 : 1, t0: ic.t, pool: 0, seed: Math.floor(g.rng() * 1e6) });
  }
  if (list.length > 60) list.splice(0, list.length - 60);
}
function stepChunks(ic, dt) {
  for (const c of ic.chunks) {
    if (c.z > 0 || c.vz > 0) { c.z += c.vz * dt; c.vz -= 160 * dt; if (c.z <= 0) { c.z = 0; c.vz = 0; } }
    c.dx += c.vx * dt; c.dy += c.vy * dt;
    const f = Math.exp(-(c.z > 0 ? 0.5 : 2.2) * dt); c.vx *= f; c.vy *= f;
    if (c.z === 0) c.pool = Math.min(1, c.pool + dt * 0.3);
  }
}

// ---------------------------------------------------------------------------------------------- projectiles and fx

// A Spitter's spit: the one it hits takes the hit, and it and everyone close by are poisoned for a few seconds
// (u.poison = { t, dps }: a fresh dose tops it back up rather than stacking)
export const SPIT_COL = '#9ae03a';
function splashPoison(g, tgt, P0, hitOther = 0) {
  if (!P0) return;
  let n = hitOther;   // (Ugh, It's Everywhere: everyone one spit gets, the one it hit and the splash)
  for (const u of g.units) {
    if (!hittable(u) || Math.hypot(u.x - tgt.x, u.y - tgt.y) > P0.r) continue;
    if (++n === 4) achieve(g, 'UGH_EVERYWHERE');
    u.poison = { t: Math.max(u.poison?.t || 0, P0.t), dps: Math.max(u.poison?.dps || 0, P0.dps) };
  }
  for (let i = 0; i < 14; i++) { const a = g.rng() * TAU, r = g.rng() * P0.r; part(g, tgt.x + Math.cos(a) * r, tgt.y + Math.sin(a) * r * 0.6, Math.cos(a) * 6, -4 - g.rng() * 6, 0.6 + g.rng() * 0.4, SPIT_COL); }
  g.rings.push({ x: tgt.x, y: tgt.y, r: 2, max: P0.r, t: 0, col: 'poison' });
}
function updatePoison(g, dt) {
  for (const u of g.units) {
    if (!u.poison) continue;
    if (u.dead || u.poison.t <= 0) { u.poison = null; continue; }
    u.poison.t -= dt;
    hurt(g, u, u.poison.dps * dt);
    if (g.rng() < dt * 6) part(g, u.x + (g.rng() - 0.5) * 4, u.y - 3, (g.rng() - 0.5) * 4, -10, 0.5, SPIT_COL);
  }
}

// a Spitter's spit in flight: straight on, until it meets a hero, another add or an animal (never the boss), or
// runs out of reach and splats where it lands. Either way it leaves its pool of poison.
const SPIT_SPD = 90;
function flySpit(g, o, dt) {
  o.x += o.vx * dt; o.y += o.vy * dt;
  o.flown += SPIT_SPD * dt;
  let hit = null;
  for (const u of g.units) if (hittable(u) && Math.hypot(u.x - o.x, u.y - 3 - o.y) < 3.5) { hit = u; break; }
  if (hit) hurt(g, hit, o.dmg);
  if (!hit) for (const a of g.adds) if (a !== o.from && !a.dead && Math.hypot(a.x - o.x, a.y - 3 - o.y) < a.r + 1.5) { hit = a; hurtAdd(g, a, o.dmg); break; }
  if (!hit) for (const c of g.critters) if (!c.dead && Math.hypot(c.x - o.x, c.y - 2 - o.y) < 3) { hit = c; P.hurtCritter(g, c, o.dmg); break; }
  const out = o.flown >= o.fly;
  if (!hit && !out) return;
  o.done = true;
  const at = { x: o.x, y: o.y + 3 };
  splashPoison(g, at, o.poison, hit && !g.units.includes(hit) ? 1 : 0);
  for (let i = 0; i < 4; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 30, (g.rng() - 0.5) * 30, 0.3, SPIT_COL);
}

function updateBolts(g, dt) {
  const b = g.boss;
  for (const o of g.bolts) {
    o.t += dt;
    if (o.free) { flySpit(g, o, dt); continue; }
    const tgt = o.ally ? o.tgt : o.foe || b;
    if (o.ally ? !hittable(tgt) : o.foe?.dead) { o.done = true; continue; }
    const dx = tgt.x - o.x, dy = tgt.y - o.y, d = Math.hypot(dx, dy);
    const sp = o.kind === 'arrow' ? 150 : o.kind === 'fireball' || o.kind === 'spit' ? 90 : 100;
    o.vx = dx / (d || 1) * sp; o.vy = dy / (d || 1) * sp;
    o.x += o.vx * dt; o.y += o.vy * dt;
    const hitR = o.ally ? 2 : o.foe ? o.foe.r : b.r - 1;
    if (d < hitR || o.t > 2) {
      o.done = true;
      if (o.ally) {
        hurt(g, tgt, o.dmg);
        if (o.soul != null) soulHeal(g, o, tgt);
        if (o.kind === 'spit') splashPoison(g, tgt, o.poison);
        for (let i = 0; i < 4; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 30, (g.rng() - 0.5) * 30, 0.3, o.kind === 'fireball' ? 'flame' : o.kind === 'spit' ? SPIT_COL : 'shadow');
      }
      else if (o.foe) hurtAdd(g, o.foe, o.dmg);
      else if (!b.dead) {
        hurtBoss(g, o.dmg, o.u);
        for (let i = 0; i < 3; i++) part(g, o.x, o.y, (g.rng() - 0.5) * 30, (g.rng() - 0.5) * 30, 0.25, o.kind);
      }
    }
  }
  g.bolts = g.bolts.filter(o => !o.done);
}

// how long a touch of the beam holds someone (it is topped up every tick they stay in it)
const ZAP_T = 0.22;
// Fire chars the dead it touches (the breath, a fireball, burning ground): they lie there blackened from then on, and
// smoke for a while (smoke.js)
function charCorpses(g, test) {
  for (const c of g.corpses) if (!c.charred && !c.demo && test(c.x, c.y)) { c.charred = true; c.charAt = c.t; c.squish = false; }
}

function updateFx(g, dt) {
  if (g.fires.length && g.corpses.length) for (const f of g.fires) if (f.t < f.life - 0.4) charCorpses(g, (x, y) => Math.hypot(x - f.x, y - f.y) < f.r);
  // feathers: a quick puff out to their places in the cloud, then a slow sink to the ground, rocking a little
  for (const p of g.parts) if (p.float) {
    p.vx = p.vy = 0;
    const f = 1 - Math.exp(-20 * dt), mx = p.rx * f, my = p.ry * f;
    p.x += mx; p.y += my; p.rx -= mx; p.ry -= my;
    if (p.t > 0.2 && p.drop > 0) {
      const dy = Math.min(p.drop, p.fall * dt), was = Math.sin(p.t * 3 + p.seed);
      p.y += dy; p.drop -= dy;
      p.x += (Math.sin((p.t + dt) * 3 + p.seed) - was) * 0.8;
    }
  }
  for (const p of g.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.horse) { p.vx *= Math.exp(-4 * dt); p.vy *= Math.exp(-4 * dt); } else p.walk += Math.abs(p.vx) * dt; }
  g.parts = g.parts.filter(p => p.t < p.life);
  for (const f of g.fires) f.t += dt;
  g.fires = g.fires.filter(f => f.t < f.life);
  for (const i of g.ice) { i.t += dt; if (i.chunks) stepChunks(i, dt); }
  g.ice = g.ice.filter(i => i.t < i.life);
  for (const c of g.corpses) c.t += dt;
  g.corpses = g.corpses.filter(c => c.t < 40);
  for (const o of g.ghosts) { o.t += dt; o.y -= 7 * dt; o.x += o.vx * dt; }
  g.ghosts = g.ghosts.filter(o => o.t < 3.5);
  for (const t of g.texts) t.t += dt;
  g.texts = g.texts.filter(t => t.t < t.life);
  for (const k of g.barks) { k.t += dt; if (k.u && !k.u.dead && !k.u.gone) { k.x = k.u.x; k.y = k.u.y; } }
  g.barks = g.barks.filter(k => k.t < k.life);
  for (const r of g.rings) r.t += dt;
  g.rings = g.rings.filter(r => r.t < (r.col === 'slash' ? 0.18 : 0.45));
  if (g.drains?.length) { for (const d of g.drains) d.t += dt; g.drains = g.drains.filter(d => d.t < d.life && !d.u.dead && !d.u.gone); }
  if (g.banner) { g.banner.t += dt; if (g.banner.t > g.banner.dur) g.banner = null; }
}

function separate(g) {
  const us = g.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    if (a.dead || (a.role === 'rider')) continue;
    for (let j = i + 1; j < us.length; j++) {
      const c = us[j];
      if (c.dead || c.role === 'rider') continue;
      const dx = c.x - a.x, dy = c.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 < 9 && d2 > 0.0001) { const d = Math.sqrt(d2), push = (3 - d) * 0.5; a.x -= dx / d * push; a.y -= dy / d * push; c.x += dx / d * push; c.y += dy / d * push; }
    }
    // nobody stands inside the boss, or inside an add
    const b = g.boss, dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), min = b.r + 2;
    if (d < min && d > 0.001 && !b.dead && !(b.act && b.act.z > 0)) { a.x = b.x + dx / d * min; a.y = b.y + dy / d * min; }   // (in the air, it is over them, not among them)
    for (const m of g.adds) {
      const ex = a.x - m.x, ey = a.y - m.y, e = Math.hypot(ex, ey), em = m.r + 2;
      if (e < em && e > 0.001) { a.x = m.x + ex / e * em; a.y = m.y + ey / e * em; }
    }
  }
  if (g.props.length || g.water) {
    for (const u of us) if (!u.dead && !(u.role === 'rider' && u.state === 'climb')) P.solidPush(g, u, 2);
    for (const m of g.adds) P.solidPush(g, m, m.r);
  }
  const b = g.boss;
  for (const m of g.adds) {
    const dx = m.x - b.x, dy = m.y - b.y, d = Math.hypot(dx, dy), min = b.r + m.r;
    if (d < min && d > 0.001) { m.x = b.x + dx / d * min; m.y = b.y + dy / d * min; }
  }
}

// ---------------------------------------------------------------------------------------------- adds

function pickFoe(g, u) {
  if (u.role === 'healer') return null;
  let best = null, bd = Infinity;
  for (const a of g.adds) {
    if (a.dead) continue;
    const d = Math.hypot(u.x - a.x, u.y - a.y);
    const reach = u.role === 'ranged' ? (u.id % 3 === 0 ? 72 : 0)   // a third of the casters peel off to shoot adds
      : u.role === 'tank' ? 8 : 12;                                // melee swat whatever is biting them
    if (d < reach && d < bd) { best = a; bd = d; }
  }
  return best;
}

function fightAdd(g, u, a, dt) {
  const c = CLASS[u.cls], d = Math.hypot(u.x - a.x, u.y - a.y) || 1;
  if (u.role === 'ranged') {
    if (d > 70) { moveTo(u, a.x, a.y, u.spd, dt); u.cast = 0; }
    else {
      u.moving = false;
      u.cast += dt;
      if (u.cast >= c.rate) { u.cast = 0; g.bolts.push({ x: u.x, y: u.y - 3, dmg: c.dmg * u.party.power, kind: c.bolt, u, foe: a, t: 0 }); }
    }
  } else {
    const ring = a.r + 3;
    moveTo(u, a.x + (u.x - a.x) / d * ring, a.y + (u.y - a.y) / d * ring, u.spd, dt);
    if (d < a.r + 6) {
      u.atk -= dt;
      if (u.atk <= 0) { u.atk = c.rate * (0.85 + g.rng() * 0.3); u.swing = 0.15; hurtAdd(g, a, c.dmg * u.party.power * 1.5); }
    }
  }
  if (Math.abs(a.x - u.x) > 0.5) u.fx = a.x > u.x ? 1 : -1;
  clampArena(u);
  u.swing = Math.max(0, (u.swing || 0) - dt);
}

function hurtAdd(g, a, amt) {
  if (a.dead) return;
  a.hp -= amt;
  a.hit = 0.1;
  if (a.hp > 0) return;
  a.dead = true;
  text(g, a.x, a.y - 8, ADDS[a.kind].name + ' DOWN', 'pink', 1.3);
  for (let i = 0; i < 10; i++) { const k = g.rng() * TAU, s = 15 + g.rng() * 30; part(g, a.x, a.y - 1, Math.cos(k) * s, Math.sin(k) * s, 0.45, isSkel(a) ? 'bone' : 'fur'); }
  g.events.push('adddie');
}

const isSkel = a => a.kind.startsWith('skel');
const necrosOf = g => g.adds.filter(a => a.kind === 'necro' && !a.dead);
const skelsOf = (g, n) => g.adds.filter(a => a.owner === n.id && !a.dead);

// what Call Adds brings depends on its level: melee, then casters, then a necromancer (who arrives alone and has to
// find his own dead). Three necromancers is the limit; past that the call patches up the ones you have.
function summon(g) {
  const lvl = g.lvl.summon || 0;
  if (lvl >= 2) {
    const have = necrosOf(g);
    if (have.length < MAX_NECROS) spawnAdd(g, 'necro');
    else for (const n of have) { n.hp = n.maxhp; text(g, n.x, n.y - 9, 'MENDED', 'heal', 1.2); }
  } else {
    for (const k of lvl === 0 ? ['gnasher', 'gnasher'] : ['spitter', 'spitter', 'spitter', 'spitter']) {
      if (g.adds.filter(a => !isSkel(a)).length >= MAX_ADDS) break;
      spawnAdd(g, k);
    }
    if (g.adds.filter(a => a.kind === 'gnasher' && !a.dead).length >= MAX_ADDS) achieve(g, 'LITTER');
  }
  g.shake = Math.max(g.shake, 0.2);
}

// owner: the id of the necromancer a skeleton answers to
function spawnAdd(g, kind, x, y, owner) {
  const b = g.boss, D = ADDS[kind];
  if (x == null) {
    // called adds come up in a 90° arc in front of the boss, a few paces out
    const k = b.face + (g.rng() - 0.5) * Math.PI / 2, dist = b.r + D.r + 6 + g.rng() * (kind === 'spitter' ? 18 : 8);
    x = b.x + Math.cos(k) * dist; y = b.y + Math.sin(k) * dist;
    if (P.isWater(g, x, y)) { x = b.x + Math.cos(b.face) * (b.r + D.r + 3); y = b.y + Math.sin(b.face) * (b.r + D.r + 3); }
  }
  const a = { id: g.nextId++, kind, x: clamp(x, AR.x0, AR.x1), y: clamp(y, AR.y0, AR.y1), hp: D.hp, maxhp: D.hp, r: D.r,
    atk: 0.5, walk: 0, moving: false, fx: 1, hit: 0, t: 0, swing: 0, slot: g.rng() * TAU,
    owner: owner == null ? null : owner, charges: 0, chargeT: 0 };
  if (D.spits) { a.spits = D.spits; a.life = D.life[0] + g.rng() * (D.life[1] - D.life[0]); }
  g.adds.push(a);
  g.summoned++;
  text(g, a.x, a.y - 9, isSkel(a) ? 'RISE' : D.name + '!', isSkel(a) ? 'heal' : 'gold', 1.4);
  for (let i = 0; i < 12; i++) { const k = g.rng() * TAU, s = 20 + g.rng() * 25; part(g, a.x, a.y, Math.cos(k) * s, Math.sin(k) * s, 0.5, isSkel(a) || kind === 'necro' ? 'heal' : 'dust'); }
  g.events.push(isSkel(a) ? 'rise' : kind === 'necro' ? 'nether' : 'summon');
  return a;
}

// what a necromancer would make of a body: a hero's skeleton by the hero's role, plain bones for a civilian (or
// whatever the level says its animals come back as), and nothing at all for a pet
function raiseKind(c) {
  if (c.critter) return P.CRITTERS[c.critter].raise || null;
  const C = CLASS[c.cls];
  return C && !C.pet ? SKEL_OF[C.role] || null : null;
}
// how much a necromancer wants one: the Weird Guy first, then any hero, then plain bones
const SKEL_HERO = { skel_tank: 1, skel_melee: 1, skel_caster: 1, skel_healer: 1, skel_king: 1, skel_rider: 1 };
const skelRank = kind => kind === 'skel_rider' ? 0 : SKEL_HERO[kind] ? 1 : 2;

function crumble(g, a) {
  a.dead = true;
  for (let i = 0; i < 8; i++) { const k = g.rng() * TAU, s = 10 + g.rng() * 25; part(g, a.x, a.y - 1, Math.cos(k) * s, Math.sin(k) * s, 0.45, 'bone'); }
}

// One cast of the raise, if there is anything worth casting it on: the best body within NECRO_RANGE (the Weird Guy
// before any other hero, heroes before civilians, then the nearest). With both skeletons up he will only recast to
// swap plain bones for a hero, or a bone blade for the Weird Guy. Returns true if he cast.
function necroRaise(g, a) {
  let best = null, bk = null, br = 9, bd = Infinity;
  for (const c of g.corpses) {
    const kind = raiseKind(c);
    if (!kind) continue;
    const d = Math.hypot(c.x - a.x, c.y - a.y);
    if (d > NECRO_RANGE) continue;
    const r = skelRank(kind);
    if (r < br || (r === br && d < bd)) { best = c; bk = kind; br = r; bd = d; }
  }
  if (!best) return false;
  const mine = skelsOf(g, a);
  let old = null;
  if (mine.length >= NECRO_SKELS) {
    if (br < 2) old = mine.find(m => skelRank(m.kind) === 2) || null;
    if (!old && br === 0) old = mine.find(m => m.kind === 'skel_melee') || null;
    if (!old) return false;
    crumble(g, old);
  }
  g.corpses.splice(g.corpses.indexOf(best), 1);
  if (best.u) { const dl = best.u.party.deadList.findIndex(e => e.u === best.u); if (dl >= 0) best.u.party.deadList.splice(dl, 1); }
  spawnAdd(g, bk, best.x, best.y, a.id);
  if (bk === 'skel_rider') achieve(g, 'FOR_THE_HORSE');
  if (best.critter && FARM[best.critter]) achieve(g, 'ABOMINATION');
  a.swing = 0.4;
  a.charges--;
  return true;
}

// a soul steal has landed: whoever of the necromancer and his skeletons is worst off gets the life it took
function soulHeal(g, o, from) {
  const n = g.adds.find(a => a.id === o.soul && !a.dead);
  if (!n) return;
  let who = null, low = 1;
  for (const m of [n, ...skelsOf(g, n)]) { const k = m.hp / m.maxhp; if (k < low) { low = k; who = m; } }
  if (!who) return;
  who.hp = Math.min(who.maxhp, who.hp + SOUL.heal);
  const dx = who.x - from.x, dy = who.y - from.y;
  for (let i = 0; i < 5; i++) part(g, from.x, from.y - 2, dx * 2.5 + (g.rng() - 0.5) * 14, dy * 2.5 + (g.rng() - 0.5) * 14, 0.45, 'ghost');
  for (let i = 0; i < 3; i++) part(g, who.x + (g.rng() - 0.5) * 4, who.y - 2, 0, -10 - g.rng() * 10, 0.6, 'heal');
}

// trails along beside the boss
function heel(g, a, dt) {
  const b = g.boss, k = b.face + Math.PI + Math.sin(a.slot) * 1.3, dist = b.r + a.r + 6;
  if (moveTo(a, b.x + Math.cos(k) * dist, b.y + Math.sin(k) * dist, ADDS[a.kind].spd * 1.1, dt)) a.moving = false;
}

// who the Weird Guy's skeleton would like to land on: someone about RUN.ideal px away (room to get up to speed and
// no more), near enough to the boss, and not standing in a knot of three or more
function riderTarget(g, a) {
  const b = g.boss;
  let best = null, bs = Infinity;
  for (const u of g.units) {
    if (!hittable(u) || u.state === 'flee' || Math.hypot(u.x - b.x, u.y - b.y) > 110) continue;
    const d = Math.hypot(u.x - a.x, u.y - a.y);
    if (d > ADDS.skel_rider.sense) continue;
    let near = 0;
    for (const v of g.units) if (v !== u && hittable(v) && Math.hypot(v.x - u.x, v.y - u.y) < RUN.clump) near++;
    if (near >= 2) continue;
    const score = d < RUN.min ? 30 + RUN.min - d : Math.abs(d - RUN.ideal);
    if (score < bs) { bs = score; best = u; }
  }
  return best;
}

// The Weird Guy's skeleton (no horse came back with him): he picks someone, takes a run at them in a straight line,
// and if he is going fast enough when he gets there he leaps and lands on them, which kills. Too little room and he
// backs off first; too slow at the end and he just stumbles past.
function updateBoneRider(g, a, dt) {
  const D = ADDS.skel_rider;
  a.mode = a.mode || 'seek';
  a.z = 0;
  if (a.mode === 'rest') {
    a.moving = false;
    a.modeT -= dt;
    if (a.modeT <= 0) { a.mode = 'seek'; a.tgt = null; }
    return;
  }
  const u = a.tgt;
  if (a.mode === 'leap') {
    a.modeT += dt;
    const left = Math.max(dt, RUN.leapT - a.modeT);
    if (u) { a.x += (u.x - a.x) * Math.min(1, dt / left); a.y += (u.y - a.y) * Math.min(1, dt / left); }
    a.z = Math.sin(Math.PI * Math.min(1, a.modeT / RUN.leapT)) * 7;
    a.moving = true;
    if (a.modeT >= RUN.leapT) {
      a.z = 0;
      if (u && hittable(u) && Math.hypot(u.x - a.x, u.y - a.y) < 8) {
        hurt(g, u, u.hp + 1e6);
        text(g, a.x, a.y - 12, 'CRUNCH', 'bone', 1);
        g.shake = Math.max(g.shake, 0.12);
        for (let i = 0; i < 6; i++) { const k = g.rng() * TAU; part(g, a.x, a.y, Math.cos(k) * 30, Math.sin(k) * 30, 0.4, 'dust'); }
        g.events.push('bite');
      }
      a.mode = 'rest'; a.modeT = RUN.rest; a.tgt = null;
    }
    return;
  }
  if (a.mode === 'run') {
    if (!u || !hittable(u)) { a.mode = 'rest'; a.modeT = 0.3; a.tgt = null; return; }
    const dx = u.x - a.x, dy = u.y - a.y, d = Math.hypot(dx, dy);
    a.dir = turnToward(a.dir, Math.atan2(dy, dx), RUN.turn * dt);   // he can lean into it, not swerve
    a.v = Math.min(RUN.top, a.v + RUN.acc * dt);
    const s = a.v * dt, nx = a.x + Math.cos(a.dir) * s, ny = a.y + Math.sin(a.dir) * s;
    a.x = nx; a.y = ny; a.ran += s; a.walk += s * 0.5; a.moving = true;
    if (Math.abs(Math.cos(a.dir)) > 0.1) a.fx = Math.cos(a.dir) > 0 ? 1 : -1;
    clampArena(a);
    const stopped = a.x !== nx || a.y !== ny, passed = dx * Math.cos(a.dir) + dy * Math.sin(a.dir) < 0;
    if (d <= RUN.leap && a.v >= RUN.kill && !passed) { a.mode = 'leap'; a.modeT = 0; return; }
    if (stopped || passed || d < 3 || a.ran > 110) { a.mode = 'rest'; a.modeT = RUN.rest; a.tgt = null; if (d < 6) text(g, a.x, a.y - 9, 'TOO SLOW', 'bone', 0.8); }
    return;
  }
  // seek
  a.seekT = (a.seekT || 0) - dt;
  if (a.seekT <= 0 || !u || !hittable(u)) { a.seekT = 0.4; a.tgt = riderTarget(g, a); a.backT = a.tgt === u ? a.backT : 0; }
  const t = a.tgt;
  if (!t) { heel(g, a, dt); clampArena(a); return; }
  const dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy) || 1;
  if (d < RUN.min && (a.backT = (a.backT || 0) + dt) < 2) {
    // not enough room to get up to speed: back away from them first (and give up on that after a couple of seconds)
    moveTo(a, a.x - dx / d * 10, a.y - dy / d * 10, D.spd * 1.3, dt);
    clampArena(a);
    return;
  }
  if (d > RUN.ideal + 10) { moveTo(a, t.x, t.y, D.spd, dt); clampArena(a); return; }
  a.mode = 'run'; a.dir = Math.atan2(dy, dx); a.v = RUN.v0; a.ran = 0; a.backT = 0;
}

function updateAdd(g, a, dt) {
  const b = g.boss, D = ADDS[a.kind];
  a.t += dt; a.hit = Math.max(0, a.hit - dt); a.atk -= dt; a.swing = Math.max(0, a.swing - dt);
  if (b.dead) { a.moving = false; a.z = 0; return; }
  // a skeleton does not outlast the necromancer who raised it
  if (a.owner != null && !g.adds.some(n => n.id === a.owner && !n.dead)) { crumble(g, a); return; }
  if (a.kind === 'skel_rider') { updateBoneRider(g, a, dt); return; }
  if (a.kind === 'skel_king') { heel(g, a, dt); clampArena(a); return; }   // a trophy: it just follows you about
  if (a.kind === 'skel_healer') {
    // mends the boss; once there is nothing to mend, it builds a ward instead, up to WARD_MAX of max health
    heel(g, a, dt);
    clampArena(a);
    if (a.atk <= 0 && Math.hypot(a.x - b.x, a.y - b.y) < b.r + D.reach && !b.evade) {
      const cap = b.maxhp * WARD_MAX, ward = b.ward || 0;
      a.atk = 0.3;
      if (b.hp < b.maxhp) {
        b.hp = Math.min(b.maxhp, b.hp + D.heal);
        a.atk = D.rate; a.swing = 0.3;
        for (let i = 0; i < 4; i++) part(g, b.x + (g.rng() - 0.5) * 14, b.y - 2 + (g.rng() - 0.5) * 8, 0, -10 - g.rng() * 10, 0.6, 'heal');
      } else if (ward < cap) {
        b.ward = Math.min(cap, ward + D.heal);
        achieve(g, 'UNHOLY');
        a.atk = D.rate; a.swing = 0.3;
        for (let i = 0; i < 4; i++) { const k = g.rng() * TAU; part(g, b.x + Math.cos(k) * 14, b.y + Math.sin(k) * 12, 0, -8, 0.5, 'frost'); }
      }
    }
    return;
  }
  let tgt = null, td = Infinity;
  for (const u of g.units) {
    if (!hittable(u) || u.state === 'flee') continue;
    const d = Math.hypot(u.x - a.x, u.y - a.y);
    if (d < D.sense && d < td) { tgt = u; td = d; }
  }
  if (a.kind === 'necro') {
    // a raise charge every NECRO_CHARGE_T seconds, two at most; each one spent the moment there is a body to spend it on
    if (a.charges == null) { a.charges = 0; a.chargeT = 0; }   // from an older save
    if (a.charges < NECRO_CHARGES) {
      a.chargeT += dt;
      if (a.chargeT >= NECRO_CHARGE_T) { a.chargeT -= NECRO_CHARGE_T; a.charges++; }
    } else a.chargeT = 0;
    for (let i = 0; i < NECRO_CHARGES && a.charges > 0; i++) if (!necroRaise(g, a)) break;   // both at once, if both are ready
    // with both skeletons up he has a hand free: the soul steal hurts a hero and mends him or one of his own
    if (skelsOf(g, a).length >= NECRO_SKELS && tgt && td < SOUL.range) {
      a.fx = tgt.x > a.x ? 1 : -1;
      if (a.atk <= 0) {
        a.atk = SOUL.rate; a.swing = Math.max(a.swing, 0.25);
        g.bolts.push({ x: a.x, y: a.y - 3, dmg: SOUL.dmg, kind: 'ghost', ally: true, tgt, soul: a.id, t: 0 });
        g.events.push('spit');
      }
    }
    // the necromancers keep to your flanks: one behind each shoulder, the third at your tail
    const k = b.face + [Math.PI * 0.75, -Math.PI * 0.75, Math.PI][necrosOf(g).indexOf(a) % 3], dist = b.r + 12;
    if (moveTo(a, b.x + Math.cos(k) * dist, b.y + Math.sin(k) * dist, D.spd, dt)) a.moving = false;
    clampArena(a);
    return;
  }
  if (a.kind === 'spitter') {
    if (a.spits == null) { a.spits = D.spits; a.life = D.life[1]; }   // (from an older save)
    a.life -= dt;
    if (tgt && a.spits > 0) {
      a.fx = tgt.x > a.x ? 1 : -1;
      if (a.atk <= 0) {
        a.atk = D.rate; a.swing = Math.max(a.swing, 0.25);
        // aimed once, at where the target stands now (a little lead on a walker), then on its own
        const lx = tgt.x + (tgt.vx || 0) * 0.15, ly = tgt.y + (tgt.vy || 0) * 0.15, d = Math.hypot(lx - a.x, ly - a.y) || 1;
        g.bolts.push({ x: a.x, y: a.y - 3, vx: (lx - a.x) / d * SPIT_SPD, vy: (ly - a.y) / d * SPIT_SPD, dmg: D.dmg, kind: 'spit', ally: true, free: true, from: a, fly: D.fly, flown: 0, poison: D.poison, t: 0 });
        a.spits--;
        g.events.push('spit');
      }
    }
    a.moving = false;
    // spent: ten spits, or its time is up (the last spit still has to land first, so no swing is cut short)
    if ((a.spits <= 0 && a.atk < D.rate - 0.4) || a.life <= 0) {
      a.dead = true;
      text(g, a.x, a.y - 8, 'SPENT', 'cream', 1.1);
      for (let i = 0; i < 8; i++) { const k = g.rng() * TAU, s = 10 + g.rng() * 22; part(g, a.x, a.y - 1, Math.cos(k) * s, Math.sin(k) * s, 0.45, SPIT_COL); }
      g.events.push('adddie');
    }
    return;
  }
  // gnashers and skeletons never stray too far from you
  if (Math.hypot(a.x - b.x, a.y - b.y) > 95) tgt = null;
  if (a.kind === 'skel_caster') {
    // frail, so it stays by you and throws from there
    if (tgt && td <= D.reach) {
      a.moving = false;
      a.fx = tgt.x > a.x ? 1 : -1;
      if (a.atk <= 0) {
        a.atk = D.rate; a.swing = 0.25;
        g.bolts.push({ x: a.x, y: a.y - 3, dmg: D.dmg, kind: 'shadow', ally: true, tgt, t: 0 });
        g.events.push('spit');
      }
    } else heel(g, a, dt);
    clampArena(a);
    return;
  }
  if (tgt) {
    const reach = a.r + D.reach;
    if (td > reach - 1) moveTo(a, tgt.x, tgt.y, D.spd, dt); else a.moving = false;
    if (td < reach + 1 && a.atk <= 0) {
      a.atk = D.rate * (0.85 + g.rng() * 0.3);
      a.swing = 0.2;
      hurt(g, tgt, D.dmg);
      g.events.push('bite');
    }
  } else heel(g, a, dt);
  clampArena(a);
}

// tests only: the pieces a scripted run needs to set a scene up
export const TEST = { spit, slam, tryCast, stun, spawnAdd, summon, kill, hurt, hurtAdd, hurtBoss, mkUnit, newParty, spawnDungeon, spawnRaid, spawnRider, spawnKing, garrison, raidComp, dungeonComp, raiseKind, necroRaise };

// ---------------------------------------------------------------------------------------------- the store

export const maxLevel = id => id === 'summon' ? 2 : 3;

// this run's ability numbers, with every upgrade applied
export function applyLevels(g) {
  const L = k => g.lvl[k] || 0, a = JSON.parse(JSON.stringify(ABIL));
  a.swipe.dmg *= 1 + 0.3 * L('swipe'); a.swipe.range += 3 * L('swipe');
  a.stomp.dmg *= 1 + 0.3 * L('stomp'); a.stomp.range *= 1 + 0.12 * L('stomp');
  a.breath.dps *= 1 + 0.3 * L('breath'); a.breath.dmg *= 1 + 0.3 * L('breath'); a.breath.range *= 1 + 0.15 * L('breath');
  a.roar.range *= 1 + 0.15 * L('roar'); a.roar.fear += 0.6 * L('roar');
  a.tail.dmg *= 1 + 0.3 * L('tail'); a.tail.range += 3 * L('tail');
  a.beam.dps *= 1 + 0.35 * L('beam'); a.beam.range *= 1 + 0.2 * L('beam');
  a.ice.range *= 1 + 0.25 * L('ice'); a.ice.life += 2 * L('ice');
  a.charge.dmg *= 1 + 0.3 * L('charge'); a.charge.range *= 1 + 0.2 * L('charge'); a.charge.stun += 0.5 * L('charge');
  a.haste.time += 1.5 * L('haste'); a.haste.boost += 0.2 * L('haste');
  // what the last level of each adds (see BALL, TWICE and friends)
  const top = k => L(k) >= maxLevel(k);
  for (const k of ['swipe', 'stomp']) {
    a[k].hits = top(k) ? 2 : 1;
    if (top(k)) { a[k].dmg *= TWICE; a[k].kb *= TWICE; a[k].wind *= TWICE; a[k].dur *= TWICE; }
  }
  a.tail.range = a.swipe.range * TAIL_REACH; a.tail.hits = top('tail') ? 3 : 2; a.tail.rewind = 0.5;
  a.breath.balls = top('breath') ? BALL.n : 0;
  a.beam.side = top('beam') ? BEAM_SIDE : 0;
  a.roar.stun = top('roar') ? ROAR_STUN : 0;
  a.ice.slow = ICE_SLOW * (top('ice') ? ICE_DEEP : 1); a.ice.root = top('ice') ? ICE_ROOT : 0;
  a.charge.leap = top('charge'); a.charge.trample = top('charge');
  g.abil = a;
  const b = g.boss, old = b.maxhp;
  b.maxhp = BOSS_HP * (1 + 0.25 * L('fur'));
  b.hp = Math.max(1, b.hp + b.maxhp - old);
}

// what the store shows for one catalogue entry
export function abilityOffer(g, id) {
  const it = ABILITIES.find(a => a.id === id), lvl = g.lvl[id] || 0, max = maxLevel(id);
  if (it.passive) {
    const cost = lvl < max ? [it.cost, ...UP_COST.slice(1)][lvl] : null;
    return { it, owned: lvl > 0, lvl, max, buyCost: null, upCost: cost, upText: it.up };
  }
  const owned = g.owned.has(id);
  const upCost = owned && lvl < max ? (it.upCost || UP_COST)[lvl] : null;
  const upText = it.ups ? it.ups[lvl] : it.up;
  return { it, owned, lvl, max, buyCost: owned ? null : it.cost, upCost, upText };
}

// Health between levels: it carries over, and the Hoard sells it back at HEAL_COST points a point of health (a whole
// bar's worth costs about what a mid-price ability does). healOffer says what one press buys: a quarter of the bar, or
// whatever is missing if that is less, cut down to what the points can pay for.
export const HEAL_COST = 2.5, HEAL_STEP = 0.25;
export function healOffer(g) {
  const b = g.boss, missing = Math.max(0, Math.floor(b.maxhp - b.hp));
  const hp = Math.min(missing, Math.round(b.maxhp * HEAL_STEP));
  const afford = Math.min(hp, Math.floor(g.points / HEAL_COST));
  return { missing, hp, afford, cost: Math.ceil(afford * HEAL_COST), full: Math.ceil(missing * HEAL_COST) };
}
export function healBoss(g, free = false) {
  const o = healOffer(g), hp = free ? o.hp : o.afford;
  if (hp <= 0 || !(free || spend(g, o.cost))) return false;
  g.boss.hp = Math.min(g.boss.maxhp, g.boss.hp + hp);
  return true;
}

export function spend(g, n) {
  if (g.points < n) return false;
  g.points -= n; g.spent += n;
  return true;
}

// (free: the debug mode's Hoard, which charges nothing)
export function buyAbility(g, id, free = false) {
  const o = abilityOffer(g, id);
  if (o.buyCost == null || !(free || spend(g, o.buyCost))) return false;
  g.owned.add(id);
  g.grew = true;   // (Hatched Perfect: a loop won without this)
  const slot = g.slots.indexOf(null);
  if (slot >= 0) g.slots[slot] = id;
  return true;
}

export function upgradeAbility(g, id, free = false) {
  const o = abilityOffer(g, id);
  if (o.upCost == null || !(free || spend(g, o.upCost))) return false;
  g.lvl[id] = (g.lvl[id] || 0) + 1;
  g.grew = true;   // (Hatched Perfect: a loop won without this)
  applyLevels(g);
  mutated(g);
  return true;
}

// debug only: takes a level of mutation back off (an ability you learnt keeps its slot; it is never unlearnt here)
export function unmutateAbility(g, id) {
  if (!(g.lvl[id] > 0)) return false;
  g.lvl[id]--;
  applyLevels(g);
  return true;
}

// puts an owned ability in slot i; if it was already in another slot, the two swap
// a slot can be given something or swapped, never emptied: moving an ability onto an empty key only swaps the empty
// slot round, so everything you own stays on a key
export function setSlot(g, i, id) {
  if (!id || !g.owned.has(id) || id === 'roar') return;   // Roar has Space; it takes no slot
  // moving an ability off another slot leaves that slot empty (it used to swap the two)
  const j = g.slots.indexOf(id);
  if (j >= 0 && j !== i) g.slots[j] = null;
  const was = g.slots.join();
  g.slots[i] = id;
  if (g.slots.join() === was) return;
  g.loadoutChanged = true;   // (Hatched Perfect: a loop won without this)
  achieve(g, 'LIFE_FINDS_A_WAY');
  if (g.slots.some(Boolean) && !g.slots.some(k => RANGED[k])) achieve(g, 'DO_YOU_PRACTICE');
}

// ---------------------------------------------------------------------------------------------- the store's demo reel

// A little world for the store's preview screen: the boss on the first map, nothing spawning, a 5-man walking into
// whatever ability is on show, cast on a loop. demoSet picks the ability and its level; demoStep runs it.
const DEMO_AT = { x: 110, y: 96 };
export function createDemo(look) {
  const d = createGame(7, look);
  d.dir.final = true;   // the director stays home
  // a plain field: no path, and the rocks are somewhere else entirely
  Object.assign(d.map, { plain: true, A: { x: -400, y: -400 }, B: { x: -300, y: -400 } });
  d.demo = { id: 'swipe', t: 0, cycle: 0 };
  return d;
}

export function demoSet(d, id, lvl, look) {
  for (const k of ['units', 'parties', 'corpses', 'ghosts', 'fires', 'ice', 'bolts', 'parts', 'texts', 'barks', 'rings', 'adds', 'ashes', 'balls', 'steam']) d[k] = [];
  const it = ABILITIES.find(a => a.id === id);
  d.owned = new Set([id, 'swipe', 'roar']); d.lvl = { [id]: lvl };
  d.slots = [it.passive ? 'swipe' : it.space ? null : id, null, null, null, null];   // (Roar is cast with Space)
  if (look) d.look = { ...look };
  const b = d.boss;
  b.hp = b.maxhp;
  applyLevels(d);
  Object.assign(b, { x: DEMO_AT.x, y: DEMO_AT.y, face: 0, act: null, queue: null, haste: 0, taunt: null, evade: null, dead: false, hp: b.maxhp });
  for (const k in b.cd) b.cd[k] = 0;
  d.demo = { id, t: 0, cycle: 0 };
  d.banner = null; d.thought = null;
  demoParty(d);
  demoDead(d);
}

// A necromancer arrives alone and needs bodies, and nobody much dies in the shop, so the Call Adds demo at its last
// level keeps two fallen heroes lying behind the boss for him to raise.
function demoDead(d) {
  if (d.demo.id !== 'summon' || (d.lvl.summon || 0) < 2) return;
  const spots = [{ cls: 'warrior', x: DEMO_AT.x - 26, y: DEMO_AT.y - 12 }, { cls: 'mage', x: DEMO_AT.x - 30, y: DEMO_AT.y + 12 }];
  for (const s of spots) {
    if (d.corpses.some(c => c.demo === s.cls) || d.adds.some(a => a.kind === SKEL_OF[CLASS[s.cls].role] && !a.dead)) continue;
    d.corpses.push({ u: null, x: s.x, y: s.y, cls: s.cls, t: 0, demo: s.cls });
  }
}

function demoParty(d) {
  const p = newParty(d, 'dungeon');
  p.power = 0.6;
  const tail = d.demo.id === 'tail';
  const comp = ['warrior', 'priest', 'rogue', 'mage', 'hunter'];
  comp.forEach((cls, i) => {
    const x = tail ? 30 + i * 6 : 200 + i * 7, y = DEMO_AT.y - 14 + i * 7;
    const u = mkUnit(d, p, cls, x, y);
    u.slotA = u.role === 'melee' ? (d.rng() - 0.5) * 1.2 : Math.PI + (d.rng() - 0.5) * 1.2;
    // (behind the boss the casters stand inside the tail's reach, or the reel would show it sweeping at nothing)
    u.slotD = tail ? (u.role === 'healer' ? 38 : u.role === 'ranged' ? 33 : 2) : u.role === 'healer' ? 50 : u.role === 'ranged' ? 42 : 2;
    u.home = { x, y };
  });
}

export function demoStep(d, dt) {
  const dm = d.demo, b = d.boss, id = dm.id;
  dm.t += dt;
  const live = d.units.filter(u => !u.dead && !u.gone);
  // a fresh party once this one is dead or scared off screen
  if (!live.length || live.every(u => u.x < -20 || u.x > W + 20 || u.y < -20 || u.y > H + 20)) {
    if ((dm.gap = (dm.gap || 0) + dt) > 1.2) { dm.gap = 0; d.units = []; d.parties = []; demoParty(d); }
  }
  // the boss cannot lose in the shop
  b.hp = b.maxhp; b.dead = false; b.evade = null;
  const near = live.reduce((a, u) => !a || Math.hypot(u.x - b.x, u.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? u : a, null);
  const aim = near ? { x: near.x, y: near.y } : { x: b.x + 40, y: b.y };
  const inp = { mx: aim.x, my: aim.y, ax: 0, ay: 0, press: {}, hold: {} };
  const dist = near ? Math.hypot(near.x - b.x, near.y - b.y) : 999;
  const it = ABILITIES.find(a => a.id === id);
  if (id === 'tail') { inp.mx = b.x + (b.x - aim.x); inp.my = b.y + (b.y - aim.y); }
  if (id === 'haste') {
    // zoomies: run laps of the clearing
    const k = Math.floor(dm.t / 1.6) % 2 ? -1 : 1;
    inp.ax = k; inp.mx = b.x + k * 30; inp.my = b.y;
    if (b.haste <= 0 && !b.act) { b.cd.haste = 0; inp.press.slot0 = true; }
    if (Math.hypot(b.x - DEMO_AT.x, b.y - DEMO_AT.y) > 70) { inp.ax = Math.sign(DEMO_AT.x - b.x); }
  } else if (id === 'swipe' || it.passive) {
    if (dist < 34) inp.hold.slot0 = true;
  } else {
    // everything else goes off once the party is close enough to be worth it, then again after a short breather
    const ready = !b.act && dm.t - (dm.last || -9) > 3.2;
    const range = { stomp: 34, roar: 70, breath: 60, beam: 160, ice: 44, charge: 60, summon: 200, tail: d.abil.tail.range - 2 }[id] || 40;
    // (one necromancer is enough to show what he does)
    const full = id === 'summon' && (d.lvl.summon || 0) >= 2 && necrosOf(d).length > 0;
    if (ready && dist < range && !full) { b.cd[id] = 0; inp.press[it.space ? 'space' : 'slot0'] = true; dm.last = dm.t; }
  }
  demoDead(d);
  // the boss wanders back to its mark between casts (charge brings itself back)
  if (!b.act && id !== 'haste' && Math.hypot(b.x - DEMO_AT.x, b.y - DEMO_AT.y) > 6) {
    inp.ax = clamp((DEMO_AT.x - b.x) / 20, -1, 1); inp.ay = clamp((DEMO_AT.y - b.y) / 20, -1, 1);
  }
  step(d, inp, dt);
  // he starts with his raises ready here, so the reel gets to the point
  for (const a of d.adds) if (a.kind === 'necro' && !a.primed) { a.primed = true; a.charges = NECRO_CHARGES; }
  if (d.adds.length > 4) d.adds.splice(0, d.adds.length - 4);
  d.events.length = 0; d.banner = null; d.thought = null; d.clear = null; d.store = false;
}

function part(g, x, y, vx, vy, life, kind) { if (g.parts.length < 400) g.parts.push({ x, y, vx, vy, t: 0, life, kind }); }
function text(g, x, y, s, col, life = 1.1) { g.texts.push({ x, y, s, col, t: 0, life }); }
function bark(g, u, s) {
  g.barks = g.barks.filter(k => k.u !== u);
  if (g.barks.length >= 6) g.barks.shift();
  g.barks.push({ u: u.dead ? null : u, x: u.x, y: u.y, s, t: 0, life: 2 });
}
function banner(g, s, sub, dur = 3.2) { g.banner = { s, sub, t: 0, dur }; }

// New Game+: a fresh run from level 1 with every ability, upgrade and slot from the run you won, and tougher heroes.
// ---------------------------------------------------------------------------------------------- achievements

const FARM = { cow: 1, pig: 1, chicken: 1, horse: 1 };
const PET_CLS = cls => !!CLASS[cls]?.pet;
// someone killed (heroes and pets here; props.js hurtCritter reports animals and townsfolk through critterDown)
function killed(g, u) {
  if (!g.counts) return;
  bump(g, 'creatures');
  if (!PET_CLS(u.cls)) humanDown(g);
  if (u.role === 'rider') {
    achieve(g, 'WHO_WAS_THAT_GUY');
    if (g.rec && g.boss.act?.kind === 'swipe' && !u.grabbed) achieve(g, 'TOO_SLOW');
  }
  if (u.role === 'king') {
    achieve(g, 'REGICIDE');
    if (g.flatKing || g.boss.act?.kind === 'charge') achieve(g, 'SHAH_FLOOR_MAT');
  }
  g.flatKing = false;
  // the whole party: a 5-man, a 25-man or the 40-man (pets aside), every one dead (not one got away)
  const p = u.party, folk = p.units.filter(v => !PET_CLS(v.cls));
  if (p.type !== 'rider' && !p.wiped && folk.every(v => v.dead)) {
    p.wiped = true;
    if (folk.length >= 40) achieve(g, 'FULL_CLEAR');
    else if (folk.length >= 25) achieve(g, 'RAID_WIPE');
    else if (folk.length >= 5) achieve(g, 'PARTY_WIPE');
  }
}
// an animal or townsperson killed (props.js hurtCritter)
export function critterDown(g, c) {
  if (!g.counts) return;
  bump(g, 'creatures');
  if (P.CRITTERS[c.kind]?.human) humanDown(g);
}
// a human down, hero or townsperson: counted this loop (Milli-cide) and for good (Killing Machine)
function humanDown(g) {
  g.humans = (g.humans || 0) + 1;
  if (g.humans >= 1000) achieve(g, 'MILLICIDE');
  if (bump(g, 'humans') >= 10000) achieve(g, 'KILLING_MACHINE');
}
// a level beaten (the secret one aside)
function beatLevel(g) {
  const m = g.map;
  if (!m.level || m.level.secret || !(m.n >= 1 && m.n <= 7)) return;
  achieve(g, 'LEVEL_' + m.n);
}
// the castle down: the loop is won
function wonLoop(g) {
  if (g.ng >= 1) achieve(g, 'NG_PLUS');
  if (g.ng >= 5) achieve(g, 'NG_PLUS_5');
  if (g.ng >= 1 && !g.usedRanged) achieve(g, 'DO_YOU_FIGHT');
  // Hatched Perfect: a new game (not New Game+, not jumped into) won as it hatched: nothing bought, nothing mutated, the
  // loadout never touched (healing at the Hoard is fine)
  if (g.ng === 0 && !g.jumped && !g.grew && !g.loadoutChanged) achieve(g, 'HATCHED_PERFECT');
}
// the mutation count: every ability mutated once, one all the way, all of them all the way
function mutated(g) {
  const all = ABILITIES.filter(a => !a.passive && !a.space && (a.ups || a.up));
  const max = a => a.ups ? a.ups.length : 1, lv = a => g.lvl[a.id] || 0;
  if (all.some(a => lv(a) >= max(a))) achieve(g, 'ITS_EVOLUTION');
  if (all.every(a => lv(a) >= 1)) achieve(g, 'TEST_SUBJECT');
  if (all.every(a => lv(a) >= max(a))) achieve(g, 'BECOME_DEATH');
}
// once a second on the levels that can be flattened: is everything down? (Level 5: the City Wall itself; 6 and 7:
// every structure, lamps and all, so not rubble.) Lumbering Nuke wants all three in one loop.
const RAZE = { wall: 5, city: 6, castle: 7 };
function razeCheck(g, dt) {
  const n = RAZE[g.map.level?.id];
  if (!n || !g.counts || g.map.level.secret) return;
  g.razeT = (g.razeT || 0) - dt;
  if (g.razeT > 0) return;
  g.razeT = 1;
  let all;
  // (only the sections that are wall: the two padding curtains past each end of the map carry no piece of it)
  if (n === 5) { const real = (g.map.wall || []).filter(s => s.prop); all = real.length > 0 && real.every(s => s.prop.state !== 'up'); }
  else all = g.props.every(p => p.state !== 'up' || P.KINDS[p.kind].push);
  if (n === 6 && g.props.some(p => /^cf_/.test(p.kind)) && g.props.filter(p => /^cf_/.test(p.kind)).every(p => p.state !== 'up')) achieve(g, 'SHAKA');
  if (!all) return;
  achieve(g, { 5: 'ALL_OF_IT', 6: 'EVERY_LAST_LAMPPOST', 7: 'TOTAL_ANNIHILATION' }[n]);
  (g.razed ||= {})[n] = true;
  if (g.razed[5] && g.razed[6] && g.razed[7]) achieve(g, 'LUMBERING_NUKE');
}
// Ice Floor: everyone (human) who stands on one patch while it lasts
function iceCheck(g) {
  if (!g.counts) return;
  for (const ic of g.ice) {
    const seen = ic.hum ||= new Set();
    if (seen.size >= 25) continue;
    for (const u of g.units) if (hittable(u) && !PET_CLS(u.cls) && Math.hypot(u.x - ic.x, u.y - ic.y) < ic.r) seen.add('u' + u.id);
    for (const c of g.critters) if (!c.dead && P.CRITTERS[c.kind]?.human && Math.hypot(c.x - ic.x, c.y - ic.y) < ic.r) seen.add('c' + c.id);
    if (seen.size >= 25) achieve(g, 'BRRRRRR');
  }
}

export function newGamePlus(prev, look) {
  const g = createGame(undefined, look);
  g.ng = (prev.ng || 0) + 1;
  g.owned = new Set(prev.owned);
  g.lvl = { ...prev.lvl };
  g.slots = [...prev.slots];
  migrate(g);   // a build won before Roar moved to Space still has it in a slot
  applyLevels(g);
  g.boss.hp = g.boss.maxhp;
  return g;
}

// The ending: back in the clearing, the boss comes home to its rocks. A tiny script drives the ordinary sim (nobody
// spawns, nothing scores); the page adds the captions and hearts. Its last part ('home': the boss patting its rocks,
// hearts everywhere) loops until the player presses something, so endingStep never reports the scene over. The hearts
// belong to this scene only: touching a rock in the Clearing itself gives none.
const ENDING_DASH = 3.2;   // how much faster than a walk the boss goes between the rocks in the last part (as haste.boost)
export const ENDING_LINES = [
  [0, 'THE KINGDOM IS RUBBLE.'],
  [2.8, 'THE HEROES HAVE ALL LOGGED OFF.'],
  [5.6, 'AND AT LAST, THE LONG WALK HOME.'],
];
export function createEnding(look) {
  const e = createGame(11, look);
  e.dir.final = true;
  const { A, B } = e.map;
  Object.assign(e.boss, { x: W - 8, y: H - 26, face: Math.PI * 1.2 });
  e.lastMark = 'A';   // walking to B first
  e.end = { wp: [{ x: W - 70, y: H - 46 }, { x: B.x + 40, y: B.y + 22 }], t: 0, phase: 'walk', caption: ENDING_LINES[0][1], capT: 0, hearts: [], at: null, done: false };
  return e;
}
export function endingStep(e, dt) {
  const en = e.end, b = e.boss, { A, B } = e.map;
  en.t += dt; en.capT += dt;
  const say = s => { if (en.caption !== s) { en.caption = s; en.capT = 0; } };
  const heart = n => { for (let i = 0; i < n; i++) en.hearts.push({ x: b.x + (e.rng() - 0.5) * 18, y: b.y - 8 - e.rng() * 6, vx: (e.rng() - 0.5) * 8, t: -i * 0.18 }); };
  for (const h of en.hearts) { h.t += dt; if (h.t > 0) { h.y -= 9 * dt; h.x += h.vx * dt; } }
  en.hearts = en.hearts.filter(h => h.t < 2.4);
  if (en.phase === 'walk') for (const [t, s] of ENDING_LINES) if (en.t >= t) say(s);

  const inp = { mx: b.x - 30, my: b.y, ax: 0, ay: 0, press: {}, hold: {} };
  const go = (p, side, pace = 1) => {
    const tx = p.x + side * 15, ty = p.y + 3, dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    if (d < 2) return true;
    inp.ax = dx / Math.max(d, 8) * pace; inp.ay = dy / Math.max(d, 8) * pace;
    inp.mx = b.x + dx; inp.my = b.y + dy;
    return false;
  };
  const look = p => { inp.mx = p.x; inp.my = p.y; };
  if (en.phase === 'walk') {
    // a tired amble in from the corner, the long way round
    if (en.wp.length) { if (go(en.wp[0], 0, 0.55)) en.wp.shift(); }
    else if (go(B, 1, 0.7)) { en.phase = 'other'; en.at = en.t; e.lastMark = 'B'; say('OTHER ROCK!'); heart(6); inp.press.shake = true; e.events.push('buy'); }
  } else if (en.phase === 'other') {
    look(B);
    if (en.t - en.at > 2.6) { en.phase = 'cross'; say('NOW, WHERE IS...'); }
  } else if (en.phase === 'cross') {
    b.haste = 0.5;   // zoomies, obviously
    if (go(A, -1)) { b.haste = 0; en.phase = 'rock'; en.at = en.t; e.lastMark = 'A'; say('ROCK!!'); heart(9); inp.press.shake = true; e.events.push('buy'); }
  } else if (en.phase === 'rock') {
    look(A);
    if (en.t - en.at > 2.6) { en.phase = 'home'; en.at = en.t; say('TOGETHER AGAIN. AS IT SHOULD BE.'); }
  } else if (en.phase === 'home') {
    // The last part, and it loops for as long as the player lets it: the boss dashes back and forth between its two
    // rocks, giving each a quick pat, in a cloud of hearts. en.at is when the loop began; the page counts its "any key"
    // prompt from there, and nothing here ever ends the scene (en.done stays false).
    if (!en.side) en.side = 'B';
    e.abil.haste.boost = ENDING_DASH; b.haste = 0.5;
    const R = en.side === 'A' ? A : B;
    en.patT = Math.max(0, (en.patT || 0) - dt);
    if (en.patT > 0) look(R);
    else if (go(R, en.side === 'A' ? 1 : -1)) { en.patT = 0.22; en.side = en.side === 'A' ? 'B' : 'A'; heart(4); inp.press.shake = true; }
    // the cloud: a steady trickle of hearts wherever it has got to, on top of the burst at each pat
    en.heartT = (en.heartT || 0) - dt;
    if (en.heartT <= 0) { en.heartT = 0.11; heart(1); }
    if (en.t - en.at > 5.5) say('THE END. (LUMBER ON, BOSS!)');
  }
  step(e, inp, dt);
  b.hp = b.maxhp;
  e.texts.length = 0; e.thought = null; e.banner = null; e.barks.length = 0;
  return !en.done;
}
