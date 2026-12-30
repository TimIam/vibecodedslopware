#!/usr/bin/env node
// Aisle of the Damned: 1v1 duel simulator and class-rule checker.
//   node aisle-of-the-damned/tools/duel-sim.mjs [--n 200] [--seed 1] [--quiet] [--md] [--pair a,b]
//   node aisle-of-the-damned/tools/duel-sim.mjs --trace butcher,mender,3   (one duel, event log)
// Runs N duels for every class pair with scripted AIs, prints the win-rate matrix and the
// time-to-kill, then asserts the class rules. Exits 1 if any assert fails.
import {
  createWorld, spawnFighter, spawnMonster, step, useAbility, canUse, byId, dist, hasCC, isHardCC,
  isImmobile, drLevel, applyCC, dealDamage, canSee, cooldownLeft, moveSpeed, findAbility, CLASSES, CC_RULES,
} from '../js/combat.js';
import { CLASS_IDS, ccKindsOf, hiddenVersion, MAX_LEVEL } from '../js/classes.js';
import { rng as makeRng } from '../js/rng.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +opt('n', 200);
const SEED = +opt('seed', 1);
const QUIET = args.includes('--quiet');
const MD = args.includes('--md');
const PAIR = opt('pair', null);
const DT = 0.1;
const TIME_LIMIT = 120;

const TANKS = CLASS_IDS.filter(id => CLASSES[id].roles.includes('tank'));
const HEALERS = ['mender', 'greeter'];
const MELEE = id => CLASSES[id].roles.includes('melee');

// ------------------------------------------------------------------ AI

function brainFor(me, rand) {
  return { next: 0, react: 0.2 + rand() * 0.35, sloppy: rand() * 0.15, rand };
}

function steer(w, me, foe, mode) {
  if (!foe) { me.move = null; return; }
  const dx = foe.x - me.x, dy = foe.y - me.y, d = Math.hypot(dx, dy) || 1;
  if (mode === 'toward') { me.move = { x: dx / d, y: dy / d }; return; }
  if (mode === 'away') {
    let ax = -dx / d, ay = -dy / d;
    const R = w.arenaRadius, r = Math.hypot(me.x, me.y);
    if (r > R - 8) {
      // Near the wall: run along it (circle kite) instead of into it.
      const tx = -me.y / r, ty = me.x / r, s = tx * ax + ty * ay >= 0 ? 1 : -1;
      const inward = (R - r) / 8;
      ax = tx * s * (1 - inward * 0.3) + ax * inward * 0.3; ay = ty * s * (1 - inward * 0.3) + ay * inward * 0.3;
      // Bias slightly inward so we never pin to the edge.
      ax -= (me.x / r) * 0.35; ay -= (me.y / r) * 0.35;
    }
    me.move = { x: ax, y: ay }; return;
  }
  me.move = null;
}

function makeCtx(w, me, foe, brain) {
  const visible = foe && canSee(me, foe);
  const d = foe ? dist(me, foe) : 99;
  const ctx = {
    w, me, foe, visible, d,
    hp: me.hp / me.maxHp, fhp: foe ? foe.hp / foe.maxHp : 0,
    foeMelee: foe ? MELEE(foe.classId) : false,
    ready: id => canUse(w, me, id, foe && foe.id).ok,
    readySelf: id => canUse(w, me, id, me.id).ok,
    use(id, tid) {
      const target = tid ?? (foe && foe.id);
      const ab = me.abilities.find(a => a.id === id);
      if (ab && ab.cast) me.move = null;
      return useAbility(w, me, id, target).ok;
    },
    cc: (e, k) => hasCC(w, e, k),
    immobile: e => isImmobile(w, e),
    hard: e => isHardCC(w, e),
    dr: (e, k) => drLevel(w, e, k),
    has: (e, key) => e.auras.some(a => a.key === key && a.src === me.id),
    toward: () => steer(w, me, foe, 'toward'),
    away: () => steer(w, me, foe, 'away'),
    hold: () => { me.move = null; },
    pet: me.petId ? byId(w, me.petId) : null,
    rand: brain.rand,
    // Would a cast of this length finish before a melee foe reaches us?
    safeCast(secs) {
      if (!foe || !ctx.foeMelee || isImmobile(w, foe)) return true;
      const sp = moveSpeed(w, foe);
      return sp <= 0 || (d - 3) / sp > secs + 0.2;
    },
  };
  return ctx;
}

