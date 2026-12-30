// The client's thin adapter over js/combat.js, the one combat engine (seeded, tested by tools/duel-sim.mjs).
// combat.js owns damage, healing, cast times, interrupts, silence, stealth, auras, pets, crowd control with the
// 2.5x PvE multiplier and the diminishing-returns ladder. This file only adds what the open world needs on top:
//   - client fields on fighters (x/z instead of x/y, kind, model, facing, dead) without copying state
//   - player gear -> power/toughness/mitigation, monster stats from world.js levels and ranks
//   - world.js monster abilities turned into combat.js abilities, and the monster / companion / duel-bot AI
//   - combat.js events turned into floating-text events for the renderer
// Grubb's encounter lives in js/grubb.js. Pure: no DOM, no three.
import * as C from './combat.js';
import * as Threat from './threat.js';
import { STATUS_SPEED } from './projectiles.js';
import { CLASSES, CC_RULES, ARMOR, MAX_LEVEL, COMBAT } from './classes.js';
import { ABILITIES as MON_ABILITIES, CC_RESIST_MULT } from './world.js';
import { CONSUMABLES, consumableUse, STAT_NAMES } from './items.js';
import { wearFactor } from './economy.js';
import { steer, sees, navReset, STUCK_EVADE, STUCK_HOME } from './steer.js';
import { inWater, FISH_GRACE } from './swim.js';

export { C };
export const CC_PVE_MULT = CC_RULES.pveMultiplier;
export const TEAM = { players: 1, rivals: 2, monsters: 9 };
export const levelScale = C.levelScale;
const RES_LABEL = { mana: 'Mana', stamina: 'Stamina', energy: 'Energy', rage: 'Rage', none: '' };

// Models that exist in assets/blockout (anything else a world.js monster names gets a tinted stand-in, so the
// client never asks the server for a GLB that is not there).
export const BLOCKOUT_MODELS = new Set(['boss_forklift_wyrm', 'boss_freezerburn', 'boss_lich', 'boss_mother_mycel', 'boss_root_king',
  'mon_freezer_frostling', 'mon_freezer_yeti', 'mon_icebound_cultist', 'mon_glacial_skitterer',      // the Freezer Aisle's own (tools/art/mon_freezer.py)
  'mon_bat', 'mon_frostling', 'mon_ghoul', 'mon_golem', 'mon_imp', 'mon_mimic', 'mon_rat', 'mon_skeleton', 'mon_slime', 'mon_sporeling',
  'mon_turnip', 'customer_adventurer', 'customer_disguised', 'customer_villager', 'staff_barker', 'staff_cashier', 'staff_guard',
  'staff_janitor', 'staff_stocker', 'reuse_endgame_boss', 'loot_crate', 'fix_cart',
  'boss_odd_sock', 'boss_heap_of_unclaimed',      // tools/art/mon_bosses_lost.py
  'mon_w_pike', 'mon_w_snapper', 'mon_w_bagjelly', 'mon_w_lobster', 'mon_w_frog', 'mon_w_eel',      // the rivers and lakes (tools/art/mon_water.py)
  // the finished monster pass (tools/art/monsters.py) covers every family model, so none of these need a stand-in now
  'mon_cow', 'mon_sheep', 'mon_wolf', 'mon_boar', 'mon_crow', 'mon_wasp', 'mon_spider', 'mon_crab', 'mon_scarecrow', 'mon_shrunken', 'mon_repossessor', 'mon_bandit',
  'mon_vane_enforcer', 'mon_clockwork', 'mon_gremlin', 'mon_dustling', 'mon_wisp', 'mon_eel', 'mon_treant', 'mon_yeti', 'mon_drake',
  'mon_deep_sporeling', 'mon_spore_hulk', 'mon_deep_glowbat', 'mon_morel_stalker',      // the Fungal Deeps (tools/art/mon_deeps.py)
  'mon_lost_umbrella', 'boss_lost_and_found', 'boss_doorbuster', 'boss_loss_leader', 'boss_liquidator', 'mon_pantry_skeleton', 'mon_pantry_ghoul', 'mon_ecto_spill', 'mon_marrow_hound', 'mon_warehouse_imp', 'mon_slag_golem', 'mon_ember_hound', 'mon_night_crew', 'mon_umbrella', 'mon_suitcase', 'mon_dust_bunnies', 'mon_forgotten_coat', 'mon_sock_serpent', 'mon_shutter_guard', 'mon_bargain_fiend', 'mon_shadow_shopper', 'mon_clearance_mannequin', 'mon_feral_cart', 'mon_hollow_tater', 'mon_spud_brute', 'mon_sproutling_guard', 'mon_brine_slime', 'old_spudsworth', 'mama_brine', 'boss_gillmaster_fenn', 'boss_puffball_choir', 'boss_shelf_sentinel', 'boss_gristle', 'boss_kindling_foreman', 'boss_pallet_colossus', 'boss_rimejaw', 'boss_sister_slush']);
const STAND_IN = {
  mon_wolf: ['mon_rat', 1.6], mon_boar: ['mon_rat', 1.7], mon_crow: ['mon_bat', 1], mon_wasp: ['mon_bat', 0.7], mon_spider: ['mon_rat', 1.1],
  mon_crab: ['mon_mimic', 0.7], mon_scarecrow: ['mon_skeleton', 1.1], mon_shrunken: ['customer_disguised', 1], mon_repossessor: ['customer_disguised', 1.1],
  mon_bandit: ['customer_adventurer', 1], mon_vane_enforcer: ['staff_guard', 1.1], mon_clockwork: ['mon_golem', 0.6], mon_gremlin: ['mon_imp', 0.8],
  mon_dustling: ['mon_slime', 0.9], mon_wisp: ['mon_frostling', 0.8], mon_eel: ['mon_slime', 1.2], mon_treant: ['mon_turnip', 2],
  mon_yeti: ['mon_ghoul', 1.6], mon_drake: ['mon_imp', 1.8], mon_lost_umbrella: ['mon_bat', 1],
  boss_lost_and_found: ['customer_disguised', 2.2], boss_doorbuster: ['mon_golem', 2.5], boss_loss_leader: ['customer_disguised', 2.4], boss_liquidator: ['mon_golem', 3],
};
export function clientModel(model) {
  if (BLOCKOUT_MODELS.has(model)) return { model, scale: 1 };
  const s = STAND_IN[model];
  return s ? { model: s[0], scale: s[1] } : { model: 'mon_rat', scale: 1 };
}

// ------------------------------------------------------------------ world

export function newWorld(seed = 1) {
  const w = C.createWorld({ seed, arenaRadius: 1e6, log: true });
  w.ents = w.entities;           // the same array: never reassign either name
  w.byId = id => C.byId(w, id);
  w.fx = [];                     // renderer events from the last step
  w.canStand = null;
  w.hazards = [];                // ground effects: { x, z, r, until, dps, src, label }
  w.callerMoves = true;          // the game moves fighters with collision, including feared ones (fleeStep)
  return w;
}
// Remove entities in place (keeps the ents/entities alias).
// Also drops them from combat.js's id index and the spatial grid below.
export function prune(w, keep) {
  let out = 0;
  for (let i = 0; i < w.entities.length; i++) {
    const e = w.entities[i];
    if (keep(e)) w.entities[out++] = e; else w._ix?.delete(e.id);
  }
  if (out !== w.entities.length) { w.entities.length = out; w._grid = null; }
}

