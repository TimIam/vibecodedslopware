// Buying back what you sold to a shopkeeper. The last KEEP things you sold to an NPC, for DAYS days, each for exactly
// what you were paid, and the very same item: rolls, maker, provenance, a mushroom's sealed kind.
// Online the server keeps the list and moves the item and the gold (aotd.buyback, sell_to_vendor, buy_back in
// supabase/migrations/20261225120000_aotd_buy_back.sql); offline it is in the character's save, by the same rules.
// js/ui-buyback.js draws it.
import { firstFree } from './bag.js';
export const KEEP = 12, DAYS = 7;
const LIFE = DAYS * 86400e3, FIGHT = 12;      // seconds: what is sold in a fight with another player is gone

// ---------------------------------------------------------------- pure
export const fresh = (rows, now) => (Array.isArray(rows) ? rows : []).filter(r => r?.item && r.price >= 1 && now - r.at < LIFE).slice(0, KEEP);
export const remember = (rows, row, now) => fresh([row, ...(rows || [])], now);
// Where it goes: the slot it was sold from if that is free, else the first free one, else -1.
export const homeSlot = (bag, was) => { const k = firstFree(bag); return k >= 0 && Number.isInteger(was) && was >= 0 && was < (bag.size || bag.slots.length) && !bag.slots[was] ? was : k; };

// A story step can count what you sell to a shopkeeper. The same goods count once: what counted and was bought back
// does not count again. book: { counted, credit }, units by item, kept in the save.
const key = it => (it.type === 'gear' ? 'g:' + (it.netId || it.uid) : `${it.type}:${it.id}`);
const add = (map, k, n) => { const v = (map[k] || 0) + n; if (v > 0) map[k] = v; else delete map[k]; };
export const newBook = () => ({ counted: {}, credit: {} });
export const owedUnits = (book, it) => Math.min(book.credit[key(it)] || 0, it.qty || 1);           // of these, how many have counted before
export function soldUnits(book, it, spent, counted) { add(book.credit, key(it), -spent); add(book.counted, key(it), spent + counted); }
export function boughtUnits(book, it) { const n = Math.min(book.counted[key(it)] || 0, it.qty || 1); add(book.counted, key(it), -n); add(book.credit, key(it), n); }

// ---------------------------------------------------------------- in the game
export function attachBuyback(G, { say, Net, flushClaim, storyEvt, now = Date.now }) {
  // state: 'ok' | 'off' (this server does not do it yet) | 'lost' (it did not answer). rev: the list changed.
  const B = G.buyback = { rows: [], state: 'ok', rev: 0, busy: null };
  let who = null, off = false, selling = Promise.resolve();
  const book = () => { const b = G.char.soldBook; return b?.counted && b.credit ? b : (G.char.soldBook = newBook()); };
  B.list = () => {
    if (!Net.isOnline()) return fresh(G.char?.buyback, now());
    return who === G.char ? fresh(B.rows, now()) : [];
  };
  B.on = () => !Net.isOnline() || !off;
  // Online: ask for the list (a counter was opened, or something was sold).
  B.refresh = async () => {
    if (!Net.isOnline() || off) return;
    const ch = G.char, r = await Net.buybackList();
    if (ch !== G.char) return;
    if (r.ok) { B.rows = r.rows; B.state = 'ok'; who = ch; }
    else if (r.missing) { off = true; B.state = 'off'; }
    else if (!r.skipped) { B.state = 'lost'; if (who !== ch) { B.rows = []; who = ch; } }
    B.rev++;
  };
  // Something was sold (game.js sellToVendor). slot: where it lay. sent: the server's answer on its way.
  B.sold = (it, price, slot, sent) => {
    const b = book(), spent = owedUnits(b, it), left = (it.qty || 1) - spent;
    const hit = left > 0 && storyEvt({ type: 'vendor_sell', id: it.id, itemType: it.type, qty: left, price })?.length;
    soldUnits(b, it, spent, hit ? left : 0);
    if (!Net.isOnline()) {
      if (G.time - (G.lastPlayerDmg ?? -999) < FIGHT) say('Sold in the middle of a fight: the shopkeeper will not keep it for you.', 'warn');
      else G.char.buyback = remember(G.char.buyback, { id: (it.uid ||= 'u' + now().toString(36) + (G.built++).toString(36)), item: it, price, slot, at: now() }, now());
      B.rev++;
      return;
    }
    selling = Promise.all([selling, sent.then(r => {
      if (!r?.ok) return;
      if (r.data?.buyback === false) say('Sold in the middle of a fight: the shopkeeper will not keep it for you.', 'warn');
      else if (r.data?.buyback) return B.refresh();
    }).catch(() => { })]);
  };
  B.buy = async id => {
    const fail = reason => { say(reason, 'warn'); return { ok: false, reason }; };
    if (G.buying) return { ok: false, reason: 'busy' };
    const ch = G.char, row = B.list().find(r => r.id === id), here = () => ch === G.char && G.hero?.alive && !G.pvp?.active && G.nearVendor();
    if (!row) return fail('The shopkeeper no longer has that.');
    if (!here()) return fail('Move back to the shopkeeper to trade.');
    if (ch.gold < row.price) return fail(`You need ${row.price}g to buy that back. You have ${ch.gold}g.`);
    if (homeSlot(ch.bag, row.slot) < 0) return fail('Your bag is full. Make room first.');
    if (Net.isOnline()) {
      G.buying = true; B.busy = id;
      try {
        await flushClaim(); await selling;
        if (!here()) return fail('Trade interrupted.');
        const r = await Net.buyBack(id);
        if (!r.ok) { B.refresh(); return fail(r.error?.replace(/^\d+ /, '') || 'The shopkeeper did not answer. Try again.'); }
        boughtUnits(book(), row.item);
        B.rows = B.rows.filter(x => x.id !== id); B.rev++;
        const sync = await G.syncServer({ flush: false });
        if (!sync?.ok) return fail('You have it back. Reconnect to refresh your bag.');
      } finally { G.buying = false; B.busy = null; B.rev++; }
    } else {
      ch.buyback = B.list().filter(r => r !== row);
      ch.gold -= row.price;
      ch.bag.slots[homeSlot(ch.bag, row.slot)] = row.item;
      boughtUnits(book(), row.item);
      B.rev++;
      if (row.item.netId) Net.buyBack(row.item.netId);      // net.js's offline world follows
    }
    say(`Bought back ${row.item.name} for ${row.price}g.`, 'gold');
    return { ok: true, paid: row.price };
  };
  return B;
}