// Each AI runs once per reaction tick. Return value ignored. It sets me.move and uses skills.
const AI = {
  bouncer(c) {
    if (!c.visible) return c.hold();
    if (c.foe.casting && c.d <= 3 && c.ready('shield_bash')) c.use('shield_bash');
    if (c.hp < 0.5 && c.ready('hold_the_line')) c.use('hold_the_line');
    if (c.d > 6 && c.ready('bum_rush')) c.use('bum_rush');
    if (c.d <= 14 && !c.cc(c.foe, 'snare') && c.ready('velvet_rope')) c.use('velvet_rope');
    if (c.d <= 3 && c.ready('shield_bash')) c.use('shield_bash');
    c.d > 2.2 ? c.toward() : c.hold();
  },
  butcher(c) {
    if (!c.visible) return c.hold();
    if (c.d > 6 && c.ready('rush_the_counter')) c.use('rush_the_counter');
    if (c.d <= 3.5) {
      if (!c.cc(c.foe, 'snare') && c.ready('hamstring_hook')) c.use('hamstring_hook');
      if (c.ready('overtime_frenzy')) c.use('overtime_frenzy');
      if (c.ready('prime_cut')) c.use('prime_cut');
      if (!c.has(c.foe, 'tenderize') && c.ready('tenderize')) c.use('tenderize');
      if (c.d <= 4.5 && c.ready('grind')) c.use('grind');
    }
    c.d > 2.4 ? c.toward() : c.hold();
  },
  shift_lead(c) {
    if (!c.me.auras.some(a => a.group === 'chant')) c.use(c.hp < 0.6 ? 'chant_safety_first' : 'chant_pep_talk');
    if (c.hp < 0.4 && !c.me.auras.some(a => a.key === 'chant_safety')) c.use('chant_safety_first');
    if (!c.visible) return c.hold();
    if ((c.foe.casting || (c.d > 8 && !c.cc(c.me, 'root'))) && c.ready('mandatory_meeting')) c.use('mandatory_meeting');
    if (c.hp < 0.45 && (c.d > 6 || c.hard(c.foe)) && c.ready('pep_rally')) { c.use('pep_rally', c.me.id); return; }
    if (c.d <= 3.5) {
      if (!c.cc(c.foe, 'snare') && c.ready('write_up')) c.use('write_up');
      if (c.ready('lead_by_example')) c.use('lead_by_example');
    }
    c.d > 2.2 ? c.toward() : c.hold();
  },
  shoplifter(c) {
    const me = c.me;
    if (!me.stealthed && c.readySelf('five_finger_discount')) c.use('five_finger_discount', me.id);
    if (me.stealthed) {
      // The stealth versions: close the gap (Just Looking, Cut in Line), slip the poison in, then the opener.
      if (c.visible && c.d > 6 && c.readySelf('dodge_the_clerk')) c.use('dodge_the_clerk', me.id);
      if (c.visible && c.d > 6 && c.ready('lost_in_the_crowd')) c.use('lost_in_the_crowd');
      else if (c.d <= 3 && !c.has(c.foe, 'expired_goods') && me.res.cur >= 55 && c.ready('expired_goods')) c.use('expired_goods');
      else if (c.d <= 3.8 && c.dr(c.foe, 'stun') < 2 && c.ready('sucker_punch')) { c.use('sucker_punch'); }
      else if (c.d <= 2.8 && c.ready('backstab')) c.use('backstab');
      c.d > 3 ? c.toward() : c.hold();
      return;
    }
    if (c.hp < 0.35 && c.readySelf('lost_in_the_crowd')) { c.use('lost_in_the_crowd', me.id); return; }
    if ((c.hp < 0.8 || c.foeMelee) && c.d < 4 && !c.hard(c.foe) && !c.foe.classId?.match(/hexer|auditor/) && c.readySelf('dodge_the_clerk')) c.use('dodge_the_clerk', me.id);
    if (!c.visible) return c.hold();
    if (c.d <= 3) {
      // Spend the stun window on Garrote; poison when they are up and about.
      if (c.ready('backstab')) c.use('backstab');
      // Express Jab: to stop a cast, or to hold them for the Garrote that is about to be ready.
      if (!c.hard(c.foe) && c.dr(c.foe, 'stun') < 2 && (c.foe.casting || cooldownLeft(c.w, me, 'backstab') < 1.4 && me.res.cur >= 55) && c.ready('sucker_punch')) c.use('sucker_punch');
      if (!c.hard(c.foe) && !c.has(c.foe, 'expired_goods') && c.ready('expired_goods')) c.use('expired_goods');
    }
    c.d > 2.2 ? c.toward() : c.hold();
  },
  stocker(c) {
    if (!c.visible) return c.hold();
    const threat = c.foeMelee && !c.immobile(c.foe);
    if (threat && c.d < 5 && c.readySelf('back_stock')) c.use('back_stock', c.me.id);
    if (c.foeMelee && c.d < 15 && !c.cc(c.foe, 'snare') && c.ready('wet_floor')) c.use('wet_floor');
    if (c.d <= 25 && c.readySelf('crate_turret')) c.use('crate_turret', c.me.id);
    if (c.d <= 25 && c.readySelf('restock')) c.use('restock', c.me.id);
    if (threat && c.d < 10 && !(c.cc(c.foe, 'snare') && c.d > 7)) return c.away();
    if (c.d > 24) return c.toward();
    if (c.ready('pallet_drop')) { c.use('pallet_drop'); return; }
    if (c.safeCast(1.0) && c.ready('case_throw')) { c.use('case_throw'); return; }
    if (!c.foeMelee && c.d > 18) return c.toward();
    c.hold();
  },
  hexer(c) {
    if (!c.visible) return c.hold();
    const threat = c.foeMelee && !c.immobile(c.foe);
    if (threat && c.d < 4.5 && c.readySelf('return_policy')) c.use('return_policy', c.me.id);
    if (c.foeMelee && c.d < 14 && !c.cc(c.foe, 'snare') && c.ready('shrinkflation')) c.use('shrinkflation');
    if (!c.has(c.foe, 'price_gouge') && c.ready('price_gouge')) c.use('price_gouge');
    if (!c.has(c.foe, 'late_fee') && c.ready('late_fee')) c.use('late_fee');
    if (c.ready('fine_print')) c.use('fine_print');
    if (threat && c.d < 11) return c.away();
    if (c.d > 25) return c.toward();
    if (c.safeCast(2.0) && c.ready('final_notice')) { c.use('final_notice'); return; }
    c.hold();
  },
  auditor(c) {
    if (!c.visible) return c.hold();
    if (c.foe.casting && c.ready('objection')) c.use('objection');
    const mezzed = c.cc(c.foe, 'mez');
    const threat = c.foeMelee && !c.immobile(c.foe);
    if (threat && c.d < 9 && c.ready('glazed_over')) c.use('glazed_over');
    if (threat && c.d < 4.5 && c.readySelf('paper_trail')) c.use('paper_trail', c.me.id);
    if (c.foe.petId) {
      const pet = byId(c.w, c.foe.petId);
      if (pet && pet.alive && dist(pet, c.foe) < 6 && c.ready('quarterly_review')) { c.use('quarterly_review'); return; }
    }
    if (mezzed) {
      // Walk away from a sleeping melee, then open with the big bill.
      if (c.foeMelee && c.d < 24) return c.away();
      if (c.safeCast(2.0) && c.ready('itemized_bill')) { c.use('itemized_bill'); return; }
      return c.hold();
    }
    // A DoT would wake our own mez, so only dot melee while the mez is on cooldown.
    const mezSoon = c.foeMelee && cooldownLeft(c.w, c.me, 'glazed_over') < 8;
    if (!mezSoon && !c.has(c.foe, 'compound_interest') && c.ready('compound_interest')) c.use('compound_interest');
    if (threat && c.d < 11) return c.away();
    if (c.d > 25) return c.toward();
    if (c.safeCast(2.0) && c.ready('itemized_bill')) { c.use('itemized_bill'); return; }
    if (c.foeMelee && !c.immobile(c.foe) && c.d < 16) return c.away();
    c.hold();
  },
  mender(c) {
    const me = c.me;
    if ((c.hard(me) || (c.foeMelee && (c.cc(me, 'root') || c.cc(me, 'snare')) && c.d < 8)) && c.hp < 0.75 && c.readySelf('sanitize')) c.use('sanitize', me.id);
    if (c.hp < 0.85 && c.readySelf('quick_bite')) c.use('quick_bite', me.id);
    if (c.hp < 0.9 && !me.auras.some(a => a.key === 'slow_cooker') && c.readySelf('slow_cooker')) c.use('slow_cooker', me.id);
    if (!c.visible) {
      if (c.hp < 0.9 && c.readySelf('snack_break')) { c.use('snack_break', me.id); return; }
      return c.hold();
    }
    const threat = c.foeMelee && !c.immobile(c.foe);
    if (threat && c.d < 12 && c.dr(c.foe, 'root') < 3 && c.ready('sticky_floor')) c.use('sticky_floor');
    const safe = c.safeCast(2.0) && !(c.foeMelee && c.d < 4);
    if (c.hp < 0.7 && safe && c.readySelf('snack_break')) { c.use('snack_break', me.id); return; }
    if (c.foeMelee && !c.immobile(c.foe) && c.d < 13) return c.away();
    if (c.foeMelee && c.immobile(c.foe) && c.d < 8) return c.away();
    if (c.d > 17) return c.toward();
    c.hold();
  },
  greeter(c) {
    const me = c.me;
    if (c.hard(me) && c.readySelf('store_credit')) c.use('store_credit', me.id);
    const wantSpeed = c.visible && c.foeMelee && c.d < 18 && !c.immobile(c.foe);
    const song = wantSpeed ? 'song_express_lane' : 'song_free_samples';
    const key = wantSpeed ? 'song_speed' : 'song_regen';
    if (!me.auras.some(a => a.key === key) && c.readySelf(song)) c.use(song, me.id);
    if (c.hp < 0.8 && c.readySelf('have_a_nice_day')) c.use('have_a_nice_day', me.id);
    if (!c.visible) return c.hold();
    const threat = c.foeMelee && !c.immobile(c.foe);
    if (threat && c.d < 10 && c.dr(c.foe, 'root') < 3 && c.ready('welcome_mat')) c.use('welcome_mat');
    else if (threat && c.d < 6 && c.ready('hold_music')) c.use('hold_music');
    // Against ranged: lull them and sing yourself back up.
    else if (!c.foeMelee && c.hp < 0.6 && c.ready('hold_music')) c.use('hold_music');
    if (c.cc(c.foe, 'mez')) { me.autoTarget = null; return c.foeMelee && c.d < 20 ? c.away() : c.hold(); }
    if (threat && c.d < 11) return c.away();
    if (c.d > 15) return c.toward();
    c.hold();
  },
  wrangler(c) {
    const me = c.me;
    const pet = c.pet && c.pet.alive ? c.pet : null;
    if (!pet && c.readySelf('call_the_cart')) {
      if (!(c.visible && c.foeMelee && c.d < 8)) { c.use('call_the_cart', me.id); return; }
    }
    if (!c.visible) return c.hold();
    if (pet) {
      if (pet.hp / pet.maxHp < 0.45 && (c.d > 8 || !c.foeMelee) && c.readySelf('oil_the_wheels')) { c.use('oil_the_wheels', pet.id); return; }
      if (c.ready('sic_em')) c.use('sic_em');
      if (dist(pet, c.foe) < 4 && c.readySelf('cart_frenzy')) c.use('cart_frenzy', pet.id);
      if (c.hp < 0.7 && c.readySelf('buddy_system')) c.use('buddy_system', me.id);
    }
    if (c.foeMelee && c.d < 14 && !c.cc(c.foe, 'snare') && c.ready('lasso')) c.use('lasso');
    if (c.foeMelee && !c.immobile(c.foe) && c.d < 10) return c.away();
    if (c.d > 19) return c.toward();
    c.hold();
  },
};