// ------------------------------------------------------------------ the spatial grid
//
// Aggro, social aggro, separation and the companions' ally scan ask "who is near (x, z)" through an 8 m grid of the
// world's entities instead of looking at every one. The grid is rebuilt lazily: on the first query after the clock
// moves or the entity count changes (or after gridReset). Within one step positions move a little after the build,
// so a query takes GRID_SLOP extra and the caller checks the real distance.
const GRID = 8, GRID_SLOP = 2;
const gkey = (ix, iz) => (ix + 0x8000) * 0x10000 + (iz + 0x8000);
export function gridReset(w) { w._grid = null; }
function grid(w) {
  let g = w._grid;
  if (g && g.t === w.t && g.n === w.entities.length) return g;
  g = w._grid = { t: w.t, n: w.entities.length, cells: new Map(), camps: new Map() };
  for (const e of w.entities) {
    const k = gkey(Math.floor(e.x / GRID), Math.floor(e.y / GRID));
    let a = g.cells.get(k); if (!a) g.cells.set(k, a = []); a.push(e);
    if (e.camp != null) { let c = g.camps.get(e.camp); if (!c) g.camps.set(e.camp, c = []); c.push(e); }
  }
  return g;
}
// Entities that may be within r of (x, z) (a superset: check the distance). In entity order within a cell.
export function nearby(w, x, z, r) {
  const g = grid(w), R = r + GRID_SLOP, out = [];
  const x0 = Math.floor((x - R) / GRID), x1 = Math.floor((x + R) / GRID), z0 = Math.floor((z - R) / GRID), z1 = Math.floor((z + R) / GRID);
  if ((x1 - x0 + 1) * (z1 - z0 + 1) > g.cells.size) { for (const a of g.cells.values()) for (const e of a) out.push(e); return out; }
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const a = g.cells.get(gkey(ix, iz)); if (a) for (const e of a) out.push(e); }
  return out;
}
// Every entity of a camp (a world.js camp id), wherever it has wandered.
export const campMembers = (w, camp) => grid(w).camps.get(camp) || [];

export { decorate as dress };
function decorate(e, extra = {}) {
  if (!Object.getOwnPropertyDescriptor(e, 'z')) {
    Object.defineProperty(e, 'z', { get() { return this.y; }, set(v) { this.y = v; }, enumerable: true, configurable: true });
    Object.defineProperty(e, 'dead', { get() { return !this.alive; }, set(v) { this.alive = !v; }, configurable: true });
  }
  if (e.face == null) e.face = 0;
  if (e.swing == null) e.swing = 0;
  if (e.scale == null) e.scale = 1;
  if (e.wet == null) { e.wet = 0; e.swimming = false; }      // js/swim.js: G.step keeps them where a place has water
  Object.assign(e, extra);
  return e;
}

// ------------------------------------------------------------------ players

// Equipped items -> combat multipliers. Stats only ever roll where a class uses them (items.js), so summing is fair.
// extra: { wear } how worn the gear is (economy.js: worn-out gear gives less until it is mended), { stats } what
// elixirs add on top (never worn down).
export function gearBonuses(classId, level, equip = {}, extra = {}) {
  const c = CLASSES[classId], s = {};
  const wf = wearFactor(extra.wear);
  let dps = 0;
  for (const it of Object.values(equip)) {
    if (!it) continue;
    for (const [k, v] of Object.entries(it.stats || {})) s[k] = (s[k] || 0) + v * wf;
    if (it.armor) s.armor = (s.armor || 0) + it.armor * wf;
    if (it.dps) dps += it.dps * wf;
  }
  for (const [k, v] of Object.entries(extra.stats || {})) s[k] = (s[k] || 0) + v;
  const sc = levelScale(level);
  const offense = (s.str || 0) + (s.agi || 0) + (s.int || 0) + (s.wis || 0) + (s.cha || 0);
  return {
    stats: s,
    power: 1 + offense * 0.01 + ((s.attack_power || 0) + (s.spell_power || 0) + (s.healing_power || 0)) * 0.005 + dps * 0.01,
    toughness: 1 + (s.sta || 0) * 6 / Math.max(1, c.hp * sc),
    mitigation: Math.min(0.15, (s.armor || 0) * 0.00025),
    composure: Math.min(0.3, (s.resist_cc || 0) * 0.005),   // shorter CC on you
  };
}
// The legendaries a character is wearing (items.js makeLegendary marks them), for combat.js equipPowers.
export const legendaryIds = (equip = {}) => Object.values(equip).filter(it => it && it.legendary).map(it => it.legendary);
// Gear slots a class's skills check (requiresSlot): filled weapon slots.
export function slotsFromEquip(classId, equip = {}) {
  const out = {};
  for (const s of Object.keys(CLASSES[classId].weapons)) out[s] = !!equip[s];
  return out;
}
export function makeHero(w, classId, { x = 0, z = 0, team = TEAM.players, name, kind = 'player', level = 1, equip = {}, slots, extra } = {}) {
  const g = gearBonuses(classId, level, equip, extra);
  const e = C.spawnFighter(w, classId, { team, x, y: z, name, level: Math.min(MAX_LEVEL, level), power: g.power, toughness: g.toughness, slots: slots || slotsFromEquip(classId, equip) });
  e.mitigation = Math.min(0.6, e.mitigation + g.mitigation);
  if (g.composure) e.ccResist = Object.fromEntries(CC_RULES.kinds.map(k => [k, 1 - g.composure]));
  C.equipPowers(e, legendaryIds(equip));
  return decorate(e, { kind, cls: classId, model: 'hero_' + classId, resName: RES_LABEL[e.res.type] || '', gear: equip });   // gear: what it wears, for its model (main.js)
}
// Level-up or gear change: update the same fighter in place (keeps its id, cooldowns, auras).
export function refreshHero(e, level, equip = {}, slots, extra) {
  const c = CLASSES[e.classId], sc = levelScale(level), g = gearBonuses(e.classId, level, equip, extra);
  const frac = e.maxHp ? e.hp / e.maxHp : 1;
  e.level = Math.min(MAX_LEVEL, level);
  e.maxHp = Math.round(c.hp * sc * g.toughness);
  e.hp = Math.max(1, Math.min(e.maxHp, Math.round(e.maxHp * frac)));
  e.power = sc * g.power;
  e.mitigation = Math.min(0.6, ARMOR[c.armor].physical + g.mitigation);
  e.ccResist = g.composure ? Object.fromEntries(CC_RULES.kinds.map(k => [k, 1 - g.composure])) : null;
  e.abilities = c.abilities.filter(a => a.unlock <= e.level);
  e.slots = slots || slotsFromEquip(e.classId, equip);
  C.equipPowers(e, legendaryIds(equip));
  return e;
}

