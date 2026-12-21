// Open-world PvP. Fight in the current field, using the usual collision and
// movement. Only the server changes PvP health, awards kills and moves loot.
import * as F from './fight.js';
import * as Keys from './ui-keys.js';
import { classCrest } from './ui-icons.js';
import { CLASSES } from './classes.js';
import { KITS, hasSight, pursuit } from './field-kits.js';
import { EFFECTS, cleanses, moveIcon, moveHint, moveStats } from './ui-pvp.js';

const secs = ms => Math.ceil(Math.max(0, ms) / 1000);
const cd = (fighter, id) => Math.max(cleanses(id) ? fighter.gcd_ms : fighter.cd_ms, fighter.cooldowns?.[id] || 0);
const text = (el, msg) => { if (el.textContent !== msg) el.textContent = msg; };

function fieldFight(G) {
  const { hero, world } = G;
  // The normalized health pool is separate from PvE damage, buffs and CC.
  const saved = { hp: hero.hp, maxHp: hero.maxHp, auras: hero.auras, cc: hero.cc, stealthed: hero.stealthed };
  Object.assign(hero, { hp: 100, maxHp: 100, cc: {}, auras: [], casting: null, stealthed: false, autoTarget: null });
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
        if (e.moving) e.face = Math.atan2(pos.x - e.x, pos.z - e.z);
      }
      if (e.auras.some(a => a.ends <= G.time)) e.auras = e.auras.filter(a => a.ends > G.time);
      e.swing = Math.max(0, e.swing - dt);
      const facing = e === hero ? G.target : hero;
      if (facing && (e.swing || !e.moving)) e.face = Math.atan2(facing.x - e.x, facing.z - e.z);
    }
    if (G.fx.length > 240) G.fx.splice(0, G.fx.length - 240);
  }
  function feedback(src, dst, move, last) {
    const ability = move.id, t = G.time;
    src.swing = .35;
    if (src !== dst) src.face = Math.atan2(dst.x - src.x, dst.z - src.z);
    if (ability !== 'basic') G.fx.push({ type: 'use', id: src.id, tgt: dst.id, x: src.x, z: src.z, ability, t });
    if (last.damage > 0) {
      G.fx.push({ type: 'dmg', src: src.id, id: dst.id, x: dst.x, z: dst.z, amount: last.damage, ability, direct: true, t });
      if (dst === hero) G.lastPlayerDmg = t;
    }
    if (last.heal > 0) G.fx.push({ type: 'heal', src: src.id, id: src.id, x: src.x, z: src.z, amount: last.heal, ability, t });
    if (last.blocked > 0) G.fx.push({ type: 'text', id: dst.id, x: dst.x, z: dst.z, text: 'BLOCK ' + last.blocked, t });
  }
  function apply(me, foe, others, last) {
    const players = new Map(others.map(p => [p.id, p]));
    players.set(foe.id, foe);
    for (const id of rivals.keys()) if (!players.has(id)) rivals.delete(id);
    positions.clear();
    F.prune(world, e => !e.peerId || rivals.has(e.peerId));
    for (const player of players.values()) rival(player);
    G.target = rivals.get(foe.id);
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
    const move = src && KITS[src.cls]?.find(m => m.id === last.action);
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
  }
  function restore() {
    F.prune(world, e => !e.peerId);
    Object.assign(hero, saved, { alive: true, autoTarget: null, swing: 0 });
    G.target = G.pending = null;
    G.rebuildHero();
  }
  return { rivals, positions, animate, apply, restore };
}

export function init(G, { send, selfId }) {
  const moves = KITS[G.char.cls];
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
    get range() { return moves[0].range; },
    chase(mx,mz) {
      if (!stage || !foe) return 0;
      const dx = foe.x-G.hero.x, dz = foe.z-G.hero.z;
      const gap = Math.hypot(dx,dz);
      return pursuit(me.cls, gap, (mx*dx + mz*dz) / (gap*Math.hypot(mx,mz) || 1));
    },
    get active() { return !!stage; },
    get locked() { return !!stage; },
    get state() { return state; },
    get opponentId() { return stage && foe?.id; },
    hasOpponent(id) { return !!stage?.rivals.has(id); },
    fieldPeers() { return stage ? [...stage.positions.values(), ...G.others.filter(o => !stage.positions.has(o.id))] : G.others; },
    get origin() { return { x: G.hero.x, z: G.hero.z, face: G.hero.face, zone: G.zoneId }; },
    animate(dt) { stage?.animate(dt); },
    update, attack, tick, cast, notice,
  };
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
    const summary = won ? `You defeated ${rivalName}.` : lost ? `${rivalName} defeated you. Safe in town.` : `Combat with ${rivalName} ended.`;
    const down = won && stage?.rivals.get(s.corpse?.victim_id);
    close();
    if (down) {
      G.hero.swing = .35;
      G.fx.push({ type: 'death', id: down.id, killer: G.hero.id, x: down.x, z: down.z, t: G.time });
    }
    state = s;
    settled.add(s.id);
    if (won) { G.storyEvent({ type: 'pvp_kill', id: s.corpse?.victim_id }); G.pvpXp?.(s.corpse?.victim_id, (s.a.id === myId ? s.b : s.a).level); }
    if (lost) { G.enter('town', { at: [0, 2], fullHp: true }); setTimeout(() => G.refreshBodies?.(), 1500); }   // what the killer left in your body (js/corpse-run.js)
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
    if (!stage) {
      if (resultUntil && performance.now() > resultUntil) close();
      return;
    }
    if (noticeUntil && performance.now() > noticeUntil) { notice(''); noticeUntil = 0; }
    const dt = elapsed();
    const dist = F.dist(G.hero, foe);
    const range = $('.duel-range');
    const clear = hasSight(G.zone, G.hero, foe);
    text(range, clear ? Math.ceil(dist) + ' m' : 'Cover');
    range.classList.toggle('far', !clear || dist > controller.range);
    effects(me, '.mine', dt);
    effects(foe, '.theirs', dt);
    for (const move of moves) {
      const b = $(`[data-pvp="${move.id}"]`), left = cd(me, move.id) - dt;
      const immune = move.effect === 'stun' && foe.effects?.some(f => f.kind === 'ward' && f.ms > dt);
      const blocked = move.range > 0 && !clear;
      b.disabled = busy || left > 0 || !!immune || blocked;
      b.classList.toggle('far', blocked || move.range > 0 && dist > move.range);
      text(b.querySelector('.duel-cooldown'), left > 0 ? (Math.ceil(left / 100) / 10).toFixed(1) : blocked ? 'Cover' : immune ? 'Ward' : '');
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
  function attack(peer) {
    const id = peer?.peerId || (peer?.real && peer.id);
    if (!id || G.mode !== 'field' || G.char?.ruleset !== 'pvp' || id === selfId() || busy) return false;
    if (F.dist(G.hero, stage?.positions.get(id) || peer) > controller.range) { notice(`Move within ${controller.range} m to attack.`); return false; }
    if (!hasSight(G.zone, G.hero, stage?.positions.get(id) || peer)) { notice('Move around cover for a clear shot.'); return false; }
    request('attack', { target: id });
    return true;
  }
  function cast(index) {
    const move = moves[index];
    if (!move || !stage || busy || cd(me, move.id) > elapsed()) return { ok: false, reason: 'unavailable' };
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
    if (!/^skill[1234]$/.test(action)) return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) cast(Number(action.slice(5)) - 1);
  }, true);
  return controller;
}
