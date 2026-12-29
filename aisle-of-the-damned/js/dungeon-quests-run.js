// Aisle of the Damned: playing the jobs of a dungeon (js/dungeon-quests.js has the jobs, their places and their state).
// What the hero holds, opening a cage, the waves, the arrow, the rewards. No DOM: main.js draws it with
// js/dungeon-quests-view.js and js/ui-dungeon-quests.js.
//
//   G.questEvent(ev, { remote })   the one way in: changes the state, then does what follows from it here
//   G.dq.onEvent = ev => ...       told of every event that began on this machine (a group sends it to the others)
//   G.dq                           begin, end, step, interactables, use, died, slow, rows, target, marks
import * as C from './combat.js';
import * as Cave from './cave.js';
import * as W from './world.js';
import * as Q from './dungeon-quests.js';

const FREE_REACH = 3, SEEN_EVERY = 0.25, PAID_KEPT = 24;
export const SWEPT = 'Every aisle swept';

export function attachDungeonQuests(G, { say, wake, lootGear, dropAt, addToBag, gainXp, queueClaim }) {
  let run = null;                            // { inst, hands, chan, seen, hit, bonus, ... } what is only this player's
  const me = () => G.char?.name || 'you', quests = () => (run && G.inst === run.inst ? run.inst.quests || [] : []);
  const mine = q => q.state.held === me(), floaty = (text, x, z) => G.fx.push({ type: 'text', id: null, text, x, z, t: G.time });
  const key = q => `${run.inst.id}:${run.inst.seed ?? run.inst.floor.seed}${run.inst.overtime ? 'o' : ''}:${q}`;
  const dq = G.dq = { onEvent: null, get slow() { return heavy() ? 0.6 : 1; } };
  const heavy = () => quests().find(q => q.kind === 'carry' && mine(q)) || null;
  const carried = () => quests().find(q => (q.kind === 'carry' || q.kind === 'return') && mine(q)) || null;
  dq.heavy = heavy;
  dq.run = () => run;

  // ---------------------------------------------------------------- coming in, going out
  dq.begin = inst => {
    run = { inst, hands: null, chan: null, seen: new Set([0]), seenT: 0, hit: G.hero.stats.dmgTaken, liftAt: 0, bonus: null, freed: [], target: null, targetT: 0, entered: G.time };
    if (inst.quests?.length) for (const q of inst.quests) say(`Dungeon job: ${q.name} - ${q.objective}.`, 'quest');
  };
  dq.end = () => { if (run) { const c = carried(); if (c) G.questEvent({ q: c.id, t: 'drop', x: G.hero.x, z: G.hero.z }); } run = null; };

  // ---------------------------------------------------------------- the state changes, and what comes of it
  G.questEvent = (ev, { remote = false } = {}) => {
    if (!run || G.inst !== run.inst) return null;
    const r = Q.applyQuestEvent(run.inst, ev); if (!r) return null;
    if (!remote) dq.onEvent?.(ev);
    react(r, ev, remote); run.targetT = 0;
    return r;
  };
  // A shared run (js/dungeon-share-jobs.js): the job stands like this now, whatever we saw of it. What we missed happens here
  // too. quiet: it stood like this before we came, so it is news to nobody and pays nothing.
  dq.adopt = (q, next, { quiet = false } = {}) => {
    if (!run || G.inst !== run.inst) return;
    const s = q.state, was = { ...s }, had = mine(q);
    for (const k of ['have', 'done', 'on', 'held', 'x', 'z', 'found', 'wave', 'dead', 'roused', 'open', 'late']) if (next[k] === undefined) delete s[k]; else s[k] = next[k];
    if (s.open && !was.open) Q.openPocket(run.inst, q.objects.find(o => o.pocket));
    for (let k = (was.wave || 0) + 1; k <= (s.wave || 0) && !s.done; k++) send(q, k);
    for (const k of Object.keys(s.roused || {})) if (!was.roused?.[k]) send(q, k);
    if (had && !mine(q) && !s.done) say(`You do not have the ${q.carry} any more.`, 'warn');
    if (s.done && !was.done && !quiet) finish(q);
    if (quiet) chest();
    run.targetT = 0;
  };
  const groupOf = (q, k) => run.inst.spawns.filter(s => s.hold === `${q.id}:${k}`);
  function send(q, k) { for (const s of groupOf(q, k)) if (!G.world.ents.some(e => e.nid === s.nid)) { const m = wake(s); m.aggroR = 26; m.quest = q.id; floaty('!', s.x, s.z); } }
  function react({ q, did, o, done }, ev, remote) {
    const n = q.n > 1 && !done ? ` ${Q.progress(q).join('/')}` : '';
    if (did === 'use') {
      if (q.kind === 'free') { run.freed.push({ q: q.id, o: o.i, x: o.x, z: o.z, t: G.time }); }
      if (o.say) say(o.say, 'quest');
      if (n) say(`${q.name}:${n}`, 'quest');
      floaty(q.kind === 'gather' ? 'Got it' : q.kind === 'free' ? 'Free' : q.kind === 'switch' ? 'Click' : o.on || 'Done', o.x, o.z);
    }
    if (did === 'wrong') {
      say('Wrong order. Everything slams shut again.', 'warn'); floaty('CLUNK', o.x, o.z);
      if (!remote && G.hero.alive) { G.hero.hp = Math.max(1, G.hero.hp - Math.round(G.hero.maxHp * 0.06)); }
    }
    if (did === 'rouse') { say(`The ${o.label.toLowerCase()} rings for help.`, 'warn'); send(q, o.i); }
    if (did === 'wave') { if (!done) { say(`${q.name}: ${q.noun} ${q.state.wave} of ${q.n}.`, 'warn'); send(q, q.state.wave); } }
    if (did === 'dead' && q.kind === 'wreck' && n) say(`${q.name}:${n}`, 'quest');
    if (did === 'hollow') say(hint(q, o), 'quest');
    if (did === 'open') { say('It sounds hollow. It sounds like a door that somebody hoped you would not find. The wall comes down.', 'loot'); floaty('CRACK', o.x, o.z); G.world.canStand && (run.inst.floor._open = null); }
    if (did === 'lift' && !remote) say(q.kind === 'carry' ? `You lift the ${q.carry}. It is heavy: you are slow, and a hit makes you drop it.` : `You have the ${q.carry}. ${cap(q.objective)}.`, 'quest');
    if (did === 'place') answer(q, o || q.objects.find(b => b.role === 'place'));
    if (done) finish(q);
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const finalBoss = () => G.world.ents.find(e => e.dungeonBoss && e.alive && e.monId === run.inst.finalBoss);
  // Something set down before a boss that is still alive: it stops, for once.
  function answer(q, place) {
    if (q.kind !== 'return') return;
    const b = finalBoss(); if (!b) return;
    b.casting = null; b.cc.stun = { until: G.world.t + 6, src: G.hero.id, slow: 0, soaked: 0 };
    b.hp = Math.max(1, b.hp - Math.round(b.maxHp * 0.08));
    say(`${b.name} stops, and looks at it.`, 'loot'); floaty('...', b.x, b.z);
  }
  // Knocked on the wrong wall: which way the music comes from.
  function hint(q, o) {
    const p = q.objects.find(b => b.pocket).pocket, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
    const way = (Math.abs(dz) > Math.abs(dx) * 0.42 ? dz < 0 ? 'north' : 'south' : '') + (Math.abs(dx) > Math.abs(dz) * 0.42 ? dx < 0 ? 'west' : 'east' : '');
    return `Solid all the way through. But you can hear a kettle, ${d < 35 ? 'close by' : d < 80 ? 'some way' : 'far off'} to the ${way}.`;
  }

  // ---------------------------------------------------------------- the pay: each player their own, once a run
  function finish(q) {
    if (run.hands?.q === q.id) run.hands = null;
    say(`Quest complete: ${q.name}. ${Q.endOf(q)}`, 'quest');
    const rw = Q.rewardOf(run.inst, G.char.level); pay(q.id, rw, 'champion'); chest();
  }
  // for whoever was there for all of them: not for somebody who came when the work was done
  function chest() {
    if (Q.allDone(run.inst) && !run.bonus && run.inst.quests.every(q => G.char.flags.dunPaid?.includes(key(q.id)))) {
      const [x, z] = Cave.nearest(run.inst.floor, G.hero.x + Math.sin(G.hero.face || 0) * 2.4, G.hero.z + Math.cos(G.hero.face || 0) * 2.4, 0.6) || [G.hero.x, G.hero.z];
      run.bonus = { x, z, opened: G.char.flags.dunPaid?.includes(key('all')) || false, t: G.time };
      say(`${SWEPT}: all ${run.inst.quests.length} jobs are done. A chest has been left for you.`, 'loot');
    }
  }
  function pay(what, { xp, gold, level }, rank) {
    const paid = G.char.flags.dunPaid ||= [], k = key(what); if (paid.includes(k)) return false;
    paid.push(k); if (paid.length > PAID_KEPT) paid.splice(0, paid.length - PAID_KEPT);
    const gain = G.char.level < W.MAX_LEVEL ? xp : 0; G.growth?.share(L => (L < W.MAX_LEVEL ? Q.rewardOf(run.inst, L).xp : 0), { beside: true }); gainXp(gain); G.char.gold += gold; queueClaim([], gold, gain);
    const it = lootGear(G.r, level, rank, G.char.cls); let where = '';
    if (it) { if (addToBag(it)) queueClaim([it]); else { dropAt([it], G.hero.x, G.hero.z); where = ' (your bag is full: it is on the floor)'; } }
    if (gain) floaty(`+${gain} XP`, G.hero.x, G.hero.z);
    say(`Paid: ${gain ? gain + ' XP and ' : ''}${gold} gold.`, 'gold'); if (it) say(`Reward: ${it.name}${where}.`, 'loot');
    G.saveLocal?.();
    return true;
  }
  function openBonus() {
    const b = run.bonus; if (!b || b.opened) return false; b.opened = true;
    const rw = Q.rewardOf(run.inst, G.char.level); pay('all', { xp: rw.xp, gold: rw.gold * 3, level: rw.level }, 'boss');
    say('The treasure chest bursts open. There is a card in it: "Every aisle. Nobody has ever done every aisle."', 'loot');
    return true;
  }

  // ---------------------------------------------------------------- what can be pressed E at
  const openAt = (q, o) => !q.state.done && !(o.role === 'goal' && q.state.on[o.i]);
  dq.interactables = out => {
    if (!run) return;
    for (const q of quests()) {
      const s = q.state, seen = o => run.seen.has(o.room);
      const add = (o, act, label, x = o.x, z = o.z) => out.push({ id: `dq:${q.id}:${act}:${o.i}`, kind: 'dq', dq: q.id, act, o: o.i, label, x, z, y: o.y || (o.small ? 1.3 : 2.1), seen: seen(o), mark: act !== 'source' });
      if (q.kind === 'carry' || q.kind === 'return') {
        if (s.done) continue;
        if (!s.held) { const o = Q.itemAt(q); if (G.time >= run.liftAt) add(o, 'lift', Q.promptOf(o), o.x, o.z); }
        else if (mine(q)) { const p = q.objects.find(o => o.role === 'place'); add(p, 'place', Q.promptOf(p)); }
        continue;
      }
      for (const o of q.objects) {
        if (!openAt(q, o) || o.nid != null) continue;
        if (o.role === 'source') add(o, 'source', Q.promptOf(o));
        else if (o.role === 'note') { if (!s.done) add(o, 'read', Q.promptOf(o)); }
        else if (q.kind === 'light' && run.hands?.q !== q.id) add(o, 'need', `${o.label} (bring a ${q.carry})`);
        else if (q.kind === 'wave' && s.wave) continue;
        else if (q.kind === 'hidden' && s.open) continue;
        else if (run.chan?.q === q.id && run.chan.o === o.i) add(o, 'use', `${o.verb}: ${Math.round(100 * chanAt())}%`);
        else add(o, 'use', Q.promptOf(o));
      }
    }
    const load = heavy();                                         // 2.55 m off: anything in reach comes before it
    if (load) out.push({ id: `dq:${load.id}:down`, kind: 'dq', dq: load.id, act: 'down', o: 0, label: `Put the ${load.carry} down`, x: G.hero.x + 2.55, z: G.hero.z, hide: true });
    if (run.bonus && !run.bonus.opened) out.push({ id: 'dq:bonus', kind: 'dq', act: 'bonus', label: `Open the chest: ${SWEPT}`, x: run.bonus.x, z: run.bonus.z, y: 1.7, seen: true, mark: true });
  };
  const chanAt = () => run.chan ? Math.min(1, (G.time - run.chan.from) / run.chan.secs) : 0;
  dq.channel = () => run?.chan ? { ...run.chan, at: chanAt() } : null;
  dq.use = it => {
    if (!run || !G.hero.alive) return false;
    if (Math.hypot(it.x - G.hero.x, it.z - G.hero.z) > FREE_REACH + 0.4) return false;
    const h = carried();
    if (it.act === 'bonus') return openBonus();
    const q = Q.questOf(run.inst, it.dq), o = q?.objects[it.o]; if (!q) return false;
    if (it.act === 'down') return dq.putDown();
    if (h && it.act === 'lift') dq.putDown();                    // one thing at a time
    else if (heavy() && it.act !== 'place') { say(`Put the ${h.carry} down first: it takes both arms.`, 'warn'); return false; }
    if (it.act === 'source') { run.hands = { q: q.id, carry: q.carry, left: Q.CARRY_SECS }; say(`You have a ${q.carry}. It lasts about a minute.`, 'quest'); run.targetT = 0; return true; }
    if (it.act === 'need') { say(`You need a ${q.carry} for that. There is one to be had from the ${q.objects.find(b => b.role === 'source').label.toLowerCase()}.`, 'warn'); return false; }
    if (it.act === 'read') { q.state.read = true; run.note = { q: q.id, title: o.label, text: q.hint, t: G.time }; say(`${o.label}: ${q.hint}`, 'quest'); run.targetT = 0; return true; }
    if (it.act === 'lift') return !!G.questEvent({ q: q.id, t: 'lift', by: me() });
    if (it.act === 'place') return !!G.questEvent({ q: q.id, t: 'place', ...(q.kind === 'return' && !finalBoss() ? { late: 1 } : {}) });
    if (o.channel) { if (run.chan) return false; run.chan = { q: q.id, o: o.i, from: G.time, secs: o.channel, x: G.hero.x, z: G.hero.z, taken: G.hero.stats.dmgTaken }; return true; }
    return !!G.questEvent({ q: q.id, t: 'use', o: o.i });
  };
  // Put down what is carried, on purpose or not. A skill or an attack puts it down too (game.js G.cast, G.attack); x, z: where a leap began.
  dq.putDown = (why = '', x = G.hero.x, z = G.hero.z) => {
    const q = carried(); if (!q) return false;
    run.liftAt = G.time + 0.8;
    G.questEvent({ q: q.id, t: 'drop', x: +x.toFixed(2), z: +z.toFixed(2) });
    if (why) say(why.replace('{}', q.carry), 'warn');
    return true;
  };

  // ---------------------------------------------------------------- every step
  dq.step = dt => {
    if (!run || G.mode !== 'dungeon' || G.inst !== run.inst) return;
    const h = G.hero, f = run.inst.floor, hit = h.stats.dmgTaken > run.hit; run.hit = h.stats.dmgTaken;
    if ((run.seenT -= dt) <= 0) { run.seenT = SEEN_EVERY; look(f, h); }
    if (run.chan) {
      const c = run.chan;
      if (!h.alive || h.stats.dmgTaken > c.taken || h.casting || Math.hypot(h.x - c.x, h.z - c.z) > 0.35) { run.chan = null; say('You lose your grip.', 'warn'); }
      else if (chanAt() >= 1) { run.chan = null; G.questEvent({ q: c.q, t: 'use', o: c.o }); }
    }
    const load = heavy();
    if (load) { h.autoTarget = null; if (hit) dq.putDown('You are hit, and you drop the {}.'); }
    if (!h.alive) dq.putDown();
    if (run.hands) {
      if (!G.inCombat()) run.hands.left -= dt;                  // a fight on the way does not count against it
      if (run.hands.left <= 0) { say(`Your ${run.hands.carry} is spent. Go back for another.`, 'warn'); run.hands = null; run.targetT = 0; }
    }
    for (const q of quests()) if (!q.state.done) {
      if (q.kind === 'wreck') for (const o of q.objects) if (!q.state.on[o.i] && !q.state.roused?.[o.i]) { const m = ent(o.nid); if (m && m.hp < m.maxHp) G.questEvent({ q: q.id, t: 'rouse', o: o.i }); }
      if (q.kind === 'hidden' && q.state.open) { const p = q.objects.find(o => o.pocket).pocket; if (Math.hypot(h.x - p.x, h.z - p.z) < p.r * 0.72) G.questEvent({ q: q.id, t: 'enter' }); }
    }
  };
  const ent = nid => G.world.ents.find(e => e.nid === nid && e.alive);
  function look(f, h) {
    const n = Cave.roomAt(f, h.x, h.z); if (n && Math.hypot(h.x - n.cx, h.z - n.cz) < n.r * 1.05) run.seen.add(n.i);
    for (const m of f.rooms) if (!run.seen.has(m.i) && Math.hypot(h.x - m.cx, h.z - m.cz) < m.r + 7 && Cave.sight(f, h.x, h.z, m.px ?? m.cx, m.pz ?? m.cz)) run.seen.add(m.i);
  }
  dq.died = e => { if (run && e.nid != null) for (const q of quests()) if (G.questEvent({ q: q.id, t: 'dead', nid: e.nid })) break; };

  // ---------------------------------------------------------------- the way there (the quest arrow)
  // The nearest open objective in a room you have seen, along the real path. Nothing known: the nearest room on the way to one.
  dq.target = () => {
    if (!run || G.mode !== 'dungeon') return null;
    if (G.time < run.targetT && run.target?.from === G.inst) return run.target.t;
    run.targetT = G.time + 0.4; run.target = { from: G.inst, t: findTarget() };
    return run.target.t;
  };
  function findTarget() {
    const f = run.inst.floor, h = G.hero, open = quests().filter(q => !q.state.done), pin = G.char.flags.dunPin;
    const want = run.hands ? open.filter(q => q.id === run.hands.q) : carried() ? [carried()] : pin && open.some(q => q.id === pin) ? open.filter(q => q.id === pin) : open;
    if (!open.length) return run.bonus && !run.bonus.opened ? leg(f, h, run.bonus.x, run.bonus.z, SWEPT, 'Open your chest') : null;
    const list = want.flatMap(q => Q.objectives(q, run.hands?.q).map(o => { const m = o.nid != null && ent(o.nid); return { q, o, x: m ? m.x : o.x, z: m ? m.z : o.z, room: o.pocket && q.state.open ? -1 : o.room }; }));
    if (!list.length) return null;
    const near = list.filter(t => t.room < 0 || run.seen.has(t.room)).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)).slice(0, 3);
    if (near.length) return near.map(t => leg(f, h, t.x, t.z, t.q.name, t.o.label, t.q.id)).sort((a, b) => a.d - b.d)[0];
    // rooms by hops from here; walk back from the nearest that holds something to the first one not yet seen
    const from = Cave.roomAt(f, h.x, h.z).i, prev = new Map([[from, null]]), q = [from];
    while (q.length) { const a = q.shift(); for (const l of f.links) for (const [m, n] of [[l.a, l.b], [l.b, l.a]]) if (m === a && !prev.has(n)) { prev.set(n, a); q.push(n); } }
    for (const r of prev.keys()) { const t = list.find(b => b.room === r); if (!t) continue;
      let go = r; for (let n = r; n != null; n = prev.get(n)) if (!run.seen.has(n)) go = n;
      const m = f.rooms[go]; return { ...leg(f, h, m.px ?? m.cx, m.pz ?? m.cz, t.q.name, 'Unexplored rooms', t.q.id), kind: 'explore' }; }
    return null;
  }
  function leg(f, h, x, z, quest, label, id = null) {
    const path = Cave.findPath(f, h.x, h.z, x, z); let d = 0, px = h.x, pz = h.z; for (const [a, b] of path) { d += Math.hypot(a - px, b - pz); px = a; pz = b; }
    const first = path.find(p => Math.hypot(p[0] - h.x, p[1] - h.z) > 0.8) || path.at(-1);
    return { x: first[0], z: first[1], gx: x, gz: z, d, quest, label, questId: id, kind: 'dungeon' };
  }

  // ---------------------------------------------------------------- for the panels and the view
  dq.quests = quests;
  dq.rows = () => quests().map(q => ({ id: q.id, name: q.name, giver: q.giver, story: q.story, kind: q.kind, done: q.state.done, pinned: G.char.flags.dunPin === q.id, text: q.state.done ? 'Done' : Q.line(q, run.hands?.q), count: q.n > 1 && !q.state.done ? Q.progress(q).join('/') : '', end: Q.endOf(q), hint: q.state.read && !q.state.done ? q.hint : '' }));
  dq.pin = id => { if (!quests().some(q => q.id === id)) return false; if (G.char.flags.dunPin === id) delete G.char.flags.dunPin; else G.char.flags.dunPin = id; if (run) run.targetT = 0; return true; };
  dq.hands = () => run?.hands || null;
  dq.carried = carried;
  dq.bonus = () => run?.bonus || null;
  dq.seen = () => run?.seen || new Set();
  dq.mine = mine;
  /** For the maps (js/ui-cave-map.js): the things of the jobs in rooms you have seen, what still wants doing and what is done. */
  dq.marks = () => {
    if (!run || G.inst !== run.inst) return [];
    const out = [], add = (q, o, done, known) => { if (known || run.seen.has(o.room)) { const m = !done && o.nid != null && ent(o.nid); out.push({ x: m ? m.x : o.x, z: m ? m.z : o.z, done, quest: q.id }); } };
    for (const q of quests()) {
      const s = q.state; for (const o of Q.objectives(q, run.hands?.q)) add(q, o, false, (o.role === 'item' && s.found) || (o.pocket && s.open));      // (what was found and put down stays on the map, wherever it lies)
      for (const o of q.objects) if (o.role === 'place' ? s.done : o.role === 'goal' && s.on[o.i] && (q.kind !== 'hidden' || o.pocket)) add(q, o.pocket ? { ...o, x: o.pocket.x, z: o.pocket.z } : o, true);
    }
    return out.filter((m, i) => !m.done || !out.some((b, j) => j !== i && !b.done && Math.hypot(b.x - m.x, b.z - m.z) < 1));
  };
}