// ------------------------------------------------------------------ consumables
//
// Drinking a tonic, an elixir, poisoning the blade, throwing a flask (items.js CONSUMABLES / CONSUMABLE_USE).
// The effect lands on the fighter as an aura the unit frames show (js/ui-auras.js: a name, a line of text, a
// timer). item: an items.js consumable ({ id, effect, stat, potency, name }). opts.target: the flask's target.
// Returns { ok, reason?, effect, category, cooldown, duration, stat?, potency, hit? }. Cooldowns are per fighter
// and category (e.itemCd), so a second tonic waits its 45 s whichever stack it comes from.
// A dish (effect 'meal') only starts here: eating takes rule.eatSecs of sitting still, which game.js runs (G.eating)
// before it puts the Well Fed aura on with addConsumableAura.
export const itemCooldownLeft = (w, e, category) => Math.max(0, ((e.itemCd || {})[category] || 0) - w.t);
export function useConsumable(w, e, item, opts = {}) {
  const def = CONSUMABLES[item?.id], rule = consumableUse(item);
  if (!def || !rule) return { ok: false, reason: 'not a consumable' };
  if (!e || !e.alive) return { ok: false, reason: 'dead' };
  if (C.isHardCC(w, e)) return { ok: false, reason: 'cc' };
  const left = itemCooldownLeft(w, e, rule.category);
  if (left > 0) return { ok: false, reason: 'cooldown', left };
  const potency = Math.max(1, Math.round(item.potency ?? (def.base + def.per * (item.level || 1))));
  const effect = item.effect || def.effect, stat = item.stat || def.stat || null, name = item.name || def.name;
  const out = { ok: true, effect, category: rule.category, cooldown: rule.cooldown, duration: rule.duration, stat, potency };
  if (effect === 'heal') {
    if (e.hp >= e.maxHp) return { ok: false, reason: 'full health' };
    const real = Math.min(potency, e.maxHp - e.hp);
    e.hp += real; e.stats.healDone += real; out.healed = Math.round(real);
    w.fx.push({ type: 'heal', id: e.id, src: e.id, amount: Math.round(real), x: e.x, z: e.y });
  } else if (effect === 'buff' || effect === 'poison') {
    addConsumableAura(w, e, { ...item, effect, stat, potency, name }, rule.duration);
  } else if (effect === 'meal') {
    if (e.casting) return { ok: false, reason: 'casting' };
    if (rule.peace && w.t - e.lastCombatAt < 5) return { ok: false, reason: 'combat' };      // game.js G.inCombat's 5 s
    out.heal = def.heal; out.stats = { ...(item.stats || def.stats) }; out.eatSecs = rule.eatSecs;
  } else if (effect === 'damage') {
    const t = opts.target;
    if (!t || !t.alive || t.team === e.team) return { ok: false, reason: 'bad target' };
    if (!C.canSee(e, t)) return { ok: false, reason: 'not visible' };
    if (dist(e, t) > rule.range) return { ok: false, reason: 'range', needRange: rule.range - 1 };
    const cx = t.x, cz = t.z;
    let hit = 0;
    for (const o of w.entities) if (o.alive && o.team !== e.team && Math.hypot(o.x - cx, o.z - cz) <= rule.radius && C.canSee(e, o)) { C.dealDamage(w, e, o, potency, { school: 'magic', direct: false, ability: item.id, fixed: true }); hit++; }
    out.hit = hit;
    e.face = Math.atan2(cx - e.x, cz - e.z); e.swing = 0.35;
    w.fx.push({ type: 'flask', id: e.id, x: cx, z: cz, r: rule.radius, item: item.id });
  } else return { ok: false, reason: 'no effect' };
  if (rule.cooldown) (e.itemCd ||= {})[rule.category] = w.t + rule.cooldown;
  w.fx.push({ type: 'consumable', id: e.id, item: item.id, effect, name, x: e.x, z: e.y });
  return out;
}
// The lasting part of an elixir or a weapon poison, as an aura (also how game.js puts a running bottle back on
// a hero who changed zones). One elixir per stat and one poison at a time: a new bottle replaces the old one.
// An elixir's stat itself is the caller's to apply (game.js adds it to the gear stats; elixirStats reads it back).
export function addConsumableAura(w, e, item, left) {
  const rule = consumableUse(item), def = CONSUMABLES[item.id] || {};
  if (!rule || !(left > 0)) return null;
  const effect = item.effect || def.effect, stat = item.stat || def.stat || null, name = item.name || def.name, potency = item.potency;
  let a = null;
  if (effect === 'buff') {
    e.auras = e.auras.filter(x => !(x.elixir && x.stat === stat));
    a = { key: item.id, src: e.id, until: w.t + left, mods: {}, group: null, radius: 0, elixir: true, stat, potency, name, text: `+${potency} ${STAT_LABEL[stat] || stat} from a bottle.` };
  } else if (effect === 'poison') {
    e.auras = e.auras.filter(x => !x.onHit);
    a = { key: item.id, src: e.id, until: w.t + left, mods: {}, group: null, radius: 0, name, text: `Your blows poison: ${Math.round(potency * rule.tickShare)} damage every ${rule.tick} s for ${rule.dotSecs} s.`,
      onHit: { key: 'clearance_poison', name: 'Clearance Poison', dot: { damage: Math.max(1, Math.round(potency * rule.tickShare)), duration: rule.dotSecs, interval: rule.tick, school: 'physical' } } };
  }
  else if (effect === 'meal') {       // one meal at a time, beside any elixirs
    const stats = { ...(item.stats || def.stats) };
    e.auras = e.auras.filter(x => !x.wellFed);
    a = { key: item.id, src: e.id, until: w.t + left, mods: {}, group: null, radius: 0, wellFed: true, stats, name: 'Well Fed', text: `${mealText(stats)} from ${name}.` };
  }
  if (a) e.auras.push(a);
  return a;
}
// A meal's stats in words: '+3 Stamina, +6 Composure' (items.js dishText says them the same way).
export const mealText = stats => Object.entries(stats || {}).map(([s, v]) => `+${v} ${s === 'resist_cc' ? 'Composure' : STAT_NAMES[s] || s}`).join(', ');
const STAT_LABEL = { sta: 'Stamina', int: 'Intellect', resist_cc: 'CC Resist', str: 'Strength', agi: 'Agility', wis: 'Wisdom', cha: 'Charisma' };
// The stats a fighter's running elixirs add (for gearBonuses' extra.stats).
export function elixirStats(w, e) {
  const out = {};
  for (const a of e?.auras || []) if (a.elixir && a.until > w.t) out[a.stat] = (out[a.stat] || 0) + a.potency;
  return out;
}
export function revive(e, hpFrac = 1) { e.alive = true; e.hp = Math.max(1, e.maxHp * hpFrac); e.cc = {}; e.dr = {}; e.auras = []; e.casting = null; e.diedAt = null; e.autoTarget = null; }

// ------------------------------------------------------------------ monsters

// Normal-monster numbers by level, tuned against combat.js class DPS (a same-level kill takes ~8-14 s solo).
// dmg: on top of that (Tim: enemies should hit about 10% harder).
export const MON = { hp: L => 60 + 22 * L, dmg: 1.1, hit: L => (6 + 3.6 * L) * MON.dmg, interval: 2 };
export const RANK = { normal: { hp: 1, dmg: 1 }, champion: { hp: 3, dmg: 1.4 }, boss: { hp: 10, dmg: 2.2 } };
export const DUNGEON_TRASH = { hp: 1.6, dmg: 1.2 };

// A world.js monster ability -> a combat.js ability (or a special the AI runs itself).
export function monsterAbility(id, hit) {
  const A = MON_ABILITIES[id];
  if (!A) return null;
  const base = { id, name: A.name, unlock: 1, cooldown: Math.max(1, A.cd || 0), cost: 0 };
  const cc = A.cc ? { kind: A.cc, duration: A.dur || 2, slow: 0.45 } : undefined;
  const dmg = A.power ? Math.max(1, Math.round(hit * A.power)) : undefined;
  switch (A.kind) {
    case 'melee': return A.cd ? { ...base, type: 'attack', target: 'enemy', range: 3, damage: dmg, school: 'physical' } : null;
    case 'ranged': return { ...base, type: 'spell', target: 'enemy', range: 18, damage: dmg, school: 'magic', cast: /cast/.test(A.note || '') ? 1.5 : 0, cc };
    case 'dot': return { ...base, type: 'attack', target: 'enemy', range: id === 'drain' ? 12 : 4, dot: { damage: Math.max(1, Math.round(hit * A.power)), duration: A.ticks || 4, interval: 1 } };
    case 'aoe': return A.arc ? { ...base, special: 'arc', arc: A.arc, range: A.arc === 'front' ? 6 : 5, damage: dmg }
      : { ...base, type: 'attack', target: 'self', radius: A.radius || 5, damage: dmg, school: 'physical' };
    case 'charge': return { ...base, type: 'attack', target: 'enemy', range: 14, minRange: 4, dash: true, damage: dmg, cc };
    case 'cc': return A.radius ? { ...base, type: 'cc', target: 'self', radius: A.radius, damage: dmg, cc }
      : { ...base, type: 'cc', target: 'enemy', range: 12, damage: dmg, cc };
    case 'heal': return { ...base, type: 'heal', target: 'ally', range: 20, cast: 2, spell: true, heal: Math.round(hit / MON.dmg * A.power * 1.5) };
    case 'buff': return id === 'howl' ? { ...base, type: 'buff', target: 'self', buff: { key: id, duration: 10, radius: 10, mods: { damageDealt: 1.2 } } }
      : { ...base, type: 'buff', target: 'self', buff: { key: id, duration: 8, mods: { damageTaken: 0.67 } } };
    default: return { ...base, special: A.kind, power: A.power, radius: A.radius };   // summon, flee, enrage, stealth, onDeath
  }
}
const RANGED_KINDS = new Set(['ranged']);