// ------------------------------------------------------------------ duels

function duel(a, b, seed, trace = false) {
  const r = makeRng(seed * 7919 + 17);
  const w = createWorld({ seed, arenaRadius: 40, log: trace });
  const sep = 22 + r() * 12, ang = r() * Math.PI * 2;
  const gear = () => 0.8 + r() * 0.4; // gear and level spread in open-world PvP
  const A = spawnFighter(w, a, { team: 1, x: Math.cos(ang) * sep / 2, y: Math.sin(ang) * sep / 2, stealthed: true, power: gear(), toughness: gear() });
  const B = spawnFighter(w, b, { team: 2, x: -Math.cos(ang) * sep / 2, y: -Math.sin(ang) * sep / 2, stealthed: true, power: gear(), toughness: gear() });
  const brains = new Map([[A.id, brainFor(A, r)], [B.id, brainFor(B, r)]]);
  const pairs = [[A, B], [B, A]];
  while (w.t < TIME_LIMIT && A.alive && B.alive) {
    for (const [me, foe] of pairs) {
      const br = brains.get(me.id);
      if (w.t < br.next) continue;
      br.next = w.t + br.react * (0.7 + r() * 0.6);
      if (r() < br.sloppy) continue; // a fumbled reaction
      me.autoTarget = canSee(me, foe) ? foe.id : null;
      if (me.casting) continue; // committed to the cast
      AI[me.classId](makeCtx(w, me, foe, br));
    }
    step(w, DT);
  }
  const winner = A.alive && !B.alive ? 'A' : B.alive && !A.alive ? 'B' : 'draw';
  if (trace) {
    const nm = id => (id === A.id ? 'A:' + a : id === B.id ? 'B:' + b : id == null ? '-' : 'pet' + id);
    for (const e of w.events) console.log(e.t.toFixed(1).padStart(6), e.type.padEnd(10), nm(e.src ?? e.tgt), e.ability || e.kind || '', e.tgt != null && e.src != null ? '-> ' + nm(e.tgt) : '', e.amount ?? e.dur ?? e.why ?? '');
    console.log('winner', winner, 't', w.t.toFixed(1), 'hp', Math.round(A.hp), Math.round(B.hp));
  }
  return { winner, t: w.t };
}

