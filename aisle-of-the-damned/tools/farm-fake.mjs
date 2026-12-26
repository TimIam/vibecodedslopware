// A small farm server for tests and screenshots (tools/farm-play.test.mjs, tools/farm-shots.mjs), never part of the
// game: it answers as docs/FARMING.md says, by js/farming.js, with a bag of its own and a clock you can move.
//   const S = createFake({ G, Net, grid: [18, 14] }); S.plug();      G.farmNet, G.farmClock and G.syncServer are its own
//   S.tick(ms)   S.give(id, n)   S.fail = 'lost' | 'lostAfter' | 'slow' (the next call only; S.fails = n for more)
import * as I from '../js/items.js';
import * as Farm from '../js/farming.js';
import { rng } from '../js/rng.js';
const HOUR = 3600e3, STACK = I.STACK_MAX.mat || I.STACK_MAX.good;

export function createFake({ G, Net, grid = [18, 14], online = true, now = 1.8e12, skew = 0, seed = 3 }) {
  const r = rng(seed), S = { grid, now, skew, online, plots: [], animals: [], bag: new Array(25).fill(null), skill: null, calls: [], fail: null, fails: 0, open: 0, most: 0, delay: 0 };
  let seq = 100;
  const no = (status, why) => { throw Object.assign(new Error(why), { status }); };
  const row = it => it && ({ id: it.id, kind: 'material', def: it.def, qty: it.qty, rarity: 'common', slot: S.bag.indexOf(it), container: 'bag' });
  const add = (def, qty) => {
    let left = qty, at = null;
    for (const s of S.bag) if (left && s?.def === def && s.qty < STACK) { const n = Math.min(left, STACK - s.qty); s.qty += n; left -= n; at = s; }
    while (left) { const k = S.bag.indexOf(null); if (k < 0) no(409, 'your bag is full'); const n = Math.min(left, STACK); at = S.bag[k] = { id: ++seq, def, qty: n }; left -= n; }
    return { def, qty, item: row(at) };
  };
  const take = def => { const s = S.bag.filter(x => x?.def === def).sort((a, b) => a.qty - b.qty)[0]; if (!s) no(409, 'you have none of that'); if (!--s.qty) S.bag[S.bag.indexOf(s)] = null; };
  const plot = (kind, slot) => S.plots.find(p => p.kind === kind && p.slot === slot);
  const state = (extra = {}) => { const cap = Farm.yardCap(S.grid); return { now: S.now, yard: { property: 'bld_test', grid: [...S.grid], ...cap }, plots: S.plots.map(p => ({ ...p, resting: !Farm.inYard(cap, p.kind, p.slot) })), animals: S.animals.map(a => ({ ...a })), ...extra }; };
  const up = req => { const u = S.skill < 300 && S.skill < req + 60; if (u) S.skill++; return { skill: S.skill, skill_up: u }; };
  const need = (kind, slot) => { if (S.skill == null) no(409, 'learn farming first'); if (!Farm.inYard(Farm.yardCap(S.grid), kind, slot)) no(409, 'beyond your yard'); return plot(kind, slot); };
  const ops = {
    farmState: () => state(),
    farmPlant(kind, slot, item) {
      const w = Farm.PLANTS[item]; if (need(kind, slot)) no(409, 'something grows there'); if (!w || Farm.plotKind(w) !== kind) no(400, 'that does not go there'); if (S.skill < w.req) no(409, `needs farming ${w.req}`);
      take(item); S.plots.push({ kind, slot, crop: w.crop, planted_at: S.now, ready_at: S.now + Farm.growMs(w), grown: false, watered: false, compost: false }); return state();
    },
    farmWater(kind, slot) { const p = need(kind, slot) || no(404, 'nothing there'); if (p.watered) no(409, 'already watered'); if (p.ready_at <= S.now) no(409, 'it is ripe'); p.ready_at = Farm.wateredReady(p, S.now); p.watered = true; return state(); },
    farmCompost(kind, slot) { const p = need(kind, slot) || no(404, 'nothing there'); if (p.compost) no(409, 'already has compost'); take('farm_compost'); p.compost = true; return state(); },
    farmHarvest(kind, slot) {
      const p = need(kind, slot) || no(404, 'nothing there'), P = Farm.PLANT_OF[p.crop]; if (p.ready_at > S.now) no(409, 'not ripe yet');
      const keep = S.bag.map(x => x && { ...x }); let got; try { got = Farm.harvestOf(p, r).map(g => add(g.id, g.qty)); } catch (e) { S.bag = keep; throw e; }
      if (kind === 'tree') Object.assign(p, { grown: true, planted_at: S.now, ready_at: S.now + Farm.regrowMs(P), watered: false, compost: false }); else S.plots.splice(S.plots.indexOf(p), 1);
      return state({ got, ...up(P.req) });
    },
    farmUproot(kind, slot) { const p = need(kind, slot) || no(404, 'nothing there'); S.plots.splice(S.plots.indexOf(p), 1); return state(); },
  };
  S.net = { ...Net, isOnline: () => S.online, trustClient: () => true, itemFromNet: i => i && ({ ...I.makeMat(i.def, i.qty), uid: 'n' + i.id, netId: i.id }), claimLoot: async its => { for (const i of its) add(i.id, i.qty || 1); return { ok: true, data: {} }; } };
  for (const [k, f] of Object.entries(ops)) S.net[k] = async (...a) => {
    S.calls.push([k, ...a]); S.most = Math.max(S.most, ++S.open);
    try {
      await new Promise(res => { setTimeout(res, S.delay); });
      const fail = S.fail; if (fail && k !== 'farmState' && --S.fails <= 0) S.fail = null;
      if (S.dead || (fail === 'lost' && k !== 'farmState')) return { ok: false, error: 'Failed to fetch', status: null };
      if (fail === 'slow' && k !== 'farmState') return { ok: false, error: '429 you are going too fast', status: 429 };
      const data = f(...a);
      return fail === 'lostAfter' && k !== 'farmState' ? { ok: false, error: 'Failed to fetch', status: null } : { ok: true, data };
    } catch (e) { return { ok: false, error: `${e.status || ''} ${e.message}`.trim(), status: e.status || null }; } finally { S.open--; }
  };
  S.tick = ms => { S.now += ms; };
  S.give = (id, n = 1) => { add(id, n); return S.sync(); };
  S.syncs = 0;
  S.sync = async () => { if (S.dead) return { ok: false }; S.syncs++; G.char.bag.slots = S.bag.map(x => x && S.net.itemFromNet(row(x))); if (S.skill != null) G.char.prof.secondary.farming = S.skill; return { ok: true, replaced: true }; };
  S.learn = (n = 0) => { S.skill = n; if (!G.char.prof.known.includes('farming')) G.char.prof.known.push('farming'); G.char.prof.secondary.farming = n; };
  S.grow = (kind, slot, crop, t, o = {}) => { const P = Farm.PLANT_OF[crop], span = o.grown ? Farm.regrowMs(P) : Farm.growMs(P); S.plots.push({ kind, slot, crop, planted_at: S.now - span * t, ready_at: S.now + span * (1 - t), grown: false, watered: false, compost: false, ...o }); };
  S.beast = (kind, o = {}) => S.animals.push({ id: ++seq, kind, name: Farm.FARM.animals[kind].name, state: 'yard', slot: S.animals.length, fed_until: S.now + 5 * HOUR, ready_at: S.now + HOUR, ...o });
  S.plug = () => { G.farmNet = S.net; G.farmClock = () => S.now + S.skew; G.syncServer = S.sync; G.farmPause = 0; return S; };
  return S;
}