// Monster stats for a world.js def at a level. opts: { rank, dungeon, hp (exact, e.g. dungeon bosses), dmgMult }.
const NO_OWN = {};
export function monsterStats(def, level, opts = {}) {
  const rank = opts.rank || def.rank || 'normal';
  const R = RANK[rank] || RANK.normal;
  const trash = opts.dungeon && rank === 'normal' ? DUNGEON_TRASH : { hp: 1, dmg: 1 };
  const own = def.siege ? def : NO_OWN;      // the siege endgame's monsters bring their own toughness (js/siege/monsters.js): hp exactly, or hpMult; and dmgMult
  const hp = Math.round(opts.hp ?? own.hp ?? MON.hp(level) * R.hp * trash.hp * (own.hpMult || 1));
  const hit = MON.hit(level) * R.dmg * trash.dmg * (opts.dmgMult || 1) * (own.dmgMult || 1);
  return def.livestock ? { hp: Math.round(hp * def.hp), hit: hit * def.hit } : { hp, hit };
}
export function makeMonster(w, def, { x = 0, z = 0, level, team = TEAM.monsters, rank, dungeon = false, hp, dmgMult, champion = false, camp = null } = {}) {
  const L = level ?? def.levels?.[0] ?? 1;
  const st = monsterStats(def, L, { rank: champion ? 'champion' : rank, dungeon, hp, dmgMult });
  const abil = (def.abilities || []).map(id => monsterAbility(id, st.hit)).filter(Boolean);
  const ranged = (def.abilities || []).some(id => RANGED_KINDS.has(MON_ABILITIES[id]?.kind)) && !(def.abilities || []).some(id => MON_ABILITIES[id]?.kind === 'melee');
  const fam = def.family;
  const armor = fam === 'construct' || fam === 'crustacean' || fam === 'undead' ? 'mail' : fam === 'mimic' ? 'plate' : 'leather';
  const e = C.spawnMonster(w, {
    name: def.name, hp: st.hp, armor, resist: 0.05, speed: def.speed || (fam === 'plant' || fam === 'ooze' ? 3.2 : 4.4),
    basic: { name: 'Attack', damage: Math.round(st.hit), range: ranged ? 14 : 2.6 + (def.scale || 1) * 0.3, interval: MON.interval, school: ranged ? 'magic' : 'physical' },
    abilities: abil.filter(a => !a.special),
  }, { team, x, y: z });
  e.level = L;
  // the five story bosses have their own blockouts (world.js leaves their model to the family default)
  const cm = BLOCKOUT_MODELS.has(def.id) ? { model: def.id, scale: 1 / (def.scale || 1) } : clientModel(def.model);
  decorate(e, {
    kind: 'monster', def, monId: def.id, rank: champion ? 'champion' : (rank || def.rank || 'normal'), boss: (rank || def.rank) === 'boss', champion: champion || def.rank === 'champion',
    model: cm.model, scale: (def.scale || 1) * cm.scale, tint: def.tint || null, hit: st.hit, specials: abil.filter(a => a.special), cdx: {},
    ccResist: Object.fromEntries(Object.entries(def.cc || {}).map(([k, v]) => [k, CC_RESIST_MULT[v] ?? 1])),
    home: [x, z], camp, aggroR: def.aggro || (ranged ? 12 : 9), dungeon, ranged,
  });
  w.swim?.touch(e, def.water);
  return e;
}

// ------------------------------------------------------------------ queries for the client

export const has = (w, e, kind) => kind === 'stealth' ? !!e.stealthed : C.hasCC(w, e, kind);
export const isCCd = (w, e) => C.isHardCC(w, e);
// Fear: run straight away from whoever feared you, at your (snared) speed. True while feared.
export function fleeStep(w, e, dt, move) {
  const v = C.fleeDir(w, e);
  if (!v) return false;
  const s = C.moveSpeed(w, e) * dt;
  if (s > 0) { move(e, v.x * s, v.y * s); e.face = Math.atan2(v.x, v.y); }
  return true;
}
export const ccList = (w, e) => Object.entries(e.cc || {}).filter(([, c]) => c.until > w.t).map(([k, c]) => ({ kind: k, left: c.until - w.t }));
export const cooldownLeft = (w, e, id) => C.cooldownLeft(w, e, id);
export const moveSpeed = (w, e) => C.moveSpeed(w, e);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const isEnemy = (a, b) => a.team !== b.team;
export const classAbilities = classId => CLASSES[classId]?.abilities || [];

// Use a class skill by id. targetId: enemy (or ally for heals/buffs). Returns combat.js's { ok, reason } plus needRange.
export function cast(w, e, abilityId, targetId) {
  const ab = C.findAbility(e, abilityId);
  if (!ab) return { ok: false, reason: 'not learned' };
  let tid = targetId;
  if (ab.target === 'ally') { const t = C.byId(w, targetId); tid = t && t.alive && t.team === e.team ? t.id : null; }
  const r = C.useAbility(w, e, abilityId, tid);
  if (!r.ok && r.reason === 'range') r.needRange = (ab.range || 3) - 0.5;
  if (r.ok) { e.swing = 0.35; const t = C.byId(w, tid); if (t && t !== e) e.face = Math.atan2(t.x - e.x, t.z - e.z); }
  return r;
}
export const REASONS = { cooldown: 'Not ready yet', gcd: null, resource: 'Not enough ', cc: 'You can\'t do that right now', silenced: 'Silenced',
  behind: 'Move behind the target to use Backstab.',
  lockout: 'Locked out', rooted: 'Rooted', 'needs stealth': 'Needs stealth', once: 'Once per stealth. Hide again first.', 'in combat': 'Only out of combat', hunted: 'Something is after you', 'no pet': 'No pet', 'pet out': 'Pet already out',
  'bad target': 'Invalid target', 'not visible': 'Can\'t see the target', range: 'Out of range', 'too close': 'Too close', 'no way': 'No clear way there', casting: null, unknown: null, 'not learned': 'Not learned yet' };

// ------------------------------------------------------------------ AI