function runMatrix() {
  const res = {};
  for (const a of CLASS_IDS) res[a] = {};
  let ids = CLASS_IDS;
  for (let i = 0; i < ids.length; i++) for (let j = i; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    if (PAIR && !(PAIR === a + ',' + b || PAIR === b + ',' + a)) continue;
    let wa = 0, wb = 0, dr = 0, ttk = 0;
    for (let k = 0; k < N; k++) {
      // Alternate sides so first-mover quirks cancel.
      const swap = k % 2 === 1;
      const o = duel(swap ? b : a, swap ? a : b, SEED * 100003 + i * 1009 + j * 97 + k);
      const aWon = (o.winner === 'A' && !swap) || (o.winner === 'B' && swap);
      const bWon = (o.winner === 'B' && !swap) || (o.winner === 'A' && swap);
      if (aWon) wa++; else if (bWon) wb++; else dr++;
      if (o.winner !== 'draw') ttk += o.t;
    }
    const dec = wa + wb;
    const cell = (w, l) => ({ wins: w, losses: l, draws: dr, n: N, rate: w / N, ttk: dec ? ttk / dec : null });
    res[a][b] = cell(wa, wb);
    if (a !== b) res[b][a] = cell(wb, wa);
    else res[a][a] = { wins: wa, losses: wb, draws: dr, n: N, rate: wa / N, ttk: dec ? ttk / dec : null };
  }
  return res;
}

