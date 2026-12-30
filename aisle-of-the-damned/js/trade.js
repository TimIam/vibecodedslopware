// Aisle of the Damned: trading face to face, with another player or with an agent (a computer player). No DOM: the window and
// the request cards are js/ui-trade.js, /trade is js/ui-chat.js, the Trade entry on a player's menu js/ui-social.js.
//
// Between players the server keeps the table and does the swap (20261227140000_aotd_trade.sql): this file sends your whole side
// each time you change it, shows what the server answers, and calls the trade off when you fight, die, walk off or go
// elsewhere. It asks how things stand every POLL seconds and whenever the server says { k: 'trade' } on your private topic.
// With an agent there is no table: every change is a question to agent_deal (js/agent-trade.js has the rules), and Accept is
// the same question with a key, which the server answers once. Offline js/net.js's own world plays the server.
//
// Your bag changes only the way it always does: online the server's bag is read again (G.syncServer), offline what you gave
// is taken out and what you got goes through addToBag. An offer reserves nothing and removes nothing.
import { agentWants } from './agent-trade.js';
import { tradeLine } from './agent-talk.js';

export const TRADE = { reach: 10, lose: 14, poll: 4, idle: 45, most: 12, calm: 1.2, think: 0.7, ask: 60, offer: [900, 1500], first: [300, 480] };
const SAID = { closed: n => `${n} closed the trade.`, no: n => `${n} does not want to trade right now.`, late: n => `${n} did not answer.`, away: n => `${n} is no longer here. The trade is off.`,
  died: () => 'The trade is off: one of you died.', fight: () => 'The trade is off: a fight broke out.', zone: () => 'The trade is off: you are no longer in the same place.', far: () => 'The trade is off: you walked too far apart.' };
