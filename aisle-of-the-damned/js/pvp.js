// Open-world PvP. Fight in the current field, using the usual collision and
// movement. Only the server changes PvP health, awards kills and moves loot.
import * as F from './fight.js';
import * as Keys from './ui-keys.js';
import { classCrest } from './ui-icons.js';
import { CLASSES } from './classes.js';
import { hasSight, sneakMove, moveOf, pursuit, fieldBar, AMBUSH as ambush, STEALTH as stealth } from './field-kits.js';
import { EFFECTS, cleanses, moveIcon, moveHint, moveStats } from './ui-pvp.js';
import { exposed } from './field-session.js';

const concealed = p => p?.hidden_ms > 0 || p?.x === null || p?.z === null;
const secs = ms => Math.ceil(Math.max(0, ms) / 1000);
const cd = (fighter, id) => Math.max(cleanses(id) ? fighter.gcd_ms : fighter.cd_ms, fighter.cooldowns?.[id === 'ambush' ? 'backstab' : id] || 0);
const text = (el, msg) => { if (el.textContent !== msg) el.textContent = msg; };

function fieldFight(G) {
  const { hero, world } = G;
  // The normalized health pool is separate from PvE damage, buffs and CC.
  // Only a server-confirmed cloak carries into field combat.
  const saved = { hp: hero.hp, maxHp: hero.maxHp, auras: hero.auras, cc: hero.cc };
  Object.assign(hero, { hp: 100, maxHp: 100, cc: {}, auras: [], casting: null, stealthed: G.pvp.hidden, autoTarget: null });
  G.pending = G.channel = G.moveTo = null;
  const rivals = new Map();
  const positions = new Map();
  function rival(player) {
    if (!rivals.has(player.id)) {
      const e = F.makeHero(world, player.cls, { name: player.name, kind: 'rival', team: F.TEAM.rivals, x: player.x, z: player.z });
      Object.assign(e, { race: player.race, peerId: player.id, hp: 100, maxHp: 100 });
      rivals.set(player.id, e);
    }
    const e = rivals.get(player.id);
    const look = G.others.find(o => o.id === player.id)?.look;
    if (look) e.look = look;
    positions.set(player.id, { ...player, real: true, zone: G.zoneId });
    return e;
  }
  function animate(dt) {
    for (const e of [hero, ...rivals.values()]) {
      if (e !== hero) {
        // Ease between confirmed snapshots. Broadcasts only supply cosmetics.
        const pos = positions.get(e.peerId), d = F.dist(e, pos);
        const step = Math.max(1 - Math.exp(-dt * 14), d > 1.5 ? 1 - 1.5 / d : 0);
        e.moving = d > .05;
        e.x += (pos.x - e.x) * step;
        e.z += (pos.z - e.z) * step;
        e.face = pos.face ?? 0;
      }
      if (e.auras.some(a => a.ends <= G.time)) e.auras = e.auras.filter(a => a.ends > G.time);
      e.swing = Math.max(0, e.swing - dt);
    }
    if (G.fx.length > 240) G.fx.splice(0, G.fx.length - 240);
  }
  function feedback(src, dst, move, last) {
    const ability = move.id, t = G.time;
    src.swing = .35;
    if (src !== dst) src.face = Math.atan2(dst.x - src.x, dst.z - src.z);
    if (ability !== 'basic') G.fx.push({ type: 'use', id: src.id, tgt: dst.id, x: src.x, z: src.z, ability, look: move.look, t });
    if (last.damage > 0) {
      G.fx.push({ type: 'dmg', src: src.id, id: dst.id, x: dst.x, z: dst.z, amount: last.damage, ability, direct: true, t });
      if (dst === hero) G.lastPlayerDmg = t;
      if (src === hero || dst === hero) hero.pvpAt = world.t;      // the ordinary stealth waits for this as well
    }
    if (last.heal > 0) G.fx.push({ type: 'heal', src: src.id, id: src.id, x: src.x, z: src.z, amount: last.heal, ability, t });
    if (last.blocked > 0) G.fx.push({ type: 'text', id: dst.id, x: dst.x, z: dst.z, text: 'BLOCK ' + last.blocked, t });
  }
  function apply(me, foe, others, last) {
    const players = new Map(others.map(p => [p.id, p]));
    players.set(foe.id, foe);
    positions.clear();
    for (const [id, p] of players) if (concealed(p)) {
      positions.set(id, p); // suppress any stale presence without creating a world entity
      players.delete(id);
    }
    for (const id of rivals.keys()) if (!players.has(id)) rivals.delete(id);
    F.prune(world, e => !e.peerId || rivals.has(e.peerId));
    for (const player of players.values()) rival(player);
    G.target = rivals.get(foe.id) || null;
    if (!hero.moving && Number.isFinite(me.face)) hero.face = me.face;
    const entity = id => id === me.id ? hero : rivals.get(id);
    // Each snapshot covers the whole fight, even if several opponents acted between polls.
    for (const player of [me, ...players.values()]) {
      const e = entity(player.id);
      e.hp = player.hp;
      e.maxHp = player.max;
      e.alive = player.hp > 0;
      e.auras = (player.effects || []).filter(f => EFFECTS[f.kind] && f.ms > 0).map(f => ({
        key: EFFECTS[f.kind].aura, src: e.id, until: world.t + f.ms / 1000, ends: G.time + f.ms / 1000,
      }));
    }
    const src = last && entity(last.by);
    const move = src && moveOf(src.cls, last.action);
    const dst = move?.range ? entity(last.target) : src;
    if (move && dst) feedback(src, dst, move, last);
    animate(0);
    if (move) {
      const feed = [src === hero ? 'You' : src.name, move.title];
      if (last.damage) feed.push('−' + last.damage + ' HP');
      if (last.heal) feed.push('+' + last.heal + ' HP');
      if (last.blocked) feed.push(last.blocked + ' blocked');
      return feed.join(' · ');
    }
    if (last?.target === me.id && moveOf('shoplifter', last.action)?.quiet)      // whoever did it is still hidden
      return 'Something sweet hit the back of your head. Asleep';
  }
  function restore() {
    F.prune(world, e => !e.peerId);
    Object.assign(hero, saved, { alive: true, autoTarget: null, swing: 0 });
    G.target = G.pending = null;
    G.rebuildHero();
  }
  return { rivals, positions, animate, apply, restore };
}