// ------------------------------------------------------------------ rule checks

const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); return ok; };

function staticChecks() {
  const need = {
    bouncer: ['snare', 'stun'], butcher: ['snare'], shift_lead: ['snare'],
    shoplifter: ['stun'], auditor: ['mez', 'silence'], mender: ['root'], greeter: ['root', 'mez'],
    stocker: ['snare'], hexer: ['snare'], wrangler: ['stun', 'snare'],
  };
  for (const id of CLASS_IDS) {
    const c = CLASSES[id], kinds = ccKindsOf(id);
    check(c.abilities.length === 6, `${id}: has ${c.abilities.length} skills, want 6`);
    check(!!c.basic, `${id}: no basic attack`);
    for (const k of need[id] || []) check(kinds.includes(k), `${id}: missing CC kind ${k}`);
    const branches = Object.values(c.talents);
    check(branches.length === 3 && branches.every(b => b.length >= 5), `${id}: talents must be 3 branches of 5+`);
    const unlocks = c.abilities.map(a => a.unlock);
    check(unlocks.every(u => u >= 1 && u <= MAX_LEVEL), `${id}: unlock levels must be 1-${MAX_LEVEL}`);
    check(unlocks.includes(1), `${id}: needs a skill at level 1`);
    check(Math.max(...unlocks) >= 20, `${id}: last skill should unlock at 20+`);
    check(['cloth', 'leather', 'mail', 'plate'].includes(c.armor), `${id}: bad armor ${c.armor}`);
    check(Array.isArray(c.stats) && c.stats.length > 0 && c.weapons && c.weapons.main_hand, `${id}: needs stats and weapon slots`);
  }
  for (const t of TANKS) {
    check(ccKindsOf(t).includes('snare'), `tank ${t} must have a snare`);
    check(!ccKindsOf(t).includes('root'), `tank ${t} must not have a root`);
  }
  for (const h of HEALERS) check(ccKindsOf(h).includes('root'), `support ${h} must have a root`);
  check(TANKS.length === 3, `expected 3 tanks/warriors, got ${TANKS.join(',')}`);
  check(!!CLASSES.greeter.weapons.instrument, 'greeter must have an instrument slot');
  check(CLASSES.greeter.abilities.filter(a => a.id.startsWith('song_')).every(a => a.requiresSlot === 'instrument'),
    'greeter songs must require the instrument slot');
}

