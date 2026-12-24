// Aisle of the Damned: what you do on your farm (docs/FARMING.md). No DOM, no three.js: js/ui-farm.js shows it and
// js/farm-view.js draws it. The rules are js/farming.js; the server (or js/net.js offline) holds the farm itself.
//
//   G.farm                       the last answer of any farm call (farm_state's shape), or null: nobody has said yet
//   G.farmNow()                  the server's present time in ms: what every clock on the farm runs on
//   G.farmCall(name, ...args)    'plant' / 'farmPlant' / 'farm_plant', args after the character -> { ok, reason?, data?, got? }
//   G.farmLoad()                 ask how the farm stands
//   G.farmPlot(kind, slot)       everything about one plot: see below
//   G.farmAct(kind, slot, act?)  do the obvious thing there, or this one
//   G.farmAll(what, item?)       'harvest' | 'water' | 'compost' | 'plant', one call after another (G.farmRun is how far it is)
//   G.farmPick                   the seed picker: { kind, slot, sel } while you choose what goes in
import * as Net from './online.js';
import * as I from './items.js';
import * as W from './world.js';
import * as Bag from './bag.js';
import * as Craft from './crafting.js';
import { retryable } from './corpse-run.js';
import { FARM, PLANTS, PLANT_OF, plotKind, plotState, growMs, yardLayout, inYard, isFeed } from './farming.js';

const PLOT_OPS = new Set(['plant', 'water', 'compost', 'harvest', 'uproot']), PET_OPS = new Set(['house', 'feed', 'collect', 'rename', 'release']);
const nameOf = id => I.MATERIALS[id]?.name || id, cap = s => s[0].toUpperCase() + s.slice(1);
const plotAt = (farm, kind, slot) => farm?.plots?.find(p => p.kind === kind && p.slot === slot) || null;
const sleep = ms => new Promise(r => { setTimeout(r, ms); });
/** A wait in plain words: 'less than a minute', '12 minutes', '1 hour 20 minutes', '1 day 2 hours'. */
export function waitWords(ms) {
  const m = Math.ceil(ms / 60e3), n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (ms < 60e3) return 'less than a minute';
  if (m < 60) return n(m, 'minute');
  if (m < 1440) return n(Math.floor(m / 60), 'hour') + (m % 60 ? ' ' + n(m % 60, 'minute') : '');
  const h = Math.ceil(m / 60);
  return n(Math.floor(h / 24), 'day') + (h % 24 ? ' ' + n(h % 24, 'hour') : '');
}
/** What a plant is called while it stands there: a tree by its fruit ('Apple tree'), the rest by what they give. */
export const plantName = crop => { const p = PLANT_OF[crop]; return p?.kind === 'tree' ? nameOf(p.item).replace(/ Sapling$/, ' tree') : nameOf(crop); };

// What the server says when it will not (net.js and the SQL word it for a log), in words for a player.
const REFUSALS = [
  [/bag.*full|no room|free bag slot/i, 'Bag is full.'],
  [/learn farming/i, 'Learn Farming first (the Farm page of Professions).'],
  [/not ripe|not ready/i, 'Not ripe yet. It knows.'],
  [/already watered|watered it already/i, 'It has had its water.'],
  [/too fast|slow down/i, 'One thing at a time.'],
  [/beyond|resting|no such (plot|bed|tree)/i, 'Your yard has no room for that one right now.'],
];
const plain = r => {
  const s = String(r.error || r.skipped || 'no answer').replace(/^\d{3}\s*/, '');
  return REFUSALS.find(([re]) => re.test(s))?.[1] || cap(s).replace(/([^.!?])$/, '$1.');
};

