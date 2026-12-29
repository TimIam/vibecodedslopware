// The siege endgame on an online server (docs/SIEGE.md, supabase/migrations/20261227*). There the database holds the keeps: this
// sends what the player did and hands back the state in the shape of rules.js, its hours moved to this machine's clock.
//
//   siegeNet(Net) -> { state(), hit(keep, target, amount), take(keep), repair(keep, door), raidKills(keep, n), travel(zone), buy(offer), setFlag(flag) }
//   Net is js/online.js. Each answers { ok, data, error } and never throws:
//   { ok: true, data }                       data.state: the new state (state() answers it as data itself); extras: depthsOpen, inside, syndicate
//   { ok: false, reason, error, data }       the rules said no: a code of rules.js REASON_TEXT or REASONS below, with the state as it is
//   { ok: false, error }                     the server refused or did not answer
//   { ok: false, offline: true }             no server: the game runs on rules.js
//   { ok: false, missing: true }             a server that does not know the sieges yet
import { REASON_TEXT } from './rules.js';

export const REASONS = {
  shut: 'The way down is shut. It opens to whoever holds all four keeps.', hold: 'Hold the flag a little longer.', flag: 'Stand at the flag.',
  gold: 'You have not enough gold.', slow: 'Give the mortar a moment to dry.',
};
export const textOf = reason => REASON_TEXT[reason] || REASONS[reason] || 'The keep will not have it.';

const HOURS = ['since', 'lockUntil', 'touched', 'nextRaid'];
/** The server's answer -> the state of rules.js, plus { depthsOpen, inside, syndicate }. now: this machine's clock when it came. */
export function stateFromServer(s, now = Date.now()) {
  if (!s?.keeps) return null;
  const off = now - s.now, on = t => (t ? t + off : t), keeps = {};
  for (const [id, k] of Object.entries(s.keeps)) {
    keeps[id] = { ...k, raid: k.raid ? { ...k.raid, at: on(k.raid.at), until: on(k.raid.until) } : null };
    for (const h of HOURS) keeps[id][h] = on(k[h]);
  }
  return { ruleset: s.ruleset, keeps, depthsOpen: !!s.depths_open, inside: !!s.inside, syndicate: s.syndicate || null };
}

export function siegeNet(Net) {
  // beat: a PvE server knows where you stand by the heartbeat, so a fresh one goes first (js/online.js horse())
  async function call(fn, args, beat = false) {
    const net = Net?._net?.(), me = Net?.selfId?.();
    if (!me || !net || net.mode === 'offline' || Net.isOnline?.() === false) return { ok: false, offline: true };
    let r;
    if (beat) r = await Net.horse(fn, ...args);
    else { try { r = { ok: true, data: await net[fn](me, ...args) }; } catch (e) { r = { ok: false, error: e?.message || String(e), status: e?.status ?? null, code: e?.code }; } }
    if (!r?.ok) {
      const error = String(r?.error || r?.skipped || 'the server did not answer').replace(/^\d{3}\s*/, '');
      return r?.code === 'PGRST202' || /could not find the function/i.test(error) ? { ok: false, missing: true, error } : { ok: false, error, status: r?.status ?? null };
    }
    const d = r.data || {}, data = fn === 'siegeState' ? stateFromServer(d) : d.state ? { ...d, state: stateFromServer(d.state) } : d;
    return d.ok === false ? { ok: false, reason: d.reason, error: textOf(d.reason), data } : { ok: true, data };
  }
  return {
    state: () => call('siegeState', []),
    hit: (keep, target, amount) => call('siegeHit', [keep, target, Math.round(amount)]),
    take: keep => call('siegeTake', [keep], true),
    repair: (keep, door) => call('siegeRepair', [keep, door], true),
    raidKills: (keep, n) => call('siegeRaidKills', [keep, n]),
    travel: zone => call('siegeTravel', [zone], true),
    buy: offer => call('siegeBuy', [offer], true),
    setFlag: flag => call('setSyndicateFlag', [flag]),
  };
}