// Monster AI: aggro the nearest visible enemy, call the camp, chase, use skills, flee/enrage/summon, leash home.
export function stepMonster(w, m, dt, move, hooks = {}) {
  if (!m.alive || m.puppet || m.ai === 'scripted') return;      // puppet: another player's game runs it (js/dungeon-share.js)
  if (m.evading) {
    m.threat = m.autoTarget = m.provokedBy = null;
    const [hx, hz] = m.home, d = Math.hypot(hx - m.x, hz - m.z);
    if (d < 0.5) { m.evading = false; m.hp = m.maxHp; m.auras = m.auras.filter(a => a.key !== 'evade'); m.cdx = {}; m.fled = m.enraged = m.summoned = false; m.dryT = null; return; }
    // round whatever is in the way (js/steer.js); wedged for good: home anyway, the way a WoW evade warps
    m.face = Math.atan2(hx - m.x, hz - m.z);
    if (steer(w, m, hx, hz, Math.min(d, (m.speed || 4) * 2 * dt), move) > STUCK_HOME) { m.x = hx; m.z = hz; navReset(m); }
    return;
  }
  if (fleeStep(w, m, dt, move)) return;
  if (m.def?.livestock) return stepStock(w, m, dt, move);
  if (m.holdStill) { m.holdStill = false; return; }      // a world boss winding up (js/worldboss.js)
  const attacker = m.provokedBy != null ? C.byId(w, m.provokedBy) : null;
  m.provokedBy = null;
  let tgt = m.autoTarget != null ? C.byId(w, m.autoTarget) : null;
  if (m.tauntedUntil > w.t) { const by = C.byId(w, m.tauntedBy); if (by && by.alive) tgt = by; }     // it touched the Velvet Rope
  const fair = o => o.alive && o.team !== m.team && !o.ghost && !o.calm && C.canSee(m, o) && !(m.def?.water === 'fish' && w.swim && !inWater(o));
  if (tgt && (!tgt.alive || !C.canSee(m, tgt) || tgt.team === m.team || tgt.calm)) tgt = null;      // (calm: they ride off on horseback)
  // whoever did the most to it (js/threat.js), unless a taunt holds it or it cannot turn round just now
  const idle = m.autoTarget == null;
  if (!(tgt && m.tauntedUntil > w.t) && !C.isHardCC(w, m) && !m.casting) tgt = Threat.pick(m, tgt, id => C.byId(w, id), fair);
  // a fish fights only who is in the water with it: whoever climbs out of it, or shoots at it from the land, it leaves
  // to it after a second's grace (docs/SWIMMING.md)
  const fish = m.def?.water === 'fish';
  if (fish && w.swim) {
    const by = m.hurtBy != null ? C.byId(w, m.hurtBy) : null; m.hurtBy = null;
    const shot = !!by && by.team !== m.team && !inWater(by);
    if (shot) m.dryShot = w.t;
    if (shot || tgt && !inWater(tgt)) m.dryT ??= w.t;
    else if (m.dryT != null && w.t - (m.dryShot ?? -9) > FISH_GRACE * 1.5) m.dryT = null;
    if (m.dryT != null && w.t - m.dryT >= FISH_GRACE) { m.dryT = null; evade(w, m); return; }
  }
  if (!tgt && !attacker && C.isHardCC(w, m)) { m.autoTarget = null; return; }      // stunned or asleep: it notices nobody and goes nowhere
  if (!tgt || idle) {
    if (!tgt && attacker && attacker.team !== m.team && C.canSee(m, attacker)) tgt = attacker;
    let bd = Threat.noticeR(m);
    if (!tgt) for (const o of nearby(w, m.x, m.z, bd)) {      // the spatial grid: only what is near
      if (!o.alive || o.team === m.team || o.isPet && !o.alive || o.kind === 'npc') continue;
      if (o.calm || fish && w.swim && !inWater(o)) continue;
      const d = dist(o, m);
      if (d < bd && C.canSee(m, o) && !w.cliff?.(m.x, m.z, o.x, o.z)) { bd = d; tgt = o; }      // (nobody notices you up on a cliff, or down below one)
    }
    if (tgt) {   // social aggro: the camp comes too (those near it, and never one on its way home), or whoever stands within 6
      for (const o of m.camp != null ? campMembers(w, m.camp) : nearby(w, m.x, m.z, 6)) if (o !== m && o.alive && o.kind === 'monster' && o.team === m.team && o.autoTarget == null && !o.ai && !o.evading && (m.camp != null ? o.camp === m.camp && dist(o, m) <= Threat.THREAT.help : dist(o, m) < 6)) o.autoTarget = tgt.id;
    }
  }
  m.autoTarget = tgt ? tgt.id : null;
  if (!tgt) {
    const [hx, hz] = m.home, d = Math.hypot(hx - m.x, hz - m.z);
    if (d > (fish && w.swim ? ROAM + 2 : 1.5) && !m.dungeonBoss && !C.isImmobile(w, m)) {
      m.roam = null;
      m.face = Math.atan2(hx - m.x, hz - m.z);      // it goes home forwards
      if (steer(w, m, hx, hz, Math.min(d, (m.speed || 4) * 0.6 * dt), move) > STUCK_HOME) { m.x = hx; m.z = hz; navReset(m); }
    }
    else if (fish && w.swim) roamFish(w, m, dt, move);
    if (w.t - m.lastCombatAt > 6) { m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.1 * dt); m.threat = null; }
    return;
  }
  m.roam = null;
  // leash: too far from home and out of the fight for a while -> evade back at full health
  if (!m.dungeon && Math.hypot(m.x - m.home[0], m.z - m.home[1]) > Threat.THREAT.leash) { evade(w, m); return; }
  const d = dist(tgt, m);
  if (C.isHardCC(w, m) || m.casting) return;
  m.face = Math.atan2(tgt.x - m.x, tgt.z - m.z);
  const hpPct = m.hp / m.maxHp;
  // specials
  for (const s of m.specials) {
    if (s.special === 'flee' && !m.fled && hpPct < 0.2) { m.fled = true; m.fleeT = 5; w.fx.push({ type: 'text', id: m.id, text: 'FLEES!', x: m.x, z: m.z }); }
    if (s.special === 'enrage' && !m.enraged && hpPct < 0.3) { m.enraged = true; m.auras.push({ key: 'enrage', src: m.id, until: Infinity, mods: { damageDealt: 1.5 }, group: null, radius: 0 }); w.fx.push({ type: 'text', id: m.id, text: 'ENRAGED', x: m.x, z: m.z }); }
    if (s.special === 'summon' && !m.summoned && hpPct < 0.6) { m.summoned = true; hooks.summon?.(m); }
    if (s.special === 'arc' && (m.cdx[s.id] || 0) <= w.t && d < s.range) { m.cdx[s.id] = w.t + s.cooldown; arcAttack(w, m, s.arc, s.range, s.damage, s.id); m.swing = 0.4; }
  }
  if (m.enrageAt && w.t > m.enrageAt && !m.hardEnraged) { m.hardEnraged = true; m.auras.push({ key: 'hard_enrage', src: m.id, until: Infinity, mods: { damageDealt: 5 }, group: null, radius: 0 }); w.fx.push({ type: 'text', id: m.id, text: 'ENRAGE TIMER: x5 DAMAGE', x: m.x, z: m.z }); }
  if (m.fleeT > 0) {
    m.fleeT -= dt;
    const s = C.moveSpeed(w, m) * dt; if (d > 0.01) { move(m, (m.x - tgt.x) / d * s, (m.z - tgt.z) / d * s); if (s > 0) m.face = Math.atan2(m.x - tgt.x, m.z - tgt.z); }      // it turns tail
    return;
  }
  // skills: heal the weakest ally, else the first ready skill on the target
  if ((m.thinkT = (m.thinkT || 0) - dt) <= 0) {
    m.thinkT = 0.4 + w.rng() * 0.4;
    for (const ab of m.abilities) {
      if (ab.scripted) continue;          // cast by its encounter script, not by the AI
      let tid = tgt.id;
      if (ab.target === 'ally') {
        const hurt = nearby(w, m.x, m.z, ab.range || 20).filter(o => o.alive && o.team === m.team && o.hp < o.maxHp * 0.7 && dist(o, m) < (ab.range || 20)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (!hurt) continue; tid = hurt.id;
      }
      if (ab.target === 'self' && ab.radius && !ab.buff && d > ab.radius) continue;
      if (C.useAbility(w, m, ab.id, tid).ok) { m.swing = 0.4; break; }
    }
  }
  const want = m.ranged ? 12 : Math.max(1.2, m.basic.range - 0.4);
  // chase round what is in the way (js/steer.js); a ranged one in range closes in until it can see its target.
  // No way through for STUCK_EVADE seconds: it gives up and goes home (an evade, as on a leash).
  const blind = m.ranged && d <= want && !sees(w, m, tgt);
  if ((d > want || blind) && steer(w, m, tgt.x, tgt.z, C.moveSpeed(w, m) * dt, move, blind ? 1 : want) > STUCK_EVADE && !m.dungeonBoss && !m.boss) evade(w, m);
}
// A fish with nobody to fight: long slow turns about its spot, never still for long and never sideways.
const ROAM = 7;
function roamFish(w, m, dt, move) {
  if (C.isImmobile(w, m)) return;
  const deep = w.swim.surfaces.fish;
  if (!m.roam && w.t >= (m.roamAt ??= w.t + w.rng() * 2)) {
    for (let k = 0; k < 6 && !m.roam; k++) {
      const a = w.rng() * 6.283, d = 2 + w.rng() * (ROAM - 2), x = m.home[0] + Math.sin(a) * d, z = m.home[1] + Math.cos(a) * d;
      if (Math.hypot(x - m.x, z - m.z) > 2.5 && deep.clearLine(m.x, m.z, x, z)) m.roam = { x, z, until: w.t + 12 };
    }
    if (!m.roam) m.roamAt = w.t + 1 + w.rng();
  }
  if (!m.roam) return;
  const { x, z, until } = m.roam, d = Math.hypot(x - m.x, z - m.z);
  if (d < 0.6 || w.t > until) { m.roam = null; m.roamAt = w.t + (w.rng() < 0.6 ? 0 : 0.6 + w.rng() * 2.5); return; }
  const want = Math.atan2(x - m.x, z - m.z), turn = Math.atan2(Math.sin(want - m.face), Math.cos(want - m.face)), k = 2.4 * dt;
  m.face += Math.max(-k, Math.min(k, turn));
  const s = Math.min(d, C.moveSpeed(w, m) * 0.35 * Math.max(0.15, Math.cos(turn)) * dt);      // it swims the way it looks, in a bend
  const x0 = m.x, z0 = m.z; move(m, Math.sin(m.face) * s, Math.cos(m.face) * s);
  if (Math.hypot(m.x - x0, m.z - z0) < s * 0.5) m.roam = null;
}
// Cows and sheep (world.js LIVESTOCK): graze about their spot, and leave everybody alone who leaves them alone. A hurt cow
// turns on whoever did it; a sheep bolts first, and butts only when it is caught up with. The rest of the herd scatters.
function stepStock(w, m, dt, move) {
  const K = m.def, by = m.provokedBy != null ? C.byId(w, m.provokedBy) : null; m.provokedBy = null;
  const away = (o, secs) => { m.bolt = { x: o.x, z: o.z, until: w.t + secs, turn: (w.rng() - 0.5) * 1.1 }; m.graze = false; m.swingAt = Math.max(m.swingAt || 0, w.t + secs); };      // no butting while it runs
  let tgt = m.autoTarget != null ? C.byId(w, m.autoTarget) : null;
  if (!tgt && by?.alive && by.team !== m.team) {
    tgt = by; if (K.nerve === 'run') away(by, 2.6);
    for (const o of m.camp != null ? campMembers(w, m.camp) : []) if (o !== m && o.alive && o.autoTarget == null && !o.bolt && dist(o, m) < 16) o.bolt = { x: by.x, z: by.z, until: w.t + 1.4 + w.rng() * 1.6, turn: (w.rng() - 0.5) * 1.4 }, o.graze = false, o.stroll = null;
  }
  if (tgt && (!tgt.alive || tgt.team === m.team || !C.canSee(m, tgt))) tgt = null;
  m.autoTarget = tgt ? tgt.id : null;
  const far = Math.hypot(m.x - m.home[0], m.z - m.home[1]);
  if (tgt && far > Threat.THREAT.leash) { evade(w, m); return; }
  if (C.isHardCC(w, m) || m.casting) return;
  if (m.bolt) {
    if (w.t >= m.bolt.until || far > 30) m.bolt = null;
    else {
      const a = Math.atan2(m.x - m.bolt.x, m.z - m.bolt.z) + m.bolt.turn, x0 = m.x, z0 = m.z, s = Math.min(K.run, C.moveSpeed(w, m) * K.run / (m.speed || 4)) * dt;
      m.face = a; move(m, Math.sin(a) * s, Math.cos(a) * s);
      if (Math.hypot(m.x - x0, m.z - z0) < s * 0.3) m.bolt.turn += (m.bolt.turn < 0 ? -1 : 1) * 3 * dt;      // against a fence: along it
      return;
    }
  }
  if (tgt) {
    const d = dist(tgt, m), want = Math.max(1.2, m.basic.range - 0.4);
    m.graze = false; m.face = Math.atan2(tgt.x - m.x, tgt.z - m.z);
    if (d > want && steer(w, m, tgt.x, tgt.z, C.moveSpeed(w, m) * dt, move, want) > STUCK_EVADE) evade(w, m);
    return;
  }
  if (w.t - m.lastCombatAt > 6) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.1 * dt);
  if (m.wet > 0) {      // it bolted into the water: out again, and home
    m.stroll = null; m.graze = false; m.face = Math.atan2(m.home[0] - m.x, m.home[1] - m.z);
    steer(w, m, m.home[0], m.home[1], Math.min(far, C.moveSpeed(w, m) * 0.7 * dt), move);
    return;
  }
  // nobody about: a mouthful here, a few steps, another there
  if (!m.stroll && w.t >= (m.strollAt ??= w.t + w.rng() * 9)) {
    const a = w.rng() * 6.28, d = 1 + w.rng() * 3; m.stroll = far > 7 ? [...m.home] : [m.home[0] + Math.sin(a) * d, m.home[1] + Math.cos(a) * d]; m.strollEnd = w.t + 14; m.graze = false;
  }
  if (!m.stroll) return;
  const [x, z] = m.stroll, d = Math.hypot(x - m.x, z - m.z);
  if (d < 0.25 || w.t > m.strollEnd) { m.stroll = null; m.strollAt = w.t + 5 + w.rng() * 11; m.graze = w.rng() < 0.75; navReset(m); return; }
  if (C.isImmobile(w, m)) return;
  const want = Math.atan2(x - m.x, z - m.z), turn = Math.atan2(Math.sin(want - m.face), Math.cos(want - m.face)), k = 2.2 * dt;
  m.face += Math.max(-k, Math.min(k, turn)); if (Math.abs(turn) > 0.7) return;      // an animal that size comes round first
  const s = Math.min(d, K.walk * C.moveSpeed(w, m) / (m.speed || 4) * dt), x0 = m.x, z0 = m.z; move(m, (x - m.x) / d * s, (z - m.z) / d * s);
  if (Math.hypot(m.x - x0, m.z - z0) < s * 0.3) m.strollEnd = Math.min(m.strollEnd, w.t + 0.5);
}
// Drop the fight and walk home at full health, untouchable (the leash, and a chase that cannot get through).
function evade(w, m) {
  m.evading = true; m.autoTarget = null; m.threat = null; m.tauntedUntil = 0; m.cc = {}; m.hitBy = null;      // whoever hit it last is out of the fight too
  m.auras.push({ key: 'evade', src: m.id, until: Infinity, mods: { ccImmune: true, damageTaken: 0 }, group: null, radius: 0 });
  w.fx.push({ type: 'text', id: m.id, text: 'EVADE', x: m.x, z: m.z });
  navReset(m);
}