export function init(G, { send, selfId, exposed: dangerous, broadcast }) {
  const rogue = G.char.cls === 'shoplifter';
  let moves = fieldBar(G.char.cls);
  let hiddenUntil = 0, readyAt = 0, strikeAt = {}, revealing = false, owed = false, hiding = false;      // owed: the server has yet to hear that stealth ended
  const root = document.createElement('section');
  root.id = 'pvp-live';
  root.hidden = true;
  root.setAttribute('aria-label', 'Field PvP');
  document.body.append(root);
  const $ = selector => root.querySelector(selector);
  let state = null, stage = null, busy = false, sampledAt = 0, me, foe;
  let noticeUntil = 0, resultUntil = 0;
  const settled = new Set();
  const elapsed = () => performance.now() - sampledAt;
  const controller = G.pvp = {
    get range() { return controller.hidden ? ambush.range : moves[0].range; },
    get canHide() { return rogue && dangerous() && G.hero?.alive && !G.deathReport; },
    get hidden() { return !!hiddenUntil && performance.now() < hiddenUntil && !!G.hero?.stealthed; },
    get remaining() { return secs(hiddenUntil - performance.now()); },
    get cooldown() { return Math.max(0, readyAt - performance.now()) / 1000; },
    moveCooldown: id => Math.max(0, (strikeAt[id] || 0) - performance.now()) / 1000,
    backstabIssue(target) {
      if (controller.moveCooldown('backstab')) return 'cooldown';
      if (F.dist(G.hero, target) > ambush.range) return 'range';
      if (!hasSight(G.zone, G.hero, target)) return 'cover';
      if (!F.C.behind(G.hero, target)) return 'behind';
      return null;
    },
    get aim() {
      if (!controller.hidden || stage || G.target?.alive || !controller.canHide || G.popup) return null;
      return G.others.filter(o => o.real && !G.social?.inGroup(o.id) && o.zone === G.zoneId && exposed(G, o) && F.dist(G.hero, o) <= 8)
        .sort((a,b) => F.dist(G.hero, a) - F.dist(G.hero, b))[0];
    },
    chase(mx,mz) {
      if (!stage || !foe || concealed(foe) || controller.hidden) return 0;      // stealth is slow, also straight at them
      const dx = foe.x-G.hero.x, dz = foe.z-G.hero.z;
      const gap = Math.hypot(dx,dz);
      return pursuit(me.cls, gap, (mx*dx + mz*dz) / (gap*Math.hypot(mx,mz) || 1));
    },
    get active() { return !!stage; },
    get locked() { return !!stage; },
    get state() { return state; },
    get opponentId() { return stage && foe?.id; },
    hasOpponent(id) { return !!stage?.positions.has(id); },
    fieldPeers() { return stage ? [...stage.positions.values(), ...G.others.filter(o => !stage.positions.has(o.id))].filter(p => !concealed(p)) : G.others; },
    get origin() { return { x: G.hero.x, z: G.hero.z, face: G.hero.face, zone: G.zoneId, hidden: controller.hidden }; },
    animate(dt) { stage?.animate(dt); },
    update, attack, tick, cast, notice, syncVeil, clearVeil, hide, reveal,
  };
  function setHidden(until) {
    const changed = !!hiddenUntil !== !!until;
    hiddenUntil = until;
    if (!changed) return;
    G.hero.stealthed = !!until;
    G.hero.autoTarget = G.pending = null;
    moves = fieldBar(G.char.cls, !!until);
    if (stage) fightView();
    if (G.mode === 'field') broadcast(controller.origin);
  }
  function syncVeil(v) {
    if (!rogue) return;
    const now = performance.now();
    readyAt = now + v.cd;
    strikeAt = { backstab: now + v.strike };
    for (const [id, ms] of Object.entries(v.cds || {})) strikeAt[id] = now + ms;
    if (!v.ms) revealing = false;
    setHidden(v.ms && !revealing ? now + v.ms : 0);
  }
  function clearVeil() {
    revealing = owed = false;
    setHidden(0);
  }
  // Stealth ended here for a reason the server cannot see (gathering). One still on its way there ends as it arrives.
  function reveal() {
    if (!hiddenUntil && !hiding) return;
    revealing = owed = true;
    setHidden(0);
    tick();
  }
  function hide() {
    if (G.handsFull?.()) return { ok: false, reason: 'casting' };
    if (G.hunted?.()) { refuse(F.REASONS.hunted); return { ok: false, reason: 'hunted' }; }
    if (!controller.canHide || busy || controller.cooldown) {
      if (controller.cooldown) notice(`Stealth ready in ${Math.ceil(controller.cooldown)}s.`);
      return { ok: false, reason: 'unavailable' };
    }
    hiding = true;
    request('stealth', { id: stage ? state.id : undefined }).finally(() => { hiding = false; });
    return { ok: true };
  }
  function close() {
    const old = stage;
    stage = state = null;
    old?.restore();
    root.hidden = true;
    root.innerHTML = '';
    noticeUntil = resultUntil = 0;
    document.body.classList.remove('pvp-active');
  }
  function notice(message) {
    const el = $('.duel-notice');
    if (el) { text(el, message); noticeUntil = performance.now() + 4000; }
    else if (message) G.say(message, 'warn');
  }
  const refuse = message => ($('.duel-notice') || !G.refuse ? notice(message) : G.refuse(message));      // an attack that cannot be made from here
  function fighter(p, side) {
    return `<div class="duel-fighter ${side}">
      <i>${classCrest(p.cls)}</i>
      <div><header><b></b><span></span></header><div class="duel-hp"><div></div></div><div class="duel-effects"></div></div>
    </div>`;
  }
  function fightView() {
    root.hidden = false;
    root.dataset.view = 'active';
    document.body.classList.add('pvp-active');
    root.innerHTML = `<div class="duel-score">${fighter(me, 'mine')}
      <div class="duel-clock"><b>PvP</b><span class="duel-range"></span></div>${fighter(foe, 'theirs')}</div>
      <div class="duel-tray"><div class="duel-feed" role="status"></div>
      <div class="duel-notice" role="alert"></div>
      <div class="duel-moves">${moves.map((move, i) => `<button data-pvp="${move.id}" data-slot="${i + 1}">
        <i>${moveIcon(me.cls, move)}<span class="duel-cooldown"></span></i><kbd></kbd>
        <b>${move.title}</b><small>${move.note}</small><em>${move.range ? move.range + ' m' : 'Self'}</em>
        <span class="duel-detail"><strong>${move.title} · ${moveStats(move)}</strong>${moveHint(move)}</span>
      </button>`).join('')}</div></div>`;
    text($('.mine b'), me.name);
    text($('.theirs b'), foe.name);
    moves.forEach((move, i) => text($(`[data-pvp="${move.id}"] kbd`), Keys.label('skill' + (i + 1))));
  }
  function effects(p, side, dt) {
    const active = (p.effects || []).filter(f => EFFECTS[f.kind] && f.ms > dt);
    const fighter = $(side), bar = fighter.querySelector('.duel-effects');
    fighter.classList.toggle('guarding', active.some(f => f.kind === 'shield'));
    const labels = active.map(f => f.kind + ':' + secs(f.ms - dt)).join(',');
    if (bar.dataset.labels === labels) return;
    bar.dataset.labels = labels;
    bar.innerHTML = active.map(f => {
      const fx = EFFECTS[f.kind];
      return `<small data-effect="${f.kind}" class="${fx.bad ? 'harm' : 'boon'}">${fx.label} ${secs(f.ms - dt)}s</small>`;
    }).join('') || `<small>${CLASSES[p.cls].name}</small>`;
  }
  function result(s) {
    const myId = selfId();
    const won = s.winner === myId, lost = s.corpse?.victim_id === myId;
    const eliminated = won || lost;
    const rivalName = (s.a.id === myId ? s.b : s.a).name;
    const title = won ? 'Victory' : lost ? 'Defeat' : 'Disengaged';
    const summary = won ? `You defeated ${rivalName}.` : lost ? `${rivalName} defeated you. Run back to your body from town.` : `Combat with ${rivalName} ended.`;
    const down = won && stage?.rivals.get(s.corpse?.victim_id);
    close();
    if (down) {
      G.hero.swing = .35;
      G.fx.push({ type: 'death', id: down.id, killer: G.hero.id, x: down.x, z: down.z, t: G.time });
    }
    state = s;
    settled.add(s.id);
    if (won) { G.storyEvent({ type: 'pvp_kill', id: s.corpse?.victim_id }); G.pvpXp?.(s.corpse?.victim_id, (s.a.id === myId ? s.b : s.a).level); }
    if (lost) { if (G.mode === 'field') G.becomeGhost?.({ zone: G.zoneId, x: G.hero.x, z: G.hero.z }); G.enter('town', { at: [0, 2], fullHp: true }); G.ghostWoke?.(); setTimeout(() => G.refreshBodies?.(), 1500); }   // what the killer left in your body (js/corpse-run.js)
    G.say(summary, won ? 'loot' : 'warn');
    resultUntil = performance.now() + (eliminated ? 6000 : 2500);
    root.hidden = false;
    root.dataset.view = 'result';
    root.innerHTML = `<div class="duel-card" role="status"><strong>${title}</strong>
      <p></p><div class="duel-notice"></div>
      <button data-pvp="close" aria-label="Dismiss">×</button></div>`;
    text($('p'), summary);
  }
  function update(s) {
    if (!s || !G.hero || G.char?.ruleset !== 'pvp') return;
    if (s.status === 'idle') { if (stage) close(); return; }
    if (!s.id || settled.has(s.id) || !s.a || !s.b) return;
    const myId = selfId();
    if (s.a.id !== myId && s.b.id !== myId) return;
    if (s.status === 'ended' || s.status === 'cancelled') {
      if (s.status === 'ended' || stage) result(s);
      return;
    }
    if (s.status !== 'active' || G.mode !== 'field' || (s.zone && s.zone !== G.zoneId)) return;
    if (s.id === state?.id && s.seq < state.seq) return;
    const changed = s.id !== state?.id || state?.seq !== s.seq;
    const prior = foe?.id;
    state = s;
    sampledAt = performance.now();
    [me, foe] = s.a.id === myId ? [s.a, s.b] : [s.b, s.a];
    if (!stage) {
      if (G.char.ghost) G.comeAlive();      // somebody got to you before the server knew you for a ghost
      stage = fieldFight(G);
      G.say(`PvP! ${foe.name} is in combat with you. Move beyond 15 m to escape.`, 'warn');
      fightView();
    } else if (foe.id !== prior) fightView();
    const feed = stage.apply(me, foe, s.others || [], changed ? s.last : null);
    for (const [p, side] of [[me, '.mine'], [foe, '.theirs']]) {
      text($(side + ' header span'), `${p.hp} / ${p.max}`);
      $(side + ' .duel-hp div').style.width = 100 * p.hp / p.max + '%';
    }
    if (feed) text($('.duel-feed'), feed);
    tick();
  }
  function tick() {
    if (hiddenUntil && !controller.hidden) {
      const broke = performance.now() < hiddenUntil;
      setHidden(0);
      if (broke && dangerous()) revealing = owed = true;
    }
    if (owed && !busy) {
      owed = false;
      if (dangerous()) request('reveal', { id: stage ? state.id : undefined });
    }
    if (!stage) {
      if (resultUntil && performance.now() > resultUntil) close();
      return;
    }
    if (noticeUntil && performance.now() > noticeUntil) { notice(''); noticeUntil = 0; }
    const dt = elapsed();
    const dist = F.dist(G.hero, foe);
    const range = $('.duel-range');
    const unseen = concealed(foe);
    const clear = !unseen && hasSight(G.zone, G.hero, foe);
    text(range, unseen ? 'Hidden' : clear ? Math.ceil(dist) + ' m' : 'Cover');
    range.classList.toggle('far', !clear || dist > controller.range);
    effects(me, '.mine', dt);
    effects(foe, '.theirs', dt);
    for (const move of moves) {
      const b = $(`[data-pvp="${move.id}"]`), left = cd(me, move.id) - dt;
      const immune = move.effect === 'stun' && foe.effects?.some(f => f.kind === 'ward' && f.ms > dt);
      const blocked = move.range > 0 && !clear;
      const behind = move === ambush && clear && F.C.behind(G.hero, foe);
      const chased = move === stealth && !controller.hidden && !!G.hunted?.();
      b.disabled = busy || left > 0 || !!immune || blocked || chased;
      b.classList.toggle('rear-ready', behind && dist <= move.range && !b.disabled);
      if (move === ambush) text(b.querySelector('small'), unseen ? 'Target hidden' : dist > 3 ? 'Move within 3 m' : behind ? '24 · In position' : 'Move behind');
      if (move === stealth) text(b.querySelector('small'), controller.hidden ? `Hidden · ${controller.remaining}s` : move.note);
      b.classList.toggle('far', blocked || move.range > 0 && dist > move.range);
      text(b.querySelector('.duel-cooldown'), left > 0 ? (Math.ceil(left / 100) / 10).toFixed(1) : blocked ? unseen ? 'Hidden' : 'Cover' : immune ? 'Ward' : chased ? 'Chased' : '');
    }
  }
  async function request(action, payload) {
    if (busy) return;
    busy = true;
    notice('');
    tick();
    try {
      // The transport delivers the returned snapshot through update().
      await send(action, payload);
    } catch (e) {
      notice(e.message || 'PvP action failed. Try again.');
    } finally {
      busy = false;
      tick();
    }
  }
  // from: the hidden skill to open with (Backstab when not said). Only from stealth.
  function attack(peer, from = 'backstab') {
    const id = peer?.peerId || (peer?.real && peer.id);
    if (!id || G.mode !== 'field' || G.char?.ruleset !== 'pvp' || id === selfId() || busy || G.char.ghost || peer.ghost) return false;
    const target = stage?.positions.get(id) || peer;
    if (concealed(target)) return false;
    const sneak = controller.hidden && sneakMove(from), range = sneak ? sneak.range : controller.range;
    if (sneak && controller.moveCooldown(from)) { refuse(`${sneak.title} is not ready yet. Both versions share one cooldown.`); return false; }
    if (F.dist(G.hero, target) > range) { refuse(`Move within ${range} m to ${sneak ? 'use ' + sneak.title : 'attack'}.`); return false; }
    if (!hasSight(G.zone, G.hero, target)) { refuse('Move around cover for a clear shot.'); return false; }
    if (sneak === ambush && !F.C.behind(G.hero, target)) { refuse('Move behind the player for Backstab.'); return false; }
    request(sneak ? sneak.id : 'attack', { target: id });
    return true;
  }
  function cast(index) {
    const move = moves[index];
    if (!move || !stage || busy || cd(me, move.id) > elapsed()) return { ok: false, reason: 'unavailable' };
    if (move === stealth) return hide();
    if (move.range && concealed(foe)) return { ok: false, reason: 'hidden' };
    if (move === ambush && (!controller.hidden || !F.C.behind(G.hero, foe))) {
      notice('Move behind the player for Backstab.');
      return { ok: false, reason: 'behind' };
    }
    if (move.effect === 'stun' && foe.effects?.some(f => f.kind === 'ward' && f.ms > elapsed())) {
      notice('Wait for Ward to wear off before stunning this player.');
      return { ok: false, reason: 'ward' };
    }
    if (move.range && F.dist(G.hero, foe) > move.range) {
      notice(`Move within ${move.range} m to use ${move.title}.`);
      return { ok: false, reason: 'range' };
    }
    if (move.range && !hasSight(G.zone, G.hero, foe)) {
      notice('Move around cover to hit this target.');
      return { ok: false, reason: 'cover' };
    }
    request(move.id, { id: state.id, target: foe.id });
    return { ok: true };
  }
  root.addEventListener('click', event => {
    const action = event.target.closest('[data-pvp]')?.dataset.pvp;
    if (action === 'close') { close(); return; }
    const i = moves.findIndex(m => m.id === action);
    if (i >= 0) cast(i);
  });
  document.addEventListener('keydown', event => {
    if (!stage || event.altKey || event.metaKey || event.ctrlKey || event.target.matches?.('input,textarea,select')) return;
    const action = Keys.actionOf(Keys.norm(event));
    if (!/^skill[12345]$/.test(action)) return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) cast(Number(action.slice(5)) - 1);
  }, true);
  return controller;
}
