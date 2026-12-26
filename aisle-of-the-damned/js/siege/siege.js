// The siege endgame in the game's world (docs/SIEGE.md): the portal, the keeps' doors, lords and guards, taking a keep, warbands,
// the bonus on the hero, lava and the roaming bosses. Who holds what is decided by js/siege/rules.js (offline: the state is
// on the character, G.char.siege, and stands still while nobody plays) or by the server (net, js/siege/net.js: asked every
// few seconds, and its answer always wins). No DOM. js/siege/ui.js shows it, js/siege/view.js draws it.
//
//   attachSiege(G, { say, refuse, net, online, wake })      js/game.js, after the other attach calls
//   portalSpot() -> { x, z, rot }     the great portal in the Middling Wood; its front looks along +z turned by rot
//   understockDoor() -> { zone, x, z }     where a fall in the Understock puts you (and your body): before that portal
//
// A door is an entity that never moves by itself: { siegeDoor, ai: 'scripted' }. Its spot slides along the door's face to where
// the hero is, so that "how far is it" means the door and not the middle of the door, for every skill and helper alike.
// What it loses is counted here and goes through the rules once a second. The lord works the same way, but fights.
import * as F from '../fight.js';
import * as Z from '../zone.js';
import { steer } from '../steer.js';
import * as R from './rules.js';
import { buyWithLanyards } from './loot.js';
import { createRaids, dressDef } from './raids.js';
import { RULES, KEEPS, KEEP_IDS, DOORS, PORTAL, SIEGE_LEVEL, SIEGE_ZONE_IDS, DEPTHS, isSiege, validFlag, DEFAULT_FLAG } from './data.js';

const C = F.C, levelOf = id => dressDef(id).levels?.[0] || 25;
// Offline you are the whole army: a hit on a door or a lord counts for this many, a raider for so many of the warband,
// and a lord hits this much softer. (The rules' numbers are made for a server.)
export const SOLO = { hit: 8, kill: 5, lord: 0.25 };
export const LAVA = { every: 0.5, share: 0.12 };          // of your full health for each second in it
export const ROAM = { back: 10 * 60, far: 260, pace: 0.5 };      // a fallen mega-boss is back after so many seconds; beyond `far` metres it only moves on its line
const POLL = { zone: 5, far: 30 }, NOT_OPEN = 'The siege endgame has not opened on this server yet.';
const DOOR_NAME = { gate: 'The gate', inner: 'The inner door' };

// Found once, by hand of a script: flat, free for 7.6 m around, 18 m from the road to Brindlemarket (tools/siege-rules.test.mjs checks it still is).
const SPOT = { x: -4, z: 588, rot: 0.747 };
export const portalSpot = () => ({ ...SPOT });
export const understockDoor = () => ({ zone: PORTAL.zone, x: SPOT.x + Math.sin(SPOT.rot) * 9, z: SPOT.z + Math.cos(SPOT.rot) * 9 });

