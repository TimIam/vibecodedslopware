// The developer's own menu for the siege endgame (docs/SIEGE.md): any class at level 25 in the best gear, flying, a way to every
// place, the keeps as you want them. For the local world only. allowed() is asked before the menu opens, by every button, on
// every step and every frame: online, or with a character that belongs to a server, nothing here does anything, and what was on
// goes off by itself.
//
// Opening it saves the character one last time as it is. From then on this page saves nothing (G.save, G.saveLocal, loot on its
// way to be claimed, and the browser's storage for them) until it is reloaded, so whatever you do here is gone afterwards.
//
//   attachAdmin({ G, W, Net, RIG, env, setLevel, snap, TOWN, heroObj, landAt }) -> { tick(dt), active, used, flying, run(act, value), toggle(), allowed() }
//     tick(dt) once a frame, after the picture. run(): what the buttons do, by name (ACTS), for the tests.
//   topGear(cls, r) -> { slot: item }     the best of many legal level 25 legendaries for every slot of the class
//
// Flying: the rules only know (x, z). The height is a number here (fly.y, metres over the plain); the model gets it through
// G.perch.lift, the way he is drawn standing on a rock, and the camera through RIG.follow.
import * as I from '../items.js';
import * as C from '../combat.js';
import * as F from '../fight.js';
import * as Z from '../zone.js';
import * as Cart from '../cart.js';
import { CLASSES } from '../classes.js';
import { rng } from '../rng.js';
import { createTools, zoneList } from '../ui-debug.js';
import { SIEGE_LEVEL, SIEGE_ZONES, SIEGE_ZONE_IDS, DEPTHS, KEEPS, KEEP_IDS, DOORS, PORTAL, WINGS, CURRENCY, RULES, isSiege } from './data.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const KEPT = /^aotd[._](save|offline|property|shorn)/;      // what the game keeps of a character and his world in this browser
const TOP = 600, ROLLS = 40;
const LEVEL = { classic: 0, third: 0.3, first: 0.02 };      // the pitch each camera starts with (js/camrig.js LENS): flying, it counts as straight ahead

// ---------- gear
const score = (cls, it) => {
  const c = I.CLASS_GEAR[cls]; let s = (it.armor || 0) * 0.05 + (it.dps || 0) * (it.weaponType && I.WEAPON_TYPES[it.weaponType].kind !== 'caster' ? 1.5 : 0.3);
  for (const [k, v] of Object.entries(it.stats)) s += v * (c.uses[k] || 0) * (c.scale?.[k] ?? 1);
  return s;
};
export function topGear(cls, r = rng(7)) {
  const cg = I.CLASS_GEAR[cls], out = {};
  for (const slot of I.slotsForClass(cls)) {
    let bases = I.ARMOR_SLOTS.includes(slot) ? [`${cg.armor}_${slot}`] : cg[slot] || [slot.replace(/_\d$/, '')];
    if (slot === 'main_hand' && cg.off_hand.length) bases = bases.filter(b => I.WEAPON_TYPES[b].hands === 1);      // both hands get something
    if (cg[slot] && bases.length > 1) bases = bases.slice(0, 1);      // the weapon the class is about comes first in CLASS_GEAR
    let best = null, most = -1;
    for (const base of bases) for (let i = 0; i < ROLLS; i++) {
      const it = I.makeItem(r, { base, level: I.MAX_LEVEL, rarity: 'legendary', profile: cls });
      if (I.statViolation(it) || !I.canEquip(cls, it, slot)) continue;
      const s = score(cls, it); if (s > most) { most = s; best = it; }
    }
    if (best) out[slot] = best;
  }
  return out;
}
export function potion(id, qty = 10) {      // as js/items.js craft() makes it, at quality 100
  const c = I.CONSUMABLES[id], q = 100;
  return { uid: 'adm' + id + Math.random().toString(36).slice(2, 8), type: 'consumable', id, name: c.name, level: I.MAX_LEVEL, effect: c.effect, stat: c.stat || null, potency: Math.round((c.base + c.per * I.MAX_LEVEL) * I.QUALITY[q].mult), quality: q, crafted: true, crafter: 'Admin', qty, rarity: 'common', tradable: true, bound: false, fair: 2 };
}

