// Open-world PvP. Fight in the current field, using the usual collision and
// movement. Only the server changes PvP health, awards kills and moves loot.
import * as F from './fight.js';
import * as Keys from './ui-keys.js';
import { glyph, classCrest } from './ui-icons.js';

const MOVES = [
  { id: 'strike', title: 'Strike', note: '15 damage', icon: 'sword', color: 'steel' },
  { id: 'heavy', title: 'Heavy', note: '30 damage · 5s', icon: 'axe', color: 'blood' },
  { id: 'guard', title: 'Guard', note: '−75% for 2s · 6s', icon: 'shield', color: 'blue' },
];
const secs = ms => Math.ceil(Math.max(0, ms) / 1000);
const cd = (fighter, move) => Math.max(fighter.cd_ms, move === 'heavy' ? fighter.heavy_ms : move === 'guard' ? fighter.guard_cd_ms : 0);
const text = (el, msg) => { if (el.textContent !== msg) el.textContent = msg; };

function fieldFight(G) {
  const { hero, world } = G;
  // The normalized health pool is separate from PvE damage, buffs and CC.
  const saved = { hp: hero.hp, maxHp: hero.maxHp, auras: hero.auras, cc: hero.cc, stealthed: hero.stealthed };
  Object.assign(hero, { hp: 100, maxHp: 100, cc: {}, auras: [], casting: null, stealthed: false, autoTarget: null });
  G.pending = G.channel = G.moveTo = null;
  const rivals = new Map();
  const placed = (e, pos) => {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    e.moving = Math.hypot(e.x - pos.x, e.z - pos.z) > .05;
    e.x = pos.x; e.z = pos.z;
    if (Number.isFinite(pos.face)) e.face = pos.face;
    if (pos.look) e.look = pos.look;
  };
  function rival(player) {
    if (!rivals.has(player.id)) {
      const e = F.makeHero(world, player.cls, { name: player.name, kind: 'rival', team: F.TEAM.rivals });
      Object.assign(e, { race: player.race, peerId: player.id, hp: 100, maxHp: 100 });
      rivals.set(player.id, e);
    }
    const e = rivals.get(player.id);
    placed(e, G.others.find(o => o.id === player.id) || player);
    return e;
  }
  function animate(dt) {
    for (const e of [hero, ...rivals.values()]) {
      if (e !== hero) placed(e, G.others.find(o => o.id === e.peerId));
      if (e.guardUntil <= G.time) e.auras.length = 0;
      e.swing = Math.max(0, e.swing - dt);
      const facing = e === hero ? G.target : hero;
      if (facing && (e.swing || !e.moving)) e.face = Math.atan2(facing.x - e.x, facing.z - e.z);
    }
    if (G.fx.length > 240) G.fx.splice(0, G.fx.length - 240);
  }
  function hit(src, dst, damage, heavy, blocked) {
    const ranged = F.dist(src, dst) > 3;
    const ability = ranged ? (heavy ? 'final_notice' : 'fine_print') : heavy ? 'prime_cut' : 'hamstring_hook';
    src.swing = .35;
    src.face = Math.atan2(dst.x - src.x, dst.z - src.z);
    G.fx.push({ type: 'use', id: src.id, tgt: dst.id, x: src.x, z: src.z, ability, t: G.time });
    G.fx.push({ type: 'dmg', src: src.id, id: dst.id, x: dst.x, z: dst.z, amount: damage, ability, crit: heavy, direct: true, t: G.time });
    if (blocked) G.fx.push({ type: 'text', id: dst.id, x: dst.x, z: dst.z, text: 'GUARDED', t: G.time });
    if (dst === hero) G.lastPlayerDmg = G.time;
  }
  function apply(me, foe, others, last) {
    const players = new Map(others.map(p => [p.id, p]));
    players.set(foe.id, foe);
    for (const id of rivals.keys()) if (!players.has(id)) rivals.delete(id);
    F.prune(world, e => !e.peerId || rivals.has(e.peerId));
    for (const player of players.values()) rival(player);
    G.target = rivals.get(foe.id);
    // Multiple hits may be covered by a poll. Reconcile every health bar
    // rather than assuming the most recent hit was the only one.
    for (const player of [me, ...players.values()]) {
      const e = player.id === me.id ? hero : rivals.get(player.id);
      // A third party can hurt our target. Never show that as our own hit.
      const damage = last?.target === player.id ? Math.min(e.hp - player.hp, last.damage) : 0;
      if (damage > 0) {
        const src = last.by === me.id ? hero : rivals.get(last.by);
        if (src) hit(src, e, damage, last.action === 'heavy', player.guard_ms > 0 && damage <= 8);
      }
      if (player.guard_ms > 0) {
        if (!e.auras.length) {
          e.auras.push({ key: 'hold_the_line', src: e.id });
          G.fx.push({ type: 'use', id: e.id, tgt: e.id, ability: 'escort_out', x: e.x, z: e.z, t: G.time });
        }
        e.guardUntil = G.time + player.guard_ms / 1000;
        e.auras[0].until = world.t + player.guard_ms / 1000;
      } else e.auras.length = 0;
      e.hp = player.hp;
      e.maxHp = player.max;
      e.alive = player.hp > 0;
    }
    animate(0);
  }
  function restore() {
    F.prune(world, e => !e.peerId);
    Object.assign(hero, saved, { alive: true, autoTarget: null, swing: 0 });
    delete hero.guardUntil;
    G.target = G.pending = null;
    G.rebuildHero();
  }
  return { rivals, animate, apply, restore };
}

