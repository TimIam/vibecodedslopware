// The Two Rocks: Grubb, Warden of Two Rocks (js/world.js TWO_ROCKS, docs/STORY.md, docs/WORLD.md).
// An open-world encounter in the Middling Wood, a short walk from Brindlemarket. Grubb is the beast from
// The Endgame is Me and keeps that game's heart: walk to Rock, sniff, walk to Other Rock, sniff, forever.
//
// Phase 1 (100% to 50%), the Patrol: Grubb attacks nobody. It swats whoever stands in its path, tail-sweeps
// anyone behind it, breathes fire down the path ahead and roars (3 s fear, 10 m) every 20 s once someone is
// fighting it. Each completed lap adds 5% to its damage. Taunts that drag it more than 8 m off the path make it
// evade: immune, back to the path at full health, phase 1 again. Its health cannot drop below 50% here.
// Phase 2 (at 50%), Other Rock: four Repossessors (two waves) chain Other Rock and drag it off. Grubb stops,
// fights beside the players and stops swatting them. A chain only pulls while its holder is not stunned, mezzed
// or rooted. Rock dragged 25 m: the encounter resets. Last Repossessor down: the rock slides home, Grubb sniffs
// it, heals to full and walks on, stepping around you. Grubb never dies (combat.js hpFloor).
// Pure: no DOM. Runs on fight.js fighters.
import * as C from './combat.js';
import { TWO_ROCKS, MONSTER } from './world.js';
import { makeMonster, TEAM, fleeStep } from './fight.js';

export const GRUBB = {
  leash: TWO_ROCKS.leash.distance, walk: TWO_ROCKS.walkSpeed, sniff: TWO_ROCKS.sniffSec, perLap: TWO_ROCKS.lapEnrage.perLap,
  roarEvery: 20, roarRadius: 10, roarFear: 3, tailCd: 6, breathCd: 10, swatCd: 2, burnSec: 6,
  dragOut: 25, dragSpeed: TWO_ROCKS.adds.dragSpeed, repos: TWO_ROCKS.adds.count, waves: TWO_ROCKS.adds.waves,
  hit: 40, engagedFor: 30, calmFor: 90,
};

const segPoint = (px, pz, ax, az, bx, bz) => {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
  return [ax + vx * t, az + vz * t];
};
function say(enc, g, text, t = 2.6) { g.thought = { text, t }; enc.lastThought = text; }

// rock / otherRock: [x, z]. opts.hp overrides TWO_ROCKS.hp (tests).
export function createTwoRocks(w, { rock, otherRock, hp } = {}) {
  const g = makeMonster(w, MONSTER.boss_grubb, { x: rock[0], z: rock[1], level: TWO_ROCKS.level, rank: 'boss', hp: hp ?? TWO_ROCKS.hp });
  Object.assign(g, { ai: 'scripted', basic: null, abilities: [], speed: GRUBB.walk, grubb: true, hpFloor: g.maxHp * 0.5, scale: 1, aggroR: 0 });
  const enc = {
    grubb: g.id, rock: { x: rock[0], z: rock[1] }, other: { x: otherRock[0], z: otherRock[1], hx: otherRock[0], hz: otherRock[1] },
    phase: 1, leg: 1, sniffT: 0, laps: 0, lapMult: 1, touched: { rock: true, other: false },
    roarT: GRUBB.roarEvery, tailT: GRUBB.tailCd, breathT: GRUBB.breathCd * 0.6, swatT: 0, hitAt: -999, pokeT: 0,
    tauntT: 0, tauntBy: null, evading: false, repos: [], wave: 0, waveT: 0, repoKills: 0, calmT: 0, wins: 0, resets: 0, evades: 0, lastThought: '',
  };
  say(enc, g, 'NICE ROCK');
  return enc;
}
export const grubbOf = (w, enc) => C.byId(w, enc.grubb);
export const engaged = (w, enc) => w.t - enc.hitAt < GRUBB.engagedFor;
export function distOffPath(enc, x, z) { const [px, pz] = segPoint(x, z, enc.rock.x, enc.rock.z, enc.other.hx, enc.other.hz); return Math.hypot(x - px, z - pz); }
export function repossessors(w, enc) { return enc.repos.map(id => C.byId(w, id)).filter(e => e && e.alive); }
const dmgNow = enc => GRUBB.hit * enc.lapMult;