// Monsters in a fight used to end up inside each other, all on the one spot nearest their target. This is a soft
// push that keeps their bodies apart and leaves the rules alone:
//   - only monsters that are fighting and free to walk are pushed: never a stunned, mezzed, rooted, feared, casting,
//     evading or scripted one (Grubb, the Repossessors on their chains), and never a boss (the adds go round it);
//   - one with a target is only slid sideways around that target, so its distance to the target (who is in range of
//     whom) stays what the AI chose; one standing right behind another steps out to a side instead of queueing;
//   - the push grows with the overlap and is capped below walking speed. No randomness.
// Call it once a step after the AI. move is the caller's collision-aware mover.
const bodyR = e => Math.min(1.6, Math.max(0.45, 0.55 * (e.def?.scale || 1)));
export function separateMonsters(w, dt, move, maxSpeed = 2.5) {
  const all = w.entities.filter(e => e.alive && e.kind === 'monster');
  for (const m of all) {
    if (m.puppet || m.autoTarget == null || m.ai === 'scripted' || m.boss || m.dungeonBoss || m.evading || m.casting || m.fleeT > 0 || C.isImmobile(w, m) || C.hasCC(w, m, 'fear')) continue;
    // the direction along the circle around its target (none: no target to keep a distance to, push freely)
    const t = C.byId(w, m.autoTarget);
    const rx = t && t.alive ? m.x - t.x : 0, rz = t && t.alive ? m.z - t.z : 0, rl = Math.hypot(rx, rz);
    const tx = rl > 1e-3 ? -rz / rl : 0, tz = rl > 1e-3 ? rx / rl : 0;
    let px = 0, pz = 0, any = false;
    const rm = bodyR(m);
    for (const o of nearby(w, m.x, m.z, rm + 1.6)) {     // the biggest body is 1.6
      if (o === m || !o.alive || o.kind !== 'monster') continue;
      const R = rm + bodyR(o);
      let dx = m.x - o.x, dz = m.z - o.z;
      if (Math.abs(dx) >= R || Math.abs(dz) >= R) continue;
      const d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d < 1e-3) { const a = Math.min(m.id, o.id) * 2.399963, s = m.id < o.id ? 1 : -1; dx = Math.cos(a) * s; dz = Math.sin(a) * s; }   // on the very same spot: apart along an angle picked by id
      else { dx /= d; dz /= d; }
      const k = (R - d) / R;
      any = true;
      if (rl > 1e-3) {
        let side = dx * tx + dz * tz;
        if (Math.abs(side) < 0.3) side = m.id < o.id ? 1 : -1;   // it stands right in front or behind: the two step out to opposite sides
        px += tx * side * k; pz += tz * side * k;
      } else { px += dx * k; pz += dz * k; }
    }
    const l = Math.hypot(px, pz);
    if (!any || l < 1e-4) continue;
    const sp = Math.min(maxSpeed, l * 6) * dt;
    move(m, px / l * sp, pz / l * sp);
  }
}

