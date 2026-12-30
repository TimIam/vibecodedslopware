// Aisle of the Damned: crafting orders as you meet them (the rules are js/commission.js, the Orders page js/ui-commission.js).
// Which agent asks for what is worked out here: every order goes to an agent whose class and level the thing fits. You take
// an order, make the thing, and hand it to whoever asked, face to face, or leave it with any crafting supplier.
//
//   attachCommissions(G, deps) -> G.commissions, on every server; .on only where there are agents
//   Nothing leaves your bag here: commission_deliver on the server (offline js/net.js) takes the thing and pays, and the bag is read again.
import * as I from './items.js';
import * as Craft from './crafting.js';
import { COMMISSION, PROFS, ordersAt, orderLine, thing, fits, worthOf, payFor } from './commission.js';

export const WAYS = { reach: 10, near: 7, ask: [900, 1500], first: [240, 420], chat: 0.5, poll: 120 };      // metres to hand over and to be asked from; seconds between two who ask you; how often a line in trade chat is an order
const cap = s => { s = String(s || '').replace(/^\d{3}\s*/, ''); return s ? s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.') : ''; };
const PIN = 'job:';

export function attachCommissions(G, { say, Net, gainXp, canOffer, now = () => Date.now(), random = Math.random, every = (f, ms) => setInterval(f, ms) }) {
  let board = null, skew = 0, cache = { at: -1, l: [] }, held = new Map(), lines = new Map(), timer = null, polled = 0, nextAsk = 0, loading = null;
  const S = { rev: 0, missing: false, busy: false, sel: null, get on() { return !!G.agents?.on && !!G.char && Net.hasServerCharacter(); }, get board() { return board; } };
  const changed = () => { S.rev++; }, secs = () => (now() + skew) / 1000, prof = () => G.char.prof;
  S.now = secs;
  const refuse = m => { say(m, 'warn'); return false; };
  const absent = r => r.status === 404 && /function|no such call|schema/i.test(r.error || '');

  // ---------------------------------------------------------------- what they want, and who
  /** Every order that stands, each with its buyer: { ...order, who: { id, name, cls, level } }. */
  S.all = () => {
    if (!S.on) return [];
    // by the level of the cast, not the one it has earned with you (js/growth.js): everybody sees the same one ask
    const m = Math.floor(secs() / 20); if (cache.at === m && cache.server === G.server.id) return cache.l;
    const crowd = G.agents.list().map(a => ({ ...a, base: G.agents.get(a.id)?.a.base ?? a.level, i: +a.id.split(':')[2] })), load = new Map(), was = held, l = ordersAt(G.server.id, secs()); held = new Map();
    const suits = (o, a) => (!o.cls || a.cls === o.cls) && a.base >= o.level, give = (o, a) => { o.who = a; held.set(o.key, a.id); load.set(a.id, (load.get(a.id) || 0) + 1); };
    for (const o of l) { const a = was.has(o.key) && crowd.find(a => a.id === was.get(o.key)); if (a && suits(o, a)) give(o, a); }      // whoever asked goes on asking
    for (const o of l) if (!o.who) {
      let best = null, bs = Infinity;
      for (const a of crowd) { const s = Math.abs(a.base - o.level) + (suits(o, a) ? 0 : 100) + (o.cls && a.cls !== o.cls ? 100 : 0) + (load.get(a.id) || 0) * 30 + a.i / 1000; if (s < bs) { bs = s; best = a; } }
      if (best) give(o, best);
    }
    cache = { at: m, server: G.server.id, l: l.filter(o => o.who) }; return cache.l;
  };
  const buyer = o => { const id = S.all().find(x => x.key === o.key)?.who.id || held.get(o.key), l = G.agents.list(); return l.find(a => a.id === id) || l.filter(a => !o.cls || a.cls === o.cls).sort((a, b) => Math.abs(a.level - o.level) - Math.abs(b.level - o.level))[0] || l[0] || null; };
  /** The orders you have taken, with whoever asks: theirs for good, and somebody like them if they left. */
  S.jobs = () => (S.on ? (board?.jobs || []).filter(j => j.due > secs()).map(j => { const kept = who.get(j.key), a = kept && G.agents.list().find(a => a.id === kept) || buyer(j); if (a) who.set(j.key, a.id); return { ...j, who: a }; }) : []);
  const who = new Map();
  S.job = key => S.jobs().find(j => j.key === key) || null;
  S.skill = o => (Craft.knows(prof(), o.prof) ? I.craftSkill(prof(), o.prof) : null);
  /** 'can' make it, 'soon', 'later' or 'other' (not your profession). */
  S.reach = o => { const s = S.skill(o); return s == null ? 'other' : s >= o.skill ? 'can' : s >= o.skill - COMMISSION.soon ? 'soon' : 'later'; };
  const taken = o => (board?.jobs || []).some(j => j.key === o.key), done = o => (board?.done || []).includes(o.key);
  /** What is asked for and you have not taken. */
  S.list = () => S.all().filter(o => !taken(o) && !done(o));
  const mine = o => ['can', 'soon'].includes(S.reach(o));
  /** What one agent wants from somebody like you: for its menu. */
  S.from = id => (S.on ? [...S.jobs().filter(j => j.who?.id === id), ...S.list().filter(o => o.who.id === id && mine(o))] : []);
  S.find = key => S.job(key) || S.all().find(o => o.key === key) || null;

  // ---------------------------------------------------------------- your bag against an order
  const row = (it, qty = it.qty || 1) => ({ kind: it.type, def: it.id, base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, stats: it.stats, crafter: it.crafter, qty });
  /** What you would hand over: the plainest pieces that will do, those in protected slots last. { items: [{ it, qty }], have, pay } */
  S.pick = o => {
    const bag = G.char.bag, l = bag.slots.map((it, i) => ({ it, i })).filter(({ it }) => it && (it.type === 'gear' || it.type === 'consumable') && fits(o, row(it), G.char.name))
      .sort((a, b) => bag.protected.includes(a.i) - bag.protected.includes(b.i) || (a.it.quality || 0) - (b.it.quality || 0) || (a.it.qty || 1) - (b.it.qty || 1));
    const own = o.kind === 'dish' ? board?.cooked?.[o.item] || 0 : Infinity, have = Math.min(own, l.reduce((n, { it }) => n + (it.qty || 1), 0)), items = [];
    let left = o.qty, worth = 0; if (have >= o.qty) for (const { it } of l) { if (!left) break; const n = Math.min(left, it.qty || 1); items.push({ it, qty: n }); left -= n; worth += worthOf(row(it, n)); }
    return { items, have: Math.min(have, o.qty), pay: items.length ? payFor(o, worth) : o.pay };
  };
  S.near = id => { const p = G.agents.whereIs(id); return !!p && Math.hypot(p.x - G.hero.x, p.z - G.hero.z) <= WAYS.reach; };
  /** Where you could hand it over from here: 'buyer', 'supplier' or null. */
  S.place = o => (o.who && S.near(o.who.id) ? 'buyer' : G.nearSmith() ? 'supplier' : null);

  // ---------------------------------------------------------------- the server
  function take(b) { if (!b) return; board = b; skew = b.now * 1000 - now(); if (Math.abs(skew) < 3000) skew = 0; polled = now(); cache.at = -1; changed(); }
  S.refresh = () => { if (!S.on) return Promise.resolve(false); return (loading ||= Net.trade('commissionBoard').then(r => { polled = now(); if (r.ok) { S.missing = false; take(r.data); } else if (absent(r)) { S.missing = true; changed(); } return r.ok; }).finally(() => { loading = null; })); };
  async function call(fn, ...a) {
    if (S.busy) return null; S.busy = true; changed();
    try {
      let r; for (let k = 0; k < 3; k++) { r = await Net.trade(fn, ...a); if (r.ok || r.skipped || (r.status && r.status < 500)) break; await new Promise(f => setTimeout(f, 800 * (k + 1))); }      // no answer: the same again, which is never done twice
      if (!r.ok) { refuse(absent(r) ? 'Nobody takes crafting orders on this server yet.' : cap(r.error) || 'The server did not answer. Try again.'); return null; }
      return r.data;
    } finally { S.busy = false; changed(); }
  }
  S.take = async key => {
    const o = S.all().find(x => x.key === key), d = await call('commissionTake', key); if (!d) return false;
    if (o) who.set(key, o.who.id); take(d); if (o) say(`Order taken: ${thing(o)} for ${o.who.name}, ${o.pay}g. It is yours for a day.`, 'quest'); return true;
  };
  S.drop = async key => { const o = S.job(key), d = await call('commissionDrop', key); if (!d) return false; take(d); if (o) say(`You gave back the order for ${thing(o)}.`); if (G.char.flags.questPin === PIN + key) delete G.char.flags.questPin; return true; };
  S.deliver = async key => {
    const o = S.job(key); if (!o) return refuse('You have not taken that order.');
    const at = S.place(o), p = S.pick(o), no = G.trade?.unfit(o.who);
    if (no) return refuse(no[1].replace(/ to trade/, ''));
    if (!at) return refuse(`Take it to ${o.who?.name || 'the buyer'}, or leave it with any crafting supplier.`);
    if (!p.items.length) return refuse(`You do not have ${thing(o)} of your own making.`);
    if (G.trade?.on) return refuse('Finish your trade first.');
    Net.trustBag?.(G.char); if (!p.items.every(({ it }) => canOffer(it))) return false;
    const char = G.char, d = await call('commissionDeliver', key, p.items.map(({ it, qty }) => ({ id: it.netId, qty }))); if (!d) { G.syncServer?.({ flush: false }); return false; }
    if (G.char !== char) return true;
    if (!Net.isOnline()) {      // offline nobody reads the bag again: what the little server took goes from it, and the pay in
      for (const { it, qty } of p.items) { const i = char.bag.slots.findIndex(x => x?.netId === it.netId); if (i < 0 || d.again) continue; if ((it.qty || 1) > qty) it.qty -= qty; else char.bag.slots[i] = null; }
      if (!d.again) char.gold += d.pay + d.tip;
    }
    if (d.skill != null) { if (o.prof === 'cooking') prof().secondary.cooking = d.skill; else if (prof().primary === o.prof) prof().primarySkill = d.skill; }
    if (!d.again && d.xp) gainXp(d.xp);
    say(`Order filled: ${thing(o)} for ${o.who?.name || 'the buyer'}. +${d.pay}g${d.tip ? ` and a tip of ${d.tip}g` : ''}${d.xp ? `, +${d.xp} XP` : ''}${d.skill_up ? ` (skill ${d.skill})` : ''}.`, 'loot');
    if (at === 'buyer') G.agents.tradeSay(o.who.id, d.tip ? orderLine('tip', d, random) : orderLine('thanks', o, random));
    if (char.flags.questPin === PIN + key) delete char.flags.questPin;
    who.delete(key); if (d.state) take(d.state); else S.refresh();
    if (Net.isOnline()) await G.syncServer?.({ flush: false }); G.save?.(); changed(); return true;
  };

  // ---------------------------------------------------------------- the quest arrow and the tracker (js/main.js)
  S.pinId = key => PIN + key;
  /** For the tracker: { id, title, heading, text, done }. */
  S.rows = () => S.jobs().map(o => { const p = S.pick(o); return { id: PIN + o.key, title: thing(o), heading: thing(o), done: p.have >= o.qty, text: p.have >= o.qty ? `Hand it to ${o.who?.name}, or to any crafting supplier` : `Make it for ${o.who?.name} ${p.have}/${o.qty}` }; });
  /** The pin of an order: { id, title, hint, goal } or null. goal: { x, z, zone, label, name }, where to walk with it. */
  S.pin = id => {
    if (!id?.startsWith(PIN)) return null; const o = S.job(id.slice(PIN.length)); if (!o) return board || !S.on ? null : { id, title: 'Crafting order', hint: 'One moment...' };
    const title = thing(o); if (S.pick(o).have < o.qty) return { id, title, hint: 'Make it: Crafting orders, in the Professions window' };
    const zone = G.mode === 'town' ? 'town' : G.zoneId, p = o.who && G.agents.whereIs(o.who.id);
    const shops = G.mode === 'town' || G.mode === 'field' ? G.interactables().filter(x => x.kind === 'smithy' || x.kind === 'supplies') : [], d = x => Math.hypot(x.x - G.hero.x, x.z - G.hero.z);
    const s = shops.sort((a, b) => d(a) - d(b))[0];
    if (p && (!s || d(p) < d(s) + 60)) return { id, title, hint: '', goal: { x: p.x, z: p.z, zone, label: `Hand it to ${o.who.name}`, name: o.who.name } };
    return { id, title, hint: 'Hand it to a crafting supplier', goal: s ? { x: s.x, z: s.z, zone, label: 'Leave it with the crafting supplier', name: 'the crafting supplier' } : null };
  };

  // ---------------------------------------------------------------- asking
  /** Somebody who asks in trade chat instead of the usual talk: { id, text }, or null. Only for work you could take. */
  S.chat = () => {
    if (!board || S.missing || random() > WAYS.chat || !dayLeft()) return null;
    const l = S.list().filter(mine); if (!l.length) return null;
    const o = l[Math.floor(random() * l.length)]; return { id: o.who.id, text: note(o, orderLine('chat', o, random)) };
  };
  const dayLeft = () => board.day.left > 0 && board.day.gold_left > 0 && (board.jobs || []).length < COMMISSION.open;
  const note = (o, text) => { lines.set(`${o.who.name}: ${text}`, o.key); if (lines.size > 60) lines.delete(lines.keys().next().value); return text; };
  /** The order a line of chat is about (js/ui-chat.js makes it something to click). */
  S.keyOf = msg => { if (!lines.size) return null; const m = /^\[\w+\] (.+)$/s.exec(msg), k = m && lines.get(m[1]); return k && S.find(k) ? k : null; };
  function askYou(t) {
    const wait = ([a, b]) => (a + random() * (b - a)) * 1000;
    if (!nextAsk) { nextAsk = t + wait(WAYS.first); return; }
    if (t < nextAsk || !board || S.missing || !dayLeft() || G.trade?.on || G.trade?.asks.length || G.trade?.unfit() || G.popup || G.deathReport || G.hero.moving) return;
    const l = S.list().filter(mine), p = l.length && G.agents.idleNear(WAYS.near, id => l.some(o => o.who.id === id)); if (!p) return;
    nextAsk = t + wait(WAYS.ask); G.agents.tradeSay(p.id, note(l.find(o => o.who.id === p.id), orderLine('ask', l.find(o => o.who.id === p.id), random))); changed();
  }
  S.askSoon = () => { nextAsk = 1; };      // tests
  S.tick = () => {
    if (!S.on || G.mode === 'title') return; const t = now();
    if (t - polled > (board ? WAYS.poll * 5 : S.missing ? WAYS.poll * 3 : 8) * 1000) S.refresh();
    if (G.hero && G.char) askYou(t);
  };
  S.start = () => { S.stop(); board = null; S.missing = false; cache.at = -1; held = new Map(); who.clear(); lines.clear(); polled = nextAsk = 0; skew = 0; timer = every(S.tick, 1000); changed(); };
  S.stop = () => { clearInterval(timer); timer = null; };
  G.commissions = S; return S;
}
export { PROFS };
