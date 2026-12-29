// The corpse run, on the game object (js/corpse.js has the rules). No DOM: main.js draws the bodies, the compass
// arrow, the map marker and the death card from what is here.
//
//   G.leaveBody(spot, items, killer)  a death: the items are already out of the bag; makes the body (online: the
//                                     server's, through report_death) and returns the local one
//   G.bodies()                        your bodies, newest first; G.otherBodies: other players' (PvP, your zone)
//   G.bodyHere()                      the one to point at (corpse.js pointAt)
//   G.recoverBody(id)                 take back what fits (anyone's body on PvP, only yours on PvE)
//   G.refreshBodies()                 online: ask the server (my_bodies), which also files expired PvE bodies
//   G.lostFound()                     what waits at the Counting House; G.collectLostFound() takes it to the bag
//   G.bodyTick()                      once a second: offline expiry, online a refresh when a clock runs out
//
// Online, nothing here ever leaves the bag out of step with the server: the dropped items leave the bag before the
// report, syncs wait for the report (G.deathBusy), loot still being claimed is claimed first so the body takes it
// too, and a report that fails puts everything back in the bag.
import { firstFree } from './bag.js';
import * as Corpse from './corpse.js';
import * as Net from './online.js';
import { legendaryOf } from './net.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// A failed request worth sending again: no answer, a server error, a timeout or "slow down". A refusal (4xx) is final.
export const retryable = r => !r.ok && !r.skipped && (!r.status || r.status >= 500 || r.status === 408 || r.status === 429);