// What the encounter frame shows: Grubb's real health, and in phase 2 how far Other Rock has been dragged
// and how many Repossessors are still to come (alive now plus the waves not yet spawned).
export function encounterStatus(w, enc) {
  const g = grubbOf(w, enc);
  if (!g) return null;
  const hpPct = 100 * g.hp / g.maxHp;
  const perWave = GRUBB.repos / GRUBB.waves;
  const alive = repossessors(w, enc);
  const dragged = enc.phase === 2 ? Math.hypot(enc.other.x - enc.other.hx, enc.other.z - enc.other.hz) : 0;
  return {
    phase: enc.phase, hp: Math.round(g.hp), maxHp: g.maxHp, hpPct,
    hpLabel: hpPct >= 1 || hpPct <= 0 ? `${Math.round(hpPct)}%` : '<1%',
    laps: enc.laps, lapBonus: Math.round(GRUBB.perLap * 100 * enc.laps), evading: !!enc.evading, calm: enc.calmT > 0,
    dragged, dragOut: GRUBB.dragOut, dragPct: Math.min(100, 100 * dragged / GRUBB.dragOut),
    reposAlive: alive.length, pulling: alive.filter(r => r.holding).length, reposTotal: GRUBB.repos,
    reposLeft: enc.phase === 2 ? alive.length + Math.max(0, GRUBB.waves - enc.wave) * perWave : enc.phase === 1 ? GRUBB.repos : 0,
    wave: enc.wave, waves: GRUBB.waves,
  };
}
const players = (w, g) => w.entities.filter(o => o.alive && o.team !== g.team && !o.isMonster && C.canSee(g, o));

// Called with the renderer events of the last step (fight.js w.fx).
export function noteEvents(enc, w, fx, hooks = {}) {
  for (const ev of fx) {
    if (ev.type === 'dmg' && ev.id === enc.grubb && enc.phase === 1) {
      const src = C.byId(w, ev.src);
      if (src && !src.isMonster) {
        enc.hitAt = w.t;
        const g = grubbOf(w, enc);
        if (g && w.t > enc.pokeT && !enc.evading) { enc.pokeT = w.t + 6; say(enc, g, 'STOP POKING'); }
      }
    }
    if (ev.type === 'death' && enc.repos.includes(ev.id)) { enc.repoKills++; hooks.onRepoKill?.(ev); }
  }
}

function walkTo(w, g, x, z, speed, dt, move) {
  const d = Math.hypot(x - g.x, z - g.z);
  if (d < 0.05) return true;
  g.face = Math.atan2(x - g.x, z - g.z);
  const s = Math.min(d, speed * dt);
  move(g, (x - g.x) / d * s, (z - g.z) / d * s);
  return d <= speed * dt + 0.05;
}

function resetEncounter(w, enc, g, why) {
  for (const id of enc.repos) { const r = C.byId(w, id); if (r && r.alive) { r.alive = false; r.despawn = true; } }
  enc.repos = []; enc.wave = 0;
  enc.other.x = enc.other.hx; enc.other.z = enc.other.hz;
  g.hp = g.maxHp; g.team = TEAM.monsters; g.hpFloor = g.maxHp * 0.5; g.cc = {}; g.autoTarget = null;
  enc.phase = 1; enc.laps = 0; enc.lapMult = 1; enc.evading = false; enc.hitAt = -999; enc.resets++;
  enc.result = why;
  say(enc, g, why === 'rock_lost' ? 'ROCK?' : 'HM.', 3);
}

function spawnWave(w, enc, hooks) {
  const def = MONSTER.repossessor;
  const dx = enc.other.hx - enc.rock.x, dz = enc.other.hz - enc.rock.z, l = Math.hypot(dx, dz) || 1;
  const ux = dx / l, uz = dz / l;
  for (let i = 0; i < GRUBB.repos / GRUBB.waves; i++) {
    const side = i % 2 ? 1 : -1;
    const x = enc.other.hx + ux * 9 - uz * side * 4, z = enc.other.hz + uz * 9 + ux * side * 4;
    const r = makeMonster(w, def, { x, z, level: def.levels[0] + (i % 2) });
    Object.assign(r, { ai: 'scripted', repo: true, holding: false, home: [x, z] });
    enc.repos.push(r.id);
    hooks.onSpawn?.(r);
  }
  enc.wave++;
  enc.waveT = 15;
  w.fx.push({ type: 'text', id: enc.grubb, text: `REPOSSESSORS! (wave ${enc.wave})`, x: enc.other.x, z: enc.other.z });
}