export function attachFarm(G, { say, addToBag, dropAt, putAway, flushClaim, workXp, storyEvt = () => {}, heldRoom = () => 0, settled = () => null }) {
  Object.assign(G, { farm: null, farmPick: null, farmRun: null, farmError: null });
  const net = () => G.farmNet || Net;                       // G.farmNet: a stand-in for the tests (tools/farm-fake.mjs), never set by the game
  const clock = () => (G.farmClock ? G.farmClock() : Date.now());
  const skill = () => G.char.prof.secondary.farming || 0, knows = () => Craft.knows(G.char.prof, 'farming');
  const holds = id => G.char.bag.slots.reduce((n, s) => n + (s?.type === 'mat' && s.id === id ? s.qty || 1 : 0), 0);
  const fits = list => { const b = Bag.cloneBag(G.char.bag); return list.every(([id, n]) => Bag.addItem(b, I.makeMat(id, n))) && Bag.freeSlots(b) >= heldRoom(); };

  // ---- the server's clock. An answer is on its way for a moment, so what it says is never ahead of the server: the
  // latest of them is the best guess, and nothing here looks ripe before it is.
  let off = null;
  G.farmNow = () => clock() + (off || 0);
  const setClock = now => { const o = now - clock(); off = off == null || Math.abs(o - off) > 5000 ? o : Math.max(o, off); };

  // ---- answers
  let ripe = new Set(), watched = new Map(), owner = null;     // ripe: what was ripe already; watched: plot -> the ready_at we wait for
  const keyOf = p => p.kind + ':' + p.slot, tag = p => `${keyOf(p)}:${p.crop}:${p.planted_at}`;
  function store(data) {
    if (!data?.plots || (G.farm && data.now < G.farm.now)) return;       // an older answer that came late
    const { got, skill: s, skill_up, item, ...farm } = data;
    G.farm = farm; G.farmError = null; G.farmRev = (G.farmRev || 0) + 1;
    if (s != null) G.char.prof.secondary.farming = s;
    if (Number.isFinite(data.now)) setClock(data.now);
    const now = G.farmNow(), next = new Map();
    for (const p of farm.plots) if (!p.resting) { const t = tag(p); if (p.ready_at > now) next.set(t, p); else if (watched.has(t)) next.set(t, p); else ripe.add(t); }
    watched = next;
  }
  // what a call gave: the server has it in its own bag already, ours follows. Its row names the whole stack.
  function stow(got, online) {
    const s = G.char.bag.slots;
    for (const g of got) {
      const row = g.item ? net().itemFromNet?.(g.item) : null, k = row ? s.findIndex(x => x?.netId === row.netId) : -1, at = g.item?.slot;
      if (k >= 0 && (online || s[k].qty + g.qty <= Bag.STACK)) s[k].qty = online ? row.qty : s[k].qty + g.qty;
      else if (k < 0 && row && Number.isInteger(at) && at < s.length && !s[at]) s[at] = { ...row, qty: online ? row.qty : g.qty };
      else { const it = I.makeMat(g.def, g.qty); if (!addToBag(it) && !online) dropAt([it], G.hero.x, G.hero.z); }
    }
  }
  const spends = (op, args) => (op === 'plant' ? args[2] : op === 'compost' ? 'farm_compost' : op === 'catch' ? 'livestock_lead' : op === 'feed' ? args[1] : null);
  // Why not, before anybody is asked: { reason, say } or null. The server holds the same rules.
  function refusal(op, args) {
    const no = (reason, words) => ({ reason, words }), f = G.farm, [kind, slot, item] = args;
    if (PLOT_OPS.has(op)) {
      const p = plotAt(f, kind, slot), st = p && plotState(p, G.farmNow());
      if (!knows()) return no('learn Farming first', 'Learn Farming first (the Farm page of Professions).');
      if (f?.yard && !inYard(f.yard, kind, slot)) return no('no room', 'Your yard has no room for that one right now.');
      if (op === 'plant') {
        const w = PLANTS[item];
        if (!w || plotKind(w) !== kind) return no('cannot go there', w ? (kind === 'tree' ? 'That hole wants a sapling.' : 'A sapling wants a tree hole, not a bed.') : 'That will not grow, however kindly you ask.');
        if (p) return no('taken', `${plantName(p.crop)} is already growing there.`);
        if (skill() < w.req) return no(`needs Farming ${w.req}`, `${nameOf(item)} needs Farming ${w.req}. You have ${skill()}.`);
      } else if (!p) return no('nothing there', 'Nothing is planted there.');
      else if (p.resting) return no('resting', 'It is resting until you have a bigger yard.');
      else if (op === 'water' && st.ready) return no('ripe', 'It is ripe. Pick it.');
      else if (op === 'water' && p.watered) return no('watered', 'It has had its water.');
      else if (op === 'compost' && p.compost) return no('compost', 'It has had its compost.');
      else if (op === 'harvest' && !st.ready) return no('not ripe', `Not ripe yet: ${waitWords(st.left)} to go.`);
      else if (op === 'harvest') {
        const P = PLANT_OF[p.crop], most = FARM.yield[P.kind === 'tree' ? 'fruit' : P.kind][1] + (p.compost ? FARM.compostBonus : 0);
        if (Bag.freeSlots(G.char.bag) < (FARM.seedBack[P.kind] ? 2 : 1) || !fits([[P.gives, most], ...(FARM.seedBack[P.kind] ? [[P.item, 1]] : [])])) return no('bag full', 'Bag is full.');
      }
    }
    const cost = spends(op, args);
    if (cost && !holds(cost)) return no('none left', op === 'catch' ? 'You need a Livestock Lead. Any supplier has them.' : `You have no ${nameOf(cost)}.`);
    if (op === 'feed' && !isFeed(item ?? args[1])) return no('not feed', 'It looks at that, then at you. Hay, roots or crops.');
    return null;
  }
  // the line for the log
  function words(op, args, was, got, d) {
    const [kind, slot, item] = args, p = plotAt(G.farm, kind, slot), left = p && waitWords(p.ready_at - G.farmNow());
    const list = got.map(g => `${g.qty} ${nameOf(g.def)}`).join(' and '), up = d.skill_up ? ` (farming ${skill()})` : '';
    switch (op) {
      case 'plant': return `Planted ${/^sapling_/.test(item) ? 'an'.slice(0, /^[aeiou]/i.test(nameOf(item)) ? 2 : 1) + ' ' : ''}${nameOf(item)}.${p ? ` ${kind === 'tree' ? 'First fruit' : 'Ripe'} in ${left}.` : ''}`;
      case 'water': return `Watered.${p ? ` ${cap(left)} left.` : ''}`;
      case 'compost': return `Dug in the compost: ${FARM.compostBonus} more when you pick it.`;
      case 'harvest': return `${kind === 'tree' ? 'Picked' : 'Harvested'} ${list || plantName(was?.crop)}${up}.`;
      case 'uproot': return `Out it comes. The ${kind === 'tree' ? 'hole' : 'bed'} is empty.`;
      case 'collect': return list ? `${cap(list)}${up}.` : null;
      default: return null;                                       // the animals speak for themselves (js/livestock.js)
    }
  }

  // ---- one call. Every plot and every animal has one at a time; a second one meanwhile is let go without a word.
  const busy = new Set(); let loading = null;
  G.farmBusy = (kind, slot) => (kind == null ? busy.size > 0 : busy.has(kind + ':' + slot));
  G.farmLoad = () => (loading ||= load().finally(() => { loading = null; }));
  async function load() {
    const who = G.char, n = net();
    if (typeof n.farmState !== 'function') return { ok: false, reason: 'no farm' };
    const r = await n.farmState();
    if (G.char !== who) return { ok: false, reason: 'another character' };
    if (r.ok) { store(r.data); return { ok: true, data: r.data }; }
    G.farmError = retryable(r) ? 'No word from your yard. Looking again in a moment.' : plain(r); G.farmRev = (G.farmRev || 0) + 1;
    return { ok: false, reason: r.error || r.skipped || 'no answer', silent: retryable(r) };
  }
  // No answer: it may have been done all the same. What does the yard look like?
  function happened(op, [kind, slot, item], was) {
    const p = plotAt(G.farm, kind, slot);
    if (op === 'plant') return !!p && p.crop === PLANTS[item]?.crop;
    if (op === 'water') return !!p?.watered;
    if (op === 'compost') return !!p?.compost;
    if (op === 'harvest') return !!was && (kind === 'bed' ? !p || p.planted_at !== was.planted_at : !!p && p.ready_at > was.ready_at);
    return op === 'uproot' && !p;
  }
  G.farmCall = (name, ...args) => call(String(name).replace(/^farm_?/, '').toLowerCase(), args);
  async function call(op, args, { quiet = false, sync = true } = {}) {
    if (op === 'state') return G.farmLoad();
    const n = net(), fn = n['farm' + cap(op)], who = G.char, tell = m => { if (m) say(m, 'warn'); };
    if (typeof fn !== 'function' || !who) return { ok: false, reason: 'no farm' };
    const key = PLOT_OPS.has(op) ? args[0] + ':' + args[1] : PET_OPS.has(op) ? 'animal:' + args[0] : op;
    if (busy.has(key)) return { ok: false, reason: 'busy', busy: true };
    const why = refusal(op, args);
    if (why) { tell(why.words); return { ok: false, reason: why.reason }; }
    const cost = spends(op, args), online = n.isOnline();
    busy.add(key); G.farmRev = (G.farmRev || 0) + 1;
    try {
      if (cost) {
        await settled();                                          // hay you just bought
        if (G.char !== who) return { ok: false, reason: 'another character' };
        const own = who.bag.slots.filter(s => s?.type === 'mat' && s.id === cost);
        if (online && !own.some(s => s.netId)) return putAway(own);      // fresh from the field: the server has not counted it yet
        if (!online && own.some(s => !s.netId)) await flushClaim({ sync: false });
      }
      if (!online) n.trustClient?.({ skills: { farming: skill() }, has: cost ? [cost] : null });      // the offline world goes by what the client knows
      const was = PLOT_OPS.has(op) ? plotAt(G.farm, args[0], args[1]) : null, wasCopy = was && { ...was };
      let r = await fn(...args);
      if (!r.ok && !online && cost && !retryable(r) && !r.skipped && holds(cost)) {       // its bag is behind ours: give it the one we hold
        const g = await n.claimLoot?.([I.makeMat(cost, 1)]);
        if (g?.ok) r = await fn(...args);
      }
      if (G.char !== who) return { ok: false, reason: 'another character' };
      let late = false;
      if (!r.ok && retryable(r) && r.status !== 429) {
        const seen = await load();
        if (G.char !== who) return { ok: false, reason: 'another character' };
        if (!seen.ok || !happened(op, args, wasCopy)) {
          if (online) await G.syncServer({ flush: false });
          tell(seen.ok ? 'That did not get through. Try again.' : 'No word from your yard. Try again in a moment.');
          return { ok: false, reason: 'no answer', lost: true };
        }
        r = { ok: true, data: {} }; late = true;
      }
      if (!r.ok) {
        if (r.status !== 429) { tell(plain(r)); await load(); if (online && cost) await G.syncServer({ flush: false }); }
        else if (!quiet) tell(plain(r));
        return { ok: false, reason: String(r.error || r.skipped || 'refused').replace(/^\d{3}\s*/, ''), status: r.status };
      }
      const d = r.data || {}, got = d.got || [];
      store(d);
      if (cost && !late) Craft.takeFromBag(who.bag, cost, 1);
      stow(got, online);
      if (op === 'harvest') { workXp('gather', W.TIER_LEVEL(PLANT_OF[wasCopy.crop].tier)); for (const g of got) storyEvt({ type: 'gather', id: g.def, qty: g.qty }); }
      if (op === 'plant') { last[args[0]] = args[2]; if (G.farmPick?.kind === args[0] && G.farmPick.slot === args[1]) G.farmPick = null; }
      if (!quiet) { const m = words(op, args, wasCopy, got, d); if (m) say(m, got.length ? 'loot' : 'info'); }
      if (PLOT_OPS.has(op)) G.farmDid = { n: (G.farmDid?.n || 0) + 1, op, kind: args[0], slot: args[1] };      // js/farm-view.js
      if (PLOT_OPS.has(op) && G.hero) G.fx?.push({ type: 'farm', op, kind: args[0], slot: args[1], x: G.hero.x, z: G.hero.z, t: G.time });
      if (online && (late || (sync && (cost || got.length)))) await G.syncServer({ flush: false });
      return { ok: true, data: d, got, ...(late ? { late } : {}) };
    } finally { busy.delete(key); G.farmRev = (G.farmRev || 0) + 1; }
  }

  // ---- the plots, seen from where you stand
  const last = { bed: null, tree: null };                       // what went in the ground last: the picker starts on it
  let plan = null, planOf = '';
  G.farmLayout = () => { const g = G.farm?.yard?.grid; if (!g) return null; if (planOf !== g.join()) { planOf = g.join(); plan = yardLayout(g); } return plan; };
  /** What in the bag can go in there: [{ id, name, qty, tier, req, ok, ms, gives, plant }], what you can plant first. */
  G.farmSeeds = kind => Object.entries(G.counts()).filter(([id, n]) => n > 0 && PLANTS[id] && plotKind(PLANTS[id]) === kind)
    .map(([id, qty]) => { const p = PLANTS[id]; return { id, qty, name: nameOf(id), tier: p.tier, req: p.req, ok: skill() >= p.req, ms: growMs(p), gives: p.gives, plant: p }; })
    .sort((a, b) => b.ok - a.ok || b.tier - a.tier || a.name.localeCompare(b.name));
  /** { kind, slot, plot, plant, st, name, act, label, busy }. act: 'learn' 'plant' 'water' 'compost' 'harvest', or 'wait': nothing to do. */
  G.farmPlot = (kind, slot) => {
    const plot = plotAt(G.farm, kind, slot), st = plot && plotState(plot, G.farmNow()), name = plot && plantName(plot.crop);
    const act = !knows() ? 'learn' : !plot ? 'plant' : st.ready ? 'harvest' : !plot.watered ? 'water' : !plot.compost && holds('farm_compost') ? 'compost' : 'wait';
    const label = { learn: 'Learn Farming to work your yard', plant: kind === 'tree' ? 'Plant a tree' : 'Plant something', water: `Water: ${name}`, compost: `Dig in compost: ${name}`,
      harvest: kind === 'tree' ? `Pick the ${name}` : `Harvest: ${name}`, wait: plot && !st.ready ? `${name}: ${waitWords(st.left)} left` : '' }[act];
    return { kind, slot, plot, plant: plot && PLANT_OF[plot.crop], st, name, act, label, busy: busy.has(kind + ':' + slot) };
  };
  /** The beds and tree holes for G.interactables() in the yard. */
  G.farmThings = out => {
    const L = G.farm && G.farmLayout();
    if (L) for (const kind of ['bed', 'tree']) for (const p of L[kind + 's']) out.push({ id: kind + ':' + p.slot, kind: 'farmplot', plot: kind, slot: p.slot, label: G.farmPlot(kind, p.slot).label, x: p.x, z: p.z });
    return out;
  };
  /** The plot you are at, or null. */
  G.farmHere = () => { if (G.mode !== 'yard' || !G.hero) return null; const n = G.nearest(); return n?.kind === 'farmplot' ? G.farmPlot(n.plot, n.slot) : null; };
  const inYardNow = () => { if (G.mode === 'yard') return true; say('Your yard is out of the back door. Go there first.', 'warn'); return false; };
  G.farmAct = (kind, slot, act = null, item = null) => {
    const P = G.farmPlot(kind, slot), no = reason => Promise.resolve({ ok: false, reason });
    if (!inYardNow()) return no('not in the yard');
    if (P.busy || G.farmRun) return no('busy');
    act ||= P.act;
    if (act === 'learn') { G.ui = 'farm'; return no('learn Farming first'); }
    if (act === 'wait') { say(`${P.name}: ${waitWords(P.st.left)} left. Watching does not help.`); return no('not ripe'); }
    if (act !== 'plant') { G.farmPick = null; return call(act, [kind, slot]); }
    const open = G.farmPick?.kind === kind && G.farmPick.slot === slot;
    if (!item && !open) {
      const S = G.farmSeeds(kind);
      G.farmPick = { kind, slot, sel: (S.find(s => s.ok && s.id === last[kind]) || S.find(s => s.ok))?.id || null };
      G.farmRev = (G.farmRev || 0) + 1;
      return no('choose');
    }
    item ||= G.farmPick.sel;
    if (!item) { say(kind === 'tree' ? 'You have no sapling you can plant. Wild fruit trees drop one now and then.' : 'You have nothing you can plant. Roots go in as they are; seeds turn up in the wild.', 'warn'); return no('nothing to plant'); }
    return call('plant', [kind, slot, item]);
  };

  // ---- the whole yard: one call after another, until it is done or the first real no
  /** Which plots a run would touch, in the order you would walk them. */
  G.farmJobs = (what, item = null) => {
    const f = G.farm, L = f && G.farmLayout(), now = G.farmNow(), out = [];
    if (!L) return out;
    const kinds = what === 'plant' ? (PLANTS[item] ? [plotKind(PLANTS[item])] : []) : ['bed', 'tree'];
    for (const kind of kinds) for (const { slot } of L[kind + 's']) {
      const p = plotAt(f, kind, slot);
      if (what === 'plant' ? !p : p && !p.resting && (what === 'harvest' ? p.ready_at <= now : p.ready_at > now && !(what === 'water' ? p.watered : p.compost))) out.push([kind, slot]);
    }
    return out.slice(0, what === 'plant' ? holds(item) : what === 'compost' ? holds('farm_compost') : undefined);
  };
  G.farmAll = async (what, item = null) => {
    if (G.farmRun) return { ok: false, reason: 'busy', done: 0 };
    if (!inYardNow()) return { ok: false, reason: 'not in the yard', done: 0 };
    const who = G.char, jobs = G.farmJobs(what, item), run = { what, item, done: 0, total: jobs.length, got: {}, stopped: false }, n = net();
    if (!jobs.length) { say({ harvest: 'Nothing is ripe.', water: 'Nothing here wants water.', compost: 'Nothing here wants compost.', plant: 'Nowhere left to put it.' }[what], 'warn'); return { ok: false, reason: 'nothing to do', done: 0 }; }
    G.farmPick = null; G.farmRun = run; G.farmRev = (G.farmRev || 0) + 1;
    let r = { ok: true };
    try {
      for (const [kind, slot] of jobs) {
        if (run.stopped || G.char !== who || G.mode !== 'yard') { run.stopped = true; break; }
        for (let k = 0; ; k++) {
          r = await call(what, what === 'plant' ? [kind, slot, item] : [kind, slot], { quiet: true, sync: false });
          if (r.ok || (r.status !== 429 && !r.busy) || k >= 4) break;       // "slow down" is not a no
          await sleep((G.farmPause ?? 400) * (k + 1));
        }
        if (!r.ok) break;
        run.done++; for (const g of r.got) run.got[g.def] = (run.got[g.def] || 0) + g.qty;
        G.farmRev = (G.farmRev || 0) + 1;
        await sleep(G.farmPause ?? 60);
      }
    } finally { if (G.farmRun === run) G.farmRun = null; G.farmRev = (G.farmRev || 0) + 1; }
    if (G.char !== who) return { ok: false, reason: 'another character', done: run.done };
    if (run.done && n.isOnline()) await G.syncServer({ flush: false });
    const list = Object.entries(run.got).map(([id, q]) => `${q} ${nameOf(id)}`).join(', '), of = `${run.done} of ${run.total}`, all = run.done === run.total;
    const count = `${run.done} ${run.done === 1 ? 'plot' : 'plots'}`;
    if (run.done) say({ harvest: `Harvested ${all ? count : of}: ${list}.`, water: `Watered ${all ? count : of}.`, compost: `Dug compost into ${all ? count : of}.`, plant: `Planted ${nameOf(item)} in ${all ? count : of}.` }[what], what === 'harvest' ? 'loot' : 'info');
    return { ok: all, reason: all ? undefined : run.stopped ? 'stopped' : r.reason, done: run.done, total: run.total, got: run.got };
  };
  G.farmStop = () => { if (G.farmRun) G.farmRun.stopped = true; };

  // ---- every step: ask when there is something new to know, and notice what has ripened
  let checkT = 0, askT = 0, where = '', news = [], newsAt = Infinity, toldAt = -Infinity;
  G.farmStep = dt => {
    if (G.char !== owner) { owner = G.char; Object.assign(G, { farm: null, farmPick: null, farmError: null }); if (G.farmRun) G.farmRun.stopped = true; ripe = new Set(); watched = new Map(); news = []; newsAt = Infinity; where = ''; off = null; askT = 0; last.bed = last.tree = null; }
    if ((checkT -= dt) > 0) return; checkT = 0.5; askT -= 0.5;
    const at = `${G.mode === 'yard'}:${G.store?.id}:${G.home?.id}`;          // into the yard, or another building: it may be another size
    if (at !== where || ((!G.farm || G.farmError) && askT <= 0)) { where = at; askT = 15; G.farmLoad(); }
    if (G.farmPick && (G.mode !== 'yard' || (h => !h || h.kind !== G.farmPick.kind || h.slot !== G.farmPick.slot)(G.farmHere()))) G.farmPick = null;
    if (!G.farm) return;
    const now = G.farmNow();
    for (const [t, p] of watched) if (p.ready_at <= now) { watched.delete(t); if (!ripe.has(t)) { ripe.add(t); news.push(p); if (newsAt === Infinity) newsAt = Math.max(G.time + 4, toldAt + 45); } }
    if (G.time >= newsAt) {        // what was planted together ripens together: one word for the lot
      const mine = news.filter(p => { const q = plotAt(G.farm, p.kind, p.slot); return q && q.crop === p.crop && q.ready_at <= now; }), names = [...new Set(mine.map(p => plantName(p.crop)))];
      news = []; newsAt = Infinity;
      if (mine.length && G.mode !== 'yard') {       // in the yard you can see it
        toldAt = G.time;
        G.farmNews = { n: mine.length, names, id: (G.farmNews?.id || 0) + 1, crop: mine[0].crop };
        say(`Ripe in your yard: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ' and more' : ''}${mine.length > names.length ? ` (${mine.length} plots)` : ''}.`, 'loot');
      }
    }
  };
  return G;
}