function ccRuleChecks() {
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  // DR: 10 s mez on a player -> 10, 5, 2.5, immune; resets 15 s after the last application.
  {
    const w = createWorld({ seed: 3 });
    const src = spawnFighter(w, 'auditor', { team: 1 });
    const tgt = spawnFighter(w, 'butcher', { team: 2, x: 5 });
    const mez = { kind: 'mez', duration: 10 };
    const got = [];
    for (let i = 0; i < 4; i++) { got.push(applyCC(w, src, tgt, mez)); step(w, 0.5); }
    check(near(got[0], 10) && near(got[1], 5) && near(got[2], 2.5) && got[3] === 0,
      `DR sequence for a 10 s PvP mez should be 10/5/2.5/immune, got ${got.map(v => v.toFixed(2)).join('/')}`);
    // Still immune 14 s after the last landed application...
    while (w.t < 1.0 + 14) step(w, 0.5);
    check(applyCC(w, src, tgt, mez) === 0, 'target should still be DR-immune 14 s after the last application');
    while (w.t < 1.0 + 15.6) step(w, 0.5);
    check(near(applyCC(w, src, tgt, mez), 10), 'DR should reset to full 15 s after the last application');
  }
  // DR is per category: a stun right after three mezzes is full length.
  {
    const w = createWorld({ seed: 4 });
    const src = spawnFighter(w, 'auditor', { team: 1 }), tgt = spawnFighter(w, 'hexer', { team: 2, x: 5 });
    for (let i = 0; i < 3; i++) applyCC(w, src, tgt, { kind: 'mez', duration: 4 });
    check(near(applyCC(w, src, tgt, { kind: 'stun', duration: 3 }), 3), 'DR must be tracked per CC category');
  }
  // Monsters: CC lasts 2.5x.
  {
    const w = createWorld({ seed: 5 });
    const src = spawnFighter(w, 'mender', { team: 1 });
    const mob = spawnMonster(w, { name: 'Giant Rat', hp: 800, armor: 'leather', speed: 5, basic: { damage: 20, range: 2.5, interval: 2, school: 'physical' } }, { x: 5 });
    const pc = spawnFighter(w, 'butcher', { team: 2, x: -5 });
    check(near(applyCC(w, src, mob, { kind: 'root', duration: 8 }), 20), 'root on a monster should last 2.5x (20 s)');
    check(near(applyCC(w, src, pc, { kind: 'root', duration: 8 }), 8), 'root on a player should last the base 8 s');
    const monsterMez = spawnMonster(w, { name: 'Slime', hp: 500, armor: 'cloth', speed: 4, basic: null }, { x: 8 });
    check(near(applyCC(w, src, monsterMez, { kind: 'mez', duration: 10 }), 25), 'a 10 s mez on a monster should be 25 s');
  }
  // Breaks: mez on any damage, root only past the threshold, stun never.
  {
    const w = createWorld({ seed: 6 });
    const src = spawnFighter(w, 'hexer', { team: 1 });
    const tgt = spawnFighter(w, 'bouncer', { team: 2, x: 3 });
    applyCC(w, src, tgt, { kind: 'mez', duration: 6 });
    dealDamage(w, src, tgt, 5, { school: 'magic' });
    check(!hasCC(w, tgt, 'mez'), 'mez must break on any damage');
    applyCC(w, src, tgt, { kind: 'root', duration: 6 });
    dealDamage(w, src, tgt, 20, { school: 'magic' });
    check(hasCC(w, tgt, 'root'), 'root must survive a small hit');
    for (let i = 0; i < 12; i++) dealDamage(w, src, tgt, 30, { school: 'magic' });
    check(!hasCC(w, tgt, 'root'), 'root must break after soaking enough damage');
    applyCC(w, src, tgt, { kind: 'stun', duration: 3 });
    for (let i = 0; i < 5; i++) dealDamage(w, src, tgt, 30, { school: 'magic' });
    check(hasCC(w, tgt, 'stun'), 'stun must not break on damage');
  }
  // Stealth: invisible beyond detection range, opener only from stealth.
  {
    const w = createWorld({ seed: 7 });
    const rogue = spawnFighter(w, 'shoplifter', { team: 1, x: 0, stealthed: true });
    const v = spawnFighter(w, 'mender', { team: 2, x: 10 });
    check(!canSee(v, rogue), 'stealthed shoplifter must be invisible at 10 m');
    check(!canUse(w, v, 'sticky_floor', rogue.id).ok, 'cannot target a stealthed enemy');
    rogue.x = 7;
    check(useAbility(w, rogue, 'sucker_punch', v.id).ok && hasCC(w, v, 'stun') && !rogue.stealthed, 'Sucker Punch opener should stun and break stealth');
    check(findAbility(rogue, 'sucker_punch').name === 'Express Jab' && cooldownLeft(w, rogue, 'sucker_punch') > 0, 'out of stealth the key is Express Jab, on the same cooldown');
    // every skill but the one that enters stealth has two versions
    for (const ab of CLASSES.shoplifter.abilities) check((hiddenVersion(ab) !== ab) === (ab.id !== 'five_finger_discount'), ab.id + ' must have a stealth and an open version');
  }
  // Fear: its own DR category, the target can't act and runs away from the source, 2.5x on monsters,
  // breaks only after soaking a share of max HP.
  {
    check(CC_RULES.kinds.includes('fear'), 'fear must be a CC kind');
    const w = createWorld({ seed: 9 });
    const src = spawnFighter(w, 'hexer', { team: 1, x: 0 });
    const tgt = spawnFighter(w, 'butcher', { team: 2, x: 4 });
    for (let i = 0; i < 3; i++) applyCC(w, src, tgt, { kind: 'mez', duration: 2 });
    check(near(applyCC(w, src, tgt, { kind: 'fear', duration: 4 }), 4), 'fear must have its own DR category (full after three mezzes)');
    check(isHardCC(w, tgt) && !useAbility(w, tgt, tgt.abilities[0].id, src.id).ok, 'a feared fighter cannot act');
    const x0 = tgt.x;
    step(w, 1);
    check(tgt.x > x0 + 1, `a feared fighter runs away from the source (x ${x0} -> ${tgt.x.toFixed(2)})`);
    dealDamage(w, src, tgt, 5, { school: 'magic' });
    check(hasCC(w, tgt, 'fear'), 'fear survives a small hit');
    for (let i = 0; i < 20 && hasCC(w, tgt, 'fear'); i++) dealDamage(w, src, tgt, 60, { school: 'magic' });
    check(!hasCC(w, tgt, 'fear'), 'fear breaks after soaking enough damage');
    const got = [];
    const t2 = spawnFighter(w, 'mender', { team: 2, x: -6 });
    for (let i = 0; i < 4; i++) { got.push(applyCC(w, src, t2, { kind: 'fear', duration: 8 })); }
    check(near(got[0], 8) && near(got[1], 4) && near(got[2], 2) && got[3] === 0, `fear DR 8/4/2/immune, got ${got.map(v => v.toFixed(2)).join('/')}`);
    const mob = spawnMonster(w, { name: 'Giant Rat', hp: 800, armor: 'leather', speed: 5, basic: { damage: 20, range: 2.5, interval: 2, school: 'physical' } }, { x: 12 });
    check(near(applyCC(w, src, mob, { kind: 'fear', duration: 3 }), 7.5), 'a 3 s fear on a monster lasts 7.5 s');
  }
  // Greeter without an instrument cannot sing; level gating.
  {
    const w = createWorld({ seed: 8 });
    const g = spawnFighter(w, 'greeter', { team: 1, slots: { main_hand: true } });
    check(canUse(w, g, 'song_free_samples', g.id).reason === 'needs instrument', 'songs need an instrument equipped');
    const g2 = spawnFighter(w, 'greeter', { team: 1 });
    check(canUse(w, g2, 'song_free_samples', g2.id).ok, 'greeter with an instrument can sing');
    const low = spawnFighter(w, 'mender', { team: 1, level: 1 });
    check(low.abilities.length === 1 && low.maxHp < CLASSES.mender.hp, 'level 1 mender should know one skill and have less HP');
  }
}

