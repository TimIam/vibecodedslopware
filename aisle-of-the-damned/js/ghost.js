// The ghost run. Die out in a field and you wake where the zone wakes everybody, but as a ghost: you fly back to where
// you fell and come alive there, with your things. No DOM: main.js draws the ghost from js/ghost-view.js.
//
//   G.char.ghost      null, or { zone, x, z, at, until, look, face, home: { zone, x, z } }: where you fell and where you woke.
//                     Saved with the character, so a reload changes nothing.
//   G.becomeGhost(spot)       before the respawn (game.js onHeroDeath; js/pvp.js when a player killed you)
//   G.comeAlive({ at, note, health }) at: 'body' (half health, and your body is recovered), 'here' (more gear wear), 'raised'
//                             (by a healer, js/raise.js), else quietly
//
// A ghost flies (js/fly.js) and takes the roads, and nothing else: no fighting, gathering, looting, doors or trolley.
// Monsters do not see it (combat.js canSee), nothing hurts it (dealDamage), and other players cannot attack it: it tells the
// server it is not exposed (js/field-session.js). Its pet and hired help are ghosts with it.
// Coming alive always puts you on your feet on free ground: by your body, where you woke, or where the healer reaches you. G.reentry says where
// the ghost was and where you stand, for the picture. Distances are flat, as everywhere: straight above your body is at your body.
// It ends by itself when the body's time is up, and through any door that is not a road (a group's dungeon).
// Duels and deaths in a dungeon or a yard make no ghost: there you wake by the door your body lies at.
import { CORPSE, lifeSecs, lookOf } from './corpse.js';

export const GHOST = { reach: 4, homeReach: 3, wait: 8, health: 0.5 };      // wait: seconds before "come back here" is offered where you woke, so that a stray key press does not take it

