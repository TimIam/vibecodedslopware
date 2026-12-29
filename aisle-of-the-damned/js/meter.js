// Aisle of the Damned: who did how much damage and healing in the fight, for the meter beside the action bar (js/ui-meter.js).
// It listens to the same events the floating numbers are drawn from (G.meter.hear, called for each one in G.step), so what it
// adds up is what stood over the heads. No DOM.
//
//   A fight    starts with the first blow between your group and an enemy, given or taken. It is over 5 s after the last one (the
//              game's own "in combat"), or later while an enemy is still after one of you, but 15 s at the most. Another world
//              ends it at once. The last fight stays to be read until the next one starts.
//   Per second damage: over the time from the first blow to the last. Healing: to the last blow or heal, whichever came later, so
//              topping everybody up afterwards does not thin out the damage. Never less than one second.
//   Counted    a pet or a turret toward its owner; health really given back, never overhealing; songs and chants for whoever
//              sings (combat.js 'regen'); potions. A blow counts as the number you see, the last one too.
//   Not known  a real player's fighting outside a shared dungeon: their game does not tell ours. They have null, not 0.
export const METER = { gap: 5, held: 15, least: 1 };

export function createMeter(G) {
  let fight = null, rev = 0;
  const world = () => G.world, byId = id => (id == null ? null : world()?.byId(id) || null);
  // whose row somebody belongs in: the hero's, a member's, or nobody's
  function whose(e) {
    for (let i = 0; e && i < 4; i++) {
      if (e === G.hero) return { key: 'me', e };
      if (e.kind === 'ally' && e.partyId != null) return { key: String(e.partyId), e };
      if (e.ownerId == null) return null;
      e = byId(e.ownerId);
    }
    return null;
  }
  const here = p => p.me || !p.real || !!world()?.ents.some(e => e.kind === 'ally' && e.real && e.partyId === p.id);
  const look = f => { for (const p of G.party) if (!f.known.has(keyOf(p)) && here(p)) { f.known.add(keyOf(p)); rev++; } };
  const keyOf = p => (p.me ? 'me' : String(p.id));
  function begin() { fight = { on: true, world: world(), from: G.time, blow: G.time, healed: G.time, looked: G.time, rows: new Map(), known: new Set() }; look(fight); }
  function row(w) {
    let r = fight.rows.get(w.key);
    if (!r) { fight.rows.set(w.key, r = { key: w.key, name: w.e.name, cls: w.e.cls || w.e.classId, damage: 0, healing: 0 }); fight.known.add(w.key); }
    return r;
  }
  function end() { if (fight?.on) { fight.on = false; rev++; } }
  const hunted = () => { const w = world(); return w.ents.some(e => e.alive && e.isMonster && e.autoTarget != null && !e.evading && whose(byId(e.autoTarget))); };

  return {
    /** One event of the fight, as G.fx has it: dmg, heal or regen ({ type, src, id, amount }). */
    hear(ev) {
      if ((ev.type !== 'dmg' && ev.type !== 'heal' && ev.type !== 'regen') || !(ev.amount > 0)) return;
      if (fight?.on && fight.world !== world()) end();
      const src = byId(ev.src), tgt = byId(ev.id); if (!src || !tgt) return;
      if (ev.away && ev.pre && !src.puppet) return;                 // our own blow or heal, told back to us: it is counted
      const w = whose(src);
      if (ev.type === 'dmg') {
        if (src.team === tgt.team || (!w && !whose(tgt))) return;
        if (!fight?.on) begin();
        fight.blow = G.time; if (w) row(w).damage += ev.amount;
      } else {
        if (!w || !fight?.on || src.team !== tgt.team) return;      // resting between fights is no healing
        fight.healed = G.time; row(w).healing += ev.amount;
      }
      rev++;
    },
    /** Once a step. */
    tick() {
      if (!fight?.on) return;
      if (fight.world !== world()) return end();
      if (G.time - fight.looked >= 1) { fight.looked = G.time; look(fight); }
      const quiet = G.time - fight.blow; if (quiet > METER.held || (quiet > METER.gap && !hunted())) end();
    },
    end, clear() { fight = null; rev++; },
    /** Goes up whenever a number changed. */
    get rev() { return rev; },
    get on() { return !!fight?.on; },
    /** Seconds the fight has gone on, for 'damage' or 'healing'; 0 before the first one. */
    secs(what = 'damage') { return fight ? Math.max(METER.least, (what === 'healing' ? Math.max(fight.blow, fight.healed) : fight.blow) - fight.from) : 0; },
    /** Everybody, most first: [{ key, name, cls, me, total, per, part }]. total is null where this game does not know it; part is of everybody's. */
    list(what = 'damage') {
      const secs = this.secs(what), out = [], seen = new Set();
      const add = (key, name, cls, me) => {
        seen.add(key); const r = fight?.rows.get(key), total = r ? r[what] : fight?.known.has(key) ? 0 : null;
        out.push({ key, name, cls, me, total, per: total == null ? null : total / secs, part: 0 });
      };
      for (const p of G.party) add(keyOf(p), p.name, p.cls, !!p.me);
      if (!seen.has('me') && G.char) add('me', G.char.name, G.char.cls, true);
      for (const r of fight?.rows.values() || []) if (!seen.has(r.key)) add(r.key, r.name, r.cls, false);      // left since, or another player's hired help
      const all = out.reduce((n, r) => n + (r.total || 0), 0); for (const r of out) r.part = all ? (r.total || 0) / all : 0;
      return out.sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
    },
  };
}
