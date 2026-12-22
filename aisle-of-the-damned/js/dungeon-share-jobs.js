// The jobs of a dungeon (js/dungeon-quests.js) in a shared run (js/dungeon-share.js).
//
// What a player does goes to the others at once, as an event. An event can come late, twice, out of order or never, so the
// host also sends how every job stands, every second and a half and to whoever takes a seat; the others take that over
// (dq.adopt in js/dungeon-quests-run.js: what is missing happens, a wave, a wall, the pay). Whoever finds a new host, or comes
// back from a split, first hands in what they know (upload): what is done stays done, whichever half did it.
// Someone who comes for the first time sees what was done before them, and is not paid for it.
//
// On the wire, one job: [id, done, on, held by (a place, -1 nobody), x, z, found, wave, dead, roused, open, late].
import * as Cave from './cave.js';
import * as Q from './dungeon-quests.js';
import { num, list } from './dungeon-net.js';

const SETTLE = 1500;          // ms after something changed here before the host's word on that job counts: what we heard may still be on its way to them
const REACH = 8;              // m from its bearer that a thing can have been put down
const ONES = new Set(['free', 'gather', 'light', 'hunt', 'wreck']);       // jobs of several things, in any order
const keys = o => Object.keys(o || {}).filter(k => o[k]).map(Number).sort((a, b) => a - b), set = l => Object.fromEntries(l.map(k => [k, 1])), r2 = v => (v == null ? null : Math.round(v * 100) / 100);