export function attachGhost(G, { say, refuse, wear, room = (x, z) => [x, z] }) {
  let woke = -Infinity;
  const ghost = () => G.char?.ghost || null;
  const here = () => (G.mode === 'field' ? G.zoneId : G.mode);
  const near = (p, r) => !!p && !!G.hero && p.zone === here() && Math.hypot(p.x - G.hero.x, p.z - G.hero.z) <= r;
  const isBody = (b, g) => b.zone === g.zone && Math.hypot(b.x - g.x, b.z - g.z) < 3 && b.at >= g.at - 60000;
  const bodyOf = g => G.bodies().find(b => isBody(b, g));
  // nothing was in the bag: there is still something lying there to run back to
  const husk = g => ({ id: 'ghost', ghost: true, items: [], owner: G.char.name, ownerName: G.char.name, ruleset: G.char.ruleset, zone: g.zone, x: g.x, z: g.z, at: g.at, until: g.until, look: g.look, face: g.face });

  G.becomeGhost = spot => {
    const at = Date.now();
    G.char.ghost = { zone: spot.zone, x: spot.x, z: spot.z, at, until: at + lifeSecs(G.char.ruleset) * 1000, face: G.hero?.face ?? null,
      look: lookOf({ cls: G.char.cls, race: G.char.race, equip: G.char.equip, bag: G.hasLegendary?.('leg_bag_holding_on') }), home: null };
    woke = G.time;
  };
  G.ghostWoke = () => { const g = ghost(); if (g) g.home = { zone: here(), x: G.hero.x, z: G.hero.z }; mark(); };
  // who shares it: you, your pet, your hired help (another player's fighter is their own)
  function mark() {
    const on = !!ghost(), h = G.hero; if (!h) return;
    for (const e of G.world?.ents || []) if (e === h || !e.puppet && (e.ownerId === h.id || e.kind === 'ally')) { if (on) { e.ghost = true; e.autoTarget = null; } else if (e.ghost) e.ghost = false; }
  }

  G.comeAlive = async ({ at = null, note = null, health = GHOST.health } = {}) => {
    const g = ghost(), h = G.hero; if (!g) return { ok: false };
    const F = G.flight, flew = F?.on ? { ...F.f } : null;
    if (flew) {      // down onto free ground: a ghost may be over a roof, or in a wall
      const to = near(g, GHOST.reach + 1) && at !== 'raised' && at !== 'here' ? g : at === 'here' && g.home?.zone === here() ? g.home : h, [x, z] = room(to.x, to.z);
      F.stop(); h.x = x; h.z = z; h.moving = false; h.move = null; G.moveTo = G.pending = null;
      G.fieldLand?.(x, z); G.reentry = { n: (G.reentry?.n || 0) + 1, at: G.time, zone: here(), from: [flew.x, flew.y, flew.z], to: [x, F.at(x, z), z] };
    }
    G.char.ghost = null; mark();
    if (h && at) { h.hp = Math.max(1, Math.round(h.maxHp * health)); if (h.res?.max && h.res.type === 'mana') h.res.cur = Math.round(h.res.max * health); }
    if (at === 'here') wear();
    if (note) say(note, at ? 'loot' : undefined);
    G.saveLocal?.();
    if (at === 'body') {
      if (G.deathBusy) await G.deathBusy;
      for (const b of G.bodies().filter(b => isBody(b, g))) await recover(b.id);
    }
    return { ok: true };
  };
  const recover = G.recoverBody;
  G.recoverBody = id => {
    const g = ghost(), b = g && G.bodies().find(x => x.id === id);
    if (!g || !b && !G.otherBodies?.some(x => x.id === id)) return recover(id);
    if (!b) { refuse('You are a ghost: your hands go through it.'); return Promise.resolve({ ok: false, reason: 'ghost' }); }
    G.comeAlive({ note: 'You are alive again.' });
    return recover(id);
  };

  // ---------- what there is to press E at
  const interactables = G.interactables, interact = G.interact, nearest = G.nearest, shown = G.bodiesShown, pointed = G.bodyHere;
  G.interactables = () => {
    const g = ghost(), out = interactables(); if (!g) return out;
    const list = out.filter(o => o.kind !== 'body' || !(o.body === 'ghost' || G.bodies().some(b => b.id === o.body && isBody(b, g))));
    const n = bodyOf(g)?.items.length || 0;
    if (g.zone === here()) list.push({ id: 'ghost:body', kind: 'ghost', label: `Come back to life${n ? ` (and recover ${n} stack${n > 1 ? 's' : ''})` : ''}`, x: g.x, z: g.z });
    if (g.home?.zone === here() && G.time - woke > GHOST.wait) list.push({ id: 'ghost:here', kind: 'ghost', label: 'Come back to life here (more gear wear; your body stays where it is)', x: g.home.x, z: g.home.z });
    return list;
  };
  const ROADS = new Set(['exit', 'gate']);
  G.nearest = (maxD = 2.6) => {
    const g = ghost(); if (!g) return nearest(maxD);
    let best = null, bd = Infinity;
    for (const o of G.interactables()) {
      const r = o.id === 'ghost:body' ? Math.max(maxD, GHOST.reach) : o.id === 'ghost:here' ? GHOST.homeReach : ROADS.has(o.kind) ? Math.max(maxD, 6) : 0;
      const d = Math.hypot(o.x - G.hero.x, o.z - G.hero.z); if (r && d <= r && d < bd) { bd = d; best = o; }
    }
    return best;
  };
  G.interact = id => {
    const g = ghost(); if (!g) return interact(id);
    if (id === 'ghost:body' || typeof id === 'string' && id.startsWith('body:') && near(g, GHOST.reach)) {
      if (!near(g, GHOST.reach + 1)) { refuse('Get closer to your body.'); return false; }
      return G.comeAlive({ at: 'body', note: 'You are alive again.' });
    }
    if (id === 'ghost:here') return near(g.home, GHOST.homeReach + 1) ? G.comeAlive({ at: 'here', note: 'You come back to life where you woke. Your gear is the worse for it.' }) : false;
    if (ROADS.has(G.interactables().find(o => o.id === id)?.kind)) return interact(id);
    refuse('You are a ghost. Fly back to your body first.');
    return false;
  };
  G.bodiesShown = () => { const g = ghost(), list = shown(); return g && g.zone === here() && !bodyOf(g) ? [...list, husk(g)] : list; };
  G.bodyHere = () => { const g = ghost(); return g ? bodyOf(g) || husk(g) : pointed(); };

  // ---------- what a ghost cannot do
  for (const [name, answer] of [['cast', { ok: false, reason: 'ghost' }], ['gather', { ok: false, reason: 'ghost' }], ['pickMushroom', { ok: false, reason: 'ghost' }], ['skin', { ok: false, reason: 'ghost' }], ['castLine', { ok: false, reason: 'ghost' }],
    ['pickup', false], ['openChest', false], ['useQuick', { ok: false, reason: 'ghost' }], ['useConsumable', { ok: false, reason: 'ghost' }], ['mountUp', { ok: false, reason: 'ghost' }], ['recall', { ok: false, reason: 'ghost' }], ['rideTo', { ok: false, reason: 'ghost' }], ['browseBuilding', false]]) {
    const does = G[name]; if (!does) throw new Error('ghost.js: no G.' + name);
    G[name] = (...a) => { if (!ghost()) return does(...a); refuse('You are a ghost. Fly back to your body first.'); return answer; };
  }
  const attack = G.attack;
  G.attack = e => { if (!ghost()) return attack(e); G.selectTarget(e); };

  // ---------- the world changes, time passes
  const enter = G.enter, step = G.step;
  G.enter = (mode, opts) => {
    const r = enter(mode, opts);
    if (ghost()) { if (G.mode === 'field' || G.mode === 'town') mark(); else if (G.mode !== 'title') G.comeAlive(); }
    return r;
  };
  G.step = dt => {
    step(dt);
    const g = ghost(); if (!g || !G.hero) return;
    mark();
    if (Date.now() >= g.until) G.comeAlive({ at: 'late', note: 'Your body is gone, and you are alive again.' });
  };
}