// The stream takes a third of a second to reach the end of its cone. Aim once,
// then test at impact so stepping sideways during the warning really dodges it.
export function fireBreath(w, src, range, damage, burnSec = 0) {
  const { x, z, face, team } = src, windup = 0.34;
  const halfAngle = src.grubb ? Math.PI / 5 : Math.PI / 3;
  w.fx.push({ type: 'arc', id: src.id, arc: 'front', range, x, z, face, fire: true, halfAngle, windup });
  w.timers.push({ at: w.t + windup, run(world) {
    if (!src.alive || src.team !== team || src.evading || src.state === 'evade' || world.byId(src.id) !== src) return;
    for (const o of world.entities) {
      if (!o.alive || o.team === team || (src.grubb && o.isMonster) || !C.canSee(src, o)) continue;
      const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
      if (d > range || dx * Math.sin(face) + dz * Math.cos(face) < d * Math.cos(halfAngle)) continue;
      C.dealDamage(world, src, o, damage, { school: src.grubb ? 'magic' : 'physical', direct: true, ability: 'fire_breath' });
    }
    if (burnSec) world.hazards.push({ x: x + Math.sin(face) * 4.5, z: z + Math.cos(face) * 4.5, r: 2.6,
      until: world.t + burnSec, dps: Math.round(damage * 0.4 / 1.4), src: src.id, label: 'burning path', tick: 0.5 });
  } });
}

// Front/behind cone attacks (Cleave, Tail Sweep, Fire Breath).
export function arcAttack(w, src, arc, range, damage, ability) {
  if (ability === 'fire_breath') { fireBreath(w, src, range, damage); return 0; }
  let n = 0;
  for (const o of w.entities) {
    if (!o.alive || o.team === src.team || !C.canSee(src, o)) continue;
    const d = dist(o, src); if (d > range) continue;
    let a = Math.atan2(o.x - src.x, o.z - src.z) - src.face; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    if (arc === 'front' ? a > Math.PI / 3 : a < Math.PI * 2 / 3) continue;
    C.dealDamage(w, src, o, damage, { school: 'physical', direct: true, ability }); n++;
  }
  w.fx.push({ type: 'arc', id: src.id, arc, range, x: src.x, z: src.z, face: src.face });
  return n;
}

// Is this monster on somebody of a's side who is no tank?
function offTank(w, a, m) {
  const on = m.autoTarget != null ? C.byId(w, m.autoTarget) : null;
  return !!on && on !== a && on.team === a.team && !(m.tauntedUntil > w.t) && !Threat.THREAT.class[on.classId];
}

// Party members and the duel bot: pick a target, move into range, heal / defend / attack with class skills.
// form: the formation it walks in (js/formation.js), for the members of your group.
// skip(ab, target): a skill to leave alone right now (js/orders.js: it is kept for a mark, or would wake what must sleep).
export function stepCompanion(w, a, dt, move, { leader, target, follow = 3, hurry = 1, form = null, skip = null } = {}) {
  if (a.alive && fleeStep(w, a, dt, move)) { a.autoTarget = null; return; }
  if (!a.alive || C.isHardCC(w, a) || a.casting) return;
  const tgt = target && target.alive && target.team !== a.team ? target : null;
  a.autoTarget = tgt ? tgt.id : null;
  if ((a.thinkT = (a.thinkT || 0) - dt) <= 0) {
    a.thinkT = 0.3 + w.rng() * 0.3;
    const allies = nearby(w, a.x, a.z, 30).filter(o => o.alive && o.team === a.team && !o.isPet && dist(o, a) < 30);
    const hurt = allies.sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
    for (const base of a.abilities) {
      const ab = C.findAbility(a, base.id);         // the version it has right now, hidden or in the open
      if (ab.stealth || ab.leapBack || ab.resurrect || ab.target === 'deadAlly' || ab.requires === 'outOfCombat' || skip?.(ab, tgt)) continue;
      let tid = null;
      if (ab.rope) { if (!tgt || dist(tgt, a) > 12) continue; }                    // Guest List: with something coming at us
      else if (ab.resetCooldown) {                                                    // Override: whoever waits longest on a skill
        const who = allies.map(o => [o, Math.max(0, ...o.abilities.filter(x => !x.resetCooldown).map(x => C.cooldownLeft(w, o, x.id)))]).sort((x, y) => y[1] - x[1])[0];
        if (!tgt || !who || who[1] < 15) continue; tid = who[0].id;
      }
      else if (ab.cleanse && ab.target === 'ally') {                                  // a cleanse: on whoever is rotting or held
        const sick = allies.filter(o => C.isHardCC(w, o) || o.auras.some(x => x.cleanseMe && (x.stacks || 1) >= 2)).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
        if (!sick) continue; tid = sick.id;
      }
      else if (ab.type === 'heal' && ab.buff) { const o = allies.find(o => o.hp < o.maxHp * 0.9 && !o.auras.some(x => x.key === ab.buff.key && x.src === a.id) && dist(o, a) <= ab.range); if (!o) continue; tid = o.id; }      // over time: whoever is hurt and has none yet
      else if (ab.target === 'ally') { if (ab.heal && hurt && hurt.hp < hurt.maxHp * 0.7) tid = hurt.id; else if (ab.buff && !ab.heal && w.rng() < 0.3) tid = ab.allyOnly ? (leader && leader !== a ? leader.id : null) : a.id; else continue; if (tid == null) continue; }
      else if (ab.target === 'self') { if (ab.heal && a.hp > a.maxHp * 0.6) continue; if (ab.buff?.mods?.damageTaken && a.hp > a.maxHp * 0.5) continue; if (ab.radius && ab.damage == null && !ab.buff && !ab.cc) continue; if (!tgt && !ab.summon) continue; }
      else if (ab.taunt && tgt?.isMonster) {                                          // a taunt: only for what is on somebody who should not have it
        const loose = nearby(w, a.x, a.z, ab.range).find(o => o.isMonster && o.alive && !o.evading && o.team !== a.team && dist(o, a) <= ab.range && offTank(w, a, o) && !skip?.(ab, o));
        if (!loose) continue; tid = loose.id;
      }
      else if (ab.target === 'enemy' || ab.target === 'pet') { if (!tgt) continue; tid = tgt.id; }
      if (C.useAbility(w, a, ab.id, tid).ok) { a.swing = 0.35; break; }
    }
  }
  const goal = tgt || leader;
  if (!goal || goal === a) return;
  if (form && !tgt) { form.walk(a, dt, move); return; }
  const d = dist(goal, a);
  const want = tgt ? Math.max(1.4, Math.min(a.basic?.range || 2.8, 14) - 0.5) : follow;
  if (tgt) a.face = Math.atan2(tgt.x - a.x, tgt.z - a.z);
  if (d > want) { a.face = Math.atan2(goal.x - a.x, goal.z - a.z); steer(w, a, goal.x, goal.z, Math.min(d - want, C.moveSpeed(w, a) * (tgt ? 1 : hurry) * dt), move, want); }   // round obstacles (js/steer.js)
  if (form) form.spread(a, dt, move, tgt);
}

