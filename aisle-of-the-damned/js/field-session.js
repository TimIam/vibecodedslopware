// Movement travels on the existing position channel. Only the authenticated
// server decides damage, protection, death, and whether a target is in range.
import { PLAZA_R } from './scale.js';

// A ghost (js/ghost.js) is out of everybody's reach: yours by G.char.ghost, another player's by what they sent.
export function exposed(G, player = G.hero) {
  return open(G, player) && !player.ghost && (!!player.real || !G.char?.ghost);
}
function open(G, player) {
  return !!(G.mode === 'field' && G.zone && player &&
    (!G.zone.city || Math.hypot(player.x, player.z) > PLAZA_R));
}

export const FLIGHT = { cap: 70 };      // metres a ghost gets ahead of the server's last word (aotd.field_fly allows 80)
export function connectField(G, net, init, { warn, onFight, ready }) {
  const me = net.selfId();
  const ui = init(G, { send, selfId: () => me, exposed: () => dangerous && exposed(G),
    broadcast: p => net.sendPosition?.(p) });
  const live = () => !disposed && net.selfId() === me;
  let disposed = false, current, timer, polling = false, wake = false;
  let serial = 0, applied = 0, failures = 0, nextHint = 0, sending = false;
  let locationKey, dangerous = false, lastBeat = 0, retryAfter = 0, moving, epoch = 0;
  let lastX, lastZ, lastHero, lastDeath, lastNotice = 0;
  // The server lets nobody out of danger on open ground until 5 s after it last heard of them there. So a ghost that wakes on
  // open ground reports that as itself, exposed, and then says nothing for that long (it can walk 8 m meanwhile, fieldStep).
  let hush = 0;
  const settled = new Set(), settling = new Set();

  // Keep the bends actually walked between heartbeats. The server sweeps
  // straight segments, so only merge steps if that whole chord is clear.
  // A leap over a cliff (js/leap.js) is one step of the walk, marked: [x, z, 1] says the way here was one. The hero is said to be
  // where he comes down from the moment he sets off, and the mark always travels among the bends.
  const spot = hero => (hero === G.hero && G.leap?.live ? G.leap.to : hero), bendsOf = P => P.slice(1, P.at(-1)[2] ? undefined : -1);
  const start = (hero, x = spot(hero).x, z = spot(hero).z) => ({
    hero, zone: G.mode === 'field' ? G.zoneId : G.mode, points: [[x, z]], walked: 0,
  });
  let route = start(G.hero), retry;
  // A ghost in the air (js/fly.js) goes through walls and faster: the server only sweeps the distance (aotd.field_fly), from the last place
  // it heard of. A server without that rule is asked once, on joining; until it has said yes the ghost walks.
  if (G.flight) { G.flight.allowed = false; net.flyField?.(null, null, null).then(() => { if (live()) G.flight.allowed = true; }).catch(() => {}); }
  G.fieldLand = (x, z) => { route = { ...start(G.hero, x, z), fly: true, landed: true, walked: 1 }; };
  G.fieldStep = (hero, x, z, skill, leap) => {
    if (route.hero !== hero) route = start(hero);
    if (route.landed) return false;      // he has just come alive: first the server hears where
    const points = route.points;
    const [px, pz] = points.at(-1);
    if (x === px && z === pz) return true;
    if (G.flight?.on) {
      const far = Math.hypot(x - points[0][0], z - points[0][1]); if (far > FLIGHT.cap) return false;
      route.fly = true; route.walked = Math.max(route.walked, far); route.points = [points[0], [x, z]]; route.warned = false; return true;
    }
    if (skill) route.skill = skill;
    else {
      const distance = Math.hypot(x - px, z - pz);
      // Don't outrun the server's 8 m credit while disconnected. A normal
      // packet covers 2–3 m. Leave room for float rounding and one dash.
      if (route.walked + distance > 7.9 || points.length >= 33) return false;
      route.walked += distance;
    }
    if (points.length >= 2 && !leap && !points.at(-1)[2] && G.world.canStand.clearLine(points.at(-2)[0], points.at(-2)[1], x, z)) points.pop();
    points.push(leap ? [x, z, 1] : [x, z]);
    route.warned = exposed(G, { x, z });
    return true;
  };

  function schedule(ms) {
    clearTimeout(timer);
    if (live()) timer = setTimeout(poll, ms);
  }
  function expedite(boundary = false) {
    if (!live() || (!boundary && Date.now() < nextHint)) return;
    nextHint = Date.now() + 100;
    wake = true;
    if (!polling) schedule(0);
  }
  const unsubscribe = net.onCombatHint(expedite);

  // Register both ends at actual server-validated positions. Serialize these
  // writes with walking, and start the five-second channel after the ACK.
  G.fieldRock = async (action, point) => {
    const hero = G.hero;
    while (moving) await moving;
    if (!live() || hero !== G.hero || current || retryAfter || !ready() || G.leap?.live || hero.x !== point.x || hero.z !== point.z) return false;
    let accepted = false;
    const bends = route.hero === hero ? bendsOf(route.points) : [];
    route = start(hero);
    moving = net.markField(point.zone, point.x, point.z, exposed(G), action, bends)
      .then(r => { accepted = r?.ok === true; })
      .catch(() => {})
      .finally(() => { moving = null; });
    await moving;
    return accepted && live() && hero === G.hero && !current;
  };

  // js/travel.js: the server knows our last step before it is asked for a horse or a recall.
  G.fieldSettle = async () => { await heartbeat(true); while (moving) await moving; };

  // Serialize position writes. On crossing a boundary queue the new location
  // immediately behind the previous request, never behind an old movement sample.
  async function heartbeat(force = false) {
    if (G.char?.ghost && G.mode === 'field' && Date.now() < hush) return;
    if (hush) { hush = 0; force = true; }      // time to say it is out of reach, also standing still
    if (!live() || !G.hero || G.fieldHold) return;      // fieldHold: on a stable's horse, the server has us at the other end (js/travel.js)
    const outside = exposed(G);
    if (outside && !ready()) return;
    const zone = G.mode === 'field' ? G.zoneId : null;
    const outdoor = zone || G.mode === 'town';
    const key = (zone || G.mode) + ':' + outside;
    const changed = key !== locationKey;
    if (changed) {
      locationKey = key;
      dangerous = false;
      ui.clearVeil?.();
      epoch++;
      warn(outside, zone);
      if (current && (!outside || current.zone !== zone)) {
        current = null;
        ui.update({ status: 'idle' });
      }
    }
    const now = Date.now();
    const displaced = route.walked || G.hero.x !== lastX || G.hero.z !== lastZ;
    const period = current || displaced ? 350 : 1400;
    const urgent = G.rockLanding || route.landed || route.skill || route.points.length >= 25;
    if (!changed && !force && (retryAfter ? now < retryAfter : !urgent &&
        (!outdoor || (!outside && !displaced) || now - lastBeat < period))) return;
    if (moving) {
      await moving;
      if (changed || force) return heartbeat(true);
      return;
    }
    const at = epoch, hero = G.hero, landing = G.rockLanding;
    G.rockLanding = null;
    // Commit the last bend up to the door before changing coordinate systems.
    // In particular, a shop in a field returns to that exact outdoor anchor.
    const door = !outdoor && route.hero === lastHero && route.points.length > 1 ? route : null;
    if (hero !== route.hero || landing) route = start(hero, landing?.x, landing?.z);
    // The first packet in a new world identifies the entry door. If the
    // player is already walking, retain those steps for the next packet.
    const arrived = outdoor && (hero !== lastHero || landing);
    const replay = retry?.hero === hero && !landing ? retry : null;
    const here = spot(hero), [x, z] = replay ? [replay.x, replay.z] : arrived ? route.points[0] : [here.x, here.z];
    const bends = replay ? replay.bends : arrived || !outdoor ? [] : bendsOf(route.points);
    const flew = !arrived && outdoor && !landing && (replay ? !!replay.fly : route.fly || G.flight?.on);      // through the air
    let move = arrived || flew ? undefined : route.skill;
    if (!arrived && !replay) route = start(hero);
    if (zone && G.deathReport && lastDeath !== G.deathReport) move = 'respawn';
    const air = flew && !move;
    if (landing) move = 'rock_jump';
    lastDeath = G.deathReport;
    lastHero = hero;
    lastBeat = now;
    lastX = x; lastZ = z;
    if (replay) move = replay.move;
    retry = null;
    const destination = zone || (G.mode === 'loft' || G.mode === 'yard' ? 'shop' : G.mode);
    const waking = move === 'respawn' && !!G.char.ghost && G.char.ruleset === 'pvp' && open(G, { x, z }), warned = waking || exposed(G, { x, z });
    async function transmit() {
      if (air && G.deathBusy) await G.deathBusy.catch?.(() => {});      // the server has to have heard of the death first
      if (door) {
        const step = await net.markField(door.zone, ...door.points.at(-1).slice(0, 2), door.warned, door.skill, bendsOf(door.points));
        if (!live() || step?.ok === false) return step;
      }
      return air ? net.flyField(destination, x, z) : net.markField(destination, x, z, warned, move, bends);
    }
    moving = transmit()
      .then(result => {
        if (!live() || epoch !== at || hero !== G.hero) return;
        const recovering = !dangerous && outside;
        retryAfter = 0;
        dangerous = outside && result?.eligible === true;
        if (waking && result?.ok !== false) hush = G.flight?.on ? 1 : Date.now() + 5400;      // (who flies is let out of danger at once: aotd.field_fly)
        if (result?.ok === false) {
          if (landing) G.rocksReadyAt = 0;
          // Never forward combat after a failed move or apply an old reply
          // over a newer zone. Start the next sample at the server's anchor.
          const { zone: serverZone, x: px, z: pz } = result;
          if (Number.isFinite(px) && Number.isFinite(pz)) {
            if (serverZone === (zone || G.mode)) {
              G.leap?.clear(); hero.x = px; hero.z = pz;
              route = start(hero);
              if (G.moveTo) { G.moveTo.repath = 0; G.moveTo.stuck = 0; }
            }
            else {
              current = null;
              ui.update({ status: 'idle' });
              G.enter(serverZone === 'town' ? 'town' : 'field', { zone: serverZone, at: [px, pz] });
            }
          }
          epoch++;
          retryAfter = Date.now() + 150;
          if (Date.now() - lastNotice > 4000) {
            lastNotice = Date.now();
            G.say('Position restored to the last location confirmed by the server.', 'warn');
          }
        } else if (air && outside) lastBeat = 0;      // down again and alive: at once, that he is in the open
        else if (changed || (recovering && dangerous)) expedite(true);
      })
      .catch(() => {
        if (!live() || epoch !== at) return;
        // Retry an interrupted walk before sending the steps taken since.
        // Teleports and respawns have their own one-use server authorization.
        if (outdoor && !landing && move !== 'respawn') retry = { hero, x, z, move, bends, fly: air };
        dangerous = false;
        epoch++;
        retryAfter = Date.now() + 1000;
        if (current) ui.notice('Reconnecting…');
      })
      .finally(() => { moving = null; });
    await moving;
  }

  async function settle(s) {
    const won = s.winner === me;
    const loot = s.corpse?.items || [];
    let receipt = null;
    // Repeating loot_corpse is safe. PostgreSQL locks the corpse and moves only
    // remaining rows. A lost response may already have delivered the items.
    for (let attempt = 0; attempt < 3 && live(); attempt++) {
      try {
        if (won && loot.length && !receipt) receipt = await net.takeFieldLoot(s.corpse.id);
        if (!live()) return;
        const synced = await G.syncServer();
        if (!synced.ok || !synced.sync?.authoritative) throw new Error('Inventory unavailable');
        if (!live()) return;
        const count = won ? loot.length - (receipt?.left || 0) : loot.length;
        const summary = !loot.length ? 'No unlocked items dropped.' :
          (won ? 'Collected ' : 'Lost ') + count + (count === 1 ? ' stack.' : ' stacks.') +
          (receipt?.left ? ' Bag full. ' + receipt.left + ' left behind.' : '');
        ui.notice(summary);
        G.say(summary, won ? 'loot' : 'warn');
        return true;
      } catch {
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 800 * (attempt + 1)));
      }
    }
    if (live()) {
      const msg = 'Inventory sync interrupted. Reconnect to check your bag.';
      ui.notice(msg); G.say(msg, 'warn');
    }
  }

  async function finish(s) {
    if (settling.has(s.id)) return;
    settling.add(s.id);
    try {
      if (!settled.has(s.id)) {
        if (s.status === 'ended' && !await settle(s)) return;
        settled.add(s.id);
      }
      if (live() && s.status === 'ended') await net.fieldCombat('dismiss', { id: s.id });
    } catch { /* Retry the acknowledgement when the server presents it again. */ }
    finally { settling.delete(s.id); if (live()) schedule(250); }
  }

  function apply(s, order, at) {
    if (!live() || !s) return;
    if (s.veil && at === epoch && dangerous && order >= applied) ui.syncVeil?.(s.veil);
    if (s.status === 'idle') {
      if (order < applied || at !== epoch) return;
      applied = order;
      if (!current) return;
      current = null;
      ui.update(s);
      return;
    }
    if (!s.id || (s.a?.id !== me && s.b?.id !== me)) return;
    if (s.status === 'ended') {
      if (settling.has(s.id)) return;
      if (!settled.has(s.id)) {
        current = null;
        applied = Math.max(order, applied);
        ui.update(s);
      }
      void finish(s);
      return;
    }
    if (at !== epoch || !dangerous || settled.has(s.id) || order < applied) return;
    if (current?.id === s.id && s.seq < current.seq) return;
    const wasActive = ui.active;
    applied = order;
    current = s.status === 'active' ? s : null;
    ui.update(s);
    if (ui.active && !wasActive) onFight();
    if (!current) { settled.add(s.id); wake = true; }
  }

  async function poll() {
    if (!live() || polling) return;
    if (sending) return; // send reschedules after its own snapshot
    if (!dangerous && !current && serial && !wake) return;
    polling = true;
    wake = false;
    const order = ++serial, at = epoch;
    try {
      const s = await net.fieldCombat('poll', { id: current?.id });
      if (failures >= 2 && current) ui.notice('Reconnected');
      failures = 0;
      apply(s, order, at);
    } catch (err) {
      if (++failures === 2 && current) ui.notice('Connection interrupted. Reconnecting…');
      if (err.status === 404 && current) {
        current = null;
        ui.update({ status: 'idle' });
      }
    } finally {
      polling = false;
      const delay = current ? 580 : G.others.some(o => o.real) ? 1250 : 4000;
      schedule(wake ? 0 : failures ? Math.min(5000, 500 * failures) : delay);
    }
  }

  async function send(action, { target, id } = {}) {
    if (!live() || !dangerous || !exposed(G)) throw new Error('You are in a safe area.');
    if (sending) throw new Error('Waiting for the previous move.');
    sending = true;
    const at = epoch;
    try {
      if (moving) await moving;
      if (!live() || !dangerous || epoch !== at || retryAfter) throw new Error('Position sync unavailable. Try again.');
      if (action === 'ambush' || ui.hidden || Date.now() - lastBeat > 180) await heartbeat(true);
      if (retryAfter) throw new Error('Position sync unavailable. Try again.');
      if (!live() || !dangerous || epoch !== at || !exposed(G)) throw new Error('You left the field.');
      const order = ++serial;
      const s = await net.fieldCombat(action, { target, id });
      apply(s, order, at);
      return s;
    } finally {
      sending = false;
      schedule(250);
    }
  }

  // A background tab can lose requestAnimationFrame while still in a fight.
  const background = setInterval(() => { if (globalThis.document?.hidden) void heartbeat(); }, 1000);
  schedule(0);
  return {
    get dangerous() { return dangerous; },
    tick() { void heartbeat(); ui.tick(); },
    stop() { disposed = true; delete G.fieldStep; delete G.fieldRock; delete G.fieldSettle; G.fieldHold = false; clearTimeout(timer); clearInterval(background); unsubscribe(); },
  };
}