export function init(G, { send, selfId }) {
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
    get active() { return !!stage; },
    get locked() { return !!stage; },
    get state() { return state; },
    get opponentId() { return stage && foe?.id; },
    hasOpponent(id) { return !!stage?.rivals.has(id); },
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
      <div><header><b></b><span></span></header><div class="duel-hp"><div></div></div><small></small></div>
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
      <div class="duel-moves">${MOVES.map(move => `<button data-pvp="${move.id}">
        <i>${glyph(move.icon, move.color)}</i><kbd></kbd><b>${move.title}</b><small>${move.note}</small><span></span>
      </button>`).join('')}</div></div>`;
    text($('.mine b'), me.name);
    text($('.theirs b'), foe.name);
    MOVES.forEach((move, i) => text($(`[data-pvp="${move.id}"] kbd`), Keys.label('skill' + (i + 1))));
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
    if (won) G.storyEvent({ type: 'pvp_kill', id: s.corpse?.victim_id });
    if (lost) G.enter('town', { at: [0, 2], fullHp: true });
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
    stage.apply(me, foe, s.others || [], changed ? s.last : null);
    for (const [p, side] of [[me, '.mine'], [foe, '.theirs']]) {
      text($(side + ' header span'), `${p.hp} / ${p.max}`);
      $(side + ' .duel-hp div').style.width = 100 * p.hp / p.max + '%';
    }
    if (changed && s.last) {
      const action = s.last.action === 'attack' ? 'strike' : s.last.action;
      const move = MOVES.find(m => m.id === action);
      if (move) {
        const who = s.last.by === me.id ? 'You' : stage.rivals.get(s.last.by)?.name || foe.name;
        text($('.duel-feed'), `${who} · ${move.title}${s.last.damage ? ' −' + s.last.damage + ' HP' : ''}`);
      }
    }
    tick();
  }
  function tick() {
    if (!stage) {
      if (resultUntil && performance.now() > resultUntil) close();
      return;
    }
    if (noticeUntil && performance.now() > noticeUntil) { notice(''); noticeUntil = 0; }
    const dt = elapsed();
    const dist = F.dist(G.hero, stage.rivals.get(foe.id));
    const range = $('.duel-range');
    text(range, Math.ceil(dist) + ' m');
    range.classList.toggle('far', dist > 8);
    for (const [p, side] of [[me, '.mine'], [foe, '.theirs']]) {
      const guard = p.guard_ms - dt;
      $(side).classList.toggle('guarding', guard > 0);
      text($(side + ' small'), guard > 0 ? 'Guard · ' + secs(guard) + 's' : p.heavy_ms > dt ? 'Heavy in ' + secs(p.heavy_ms - dt) + 's' : 'Heavy ready');
    }
    for (const move of MOVES) {
      const b = $(`[data-pvp="${move.id}"]`), left = cd(me, move.id) - dt;
      b.disabled = busy || left > 0;
      text(b.querySelector('span'), left > 0 ? (Math.ceil(left / 100) / 10).toFixed(1) : '');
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
    if (F.dist(G.hero, peer) > 8) { notice('Move within 8 m to attack.'); return false; }
    request('attack', { target: id });
    return true;
  }
  function cast(index) {
    const move = MOVES[index];
    if (!move || !stage || busy || cd(me, move.id) > elapsed()) return { ok: false, reason: 'unavailable' };
    if (move.id !== 'guard' && F.dist(G.hero, stage.rivals.get(foe.id)) > 8) {
      notice('Move within 8 m to attack.');
      return { ok: false, reason: 'range' };
    }
    request(move.id, { id: state.id, target: foe.id });
    return { ok: true };
  }
  root.addEventListener('click', event => {
    const action = event.target.closest('[data-pvp]')?.dataset.pvp;
    if (action === 'close') { close(); return; }
    const i = MOVES.findIndex(m => m.id === action);
    if (i >= 0) cast(i);
  });
  document.addEventListener('keydown', event => {
    if (!stage || event.altKey || event.metaKey || event.ctrlKey || event.target.matches?.('input,textarea,select')) return;
    const action = Keys.actionOf(Keys.norm(event));
    if (!/^skill[123]$/.test(action)) return;
    event.preventDefault(); event.stopPropagation();
    if (!event.repeat) cast(Number(action.slice(5)) - 1);
  }, true);
  return controller;
}