const PROC_TEXT = { markdown: 'MARKDOWN', welcome_back: 'WELCOME BACK', expired: 'EXPIRED', lift: 'LIFTED', override: 'OVERRIDE', guest_list: 'NOT ON THE LIST', pet_return: 'ROUND UP', returns: 'RETURNS', tagged_twice: 'PRICE CHECK' };

// The game's mover with the Velvet Rope in the way: a monster stops at it (combat.js barrierStep).
export function ropeBlocks(w, e, dx, dz) { return w.barriers.length > 0 && C.barrierStep(w, e, e.x + dx, e.z + dz).blocked; }

// ------------------------------------------------------------------ the step

// A pet fresh out of combat.js gets what the renderer needs.
export function dressPets(w) {
  for (const e of w.entities) if (e.isPet && !e.kind) {
    const turret = /turret/i.test(e.name);
    decorate(e, { kind: 'pet', model: turret ? 'loot_crate' : 'fix_cart', owner: e.ownerId, scale: turret ? 0.6 : 1 });
  }
}

// Advance the fight: AI first (done by the caller), then combat.js, then events -> w.fx for the renderer.
// Movement is the caller's (collision-aware); combat.js only moves dashes, leaps, pulls and pets.
// The caller empties w.fx at the start of its frame (AI may add events before this runs).
export function recoveryDelay(w,e) { return Math.max(0, COMBAT.healDelay - (w.t - e.lastCombatAt)); }
export function stepWorld(w, dt) {
  for (const e of w.entities) { if (e.swing > 0) e.swing = Math.max(0, e.swing - dt); }
  // out-of-combat regeneration for players and companions (combat.js has none)
  for (const e of w.entities) if (e.alive && !e.puppet && !e.isMonster && !e.isPet && w.t - e.lastCombatAt > COMBAT.healDelay && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * COMBAT.healRate * dt);
  const held = w.entities.filter(e => e.move).map(e => [e, e.x, e.y]);
  C.step(w, dt);
  for (const [e, x, y] of held) { e.x = x; e.y = y; }          // the caller already moved these with collision
  // hazards on the ground (Fire Breath's burning path ...)
  for (const h of w.hazards) {
    h.tick = (h.tick || 0) - dt;
    if (h.tick > 0 || h.puppet) continue;
    h.tick = 1;
    const src = C.byId(w, h.src);
    for (const o of w.entities) if (o.alive && src && o.team !== src.team && Math.hypot(o.x - h.x, o.y - h.z) <= h.r) C.dealDamage(w, src, o, h.dps, { school: 'magic', direct: false, ability: h.label || 'burn' });
  }
  w.hazards = w.hazards.filter(h => h.until > w.t);
  dressPets(w);
  for (const ev of w.events) {
    const t = ev.tgt != null ? C.byId(w, ev.tgt) : null, s = ev.src != null ? C.byId(w, ev.src) : null;
    const at = t || s;
    const p = at ? { x: at.x, z: at.y } : {};
    switch (ev.type) {
      case 'hit':
        // Delayed attacks already played at launch. Their arrival must not turn
        // the caster back toward the target or restart the attack clip.
        if (s && t && ev.direct !== false && ev.ability !== 'fire_breath' && !STATUS_SPEED[ev.ability]) {
          s.face = Math.atan2(t.x - s.x, t.y - s.y); s.swing = Math.max(s.swing, 0.3);
        }
        w.fx.push({ type: 'dmg', id: ev.tgt, src: ev.src, amount: ev.amount, crit: ev.crit, ability: ev.ability, direct: ev.direct, pre: ev.pre, ...p }); break;
      case 'heal': if (ev.amount >= 1) w.fx.push({ type: 'heal', id: ev.tgt, src: ev.src, amount: ev.amount, pre: ev.pre, ...p }); break;
      case 'regen': w.fx.push({ type: 'regen', id: ev.tgt, src: ev.src, amount: ev.amount, ...p }); break;      // for js/meter.js only
      case 'cc': w.fx.push({ type: 'cc', id: ev.tgt, src: ev.src, kind: ev.kind, dur: ev.dur, dr: ev.dr, ...p }); break;
      case 'immune': w.fx.push({ type: 'text', id: ev.tgt, text: ev.why === 'dr' ? 'IMMUNE (DR)' : 'IMMUNE', ...p }); break;
      case 'dodge': w.fx.push({ type: 'text', id: ev.tgt, text: 'DODGE', ...p }); break;
      case 'guard': w.fx.push({ type: 'text', id: ev.tgt, text: 'GUARDED', ...p }); break;
      case 'castStart': w.fx.push({ type: 'cast', id: ev.src, ability: ev.ability, ...p }); break;
      case 'castCancel': if (ev.why === 'interrupt' || ev.why === 'stun' || ev.why === 'mez' || ev.why === 'silence') w.fx.push({ type: 'text', id: ev.src, text: 'INTERRUPTED', ...p }); break;
      case 'use': if (s) s.swing = Math.max(s.swing, 0.35); w.fx.push({ type: 'use', id: ev.src, tgt: ev.tgt, ability: ev.ability, ...(ev.look ? { look: ev.look } : {}), flight: ev.flight, ...p }); break;
      // view-only events for js/vfx.js (no text of their own)
      case 'summon': w.fx.push({ type: 'summon', id: ev.pet, src: ev.src, ...p }); break;
      case 'petSkill': w.fx.push({ type: 'text', id: ev.src, text: ev.name.toUpperCase(), ...p }); break;
      case 'resurrect': w.fx.push({ type: 'resurrect', id: ev.tgt, src: ev.src, ...p }); break;
      case 'ccEnd': w.fx.push({ type: 'ccEnd', id: ev.tgt, kind: ev.kind, why: ev.why, ...p }); break;
      // legendary powers: one event each time one fires (vfx and the log), with a word over the head for the loud ones
      case 'proc': {
        w.fx.push({ type: 'proc', id: ev.tgt ?? ev.src, src: ev.src, power: ev.power, ability: ev.ability, aura: ev.aura, ...p });
        const word = PROC_TEXT[ev.power]; if (word) w.fx.push({ type: 'text', id: ev.tgt ?? ev.src, text: word, ...p });
        break;
      }
      case 'barrier': w.fx.push({ type: 'rope', id: ev.id, src: ev.src, x1: ev.x1, z1: ev.y1, x2: ev.x2, z2: ev.y2, dur: ev.dur }); break;
      case 'death': {
        let killer = ev.by;
        const k = killer != null ? C.byId(w, killer) : null;
        if (k?.isPet) killer = k.ownerId;
        w.fx.push({ type: 'death', id: ev.tgt, killer, ...p }); break;
      }
      default: break;
    }
  }
  w.events.length = 0;
}