// run(): the run we are in; post(kind, place, ...): an effect for that player (-1: the host); nameAt(place), heroAt(place): who that is, where last seen
export function createJobs(G, { run, now, post, nameAt, heroAt }) {
  const touched = new WeakMap(), bearer = new WeakMap(); let sentAt = -1e9;
  const jobs = () => G.inst?.quests || [], me = () => G.char?.name;
  const holder = (q, s = q.state) => (!s.held ? -1 : s.held === me() ? run().slot : bearer.get(q) ?? -2);
  const pack = (q, s = q.state, by = holder(q, s)) => [q.id, s.done ? 1 : 0, keys(s.on), by, r2(s.x), r2(s.z), s.found ? 1 : 0, s.wave || 0, keys(s.dead), keys(s.roused), s.open ? 1 : 0, s.late ? 1 : 0];
  const itemOf = q => q.objects.find(o => o.role === 'item'), pocketOf = q => q.objects.findIndex(o => o.pocket);

  // Where a thing can lie: on the floor, where feet can go. Too far from who had it: beside them. Nowhere: where it was found.
  function settle(q, x, z, by) {
    const f = G.floor, ok = (x, z) => { const p = Number.isFinite(x) && Number.isFinite(z) && Cave.nearest(f, num(x, f.ox, f.ox + f.w * Cave.CELL), num(z, f.oz, f.oz + f.h * Cave.CELL), 0.4, 4); return p && Cave.reached(f, f._reach ||= Cave.reach(f), ...p) ? p : null; };
    if (by && !(Math.hypot(x - by.x, z - by.z) <= REACH)) { x = by.x; z = by.z; }
    const o = itemOf(q);
    return ok(x, z) || (by && ok(by.x, by.z)) || [o.x, o.z];
  }
  // What somebody says of a job, as a state that can exist: how far it is follows from the rest.
  function unpack(q, v) {
    const on = {}, s = { have: 0, done: false, on }, goal = i => Number.isInteger(i) && q.objects[i]?.role === 'goal';
    const l = list(v[2], 12).filter(goal);
    if (q.kind === 'switch') { for (const m of q.order) { const i = q.objects.findIndex(o => o.mark === m); if (!l.includes(i)) break; on[i] = 1; } } else for (const i of l) on[i] = 1;
    if (ONES.has(q.kind) || q.kind === 'switch') s.have = keys(on).length;
    if (q.kind === 'wreck') s.roused = set(list(v[9], 12).filter(goal));
    if (q.kind === 'wave' && num(v[7], 0, 9, 0) >= 1) {
      const all = q.nids.flat(); s.dead = set(list(v[8], 40).filter(n => all.includes(n)));
      while (s.have < q.n && q.nids[s.have].every(n => s.dead[n])) s.have++;
      s.wave = Math.min(q.n, s.have + 1);
    }
    if (q.kind === 'hidden' && (v[10] || on[pocketOf(q)])) { s.open = true; on[pocketOf(q)] = 1; }
    let by = -1;
    if (itemOf(q)) {
      if (Number.isFinite(v[4]) && Number.isFinite(v[5])) [s.x, s.z] = settle(q, v[4], v[5]);
      if (v[6]) s.found = true; if (v[11]) s.late = 1;
      by = num(v[3], -2, 63, -1); s.held = by === run().slot ? me() : by >= 0 && run().roster.some(p => p.s === by) ? nameAt(by) : null; if (!s.held) by = -1;
    }
    if (v[1] || s.have >= q.n) { s.done = true; s.have = q.n; s.held = null; by = -1; }
    return { s, by };
  }
  function adopt(q, s, by, quiet) { if (by >= 0) bearer.set(q, by); G.dq?.adopt?.(q, s, { quiet }); }
  const read = v => list(v, 8).filter(Array.isArray).map(j => [Q.questOf(G.inst, typeof j[0] === 'string' ? j[0] : null), j]).filter(([q]) => q);

  // ---- the host's word
  function picture(v, quiet) {
    const R = run(), waits = q => R.msgs.some(m => (m[1] === -1 || m[1] === R.host) && (m[2] === 'js' || (m[2] === 'jb' && m[3][0]?.q === q.id)));
    const old = [];
    for (const [q, j] of read(v)) {
      const c = q.state;
      if (!quiet && (waits(q) || now() - (touched.get(q) ?? -1e9) < SETTLE)) continue;
      const { s, by } = unpack(q, j);
      if (!s.done && (c.done || (c.wave && !s.wave) || (c.open && !s.open))) { if (now() - sentAt > 2000) upload(); continue; }      // it cannot be undone: the host has not heard
      if (JSON.stringify(pack(q)) === JSON.stringify(pack(q, s, by))) continue;
      if (quiet && s.done && !c.done) old.push(q.name);
      adopt(q, s, by, quiet);
    }
    return old;
  }
  // ---- what we know, for a host who may not: after a change of host, and when we come back from a split
  function upload() {
    const R = run(), l = jobs().filter(q => q.state.have || q.state.done || q.state.wave || q.state.open || q.state.found || keys(q.state.on).length || keys(q.state.roused).length); if (!l.length) return;
    sentAt = now(); R.msgs = R.msgs.filter(m => m[2] !== 'js'); post('js', -1, l.map(q => pack(q)));
  }
  // The other half's work joins ours. s: the place of who sends it.
  function merge(from, v) {
    const R = run(); let news = false;
    for (const [q, j] of read(v)) {
      const c = q.state; if (c.done) continue;
      const { s, by } = unpack(q, j), was = JSON.stringify(pack(q)); let to = { ...c, on: { ...c.on } }, who = holder(q);
      if (s.done) { to = { ...s, on: { ...c.on, ...s.on } }; who = -1; }
      else if (ONES.has(q.kind)) { Object.assign(to.on, s.on); if (s.roused) to.roused = { ...c.roused, ...s.roused }; to.have = keys(to.on).length; to.done = to.have >= q.n; }
      else if (q.kind === 'switch') { if (s.have > c.have) to = s; }
      else if (q.kind === 'wave') { if (s.wave > (c.wave || 0)) to = s; }      // of a wave that runs here, we know best who is dead
      else if (q.kind === 'hidden') { Object.assign(to.on, s.on); if (s.open) to.open = true; }
      else if (!c.held && by === from) { to.held = s.held; to.found = true; who = from; }
      else if (!c.held && c.x == null && s.x != null) { to.x = s.x; to.z = s.z; to.found = true; }
      // their dead of a wave that never came here stay dead; what stands here goes on standing
      if (to === s || s.done) for (const n of q.kind !== 'wave' ? [] : s.done ? q.nids.flat() : keys(s.dead)) if (!R.byNid.has(n) && !R.dead.has(n)) R.dead.set(n, { at: now(), by: null });
      if (JSON.stringify(pack(q, to, who)) !== was) { adopt(q, to, who, false); news = true; }
    }
    if (news) R.full = 0;
  }
  // ---- something a groupmate did just now. It may come late, so it is not held against where they are by then: to have
  // moved a job on does no harm. What could spoil one is checked: who carries, and where it is put down.
  function hear(ev, from) {
    const q = Q.questOf(G.inst, typeof ev?.q === 'string' ? ev.q : null); if (!q) return;
    const t = ev.t, o = ev.o, theirs = q.state.held && holder(q) === from, out = { q: q.id, t };
    if (t === 'use' || t === 'rouse') { if (!Number.isInteger(o) || !q.objects[o]) return; out.o = o; }
    else if (t === 'lift') { out.by = nameAt(from); if (!q.state.held) bearer.set(q, from); }
    else if (t === 'drop') { if (!theirs) return; [out.x, out.z] = settle(q, ev.x, ev.z, heroAt(from)); }
    else if (t === 'place') { if (!theirs) return; if (ev.late) out.late = 1; }
    else if (t !== 'enter') return;                      // a death: every page sees that for itself
    if (G.questEvent?.(out, { remote: true })) touched.set(q, now());
  }
  // Somebody has left: what they carried lies where they were last seen. Everybody does this for themselves.
  function left(from) { for (const q of jobs()) if (q.state.held && holder(q) === from) down(q, heroAt(from)); }
  function down(q, h) { const [x, z] = settle(q, h?.x ?? q.state.x, h?.z ?? q.state.z); G.questEvent?.({ q: q.id, t: 'drop', x, z }, { remote: true }); touched.set(q, now()); }
  // The host looks after it: nothing is in the hands of somebody who is not here.
  function watch() { for (const q of jobs()) if (q.state.held && !run().roster.some(p => p.s === holder(q))) down(q); }

  return { out: () => jobs().map(q => pack(q)), picture, upload, merge, hear, left, watch, did(ev) { const q = Q.questOf(G.inst, ev?.q); if (q) touched.set(q, now()); } };
}