// ------------------------------------------------------------------ main

const TRACE = opt('trace', null);
if (TRACE) { const [a, b, s] = TRACE.split(','); duel(a, b, +(s || 1), true); process.exit(0); }
staticChecks();
ccRuleChecks();
const t0 = Date.now();
const M = runMatrix();
const secs = ((Date.now() - t0) / 1000).toFixed(1);

const short = { bouncer: 'BOU', butcher: 'BUT', shift_lead: 'SHL', shoplifter: 'SHP', stocker: 'STK', hexer: 'HEX', auditor: 'AUD', mender: 'MEN', greeter: 'GRE', wrangler: 'WRA' };
const pct = v => (v == null ? '  -' : String(Math.round(v * 100)).padStart(3));

function printMatrix() {
  const ids = CLASS_IDS;
  if (MD) {
    console.log('| row beats col | ' + ids.map(i => short[i]).join(' | ') + ' | avg |');
    console.log('|---|' + ids.map(() => '---:').join('|') + '|---:|');
  } else {
    console.log('\nWin rate % (row vs column; draws count as not-a-win). ' + N + ' duels per pair, ' + TIME_LIMIT + ' s limit.');
    console.log('      ' + ids.map(i => short[i].padStart(4)).join('') + '   avg');
  }
  for (const a of ids) {
    const cells = ids.map(b => M[a][b] ? M[a][b].rate : null);
    const others = ids.filter(b => b !== a && M[a][b]);
    const avg = others.length ? others.reduce((s, b) => s + M[a][b].rate, 0) / others.length : null;
    if (MD) console.log(`| ${CLASSES[a].name} | ` + cells.map(v => pct(v).trim()).join(' | ') + ` | ${pct(avg).trim()} |`);
    else console.log(short[a].padEnd(6) + cells.map(v => pct(v).padStart(4)).join('') + '  ' + pct(avg));
  }
  if (MD) {
    console.log('\n| draws % | ' + ids.map(i => short[i]).join(' | ') + ' |');
    console.log('|---|' + ids.map(() => '---:').join('|') + '|');
    for (const a of ids) console.log(`| ${CLASSES[a].name} | ` + ids.map(b => (M[a][b] ? Math.round(M[a][b].draws / N * 100) : '-')).join(' | ') + ' |');
    console.log('\n| TTK s | ' + ids.map(i => short[i]).join(' | ') + ' |');
    console.log('|---|' + ids.map(() => '---:').join('|') + '|');
    for (const a of ids) console.log(`| ${CLASSES[a].name} | ` + ids.map(b => (M[a][b] && M[a][b].ttk != null ? Math.round(M[a][b].ttk) : '-')).join(' | ') + ' |');
  }
  if (!MD) {
    console.log('\nDraw % (timeouts):');
    for (const a of ids) console.log(short[a].padEnd(6) + ids.map(b => M[a][b] ? pct(M[a][b].draws / N).padStart(4) : '   -').join(''));
    console.log('\nMean time-to-kill of decisive duels (s):');
    for (const a of ids) console.log(short[a].padEnd(6) + ids.map(b => (M[a][b] && M[a][b].ttk != null ? String(Math.round(M[a][b].ttk)) : '-').padStart(4)).join(''));
  }
}

if (!QUIET || MD) printMatrix();

if (!PAIR) {
  // Tanks must not reliably solo a kiting healer.
  for (const t of TANKS) for (const h of HEALERS) {
    const c = M[t][h];
    check(c.rate < 0.35, `${t} vs ${h}: tank wins ${(c.rate * 100).toFixed(0)}%, must be < 35%`);
  }
  // No sweeps outside the intended tank-vs-healer stalemates.
  const exempt = (a, b) => (TANKS.includes(a) && HEALERS.includes(b)) || (TANKS.includes(b) && HEALERS.includes(a));
  for (const a of CLASS_IDS) for (const b of CLASS_IDS) {
    if (a === b || exempt(a, b)) continue;
    const c = M[a][b];
    check(c.wins < c.n, `${a} vs ${b}: ${a} wins every duel (${c.wins}/${c.n})`);
  }
}

console.log(`\n${CLASS_IDS.length} classes, ${N} duels per pair, ${secs}s.`);
if (failures.length) {
  console.log(`\nFAIL (${failures.length}):`);
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
console.log('All class and CC rules pass.');