const doorDef = door => ({ id: 'siege_door_' + door, name: door === 'gate' ? 'Keep Gate' : 'Inner Door', family: 'gate', model: null, scale: 1, abilities: [], levels: [25, 25], rank: 'normal', cc: {}, speed: 0 });
// the point of a box nearest to (x, z)
function onBox(b, x, z) {
  const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z, lx = Math.max(-b.hw, Math.min(b.hw, dx * c - dz * s)), lz = Math.max(-b.hd, Math.min(b.hd, dx * s + dz * c));
  return [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
}

export function attachSiege(G, { say = G.say, refuse = G.refuse || say, net = null, online = () => !!net && !!G.server?.online } = {}) {
  const subs = new Set(), down = new Map(), graves = new Map();      // down: a mega-boss -> when it is back; graves: guards that fell, by keep
  let state = R.newState('pve', Date.now()), loadedFor = null, rev = 0, plan = null, taking = null, closed = false, asked = -1e9, asking = false, half = 0, second = 0, mendAt = 0, scolded = -99, burn = 0;
  let foes = {}, guards = [], roamers = [], shut = '', dressing = [], flagOnline = null, let_in = null;      // let_in: what the server said of the way down (depthsOpen, inside)
  const live = () => online(), unit = () => (live() ? 1 : SOLO.hit), now = () => Date.now();
  const inZone = () => G.mode === 'field' && isSiege(G.zoneId), mine = id => R.owns(state.keeps[id], who()), keepName = id => KEEPS[id].name;
  const adult = () => (G.char?.level || 0) >= SIEGE_LEVEL;

  // ---------- who you are, and the state
  const flag = () => (live() ? flagOnline || G.social?.syndicate?.flag : G.char?.siege?.flag) || { ...DEFAULT_FLAG };
  function who() {
    const pvp = G.char?.ruleset === 'pvp';
    if (live()) { const s = G.social?.syndicate; return { id: G.social?.me?.() ?? 'me', syndicate: s ? { id: s.id, name: s.name, tag: s.tag, flag: flag() } : null }; }
    const name = G.char?.name || 'You';
    return { id: 'me', syndicate: pvp ? { id: 'me', name: `${name} and Nobody`, tag: name.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() || 'ME', flag: flag() } : null };      // alone, and still a syndicate
  }
  function load() {
    if (!G.char || loadedFor === G.char) return; loadedFor = G.char;
    const s = G.char.siege; state = R.reviveState(s?.state, G.char.ruleset, now());
    if (s?.state && s.at) state = R.shiftTimes(state, Math.max(0, now() - s.at));      // offline the world stood still
    closed = false; asked = -1e9; flagOnline = null; graves.clear(); down.clear(); taking = null; changed([]);
  }
  const keepSave = () => { if (G.char && !live()) { const s = G.char.siege ||= {}; s.state = state; s.at = now(); } };
  function changed(events) {
    rev++; keepSave();
    for (const e of events) tell(e);
    if (plan) sync();
    bonus();
    for (const f of [...subs]) f(events);
  }
  function settled(r) { if (r.state === state) return r; state = r.state; changed(r.events || []); return r; }
  // the server's state against ours: what has happened since
  function adopt(next) {
    const was = state, events = []; if (!next?.keeps) return false;
    state = R.reviveState({ ruleset: G.char.ruleset, ...next }, G.char.ruleset, now());
    const same = o => JSON.stringify(o && { k: o.kind, id: o.id });
    for (const id of KEEP_IDS) {
      const a = was.keeps[id], b = state.keeps[id];
      if (asked > 0 && same(a.owner) !== same(b.owner)) events.push(b.owner ? { type: 'taken', keep: id, owner: b.owner, from: a.owner } : { type: 'lost', keep: id, from: a.owner });
      else for (const d of DOORS) if (a.doors[d].hp > 0 && b.doors[d].hp <= 0) events.push({ type: 'door', keep: id, door: d, hp: 0, max: b.doors[d].max, broken: true });
      if (a.lord.hp > 0 && b.lord.hp <= 0) events.push({ type: 'lord', keep: id, hp: 0, max: b.lord.max, dead: true });
      const ra = a.raid, rb = b.raid, t = now();
      if (rb && rb.id !== ra?.id) events.push({ type: 'raid', keep: id, ...rb, phase: t < rb.at ? 'warning' : 'start' });
      else if (rb && t >= rb.at && !rb.wave !== !ra.wave) events.push({ type: 'raid', keep: id, ...rb, phase: 'start' });
      if (ra && !rb) events.push({ type: 'raidOver', keep: id, id: ra.id, won: !!b.owner });
      if (rb && ra?.id === rb.id && ra.met) rb.met = true;
    }
    if (JSON.stringify(was) !== JSON.stringify(state)) changed(events);
    return true;
  }
  const failed = r => (r?.missing ? NOT_OPEN : R.REASON_TEXT[r?.reason] || (typeof r?.error === 'string' && r.error.length < 160 ? r.error : 'The server did not answer.'));
  // the state is the answer itself (state()) or inside it, and comes with a refusal too
  const answer = r => { const s = r?.data?.keeps ? r.data : r?.data?.state; if (validFlag(s?.syndicate?.flag)) flagOnline = s.syndicate.flag; if (s) let_in = s; return adopt(s); };
  async function poll() {
    if (!net || asking) return; asking = true; const c = G.char;
    try {
      const r = await net.state(); if (G.char !== c) return;
      if (r?.ok && answer(r)) closed = false; else if (asked < 0 || r?.missing) closed = true;      // it does not know what we are talking about
    } catch { if (asked < 0) closed = true; } finally { asking = false; asked = G.time; }
  }
  const call = async (f) => { try { const r = await f(); if (!answer(r) && r?.ok) asked = Math.min(asked, G.time - POLL.far); return r || { ok: false }; } catch (e) { return { ok: false, error: e?.message }; } };

  // ---------- what is said
  function tell(e) {
    if (!adult()) return; const n = keepName(e.keep), here = plan?.id === e.keep, me = who();
    if (e.type === 'door' && e.broken && here) say(`${DOOR_NAME[e.door]} of ${n} is down!`, 'warn');
    else if (e.type === 'lord' && e.dead && here) say(state.keeps[e.keep].owner ? 'The steward has fallen. Stand at the flag.' : `The lord of ${n} has fallen. Stand at the flag to take the keep.`, 'loot');
    else if (e.type === 'taken') { const o = { owner: e.owner }; say(R.owns(o, me) ? `${n} is ${e.owner.kind === 'players' ? 'in the hands of the players' : 'yours'}. Nobody can attack it for ${RULES.lockSecs / 60} minutes.` : `${e.owner.name || 'Another syndicate'} has taken ${n}.`, 'loot'); if (R.owns(o, me) && R.depthsOpen(state, me)) say(`All four keeps are held. The way down to ${DEPTHS.name} is open: ask the portal.`, 'loot'); }
    else if (e.type === 'lost') say(`${n} has fallen back to the monsters.`, 'warn');
    else if (e.type === 'raid' && e.phase === 'warning') say(`A warband is gathering against ${n}. It marches in ${Math.max(1, Math.round((e.at - now()) / 60000))} minutes.`, 'warn');
    else if (e.type === 'raid' && e.phase === 'start') say(`The warband marches on ${n}! Break it within ${RULES.raidSecs / 60} minutes, or the keep is lost.`, 'warn');
    else if (e.type === 'raid' && here) say(`Another wave comes over the hill. The warband has ${e.strength} left.`, 'warn');
    else if (e.type === 'raidOver' && e.won) say(`The warband is broken. ${n} stands.`, 'loot');
    else if (e.type === 'reset' && here) say(`The garrison of ${n} has mended its doors.`, 'warn');
  }
  const scold = why => { if (G.time - scolded > 3) { scolded = G.time; refuse(R.REASON_TEXT[why] || why); } };

  // ---------- the keep in the world: which doors are shut, who stands inside
  const hostile = () => plan && !mine(plan.id);
  function lay() {      // shut doors are walls to everybody but the side that holds the keep
    if (!plan || !G.world) return;
    const list = hostile() ? DOORS.filter(d => state.keeps[plan.id].doors[d].hp > 0) : [], key = list.join();
    if (key === shut) return; shut = key; furnish(dressing);
  }
  const NOTHING = { x: 1e7, z: 1e7, r: 0.01 };
  const inner = G.furnish;
  function furnish(walls) {
    const p = plan, w = G.world; dressing = walls;
    if (!p) { if (walls.length) inner(walls); return; }
    inner([...walls, ...shut.split(',').filter(Boolean).map(d => p.doors[d]), NOTHING]);      // game.js lays the ground afresh and forgets the old routes
    behindWalls(w, p);
  }
  G.furnish = walls => { if (walls.length) furnish(walls); };
  // whoever stands in the keep does not notice you through its walls (w.cliff is what the monsters' eyes ask)
  function behindWalls(w, p) { const cliff = w.cliff, r = p.r + 14; w.cliff = (x, z, tx, tz) => cliff?.(x, z, tx, tz) || Math.hypot(x - p.x, z - p.z) < r && !w.canStand.seeLine(x, z, tx, tz); }

  const away = e => { if (!e || !G.world) return; if (G.target === e) G.target = null; e.alive = false; e.despawn = true; F.prune(G.world, o => o !== e); };
  function foe(key, hp, max, make) {      // a door or the lord: there while it stands
    const t = foes[key];
    if (!(hp > 0) || !hostile()) {
      if (t) { delete foes[key]; if (key === 'lord' && !(hp > 0) && t.hit && t.e.alive) { t.e.hpFloor = 0; C.slay(G.world, t.e, G.hero); } else away(t.e); }
      return;
    }
    if (!t || !t.e.alive) foes[key] = { e: Object.assign(make(Math.round(max / unit())), { hpFloor: 1 }), lost: 0, sent: 0, shown: 0, hit: false };
    show(foes[key], hp);
  }
  const show = (t, hp) => { t.shown = t.e.hp = Math.max(1, Math.min(t.e.maxHp, hp / unit() - t.lost - t.sent)); };
  function sync() {
    if (!plan || !G.world || !G.hero) return;
    const k = state.keeps[plan.id];
    for (const d of DOORS) foe(d, k.doors[d].hp, k.doors[d].max, hp => {
      const b = plan.doors[d], e = F.makeMonster(G.world, doorDef(d), { x: b.x, z: b.z, level: 25, hp });
      Object.assign(e, { siegeDoor: d, ai: 'scripted', noLoot: true, basic: null, speed: 0, mitigation: 0, resist: 0, stationary: true, name: `${KEEPS[plan.id].short} ${d === 'gate' ? 'Gate' : 'Inner Door'}` });
      e.auras.push({ key: 'siege_door', name: 'Timber and Iron', text: 'A door. It cannot be charmed, scared or put to sleep.', src: e.id, until: Infinity, mods: { ccImmune: true }, group: null, radius: 0 });
      return e;
    });
    foe('lord', k.lord.hp, k.lord.max, hp => {
      const e = F.makeMonster(G.world, dressDef(KEEPS[plan.id].lord), { x: plan.lord.x, z: plan.lord.z, level: levelOf(KEEPS[plan.id].lord), rank: 'boss', hp, dmgMult: live() ? 1 : SOLO.lord });
      e.siegeLord = plan.id; e.aggroR = 9; if (k.owner) e.name = `Steward of ${k.owner.name || 'the keep'}`;
      return e;
    });
    garrison(); lay();
  }
  function garrison() {
    if (!hostile()) { for (const g of guards) away(g?.e); guards = []; return; }
    let dead = graves.get(plan.id); if (!dead) graves.set(plan.id, dead = new Map());
    plan.guards.forEach((p, i) => {
      const g = guards[i];
      if (g?.e.alive) return;
      if (g) { dead.set(i, now()); guards[i] = null; }
      if (dead.has(i)) { if (now() - dead.get(i) < RULES.resetSecs * 1000 || Math.hypot(p.x - G.hero.x, p.z - G.hero.z) < 60) return; dead.delete(i); }
      const e = F.makeMonster(G.world, dressDef(p.def), { x: p.x, z: p.z, level: levelOf(p.def) }); e.siegeGuard = p.ring; e.face = plan.rot || 0; guards[i] = { e };
    });
  }
  // what the doors and the lord lost since the last step, and once a second the report of it
  function count(dt) {
    const h = G.hero;
    for (const [key, t] of Object.entries(foes)) {
      const e = t.e; if (!e.alive) continue;
      if (e.hp < t.shown) { t.lost += t.shown - e.hp + (e.hp <= 1 ? 1 : 0); t.hit = true; }
      show(t, hpOf(key));
      if (e.siegeDoor && h) [e.x, e.z] = onBox(plan.doors[key], h.x, h.z);
    }
    if ((second += dt) < RULES.hitEvery) return; second = 0;
    for (const [key, t] of Object.entries(foes)) {
      if (!(t.lost > 0)) continue;
      const amount = Math.min(RULES.hitMax, Math.ceil(t.lost * unit())), keep = plan.id, may = R.canAttack(state, keep, who(), now());
      if (!may.ok || closed) { t.lost = 0; closed ? scold(NOT_OPEN) : scold(may.reason); continue; }
      if (live()) {
        if (t.sent) continue;
        t.sent = amount; t.lost = 0;
        call(() => net.hit(keep, key, amount)).then(r => { t.sent = 0; if (!r.ok) scold(failed(r)); if (foes[key] === t) show(t, hpOf(key)); });
      } else {
        t.lost = Math.min(Math.max(0, t.lost - amount / unit()), 2 * RULES.hitMax / unit());
        const r = key === 'lord' ? R.hitLord(state, keep, amount, who(), now()) : R.hitDoor(state, keep, key, amount, who(), now());
        if (r.ok) settled(r); else { t.lost = 0; scold(r.reason); }
      }
    }
  }
  const hpOf = key => { const k = state.keeps[plan.id]; return key === 'lord' ? k.lord.hp : k.doors[key].hp; };

  // ---------- warbands
  let kills = 0;
  const raids = createRaids(G, {
    raid: () => plan && state.keeps[plan.id].raid, keep: () => state.keeps[plan.id], plan: () => plan, zone: () => G.zone, solo: () => !live(),
    waiting: raid => Math.ceil(raid.strength / (live() ? 1 : SOLO.kill)),
    kills: n => { if (live()) kills += n; else settled(R.hitRaid(state, plan.id, n * SOLO.kill, now())); },
    hitDoor: (door, amount) => { if (!live()) settled(R.hitDoor(state, plan.id, door, amount, R.RAIDERS, now())); },      // online the server beats on the doors
  });

  // ---------- the roaming bosses
  function muster() {
    (G.zone.siege?.bosses || []).forEach((b, i) => {
      const key = G.zoneId + ':' + i, r = roamers[i];
      if (r?.e.alive) return;
      if (r) { roamers[i] = null; down.set(key, now() + ROAM.back * 1000); say(`${r.e.name} is down. It will be back in ${ROAM.back / 60} minutes.`, 'loot'); return; }
      if (down.get(key) > now()) return;
      const def = dressDef(b.def), e = F.makeMonster(G.world, def, { x: b.x, z: b.z, level: levelOf(b.def), rank: 'boss', hp: def.hp });
      e.siegeBoss = b.def; e.enrageSec = def.enrageSec; e.aggroR = def.aggro || 14; roamers[i] = { e, leg: 0, path: b.path?.length ? b.path : [[b.x, b.z]] };
    });
  }
  function rounds(dt) {
    const h = G.hero;
    for (const r of roamers) {
      const e = r?.e; if (!e?.alive || e.autoTarget != null || e.evading || e.casting || e.provokedBy != null || C.isHardCC(G.world, e) || r.path.length < 2) continue;
      const [x, z] = r.path[r.leg % r.path.length], dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), s = Math.min(d, (e.speed || 4) * ROAM.pace * dt);
      if (d < 2) { r.leg++; continue; }
      if (Math.hypot(e.x - h.x, e.z - h.z) > ROAM.far) { e.x += dx / d * s; e.z += dz / d * s; }      // nobody sees it: along the line, whatever is there
      else { e.face = Math.atan2(dx, dz); if (steer(G.world, e, x, z, s, G.move, 1) > 6) { r.leg++; e.nav = null; } }
      e.home = [e.x, e.z];
    }
  }

  // ---------- lava
  const LAVA_SRC = { id: -940, name: 'Lava', kind: 'lava', team: F.TEAM.monsters, alive: true, auras: [], cooldowns: {}, cc: {}, stats: { dmgDone: 0, dmgTaken: 0, healDone: 0 }, res: { type: 'none', cur: 0, max: 0 }, power: 1, x: 0, y: 0 };
  function inLava() {
    const h = G.hero, m = plan?.moat; if (!G.zone?.siege?.lava || !h?.alive || h.ghost || G.leap?.live) return false;
    if (h.wet > 0) return true;
    if (!m || G.zone.water || h.deck) return false;      // (a moat the zone's water does not know of)
    const d = Math.hypot(h.x - plan.x, h.z - plan.z); if (d < m.r0 || d > m.r1) return false;
    return !m.bridges.some(b => { const [x, z] = onBox({ ...b, hw: b.w / 2, hd: b.len / 2 }, h.x, h.z); return Math.hypot(x - h.x, z - h.z) < 0.01; });
  }
  function sear(dt) {
    if (!inLava()) { burn = 0; return; }
    if (!burn) refuse('The lava burns!');
    if ((burn += dt) < LAVA.every) return; burn = 1e-6;
    LAVA_SRC.x = G.hero.x; LAVA_SRC.y = G.hero.z;
    C.dealDamage(G.world, LAVA_SRC, G.hero, G.hero.maxHp * LAVA.share * LAVA.every, { fixed: true, direct: false, school: 'magic', ability: 'lava' });
  }

  // ---------- what the keeps give you: an aura (damage) and more health, in every place but a duel
  const share = () => (closed || !adult() ? { keeps: 0, damage: 0, health: 0, lanyards: 0 } : R.bonusFor(state, who()));
  function bonus() {
    const h = G.hero; if (!h || !h.alive || G.mode === 'title' || G.pvp?.active) return;
    const b = G.mode === 'duel' ? { keeps: 0, damage: 0, health: 0 } : share(), a = h.auras.find(x => x.key === 'siege_bonus');
    if ((a?.keeps || 0) !== b.keeps) {
      h.auras = h.auras.filter(x => x.key !== 'siege_bonus');
      if (b.keeps) h.auras.push({ key: 'siege_bonus', keeps: b.keeps, name: `Keeper of ${b.keeps} Keep${b.keeps > 1 ? 's' : ''}`, text: `+${Math.round(b.health * 100)}% health and +${Math.round(b.lanyards * 100)}% lanyards while they are held.`, glyph: 'crown', pal: 'gold', harmful: false, src: h.id, until: Infinity, mods: { damageDealt: 1 + b.damage }, group: null, radius: 0 });
    }
    // max health: whoever works it out anew (a level, a piece of gear, a new place) gets the plain number, and it is raised again here
    const s = h.siegeHealth, plain = s && h.maxHp === s.max ? s.plain : h.maxHp, max = Math.round(plain * (1 + b.health));
    if (max !== h.maxHp) { const f = h.hp / h.maxHp; h.maxHp = max; h.hp = Math.max(1, Math.min(max, Math.round(max * f))); }
    h.siegeHealth = { plain, max };
  }
  const rebuild = G.rebuildHero; G.rebuildHero = () => { const h = rebuild(); bonus(); return h; };

  // ---------- through the portal
  const open = () => !closed && (live() && let_in ? !!let_in.depthsOpen : R.depthsOpen(state, who()));
  const portalHere = () => (G.mode !== 'field' ? null : G.zoneId === PORTAL.zone ? SPOT : G.zone?.siege?.portal || null);
  const near = (p, r) => !!p && !!G.hero && Math.hypot(p.x - G.hero.x, p.z - G.hero.z) <= r;
  function mayTravel(id, far = false) {
    const no = reason => ({ ok: false, reason });
    if (id !== 'home' && !isSiege(id)) return no('The portal does not lead there.');
    if (!adult()) return no(`The portal only lets level ${SIEGE_LEVEL} through.`);
    if (G.char.ghost || !G.hero?.alive) return no('You are a ghost. Run back to your body first.');
    if (G.pvp?.active || G.inCombat()) return no('Not in the middle of a fight.');
    if (!far && !near(portalHere(), PORTAL.reach + 3)) return no('Go to the portal first.');
    if (id !== 'home' && live() && closed) return no(NOT_OPEN);
    if (id === DEPTHS.id && !open()) return no(`The way down opens while ${G.char.ruleset === 'pvp' ? 'your syndicate holds' : 'the players hold'} all four keeps.`);
    if (id === G.zoneId) return no('You are already here.');
    return { ok: true };
  }
  function go(id) {
    G.siege.ui = null;
    if (id === 'home') { const d = understockDoor(); G.enter('field', { zone: d.zone, at: [d.x, d.z] }); }
    else G.enter('field', { zone: id, at: Z.buildZone(id).arrive || [0, 6] });
    return { ok: true };
  }
  // offline the answer is there at once; online the server has its say first, so it comes as a promise: await it
  function travel(id) {
    const may = mayTravel(id); if (!may.ok) { refuse(may.reason); return may; }
    if (!live()) return go(id);
    return call(() => net.travel(id)).then(r => { if (!r.ok) { const reason = failed(r); refuse(reason); return { ok: false, reason }; } return go(id); });
  }

  // ---------- taking, mending, the flag
  function take() {
    const no = reason => { refuse(R.REASON_TEXT[reason] || reason); return { ok: false, reason }; };
    if (!plan || !near(plan.flag, 5)) return no('Go to the flag first.');
    if (closed) return no(NOT_OPEN);
    if (G.char.ghost || !G.hero.alive) return no('You are a ghost. Run back to your body first.');
    if (taking) return { ok: true };
    const r = R.takeKeep(state, plan.id, who(), now()); if (!r.ok) return no(r.reason);
    G.moveTo = null; taking = { t: 0, of: RULES.holdSecs, x: G.hero.x, z: G.hero.z, hurt: G.hero.stats.dmgTaken };
    say(`Hold the flag for ${RULES.holdSecs} seconds. Do not move, and do not get hit.`);
    return { ok: true };
  }
  function hold(dt) {
    const q = taking, h = G.hero; if (!q) return;
    const why = !plan || !h.alive || h.ghost ? 'You let go of the flag.' : Math.hypot(h.x - q.x, h.z - q.z) > 0.5 ? 'You moved away from the flag.' : h.stats.dmgTaken > q.hurt ? 'You were hit, and the flag slipped.' : null;
    if (why) { taking = null; say(why, 'warn'); return; }
    if ((q.t += dt) < q.of) return;
    taking = null; const keep = plan.id;
    if (!live()) { const r = settled(R.takeKeep(state, keep, who(), now())); if (!r.ok) refuse(R.REASON_TEXT[r.reason]); else G.saveLocal?.(); return; }
    call(() => net.take(keep)).then(r => { if (!r.ok) refuse(failed(r)); });
  }
  function repair(door) {
    const no = reason => { refuse(R.REASON_TEXT[reason] || reason); return { ok: false, reason }; }, cost = RULES.repair.gold;
    if (!plan || !plan.doors[door]) return no('door');
    const [x, z] = onBox(plan.doors[door], G.hero.x, G.hero.z); if (!near({ x, z }, 6)) return no('Go to the door first.');
    if (G.char.ghost) return no('You are a ghost. Run back to your body first.');
    if (G.char.gold < cost) return no(`A repair costs ${cost} gold.`);
    if (now() < mendAt) return no(`The mortar has to set: ${Math.ceil((mendAt - now()) / 1000)} seconds.`);
    const r = R.repairDoor(state, plan.id, door, who(), now()); if (!r.ok) return no(r.reason);
    mendAt = now() + RULES.repair.everySecs * 1000;
    const done = () => say(`${DOOR_NAME[door]} is patched up (-${cost} gold).`, 'gold');
    if (!live()) { G.char.gold -= cost; settled(r); done(); return { ok: true }; }
    return call(() => net.repair(plan.id, door)).then(x => { if (!x.ok) { mendAt = 0; return no(failed(x)); } G.syncServer?.({ flush: false }); done(); return { ok: true }; });
  }
  function setFlag(f) {
    if (!validFlag(f)) return { ok: false, reason: 'That is not a flag.' };
    f = { a: f.a, b: f.b, pattern: f.pattern, emblem: f.emblem };
    if (live()) return call(() => net.setFlag(f)).then(r => { if (!r.ok) { const reason = failed(r); refuse(reason); return { ok: false, reason }; } flagOnline = f; changed([]); return { ok: true }; });
    (G.char.siege ||= {}).flag = f;
    for (const id of KEEP_IDS) { const k = state.keeps[id]; if (k.owner?.id === 'me') state = { ...state, keeps: { ...state.keeps, [id]: { ...k, owner: { ...k.owner, flag: f } } } }; }
    changed([]); G.saveLocal?.(); return { ok: true };
  }
  // Lost Lanyards for goods. Online the server counts the lanyards it knows of, so what waits for its claim goes first, and
  // the goods come with its bag (G.syncServer)
  let buying = false;
  async function buy(offer) {
    const no = reason => ({ ok: false, reason });
    if (G.char.ghost || !G.hero?.alive || G.pvp?.active) return no('Finish what you are doing first.');
    if (!live()) { const r = buyWithLanyards(G, offer); if (r.ok) G.saveLocal?.(); return r; }
    if (buying) return no('One thing at a time.');
    buying = true;
    try {
      await G.flushClaim?.();
      const r = await call(() => net.buy(offer)); if (!r.ok) return no(failed(r));
      await G.syncServer?.({ flush: false });
      return { ok: true, item: r.data?.item };
    } finally { buying = false; }
  }
  function attackDoor(id) { const t = foes[id]; if (!t) return { ok: false, reason: 'broken' }; G.target = t.e; G.attack(t.e); return { ok: true }; }

  // ---------- what there is to press E at
  const interactables = G.interactables, interact = G.interact;
  G.interactables = () => {
    const out = interactables(), p = portalHere();
    if (p) out.push({ id: PORTAL.id, kind: 'siege_portal', label: `${PORTAL.name}${adult() ? '' : ` (level ${SIEGE_LEVEL})`}`, x: p.x, z: p.z, reach: PORTAL.reach - 2.6 });
    if (!inZone()) return out;
    if (!plan) return out;
    const k = state.keeps[plan.id];
    if (mine(plan.id)) { for (const d of DOORS) if (k.doors[d].hp < k.doors[d].max) { const b = plan.doors[d]; out.push({ id: 'siege:repair:' + d, kind: 'siege_repair', door: d, label: `Repair ${d === 'gate' ? 'the gate' : 'the inner door'}: ${Math.round(k.doors[d].hp / k.doors[d].max * 100)}% (${RULES.repair.gold} gold)`, x: b.x, z: b.z, reach: b.hw }); } }
    else if (!taking && DOORS.every(d => k.doors[d].hp <= 0) && k.lord.hp <= 0) out.push({ id: 'siege:flag', kind: 'siege_flag', label: `Take ${keepName(plan.id)} (stand still for ${RULES.holdSecs} seconds)`, x: plan.flag.x, z: plan.flag.z, reach: 1.4 });
    return out;
  };
  G.interact = id => {
    const it = typeof id === 'string' ? G.interactables().find(o => o.id === id) : null;
    if (!it || !/^siege_/.test(it.kind || '')) return interact(id);
    if (G.char.ghost) { refuse('You are a ghost. Run back to your body first.'); return false; }
    if (G.pvp?.active) return false;
    if (it.kind === 'siege_portal') { if (!adult()) { refuse(`It looks at you, and yawns. Come back at level ${SIEGE_LEVEL}.`); return false; } if (live()) asked = Math.min(asked, G.time - POLL.far); G.siege.ui = 'portal'; }
    else if (it.kind === 'siege_merchant') G.siege.ui = 'merchant';
    else if (it.kind === 'siege_repair') { repair(it.door); return true; }
    else if (it.kind === 'siege_flag') return take().ok;
    return true;
  };

  // ---------- places and time
  const enter = G.enter, step = G.step;
  G.enter = (mode, opts = {}) => {
    load();
    const zone = mode === 'field' ? opts.zone || G.char?.zone : null;
    if (zone && (zone === PORTAL.zone || isSiege(zone))) Z.buildZone(PORTAL.zone).siegePortal = portalSpot();      // js/game.js asks for it when you fall in the Understock
    const before = G.world, r = enter(mode, opts);
    if (G.world === before) return r;
    foes = {}; guards = []; roamers = []; shut = ''; dressing = []; taking = null; burn = 0; plan = null; raids.clear();
    const s = inZone() && G.zone.siege;
    if (s) { plan = s.keep || null; if (plan) { behindWalls(G.world, plan); sync(); if (shut && hostile()) outOfTheWay(); } if (s.bosses?.length) muster(); if (live()) poll(); }
    bonus();
    return r;
  };
  // a hero who was saved inside a keep that is shut again stands before its gate, not in the hall with the lord
  function outOfTheWay() { const h = G.hero; if (plan.inside?.(h.x, h.z) && state.keeps[plan.id].doors.gate.hp > 0) { const [x, z] = plan.gateOut || [plan.x + Math.sin(plan.rot) * (plan.r + 4), plan.z + Math.cos(plan.rot) * (plan.r + 4)]; h.x = x; h.z = z; } }

  G.step = dt => {
    step(dt);
    if (!G.char || !G.hero || G.mode === 'title') return;
    load();
    if ((half += dt) >= 0.5) {
      half = 0; keepSave();
      if (live()) { if (adult() && G.time - asked >= (inZone() ? POLL.zone : POLL.far)) poll(); if (kills && plan) { const n = kills; kills = 0; call(() => net.raidKills(plan.id, n)); } }
      else settled(R.settle(state, now(), G.r));
      bonus();
      if (inZone()) { if (plan) garrison(); muster(); }
    }
    if (!inZone() || G.pvp?.active) { if (taking) hold(dt); return; }
    if (plan) { count(dt); if (taking) hold(dt); raids.step(dt); }
    if (roamers.length) rounds(dt);
    if (G.zone.siege?.lava) sear(dt);
  };

  const offline = f => (...a) => { if (live()) return { ok: false, reason: 'Only offline.' }; load(); return settled(f(...a)); };
  G.siege = {
    get state() { load(); return state; }, get plan() { return plan; }, get here() { return plan; }, get rev() { return rev; }, get closed() { return closed; }, get taking() { return taking; },
    open, held: () => R.heldBy(state, who()), bonus: share, who, mayTravel, travel, attackDoor, repair, take, buy, setFlag, flag,
    indoors: () => G.mode === 'field' && !!G.zone?.indoor, portal: portalHere, raiders: () => raids.band, foes: () => foes,
    startRaid: offline(id => R.startRaid(state, id, now())),
    debug: {
      setOwner: offline((id, o) => { graves.delete(id); return R.setOwner(state, id, o === 'monsters' || !o ? null : G.char.ruleset === 'pvp' ? { kind: 'syndicate', ...(o === 'me' ? who().syndicate : { id: 'rivals', name: 'The Night Shift', tag: 'NITE', flag: { a: 8, b: 4, pattern: 5, emblem: 9 } }) } : { kind: 'players' }, now()); }),
      setDoor: offline((id, door, hp) => R.setDoor(state, id, door, hp)),
      openAll() { let r; for (const id of KEEP_IDS) r = G.siege.debug.setOwner(id, 'me'); return r; },
    },
    ui: null, onChange(f) { subs.add(f); return () => subs.delete(f); },
  };
  return G.siege;
}
export { SIEGE_ZONE_IDS };
