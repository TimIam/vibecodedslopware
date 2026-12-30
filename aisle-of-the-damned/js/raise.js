// Bringing the fallen back out in the world. In a dungeon a fallen groupmate lies in the fight, and combat.js does it all;
// out here the fallen is a ghost somewhere else (js/ghost.js), and only their body, or the ghost, is near the healer.
//
//   healer   G.soulFor(range): who the skill would bring back, as a stand-in combat.js can cast on (w.souls). When the cast
//            is through, G.raise(who) asks the server (PvP: aotd.raise_player keeps who and where) and
//            sends the offer over the server's channel.
//   fallen   G.raiseOffer = { from, zone, x, z, until }; main.js asks the player; G.acceptRaise() stands them up at their
//            body when it lies by the healer, else where their ghost is when that is near, else at the healer's feet.
//            On a PvP server aotd.rise moves them: no client says where a player is.
import { RAISES } from './classes.js';

export const RAISE = { offer: 60, near: 17 };      // seconds an offer stands; metres from the healer one can be stood up in (the server allows 18)
export const raiseSkill = cls => RAISES[cls] || null;

export function attachRaise(G, { say, refuse, net }) {
  const here = () => (G.mode === 'field' ? G.zoneId : G.mode), outdoors = () => G.mode === 'field' || G.mode === 'town';
  const pvp = () => net.isOnline() && G.char.ruleset === 'pvp';
  const words = (r, or) => { const s = String(r?.error || '').replace(/^\d{3}\s*/, ''); return s ? s[0].toUpperCase() + s.slice(1) + '.' : or; };
  G.raiseOffer = null;
  const called = new Map();      // whom you called back, and when: the next cast is for somebody else first

  // ---------- the healer
  G.soulFor = range => {
    if (!outdoors() || !G.hero) return null;
    const h = G.hero, zone = here(), list = [];
    for (const f of net.fallen()) {
      if (G.social?.ignores(f.id)) continue;
      for (const p of [f.body, f.ghost]) {
        const d = p?.zone === zone ? Math.hypot(p.x - h.x, p.z - h.z) : Infinity;
        if (d <= range) { list.push({ f, p, d, first: G.picked?.id === f.id ? 0 : (Date.now() - (called.get(f.id) ?? -1e12) < RAISE.offer * 1000 ? 2 : 0) + (G.social?.inGroup(f.id) ? 1 : 2) }); break; }
      }
    }
    const best = list.sort((a, b) => a.first - b.first || a.d - b.d)[0]; if (!best) return null;
    const { f, p } = best, soul = { id: 'soul:' + f.id, soul: f.id, name: f.name, kind: 'soul', team: h.team, alive: false, x: p.x, y: p.z, z: p.z, raise: () => G.raise(f) };
    G.world.souls = new Map([[soul.id, soul]]);
    return soul;
  };
  G.raise = async who => {
    const ch = G.char, h = G.hero, at = { zone: here(), x: h.x, z: h.z };
    if (!net.fallen().some(f => f.id === who.id)) { say(`${who.name} is already back.`); return { ok: false }; }
    if (pvp()) {
      await G.fieldSettle?.();
      const r = await net.horse('raisePlayer', who.id);
      if (G.char !== ch) return { ok: false };
      if (!r?.ok) { say(words(r, `${who.name} could not be reached.`), 'warn'); return { ok: false }; }
    }
    called.set(who.id, Date.now());
    net.sendRaise({ to: who.id, zone: at.zone, x: at.x, z: at.z });
    say(`You call ${who.name} back. It is up to them now.`, 'party');
    return { ok: true };
  };

  // ---------- the fallen
  net.onRaise(m => {
    if (!G.char?.ghost || !raiseSkill(m.cls) || G.social?.ignores(m.id)) return;
    if (typeof m.zone !== 'string' || !Number.isFinite(m.x) || !Number.isFinite(m.z)) return;
    G.raiseOffer = { from: m.name, zone: m.zone, x: m.x, z: m.z, until: Date.now() + RAISE.offer * 1000 };
    say(`${m.name} can bring you back to life.`, 'party');
  });
  G.acceptRaise = async () => {
    const o = G.raiseOffer, g = G.char?.ghost, ch = G.char; G.raiseOffer = null;
    if (!o || !g) return { ok: false };
    if (Date.now() > o.until) { refuse('That offer has run out.'); return { ok: false }; }
    G.deathReport = null;      // before the server is asked: main.js opens the death card again while there is one
    const by = p => p.zone === o.zone && Math.hypot(p.x - o.x, p.z - o.z) <= RAISE.near;
    const body = by(g), me = { zone: here(), x: G.hero.x, z: G.hero.z }, open = !G.flight?.on || G.world.canStand?.clearLine?.(o.x, o.z, me.x, me.z) !== false,      // a ghost may hang behind a wall or over a roof: then at the healer's feet
      to = body ? { zone: g.zone, x: g.x, z: g.z } : by(me) && open ? me : { zone: o.zone, x: o.x, z: o.z };
    if (pvp()) {
      try {
        await G.fieldSettle?.(); G.fieldHold = true;
        const r = await net.horse('rise', to.x, to.z);
        if (G.char !== ch) return { ok: false };
        if (!r?.ok) { say(words(r, 'You could not be brought back. Run to your body.'), 'warn'); return { ok: false }; }
      } finally { G.fieldHold = false; }
    }
    if (G.char.ghost !== g) return { ok: false };
    G.landAt(to.zone, to.x, to.z);
    const r = await G.comeAlive({ at: body ? 'body' : 'raised', health: raiseSkill('mender').resurrect.hpPct, note: `${o.from} brought you back to life.` });
    G.world.fx.push({ type: 'resurrect', id: G.hero.id, src: G.hero.id, x: G.hero.x, z: G.hero.z });
    return r;
  };
  const step = G.step;
  G.step = dt => { step(dt); if (G.raiseOffer && (!G.char?.ghost || Date.now() > G.raiseOffer.until)) G.raiseOffer = null; };
}