// One step of the encounter. move(e, dx, dz) is the caller's collision-aware mover.
export function stepTwoRocks(enc, w, dt, move, hooks = {}) {
  const g = grubbOf(w, enc);
  if (!g) return;
  if (!g.alive) { g.alive = true; g.hp = Math.max(1, g.hp); }              // never dies, whatever happens
  if (g.thought) { g.thought.t -= dt; if (g.thought.t <= 0) g.thought = null; }
  enc.calmT = Math.max(0, enc.calmT - dt);

  // ---------------- evading: immune, back to the path at full health, phase 1 again
  if (enc.evading) {
    g.state = 'evade';
    const [px, pz] = segPoint(g.x, g.z, enc.rock.x, enc.rock.z, enc.other.hx, enc.other.hz);
    g.hp = Math.min(g.maxHp, g.hp + g.maxHp * 0.25 * dt);
    if (walkTo(w, g, px, pz, GRUBB.walk * 2.5, dt, move)) {
      enc.evading = false; g.hp = g.maxHp; g.hpFloor = g.maxHp * 0.5; g.cc = {};
      g.auras = g.auras.filter(a => a.key !== 'evade');
      say(enc, g, 'MY PATH');
    }
    return;
  }

  // ---------------- phase 2: Other Rock
  if (enc.phase === 2) {
    g.state = 'fight';
    const repos = repossessors(w, enc);
    if (enc.wave < GRUBB.waves && ((enc.waveT -= dt) <= 0 || !repos.length)) spawnWave(w, enc, hooks);
    // the Repossessors go to the rock and pull while nobody controls them
    let holders = 0;
    for (const r of repos) {
      if (fleeStep(w, r, dt, move)) { r.holding = false; continue; }   // a feared Repossessor lets go and runs
      const controlled = C.isHardCC(w, r) || C.hasCC(w, r, 'root');
      const d = Math.hypot(enc.other.x - r.x, enc.other.z - r.z);
      r.holding = !controlled && d < 2.6;
      if (r.holding) holders++;
      if (!controlled && d >= 2.4) { const s = C.moveSpeed(w, r) * dt; walkTo(w, r, enc.other.x, enc.other.z, s / dt, dt, move); }
      // swing at players standing next to them (combat.js basic attack) and chain-drag the closest within 12 m
      const near = players(w, r).sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z))[0];
      r.autoTarget = near && Math.hypot(near.x - r.x, near.z - r.z) < 3 ? near.id : null;
      if (near && !controlled && (r.thinkT = (r.thinkT || 0) - dt) <= 0) { r.thinkT = 1; for (const ab of r.abilities) if (C.useAbility(w, r, ab.id, near.id).ok) break; }
    }
    if (holders) {
      const dx = enc.other.hx - enc.rock.x, dz = enc.other.hz - enc.rock.z, l = Math.hypot(dx, dz) || 1;
      const step = GRUBB.dragSpeed * holders * dt;
      enc.other.x += dx / l * step; enc.other.z += dz / l * step;
      for (const r of repos) if (r.holding) { r.x += dx / l * step; r.z += dz / l * step; }
    }
    enc.dragged = Math.hypot(enc.other.x - enc.other.hx, enc.other.z - enc.other.hz);
    if (enc.dragged >= GRUBB.dragOut) { resetEncounter(w, enc, g, 'rock_lost'); hooks.onFail?.(); return; }
    // Grubb fights the Repossessors in front of it, but never one a player has mezzed: any damage breaks a mez
    // (combat.js), and its swat used to wake every mezzed Repossessor within two seconds. Nearest one still awake.
    const tgt = repos.sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z)).find(r => !C.hasCC(w, r, 'mez'));
    if (tgt) {
      const d = Math.hypot(tgt.x - g.x, tgt.z - g.z);
      if (d > 3.2) walkTo(w, g, tgt.x, tgt.z, GRUBB.walk * 1.3, dt, move);
      else { g.face = Math.atan2(tgt.x - g.x, tgt.z - g.z); if ((enc.swatT -= dt) <= 0) { enc.swatT = 2.5; g.swing = 0.5; C.dealDamage(w, g, tgt, GRUBB.hit * 1.2, { school: 'physical', direct: true, ability: 'swat' }); } }
    }
    if (enc.wave >= GRUBB.waves && !repossessors(w, enc).length) {
      enc.phase = 'return'; say(enc, g, 'ROCK!', 3);
      w.fx.push({ type: 'text', id: g.id, text: 'OTHER ROCK SLIDES HOME', x: enc.other.x, z: enc.other.z });
    }
    return;
  }

  // ---------------- the rock slides home; Grubb sniffs it and walks on
  if (enc.phase === 'return') {
    g.state = 'walk';
    const d = Math.hypot(enc.other.hx - enc.other.x, enc.other.hz - enc.other.z);
    if (d > 0.1) { const s = Math.min(d, 4 * dt); enc.other.x += (enc.other.hx - enc.other.x) / d * s; enc.other.z += (enc.other.hz - enc.other.z) / d * s; }
    const arrived = walkTo(w, g, enc.other.hx, enc.other.hz, GRUBB.walk, dt, move);
    if (d <= 0.1 && arrived) {
      g.hp = g.maxHp; g.team = TEAM.monsters; g.hpFloor = g.maxHp * 0.5; g.cc = {}; g.autoTarget = null;
      enc.phase = 1; enc.leg = 0; enc.sniffT = GRUBB.sniff; enc.laps = 0; enc.lapMult = 1; enc.hitAt = -999;
      enc.touched = { rock: false, other: false }; enc.calmT = GRUBB.calmFor; enc.wins++; enc.result = 'won';
      say(enc, g, '*SNIFF*  OTHER ROCK', 3.5);
      hooks.onWin?.();
    }
    return;
  }

  // ---------------- phase 1: the Patrol
  const isEngaged = engaged(w, enc);
  if (!isEngaged && g.hp < g.maxHp && enc.hitAt > -999) { g.hp = g.maxHp; enc.laps = 0; enc.lapMult = 1; enc.hitAt = -999; say(enc, g, 'HM.'); }
  if (g.hp <= g.maxHp * 0.5 + 0.5) {
    enc.phase = 2; g.team = TEAM.players; g.hpFloor = 1; g.autoTarget = null; g.cc = {};
    say(enc, g, 'OTHER ROCK?', 4);
    spawnWave(w, enc, hooks);
    hooks.onPhase2?.();
    return;
  }
  if (distOffPath(enc, g.x, g.z) > GRUBB.leash) {
    enc.evading = true; enc.evades++; g.autoTarget = null; g.cc = {}; enc.tauntT = 0;
    g.auras.push({ key: 'evade', src: g.id, until: Infinity, mods: { ccImmune: true, damageTaken: 0 }, group: null, radius: 0 });
    w.fx.push({ type: 'text', id: g.id, text: 'EVADE', x: g.x, z: g.z });
    say(enc, g, 'TOO FAR FROM ROCK');
    return;
  }
  // a taunt makes it lunge at the taunter for a moment (and can drag it off the path)
  if (g.autoTarget != null) { enc.tauntBy = g.autoTarget; enc.tauntT = 3; g.autoTarget = null; }
  const speed = C.moveSpeed(w, g);
  if (enc.tauntT > 0) {
    enc.tauntT -= dt;
    const t = C.byId(w, enc.tauntBy);
    if (t && t.alive && Math.hypot(t.x - g.x, t.z - g.z) > 2.2) { g.state = 'walk'; walkTo(w, g, t.x, t.z, speed, dt, move); }
  } else if (enc.sniffT > 0) {
    enc.sniffT -= dt; g.state = 'sniff';
    if (enc.sniffT <= 0) say(enc, g, enc.laps && enc.leg === 1 ? 'ONE MORE LAP' : 'PATROL...');
  } else {
    g.state = 'walk';
    const goal = enc.leg === 0 ? enc.rock : { x: enc.other.hx, z: enc.other.hz };
    if (speed > 0 && walkTo(w, g, goal.x, goal.z, speed, dt, move)) {
      const at = enc.leg === 0 ? 'rock' : 'other';
      enc.touched[at] = true;
      enc.sniffT = GRUBB.sniff;
      say(enc, g, at === 'rock' ? 'NICE ROCK' : 'OTHER ROCK');
      if (at === 'rock' && enc.touched.other) {   // a lap: Rock -> Other Rock -> back to Rock
        enc.laps++; enc.lapMult = 1 + GRUBB.perLap * enc.laps;
        enc.touched = { rock: true, other: false };
        w.fx.push({ type: 'text', id: g.id, text: `LAP ${enc.laps}: +${Math.round(GRUBB.perLap * 100 * enc.laps)}% DAMAGE`, x: g.x, z: g.z });
        hooks.onLap?.(enc.laps);
      }
      enc.leg = 1 - enc.leg;
    }
  }
  // Swat: whoever stands in its path (except while it is calm after you saved its rock: then it steps around you)
  if (C.isHardCC(w, g)) return;
  enc.swatT -= dt; enc.tailT -= dt; enc.breathT -= dt; enc.roarT -= dt;
  const ps = players(w, g);
  const rel = o => { let a = Math.atan2(o.x - g.x, o.z - g.z) - g.face; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
  if (enc.swatT <= 0 && enc.calmT <= 0) {
    const inPath = ps.filter(o => Math.hypot(o.x - g.x, o.z - g.z) < 3.4 && rel(o) < Math.PI * 0.4);
    if (inPath.length) {
      enc.swatT = GRUBB.swatCd; g.swing = 0.5;
      for (const o of inPath) {
        C.dealDamage(w, g, o, dmgNow(enc) * 1.8, { school: 'physical', direct: true, ability: 'swat' });
        const side = Math.sign(Math.sin(Math.atan2(o.x - g.x, o.z - g.z) - g.face)) || 1;
        move(o, Math.cos(g.face) * side * 3, -Math.sin(g.face) * side * 3);
      }
      w.fx.push({ type: 'text', id: g.id, text: 'SWAT', x: g.x, z: g.z });
    }
  }
  if (!isEngaged) return;
  if (enc.tailT <= 0) {
    const behind = ps.filter(o => Math.hypot(o.x - g.x, o.z - g.z) < 5.5 && rel(o) > Math.PI * 2 / 3);
    if (behind.length) { enc.tailT = GRUBB.tailCd; for (const o of behind) C.dealDamage(w, g, o, dmgNow(enc) * 1.5, { school: 'physical', direct: true, ability: 'tail_sweep' }); w.fx.push({ type: 'arc', id: g.id, arc: 'behind', range: 5.5, x: g.x, z: g.z, face: g.face }); w.fx.push({ type: 'text', id: g.id, text: 'TAIL SWEEP', x: g.x, z: g.z }); }
  }
  if (enc.breathT <= 0) {
    enc.breathT = GRUBB.breathCd;
    for (const o of ps) if (Math.hypot(o.x - g.x, o.z - g.z) < 8 && rel(o) < Math.PI / 5) C.dealDamage(w, g, o, dmgNow(enc) * 1.4, { school: 'magic', direct: true, ability: 'fire_breath' });
    w.hazards.push({ x: g.x + Math.sin(g.face) * 4.5, z: g.z + Math.cos(g.face) * 4.5, r: 2.6, until: w.t + GRUBB.burnSec, dps: Math.round(dmgNow(enc) * 0.4), src: g.id, label: 'burning path', tick: 0.5 });
    w.fx.push({ type: 'arc', id: g.id, arc: 'front', range: 8, x: g.x, z: g.z, face: g.face, fire: true });
    w.fx.push({ type: 'text', id: g.id, text: 'FIRE BREATH', x: g.x, z: g.z });
  }
  if (enc.roarT <= 0) {
    enc.roarT = GRUBB.roarEvery; g.swing = 0.6;
    for (const o of ps) if (Math.hypot(o.x - g.x, o.z - g.z) <= GRUBB.roarRadius) C.applyCC(w, g, o, { kind: 'fear', duration: GRUBB.roarFear });
    w.fx.push({ type: 'text', id: g.id, text: 'ROAR! (fear)', x: g.x, z: g.z });
  }
}
