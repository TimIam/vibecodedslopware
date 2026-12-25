// Movement travels on the existing position channel. Only the authenticated
// server decides damage, protection, death, and whether a target is in range.
import { PLAZA_R } from './zone.js';

const mobility = ['bum_rush', 'rush_the_counter', 'back_stock', 'return_policy', 'paper_trail'];

export function exposed(G, player = G.hero) {
  return !!(G.mode === 'field' && G.zone && player &&
    (!G.zone.city || Math.hypot(player.x, player.z) > PLAZA_R));
}

export function connectField(G, net, init, { warn, onFight, ready }) {
  const me = net.selfId();
  const ui = init(G, { send, selfId: () => me });
  const live = () => !disposed && net.selfId() === me;
  let disposed = false, current, timer, polling = false, wake = false;
  let serial = 0, applied = 0, failures = 0, nextHint = 0, sending = false;
  let locationKey, dangerous = false, lastBeat = 0, retryAfter = 0, moving, epoch = 0;
  let lastX, lastZ, lastHero, lastDeath, lastNotice = 0;
  const used = new Map();
  const settled = new Set(), settling = new Set();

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
    if (!live() || hero !== G.hero || current || !ready()) return false;
    let accepted = false;
    moving = net.markField(point.zone, point.x, point.z, exposed(G), action)
      .then(r => { accepted = r?.ok === true; })
      .catch(() => {})
      .finally(() => { moving = null; });
    await moving;
    return accepted && live() && hero === G.hero && !current;
  };

  // Serialize position writes. On crossing a boundary queue the new location
  // immediately behind the previous request, never behind an old movement sample.
  async function heartbeat(force = false) {
    if (!live() || !G.hero) return;
    const outside = exposed(G);
    if (outside && !ready()) return;
    const zone = G.mode === 'field' ? G.zoneId : null;
    const key = (zone || G.mode) + ':' + outside;
    const changed = key !== locationKey;
    if (changed) {
      locationKey = key;
      dangerous = false;
      epoch++;
      warn(outside, zone);
      if (current && (!outside || current.zone !== zone)) {
        current = null;
        ui.update({ status: 'idle' });
      }
    }
    const now = Date.now();
    const { x, z } = G.hero;
    const displaced = x !== lastX || z !== lastZ;
    const period = current || displaced ? 350 : 1400;
    if (!changed && !force && !G.rockLanding && (retryAfter ? now < retryAfter :
        !zone || (!outside && !displaced) || now - lastBeat < period)) return;
    if (moving) {
      await moving;
      if (changed || force) return heartbeat(true);
      return;
    }
    const at = epoch, hero = G.hero, landing = G.rockLanding;
    G.rockLanding = null;
    if (hero !== lastHero) used.clear();
    let move;
    for (const key of mobility) {
      const until = hero.cooldowns?.[key];
      if (until > G.world.t && until !== used.get(key)) { move = key; used.set(key, until); }
    }
    if (zone && G.deathReport && lastDeath !== G.deathReport) move = 'respawn';
    if (landing) move = 'rock_jump';
    lastDeath = G.deathReport;
    lastHero = hero;
    lastBeat = now;
    lastX = x; lastZ = z;
    moving = net.markField(zone || G.mode, landing?.x ?? x, landing?.z ?? z, outside, move)
      .then(result => {
        if (!live() || epoch !== at || hero !== G.hero) return;
        const recovering = !dangerous && outside;
        retryAfter = 0;
        dangerous = outside && result?.eligible === true;
        if (result?.ok === false) {
          if (landing) G.rocksReadyAt = 0;
          // Never forward combat after a failed move or apply an old reply
          // over a newer zone. Start the next sample at the server's anchor.
          const { zone: serverZone, x: px, z: pz } = result;
          if (Number.isFinite(px) && Number.isFinite(pz)) {
            G.moveTo = G.pending = null;
            if (serverZone === (zone || G.mode)) { hero.x = px; hero.z = pz; }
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
        } else if (changed || (recovering && dangerous)) expedite(true);
      })
      .catch(() => {
        if (!live() || epoch !== at) return;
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
    if (s.status === 'idle') {
      if (order < applied || !current) return;
      current = null;
      applied = order;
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
      if (Date.now() - lastBeat > 180) await heartbeat(true);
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
  const background = setInterval(() => { if (document.hidden) void heartbeat(); }, 1000);
  schedule(0);
  return {
    get dangerous() { return dangerous; },
    tick() { void heartbeat(); ui.tick(); },
    stop() { disposed = true; delete G.fieldRock; clearTimeout(timer); clearInterval(background); unsubscribe(); },
  };
}