export function attachAdmin({ G, W, Net, RIG, env, setLevel = () => {}, snap = () => {}, TOWN, heroObj = () => null, landAt = () => 0 }) {
  const T = createTools({ G, Net, TOWN, snap });
  let used = false, box = null, speed = 60, walk = 1, asleep = false, held = null, mons = null, hereKey = '';
  const fly = { on: false, y: 0, v: [0, 0, 0], world: null, tilt: 0 }, keys = new Set();
  const allowed = () => !Net.isOnline() && Net.netMode?.() !== 'online' && !G.server?.online && !!G.char && !!G.hero && G.mode !== 'title' && !G.char.serverCharacterId && !G.pvp?.active;
  const active = () => used && allowed();

  // ---------- nothing is saved once this was used
  function suspend() {
    if (used) return; used = true;
    try { G.saveLocal(); } catch { }
    G.save = async () => {}; G.saveLocal = () => {};
    // main.js holds the first G.saveLocal for when the page closes, and net.js saves its own local world: so the storage itself says no
    const S = globalThis.Storage?.prototype, on = S || globalThis.localStorage;
    if (on?.setItem) { const set = on.setItem; on.setItem = function (k, v) { if (KEPT.test(String(k))) return; return set.call(this, k, v); }; }
    drop();
  }
  const drop = () => { if (!Net.isOnline()) G.netPending = { items: [], gold: 0, xp: 0, t: 0 }; };
  function off() {      // the game went online, or the character is gone
    land(false); walk = 1; if (asleep) sleep(false); T.setGod(false); held = null; keys.clear(); if (box) box.hidden = true;
  }

  // ---------- flying
  const ground = () => (G.hero ? landAt(G.hero.x, G.hero.z) || 0 : 0);
  const edge = () => (G.mode === 'field' ? (G.zone?.half || Z.HALF) - 2 : 1e4);
  function takeOff() {
    if (fly.on || !G.hero?.alive) return;
    if (G.riding?.()) G.mountUp?.();
    G.hop?.stop(); G.perch?.clear(); G.leap?.clear();
    fly.on = true; fly.world = G.world; fly.y = ground() + 3; fly.v = [0, 0, 0]; keys.clear();
  }
  function spot(x, z) {      // somewhere to stand, as near as there is
    const can = G.world?.canStand; if (!can || can(x, z)) return [x, z];
    for (let r = 0.5; r <= 160; r += r < 12 ? 0.5 : 2) for (let k = 0, n = Math.max(12, Math.min(64, r * 3 | 0)); k < n; k++) { const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (can(px, pz)) return [px, pz]; }
    return null;
  }
  function land(find = true) {
    if (!fly.on) return true;
    const h = G.hero, to = find && h ? spot(h.x, h.z) : null;
    if (find && h && !to) { say('Nowhere to stand here. Fly on a little.'); return false; }
    fly.on = false; fly.tilt = 0; keys.clear();
    if (h) { if (h.calm && fly.calm) h.calm = false; fly.calm = false; }
    sight(heroObj(), 0); const c = heroObj()?.userData.char; if (c) { c.inst.rotation.x = 0; if (c.blob) c.blob.visible = true; }
    if (to) { [h.x, h.z] = to; snap(); }
    return true;
  }
  function wing(dt) {      // once a frame, so it is as smooth as the picture
    const h = G.hero; if (!h.alive || h.ghost) { land(false); return; }
    if (fly.world !== G.world) { fly.world = G.world; fly.y = ground() + 8; fly.v = [0, 0, 0]; }
    const k = c => (keys.has(c) ? 1 : 0), ahead = k('KeyW') - k('KeyS'), side = k('KeyD') - k('KeyA'), up = k('Space') - Math.max(k('ShiftLeft'), k('ShiftRight'), k('KeyC'));
    // along the camera: up and down too, but the way it usually looks down on him counts as level
    const tip = RIG.lens === 'classic' ? 0 : -(RIG.pitch - (LEVEL[RIG.lens] || 0)), [fx, fz] = RIG.heading;
    let x = fx * ahead * Math.cos(tip) - fz * side, z = fz * ahead * Math.cos(tip) + fx * side, y = Math.sin(tip) * ahead + up; const l = Math.hypot(x, y, z);
    if (l > 1) { x /= l; y /= l; z /= l; }
    const e = 1 - Math.exp(-dt * 7); [x, y, z].forEach((w, i) => { fly.v[i] += (w * speed - fly.v[i]) * e; if (Math.abs(fly.v[i]) < 0.01) fly.v[i] = 0; });
    const x0 = h.x, z0 = h.z, m = edge(); h.x = clamp(h.x + fly.v[0] * dt, -m, m); h.z = clamp(h.z + fly.v[2] * dt, -m, m);
    const low = ground() + 0.3; fly.y = clamp(fly.y + fly.v[1] * dt, low, low + TOP);
    if (ahead || side) h.face = Math.atan2(fly.v[0], fly.v[2]);
    if (h.x !== x0 || h.z !== z0) RIG.shift?.(x0, z0, h.x, h.z);      // the camera is with him at any speed
    fly.tilt += ((ahead || side ? 1.25 * clamp(Math.hypot(...fly.v) / speed, 0, 1) : 0.12) - fly.tilt) * (1 - Math.exp(-dt * 6));
    if (!h.calm && fly.y - low > 6) { h.calm = true; fly.calm = true; } else if (fly.calm && fly.y - low < 5) { h.calm = false; fly.calm = false; }      // high up nobody notices him
  }
  // js/cull.js looks for him where he is drawn, not on the ground below
  function sight(o, up) {
    const w = o?.userData.cull; if (!w) return; if (fly.seen?.w !== w) { w.c = w.c.clone(); fly.seen = { w, y: w.c.y - (o.userData.airUp || 0) }; }
    w.c.y = fly.seen.y + up / (o.scale.y || 1); if (!up) { fly.seen = null; o.userData.airUp = 0; }
  }
  if (G.perch) {
    const lift = G.perch.lift.bind(G.perch);
    G.perch.lift = hop => {      // main.js asks this just before it draws him
      if (!fly.on || !G.hero) return lift(hop);
      const o = heroObj(), c = o?.userData.char;
      if (o) { o.position.x = G.hero.x; o.position.z = G.hero.z; o.userData.body = null; }      // where he is, and no falling down the cliffs below him
      sight(o, Math.max(0, fly.y - ground()));
      if (c) { c.last = null; c.inst.rotation.x = fly.tilt; if (c.blob) c.blob.visible = false; }      // his feet do not run
      return Math.max(0, fly.y - ground());
    };
  }
  if (RIG?.follow) {
    const follow = RIG.follow;
    RIG.follow = (dt, s) => (!fly.on || s.flat || s.shop ? follow(dt, s) : follow(dt, RIG.lens === 'classic' ? { ...s, land: fly.y, fall: 1e3, y: 0 } : { ...s, land: 0, fall: 0, floor: 0, y: fly.y }));
  }
  if (G.mountSpeed) { const pace = G.mountSpeed; G.mountSpeed = v => pace(v) * (walk !== 1 && active() ? walk : 1); }

  // ---------- monsters that mind nobody
  function drowse() { for (const e of G.world?.ents || []) if (e.kind === 'monster' && e.wakeR === undefined) { e.wakeR = e.aggroR; e.aggroR = 1e-6; } }
  function sleep(on) {
    asleep = on;
    if (on) { drowse(); for (const e of G.world?.ents || []) if (e.kind === 'monster') { e.autoTarget = null; e.casting = null; } }
    else for (const e of G.world?.ents || []) if (e.wakeR !== undefined) { e.aggroR = e.wakeR; delete e.wakeR; }
  }

  const step = G.step;
  G.step = dt => {
    if (!used) return step(dt);
    if (!allowed()) { if (fly.on || asleep || walk !== 1 || T.god() || box && !box.hidden) off(); return step(dt); }
    drop(); if (asleep) drowse();
    if (!fly.on) { step(dt); drop(); return; }
    const w = G.world, h = G.hero, x = h.x, z = h.z;
    G.input.dx = G.input.dz = 0; G.moveTo = null; G.pending = null; G.perch?.clear();
    step(dt); drop();
    if (G.world === w && G.hero === h) { h.x = x; h.z = z; h.moving = false; h.move = null; h.wet = 0; h.swimming = false; }      // no wall and no water has him
  };

  // ---------- what the buttons do
  const hero = () => G.hero, say = t => { const n = box?.querySelector('.adm-say'); if (n) n.textContent = t; last = t; }; let last = '';
  function again() {      // the place you are in once more, for a hero of another class
    const h = hero(), at = [h.x, h.z];
    if (G.mode === 'field') { G.enter('field', { zone: G.zoneId, at }); stand(...at); }
    else if (G.mode === 'dungeon') G.enter('dungeon', { dungeon: G.inst.id, overtime: G.inst.overtime });
    else if (G.mode === 'town') G.enter('town', { at });
    else G.enter('town', {});
  }
  function become(cls) {
    if (!CLASSES[cls]) return say('No such class.');
    const ch = G.char, w = G.world, pet = C.petOf(w, G.hero); if (pet) { const i = w.ents.indexOf(pet); if (i >= 0) w.ents.splice(i, 1); }
    G.petPack = null; ch.cls = cls; ch.level = SIEGE_LEVEL; ch.xp = 0; ch.wear = 0; ch.equip = topGear(cls, rng((Math.random() * 1e9) | 0));
    ch.cart = Cart.hasCart(cls) ? ch.cart || Cart.newCart() : null;
    if (G.party?.[0]) Object.assign(G.party[0], { cls, level: SIEGE_LEVEL });
    again(); G.petPack = null; setLevel(SIEGE_LEVEL); full(); potions(false); snap();
    say(`${CLASSES[cls].name}, level ${SIEGE_LEVEL}, in legendary gear.`);
  }
  const full = () => { const h = hero(); h.hp = h.maxHp; h.res.cur = h.res.type === 'rage' ? h.res.cur : h.res.max; h.cooldowns = {}; };
  const give = its => { let n = 0; for (const it of its) if (G.give(it)) n++; return n; };
  function potions(tell = true) {
    const main = I.CLASS_GEAR[G.char.cls].primary[0], ids = Object.keys(I.CONSUMABLES).filter(id => { const c = I.CONSUMABLES[id]; return c.effect === 'heal' || c.effect === 'damage' || c.effect === 'buff' && (c.stat === main || c.stat === 'sta'); });
    for (let i = 0; i < G.char.bag.slots.length; i++) if (G.char.bag.slots[i]?.crafter === 'Admin') G.char.bag.slots[i] = null;
    const n = give(ids.map(id => potion(id))); if (tell) say(`${n} kinds of bottles in your bag.`);
  }
  const foes = () => G.world.ents.filter(e => e.alive && e.kind === 'monster' && e.team !== hero().team && !e.def?.livestock);
  function kill(e) {      // a door is no body: the siege's own book has its health
    if (e.siegeDoor) return !!(G.siege?.here && (G.siege.debug?.setDoor(G.siege.here.id, e.siegeDoor, 0), true));
    const k = e.siegeLord && !G.siege?.closed && G.siege?.state?.keeps?.[e.siegeLord];
    if (k && G.siege.debug) { for (const d of DOORS) G.siege.debug.setDoor(e.siegeLord, d, 0); const s = G.siege.state.keeps[e.siegeLord]; s.lockUntil = 0; s.lord.hp = 1; const t = G.siege.foes?.().lord; if (t) { t.lost = 1; t.hit = true; } return true; }      // the last blow goes the usual way, within a second
    if (e.hpFloor) e.hpFloor = 0; C.slay(G.world, e, hero()); return true;
  }
  const stand = (x, z) => { const h = hero(); [h.x, h.z] = spot(x, z) || [x, z]; G.moveTo = G.pending = G.target = null; };
  function go(zone, x, z, name) {
    const at = x == null ? undefined : [x, z];
    if (zone === 'town') { T.goZone('town', say); if (at) T.jump(x, z, say); }
    else if (G.mode === 'field' && G.zoneId === zone) { if (at) stand(x, z); snap(); }
    else { if (!W.ZONE[zone]) return say(`${name || zone} is not in this build yet.`); G.enter('field', { zone, at }); if (at) stand(x, z); snap(); }      // (a shut keep shows whoever arrives in it the door: js/siege/siege.js)
    say(`${name || W.ZONE[zone]?.name || zone}.`);
  }
  function keepSpot(id, what) {
    const z = W.ZONE[id] && Z.buildZone(id), k = z?.siege?.keep; if (!k) return say('That keep is not in this build yet.');
    const g = k.doors.gate, l = Math.hypot(g.x - k.x, g.z - k.z) || 1, ox = (g.x - k.x) / l, oz = (g.z - k.z) / l, out = Math.max(l + 9, (k.moat?.r1 || 0) + 5);      // (at the far end of the bridge)
    const [x, y] = what === 'gate' ? [k.x + ox * out, k.z + oz * out] : what === 'yard' ? [g.x - ox * 9, g.z - oz * 9] : [k.lord.x + ox * 3, k.lord.z + oz * 3];
    go(id, x, y, `${KEEPS[id].name}: ${what}`);
  }
  // every place of a siege zone or the Understock beyond the keep: [{ name, x, z, wing? }]
  function spots(id) {
    if (!W.ZONE[id]) return []; const z = Z.buildZone(id), s = z.siege || {}, out = [], name = d => W.MONSTER[d]?.name || d?.name || d;
    const add = (n, p, wing) => { const x = p?.x ?? p?.[0], q = p?.z ?? p?.[1]; if (Number.isFinite(x) && Number.isFinite(q)) out.push({ name: n, x, z: q, wing }); };
    add('Arrival', z.arrive); add('Portal', s.portal); if (s.raid) add('Warband camp', s.raid.spawn);
    for (const b of s.bosses || []) add(`Boss: ${name(b.def)}`, b);
    for (const r of s.rooms || []) add(r.name || r.id, r, r.wing);
    for (const c of z.camps || []) if (c.boss) add(`Boss: ${name(c.members[0].def)}`, c, c.wing);
    return out;
  }
  function worldBoss(id) { const zone = W.WORLD_BOSS_ZONES[id], b = (Z.buildZone(zone).worldBosses || []).find(o => o.id === id), t = id === 'boss_grubb' ? Z.buildZone(zone).twoRocks?.center : null; go(zone, b?.x ?? t?.[0], b?.z ?? t?.[1], W.WORLD_BOSS_MONSTERS[id]?.name || W.MONSTER[id]?.name || 'Grubb'); }
  function dungeon(id, boss) {
    G.enter('dungeon', { dungeon: id }); const b = boss ? G.world.ents.filter(e => e.dungeonBoss && e.alive).at(-1) : null;
    if (b) T.jump(b.x, b.z); else snap(); say(W.DUNGEON[id].name + (boss && !b ? ': no boss to be found.' : '.'));
  }
  const sd = () => G.siege?.debug || (say('The siege is not in this build yet.'), null);
  const siegeMobs = () => Object.values(mons?.SIEGE_MONSTERS || {}).concat(mons ? [] : Object.values(W.MONSTER).filter(m => /^siege_/.test(m.id)));
  function spawn(id) {
    const def = siegeMobs().find(m => m.id === id) || W.MONSTER[id]; if (!def) return say('No such monster in this build yet.');
    const h = hero(), [fx, fz] = RIG.heading, [x, z] = spot(h.x + fx * 8, h.z + fz * 8) || [h.x, h.z];
    const e = F.makeMonster(G.world, def, { x, z, level: def.levels?.[0] || SIEGE_LEVEL, rank: def.rank, hp: def.hp, champion: def.rank === 'champion' }); if (asleep) drowse();
    say(`${def.name}, ${Math.round(e.maxHp)} health.`); return e;
  }

  const ACTS = {
    class: become, full, potions: () => potions(), god: v => say(T.setGod(!!v) ? 'You cannot be hurt.' : 'Mortal again.'),
    gear: () => { G.char.equip = topGear(G.char.cls, rng((Math.random() * 1e9) | 0)); G.char.wear = 0; setLevel(SIEGE_LEVEL); full(); say('The best there is, in every slot.'); },
    fly: v => { if (v) takeOff(); else land(); if (fly.on) say('Flying. Untick to come down.'); }, speed: v => { speed = clamp(+v || 60, 10, 400); }, walk: v => { walk = clamp(+v || 1, 1, 12); },
    sleep: v => { sleep(!!v); say(asleep ? 'Monsters mind nobody until they are hit.' : 'They are awake.'); },
    zone: id => go(id), keep: (id, what) => keepSpot(id, what), spot: (id, i) => { const p = spots(id)[i]; if (p) go(id, p.x, p.z, p.name); }, here: i => { const p = T.places()[i]; if (p) { T.jump(p.x, p.z, say); say(`${p.name}.`); } },
    portal: () => { const p = Z.buildZone(PORTAL.zone).siegePortal; go(PORTAL.zone, p && p.x + Math.sin(p.rot || 0) * 9, p && p.z + Math.cos(p.rot || 0) * 9, PORTAL.name); },
    wboss: worldBoss, dungeon: id => dungeon(id, false), dboss: id => dungeon(id, true),
    owner: (id, who) => { if (sd()) { G.siege.debug.setOwner(id, who); say(`${KEEPS[id].name}: ${who}.`); } },
    door: (id, door, whole) => { if (sd()) { G.siege.debug.setDoor(id, door, whole === true || whole === 'true' ? RULES.doorHp[door] : 0); say(`${KEEPS[id].name}, ${door}: ${whole === true || whole === 'true' ? 'whole' : 'down'}.`); } },
    raid: id => { if (!G.siege?.startRaid) return void sd(); const r = G.siege.startRaid(id); say(r?.ok === false ? `No raid: ${r.reason}.` : `A warband marches on ${KEEPS[id].name}.`); },
    all: who => { if (sd()) { for (const id of KEEP_IDS) G.siege.debug.setOwner(id, who); say(who === 'monsters' ? 'All four are the monsters\'.' : 'All four are yours: the Understock is open.'); } },
    open: () => { if (sd()) { G.siege.debug.openAll?.(); say('The Understock is open.'); } },
    kill: () => { const t = G.target; if (!t?.alive || t.team === hero().team) return say('Target a monster first.'); if (kill(t)) say(`${t.name || 'It'} is dead.`); },
    killAll: () => { const h = hero(), l = foes().filter(e => !e.siegeDoor && Math.hypot(e.x - h.x, e.z - h.z) < 60); l.forEach(kill); say(`${l.length} killed.`); },
    spawn, gold: () => { G.char.gold += 10000; say(`${G.char.gold} gold.`); },
    lanyards: () => {
      if (!I.MATERIALS[CURRENCY.id]) { if ('lanyards' in G.char) { G.char.lanyards += 100; return say('100 lanyards.'); } return say('Lanyards are not in this build yet.'); }
      let n = 0; for (let i = 0; i < 10; i++) if (G.give(I.makeMat(CURRENCY.id, 10))) n += 10; say(`${n} ${CURRENCY.plural}.${n < 100 ? ' Your bag is full.' : ''}`);
    },
    mats: () => { const l = Object.values(I.MATERIALS).filter(m => m.tier === 5 && ['ore', 'gem', 'hide', 'cloth', 'wood', 'herb'].includes(m.use)), n = give(l.map(m => I.makeMat(m.id, 10))); say(`${n} stacks of materials.${n < l.length ? ' Your bag is full.' : ''}`); },
    clear: () => { const b = G.char.bag; for (let i = 0; i < b.slots.length; i++) if (!b.protected.includes(i)) b.slots[i] = null; say('Bag emptied.'); },
    clock: v => { held = v === null || v === '' ? null : +v; env.setClock(held); },
  };
  /** One of ACTS. Refused, and everything switched off, where the menu may not be. */
  function run(act, ...a) {
    if (!allowed()) { if (used) off(); return false; }
    if (!ACTS[act]) return false;
    suspend();
    const inMode = G.mode + G.zoneId; const out = ACTS[act](...a);
    if (box && !box.hidden && (act === 'class' || G.mode + G.zoneId !== inMode)) sync();
    return out === undefined ? true : out;
  }

  // ---------- the menu
  const opt = (v, n, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(n)}</option>`, btn = (act, n, ...a) => `<button data-a='${esc(JSON.stringify([act, ...a]))}'>${esc(n)}</button>`;
  const sel = (id, list, on) => `<select data-s="${id}">${list.map(([v, n]) => opt(v, n, v === on)).join('')}</select>`, pick = (act, n, id) => `<button data-p='${esc(JSON.stringify([act, id]))}'>${esc(n)}</button>`;
  const CSS = `#adm{position:fixed;right:10px;top:56px;width:336px;max-height:calc(100vh - 150px);z-index:60;display:flex;flex-direction:column;background:#15171cf2;color:#e6e3da;border:1px solid #5d6470;border-radius:8px;box-shadow:0 8px 30px #000a;font:12px/1.35 system-ui,sans-serif}
#adm[hidden]{display:none}#adm header{display:flex;gap:8px;align-items:center;padding:6px 8px;background:#262a33;border-radius:8px 8px 0 0;cursor:move;user-select:none;font-weight:700}#adm header span{flex:1}
#adm .adm-b{overflow:auto;padding:6px 8px 10px;scrollbar-width:thin}#adm p{margin:0 0 6px}#adm .adm-n{color:#f0b35c}#adm .adm-say{min-height:16px;color:#9fd6a0;padding:4px 8px;border-bottom:1px solid #383d47}
#adm details{border-top:1px solid #383d47;padding:4px 0}#adm summary{cursor:pointer;font-weight:700;color:#cfd6e4;padding:2px 0}#adm .r{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:4px 0}#adm .r>b{flex:0 0 100%;font-weight:600;color:#a9b0bd}
#adm button{font:inherit;color:#eee;background:#383e4a;border:1px solid #596172;border-radius:4px;padding:2px 7px;margin:0;cursor:pointer;min-height:0;width:auto;box-shadow:none;text-shadow:none}#adm button:hover{background:#4b5363}
#adm select{font:inherit;flex:1;min-width:0;max-width:100%;color:#eee;background:#22252d;border:1px solid #596172;border-radius:4px;padding:2px}#adm label{display:flex;gap:6px;align-items:center;margin:3px 0}#adm input[type=range]{flex:1;min-width:0}#adm input[type=checkbox]{width:auto;margin:0}`;
  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    box = document.createElement('div'); box.id = 'adm'; box.hidden = true;
    const bosses = Object.keys(W.WORLD_BOSS_ZONES).map(id => [id, W.WORLD_BOSS_MONSTERS[id]?.name || W.MONSTER[id]?.name || (id === 'boss_grubb' ? 'Grubb' : id)]);
    box.innerHTML = `<header><span>Admin, local world only</span><button data-x>Close</button></header><div class="adm-say"></div><div class="adm-b">
<p class="adm-n">Nothing is saved from here on: no gold, items, levels or places. Reload the page to go back to your last save.</p>
<details open><summary>Hero</summary><div class="r">${sel('cls', Object.keys(CLASSES).map(id => [id, CLASSES[id].name]))}${pick('class', 'Become (level 25)', 'cls')}</div>
<div class="r">${btn('gear', 'New top gear')}${btn('full', 'Full health')}${btn('potions', 'Potions')}</div>
<label><input type="checkbox" data-c="god"> God mode</label></details>
<details open><summary>Moving</summary><label><input type="checkbox" data-c="fly"> Fly (W A S D with the camera, Space up, Shift or C down)</label>
<label>Flight <input type="range" data-r="speed" min="10" max="400" step="5"><b data-v="speed"></b></label><label>Walking <input type="range" data-r="walk" min="1" max="12" step="0.5"><b data-v="walk"></b></label></details>
<details open><summary>Sieges</summary><div class="r">${btn('all', 'All four mine', 'me')}${btn('all', 'All monsters', 'monsters')}${btn('open', 'Open the Understock')}</div>
${KEEP_IDS.map(id => `<div class="r"><b style="color:${KEEPS[id].color}">${esc(KEEPS[id].name)} <span data-k="${id}"></span></b>${btn('keep', 'Gate', id, 'gate')}${btn('keep', 'Yard', id, 'yard')}${btn('keep', 'Lord hall', id, 'hall')}
${btn('owner', 'Monsters', id, 'monsters')}${btn('owner', 'Players', id, 'players')}${btn('owner', 'Me', id, 'me')}${DOORS.map(d => btn('door', `${d} down`, id, d, false) + btn('door', `${d} whole`, id, d, true)).join('')}${btn('raid', 'Raid now', id)}</div>`).join('')}</details>
<details><summary>Teleport</summary><div class="r">${sel('zone', zoneList(false))}${pick('zone', 'Go', 'zone')}</div><div class="r">${btn('portal', PORTAL.name)}</div>
<div class="r">${sel('wboss', bosses)}${pick('wboss', 'World boss', 'wboss')}</div><div class="r">${sel('dun', W.DUNGEONS.map(d => [d.id, d.name]))}${pick('dungeon', 'Enter', 'dun')}${pick('dboss', 'Its boss', 'dun')}</div>
<details data-far><summary>Siege zones and the Understock</summary><div></div></details><details data-near><summary>In this zone</summary><div></div></details></details>
<details><summary>Monsters</summary><div class="r">${btn('kill', 'Kill target')}${btn('killAll', 'Kill all within 60 m')}</div><label><input type="checkbox" data-c="sleep"> Monsters mind nobody</label><div class="r">${sel('mob', [])}${pick('spawn', 'Spawn', 'mob')}</div></details>
<details><summary>Goods and time</summary><div class="r">${btn('lanyards', '+100 lanyards')}${btn('mats', 'Materials')}${btn('gold', '+10,000 gold')}${btn('clear', 'Empty the bag')}</div>
<label>Time <input type="range" data-r="clock" min="0" max="1" step="0.01" value="0.3"><b data-v="clock"></b>${btn('clock', 'Let it run', null)}</label></details></div>`;
    document.body.append(box);
    const [head] = box.getElementsByTagName('header'); let drag = null;
    head.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) return; const r = box.getBoundingClientRect(); drag = [ev.clientX - r.left, ev.clientY - r.top]; head.setPointerCapture(ev.pointerId); });
    head.addEventListener('pointermove', ev => { if (!drag) return; box.style.right = 'auto'; box.style.left = clamp(ev.clientX - drag[0], 0, innerWidth - 80) + 'px'; box.style.top = clamp(ev.clientY - drag[1], 0, innerHeight - 40) + 'px'; });
    head.addEventListener('pointerup', () => { drag = null; });
    const free = () => { if (box.contains(document.activeElement)) document.activeElement.blur(); };      // the keys go back to the game
    box.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return; free();
      if ('x' in b.dataset) { box.hidden = true; return; }
      if (b.dataset.a) run(...JSON.parse(b.dataset.a)); else if (b.dataset.p) { const [act, id] = JSON.parse(b.dataset.p); run(act, box.querySelector(`[data-s="${id}"]`).value); }
      sync();
    });
    box.addEventListener('input', ev => { const r = ev.target.dataset.r; if (r) { run(r, ev.target.value); if (r === 'clock') box.querySelector('[data-v=clock]').textContent = (+ev.target.value).toFixed(2); sync(); } });
    box.addEventListener('change', ev => { const c = ev.target.dataset.c; if (c) run(c, ev.target.checked); free(); sync(); });
    box.addEventListener('toggle', () => sync(), true);
    import('./monsters.js').catch(() => null).then(m => { mons = m; box.querySelector('[data-s=mob]').innerHTML = siegeMobs().map(o => opt(o.id, `${o.name}${o.rank && o.rank !== 'normal' ? ` (${o.rank})` : ''}`)).join('') || opt('', 'none yet'); });
  }
  function sync() {
    if (!box || box.hidden) return; const q = s => box.querySelector(s), put = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } };
    q('[data-c=god]').checked = T.god(); q('[data-c=fly]').checked = fly.on; q('[data-c=sleep]').checked = asleep;
    q('[data-r=speed]').value = speed; q('[data-v=speed]').textContent = `${speed} m/s`; q('[data-r=walk]').value = walk; q('[data-v=walk]').textContent = `x${walk}`;
    if (held == null) q('[data-v=clock]').textContent = 'runs';
    if (hereKey !== G.mode + G.zoneId + G.char.cls) { hereKey = G.mode + G.zoneId + G.char.cls; q('[data-s=cls]').value = G.char.cls; if (G.mode === 'field' || G.mode === 'town') q('[data-s=zone]').value = G.mode === 'town' ? 'town' : G.zoneId; }
    for (const e of box.querySelectorAll('[data-k]')) { const k = G.siege?.state?.keeps?.[e.dataset.k]; e.textContent = !k ? '' : `(${!k.owner ? 'monsters' : k.owner.name || 'players'}${k.raid ? ', raid' : ''}; ${DOORS.map(d => `${d} ${Math.round(100 * k.doors[d].hp / k.doors[d].max)}%`).join(', ')})`; }
    if (q('[data-near]').open) put(q('[data-near] div'), T.places().map((p, i) => btn('here', p.name, i)).join(' ') || 'Nothing listed here.');
    if (q('[data-far]').open) put(q('[data-far] div'), [...SIEGE_ZONES, DEPTHS].map(z => { const l = spots(z.id), by = new Map(); l.forEach((p, i) => { const g = WINGS[p.wing]?.name || ''; by.set(g, (by.get(g) || '') + btn('spot', p.name, z.id, i)); }); return [...by].map(([g, h]) => `<div class="r"><b>${esc(z.name)}${g ? ': ' + esc(g) : ''}</b>${h}</div>`).join('') || `<div class="r"><b>${esc(z.name)}</b>not in this build yet</div>`; }).join(''));
  }
  function toggle() {
    if (!allowed()) { if (used) off(); return false; }
    if (!box) build();
    box.hidden = !box.hidden; if (!box.hidden) { suspend(); sync(); }
    return !box.hidden;
  }
  const typing = ev => ev.target?.matches?.('input:not([type=range]):not([type=checkbox]), textarea, select') || ev.target?.isContentEditable;
  const FLIGHT = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'Space', 'ShiftLeft', 'ShiftRight']);
  globalThis.addEventListener?.('keydown', ev => {
    if (ev.code === 'KeyU' && ev.ctrlKey && ev.shiftKey && ev.altKey) { if (ev.repeat || !allowed()) return; ev.preventDefault(); ev.stopImmediatePropagation(); toggle(); return; }
    if (!fly.on || !active() || typing(ev) || ev.ctrlKey || ev.metaKey || !FLIGHT.has(ev.code)) return;
    keys.add(ev.code); ev.preventDefault(); ev.stopImmediatePropagation();
  }, true);
  globalThis.addEventListener?.('keyup', ev => { keys.delete(ev.code); }, true);      // (main.js hears it too: it may hold the key from before)
  globalThis.addEventListener?.('blur', () => keys.clear());

  let soon = 0;
  return {
    get active() { return active(); }, get used() { return used; }, get flying() { return fly.on; }, get height() { return fly.on ? fly.y : null; }, get said() { return last; }, get open() { return !!box && !box.hidden; },
    allowed, toggle, run, acts: Object.keys(ACTS), spots, isSiege, zones: SIEGE_ZONE_IDS,
    tick(dt) {
      if (!used) return;
      if (!allowed()) { off(); return; }
      if (fly.on) wing(Math.min(0.1, dt || 0));
      if (held != null && env.clock !== held && env.clock !== -1) env.setClock(held);
      if (box && !box.hidden && (soon -= dt) <= 0) { soon = 0.5; sync(); }
    },
  };
}