const MINE = { closed: 'You called the trade off.', far: 'You walked too far apart. The trade is off.', zone: 'You went somewhere else. The trade is off.', died: 'You died. The trade is off.', fight: 'You are in a fight. The trade is off.', away: 'The trade is off.' };
const list = (items, gold) => [...items.map(i => `${i.name}${(i.qty || 1) > 1 ? ` x${i.qty}` : ''}`), ...(gold ? [`${gold}g`] : [])].join(', ') || 'nothing';
const cap = s => { s = String(s || '').replace(/^\d{3}\s*/, ''); return s ? s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.') : ''; };

export function attachTrade(G, { say, Net, addToBag, canOffer, now = () => Date.now(), every = (f, ms) => setInterval(f, ms), after = (f, ms) => setTimeout(f, ms), random = Math.random }) {
  let timer = null, lastPoll = 0, polling = null, again = false, seen = new Set(), quiet = 0, farAt = 0, nextOffer = 0, sending = false, dirty = false, asking = null, quoteT = 0, missing = false;      // missing: this server's database does not have it yet
  const T = G.trade = { on: null, asks: [], rev: 0, onOpen: null, onClose: null };
  const absent = r => r.status === 404 && /function|no such call/i.test(r.error || '');
  const live = () => !!Net.canSocial?.(), changed = () => { T.rev++; };
  const zone = () => (G.mode === 'field' ? G.zoneId : G.mode);
  // a player in your dungeon is a fighter of its run (js/dungeon-share.js), not one of those walking about outside
  const whereIs = p => (p.agent ? G.agents?.whereIs(p.id) : G.mode === 'dungeon' ? G.world?.ents.find(e => e.real && e.partyId === p.id && e.alive) : (G.others || []).find(o => o.id === p.id && o.real)) || null;
  const away = p => { const o = whereIs(p); return o && G.hero ? Math.hypot(o.x - G.hero.x, o.z - G.hero.z) : Infinity; };
  const refuse = m => { say(m, 'warn'); return false; };
  /** A word for the menu when they stand too far off to trade, or null. */
  T.tooFar = p => { const d = away(p); return d <= TRADE.reach ? null : d < Infinity ? `${Math.round(d)} m away: walk up to them first` : 'not near you: find them first'; };
  // While you are in a dungeon the server has you at the spot outdoors you went in from. For an agent of your group, who is in
  // there with you, that will do. Two players may have come from different places: js/online.js tells it which run they are in.
  const inside = who => G.mode === 'dungeon' && !!who && (!!who.agent || !!whereIs(who) || T.on?.who.id === who.id);      // (one you trade with and lose sight of: T.tick ends it a moment later)
  Net.setRunSource?.(() => (G.mode === 'dungeon' ? G.share?.run?.id : null));
  /** Why you cannot trade at this moment, or null. who: with whom, if you know (in a dungeon it matters). */
  T.unfit = (who = null) => (!G.char || !G.hero ? ['away', 'Not now.'] : !G.hero.alive || G.char.ghost ? ['died', 'The dead do not trade.'] : G.mode !== 'town' && G.mode !== 'field' && !inside(who) ? ['zone', G.mode !== 'dungeon' ? 'Step outside to trade: towns and fields only.' : who ? `${who.name || 'They'} is not in this dungeon with you.` : 'Not in a dungeon.']
    : G.pvp?.active || G.inCombat?.() ? ['fight', 'Finish the fight first.'] : null);

  // ---------------------------------------------------------------- asking and being asked
  T.request = async p => {
    if (!p) return refuse('Trade with whom? Click a player first, or type /trade and a name.');
    if (T.on?.status === 'open') return refuse(T.on.who.id === p.id ? `You are already trading with ${p.name}.` : `Finish your trade with ${T.on.who.name} first.`);
    const no = T.unfit(p); if (no) return refuse(no[1]);
    const theirs = T.asks.find(a => a.who.id === p.id); if (theirs) return T.answer(theirs, true);
    if (!p.agent && !live()) return refuse('You are playing offline. Trading with players needs the live server.');
    if (G.social?.ignores(p.id)) return refuse(`You are ignoring ${p.name}.`);
    if (away(p) > TRADE.reach) return refuse(`${p.name} is too far away. Stand next to each other to trade.`);
    if (T.on) await T.cancel('closed', true);
    if (p.agent) return askAgent(p);
    if (asking) return false; asking = p.id;
    try {
      const r = await Net.trade('tradeAsk', p.id);
      if (absent(r)) return refuse('Trading is not open on this server yet. Try again later.');
      if (!r.ok) return refuse(cap(r.error) || 'The server did not answer. Try again.');
      missing = false; take(r.data); if (T.on?.status === 'asked') say(`You ask ${p.name} to trade.`);
      return true;
    } finally { asking = null; }
  };
  T.answer = async (ask, yes) => {
    T.asks = T.asks.filter(a => a !== ask); changed();
    if (yes && T.on?.status === 'open') { T.asks.push(ask); return refuse(`Finish your trade with ${T.on.who.name} first.`); }
    if (ask.who.agent) { if (yes) { const no = T.unfit(ask.who); if (no) return refuse(no[1]); if (away(ask.who) > TRADE.reach) return refuse(`${ask.who.name} is too far away.`); return openAgent(ask.who); } G.agents.tradeSay(ask.who.id, tradeLine('pass', {}, random)); return true; }
    if (yes) { const no = T.unfit(ask.who); if (no) { T.asks.push(ask); return refuse(no[1]); } }
    const r = await Net.trade('tradeAnswer', ask.id, !!yes);
    if (!r.ok) { if (yes) refuse(cap(r.error)); if (r.status === 409) { T.asks.push(ask); changed(); } return false; }
    if (yes) take(r.data); else seen.add(ask.id);
    return true;
  };

  // ---------------------------------------------------------------- the table between two players
  const itemsOf = l => (l || []).map(x => (x.id == null ? { name: x.name, qty: x.qty } : Net.itemFromNet(x))).filter(Boolean);
  function take(j, quietly = false) {
    if (!j || seen.has(j.id)) return;      // over: an answer from before that changes nothing
    const o = T.on;
    if (j.status === 'done' || j.status === 'off') {
      seen.add(j.id); T.asks = T.asks.filter(a => a.id !== j.id);
      if (!o || o.id !== j.id) return changed();
      if (j.status === 'done') { say(`Traded with ${o.who.name}. You gave ${list(j.mine.items, j.mine.gold)} and got ${list(j.theirs.items, j.theirs.gold)}.`, 'gold'); close(); return settle(); }
      if (!quietly && !o.mineEnd) say((SAID[j.why] || SAID.closed)(o.who.name), 'warn');
      return close();
    }
    const who = { id: j.with.id, name: j.with.name, cls: j.with.class, race: j.with.race, level: j.with.level };
    if (j.status === 'asked') { if (j.asked_by_me && (!o || o.id !== j.id)) { T.on = { kind: 'player', id: j.id, who, status: 'asked', until: now() + j.left * 1000 }; changed(); } return; }
    if (!o || o.id !== j.id || o.status !== 'open') {
      if (o && o.id !== j.id && o.status === 'open') return;
      T.on = { kind: 'player', id: j.id, who, status: 'open', mine: { items: [], gold: 0, ok: false }, theirs: { items: [], gold: 0, ok: false }, rev: -1, note: null, changedAt: 0 };
      T.asks = T.asks.filter(a => a.id !== j.id); dirty = sending = false; farAt = 0; say(`You are trading with ${who.name}.`); T.onOpen?.(); G.syncServer?.();
    }
    const n = T.on; if (j.rev < n.rev) return;      // an older answer that came late
    const was = JSON.stringify([n.theirs.items.map(i => [i.netId, i.qty]), n.theirs.gold]);
    n.theirs = { items: itemsOf(j.theirs.items), gold: j.theirs.gold, ok: j.theirs.ok };
    if (n.rev >= 0 && was !== JSON.stringify([n.theirs.items.map(i => [i.netId, i.qty]), n.theirs.gold])) n.changedAt = now();
    if (!dirty && !sending) n.mine = { items: itemsOf(j.mine.items).map(it => ({ netId: it.netId, qty: it.qty || 1, item: it, name: it.name })), gold: j.mine.gold, ok: j.mine.ok }; else n.mine.ok = false;
    if (j.note && j.note !== n.note) say(j.note, 'warn'); n.note = j.note; n.rev = j.rev; changed();
  }
  // Your side goes out whole, one at a time, the newest last.
  async function push() {
    const o = T.on; if (sending || !dirty || o?.kind !== 'player' || o.status !== 'open') return;
    sending = true; dirty = false; changed();
    const r = await Net.trade('tradeSet', o.id, o.mine.items.map(i => ({ id: i.netId, qty: i.qty })), o.mine.gold);
    sending = false; if (T.on !== o) return;
    if (r.ok) { take(r.data); if (dirty) push(); return; }
    say(cap(r.error) || 'The server did not answer.', 'warn'); if (dirty) return push();
    n0(o); poll(true);      // what the server has is what counts
  }
  const n0 = o => { o.rev = Math.min(o.rev, 0); };
  function poll(soon = false) {
    if (!live() || (missing && !T.on)) return;
    if (polling) { again ||= soon; return polling; }
    lastPoll = now(); const id = T.on?.kind === 'player' ? T.on.id : null;
    return (polling = Net.trade('tradeState', id).then(r => {
      if (!r.ok) { if (absent(r)) missing = true; else if (r.status === 404 && id != null && T.on?.id === id) { say(SAID.closed(T.on.who.name), 'warn'); close(); } return; }
      if (r.data?.trade) take(r.data.trade); else if (id != null && T.on?.id === id) { say(SAID.closed(T.on.who.name), 'warn'); close(); }
      const mine = T.asks.filter(a => a.who.agent), fresh = (r.data?.asks || []).filter(a => !seen.has(a.id) && !G.social?.ignores(a.with.id))
        .map(a => T.asks.find(x => x.id === a.id) || { id: a.id, who: { id: a.with.id, name: a.with.name, cls: a.with.class, race: a.with.race, level: a.with.level }, until: now() + a.left * 1000, left: a.left });
      if (fresh.length !== T.asks.length - mine.length || fresh.some(a => !T.asks.includes(a))) { T.asks = [...mine, ...fresh]; changed(); }
    }).finally(() => { polling = null; if (again) { again = false; poll(); } }));
  }
  /** The server says something about a trade of yours changed (js/social.js, your private topic). */
  T.hint = () => after(() => poll(true), 60);
  // The bag after a swap is the server's: read it until it answers.
  async function settle(n = 0) { const ch = G.char, r = await G.syncServer?.({ flush: false }); if (ch === G.char && r && !r.ok && !r.skipped && n < 6) after(() => settle(n + 1), 1500 * (n + 1)); G.save?.(); }
  function close() { const o = T.on; if (!o) return; T.on = null; dirty = sending = false; quoteT++; if (o.who.agent) G.agents?.hold(o.who.id, false); changed(); if (o.status === 'open') T.onClose?.(); }

  // ---------------------------------------------------------------- your side
  const open = () => (T.on?.status === 'open' ? T.on : null);
  function edited(o) { o.mine.ok = o.theirs.ok = false; o.note = null; changed(); if (o.kind === 'agent') return quote(o); dirty = true; push(); }
  /** Gold you can put down: what the server has counted. */
  T.purse = () => Math.max(0, G.char.gold - (Net.isOnline?.() ? G.netPending?.gold || 0 : 0));
  /** Put the item in bag slot i on the table (qty of a stack, all of it when left out), or change how many. */
  T.put = (i, qty = null) => {
    const o = open(), it = G.char.bag.slots[i]; if (!o || !it || o.busy) return false;
    if (!canOffer(it)) return false;
    if (!it.netId) return refuse(`${it.name} is still being put away. Try again in a few seconds.`);
    const n = Math.max(1, Math.min(it.qty || 1, Math.floor(qty ?? it.qty ?? 1) || 1)), at = o.mine.items.find(x => x.netId === it.netId);
    if (at?.qty === n) return true;
    if (!at && o.mine.items.length >= TRADE.most) return refuse(`${TRADE.most} things at a time.`);
    if (o.kind === 'agent' && !at && !agentWants({ kind: it.type === 'mat' ? 'material' : it.type, def: it.id })) { speak(o, tradeLine('junk', { name: it.name }, random)); return false; }
    if (at) at.qty = n; else o.mine.items.push({ netId: it.netId, qty: n, item: it, name: it.name });
    edited(o); return true;
  };
  T.takeBack = netId => { const o = open(); if (!o || o.busy) return; const n = o.mine.items.length; o.mine.items = o.mine.items.filter(x => x.netId !== netId); if (o.mine.items.length !== n) edited(o); };
  T.setGold = g => { const o = open(); if (!o || o.busy) return; g = Math.max(0, Math.min(T.purse(), Math.floor(+g) || 0)); if (g !== o.mine.gold) { o.mine.gold = g; edited(o); } else changed(); };
  T.offered = it => open()?.mine.items.find(x => x.netId === it?.netId && it.netId != null)?.qty || 0;
  /** Seconds until Accept answers again: they have just changed something, and you should have seen it. */
  T.calm = () => (open() ? Math.max(0, TRADE.calm - (now() - (T.on.changedAt || 0)) / 1000) : 0);
  T.canAccept = () => { const o = open(); return !!o && !o.busy && !dirty && !sending && !o.mine.ok && !T.calm() && (o.kind === 'agent' ? !!o.says?.ok : !!(o.mine.items.length + o.theirs.items.length + o.mine.gold + o.theirs.gold)); };
  /** You give and get nothing for it: the window asks once more. */
  T.isGift = () => { const o = open(); return !!o && !!(o.mine.items.length || o.mine.gold) && !o.theirs.items.length && !o.theirs.gold; };
  T.accept = async (rev = T.on?.rev) => {
    const o = open(); if (!o || !T.canAccept()) return false;
    if (o.kind === 'agent') return deal(o);
    o.busy = true; changed(); const r = await Net.trade('tradeOk', o.id, rev, true); o.busy = false; if (T.on !== o) return true;
    if (r.ok) take(r.data); else { say(cap(r.error) || 'The server did not answer. Try again.', 'warn'); n0(o); poll(true); }
    changed(); return r.ok;
  };
  T.unaccept = async () => { const o = open(); if (o?.kind !== 'player' || !o.mine.ok || o.busy) return; const r = await Net.trade('tradeOk', o.id, o.rev, false); if (r.ok && T.on === o) take(r.data); };
  T.cancel = async (why = 'closed', silent = false) => {
    const o = T.on; if (!o) return false;
    if (o.kind === 'agent') { if (o.busy) return false; if (!silent) say(why === 'closed' ? `You finished trading with ${o.who.name}.` : MINE[why] || MINE.away, why === 'closed' ? 'sys' : 'warn'); if (why === 'closed' && !silent && o.status === 'open') G.agents.tradeSay(o.who.id, tradeLine('bye', {}, random)); close(); return true; }
    o.mineEnd = true; if (!silent) say(MINE[why] || MINE.away, why === 'closed' ? 'sys' : 'warn');
    close(); seen.add(o.id); const r = await Net.trade('tradeCancel', o.id, why);
    if (r.ok && r.data?.status === 'done') { say(`The trade with ${o.who.name} had already gone through. You gave ${list(r.data.mine.items, r.data.mine.gold)} and got ${list(r.data.theirs.items, r.data.theirs.gold)}.`, 'gold'); settle(); }
    return true;
  };

  // ---------------------------------------------------------------- an agent
  function askAgent(p) {
    const no = G.agents.tradeNo(p.id); if (no) { say(`You ask ${p.name} to trade.`); after(() => G.agents.tradeSay(p.id, no), 900); return false; }
    T.on = { kind: 'agent', who: { ...p, agent: true }, status: 'asked', until: now() + 8000 }; const o = T.on; changed(); G.agents.hold(p.id, true); say(`You ask ${p.name} to trade.`);
    after(() => { if (T.on === o) openAgent(p); }, 700 + random() * 900);
    return true;
  }
  async function openAgent(p) {
    const no = T.unfit(p) || (G.agents.tradeNo(p.id) ? ['away', `${p.name} has gone.`] : null); if (no) { close(); return refuse(no[1]); }
    if (!Net.hasServerCharacter()) { close(); return refuse(`${p.name} has nothing to trade right now.`); }
    G.agents.hold(p.id, true);
    const o = T.on?.who.id === p.id ? T.on : (T.on = { kind: 'agent', who: { ...p, agent: true }, status: 'asked', until: now() + 8000 }); await G.syncServer?.();
    const r = await terms(o); if (T.on !== o) return false;
    if (!r) { close(); return false; }
    Object.assign(o, { status: 'open', mine: { items: [], gold: 0, ok: false }, theirs: { items: [], gold: 0, ok: false }, want: [], rev: 0, changedAt: 0, says: null, line: tradeLine('hello', { after: o.terms.after }, random) });
    farAt = 0; G.agents.tradeSay(p.id, o.line); changed(); T.onOpen?.(); return true;
  }
  const numberOf = p => +String(p.id).split(':')[2];
  async function terms(o) {
    Net.trustBag?.(G.char); const r = await Net.trade('agentTrade', numberOf(o.who));
    if (!r.ok) { if (T.on === o) refuse(absent(r) ? 'Agents do not trade on this server yet.' : cap(r.error) || `${o.who.name} has nothing to trade right now.`); return null; }
    o.terms = { ...r.data, stock: r.data.stock.map(s => { const it = Net.itemFromNet(s.item); if (it) { delete it.netId; delete it.uid; } return { ...s, item: it }; }).filter(s => s.item) }; return o.terms;
  }
  /** Ask for (or let go of) one of the things it has with it. */
  T.want = key => { const o = open(); if (o?.kind !== 'agent' || o.busy) return; const s = o.terms.stock.find(x => x.key === key); if (!s || s.sold) return; o.want = o.want.includes(key) ? o.want.filter(k => k !== key) : [...o.want, key]; edited(o); };
  const offer = o => ({ items: o.mine.items.map(i => ({ id: i.netId, qty: i.qty })), gold: o.mine.gold, want: [...o.want] });
  function speak(o, text) { o.line = text; changed(); if (o.said !== text) { o.said = text; G.agents.tradeSay(o.who.id, text); } }
  function quote(o) {
    const n = ++quoteT; o.says = null; o.key = null; o.theirs = { items: o.want.map(k => o.terms.stock.find(s => s.key === k)?.item).filter(Boolean), gold: 0, ok: false };
    after(async () => {
      if (n !== quoteT || T.on !== o) return;
      Net.trustBag?.(G.char); const r = await Net.trade('agentDeal', numberOf(o.who), offer(o)); if (n !== quoteT || T.on !== o) return;
      if (!r.ok) { o.line = cap(r.error); say(o.line || 'No answer. Try again.', 'warn'); return changed(); }
      hearIt(o, r.data);
    }, TRADE.think * 1000);
  }
  function hearIt(o, d) { o.says = d; o.theirs.gold = d.pay || 0; o.theirs.ok = !!d.ok; if (d.code === 'empty') { o.line = tradeLine('hello', { after: o.terms.after }, random); return changed(); } speak(o, tradeLine(d.code, { ...d, gives: o.want.length > 0, after: o.terms.after, mine: o.mine.gold }, random)); }
  async function deal(o) {
    const what = offer(o); o.busy = true; o.key ||= 'd' + now().toString(36) + '-' + Math.floor(random() * 1e12).toString(36).padStart(8, '0'); changed();
    const pay = o.says.pay; Net.trustBag?.(G.char);
    let r; for (let k = 0; k < 3; k++) { r = await Net.trade('agentDeal', numberOf(o.who), { ...what, key: o.key, pay }); if (r.ok || (r.status && r.status < 500)) break; await new Promise(f => after(f, 800 * (k + 1))); }      // no answer: the same key again, which is never a second deal
    o.busy = false;
    if (!r.ok) { say(cap(r.error) || 'No answer. Try again.', 'warn'); await settle(); if (T.on === o) edited(o); return false; }
    if (!r.data.done) { if (T.on === o) hearIt(o, r.data); return false; }
    const got = o.theirs.items, gave = o.mine.items;
    if (!Net.isOnline?.()) {
      for (const g of gave) { const i = G.char.bag.slots.findIndex(x => x?.netId === g.netId), it = G.char.bag.slots[i]; if (!it) continue; if ((it.qty || 1) > g.qty) it.qty -= g.qty; else G.char.bag.slots[i] = null; }
      G.char.gold += r.data.pay - what.gold; for (const it of got) addToBag({ ...it, ...(it.stats ? { stats: { ...it.stats } } : {}) });
    }
    say(`Traded with ${o.who.name}. You gave ${list(gave, what.gold)} and got ${list(got, r.data.pay)}.`, 'gold');
    await settle(); if (T.on !== o) return true;
    Object.assign(o, { mine: { items: [], gold: 0, ok: false }, theirs: { items: [], gold: 0, ok: false }, want: [], says: null, key: null }); quoteT++;
    speak(o, tradeLine('thanks', {}, random)); await terms(o); changed(); return true;
  }

  // ---------------------------------------------------------------- once a second
  T.tick = () => {
    if (!G.char || !G.hero || G.mode === 'title') { if (T.on) T.cancel('away', true); T.asks = []; return; }
    const t = now(), o = T.on, n = T.asks.length; T.asks = T.asks.filter(a => a.until > t && (!a.who.agent || away(a.who) < 25)); if (T.asks.length !== n) changed();
    if (o) {
      const no = T.unfit(o.who);
      if (no && !o.busy) return void T.cancel(no[0]);
      if (o.status === 'asked' && t > o.until + 1500) { say(SAID.late(o.who.name), 'sys'); T.cancel('closed', true); return; }
      if (o.status === 'open') {
        const d = away(o.who); if (d <= TRADE.lose) farAt = 0; else { farAt ||= t; if (t - farAt > (d < Infinity ? 1200 : 5000) && !o.busy) return void T.cancel('far'); }
        // what you sold, wore, used up or lost since is no longer on offer
        let less = false; for (const x of [...o.mine.items]) { const it = G.char.bag.slots.find(b => b?.netId === x.netId); if (!it) { if (!G.char.bag.slots.length) continue; o.mine.items = o.mine.items.filter(y => y !== x); less = true; } else if ((it.qty || 1) < x.qty) { x.qty = it.qty || 1; less = true; } }
        if (o.mine.gold > T.purse()) { o.mine.gold = T.purse(); less = true; }
        if (less && !o.busy) edited(o);
      }
      if (o.kind === 'agent' && o.status === 'open' && G.agents.tradeNo(o.who.id) && !o.busy) return void T.cancel('fight');
    }
    if (live() && t - lastPoll > (o?.kind === 'player' || T.asks.some(a => !a.who.agent) ? TRADE.poll : TRADE.idle) * 1000) poll();
    if (G.agents?.on) invite(t);
  };
  // now and then an agent standing next to you asks you
  function invite(t) {
    const wait = ([a, b]) => (a + random() * (b - a)) * 1000;
    if (!nextOffer) { nextOffer = t + wait(TRADE.first); return; }
    if (t < nextOffer || T.on || T.asks.length || T.unfit() || G.popup || G.deathReport || G.hero.moving) return;
    const p = G.agents.idleNear(7); if (!p) return;
    nextOffer = t + wait(TRADE.offer); T.asks.push({ id: 'agent:' + t, who: { ...p, agent: true }, until: t + 40e3, left: 40 }); G.agents.hold(p.id, true); after(() => { if (T.on?.who.id !== p.id) G.agents.hold(p.id, false); }, 41e3);
    G.agents.tradeSay(p.id, tradeLine('ask', { hero: G.char.name }, random)); changed();
  }
  T.offerSoon = () => { nextOffer = 1; };      // tests
  T.start = () => { T.stop(); seen = new Set(); nextOffer = 0; lastPoll = 0; missing = false; timer = every(T.tick, 1000); poll(); };
  T.stop = () => { clearInterval(timer); timer = null; if (T.on) T.cancel('away', true); T.asks = []; };
  return T;
}