export function attachCorpseRun(G, { say, addToBag, flushClaim }) {
  const server = () => Net.hasServerCharacter();
  let seq = 0, lastAt = 0;
  G.otherBodies = [];
  const faces = new Map();        // server body -> the way you stood when you fell (this session only; the server does not keep it)
  const list = () => (G.char.bodies ||= []);
  const owner = () => (server() ? Net.selfId() : G.char.name);
  const zoneName = z => G.zoneName?.(z) || z;

  // a server corpse (corpse_json) as a body; `known` maps netId -> client item to keep (provenance, uids)
  function fromNet(c, known = new Map()) {
    const items = (c.items || []).map(row => { const it = known.get(row.id) || Net.itemFromNet(row); if (it) it.netId = row.id; return it; }).filter(Boolean);
    const at = Date.parse(c.created_at) || Date.now();
    return { id: c.id, net: true, owner: c.victim_id, ownerName: c.victim, ruleset: c.owner_only ? 'pve' : 'pvp', kind: c.kind || 'death',
      zone: c.zone, x: c.pos?.[0] ?? 0, z: c.pos?.[2] ?? 0, items, at, until: Date.parse(c.expires_at) || at + Corpse.CORPSE.pvpSecs * 1000,
      look: Corpse.lookFromNet(c.look, n => legendaryOf(n).legendary), face: faces.get(c.id) ?? null };
  }
  const mine = b => b.owner === owner();
  G.bodies = () => list().filter(b => mine(b) && b.items.length).sort((a, b) => b.at - a.at);
  G.bodyHere = () => Corpse.pointAt(list(), owner(), G.mode === 'field' ? G.zoneId : 'town');
  G.lostFound = () => (G.char.lostFound ||= []);

  G.leaveBody = (spot, items, killer = null) => {
    const ruleset = G.char.ruleset === 'pvp' ? 'pvp' : 'pve';
    const body = Corpse.makeBody({ id: 'b' + Date.now().toString(36) + (seq++), owner: owner(), ownerName: G.char.name, ruleset,
      zone: spot.zone, x: spot.x, z: spot.z, items, killer: killer?.name || null, at: lastAt = Math.max(Date.now(), lastAt + 1),
      look: Corpse.lookOf({ cls: G.char.cls, race: G.char.race, equip: G.char.equip, bag: G.hasLegendary?.('leg_bag_holding_on') }), face: G.hero?.face ?? null });
    if (!items.length) return null;
    list().push(body);
    if (server()) { body.pending = true; G.deathBusy = report(body).finally(() => { G.deathBusy = null; }); }
    return body;
  };

  async function report(body) {
    // loot still waiting for its claim gets its rows first (same objects: the ids land on the body's items too)
    await flushClaim({ sync: false });
    let r;
    for (let k = 0; k < 3; k++) { r = await Net.reportDeath(body.zone, body.x, body.z); if (r.ok || !retryable(r)) break; await sleep(700 * (k + 1)); }
    const i = list().indexOf(body);
    if (!r.ok) {
      // the server kept the bag as it was: so do we (never dropped on one side only)
      if (i >= 0) list().splice(i, 1);
      for (const it of body.items) if (!addToBag(it)) G.lostFound().push(it);
      say('The server did not record your death, so your bag is as it was.', 'warn');
      await G.syncServer({ flush: false, death: true });
      return r;
    }
    const c = r.data?.corpse === null ? null : r.data;
    if (i >= 0) list().splice(i, 1);
    if (c?.id && body.face != null) faces.set(c.id, body.face);
    if (c?.id) list().push(fromNet(c, new Map(body.items.filter(x => x.netId).map(x => [x.netId, x]))));
    // what the server did not put in the body is still in its bag (a slot it protects, loot it never confirmed):
    // back in ours too, before the sync lines the slots up
    const inBody = new Set((c?.items || []).map(row => row.id));
    for (const it of body.items) if (!it.netId || !inBody.has(it.netId)) if (!addToBag(it)) G.lostFound().push(it);
    if (!c?.id) say('Nothing stayed behind after all: those stacks are back in your bag.');      // the line about a body came before the server's answer
    await G.syncServer({ flush: false, death: true });
    if (G.deathReport && G.deathReport.body === body) {      // the card shows what the server put in the body
      const nb = c?.id ? list().at(-1) : null;
      Object.assign(G.deathReport, { body: nb, lost: nb ? nb.items : [], kept: G.char.bag.slots.filter(Boolean).length });
    }
    return r;
  }

  G.refreshBodies = async () => {
    if (!server()) return { ok: false, skipped: 'offline' };
    if (G.deathBusy) await G.deathBusy;
    const r = await Net.myBodies();
    if (!r.ok) return r;
    const known = new Map(list().flatMap(b => b.items).filter(x => x.netId).map(x => [x.netId, x]));
    G.char.bodies = [...list().filter(b => b.pending), ...(r.data.bodies || []).map(c => fromNet(c, known))];
    G.otherBodies = (r.data.others || []).map(c => fromNet(c));
    G.char.lostFound = (r.data.lost_found || []).map(row => { const it = Net.itemFromNet(row); if (it) { it.netId = row.id; it.bankSlot = row.slot; } return it; }).filter(Boolean);
    return r;
  };

  // A body you stand by, yours or (PvP) anyone's.
  const reach = b => G.hero && b.zone === (G.mode === 'field' ? G.zoneId : G.mode) && Math.hypot(b.x - G.hero.x, b.z - G.hero.z) <= Corpse.CORPSE.recoverRange + 0.5;
  G.bodiesInReach = () => [...list(), ...G.otherBodies].filter(b => b.items.length && reach(b));

  G.recoverBody = async id => {
    const b = list().find(x => x.id === id) || G.otherBodies.find(x => x.id === id);
    if (!b) return { ok: false, reason: 'that body is gone' };
    const me = owner(), why = Corpse.cannotLoot(b, me);
    if (why) { say(why[0].toUpperCase() + why.slice(1) + '.', 'warn'); return { ok: false, reason: why }; }
    if (b.pending) { say('Your body is still settling; try again in a moment.', 'warn'); return { ok: false, reason: 'pending' }; }
    const yours = mine(b);
    if (!server()) {
      const n = b.items.length, taken = Corpse.recover(b, it => addToBag(it));
      if (!b.items.length) list().splice(list().indexOf(b), 1);
      tell(taken.length, n, yours, b);
      return { ok: true, taken: taken.length, left: b.items.length };
    }
    if (G.deathBusy) await G.deathBusy;
    const r = await Net.lootCorpse(b.id);
    if (!r.ok) { say(String(r.error || 'Someone else got there first.').replace(/^\d{3}\s*/, ''), 'warn'); await G.refreshBodies(); return { ok: false, reason: r.error }; }
    // put each taken row where the server put it (so the offline world's slots line up), then sync
    const byNet = new Map(b.items.filter(x => x.netId).map(x => [x.netId, x]));
    for (const row of r.data.taken || []) {
      const it = byNet.get(row.id) || Net.itemFromNet(row); if (!it) continue;
      it.netId = row.id;
      const bag = G.char.bag.slots;
      if (row.slot >= 0 && row.slot < bag.length && !bag[row.slot]) bag[row.slot] = it; else { const k = bag.indexOf(null); if (k >= 0) bag[k] = it; }
    }
    const n = b.items.length;
    await G.syncServer({ flush: false });
    await G.refreshBodies();
    tell((r.data.taken || []).length, n, yours, b);
    return { ok: true, taken: (r.data.taken || []).length, left: r.data.left || 0 };
  };
  function tell(taken, n, yours, b) {
    const left = n - taken;
    if (!taken) say('Your bag is full: make room first.', 'warn');
    else say(`${yours ? 'You recovered your body' : `You looted ${b.ownerName}'s body`}: ${taken} stack${taken > 1 ? 's' : ''}${left ? `, ${left} left (bag full)` : ''}.`, 'loot');
  }

  // The Counting House hands back the Lost and Found (expired PvE bodies, and anything else in your bank).
  G.collectLostFound = async () => {
    const lf = G.lostFound();
    if (!lf.length) return { ok: true, taken: 0 };
    let taken = 0;
    if (!server()) {
      for (const it of [...lf]) { if (!addToBag(it)) break; lf.splice(lf.indexOf(it), 1); taken++; }
    } else {
      for (const it of [...lf]) {
        const k = firstFree(G.char.bag); if (k < 0) break;
        const r = await Net.moveItem(it.bankSlot, k, it, 'bank', 'bag');
        if (!r.ok) break;
        G.char.bag.slots[k] = it; delete it.bankSlot; lf.splice(lf.indexOf(it), 1); taken++;
      }
      await G.syncServer({ flush: false });
      await G.refreshBodies();
    }
    say(taken ? `The Counting House's Lost and Found hands back ${taken} stack${taken > 1 ? 's' : ''}${G.lostFound().length ? `; ${G.lostFound().length} still wait (bag full)` : ''}.` : 'Your bag is full: the Lost and Found keeps it for you.', taken ? 'loot' : 'warn');
    return { ok: true, taken };
  };

  let lastRefresh = 0;
  G.bodyTick = (now = Date.now()) => {
    if (!G.char) return;
    if (!server()) {
      const { live, toBank, lost } = Corpse.expire(list(), now);
      if (toBank.length || lost.length) {
        for (const b of list().filter(b => !live.includes(b) && b.items.length)) {
          if (Corpse.ownerOnly(b.ruleset)) say(`Your body in ${zoneName(b.zone)} was carried to the Counting House: ${b.items.length} stack${b.items.length > 1 ? 's' : ''} wait in its Lost and Found.`, 'warn');
          else say(`Your body in ${zoneName(b.zone)} rotted away with ${b.items.length} stack${b.items.length > 1 ? 's' : ''}.`, 'warn');
        }
        G.lostFound().push(...toBank);
      }
      G.char.bodies = live;
      return;
    }
    const due = list().some(b => !b.pending && now >= b.until);
    if ((due && now - lastRefresh > 5000) || now - lastRefresh > 30000) { lastRefresh = now; G.refreshBodies().catch(() => {}); }
  };
}
